/**
 * home.js - Retail Catalog & Filtering Orchestrator (HK COMPUTER)
 * Focused on catalog loading, group/category/brand/price filtering, and product card rendering.
 * Delegated feature modules:
 * - Branch source of truth: ./branch-store.js
 * - Laptop/PC side-by-side comparison: ./product-compare.js
 * - Store directory & repair booking center: ./home-repair.js
 */

import { api } from './api.js';
import { CONFIG, buildProductPath } from './config.js';
import { formatVnd } from './utils.js';
import { initStoreLayout } from './layout.js?v=13';
import { loadActiveBranches } from './branch-store.js';
import { createProductComparator } from './product-compare.js';
import { initHomeRepairCenter, syncHomeRepairBranches } from './home-repair.js';
import './chat-widget.js?v=7';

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
    const FILTER_CACHE_TTL_MS = 5 * 60 * 1000;

    function readFilterCache() {
        try {
            const raw = sessionStorage.getItem(FILTER_CACHE_KEY);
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
            sessionStorage.setItem(FILTER_CACHE_KEY, JSON.stringify({
                ts: Date.now(),
                cats,
                brands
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
    const catalogLocationText = document.getElementById('catalogLocationText');
    const btnCatalogLocation = document.getElementById('btnCatalogLocation');
    const chkInStockOnly = document.getElementById('chkInStockOnly');
    const lblInStockOnly = document.getElementById('lblInStockOnly');
    const txtInStockOnly = document.getElementById('txtInStockOnly');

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
                const cName = c.nameCategories || c.name || 'Danh mục';
                return `<option value="${c.id}" ${String(selectedCategory) === String(c.id) ? 'selected' : ''}>${cName}</option>`;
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
                const bName = b.nameBrands || b.name || 'Hãng';
                return `<option value="${b.id}" ${String(selectedBrand) === String(b.id) ? 'selected' : ''}>${bName}</option>`;
            }).join('');
            brandFilter.classList.toggle('active', Boolean(selectedBrand));
        }
    }

    function syncLocationBarUI() {
        const loc = CONFIG.getSelectedLocation();
        const hasLoc = Boolean(loc.branchId || loc.city);
        if (catalogLocationText) {
            catalogLocationText.textContent = hasLoc ? loc.label : 'Cơ sở: Toàn quốc';
        }
        if (btnCatalogLocation) {
            btnCatalogLocation.classList.toggle('active', hasLoc);
        }
        if (txtInStockOnly) {
            txtInStockOnly.textContent = hasLoc ? 'Còn tại cơ sở' : 'Còn hàng';
        }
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
            const [cats, brands, branches] = await Promise.all([
                api.get(CONFIG.ENDPOINTS.CATEGORIES.LIST).catch(() => null),
                api.get(CONFIG.ENDPOINTS.BRANDS.LIST).catch(() => null),
                loadActiveBranches()
            ]);

            if (Array.isArray(cats) && cats.length > 0) allCategories = cats;
            if (Array.isArray(brands) && brands.length > 0) allBrands = brands;
            writeFilterCache(allCategories, allBrands);
            syncHomeRepairBranches(branches);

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

    async function loadProducts(page = 0) {
        currentPage = page;
        syncLocationBarUI();
        syncGroupAndSortUI();
        if (!productsGrid) return;

        if (activeCatalogController) {
            activeCatalogController.abort();
        }
        activeCatalogController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const reqSeq = ++catalogRequestSeq;
        const signal = activeCatalogController?.signal;

        productsGrid.innerHTML = Array(5).fill(0).map(() => `
            <div class="tgdd-product-card" style="gap: 10px;">
                <div class="skeleton" style="height: 160px; border-radius: 6px;"></div>
                <div class="skeleton" style="height: 16px; width: 60%;"></div>
                <div class="skeleton" style="height: 18px; width: 92%;"></div>
                <div class="skeleton" style="height: 22px; width: 75%;"></div>
                <div class="skeleton" style="height: 24px; width: 55%; margin-top: 6px;"></div>
                <div class="skeleton" style="height: 32px; border-radius: 6px; margin-top: 4px;"></div>
            </div>
        `).join('');

        const slowTimer = setTimeout(() => {
            if (reqSeq === catalogRequestSeq && catalogStatus) {
                catalogStatus.textContent = 'Đang đánh thức máy chủ dữ liệu, vui lòng chờ trong giây lát...';
            }
        }, 3500);

        const loc = CONFIG.getSelectedLocation();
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
            if (loc.branchId) catalogParams.branch_id = loc.branchId;
            else if (loc.city) catalogParams.city = loc.city;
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

            clearTimeout(slowTimer);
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

            const locSuffix = loc.branchName
                ? ` · ${loc.branchName.replace('HK COMPUTER - ', '')}`
                : (loc.city ? ` · Khu vực ${loc.city}` : '');
            if (catalogStatus) catalogStatus.textContent = `${totalElements} ${getGroupHeadingLabel()}${locSuffix}`;

            if (!items.length) {
                productsGrid.innerHTML = `
                    <div style="grid-column: 1 / -1; text-align: center; padding: 48px 24px;">
                        <p style="color: var(--text-primary); font-weight: 600; margin: 0 auto 6px;">Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại</p>
                        <p style="font-size: var(--text-xs); margin: 0 auto 14px;">Bạn có thể tắt bộ lọc "Chỉ hàng còn tại đây", chọn Toàn quốc hoặc thử từ khóa khác.</p>
                        <button type="button" id="btnEmptyReset" class="btn btn-secondary btn-sm">Xem toàn bộ sản phẩm</button>
                    </div>
                `;
                document.getElementById('btnEmptyReset')?.addEventListener('click', () => btnResetFilter?.click());
                if (paginationBar) paginationBar.innerHTML = '';
                return;
            }

            let fallbackInvList = null;
            if (!usedUnifiedCatalog || items.some(p => p.locationStock === undefined && p.totalStock === undefined)) {
                fallbackInvList = await Promise.all(
                    items.map(p => api.get(CONFIG.ENDPOINTS.INVENTORY.USER_DETAIL(p.id), {
                        branch_id: loc.branchId || undefined,
                        city: (!loc.branchId && loc.city) ? loc.city : undefined
                    }).catch(() => null))
                );
            }

            productsGrid.innerHTML = items.map((p, idx) => {
                const name = p.nameProduct || p.name || 'Sản phẩm';
                const safeName = name.replace(/"/g, '&quot;');
                const img = p.image || 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=500&q=80';
                const catObj = allCategories.find(c => Number(c.id) === Number(p.categoriesId));
                const groupType = (p.groupType || inferCategoryGroup(catObj) || 'LAPTOP').toUpperCase();
                const catName = p.categoriesName || catObj?.nameCategories || '';
                const hwTags = parseSpecTags(p.specs, groupType, catName);
                const unitLabel = groupType === 'ACCESSORY' ? 'sản phẩm' : 'máy';

                const fbInv = fallbackInvList ? fallbackInvList[idx] : null;
                const totalStock = p.totalStock ?? fbInv?.totalStock ?? fbInv?.soluong ?? 0;
                const locStock = p.locationStock ?? fbInv?.soluong ?? totalStock;
                const branchCount = p.availableBranchCount ?? fbInv?.availableBranchCount ?? (totalStock > 0 ? 1 : 0);

                const hasSelectedLocation = Boolean(loc.branchId || loc.city);
                const shortLocName = loc.branchName
                    ? loc.branchName.replace('HK COMPUTER - ', '')
                    : (loc.city || '');

                const inStockHere = locStock > 0;
                const canBuy = hasSelectedLocation ? (inStockHere || totalStock > 0) : (totalStock > 0);

                let topBadgeText = 'Chính hãng · Xuất VAT';
                let topBadgeOut = false;
                let stockSummaryLine = '';

                if (hasSelectedLocation) {
                    if (inStockHere) {
                        topBadgeText = `Sẵn ${locStock} ${unitLabel} tại ${shortLocName}`;
                        stockSummaryLine = `Còn ${locStock} ${unitLabel} tại ${shortLocName}`;
                    } else if (totalStock > 0) {
                        topBadgeText = `Tạm hết tại ${shortLocName}`;
                        topBadgeOut = true;
                        stockSummaryLine = `Còn ${totalStock} ${unitLabel} ở ${branchCount} cơ sở khác`;
                    } else {
                        topBadgeText = 'Tạm hết hàng';
                        topBadgeOut = true;
                        stockSummaryLine = 'Hết hàng toàn hệ thống';
                    }
                } else if (totalStock > 0) {
                    topBadgeText = groupType === 'ACCESSORY' ? 'Phụ kiện chính hãng' : 'Chính hãng · Xuất VAT';
                    stockSummaryLine = `Còn ${totalStock} ${unitLabel}${branchCount > 0 ? ` (${branchCount} cơ sở)` : ''}`;
                } else {
                    topBadgeText = 'Tạm hết hàng';
                    topBadgeOut = true;
                    stockSummaryLine = 'Tạm hết kho';
                }

                const price = Number(p.price) || 0;
                const revCount = Number(p.reviewCount) || 0;
                const realAvgRating = (revCount > 0 && p.avgRating != null) ? Number(p.avgRating).toFixed(1) : null;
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
                        <a href="${detailHref}" class="onlap-card-img-wrap">
                            <img src="${img}" alt="${safeName}" loading="lazy" decoding="async" />
                        </a>

                        <a href="${detailHref}" class="onlap-card-title" title="${displayTitle.replace(/"/g, '&quot;')}">
                            ${displayTitle}
                        </a>

                        <div class="onlap-card-price tabular-nums">${formatVnd(price)}</div>

                        <div class="onlap-card-meta">
                            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                                <span class="onlap-stock-dot" style="background:${topBadgeOut ? '#EF4444' : '#16A34A'};"></span>${stockSummaryLine}
                            </span>
                            ${groupType !== 'ACCESSORY' ? `
                                <button type="button" class="onlap-compare-link ${isCompared ? 'active' : ''}" data-compare-id="${p.id}">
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

            if (paginationBar) {
                paginationBar.innerHTML = totalPages > 1 ? Array.from({ length: totalPages }, (_, i) =>
                    `<button type="button" class="btn btn-sm ${i === page ? 'btn-primary' : 'btn-secondary'}" data-page="${i}">${i + 1}</button>`
                ).join('') : '';
                paginationBar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => loadProducts(Number(b.dataset.page))));
            }
        } catch (err) {
            clearTimeout(slowTimer);
            if (signal?.aborted || reqSeq !== catalogRequestSeq) return;
            if (catalogStatus) catalogStatus.textContent = 'Chưa kết nối máy chủ';
            productsGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px 24px;">
                    <p style="color: var(--text-primary); font-weight: 600; margin: 0 auto 6px;">Chưa kết nối được máy chủ dữ liệu</p>
                    <p style="font-size: var(--text-xs); color: var(--text-secondary); margin: 0 auto 14px;">Máy chủ có thể đang khởi động lại sau thời gian nghỉ. Vui lòng bấm Tải lại sau vài giây.</p>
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

    btnCatalogLocation?.addEventListener('click', () => {
        window.openHkLocationModal?.();
    });

    chkInStockOnly?.addEventListener('change', () => {
        inStockOnly = chkInStockOnly.checked;
        loadProducts(0);
    });

    window.addEventListener('hk:location-changed', () => {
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
