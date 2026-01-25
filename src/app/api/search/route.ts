import { NextRequest, NextResponse } from "next/server"
import { searchMeetings } from "@/lib/search/search"
import { MeetingType } from "@/types"
import { requireUserId } from "@/lib/auth/guards"

export async function GET(request: NextRequest) {
    try {
        // Require authentication
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const { searchParams } = new URL(request.url)

        const query = searchParams.get("q") || undefined
        const meetingType = searchParams.get("type") as MeetingType | undefined
        const attendee = searchParams.get("attendee") || undefined
        const startDate = searchParams.get("startDate")
        const endDate = searchParams.get("endDate")
        const hasOpenActions = searchParams.get("hasOpenActions") === "true"
        const page = parseInt(searchParams.get("page") || "1")
        const limit = parseInt(searchParams.get("limit") || "20")

        const results = await searchMeetings({
            query,
            meetingType,
            attendee,
            startDate: startDate ? new Date(startDate) : undefined,
            endDate: endDate ? new Date(endDate) : undefined,
            hasOpenActions: hasOpenActions || undefined,
            userId, // Use authenticated user ID
            page,
            limit,
        })

        return NextResponse.json(results)
    } catch (error) {
        console.error("Error searching meetings:", error)
        return NextResponse.json(
            { error: "Failed to search meetings" },
            { status: 500 }
        )
    }
}
