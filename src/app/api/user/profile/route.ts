import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { requireUserId } from "@/lib/auth/guards"

export async function PATCH(request: NextRequest) {
    try {
        const authResult = await requireUserId()
        if (authResult.response) {
            return authResult.response
        }
        const userId = authResult.userId

        const body = await request.json()
        const { name } = body

        if (!name || typeof name !== "string") {
            return NextResponse.json(
                { error: "Name is required" },
                { status: 400 }
            )
        }

        const user = await prisma.user.update({
            where: { id: userId },
            data: { name: name.trim() },
            select: {
                id: true,
                name: true,
                email: true,
            },
        })

        return NextResponse.json(user)
    } catch (error) {
        console.error("Profile update error:", error)
        return NextResponse.json(
            { error: "Failed to update profile" },
            { status: 500 }
        )
    }
}
