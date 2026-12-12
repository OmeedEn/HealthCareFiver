'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { isDemoMode, DEMO_PAYMENTS } from '@/lib/demo/data'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StripeConnectButton } from '@/components/payments/stripe-connect-button'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import {
  PAYOUTS_LOCKED_MESSAGE,
  isApprovedStatus,
} from '@/lib/listings/status'
import { PAYMENTS_NOT_OPEN } from '@/lib/fees'
import {
  DollarSign,
  Clock,
  Lock,
  Wallet,
  Loader2,
  CreditCard,
  FileText,
} from 'lucide-react'

interface Payment {
  id: string
  created_at: string
  amount: number
  platform_fee: number
  net_amount: number
  status: string
  invoice_url?: string | null
  contracts: {
    title: string
  } | null
}

interface SummaryData {
  totalEarned: number
  paidOut: number
  pending: number
  inEscrow: number
}

function computeSummary(payments: Payment[]): SummaryData {
  const paidOut = payments
    .filter((p) => p.status === 'released' || p.status === 'paid')
    .reduce((sum, p) => sum + (p.net_amount ?? 0), 0)
  const pending = payments
    .filter((p) => p.status === 'pending' || p.status === 'processing')
    .reduce((sum, p) => sum + (p.net_amount ?? 0), 0)
  const inEscrow = payments
    .filter((p) => p.status === 'in_escrow')
    .reduce((sum, p) => sum + (p.net_amount ?? 0), 0)
  const totalEarned = paidOut + pending + inEscrow
  return { totalEarned, paidOut, pending, inEscrow }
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
        <CardTitle className="text-sm font-medium text-[#5f5d57]">{title}</CardTitle>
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

function PaymentStatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase()
  const label = normalized
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

  if (normalized === 'released' || normalized === 'paid') {
    return (
      <Badge className="bg-[#eceefe] text-[#2330c8] hover:bg-[#eceefe]">
        {label}
      </Badge>
    )
  }
  // DB status 'in_escrow' = charge succeeded, payout not yet recorded. It is
  // not an escrow arrangement, so never show the raw enum as "In Escrow".
  if (normalized === 'in_escrow') {
    return <Badge variant="outline">Awaiting payout</Badge>
  }
  if (normalized === 'pending' || normalized === 'processing') {
    return <Badge variant="secondary">{label}</Badge>
  }
  if (
    normalized === 'failed' ||
    normalized === 'refunded' ||
    normalized === 'disputed'
  ) {
    return <Badge variant="destructive">{label}</Badge>
  }
  return <Badge variant="secondary">{label}</Badge>
}

