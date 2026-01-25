import { StorageProvider } from './storage-provider'
import { promises as fs } from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'

const STORAGE_PATH = process.env.STORAGE_PATH || './uploads'

/**
 * Local file system storage provider
 * Stores files in the local file system
 */
export class LocalStorageProvider implements StorageProvider {
    private basePath: string

    constructor(basePath?: string) {
        this.basePath = basePath || STORAGE_PATH
    }

    private async ensureDir(dirPath: string): Promise<void> {
        try {
            await fs.mkdir(dirPath, { recursive: true })
        } catch (error: unknown) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
                throw error
            }
        }
    }

    private getFullPath(relativePath: string): string {
        return path.join(this.basePath, relativePath)
    }

    async upload(file: Buffer | Uint8Array, filename: string, mimetype: string): Promise<string> {
        await this.ensureDir(this.basePath)

        // Generate a unique filename
        const ext = path.extname(filename) || this.getExtFromMimetype(mimetype)
        const uniqueFilename = `${uuidv4()}${ext}`

        // Organize by date
        const dateFolder = new Date().toISOString().split('T')[0]
        const folderPath = path.join(this.basePath, dateFolder)
        await this.ensureDir(folderPath)

        const filePath = path.join(dateFolder, uniqueFilename)
        const fullPath = this.getFullPath(filePath)

        await fs.writeFile(fullPath, file)

        return filePath
    }

    async get(filePath: string): Promise<Buffer | null> {
        try {
            const fullPath = this.getFullPath(filePath)
            return await fs.readFile(fullPath)
        } catch (error: unknown) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                return null
            }
            throw error
        }
    }

    async delete(filePath: string): Promise<boolean> {
        try {
            const fullPath = this.getFullPath(filePath)
            await fs.unlink(fullPath)
            return true
        } catch (error: unknown) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                return false
            }
            throw error
        }
    }

    async exists(filePath: string): Promise<boolean> {
        try {
            const fullPath = this.getFullPath(filePath)
            await fs.access(fullPath)
            return true
        } catch {
            return false
        }
    }

    async getUrl(filePath: string): Promise<string | null> {
        // For local storage, return a relative URL
        // In a real app, this would be served by a static file handler
        const exists = await this.exists(filePath)
        if (!exists) return null
        return `/api/files/${filePath}`
    }

    async list(prefix?: string): Promise<string[]> {
        try {
            const searchPath = prefix ? this.getFullPath(prefix) : this.basePath
            await this.ensureDir(searchPath)

            const files: string[] = []
            const entries = await fs.readdir(searchPath, { withFileTypes: true })

            for (const entry of entries) {
                const relativePath = prefix ? path.join(prefix, entry.name) : entry.name
                if (entry.isFile()) {
                    files.push(relativePath)
                } else if (entry.isDirectory()) {
                    const subFiles = await this.list(relativePath)
                    files.push(...subFiles)
                }
            }

            return files
        } catch (error: unknown) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                return []
            }
            throw error
        }
    }

    private getExtFromMimetype(mimetype: string): string {
        const mimeToExt: Record<string, string> = {
            'audio/mpeg': '.mp3',
            'audio/mp3': '.mp3',
            'audio/wav': '.wav',
            'audio/webm': '.webm',
            'audio/ogg': '.ogg',
            'audio/mp4': '.m4a',
            'text/plain': '.txt',
            'application/json': '.json',
        }
        return mimeToExt[mimetype] || ''
    }
}

// Export singleton instance
export const localStorage = new LocalStorageProvider()
