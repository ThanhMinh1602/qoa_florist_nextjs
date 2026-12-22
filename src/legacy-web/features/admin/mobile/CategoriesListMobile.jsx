import { AnimatePresence, Reorder, useDragControls, useReducedMotion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Badge, DropdownMenu, IconButton, Skeleton, cx } from '../../../components/ui'
import { easings } from '../../../lib/motion'

function CategoryRow({
  category,
  index,
  count,
  selected,
  dragDisabled,
  busy,
  isFirst,
  isLast,
  onToggleSelect,
  onEdit,
  onToggleQuick,
  onToggleActive,
  onDelete,
  onMove,
  onDragEnd,
}) {
  const controls = useDragControls()
  const reduce = useReducedMotion()

  const menu = [
    { label: 'Sửa', icon: 'edit', onSelect: () => onEdit(category) },
    { label: category.showInQuickFilter ? 'Ẩn khỏi lọc nhanh' : 'Hiện ở lọc nhanh', icon: category.showInQuickFilter ? 'filter_alt_off' : 'filter_alt', onSelect: () => onToggleQuick(category) },
    { label: category.active ? 'Ẩn danh mục' : 'Hiện danh mục', icon: category.active ? 'visibility_off' : 'visibility', onSelect: () => onToggleActive(category) },
    ...(dragDisabled
      ? []
      : [
          { type: 'separator' },
          { label: 'Đưa lên trên', icon: 'arrow_upward', disabled: isFirst, onSelect: () => onMove(category.id, -1) },
          { label: 'Đưa xuống dưới', icon: 'arrow_downward', disabled: isLast, onSelect: () => onMove(category.id, 1) },
        ]),
    { type: 'separator' },
    { label: 'Xoá danh mục', icon: 'delete', danger: true, onSelect: () => onDelete(category) },
  ]

  return (
    <Reorder.Item
      value={category}
      as="li"
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.24, ease: easings.emphasized, delay: reduce ? 0 : Math.min(index, 10) * 0.03 } }}
      exit={{ opacity: 0, transition: { duration: 0.14 } }}
      whileDrag={reduce ? undefined : { scale: 1.02, boxShadow: '0 14px 30px -10px rgba(63, 40, 20, 0.28)', zIndex: 20 }}
      className={cx(
        'relative flex items-center gap-1.5 rounded-panel border bg-surface-container-lowest px-2 py-1.5 shadow-e1',
        selected ? 'border-primary/40 bg-clay-50' : 'border-line',
        !category.active && 'opacity-70',
      )}
    >
      <button
        type="button"
        disabled={dragDisabled || busy}
        onPointerDown={(event) => {
          if (dragDisabled || busy) return
          event.preventDefault()
          controls.start(event)
        }}
        className={cx(
          'flex h-10 w-8 shrink-0 touch-none items-center justify-center rounded-lg text-warm-500',
          dragDisabled ? 'cursor-not-allowed opacity-30' : 'cursor-grab hover:bg-warm-100 hover:text-on-surface active:cursor-grabbing',
        )}
        aria-label={dragDisabled ? 'Xoá ô tìm kiếm để sắp xếp' : `Kéo để đổi thứ tự ${category.name}`}
        title={dragDisabled ? 'Xoá ô tìm kiếm để sắp xếp' : 'Kéo để đổi thứ tự'}
      >
        <MaterialIcon name="drag_indicator" className="text-[1.35rem]" />
      </button>
      <label className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center">
        <input type="checkbox" className="h-4 w-4 accent-primary" checked={selected} disabled={busy} onChange={() => onToggleSelect(category.id)} aria-label={`Chọn ${category.name}`} />
      </label>
      <button type="button" onClick={() => onEdit(category)} className="min-w-0 flex-1 py-1 text-left" disabled={busy}>
        <p className="truncate text-body font-medium text-on-surface">{category.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-warm-600">
          <span className="font-num">{count} sản phẩm</span>
          {category.slug ? <span className="truncate font-mono">{category.slug}</span> : null}
        </p>
      </button>
      <div className="hidden shrink-0 items-center gap-1 sm:flex">
        {category.showInQuickFilter ? <Badge tone="brand">Lọc nhanh</Badge> : null}
        {category.active ? <Badge tone="success" dot>Đang hiện</Badge> : <Badge>Đã ẩn</Badge>}
      </div>
      <DropdownMenu
        label={`Thao tác ${category.name}`}
        align="end"
        items={menu}
        trigger={(props) => <IconButton icon="more_vert" label="Thêm thao tác" disabled={busy} {...props} />}
      />
    </Reorder.Item>
  )
}

/**
 * Danh sách danh mục kéo-thả (dùng cho cả desktop và mobile).
 * `items` = thứ tự đang hiển thị (state tại trang, cập nhật lạc quan); `onReorder(newItems)` khi đang kéo;
 * `onCommit()` khi thả để trang lưu lên server.
 */
function CategoriesListMobile({ items, counts = {}, selectedIds = [], dragDisabled = false, busy = false, onReorder, onCommit, onMove, ...handlers }) {
  return (
    <Reorder.Group axis="y" values={items} onReorder={onReorder} as="ul" className="space-y-2">
      <AnimatePresence initial>
        {items.map((category, index) => (
          <CategoryRow
            key={category.id}
            category={category}
            index={index}
            count={counts[category.id] || 0}
            selected={selectedIds.includes(category.id)}
            dragDisabled={dragDisabled}
            busy={busy}
            isFirst={index === 0}
            isLast={index === items.length - 1}
            onMove={onMove}
            onDragEnd={onCommit}
            {...handlers}
          />
        ))}
      </AnimatePresence>
    </Reorder.Group>
  )
}

export function CategoriesListMobileSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-14 w-full rounded-panel" />
      ))}
    </div>
  )
}

export default CategoriesListMobile
