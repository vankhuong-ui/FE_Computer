/**
 * address-map-picker.js - Smart Vietnam Delivery Address & GPS/Map Picker
 * Features:
 * 1. One-tap "Dùng vị trí hiện tại" right on the form surface (no need to open map first)
 * 2. Real 63-Province -> District -> Ward cascading selects (from local static dataset)
 * 3. Dedicated "Số nhà, ngõ/ngách, tên đường" input with non-destructive street suggestions
 * 4. Collapsible Leaflet OpenStreetMap pin refinement + Vietnam-scoped autocomplete search
 * 5. Automatic full-address composition & reverse parsing when editing saved addresses
 */

import {
    loadVietnamDivisions,
    findProvince,
    findDistrict,
    findWard,
    composeFullVietnamAddress,
    parseExistingVietnamAddress,
    matchGeocodeToDivisions
} from './vn-admin-divisions.js';
import { escapeHtml } from './utils.js';

const LEAFLET_VERSION = '1.9.4';
const DEFAULT_CENTER = [21.0116, 105.8213]; // Khu vực Thái Hà, Đống Đa, Hà Nội
const DEFAULT_ZOOM = 13;
const VN_BBOX = '102.1,8.1,109.5,23.4';

let leafletPromise;

function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletPromise) return leafletPromise;

    const loading = new Promise((resolve, reject) => {
        const stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
        stylesheet.crossOrigin = 'anonymous';

        const script = document.createElement('script');
        script.src = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
        script.crossOrigin = 'anonymous';
        script.async = true;

        let stylesheetLoaded = false;
        let scriptLoaded = false;
        const finishLoading = () => {
            if (stylesheetLoaded && scriptLoaded) resolve(window.L);
        };

        stylesheet.addEventListener('load', () => {
            stylesheetLoaded = true;
            finishLoading();
        }, { once: true });
        stylesheet.addEventListener('error', () => reject(new Error('Không tải được kiểu hiển thị bản đồ.')), { once: true });
        script.addEventListener('load', () => {
            scriptLoaded = true;
            finishLoading();
        }, { once: true });
        script.addEventListener('error', () => reject(new Error('Không tải được thư viện bản đồ.')), { once: true });

        document.head.append(stylesheet, script);
    });

    leafletPromise = loading.catch(error => {
        leafletPromise = undefined;
        throw error;
    });
    return leafletPromise;
}

async function fetchJsonSafe(url, timeoutMs = 6500) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            headers: { Accept: 'application/geo+json, application/json' },
            signal: ctrl?.signal
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Reverse geocodes (lat, lng) combining Photon (street + house number) and BigDataCloud (Vietnamese admin levels).
 */
export async function reverseGeocodeVietnam(lat, lng) {
    const photonUrl = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&limit=4`;
    const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=vi`;

    const [photonRes, bdcRes] = await Promise.all([
        fetchJsonSafe(photonUrl).catch(() => null),
        fetchJsonSafe(bdcUrl).catch(() => null)
    ]);

    const features = Array.isArray(photonRes?.features) ? photonRes.features : [];
    const primaryProps = features.find(f => f?.properties?.street || f?.properties?.housenumber)?.properties
        || features[0]?.properties
        || {};

    const adminNames = [];
    if (Array.isArray(bdcRes?.localityInfo?.administrative)) {
        const sortedAdmin = [...bdcRes.localityInfo.administrative].sort((a, b) => (b.adminLevel || 0) - (a.adminLevel || 0));
        for (const item of sortedAdmin) {
            if (item?.name && item.adminLevel >= 4) adminNames.push(item.name);
        }
    }
    for (const f of features) {
        const p = f?.properties;
        if (!p) continue;
        if (p.district) adminNames.push(p.district);
        if (p.locality) adminNames.push(p.locality);
        if (p.city) adminNames.push(p.city);
        if (p.state) adminNames.push(p.state);
    }

    return {
        housenumber: primaryProps.housenumber || '',
        street: primaryProps.street || '',
        name: primaryProps.name || '',
        type: primaryProps.type || '',
        locality: primaryProps.locality || bdcRes?.locality || '',
        district: primaryProps.district || bdcRes?.locality || '',
        city: primaryProps.city || bdcRes?.city || '',
        county: primaryProps.county || '',
        state: primaryProps.state || bdcRes?.principalSubdivision || '',
        adminNames
    };
}

