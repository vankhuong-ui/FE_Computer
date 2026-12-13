import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, Pencil } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';

const STATUS_PILLS = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'PENDING', label: 'Chờ xác nhận' },
    { key: 'CONFIRMED', label: 'Đã xác nhận' },
    { key: 'IN_PROGRESS', label: 'Đang sửa chữa' },
    { key: 'COMPLETED', label: 'Hoàn tất' },
    { key: 'CANCELLED', label: 'Đã hủy' }
];

const NOTE_PRESETS = [
    { label: '+ Xác nhận lịch', text: 'Đã xác nhận lịch hẹn. Kỹ thuật viên HK COMPUTER sẽ liên hệ trước giờ hẹn 30 phút.' },
    { label: '+ Đang sửa chữa', text: 'Thiết bị đang được kỹ thuật viên kiểm tra và tiến hành sửa chữa, vệ sinh, tra keo tản nhiệt.' },
    { label: '+ Hoàn tất trả máy', text: 'Đã hoàn tất sửa chữa và kiểm thử ổn định. Mời quý khách kiểm tra và nhận máy.' }
];

function RepairBadge({ status }) {
    if (status === 'PENDING') return <span className="badge badge-warning">Chờ xác nhận</span>;
    if (status === 'CONFIRMED') return <span className="badge badge-info">Đã xác nhận</span>;
    if (status === 'IN_PROGRESS') return <span className="badge badge-info">Đang sửa chữa</span>;
    if (status === 'COMPLETED') return <span className="badge badge-success">Hoàn tất</span>;
    if (status === 'CANCELLED') return <span className="badge badge-danger">Đã hủy</span>;
    return <span className="badge">{status}</span>;
}

