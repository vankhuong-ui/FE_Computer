import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useCart } from '../features/cart/CartContext.jsx';
import { api } from '../lib/api.js';
import { CONFIG, STORE_INFO, buildProductPath } from '../lib/config.js';
import { ensureStompClientLibs } from '../lib/stomp-client.js';
import { toast } from '../lib/toast.js';
import { formatDateTime, formatPrice, parseServerDate, resolveMediaUrl } from '../lib/utils.js';

const PAGE_SIZE = 5;
const FALLBACK_IMG = 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=200&q=80';
const STATUS_TABS = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'UNPAID', label: 'Chờ thanh toán' },
    { key: 'COMPLETED', label: 'Đã thanh toán' },
    { key: 'CANCELLED', label: 'Đã hủy' }
];

const normStatus = (s) => {
    const u = (s || '').toUpperCase();
    return u === 'PAID' ? 'COMPLETED' : u;
};

const orderTime = (o) => {
    const d = parseServerDate(o.createdAt);
    return d ? d.getTime() : 0;
};

function StatusBadge({ status }) {
    const s = normStatus(status);
    if (s === 'COMPLETED') return <span className="badge badge-success">Đã thanh toán</span>;
    if (s === 'UNPAID') return <span className="badge badge-warning">Chờ thanh toán</span>;
    if (s === 'CANCELLED') return <span className="badge badge-danger">Đã hủy</span>;
    return <span className="badge badge-info">{status || 'Không xác định'}</span>;
}

