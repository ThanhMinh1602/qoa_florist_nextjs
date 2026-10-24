import { backupAuthorizationError } from '../../../../lib/backup/auth'
import { backupClient, sourceDatabase } from '../../../../lib/backup/connections'
import { runDailySnapshot } from '../../../../lib/backup/snapshot'

export const runtime = 'nodejs'

export async function POST(request) {
  const authorizationError = await backupAuthorizationError(request)
  if (authorizationError) return authorizationError
  try {
    const result = await runDailySnapshot({ sourceDb: await sourceDatabase(), backupClient: await backupClient(), force: true })
    return Response.json({ success: true, data: result }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Manual MongoDB backup failed', error)
    return Response.json({ success: false, message: error.message || 'Sao lưu database thất bại.' }, { status: 500 })
  }
}
