import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { CONFIG } from '../lib/config.js';
import { formatPrice } from '../lib/utils.js';

export default function PaymentResultPage() {
    const [searchParams] = useSearchParams();
    const [state, setState] = useState({ status: 'verifying', title: 'Đang xác thực giao dịch...', message: 'Vui lòng chờ trong giây lát.', txnRef: '', amount: null });

    useEffect(() => {
        document.title = 'Kết quả thanh toán — HK COMPUTER';
    }, []);

    useEffect(() => {
        let cancelled = false;
        const paramsObj = {};
        for (const [k, v] of searchParams.entries()) {
            paramsObj[k] = v;
        }
        const txnRef = paramsObj.vnp_TxnRef || paramsObj.orderId || '';
        const rawAmount = paramsObj.vnp_Amount ? Number(paramsObj.vnp_Amount) / 100 : null;
        const responseCode = paramsObj.vnp_ResponseCode;

        if (!Object.keys(paramsObj).length) {
            setState({
                status: 'error',
                title: 'Không tìm thấy thông tin giao dịch',
                message: 'Đường dẫn không chứa tham số thanh toán hợp lệ.',
                txnRef: '',
                amount: null
            });
            return undefined;
        }

        (async () => {
            try {
                const res = await api.post(CONFIG.ENDPOINTS.PAYMENT.VERIFY, { params: paramsObj });
                if (cancelled) return;
                const ok = res === true || res?.success === true || String(res?.status || '').toUpperCase() === 'SUCCESS';
                setState({
                    status: ok ? 'success' : 'error',
                    title: ok ? 'Thanh toán thành công' : 'Thanh toán chưa hoàn tất',
                    message: ok
                        ? 'Đơn hàng của bạn đã được xác nhận và kích hoạt bảo hành điện tử.'
                        : (res?.message || `Giao dịch chưa được xác nhận hợp lệ (mã phản hồi: ${responseCode || 'không xác định'}).`),
                    txnRef,
                    amount: rawAmount
                });
            } catch (err) {
                if (cancelled) return;
                setState({
                    status: 'error',
                    title: 'Không thể xác thực giao dịch',
                    message: err.message || 'Hệ thống chưa xác thực được chữ ký giao dịch từ cổng thanh toán. Vui lòng kiểm tra trạng thái trong Đơn hàng của tôi.',
                    txnRef,
                    amount: rawAmount
                });
            }
        })();

        return () => { cancelled = true; };
    }, [searchParams]);

    return (
        <div className="result-wrap">
                <div className="result-card">
                    <div
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: '50%',
                            margin: '0 auto 16px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 26,
                            fontWeight: 800,
                            background: state.status === 'success'
                                ? 'var(--pastel-green)'
                                : state.status === 'error'
                                    ? 'var(--pastel-red)'
                                    : 'var(--pastel-blue)',
                            color: state.status === 'success'
                                ? 'var(--pastel-green-text)'
                                : state.status === 'error'
                                    ? 'var(--pastel-red-text)'
                                    : 'var(--pastel-blue-text)'
                        }}
                    >
                        {state.status === 'success' ? '✓' : state.status === 'error' ? '!' : '…'}
                    </div>
                    <h1 style={{ fontSize: 'var(--text-xl)', marginBottom: 8 }}>{state.title}</h1>
                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 20 }}>
                        {state.message}
                    </p>

                    {(state.txnRef || state.amount != null) && (
                        <div style={{
                            background: 'var(--surface-subtle)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-md)',
                            padding: '12px 16px',
                            marginBottom: 20,
                            textAlign: 'left',
                            fontSize: 'var(--text-xs)'
                        }}>
                            {state.txnRef && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>Mã giao dịch</span>
                                    <strong className="tabular-nums">{state.txnRef}</strong>
                                </div>
                            )}
                            {state.amount != null && Number.isFinite(state.amount) && (
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>Số tiền</span>
                                    <strong className="tabular-nums">{formatPrice(state.amount)}</strong>
                                </div>
                            )}
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <Link to={CONFIG.ROUTES.ORDERS} className="btn btn-primary btn-sm">
                            Xem đơn hàng của tôi
                        </Link>
                        <Link to={CONFIG.ROUTES.HOME} className="btn btn-secondary btn-sm">
                            Về trang chủ
                        </Link>
                    </div>
                </div>
            </div>
    );
}
