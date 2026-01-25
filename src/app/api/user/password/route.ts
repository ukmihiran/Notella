import { NextRequest, NextResponse } from "next/server"
import bcrypt from "bcryptjs"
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
        const { currentPassword, newPassword } = body

        if (!currentPassword || !newPassword) {
            return NextResponse.json(
                { error: "Current and new password are required" },
                { status: 400 }
            )
        }

        // NIST SP 800-63B password requirements
        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,64}$/
        if (!passwordRegex.test(newPassword)) {
            return NextResponse.json(
                {
                    error: "Password must be 8-64 characters with at least one uppercase letter, one lowercase letter, and one number"
                },
                { status: 400 }
            )
        }

        // Get user with password
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { password: true },
        })

        if (!user || !user.password) {
            return NextResponse.json(
                { error: "Cannot change password for this account type" },
                { status: 400 }
            )
        }

        // Verify current password
        const isValid = await bcrypt.compare(currentPassword, user.password)
        if (!isValid) {
            return NextResponse.json(
                { error: "Current password is incorrect" },
                { status: 401 }
            )
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 12)

        // Update password
        await prisma.user.update({
            where: { id: userId },
            data: { password: hashedPassword },
        })

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error("Password update error:", error)
        return NextResponse.json(
            { error: "Failed to update password" },
            { status: 500 }
        )
    }
}
