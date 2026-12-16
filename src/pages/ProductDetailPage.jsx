import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Cpu, CreditCard, MessageSquare, Share2, ShieldCheck, ShoppingCart, Trash2, Wrench, X, ZoomIn } from 'lucide-react';
import { api } from '../lib/api.js';
import { CONFIG, STORE_INFO, buildProductPath, parseProductRouteParams } from '../lib/config.js';
import { clearChatProductContext, openChatWithProduct, setChatProductContext } from '../lib/chat-markdown.js';
import { triggerFlyToCart } from '../lib/fly-to-cart.js';
import { buildShareableProductUrl, updateProductMetaTags } from '../lib/product-share.js';
import { toast } from '../lib/toast.js';
import { formatDate, formatPrice, formatStockStatus, resolveMediaUrl, resolveProductInStock } from '../lib/utils.js';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useCart } from '../features/cart/CartContext.jsx';
import { useTilt3D } from '../hooks/useTilt3D.js';
import { Pagination } from '../components/ui/Pagination.jsx';

const MAX_ORDER_QTY = 10;
const FALLBACK_IMG = 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=600&q=80';
const DEFAULT_SPEC_LABELS = ['Vi xử lý (CPU)', 'Bộ nhớ RAM', 'Ổ cứng lưu trữ', 'Card đồ họa (VGA)', 'Màn hình', 'Pin & Nguồn', 'Kết nối & Khác'];

