const LEAFLET_VERSION = '1.9.4';
const DEFAULT_CENTER = [21.0285, 105.8542];
const DEFAULT_ZOOM = 12;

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

function formatPhotonAddress(properties = {}) {
    const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
    const parts = [
        properties.name && properties.name !== street ? properties.name : '',
        street,
        properties.district,
        properties.city,
        properties.county,
        properties.state,
        properties.country
    ].filter(Boolean);

    return [...new Set(parts)].join(', ');
}

async function requestPhoton(url) {
    const response = await fetch(url, {
        headers: { Accept: 'application/geo+json, application/json' }
    });
    if (!response.ok) throw new Error(`Dịch vụ địa chỉ trả về lỗi ${response.status}.`);
    return response.json();
}

export function mountAddressMapPicker({ root, addressInput, latitudeInput, longitudeInput }) {
    if (!root || !addressInput || !latitudeInput || !longitudeInput) {
        throw new Error('Thiếu vùng bản đồ hoặc trường địa chỉ/tọa độ.');
    }

    root.innerHTML = `
        <button type="button" class="address-map-toggle" aria-expanded="false">
            <span aria-hidden="true">⌖</span>
            <span>Chọn vị trí trên bản đồ</span>
        </button>
        <div class="address-map-panel" hidden>
            <div class="address-map-toolbar">
                <input type="search" class="input address-map-search" placeholder="Tìm đường, phường/xã, địa điểm..." aria-label="Tìm địa chỉ trên bản đồ" />
                <button type="button" class="btn btn-primary btn-sm address-map-search-button">Tìm</button>
                <button type="button" class="btn btn-secondary btn-sm address-map-locate" aria-label="Dùng vị trí hiện tại" title="Dùng vị trí hiện tại">⌖</button>
            </div>
            <div class="address-map-canvas" role="application" aria-label="Bản đồ chọn vị trí giao hàng"></div>
            <p class="address-map-status" role="status" aria-live="polite">
                Chọn điểm giao hàng trên bản đồ hoặc tìm địa chỉ. Bạn có thể sửa lại địa chỉ chi tiết sau khi chọn.
            </p>
            <p class="address-map-attribution">Bản đồ © OpenStreetMap · Photon nhận từ khóa/tọa độ để gợi ý địa chỉ.</p>
        </div>
    `;

    const toggleButton = root.querySelector('.address-map-toggle');
    const panel = root.querySelector('.address-map-panel');
    const mapCanvas = root.querySelector('.address-map-canvas');
    const searchInput = root.querySelector('.address-map-search');
    const searchButton = root.querySelector('.address-map-search-button');
    const locateButton = root.querySelector('.address-map-locate');
    const status = root.querySelector('.address-map-status');

    let map;
    let marker;
    let selectedPoint = null;
    let geocodeRequestId = 0;
    let reverseGeocodeTimer;

    function setStatus(message, isError = false) {
        status.textContent = message;
        status.classList.toggle('is-error', isError);
    }

    function writeCoordinates(point) {
        latitudeInput.value = point.lat.toFixed(7);
        longitudeInput.value = point.lng.toFixed(7);
    }

    function formatCoordinates(point) {
        return `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
    }

    function updateMarker(point, { moveMap = true, reverseGeocode = true } = {}) {
        const requestId = ++geocodeRequestId;
        selectedPoint = { lat: point.lat, lng: point.lng };
        writeCoordinates(selectedPoint);

        if (marker) marker.setLatLng(selectedPoint);
        else {
            marker = window.L.marker(selectedPoint, { draggable: true }).addTo(map);
            marker.on('dragend', () => updateMarker(marker.getLatLng()));
        }

        if (moveMap) map.panTo(selectedPoint);
        setStatus(`Đã ghim vị trí ${formatCoordinates(selectedPoint)}${reverseGeocode ? ' · Đang tìm địa chỉ...' : '.'}`);

        if (reverseGeocode) {
            clearTimeout(reverseGeocodeTimer);
            reverseGeocodeTimer = setTimeout(() => lookupSelectedAddress(selectedPoint, requestId), 450);
        }
    }

    async function lookupSelectedAddress(point, requestId) {
        const query = new URLSearchParams({
            lon: String(point.lng),
            lat: String(point.lat),
            lang: 'default'
        });

        try {
            const result = await requestPhoton(`https://photon.komoot.io/reverse?${query}`);
            if (requestId !== geocodeRequestId) return;
            const address = formatPhotonAddress(result.features?.[0]?.properties);
            if (!address) {
                setStatus(`Đã lưu ghim ${formatCoordinates(point)} nhưng chưa tìm được địa chỉ. Vui lòng nhập địa chỉ chi tiết thủ công.`);
                return;
            }
            addressInput.value = address;
            addressInput.dispatchEvent(new Event('input', { bubbles: true }));
            setStatus(`Đã chọn ${address}. Hãy bổ sung số nhà/tòa nhà nếu cần.`);
        } catch (error) {
            if (requestId !== geocodeRequestId) return;
            setStatus(`Đã lưu ghim ${formatCoordinates(point)} nhưng không tra được địa chỉ (${error.message}). Vui lòng nhập địa chỉ chi tiết thủ công.`, true);
        }
    }

    async function searchAddress() {
        const queryText = searchInput.value.trim();
        if (!queryText) {
            setStatus('Nhập địa chỉ hoặc tên địa điểm cần tìm.', true);
            searchInput.focus();
            return;
        }

        ++geocodeRequestId;
        searchButton.disabled = true;
        setStatus('Đang tìm địa chỉ...');
        const query = new URLSearchParams({ q: queryText, limit: '1', lang: 'default' });
        try {
            const result = await requestPhoton(`https://photon.komoot.io/api/?${query}`);
            const feature = result.features?.[0];
            const coordinates = feature?.geometry?.coordinates;
            if (!coordinates || coordinates.length < 2) {
                setStatus('Không tìm thấy địa chỉ phù hợp. Hãy thử từ khóa khác hoặc chọn trực tiếp trên bản đồ.', true);
                return;
            }

            const point = { lat: Number(coordinates[1]), lng: Number(coordinates[0]) };
            if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
                setStatus('Kết quả địa chỉ không có tọa độ hợp lệ.', true);
                return;
            }

            updateMarker(point, { reverseGeocode: false });
            const address = formatPhotonAddress(feature.properties);
            if (address) {
                addressInput.value = address;
                addressInput.dispatchEvent(new Event('input', { bubbles: true }));
                setStatus(`Đã chọn ${address}. Hãy bổ sung số nhà/tòa nhà nếu cần.`);
            }
            map.setView(point, 16);
        } catch (error) {
            setStatus(`Không thể tìm địa chỉ (${error.message}). Bạn vẫn có thể ghim trực tiếp trên bản đồ.`, true);
        } finally {
            searchButton.disabled = false;
        }
    }

    async function initializeMap() {
        if (map) {
            requestAnimationFrame(() => map.invalidateSize());
            return;
        }

        setStatus('Đang tải bản đồ...');
        try {
            const leaflet = await loadLeaflet();
            const center = selectedPoint || { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1] };
            map = leaflet.map(mapCanvas, { scrollWheelZoom: false })
                .setView([center.lat, center.lng], selectedPoint ? 16 : DEFAULT_ZOOM);
            leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
            }).addTo(map);
            map.on('click', event => updateMarker(event.latlng));
            map.on('tileerror', () => setStatus('Một số ô bản đồ chưa tải được. Kiểm tra kết nối mạng rồi thử lại.', true));

            if (selectedPoint) {
                marker = leaflet.marker(selectedPoint, { draggable: true }).addTo(map);
                marker.on('dragend', () => updateMarker(marker.getLatLng()));
                setStatus(`Đang dùng vị trí đã lưu ${formatCoordinates(selectedPoint)}.`);
            } else {
                setStatus('Chạm bản đồ để ghim vị trí giao hàng chính xác.');
            }
            requestAnimationFrame(() => map.invalidateSize());
        } catch (error) {
            setStatus(`Không tải được bản đồ (${error.message}). Bạn vẫn có thể nhập địa chỉ chi tiết thủ công.`, true);
        }
    }

    toggleButton.addEventListener('click', async () => {
        const shouldOpen = panel.hidden;
        panel.hidden = !shouldOpen;
        toggleButton.setAttribute('aria-expanded', String(shouldOpen));
        if (shouldOpen) await initializeMap();
    });

    searchButton.addEventListener('click', searchAddress);
    searchInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            searchAddress();
        }
    });

    locateButton.addEventListener('click', () => {
        if (!navigator.geolocation) {
            setStatus('Trình duyệt này không hỗ trợ xác định vị trí. Hãy chọn trực tiếp trên bản đồ.', true);
            return;
        }

        locateButton.disabled = true;
        setStatus('Đang xác định vị trí hiện tại...');
        navigator.geolocation.getCurrentPosition(
            position => {
                locateButton.disabled = false;
                const point = { lat: position.coords.latitude, lng: position.coords.longitude };
                updateMarker(point);
                map.setView(point, 16);
            },
            error => {
                locateButton.disabled = false;
                const message = error.code === error.PERMISSION_DENIED
                    ? 'Bạn chưa cấp quyền vị trí. Có thể tìm địa chỉ hoặc chọn trực tiếp trên bản đồ.'
                    : 'Không xác định được vị trí hiện tại. Hãy tìm địa chỉ hoặc chọn trực tiếp trên bản đồ.';
                setStatus(message, true);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
    });

    return {
        setLocation(latitude, longitude) {
            const point = latitude !== null && latitude !== '' && longitude !== null && longitude !== ''
                ? { lat: Number(latitude), lng: Number(longitude) }
                : null;
            if (point && Number.isFinite(point.lat) && Number.isFinite(point.lng)) {
                selectedPoint = point;
                writeCoordinates(point);
                if (map) {
                    if (marker) marker.setLatLng(point);
                    else {
                        marker = window.L.marker(point, { draggable: true }).addTo(map);
                        marker.on('dragend', () => updateMarker(marker.getLatLng()));
                    }
                    map.setView(point, 16);
                }
                setStatus(`Đang dùng vị trí đã lưu ${formatCoordinates(point)}.`);
                return;
            }

            selectedPoint = null;
            latitudeInput.value = '';
            longitudeInput.value = '';
            if (marker && map) map.removeLayer(marker);
            marker = null;
            if (map) map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
            setStatus('Chọn điểm giao hàng trên bản đồ hoặc tìm địa chỉ. Bạn có thể sửa lại địa chỉ chi tiết sau khi chọn.');
        }
    };
}
