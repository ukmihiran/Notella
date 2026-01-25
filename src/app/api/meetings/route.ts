import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { Prisma } from "@prisma/client"
import { CreateMeetingSchema } from "@/types"
import { requireUserId } from "@/lib/auth/guards"

// GET /api/meetings - List all meetings for current user
export async function GET(request: NextRequest) {
    try {
        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const { searchParams } = new URL(request.url)
        const page = parseInt(searchParams.get("page") || "1")
        const limit = parseInt(searchParams.get("limit") || "20")
        const type = searchParams.get("type")
        const search = searchParams.get("search")

        const where: Prisma.MeetingWhereInput = {
            userId, // Only return meetings owned by this user
        }

        if (type) {
            where.meetingType = type
        }

        if (search) {
            where.OR = [
                { title: { contains: search } },
                { attendees: { contains: search } },
            ]
        }

        const [meetings, total] = await Promise.all([
            prisma.meeting.findMany({
                where,
                include: {
                    artifacts: {
                        where: { type: "SUMMARY" },
                        orderBy: { version: "desc" },
                        take: 1,
                    },
                    actionItems: {
                        where: { status: "OPEN" },
                    },
                },
                orderBy: { startTime: "desc" },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.meeting.count({
                where,
            }),
        ])

        return NextResponse.json({
            meetings,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        })
    } catch (error) {
        console.error("Error fetching meetings:", error)
        return NextResponse.json(
            { error: "Failed to fetch meetings" },
            { status: 500 }
        )
    }
}

// POST /api/meetings - Create a new meeting
export async function POST(request: NextRequest) {
    try {
        // Require authentication (includes DB validation per OWASP A07)
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const body = await request.json()

        const result = CreateMeetingSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json(
                { error: "Invalid input", details: result.error.issues },
                { status: 400 }
            )
        }

        const { title, meetingType, startTime, attendees, tags, transcript, audioPath } = result.data

        // Create meeting with optional audioPath
        const meeting = await prisma.meeting.create({
            data: {
                userId,
                title,
                meetingType,
                startTime: new Date(startTime),
                attendees: JSON.stringify(attendees),
                tags: JSON.stringify(tags),
                audioPath: audioPath || null,
            },
        })

        // If transcript is provided, create a TRANSCRIPT artifact
        if (transcript && transcript.trim()) {
            // Check if transcript is already JSON (from audio transcription with segments)
            let transcriptContent: string

            if (transcript.trim().startsWith('{')) {
                // Already JSON with segments - store as-is
                transcriptContent = transcript.trim()
                console.log(`[Meetings] Storing transcript with segments for meeting ${meeting.id}`)
            } else {
                // Plain text - format it
                const { formatTranscriptText } = await import('@/lib/utils/transcript-formatter')
                transcriptContent = formatTranscriptText(transcript)
            }

            await prisma.artifact.create({
                data: {
                    meetingId: meeting.id,
                    type: "TRANSCRIPT",
                    content: transcriptContent,
                    version: 1,
                },
            })
            console.log(`[Meetings] Created TRANSCRIPT artifact for meeting ${meeting.id}`)
        }

        // Fetch the complete meeting with relations
        const meetingWithRelations = await prisma.meeting.findUnique({
            where: { id: meeting.id },
            include: {
                artifacts: true,
                actionItems: true,
            },
        })

        return NextResponse.json(meetingWithRelations, { status: 201 })
    } catch (error) {
        console.error("Error creating meeting:", error)
        return NextResponse.json(
            { error: "Failed to create meeting" },
            { status: 500 }
        )
    }
}
