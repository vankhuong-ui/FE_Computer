import React, { useCallback, useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { formatDate } from '../../lib/utils.js';

const STATUS_PILLS = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'PENDING', label: 'Chờ tiếp nhận' },
    { key: 'RECEIVED', label: 'Đã nhận máy' },
    { key: 'REPAIRING', label: 'Đang bảo hành' },
    { key: 'COMPLETED', label: 'Hoàn tất' },
    { key: 'REJECTED', label: 'Từ chối' }
];

const NOTE_PRESETS = [
    { label: '+ Đã tiếp nhận', text: 'Đã tiếp nhận thiết bị tại trung tâm, kỹ thuật viên đang kiểm tra chi tiết.' },
    { label: '+ Đang xử lý', text: 'Đang tiến hành thay thế linh kiện bảo hành chính hãng và kiểm thử độ ổn định.' },
    { label: '+ Hoàn tất trả máy', text: 'Đã hoàn tất bảo hành, test ổn định 100%. Mời quý khách đến nhận máy hoặc xác nhận giao tận nơi.' }
];

function WarrantyBadge({ status }) {
    const s = (status || '').toUpperCase();
    if (s === 'PENDING') return <span className="badge badge-warning">Chờ tiếp nhận</span>;
    if (s === 'RECEIVED') return <span className="badge badge-info">Đã nhận máy</span>;
    if (s === 'REPAIRING') return <span className="badge badge-info">Đang sửa chữa</span>;
    if (s === 'COMPLETED') return <span className="badge badge-success">Hoàn tất</span>;
    if (s === 'REJECTED') return <span className="badge badge-danger">Từ chối</span>;
    return <span className="badge">{status}</span>;
}

