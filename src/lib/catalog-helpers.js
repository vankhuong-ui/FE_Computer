/**
 * catalog-helpers.js - Pure Storefront Catalog, Price Presets, Showroom Status & Spec Helpers
 */

export const BRAND_COLORS = {
    ASUS: '#00539B',
    HP: '#0096D6',
    DELL: '#007DB8',
    APPLE: '#111827',
    MACBOOK: '#111827',
    LENOVO: '#E2231A',
    ACER: '#83B81A',
    MSI: '#D91F26',
    GIGABYTE: '#F37021',
    LOGITECH: '#00B8FC',
    KEYCHRON: '#EA580C',
    HYPERX: '#D91F26',
    KINGSTON: '#991B1B',
    SAMSUNG: '#1428A0',
    ANKER: '#0284C7'
};

export const ACCESSORY_BRAND_SET = new Set(['LOGITECH', 'KEYCHRON', 'HYPERX', 'KINGSTON', 'SAMSUNG', 'ANKER']);

export const PRICE_PRESETS = {
    DEFAULT: [
        { key: '', label: 'Tất cả mức giá', min: null, max: null },
        { key: 'u15', label: 'Dưới 15 triệu', min: null, max: 15000000 },
        { key: '15_20', label: '15 - 20 triệu', min: 15000000, max: 20000000 },
        { key: '20_30', label: '20 - 30 triệu', min: 20000000, max: 30000000 },
        { key: 'a30', label: 'Trên 30 triệu', min: 30000000, max: null }
    ],
    ACCESSORY: [
        { key: '', label: 'Tất cả mức giá', min: null, max: null },
        { key: 'u500k', label: 'Dưới 500.000₫', min: null, max: 500000 },
        { key: '500k_1m', label: '500.000₫ - 1 triệu', min: 500000, max: 1000000 },
        { key: '1m_2m', label: '1 - 2 triệu', min: 1000000, max: 2000000 },
        { key: 'a2m', label: 'Trên 2 triệu', min: 2000000, max: null }
    ]
};

export function inferCategoryGroup(cat) {
    if (cat?.groupType) return String(cat.groupType).toUpperCase();
    const name = (cat?.nameCategories || cat?.name || '').toLowerCase();
    if (/phụ kiện|chuột|bàn phím|tai nghe|balo|túi|sạc|cáp|hub|ram|ssd|ổ cứng|linh kiện/.test(name)) {
        return 'ACCESSORY';
    }
    if (/pc|máy bàn|workstation|màn hình|monitor|desktop/.test(name)) {
        return 'PC';
    }
    return 'LAPTOP';
}

export function parseSpecTags(rawSpecs, groupType, categoryName) {
    if (rawSpecs && String(rawSpecs).trim()) {
        const parts = String(rawSpecs)
            .split(/[|,;/\n]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        if (parts.length) return parts.slice(0, 3);
    }
    if (groupType === 'ACCESSORY') {
        return [categoryName || 'Phụ kiện chính hãng', 'Bảo hành 12-36T', 'Đổi mới nếu lỗi'];
    }
    if (groupType === 'PC') {
        return ['PC / Màn hình', 'Linh kiện chính hãng', 'Bảo hành 36T'];
    }
    return ['Chính hãng 100%', 'RAM 16 GB', 'SSD 512 GB'];
}

export function splitCompareSpecs(rawSpecs) {
    if (!rawSpecs || !String(rawSpecs).trim()) return [];
    return String(rawSpecs)
        .split(/[|;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
}

export function getStoreOpenStatus(openingHours) {
    const raw = String(openingHours || '08:00 - 21:00');
    const m = raw.match(/(\d{1,2})[:h](\d{2})\s*-\s*(\d{1,2})[:h](\d{2})/);
    if (!m) return { open: true, label: 'Đang hoạt động' };

    const openMins = Number(m[1]) * 60 + Number(m[2]);
    const closeMins = Number(m[3]) * 60 + Number(m[4]);
    const now = new Date();
    const curMins = now.getHours() * 60 + now.getMinutes();
    const isOpen = curMins >= openMins && curMins <= closeMins;
    const openStr = `${m[1].padStart(2, '0')}:${m[2]}`;
    return {
        open: isOpen,
        label: isOpen ? 'Đang mở cửa' : `Ngoài giờ · Mở ${openStr}`
    };
}

export function slugifyVietnamese(text) {
    return String(text || '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
}
