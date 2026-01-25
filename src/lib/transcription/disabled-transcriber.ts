/**
 * Disabled Transcriber
 * Used when transcription is not configured
 */
import { Transcriber, TranscriptionResult } from './transcriber'

export class DisabledTranscriber implements Transcriber {
    isConfigured(): boolean {
        return false
    }

    getName(): string {
        return 'Disabled'
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async transcribe(_filePath: string): Promise<TranscriptionResult> {
        throw new Error('TRANSCRIPTION_NOT_CONFIGURED')
    }
}
