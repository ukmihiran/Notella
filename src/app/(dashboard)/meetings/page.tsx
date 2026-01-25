"use client"

import { useState, useEffect, Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
    Calendar,
    LayoutGrid,
    List,
    Filter,
    Search,
    Plus,
    MoreHorizontal,
    Download,
    Share2,
    Trash2,
    Loader2,
    Copy,
    Check,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { formatDate, formatRelativeTime, parseJSON } from "@/lib/utils"

interface Meeting {
    id: string
    title: string
    meetingType: string
    startTime: string
    attendees: string
    artifacts?: Array<{ type: string; content: string }>
    actionItems?: Array<{ id: string; status: string }>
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

function extractSummary(artifacts: Array<{ type: string; content: string }> | undefined): string {
    if (!artifacts) return ""
    const minutes = artifacts.find(a => a.type === "MINUTES")
    if (!minutes) return ""
    try {
        const parsed = JSON.parse(minutes.content)
        return parsed.summary || ""
    } catch {
        return ""
    }
}

// Simple toast notification
function Toast({ message, type, onClose }: { message: string; type: "success" | "error"; onClose: () => void }) {
    useEffect(() => {
        const timer = setTimeout(onClose, 3000)
        return () => clearTimeout(timer)
    }, [onClose])

    return (
        <div className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg ${type === "success"
                ? "bg-emerald-600 text-white"
                : "bg-red-600 text-white"
            }`}>
            {message}
        </div>
    )
}

function MeetingsPageContent() {
    const searchParams = useSearchParams()
    const [meetings, setMeetings] = useState<Meeting[]>([])
    const [loading, setLoading] = useState(true)
    const [viewMode, setViewMode] = useState<"cards" | "table">("cards")
    const [searchQuery, setSearchQuery] = useState(searchParams?.get("search") || "")
    const [typeFilter, setTypeFilter] = useState("all")
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [meetingToDelete, setMeetingToDelete] = useState<Meeting | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null)
    const [copiedLink, setCopiedLink] = useState<string | null>(null)

    const fetchMeetings = async () => {
        try {
            setLoading(true)
            const res = await fetch("/api/meetings")
            if (res.ok) {
                const data = await res.json()
                setMeetings(data.meetings || [])
            }
        } catch (err) {
            console.error("Failed to fetch meetings:", err)
            setToast({ message: "Failed to load meetings", type: "error" })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchMeetings()
    }, [])

    const handleDelete = async () => {
        if (!meetingToDelete) return

        setIsDeleting(true)
        try {
            const res = await fetch(`/api/meetings/${meetingToDelete.id}`, {
                method: "DELETE",
            })

            if (res.ok) {
                setMeetings(meetings.filter(m => m.id !== meetingToDelete.id))
                setToast({ message: "Meeting deleted successfully", type: "success" })
            } else {
                const data = await res.json()
                setToast({ message: data.error || "Failed to delete meeting", type: "error" })
            }
        } catch (err) {
            console.error("Failed to delete meeting:", err)
            setToast({ message: "Failed to delete meeting", type: "error" })
        } finally {
            setIsDeleting(false)
            setDeleteDialogOpen(false)
            setMeetingToDelete(null)
        }
    }

    const handleExport = async (meetingId: string, format: "markdown" | "pdf") => {
        try {
            window.open(`/api/share?meetingId=${meetingId}&format=${format}`, "_blank")
            setToast({ message: `Exporting as ${format.toUpperCase()}...`, type: "success" })
        } catch (err) {
            console.error("Failed to export:", err)
            setToast({ message: "Failed to export meeting", type: "error" })
        }
    }

    const handleShare = async (meetingId: string) => {
        try {
            const res = await fetch("/api/share", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    meetingId,
                    expiresInDays: 7,
                    includePrivateNotes: false,
                }),
            })

            if (res.ok) {
                const data = await res.json()
                await navigator.clipboard.writeText(data.shareUrl)
                setCopiedLink(meetingId)
                setToast({ message: "Share link copied to clipboard!", type: "success" })
                setTimeout(() => setCopiedLink(null), 2000)
            } else {
                const data = await res.json()
                setToast({ message: data.error || "Failed to create share link", type: "error" })
            }
        } catch (err) {
            console.error("Failed to share:", err)
            setToast({ message: "Failed to create share link", type: "error" })
        }
    }

    const confirmDelete = (meeting: Meeting) => {
        setMeetingToDelete(meeting)
        setDeleteDialogOpen(true)
    }

    const filteredMeetings = meetings.filter((meeting) => {
        const summary = extractSummary(meeting.artifacts)
        const matchesSearch = meeting.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            summary.toLowerCase().includes(searchQuery.toLowerCase())
        const matchesType = typeFilter === "all" || meeting.meetingType === typeFilter
        return matchesSearch && matchesType
    })

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Toast notification */}
            {toast && (
                <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
            )}

            {/* Delete confirmation dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Meeting</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete "{meetingToDelete?.title}"? This will also delete all action items, artifacts, and share links associated with this meeting. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            disabled={isDeleting}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            {isDeleting ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Deleting...
                                </>
                            ) : (
                                "Delete Meeting"
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Meetings</h1>
                    <p className="text-zinc-500 dark:text-zinc-400">
                        {filteredMeetings.length} meeting{filteredMeetings.length !== 1 ? "s" : ""} found
                    </p>
                </div>
                <Button asChild>
                    <Link href="/meetings/new">
                        <Plus className="h-4 w-4" />
                        New Meeting
                    </Link>
                </Button>
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
                    <Input
                        type="search"
                        placeholder="Search meetings..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10"
                        aria-label="Search meetings"
                    />
                </div>

                <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="w-[180px]" aria-label="Filter by type">
                        <Filter className="h-4 w-4 mr-2" aria-hidden="true" />
                        <SelectValue placeholder="All Types" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Types</SelectItem>
                        <SelectItem value="ONE_ON_ONE">1:1 Meetings</SelectItem>
                        <SelectItem value="TEAM">Team Meetings</SelectItem>
                        <SelectItem value="STANDUP">Standups</SelectItem>
                        <SelectItem value="INTERVIEW">Interviews</SelectItem>
                        <SelectItem value="CUSTOMER">Customer Meetings</SelectItem>
                    </SelectContent>
                </Select>

                <div className="flex items-center gap-1 border rounded-lg p-1 bg-zinc-100/80 dark:bg-zinc-800/80">
                    <Button
                        variant={viewMode === "cards" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setViewMode("cards")}
                        aria-label="Card view"
                    >
                        <LayoutGrid className="h-4 w-4" />
                    </Button>
                    <Button
                        variant={viewMode === "table" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setViewMode("table")}
                        aria-label="Table view"
                    >
                        <List className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* Meeting List - Cards View */}
            {filteredMeetings.length > 0 && viewMode === "cards" && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredMeetings.map((meeting) => {
                        const attendees = parseJSON<string[]>(meeting.attendees, [])
                        const summary = extractSummary(meeting.artifacts)
                        const actionItemCount = meeting.actionItems?.length || 0
                        const hasOpenActions = meeting.actionItems?.some(a => a.status !== "DONE") || false

                        return (
                            <Card key={meeting.id} className="hover:shadow-xl transition-all group">
                                <CardContent className="p-5">
                                    <div className="flex items-start justify-between mb-3">
                                        {getMeetingTypeBadge(meeting.meetingType)}
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Meeting options">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onClick={() => handleExport(meeting.id, "markdown")}>
                                                    <Download className="h-4 w-4 mr-2" />
                                                    Export Markdown
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => handleExport(meeting.id, "pdf")}>
                                                    <Download className="h-4 w-4 mr-2" />
                                                    Export PDF
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => handleShare(meeting.id)}>
                                                    {copiedLink === meeting.id ? (
                                                        <>
                                                            <Check className="h-4 w-4 mr-2 text-emerald-500" />
                                                            Copied!
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Share2 className="h-4 w-4 mr-2" />
                                                            Share Link
                                                        </>
                                                    )}
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    className="text-red-600"
                                                    onClick={() => confirmDelete(meeting)}
                                                >
                                                    <Trash2 className="h-4 w-4 mr-2" />
                                                    Delete
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    <Link href={`/meetings/${meeting.id}`} className="block">
                                        <h3 className="font-semibold text-lg mb-2 group-hover:text-violet-600 transition-colors line-clamp-1">
                                            {meeting.title}
                                        </h3>
                                        {summary && (
                                            <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2 mb-4">
                                                {summary}
                                            </p>
                                        )}
                                    </Link>

                                    <div className="flex items-center justify-between text-sm">
                                        <div className="flex items-center gap-2">
                                            <div className="flex -space-x-2">
                                                {attendees.slice(0, 3).map((attendee, i) => (
                                                    <Avatar key={i} className="h-6 w-6 border-2 border-white dark:border-zinc-900">
                                                        <AvatarFallback className="text-xs">
                                                            {attendee[0]}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                ))}
                                            </div>
                                            {attendees.length > 3 && (
                                                <span className="text-xs text-zinc-500">
                                                    +{attendees.length - 3}
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-zinc-400 text-xs">
                                            {formatRelativeTime(new Date(meeting.startTime))}
                                        </span>
                                    </div>

                                    {actionItemCount > 0 && (
                                        <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                                            <div className="flex items-center gap-2 text-xs">
                                                <span className={hasOpenActions ? "text-amber-600" : "text-emerald-600"}>
                                                    {actionItemCount} action item{actionItemCount !== 1 ? "s" : ""}
                                                </span>
                                                {hasOpenActions && (
                                                    <Badge variant="warning" className="text-xs py-0">
                                                        Open
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        )
                    })}
                </div>
            )}

            {/* Meeting List - Table View */}
            {filteredMeetings.length > 0 && viewMode === "table" && (
                <Card>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                                    <th className="text-left p-4 font-medium text-sm">Meeting</th>
                                    <th className="text-left p-4 font-medium text-sm">Type</th>
                                    <th className="text-left p-4 font-medium text-sm">Attendees</th>
                                    <th className="text-left p-4 font-medium text-sm">Date</th>
                                    <th className="text-left p-4 font-medium text-sm">Actions</th>
                                    <th className="w-12"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredMeetings.map((meeting) => {
                                    const attendees = parseJSON<string[]>(meeting.attendees, [])
                                    const actionItemCount = meeting.actionItems?.length || 0
                                    const hasOpenActions = meeting.actionItems?.some(a => a.status !== "DONE") || false

                                    return (
                                        <tr
                                            key={meeting.id}
                                            className="border-b border-zinc-100 dark:border-zinc-800/50 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                                        >
                                            <td className="p-4">
                                                <Link
                                                    href={`/meetings/${meeting.id}`}
                                                    className="font-medium hover:text-violet-600 transition-colors"
                                                >
                                                    {meeting.title}
                                                </Link>
                                            </td>
                                            <td className="p-4">{getMeetingTypeBadge(meeting.meetingType)}</td>
                                            <td className="p-4">
                                                <div className="flex -space-x-2">
                                                    {attendees.slice(0, 3).map((attendee, i) => (
                                                        <Avatar key={i} className="h-6 w-6 border-2 border-white dark:border-zinc-900">
                                                            <AvatarFallback className="text-xs">
                                                                {attendee[0]}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                    ))}
                                                    {attendees.length > 3 && (
                                                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs ring-2 ring-white dark:ring-zinc-900">
                                                            +{attendees.length - 3}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="p-4 text-sm text-zinc-500 dark:text-zinc-400">
                                                {formatDate(new Date(meeting.startTime))}
                                            </td>
                                            <td className="p-4">
                                                {actionItemCount > 0 && (
                                                    <Badge variant={hasOpenActions ? "warning" : "secondary"}>
                                                        {actionItemCount} item{actionItemCount !== 1 ? "s" : ""}
                                                    </Badge>
                                                )}
                                            </td>
                                            <td className="p-4">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Meeting options">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => handleExport(meeting.id, "markdown")}>
                                                            <Download className="h-4 w-4 mr-2" />
                                                            Export Markdown
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleExport(meeting.id, "pdf")}>
                                                            <Download className="h-4 w-4 mr-2" />
                                                            Export PDF
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleShare(meeting.id)}>
                                                            {copiedLink === meeting.id ? (
                                                                <>
                                                                    <Check className="h-4 w-4 mr-2 text-emerald-500" />
                                                                    Copied!
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Share2 className="h-4 w-4 mr-2" />
                                                                    Share Link
                                                                </>
                                                            )}
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            className="text-red-600"
                                                            onClick={() => confirmDelete(meeting)}
                                                        >
                                                            <Trash2 className="h-4 w-4 mr-2" />
                                                            Delete
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* Empty State */}
            {filteredMeetings.length === 0 && (
                <div className="text-center py-12">
                    <Calendar className="h-12 w-12 mx-auto text-zinc-300 dark:text-zinc-600 mb-4" />
                    <h3 className="text-lg font-medium mb-2">No meetings found</h3>
                    <p className="text-zinc-500 dark:text-zinc-400 mb-4">
                        {searchQuery ? "Try a different search term" : "Create your first meeting to get started"}
                    </p>
                    <Button asChild>
                        <Link href="/meetings/new">
                            <Plus className="h-4 w-4" />
                            New Meeting
                        </Link>
                    </Button>
                </div>
            )}
        </div>
    )
}

export default function MeetingsPage() {
    return (
        <Suspense fallback={
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            </div>
        }>
            <MeetingsPageContent />
        </Suspense>
    )
}