export function ContractorPaymentsView({
  stripeConfigured,
}: {
  /** isStripeConfigured() from the server. */
  stripeConfigured: boolean
}) {
  const isDemo = isDemoMode()
  const initialDemoPayments = isDemo
    ? (DEMO_PAYMENTS as unknown as Payment[])
    : []
  const [payments, setPayments] = useState<Payment[]>(() => initialDemoPayments)
  const [summary, setSummary] = useState<SummaryData>(() =>
    isDemo
      ? computeSummary(initialDemoPayments)
      : { totalEarned: 0, paidOut: 0, pending: 0, inEscrow: 0 }
  )
  const [isOnboarded, setIsOnboarded] = useState(isDemo)
  const [payoutsUnlocked, setPayoutsUnlocked] = useState(isDemo)
  const [loading, setLoading] = useState(!isDemo)

  useEffect(() => {
    if (isDemo) return

    async function fetchData() {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }

      // Check Stripe onboarding status
      const { data: profile } = await supabase
        .from('profiles')
        .select('stripe_connect_id, stripe_connect_onboarded')
        .eq('id', user.id)
        .single()

      setIsOnboarded(!!profile?.stripe_connect_onboarded)

      // Stripe Connect onboarding unlocks after approval (see
      // /api/stripe/connect, which enforces the same rule).
      const { data: contractor } = await supabase
        .from('contractor_profiles')
        .select('verification_status')
        .eq('id', user.id)
        .maybeSingle()
      setPayoutsUnlocked(
        isApprovedStatus(contractor?.verification_status as string | null)
      )

      // Fetch payments
      const { data: paymentData } = await supabase
        .from('payments')
        .select(
          'id, created_at, amount:gross_amount, platform_fee, net_amount, status, invoice_url, contracts(title)'
        )
        .eq('payee_id', user.id)
        .order('created_at', { ascending: false })

      const fetchedPayments = (paymentData ?? []) as unknown as Payment[]
      setPayments(fetchedPayments)

      setSummary(computeSummary(fetchedPayments))
      setLoading(false)
    }

    fetchData()
  }, [isDemo])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="size-6 animate-spin text-[#2f3cf5]" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1a1a17]">Payments</h1>
        <p className="text-[#5f5d57]">
          Track your earnings and payout history.
        </p>
      </div>

      <Card>
        <CardContent className="py-4">
          <p className="text-sm text-[#5f5d57]">
            {PAYMENTS_NOT_OPEN} Any earlier payments are listed below as
            recorded.
          </p>
        </CardContent>
      </Card>

      {isOnboarded || payoutsUnlocked ? (
        <StripeConnectButton
          isOnboarded={isOnboarded}
          stripeConfigured={stripeConfigured}
        />
      ) : (
        <Card>
          <CardContent className="flex items-start gap-3 py-4">
            <Lock className="mt-0.5 size-5 shrink-0 text-[#5f5d57]" />
            <div>
              <p className="text-sm font-semibold text-[#1a1a17]">
                Payouts unlock after approval
              </p>
              <p className="text-sm text-[#5f5d57]">
                {PAYOUTS_LOCKED_MESSAGE} We&apos;ll email you when your
                review is complete.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Earned"
          value={formatCurrency(summary.totalEarned)}
          description="Your earnings to date, after fees"
          icon={DollarSign}
        />
        <StatCard
          title="Awaiting payout"
          value={formatCurrency(summary.inEscrow)}
          description="Payment received; payout not yet recorded"
          icon={Lock}
        />
        <StatCard
          title="Pending"
          value={formatCurrency(summary.pending)}
          description="Processing to your account"
          icon={Clock}
        />
        <StatCard
          title="Paid Out"
          value={formatCurrency(summary.paidOut)}
          description="Released to your bank"
          icon={Wallet}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-[#1a1a17]">
            Payment history
          </CardTitle>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-[#eceefe]">
                <CreditCard className="size-6 text-[#2f3cf5]" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#1a1a17]">
                No payments yet
              </h3>
              <p className="mt-1 max-w-sm text-sm text-[#5f5d57]">
                Your payments and payouts will show up here.
              </p>
              <Link
                href="/contractor/listings"
                className="mt-4 inline-flex h-9 items-center justify-center rounded-md bg-[#2f3cf5] px-4 text-sm font-medium text-white transition-colors hover:bg-[#2330c8]"
              >
                Your listings
              </Link>
            </div>
          ) : (
            <div className="flex flex-col">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between border-b border-[#eeebe4] py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1 pr-4">
                    <p className="truncate font-medium text-[#1a1a17]">
                      {p.contracts?.title ?? 'Payment'}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5f5d57]">
                      {formatDate(p.created_at)}
                      {p.platform_fee > 0 ? (
                        <span className="ml-2 text-[#5f5d57]">
                          Fee {formatCurrency(p.platform_fee)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    {p.invoice_url ? (
                      <a
                        href={p.invoice_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hidden items-center gap-1 text-xs text-[#2f3cf5] hover:text-[#2330c8] sm:inline-flex"
                      >
                        <FileText className="size-3.5" />
                        Invoice
                      </a>
                    ) : null}
                    <div className="flex flex-col items-end">
                      <span className="font-semibold text-[#1a1a17]">
                        {formatCurrency(p.net_amount ?? 0)}
                      </span>
                      <div className="mt-1">
                        <PaymentStatusBadge status={p.status} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
