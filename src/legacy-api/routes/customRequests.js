import { randomUUID } from 'node:crypto'
import { normalizeAddOnItems, sumAddOnItems } from '../../lib/order-add-ons.js'
import { linkOrderItemsToCatalog } from '../../lib/catalog-product-match.js'
import { nameKey } from '../../lib/name-key.js'
import { Router } from 'express'
import { getOptionalUser, requireAuth } from '../middleware/requireAuth.js'
import { Card } from '../models/Card.js'
import { Accessory } from '../models/Accessory.js'
import { CashEntry } from '../models/CashEntry.js'
import {
  ACTIVE_ORDER_FILTER,
  CustomerRequest,
  DELETED_ORDER_FILTER,
  ORDER_TRASH_RETENTION_DAYS,
  orderTrashCutoffDate,
  orderTrashExpiresAt,
} from '../models/CustomerRequest.js'
import { ACTIVE_NOTIFICATION_FILTER, Notification } from '../models/Notification.js'
import { Product } from '../models/Product.js'
import {
  queueOrderCalendarRemove,
  queueOrderCalendarSync,
  resolveOrderDateKey,
} from '../services/googleCalendarService.js'
import { emitNewNotification, emitNewRequest } from '../socket.js'
import { createUniqueInvoiceCode, isInvoiceCodeConflict } from '../utils/invoiceCode.js'
import {
  deductOrderStock,
  getColorMismatches,
  getStockShortages,
  orderHoldsStock,
  restoreOrderStock,
  syncOrderStockChange,
} from '../utils/orderStock.js'
import { buildDateRangeFilter } from '../utils/orderDateRange.js'
import { suggestOrderShipDate } from '../../lib/order-ship-date.js'
import { diffOrderEvents } from '../../lib/order-events.js'
import { OrderEvent } from '../models/OrderEvent.js'
import { recordOrderEventForMany, recordOrderEvents } from '../services/orderHistory.js'
import {
  fallbackInvoiceCode,
  normalizeOrderItems,
  parseFlexibleDate,
  serializeOrder,
} from '../utils/normalizeOrder.js'

const router = Router()

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Query `a,b` hoặc `?x=a&x=b` → mảng unique đã trim. */
function parseCsvQueryParam(raw) {
  const parts = []
  const push = (value) => {
    String(value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .forEach((item) => parts.push(item))
  }
  if (Array.isArray(raw)) raw.forEach(push)
  else if (raw != null && raw !== '') push(raw)
  return [...new Set(parts)]
}

const LIST_ORDER_STATUSES = new Set([
  'pending',
  'waiting_stock',
  'arranging',
  'ready',
  'done',
  'reviewed',
  'cancelled',
])
const LIST_SHIPPING_STATUSES = new Set([
  'pending',
  'booking',
  'booked',
  'shipping',
  'delivered',
  'delivery_failed',
  'returned',
  'redelivery',
  'cancelled',
  'needs_delivery',
])

async function findTrackingDuplicates(rawCode, { excludeId = '' } = {}) {
  const code = String(rawCode || '').trim()
  if (!code) return []
  const filter = {
    ...ACTIVE_ORDER_FILTER,
    shippingTrackingCode: { $regex: `^${escapeRegex(code)}$`, $options: 'i' },
  }
  if (excludeId) filter.id = { $ne: excludeId }
  return CustomerRequest.find(filter)
    .select('id invoiceCode customerName customerPhone shippingTrackingCode shippingStatus createdAt')
    .sort({ createdAt: -1 })
    .limit(10)
    .lean()
}

async function findCatalogAccessoryConflict(addOns) {
  const privateItems = addOns.filter((item) => !item.accessoryId)
  if (!privateItems.length) return null
  const existing = await Accessory.find().select('name').lean()
  const existingKeys = new Set(existing.map((item) => nameKey(item.name)))
  return privateItems.find((item) => existingKeys.has(nameKey(item.name))) || null
}

const PAYMENT_STATUSES = ['unpaid', 'deposit', 'paid']

const TOPIC_LABELS = {
  birthday: 'Sinh nhật',
  galaxy_love: 'Ngân hà yêu thương',
  valentine: 'Valentine',
  graduation: 'Tốt nghiệp',
  anniversary: 'Kỷ niệm',
}

function parseShipDate(value) {
  return parseFlexibleDate(value)
}

function normalizeItems(items) {
  return normalizeOrderItems(items)
}

/** Admin/import: gắn lại productId theo Catalog nếu dòng chỉ có tên (tránh lệch tồn kho). */
async function normalizeItemsWithCatalog(items) {
  const normalized = normalizeItems(items)
  if (!normalized.length) return normalized
  const products = await Product.find({ deletedAt: null })
    .select('id code name sellPrice costPrice colors deletedAt')
    .lean()
  return linkOrderItemsToCatalog(normalized, products)
}

/** Đơn shop: lấy giá / cost từ DB, không tin client */
async function resolveShopItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw Object.assign(new Error('Giỏ hàng trống.'), { status: 400 })
  }

  const resolved = []
  for (const raw of items) {
    const productId = String(raw.productId || '').trim()
    const quantity = Math.max(1, Number(raw.quantity) || 1)
    if (!productId) {
      throw Object.assign(new Error('Thiếu sản phẩm trong giỏ.'), { status: 400 })
    }

    const product = await Product.findOne({ id: productId, active: true }).lean()
    if (!product) {
      throw Object.assign(new Error(`Sản phẩm không còn bán: ${raw.productName || productId}`), {
        status: 400,
      })
    }

    resolved.push({
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: product.sellPrice || product.listPrice || 0,
      unitCost: product.costPrice || 0,
      color: String(raw.color || '').trim(),
      note: String(raw.note || '').trim(),
    })
  }
  return resolved
}

function calcSubtotal(items) {
  return items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
}

function calcOrderTotals({
  productsTotal,
  addOnAmount = 0,
  deposit = 0,
  shippingFee = 0,
  actualShippingFee = 0,
  incidentalAmount = 0,
  codAmount,
}) {
  const products = Math.max(0, Number(productsTotal) || 0)
  const addOn = Math.max(0, Number(addOnAmount) || 0)
  const orderTotal = products + addOn
  const dep = Math.max(0, Number(deposit) || 0)
  const shipQuoted = Math.max(0, Number(shippingFee) || 0)
  const shipActual = Math.max(0, Number(actualShippingFee) || 0)
  const incidental = Math.max(0, Number(incidentalAmount) || 0)
  const hasCod =
    codAmount !== undefined && codAmount !== null && codAmount !== ''
  const resolvedCod = hasCod
    ? Number(codAmount) || 0
    : orderTotal + shipQuoted - (dep - incidental)

  return {
    productsTotal: products,
    addOnAmount: addOn,
    subtotal: orderTotal,
    deposit: dep,
    shippingFee: shipQuoted,
    actualShippingFee: shipActual,
    incidentalAmount: incidental,
    codAmount: resolvedCod,
  }
}

function inferPaymentStatus({ deposit, paidAmount, subtotal, paymentStatus }) {
  if (paymentStatus && PAYMENT_STATUSES.includes(paymentStatus)) return paymentStatus
  if (paidAmount > 0 && paidAmount >= subtotal) return 'paid'
  if (deposit > 0 || paidAmount > 0) return 'deposit'
  return 'unpaid'
}

async function maybeCreateIncomeEntry({ order, amount, content, existingDeposit = 0, date }) {
  const delta = Math.max(0, Number(amount) - Number(existingDeposit))
  if (delta <= 0) return null

  return CashEntry.create({
    id: randomUUID(),
    type: 'income',
    date: date || new Date(),
    amount: delta,
    content,
    note: order.invoiceCode,
    counterparty: order.customerName,
    isDebt: false,
    orderId: order.id,
    createdAt: new Date(),
  })
}

