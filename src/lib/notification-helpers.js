/**
 * notification-helpers.js - Relative Timestamps, Route Normalization & Notification Type Meta
 */

import { CONFIG } from './config.js';
import { parseServerDate, formatDate } from './utils.js';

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
    if (map[clean]) return map[clean];
    if (clean === '/admin' || clean.startsWith('/admin/')) {
        return `${CONFIG.ADMIN_BASE_PATH}${clean.slice('/admin'.length)}`;
    }
    return clean;
}

export function getNotificationTypeMeta(type) {
    const t = String(type || '').toUpperCase();
    if (t === 'PAYMENT') return { label: 'Giao dịch', color: '#047857', bg: '#ECFDF5' };
    if (t === 'ORDER') return { label: 'Đơn hàng', color: '#0072BC', bg: '#EFF6FF' };
    if (t === 'WARRANTY') return { label: 'Bảo hành', color: '#B45309', bg: '#FFFBEB' };
    if (t === 'REPAIR') return { label: 'Sửa chữa', color: '#005A96', bg: '#EFF6FF' };
    return { label: 'Hệ thống', color: '#4B5563', bg: '#F1F5F9' };
}
