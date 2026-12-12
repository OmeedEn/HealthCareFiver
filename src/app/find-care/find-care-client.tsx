'use client'

import { Suspense, useState, useMemo } from 'react'
import type { PublicOrgListingWithOrg } from '@/lib/orgs/public'
import { OrgListingsPanel } from './org-listings-panel'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Search,
  Star,
  SlidersHorizontal,
  MapPin,
  ChevronDown,
  UserPlus,
  ShieldCheck,
  Tag,
} from 'lucide-react'
import type { PublicProvider } from '@/lib/find-care/types'
import { SiteHeader } from '@/components/marketing/site-header'
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { INSURED_BADGE_LABEL, INSURED_BADGE_TITLE } from '@/lib/eligibility/rules'

/* ────────────────────── Constants ────────────────────── */

const NURSING_TYPES = ['rn', 'lpn', 'cna', 'np']
const REHAB_TYPES = ['pt', 'ot', 'slp', 'rt']

function textMatches(p: PublicProvider, terms: string[]): boolean {
  const haystack = [p.specialty, p.headline, ...p.specialties]
    .join(' ')
    .toLowerCase()
  return terms.some((t) => haystack.includes(t))
}

/**
 * Category pills map onto contractor_profiles.professional_category (the
 * broad tier chosen at signup) and contractor_type (the license enum).
 */
const CATEGORY_FILTERS: { label: string; match: (p: PublicProvider) => boolean }[] = [
  { label: 'All', match: () => true },
  {
    label: 'Clinical',
    match: (p) => p.professional_category === 'clinical',
  },
  {
    label: 'Nursing',
    match: (p) => NURSING_TYPES.includes(p.contractor_type),
  },
  {
    label: 'Mental Health',
    match: (p) =>
      p.contractor_type === 'sw' ||
      textMatches(p, ['mental', 'counsel', 'anxiety', 'depression']),
  },
  {
    label: 'Physical & Rehab Therapy',
    match: (p) => REHAB_TYPES.includes(p.contractor_type),
  },
  {
    label: 'Nutrition & Wellness',
    match: (p) => textMatches(p, ['nutrition', 'dietitian', 'wellness', 'coach']),
  },
  {
    label: 'Allied & Certified',
    match: (p) => p.professional_category === 'allied',
  },
  {
    label: 'Consultants',
    match: (p) => p.professional_category === 'consultant',
  },
  {
    label: 'Educators',
    match: (p) => p.professional_category === 'educator',
  },
]

const SORT_OPTIONS = [
  { value: 'highest_rated', label: 'Highest Rated' },
  { value: 'most_reviewed', label: 'Most Reviewed' },
] as const

const AVATAR_PALETTE = [
  'bg-rose-100 text-rose-700',
  'bg-blue-100 text-blue-700',
  'bg-amber-100 text-amber-700',
  'bg-purple-100 text-purple-700',
  'bg-teal-100 text-teal-700',
  'bg-emerald-100 text-emerald-700',
  'bg-indigo-100 text-indigo-700',
  'bg-pink-100 text-pink-700',
]

function avatarColor(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length]
}

// Prices are never shown on browse cards — only on the full profile page.

/* ────────────────────── Helper Components ────────────────────── */

function StarRating({ rating }: { rating: number }) {
  return (
    <div
      className="flex items-center gap-0.5"
      role="img"
      aria-label={`Rated ${rating.toFixed(1)} out of 5`}
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={`h-3.5 w-3.5 ${
            i < Math.floor(rating)
              ? 'fill-amber-400 text-amber-400'
              : 'text-gray-200'
          }`}
        />
      ))}
    </div>
  )
}

