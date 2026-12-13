import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';

export default function AdminAccountsPage() {
    const { user: currentUser } = useAuth();
    const [accounts, setAccounts] = useState([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        document.title = 'Quản lý Tài khoản — HK COMPUTER Admin';
    }, []);

    const loadAccounts = useCallback(async (targetPage = 0, query = searchQuery) => {
        setLoading(true);
        try {
            const q = query.trim();
            if (q) {
                const list = await api.get(CONFIG.ENDPOINTS.AUTH.SEARCH_EMAIL, { accountname: q, gmail: q });
                setAccounts(Array.isArray(list) ? list : []);
                setPage(0);
                setTotalPages(1);
                return;
            }
            const data = await api.get(CONFIG.ENDPOINTS.AUTH.ADMIN_LIST, {
                page_no: targetPage,
                page_size: 10,
                sortBy: 'id',
                sortDir: 'asc'
            });
            setAccounts(Array.isArray(data?.content) ? data.content : []);
            setPage(targetPage);
            setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh sách tài khoản.');
        } finally {
            setLoading(false);
        }
    }, [searchQuery]);

    useEffect(() => {
        loadAccounts(0, '');
    }, []);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        loadAccounts(0, searchQuery);
    };

    const handleToggleEnable = async (acc) => {
        const willEnable = !acc.enabled;
        const ok = await toast.confirm({
            title: willEnable ? 'Kích hoạt tài khoản?' : 'Khóa tài khoản?',
            message: `${willEnable ? 'Mở khóa và cho phép đăng nhập lại' : 'Tạm khóa quyền đăng nhập'} đối với tài khoản "${acc.gmail || `#${acc.id}`}"?`,
            confirmText: willEnable ? 'Kích hoạt' : 'Khóa tài khoản',
            danger: !willEnable
        });
        if (!ok) return;
        try {
            await api.put(CONFIG.ENDPOINTS.AUTH.ADMIN_ENABLE(acc.id), willEnable);
            toast.success(willEnable ? 'Đã kích hoạt tài khoản thành công!' : 'Đã khóa tài khoản thành công!');
            loadAccounts(page, searchQuery);
        } catch (err) {
            toast.error(err.message || 'Không thể cập nhật trạng thái tài khoản.');
        }
    };

    return (
        <>
            <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Quản lý Tài khoản</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Tra cứu thành viên, phân quyền quản trị và kiểm soát trạng thái hoạt động.</p>
                </div>
                <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8 }}>
                    <input
                        type="search"
                        className="input"
                        style={{ minWidth: 240 }}
                        placeholder="Tìm theo tên hoặc email..."
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            if (!e.target.value.trim()) loadAccounts(0, '');
                        }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">Tìm kiếm</button>
                </form>
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Tên tài khoản</th>
                            <th>Email</th>
                            <th>Vai trò</th>
                            <th>Trạng thái</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32 }}>Đang tải...</td></tr>
                        ) : !accounts.length ? (
                            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32 }}>Không có tài khoản nào phù hợp.</td></tr>
                        ) : accounts.map((acc) => {
                            const isSelf = currentUser && (
                                Number(currentUser.id) === Number(acc.id) ||
                                (currentUser.gmail && acc.gmail && currentUser.gmail.toLowerCase() === acc.gmail.toLowerCase())
                            );
                            const disableSelfLock = Boolean(isSelf && acc.enabled);
                            return (
                                <tr key={acc.id}>
                                    <td className="tabular-nums">#{acc.id}</td>
                                    <td style={{ fontWeight: 500 }}>{acc.accountname || '-'}</td>
                                    <td>{acc.gmail || '-'}</td>
                                    <td>
                                        <span className="badge badge-info">
                                            {(acc.role || '').toUpperCase().includes('ADMIN') ? 'Quản trị viên' : 'Khách hàng'}
                                        </span>
                                    </td>
                                    <td>
                                        {acc.enabled ? (
                                            <span className="badge badge-success">Hoạt động</span>
                                        ) : (
                                            <span className="badge badge-danger">Đã khóa</span>
                                        )}
                                    </td>
                                    <td>
                                        <div className="admin-action-icons">
                                            <button
                                                type="button"
                                                className={`btn-icon ${acc.enabled ? 'is-danger' : 'is-success'}`}
                                                disabled={disableSelfLock}
                                                title={disableSelfLock ? 'Không thể tự khóa tài khoản đang đăng nhập' : (acc.enabled ? 'Khóa tài khoản' : 'Kích hoạt tài khoản')}
                                                aria-label={acc.enabled ? 'Khóa tài khoản' : 'Kích hoạt tài khoản'}
                                                onClick={() => handleToggleEnable(acc)}
                                            >
                                                {acc.enabled ? <Lock size={16} /> : <Unlock size={16} />}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <Pagination page={page} totalPages={totalPages} onChange={(p) => loadAccounts(p, searchQuery)} />
        </>
    );
}
