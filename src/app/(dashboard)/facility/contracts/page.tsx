import type { Metadata } from 'next'
import Link from 'next/link'
import { STAFFING_POSTS_ENABLED } from '@/lib/onboarding/organization'
import { redirect } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FacilityContractsTabs } from './facility-contracts-tabs'
import { isDemoMode, DEMO_CONTRACTS } from '@/lib/demo/data'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import {
  BriefcaseIcon,
  CheckCircle2Icon,
  ClockIcon,
  FileTextIcon,
  PlusIcon,
} from 'lucide-react'

export const metadata: Metadata = { title: 'Contracts — Ocora' }

interface ContractRow {
  id: string
  title: string
  status: string
  rate_amount: number | null
  rate_type: string | null
  start_date: string | null
  end_date: string | null
  created_at: string
  contractor_profiles: {
    first_name: string
    last_name: string
  } | null
}

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  completed: 'Completed',
  pending_contractor: 'Pending Contractor',
  pending_facility: 'Pending You',
  draft: 'Draft',
  cancelled: 'Cancelled',
  terminated: 'Terminated',
  disputed: 'Disputed',
}

function isActiveStatus(status: string) {
  return (
    status === 'active' ||
    status === 'pending_contractor' ||
    status === 'pending_facility'
  )
}

export default async function FacilityContractsPage() {
  let allContracts: ContractRow[] = []

  if (isDemoMode()) {
    allContracts = DEMO_CONTRACTS.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      rate_amount: c.agreed_rate,
      rate_type: c.rate_type,
      start_date: c.start_date,
      end_date: c.end_date ?? null,
      created_at: c.created_at,
      contractor_profiles: c.contractor
        ? {
            first_name: c.contractor.first_name,
            last_name: c.contractor.last_name,
          }
        : null,
    }))
  } else {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      redirect('/login')
    }

    const { data: contracts } = await supabase
      .from('contracts')
      .select(
        'id, title, status, rate_amount:agreed_rate, rate_type, start_date, end_date, created_at, contractor_profiles!inner(first_name, last_name)'
      )
      .eq('facility_id', user.id)
      .order('created_at', { ascending: false })

    allContracts = (contracts ?? []) as unknown as ContractRow[]
  }

  const activeContracts = allContracts.filter((c) => isActiveStatus(c.status))
  const completedContracts = allContracts.filter(
    (c) => c.status === 'completed'
  )

  const tabCounts = {
    all: allContracts.length,
    active: activeContracts.length,
    completed: completedContracts.length,
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1a1a17]">Contracts</h1>
        <p className="text-[#5f5d57]">
          Manage your contracts with contractors
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Active"
          value={tabCounts.active.toString()}
          description="In-progress engagements"
          icon={ClockIcon}
        />
        <StatCard
          title="Completed"
          value={tabCounts.completed.toString()}
          description="Successfully wrapped up"
          icon={CheckCircle2Icon}
        />
        <StatCard
          title="Total"
          value={tabCounts.all.toString()}
          description="All-time contracts"
          icon={BriefcaseIcon}
        />
      </div>

      <FacilityContractsTabs
        tabCounts={tabCounts}
        active={<ContractList contracts={activeContracts} kind="active" />}
        completed={
          <ContractList contracts={completedContracts} kind="completed" />
        }
        all={<ContractList contracts={allContracts} kind="all" />}
      />
    </div>
  )
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string
  value: string
  description: string
  icon: React.ElementType
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-[#5f5d57]">
          {title}
        </CardTitle>
        <div className="flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#2f3cf5]/10 to-[#2f3cf5]/20">
          <Icon className="size-4 text-[#2f3cf5]" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold text-[#1a1a17]">{value}</div>
        <p className="mt-1 text-xs text-[#5f5d57]">{description}</p>
      </CardContent>
    </Card>
  )
}

function ContractList({
  contracts,
  kind,
}: {
  contracts: ContractRow[]
  kind: 'active' | 'completed' | 'all'
}) {
  if (contracts.length === 0) {
    return <EmptyState kind={kind} />
  }

  return (
    <div className="space-y-3">
      {contracts.map((contract) => (
        <ContractRowCard key={contract.id} contract={contract} />
      ))}
    </div>
  )
}

function ContractRowCard({ contract }: { contract: ContractRow }) {
  const contractorName = contract.contractor_profiles
    ? `${contract.contractor_profiles.first_name} ${contract.contractor_profiles.last_name}`
    : 'Unknown contractor'
  const status = contract.status
  const statusLabel = STATUS_LABEL[status] ?? status

  return (
    <Link
      href={`/facility/contracts/${contract.id}`}
      className="block rounded-xl transition-colors hover:bg-[#f6f4ef] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f3cf5]"
    >
      <Card size="sm">
        <CardContent className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-semibold text-[#1a1a17]">
                {contractorName}
              </h3>
              <p className="mt-0.5 truncate text-sm text-[#5f5d57]">
                {contract.title}
              </p>
            </div>
            <ContractStatusBadge status={status} label={statusLabel} />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5f5d57]">
            {contract.start_date && (
              <span>
                {formatDate(contract.start_date)}
                {contract.end_date
                  ? ` – ${formatDate(contract.end_date)}`
                  : ''}
              </span>
            )}
            {contract.rate_amount != null && (
              <>
                <span aria-hidden="true" className="text-[#5f5d57]">
                  ·
                </span>
                <span>
                  {formatCurrency(contract.rate_amount)}
                  {contract.rate_type ? `/${contract.rate_type}` : ''}
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-[#5f5d57]">
              ·
            </span>
            <span>Created {formatDate(contract.created_at)}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

function ContractStatusBadge({
  status,
  label,
}: {
  status: string
  label: string
}) {
  if (status === 'active') {
    return (
      <Badge className="bg-[#eceefe] text-[#2330c8] hover:bg-[#eceefe]">
        {label}
      </Badge>
    )
  }
  if (status === 'completed') {
    return <Badge variant="secondary">{label}</Badge>
  }
  if (status === 'pending_contractor' || status === 'pending_facility') {
    return <Badge variant="outline">{label}</Badge>
  }
  if (
    status === 'disputed' ||
    status === 'cancelled' ||
    status === 'terminated'
  ) {
    return <Badge variant="destructive">{label}</Badge>
  }
  return <Badge variant="outline">{label}</Badge>
}

function EmptyState({ kind }: { kind: 'active' | 'completed' | 'all' }) {
  const copy =
    kind === 'active'
      ? {
          title: 'No active contracts',
          body: 'When you sign a contract with a contractor, it will show up here.',
        }
      : kind === 'completed'
        ? {
            title: 'No completed contracts yet',
            body: 'Completed engagements will appear here once your contracts wrap up.',
          }
        : {
            title: 'No contracts yet',
            body: 'Post a job and hire a contractor to get your first contract.',
          }

  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-[#eceefe] text-[#2f3cf5]">
          <FileTextIcon className="size-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[#1a1a17]">
            {copy.title}
          </h3>
          <p className="text-sm text-[#5f5d57]">{copy.body}</p>
        </div>
        <Button
          className="bg-[#2f3cf5] text-white hover:bg-[#2330c8]"
          render={<Link href={STAFFING_POSTS_ENABLED ? '/facility/jobs/new' : '/facility/listings'} />}
        >
          <PlusIcon className="size-4" />
          {STAFFING_POSTS_ENABLED ? 'Post a job' : 'Add services or events'}
        </Button>
      </CardContent>
    </Card>
  )
}
