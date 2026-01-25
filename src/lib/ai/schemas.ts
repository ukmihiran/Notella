import { z } from 'zod'
import { MeetingType } from '@/types'

// ============================================================================
// AI RESPONSE SCHEMAS
// ============================================================================

/**
 * Schema for a single decision extracted from meeting
 */
export const DecisionSchema = z.object({
    text: z.string().min(1).describe('The decision that was made'),
    owner: z.preprocess(
        (val) => (val === null ? undefined : val),
        z.string().optional()
    ).describe('Person responsible for the decision'),
})
export type Decision = z.infer<typeof DecisionSchema>

/**
 * Schema for a single action item extracted from meeting
 * Note: LLMs may return null instead of undefined for optional fields
 * We use preprocess to normalize these values
 */
export const ActionItemAISchema = z.object({
    text: z.string().describe('Description of the action item'),
    assignee: z.preprocess(
        (val) => (val === null ? undefined : val),
        z.string().optional()
    ).describe('Person assigned to this action'),
    dueDate: z.preprocess(
        (val) => (val === null ? undefined : val),
        z.string().optional()
    ).describe('Due date if mentioned (ISO format)'),
    priority: z.preprocess(
        (val) => {
            // Normalize priority values from LLM
            if (typeof val === 'string') {
                const lower = val.toLowerCase()
                if (lower === 'high' || lower === 'hi') return 'high'
                if (lower === 'medium' || lower === 'med' || lower === 'mid') return 'med'
                if (lower === 'low' || lower === 'lo') return 'low'
            }
            return val ?? 'med' // Default to medium
        },
        z.enum(['low', 'med', 'high'])
    ).describe('Priority level'),
    confidence: z.preprocess(
        (val) => (val === null || val === undefined ? 0.8 : val),
        z.number().min(0).max(1)
    ).describe('Confidence score 0-1'),
})
export type ActionItemAI = z.infer<typeof ActionItemAISchema>

/**
 * Complete meeting minutes schema - the main output from AI summarization
 */
export const MeetingMinutesSchema = z.object({
    summary: z.string().describe('Brief 2-3 sentence summary of the meeting'),
    keyPoints: z.array(z.string()).describe('Key discussion points'),
    decisions: z.array(DecisionSchema).describe('Decisions made during the meeting'),
    actionItems: z.array(ActionItemAISchema).describe('Action items identified'),
    risks: z.array(z.string()).describe('Risks or blockers mentioned'),
    questions: z.array(z.string()).describe('Open questions that need follow-up'),
})
export type MeetingMinutes = z.infer<typeof MeetingMinutesSchema>

/**
 * Schema for chat response
 */
export const ChatResponseSchema = z.object({
    answer: z.string().describe('The answer to the user question'),
    sources: z.array(z.object({
        timestamp: z.string().optional(),
        text: z.string(),
    })).describe('Source references from the transcript'),
})
export type ChatResponse = z.infer<typeof ChatResponseSchema>

// ============================================================================
// VALIDATION HELPERS
// ============================================================================

export function validateMeetingMinutes(data: unknown): MeetingMinutes {
    return MeetingMinutesSchema.parse(data)
}

export function safeParseMeetingMinutes(data: unknown): { success: true; data: MeetingMinutes } | { success: false; error: z.ZodError } {
    const result = MeetingMinutesSchema.safeParse(data)
    return result
}

export function validateChatResponse(data: unknown): ChatResponse {
    return ChatResponseSchema.parse(data)
}

// ============================================================================
// SAMPLE DATA FOR TESTING
// ============================================================================

export const SAMPLE_MEETING_MINUTES: MeetingMinutes = {
    summary: 'Weekly sync meeting to discuss project progress and upcoming milestones.',
    keyPoints: [
        'Project is on track for Q2 deadline',
        'New team member starting next week',
        'Budget approved for additional tooling',
    ],
    decisions: [
        { text: 'Move to bi-weekly releases', owner: 'Sarah' },
        { text: 'Adopt new testing framework', owner: 'Mike' },
    ],
    actionItems: [
        {
            text: 'Prepare onboarding materials for new hire',
            assignee: 'Sarah',
            dueDate: '2024-01-20',
            priority: 'high',
            confidence: 0.95,
        },
        {
            text: 'Research testing framework options',
            assignee: 'Mike',
            priority: 'med',
            confidence: 0.85,
        },
    ],
    risks: [
        'Potential delay if new hire onboarding takes longer than expected',
    ],
    questions: [
        'Should we include stakeholders in next review?',
        'What is the budget for Q3?',
    ],
}

// ============================================================================
// EXPORTS FOR TESTING
// ============================================================================

export const schemas = {
    MeetingMinutesSchema,
    ChatResponseSchema,
    DecisionSchema,
    ActionItemAISchema,
}
