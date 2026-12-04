/**
 * notification-bell.js - In-App Notification Bell, Unread Badge & Dropdown Feed
 * Supports both Customer Storefront Header and Admin Portal Topbar
 */

import { api } from './api.js';
import { auth } from './auth.js';
import { CONFIG } from './config.js';
import { toast } from './toast.js';
import { escapeHtml, parseServerDate, formatDate } from './utils.js';

let stompScriptPromise = null;

function ensureStompClientLibs() {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (typeof window.SockJS !== 'undefined' && typeof window.Stomp !== 'undefined') {
        return Promise.resolve(true);
    }
    if (stompScriptPromise) return stompScriptPromise;

    const loadScript = (src) => new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
    });

    stompScriptPromise = (async () => {
        if (typeof window.SockJS === 'undefined') {
            await loadScript('https://cdn.jsdelivr.net/npm/sockjs-client@1/dist/sockjs.min.js');
        }
        if (typeof window.Stomp === 'undefined') {
            await loadScript('https://cdn.jsdelivr.net/npm/stompjs@2.3.3/lib/stomp.min.js');
        }
        return typeof window.SockJS !== 'undefined' && typeof window.Stomp !== 'undefined';
    })();

    return stompScriptPromise;
}

export function formatRelativeTime(dateInput, nowMs = Date.now()) {
    if (!dateInput) return '';
    const parsedDate = parseServerDate(dateInput);
    const ts = parsedDate ? parsedDate.getTime() : NaN;
    if (Number.isNaN(ts)) return '';
    const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
    if (diffSec < 45) return 'Vừa xong';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} giờ trước`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay} ngày trước`;
    return formatDate(parsedDate);
}

export function resolveNotificationTarget(rawUrl) {
    if (!rawUrl) return CONFIG.ROUTES.HOME;
    const clean = String(rawUrl).trim();
    const map = {
        'order.html': CONFIG.ROUTES.ORDERS,
        'warranty.html': CONFIG.ROUTES.WARRANTY,
        'profile.html': CONFIG.ROUTES.PROFILE,
        'cart.html': CONFIG.ROUTES.CART,
        'admin-orders.html': CONFIG.ROUTES.ADMIN_ORDERS,
        'admin-payment.html': CONFIG.ROUTES.ADMIN_PAYMENTS,
        'admin-warranty.html': CONFIG.ROUTES.ADMIN_WARRANTY,
        'admin-repairs.html': CONFIG.ROUTES.ADMIN_REPAIRS,
        'admin-product.html': CONFIG.ROUTES.ADMIN_PRODUCTS
    };
    return map[clean] || clean;
}

function getTypeMeta(type) {
    const t = String(type || '').toUpperCase();
    if (t === 'PAYMENT') return { label: 'Giao dịch', color: '#059669', bg: 'rgba(5,150,105,0.12)' };
    if (t === 'ORDER') return { label: 'Đơn hàng', color: '#288AD6', bg: 'rgba(40,138,214,0.12)' };
    if (t === 'WARRANTY') return { label: 'Bảo hành', color: '#D97706', bg: 'rgba(217,119,6,0.12)' };
    if (t === 'REPAIR') return { label: 'Sửa chữa', color: '#7C3AED', bg: 'rgba(124,58,237,0.12)' };
    return { label: 'Hệ thống', color: '#475467', bg: 'rgba(71,84,103,0.12)' };
}

