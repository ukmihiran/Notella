import NextAuth from 'next-auth'
import { PrismaAdapter } from '@auth/prisma-adapter'
import Credentials from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db/prisma'

/**
 * Session configuration following OWASP Session Management guidelines
 * - JWT tokens expire after 24 hours
 * - Sessions are refreshed every hour (updateAge)
 * - Token includes issuedAt for validation
 */
export const { handlers, signIn, signOut, auth } = NextAuth({
    adapter: PrismaAdapter(prisma),
    session: {
        strategy: 'jwt',
        // Session expires after 24 hours (OWASP recommends 2-24 hours for web apps)
        maxAge: 24 * 60 * 60, // 24 hours in seconds
        // Update session every hour to refresh token
        updateAge: 60 * 60, // 1 hour in seconds
    },
    pages: {
        signIn: '/login',
        error: '/login',
    },
    providers: [
        Credentials({
            name: 'credentials',
            credentials: {
                email: { label: 'Email', type: 'email' },
                password: { label: 'Password', type: 'password' },
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    return null
                }

                const email = credentials.email as string
                const password = credentials.password as string

                const user = await prisma.user.findUnique({
                    where: { email },
                })

                if (!user || !user.password) {
                    return null
                }

                const isPasswordValid = await bcrypt.compare(password, user.password)

                if (!isPasswordValid) {
                    return null
                }

                return {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    image: user.image,
                }
            },
        }),
        // Google OAuth (optional - only enabled if credentials are set)
        ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
            ? [
                Google({
                    clientId: process.env.GOOGLE_CLIENT_ID,
                    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
                }),
            ]
            : []),
    ],
    callbacks: {
        async jwt({ token, user, trigger }) {
            // On initial sign in, add user ID and issuedAt timestamp
            if (user) {
                token.id = user.id
                token.issuedAt = Date.now()
            }

            // On session update/refresh, validate token hasn't been tampered
            if (trigger === 'update' && token.issuedAt) {
                const tokenAge = Date.now() - (token.issuedAt as number)
                const maxAgeMs = 24 * 60 * 60 * 1000 // 24 hours

                // Force re-authentication if token is too old
                if (tokenAge > maxAgeMs) {
                    return { ...token, expired: true }
                }
            }

            return token
        },
        async session({ session, token }) {
            // Check if token was marked as expired
            if (token.expired) {
                // Return minimal session to trigger re-auth
                return { ...session, user: undefined, expires: new Date(0).toISOString() }
            }

            if (session.user && token.id) {
                session.user.id = token.id as string
            }
            return session
        },
    },
})
