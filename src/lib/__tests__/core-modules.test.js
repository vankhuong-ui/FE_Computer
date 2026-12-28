import { describe, it, expect, vi } from 'vitest';
import { CONFIG, STORE_INFO, buildProductPath, parseProductRouteParams } from '../config.js';
import { handleResponse } from '../api.js';
import { formatVnd, escapeHtml, isValidVietnamPhone, resolveProductInStock, formatStockStatus } from '../utils.js';
import { inferCategoryGroup, parseSpecTags, splitCompareSpecs, getStoreOpenStatus } from '../catalog-helpers.js';
import { formatChatMarkdown, openChatWithProduct } from '../chat-markdown.js';
import { buildVietnameseValidityMessage } from '../toast.js';
import { checkReviewCommentClient } from '../review-moderation.js';
import { buildShareableProductUrl, buildSocialShareLinks } from '../product-share.js';
import { formatRelativeTime, resolveNotificationTarget } from '../notification-helpers.js';
import { consumeOAuthCallbackFromUrl } from '../auth-session.js';
import {
    loadVietnamDivisions,
    composeFullVietnamAddress,
    parseExistingVietnamAddress,
    matchGeocodeToDivisions
} from '../vn-admin-divisions.js';

describe('HK COMPUTER Core Modules', () => {
    it('describes single showroom configuration cleanly', () => {
        expect(STORE_INFO.name).toBe('HK COMPUTER — Showroom Chính');
        expect(STORE_INFO.city).toBe('Hà Nội');
        expect(STORE_INFO.address).toContain('Thái Hà');
        expect('BRANCHES' in CONFIG).toBe(false);
    });

    it('formats VND, escapes HTML, and validates Vietnam phone numbers', () => {
        expect(formatVnd(15990000)).toBe('15.990.000₫');
        expect(escapeHtml('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
        expect(isValidVietnamPhone('0912345678')).toBe(true);
        expect(isValidVietnamPhone('84912345678')).toBe(false);
        expect(isValidVietnamPhone('09123')).toBe(false);
    });

    it('infers category groups and parses hardware specs', () => {
        expect(inferCategoryGroup({ nameCategories: 'Chuột Gaming không dây' })).toBe('ACCESSORY');
        expect(inferCategoryGroup({ nameCategories: 'Màn hình đồ họa 27 inch' })).toBe('PC');
        expect(inferCategoryGroup({ nameCategories: 'Laptop Văn Phòng' })).toBe('LAPTOP');
        expect(parseSpecTags('Core i5 | 16GB RAM | 512GB SSD | FHD', 'LAPTOP', '')).toEqual(['Core i5', '16GB RAM', '512GB SSD']);
        expect(splitCompareSpecs('Core i7 | 16GB RAM ; 512GB SSD')).toEqual(['Core i7', '16GB RAM', '512GB SSD']);
    });

    it('escapes XSS and whitelists internal links in chatbot markdown', () => {
        const xssInput = '<img src=x onerror=alert(1)> Xem **Dell 7490** [Mua ngay](/san-pham/dell-7490) hoặc [Đặt sửa](/#repair-center) hoặc [Lừa đảo](javascript:alert(1))';
        const html = formatChatMarkdown(xssInput);
        expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
        expect(html).toContain('<strong>Dell 7490</strong>');
        expect(html).toContain('href="/san-pham/dell-7490"');
        expect(html).toContain('href="/#repair-center"');
        expect(html).not.toContain('javascript:alert');
    });

    it('unwraps Spring Boot ApiResponse and throws structured errors on 400/500', async () => {
        const okRes = new Response(JSON.stringify({ code: 1001, message: 'OK', result: [{ id: 1, code: 'HN-THAIHA' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
        const data = await handleResponse(okRes);
        expect(data).toHaveLength(1);
        expect(data[0].code).toBe('HN-THAIHA');

        const bizErrRes = new Response(JSON.stringify({ code: 999, message: 'Số lượng tồn kho không đủ' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
        });
        await expect(handleResponse(bizErrRes)).rejects.toMatchObject({
            message: 'Số lượng tồn kho không đủ',
            status: 400
        });
    });

    it('moderates review comments accurately', () => {
        expect(checkReviewCommentClient('Màn hình lớn sắc nét, chế độ ngủ nhanh, quạt hơi ồn khi tải nặng.').valid).toBe(true);
        expect(checkReviewCommentClient('Shop làm ăn n.g.u quá, phí tiền').valid).toBe(false);
        expect(checkReviewCommentClient('Xem thêm tại https://spam.example.com').valid).toBe(false);
        expect(checkReviewCommentClient('aaaaaaaa').valid).toBe(false);
    });

    it('computes showroom open status and product share URLs', () => {
        const alwaysOpen = getStoreOpenStatus('0:00 - 23:59');
        expect(alwaysOpen.open).toBe(true);
        expect(alwaysOpen.label).toBe('Đang mở cửa');

        const prod = { id: 7, slug: 'laptop-dell-latitude-7490', nameProduct: 'Dell Latitude 7490', price: 8990000 };
        expect(buildProductPath(prod)).toBe('/san-pham/laptop-dell-latitude-7490');
        expect(buildShareableProductUrl(prod, { origin: 'https://hk-computer.vercel.app' }))
            .toBe('https://hk-computer.vercel.app/san-pham/laptop-dell-latitude-7490');
        const links = buildSocialShareLinks('https://hk-computer.vercel.app/san-pham/laptop-dell-latitude-7490', prod.nameProduct, prod.price);
        expect(links.facebook).toContain('facebook.com/sharer');
    });

    it('parses both clean /san-pham/:slug and legacy detailproductuser.html?id= routes', () => {
        expect(parseProductRouteParams({ pathname: '/san-pham/laptop-dell-latitude-7490', search: '' }))
            .toEqual({ id: null, slug: 'laptop-dell-latitude-7490' });
        expect(parseProductRouteParams({ pathname: '/detailproductuser.html', search: '?id=5' }))
            .toEqual({ id: '5', slug: '' });
    });

    it('formats relative notification timestamps and maps legacy .html routes to SPA routes', () => {
        const baseNow = new Date('2026-11-29T16:00:00Z').getTime();
        expect(formatRelativeTime('2026-11-29T15:59:40Z', baseNow)).toBe('Vừa xong');
        expect(formatRelativeTime('2026-11-29T15:45:00Z', baseNow)).toBe('15 phút trước');
        expect(resolveNotificationTarget('order.html')).toBe('/don-hang');
        expect(resolveNotificationTarget('admin-orders.html')).toBe(CONFIG.ROUTES.ADMIN_ORDERS);
        expect(resolveNotificationTarget('/admin/don-hang')).toBe(CONFIG.ROUTES.ADMIN_ORDERS);
    });

    it('loads 63 Vietnam provinces and parses/matches GPS hints', async () => {
        const divisions = await loadVietnamDivisions();
        expect(divisions).toHaveLength(63);
        expect(divisions[0].name).toBe('Thành phố Hà Nội');

        const full = composeFullVietnamAddress({
            streetDetail: 'Số 18 ngõ 45 Thái Hà, Đống Đa',
            ward: 'Phường Trung Liệt',
            district: 'Quận Đống Đa',
            province: 'Thành phố Hà Nội'
        });
        expect(full).toBe('Số 18 ngõ 45 Thái Hà, Phường Trung Liệt, Quận Đống Đa, Thành phố Hà Nội');

        const parsedHn = parseExistingVietnamAddress('123 Thái Hà, P. Trung Liệt, Q. Đống Đa, Hà Nội', divisions);
        expect(parsedHn.province).toBe('Thành phố Hà Nội');
        expect(parsedHn.district).toBe('Quận Đống Đa');
        expect(parsedHn.ward).toBe('Phường Trung Liệt');

        const matched = matchGeocodeToDivisions({
            housenumber: '47',
            street: 'Phố Thái Hà',
            district: 'Trung Liệt',
            city: 'Hà Nội'
        }, divisions);
        expect(matched.ward).toBe('Phường Trung Liệt');
    });

    it('resolves boolean stock status without exposing exact inventory counts', () => {
        expect(resolveProductInStock({ inStock: true, totalStock: null })).toBe(true);
        expect(resolveProductInStock({ inStock: false, totalStock: 5 })).toBe(false);
        expect(formatStockStatus(true)).toBe('Còn hàng');
        expect(formatStockStatus(false)).toBe('Tạm hết hàng');
    });

    it('dispatches hk:chat-open event with product context', () => {
        const spy = vi.fn();
        window.addEventListener('hk:chat-open', spy, { once: true });
        openChatWithProduct({ id: 5, name: 'Laptop Asus Vivobook 15' }, 'Máy này còn hàng không?');
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy.mock.calls[0][0].detail.product.id).toBe(5);
    });

    it('builds Vietnamese validity messages cleanly', () => {
        expect(buildVietnameseValidityMessage({
            tagName: 'INPUT',
            dataset: { label: 'Số điện thoại' },
            validity: { valueMissing: true }
        })).toBe('Vui lòng nhập số điện thoại.');
    });

    it('consumes and strips Google OAuth2 hash token and blocks ADMIN OAuth login on customer portal', () => {
        const replaceState = vi.fn();
        const mockSession = new Map();
        const mockWin = {
            location: {
                pathname: '/',
                search: '',
                hash: '#accessToken=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyQHRlc3QuY29tIn0.sig&id=9&gmail=user@test.com&accountname=Test+User&role=USER'
            },
            document: { title: 'HK COMPUTER' },
            history: { replaceState },
            sessionStorage: {
                setItem: (k, v) => mockSession.set(k, v),
                removeItem: (k) => mockSession.delete(k)
            }
        };

        const res = consumeOAuthCallbackFromUrl(mockWin);
        expect(res.status).toBe('success');
        expect(res.user.gmail).toBe('user@test.com');
        expect(replaceState).toHaveBeenCalledWith(null, 'HK COMPUTER', '/');

        const adminWin = {
            ...mockWin,
            location: {
                pathname: '/',
                search: '?error=oauth_portal_denied',
                hash: ''
            }
        };
        const adminRes = consumeOAuthCallbackFromUrl(adminWin);
        expect(adminRes.status).toBe('error');
        expect(adminRes.message).toContain('quản trị');
    });
});
