import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { UpdateMeetingSchema } from "@/types"
import { parseJSON } from "@/lib/utils"
import { requireUserId, requireMeetingOwnership } from "@/lib/auth/guards"

// GET /api/meetings/[id] - Get a single meeting
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params

        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Verify ownership
        const ownershipResult = await requireMeetingOwnership(id, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        // Fetch full meeting data
        const meeting = await prisma.meeting.findUnique({
            where: { id },
            include: {
                artifacts: {
                    orderBy: { createdAt: "desc" },
                },
                actionItems: {
                    orderBy: { createdAt: "desc" },
                },
                shareLinks: true,
            },
        })

        if (!meeting) {
            return NextResponse.json(
                { error: "Meeting not found" },
                { status: 404 }
            )
        }

        // Parse JSON fields
        const parsedMeeting = {
            ...meeting,
            attendees: parseJSON<string[]>(meeting.attendees, []),
            tags: parseJSON<string[]>(meeting.tags, []),
            artifacts: meeting.artifacts.map((a) => ({
                ...a,
                content:
                    a.type === "MINUTES" || a.type === "TRANSCRIPT"
                        ? parseJSON(a.content, a.content)
                        : a.content,
            })),
        }

        return NextResponse.json(parsedMeeting)
    } catch (error) {
        console.error("Error fetching meeting:", error)
        return NextResponse.json(
            { error: "Failed to fetch meeting" },
            { status: 500 }
        )
    }
}

// PUT /api/meetings/[id] - Update a meeting
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params

        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Verify ownership
        const ownershipResult = await requireMeetingOwnership(id, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        const body = await request.json()

        const result = UpdateMeetingSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const updateData: Record<string, unknown> = {}

        if (result.data.title) updateData.title = result.data.title
        if (result.data.meetingType) updateData.meetingType = result.data.meetingType
        if (result.data.startTime) updateData.startTime = new Date(result.data.startTime)
        if (result.data.attendees) updateData.attendees = JSON.stringify(result.data.attendees)
        if (result.data.tags) updateData.tags = JSON.stringify(result.data.tags)

        const meeting = await prisma.meeting.update({
            where: { id },
            data: updateData,
            include: {
                artifacts: true,
                actionItems: true,
            },
        })

        return NextResponse.json(meeting)
    } catch (error) {
        console.error("Error updating meeting:", error)
        return NextResponse.json(
            { error: "Failed to update meeting" },
            { status: 500 }
        )
    }
}

// DELETE /api/meetings/[id] - Delete a meeting
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params

        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Verify ownership
        const ownershipResult = await requireMeetingOwnership(id, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        await prisma.meeting.delete({
            where: { id },
        })

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error("Error deleting meeting:", error)
        return NextResponse.json(
            { error: "Failed to delete meeting" },
            { status: 500 }
        )
    }
}
