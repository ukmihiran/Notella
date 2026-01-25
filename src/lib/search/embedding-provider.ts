/**
 * Embedding Provider Interface
 * Abstraction layer for text embeddings
 */
export interface EmbeddingProvider {
    /**
     * Generate embeddings for a text
     */
    embed(text: string): Promise<number[]>

    /**
     * Generate embeddings for multiple texts
     */
    embedBatch(texts: string[]): Promise<number[][]>

    /**
     * Check if the provider is configured
     */
    isConfigured(): boolean

    /**
     * Get the embedding dimension
     */
    getDimension(): number

    /**
     * Get the provider name
     */
    getName(): string
}

/**
 * OpenAI Embedding Provider
 * Uses OpenAI's text-embedding-3-small model
 */
export class OpenAIEmbeddingProvider implements EmbeddingProvider {
    private apiKey: string
    private dimension = 1536
    private model = "text-embedding-3-small"

    constructor() {
        this.apiKey = process.env.OPENAI_API_KEY || ""
    }

    isConfigured(): boolean {
        return !!this.apiKey
    }

    getName(): string {
        return "OpenAI"
    }

    getDimension(): number {
        return this.dimension
    }

    async embed(text: string): Promise<number[]> {
        if (!this.isConfigured()) {
            throw new Error("OpenAI API key not configured")
        }

        const response = await fetch("https://api.openai.com/v1/embeddings", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                input: text.slice(0, 8000), // Limit input length
                model: this.model,
            }),
        })

        if (!response.ok) {
            const error = await response.text()
            throw new Error(`OpenAI embedding failed: ${error}`)
        }

        const data = await response.json()
        return data.data[0].embedding
    }

    async embedBatch(texts: string[]): Promise<number[][]> {
        if (!this.isConfigured()) {
            throw new Error("OpenAI API key not configured")
        }

        const response = await fetch("https://api.openai.com/v1/embeddings", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                input: texts.map((t) => t.slice(0, 8000)),
                model: this.model,
            }),
        })

        if (!response.ok) {
            const error = await response.text()
            throw new Error(`OpenAI embedding failed: ${error}`)
        }

        const data = await response.json()
        return data.data.map((d: { embedding: number[] }) => d.embedding)
    }
}

/**
 * Disabled Embedding Provider
 * Used when no embedding API is configured
 */
export class DisabledEmbeddingProvider implements EmbeddingProvider {
    isConfigured(): boolean {
        return false
    }

    getName(): string {
        return "Disabled"
    }

    getDimension(): number {
        return 0
    }

    async embed(): Promise<number[]> {
        throw new Error("Semantic search not configured. Set OPENAI_API_KEY to enable.")
    }

    async embedBatch(): Promise<number[][]> {
        throw new Error("Semantic search not configured. Set OPENAI_API_KEY to enable.")
    }
}

let embeddingProvider: EmbeddingProvider | null = null

/**
 * Get the configured embedding provider
 * Returns OpenAI provider if configured, otherwise DisabledProvider
 */
export function getEmbeddingProvider(): EmbeddingProvider {
    if (!embeddingProvider) {
        if (process.env.OPENAI_API_KEY) {
            embeddingProvider = new OpenAIEmbeddingProvider()
        } else {
            embeddingProvider = new DisabledEmbeddingProvider()
        }
    }
    return embeddingProvider
}

/**
 * Check if semantic search is available
 */
export function isSemanticSearchEnabled(): boolean {
    return getEmbeddingProvider().isConfigured()
}

/**
 * Calculate cosine similarity between two vectors
 */
export function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
        throw new Error("Vectors must have the same dimension")
    }

    let dotProduct = 0
    let normA = 0
    let normB = 0

    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i]
        normA += a[i] * a[i]
        normB += b[i] * b[i]
    }

    const magnitude = Math.sqrt(normA) * Math.sqrt(normB)
    if (magnitude === 0) return 0

    return dotProduct / magnitude
}
