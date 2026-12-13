import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { ensureStompClientLibs } from '../../lib/stomp-client.js';
import {
    formatRelativeTime,
    getNotificationTypeMeta,
    resolveNotificationTarget
} from '../../lib/notification-helpers.js';
import { toast } from '../../lib/toast.js';
import { useAuth } from '../auth/AuthContext.jsx';

export function NotificationBell({ isAdminPortal = false }) {
    const { user, isAuthenticated, isAdmin } = useAuth();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const wrapRef = useRef(null);

    const canShow = isAuthenticated && (isAdminPortal ? isAdmin : !isAdmin);

    const fetchNotifications = useCallback(async () => {
        if (!canShow) return;
        try {
            const data = await api.get(CONFIG.ENDPOINTS.NOTIFICATIONS.LIST);
            const list = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
            setItems(list);
            setUnreadCount(typeof data?.unreadCount === 'number'
                ? data.unreadCount
                : list.filter((n) => !n.read && !n.isRead).length);
        } catch (_) {}
    }, [canShow]);

    useEffect(() => {
        if (!canShow) {
            setItems([]);
            setUnreadCount(0);
            return;
        }
        fetchNotifications();
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') fetchNotifications();
        }, 45000);
        return () => clearInterval(interval);
    }, [canShow, fetchNotifications]);

    // Real-time STOMP WebSocket subscription
    useEffect(() => {
        if (!canShow || !user?.id) return undefined;
        let active = true;
        let stompClient = null;
        let sub = null;

        ensureStompClientLibs().then((ready) => {
            if (!active || !ready || typeof window.SockJS === 'undefined' || typeof window.Stomp === 'undefined') return;
            try {
                const socket = new window.SockJS(`${CONFIG.API_BASE_URL}/ws`);
                stompClient = window.Stomp.over(socket);
                stompClient.debug = () => {};
                stompClient.connect({}, () => {
                    if (!active) {
                        try { stompClient.disconnect(); } catch (_) {}
                        return;
                    }
                    const topic = `/topic/notifications/user-${user.id}`;
                    sub = stompClient.subscribe(topic, () => {
                        fetchNotifications();
                    });
                }, () => {});
            } catch (_) {}
        });

        return () => {
            active = false;
            try { sub?.unsubscribe(); } catch (_) {}
            try { if (stompClient?.connected) stompClient.disconnect(); } catch (_) {}
        };
    }, [canShow, isAdminPortal, user?.id, fetchNotifications]);

    useEffect(() => {
        const onDocClick = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('click', onDocClick);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('click', onDocClick);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    if (!canShow) return null;

    const handleMarkAllRead = async () => {
        try {
            await api.patch(CONFIG.ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ);
            setItems((prev) => prev.map((n) => ({ ...n, read: true, isRead: true })));
            setUnreadCount(0);
        } catch (err) {
            toast.error(err.message || 'Không thể đánh dấu đã đọc.');
        }
    };

    const handleClearAll = async () => {
        const ok = await toast.confirm({
            title: 'Xóa tất cả thông báo?',
            message: 'Toàn bộ lịch sử thông báo sẽ bị xóa khỏi danh sách của bạn.',
            confirmText: 'Xóa tất cả',
            danger: true
        });
        if (!ok) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.NOTIFICATIONS.CLEAR_ALL);
            setItems([]);
            setUnreadCount(0);
            toast.info('Đã xóa tất cả thông báo.');
        } catch (err) {
            toast.error(err.message || 'Không thể xóa thông báo.');
        }
    };

    const handleItemClick = async (notif) => {
        const isRead = Boolean(notif.read || notif.isRead);
        if (!isRead && notif.id) {
            try {
                await api.patch(CONFIG.ENDPOINTS.NOTIFICATIONS.MARK_READ(notif.id));
                setItems((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true, isRead: true } : n)));
                setUnreadCount((c) => Math.max(0, c - 1));
            } catch (_) {}
        }
        setOpen(false);
        const target = resolveNotificationTarget(notif.targetUrl || notif.link);
        if (target && /^\/(?!\/)/.test(target)) {
            navigate(target);
        }
    };

    const handleDeleteItem = async (e, id) => {
        e.stopPropagation();
        try {
            await api.delete(CONFIG.ENDPOINTS.NOTIFICATIONS.DELETE(id));
            setItems((prev) => {
                const removed = prev.find((n) => n.id === id);
                if (removed && !removed.read && !removed.isRead) {
                    setUnreadCount((c) => Math.max(0, c - 1));
                }
                return prev.filter((n) => n.id !== id);
            });
        } catch (err) {
            toast.error(err.message || 'Không thể xóa thông báo.');
        }
    };

    return (
        <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <button
                type="button"
                className="cart-icon-btn"
                aria-label="Thông báo"
                aria-expanded={open}
                onClick={(e) => {
                    e.stopPropagation();
                    setOpen((v) => !v);
                    if (!open) fetchNotifications();
                }}
            >
                <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
                {unreadCount > 0 && (
                    <span className="cart-icon-badge" style={{ display: 'inline-flex' }}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Danh sách thông báo"
                    style={{
                        position: 'absolute',
                        top: 'calc(100% + 8px)',
                        right: 0,
                        width: 'min(360px, calc(100vw - 24px))',
                        maxHeight: '72dvh',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-md)',
                        boxShadow: 'var(--shadow-modal)',
                        zIndex: 'var(--z-dropdown)',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                        <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                            Thông báo {unreadCount > 0 ? `(${unreadCount})` : ''}
                        </strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {unreadCount > 0 && (
                                <button type="button" className="btn btn-outline btn-sm" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleMarkAllRead} title="Đánh dấu đã đọc tất cả">
                                    <CheckCheck size={13} /> Đọc hết
                                </button>
                            )}
                            {items.length > 0 && (
                                <button type="button" className="btn btn-outline btn-sm text-danger" style={{ padding: '4px 8px', fontSize: 11 }} onClick={handleClearAll} title="Xóa tất cả thông báo">
                                    <Trash2 size={13} />
                                </button>
                            )}
                            <button type="button" className="modal-close-btn" onClick={() => setOpen(false)} aria-label="Đóng thông báo">
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    <div style={{ overflowY: 'auto', flex: 1 }}>
                        {items.length === 0 ? (
                            <div style={{ padding: '32px 16px', textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                                Chưa có thông báo nào.
                            </div>
                        ) : items.map((n) => {
                            const isRead = Boolean(n.read || n.isRead);
                            const meta = getNotificationTypeMeta(n.type);
                            return (
                                <div
                                    key={n.id}
                                    style={{
                                        padding: '10px 14px',
                                        borderBottom: '1px solid var(--border-subtle)',
                                        background: isRead ? 'var(--surface)' : 'var(--brand-blue-soft)',
                                        display: 'flex',
                                        gap: 8,
                                        alignItems: 'flex-start'
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleItemClick(n)}
                                        style={{
                                            flex: 1,
                                            minWidth: 0,
                                            textAlign: 'left',
                                            background: 'none',
                                            border: 'none',
                                            padding: 0,
                                            cursor: 'pointer',
                                            font: 'inherit'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                            <span style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 6px', borderRadius: 4, color: meta.color, background: meta.bg }}>
                                                {meta.label}
                                            </span>
                                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }} className="tabular-nums">
                                                {formatRelativeTime(n.createdAt)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 'var(--text-xs)', fontWeight: isRead ? 500 : 700, color: 'var(--text-primary)', marginBottom: 2 }}>
                                            {n.title}
                                        </div>
                                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                            {n.message}
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        aria-label="Xóa thông báo"
                                        onClick={(e) => handleDeleteItem(e, n.id)}
                                        style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 4 }}
                                    >
                                        <Trash2 size={14} aria-hidden="true" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
