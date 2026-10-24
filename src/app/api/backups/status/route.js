import { backupAuthorizationError } from '../../../../lib/backup/auth'
import { backupClient } from '../../../../lib/backup/connections'
import { latestSnapshot } from '../../../../lib/backup/snapshot'

export const runtime = 'nodejs'

export async function GET(request) {
  const authorizationError = await backupAuthorizationError(request)
  if (authorizationError) return authorizationError
  if (!process.env.MONGODB_URI_BACKUP) {
    return Response.json({ success: true, configured: false, data: null }, { headers: { 'Cache-Control': 'no-store' } })
  }
  try {
    const run = await latestSnapshot(await backupClient())
    return Response.json({ success: true, configured: true, data: run }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Backup status failed', error)
    return Response.json({ success: false, message: 'Không kết nối được database dự phòng.' }, { status: 503 })
  }
}
