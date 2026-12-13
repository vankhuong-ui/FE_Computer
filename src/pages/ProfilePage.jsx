import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AddressMapPicker } from '../features/address/AddressMapPicker.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { api } from '../lib/api.js';
import { CONFIG, STORE_INFO } from '../lib/config.js';
import { toast } from '../lib/toast.js';
import { isValidVietnamPhone } from '../lib/utils.js';

const REPAIR_STEPS = [
    { key: 'PENDING', label: 'Chờ xác nhận' },
    { key: 'CONFIRMED', label: 'Đã xác nhận' },
    { key: 'IN_PROGRESS', label: 'Đang sửa chữa' },
    { key: 'COMPLETED', label: 'Hoàn tất' }
];

function RepairBadge({ status }) {
    if (status === 'PENDING') return <span className="badge badge-warning">Chờ xác nhận</span>;
    if (status === 'CONFIRMED') return <span className="badge badge-info">Đã xác nhận</span>;
    if (status === 'IN_PROGRESS') return <span className="badge badge-info">Đang sửa chữa</span>;
    if (status === 'COMPLETED') return <span className="badge badge-success">Hoàn tất</span>;
    if (status === 'CANCELLED') return <span className="badge badge-danger">Đã hủy</span>;
    return <span className="badge">{status}</span>;
}

function RepairTimeline({ status }) {
    const s = (status || 'PENDING').toUpperCase();
    if (s === 'CANCELLED') {
        return <span className="badge badge-danger" style={{ alignSelf: 'flex-start' }}>Lịch hẹn đã được hủy</span>;
    }
    const idxCur = Math.max(0, REPAIR_STEPS.findIndex((st) => st.key === s));
    return (
        <div className="repair-timeline">
            {REPAIR_STEPS.map((st, idx) => {
                const isDone = idx < idxCur || (s === 'COMPLETED' && idx === 3);
                const isCurrent = idx === idxCur && s !== 'COMPLETED';
                const cls = isDone ? 'done' : (isCurrent ? 'current' : '');
                return (
                    <div key={st.key} className={`repair-step ${cls}`}>
                        <span className="repair-step-dot">{isDone ? '✓' : (idx + 1)}</span>
                        <span>{st.label}</span>
                    </div>
                );
            })}
        </div>
    );
}

