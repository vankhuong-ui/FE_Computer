import React from 'react';
import { CalendarClock, MapPin, Wrench } from 'lucide-react';
import { STORE_INFO } from '../../lib/config.js';
import { getStoreOpenStatus } from '../../lib/catalog-helpers.js';

const COMPACT_SERVICES = [
    { key: 'Kiểm tra lỗi tổng quát (Miễn phí)', label: 'Kiểm tra lỗi', price: 'Miễn phí' },
    { key: 'Vệ sinh & Tra keo tản nhiệt (150.000đ)', label: 'Vệ sinh & Tra keo', price: '150k' },
    { key: 'Nâng cấp RAM / Ổ cứng SSD', label: 'Nâng cấp RAM / SSD', price: 'Miễn phí lắp' },
    { key: 'Cài đặt Windows & Phần mềm (100.000đ)', label: 'Cài Win & Phần mềm', price: '100k' }
];

export function CompactRepairBanner() {
    const showroomStatus = getStoreOpenStatus(STORE_INFO.hours);

    const openRepairModal = (serviceType = '') => {
        window.dispatchEvent(new CustomEvent('hk:quick-repair-open', {
            detail: serviceType ? { serviceType } : undefined
        }));
    };

    return (
        <section id="repair-center" className="compact-repair-banner" aria-label="Dịch vụ kỹ thuật và sửa chữa">
            <div className="compact-repair-main">
                <div className="compact-repair-heading">
                    <span className="compact-repair-icon" aria-hidden="true">
                        <Wrench size={18} strokeWidth={2.1} />
                    </span>
                    <div>
                        <h2 className="compact-repair-title">Trung tâm sửa chữa &amp; bảo dưỡng HK COMPUTER</h2>
                        <p className="compact-repair-sub">
                            <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                            <span>{STORE_INFO.address}</span>
                            <span className="compact-repair-dot" aria-hidden="true">·</span>
                            <span className={`compact-repair-status ${showroomStatus.open ? 'is-open' : ''}`}>
                                {showroomStatus.label}
                            </span>
                        </p>
                    </div>
                </div>

                <div className="compact-repair-pills" role="list" aria-label="Bảng giá dịch vụ nhanh">
                    {COMPACT_SERVICES.map((srv) => (
                        <button
                            key={srv.key}
                            type="button"
                            className="compact-service-pill"
                            onClick={() => openRepairModal(srv.key)}
                        >
                            <span>{srv.label}</span>
                            <strong className="tabular-nums">{srv.price}</strong>
                        </button>
                    ))}
                </div>
            </div>

            <div className="compact-repair-cta">
                <button
                    type="button"
                    className="btn btn-accent compact-repair-btn"
                    onClick={() => openRepairModal()}
                >
                    <CalendarClock size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>Đặt lịch ngay</span>
                </button>
                <span className="compact-repair-promo">Giảm 20.000₫ khi đặt trước</span>
            </div>
        </section>
    );
}
