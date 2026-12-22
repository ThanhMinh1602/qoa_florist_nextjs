import { normalizeName } from './status.js'

// Cột của file «Quản lý vận đơn → Xuất Excel» (viettelpost.vn). Khớp theo tiền tố tên cột đã bỏ dấu.
const COLUMNS = {
  orderNumber: 'ma van don',
  statusName: 'trang thai',
  reason: 'ly do',
  codReconcile: 'trang thai doi soat cod',
  statusDate: 'ngay chuyen trang thai',
  codCollected: 'tien thu ho',
  totalFee: 'tong phi',
  receiverName: 'nguoi nhan',
}

const toMoney = (value) => {
  const digits = String(value ?? '').replace(/[^\d-]/g, '')
  return digits ? Number(digits) : 0
}

/**
 * Đọc mảng 2 chiều (sheet_to_json header:1) của file VTP thành dòng chuẩn hóa.
 * @returns {{ rows: object[], error?: string }}
 */
export function parseVtpExportRows(sheetRows = []) {
  const headerIndex = sheetRows.findIndex((row) => row.some((cell) => normalizeName(cell) === COLUMNS.orderNumber))
  if (headerIndex < 0) return { rows: [], error: 'Không thấy cột "Mã Vận Đơn" — hãy dùng file Xuất Excel từ Quản lý vận đơn của Viettel Post.' }
  const header = sheetRows[headerIndex].map(normalizeName)
  const col = {}
  for (const [field, name] of Object.entries(COLUMNS)) {
    // "trang thai" phải khớp đúng, không ăn nhầm "trang thai doi soat cod"/"trang thai thanh toan".
    col[field] = field === 'statusName' ? header.indexOf(name) : header.findIndex((h) => h.startsWith(name))
  }
  const rows = []
  for (const row of sheetRows.slice(headerIndex + 1)) {
    const orderNumber = String(row[col.orderNumber] ?? '').trim()
    if (!/^[A-Za-z0-9]{6,30}$/.test(orderNumber)) continue
    const cell = (field) => (col[field] >= 0 ? String(row[col[field]] ?? '').trim() : '')
    rows.push({
      orderNumber,
      statusName: cell('statusName'),
      reason: cell('reason'),
      codReconcile: cell('codReconcile'),
      statusDate: cell('statusDate'),
      codCollected: col.codCollected >= 0 ? toMoney(row[col.codCollected]) : null,
      totalFee: col.totalFee >= 0 ? toMoney(row[col.totalFee]) : 0,
      receiverName: cell('receiverName'),
    })
  }
  return { rows }
}
