import React, { useEffect, useMemo, useState } from 'react';
import { formatVnd } from '../../lib/utils.js';

export function getPriceBounds(groupType) {
    if (groupType === 'ACCESSORY') {
        return {
            minLimit: 0,
            maxLimit: 5000000,
            step: 100000,
            presets: [
                { label: 'Dưới 500k', min: 0, max: 500000 },
                { label: '500k – 1.5tr', min: 500000, max: 1500000 },
                { label: '1.5tr – 3tr', min: 1500000, max: 3000000 },
                { label: 'Trên 3tr', min: 3000000, max: 5000000 }
            ]
        };
    }
    return {
        minLimit: 0,
        maxLimit: 50000000,
        step: 500000,
        presets: [
            { label: 'Dưới 10tr', min: 0, max: 10000000 },
            { label: '10 – 20tr', min: 10000000, max: 20000000 },
            { label: '20 – 30tr', min: 20000000, max: 30000000 },
            { label: 'Trên 30tr', min: 30000000, max: 50000000 }
        ]
    };
}

export function formatShortPriceRange(minPrice, maxPrice, maxLimit) {
    const fmt = (val) => {
        if (val >= 1000000) {
            const tr = val / 1000000;
            return `${Number.isInteger(tr) ? tr : tr.toFixed(1)}tr`;
        }
        if (val >= 1000) return `${Math.round(val / 1000)}k`;
        return '0đ';
    };
    const hasMin = minPrice != null && minPrice > 0;
    const hasMax = maxPrice != null && maxPrice < maxLimit;
    if (!hasMin && !hasMax) return '';
    if (hasMin && !hasMax) return `Từ ${fmt(minPrice)}`;
    if (!hasMin && hasMax) return `Dưới ${fmt(maxPrice)}`;
    return `${fmt(minPrice)} – ${fmt(maxPrice)}`;
}

/**
 * Dual-thumb left-to-right Price Range Slider + Quick Presets.
 */
export function PriceRangeSlider({
    groupType = 'ALL',
    minPrice = null,
    maxPrice = null,
    onApply,
    onReset,
    onClose
}) {
    const bounds = useMemo(() => getPriceBounds(groupType), [groupType]);
    const { minLimit, maxLimit, step, presets } = bounds;

    const [draftMin, setDraftMin] = useState(() => (minPrice != null ? Math.max(minLimit, Math.min(minPrice, maxLimit - step)) : minLimit));
    const [draftMax, setDraftMax] = useState(() => (maxPrice != null ? Math.min(maxLimit, Math.max(maxPrice, minLimit + step)) : maxLimit));

    useEffect(() => {
        setDraftMin(minPrice != null ? Math.max(minLimit, Math.min(minPrice, maxLimit - step)) : minLimit);
        setDraftMax(maxPrice != null ? Math.min(maxLimit, Math.max(maxPrice, minLimit + step)) : maxLimit);
    }, [minPrice, maxPrice, minLimit, maxLimit, step]);

    const handleMinChange = (e) => {
        const next = Number(e.target.value);
        setDraftMin(Math.min(next, draftMax - step));
    };

    const handleMaxChange = (e) => {
        const next = Number(e.target.value);
        setDraftMax(Math.max(next, draftMin + step));
    };

    const leftPercent = ((draftMin - minLimit) / (maxLimit - minLimit)) * 100;
    const rightPercent = 100 - ((draftMax - minLimit) / (maxLimit - minLimit)) * 100;

    const handleApplyClick = () => {
        const nextMin = draftMin > minLimit ? draftMin : null;
        const nextMax = draftMax < maxLimit ? draftMax : null;
        onApply?.({ min: nextMin, max: nextMax });
        onClose?.();
    };

    const handleResetClick = () => {
        setDraftMin(minLimit);
        setDraftMax(maxLimit);
        onReset?.();
        onClose?.();
    };

    const handlePresetClick = (preset) => {
        setDraftMin(preset.min);
        setDraftMax(preset.max);
        onApply?.({
            min: preset.min > minLimit ? preset.min : null,
            max: preset.max < maxLimit ? preset.max : null
        });
        onClose?.();
    };

    return (
        <div className="price-slider-panel">
            <div className="price-slider-header">
                <span className="price-slider-title">Chọn khoảng giá phù hợp</span>
                <span className="price-slider-readout tabular-nums">
                    {formatVnd(draftMin)} — {draftMax >= maxLimit ? `${formatVnd(maxLimit)}+` : formatVnd(draftMax)}
                </span>
            </div>

            <div className="dual-range-wrap">
                <div className="dual-range-track" aria-hidden="true">
                    <div
                        className="dual-range-fill"
                        style={{ left: `${leftPercent}%`, right: `${rightPercent}%` }}
                    />
                </div>
                <input
                    type="range"
                    className="dual-range-input dual-range-input--min"
                    min={minLimit}
                    max={maxLimit}
                    step={step}
                    value={draftMin}
                    onChange={handleMinChange}
                    aria-label="Giá tối thiểu"
                />
                <input
                    type="range"
                    className="dual-range-input dual-range-input--max"
                    min={minLimit}
                    max={maxLimit}
                    step={step}
                    value={draftMax}
                    onChange={handleMaxChange}
                    aria-label="Giá tối đa"
                />
            </div>

            <div className="price-slider-scale tabular-nums" aria-hidden="true">
                <span>{formatVnd(minLimit)}</span>
                <span>{formatVnd(Math.round(maxLimit / 2))}</span>
                <span>{formatVnd(maxLimit)}+</span>
            </div>

            <div className="price-preset-chips" role="group" aria-label="Mức giá gợi ý nhanh">
                {presets.map((preset) => {
                    const isSelected = draftMin === preset.min && draftMax === preset.max;
                    return (
                        <button
                            key={preset.label}
                            type="button"
                            className={`filter-option-chip ${isSelected ? 'active' : ''}`}
                            onClick={() => handlePresetClick(preset)}
                        >
                            {preset.label}
                        </button>
                    );
                })}
            </div>

            <div className="price-slider-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetClick}>
                    Đặt lại
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleApplyClick}>
                    Áp dụng
                </button>
            </div>
        </div>
    );
}
