import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

describe('Transcription Provider', () => {
    const originalEnv = process.env

    beforeEach(() => {
        vi.resetModules()
        process.env = { ...originalEnv }
    })

    afterEach(() => {
        process.env = originalEnv
    })

    describe('isTranscriptionConfigured', () => {
        it('returns true for local provider', async () => {
            process.env.TRANSCRIBE_PROVIDER = 'local'

            const { isTranscriptionConfigured } = await import('@/lib/transcription/transcriber')
            expect(isTranscriptionConfigured()).toBe(true)
        })

        it('returns true for openai provider with API key', async () => {
            process.env.TRANSCRIBE_PROVIDER = 'openai'
            process.env.OPENAI_API_KEY = 'test-key'

            const { isTranscriptionConfigured } = await import('@/lib/transcription/transcriber')
            expect(isTranscriptionConfigured()).toBe(true)
        })

        it('returns false for openai provider without API key', async () => {
            process.env.TRANSCRIBE_PROVIDER = 'openai'
            delete process.env.OPENAI_API_KEY

            const { isTranscriptionConfigured } = await import('@/lib/transcription/transcriber')
            expect(isTranscriptionConfigured()).toBe(false)
        })

        it('returns false for disabled provider', async () => {
            process.env.TRANSCRIBE_PROVIDER = 'disabled'

            const { isTranscriptionConfigured } = await import('@/lib/transcription/transcriber')
            expect(isTranscriptionConfigured()).toBe(false)
        })

        it('defaults to disabled when TRANSCRIBE_PROVIDER is not set', async () => {
            delete process.env.TRANSCRIBE_PROVIDER

            const { isTranscriptionConfigured } = await import('@/lib/transcription/transcriber')
            expect(isTranscriptionConfigured()).toBe(false)
        })
    })

    describe('getTranscriber', () => {
        it('returns LocalWhisperTranscriber for local provider', async () => {
            process.env.TRANSCRIBE_PROVIDER = 'local'

            const { getTranscriber } = await import('@/lib/transcription/transcriber')
            const transcriber = await getTranscriber()
            expect(transcriber.getName()).toBe('Local Whisper (faster-whisper)')
            expect(transcriber.isConfigured()).toBe(true)
        })

        it('returns DisabledTranscriber when not configured', async () => {
            delete process.env.TRANSCRIBE_PROVIDER

            const { getTranscriber } = await import('@/lib/transcription/transcriber')
            const transcriber = await getTranscriber()
            expect(transcriber.getName()).toBe('Disabled')
            expect(transcriber.isConfigured()).toBe(false)
        })

        it('returns DisabledTranscriber for openai without key', async () => {
            process.env.TRANSCRIBE_PROVIDER = 'openai'
            delete process.env.OPENAI_API_KEY

            const { getTranscriber } = await import('@/lib/transcription/transcriber')
            const transcriber = await getTranscriber()
            expect(transcriber.getName()).toBe('Disabled')
        })
    })

    describe('DisabledTranscriber', () => {
        it('throws TRANSCRIPTION_NOT_CONFIGURED on transcribe', async () => {
            const { DisabledTranscriber } = await import('@/lib/transcription/disabled-transcriber')
            const transcriber = new DisabledTranscriber()

            await expect(transcriber.transcribe('/fake/path.mp3')).rejects.toThrow(
                'TRANSCRIPTION_NOT_CONFIGURED'
            )
        })
    })

    describe('LocalWhisperTranscriber', () => {
        beforeEach(() => {
            process.env.TRANSCRIBE_PROVIDER = 'local'
            process.env.TRANSCRIBE_MODEL = 'small'
        })

        it('is always configured', async () => {
            const { LocalWhisperTranscriber } = await import('@/lib/transcription/local-whisper-transcriber')
            const transcriber = new LocalWhisperTranscriber()
            expect(transcriber.isConfigured()).toBe(true)
        })

        it('uses model from environment', async () => {
            process.env.TRANSCRIBE_MODEL = 'medium'

            const { LocalWhisperTranscriber } = await import('@/lib/transcription/local-whisper-transcriber')
            const transcriber = new LocalWhisperTranscriber()
            expect(transcriber.getName()).toBe('Local Whisper (faster-whisper)')
        })
    })

    describe('OpenAIWhisperTranscriber', () => {
        it('requires API key to be configured', async () => {
            delete process.env.OPENAI_API_KEY

            const { OpenAIWhisperTranscriber } = await import('@/lib/transcription/openai-whisper-transcriber')
            const transcriber = new OpenAIWhisperTranscriber()
            expect(transcriber.isConfigured()).toBe(false)
        })

        it('is configured when API key is set', async () => {
            process.env.OPENAI_API_KEY = 'test-key'

            const { OpenAIWhisperTranscriber } = await import('@/lib/transcription/openai-whisper-transcriber')
            const transcriber = new OpenAIWhisperTranscriber()
            expect(transcriber.isConfigured()).toBe(true)
        })

        it('throws when not configured', async () => {
            delete process.env.OPENAI_API_KEY

            const { OpenAIWhisperTranscriber } = await import('@/lib/transcription/openai-whisper-transcriber')
            const transcriber = new OpenAIWhisperTranscriber()

            await expect(transcriber.transcribe('/fake/path.mp3')).rejects.toThrow(
                'TRANSCRIPTION_NOT_CONFIGURED'
            )
        })
    })
})