router.post('/', async (req, res, next) => {
  try {
    const {
      withQr = false,
      topicId,
      customerName,
      customerPhone,
      senderName,
      recipientName,
      message,
      note,
      deliveryRecipientName,
      deliveryPhone,
      deliveryAddress,
      deliveryDate,
      deliveryTimeSlot,
      deliveryNote,
      orderDate,
      shipDate,
      items,
      addOnItems,
      addOnAmount,
      deposit,
      shippingFee,
      actualShippingFee,
      incidentalAmount,
      codAmount,
      paidAmount,
      paymentStatus,
      paymentNote,
      shippingTrackingCode,
      shippingProvider,
      monthEndChecked,
      createCashEntry: rawCreateCashEntry = true,
      source: rawSource,
      zaloUserId,
    } = req.body

    // Không có token admin hợp lệ → không tin source 'admin', tiền thu, cọc/COD, giá client.
    const authUser = await getOptionalUser(req)
    const trusted = Boolean(authUser)
    const createCashEntry = trusted ? rawCreateCashEntry : false
    const idempotencyKey = String(req.body.idempotencyKey || '').trim().slice(0, 120)
    if (idempotencyKey) {
      const dup = await CustomerRequest.findOne({ idempotencyKey })
      if (dup) return res.status(200).json({ success: true, data: dup.toJSON() })
    }

    const source = (trusted ? ['shop', 'custom', 'admin', 'zalo'] : ['shop', 'custom', 'zalo']).includes(rawSource)
      ? rawSource
      : 'custom'
    const isShopOrder = source === 'shop' || source === 'zalo'
    const isAdminOrder = source === 'admin'

    // Admin orders never create QR — thiệp QR chỉ tạo ở /api/cards
    const includeQr =
      !isAdminOrder && (withQr === true || withQr === 'true')
    const trimmedCustomerName = customerName?.trim()
    const trimmedCustomerPhone = String(customerPhone || '').trim()
    const trimmedRecipient = recipientName?.trim()
    const trimmedMessage = message?.trim()
    const trimmedDeliveryName =
      String(deliveryRecipientName || '').trim() || trimmedCustomerName || ''
    const trimmedDeliveryPhone =
      String(deliveryPhone || '').trim() || trimmedCustomerPhone
    const trimmedDeliveryAddress = String(deliveryAddress || '').trim()

    if (!trimmedCustomerName) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập tên khách hàng.',
      })
    }

    if (isShopOrder && (!trimmedCustomerPhone || !trimmedDeliveryName || !trimmedDeliveryAddress)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ thông tin khách và giao hàng.',
      })
    }

    if (!isAdminOrder && !isShopOrder) {
      if (
        !trimmedCustomerPhone ||
        !trimmedDeliveryName ||
        !trimmedDeliveryPhone ||
        !trimmedDeliveryAddress
      ) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin khách và giao hàng.',
        })
      }
    }

    if (includeQr && (!topicId || !trimmedRecipient || !trimmedMessage)) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ nội dung thiệp và thông tin giao hàng.',
      })
    }

    let normalizedItems
    try {
      normalizedItems = isShopOrder ? await resolveShopItems(items) : await normalizeItemsWithCatalog(items)
      if (!trusted && !isShopOrder) {
        const ids = normalizedItems.map((item) => item.productId).filter(Boolean)
        const catalog = await Product.find({ id: { $in: ids }, deletedAt: null }).select('id sellPrice listPrice costPrice').lean()
        const byId = new Map(catalog.map((product) => [product.id, product]))
        normalizedItems = normalizedItems.map((item) => {
          const product = byId.get(item.productId)
          return { ...item, unitPrice: product ? product.sellPrice || product.listPrice || 0 : 0, unitCost: product?.costPrice || 0 }
        })
      }
    } catch (itemError) {
      if (itemError.status) {
        return res.status(itemError.status).json({
          success: false,
          message: itemError.message,
        })
      }
      throw itemError
    }

    if (isShopOrder && normalizedItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Giỏ hàng trống.',
      })
    }

    let normalizedAddOns = []
    if (!isShopOrder && trusted && addOnItems !== undefined) {
      try {
        normalizedAddOns = normalizeAddOnItems(addOnItems)
      } catch (error) {
        return res.status(400).json({ success: false, message: error.message })
      }
      const duplicate = await findCatalogAccessoryConflict(normalizedAddOns)
      if (duplicate) return res.status(409).json({ success: false, message: `Phụ kiện “${duplicate.name}” đã có trong danh mục. Hãy chọn phụ kiện có sẵn.` })
    }

    const trackingCodeValue = String(shippingTrackingCode || '').trim()
    if (trackingCodeValue) {
      const trackingDuplicates = await findTrackingDuplicates(trackingCodeValue)
      if (trackingDuplicates.length) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_TRACKING_CODE',
          message: `Mã vận đơn “${trackingCodeValue}” đã tồn tại trên đơn khác. Vui lòng nhập mã khác.`,
          duplicates: trackingDuplicates.map((order) => ({
            id: order.id,
            invoiceCode: order.invoiceCode || '',
            customerName: order.customerName || '',
            shippingTrackingCode: order.shippingTrackingCode || '',
          })),
        })
      }
    }

    // Tạo đơn mặc định Chưa giao — chưa trừ kho.
    const productsTotal = calcSubtotal(normalizedItems)
    const money = isShopOrder
      ? calcOrderTotals({
          productsTotal,
          shippingFee,
          codAmount: undefined,
        })
      : calcOrderTotals({
          productsTotal,
          addOnAmount: !trusted ? 0 : addOnItems !== undefined ? sumAddOnItems(normalizedAddOns) : addOnAmount,
          deposit: trusted ? deposit : 0,
          shippingFee,
          actualShippingFee: trusted ? actualShippingFee : 0,
          incidentalAmount: trusted ? incidentalAmount : 0,
          codAmount:
            trusted && req.body.codAmount !== undefined && req.body.codAmount !== ''
              ? codAmount
              : undefined,
        })

    const paidAmountValue = isShopOrder || !trusted
      ? 0
      : Math.max(0, Number(paidAmount) || money.deposit)
    const resolvedPaymentStatus = isShopOrder || !trusted
      ? 'unpaid'
      : inferPaymentStatus({
          deposit: money.deposit,
          paidAmount: paidAmountValue,
          subtotal: money.subtotal,
          paymentStatus,
        })

    const requestId = randomUUID()
    const resolvedOrderDate = parseShipDate(orderDate) || new Date()
    const cardId = includeQr ? randomUUID() : ''
    let invoiceCode = ''
    let request

    for (let attempt = 0; attempt < 8; attempt += 1) {
      invoiceCode = await createUniqueInvoiceCode(resolvedOrderDate)
      try {
        request = await CustomerRequest.create({
          id: requestId,
          invoiceCode,
          cardId,
          topicId: includeQr ? topicId : topicId?.trim() || '',
          customerName: trimmedCustomerName,
          customerPhone: trimmedCustomerPhone,
          source,
          zaloUserId: String(zaloUserId || '').trim(),
          senderName: senderName?.trim() ?? '',
          recipientName: includeQr ? trimmedRecipient : trimmedDeliveryName,
          message: includeQr ? trimmedMessage : '',
          note: note?.trim() ?? '',
          deliveryRecipientName: trimmedDeliveryName || trimmedCustomerName,
          deliveryPhone: trimmedDeliveryPhone,
          deliveryAddress: trimmedDeliveryAddress,
          deliveryDate: deliveryDate?.trim() ?? '',
          deliveryTimeSlot: deliveryTimeSlot?.trim() ?? '',
          deliveryNote: deliveryNote?.trim() ?? '',
          orderDate: resolvedOrderDate,
          shipDate: parseShipDate(shipDate) || parseShipDate(deliveryTimeSlot) ||
            parseShipDate(suggestOrderShipDate(resolvedOrderDate, parseShipDate(deliveryDate))),
          items: normalizedItems,
          productsTotal: money.productsTotal,
          addOnAmount: money.addOnAmount,
          addOnItems: normalizedAddOns,
          subtotal: money.subtotal,
          deposit: money.deposit,
          shippingFee: money.shippingFee,
          actualShippingFee: money.actualShippingFee,
          incidentalAmount: money.incidentalAmount,
          codAmount: isShopOrder
            ? Math.max(0, money.subtotal + money.shippingFee)
            : money.codAmount,
          paidAmount: paidAmountValue,
          paymentStatus: resolvedPaymentStatus,
          paymentNote: paymentNote?.trim() ?? '',
          shippingTrackingCode: trackingCodeValue,
          shippingProvider: String(shippingProvider || '').trim() || 'viettel_post',
          ...(idempotencyKey ? { idempotencyKey } : {}),
          shippingStatus: 'pending',
          monthEndChecked: monthEndChecked === true || monthEndChecked === 'true',
          status: 'pending',
          createdAt: new Date(),
        })
        break
      } catch (error) {
        if (idempotencyKey && error.code === 11000 && /idempotencyKey/.test(JSON.stringify(error.keyPattern || error.message))) {
          const dup = await CustomerRequest.findOne({ idempotencyKey })
          if (dup) return res.status(200).json({ success: true, data: dup.toJSON() })
        }
        if (!isInvoiceCodeConflict(error) || attempt === 7) throw error
      }
    }

    if (includeQr) {
      await Card.create({
        id: cardId,
        label: `Đơn ${invoiceCode} — ${trimmedRecipient}`,
        topicId,
        senderName: senderName?.trim() ?? '',
        recipientName: trimmedRecipient,
        phone: trimmedDeliveryPhone,
        message: trimmedMessage,
        createdAt: new Date(),
      })
    }

    const allowCash =
      !isShopOrder && createCashEntry !== false && createCashEntry !== 'false' && paidAmountValue > 0
    if (allowCash) {
      await maybeCreateIncomeEntry({
        order: request,
        amount: paidAmountValue,
        content: `Thu đơn ${invoiceCode}`,
      })
    }

    const topicLabel = includeQr ? TOPIC_LABELS[topicId] ?? topicId : 'Không QR'
    const sourceLabel =
      source === 'shop' || source === 'zalo'
        ? 'Shop online'
        : source === 'admin'
          ? 'Admin'
          : topicLabel
    const itemSummary =
      normalizedItems.length > 0
        ? normalizedItems.map((item) => `${item.productName}×${item.quantity}`).join(', ')
        : topicLabel

    const notification = await Notification.create({
      id: randomUUID(),
      type: isShopOrder ? 'shop_order' : 'custom_request',
      title: `Đơn mới ${invoiceCode}`,
      body: `${sourceLabel} — ${trimmedCustomerName} (${trimmedCustomerPhone}) · ${itemSummary}`,
      referenceId: requestId,
      read: false,
      createdAt: new Date(),
    })

    await recordOrderEvents(
      requestId,
      [{ type: 'created', to: invoiceCode, note: `Tạo đơn ${invoiceCode} (${sourceLabel})` }],
      authUser?.username || 'khách',
    )

    const notificationData = notification.toJSON()
    emitNewNotification(notificationData)
    emitNewRequest(request.toJSON())
    queueOrderCalendarSync(request)

    res.status(201).json({ success: true, data: request.toJSON() })
  } catch (error) {
    next(error)
  }
})

