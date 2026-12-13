import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddressMapPicker } from '../features/address/AddressMapPicker.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useCart } from '../features/cart/CartContext.jsx';
import { api } from '../lib/api.js';
import { CONFIG, STORE_INFO } from '../lib/config.js';
import { toast } from '../lib/toast.js';
import { formatPrice, isValidVietnamPhone, resolveMediaUrl } from '../lib/utils.js';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=200&q=80';

export default function CheckoutPage() {
    const navigate = useNavigate();
    const { user, isAuthenticated, openAuthModal } = useAuth();
    const { refreshCart } = useCart();

    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [selectedItems, setSelectedItems] = useState([]);
    const [addresses, setAddresses] = useState([]);
    const [productStocks, setProductStocks] = useState(() => new Map());

    const [fulfillmentType, setFulfillmentType] = useState('HOME_DELIVERY');
    const [selectedAddressId, setSelectedAddressId] = useState(null);
    const [receiverName, setReceiverName] = useState('');
    const [receiverPhone, setReceiverPhone] = useState('');
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('SEPAY');
    const [orderNote, setOrderNote] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Quick add address modal
    const [quickModalOpen, setQuickModalOpen] = useState(false);
    const [qaUsername, setQaUsername] = useState('');
    const [qaPhone, setQaPhone] = useState('');
    const [qaDefault, setQaDefault] = useState(true);
    const [savingQuickAddr, setSavingQuickAddr] = useState(false);
    const quickMapRef = useRef(null);

    useEffect(() => {
        document.title = 'Thanh toán — HK COMPUTER';
    }, []);

    const loadCheckout = useCallback(async () => {
        if (!isAuthenticated) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setErrorMsg('');
        try {
            const rawSelected = sessionStorage.getItem('selectedCartItems');
            if (!rawSelected) {
                setSelectedItems([]);
                setLoading(false);
                return;
            }
            const parsed = JSON.parse(rawSelected) || [];
            setSelectedItems(parsed);

            const [addrRes, ...invResults] = await Promise.all([
                api.get(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_MY).catch(() => []),
                ...parsed.map((item) => {
                    const pId = item.products?.id || item.id;
                    return api.get(CONFIG.ENDPOINTS.INVENTORY.USER_DETAIL(pId)).catch(() => null);
                })
            ]);

            const list = Array.isArray(addrRes) ? addrRes : [];
            setAddresses(list);

            const stocks = new Map();
            parsed.forEach((item, idx) => {
                const pId = Number(item.products?.id || item.id);
                const inv = invResults[idx];
                if (inv) {
                    const inStock = typeof inv.inStock === 'boolean'
                        ? inv.inStock
                        : Number(inv.soluong ?? inv.totalStock ?? 0) > 0;
                    stocks.set(pId, inStock);
                }
            });
            setProductStocks(stocks);

            if (list.length > 0) {
                const def = list.find((a) => a.defaultaddress === true || a.defaultaddress === 'true');
                const picked = def || list[0];
                setSelectedAddressId(picked.id);
                setReceiverName(picked.username || user?.accountname || '');
                setReceiverPhone(picked.phone || '');
            } else {
                setReceiverName(user?.accountname || '');
            }
        } catch (err) {
            setErrorMsg(err.message || 'Không thể tải thông tin thanh toán.');
        } finally {
            setLoading(false);
        }
    }, [isAuthenticated, user?.accountname]);

    useEffect(() => {
        loadCheckout();
    }, [loadCheckout]);

    const showroomCheck = useMemo(() => {
        for (const item of selectedItems) {
            const pId = Number(item.products?.id || item.id);
            if (productStocks.get(pId) === false) {
                return { ok: false, productName: item.products?.nameProduct || item.name || 'Sản phẩm' };
            }
        }
        return { ok: true };
    }, [selectedItems, productStocks]);

    const totalAmount = useMemo(
        () => selectedItems.reduce((sum, item) => {
            const price = Number(item.products?.price ?? item.price ?? 0);
            const qty = Number(item.quality ?? item.quantity ?? 1);
            return sum + price * qty;
        }, 0),
        [selectedItems]
    );

    const handleSelectAddress = (addr) => {
        setSelectedAddressId(addr.id);
        setReceiverName(addr.username || user?.accountname || '');
        setReceiverPhone(addr.phone || '');
    };

    const openQuickAddressModal = () => {
        setQaUsername(user?.accountname || '');
        setQaPhone('');
        setQaDefault(true);
        quickMapRef.current?.reset();
        setQuickModalOpen(true);
    };

    const handleSaveQuickAddress = async (e) => {
        e.preventDefault();
        if (savingQuickAddr) return;
        const username = qaUsername.trim();
        const phone = qaPhone.trim();
        if (!username) {
            toast.warning('Vui lòng nhập họ và tên người nhận.');
            return;
        }
        if (!isValidVietnamPhone(phone)) {
            toast.warning('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
            return;
        }
        const addrCheck = quickMapRef.current?.validate();
        if (!addrCheck?.valid) {
            toast.warning(addrCheck?.message || 'Vui lòng chọn đầy đủ địa chỉ giao hàng.');
            return;
        }

        setSavingQuickAddr(true);
        try {
            await api.post(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_CREATE, {
                username,
                phone,
                address: addrCheck.fullAddress,
                latitude: addrCheck.latitude,
                longitude: addrCheck.longitude,
                defaultaddress: qaDefault
            });
            const refreshed = await api.get(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_MY).catch(() => []);
            const nextList = Array.isArray(refreshed) ? refreshed : [];
            setAddresses(nextList);
            if (nextList.length > 0) {
                const matched = nextList.find((a) => a.address === addrCheck.fullAddress && a.phone === phone)
                    || nextList[nextList.length - 1];
                setSelectedAddressId(matched.id);
                setReceiverName(matched.username || username);
                setReceiverPhone(matched.phone || phone);
            }
            setQuickModalOpen(false);
            toast.success('Đã thêm và chọn địa chỉ giao hàng!');
        } catch (err) {
            toast.error(err.message || 'Không thể lưu địa chỉ.');
        } finally {
            setSavingQuickAddr(false);
        }
    };

    useEffect(() => {
        if (!quickModalOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setQuickModalOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [quickModalOpen]);

    const handlePlaceOrder = async () => {
        const isPickup = fulfillmentType === 'STORE_PICKUP';

        if (!isPickup && !selectedAddressId) {
            toast.warning('Vui lòng chọn địa chỉ giao hàng (hoặc chuyển sang tab Nhận tại cửa hàng).');
            return;
        }
        if (isPickup) {
            if (!receiverName.trim() || !receiverPhone.trim()) {
                toast.warning('Vui lòng nhập Họ tên và Số điện thoại người đến nhận hàng.');
                return;
            }
            if (!isValidVietnamPhone(receiverPhone)) {
                toast.warning('Số điện thoại người nhận phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
                return;
            }
            if (!showroomCheck.ok) {
                toast.error(`Showroom hiện không đủ số lượng cho sản phẩm "${showroomCheck.productName}".`);
                return;
            }
        }

        setSubmitting(true);
        try {
            const orderItems = selectedItems.map((item) => ({
                productId: item.products?.id || item.id,
                quantity: item.quality || item.quantity || 1
            }));

            await api.post(CONFIG.ENDPOINTS.ORDERS.CREATE, {
                AddressesId: selectedAddressId,
                fulfillmentType: isPickup ? 'STORE_PICKUP' : 'HOME_DELIVERY',
                receiverName: receiverName.trim() || null,
                receiverPhone: receiverPhone.trim() || null,
                orderItems
            });

            for (const item of selectedItems) {
                if (item.id && !Number.isNaN(Number(item.id))) {
                    try {
                        await api.delete(CONFIG.ENDPOINTS.CART.REMOVE(item.id));
                    } catch (_) {}
                }
            }

            sessionStorage.removeItem('selectedCartItems');
            await refreshCart();
            toast.success('Đặt hàng thành công! Đang chuyển tới trang đơn hàng & thanh toán...');
            navigate(`${CONFIG.ROUTES.ORDERS}?payMethod=${selectedPaymentMethod}`, { replace: true });
        } catch (err) {
            toast.error(err.message || 'Không thể tạo đơn hàng.');
            setSubmitting(false);
        }
    };

    return (
        <>
            <div className="container">
                <div className="page-header">
                    <div>
                        <h1 style={{ fontSize: 'var(--text-2xl)' }}>Xác nhận đặt hàng &amp; Thanh toán</h1>
                        <p style={{ fontSize: 'var(--text-xs)' }}>
                            Chọn giao hàng tận nơi hoặc nhận trực tiếp tại showroom {STORE_INFO.name}, {STORE_INFO.address}.
                        </p>
                    </div>
                    <Link to={CONFIG.ROUTES.CART} className="btn btn-secondary btn-sm">
                        Quay lại giỏ hàng
                    </Link>
                </div>

                {!isAuthenticated ? (
                    <div className="empty-box" style={{ marginBottom: 64 }}>
                        <h3>Vui lòng đăng nhập để thanh toán</h3>
                        <p>Đăng nhập tài khoản để chọn địa chỉ và xác nhận đơn hàng.</p>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>
                            Đăng nhập ngay
                        </button>
                    </div>
                ) : loading ? (
                    <div className="card" style={{ textAlign: 'center', padding: 48, marginBottom: 64 }}>
                        <p>Đang chuẩn bị thông tin đơn hàng &amp; kiểm tra tồn kho tại showroom...</p>
                    </div>
                ) : errorMsg ? (
                    <div className="card" style={{ textAlign: 'center', padding: 48, marginBottom: 64 }}>
                        <p className="text-danger">{errorMsg}</p>
                    </div>
                ) : !selectedItems.length ? (
                    <div className="card" style={{ textAlign: 'center', padding: '64px 24px', marginBottom: 64 }}>
                        <h3 style={{ fontSize: 'var(--text-lg)', marginBottom: 8 }}>Chưa có sản phẩm nào được chọn</h3>
                        <p style={{ fontSize: 'var(--text-xs)', marginBottom: 20 }}>
                            Vui lòng chọn sản phẩm từ giỏ hàng để tiến hành thanh toán.
                        </p>
                        <Link to={CONFIG.ROUTES.CART} className="btn btn-primary btn-sm">
                            Quay lại giỏ hàng
                        </Link>
                    </div>
                ) : (
                    <div className="checkout-grid">
                        <div className="card">
                            <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                                <legend style={{ fontSize: 'var(--text-lg)', fontWeight: 700, marginBottom: 12 }}>1. Hình thức nhận hàng</legend>
                                <div className="fulfillment-tabs">
                                    <label className={`fulfillment-tab ${fulfillmentType === 'HOME_DELIVERY' ? 'active' : ''}`}>
                                        <input
                                            type="radio"
                                            name="fulfillmentMode"
                                            value="HOME_DELIVERY"
                                            checked={fulfillmentType === 'HOME_DELIVERY'}
                                            onChange={() => setFulfillmentType('HOME_DELIVERY')}
                                            style={{ accentColor: 'var(--brand-blue)' }}
                                        />
                                        <div>
                                            <div className="fulfillment-tab-title">Giao hàng tận nơi</div>
                                            <div className="fulfillment-tab-sub">Giao hàng từ kho showroom chính</div>
                                        </div>
                                    </label>
                                    <label className={`fulfillment-tab ${fulfillmentType === 'STORE_PICKUP' ? 'active' : ''}`}>
                                        <input
                                            type="radio"
                                            name="fulfillmentMode"
                                            value="STORE_PICKUP"
                                            checked={fulfillmentType === 'STORE_PICKUP'}
                                            onChange={() => setFulfillmentType('STORE_PICKUP')}
                                            style={{ accentColor: 'var(--brand-blue)' }}
                                        />
                                        <div>
                                            <div className="fulfillment-tab-title">Nhận tại cửa hàng</div>
                                            <div className="fulfillment-tab-sub">Nhận hàng tại showroom Thái Hà</div>
                                        </div>
                                    </label>
                                </div>
                            </fieldset>

                            {fulfillmentType === 'STORE_PICKUP' ? (
                                <div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 14 }}>
                                        <div className="form-group" style={{ margin: 0 }}>
                                            <label className="form-label" htmlFor="pickupReceiverName">Họ và tên người đến nhận</label>
                                            <input
                                                type="text"
                                                id="pickupReceiverName"
                                                className="input"
                                                autoComplete="name"
                                                value={receiverName}
                                                onChange={(e) => setReceiverName(e.target.value)}
                                                required
                                            />
                                        </div>
                                        <div className="form-group" style={{ margin: 0 }}>
                                            <label className="form-label" htmlFor="pickupReceiverPhone">Số điện thoại liên hệ</label>
                                            <input
                                                type="tel"
                                                id="pickupReceiverPhone"
                                                className="input tabular-nums"
                                                autoComplete="tel"
                                                maxLength={10}
                                                value={receiverPhone}
                                                onChange={(e) => setReceiverPhone(e.target.value)}
                                                required
                                            />
                                        </div>
                                    </div>

                                    <div className="card" style={{ padding: 14, background: 'var(--surface-subtle)' }}>
                                        <strong>{STORE_INFO.name}</strong>
                                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 4 }}>
                                            {STORE_INFO.address}
                                        </div>
                                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 3 }}>
                                            {STORE_INFO.hours} · {STORE_INFO.hotline}
                                        </div>
                                        <div className={`badge ${showroomCheck.ok ? 'badge-success' : 'badge-danger'}`} style={{ marginTop: 10 }}>
                                            {showroomCheck.ok
                                                ? 'Có thể nhận đủ sản phẩm tại showroom'
                                                : `Tạm thiếu: ${showroomCheck.productName}`}
                                        </div>
                                    </div>
                                </div>
                            ) : addresses.length === 0 ? (
                                <div className="card" style={{ background: 'var(--surface-subtle)', textAlign: 'center', padding: 20 }}>
                                    <p style={{ fontSize: 'var(--text-xs)', marginBottom: 12 }}>
                                        Bạn chưa thiết lập địa chỉ giao tận nơi (hoặc có thể chọn tab <b>Nhận tại cửa hàng</b> bên cạnh).
                                    </p>
                                    <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                                        <button type="button" className="btn btn-primary btn-sm" onClick={openQuickAddressModal}>
                                            + Thêm địa chỉ ngay tại đây
                                        </button>
                                        <Link to={CONFIG.ROUTES.PROFILE} className="btn btn-outline btn-sm">
                                            Mở sổ địa chỉ
                                        </Link>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="address-list">
                                        {addresses.map((addr) => {
                                            const isSel = addr.id === selectedAddressId;
                                            const isDef = addr.defaultaddress === true || addr.defaultaddress === 'true';
                                            const hasLocation = addr.latitude != null && addr.longitude != null
                                                && Number.isFinite(Number(addr.latitude)) && Number.isFinite(Number(addr.longitude));
                                            return (
                                                <label
                                                    key={addr.id}
                                                    className={`address-option ${isSel ? 'selected' : ''}`}
                                                    onClick={() => handleSelectAddress(addr)}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="shippingAddr"
                                                        checked={isSel}
                                                        onChange={() => handleSelectAddress(addr)}
                                                        style={{ marginTop: 4, accentColor: 'var(--brand-blue)' }}
                                                    />
                                                    <div style={{ flex: 1 }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                                                            <span>{addr.username}</span>
                                                            <span className="tabular-nums" style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                                                                ({addr.phone})
                                                            </span>
                                                            {isDef && <span className="badge badge-info">Mặc định</span>}
                                                            {hasLocation && <span className="badge badge-success">Đã ghim vị trí</span>}
                                                        </div>
                                                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 4 }}>
                                                            {addr.address}
                                                        </div>
                                                    </div>
                                                </label>
                                            );
                                        })}
                                    </div>
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={openQuickAddressModal}>
                                            + Thêm địa chỉ mới
                                        </button>
                                        <Link to={CONFIG.ROUTES.PROFILE} className="btn btn-outline btn-sm">
                                            Quản lý sổ địa chỉ
                                        </Link>
                                    </div>
                                </>
                            )}

                            <h3 style={{ fontSize: 'var(--text-lg)', margin: '28px 0 12px' }}>2. Phương thức thanh toán</h3>
                            <div className="payment-methods">
                                {[
                                    {
                                        key: 'SEPAY',
                                        title: 'Chuyển khoản ngân hàng (Quét mã VietQR)',
                                        desc: 'Quét mã QR bằng ứng dụng ngân hàng, tự động xác nhận đơn hàng.'
                                    },
                                    {
                                        key: 'VNPAY',
                                        title: 'Thẻ ATM / Ngân hàng nội địa (VNPay)',
                                        desc: 'Thanh toán trực tuyến qua cổng thẻ ATM nội địa hoặc ứng dụng VNPay.'
                                    },
                                    {
                                        key: 'LATER',
                                        title: 'Đặt giữ hàng (Thanh toán sau)',
                                        desc: 'Giữ sản phẩm tại kho showroom và thanh toán trong mục Đơn hàng của tôi.'
                                    }
                                ].map((pm) => (
                                    <button
                                        key={pm.key}
                                        type="button"
                                        aria-pressed={selectedPaymentMethod === pm.key}
                                        className={`payment-method-card ${selectedPaymentMethod === pm.key ? 'selected' : ''}`}
                                        onClick={() => setSelectedPaymentMethod(pm.key)}
                                    >
                                        <div className="payment-method-title">{pm.title}</div>
                                        <div className="payment-method-desc">{pm.desc}</div>
                                    </button>
                                ))}
                            </div>

                            <div className="form-group" style={{ marginTop: 24 }}>
                                <label className="form-label" htmlFor="orderNote">Ghi chú giao hàng &amp; lắp ráp (Tùy chọn)</label>
                                <textarea
                                    id="orderNote"
                                    className="textarea"
                                    rows={2}
                                    value={orderNote}
                                    onChange={(e) => setOrderNote(e.target.value)}
                                />
                            </div>

                            <button
                                type="button"
                                className="btn btn-primary btn-lg"
                                style={{ width: '100%', marginTop: 12 }}
                                disabled={submitting}
                                onClick={handlePlaceOrder}
                            >
                                {submitting
                                    ? 'Đang khởi tạo đơn hàng & giữ kho...'
                                    : `Xác nhận đặt hàng (${formatPrice(totalAmount)})`}
                            </button>
                        </div>

                        <div className="card" style={{ height: 'fit-content' }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', marginBottom: 16 }}>
                                Tóm tắt sản phẩm ({selectedItems.length})
                            </h3>
                            <div>
                                {selectedItems.map((item, idx) => {
                                    const prod = item.products || item;
                                    const name = prod.nameProduct || prod.name || 'Sản phẩm';
                                    const price = Number(prod.price || 0);
                                    const qty = Number(item.quality ?? item.quantity ?? 1);
                                    const img = resolveMediaUrl(prod.image || prod.images?.[0]) || FALLBACK_IMG;
                                    return (
                                        <div key={`${prod.id || idx}`} className="summary-item">
                                            <img src={img} alt={name} />
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}>{name}</div>
                                                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                                    Số lượng: {qty}
                                                </div>
                                            </div>
                                            <div className="tabular-nums" style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                                                {formatPrice(price * qty)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="summary-total">
                                <span>Tổng thanh toán</span>
                                <span className="tabular-nums" style={{ color: 'var(--price-red)' }}>
                                    {formatPrice(totalAmount)}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Quick Add Address Modal */}
            <div
                className={`modal-backdrop ${quickModalOpen ? 'active' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label="Thêm địa chỉ giao hàng"
                onClick={(e) => { if (e.target === e.currentTarget) setQuickModalOpen(false); }}
            >
                <div className="modal-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
                        <div>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Thêm địa chỉ giao hàng</h3>
                            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                                Dùng GPS 1 chạm hoặc chọn Tỉnh/Quận/Phường — lưu xong tự chọn ngay
                            </p>
                        </div>
                        <button
                            type="button"
                            className="modal-close-btn"
                            aria-label="Đóng"
                            onClick={() => setQuickModalOpen(false)}
                        >
                            ×
                        </button>
                    </div>
                    <form onSubmit={handleSaveQuickAddress} noValidate>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="qaUsername">Họ và tên người nhận</label>
                                <input
                                    type="text"
                                    id="qaUsername"
                                    className="input"
                                    autoComplete="name"
                                    value={qaUsername}
                                    onChange={(e) => setQaUsername(e.target.value)}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="qaPhone">Số điện thoại (10 chữ số)</label>
                                <input
                                    type="tel"
                                    id="qaPhone"
                                    className="input tabular-nums"
                                    autoComplete="tel"
                                    maxLength={10}
                                    value={qaPhone}
                                    onChange={(e) => setQaPhone(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <AddressMapPicker ref={quickMapRef} />

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 16px' }}>
                            <input
                                type="checkbox"
                                id="qaDefault"
                                checked={qaDefault}
                                onChange={(e) => setQaDefault(e.target.checked)}
                            />
                            <label htmlFor="qaDefault" style={{ fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                                Đặt làm địa chỉ mặc định
                            </label>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setQuickModalOpen(false)}>
                                Hủy
                            </button>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={savingQuickAddr}>
                                {savingQuickAddr ? 'Đang lưu địa chỉ...' : 'Lưu & Chọn địa chỉ này'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
