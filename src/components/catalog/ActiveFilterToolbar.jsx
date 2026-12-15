import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { formatShortPriceRange, getPriceBounds } from './PriceRangeSlider.jsx';

const GROUP_LABELS = {
    LAPTOP: 'Laptop',
    PC: 'PC & Màn hình',
    ACCESSORY: 'Phụ kiện & Linh kiện'
};

const SORT_OPTIONS = [
    { value: 'featured', label: 'Nổi bật' },
    { value: 'newest', label: 'Mới nhất' },
    { value: 'price_asc', label: 'Giá thấp - cao' },
    { value: 'price_desc', label: 'Giá cao - thấp' }
];

export function ActiveFilterToolbar({
    totalElements = 0,
    headingLabel = 'Sản phẩm chính hãng',
    loadError = false,
    selectedGroup = 'ALL',
    selectedBrand = '',
    brands = [],
    selectedCategory = '',
    categories = [],
    priceRange = { min: null, max: null },
    searchQuery = '',
    sortMode = 'featured',
    inStockOnly = false,
    onChangeSortMode,
    onToggleInStock,
    onRemoveFilter,
    onResetFilters
}) {
    const activeChips = [];

    if (selectedGroup !== 'ALL') {
        activeChips.push({
            key: 'group',
            label: GROUP_LABELS[selectedGroup] || selectedGroup
        });
    }
    if (selectedBrand) {
        const b = brands.find((x) => String(x.id) === String(selectedBrand));
        activeChips.push({
            key: 'brand',
            label: `Hãng: ${b?.nameBrands || b?.name || selectedBrand}`
        });
    }
    if (selectedCategory) {
        const c = categories.find((x) => String(x.id) === String(selectedCategory));
        activeChips.push({
            key: 'category',
            label: c?.nameCategories || c?.name || 'Danh mục'
        });
    }
    const { maxLimit } = getPriceBounds(selectedGroup);
    const priceLabel = formatShortPriceRange(priceRange?.min, priceRange?.max, maxLimit);
    if (priceLabel) {
        activeChips.push({
            key: 'price',
            label: `Giá: ${priceLabel}`
        });
    }
    if (searchQuery) {
        activeChips.push({
            key: 'search',
            label: `Từ khóa: "${searchQuery}"`
        });
    }

    const hasAny = activeChips.length > 0 || inStockOnly || sortMode !== 'featured';

    return (
        <div className="catalog-toolbar" aria-label="Sắp xếp và bộ lọc đang áp dụng">
            <div className="catalog-toolbar-top">
                <div className="catalog-toolbar-heading">
                    <h1 className="catalog-toolbar-title">{headingLabel}</h1>
                    <span className="catalog-toolbar-count tabular-nums">
                        {loadError ? 'Lỗi tải dữ liệu' : `${totalElements} sản phẩm`}
                    </span>
                </div>

                <div className="catalog-sort-group" role="group" aria-label="Sắp xếp sản phẩm">
                    {SORT_OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            className={`catalog-sort-btn ${sortMode === opt.value ? 'active' : ''}`}
                            onClick={() => onChangeSortMode?.(opt.value)}
                        >
                            {opt.label}
                        </button>
                    ))}
                    <label className={`catalog-sort-btn catalog-stock-toggle ${inStockOnly ? 'active' : ''}`}>
                        <input
                            type="checkbox"
                            checked={inStockOnly}
                            onChange={(e) => onToggleInStock?.(e.target.checked)}
                        />
                        <span>Còn hàng</span>
                    </label>
                </div>
            </div>

            {hasAny && (
                <div className="catalog-active-chips">
                    {activeChips.map((chip) => (
                        <span key={chip.key} className="catalog-active-chip">
                            <span>{chip.label}</span>
                            <button
                                type="button"
                                className="catalog-active-chip-remove"
                                aria-label={`Bỏ lọc ${chip.label}`}
                                onClick={() => onRemoveFilter?.(chip.key)}
                            >
                                <X size={12} strokeWidth={2.4} />
                            </button>
                        </span>
                    ))}
                    <button type="button" className="catalog-clear-all-btn" onClick={onResetFilters}>
                        <RotateCcw size={12} strokeWidth={2.2} aria-hidden="true" />
                        <span>Xóa bộ lọc</span>
                    </button>
                </div>
            )}
        </div>
    );
}
