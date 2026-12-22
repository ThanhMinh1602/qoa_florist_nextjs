import { isValidElement, useEffect, useMemo, useRef, useState } from 'react'
import MaterialIcon from '../common/MaterialIcon'
import Button from './Button'
import DropdownMenu from './DropdownMenu'
import EmptyState from './EmptyState'
import IconButton from './IconButton'
import Segmented from './Segmented'
import Skeleton from './Skeleton'
import { cx } from './cx'

const DENSITY_OPTIONS = [
  { value: 'comfortable', icon: 'density_medium', ariaLabel: 'Thoáng' },
  { value: 'compact', icon: 'density_small', ariaLabel: 'Gọn' },
]
const ROW_HEIGHT = { comfortable: 'h-11', compact: 'h-[34px]' }
const CHECK_COL = 40

function readPrefs(id) {
  if (!id || typeof localStorage === 'undefined') return {}
  try {
    return JSON.parse(localStorage.getItem(`qoa.table.${id}`) || '{}') || {}
  } catch {
    return {}
  }
}

/** Cột ẩn + mật độ, lưu theo `id` bảng trong localStorage */
function useTablePrefs(id, columns, defaultDensity) {
  const [prefs, setPrefs] = useState(() => {
    const saved = readPrefs(id)
    return {
      hidden: Array.isArray(saved.hidden) ? saved.hidden : columns.filter((column) => column.defaultHidden).map((column) => column.key),
      density: saved.density === 'compact' || saved.density === 'comfortable' ? saved.density : defaultDensity,
    }
  })
  useEffect(() => {
    if (!id) return
    try {
      localStorage.setItem(`qoa.table.${id}`, JSON.stringify(prefs))
    } catch {
      // không lưu được thì thôi — chỉ là tuỳ chọn hiển thị
    }
  }, [id, prefs])
  return [prefs, setPrefs]
}

function compareValues(a, b) {
  const emptyA = a === null || a === undefined || a === ''
  const emptyB = b === null || b === undefined || b === ''
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a instanceof Date || b instanceof Date) return new Date(a) - new Date(b)
  return String(a).localeCompare(String(b), 'vi', { numeric: true, sensitivity: 'base' })
}

function keyOf(row, rowKey) {
  return typeof rowKey === 'function' ? rowKey(row) : row[rowKey]
}

/**
 * Bảng dữ liệu đầy đủ cho trang danh sách admin. Xem README → DataTable.
 *
 *   <DataTable id="orders" label="Danh sách đơn" rows={orders} rowKey="id" loading={isLoading}
 *     columns={[
 *       { key: 'invoiceCode', header: 'Mã đơn', width: 120, sortable: true, hideable: false },
 *       { key: 'customerName', header: 'Khách', render: (o) => <b>{o.customerName}</b>, sortable: true },
 *       { key: 'total', header: 'Tổng', numeric: true, render: (o) => <MoneyText value={o.total} />, sortable: true },
 *     ]}
 *     selectable selectedKeys={selected} onSelectionChange={setSelected}
 *     bulkActions={(rows) => <Button size="sm" variant="secondary">In tem ({rows.length})</Button>}
 *     onRowOpen={(o) => navigate(`/admin/orders/${o.id}`)} stickyFirstColumn maxHeight="calc(100dvh - 12rem)" />
 *
 * Sắp xếp: không truyền onSortChange → sắp xếp tại client (sortValue(row) hoặc row[key]); có → server (controlled `sort`).
 * Bàn phím (focus vào bảng): j/↓ k/↑ di chuyển · Enter mở · x/Space chọn · Shift+click chọn dải · Esc bỏ chọn.
 */
