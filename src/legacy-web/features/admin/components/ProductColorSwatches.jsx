/** Swatch màu tròn dưới tên SP trong danh sách. */
function ProductColorSwatches({ colors = [], max = 5, className = '' }) {
  const list = (Array.isArray(colors) ? colors : []).filter(
    (color) => color && (color.hex || color.name),
  )

  if (list.length === 0) return null

  const visible = list.slice(0, max)
  const extra = list.length - visible.length
  const title = list.map((color) => color.name || color.hex).filter(Boolean).join(', ')

  return (
    <div
      className={['mt-1 flex items-center gap-1', className].filter(Boolean).join(' ')}
      role="img"
      title={title}
      aria-label={title ? `Màu: ${title}` : 'Màu sản phẩm'}
    >
      {visible.map((color) => (
        <span
          key={color.id || color.hex || color.name}
          title={color.name || color.hex}
          className="inline-block h-4 w-4 rounded-full ring-1 ring-line-strong"
          style={{ backgroundColor: color.hex || '#C4A484' }}
        />
      ))}
      {extra > 0 ? (
        <span className="text-xs font-medium text-on-surface-variant">+{extra}</span>
      ) : null}
    </div>
  )
}

export default ProductColorSwatches
