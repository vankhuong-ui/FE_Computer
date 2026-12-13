import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { slugifyVietnamese } from '../../lib/catalog-helpers.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { resolveMediaUrl } from '../../lib/utils.js';

export default function AdminBrandsPage() {
    const [brands, setBrands] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [editId, setEditId] = useState(null);
    const [nameBrands, setNameBrands] = useState('');
    const [slug, setSlug] = useState('');
    const [logo, setLogo] = useState('');
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileRef = useRef(null);

    useEffect(() => {
        document.title = 'Quản lý Thương hiệu — HK COMPUTER Admin';
    }, []);

    const loadBrands = useCallback(async () => {
        setLoading(true);
        try {
            const list = await api.get(CONFIG.ENDPOINTS.BRANDS.LIST);
            setBrands(Array.isArray(list) ? list : []);
        } catch (err) {
            toast.error(err.message || 'Không thể tải thương hiệu.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadBrands();
    }, [loadBrands]);

    const openAdd = () => {
        setEditId(null);
        setNameBrands('');
        setSlug('');
        setLogo('');
        setModalOpen(true);
    };

    const openEdit = (b) => {
        setEditId(b.id);
        setNameBrands(b.nameBrands || '');
        setSlug(b.slug || '');
        setLogo(b.logo || '');
        setModalOpen(true);
    };

    const handleUploadLogo = async (file) => {
        if (!file) return;
        const fd = new FormData();
        fd.append('files', file);
        setUploading(true);
        try {
            const res = await api.upload(CONFIG.ENDPOINTS.MEDIA.UPLOAD, fd);
            const urls = Array.isArray(res) ? res : (Array.isArray(res?.urls) ? res.urls : []);
            const first = typeof urls[0] === 'string' ? urls[0] : (urls[0]?.url || urls[0]?.path || '');
            if (!first) throw new Error('Không nhận được URL logo.');
            setLogo(first);
            toast.success('Đã tải logo thành công.');
        } catch (err) {
            toast.error(err.message || 'Tải logo thất bại.');
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        const name = nameBrands.trim();
        if (!name) {
            toast.warning('Vui lòng nhập tên thương hiệu.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                nameBrands: name,
                slug: slug.trim() || slugifyVietnamese(name),
                logo: logo.trim()
            };
            if (editId) {
                await api.put(CONFIG.ENDPOINTS.BRANDS.UPDATE(editId), payload);
                toast.success('Đã cập nhật thương hiệu.');
            } else {
                await api.post(CONFIG.ENDPOINTS.BRANDS.CREATE, payload);
                toast.success('Đã tạo thương hiệu mới.');
            }
            setModalOpen(false);
            loadBrands();
        } catch (err) {
            toast.error(err.message || 'Không thể lưu thương hiệu.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (b) => {
        const ok = await toast.confirm({
            title: 'Xóa thương hiệu?',
            message: `Bạn có chắc muốn xóa thương hiệu "${b.nameBrands}"?`,
            confirmText: 'Xóa',
            danger: true
        });
        if (!ok) return;
        try {
            await api.delete(CONFIG.ENDPOINTS.BRANDS.DELETE(b.id));
            toast.success('Đã xóa thương hiệu.');
            loadBrands();
        } catch (err) {
            toast.error(err.message || 'Không thể xóa thương hiệu.');
        }
    };

    return (
        <>
            <div className="table-toolbar">
                <div>
                    <h1 style={{ fontSize: 'var(--text-2xl)' }}>Quản lý Thương hiệu</h1>
                    <p style={{ fontSize: 'var(--text-xs)' }}>Danh sách các hãng sản xuất Laptop, PC và linh kiện phân phối tại cửa hàng.</p>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>+ Thêm thương hiệu</button>
            </div>

            <div className="table-container">
                <table className="table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Logo</th>
                            <th>Tên thương hiệu</th>
                            <th>Slug</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32 }}>Đang tải...</td></tr>
                        ) : !brands.length ? (
                            <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32 }}>Chưa có thương hiệu nào.</td></tr>
                        ) : brands.map((b) => (
                            <tr key={b.id}>
                                <td className="tabular-nums">#{b.id}</td>
                                <td>
                                    {b.logo ? (
                                        <img src={resolveMediaUrl(b.logo)} alt={b.nameBrands} style={{ height: 28, maxWidth: 80, objectFit: 'contain' }} />
                                    ) : (
                                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>—</span>
                                    )}
                                </td>
                                <td style={{ fontWeight: 600 }}>{b.nameBrands}</td>
                                <td className="mono-spec" style={{ fontSize: 'var(--text-xs)' }}>{b.slug || '-'}</td>
                                <td>
                                    <div className="admin-action-icons">
                                        <button type="button" className="btn-icon" title="Sửa thương hiệu" onClick={() => openEdit(b)}><Pencil size={16} /></button>
                                        <button type="button" className="btn-icon is-danger" title="Xóa thương hiệu" onClick={() => handleDelete(b)}><Trash2 size={16} /></button>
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
                aria-label={editId ? 'Cập nhật thương hiệu' : 'Thêm thương hiệu'}
                onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}
            >
                <div className="modal-box modal-box--sm">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>{editId ? `Sửa thương hiệu #${editId}` : 'Thêm thương hiệu mới'}</h3>
                        <button type="button" className="modal-close-btn" aria-label="Đóng" onClick={() => setModalOpen(false)}>×</button>
                    </div>
                    <form onSubmit={handleSave}>
                        <div className="form-group">
                            <label className="form-label" htmlFor="brandName">Tên thương hiệu</label>
                            <input
                                type="text"
                                id="brandName"
                                className="input"
                                required
                                value={nameBrands}
                                onChange={(e) => {
                                    setNameBrands(e.target.value);
                                    if (!editId) setSlug(slugifyVietnamese(e.target.value));
                                }}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="brandSlug">Slug URL</label>
                            <input type="text" id="brandSlug" className="input mono-spec" value={slug} onChange={(e) => setSlug(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="brandLogo">Logo (URL hoặc tải ảnh)</label>
                            <div style={{ display: 'flex', gap: 8 }}>
                                <input type="text" id="brandLogo" className="input" value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="/api/media/... hoặc https://..." />
                                <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handleUploadLogo(e.target.files?.[0])} />
                                <button type="button" className="btn btn-secondary btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                                    {uploading ? '...' : 'Tải ảnh'}
                                </button>
                            </div>
                            {logo && (
                                <div style={{ marginTop: 8, padding: 8, background: 'var(--surface-subtle)', borderRadius: 6, textAlign: 'center' }}>
                                    <img src={resolveMediaUrl(logo)} alt="Xem trước logo" style={{ maxHeight: 40, objectFit: 'contain' }} />
                                </div>
                            )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Hủy</button>
                            <button type="submit" className="btn btn-primary" disabled={saving || uploading}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
