import { NextRequest, NextResponse } from "next/server"
import { requireUserId, requireMeetingOwnership } from "@/lib/auth/guards"
import { prisma } from "@/lib/db/prisma"
import { getStorageProvider } from "@/lib/storage/storage-provider"
import { getTranscriber, isTranscriptionConfigured } from "@/lib/transcription/transcriber"
import * as fs from 'fs/promises'
import * as path from 'path'
import * as os from 'os'

const MAX_FILE_SIZE = 200 * 1024 * 1024 // 200MB
const ALLOWED_TYPES = [
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/m4a",
    "audio/wav",
    "audio/webm",
    "audio/ogg",
    "video/mp4",
    "video/webm",
]

/**
 * POST /api/transcribe
 * Upload audio file and transcribe using configured provider
 * 
 * Supports two modes:
 * 1. With meetingId: Transcribes and links to existing meeting
 * 2. Without meetingId: Just transcribes and returns result (for new meeting flow)
 */
export async function POST(request: NextRequest) {
    try {
        // Check auth
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        // Check if transcription is configured
        if (!isTranscriptionConfigured()) {
            return NextResponse.json(
                {
                    error: "TRANSCRIPTION_NOT_CONFIGURED",
                    message: "Transcription service is not configured. Set TRANSCRIBE_PROVIDER in .env.local",
                },
                { status: 503 }
            )
        }

        // Parse multipart form data
        const formData = await request.formData()

        // Support both "file" and "audio" field names for compatibility
        let file = formData.get("file") as File | null
        if (!file) {
            file = formData.get("audio") as File | null
        }

        const meetingId = formData.get("meetingId") as string | null

        if (!file) {
            return NextResponse.json(
                { error: "No file provided", message: "Please select an audio file to upload" },
                { status: 400 }
            )
        }

        // If meetingId is provided, verify ownership
        if (meetingId) {
            const ownershipResult = await requireMeetingOwnership(meetingId, userId)
            if (ownershipResult.response) {
                return ownershipResult.response
            }
        }

        // Validate file type
        if (!ALLOWED_TYPES.includes(file.type)) {
            return NextResponse.json(
                { error: "Invalid file type", message: "Allowed: mp3, m4a, wav, webm, ogg, mp4" },
                { status: 400 }
            )
        }

        // Validate file size
        if (file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                { error: "File too large", message: "Maximum size is 200MB." },
                { status: 413 }
            )
        }

        // Read file buffer
        const arrayBuffer = await file.arrayBuffer()
        const buffer = Buffer.from(arrayBuffer)

        // Store file using storage provider
        const storage = await getStorageProvider()
        const storagePath = await storage.upload(buffer, file.name, file.type)

        // For local transcription, we need to save to a temp file
        const tempDir = os.tmpdir()
        const tempFilePath = path.join(tempDir, `notella-${Date.now()}-${file.name}`)
        await fs.writeFile(tempFilePath, buffer)

        let transcript: string
        let textFormatted: string | undefined
        let language: string | undefined
        let duration: number | undefined
        let segments: { start: number; end: number; text: string }[] | undefined
        let durationMs: number | undefined

        try {
            // Get transcriber and transcribe
            const transcriber = await getTranscriber()
            console.log(`[Transcribe] Using transcriber: ${transcriber.getName()}`)

            const result = await transcriber.transcribe(tempFilePath)
            transcript = result.text
            textFormatted = result.textFormatted || result.text
            language = result.language
            duration = result.duration
            durationMs = result.durationMs
            segments = result.segments

            console.log(`[Transcribe] Success: ${transcript.slice(0, 100)}...`)
            if (segments) {
                console.log(`[Transcribe] Segments: ${segments.length}`)
            }
        } finally {
            // Clean up temp file
            try {
                await fs.unlink(tempFilePath)
            } catch (e) {
                console.warn('[Transcribe] Failed to clean up temp file:', e)
            }
        }

        // If meetingId provided, save transcript as artifact and update meeting
        let artifactId: string | undefined
        if (meetingId) {
            artifactId = `${meetingId}-transcript-${Date.now()}`

            // Store rich transcript content with both formatted and raw text
            const transcriptContent = JSON.stringify({
                textFormatted: textFormatted || transcript,
                textRaw: transcript,
                segments: segments || [],
                language,
                durationMs,
            })

            await prisma.artifact.upsert({
                where: { id: artifactId },
                create: {
                    id: artifactId,
                    meetingId,
                    type: "TRANSCRIPT",
                    content: transcriptContent,
                    version: 1,
                },
                update: {
                    content: transcriptContent,
                    version: { increment: 1 },
                },
            })

            // Update meeting with audio file path
            await prisma.meeting.update({
                where: { id: meetingId },
                data: {
                    audioPath: storagePath,
                },
            })
        }

        return NextResponse.json({
            success: true,
            transcript: textFormatted || transcript,
            transcriptRaw: transcript,
            language,
            duration,
            durationMs,
            segments,
            artifactId,
            audioPath: storagePath,
        })
    } catch (error) {
        console.error("Transcription error:", error)

        // Type guard for TranscriptionError with details
        const transcribeError = error as {
            message?: string
            details?: { exitCode: number | null; stderr: string; stdout: string }
        }

        if (error instanceof Error && error.message === "TRANSCRIPTION_NOT_CONFIGURED") {
            return NextResponse.json(
                {
                    error: "TRANSCRIPTION_NOT_CONFIGURED",
                    message: "Transcription service is not configured.",
                },
                { status: 503 }
            )
        }

        // Check for dependency errors (return 503 - Service Unavailable)
        const errorMessage = transcribeError.message || "Unknown error"
        if (errorMessage.includes("DEPENDENCY_MISSING")) {
            return NextResponse.json(
                {
                    error: "DEPENDENCY_MISSING",
                    message: errorMessage.replace("DEPENDENCY_MISSING: ", ""),
                    details: transcribeError.details ? {
                        exitCode: transcribeError.details.exitCode,
                        stderr: transcribeError.details.stderr?.slice(0, 4096),
                        stdout: transcribeError.details.stdout?.slice(0, 4096),
                    } : undefined,
                },
                { status: 503 }
            )
        }

        // Check for file not found
        if (errorMessage.includes("FILE_NOT_FOUND")) {
            return NextResponse.json(
                {
                    error: "FILE_NOT_FOUND",
                    message: errorMessage.replace("FILE_NOT_FOUND: ", ""),
                },
                { status: 400 }
            )
        }

        // Return detailed error for other failures
        return NextResponse.json(
            {
                error: "TRANSCRIPTION_FAILED",
                message: `Transcription failed. You can paste the transcript manually instead.`,
                details: transcribeError.details ? {
                    exitCode: transcribeError.details.exitCode,
                    stderr: transcribeError.details.stderr?.slice(0, 4096),
                    stdout: transcribeError.details.stdout?.slice(0, 4096),
                } : {
                    message: errorMessage
                },
            },
            { status: 500 }
        )
    }
}

/**
 * GET /api/transcribe
 * Check if transcription is available
 */
export async function GET() {
    const configured = isTranscriptionConfigured()
    const provider = process.env.TRANSCRIBE_PROVIDER || 'disabled'
    const model = process.env.TRANSCRIBE_MODEL || 'small'

    return NextResponse.json({
        configured,
        provider,
        model,
        maxFileSize: MAX_FILE_SIZE,
        allowedTypes: ALLOWED_TYPES,
    })
}
