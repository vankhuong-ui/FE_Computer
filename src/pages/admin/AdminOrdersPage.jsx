import React, { useCallback, useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { formatDateTime, formatPrice } from '../../lib/utils.js';

const PAGE_SIZE = 10;
const TABS = [
    { key: 'ALL', label: 'Tất cả đơn' },
    { key: 'UNPAID', label: 'Chờ thanh toán' },
    { key: 'COMPLETED', label: 'Đã thanh toán' },
    { key: 'CANCELLED', label: 'Đã hủy' }
];

function OrderBadge({ status }) {
    if (status === 'COMPLETED') return <span className="badge badge-success">Đã thanh toán</span>;
    if (status === 'UNPAID') return <span className="badge badge-warning">Chờ thanh toán</span>;
    if (status === 'CANCELLED') return <span className="badge badge-danger">Đã hủy</span>;
    return <span className="badge">{status || '-'}</span>;
}

export default function AdminOrdersPage() {
    const [orders, setOrders] = useState([]);
    const [activeTab, setActiveTab] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [totalElements, setTotalElements] = useState(0);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);

    // Status modal
    const [editOrder, setEditOrder] = useState(null);
    const [nextStatus, setNextStatus] = useState('UNPAID');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        document.title = 'Quản lý Đơn hàng — HK COMPUTER Admin';
    }, []);

    const loadOrders = useCallback(async (targetPage = 0) => {
        setLoading(true);
        try {
            const params = {
                page_no: targetPage,
                page_size: PAGE_SIZE,
                sortBy: 'createdAt',
                sortDir: 'desc'
            };
            if (activeTab !== 'ALL') params.status = activeTab;
            if (searchQuery.trim()) params.keyword = searchQuery.trim();
            const data = await api.get(CONFIG.ENDPOINTS.ORDERS.LIST, params);
            setOrders(Array.isArray(data?.content) ? data.content : []);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
            setTotalElements(Number(data?.totalElements) || 0);
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách đơn hàng.');
        } finally {
            setLoading(false);
        }
    }, [activeTab, searchQuery]);

    useEffect(() => {
        const t = setTimeout(() => loadOrders(0), 200);
        return () => clearTimeout(t);
    }, [loadOrders]);

    const handleExportExcel = async () => {
        setExporting(true);
        try {
            const params = activeTab !== 'ALL' ? { status: activeTab } : {};
            await api.download(CONFIG.ENDPOINTS.ORDERS.EXCEL_EXPORT, params, 'danh-sach-don-hang-hkcomputer.xlsx');
            toast.success('Đã xuất file Excel đơn hàng.');
        } catch (err) {
            toast.error(err.message || 'Không thể xuất Excel đơn hàng.');
        } finally {
            setExporting(false);
        }
    };

    const handleSaveStatus = async (e) => {
        e.preventDefault();
        if (!editOrder) return;
        setSaving(true);
        try {
            await api.put(CONFIG.ENDPOINTS.ORDERS.ADMIN_UPDATE_STATUS(editOrder.id, nextStatus));
            toast.success(`Đã cập nhật đơn hàng #${editOrder.id}.`);
            setEditOrder(null);
            loadOrders(page);
        } catch (err) {
            toast.error(err.message || 'Không thể cập nhật trạng thái đơn hàng.');
        } finally {
            setSaving(false);
        }
    };

    const start = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
    const end = Math.min((page + 1) * PAGE_SIZE, totalElements);

    return (
        <>
            <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Quản lý Đơn hàng</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Theo dõi, cập nhật trạng thái thanh toán và xuất báo cáo đơn hàng.</p>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" disabled={exporting} onClick={handleExportExcel}>
                    {exporting ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}
                </button>
            </div>

            <div className="status-tabs" role="tablist">
                {TABS.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        role="tab"
                        className={`status-tab ${activeTab === t.key ? 'active' : ''}`}
                        aria-selected={activeTab === t.key}
                        onClick={() => setActiveTab(t.key)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <div className="order-toolbar">
                <input
                    type="search"
                    className="input"
                    placeholder="Tìm theo mã đơn, tên người nhận, số điện thoại..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>Mã đơn</th>
                            <th>Thông tin nhận hàng &amp; Sản phẩm</th>
                            <th>Tổng tiền</th>
                            <th>Trạng thái</th>
                            <th>Thời gian</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 36 }}>Đang tải đơn hàng...</td></tr>
                        ) : !orders.length ? (
                            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 36, color: 'var(--text-secondary)' }}>Không có đơn hàng nào trong mục này.</td></tr>
                        ) : orders.map((o) => {
                            const items = o.orderItems || [];
                            const isPickup = (o.fulfillmentType || '').toUpperCase() === 'STORE_PICKUP';
                            const hasLoc = o.shippingLatitude != null && o.shippingLongitude != null
                                && Number.isFinite(Number(o.shippingLatitude)) && Number.isFinite(Number(o.shippingLongitude));
                            return (
                                <tr key={o.id}>
                                    <td className="tabular-nums" style={{ fontWeight: 700 }}>#{o.id}</td>
                                    <td style={{ whiteSpace: 'normal', minWidth: 260 }}>
                                        <span className={`badge ${isPickup ? 'badge-info' : ''}`} style={{ marginBottom: 4 }}>
                                            {isPickup ? 'Nhận tại cửa hàng (123 Thái Hà)' : 'Giao tận nơi'}
                                        </span>
                                        {(o.receiverName || o.receiverPhone) && (
                                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                                                KH: <b>{o.receiverName || ''}</b> {o.receiverPhone ? `(${o.receiverPhone})` : ''}
                                            </div>
                                        )}
                                        {!isPickup && o.shippingAddress && (
                                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                                                {o.shippingAddress}
                                                {hasLoc && (
                                                    <>
                                                        {' · '}
                                                        <a
                                                            href={`https://www.openstreetmap.org/?mlat=${Number(o.shippingLatitude)}&mlon=${Number(o.shippingLongitude)}#map=17/${Number(o.shippingLatitude)}/${Number(o.shippingLongitude)}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            style={{ color: 'var(--brand-blue)', fontWeight: 600 }}
                                                        >
                                                            Xem ghim bản đồ
                                                        </a>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                        <div className="admin-items-mini">
                                            {items.length ? items.map((it, i) => (
                                                <div key={i} className="admin-item-line">
                                                    {Number(it.quantity) || 1}× {it.product?.nameProduct || 'Sản phẩm'}
                                                </div>
                                            )) : (
                                                <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>Không có chi tiết</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="tabular-nums" style={{ fontWeight: 700, color: 'var(--brand-orange-dark)' }}>
                                        {formatPrice(o.totalAmount)}
                                    </td>
                                    <td><OrderBadge status={o.status} /></td>
                                    <td className="tabular-nums" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                        {formatDateTime(o.createdAt)}
                                    </td>
                                    <td>
                                        <div className="admin-action-icons">
                                            <button
                                                type="button"
                                                className="btn-icon"
                                                title="Cập nhật trạng thái đơn hàng"
                                                aria-label="Cập nhật trạng thái đơn hàng"
                                                onClick={() => { setEditOrder(o); setNextStatus(o.status || 'UNPAID'); }}
                                            >
                                                <Pencil size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
                <span className="tabular-nums" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    Hiển thị {start}–{end} / {totalElements} đơn phù hợp
                </span>
                <Pagination page={page} totalPages={totalPages} onChange={loadOrders} className="" />
            </div>

            <div className={`modal-backdrop ${editOrder ? 'active' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setEditOrder(null); }}>
                {editOrder && (
                    <div className="modal-box modal-box--sm">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Cập nhật đơn hàng #{editOrder.id}</h3>
                            <button type="button" className="modal-close-btn" onClick={() => setEditOrder(null)}>×</button>
                        </div>
                        <form onSubmit={handleSaveStatus}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="orderEditStatus">Trạng thái</label>
                                <select id="orderEditStatus" className="select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                                    <option value="UNPAID">Chờ thanh toán</option>
                                    <option value="COMPLETED">Đã thanh toán &amp; Kích hoạt bảo hành</option>
                                    <option value="CANCELLED">Đã hủy đơn</option>
                                </select>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setEditOrder(null)}>Đóng</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </>
    );
}
