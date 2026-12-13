import React from 'react';
import { RotateCcw, Wrench } from 'lucide-react';
import { FilterPopover } from './FilterPopover.jsx';
import { PriceRangeSlider, formatShortPriceRange, getPriceBounds } from './PriceRangeSlider.jsx';
import { BrandLogoTile } from './BrandLogoTile.jsx';

const GROUP_OPTIONS = [
    { value: 'ALL', label: 'Tất cả sản phẩm' },
    { value: 'LAPTOP', label: 'Laptop' },
    { value: 'PC', label: 'PC & Màn hình' },
    { value: 'ACCESSORY', label: 'Phụ kiện & Linh kiện' }
];

const SORT_OPTIONS = [
    { value: 'featured', label: 'Nổi bật' },
    { value: 'newest', label: 'Mới nhất' },
    { value: 'price_asc', label: 'Giá thấp - cao' },
    { value: 'price_desc', label: 'Giá cao - thấp' }
];

export function CatalogFilterBar({
    selectedGroup,
    onSelectGroup,
    selectedBrand,
    visibleBrands,
    onSelectBrand,
    selectedCategory,
    visibleCategories,
    onSelectCategory,
    priceRange,
    onChangePriceRange,
    sortMode,
    onChangeSortMode,
    inStockOnly,
    onToggleInStock,
    hasActiveFilter,
    onResetFilters
}) {
    const activeGroupObj = GROUP_OPTIONS.find((g) => g.value === selectedGroup);
    const activeBrandObj = visibleBrands.find((b) => String(b.id) === String(selectedBrand));
    const activeCategoryObj = visibleCategories.find((c) => String(c.id) === String(selectedCategory));
    const activeSortObj = SORT_OPTIONS.find((s) => s.value === sortMode);

    const { maxLimit } = getPriceBounds(selectedGroup);
    const activePriceLabel = formatShortPriceRange(priceRange?.min, priceRange?.max, maxLimit);
    const hasPriceFilter = Boolean(activePriceLabel);

    const openQuickRepair = () => {
        window.dispatchEvent(new CustomEvent('hk:quick-repair-open'));
    };

    return (
        <section className="onlap-filter-strip" aria-label="Bộ lọc sản phẩm">
            <div className="container onlap-filter-inner">
                <div className="onlap-filter-row" aria-label="Lọc danh mục và thương hiệu">
                    <FilterPopover
                        label="Ngành hàng"
                        activeLabel={selectedGroup !== 'ALL' ? activeGroupObj?.label : ''}
                        isActive={selectedGroup !== 'ALL'}
                        ariaLabel="Lọc theo ngành hàng"
                    >
                        {({ close }) => (
                            <div className="filter-options-grid filter-options-grid--2">
                                {GROUP_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        className={`filter-option-chip ${selectedGroup === opt.value ? 'active' : ''}`}
                                        onClick={() => {
                                            onSelectGroup(opt.value);
                                            close();
                                        }}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </FilterPopover>

                    <FilterPopover
                        label="Thương hiệu"
                        activeLabel={activeBrandObj ? (activeBrandObj.nameBrands || activeBrandObj.name) : ''}
                        isActive={Boolean(selectedBrand)}
                        ariaLabel="Lọc theo thương hiệu"
                        panelClassName="filter-popover-panel--brands"
                    >
                        {({ close }) => (
                            <div className="filter-brands-panel">
                                <div className="filter-brands-head">
                                    <span className="filter-brands-title">Chọn thương hiệu</span>
                                    <button
                                        type="button"
                                        className={`filter-brands-all-btn ${!selectedBrand ? 'active' : ''}`}
                                        onClick={() => {
                                            onSelectBrand('');
                                            close();
                                        }}
                                    >
                                        Tất cả hãng
                                    </button>
                                </div>
                                <div className="filter-brand-grid">
                                    {visibleBrands.map((b) => (
                                        <BrandLogoTile
                                            key={b.id}
                                            brand={b}
                                            active={String(selectedBrand) === String(b.id)}
                                            onSelect={() => {
                                                onSelectBrand(String(b.id));
                                                close();
                                            }}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </FilterPopover>

                    <FilterPopover
                        label="Nhu cầu"
                        activeLabel={activeCategoryObj ? (activeCategoryObj.nameCategories || activeCategoryObj.name) : ''}
                        isActive={Boolean(selectedCategory)}
                        ariaLabel="Lọc theo nhu cầu sử dụng"
                        panelClassName="filter-popover-panel--wide"
                    >
                        {({ close }) => (
                            <div className="filter-options-grid filter-options-grid--2">
                                <button
                                    type="button"
                                    className={`filter-option-chip ${!selectedCategory ? 'active' : ''}`}
                                    onClick={() => {
                                        onSelectCategory('');
                                        close();
                                    }}
                                >
                                    Tất cả nhu cầu
                                </button>
                                {visibleCategories.map((c) => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        className={`filter-option-chip ${String(selectedCategory) === String(c.id) ? 'active' : ''}`}
                                        onClick={() => {
                                            onSelectCategory(String(c.id));
                                            close();
                                        }}
                                    >
                                        {c.nameCategories || c.name}
                                    </button>
                                ))}
                            </div>
                        )}
                    </FilterPopover>

                    <FilterPopover
                        label="Mức giá"
                        activeLabel={activePriceLabel}
                        isActive={hasPriceFilter}
                        align="left"
                        panelClassName="filter-popover-panel--price"
                        ariaLabel="Lọc theo khoảng giá"
                    >
                        {({ close }) => (
                            <PriceRangeSlider
                                groupType={selectedGroup}
                                minPrice={priceRange?.min ?? null}
                                maxPrice={priceRange?.max ?? null}
                                onApply={onChangePriceRange}
                                onReset={() => onChangePriceRange({ min: null, max: null })}
                                onClose={close}
                            />
                        )}
                    </FilterPopover>
                </div>

                <div className="onlap-filter-row" aria-label="Sắp xếp và tiện ích">
                    <FilterPopover
                        label="Sắp xếp"
                        activeLabel={sortMode !== 'featured' ? activeSortObj?.label : ''}
                        isActive={sortMode !== 'featured'}
                        align="right"
                        ariaLabel="Sắp xếp sản phẩm"
                    >
                        {({ close }) => (
                            <div className="filter-options-list">
                                {SORT_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        className={`filter-option-item ${sortMode === opt.value ? 'active' : ''}`}
                                        onClick={() => {
                                            onChangeSortMode(opt.value);
                                            close();
                                        }}
                                    >
                                        <span>{opt.label}</span>
                                        {sortMode === opt.value && <span className="filter-option-check" aria-hidden="true">✓</span>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </FilterPopover>

                    <label className={`onlap-filter-btn ${inStockOnly ? 'active' : ''}`}>
                        <input
                            type="checkbox"
                            className="onlap-filter-checkbox"
                            checked={inStockOnly}
                            onChange={(e) => onToggleInStock(e.target.checked)}
                        />
                        <span>Còn hàng</span>
                    </label>

                    <button type="button" className="onlap-repair-pill" onClick={openQuickRepair}>
                        <Wrench size={13} strokeWidth={2.2} aria-hidden="true" />
                        <span>Đặt lịch sửa chữa</span>
                    </button>

                    {hasActiveFilter && (
                        <button
                            type="button"
                            className="onlap-filter-btn onlap-reset-btn"
                            style={{ display: 'inline-flex' }}
                            onClick={onResetFilters}
                        >
                            <RotateCcw size={13} strokeWidth={2.2} aria-hidden="true" />
                            <span>Xóa lọc</span>
                        </button>
                    )}
                </div>
            </div>
        </section>
    );
}
