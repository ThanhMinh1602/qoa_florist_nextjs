import { backupAuthorizationError } from '../../../../lib/backup/auth'
import { sourceDatabase } from '../../../../lib/backup/connections'
import { backupPreview, importExcelBackup, MAX_BACKUP_FILE_BYTES, parseExcelBackup } from '../../../../lib/backup/import-excel'

export const runtime = 'nodejs'

export async function POST(request) {
  const authorizationError = await backupAuthorizationError(request)
  if (authorizationError) return authorizationError
  const mode = new URL(request.url).searchParams.get('mode')
  if (mode !== 'preview' && mode !== 'restore') {
    return Response.json({ success: false, message: 'Chế độ import không hợp lệ.' }, { status: 400 })
  }
  if (Number(request.headers.get('content-length')) > MAX_BACKUP_FILE_BYTES) {
    return Response.json({ success: false, message: 'File backup vượt quá 50 MB.' }, { status: 413 })
  }
  try {
    const bytes = Buffer.from(await request.arrayBuffer())
    if (bytes.length > MAX_BACKUP_FILE_BYTES) {
      return Response.json({ success: false, message: 'File backup vượt quá 50 MB.' }, { status: 413 })
    }
    const plan = await parseExcelBackup(bytes)
    if (mode === 'preview') {
      return Response.json({ success: true, data: backupPreview(plan) }, { headers: { 'Cache-Control': 'no-store' } })
    }
    const expectedDigest = request.headers.get('x-backup-digest') || ''
    if (!expectedDigest || expectedDigest !== plan.digest) {
      return Response.json({ success: false, message: 'File đã thay đổi sau khi xem trước. Vui lòng xem trước lại.' }, { status: 409 })
    }
    const result = await importExcelBackup(await sourceDatabase(), plan)
    return Response.json({ success: true, data: result }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const invalidFile = error.message?.startsWith('File backup không hợp lệ:')
    if (!invalidFile) console.error('Excel backup import failed', error)
    return Response.json(
      { success: false, message: invalidFile ? error.message : 'Không khôi phục được dữ liệu. Hãy kiểm tra database trước khi thử lại.' },
      { status: invalidFile ? 400 : 500, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
