import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../../features/auth/AuthContext.jsx';
import { PriceRangeSlider, formatShortPriceRange } from '../PriceRangeSlider.jsx';
import { CatalogFilterBar } from '../CatalogFilterBar.jsx';
import { CompactRepairBanner } from '../CompactRepairBanner.jsx';
import { BrandLogoTile } from '../BrandLogoTile.jsx';
import { ProductCompareModal, buildComparisonRows } from '../ProductCompare.jsx';
import { HeroMegaMenu } from '../HeroMegaMenu.jsx';
import { ActiveFilterToolbar } from '../ActiveFilterToolbar.jsx';

describe('Catalog filter bar, dual-thumb price slider & compact repair banner', () => {
    it('formats short Vietnamese price ranges accurately', () => {
        expect(formatShortPriceRange(null, null, 50000000)).toBe('');
        expect(formatShortPriceRange(0, 50000000, 50000000)).toBe('');
        expect(formatShortPriceRange(0, 10000000, 50000000)).toBe('Dưới 10tr');
        expect(formatShortPriceRange(20000000, 50000000, 50000000)).toBe('Từ 20tr');
        expect(formatShortPriceRange(10000000, 25000000, 50000000)).toBe('10tr – 25tr');
        expect(formatShortPriceRange(500000, 1500000, 5000000)).toBe('500k – 1.5tr');
    });

    it('clamps min/max thumbs and applies preset & custom ranges in PriceRangeSlider', () => {
        const onApply = vi.fn();
        const onReset = vi.fn();
        render(
            <PriceRangeSlider
                groupType="LAPTOP"
                minPrice={10000000}
                maxPrice={20000000}
                onApply={onApply}
                onReset={onReset}
            />
        );

        const minInput = screen.getByLabelText('Giá tối thiểu');
        const maxInput = screen.getByLabelText('Giá tối đa');

        // Try pushing min past max — must clamp to max - step (19,500,000)
        fireEvent.change(minInput, { target: { value: '30000000' } });
        expect(Number(minInput.value)).toBe(19500000);

        // Apply custom slider range
        fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
        expect(onApply).toHaveBeenCalledWith({ min: 19500000, max: 20000000 });

        // Click quick preset chip
        fireEvent.click(screen.getByRole('button', { name: 'Dưới 10tr' }));
        expect(onApply).toHaveBeenLastCalledWith({ min: null, max: 10000000 });

        // Reset slider
        fireEvent.click(screen.getByRole('button', { name: 'Đặt lại' }));
        expect(onReset).toHaveBeenCalledTimes(1);
    });

    it('opens filter popovers and selects group / opens price slider in CatalogFilterBar', () => {
        const onSelectGroup = vi.fn();
        const onChangePriceRange = vi.fn();

        render(
            <CatalogFilterBar
                selectedGroup="ALL"
                onSelectGroup={onSelectGroup}
                selectedBrand=""
                visibleBrands={[{ id: 1, nameBrands: 'Dell' }, { id: 2, nameBrands: 'Asus' }]}
                onSelectBrand={vi.fn()}
                selectedCategory=""
                visibleCategories={[{ id: 10, nameCategories: 'Laptop Gaming' }]}
                onSelectCategory={vi.fn()}
                priceRange={{ min: null, max: null }}
                onChangePriceRange={onChangePriceRange}
                sortMode="featured"
                onChangeSortMode={vi.fn()}
                inStockOnly={false}
                onToggleInStock={vi.fn()}
                hasActiveFilter={false}
                onResetFilters={vi.fn()}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Lọc theo ngành hàng/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Laptop' }));
        expect(onSelectGroup).toHaveBeenCalledWith('LAPTOP');

        fireEvent.click(screen.getByRole('button', { name: /Lọc theo khoảng giá/i }));
        expect(screen.getByLabelText('Giá tối thiểu')).toBeTruthy();
        expect(screen.getByLabelText('Giá tối đa')).toBeTruthy();
    });

    it('dispatches hk:quick-repair-open with selected service from CompactRepairBanner', () => {
        const listener = vi.fn();
        window.addEventListener('hk:quick-repair-open', listener);

        render(<CompactRepairBanner />);
        fireEvent.click(screen.getByRole('button', { name: /Vệ sinh & Tra keo/i }));

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener.mock.calls[0][0].detail).toEqual({
            serviceType: 'Vệ sinh & Tra keo tản nhiệt (150.000đ)'
        });

        window.removeEventListener('hk:quick-repair-open', listener);
    });

    it('renders BrandLogoTile with uploaded logo image and falls back cleanly to styled wordmark', () => {
        const onSelect = vi.fn();
        const { rerender } = render(
            <BrandLogoTile
                brand={{ id: 1, nameBrands: 'Dell', logo: 'https://example.com/dell.png' }}
                onSelect={onSelect}
            />
        );

        const img = screen.getByRole('img', { name: 'Dell' });
        expect(img.getAttribute('src')).toBe('https://example.com/dell.png');

        // Image error falls back to styled wordmark
        fireEvent.error(img);
        expect(screen.getByText('DELL')).toBeTruthy();

        // Inline SVG placeholder skips boxed SVG and renders clean borderless wordmark
        rerender(<BrandLogoTile brand={{ id: 3, nameBrands: 'Lenovo', logo: 'data:image/svg+xml,<svg/>' }} onSelect={onSelect} />);
        expect(screen.queryByRole('img')).toBeNull();
        expect(screen.getByText('LENOVO')).toBeTruthy();

        rerender(<BrandLogoTile brand={{ id: 2, nameBrands: 'Asus' }} onSelect={onSelect} />);
        expect(screen.getByText('ASUS')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Asus' }));
        expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it('builds structured spec diff rows and highlights best price in ProductCompareModal', () => {
        const comparedProducts = [
            {
                id: 1,
                slug: 'dell-7490',
                name: 'Dell Latitude 7490',
                img: 'https://example.com/1.jpg',
                price: 8990000,
                specs: 'CPU: Core i7 | RAM: 16GB | SSD: 512GB',
                stockSummaryLine: 'Còn hàng'
            },
            {
                id: 2,
                slug: 'macbook-m3',
                name: 'MacBook Air M3',
                img: 'https://example.com/2.jpg',
                price: 26990000,
                specs: 'CPU: Apple M3 | RAM: 16GB | SSD: 256GB',
                stockSummaryLine: 'Còn hàng'
            }
        ];

        const rows = buildComparisonRows(comparedProducts);
        expect(rows.find((r) => r.key === 'cpu')?.isDiff).toBe(true);
        expect(rows.find((r) => r.key === 'ram')?.isDiff).toBe(false);
        expect(rows.find((r) => r.key === 'storage')?.isDiff).toBe(true);

        render(
            <MemoryRouter>
                <ProductCompareModal
                    open
                    items={comparedProducts}
                    onClose={vi.fn()}
                    onRemove={vi.fn()}
                />
            </MemoryRouter>
        );

        expect(screen.getByText('Giá tốt nhất')).toBeTruthy();
        expect(screen.getByText('Bộ nhớ RAM')).toBeTruthy();

        // Toggle "Chỉ hiện điểm khác biệt" hides identical RAM row
        fireEvent.click(screen.getByLabelText('Chỉ hiện điểm khác biệt'));
        expect(screen.queryByText('Bộ nhớ RAM')).toBeNull();
        expect(screen.getByText('Vi xử lý (CPU)')).toBeTruthy();
    });

    it('opens large hover mega menu in HeroMegaMenu and applies brand filter on click', () => {
        const onApplyFilter = vi.fn();
        render(
            <MemoryRouter>
                <AuthProvider>
                    <HeroMegaMenu
                        brands={[
                            { id: 1, nameBrands: 'Dell' },
                            { id: 2, nameBrands: 'Asus' }
                        ]}
                        categories={[
                            { id: 10, nameCategories: 'Laptop Gaming', groupType: 'LAPTOP' }
                        ]}
                        onApplyFilter={onApplyFilter}
                        onChangeSortMode={vi.fn()}
                        onToggleInStock={vi.fn()}
                    />
                </AuthProvider>
            </MemoryRouter>
        );

        const sidebarLaptopBtn = screen.getAllByRole('button', { name: /^Laptop$/i })
            .find((btn) => btn.classList.contains('hero-cat-item'));
        fireEvent.mouseEnter(sidebarLaptopBtn);

        // Large white mega panel renders brand logo grid + usage needs + price slider
        expect(screen.getByText('Hãng Laptop')).toBeTruthy();
        expect(screen.getByText('Nhu cầu sử dụng')).toBeTruthy();
        expect(screen.getByLabelText('Giá tối thiểu')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Dell' }));
        expect(onApplyFilter).toHaveBeenCalledWith({
            group: 'LAPTOP',
            brand: '1',
            category: ''
        });
    });

    it('displays removable active filter chips in ActiveFilterToolbar', () => {
        const onRemoveFilter = vi.fn();
        render(
            <ActiveFilterToolbar
                totalElements={8}
                headingLabel="Laptop chính hãng"
                selectedGroup="LAPTOP"
                selectedBrand="1"
                brands={[{ id: 1, nameBrands: 'Dell' }]}
                priceRange={{ min: 10000000, max: 20000000 }}
                onRemoveFilter={onRemoveFilter}
                onResetFilters={vi.fn()}
            />
        );

        expect(screen.getByText('Hãng: Dell')).toBeTruthy();
        expect(screen.getByText('Giá: 10tr – 20tr')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Bỏ lọc Hãng: Dell' }));
        expect(onRemoveFilter).toHaveBeenCalledWith('brand');
    });
});