function ensureBellStyles() {
    if (typeof document === 'undefined' || document.getElementById('hkNotificationBellStyle')) return;
    const style = document.createElement('style');
    style.id = 'hkNotificationBellStyle';
    style.textContent = `
        .hk-notif-wrap { position: relative; display: inline-flex; align-items: center; }
        .hk-notif-btn {
            position: relative;
            width: 38px;
            height: 38px;
            border-radius: 10px;
            border: 1px solid var(--border, #E2E8F0);
            background: var(--surface, #FFFFFF);
            color: var(--text-primary, #1E293B);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
        }
        .hk-notif-btn:hover { border-color: var(--brand-blue, #0072BC); color: var(--brand-blue, #0072BC); }
        .hk-notif-badge {
            position: absolute;
            top: -5px;
            right: -5px;
            min-width: 18px;
            height: 18px;
            padding: 0 5px;
            border-radius: 999px;
            background: #EF4444;
            color: #FFFFFF;
            font-size: 10.5px;
            font-weight: 700;
            display: none;
            align-items: center;
            justify-content: center;
            line-height: 1;
            pointer-events: none;
        }
        .hk-notif-backdrop {
            display: none;
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.45);
            backdrop-filter: blur(2px);
            z-index: 1240;
        }
        .hk-notif-dropdown {
            display: none;
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            width: 360px;
            max-width: calc(100vw - 24px);
            background: var(--surface, #FFFFFF);
            border: 1px solid var(--border, #E2E8F0);
            border-radius: 12px;
            box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16);
            z-index: 1250;
            overflow: hidden;
        }
        .hk-notif-dropdown.open { display: flex; flex-direction: column; }
        .hk-notif-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 12px 14px;
            border-bottom: 1px solid var(--border, #E2E8F0);
            flex-shrink: 0;
        }
        .hk-notif-head-actions {
            display: inline-flex;
            align-items: center;
            gap: 10px;
        }
        .hk-notif-close-btn {
            display: none;
            width: 30px;
            height: 30px;
            border-radius: 8px;
            border: 1px solid var(--border, #E2E8F0);
            background: var(--surface-subtle, #F8FAFC);
            color: var(--text-secondary, #475569);
            font-size: 18px;
            line-height: 1;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .hk-notif-list {
            max-height: 380px;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
        }
        .hk-notif-item {
            position: relative;
            display: block;
            width: 100%;
            box-sizing: border-box;
            text-align: left;
            padding: 12px 14px;
            border: none;
            border-bottom: 1px solid var(--border-subtle, #F1F5F9);
            background: transparent;
            cursor: pointer;
            transition: background-color 140ms ease;
        }
        .hk-notif-item:hover { background: var(--surface-subtle, #F8FAFC); }
        .hk-notif-item.unread { background: rgba(0, 114, 188, 0.06); }
        .hk-notif-del-btn {
            width: 24px;
            height: 24px;
            border-radius: 6px;
            border: 1px solid transparent;
            background: transparent;
            color: var(--text-muted, #94A3B8);
            font-size: 15px;
            line-height: 1;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease;
        }
        .hk-notif-del-btn:hover {
            color: #EF4444;
            background: rgba(239, 68, 68, 0.08);
            border-color: rgba(239, 68, 68, 0.25);
        }
        .hk-notif-action-link {
            background: none;
            border: none;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            padding: 0;
        }
        body.hk-notif-sheet-open .header,
        body.hk-notif-sheet-open .admin-topbar {
            z-index: 1250 !important;
        }
        @media (max-width: 767px) {
            .hk-notif-backdrop.open {
                display: block;
            }
            .hk-notif-dropdown {
                position: fixed;
                top: auto;
                bottom: 0;
                left: 0;
                right: 0;
                width: 100%;
                max-width: 100vw;
                max-height: 78dvh;
                border-radius: 18px 18px 0 0;
                border-left: none;
                border-right: none;
                border-bottom: none;
                padding-bottom: env(safe-area-inset-bottom, 0px);
                box-shadow: 0 -10px 32px rgba(15, 23, 42, 0.22);
                z-index: 1250;
            }
            .hk-notif-head {
                padding: 14px 16px;
            }
            .hk-notif-close-btn {
                display: inline-flex;
            }
            .hk-notif-list {
                max-height: none;
                flex: 1;
            }
            .hk-notif-item {
                padding: 13px 16px;
            }
        }
    `;
    document.head.appendChild(style);
}

