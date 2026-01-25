"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
    ArrowLeft,
    Users,
    Tag,
    Upload,
    FileText,
    Mic,
    AlertCircle,
    Loader2,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/use-toast"

const meetingTypes = [
    { value: "ONE_ON_ONE", label: "1:1 Meeting", description: "Private meeting between two people" },
    { value: "TEAM", label: "Team Meeting", description: "Regular team sync or planning" },
    { value: "STANDUP", label: "Standup", description: "Quick daily sync" },
    { value: "INTERVIEW", label: "Interview", description: "Candidate interview" },
    { value: "CUSTOMER", label: "Customer Meeting", description: "External meeting with customers" },
    { value: "CUSTOM", label: "Custom", description: "Other meeting type" },
]

export default function NewMeetingPage() {
    const router = useRouter()
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [isTranscribing, setIsTranscribing] = useState(false)
    const [uploadMode, setUploadMode] = useState<"text" | "audio">("text")
    const [consentGiven, setConsentGiven] = useState(false)

    const [formData, setFormData] = useState({
        title: "",
        meetingType: "",
        startTime: "", // Initialize empty, set in useEffect to avoid hydration mismatch
        attendees: "",
        tags: "",
        transcript: "",
        audioFile: null as File | null,
        audioPath: null as string | null,
    })

    // Set default datetime on client-side only to avoid hydration mismatch
    useEffect(() => {
        setFormData(prev => ({
            ...prev,
            startTime: new Date().toISOString().slice(0, 16),
        }))
    }, [])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!consentGiven && formData.audioFile) {
            toast({
                title: "Consent Required",
                description: "Please confirm recording consent before submitting",
                variant: "destructive",
            })
            return
        }

        setIsSubmitting(true)

        let transcriptToUse = formData.transcript
        let audioPathToUse = formData.audioPath

        try {
            // Handle audio transcription if file is selected and not already transcribed
            if (formData.audioFile && !formData.transcript) {
                setIsTranscribing(true)

                const audioFormData = new FormData()
                audioFormData.append("file", formData.audioFile)

                try {
                    const audioRes = await fetch("/api/transcribe", {
                        method: "POST",
                        body: audioFormData,
                    })

                    const audioData = await audioRes.json()

                    if (audioRes.ok && audioData.transcript) {
                        // Store full transcription data including segments for proper display
                        transcriptToUse = JSON.stringify({
                            textFormatted: audioData.transcript,
                            textRaw: audioData.transcriptRaw,
                            segments: audioData.segments || [],
                            language: audioData.language,
                            durationMs: audioData.durationMs,
                            speakers: audioData.speakers,
                            speakerCount: audioData.speakerCount,
                        })
                        audioPathToUse = audioData.audioPath || null

                        toast({
                            title: "Transcription Complete",
                            description: `Transcribed ${audioData.duration ? Math.round(audioData.duration) + 's of audio' : 'audio successfully'}`,
                            variant: "success",
                        })
                    } else {
                        // Transcription failed - warn but continue with meeting creation
                        console.warn("Transcription failed:", audioData)
                        toast({
                            title: "Transcription Failed",
                            description: audioData.message || "Could not transcribe audio. Meeting will be created without transcript.",
                            variant: "warning",
                        })
                        // Keep audioPath if it was saved despite transcription failure
                        audioPathToUse = audioData.audioPath || null
                    }
                } catch (transcribeError) {
                    console.error("Transcription error:", transcribeError)
                    toast({
                        title: "Transcription Error",
                        description: "Could not connect to transcription service. Meeting will be created without transcript.",
                        variant: "warning",
                    })
                }

                setIsTranscribing(false)
            }

            // Create the meeting (continue regardless of transcription result)
            const res = await fetch("/api/meetings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: formData.title,
                    meetingType: formData.meetingType || "CUSTOM",
                    startTime: formData.startTime ? new Date(formData.startTime).toISOString() : new Date().toISOString(),
                    attendees: formData.attendees.split(",").map(a => a.trim()).filter(Boolean),
                    tags: formData.tags.split(",").map(t => t.trim()).filter(Boolean),
                    transcript: transcriptToUse,
                    audioPath: audioPathToUse,
                }),
            })

            if (!res.ok) {
                const errorData = await res.json()
                throw new Error(errorData.error || "Failed to create meeting")
            }

            const meeting = await res.json()

            // Auto-generate summary if we have a transcript
            if (transcriptToUse) {
                toast({
                    title: "Generating Summary...",
                    description: "AI is analyzing your meeting transcript",
                })

                try {
                    const summaryRes = await fetch("/api/ai/summarize", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            meetingId: meeting.id,
                            transcript: transcriptToUse,
                            meetingType: formData.meetingType || "CUSTOM",
                        }),
                    })

                    if (summaryRes.ok) {
                        toast({
                            title: "Summary Generated",
                            description: "Meeting notes and action items have been created",
                            variant: "success",
                        })
                    } else {
                        // Summary failed but meeting was created
                        toast({
                            title: "Summary Generation Failed",
                            description: "You can regenerate it from the meeting page",
                            variant: "warning",
                        })
                    }
                } catch (summaryError) {
                    console.error("Summary generation error:", summaryError)
                    toast({
                        title: "Summary Error",
                        description: "Could not generate summary. Try regenerating from the meeting page.",
                        variant: "warning",
                    })
                }
            }

            toast({
                title: "Meeting Created",
                description: "Your meeting has been created successfully",
                variant: "success",
            })

            router.push(`/meetings/${meeting.id}`)
        } catch (err) {
            console.error("Meeting creation failed:", err)
            toast({
                title: "Error",
                description: err instanceof Error ? err.message : "Failed to create meeting",
                variant: "destructive",
            })
        } finally {
            setIsSubmitting(false)
            setIsTranscribing(false)
        }
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            // Validate file size (200MB)
            if (file.size > 200 * 1024 * 1024) {
                toast({
                    title: "File Too Large",
                    description: "Maximum file size is 200MB",
                    variant: "destructive",
                })
                return
            }
            setFormData(prev => ({ ...prev, audioFile: file, transcript: "" }))
        }
    }

    return (
        <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                    <h1 className="text-2xl font-bold">New Meeting</h1>
                    <p className="text-zinc-500 dark:text-zinc-400">
                        Create a new meeting note and generate AI minutes
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* Basic Info */}
                <Card>
                    <CardHeader>
                        <CardTitle>Meeting Details</CardTitle>
                        <CardDescription>Basic information about your meeting</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="title">Title *</Label>
                            <Input
                                id="title"
                                placeholder="e.g., Weekly Team Sync"
                                value={formData.title}
                                onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                                required
                            />
                        </div>

                        <div className="grid sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="type">Meeting Type *</Label>
                                <Select
                                    value={formData.meetingType}
                                    onValueChange={(value) => setFormData(prev => ({ ...prev, meetingType: value }))}
                                    required
                                >
                                    <SelectTrigger id="type">
                                        <SelectValue placeholder="Select type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {meetingTypes.map((type) => (
                                            <SelectItem key={type.value} value={type.value}>
                                                <div>
                                                    <div className="font-medium">{type.label}</div>
                                                    <div className="text-xs text-zinc-500">{type.description}</div>
                                                </div>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="datetime">Date & Time *</Label>
                                <Input
                                    id="datetime"
                                    type="datetime-local"
                                    value={formData.startTime}
                                    onChange={(e) => setFormData(prev => ({ ...prev, startTime: e.target.value }))}
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="attendees">Attendees</Label>
                            <div className="flex items-center gap-2">
                                <Users className="h-4 w-4 text-zinc-400" />
                                <Input
                                    id="attendees"
                                    placeholder="Enter names, separated by commas"
                                    value={formData.attendees}
                                    onChange={(e) => setFormData(prev => ({ ...prev, attendees: e.target.value }))}
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="tags">Tags</Label>
                            <div className="flex items-center gap-2">
                                <Tag className="h-4 w-4 text-zinc-400" />
                                <Input
                                    id="tags"
                                    placeholder="e.g., sprint-planning, q1-review"
                                    value={formData.tags}
                                    onChange={(e) => setFormData(prev => ({ ...prev, tags: e.target.value }))}
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Transcript Input */}
                <Card>
                    <CardHeader>
                        <CardTitle>Meeting Content</CardTitle>
                        <CardDescription>
                            Paste transcript text or upload an audio recording
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {/* Mode Toggle */}
                        <div className="flex gap-2 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 w-fit">
                            <Button
                                type="button"
                                variant={uploadMode === "text" ? "secondary" : "ghost"}
                                size="sm"
                                onClick={() => setUploadMode("text")}
                            >
                                <FileText className="h-4 w-4 mr-2" />
                                Paste Text
                            </Button>
                            <Button
                                type="button"
                                variant={uploadMode === "audio" ? "secondary" : "ghost"}
                                size="sm"
                                onClick={() => setUploadMode("audio")}
                            >
                                <Mic className="h-4 w-4 mr-2" />
                                Upload Audio
                            </Button>
                        </div>

                        {uploadMode === "text" ? (
                            <div className="space-y-2">
                                <Label htmlFor="transcript">Transcript / Notes</Label>
                                <Textarea
                                    id="transcript"
                                    placeholder="Paste your meeting transcript or notes here...

Example format:
[00:00:30] Alice: Let's start with the sprint review.
[00:01:15] Bob: I completed the authentication module."
                                    value={formData.transcript}
                                    onChange={(e) => setFormData(prev => ({ ...prev, transcript: e.target.value }))}
                                    rows={12}
                                    className="font-mono text-sm"
                                />
                                <p className="text-xs text-zinc-500">
                                    Tip: Include timestamps and speaker names for better AI analysis
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div
                                    className="border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center hover:border-violet-400 dark:hover:border-violet-600 transition-colors cursor-pointer"
                                    onClick={() => document.getElementById("audio-upload")?.click()}
                                >
                                    <input
                                        id="audio-upload"
                                        type="file"
                                        accept="audio/*,video/mp4,video/webm"
                                        className="hidden"
                                        onChange={handleFileChange}
                                    />
                                    <Upload className="h-10 w-10 mx-auto text-zinc-400 mb-4" />
                                    <h3 className="font-medium mb-1">
                                        {formData.audioFile ? formData.audioFile.name : "Upload audio file"}
                                    </h3>
                                    <p className="text-sm text-zinc-500">
                                        Supports MP3, WAV, M4A, WebM up to 200MB
                                    </p>
                                    {formData.audioFile && (
                                        <Badge variant="secondary" className="mt-2">
                                            {(formData.audioFile.size / (1024 * 1024)).toFixed(2)} MB
                                        </Badge>
                                    )}
                                </div>

                                {formData.audioFile && (
                                    <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                                        <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                                        <div className="flex-1">
                                            <h4 className="font-medium text-amber-800 dark:text-amber-200 text-sm">
                                                Recording Consent Required
                                            </h4>
                                            <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                                                Please confirm that all meeting participants have consented to being recorded.
                                            </p>
                                            <div className="flex items-center gap-2 mt-3">
                                                <Switch
                                                    id="consent"
                                                    checked={consentGiven}
                                                    onCheckedChange={setConsentGiven}
                                                />
                                                <Label htmlFor="consent" className="text-sm text-amber-800 dark:text-amber-200">
                                                    I confirm all participants consented to recording
                                                </Label>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Submit */}
                <div className="flex justify-end gap-3">
                    <Button type="button" variant="outline" onClick={() => router.back()}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isSubmitting || isTranscribing}>
                        {isTranscribing ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Transcribing...
                            </>
                        ) : isSubmitting ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Creating...
                            </>
                        ) : (
                            <>
                                Create Meeting
                            </>
                        )}
                    </Button>
                </div>
            </form>
        </div>
    )
}
