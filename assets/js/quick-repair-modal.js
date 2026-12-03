/**
 * quick-repair-modal.js - Header & Mobile Quick Repair Booking Modal (Single-Store Flagship)
 */

import { api } from './api.js';
import { auth } from './auth.js?v=20';
import { CONFIG } from './config.js';
import { toast } from './toast.js';
import { getVietnamTodayIso } from './utils.js';
import { attachInlineGpsAutoFill } from './address-map-picker.js?v=2';

export function mountQuickRepairModal() {
    if (document.getElementById('hkQuickRepairModal')) return;

    const modalEl = document.createElement('div');
    modalEl.id = 'hkQuickRepairModal';
    modalEl.className = 'hk-modal-backdrop';
    modalEl.setAttribute('aria-hidden', 'true');
    modalEl.innerHTML = `
        <div class="hk-modal-box repair-booking-modal" role="dialog" aria-modal="true" aria-labelledby="quickRepairTitle">
            <div class="repair-modal-header">
                <div>
                    <span class="repair-eyebrow">HK COMPUTER · HỖ TRỢ KỸ THUẬT</span>
                    <div class="repair-modal-title-row">
                        <h3 id="quickRepairTitle" class="repair-modal-title">Đặt lịch sửa chữa</h3>
                        <span class="badge badge-warning">Ưu đãi 20.000₫</span>
                    </div>
                    <p class="repair-modal-description">Chọn hình thức tiếp nhận và thời gian phù hợp. Kỹ thuật viên sẽ xác nhận lịch với bạn.</p>
                </div>
                <button type="button" id="btnCloseQuickRepair" class="repair-modal-close" aria-label="Đóng cửa sổ đặt lịch">×</button>
            </div>

            <form id="quickRepairForm" class="repair-modal-form">
                <div class="qr-grid-2 repair-modal-grid">
                    <div class="form-group">
                        <label class="form-label" for="qrName">Họ và tên</label>
                        <input type="text" id="qrName" class="input" autocomplete="name" required />
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="qrPhone">Số điện thoại</label>
                        <input type="tel" id="qrPhone" class="input tabular-nums" autocomplete="tel" required maxlength="10" />
                    </div>
                </div>

                <fieldset class="form-group repair-modal-method-group">
                    <legend class="form-label">Hình thức tiếp nhận</legend>
                    <div class="repair-method-options">
                        <label class="repair-method-option active" data-qr-method="AT_STORE">
                            <input type="radio" name="qrMethod" value="AT_STORE" checked style="accent-color:var(--brand-blue);" />
                            <span><strong>Mang tới showroom</strong><small>Tiếp nhận tại Thái Hà</small></span>
                        </label>
                        <label class="repair-method-option" data-qr-method="AT_HOME">
                            <input type="radio" name="qrMethod" value="AT_HOME" style="accent-color:var(--brand-blue);" />
                            <span><strong>Kỹ thuật viên tới nhà</strong><small>Nhập địa chỉ bên dưới</small></span>
                        </label>
                    </div>
                </fieldset>

                <div id="qrStoreInfoBox" class="repair-modal-store-info">
                    <strong style="color:var(--text-primary);">${CONFIG.STORE.name}:</strong> ${CONFIG.STORE.address} (${CONFIG.OPEN_HOURS})
                </div>

                <div class="form-group repair-modal-home-address" id="qrHomeAddrGroup">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                        <label class="form-label" for="qrHomeAddress" style="margin:0;">Địa chỉ kỹ thuật viên đến hỗ trợ</label>
                        <button type="button" id="btnQrHomeGps" style="border: 1px solid rgba(0, 114, 188, 0.28); background: rgba(0, 114, 188, 0.08); color: #0072BC; border-radius: 999px; padding: 3px 10px; font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;">
                            ⌖ Lấy vị trí hiện tại
                        </button>
                    </div>
                    <input type="text" id="qrHomeAddress" class="input" autocomplete="street-address" placeholder="Số nhà, đường, phường/xã, quận/huyện" />
                </div>

                <div class="qr-grid-2 repair-modal-grid">
                    <div class="form-group">
                        <label class="form-label" for="qrDevice">Dòng máy / Thiết bị</label>
                        <input type="text" id="qrDevice" class="input" placeholder="Ví dụ: Laptop Dell Inspiron 15" required />
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="qrService">Dịch vụ dự kiến</label>
                        <select id="qrService" class="select" required>
                            <option value="Kiểm tra lỗi tổng quát (Miễn phí)">Kiểm tra lỗi tổng quát — Miễn phí</option>
                            <option value="Vệ sinh & Tra keo tản nhiệt (150.000đ)">Vệ sinh &amp; Tra keo — 150.000₫</option>
                            <option value="Nâng cấp RAM / Ổ cứng SSD">Nâng cấp RAM / SSD — Miễn phí lắp</option>
                            <option value="Cài đặt Windows & Phần mềm (100.000đ)">Cài Windows &amp; Phần mềm — 100.000₫</option>
                            <option value="Thay Pin / Màn hình / Bàn phím">Thay Pin / Màn hình / Bàn phím</option>
                            <option value="Sửa phần cứng / Nguồn / Mainboard">Sửa phần cứng / Nguồn</option>
                        </select>
                    </div>
                </div>

                <div class="qr-grid-2 repair-modal-grid">
                    <div class="form-group">
                        <label class="form-label" for="qrDate">Ngày hẹn</label>
                        <input type="date" id="qrDate" class="input tabular-nums" required />
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="qrTime">Khung giờ</label>
                        <select id="qrTime" class="select" required>
                            <option value="08:30 - 10:00">08:30 - 10:00</option>
                            <option value="10:00 - 11:30">10:00 - 11:30</option>
                            <option value="13:30 - 15:30">13:30 - 15:30</option>
                            <option value="15:30 - 17:30">15:30 - 17:30</option>
                            <option value="17:30 - 20:00">17:30 - 20:00</option>
                        </select>
                    </div>
                </div>

                <div class="form-group repair-modal-issue">
                    <label class="form-label" for="qrIssue">Mô tả tình trạng máy (Tùy chọn)</label>
                    <textarea id="qrIssue" class="textarea" rows="3" placeholder="Mô tả ngắn tình trạng hoặc lỗi bạn gặp"></textarea>
                </div>

                <div class="repair-modal-actions">
                    <button type="button" id="btnCancelQuickRepair" class="btn btn-secondary btn-sm">Đóng</button>
                    <button type="submit" id="btnSubmitQuickRepair" class="btn btn-primary btn-sm">Xác nhận đặt lịch</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modalEl);

    const todayStr = getVietnamTodayIso();
    const dateEl = document.getElementById('qrDate');
    dateEl.min = todayStr;
    dateEl.value = todayStr;

    const user = auth.getUser();
    if (user?.accountname) document.getElementById('qrName').value = user.accountname;

    const storeInfoBox = document.getElementById('qrStoreInfoBox');
    const homeGroup = document.getElementById('qrHomeAddrGroup');
    const homeInput = document.getElementById('qrHomeAddress');
    const btnQrGps = document.getElementById('btnQrHomeGps');
    if (btnQrGps && homeInput) {
        attachInlineGpsAutoFill(btnQrGps, homeInput);
    }

    modalEl.querySelectorAll('input[name="qrMethod"]').forEach(radio => {
        radio.addEventListener('change', () => {
            const isHome = radio.value === 'AT_HOME';
            if (storeInfoBox) storeInfoBox.style.display = isHome ? 'none' : 'block';
            homeGroup.style.display = isHome ? 'flex' : 'none';
            homeInput.required = isHome;

            modalEl.querySelectorAll('[data-qr-method]').forEach(lbl => {
                lbl.classList.toggle('active', lbl.dataset.qrMethod === radio.value);
            });
        });
    });

    const close = () => {
        modalEl.classList.remove('active');
        modalEl.setAttribute('aria-hidden', 'true');
    };
    document.getElementById('btnCloseQuickRepair').addEventListener('click', close);
    document.getElementById('btnCancelQuickRepair').addEventListener('click', close);
    modalEl.addEventListener('click', (e) => { if (e.target === modalEl) close(); });

    document.getElementById('quickRepairForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const method = modalEl.querySelector('input[name="qrMethod"]:checked')?.value || 'AT_STORE';
        const btn = document.getElementById('btnSubmitQuickRepair');
        btn.disabled = true;
        btn.textContent = 'Đang gửi...';

        try {
            const u = auth.getUser();
            const saved = await api.post(CONFIG.ENDPOINTS.REPAIRS.CREATE, {
                customerName: document.getElementById('qrName').value.trim(),
                customerPhone: document.getElementById('qrPhone').value.trim(),
                customerEmail: u?.gmail || null,
                serviceMethod: method,
                homeAddress: method === 'AT_HOME' ? homeInput.value.trim() : null,
                deviceModel: document.getElementById('qrDevice').value.trim(),
                serviceType: document.getElementById('qrService').value,
                appointmentDate: document.getElementById('qrDate').value,
                appointmentTime: document.getElementById('qrTime').value,
                issueDescription: document.getElementById('qrIssue').value.trim()
            });
            toast.success(`Đã tiếp nhận lịch hẹn #SC-${saved.id}.`);
            document.getElementById('quickRepairForm').reset();
            dateEl.value = todayStr;
            if (storeInfoBox) storeInfoBox.style.display = 'block';
            homeGroup.style.display = 'none';
            homeInput.required = false;
            modalEl.querySelectorAll('[data-qr-method]').forEach(label => {
                label.classList.toggle('active', label.dataset.qrMethod === 'AT_STORE');
            });
            close();
        } catch (err) {
            toast.error(err.message || 'Không thể đặt lịch sửa chữa.');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Xác nhận đặt lịch';
        }
    });
}

export function openQuickRepairModal() {
    const modal = document.getElementById('hkQuickRepairModal');
    if (!modal) return;
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    const box = modal.querySelector('.repair-booking-modal');
    if (box) box.scrollTop = 0;
    document.getElementById('qrName')?.focus({ preventScroll: true });
}
