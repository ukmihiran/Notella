/**
 * Ollama LLM Provider Implementation
 * For local LLM inference via Ollama
 */
import { LLMProvider, CompletionOptions } from './llm-provider'

interface OllamaChatMessage {
    role: 'system' | 'user' | 'assistant'
    content: string
}

interface OllamaChatRequest {
    model: string
    messages: OllamaChatMessage[]
    stream: boolean
    format?: 'json'
}

interface OllamaChatResponse {
    message: {
        role: string
        content: string
    }
    done: boolean
}

export class OllamaProvider implements LLMProvider {
    private apiUrl: string
    private model: string

    constructor() {
        this.apiUrl = process.env.LLM_API_URL || 'http://localhost:11434'
        this.model = process.env.LLM_MODEL || 'llama3.1:8b'
    }

    isConfigured(): boolean {
        // Ollama doesn't require an API key, just URL and model
        return !!this.apiUrl && !!this.model
    }

    getName(): string {
        return 'Ollama'
    }

    async complete(prompt: string, options?: CompletionOptions): Promise<string> {
        if (!this.isConfigured()) {
            throw new Error('AI_NOT_CONFIGURED')
        }

        const messages: OllamaChatMessage[] = []

        // Add system prompt if provided
        if (options?.systemPrompt) {
            messages.push({
                role: 'system',
                content: options.systemPrompt,
            })
        }

        // Add user message
        messages.push({
            role: 'user',
            content: prompt,
        })

        const requestBody: OllamaChatRequest = {
            model: this.model,
            messages,
            stream: false,
        }

        console.log(`[Ollama] Completing prompt (${prompt.length} chars)`)

        const response = await fetch(`${this.apiUrl}/api/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody),
        })

        if (!response.ok) {
            const error = await response.text()
            throw new Error(`Ollama API error: ${response.status} - ${error}`)
        }

        const data: OllamaChatResponse = await response.json()
        return data.message.content
    }

    /**
     * Extract JSON from a potentially messy response
     */
    private extractJSON(content: string): string {
        let jsonStr = content.trim()

        // Remove markdown code blocks
        if (jsonStr.startsWith('```json')) {
            jsonStr = jsonStr.slice(7)
        } else if (jsonStr.startsWith('```')) {
            jsonStr = jsonStr.slice(3)
        }
        if (jsonStr.endsWith('```')) {
            jsonStr = jsonStr.slice(0, -3)
        }

        // Try to find JSON object boundaries
        const firstBrace = jsonStr.indexOf('{')
        const lastBrace = jsonStr.lastIndexOf('}')

        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            jsonStr = jsonStr.slice(firstBrace, lastBrace + 1)
        }

        return jsonStr.trim()
    }

    /**
     * Attempt to repair common JSON issues from LLM output
     */
    private repairJSON(content: string): string {
        let repaired = content

        // Fix trailing commas before closing braces/brackets
        repaired = repaired.replace(/,(\s*[}\]])/g, '$1')

        // Fix missing quotes around keys (simple cases)
        repaired = repaired.replace(/(\{|\,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')

        // Fix single quotes to double quotes
        repaired = repaired.replace(/'/g, '"')

        return repaired
    }

    async generateStructured<T>(prompt: string, options?: CompletionOptions): Promise<T> {
        if (!this.isConfigured()) {
            throw new Error('AI_NOT_CONFIGURED')
        }

        // Strong JSON-only system prompt
        const jsonSystemPrompt = `You are a JSON generation assistant. You must ALWAYS respond with valid JSON only.

CRITICAL RULES:
1. Output ONLY valid JSON - no markdown, no code blocks, no explanations
2. Start your response with { and end with }
3. Use double quotes for all strings and keys
4. No trailing commas
5. Arrays use [], objects use {}

${options?.systemPrompt || ''}`

        const messages: OllamaChatMessage[] = [
            {
                role: 'system',
                content: jsonSystemPrompt,
            },
            {
                role: 'user',
                content: prompt,
            },
        ]

        const requestBody: OllamaChatRequest = {
            model: this.model,
            messages,
            stream: false,
            format: 'json', // Request JSON format from Ollama
        }

        console.log(`[Ollama] Generating structured output (${prompt.length} chars)`)

        const response = await fetch(`${this.apiUrl}/api/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody),
        })

        if (!response.ok) {
            const error = await response.text()
            console.error(`[Ollama] API error: ${response.status} - ${error}`)
            throw new Error(`Ollama API error: ${response.status} - ${error}`)
        }

        const data: OllamaChatResponse = await response.json()
        const content = data.message.content

        console.log(`[Ollama] Raw response (${content.length} chars): ${content.slice(0, 200)}...`)

        // Extract and parse JSON
        let jsonStr = this.extractJSON(content)

        // First parse attempt
        try {
            const parsed = JSON.parse(jsonStr) as T
            console.log('[Ollama] JSON parsed successfully on first attempt')
            return parsed
        } catch (firstError) {
            console.log('[Ollama] First parse failed, attempting repair...')
        }

        // Try with repaired JSON
        try {
            const repairedJson = this.repairJSON(jsonStr)
            const parsed = JSON.parse(repairedJson) as T
            console.log('[Ollama] JSON parsed successfully after repair')
            return parsed
        } catch (repairError) {
            console.log('[Ollama] Repair failed, attempting recovery prompt...')
        }

        // Last resort: ask LLM to fix its JSON
        const recoveryPrompt = `The following JSON is invalid. Fix it and return ONLY valid JSON, nothing else:

${jsonStr}

Return the corrected JSON:`

        const recoveryMessages: OllamaChatMessage[] = [
            {
                role: 'system',
                content: 'You are a JSON repair assistant. Output ONLY valid JSON, no explanations.',
            },
            {
                role: 'user',
                content: recoveryPrompt,
            },
        ]

        const recoveryResponse = await fetch(`${this.apiUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: this.model,
                messages: recoveryMessages,
                stream: false,
                format: 'json',
            }),
        })

        if (!recoveryResponse.ok) {
            throw new Error(`Failed to parse Ollama response as JSON. Raw: ${content.slice(0, 500)}`)
        }

        const recoveryData: OllamaChatResponse = await recoveryResponse.json()
        const recoveredContent = recoveryData.message.content

        try {
            const recoveredJson = this.extractJSON(recoveredContent)
            const parsed = JSON.parse(recoveredJson) as T
            console.log('[Ollama] JSON parsed successfully after recovery prompt')
            return parsed
        } catch (finalError) {
            console.error('[Ollama] All JSON parsing attempts failed')
            throw new Error(`Failed to parse Ollama response as JSON after recovery. Raw: ${content.slice(0, 500)}`)
        }
    }
}