/** Import nhiều đơn từ Sheet (admin). Không tạo QR; gộp 1 notification. */
router.post('/bulk', requireAuth, async (req, res, next) => {
  try {
    const rawOrders = Array.isArray(req.body?.orders) ? req.body.orders : []
    const createCashEntry = req.body?.createCashEntry !== false && req.body?.createCashEntry !== 'false'

    if (rawOrders.length === 0) {
      return res.status(400).json({ success: false, message: 'Không có đơn để import.' })
    }
    if (rawOrders.length > 300) {
      return res.status(400).json({
        success: false,
        message: 'Tối đa 300 đơn mỗi lần import.',
      })
    }
    const stockBoundOrders = rawOrders.filter((order) => {
      const shipping = order?.shippingStatus
      const cancelled = order?.status === 'cancelled' || shipping === 'cancelled'
      return !cancelled && orderHoldsStock(shipping)
    })
    const catalogProducts = await Product.find({ deletedAt: null })
      .select('id code name sellPrice costPrice colors deletedAt')
      .lean()
    const importShortages = await getStockShortages(
      stockBoundOrders.flatMap((order) =>
        linkOrderItemsToCatalog(normalizeItems(order?.items), catalogProducts),
      ),
    )
    if (importShortages.length && req.body.confirmNegativeStock !== true) {
      return res.status(409).json({
        success: false,
        code: 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED',
        message: 'Các đơn nhập (Đã lên đơn trở lên) sẽ làm tồn kho âm. Vui lòng xác nhận trước khi import.',
        shortages: importShortages,
      })
    }

    if (req.body.confirmColorFallback !== true) {
      const colorMismatches = await getColorMismatches(
        stockBoundOrders.flatMap((order) =>
          linkOrderItemsToCatalog(normalizeItems(order?.items), catalogProducts),
        ),
      )
      if (colorMismatches.length) {
        return res.status(409).json({
          success: false,
          code: 'COLOR_NOT_MATCHED',
          message: 'Có sản phẩm nhiều màu chưa khớp màu. Hãy sửa màu trong Sheet trước khi import.',
          mismatches: colorMismatches,
        })
      }
    }

    const created = []
    const errors = []
    let duplicateCount = 0
    const batchKey = String(req.body?.idempotencyKey || '').trim().slice(0, 100)

    for (let index = 0; index < rawOrders.length; index += 1) {
      const body = rawOrders[index] || {}
      const rowLabel = body.rowLabel || body.stt || index + 1
      // Key theo dòng: client gửi riêng, hoặc batchKey + chỉ số dòng → retry không tạo đơn trùng.
      const rowKey = String(body.idempotencyKey || '').trim() || (batchKey ? `${batchKey}:${index}` : '')
      try {
        if (rowKey && (await CustomerRequest.exists({ idempotencyKey: rowKey }))) {
          duplicateCount += 1
          continue
        }
        const trimmedCustomerName = String(body.customerName || '').trim()
        if (!trimmedCustomerName) {
          throw new Error('Thiếu tên khách hàng.')
        }

        const trimmedCustomerPhone = String(body.customerPhone || '').trim()
        const trimmedDeliveryName =
          String(body.deliveryRecipientName || '').trim() || trimmedCustomerName
        const trimmedDeliveryPhone =
          String(body.deliveryPhone || '').trim() || trimmedCustomerPhone
        const trimmedDeliveryAddress = String(body.deliveryAddress || '').trim()
        const normalizedItems = linkOrderItemsToCatalog(normalizeItems(body.items), catalogProducts)
        const productsTotal =
          Number(body.productsTotal) > 0
            ? Math.max(0, Number(body.productsTotal) || 0)
            : calcSubtotal(normalizedItems)

        const money = calcOrderTotals({
          productsTotal,
          addOnAmount: body.addOnAmount,
          deposit: body.deposit,
          shippingFee: body.shippingFee,
          actualShippingFee: body.actualShippingFee,
          incidentalAmount: body.incidentalAmount,
          codAmount:
            body.codAmount !== undefined && body.codAmount !== ''
              ? body.codAmount
              : undefined,
        })

        const paidAmountValue = Math.max(
          0,
          Number(body.paidAmount) || money.deposit,
        )
        const resolvedPaymentStatus = inferPaymentStatus({
          deposit: money.deposit,
          paidAmount: paidAmountValue,
          subtotal: money.subtotal,
          paymentStatus: body.paymentStatus,
        })

        const requestId = randomUUID()
        const resolvedOrderDate = parseShipDate(body.orderDate) || new Date()
        const requestedCode = String(body.invoiceCode || '').trim().toUpperCase()
        const resolvedShipDate =
          parseShipDate(body.shipDate) ||
          parseShipDate(body.deliveryTimeSlot) ||
          parseShipDate(suggestOrderShipDate(resolvedOrderDate, parseShipDate(body.deliveryDate)))
        const allowedStatus = ['pending', 'waiting_stock', 'arranging', 'ready', 'done', 'reviewed', 'cancelled']
        const allowedShipping = ['pending', 'booking', 'booked', 'shipping', 'delivered', 'delivery_failed', 'returned', 'redelivery', 'cancelled']
        const requestedShippingStatus = allowedShipping.includes(body.shippingStatus)
          ? body.shippingStatus
          : 'pending'
        const isCancelled = body.status === 'cancelled' || requestedShippingStatus === 'cancelled'
        const resolvedStatus = isCancelled ? 'cancelled' : allowedStatus.includes(body.status) ? body.status : 'pending'
        const resolvedShippingStatus = isCancelled ? 'cancelled' : requestedShippingStatus

        let invoiceCode = ''
        if (requestedCode) {
          const taken = await CustomerRequest.exists({ invoiceCode: requestedCode })
          if (!taken) invoiceCode = requestedCode
        }

        let request

        for (let attempt = 0; attempt < 8; attempt += 1) {
          if (!invoiceCode) invoiceCode = await createUniqueInvoiceCode(resolvedOrderDate)
          try {
            request = await CustomerRequest.create({
              id: requestId,
              invoiceCode,
              cardId: '',
              topicId: '',
              customerName: trimmedCustomerName,
              customerPhone: trimmedCustomerPhone,
              source: 'admin',
              zaloUserId: '',
              senderName: '',
              recipientName: trimmedDeliveryName,
              message: '',
              note: String(body.note || '').trim(),
              deliveryRecipientName: trimmedDeliveryName,
              deliveryPhone: trimmedDeliveryPhone,
              deliveryAddress: trimmedDeliveryAddress,
              deliveryDate: String(body.deliveryDate || '').trim(),
              // Slot là chữ tự do (vd "Minh ship"); ngày ship lưu riêng ở shipDate.
              deliveryTimeSlot: String(body.deliveryTimeSlot || '').trim(),
              deliveryNote: String(body.deliveryNote || '').trim(),
              orderDate: resolvedOrderDate,
              shipDate: resolvedShipDate,
              items: normalizedItems,
              productsTotal: money.productsTotal,
              addOnAmount: money.addOnAmount,
              subtotal: money.subtotal,
              deposit: money.deposit,
              shippingFee: money.shippingFee,
              actualShippingFee: money.actualShippingFee,
              incidentalAmount: money.incidentalAmount,
              codAmount: money.codAmount,
              paidAmount: paidAmountValue,
              paymentStatus: resolvedPaymentStatus,
              paymentNote: String(body.paymentNote || '').trim(),
              shippingTrackingCode: String(body.shippingTrackingCode || '').trim(),
              shippingProvider: String(body.shippingProvider || 'viettel_post').trim() || 'viettel_post',
              ...(rowKey ? { idempotencyKey: rowKey } : {}),
              shippingStatus: resolvedShippingStatus,
              monthEndChecked:
                body.monthEndChecked === true || body.monthEndChecked === 'true',
              status: resolvedStatus,
              createdAt: new Date(),
            })
            break
          } catch (error) {
            if (!isInvoiceCodeConflict(error) || attempt === 7) throw error
            invoiceCode = ''
          }
        }

        if (orderHoldsStock(resolvedShippingStatus)) {
          await deductOrderStock(normalizedItems, { orderId: request.id, by: req.user?.username || '', reason: 'import' })
        }
        await recordOrderEvents(request.id, [{ type: 'created', to: invoiceCode, note: `Import từ Sheet: ${invoiceCode}` }], req.user?.username || '')

        if (createCashEntry && paidAmountValue > 0) {
          await maybeCreateIncomeEntry({
            order: request,
            amount: paidAmountValue,
            content: `Thu đơn ${invoiceCode} (import)`,
            date: parseShipDate(body.orderDate) || undefined,
          })
        }

        created.push(request.toJSON())
      } catch (error) {
        errors.push({
          row: rowLabel,
          message: error.message || 'Không tạo được đơn.',
        })
      }
    }

    if (created.length > 0) {
      const notification = await Notification.create({
        id: randomUUID(),
        type: 'order_import', // gộp nhiều đơn: xóa 1 đơn không được xóa thông báo này
        title: `Import ${created.length} đơn từ Sheet`,
        body:
          errors.length > 0
            ? `Thành công ${created.length}, lỗi ${errors.length}.`
            : `Đã nhập ${created.length} đơn hàng.`,
        referenceId: created[0]?.id || '',
        read: false,
        createdAt: new Date(),
      })
      emitNewNotification(notification.toJSON())
      created.forEach((item) => {
        emitNewRequest(item)
        queueOrderCalendarSync(item)
      })
    }

    res.status(201).json({
      success: true,
      data: {
        createdCount: created.length,
        duplicateCount,
        errorCount: errors.length,
        created,
        errors,
      },
    })
  } catch (error) {
    next(error)
  }
})

