import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { z } from "zod"
import { requireUserId, requireMeetingOwnership } from "@/lib/auth/guards"
import { isAIConfigured, getLLMProvider } from "@/lib/ai/providers/llm-provider"
import { parseJSON } from "@/lib/utils"

const ChatRequestSchema = z.object({
    question: z.string().min(1),
    meetingId: z.string(),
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
                    message: "AI chat is not configured. Please configure LLM_PROVIDER and LLM_API_URL.",
                },
                { status: 503 }
            )
        }

        const body = await request.json()

        const result = ChatRequestSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const { question, meetingId } = result.data

        // Verify user owns the meeting
        const ownershipResult = await requireMeetingOwnership(meetingId, userId)
        if (ownershipResult.response) {
            return ownershipResult.response
        }

        // Fetch meeting with artifacts for context
        const meeting = await prisma.meeting.findUnique({
            where: { id: meetingId },
            include: {
                artifacts: {
                    where: {
                        type: { in: ["TRANSCRIPT", "MINUTES"] }
                    },
                    orderBy: { createdAt: "desc" },
                },
            },
        })

        if (!meeting) {
            return NextResponse.json(
                { error: "Meeting not found" },
                { status: 404 }
            )
        }

        // Extract transcript and minutes
        const transcriptArtifact = meeting.artifacts.find(a => a.type === "TRANSCRIPT")
        const minutesArtifact = meeting.artifacts.find(a => a.type === "MINUTES")

        const transcript = transcriptArtifact?.content || ""
        let minutes = null
        if (minutesArtifact) {
            if (typeof minutesArtifact.content === 'string') {
                try {
                    minutes = JSON.parse(minutesArtifact.content)
                } catch {
                    minutes = null
                }
            } else {
                minutes = minutesArtifact.content
            }
        }

        // Parse attendees
        const attendees = parseJSON<string[]>(meeting.attendees, [])

        // Build context prompt
        const contextParts: string[] = [
            `Meeting Title: ${meeting.title}`,
            `Type: ${meeting.meetingType}`,
            `Date: ${meeting.startTime.toISOString().split('T')[0]}`,
            `Attendees: ${attendees.join(', ') || 'Not specified'}`,
        ]

        if (minutes && typeof minutes === 'object') {
            const m = minutes as Record<string, unknown>
            if (m.summary) {
                contextParts.push(`\nSummary: ${m.summary}`)
            }
            if (Array.isArray(m.keyPoints) && m.keyPoints.length > 0) {
                contextParts.push(`\nKey Points:\n${m.keyPoints.map((p: string) => `- ${p}`).join('\n')}`)
            }
            if (Array.isArray(m.decisions) && m.decisions.length > 0) {
                contextParts.push(`\nDecisions:\n${m.decisions.map((d: { text: string }) => `- ${d.text}`).join('\n')}`)
            }
            if (Array.isArray(m.actionItems) && m.actionItems.length > 0) {
                contextParts.push(`\nAction Items:\n${m.actionItems.map((a: { text: string; assignee?: string }) =>
                    `- ${a.text}${a.assignee ? ` (${a.assignee})` : ''}`
                ).join('\n')}`)
            }
        }

        // Truncate transcript to avoid context overflow (keep first 4000 chars)
        const truncatedTranscript = typeof transcript === 'string'
            ? transcript.slice(0, 4000) + (transcript.length > 4000 ? '\n...[truncated]' : '')
            : String(transcript).slice(0, 4000)

        if (truncatedTranscript) {
            contextParts.push(`\nTranscript:\n${truncatedTranscript}`)
        }

        const context = contextParts.join('\n')

        // Build the prompt
        const systemPrompt = `You are a helpful meeting assistant. Answer questions about the meeting based on the provided context.
Be concise and specific. If you don't know something or it wasn't discussed, say so clearly.
Do not make up information that is not in the context.`

        const userPrompt = `MEETING CONTEXT:
${context}

USER QUESTION: ${question}

Provide a helpful, concise answer based on the meeting context above.`

        // Get LLM provider and generate response
        const provider = getLLMProvider()
        const answer = await provider.complete(userPrompt, {
            systemPrompt,
        })

        return NextResponse.json({
            answer: answer.trim(),
            sources: [], // Could be enhanced to include specific references
        })
    } catch (error) {
        console.error("Error in chat:", error)

        // Handle AI_NOT_CONFIGURED error from provider
        if (error instanceof Error && error.message === "AI_NOT_CONFIGURED") {
            return NextResponse.json(
                {
                    error: "AI_NOT_CONFIGURED",
                    message: "AI chat is not configured.",
                },
                { status: 503 }
            )
        }

        return NextResponse.json(
            {
                error: "Failed to process question",
                message: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        )
    }
}

/**
 * GET /api/ai/chat
 * Check if AI chat is available
 */
export async function GET() {
    return NextResponse.json({
        configured: isAIConfigured(),
    })
}
