import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { toast } from '../../lib/toast.js';
import { getVietnamTodayIso, isValidVietnamPhone } from '../../lib/utils.js';
import { useAuth } from '../auth/AuthContext.jsx';

export function QuickRepairModal() {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [serviceMethod, setServiceMethod] = useState('AT_STORE');
    const [homeAddress, setHomeAddress] = useState('');
    const [deviceModel, setDeviceModel] = useState('');
    const [serviceType, setServiceType] = useState('Kiểm tra lỗi tổng quát (Miễn phí)');
    const [appointmentDate, setAppointmentDate] = useState(getVietnamTodayIso());
    const [appointmentTime, setAppointmentTime] = useState('10:00 - 11:30');
    const [issueDescription, setIssueDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const onOpen = (event) => {
            if (user?.accountname && !customerName) setCustomerName(user.accountname);
            if (event?.detail?.serviceType) setServiceType(event.detail.serviceType);
            setAppointmentDate(getVietnamTodayIso());
            setOpen(true);
        };
        window.addEventListener('hk:quick-repair-open', onOpen);
        return () => window.removeEventListener('hk:quick-repair-open', onOpen);
    }, [user, customerName]);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open]);

    if (!open) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!isValidVietnamPhone(customerPhone)) {
            toast.warning('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
            return;
        }
        if (serviceMethod === 'AT_HOME' && !homeAddress.trim()) {
            toast.warning('Vui lòng nhập địa chỉ sửa chữa tận nơi.');
            return;
        }
        setSubmitting(true);
        try {
            const saved = await api.post(CONFIG.ENDPOINTS.REPAIRS.CREATE, {
                customerName: customerName.trim(),
                customerPhone: customerPhone.trim(),
                customerEmail: user?.gmail || null,
                serviceMethod,
                homeAddress: serviceMethod === 'AT_HOME' ? homeAddress.trim() : null,
                deviceModel: deviceModel.trim(),
                serviceType,
                appointmentDate,
                appointmentTime,
                issueDescription: issueDescription.trim()
            });
            toast.success(`Đặt lịch sửa chữa thành công (#SC-${saved.id})!`);
            setOpen(false);
            setDeviceModel('');
            setIssueDescription('');
        } catch (err) {
            toast.error(err.message || 'Không thể đặt lịch sửa chữa.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="modal-backdrop active"
            role="dialog"
            aria-modal="true"
            aria-label="Đặt lịch sửa chữa nhanh"
            onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
            <div className="modal-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <div>
                        <h3 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Đặt lịch sửa chữa nhanh</h3>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: '2px 0 0' }}>Showroom 123 Thái Hà hoặc kỹ thuật viên hỗ trợ tận nơi</p>
                    </div>
                    <button type="button" className="modal-close-btn" onClick={() => setOpen(false)} aria-label="Đóng">×</button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-row-2">
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrName">Họ và tên</label>
                            <input id="qrName" className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrPhone">Số điện thoại</label>
                            <input id="qrPhone" type="tel" className="input tabular-nums" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required />
                        </div>
                    </div>

                    <fieldset className="form-group" style={{ border: 'none', padding: 0 }}>
                        <legend className="form-label">Phương thức</legend>
                        <div className="method-segment">
                            <label className={`method-option ${serviceMethod === 'AT_STORE' ? 'active' : ''}`}>
                                <input type="radio" name="quickRepairMethod" value="AT_STORE" checked={serviceMethod === 'AT_STORE'} onChange={() => setServiceMethod('AT_STORE')} />
                                <span>Tại showroom</span>
                            </label>
                            <label className={`method-option ${serviceMethod === 'AT_HOME' ? 'active' : ''}`}>
                                <input type="radio" name="quickRepairMethod" value="AT_HOME" checked={serviceMethod === 'AT_HOME'} onChange={() => setServiceMethod('AT_HOME')} />
                                <span>Sửa tận nơi</span>
                            </label>
                        </div>
                    </fieldset>

                    {serviceMethod === 'AT_HOME' && (
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrAddr">Địa chỉ tận nơi</label>
                            <input id="qrAddr" className="input" value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} required />
                        </div>
                    )}

                    <div className="form-row-2">
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrDevice">Dòng máy</label>
                            <input id="qrDevice" className="input" value={deviceModel} onChange={(e) => setDeviceModel(e.target.value)} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrService">Dịch vụ</label>
                            <select id="qrService" className="select" value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
                                <option value="Kiểm tra lỗi tổng quát (Miễn phí)">Kiểm tra lỗi — Miễn phí</option>
                                <option value="Vệ sinh & Tra keo tản nhiệt (150.000đ)">Vệ sinh &amp; Tra keo — 150.000₫</option>
                                <option value="Nâng cấp RAM / Ổ cứng SSD">Nâng cấp RAM / SSD</option>
                                <option value="Cài đặt Windows & Phần mềm (100.000đ)">Cài Windows &amp; Phần mềm</option>
                                <option value="Thay Pin / Màn hình / Bàn phím">Thay Pin / Màn hình / Bàn phím</option>
                            </select>
                        </div>
                    </div>

                    <div className="form-row-2">
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrDate">Ngày hẹn</label>
                            <input id="qrDate" type="date" min={getVietnamTodayIso()} className="input tabular-nums" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="qrTime">Khung giờ</label>
                            <select id="qrTime" className="select" value={appointmentTime} onChange={(e) => setAppointmentTime(e.target.value)}>
                                <option value="08:30 - 10:00">08:30 - 10:00</option>
                                <option value="10:00 - 11:30">10:00 - 11:30</option>
                                <option value="13:30 - 15:30">13:30 - 15:30</option>
                                <option value="15:30 - 17:30">15:30 - 17:30</option>
                                <option value="17:30 - 20:00">17:30 - 20:00</option>
                            </select>
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="qrIssue">Ghi chú tình trạng máy</label>
                        <textarea id="qrIssue" className="textarea" rows={2} value={issueDescription} onChange={(e) => setIssueDescription(e.target.value)} />
                    </div>

                    <button type="submit" disabled={submitting} className="btn btn-accent repair-submit-button">
                        {submitting ? 'Đang gửi...' : 'Xác nhận đặt lịch'}
                    </button>
                </form>
            </div>
        </div>
    );
}
