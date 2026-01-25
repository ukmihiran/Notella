/**
 * Local Whisper Transcriber
 * Uses faster-whisper via Python subprocess for local transcription
 * 
 * Configuration (via environment variables):
 *   TRANSCRIBE_MODEL - Model size: tiny/base/small/medium/large-v3 (default: medium)
 *   TRANSCRIBE_DEVICE - Device: cuda/cpu/auto (default: auto)
 *   TRANSCRIBE_COMPUTE_TYPE - Compute type: float16/int8/auto (default: auto)
 *   TRANSCRIBE_BEAM_SIZE - Beam search size: 1-10 (default: 5)
 *   TRANSCRIBE_BEST_OF - Best of N samples: 1-10 (default: 5)
 *   TRANSCRIBE_VAD_FILTER - Enable VAD filter: true/false (default: true)
 *   TRANSCRIBE_LANGUAGE - Language code or empty for auto-detect (default: auto)
 */
import { Transcriber, TranscriptionResult } from './transcriber'
import { spawn } from 'child_process'
import * as path from 'path'
import * as fs from 'fs'

export interface TranscriptionError extends Error {
    exitCode?: number
    stderr?: string
    stdout?: string
    details?: {
        command: string
        args: string[]
        exitCode: number | null
        signal: string | null
        stderr: string
        stdout: string
    }
}

export interface TranscriptionSegment {
    start: number
    end: number
    text: string
}

export interface EnhancedTranscriptionResult extends TranscriptionResult {
    textFormatted?: string
    segments?: TranscriptionSegment[]
    durationMs?: number
    languageProbability?: number
    processingTimeMs?: number
}

export class LocalWhisperTranscriber implements Transcriber {
    private model: string
    private device: string
    private computeType: string
    private beamSize: number
    private bestOf: number
    private vadFilter: boolean
    private language: string
    private scriptPath: string
    private enableDiarization: boolean
    private huggingFaceToken: string

    constructor() {
        // Load configuration from environment with sensible defaults for accuracy
        this.model = process.env.TRANSCRIBE_MODEL || 'medium'
        this.device = process.env.TRANSCRIBE_DEVICE || 'auto'
        this.computeType = process.env.TRANSCRIBE_COMPUTE_TYPE || 'auto'
        this.beamSize = parseInt(process.env.TRANSCRIBE_BEAM_SIZE || '5', 10)
        this.bestOf = parseInt(process.env.TRANSCRIBE_BEST_OF || '5', 10)
        this.vadFilter = process.env.TRANSCRIBE_VAD_FILTER !== 'false'
        this.language = process.env.TRANSCRIBE_LANGUAGE || ''

        // Speaker diarization settings
        this.enableDiarization = process.env.ENABLE_DIARIZATION === 'true'
        this.huggingFaceToken = process.env.HUGGINGFACE_TOKEN || ''

        // Script is in the scripts directory at project root
        this.scriptPath = path.join(process.cwd(), 'scripts', 'transcribe.py')
    }


    isConfigured(): boolean {
        // Local transcription is always considered configured
        // It will fail at runtime if dependencies are missing
        return true
    }

    getName(): string {
        return 'Local Whisper (faster-whisper)'
    }

    getConfiguration(): Record<string, string | number | boolean> {
        return {
            model: this.model,
            device: this.device,
            computeType: this.computeType,
            beamSize: this.beamSize,
            bestOf: this.bestOf,
            vadFilter: this.vadFilter,
            language: this.language || 'auto',
        }
    }

    private createError(message: string, details?: TranscriptionError['details']): TranscriptionError {
        const error = new Error(message) as TranscriptionError
        if (details) {
            error.details = details
            error.exitCode = details.exitCode ?? undefined
            error.stderr = details.stderr
            error.stdout = details.stdout
        }
        return error
    }

    private detectDependencyError(stderr: string): string | null {
        if (stderr.includes("No module named 'faster_whisper'") ||
            stderr.includes("ModuleNotFoundError") && stderr.includes("faster_whisper")) {
            return 'faster-whisper Python module is not installed. Please run: pip install faster-whisper'
        }
        if (stderr.includes("No module named 'torch'") ||
            stderr.includes("ModuleNotFoundError") && stderr.includes("torch")) {
            return 'PyTorch is not installed. For GPU support run: pip install torch'
        }
        if (stderr.includes("ffmpeg") || stderr.includes("FFmpeg")) {
            return 'ffmpeg is not installed or not in PATH. Please run: sudo apt install ffmpeg'
        }
        if (stderr.includes("No such file or directory") && stderr.includes("python")) {
            return 'Python3 is not installed or not in PATH. Please install Python 3.'
        }
        if (stderr.includes("CUDA out of memory") || stderr.includes("OutOfMemoryError")) {
            return 'GPU out of memory. Try a smaller model or set TRANSCRIBE_DEVICE=cpu'
        }
        return null
    }

