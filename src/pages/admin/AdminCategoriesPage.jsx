import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { slugifyVietnamese } from '../../lib/catalog-helpers.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';

const GROUP_LABELS = {
    LAPTOP: 'Laptop',
    PC: 'PC & Màn hình',
    ACCESSORY: 'Phụ kiện & Linh kiện'
};

export default function AdminCategoriesPage() {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [editId, setEditId] = useState(null);
    const [nameCategories, setNameCategories] = useState('');
    const [slug, setSlug] = useState('');
    const [groupType, setGroupType] = useState('LAPTOP');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        document.title = 'Quản lý Danh mục — HK COMPUTER Admin';
    }, []);

    const loadCategories = useCallback(async () => {
        setLoading(true);
        try {
            const list = await api.get(CONFIG.ENDPOINTS.CATEGORIES.LIST);
            setCategories(Array.isArray(list) ? list : []);
        } catch (err) {
            toast.error(err.message || 'Không thể tải danh mục.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    const openAdd = () => {
        setEditId(null);
        setNameCategories('');
        setSlug('');
        setGroupType('LAPTOP');
        setModalOpen(true);
    };

    const openEdit = (cat) => {
        setEditId(cat.id);
        setNameCategories(cat.nameCategories || '');
        setSlug(cat.slug || '');
        setGroupType((cat.groupType || 'LAPTOP').toUpperCase());
        setModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        const name = nameCategories.trim();
        if (!name) {
            toast.warning('Vui lòng nhập tên danh mục.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                nameCategories: name,
                slug: slug.trim() || slugifyVietnamese(name),
                groupType
            };
            if (editId) {
                await api.put(CONFIG.ENDPOINTS.CATEGORIES.UPDATE(editId), payload);
                toast.success('Đã cập nhật danh mục.');
            } else {
                await api.post(CONFIG.ENDPOINTS.CATEGORIES.CREATE, payload);
                toast.success('Đã tạo danh mục mới.');
            }
            setModalOpen(false);
            loadCategories();
        } catch (err) {
            toast.error(err.message || 'Không thể lưu danh mục.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (cat) => {
        const ok = await toast.confirm({
            title: 'Xóa danh mục?',
            message: `Bạn có chắc muốn xóa danh mục "${cat.nameCategories}"?`,
            confirmText: 'Xóa',
            danger: true
        });
        if (!ok) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.CATEGORIES.DELETE(cat.id));
            toast.success('Đã xóa danh mục.');
            loadCategories();
        } catch (err) {
            toast.error(err.message || 'Không thể xóa danh mục (có thể đang có sản phẩm thuộc danh mục này).');
        }
    };

    return (
        <>
            <div className="table-toolbar">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Quản lý Danh mục</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Phân nhóm sản phẩm theo ngành hàng Laptop, PC &amp; Màn hình, Phụ kiện.</p>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>+ Thêm danh mục</button>
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Tên danh mục</th>
                            <th>Slug</th>
                            <th>Nhóm ngành</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32 }}>Đang tải...</td></tr>
                        ) : !categories.length ? (
                            <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32 }}>Chưa có danh mục nào.</td></tr>
                        ) : categories.map((c) => (
                            <tr key={c.id}>
                                <td className="tabular-nums">#{c.id}</td>
                                <td style={{ fontWeight: 600 }}>{c.nameCategories}</td>
                                <td className="mono-spec" style={{ fontSize: 'var(--text-xs)' }}>{c.slug || '-'}</td>
                                <td><span className="badge badge-info">{GROUP_LABELS[(c.groupType || '').toUpperCase()] || c.groupType || '-'}</span></td>
                                <td>
                                    <div className="admin-action-icons">
                                        <button type="button" className="btn-icon" title="Sửa danh mục" onClick={() => openEdit(c)}><Pencil size={16} /></button>
                                        <button type="button" className="btn-icon is-danger" title="Xóa danh mục" onClick={() => handleDelete(c)}><Trash2 size={16} /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div
                className={`modal-backdrop ${modalOpen ? 'active' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-label={editId ? 'Cập nhật danh mục' : 'Thêm danh mục'}
                onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}
            >
                <div className="modal-box modal-box--sm">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>{editId ? `Sửa danh mục #${editId}` : 'Thêm danh mục mới'}</h3>
                        <button type="button" className="modal-close-btn" aria-label="Đóng" onClick={() => setModalOpen(false)}>×</button>
                    </div>
                    <form onSubmit={handleSave}>
                        <div className="form-group">
                            <label className="form-label" htmlFor="catName">Tên danh mục</label>
                            <input
                                type="text"
                                id="catName"
                                className="input"
                                required
                                value={nameCategories}
                                onChange={(e) => {
                                    setNameCategories(e.target.value);
                                    if (!editId) setSlug(slugifyVietnamese(e.target.value));
                                }}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="catSlug">Slug URL</label>
                            <input type="text" id="catSlug" className="input mono-spec" value={slug} onChange={(e) => setSlug(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="catGroup">Nhóm ngành hàng</label>
                            <select id="catGroup" className="select" value={groupType} onChange={(e) => setGroupType(e.target.value)}>
                                <option value="LAPTOP">Laptop</option>
                                <option value="PC">PC &amp; Màn hình</option>
                                <option value="ACCESSORY">Phụ kiện &amp; Linh kiện</option>
                            </select>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Hủy</button>
                            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
