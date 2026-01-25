"use client"

import Link from "next/link"
import {
    FileText,
    Plus,
    MoreHorizontal,
    Copy,
    Trash2,
    Users,
    Briefcase,
    MessageSquare,
    UserCheck,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const templates = [
    {
        id: "1",
        name: "1:1 Meeting",
        description: "Template for manager-direct report meetings",
        icon: Users,
        color: "from-blue-500 to-cyan-500",
        fields: ["Topics to discuss", "Feedback", "Action items", "Career goals"],
    },
    {
        id: "2",
        name: "Team Standup",
        description: "Quick daily sync template",
        icon: MessageSquare,
        color: "from-emerald-500 to-teal-500",
        fields: ["What I did yesterday", "What I'm doing today", "Blockers"],
    },
    {
        id: "3",
        name: "Sprint Planning",
        description: "Sprint planning session template",
        icon: Briefcase,
        color: "from-violet-500 to-purple-500",
        fields: ["Sprint goals", "User stories", "Capacity", "Risks"],
    },
    {
        id: "4",
        name: "Interview",
        description: "Candidate interview notes template",
        icon: UserCheck,
        color: "from-amber-500 to-orange-500",
        fields: ["Technical skills", "Culture fit", "Strengths", "Concerns", "Recommendation"],
    },
]

export default function TemplatesPage() {
    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Templates</h1>
                    <p className="text-zinc-500 dark:text-zinc-400">
                        Pre-defined structures for different meeting types
                    </p>
                </div>
                <Button>
                    <Plus className="h-4 w-4" />
                    Create Template
                </Button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {templates.map((template) => {
                    const Icon = template.icon
                    return (
                        <Card key={template.id} className="hover:shadow-xl transition-all group">
                            <CardHeader>
                                <div className="flex items-start justify-between">
                                    <div className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${template.color} shadow-lg`}>
                                        <Icon className="h-6 w-6 text-white" />
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem>
                                                <Copy className="h-4 w-4 mr-2" />
                                                Duplicate
                                            </DropdownMenuItem>
                                            <DropdownMenuItem className="text-red-600">
                                                <Trash2 className="h-4 w-4 mr-2" />
                                                Delete
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                                <CardTitle className="mt-4">{template.name}</CardTitle>
                                <CardDescription>{template.description}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="flex flex-wrap gap-2">
                                    {template.fields.map((field) => (
                                        <Badge key={field} variant="secondary" className="text-xs">
                                            {field}
                                        </Badge>
                                    ))}
                                </div>
                                <Button variant="outline" className="w-full mt-4" asChild>
                                    <Link href={`/meetings/new?template=${template.id}`}>
                                        Use Template
                                    </Link>
                                </Button>
                            </CardContent>
                        </Card>
                    )
                })}

                {/* Create New Template Card */}
                <Card className="border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-violet-400 dark:hover:border-violet-600 transition-colors cursor-pointer flex items-center justify-center min-h-[280px]">
                    <div className="text-center p-6">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 mx-auto mb-4">
                            <Plus className="h-6 w-6 text-zinc-400" />
                        </div>
                        <h3 className="font-medium mb-1">Create Custom Template</h3>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400">
                            Build your own meeting template
                        </p>
                    </div>
                </Card>
            </div>
        </div>
    )
}
