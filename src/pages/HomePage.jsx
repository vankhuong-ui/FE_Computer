import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { CONFIG } from '../lib/config.js';
import {
    ACCESSORY_BRAND_SET,
    BRAND_COLORS,
    inferCategoryGroup
} from '../lib/catalog-helpers.js';
import { toast } from '../lib/toast.js';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { CatalogFilterBar } from '../components/catalog/CatalogFilterBar.jsx';
import { ProductCard } from '../components/catalog/ProductCard.jsx';
import { CompactRepairBanner } from '../components/catalog/CompactRepairBanner.jsx';
import { ProductCompareBar, ProductCompareModal } from '../components/catalog/ProductCompare.jsx';

const FILTER_CACHE_KEY = 'hk_catalog_filters_v1';
const CATALOG_CACHE_KEY = 'hk_storefront_catalog_swr_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function readJsonCache(key) {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || 'null');
        if (!parsed || (Date.now() - Number(parsed.ts || 0)) > CACHE_TTL_MS) return null;
        return parsed;
    } catch (_) {
        return null;
    }
}

export function HomePage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const searchQuery = useMemo(() => new URLSearchParams(location.search).get('q')?.trim() || '', [location.search]);

    const [categories, setCategories] = useState(() => readJsonCache(FILTER_CACHE_KEY)?.cats || []);
    const [brands, setBrands] = useState(() => readJsonCache(FILTER_CACHE_KEY)?.brands || []);
    const [selectedGroup, setSelectedGroup] = useState('ALL');
    const [selectedBrand, setSelectedBrand] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [priceRange, setPriceRange] = useState({ min: null, max: null });
    const [sortMode, setSortMode] = useState('featured');
    const [inStockOnly, setInStockOnly] = useState(false);
    const [page, setPage] = useState(0);

    const [items, setItems] = useState(() => readJsonCache(CATALOG_CACHE_KEY)?.items || []);
    const [totalPages, setTotalPages] = useState(() => readJsonCache(CATALOG_CACHE_KEY)?.totalPages || 0);
    const [totalElements, setTotalElements] = useState(() => readJsonCache(CATALOG_CACHE_KEY)?.totalElements || 0);
    const [loading, setLoading] = useState(() => !readJsonCache(CATALOG_CACHE_KEY)?.items?.length);
    const [loadError, setLoadError] = useState(false);

    // Product comparator (max 3)
    const [compared, setCompared] = useState([]);
    const [compareModalOpen, setCompareModalOpen] = useState(false);

    useEffect(() => {
        document.title = 'HK COMPUTER — Laptop, PC Chính hãng & Đặt lịch Sửa chữa';
        document.body.classList.add('home-page');
        return () => {
            document.body.classList.remove('home-page', 'has-compare-bar', 'has-compare-modal');
        };
    }, []);

    useEffect(() => {
        document.body.classList.toggle('has-compare-bar', compared.length > 0);
        document.body.classList.toggle('has-compare-modal', compareModalOpen);
    }, [compared.length, compareModalOpen]);

    useEffect(() => {
        if (location.hash === '#repair-center') {
            document.getElementById('repair-center')?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [location.hash]);

    useEffect(() => {
        setPage(0);
    }, [searchQuery]);

    useEffect(() => {
        if (!compareModalOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setCompareModalOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [compareModalOpen]);

    // Load categories & brands once
    useEffect(() => {
        Promise.all([
            api.get(CONFIG.ENDPOINTS.CATEGORIES.LIST).catch(() => null),
            api.get(CONFIG.ENDPOINTS.BRANDS.LIST).catch(() => null)
        ]).then(([cats, brs]) => {
            const nextCats = Array.isArray(cats) && cats.length ? cats : categories;
            const nextBrands = Array.isArray(brs) && brs.length ? brs : brands;
            if (Array.isArray(cats) && cats.length) setCategories(cats);
            if (Array.isArray(brs) && brs.length) setBrands(brs);
            if (nextCats.length || nextBrands.length) {
                try {
                    localStorage.setItem(FILTER_CACHE_KEY, JSON.stringify({ ts: Date.now(), cats: nextCats, brands: nextBrands }));
                } catch (_) {}
            }
        });
    }, []);

    const hasPriceFilter = priceRange.min != null || priceRange.max != null;

    const loadCatalog = useCallback(async (targetPage = 0, signal) => {
        const isDefault = targetPage === 0
            && selectedGroup === 'ALL'
            && !selectedCategory
            && !selectedBrand
            && !hasPriceFilter
            && !inStockOnly
            && !searchQuery
            && sortMode === 'featured';

        const cached = isDefault ? readJsonCache(CATALOG_CACHE_KEY) : null;
        if (!cached?.items?.length) setLoading(true);
        setLoadError(false);

        const params = {
            page_no: targetPage,
            page_size: 10,
            sort_mode: sortMode
        };
        if (selectedGroup !== 'ALL') params.group_type = selectedGroup;
        if (selectedCategory) params.category_id = selectedCategory;
        if (selectedBrand) params.brand_id = selectedBrand;
        if (searchQuery) params.keyword = searchQuery;
        if (priceRange.min != null) params.min_price = priceRange.min;
        if (priceRange.max != null) params.max_price = priceRange.max;
        if (inStockOnly) params.in_stock_only = true;

        try {
            let res;
            try {
                res = await api.get(CONFIG.ENDPOINTS.PRODUCTS.CATALOG, params, { signal });
            } catch (err) {
                if (signal?.aborted) return;
                if (err?.status === 404 || err?.status === 405) {
                    res = await api.get(CONFIG.ENDPOINTS.PRODUCTS.LIST, {
                        page_no: targetPage,
                        page_size: 10,
                        sortBy: (sortMode === 'price_asc' || sortMode === 'price_desc') ? 'price' : 'id',
                        sortDir: sortMode === 'price_asc' ? 'asc' : 'desc'
                    }, { signal });
                } else {
                    throw err;
                }
            }
            if (signal?.aborted) return;

            const pageObj = res?.products || res;
            const list = [...(pageObj?.content || (Array.isArray(pageObj) ? pageObj : []))];
            const tPages = pageObj?.totalPages || 0;
            const tElements = pageObj?.totalElements ?? list.length;

            setItems(list);
            setTotalPages(tPages);
            setTotalElements(tElements);
            if (isDefault && !isAdmin && list.length) {
                try {
                    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({
                        ts: Date.now(),
                        items: list,
                        totalPages: tPages,
                        totalElements: tElements
                    }));
                } catch (_) {}
            }
        } catch (_) {
            if (!signal?.aborted && !cached?.items?.length) {
                setLoadError(true);
            }
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [selectedGroup, selectedCategory, selectedBrand, priceRange.min, priceRange.max, hasPriceFilter, inStockOnly, searchQuery, sortMode, isAdmin]);

    useEffect(() => {
        const ctrl = new AbortController();
        loadCatalog(page, ctrl.signal);
        return () => ctrl.abort();
    }, [page, loadCatalog]);

    const visibleCategories = useMemo(() => categories.filter((c) => (
        selectedGroup === 'ALL' || inferCategoryGroup(c) === selectedGroup
    )), [categories, selectedGroup]);

    const visibleBrands = useMemo(() => brands.filter((b) => {
        const upper = String(b.nameBrands || b.name || '').toUpperCase();
        if (selectedGroup === 'ACCESSORY') return ACCESSORY_BRAND_SET.has(upper) || !BRAND_COLORS[upper];
        if (selectedGroup === 'LAPTOP') return !ACCESSORY_BRAND_SET.has(upper);
        return true;
    }), [brands, selectedGroup]);

    const hasActiveFilter = Boolean(
        selectedGroup !== 'ALL' || selectedCategory || selectedBrand || hasPriceFilter || inStockOnly || searchQuery || sortMode !== 'featured'
    );

    const headingLabel = selectedGroup === 'LAPTOP'
        ? 'Laptop chính hãng'
        : (selectedGroup === 'PC'
            ? 'PC & Màn hình chính hãng'
            : (selectedGroup === 'ACCESSORY' ? 'Phụ kiện & Linh kiện chính hãng' : 'Laptop, PC & Phụ kiện chính hãng'));

    const toggleCompare = (productObj) => {
        setCompared((prev) => {
            const exists = prev.some((x) => Number(x.id) === Number(productObj.id));
            if (exists) return prev.filter((x) => Number(x.id) !== Number(productObj.id));
            if (prev.length >= 3) {
                toast.warning('Chỉ có thể so sánh tối đa 3 sản phẩm cùng lúc.');
                return prev;
            }
            return [...prev, productObj];
        });
    };

    const handleSelectGroup = (nextGroup) => {
        setSelectedGroup(nextGroup);
        setSelectedCategory('');
        setSelectedBrand('');
        setPriceRange({ min: null, max: null });
        setPage(0);
    };

    const handleResetFilters = () => {
        setSelectedGroup('ALL');
        setSelectedBrand('');
        setSelectedCategory('');
        setPriceRange({ min: null, max: null });
        setInStockOnly(false);
        setSortMode('featured');
        setPage(0);
        if (searchQuery) navigate('/');
    };

    return (
        <>
            {/* 1. Interactive Hover Popover Filter Bar & Dual-Thumb Price Slider */}
            <CatalogFilterBar
                selectedGroup={selectedGroup}
                onSelectGroup={handleSelectGroup}
                selectedBrand={selectedBrand}
                visibleBrands={visibleBrands}
                onSelectBrand={(brandId) => { setSelectedBrand(brandId); setPage(0); }}
                selectedCategory={selectedCategory}
                visibleCategories={visibleCategories}
                onSelectCategory={(catId) => { setSelectedCategory(catId); setPage(0); }}
                priceRange={priceRange}
                onChangePriceRange={(range) => { setPriceRange(range); setPage(0); }}
                sortMode={sortMode}
                onChangeSortMode={(mode) => { setSortMode(mode); setPage(0); }}
                inStockOnly={inStockOnly}
                onToggleInStock={(checked) => { setInStockOnly(checked); setPage(0); }}
                hasActiveFilter={hasActiveFilter}
                onResetFilters={handleResetFilters}
            />

            <main className="container">
                <div className="catalog-intro">
                    <div>
                        <span className="catalog-eyebrow">HK COMPUTER · Danh mục sản phẩm</span>
                        <h1 className="catalog-title">Thiết bị công nghệ cho mọi nhu cầu</h1>
                        <p className="catalog-description">Laptop, PC, linh kiện và phụ kiện chính hãng — chọn nhanh theo nhu cầu của bạn.</p>
                    </div>
                    <div className="catalog-result-pill">
                        {loadError ? 'Không thể tải danh sách sản phẩm' : `${totalElements} ${headingLabel}`}
                    </div>
                </div>

                {/* 2. Dual 50/50 Event Banners */}
                <section className="tgdd-banners-grid" aria-label="Chương trình nổi bật">
                    <Link to="/san-pham/laptop-dell-latitude-7490" className="tgdd-banner-card" aria-label="Xem Laptop Dell Latitude 7490">
                        <img className="tgdd-banner-full-img" src="https://hethong.24hlaptop.com/image_event/laptop-dell-latitude-7490-1741774237237.jpg" alt="Laptop Dell Latitude 7490" fetchPriority="high" />
                    </Link>
                    <Link to="/san-pham/laptop-dell-latitude-5500" className="tgdd-banner-card" aria-label="Xem Laptop Dell Latitude 5500">
                        <img className="tgdd-banner-full-img" src="https://hethong.24hlaptop.com/image_event/laptop-dell-latitude-5500-1741774260012.jpg" alt="Laptop Dell Latitude 5500" fetchPriority="high" />
                    </Link>
                </section>

                {/* 3. Refined Responsive Product Grid */}
                <section id="catalog" className="onlap-catalog-section">
                    <div className="onlap-products-grid">
                        {loading ? (
                            Array.from({ length: 10 }, (_, idx) => (
                                <div key={idx} className="onlap-product-card onlap-product-card--skeleton">
                                    <div className="skeleton" style={{ aspectRatio: '4 / 3', borderRadius: '10px' }} />
                                    <div className="skeleton" style={{ height: 15, width: '68%' }} />
                                    <div className="skeleton" style={{ height: 15, width: '92%' }} />
                                    <div className="skeleton" style={{ height: 20, width: '55%', marginTop: 4 }} />
                                    <div className="skeleton" style={{ height: 14, width: '42%' }} />
                                </div>
                            ))
                        ) : loadError ? (
                            <div className="catalog-state-box">
                                <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 6 }}>Không thể tải danh sách sản phẩm lúc này</p>
                                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginBottom: 14 }}>Vui lòng kiểm tra kết nối mạng và thử tải lại.</p>
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => loadCatalog(page)}>Tải lại</button>
                            </div>
                        ) : items.length === 0 ? (
                            <div className="catalog-state-box">
                                <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 6 }}>Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại</p>
                                <p style={{ fontSize: 'var(--text-xs)', marginBottom: 14 }}>Bạn có thể mở rộng khoảng giá hoặc thử từ khóa khác.</p>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetFilters}>Xem toàn bộ sản phẩm</button>
                            </div>
                        ) : items.map((p, idx) => (
                            <ProductCard
                                key={p.id}
                                product={p}
                                index={idx}
                                categories={categories}
                                isCompared={compared.some((x) => Number(x.id) === Number(p.id))}
                                onToggleCompare={toggleCompare}
                            />
                        ))}
                    </div>

                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </section>

                {/* 4. Compact Technical Service Strip (Opens QuickRepairModal) */}
                <CompactRepairBanner />
            </main>

            {/* Compare Floating Dock & Structured Comparison Modal */}
            <ProductCompareBar
                items={compared}
                onRemove={toggleCompare}
                onClear={() => setCompared([])}
                onOpenModal={() => setCompareModalOpen(true)}
            />

            <ProductCompareModal
                open={compareModalOpen}
                items={compared}
                onClose={() => setCompareModalOpen(false)}
                onRemove={toggleCompare}
            />
        </>
    );
}
