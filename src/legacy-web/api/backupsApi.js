import { apiRequest } from './client'
import { getAuthToken } from '../utils/authStorage'

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '/api'

export function fetchBackupStatusApi() {
  return apiRequest('/backups/status')
}

export function runBackupNowApi() {
  return apiRequest('/backups/run', { method: 'POST' })
}

export async function downloadBackupExcelApi() {
  const response = await fetch(`${API_BASE}/backups/export`, {
    headers: { Authorization: `Bearer ${getAuthToken()}`, 'ngrok-skip-browser-warning': 'true' },
    cache: 'no-store',
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.message || 'Không xuất được file Excel.')
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `qoa-data-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())}.xlsx`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

async function uploadBackupExcelApi(file, mode, digest = '') {
  const response = await fetch(`${API_BASE}/backups/import?mode=${mode}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAuthToken()}`,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ngrok-skip-browser-warning': 'true',
      ...(digest ? { 'X-Backup-Digest': digest } : {}),
    },
    body: file,
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.message || 'Không nhập được file backup.')
  return payload.data
}

export function previewBackupExcelApi(file) {
  return uploadBackupExcelApi(file, 'preview')
}

export function restoreBackupExcelApi(file, digest) {
  return uploadBackupExcelApi(file, 'restore', digest)
}
