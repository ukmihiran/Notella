/**
 * Transcript formatting utilities
 * Cleans and formats raw transcript for better readability
 */

/**
 * Format raw transcript text for better readability
 * - Collapses repeated whitespace
 * - Adds paragraph breaks after sentence endings
 * - Detects and formats speaker changes
 * - Preserves timestamp markers
 */
export function formatTranscriptText(rawTranscript: string): string {
    if (!rawTranscript || typeof rawTranscript !== 'string') {
        return rawTranscript || ''
    }

    let formatted = rawTranscript.trim()

    // Collapse multiple spaces/tabs to single space
    formatted = formatted.replace(/[ \t]+/g, ' ')

    // Collapse multiple newlines to double newline (paragraph break)
    formatted = formatted.replace(/\n{3,}/g, '\n\n')

    // Add line break after common sentence endings followed by new sentence
    // Pattern: period/question/exclamation + space + uppercase letter
    formatted = formatted.replace(/([.!?])\s+([A-Z])/g, '$1\n$2')

    // Detect speaker patterns and add line breaks
    // Pattern: [Name]: or Name: at start
    formatted = formatted.replace(/(?:^|\n)\s*([A-Z][a-zA-Z\s]+):\s*/gm, '\n\n$1:\n')

    // Detect timestamp patterns and put on their own line
    // Patterns: [00:00:00] or (00:00) or 00:00:00
    formatted = formatted.replace(/(\[?\d{1,2}:\d{2}(?::\d{2})?\]?)/g, '\n$1 ')

    // Clean up any extra whitespace at start of lines
    formatted = formatted.replace(/\n\s+/g, '\n')

    // Remove leading/trailing whitespace
    formatted = formatted.trim()

    // Ensure we don't have too many consecutive newlines
    formatted = formatted.replace(/\n{3,}/g, '\n\n')

    return formatted
}

/**
 * Split transcript into structured segments for better display
 */
export interface TranscriptSegment {
    speaker: string
    timestamp: string
    text: string
}

export function parseTranscriptToSegments(rawTranscript: string): TranscriptSegment[] {
    if (!rawTranscript || typeof rawTranscript !== 'string') {
        return []
    }

    const segments: TranscriptSegment[] = []

    // Try to detect structured format: [timestamp] Speaker: text
    // Using [\s\S] for dotAll behavior (ES2017 compatible)
    const structuredPattern = /\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*([A-Za-z][A-Za-z\s]*?):\s*([\s\S]+?)(?=(?:\[?\d{1,2}:\d{2})|$)/g

    let match
    let hasMatches = false

    while ((match = structuredPattern.exec(rawTranscript)) !== null) {
        hasMatches = true
        segments.push({
            timestamp: match[1].trim(),
            speaker: match[2].trim(),
            text: match[3].trim(),
        })
    }

    // If no structured format detected, try simpler speaker detection
    if (!hasMatches) {
        // Using [\s\S] for dotAll behavior (ES2017 compatible)
        const speakerPattern = /([A-Z][a-zA-Z]+):\s*([\s\S]+?)(?=(?:[A-Z][a-zA-Z]+:)|$)/g

        while ((match = speakerPattern.exec(rawTranscript)) !== null) {
            hasMatches = true
            segments.push({
                timestamp: '',
                speaker: match[1].trim(),
                text: match[2].trim(),
            })
        }
    }

    // If still no structured data, return as single block
    if (!hasMatches) {
        const formattedText = formatTranscriptText(rawTranscript)
        if (formattedText) {
            segments.push({
                timestamp: '',
                speaker: 'Transcript',
                text: formattedText,
            })
        }
    }

    return segments
}

/**
 * Convert raw transcript text to a cleaner display format
 * Used when storing transcript artifact
 */
export function cleanTranscriptForStorage(rawTranscript: string): string {
    return formatTranscriptText(rawTranscript)
}
