"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import {
    ArrowLeft,
    Calendar,
    Clock,
    Users,
    Tag,
    Download,
    Share2,
    RotateCcw,
    MessageCircle,
    CheckSquare,
    AlertTriangle,
    HelpCircle,
    Lightbulb,
    Lock,
    Send,
    ChevronRight,
    FileText,
    Loader2,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, formatTime, parseJSON } from "@/lib/utils"

interface TranscriptEntry {
    speaker: string
    timestamp: string
    text: string
    start?: number  // Start time in seconds
    end?: number    // End time in seconds
}

// Enhanced transcript content from transcriber (with speaker diarization)
interface TranscriptContent {
    textFormatted?: string
    textRaw?: string
    segments?: Array<{ start: number; end: number; text: string; speaker?: string }>
    language?: string
    durationMs?: number
    speakers?: string[]  // List of speakers from diarization
    speakerCount?: number  // Number of speakers detected
}

// Format seconds to MM:SS or HH:MM:SS
function formatTimestamp(seconds: number): string {
    const hrs = Math.floor(seconds / 3600)
    const mins = Math.floor((seconds % 3600) / 60)
    const secs = Math.floor(seconds % 60)

    if (hrs > 0) {
        return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`
}

interface ActionItem {
    id: string
    text: string
    assignee: string | null
    dueDate: string | null
    status: string
    priority: string
}

interface Minutes {
    summary: string
    keyPoints: string[]
    decisions: Array<{ text: string; owner?: string }>
    actionItems: Array<{ text: string; assignee?: string; dueDate?: string; priority?: string; confidence?: number }>
    risks: string[]
    questions: string[]
}

interface Artifact {
    id: string
    type: string
    content: string
    version: number
}

interface Meeting {
    id: string
    title: string
    meetingType: string
    startTime: string
    attendees: string
    tags: string
    privateNotes: string | null
    artifacts: Artifact[]
    actionItems: ActionItem[]
}

function getMeetingTypeBadge(type: string) {
    const variants: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "success" | "warning" | "info" }> = {
        ONE_ON_ONE: { label: "1:1", variant: "info" },
        TEAM: { label: "Team", variant: "default" },
        STANDUP: { label: "Standup", variant: "secondary" },
        INTERVIEW: { label: "Interview", variant: "warning" },
        CUSTOMER: { label: "Customer", variant: "success" },
        CUSTOM: { label: "Meeting", variant: "outline" },
    }
    const config = variants[type] || variants.CUSTOM
    return <Badge variant={config.variant}>{config.label}</Badge>
}

function getPriorityBadge(priority: string) {
    const variants: Record<string, "default" | "warning" | "destructive" | "secondary"> = {
        HIGH: "destructive",
        high: "destructive",
        MEDIUM: "warning",
        med: "warning",
        LOW: "secondary",
        low: "secondary",
    }
    return <Badge variant={variants[priority] || "secondary"}>{priority}</Badge>
}

function TranscriptPanel({ transcript }: { transcript: TranscriptEntry[] }) {
    if (transcript.length === 0) {
        return (
            <div className="p-8 text-center text-zinc-500">
                <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No transcript available</p>
            </div>
        )
    }

    // Check if we have segment timestamps
    const hasTimestamps = transcript.some(entry => entry.start !== undefined)

    // Check if we have real speaker labels (from diarization)
    const hasSpeakers = transcript.some(entry =>
        entry.speaker && entry.speaker.startsWith('Speaker ')
    )

    // Speaker colors for visual distinction
    const getSpeakerColor = (speaker: string): string => {
        const colors: Record<string, string> = {
            'Speaker 1': 'text-violet-600 dark:text-violet-400',
            'Speaker 2': 'text-blue-600 dark:text-blue-400',
            'Speaker 3': 'text-emerald-600 dark:text-emerald-400',
            'Speaker 4': 'text-amber-600 dark:text-amber-400',
            'Speaker 5': 'text-rose-600 dark:text-rose-400',
        }
        return colors[speaker] || 'text-zinc-600 dark:text-zinc-400'
    }

    // Google Recorder style: timestamps on left, clean text segments
    // If we have timestamps (from whisper segments)
    if (hasTimestamps) {
        // Group consecutive segments by speaker if available
        let currentSpeaker = ''
        let groupedSegments: Array<{
            startTime: number
            speaker?: string
            texts: string[]
        }> = []

        transcript.forEach(entry => {
            const speaker = entry.speaker || ''
            const isSameSpeaker = speaker === currentSpeaker && currentSpeaker !== ''

            if (isSameSpeaker && groupedSegments.length > 0) {
                // Add to existing group
                groupedSegments[groupedSegments.length - 1].texts.push(entry.text)
            } else {
                // Start new group
                groupedSegments.push({
                    startTime: entry.start || 0,
                    speaker: speaker || undefined,
                    texts: [entry.text]
                })
                currentSpeaker = speaker
            }
        })

        return (
            <div className="space-y-6 p-4">
                {groupedSegments.map((segment, index) => (
                    <div key={index} className="group">
                        {/* Timestamp - Google Recorder style */}
                        <div className="text-xs font-mono text-zinc-400 dark:text-zinc-500 mb-2">
                            {formatTimestamp(segment.startTime)}
                        </div>

                        {/* Speaker label if from diarization */}
                        {segment.speaker && hasSpeakers && (
                            <div className={`text-sm font-medium mb-1 ${getSpeakerColor(segment.speaker)}`}>
                                {segment.speaker}
                            </div>
                        )}

                        {/* Text content */}
                        <p className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                            {segment.texts.join(' ')}
                        </p>
                    </div>
                ))}
            </div>
        )
    }

    // Fallback: For transcripts without timestamps (plain text), 
    // split into readable chunks
    if (transcript.length === 1 && transcript[0].text.length > 300) {
        const text = transcript[0].text
        // Split by sentences
        const sentences = text.split(/(?<=[.!?])\s+/)

        // Group into paragraphs (~3-4 sentences each)
        const paragraphs: string[] = []
        let currentPara: string[] = []
        let estimatedTime = 0
        const secondsPerWord = 0.4 // Average speaking pace

        sentences.forEach(sentence => {
            currentPara.push(sentence)
            if (currentPara.length >= 4 || sentence.endsWith('?')) {
                paragraphs.push(currentPara.join(' '))
                currentPara = []
            }
        })
        if (currentPara.length > 0) {
            paragraphs.push(currentPara.join(' '))
        }

        return (
            <div className="space-y-6 p-4">
                {paragraphs.map((para, index) => {
                    // Estimate timestamp based on word count
                    const words = para.split(' ').length
                    const displayTime = estimatedTime
                    estimatedTime += words * secondsPerWord

                    return (
                        <div key={index} className="group">
                            {/* Estimated timestamp */}
                            <div className="text-xs font-mono text-zinc-400 dark:text-zinc-500 mb-2">
                                {formatTimestamp(displayTime)}
                            </div>

                            {/* Text content */}
                            <p className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                {para}
                            </p>
                        </div>
                    )
                })}
            </div>
        )
    }

    // Simple display for short transcripts
    return (
        <div className="p-4">
            {transcript.map((entry, index) => (
                <div key={index} className="mb-6">
                    {entry.timestamp && (
                        <div className="text-xs font-mono text-zinc-400 dark:text-zinc-500 mb-2">
                            {entry.timestamp}
                        </div>
                    )}
                    {entry.speaker && entry.speaker !== 'Transcript' && (
                        <div className="text-sm font-medium text-violet-600 dark:text-violet-400 mb-1">
                            {entry.speaker}
                        </div>
                    )}
                    <p className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {entry.text}
                    </p>
                </div>
            ))}
        </div>
    )
}

function MinutesPanel({ minutes, actionItems }: { minutes: Minutes | null; actionItems: ActionItem[] }) {
    if (!minutes) {
        return (
            <div className="p-8 text-center text-zinc-500">
                <Lightbulb className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No minutes generated yet</p>
                <p className="text-sm mt-1">Generate a summary to see meeting minutes</p>
            </div>
        )
    }

    return (
        <div className="space-y-4">
            {/* Summary */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <Lightbulb className="h-4 w-4 text-amber-500" />
                        Summary
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">
                        {minutes.summary}
                    </p>
                </CardContent>
            </Card>

            {/* Key Points */}
            {minutes.keyPoints?.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">Key Points</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-2">
                            {minutes.keyPoints.map((point, i) => (
                                <li key={i} className="flex items-start gap-2 text-sm">
                                    <ChevronRight className="h-4 w-4 text-violet-500 shrink-0 mt-0.5" />
                                    {point}
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}

            {/* Decisions */}
            {minutes.decisions?.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <CheckSquare className="h-4 w-4 text-emerald-500" />
                            Decisions
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-4">
                            {minutes.decisions.map((decision, i) => (
                                <li key={i} className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50">
                                    <p className="text-sm leading-relaxed">{decision.text}</p>
                                    {decision.owner && (
                                        <div className="flex items-center gap-2 mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                                            <span className="font-medium">Owner:</span>
                                            <span>{decision.owner}</span>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}

            {/* Action Items */}
            {actionItems.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <CheckSquare className="h-4 w-4 text-blue-500" />
                            Action Items
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {actionItems.map((item) => (
                                <div key={item.id} className="flex items-start gap-3 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50">
                                    <input
                                        type="checkbox"
                                        checked={item.status === "DONE"}
                                        className="mt-1 rounded"
                                        aria-label={`Mark "${item.text}" as complete`}
                                        readOnly
                                    />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium">{item.text}</p>
                                        <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                                            {item.assignee && <span>@{item.assignee}</span>}
                                            {item.dueDate && <span>Due: {formatDate(new Date(item.dueDate))}</span>}
                                        </div>
                                    </div>
                                    {getPriorityBadge(item.priority)}
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Risks */}
            {minutes.risks?.length > 0 && (
                <Card className="border-amber-200 dark:border-amber-900/50">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2 text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="h-4 w-4" />
                            Risks & Blockers
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-2">
                            {minutes.risks.map((risk, i) => (
                                <li key={i} className="flex items-start gap-2 text-sm">
                                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                                    {risk}
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}

            {/* Open Questions */}
            {minutes.questions?.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <HelpCircle className="h-4 w-4 text-blue-500" />
                            Open Questions
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-2">
                            {minutes.questions.map((question, i) => (
                                <li key={i} className="flex items-start gap-2 text-sm">
                                    <HelpCircle className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                                    {question}
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}

export default function MeetingDetailPage() {
    const params = useParams()
    const router = useRouter()
    const [meeting, setMeeting] = useState<Meeting | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [chatMessage, setChatMessage] = useState("")
    const [chatHistory, setChatHistory] = useState<Array<{ role: "user" | "assistant"; content: string }>>([])
    const [isRegenerating, setIsRegenerating] = useState(false)
    const [privateNotes, setPrivateNotes] = useState("")
    const [savingNotes, setSavingNotes] = useState(false)
    const [notesSaved, setNotesSaved] = useState(false)
    const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    useEffect(() => {
        async function fetchMeeting() {
            try {
                setLoading(true)
                const res = await fetch(`/api/meetings/${params.id}`)
                if (!res.ok) {
                    if (res.status === 404) {
                        setError("Meeting not found")
                    } else {
                        setError("Failed to load meeting")
                    }
                    return
                }
                const data = await res.json()
                setMeeting(data)

                // Load private notes from PRIVATE_NOTES artifact
                const privateNotesArtifact = data.artifacts?.find((a: { type: string }) => a.type === "PRIVATE_NOTES")
                if (privateNotesArtifact) {
                    try {
                        const content = typeof privateNotesArtifact.content === 'string'
                            ? JSON.parse(privateNotesArtifact.content)
                            : privateNotesArtifact.content
                        setPrivateNotes(content?.text || "")
                    } catch {
                        setPrivateNotes(String(privateNotesArtifact.content || ""))
                    }
                }
            } catch (err) {
                console.error("Failed to fetch meeting:", err)
                setError("Failed to load meeting")
            } finally {
                setLoading(false)
            }
        }
        if (params.id) {
            fetchMeeting()
        }
    }, [params.id])

    // Autosave private notes with debounce
    const savePrivateNotes = useCallback(async (text: string) => {
        if (!meeting) return
        setSavingNotes(true)
        setNotesSaved(false)
        try {
            const res = await fetch(`/api/meetings/${meeting.id}/private-notes`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text }),
            })
            if (res.ok) {
                setNotesSaved(true)
                // Hide "Saved" indicator after 2 seconds
                setTimeout(() => setNotesSaved(false), 2000)
            }
        } catch (err) {
            console.error("Failed to save notes:", err)
        } finally {
            setSavingNotes(false)
        }
    }, [meeting])

    const handleNotesChange = (text: string) => {
        setPrivateNotes(text)
        setNotesSaved(false)

        // Debounced autosave (800ms)
        if (saveTimeoutRef.current) {
            clearTimeout(saveTimeoutRef.current)
        }
        saveTimeoutRef.current = setTimeout(() => {
            savePrivateNotes(text)
        }, 800)
    }

    const handleSaveNotes = async () => {
        // Clear any pending autosave
        if (saveTimeoutRef.current) {
            clearTimeout(saveTimeoutRef.current)
        }
        await savePrivateNotes(privateNotes)
    }

    const [isChatLoading, setIsChatLoading] = useState(false)

    const handleSendChat = async () => {
        if (!chatMessage.trim() || !meeting) return

        const question = chatMessage.trim()
        setChatMessage("")

        // Add user message to history
        setChatHistory(prev => [...prev, { role: "user", content: question }])

        setIsChatLoading(true)
        try {
            const res = await fetch("/api/ai/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    meetingId: meeting.id,
                    question,
                }),
            })

            const data = await res.json()

            if (!res.ok) {
                // Handle error
                setChatHistory(prev => [...prev, {
                    role: "assistant",
                    content: data.message || data.error || "Sorry, I couldn't process your question."
                }])
                return
            }

            // Add assistant response
            setChatHistory(prev => [...prev, {
                role: "assistant",
                content: data.answer || "No response received."
            }])
        } catch (err) {
            console.error("Chat error:", err)
            setChatHistory(prev => [...prev, {
                role: "assistant",
                content: "Failed to connect to AI service. Please try again."
            }])
        } finally {
            setIsChatLoading(false)
        }
    }

    const handleRegenerate = async () => {
        if (!meeting) return

        // Find transcript
        const transcriptArtifact = meeting.artifacts.find(a => a.type === "TRANSCRIPT")
        if (!transcriptArtifact) {
            alert("No transcript available to generate minutes from")
            return
        }

        // Ensure content is a string (could be parsed object in some cases)
        let transcriptContent = transcriptArtifact.content
        if (typeof transcriptContent === 'object') {
            transcriptContent = JSON.stringify(transcriptContent)
        }

        setIsRegenerating(true)
        try {
            const res = await fetch("/api/ai/summarize", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    meetingId: meeting.id,
                    transcript: transcriptContent,
                    meetingType: meeting.meetingType,
                }),
            })

            if (!res.ok) {
                const errorData = await res.json()
                console.error("Summarize error:", errorData)
                alert(errorData.message || "Failed to generate summary")
                return
            }

            // Refresh meeting data to show new minutes
            const meetingRes = await fetch(`/api/meetings/${meeting.id}`)
            if (meetingRes.ok) {
                const updatedMeeting = await meetingRes.json()
                setMeeting(updatedMeeting)
            }
        } catch (err) {
            console.error("Failed to regenerate:", err)
            alert("Failed to generate summary")
        } finally {
            setIsRegenerating(false)
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            </div>
        )
    }

    if (error || !meeting) {
        return (
            <div className="text-center py-12">
                <Calendar className="h-12 w-12 mx-auto text-zinc-300 dark:text-zinc-600 mb-4" />
                <h3 className="text-lg font-medium mb-2">{error || "Meeting not found"}</h3>
                <Button variant="outline" onClick={() => router.back()}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Go Back
                </Button>
            </div>
        )
    }

    const attendees = parseJSON<string[]>(meeting.attendees, [])
    const tags = parseJSON<string[]>(meeting.tags, [])

    // Parse transcript from artifacts
    const transcriptArtifact = meeting.artifacts.find(a => a.type === "TRANSCRIPT")
    let transcript: TranscriptEntry[] = []
    if (transcriptArtifact) {
        const content = transcriptArtifact.content
        // Handle both string content and pre-parsed object from API
        if (typeof content === 'string') {
            try {
                const parsed = JSON.parse(content)

                // Check for enhanced format with segments
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    const transcriptData = parsed as TranscriptContent

                    // If we have segments, use them with timestamps
                    if (transcriptData.segments && Array.isArray(transcriptData.segments)) {
                        transcript = transcriptData.segments.map((seg, index) => ({
                            speaker: seg.speaker || `Segment ${index + 1}`,
                            timestamp: formatTimestamp(seg.start),
                            text: seg.text.trim(),
                            start: seg.start,
                            end: seg.end,
                        }))
                    } else if (transcriptData.textFormatted) {
                        // Use formatted text as fallback
                        transcript = [{
                            speaker: "Transcript",
                            timestamp: "00:00",
                            text: transcriptData.textFormatted
                        }]
                    } else if (transcriptData.textRaw) {
                        transcript = [{
                            speaker: "Transcript",
                            timestamp: "00:00",
                            text: transcriptData.textRaw
                        }]
                    }
                } else if (Array.isArray(parsed)) {
                    // Legacy array format
                    transcript = parsed
                } else {
                    // Plain text
                    transcript = [{ speaker: "Transcript", timestamp: "00:00", text: String(parsed) }]
                }
            } catch {
                // Plain text transcript (not JSON)
                transcript = [{ speaker: "Transcript", timestamp: "00:00", text: content }]
            }
        } else if (Array.isArray(content)) {
            // Already parsed as array
            transcript = content
        } else if (typeof content === 'object' && content !== null) {
            // Pre-parsed enhanced format
            const transcriptData = content as TranscriptContent
            if (transcriptData.segments && Array.isArray(transcriptData.segments)) {
                transcript = transcriptData.segments.map((seg, index) => ({
                    speaker: seg.speaker || `Segment ${index + 1}`,
                    timestamp: formatTimestamp(seg.start),
                    text: seg.text.trim(),
                    start: seg.start,
                    end: seg.end,
                }))
            } else if (transcriptData.textFormatted) {
                transcript = [{ speaker: "Transcript", timestamp: "00:00", text: transcriptData.textFormatted }]
            }
        } else {
            // Unknown format, treat as string
            transcript = [{ speaker: "Transcript", timestamp: "00:00", text: String(content) }]
        }
    }

    // Parse minutes from artifacts
    const minutesArtifact = meeting.artifacts.find(a => a.type === "MINUTES")
    let minutes: Minutes | null = null
    if (minutesArtifact) {
        const content = minutesArtifact.content
        // Handle both string content and pre-parsed object from API
        if (typeof content === 'string') {
            try {
                minutes = JSON.parse(content)
            } catch {
                // Invalid minutes format
                console.error('Failed to parse minutes JSON:', content?.slice?.(0, 100))
            }
        } else if (typeof content === 'object' && content !== null) {
            // Already parsed by the API
            minutes = content as Minutes
        }
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.back()}
                        aria-label="Go back"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                            <h1 className="text-xl sm:text-2xl font-bold">{meeting.title}</h1>
                            {getMeetingTypeBadge(meeting.meetingType)}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-sm text-zinc-500 dark:text-zinc-400">
                            <div className="flex items-center gap-1">
                                <Calendar className="h-4 w-4" aria-hidden="true" />
                                {formatDate(new Date(meeting.startTime))}
                            </div>
                            <div className="flex items-center gap-1">
                                <Clock className="h-4 w-4" aria-hidden="true" />
                                {formatTime(new Date(meeting.startTime))}
                            </div>
                            {attendees.length > 0 && (
                                <div className="flex items-center gap-1">
                                    <Users className="h-4 w-4" aria-hidden="true" />
                                    {attendees.length} attendee{attendees.length !== 1 ? "s" : ""}
                                </div>
                            )}
                        </div>
                        {/* Attendee Names */}
                        {attendees.length > 0 && (
                            <div className="flex items-center gap-2 mt-2 flex-wrap">
                                <Users className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {attendees.slice(0, 5).map((attendee) => (
                                        <div key={attendee} className="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded-full">
                                            <Avatar className="h-5 w-5">
                                                <AvatarFallback className="text-[10px]">
                                                    {attendee.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span className="text-xs font-medium">{attendee}</span>
                                        </div>
                                    ))}
                                    {attendees.length > 5 && (
                                        <span className="text-xs text-zinc-500">+{attendees.length - 5} more</span>
                                    )}
                                </div>
                            </div>
                        )}
                        {tags.length > 0 && (
                            <div className="flex items-center gap-2 mt-2 flex-wrap">
                                <Tag className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                                {tags.map((tag) => (
                                    <Badge key={tag} variant="outline" className="text-xs">
                                        {tag}
                                    </Badge>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 ml-12 sm:ml-0">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRegenerate}
                        disabled={isRegenerating}
                        aria-label="Regenerate summary"
                    >
                        <RotateCcw className={`h-4 w-4 ${isRegenerating ? "animate-spin" : ""}`} />
                        <span className="hidden sm:inline ml-2">Regenerate</span>
                    </Button>
                    <Button variant="outline" size="sm" aria-label="Export meeting">
                        <Download className="h-4 w-4" />
                        <span className="hidden sm:inline ml-2">Export</span>
                    </Button>
                    <Button variant="outline" size="sm" aria-label="Share meeting">
                        <Share2 className="h-4 w-4" />
                        <span className="hidden sm:inline ml-2">Share</span>
                    </Button>
                </div>
            </div>

            {/* Mobile: Full-width Tabs */}
            <div className="lg:hidden">
                <Tabs defaultValue="minutes" className="w-full">
                    <TabsList className="w-full grid grid-cols-4" aria-label="Meeting content tabs">
                        <TabsTrigger value="transcript" className="text-xs sm:text-sm">
                            <FileText className="h-4 w-4 sm:mr-1" />
                            <span className="hidden sm:inline">Transcript</span>
                        </TabsTrigger>
                        <TabsTrigger value="minutes" className="text-xs sm:text-sm">
                            <Lightbulb className="h-4 w-4 sm:mr-1" />
                            <span className="hidden sm:inline">Minutes</span>
                        </TabsTrigger>
                        <TabsTrigger value="chat" className="text-xs sm:text-sm">
                            <MessageCircle className="h-4 w-4 sm:mr-1" />
                            <span className="hidden sm:inline">Ask</span>
                        </TabsTrigger>
                        <TabsTrigger value="private" className="text-xs sm:text-sm">
                            <Lock className="h-4 w-4 sm:mr-1" />
                            <span className="hidden sm:inline">Private</span>
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="transcript" className="mt-4">
                        <Card>
                            <CardHeader className="border-b border-zinc-100 dark:border-zinc-800">
                                <CardTitle className="text-lg">Transcript</CardTitle>
                            </CardHeader>
                            <CardContent className="p-0 max-h-[60vh] overflow-y-auto">
                                <TranscriptPanel transcript={transcript} />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="minutes" className="mt-4">
                        <MinutesPanel minutes={minutes} actionItems={meeting.actionItems} />
                    </TabsContent>

                    <TabsContent value="chat" className="mt-4">
                        <Card className="h-[400px] flex flex-col">
                            <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
                                <CardTitle className="text-base">Ask this meeting</CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 overflow-y-auto p-4">
                                {chatHistory.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-center p-4">
                                        <MessageCircle className="h-10 w-10 text-zinc-300 dark:text-zinc-600 mb-3" />
                                        <h3 className="font-medium mb-2 text-sm">Ask anything</h3>
                                        <div className="flex flex-col gap-2">
                                            {["What were the decisions?", "Who has action items?"].map((suggestion) => (
                                                <Button
                                                    key={suggestion}
                                                    variant="outline"
                                                    size="sm"
                                                    className="text-xs"
                                                    onClick={() => setChatMessage(suggestion)}
                                                >
                                                    {suggestion}
                                                </Button>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {chatHistory.map((msg, i) => (
                                            <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                                <div
                                                    className={`max-w-[85%] rounded-2xl px-4 py-2 ${msg.role === "user" ? "bg-violet-600 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
                                                >
                                                    <p className="text-sm">{msg.content}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                            <div className="p-3 border-t border-zinc-100 dark:border-zinc-800">
                                <form onSubmit={(e) => { e.preventDefault(); handleSendChat() }} className="flex gap-2">
                                    <Input
                                        placeholder="Ask a question..."
                                        value={chatMessage}
                                        onChange={(e) => setChatMessage(e.target.value)}
                                        className="flex-1"
                                        aria-label="Chat message"
                                    />
                                    <Button type="submit" size="icon" aria-label="Send message">
                                        <Send className="h-4 w-4" />
                                    </Button>
                                </form>
                            </div>
                        </Card>
                    </TabsContent>

                    <TabsContent value="private" className="mt-4">
                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Lock className="h-4 w-4 text-zinc-500" />
                                    Private Notes
                                </CardTitle>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    These notes are never included in shared exports
                                </p>
                            </CardHeader>
                            <CardContent>
                                <Textarea
                                    placeholder="Add private notes..."
                                    value={privateNotes}
                                    onChange={(e) => handleNotesChange(e.target.value)}
                                    rows={6}
                                    aria-label="Private notes"
                                />
                                <div className="flex items-center gap-2 mt-3">
                                    <Button size="sm" onClick={handleSaveNotes} disabled={savingNotes}>
                                        {savingNotes ? "Saving..." : "Save Notes"}
                                    </Button>
                                    {notesSaved && (
                                        <span className="text-xs text-green-600 dark:text-green-400">✓ Saved</span>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>

            {/* Desktop: Split View */}
            <div className="hidden lg:grid lg:grid-cols-2 gap-6">
                {/* Left: Transcript */}
                <Card className="lg:sticky lg:top-6 lg:self-start lg:max-h-[calc(100vh-8rem)] lg:overflow-hidden flex flex-col">
                    <CardHeader className="border-b border-zinc-100 dark:border-zinc-800">
                        <CardTitle className="text-lg">Transcript</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 overflow-y-auto p-0">
                        <TranscriptPanel transcript={transcript} />
                    </CardContent>
                </Card>

                {/* Right: Minutes & Chat */}
                <div className="space-y-6">
                    <Tabs defaultValue="minutes" className="w-full">
                        <TabsList className="w-full" aria-label="Meeting content tabs">
                            <TabsTrigger value="minutes" className="flex-1">Minutes</TabsTrigger>
                            <TabsTrigger value="chat" className="flex-1">
                                <MessageCircle className="h-4 w-4 mr-2" />
                                Ask
                            </TabsTrigger>
                            <TabsTrigger value="private" className="flex-1">
                                <Lock className="h-4 w-4 mr-2" />
                                Private
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="minutes" className="space-y-4 mt-4">
                            <MinutesPanel minutes={minutes} actionItems={meeting.actionItems} />
                        </TabsContent>

                        <TabsContent value="chat" className="mt-4">
                            <Card className="h-[500px] flex flex-col">
                                <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
                                    <CardTitle className="text-base">Ask this meeting</CardTitle>
                                </CardHeader>
                                <CardContent className="flex-1 overflow-y-auto p-4">
                                    {chatHistory.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-center p-6">
                                            <MessageCircle className="h-12 w-12 text-zinc-300 dark:text-zinc-600 mb-4" />
                                            <h3 className="font-medium mb-2">Ask anything about this meeting</h3>
                                            <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
                                                I can help you find specific information, summarize discussions, or explain decisions.
                                            </p>
                                            <div className="flex flex-wrap gap-2 justify-center">
                                                {["What were the main decisions?", "Who has action items?", "What are the risks?"].map((suggestion) => (
                                                    <Button
                                                        key={suggestion}
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-xs"
                                                        onClick={() => setChatMessage(suggestion)}
                                                    >
                                                        {suggestion}
                                                    </Button>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {chatHistory.map((msg, i) => (
                                                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                                    <div
                                                        className={`max-w-[80%] rounded-2xl px-4 py-2 ${msg.role === "user" ? "bg-violet-600 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
                                                    >
                                                        <p className="text-sm">{msg.content}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                                <div className="p-4 border-t border-zinc-100 dark:border-zinc-800">
                                    <form onSubmit={(e) => { e.preventDefault(); handleSendChat() }} className="flex gap-2">
                                        <Input
                                            placeholder="Ask a question..."
                                            value={chatMessage}
                                            onChange={(e) => setChatMessage(e.target.value)}
                                            className="flex-1"
                                            aria-label="Chat message"
                                        />
                                        <Button type="submit" size="icon" aria-label="Send message">
                                            <Send className="h-4 w-4" />
                                        </Button>
                                    </form>
                                </div>
                            </Card>
                        </TabsContent>

                        <TabsContent value="private" className="mt-4">
                            <Card>
                                <CardHeader className="pb-3">
                                    <CardTitle className="text-base flex items-center gap-2">
                                        <Lock className="h-4 w-4 text-zinc-500" />
                                        Private Notes
                                    </CardTitle>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                        These notes are never included in shared exports
                                    </p>
                                </CardHeader>
                                <CardContent>
                                    <Textarea
                                        placeholder="Add private notes that will not be shared..."
                                        value={privateNotes}
                                        onChange={(e) => handleNotesChange(e.target.value)}
                                        rows={6}
                                        aria-label="Private notes"
                                    />
                                    <div className="flex items-center gap-2 mt-3">
                                        <Button size="sm" onClick={handleSaveNotes} disabled={savingNotes}>
                                            {savingNotes ? "Saving..." : "Save Notes"}
                                        </Button>
                                        {notesSaved && (
                                            <span className="text-xs text-green-600 dark:text-green-400">✓ Saved</span>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>
            </div>
        </div>
    )
}
