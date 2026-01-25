"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
    LayoutDashboard,
    Calendar,
    CheckSquare,
    FileText,
    Settings,
    ChevronLeft,
    ChevronRight,
    Menu,
    X,
} from "lucide-react"

const navItems = [
    {
        title: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
    },
    {
        title: "Meetings",
        href: "/meetings",
        icon: Calendar,
    },
    {
        title: "Action Items",
        href: "/action-items",
        icon: CheckSquare,
    },
    {
        title: "Templates",
        href: "/templates",
        icon: FileText,
    },
    {
        title: "Settings",
        href: "/settings",
        icon: Settings,
    },
]

interface SidebarProps {
    collapsed?: boolean
    onCollapsedChange?: (collapsed: boolean) => void
}

export function Sidebar({ collapsed = false, onCollapsedChange }: SidebarProps) {
    const pathname = usePathname()
    const [isCollapsed, setIsCollapsed] = useState(collapsed)
    const [mobileOpen, setMobileOpen] = useState(false)
    const sidebarRef = useRef<HTMLElement>(null)
    const firstNavRef = useRef<HTMLAnchorElement>(null)

    const handleCollapse = () => {
        const newValue = !isCollapsed
        setIsCollapsed(newValue)
        onCollapsedChange?.(newValue)
    }

    // Close mobile menu on escape
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape" && mobileOpen) {
                setMobileOpen(false)
            }
        }
        document.addEventListener("keydown", handleEscape)
        return () => document.removeEventListener("keydown", handleEscape)
    }, [mobileOpen])

    // Focus trap for mobile menu
    useEffect(() => {
        if (mobileOpen && firstNavRef.current) {
            firstNavRef.current.focus()
        }
    }, [mobileOpen])

    // Close mobile menu on route change
    useEffect(() => {
        setMobileOpen(false)
    }, [pathname])

    const sidebarWidth = isCollapsed ? "w-20" : "w-64"

    return (
        <>
            {/* Skip to content link */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:bg-violet-600 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg"
            >
                Skip to content
            </a>

            {/* Mobile Menu Button */}
            <button
                type="button"
                className="fixed left-4 top-4 z-50 flex h-10 w-10 items-center justify-center rounded-lg bg-white shadow-md lg:hidden dark:bg-zinc-900"
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileOpen}
                aria-controls="mobile-sidebar"
            >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            {/* Mobile Overlay */}
            {mobileOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/50 lg:hidden"
                    onClick={() => setMobileOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* Sidebar */}
            <aside
                ref={sidebarRef}
                id="mobile-sidebar"
                role="navigation"
                aria-label="Main navigation"
                className={cn(
                    "fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-zinc-200 bg-white transition-all duration-300 dark:border-zinc-800 dark:bg-zinc-950",
                    sidebarWidth,
                    !mobileOpen && "-translate-x-full lg:translate-x-0"
                )}
            >
                {/* Logo */}
                <div className="flex h-16 shrink-0 items-center border-b border-zinc-200 px-4 dark:border-zinc-800">
                    {!isCollapsed ? (
                        <Link href="/dashboard" className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white font-bold text-base">
                                N
                            </div>
                            <span className="font-bold text-xl text-zinc-900 dark:text-white">
                                Notella
                            </span>
                        </Link>
                    ) : (
                        <Link href="/dashboard" className="mx-auto">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white font-bold text-base">
                                N
                            </div>
                        </Link>
                    )}
                </div>

                {/* Navigation */}
                <nav className="flex-1 overflow-y-auto p-4">
                    <ul className="space-y-1" role="list">
                        {navItems.map((item, index) => {
                            const isActive =
                                pathname === item.href ||
                                (item.href !== "/dashboard" && pathname.startsWith(item.href))
                            const Icon = item.icon

                            return (
                                <li key={item.href}>
                                    <Link
                                        ref={index === 0 ? firstNavRef : undefined}
                                        href={item.href}
                                        onClick={() => setMobileOpen(false)}
                                        className={cn(
                                            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                                            isActive
                                                ? "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
                                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white",
                                            isCollapsed && "justify-center px-2"
                                        )}
                                        aria-current={isActive ? "page" : undefined}
                                        title={isCollapsed ? item.title : undefined}
                                    >
                                        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                                        {!isCollapsed && <span>{item.title}</span>}
                                    </Link>
                                </li>
                            )
                        })}
                    </ul>
                </nav>

                {/* Collapse Button - Desktop only */}
                <button
                    type="button"
                    onClick={handleCollapse}
                    className="absolute -right-3 top-20 hidden h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white shadow-sm lg:flex dark:border-zinc-700 dark:bg-zinc-800"
                    aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                    {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" aria-hidden="true" />
                    ) : (
                        <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                    )}
                </button>

                {/* Pro Tip Footer */}
                {!isCollapsed && (
                    <div className="shrink-0 border-t border-zinc-200 p-4 dark:border-zinc-800">
                        <div className="rounded-lg bg-violet-50 p-3 dark:bg-violet-950/50">
                            <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                                Pro Tip
                            </p>
                            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                                Press ⌘K to quickly search
                            </p>
                        </div>
                    </div>
                )}
            </aside>
        </>
    )
}
