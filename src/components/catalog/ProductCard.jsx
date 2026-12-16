import React from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { buildProductPath } from '../../lib/config.js';
import { inferCategoryGroup, parseSpecTags } from '../../lib/catalog-helpers.js';
import { openChatWithProduct } from '../../lib/chat-markdown.js';
import {
    formatStockStatus,
    formatVnd,
    resolveMediaUrl,
    resolveProductInStock
} from '../../lib/utils.js';
import { useTilt3D } from '../../hooks/useTilt3D.js';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=500&q=80';

export function ProductCard({
    product,
    index = 0,
    categories = [],
    isCompared = false,
    onToggleCompare
}) {
    const name = product.nameProduct || product.name || 'Sản phẩm';
    const img = resolveMediaUrl(product.image || product.images?.[0]) || FALLBACK_IMG;
    const catObj = categories.find((c) => Number(c.id) === Number(product.categoriesId));
    const groupType = String(product.groupType || inferCategoryGroup(catObj) || 'LAPTOP').toUpperCase();
    const catName = product.categoriesName || catObj?.nameCategories || '';
    const hwTags = parseSpecTags(product.specs, groupType, catName);
    const inStock = resolveProductInStock(product);
    const stockSummaryLine = formatStockStatus(inStock);
    const price = Number(product.price) || 0;
    const detailHref = buildProductPath(product);

    const specSuffix = product.specs && !name.toLowerCase().includes('ram') && !name.toLowerCase().includes('ssd')
        ? ` (${String(product.specs).replace(/\s*\|\s*/g, ' / ')})`
        : '';
    const displayTitle = `${name}${specSuffix}`;
    const { ref: tiltRef, tiltProps } = useTilt3D({ maxTilt: 4.5 });

    return (
        <article
            ref={tiltRef}
            {...tiltProps}
            className="onlap-product-card has-3d-tilt"
            style={{ '--stagger-idx': Math.min(index, 11) }}
        >
            <div className="onlap-card-media">
                <Link to={detailHref} className="onlap-card-img-wrap" aria-label={`Xem chi tiết ${name}`}>
                    <img
                        src={img}
                        alt={name}
                        loading={index < 5 ? 'eager' : 'lazy'}
                        decoding="async"
                    />
                    <span className="card-3d-glare" aria-hidden="true" />
                </Link>
                <button
                    type="button"
                    className="onlap-consult-btn"
                    aria-label={`Tư vấn ngay về ${name}`}
                    onClick={() => openChatWithProduct({ id: product.id, name })}
                >
                    <MessageSquare size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>Tư vấn ngay</span>
                </button>
            </div>

            <Link to={detailHref} className="onlap-card-title" title={displayTitle}>
                {displayTitle}
            </Link>

            <div className="onlap-card-price tabular-nums">{formatVnd(price)}</div>

            <div className="onlap-card-meta">
                <span className={`onlap-stock-text ${!inStock ? 'is-out' : ''}`}>
                    {stockSummaryLine}
                </span>
                {groupType !== 'ACCESSORY' && onToggleCompare && (
                    <button
                        type="button"
                        className={`onlap-compare-link ${isCompared ? 'active' : ''}`}
                        onClick={() => onToggleCompare({
                            id: product.id,
                            slug: product.slug || '',
                            name,
                            img,
                            price,
                            specs: product.specs || hwTags.join(' | '),
                            stockSummaryLine
                        })}
                    >
                        {isCompared ? '✓ So sánh' : '+ So sánh'}
                    </button>
                )}
            </div>
        </article>
    );
}
