/**
 * OpenAI Whisper Transcriber
 * Uses OpenAI's Whisper API for transcription
 */
import { Transcriber, TranscriptionResult } from './transcriber'

export class OpenAIWhisperTranscriber implements Transcriber {
    private apiKey: string

    constructor() {
        this.apiKey = process.env.OPENAI_API_KEY || ''
    }

    isConfigured(): boolean {
        return !!this.apiKey
    }

    getName(): string {
        return 'OpenAI Whisper'
    }

    async transcribe(filePath: string): Promise<TranscriptionResult> {
        if (!this.isConfigured()) {
            throw new Error('TRANSCRIPTION_NOT_CONFIGURED')
        }

        // Read file
        const fs = await import('fs/promises')
        const path = await import('path')

        const fileBuffer = await fs.readFile(filePath)
        const filename = path.basename(filePath)

        // Create form data for Whisper API
        const formData = new FormData()
        const blob = new Blob([fileBuffer], { type: 'audio/mpeg' })
        formData.append('file', blob, filename)
        formData.append('model', 'whisper-1')
        formData.append('response_format', 'verbose_json')

        const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
            },
            body: formData,
        })

        if (!response.ok) {
            const errorText = await response.text()
            console.error('OpenAI Whisper API error:', errorText)
            throw new Error(`Transcription failed: ${response.status}`)
        }

        const result = await response.json()

        return {
            text: result.text || '',
            language: result.language,
            duration: result.duration,
        }
    }
}
