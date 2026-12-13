import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import { buildProductPath } from '../../lib/config.js';
import { splitCompareSpecs } from '../../lib/catalog-helpers.js';
import { openChatWithProduct } from '../../lib/chat-markdown.js';
import { formatVnd } from '../../lib/utils.js';

const SPEC_BUCKETS = [
    { key: 'cpu', label: 'Vi xử lý (CPU)', pattern: /^(cpu|vi xử lý|chip|intel|amd|apple m\d|core|ryzen|ultra)/i },
    { key: 'ram', label: 'Bộ nhớ RAM', pattern: /^(ram|bộ nhớ|\d+\s*gb\s*(ddr|lpddr|ram))/i },
    { key: 'storage', label: 'Ổ cứng lưu trữ', pattern: /^(ssd|hdd|ổ cứng|lưu trữ|nvme|\d+\s*(gb|tb)\s*(ssd|nvme))/i },
    { key: 'gpu', label: 'Card đồ họa', pattern: /^(gpu|vga|card|đồ họa|rtx|gtx|radeon|iris|uhd|arc)/i },
    { key: 'display', label: 'Màn hình', pattern: /^(màn hình|display|screen|\d{2}(\.\d)?\s*(inch|")|fhd|qhd|oled|ips|hz)/i }
];

function extractSpecMap(rawSpecs) {
    const tokens = splitCompareSpecs(rawSpecs);
    const map = {};
    const extras = [];

    tokens.forEach((raw) => {
        const colonIdx = raw.indexOf(':');
        const labelPart = colonIdx > 0 ? raw.slice(0, colonIdx).trim() : '';
        const valuePart = colonIdx > 0 ? raw.slice(colonIdx + 1).trim() : raw.trim();

        const targetText = labelPart || valuePart;
        const matched = SPEC_BUCKETS.find((b) => b.pattern.test(targetText) || b.pattern.test(raw));
        if (matched) {
            map[matched.key] = map[matched.key] ? `${map[matched.key]}, ${valuePart}` : valuePart;
        } else if (valuePart) {
            extras.push(raw);
        }
    });

    if (extras.length) {
        map.other = extras.join(' · ');
    }
    return map;
}

export function buildComparisonRows(products = []) {
    const specMaps = products.map((p) => extractSpecMap(p.specs));
    const rows = [];

    for (const bucket of SPEC_BUCKETS) {
        const values = specMaps.map((m) => m[bucket.key] || '—');
        if (values.some((v) => v !== '—')) {
            const normalized = new Set(values.map((v) => v.toLowerCase().trim()));
            rows.push({
                key: bucket.key,
                label: bucket.label,
                values,
                isDiff: normalized.size > 1
            });
        }
    }

    const otherValues = specMaps.map((m) => m.other || '—');
    if (otherValues.some((v) => v !== '—')) {
        const normalized = new Set(otherValues.map((v) => v.toLowerCase().trim()));
        rows.push({
            key: 'other',
            label: 'Thông số khác',
            values: otherValues,
            isDiff: normalized.size > 1
        });
    }

    return rows;
}

export function ProductCompareBar({ items = [], onRemove, onClear, onOpenModal }) {
    if (!items.length) return null;

    const emptySlots = Math.max(0, 3 - items.length);

    return (
        <div className="compare-floating-bar active" role="region" aria-label="Thanh so sánh sản phẩm">
            <div className="compare-slots">
                {items.map((item) => (
                    <div key={item.id} className="compare-slot">
                        <img src={item.img} alt={item.name} />
                        <div className="compare-slot-info">
                            <span className="compare-slot-name" title={item.name}>{item.name}</span>
                            <span className="compare-slot-price tabular-nums">{formatVnd(item.price)}</span>
                        </div>
                        <button
                            type="button"
                            className="compare-slot-remove"
                            onClick={() => onRemove(item)}
                            aria-label={`Bỏ ${item.name} khỏi so sánh`}
                        >
                            <X size={14} strokeWidth={2.2} />
                        </button>
                    </div>
                ))}

                {Array.from({ length: emptySlots }, (_, idx) => (
                    <div key={`empty-${idx}`} className="compare-slot compare-slot--empty" aria-hidden="true">
                        <Plus size={14} strokeWidth={2} />
                        <span>Chọn thêm máy</span>
                    </div>
                ))}
            </div>

            <div className="compare-bar-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClear}>
                    <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                    <span>Xóa hết</span>
                </button>
                <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={items.length < 2}
                    onClick={onOpenModal}
                >
                    <GitCompareArrows size={14} strokeWidth={2.2} aria-hidden="true" />
                    <span>So sánh ({items.length}/3)</span>
                </button>
            </div>
        </div>
    );
}

export function ProductCompareModal({ open, items = [], onClose, onRemove }) {
    const [onlyDiff, setOnlyDiff] = useState(false);

    const specRows = useMemo(() => buildComparisonRows(items), [items]);
    const visibleRows = useMemo(
        () => (onlyDiff ? specRows.filter((r) => r.isDiff) : specRows),
        [specRows, onlyDiff]
    );

    const lowestPrice = useMemo(() => {
        const prices = items.map((p) => Number(p.price) || 0).filter((v) => v > 0);
        if (prices.length < 2) return null;
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        return min < max ? min : null;
    }, [items]);

    if (!open || !items.length) return null;

    return (
        <div
            className="modal-backdrop active"
            role="dialog"
            aria-modal="true"
            aria-label="Bảng so sánh sản phẩm"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="modal-box compare-modal-box">
                <div className="compare-modal-header">
                    <div>
                        <h3 className="compare-modal-title">So sánh sản phẩm ({items.length})</h3>
                        <p className="compare-modal-sub">Đối chiếu nhanh giá bán, tình trạng kho và cấu hình chi tiết</p>
                    </div>

                    <div className="compare-modal-controls">
                        <label className="compare-diff-toggle">
                            <input
                                type="checkbox"
                                checked={onlyDiff}
                                onChange={(e) => setOnlyDiff(e.target.checked)}
                            />
                            <span>Chỉ hiện điểm khác biệt</span>
                        </label>
                        <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">
                            <X size={18} />
                        </button>
                    </div>
                </div>

                <div className="compare-table-wrap">
                    <table className="compare-table">
                        <thead>
                            <tr>
                                <th className="compare-sticky-col">Sản phẩm</th>
                                {items.map((p) => {
                                    const isBestPrice = lowestPrice != null && Number(p.price) === lowestPrice;
                                    const detailHref = buildProductPath(p);
                                    return (
                                        <td key={p.id} className="compare-product-col">
                                            <div className="compare-prod-card">
                                                <button
                                                    type="button"
                                                    className="compare-prod-remove"
                                                    onClick={() => {
                                                        onRemove(p);
                                                        if (items.length <= 2) onClose();
                                                    }}
                                                    aria-label={`Bỏ ${p.name}`}
                                                    title="Bỏ khỏi so sánh"
                                                >
                                                    <X size={13} />
                                                </button>
                                                <Link to={detailHref} className="compare-prod-img-wrap" onClick={onClose}>
                                                    <img src={p.img} alt={p.name} />
                                                </Link>
                                                <Link to={detailHref} className="compare-prod-name" onClick={onClose}>
                                                    {p.name}
                                                </Link>
                                                <div className="compare-prod-price-row">
                                                    <span className="compare-prod-price tabular-nums">{formatVnd(p.price)}</span>
                                                    {isBestPrice && <span className="compare-best-badge">Giá tốt nhất</span>}
                                                </div>
                                                <div className="compare-prod-actions">
                                                    <Link to={detailHref} className="btn btn-primary btn-sm" onClick={onClose}>
                                                        Xem chi tiết
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => {
                                                            onClose();
                                                            openChatWithProduct({ id: p.id, name: p.name });
                                                        }}
                                                    >
                                                        <MessageSquare size={13} aria-hidden="true" />
                                                        <span>Tư vấn</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        </thead>

                        <tbody>
                            <tr>
                                <th className="compare-sticky-col">Tình trạng kho</th>
                                {items.map((p) => (
                                    <td key={p.id}>
                                        <span className={`compare-stock-pill ${String(p.stockSummaryLine).toLowerCase().includes('hết') ? 'is-out' : 'is-in'}`}>
                                            {p.stockSummaryLine || 'Còn hàng'}
                                        </span>
                                    </td>
                                ))}
                            </tr>

                            {visibleRows.length === 0 ? (
                                <tr>
                                    <th className="compare-sticky-col">Thông số</th>
                                    <td colSpan={items.length} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px 12px' }}>
                                        {onlyDiff
                                            ? 'Các sản phẩm đang so sánh có thông số tương đồng.'
                                            : 'Chưa có thông số chi tiết cho các sản phẩm này.'}
                                    </td>
                                </tr>
                            ) : visibleRows.map((row) => (
                                <tr key={row.key} className={row.isDiff ? 'compare-row-diff' : ''}>
                                    <th className="compare-sticky-col">{row.label}</th>
                                    {row.values.map((val, idx) => (
                                        <td key={`${row.key}-${items[idx].id}`}>{val}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
