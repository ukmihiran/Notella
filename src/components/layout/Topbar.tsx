"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Search, Plus, Bell, Moon, Sun, LogOut, User, Settings, CheckCircle, Clock, AlertCircle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useTheme } from "next-themes"
import { Badge } from "@/components/ui/badge"

interface ActionItemNotification {
    id: string
    text: string
    priority: string
    dueDate: string | null
    meetingId: string
}

function NotificationsDropdown() {
    const router = useRouter()
    const [notifications, setNotifications] = useState<ActionItemNotification[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchNotifications = async () => {
            try {
                const res = await fetch('/api/action-items?status=PENDING&limit=5')
                if (res.ok) {
                    const data = await res.json()
                    setNotifications(data.actionItems || [])
                }
            } catch (error) {
                console.error('Failed to fetch notifications:', error)
            } finally {
                setLoading(false)
            }
        }

        fetchNotifications()

        // Refresh every 60 seconds
        const interval = setInterval(fetchNotifications, 60000)
        return () => clearInterval(interval)
    }, [])

    const count = notifications.length

    const getPriorityColor = (priority: string) => {
        switch (priority) {
            case 'HIGH': return 'text-red-500'
            case 'MEDIUM': return 'text-amber-500'
            default: return 'text-zinc-500'
        }
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent transition-colors"
                >
                    <Bell className="h-5 w-5" />
                    {count > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white animate-pulse">
                            {count > 9 ? '9+' : count}
                        </span>
                    )}
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel className="font-normal">
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">Notifications</span>
                        {count > 0 && (
                            <Badge variant="secondary" className="text-xs">
                                {count} pending
                            </Badge>
                        )}
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                {loading ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                        Loading...
                    </div>
                ) : count === 0 ? (
                    <div className="p-6 text-center">
                        <CheckCircle className="h-8 w-8 mx-auto mb-2 text-green-500" />
                        <p className="text-sm font-medium">All caught up!</p>
                        <p className="text-xs text-muted-foreground">No pending action items</p>
                    </div>
                ) : (
                    <>
                        {notifications.map((item) => (
                            <DropdownMenuItem
                                key={item.id}
                                className="flex flex-col items-start gap-1 p-3 cursor-pointer"
                                onClick={() => router.push(`/meetings/${item.meetingId}`)}
                            >
                                <div className="flex items-start gap-2 w-full">
                                    <AlertCircle className={`h-4 w-4 mt-0.5 shrink-0 ${getPriorityColor(item.priority)}`} />
                                    <span className="text-sm line-clamp-2 flex-1">{item.text}</span>
                                </div>
                                {item.dueDate && (
                                    <div className="flex items-center gap-1 text-xs text-muted-foreground ml-6">
                                        <Clock className="h-3 w-3" />
                                        Due: {new Date(item.dueDate).toLocaleDateString()}
                                    </div>
                                )}
                            </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className="justify-center text-violet-600 dark:text-violet-400"
                            onClick={() => router.push('/action-items')}
                        >
                            View all action items
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

interface TopbarProps {
    user?: {
        name?: string | null
        email?: string | null
        image?: string | null
    }
    onSignOut?: () => void
}

export function Topbar({ user, onSignOut }: TopbarProps) {
    const router = useRouter()
    const [searchQuery, setSearchQuery] = useState("")
    const { theme, setTheme, resolvedTheme } = useTheme()
    const [mounted, setMounted] = useState(false)

    // Wait for mount to avoid hydration mismatch
    useEffect(() => {
        setMounted(true)
    }, [])

    // Simple toggle: dark ↔ light
    const toggleTheme = () => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark")
    }

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault()
        if (searchQuery.trim()) {
            router.push(`/meetings?search=${encodeURIComponent(searchQuery)}`)
        }
    }

    const getInitials = (name?: string | null, email?: string | null) => {
        if (name) {
            return name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .slice(0, 2)
        }
        if (email) {
            return email[0].toUpperCase()
        }
        return "U"
    }

    return (
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-background px-4 lg:px-6">
            {/* Search - hidden on mobile where hamburger is */}
            <form onSubmit={handleSearch} className="hidden flex-1 max-w-md sm:block">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="search"
                        placeholder="Search meetings..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="h-10 pl-10"
                    />
                </div>
            </form>

            {/* Spacer for mobile */}
            <div className="flex-1 sm:hidden" />

            {/* Actions */}
            <div className="flex items-center gap-2">
                {/* New Meeting Button */}
                <Button
                    onClick={() => router.push("/meetings/new")}
                    size="sm"
                    className="hidden gap-2 bg-violet-600 hover:bg-violet-700 sm:flex"
                >
                    <Plus className="h-4 w-4" />
                    New Meeting
                </Button>
                <Button
                    onClick={() => router.push("/meetings/new")}
                    size="icon"
                    className="h-9 w-9 bg-violet-600 hover:bg-violet-700 sm:hidden"
                >
                    <Plus className="h-4 w-4" />
                </Button>

                {/* Notifications */}
                <NotificationsDropdown />

                {/* Theme Toggle */}
                <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent transition-colors"
                    aria-label="Toggle theme"
                >
                    {mounted ? (
                        resolvedTheme === "dark" ? (
                            <Sun className="h-5 w-5 text-amber-500" />
                        ) : (
                            <Moon className="h-5 w-5" />
                        )
                    ) : (
                        <div className="h-5 w-5" /> // Placeholder to prevent layout shift
                    )}
                </button>

                {/* User Menu */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="flex h-9 w-9 items-center justify-center rounded-full"
                        >
                            <Avatar className="h-9 w-9 border-2 border-violet-200 dark:border-violet-800">
                                <AvatarImage src={user?.image || undefined} alt={user?.name || "User"} />
                                <AvatarFallback className="bg-gradient-to-br from-violet-500 to-indigo-600 text-white text-sm font-medium">
                                    {getInitials(user?.name, user?.email)}
                                </AvatarFallback>
                            </Avatar>
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuLabel>
                            <div className="flex flex-col space-y-1">
                                <p className="text-sm font-medium">{user?.name || "User"}</p>
                                <p className="text-xs text-muted-foreground">
                                    {user?.email}
                                </p>
                            </div>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => router.push("/settings")}>
                            <User className="mr-2 h-4 w-4" />
                            Profile
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push("/settings")}>
                            <Settings className="mr-2 h-4 w-4" />
                            Settings
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onClick={onSignOut}
                            className="text-red-600 focus:text-red-600 dark:text-red-400"
                        >
                            <LogOut className="mr-2 h-4 w-4" />
                            Sign out
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </header>
    )
}