function DataTable({
  id,
  label,
  columns,
  rows = [],
  rowKey = 'id',
  loading = false,
  empty,
  onRowOpen,
  selectable = false,
  selectedKeys,
  onSelectionChange,
  sort: sortProp,
  onSortChange,
  defaultSort = null,
  stickyFirstColumn = false,
  maxHeight,
  defaultDensity = 'comfortable',
  toolbar,
  bulkActions,
  showControls = true,
  rowClassName,
  className,
}) {
  const containerRef = useRef(null)
  const headerCheckRef = useRef(null)
  const lastClickedRef = useRef(null)
  const [prefs, setPrefs] = useTablePrefs(id, columns, defaultDensity)
  const [innerSort, setInnerSort] = useState(defaultSort)
  const [innerSelected, setInnerSelected] = useState([])
  const [active, setActive] = useState(-1)

  const sort = onSortChange ? sortProp : innerSort
  const selected = selectedKeys ?? innerSelected
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const setSelected = (next) => (onSelectionChange ? onSelectionChange(next) : setInnerSelected(next))

  const visibleColumns = columns.filter((column) => !prefs.hidden.includes(column.key))
  const hideableColumns = columns.filter((column) => column.hideable !== false)
  const density = prefs.density

  const sortedRows = useMemo(() => {
    if (onSortChange || !sort?.key) return rows
    const column = columns.find((item) => item.key === sort.key)
    if (!column) return rows
    const valueOf = column.sortValue || ((row) => row[column.key])
    const factor = sort.dir === 'desc' ? -1 : 1
    return [...rows].sort((a, b) => factor * compareValues(valueOf(a), valueOf(b)))
  }, [rows, columns, sort, onSortChange])

  const rowKeys = useMemo(() => sortedRows.map((row) => keyOf(row, rowKey)), [sortedRows, rowKey])
  const selectedCount = rowKeys.filter((key) => selectedSet.has(key)).length
  const allSelected = rowKeys.length > 0 && selectedCount === rowKeys.length

  useEffect(() => {
    if (headerCheckRef.current) headerCheckRef.current.indeterminate = selectedCount > 0 && !allSelected
  }, [selectedCount, allSelected])

  useEffect(() => {
    if (active >= sortedRows.length) setActive(sortedRows.length - 1)
  }, [sortedRows.length, active])

  useEffect(() => {
    if (active < 0) return
    containerRef.current?.querySelector(`tbody tr[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function toggleSort(column) {
    const next =
      sort?.key !== column.key ? { key: column.key, dir: column.numeric ? 'desc' : 'asc' } : sort.dir === (column.numeric ? 'desc' : 'asc') ? { key: column.key, dir: column.numeric ? 'asc' : 'desc' } : null
    if (onSortChange) onSortChange(next)
    else setInnerSort(next)
  }

  function toggleRow(index, { range = false } = {}) {
    const key = rowKeys[index]
    const willSelect = !selectedSet.has(key)
    const next = new Set(selectedSet)
    const from = range && lastClickedRef.current !== null ? Math.min(lastClickedRef.current, index) : index
    const to = range && lastClickedRef.current !== null ? Math.max(lastClickedRef.current, index) : index
    for (let i = from; i <= to; i += 1) {
      if (willSelect) next.add(rowKeys[i])
      else next.delete(rowKeys[i])
    }
    lastClickedRef.current = index
    setSelected([...next])
  }

  function toggleAll() {
    const visible = new Set(rowKeys)
    setSelected(allSelected ? selected.filter((key) => !visible.has(key)) : [...new Set([...selected, ...rowKeys])])
  }

  function onKeyDown(event) {
    if (event.target.closest('input, textarea, select, [contenteditable="true"], [role="menu"]')) return
    // Enter/Space trên nút, link trong dòng (vd menu ⋯) để phần tử đó tự xử lý, không mở/chọn dòng.
    if ((event.key === 'Enter' || event.key === ' ') && event.target.closest('button, a, [role="button"]')) return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const last = sortedRows.length - 1
    if (last < 0) return
    const { key } = event
    if (key === 'j' || key === 'ArrowDown') setActive((index) => Math.min(last, index + 1))
    else if (key === 'k' || key === 'ArrowUp') setActive((index) => Math.max(0, index - 1))
    else if (key === 'Home') setActive(0)
    else if (key === 'End') setActive(last)
    else if (key === 'Enter' && active >= 0 && onRowOpen) onRowOpen(sortedRows[active])
    else if ((key === 'x' || key === ' ') && selectable && active >= 0) toggleRow(active, { range: event.shiftKey })
    else if (key === 'Escape' && selectable && selected.length) setSelected([])
    else return
    event.preventDefault()
  }

  const selectedRows = sortedRows.filter((row) => selectedSet.has(keyOf(row, rowKey)))
  const stickyLeft = selectable ? CHECK_COL : 0
  const colCount = visibleColumns.length + (selectable ? 1 : 0)
  const emptyNode = isValidElement(empty) ? empty : <EmptyState icon={empty?.icon || 'inbox'} title={empty?.title || 'Chưa có dữ liệu'} description={empty?.description} action={empty?.action} />

  const columnMenu = [
    { type: 'label', label: 'Cột hiển thị' },
    ...hideableColumns.map((column) => ({
      type: 'checkbox',
      id: column.key,
      label: column.menuLabel || (typeof column.header === 'string' ? column.header : column.key),
      checked: !prefs.hidden.includes(column.key),
      onSelect: () =>
        setPrefs((prev) => ({
          ...prev,
          hidden: prev.hidden.includes(column.key) ? prev.hidden.filter((key) => key !== column.key) : [...prev.hidden, column.key],
        })),
    })),
    { type: 'separator' },
    { label: 'Hiện tất cả', icon: 'visibility', onSelect: () => setPrefs((prev) => ({ ...prev, hidden: [] })) },
  ]

  return (
    <div className={cx('flex min-h-0 flex-col gap-2', className)}>
      {showControls || toolbar || selectedCount ? (
        <div className="flex min-h-9 flex-wrap items-center gap-2">
          {selectable && selectedCount ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span className="text-body font-medium text-on-surface">
                Đã chọn <span className="font-num">{selectedCount}</span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Bỏ chọn</Button>
              {bulkActions ? <div className="flex flex-wrap items-center gap-2">{bulkActions(selectedRows)}</div> : null}
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
          )}
          {showControls ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <Segmented size="sm" label="Mật độ dòng" options={DENSITY_OPTIONS} value={density} onChange={(value) => setPrefs((prev) => ({ ...prev, density: value }))} />
              {hideableColumns.length ? (
                <DropdownMenu
                  label="Cột hiển thị"
                  align="end"
                  items={columnMenu}
                  trigger={(props) => <IconButton icon="view_column" label="Chọn cột hiển thị" variant="secondary" size="sm" {...props} />}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        ref={containerRef}
        role="region"
        aria-label={label}
        aria-busy={loading || undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={(event) => event.target === event.currentTarget && active < 0 && sortedRows.length && setActive(0)}
        data-scroll-lock-scrollable
        style={maxHeight ? { maxHeight } : undefined}
        className="relative min-h-0 overflow-auto rounded-panel border border-line bg-surface-container-lowest [-webkit-overflow-scrolling:touch]"
      >
        <table className={cx('w-full border-separate border-spacing-0 text-left text-on-surface', density === 'compact' ? 'text-dense' : 'text-body')}>
          <thead>
            <tr>
              {selectable ? (
                <th scope="col" className="sticky left-0 top-0 z-30 h-9 border-b border-line bg-warm-50 pl-3" style={{ width: CHECK_COL, minWidth: CHECK_COL }}>
                  <input
                    ref={headerCheckRef}
                    type="checkbox"
                    aria-label={allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    checked={allSelected}
                    onChange={toggleAll}
                    className="h-4 w-4 cursor-pointer accent-primary align-middle"
                  />
                </th>
              ) : null}
              {visibleColumns.map((column, columnIndex) => {
                const sticky = stickyFirstColumn && columnIndex === 0
                const sorted = sort?.key === column.key ? sort.dir : null
                const right = column.numeric || column.align === 'right'
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}
                    style={{ width: column.width, minWidth: column.minWidth ?? column.width, left: sticky ? stickyLeft : undefined }}
                    className={cx(
                      'sticky top-0 h-9 whitespace-nowrap border-b border-line bg-warm-50 px-3 text-caption font-medium text-warm-600',
                      sticky ? 'z-30 shadow-[inset_-1px_0_0_var(--color-line)]' : 'z-20',
                      right && 'text-right',
                      column.align === 'center' && 'text-center',
                      column.headerClassName,
                    )}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column)}
                        className={cx(
                          'group/sort -mx-1 inline-flex h-7 items-center gap-1 rounded-item px-1 hover:bg-warm-200/60 hover:text-on-surface',
                          right && 'flex-row-reverse',
                          sorted && 'text-on-surface',
                        )}
                      >
                        {column.header}
                        <MaterialIcon
                          name={sorted === 'desc' ? 'arrow_downward' : 'arrow_upward'}
                          className={cx('text-[0.9rem] transition-opacity', sorted ? 'opacity-100' : 'opacity-0 group-hover/sort:opacity-50')}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className={cx(loading && sortedRows.length && 'opacity-60 transition-opacity')}>
            {loading && !sortedRows.length
              ? Array.from({ length: 6 }, (_, index) => (
                  <tr key={`skeleton-${index}`} className={ROW_HEIGHT[density]}>
                    {Array.from({ length: colCount }, (__, cell) => (
                      <td key={cell} className="border-b border-line px-3">
                        <Skeleton className={cx('h-3.5', cell === 0 && selectable ? 'w-4' : cell % 3 === 1 ? 'w-2/3' : 'w-1/2')} />
                      </td>
                    ))}
                  </tr>
                ))
              : null}
            {!loading && !sortedRows.length ? (
              <tr>
                <td colSpan={colCount}>{emptyNode}</td>
              </tr>
            ) : null}
            {sortedRows.map((row, index) => {
              const key = rowKeys[index]
              const isSelected = selectedSet.has(key)
              const isActive = index === active
              return (
                <tr
                  key={key}
                  data-index={index}
                  aria-selected={selectable ? isSelected : undefined}
                  onClick={(event) => {
                    setActive(index)
                    if (event.target.closest('a, button, input, label, select, [role="menuitem"]')) return
                    onRowOpen?.(row)
                  }}
                  className={cx(
                    'group/row scroll-mt-9 transition-colors duration-(--motion-instant)',
                    ROW_HEIGHT[density],
                    isSelected ? 'bg-clay-50' : isActive ? 'bg-warm-50' : 'bg-surface-container-lowest hover:bg-warm-50',
                    onRowOpen && 'cursor-pointer',
                    typeof rowClassName === 'function' ? rowClassName(row) : rowClassName,
                  )}
                >
                  {selectable ? (
                    <td className="sticky left-0 z-10 border-b border-line bg-inherit pl-3" style={{ width: CHECK_COL }}>
                      {isActive ? <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" /> : null}
                      <input
                        type="checkbox"
                        aria-label="Chọn dòng"
                        checked={isSelected}
                        onChange={() => undefined}
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleRow(index, { range: event.shiftKey })
                        }}
                        className="h-4 w-4 cursor-pointer accent-primary align-middle"
                      />
                    </td>
                  ) : null}
                  {visibleColumns.map((column, columnIndex) => {
                    const sticky = stickyFirstColumn && columnIndex === 0
                    const right = column.numeric || column.align === 'right'
                    return (
                      <td
                        key={column.key}
                        style={sticky ? { left: stickyLeft } : undefined}
                        className={cx(
                          'border-b border-line px-3 align-middle',
                          sticky ? 'sticky z-10 bg-inherit shadow-[inset_-1px_0_0_var(--color-line)]' : 'relative',
                          right && 'whitespace-nowrap text-right font-num',
                          column.align === 'center' && 'text-center',
                          column.className,
                        )}
                      >
                        {isActive && columnIndex === 0 && !selectable ? <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" /> : null}
                        {column.render ? column.render(row, index) : row[column.key] ?? '—'}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default DataTable
