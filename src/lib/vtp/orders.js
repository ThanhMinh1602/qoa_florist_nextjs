import 'server-only'
import { vtpFetch } from './client.js'

// VTP_DRY_RUN=1: không gọi mạng, trả dữ liệu giả (dùng khi test).
export const isDryRun = () => process.env.VTP_DRY_RUN === '1'
if (isDryRun()) console.warn('[vtp] VTP_DRY_RUN=1: KHÔNG gọi VTP thật')

async function call(path, body, method = 'POST') {
  const { status, json } = await vtpFetch(path, { method, body })
  if (status !== 200 || !json || json.error || (json.status != null && Number(json.status) !== 200)) {
    throw new Error(json?.message || `VTP lỗi (HTTP ${status})`)
  }
  return json
}

/** Kho gửi của tài khoản VTP (đọc). */
export async function vtpListInventory() {
  if (isDryRun()) {
    return [{ groupaddressId: 1111, cusId: 2222, name: 'Kho thử', phone: '0901234567', address: '1 Lê Lợi, Bến Nghé, Quận 1, TP HCM', provinceId: 2, districtId: 43, wardsId: 620 }]
  }
  const json = await call('/v2/user/listInventory', undefined, 'GET')
  return (Array.isArray(json.data) ? json.data : []).map((w) => ({
    groupaddressId: Number(w.groupaddressId) || 0, cusId: Number(w.cusId) || 0, name: String(w.name || ''), phone: String(w.phone || ''),
    address: String(w.address || ''), provinceId: Number(w.provinceId) || 0, districtId: Number(w.districtId) || 0, wardsId: Number(w.wardsId) || 0,
  }))
}

/**
 * Đọc-only (getPriceAllNlp): đổi địa chỉ chữ → ID + báo giá các dịch vụ.
 * → { receiverIds:{provinceId,districtId,wardId}, receiverText, services:[{code,name,fee,time}] }
 */
export async function vtpResolve({ senderAddress, receiverAddress, weight, price, cod, service, serviceAdd }) {
  if (isDryRun()) {
    return { receiverIds: { provinceId: 38, districtId: 428, wardId: 8060 }, receiverText: receiverAddress, services: [{ code: service, name: 'Dry run', fee: 16500, time: '' }] }
  }
  const json = await call('/v2/order/getPriceAllNlp', {
    SENDER_ADDRESS: senderAddress, RECEIVER_ADDRESS: receiverAddress, PRODUCT_TYPE: 'HH', PRODUCT_WEIGHT: weight, PRODUCT_PRICE: price,
    MONEY_COLLECTION: String(cod || 0), PRODUCT_LENGTH: 0, PRODUCT_WIDTH: 0, PRODUCT_HEIGHT: 0, TYPE: 1, ORDER_SERVICE: service, ORDER_SERVICE_ADD: serviceAdd || '',
  })
  const r = json.RECEIVER_ADDRESS || {}
  return {
    receiverIds: { provinceId: Number(r.PROVINCE_ID) || 0, districtId: Number(r.DISTRICT_ID) || 0, wardId: Number(r.WARD_ID) || 0 },
    receiverText: String(r.ADDRESS || ''),
    services: (json.RESULT || []).map((x) => ({ code: x.MA_DV_CHINH, name: x.TEN_DICHVU, fee: Number(x.GIA_CUOC) || 0, time: x.THOI_GIAN || '' })),
  }
}

/** Tạo đơn THẬT (vào "Chờ lấy", không có nháp). → data { ORDER_NUMBER, MONEY_TOTAL, ... } */
export async function vtpCreateOrder(payload) {
  if (isDryRun()) return { ORDER_NUMBER: `DRY${Date.now()}${Math.floor(Math.random() * 1000)}`, MONEY_TOTAL: 16500 }
  return (await call('/v2/order/createOrder', payload)).data
}

/** Hủy đơn (UpdateOrder TYPE 4). */
export async function vtpCancelOrder(orderNumber, note = '') {
  if (isDryRun()) return
  await call('/v2/order/UpdateOrder', { TYPE: 4, ORDER_NUMBER: orderNumber, NOTE: note })
}

const LABEL_TYPE = { A5: 1, A6: 2, A7: 100 }

export async function vtpPrintUrl(codes, { size = 'A6', showPostage = true } = {}) {
  let printCode = `DRYPRINT${Date.now()}`
  if (!isDryRun()) {
    const json = await call('/v2/order/printing-code', { EXPIRY_TIME: Date.now() + 24 * 3600_000, ORDER_ARRAY: codes })
    printCode = json.message
  }
  const type = LABEL_TYPE[size] || 2
  return `https://digitalize.viettelpost.vn/DigitalizePrint/report.do?type=${type}&bill=${encodeURIComponent(printCode)}&showPostage=${showPostage ? 1 : 0}`
}
