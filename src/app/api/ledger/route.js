import { CustomerRequest } from '../../../legacy-api/models/CustomerRequest'
import { LEDGER_FIELDS, computeLedgerTotals, monthRange } from '../../../lib/ledger'
import { ledgerAuthError } from '../../../lib/ledger-server'

export const runtime = 'nodejs'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request) {
  const authError = await ledgerAuthError(request)
  if (authError) return authError
  const params = new URL(request.url).searchParams
  const range = monthRange(params.get('month'))
  if (!range) {
    return Response.json({ success: false, message: 'month phải dạng YYYY-MM.' }, { status: 400 })
  }
  const basis = params.get('basis') === 'shipDate' ? 'shipDate' : 'orderDate'
  try {
    const orders = await CustomerRequest.find({
      deletedAt: null,
      [basis]: { $gte: range.start, $lt: range.end },
    })
      .select(`${LEDGER_FIELDS} -_id`)
      .sort({ [basis]: 1, createdAt: 1 })
      .limit(3000)
      .lean()
    return Response.json({ success: true, basis, data: orders, totals: computeLedgerTotals(orders) }, { headers: NO_STORE })
  } catch (error) {
    console.error('Ledger failed', error)
    return Response.json({ success: false, message: 'Không tải được sổ đơn.' }, { status: 500 })
  }
}
