import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
    consumeOAuthCallbackFromUrl,
    getStoredUser,
    isAdminUser,
    loginWithPassword,
    logoutSession
} from '../../lib/auth-session.js';
import { CONFIG, spaNavigate } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        const oauthRes = consumeOAuthCallbackFromUrl();
        if (oauthRes.status === 'success') {
            setTimeout(() => toast.success(oauthRes.message), 120);
            return oauthRes.user;
        }
        if (oauthRes.status === 'error') {
            setTimeout(() => toast.error(oauthRes.message), 120);
        }
        return getStoredUser();
    });

    const [authModalOpen, setAuthModalOpen] = useState(false);
    const [authModalMode, setAuthModalMode] = useState('login');

    const openAuthModal = useCallback((mode = 'login') => {
        setAuthModalMode(mode);
        setAuthModalOpen(true);
    }, []);

    const closeAuthModal = useCallback(() => {
        setAuthModalOpen(false);
    }, []);

    useEffect(() => {
        window.openHkAuthModal = openAuthModal;
        const onAuthChanged = () => setUser(getStoredUser());
        window.addEventListener('hk:auth-changed', onAuthChanged);
        return () => {
            window.removeEventListener('hk:auth-changed', onAuthChanged);
        };
    }, [openAuthModal]);

    const login = useCallback(async (gmail, password, portal = 'CUSTOMER') => {
        const acc = await loginWithPassword(gmail, password, portal);
        setUser(acc || getStoredUser());
        window.dispatchEvent(new CustomEvent('hk:auth-changed', { detail: acc }));
        return acc;
    }, []);

    const logout = useCallback(async (fromAdminPortal = false) => {
        await logoutSession();
        setUser(null);
        window.dispatchEvent(new CustomEvent('hk:auth-changed', { detail: null }));
        toast.info('Đã đăng xuất thành công.');
        spaNavigate(fromAdminPortal ? CONFIG.ROUTES.ADMIN_LOGIN : CONFIG.ROUTES.HOME, { replace: true });
    }, []);

    const isAuthenticated = Boolean(user);
    const isAdmin = isAdminUser(user);

    const requireAuth = useCallback(() => {
        if (!getStoredUser()) {
            toast.warning('Vui lòng đăng nhập để tiếp tục.');
            openAuthModal('login');
            return false;
        }
        return true;
    }, [openAuthModal]);

    const value = useMemo(() => ({
        user,
        isAuthenticated,
        isAdmin,
        authModalOpen,
        authModalMode,
        setAuthModalMode,
        openAuthModal,
        closeAuthModal,
        login,
        logout,
        requireAuth
    }), [user, isAuthenticated, isAdmin, authModalOpen, authModalMode, openAuthModal, closeAuthModal, login, logout, requireAuth]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