export default function AdminRepairsPage() {
    const [items, setItems] = useState([]);
    const [totalElements, setTotalElements] = useState(0);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);

    const [activeStatus, setActiveStatus] = useState('ALL');
    const [activeMethod, setActiveMethod] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    // Modal state
    const [editItem, setEditItem] = useState(null);
    const [editStatus, setEditStatus] = useState('PENDING');
    const [editNote, setEditNote] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        document.title = 'Quản lý Lịch sửa chữa — HK COMPUTER Admin';
    }, []);

    const loadBookings = useCallback(async (targetPage = 0) => {
        setLoading(true);
        try {
            const params = { page: targetPage, size: 20 };
            if (activeStatus !== 'ALL') params.status = activeStatus;
            if (activeMethod !== 'ALL') params.serviceMethod = activeMethod;
            if (searchQuery.trim()) params.keyword = searchQuery.trim();
            const data = await api.get(CONFIG.ENDPOINTS.REPAIRS.ADMIN_ALL, params);
            const list = Array.isArray(data?.content) ? data.content : [];
            setItems(list);
            setTotalElements(data?.totalElements ?? list.length);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải lịch sửa chữa.');
        } finally {
            setLoading(false);
        }
    }, [activeStatus, activeMethod, searchQuery]);

    useEffect(() => {
        const t = setTimeout(() => loadBookings(0), 200);
        return () => clearTimeout(t);
    }, [loadBookings]);

    const handleSave = async (e) => {
        e.preventDefault();
        if (!editItem) return;
        setSaving(true);
        try {
            await api.patch(CONFIG.ENDPOINTS.REPAIRS.ADMIN_UPDATE_STATUS(editItem.id, editStatus), {
                adminNote: editNote.trim()
            });
            toast.success(`Đã cập nhật lịch hẹn #SC-${editItem.id}.`);
            setEditItem(null);
            loadBookings(page);
        } catch (err) {
            toast.error(err.message || 'Không thể cập nhật lịch sửa chữa.');
        } finally {
            setSaving(false);
        }
    };

    const pendingCount = items.filter((i) => i.status === 'PENDING').length;
    const progressCount = items.filter((i) => i.status === 'CONFIRMED' || i.status === 'IN_PROGRESS').length;
    const doneCount = items.filter((i) => i.status === 'COMPLETED').length;

    return (
        <>
            <div className="table-toolbar">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Điều phối Lịch hẹn Sửa chữa</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Xác nhận lịch hẹn tại showroom 123 Thái Hà hoặc điều kỹ thuật viên sửa tận nơi.</p>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16 }}>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tổng lịch hẹn</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800 }}>{totalElements}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Chờ xác nhận</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--brand-orange-dark)' }}>{pendingCount}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Đang xử lý</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--brand-blue)' }}>{progressCount}</div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Hoàn tất</div>
                    <div className="tabular-nums" style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, color: 'var(--pastel-green-text)' }}>{doneCount}</div>
                </div>
            </div>

            <div className="prod-filter-bar">
                <input
                    type="search"
                    className="input"
                    style={{ flex: 1, minWidth: 200 }}
                    placeholder="Tìm tên khách, SĐT, tên thiết bị..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
                <select className="select" style={{ width: 'auto' }} value={activeMethod} onChange={(e) => setActiveMethod(e.target.value)}>
                    <option value="ALL">Tất cả hình thức</option>
                    <option value="AT_STORE">Tại cửa hàng</option>
                    <option value="AT_HOME">Sửa tận nơi</option>
                </select>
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
                            <th>Mã</th>
                            <th>Khách hàng</th>
                            <th>Hình thức &amp; Địa điểm</th>
                            <th>Thiết bị &amp; Dịch vụ</th>
                            <th>Thời gian hẹn</th>
                            <th>Trạng thái</th>
                            <th>Ghi chú KT</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={8} style={{ textAlign: 'center', padding: 32 }}>Đang tải lịch sửa chữa...</td></tr>
                        ) : !items.length ? (
                            <tr><td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>Không có lịch hẹn nào khớp bộ lọc hiện tại.</td></tr>
                        ) : items.map((item) => (
                            <tr key={item.id}>
                                <td className="tabular-nums">#SC-{item.id}</td>
                                <td>
                                    <div style={{ fontWeight: 600, fontSize: 'var(--text-xs)' }}>{item.customerName}</div>
                                    <div className="tabular-nums" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>{item.customerPhone}</div>
                                </td>
                                <td style={{ fontSize: 'var(--text-xs)', whiteSpace: 'normal', minWidth: 190 }}>
                                    <div style={{ marginBottom: 4 }}>
                                        {item.serviceMethod === 'AT_HOME' ? (
                                            <span className="badge badge-warning">Sửa tận nơi</span>
                                        ) : (
                                            <span className="badge badge-info">Tại cửa hàng</span>
                                        )}
                                    </div>
                                    <div>{item.serviceMethod === 'AT_HOME' ? (item.homeAddress || 'Địa chỉ khách hàng') : '123 Thái Hà, Đống Đa, Hà Nội'}</div>
                                </td>
                                <td style={{ whiteSpace: 'normal', minWidth: 190 }}>
                                    <div style={{ fontWeight: 600, fontSize: 'var(--text-xs)' }}>{item.deviceModel}</div>
                                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.serviceType}</div>
                                    {item.issueDescription && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{item.issueDescription}</div>}
                                </td>
                                <td className="tabular-nums" style={{ fontSize: 'var(--text-xs)' }}>
                                    <div><b>{item.appointmentDate}</b></div>
                                    <div style={{ color: 'var(--text-secondary)' }}>{item.appointmentTime}</div>
                                </td>
                                <td><RepairBadge status={item.status} /></td>
                                <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', whiteSpace: 'normal', minWidth: 160 }}>
                                    {item.adminNote || <i>Chưa có</i>}
                                </td>
                                <td>
                                    <div className="admin-action-icons">
                                        <button
                                            type="button"
                                            className={`btn-icon ${item.status === 'PENDING' ? 'is-primary' : ''}`}
                                            title="Cập nhật lịch sửa chữa"
                                            aria-label="Cập nhật lịch sửa chữa"
                                            onClick={() => {
                                                setEditItem(item);
                                                setEditStatus(item.status || 'PENDING');
                                                setEditNote(item.adminNote || '');
                                            }}
                                        >
                                            {item.status === 'PENDING' ? <CheckCircle2 size={16} /> : (item.status === 'CONFIRMED' || item.status === 'IN_PROGRESS' ? <Pencil size={16} /> : <Eye size={16} />)}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <Pagination page={page} totalPages={totalPages} onChange={loadBookings} />

            <div className={`modal-backdrop ${editItem ? 'active' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setEditItem(null); }}>
                {editItem && (
                    <div className="modal-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Cập nhật lịch hẹn #SC-{editItem.id}</h3>
                            <button type="button" className="modal-close-btn" onClick={() => setEditItem(null)}>×</button>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14, padding: '10px 12px', background: 'var(--surface-subtle)', borderRadius: 8 }}>
                            <div><b>{editItem.customerName}</b> ({editItem.customerPhone})</div>
                            <div style={{ marginTop: 3 }}>Thiết bị: <b>{editItem.deviceModel}</b> · {editItem.appointmentTime} ngày {editItem.appointmentDate}</div>
                        </div>
                        <form onSubmit={handleSave}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="repStatus">Trạng thái xử lý</label>
                                <select id="repStatus" className="select" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                                    <option value="PENDING">Chờ xác nhận</option>
                                    <option value="CONFIRMED">Đã xác nhận lịch hẹn</option>
                                    <option value="IN_PROGRESS">Đang tiến hành sửa chữa</option>
                                    <option value="COMPLETED">Hoàn tất bàn giao</option>
                                    <option value="CANCELLED">Hủy lịch hẹn</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="repNote">Ghi chú kỹ thuật viên gửi khách</label>
                                <textarea id="repNote" className="textarea" rows={3} value={editNote} onChange={(e) => setEditNote(e.target.value)} />
                                <div className="note-presets">
                                    {NOTE_PRESETS.map((p) => (
                                        <button key={p.label} type="button" className="note-preset-btn" onClick={() => setEditNote(p.text)}>
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setEditItem(null)}>Đóng</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu cập nhật'}</button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </>
    );
}
