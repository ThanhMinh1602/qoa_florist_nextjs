import { useEffect, useRef, useState } from 'react'
import { downloadBackupExcelApi, fetchBackupStatusApi, previewBackupExcelApi, restoreBackupExcelApi, runBackupNowApi } from '../../../../api/backupsApi'
import { useDialog } from '../../../../context/DialogContext'
import SettingsSubpageShell from '../../components/settings/SettingsSubpageShell'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Không rõ'
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date)
}

function SettingsBackupPage() {
  const { confirm } = useDialog()
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const fileInputRef = useRef(null)

  async function refreshStatus() {
    const result = await fetchBackupStatusApi()
    setStatus(result)
  }

  useEffect(() => {
    refreshStatus().catch((err) => setError(err.message || 'Không tải được trạng thái sao lưu.'))
  }, [])

  async function exportExcel() {
    setBusy('excel')
    setError('')
    setMessage('')
    try {
      await downloadBackupExcelApi()
      setMessage('Đã tải file Excel về thiết bị. Hãy cất file ở nơi an toàn vì file chứa toàn bộ dữ liệu.')
    } catch (err) {
      setError(err.message || 'Không xuất được file Excel.')
    } finally {
      setBusy('')
    }
  }

  async function backupNow() {
    setBusy('database')
    setError('')
    setMessage('')
    try {
      const result = await runBackupNowApi()
      setMessage(result.data?.skipped ? 'Một lượt sao lưu khác đang chạy.' : `Đã cập nhật dữ liệu trong ${result.data.databaseName}.`)
      await refreshStatus()
    } catch (err) {
      setError(err.message || 'Sao lưu database thất bại.')
    } finally {
      setBusy('')
    }
  }

  async function previewImport() {
    if (!selectedFile) return
    setBusy('preview')
    setPreview(null)
    setError('')
    setMessage('')
    try {
      setPreview(await previewBackupExcelApi(selectedFile))
    } catch (err) {
      setError(err.message || 'Không xem trước được file backup.')
    } finally {
      setBusy('')
    }
  }

  async function restoreImport() {
    if (!selectedFile || !preview) return
    const approved = await confirm({
      title: 'Khôi phục từ file backup?',
      message: `File có ${preview.totalRows} bản ghi trong ${preview.collections.length} collection. Bản ghi trùng _id sẽ được ghi đè; bản ghi chỉ có trong database hiện tại vẫn được giữ.`,
      confirmLabel: 'Khôi phục dữ liệu',
      variant: 'danger',
    })
    if (!approved) return
    setBusy('restore')
    setError('')
    setMessage('')
    try {
      const result = await restoreBackupExcelApi(selectedFile, preview.digest)
      setMessage(`Đã khôi phục ${result.totalRows} bản ghi từ file Excel. Bản sao MongoDB hằng ngày sẽ nhận dữ liệu này vào lần sao lưu tiếp theo.`)
      setPreview(null)
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (err) {
      setError(err.message || 'Khôi phục dữ liệu thất bại.')
    } finally {
      setBusy('')
    }
  }

  return (
    <SettingsSubpageShell title="Sao lưu dữ liệu" description="Xuất Excel và sao lưu tự động mỗi ngày lúc 00:00 (giờ Việt Nam).">
      <div className="max-w-2xl space-y-5">
        {error ? <p role="alert" className="rounded-xl bg-error-container/50 px-4 py-3 text-sm text-error">{error}</p> : null}
        {message ? <p role="status" className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">{message}</p> : null}
        <section className="rounded-2xl border border-outline-variant/25 p-4 sm:p-5">
          <h3 className="text-base font-semibold text-on-surface">Tải file Excel</h3>
          <p className="mt-1 text-sm text-on-surface-variant">File gồm tất cả collection, mỗi collection một hoặc nhiều sheet. Cột __ejson giữ bản ghi đầy đủ để đối chiếu.</p>
          <button type="button" onClick={exportExcel} disabled={Boolean(busy)} className="btn-primary mt-4 disabled:opacity-60">
            {busy === 'excel' ? 'Đang tạo file…' : 'Backup data ra Excel'}
          </button>
        </section>
        <section className="rounded-2xl border border-outline-variant/25 p-4 sm:p-5">
          <h3 className="text-base font-semibold text-on-surface">Nhập file backup Excel</h3>
          <p className="mt-1 text-sm text-on-surface-variant">Chọn file .xlsx đã xuất từ QOA. Cột __ejson là dữ liệu dùng để khôi phục. File tối đa 50 MB.</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={Boolean(busy)}
            onChange={(event) => {
              setSelectedFile(event.target.files?.[0] || null)
              setPreview(null)
              setError('')
              setMessage('')
            }}
            className="mt-4 block w-full text-sm text-on-surface-variant file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-semibold file:text-primary"
          />
          <button type="button" onClick={previewImport} disabled={Boolean(busy) || !selectedFile} className="btn-glass mt-4 disabled:opacity-60">
            {busy === 'preview' ? 'Đang kiểm tra file…' : 'Xem trước dữ liệu'}
          </button>
          {preview ? (
            <div className="mt-4 rounded-xl bg-surface-container-low p-4 text-sm text-on-surface-variant">
              <p>Database trong file: <strong>{preview.sourceDatabase || 'Không rõ'}</strong></p>
              <p>Ngày xuất: {formatDate(preview.exportedAt)}</p>
              <p>Tổng: {preview.totalRows} bản ghi trong {preview.collections.length} collection.</p>
              <ul className="mt-2 max-h-48 overflow-y-auto text-xs">
                {preview.collections.map((item) => <li key={item.collection}>{item.collection}: {item.rows} bản ghi</li>)}
              </ul>
              <p className="mt-3">Khôi phục sẽ ghi đè bản ghi trùng _id và thêm bản ghi còn thiếu. Các bản ghi khác trong database hiện tại được giữ lại.</p>
              <button type="button" onClick={restoreImport} disabled={Boolean(busy)} className="btn-primary mt-4 disabled:opacity-60">
                {busy === 'restore' ? 'Đang khôi phục…' : 'Xác nhận khôi phục'}
              </button>
            </div>
          ) : null}
        </section>
        <section className="rounded-2xl border border-outline-variant/25 p-4 sm:p-5">
          <h3 className="text-base font-semibold text-on-surface">Database dự phòng</h3>
          <p className="mt-1 text-sm text-on-surface-variant">Mỗi ngày dữ liệu được ghi đè trong một database duy nhất từ MONGODB_URI_BACKUP. Nút bên dưới cũng cập nhật ngay database đó.</p>
          {status ? (
            <div className="mt-3 text-sm text-on-surface-variant">
              {!status.configured ? 'Chưa cấu hình MONGODB_URI_BACKUP.' : status.data ? (
                <><p>Lần gần nhất: {formatDate(status.data.status === 'complete' ? status.data.completedAt : status.data.startedAt)} · {status.data.status === 'complete' ? 'Thành công' : status.data.status === 'running' ? 'Đang chạy' : 'Thất bại'}</p><p>Database: {status.data.databaseName}</p></>
              ) : 'Chưa có bản sao nào.'}
            </div>
          ) : <p className="mt-3 text-sm text-on-surface-variant">Đang tải trạng thái…</p>}
          <button type="button" onClick={backupNow} disabled={Boolean(busy) || !status?.configured} className="btn-glass mt-4 disabled:opacity-60">
            {busy === 'database' ? 'Đang sao lưu…' : 'Cập nhật DB backup ngay'}
          </button>
        </section>
      </div>
    </SettingsSubpageShell>
  )
}

export default SettingsBackupPage
