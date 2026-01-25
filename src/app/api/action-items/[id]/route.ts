import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { UpdateActionItemSchema } from "@/types"
import { requireUserId, requireActionItemOwnership } from "@/lib/auth/guards"

// PUT /api/action-items/[id] - Update an action item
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
        const ownershipResult = await requireActionItemOwnership(id, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        const body = await request.json()

        const result = UpdateActionItemSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const updateData: Record<string, unknown> = {}

        if (result.data.text) updateData.text = result.data.text
        if (result.data.assignee !== undefined)
            updateData.assignee = result.data.assignee || null
        if (result.data.dueDate !== undefined)
            updateData.dueDate = result.data.dueDate ? new Date(result.data.dueDate) : null
        if (result.data.status) updateData.status = result.data.status
        if (result.data.priority) updateData.priority = result.data.priority

        const actionItem = await prisma.actionItem.update({
            where: { id },
            data: updateData,
        })

        return NextResponse.json(actionItem)
    } catch (error) {
        console.error("Error updating action item:", error)
        return NextResponse.json(
            { error: "Failed to update action item" },
            { status: 500 }
        )
    }
}

// DELETE /api/action-items/[id] - Delete an action item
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
        const ownershipResult = await requireActionItemOwnership(id, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        await prisma.actionItem.delete({
            where: { id },
        })

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error("Error deleting action item:", error)
        return NextResponse.json(
            { error: "Failed to delete action item" },
            { status: 500 }
        )
    }
}
