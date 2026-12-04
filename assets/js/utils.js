/**
 * utils.js - Shared Frontend Utilities (HK COMPUTER)
 * Reuses cached Intl formatters to avoid per-render instantiation overhead.
 * Normalizes backend LocalDateTime strings to Vietnam timezone (Asia/Ho_Chi_Minh, +07:00).
 */

import { CONFIG } from './config.js';

const VND_CURRENCY_FORMATTER = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND'
});

const VND_PLAIN_FORMATTER = new Intl.NumberFormat('vi-VN');

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
});

const VN_DATETIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
});

const HTML_ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
};

/**
 * Parses backend LocalDateTime or ISO strings accurately in Asia/Ho_Chi_Minh (+07:00).
 * Backend LocalDateTime serializes without offset (e.g. "2026-11-29T21:45:00");
 * appending "+07:00" ensures consistent epoch timestamps regardless of browser timezone.
 */
export function parseServerDate(dateInput) {
    if (!dateInput) return null;
    if (dateInput instanceof Date) {
        return Number.isNaN(dateInput.getTime()) ? null : dateInput;
    }
    if (typeof dateInput === 'number') {
        const d = new Date(dateInput);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const raw = String(dateInput).trim();
    if (!raw) return null;
    const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
    const isoCandidate = (!hasZone && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw))
        ? `${raw}+07:00`
        : raw;
    const parsed = new Date(isoCandidate);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getVietnamTodayIso() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    return (y && m && d) ? `${y}-${m}-${d}` : new Date().toLocaleDateString('sv-SE');
}

export function formatPrice(amount) {
    return VND_CURRENCY_FORMATTER.format(Number(amount) || 0);
}

export function formatVnd(amount) {
    return `${VND_PLAIN_FORMATTER.format(Math.round(Number(amount) || 0))}₫`;
}

export function formatDate(dateInput) {
    const d = parseServerDate(dateInput);
    return d ? VN_DATE_FORMATTER.format(d) : 'N/A';
}

export function formatDateTime(dateInput) {
    const d = parseServerDate(dateInput);
    return d ? VN_DATETIME_FORMATTER.format(d) : '-';
}

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function resolveProductInStock(product, inventory = null) {
    if (inventory && typeof inventory.inStock === 'boolean') return inventory.inStock;
    if (product && typeof product.inStock === 'boolean') return product.inStock;
    const rawQty = inventory?.soluong ?? product?.totalStock;
    if (rawQty != null) return Number(rawQty) > 0;
    return false;
}

export function formatStockStatus(inStock) {
    return inStock ? 'Còn hàng' : 'Tạm hết hàng';
}

export function isValidVietnamPhone(phone) {
    return /^0\d{9}$/.test(String(phone ?? '').trim());
}

export function debounce(fn, delayMs = 300) {
    let timerId = null;
    return function debounced(...args) {
        clearTimeout(timerId);
        timerId = setTimeout(() => fn.apply(this, args), delayMs);
    };
}

export function resolveMediaUrl(rawUrl) {
    const val = String(rawUrl ?? '').trim();
    if (!val) return '';
    if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:') || val.startsWith('blob:')) {
        return val;
    }
    if (val.startsWith('/api/media/')) {
        return `${CONFIG.API_BASE_URL}${val}`;
    }
    return val;
}