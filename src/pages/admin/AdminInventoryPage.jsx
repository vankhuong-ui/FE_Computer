import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, PlusCircle } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { resolveMediaUrl } from '../../lib/utils.js';

const STOCK_STATES = [
    { key: '', label: 'Tất cả' },
    { key: 'LOW', label: 'Sắp hết (≤3)' },
    { key: 'OUT', label: 'Hết hàng (0)' },
    { key: 'IN_STOCK', label: 'Còn nhiều (>3)' }
];

export default function AdminInventoryPage() {
    const [items, setItems] = useState([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [keyword, setKeyword] = useState('');
    const [stockState, setStockState] = useState('');
    const [lowStockCount, setLowStockCount] = useState(0);

    // Products meta for creating inventory record
    const [products, setProducts] = useState([]);
    const [productsLoaded, setProductsLoaded] = useState(false);

    // Restock (+) modal
    const [restockTarget, setRestockTarget] = useState(null);
    const [restockQty, setRestockQty] = useState('10');

    // Adjust (=) modal
    const [adjustTarget, setAdjustTarget] = useState(null);
    const [adjustQty, setAdjustQty] = useState('0');

    // Create modal
    const [createOpen, setCreateOpen] = useState(false);
    const [createProductId, setCreateProductId] = useState('');
    const [createQty, setCreateQty] = useState('10');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = 'Quản lý Kho hàng — HK COMPUTER Admin';
    }, []);

    const loadMeta = useCallback(async () => {
        try {
            const [pRes, sum] = await Promise.all([
                api.get(CONFIG.ENDPOINTS.PRODUCTS.LIST, { page_no: 0, page_size: 200 }),
                api.get(CONFIG.ENDPOINTS.ADMIN_DASHBOARD.SUMMARY).catch(() => null)
            ]);
            const list = Array.isArray(pRes?.content) ? pRes.content : [];
            setProducts(list);
            setProductsLoaded(true);
            if (list.length) setCreateProductId(String(list[0].id));
            if (sum && typeof sum.lowStockCount === 'number') setLowStockCount(sum.lowStockCount);
        } catch (_) {
            setProductsLoaded(false);
        }
    }, []);

    const loadInventory = useCallback(async (targetPage = 0) => {
        setLoading(true);
        try {
            const params = { page_no: targetPage, page_size: 12, sortBy: 'id', sortDir: 'asc' };
            if (keyword.trim()) params.keyword = keyword.trim();
            if (stockState) params.stock_state = stockState;
            const data = await api.get(CONFIG.ENDPOINTS.INVENTORY.LIST, params);
            setItems(Array.isArray(data?.content) ? data.content : []);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách tồn kho.');
        } finally {
            setLoading(false);
        }
    }, [keyword, stockState]);

    useEffect(() => {
        loadMeta();
    }, [loadMeta]);

    useEffect(() => {
        const t = setTimeout(() => loadInventory(0), 200);
        return () => clearTimeout(t);
    }, [loadInventory]);

    const handleRestock = async (e) => {
        e.preventDefault();
        if (!restockTarget) return;
        const qty = Number(restockQty);
        if (!Number.isFinite(qty) || qty <= 0) {
            toast.warning('Số lượng nhập thêm phải lớn hơn 0.');
            return;
        }
        setSubmitting(true);
        try {
            await api.put(`${CONFIG.ENDPOINTS.INVENTORY.UPDATE_STOCK(restockTarget.id)}?luongnhap=${qty}`);
            toast.success(`Đã nhập thêm ${qty} máy cho "${restockTarget.name}".`);
            setRestockTarget(null);
            loadInventory(page);
            loadMeta();
        } catch (err) {
            toast.error(err.message || 'Không thể nhập thêm kho.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleAdjust = async (e) => {
        e.preventDefault();
        if (!adjustTarget) return;
        const qty = Number(adjustQty);
        if (!Number.isFinite(qty) || qty < 0) {
            toast.warning('Tồn kho kiểm kê phải ≥ 0.');
            return;
        }
        setSubmitting(true);
        try {
            await api.put(`${CONFIG.ENDPOINTS.INVENTORY.ADJUST_STOCK(adjustTarget.id)}?soluong=${qty}`);
            toast.success(`Đã điều chỉnh tồn kho "${adjustTarget.name}" thành ${qty}.`);
            setAdjustTarget(null);
            loadInventory(page);
            loadMeta();
        } catch (err) {
            toast.error(err.message || 'Không thể kiểm kê tồn kho.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        const qty = Number(createQty);
        if (!createProductId || !Number.isFinite(qty) || qty <= 0) {
            toast.warning('Vui lòng chọn sản phẩm và số lượng hợp lệ.');
            return;
        }
        setSubmitting(true);
        try {
            await api.post(CONFIG.ENDPOINTS.INVENTORY.CREATE, {
                productId: Number(createProductId),
                soluong: qty
            });
            toast.success('Đã khởi tạo bản ghi tồn kho mới.');
            setCreateOpen(false);
            loadInventory(0);
            loadMeta();
        } catch (err) {
            toast.error(err.message || 'Không thể khởi tạo tồn kho.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <div className="table-toolbar">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Quản lý Kho hàng Trung tâm</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Theo dõi tồn kho thực tế, nhập bổ sung hàng và kiểm kê định kỳ tại 123 Thái Hà.</p>
                </div>
                <button type="button" className="btn btn-primary btn-sm" disabled={!productsLoaded} onClick={() => setCreateOpen(true)}>
                    + Khởi tạo tồn kho
                </button>
            </div>

            {lowStockCount > 0 && (
                <div className="admin-alert-banner">
                    <span>Cảnh báo: Hiện có <strong>{lowStockCount} sản phẩm</strong> sắp hết hoặc hết hàng (≤ 3 máy).</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStockState('LOW')}>
                        Lọc ngay
                    </button>
                </div>
            )}

            <div className="inv-filter-bar">
                <input
                    type="search"
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Tìm tên sản phẩm trong kho..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                />
                <div className="state-tabs">
                    {STOCK_STATES.map((st) => (
                        <button
                            key={st.key}
                            type="button"
                            className={`state-tab ${stockState === st.key ? 'active' : ''}`}
                            onClick={() => setStockState(st.key)}
                        >
                            {st.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Sản phẩm</th>
                            <th>Danh mục / Hãng</th>
                            <th>Tồn kho</th>
                            <th>Đã bán</th>
                            <th>Trạng thái</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Đang tải dữ liệu kho...</td></tr>
                        ) : !items.length ? (
                            <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Không có bản ghi tồn kho phù hợp bộ lọc.</td></tr>
                        ) : items.map((inv) => {
                            const pName = inv.productName || inv.nameProduct || `Sản phẩm #${inv.productId || ''}`;
                            const imgSrc = resolveMediaUrl(inv.productImage || '');
                            const qty = Number(inv.soluong) || 0;
                            const selled = Number(inv.selled) || 0;
                            return (
                                <tr key={inv.id}>
                                    <td className="tabular-nums">#{inv.id}</td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            {imgSrc && <img src={imgSrc} alt="" style={{ width: 40, height: 40, objectFit: 'contain', border: '1px solid var(--border)', borderRadius: 6, background: '#fff', padding: 2 }} />}
                                            <span style={{ fontWeight: 600 }}>{pName}</span>
                                        </div>
                                    </td>
                                    <td style={{ fontSize: 12 }}>
                                        <div>{inv.categoryName || '-'}</div>
                                        <div style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{inv.brandName || ''}</div>
                                    </td>
                                    <td className="tabular-nums" style={{ fontWeight: 700, fontSize: 14, color: qty > 0 ? 'var(--brand-blue)' : 'var(--pastel-red-text)' }}>{qty}</td>
                                    <td className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>{selled}</td>
                                    <td>
                                        {qty <= 0 ? (
                                            <span className="badge badge-danger">Hết hàng</span>
                                        ) : qty <= 3 ? (
                                            <span className="badge badge-warning">Sắp hết (≤3)</span>
                                        ) : (
                                            <span className="badge badge-success">Còn hàng</span>
                                        )}
                                    </td>
                                    <td>
                                        <div className="admin-action-icons">
                                            <button
                                                type="button"
                                                className="btn-icon is-primary"
                                                title="Nhập thêm tồn kho"
                                                aria-label="Nhập thêm tồn kho"
                                                onClick={() => { setRestockTarget({ id: inv.id, name: pName, qty }); setRestockQty('10'); }}
                                            >
                                                <PlusCircle size={16} />
                                            </button>
                                            <button
                                                type="button"
                                                className="btn-icon"
                                                title="Kiểm kê / điều chỉnh tồn kho"
                                                aria-label="Kiểm kê tồn kho"
                                                onClick={() => { setAdjustTarget({ id: inv.id, name: pName, qty }); setAdjustQty(String(qty)); }}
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

            <Pagination page={page} totalPages={totalPages} onChange={loadInventory} />

            {/* Restock Modal */}
            <div className={`modal-backdrop ${restockTarget ? 'active' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setRestockTarget(null); }}>
                {restockTarget && (
                    <div className="modal-box modal-box--sm">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Nhập thêm hàng vào kho</h3>
                            <button type="button" className="modal-close-btn" onClick={() => setRestockTarget(null)}>×</button>
                        </div>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginBottom: 14 }}>
                            Sản phẩm: <strong>{restockTarget.name}</strong> (Hiện có: <b className="tabular-nums">{restockTarget.qty}</b>)
                        </p>
                        <form onSubmit={handleRestock}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="restockQtyInput">Số lượng nhập thêm (+)</label>
                                <input type="number" id="restockQtyInput" className="input tabular-nums" min={1} required value={restockQty} onChange={(e) => setRestockQty(e.target.value)} />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setRestockTarget(null)}>Hủy</button>
                                <button type="submit" className="btn btn-primary" disabled={submitting}>Xác nhận nhập kho</button>
                            </div>
                        </form>
                    </div>
                )}
            </div>

            {/* Adjust Modal */}
            <div className={`modal-backdrop ${adjustTarget ? 'active' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setAdjustTarget(null); }}>
                {adjustTarget && (
                    <div className="modal-box modal-box--sm">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Kiểm kê / Điều chỉnh tồn kho</h3>
                            <button type="button" className="modal-close-btn" onClick={() => setAdjustTarget(null)}>×</button>
                        </div>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginBottom: 14 }}>
                            Sản phẩm: <strong>{adjustTarget.name}</strong> (Hiện tại: <b className="tabular-nums">{adjustTarget.qty}</b>)
                        </p>
                        <form onSubmit={handleAdjust}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="adjustQtyInput">Số lượng tồn kho thực tế (=)</label>
                                <input type="number" id="adjustQtyInput" className="input tabular-nums" min={0} required value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setAdjustTarget(null)}>Hủy</button>
                                <button type="submit" className="btn btn-primary" disabled={submitting}>Lưu kiểm kê</button>
                            </div>
                        </form>
                    </div>
                )}
            </div>

            {/* Create Inventory Modal */}
            <div className={`modal-backdrop ${createOpen ? 'active' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setCreateOpen(false); }}>
                <div className="modal-box modal-box--sm">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Khởi tạo tồn kho sản phẩm</h3>
                        <button type="button" className="modal-close-btn" onClick={() => setCreateOpen(false)}>×</button>
                    </div>
                    <form onSubmit={handleCreate}>
                        <div className="form-group">
                            <label className="form-label" htmlFor="createProd">Chọn sản phẩm</label>
                            <select id="createProd" className="select" value={createProductId} onChange={(e) => setCreateProductId(e.target.value)}>
                                {products.map((p) => <option key={p.id} value={p.id}>#{p.id} — {p.nameProduct}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="createQtyInput">Số lượng ban đầu</label>
                            <input type="number" id="createQtyInput" className="input tabular-nums" min={1} required value={createQty} onChange={(e) => setCreateQty(e.target.value)} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Hủy</button>
                            <button type="submit" className="btn btn-primary" disabled={submitting}>Xác nhận nhập kho</button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
