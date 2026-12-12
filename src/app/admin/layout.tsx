import type { Metadata } from 'next'
import Link from 'next/link'
import { isDemoMode } from '@/lib/demo/data'
import { requireAdmin } from '@/lib/admin/guard'
import { getQueueCounts, inboxTotal, reviewTotal } from '@/lib/admin/queue-counts'
import { AdminSignOutButton } from './sign-out-button'
import { AdminNav } from './admin-nav'

export const metadata: Metadata = { title: 'Admin — Ocora' }

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  let adminEmail = 'admin (demo)'
  const badges: Record<string, number> = {}
  if (!isDemoMode()) {
    const { admin } = await requireAdmin()
    adminEmail = admin.email ?? admin.id
    const counts = await getQueueCounts()
    badges['/admin/review'] = reviewTotal(counts)
    badges['/admin/inbox'] = inboxTotal(counts)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="border-b bg-white">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-2 md:px-6">
          <Link href="/admin" className="text-lg font-semibold text-[#1a1a17]">
            Ocora Admin
          </Link>
          <AdminNav badges={badges} />
          <div className="ml-auto flex items-center gap-3 text-xs text-[#5f5d57]">
            <span>{adminEmail}</span>
            <Link href="/dashboard" className="hover:text-[#2f3cf5]">
              Back to app
            </Link>
            <AdminSignOutButton />
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-7xl p-4 md:p-6">{children}</main>
    </div>
  )
}
