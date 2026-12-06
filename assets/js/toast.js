/**
 * toast.js - Modern Structured Toast, Confirm Dialog & Inline Form Field Alerts
 */

const TOAST_META = {
    success: {
        title: 'Thành công',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
    },
    error: {
        title: 'Không thành công',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>'
    },
    warning: {
        title: 'Cần kiểm tra lại',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
    },
    info: {
        title: 'Thông báo',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'
    }
};

function escapeToastHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function resolveFieldLabel(field) {
    if (!field) return 'Thông tin bắt buộc';
    if (field.dataset?.label) return field.dataset.label.trim();
    if (field.id && typeof document !== 'undefined') {
        const lbl = document.querySelector(`label[for="${CSS.escape ? CSS.escape(field.id) : field.id}"]`);
        if (lbl?.textContent) {
            return lbl.textContent.replace(/\s*\*\s*$/, '').replace(/\s*\(.*?\)\s*$/, '').trim();
        }
    }
    const groupLabel = field.closest?.('.form-group')?.querySelector?.('.form-label');
    if (groupLabel?.textContent) {
        return groupLabel.textContent.replace(/\s*\*\s*$/, '').replace(/\s*\(.*?\)\s*$/, '').trim();
    }
    if (field.placeholder) return field.placeholder.replace(/\.+$/, '').trim();
    return 'Trường thông tin này';
}

export function buildVietnameseValidityMessage(field) {
    const label = resolveFieldLabel(field);
    const v = field?.validity;
    if (!v) return `Vui lòng kiểm tra lại "${label}".`;
    if (v.valueMissing) {
        const tag = (field.tagName || '').toUpperCase();
        return tag === 'SELECT'
            ? `Vui lòng chọn ${label.toLowerCase()}.`
            : `Vui lòng nhập ${label.toLowerCase()}.`;
    }
    if (v.typeMismatch) {
        if (field.type === 'email') return 'Địa chỉ email chưa đúng định dạng (ví dụ: ten@gmail.com).';
        if (field.type === 'url') return 'Đường dẫn URL chưa hợp lệ (bắt đầu bằng http:// hoặc https://).';
    }
    if (v.tooShort && field.minLength > 0) {
        return `${label} cần tối thiểu ${field.minLength} ký tự.`;
    }
    if (v.rangeUnderflow && field.min !== '') {
        return `${label} phải lớn hơn hoặc bằng ${field.min}.`;
    }
    if (v.rangeOverflow && field.max !== '') {
        return `${label} không được vượt quá ${field.max}.`;
    }
    if (v.patternMismatch) {
        return field.title || `${label} chưa đúng định dạng yêu cầu.`;
    }
    return field.validationMessage || `Vui lòng kiểm tra lại ${label.toLowerCase()}.`;
}

export function clearFieldError(field) {
    if (!field) return;
    field.classList?.remove('is-invalid');
    field.removeAttribute?.('aria-invalid');
    const container = field.closest?.('.form-group') || field.parentElement;
    const errEl = container?.querySelector?.('.field-error-text');
    if (errEl) errEl.remove();
}

export function clearFormErrors(rootEl) {
    if (!rootEl?.querySelectorAll) return;
    rootEl.querySelectorAll('.is-invalid').forEach(el => {
        el.classList.remove('is-invalid');
        el.removeAttribute('aria-invalid');
    });
    rootEl.querySelectorAll('.field-error-text').forEach(el => el.remove());
}

export function markFieldError(field, message, { focus = false } = {}) {
    if (!field) return message || '';
    const msg = message || buildVietnameseValidityMessage(field);
    field.classList?.add('is-invalid');
    field.setAttribute?.('aria-invalid', 'true');

    const container = field.closest?.('.form-group') || field.parentElement;
    if (container && typeof document !== 'undefined') {
        let errEl = container.querySelector('.field-error-text');
        if (!errEl) {
            errEl = document.createElement('div');
            errEl.className = 'field-error-text';
            container.appendChild(errEl);
        }
        errEl.textContent = msg;
    }

    if (!field.__hkBoundInvalidClear && field.addEventListener) {
        field.__hkBoundInvalidClear = true;
        const onFix = () => clearFieldError(field);
        field.addEventListener('input', onFix);
        field.addEventListener('change', onFix);
    }

    if (focus && typeof field.focus === 'function') {
        field.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        field.focus({ preventScroll: true });
    }
    return msg;
}

class ToastService {
    constructor() {
        this.container = null;
        this.lastKey = '';
        this.lastTime = 0;
        this.invalidNotifyTimer = null;
        this.pendingInvalidMessages = [];
        this.init();
        this.bindGlobalFormValidation();
    }

    init() {
        if (typeof document === 'undefined' || !document.body) return;
        let existing = document.getElementById('toast-container');
        if (!existing) {
            existing = document.createElement('div');
            existing.id = 'toast-container';
            existing.className = 'toast-container';
            existing.setAttribute('aria-live', 'polite');
            document.body.appendChild(existing);
        }
        this.container = existing;
    }

    bindGlobalFormValidation() {
        if (typeof document === 'undefined' || document.__hkFormValidationBound) return;
        document.__hkFormValidationBound = true;

        document.addEventListener('invalid', (e) => {
            const field = e.target;
            if (!field || !(field instanceof HTMLElement)) return;
            e.preventDefault();
            const isFirst = this.pendingInvalidMessages.length === 0;
            const msg = markFieldError(field, '', { focus: isFirst });
            if (msg && !this.pendingInvalidMessages.includes(msg)) {
                this.pendingInvalidMessages.push(msg);
            }
            clearTimeout(this.invalidNotifyTimer);
            this.invalidNotifyTimer = setTimeout(() => {
                const count = this.pendingInvalidMessages.length;
                const firstMsg = this.pendingInvalidMessages[0] || 'Vui lòng điền đầy đủ thông tin bắt buộc.';
                this.pendingInvalidMessages = [];
                this.warning(
                    count > 1 ? `${firstMsg} (và ${count - 1} mục khác cần bổ sung)` : firstMsg,
                    4200,
                    { title: 'Thiếu hoặc sai thông tin' }
                );
            }, 40);
        }, true);
    }

