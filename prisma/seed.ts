import { prisma } from '@/lib/db/prisma'
import bcrypt from 'bcryptjs'

async function main() {
    console.log('🌱 Seeding database...')

    // Create demo user
    const hashedPassword = await bcrypt.hash('password123', 12)

    const user = await prisma.user.upsert({
        where: { email: 'demo@notella.app' },
        update: {},
        create: {
            email: 'demo@notella.app',
            name: 'Demo User',
            password: hashedPassword,
        },
    })

    console.log(`✅ Created user: ${user.email}`)

    // Create sample meetings
    const meetings = await Promise.all([
        prisma.meeting.create({
            data: {
                userId: user.id,
                title: 'Weekly Team Sync',
                meetingType: 'TEAM',
                startTime: new Date(Date.now() - 2 * 60 * 60 * 1000),
                attendees: JSON.stringify(['Alice Chen', 'Bob Smith', 'Charlie Wilson', 'Diana Brown']),
                tags: JSON.stringify(['sprint-planning', 'q1-review']),
            },
        }),
        prisma.meeting.create({
            data: {
                userId: user.id,
                title: '1:1 with Sarah',
                meetingType: 'ONE_ON_ONE',
                startTime: new Date(Date.now() - 24 * 60 * 60 * 1000),
                attendees: JSON.stringify(['Sarah Johnson']),
                tags: JSON.stringify(['career', '1on1']),
            },
        }),
        prisma.meeting.create({
            data: {
                userId: user.id,
                title: 'Customer Discovery Call - Acme Corp',
                meetingType: 'CUSTOMER',
                startTime: new Date(Date.now() - 48 * 60 * 60 * 1000),
                attendees: JSON.stringify(['John (Acme)', 'Jane (Acme)', 'Sales Team']),
                tags: JSON.stringify(['customer', 'discovery']),
            },
        }),
    ])

    console.log(`✅ Created ${meetings.length} meetings`)

    // Add sample artifacts (minutes) for first meeting
    await prisma.artifact.create({
        data: {
            meetingId: meetings[0].id,
            type: 'MINUTES',
            content: JSON.stringify({
                summary: 'Weekly sync focused on sprint progress and API integration challenges.',
                keyPoints: [
                    'Authentication module completed and ready for review',
                    'API integration at 80% completion',
                    'External service rate limits causing delays',
                ],
                decisions: [
                    { text: 'Implement Redis caching for API calls', owner: 'Charlie Wilson' },
                    { text: 'Bob to help with testing after PR reviews', owner: 'Bob Smith' },
                ],
                actionItems: [
                    { text: 'Implement Redis caching layer', assignee: 'Charlie Wilson', dueDate: '2024-01-20', priority: 'high', confidence: 0.95 },
                    { text: 'Complete PR reviews for auth module', assignee: 'Bob Smith', dueDate: '2024-01-18', priority: 'high', confidence: 0.9 },
                ],
                risks: ['Rate limiting may require additional infrastructure costs'],
                questions: ['Do we need to budget for Redis hosting?'],
            }),
            version: 1,
        },
    })

    // Add action items
    await prisma.actionItem.createMany({
        data: [
            {
                meetingId: meetings[0].id,
                text: 'Implement Redis caching layer',
                assignee: 'Charlie Wilson',
                dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
                status: 'OPEN',
                priority: 'HIGH',
                confidence: 0.95,
            },
            {
                meetingId: meetings[0].id,
                text: 'Complete PR reviews for auth module',
                assignee: 'Bob Smith',
                dueDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
                status: 'IN_PROGRESS',
                priority: 'HIGH',
                confidence: 0.9,
            },
            {
                meetingId: meetings[1].id,
                text: 'Prepare career development plan',
                assignee: 'Sarah Johnson',
                dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                status: 'OPEN',
                priority: 'MEDIUM',
                confidence: 1.0,
            },
        ],
    })

    console.log('✅ Created sample action items')
    console.log('🎉 Seeding complete!')
}

main()
    .catch((e) => {
        console.error('❌ Seeding failed:', e)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
