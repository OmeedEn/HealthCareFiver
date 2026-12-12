import { connection } from 'next/server'
import { isStripeConfigured } from '@/lib/stripe/connect'
import { isDemoMode } from '@/lib/demo/data'
import { ContractorPaymentsView } from './payments-view'

/**
 * Server wrapper: Stripe env vars are server-only, so whether payouts can be
 * set up is decided here and passed down (no dead "Set Up Payments" CTA
 * while Stripe is off).
 */
export default async function ContractorPaymentsPage() {
  await connection()
  return (
    <ContractorPaymentsView
      stripeConfigured={isStripeConfigured() || isDemoMode()}
    />
  )
}