    show(message, type = 'info', duration = 3800, options = {}) {
        if (typeof document === 'undefined') return;
        this.init();
        if (!this.container) return;

        const cleanType = TOAST_META[type] ? type : 'info';
        const text = String(message ?? '').trim();
        if (!text) return;

        const now = Date.now();
        const dedupeKey = `${cleanType}:${text}`;
        if (dedupeKey === this.lastKey && now - this.lastTime < 650) {
            return;
        }
        this.lastKey = dedupeKey;
        this.lastTime = now;

        while (this.container.children.length >= 4) {
            this.container.firstElementChild?.remove();
        }

        const meta = TOAST_META[cleanType];
        const title = options.title || meta.title;
        const ms = typeof duration === 'number' ? duration : (cleanType === 'error' ? 4600 : 3600);

        const item = document.createElement('div');
        item.className = `toast-item toast-${cleanType}`;
        item.setAttribute('role', cleanType === 'error' || cleanType === 'warning' ? 'alert' : 'status');
        item.innerHTML = `
            <span class="toast-icon" aria-hidden="true">${meta.icon}</span>
            <div class="toast-body">
                <div class="toast-title">${escapeToastHtml(title)}</div>
                <div class="toast-message">${escapeToastHtml(text)}</div>
            </div>
            <button type="button" class="toast-close" aria-label="Đóng thông báo">×</button>
            ${ms > 0 ? `<span class="toast-progress" style="animation-duration:${ms}ms"></span>` : ''}
        `;

        let closed = false;
        let timerId = null;
        let remaining = ms;
        let startedAt = Date.now();
        const progressEl = item.querySelector('.toast-progress');

        const dismiss = () => {
            if (closed) return;
            closed = true;
            clearTimeout(timerId);
            item.classList.add('toast-exit');
            setTimeout(() => item.remove(), 190);
        };

        item.querySelector('.toast-close')?.addEventListener('click', dismiss);

        if (ms > 0) {
            timerId = setTimeout(dismiss, remaining);
            item.addEventListener('mouseenter', () => {
                clearTimeout(timerId);
                remaining -= (Date.now() - startedAt);
                if (progressEl) progressEl.style.animationPlayState = 'paused';
            });
            item.addEventListener('mouseleave', () => {
                startedAt = Date.now();
                if (progressEl) progressEl.style.animationPlayState = 'running';
                timerId = setTimeout(dismiss, Math.max(800, remaining));
            });
        }

        this.container.appendChild(item);
    }

    success(message, duration, options) {
        this.show(message, 'success', duration, options);
    }

    error(message, duration = 4600, options) {
        this.show(message, 'error', duration, options);
    }

    warning(message, duration = 4200, options) {
        this.show(message, 'warning', duration, options);
    }

    info(message, duration, options) {
        this.show(message, 'info', duration, options);
    }

    confirm({
        title = 'Xác nhận thao tác',
        message = 'Bạn có chắc chắn muốn thực hiện thao tác này?',
        confirmText = 'Xác nhận',
        cancelText = 'Hủy',
        danger = true
    } = {}) {
        if (typeof document === 'undefined') {
            return Promise.resolve(true);
        }
        return new Promise((resolve) => {
            const backdrop = document.createElement('div');
            backdrop.className = 'hk-modal-backdrop active hk-confirm-backdrop';
            backdrop.style.zIndex = '10050';
            backdrop.innerHTML = `
                <div class="hk-modal-box hk-confirm-box" role="dialog" aria-modal="true" style="max-width: 400px; padding: 20px;">
                    <div style="display:flex; align-items:flex-start; gap:12px; margin-bottom:14px;">
                        <span class="hk-confirm-icon ${danger ? 'is-danger' : 'is-info'}" aria-hidden="true">
                            ${danger ? TOAST_META.warning.icon : TOAST_META.info.icon}
                        </span>
                        <div style="min-width:0; flex:1;">
                            <h3 style="font-size:15.5px; font-weight:700; margin:0 0 4px; color:var(--text-primary);">${escapeToastHtml(title)}</h3>
                            <p style="font-size:13px; color:var(--text-secondary); margin:0; line-height:1.5;">${escapeToastHtml(message)}</p>
                        </div>
                    </div>
                    <div style="display:flex; justify-content:flex-end; gap:8px; padding-top:10px; border-top:1px solid var(--border);">
                        <button type="button" class="btn btn-secondary btn-sm" data-confirm-cancel>${escapeToastHtml(cancelText)}</button>
                        <button type="button" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'} btn-sm" data-confirm-ok>${escapeToastHtml(confirmText)}</button>
                    </div>
                </div>
            `;

            const finish = (val) => {
                document.removeEventListener('keydown', onKey);
                backdrop.remove();
                resolve(val);
            };
            const onKey = (e) => {
                if (e.key === 'Escape') finish(false);
            };
            document.addEventListener('keydown', onKey);

            backdrop.addEventListener('click', (e) => {
                if (e.target === backdrop) finish(false);
            });
            backdrop.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => finish(false));
            const okBtn = backdrop.querySelector('[data-confirm-ok]');
            okBtn?.addEventListener('click', () => finish(true));

            document.body.appendChild(backdrop);
            okBtn?.focus();
        });
    }
}

export const toast = new ToastService();
