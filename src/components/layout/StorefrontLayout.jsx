import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home, Package, Phone, Search, ShieldCheck, ShoppingBag, User, Wrench } from 'lucide-react';
import { CONFIG } from '../../lib/config.js';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { AuthModal } from '../../features/auth/AuthModal.jsx';
import { useCart } from '../../features/cart/CartContext.jsx';
import { NotificationBell } from '../../features/notifications/NotificationBell.jsx';
import { ChatWidget } from '../../features/chat/ChatWidget.jsx';
import { QuickRepairModal } from '../../features/repairs/QuickRepairModal.jsx';

export function StorefrontLayout() {
    const { user, isAuthenticated, isAdmin, openAuthModal, logout } = useAuth();
    const { count } = useCart();
    const location = useLocation();
    const navigate = useNavigate();

    const [searchText, setSearchText] = useState(() => new URLSearchParams(location.search).get('q') || '');
    const [menuOpen, setMenuOpen] = useState(false);
    const [cartBump, setCartBump] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        let timer = null;
        const onCartBump = () => {
            setCartBump(false);
            clearTimeout(timer);
            requestAnimationFrame(() => {
                setCartBump(true);
                timer = setTimeout(() => setCartBump(false), 430);
            });
        };
        window.addEventListener('hk:cart-bump', onCartBump);
        return () => {
            window.removeEventListener('hk:cart-bump', onCartBump);
            clearTimeout(timer);
        };
    }, []);

    useEffect(() => {
        setSearchText(new URLSearchParams(location.search).get('q') || '');
        setMenuOpen(false);
    }, [location.pathname, location.search]);

    useEffect(() => {
        const onClick = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setMenuOpen(false);
            }
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('click', onClick);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('click', onClick);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        const q = searchText.trim();
        navigate(q ? `/?q=${encodeURIComponent(q)}` : '/');
    };

    const showLoggedInUser = isAuthenticated;
    const displayName = user?.accountname || user?.gmail || 'Tài khoản';
    const initial = displayName.charAt(0).toUpperCase();

    return (
        <>
            <a href="#main-content" className="sr-only focus:not-sr-only" style={{ position: 'absolute', top: 8, left: 8, zIndex: 2000, background: 'var(--brand-blue)', color: '#fff', padding: '8px 14px', borderRadius: 6 }}>
                Chuyển đến nội dung chính
            </a>
            <header className="header">
                <div className="container header-inner">
                    <div className="header-brand-block">
                        <Link to={CONFIG.ROUTES.HOME} className="brand-logo" aria-label="HK COMPUTER">
                            <span className="brand-title-line">
                                <span style={{ color: 'var(--brand-blue)' }}>HK</span>
                                <span style={{ color: 'var(--brand-orange)' }}>COMPUTER</span>
                            </span>
                        </Link>
                    </div>

                    <form className="header-search-form" role="search" onSubmit={handleSearchSubmit}>
                        <input
                            type="text"
                            className="header-search-input"
                            placeholder="Tìm laptop, PC, màn hình, phụ kiện..."
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            autoComplete="off"
                            aria-label="Tìm kiếm sản phẩm"
                        />
                        {searchText && (
                            <button
                                type="button"
                                className="header-search-clear visible"
                                aria-label="Xóa từ khóa"
                                onClick={() => {
                                    setSearchText('');
                                    if (location.pathname === '/') navigate('/');
                                }}
                            >
                                ×
                            </button>
                        )}
                        <button type="submit" className="header-search-submit" aria-label="Tìm kiếm">
                            <Search size={17} strokeWidth={2.2} aria-hidden="true" />
                        </button>
                    </form>

                    <div className="header-actions">
                        <a href="tel:18006889" className="header-hotline-box" title={CONFIG.STORE.address}>
                            <span className="header-hotline-icon">
                                <Phone size={15} aria-hidden="true" />
                            </span>
                            <span className="header-hotline-text">
                                <span className="header-hotline-num tabular-nums">{CONFIG.HOTLINE}</span>
                                <span className="header-hotline-lbl">Showroom Thái Hà</span>
                            </span>
                        </a>

                        <NotificationBell isAdminPortal={false} />

                        <Link
                            to={CONFIG.ROUTES.CART}
                            className={`cart-icon-btn ${cartBump ? 'cart-badge-bump' : ''}`}
                            data-cart-target="desktop"
                            aria-label="Giỏ hàng"
                            title="Giỏ hàng của bạn"
                        >
                            <ShoppingBag size={18} strokeWidth={1.9} aria-hidden="true" />
                            {count > 0 && (
                                <span className="cart-icon-badge" style={{ display: 'inline-flex' }}>{count}</span>
                            )}
                        </Link>

                        <div id="authNavArea">
                            {showLoggedInUser ? (
                                <div className="user-menu-wrapper" ref={menuRef}>
                                    <button
                                        type="button"
                                        className="account-bar-btn"
                                        aria-expanded={menuOpen}
                                        aria-haspopup="true"
                                        onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
                                    >
                                        <span className="user-avatar-initial">{initial}</span>
                                        <span className="account-name-text" style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {displayName}
                                        </span>
                                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>▾</span>
                                    </button>

                                    <div className={`user-dropdown-menu ${menuOpen ? 'open' : ''}`}>
                                        <div className="dropdown-user-header">
                                            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-primary)' }}>{displayName}</div>
                                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>{user?.gmail || ''}</div>
                                        </div>
                                        {isAdmin && (
                                            <>
                                                <Link
                                                    to={CONFIG.ROUTES.ADMIN_DASHBOARD}
                                                    className="dropdown-item"
                                                    style={{ fontWeight: 700, color: 'var(--brand-blue)' }}
                                                >
                                                    Bảng điều khiển Quản trị
                                                </Link>
                                                <div className="dropdown-divider" />
                                            </>
                                        )}
                                        <Link to={CONFIG.ROUTES.PROFILE} className="dropdown-item">Quản lý tài khoản cá nhân</Link>
                                        <Link to={CONFIG.ROUTES.ORDERS} className="dropdown-item">Đơn hàng của tôi</Link>
                                        <Link to={CONFIG.ROUTES.CART} className="dropdown-item">
                                            <span>Giỏ hàng của tôi</span>
                                            <span className="badge badge-warning tabular-nums">{count}</span>
                                        </Link>
                                        <Link to={CONFIG.ROUTES.WARRANTY} className="dropdown-item">Bảo hành điện tử</Link>
                                        <Link to="/#repair-center" className="dropdown-item">Đặt lịch sửa chữa</Link>
                                        <Link to={CONFIG.ROUTES.CHANGE_PASSWORD} className="dropdown-item">Đổi mật khẩu</Link>
                                        <div className="dropdown-divider" />
                                        <button type="button" className="dropdown-item text-danger" onClick={() => logout(false)}>
                                            Đăng xuất
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    className="guest-login-trigger"
                                    aria-label="Đăng nhập hoặc đăng ký tài khoản"
                                    onClick={() => openAuthModal('login')}
                                >
                                    <span className="guest-avatar-circle" aria-hidden="true">
                                        <User size={18} />
                                    </span>
                                    <span className="guest-login-text">
                                        <span className="guest-hello-line">Xin chào,</span>
                                        <span className="guest-action-line">Đăng nhập</span>
                                    </span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            <main id="main-content">
                <Suspense fallback={<div className="container" style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>Đang tải nội dung...</div>}>
                    <Outlet />
                </Suspense>
            </main>

            <footer className="footer footer--compact">
                <div className="container">
                    <div className="footer-compact-row">
                        <div className="footer-compact-brand">
                            <Link to={CONFIG.ROUTES.HOME} className="brand-logo">
                                <span className="brand-title-line" style={{ fontSize: '1.05rem' }}>
                                    <span style={{ color: 'var(--brand-blue)' }}>HK</span>
                                    <span style={{ color: 'var(--brand-orange)' }}>COMPUTER</span>
                                </span>
                            </Link>
                            <span className="footer-compact-meta">
                                {CONFIG.STORE.address} · <a href="tel:18006889" className="footer-hotline tabular-nums">{CONFIG.HOTLINE}</a> ({CONFIG.OPEN_HOURS})
                            </span>
                        </div>

                        <nav className="footer-compact-links" aria-label="Liên kết nhanh">
                            <Link to={CONFIG.ROUTES.WARRANTY}>Bảo hành</Link>
                            <Link to={CONFIG.ROUTES.ORDERS}>Đơn hàng</Link>
                            <Link to={CONFIG.ROUTES.PROFILE}>Tài khoản</Link>
                            <button
                                type="button"
                                className="footer-compact-link-btn"
                                onClick={() => window.dispatchEvent(new CustomEvent('hk:quick-repair-open'))}
                            >
                                Đặt lịch sửa chữa
                            </button>
                        </nav>
                    </div>

                    <div className="footer-bottom">
                        <span>© 2026 HK COMPUTER Service &amp; Technology.</span>
                        <span className="mono-spec">Bảo hành điện tử 12 – 36 tháng · VietQR &amp; VNPay</span>
                    </div>
                </div>
            </footer>

            {/* Mobile Bottom Navigation */}
            <nav className="mobile-bottom-nav" aria-label="Điều hướng di động">
                <Link to={CONFIG.ROUTES.HOME} className={`mobile-nav-item ${location.pathname === '/' ? 'active' : ''}`}>
                    <Home size={19} strokeWidth={1.9} />
                    <span>Trang chủ</span>
                </Link>
                <button
                    type="button"
                    className="mobile-nav-item"
                    onClick={() => window.dispatchEvent(new CustomEvent('hk:quick-repair-open'))}
                >
                    <Wrench size={19} strokeWidth={1.9} />
                    <span>Sửa chữa</span>
                </button>
                <Link to={CONFIG.ROUTES.WARRANTY} className={`mobile-nav-item ${location.pathname.includes('bao-hanh') ? 'active' : ''}`}>
                    <ShieldCheck size={19} strokeWidth={1.9} />
                    <span>Bảo hành</span>
                </Link>
                <Link to={CONFIG.ROUTES.ORDERS} className={`mobile-nav-item ${location.pathname.includes('don-hang') ? 'active' : ''}`}>
                    <Package size={19} strokeWidth={1.9} />
                    <span>Đơn hàng</span>
                </Link>
                <Link
                    to={CONFIG.ROUTES.CART}
                    data-cart-target="mobile"
                    className={`mobile-nav-item ${location.pathname.includes('gio-hang') ? 'active' : ''} ${cartBump ? 'cart-badge-bump' : ''}`}
                    style={{ position: 'relative' }}
                >
                    <ShoppingBag size={19} strokeWidth={1.9} />
                    <span>Giỏ hàng</span>
                    {count > 0 && <span className="mobile-nav-badge">{count}</span>}
                </Link>
            </nav>

            <AuthModal />
            <ChatWidget />
            <QuickRepairModal />
        </>
    );
}
