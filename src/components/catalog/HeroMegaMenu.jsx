import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Award,
    ChevronLeft,
    ChevronRight,
    Headphones,
    Laptop,
    LayoutGrid,
    Monitor,
    Package,
    ShieldCheck,
    SlidersHorizontal,
    User,
    Wrench,
    X
} from 'lucide-react';
import { CONFIG, STORE_INFO } from '../../lib/config.js';
import {
    ACCESSORY_BRAND_SET,
    BRAND_COLORS,
    getStoreOpenStatus,
    inferCategoryGroup
} from '../../lib/catalog-helpers.js';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { BrandLogoTile } from './BrandLogoTile.jsx';
import { PriceRangeSlider } from './PriceRangeSlider.jsx';

const HERO_SLIDES = [
    {
        id: 'dell-7490',
        to: '/san-pham/laptop-dell-latitude-7490',
        img: 'https://hethong.24hlaptop.com/image_event/laptop-dell-latitude-7490-1741774237237.jpg',
        alt: 'Laptop Dell Latitude 7490'
    },
    {
        id: 'dell-5500',
        to: '/san-pham/laptop-dell-latitude-5500',
        img: 'https://hethong.24hlaptop.com/image_event/laptop-dell-latitude-5500-1741774260012.jpg',
        alt: 'Laptop Dell Latitude 5500'
    }
];

const SIDEBAR_ITEMS = [
    { key: 'LAPTOP', label: 'Laptop', group: 'LAPTOP', Icon: Laptop, hasPanel: true },
    { key: 'PC', label: 'PC & Màn hình', group: 'PC', Icon: Monitor, hasPanel: true },
    { key: 'ACCESSORY', label: 'Phụ kiện & Linh kiện', group: 'ACCESSORY', Icon: Headphones, hasPanel: true },
    { key: 'BRANDS', label: 'Thương hiệu nổi bật', group: 'ALL', Icon: Award, hasPanel: true },
    { key: 'PRICE', label: 'Lọc theo Mức giá', group: 'ALL', Icon: SlidersHorizontal, hasPanel: true },
    { key: 'REPAIR', label: 'Sửa chữa & Bảo dưỡng', action: 'repair', Icon: Wrench, hasPanel: false },
    { key: 'WARRANTY', label: 'Tra cứu bảo hành', to: CONFIG.ROUTES.WARRANTY, Icon: ShieldCheck, hasPanel: false }
];

const QUICK_REPAIR_ITEMS = [
    { key: 'Kiểm tra lỗi tổng quát (Miễn phí)', label: 'Kiểm tra lỗi tổng quát', price: 'Miễn phí' },
    { key: 'Vệ sinh & Tra keo tản nhiệt (150.000đ)', label: 'Vệ sinh & Tra keo MX-4', price: '150k' },
    { key: 'Nâng cấp RAM / Ổ cứng SSD', label: 'Nâng cấp RAM / SSD', price: 'Miễn phí lắp' }
];

