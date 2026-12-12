/**
 * home.js - Retail Catalog & Filtering Orchestrator (HK COMPUTER)
 * Focused on catalog loading, group/category/brand/price filtering, and product card rendering.
 * Delegated feature modules:
 * - Laptop/PC side-by-side comparison: ./product-compare.js
 * - Store directory & repair booking center: ./home-repair.js
 */

import { api } from './api.js';
import { CONFIG, buildProductPath } from './config.js';
import { formatVnd, resolveMediaUrl, resolveProductInStock, formatStockStatus } from './utils.js';
import { initStoreLayout } from './layout.js?v=21';
import { createProductComparator } from './product-compare.js?v=23';
import { initHomeRepairCenter } from './home-repair.js?v=23';
import { openChatWithProduct } from './chat-widget.js?v=23';

export function inferCategoryGroup(cat) {
    if (cat?.groupType) return cat.groupType.toUpperCase();
    const name = (cat?.nameCategories || cat?.name || '').toLowerCase();
    if (/phụ kiện|chuột|bàn phím|tai nghe|balo|túi|sạc|cáp|hub|ram|ssd|ổ cứng|linh kiện/.test(name)) {
        return 'ACCESSORY';
    }
    if (/pc|máy bàn|workstation|màn hình|monitor|desktop/.test(name)) {
        return 'PC';
    }
    return 'LAPTOP';
}

export function parseSpecTags(rawSpecs, groupType, categoryName) {
    if (rawSpecs && String(rawSpecs).trim()) {
        const parts = String(rawSpecs)
            .split(/[|,;/\n]+/)
            .map(s => s.trim())
            .filter(Boolean);
        if (parts.length) return parts.slice(0, 3);
    }
    if (groupType === 'ACCESSORY') {
        return [categoryName || 'Phụ kiện chính hãng', 'Bảo hành 12-36T', 'Đổi mới nếu lỗi'];
    }
    if (groupType === 'PC') {
        return ['PC / Màn hình', 'Linh kiện chính hãng', 'Bảo hành 36T'];
    }
    return ['Chính hãng 100%', 'RAM 16 GB', 'SSD 512 GB'];
}

const BRAND_COLORS = {
    ASUS: '#00539B',
    HP: '#0096D6',
    DELL: '#007DB8',
    APPLE: '#111827',
    MACBOOK: '#111827',
    LENOVO: '#E2231A',
    ACER: '#83B81A',
    MSI: '#D91F26',
    GIGABYTE: '#F37021',
    LOGITECH: '#00B8FC',
    KEYCHRON: '#EA580C',
    HYPERX: '#D91F26',
    KINGSTON: '#991B1B',
    SAMSUNG: '#1428A0',
    ANKER: '#0284C7'
};

export const PRICE_PRESETS = {
    DEFAULT: [
        { key: '', label: 'Tất cả mức giá', min: null, max: null },
        { key: 'u15', label: 'Dưới 15 triệu', min: null, max: 15000000 },
        { key: '15_20', label: '15 - 20 triệu', min: 15000000, max: 20000000 },
        { key: '20_30', label: '20 - 30 triệu', min: 20000000, max: 30000000 },
        { key: 'a30', label: 'Trên 30 triệu', min: 30000000, max: null }
    ],
    ACCESSORY: [
        { key: '', label: 'Tất cả mức giá', min: null, max: null },
        { key: 'u500k', label: 'Dưới 500.000₫', min: null, max: 500000 },
        { key: '500k_1m', label: '500.000₫ - 1 triệu', min: 500000, max: 1000000 },
        { key: '1m_2m', label: '1 - 2 triệu', min: 1000000, max: 2000000 },
        { key: 'a2m', label: 'Trên 2 triệu', min: 2000000, max: null }
    ]
};

