import { useCallback, useEffect, useRef } from 'react';

function canUseTilt3D() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return hasFinePointer && !prefersReduced;
}

/**
 * Zero-rerender 2.5D spatial tilt & glare hook.
 * Updates CSS custom properties directly on the DOM element inside requestAnimationFrame.
 */
export function useTilt3D({ maxTilt = 4.5 } = {}) {
    const ref = useRef(null);
    const rafRef = useRef(null);

    const cancelPending = useCallback(() => {
        if (rafRef.current != null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
    }, []);

    useEffect(() => cancelPending, [cancelPending]);

    const onMouseMove = useCallback((event) => {
        const el = ref.current;
        if (!el || !canUseTilt3D()) return;
        if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;

        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
        const ry = ((px - 0.5) * 2 * maxTilt).toFixed(2);
        const rx = ((0.5 - py) * 2 * maxTilt).toFixed(2);
        const imgTx = ((0.5 - px) * 6).toFixed(1);
        const imgTy = ((0.5 - py) * 6 - 2).toFixed(1);
        const gx = (px * 100).toFixed(1);
        const gy = (py * 100).toFixed(1);

        cancelPending();
        const apply = () => {
            rafRef.current = null;
            if (!ref.current) return;
            ref.current.classList.add('is-tilting');
            ref.current.style.setProperty('--tilt-rx', `${rx}deg`);
            ref.current.style.setProperty('--tilt-ry', `${ry}deg`);
            ref.current.style.setProperty('--img-tx', `${imgTx}px`);
            ref.current.style.setProperty('--img-ty', `${imgTy}px`);
            ref.current.style.setProperty('--glare-x', `${gx}%`);
            ref.current.style.setProperty('--glare-y', `${gy}%`);
            ref.current.style.setProperty('--glare-opacity', '1');
        };

        if (typeof requestAnimationFrame === 'function') {
            rafRef.current = requestAnimationFrame(apply);
        } else {
            apply();
        }
    }, [maxTilt, cancelPending]);

    const onMouseLeave = useCallback(() => {
        cancelPending();
        const el = ref.current;
        if (!el) return;
        el.classList.remove('is-tilting');
        el.style.setProperty('--tilt-rx', '0deg');
        el.style.setProperty('--tilt-ry', '0deg');
        el.style.setProperty('--img-tx', '0px');
        el.style.setProperty('--img-ty', '0px');
        el.style.setProperty('--glare-opacity', '0');
    }, [cancelPending]);

    return {
        ref,
        tiltProps: {
            onMouseMove,
            onMouseLeave
        }
    };
}