export default function OrdersPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { isAuthenticated, openAuthModal } = useAuth();
    const { addItem } = useCart();

    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [reviewStatusMap, setReviewStatusMap] = useState(() => new Map());

    const [activeTab, setActiveTab] = useState('ALL');
    const [currentPage, setCurrentPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortMode, setSortMode] = useState('newest');
    const [busyOrderId, setBusyOrderId] = useState(null);

    // SePay VietQR Modal state
    const [sepayInfo, setSepayInfo] = useState(null);
    const [sepayOrderId, setSepayOrderId] = useState(null);
    const [checkingSepay, setCheckingSepay] = useState(false);

    // Real-time payment watchers
    const stompClientRef = useRef(null);
    const activeSubRef = useRef(null);
    const pollIntervalRef = useRef(null);
    const bgRefreshIntervalRef = useRef(null);
    const currentListeningIdRef = useRef(null);
    const autoPayHandledRef = useRef(false);
    const hasLoadedRef = useRef(false);

    useEffect(() => {
        document.title = 'Đơn hàng của tôi — HK COMPUTER';
    }, []);

    const stopListeningPayment = useCallback(() => {
        if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
        }
        if (activeSubRef.current) {
            try { activeSubRef.current.unsubscribe(); } catch (_) {}
            activeSubRef.current = null;
        }
        if (stompClientRef.current && stompClientRef.current.connected) {
            try { stompClientRef.current.disconnect(); } catch (_) {}
            stompClientRef.current = null;
        }
    }, []);

    const stopBackgroundWatch = useCallback(() => {
        if (bgRefreshIntervalRef.current) {
            clearInterval(bgRefreshIntervalRef.current);
            bgRefreshIntervalRef.current = null;
        }
    }, []);

    const checkOrderPaid = useCallback(async (orderId) => {
        try {
            const order = await api.get(CONFIG.ENDPOINTS.ORDERS.DETAIL(orderId), { _t: Date.now() });
            const st = (order?.status || '').toUpperCase();
            if (st === 'COMPLETED' || st === 'PAID') return true;
        } catch (_) {}

        try {
            const latest = await api.get(CONFIG.ENDPOINTS.PAYMENT.LATEST(orderId), { _t: Date.now() });
            if ((latest?.status || '').toUpperCase() === 'SUCCESS') return true;
        } catch (_) {}

        return false;
    }, []);

    const loadOrders = useCallback(async () => {
        if (!isAuthenticated) {
            setLoading(false);
            return [];
        }
        if (!hasLoadedRef.current) setLoading(true);
        setErrorMsg('');
        try {
            const data = await api.get(CONFIG.ENDPOINTS.ORDERS.MY_ORDERS);
            const list = Array.isArray(data) ? data : [];
            hasLoadedRef.current = true;
            setOrders(list);

            const nextReviewMap = new Map();
            const checks = [];
            list.forEach((order) => {
                if (normStatus(order.status) === 'COMPLETED' && Array.isArray(order.orderItems)) {
                    order.orderItems.forEach((item) => {
                        const productId = item.product?.id;
                        if (productId) {
                            const key = `${order.id}_${productId}`;
                            checks.push(
                                api.get(CONFIG.ENDPOINTS.REVIEW.CHECK, { orderId: order.id, productId })
                                    .then((res) => nextReviewMap.set(key, res === true))
                                    .catch(() => nextReviewMap.set(key, false))
                            );
                        }
                    });
                }
            });
            await Promise.all(checks);
            setReviewStatusMap(nextReviewMap);
            return list;
        } catch (err) {
            setErrorMsg(err.message || 'Kết nối máy chủ thất bại. Vui lòng thử lại.');
            return [];
        } finally {
            setLoading(false);
        }
    }, [isAuthenticated]);

    const onPaymentConfirmed = useCallback((orderId) => {
        if (!orderId) return;
        currentListeningIdRef.current = null;
        stopListeningPayment();
        stopBackgroundWatch();
        setSepayInfo(null);
        setSepayOrderId(null);
        toast.success(`Thanh toán đơn hàng #${orderId} thành công. Đã kích hoạt phiếu bảo hành điện tử.`);
        loadOrders();
    }, [stopListeningPayment, stopBackgroundWatch, loadOrders]);

    const startListeningPayment = useCallback(async (orderId) => {
        stopListeningPayment();
        currentListeningIdRef.current = orderId;

        const ready = await ensureStompClientLibs();
        if (ready && currentListeningIdRef.current === orderId) {
            try {
                const socket = new window.SockJS(`${CONFIG.API_BASE_URL}/ws`);
                const client = window.Stomp.over(socket);
                client.debug = () => {};
                stompClientRef.current = client;
                client.connect({}, () => {
                    if (currentListeningIdRef.current !== orderId) {
                        try { client.disconnect(); } catch (_) {}
                        return;
                    }
                    activeSubRef.current = client.subscribe(`/topic/payment/${orderId}`, async (msg) => {
                        try {
                            const signal = JSON.parse(msg.body);
                            if (signal && (signal.status || '').toUpperCase() === 'SUCCESS') {
                                if (await checkOrderPaid(orderId)) {
                                    onPaymentConfirmed(orderId);
                                }
                            }
                        } catch (_) {}
                    });
                });
            } catch (_) {}
        }

        if (currentListeningIdRef.current !== orderId) return;
        pollIntervalRef.current = setInterval(async () => {
            if (document.visibilityState === 'hidden') return;
            if (await checkOrderPaid(orderId)) {
                onPaymentConfirmed(orderId);
            }
        }, 2500);
    }, [stopListeningPayment, checkOrderPaid, onPaymentConfirmed]);

    const startBackgroundOrderWatch = useCallback((orderId) => {
        stopBackgroundWatch();
        let ticks = 0;
        bgRefreshIntervalRef.current = setInterval(async () => {
            ticks += 1;
            if (ticks > 24) {
                stopBackgroundWatch();
                return;
            }
            if (document.visibilityState === 'hidden') return;
            if (await checkOrderPaid(orderId)) {
                stopBackgroundWatch();
                onPaymentConfirmed(orderId);
            }
        }, 5000);
    }, [stopBackgroundWatch, checkOrderPaid, onPaymentConfirmed]);

    const openSePayModal = useCallback(async (orderId) => {
        try {
            const info = await api.get(CONFIG.ENDPOINTS.PAYMENT.SEPAY_CREATE(orderId));
            const cleanQrUrl = String(info.qrUrl || '').replace(/template=compact\b/i, 'template=qronly');
            setSepayInfo({ ...info, qrUrl: cleanQrUrl });
            setSepayOrderId(orderId);
            startListeningPayment(orderId);
        } catch (err) {
            toast.error(err.message || 'Không thể khởi tạo mã VietQR');
        }
    }, [startListeningPayment]);

    const closeSepayModal = useCallback(() => {
        const pendingOrderId = currentListeningIdRef.current;
        currentListeningIdRef.current = null;
        setSepayInfo(null);
        setSepayOrderId(null);
        stopListeningPayment();
        loadOrders();
        if (pendingOrderId) {
            startBackgroundOrderWatch(pendingOrderId);
        }
    }, [stopListeningPayment, loadOrders, startBackgroundOrderWatch]);

    const handlePayVnpay = useCallback(async (orderId) => {
        setBusyOrderId(orderId);
        try {
            const res = await api.get(CONFIG.ENDPOINTS.PAYMENT.VNPAY_CREATE(orderId));
            if (res?.paymentUrl) {
                window.location.href = res.paymentUrl;
            } else {
                throw new Error('Không nhận được link thanh toán VNPay.');
            }
        } catch (err) {
            toast.error(err.message || 'Lỗi tạo thanh toán VNPay');
            setBusyOrderId(null);
        }
    }, []);

    useEffect(() => {
        if (!isAuthenticated) return;
        loadOrders();
    }, [isAuthenticated, loadOrders]);

    useEffect(() => {
        const payMethod = searchParams.get('payMethod');
        if (!payMethod || autoPayHandledRef.current || !orders.length) return;
        const newestUnpaid = orders
            .filter((o) => normStatus(o.status) === 'UNPAID')
            .sort((a, b) => (orderTime(b) - orderTime(a)) || (b.id - a.id))[0];
        if (newestUnpaid) {
            autoPayHandledRef.current = true;
            setSearchParams({}, { replace: true });
            if (payMethod === 'SEPAY') {
                openSePayModal(newestUnpaid.id);
            } else if (payMethod === 'VNPAY') {
                handlePayVnpay(newestUnpaid.id);
            }
        }
    }, [orders, searchParams, setSearchParams, openSePayModal, handlePayVnpay]);

    useEffect(() => {
        if (!sepayInfo) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') closeSepayModal();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [sepayInfo, closeSepayModal]);

    useEffect(() => {
        const onVis = async () => {
            if (document.visibilityState !== 'visible') return;
            if (currentListeningIdRef.current) {
                if (await checkOrderPaid(currentListeningIdRef.current)) {
                    onPaymentConfirmed(currentListeningIdRef.current);
                }
            } else if (bgRefreshIntervalRef.current) {
                loadOrders();
            }
        };
        document.addEventListener('visibilitychange', onVis);
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            stopListeningPayment();
            stopBackgroundWatch();
        };
    }, [checkOrderPaid, onPaymentConfirmed, loadOrders, stopListeningPayment, stopBackgroundWatch]);

    const tabCounts = useMemo(() => {
        const counts = { ALL: orders.length, UNPAID: 0, COMPLETED: 0, CANCELLED: 0 };
        orders.forEach((o) => {
            const s = normStatus(o.status);
            if (counts[s] !== undefined) counts[s] += 1;
        });
        return counts;
    }, [orders]);

    const filteredOrders = useMemo(() => {
        const term = searchTerm.trim().toLowerCase().replace(/^#/, '');
        let list = orders.filter((o) => activeTab === 'ALL' || normStatus(o.status) === activeTab);
        if (term) {
            list = list.filter((o) =>
                String(o.id).includes(term) ||
                (o.orderItems || []).some((it) => (it.product?.nameProduct || '').toLowerCase().includes(term))
            );
        }
        const sorted = [...list];
        if (sortMode === 'oldest') {
            sorted.sort((a, b) => (orderTime(a) - orderTime(b)) || (a.id - b.id));
        } else if (sortMode === 'amount') {
            sorted.sort((a, b) => Number(b.totalAmount || 0) - Number(a.totalAmount || 0));
        } else {
            sorted.sort((a, b) => (orderTime(b) - orderTime(a)) || (b.id - a.id));
        }
        return sorted;
    }, [orders, activeTab, searchTerm, sortMode]);

    const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const startIdx = (safePage - 1) * PAGE_SIZE;
    const pagedOrders = filteredOrders.slice(startIdx, startIdx + PAGE_SIZE);

    const handleCancelOrder = async (orderId) => {
        if (!window.confirm(`Bạn có chắc chắn muốn hủy đơn hàng #${orderId}?`)) return;
        setBusyOrderId(orderId);
        try {
            await api.put(CONFIG.ENDPOINTS.ORDERS.CANCEL(orderId));
            toast.success(`Đã hủy đơn hàng #${orderId} và hoàn tồn kho.`);
            await loadOrders();
        } catch (err) {
            toast.error(err.message || 'Không thể hủy đơn hàng');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleReorder = async (order) => {
        setBusyOrderId(order.id);
        for (const it of (order.orderItems || [])) {
            if (!it.product?.id) continue;
            await addItem({
                id: it.product.id,
                name: it.product.nameProduct,
                price: it.product.price ?? it.price,
                image: it.product.image
            }, it.quantity || 1);
        }
        setBusyOrderId(null);
        navigate(CONFIG.ROUTES.CART);
    };

    const handleCheckSepayNow = async () => {
        if (!sepayOrderId) return;
        setCheckingSepay(true);
        const paid = await checkOrderPaid(sepayOrderId);
        if (paid) {
            onPaymentConfirmed(sepayOrderId);
        } else {
            toast.info('Chưa nhận được xác nhận từ ngân hàng, hệ thống vẫn đang tự động theo dõi.');
        }
        setCheckingSepay(false);
    };

    const pageNumbers = useMemo(() => {
        const arr = [];
        for (let i = 1; i <= totalPages; i++) {
            if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) {
                arr.push(i);
            } else if (arr[arr.length - 1] !== '…') {
                arr.push('…');
            }
        }
        return arr;
    }, [totalPages, safePage]);

    return (
        <>
            <div className="container">
                <div className="page-header">
                    <div>
                        <h1 style={{ fontSize: 'var(--text-2xl)' }}>Đơn hàng của tôi</h1>
                        <p style={{ fontSize: 'var(--text-xs)' }}>
                            Theo dõi tiến trình, thanh toán và kích hoạt bảo hành cho từng đơn.
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <Link to={CONFIG.ROUTES.WARRANTY} className="btn btn-secondary btn-sm">
                            Phiếu bảo hành của tôi
                        </Link>
                        <Link to={CONFIG.ROUTES.HOME} className="btn btn-primary btn-sm">
                            Mua thêm sản phẩm
                        </Link>
                    </div>
                </div>

                {!isAuthenticated ? (
                    <div className="empty-box" style={{ marginBottom: 64 }}>
                        <h3>Vui lòng đăng nhập để xem đơn hàng</h3>
                        <p>Đăng nhập để theo dõi lịch sử mua hàng, quét VietQR và tra cứu bảo hành.</p>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>
                            Đăng nhập ngay
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="status-tabs" role="tablist">
                            {STATUS_TABS.map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    role="tab"
                                    className={`status-tab ${activeTab === t.key ? 'active' : ''}`}
                                    aria-selected={activeTab === t.key}
                                    onClick={() => { setActiveTab(t.key); setCurrentPage(1); }}
                                >
                                    <span>{t.label}</span>
                                    <span className="tab-count">{tabCounts[t.key]}</span>
                                </button>
                            ))}
                        </div>

                        <div className="order-toolbar">
                            <input
                                type="search"
                                className="input"
                                aria-label="Tìm đơn hàng theo mã đơn hoặc tên sản phẩm"
                                placeholder="Tìm theo mã đơn hoặc tên sản phẩm"
                                value={searchTerm}
                                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                            />
                            <select
                                className="select"
                                aria-label="Sắp xếp đơn hàng"
                                value={sortMode}
                                onChange={(e) => { setSortMode(e.target.value); setCurrentPage(1); }}
                            >
                                <option value="newest">Mới nhất trước</option>
                                <option value="oldest">Cũ nhất trước</option>
                                <option value="amount">Giá trị cao nhất</option>
                            </select>
                        </div>

                        {loading ? (
                            <div className="order-list" style={{ marginBottom: 48 }}>
                                {[1, 2, 3].map((n) => (
                                    <div key={n} className="order-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                                        <div className="skeleton" style={{ height: 16, width: '40%' }} />
                                        <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr', gap: 14 }}>
                                            <div className="skeleton" style={{ height: 64, borderRadius: 'var(--radius-sm)' }} />
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                <div className="skeleton" style={{ height: 14, width: '70%' }} />
                                                <div className="skeleton" style={{ height: 12, width: '40%' }} />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : errorMsg ? (
                            <div className="empty-box" style={{ marginBottom: 64 }}>
                                <h3>Không tải được danh sách đơn hàng</h3>
                                <p>{errorMsg}</p>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={loadOrders}>
                                    Thử lại
                                </button>
                            </div>
                        ) : !pagedOrders.length ? (
                            <div className="empty-box" style={{ marginBottom: 64 }}>
                                <h3>
                                    {searchTerm.trim()
                                        ? 'Không tìm thấy đơn hàng phù hợp'
                                        : activeTab === 'ALL'
                                            ? 'Bạn chưa có đơn hàng nào'
                                            : 'Không có đơn hàng ở trạng thái này'}
                                </h3>
                                <p>
                                    {searchTerm.trim()
                                        ? 'Thử lại với mã đơn hoặc tên sản phẩm khác.'
                                        : activeTab === 'ALL'
                                            ? 'Khám phá laptop, PC và linh kiện chính hãng tại cửa hàng.'
                                            : 'Chọn tab khác để xem các đơn hàng còn lại.'}
                                </p>
                                <Link to={CONFIG.ROUTES.HOME} className="btn btn-primary btn-sm">
                                    Xem sản phẩm
                                </Link>
                            </div>
                        ) : (
                            <>
                                <div className="order-list">
                                    {pagedOrders.map((order) => {
                                        const status = normStatus(order.status);
                                        const isUnpaid = status === 'UNPAID';
                                        const isCompleted = status === 'COMPLETED';
                                        const items = order.orderItems || [];
                                        const totalQty = items.reduce((s, it) => s + (it.quantity || 1), 0);
                                        const createdDate = order.createdAt ? formatDateTime(order.createdAt) : 'N/A';
                                        const isNew = order.createdAt && (Date.now() - orderTime(order)) < 24 * 60 * 60 * 1000;
                                        const isStorePickup = (order.fulfillmentType || '').toUpperCase() === 'STORE_PICKUP';
                                        const isBusy = busyOrderId === order.id;

                                        return (
                                            <article key={order.id} className="order-card">
                                                <div className="order-card-header">
                                                    <div className="order-head-left">
                                                        <span className="order-id-badge">#{order.id}</span>
                                                        {isNew && <span className="order-new-tag">Mới</span>}
                                                        <span className="order-meta tabular-nums">{createdDate}</span>
                                                        <span className="order-meta">{totalQty} sản phẩm</span>
                                                        <span className={`badge ${isStorePickup ? 'badge-info' : ''}`}>
                                                            {isStorePickup ? `Nhận tại ${STORE_INFO.name}` : 'Giao tận nơi'}
                                                        </span>
                                                    </div>
                                                    <StatusBadge status={order.status} />
                                                </div>

                                                <div className="order-items-list">
                                                    {items.length ? items.map((item, idx) => {
                                                        const prod = item.product || {};
                                                        const prodId = prod.id;
                                                        const prodName = prod.nameProduct || 'Sản phẩm';
                                                        const img = resolveMediaUrl(prod.image) || FALLBACK_IMG;
                                                        const reviewed = reviewStatusMap.get(`${order.id}_${prodId}`) || false;
                                                        const serialCode = `BH-${order.id}-${prodId}`;

                                                        return (
                                                            <div key={`${order.id}_${prodId || idx}`} className="order-item-row">
                                                                <img className="item-thumb" src={img} alt={prodName} loading="lazy" />
                                                                <div style={{ minWidth: 0 }}>
                                                                    <Link to={buildProductPath(prod)} className="order-item-title">
                                                                        {prodName}
                                                                    </Link>
                                                                    <div className="order-item-sub">
                                                                        {item.quantity || 1} × {formatPrice(item.price || 0)}
                                                                    </div>
                                                                    {isCompleted && prodId && (
                                                                        <div>
                                                                            <span className="serial-chip">Mã BH: {serialCode}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                                <div className="item-actions">
                                                                    {isCompleted && prodId && (
                                                                        <>
                                                                            <Link
                                                                                to={`${CONFIG.ROUTES.WARRANTY}?orderId=${order.id}&productId=${prodId}&serial=${serialCode}`}
                                                                                className="btn btn-outline btn-sm"
                                                                            >
                                                                                Bảo hành
                                                                            </Link>
                                                                            {reviewed ? (
                                                                                <span className="badge badge-success">Đã đánh giá</span>
                                                                            ) : (
                                                                                <Link
                                                                                    to={`${CONFIG.ROUTES.REVIEW}?orderId=${order.id}&productId=${prodId}`}
                                                                                    className="btn btn-secondary btn-sm"
                                                                                >
                                                                                    Đánh giá
                                                                                </Link>
                                                                            )}
                                                                        </>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    }) : (
                                                        <div className="order-meta" style={{ padding: '12px 0' }}>
                                                            Không có chi tiết sản phẩm
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="order-card-footer">
                                                    <div>
                                                        <span className="order-meta">Tổng thanh toán</span>
                                                        <span className="order-total-amount tabular-nums">
                                                            {formatPrice(order.totalAmount)}
                                                        </span>
                                                    </div>
                                                    <div className="order-actions">
                                                        {isUnpaid ? (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-outline btn-sm text-danger"
                                                                    disabled={isBusy}
                                                                    onClick={() => handleCancelOrder(order.id)}
                                                                >
                                                                    Hủy đơn
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-secondary btn-sm"
                                                                    disabled={isBusy}
                                                                    onClick={() => handlePayVnpay(order.id)}
                                                                >
                                                                    {isBusy ? 'Đang tạo link...' : 'Thẻ ATM / VNPay'}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-primary btn-sm"
                                                                    disabled={isBusy}
                                                                    onClick={() => openSePayModal(order.id)}
                                                                >
                                                                    Quét mã VietQR
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Link to={CONFIG.ROUTES.WARRANTY} className="btn btn-outline btn-sm">
                                                                    Bảo hành
                                                                </Link>
                                                                {items.length > 0 && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-secondary btn-sm"
                                                                        disabled={isBusy}
                                                                        onClick={() => handleReorder(order)}
                                                                    >
                                                                        {isBusy ? 'Đang thêm...' : 'Mua lại'}
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>

                                <div className="pagination-bar">
                                    <span className="tabular-nums" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                        Hiển thị {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filteredOrders.length)} trên {filteredOrders.length} đơn hàng
                                    </span>
                                    {totalPages > 1 && (
                                        <div className="pagination-pages">
                                            <button
                                                type="button"
                                                className="page-btn"
                                                disabled={safePage === 1}
                                                aria-label="Trang trước"
                                                onClick={() => setCurrentPage(safePage - 1)}
                                            >
                                                ‹
                                            </button>
                                            {pageNumbers.map((p, idx) =>
                                                p === '…' ? (
                                                    <span key={`e-${idx}`} className="page-btn" style={{ border: 'none', background: 'none', cursor: 'default' }}>…</span>
                                                ) : (
                                                    <button
                                                        key={p}
                                                        type="button"
                                                        className={`page-btn ${p === safePage ? 'active' : ''}`}
                                                        onClick={() => setCurrentPage(p)}
                                                    >
                                                        {p}
                                                    </button>
                                                )
                                            )}
                                            <button
                                                type="button"
                                                className="page-btn"
                                                disabled={safePage === totalPages}
                                                aria-label="Trang sau"
                                                onClick={() => setCurrentPage(safePage + 1)}
                                            >
                                                ›
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>

            {/* SePay VietQR Modal */}
            <div
                className={`modal-backdrop ${sepayInfo ? 'active' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label="Thanh toán chuyển khoản VietQR"
                onClick={(e) => { if (e.target === e.currentTarget) closeSepayModal(); }}
            >
                {sepayInfo && (
                    <div className="sepay-modal">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Chuyển khoản ngân hàng qua mã VietQR</h3>
                            <button type="button" className="modal-close-btn" aria-label="Đóng" onClick={closeSepayModal}>
                                ×
                            </button>
                        </div>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                            Mở ứng dụng ngân hàng bất kỳ để quét mã VietQR. Hệ thống tự động xác nhận ngay khi nhận được chuyển khoản.
                        </p>

                        <div className="qr-frame">
                            <img src={sepayInfo.qrUrl} alt="Mã thanh toán VietQR" />
                        </div>

                        <table className="bank-info-table">
                            <tbody>
                                <tr>
                                    <td style={{ color: 'var(--text-secondary)' }}>Ngân hàng</td>
                                    <td>{sepayInfo.bankName || '-'}</td>
                                </tr>
                                <tr>
                                    <td style={{ color: 'var(--text-secondary)' }}>Số tài khoản</td>
                                    <td>
                                        <span>{sepayInfo.accountNumber || '-'}</span>
                                        {sepayInfo.accountNumber && (
                                            <button
                                                type="button"
                                                className="btn btn-outline btn-sm"
                                                aria-label="Sao chép số tài khoản ngân hàng"
                                                style={{ padding: '2px 7px', fontSize: 11, marginLeft: 6 }}
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(sepayInfo.accountNumber);
                                                    toast.info('Đã sao chép số tài khoản ngân hàng.');
                                                }}
                                            >
                                                Sao chép
                                            </button>
                                        )}
                                    </td>
                                </tr>
                                <tr>
                                    <td style={{ color: 'var(--text-secondary)' }}>Chủ tài khoản</td>
                                    <td>{sepayInfo.accountName || '-'}</td>
                                </tr>
                                <tr>
                                    <td style={{ color: 'var(--text-secondary)' }}>Số tiền cần chuyển</td>
                                    <td style={{ color: 'var(--pastel-green-text)' }}>{formatPrice(sepayInfo.amount)}</td>
                                </tr>
                                <tr>
                                    <td style={{ color: 'var(--text-secondary)' }}>Nội dung chuyển khoản</td>
                                    <td>
                                        <span className="badge badge-warning" style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                                            {sepayInfo.transferContent || '-'}
                                        </span>
                                        {sepayInfo.transferContent && (
                                            <button
                                                type="button"
                                                className="btn btn-outline btn-sm"
                                                aria-label="Sao chép nội dung chuyển khoản"
                                                style={{ padding: '2px 7px', fontSize: 11, marginLeft: 6 }}
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(sepayInfo.transferContent);
                                                    toast.info('Đã sao chép nội dung chuyển khoản.');
                                                }}
                                            >
                                                Sao chép
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <div className="status-listening" role="status" aria-live="polite">
                            <span className="pulse-dot" />
                            <span>Đang chờ xác nhận thanh toán tự động...</span>
                        </div>

                        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ flex: 1 }}
                                disabled={checkingSepay}
                                onClick={handleCheckSepayNow}
                            >
                                {checkingSepay ? 'Đang kiểm tra...' : 'Tôi đã chuyển khoản'}
                            </button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={closeSepayModal}>
                                Đóng
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
