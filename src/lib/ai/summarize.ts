import { MeetingType } from '@/types'
import { getLLMProvider } from './providers/llm-provider'
import { getPromptForMeetingType, formatTranscriptForAI, formatPlainTextTranscript } from './prompts'
import { MeetingMinutes, validateMeetingMinutes } from './schemas'

export interface TranscriptEntry {
    speaker: string
    timestamp: string
    text: string
}

export interface SummarizeOptions {
    meetingType: MeetingType
    transcript: string | TranscriptEntry[]
}

/**
 * Generate meeting minutes from a transcript
 */
export async function summarizeMeeting(options: SummarizeOptions): Promise<MeetingMinutes> {
    const provider = getLLMProvider()

    // Format transcript
    let transcriptText: string
    if (Array.isArray(options.transcript)) {
        transcriptText = formatTranscriptForAI(options.transcript)
    } else {
        transcriptText = formatPlainTextTranscript(options.transcript)
    }

    // Get the appropriate prompt template
    const promptTemplate = getPromptForMeetingType(options.meetingType)
    const prompt = promptTemplate.replace('{{transcript}}', transcriptText)

    // Generate structured response
    const response = await provider.generateStructured<MeetingMinutes>(prompt)

    // Validate response against schema
    const validated = validateMeetingMinutes(response)

    return validated
}

/**
 * Ask a question about a meeting using RAG
 */
export async function askMeeting(options: {
    question: string
    title: string
    meetingType: string
    date: string
    attendees: string[]
    transcript: string
    minutes: MeetingMinutes | null
}): Promise<{ answer: string; sources: Array<{ timestamp?: string; text: string }> }> {
    const provider = getLLMProvider()

    const prompt = `Answer the following question about this meeting.

MEETING CONTEXT:
Title: ${options.title}
Type: ${options.meetingType}
Date: ${options.date}
Attendees: ${options.attendees.join(', ')}

TRANSCRIPT:
${options.transcript}

MEETING MINUTES:
${options.minutes ? JSON.stringify(options.minutes, null, 2) : 'Not yet generated'}

USER QUESTION:
${options.question}

Provide a helpful answer based only on the information in the meeting context. Include relevant quotes or timestamps when applicable.

Respond with JSON:
{
  "answer": "Your answer here",
  "sources": [{"timestamp": "optional timestamp", "text": "relevant quote"}]
}`

    const response = await provider.generateStructured<{
        answer: string
        sources: Array<{ timestamp?: string; text: string }>
    }>(prompt)

    return response
}

/**
 * Re-generate meeting summary with a new version
 */
export async function regenerateSummary(options: SummarizeOptions): Promise<MeetingMinutes> {
    // This is the same as summarizeMeeting, but we track versioning at the caller level
    return summarizeMeeting(options)
}
