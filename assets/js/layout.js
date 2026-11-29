/**
 * layout.js - Shared Storefront Header & Footer Shell
 * Focused strictly on mounting Header/Footer and wiring sub-features:
 * - Branch synchronization: ./branch-store.js
 * - Location/branch selector modal: ./location-modal.js
 * - Quick repair booking modal: ./quick-repair-modal.js
 * - Mobile sticky bottom navigation: ./mobile-nav.js
 */

import { theme } from './theme.js?v=6';
import { auth } from './auth.js?v=10';
import { cart } from './cart.js?v=7';
import { CONFIG } from './config.js';
import { loadActiveBranches } from './branch-store.js';
import { mountLocationModal, updateHeaderLocationPillLabel } from './location-modal.js';
import { mountQuickRepairModal, openQuickRepairModal } from './quick-repair-modal.js';
import { mountMobileBottomNav, syncMobileCartBadge } from './mobile-nav.js';
import { mountNotificationBell } from './notification-bell.js';

const prefetchedUrls = new Set();

function mountSmartLinkPrefetch() {
    if (typeof document === 'undefined' || window.__hkPrefetchMounted) return;
    window.__hkPrefetchMounted = true;

    const triggerPrefetch = (anchor) => {
        if (!anchor || !anchor.href) return;
        try {
            const target = new URL(anchor.href, window.location.origin);
            if (target.origin !== window.location.origin) return;
            if (target.pathname === window.location.pathname) return;
            const key = target.pathname;
            if (prefetchedUrls.has(key)) return;
            prefetchedUrls.add(key);

            const link = document.createElement('link');
            link.rel = 'prefetch';
            link.href = target.pathname + target.search;
            link.as = 'document';
            document.head.appendChild(link);
        } catch (_) {}
    };

    document.addEventListener('pointerover', (e) => {
        const a = e.target?.closest?.('a[href]');
        if (a) triggerPrefetch(a);
    }, { passive: true });

    document.addEventListener('touchstart', (e) => {
        const a = e.target?.closest?.('a[href]');
        if (a) triggerPrefetch(a);
    }, { passive: true });
}

