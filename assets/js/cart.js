/**
 * cart.js - Authenticated Cart State Manager
 * Strictly synchronized with Spring Boot /api/cart (requires authenticated customer session)
 */

import { api } from './api.js';
import { auth } from './auth.js';
import { CONFIG } from './config.js';
import { toast } from './toast.js';

class CartManager {
    constructor() {
        this.items = [];
        // Clean up any legacy guest cart keys from previous versions
        try {
            localStorage.removeItem('hk_cart_guest');
            if (!auth.isAuthenticated()) {
                localStorage.removeItem('cartCount');
            }
        } catch (_) {}

        if (typeof window !== 'undefined') {
            window.addEventListener('hk:auth-changed', () => {
                if (auth.isAuthenticated() && !auth.isAdmin()) {
                    this.getCart();
                } else {
                    this.clearLocalState();
                }
            });
        }
    }

    clearLocalState() {
        this.items = [];
        try {
            localStorage.removeItem('hk_cart_guest');
            localStorage.removeItem('cartCount');
        } catch (_) {}
        this.emitUpdate();
    }

    syncBadgeCount() {
        const total = auth.isAuthenticated() ? this.getCount() : 0;
        try {
            if (total > 0) {
                localStorage.setItem('cartCount', String(total));
            } else {
                localStorage.removeItem('cartCount');
            }
        } catch (_) {}
        this.emitUpdate();
    }

    emitUpdate() {
        if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
            window.dispatchEvent(new CustomEvent('cart:updated', { detail: { count: this.getCount() } }));
        }
        this.updateHeaderBadge();
    }

    getCount() {
        if (!auth.isAuthenticated()) return 0;
        return this.items.reduce((sum, item) => sum + (item.quality || item.quantity || 1), 0);
    }

    async getCart() {
        if (!auth.isAuthenticated()) {
            this.clearLocalState();
            return [];
        }
        try {
            const serverCart = await api.get(CONFIG.ENDPOINTS.CART.GET);
            if (Array.isArray(serverCart)) {
                this.items = serverCart;
                this.syncBadgeCount();
                return this.items;
            }
        } catch (e) {
            console.warn('Could not sync cart from server:', e);
        }
        return this.items;
    }

    async addItem(product, quantity = 1) {
        if (!auth.requireAuth()) {
            return false;
        }
        const prodId = Number(product.id);
        try {
            await api.post(CONFIG.ENDPOINTS.CART.ADD, {
                productId: prodId,
                quality: quantity
            });
            await this.getCart();
            toast.success(`Đã thêm "${product.name}" vào giỏ hàng.`);
            return true;
        } catch (e) {
            toast.error(e.message || 'Không thể thêm vào giỏ hàng.');
            return false;
        }
    }

    buyNow(product, quantity = 1) {
        if (!auth.requireAuth()) {
            return false;
        }
        const buyItem = [{
            products: {
                id: Number(product.id),
                nameProduct: product.name,
                price: Number(product.price) || 0,
                image: product.image || product.imageUrl || ''
            },
            quality: Math.max(1, Number(quantity) || 1)
        }];
        sessionStorage.setItem('selectedCartItems', JSON.stringify(buyItem));
        window.location.href = CONFIG.ROUTES.CHECKOUT || 'checkout.html';
        return true;
    }

    async updateQuantity(productId, quality) {
        if (quality <= 0 || !auth.requireAuth()) {
            return;
        }
        try {
            await api.put(CONFIG.ENDPOINTS.CART.UPDATE(productId, quality));
            await this.getCart();
        } catch (e) {
            toast.error(e.message || 'Không thể cập nhật số lượng.');
        }
    }

    async removeItem(cartId) {
        if (!auth.requireAuth()) {
            return;
        }
        try {
            await api.delete(CONFIG.ENDPOINTS.CART.REMOVE(cartId));
            await this.getCart();
            toast.info('Đã xóa sản phẩm khỏi giỏ hàng.');
        } catch (e) {
            toast.error(e.message || 'Không thể xóa sản phẩm.');
        }
    }

    updateHeaderBadge() {
        if (typeof document === 'undefined') return;
        const isAuth = auth.isAuthenticated() && !auth.isAdmin();
        const count = isAuth
            ? (this.items.length ? this.getCount() : parseInt(localStorage.getItem('cartCount') || '0', 10))
            : 0;
        document.querySelectorAll('#cartBadgeCount, #cartCount, #dropdownCartBadge').forEach(badge => {
            badge.textContent = count;
            if (badge.id === 'cartBadgeCount') {
                badge.style.display = count > 0 ? 'inline-flex' : 'none';
            }
        });
    }
}

export const cart = new CartManager();
