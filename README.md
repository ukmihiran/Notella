<div align="center">

# Notella

**AI-powered meeting notes that help you focus on the conversation.**

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org/)

[Features](#features) • [Quick Start](#quick-start) • [Tech Stack](#tech-stack) • [Configuration](#configuration)

</div>

---

## Features

- 🎙️ **Audio Transcription** — Upload recordings and get accurate transcripts with speaker diarization
- 🤖 **AI Summarization** — Automatic meeting summaries, key points, and decisions  
- ✅ **Action Items** — Extract action items with assignees, priorities, and due dates
- 💬 **Meeting Chat** — Ask questions about any meeting using natural language
- 🔗 **Share & Export** — Generate share links or export to Markdown/PDF
- 🌙 **Dark Mode** — Beautiful interface with light and dark themes

---

## Quick Start

```bash
# Clone the repository
git clone https://github.com/your-username/notella.git
cd notella

# Install dependencies
npm install

# Set up environment
cp .env.example .env.local
# Edit .env.local with your configuration

# Initialize database
npx prisma db push

# Start development server
npm run dev
```

Visit `http://localhost:3000` to get started.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Database | PostgreSQL + Prisma |
| Auth | NextAuth.js |
| AI | Ollama / OpenAI |
| Transcription | Whisper (local or API) |
| Styling | Tailwind CSS |

---

## Configuration

### Required

```env
DATABASE_URL="postgresql://..."
NEXTAUTH_SECRET="your-32-char-secret"
NEXTAUTH_URL="http://localhost:3000"
```

### Optional

```env
# AI Provider (default: ollama)
LLM_PROVIDER="ollama"
OLLAMA_BASE_URL="http://localhost:11434"

# Transcription
TRANSCRIPTION_PROVIDER="local"
HUGGINGFACE_TOKEN="hf_..."

# OAuth
GOOGLE_CLIENT_ID="..."
GOOGLE_CLIENT_SECRET="..."
```

---

## Development

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run test:run     # Run tests
npm run lint         # Lint code
```

---

## License

MIT © 2026

