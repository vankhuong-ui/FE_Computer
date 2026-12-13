import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';

export default function AdminLoginPage() {
    const navigate = useNavigate();
    const { isAuthenticated, isAdmin, login } = useAuth();
    const [gmail, setGmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = 'Đăng nhập Quản trị — HK COMPUTER Admin';
    }, []);

    if (isAuthenticated && isAdmin) {
        return <Navigate to={CONFIG.ROUTES.ADMIN_DASHBOARD} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!gmail.trim() || !password) {
            toast.warning('Vui lòng nhập đầy đủ email quản trị và mật khẩu.');
            return;
        }
        setSubmitting(true);
        try {
            await login(gmail.trim(), password, 'ADMIN');
            toast.success('Đăng nhập quản trị thành công!');
            navigate(CONFIG.ROUTES.ADMIN_DASHBOARD, { replace: true });
        } catch (err) {
            toast.error(err.message || 'Thông tin đăng nhập quản trị không hợp lệ.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="auth-page-shell">
            <div className="auth-container">
                <div className="auth-card">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                        <img src="/favicon.svg" alt="HK" style={{ width: 34, height: 34, borderRadius: '50%' }} />
                        <div>
                            <div style={{ fontWeight: 800, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
                                HK COMPUTER Admin
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Cổng quản trị hệ thống nội bộ</div>
                        </div>
                    </div>

                    <h1 style={{ fontSize: 'var(--text-xl)', marginBottom: 4 }}>Đăng nhập Quản trị</h1>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginBottom: 20 }}>
                        Chỉ dành cho tài khoản quản trị viên được cấp quyền.
                    </p>

                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label className="form-label" htmlFor="adminGmail">Email quản trị</label>
                            <input
                                type="email"
                                id="adminGmail"
                                className="input"
                                autoComplete="username"
                                required
                                value={gmail}
                                onChange={(e) => setGmail(e.target.value)}
                                placeholder="admin@hkcomputer.vn"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="adminPassword">Mật khẩu</label>
                            <input
                                type="password"
                                id="adminPassword"
                                className="input"
                                autoComplete="current-password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                        <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={submitting}>
                            {submitting ? 'Đang xác thực...' : 'Đăng nhập Quản trị'}
                        </button>
                    </form>

                    <div style={{ marginTop: 18, textAlign: 'center' }}>
                        <Link to={CONFIG.ROUTES.HOME} style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                            ← Quay lại cửa hàng khách hàng
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
