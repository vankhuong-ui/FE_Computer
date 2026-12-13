import React, { useEffect, useState } from 'react';
import { api, setAccessToken } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { useAuth } from './AuthContext.jsx';

export function AuthModal() {
    const { authModalOpen, authModalMode, setAuthModalMode, closeAuthModal, login } = useAuth();
    const [loginEmail, setLoginEmail] = useState('');
    const [loginPass, setLoginPass] = useState('');
    const [regName, setRegName] = useState('');
    const [regEmail, setRegEmail] = useState('');
    const [regPass, setRegPass] = useState('');
    const [regConfirm, setRegConfirm] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [pendingOtpEmail, setPendingOtpEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!authModalOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') closeAuthModal();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [authModalOpen, closeAuthModal]);

    if (!authModalOpen) return null;

    const title = authModalMode === 'register'
        ? 'Đăng ký tài khoản'
        : (authModalMode === 'otp' ? 'Xác thực Email' : 'Đăng nhập');
    const subtitle = authModalMode === 'register'
        ? 'Tạo tài khoản nhanh trong 30 giây để mua hàng & lưu bảo hành'
        : (authModalMode === 'otp'
            ? 'Nhập mã OTP vừa gửi về hộp thư của bạn'
            : 'Đăng nhập để thanh toán nhanh & quản lý bảo hành điện tử');

    const handleLogin = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const acc = await login(loginEmail.trim(), loginPass, 'CUSTOMER');
            const role = String(acc?.role || acc?.authorities?.[0]?.authority || '').toUpperCase();
            if (role.includes('ADMIN')) {
                setAccessToken(null);
                sessionStorage.removeItem('accountInfo');
                try {
                    await fetch(`${CONFIG.API_BASE_URL}${CONFIG.ENDPOINTS.AUTH.LOGOUT}`, { method: 'POST', credentials: 'include' });
                } catch (_) {}
                window.dispatchEvent(new CustomEvent('hk:auth-changed', { detail: null }));
                toast.error('Email hoặc mật khẩu không chính xác.');
                return;
            }
            toast.success(`Xin chào ${acc?.accountname || 'quý khách'}!`);
            setLoginPass('');
            closeAuthModal();
        } catch (err) {
            toast.error(err.message || 'Email hoặc mật khẩu không chính xác.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        if (regPass !== regConfirm) {
            toast.warning('Mật khẩu nhập lại không khớp.');
            return;
        }
        setSubmitting(true);
        try {
            const gmail = regEmail.trim();
            await api.post(CONFIG.ENDPOINTS.AUTH.REGISTER, {
                accountname: regName.trim(),
                gmail,
                password: regPass
            });
            setPendingOtpEmail(gmail);
            sessionStorage.setItem('pendingVerifyGmail', gmail);
            api.post(CONFIG.ENDPOINTS.AUTH.SEND_OTP, { gmail }).catch(() => {});
            toast.success('Đăng ký thành công! Vui lòng nhập mã OTP gửi về email.');
            setAuthModalMode('otp');
        } catch (err) {
            toast.error(err.message || 'Không thể đăng ký tài khoản.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await api.post(CONFIG.ENDPOINTS.AUTH.CHECK_OTP, {
                gmail: pendingOtpEmail,
                code: otpCode.trim()
            });
            toast.success('Xác thực thành công! Hãy đăng nhập để nhận ưu đãi & mua hàng.');
            setLoginEmail(pendingOtpEmail);
            setLoginPass('');
            setOtpCode('');
            setAuthModalMode('login');
        } catch (err) {
            toast.error(err.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleResendOtp = async () => {
        if (!pendingOtpEmail) return;
        try {
            await api.post(CONFIG.ENDPOINTS.AUTH.SEND_OTP, { gmail: pendingOtpEmail });
            toast.info('Đã gửi lại mã OTP mới.');
        } catch (err) {
            toast.error(err.message || 'Không thể gửi lại mã OTP.');
        }
    };

    return (
        <div
            className="hk-modal-backdrop active"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hkAuthModalTitle"
            onClick={(e) => { if (e.target === e.currentTarget) closeAuthModal(); }}
        >
            <div className="hk-modal-box hk-auth-modal-box" style={{ maxWidth: 416, padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
                    <div>
                        <h3 id="hkAuthModalTitle" style={{ fontSize: '1.25rem', margin: '0 0 4px' }}>{title}</h3>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: 0 }}>{subtitle}</p>
                    </div>
                    <button type="button" className="modal-close-btn" onClick={closeAuthModal} aria-label="Đóng">×</button>
                </div>

                {authModalMode === 'login' && (
                    <div>
                        <form onSubmit={handleLogin}>
                            <div className="form-group" style={{ marginBottom: 12 }}>
                                <label className="form-label" htmlFor="hkLoginEmail">Email</label>
                                <input
                                    type="email"
                                    id="hkLoginEmail"
                                    className="input"
                                    style={{ height: 42 }}
                                    value={loginEmail}
                                    onChange={(e) => setLoginEmail(e.target.value)}
                                    required
                                    autoComplete="email"
                                />
                            </div>
                            <div className="form-group" style={{ marginBottom: 16 }}>
                                <label className="form-label" htmlFor="hkLoginPass">Mật khẩu</label>
                                <input
                                    type="password"
                                    id="hkLoginPass"
                                    className="input"
                                    style={{ height: 42 }}
                                    value={loginPass}
                                    onChange={(e) => setLoginPass(e.target.value)}
                                    required
                                    autoComplete="current-password"
                                />
                            </div>
                            <button type="submit" disabled={submitting} className="btn btn-primary" style={{ width: '100%', height: 44, fontWeight: 700 }}>
                                {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
                            </button>
                        </form>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0', color: 'var(--text-muted)', fontSize: 12 }}>
                            <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                            <span>Hoặc</span>
                            <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                        </div>

                        <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ width: '100%', height: 42, fontSize: 13 }}
                            onClick={() => { window.location.href = `${CONFIG.API_BASE_URL}/oauth2/authorization/google`; }}
                        >
                            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.55 10.78l7.98-6.19z" />
                                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                            </svg>
                            <span>Tiếp tục với Google</span>
                        </button>

                        <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
                            Chưa có tài khoản?{' '}
                            <button
                                type="button"
                                style={{ background: 'none', border: 'none', color: 'var(--brand-orange-dark)', fontWeight: 700, cursor: 'pointer', padding: '0 2px', fontSize: 13 }}
                                onClick={() => setAuthModalMode('register')}
                            >
                                Đăng ký ngay
                            </button>
                        </div>
                    </div>
                )}

                {authModalMode === 'register' && (
                    <div>
                        <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--brand-blue-soft)', border: '1px solid var(--brand-blue)', fontSize: 12, color: 'var(--brand-blue-dark)', marginBottom: 14, lineHeight: 1.45 }}>
                            <b>Quyền lợi thành viên:</b> Lưu giỏ hàng đồng bộ, theo dõi trạng thái đơn hàng &amp; tự động kích hoạt mã bảo hành điện tử ngay khi thanh toán.
                        </div>
                        <form onSubmit={handleRegister}>
                            <div className="form-group" style={{ marginBottom: 10 }}>
                                <label className="form-label" htmlFor="hkRegName">Họ và tên</label>
                                <input type="text" id="hkRegName" className="input" style={{ height: 40 }} autoComplete="name" value={regName} onChange={(e) => setRegName(e.target.value)} required minLength={2} />
                            </div>
                            <div className="form-group" style={{ marginBottom: 10 }}>
                                <label className="form-label" htmlFor="hkRegEmail">Email</label>
                                <input type="email" id="hkRegEmail" className="input" style={{ height: 40 }} value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required autoComplete="email" />
                            </div>
                            <div className="form-group" style={{ marginBottom: 10 }}>
                                <label className="form-label" htmlFor="hkRegPass">Mật khẩu</label>
                                <input type="password" id="hkRegPass" className="input" style={{ height: 40 }} placeholder="Tối thiểu 8 ký tự" value={regPass} onChange={(e) => setRegPass(e.target.value)} required minLength={8} autoComplete="new-password" />
                            </div>
                            <div className="form-group" style={{ marginBottom: 16 }}>
                                <label className="form-label" htmlFor="hkRegConfirm">Nhập lại mật khẩu</label>
                                <input type="password" id="hkRegConfirm" className="input" style={{ height: 40 }} value={regConfirm} onChange={(e) => setRegConfirm(e.target.value)} required minLength={8} autoComplete="new-password" />
                            </div>
                            <button type="submit" disabled={submitting} className="btn btn-primary" style={{ width: '100%', height: 44, fontWeight: 700 }}>
                                {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký tài khoản'}
                            </button>
                        </form>
                        <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
                            Đã có tài khoản?{' '}
                            <button
                                type="button"
                                style={{ background: 'none', border: 'none', color: 'var(--brand-blue)', fontWeight: 700, cursor: 'pointer', padding: '0 2px', fontSize: 13 }}
                                onClick={() => setAuthModalMode('login')}
                            >
                                Đăng nhập
                            </button>
                        </div>
                    </div>
                )}

                {authModalMode === 'otp' && (
                    <div>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: '0 0 12px' }}>
                            Mã xác thực đã được gửi tới <b>{pendingOtpEmail}</b>.
                        </p>
                        <form onSubmit={handleVerifyOtp}>
                            <div className="form-group" style={{ marginBottom: 16 }}>
                                <label className="form-label" htmlFor="hkOtpCode">Mã xác thực OTP (6 chữ số)</label>
                                <input
                                    type="text"
                                    id="hkOtpCode"
                                    className="input tabular-nums"
                                    style={{ height: 44, textAlign: 'center', fontSize: 18, letterSpacing: 4, fontWeight: 700 }}
                                    maxLength={6}
                                    value={otpCode}
                                    onChange={(e) => setOtpCode(e.target.value)}
                                    required
                                />
                            </div>
                            <button type="submit" disabled={submitting} className="btn btn-primary" style={{ width: '100%', height: 44, fontWeight: 700 }}>
                                {submitting ? 'Đang xác thực...' : 'Xác nhận & Hoàn tất'}
                            </button>
                        </form>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, fontSize: 12.5 }}>
                            <button type="button" style={{ background: 'none', border: 'none', color: 'var(--brand-blue)', fontWeight: 600, cursor: 'pointer', padding: 0 }} onClick={handleResendOtp}>
                                Gửi lại mã OTP
                            </button>
                            <button type="button" style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 0 }} onClick={() => setAuthModalMode('login')}>
                                Quay lại đăng nhập
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
