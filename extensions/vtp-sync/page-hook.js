// Chạy trong trang viettelpost.vn (world MAIN). Chỉ ĐỌC danh sách đơn mà trang đã tải,
// lấy vài trường trạng thái/tiền; KHÔNG lấy tên, SĐT, địa chỉ người nhận, token hay cookie.
(() => {
  const TAG = 'qoa-vtp-sync'
  const originalParse = JSON.parse

  const pick = (o) => ({
    orderNumber: String(o.ORDER_NUMBER || '').trim(),
    statusCode: Number(o.ORDER_STATUS),
    codCollected: Number(o.MONEY_COLLECTION) || 0,
    totalFee: Number(String(o.MONEY_TOTAL ?? '').replace(/[^\d]/g, '')) || 0,
    codReconcile: String(o.COD_STATUS_NAME || ''),
    reference: String(o.ORDER_REFERENCE || '').trim(),
  })

  function extract(value) {
    // Danh sách Quản lý vận đơn: { data: { data: { LIST_ORDER: [...] } } }
    const list = value?.data?.data?.LIST_ORDER ?? value?.data?.LIST_ORDER ?? value?.LIST_ORDER
    if (!Array.isArray(list)) return []
    return list
      .filter((o) => o && o.ORDER_NUMBER && Number.isFinite(Number(o.ORDER_STATUS)) && Number(o.ORDER_STATUS) > 0)
      .map(pick)
  }

  JSON.parse = function patchedParse(text, reviver) {
    const value = originalParse.call(this, text, reviver)
    try {
      if (typeof text === 'string' && text.includes('LIST_ORDER')) {
        const rows = extract(value)
        if (rows.length) window.postMessage({ source: TAG, rows }, window.location.origin)
      }
    } catch {
      // không bao giờ làm hỏng trang VTP
    }
    return value
  }
})()
