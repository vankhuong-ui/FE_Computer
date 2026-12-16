/**
 * api.js - Core Unified HTTP Client for Spring Boot BE
 * Handles:
 * - Credentials & CORS inclusion
 * - JWT Bearer token injection
 * - Automatic 401 refresh-token rotation
 * - Consistent ApiResponse<T> unwrapping
 */

import { CONFIG, spaNavigate } from './config.js';
import { toast } from './toast.js';

let accessToken = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('accessToken') : null) || null;
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
    failedQueue.forEach(prom => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

export const setAccessToken = (token) => {
    accessToken = token;
    if (typeof sessionStorage === 'undefined') return;
    if (token) {
        sessionStorage.setItem('accessToken', token);
    } else {
        sessionStorage.removeItem('accessToken');
    }
};

export const getStoredAccessToken = () => accessToken;

/**
 * Request helper with auto-refresh mechanism and GET retry for Render/Neon cold starts
 */
const DEFAULT_TIMEOUT_MS = 20000;
const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504]);

function buildRequestSignal(callerSignal, timeoutMs) {
    const hasTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' && timeoutMs > 0;
    const timeoutSignal = hasTimeout ? AbortSignal.timeout(timeoutMs) : undefined;
    if (callerSignal && timeoutSignal && typeof AbortSignal.any === 'function') {
        return AbortSignal.any([callerSignal, timeoutSignal]);
    }
    return callerSignal || timeoutSignal;
}

function isRetryableNetworkError(err, callerSignal) {
    if (callerSignal?.aborted) return false;
    if (!err) return false;
    if (err.name === 'TimeoutError' || err.name === 'AbortError') return true;
    if (err.name === 'TypeError') return true; // fetch network failure
    if (typeof err.status === 'number' && RETRYABLE_HTTP_STATUSES.has(err.status)) return true;
    return false;
}

function sleep(ms, callerSignal) {
    return new Promise((resolve, reject) => {
        if (callerSignal?.aborted) {
            reject(callerSignal.reason || new DOMException('Aborted', 'AbortError'));
            return;
        }
        const timer = setTimeout(() => {
            callerSignal?.removeEventListener('abort', onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            reject(callerSignal.reason || new DOMException('Aborted', 'AbortError'));
        };
        callerSignal?.addEventListener('abort', onAbort, { once: true });
    });
}

export async function request(endpoint, options = {}) {
    const url = endpoint.startsWith('http') ? endpoint : `${CONFIG.API_BASE_URL}${endpoint}`;
    const method = (options.method || 'GET').toUpperCase();
    const isIdempotentGet = method === 'GET';
    const maxRetries = typeof options.retries === 'number'
        ? options.retries
        : (isIdempotentGet ? 1 : 0);
    const timeoutMs = typeof options.timeout === 'number' ? options.timeout : DEFAULT_TIMEOUT_MS;
    const callerSignal = options.signal;

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const isBlobResponse = options.responseType === 'blob';
    const parseResult = async (res) => {
        if (isBlobResponse && res.ok) {
            return {
                blob: await res.blob(),
                contentDisposition: res.headers.get('Content-Disposition') || ''
            };
        }
        return handleResponse(res);
    };

    const headers = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {})
    };

    if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const { retries: _r, timeout: _t, signal: _s, responseType: _rt, allowConcurrent: _ac, ...fetchOptions } = options;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const config = {
            ...fetchOptions,
            method,
            headers: { ...headers },
            signal: buildRequestSignal(callerSignal, timeoutMs),
            credentials: 'include' // Required for HTTP-only refreshToken cookie
        };

        try {
            let response = await fetch(url, config);

            // Handle Token Expiration (401 Unauthorized)
            if (response.status === 401 && !options._retry && !endpoint.includes('/refresh-token') && !endpoint.includes('/login')) {
                if (isRefreshing) {
                    return new Promise((resolve, reject) => {
                        failedQueue.push({ resolve, reject });
                    }).then(token => {
                        config.headers['Authorization'] = `Bearer ${token}`;
                        return fetch(url, config).then(parseResult);
                    });
                }

                options._retry = true;
                isRefreshing = true;

                try {
                    const refreshRes = await fetch(`${CONFIG.API_BASE_URL}${CONFIG.ENDPOINTS.AUTH.REFRESH_TOKEN}`, {
                        method: 'POST',
                        credentials: 'include'
                    });

                    if (refreshRes.ok) {
                        const refreshData = await refreshRes.json();
                        const newToken = refreshData?.data?.accessToken || refreshData?.result?.accessToken || refreshData?.accessToken;
                        if (newToken) {
                            setAccessToken(newToken);
                            processQueue(null, newToken);
                            config.headers['Authorization'] = `Bearer ${newToken}`;
                            return await fetch(url, config).then(parseResult);
                        }
                    }
                    throw new Error('Session expired');
                } catch (refreshErr) {
                    processQueue(refreshErr, null);
                    setAccessToken(null);
                    sessionStorage.removeItem('accountInfo');
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('hk:auth-changed', { detail: null }));
                    }
                    // Redirect to storefront if user was in a protected route
                    const path = window.location.pathname;
                    if (path.startsWith(CONFIG.ADMIN_BASE_PATH)) {
                        toast.error('Phiên đăng nhập quản trị đã hết hạn. Vui lòng đăng nhập lại.');
                        spaNavigate(CONFIG.ROUTES.HOME, { replace: true });
                        setTimeout(() => {
                            window.openHkAuthModal?.('login');
                        }, 300);
                    } else if (path.includes('tai-khoan') || path.includes('profile') || path.includes('thanh-toan') || path.includes('checkout') || path.includes('don-hang') || path.includes('order') || path.includes('gio-hang') || path.includes('cart')) {
                        toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
                        window.openHkAuthModal?.('login');
                    }
                    throw refreshErr;
                } finally {
                    isRefreshing = false;
                }
            }

            if (isIdempotentGet && RETRYABLE_HTTP_STATUSES.has(response.status) && attempt < maxRetries) {
                await sleep(1500 * (attempt + 1), callerSignal);
                continue;
            }

            return await parseResult(response);
        } catch (err) {
            if (isIdempotentGet && attempt < maxRetries && isRetryableNetworkError(err, callerSignal)) {
                await sleep(1500 * (attempt + 1), callerSignal);
                continue;
            }
            if (!callerSignal?.aborted) {
                console.error(`API Error [${method} ${endpoint}]:`, err);
            }
            throw err;
        }
    }
}

