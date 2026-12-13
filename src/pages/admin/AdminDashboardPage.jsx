import React, { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { DollarSign, Package, ShieldCheck, ShoppingBag } from 'lucide-react';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { formatVnd } from '../../lib/utils.js';

function formatCompactVnd(value) {
    const num = Number(value || 0);
    if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} tỷ ₫`;
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr ₫`;
    return formatVnd(num);
}

function RevenueAreaChart({ points = [] }) {
    const safePoints = points.length ? points : Array.from({ length: 7 }, (_, i) => ({
        label: `N-${6 - i}`,
        revenue: 0,
        orders: 0
    }));
    const width = 640;
    const height = 225;
    const padLeft = 56;
    const padRight = 20;
    const padTop = 22;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = safePoints.map((p) => Number(p.revenue || 0));
    const maxVal = Math.max(...values, 1_000_000);

    const coords = safePoints.map((p, idx) => {
        const x = padLeft + (safePoints.length > 1 ? (idx / (safePoints.length - 1)) * plotW : plotW / 2);
        const y = padTop + plotH - (Number(p.revenue || 0) / maxVal) * plotH;
        return { x, y, ...p };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    return (
        <div className="chart-svg-wrap">
            <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Biểu đồ doanh thu 7 ngày gần nhất">
                <defs>
                    <linearGradient id="paperAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6BD098" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#6BD098" stopOpacity="0.02" />
                    </linearGradient>
                </defs>
                {[0, 0.5, 1].map((ratio) => {
                    const y = padTop + plotH - ratio * plotH;
                    const labelVal = Math.round(maxVal * ratio);
                    const shortLabel = labelVal === 0 ? '0' : (labelVal >= 1_000_000 ? `${Math.round(labelVal / 1_000_000)}tr` : `${Math.round(labelVal / 1000)}k`);
                    return (
                        <g key={ratio}>
                            <line x1={padLeft} y1={y.toFixed(1)} x2={width - padRight} y2={y.toFixed(1)} stroke="rgba(148,163,184,0.22)" strokeDasharray="4 4" />
                            <text x={padLeft - 10} y={(y + 4).toFixed(1)} textAnchor="end" fill="#94A3B8" fontSize="11">{shortLabel}</text>
                        </g>
                    );
                })}
                <path d={areaPath} fill="url(#paperAreaGrad)" />
                <path d={linePath} fill="none" stroke="#6BD098" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                {coords.map((c, idx) => (
                    <g key={idx}>
                        <circle cx={c.x.toFixed(1)} cy={c.y.toFixed(1)} r="4.5" fill="#6BD098" stroke="#FFFFFF" strokeWidth="2">
                            <title>{`${c.label}: ${formatVnd(c.revenue)} (${c.orders || 0} đơn)`}</title>
                        </circle>
                        <text x={c.x.toFixed(1)} y={height - 10} textAnchor="middle" fill="#64748B" fontSize="11.5" fontWeight="600">
                            {c.label}
                        </text>
                    </g>
                ))}
            </svg>
        </div>
    );
}

function GroupDonutChart({ revenueByGroup = {} }) {
    const groups = [
        { key: 'LAPTOP', label: 'Laptop', color: '#51CBCE', val: Number(revenueByGroup.LAPTOP || 0) },
        { key: 'PC', label: 'PC & Màn hình', color: '#FBC658', val: Number(revenueByGroup.PC || 0) },
        { key: 'ACCESSORY', label: 'Phụ kiện & Linh kiện', color: '#EF8157', val: Number(revenueByGroup.ACCESSORY || 0) }
    ];
    const total = groups.reduce((s, g) => s + g.val, 0);

    let offset = 25;
    const segments = groups.map((g) => {
        const pct = total > 0 ? (g.val / total) * 100 : 0;
        const seg = { ...g, pct, offset };
        offset -= pct;
        return seg;
    });

    return (
        <div className="donut-layout">
            <svg className="donut-svg" viewBox="0 0 42 42" role="img" aria-label="Biểu đồ cơ cấu doanh thu">
                <circle cx="21" cy="21" r="15.9155" fill="transparent" stroke="rgba(148,163,184,0.14)" strokeWidth="5.2" />
                {total > 0 ? segments.map((s) => (
                    <circle
                        key={s.key}
                        cx="21"
                        cy="21"
                        r="15.9155"
                        fill="transparent"
                        stroke={s.color}
                        strokeWidth="5.2"
                        strokeDasharray={`${s.pct.toFixed(2)} ${(100 - s.pct).toFixed(2)}`}
                        strokeDashoffset={s.offset.toFixed(2)}
                    />
                )) : (
                    <circle cx="21" cy="21" r="15.9155" fill="transparent" stroke="rgba(148,163,184,0.25)" strokeWidth="5.2" />
                )}
                <text x="21" y="20" textAnchor="middle" fontSize="3.7" fontWeight="700" fill="currentColor">TỔNG CỘNG</text>
                <text x="21" y="24.5" textAnchor="middle" fontSize="3.9" fontWeight="800" fill="#6BD098">{formatCompactVnd(total)}</text>
            </svg>
            <div className="donut-legend">
                {groups.map((g) => {
                    const pct = total > 0 ? Math.round((g.val / total) * 100) : 0;
                    return (
                        <div key={g.key} className="donut-legend-row">
                            <span>
                                <span className="donut-dot" style={{ background: g.color }} />
                                {g.label} ({pct}%)
                            </span>
                            <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                {formatCompactVnd(g.val)}
                            </strong>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default function AdminDashboardPage() {
    const outletCtx = useOutletContext() || {};
    const [summary, setSummary] = useState(outletCtx.summary || null);
    const [loading, setLoading] = useState(!outletCtx.summary);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        document.title = 'Bảng điều khiển BI — HK COMPUTER Admin';
    }, []);

    useEffect(() => {
        if (outletCtx.summary && !summary) {
            setSummary(outletCtx.summary);
            setLoading(false);
        }
    }, [outletCtx.summary, summary]);

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const data = await api.get(CONFIG.ENDPOINTS.ADMIN_DASHBOARD.SUMMARY);
            if (!data || typeof data !== 'object') throw new Error('Dữ liệu tổng quan không hợp lệ.');
            setSummary(data);
        } catch (err) {
            setErrorMsg(`Không thể tải số liệu tổng quan. ${err.message || 'Vui lòng thử lại.'}`);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!outletCtx.summary) loadDashboard();
    }, [outletCtx.summary, loadDashboard]);

    const gw = summary?.paymentGateways || {};
    const points7d = summary?.revenueLast7Days || [];
    const sum7d = points7d.reduce((acc, p) => acc + Number(p.revenue || 0), 0);
    const totalPendingSvc = Number(summary?.pendingWarranties || 0) + Number(summary?.pendingRepairs || 0);
    const lowStock = summary?.lowStockItems || [];
    const topProducts = summary?.topProducts || [];
    const recentOrders = summary?.recentOrders || [];

    return (
        <>
            <div className="dash-header">
                <div>
                    <h1>Trung tâm Điều hành HK COMPUTER</h1>
                    <p>Báo cáo doanh thu thực thu, cơ cấu ngành hàng, cảnh báo tồn kho trung tâm và tiến độ dịch vụ kỹ thuật.</p>
                </div>
                <div className="dash-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={loadDashboard} disabled={loading}>
                        {loading ? 'Đang tải...' : 'Làm mới số liệu'}
                    </button>
                    <Link to={CONFIG.ROUTES.ADMIN_ORDERS} className="btn btn-secondary btn-sm">Quản lý đơn hàng</Link>
                    <Link to={CONFIG.ROUTES.ADMIN_PRODUCTS} className="btn btn-primary btn-sm">+ Sản phẩm mới</Link>
                </div>
            </div>

            {errorMsg && (
                <div className="admin-error-banner" role="alert">
                    <span>{errorMsg}</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>Thử tải lại</button>
                </div>
            )}

            {summary && (
                <>
                    <div className="paper-stats-grid">
                        <Link to={CONFIG.ROUTES.ADMIN_PAYMENTS} className="paper-stat-card">
                            <div className="paper-stat-body">
                                <span className="paper-stat-icon icon-emerald"><DollarSign size={24} /></span>
                                <div className="paper-stat-numbers">
                                    <div className="paper-stat-label">Doanh thu thực thu</div>
                                    <div className="paper-stat-value">{formatCompactVnd(summary.totalRevenue || 0)}</div>
                                </div>
                            </div>
                            <hr className="paper-card-hr" />
                            <div className="paper-card-footer">
                                Chuyển khoản VietQR: {gw.SEPAY ?? 0} GD · VNPay: {gw.VNPAY ?? 0} GD
                            </div>
                        </Link>

                        <Link to={CONFIG.ROUTES.ADMIN_ORDERS} className="paper-stat-card">
                            <div className="paper-stat-body">
                                <span className="paper-stat-icon icon-amber"><ShoppingBag size={24} /></span>
                                <div className="paper-stat-numbers">
                                    <div className="paper-stat-label">Tổng đơn hàng</div>
                                    <div className="paper-stat-value">{summary.totalOrders ?? 0}</div>
                                </div>
                            </div>
                            <hr className="paper-card-hr" />
                            <div className="paper-card-footer">
                                {summary.completedOrders ?? 0} hoàn tất · {summary.unpaidOrders ?? 0} chờ TT · {summary.cancelledOrders ?? 0} hủy
                            </div>
                        </Link>

                        <Link to={CONFIG.ROUTES.ADMIN_INVENTORY} className="paper-stat-card">
                            <div className="paper-stat-body">
                                <span className="paper-stat-icon icon-coral"><Package size={24} /></span>
                                <div className="paper-stat-numbers">
                                    <div className="paper-stat-label">Sản phẩm &amp; Tồn kho</div>
                                    <div className="paper-stat-value">{summary.totalProducts ?? 0} SP</div>
                                </div>
                            </div>
                            <hr className="paper-card-hr" />
                            <div className="paper-card-footer">
                                Kho trung tâm · {summary.lowStockCount ?? 0} sản phẩm chạm mức cảnh báo (≤3)
                            </div>
                        </Link>

                        <Link to={CONFIG.ROUTES.ADMIN_REPAIRS} className="paper-stat-card">
                            <div className="paper-stat-body">
                                <span className="paper-stat-icon icon-cyan"><ShieldCheck size={24} /></span>
                                <div className="paper-stat-numbers">
                                    <div className="paper-stat-label">Bảo hành &amp; Lịch sửa</div>
                                    <div className="paper-stat-value">{totalPendingSvc}</div>
                                </div>
                            </div>
                            <hr className="paper-card-hr" />
                            <div className="paper-card-footer">
                                {summary.pendingWarranties ?? 0} ca bảo hành · {summary.pendingRepairs ?? 0} lịch sửa chờ xử lý
                            </div>
                        </Link>
                    </div>

                    <div className="paper-charts-grid">
                        <section className="paper-card">
                            <div className="paper-card-header">
                                <div>
                                    <h2 className="paper-card-title">Biểu đồ Doanh thu 7 ngày gần nhất</h2>
                                    <p className="paper-card-category">Tổng hợp trực tiếp các đơn hàng đã thanh toán thành công (COMPLETED)</p>
                                </div>
                                <span className="status-pill completed">7 ngày: {formatCompactVnd(sum7d)}</span>
                            </div>
                            <RevenueAreaChart points={points7d} />
                            <hr className="paper-card-hr" />
                            <div className="paper-card-footer">
                                Tự động hủy đơn UNPAID quá 30 phút &amp; hoàn tồn kho
                            </div>
                        </section>

                        <section className="paper-card">
                            <div className="paper-card-header">
                                <div>
                                    <h2 className="paper-card-title">Cơ cấu Ngành hàng</h2>
                                    <p className="paper-card-category">Tỷ trọng doanh thu Laptop · PC · Linh phụ kiện</p>
                                </div>
                            </div>
                            <GroupDonutChart revenueByGroup={summary.revenueByGroup || {}} />
                            <hr className="paper-card-hr" />
                            <div className="paper-card-footer">
                                {summary.totalCustomers ?? 0} tài khoản thành viên đang hoạt động
                            </div>
                        </section>
                    </div>

                    <div className="paper-bottom-grid">
                        <section className="paper-card">
                            <div className="paper-card-header">
                                <div>
                                    <h2 className="paper-card-title">Đơn hàng mới nhất</h2>
                                    <p className="paper-card-category">6 giao dịch đặt hàng phát sinh gần đây trên toàn hệ thống</p>
                                </div>
                                <Link to={CONFIG.ROUTES.ADMIN_ORDERS} className="btn btn-outline btn-sm">Tất cả</Link>
                            </div>
                            <div className="paper-mini-table-wrap">
                                <table className="paper-mini-table">
                                    <thead>
                                        <tr>
                                            <th>Mã đơn</th>
                                            <th>Khách nhận</th>
                                            <th>Hình thức</th>
                                            <th>Tổng tiền</th>
                                            <th>Trạng thái</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {!recentOrders.length ? (
                                            <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>Chưa có đơn hàng nào phát sinh.</td></tr>
                                        ) : recentOrders.map((o) => {
                                            const st = String(o.status || 'UNPAID').toUpperCase();
                                            const pillCls = st === 'COMPLETED' ? 'completed' : (st === 'CANCELLED' ? 'cancelled' : 'unpaid');
                                            const pillText = st === 'COMPLETED' ? 'Đã thanh toán' : (st === 'CANCELLED' ? 'Đã hủy' : 'Chờ thanh toán');
                                            return (
                                                <tr key={o.id}>
                                                    <td><strong>#DH{o.id}</strong></td>
                                                    <td>{o.receiverName || 'Khách hàng'}</td>
                                                    <td>{o.fulfillmentType === 'STORE_PICKUP' ? 'Nhận tại quầy' : 'Giao tận nơi'}</td>
                                                    <td className="tabular-nums"><strong>{formatVnd(o.totalAmount || 0)}</strong></td>
                                                    <td><span className={`status-pill ${pillCls}`}>{pillText}</span></td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        <section className="paper-card">
                            <div className="paper-card-header">
                                <div>
                                    <h2 className="paper-card-title">Cảnh báo Tồn kho chạm đáy (≤ 3)</h2>
                                    <p className="paper-card-category">Các sản phẩm cần nhập bổ sung hàng sớm vào kho trung tâm</p>
                                </div>
                                <Link to={CONFIG.ROUTES.ADMIN_INVENTORY} className="btn btn-outline btn-sm">Nhập kho</Link>
                            </div>
                            <div className="stock-alert-list">
                                {lowStock.length ? lowStock.slice(0, 5).map((item, idx) => (
                                    <div key={idx} className="stock-alert-item">
                                        <div style={{ minWidth: 0 }}>
                                            <div className="stock-alert-name">{item.productName}</div>
                                            <div className="stock-alert-branch">Kho trung tâm 123 Thái Hà</div>
                                        </div>
                                        <span className={`status-pill ${Number(item.stock) === 0 ? 'cancelled' : 'unpaid'}`}>
                                            {Number(item.stock) === 0 ? 'Hết hàng' : `Còn ${item.stock} máy`}
                                        </span>
                                    </div>
                                )) : topProducts.length ? (
                                    <>
                                        <div style={{ fontSize: 12, color: 'var(--pastel-green-text)', fontWeight: 600, marginBottom: 4 }}>
                                            Kho hàng đủ định mức an toàn (&gt; 3). Top sản phẩm bán chạy:
                                        </div>
                                        {topProducts.slice(0, 4).map((tp, idx) => (
                                            <div key={idx} className="stock-alert-item">
                                                <div style={{ minWidth: 0 }}>
                                                    <div className="stock-alert-name">{tp.name}</div>
                                                    <div className="stock-alert-branch">Tồn kho hiện tại: {tp.stock} máy</div>
                                                </div>
                                                <span className="status-pill completed">Đã bán {tp.sold}</span>
                                            </div>
                                        ))}
                                    </>
                                ) : (
                                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Kho hàng ổn định.</div>
                                )}
                            </div>
                        </section>
                    </div>

                    <div className="quick-links-strip">
                        <Link to={CONFIG.ROUTES.ADMIN_INVENTORY} className="quick-link-chip">
                            <span>Quản lý Kho hàng Trung tâm</span>
                            <span>→</span>
                        </Link>
                        <Link to={CONFIG.ROUTES.ADMIN_REPAIRS} className="quick-link-chip">
                            <span>Điều phối Lịch sửa chữa</span>
                            <span>→</span>
                        </Link>
                        <Link to={CONFIG.ROUTES.ADMIN_WARRANTY} className="quick-link-chip">
                            <span>Tra cứu &amp; Xử lý Bảo hành</span>
                            <span>→</span>
                        </Link>
                        <Link to={CONFIG.ROUTES.ADMIN_ACCOUNTS} className="quick-link-chip">
                            <span>Quản lý Tài khoản Thành viên</span>
                            <span>→</span>
                        </Link>
                    </div>
                </>
            )}
        </>
    );
}
