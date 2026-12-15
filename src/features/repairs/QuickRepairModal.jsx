import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Home, MapPin, Store, Wrench, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { CONFIG, STORE_INFO } from '../../lib/config.js';
import { getStoreOpenStatus } from '../../lib/catalog-helpers.js';
import { toast } from '../../lib/toast.js';
import { getVietnamTodayIso, isValidVietnamPhone } from '../../lib/utils.js';
import { useAuth } from '../auth/AuthContext.jsx';

const SERVICE_OPTIONS = [
    { value: 'Kiểm tra lỗi tổng quát (Miễn phí)', label: 'Kiểm tra lỗi tổng quát', price: 'Miễn phí' },
    { value: 'Vệ sinh & Tra keo tản nhiệt (150.000đ)', label: 'Vệ sinh & Tra keo MX-4', price: '150.000₫' },
    { value: 'Nâng cấp RAM / Ổ cứng SSD', label: 'Nâng cấp RAM / SSD', price: 'Miễn phí lắp' },
    { value: 'Cài đặt Windows & Phần mềm (100.000đ)', label: 'Cài Windows & Phần mềm', price: '100.000₫' },
    { value: 'Thay Pin / Màn hình / Bàn phím', label: 'Thay Pin / Màn hình / Phím', price: 'Báo giá trước' },
    { value: 'Sửa phần cứng / Nguồn / Mainboard', label: 'Sửa nguồn / Mainboard', price: 'Kiểm tra báo giá' }
];

const TIME_SLOTS = [
    '08:30 - 10:00',
    '10:00 - 11:30',
    '13:30 - 15:30',
    '15:30 - 17:30',
    '17:30 - 20:00'
];