/**
 * Handle and parse Spring Boot ApiResponse<T>
 */
export async function handleResponse(response) {
    let json = {};
    const text = await response.text();
    
    if (text) {
        try {
            json = JSON.parse(text);
        } catch (_) {
            json = { message: text };
        }
    }

    const appLevelError = json && typeof json === 'object' && typeof json.code === 'number'
        && ![1000, 1001, 200].includes(json.code);

    if (!response.ok || appLevelError) {
        let errorMsg = json?.message || json?.error || `Lỗi máy chủ (${response.status})`;
        const fieldErrors = json?.result || json?.data;
        if (errorMsg === 'List of error' && fieldErrors && typeof fieldErrors === 'object') {
            const firstMsg = Object.values(fieldErrors).find(v => typeof v === 'string' && v.trim());
            if (firstMsg) errorMsg = firstMsg;
        }
        const error = new Error(errorMsg);
        error.status = response.status;
        error.data = json;
        throw error;
    }

    // Spring Boot ApiResponse wrapper unpack: { status, message, data / result }
    if (json && typeof json === 'object') {
        if ('data' in json) return json.data;
        if ('result' in json) return json.result;
    }

    return json;
}

/**
 * HTTP Method shortcuts
 */
export const api = {
    get(endpoint, params = {}, options = {}) {
        const queryString = new URLSearchParams(
            Object.entries(params).filter(([_, v]) => v !== undefined && v !== null && v !== '')
        ).toString();
        const fullUrl = queryString ? `${endpoint}?${queryString}` : endpoint;
        return request(fullUrl, { ...options, method: 'GET' });
    },

    post(endpoint, body = {}) {
        return request(endpoint, {
            method: 'POST',
            body: JSON.stringify(body)
        });
    },

    put(endpoint, body = {}) {
        return request(endpoint, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    },

    patch(endpoint, body = {}) {
        return request(endpoint, {
            method: 'PATCH',
            body: JSON.stringify(body)
        });
    },

    delete(endpoint) {
        return request(endpoint, { method: 'DELETE' });
    },

    upload(endpoint, formData, options = {}) {
        return request(endpoint, {
            ...options,
            method: 'POST',
            body: formData
        });
    },

    async download(endpoint, params = {}, fallbackFilename = 'export.xlsx') {
        const queryString = new URLSearchParams(
            Object.entries(params).filter(([_, v]) => v !== undefined && v !== null && v !== '')
        ).toString();
        const fullUrl = queryString ? `${endpoint}?${queryString}` : endpoint;
        const { blob, contentDisposition } = await request(fullUrl, {
            method: 'GET',
            responseType: 'blob',
            retries: 1
        });

        let filename = fallbackFilename;
        const match = contentDisposition && contentDisposition.match(/filename="?([^";]+)"?/i);
        if (match && match[1]) {
            filename = match[1];
        }

        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
            const objUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = objUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
        }
        return { blob, filename };
    }
};
