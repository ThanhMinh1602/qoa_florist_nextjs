import { ImeInput, ImeTextarea } from '../../../components/common/ImeTextField'
import { useEffect, useRef, useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { MoneyText } from '../../../components/ui'
import { formatMoney } from '../../../utils/money'
import { matchesSearch } from '../../../utils/searchText'
import { resolveOrderItemCatalog } from '../../../../lib/catalog-product-match'
import AdminDropdownSearch, { pickerActiveOptionClass, pickerEmptyClass, pickerOptionClass, pickerTriggerClass } from './AdminDropdownSearch'
import AdminFloatingMenu from './AdminFloatingMenu'
import MoneyInput from './MoneyInput'
import NumericInput from '../../../components/common/NumericInput'
import { formatProductStockLabel } from '../../../utils/productColors'

function OrderItemsEditor({ products = [], items = [], onChange }) {
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [catalogSearch, setCatalogSearch] = useState('')
  const [activeProductId, setActiveProductId] = useState(null)
  const catalogAnchorRef = useRef(null)
  const catalogSearchRef = useRef(null)
  const catalogListRef = useRef(null)
  const activeProducts = products.filter((product) => product.active !== false)
  const filteredProducts = activeProducts.filter((product) => matchesSearch(catalogSearch, product.name, product.code))
  const activeProduct = filteredProducts.find((product) => product.id === activeProductId) || filteredProducts[0]

  useEffect(() => {
    if (!catalogOpen) return undefined
    const frame = window.requestAnimationFrame(() => catalogSearchRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [catalogOpen])

  useEffect(() => {
    if (catalogOpen) catalogListRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [catalogOpen, activeProductId])

  function handleCatalogSearch(event) {
    const query = event.target.value
    setCatalogSearch(query)
    setActiveProductId(activeProducts.find((product) => matchesSearch(query, product.name, product.code))?.id ?? null)
  }

  function handleCatalogSearchKeyDown(event) {
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (activeProduct) addFromProduct(activeProduct.id)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!filteredProducts.length) return
      const index = filteredProducts.findIndex((product) => product.id === activeProductId)
      const offset = event.key === 'ArrowDown' ? 1 : -1
      const nextIndex = index < 0 ? 0 : (index + offset + filteredProducts.length) % filteredProducts.length
      setActiveProductId(filteredProducts[nextIndex].id)
    }
  }

  function updateItem(index, patch) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function syncItemWithCatalog(index, patch = {}) {
    const current = items[index]
    if (!current) return
    const merged = { ...current, ...patch }
    const resolved = resolveOrderItemCatalog(merged, products)
    const next = {
      ...merged,
      productId: resolved.productId,
      productName: patch.productName !== undefined ? patch.productName : resolved.productName,
      color: patch.color !== undefined ? (resolved.color || patch.color) : resolved.color,
    }
    if (resolved.linked) {
      if (patch.productName !== undefined) next.productName = resolved.productName
      if (!(Number(merged.unitCost) > 0) && resolved.unitCost != null) next.unitCost = resolved.unitCost
      if (!(Number(merged.unitPrice) > 0) && resolved.unitPrice != null) next.unitPrice = resolved.unitPrice
    }
    updateItem(index, next)
  }

  function removeItem(index) {
    onChange(items.filter((_, i) => i !== index))
  }

  function addFromProduct(productId) {
    const product = products.find((item) => item.id === productId)
    if (!product) return
    const defaultColor = Array.isArray(product.colors) && product.colors.length === 1
      ? String(product.colors[0].name || '').trim()
      : ''
    onChange([
      ...items,
      {
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitPrice: product.sellPrice || 0,
        unitCost: product.costPrice || 0,
        color: defaultColor,
        note: '',
      },
    ])
    setCatalogOpen(false)
  }

  function addCustom() {
    onChange([
      ...items,
      {
        productId: '',
        productName: '',
        quantity: 1,
        unitPrice: 0,
        unitCost: 0,
        color: '',
        note: '',
      },
    ])
  }

  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1),
    0,
  )

  const lineInput =
    'h-10 rounded-xl border border-line-strong bg-surface-container-lowest px-2.5 text-sm outline-none placeholder:text-outline/75 hover:border-primary/30 focus:border-primary focus:ring-[3px] focus:ring-primary/12'

  return (
    <div className="min-w-0 space-y-2">
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-5 text-center text-[13px] text-on-surface-variant">
          Chưa có SP — chọn catalog hoặc tùy chỉnh.
        </p>
      ) : (
        <div className="min-w-0 space-y-2">
          {items.map((item, index) => {
            const lineTotal = (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1)
            const linked = Boolean(item.productId)
            return (
              <div
                key={`${item.productId || 'custom'}-${index}`}
                className="min-w-0 max-w-full rounded-xl border border-line bg-surface-container-low/40 p-2.5"
              >
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,7rem)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.4fr)_3.5rem_minmax(0,7rem)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <ImeInput
                    value={item.productName || ''}
                    onChange={(e) => updateItem(index, { productName: e.target.value, productId: '' })}
                    onBlur={(e) => syncItemWithCatalog(index, { productName: e.target.value })}
                    placeholder="Tên SP"
                    aria-label="Tên sản phẩm"
                    className={`${lineInput} min-w-0`}
                  />
                  <NumericInput
                    autoComplete="off"
                    value={item.quantity || ''}
                    onChange={(raw) => {
                      const digits = raw.replace(/[^\d]/g, '')
                      updateItem(index, { quantity: digits === '' ? '' : Math.max(1, Number(digits)) })
                    }}
                    onBlur={() => {
                      if (!item.quantity) updateItem(index, { quantity: 1 })
                    }}
                    className={`${lineInput} min-w-0 w-full text-center tabular-nums`}
                    title="Số lượng"
                    aria-label="Số lượng"
                    placeholder="SL"
                  />
                  <MoneyInput
                    value={item.unitPrice}
                    onChange={(next) => updateItem(index, { unitPrice: next === '' ? 0 : next })}
                    className={`${lineInput} min-w-0 w-full text-right`}
                    title="Đơn giá"
                    aria-label="Đơn giá"
                    placeholder="Giá"
                  />
                  <ImeInput
                    value={item.color || ''}
                    onChange={(e) => updateItem(index, { color: e.target.value })}
                    onBlur={(e) => syncItemWithCatalog(index, { color: e.target.value })}
                    placeholder="Màu"
                    aria-label="Màu"
                    className={`${lineInput} col-span-3 min-w-0 sm:col-span-1`}
                  />
                  <p className="hidden min-w-0 truncate text-right text-sm font-semibold tabular-nums text-on-surface sm:block" title={formatMoney(lineTotal)}>
                    <MoneyText value={lineTotal} />
                  </p>
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="min-h-10 rounded-lg px-2.5 text-[13px] font-medium text-outline hover:bg-danger-soft hover:text-danger"
                  >
                    Xóa
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                      linked
                        ? 'bg-success-soft text-success'
                        : 'bg-warning-soft text-warning'
                    }`}
                  >
                    <MaterialIcon name={linked ? 'link' : 'link_off'} className="text-xs" />
                    {linked ? 'Đã gắn Catalog' : 'Chưa gắn Catalog — tồn kho sẽ không trừ'}
                  </span>
                </div>
                <ImeTextarea
                  rows={2}
                  value={item.note || ''}
                  onChange={(e) => updateItem(index, { note: e.target.value })}
                  placeholder="Note sản phẩm"
                  className={`${lineInput} mt-2 h-auto min-h-16 w-full resize-y py-2 leading-snug`}
                />
                <p className="mt-2 text-right text-sm font-semibold tabular-nums text-on-surface sm:hidden">
                  <MoneyText value={lineTotal} />
                </p>
              </div>
            )
          })}
        </div>
      )}

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <div ref={catalogAnchorRef} className="min-w-0 flex-1">
          <button
            type="button"
            disabled={activeProducts.length === 0}
            aria-label="Chọn sản phẩm từ Catalog"
            aria-haspopup="menu"
            aria-expanded={catalogOpen}
            data-open={catalogOpen}
            onClick={() => {
              if (!catalogOpen) {
                setCatalogSearch('')
                setActiveProductId(activeProducts[0]?.id ?? null)
              }
              setCatalogOpen((open) => !open)
            }}
            className={pickerTriggerClass}
          >
            <span className="truncate">{activeProducts.length ? '+ Catalog…' : 'Chưa có sản phẩm'}</span>
            <MaterialIcon name={catalogOpen ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} className="shrink-0 text-lg" />
          </button>
        </div>
        <AdminFloatingMenu open={catalogOpen} anchorRef={catalogAnchorRef} onClose={() => setCatalogOpen(false)} align="left" matchAnchorWidth maxHeight={320} variant="picker">
          <AdminDropdownSearch
            inputRef={catalogSearchRef}
            value={catalogSearch}
            onChange={handleCatalogSearch}
            onKeyDown={handleCatalogSearchKeyDown}
            placeholder="Tìm tên hoặc mã sản phẩm..."
            label="Sản phẩm Catalog"
            count={filteredProducts.length}
          />
          <div ref={catalogListRef} className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
          {filteredProducts.length === 0 && <div className={pickerEmptyClass}><MaterialIcon name="search_off" className="text-xl text-outline" /><span>Không tìm thấy sản phẩm.</span></div>}
          {filteredProducts.map((product) => <button
            key={product.id}
            type="button"
            role="menuitem"
            data-active={product.id === activeProduct?.id}
            onMouseEnter={() => setActiveProductId(product.id)}
            onClick={() => addFromProduct(product.id)}
            className={`${pickerOptionClass} ${product.id === activeProduct?.id ? pickerActiveOptionClass : ''}`}
          >
            <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:flex"><MaterialIcon name="local_florist" className="text-lg" /></span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-xs font-semibold text-on-surface">{product.name}</span>
              <span className="block text-caption text-on-surface-variant">{product.code ? `${product.code} · ` : ''}Tồn {formatProductStockLabel(product)}</span>
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-xs font-semibold text-primary">{formatMoney(product.sellPrice)}</span>
          </button>)}
          </div>
        </AdminFloatingMenu>
        <button
          type="button"
          onClick={addCustom}
          className="h-10 shrink-0 rounded-xl border border-line-strong px-4 text-[13px] font-medium text-primary hover:bg-surface-container-low"
        >
          Tùy chỉnh
        </button>
      </div>

      <p className="text-right text-sm font-semibold tabular-nums text-on-surface">
        Tổng SP: <MoneyText value={subtotal} />
      </p>
    </div>
  )
}

export default OrderItemsEditor

export function calcItemsSubtotal(items = []) {
  return items.reduce(
    (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1),
    0,
  )
}
