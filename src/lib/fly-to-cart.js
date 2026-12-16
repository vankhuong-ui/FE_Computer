/**
 * Parabolic Fly-to-Cart micro-interaction using Web Animations API (GPU-only).
 * Gracefully falls back to dispatching `hk:cart-bump` on reduced-motion or jsdom.
 */
export function triggerFlyToCart(sourceEl, imageUrl = '') {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return;
    }

    const notifyCartBump = () => {
        window.dispatchEvent(new CustomEvent('hk:cart-bump'));
    };

    const prefersReduced = typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !sourceEl || !imageUrl) {
        notifyCartBump();
        return;
    }

    const mobileTarget = document.querySelector('[data-cart-target="mobile"]');
    const desktopTarget = document.querySelector('[data-cart-target="desktop"]');
    const mobileRect = mobileTarget?.getBoundingClientRect?.();
    const targetEl = (mobileRect && mobileRect.width > 0 && mobileRect.height > 0)
        ? mobileTarget
        : desktopTarget;

    const sourceRect = sourceEl.getBoundingClientRect?.();
    const targetRect = targetEl?.getBoundingClientRect?.();

    if (!sourceRect || !targetRect || sourceRect.width <= 0 || targetRect.width <= 0) {
        notifyCartBump();
        return;
    }

    const startX = sourceRect.left + sourceRect.width / 2;
    const startY = sourceRect.top + sourceRect.height / 2;
    const endX = targetRect.left + targetRect.width / 2;
    const endY = targetRect.top + targetRect.height / 2;
    const dx = endX - startX;
    const dy = endY - startY;
    const midY = Math.min(dy * 0.45, -48) - 28;

    const thumb = document.createElement('img');
    thumb.src = imageUrl;
    thumb.alt = '';
    thumb.setAttribute('aria-hidden', 'true');
    thumb.className = 'hk-flying-cart-thumb';
    Object.assign(thumb.style, {
        position: 'fixed',
        left: `${startX - 28}px`,
        top: `${startY - 28}px`,
        width: '56px',
        height: '56px',
        objectFit: 'contain',
        borderRadius: '10px',
        background: '#FFFFFF',
        padding: '4px',
        border: '1px solid var(--brand-blue)',
        boxShadow: '0 12px 28px rgba(0, 114, 188, 0.28)',
        pointerEvents: 'none',
        zIndex: '2200',
        willChange: 'transform, opacity'
    });

    document.body.appendChild(thumb);

    let cleaned = false;
    const finish = () => {
        if (cleaned) return;
        cleaned = true;
        thumb.remove();
        notifyCartBump();
    };

    if (typeof thumb.animate === 'function') {
        const anim = thumb.animate(
            [
                { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
                { transform: `translate3d(${dx * 0.48}px, ${midY}px, 0) scale(0.72)`, opacity: 0.95, offset: 0.45 },
                { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.22)`, opacity: 0.2 }
            ],
            {
                duration: 520,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'forwards'
            }
        );
        anim.onfinish = finish;
        anim.oncancel = finish;
        setTimeout(finish, 600);
    } else {
        finish();
    }
}
