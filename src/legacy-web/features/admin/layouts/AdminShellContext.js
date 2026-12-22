import { createContext, useContext, useEffect } from 'react'

/**
 * Cầu nối trang ↔ khung admin (AdminLayout cung cấp).
 * openCommandPalette(): mở ⌘K từ bất kỳ đâu. setBreadcrumbs(list|null): ghi đè breadcrumb top bar.
 */
export const AdminShellContext = createContext({
  openCommandPalette: () => undefined,
  setBreadcrumbs: () => undefined,
})

export function useAdminShell() {
  return useContext(AdminShellContext)
}

/**
 * Ghi đè breadcrumb top bar khi trang cần tên cụ thể (vd. mã đơn). Tự trả về mặc định khi rời trang.
 *   useAdminBreadcrumbs(order ? [{ label: 'Đơn hàng', to: '/admin/manage' }, { label: order.invoiceCode }] : null)
 * Truyền mảng đã memo / phụ thuộc giá trị nguyên thuỷ — hook so sánh theo JSON nhãn.
 */
export function useAdminBreadcrumbs(crumbs) {
  const { setBreadcrumbs } = useContext(AdminShellContext)
  const signature = crumbs ? JSON.stringify(crumbs.map((crumb) => [crumb.label, crumb.to || ''])) : ''
  useEffect(() => {
    if (!signature) return undefined
    setBreadcrumbs(JSON.parse(signature).map(([label, to]) => ({ label, to: to || undefined })))
    return () => setBreadcrumbs(null)
  }, [signature, setBreadcrumbs])
}
