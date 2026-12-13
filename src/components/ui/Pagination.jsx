import React from 'react';

export function Pagination({ page, totalPages, onChange, className = 'onlap-pagination-bar' }) {
    if (!totalPages || totalPages <= 1) return null;
    return (
        <div className={className} role="navigation" aria-label="Phân trang">
            {Array.from({ length: totalPages }, (_, i) => (
                <button
                    key={i}
                    type="button"
                    className={`btn btn-sm ${i === page ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onChange(i)}
                    aria-current={i === page ? 'page' : undefined}
                >
                    {i + 1}
                </button>
            ))}
        </div>
    );
}
