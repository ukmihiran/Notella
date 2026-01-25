import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock NextResponse
vi.mock("next/server", () => ({
    NextResponse: {
        json: (data: unknown, init?: { status?: number }) => ({
            _data: data,
            _status: init?.status || 200,
            json: async () => data,
        }),
    },
}))

// Mock prisma
vi.mock("@/lib/db/prisma", () => ({
    prisma: {
        user: {
            findUnique: vi.fn(),
        },
        meeting: {
            findUnique: vi.fn(),
        },
        actionItem: {
            findUnique: vi.fn(),
        },
        shareLink: {
            findUnique: vi.fn(),
        },
    },
}))

// Mock auth
vi.mock("@/lib/auth", () => ({
    auth: vi.fn(),
}))

import { prisma } from "@/lib/db/prisma"
import { auth } from "@/lib/auth"
import {
    getSession,
    requireSession,
    requireUserId,
    requireMeetingOwnership,
    requireActionItemOwnership,
    validateShareToken,
} from "@/lib/auth/guards"

describe("Auth Guards", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    describe("getSession", () => {
        it("returns null when no session exists", async () => {
            vi.mocked(auth).mockResolvedValue(null)

            const result = await getSession()

            expect(result).toBeNull()
        })

        it("returns null when session has no user id", async () => {
            vi.mocked(auth).mockResolvedValue({ user: { email: "test@test.com" } } as never)

            const result = await getSession()

            expect(result).toBeNull()
        })

        it("returns session when user is authenticated", async () => {
            vi.mocked(auth).mockResolvedValue({
                user: {
                    id: "user-123",
                    email: "test@test.com",
                    name: "Test User",
                },
            } as never)

            const result = await getSession()

            expect(result).not.toBeNull()
            expect(result?.user.id).toBe("user-123")
            expect(result?.user.email).toBe("test@test.com")
        })
    })

    describe("requireSession", () => {
        it("returns 401 response when not authenticated", async () => {
            vi.mocked(auth).mockResolvedValue(null)

            const result = await requireSession()

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(401)
        })

        it("returns session when authenticated", async () => {
            vi.mocked(auth).mockResolvedValue({
                user: { id: "user-123", email: "test@test.com" },
            } as never)

            const result = await requireSession()

            expect(result.session).toBeDefined()
            expect(result.response).toBeUndefined()
            expect(result.session?.user.id).toBe("user-123")
        })
    })

    describe("requireUserId", () => {
        it("returns 401 response when not authenticated", async () => {
            vi.mocked(auth).mockResolvedValue(null)

            const result = await requireUserId()

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(401)
        })

        it("returns userId when authenticated and user exists in DB", async () => {
            vi.mocked(auth).mockResolvedValue({
                user: { id: "user-123" },
            } as never)
            vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "user-123" } as never)

            const result = await requireUserId()

            expect(result.userId).toBe("user-123")
            expect(result.response).toBeUndefined()
        })

        it("returns 401 when authenticated but user not in DB", async () => {
            vi.mocked(auth).mockResolvedValue({
                user: { id: "deleted-user" },
            } as never)
            vi.mocked(prisma.user.findUnique).mockResolvedValue(null)

            const result = await requireUserId()

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(401)
        })
    })

    describe("requireMeetingOwnership", () => {
        it("returns 404 when meeting not found", async () => {
            vi.mocked(prisma.meeting.findUnique).mockResolvedValue(null)

            const result = await requireMeetingOwnership("meeting-123", "user-123")

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(404)
        })

        it("returns 403 when user does not own meeting", async () => {
            vi.mocked(prisma.meeting.findUnique).mockResolvedValue({
                id: "meeting-123",
                userId: "other-user",
                title: "Test Meeting",
            } as never)

            const result = await requireMeetingOwnership("meeting-123", "user-123")

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(403)
        })

        it("returns meeting when user owns it", async () => {
            vi.mocked(prisma.meeting.findUnique).mockResolvedValue({
                id: "meeting-123",
                userId: "user-123",
                title: "Test Meeting",
            } as never)

            const result = await requireMeetingOwnership("meeting-123", "user-123")

            expect(result.meeting).toBeDefined()
            expect(result.response).toBeUndefined()
            expect(result.meeting?.id).toBe("meeting-123")
        })
    })

    describe("requireActionItemOwnership", () => {
        it("returns 404 when action item not found", async () => {
            vi.mocked(prisma.actionItem.findUnique).mockResolvedValue(null)

            const result = await requireActionItemOwnership("action-123", "user-123")

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(404)
        })

        it("returns 403 when user does not own parent meeting", async () => {
            vi.mocked(prisma.actionItem.findUnique).mockResolvedValue({
                id: "action-123",
                meetingId: "meeting-123",
                meeting: { userId: "other-user" },
            } as never)

            const result = await requireActionItemOwnership("action-123", "user-123")

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(403)
        })

        it("returns action item when user owns parent meeting", async () => {
            vi.mocked(prisma.actionItem.findUnique).mockResolvedValue({
                id: "action-123",
                meetingId: "meeting-123",
                meeting: { userId: "user-123" },
            } as never)

            const result = await requireActionItemOwnership("action-123", "user-123")

            expect(result.actionItem).toBeDefined()
            expect(result.response).toBeUndefined()
        })
    })

    describe("validateShareToken", () => {
        it("returns 404 when token not found", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue(null)

            const result = await validateShareToken("invalid-token")

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(404)
        })

        it("returns 410 when token is expired", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue({
                meetingId: "meeting-123",
                includePrivateNotes: false,
                expiresAt: new Date(Date.now() - 1000), // Expired
            } as never)

            const result = await validateShareToken("expired-token")

            expect(result.response).toBeDefined()
            expect(result.response._status).toBe(410)
        })

        it("returns share link when token is valid", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue({
                meetingId: "meeting-123",
                includePrivateNotes: true,
                expiresAt: new Date(Date.now() + 100000), // Not expired
            } as never)

            const result = await validateShareToken("valid-token")

            expect(result.shareLink).toBeDefined()
            expect(result.response).toBeUndefined()
            expect(result.shareLink?.meetingId).toBe("meeting-123")
        })

        it("returns share link when expiration is null", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue({
                meetingId: "meeting-123",
                includePrivateNotes: false,
                expiresAt: null, // Never expires
            } as never)

            const result = await validateShareToken("valid-token")

            expect(result.shareLink).toBeDefined()
            expect(result.response).toBeUndefined()
        })
    })
})