/** Đơn bị xóa/hủy: giữ bút toán sổ quỹ nhưng gắn cờ để sổ quỹ hiển thị. */
async function setOrderCashVoided(orderIds, voided) {
  if (!orderIds.length) return
  await CashEntry.updateMany({ orderId: { $in: orderIds } }, { $set: { orderVoided: voided } }).catch(() => null)
}

function normalizeIdList(raw) {
  return [
    ...new Set(
      (Array.isArray(raw) ? raw : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean),
    ),
  ]
}

async function purgeExpiredDeletedOrders() {
  const cutoff = orderTrashCutoffDate()
  const expired = await CustomerRequest.find({ deletedAt: { $ne: null, $lte: cutoff } }).select('id').lean()
  await setOrderCashVoided(expired.map((order) => order.id), true)
  const result = await CustomerRequest.deleteMany({
    deletedAt: { $ne: null, $lte: cutoff },
  })
  return result.deletedCount || 0
}

function withTrashMeta(order) {
  const serialized = serializeOrder(order)
  const expiresAt = orderTrashExpiresAt(order.deletedAt)
  const msLeft = expiresAt ? expiresAt.getTime() - Date.now() : 0
  const daysLeft = expiresAt ? Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000))) : 0
  return {
    ...serialized,
    trashExpiresAt: expiresAt?.toISOString?.() ?? null,
    trashDaysLeft: daysLeft,
  }
}

