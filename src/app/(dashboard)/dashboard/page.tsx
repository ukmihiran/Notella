"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import {
    Calendar,
    CheckSquare,
    Clock,
    AlertTriangle,
    TrendingUp,
    ChevronRight,
    Plus,
    Loader2,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { formatRelativeTime, formatDate, parseJSON } from "@/lib/utils"

interface Meeting {
    id: string
    title: string
    meetingType: string
    startTime: string
    attendees: string
    artifacts?: Array<{ type: string; content: string }>
}

interface ActionItem {
    id: string
    text: string
    assignee: string | null
    dueDate: string | null
    status: string
    meetingId: string
    meeting?: { title: string }
}

interface Stats {
    totalMeetings: number
    thisWeek: number
    openActionItems: number
    overdueItems: number
    completedThisWeek: number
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

export default function DashboardPage() {
    const [meetings, setMeetings] = useState<Meeting[]>([])
    const [actionItems, setActionItems] = useState<ActionItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        async function fetchData() {
            try {
                setLoading(true)
                const [meetingsRes, actionItemsRes] = await Promise.all([
                    fetch("/api/meetings"),
                    fetch("/api/action-items"),
                ])

                if (meetingsRes.ok) {
                    const data = await meetingsRes.json()
                    setMeetings(data.meetings || [])
                }
                if (actionItemsRes.ok) {
                    const data = await actionItemsRes.json()
                    setActionItems(data.actionItems || [])
                }
            } catch (err) {
                console.error("Failed to fetch dashboard data:", err)
                setError("Failed to load dashboard data")
            } finally {
                setLoading(false)
            }
        }
        fetchData()
    }, [])

    // Mark action item as done
    const handleMarkDone = async (id: string) => {
        try {
            const res = await fetch(`/api/action-items/${id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "DONE" }),
            })
            if (res.ok) {
                setActionItems(items =>
                    items.map(item =>
                        item.id === id ? { ...item, status: "DONE" } : item
                    )
                )
            }
        } catch (err) {
            console.error("Failed to update action item:", err)
        }
    }

    // Calculate stats from real data
    const now = new Date()
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

    const stats: Stats = {
        totalMeetings: meetings.length,
        thisWeek: meetings.filter(m => new Date(m.startTime) >= oneWeekAgo).length,
        openActionItems: actionItems.filter(a => a.status !== "DONE").length,
        overdueItems: actionItems.filter(a =>
            a.status !== "DONE" && a.dueDate && new Date(a.dueDate) < now
        ).length,
        completedThisWeek: actionItems.filter(a =>
            a.status === "DONE"
        ).length,
    }

    // Recent meetings (past, sorted by date desc)
    const recentMeetings = meetings
        .filter(m => new Date(m.startTime) <= now)
        .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
        .slice(0, 5)

    // Upcoming meetings (future, sorted by date asc)
    const upcomingMeetings = meetings
        .filter(m => new Date(m.startTime) > now)
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
        .slice(0, 5)

    // Overdue action items
    const overdueItems = actionItems
        .filter(a => a.status !== "DONE" && a.dueDate && new Date(a.dueDate) < now)
        .slice(0, 5)

    const completionRate = actionItems.length > 0
        ? Math.round((actionItems.filter(a => a.status === "DONE").length / actionItems.length) * 100)
        : 0

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Welcome Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-zinc-900 to-zinc-600 bg-clip-text text-transparent dark:from-zinc-100 dark:to-zinc-400">
                        Welcome back! 👋
                    </h1>
                    <p className="text-zinc-500 dark:text-zinc-400 mt-1">
                        {meetings.length === 0
                            ? "Get started by creating your first meeting."
                            : "Here's what's happening with your meetings today."}
                    </p>
                </div>
                <Button asChild>
                    <Link href="/meetings/new">
                        <Plus className="h-4 w-4" />
                        New Meeting
                    </Link>
                </Button>
            </div>

            {/* Stats Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card className="hover:shadow-xl transition-shadow">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Meetings</CardTitle>
                        <Calendar className="h-4 w-4 text-violet-600" aria-hidden="true" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats.totalMeetings}</div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {stats.thisWeek > 0 ? `+${stats.thisWeek} this week` : "No meetings this week"}
                        </p>
                    </CardContent>
                </Card>

                <Card className="hover:shadow-xl transition-shadow">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Open Action Items</CardTitle>
                        <CheckSquare className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats.openActionItems}</div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {stats.completedThisWeek > 0 ? `${stats.completedThisWeek} completed` : "None completed yet"}
                        </p>
                    </CardContent>
                </Card>

                <Card className="hover:shadow-xl transition-shadow">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Overdue Items</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
                    </CardHeader>
                    <CardContent>
                        <div className={`text-2xl font-bold ${stats.overdueItems > 0 ? "text-red-600" : ""}`}>
                            {stats.overdueItems}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {stats.overdueItems > 0 ? "Needs attention" : "All on track"}
                        </p>
                    </CardContent>
                </Card>

                <Card className="hover:shadow-xl transition-shadow">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Completion Rate</CardTitle>
                        <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    </CardHeader>
                    <CardContent>
                        <div className={`text-2xl font-bold ${completionRate >= 70 ? "text-emerald-600" : ""}`}>
                            {completionRate}%
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Action items completed
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Main Content Grid */}
            <div className="grid gap-6 lg:grid-cols-3">
                {/* Upcoming Meetings */}
                <Card className="lg:col-span-1">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Clock className="h-5 w-5 text-violet-600" aria-hidden="true" />
                            Upcoming
                        </CardTitle>
                        <CardDescription>Your scheduled meetings</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {upcomingMeetings.length === 0 ? (
                            <div className="text-center py-8 text-zinc-500">
                                <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                <p className="text-sm">No upcoming meetings</p>
                            </div>
                        ) : (
                            upcomingMeetings.map((meeting) => (
                                <Link
                                    key={meeting.id}
                                    href={`/meetings/${meeting.id}`}
                                    className="flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors group"
                                >
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white text-sm font-medium shrink-0">
                                        {new Date(meeting.startTime).getDate()}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium text-sm truncate group-hover:text-violet-600 transition-colors">
                                            {meeting.title}
                                        </p>
                                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                            {formatRelativeTime(new Date(meeting.startTime))}
                                        </p>
                                    </div>
                                    {getMeetingTypeBadge(meeting.meetingType)}
                                </Link>
                            ))
                        )}
                        <Button variant="ghost" className="w-full" asChild>
                            <Link href="/meetings">
                                View All Meetings
                                <ChevronRight className="h-4 w-4" />
                            </Link>
                        </Button>
                    </CardContent>
                </Card>

                {/* Recent Meetings */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Calendar className="h-5 w-5 text-violet-600" aria-hidden="true" />
                            Recent Meetings
                        </CardTitle>
                        <CardDescription>Your latest meeting notes</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {recentMeetings.length === 0 ? (
                            <div className="text-center py-12 text-zinc-500">
                                <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
                                <p className="font-medium">No meetings yet</p>
                                <p className="text-sm mt-1">Create your first meeting to get started</p>
                                <Button asChild className="mt-4">
                                    <Link href="/meetings/new">
                                        <Plus className="h-4 w-4" />
                                        New Meeting
                                    </Link>
                                </Button>
                            </div>
                        ) : (
                            recentMeetings.map((meeting) => {
                                const attendees = parseJSON<string[]>(meeting.attendees, [])
                                const summary = extractSummary(meeting.artifacts)
                                return (
                                    <Link
                                        key={meeting.id}
                                        href={`/meetings/${meeting.id}`}
                                        className="block p-4 rounded-xl border border-zinc-100 hover:border-violet-200 hover:bg-violet-50/50 dark:border-zinc-800 dark:hover:border-violet-800 dark:hover:bg-violet-950/20 transition-all group"
                                    >
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <h3 className="font-medium truncate group-hover:text-violet-600 transition-colors">
                                                        {meeting.title}
                                                    </h3>
                                                    {getMeetingTypeBadge(meeting.meetingType)}
                                                </div>
                                                {summary && (
                                                    <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2">
                                                        {summary}
                                                    </p>
                                                )}
                                                <div className="flex items-center gap-3 mt-2">
                                                    <div className="flex -space-x-2">
                                                        {attendees.slice(0, 3).map((attendee, i) => (
                                                            <Avatar key={i} className="h-6 w-6 border-2 border-white dark:border-zinc-900">
                                                                <AvatarFallback className="text-xs">
                                                                    {attendee[0]}
                                                                </AvatarFallback>
                                                            </Avatar>
                                                        ))}
                                                        {attendees.length > 3 && (
                                                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-medium ring-2 ring-white dark:ring-zinc-900">
                                                                +{attendees.length - 3}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-zinc-400">
                                                        {formatRelativeTime(new Date(meeting.startTime))}
                                                    </span>
                                                </div>
                                            </div>
                                            <ChevronRight className="h-5 w-5 text-zinc-300 dark:text-zinc-600 group-hover:text-violet-500 transition-colors shrink-0" />
                                        </div>
                                    </Link>
                                )
                            })
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Overdue Action Items */}
            {overdueItems.length > 0 && (
                <Card className="border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
                            <AlertTriangle className="h-5 w-5" />
                            Overdue Action Items
                        </CardTitle>
                        <CardDescription className="text-red-600/80 dark:text-red-400/80">
                            These items need your attention
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {overdueItems.map((item) => (
                                <div
                                    key={item.id}
                                    className="flex items-center justify-between p-3 rounded-lg bg-white/80 dark:bg-zinc-900/50"
                                >
                                    <div className="flex-1">
                                        <p className="font-medium text-sm">{item.text}</p>
                                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                            {item.meeting?.title && `From: ${item.meeting.title} • `}
                                            Due: {item.dueDate ? formatDate(new Date(item.dueDate)) : "No date"}
                                        </p>
                                    </div>
                                    <Button size="sm" variant="outline" onClick={() => handleMarkDone(item.id)}>
                                        Mark Done
                                    </Button>
                                </div>
                            ))}
                        </div>
                        <Button variant="ghost" className="w-full mt-4" asChild>
                            <Link href="/action-items">
                                View All Action Items
                                <ChevronRight className="h-4 w-4" />
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
