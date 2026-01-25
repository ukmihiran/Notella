"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import {
    LayoutGrid,
    List,
    Filter,
    Calendar,
    User,
    ChevronRight,
    MoreHorizontal,
    Check,
    Clock,
    AlertTriangle,
    Loader2,
    CheckSquare,
    Pencil,
    Trash2,
    Play,
    Circle,
} from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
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
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { formatDate } from "@/lib/utils"

interface ActionItem {
    id: string
    text: string
    assignee: string | null
    dueDate: string | null
    status: string
    priority: string
    meetingId: string
    meeting?: { id: string; title: string }
}

function getPriorityBadge(priority: string) {
    const variants: Record<string, { variant: "default" | "warning" | "destructive" | "secondary"; label: string }> = {
        HIGH: { variant: "destructive", label: "High" },
        MEDIUM: { variant: "warning", label: "Medium" },
        LOW: { variant: "secondary", label: "Low" },
    }
    const config = variants[priority] || variants.MEDIUM
    return <Badge variant={config.variant}>{config.label}</Badge>
}

function getStatusColor(status: string) {
    switch (status) {
        case "OPEN":
            return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
        case "IN_PROGRESS":
            return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
        case "DONE":
            return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
        default:
            return "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
    }
}

export default function ActionItemsPage() {
    const [actionItems, setActionItems] = useState<ActionItem[]>([])
    const [loading, setLoading] = useState(true)
    const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban")
    const [statusFilter, setStatusFilter] = useState("all")
    const [assigneeFilter, setAssigneeFilter] = useState("all")

    // Edit dialog state
    const [editDialogOpen, setEditDialogOpen] = useState(false)
    const [editingItem, setEditingItem] = useState<ActionItem | null>(null)
    const [editText, setEditText] = useState("")
    const [editAssignee, setEditAssignee] = useState("")
    const [editPriority, setEditPriority] = useState("")
    const [editStatus, setEditStatus] = useState("")
    const [saving, setSaving] = useState(false)

    // Delete dialog state
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [deletingItem, setDeletingItem] = useState<ActionItem | null>(null)
    const [deleting, setDeleting] = useState(false)

    useEffect(() => {
        fetchActionItems()
    }, [])

    async function fetchActionItems() {
        try {
            setLoading(true)
            const res = await fetch("/api/action-items")
            if (res.ok) {
                const data = await res.json()
                setActionItems(data.actionItems || [])
            }
        } catch (err) {
            console.error("Failed to fetch action items:", err)
        } finally {
            setLoading(false)
        }
    }

    // Update status (Open, In Progress, Done)
    const handleUpdateStatus = async (id: string, newStatus: string) => {
        try {
            const res = await fetch(`/api/action-items/${id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus }),
            })
            if (res.ok) {
                setActionItems(items =>
                    items.map(item =>
                        item.id === id ? { ...item, status: newStatus } : item
                    )
                )
            }
        } catch (err) {
            console.error("Failed to update action item:", err)
        }
    }

    // Open edit dialog
    const handleOpenEdit = (item: ActionItem) => {
        setEditingItem(item)
        setEditText(item.text)
        setEditAssignee(item.assignee || "")
        setEditPriority(item.priority)
        setEditStatus(item.status)
        setEditDialogOpen(true)
    }

    // Save edited item
    const handleSaveEdit = async () => {
        if (!editingItem) return

        setSaving(true)
        try {
            const res = await fetch(`/api/action-items/${editingItem.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text: editText,
                    assignee: editAssignee || null,
                    priority: editPriority,
                    status: editStatus,
                }),
            })
            if (res.ok) {
                const updated = await res.json()
                setActionItems(items =>
                    items.map(item =>
                        item.id === editingItem.id ? { ...item, ...updated } : item
                    )
                )
                setEditDialogOpen(false)
            }
        } catch (err) {
            console.error("Failed to save action item:", err)
        } finally {
            setSaving(false)
        }
    }

    // Open delete confirmation
    const handleOpenDelete = (item: ActionItem) => {
        setDeletingItem(item)
        setDeleteDialogOpen(true)
    }

    // Delete item
    const handleDelete = async () => {
        if (!deletingItem) return

        setDeleting(true)
        try {
            const res = await fetch(`/api/action-items/${deletingItem.id}`, {
                method: "DELETE",
            })
            if (res.ok) {
                setActionItems(items => items.filter(item => item.id !== deletingItem.id))
                setDeleteDialogOpen(false)
            }
        } catch (err) {
            console.error("Failed to delete action item:", err)
        } finally {
            setDeleting(false)
        }
    }

    const filteredItems = actionItems.filter((item) => {
        const matchesStatus = statusFilter === "all" || item.status === statusFilter
        const matchesAssignee = assigneeFilter === "all" || item.assignee === assigneeFilter
        return matchesStatus && matchesAssignee
    })

    const openItems = filteredItems.filter(i => i.status === "OPEN")
    const inProgressItems = filteredItems.filter(i => i.status === "IN_PROGRESS")
    const doneItems = filteredItems.filter(i => i.status === "DONE")

    const uniqueAssignees = Array.from(new Set(actionItems.map(i => i.assignee).filter(Boolean))) as string[]

    const isOverdue = (dueDate: string | null) => dueDate && new Date(dueDate) < new Date()

    const ActionItemCard = ({ item }: { item: ActionItem }) => (
        <div className="p-4 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm hover:shadow-md transition-all group">
            <div className="flex items-start justify-between gap-2 mb-3">
                {getPriorityBadge(item.priority)}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Action item options">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {/* Status changes */}
                        {item.status !== "OPEN" && (
                            <DropdownMenuItem onClick={() => handleUpdateStatus(item.id, "OPEN")}>
                                <Circle className="h-4 w-4 mr-2 text-blue-500" />
                                Mark as Open
                            </DropdownMenuItem>
                        )}
                        {item.status !== "IN_PROGRESS" && (
                            <DropdownMenuItem onClick={() => handleUpdateStatus(item.id, "IN_PROGRESS")}>
                                <Play className="h-4 w-4 mr-2 text-amber-500" />
                                Mark as In Progress
                            </DropdownMenuItem>
                        )}
                        {item.status !== "DONE" && (
                            <DropdownMenuItem onClick={() => handleUpdateStatus(item.id, "DONE")}>
                                <Check className="h-4 w-4 mr-2 text-emerald-500" />
                                Mark as Done
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => handleOpenEdit(item)}>
                            <Pencil className="h-4 w-4 mr-2" />
                            Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600" onClick={() => handleOpenDelete(item)}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <p className="font-medium text-sm mb-3 line-clamp-2">{item.text}</p>

            <div className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
                {item.assignee && (
                    <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.assignee}</span>
                    </div>
                )}
                {item.dueDate && (
                    <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className={isOverdue(item.dueDate) && item.status !== "DONE" ? "text-red-500 font-medium" : ""}>
                            {formatDate(new Date(item.dueDate))}
                            {isOverdue(item.dueDate) && item.status !== "DONE" && " (Overdue)"}
                        </span>
                    </div>
                )}
            </div>

            {item.meeting && (
                <Link
                    href={`/meetings/${item.meeting.id}`}
                    className="flex items-center gap-1 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-violet-600 hover:text-violet-700 dark:text-violet-400"
                >
                    <span className="truncate">{item.meeting.title}</span>
                    <ChevronRight className="h-3 w-3" />
                </Link>
            )}
        </div>
    )

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Action Items</h1>
                    <p className="text-zinc-500 dark:text-zinc-400">
                        {filteredItems.length} item{filteredItems.length !== 1 ? "s" : ""} • {openItems.length} open
                    </p>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-4">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-[150px]" aria-label="Filter by status">
                        <Filter className="h-4 w-4 mr-2" aria-hidden="true" />
                        <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="OPEN">Open</SelectItem>
                        <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                        <SelectItem value="DONE">Done</SelectItem>
                    </SelectContent>
                </Select>

                <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
                    <SelectTrigger className="w-[180px]" aria-label="Filter by assignee">
                        <User className="h-4 w-4 mr-2" aria-hidden="true" />
                        <SelectValue placeholder="All Assignees" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Assignees</SelectItem>
                        {uniqueAssignees.map((assignee) => (
                            <SelectItem key={assignee} value={assignee}>
                                {assignee}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <div className="flex items-center gap-1 border rounded-lg p-1 bg-zinc-100/80 dark:bg-zinc-800/80 ml-auto">
                    <Button
                        variant={viewMode === "kanban" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setViewMode("kanban")}
                        aria-label="Kanban view"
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

            {/* Empty State */}
            {actionItems.length === 0 && (
                <div className="text-center py-12">
                    <CheckSquare className="h-12 w-12 mx-auto text-zinc-300 dark:text-zinc-600 mb-4" />
                    <h3 className="text-lg font-medium mb-2">No action items yet</h3>
                    <p className="text-zinc-500 dark:text-zinc-400 mb-4">
                        Action items will appear here when you generate meeting summaries
                    </p>
                </div>
            )}

            {/* Kanban View */}
            {actionItems.length > 0 && viewMode === "kanban" && (
                <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
                    <div className="flex gap-4 lg:grid lg:grid-cols-3 lg:gap-6 min-w-min lg:min-w-0 snap-x snap-mandatory lg:snap-none">
                        {/* Open Column */}
                        <div className="min-w-[280px] sm:min-w-[300px] lg:min-w-0 space-y-4 snap-start">
                            <div className="flex items-center gap-2">
                                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/50">
                                    <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                                </div>
                                <h2 className="font-semibold">Open</h2>
                                <Badge variant="secondary">{openItems.length}</Badge>
                            </div>
                            <div className="space-y-3">
                                {openItems.map((item) => (
                                    <ActionItemCard key={item.id} item={item} />
                                ))}
                                {openItems.length === 0 && (
                                    <div className="p-8 text-center text-zinc-400 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                                        No open items
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* In Progress Column */}
                        <div className="min-w-[280px] sm:min-w-[300px] lg:min-w-0 space-y-4 snap-start">
                            <div className="flex items-center gap-2">
                                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/50">
                                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                                </div>
                                <h2 className="font-semibold">In Progress</h2>
                                <Badge variant="secondary">{inProgressItems.length}</Badge>
                            </div>
                            <div className="space-y-3">
                                {inProgressItems.map((item) => (
                                    <ActionItemCard key={item.id} item={item} />
                                ))}
                                {inProgressItems.length === 0 && (
                                    <div className="p-8 text-center text-zinc-400 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                                        No items in progress
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Done Column */}
                        <div className="min-w-[280px] sm:min-w-[300px] lg:min-w-0 space-y-4 snap-start">
                            <div className="flex items-center gap-2">
                                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/50">
                                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                </div>
                                <h2 className="font-semibold">Done</h2>
                                <Badge variant="secondary">{doneItems.length}</Badge>
                            </div>
                            <div className="space-y-3">
                                {doneItems.map((item) => (
                                    <ActionItemCard key={item.id} item={item} />
                                ))}
                                {doneItems.length === 0 && (
                                    <div className="p-8 text-center text-zinc-400 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                                        No completed items
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Table View */}
            {actionItems.length > 0 && viewMode === "table" && (
                <Card>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                                    <th className="text-left p-4 font-medium text-sm">Task</th>
                                    <th className="text-left p-4 font-medium text-sm">Assignee</th>
                                    <th className="text-left p-4 font-medium text-sm">Due Date</th>
                                    <th className="text-left p-4 font-medium text-sm">Priority</th>
                                    <th className="text-left p-4 font-medium text-sm">Status</th>
                                    <th className="text-left p-4 font-medium text-sm">Meeting</th>
                                    <th className="text-left p-4 font-medium text-sm">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredItems.map((item) => (
                                    <tr
                                        key={item.id}
                                        className="border-b border-zinc-100 dark:border-zinc-800/50 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                                    >
                                        <td className="p-4">
                                            <span className={item.status === "DONE" ? "line-through text-zinc-400" : ""}>
                                                {item.text}
                                            </span>
                                        </td>
                                        <td className="p-4">
                                            {item.assignee && (
                                                <div className="flex items-center gap-2">
                                                    <Avatar className="h-6 w-6">
                                                        <AvatarFallback className="text-xs">
                                                            {item.assignee[0]}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <span className="text-sm">{item.assignee}</span>
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-4 text-sm">
                                            {item.dueDate && (
                                                <span className={isOverdue(item.dueDate) && item.status !== "DONE" ? "text-red-500 font-medium" : "text-zinc-500 dark:text-zinc-400"}>
                                                    {formatDate(new Date(item.dueDate))}
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-4">{getPriorityBadge(item.priority)}</td>
                                        <td className="p-4">
                                            <Select value={item.status} onValueChange={(value) => handleUpdateStatus(item.id, value)}>
                                                <SelectTrigger className="w-[130px] h-8">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="OPEN">Open</SelectItem>
                                                    <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                                                    <SelectItem value="DONE">Done</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </td>
                                        <td className="p-4">
                                            {item.meeting && (
                                                <Link
                                                    href={`/meetings/${item.meeting.id}`}
                                                    className="text-sm text-violet-600 hover:underline"
                                                >
                                                    {item.meeting.title}
                                                </Link>
                                            )}
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-1">
                                                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenEdit(item)}>
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600" onClick={() => handleOpenDelete(item)}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* Edit Dialog */}
            <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Action Item</DialogTitle>
                        <DialogDescription>
                            Make changes to this action item.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div>
                            <label className="text-sm font-medium mb-2 block">Task</label>
                            <Input
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                placeholder="Action item description"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium mb-2 block">Assignee</label>
                            <Input
                                value={editAssignee}
                                onChange={(e) => setEditAssignee(e.target.value)}
                                placeholder="Person responsible"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-sm font-medium mb-2 block">Priority</label>
                                <Select value={editPriority} onValueChange={setEditPriority}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="HIGH">High</SelectItem>
                                        <SelectItem value="MEDIUM">Medium</SelectItem>
                                        <SelectItem value="LOW">Low</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <label className="text-sm font-medium mb-2 block">Status</label>
                                <Select value={editStatus} onValueChange={setEditStatus}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="OPEN">Open</SelectItem>
                                        <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                                        <SelectItem value="DONE">Done</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                            Cancel
                        </Button>
                        <Button onClick={handleSaveEdit} disabled={saving}>
                            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Save Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Action Item</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this action item? This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    {deletingItem && (
                        <div className="py-4">
                            <p className="text-sm text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 p-3 rounded-lg">
                                "{deletingItem.text}"
                            </p>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                            {deleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
