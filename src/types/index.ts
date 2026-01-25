import { z } from 'zod'

// Meeting Types
export const MeetingTypeEnum = z.enum([
    'ONE_ON_ONE',
    'TEAM',
    'STANDUP',
    'INTERVIEW',
    'CUSTOMER',
    'CUSTOM',
])
export type MeetingType = z.infer<typeof MeetingTypeEnum>

// Priority
export const PriorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH'])
export type Priority = z.infer<typeof PriorityEnum>

// Action Item Status
export const ActionItemStatusEnum = z.enum(['OPEN', 'IN_PROGRESS', 'DONE'])
export type ActionItemStatus = z.infer<typeof ActionItemStatusEnum>

// Create Meeting Input
export const CreateMeetingSchema = z.object({
    title: z.string().min(1, 'Title is required').max(200),
    meetingType: MeetingTypeEnum,
    startTime: z.string().datetime(),
    attendees: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    transcript: z.string().optional(),
    audioPath: z.string().optional(),
})
export type CreateMeetingInput = z.infer<typeof CreateMeetingSchema>

// Update Meeting Input
export const UpdateMeetingSchema = CreateMeetingSchema.partial()
export type UpdateMeetingInput = z.infer<typeof UpdateMeetingSchema>

// Create Action Item
export const CreateActionItemSchema = z.object({
    meetingId: z.string(),
    text: z.string().min(1),
    assignee: z.string().optional(),
    dueDate: z.string().datetime().optional(),
    priority: PriorityEnum.default('MEDIUM'),
    confidence: z.number().min(0).max(1).default(1),
    sourceTimestamp: z.string().optional(),
})
export type CreateActionItemInput = z.infer<typeof CreateActionItemSchema>

// Update Action Item
export const UpdateActionItemSchema = z.object({
    text: z.string().min(1).optional(),
    assignee: z.string().optional(),
    dueDate: z.string().datetime().optional().nullable(),
    status: ActionItemStatusEnum.optional(),
    priority: PriorityEnum.optional(),
})
export type UpdateActionItemInput = z.infer<typeof UpdateActionItemSchema>

// Search Params
export const SearchParamsSchema = z.object({
    query: z.string().optional(),
    meetingType: MeetingTypeEnum.optional(),
    attendee: z.string().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    hasOpenActions: z.boolean().optional(),
    page: z.number().int().positive().default(1),
    limit: z.number().int().positive().max(100).default(20),
})
export type SearchParams = z.infer<typeof SearchParamsSchema>

// Share Link
export const CreateShareLinkSchema = z.object({
    meetingId: z.string(),
    expiresInDays: z.number().int().positive().optional(),
    includePrivateNotes: z.boolean().default(false),
})
export type CreateShareLinkInput = z.infer<typeof CreateShareLinkSchema>

// User Registration - NIST SP 800-63B Password Guidelines
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,64}$/
export const RegisterUserSchema = z.object({
    email: z.string().email('Invalid email address'),
    password: z.string()
        .min(8, 'Password must be at least 8 characters')
        .max(64, 'Password must be at most 64 characters')
        .regex(
            passwordRegex,
            'Password must contain at least one uppercase letter, one lowercase letter, and one number'
        ),
    name: z.string().min(1, 'Name is required').max(100),
})
export type RegisterUserInput = z.infer<typeof RegisterUserSchema>

// User Login
export const LoginUserSchema = z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
})
export type LoginUserInput = z.infer<typeof LoginUserSchema>

// Transcript Entry
export const TranscriptEntrySchema = z.object({
    speaker: z.string(),
    timestamp: z.string(),
    text: z.string(),
})
export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>

// Meeting with relations type
export interface MeetingWithRelations {
    id: string
    userId: string
    title: string
    meetingType: MeetingType
    startTime: Date
    attendees: string[]
    tags: string[]
    audioPath: string | null
    artifacts: ArtifactData[]
    actionItems: ActionItemData[]
    shareLinks: ShareLinkData[]
    createdAt: Date
    updatedAt: Date
}

export interface ArtifactData {
    id: string
    meetingId: string
    type: string
    content: string
    version: number
    createdAt: Date
}

export interface ActionItemData {
    id: string
    meetingId: string
    text: string
    assignee: string | null
    dueDate: Date | null
    status: ActionItemStatus
    priority: Priority
    confidence: number
    sourceTimestamp: string | null
    createdAt: Date
    updatedAt: Date
}

export interface ShareLinkData {
    id: string
    meetingId: string
    token: string
    expiresAt: Date | null
    includePrivateNotes: boolean
    createdAt: Date
}

// Dashboard Stats
export interface DashboardStats {
    totalMeetings: number
    totalActionItems: number
    openActionItems: number
    overdueActionItems: number
    recentMeetings: MeetingWithRelations[]
    upcomingMeetings: MeetingWithRelations[]
}
