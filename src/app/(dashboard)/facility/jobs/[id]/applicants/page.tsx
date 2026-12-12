import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PIPELINE_LABEL, type ScreeningAnswer } from '@/lib/jobs/pipeline'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { formatCurrency, formatDate, formatRelativeTime } from '@/lib/utils/format'
import { CONTRACTOR_TYPE_LABELS } from '@/lib/utils/constants'
import { ArrowLeft, Star, Users } from 'lucide-react'
import { isDemoMode, DEMO_JOBS, DEMO_PROVIDERS } from '@/lib/demo/data'
import { ApplicantActions } from './applicant-actions'

export const metadata: Metadata = { title: 'Applicants — Ocora' }

interface Applicant {
  id: string
  status: string
  cover_letter: string | null
  proposed_rate: number | null
  available_start_date: string | null
  availability?: string | null
  screening_answers?: ScreeningAnswer[] | null
  created_at: string
  contractor_profiles: {
    id: string
    first_name: string | null
    last_name: string | null
    contractor_type: string | null
    years_experience: number | null
    average_rating: number | null
    city: string | null
    state: string | null
  } | null
}

const STATUS_LABELS = PIPELINE_LABEL

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  applied: 'secondary',
  shortlisted: 'secondary',
  interviewing: 'outline',
  offered: 'default',
  accepted: 'default',
  rejected: 'destructive',
  withdrawn: 'destructive',
}

// Brand-green pill override for shortlisted; accepted/offered also use brand green.
function statusBadgeClass(status: string): string | undefined {
  if (status === 'shortlisted') {
    return 'border-transparent bg-[#eceefe] text-[#2330c8] hover:bg-[#eceefe]'
  }
  if (status === 'accepted' || status === 'offered') {
    return 'border-transparent bg-[#2f3cf5] text-white hover:bg-[#2330c8]'
  }
  return undefined
}

export default async function ApplicantsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  // ---------------- Demo mode ----------------
  if (isDemoMode()) {
    const job = DEMO_JOBS.find((j) => j.id === id)
    if (!job) {
      notFound()
    }

    const demoApplicants: Applicant[] = DEMO_PROVIDERS.slice(0, 6).map(
      (p, i) => ({
        id: `app-${i + 1}`,
        status: (['applied', 'shortlisted', 'interviewing', 'applied', 'rejected', 'applied'] as const)[i] ?? 'applied',
        cover_letter:
          i % 2 === 0
            ? `I'm very interested in the ${job.title} role. With ${p.years_of_experience} years of experience in ${p.specialty}, I'm confident I can contribute to your team.`
            : null,
        proposed_rate: p.hourly_rate_max,
        available_start_date: `2026-07-0${(i % 7) + 1}`,
        created_at: `2026-05-2${i}T10:00:00Z`,
        contractor_profiles: {
          id: p.id,
          first_name: p.first_name,
          last_name: p.last_name,
          contractor_type: p.contractor_type,
          years_experience: p.years_of_experience,
          average_rating: p.average_rating,
          city: p.city,
          state: p.state,
        },
      })
    )

    return (
      <ApplicantsView
        jobId={id}
        jobTitle={job.title}
        applicants={demoApplicants}
      />
    )
  }

  // ---------------- Real (Supabase) mode ----------------
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Verify job belongs to this facility
  const { data: job } = await supabase
    .from('jobs')
    .select('id, title')
    .eq('id', id)
    .eq('facility_id', user.id)
    .single()

  if (!job) {
    notFound()
  }

  // Fetch applicants
  const { data: applicants } = await supabase
    .from('job_applications')
    .select(
      'id, status, cover_letter, proposed_rate, available_start_date, availability, screening_answers, created_at, contractor_profiles(id, first_name, last_name, contractor_type, years_experience:years_of_experience, average_rating, city, state)'
    )
    .eq('job_id', id)
    .order('created_at', { ascending: false })

  const typedApplicants = (applicants ?? []) as unknown as Applicant[]

  return (
    <ApplicantsView
      jobId={id}
      jobTitle={job.title}
      applicants={typedApplicants}
    />
  )
}

