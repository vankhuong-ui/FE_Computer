import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { api } from '../../lib/api.js';
import { slugifyVietnamese } from '../../lib/catalog-helpers.js';
import { CONFIG, buildProductPath } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { formatDateTime, formatPrice, resolveMediaUrl } from '../../lib/utils.js';

export default function AdminProductsPage() {
    const [activeTab, setActiveTab] = useState('products');

    // Meta dropdowns
    const [categories, setCategories] = useState([]);
    const [brands, setBrands] = useState([]);
    const [dropdownsLoaded, setDropdownsLoaded] = useState(false);

    // Products list state
    const [products, setProducts] = useState([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [filterGroup, setFilterGroup] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterBrand, setFilterBrand] = useState('');
    const [filterReviewStatus, setFilterReviewStatus] = useState('');
    const [filterKeyword, setFilterKeyword] = useState('');

    // Reviews list state
    const [reviews, setReviews] = useState([]);
    const [reviewsPage, setReviewsPage] = useState(0);
    const [reviewsTotalPages, setReviewsTotalPages] = useState(1);
    const [loadingReviews, setLoadingReviews] = useState(false);
    const [selectedReviewProduct, setSelectedReviewProduct] = useState(null);
    const [filterReviewStars, setFilterReviewStars] = useState('');
    const [filterReviewKeyword, setFilterReviewKeyword] = useState('');

    // Product form modal
    const [modalOpen, setModalOpen] = useState(false);
    const [editId, setEditId] = useState(null);
    const [nameProduct, setNameProduct] = useState('');
    const [price, setPrice] = useState('');
    const [warrantyMonths, setWarrantyMonths] = useState('24');
    const [initialStock, setInitialStock] = useState('10');
    const [categoriesId, setCategoriesId] = useState('');
    const [brandsId, setBrandsId] = useState('');
    const [specs, setSpecs] = useState('');
    const [description, setDescription] = useState('');
    const [galleryImages, setGalleryImages] = useState([]);
    const [extUrl, setExtUrl] = useState('');
    const [uploading, setUploading] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileInputRef = useRef(null);

    // Excel import modal
    const [excelModalOpen, setExcelModalOpen] = useState(false);
    const [excelFile, setExcelFile] = useState(null);
    const [importingExcel, setImportingExcel] = useState(false);
    const [excelResult, setExcelResult] = useState(null);

    useEffect(() => {
        document.title = 'Quản lý Sản phẩm & Đánh giá — HK COMPUTER Admin';
    }, []);

    const loadMeta = useCallback(async () => {
        try {
            const [cats, brs] = await Promise.all([
                api.get(CONFIG.ENDPOINTS.CATEGORIES.LIST),
                api.get(CONFIG.ENDPOINTS.BRANDS.LIST)
            ]);
            setCategories(Array.isArray(cats) ? cats : []);
            setBrands(Array.isArray(brs) ? brs : []);
            setDropdownsLoaded(true);
        } catch (err) {
            setDropdownsLoaded(false);
            toast.error(err.message || 'Không tải được danh mục & thương hiệu.');
        }
    }, []);

    const loadProducts = useCallback(async (targetPage = 0) => {
        setLoadingProducts(true);
        try {
            const params = { page_no: targetPage, page_size: 10, sort_mode: 'newest' };
            if (filterGroup) params.group_type = filterGroup;
            if (filterCategory) params.category_id = filterCategory;
            if (filterBrand) params.brand_id = filterBrand;
            if (filterReviewStatus) params.review_filter = filterReviewStatus;
            if (filterKeyword.trim()) params.keyword = filterKeyword.trim();

            const data = await api.get(CONFIG.ENDPOINTS.PRODUCTS.CATALOG, params);
            setProducts(Array.isArray(data?.content) ? data.content : []);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách sản phẩm.');
        } finally {
            setLoadingProducts(false);
        }
    }, [filterGroup, filterCategory, filterBrand, filterReviewStatus, filterKeyword]);

    const loadReviews = useCallback(async (targetPage = 0) => {
        setLoadingReviews(true);
        try {
            const params = { page: targetPage, size: 15 };
            if (selectedReviewProduct?.id) params.productId = selectedReviewProduct.id;
            if (filterReviewStars === 'LOW_3') params.maxRating = 3;
            else if (filterReviewStars) params.rating = Number(filterReviewStars);
            if (filterReviewKeyword.trim()) params.keyword = filterReviewKeyword.trim();

            const data = await api.get(CONFIG.ENDPOINTS.REVIEW.ADMIN_LIST, params);
            setReviews(Array.isArray(data?.content) ? data.content : []);
            setReviewsPage(targetPage);
            setReviewsTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách bình luận.');
        } finally {
            setLoadingReviews(false);
        }
    }, [selectedReviewProduct, filterReviewStars, filterReviewKeyword]);

    useEffect(() => {
        loadMeta();
    }, [loadMeta]);

    useEffect(() => {
        const t = setTimeout(() => loadProducts(0), 180);
        return () => clearTimeout(t);
    }, [loadProducts]);

    useEffect(() => {
        if (activeTab !== 'reviews') return undefined;
        const t = setTimeout(() => loadReviews(0), 180);
        return () => clearTimeout(t);
    }, [activeTab, loadReviews]);

    const openAddModal = () => {
        if (!dropdownsLoaded) {
            toast.error('Danh mục/thương hiệu chưa tải được. Hãy thử tải lại trước.');
            return;
        }
        if (!categories.length || !brands.length) {
            toast.warning('Cần tạo ít nhất một danh mục và một thương hiệu trước khi thêm sản phẩm.');
            return;
        }
        setEditId(null);
        setNameProduct('');
        setPrice('');
        setWarrantyMonths('24');
        setInitialStock('10');
        setCategoriesId(String(categories[0].id));
        setBrandsId(String(brands[0].id));
        setSpecs('');
        setDescription('');
        setGalleryImages([]);
        setExtUrl('');
        setModalOpen(true);
    };

    const openEditModal = async (prodId) => {
        if (!dropdownsLoaded) {
            toast.error('Danh mục/thương hiệu chưa tải được.');
            return;
        }
        try {
            const p = await api.get(CONFIG.ENDPOINTS.PRODUCTS.DETAIL(prodId));
            setEditId(p.id);
            setNameProduct(p.nameProduct || '');
            setPrice(String(p.price || 0));
            setWarrantyMonths(String(p.warrantyMonths || 24));
            setInitialStock(String(p.totalStock ?? 0));
            setCategoriesId(String(p.categoriesId || p.categories?.id || categories[0]?.id || ''));
            setBrandsId(String(p.brandsId || p.brands?.id || brands[0]?.id || ''));
            setSpecs(p.specs || '');
            setDescription(p.description || '');
            setGalleryImages(Array.isArray(p.images) && p.images.length ? [...p.images] : (p.image ? [p.image] : []));
            setExtUrl('');
            setModalOpen(true);
        } catch (err) {
            toast.error(err.message || 'Không thể tải chi tiết sản phẩm.');
        }
    };

    const handleUploadFiles = async (fileList) => {
        const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
        if (!files.length) return;
        const formData = new FormData();
        files.slice(0, 10).forEach((f) => formData.append('files', f));
        setUploading(true);
        try {
            const res = await api.upload(CONFIG.ENDPOINTS.MEDIA.UPLOAD, formData);
            const urls = Array.isArray(res) ? res : (Array.isArray(res?.urls) ? res.urls : []);
            const extracted = urls.map((u) => (typeof u === 'string' ? u : (u?.url || u?.path || ''))).filter(Boolean);
            if (!extracted.length) throw new Error('Máy chủ không trả về đường dẫn ảnh.');
            setGalleryImages((prev) => [...prev, ...extracted]);
            toast.success(`Đã tải lên ${extracted.length} ảnh thành công.`);
        } catch (err) {
            toast.error(err.message || 'Tải ảnh lên thất bại.');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleAddExtUrl = () => {
        const trimmed = extUrl.trim();
        if (!trimmed) return;
        setGalleryImages((prev) => [...prev, trimmed]);
        setExtUrl('');
    };

    const setAsCover = (idx) => {
        setGalleryImages((prev) => {
            const next = [...prev];
            const [picked] = next.splice(idx, 1);
            next.unshift(picked);
            return next;
        });
    };

    const removeImage = (idx) => {
        setGalleryImages((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        const name = nameProduct.trim();
        const numPrice = Number(price);
        if (!name || !Number.isFinite(numPrice) || numPrice < 1000) {
            toast.warning('Vui lòng nhập tên sản phẩm và giá bán hợp lệ (≥ 1.000đ).');
            return;
        }
        if (!galleryImages.length) {
            toast.warning('Vui lòng thêm ít nhất 1 hình ảnh sản phẩm.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                nameProduct: name,
                slug: slugifyVietnamese(name),
                price: numPrice,
                warrantyMonths: Number(warrantyMonths) || 24,
                categoriesId: Number(categoriesId),
                brandsId: Number(brandsId),
                image: galleryImages[0],
                images: galleryImages,
                specs: specs.trim(),
                description: description.trim(),
                initialStock: Math.max(0, Number(initialStock) || 0)
            };
            if (editId) {
                await api.put(CONFIG.ENDPOINTS.PRODUCTS.UPDATE(editId), payload);
                toast.success(`Đã cập nhật sản phẩm #${editId}.`);
            } else {
                await api.post(CONFIG.ENDPOINTS.PRODUCTS.CREATE, payload);
                toast.success('Đã tạo sản phẩm mới thành công!');
            }
            setModalOpen(false);
            loadProducts(page);
        } catch (err) {
            toast.error(err.message || 'Không thể lưu sản phẩm.');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteProduct = async (p) => {
        const ok = await toast.confirm({
            title: 'Xóa sản phẩm?',
            message: `Bạn có chắc muốn xóa sản phẩm "${p.nameProduct || `#${p.id}`}"? (Chỉ xóa được khi tồn kho = 0 và chưa phát sinh đơn hàng/đánh giá)`,
            confirmText: 'Xóa sản phẩm',
            danger: true
        });
        if (!ok) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.PRODUCTS.DELETE(p.id));
            toast.success('Đã xóa sản phẩm thành công.');
            loadProducts(page);
        } catch (err) {
            toast.error(err.message || 'Không thể xóa sản phẩm.');
        }
    };

    const handleDeleteReview = async (r) => {
        const sender = (r.reviewerName || 'khách hàng').trim();
        const ok = await toast.confirm({
            title: 'Xóa bình luận khách hàng?',
            message: `Xóa vĩnh viễn bình luận của "${sender}" khỏi sản phẩm?`,
            confirmText: 'Xóa vĩnh viễn',
            danger: true
        });
        if (!ok) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.REVIEW.ADMIN_DELETE(r.id));
            toast.success('Đã xóa bình luận.');
            loadReviews(reviewsPage);
            loadProducts(page);
        } catch (err) {
            toast.error(err.message || 'Không thể xóa bình luận.');
        }
    };

    const handleDownloadTemplate = async () => {
        try {
            await api.download(CONFIG.ENDPOINTS.PRODUCTS.EXCEL_TEMPLATE, {}, 'mau-nhap-san-pham-hkcomputer.xlsx');
            toast.success('Đã tải file Excel mẫu.');
        } catch (err) {
            toast.error(err.message || 'Không thể tải file mẫu.');
        }
    };

    const handleExportExcel = async () => {
        try {
            await api.download(CONFIG.ENDPOINTS.PRODUCTS.EXCEL_EXPORT, {}, 'danh-sach-san-pham-hkcomputer.xlsx');
            toast.success('Đã xuất file Excel sản phẩm.');
        } catch (err) {
            toast.error(err.message || 'Không thể xuất Excel.');
        }
    };

    const handleSubmitExcelImport = async (e) => {
        e.preventDefault();
        if (!excelFile) {
            toast.warning('Vui lòng chọn file .xlsx cần nhập.');
            return;
        }
        const fd = new FormData();
        fd.append('file', excelFile);
        setImportingExcel(true);
        setExcelResult(null);
        try {
            const res = await api.upload(CONFIG.ENDPOINTS.PRODUCTS.EXCEL_IMPORT, fd);
            setExcelResult(res);
            toast.success('Nhập dữ liệu Excel hoàn tất!');
            loadProducts(0);
        } catch (err) {
            toast.error(err.message || 'Nhập Excel thất bại.');
        } finally {
            setImportingExcel(false);
        }
    };

    return (
        <>
            <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Sản phẩm &amp; Đánh giá</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Quản lý danh mục sản phẩm, gallery ảnh, nhập/xuất Excel và kiểm duyệt đánh giá.</p>
                </div>
                {activeTab === 'products' && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={handleDownloadTemplate}>Tải mẫu Excel</button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={handleExportExcel}>Xuất Excel</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setExcelModalOpen(true); setExcelResult(null); }}>
                            Nhập Excel (.xlsx)
                        </button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>+ Thêm sản phẩm</button>
                    </div>
                )}
            </div>

            <div className="status-tabs" role="tablist" style={{ maxWidth: 420, marginBottom: 16 }}>
                <button
                    type="button"
                    role="tab"
                    className={`status-tab ${activeTab === 'products' ? 'active' : ''}`}
                    aria-selected={activeTab === 'products'}
                    onClick={() => setActiveTab('products')}
                >
                    Danh sách sản phẩm
                </button>
                <button
                    type="button"
                    role="tab"
                    className={`status-tab ${activeTab === 'reviews' ? 'active' : ''}`}
                    aria-selected={activeTab === 'reviews'}
                    onClick={() => setActiveTab('reviews')}
                >
                    Kiểm duyệt đánh giá
                </button>
            </div>

            {activeTab === 'products' ? (
                <>
                    <div className="prod-filter-bar">
                        <input
                            type="search"
                            className="input"
                            style={{ flex: 1, minWidth: 200 }}
                            placeholder="Tìm tên sản phẩm, CPU, RAM..."
                            value={filterKeyword}
                            onChange={(e) => setFilterKeyword(e.target.value)}
                        />
                        <select className="select" style={{ width: 'auto' }} value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}>
                            <option value="">Tất cả nhóm</option>
                            <option value="LAPTOP">Laptop</option>
                            <option value="PC">PC &amp; Màn hình</option>
                            <option value="ACCESSORY">Phụ kiện</option>
                        </select>
                        <select className="select" style={{ width: 'auto' }} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                            <option value="">Tất cả danh mục</option>
                            {categories.map((c) => <option key={c.id} value={c.id}>{c.nameCategories}</option>)}
                        </select>
                        <select className="select" style={{ width: 'auto' }} value={filterBrand} onChange={(e) => setFilterBrand(e.target.value)}>
                            <option value="">Tất cả thương hiệu</option>
                            {brands.map((b) => <option key={b.id} value={b.id}>{b.nameBrands}</option>)}
                        </select>
                        <select className="select" style={{ width: 'auto' }} value={filterReviewStatus} onChange={(e) => setFilterReviewStatus(e.target.value)}>
                            <option value="">Đánh giá: Tất cả</option>
                            <option value="HAS_REVIEWS">Có đánh giá</option>
                            <option value="LOW_RATING">Sao thấp (≤ 3★)</option>
                        </select>
                    </div>

                    <div className="table-container">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Sản phẩm</th>
                                    <th>Danh mục / Hãng</th>
                                    <th>Giá bán</th>
                                    <th>Tồn kho</th>
                                    <th>Đánh giá</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loadingProducts ? (
                                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Đang tải danh sách sản phẩm...</td></tr>
                                ) : !products.length ? (
                                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Không có sản phẩm nào phù hợp.</td></tr>
                                ) : products.map((p) => {
                                    const img = resolveMediaUrl(p.image || p.images?.[0]);
                                    const stock = Number(p.totalStock ?? 0);
                                    const revCount = Number(p.reviewCount ?? 0);
                                    const avgRating = Number(p.avgRating ?? p.averageRating ?? 0);
                                    return (
                                        <tr key={p.id}>
                                            <td className="tabular-nums">#{p.id}</td>
                                            <td>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                    {img && <img src={img} alt="" style={{ width: 44, height: 44, objectFit: 'contain', border: '1px solid var(--border)', borderRadius: 6, background: '#fff', padding: 2, flexShrink: 0 }} />}
                                                    <div style={{ minWidth: 0 }}>
                                                        <div style={{ fontWeight: 600 }}>{p.nameProduct}</div>
                                                        {p.specs && <div className="prod-spec-clamp">{p.specs}</div>}
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ fontSize: 12 }}>
                                                <div>{p.categoriesName || p.categoryName || p.categories?.nameCategories || '-'}</div>
                                                <div style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{p.brandsName || p.brandName || p.brands?.nameBrands || '-'}</div>
                                            </td>
                                            <td className="tabular-nums" style={{ fontWeight: 700, color: 'var(--price-red)' }}>{formatPrice(p.price)}</td>
                                            <td className="tabular-nums">
                                                <span className={`badge ${stock <= 0 ? 'badge-danger' : (stock <= 3 ? 'badge-warning' : 'badge-success')}`}>
                                                    {stock} máy
                                                </span>
                                            </td>
                                            <td>
                                                {revCount > 0 ? (
                                                    <button
                                                        type="button"
                                                        className="rating-filter-chip"
                                                        onClick={() => {
                                                            setSelectedReviewProduct({ id: p.id, name: p.nameProduct });
                                                            setActiveTab('reviews');
                                                        }}
                                                    >
                                                        ★ {avgRating.toFixed(1)} ({revCount})
                                                    </button>
                                                ) : (
                                                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Chưa có</span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="admin-action-icons">
                                                    <Link to={buildProductPath(p)} target="_blank" rel="noopener noreferrer" className="btn-icon" title="Xem trên cửa hàng" aria-label="Xem sản phẩm">
                                                        <Eye size={16} />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className="btn-icon"
                                                        title="Xem bình luận sản phẩm"
                                                        aria-label="Xem bình luận"
                                                        onClick={() => {
                                                            setSelectedReviewProduct({ id: p.id, name: p.nameProduct });
                                                            setActiveTab('reviews');
                                                        }}
                                                    >
                                                        <MessageSquare size={16} />
                                                    </button>
                                                    <button type="button" className="btn-icon" title="Chỉnh sửa sản phẩm" aria-label="Sửa sản phẩm" onClick={() => openEditModal(p.id)}>
                                                        <Pencil size={16} />
                                                    </button>
                                                    <button type="button" className="btn-icon is-danger" title="Xóa sản phẩm" aria-label="Xóa sản phẩm" onClick={() => handleDeleteProduct(p)}>
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <Pagination page={page} totalPages={totalPages} onChange={loadProducts} />
                </>
            ) : (
                <>
                    <div className="prod-filter-bar">
                        {selectedReviewProduct && (
                            <span className="review-product-pill">
                                <span>Đang lọc SP #{selectedReviewProduct.id}: {selectedReviewProduct.name}</span>
                                <button type="button" aria-label="Bỏ lọc sản phẩm" onClick={() => setSelectedReviewProduct(null)}>×</button>
                            </span>
                        )}
                        <input
                            type="search"
                            className="input"
                            style={{ flex: 1, minWidth: 200 }}
                            placeholder="Tìm nội dung bình luận, tên khách hàng..."
                            value={filterReviewKeyword}
                            onChange={(e) => setFilterReviewKeyword(e.target.value)}
                        />
                        <select className="select" style={{ width: 'auto' }} value={filterReviewStars} onChange={(e) => setFilterReviewStars(e.target.value)}>
                            <option value="">Tất cả số sao</option>
                            <option value="LOW_3">Đánh giá thấp (≤ 3★)</option>
                            <option value="5">5 sao</option>
                            <option value="4">4 sao</option>
                            <option value="3">3 sao</option>
                            <option value="2">2 sao</option>
                            <option value="1">1 sao</option>
                        </select>
                    </div>

                    <div className="table-container">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Sản phẩm</th>
                                    <th>Người đánh giá</th>
                                    <th>Số sao</th>
                                    <th>Nội dung</th>
                                    <th>Thời gian</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loadingReviews ? (
                                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>Đang tải danh sách bình luận...</td></tr>
                                ) : !reviews.length ? (
                                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32 }}>Không có bình luận nào khớp bộ lọc.</td></tr>
                                ) : reviews.map((r) => {
                                    const rating = Number(r.rating || 5);
                                    const sender = (r.reviewerName || 'Khách hàng').trim();
                                    const prodImg = resolveMediaUrl(r.productImage || '');
                                    const starCls = rating >= 4 ? 'badge-success' : (rating === 3 ? 'badge-warning' : 'badge-danger');
                                    return (
                                        <tr key={r.id}>
                                            <td>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    {prodImg && <img src={prodImg} alt="" style={{ width: 36, height: 36, objectFit: 'contain', border: '1px solid var(--border)', borderRadius: 6, background: '#fff', padding: 2 }} />}
                                                    <div>
                                                        <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.productName || `Sản phẩm #${r.productId}`}</div>
                                                        <div className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-muted)' }}>Mã SP #{r.productId}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{sender}</div>
                                                <div className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-muted)' }}>Đơn #{r.orderId || '-'}</div>
                                            </td>
                                            <td><span className={`badge ${starCls}`}>{'★'.repeat(rating)}{'☆'.repeat(5 - rating)} ({rating})</span></td>
                                            <td style={{ fontSize: 13, maxWidth: 360, whiteSpace: 'normal' }}>{r.comment || 'Không có nội dung'}</td>
                                            <td className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{r.createdAt ? formatDateTime(r.createdAt) : '-'}</td>
                                            <td>
                                                <div className="admin-action-icons">
                                                    <Link to={buildProductPath({ id: r.productId })} target="_blank" rel="noopener noreferrer" className="btn-icon" title="Mở trang sản phẩm">
                                                        <Eye size={16} />
                                                    </Link>
                                                    <button type="button" className="btn-icon is-danger" title="Xóa bình luận" onClick={() => handleDeleteReview(r)}>
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <Pagination page={reviewsPage} totalPages={reviewsTotalPages} onChange={loadReviews} />
                </>
            )}

            {/* Product Create / Edit Modal */}
            <div
                className={`modal-backdrop ${modalOpen ? 'active' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label={editId ? `Cập nhật sản phẩm #${editId}` : 'Thêm sản phẩm'}
                onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}
            >
                <div className="modal-box modal-box--lg">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>{editId ? `Cập nhật sản phẩm #${editId}` : 'Thêm sản phẩm'}</h3>
                        <button type="button" className="modal-close-btn" aria-label="Đóng" onClick={() => setModalOpen(false)}>×</button>
                    </div>
                    <form onSubmit={handleSaveProduct}>
                        <div className="form-group">
                            <label className="form-label" htmlFor="pName">Tên sản phẩm</label>
                            <input type="text" id="pName" className="input" required value={nameProduct} onChange={(e) => setNameProduct(e.target.value)} />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="pPrice">Giá bán (VNĐ)</label>
                                <input type="number" id="pPrice" className="input tabular-nums" required min={1000} value={price} onChange={(e) => setPrice(e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="pWarranty">Bảo hành (tháng)</label>
                                <select id="pWarranty" className="select" value={warrantyMonths} onChange={(e) => setWarrantyMonths(e.target.value)}>
                                    <option value="24">24 tháng</option>
                                    <option value="12">12 tháng</option>
                                    <option value="36">36 tháng</option>
                                    <option value="6">6 tháng</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="pStock">Tồn kho hiện tại</label>
                                <input type="number" id="pStock" className="input tabular-nums" min={0} required value={initialStock} onChange={(e) => setInitialStock(e.target.value)} />
                            </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div className="form-group">
                                <label className="form-label" htmlFor="pCat">Danh mục</label>
                                <select id="pCat" className="select" required value={categoriesId} onChange={(e) => setCategoriesId(e.target.value)}>
                                    {categories.map((c) => <option key={c.id} value={c.id}>{c.nameCategories}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="pBrand">Thương hiệu</label>
                                <select id="pBrand" className="select" required value={brandsId} onChange={(e) => setBrandsId(e.target.value)}>
                                    {brands.map((b) => <option key={b.id} value={b.id}>{b.nameBrands}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Hình ảnh sản phẩm (Ảnh đầu tiên là ảnh đại diện)</label>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                multiple
                                hidden
                                onChange={(e) => handleUploadFiles(e.target.files)}
                            />
                            <div
                                className={`upload-dropzone ${dragOver ? 'dragover' : ''}`}
                                onClick={() => fileInputRef.current?.click()}
                                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOver(false);
                                    handleUploadFiles(e.dataTransfer.files);
                                }}
                            >
                                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--brand-blue)' }}>
                                    {uploading ? 'Đang tải ảnh lên máy chủ...' : '+ Bấm chọn hoặc kéo thả nhiều ảnh từ máy tính vào đây'}
                                </div>
                                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                                    Hỗ trợ JPG, PNG, WEBP (tối đa 5MB/ảnh, tối đa 10 ảnh/lần tải)
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                                <input
                                    type="url"
                                    className="input"
                                    style={{ height: 34, fontSize: 12 }}
                                    placeholder="Hoặc dán thêm link ảnh ngoài (tùy chọn)..."
                                    value={extUrl}
                                    onChange={(e) => setExtUrl(e.target.value)}
                                />
                                <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddExtUrl}>+ Thêm ảnh</button>
                            </div>
                            <div className="gallery-thumbs">
                                {!galleryImages.length ? (
                                    <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
                                        Chưa có hình ảnh nào được chọn.
                                    </div>
                                ) : galleryImages.map((url, idx) => (
                                    <div key={`${url}-${idx}`} className={`gallery-thumb-card ${idx === 0 ? 'is-cover' : ''}`}>
                                        <img src={resolveMediaUrl(url)} alt={`Ảnh ${idx + 1}`} />
                                        <div className="gallery-thumb-actions">
                                            <button type="button" className="thumb-cover-btn" disabled={idx === 0} onClick={() => setAsCover(idx)}>
                                                {idx === 0 ? 'Ảnh bìa' : 'Đặt bìa'}
                                            </button>
                                            <button type="button" className="thumb-del-btn" title="Xóa ảnh" onClick={() => removeImage(idx)}>×</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label" htmlFor="pSpecs">Thông số kỹ thuật (Nhãn: Giá trị | Nhãn: Giá trị)</label>
                            <input type="text" id="pSpecs" className="input" value={specs} onChange={(e) => setSpecs(e.target.value)} placeholder="CPU: Intel Core i5-13420H | RAM: 16GB DDR5 | Ổ cứng: 512GB SSD" />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="pDesc">Mô tả chi tiết</label>
                            <textarea id="pDesc" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Hủy</button>
                            <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
                                {saving ? 'Đang lưu...' : 'Lưu sản phẩm'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Excel Import Modal */}
            <div
                className={`modal-backdrop ${excelModalOpen ? 'active' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label="Nhập Sản phẩm từ Excel"
                onClick={(e) => { if (e.target === e.currentTarget) setExcelModalOpen(false); }}
            >
                <div className="modal-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <div>
                            <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Nhập Sản phẩm &amp; Tồn kho từ Excel (.xlsx)</h3>
                            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                                Hỗ trợ thêm mới hàng loạt hoặc cập nhật giá/tồn kho theo Slug.
                            </p>
                        </div>
                        <button type="button" className="modal-close-btn" aria-label="Đóng" onClick={() => setExcelModalOpen(false)}>×</button>
                    </div>
                    <form onSubmit={handleSubmitExcelImport}>
                        <div style={{ padding: 14, border: '1px dashed var(--border)', borderRadius: 8, background: 'var(--surface-subtle)', marginBottom: 14 }}>
                            <label className="form-label" htmlFor="excelInput">Chọn file Excel chuẩn (.xlsx)</label>
                            <input
                                type="file"
                                id="excelInput"
                                accept=".xlsx"
                                className="input"
                                style={{ padding: 8 }}
                                required
                                onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                            />
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 8 }}>
                                Chưa có file chuẩn?{' '}
                                <button type="button" onClick={handleDownloadTemplate} style={{ background: 'none', border: 'none', color: 'var(--brand-blue)', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                                    Tải file mẫu (.xlsx)
                                </button>
                            </div>
                        </div>

                        {excelResult && (
                            <div style={{ marginBottom: 14, padding: '12px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-subtle)', fontSize: 12.5 }}>
                                <div><strong>Kết quả nhập Excel:</strong></div>
                                <div>
                                    Thêm mới: <b>{excelResult.createdCount ?? excelResult.created ?? 0}</b> · Cập nhật:{' '}
                                    <b>{excelResult.updatedCount ?? excelResult.updated ?? 0}</b> · Lỗi:{' '}
                                    <b>{excelResult.failedCount ?? excelResult.failed ?? excelResult.errors?.length ?? 0}</b>
                                </div>
                                {Array.isArray(excelResult.errors) && excelResult.errors.length > 0 && (
                                    <ul style={{ marginTop: 6, paddingLeft: 18, color: 'var(--pastel-red-text)' }}>
                                        {excelResult.errors.slice(0, 8).map((er, i) => (
                                            <li key={i}>
                                                {typeof er === 'string'
                                                    ? er
                                                    : `Dòng ${er.row ?? '?'}${er.productName ? ` (${er.productName})` : ''}: ${er.message || 'Dữ liệu không hợp lệ'}`}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setExcelModalOpen(false)}>Đóng</button>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={importingExcel}>
                                {importingExcel ? 'Đang xử lý...' : 'Bắt đầu nhập dữ liệu'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
