import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * FilterPopover — Hover-friendly on Desktop (with hover bridge & 150ms close grace),
 * click/tap & keyboard accessible on Touch/Mobile (never hover-only).
 */
export function FilterPopover({
    label,
    activeLabel = '',
    isActive = false,
    align = 'left',
    panelClassName = '',
    ariaLabel,
    children
}) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const closeTimerRef = useRef(null);
    const panelId = useId();

    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const canHover = () => {
        if (typeof window === 'undefined' || !window.matchMedia) return false;
        return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    };

    const handleMouseEnter = () => {
        if (!canHover()) return;
        clearCloseTimer();
        setOpen(true);
    };

    const handleMouseLeave = () => {
        if (!canHover()) return;
        clearCloseTimer();
        closeTimerRef.current = setTimeout(() => {
            setOpen(false);
        }, 160);
    };

    const close = useCallback(() => {
        clearCloseTimer();
        setOpen(false);
    }, [clearCloseTimer]);

    useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

    useEffect(() => {
        if (!open) return undefined;

        const handlePointerDown = (e) => {
            if (rootRef.current && !rootRef.current.contains(e.target)) {
                close();
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                close();
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, close]);

    const displayText = activeLabel ? `${label}: ${activeLabel}` : label;

    return (
        <div
            ref={rootRef}
            className={`filter-popover ${open ? 'is-open' : ''}`}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
        >
            <button
                type="button"
                className={`filter-pill-trigger ${isActive ? 'active' : ''} ${open ? 'open' : ''}`}
                aria-expanded={open}
                aria-controls={panelId}
                aria-haspopup="true"
                aria-label={ariaLabel || displayText}
                onClick={() => {
                    clearCloseTimer();
                    setOpen((prev) => !prev);
                }}
            >
                <span className="filter-pill-text">{displayText}</span>
                <ChevronDown size={14} strokeWidth={2.2} className="filter-pill-chevron" aria-hidden="true" />
            </button>

            {open && (
                <div
                    id={panelId}
                    className={`filter-popover-panel align-${align} ${panelClassName}`.trim()}
                    role="dialog"
                    aria-label={ariaLabel || label}
                >
                    {typeof children === 'function' ? children({ close }) : children}
                </div>
            )}
        </div>
    );
}
