"use client"

import { useState } from "react"
import { useSession, signOut } from "next-auth/react"
import { Sidebar } from "@/components/layout/Sidebar"
import { Topbar } from "@/components/layout/Topbar"

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const { data: session } = useSession()

    const user = session?.user ? {
        name: session.user.name || "User",
        email: session.user.email || "",
        image: session.user.image || null,
    } : {
        name: "User",
        email: "",
        image: null,
    }

    const handleSignOut = () => {
        signOut({ callbackUrl: "/login" })
    }

    return (
        <div className="min-h-screen bg-background">
            <Sidebar collapsed={sidebarCollapsed} onCollapsedChange={setSidebarCollapsed} />

            {/* Main content wrapper with left margin for sidebar */}
            <div
                style={{
                    marginLeft: sidebarCollapsed ? '80px' : '256px',
                    transition: 'margin-left 0.3s ease'
                }}
                className="hidden lg:block"
            >
                <div className="min-h-screen flex flex-col">
                    <Topbar user={user} onSignOut={handleSignOut} />
                    <main id="main-content" className="flex-1 p-6">
                        {children}
                    </main>
                </div>
            </div>

            {/* Mobile layout - no sidebar offset */}
            <div className="lg:hidden min-h-screen flex flex-col">
                <Topbar user={user} onSignOut={handleSignOut} />
                <main id="main-content-mobile" className="flex-1 p-4 pt-4">
                    {children}
                </main>
            </div>
        </div>
    )
}
