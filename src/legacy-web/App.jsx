import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense } from 'react'
const AdminLayout = lazy(() => import('./features/admin/layouts/AdminLayout'))
const AdminCalendarPage = lazy(() => import('./features/admin/pages/AdminCalendarPage'))
const AdminManagePage = lazy(() => import('./features/admin/pages/AdminManagePage'))
const CashbookPage = lazy(() => import('./features/admin/pages/CashbookPage'))
const ChangePasswordPage = lazy(() => import('./features/admin/pages/ChangePasswordPage'))
const CreateOrderPage = lazy(() => import('./features/admin/pages/CreateOrderPage'))
const EditOrderPage = lazy(() => import('./features/admin/pages/EditOrderPage'))
const LedgerPage = lazy(() => import('./features/admin/pages/LedgerPage'))
const ImportOrdersPage = lazy(() => import('./features/admin/pages/ImportOrdersPage'))
const OrderDetailPage = lazy(() => import('./features/admin/pages/OrderDetailPage'))
const DeletedOrdersPage = lazy(() => import('./features/admin/pages/DeletedOrdersPage'))
const CreateQrPage = lazy(() => import('./features/admin/pages/CreateQrPage'))
const DashboardPage = lazy(() => import('./features/admin/pages/DashboardPage'))
const CustomersPage = lazy(() => import('./features/admin/pages/CustomersPage'))
const ReportsPage = lazy(() => import('./features/admin/pages/ReportsPage'))
const LoginPage = lazy(() => import('./features/admin/pages/LoginPage'))
const ProductsPage = lazy(() => import('./features/admin/pages/ProductsPage'))
const InventoryOverviewPage = lazy(() => import('./features/admin/pages/InventoryOverviewPage'))
const ProductEditPage = lazy(() => import('./features/admin/pages/ProductEditPage'))
const ProductDetailPage = lazy(() => import('./features/admin/pages/ProductDetailPage'))
const CategoriesPage = lazy(() => import('./features/admin/pages/CategoriesPage'))
const AccessoriesPage = lazy(() => import('./features/admin/pages/AccessoriesPage'))
const CategoryEditPage = lazy(() => import('./features/admin/pages/CategoryEditPage'))
const QrListPage = lazy(() => import('./features/admin/pages/QrListPage'))
const SiteSettingsPage = lazy(() => import('./features/admin/pages/SiteSettingsPage'))
const SettingsFooterPage = lazy(() => import('./features/admin/pages/settings/SettingsFooterPage'))
const SettingsGoogleCalendarPage = lazy(() => import('./features/admin/pages/settings/SettingsGoogleCalendarPage'))
const SettingsHeroPage = lazy(() => import('./features/admin/pages/settings/SettingsHeroPage'))
const SettingsPriceTiersPage = lazy(() => import('./features/admin/pages/settings/SettingsPriceTiersPage'))
const SettingsSectionsPage = lazy(() => import('./features/admin/pages/settings/SettingsSectionsPage'))
const SettingsBackupPage = lazy(() => import('./features/admin/pages/settings/SettingsBackupPage'))
const SettingsVtpPage = lazy(() => import('./features/admin/pages/settings/SettingsVtpPage'))
const SettingsGuidePage = lazy(() => import('./features/admin/pages/settings/SettingsGuidePage'))
const UiKitPage = lazy(() => import('./features/admin/pages/UiKitPage'))
const GalaxyOfLoveScreen = lazy(() => import('./features/greeting/GalaxyOfLoveScreen'))
const GreetingPage = lazy(() => import('./features/greeting/pages/GreetingPage'))
const LandingPage = lazy(() => import('./features/landing/pages/LandingPage'))
const ShopLayout = lazy(() => import('./features/shop/layouts/ShopLayout'))
const CreateCardPage = lazy(() => import('./features/custom/pages/CreateCardPage'))
const ShopCatalogPage = lazy(() => import('./features/shop/pages/ShopCatalogPage'))
const ShopProductPage = lazy(() => import('./features/shop/pages/ShopProductPage'))
import ProtectedRoute from './routes/ProtectedRoute'

function NotFoundPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center text-on-background">
      <h1 className="font-display text-3xl text-on-surface">Không tìm thấy trang</h1>
      <p className="mt-2 max-w-sm text-sm text-on-surface-variant">Đường dẫn này không tồn tại hoặc đã được đổi.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link to="/" className="btn-primary h-12 px-6">Về trang chủ</Link>
        <Link to="/shop" className="btn-glass h-12 px-6">Xem sản phẩm</Link>
      </div>
    </main>
  )
}

function App() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface" aria-label="Đang tải trang" />}>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/q/:uuid" element={<GreetingPage />} />
      <Route path="/demo/galaxy" element={<GalaxyOfLoveScreen />} />
      <Route path="/demo/galaxy-of-love" element={<GalaxyOfLoveScreen />} />

      <Route path="/shop" element={<ShopLayout />}>
        <Route index element={<ShopCatalogPage />} />
        <Route path="product/:id" element={<ShopProductPage />} />
        <Route path="card" element={<CreateCardPage />} />
      </Route>

      <Route path="/admin/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="orders/new" element={<CreateOrderPage />} />
          <Route path="orders/import" element={<ImportOrdersPage />} />
          <Route path="orders/trash" element={<DeletedOrdersPage />} />
          <Route path="orders/:orderId" element={<OrderDetailPage />} />
          <Route path="orders/:orderId/edit" element={<EditOrderPage />} />
          <Route path="qr/new" element={<CreateQrPage />} />
          <Route path="qr" element={<QrListPage />} />
          <Route path="manage" element={<AdminManagePage />} />
          <Route path="calendar" element={<AdminCalendarPage />} />
          <Route path="ledger" element={<LedgerPage />} />
          <Route path="orders" element={<Navigate to="/admin/manage" replace />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/inventory" element={<InventoryOverviewPage />} />
          <Route path="products/new" element={<ProductDetailPage />} />
          <Route path="products/:productId" element={<ProductDetailPage />} />
          <Route path="products/:productId/edit" element={<ProductEditPage />} />
          <Route path="categories" element={<CategoriesPage />}>
            <Route path="new" element={<CategoryEditPage />} />
            <Route path=":categoryId/edit" element={<CategoryEditPage />} />
          </Route>
          <Route path="accessories" element={<AccessoriesPage />} />
          <Route path="cashbook" element={<CashbookPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings">
            <Route index element={<SiteSettingsPage />} />
            <Route path="guide" element={<SettingsGuidePage />} />
            <Route path="google-calendar" element={<SettingsGoogleCalendarPage />} />
            <Route path="hero" element={<SettingsHeroPage />} />
            <Route path="sections" element={<SettingsSectionsPage />} />
            <Route path="footer" element={<SettingsFooterPage />} />
            <Route path="price-tiers" element={<SettingsPriceTiersPage />} />
            <Route path="backup" element={<SettingsBackupPage />} />
            <Route path="viettel-post" element={<SettingsVtpPage />} />
          </Route>
          <Route path="create" element={<Navigate to="/admin/qr/new" replace />} />
          <Route path="create/:topicId" element={<Navigate to="/admin/qr/new" replace />} />
          <Route path="cards" element={<Navigate to="/admin/qr" replace />} />
          <Route path="requests" element={<Navigate to="/admin/manage" replace />} />
          <Route path="change-password" element={<ChangePasswordPage />} />
          <Route path="ui-kit" element={<UiKitPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  )
}

export default App
