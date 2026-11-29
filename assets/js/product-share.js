/**
 * product-share.js - Product URL sharing, clipboard copy, social share & dynamic Open Graph meta updater
 */

import { formatVnd } from './utils.js';

export function buildShareableProductUrl(product, locObj = (typeof window !== 'undefined' ? window.location : null)) {
    const origin = locObj?.origin || 'https://vankhuongdev.id.vn';
    const hostname = locObj?.hostname || 'localhost';
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    const slug = product?.slug ? String(product.slug).trim() : '';
    const id = product?.id;

    const cleanEnabled = typeof window === 'undefined' || window.__HK_CLEAN_URLS_ENABLED !== false;
    if (!isLocal && slug && cleanEnabled) {
        return `${origin}/san-pham/${encodeURIComponent(slug)}`;
    }
    if (slug) {
        return `${origin}/detailproductuser.html?slug=${encodeURIComponent(slug)}`;
    }
    return `${origin}/detailproductuser.html?id=${encodeURIComponent(id ?? '')}`;
}

export function buildSocialShareLinks(shareUrl, productTitle = '', price = 0) {
    const cleanTitle = productTitle ? `${productTitle}${price > 0 ? ` — ${formatVnd(price)}` : ''} | HK COMPUTER` : 'HK COMPUTER';
    return {
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
        telegram: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(cleanTitle)}`,
        ShareTitle: cleanTitle
    };
}

function upsertMeta(selector, attrName, attrVal, content) {
    if (typeof document === 'undefined' || !content) return;
    let el = document.head.querySelector(selector);
    if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrVal);
        document.head.appendChild(el);
    }
    el.setAttribute('content', content);
}

export function updateProductMetaTags(product, shareUrl) {
    if (typeof document === 'undefined' || !product) return;
    const title = `${product.nameProduct || 'Sản phẩm'} — HK COMPUTER`;
    const priceStr = product.price ? `${formatVnd(product.price)} · ` : '';
    const desc = `${priceStr}${product.specs || product.description || 'Chính hãng 100%, bảo hành điện tử 12-36 tháng tại HK COMPUTER.'}`.slice(0, 200);
    const img = product.image || '';

    document.title = title;
    upsertMeta('meta[name="description"]', 'name', 'description', desc);
    upsertMeta('meta[property="og:type"]', 'property', 'og:type', 'product');
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', title);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', desc);
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', shareUrl);
    if (img) {
        upsertMeta('meta[property="og:image"]', 'property', 'og:image', img);
    }

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', shareUrl);
}