    async transcribe(filePath: string): Promise<EnhancedTranscriptionResult> {
        // Check if file exists before attempting transcription
        if (!fs.existsSync(filePath)) {
            throw this.createError(`FILE_NOT_FOUND: Audio file does not exist: ${filePath}`)
        }

        const fileStats = fs.statSync(filePath)
        const fileSizeMB = (fileStats.size / (1024 * 1024)).toFixed(2)

        return new Promise((resolve, reject) => {
            const args = [
                this.scriptPath,
                '--file', filePath,
                '--model', this.model,
                '--device', this.device,
                '--compute_type', this.computeType,
                '--beam_size', String(this.beamSize),
                '--best_of', String(this.bestOf),
                '--vad_filter', String(this.vadFilter),
            ]

            if (this.language) {
                args.push('--language', this.language)
            }

            // Add diarization args if enabled and token available
            if (this.enableDiarization && this.huggingFaceToken) {
                args.push('--diarize', 'true')
                args.push('--hf_token', this.huggingFaceToken)
            }

            const command = 'python3'
            const fullCommand = `${command} ${args.join(' ')}`

            console.log(`[LocalWhisper] ============================================`)
            console.log(`[LocalWhisper] Starting transcription`)
            console.log(`[LocalWhisper] File: ${filePath}`)
            console.log(`[LocalWhisper] Size: ${fileSizeMB} MB`)
            console.log(`[LocalWhisper] Configuration:`)
            console.log(`[LocalWhisper]   Model: ${this.model}`)
            console.log(`[LocalWhisper]   Device: ${this.device}`)
            console.log(`[LocalWhisper]   Compute Type: ${this.computeType}`)
            console.log(`[LocalWhisper]   Beam Size: ${this.beamSize}`)
            console.log(`[LocalWhisper]   Best Of: ${this.bestOf}`)
            console.log(`[LocalWhisper]   VAD Filter: ${this.vadFilter}`)
            console.log(`[LocalWhisper]   Language: ${this.language || 'auto'}`)
            console.log(`[LocalWhisper] Command: ${fullCommand}`)
            console.log(`[LocalWhisper] ============================================`)

            const proc = spawn(command, args, {
                cwd: path.dirname(this.scriptPath),
            })

            let stdout = ''
            let stderr = ''

            proc.stdout.on('data', (data) => {
                const chunk = data.toString()
                stdout += chunk
                // Only log JSON output if it's not huge
                if (chunk.length < 1000) {
                    console.log(`[LocalWhisper:stdout] ${chunk.trim()}`)
                }
            })

            proc.stderr.on('data', (data) => {
                const chunk = data.toString()
                stderr += chunk
                // Log each line of stderr for real-time debugging
                chunk.split('\n').filter(Boolean).forEach((line: string) => {
                    console.log(`[LocalWhisper:stderr] ${line}`)
                })
            })

            proc.on('close', (code, signal) => {
                console.log(`[LocalWhisper] Process closed with code: ${code}, signal: ${signal}`)

                if (code !== 0) {
                    console.error(`[LocalWhisper] ============ TRANSCRIPTION FAILED ============`)
                    console.error(`[LocalWhisper] Exit code: ${code}`)
                    console.error(`[LocalWhisper] Signal: ${signal || 'none'}`)
                    console.error(`[LocalWhisper] Stderr (full):`)
                    console.error(stderr || '(empty)')
                    console.error(`[LocalWhisper] Stdout (full):`)
                    console.error(stdout || '(empty)')
                    console.error(`[LocalWhisper] ================================================`)

                    // Check for known dependency issues
                    const dependencyError = this.detectDependencyError(stderr)
                    if (dependencyError) {
                        reject(this.createError(`DEPENDENCY_MISSING: ${dependencyError}`, {
                            command,
                            args,
                            exitCode: code,
                            signal: signal || null,
                            stderr: stderr.slice(0, 4096),
                            stdout: stdout.slice(0, 4096),
                        }))
                        return
                    }

                    // Check for Python script errors
                    if (stderr.includes('"error"') || stdout.includes('"error"')) {
                        try {
                            // The Python script might have returned JSON error
                            const errorJson = JSON.parse(stdout.trim() || stderr.trim())
                            reject(this.createError(`TRANSCRIPTION_FAILED: ${errorJson.error}`, {
                                command,
                                args,
                                exitCode: code,
                                signal: signal || null,
                                stderr: stderr.slice(0, 4096),
                                stdout: stdout.slice(0, 4096),
                            }))
                            return
                        } catch {
                            // Not JSON, continue with generic error
                        }
                    }

                    // Generic failure with all available info
                    const errorMessage = stderr.trim() || stdout.trim() || 'Unknown error'
                    reject(this.createError(
                        `TRANSCRIPTION_FAILED: Process exited with code ${code}. ${errorMessage.slice(0, 500)}`,
                        {
                            command,
                            args,
                            exitCode: code,
                            signal: signal || null,
                            stderr: stderr.slice(0, 4096),
                            stdout: stdout.slice(0, 4096),
                        }
                    ))
                    return
                }

                // Success - parse JSON output
                try {
                    let jsonStr = stdout.trim()

                    // If stdout contains text before JSON, extract just the JSON part
                    // This handles cases where pyannote prints warnings before our JSON
                    const jsonStart = jsonStr.indexOf('{')
                    if (jsonStart > 0) {
                        console.log(`[LocalWhisper] Warning: Found ${jsonStart} chars before JSON, extracting...`)
                        jsonStr = jsonStr.slice(jsonStart)
                    }

                    const result = JSON.parse(jsonStr)

                    if (result.error) {
                        reject(this.createError(`TRANSCRIPTION_FAILED: ${result.error}`, {
                            command,
                            args,
                            exitCode: code,
                            signal: signal || null,
                            stderr: stderr.slice(0, 4096),
                            stdout: stdout.slice(0, 4096),
                        }))
                        return
                    }

                    console.log(`[LocalWhisper] Transcription successful!`)
                    console.log(`[LocalWhisper] Language: ${result.language} (prob: ${result.languageProbability})`)
                    console.log(`[LocalWhisper] Duration: ${(result.durationMs / 1000).toFixed(1)}s`)
                    console.log(`[LocalWhisper] Segments: ${result.segments?.length || 0}`)
                    console.log(`[LocalWhisper] Processing time: ${(result.processingTimeMs / 1000).toFixed(1)}s`)
                    console.log(`[LocalWhisper] Text length: ${result.text?.length || 0} chars`)

                    resolve({
                        text: result.text || '',
                        textFormatted: result.textFormatted || result.text || '',
                        language: result.language,
                        duration: result.durationMs ? result.durationMs / 1000 : result.duration,
                        durationMs: result.durationMs,
                        segments: result.segments || [],
                        languageProbability: result.languageProbability,
                        processingTimeMs: result.processingTimeMs,
                    })
                } catch (parseError) {
                    console.error(`[LocalWhisper] Failed to parse output as JSON`)
                    console.error(`[LocalWhisper] Raw stdout: ${stdout.slice(0, 500)}`)
                    reject(this.createError(
                        `PARSE_ERROR: Failed to parse transcription output. Expected JSON, got: ${stdout.slice(0, 200)}`,
                        {
                            command,
                            args,
                            exitCode: code,
                            signal: signal || null,
                            stderr: stderr.slice(0, 4096),
                            stdout: stdout.slice(0, 4096),
                        }
                    ))
                }
            })

            proc.on('error', (error) => {
                console.error(`[LocalWhisper] Process spawn error:`, error)

                if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                    reject(this.createError(
                        'DEPENDENCY_MISSING: Python3 not found. Please install Python 3 and faster-whisper. See docs/TRANSCRIPTION_LOCAL.md for setup instructions.',
                        {
                            command,
                            args,
                            exitCode: null,
                            signal: null,
                            stderr: error.message,
                            stdout: '',
                        }
                    ))
                } else {
                    reject(this.createError(
                        `SPAWN_ERROR: ${error.message}`,
                        {
                            command,
                            args,
                            exitCode: null,
                            signal: null,
                            stderr: error.message,
                            stdout: '',
                        }
                    ))
                }
            })

            // Set a timeout (15 minutes for large files with larger models)
            const timeout = setTimeout(() => {
                proc.kill('SIGTERM')
                reject(this.createError(
                    'TIMEOUT: Transcription timed out after 15 minutes',
                    {
                        command,
                        args,
                        exitCode: null,
                        signal: 'SIGTERM',
                        stderr: stderr.slice(0, 4096),
                        stdout: stdout.slice(0, 4096),
                    }
                ))
            }, 15 * 60 * 1000)

            proc.on('close', () => {
                clearTimeout(timeout)
            })
        })
    }
}
