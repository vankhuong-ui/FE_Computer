import React, { useCallback, useEffect, useState } from 'react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { formatDateTime, formatPrice } from '../../lib/utils.js';

function formatGateway(gw) {
    const g = (gw || '').toUpperCase();
    if (g === 'SEPAY') return 'Chuyển khoản VietQR';
    if (g === 'VNPAY') return 'Thẻ ATM / VNPay';
    return gw || '-';
}

export default function AdminPaymentsPage() {
    const [items, setItems] = useState([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        document.title = 'Quản lý Thanh toán — HK COMPUTER Admin';
    }, []);

    const loadPayments = useCallback(async (targetPage = 0) => {
        setLoading(true);
        try {
            const data = await api.get(CONFIG.ENDPOINTS.PAYMENT.HISTORY, {
                page_no: targetPage,
                page_size: 10,
                sortBy: 'id',
                sortDir: 'desc'
            });
            setItems(Array.isArray(data?.content) ? data.content : []);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải lịch sử giao dịch.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadPayments(0);
    }, [loadPayments]);

    return (
        <>
            <div className="table-toolbar">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Đối soát Giao dịch</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>
                        Theo dõi toàn bộ giao dịch chuyển khoản ngân hàng qua mã VietQR và thẻ ATM / VNPay.
                    </p>
                </div>
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Mã đơn</th>
                            <th>Mã GD</th>
                            <th>Cổng thanh toán</th>
                            <th>Số tiền</th>
                            <th>Trạng thái</th>
                            <th>Thời gian</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Đang tải...</td></tr>
                        ) : !items.length ? (
                            <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Chưa có giao dịch nào.</td></tr>
                        ) : items.map((p) => (
                            <tr key={p.id}>
                                <td className="tabular-nums">#{p.id}</td>
                                <td className="tabular-nums">#{p.orderId}</td>
                                <td className="mono-spec" style={{ fontSize: 'var(--text-xs)' }}>{p.transactionId || '-'}</td>
                                <td><span className="badge badge-info">{formatGateway(p.paymentGateway)}</span></td>
                                <td className="tabular-nums" style={{ fontWeight: 600 }}>{formatPrice(p.amount)}</td>
                                <td>
                                    {p.status === 'SUCCESS' ? (
                                        <span className="badge badge-success">Thành công</span>
                                    ) : (
                                        <span className="badge badge-danger">Thất bại</span>
                                    )}
                                </td>
                                <td className="tabular-nums" style={{ fontSize: 'var(--text-xs)' }}>{formatDateTime(p.createdAt)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <Pagination page={page} totalPages={totalPages} onChange={loadPayments} />
        </>
    );
}