export default function ProfilePage() {
    const { user, isAuthenticated, isAdmin, openAuthModal } = useAuth();
    const [addresses, setAddresses] = useState([]);
    const [addrLoading, setAddrLoading] = useState(true);
    const [repairs, setRepairs] = useState([]);
    const [repairsLoading, setRepairsLoading] = useState(true);

    // Address modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editId, setEditId] = useState(null);
    const [addrUsername, setAddrUsername] = useState('');
    const [addrPhone, setAddrPhone] = useState('');
    const [addrDefault, setAddrDefault] = useState(false);
    const [savingAddr, setSavingAddr] = useState(false);
    const mapPickerRef = useRef(null);

    useEffect(() => {
        document.title = 'Tài khoản & Sổ địa chỉ — HK COMPUTER';
    }, []);

    const loadAddresses = useCallback(async () => {
        if (!isAuthenticated) return;
        setAddrLoading(true);
        try {
            const res = await api.get(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_MY);
            setAddresses(Array.isArray(res) ? res : []);
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách địa chỉ.');
        } finally {
            setAddrLoading(false);
        }
    }, [isAuthenticated]);

    const loadRepairs = useCallback(async () => {
        if (!isAuthenticated) return;
        setRepairsLoading(true);
        try {
            const data = await api.get(CONFIG.ENDPOINTS.REPAIRS.MY_BOOKINGS, { page: 0, size: 10 });
            setRepairs(Array.isArray(data?.content) ? data.content : []);
        } catch (_) {
            setRepairs([]);
        } finally {
            setRepairsLoading(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        if (isAuthenticated) {
            loadAddresses();
            loadRepairs();
        }
    }, [isAuthenticated, loadAddresses, loadRepairs]);

    const openAddModal = () => {
        setEditId(null);
        setAddrUsername(user?.accountname || '');
        setAddrPhone('');
        setAddrDefault(addresses.length === 0);
        mapPickerRef.current?.reset();
        setModalOpen(true);
    };

    const openEditModal = (a) => {
        setEditId(a.id);
        setAddrUsername(a.username || '');
        setAddrPhone(a.phone || '');
        setAddrDefault(a.defaultaddress === true || a.defaultaddress === 'true');
        mapPickerRef.current?.setAddressAndLocation(a.address || '', a.latitude, a.longitude);
        setModalOpen(true);
    };

    const handleDeleteAddress = async (id) => {
        if (!window.confirm('Xóa địa chỉ này?')) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_DELETE(id));
            toast.success('Đã xóa địa chỉ.');
            loadAddresses();
        } catch (err) {
            toast.error(err.message || 'Không thể xóa địa chỉ.');
        }
    };

    const handleSaveAddress = async (e) => {
        e.preventDefault();
        const username = addrUsername.trim();
        const phone = addrPhone.trim();
        if (!username) {
            toast.warning('Vui lòng nhập họ tên người nhận.');
            return;
        }
        if (!isValidVietnamPhone(phone)) {
            toast.warning('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
            return;
        }
        const addrCheck = mapPickerRef.current?.validate();
        if (!addrCheck?.valid) {
            toast.warning(addrCheck?.message || 'Vui lòng chọn đầy đủ địa chỉ.');
            return;
        }

        setSavingAddr(true);
        try {
            const payload = {
                username,
                phone,
                address: addrCheck.fullAddress,
                latitude: addrCheck.latitude,
                longitude: addrCheck.longitude,
                defaultaddress: addrDefault
            };
            if (editId) await api.put(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_UPDATE(editId), payload);
            else await api.post(CONFIG.ENDPOINTS.AUTH.USER_ADDRESS_CREATE, payload);
            toast.success('Lưu địa chỉ thành công!');
            setModalOpen(false);
            loadAddresses();
        } catch (err) {
            toast.error(err.message || 'Không thể lưu địa chỉ.');
        } finally {
            setSavingAddr(false);
        }
    };

    return (
        <>
            <div className="container">
                <div className="page-header">
                    <div>
                        <h1 style={{ fontSize: 'var(--text-2xl)' }}>Tài khoản &amp; Sổ địa chỉ</h1>
                        <p style={{ fontSize: 'var(--text-xs)' }}>
                            Quản lý thông tin thành viên, địa chỉ nhận hàng và lịch hẹn sửa chữa.
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <Link to={CONFIG.ROUTES.ORDERS} className="btn btn-secondary btn-sm">Đơn hàng của tôi</Link>
                        <Link to={CONFIG.ROUTES.CHANGE_PASSWORD} className="btn btn-outline btn-sm">Thiết lập mật khẩu</Link>
                    </div>
                </div>

                {!isAuthenticated ? (
                    <div className="empty-box" style={{ marginBottom: 64 }}>
                        <h3>Vui lòng đăng nhập</h3>
                        <p>Đăng nhập để quản lý hồ sơ và sổ địa chỉ nhận hàng của bạn.</p>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>
                            Đăng nhập ngay
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="profile-grid">
                            <div className="card" style={{ height: 'fit-content' }}>
                                <h2 style={{ fontSize: 'var(--text-lg)', marginBottom: 14 }}>Thông tin tài khoản</h2>
                                <div style={{ fontSize: 'var(--text-sm)', lineHeight: 1.8 }}>
                                    <div style={{ marginBottom: 8 }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Họ và tên: </span>
                                        <b>{user?.accountname || '-'}</b>
                                    </div>
                                    <div style={{ marginBottom: 8 }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Email: </span>
                                        <span className="tabular-nums">{user?.gmail || '-'}</span>
                                    </div>
                                    <div>
                                        <span style={{ color: 'var(--text-secondary)' }}>Hạng tài khoản: </span>
                                        <span className="badge badge-info">
                                            {isAdmin ? 'Quản trị viên' : 'Khách hàng thành viên'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
                                    <h2 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Sổ địa chỉ nhận hàng</h2>
                                    <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>
                                        + Thêm địa chỉ mới
                                    </button>
                                </div>

                                {addrLoading ? (
                                    <p style={{ fontSize: 'var(--text-sm)' }}>Đang tải sổ địa chỉ...</p>
                                ) : !addresses.length ? (
                                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                                        Bạn chưa có địa chỉ nhận hàng nào.
                                    </p>
                                ) : (
                                    addresses.map((a) => {
                                        const isDef = a.defaultaddress === true || a.defaultaddress === 'true';
                                        const hasLoc = a.latitude != null && a.longitude != null
                                            && Number.isFinite(Number(a.latitude)) && Number.isFinite(Number(a.longitude));
                                        const mapLink = hasLoc
                                            ? `https://www.google.com/maps?q=${encodeURIComponent(a.latitude)},${encodeURIComponent(a.longitude)}`
                                            : '';
                                        return (
                                            <div key={a.id} className="address-card">
                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 4 }}>
                                                        {a.username} • <span className="tabular-nums">{a.phone}</span>
                                                        {isDef && <span className="badge badge-success" style={{ marginLeft: 6 }}>Mặc định</span>}
                                                    </div>
                                                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                                                        {a.address}
                                                    </div>
                                                    {hasLoc && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                                                            <span className="badge badge-info">✓ Đã ghim vị trí bản đồ</span>
                                                            <a
                                                                href={mapLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--brand-blue)' }}
                                                            >
                                                                Xem trên Google Maps ↗
                                                            </a>
                                                        </div>
                                                    )}
                                                </div>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditModal(a)}>
                                                        Sửa
                                                    </button>
                                                    <button type="button" className="btn btn-outline btn-sm text-danger" onClick={() => handleDeleteAddress(a.id)}>
                                                        Xóa
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <section style={{ marginBottom: 64 }}>
                            <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 14 }}>Lịch hẹn sửa chữa của tôi</h2>
                            {repairsLoading ? (
                                <div className="card" style={{ padding: 24, textAlign: 'center' }}>Đang tải lịch hẹn sửa chữa...</div>
                            ) : !repairs.length ? (
                                <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
                                    Bạn chưa có lịch hẹn sửa chữa nào.
                                </div>
                            ) : (
                                <div className="repair-track-list">
                                    {repairs.map((item) => (
                                        <article key={item.id} className="repair-track-card">
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                                                        <span className="badge badge-info tabular-nums">#SC-{item.id}</span>
                                                        <strong style={{ fontSize: 14 }}>{item.deviceModel}</strong>
                                                        {item.serviceMethod === 'AT_HOME' ? (
                                                            <span className="badge badge-warning">Sửa tận nơi</span>
                                                        ) : (
                                                            <span className="badge badge-success">Tại cửa hàng</span>
                                                        )}
                                                    </div>
                                                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                                        Dịch vụ: <b>{item.serviceType}</b> · Hẹn:{' '}
                                                        <b className="tabular-nums">{item.appointmentTime} ngày {item.appointmentDate}</b>
                                                    </div>
                                                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                                                        Địa điểm: {item.serviceMethod === 'AT_HOME' ? (item.homeAddress || '-') : STORE_INFO.address}
                                                    </div>
                                                </div>
                                                <RepairBadge status={item.status} />
                                            </div>
                                            <RepairTimeline status={item.status} />
                                            <div className="repair-note">
                                                <strong>Ghi chú Kỹ thuật viên: </strong>
                                                {item.adminNote || (
                                                    <span style={{ color: 'var(--text-secondary)' }}>
                                                        Đang chờ kỹ thuật viên xác nhận lịch hẹn.
                                                    </span>
                                                )}
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>

            {/* Address Create / Edit Modal */}
            <div
                className={`modal-backdrop ${modalOpen ? 'active' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label={editId ? 'Cập nhật địa chỉ nhận hàng' : 'Thêm địa chỉ mới'}
                onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}
            >
                <div className="modal-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>
                            {editId ? 'Cập nhật địa chỉ nhận hàng' : 'Thêm địa chỉ mới'}
                        </h3>
                        <button type="button" className="modal-close-btn" aria-label="Đóng" onClick={() => setModalOpen(false)}>
                            ×
                        </button>
                    </div>
                    <form onSubmit={handleSaveAddress} noValidate>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="addrUsername">Họ và tên người nhận</label>
                                <input
                                    type="text"
                                    id="addrUsername"
                                    className="input"
                                    value={addrUsername}
                                    onChange={(e) => setAddrUsername(e.target.value)}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="addrPhone">Số điện thoại (10 chữ số)</label>
                                <input
                                    type="tel"
                                    id="addrPhone"
                                    className="input tabular-nums"
                                    maxLength={10}
                                    value={addrPhone}
                                    onChange={(e) => setAddrPhone(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <AddressMapPicker ref={mapPickerRef} />

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 16px' }}>
                            <input
                                type="checkbox"
                                id="addrDefault"
                                checked={addrDefault}
                                onChange={(e) => setAddrDefault(e.target.checked)}
                            />
                            <label htmlFor="addrDefault" style={{ fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                                Đặt làm địa chỉ mặc định
                            </label>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                                Hủy
                            </button>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={savingAddr}>
                                {savingAddr ? 'Đang lưu...' : 'Lưu địa chỉ'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
