import React, { useState } from 'react';
import { BRAND_COLORS } from '../../lib/catalog-helpers.js';
import { resolveMediaUrl } from '../../lib/utils.js';

const BRAND_WORDMARK_STYLE = {
    ASUS: { fontWeight: 800, letterSpacing: '0.12em', fontSize: '13px' },
    DELL: { fontWeight: 900, letterSpacing: '0.08em', fontSize: '14px' },
    HP: { fontWeight: 900, letterSpacing: '0.04em', fontSize: '15px', fontStyle: 'italic' },
    LENOVO: { fontWeight: 800, letterSpacing: '0.03em', fontSize: '13px' },
    ACER: { fontWeight: 800, letterSpacing: '0.06em', fontSize: '13.5px', textTransform: 'lowercase' },
    MSI: { fontWeight: 900, letterSpacing: '0.14em', fontSize: '14px', fontStyle: 'italic' },
    APPLE: { fontWeight: 700, letterSpacing: '-0.02em', fontSize: '13.5px' },
    MACBOOK: { fontWeight: 700, letterSpacing: '-0.02em', fontSize: '13px' },
    GIGABYTE: { fontWeight: 800, letterSpacing: '0.06em', fontSize: '11.5px' },
    SAMSUNG: { fontWeight: 800, letterSpacing: '0.08em', fontSize: '11.5px' },
    LOGITECH: { fontWeight: 800, letterSpacing: '0.02em', fontSize: '12.5px', textTransform: 'lowercase' },
    KEYCHRON: { fontWeight: 800, letterSpacing: '0.04em', fontSize: '11.5px' },
    HYPERX: { fontWeight: 900, letterSpacing: '0.08em', fontSize: '12.5px', fontStyle: 'italic' },
    KINGSTON: { fontWeight: 800, letterSpacing: '0.04em', fontSize: '11.5px' },
    ANKER: { fontWeight: 800, letterSpacing: '0.1em', fontSize: '13px' },
    LG: { fontWeight: 900, letterSpacing: '0.08em', fontSize: '14px' }
};

export function BrandLogoTile({ brand, active = false, onSelect }) {
    const [imgFailed, setImgFailed] = useState(false);
    const name = brand.nameBrands || brand.name || 'Hãng';
    const upper = String(name).trim().toUpperCase();
    const logoUrl = brand.logo ? resolveMediaUrl(brand.logo) : '';
    // Skip generated inline SVG placeholders that already draw an inner rounded box border
    const isInlineSvgPlaceholder = /^data:image\/svg\+xml/i.test(logoUrl);
    const showImage = Boolean(logoUrl) && !isInlineSvgPlaceholder && !imgFailed;
    const brandColor = BRAND_COLORS[upper] || 'var(--text-primary)';
    const wordmarkStyle = BRAND_WORDMARK_STYLE[upper] || {
        fontWeight: 700,
        letterSpacing: '0.03em',
        fontSize: '12.5px'
    };

    return (
        <button
            type="button"
            className={`brand-logo-tile ${active ? 'active' : ''}`}
            onClick={onSelect}
            title={name}
            aria-label={name}
            aria-pressed={active}
        >
            {showImage ? (
                <img
                    src={logoUrl}
                    alt={name}
                    className="brand-logo-img"
                    loading="lazy"
                    decoding="async"
                    onError={() => setImgFailed(true)}
                />
            ) : (
                <span
                    className="brand-logo-wordmark"
                    style={{ color: brandColor, ...wordmarkStyle }}
                >
                    {wordmarkStyle.textTransform === 'lowercase' ? name.toLowerCase() : name.toUpperCase()}
                </span>
            )}
        </button>
    );
}
