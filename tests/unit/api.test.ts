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
            findMany: vi.fn(),
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
            count: vi.fn(),
        },
        actionItem: {
            findMany: vi.fn(),
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
        },
        shareLink: {
            findUnique: vi.fn(),
        },
        oneOnOneProfile: {
            findMany: vi.fn(),
            findUnique: vi.fn(),
            upsert: vi.fn(),
        },
    },
}))

// Mock auth
vi.mock("@/lib/auth", () => ({
    auth: vi.fn(),
}))

import { prisma } from "@/lib/db/prisma"
import { auth } from "@/lib/auth"

describe("API Route Guards", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    describe("Meetings API", () => {
        it("returns 401 when not authenticated", async () => {
            vi.mocked(auth).mockResolvedValue(null)

            // Import the route handler dynamically to get fresh mocks
            const { requireUserId } = await import("@/lib/auth/guards")
            const result = await requireUserId()

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(401)
        })

        it("returns userId when authenticated and user exists in DB", async () => {
            vi.mocked(auth).mockResolvedValue({
                user: { id: "user-123", email: "test@test.com" },
            } as never)
            vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "user-123" } as never)

            const { requireUserId } = await import("@/lib/auth/guards")
            const result = await requireUserId()

            expect(result.userId).toBe("user-123")
        })
    })

    describe("Meeting Ownership", () => {
        it("returns 404 when meeting not found", async () => {
            vi.mocked(prisma.meeting.findUnique).mockResolvedValue(null)

            const { requireMeetingOwnership } = await import("@/lib/auth/guards")
            const result = await requireMeetingOwnership("meeting-123", "user-123")

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(404)
        })

        it("returns 403 when user does not own meeting", async () => {
            vi.mocked(prisma.meeting.findUnique).mockResolvedValue({
                id: "meeting-123",
                userId: "other-user",
                title: "Test Meeting",
            } as never)

            const { requireMeetingOwnership } = await import("@/lib/auth/guards")
            const result = await requireMeetingOwnership("meeting-123", "user-123")

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(403)
        })

        it("returns meeting when user owns it", async () => {
            vi.mocked(prisma.meeting.findUnique).mockResolvedValue({
                id: "meeting-123",
                userId: "user-123",
                title: "Test Meeting",
            } as never)

            const { requireMeetingOwnership } = await import("@/lib/auth/guards")
            const result = await requireMeetingOwnership("meeting-123", "user-123")

            expect(result.meeting).toBeDefined()
            expect(result.meeting?.id).toBe("meeting-123")
        })
    })

    describe("Action Item Ownership", () => {
        it("returns 404 when action item not found", async () => {
            vi.mocked(prisma.actionItem.findUnique).mockResolvedValue(null)

            const { requireActionItemOwnership } = await import("@/lib/auth/guards")
            const result = await requireActionItemOwnership("action-123", "user-123")

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(404)
        })

        it("returns 403 when user does not own parent meeting", async () => {
            vi.mocked(prisma.actionItem.findUnique).mockResolvedValue({
                id: "action-123",
                meetingId: "meeting-123",
                meeting: { userId: "other-user" },
            } as never)

            const { requireActionItemOwnership } = await import("@/lib/auth/guards")
            const result = await requireActionItemOwnership("action-123", "user-123")

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(403)
        })
    })

    describe("Share Token Validation", () => {
        it("returns 404 for invalid token", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue(null)

            const { validateShareToken } = await import("@/lib/auth/guards")
            const result = await validateShareToken("invalid-token")

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(404)
        })

        it("returns 410 for expired token", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue({
                meetingId: "meeting-123",
                includePrivateNotes: false,
                expiresAt: new Date(Date.now() - 1000), // Expired
            } as never)

            const { validateShareToken } = await import("@/lib/auth/guards")
            const result = await validateShareToken("expired-token")

            expect(result.response).toBeDefined()
            expect((result.response as any)._status).toBe(410)
        })

        it("returns share link for valid token", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue({
                meetingId: "meeting-123",
                includePrivateNotes: true,
                expiresAt: new Date(Date.now() + 100000), // Not expired
            } as never)

            const { validateShareToken } = await import("@/lib/auth/guards")
            const result = await validateShareToken("valid-token")

            expect(result.shareLink).toBeDefined()
            expect(result.shareLink?.meetingId).toBe("meeting-123")
        })

        it("allows null expiration (never expires)", async () => {
            vi.mocked(prisma.shareLink.findUnique).mockResolvedValue({
                meetingId: "meeting-123",
                includePrivateNotes: false,
                expiresAt: null, // Never expires
            } as never)

            const { validateShareToken } = await import("@/lib/auth/guards")
            const result = await validateShareToken("valid-token")

            expect(result.shareLink).toBeDefined()
        })
    })
})

describe("Embedding Provider", () => {
    it("returns disabled provider when OPENAI_API_KEY not set", async () => {
        const originalEnv = process.env.OPENAI_API_KEY
        delete process.env.OPENAI_API_KEY

        // Clear module cache
        vi.resetModules()

        const { getEmbeddingProvider } = await import("@/lib/search/embedding-provider")
        const provider = getEmbeddingProvider()

        expect(provider.isConfigured()).toBe(false)
        expect(provider.getName()).toBe("Disabled")

        process.env.OPENAI_API_KEY = originalEnv
    })

    it("isSemanticSearchEnabled returns false when disabled", async () => {
        const originalEnv = process.env.OPENAI_API_KEY
        delete process.env.OPENAI_API_KEY

        vi.resetModules()

        const { isSemanticSearchEnabled } = await import("@/lib/search/embedding-provider")
        expect(isSemanticSearchEnabled()).toBe(false)

        process.env.OPENAI_API_KEY = originalEnv
    })
})

describe("Cosine Similarity", () => {
    it("returns 1 for identical vectors", async () => {
        const { cosineSimilarity } = await import("@/lib/search/embedding-provider")
        const vector = [1, 2, 3, 4, 5]
        expect(cosineSimilarity(vector, vector)).toBeCloseTo(1, 5)
    })

    it("returns 0 for orthogonal vectors", async () => {
        const { cosineSimilarity } = await import("@/lib/search/embedding-provider")
        const a = [1, 0]
        const b = [0, 1]
        expect(cosineSimilarity(a, b)).toBeCloseTo(0, 5)
    })

    it("throws for mismatched dimensions", async () => {
        const { cosineSimilarity } = await import("@/lib/search/embedding-provider")
        expect(() => cosineSimilarity([1, 2], [1, 2, 3])).toThrow()
    })
})