export function initStoreLayout({ activeNav = 'home' } = {}) {
    const headerHost = document.getElementById('appHeader');
    if (headerHost) {
        headerHost.className = 'header';
        document.getElementById('hkTopUtilityBar')?.remove();

        const initialQ = new URLSearchParams(window.location.search).get('q') || '';

        headerHost.innerHTML = `
            <div class="container header-inner">
                <div class="header-brand-block">
                    <a href="${CONFIG.ROUTES.HOME}" class="brand-logo" aria-label="HK COMPUTER" style="flex-shrink: 0;">
                        <span class="brand-text-col">
                            <span class="brand-title-line" style="font-size: 1.2rem; letter-spacing: -0.02em;">
                                <span style="color: #0284C7;">HK</span><span style="color: #F7941D;">COMPUTER</span>
                            </span>
                            <span class="brand-sub-line">Laptop · PC · Phụ kiện</span>
                        </span>
                    </a>
                    <span class="header-brand-divider"></span>
                    <div class="header-brand-promo">
                        <span class="header-brand-promo-top">ĐẠI TIỆC LAPTOP CHÍNH HÃNG</span>
                        <span class="header-brand-promo-sub">Ưu đãi đơn đầu tiên &amp; Bảo hành điện tử</span>
                    </div>
                </div>

                <form id="headerSearchForm" class="header-search-form" role="search">
                    <input type="text" id="headerSearchInput" class="header-search-input" placeholder="Nhập từ khóa sản phẩm cần tìm kiếm..." value="${initialQ.replace(/"/g, '&quot;')}" autocomplete="off" />
                    <button type="button" id="headerSearchClear" class="header-search-clear ${initialQ ? 'visible' : ''}" aria-label="Xóa từ khóa" title="Xóa từ khóa">×</button>
                    <button type="submit" class="header-search-submit" aria-label="Tìm kiếm" title="Tìm kiếm sản phẩm">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    </button>
                </form>

                <div class="header-actions" style="gap: 14px;">
                    <a href="tel:18006889" class="header-hotline-box" title="Gọi tổng đài tư vấn miễn phí">
                        <span class="header-hotline-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                        </span>
                        <span class="header-hotline-text">
                            <span class="header-hotline-num tabular-nums">${CONFIG.HOTLINE}</span>
                            <span class="header-hotline-lbl">Hotline miễn phí</span>
                        </span>
                    </a>

                    <div id="headerNotifArea"></div>

                    <a href="${CONFIG.ROUTES.CART}" class="cart-icon-btn" style="width: 38px; height: 38px; border-radius: 50%; background: #F3F4F6; border: none;" id="headerCartBtn" aria-label="Giỏ hàng" title="Giỏ hàng của bạn">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
                            <line x1="3" y1="6" x2="21" y2="6"></line>
                            <path d="M16 10a4 4 0 0 1-8 0"></path>
                        </svg>
                        <span class="cart-icon-badge" id="cartBadgeCount">0</span>
                    </a>

                    <div id="authNavArea"></div>
                </div>
            </div>
        `;

        const searchInputEl = document.getElementById('headerSearchInput');
        const searchClearBtn = document.getElementById('headerSearchClear');

        const syncClearBtn = () => {
            if (!searchClearBtn || !searchInputEl) return;
            searchClearBtn.classList.toggle('visible', searchInputEl.value.trim().length > 0);
        };

        searchInputEl?.addEventListener('input', syncClearBtn);

        searchClearBtn?.addEventListener('click', () => {
            if (!searchInputEl) return;
            searchInputEl.value = '';
            syncClearBtn();
            searchInputEl.focus();
            const pageInput = document.getElementById('searchInput');
            if (pageInput) {
                pageInput.value = '';
                document.getElementById('btnSearch')?.click();
            }
        });

        document.getElementById('headerSearchForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const q = searchInputEl?.value.trim() || '';
            const pageInput = document.getElementById('searchInput');
            if (pageInput) {
                pageInput.value = q;
                document.getElementById('btnSearch')?.click();
                document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            } else {
                window.location.href = q ? `${CONFIG.ROUTES.HOME}?q=${encodeURIComponent(q)}#catalog` : `${CONFIG.ROUTES.HOME}#catalog`;
            }
        });
    }

    const footerHost = document.getElementById('appFooter');
    if (footerHost) {
        footerHost.className = 'footer';
        footerHost.innerHTML = `
            <div class="container">
                <div class="footer-grid">
                    <div>
                        <a href="${CONFIG.ROUTES.HOME}" class="brand-logo" style="margin-bottom: 12px;">
                            <span class="brand-title-line" style="font-size: 1.05rem;">HK COMPUTER</span>
                        </a>
                        <p style="font-size: var(--text-xs); margin-bottom: 8px;">
                            Hệ thống phân phối Laptop, PC, Phụ kiện chính hãng và Trung tâm dịch vụ bảo hành, sửa chữa lấy liền tại Hà Nội, TP.HCM và Đà Nẵng.
                        </p>
                    </div>

                    <div>
                        <div class="footer-title">Dịch vụ kỹ thuật</div>
                        <ul class="footer-links">
                            <li><a href="${CONFIG.ROUTES.HOME}#repair-center">Sửa chữa mainboard &amp; phần cứng</a></li>
                            <li><a href="${CONFIG.ROUTES.HOME}#repair-center">Vệ sinh &amp; tra keo tản nhiệt</a></li>
                            <li><a href="${CONFIG.ROUTES.HOME}#repair-center">Nâng cấp RAM &amp; SSD NVMe</a></li>
                            <li><a href="${CONFIG.ROUTES.HOME}#repair-center">Cài đặt hệ điều hành &amp; phần mềm</a></li>
                        </ul>
                    </div>

                    <div>
                        <div class="footer-title">Chính sách &amp; Hỗ trợ</div>
                        <ul class="footer-links">
                            <li><a href="${CONFIG.ROUTES.WARRANTY}">Tra cứu bảo hành điện tử</a></li>
                            <li><a href="${CONFIG.ROUTES.ORDERS}">Theo dõi &amp; thanh toán đơn hàng</a></li>
                            <li><a href="${CONFIG.ROUTES.PROFILE}">Sổ địa chỉ &amp; lịch hẹn của tôi</a></li>
                            <li><a href="${CONFIG.ROUTES.HOME}#repair-center">Đặt lịch sửa chữa tận nơi</a></li>
                        </ul>
                    </div>

                    <div>
                        <div class="footer-title">Tổng đài trực tuyến</div>
                        <div class="tabular-nums" style="font-size: var(--text-base); font-weight: 800; color: var(--brand-orange); margin-bottom: 4px;">
                            <a href="tel:18006889">${CONFIG.HOTLINE}</a>
                        </div>
                        <div style="font-size: var(--text-xs); color: var(--text-secondary); margin-bottom: 6px;">
                            Mở cửa: ${CONFIG.OPEN_HOURS}
                        </div>
                        <div class="mono-spec" style="font-size: 11px; color: var(--text-muted);">
                            Chuyển khoản VietQR · Thẻ ATM / VNPay
                        </div>
                    </div>
                </div>

                <div class="footer-bottom">
                    <span>© 2026 HK COMPUTER Service &amp; Technology. All rights reserved.</span>
                    <span class="mono-spec">Bảo hành điện tử chính hãng 12 – 36 tháng</span>
                </div>
            </div>
        `;
    }

    mountLocationModal();
    mountQuickRepairModal();
    mountMobileBottomNav(activeNav);

    document.getElementById('btnHeaderLocation')?.addEventListener('click', () => {
        window.openHkLocationModal?.();
    });

    window.addEventListener('hk:location-changed', () => {
        updateHeaderLocationPillLabel();
    });

    document.getElementById('btnHeaderQuickRepair')?.addEventListener('click', openQuickRepairModal);
    document.getElementById('btnMobileQuickRepair')?.addEventListener('click', openQuickRepairModal);

    loadActiveBranches();
    theme.init();
    auth.initHeaderNav();
    mountNotificationBell(document.getElementById('headerNotifArea'), { isAdminPortal: false });
    cart.updateHeaderBadge();
    syncMobileCartBadge();
    mountSmartLinkPrefetch();
}
