/**
 * stomp-client.js - Shared on-demand SockJS + STOMP loader for NotificationBell & SePay VietQR
 */

let stompScriptPromise = null;

export function ensureStompClientLibs() {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (typeof window.SockJS !== 'undefined' && typeof window.Stomp !== 'undefined') {
        return Promise.resolve(true);
    }
    if (stompScriptPromise) return stompScriptPromise;

    const loadScript = (src) => new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.crossOrigin = 'anonymous';
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
    });

    stompScriptPromise = Promise.all([
        typeof window.SockJS === 'undefined'
            ? loadScript('https://cdn.jsdelivr.net/npm/sockjs-client@1.6.1/dist/sockjs.min.js')
            : Promise.resolve(true),
        typeof window.Stomp === 'undefined'
            ? loadScript('https://cdn.jsdelivr.net/npm/stompjs@2.3.3/lib/stomp.min.js')
            : Promise.resolve(true)
    ]).then(() => {
        const ok = typeof window.SockJS !== 'undefined' && typeof window.Stomp !== 'undefined';
        if (!ok) stompScriptPromise = null;
        return ok;
    });

    return stompScriptPromise;
}
