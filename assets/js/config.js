/**
 * config.js - Central Configuration for HK COMPUTER (FE_Computer)
 *
 * The storefront operates from one authoritative showroom and warehouse.
 */

const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
const useLocalRoutes = isLocalhost || (typeof window !== 'undefined' && window.location.protocol === 'file:');
const defaultApiUrl = isLocalhost ? 'http://localhost:8080' : 'https://be-computer.onrender.com';

const safeStorage = {
    get(key) {
        try {
            return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
        } catch (_) {
            return null;
        }
    },
    set(key, value) {
        try {
            if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
        } catch (_) {}
    }
};

export const STORE_INFO = Object.freeze({
    name: 'HK COMPUTER — Showroom Chính',
    address: '123 Thái Hà, P. Trung Liệt, Q. Đống Đa, Hà Nội',
    city: 'Hà Nội',
    hotline: '1800 6889',
    phone: '024 7300 6801',
    hours: '08:00 - 21:00 (Tất cả các ngày trong tuần)',
    services: 'Phân phối Laptop, PC, Phụ kiện chính hãng · Sửa chữa trong ngày · Bảo hành điện tử'
});

export const CONFIG = {
    BRAND_NAME: 'HK COMPUTER',
    HOTLINE: '1800 6889',
    OPEN_HOURS: '08:00 - 21:00 (T2 - CN)',
    STORE: STORE_INFO,
    API_BASE_URL: safeStorage.get('CUSTOM_API_BASE_URL') || defaultApiUrl,

    ENDPOINTS: {
        AUTH: {
            LOGIN: '/api/account/login',
            REGISTER: '/api/account/register',
            LOGOUT: '/api/account/logout',
            REFRESH_TOKEN: '/api/account/refresh-token',
            SEARCH_EMAIL: '/api/account/gmail',
            SEND_OTP: '/api/account/send-code',
            CHECK_OTP: '/api/account/check-code',
            FORGOT_PASSWORD: '/api/account/forgot-password',
            SET_GOOGLE_PASSWORD: '/api/account/set-gg-password',
            CHECK_PASSWORD: '/api/account/check-password',
            ADMIN_LIST: '/api/account',
            ADMIN_ENABLE: (id) => `/api/account/${id}/enable`,
            USER_ADDRESS_MY: '/api/useraddresses/user',
            USER_ADDRESS_CREATE: '/api/useraddresses/create',
            USER_ADDRESS_UPDATE: (id) => `/api/useraddresses/${id}/update`,
            USER_ADDRESS_DELETE: (id) => `/api/useraddresses/${id}/delete`,
        },
        MEDIA: {
            UPLOAD: '/api/media/upload',
            GET: (id) => `/api/media/${encodeURIComponent(id)}`,
        },
        PRODUCTS: {
            LIST: '/api/products',
            CATALOG: '/api/products/catalog',
            SEARCH: '/api/products/search',
            DETAIL: (id) => `/api/products/${id}/detailproduct`,
            DETAIL_BY_SLUG: (slug) => `/api/products/slug/${encodeURIComponent(slug)}`,
            BY_BRAND: (brandId) => `/api/products/${brandId}/product_brands`,
            BY_CATEGORY: (catId) => `/api/products/${catId}/product_categories`,
            BY_CAT_AND_BRAND: (catId, brandId) => `/api/products/${catId}/${brandId}/product_categories_brands`,
            CREATE: '/api/products/create',
            UPDATE: (id) => `/api/products/${id}/update`,
            DELETE: (id) => `/api/products/${id}/delete`,
            EXCEL_TEMPLATE: '/api/products/excel/template',
            EXCEL_EXPORT: '/api/products/excel/export',
            EXCEL_IMPORT: '/api/products/excel/import',
        },
        BRANDS: {
            LIST: '/api/brands',
            SEARCH: '/api/brands/search',
            CREATE: '/api/brands/create',
            UPDATE: (id) => `/api/brands/${id}/update`,
            DELETE: (id) => `/api/brands/${id}/delete`,
        },
        CATEGORIES: {
            LIST: '/api/categories',
            CREATE: '/api/categories/create',
            UPDATE: (id) => `/api/categories/${id}/update`,
            DELETE: (id) => `/api/categories/${id}/delete`,
        },
        INVENTORY: {
            LIST: '/api/inventory',
            CREATE: '/api/inventory/create',
            UPDATE_STOCK: (id) => `/api/inventory/${id}/soluong`,
            ADJUST_STOCK: (id) => `/api/inventory/${id}/adjust`,
            SEARCH: '/api/inventory/search',
            USER_DETAIL: (productId) => `/api/inventory/${productId}/user`,
        },
        CART: {
            GET: '/api/cart/my-cart',
            ADD: '/api/cart/add',
            UPDATE: (productId, quality) => `/api/cart/${productId}/update?quality=${quality}`,
            REMOVE: (cartId) => `/api/cart/${cartId}`,
        },
        ORDERS: {
            LIST: '/api/orders',
            MY_ORDERS: '/api/orders/my-orders',
            DETAIL: (id) => `/api/orders/${id}`,
            CREATE: '/api/orders/create',
            CANCEL: (id) => `/api/orders/${id}/cancel`,
            UPDATE_ADDRESS: (id, addressId) => `/api/orders/${id}/update-address?address_id=${addressId}`,
            ADMIN_UPDATE_STATUS: (id, status) => `/api/orders/${id}/update-status?status=${status}`,
            EXCEL_EXPORT: '/api/orders/excel/export',
        },
        PAYMENT: {
            VNPAY_CREATE: (orderId) => `/api/payment/create-vnpay/${orderId}`,
            SEPAY_CREATE: (orderId) => `/api/payment/create-sepay/${orderId}`,
            SEPAY_WEBHOOK: '/api/payment/sepay-webhook',
            VERIFY: '/api/payment/verify',
            HISTORY: '/api/payment/order/history',
            LATEST: (orderId) => `/api/payment/order/${orderId}/latest`,
        },
        REVIEW: {
            LIST_BY_PRODUCT: (productId) => `/api/reviews/product/${productId}`,
            CREATE: '/api/reviews',
            CHECK: '/api/reviews/check',
            DELETE_MINE: (id) => `/api/reviews/${id}`,
            ADMIN_LIST: '/api/reviews/admin',
            ADMIN_DELETE: (id) => `/api/reviews/admin/${id}`,
        },
        WARRANTY: {
            LOOKUP: '/api/warranty/lookup',
            MY_CARDS: '/api/warranty/my-cards',
            MY_CLAIMS: '/api/warranty/my-claims',
            CREATE_CLAIM: '/api/warranty/claims',
            ADMIN_ALL: '/api/warranty/admin/all',
            ADMIN_UPDATE_STATUS: (id, status) => `/api/warranty/admin/${id}/status?status=${status}`,
        },
        REPAIRS: {
            CREATE: '/api/repairs',
            MY_BOOKINGS: '/api/repairs/my-bookings',
            ADMIN_ALL: '/api/repairs/admin/all',
            ADMIN_UPDATE_STATUS: (id, status) => `/api/repairs/admin/${id}/status?status=${status}`,
        },
        CHAT_AI: {
            SEND: '/api/chat',
        },
        NOTIFICATIONS: {
            LIST: '/api/notifications',
            MARK_READ: (id) => `/api/notifications/${id}/read`,
            MARK_ALL_READ: '/api/notifications/read-all',
            DELETE: (id) => `/api/notifications/${id}`,
            CLEAR_ALL: '/api/notifications',
        },
        ADMIN_DASHBOARD: {
            SUMMARY: '/api/admin/dashboard/summary',
        }
    },

    ROUTES: {
        HOME: useLocalRoutes ? 'index.html' : '/',
        LOGIN: useLocalRoutes ? 'index.html' : '/',
        REGISTER: useLocalRoutes ? 'index.html' : '/',
        CART: useLocalRoutes ? 'cart.html' : '/gio-hang',
        CHECKOUT: useLocalRoutes ? 'checkout.html' : '/thanh-toan',
        PROFILE: useLocalRoutes ? 'profile.html' : '/tai-khoan',
        ORDERS: useLocalRoutes ? 'order.html' : '/don-hang',
        REVIEW: useLocalRoutes ? 'review.html' : '/danh-gia',
        WARRANTY: useLocalRoutes ? 'warranty.html' : '/bao-hanh',
        CHANGE_PASSWORD: useLocalRoutes ? 'setpassword.html' : '/doi-mat-khau',
        ADMIN_DASHBOARD: useLocalRoutes ? 'trangchu-admin.html' : '/admin',
        ADMIN_PRODUCTS: useLocalRoutes ? 'admin-product.html' : '/admin/san-pham',
        ADMIN_CATEGORIES: useLocalRoutes ? 'admin-category.html' : '/admin/danh-muc',
        ADMIN_BRANDS: useLocalRoutes ? 'admin-brand.html' : '/admin/thuong-hieu',
        ADMIN_INVENTORY: useLocalRoutes ? 'admin-inventory.html' : '/admin/ton-kho',
        ADMIN_ORDERS: useLocalRoutes ? 'admin-orders.html' : '/admin/don-hang',
        ADMIN_PAYMENTS: useLocalRoutes ? 'admin-payment.html' : '/admin/thanh-toan',
        ADMIN_WARRANTY: useLocalRoutes ? 'admin-warranty.html' : '/admin/bao-hanh',
        ADMIN_REPAIRS: useLocalRoutes ? 'admin-repairs.html' : '/admin/sua-chua',
        ADMIN_ACCOUNTS: useLocalRoutes ? 'admin-account.html' : '/admin/tai-khoan',
        ADMIN_LOGIN: useLocalRoutes ? 'dang-nhap-admin.html' : '/admin/dang-nhap',
        PAYMENT_RESULT: useLocalRoutes ? 'payment-result.html' : '/ket-qua-thanh-toan',
    }
};

