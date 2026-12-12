import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { currentUser } from '@/lib/auth/roles'
import { isValidNpiFormat, lookupNPI } from '@/lib/integrations/npi-registry'

const schema = z.object({
  npi_number: z.string().trim().max(20),
})

/**
 * Look up an NPI in the public NPPES registry. Lookup only: this route never
 * changes a credential's status. It used to mark the caller's credential
 * `verified` via the service role (bypassing the credentials_protect_review
 * trigger) for ANY valid NPI, with no check that the NPI belonged to the
 * caller, so any contractor could self-verify any credential. Verification
 * is an admin decision (src/app/admin/review/documents/actions.ts).
 */
export async function POST(request: NextRequest) {
  const user = await currentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = schema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success || !parsed.data.npi_number) {
    return NextResponse.json(
      { error: 'No verification method specified' },
      { status: 400 }
    )
  }
  const npi = parsed.data.npi_number
  if (!isValidNpiFormat(npi)) {
    return NextResponse.json({ valid: false, error: 'Invalid NPI number' })
  }

  const result = await lookupNPI(npi)
  if (result.valid && result.data) {
    return NextResponse.json({
      valid: true,
      data: {
        name: `${result.data.basic.first_name} ${result.data.basic.last_name}`,
        credential: result.data.basic.credential,
        taxonomies: result.data.taxonomies,
        status: result.data.basic.status,
      },
    })
  }

  return NextResponse.json({
    valid: false,
    error: result.error || 'NPI not found',
  })
}
