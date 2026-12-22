import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { importCustomRequestsBulkApi } from '../../../api/customRequestsApi'
import { useDialog } from '../../../context/DialogContext'
import { stockConfirmationMessage } from '../../../utils/stockConfirmation'
import { parseOrderSheetFromFile } from '../../../utils/parseOrderSheet'
import { ledgerMoney } from '../../../../lib/ledger'
import { Badge, Button, Card, CardHeader, EmptyState, MoneyText, Table, Tabs, Td, Th, Tr } from '../../../components/ui'
import MaterialIcon from '../../../components/common/MaterialIcon'
import AdminPageHeader from '../components/AdminPageHeader'
import ImportProgressModal from '../components/ImportProgressModal'

const IMPORT_CHUNK_SIZE = 20
const PREVIEW_PAGE_SIZE = 25
const sheetOf = (order) => order.sheetName || 'Sheet1'

/** Gom cảnh báo theo dòng (STT). Parser trả chuỗi "STT 5 (Tên): …"; chuỗi lạ vào nhóm "Khác". */
function groupWarnings(list) {
  const groups = new Map()
  list.forEach((item) => {
    const text = String(item?.message ?? item)
    const key = /^(?:Bỏ dòng )?(STT \S+)/.exec(text)?.[1] || 'Khác'
    groups.set(key, [...(groups.get(key) || []), text])
  })
  return [...groups.entries()]
}

