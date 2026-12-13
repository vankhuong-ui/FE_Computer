import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { CONFIG } from '../lib/config.js';
import { MAX_REVIEW_LENGTH, checkReviewCommentClient } from '../lib/review-moderation.js';
import { toast } from '../lib/toast.js';
import { useAuth } from '../features/auth/AuthContext.jsx';

export function ReviewPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { requireAuth } = useAuth();

    const params = new URLSearchParams(location.search);
    const orderId = Number(params.get('orderId'));
    const productId = Number(params.get('productId'));

    const [productMeta, setProductMeta] = useState('Đang tải thông tin sản phẩm...');
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState('');
    const [modError, setModError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = 'Đánh giá sản phẩm — HK COMPUTER';
        if (!requireAuth()) return;
        if (!orderId || !productId) {
            toast.error('Thiếu thông tin đơn hàng hoặc sản phẩm.');
            setProductMeta('Thiếu thông tin đơn hàng hoặc sản phẩm.');
            return;
        }
        api.get(CONFIG.ENDPOINTS.PRODUCTS.DETAIL(productId))
            .then((prod) => setProductMeta(`Đơn hàng #${orderId} — ${prod.nameProduct}`))
            .catch(() => setProductMeta(`Đơn hàng #${orderId} — Sản phẩm #${productId}`));
    }, [orderId, productId, requireAuth]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const clean = comment.trim();
        const check = checkReviewCommentClient(clean);
        if (!check.valid) {
            setModError(check.message);
            return;
        }
        setModError('');
        setSubmitting(true);
        try {
            await api.post(CONFIG.ENDPOINTS.REVIEW.CREATE, {
                orderId,
                productId,
                rating,
                comment: clean
            });
            toast.success('Cảm ơn bạn đã gửi đánh giá!');
            navigate(CONFIG.ROUTES.ORDERS);
        } catch (err) {
            const msg = err.message || 'Không thể gửi đánh giá.';
            setModError(msg);
            toast.error(msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="review-container">
            <div className="card">
                <h1 style={{ fontSize: 'var(--text-xl)', marginBottom: 6 }}>Đánh giá sản phẩm đã mua</h1>
                <p style={{ fontSize: 'var(--text-xs)', marginBottom: 20 }}>{productMeta}</p>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">Mức độ hài lòng</label>
                        <div className="star-picker" role="radiogroup" aria-label="Chọn số sao">
                            {[1, 2, 3, 4, 5].map((val) => (
                                <button
                                    key={val}
                                    type="button"
                                    className={`star-btn ${val <= rating ? 'active' : ''}`}
                                    aria-label={`${val} sao`}
                                    onClick={() => setRating(val)}
                                >
                                    ★
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="form-group">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <label className="form-label" htmlFor="comment" style={{ marginBottom: 0 }}>Nhận xét thực tế của bạn</label>
                            <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                {comment.length} / {MAX_REVIEW_LENGTH}
                            </span>
                        </div>
                        <textarea
                            id="comment"
                            className="textarea"
                            rows={4}
                            maxLength={MAX_REVIEW_LENGTH}
                            placeholder="Chia sẻ cảm nhận về hiệu năng, màn hình, pin, độ hoàn thiện hoặc dịch vụ giao nhận..."
                            style={{ marginTop: 6, borderColor: modError ? 'var(--pastel-red-text)' : undefined }}
                            value={comment}
                            onChange={(e) => {
                                setComment(e.target.value);
                                if (modError) setModError('');
                            }}
                            required
                        />
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                            Vui lòng đánh giá trung thực dựa trên trải nghiệm sử dụng và giữ ngôn từ văn minh, lịch sự (không chèn link ngoài hoặc từ ngữ xúc phạm).
                        </div>
                        {modError && (
                            <div role="alert" style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, background: 'var(--pastel-red)', border: '1px solid var(--pastel-red-text)', color: 'var(--pastel-red-text)', fontSize: 12.5 }}>
                                {modError}
                            </div>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: 10 }}>
                        <Link to={CONFIG.ROUTES.ORDERS} className="btn btn-secondary" style={{ flex: 1 }}>Quay lại đơn hàng</Link>
                        <button type="submit" disabled={submitting} className="btn btn-primary" style={{ flex: 1.4 }}>
                            {submitting ? 'Đang kiểm duyệt & gửi...' : 'Gửi đánh giá'}
                        </button>
                    </div>
                </form>
            </div>
        </main>
    );
}
