/**
 * Storage Provider Interface
 * Abstraction layer for file storage
 */
export interface StorageProvider {
    /**
     * Upload a file and return the path/key
     */
    upload(file: Buffer | Uint8Array, filename: string, mimetype: string): Promise<string>

    /**
     * Get a file by its path/key
     */
    get(path: string): Promise<Buffer | null>

    /**
     * Delete a file by its path/key
     */
    delete(path: string): Promise<boolean>

    /**
     * Check if a file exists
     */
    exists(path: string): Promise<boolean>

    /**
     * Get a public URL for a file (if applicable)
     */
    getUrl(path: string): Promise<string | null>

    /**
     * List files with optional prefix
     */
    list(prefix?: string): Promise<string[]>
}

/**
 * Get the configured storage provider
 */
export async function getStorageProvider(): Promise<StorageProvider> {
    // Dynamic import to avoid issues with server-side imports
    const { LocalStorageProvider } = await import('./local-storage')
    return new LocalStorageProvider()
}
