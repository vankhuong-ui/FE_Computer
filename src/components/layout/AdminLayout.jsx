import React, { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import '../../styles/admin.css';
import {
    BarChart3,
    CreditCard,
    ExternalLink,
    Folder,
    LayoutDashboard,
    LogOut,
    Menu,
    Package,
    ShieldCheck,
    ShoppingBag,
    Tag,
    Users,
    Wrench
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { NotificationBell } from '../../features/notifications/NotificationBell.jsx';

const MENU_GROUPS = [
    {
        label: 'Tổng quan BI',
        items: [
            { id: 'dashboard', to: CONFIG.ROUTES.ADMIN_DASHBOARD, label: 'Bảng điều khiển', Icon: LayoutDashboard }
        ]
    },
    {
        label: 'Danh mục & Kho',
        items: [
            { id: 'products', to: CONFIG.ROUTES.ADMIN_PRODUCTS, label: 'Sản phẩm', Icon: Package },
            { id: 'categories', to: CONFIG.ROUTES.ADMIN_CATEGORIES, label: 'Danh mục', Icon: Folder },
            { id: 'brands', to: CONFIG.ROUTES.ADMIN_BRANDS, label: 'Thương hiệu', Icon: Tag },
            { id: 'inventory', to: CONFIG.ROUTES.ADMIN_INVENTORY, label: 'Quản lý Kho hàng', Icon: BarChart3, badgeKey: 'lowStockCount' }
        ]
    },
    {
        label: 'Kinh doanh & Dịch vụ',
        items: [
            { id: 'orders', to: CONFIG.ROUTES.ADMIN_ORDERS, label: 'Đơn hàng', Icon: ShoppingBag, badgeKey: 'unpaidOrders' },
            { id: 'payments', to: CONFIG.ROUTES.ADMIN_PAYMENTS, label: 'Thanh toán', Icon: CreditCard },
            { id: 'repairs', to: CONFIG.ROUTES.ADMIN_REPAIRS, label: 'Lịch hẹn sửa chữa', Icon: Wrench, badgeKey: 'pendingRepairs' },
            { id: 'warranty', to: CONFIG.ROUTES.ADMIN_WARRANTY, label: 'Bảo hành điện tử', Icon: ShieldCheck, badgeKey: 'pendingWarranties' }
        ]
    },
    {
        label: 'Người dùng',
        items: [
            { id: 'accounts', to: CONFIG.ROUTES.ADMIN_ACCOUNTS, label: 'Tài khoản', Icon: Users }
        ]
    }
];

const PAGE_TITLES = {
    '/admin': 'Bảng điều khiển BI',
    '/admin/san-pham': 'Quản lý Sản phẩm & Đánh giá',
    '/admin/danh-muc': 'Quản lý Danh mục',
    '/admin/thuong-hieu': 'Quản lý Thương hiệu',
    '/admin/ton-kho': 'Quản lý Kho hàng',
    '/admin/don-hang': 'Quản lý Đơn hàng',
    '/admin/thanh-toan': 'Lịch sử Giao dịch Thanh toán',
    '/admin/sua-chua': 'Quản lý Lịch hẹn Sửa chữa',
    '/admin/bao-hanh': 'Quản lý Bảo hành Điện tử',
    '/admin/tai-khoan': 'Quản lý Tài khoản'
};

export function AdminLayout() {
    const { user, isAuthenticated, isAdmin, logout } = useAuth();
    const location = useLocation();
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [summary, setSummary] = useState(null);

    useEffect(() => {
        setDrawerOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!drawerOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setDrawerOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [drawerOpen]);

    useEffect(() => {
        if (!isAuthenticated || !isAdmin) return;
        api.get(CONFIG.ENDPOINTS.ADMIN_DASHBOARD.SUMMARY)
            .then((data) => {
                if (data && typeof data === 'object') setSummary(data);
            })
            .catch(() => {});
    }, [isAuthenticated, isAdmin, location.pathname]);

    if (!isAuthenticated || !isAdmin) {
        return <Navigate to={CONFIG.ROUTES.ADMIN_LOGIN} replace />;
    }

    const todayText = new Date().toLocaleDateString('vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
    const title = PAGE_TITLES[location.pathname] || 'Quản trị HK COMPUTER';

    return (
        <div className="admin-layout">
            <aside id="adminSidebarNav" className={`admin-sidebar ${drawerOpen ? 'open' : ''}`}>
                <Link to={CONFIG.ROUTES.ADMIN_DASHBOARD} className="admin-brand">
                    <img src="/favicon.svg" alt="HK" style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0 }} />
                    <span>HK COMPUTER</span>
                    <span className="admin-brand-tag">Paper</span>
                </Link>
                <nav aria-label="Điều hướng quản trị">
                <ul className="admin-menu">
                    {MENU_GROUPS.map((group) => (
                        <React.Fragment key={group.label}>
                            <li className="admin-menu-section-label">{group.label}</li>
                            {group.items.map(({ id, to, label, Icon, badgeKey }) => {
                                const isActive = location.pathname === to || (id === 'dashboard' && location.pathname === '/trangchu-admin.html');
                                const badgeCount = badgeKey && summary ? Number(summary[badgeKey] || 0) : 0;
                                return (
                                    <li className="admin-menu-item" key={id}>
                                        <Link to={to} className={isActive ? 'active' : ''} aria-current={isActive ? 'page' : undefined}>
                                            <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                                            <span>{label}</span>
                                            {badgeCount > 0 && (
                                                <span className="admin-nav-badge">{badgeCount > 99 ? '99+' : badgeCount}</span>
                                            )}
                                        </Link>
                                    </li>
                                );
                            })}
                        </React.Fragment>
                    ))}
                </ul>
                </nav>
            </aside>

            <div
                className={`admin-sidebar-backdrop ${drawerOpen ? 'open' : ''}`}
                onClick={() => setDrawerOpen(false)}
            />

            <div className="admin-main">
                <header className="admin-topbar">
                    <div className="admin-topbar-left">
                        <button
                            type="button"
                            className="admin-menu-toggle"
                            aria-label="Mở menu quản trị"
                            aria-expanded={drawerOpen}
                            aria-controls="adminSidebarNav"
                            onClick={() => setDrawerOpen((v) => !v)}
                        >
                            <Menu size={18} />
                        </button>
                        <div className="admin-topbar-title">{title}</div>
                        <span className="admin-topbar-date tabular-nums">{todayText}</span>
                    </div>

                    <div className="admin-topbar-right">
                        <Link to={CONFIG.ROUTES.HOME} className="btn btn-outline btn-sm admin-topbar-store-btn" title="Xem giao diện cửa hàng">
                            <span>Cửa hàng</span>
                            <ExternalLink size={13} aria-hidden="true" />
                        </Link>
                        <NotificationBell isAdminPortal={true} />
                        <span className="badge badge-info admin-topbar-user-badge" style={{ fontWeight: 600 }}>
                            {user?.accountname || user?.gmail || 'Admin'}
                        </span>
                        <button
                            type="button"
                            className="btn btn-outline btn-sm text-danger admin-topbar-logout-btn"
                            onClick={() => logout(true)}
                            title="Đăng xuất quản trị"
                        >
                            <LogOut size={14} aria-hidden="true" />
                            <span>Đăng xuất</span>
                        </button>
                    </div>
                </header>

                <main className="admin-content-body">
                    <Suspense fallback={<div style={{ padding: 32, color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>Đang tải dữ liệu quản trị...</div>}>
                        <Outlet context={{ summary }} />
                    </Suspense>
                </main>
            </div>
        </div>
    );
}
