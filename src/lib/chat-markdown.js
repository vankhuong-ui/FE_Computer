/**
 * chat-markdown.js - Safe XSS-escaped Markdown renderer & Product Chat Trigger
 */

export function formatChatMarkdown(text) {
    const safe = String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const withLinks = safe.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
        const cleanHref = href.trim();
        const isProduct = /^(\/san-pham\/[a-z0-9-]+|detailproductuser\.html\?(id=\d+|slug=[a-z0-9-]+))$/i.test(cleanHref);
        const isAllowed =
            isProduct ||
            /^(\/|\/(gio-hang|thanh-toan|don-hang|bao-hanh)|checkout\.html|cart\.html|warranty\.html|order\.html|index\.html(#repair-center)?|\/#repair-center)$/i.test(cleanHref) ||
            /^https:\/\/hk-computer\.vercel\.app\/[a-z0-9\-._~:/?#=&]*$/i.test(cleanHref);
        if (!isAllowed) {
            return label;
        }
        const extraCls = isProduct ? ' product-cta' : '';
        return `<a href="${cleanHref}" class="ai-action-link${extraCls}" data-spa-link="true">${label} &rarr;</a>`;
    });

    return withLinks.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

export function openChatWithProduct(product, message = '') {
    if (typeof window === 'undefined' || !product) return;
    window.dispatchEvent(new CustomEvent('hk:chat-open', {
        detail: {
            product: { id: product.id, name: product.name || product.nameProduct || '' },
            message: message || ''
        }
    }));
}

export function setChatProductContext(product) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('hk:chat-context', {
        detail: product ? { id: product.id, name: product.name || product.nameProduct || '' } : null
    }));
}

export function clearChatProductContext() {
    setChatProductContext(null);
}