function mountHomeCatalog() {
    let currentPage = 0;
    const pageSize = 10;
    let selectedGroup = 'ALL';
    let selectedCategory = '';
    let selectedBrand = '';
    let selectedPriceKey = '';
    let inStockOnly = false;
    let searchQuery = new URLSearchParams(window.location.search).get('q')?.trim() || '';
    let sortMode = 'featured';

    let allCategories = [];
    let allBrands = [];
    const renderedProductMap = new Map();
    let activeCatalogController = null;
    let catalogRequestSeq = 0;

    const FILTER_CACHE_KEY = 'hk_catalog_filters_v1';
    const FILTER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
    const CATALOG_CACHE_KEY = 'hk_storefront_catalog_swr_v1';
    const CATALOG_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

    function readFilterCache() {
        try {
            const raw = localStorage.getItem(FILTER_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || (Date.now() - parsed.ts) > FILTER_CACHE_TTL_MS) return null;
            return parsed;
        } catch (_) {
            return null;
        }
    }

    function writeFilterCache(cats, brands) {
        try {
            if (!cats.length && !brands.length) return;
            localStorage.setItem(FILTER_CACHE_KEY, JSON.stringify({
                ts: Date.now(),
                cats,
                brands
            }));
        } catch (_) {}
    }

    function readCatalogCache() {
        try {
            const raw = localStorage.getItem(CATALOG_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.items) || !parsed.items.length) return null;
            if ((Date.now() - Number(parsed.ts || 0)) > CATALOG_CACHE_TTL_MS) return null;
            return parsed;
        } catch (_) {
            return null;
        }
    }

    function writeCatalogCache(items, totalPages, totalElements) {
        try {
            if (!Array.isArray(items) || !items.length) return;
            localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({
                ts: Date.now(),
                items,
                totalPages,
                totalElements
            }));
        } catch (_) {}
    }

    const productsGrid = document.getElementById('productsGrid');
    const paginationBar = document.getElementById('paginationBar');
    const priceSelect = document.getElementById('priceSelect');
    const brandFilter = document.getElementById('brandFilter');
    const categoryFilter = document.getElementById('categoryFilter');
    const groupTypeSelect = document.getElementById('groupTypeSelect');
    const sortSelect = document.getElementById('sortSelect');
    const searchInput = document.getElementById('searchInput');
    const btnResetFilter = document.getElementById('btnResetFilter');
    const catalogStatus = document.getElementById('catalogStatus');
    const chkInStockOnly = document.getElementById('chkInStockOnly');
    const lblInStockOnly = document.getElementById('lblInStockOnly');

    const comparator = createProductComparator({
        getProductById: (id) => renderedProductMap.get(Number(id)),
        onChange: () => {
            productsGrid?.querySelectorAll('[data-compare-id]').forEach(btn => {
                const active = comparator.isSelected(Number(btn.dataset.compareId));
                btn.classList.toggle('active', active);
                btn.textContent = active ? '✓ So sánh' : '+ So sánh';
            });
        }
    });

    function renderPricePills() {
        if (!priceSelect) return;
        const list = selectedGroup === 'ACCESSORY' ? PRICE_PRESETS.ACCESSORY : PRICE_PRESETS.DEFAULT;
        if (!list.some(p => p.key === selectedPriceKey)) {
            selectedPriceKey = '';
        }
        priceSelect.innerHTML = list.map(p =>
            `<option value="${p.key}" ${p.key === selectedPriceKey ? 'selected' : ''}>${p.key === '' ? 'Mức giá' : p.label}</option>`
        ).join('');
        priceSelect.classList.toggle('active', Boolean(selectedPriceKey));
    }

    function renderFilterPills() {
        const visibleCategories = allCategories.filter(c => {
            if (selectedGroup === 'ALL') return true;
            return inferCategoryGroup(c) === selectedGroup;
        });

        if (categoryFilter) {
            categoryFilter.innerHTML = `<option value="">Nhu cầu sử dụng</option>` + visibleCategories.map(c => {
                const cName = escapeHtml(c.nameCategories || c.name || 'Danh mục');
                return `<option value="${escapeHtml(String(c.id))}" ${String(selectedCategory) === String(c.id) ? 'selected' : ''}>${cName}</option>`;
            }).join('');
            categoryFilter.classList.toggle('active', Boolean(selectedCategory));
        }

        if (brandFilter) {
            const accessoryBrandSet = new Set(['LOGITECH', 'KEYCHRON', 'HYPERX', 'KINGSTON', 'SAMSUNG', 'ANKER']);
            const visibleBrands = allBrands.filter(b => {
                const upper = (b.nameBrands || b.name || '').toUpperCase();
                if (selectedGroup === 'ACCESSORY') {
                    return accessoryBrandSet.has(upper) || !BRAND_COLORS[upper];
                }
                if (selectedGroup === 'LAPTOP') {
                    return !accessoryBrandSet.has(upper);
                }
                return true;
            });

            brandFilter.innerHTML = `<option value="">Thương hiệu</option>` + visibleBrands.map(b => {
                const bName = escapeHtml(b.nameBrands || b.name || 'Hãng');
                return `<option value="${escapeHtml(String(b.id))}" ${String(selectedBrand) === String(b.id) ? 'selected' : ''}>${bName}</option>`;
            }).join('');
            brandFilter.classList.toggle('active', Boolean(selectedBrand));
        }
    }

    function syncStockFilterUI() {
        if (lblInStockOnly) {
            lblInStockOnly.classList.toggle('active', inStockOnly);
        }
    }

    function syncGroupAndSortUI() {
        if (groupTypeSelect) {
            groupTypeSelect.value = selectedGroup;
            groupTypeSelect.classList.toggle('active', selectedGroup !== 'ALL');
        }
        if (sortSelect) {
            sortSelect.value = sortMode;
            sortSelect.classList.toggle('active', sortMode !== 'featured');
        }
    }

    async function loadFilters() {
        const cached = readFilterCache();
        if (cached) {
            if (Array.isArray(cached.cats)) allCategories = cached.cats;
            if (Array.isArray(cached.brands)) allBrands = cached.brands;
            renderFilterPills();
            renderPricePills();
        }

        try {
            const [cats, brands] = await Promise.all([
                api.get(CONFIG.ENDPOINTS.CATEGORIES.LIST).catch(() => null),
                api.get(CONFIG.ENDPOINTS.BRANDS.LIST).catch(() => null)
            ]);

            if (Array.isArray(cats) && cats.length > 0) allCategories = cats;
            if (Array.isArray(brands) && brands.length > 0) allBrands = brands;
            writeFilterCache(allCategories, allBrands);

            renderFilterPills();
            renderPricePills();
        } catch (_) {}
    }

    function getActivePriceRange() {
        const list = selectedGroup === 'ACCESSORY' ? PRICE_PRESETS.ACCESSORY : PRICE_PRESETS.DEFAULT;
        return list.find(p => p.key === selectedPriceKey) || { min: null, max: null };
    }

    function getGroupHeadingLabel() {
        if (selectedGroup === 'LAPTOP') return 'Laptop chính hãng';
        if (selectedGroup === 'PC') return 'PC & Màn hình chính hãng';
        if (selectedGroup === 'ACCESSORY') return 'Phụ kiện & Linh kiện chính hãng';
        return 'Laptop, PC & Phụ kiện chính hãng';
    }

    function renderCatalogItems(items, totalPages, totalElements, page, fallbackInvList = null) {
        if (catalogStatus) catalogStatus.textContent = `${totalElements} ${getGroupHeadingLabel()}`;

        if (!items.length) {
            productsGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 48px 24px;">
                    <p style="color: var(--text-primary); font-weight: 600; margin: 0 auto 6px;">Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại</p>
                    <p style="font-size: var(--text-xs); margin: 0 auto 14px;">Bạn có thể tắt bộ lọc còn hàng hoặc thử từ khóa khác.</p>
                    <button type="button" id="btnEmptyReset" class="btn btn-secondary btn-sm">Xem toàn bộ sản phẩm</button>
                </div>
            `;
            document.getElementById('btnEmptyReset')?.addEventListener('click', () => btnResetFilter?.click());
            if (paginationBar) paginationBar.innerHTML = '';
            return;
        }

        productsGrid.innerHTML = items.map((p, idx) => {
            const name = p.nameProduct || p.name || 'Sản phẩm';
            const safeName = name.replace(/"/g, '&quot;');
            const img = resolveMediaUrl(p.image || p.images?.[0]) || 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=500&q=80';
            const catObj = allCategories.find(c => Number(c.id) === Number(p.categoriesId));
            const groupType = (p.groupType || inferCategoryGroup(catObj) || 'LAPTOP').toUpperCase();
            const catName = p.categoriesName || catObj?.nameCategories || '';
            const hwTags = parseSpecTags(p.specs, groupType, catName);

            const fbInv = fallbackInvList ? fallbackInvList[idx] : null;
            const inStock = resolveProductInStock(p, fbInv);
            const topBadgeOut = !inStock;
            const stockSummaryLine = formatStockStatus(inStock);

            const price = Number(p.price) || 0;
            const isCompared = comparator.isSelected(Number(p.id));
            const brandName = p.brandsName || allBrands.find(b => Number(b.id) === Number(p.brandsId))?.nameBrands || 'Chính hãng';

            renderedProductMap.set(Number(p.id), {
                id: p.id,
                slug: p.slug || '',
                name,
                img,
                price,
                brandName,
                catName: catName || getGroupHeadingLabel(),
                specs: p.specs || hwTags.join(' | '),
                stockSummaryLine
            });

            const detailHref = buildProductPath(p);
            const specSuffix = p.specs && !name.toLowerCase().includes('ram') && !name.toLowerCase().includes('ssd')
                ? ` (${String(p.specs).replace(/\s*\|\s*/g, ' / ')})`
                : '';
            const displayTitle = `${name}${specSuffix}`;

            return `
                <article class="onlap-product-card">
                    <div class="onlap-card-media">
                        <a href="${detailHref}" class="onlap-card-img-wrap">
                            <img src="${img}" alt="${safeName}" loading="lazy" decoding="async" />
                        </a>
                        <button type="button" class="onlap-consult-btn" data-consult-id="${p.id}" data-consult-name="${safeName}" aria-label="Tư vấn ngay về ${safeName}">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                            </svg>
                            <span>Tư vấn ngay</span>
                        </button>
                    </div>

                    <a href="${detailHref}" class="onlap-card-title" title="${displayTitle.replace(/"/g, '&quot;')}">
                        ${displayTitle}
                    </a>

                    <div class="onlap-card-price tabular-nums">${formatVnd(price)}</div>

                    <div class="onlap-card-meta">
                        <span style="min-width:0; color:${topBadgeOut ? '#DC2626' : '#475569'}; font-weight:${topBadgeOut ? '600' : '500'}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                            ${stockSummaryLine}
                        </span>
                        ${groupType !== 'ACCESSORY' ? `
                            <button type="button" class="onlap-compare-link ${isCompared ? 'active' : ''}" style="flex-shrink:0;" data-compare-id="${p.id}">
                                ${isCompared ? '✓ So sánh' : '+ So sánh'}
                            </button>
                        ` : ''}
                    </div>
                </article>
            `;
        }).join('');

        productsGrid.querySelectorAll('[data-compare-id]').forEach(btn => {
            btn.addEventListener('click', () => comparator.toggle(Number(btn.dataset.compareId)));
        });
        productsGrid.querySelectorAll('[data-consult-id]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                openChatWithProduct({
                    id: Number(btn.dataset.consultId),
                    name: btn.dataset.consultName || ''
                });
            });
        });

        if (paginationBar) {
            paginationBar.innerHTML = totalPages > 1 ? Array.from({ length: totalPages }, (_, i) =>
                `<button type="button" class="btn btn-sm ${i === page ? 'btn-primary' : 'btn-secondary'}" data-page="${i}">${i + 1}</button>`
            ).join('') : '';
            paginationBar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => loadProducts(Number(b.dataset.page))));
        }
    }

    async function loadProducts(page = 0) {
        currentPage = page;
        syncStockFilterUI();
        syncGroupAndSortUI();
        if (!productsGrid) return;

        if (activeCatalogController) {
            activeCatalogController.abort();
        }
        activeCatalogController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const reqSeq = ++catalogRequestSeq;
        const signal = activeCatalogController?.signal;

        const isDefaultFirstPage = page === 0
            && selectedGroup === 'ALL'
            && !selectedCategory
            && !selectedBrand
            && !selectedPriceKey
            && !inStockOnly
            && !searchQuery
            && sortMode === 'featured';

        let renderedFromCache = false;
        if (isDefaultFirstPage) {
            const cachedCatalog = readCatalogCache();
            if (cachedCatalog?.items?.length) {
                renderCatalogItems(
                    cachedCatalog.items,
                    cachedCatalog.totalPages || 0,
                    cachedCatalog.totalElements ?? cachedCatalog.items.length,
                    0
                );
                renderedFromCache = true;
            }
        }

        if (!renderedFromCache) {
            productsGrid.innerHTML = Array(8).fill(0).map(() => `
                <div class="tgdd-product-card" style="gap: 10px;">
                    <div class="skeleton" style="height: 156px; border-radius: 6px;"></div>
                    <div class="skeleton" style="height: 15px; width: 62%;"></div>
                    <div class="skeleton" style="height: 17px; width: 92%;"></div>
                    <div class="skeleton" style="height: 20px; width: 55%; margin-top: 4px;"></div>
                    <div class="skeleton" style="height: 14px; width: 42%;"></div>
                </div>
            `).join('');
        }

        const priceRange = getActivePriceRange();

        try {
            const catalogParams = {
                page_no: page,
                page_size: pageSize,
                sort_mode: sortMode === 'id_desc' ? 'newest' : sortMode
            };
            if (selectedGroup && selectedGroup !== 'ALL') catalogParams.group_type = selectedGroup;
            if (selectedCategory) catalogParams.category_id = selectedCategory;
            if (selectedBrand) catalogParams.brand_id = selectedBrand;
            if (searchQuery) catalogParams.keyword = searchQuery;
            if (priceRange.min != null) catalogParams.min_price = priceRange.min;
            if (priceRange.max != null) catalogParams.max_price = priceRange.max;
            if (inStockOnly) catalogParams.in_stock_only = true;

            let res;
            let usedUnifiedCatalog = true;
            try {
                res = await api.get(CONFIG.ENDPOINTS.PRODUCTS.CATALOG, catalogParams, { signal });
            } catch (catalogErr) {
                if (signal?.aborted || reqSeq !== catalogRequestSeq) return;
                if (catalogErr?.status === 404 || catalogErr?.status === 405) {
                    usedUnifiedCatalog = false;
                    res = await api.get(CONFIG.ENDPOINTS.PRODUCTS.LIST, {
                        page_no: page,
                        page_size: pageSize,
                        sortBy: (sortMode === 'price_asc' || sortMode === 'price_desc') ? 'price' : 'id',
                        sortDir: sortMode === 'price_asc' ? 'asc' : 'desc'
                    }, { signal });
                } else {
                    throw catalogErr;
                }
            }

            if (signal?.aborted || reqSeq !== catalogRequestSeq) return;

            const pageObj = res?.products || res;
            const items = [...(pageObj?.content || (Array.isArray(pageObj) ? pageObj : []))];
            const totalPages = pageObj?.totalPages || 0;
            const totalElements = pageObj?.totalElements ?? items.length;

            const hasActiveFilter = Boolean(
                selectedGroup !== 'ALL' ||
                selectedCategory ||
                selectedBrand ||
                selectedPriceKey ||
                inStockOnly ||
                searchQuery ||
                sortMode !== 'featured'
            );
            if (btnResetFilter) {
                btnResetFilter.style.display = hasActiveFilter ? 'inline-flex' : 'none';
            }

            let fallbackInvList = null;
            if (!usedUnifiedCatalog || items.some(p => p.inStock === undefined && p.locationStock === undefined && p.totalStock === undefined)) {
                fallbackInvList = await Promise.all(
                    items.map(p => api.get(CONFIG.ENDPOINTS.INVENTORY.USER_DETAIL(p.id)).catch(() => null))
                );
            }

            if (isDefaultFirstPage && items.length > 0) {
                writeCatalogCache(items, totalPages, totalElements);
            }

            renderCatalogItems(items, totalPages, totalElements, page, fallbackInvList);
        } catch (err) {
            if (signal?.aborted || reqSeq !== catalogRequestSeq) return;
            if (renderedFromCache) return;
            if (catalogStatus) catalogStatus.textContent = 'Không thể tải danh sách sản phẩm';
            productsGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px 24px;">
                    <p style="color: var(--text-primary); font-weight: 600; margin: 0 auto 6px;">Không thể tải danh sách sản phẩm lúc này</p>
                    <p style="font-size: var(--text-xs); color: var(--text-secondary); margin: 0 auto 14px;">Vui lòng kiểm tra kết nối mạng và thử tải lại.</p>
                    <button type="button" id="btnRetryCatalog" class="btn btn-primary btn-sm">Tải lại</button>
                </div>
            `;
            document.getElementById('btnRetryCatalog')?.addEventListener('click', () => {
                if (!allCategories.length || !allBrands.length) {
                    loadFilters();
                }
                loadProducts(currentPage);
            });
        }
    }

    priceSelect?.addEventListener('change', () => {
        selectedPriceKey = priceSelect.value || '';
        priceSelect.classList.toggle('active', Boolean(selectedPriceKey));
        loadProducts(0);
    });

    brandFilter?.addEventListener('change', () => {
        selectedBrand = brandFilter.value || '';
        brandFilter.classList.toggle('active', Boolean(selectedBrand));
        loadProducts(0);
    });

    categoryFilter?.addEventListener('change', () => {
        selectedCategory = categoryFilter.value || '';
        categoryFilter.classList.toggle('active', Boolean(selectedCategory));
        loadProducts(0);
    });

    groupTypeSelect?.addEventListener('change', () => {
        selectedGroup = groupTypeSelect.value || 'ALL';
        selectedCategory = '';
        selectedBrand = '';
        selectedPriceKey = '';
        renderFilterPills();
        renderPricePills();
        loadProducts(0);
    });

    sortSelect?.addEventListener('change', () => {
        sortMode = sortSelect.value || 'featured';
        loadProducts(0);
    });

    chkInStockOnly?.addEventListener('change', () => {
        inStockOnly = chkInStockOnly.checked;
        loadProducts(0);
    });

    document.getElementById('btnSearch')?.addEventListener('click', () => {
        searchQuery = searchInput?.value.trim() || '';
        const headerInput = document.getElementById('headerSearchInput');
        if (headerInput) headerInput.value = searchQuery;
        loadProducts(0);
    });

    searchInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            searchQuery = searchInput.value.trim();
            const headerInput = document.getElementById('headerSearchInput');
            if (headerInput) headerInput.value = searchQuery;
            loadProducts(0);
        }
    });

    btnResetFilter?.addEventListener('click', () => {
        selectedGroup = 'ALL';
        selectedCategory = '';
        selectedBrand = '';
        selectedPriceKey = '';
        inStockOnly = false;
        if (chkInStockOnly) chkInStockOnly.checked = false;
        searchQuery = '';
        if (searchInput) searchInput.value = '';
        const headerInput = document.getElementById('headerSearchInput');
        if (headerInput) headerInput.value = '';
        sortMode = 'featured';
        renderFilterPills();
        renderPricePills();
        loadProducts(0);
    });

    if (searchQuery && searchInput) searchInput.value = searchQuery;
    initHomeRepairCenter();
    loadFilters();
    loadProducts(0);
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        initStoreLayout({ activeNav: 'home' });
        mountHomeCatalog();
    });
}
