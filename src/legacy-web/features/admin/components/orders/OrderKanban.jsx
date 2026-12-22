import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LayoutGroup, motion, useMotionValue, useReducedMotion } from 'framer-motion'
import MaterialIcon from '../../../../components/common/MaterialIcon'
import { Badge, Button, DropdownMenu, EmptyState, IconButton, Modal, MoneyText, Skeleton, StatusBadge } from '../../../../components/ui'
import { cx } from '../../../../components/ui/cx'
import { springs } from '../../../../lib/motion'
import AnimatedMoney from './AnimatedMoney'
import { ISSUE_STATUS_CHOICES, KANBAN_COLUMNS, dueTone, formatShipDate, isCodMismatch } from './orderMeta'

const DRAG_THRESHOLD = 6
const EDGE = 72

const TONE_TEXT = { danger: 'text-danger', warning: 'text-warning', neutral: 'text-warm-600' }

function CardBody({ item, dup, mismatch, moving }) {
  const tone = dueTone(item)
  return (
    <>
      <div className="flex items-start gap-1.5">
        <span className="font-num text-dense font-semibold text-warm-700">{item.code}</span>
        {item.status === 'cancelled' ? <Badge tone="neutral">Đã hủy</Badge> : null}
        {moving ? <MaterialIcon name="progress_activity" className="ml-auto animate-spin text-[1rem] text-warm-500" /> : null}
      </div>
      <p className="mt-1 truncate text-body font-semibold text-on-surface">{item.primaryName}</p>
      {item.productsLine ? <p className="mt-0.5 line-clamp-2 text-dense text-warm-600">{item.productsLine}</p> : null}
      <div className="mt-2 flex items-end justify-between gap-2">
        <p className={cx('text-dense font-medium', TONE_TEXT[tone])}>
          <MaterialIcon name="event" className="mr-1 align-[-3px] text-[1rem]" />
          {formatShipDate(item.shipTime || item.neededDate)}
        </p>
        <MoneyText value={item.codAmount} className="text-body font-semibold text-on-surface" />
      </div>
      {item.trackingCode || dup || mismatch ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {item.trackingCode ? <span className="max-w-full truncate rounded-item bg-warm-100 px-1.5 py-0.5 font-num text-caption text-warm-700">{item.trackingCode}</span> : null}
          {dup ? <Badge tone="danger"><MaterialIcon name="warning" className="mr-0.5 align-[-2px] text-[0.9rem]" />Trùng mã</Badge> : null}
          {mismatch ? <Badge tone="warning">Lệch COD</Badge> : null}
        </div>
      ) : null}
    </>
  )
}

function KanbanCard({ item, index, fresh, dup, dragging, moving, menuItems, onPointerDown, onOpen }) {
  const mismatch = useMemo(() => isCodMismatch(item), [item])
  return (
    <motion.article
      layout
      layoutId={`order-${item.id}`}
      initial={fresh ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: dragging ? 0.35 : 1, y: 0 }}
      transition={fresh ? { delay: Math.min(index, 8) * 0.035, ...springs.layout } : springs.layout}
      role="button"
      tabIndex={0}
      aria-label={`Đơn ${item.code}, ${item.primaryName}`}
      onPointerDown={(event) => onPointerDown(event, item)}
      onClick={(event) => event.currentTarget.contains(event.target) && onOpen(item)} // menu ⋯ render qua portal: bỏ click bubble từ đó
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onOpen(item)
        }
      }}
      className={cx(
        'group/card relative cursor-pointer select-none rounded-panel border bg-surface-container-lowest p-3 shadow-e1 outline-none transition-[border-color,box-shadow] duration-(--motion-fast) hover:border-warm-400 hover:shadow-e2 focus-visible:shadow-focus',
        dragging ? 'border-dashed border-warm-400' : 'border-line',
      )}
    >
      <div className="absolute right-1.5 top-1.5 flex items-center opacity-70 group-hover/card:opacity-100">
        <span data-drag-handle="" aria-hidden="true" className="flex h-7 w-6 cursor-grab touch-none items-center justify-center text-warm-400 active:cursor-grabbing">
          <MaterialIcon name="drag_indicator" className="text-[1.1rem]" />
        </span>
        <DropdownMenu
          label={`Chuyển đơn ${item.code}`}
          align="end"
          items={menuItems}
          trigger={(props) => <IconButton icon="more_horiz" label="Chuyển cột" size="sm" className="h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10" {...props} onClick={(event) => { event.stopPropagation(); props.onClick?.(event) }} />}
        />
      </div>
      <CardBody item={item} dup={dup} mismatch={mismatch} moving={moving} />
    </motion.article>
  )
}

