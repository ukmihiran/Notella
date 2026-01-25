import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { requireUserId, requireMeetingOwnership } from "@/lib/auth/guards"
import { z } from "zod"

const PrivateNotesSchema = z.object({
    text: z.string(),
})

/**
 * PATCH /api/meetings/[id]/private-notes
 * Save/update private notes for a meeting
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: meetingId } = await params

        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Verify ownership
        const ownershipResult = await requireMeetingOwnership(meetingId, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        const body = await request.json()

        const result = PrivateNotesSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const { text } = result.data

        // Upsert private notes artifact
        const existingArtifact = await prisma.artifact.findFirst({
            where: {
                meetingId,
                type: "PRIVATE_NOTES",
            },
            orderBy: { version: "desc" },
        })

        let artifact
        if (existingArtifact) {
            // Update existing
            artifact = await prisma.artifact.update({
                where: { id: existingArtifact.id },
                data: {
                    content: JSON.stringify({ text }),
                    version: existingArtifact.version + 1,
                },
            })
        } else {
            // Create new
            artifact = await prisma.artifact.create({
                data: {
                    meetingId,
                    type: "PRIVATE_NOTES",
                    content: JSON.stringify({ text }),
                    version: 1,
                },
            })
        }

        return NextResponse.json({
            success: true,
            artifactId: artifact.id,
            version: artifact.version,
        })
    } catch (error) {
        console.error("Error saving private notes:", error)
        return NextResponse.json(
            { error: "Failed to save private notes" },
            { status: 500 }
        )
    }
}

/**
 * GET /api/meetings/[id]/private-notes
 * Get private notes for a meeting (owner only)
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: meetingId } = await params

        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Verify ownership
        const ownershipResult = await requireMeetingOwnership(meetingId, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        // Get private notes
        const artifact = await prisma.artifact.findFirst({
            where: {
                meetingId,
                type: "PRIVATE_NOTES",
            },
            orderBy: { version: "desc" },
        })

        if (!artifact) {
            return NextResponse.json({ text: "" })
        }

        // Parse content
        let text = ""
        try {
            const content = typeof artifact.content === 'string'
                ? JSON.parse(artifact.content)
                : artifact.content
            text = content?.text || ""
        } catch {
            // If not JSON, treat as plain text
            text = String(artifact.content)
        }

        return NextResponse.json({
            text,
            version: artifact.version,
        })
    } catch (error) {
        console.error("Error fetching private notes:", error)
        return NextResponse.json(
            { error: "Failed to fetch private notes" },
            { status: 500 }
        )
    }
}