router.get('/tracking-duplicates', requireAuth, async (req, res, next) => {
  try {
    const code = String(req.query.code || '').trim()
    const excludeId = String(req.query.excludeId || '').trim()
    if (!code) {
      return res.json({ success: true, data: [] })
    }
    const duplicates = await findTrackingDuplicates(code, { excludeId })
    res.json({
      success: true,
      data: duplicates.map((order) => ({
        id: order.id,
        invoiceCode: order.invoiceCode || '',
        customerName: order.customerName || '',
        customerPhone: order.customerPhone || '',
        shippingTrackingCode: order.shippingTrackingCode || '',
        shippingStatus: order.shippingStatus || '',
      })),
    })
  } catch (error) {
    next(error)
  }
})

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { status, shippingStatus, paymentStatus, from, to, q, dateField, duplicates, ids } = req.query
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 25))
    const filter = { ...ACTIVE_ORDER_FILTER }

    const statusList = parseCsvQueryParam(status).filter((value) => LIST_ORDER_STATUSES.has(value))
    if (statusList.length) {
      // Legacy `reviewed` maps to arranging on admin UI
      const expanded = new Set()
      for (const value of statusList) {
        if (value === 'arranging') {
          expanded.add('arranging')
          expanded.add('reviewed')
        } else {
          expanded.add(value)
        }
      }
      filter.status = expanded.size === 1 ? [...expanded][0] : { $in: [...expanded] }
    }

    const shippingList = parseCsvQueryParam(shippingStatus).filter((value) =>
      LIST_SHIPPING_STATUSES.has(value),
    )
    if (shippingList.includes('needs_delivery') && shippingList.length === 1) {
      if (!statusList.length) filter.status = { $ne: 'cancelled' }
      filter.shippingStatus = { $nin: ['delivered', 'delivery_failed', 'returned', 'cancelled'] }
    } else {
      const concreteShipping = shippingList.filter((value) => value !== 'needs_delivery')
      if (concreteShipping.length === 1) filter.shippingStatus = concreteShipping[0]
      else if (concreteShipping.length > 1) filter.shippingStatus = { $in: concreteShipping }
    }
    if (paymentStatus) filter.paymentStatus = paymentStatus

    const idList = normalizeIdList(
      typeof ids === 'string'
        ? ids.split(/[,\s]+/)
        : Array.isArray(ids)
          ? ids.flatMap((value) => String(value || '').split(/[,\s]+/))
          : [],
    )
    if (idList.length) filter.id = { $in: idList }

    const clauses = []
    const dateFilter = buildDateRangeFilter(dateField, from, to)
    if (dateFilter) clauses.push(dateFilter)

    if (q?.trim()) {
      const keyword = escapeRegex(q.trim())
      clauses.push({
        $or: [
          { invoiceCode: new RegExp(keyword, 'i') },
          { customerName: new RegExp(keyword, 'i') },
          { customerPhone: new RegExp(keyword, 'i') },
          { deliveryRecipientName: new RegExp(keyword, 'i') },
          { deliveryPhone: new RegExp(keyword, 'i') },
          { deliveryAddress: new RegExp(keyword, 'i') },
          { shippingTrackingCode: new RegExp(keyword, 'i') },
          { 'items.productName': new RegExp(keyword, 'i') },
        ],
      })
    }

    if (clauses.length === 1) Object.assign(filter, clauses[0])
    else if (clauses.length > 1) filter.$and = clauses

    if (duplicates === '1') {
      const groups = await CustomerRequest.aggregate([
        { $match: { ...ACTIVE_ORDER_FILTER, customerPhone: /\d/, shipDate: { $ne: null } } },
        { $group: {
          _id: { phone: '$customerPhone', shipDate: '$shipDate', products: '$items.productName', quantities: '$items.quantity', subtotal: '$subtotal' },
          ids: { $push: '$id' },
          count: { $sum: 1 },
        } },
        { $match: { count: { $gt: 1 } } },
      ])
      const duplicateIds = groups.flatMap((group) => group.ids)
      filter.id = idList.length
        ? { $in: duplicateIds.filter((id) => idList.includes(id)) }
        : { $in: duplicateIds }
    }

    const [total, requests] = await Promise.all([
      CustomerRequest.countDocuments(filter),
      CustomerRequest.find(filter)
        .sort(duplicates === '1' ? { shipDate: -1, customerPhone: 1, createdAt: -1 } : { shipDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ])

    const totalPages = Math.max(1, Math.ceil(total / limit))
    const hasMore = page * limit < total

    res.json({
      success: true,
      data: requests.map((item) => serializeOrder(item)),
      pagination: {
        page,
        limit,
        total,
        hasMore,
        totalPages,
      },
    })
  } catch (error) {
    next(error)
  }
})

router.get('/trash', requireAuth, async (req, res, next) => {
  try {
    const purgedCount = await purgeExpiredDeletedOrders()
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25))
    const filter = { ...DELETED_ORDER_FILTER }
    const q = String(req.query.q || '').trim()

    if (q) {
      const keyword = escapeRegex(q)
      filter.$or = [
        { invoiceCode: new RegExp(keyword, 'i') },
        { customerName: new RegExp(keyword, 'i') },
        { customerPhone: new RegExp(keyword, 'i') },
        { deliveryRecipientName: new RegExp(keyword, 'i') },
        { deliveryPhone: new RegExp(keyword, 'i') },
        { deliveryAddress: new RegExp(keyword, 'i') },
        { shippingTrackingCode: new RegExp(keyword, 'i') },
        { 'items.productName': new RegExp(keyword, 'i') },
      ]
    }

    const [total, rows] = await Promise.all([
      CustomerRequest.countDocuments(filter),
      CustomerRequest.find(filter)
        .sort({ deletedAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ])

    const totalPages = Math.max(1, Math.ceil(total / limit))
    res.json({
      success: true,
      data: rows.map(withTrashMeta),
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total,
        totalPages,
      },
      meta: {
        retentionDays: ORDER_TRASH_RETENTION_DAYS,
        purgedCount,
      },
    })
  } catch (error) {
    next(error)
  }
})

router.post('/trash/restore', requireAuth, async (req, res, next) => {
  try {
    const ids = normalizeIdList(req.body?.ids)
    if (!ids.length) {
      return res.status(400).json({ success: false, message: 'Chưa chọn đơn để khôi phục.' })
    }

    const toRestore = await CustomerRequest.find({ id: { $in: ids }, ...DELETED_ORDER_FILTER })
    if (!toRestore.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn đã xóa.' })
    }

    const restoredIds = toRestore.map((order) => order.id)
    const shortages = await getStockShortages(
      toRestore.filter((order) => orderHoldsStock(order.shippingStatus)).flatMap((order) => order.toObject().items || []),
    )
    if (shortages.length && req.body?.confirmNegativeStock !== true) {
      return res.status(409).json({
        success: false,
        code: 'NEGATIVE_STOCK_CONFIRMATION_REQUIRED',
        message: 'Khôi phục các đơn này sẽ làm tồn kho âm. Vui lòng xác nhận trước khi tiếp tục.',
        shortages,
      })
    }
    const by = req.user?.username || ''
    for (const order of toRestore) {
      if (orderHoldsStock(order.shippingStatus)) {
        await deductOrderStock(order.toObject().items || [], { orderId: order.id, by })
      }
    }
    await CustomerRequest.updateMany(
      { id: { $in: restoredIds }, ...DELETED_ORDER_FILTER },
      { $set: { deletedAt: null } },
    )

    for (const order of toRestore) {
      // Thông báo bị xóa cùng đơn (cùng deletedAt) → hiện lại; đơn hủy trước đó thì gỡ cờ bút toán.
      await Notification.updateMany(
        { referenceId: order.id, type: { $ne: 'order_import' }, deletedAt: order.deletedAt },
        { $set: { deletedAt: null } },
      ).catch(() => null)
      await setOrderCashVoided([order.id], order.status === 'cancelled')
      order.deletedAt = null
      queueOrderCalendarSync(order)
    }

    await recordOrderEventForMany(restoredIds, { type: 'restored', note: 'Khôi phục từ thùng rác' }, by)

    res.json({
      success: true,
      message: `Đã khôi phục ${restoredIds.length} đơn hàng.`,
      data: { restoredCount: restoredIds.length, ids: restoredIds },
    })
  } catch (error) {
    next(error)
  }
})