function Column({ column, over, children, count, codTotal, canDrop }) {
  return (
    <section
      data-kanban-col={column.id}
      aria-label={`${column.label}: ${count} đơn`}
      className={cx(
        'flex h-full w-[18.5rem] shrink-0 snap-start flex-col rounded-panel border transition-colors duration-(--motion-fast) sm:w-[19.5rem]',
        over && canDrop ? 'border-accent bg-clay-50' : 'border-line bg-warm-100/70',
      )}
    >
      <header className="flex shrink-0 items-center gap-2 px-3 pb-1.5 pt-2.5">
        <MaterialIcon name={column.icon} className="text-[1.15rem] text-warm-600" />
        <h3 className="text-body font-semibold text-on-surface">{column.label}</h3>
        <span className="rounded-full bg-warm-200 px-1.5 font-num text-caption text-warm-700">{count}</span>
        <span className="ml-auto text-dense text-warm-600" title="Tổng COD trong cột"><AnimatedMoney value={codTotal} unit={false} /></span>
      </header>
      <div data-scroll-lock-scrollable className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2 pb-2 pt-1">
        {children}
      </div>
    </section>
  )
}

/**
 * Bảng Kanban theo trạng thái giao. Kéo thẻ (chuột / tay cầm trên cảm ứng) sang cột khác → onMove(item, shippingStatus).
 * Không thư viện DnD: pointer events + thẻ "ma" bám con trỏ; framer-motion layoutId bay thẻ sang cột mới.
 * Bàn phím / cảm ứng: menu ⋯ trên thẻ có "Chuyển sang cột…".
 */
