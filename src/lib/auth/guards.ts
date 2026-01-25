import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db/prisma"

/**
 * Authentication guard helpers for API routes
 * These ensure proper session validation and resource ownership checks
 */

export interface SessionUser {
    id: string
    email?: string | null
    name?: string | null
    image?: string | null
}

export interface AuthResult {
    user: SessionUser
}

/**
 * Get the current session. Returns null if not authenticated.
 */
export async function getSession(): Promise<AuthResult | null> {
    const session = await auth()

    if (!session?.user?.id) {
        return null
    }

    return {
        user: {
            id: session.user.id,
            email: session.user.email,
            name: session.user.name,
            image: session.user.image,
        },
    }
}

/**
 * Require authentication. Returns session or 401 response.
 */
export async function requireSession(): Promise<
    { session: AuthResult; response?: never } | { session?: never; response: NextResponse }
> {
    const session = await getSession()

    if (!session) {
        return {
            response: NextResponse.json(
                { error: "Unauthorized", message: "Authentication required" },
                { status: 401 }
            ),
        }
    }

    return { session }
}

/**
 * Require authentication and return user ID. Returns userId or 401 response.
 * Also validates that the user exists in the database (OWASP A07).
 */
export async function requireUserId(): Promise<
    { userId: string; response?: never } | { userId?: never; response: NextResponse }
> {
    const result = await requireSession()

    if (result.response) {
        return { response: result.response }
    }

    const userId = result.session.user.id

    // Validate user exists in database (prevents stale session attacks)
    const userExists = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true }
    })

    if (!userExists) {
        console.warn(`[Auth Guard] Session references non-existent user: ${userId}`)
        return {
            response: NextResponse.json(
                {
                    error: "Session Invalid",
                    message: "Your session is no longer valid. Please log in again.",
                    code: "SESSION_USER_NOT_FOUND"
                },
                { status: 401 }
            ),
        }
    }

    return { userId }
}

/**
 * Verify that the current user owns a meeting.
 * Returns the meeting if owned, or an error response.
 */
export async function requireMeetingOwnership(
    meetingId: string,
    userId: string
): Promise<
    | { meeting: { id: string; userId: string; title: string }; response?: never }
    | { meeting?: never; response: NextResponse }
> {
    const meeting = await prisma.meeting.findUnique({
        where: { id: meetingId },
        select: { id: true, userId: true, title: true },
    })

    if (!meeting) {
        return {
            response: NextResponse.json(
                { error: "Not found", message: "Meeting not found" },
                { status: 404 }
            ),
        }
    }

    if (meeting.userId !== userId) {
        return {
            response: NextResponse.json(
                { error: "Forbidden", message: "You do not have access to this meeting" },
                { status: 403 }
            ),
        }
    }

    return { meeting }
}

/**
 * Verify that the current user owns an action item (via meeting ownership).
 * Returns the action item if owned, or an error response.
 */
export async function requireActionItemOwnership(
    actionItemId: string,
    userId: string
): Promise<
    | { actionItem: { id: string; meetingId: string }; response?: never }
    | { actionItem?: never; response: NextResponse }
> {
    const actionItem = await prisma.actionItem.findUnique({
        where: { id: actionItemId },
        include: {
            meeting: {
                select: { userId: true },
            },
        },
    })

    if (!actionItem) {
        return {
            response: NextResponse.json(
                { error: "Not found", message: "Action item not found" },
                { status: 404 }
            ),
        }
    }

    if (actionItem.meeting.userId !== userId) {
        return {
            response: NextResponse.json(
                { error: "Forbidden", message: "You do not have access to this action item" },
                { status: 403 }
            ),
        }
    }

    return { actionItem }
}

/**
 * Validate a share token and return the associated meeting.
 * This allows public access via token without session.
 */
export async function validateShareToken(
    token: string
): Promise<
    | { shareLink: { meetingId: string; includePrivateNotes: boolean }; response?: never }
    | { shareLink?: never; response: NextResponse }
> {
    const shareLink = await prisma.shareLink.findUnique({
        where: { token },
        select: {
            meetingId: true,
            includePrivateNotes: true,
            expiresAt: true,
        },
    })

    if (!shareLink) {
        return {
            response: NextResponse.json(
                { error: "Not found", message: "Invalid share link" },
                { status: 404 }
            ),
        }
    }

    // Check if expired
    if (shareLink.expiresAt && shareLink.expiresAt < new Date()) {
        return {
            response: NextResponse.json(
                { error: "Gone", message: "This share link has expired" },
                { status: 410 }
            ),
        }
    }

    return { shareLink }
}
