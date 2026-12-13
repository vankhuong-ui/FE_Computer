import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { AuthModal } from '../features/auth/AuthModal.jsx';
import { api } from '../lib/api.js';
import { CONFIG } from '../lib/config.js';
import { toast } from '../lib/toast.js';

export default function SetPasswordPage() {
    const navigate = useNavigate();
    const { isAuthenticated, openAuthModal } = useAuth();
    const [checking, setChecking] = useState(true);
    const [hasPassword, setHasPassword] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        document.title = 'Thiết lập & Đổi mật khẩu — HK COMPUTER';
    }, []);

    useEffect(() => {
        if (!isAuthenticated) {
            setChecking(false);
            return;
        }
        (async () => {
            try {
                const res = await api.get(CONFIG.ENDPOINTS.AUTH.CHECK_PASSWORD);
                setHasPassword(res?.hasPassword !== false);
            } catch (_) {
                setHasPassword(false);
            } finally {
                setChecking(false);
            }
        })();
    }, [isAuthenticated]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (newPassword.length < 6) {
            toast.warning('Mật khẩu mới phải có ít nhất 6 ký tự.');
            return;
        }
        if (newPassword !== confirmPassword) {
            toast.warning('Mật khẩu xác nhận không khớp.');
            return;
        }
        setSubmitting(true);
        try {
            await api.post(CONFIG.ENDPOINTS.AUTH.SET_GOOGLE_PASSWORD, {
                password: hasPassword ? currentPassword : '',
                newPassword
            });
            toast.success('Cập nhật mật khẩu thành công!');
            navigate(CONFIG.ROUTES.PROFILE, { replace: true });
        } catch (err) {
            toast.error(err.message || 'Không thể cập nhật mật khẩu.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="auth-page-shell">
            <div className="auth-container">
                <div className="auth-card">
                    <div style={{ marginBottom: 20 }}>
                        <Link to={CONFIG.ROUTES.HOME} style={{ fontSize: 'var(--text-xs)', color: 'var(--brand-blue)', fontWeight: 600 }}>
                            ← Về trang chủ HK COMPUTER
                        </Link>
                        <h1 style={{ fontSize: 'var(--text-xl)', margin: '10px 0 4px' }}>
                            {hasPassword ? 'Đổi mật khẩu tài khoản' : 'Thiết lập mật khẩu đăng nhập'}
                        </h1>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: 0 }}>
                            {hasPassword
                                ? 'Nhập mật khẩu hiện tại và mật khẩu mới để cập nhật bảo mật.'
                                : 'Tạo mật khẩu để đăng nhập trực tiếp bằng email ngoài tài khoản Google.'}
                        </p>
                    </div>

                    {!isAuthenticated ? (
                        <div style={{ textAlign: 'center', padding: '12px 0' }}>
                            <p style={{ fontSize: 'var(--text-sm)', marginBottom: 14 }}>
                                Vui lòng đăng nhập để thiết lập hoặc thay đổi mật khẩu.
                            </p>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuthModal('login')}>
                                Đăng nhập
                            </button>
                        </div>
                    ) : checking ? (
                        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>Đang kiểm tra trạng thái tài khoản...</p>
                    ) : (
                        <form onSubmit={handleSubmit}>
                            {hasPassword && (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="curPwd">Mật khẩu hiện tại</label>
                                    <input
                                        type="password"
                                        id="curPwd"
                                        className="input"
                                        required
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                    />
                                </div>
                            )}
                            <div className="form-group">
                                <label className="form-label" htmlFor="newPwd">Mật khẩu mới</label>
                                <input
                                    type="password"
                                    id="newPwd"
                                    className="input"
                                    required
                                    minLength={6}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="cfPwd">Xác nhận mật khẩu mới</label>
                                <input
                                    type="password"
                                    id="cfPwd"
                                    className="input"
                                    required
                                    minLength={6}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                />
                            </div>
                            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={submitting}>
                                {submitting ? 'Đang cập nhật...' : 'Lưu mật khẩu'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
            <AuthModal />
        </div>
    );
}
