import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';
import { CONFIG } from '../lib/config.js';
import { toast } from '../lib/toast.js';
import { formatDate, isValidVietnamPhone, resolveMediaUrl } from '../lib/utils.js';
import { useAuth } from '../features/auth/AuthContext.jsx';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=240&q=80';
const CLAIM_STEPS = [
    { key: 'PENDING', label: 'Đã gửi yêu cầu' },
    { key: 'RECEIVED', label: 'Đã nhận máy' },
    { key: 'REPAIRING', label: 'Đang bảo hành' },
    { key: 'COMPLETED', label: 'Hoàn tất trả máy' }
];

function getClaimBadge(status) {
    const s = String(status || '').toUpperCase();
    if (s === 'PENDING') return <span className="badge badge-warning">Chờ tiếp nhận</span>;
    if (s === 'RECEIVED') return <span className="badge badge-info">Đã nhận thiết bị</span>;
    if (s === 'REPAIRING') return <span className="badge badge-info">Đang kiểm tra / Bảo hành</span>;
    if (s === 'COMPLETED') return <span className="badge badge-success">Hoàn tất trả máy</span>;
    if (s === 'REJECTED') return <span className="badge badge-danger">Từ chối bảo hành</span>;
    return <span className="badge">{status}</span>;
}

export function WarrantyPage() {
    const location = useLocation();
    const { isAuthenticated, openAuthModal } = useAuth();

    const [keyword, setKeyword] = useState(() => new URLSearchParams(location.search).get('serial') || '');
    const [lookupResults, setLookupResults] = useState(null);
    const [lookupError, setLookupError] = useState('');
    const [lookupLoading, setLookupLoading] = useState(false);

    const [cards, setCards] = useState([]);
    const [claims, setClaims] = useState([]);
    const [loadingUser, setLoadingUser] = useState(false);

    const [claimModalCard, setClaimModalCard] = useState(null);
    const [issueType, setIssueType] = useState('Lỗi phần cứng / Không lên nguồn');
    const [contactPhone, setContactPhone] = useState('');
    const [description, setDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = 'Trung tâm Bảo hành Điện tử — HK COMPUTER';
    }, []);

    const doLookup = useCallback(async (kw) => {
        const clean = String(kw || '').trim();
        if (!clean) return;
        setLookupLoading(true);
        setLookupError('');
        try {
            const res = await api.get(CONFIG.ENDPOINTS.WARRANTY.LOOKUP, { keyword: clean });
            setLookupResults(Array.isArray(res) ? res : []);
        } catch (err) {
            setLookupError(err.message || 'Không thể tra cứu bảo hành.');
            setLookupResults([]);
        } finally {
            setLookupLoading(false);
        }
    }, []);

    const loadUserData = useCallback(async () => {
        if (!isAuthenticated) {
            setCards([]);
            setClaims([]);
            return;
        }
        setLoadingUser(true);
        try {
            const [myCards, myClaims] = await Promise.all([
                api.get(CONFIG.ENDPOINTS.WARRANTY.MY_CARDS),
                api.get(CONFIG.ENDPOINTS.WARRANTY.MY_CLAIMS, { page: 0, size: 20 })
            ]);
            setCards(Array.isArray(myCards) ? myCards : []);
            setClaims(myClaims?.content || []);
        } catch (_) {} finally {
            setLoadingUser(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        loadUserData();
    }, [loadUserData]);

    useEffect(() => {
        const serial = new URLSearchParams(location.search).get('serial');
        if (serial) {
            setKeyword(serial);
            doLookup(serial);
        }
    }, [location.search, doLookup]);

    const handleSubmitClaim = async (e) => {
        e.preventDefault();
        if (!claimModalCard) return;
        if (!isValidVietnamPhone(contactPhone)) {
            toast.warning('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
            return;
        }
        setSubmitting(true);
        try {
            await api.post(CONFIG.ENDPOINTS.WARRANTY.CREATE_CLAIM, {
                orderId: Number(claimModalCard.orderId),
                productId: Number(claimModalCard.productId),
                unitNumber: Number(claimModalCard.unitNumber) || 1,
                issueType,
                contactPhone: contactPhone.trim(),
                description: description.trim()
            });
            toast.success('Đã gửi phiếu yêu cầu bảo hành thành công!');
            setClaimModalCard(null);
            setDescription('');
            loadUserData();
        } catch (err) {
            toast.error(err.message || 'Không thể gửi yêu cầu bảo hành.');
        } finally {
            setSubmitting(false);
        }
    };

    const renderWarrantyCard = (card, allowClaim) => {
        const isActive = card.warrantyStatus === 'ACTIVE';
        const totalDays = Math.max(1, (Number(card.warrantyMonths) || 12) * 30);
        const remDays = Math.max(0, Number(card.remainingDays) || 0);
        const pct = isActive ? Math.min(100, Math.max(4, Math.round((remDays / totalDays) * 100))) : 0;
        const barColor = !isActive ? 'var(--pastel-red-text)' : (pct > 30 ? 'var(--pastel-green-text)' : 'var(--brand-orange)');
        const unitNum = card.unitNumber || 1;
        return (
            <div className="warranty-card" key={`${card.serialCode}-${unitNum}`}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="warranty-serial">{card.serialCode}</span>
                        <span className={`badge ${isActive ? 'badge-success' : 'badge-danger'}`}>
                            {isActive ? `Còn ${remDays} ngày` : 'Đã hết hạn'}
                        </span>
                    </div>
                    <div className="warranty-card-top">
                        <img className="warranty-thumb" src={resolveMediaUrl(card.productImage) || FALLBACK_IMG} alt={card.productName} loading="lazy" />
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <h4 style={{ fontSize: 14, lineHeight: 1.35, margin: '0 0 4px' }}>{card.productName}</h4>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                Đơn <b className="tabular-nums">#DH{card.orderId}</b> · Máy số <b>#{unitNum}</b>
                            </div>
                        </div>
                    </div>
                    <div className="warranty-progress-wrap">
                        <div className="warranty-progress-head tabular-nums">
                            <span>Gói bảo hành <b>{card.warrantyMonths} tháng</b></span>
                            <span>{formatDate(card.purchaseDate)} → {formatDate(card.expireDate)}</span>
                        </div>
                        <div className="warranty-progress-track">
                            <div className="warranty-progress-fill" style={{ width: `${pct}%`, background: barColor }} />
                        </div>
                    </div>
                </div>
                {allowClaim && isActive && (
                    <button type="button" className="btn btn-primary btn-sm" style={{ width: '100%' }} onClick={() => setClaimModalCard(card)}>
                        Gửi yêu cầu bảo hành điện tử
                    </button>
                )}
            </div>
        );
    };

    return (
        <main className="container">
            <div className="page-header">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Trung tâm Bảo hành Điện tử</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Tra cứu thời hạn bảo hành chính hãng theo mã Serial hoặc mã đơn hàng và theo dõi tiến độ xử lý trực tuyến.</p>
                </div>
                <Link to={CONFIG.ROUTES.ORDERS} className="btn btn-secondary btn-sm">Xem đơn hàng đã mua</Link>
            </div>

            <section className="lookup-banner">
                <h3 style={{ fontSize: 'var(--text-lg)', marginBottom: 4 }}>Tra cứu nhanh thời hạn bảo hành</h3>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    Nhập mã bảo hành điện tử (ví dụ: <code>BH-1-1-1</code>) hoặc mã đơn hàng (ví dụ: <code>DH1</code> hoặc <code>1</code>).
                </p>
                <form className="lookup-form" onSubmit={(e) => { e.preventDefault(); doLookup(keyword); }}>
                    <input
                        type="text"
                        className="input tabular-nums"
                        placeholder="Nhập mã Serial bảo hành hoặc mã đơn hàng..."
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        required
                    />
                    <button type="submit" className="btn btn-primary" disabled={lookupLoading}>
                        {lookupLoading ? 'Đang tra cứu...' : 'Tra cứu ngay'}
                    </button>
                </form>

                {lookupError && <p className="text-danger" style={{ fontSize: 'var(--text-xs)', marginTop: 12 }}>{lookupError}</p>}

                {lookupResults && !lookupError && (
                    <div style={{ marginTop: 18 }}>
                        {lookupResults.length === 0 ? (
                            <div className="card" style={{ background: 'var(--surface-subtle)', padding: 16 }}>
                                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)', margin: 0 }}>
                                    Không tìm thấy thẻ bảo hành nào khớp với mã <b>{keyword}</b> (hoặc đơn hàng chưa thanh toán).
                                </p>
                            </div>
                        ) : (
                            <div className="warranty-cards-grid" style={{ marginBottom: 0 }}>
                                {lookupResults.map((c) => renderWarrantyCard(c, isAuthenticated))}
                            </div>
                        )}
                    </div>
                )}
            </section>

            <section style={{ marginBottom: 40 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                    <h3 style={{ fontSize: 'var(--text-xl)' }}>Thiết bị được bảo hành của tôi</h3>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>Tự động kích hoạt 12–36 tháng ngay khi đơn hàng thanh toán thành công</span>
                </div>

                {!isAuthenticated ? (
                    <div className="card" style={{ textAlign: 'center', padding: 36 }}>
                        <p style={{ fontSize: 'var(--text-sm)', margin: '0 auto 14px', maxWidth: 480 }}>
                            Vui lòng đăng nhập để xem thiết bị bảo hành điện tử và gửi yêu cầu xử lý trực tuyến.
                        </p>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>Đăng nhập ngay</button>
                    </div>
                ) : loadingUser ? (
                    <div className="card" style={{ textAlign: 'center', padding: 36 }}><p>Đang tải danh sách phiếu bảo hành...</p></div>
                ) : cards.length === 0 ? (
                    <div className="card" style={{ textAlign: 'center', padding: 36 }}>
                        <p style={{ fontSize: 'var(--text-sm)', margin: 0 }}>Bạn chưa có thiết bị nào được kích hoạt bảo hành.</p>
                    </div>
                ) : (
                    <div className="warranty-cards-grid">{cards.map((c) => renderWarrantyCard(c, true))}</div>
                )}
            </section>

            <section style={{ marginBottom: 64 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                    <h3 style={{ fontSize: 'var(--text-xl)' }}>Tiến độ yêu cầu bảo hành của tôi</h3>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>Cập nhật trực tiếp từ Kỹ thuật viên HK COMPUTER</span>
                </div>

                {!isAuthenticated ? (
                    <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>Đăng nhập để theo dõi tiến độ bảo hành của bạn.</div>
                ) : claims.length === 0 ? (
                    <div className="card" style={{ textAlign: 'center', padding: 28, color: 'var(--text-secondary)' }}>Bạn chưa gửi yêu cầu bảo hành nào.</div>
                ) : (
                    <div className="claims-list">
                        {claims.map((item) => {
                            const s = String(item.status || 'PENDING').toUpperCase();
                            const curIdx = Math.max(0, CLAIM_STEPS.findIndex((st) => st.key === s));
                            return (
                                <article className="claim-track-card" key={item.id}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                                                <span className="warranty-serial">{item.serialCode}</span>
                                                <strong style={{ fontSize: 14 }}>{item.productName || `Sản phẩm #${item.productId}`}</strong>
                                            </div>
                                            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                                Phiếu <b>#{item.id}</b> · Gửi ngày <span className="tabular-nums">{formatDate(item.createdAt)}</span> · SĐT: <span className="tabular-nums">{item.contactPhone || '-'}</span>
                                            </div>
                                        </div>
                                        {getClaimBadge(item.status)}
                                    </div>

                                    {s === 'REJECTED' ? (
                                        <div className="badge badge-danger" style={{ alignSelf: 'flex-start' }}>Yêu cầu không đủ điều kiện bảo hành — Vui lòng xem ghi chú kỹ thuật bên dưới</div>
                                    ) : (
                                        <div className="step-timeline">
                                            {CLAIM_STEPS.map((st, idx) => {
                                                const isDone = idx < curIdx || (s === 'COMPLETED' && idx === 3);
                                                const isCurrent = idx === curIdx && s !== 'COMPLETED';
                                                return (
                                                    <div key={st.key} className={`step-node ${isDone ? 'done' : (isCurrent ? 'current' : '')}`}>
                                                        <span className="step-dot">{isDone ? '✓' : idx + 1}</span>
                                                        <span>{st.label}</span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    <div style={{ fontSize: 13 }}>
                                        <div style={{ fontWeight: 600, marginBottom: 2 }}>Sự cố: {item.issueType}</div>
                                        <div style={{ color: 'var(--text-secondary)' }}>{item.description}</div>
                                    </div>

                                    <div className={`tech-note-box ${s === 'REJECTED' ? 'rejected' : ''}`}>
                                        <strong>Phản hồi Kỹ thuật viên: </strong>
                                        {item.adminNote || <span style={{ color: 'var(--text-secondary)' }}>Đã ghi nhận phiếu, kỹ thuật viên HK COMPUTER sẽ liên hệ xác nhận trong giờ làm việc.</span>}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {claimModalCard && (
                <div className="modal-backdrop active" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setClaimModalCard(null); }}>
                    <div className="modal-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Đăng ký yêu cầu bảo hành</h3>
                            <button type="button" className="modal-close-btn" onClick={() => setClaimModalCard(null)} aria-label="Đóng">×</button>
                        </div>
                        <form onSubmit={handleSubmitClaim}>
                            <div className="form-group">
                                <label className="form-label">Thiết bị &amp; Mã bảo hành</label>
                                <input className="input" readOnly value={`${claimModalCard.serialCode} — ${claimModalCard.productName}`} style={{ background: 'var(--surface-subtle)' }} />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="claimIssueType">Phân loại triệu chứng lỗi</label>
                                <select id="claimIssueType" className="select" value={issueType} onChange={(e) => setIssueType(e.target.value)}>
                                    <option value="Lỗi phần cứng / Không lên nguồn">Lỗi phần cứng / Không lên nguồn</option>
                                    <option value="Quá nhiệt / Quạt kêu to / Sập nguồn">Quá nhiệt / Quạt kêu to / Sập nguồn</option>
                                    <option value="Lỗi hiển thị / Màn hình">Lỗi hiển thị / Màn hình</option>
                                    <option value="Lỗi cổng kết nối / Ngoại vi">Lỗi cổng kết nối / Ngoại vi</option>
                                    <option value="Khác (Mô tả chi tiết bên dưới)">Khác (Mô tả chi tiết bên dưới)</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="claimPhone">Số điện thoại liên hệ</label>
                                <input id="claimPhone" type="tel" className="input tabular-nums" placeholder="Ví dụ: 0912345678" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} required />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="claimDescription">Mô tả chi tiết tình trạng lỗi</label>
                                <textarea id="claimDescription" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required />
                            </div>
                            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setClaimModalCard(null)}>Hủy</button>
                                <button type="submit" disabled={submitting} className="btn btn-primary">{submitting ? 'Đang gửi...' : 'Gửi yêu cầu bảo hành'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </main>
    );
}