/**
 * Builds clean SEO product path (/san-pham/:slug on Vercel, detailproductuser.html?slug=:slug on localhost)
 */
export function buildProductPath(product, locObj = (typeof window !== 'undefined' ? window.location : null)) {
    const host = locObj?.hostname || 'localhost';
    const local = host === 'localhost' || host === '127.0.0.1';
    const slug = product?.slug ? String(product.slug).trim() : '';
    const id = product?.id;

    if (!local) {
        if (slug) return `/san-pham/${encodeURIComponent(slug)}`;
        return `/san-pham?id=${encodeURIComponent(id ?? '')}`;
    }
    if (slug) return `detailproductuser.html?slug=${encodeURIComponent(slug)}`;
    return `detailproductuser.html?id=${encodeURIComponent(id ?? '')}`;
}

/**
 * Extracts { id, slug } from either /san-pham/:slug clean path or ?slug= / ?id= query parameters
 */
export function parseProductRouteParams(locObj = (typeof window !== 'undefined' ? window.location : null)) {
    const pathname = locObj?.pathname || '';
    const search = locObj?.search || '';
    const params = new URLSearchParams(search);
    let slug = params.get('slug')?.trim() || '';
    const id = params.get('id')?.trim() || '';

    if (!slug) {
        const match = pathname.match(/^\/san-pham\/([^/?#]+)/i);
        if (match && match[1]) {
            try {
                slug = decodeURIComponent(match[1]).trim();
            } catch (_) {
                slug = match[1].trim();
            }
        }
    }
    return { id: id || null, slug };
}
