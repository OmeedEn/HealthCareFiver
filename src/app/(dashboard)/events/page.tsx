import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { isDemoMode } from '@/lib/demo/data'
import { getPublicOrgListings } from '@/lib/orgs/public'
import { eventFilter } from '@/lib/orgs/event-filter'
import { OrgListingsPanel } from '@/app/find-care/org-listings-panel'
import { DemoEvents } from './demo-events'

export const metadata: Metadata = { title: 'Events & training — Ocora' }

/**
 * Upcoming events and trainings from verified organizations (published
 * org_listings). Signed in (the proxy enforces it): Register opens the
 * request flow through Ocora. Demo mode keeps the fictional sample events.
 */
export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  if (isDemoMode()) return <DemoEvents />
  await connection()
  const { type } = await searchParams
  const filter = eventFilter(typeof type === 'string' ? type : undefined)
  const all = await getPublicOrgListings('event')
  const events = filter ? all.filter(filter.test) : all

  return (
    <div className="space-y-2">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#1a1a17]">Events &amp; training</h1>
        <p className="mt-1 text-[#5f5d57]">
          Webinars, workshops, courses, and certification prep from verified organizations. Continuing-education
          credit is shown only where Ocora has reviewed the accreditation.
        </p>
        {filter && (
          <p className="mt-2 text-sm text-[#5f5d57]">
            Showing: <span className="font-semibold text-[#1a1a17]">{filter.label}</span> ·{' '}
            <Link href="/events" className="font-semibold text-[#2f3cf5] hover:underline">
              Show all events
            </Link>
          </p>
        )}
      </div>
      {/* Inside the app the viewer is signed in (the proxy enforces MFA here). */}
      <OrgListingsPanel listings={events} signedIn onlyKind="event" />
    </div>
  )
}