// Inline render helper (kept in this file per "no extracted components" rule —
// it lives in the same module and is only consumed by the default export).
function ApplicantsView({
  jobId,
  jobTitle,
  applicants,
}: {
  jobId: string
  jobTitle: string
  applicants: Applicant[]
}) {
  return (
    <div className="mx-auto max-w-4xl space-y-6 font-sans">
      <Link
        href={`/facility/jobs/${jobId}`}
        className="inline-flex items-center gap-1.5 text-sm text-[#5f5d57] hover:text-[#1a1a17]"
      >
        <ArrowLeft className="size-4" />
        Back to job
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-[#1a1a17]">
          Applicants for {jobTitle}
        </h1>
        <p className="text-[#5f5d57]">
          {applicants.length} applicant
          {applicants.length !== 1 ? 's' : ''} so far
        </p>
      </div>

      {applicants.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-[#eceefe]">
              <Users className="size-6 text-[#2f3cf5]" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-[#1a1a17]">
                No applicants yet
              </p>
              <p className="text-sm text-[#5f5d57]">
                As contractors apply to this job, you&apos;ll see them here.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {applicants.map((applicant) => {
            const profile = applicant.contractor_profiles
            const name = profile
              ? [profile.first_name, profile.last_name]
                  .filter(Boolean)
                  .join(' ') || 'Unknown'
              : 'Unknown'
            const location = profile
              ? [profile.city, profile.state].filter(Boolean).join(', ')
              : null
            const badgeClass = statusBadgeClass(applicant.status)

            return (
              <Card key={applicant.id}>
                <CardContent className="space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {profile ? (
                          <Link
                            href={`/facility/contractors/${profile.id}`}
                            className="font-medium text-[#1a1a17] hover:text-[#2f3cf5] hover:underline"
                          >
                            {name}
                          </Link>
                        ) : (
                          <span className="font-medium text-[#1a1a17]">
                            {name}
                          </span>
                        )}
                        <Badge
                          variant={
                            STATUS_VARIANT[applicant.status] ?? 'outline'
                          }
                          className={badgeClass}
                        >
                          {STATUS_LABELS[applicant.status] ?? applicant.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5f5d57]">
                        {profile?.contractor_type && (
                          <span>
                            {CONTRACTOR_TYPE_LABELS[
                              profile.contractor_type
                            ] ?? profile.contractor_type}
                          </span>
                        )}
                        {profile?.years_experience != null && (
                          <span>
                            {profile.years_experience} yr
                            {profile.years_experience !== 1 ? 's' : ''}{' '}
                            experience
                          </span>
                        )}
                        {profile?.average_rating != null && (
                          <span className="flex items-center gap-0.5">
                            <Star className="size-4 fill-[#fbbf24] text-[#fbbf24]" />
                            {profile.average_rating.toFixed(1)}
                          </span>
                        )}
                        {location && <span>{location}</span>}
                      </div>
                    </div>
                    <div className="text-right text-xs text-[#5f5d57]">
                      <p>Applied {formatRelativeTime(applicant.created_at)}</p>
                      {applicant.proposed_rate != null && (
                        <p className="mt-0.5 font-medium text-[#1a1a17]">
                          Proposed: {formatCurrency(applicant.proposed_rate)}/hr
                        </p>
                      )}
                      {applicant.available_start_date && (
                        <p className="mt-0.5">
                          Available: {formatDate(applicant.available_start_date)}
                        </p>
                      )}
                    </div>
                  </div>

                  {applicant.availability && (
                    <p className="text-sm text-[#1a1a17]">
                      <span className="font-medium">Availability:</span> {applicant.availability}
                    </p>
                  )}

                  {(applicant.screening_answers ?? []).length > 0 && (
                    <dl className="space-y-2 rounded-md border border-[#e3dfd6] p-3 text-sm">
                      {(applicant.screening_answers ?? []).map((qa, qi) => (
                        <div key={qi}>
                          <dt className="font-medium text-[#1a1a17]">{qa.question}</dt>
                          <dd className="whitespace-pre-line text-[#5f5d57]">{qa.answer}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {applicant.cover_letter && (
                    <div className="rounded-md bg-[#eceefe]/60 p-3 text-sm text-[#5f5d57]">
                      <p className="mb-1 text-xs font-medium text-[#2330c8]">
                        Note
                      </p>
                      <p className="line-clamp-3">{applicant.cover_letter}</p>
                    </div>
                  )}

                  <ApplicantActions
                    applicationId={applicant.id}
                    currentStatus={applicant.status}
                    jobId={jobId}
                  />
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
