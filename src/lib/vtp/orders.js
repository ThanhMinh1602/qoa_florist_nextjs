import 'server-only'
import { vtpFetch } from './client.js'

// VTP_DRY_RUN=1: không gọi mạng, trả dữ liệu giả (dùng khi test).
export const isDryRun = () => process.env.VTP_DRY_RUN === '1'
if (isDryRun()) console.warn('[vtp] VTP_DRY_RUN=1: KHÔNG gọi VTP thật')

async function call(path, body) {
  const { status, json } = await vtpFetch(path, { method: 'POST', body })
  if (status !== 200 || !json || json.error || (json.status != null && Number(json.status) !== 200)) {
    throw new Error(json?.message || `VTP lỗi (HTTP ${status})`)
  }
  return json
}

/** → data { ORDER_NUMBER, MONEY_TOTAL, KPI_HT, ... } */
export async function vtpCreateOrder(payload) {
  if (isDryRun()) {
    return { ORDER_NUMBER: `DRY${Date.now()}${Math.floor(Math.random() * 1000)}`, MONEY_TOTAL: 22000, MONEY_COLLECTION: payload.MONEY_COLLECTION, KPI_HT: 48 }
  }
  return (await call('/v2/order/createOrderNlp', payload)).data
}

/** type 1 duyệt, 4 hủy, 5 xóa đơn đã hủy */
export async function vtpUpdateOrder(type, orderNumber, note = '') {
  if (isDryRun()) return
  await call('/v2/order/UpdateOrder', { TYPE: type, ORDER_NUMBER: orderNumber, NOTE: note })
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
