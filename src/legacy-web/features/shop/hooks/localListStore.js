import { useSyncExternalStore } from 'react'

const EMPTY = []

/**
 * Danh sách nhỏ lưu localStorage, đồng bộ giữa component cùng tab (listeners) và giữa tab (sự kiện storage).
 * Không có localStorage (private mode / SSR) → chạy trong bộ nhớ.
 */
export function createLocalListStore(key) {
  let cache = null
  const listeners = new Set()

  function read() {
    if (cache) return cache
    try {
      const parsed = JSON.parse(window.localStorage.getItem(key) || '[]')
      cache = Array.isArray(parsed) ? parsed.filter((item) => item && item.id) : []
    } catch {
      cache = []
    }
    return cache
  }

  function emit() {
    listeners.forEach((listener) => listener())
  }

  function write(next) {
    cache = next
    try {
      window.localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // đầy bộ nhớ / bị chặn: giữ bản trong RAM
    }
    emit()
  }

  function subscribe(listener) {
    listeners.add(listener)
    const onStorage = (event) => {
      if (event.key !== key) return
      cache = null
      emit()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(listener)
      window.removeEventListener('storage', onStorage)
    }
  }

  function useList() {
    return useSyncExternalStore(subscribe, read, () => EMPTY)
  }

  return { read, write, useList }
}
