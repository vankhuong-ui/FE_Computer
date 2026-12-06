import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG, STORE_INFO, buildProductPath, parseProductRouteParams } from '../assets/js/config.js';
import { handleResponse } from '../assets/js/api.js';
import { formatVnd, escapeHtml, isValidVietnamPhone, resolveProductInStock, formatStockStatus } from '../assets/js/utils.js';
import { splitCompareSpecs, createProductComparator } from '../assets/js/product-compare.js';
import { inferCategoryGroup, parseSpecTags } from '../assets/js/home.js';
import { getStoreOpenStatus } from '../assets/js/home-repair.js';
import { formatChatMarkdown, openChatWithProduct } from '../assets/js/chat-widget.js';
import { buildVietnameseValidityMessage } from '../assets/js/toast.js';
import { checkReviewCommentClient } from '../assets/js/review-moderation.js';
import { buildShareableProductUrl, buildSocialShareLinks } from '../assets/js/product-share.js';
import { formatRelativeTime, resolveNotificationTarget } from '../assets/js/notification-bell.js';
import {
    loadVietnamDivisions,
    composeFullVietnamAddress,
    parseExistingVietnamAddress,
    matchGeocodeToDivisions
} from '../assets/js/vn-admin-divisions.js';

test('store configuration describes one showroom and warehouse', () => {
    assert.equal(STORE_INFO.name, 'HK COMPUTER — Showroom Chính');
    assert.equal(STORE_INFO.city, 'Hà Nội');
    assert.ok(STORE_INFO.address.includes('Thái Hà'));
    assert.equal('BRANCHES' in CONFIG, false);
});

