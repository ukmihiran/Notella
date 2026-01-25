import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { generateToken, parseJSON } from "@/lib/utils"
import { CreateShareLinkSchema, MeetingWithRelations } from "@/types"
import { exportToMarkdown, exportToPDF } from "@/lib/export/export"
import { requireUserId, requireMeetingOwnership, validateShareToken } from "@/lib/auth/guards"

// POST /api/share - Create a share link (requires auth)
export async function POST(request: NextRequest) {
    try {
        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const body = await request.json()

        const result = CreateShareLinkSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const { meetingId, expiresInDays, includePrivateNotes } = result.data

        // Verify user owns the meeting
        const ownershipResult = await requireMeetingOwnership(meetingId, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        const token = generateToken()
        const expiresAt = expiresInDays
            ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
            : null

        const shareLink = await prisma.shareLink.create({
            data: {
                meetingId,
                token,
                expiresAt,
                includePrivateNotes,
            },
        })

        const shareUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/share/${token}`

        return NextResponse.json(
            {
                ...shareLink,
                shareUrl,
            },
            { status: 201 }
        )
    } catch (error) {
        console.error("Error creating share link:", error)
        return NextResponse.json(
            { error: "Failed to create share link" },
            { status: 500 }
        )
    }
}

// GET /api/share - Export meeting (markdown/pdf)
// This can work in two modes:
// 1. Authenticated user exporting their own meeting (meetingId param)
// 2. Public access via share token (token param)
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url)
        const meetingId = searchParams.get("meetingId")
        const token = searchParams.get("token")
        const format = searchParams.get("format") || "markdown"
        const includePrivate = searchParams.get("includePrivate") === "true"

        let targetMeetingId: string
        let allowPrivateNotes = false

        if (token) {
            // Public access via share token
            const tokenResult = await validateShareToken(token)
            if (tokenResult.response) {
                return tokenResult.response
            }
            targetMeetingId = tokenResult.shareLink.meetingId
            allowPrivateNotes = tokenResult.shareLink.includePrivateNotes
        } else if (meetingId) {
            // Authenticated access
            const authResult = await requireUserId()
            if (authResult.response) {
                return authResult.response
            }

            const ownershipResult = await requireMeetingOwnership(meetingId, authResult.userId)
            if (ownershipResult.response) {
                return ownershipResult.response
            }

            targetMeetingId = meetingId
            allowPrivateNotes = true // Owner can access private notes
        } else {
            return NextResponse.json(
                { error: "Meeting ID or share token required" },
                { status: 400 }
            )
        }

        const meeting = await prisma.meeting.findUnique({
            where: { id: targetMeetingId },
            include: {
                artifacts: true,
                actionItems: true,
                shareLinks: true,
            },
        })

        if (!meeting) {
            return NextResponse.json({ error: "Meeting not found" }, { status: 404 })
        }

        // Parse the meeting data
        const meetingWithRelations: MeetingWithRelations = {
            ...meeting,
            attendees: parseJSON<string[]>(meeting.attendees, []),
            tags: parseJSON<string[]>(meeting.tags, []),
            meetingType: meeting.meetingType as
                | "ONE_ON_ONE"
                | "TEAM"
                | "STANDUP"
                | "INTERVIEW"
                | "CUSTOMER"
                | "CUSTOM",
            artifacts: meeting.artifacts.map(
                (a: {
                    id: string
                    meetingId: string
                    type: string
                    content: string
                    version: number
                    createdAt: Date
                }) => ({
                    ...a,
                    type: a.type as string,
                })
            ),
            actionItems: meeting.actionItems.map(
                (a: {
                    id: string
                    meetingId: string
                    text: string
                    assignee: string | null
                    dueDate: Date | null
                    status: string
                    priority: string
                    confidence: number
                    sourceTimestamp: string | null
                    createdAt: Date
                    updatedAt: Date
                }) => ({
                    ...a,
                    status: a.status as "OPEN" | "IN_PROGRESS" | "DONE",
                    priority: a.priority as "LOW" | "MEDIUM" | "HIGH",
                })
            ),
            shareLinks: meeting.shareLinks.map(
                (s: {
                    id: string
                    meetingId: string
                    token: string
                    expiresAt: Date | null
                    includePrivateNotes: boolean
                    createdAt: Date
                }) => ({
                    ...s,
                })
            ),
        }

        // Only include private notes if allowed
        const shouldIncludePrivate = includePrivate && allowPrivateNotes

        if (format === "pdf") {
            const pdfBlob = await exportToPDF(meetingWithRelations, {
                includePrivateNotes: shouldIncludePrivate,
            })
            const buffer = await pdfBlob.arrayBuffer()

            return new NextResponse(buffer, {
                headers: {
                    "Content-Type": "application/pdf",
                    "Content-Disposition": `attachment; filename="${meeting.title.replace(/[^a-z0-9]/gi, "_")}.pdf"`,
                },
            })
        } else {
            const markdown = exportToMarkdown(meetingWithRelations, {
                includePrivateNotes: shouldIncludePrivate,
            })

            return new NextResponse(markdown, {
                headers: {
                    "Content-Type": "text/markdown",
                    "Content-Disposition": `attachment; filename="${meeting.title.replace(/[^a-z0-9]/gi, "_")}.md"`,
                },
            })
        }
    } catch (error) {
        console.error("Error exporting meeting:", error)
        return NextResponse.json(
            { error: "Failed to export meeting" },
            { status: 500 }
        )
    }
}
