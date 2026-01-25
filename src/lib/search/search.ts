import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@prisma/client'
import { MeetingType, SearchParams } from '@/types'
import { parseJSON } from '@/lib/utils'

export interface SearchResult {
    id: string
    title: string
    meetingType: MeetingType
    startTime: Date
    attendees: string[]
    summary: string | null
    relevance: number
    highlight?: string
}

export interface SearchOptions {
    query?: string
    meetingType?: MeetingType
    attendee?: string
    startDate?: Date
    endDate?: Date
    hasOpenActions?: boolean
    userId: string
    page?: number
    limit?: number
}

/**
 * Search meetings with keyword and optional filters
 */
export async function searchMeetings(options: SearchOptions): Promise<{
    results: SearchResult[]
    total: number
    page: number
    totalPages: number
}> {
    const {
        query,
        meetingType,
        attendee,
        startDate,
        endDate,
        hasOpenActions,
        userId,
        page = 1,
        limit = 20,
    } = options

    // Build where clause
    const where: Prisma.MeetingWhereInput = { userId }

    if (meetingType) {
        where.meetingType = meetingType
    }

    if (startDate) {
        where.startTime = { ...(where.startTime as Record<string, unknown> || {}), gte: startDate }
    }

    if (endDate) {
        where.startTime = { ...(where.startTime as Record<string, unknown> || {}), lte: endDate }
    }

    // Filter by attendee (stored as JSON string)
    if (attendee) {
        where.attendees = { contains: attendee }
    }

    // Get meetings with their artifacts
    const meetings = await prisma.meeting.findMany({
        where,
        include: {
            artifacts: {
                where: { type: 'SUMMARY' },
                orderBy: { version: 'desc' },
                take: 1,
            },
            actionItems: hasOpenActions ? { where: { status: 'OPEN' } } : false,
        },
        orderBy: { startTime: 'desc' },
    })

    // Filter by query if provided (keyword search)
    let filteredMeetings = meetings
    if (query) {
        const lowerQuery = query.toLowerCase()
        filteredMeetings = meetings.filter(m => {
            const titleMatch = m.title.toLowerCase().includes(lowerQuery)
            const summaryMatch = m.artifacts[0]?.content?.toLowerCase().includes(lowerQuery)
            const attendeesMatch = m.attendees.toLowerCase().includes(lowerQuery)
            return titleMatch || summaryMatch || attendeesMatch
        })
    }

    // Filter by hasOpenActions
    if (hasOpenActions) {
        filteredMeetings = filteredMeetings.filter(m =>
            Array.isArray(m.actionItems) && m.actionItems.length > 0
        )
    }

    // Calculate pagination
    const total = filteredMeetings.length
    const totalPages = Math.ceil(total / limit)
    const offset = (page - 1) * limit
    const paginatedMeetings = filteredMeetings.slice(offset, offset + limit)

    // Format results
    const results: SearchResult[] = paginatedMeetings.map((m, i) => ({
        id: m.id,
        title: m.title,
        meetingType: m.meetingType as MeetingType,
        startTime: m.startTime,
        attendees: parseJSON<string[]>(m.attendees, []),
        summary: m.artifacts[0]?.content ? extractSummaryText(m.artifacts[0].content) : null,
        relevance: 1 - (i * 0.01), // Basic relevance score based on order
        highlight: query ? getHighlight(m, query) : undefined,
    }))

    return {
        results,
        total,
        page,
        totalPages,
    }
}

/**
 * Extract summary text from artifact content
 */
function extractSummaryText(content: string): string {
    try {
        const parsed = JSON.parse(content)
        return parsed.summary || content.slice(0, 200)
    } catch {
        return content.slice(0, 200)
    }
}

/**
 * Get a highlight snippet for search results
 */
function getHighlight(meeting: { title: string; attendees: string; artifacts: { content: string }[] }, query: string): string {
    const lowerQuery = query.toLowerCase()

    // Check title
    if (meeting.title.toLowerCase().includes(lowerQuery)) {
        return `Title: ...${highlightMatch(meeting.title, query)}...`
    }

    // Check summary
    const summary = meeting.artifacts[0]?.content
    if (summary) {
        const lowerSummary = summary.toLowerCase()
        const idx = lowerSummary.indexOf(lowerQuery)
        if (idx !== -1) {
            const start = Math.max(0, idx - 40)
            const end = Math.min(summary.length, idx + query.length + 40)
            return `...${highlightMatch(summary.slice(start, end), query)}...`
        }
    }

    return ''
}

/**
 * Wrap matching text with markers
 */
function highlightMatch(text: string, query: string): string {
    const regex = new RegExp(`(${escapeRegex(query)})`, 'gi')
    return text.replace(regex, '**$1**')
}

function escapeRegex(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
