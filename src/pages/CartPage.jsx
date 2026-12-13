import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useCart } from '../features/cart/CartContext.jsx';
import { CONFIG, buildProductPath } from '../lib/config.js';
import { toast } from '../lib/toast.js';
import { formatPrice, resolveMediaUrl } from '../lib/utils.js';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=200&q=80';

export default function CartPage() {
    const navigate = useNavigate();
    const { isAuthenticated, openAuthModal } = useAuth();
    const { items, loading, refreshCart, updateQuantity, removeItem } = useCart();
    const [selectedIds, setSelectedIds] = useState([]);

    useEffect(() => {
        document.title = 'Giỏ hàng — HK COMPUTER';
    }, []);

    useEffect(() => {
        if (isAuthenticated) refreshCart();
    }, [isAuthenticated, refreshCart]);

    useEffect(() => {
        setSelectedIds((prev) => {
            const validKeys = items.map((item) => item.id ?? item.products?.id);
            if (!prev.length) return validKeys;
            const kept = prev.filter((id) => validKeys.includes(id));
            return kept.length ? kept : validKeys;
        });
    }, [items]);

    const itemKey = (item) => item.id ?? item.products?.id;

    const selectedItems = useMemo(
        () => items.filter((item) => selectedIds.includes(itemKey(item))),
        [items, selectedIds]
    );

    const totalAmount = useMemo(
        () => selectedItems.reduce((sum, item) => {
            const price = Number(item.products?.price ?? item.price ?? 0);
            const qty = Number(item.quality ?? item.quantity ?? 1);
            return sum + price * qty;
        }, 0),
        [selectedItems]
    );

    const totalQty = useMemo(
        () => selectedItems.reduce((sum, item) => sum + Number(item.quality ?? item.quantity ?? 1), 0),
        [selectedItems]
    );

    const allChecked = items.length > 0 && selectedIds.length === items.length;

    const toggleAll = () => {
        if (allChecked) setSelectedIds([]);
        else setSelectedIds(items.map(itemKey));
    };

    const toggleOne = (key) => {
        setSelectedIds((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const handleProceedCheckout = () => {
        if (!selectedItems.length) {
            toast.warning('Vui lòng chọn ít nhất một sản phẩm để thanh toán.');
            return;
        }
        sessionStorage.setItem('selectedCartItems', JSON.stringify(selectedItems));
        navigate(CONFIG.ROUTES.CHECKOUT);
    };

    return (
        <div className="container">
                <div className="page-header">
                    <div>
                        <h1 style={{ fontSize: 'var(--text-2xl)' }}>Giỏ hàng của bạn</h1>
                        <p style={{ fontSize: 'var(--text-xs)' }}>
                            Kiểm tra số lượng và chọn sản phẩm muốn tiến hành thanh toán.
                        </p>
                    </div>
                    <Link to={CONFIG.ROUTES.HOME} className="btn btn-secondary btn-sm">
                        Tiếp tục mua sắm
                    </Link>
                </div>

                {!isAuthenticated ? (
                    <div className="empty-box" style={{ marginBottom: 64 }}>
                        <h3>Vui lòng đăng nhập để xem giỏ hàng</h3>
                        <p>Đăng nhập tài khoản thành viên để đồng bộ giỏ hàng và đặt mua sản phẩm.</p>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>
                            Đăng nhập ngay
                        </button>
                    </div>
                ) : loading && !items.length ? (
                    <div className="card" style={{ padding: 48, textAlign: 'center', marginBottom: 64 }}>
                        <p>Đang tải giỏ hàng của bạn...</p>
                    </div>
                ) : !items.length ? (
                    <div className="empty-box" style={{ marginBottom: 64 }}>
                        <h3>Giỏ hàng đang trống</h3>
                        <p>Khám phá Laptop, PC Gaming và linh kiện chính hãng tại HK COMPUTER.</p>
                        <Link to={CONFIG.ROUTES.HOME} className="btn btn-primary btn-sm">
                            Khám phá sản phẩm
                        </Link>
                    </div>
                ) : (
                    <div className="cart-layout">
                        <div className="card">
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                paddingBottom: 12,
                                borderBottom: '1px solid var(--border)',
                                marginBottom: 8
                            }}>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                                    <input
                                        type="checkbox"
                                        checked={allChecked}
                                        onChange={toggleAll}
                                        style={{ accentColor: 'var(--brand-blue)' }}
                                    />
                                    <span>Chọn tất cả ({items.length} sản phẩm)</span>
                                </label>
                                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                    Đã chọn: <strong className="tabular-nums">{selectedItems.length}</strong>
                                </span>
                            </div>

                            <div>
                                {items.map((item) => {
                                    const key = itemKey(item);
                                    const prod = item.products || item;
                                    const prodId = prod.id;
                                    const name = prod.nameProduct || prod.name || 'Sản phẩm';
                                    const price = Number(prod.price || 0);
                                    const qty = Number(item.quality ?? item.quantity ?? 1);
                                    const img = resolveMediaUrl(prod.image || prod.images?.[0]) || FALLBACK_IMG;
                                    const checked = selectedIds.includes(key);

                                    return (
                                        <div key={key} className="cart-item-row">
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleOne(key)}
                                                aria-label={`Chọn ${name}`}
                                                style={{ accentColor: 'var(--brand-blue)' }}
                                            />
                                            <img className="cart-item-img" src={img} alt={name} loading="lazy" />
                                            <div style={{ flex: 1, minWidth: 180 }}>
                                                <Link
                                                    to={buildProductPath(prod)}
                                                    style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}
                                                >
                                                    {name}
                                                </Link>
                                                <div className="tabular-nums" style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--price-red)', marginTop: 4 }}>
                                                    {formatPrice(price)}
                                                </div>
                                            </div>
                                            <div className="qty-control">
                                                <button
                                                    type="button"
                                                    aria-label="Giảm số lượng"
                                                    disabled={qty <= 1}
                                                    onClick={() => updateQuantity(prodId, qty - 1)}
                                                >
                                                    −
                                                </button>
                                                <input type="text" readOnly value={qty} aria-label="Số lượng" />
                                                <button
                                                    type="button"
                                                    aria-label="Tăng số lượng"
                                                    onClick={() => updateQuantity(prodId, qty + 1)}
                                                >
                                                    +
                                                </button>
                                            </div>
                                            <div style={{ minWidth: 112, textAlign: 'right' }}>
                                                <div className="tabular-nums" style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                                                    {formatPrice(price * qty)}
                                                </div>
                                                <button
                                                    type="button"
                                                    className="btn btn-outline btn-sm text-danger"
                                                    style={{ marginTop: 6 }}
                                                    onClick={() => removeItem(item.id)}
                                                >
                                                    Xóa
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="card" style={{ height: 'fit-content', position: 'sticky', top: 88 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', marginBottom: 16 }}>Tóm tắt giỏ hàng</h3>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', marginBottom: 8 }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Sản phẩm đã chọn</span>
                                <span className="tabular-nums">{totalQty} sản phẩm</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', marginBottom: 8 }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Phí vận chuyển</span>
                                <span className="badge badge-success">Miễn phí nội thành</span>
                            </div>
                            <div className="summary-total">
                                <span>Tạm tính</span>
                                <span className="tabular-nums" style={{ color: 'var(--price-red)' }}>
                                    {formatPrice(totalAmount)}
                                </span>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-lg"
                                style={{ width: '100%', marginTop: 16 }}
                                disabled={!selectedItems.length}
                                onClick={handleProceedCheckout}
                            >
                                Tiến hành thanh toán ({selectedItems.length})
                            </button>
                        </div>
                    </div>
                )}
            </div>
    );
}
