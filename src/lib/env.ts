import { z } from 'zod'

/**
 * Environment variable validation
 * Validates all required and optional env vars at application startup
 * Provides type-safe access to environment configuration
 */

const envSchema = z.object({
    // Database
    DATABASE_URL: z.string().url('DATABASE_URL must be a valid URL'),

    // Authentication
    NEXTAUTH_SECRET: z.string().min(32, 'NEXTAUTH_SECRET must be at least 32 characters'),
    NEXTAUTH_URL: z.string().url().optional().default('http://localhost:3000'),

    // OAuth Providers (optional)
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GITHUB_ID: z.string().optional(),
    GITHUB_SECRET: z.string().optional(),

    // AI/LLM Configuration
    LLM_PROVIDER: z.enum(['openai', 'ollama']).optional().default('ollama'),
    LLM_API_KEY: z.string().optional(),
    LLM_MODEL: z.string().optional(),
    OLLAMA_BASE_URL: z.string().url().optional().default('http://localhost:11434'),

    // Transcription
    TRANSCRIPTION_PROVIDER: z.enum(['openai', 'local']).optional().default('local'),
    OPENAI_API_KEY: z.string().optional(),
    HUGGINGFACE_TOKEN: z.string().optional(),
    ENABLE_DIARIZATION: z.string().optional().default('false').transform(v => v === 'true'),

    // Storage
    STORAGE_PROVIDER: z.enum(['local', 's3']).optional().default('local'),
    AUDIO_STORAGE_PATH: z.string().optional().default('./storage/audio'),

    // Node environment
    NODE_ENV: z.enum(['development', 'production', 'test']).optional().default('development'),
})

export type Env = z.infer<typeof envSchema>

let cachedEnv: Env | null = null

/**
 * Get validated environment variables
 * Caches the result after first validation
 */
export function getEnv(): Env {
    if (cachedEnv) {
        return cachedEnv
    }

    const result = envSchema.safeParse(process.env)

    if (!result.success) {
        console.error('❌ Invalid environment variables:')
        console.error(result.error.flatten().fieldErrors)
        throw new Error('Invalid environment variables. Check console for details.')
    }

    cachedEnv = result.data
    return cachedEnv
}

/**
 * Check if we're in production mode
 */
export function isProduction(): boolean {
    return getEnv().NODE_ENV === 'production'
}

/**
 * Check if AI is properly configured
 */
export function isAIConfigured(): boolean {
    const env = getEnv()
    if (env.LLM_PROVIDER === 'openai') {
        return !!env.LLM_API_KEY
    }
    // Ollama doesn't require API key
    return true
}
