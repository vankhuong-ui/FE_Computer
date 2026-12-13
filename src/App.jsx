import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { StorefrontLayout } from './components/layout/StorefrontLayout.jsx';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import { CartProvider } from './features/cart/CartContext.jsx';
import { CONFIG } from './lib/config.js';
import { HomePage } from './pages/HomePage.jsx';

// Code-split secondary storefront & all Admin routes to minimize initial storefront bundle
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage.jsx').then((m) => ({ default: m.ProductDetailPage })));
const CartPage = lazy(() => import('./pages/CartPage.jsx'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx'));
const OrdersPage = lazy(() => import('./pages/OrdersPage.jsx'));
const PaymentResultPage = lazy(() => import('./pages/PaymentResultPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const SetPasswordPage = lazy(() => import('./pages/SetPasswordPage.jsx'));
const ReviewPage = lazy(() => import('./pages/ReviewPage.jsx').then((m) => ({ default: m.ReviewPage })));
const WarrantyPage = lazy(() => import('./pages/WarrantyPage.jsx').then((m) => ({ default: m.WarrantyPage })));

// Code-split entire Admin portal (including AdminLayout + admin.css)
const AdminLayout = lazy(() => import('./components/layout/AdminLayout.jsx').then((m) => ({ default: m.AdminLayout })));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage.jsx'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage.jsx'));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage.jsx'));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage.jsx'));
const AdminBrandsPage = lazy(() => import('./pages/admin/AdminBrandsPage.jsx'));
const AdminInventoryPage = lazy(() => import('./pages/admin/AdminInventoryPage.jsx'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage.jsx'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage.jsx'));
const AdminRepairsPage = lazy(() => import('./pages/admin/AdminRepairsPage.jsx'));
const AdminWarrantyPage = lazy(() => import('./pages/admin/AdminWarrantyPage.jsx'));
const AdminAccountsPage = lazy(() => import('./pages/admin/AdminAccountsPage.jsx'));

function NavigateBridge() {
    const navigate = useNavigate();
    useEffect(() => {
        const handler = (evt) => {
            const detail = evt.detail;
            if (!detail || !detail.to) return;
            evt.preventDefault();
            navigate(detail.to, { replace: Boolean(detail.replace) });
        };
        window.addEventListener('hk:navigate', handler);
        return () => window.removeEventListener('hk:navigate', handler);
    }, [navigate]);
    return null;
}

function ScrollToTop() {
    const { pathname } = useLocation();
    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
    }, [pathname]);
    return null;
}

function PageChunkFallback() {
    return (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
            Đang tải trang...
        </div>
    );
}

export function AppRoutes() {
    return (
        <AuthProvider>
            <CartProvider>
                <NavigateBridge />
                <ScrollToTop />
                <Suspense fallback={<PageChunkFallback />}>
                    <Routes>
                        {/* Storefront routes wrapped in shared Header + Footer + Chat + AuthModal */}
                        <Route element={<StorefrontLayout />}>
                            <Route path="/" element={<HomePage />} />
                            <Route path="/san-pham" element={<ProductDetailPage />} />
                            <Route path="/san-pham/:slug" element={<ProductDetailPage />} />
                            <Route path={CONFIG.ROUTES.CART} element={<CartPage />} />
                            <Route path={CONFIG.ROUTES.CHECKOUT} element={<CheckoutPage />} />
                            <Route path={CONFIG.ROUTES.ORDERS} element={<OrdersPage />} />
                            <Route path={CONFIG.ROUTES.PAYMENT_RESULT} element={<PaymentResultPage />} />
                            <Route path={CONFIG.ROUTES.PROFILE} element={<ProfilePage />} />
                            <Route path={CONFIG.ROUTES.WARRANTY} element={<WarrantyPage />} />
                            <Route path={CONFIG.ROUTES.REVIEW} element={<ReviewPage />} />

                            {/* Legacy storefront .html compatibility (preserves VNPay return URL & old links) */}
                            <Route path="/index.html" element={<Navigate to="/" replace />} />
                            <Route path="/trangchu.html" element={<Navigate to="/" replace />} />
                            <Route path="/detailproductuser.html" element={<ProductDetailPage />} />
                            <Route path="/detailproduct.html" element={<ProductDetailPage />} />
                            <Route path="/cart.html" element={<Navigate to={CONFIG.ROUTES.CART} replace />} />
                            <Route path="/checkout.html" element={<Navigate to={CONFIG.ROUTES.CHECKOUT} replace />} />
                            <Route path="/order.html" element={<Navigate to={CONFIG.ROUTES.ORDERS} replace />} />
                            <Route path="/payment-result.html" element={<PaymentResultPage />} />
                            <Route path="/profile.html" element={<Navigate to={CONFIG.ROUTES.PROFILE} replace />} />
                            <Route path="/warranty.html" element={<WarrantyPage />} />
                            <Route path="/review.html" element={<ReviewPage />} />
                        </Route>

                        {/* Standalone password setup / change */}
                        <Route path={CONFIG.ROUTES.CHANGE_PASSWORD} element={<SetPasswordPage />} />
                        <Route path="/setpassword.html" element={<SetPasswordPage />} />

                        {/* Admin Portal (Lazy-loaded) */}
                        <Route path={CONFIG.ROUTES.ADMIN_LOGIN} element={<AdminLoginPage />} />
                        <Route path="/dang-nhap-admin.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_LOGIN} replace />} />

                        <Route path="/admin" element={<AdminLayout />}>
                            <Route index element={<AdminDashboardPage />} />
                            <Route path="san-pham" element={<AdminProductsPage />} />
                            <Route path="danh-muc" element={<AdminCategoriesPage />} />
                            <Route path="thuong-hieu" element={<AdminBrandsPage />} />
                            <Route path="ton-kho" element={<AdminInventoryPage />} />
                            <Route path="don-hang" element={<AdminOrdersPage />} />
                            <Route path="thanh-toan" element={<AdminPaymentsPage />} />
                            <Route path="sua-chua" element={<AdminRepairsPage />} />
                            <Route path="bao-hanh" element={<AdminWarrantyPage />} />
                            <Route path="tai-khoan" element={<AdminAccountsPage />} />
                        </Route>

                        {/* Legacy Admin .html redirects */}
                        <Route path="/trangchu-admin.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_DASHBOARD} replace />} />
                        <Route path="/admin-product.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_PRODUCTS} replace />} />
                        <Route path="/admin-category.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_CATEGORIES} replace />} />
                        <Route path="/admin-brand.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_BRANDS} replace />} />
                        <Route path="/admin-inventory.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_INVENTORY} replace />} />
                        <Route path="/admin-orders.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_ORDERS} replace />} />
                        <Route path="/admin-payment.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_PAYMENTS} replace />} />
                        <Route path="/admin-repairs.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_REPAIRS} replace />} />
                        <Route path="/admin-warranty.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_WARRANTY} replace />} />
                        <Route path="/admin-account.html" element={<Navigate to={CONFIG.ROUTES.ADMIN_ACCOUNTS} replace />} />

                        {/* Catch-all */}
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </Suspense>
            </CartProvider>
        </AuthProvider>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <AppRoutes />
        </BrowserRouter>
    );
}