router.post('/trash/purge', requireAuth, async (req, res, next) => {
  try {
    const ids = normalizeIdList(req.body?.ids)
    if (!ids.length) {
      return res.status(400).json({ success: false, message: 'Chưa chọn đơn để xóa vĩnh viễn.' })
    }

    const toPurge = await CustomerRequest.find({ id: { $in: ids }, ...DELETED_ORDER_FILTER }).lean()
    if (!toPurge.length) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn đã xóa.' })
    }

    const purgeIds = toPurge.map((order) => order.id)
    const result = await CustomerRequest.deleteMany({ id: { $in: purgeIds }, ...DELETED_ORDER_FILTER })
    await setOrderCashVoided(purgeIds, true)
    toPurge.forEach((order) => queueOrderCalendarRemove(order))

    res.json({
      success: true,
      message: `Đã xóa vĩnh viễn ${result.deletedCount || 0} đơn hàng.`,
      data: { deletedCount: result.deletedCount || 0, ids: purgeIds },
    })
  } catch (error) {
    next(error)
  }
})

router.post('/trash/empty', requireAuth, async (req, res, next) => {
  try {
    const toPurge = await CustomerRequest.find(DELETED_ORDER_FILTER).lean()
    const result = await CustomerRequest.deleteMany(DELETED_ORDER_FILTER)
    await setOrderCashVoided(toPurge.map((order) => order.id), true)
    toPurge.forEach((order) => queueOrderCalendarRemove(order))
    res.json({
      success: true,
      message: `Đã dọn hết thùng rác (${result.deletedCount || 0} đơn).`,
      data: { deletedCount: result.deletedCount || 0 },
    })
  } catch (error) {
    next(error)
  }
})

/** Nhật ký thay đổi của đơn, mới nhất trước. */
router.get('/:id/history', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200))
    const events = await OrderEvent.find({ orderId: req.params.id }).sort({ at: -1, _id: -1 }).limit(limit)
    res.json({ success: true, data: events.map((event) => event.toJSON()) })
  } catch (error) {
    next(error)
  }
})

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const includeDeleted = req.query.includeDeleted === '1'
    const request = await CustomerRequest.findOne({
      id: req.params.id,
      ...(includeDeleted ? {} : ACTIVE_ORDER_FILTER),
    }).lean()

    if (!request) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy yêu cầu.' })
    }

    res.json({
      success: true,
      data: request.deletedAt ? withTrashMeta(request) : serializeOrder(request),
    })
  } catch (error) {
    next(error)
  }
})

const reply = (status, payload) => ({ status, payload })

/**
 * Logic sửa 1 đơn (dùng cho PATCH /:id và POST /bulk-update).
 * Trả { status, payload } — không ghi thẳng vào res để gọi lặp được.
 */