export function QuickRepairModal() {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [serviceMethod, setServiceMethod] = useState('AT_STORE');
    const [homeAddress, setHomeAddress] = useState('');
    const [deviceModel, setDeviceModel] = useState('');
    const [serviceType, setServiceType] = useState(SERVICE_OPTIONS[0].value);
    const [appointmentDate, setAppointmentDate] = useState(getVietnamTodayIso());
    const [appointmentTime, setAppointmentTime] = useState('10:00 - 11:30');
    const [issueDescription, setIssueDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [receipt, setReceipt] = useState(null);

    const showroomStatus = getStoreOpenStatus(STORE_INFO.hours);

    useEffect(() => {
        const onOpen = (event) => {
            if (user?.accountname && !customerName) setCustomerName(user.accountname);
            if (event?.detail?.serviceType) setServiceType(event.detail.serviceType);
            setAppointmentDate(getVietnamTodayIso());
            setReceipt(null);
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
        if (!customerName.trim()) {
            toast.warning('Vui lòng nhập họ tên người đặt lịch.');
            return;
        }
        if (!isValidVietnamPhone(customerPhone)) {
            toast.warning('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.');
            return;
        }
        if (serviceMethod === 'AT_HOME' && !homeAddress.trim()) {
            toast.warning('Vui lòng nhập địa chỉ sửa chữa tận nơi.');
            return;
        }
        if (!deviceModel.trim()) {
            toast.warning('Vui lòng nhập dòng máy cần kiểm tra hoặc sửa chữa.');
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
            setReceipt({
                code: `SC-${saved.id}`,
                customerName: saved.customerName || customerName.trim(),
                customerPhone: saved.customerPhone || customerPhone.trim(),
                location: serviceMethod === 'AT_HOME'
                    ? `Tận nơi: ${saved.homeAddress || homeAddress.trim()}`
                    : `${STORE_INFO.name} (${STORE_INFO.address})`,
                deviceModel: saved.deviceModel || deviceModel.trim(),
                serviceType: saved.serviceType || serviceType,
                appointmentTime: saved.appointmentTime || appointmentTime,
                appointmentDate: saved.appointmentDate || appointmentDate
            });
            toast.success(`Đặt lịch sửa chữa thành công (#SC-${saved.id})!`);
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
            <div className="modal-box repair-booking-modal">
                <div className="repair-modal-header">
                    <div>
                        <span className="repair-modal-eyebrow">
                            <Wrench size={13} strokeWidth={2.2} aria-hidden="true" />
                            <span>Trung tâm kỹ thuật HK COMPUTER</span>
                        </span>
                        <div className="repair-modal-title-row">
                            <h3 className="repair-modal-title">Đặt lịch sửa chữa &amp; bảo dưỡng</h3>
                            <span className={`badge ${showroomStatus.open ? 'badge-success' : 'badge-warning'}`}>
                                {showroomStatus.label}
                            </span>
                        </div>
                        <p className="repair-modal-description">
                            Ưu đãi giảm 20.000₫ khi đặt lịch trước · Kiểm tra lỗi miễn phí 100%, báo giá minh bạch trước khi sửa.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="repair-modal-close"
                        onClick={() => setOpen(false)}
                        aria-label="Đóng"
                    >
                        <X size={18} />
                    </button>
                </div>

                {receipt ? (
                    <div className="repair-receipt-panel">
                        <div className="repair-receipt-icon" aria-hidden="true">
                            <CheckCircle2 size={28} />
                        </div>
                        <h4 className="repair-receipt-title">Đặt lịch thành công — Mã phiếu #{receipt.code}</h4>
                        <p className="repair-receipt-sub">
                            Kỹ thuật viên HK COMPUTER sẽ liên hệ xác nhận qua số điện thoại của bạn trong ít phút.
                        </p>
                        <div className="repair-receipt-details">
                            <div><span>Khách hàng</span><strong>{receipt.customerName} · {receipt.customerPhone}</strong></div>
                            <div><span>Địa điểm</span><strong>{receipt.location}</strong></div>
                            <div><span>Thiết bị</span><strong>{receipt.deviceModel}</strong></div>
                            <div><span>Dịch vụ</span><strong>{receipt.serviceType}</strong></div>
                            <div><span>Thời gian hẹn</span><strong className="tabular-nums">{receipt.appointmentTime} · {receipt.appointmentDate}</strong></div>
                        </div>
                        <div className="repair-modal-actions">
                            <button type="button" className="btn btn-secondary" onClick={() => setReceipt(null)}>
                                Đặt thêm lịch khác
                            </button>
                            <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
                                Hoàn tất
                            </button>
                        </div>
                    </div>
                ) : (
                    <form className="repair-modal-form" onSubmit={handleSubmit}>
                        <div className="repair-modal-grid">
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrName">Họ và tên *</label>
                                <input
                                    id="qrName"
                                    className="input"
                                    placeholder="Nguyễn Văn A"
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrPhone">Số điện thoại *</label>
                                <input
                                    id="qrPhone"
                                    type="tel"
                                    className="input tabular-nums"
                                    placeholder="09xx xxx xxx"
                                    value={customerPhone}
                                    onChange={(e) => setCustomerPhone(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <fieldset className="form-group repair-modal-method-group">
                            <legend className="form-label">Hình thức tiếp nhận</legend>
                            <div className="repair-method-options">
                                <label className={`repair-method-option ${serviceMethod === 'AT_STORE' ? 'active' : ''}`}>
                                    <input
                                        type="radio"
                                        name="quickRepairMethod"
                                        value="AT_STORE"
                                        checked={serviceMethod === 'AT_STORE'}
                                        onChange={() => setServiceMethod('AT_STORE')}
                                    />
                                    <span>
                                        <strong><Store size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />Mang tới showroom</strong>
                                        <small>123 Thái Hà · Lấy liền trong ngày</small>
                                    </span>
                                </label>
                                <label className={`repair-method-option ${serviceMethod === 'AT_HOME' ? 'active' : ''}`}>
                                    <input
                                        type="radio"
                                        name="quickRepairMethod"
                                        value="AT_HOME"
                                        checked={serviceMethod === 'AT_HOME'}
                                        onChange={() => setServiceMethod('AT_HOME')}
                                    />
                                    <span>
                                        <strong><Home size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />Sửa tại nhà / Tận nơi</strong>
                                        <small>Kỹ thuật viên tới hỗ trợ tận chỗ</small>
                                    </span>
                                </label>
                            </div>
                        </fieldset>

                        {serviceMethod === 'AT_STORE' ? (
                            <div className="repair-modal-store-info">
                                <MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6, color: 'var(--brand-blue)' }} />
                                <strong>{STORE_INFO.name}:</strong> {STORE_INFO.address} · Mở cửa {STORE_INFO.hours}
                            </div>
                        ) : (
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrAddr">Địa chỉ hỗ trợ tận nơi *</label>
                                <input
                                    id="qrAddr"
                                    className="input"
                                    placeholder="Số nhà, ngõ, đường, phường/xã, quận/huyện..."
                                    value={homeAddress}
                                    onChange={(e) => setHomeAddress(e.target.value)}
                                    required
                                />
                            </div>
                        )}

                        <div className="repair-modal-grid">
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrDevice">Dòng máy cần sửa *</label>
                                <input
                                    id="qrDevice"
                                    className="input"
                                    placeholder="VD: Dell Latitude 7490, MacBook Air M2..."
                                    value={deviceModel}
                                    onChange={(e) => setDeviceModel(e.target.value)}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrService">Dịch vụ dự kiến</label>
                                <select
                                    id="qrService"
                                    className="select"
                                    value={serviceType}
                                    onChange={(e) => setServiceType(e.target.value)}
                                >
                                    {SERVICE_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label} ({opt.price})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="repair-modal-grid">
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrDate">Ngày hẹn *</label>
                                <input
                                    id="qrDate"
                                    type="date"
                                    min={getVietnamTodayIso()}
                                    className="input tabular-nums"
                                    value={appointmentDate}
                                    onChange={(e) => setAppointmentDate(e.target.value)}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="qrTime">Khung giờ dự kiến</label>
                                <select
                                    id="qrTime"
                                    className="select"
                                    value={appointmentTime}
                                    onChange={(e) => setAppointmentTime(e.target.value)}
                                >
                                    {TIME_SLOTS.map((slot) => (
                                        <option key={slot} value={slot}>{slot}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="form-group repair-modal-issue">
                            <label className="form-label" htmlFor="qrIssue">Mô tả tình trạng máy (Tùy chọn)</label>
                            <textarea
                                id="qrIssue"
                                className="textarea"
                                rows={2}
                                placeholder="VD: Máy nóng, quạt kêu to, cần vệ sinh và nâng cấp thêm 16GB RAM..."
                                value={issueDescription}
                                onChange={(e) => setIssueDescription(e.target.value)}
                            />
                        </div>

                        <div className="repair-modal-actions">
                            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                                Hủy bỏ
                            </button>
                            <button type="submit" disabled={submitting} className="btn btn-accent">
                                <CalendarClock size={16} aria-hidden="true" />
                                <span>{submitting ? 'Đang gửi lịch...' : 'Xác nhận đặt lịch'}</span>
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