export default function AdminWarrantyPage() {
    const [items, setItems] = useState([]);
    const [totalElements, setTotalElements] = useState(0);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);

    const [activeStatus, setActiveStatus] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    // Update modal
    const [editClaim, setEditClaim] = useState(null);
    const [editStatus, setEditStatus] = useState('PENDING');
    const [editNote, setEditNote] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        document.title = 'Quản lý Bảo hành Điện tử — HK COMPUTER Admin';
    }, []);

    const loadClaims = useCallback(async (targetPage = 0) => {
        setLoading(true);
        try {
            const params = { page: targetPage, size: 20 };
            if (activeStatus !== 'ALL') params.status = activeStatus;
            if (searchQuery.trim()) params.keyword = searchQuery.trim();
            const data = await api.get(CONFIG.ENDPOINTS.WARRANTY.ADMIN_ALL, params);
            const list = Array.isArray(data?.content) ? data.content : [];
            setItems(list);
            setTotalElements(data?.totalElements ?? list.length);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách bảo hành.');
        } finally {
            setLoading(false);
        }
    }, [activeStatus, searchQuery]);

    useEffect(() => {
        const t = setTimeout(() => loadClaims(0), 200);
        return () => clearTimeout(t);
    }, [loadClaims]);

    const handleSave = async (e) => {
        e.preventDefault();
        if (!editClaim) return;
        setSaving(true);
        try {
            await api.patch(CONFIG.ENDPOINTS.WARRANTY.ADMIN_UPDATE_STATUS(editClaim.id, editStatus), {
                adminNote: editNote.trim()
            });
            toast.success(`Đã cập nhật phiếu bảo hành #${editClaim.id}.`);
            setEditClaim(null);
            loadClaims(page);
        } catch (err) {
            toast.error(err.message || 'Không thể cập nhật phiếu bảo hành.');
        } finally {
            setSaving(false);
        }
    };

    const pendingCount = items.filter((i) => i.status === 'PENDING').length;
    const progressCount = items.filter((i) => i.status === 'RECEIVED' || i.status === 'REPAIRING').length;
    const doneCount = items.filter((i) => i.status === 'COMPLETED').length;

    return (
        <>
            <div className="table-toolbar">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Quản lý Bảo hành Điện tử</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Tiếp nhận, kiểm tra tình trạng lỗi và cập nhật tiến độ bảo hành cho khách hàng.</p>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16 }}>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tổng yêu cầu</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800 }}>{totalElements}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Chờ tiếp nhận</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--brand-orange-dark)' }}>{pendingCount}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Đang bảo hành</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--brand-blue)' }}>{progressCount}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Đã hoàn tất</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--pastel-green-text)' }}>{doneCount}</div>
                </div>
            </div>

            <div className="prod-filter-bar">
                <input
                    type="search"
                    className="input"
                    style={{ flex: 1, minWidth: 200 }}
                    placeholder="Tìm mã Serial, SĐT, email khách hàng..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="filter-pills">
                    {STATUS_PILLS.map((p) => (
                        <button
                            key={p.key}
                            type="button"
                            className={`filter-pill ${activeStatus === p.key ? 'active' : ''}`}
                            onClick={() => setActiveStatus(p.key)}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Mã Serial</th>
                            <th>Khách hàng &amp; SĐT</th>
                            <th>Thiết bị</th>
                            <th>Mô tả lỗi</th>
                            <th>Trạng thái</th>
                            <th>Ghi chú kỹ thuật</th>
                            <th>Ngày tạo</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32 }}>Đang tải dữ liệu bảo hành...</td></tr>
                        ) : !items.length ? (
                            <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>Không có phiếu bảo hành nào khớp bộ lọc hiện tại.</td></tr>
                        ) : items.map((item) => (
                            <tr key={item.id}>
                                <td className="tabular-nums">#{item.id}</td>
                                <td><span className="serial-badge">{item.serialCode}</span></td>
                                <td>
                                    <div style={{ fontWeight: 500, fontSize: 'var(--text-xs)' }}>{item.customerEmail || `User #${item.accountId}`}</div>
                                    <div className="tabular-nums" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>{item.contactPhone || '-'}</div>
                                </td>
                                <td style={{ fontWeight: 500, whiteSpace: 'normal', minWidth: 160 }}>{item.productName || `SP #${item.productId}`}</td>
                                <td style={{ whiteSpace: 'normal', minWidth: 200 }}>
                                    <div style={{ fontWeight: 600, fontSize: 'var(--text-xs)' }}>{item.issueType}</div>
                                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>{item.description}</div>
                                </td>
                                <td><WarrantyBadge status={item.status} /></td>
                                <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', whiteSpace: 'normal', minWidth: 170 }}>
                                    {item.adminNote || <i>Chưa có ghi chú</i>}
                                </td>
                                <td className="tabular-nums" style={{ fontSize: 'var(--text-xs)' }}>
                                    {item.createdAt ? formatDate(item.createdAt) : '-'}
                                </td>
                                <td>
                                    <div className="admin-action-icons">
                                        <button
                                            type="button"
                                            className={`btn-icon ${item.status === 'PENDING' ? 'is-primary' : ''}`}
                                            title="Xử lý yêu cầu bảo hành"
                                            aria-label="Xử lý yêu cầu bảo hành"
                                            onClick={() => {
                                                setEditClaim(item);
                                                setEditStatus(item.status || 'PENDING');
                                                setEditNote(item.adminNote || '');
                                            }}
                                        >
                                            <Pencil size={16} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <Pagination page={page} totalPages={totalPages} onChange={loadClaims} />

            <div className={`modal-backdrop ${editClaim ? 'active' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setEditClaim(null); }}>
                {editClaim && (
                    <div className="modal-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Cập nhật tiến độ bảo hành</h3>
                            <button type="button" className="modal-close-btn" onClick={() => setEditClaim(null)}>×</button>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14, padding: '10px 12px', background: 'var(--surface-subtle)', borderRadius: 8 }}>
                            <div><b>Phiếu #{editClaim.id}</b> · Serial: <code>{editClaim.serialCode}</code></div>
                            <div style={{ marginTop: 3 }}>Thiết bị: <b>{editClaim.productName || ''}</b> · SĐT: {editClaim.contactPhone || '-'}</div>
                        </div>
                        <form onSubmit={handleSave}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="wEditStatus">Bước xử lý tiếp theo</label>
                                <select id="wEditStatus" className="select" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                                    <option value="PENDING">1. Chờ tiếp nhận</option>
                                    <option value="RECEIVED">2. Đã tiếp nhận thiết bị tại trung tâm</option>
                                    <option value="REPAIRING">3. Đang kiểm tra &amp; xử lý bảo hành</option>
                                    <option value="COMPLETED">4. Đã hoàn tất bảo hành &amp; bàn giao</option>
                                    <option value="REJECTED">Từ chối bảo hành (Không đủ điều kiện)</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="wEditNote">Phản hồi / Ghi chú của kỹ thuật viên</label>
                                <textarea id="wEditNote" className="textarea" rows={3} value={editNote} onChange={(e) => setEditNote(e.target.value)} />
                                <div className="note-presets">
                                    {NOTE_PRESETS.map((p) => (
                                        <button key={p.label} type="button" className="note-preset-btn" onClick={() => setEditNote(p.text)}>
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setEditClaim(null)}>Đóng</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu cập nhật'}</button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </>
    );
}
