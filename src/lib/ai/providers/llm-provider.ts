/**
 * LLM Provider Interface
 * Abstraction layer for AI model interactions
 */
import { OllamaProvider } from './ollama-provider'

export interface LLMProvider {
    /**
     * Generate a completion from a prompt
     */
    complete(prompt: string, options?: CompletionOptions): Promise<string>

    /**
     * Generate structured output from a prompt
     */
    generateStructured<T>(prompt: string, options?: CompletionOptions): Promise<T>

    /**
     * Check if the provider is configured and ready
     */
    isConfigured(): boolean

    /**
     * Get the provider name
     */
    getName(): string
}

export interface CompletionOptions {
    maxTokens?: number
    temperature?: number
    systemPrompt?: string
}

/**
 * Supported LLM provider types
 */
export type LLMProviderType = 'anthropic' | 'ollama'

/**
 * Anthropic/Claude LLM Provider Implementation
 */
export class AnthropicProvider implements LLMProvider {
    private apiKey: string
    private apiUrl: string
    private model: string

    constructor() {
        this.apiKey = process.env.LLM_API_KEY || ''
        this.apiUrl = process.env.LLM_API_URL || 'https://api.anthropic.com/v1'
        this.model = process.env.LLM_MODEL || 'claude-sonnet-4-20250514'
    }

    isConfigured(): boolean {
        return !!this.apiKey
    }

    getName(): string {
        return 'Anthropic'
    }

    async complete(prompt: string, options?: CompletionOptions): Promise<string> {
        if (!this.isConfigured()) {
            throw new Error('AI_NOT_CONFIGURED')
        }

        const response = await fetch(`${this.apiUrl}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': this.apiKey,
                'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
                model: this.model,
                max_tokens: options?.maxTokens || 4096,
                temperature: options?.temperature ?? 0.3,
                system: options?.systemPrompt || 'You are a helpful assistant.',
                messages: [
                    {
                        role: 'user',
                        content: prompt,
                    },
                ],
            }),
        })

        if (!response.ok) {
            const error = await response.text()
            throw new Error(`LLM API error: ${response.status} - ${error}`)
        }

        const data = await response.json()
        return data.content[0].text
    }

    async generateStructured<T>(prompt: string, options?: CompletionOptions): Promise<T> {
        const response = await this.complete(prompt, {
            ...options,
            systemPrompt: (options?.systemPrompt || '') + '\n\nRespond only with valid JSON, no markdown code blocks.',
        })

        // Extract JSON from response (handle potential markdown code blocks)
        let jsonStr = response.trim()
        if (jsonStr.startsWith('```json')) {
            jsonStr = jsonStr.slice(7)
        }
        if (jsonStr.startsWith('```')) {
            jsonStr = jsonStr.slice(3)
        }
        if (jsonStr.endsWith('```')) {
            jsonStr = jsonStr.slice(0, -3)
        }

        try {
            return JSON.parse(jsonStr.trim()) as T
        } catch (e) {
            throw new Error(`Failed to parse LLM response as JSON: ${response.slice(0, 200)}`)
        }
    }
}

/**
 * Disabled LLM Provider - used when no API key is configured
 * Always throws AI_NOT_CONFIGURED error
 */
export class DisabledLLMProvider implements LLMProvider {
    isConfigured(): boolean {
        return false
    }

    getName(): string {
        return 'Disabled'
    }

    async complete(): Promise<string> {
        throw new Error('AI_NOT_CONFIGURED')
    }

    async generateStructured<T>(): Promise<T> {
        throw new Error('AI_NOT_CONFIGURED')
    }
}

/**
 * Check if AI is configured based on the selected provider
 */
export function isAIConfigured(): boolean {
    const providerType = (process.env.LLM_PROVIDER || 'anthropic') as LLMProviderType

    if (providerType === 'ollama') {
        // Ollama only requires URL and model (no API key)
        return !!process.env.LLM_API_URL && !!process.env.LLM_MODEL
    }

    // Anthropic (default) requires API key
    return !!process.env.LLM_API_KEY
}

/**
 * Get the configured LLM provider
 * Returns disabled provider if configuration is missing
 */
export function getLLMProvider(): LLMProvider {
    const providerType = (process.env.LLM_PROVIDER || 'anthropic') as LLMProviderType

    if (providerType === 'ollama') {
        const provider = new OllamaProvider()
        if (provider.isConfigured()) {
            return provider
        }
    } else {
        // Default to Anthropic
        const provider = new AnthropicProvider()
        if (provider.isConfigured()) {
            return provider
        }
    }

    // Return disabled provider instead of mock - no fake AI results
    return new DisabledLLMProvider()
}

// Export default instance
export const llmProvider = getLLMProvider()

