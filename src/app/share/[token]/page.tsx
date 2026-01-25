import { notFound } from "next/navigation"
import { prisma } from "@/lib/db/prisma"
import { formatDate, formatTime, parseJSON } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
    Calendar,
    Clock,
    Users,
    CheckSquare,
    AlertTriangle,
    HelpCircle,
    Lightbulb,
    Download,
} from "lucide-react"
import Link from "next/link"

interface MeetingMinutes {
    summary?: string
    keyPoints?: string[]
    decisions?: Array<{ text: string; owner?: string }>
    actionItems?: Array<{ text: string; assignee?: string; dueDate?: string }>
    risks?: string[]
    questions?: string[]
}

function getMeetingTypeBadge(type: string) {
    const variants: Record<string, { label: string }> = {
        ONE_ON_ONE: { label: "1:1" },
        TEAM: { label: "Team" },
        STANDUP: { label: "Standup" },
        INTERVIEW: { label: "Interview" },
        CUSTOMER: { label: "Customer" },
        CUSTOM: { label: "Meeting" },
    }
    const config = variants[type] || variants.CUSTOM
    return <Badge variant="secondary">{config.label}</Badge>
}

export default async function SharedMeetingPage({
    params,
}: {
    params: Promise<{ token: string }>
}) {
    const { token } = await params

    // Find the share link and its meeting
    const shareLink = await prisma.shareLink.findUnique({
        where: { token },
        include: {
            meeting: {
                include: {
                    artifacts: true,
                    actionItems: {
                        orderBy: { createdAt: "desc" },
                    },
                },
            },
        },
    })

    // Check if share link exists
    if (!shareLink) {
        notFound()
    }

    // Check if expired
    if (shareLink.expiresAt && new Date(shareLink.expiresAt) < new Date()) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950">
                <Card className="max-w-md">
                    <CardContent className="pt-6 text-center">
                        <AlertTriangle className="h-12 w-12 mx-auto text-amber-500 mb-4" />
                        <h1 className="text-xl font-bold mb-2">Link Expired</h1>
                        <p className="text-zinc-500 dark:text-zinc-400">
                            This share link has expired. Please request a new one from the meeting owner.
                        </p>
                    </CardContent>
                </Card>
            </div>
        )
    }

    const meeting = shareLink.meeting
    const attendees = parseJSON<string[]>(meeting.attendees, [])

    // Parse minutes artifact
    const minutesArtifact = meeting.artifacts
        .filter((a) => a.type === "MINUTES")
        .sort((a, b) => b.version - a.version)[0]

    const minutes: MeetingMinutes | null = minutesArtifact
        ? parseJSON<MeetingMinutes>(minutesArtifact.content, null as unknown as MeetingMinutes)
        : null

    // Parse transcript
    const transcriptArtifact = meeting.artifacts.find((a) => a.type === "TRANSCRIPT")
    let transcript: string | null = null
    if (transcriptArtifact) {
        try {
            const parsed = JSON.parse(transcriptArtifact.content)
            if (Array.isArray(parsed)) {
                transcript = parsed.map((e: { speaker: string; text: string }) => `${e.speaker}: ${e.text}`).join("\n")
            } else {
                transcript = transcriptArtifact.content
            }
        } catch {
            transcript = transcriptArtifact.content
        }
    }

    // Filter private notes if not allowed
    const actionItems = meeting.actionItems

    return (
        <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 py-8 px-4">
            <div className="max-w-4xl mx-auto space-y-6">
                {/* Header */}
                <div className="text-center mb-8">
                    <Badge variant="outline" className="mb-4">
                        Shared Meeting Notes
                    </Badge>
                    <h1 className="text-3xl font-bold tracking-tight mb-2">{meeting.title}</h1>
                    <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-zinc-500 dark:text-zinc-400">
                        <div className="flex items-center gap-1">
                            <Calendar className="h-4 w-4" />
                            {formatDate(meeting.startTime)}
                        </div>
                        <div className="flex items-center gap-1">
                            <Clock className="h-4 w-4" />
                            {formatTime(meeting.startTime)}
                        </div>
                        {attendees.length > 0 && (
                            <div className="flex items-center gap-1">
                                <Users className="h-4 w-4" />
                                {attendees.length} attendee{attendees.length !== 1 ? "s" : ""}
                            </div>
                        )}
                        {getMeetingTypeBadge(meeting.meetingType)}
                    </div>
                </div>

                {/* Summary */}
                {minutes?.summary && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <Lightbulb className="h-5 w-5 text-amber-500" />
                                Summary
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-zinc-600 dark:text-zinc-300">{minutes.summary}</p>
                        </CardContent>
                    </Card>
                )}

                {/* Key Points */}
                {minutes?.keyPoints && minutes.keyPoints.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Key Points</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ul className="space-y-2">
                                {minutes.keyPoints.map((point, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm">
                                        <span className="text-violet-500 mt-1">•</span>
                                        <span>{point}</span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                )}

                {/* Decisions */}
                {minutes?.decisions && minutes.decisions.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <CheckSquare className="h-5 w-5 text-emerald-500" />
                                Decisions
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ul className="space-y-3">
                                {minutes.decisions.map((decision, i) => (
                                    <li key={i} className="flex items-start justify-between gap-4 text-sm">
                                        <span>{decision.text}</span>
                                        {decision.owner && (
                                            <Badge variant="secondary" className="shrink-0">
                                                {decision.owner}
                                            </Badge>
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
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <CheckSquare className="h-5 w-5 text-blue-500" />
                                Action Items ({actionItems.length})
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3">
                                {actionItems.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex items-start gap-3 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={item.status === "DONE"}
                                            readOnly
                                            className="mt-1 rounded"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-sm font-medium ${item.status === "DONE" ? "line-through text-zinc-400" : ""}`}>
                                                {item.text}
                                            </p>
                                            <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                                                {item.assignee && <span>@{item.assignee}</span>}
                                                {item.dueDate && <span>Due: {formatDate(item.dueDate)}</span>}
                                            </div>
                                        </div>
                                        <Badge
                                            variant={item.priority === "HIGH" ? "destructive" : item.priority === "MEDIUM" ? "warning" : "secondary"}
                                        >
                                            {item.priority}
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Risks */}
                {minutes?.risks && minutes.risks.length > 0 && (
                    <Card className="border-amber-200 dark:border-amber-900/50">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="h-5 w-5" />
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

                {/* Questions */}
                {minutes?.questions && minutes.questions.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <HelpCircle className="h-5 w-5 text-blue-500" />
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

                {/* Transcript */}
                {transcript && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">Transcript</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <details className="group">
                                <summary className="cursor-pointer text-sm text-violet-600 hover:text-violet-700">
                                    Click to expand transcript
                                </summary>
                                <pre className="mt-4 p-4 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-xs overflow-x-auto whitespace-pre-wrap">
                                    {transcript}
                                </pre>
                            </details>
                        </CardContent>
                    </Card>
                )}

                {/* Export buttons */}
                <div className="flex justify-center gap-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <Button variant="outline" asChild>
                        <Link href={`/api/share?token=${token}&format=markdown`} target="_blank">
                            <Download className="h-4 w-4 mr-2" />
                            Download Markdown
                        </Link>
                    </Button>
                    <Button variant="outline" asChild>
                        <Link href={`/api/share?token=${token}&format=pdf`} target="_blank">
                            <Download className="h-4 w-4 mr-2" />
                            Download PDF
                        </Link>
                    </Button>
                </div>

                {/* Footer */}
                <div className="text-center text-xs text-zinc-400 pt-8">
                    <p>Shared via Notella</p>
                </div>
            </div>
        </div>
    )
}