function ProviderCard({ provider }: { provider: PublicProvider }) {
  const initials =
    `${provider.first_name[0] ?? ''}${provider.last_name[0] ?? ''}`.toUpperCase() ||
    '?'
  const colorClass = avatarColor(provider.id)
  const location = [provider.city, provider.state].filter(Boolean).join(', ')

  return (
    <div className="group rounded-2xl border border-[#e3dfd6] bg-white p-6 transition hover:shadow-lg">
      <div className="flex items-start gap-4">
        {/* Avatar */}
        {provider.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary Supabase storage host
          <img
            src={provider.avatar_url}
            alt=""
            className="h-14 w-14 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold ${colorClass}`}
          >
            {initials}
          </div>
        )}

        {/* Info */}
        <div className="min-w-0 flex-1">
          {/* Wrap badges under the name instead of truncating it: the
              credential/Insured pills are shrink-0, so a truncating name
              was cut to a few letters ("Nora Comp..."). */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 break-words text-base font-semibold text-[#1a1a17]">
              {provider.first_name} {provider.last_name}
            </h3>
            <span className="shrink-0 rounded-full bg-[#eceefe] px-2.5 py-0.5 text-xs font-semibold text-[#1a1a17]">
              {provider.credential}
            </span>
            {provider.insured && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#eceefe] px-2.5 py-0.5 text-xs font-semibold text-[#2330c8]" title={INSURED_BADGE_TITLE}>
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {INSURED_BADGE_LABEL}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-[#5f5d57]">
            {provider.specialty}
          </p>

          {/* Rating */}
          <div className="mt-2 flex items-center gap-2">
            {provider.total_reviews > 0 ? (
              <>
                <StarRating rating={provider.average_rating} />
                <span className="text-sm font-semibold text-[#1a1a17]" aria-hidden="true">
                  {provider.average_rating.toFixed(1)}
                </span>
                <span className="text-sm text-[#5f5d57]">
                  ({provider.total_reviews} review
                  {provider.total_reviews !== 1 ? 's' : ''})
                </span>
              </>
            ) : (
              <span className="text-sm text-[#5f5d57]">New on Ocora</span>
            )}
          </div>
        </div>
      </div>

      {provider.headline && (
        <p className="mt-3 line-clamp-2 text-sm text-[#3a3934]">
          {provider.headline}
        </p>
      )}

      {/* Details row */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {provider.has_public_rates ? (
          <span className="flex items-center gap-1 font-medium text-[#2330c8]">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            Rates on profile
          </span>
        ) : (
          <span className="flex items-center gap-1 text-[#5f5d57]">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            Contact for pricing
          </span>
        )}
        {location && (
          <span className="flex items-center gap-1 text-[#5f5d57]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">Based in </span>
            {location}
          </span>
        )}
        {provider.is_available ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
            Accepting clients
          </span>
        ) : (
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
            Not accepting clients
          </span>
        )}
      </div>

      {/* Session types (only when known) */}
      {provider.session_types.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {provider.session_types.map((st) => (
            <span
              key={st}
              className="rounded-md bg-[#eeebe4] px-2 py-0.5 text-xs text-[#3a3934]"
            >
              {st === 'in_person' ? 'In-Person' : st === 'virtual' ? 'Virtual' : st}
            </span>
          ))}
        </div>
      )}

      {/* Action */}
      <div className="mt-4">
        <Link
          href={`/pros/${provider.id}`}
          aria-label={`View profile of ${provider.first_name} ${provider.last_name}`}
          className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-[#2f3cf5] text-sm font-semibold text-[#2f3cf5] transition hover:bg-[#2f3cf5] hover:text-white"
        >
          View Profile
        </Link>
      </div>
    </div>
  )
}

/* ────────────────────── Filters Sidebar Content ────────────────────── */

function FiltersPanel({
  sessionType,
  setSessionType,
  minRating,
  setMinRating,
  specialty,
  setSpecialty,
  stateFilter,
  setStateFilter,
  clearAll,
  specialtyOptions,
  stateOptions,
  showSessionType,
  idPrefix,
}: {
  idPrefix: string
  sessionType: string
  setSessionType: (v: string) => void
  minRating: string
  setMinRating: (v: string) => void
  specialty: string
  setSpecialty: (v: string) => void
  stateFilter: string
  setStateFilter: (v: string) => void
  clearAll: () => void
  specialtyOptions: string[]
  stateOptions: string[]
  showSessionType: boolean
}) {
  const activeCount = [
    sessionType !== 'all',
    minRating !== 'any',
    specialty !== 'All Specialties',
    stateFilter !== 'All States',
  ].filter(Boolean).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#1a1a17]">
          Filters
          {activeCount > 0 && (
            <span>
              {' '}({activeCount}
              <span className="sr-only"> active</span>)
            </span>
          )}
        </h3>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-medium text-[#2f3cf5] hover:text-[#2330c8]"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Session Type (demo data only — real profiles don't record formats yet) */}
      {showSessionType && (
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-[#1a1a17]">
          Session Type
        </legend>
        <div className="space-y-2">
          {[
            { value: 'all', label: 'All Types' },
            { value: 'in_person', label: 'In-Person' },
            { value: 'virtual', label: 'Virtual' },
          ].map((opt) => (
            <label
              key={opt.value}
              className="flex cursor-pointer items-center gap-2.5"
            >
              <input
                type="radio"
                name={`${idPrefix}-sessionType`}
                checked={sessionType === opt.value}
                onChange={() => setSessionType(opt.value)}
                className="h-4 w-4 rounded-full border-[#cbc6ba] text-[#2f3cf5] accent-[#2f3cf5]"
              />
              <span className="text-sm text-[#3a3934]">{opt.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      )}

      {/* Minimum Rating */}
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-[#1a1a17]">
          Minimum rating
        </legend>
        <div className="space-y-2">
          {[
            { value: 'any', label: 'Any rating' },
            { value: '3', label: '3+ stars', stars: 3 },
            { value: '4', label: '4+ stars', stars: 4 },
            { value: '5', label: '5 stars', stars: 5 },
          ].map((opt) => (
            <label
              key={opt.value}
              className="flex cursor-pointer items-center gap-2.5"
            >
              <input
                type="radio"
                name={`${idPrefix}-minRating`}
                aria-label={opt.stars ? `${opt.label}${opt.stars < 5 ? ' and up' : ''}` : opt.label}
                checked={minRating === opt.value}
                onChange={() => setMinRating(opt.value)}
                className="h-4 w-4 rounded-full border-[#cbc6ba] text-[#2f3cf5] accent-[#2f3cf5]"
              />
              <span className="flex items-center gap-1.5 text-sm text-[#3a3934]">
                {opt.stars ? (
                  <>
                    <span className="flex gap-0.5" aria-hidden="true">
                      {Array.from({ length: opt.stars }).map((_, i) => (
                        <Star
                          key={i}
                          className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                        />
                      ))}
                    </span>
                    {opt.stars < 5 && <span aria-hidden="true">& up</span>}
                  </>
                ) : (
                  opt.label
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Specialty */}
      <div>
        <label
          htmlFor={`${idPrefix}-specialty`}
          className="mb-3 block text-sm font-semibold text-[#1a1a17]"
        >
          Specialty
        </label>
        <div className="relative">
          <select
            id={`${idPrefix}-specialty`}
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="h-9 w-full appearance-none rounded-lg border border-[#e3dfd6] bg-white px-3 pr-8 text-sm text-[#3a3934] outline-none focus:border-[#2f3cf5] focus:ring-2 focus:ring-[#2f3cf5]/20"
          >
            {['All Specialties', ...specialtyOptions].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f5d57]" />
        </div>
      </div>

      {/* State */}
      <div>
        <label
          htmlFor={`${idPrefix}-state`}
          className="mb-3 block text-sm font-semibold text-[#1a1a17]"
        >
          Location / State
        </label>
        <div className="relative">
          <select
            id={`${idPrefix}-state`}
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="h-9 w-full appearance-none rounded-lg border border-[#e3dfd6] bg-white px-3 pr-8 text-sm text-[#3a3934] outline-none focus:border-[#2f3cf5] focus:ring-2 focus:ring-[#2f3cf5]/20"
          >
            {['All States', ...stateOptions].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f5d57]" />
        </div>
      </div>
    </div>
  )
}

/* ────────────────────── Main Page ────────────────────── */

type FindCareProps = {
  providers: PublicProvider[]
  /** Organizations' live services and events ("Services & events" tab). */
  orgListings?: PublicOrgListingWithOrg[]
  /** Signed in (MFA done): decides the listing booking button. */
  signedIn?: boolean
  isDemo: boolean
  /** Inside the signed-in app (browse mode): no public header/footer. */
  embedded?: boolean
}

function FindCarePageContent({ providers, orgListings = [], signedIn = false, isDemo, embedded = false }: FindCareProps) {
  const searchParams = useSearchParams()
  const [tab, setTab] = useState<'pros' | 'listings'>(searchParams.get('tab') === 'listings' ? 'listings' : 'pros')
  function chooseTab(next: 'pros' | 'listings') {
    setTab(next)
    // Keep the tab in the URL so it can be linked to and survives refresh.
    const params = new URLSearchParams(window.location.search)
    if (next === 'listings') params.set('tab', 'listings')
    else params.delete('tab')
    const qs = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`)
  }
  const initialQuery = searchParams?.get('q') ?? ''
  // Search & filter state
  const [searchQuery, setSearchQuery] = useState(initialQuery)
  const [activeCategory, setActiveCategory] = useState('All')
  const [sessionType, setSessionType] = useState('all')
  const [minRating, setMinRating] = useState('any')
  const [specialty, setSpecialty] = useState('All Specialties')
  const [stateFilter, setStateFilter] = useState('All States')
  const [sortBy, setSortBy] = useState('highest_rated')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const clearAll = () => {
    setSessionType('all')
    setMinRating('any')
    setSpecialty('All Specialties')
    setStateFilter('All States')
    setSearchQuery('')
    setActiveCategory('All')
  }

  const hasActiveQuery =
    searchQuery.trim() !== '' ||
    activeCategory !== 'All' ||
    sessionType !== 'all' ||
    minRating !== 'any' ||
    specialty !== 'All Specialties' ||
    stateFilter !== 'All States'

  const activeFilterCount = [
    sessionType !== 'all',
    minRating !== 'any',
    specialty !== 'All Specialties',
    stateFilter !== 'All States',
  ].filter(Boolean).length

  const specialtyOptions = useMemo(
    () => [...new Set(providers.flatMap((p) => [p.specialty, ...p.specialties]))].sort(),
    [providers]
  )
  const stateOptions = useMemo(
    () =>
      [
        ...new Set(
          providers.map((p) => p.state).filter((s): s is string => !!s)
        ),
      ].sort(),
    [providers]
  )
  const showSessionType = providers.some((p) => p.session_types.length > 0)
  const filterOptionProps = { specialtyOptions, stateOptions, showSessionType }

  // Filter & sort providers
  const filteredProviders = useMemo(() => {
    let results = [...providers]

    // Text search
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      results = results.filter(
        (p) =>
          p.first_name.toLowerCase().includes(q) ||
          p.last_name.toLowerCase().includes(q) ||
          p.specialty.toLowerCase().includes(q) ||
          p.credential.toLowerCase().includes(q) ||
          p.headline.toLowerCase().includes(q) ||
          (p.bio ?? '').toLowerCase().includes(q) ||
          p.specialties.some((s) => s.toLowerCase().includes(q))
      )
    }

    // Category filter
    if (activeCategory !== 'All') {
      const category = CATEGORY_FILTERS.find((c) => c.label === activeCategory)
      if (category) results = results.filter(category.match)
    }

    // Session type
    if (sessionType !== 'all') {
      results = results.filter((p) => p.session_types.includes(sessionType))
    }

    // Rating
    if (minRating !== 'any') {
      const min = Number(minRating)
      results = results.filter((p) => p.average_rating >= min)
    }

    // Specialty
    if (specialty !== 'All Specialties') {
      // Match any listed specialty, not just the first (card) one.
      results = results.filter(
        (p) => p.specialty === specialty || p.specialties.includes(specialty)
      )
    }

    // State
    if (stateFilter !== 'All States') {
      results = results.filter((p) => p.state === stateFilter)
    }

    // Sort
    switch (sortBy) {
      case 'highest_rated':
        results.sort((a, b) => b.average_rating - a.average_rating)
        break
      case 'most_reviewed':
        results.sort((a, b) => b.total_reviews - a.total_reviews)
        break
    }

    return results
  }, [
    searchQuery,
    activeCategory,
    sessionType,
    minRating,
    specialty,
    stateFilter,
    sortBy,
    providers,
  ])

  return (
    <div className={embedded ? 'text-[#1a1a17]' : 'min-h-screen bg-[#f6f4ef] text-[#1a1a17]'}>
      {!embedded && <SiteHeader />}

      <main className={embedded ? '' : 'mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10'}>
        {/* ── Page Heading ── */}
        <h1 className="font-heading text-2xl font-bold tracking-tight text-[#1a1a17] sm:text-3xl md:text-4xl">
          {tab === 'listings' ? 'Find Services & Events' : 'Find Healthcare Professionals'}
        </h1>
        {isDemo ? (
          <p className="mt-2 inline-flex rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
            Demo mode — the profiles below are fictional sample data.
          </p>
        ) : (
          <p className="mt-2 text-sm text-[#5f5d57]">
            Every professional listed here has been reviewed and approved by
            Ocora before they can be booked.
          </p>
        )}

        {/* ── Professionals | Services & events ── */}
        <div className="mt-6">
        <div role="tablist" aria-label="What to browse" className="inline-flex rounded-xl border border-[#e3dfd6] bg-white p-1">
          {(
            [
              { id: 'pros', label: 'Professionals', count: providers.length },
              { id: 'listings', label: 'Services & events', count: orgListings.length },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => chooseTab(t.id)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f3cf5] ${
                tab === t.id ? 'bg-[#1a1a17] text-white' : 'text-[#3a3934] hover:text-[#2f3cf5]'
              }`}
            >
              {t.label}
              <span className={`ml-1.5 text-xs ${tab === t.id ? 'text-white/80' : 'text-[#706d65]'}`}>{t.count}</span>
            </button>
          ))}
        </div>
        </div>

        {tab === 'listings' ? (
          <OrgListingsPanel
            listings={orgListings}
            signedIn={signedIn}
            initialQuery={initialQuery}
            initialKind={
              searchParams.get('kind') === 'event' ? 'event' : searchParams.get('kind') === 'service' ? 'service' : undefined
            }
            initialEventType={searchParams.get('type')}
          />
        ) : (
        <>
        {/* ── Search Bar + Filters Button ── */}
        <div className="mt-6 flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#706d65]" aria-hidden="true" />
            <label htmlFor="find-care-search" className="sr-only">
              Search providers
            </label>
            <input
              id="find-care-search"
              type="search"
              placeholder="Search by specialty, name, or condition..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-12 w-full rounded-xl border border-[#e3dfd6] bg-white pl-12 pr-4 text-base text-[#1a1a17] placeholder-[#706d65] shadow-sm outline-none transition focus:border-[#2f3cf5] focus:ring-2 focus:ring-[#2f3cf5]/20"
            />
          </div>
          {/* Mobile filter button */}
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger
              className="relative inline-flex h-12 items-center gap-2 rounded-xl border border-[#e3dfd6] bg-white px-4 text-sm font-medium text-[#3a3934] shadow-sm transition hover:bg-[#f6f4ef] lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Filters
              {activeFilterCount > 0 && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2f3cf5] text-xs font-bold text-white">
                  {activeFilterCount}
                  <span className="sr-only"> active</span>
                </span>
              )}
            </SheetTrigger>
            <SheetContent side="left" className="w-[320px] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
              </SheetHeader>
              <div className="px-4 pb-8">
                <FiltersPanel
                  idPrefix="filters-mobile"
                  sessionType={sessionType}
                  setSessionType={setSessionType}
                  minRating={minRating}
                  setMinRating={setMinRating}
                  specialty={specialty}
                  setSpecialty={setSpecialty}
                  stateFilter={stateFilter}
                  setStateFilter={setStateFilter}
                  clearAll={clearAll}
                  {...filterOptionProps}
                />
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {/* ── Category Pills ── */}
        <div className="mt-4 -mx-4 px-4 sm:mx-0 sm:px-0">
          <div
            role="group"
            aria-label="Filter by category"
            className="flex gap-2 overflow-x-auto pb-2 scrollbar-none"
          >
            {CATEGORY_FILTERS.map(({ label: cat }) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                aria-pressed={activeCategory === cat}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f3cf5] focus-visible:ring-offset-2 ${
                  activeCategory === cat
                    ? 'bg-[#1a1a17] text-white'
                    : 'bg-white text-[#3a3934] border border-[#e3dfd6] hover:border-[#2f3cf5] hover:text-[#2f3cf5]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* ── Content: Sidebar + Results ── */}
        <div className="mt-6 flex gap-8">
          {/* Left sidebar — desktop only */}
          <aside className="hidden w-64 shrink-0 lg:block">
            <div className="sticky top-24 rounded-2xl border border-[#e3dfd6] bg-white p-5">
              <FiltersPanel
                idPrefix="filters-desktop"
                sessionType={sessionType}
                setSessionType={setSessionType}
                minRating={minRating}
                setMinRating={setMinRating}
                specialty={specialty}
                setSpecialty={setSpecialty}
                stateFilter={stateFilter}
                setStateFilter={setStateFilter}
                clearAll={clearAll}
                {...filterOptionProps}
              />
            </div>
          </aside>

          {/* Results area */}
          <div className="flex-1 min-w-0">
            {/* Results header */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-[#5f5d57]" role="status" aria-live="polite" aria-atomic="true">
                <span className="font-semibold text-[#1a1a17]">
                  {filteredProviders.length}
                </span>{' '}
                professional{filteredProviders.length !== 1 ? 's' : ''}
                {hasActiveQuery && providers.length > 0
                  ? ` match your filters (of ${providers.length} on Ocora)`
                  : ' on Ocora'}
              </p>
              <div className="relative">
                <label htmlFor="find-care-sort" className="sr-only">
                  Sort professionals
                </label>
                <select
                  id="find-care-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-9 appearance-none rounded-lg border border-[#e3dfd6] bg-white pl-3 pr-8 text-sm text-[#3a3934] outline-none focus:border-[#2f3cf5] focus:ring-2 focus:ring-[#2f3cf5]/20"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f5d57]" aria-hidden="true" />
              </div>
            </div>
            {stateFilter === 'All States' && providers.length > 0 && (
              <p className="mt-1 text-xs text-[#706d65]">
                Showing professionals in every state. Clinical services are offered only where the
                professional is licensed — check their profile for where they practice.
              </p>
            )}

            {/* Results grid or empty state */}
            {providers.length === 0 ? (
              <section
                role="status"
                aria-labelledby="find-care-empty-title"
                className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#cbc6ba] bg-white px-6 py-16 text-center"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#eceefe]">
                  <UserPlus className="h-7 w-7 text-[#2f3cf5]" aria-hidden="true" />
                </div>
                <h2 id="find-care-empty-title" className="mt-4 text-lg font-semibold text-[#1a1a17]">
                  No professionals are published on Ocora yet
                </h2>
                <p className="mt-2 max-w-md text-sm text-[#5f5d57]">
                  We&apos;re reviewing our first professionals. Profiles appear here only after
                  Ocora approves them and they publish.
                  {signedIn
                    ? ' Check back soon — your account is ready when they are.'
                    : ' Create a free account and you’ll be ready when they are.'}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  {orgListings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => chooseTab('listings')}
                      className="inline-flex h-10 items-center justify-center rounded-lg bg-[#2f3cf5] px-5 text-sm font-semibold text-white transition hover:bg-[#2330c8]"
                    >
                      Browse services &amp; events
                    </button>
                  )}
                  {!signedIn && (
                    <>
                      <Link
                        href="/signup/looking"
                        className="inline-flex h-10 items-center justify-center rounded-lg bg-[#2f3cf5] px-5 text-sm font-semibold text-white transition hover:bg-[#2330c8]"
                      >
                        Create an account
                      </Link>
                      <Link
                        href="/signup/professional"
                        className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e3dfd6] px-5 text-sm font-semibold text-[#1a1a17] transition hover:border-[#2f3cf5] hover:text-[#2f3cf5]"
                      >
                        I&apos;m a health professional
                      </Link>
                    </>
                  )}
                  <Link
                    href={embedded ? '/dashboard' : '/'}
                    className="inline-flex h-10 items-center justify-center rounded-lg px-5 text-sm font-semibold text-[#5f5d57] transition hover:text-[#1a1a17]"
                  >
                    {embedded ? 'Back to dashboard' : 'Back to home'}
                  </Link>
                </div>
              </section>
            ) : filteredProviders.length > 0 ? (
              <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Professionals">
                {filteredProviders.map((provider) => (
                  <li key={provider.id}>
                    <ProviderCard provider={provider} />
                  </li>
                ))}
              </ul>
            ) : (
              <section
                role="status"
                aria-labelledby="find-care-nomatch-title"
                className="mt-16 flex flex-col items-center justify-center py-16 text-center"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#eeebe4]">
                  <Search className="h-7 w-7 text-[#706d65]" aria-hidden="true" />
                </div>
                <h2 id="find-care-nomatch-title" className="mt-4 text-lg font-semibold text-[#1a1a17]">
                  No professionals match these filters
                </h2>
                <p className="mt-1 max-w-md text-sm text-[#5f5d57]">
                  {providers.length} professional{providers.length !== 1 ? 's are' : ' is'} published
                  on Ocora, but none match your current search
                  {stateFilter !== 'All States' ? ` in ${stateFilter}` : ''}. Try broadening or
                  resetting your filters.
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-4 inline-flex h-9 items-center justify-center rounded-lg bg-[#2f3cf5] px-5 text-sm font-semibold text-white transition hover:bg-[#2330c8]"
                >
                  Reset all filters
                </button>
              </section>
            )}
          </div>
        </div>
        </>
        )}
      </main>

      {/* ── Footer ── */}
      {!embedded && (
      <footer className="mt-16 border-t border-[#e3dfd6] bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[#5f5d57] sm:flex-row sm:gap-4 sm:px-6">
          <span>&copy; {new Date().getFullYear()} Ocora. All rights reserved.</span>
          <span className="flex gap-4">
            <Link href="/terms" className="transition hover:text-[#1a1a17]">
              Terms of Service
            </Link>
            <Link href="/privacy" className="transition hover:text-[#1a1a17]">
              Privacy Policy
            </Link>
          </span>
        </div>
      </footer>
      )}
    </div>
  )
}

export function FindCareClient(props: FindCareProps) {
  return (
    <Suspense fallback={null}>
      <FindCarePageContent {...props} />
    </Suspense>
  )
}
