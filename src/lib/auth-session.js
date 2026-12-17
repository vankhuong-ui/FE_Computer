/**
 * auth-session.js - Pure Auth Session Storage, JWT Decode, OAuth2 Hash Callback Parser & API Actions
 */

import { api, setAccessToken } from './api.js';
import { CONFIG } from './config.js';

export function decodeJwtPayload(token) {
    try {
        const base64Url = String(token || '').split('.')[1];
        if (!base64Url) return null;
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split('')
                .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
        );
        return JSON.parse(jsonPayload);
    } catch (_) {
        return null;
    }
}

export function getStoredUser() {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem('accountInfo');
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return null;
    }
}

export function isAdminUser(user) {
    if (!user) return false;
    const role = user.role || user.authorities?.[0]?.authority || '';
    return String(role).toUpperCase().includes('ADMIN');
}

/**
 * Parses and cleans Google OAuth2 callback hash (#accessToken=...) or error query (?error=...)
 * Returns { status: 'success' | 'error' | 'none', user?, message? }
 */
export function consumeOAuthCallbackFromUrl(win = (typeof window !== 'undefined' ? window : null)) {
    if (!win?.location) return { status: 'none' };

    const hash = win.location.hash || '';
    if (hash.includes('accessToken=')) {
        const params = new URLSearchParams(hash.replace(/^#/, ''));
        const token = params.get('accessToken');
        if (token) {
            const payload = decodeJwtPayload(token) || {};
            if (payload.exp && Date.now() >= Number(payload.exp) * 1000) {
                if (win.history?.replaceState) {
                    win.history.replaceState(null, win.document?.title || '', win.location.pathname + win.location.search);
                }
                return { status: 'error', message: 'Phiên đăng nhập Google đã hết hạn. Vui lòng thử lại.' };
            }
            const gmail = payload.sub || params.get('gmail') || '';
            const accountname = payload.accountname || params.get('accountname') || (gmail ? gmail.split('@')[0] : 'Khách hàng');
            const id = Number(payload.id || params.get('id') || 0) || null;
            const role = payload.role || params.get('role') || 'USER';

            if (win.history?.replaceState) {
                win.history.replaceState(null, win.document?.title || '', win.location.pathname + win.location.search);
            }

            if (String(role).toUpperCase().includes('ADMIN')) {
                setAccessToken(null);
                win.sessionStorage?.removeItem('accountInfo');
                return {
                    status: 'error',
                    message: 'Tài khoản quản trị không đăng nhập qua Google ở trang khách. Vui lòng dùng cổng quản trị.'
                };
            }

            setAccessToken(token);
            const userObj = { id, gmail, accountname, role, enabled: true };
            win.sessionStorage?.setItem('accountInfo', JSON.stringify(userObj));
            return {
                status: 'success',
                user: userObj,
                message: `Đăng nhập Google thành công! Xin chào ${accountname}`
            };
        }
    }

    const searchParams = new URLSearchParams(win.location.search || '');
    const oauthError = searchParams.get('error');
    if (oauthError === 'account_disabled' || oauthError === 'oauth_portal_denied') {
        searchParams.delete('error');
        const nextQuery = searchParams.toString();
        if (win.history?.replaceState) {
            win.history.replaceState(
                null,
                win.document?.title || '',
                win.location.pathname + (nextQuery ? `?${nextQuery}` : '')
            );
        }
        return {
            status: 'error',
            message: oauthError === 'oauth_portal_denied'
                ? 'Tài khoản quản trị không hỗ trợ đăng nhập Google tại trang khách. Vui lòng đăng nhập tại cổng quản trị bằng Email và Mật khẩu.'
                : 'Tài khoản của bạn đã bị khóa hoặc vô hiệu hóa.'
        };
    }

    return { status: 'none' };
}

export async function loginWithPassword(gmail, password, portal = '') {
    const response = await api.post(CONFIG.ENDPOINTS.AUTH.LOGIN, { gmail, password, portal });
    let directAccessToken = null;
    let accountInfo = response;
    if (response && typeof response === 'object' && 'accessToken' in response) {
        const { accessToken: tokenFromLogin, ...rest } = response;
        directAccessToken = tokenFromLogin || null;
        accountInfo = rest;
    }

    if (accountInfo && typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('accountInfo', JSON.stringify(accountInfo));
    }

    if (directAccessToken) {
        setAccessToken(directAccessToken);
        return accountInfo;
    }

    try {
        const tokenRes = await fetch(`${CONFIG.API_BASE_URL}${CONFIG.ENDPOINTS.AUTH.REFRESH_TOKEN}`, {
            method: 'POST',
            credentials: 'include'
        });
        if (tokenRes.ok) {
            const tokenData = await tokenRes.json();
            const token = tokenData?.data?.accessToken || tokenData?.result?.accessToken || tokenData?.accessToken;
            if (token) {
                setAccessToken(token);
            }
        }
    } catch (_) {}

    return accountInfo;
}

export async function logoutSession() {
    try {
        await fetch(`${CONFIG.API_BASE_URL}${CONFIG.ENDPOINTS.AUTH.LOGOUT}`, {
            method: 'POST',
            credentials: 'include'
        });
    } catch (_) {}
    setAccessToken(null);
    if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('accountInfo');
        sessionStorage.removeItem('selectedCartItems');
        sessionStorage.removeItem('pendingVerifyGmail');
    }
    try {
        localStorage.removeItem('cartCount');
        localStorage.removeItem('hk_cart_guest');
        localStorage.removeItem('hk_storefront_catalog_swr_v1');
        localStorage.removeItem('hk_chat_messages');
        localStorage.removeItem('hk_chat_session_id');
    } catch (_) {}
}