async function patchOrder(orderId, body, by = '') {
  const existing = await CustomerRequest.findOne({ id: orderId, ...ACTIVE_ORDER_FILTER })
  if (!existing) {
    return reply(404, { success: false, message: 'Không tìm thấy yêu cầu.' })
  }
  const previousDateKey = resolveOrderDateKey(existing)
  const previousShippingStatus = existing.shippingStatus || 'pending'
  // toObject(): spread subdoc mongoose làm mất productId/quantity → kho bị trừ/hoàn sai.
  const before = existing.toObject()
  const previousItems = before.items || []

  const {
    status,
    shippingProvider,
    shippingTrackingCode,
    shippingStatus,
    note,
    deliveryRecipientName,
    deliveryPhone,
    deliveryAddress,
    deliveryDate,
    deliveryTimeSlot,
    deliveryNote,
    orderDate,
    shipDate,
    items,
    addOnItems,
    addOnAmount,
    subtotal,
    deposit,
    shippingFee,
    actualShippingFee,
    incidentalAmount,
    codAmount,
    paidAmount,
    paymentStatus,
    paymentNote,
    customerName,
    customerPhone,
    monthEndChecked,
    createCashEntry,
  } = body

  const previousPaid = existing.paidAmount || 0
  const wasCancelled = existing.status === 'cancelled' || existing.shippingStatus === 'cancelled'
  // COD tự tính trước khi sửa: nếu COD đang lưu khác giá trị này thì là COD nhập tay → giữ.
  const previousAutoCod = calcOrderTotals({
    productsTotal: existing.productsTotal || calcSubtotal(previousItems),
    addOnAmount: existing.addOnAmount,
    deposit: existing.deposit,
    shippingFee: existing.shippingFee,
    actualShippingFee: existing.actualShippingFee,
    incidentalAmount: existing.incidentalAmount,
  }).codAmount
  const codWasManual = (Number(existing.codAmount) || 0) !== previousAutoCod

  if (status) {
    const allowed = ['pending', 'waiting_stock', 'arranging', 'ready', 'done', 'reviewed', 'cancelled']
    if (!allowed.includes(status)) {
      return reply(400, { success: false, message: 'Trạng thái không hợp lệ.' })
    }
    existing.status = status
  }

  if (shippingProvider !== undefined) existing.shippingProvider = shippingProvider.trim()
  if (shippingTrackingCode !== undefined) {
    const trackingCodeValue = String(shippingTrackingCode ?? '').trim()
    if (trackingCodeValue) {
      const trackingDuplicates = await findTrackingDuplicates(trackingCodeValue, {
        excludeId: existing.id,
      })
      if (trackingDuplicates.length) {
        return reply(409, {
          success: false,
          code: 'DUPLICATE_TRACKING_CODE',
          message: `Mã vận đơn “${trackingCodeValue}” đã tồn tại trên đơn khác. Vui lòng nhập mã khác.`,
          duplicates: trackingDuplicates.map((order) => ({
            id: order.id,
            invoiceCode: order.invoiceCode || '',
            customerName: order.customerName || '',
            shippingTrackingCode: order.shippingTrackingCode || '',
          })),
        })
      }
    }
    existing.shippingTrackingCode = trackingCodeValue
  }

  if (shippingStatus) {
    const allowedShipping = ['pending', 'booking', 'booked', 'shipping', 'delivered', 'delivery_failed', 'returned', 'redelivery', 'cancelled']
    if (!allowedShipping.includes(shippingStatus)) {
      return reply(400, {
        success: false,
        message: 'Trạng thái vận chuyển không hợp lệ.',
      })
    }
    existing.shippingStatus = shippingStatus
  }
  if (status === 'cancelled' || shippingStatus === 'cancelled') {
    existing.status = 'cancelled'
    existing.shippingStatus = 'cancelled'
  } else if (status && existing.shippingStatus === 'cancelled') {
    existing.shippingStatus = 'pending'
  } else if (shippingStatus && existing.status === 'cancelled') {
    existing.status = 'pending'
  }

  if (note !== undefined) existing.note = note.trim()
  if (customerName !== undefined) existing.customerName = customerName.trim()
  if (customerPhone !== undefined) existing.customerPhone = customerPhone.trim()
  if (deliveryRecipientName !== undefined) {
    existing.deliveryRecipientName = deliveryRecipientName.trim()
  }
  if (deliveryPhone !== undefined) existing.deliveryPhone = deliveryPhone.trim()
  if (deliveryAddress !== undefined) existing.deliveryAddress = deliveryAddress.trim()
  if (deliveryDate !== undefined) existing.deliveryDate = deliveryDate.trim()
  if (deliveryTimeSlot !== undefined) existing.deliveryTimeSlot = deliveryTimeSlot.trim()
  if (deliveryNote !== undefined) existing.deliveryNote = deliveryNote.trim()
  if (orderDate !== undefined) existing.orderDate = parseShipDate(orderDate) || existing.orderDate
  if (shipDate !== undefined) existing.shipDate = parseShipDate(shipDate)
  if (paymentNote !== undefined) existing.paymentNote = paymentNote.trim()
  if (monthEndChecked !== undefined) {
    existing.monthEndChecked = monthEndChecked === true || monthEndChecked === 'true'
  }

  if (items !== undefined) {
    existing.items = await normalizeItemsWithCatalog(items)
  }

  let normalizedAddOns
  if (addOnItems !== undefined) {
    try {
      normalizedAddOns = normalizeAddOnItems(addOnItems)
    } catch (error) {
      return reply(400, { success: false, message: error.message })
    }
    const duplicate = await findCatalogAccessoryConflict(normalizedAddOns)
    if (duplicate) return reply(409, { success: false, message: `Phụ kiện “${duplicate.name}” đã có trong danh mục. Hãy chọn phụ kiện có sẵn.` })
    existing.addOnItems = normalizedAddOns
  } else if (addOnAmount !== undefined) {
    existing.addOnItems = []
  }

  const shouldRecalcMoney =
    items !== undefined ||
    addOnItems !== undefined ||
    addOnAmount !== undefined ||
    deposit !== undefined ||
    shippingFee !== undefined ||
    actualShippingFee !== undefined ||
    incidentalAmount !== undefined ||
    codAmount !== undefined ||
    subtotal !== undefined

  if (shouldRecalcMoney) {
    const productsTotal =
      items !== undefined ? calcSubtotal(existing.items) : existing.productsTotal || calcSubtotal(existing.items || [])
    const money = calcOrderTotals({
      productsTotal,
      addOnAmount: normalizedAddOns !== undefined
        ? sumAddOnItems(normalizedAddOns)
        : addOnAmount !== undefined ? addOnAmount : existing.addOnAmount,
      deposit: deposit !== undefined ? deposit : existing.deposit,
      shippingFee: shippingFee !== undefined ? shippingFee : existing.shippingFee,
      actualShippingFee:
        actualShippingFee !== undefined ? actualShippingFee : existing.actualShippingFee,
      incidentalAmount:
        incidentalAmount !== undefined ? incidentalAmount : existing.incidentalAmount,
      codAmount: codAmount !== undefined ? codAmount : undefined,
    })
    existing.productsTotal = money.productsTotal
    existing.addOnAmount = money.addOnAmount
    existing.subtotal =
      subtotal !== undefined && items === undefined
        ? Math.max(0, Number(subtotal) || 0)
        : money.subtotal
    existing.deposit = money.deposit
    existing.shippingFee = money.shippingFee
    existing.actualShippingFee = money.actualShippingFee
    existing.incidentalAmount = money.incidentalAmount
    if (codAmount !== undefined || !codWasManual) existing.codAmount = money.codAmount
  }

  if (paidAmount !== undefined) existing.paidAmount = Math.max(0, Number(paidAmount) || 0)

  if (paymentStatus !== undefined) {
    if (!PAYMENT_STATUSES.includes(paymentStatus)) {
      return reply(400, { success: false, message: 'Trạng thái thanh toán không hợp lệ.' })
    }
    existing.paymentStatus = paymentStatus
  } else if (shouldRecalcMoney || paidAmount !== undefined) {
    existing.paymentStatus = inferPaymentStatus({
      deposit: existing.deposit,
      paidAmount: existing.paidAmount,
      subtotal: existing.subtotal,
    })
  }

  if (!existing.invoiceCode) {
    existing.invoiceCode = fallbackInvoiceCode(existing.id)
  }
  if (!existing.deliveryRecipientName) {
    existing.deliveryRecipientName = existing.customerName || 'Khách'
  }
  if (!existing.orderDate) {
    existing.orderDate = existing.createdAt || new Date()
  }
  if (!existing.shipDate) {
    existing.shipDate = parseFlexibleDate(existing.deliveryTimeSlot) ||
      parseFlexibleDate(suggestOrderShipDate(existing.orderDate, parseFlexibleDate(existing.deliveryDate)))
  }
  if (!['pending', 'waiting_stock', 'arranging', 'ready', 'done', 'reviewed', 'cancelled'].includes(existing.status)) {
    existing.status = 'pending'
  }
  if (!['pending', 'booking', 'booked', 'shipping', 'delivered', 'delivery_failed', 'returned', 'redelivery', 'cancelled'].includes(existing.shippingStatus)) {
    existing.shippingStatus = 'pending'
  }
  if (!PAYMENT_STATUSES.includes(existing.paymentStatus)) {
    existing.paymentStatus = inferPaymentStatus({
      deposit: existing.deposit,
      paidAmount: existing.paidAmount,
      subtotal: existing.subtotal,
    })
  }

  const stockArgs = {
    orderId: existing.id,
    by,
    previousShippingStatus,
    nextShippingStatus: existing.shippingStatus || 'pending',
    previousItems,
    nextItems: existing.items || [],
  }
  try {
    await syncOrderStockChange({
      ...stockArgs,
      confirmNegativeStock: body.confirmNegativeStock === true,
      confirmColorFallback: body.confirmColorFallback === true,
    })
  } catch (stockError) {
    if (['NEGATIVE_STOCK_CONFIRMATION_REQUIRED', 'COLOR_NOT_MATCHED'].includes(stockError.code)) {
      return reply(409, {
        success: false,
        code: stockError.code,
        message: stockError.message,
        shortages: stockError.shortages || [],
        mismatches: stockError.mismatches || [],
      })
    }
    throw stockError
  }

  try {
    await existing.save()
  } catch (saveError) {
    // Kho đã đổi mà đơn chưa lưu được → đảo kho về như cũ.
    await syncOrderStockChange({
      orderId: existing.id,
      by,
      previousShippingStatus: stockArgs.nextShippingStatus,
      nextShippingStatus: previousShippingStatus,
      previousItems: stockArgs.nextItems,
      nextItems: previousItems,
      confirmNegativeStock: true,
      confirmColorFallback: true,
    }).catch(() => null)
    throw saveError
  }

  await recordOrderEvents(existing.id, diffOrderEvents(before, existing.toObject()), by)

  const isCancelled = existing.status === 'cancelled' || existing.shippingStatus === 'cancelled'
  if (isCancelled !== wasCancelled) await setOrderCashVoided([existing.id], isCancelled)

  if (createCashEntry !== false && createCashEntry !== 'false') {
    if (existing.paidAmount > previousPaid) {
      await maybeCreateIncomeEntry({
        order: existing,
        amount: existing.paidAmount,
        content: `Thu bổ sung đơn ${existing.invoiceCode}`,
        existingDeposit: previousPaid,
      })
    } else if (existing.paidAmount < previousPaid) {
      await CashEntry.create({
        id: randomUUID(),
        type: 'expense',
        date: new Date(),
        amount: previousPaid - existing.paidAmount,
        content: `Hoàn tiền đơn ${existing.invoiceCode}`,
        note: existing.invoiceCode,
        counterparty: existing.customerName,
        isDebt: false,
        orderId: existing.id,
        orderVoided: isCancelled,
        createdAt: new Date(),
      })
    }
  }

  queueOrderCalendarSync(existing, { previousDateKey })

  return reply(200, { success: true, data: existing.toJSON() })
}

router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await patchOrder(req.params.id, req.body || {}, req.user?.username || '')
    res.status(result.status).json(result.payload)
  } catch (error) {
    next(error)
  }
})

const BULK_UPDATE_MAX = 200