function WarningList({ title, tone, items }) {
  if (!items.length) return null
  const boxClass = tone === 'danger' ? 'border-danger/30 bg-danger-soft text-danger' : 'border-warning/30 bg-warning-soft text-warning'
  return (
    <details className={`rounded-xl border px-4 py-3 text-sm ${boxClass}`} open={items.length <= 8}>
      <summary className="cursor-pointer font-semibold">{title} ({items.length})</summary>
      <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-xs text-on-surface">
        {groupWarnings(items).map(([key, messages]) => (
          <li key={key} className="flex gap-2">
            <Badge tone={tone === 'danger' ? 'danger' : 'warning'} className="shrink-0">{key}</Badge>
            <span className="min-w-0">{messages.join(' · ')}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function ImportOrdersPage() {
  const { confirm } = useDialog()
  const [orders, setOrders] = useState([])
  const importKey = useRef(crypto.randomUUID())
  const [parseErrors, setParseErrors] = useState([])
  const [parseWarnings, setParseWarnings] = useState([])
  const [meta, setMeta] = useState(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [isParsing, setIsParsing] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [result, setResult] = useState(null)
  const [progress, setProgress] = useState(null)
  const [activeSheet, setActiveSheet] = useState('')
  const [selectedSheets, setSelectedSheets] = useState(() => new Set())
  const [previewPage, setPreviewPage] = useState(1)

  const sheetTabs = useMemo(() => {
    const counts = new Map()
    orders.forEach((order) => counts.set(sheetOf(order), (counts.get(sheetOf(order)) || 0) + 1))
    return [...counts.entries()].map(([name, count]) => ({ name, count }))
  }, [orders])

  const selectedOrders = useMemo(() => orders.filter((order) => selectedSheets.has(sheetOf(order))), [orders, selectedSheets])
  const selectedCount = selectedOrders.length
  const activeSheetName = sheetTabs.some((tab) => tab.name === activeSheet) ? activeSheet : sheetTabs[0]?.name || ''
  const sheetOrders = useMemo(() => orders.filter((order) => sheetOf(order) === activeSheetName), [orders, activeSheetName])
  const totalPages = Math.max(1, Math.ceil(sheetOrders.length / PREVIEW_PAGE_SIZE))
  const safePage = Math.min(previewPage, totalPages)
  const previewRows = useMemo(
    () => sheetOrders.slice((safePage - 1) * PREVIEW_PAGE_SIZE, safePage * PREVIEW_PAGE_SIZE),
    [sheetOrders, safePage],
  )
  const previewRefunds = useMemo(() => selectedOrders.filter((order) => ledgerMoney(order).codAmount < 0).length, [selectedOrders])

  useEffect(() => setPreviewPage(1), [activeSheetName])

  function toggleSheet(name) {
    importKey.current = crypto.randomUUID() // đổi tập đơn ⇒ đổi idempotency key
    setSelectedSheets((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const handleFile = useCallback(async (file) => {
    if (!file) return
    setError('')
    setResult(null)
    setIsParsing(true)
    setFileName(file.name)
    setActiveSheet('')
    setPreviewPage(1)
    try {
      const parsed = await parseOrderSheetFromFile(file)
      const list = parsed.orders || []
      setOrders(list)
      setSelectedSheets(new Set(list.map(sheetOf)))
      importKey.current = crypto.randomUUID()
      setParseErrors(parsed.errors || [])
      setParseWarnings(parsed.warnings || [])
      setMeta(parsed.meta || null)
      if (!list.length) {
        setError(
          parsed.errors?.[0] ||
            'Không đọc được đơn nào. Hãy dùng file Excel xuất từ Quản lý đơn, hoặc sheet cùng cột (Ngày đặt, Thời gian ship, Note đơn, Mã hóa đơn).',
        )
      }
    } catch (err) {
      setOrders([])
      setParseErrors([])
      setParseWarnings([])
      setMeta(null)
      setError(err.message || 'Không đọc được file.')
    } finally {
      setIsParsing(false)
    }
  }, [])

  async function handleImport() {
    if (!selectedOrders.length) return
    const total = selectedOrders.length
    setError('')
    setIsImporting(true)
    setResult(null)
    setProgress({
      total,
      done: 0,
      createdCount: 0,
      errorCount: 0,
      phase: 'importing',
      currentLabel: `Chuẩn bị import ${total} đơn…`,
    })

    const aggregated = {
      createdCount: 0,
      errorCount: 0,
      errors: [],
    }

    try {
      for (let offset = 0; offset < total; offset += IMPORT_CHUNK_SIZE) {
        const chunk = selectedOrders.slice(offset, offset + IMPORT_CHUNK_SIZE)
        const from = offset + 1
        const to = offset + chunk.length
        setProgress((prev) => ({
          ...prev,
          phase: 'importing',
          currentLabel: `Đang import đơn ${from}–${to} / ${total}…`,
        }))

        let payload
        try {
          payload = await importCustomRequestsBulkApi({ orders: chunk, idempotencyKey: `${importKey.current}:${offset}` })
        } catch (stockError) {
          if (stockError.code !== 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED') throw stockError
          const approved = await confirm({
            title: 'Xác nhận đơn hàng âm kho',
            message: stockConfirmationMessage(stockError.shortages, 'nhập các đơn này'),
            confirmLabel: 'Vẫn nhập đơn',
            cancelLabel: 'Dừng nhập',
          })
          if (!approved) {
            setProgress(null)
            if (aggregated.createdCount > 0 || aggregated.errorCount > 0) setResult(aggregated)
            return
          }
          payload = await importCustomRequestsBulkApi({ orders: chunk, confirmNegativeStock: true, idempotencyKey: `${importKey.current}:${offset}` })
        }
        const data = payload.data || {}
        aggregated.createdCount += Number(data.createdCount) || 0
        aggregated.errorCount += Number(data.errorCount) || 0
        if (Array.isArray(data.errors) && data.errors.length) {
          aggregated.errors.push(...data.errors)
        }

        setProgress({
          total,
          done: to,
          createdCount: aggregated.createdCount,
          errorCount: aggregated.errorCount,
          phase: 'importing',
          currentLabel: `Đã xong ${to}/${total} đơn`,
        })
      }

      setProgress((prev) => ({
        ...prev,
        done: total,
        phase: 'done',
        currentLabel: `Thành công ${aggregated.createdCount} đơn`,
      }))
      setResult(aggregated)
      if (aggregated.errorCount === 0) importKey.current = crypto.randomUUID()
      if (aggregated.createdCount > 0) {
        setOrders((prev) => prev.filter((order) => !selectedSheets.has(sheetOf(order))))
        setPreviewPage(1)
      }

      window.setTimeout(() => setProgress(null), 900)
    } catch (err) {
      setProgress((prev) => ({
        ...(prev || { total, done: 0, createdCount: 0, errorCount: 0 }),
        phase: 'error',
        currentLabel: err.message || 'Import thất bại.',
      }))
      setError(err.message || 'Import thất bại.')
      if (aggregated.createdCount > 0 || aggregated.errorCount > 0) {
        setResult(aggregated)
      }
      window.setTimeout(() => setProgress(null), 1600)
    } finally {
      setIsImporting(false)
    }
  }

  function clearPreview() {
    setOrders([])
    setParseErrors([])
    setParseWarnings([])
    setMeta(null)
    setFileName('')
    setResult(null)
    setActiveSheet('')
    setSelectedSheets(new Set())
    setPreviewPage(1)
  }

  const importButton = (
    <Button loading={isImporting} disabled={!selectedCount} onClick={() => void handleImport()}>
      {isImporting ? 'Đang import…' : `Import ${selectedCount} đơn`}
    </Button>
  )

  return (
    <div className="pb-[calc(var(--admin-bottom-nav-offset)+1rem)] lg:pb-8">
      <AdminPageHeader
        title="Import đơn từ Sheet"
        subtitle="Nhập Excel/CSV theo cột sổ ĐƠN HÀNG QOA (Ngày đặt, Ngày cần, Thời gian ship, Note SP, Note đơn, Mã hóa đơn)."
        actions={
          <>
            <Button as={Link} to="/admin/manage" variant="ghost" size="sm" icon="arrow_back">Đơn hàng</Button>
            {orders.length > 0 ? importButton : null}
          </>
        }
      />

      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 lg:px-8">
        <Card>
          <CardHeader title="1. Chọn file" subtitle="File → Tải xuống → Microsoft Excel (.xlsx) nếu dùng Google Sheet. CSV UTF-8 cũng được, không dùng PDF." />
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface-container-low px-4 py-8 text-center transition hover:border-primary/40">
            <MaterialIcon name="upload_file" className="text-3xl text-primary" />
            <span className="text-sm font-semibold text-on-surface">{isParsing ? 'Đang đọc file…' : 'Chọn file .xlsx / .xls / .csv'}</span>
            <span className="text-xs text-on-surface-variant">{fileName || 'Tối đa ~300 đơn / lần'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={isParsing || isImporting}
              onChange={(event) => {
                void handleFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>
          {meta ? (
            <p className="mt-2 text-center text-xs text-on-surface-variant">
              Nhận {orders.length} đơn từ {sheetTabs.length} sheet
            </p>
          ) : null}
        </Card>

        {error ? <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error}</p> : null}
        <WarningList title="Dòng bị bỏ qua" tone="danger" items={parseErrors} />
        <WarningList title="Cảnh báo khi đọc" tone="warning" items={parseWarnings} />

        {result ? (
          <div className="rounded-xl border border-success/30 bg-success-soft px-4 py-3 text-sm text-success">
            <p className="font-semibold">
              Đã import {result.createdCount} đơn{result.errorCount ? ` · lỗi ${result.errorCount}` : ''}.
            </p>
            {result.errors?.length ? (
              <ul className="mt-1 max-h-28 list-disc overflow-y-auto pl-5 text-xs text-on-surface">
                {result.errors.map((item) => (
                  <li key={`${item.row}-${item.message}`}>Dòng {item.row}: {item.message}</li>
                ))}
              </ul>
            ) : null}
            <Link to="/admin/ledger" className="mt-2 inline-flex text-xs font-semibold underline">Xem Sổ đơn tháng</Link>
          </div>
        ) : null}

        {orders.length > 0 ? (
          <>
            <Card>
              <CardHeader title="2. Chọn sheet để import" subtitle={`${selectedCount}/${orders.length} đơn được chọn${previewRefunds ? ` · ${previewRefunds} đơn COD âm (hoàn khách)` : ''}`} />
              <div className="flex flex-wrap gap-2">
                {sheetTabs.map((tab) => (
                  <label key={tab.name} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-container-lowest px-3 text-sm">
                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={selectedSheets.has(tab.name)} onChange={() => toggleSheet(tab.name)} disabled={isImporting} />
                    {tab.name} <span className="text-on-surface-variant">({tab.count})</span>
                  </label>
                ))}
              </div>
            </Card>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-on-surface">3. Xem trước</h3>
              <p className="text-xs text-on-surface-variant">Tiền cọc trong file sẽ tạo phiếu thu. Mã hóa đơn trùng sẽ bị từ chối.</p>
              <Tabs
                label="Sheet xem trước"
                value={activeSheetName}
                onChange={setActiveSheet}
                items={sheetTabs.map((tab) => ({ value: tab.name, label: tab.name, count: tab.count }))}
              />
              <Table dense maxHeight="min(55vh, 32rem)">
                <thead>
                  <tr>
                    <Th>#</Th>
                    <Th>Mã</Th>
                    <Th>KH</Th>
                    <Th>SĐT</Th>
                    <Th>Ship</Th>
                    <Th>SP</Th>
                    <Th numeric>Tổng đơn</Th>
                    <Th numeric>Cọc</Th>
                    <Th numeric>COD</Th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((order, index) => {
                    const money = ledgerMoney(order)
                    return (
                      <Tr key={`${activeSheetName}-${order.rowLabel}-${index}`}>
                        <Td className="text-on-surface-variant">{order.rowLabel}</Td>
                        <Td className="whitespace-nowrap font-mono text-xs">{order.invoiceCode || '—'}</Td>
                        <Td className="max-w-[10rem] truncate font-medium">{order.customerName}</Td>
                        <Td className="whitespace-nowrap text-on-surface-variant">{order.customerPhone || '—'}</Td>
                        <Td className="whitespace-nowrap text-on-surface-variant">{order.shipDate || order.deliveryTimeSlot || order.deliveryDate || '—'}</Td>
                        <Td className="max-w-[14rem] truncate text-on-surface-variant">
                          {(order.items || []).map((item) => `${item.productName}${item.note ? ` (${item.note})` : ''}`).join(', ') || '—'}
                        </Td>
                        <Td numeric><MoneyText value={money.orderTotal} /></Td>
                        <Td numeric><MoneyText value={money.deposit} /></Td>
                        <Td numeric>
                          <MoneyText value={money.codAmount} />
                          {money.codAmount < 0 ? <div className="text-[11px] font-medium text-danger">Hoàn khách</div> : null}
                        </Td>
                      </Tr>
                    )
                  })}
                </tbody>
              </Table>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-on-surface-variant">
                  {sheetOrders.length ? `${(safePage - 1) * PREVIEW_PAGE_SIZE + 1}–${Math.min(safePage * PREVIEW_PAGE_SIZE, sheetOrders.length)}` : 0} / {sheetOrders.length} đơn · trang {safePage}/{totalPages}
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" disabled={safePage <= 1} onClick={() => setPreviewPage(safePage - 1)}>Trước</Button>
                  <Button variant="secondary" size="sm" disabled={safePage >= totalPages} onClick={() => setPreviewPage(safePage + 1)}>Sau</Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" onClick={clearPreview} disabled={isImporting}>Xóa preview</Button>
              {importButton}
            </div>
          </>
        ) : !error && !result ? (
          <EmptyState icon="table_view" title="Chưa có file" description="Chọn file Excel để xem trước các đơn trước khi import." />
        ) : null}
      </div>

      <ImportProgressModal
        open={Boolean(progress)}
        total={progress?.total || 0}
        done={progress?.done || 0}
        createdCount={progress?.createdCount || 0}
        errorCount={progress?.errorCount || 0}
        phase={progress?.phase || 'importing'}
        currentLabel={progress?.currentLabel || ''}
      />
    </div>
  )
}

export default ImportOrdersPage
