import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ExternalLink } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { isDemoMode } from '@/lib/demo/data'
import { formatDateTime } from '@/lib/utils/format'
import {
  EVENT_AUDIENCES,
  LISTING_FORMATS,
  EVENT_FORMATS,
  ORG_EVENT_TYPES,
  SERVICE_AUDIENCES,
  labelFor,
} from '@/lib/onboarding/organization'
import { listingIsComplete, listingNeedsPayouts, type ListingRow } from '@/app/onboarding/organization/listing-draft'
import { ownerCeuLabel } from '@/lib/listings/ce-credit'
import { AddListing, ContinueListingButton, DeleteListingButton, ListingStatusButton } from './listings-client'
import { OrgAgreementCard } from '@/components/org/org-agreement-card'
import { isStripeConfigured } from '@/lib/stripe/connect'

export const metadata: Metadata = { title: 'Services & events — Ocora' }

export const dynamic = 'force-dynamic'

type Listing = ListingRow

const STATUS_LABEL: Record<string, string> = { draft: 'Draft', in_review: 'In review', published: 'Live' }

function price(l: Listing): string {
  if (l.kind === 'service' && l.contact_for_pricing) return 'Contact us for pricing'
  if (l.kind === 'event' && l.is_free) return 'Free'
  return l.price_cents == null ? '—' : `$${(l.price_cents / 100).toFixed(2).replace(/\.00$/, '')}`
}

/** Organization services and events (spec step 5 A/B, and later from the dashboard). */
export default async function FacilityListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const requested = (await searchParams).new
  const initial = requested === 'service' || requested === 'event' ? requested : null
  if (isDemoMode()) redirect('/dashboard')
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login?redirectTo=/facility/listings')

  const [{ data: rows }, { data: org }, { data: profile }] = await Promise.all([
    supabase.from('org_listings').select('*').eq('facility_id', user.id).order('created_at', { ascending: false }),
    supabase.from('facility_profiles').select('verification_status, org_agreement_accepted_at').eq('id', user.id).maybeSingle(),
    supabase.from('profiles').select('stripe_connect_onboarded').eq('id', user.id).single(),
  ])
  const listings = (rows ?? []) as Listing[]
  const approved = org?.verification_status === 'approved'
  const agreed = !!org?.org_agreement_accepted_at
  const payoutsReady = !isStripeConfigured() || profile?.stripe_connect_onboarded === true
  const needsPayoutsSetup = approved && !payoutsReady && listings.some((l) => l.status === 'draft' && listingNeedsPayouts(l))

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-[#1a1a17]">Services & events</h1>
          <Link
            href={`/orgs/${user.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2f3cf5] hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            {approved ? 'View your public page' : 'Preview your public page'}
          </Link>
        </div>
        <p className="text-sm text-[#5f5d57]">
          {!approved
            ? 'Save listings as drafts now. Nothing goes live until your organization is approved.'
            : 'Submit a draft for review when it’s ready. Our team reviews every listing before it goes live.'}
        </p>
      </div>

      {approved && !agreed && <OrgAgreementCard />}

      {needsPayoutsSetup && (
        <p className="rounded-xl border border-[#ecd3a3] bg-[#fbf0dc] p-4 text-sm text-[#8a5a00]">
          Set up payouts so customers can pay for your paid services and events.{' '}
          <Link href="/facility/payouts" className="font-semibold underline">Set up payouts</Link>
        </p>
      )}

      <AddListing initial={initial} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Your listings ({listings.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {listings.length === 0 ? (
            <p className="text-sm text-[#5f5d57]">Nothing yet. Add a service or an event above.</p>
          ) : (
            <ul className="divide-y divide-[#e3dfd6]">
              {listings.map((l) => (
                <li key={l.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1a1a17]">
                      {l.title}{' '}
                      <span className="text-xs font-normal text-[#5f5d57]">
                        {l.kind === 'service' ? 'Service' : labelFor(ORG_EVENT_TYPES, l.event_type)}
                      </span>
                    </p>
                    <p className="text-sm text-[#5f5d57]">
                      {[
                        labelFor(l.kind === 'service' ? LISTING_FORMATS : EVENT_FORMATS, l.format),
                        l.locations,
                        price(l),
                        l.kind === 'event' ? (l.starts_at ? formatDateTime(l.starts_at) : 'Date to be set') : null,
                        ownerCeuLabel(l),
                        l.audiences
                          .map((a) => labelFor(l.kind === 'service' ? SERVICE_AUDIENCES : EVENT_AUDIENCES, a))
                          .join(', '),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={l.status === 'published' ? 'default' : l.status === 'draft' && l.review_notes ? 'destructive' : 'secondary'}>
                      {l.status === 'draft' && l.review_notes
                        ? 'Changes requested'
                        : l.status === 'draft' && !listingIsComplete(l)
                          ? 'Unfinished'
                          : (STATUS_LABEL[l.status] ?? l.status)}
                    </Badge>
                    {l.status === 'draft' && <ContinueListingButton row={l} />}
                    {l.status === 'draft' && (
                      <ListingStatusButton
                        id={l.id}
                        action="submit"
                        disabledReason={
                          !listingIsComplete(l)
                            ? 'Finish the listing first'
                            : approved && !payoutsReady && listingNeedsPayouts(l)
                              ? 'Set up payouts first'
                            : !approved
                              ? 'Available once your organization is approved'
                              : !agreed
                                ? 'Accept the Organization Agreement first'
                                : null
                        }
                      />
                    )}
                    {l.status === 'in_review' && <ListingStatusButton id={l.id} action="withdraw" />}
                    {l.status === 'draft' && <DeleteListingButton id={l.id} />}
                  </div>
                  {l.status === 'draft' && l.review_notes && (
                    <p className="w-full rounded-md bg-[#fdecea] p-2 text-sm text-[#1a1a17]">
                      <span className="font-semibold">Changes requested:</span> {l.review_notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