export function mountNotificationBell(hostEl, { isAdminPortal = false } = {}) {
    if (typeof document === 'undefined' || !hostEl) return;
    ensureBellStyles();

    const shouldRender = () => {
        if (!auth.isAuthenticated()) return false;
        if (isAdminPortal) return auth.isAdmin();
        return !auth.isAdmin();
    };

    let currentItems = [];
    let unreadCount = 0;
    let stompClient = null;
    let activeUserId = null;

    function disconnectRealtime() {
        activeUserId = null;
        if (stompClient) {
            try { stompClient.disconnect(() => {}); } catch (_) {}
            stompClient = null;
        }
    }

    async function connectRealtimeIfNeeded() {
        const user = auth.getUser();
        const userId = user?.id ? Number(user.id) : null;
        if (!shouldRender() || !userId) {
            disconnectRealtime();
            return;
        }
        if (stompClient && activeUserId === userId) {
            return;
        }
        disconnectRealtime();
        activeUserId = userId;

        const ok = await ensureStompClientLibs();
        if (!ok || activeUserId !== userId || !shouldRender()) return;

        try {
            const socket = new window.SockJS(`${CONFIG.API_BASE_URL}/ws`);
            const client = window.Stomp.over(socket);
            client.debug = () => {};
            client.connect({}, () => {
                if (activeUserId !== userId) {
                    try { client.disconnect(() => {}); } catch (_) {}
                    return;
                }
                client.subscribe(`/topic/notifications/user-${userId}`, async (msg) => {
                    let payload = null;
                    try { payload = JSON.parse(msg.body || '{}'); } catch (_) {}
                    const prevTopId = currentItems[0]?.id;
                    const data = await fetchNotifications();
                    const newest = data?.items?.[0];
                    if (newest && newest.id !== prevTopId) {
                        if (payload?.type === 'PAYMENT') {
                            toast.success(newest.title || 'Giao dịch mới thành công!');
                        } else {
                            toast.info(newest.title || 'Bạn có thông báo mới!');
                        }
                    }
                });
            }, () => {
                stompClient = null;
            });
            stompClient = client;
        } catch (_) {
            stompClient = null;
        }
    }

    function renderShell() {
        if (!shouldRender()) {
            hostEl.innerHTML = '';
            return;
        }

        hostEl.innerHTML = `
            <div class="hk-notif-wrap" id="hkNotifWrapper">
                <button type="button" class="hk-notif-btn" id="hkNotifBtn" aria-label="Thông báo" aria-expanded="false" title="Thông báo đơn hàng &amp; giao dịch">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                    </svg>
                    <span class="hk-notif-badge tabular-nums" id="hkNotifUnreadBadge">0</span>
                </button>
                <div class="hk-notif-backdrop" id="hkNotifBackdrop"></div>
                <div class="hk-notif-dropdown" id="hkNotifDropdown" role="dialog" aria-label="Danh sách thông báo">
                    <div class="hk-notif-head">
                        <strong style="font-size: 14px; color: var(--text-primary);">Thông báo</strong>
                        <div class="hk-notif-head-actions">
                            <button type="button" id="hkBtnMarkAllRead" class="hk-notif-action-link" style="color:var(--brand-blue, #0072BC);">
                                Đọc tất cả
                            </button>
                            <button type="button" id="hkBtnClearAllNotif" class="hk-notif-action-link" style="color:#EF4444; display:none;">
                                Xóa tất cả
                            </button>
                            <button type="button" class="hk-notif-close-btn" id="hkBtnCloseNotif" aria-label="Đóng thông báo">×</button>
                        </div>
                    </div>
                    <div class="hk-notif-list" id="hkNotifList">
                        <div style="padding: 24px 16px; text-align: center; font-size: 12.5px; color: var(--text-secondary);">Đang tải thông báo...</div>
                    </div>
                </div>
            </div>
        `;

        const btn = hostEl.querySelector('#hkNotifBtn');
        const dropdown = hostEl.querySelector('#hkNotifDropdown');
        const backdrop = hostEl.querySelector('#hkNotifBackdrop');
        const closeBtn = hostEl.querySelector('#hkBtnCloseNotif');
        const wrapper = hostEl.querySelector('#hkNotifWrapper');
        const markAllBtn = hostEl.querySelector('#hkBtnMarkAllRead');
        const clearAllBtn = hostEl.querySelector('#hkBtnClearAllNotif');

        const setNotifOpen = (open) => {
            dropdown?.classList.toggle('open', open);
            backdrop?.classList.toggle('open', open);
            document.body.classList.toggle('hk-notif-sheet-open', open);
            btn?.setAttribute('aria-expanded', String(open));
            if (open) {
                fetchNotifications();
            }
        };

        btn?.addEventListener('click', (e) => {
            e.stopPropagation();
            setNotifOpen(!dropdown?.classList.contains('open'));
        });

        backdrop?.addEventListener('click', (e) => {
            e.stopPropagation();
            setNotifOpen(false);
        });

        closeBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            setNotifOpen(false);
        });

        document.addEventListener('click', (e) => {
            if (wrapper && !wrapper.contains(e.target) && dropdown?.classList.contains('open')) {
                setNotifOpen(false);
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && dropdown?.classList.contains('open')) {
                setNotifOpen(false);
            }
        });

        markAllBtn?.addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
                await api.patch(CONFIG.ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ);
                unreadCount = 0;
                currentItems = currentItems.map(i => ({ ...i, isRead: true }));
                renderFeedList();
            } catch (_) {}
        });

        clearAllBtn?.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!currentItems.length) return;
            try {
                await api.delete(CONFIG.ENDPOINTS.NOTIFICATIONS.CLEAR_ALL);
                unreadCount = 0;
                currentItems = [];
                renderFeedList();
                toast.success('Đã xóa toàn bộ thông báo.');
            } catch (err) {
                toast.error(err.message || 'Không thể xóa thông báo.');
            }
        });

        fetchNotifications();
        connectRealtimeIfNeeded();
    }

    function updateBadge() {
        const badge = hostEl.querySelector('#hkNotifUnreadBadge');
        if (!badge) return;
        badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        badge.style.display = unreadCount > 0 ? 'inline-flex' : 'none';
    }

    function renderFeedList() {
        updateBadge();
        const listEl = hostEl.querySelector('#hkNotifList');
        const clearBtn = hostEl.querySelector('#hkBtnClearAllNotif');
        const markBtn = hostEl.querySelector('#hkBtnMarkAllRead');
        if (clearBtn) clearBtn.style.display = currentItems.length > 0 ? 'inline-block' : 'none';
        if (markBtn) markBtn.style.display = currentItems.length > 0 ? 'inline-block' : 'none';
        if (!listEl) return;

        if (!currentItems.length) {
            listEl.innerHTML = `
                <div style="padding: 28px 16px; text-align: center; font-size: 12.5px; color: var(--text-secondary);">
                    Chưa có thông báo giao dịch hoặc đơn hàng nào.
                </div>
            `;
            return;
        }

        listEl.innerHTML = currentItems.map(item => {
            const meta = getTypeMeta(item.type);
            const unread = !item.isRead;
            return `
                <div role="button" tabindex="0" class="hk-notif-item ${unread ? 'unread' : ''}" data-notif-id="${item.id}" data-notif-url="${escapeHtml(item.targetUrl || '')}">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
                        <span style="font-size:10.5px; font-weight:700; padding:2px 7px; border-radius:4px; color:${meta.color}; background:${meta.bg};">${meta.label}</span>
                        <span style="display:inline-flex; align-items:center; gap:6px;">
                            <span style="font-size:11px; color:var(--text-muted, #94A3B8);" class="tabular-nums">${escapeHtml(formatRelativeTime(item.createdAt))}</span>
                            <button type="button" class="hk-notif-del-btn" data-del-notif-id="${item.id}" title="Xóa thông báo này" aria-label="Xóa thông báo">×</button>
                        </span>
                    </div>
                    <div style="font-size:12.5px; font-weight:${unread ? '700' : '600'}; color:var(--text-primary); margin-bottom:2px; line-height:1.35;">
                        ${escapeHtml(item.title || '')}
                    </div>
                    <div style="font-size:12px; color:var(--text-secondary); line-height:1.45;">
                        ${escapeHtml(item.message || '')}
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('[data-del-notif-id]').forEach(delBtn => {
            delBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const id = Number(delBtn.dataset.delNotifId);
                const targetItem = currentItems.find(x => Number(x.id) === id);
                try {
                    await api.delete(CONFIG.ENDPOINTS.NOTIFICATIONS.DELETE(id));
                    if (targetItem && !targetItem.isRead && unreadCount > 0) {
                        unreadCount = Math.max(0, unreadCount - 1);
                    }
                    currentItems = currentItems.filter(x => Number(x.id) !== id);
                    renderFeedList();
                } catch (err) {
                    toast.error(err.message || 'Không thể xóa thông báo.');
                }
            });
        });

        listEl.querySelectorAll('[data-notif-id]').forEach(rowEl => {
            const openNotification = async () => {
                const id = Number(rowEl.dataset.notifId);
                const rawTarget = rowEl.dataset.notifUrl;
                try {
                    await api.patch(CONFIG.ENDPOINTS.NOTIFICATIONS.MARK_READ(id));
                } catch (_) {}
                window.location.href = resolveNotificationTarget(rawTarget);
            };
            rowEl.addEventListener('click', openNotification);
            rowEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openNotification();
                }
            });
        });
    }

    async function fetchNotifications() {
        if (!shouldRender()) return null;
        try {
            const data = await api.get(CONFIG.ENDPOINTS.NOTIFICATIONS.LIST, { page: 0, size: 15 }, { retries: 1 });
            unreadCount = Number(data?.unreadCount || 0);
            currentItems = Array.isArray(data?.items) ? data.items : [];
            renderFeedList();
            return data;
        } catch (_) {
            return null;
        }
    }

    renderShell();

    if (!shouldRender()) {
        disconnectRealtime();
    }

    window.addEventListener('hk:auth-changed', () => {
        if (!shouldRender()) disconnectRealtime();
        renderShell();
    });

    window.__hkRefreshNotifications = fetchNotifications;
    return { refresh: fetchNotifications };
}
