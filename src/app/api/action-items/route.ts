import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { Prisma } from "@prisma/client"
import { CreateActionItemSchema } from "@/types"
import { requireUserId, requireMeetingOwnership } from "@/lib/auth/guards"

// GET /api/action-items - List all action items for current user
export async function GET(request: NextRequest) {
    try {
        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const { searchParams } = new URL(request.url)
        const status = searchParams.get("status")
        const meetingId = searchParams.get("meetingId")
        const assignee = searchParams.get("assignee")

        const where: Prisma.ActionItemWhereInput = {
            meeting: {
                userId, // Only return action items from user's meetings
            },
        }

        if (status) where.status = status
        if (meetingId) where.meetingId = meetingId
        if (assignee) where.assignee = assignee

        const actionItems = await prisma.actionItem.findMany({
            where,
            include: {
                meeting: {
                    select: {
                        id: true,
                        title: true,
                        meetingType: true,
                    },
                },
            },
            orderBy: [{ status: "asc" }, { dueDate: "asc" }, { priority: "desc" }],
        })

        return NextResponse.json({ actionItems })
    } catch (error) {
        console.error("Error fetching action items:", error)
        return NextResponse.json(
            { error: "Failed to fetch action items" },
            { status: 500 }
        )
    }
}

// POST /api/action-items - Create an action item
export async function POST(request: NextRequest) {
    try {
        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const body = await request.json()

        const result = CreateActionItemSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const {
            meetingId,
            text,
            assignee,
            dueDate,
            priority,
            confidence,
            sourceTimestamp,
        } = result.data

        // Verify user owns the meeting
        const ownershipResult = await requireMeetingOwnership(meetingId, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        const actionItem = await prisma.actionItem.create({
            data: {
                meetingId,
                text,
                assignee: assignee || null,
                dueDate: dueDate ? new Date(dueDate) : null,
                priority,
                confidence,
                sourceTimestamp: sourceTimestamp || null,
            },
            include: {
                meeting: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
        })

        return NextResponse.json(actionItem, { status: 201 })
    } catch (error) {
        console.error("Error creating action item:", error)
        return NextResponse.json(
            { error: "Failed to create action item" },
            { status: 500 }
        )
    }
}
