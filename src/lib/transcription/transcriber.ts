/**
 * Transcriber Interface
 * Abstraction layer for audio transcription providers
 */

export interface TranscriptionSegment {
    /** Segment start time in seconds */
    start: number
    /** Segment end time in seconds */
    end: number
    /** Segment text */
    text: string
}

export interface TranscriptionResult {
    /** The transcribed text (raw, space-joined) */
    text: string
    /** Formatted text with paragraph breaks based on pauses */
    textFormatted?: string
    /** Detected language code (e.g., 'en', 'es') */
    language?: string
    /** Audio duration in seconds */
    duration?: number
    /** Audio duration in milliseconds */
    durationMs?: number
    /** Language detection probability (0-1) */
    languageProbability?: number
    /** Processing time in milliseconds */
    processingTimeMs?: number
    /** Transcript segments with timestamps */
    segments?: TranscriptionSegment[]
}

export interface Transcriber {
    /**
     * Transcribe an audio file
     * @param filePath - Absolute path to the audio file
     */
    transcribe(filePath: string): Promise<TranscriptionResult>

    /**
     * Check if the transcriber is configured and ready
     */
    isConfigured(): boolean

    /**
     * Get the transcriber name
     */
    getName(): string
}

/**
 * Supported transcription provider types
 */
export type TranscriberType = 'local' | 'openai' | 'disabled'

/**
 * Check if transcription is configured based on the selected provider
 */
export function isTranscriptionConfigured(): boolean {
    const providerType = (process.env.TRANSCRIBE_PROVIDER || 'disabled') as TranscriberType

    if (providerType === 'local') {
        // Local transcription just needs the model to be specified (or uses default)
        return true
    }

    if (providerType === 'openai') {
        return !!process.env.OPENAI_API_KEY
    }

    return false
}

/**
 * Get the configured transcriber
 * Returns disabled transcriber if configuration is missing
 */
export async function getTranscriber(): Promise<Transcriber> {
    const providerType = (process.env.TRANSCRIBE_PROVIDER || 'disabled') as TranscriberType

    if (providerType === 'local') {
        const { LocalWhisperTranscriber } = await import('./local-whisper-transcriber')
        return new LocalWhisperTranscriber()
    }

    if (providerType === 'openai') {
        const { OpenAIWhisperTranscriber } = await import('./openai-whisper-transcriber')
        const transcriber = new OpenAIWhisperTranscriber()
        if (transcriber.isConfigured()) {
            return transcriber
        }
    }

    // Return disabled transcriber
    const { DisabledTranscriber } = await import('./disabled-transcriber')
    return new DisabledTranscriber()
}
