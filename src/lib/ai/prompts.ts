import { MeetingType } from '@/types'

// ============================================================================
// BASE SYSTEM PROMPT
// ============================================================================

export const SYSTEM_PROMPT = `You are an expert meeting analyst AI. Your task is to analyze meeting transcripts and extract structured information accurately and concisely.

Guidelines:
- Be precise and factual - only include information explicitly stated in the transcript
- For action items, only assign people who were explicitly mentioned as responsible
- Use confidence scores to indicate certainty (1.0 = explicitly stated, 0.7-0.9 = strongly implied, < 0.7 = inferred)
- Keep summaries concise but comprehensive
- Identify all concrete decisions made, not just discussion points
- Flag any risks, blockers, or concerns raised
- Note open questions that need follow-up

Always respond with valid JSON matching the required schema.`

// ============================================================================
// MEETING SUMMARIZATION PROMPTS BY TYPE
// ============================================================================

export const MEETING_SUMMARIZATION_BASE = `Analyze the following meeting transcript and extract structured information.

Return a JSON object with the following structure:
{
  "summary": "Brief 2-3 sentence summary of the meeting",
  "keyPoints": ["Array of key discussion points"],
  "decisions": [{"text": "Decision made", "owner": "Person responsible (optional)"}],
  "actionItems": [{
    "text": "Action item description",
    "assignee": "Person assigned (optional)",
    "dueDate": "ISO date if mentioned (optional)",
    "priority": "low|med|high",
    "confidence": 0.0-1.0
  }],
  "risks": ["Array of risks or blockers mentioned"],
  "questions": ["Array of open questions needing follow-up"]
}

TRANSCRIPT:
{{transcript}}`

export const ONE_ON_ONE_PROMPT = `${SYSTEM_PROMPT}

This is a 1:1 meeting between a manager and direct report. Pay special attention to:
- Career development discussions
- Feedback given or received
- Personal goals and progress
- Any concerns or blockers the employee raised
- Follow-up items from previous 1:1s

${MEETING_SUMMARIZATION_BASE}`

export const TEAM_MEETING_PROMPT = `${SYSTEM_PROMPT}

This is a team meeting. Pay special attention to:
- Project status updates
- Cross-functional dependencies
- Resource allocation decisions
- Timeline discussions
- Team-wide announcements

${MEETING_SUMMARIZATION_BASE}`

export const STANDUP_PROMPT = `${SYSTEM_PROMPT}

This is a standup/daily sync meeting. Focus on:
- What each person completed
- What each person is working on next
- Any blockers that need resolution
- Keep the summary very concise

${MEETING_SUMMARIZATION_BASE}`

export const INTERVIEW_PROMPT = `${SYSTEM_PROMPT}

This is an interview. Focus on:
- Candidate's responses to key questions
- Technical skills demonstrated
- Cultural fit indicators
- Strengths and areas of concern
- Hiring recommendation signals (if any)

Note: Be objective and focus only on what was said, not interpretations.

${MEETING_SUMMARIZATION_BASE}`

export const CUSTOMER_MEETING_PROMPT = `${SYSTEM_PROMPT}

This is a customer meeting. Pay special attention to:
- Customer pain points and needs
- Feature requests or product feedback
- Commitments made by either party
- Follow-up actions required
- Any escalation items
- Relationship health indicators

${MEETING_SUMMARIZATION_BASE}`

export const CUSTOM_MEETING_PROMPT = `${SYSTEM_PROMPT}

${MEETING_SUMMARIZATION_BASE}`

// ============================================================================
// PROMPT SELECTOR
// ============================================================================

export function getPromptForMeetingType(meetingType: MeetingType): string {
  const prompts: Record<MeetingType, string> = {
    ONE_ON_ONE: ONE_ON_ONE_PROMPT,
    TEAM: TEAM_MEETING_PROMPT,
    STANDUP: STANDUP_PROMPT,
    INTERVIEW: INTERVIEW_PROMPT,
    CUSTOMER: CUSTOMER_MEETING_PROMPT,
    CUSTOM: CUSTOM_MEETING_PROMPT,
  }
  return prompts[meetingType]
}

// ============================================================================
// RAG CHAT PROMPTS
// ============================================================================

export const RAG_SYSTEM_PROMPT = `You are a helpful assistant that answers questions about a specific meeting based on its transcript and notes.

Guidelines:
- Only answer based on information in the provided context
- If the information isn't in the context, say so clearly
- Reference specific parts of the transcript when relevant
- Be concise but thorough
- If asked about action items or decisions, reference the extracted meeting minutes`

export const RAG_CHAT_PROMPT = `Answer the following question about this meeting.

MEETING CONTEXT:
Title: {{title}}
Type: {{meetingType}}
Date: {{date}}
Attendees: {{attendees}}

TRANSCRIPT:
{{transcript}}

MEETING MINUTES:
{{minutes}}

USER QUESTION:
{{question}}

Provide a helpful answer based only on the information in the meeting context. Include relevant quotes or timestamps when applicable.

Respond with JSON:
{
  "answer": "Your answer here",
  "sources": [{"timestamp": "optional timestamp", "text": "relevant quote"}]
}`

// ============================================================================
// TRANSCRIPT FORMATTING
// ============================================================================

export function formatTranscriptForAI(entries: Array<{ speaker: string; timestamp: string; text: string }>): string {
  return entries
    .map(entry => `[${entry.timestamp}] ${entry.speaker}: ${entry.text}`)
    .join('\n')
}

export function formatPlainTextTranscript(text: string): string {
  // Check if it's JSON format (from audio transcription with segments)
  if (text.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(text)

      // If we have segments with text and timestamps, format nicely
      if (parsed.segments && Array.isArray(parsed.segments)) {
        return parsed.segments
          .map((seg: { start?: number; text: string; speaker?: string }) => {
            const timestamp = seg.start !== undefined
              ? `[${Math.floor(seg.start / 60)}:${String(Math.floor(seg.start % 60)).padStart(2, '0')}]`
              : ''
            const speaker = seg.speaker ? `${seg.speaker}: ` : ''
            return `${timestamp} ${speaker}${seg.text.trim()}`
          })
          .join('\n')
      }

      // Fallback to textFormatted or textRaw
      if (parsed.textFormatted) {
        return parsed.textFormatted
      }
      if (parsed.textRaw) {
        return parsed.textRaw
      }
    } catch {
      // Not valid JSON, treat as plain text
    }
  }

  // If it's already plain text, just return it
  return text.trim()
}

// ============================================================================
// EXPORTS FOR TESTING
// ============================================================================

export const prompts = {
  SYSTEM_PROMPT,
  MEETING_SUMMARIZATION_BASE,
  ONE_ON_ONE_PROMPT,
  TEAM_MEETING_PROMPT,
  STANDUP_PROMPT,
  INTERVIEW_PROMPT,
  CUSTOMER_MEETING_PROMPT,
  CUSTOM_MEETING_PROMPT,
  RAG_SYSTEM_PROMPT,
  RAG_CHAT_PROMPT,
}

export const allPromptTemplates = Object.values(prompts)