export function ProductDetailPage() {
    const { slug: routeSlug } = useParams();
    const location = useLocation();
    const { user, isAdmin } = useAuth();
    const { addItem, buyNow } = useCart();

    const parsed = parseProductRouteParams(location);
    const slugParam = routeSlug || parsed.slug;
    const idParam = parsed.id;

    const [product, setProduct] = useState(null);
    const [inStock, setInStock] = useState(false);
    const [gallery, setGallery] = useState([]);
    const [galleryIdx, setGalleryIdx] = useState(0);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [qty, setQty] = useState(1);
    const mainImgRef = useRef(null);
    const { ref: stageTiltRef, tiltProps: stageTiltProps } = useTilt3D({ maxTilt: 5.5 });
    const [shareCopied, setShareCopied] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [accessories, setAccessories] = useState([]);
    const [reviews, setReviews] = useState([]);
    const [reviewTotal, setReviewTotal] = useState(0);
    const [reviewPage, setReviewPage] = useState(0);
    const [reviewTotalPages, setReviewTotalPages] = useState(0);

    const loadReviews = useCallback(async (pid, pageNo = 0) => {
        try {
            const data = await api.get(CONFIG.ENDPOINTS.REVIEW.LIST_BY_PRODUCT(pid), { page: pageNo, size: 5 });
            setReviews(data?.content || []);
            setReviewTotal(data?.totalElements || (data?.content || []).length);
            setReviewTotalPages(data?.totalPages || 0);
            setReviewPage(pageNo);
        } catch (_) {}
    }, []);

    const loadDetail = useCallback(async (isCancelled = () => false) => {
        if (!idParam && !slugParam) {
            setError('Thiếu thông tin sản phẩm.');
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            // Start accessories in parallel (independent of product id)
            const accessoriesPromise = api.get(CONFIG.ENDPOINTS.PRODUCTS.CATALOG, { group_type: 'ACCESSORY', in_stock_only: true, page_no: 0, page_size: 5 })
                .catch(() => null);

            let prod;
            let inv = null;
            if (idParam) {
                const [pRes, invRes] = await Promise.all([
                    api.get(CONFIG.ENDPOINTS.PRODUCTS.DETAIL(idParam)),
                    api.get(CONFIG.ENDPOINTS.INVENTORY.USER_DETAIL(idParam)).catch(() => null)
                ]);
                prod = pRes;
                inv = invRes;
            } else {
                prod = await api.get(CONFIG.ENDPOINTS.PRODUCTS.DETAIL_BY_SLUG(slugParam));
            }
            if (isCancelled()) return;

            setProduct(prod);
            setInStock(resolveProductInStock(prod, inv));
            const imgs = [...new Set((Array.isArray(prod.images) ? prod.images : [prod.image]).map(resolveMediaUrl).filter(Boolean))];
            setGallery(imgs.length ? imgs : [FALLBACK_IMG]);
            setGalleryIdx(0);
            setQty(1);
            setLoading(false);

            const shareUrl = buildShareableProductUrl(prod);
            updateProductMetaTags(prod, shareUrl);
            setChatProductContext({ id: prod.id, name: prod.nameProduct });

            if (!idParam && prod.id) {
                api.get(CONFIG.ENDPOINTS.INVENTORY.USER_DETAIL(prod.id))
                    .then((invRes) => {
                        if (!isCancelled() && invRes) setInStock(resolveProductInStock(prod, invRes));
                    })
                    .catch(() => {});
            }

            accessoriesPromise.then((res) => {
                if (!isCancelled()) {
                    setAccessories((res?.content || []).filter((a) => Number(a.id) !== Number(prod.id)).slice(0, 4));
                }
            });

            loadReviews(prod.id, 0);
        } catch (err) {
            if (!isCancelled()) {
                setError(err.message || 'Không thể tải thông tin sản phẩm lúc này.');
                setLoading(false);
            }
        }
    }, [idParam, slugParam, loadReviews]);

    useEffect(() => {
        let cancelled = false;
        loadDetail(() => cancelled);
        return () => {
            cancelled = true;
            clearChatProductContext();
        };
    }, [loadDetail]);

    useEffect(() => {
        if (!lightboxOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setLightboxOpen(false);
            else if (e.key === 'ArrowRight' && gallery.length > 1) setGalleryIdx((i) => (i + 1) % gallery.length);
            else if (e.key === 'ArrowLeft' && gallery.length > 1) setGalleryIdx((i) => (i - 1 + gallery.length) % gallery.length);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [lightboxOpen, gallery.length]);

    const handleShare = async () => {
        if (!product) return;
        const shareUrl = buildShareableProductUrl(product);
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({ title: product.nameProduct, url: shareUrl });
                return;
            } catch (err) {
                if (err?.name === 'AbortError') return;
            }
        }
        try {
            await navigator.clipboard.writeText(shareUrl);
            setShareCopied(true);
            setTimeout(() => setShareCopied(false), 2000);
            toast.success('Đã sao chép đường dẫn sản phẩm!');
        } catch (_) {
            window.prompt('Sao chép đường dẫn sản phẩm:', shareUrl);
        }
    };

    const handleDeleteReview = async (reviewId, asAdmin) => {
        const ok = await toast.confirm({
            title: asAdmin ? 'Xóa bình luận vi phạm?' : 'Xóa đánh giá của bạn?',
            message: asAdmin
                ? 'Thao tác quản trị sẽ xóa vĩnh viễn bình luận này khỏi sản phẩm.'
                : 'Đánh giá này sẽ được gỡ khỏi trang sản phẩm.',
            confirmText: asAdmin ? 'Xóa vĩnh viễn' : 'Xóa đánh giá',
            danger: true
        });
        if (!ok) return;
        try {
            await api.delete(asAdmin ? CONFIG.ENDPOINTS.REVIEW.ADMIN_DELETE(reviewId) : CONFIG.ENDPOINTS.REVIEW.DELETE_MINE(reviewId));
            toast.success('Đã xóa đánh giá.');
            loadReviews(product.id, 0);
        } catch (err) {
            toast.error(err.message || 'Không thể xóa đánh giá.');
        }
    };

    const specRows = (product?.specs ? String(product.specs).split(/[|,;\n]+/).map((s) => s.trim()).filter(Boolean) : []).map((part, idx, arr) => {
        const colonIdx = part.indexOf(':');
        if (colonIdx > 0 && colonIdx < 28) {
            return { k: part.slice(0, colonIdx).trim(), v: part.slice(colonIdx + 1).trim() };
        }
        return { k: arr.length > 1 ? (DEFAULT_SPEC_LABELS[idx] || `Thông số #${idx + 1}`) : 'Cấu hình tiêu chuẩn', v: part };
    });

    const cartPayload = product ? {
        id: product.id,
        name: product.nameProduct,
        price: product.price,
        image: gallery[galleryIdx] || product.image
    } : null;

    const handleAddToCart = async (event) => {
        if (!cartPayload) return;
        const triggerEl = event?.currentTarget;
        const ok = await addItem(cartPayload, qty);
        if (ok) {
            triggerFlyToCart(mainImgRef.current || triggerEl, cartPayload.image);
        }
    };

    const avgRating = (product?.avgRating != null && Number(product.reviewCount || 0) > 0)
        ? Number(product.avgRating).toFixed(1)
        : (reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null);

    return (
        <main className="container">
            <nav className="breadcrumb-bar" aria-label="Breadcrumb">
                <div className="breadcrumb-left">
                    <Link to="/">Trang chủ</Link>
                    <span>/</span>
                    <Link to="/#catalog">Danh mục sản phẩm</Link>
                    <span>/</span>
                    <span>{product?.nameProduct || 'Chi tiết sản phẩm'}</span>
                </div>
                {product && (
                    <div className="breadcrumb-right">
                        <span className="badge">SKU: #HK-{product.id}</span>
                        <span style={{ color: inStock ? 'var(--brand-blue)' : 'var(--pastel-red-text)', fontWeight: 600 }}>
                            ● {formatStockStatus(inStock)}
                        </span>
                    </div>
                )}
            </nav>

            {loading ? (
                <div className="card" style={{ textAlign: 'center', padding: '56px 24px', margin: '20px 0 40px' }}>
                    <p style={{ color: 'var(--text-secondary)' }}>Đang tải thông tin sản phẩm...</p>
                </div>
            ) : error || !product ? (
                <div className="card" style={{ padding: 40, textAlign: 'center', marginTop: 24 }}>
                    <p className="text-danger" style={{ fontWeight: 600, marginBottom: 8 }}>{error || 'Không tìm thấy sản phẩm.'}</p>
                    <button type="button" className="btn btn-primary btn-sm" onClick={loadDetail}>Tải lại</button>
                </div>
            ) : (
                <>
                    <div className="product-detail-grid">
                        {/* Left Column */}
                        <div className="detail-media-col">
                            <div ref={stageTiltRef} {...stageTiltProps} className="detail-image-card has-3d-stage">
                                {gallery.length > 1 && (
                                    <button type="button" className="gallery-arrow gallery-prev" aria-label="Ảnh trước" onClick={() => setGalleryIdx((i) => (i - 1 + gallery.length) % gallery.length)}>‹</button>
                                )}
                                <img
                                    key={gallery[galleryIdx] || FALLBACK_IMG}
                                    ref={mainImgRef}
                                    className="detail-stage-img"
                                    src={gallery[galleryIdx] || FALLBACK_IMG}
                                    alt={product.nameProduct}
                                    onClick={() => setLightboxOpen(true)}
                                />
                                <span className="card-3d-glare" aria-hidden="true" />
                                <button
                                    type="button"
                                    className="detail-zoom-btn"
                                    aria-label="Phóng to ảnh sản phẩm"
                                    onClick={() => setLightboxOpen(true)}
                                >
                                    <ZoomIn size={14} aria-hidden="true" />
                                    <span>Phóng to</span>
                                </button>
                                {gallery.length > 1 && (
                                    <button type="button" className="gallery-arrow gallery-next" aria-label="Ảnh tiếp theo" onClick={() => setGalleryIdx((i) => (i + 1) % gallery.length)}>›</button>
                                )}
                            </div>

                            {gallery.length > 1 && (
                                <div className="product-gallery-thumbnails" aria-label="Ảnh sản phẩm">
                                    {gallery.map((imgUrl, idx) => (
                                        <button
                                            key={imgUrl}
                                            type="button"
                                            className={`gallery-thumbnail ${idx === galleryIdx ? 'active' : ''}`}
                                            aria-label={`Xem ảnh ${idx + 1}`}
                                            onClick={() => setGalleryIdx(idx)}
                                        >
                                            <img src={imgUrl} alt="" loading="lazy" />
                                        </button>
                                    ))}
                                </div>
                            )}

                            <div className="media-highlights">
                                <div className="media-highlight-item">
                                    <span className="media-highlight-icon"><ShieldCheck size={16} /></span>
                                    <span>Bảo hành điện tử {product.warrantyMonths || 24} tháng</span>
                                </div>
                                <div className="media-highlight-item">
                                    <span className="media-highlight-icon"><CreditCard size={16} /></span>
                                    <span>Chuyển khoản VietQR &amp; thẻ ATM</span>
                                </div>
                                <div className="media-highlight-item">
                                    <span className="media-highlight-icon"><Wrench size={16} /></span>
                                    <span>Hỗ trợ cài đặt &amp; nâng cấp</span>
                                </div>
                            </div>

                            {specRows.length > 0 && (
                                <div className="specs-box">
                                    <details open>
                                        <summary className="specs-header">
                                            <Cpu size={15} />
                                            <span>Bảng thông số kỹ thuật</span>
                                        </summary>
                                        <table className="spec-table">
                                            <tbody>
                                                {specRows.map((row, idx) => (
                                                    <tr key={idx}>
                                                        <td className="spec-key">{row.k}</td>
                                                        <td className="spec-val">{row.v}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </details>
                                </div>
                            )}

                            {product.description && (
                                <div className="card" style={{ padding: 20 }}>
                                    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>Mô tả &amp; Đánh giá chi tiết</div>
                                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.65, margin: 0 }}>{product.description}</p>
                                </div>
                            )}
                        </div>

                        {/* Right Buy Box */}
                        <div className="card detail-buy-card">
                            <div className="detail-meta-row">
                                <span className="badge badge-info">SKU #{product.id}</span>
                                <span className={`badge ${inStock ? 'badge-success' : 'badge-danger'}`}>{formatStockStatus(inStock)}</span>
                                <button type="button" className="share-btn-compact" onClick={handleShare}>
                                    <Share2 size={13} />
                                    <span>{shareCopied ? 'Đã chép link' : 'Chia sẻ'}</span>
                                </button>
                            </div>

                            <div>
                                <h1 className="detail-title">{product.nameProduct}</h1>
                                {product.specs && <div className="mono-spec" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>{product.specs}</div>}
                            </div>

                            <div className="price-banner">
                                <div>
                                    <div className="price-main tabular-nums">{formatPrice(product.price)}</div>
                                    <div className="price-sub">Đã bao gồm VAT 10% · Xuất hóa đơn điện tử</div>
                                </div>
                                <span className="badge badge-success">Chính hãng 100%</span>
                            </div>

                            <div className="perks-box">
                                <div className="perks-box-title">Quyền lợi &amp; Dịch vụ kỹ thuật tại HK COMPUTER</div>
                                <ul className="perks-list">
                                    <li><span className="perks-check">✓</span><span>Kích hoạt <b>bảo hành điện tử chính hãng 12–36 tháng</b> theo mã đơn hàng</span></li>
                                    <li><span className="perks-check">✓</span><span><b>Miễn phí công lắp đặt</b> khi nâng cấp thêm RAM hoặc SSD NVMe tại showroom</span></li>
                                    <li><span className="perks-check">✓</span><span><b>Kiểm tra &amp; chẩn đoán lỗi miễn phí</b>, hỗ trợ đặt lịch sửa chữa tại cửa hàng hoặc tận nơi</span></li>
                                </ul>
                            </div>

                            <div className="buy-actions-section">
                                {inStock ? (
                                    <>
                                        <div className="qty-row">
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                                <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>Số lượng:</span>
                                                <div className="qty-control">
                                                    <button type="button" aria-label="Giảm số lượng" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        max={MAX_ORDER_QTY}
                                                        value={qty}
                                                        onChange={(e) => setQty(Math.max(1, Math.min(MAX_ORDER_QTY, parseInt(e.target.value, 10) || 1)))}
                                                    />
                                                    <button type="button" aria-label="Tăng số lượng" onClick={() => setQty((q) => Math.min(MAX_ORDER_QTY, q + 1))}>+</button>
                                                </div>
                                            </div>
                                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-blue)', fontWeight: 600 }}>Sẵn hàng tại showroom</span>
                                        </div>

                                        <div className="cta-btn-row">
                                            <button type="button" className="btn btn-cart-outline btn-lg" onClick={handleAddToCart}>
                                                <ShoppingCart size={17} />
                                                <span>Thêm vào giỏ</span>
                                            </button>
                                            <button type="button" className="btn btn-primary btn-lg" onClick={() => buyNow(cartPayload, qty)}>
                                                <span>Mua ngay</span>
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="out-of-stock-notice">
                                        Sản phẩm hiện tạm hết hàng tại showroom. Bạn vẫn có thể xem bảng thông số kỹ thuật hoặc hỏi trợ lý AI để được gợi ý mẫu tương đương.
                                    </div>
                                )}

                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{ width: '100%', justifyContent: 'center', gap: 8, borderColor: 'var(--brand-blue)', color: 'var(--brand-blue)', fontWeight: 600 }}
                                    onClick={() => openChatWithProduct({ id: product.id, name: product.nameProduct })}
                                >
                                    <MessageSquare size={15} />
                                    <span>Hỏi AI tư vấn về sản phẩm này</span>
                                </button>
                            </div>

                            <div className="showroom-stock-box">
                                <div className="showroom-stock-title">Thông tin showroom</div>
                                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{STORE_INFO.name}</div>
                                <div style={{ marginTop: 4 }}>{STORE_INFO.address}</div>
                                <div style={{ marginTop: 8, color: inStock ? 'var(--brand-blue)' : 'var(--text-muted)', fontWeight: 700 }}>
                                    {inStock ? 'Còn hàng tại showroom' : 'Tạm hết hàng'}
                                </div>
                                <div style={{ marginTop: 4 }}>{STORE_INFO.hours} · {STORE_INFO.hotline}</div>
                            </div>

                            <div className="buy-footer-hotline">
                                <span>Tư vấn kỹ thuật: <strong style={{ color: 'var(--text-primary)' }}>{CONFIG.HOTLINE}</strong></span>
                                <Link to={CONFIG.ROUTES.WARRANTY} style={{ color: 'var(--brand-blue)', fontWeight: 600 }}>Tra cứu phiếu bảo hành →</Link>
                            </div>
                        </div>
                    </div>

                    {/* Accessory Cross-sell */}
                    {accessories.length > 0 && (
                        <section className="card" style={{ padding: 20, marginBottom: 28 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                                <div>
                                    <h2 style={{ fontSize: 'var(--text-lg)', margin: '0 0 2px' }}>Phụ kiện gợi ý mua kèm</h2>
                                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: 0 }}>Nâng cấp trải nghiệm làm việc &amp; giải trí với phụ kiện chính hãng tại showroom</p>
                                </div>
                                <Link to="/#catalog" className="btn btn-secondary btn-sm">Xem tất cả phụ kiện →</Link>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
                                {accessories.map((a) => {
                                    const accHref = buildProductPath(a);
                                    const accInStock = resolveProductInStock(a);
                                    return (
                                        <div key={a.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8, background: 'var(--surface)' }}>
                                            <Link to={accHref} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                <img src={resolveMediaUrl(a.image || a.images?.[0]) || FALLBACK_IMG} alt={a.nameProduct} style={{ width: 54, height: 54, objectFit: 'contain', flexShrink: 0 }} />
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>{a.nameProduct}</div>
                                                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--price-red)', marginTop: 2 }} className="tabular-nums">{formatPrice(a.price)}</div>
                                                </div>
                                            </Link>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                                                <span style={{ fontSize: 11, color: accInStock ? 'var(--brand-blue)' : 'var(--text-muted)', fontWeight: 600 }}>{formatStockStatus(accInStock)}</span>
                                                <Link to={accHref} className="btn btn-secondary btn-sm" style={{ height: 28, fontSize: 11.5 }}>Xem chi tiết →</Link>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    {/* Reviews Section */}
                    <section className="review-card">
                        <div className="review-header">
                            <h2 style={{ fontSize: 'var(--text-xl)', margin: 0 }}>Đánh giá từ khách hàng</h2>
                            <div className="review-summary-pill tabular-nums">
                                {avgRating ? (
                                    <><span className="review-stars">★</span> {avgRating} / 5 ({reviewTotal} đánh giá)</>
                                ) : 'Chưa có đánh giá'}
                            </div>
                        </div>

                        {reviews.length === 0 ? (
                            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>Chưa có đánh giá nào cho sản phẩm này.</p>
                        ) : reviews.map((r) => {
                            const senderName = (r.reviewerName || 'Khách hàng').trim();
                            const initial = senderName.charAt(0).toUpperCase() || 'K';
                            const isOwn = Boolean(user?.id != null && r.accountId != null && Number(user.id) === Number(r.accountId));
                            return (
                                <div className="review-item" key={r.id}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <span style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--brand-blue-soft)', color: 'var(--brand-blue)', border: '1px solid var(--brand-blue)', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                {initial}
                                            </span>
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                    <strong style={{ fontSize: 13.5 }}>{senderName}</strong>
                                                    <span className="badge badge-success">Đã mua hàng</span>
                                                    {isOwn && <span className="badge badge-info">Của bạn</span>}
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                                                    <span className="review-stars">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                                                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }} className="tabular-nums">{formatDate(r.createdAt)}</span>
                                                </div>
                                            </div>
                                        </div>

                                        {(isOwn || isAdmin) && (
                                            <button
                                                type="button"
                                                className="btn-icon is-danger"
                                                aria-label="Xóa đánh giá"
                                                onClick={() => handleDeleteReview(r.id, !isOwn && isAdmin)}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                    </div>
                                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', margin: 0, lineHeight: 1.55, paddingLeft: 42 }}>
                                        {r.comment || 'Không có bình luận'}
                                    </p>
                                </div>
                            );
                        })}

                        <Pagination page={reviewPage} totalPages={reviewTotalPages} onChange={(p) => loadReviews(product.id, p)} />
                    </section>

                    {/* Mobile Sticky Buy Bar */}
                    {inStock && (
                        <div className="mobile-sticky-buy">
                            <div className="mobile-sticky-price">
                                <span>Giá bán</span>
                                <strong className="tabular-nums">{formatPrice(product.price)}</strong>
                            </div>
                            <button type="button" className="btn btn-cart-outline" onClick={handleAddToCart}>Giỏ hàng</button>
                            <button type="button" className="btn btn-primary" onClick={() => buyNow(cartPayload, qty)}>Mua ngay</button>
                        </div>
                    )}

                    {/* Product Image Zoom Lightbox */}
                    {lightboxOpen && (
                        <div
                            className="modal-backdrop active detail-lightbox-backdrop"
                            role="dialog"
                            aria-modal="true"
                            aria-label={`Phóng to ảnh ${product.nameProduct}`}
                            onClick={(e) => {
                                if (e.target === e.currentTarget) setLightboxOpen(false);
                            }}
                        >
                            <div className="modal-box detail-lightbox-box">
                                <div className="detail-lightbox-head">
                                    <span className="detail-lightbox-title">{product.nameProduct}</span>
                                    <button
                                        type="button"
                                        className="modal-close-btn"
                                        aria-label="Đóng xem ảnh"
                                        onClick={() => setLightboxOpen(false)}
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                                <div className="detail-lightbox-stage">
                                    {gallery.length > 1 && (
                                        <button
                                            type="button"
                                            className="gallery-arrow gallery-prev"
                                            aria-label="Ảnh trước"
                                            onClick={() => setGalleryIdx((i) => (i - 1 + gallery.length) % gallery.length)}
                                        >
                                            <ChevronLeft size={20} />
                                        </button>
                                    )}
                                    <img
                                        key={`lb-${gallery[galleryIdx] || FALLBACK_IMG}`}
                                        className="detail-stage-img"
                                        src={gallery[galleryIdx] || FALLBACK_IMG}
                                        alt={product.nameProduct}
                                    />
                                    {gallery.length > 1 && (
                                        <button
                                            type="button"
                                            className="gallery-arrow gallery-next"
                                            aria-label="Ảnh tiếp theo"
                                            onClick={() => setGalleryIdx((i) => (i + 1) % gallery.length)}
                                        >
                                            <ChevronRight size={20} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </main>
    );
}