function OrderKanban({ items, loading, dupCodes, movingIds, staggerKey, onOpen, onMove }) {
  const reduce = useReducedMotion()
  const boardRef = useRef(null)
  const ghostX = useMotionValue(0)
  const ghostY = useMotionValue(0)
  const [drag, setDrag] = useState(null)
  const [overCol, setOverCol] = useState(null)
  const [issueFor, setIssueFor] = useState(null)
  const [fresh, setFresh] = useState(true)
  const sessionCleanup = useRef(null)
  const justDragged = useRef(false)
  const overRef = useRef(null)
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove

  useEffect(() => {
    setFresh(true)
    const timer = window.setTimeout(() => setFresh(false), 900)
    return () => window.clearTimeout(timer)
  }, [staggerKey])

  useEffect(() => () => sessionCleanup.current?.(), [])

  const columns = useMemo(
    () => KANBAN_COLUMNS.map((column) => {
      const list = items.filter((item) => column.statuses.includes(item.shippingStatus || 'pending'))
      return { ...column, list, codTotal: list.reduce((sum, item) => sum + (Number(item.codAmount) || 0), 0) }
    }),
    [items],
  )

  const moveTo = useCallback((item, column) => {
    if (column.statuses.includes(item.shippingStatus || 'pending')) return
    if (column.target) onMoveRef.current(item, column.target)
    else setIssueFor(item)
  }, [])

  function handlePointerDown(event, item) {
    const onHandle = Boolean(event.target.closest('[data-drag-handle]'))
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.pointerType !== 'mouse' && !onHandle) return // cảm ứng: chỉ kéo bằng tay cầm để vẫn cuộn được
    if (!onHandle && event.target.closest('button, a, input, select, [role="menu"]')) return
    sessionCleanup.current?.()

    const rect = event.currentTarget.getBoundingClientRect()
    const session = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, started: false, x: event.clientX, y: event.clientY }
    let raf = 0

    const hit = () => {
      const col = document.elementsFromPoint(session.x, session.y).find((el) => el.dataset?.kanbanCol)?.dataset.kanbanCol || null
      if (col !== overRef.current) {
        overRef.current = col
        setOverCol(col)
      }
    }
    const tick = () => {
      const board = boardRef.current
      if (board) {
        const box = board.getBoundingClientRect()
        if (session.x < box.left + EDGE) board.scrollLeft -= Math.min(18, (box.left + EDGE - session.x) / 3)
        else if (session.x > box.right - EDGE) board.scrollLeft += Math.min(18, (session.x - (box.right - EDGE)) / 3)
        hit()
      }
      raf = requestAnimationFrame(tick)
    }
    const move = (e) => {
      if (e.pointerId !== session.pointerId) return
      session.x = e.clientX
      session.y = e.clientY
      if (!session.started) {
        if (Math.hypot(e.clientX - session.startX, e.clientY - session.startY) < DRAG_THRESHOLD) return
        session.started = true
        setDrag({ item, width: rect.width })
        raf = requestAnimationFrame(tick)
      }
      ghostX.set(e.clientX - (session.startX - rect.left))
      ghostY.set(e.clientY - (session.startY - rect.top))
      hit()
    }
    const finish = (cancelled) => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      sessionCleanup.current = null
      if (!session.started) return
      justDragged.current = true
      window.setTimeout(() => { justDragged.current = false }, 80)
      const target = cancelled ? null : overRef.current
      overRef.current = null
      setOverCol(null)
      setDrag(null)
      const column = KANBAN_COLUMNS.find((entry) => entry.id === target)
      if (column) moveTo(item, column)
    }
    const up = (e) => { if (e.pointerId === session.pointerId) finish(false) }
    const cancel = (e) => { if (e.pointerId === session.pointerId) finish(true) }
    const key = (e) => { if (e.key === 'Escape') finish(true) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    sessionCleanup.current = () => finish(true)
  }

  function open(item) {
    if (!justDragged.current) onOpen(item)
  }

  function menuFor(item) {
    const current = item.shippingStatus || 'pending'
    return [
      { label: 'Xem nhanh', icon: 'visibility', onSelect: () => onOpen(item) },
      { type: 'separator' },
      { type: 'label', label: 'Chuyển sang' },
      ...KANBAN_COLUMNS.filter((column) => !column.statuses.includes(current)).map((column) => ({ label: column.label, icon: column.icon, onSelect: () => moveTo(item, column) })),
    ]
  }

  if (loading) {
    return (
      <div className="flex h-full gap-3 overflow-hidden" aria-busy="true" aria-label="Đang tải bảng đơn">
        {KANBAN_COLUMNS.map((column) => (
          <div key={column.id} className="flex h-full w-[19rem] shrink-0 flex-col gap-2 rounded-panel border border-line bg-warm-100/70 p-2.5">
            <Skeleton className="h-5 w-1/2" />
            {[0, 1, 2].map((n) => <Skeleton key={n} className="h-24 w-full rounded-panel" />)}
          </div>
        ))}
      </div>
    )
  }

  if (!items.length) return <EmptyState icon="view_kanban" title="Không có đơn khớp bộ lọc" description="Bỏ bớt bộ lọc để xem thêm đơn trên bảng." />

  return (
    <>
      <LayoutGroup>
        <div ref={boardRef} data-scroll-lock-scrollable className="flex h-full snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain pb-2 [-webkit-overflow-scrolling:touch]">
          {columns.map((column) => (
            <Column key={column.id} column={column} count={column.list.length} codTotal={column.codTotal} over={overCol === column.id} canDrop={Boolean(drag) && !column.statuses.includes(drag.item.shippingStatus || 'pending')}>
              {column.list.length ? (
                column.list.map((item, index) => (
                  <KanbanCard
                    key={item.id}
                    item={item}
                    index={index}
                    fresh={fresh}
                    dup={Boolean(item.trackingCode && dupCodes?.has(item.trackingCode))}
                    dragging={drag?.item.id === item.id}
                    moving={movingIds?.has(item.id)}
                    menuItems={menuFor(item)}
                    onPointerDown={handlePointerDown}
                    onOpen={open}
                  />
                ))
              ) : (
                <p className="rounded-panel border border-dashed border-warm-300 px-3 py-6 text-center text-dense text-warm-600">
                  {drag ? 'Thả thẻ vào đây' : 'Chưa có đơn'}
                </p>
              )}
            </Column>
          ))}
        </div>
      </LayoutGroup>

      {drag && typeof document !== 'undefined'
        ? createPortal(
            <motion.div
              aria-hidden="true"
              style={{ x: ghostX, y: ghostY, width: drag.width, position: 'fixed', left: 0, top: 0 }}
              initial={{ scale: 1, rotate: 0 }}
              animate={{ scale: 1.03, rotate: reduce ? 0 : 1.6 }}
              transition={springs.pop}
              className="pointer-events-none z-[120] cursor-grabbing select-none rounded-panel border border-accent bg-surface-container-lowest p-3 shadow-e3"
            >
              <CardBody item={drag.item} dup={false} mismatch={false} />
            </motion.div>,
            document.body,
          )
        : null}

      <Modal
        open={Boolean(issueFor)}
        onClose={() => setIssueFor(null)}
        size="sm"
        title="Chọn trạng thái lỗi / hoàn"
        description={issueFor ? `Đơn ${issueFor.code} — ${issueFor.primaryName}` : undefined}
        footer={<Button variant="secondary" onClick={() => setIssueFor(null)}>Hủy</Button>}
      >
        <div className="grid gap-2">
          {ISSUE_STATUS_CHOICES.map((choice) => (
            <button
              key={choice.value}
              type="button"
              onClick={() => { const item = issueFor; setIssueFor(null); onMoveRef.current(item, choice.value) }}
              className="flex h-11 items-center justify-between rounded-field border border-line-strong px-3 text-body font-medium text-on-surface transition-colors hover:border-warm-400 hover:bg-warm-50"
            >
              {choice.label}
              <StatusBadge kind="shipping" value={choice.value} />
            </button>
          ))}
        </div>
      </Modal>
    </>
  )
}

export default OrderKanban
