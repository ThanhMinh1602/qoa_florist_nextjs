import ExcelJS from 'exceljs'
import mongoose from 'mongoose'

const { BSON } = mongoose.mongo

const MAX_ROWS_PER_SHEET = 1_048_575 // Header uses the remaining Excel row.
const MAX_CELL_LENGTH = 32_767

function cellText(value) {
  if (value == null) return ''
  let text
  if (typeof value === 'string') text = value
  else if (value instanceof Date) text = value.toISOString()
  else if (typeof value === 'number') return Number.isFinite(value) ? value : String(value)
  else if (typeof value === 'boolean') return value
  else if (typeof value?.toHexString === 'function') text = value.toHexString()
  else text = BSON.EJSON.stringify(value, { relaxed: false })
  if (text.length > MAX_CELL_LENGTH) {
    throw new Error('Một ô dữ liệu dài hơn giới hạn Excel. Hãy dùng bản sao MongoDB để lưu trữ đầy đủ.')
  }
  return /^\s*[=+\-@]/.test(text) ? `'${text}` : text
}

function sheetName(collectionName, part, used) {
  const safe = collectionName.replace(/[\\/*?:\[\]]/g, '_') || 'Collection'
  const suffix = part > 1 ? ` ${part}` : ''
  const prefix = safe.slice(0, 31 - suffix.length)
  let name = `${prefix}${suffix}`
  let unique = 2
  while (used.has(name.toLowerCase())) {
    const postfix = ` ${unique++}`
    name = `${prefix.slice(0, 31 - suffix.length - postfix.length)}${suffix}${postfix}`
  }
  used.add(name.toLowerCase())
  return name
}

export async function writeExcelBackup(sourceDb, filePath) {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: filePath, useStyles: true })
  const usedNames = new Set(['thong tin'])
  const summary = []
  const collections = await sourceDb.listCollections({}, { nameOnly: true }).toArray()
  try {
    for (const { name } of collections) {
      if (name.startsWith('system.')) continue
      const collection = sourceDb.collection(name)
      const keys = new Set(['_id'])
      for await (const document of collection.find({}).batchSize(500)) {
        for (const key of Object.keys(document)) keys.add(key)
      }
      const fields = [...keys].filter((key) => key !== '_id')
      const headers = ['_id', ...fields, '__ejson']
      let part = 0
      let rowCount = 0
      let sheet
      let count = 0
      const sheetNames = []
      const nextSheet = () => {
        if (sheet) sheet.commit()
        part += 1
        rowCount = 0
        sheet = workbook.addWorksheet(sheetName(name, part, usedNames))
        sheetNames.push(sheet.name)
        const header = sheet.addRow(headers.map(cellText))
        header.font = { bold: true }
        header.commit()
      }
      nextSheet()
      for await (const document of collection.find({}).batchSize(500)) {
        if (rowCount === MAX_ROWS_PER_SHEET) nextSheet()
        const raw = BSON.EJSON.stringify(document, { relaxed: false })
        const values = [cellText(document._id), ...fields.map((key) => cellText(document[key])), cellText(raw)]
        sheet.addRow(values).commit()
        rowCount += 1
        count += 1
      }
      sheet.commit()
      summary.push({ collection: name, rows: count, sheets: part, sheetNames })
    }
    const info = workbook.addWorksheet('Thong tin')
    info.addRow(['Database gốc', sourceDb.databaseName]).commit()
    info.addRow(['Thời điểm xuất (UTC)', new Date().toISOString()]).commit()
    info.addRow(['Lưu ý', 'Cột __ejson giữ nguyên kiểu BSON để đối chiếu; file chứa dữ liệu nhạy cảm.']).commit()
    info.addRow(['Collection', 'Số bản ghi', 'Số sheet', 'Tên sheet (JSON)']).commit()
    for (const item of summary) info.addRow([cellText(item.collection), item.rows, item.sheets, JSON.stringify(item.sheetNames)]).commit()
    info.commit()
    await workbook.commit()
    return summary
  } catch (error) {
    await workbook.commit().catch(() => {})
    throw error
  }
}
