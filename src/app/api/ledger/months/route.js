import { CustomerRequest } from '../../../../legacy-api/models/CustomerRequest'
import { ledgerAuthError } from '../../../../lib/ledger-server'

export const runtime = 'nodejs'

export async function GET(request) {
  const authError = await ledgerAuthError(request)
  if (authError) return authError
  const basis = new URL(request.url).searchParams.get('basis') === 'shipDate' ? 'shipDate' : 'orderDate'
  try {
    const rows = await CustomerRequest.aggregate([
      { $match: { deletedAt: null, [basis]: { $type: 'date' } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: `$${basis}`, timezone: 'Asia/Ho_Chi_Minh' } }, count: { $sum: 1 } } },
      { $sort: { _id: -1 } },
    ])
    return Response.json(
      { success: true, data: rows.map((r) => ({ month: r._id, count: r.count })) },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('Ledger months failed', error)
    return Response.json({ success: false, message: 'Không tải được danh sách tháng.' }, { status: 500 })
  }
}
