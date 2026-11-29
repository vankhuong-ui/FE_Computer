/**
 * home.js - Retail Catalog & Filtering Orchestrator (HK COMPUTER)
 * Focused on catalog loading, group/category/brand/price filtering, and product card rendering.
 * Delegated feature modules:
 * - Branch source of truth: ./branch-store.js
 * - Laptop/PC side-by-side comparison: ./product-compare.js
 * - Store directory & repair booking center: ./home-repair.js
 */

import { api } from './api.js';
import { cart } from './cart.js?v=7';
import { CONFIG } from './config.js';
import { formatVnd } from './utils.js';
import { initStoreLayout } from './layout.js?v=11';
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
    const groupTypeTabs = document.getElementById('groupTypeTabs');
    const categoryPills = document.getElementById('categoryPills');
    const brandPills = document.getElementById('brandPills');
    const priceRangePills = document.getElementById('priceRangePills');
    const sortLinksGroup = document.getElementById('sortLinksGroup');
    const searchInput = document.getElementById('searchInput');
    const btnResetFilter = document.getElementById('btnResetFilter');
    const catalogStatus = document.getElementById('catalogStatus');
    const catalogLocationText = document.getElementById('catalogLocationText');
    const chkInStockOnly = document.getElementById('chkInStockOnly');
    const lblInStockOnly = document.getElementById('lblInStockOnly');
    const txtInStockOnly = document.getElementById('txtInStockOnly');

    const comparator = createProductComparator({
        getProductById: (id) => renderedProductMap.get(Number(id)),
        onChange: () => {
            productsGrid?.querySelectorAll('[data-compare-id]').forEach(btn => {
                const active = comparator.isSelected(Number(btn.dataset.compareId));
                btn.classList.toggle('active', active);
                btn.textContent = active ? '✓ Đã chọn so sánh' : '+ So sánh cấu hình';
            });
        }
    });

    function renderPricePills() {
        if (!priceRangePills) return;
        const list = selectedGroup === 'ACCESSORY' ? PRICE_PRESETS.ACCESSORY : PRICE_PRESETS.DEFAULT;
        if (!list.some(p => p.key === selectedPriceKey)) {
            selectedPriceKey = '';
        }
        priceRangePills.innerHTML = list.map(p => `
            <button type="button" class="tgdd-price-pill ${p.key === selectedPriceKey ? 'active' : ''}" data-price-key="${p.key}">
                ${p.label}
            </button>
        `).join('');

        priceRangePills.querySelectorAll('[data-price-key]').forEach(btn => {
            btn.addEventListener('click', () => {
                selectedPriceKey = (selectedPriceKey === btn.dataset.priceKey) ? '' : btn.dataset.priceKey;
                renderPricePills();
                loadProducts(0);
            });
        });
    }

    function renderFilterPills() {
        const visibleCategories = allCategories.filter(c => {
            if (selectedGroup === 'ALL') return true;
            return inferCategoryGroup(c) === selectedGroup;
        });

        if (categoryPills) {
            const trendIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>`;
            categoryPills.innerHTML = visibleCategories.map(c => {
                const cName = c.nameCategories || c.name || 'Danh mục';
                const active = String(selectedCategory) === String(c.id);
                return `
                    <button type="button" class="tgdd-cat-pill ${active ? 'active' : ''}" data-cat="${c.id}">
                        ${trendIcon}
                        <span>${cName}</span>
                    </button>
                `;
            }).join('');

            categoryPills.querySelectorAll('[data-cat]').forEach(btn => {
                btn.addEventListener('click', () => {
                    selectedCategory = (String(selectedCategory) === btn.dataset.cat) ? '' : btn.dataset.cat;
                    renderFilterPills();
                    loadProducts(0);
                });
            });
        }

        if (brandPills) {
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

            brandPills.innerHTML = visibleBrands.map(b => {
                const bName = b.nameBrands || b.name || 'Hãng';
                const bColor = BRAND_COLORS[bName.toUpperCase()] || '';
                const active = String(selectedBrand) === String(b.id);
                return `
                    <button type="button" class="tgdd-brand-pill ${active ? 'active' : ''}" data-brand="${b.id}" style="${!active && bColor ? `color:${bColor};` : ''}">
                        ${bName}
                    </button>
                `;
            }).join('');

            brandPills.querySelectorAll('[data-brand]').forEach(btn => {
                btn.addEventListener('click', () => {
                    selectedBrand = (String(selectedBrand) === btn.dataset.brand) ? '' : btn.dataset.brand;
                    renderFilterPills();
                    loadProducts(0);
                });
            });
        }
    }

    function syncLocationBarUI() {
        const loc = CONFIG.getSelectedLocation();
        if (catalogLocationText) {
            catalogLocationText.textContent = loc.label || 'Toàn quốc';
        }
        if (txtInStockOnly) {
            if (loc.branchName) {
                const shortBranch = loc.branchName.replace('HK COMPUTER - ', '');
                txtInStockOnly.textContent = `Chỉ hàng có sẵn tại ${shortBranch}`;
            } else if (loc.city) {
                txtInStockOnly.textContent = `Chỉ hàng có sẵn tại ${loc.city}`;
            } else {
                txtInStockOnly.textContent = 'Chỉ hiện sản phẩm còn hàng';
            }
        }
        if (lblInStockOnly) {
            lblInStockOnly.classList.toggle('active', inStockOnly);
        }
    }

    function syncGroupAndSortUI() {
        groupTypeTabs?.querySelectorAll('[data-group]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.group === selectedGroup);
        });
        sortLinksGroup?.querySelectorAll('[data-sort]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.sort === sortMode);
        });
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
                <div style="display: grid; grid-template-columns: 1fr 1.1fr; gap: 6px; margin-top: 4px;">
                    <div class="skeleton" style="height: 32px; border-radius: 6px;"></div>
                    <div class="skeleton" style="height: 32px; border-radius: 6px;"></div>
                </div>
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
                const discountPct = 8 + ((Number(p.id) || idx) % 9);
                const oldPrice = price > 0 ? Math.round((price / (1 - discountPct / 100)) / 10000) * 10000 : 0;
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

                return `
                    <article class="tgdd-product-card">
                        <a href="detailproductuser.html?id=${p.id}" class="tgdd-card-img-wrap">
                            <img src="${img}" alt="${safeName}" loading="lazy" decoding="async" />
                        </a>

                        <span class="tgdd-installment-tag ${topBadgeOut ? 'out' : ''}">
                            ${topBadgeText}
                        </span>

                        <a href="detailproductuser.html?id=${p.id}" class="tgdd-card-title" title="${safeName}">
                            ${name}
                        </a>

                        <div class="tgdd-spec-chips">
                            ${hwTags.map(t => `<span class="tgdd-spec-chip" title="${t.replace(/"/g, '&quot;')}">${t}</span>`).join('')}
                        </div>

                        <div class="tgdd-price-block">
                            <div class="tgdd-price-current tabular-nums">${formatVnd(price)}</div>
                            ${oldPrice > price ? `
                                <div class="tgdd-price-old-row tabular-nums">
                                    <span class="tgdd-price-old">${formatVnd(oldPrice)}</span>
                                    <span class="tgdd-price-pct">-${discountPct}%</span>
                                </div>
                            ` : ''}
                        </div>

                        <div class="tgdd-rating-row">
                            <span><span class="tgdd-star">★</span> 4.9 • ${stockSummaryLine}</span>
                        </div>

                        ${canBuy ? `
                            <div class="tgdd-card-actions">
                                <button type="button" class="btn btn-cart-soft btn-add-cart"
                                    data-id="${p.id}"
                                    data-name="${safeName}"
                                    data-price="${price}"
                                    data-img="${img}"
                                    title="Thêm vào giỏ hàng">
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
                                    <span>Thêm giỏ</span>
                                </button>
                                <button type="button" class="btn btn-primary btn-buy-now"
                                    data-id="${p.id}"
                                    data-name="${safeName}"
                                    data-price="${price}"
                                    data-img="${img}">
                                    Mua ngay
                                </button>
                            </div>
                        ` : `
                            <a href="detailproductuser.html?id=${p.id}" class="btn btn-secondary btn-sm" style="width: 100%; font-weight: 600; border-radius: 6px; padding: 7px 10px;">
                                Xem thông số
                            </a>
                        `}

                        ${groupType !== 'ACCESSORY' ? `
                            <button type="button" class="btn-compare-toggle ${isCompared ? 'active' : ''}" data-compare-id="${p.id}">
                                ${isCompared ? '✓ Đã chọn so sánh' : '+ So sánh cấu hình'}
                            </button>
                        ` : ''}
                    </article>
                `;
            }).join('');

            productsGrid.querySelectorAll('.btn-buy-now').forEach(btn => {
                btn.addEventListener('click', () => {
                    cart.buyNow({
                        id: btn.dataset.id,
                        name: btn.dataset.name,
                        price: parseFloat(btn.dataset.price) || 0,
                        image: btn.dataset.img
                    }, 1);
                });
            });

            productsGrid.querySelectorAll('.btn-add-cart').forEach(btn => {
                btn.addEventListener('click', () => {
                    cart.addItem({
                        id: btn.dataset.id,
                        name: btn.dataset.name,
                        price: parseFloat(btn.dataset.price) || 0,
                        image: btn.dataset.img
                    }, 1);
                });
            });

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

    groupTypeTabs?.querySelectorAll('[data-group]').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedGroup = btn.dataset.group || 'ALL';
            selectedCategory = '';
            selectedBrand = '';
            selectedPriceKey = '';
            renderFilterPills();
            renderPricePills();
            loadProducts(0);
        });
    });

    document.getElementById('btnCatalogLocation')?.addEventListener('click', () => {
        window.openHkLocationModal?.();
    });

    chkInStockOnly?.addEventListener('change', () => {
        inStockOnly = chkInStockOnly.checked;
        loadProducts(0);
    });

    window.addEventListener('hk:location-changed', () => {
        loadProducts(0);
    });

    sortLinksGroup?.querySelectorAll('[data-sort]').forEach(btn => {
        btn.addEventListener('click', () => {
            sortMode = btn.dataset.sort || 'featured';
            loadProducts(0);
        });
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