function scrollToCatalog() {
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function openQuickRepair(serviceType = '') {
    window.dispatchEvent(new CustomEvent('hk:quick-repair-open', {
        detail: serviceType ? { serviceType } : undefined
    }));
}

export function HeroMegaMenu({
    brands = [],
    categories = [],
    selectedGroup = 'ALL',
    selectedBrand = '',
    selectedCategory = '',
    priceRange = { min: null, max: null },
    sortMode = 'featured',
    inStockOnly = false,
    onApplyFilter,
    onChangeSortMode,
    onToggleInStock
}) {
    const { user, isAdmin, openAuthModal } = useAuth();
    const [activeSlide, setActiveSlide] = useState(0);
    const [bannerPaused, setBannerPaused] = useState(false);

    // Desktop hover mega menu state
    const [hoveredKey, setHoveredKey] = useState(null);
    const closeTimerRef = useRef(null);
    const heroRef = useRef(null);

    // Mobile drawer state
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [mobileGroupTab, setMobileGroupTab] = useState('LAPTOP');

    const showroomStatus = getStoreOpenStatus(STORE_INFO.hours);

    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const scheduleClose = useCallback(() => {
        clearCloseTimer();
        closeTimerRef.current = setTimeout(() => {
            setHoveredKey(null);
        }, 160);
    }, [clearCloseTimer]);

    useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

    // Escape closes mega menu & mobile drawer
    useEffect(() => {
        if (!hoveredKey && !mobileDrawerOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setHoveredKey(null);
                setMobileDrawerOpen(false);
            }
        };
        const onPointerDown = (e) => {
            if (hoveredKey && heroRef.current && !heroRef.current.contains(e.target)) {
                setHoveredKey(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('pointerdown', onPointerDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('pointerdown', onPointerDown);
        };
    }, [hoveredKey, mobileDrawerOpen]);

    // Auto-rotate hero slides (pauses on hover, open mega menu, or reduced motion)
    useEffect(() => {
        if (bannerPaused || hoveredKey) return undefined;
        if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            return undefined;
        }
        const timer = setInterval(() => {
            setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
        }, 5500);
        return () => clearInterval(timer);
    }, [bannerPaused, hoveredKey]);

    const activeSidebarItem = SIDEBAR_ITEMS.find((i) => i.key === hoveredKey) || null;
    const panelGroup = activeSidebarItem?.group || 'ALL';

    const getGroupBrands = useCallback((grp) => brands.filter((b) => {
        const upper = String(b.nameBrands || b.name || '').toUpperCase();
        if (grp === 'ACCESSORY') return ACCESSORY_BRAND_SET.has(upper) || !BRAND_COLORS[upper];
        if (grp === 'LAPTOP') return !ACCESSORY_BRAND_SET.has(upper);
        return true;
    }), [brands]);

    const getGroupCategories = useCallback((grp) => categories.filter((c) => (
        grp === 'ALL' || inferCategoryGroup(c) === grp
    )), [categories]);

    const panelBrands = useMemo(() => getGroupBrands(panelGroup), [getGroupBrands, panelGroup]);
    const panelCategories = useMemo(() => getGroupCategories(panelGroup), [getGroupCategories, panelGroup]);

    const mobileBrands = useMemo(() => getGroupBrands(mobileGroupTab), [getGroupBrands, mobileGroupTab]);
    const mobileCategories = useMemo(() => getGroupCategories(mobileGroupTab), [getGroupCategories, mobileGroupTab]);

    const applyAndClose = (patch) => {
        onApplyFilter?.(patch);
        setHoveredKey(null);
        setMobileDrawerOpen(false);
        scrollToCatalog();
    };

    return (
        <section className="hero-shell" aria-label="Danh mục và chương trình nổi bật">
            <div className="container">
                {/* Mobile Compact Category Bar (< 900px) */}
                <div className="hero-mobile-bar">
                    <button
                        type="button"
                        className="hero-mobile-cat-btn"
                        onClick={() => setMobileDrawerOpen(true)}
                    >
                        <LayoutGrid size={16} strokeWidth={2.2} aria-hidden="true" />
                        <span>Danh mục &amp; Lọc</span>
                    </button>
                    <div className="hero-mobile-chips" role="group" aria-label="Chọn nhanh ngành hàng">
                        {[
                            { value: 'ALL', label: 'Tất cả' },
                            { value: 'LAPTOP', label: 'Laptop' },
                            { value: 'PC', label: 'PC & Màn hình' },
                            { value: 'ACCESSORY', label: 'Phụ kiện' }
                        ].map((chip) => (
                            <button
                                key={chip.value}
                                type="button"
                                className={`hero-mobile-chip ${selectedGroup === chip.value ? 'active' : ''}`}
                                onClick={() => onApplyFilter?.({ group: chip.value, brand: '', category: '', price: { min: null, max: null } })}
                            >
                                {chip.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Desktop 3-Column CellphoneS-Inspired Hero Grid */}
                <div
                    ref={heroRef}
                    className="hero-mega-grid"
                    onMouseLeave={scheduleClose}
                >
                    {/* Column 1: Left Category Sidebar */}
                    <aside className="hero-cat-sidebar" aria-label="Danh mục sản phẩm">
                        <ul className="hero-cat-list">
                            {SIDEBAR_ITEMS.map((item) => {
                                const IconComp = item.Icon;
                                const isHovered = hoveredKey === item.key;
                                const isGroupSelected = item.hasPanel && item.group !== 'ALL' && selectedGroup === item.group;

                                if (item.to) {
                                    return (
                                        <li key={item.key}>
                                            <Link
                                                to={item.to}
                                                className="hero-cat-item"
                                                onMouseEnter={() => {
                                                    clearCloseTimer();
                                                    setHoveredKey(null);
                                                }}
                                            >
                                                <span className="hero-cat-item-left">
                                                    <IconComp size={16} strokeWidth={2} aria-hidden="true" />
                                                    <span>{item.label}</span>
                                                </span>
                                                <ChevronRight size={14} className="hero-cat-arrow" aria-hidden="true" />
                                            </Link>
                                        </li>
                                    );
                                }

                                if (item.action === 'repair') {
                                    return (
                                        <li key={item.key}>
                                            <button
                                                type="button"
                                                className="hero-cat-item"
                                                onMouseEnter={() => {
                                                    clearCloseTimer();
                                                    setHoveredKey(null);
                                                }}
                                                onClick={() => openQuickRepair()}
                                            >
                                                <span className="hero-cat-item-left">
                                                    <IconComp size={16} strokeWidth={2} aria-hidden="true" />
                                                    <span>{item.label}</span>
                                                </span>
                                                <ChevronRight size={14} className="hero-cat-arrow" aria-hidden="true" />
                                            </button>
                                        </li>
                                    );
                                }

                                return (
                                    <li key={item.key}>
                                        <button
                                            type="button"
                                            className={`hero-cat-item ${isHovered ? 'is-hovered' : ''} ${isGroupSelected ? 'is-selected' : ''}`}
                                            aria-expanded={isHovered}
                                            aria-haspopup="true"
                                            onMouseEnter={() => {
                                                clearCloseTimer();
                                                setHoveredKey(item.key);
                                            }}
                                            onFocus={() => {
                                                clearCloseTimer();
                                                setHoveredKey(item.key);
                                            }}
                                            onClick={() => {
                                                if (item.group !== 'ALL') {
                                                    applyAndClose({ group: item.group, brand: '', category: '', price: { min: null, max: null } });
                                                } else {
                                                    setHoveredKey((prev) => (prev === item.key ? null : item.key));
                                                }
                                            }}
                                        >
                                            <span className="hero-cat-item-left">
                                                <IconComp size={16} strokeWidth={2} aria-hidden="true" />
                                                <span>{item.label}</span>
                                            </span>
                                            <ChevronRight size={14} className="hero-cat-arrow" aria-hidden="true" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </aside>

                    {/* Column 2: Clean 2-Image Hero Banner Slider */}
                    <div
                        className="hero-banner-stage"
                        onMouseEnter={() => setBannerPaused(true)}
                        onMouseLeave={() => setBannerPaused(false)}
                    >
                        <div className="hero-slide-viewport">
                            {HERO_SLIDES.map((slide, idx) => {
                                const isActive = activeSlide === idx;
                                return (
                                    <Link
                                        key={slide.id}
                                        to={slide.to}
                                        className={`hero-slide-link hero-slide-layer ${isActive ? 'is-active' : ''}`}
                                        aria-label={`Xem ${slide.alt}`}
                                        aria-hidden={!isActive}
                                        tabIndex={isActive ? 0 : -1}
                                    >
                                        <img
                                            src={slide.img}
                                            alt={slide.alt}
                                            className="hero-slide-img"
                                            fetchPriority={idx === 0 ? 'high' : 'auto'}
                                        />
                                    </Link>
                                );
                            })}

                            <button
                                type="button"
                                className="hero-slide-nav hero-slide-nav--prev"
                                aria-label="Banner trước"
                                onClick={() => setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                            >
                                <ChevronLeft size={18} />
                            </button>
                            <button
                                type="button"
                                className="hero-slide-nav hero-slide-nav--next"
                                aria-label="Banner tiếp theo"
                                onClick={() => setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)}
                            >
                                <ChevronRight size={18} />
                            </button>

                            <div className="hero-slide-dots" role="tablist" aria-label="Chuyển ảnh banner">
                                {HERO_SLIDES.map((slide, idx) => (
                                    <button
                                        key={slide.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={activeSlide === idx}
                                        aria-label={slide.alt}
                                        className={`hero-slide-dot ${activeSlide === idx ? 'active' : ''}`}
                                        onClick={() => setActiveSlide(idx)}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Column 3: Right Utility Rail (Account + Quick Repair Showroom) */}
                    <aside className="hero-right-rail" aria-label="Tiện ích nhanh">
                        <div className="hero-utility-card">
                            {user ? (
                                <>
                                    <div className="hero-account-head">
                                        <span className="hero-account-avatar" aria-hidden="true">
                                            {(user.accountname || 'U').charAt(0).toUpperCase()}
                                        </span>
                                        <div className="hero-account-meta">
                                            <span className="hero-account-greet">Xin chào,</span>
                                            <strong className="hero-account-name">{user.accountname}</strong>
                                        </div>
                                    </div>
                                    <div className="hero-account-links">
                                        {isAdmin ? (
                                            <Link
                                                to={CONFIG.ROUTES.ADMIN_DASHBOARD}
                                                className="hero-quick-link"
                                                style={{ gridColumn: '1 / -1', borderColor: 'var(--brand-blue)', color: 'var(--brand-blue)' }}
                                            >
                                                <ShieldCheck size={14} aria-hidden="true" />
                                                <span>Bảng điều khiển Quản trị</span>
                                            </Link>
                                        ) : (
                                            <>
                                                <Link to={CONFIG.ROUTES.ORDERS} className="hero-quick-link">
                                                    <Package size={14} aria-hidden="true" />
                                                    <span>Đơn hàng</span>
                                                </Link>
                                                <Link to={CONFIG.ROUTES.WARRANTY} className="hero-quick-link">
                                                    <ShieldCheck size={14} aria-hidden="true" />
                                                    <span>Bảo hành</span>
                                                </Link>
                                            </>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="hero-account-head">
                                        <span className="hero-account-avatar hero-account-avatar--guest" aria-hidden="true">
                                            <User size={16} />
                                        </span>
                                        <div className="hero-account-meta">
                                            <strong className="hero-account-name">Chào mừng đến HK COMPUTER</strong>
                                            <span className="hero-account-greet">Theo dõi đơn &amp; bảo hành điện tử</span>
                                        </div>
                                    </div>
                                    <div className="hero-account-actions">
                                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>
                                            Đăng nhập
                                        </button>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openAuthModal('register')}>
                                            Đăng ký
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="hero-utility-card hero-repair-rail-card">
                            <div className="hero-repair-rail-head">
                                <span className="hero-repair-rail-title">Showroom &amp; Sửa chữa</span>
                                <span className={`hero-status-dot ${showroomStatus.open ? 'is-open' : ''}`}>
                                    {showroomStatus.open ? 'Đang mở' : 'Ngoài giờ'}
                                </span>
                            </div>
                            <ul className="hero-repair-rail-list">
                                {QUICK_REPAIR_ITEMS.map((srv) => (
                                    <li key={srv.key}>
                                        <button type="button" className="hero-repair-rail-row" onClick={() => openQuickRepair(srv.key)}>
                                            <span>{srv.label}</span>
                                            <strong className="tabular-nums">{srv.price}</strong>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <button type="button" className="btn btn-accent btn-sm hero-repair-rail-cta" onClick={() => openQuickRepair()}>
                                <Wrench size={14} aria-hidden="true" />
                                <span>Đặt lịch sửa chữa</span>
                            </button>
                        </div>
                    </aside>

                    {/* Large White Mega Menu Flyout Panel (Covers Banner + Right Rail on Hover) */}
                    {activeSidebarItem && (
                        <div
                            className="hero-mega-panel"
                            role="dialog"
                            aria-label={`Bộ lọc ${activeSidebarItem.label}`}
                            onMouseEnter={clearCloseTimer}
                            onMouseLeave={scheduleClose}
                        >
                            <div className="hero-mega-panel-cols">
                                {/* Col 1: Brand Logo Grid */}
                                <div className="hero-mega-col">
                                    <div className="hero-mega-col-head">
                                        <h3 className="hero-mega-col-title">
                                            {panelGroup === 'LAPTOP'
                                                ? 'Hãng Laptop'
                                                : (panelGroup === 'PC'
                                                    ? 'Hãng PC & Màn hình'
                                                    : (panelGroup === 'ACCESSORY' ? 'Hãng Phụ kiện' : 'Thương hiệu nổi bật'))}
                                        </h3>
                                        <button
                                            type="button"
                                            className="hero-mega-view-all"
                                            onClick={() => applyAndClose({ group: panelGroup, brand: '', category: '' })}
                                        >
                                            Xem tất cả
                                        </button>
                                    </div>
                                    <div className="hero-mega-brand-grid">
                                        {panelBrands.map((b) => (
                                            <BrandLogoTile
                                                key={b.id}
                                                brand={b}
                                                active={selectedGroup === panelGroup && String(selectedBrand) === String(b.id)}
                                                onSelect={() => applyAndClose({
                                                    group: panelGroup,
                                                    brand: String(b.id),
                                                    category: ''
                                                })}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Col 2: Category / Usage Needs */}
                                <div className="hero-mega-col">
                                    <div className="hero-mega-col-head">
                                        <h3 className="hero-mega-col-title">Nhu cầu sử dụng</h3>
                                    </div>
                                    <div className="hero-mega-cat-grid">
                                        <button
                                            type="button"
                                            className={`hero-mega-chip ${selectedGroup === panelGroup && !selectedCategory ? 'active' : ''}`}
                                            onClick={() => applyAndClose({ group: panelGroup, category: '' })}
                                        >
                                            Tất cả {activeSidebarItem.group === 'ALL' ? 'sản phẩm' : activeSidebarItem.label}
                                        </button>
                                        {panelCategories.map((c) => (
                                            <button
                                                key={c.id}
                                                type="button"
                                                className={`hero-mega-chip ${String(selectedCategory) === String(c.id) ? 'active' : ''}`}
                                                onClick={() => applyAndClose({
                                                    group: panelGroup,
                                                    category: String(c.id)
                                                })}
                                            >
                                                {c.nameCategories || c.name}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="hero-mega-quick-row">
                                        <span className="hero-mega-col-title">Lọc nhanh</span>
                                        <div className="hero-mega-cat-grid">
                                            <button
                                                type="button"
                                                className={`hero-mega-chip ${inStockOnly ? 'active' : ''}`}
                                                onClick={() => {
                                                    onToggleInStock?.(!inStockOnly);
                                                    setHoveredKey(null);
                                                    scrollToCatalog();
                                                }}
                                            >
                                                Chỉ hiện còn hàng
                                            </button>
                                            <button
                                                type="button"
                                                className={`hero-mega-chip ${sortMode === 'price_asc' ? 'active' : ''}`}
                                                onClick={() => {
                                                    onChangeSortMode?.('price_asc');
                                                    setHoveredKey(null);
                                                    scrollToCatalog();
                                                }}
                                            >
                                                Giá thấp → cao
                                            </button>
                                            <button
                                                type="button"
                                                className={`hero-mega-chip ${sortMode === 'newest' ? 'active' : ''}`}
                                                onClick={() => {
                                                    onChangeSortMode?.('newest');
                                                    setHoveredKey(null);
                                                    scrollToCatalog();
                                                }}
                                            >
                                                Mới nhất
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Col 3: Dual-Thumb Price Range Slider */}
                                <div className="hero-mega-col hero-mega-col--price">
                                    <PriceRangeSlider
                                        groupType={panelGroup}
                                        minPrice={priceRange?.min ?? null}
                                        maxPrice={priceRange?.max ?? null}
                                        onApply={(range) => applyAndClose({ group: panelGroup, price: range })}
                                        onReset={() => applyAndClose({ group: panelGroup, price: { min: null, max: null } })}
                                        onClose={() => setHoveredKey(null)}
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Mobile Filter & Category Sheet (< 900px) */}
            {mobileDrawerOpen && (
                <div
                    className="modal-backdrop active"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Danh mục và bộ lọc sản phẩm"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setMobileDrawerOpen(false);
                    }}
                >
                    <div className="modal-box mobile-mega-sheet">
                        <div className="mobile-mega-header">
                            <h3>Danh mục &amp; Bộ lọc</h3>
                            <button
                                type="button"
                                className="mobile-mega-close"
                                aria-label="Đóng"
                                onClick={() => setMobileDrawerOpen(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="mobile-mega-tabs">
                            {[
                                { key: 'ALL', label: 'Tất cả' },
                                { key: 'LAPTOP', label: 'Laptop' },
                                { key: 'PC', label: 'PC & Màn' },
                                { key: 'ACCESSORY', label: 'Phụ kiện' }
                            ].map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    className={`mobile-mega-tab ${mobileGroupTab === tab.key ? 'active' : ''}`}
                                    onClick={() => setMobileGroupTab(tab.key)}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="mobile-mega-body">
                            <div className="mobile-mega-section">
                                <span className="hero-mega-col-title">Thương hiệu</span>
                                <div className="hero-mega-brand-grid">
                                    {mobileBrands.map((b) => (
                                        <BrandLogoTile
                                            key={b.id}
                                            brand={b}
                                            active={String(selectedBrand) === String(b.id)}
                                            onSelect={() => applyAndClose({
                                                group: mobileGroupTab,
                                                brand: String(b.id),
                                                category: ''
                                            })}
                                        />
                                    ))}
                                </div>
                            </div>

                            <div className="mobile-mega-section">
                                <span className="hero-mega-col-title">Nhu cầu sử dụng</span>
                                <div className="hero-mega-cat-grid">
                                    {mobileCategories.map((c) => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            className={`hero-mega-chip ${String(selectedCategory) === String(c.id) ? 'active' : ''}`}
                                            onClick={() => applyAndClose({
                                                group: mobileGroupTab,
                                                category: String(c.id)
                                            })}
                                        >
                                            {c.nameCategories || c.name}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mobile-mega-section">
                                <PriceRangeSlider
                                    groupType={mobileGroupTab}
                                    minPrice={priceRange?.min ?? null}
                                    maxPrice={priceRange?.max ?? null}
                                    onApply={(range) => applyAndClose({ group: mobileGroupTab, price: range })}
                                    onReset={() => applyAndClose({ group: mobileGroupTab, price: { min: null, max: null } })}
                                    onClose={() => setMobileDrawerOpen(false)}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
