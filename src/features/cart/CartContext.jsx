import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../../lib/api.js';
import { CONFIG, spaNavigate } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { useAuth } from '../auth/AuthContext.jsx';

const CartContext = createContext(null);

export function CartProvider({ children }) {
    const { isAuthenticated, isAdmin, requireAuth } = useAuth();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);

    const syncLocalCount = useCallback((list) => {
        const total = list.reduce((sum, item) => sum + (item.quality || item.quantity || 1), 0);
        try {
            if (total > 0) localStorage.setItem('cartCount', String(total));
            else localStorage.removeItem('cartCount');
        } catch (_) {}
    }, []);

    const refreshCart = useCallback(async () => {
        if (!isAuthenticated || isAdmin) {
            setItems([]);
            syncLocalCount([]);
            return [];
        }
        setLoading(true);
        try {
            const serverCart = await api.get(CONFIG.ENDPOINTS.CART.GET);
            const list = Array.isArray(serverCart) ? serverCart : [];
            setItems(list);
            syncLocalCount(list);
            return list;
        } catch (_) {
            return [];
        } finally {
            setLoading(false);
        }
    }, [isAuthenticated, isAdmin, syncLocalCount]);

    useEffect(() => {
        refreshCart();
    }, [refreshCart]);

    const addItem = useCallback(async (product, quantity = 1) => {
        if (!requireAuth()) return false;
        try {
            await api.post(CONFIG.ENDPOINTS.CART.ADD, {
                productId: Number(product.id),
                quality: quantity
            });
            await refreshCart();
            toast.success(`Đã thêm "${product.name || product.nameProduct}" vào giỏ hàng.`);
            return true;
        } catch (e) {
            toast.error(e.message || 'Không thể thêm vào giỏ hàng.');
            return false;
        }
    }, [requireAuth, refreshCart]);

    const buyNow = useCallback((product, quantity = 1) => {
        if (!requireAuth()) return false;
        const buyItem = [{
            products: {
                id: Number(product.id),
                nameProduct: product.name || product.nameProduct,
                price: Number(product.price) || 0,
                image: product.image || product.imageUrl || ''
            },
            quality: Math.max(1, Number(quantity) || 1)
        }];
        sessionStorage.setItem('selectedCartItems', JSON.stringify(buyItem));
        spaNavigate(CONFIG.ROUTES.CHECKOUT);
        return true;
    }, [requireAuth]);

    const updateQuantity = useCallback(async (productId, quality) => {
        if (quality <= 0 || !requireAuth()) return;
        try {
            await api.put(CONFIG.ENDPOINTS.CART.UPDATE(productId, quality));
            await refreshCart();
        } catch (e) {
            toast.error(e.message || 'Không thể cập nhật số lượng.');
        }
    }, [requireAuth, refreshCart]);

    const removeItem = useCallback(async (cartId) => {
        if (!requireAuth()) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.CART.REMOVE(cartId));
            await refreshCart();
            toast.info('Đã xóa sản phẩm khỏi giỏ hàng.');
        } catch (e) {
            toast.error(e.message || 'Không thể xóa sản phẩm.');
        }
    }, [requireAuth, refreshCart]);

    const count = useMemo(() => (
        isAuthenticated && !isAdmin
            ? items.reduce((sum, item) => sum + (item.quality || item.quantity || 1), 0)
            : 0
    ), [items, isAuthenticated, isAdmin]);

    const value = useMemo(() => ({
        items,
        count,
        loading,
        refreshCart,
        addItem,
        buyNow,
        updateQuantity,
        removeItem
    }), [items, count, loading, refreshCart, addItem, buyNow, updateQuantity, removeItem]);

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error('useCart must be used inside CartProvider');
    return ctx;
}
