import { useEffect, useMemo, useState } from 'react'
import { Button, Modal, Tabs } from '../../../components/ui'
import {
  downloadAllOrdersExcel,
  downloadOrdersExcel,
  filterOrdersByMonth,
  listOrderMonths,
} from '../../../utils/exportOrdersExcel'

function ExportOrdersExcelModal({ open, orders = [], onClose }) {

  const months = useMemo(() => listOrderMonths(orders), [orders])
  const now = useMemo(() => new Date(), [])
  const [mode, setMode] = useState('month') // month | all
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [error, setError] = useState('')
  const [isExporting, setIsExporting] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setMode('month')
    if (months[0]) {
      setYear(months[0].year)
      setMonth(months[0].month)
    } else {
      const today = new Date()
      setYear(today.getFullYear())
      setMonth(today.getMonth() + 1)
    }
  }, [open, months])

  const monthCount = useMemo(
    () => filterOrdersByMonth(orders, year, month).length,
    [orders, year, month],
  )
  const allCount = orders.length
  const exportCount = mode === 'all' ? allCount : monthCount

  const yearOptions = useMemo(() => {
    const set = new Set(months.map((item) => item.year))
    set.add(now.getFullYear())
    return Array.from(set).sort((a, b) => b - a)
  }, [months, now])

  if (!open) return null

  async function handleExport() {
    setError('')
    setIsExporting(true)
    try {
      const result =
        mode === 'all'
          ? await downloadAllOrdersExcel({ orders })
          : await downloadOrdersExcel({ orders, year, month })
      onClose?.(result)
    } catch (err) {
      setError(err.message || 'Không xuất được file.')
    } finally {
      setIsExporting(false)
    }
  }

  const footer = (
    <>
      <Button variant="secondary" onClick={onClose}>
        Hủy
      </Button>
      <Button icon="download" disabled={exportCount === 0} loading={isExporting} onClick={() => void handleExport()}>
        {isExporting ? 'Đang xuất…' : mode === 'all' ? `Tải toàn bộ (${allCount})` : 'Tải Excel'}
      </Button>
    </>
  )

  return (
    <Modal open={open} onClose={onClose} title="Xuất Excel đơn hàng" description="Xuất theo tháng hoặc toàn bộ dữ liệu." footer={footer}>
      <div>
        <Tabs
          variant="segmented"
          label="Phạm vi xuất"
          value={mode}
          onChange={(next) => {
            setMode(next)
            setError('')
          }}
          items={[
            { value: 'month', label: 'Theo tháng' },
            { value: 'all', label: 'Toàn bộ' },
          ]}
        />

        {mode === 'month' ? (
          <>
            {months.length > 0 ? (
              <div className="mt-4">
                <p className="mb-2 text-[13px] font-medium text-on-surface-variant">Tháng có đơn</p>
                <div className="flex flex-wrap gap-1.5">
                  {months.map((item) => {
                    const active = item.year === year && item.month === month
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setYear(item.year)
                          setMonth(item.month)
                          setError('')
                        }}
                        className={[
                          'min-h-9 rounded-full px-3 text-[13px] font-medium transition',
                          active
                            ? 'bg-primary text-on-primary'
                            : 'border border-line bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low',
                        ].join(' ')}
                      >
                        {item.label}
                        <span className="ml-1 opacity-80">({item.count})</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-[13px] font-medium text-on-surface-variant">
                Tháng
                <select
                  value={month}
                  onChange={(event) => {
                    setMonth(Number(event.target.value))
                    setError('')
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
                >
                  {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                    <option key={value} value={value}>
                      Tháng {value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[13px] font-medium text-on-surface-variant">
                Năm
                <select
                  value={year}
                  onChange={(event) => {
                    setYear(Number(event.target.value))
                    setError('')
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/12"
                >
                  {yearOptions.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <p className="mt-3 text-sm text-on-surface-variant">
              Sẽ xuất{' '}
              <span className="font-semibold text-on-surface">{monthCount}</span> đơn · Tháng {month}/
              {year}
            </p>
          </>
        ) : (
          <div className="mt-4 rounded-xl bg-surface-container-low px-3 py-3">
            <p className="text-sm text-on-surface">
              Xuất{' '}
              <span className="font-semibold">{allCount}</span> đơn toàn hệ thống
            </p>
            <p className="mt-1 text-xs text-on-surface-variant">
              File gồm tab <strong className="font-medium text-on-surface">Tất cả</strong>
              {months.length > 0
                ? ` + ${months.length} tab theo tháng`
                : ''}
              .
            </p>
          </div>
        )}

        {error ? (
          <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}

export default ExportOrdersExcelModal