function formatSuggestionSubtitle(props = {}) {
    return [props.street, props.district, props.city, props.state]
        .filter(Boolean)
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .join(', ');
}

let uidCounter = 0;

export function mountAddressMapPicker({ root, addressInput, latitudeInput, longitudeInput }) {
    if (!root || !addressInput || !latitudeInput || !longitudeInput) {
        throw new Error('Thiếu vùng bản đồ hoặc trường địa chỉ/tọa độ.');
    }

    const uid = `amp_${++uidCounter}`;

    root.innerHTML = `
        <div class="amp-quick-bar">
            <button type="button" class="amp-btn-gps" data-amp-gps>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M12 2v3m0 14v3M2 12h3m14 0h3"></path><circle cx="12" cy="12" r="7"></circle></svg>
                <span data-amp-gps-label>Dùng vị trí hiện tại</span>
            </button>
            <button type="button" class="amp-btn-map-toggle" data-amp-toggle aria-expanded="false">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                <span data-amp-toggle-label>Ghim trên bản đồ</span>
            </button>
        </div>

        <div class="amp-admin-grid">
            <div class="amp-field">
                <label class="amp-label" for="${uid}_province">Tỉnh / Thành phố</label>
                <select id="${uid}_province" class="select" data-amp-province required>
                    <option value="">Chọn Tỉnh / Thành phố</option>
                </select>
            </div>
            <div class="amp-field">
                <label class="amp-label" for="${uid}_district">Quận / Huyện</label>
                <select id="${uid}_district" class="select" data-amp-district disabled required>
                    <option value="">Chọn Quận / Huyện</option>
                </select>
            </div>
            <div class="amp-field amp-admin-ward-cell">
                <label class="amp-label" for="${uid}_ward">Phường / Xã / Thị trấn</label>
                <select id="${uid}_ward" class="select" data-amp-ward disabled required>
                    <option value="">Chọn Phường / Xã</option>
                </select>
            </div>
        </div>

        <div class="amp-field">
            <label class="amp-label" for="${uid}_street">Số nhà, ngõ/ngách, tên đường, tòa nhà</label>
            <input type="text" id="${uid}_street" class="input" data-amp-street placeholder="Nhập số nhà, ngõ, tên đường..." autocomplete="street-address" required />
            <span class="amp-hint">Ví dụ: Số 18 ngõ 45 Thái Hà, Tòa nhà B (tự động ghép cùng Phường/Quận/Tỉnh bên trên)</span>
            <div class="amp-street-suggestion" data-amp-street-sug hidden>
                <span data-amp-street-sug-text></span>
                <button type="button" class="amp-street-apply-btn" data-amp-street-apply>Áp dụng</button>
            </div>
        </div>

        <div class="amp-map-panel" data-amp-panel hidden>
            <div class="amp-search-wrap">
                <div class="amp-search-row">
                    <input type="search" class="input amp-search-input" data-amp-search placeholder="Tìm tên đường, chung cư, tòa nhà trên bản đồ..." aria-label="Tìm địa điểm trên bản đồ" autocomplete="off" />
                    <button type="button" class="btn btn-primary btn-sm" data-amp-search-btn>Tìm</button>
                </div>
                <ul class="amp-suggestions-list" data-amp-sug-list hidden></ul>
            </div>
            <div class="address-map-canvas" role="application" aria-label="Bản đồ chọn vị trí giao hàng"></div>
            <div class="amp-map-foot">
                <p class="address-map-status" role="status" aria-live="polite">
                    Chạm hoặc kéo ghim trên bản đồ để đánh dấu chính xác vị trí giao hàng (không làm mất số nhà đã nhập).
                </p>
                <button type="button" class="amp-clear-pin-btn" data-amp-clear-pin hidden>Xóa ghim tọa độ</button>
            </div>
            <p class="address-map-attribution">Bản đồ © OpenStreetMap · Định vị hỗ trợ giao hàng chính xác.</p>
        </div>

        <div class="amp-preview-box">
            <div class="amp-preview-head">
                <span>Địa chỉ giao hàng hoàn chỉnh:</span>
                <span class="badge" data-amp-pin-badge>Chưa ghim bản đồ</span>
            </div>
            <div class="amp-preview-text is-placeholder" data-amp-preview>
                Vui lòng chọn Tỉnh/Thành, Quận/Huyện, Phường/Xã và nhập số nhà, tên đường.
            </div>
        </div>
    `;

    const gpsBtn = root.querySelector('[data-amp-gps]');
    const gpsLabel = root.querySelector('[data-amp-gps-label]');
    const toggleBtn = root.querySelector('[data-amp-toggle]');
    const toggleLabel = root.querySelector('[data-amp-toggle-label]');
    const provinceSelect = root.querySelector('[data-amp-province]');
    const districtSelect = root.querySelector('[data-amp-district]');
    const wardSelect = root.querySelector('[data-amp-ward]');
    const streetInput = root.querySelector('[data-amp-street]');
    const streetSugBox = root.querySelector('[data-amp-street-sug]');
    const streetSugText = root.querySelector('[data-amp-street-sug-text]');
    const streetApplyBtn = root.querySelector('[data-amp-street-apply]');
    const panel = root.querySelector('[data-amp-panel]');
    const searchInput = root.querySelector('[data-amp-search]');
    const searchBtn = root.querySelector('[data-amp-search-btn]');
    const sugList = root.querySelector('[data-amp-sug-list]');
    const mapCanvas = root.querySelector('.address-map-canvas');
    const statusEl = root.querySelector('.address-map-status');
    const clearPinBtn = root.querySelector('[data-amp-clear-pin]');
    const pinBadge = root.querySelector('[data-amp-pin-badge]');
    const previewEl = root.querySelector('[data-amp-preview]');

    let divisions = [];
    let map = null;
    let marker = null;
    let selectedPoint = null;
    let pendingSuggestedStreet = '';
    let geocodeSeq = 0;
    let reverseTimer = null;
    let searchDebounceTimer = null;
    let pendingInitialAddress = '';

    function setStatus(msg, isError = false) {
        statusEl.textContent = msg;
        statusEl.classList.toggle('is-error', isError);
    }

    function updatePinUI() {
        if (selectedPoint && Number.isFinite(selectedPoint.lat) && Number.isFinite(selectedPoint.lng)) {
            latitudeInput.value = selectedPoint.lat.toFixed(7);
            longitudeInput.value = selectedPoint.lng.toFixed(7);
            pinBadge.className = 'badge badge-success';
            pinBadge.textContent = '✓ Đã ghim tọa độ';
            clearPinBtn.hidden = false;
            toggleLabel.textContent = panel.hidden ? 'Xem / Sửa ghim bản đồ' : 'Thu gọn bản đồ';
        } else {
            latitudeInput.value = '';
            longitudeInput.value = '';
            pinBadge.className = 'badge';
            pinBadge.textContent = 'Chưa ghim bản đồ (Tùy chọn)';
            clearPinBtn.hidden = true;
            toggleLabel.textContent = panel.hidden ? 'Ghim trên bản đồ' : 'Thu gọn bản đồ';
        }
    }

    function syncFullAddress() {
        const full = composeFullVietnamAddress({
            streetDetail: streetInput.value,
            ward: wardSelect.value,
            district: districtSelect.value,
            province: provinceSelect.value
        });
        addressInput.value = full;
        if (full) {
            previewEl.textContent = full;
            previewEl.classList.remove('is-placeholder');
        } else {
            previewEl.textContent = 'Vui lòng chọn Tỉnh/Thành, Quận/Huyện, Phường/Xã và nhập số nhà, tên đường.';
            previewEl.classList.add('is-placeholder');
        }
        return full;
    }

    function populateProvinces(selectedName = '') {
        provinceSelect.innerHTML = `<option value="">Chọn Tỉnh / Thành phố</option>` + divisions.map(p =>
            `<option value="${escapeHtml(p.name)}" ${p.name === selectedName ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
        ).join('');
    }

    function populateDistricts(provinceName, selectedDistrictName = '') {
        const prov = divisions.find(p => p.name === provinceName) || findProvince(divisions, provinceName);
        if (!prov) {
            districtSelect.innerHTML = `<option value="">Chọn Quận / Huyện</option>`;
            districtSelect.disabled = true;
            populateWards(null, '');
            return null;
        }
        districtSelect.disabled = false;
        districtSelect.innerHTML = `<option value="">Chọn Quận / Huyện</option>` + prov.districts.map(d =>
            `<option value="${escapeHtml(d.name)}" ${d.name === selectedDistrictName ? 'selected' : ''}>${escapeHtml(d.name)}</option>`
        ).join('');
        return prov;
    }

    function populateWards(districtObj, selectedWardName = '') {
        if (!districtObj || !Array.isArray(districtObj.wards)) {
            wardSelect.innerHTML = `<option value="">Chọn Phường / Xã</option>`;
            wardSelect.disabled = true;
            return;
        }
        wardSelect.disabled = false;
        wardSelect.innerHTML = `<option value="">Chọn Phường / Xã</option>` + districtObj.wards.map(w =>
            `<option value="${escapeHtml(w.name)}" ${w.name === selectedWardName ? 'selected' : ''}>${escapeHtml(w.name)}</option>`
        ).join('');
    }

    function applyAdministrativeSelection({ province = '', district = '', ward = '' }) {
        if (!divisions.length) return;
        const provObj = province ? (divisions.find(p => p.name === province) || findProvince(divisions, province)) : null;
        if (!provObj) return;

        provinceSelect.value = provObj.name;
        populateDistricts(provObj.name, '');

        const distObj = district ? (provObj.districts.find(d => d.name === district) || findDistrict(provObj, district)) : null;
        if (distObj) {
            districtSelect.value = distObj.name;
            populateWards(distObj, '');
            const wardObj = ward ? (distObj.wards.find(w => w.name === ward) || findWard(distObj, ward)) : null;
            if (wardObj) {
                wardSelect.value = wardObj.name;
            }
        } else {
            populateWards(null, '');
        }
        syncFullAddress();
    }

    function offerOrFillStreet(suggestedStreet) {
        const cleanSug = String(suggestedStreet || '').trim();
        if (!cleanSug) {
            streetSugBox.hidden = true;
            return;
        }
        const currentVal = streetInput.value.trim();
        if (!currentVal) {
            streetInput.value = cleanSug;
            streetSugBox.hidden = true;
            syncFullAddress();
            return;
        }
        if (currentVal.toLowerCase().includes(cleanSug.toLowerCase())) {
            streetSugBox.hidden = true;
            return;
        }
        // User already typed house number/alley -> NEVER overwrite! Offer 1-click chip instead.
        pendingSuggestedStreet = cleanSug;
        streetSugText.textContent = `Gợi ý tên đường từ vị trí ghim: "${cleanSug}"`;
        streetSugBox.hidden = false;
    }

    streetApplyBtn.addEventListener('click', () => {
        if (!pendingSuggestedStreet) return;
        const cur = streetInput.value.trim();
        // Keep leading house/alley number if user only typed e.g. "Số 18 ngõ 45"
        if (cur && /^\s*(số|ngõ|ngách|hẻm|tòa|phòng|\d)/i.test(cur) && cur.length <= 24) {
            streetInput.value = `${cur}, ${pendingSuggestedStreet}`;
        } else {
            streetInput.value = pendingSuggestedStreet;
        }
        streetSugBox.hidden = true;
        syncFullAddress();
        streetInput.focus();
    });

    async function ensureDivisionsLoaded() {
        if (divisions.length) return divisions;
        try {
            divisions = await loadVietnamDivisions();
            populateProvinces(provinceSelect.value);
            if (pendingInitialAddress) {
                const toParse = pendingInitialAddress;
                pendingInitialAddress = '';
                applyParsedFullAddress(toParse);
            }
        } catch (err) {
            setStatus(err.message || 'Không tải được danh mục Tỉnh/Thành.', true);
        }
        return divisions;
    }

    function applyParsedFullAddress(rawFullAddress) {
        const clean = String(rawFullAddress || '').trim();
        if (!clean) {
            provinceSelect.value = '';
            populateDistricts('', '');
            streetInput.value = '';
            streetSugBox.hidden = true;
            syncFullAddress();
            return;
        }
        if (!divisions.length) {
            pendingInitialAddress = clean;
            streetInput.value = clean;
            addressInput.value = clean;
            previewEl.textContent = clean;
            previewEl.classList.remove('is-placeholder');
            return;
        }
        const parsed = parseExistingVietnamAddress(clean, divisions);
        if (parsed.province) {
            applyAdministrativeSelection(parsed);
            streetInput.value = parsed.streetDetail || '';
        } else {
            provinceSelect.value = '';
            populateDistricts('', '');
            streetInput.value = clean;
        }
        streetSugBox.hidden = true;
        syncFullAddress();
    }

    async function flyMapToSelectedArea() {
        if (!map || selectedPoint) return;
        const areaQuery = [wardSelect.value, districtSelect.value, provinceSelect.value, 'Việt Nam']
            .filter(Boolean)
            .join(', ');
        if (!areaQuery) return;
        try {
            const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(areaQuery)}&limit=1&bbox=${VN_BBOX}`;
            const data = await fetchJsonSafe(url, 4500);
            const coords = data?.features?.[0]?.geometry?.coordinates;
            if (Array.isArray(coords) && coords.length >= 2) {
                const zoom = wardSelect.value ? 15 : (districtSelect.value ? 13 : 11);
                map.setView([Number(coords[1]), Number(coords[0])], zoom);
            }
        } catch (_) {}
    }

    provinceSelect.addEventListener('change', () => {
        populateDistricts(provinceSelect.value, '');
        syncFullAddress();
        flyMapToSelectedArea();
    });

    districtSelect.addEventListener('change', () => {
        const prov = divisions.find(p => p.name === provinceSelect.value);
        const dist = prov?.districts.find(d => d.name === districtSelect.value) || null;
        populateWards(dist, '');
        syncFullAddress();
        flyMapToSelectedArea();
    });

    wardSelect.addEventListener('change', () => {
        syncFullAddress();
        flyMapToSelectedArea();
    });

    streetInput.addEventListener('input', () => {
        syncFullAddress();
    });

    async function initializeMap() {
        if (map) {
            requestAnimationFrame(() => map.invalidateSize());
            return map;
        }
        setStatus('Đang khởi tạo bản đồ...');
        try {
            const leaflet = await loadLeaflet();
            const center = selectedPoint || { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1] };
            map = leaflet.map(mapCanvas, { scrollWheelZoom: false })
                .setView([center.lat, center.lng], selectedPoint ? 16 : DEFAULT_ZOOM);

            leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; OpenStreetMap'
            }).addTo(map);

            map.on('click', (e) => setPinnedPoint(e.latlng, { moveMap: true, reverseGeocode: true }));

            if (selectedPoint) {
                marker = leaflet.marker(selectedPoint, { draggable: true }).addTo(map);
                marker.on('dragend', () => setPinnedPoint(marker.getLatLng(), { moveMap: false, reverseGeocode: true }));
                setStatus(`Đang ghim tại tọa độ ${selectedPoint.lat.toFixed(5)}, ${selectedPoint.lng.toFixed(5)}.`);
            } else {
                setStatus('Chạm vào vị trí nhà/ngõ trên bản đồ để đặt ghim giao hàng.');
                flyMapToSelectedArea();
            }

            requestAnimationFrame(() => map.invalidateSize());
            return map;
        } catch (err) {
            setStatus(`Không tải được bản đồ (${err.message}). Bạn vẫn chọn Tỉnh/Quận/Phường bình thường.`, true);
            return null;
        }
    }

    function setPinnedPoint(point, { moveMap = true, reverseGeocode = true } = {}) {
        const seq = ++geocodeSeq;
        selectedPoint = { lat: Number(point.lat), lng: Number(point.lng) };
        updatePinUI();

        if (map && window.L) {
            if (marker) {
                marker.setLatLng(selectedPoint);
            } else {
                marker = window.L.marker(selectedPoint, { draggable: true }).addTo(map);
                marker.on('dragend', () => setPinnedPoint(marker.getLatLng(), { moveMap: false, reverseGeocode: true }));
            }
            if (moveMap) {
                map.setView(selectedPoint, Math.max(map.getZoom(), 16));
            }
        }

        if (reverseGeocode) {
            setStatus('Đã ghim tọa độ · Đang tự động nhận diện Tỉnh/Quận/Phường...');
            clearTimeout(reverseTimer);
            reverseTimer = setTimeout(async () => {
                await ensureDivisionsLoaded();
                try {
                    const geoHints = await reverseGeocodeVietnam(selectedPoint.lat, selectedPoint.lng);
                    if (seq !== geocodeSeq) return;
                    const matched = matchGeocodeToDivisions(geoHints, divisions);
                    if (matched.province) {
                        applyAdministrativeSelection(matched);
                    }
                    if (matched.suggestedStreet) {
                        offerOrFillStreet(matched.suggestedStreet);
                    }
                    syncFullAddress();
                    const summary = [matched.ward, matched.district, matched.province].filter(Boolean).join(', ');
                    setStatus(summary
                        ? `Đã khớp khu vực: ${summary}. Hãy kiểm tra thêm số nhà/ngõ bên trên.`
                        : `Đã lưu ghim tọa độ (${selectedPoint.lat.toFixed(5)}, ${selectedPoint.lng.toFixed(5)}).`);
                } catch (_) {
                    if (seq !== geocodeSeq) return;
                    setStatus(`Đã lưu ghim tọa độ (${selectedPoint.lat.toFixed(5)}, ${selectedPoint.lng.toFixed(5)}).`);
                }
            }, 250);
        }
    }

    function clearPin() {
        ++geocodeSeq;
        selectedPoint = null;
        if (marker && map) {
            map.removeLayer(marker);
            marker = null;
        }
        updatePinUI();
        setStatus('Đã xóa ghim tọa độ trên bản đồ.');
    }

    clearPinBtn.addEventListener('click', clearPin);

    toggleBtn.addEventListener('click', async () => {
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        toggleBtn.setAttribute('aria-expanded', String(willOpen));
        updatePinUI();
        if (willOpen) {
            await initializeMap();
        }
    });

    // 1-Tap Current GPS Location right from top bar!
    async function locateCurrentPosition() {
        if (!navigator.geolocation) {
            panel.hidden = false;
            toggleBtn.setAttribute('aria-expanded', 'true');
            setStatus('Trình duyệt không hỗ trợ định vị GPS. Hãy chọn Tỉnh/Thành hoặc ghim trên bản đồ.', true);
            return;
        }

        gpsBtn.disabled = true;
        const origText = gpsLabel.textContent;
        gpsLabel.textContent = 'Đang định vị GPS...';

        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                gpsBtn.disabled = false;
                gpsLabel.textContent = 'Đã lấy vị trí hiện tại';
                setTimeout(() => { gpsLabel.textContent = origText; }, 2500);

                const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                setPinnedPoint(pt, { moveMap: true, reverseGeocode: true });

                // Focus street input once filled so user can quickly type/verify house number
                setTimeout(() => streetInput.focus(), 450);
            },
            (err) => {
                gpsBtn.disabled = false;
                gpsLabel.textContent = origText;
                panel.hidden = false;
                toggleBtn.setAttribute('aria-expanded', 'true');
                initializeMap();
                const msg = err.code === err.PERMISSION_DENIED
                    ? 'Trình duyệt đang chặn quyền Vị trí. Hãy cho phép quyền Vị trí trên thanh địa chỉ hoặc chọn Tỉnh/Thành thủ công.'
                    : 'Không lấy được tín hiệu GPS hiện tại. Hãy chọn Tỉnh/Thành hoặc ghim trên bản đồ.';
                setStatus(msg, true);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 45000 }
        );
    }

    gpsBtn.addEventListener('click', locateCurrentPosition);

    // Vietnam-scoped Autocomplete Search inside Map Panel
    async function runAutocompleteSearch() {
        const q = searchInput.value.trim();
        if (q.length < 2) {
            sugList.hidden = true;
            sugList.innerHTML = '';
            return;
        }

        searchBtn.disabled = true;
        try {
            const contextSuffix = provinceSelect.value ? `, ${provinceSelect.value}` : '';
            const fullQuery = q.toLowerCase().includes((provinceSelect.value || '').toLowerCase()) ? q : `${q}${contextSuffix}`;
            const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(fullQuery)}&limit=5&bbox=${VN_BBOX}`;
            const data = await fetchJsonSafe(url, 6000);
            const features = (data?.features || []).filter(f => Array.isArray(f?.geometry?.coordinates));

            if (!features.length) {
                sugList.hidden = true;
                setStatus('Không tìm thấy địa điểm khớp từ khóa. Hãy thử tên đường/phường khác hoặc chạm trực tiếp lên bản đồ.', true);
                return;
            }

            sugList.innerHTML = features.map((f, i) => {
                const p = f.properties || {};
                const title = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.district || 'Địa điểm';
                const sub = formatSuggestionSubtitle(p) || 'Việt Nam';
                return `
                    <li>
                        <button type="button" class="amp-suggestion-item" data-sug-idx="${i}">
                            <span class="amp-suggestion-main">${escapeHtml(title)}</span>
                            <span class="amp-suggestion-sub">${escapeHtml(sub)}</span>
                        </button>
                    </li>
                `;
            }).join('');
            sugList.hidden = false;

            sugList.querySelectorAll('[data-sug-idx]').forEach(itemBtn => {
                itemBtn.addEventListener('click', async () => {
                    const feat = features[Number(itemBtn.dataset.sugIdx)];
                    sugList.hidden = true;
                    if (!feat) return;
                    const [lng, lat] = feat.geometry.coordinates;
                    await ensureDivisionsLoaded();
                    const matched = matchGeocodeToDivisions(feat.properties || {}, divisions);
                    if (matched.province) applyAdministrativeSelection(matched);
                    if (matched.suggestedStreet) offerOrFillStreet(matched.suggestedStreet);
                    setPinnedPoint({ lat: Number(lat), lng: Number(lng) }, { moveMap: true, reverseGeocode: false });
                    syncFullAddress();
                    setStatus('Đã chọn địa điểm từ tìm kiếm. Bạn có thể kéo ghim để tinh chỉnh thêm.');
                });
            });
        } catch (err) {
            setStatus(`Không thể tìm địa điểm (${err.message}).`, true);
        } finally {
            searchBtn.disabled = false;
        }
    }

    searchBtn.addEventListener('click', runAutocompleteSearch);
    searchInput.addEventListener('input', () => {
        clearTimeout(searchDebounceTimer);
        if (searchInput.value.trim().length < 3) {
            sugList.hidden = true;
            return;
        }
        searchDebounceTimer = setTimeout(runAutocompleteSearch, 360);
    });
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            clearTimeout(searchDebounceTimer);
            runAutocompleteSearch();
        }
    });

    // Load 63 provinces immediately on mount
    ensureDivisionsLoaded();
    updatePinUI();

    return {
        setLocation(latitude, longitude) {
            const hasCoords = latitude !== null && latitude !== undefined && latitude !== ''
                && longitude !== null && longitude !== undefined && longitude !== '';
            const pt = hasCoords ? { lat: Number(latitude), lng: Number(longitude) } : null;

            if (pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
                selectedPoint = pt;
                updatePinUI();
                if (map && window.L) {
                    if (marker) marker.setLatLng(pt);
                    else {
                        marker = window.L.marker(pt, { draggable: true }).addTo(map);
                        marker.on('dragend', () => setPinnedPoint(marker.getLatLng(), { moveMap: false, reverseGeocode: true }));
                    }
                    map.setView(pt, 16);
                }
            } else {
                clearPin();
                if (map) map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
            }

            // Also sync dropdowns if addressInput already has a value (e.g. when editing an address)
            if (addressInput.value) {
                applyParsedFullAddress(addressInput.value);
            } else {
                applyParsedFullAddress('');
            }
        },

        setAddressAndLocation(fullAddress, latitude = null, longitude = null) {
            addressInput.value = fullAddress || '';
            applyParsedFullAddress(fullAddress || '');
            this.setLocation(latitude, longitude);
        },

        reset() {
            panel.hidden = true;
            toggleBtn.setAttribute('aria-expanded', 'false');
            sugList.hidden = true;
            searchInput.value = '';
            addressInput.value = '';
            applyParsedFullAddress('');
            clearPin();
        },

        validate() {
            const full = syncFullAddress();
            if (!provinceSelect.value) {
                provinceSelect.focus();
                return { valid: false, message: 'Vui lòng chọn Tỉnh / Thành phố.' };
            }
            if (!districtSelect.value) {
                districtSelect.focus();
                return { valid: false, message: 'Vui lòng chọn Quận / Huyện.' };
            }
            if (!wardSelect.value) {
                wardSelect.focus();
                return { valid: false, message: 'Vui lòng chọn Phường / Xã.' };
            }
            if (!streetInput.value.trim()) {
                streetInput.focus();
                return { valid: false, message: 'Vui lòng nhập số nhà, ngõ/ngách hoặc tên đường.' };
            }
            return { valid: true, fullAddress: full };
        },

        locateCurrentPosition,

        destroy() {
            clearTimeout(reverseTimer);
            clearTimeout(searchDebounceTimer);
            if (map) {
                try { map.remove(); } catch (_) {}
                map = null;
                marker = null;
            }
        }
    };
}

/**
 * Attaches a compact 1-tap GPS auto-fill button next to a label/input (e.g., Home Repair booking address).
 */
export function attachInlineGpsAutoFill(buttonEl, targetInputEl) {
    if (!buttonEl || !targetInputEl) return () => {};
    const defaultHtml = buttonEl.innerHTML;

    const onClick = () => {
        if (!navigator.geolocation) {
            targetInputEl.focus();
            return;
        }
        buttonEl.disabled = true;
        buttonEl.textContent = 'Đang lấy vị trí...';

        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                try {
                    const [divs, hints] = await Promise.all([
                        loadVietnamDivisions().catch(() => []),
                        reverseGeocodeVietnam(pos.coords.latitude, pos.coords.longitude)
                    ]);
                    const matched = matchGeocodeToDivisions(hints, divs);
                    const composed = composeFullVietnamAddress({
                        streetDetail: matched.suggestedStreet,
                        ward: matched.ward,
                        district: matched.district,
                        province: matched.province
                    });
                    if (composed) {
                        targetInputEl.value = composed;
                        targetInputEl.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                    targetInputEl.focus();
                } catch (_) {
                    targetInputEl.focus();
                } finally {
                    buttonEl.disabled = false;
                    buttonEl.innerHTML = defaultHtml;
                }
            },
            () => {
                buttonEl.disabled = false;
                buttonEl.innerHTML = defaultHtml;
                targetInputEl.focus();
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 45000 }
        );
    };

    buttonEl.addEventListener('click', onClick);
    return () => buttonEl.removeEventListener('click', onClick);
}