/** Cập nhật hàng loạt: mỗi đơn đi qua đúng logic PATCH /:id (kho, cờ xác nhận, nhật ký). */
router.post('/bulk-update', requireAuth, async (req, res, next) => {
  try {
    const ids = normalizeIdList(req.body?.ids)
    if (!ids.length) return res.status(400).json({ success: false, message: 'Chưa chọn đơn để cập nhật.' })
    if (ids.length > BULK_UPDATE_MAX) {
      return res.status(400).json({ success: false, message: `Tối đa ${BULK_UPDATE_MAX} đơn mỗi lần.` })
    }
    const rawSet = req.body?.set && typeof req.body.set === 'object' ? req.body.set : {}
    const set = {}
    for (const key of ['status', 'shippingStatus', 'paymentStatus', 'monthEndChecked']) {
      if (rawSet[key] !== undefined && rawSet[key] !== null && rawSet[key] !== '') set[key] = rawSet[key]
    }
    if (!Object.keys(set).length) {
      return res.status(400).json({ success: false, message: 'Chưa chọn thông tin cần cập nhật.' })
    }
    const body = {
      ...set,
      confirmNegativeStock: req.body?.confirmNegativeStock === true,
      confirmColorFallback: req.body?.confirmColorFallback === true,
    }
    const by = req.user?.username || ''

    const results = []
    for (const id of ids) {
      try {
        const { status, payload } = await patchOrder(id, body, by)
        results.push(
          payload.success
            ? { id, ok: true, status, data: payload.data }
            : {
                id,
                ok: false,
                status,
                code: payload.code,
                message: payload.message,
                shortages: payload.shortages,
                mismatches: payload.mismatches,
              },
        )
      } catch (error) {
        results.push({ id, ok: false, status: 500, message: error.message || 'Không cập nhật được đơn.' })
      }
    }
    const okCount = results.filter((item) => item.ok).length
    res.json({
      success: true,
      message: `Đã cập nhật ${okCount}/${ids.length} đơn.`,
      data: { okCount, failCount: ids.length - okCount, results },
    })
  } catch (error) {
    next(error)
  }
})

/** Ghi thu / hoàn tiền cho đơn: tạo CashEntry + cập nhật paidAmount/paymentStatus. */
router.post('/:id/payments', requireAuth, async (req, res, next) => {
  try {
    const kind = req.body?.kind === 'refund' ? 'refund' : req.body?.kind === 'receipt' ? 'receipt' : ''
    const amount = Math.trunc(Number(req.body?.amount))
    if (!kind || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Loại giao dịch hoặc số tiền không hợp lệ.' })
    }
    const order = await CustomerRequest.findOne({ id: req.params.id, ...ACTIVE_ORDER_FILTER })
    if (!order) return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng.' })
    if (kind === 'refund' && amount > (order.paidAmount || 0)) {
      return res.status(400).json({ success: false, message: 'Số tiền hoàn lớn hơn số đã thu.' })
    }

    const key = String(req.body?.idempotencyKey || '').trim().slice(0, 100)
    try {
      await CashEntry.create({
        id: key ? `pay:${order.id}:${key}` : randomUUID(),
        type: kind === 'refund' ? 'expense' : 'income',
        date: new Date(),
        amount,
        content: `${kind === 'refund' ? 'Hoàn tiền' : 'Thu tiền'} đơn ${order.invoiceCode}`,
        note: [order.invoiceCode, String(req.body?.method || '').trim()].filter(Boolean).join(' · '),
        counterparty: order.customerName,
        isDebt: false,
        orderId: order.id,
        createdAt: new Date(),
      })
    } catch (error) {
      if (error.code === 11000) return res.json({ success: true, data: order.toJSON() }) // đã ghi (retry)
      throw error
    }

    // Theo sổ QOA: mọi khoản khách chuyển là "Cọc + CK" (Ny nhận) → COD tự giảm/tăng theo.
    const delta = kind === 'refund' ? -amount : amount
    const updated = await CustomerRequest.findOneAndUpdate(
      { id: order.id, ...ACTIVE_ORDER_FILTER },
      { $inc: { paidAmount: delta } },
      { new: true },
    )
    const moneyOf = (deposit, codAmount) => calcOrderTotals({
      productsTotal: updated.productsTotal,
      addOnAmount: updated.addOnAmount,
      deposit,
      shippingFee: updated.shippingFee,
      actualShippingFee: updated.actualShippingFee,
      incidentalAmount: updated.incidentalAmount,
      codAmount,
    })
    const previousDeposit = Number(updated.deposit) || 0
    const codWasAuto = (Number(updated.codAmount) || 0) === moneyOf(previousDeposit).codAmount
    updated.deposit = Math.max(0, previousDeposit + delta)
    if (codWasAuto) updated.codAmount = moneyOf(updated.deposit).codAmount
    updated.paymentStatus = inferPaymentStatus({
      deposit: updated.deposit,
      paidAmount: updated.paidAmount,
      subtotal: updated.subtotal,
    })
    await updated.save()
    await recordOrderEvents(
      order.id,
      [{
        type: 'payment',
        from: order.paidAmount || 0,
        to: updated.paidAmount,
        note: `${kind === 'refund' ? 'Hoàn tiền' : 'Thu tiền'} ${amount.toLocaleString('vi-VN')}đ${req.body?.method ? ` · ${String(req.body.method).trim()}` : ''}`,
      }],
      req.user?.username || '',
    )
    res.status(201).json({ success: true, data: updated.toJSON() })
  } catch (error) {
    next(error)
  }
})

router.post('/bulk-delete', requireAuth, async (req, res, next) => {
  try {
    const ids = [
      ...new Set(
        (Array.isArray(req.body?.ids) ? req.body.ids : [])
          .map((id) => String(id || '').trim())
          .filter(Boolean),
      ),
    ]

    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Chưa chọn đơn để xóa.' })
    }

    const toDelete = await CustomerRequest.find({ id: { $in: ids }, ...ACTIVE_ORDER_FILTER }).lean()
    const activeIds = toDelete.map((order) => order.id)
    const by = req.user?.username || ''
    for (const order of toDelete) {
      if (orderHoldsStock(order.shippingStatus)) {
        await restoreOrderStock(order.items || [], { orderId: order.id, by })
      }
    }
    const deletedAt = new Date()
    const result = activeIds.length
      ? await CustomerRequest.updateMany(
          { id: { $in: activeIds }, ...ACTIVE_ORDER_FILTER },
          { $set: { deletedAt } },
        )
      : { modifiedCount: 0 }
    toDelete.forEach((order) => queueOrderCalendarRemove(order))
    if (activeIds.length) {
      await Notification.updateMany(
        { referenceId: { $in: activeIds }, type: { $ne: 'order_import' }, ...ACTIVE_NOTIFICATION_FILTER },
        { $set: { deletedAt, read: true } },
      ).catch(() => null)
      await setOrderCashVoided(activeIds, true)
      await recordOrderEventForMany(activeIds, { type: 'deleted', note: 'Chuyển vào thùng rác' }, by)
    }

    res.json({
      success: true,
      message: `Đã chuyển ${result.modifiedCount || 0} đơn vào thùng rác.`,
      data: { deletedCount: result.modifiedCount || 0 },
    })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const deletedAt = new Date()
    const existing = await CustomerRequest.findOneAndUpdate(
      { id: req.params.id, ...ACTIVE_ORDER_FILTER },
      { $set: { deletedAt } },
    )
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng.' })
    }

    const by = req.user?.username || ''
    if (orderHoldsStock(existing.shippingStatus)) {
      await restoreOrderStock(existing.toObject().items || [], { orderId: existing.id, by })
    }

    queueOrderCalendarRemove(existing)
    await Notification.updateMany(
      { referenceId: existing.id, type: { $ne: 'order_import' }, ...ACTIVE_NOTIFICATION_FILTER },
      { $set: { deletedAt, read: true } },
    ).catch(() => null)
    await setOrderCashVoided([existing.id], true)
    await recordOrderEvents(existing.id, [{ type: 'deleted', note: 'Chuyển vào thùng rác' }], by)

    res.json({
      success: true,
      message: `Đã chuyển đơn ${existing.invoiceCode} vào thùng rác.`,
      data: { id: existing.id },
    })
  } catch (error) {
    next(error)
  }
})

export default router
