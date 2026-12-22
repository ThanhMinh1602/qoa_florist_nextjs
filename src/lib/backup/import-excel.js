import { createHash } from 'node:crypto'
import ExcelJS from 'exceljs'
import mongoose from 'mongoose'

const { BSON } = mongoose.mongo

export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024
const MAX_DOCUMENTS = 100_000
const MAX_COLLECTIONS = 100
const MAX_SHEETS = 250
const BATCH_SIZE = 250

// Không bao giờ ghi đè tài khoản/token từ file backup (export đã bỏ bí mật).
const NEVER_IMPORT = new Set(['users', 'googlecalendarintegrations'])
const STATE_COLLECTIONS = new Set(['_qoa_backup_state', '_qoa_backup_runs'])

function invalid(message) {
  throw new Error(`File backup không hợp lệ: ${message}`)
}

function cellString(row, column) {
  const value = row.getCell(column).value
  return typeof value === 'string' ? value : ''
}

export async function parseExcelBackup(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_BACKUP_FILE_BYTES) {
    invalid('file trống hoặc vượt quá 50 MB.')
  }
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    invalid('không đọc được định dạng Excel .xlsx.')
  }
  const info = workbook.getWorksheet('Thong tin')
  if (!info || cellString(info.getRow(1), 1) !== 'Database gốc' || cellString(info.getRow(4), 1) !== 'Collection') {
    invalid('thiếu sheet Thong tin của file xuất từ QOA.')
  }
  const dataSheets = workbook.worksheets.filter((sheet) => sheet !== info)
  if (dataSheets.length > MAX_SHEETS) invalid('quá nhiều sheet dữ liệu.')
  const entries = []
  const skipped = []
  const usedSheets = new Set()
  const usedCollections = new Set()
  let nextSheet = 0
  let totalRows = 0

  for (let index = 5; index <= info.rowCount; index += 1) {
    const row = info.getRow(index)
    const collection = cellString(row, 1)
    if (!collection && row.values.length <= 1) continue
    if (!collection || collection.startsWith('system.') || STATE_COLLECTIONS.has(collection) || collection.includes('\0') || usedCollections.has(collection)) {
      invalid(`tên collection ở dòng ${index} không hợp lệ.`)
    }
    usedCollections.add(collection)
    if (usedCollections.size > MAX_COLLECTIONS) invalid('quá nhiều collection.')
    const declaredRows = row.getCell(2).value
    const partCount = row.getCell(3).value
    if (!Number.isSafeInteger(declaredRows) || declaredRows < 0 || !Number.isSafeInteger(partCount) || partCount < 1) {
      invalid(`số bản ghi hoặc số sheet của ${collection} không hợp lệ.`)
    }
    let sheets
    const sheetNames = cellString(row, 4)
    if (sheetNames) {
      try {
        const names = JSON.parse(sheetNames)
        if (!Array.isArray(names) || names.length !== partCount || names.some((name) => typeof name !== 'string')) throw new Error()
        sheets = names.map((name) => workbook.getWorksheet(name))
      } catch {
        invalid(`danh sách sheet của ${collection} không hợp lệ.`)
      }
    } else {
      // Older QOA exports stored sheet count but not the names; sheet order is stable.
      sheets = dataSheets.slice(nextSheet, nextSheet + partCount)
      nextSheet += partCount
    }
    if (sheets.length !== partCount || sheets.some((sheet) => !sheet || sheet === info || usedSheets.has(sheet.id))) {
      invalid(`không tìm thấy đủ sheet của ${collection}.`)
    }
    const documents = []
    const ids = new Set()
    for (const sheet of sheets) {
      usedSheets.add(sheet.id)
      const header = sheet.getRow(1).values
      const rawColumn = header.indexOf('__ejson')
      // Bản ghi dài được chia sang các cột __ejson_2, __ejson_3... → nối lại.
      const rawColumns = [rawColumn, ...header.map((name, column) => (/^__ejson_\d+$/.test(name) ? column : 0)).filter(Boolean)]
      if (header.indexOf('_id') < 1 || rawColumn < 1) invalid(`sheet ${sheet.name} thiếu cột dữ liệu gốc.`)
      sheet.eachRow({ includeEmpty: false }, (dataRow, rowNumber) => {
        if (rowNumber === 1) return
        const raw = rawColumns.map((column) => cellString(dataRow, column)).join('')
        if (!raw) invalid(`sheet ${sheet.name}, dòng ${rowNumber} thiếu __ejson.`)
        let document
        try {
          document = BSON.EJSON.parse(raw, { relaxed: false })
        } catch {
          invalid(`sheet ${sheet.name}, dòng ${rowNumber} có __ejson không hợp lệ.`)
        }
        if (!document || typeof document !== 'object' || Array.isArray(document) || document._id == null) {
          invalid(`sheet ${sheet.name}, dòng ${rowNumber} thiếu _id.`)
        }
        const idKey = BSON.EJSON.stringify(document._id, { relaxed: false })
        if (ids.has(idKey)) invalid(`collection ${collection} có _id trùng trong file.`)
        ids.add(idKey)
        documents.push(document)
        totalRows += 1
        if (totalRows > MAX_DOCUMENTS) invalid('vượt quá 100.000 bản ghi.')
      })
    }
    if (documents.length !== declaredRows) invalid(`số bản ghi của ${collection} không khớp.`)
    if (NEVER_IMPORT.has(collection)) skipped.push(collection)
    else entries.push({ collection, rows: documents.length, documents })
  }
  if ((!entries.length && !skipped.length) || usedSheets.size !== dataSheets.length) invalid('danh sách collection và sheet không khớp.')
  return {
    digest: createHash('sha256').update(buffer).digest('hex'),
    sourceDatabase: cellString(info.getRow(1), 2),
    exportedAt: cellString(info.getRow(2), 2),
    totalRows: entries.reduce((sum, entry) => sum + entry.rows, 0),
    collections: entries,
    skippedCollections: skipped,
  }
}

export function backupPreview(plan) {
  return {
    digest: plan.digest,
    sourceDatabase: plan.sourceDatabase,
    exportedAt: plan.exportedAt,
    totalRows: plan.totalRows,
    collections: plan.collections.map(({ collection, rows }) => ({ collection, rows })),
    warnings: [
      ...(plan.collections.some(({ collection }) => /^products?$/i.test(collection))
        ? ['Tồn kho (stock) của Sản phẩm sẽ bị ghi đè bằng số trong file; đơn đã tạo sau thời điểm backup không được trừ lại.']
        : []),
      ...(plan.skippedCollections || []).map((name) => `Bỏ qua collection ${name} (tài khoản/token không được nhập từ backup).`),
    ],
  }
}

export async function importExcelBackup(database, plan) {
  const session = database.client.startSession()
  try {
    await session.withTransaction(async () => {
      for (const entry of plan.collections) {
        const collection = database.collection(entry.collection)
        for (let start = 0; start < entry.documents.length; start += BATCH_SIZE) {
          const operations = entry.documents.slice(start, start + BATCH_SIZE).map((document) => ({
            replaceOne: { filter: { _id: document._id }, replacement: document, upsert: true },
          }))
          await collection.bulkWrite(operations, { ordered: true, session })
        }
      }
    })
    return backupPreview(plan)
  } finally {
    await session.endSession()
  }
}