test('config uses sibling page routes when opened from a file URL', async () => {
    const originalWindow = globalThis.window;
    globalThis.window = { location: { hostname: '', protocol: 'file:' } };
    try {
        const { CONFIG: fileConfig } = await import('../assets/js/config.js?file-route-test');
        assert.equal(fileConfig.ROUTES.CART, 'cart.html');
        assert.equal(fileConfig.ROUTES.WARRANTY, 'warranty.html');
        assert.equal(fileConfig.API_BASE_URL, 'https://be-computer.onrender.com');
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});

test('utils formatVnd, escapeHtml, and Vietnam phone validation work accurately', () => {
    assert.equal(formatVnd(15990000), '15.990.000₫');
    assert.equal(escapeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    assert.equal(isValidVietnamPhone('0912345678'), true);
    assert.equal(isValidVietnamPhone('84912345678'), false);
    assert.equal(isValidVietnamPhone('09123'), false);
});

test('home category group inference and product comparator enforce 3-item limit', () => {
    assert.equal(inferCategoryGroup({ nameCategories: 'Chuột Gaming không dây' }), 'ACCESSORY');
    assert.equal(inferCategoryGroup({ nameCategories: 'Màn hình đồ họa 27 inch' }), 'PC');
    assert.equal(inferCategoryGroup({ nameCategories: 'Laptop Văn Phòng' }), 'LAPTOP');
    assert.deepEqual(parseSpecTags('Core i5 | 16GB RAM | 512GB SSD | FHD', 'LAPTOP', ''), ['Core i5', '16GB RAM', '512GB SSD']);

    assert.deepEqual(splitCompareSpecs('Core i7 | 16GB RAM ; 512GB SSD'), ['Core i7', '16GB RAM', '512GB SSD']);

    const mockProducts = new Map([
        [1, { id: 1, name: 'Dell 7490', price: 6990000, specs: 'i5 | 8GB' }],
        [2, { id: 2, name: 'Dell 5500', price: 8490000, specs: 'i5 | 16GB' }],
        [3, { id: 3, name: 'Asus Vivobook', price: 14990000, specs: 'i5 | 16GB' }],
        [4, { id: 4, name: 'ThinkPad T14', price: 18990000, specs: 'i7 | 16GB' }]
    ]);
    const comparator = createProductComparator({ getProductById: (id) => mockProducts.get(id) });
    comparator.toggle(1);
    comparator.toggle(2);
    comparator.toggle(3);
    comparator.toggle(4); // Exceeds max 3
    assert.equal(comparator.getList().length, 3);
    assert.equal(comparator.isSelected(4), false);

    comparator.toggle(2); // Remove #2
    assert.equal(comparator.getList().length, 2);
    comparator.clear();
    assert.equal(comparator.getList().length, 0);
});

test('chat-widget formatChatMarkdown escapes XSS and whitelists internal store links only', () => {
    const xssInput = '<img src=x onerror=alert(1)> Xem **Dell 7490** [Mua ngay](detailproductuser.html?id=5) hoặc [Đặt sửa](index.html#repair-center) hoặc [Lừa đảo](javascript:alert(1))';
    const html = formatChatMarkdown(xssInput);

    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(html.includes('<strong>Dell 7490</strong>'));
    assert.ok(html.includes('<a href="detailproductuser.html?id=5" class="ai-action-link product-cta">Mua ngay &rarr;</a>'));
    assert.ok(html.includes('<a href="index.html#repair-center" class="ai-action-link">Đặt sửa &rarr;</a>'));
    assert.ok(!html.includes('javascript:alert'));
});

test('api handleResponse unwraps ApiResponse result (code 1000/1001) and throws structured error on 400/500', async () => {
    const okRes = new Response(JSON.stringify({ code: 1001, message: 'Get branches success', result: [{ id: 1, code: 'HN-THAIHA' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
    });
    const data = await handleResponse(okRes);
    assert.equal(data.length, 1);
    assert.equal(data[0].code, 'HN-THAIHA');

    const bizErrRes = new Response(JSON.stringify({ code: 999, message: 'Số lượng tồn kho không đủ' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
    });
    await assert.rejects(() => handleResponse(bizErrRes), {
        message: 'Số lượng tồn kho không đủ',
        status: 400
    });

    const sysErrRes = new Response(JSON.stringify({ code: 500, message: 'Hệ thống đang gặp sự cố tạm thời, vui lòng thử lại sau' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
    });
    await assert.rejects(() => handleResponse(sysErrRes), {
        status: 500
    });
});

test('review-moderation allows polite critiques and blocks profanity, obfuscation, and spam links', () => {
    assert.equal(
        checkReviewCommentClient('Màn hình lớn sắc nét, chế độ ngủ nhanh, các cổng kết nối tốt nhưng quạt hơi ồn khi tải nặng.').valid,
        true
    );
    assert.equal(
        checkReviewCommentClient('Tai nghe đeo êm, giao hàng buổi sáng nhanh, hàng dùng rất ổn trong tầm giá.').valid,
        true
    );
    assert.equal(checkReviewCommentClient('Shop làm ăn n.g.u quá, phí tiền').valid, false);
    assert.equal(checkReviewCommentClient('Chán v@i l0n luôn').valid, false);
    assert.equal(checkReviewCommentClient('Bán hàng lừa đảo vcl').valid, false);
    assert.equal(checkReviewCommentClient('Xem thêm tại https://spam.example.com').valid, false);
    assert.equal(checkReviewCommentClient('Qua gearvn mua thích hơn').valid, true);
    assert.equal(checkReviewCommentClient('Ở CellphoneS giá thấp hơn nhưng trải nghiệm tại HK COMPUTER tốt.').valid, true);
    assert.equal(checkReviewCommentClient('Bán hàng lừa đảo khách hàng').valid, true);
    assert.equal(checkReviewCommentClient('Sản phẩm quảng cáo là hàng mới nhưng máy tôi nhận là hàng dựng.').valid, true);
    assert.equal(checkReviewCommentClient('Ở Shopee.vn giá thấp hơn nhưng dịch vụ tại cửa hàng tốt.').valid, true);
    assert.equal(checkReviewCommentClient('aaaaaaaa').valid, false);
});

test('getStoreOpenStatus computes live showroom open/closed label from openingHours', () => {
    const alwaysOpen = getStoreOpenStatus('0:00 - 23:59');
    assert.equal(alwaysOpen.open, true);
    assert.equal(alwaysOpen.label, 'Đang mở cửa');
});

test('product-share builds clean slug URLs for production and query URLs for localhost', () => {
    const prod = { id: 7, slug: 'laptop-dell-latitude-7490', nameProduct: 'Dell Latitude 7490', price: 8990000 };
    assert.equal(
        buildShareableProductUrl(prod, { origin: 'http://localhost:5500', hostname: 'localhost' }),
        'http://localhost:5500/detailproductuser.html?slug=laptop-dell-latitude-7490'
    );
    assert.equal(
        buildShareableProductUrl(prod, { origin: 'https://vankhuongdev.id.vn', hostname: 'vankhuongdev.id.vn' }),
        'https://vankhuongdev.id.vn/san-pham/laptop-dell-latitude-7490'
    );
    const links = buildSocialShareLinks('https://vankhuongdev.id.vn/san-pham/laptop-dell-latitude-7490', prod.nameProduct, prod.price);
    assert.ok(links.facebook.includes('facebook.com/sharer'));
});

test('config buildProductPath and parseProductRouteParams support clean /san-pham/:slug and local query URLs', () => {
    const prod = { id: 12, slug: 'pc-gaming-hk-titan-i5-13400f-rtx-4060' };
    assert.equal(
        buildProductPath(prod, { hostname: 'vankhuongdev.id.vn' }),
        '/san-pham/pc-gaming-hk-titan-i5-13400f-rtx-4060'
    );
    assert.equal(
        buildProductPath(prod, { hostname: '127.0.0.1' }),
        'detailproductuser.html?slug=pc-gaming-hk-titan-i5-13400f-rtx-4060'
    );
    assert.deepEqual(
        parseProductRouteParams({ pathname: '/san-pham/laptop-dell-latitude-7490', search: '' }),
        { id: null, slug: 'laptop-dell-latitude-7490' }
    );
    assert.deepEqual(
        parseProductRouteParams({ pathname: '/detailproductuser.html', search: '?id=5' }),
        { id: '5', slug: '' }
    );
});

test('notification-bell formats relative timestamps and resolves target routes cleanly', () => {
    const baseNow = new Date('2026-11-29T16:00:00Z').getTime();
    assert.equal(formatRelativeTime('2026-11-29T15:59:40Z', baseNow), 'Vừa xong');
    assert.equal(formatRelativeTime('2026-11-29T15:45:00Z', baseNow), '15 phút trước');
    assert.equal(formatRelativeTime('2026-11-29T13:00:00Z', baseNow), '3 giờ trước');
    assert.equal(resolveNotificationTarget('order.html'), CONFIG.ROUTES.ORDERS);
    assert.equal(resolveNotificationTarget('admin-orders.html'), CONFIG.ROUTES.ADMIN_ORDERS);
    assert.equal(CONFIG.ENDPOINTS.NOTIFICATIONS.DELETE(19), '/api/notifications/19');
    assert.equal(CONFIG.ENDPOINTS.NOTIFICATIONS.CLEAR_ALL, '/api/notifications');
});

test('vn-admin-divisions loads 63 provinces, composes deduplicated addresses, parses saved addresses, and matches GPS hints', async () => {
    const divisions = await loadVietnamDivisions();
    assert.equal(divisions.length, 63);
    assert.equal(divisions[0].name, 'Thành phố Hà Nội');
    assert.equal(divisions[1].name, 'Thành phố Hồ Chí Minh');
    assert.equal(divisions[2].name, 'Thành phố Đà Nẵng');

    const full = composeFullVietnamAddress({
        streetDetail: 'Số 18 ngõ 45 Thái Hà, Đống Đa',
        ward: 'Phường Trung Liệt',
        district: 'Quận Đống Đa',
        province: 'Thành phố Hà Nội'
    });
    assert.equal(full, 'Số 18 ngõ 45 Thái Hà, Phường Trung Liệt, Quận Đống Đa, Thành phố Hà Nội');

    const parsedHn = parseExistingVietnamAddress('123 Thái Hà, P. Trung Liệt, Q. Đống Đa, Hà Nội', divisions);
    assert.equal(parsedHn.province, 'Thành phố Hà Nội');
    assert.equal(parsedHn.district, 'Quận Đống Đa');
    assert.equal(parsedHn.ward, 'Phường Trung Liệt');
    assert.equal(parsedHn.streetDetail, '123 Thái Hà');

    const parsedHcm = parseExistingVietnamAddress('45 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM', divisions);
    assert.equal(parsedHcm.province, 'Thành phố Hồ Chí Minh');
    assert.equal(parsedHcm.district, 'Quận 1');
    assert.equal(parsedHcm.ward, 'Phường Bến Nghé');
    assert.equal(parsedHcm.streetDetail, '45 Nguyễn Huệ');

    // Photon reverse geocode quirk: puts Ward name directly in `district` without District name
    const matched = matchGeocodeToDivisions({
        housenumber: '47',
        street: 'Phố Thái Hà',
        district: 'Trung Liệt',
        city: 'Hà Nội'
    }, divisions);
    assert.equal(matched.province, 'Thành phố Hà Nội');
    assert.equal(matched.district, 'Quận Đống Đa');
    assert.equal(matched.ward, 'Phường Trung Liệt');
    assert.equal(matched.suggestedStreet, '47 Phố Thái Hà');
});

test('stock status helpers resolve boolean inStock cleanly without exposing quantities', () => {
    assert.equal(resolveProductInStock({ inStock: true, totalStock: null }), true);
    assert.equal(resolveProductInStock({ inStock: false, totalStock: 5 }), false);
    assert.equal(resolveProductInStock({ totalStock: null }, { inStock: true }), true);
    assert.equal(resolveProductInStock({ totalStock: 0 }, { inStock: false }), false);
    assert.equal(formatStockStatus(true), 'Còn hàng');
    assert.equal(formatStockStatus(false), 'Tạm hết hàng');
});

test('openChatWithProduct dispatches hk:chat-open event with productId and name', () => {
    const dispatched = [];
    const originalWindow = globalThis.window;
    const originalCustomEvent = globalThis.CustomEvent;
    globalThis.CustomEvent = class CustomEvent {
        constructor(type, init) {
            this.type = type;
            this.detail = init?.detail;
        }
    };
    globalThis.window = {
        dispatchEvent(evt) {
            dispatched.push(evt);
        }
    };
    try {
        openChatWithProduct({ id: 5, name: 'Laptop Asus Vivobook 15' }, 'Máy này còn hàng không?');
        assert.equal(dispatched.length, 1);
        assert.equal(dispatched[0].type, 'hk:chat-open');
        assert.equal(dispatched[0].detail.product.id, 5);
        assert.equal(dispatched[0].detail.product.name, 'Laptop Asus Vivobook 15');
        assert.equal(dispatched[0].detail.message, 'Máy này còn hàng không?');
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
        if (originalCustomEvent === undefined) delete globalThis.CustomEvent;
        else globalThis.CustomEvent = originalCustomEvent;
    }
});

test('toast form validation helper builds clear Vietnamese field messages', () => {
    const missingInput = {
        tagName: 'INPUT',
        dataset: { label: 'Số điện thoại' },
        validity: { valueMissing: true }
    };
    assert.equal(buildVietnameseValidityMessage(missingInput), 'Vui lòng nhập số điện thoại.');

    const badEmail = {
        tagName: 'INPUT',
        type: 'email',
        dataset: { label: 'Email' },
        validity: { typeMismatch: true }
    };
    assert.equal(buildVietnameseValidityMessage(badEmail), 'Địa chỉ email chưa đúng định dạng (ví dụ: ten@gmail.com).');
});
