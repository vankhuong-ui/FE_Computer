/**
 * home-repair.js - Flagship Showroom Info & Same-Day Repair Booking Center (#repair-center)
 */

import { api } from './api.js';
import { auth } from './auth.js?v=20';
import { CONFIG, STORE_INFO } from './config.js';
import { toast, markFieldError, clearFormErrors } from './toast.js';
import { escapeHtml, getVietnamTodayIso, isValidVietnamPhone } from './utils.js';
import { attachInlineGpsAutoFill } from './address-map-picker.js?v=2';

export function getStoreOpenStatus(openingHours) {
    const raw = String(openingHours || '08:00 - 21:00');
    const m = raw.match(/(\d{1,2})[:h](\d{2})\s*-\s*(\d{1,2})[:h](\d{2})/);
    if (!m) return { open: true, label: 'Đang hoạt động' };

    const openMins = Number(m[1]) * 60 + Number(m[2]);
    const closeMins = Number(m[3]) * 60 + Number(m[4]);
    const now = new Date();
    const curMins = now.getHours() * 60 + now.getMinutes();
    const isOpen = curMins >= openMins && curMins <= closeMins;
    const openStr = `${m[1].padStart(2, '0')}:${m[2]}`;
    return {
        open: isOpen,
        label: isOpen ? 'Đang mở cửa' : `Ngoài giờ · Mở ${openStr}`
    };
}

