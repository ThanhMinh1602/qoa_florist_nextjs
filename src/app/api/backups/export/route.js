import { createReadStream } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { backupAuthorizationError } from '../../../../lib/backup/auth'
import { sourceDatabase } from '../../../../lib/backup/connections'
import { writeExcelBackup } from '../../../../lib/backup/export-excel'
import { localDateKey } from '../../../../lib/backup/snapshot'

export const runtime = 'nodejs'

export async function GET(request) {
  const authorizationError = await backupAuthorizationError(request)
  if (authorizationError) return authorizationError
  const path = join(tmpdir(), `qoa-backup-${randomUUID()}.xlsx`)
  try {
    await writeExcelBackup(await sourceDatabase(), path)
    const stream = createReadStream(path)
    stream.on('close', () => { void unlink(path).catch(() => {}) })
    return new Response(Readable.toWeb(stream), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="qoa-data-${localDateKey()}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    await unlink(path).catch(() => {})
    console.error('Excel backup export failed', error)
    return Response.json({ success: false, message: error.message || 'Không xuất được file Excel.' }, { status: 500 })
  }
}
