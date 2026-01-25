import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { summarizeMeeting } from "@/lib/ai/summarize"
import { MeetingType } from "@/types"
import { z } from "zod"
import { requireUserId, requireMeetingOwnership } from "@/lib/auth/guards"
import { isAIConfigured } from "@/lib/ai/providers/llm-provider"

const SummarizeRequestSchema = z.object({
    meetingId: z.string(),
    transcript: z.string(),
    meetingType: z.enum([
        "ONE_ON_ONE",
        "TEAM",
        "STANDUP",
        "INTERVIEW",
        "CUSTOMER",
        "CUSTOM",
    ]),
})

export async function POST(request: NextRequest) {
    try {
        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Check if AI is configured
        if (!isAIConfigured()) {
            return NextResponse.json(
                {
                    error: "AI_NOT_CONFIGURED",
                    message: "AI service is not configured. Please set LLM_API_KEY environment variable.",
                },
                { status: 503 }
            )
        }

        const body = await request.json()

        const result = SummarizeRequestSchema.safeParse(body)
        if (!result.success) {
            console.error("[Summarize] Validation failed:", result.error.issues)
            console.error("[Summarize] Request body types:", {
                meetingId: typeof body.meetingId,
                transcript: typeof body.transcript,
                transcriptLength: typeof body.transcript === 'string' ? body.transcript.length : 'N/A',
                meetingType: typeof body.meetingType,
            })
            return NextResponse.json(
                { error: "Invalid input", message: "Invalid request format", details: result.error.issues },
                { status: 400 }
            )
        }

        const { meetingId, transcript, meetingType } = result.data

        // Verify user owns the meeting
        const ownershipResult = await requireMeetingOwnership(meetingId, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        // Generate AI summary
        const minutes = await summarizeMeeting({
            meetingType: meetingType as MeetingType,
            transcript,
        })

        // Get the current version number for this artifact type
        const existingArtifact = await prisma.artifact.findFirst({
            where: {
                meetingId,
                type: "MINUTES",
            },
            orderBy: { version: "desc" },
        })

        const newVersion = (existingArtifact?.version || 0) + 1

        // Note: We don't upsert the transcript here because the transcribe API
        // already stores it with proper segment data. Storing it again would
        // overwrite the segmented format with plain text.

        // Store the minutes as an artifact with versioning
        const minutesArtifact = await prisma.artifact.create({
            data: {
                meetingId,
                type: "MINUTES",
                content: JSON.stringify(minutes),
                version: newVersion,
            },
        })

        // Create action items from the AI response
        if (minutes.actionItems && minutes.actionItems.length > 0) {
            // Delete old AI-generated action items (low confidence ones)
            await prisma.actionItem.deleteMany({
                where: {
                    meetingId,
                    confidence: { lt: 1.0 },
                },
            })

            // Create new action items
            await prisma.actionItem.createMany({
                data: minutes.actionItems.map((item) => {
                    // Validate dueDate - only use if it's a valid date
                    let validDueDate: Date | null = null
                    if (item.dueDate) {
                        const parsed = new Date(item.dueDate)
                        if (!isNaN(parsed.getTime())) {
                            validDueDate = parsed
                        }
                    }

                    return {
                        meetingId,
                        text: item.text,
                        assignee: item.assignee || null,
                        dueDate: validDueDate,
                        priority:
                            item.priority === "high"
                                ? "HIGH"
                                : item.priority === "med"
                                    ? "MEDIUM"
                                    : "LOW",
                        confidence: item.confidence,
                        status: "OPEN" as const,
                    }
                }),
            })
        }

        return NextResponse.json({
            success: true,
            minutes,
            version: newVersion,
            artifactId: minutesArtifact.id,
        })
    } catch (error) {
        console.error("Error summarizing meeting:", error)

        // Handle AI_NOT_CONFIGURED error from provider
        if (error instanceof Error && error.message === "AI_NOT_CONFIGURED") {
            return NextResponse.json(
                {
                    error: "AI_NOT_CONFIGURED",
                    message: "AI service is not configured.",
                },
                { status: 503 }
            )
        }

        return NextResponse.json(
            {
                error: "Failed to generate summary",
                message: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        )
    }
}

/**
 * GET /api/ai/summarize
 * Check if AI summarization is available
 */
export async function GET() {
    return NextResponse.json({
        configured: isAIConfigured(),
    })
}
