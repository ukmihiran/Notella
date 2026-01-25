import { describe, it, expect } from 'vitest'
import {
    MeetingMinutesSchema,
    ChatResponseSchema,
    DecisionSchema,
    ActionItemAISchema,
    SAMPLE_MEETING_MINUTES,
    validateMeetingMinutes,
    safeParseMeetingMinutes,
} from '@/lib/ai/schemas'
import {
    prompts,
    allPromptTemplates,
    getPromptForMeetingType,
} from '@/lib/ai/prompts'

describe('AI Schemas', () => {
    describe('MeetingMinutesSchema', () => {
        it('should validate valid meeting minutes', () => {
            const result = MeetingMinutesSchema.safeParse(SAMPLE_MEETING_MINUTES)
            expect(result.success).toBe(true)
        })

        it('should reject missing required fields', () => {
            const invalid = {
                summary: 'Test',
                // missing keyPoints, decisions, actionItems, risks, questions
            }
            const result = MeetingMinutesSchema.safeParse(invalid)
            expect(result.success).toBe(false)
        })

        it('should reject invalid priority', () => {
            const invalid = {
                ...SAMPLE_MEETING_MINUTES,
                actionItems: [{
                    text: 'Test action',
                    priority: 'critical', // invalid
                    confidence: 0.9,
                }],
            }
            const result = MeetingMinutesSchema.safeParse(invalid)
            expect(result.success).toBe(false)
        })

        it('should accept action items without optional fields', () => {
            const valid = {
                ...SAMPLE_MEETING_MINUTES,
                actionItems: [{
                    text: 'Test action',
                    priority: 'med',
                    confidence: 0.9,
                }],
            }
            const result = MeetingMinutesSchema.safeParse(valid)
            expect(result.success).toBe(true)
        })

        it('should validate confidence is between 0 and 1', () => {
            const invalid = {
                ...SAMPLE_MEETING_MINUTES,
                actionItems: [{
                    text: 'Test action',
                    priority: 'high',
                    confidence: 1.5, // invalid - over 1
                }],
            }
            const result = MeetingMinutesSchema.safeParse(invalid)
            expect(result.success).toBe(false)
        })
    })

    describe('DecisionSchema', () => {
        it('should validate decision with owner', () => {
            const result = DecisionSchema.safeParse({
                text: 'We will use TypeScript',
                owner: 'John',
            })
            expect(result.success).toBe(true)
        })

        it('should validate decision without owner', () => {
            const result = DecisionSchema.safeParse({
                text: 'We will use TypeScript',
            })
            expect(result.success).toBe(true)
        })

        it('should reject empty text', () => {
            const result = DecisionSchema.safeParse({
                text: '',
            })
            expect(result.success).toBe(false)
        })
    })

    describe('ActionItemAISchema', () => {
        it('should validate complete action item', () => {
            const result = ActionItemAISchema.safeParse({
                text: 'Complete the feature',
                assignee: 'Jane',
                dueDate: '2024-01-20',
                priority: 'high',
                confidence: 0.95,
            })
            expect(result.success).toBe(true)
        })

        it('should validate minimal action item', () => {
            const result = ActionItemAISchema.safeParse({
                text: 'Do something',
                priority: 'low',
                confidence: 0.5,
            })
            expect(result.success).toBe(true)
        })
    })

    describe('ChatResponseSchema', () => {
        it('should validate chat response with sources', () => {
            const result = ChatResponseSchema.safeParse({
                answer: 'The meeting decided to use TypeScript.',
                sources: [
                    { timestamp: '00:05:30', text: 'We should use TypeScript' },
                    { text: 'Everyone agreed' },
                ],
            })
            expect(result.success).toBe(true)
        })

        it('should validate chat response without sources', () => {
            const result = ChatResponseSchema.safeParse({
                answer: 'No relevant information found.',
                sources: [],
            })
            expect(result.success).toBe(true)
        })
    })

    describe('validateMeetingMinutes', () => {
        it('should return parsed data for valid input', () => {
            const result = validateMeetingMinutes(SAMPLE_MEETING_MINUTES)
            expect(result.summary).toBe(SAMPLE_MEETING_MINUTES.summary)
        })

        it('should throw for invalid input', () => {
            expect(() => validateMeetingMinutes({ invalid: true })).toThrow()
        })
    })

    describe('safeParseMeetingMinutes', () => {
        it('should return success for valid input', () => {
            const result = safeParseMeetingMinutes(SAMPLE_MEETING_MINUTES)
            expect(result.success).toBe(true)
        })

        it('should return error for invalid input', () => {
            const result = safeParseMeetingMinutes({ invalid: true })
            expect(result.success).toBe(false)
        })
    })
})

describe('AI Prompts', () => {
    describe('Prompt templates', () => {
        it('should have all required prompt types', () => {
            expect(prompts.SYSTEM_PROMPT).toBeDefined()
            expect(prompts.ONE_ON_ONE_PROMPT).toBeDefined()
            expect(prompts.TEAM_MEETING_PROMPT).toBeDefined()
            expect(prompts.STANDUP_PROMPT).toBeDefined()
            expect(prompts.INTERVIEW_PROMPT).toBeDefined()
            expect(prompts.CUSTOMER_MEETING_PROMPT).toBeDefined()
            expect(prompts.RAG_CHAT_PROMPT).toBeDefined()
        })

        it('all prompts should be non-empty strings', () => {
            allPromptTemplates.forEach((prompt) => {
                expect(typeof prompt).toBe('string')
                expect(prompt.length).toBeGreaterThan(0)
            })
        })

        it('prompts should contain transcript placeholder', () => {
            expect(prompts.ONE_ON_ONE_PROMPT).toContain('{{transcript}}')
            expect(prompts.TEAM_MEETING_PROMPT).toContain('{{transcript}}')
            expect(prompts.STANDUP_PROMPT).toContain('{{transcript}}')
        })

        it('RAG prompt should contain question placeholder', () => {
            expect(prompts.RAG_CHAT_PROMPT).toContain('{{question}}')
        })
    })

    describe('getPromptForMeetingType', () => {
        it('should return correct prompt for each meeting type', () => {
            expect(getPromptForMeetingType('ONE_ON_ONE')).toBe(prompts.ONE_ON_ONE_PROMPT)
            expect(getPromptForMeetingType('TEAM')).toBe(prompts.TEAM_MEETING_PROMPT)
            expect(getPromptForMeetingType('STANDUP')).toBe(prompts.STANDUP_PROMPT)
            expect(getPromptForMeetingType('INTERVIEW')).toBe(prompts.INTERVIEW_PROMPT)
            expect(getPromptForMeetingType('CUSTOMER')).toBe(prompts.CUSTOMER_MEETING_PROMPT)
            expect(getPromptForMeetingType('CUSTOM')).toBe(prompts.CUSTOM_MEETING_PROMPT)
        })
    })
})
