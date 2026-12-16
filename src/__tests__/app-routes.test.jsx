import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App.jsx';
import { api } from '../lib/api.js';
import { CONFIG } from '../lib/config.js';

vi.mock('../lib/api.js', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
        upload: vi.fn(),
        download: vi.fn()
    }
}));

function createMemoryStorage() {
    const store = new Map();
    return {
        getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
        setItem: (k, v) => { store.set(String(k), String(v)); },
        removeItem: (k) => { store.delete(String(k)); },
        clear: () => { store.clear(); },
        get length() { return store.size; },
        key: (i) => Array.from(store.keys())[i] ?? null
    };
}

describe('AppRoutes integration & legacy compatibility', () => {
    beforeEach(() => {
        Object.defineProperty(window, 'localStorage', { value: createMemoryStorage(), configurable: true });
        Object.defineProperty(window, 'sessionStorage', { value: createMemoryStorage(), configurable: true });
        vi.clearAllMocks();
        window.scrollTo = vi.fn();
    });

    it('hides admin portal from unauthenticated and non-admin users, and grants access only to ROLE_ADMIN', async () => {
        api.get.mockResolvedValue({ content: [], totalPages: 0, totalElements: 0 });

        // 1. Unauthenticated visitor probing /admin and stealth path is silently sent to storefront
        const first = render(
            <MemoryRouter initialEntries={['/admin']}>
                <AppRoutes />
            </MemoryRouter>
        );
        await waitFor(() => {
            expect(screen.queryByRole('heading', { name: /Đăng nhập Quản trị/i })).toBeNull();
            expect(screen.getByRole('search')).toBeTruthy();
        });
        first.unmount();

        // 2. Non-admin USER probing stealth admin path is silently redirected to storefront
        window.sessionStorage.setItem('accountInfo', JSON.stringify({ id: 2, accountname: 'KhachHang', role: 'USER' }));
        const second = render(
            <MemoryRouter initialEntries={[CONFIG.ROUTES.ADMIN_DASHBOARD]}>
                <AppRoutes />
            </MemoryRouter>
        );
        await waitFor(() => {
            expect(screen.queryByText(/Bảng điều khiển BI/i)).toBeNull();
            expect(screen.getByRole('search')).toBeTruthy();
        });
        second.unmount();

        // 3. Authenticated ADMIN accessing stealth admin path renders AdminLayout
        window.sessionStorage.setItem('accountInfo', JSON.stringify({ id: 1, accountname: 'RootAdmin', role: 'ADMIN' }));
        render(
            <MemoryRouter initialEntries={[CONFIG.ROUTES.ADMIN_DASHBOARD]}>
                <AppRoutes />
            </MemoryRouter>
        );
        await waitFor(() => {
            expect(screen.getByText(/Bảng điều khiển BI/i)).toBeTruthy();
        });
    });

    it('verifies VNPay return parameters on both /payment-result.html and /ket-qua-thanh-toan', async () => {
        api.post.mockResolvedValue({ success: true });

        const { unmount } = render(
            <MemoryRouter initialEntries={['/payment-result.html?vnp_ResponseCode=00&vnp_TxnRef=DH42&vnp_Amount=1500000000']}>
                <AppRoutes />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith('/api/payment/verify', {
                params: {
                    vnp_ResponseCode: '00',
                    vnp_TxnRef: 'DH42',
                    vnp_Amount: '1500000000'
                }
            });
            expect(screen.getByRole('heading', { name: /Thanh toán thành công/i })).toBeTruthy();
        });

        unmount();
        vi.clearAllMocks();
        api.post.mockResolvedValue({ success: true });

        render(
            <MemoryRouter initialEntries={['/ket-qua-thanh-toan?vnp_ResponseCode=00&vnp_TxnRef=DH99']}>
                <AppRoutes />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(api.post).toHaveBeenCalledWith('/api/payment/verify', {
                params: {
                    vnp_ResponseCode: '00',
                    vnp_TxnRef: 'DH99'
                }
            });
            expect(screen.getByText('DH99')).toBeTruthy();
        });
    });

    it('routes /san-pham/:slug and /detailproductuser.html?id=5 to ProductDetailPage', async () => {
        const mockProduct = {
            id: 5,
            nameProduct: 'Laptop ASUS Zenbook 14 OLED',
            slug: 'laptop-asus-zenbook-14-oled',
            price: 22990000,
            warrantyMonths: 24,
            inStock: true,
            specs: 'CPU: Ultra 5 | RAM: 16GB',
            images: ['/api/media/demo.jpg']
        };
        api.get.mockImplementation((url) => {
            if (url.includes('/api/products/slug/') || url.includes('/api/products/5/detailproduct')) {
                return Promise.resolve(mockProduct);
            }
            if (url.includes('/api/reviews/product/')) {
                return Promise.resolve({ content: [], averageRating: 0, totalElements: 0 });
            }
            if (url.includes('/api/inventory/')) {
                return Promise.resolve({ inStock: true });
            }
            return Promise.resolve([]);
        });

        const { unmount } = render(
            <MemoryRouter initialEntries={['/san-pham/laptop-asus-zenbook-14-oled']}>
                <AppRoutes />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByRole('heading', { name: /Laptop ASUS Zenbook 14 OLED/i })).toBeTruthy();
        });

        unmount();
        vi.clearAllMocks();
        api.get.mockImplementation((url) => {
            if (url.includes('/api/products/5/detailproduct')) return Promise.resolve(mockProduct);
            if (url.includes('/api/reviews/product/')) return Promise.resolve({ content: [] });
            if (url.includes('/api/inventory/')) return Promise.resolve({ inStock: true });
            return Promise.resolve([]);
        });

        render(
            <MemoryRouter initialEntries={['/detailproductuser.html?id=5']}>
                <AppRoutes />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByRole('heading', { name: /Laptop ASUS Zenbook 14 OLED/i })).toBeTruthy();
        });
    });
});