export function renderFlagshipShowroom() {
    const showroomEl = document.getElementById('showroomInfo');
    if (!showroomEl) return;

    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STORE_INFO.address)}`;
    const status = getStoreOpenStatus(STORE_INFO.hours);

    showroomEl.innerHTML = `
        <div class="repair-showroom-card">
            <div class="repair-showroom-head">
                <div>
                    <span class="repair-eyebrow">Trung tâm dịch vụ chính hãng</span>
                    <div class="repair-showroom-title">${escapeHtml(STORE_INFO.name)}</div>
                </div>
                <span class="badge ${status.open ? 'badge-success' : 'badge-warning'}">${escapeHtml(status.label)}</span>
            </div>

            <div class="repair-store-details">
                <div>
                    <strong>Địa chỉ tiếp nhận</strong>
                    <span>${escapeHtml(STORE_INFO.address)}</span>
                </div>
                <div class="tabular-nums">
                    <strong>Giờ mở cửa</strong>
                    <span>${escapeHtml(STORE_INFO.hours)}</span>
                </div>
                <div class="tabular-nums">
                    <strong>Hotline kỹ thuật miễn phí</strong>
                    <span>${escapeHtml(STORE_INFO.hotline)} · ${escapeHtml(STORE_INFO.phone)}</span>
                </div>
                <div>
                    <strong>Phạm vi dịch vụ</strong>
                    <span>${escapeHtml(STORE_INFO.services)}</span>
                </div>
            </div>

            <div class="repair-promo">
                Ưu đãi đặt lịch trực tuyến: Giảm 20.000₫ khi đặt lịch trước · Xử lý chuyên nghiệp trong ngày.
            </div>

            <div class="repair-store-actions">
                <a href="${mapUrl}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Chỉ đường Google Maps</a>
                <a href="tel:18006889" class="btn btn-outline btn-sm">Gọi tư vấn ${escapeHtml(STORE_INFO.hotline)}</a>
            </div>
        </div>
    `;
}

export function initHomeRepairCenter() {
    renderFlagshipShowroom();

    const repairStoreInfoBox = document.getElementById('repairStoreInfoBox');
    const repairHomeAddrGroup = document.getElementById('repairHomeAddrGroup');
    const repairHomeAddress = document.getElementById('repairHomeAddress');
    const btnRepairGps = document.getElementById('btnRepairHomeGps');
    const repairForm = document.getElementById('repairBookingForm');
    const bookingReceipt = document.getElementById('bookingReceipt');

    if (btnRepairGps && repairHomeAddress) {
        attachInlineGpsAutoFill(btnRepairGps, repairHomeAddress);
    }

    document.querySelectorAll('input[name="repairMethod"]').forEach(radio => {
        radio.addEventListener('change', () => {
            const isHome = radio.value === 'AT_HOME';
            if (repairStoreInfoBox) repairStoreInfoBox.style.display = isHome ? 'none' : 'block';
            if (repairHomeAddrGroup) repairHomeAddrGroup.style.display = isHome ? 'flex' : 'none';
            if (repairHomeAddress) repairHomeAddress.required = isHome;

            document.querySelectorAll('[data-method-opt]').forEach(lbl => {
                lbl.classList.toggle('active', lbl.dataset.methodOpt === radio.value);
            });
        });
    });

    const serviceSelect = document.getElementById('repairService');
    document.querySelectorAll('[data-pick-service]').forEach(card => {
        card.addEventListener('click', () => {
            const val = card.dataset.pickService;
            if (serviceSelect) serviceSelect.value = val;

            document.querySelectorAll('[data-pick-service]').forEach(c => c.classList.remove('active'));
            card.classList.add('active');

            toast.info(`Đã chọn dịch vụ: ${val}`);
            document.getElementById('repairName')?.focus();
        });
    });

    const dateInput = document.getElementById('repairDate');
    const todayStr = getVietnamTodayIso();
    if (dateInput) {
        dateInput.min = todayStr;
        dateInput.value = todayStr;
    }

    const user = auth.getUser();
    if (user?.accountname && document.getElementById('repairName')) {
        document.getElementById('repairName').value = user.accountname;
    }

    repairForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearFormErrors(repairForm);
        const method = document.querySelector('input[name="repairMethod"]:checked')?.value || 'AT_STORE';
        const nameEl = document.getElementById('repairName');
        const phoneEl = document.getElementById('repairPhone');
        const deviceEl = document.getElementById('repairDevice');
        const dateEl = document.getElementById('repairDate');
        const name = nameEl.value.trim();
        const phone = phoneEl.value.trim();
        const homeAddr = repairHomeAddress?.value.trim() || '';
        const device = deviceEl.value.trim();
        const service = document.getElementById('repairService').value;
        const date = dateEl.value;
        const time = document.getElementById('repairTime').value;
        const issue = document.getElementById('repairIssue').value.trim();

        let firstErr = null;
        if (!name) firstErr = markFieldError(nameEl, 'Vui lòng nhập họ tên người đặt lịch.', { focus: !firstErr }) || firstErr;
        if (!phone) {
            firstErr = markFieldError(phoneEl, 'Vui lòng nhập số điện thoại liên hệ.', { focus: !firstErr }) || firstErr;
        } else if (!isValidVietnamPhone(phone)) {
            firstErr = markFieldError(phoneEl, 'Số điện thoại gồm 10 chữ số và bắt đầu bằng số 0.', { focus: !firstErr }) || firstErr;
        }
        if (method === 'AT_HOME' && !homeAddr) {
            firstErr = markFieldError(repairHomeAddress, 'Vui lòng nhập địa chỉ để kỹ thuật viên tới tận nơi.', { focus: !firstErr }) || firstErr;
        }
        if (!device) firstErr = markFieldError(deviceEl, 'Vui lòng nhập dòng máy cần sửa hoặc vệ sinh.', { focus: !firstErr }) || firstErr;
        if (!date) firstErr = markFieldError(dateEl, 'Vui lòng chọn ngày hẹn.', { focus: !firstErr }) || firstErr;

        if (firstErr) {
            toast.warning(firstErr, 4200, { title: 'Thiếu hoặc sai thông tin đặt lịch' });
            return;
        }

        const btnSubmit = document.getElementById('btnSubmitRepair');
        if (btnSubmit) {
            btnSubmit.disabled = true;
            btnSubmit.textContent = 'Đang gửi...';
        }

        const curUser = auth.getUser();
        const payload = {
            customerName: name,
            customerPhone: phone,
            customerEmail: curUser?.gmail || null,
            serviceMethod: method,
            homeAddress: method === 'AT_HOME' ? homeAddr : null,
            deviceModel: device,
            serviceType: service,
            appointmentDate: date,
            appointmentTime: time,
            issueDescription: issue
        };

        try {
            const saved = await api.post(CONFIG.ENDPOINTS.REPAIRS.CREATE, payload);
            const code = `SC-${saved.id}`;
            const locationText = method === 'AT_HOME'
                ? `Sửa tận nơi (${saved.homeAddress || homeAddr})`
                : `${STORE_INFO.name} (${STORE_INFO.address})`;

            if (bookingReceipt) {
                bookingReceipt.style.display = 'block';
                bookingReceipt.innerHTML = `
                    <div style="font-weight: 700; color: var(--brand-blue); margin-bottom: 6px; font-size: var(--text-sm);">
                        ✓ ĐẶT LỊCH THÀNH CÔNG — MÃ PHIẾU: <span class="tabular-nums">#${escapeHtml(code)}</span>
                    </div>
                    <div style="color: var(--text-primary); line-height: 1.65; font-size: var(--text-xs);">
                        <div>• Khách hàng: <b>${escapeHtml(saved.customerName)}</b> (<span class="tabular-nums">${escapeHtml(saved.customerPhone)}</span>)</div>
                        <div>• Địa điểm: <b>${escapeHtml(locationText)}</b></div>
                        <div>• Thiết bị &amp; Dịch vụ: <b>${escapeHtml(saved.deviceModel)}</b> — ${escapeHtml(saved.serviceType)}</div>
                        <div>• Thời gian hẹn: <b class="tabular-nums">${escapeHtml(saved.appointmentTime)} ngày ${escapeHtml(saved.appointmentDate)}</b> (Áp dụng ưu đãi giảm 20.000₫)</div>
                    </div>
                `;
            }

            toast.success(`Đã xác nhận lịch hẹn sửa chữa #${code}!`);
            repairForm.reset();
            if (dateInput) dateInput.value = todayStr;
            if (curUser?.accountname) document.getElementById('repairName').value = curUser.accountname;
        } catch (err) {
            toast.error(err.message || 'Không thể đặt lịch sửa chữa.');
        } finally {
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = 'Xác nhận đặt lịch';
            }
        }
    });
}
