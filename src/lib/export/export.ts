import { MeetingWithRelations } from '@/types'
import { formatDate, formatTime, parseJSON } from '@/lib/utils'
import { MeetingMinutes } from '@/lib/ai/schemas'

/**
 * Export meeting to Markdown format
 */
export function exportToMarkdown(
    meeting: MeetingWithRelations,
    options: { includePrivateNotes?: boolean } = {}
): string {
    const { includePrivateNotes = false } = options

    // Find the latest minutes artifact
    const minutesArtifact = meeting.artifacts
        .filter(a => a.type === 'MINUTES')
        .sort((a, b) => b.version - a.version)[0]

    const minutes: MeetingMinutes | null = minutesArtifact
        ? parseJSON<MeetingMinutes>(minutesArtifact.content, null as unknown as MeetingMinutes)
        : null

    // Find transcript
    const transcriptArtifact = meeting.artifacts.find(a => a.type === 'TRANSCRIPT')

    // Find private notes
    const privateNotesArtifact = meeting.artifacts.find(a => a.type === 'PRIVATE_NOTES')

    const lines: string[] = []

    // Header
    lines.push(`# ${meeting.title}`)
    lines.push('')
    lines.push(`**Date:** ${formatDate(meeting.startTime)} at ${formatTime(meeting.startTime)}`)
    lines.push(`**Type:** ${formatMeetingType(meeting.meetingType)}`)
    if (meeting.attendees.length > 0) {
        lines.push(`**Attendees:** ${meeting.attendees.join(', ')}`)
    }
    if (meeting.tags.length > 0) {
        lines.push(`**Tags:** ${meeting.tags.join(', ')}`)
    }
    lines.push('')

    // Summary
    if (minutes?.summary) {
        lines.push('## Summary')
        lines.push('')
        lines.push(minutes.summary)
        lines.push('')
    }

    // Key Points
    if (minutes?.keyPoints && minutes.keyPoints.length > 0) {
        lines.push('## Key Points')
        lines.push('')
        minutes.keyPoints.forEach(point => {
            lines.push(`- ${point}`)
        })
        lines.push('')
    }

    // Decisions
    if (minutes?.decisions && minutes.decisions.length > 0) {
        lines.push('## Decisions')
        lines.push('')
        minutes.decisions.forEach(decision => {
            const owner = decision.owner ? ` *(${decision.owner})*` : ''
            lines.push(`- ${decision.text}${owner}`)
        })
        lines.push('')
    }

    // Action Items
    if (meeting.actionItems.length > 0) {
        lines.push('## Action Items')
        lines.push('')
        lines.push('| Task | Assignee | Due Date | Priority | Status |')
        lines.push('|------|----------|----------|----------|--------|')
        meeting.actionItems.forEach(item => {
            const dueDate = item.dueDate ? formatDate(item.dueDate) : '-'
            lines.push(`| ${item.text} | ${item.assignee || '-'} | ${dueDate} | ${item.priority} | ${item.status} |`)
        })
        lines.push('')
    }

    // Risks
    if (minutes?.risks && minutes.risks.length > 0) {
        lines.push('## Risks & Blockers')
        lines.push('')
        minutes.risks.forEach(risk => {
            lines.push(`- ⚠️ ${risk}`)
        })
        lines.push('')
    }

    // Open Questions
    if (minutes?.questions && minutes.questions.length > 0) {
        lines.push('## Open Questions')
        lines.push('')
        minutes.questions.forEach(question => {
            lines.push(`- ❓ ${question}`)
        })
        lines.push('')
    }

    // Private Notes (if included)
    if (includePrivateNotes && privateNotesArtifact) {
        lines.push('## Private Notes')
        lines.push('')
        lines.push(privateNotesArtifact.content)
        lines.push('')
    }

    // Transcript (abbreviated)
    if (transcriptArtifact) {
        lines.push('---')
        lines.push('')
        lines.push('## Transcript')
        lines.push('')
        lines.push('<details>')
        lines.push('<summary>Click to expand transcript</summary>')
        lines.push('')
        lines.push('```')
        lines.push(transcriptArtifact.content)
        lines.push('```')
        lines.push('')
        lines.push('</details>')
    }

    return lines.join('\n')
}

/**
 * Export meeting to PDF format
 * Returns a blob that can be downloaded
 */
export async function exportToPDF(
    meeting: MeetingWithRelations,
    options: { includePrivateNotes?: boolean } = {}
): Promise<Blob> {
    // For server-side, we'll use jspdf
    const { jsPDF } = await import('jspdf')

    const doc = new jsPDF()
    let y = 20

    // Title
    doc.setFontSize(20)
    doc.text(meeting.title, 20, y)
    y += 15

    // Metadata
    doc.setFontSize(10)
    doc.text(`Date: ${formatDate(meeting.startTime)} at ${formatTime(meeting.startTime)}`, 20, y)
    y += 6
    doc.text(`Type: ${formatMeetingType(meeting.meetingType)}`, 20, y)
    y += 6
    if (meeting.attendees.length > 0) {
        doc.text(`Attendees: ${meeting.attendees.join(', ')}`, 20, y)
        y += 6
    }
    y += 10

    // Find minutes
    const minutesArtifact = meeting.artifacts
        .filter(a => a.type === 'MINUTES')
        .sort((a, b) => b.version - a.version)[0]

    const minutes: MeetingMinutes | null = minutesArtifact
        ? parseJSON<MeetingMinutes>(minutesArtifact.content, null as unknown as MeetingMinutes)
        : null

    // Summary
    if (minutes?.summary) {
        doc.setFontSize(14)
        doc.text('Summary', 20, y)
        y += 8
        doc.setFontSize(10)
        const summaryLines = doc.splitTextToSize(minutes.summary, 170)
        doc.text(summaryLines, 20, y)
        y += summaryLines.length * 5 + 10
    }

    // Key Points
    if (minutes?.keyPoints && minutes.keyPoints.length > 0) {
        if (y > 250) { doc.addPage(); y = 20 }
        doc.setFontSize(14)
        doc.text('Key Points', 20, y)
        y += 8
        doc.setFontSize(10)
        minutes.keyPoints.forEach(point => {
            if (y > 270) { doc.addPage(); y = 20 }
            const lines = doc.splitTextToSize(`• ${point}`, 170)
            doc.text(lines, 20, y)
            y += lines.length * 5 + 2
        })
        y += 8
    }

    // Action Items
    if (meeting.actionItems.length > 0) {
        if (y > 250) { doc.addPage(); y = 20 }
        doc.setFontSize(14)
        doc.text('Action Items', 20, y)
        y += 8
        doc.setFontSize(10)
        meeting.actionItems.forEach(item => {
            if (y > 270) { doc.addPage(); y = 20 }
            const assignee = item.assignee ? ` (${item.assignee})` : ''
            const dueDate = item.dueDate ? ` - Due: ${formatDate(item.dueDate)}` : ''
            const lines = doc.splitTextToSize(`• ${item.text}${assignee}${dueDate}`, 170)
            doc.text(lines, 20, y)
            y += lines.length * 5 + 2
        })
    }

    return doc.output('blob')
}

function formatMeetingType(type: string): string {
    const typeMap: Record<string, string> = {
        ONE_ON_ONE: '1:1 Meeting',
        TEAM: 'Team Meeting',
        STANDUP: 'Standup',
        INTERVIEW: 'Interview',
        CUSTOMER: 'Customer Meeting',
        CUSTOM: 'Meeting',
    }
    return typeMap[type] || type
}
