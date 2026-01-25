import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"

/**
 * Security headers following OWASP A05:2021 guidelines
 */
function addSecurityHeaders(response: NextResponse): NextResponse {
    // Prevent clickjacking
    response.headers.set('X-Frame-Options', 'DENY')
    // Prevent MIME type sniffing
    response.headers.set('X-Content-Type-Options', 'nosniff')
    // Control referrer information
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    // XSS protection (legacy, but still useful)
    response.headers.set('X-XSS-Protection', '1; mode=block')
    // Permissions Policy
    response.headers.set(
        'Permissions-Policy',
        'camera=(), microphone=(self), geolocation=()'
    )
    return response
}

export default auth((req) => {
    const { nextUrl } = req
    const isLoggedIn = !!req.auth

    // Define protected route patterns
    const protectedPaths = [
        "/dashboard",
        "/meetings",
        "/action-items",
        "/templates",
        "/settings",
        "/one-on-ones",
    ]

    // Check if current path is protected
    const isProtectedRoute = protectedPaths.some(
        (path) => nextUrl.pathname === path || nextUrl.pathname.startsWith(`${path}/`)
    )

    // Redirect to login if accessing protected route without auth
    if (isProtectedRoute && !isLoggedIn) {
        const loginUrl = new URL("/login", nextUrl.origin)
        loginUrl.searchParams.set("callbackUrl", nextUrl.pathname)
        return NextResponse.redirect(loginUrl)
    }

    // Redirect to dashboard if logged in and accessing login/register
    if (isLoggedIn && (nextUrl.pathname === "/login" || nextUrl.pathname === "/register")) {
        return NextResponse.redirect(new URL("/dashboard", nextUrl.origin))
    }

    // Add security headers to all responses
    const response = NextResponse.next()
    return addSecurityHeaders(response)
})

export const config = {
    matcher: [
        /*
         * Match all request paths except:
         * - api/auth (NextAuth routes)
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico
         * - public files (images, etc.)
         */
        "/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    ],
}
