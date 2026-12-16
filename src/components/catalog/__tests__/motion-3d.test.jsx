import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useTilt3D } from '../../../hooks/useTilt3D.js';
import { triggerFlyToCart } from '../../../lib/fly-to-cart.js';
import { AuthProvider } from '../../../features/auth/AuthContext.jsx';
import { CartProvider } from '../../../features/cart/CartContext.jsx';
import { ProductDetailPage } from '../../../pages/ProductDetailPage.jsx';
import { api } from '../../../lib/api.js';

vi.mock('../../../lib/api.js', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn()
    }
}));

function TiltDemo() {
    const { ref, tiltProps } = useTilt3D({ maxTilt: 6 });
    return (
        <div ref={ref} {...tiltProps} data-testid="tilt-box">
            3D Card
        </div>
    );
}

describe('2.5D motion, Fly-to-Cart & ProductDetail Lightbox', () => {
    const origMatchMedia = window.matchMedia;
    const origRaf = window.requestAnimationFrame;

    afterEach(() => {
        window.matchMedia = origMatchMedia;
        window.requestAnimationFrame = origRaf;
        vi.clearAllMocks();
    });

    it('updates CSS tilt custom properties on pointer move and resets on leave', () => {
        window.matchMedia = vi.fn((query) => ({
            matches: query.includes('hover: hover'),
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        }));
        window.requestAnimationFrame = (cb) => {
            cb(0);
            return 1;
        };

        render(<TiltDemo />);
        const box = screen.getByTestId('tilt-box');
        box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 });

        fireEvent.mouseMove(box, { clientX: 200, clientY: 0 });
        expect(box.style.getPropertyValue('--tilt-ry')).toBe('6.00deg');
        expect(box.style.getPropertyValue('--tilt-rx')).toBe('6.00deg');
        expect(box.style.getPropertyValue('--glare-opacity')).toBe('1');

        fireEvent.mouseLeave(box);
        expect(box.style.getPropertyValue('--tilt-ry')).toBe('0deg');
        expect(box.style.getPropertyValue('--tilt-rx')).toBe('0deg');
        expect(box.style.getPropertyValue('--glare-opacity')).toBe('0');
    });

    it('dispatches hk:cart-bump safely from triggerFlyToCart in jsdom', () => {
        const listener = vi.fn();
        window.addEventListener('hk:cart-bump', listener);

        const el = document.createElement('img');
        triggerFlyToCart(el, 'https://example.com/laptop.jpg');

        expect(listener).toHaveBeenCalledTimes(1);
        window.removeEventListener('hk:cart-bump', listener);
    });

    it('opens and closes the zoom lightbox on ProductDetailPage', async () => {
        api.get.mockImplementation((url) => {
            if (url.includes('/api/products/slug/')) {
                return Promise.resolve({
                    id: 7,
                    nameProduct: 'Laptop Dell XPS 13',
                    slug: 'laptop-dell-xps-13',
                    price: 29990000,
                    warrantyMonths: 24,
                    inStock: true,
                    specs: 'CPU: Core Ultra 7 | RAM: 16GB',
                    images: ['https://example.com/xps-1.jpg', 'https://example.com/xps-2.jpg']
                });
            }
            if (url.includes('/api/reviews/product/')) {
                return Promise.resolve({ content: [], totalElements: 0, totalPages: 0 });
            }
            return Promise.resolve({ content: [] });
        });

        render(
            <MemoryRouter initialEntries={['/san-pham/laptop-dell-xps-13']}>
                <AuthProvider>
                    <CartProvider>
                        <Routes>
                            <Route path="/san-pham/:slug" element={<ProductDetailPage />} />
                        </Routes>
                    </CartProvider>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Phóng to ảnh sản phẩm' })).toBeTruthy();
        });

        fireEvent.click(screen.getByRole('button', { name: 'Phóng to ảnh sản phẩm' }));
        expect(screen.getByRole('dialog', { name: /Phóng to ảnh Laptop Dell XPS 13/i })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Đóng xem ảnh' }));
        expect(screen.queryByRole('dialog', { name: /Phóng to ảnh Laptop Dell XPS 13/i })).toBeNull();
    });
});
