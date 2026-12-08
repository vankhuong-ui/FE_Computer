import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const JS_DIR = path.join(ROOT, 'assets', 'js');

const jsFiles = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js'));
const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));

test('all ES module files in assets/js pass syntax check', () => {
    assert.ok(jsFiles.length >= 12, 'Expected modular JS files in assets/js');
    for (const file of jsFiles) {
        const fullPath = path.join(JS_DIR, file);
        execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' });
    }
});

test('all inline <script type="module"> blocks in HTML files have valid JS syntax and existing local imports', () => {
    const importRegex = /from\s+['"](\.[^'"]+)['"]|import\s+['"](\.[^'"]+)['"]/g;
    const tmpFile = path.join(__dirname, '.tmp-inline-check.mjs');

    try {
        for (const htmlFile of htmlFiles) {
            const content = fs.readFileSync(path.join(ROOT, htmlFile), 'utf8');
            const scriptBlocks = [...content.matchAll(/<script\s+type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)];

            scriptBlocks.forEach((match, idx) => {
                const code = match[1];
                fs.writeFileSync(tmpFile, code, 'utf8');
                try {
                    execFileSync(process.execPath, ['--check', tmpFile], { stdio: 'pipe' });
                } catch (err) {
                    assert.fail(`Syntax error in ${htmlFile} inline module #${idx + 1}: ${err.message}`);
                }

                for (const imp of code.matchAll(importRegex)) {
                    const rawSpec = (imp[1] || imp[2]).split('?')[0].split('#')[0];
                    const resolved = path.resolve(ROOT, rawSpec);
                    assert.ok(fs.existsSync(resolved), `${htmlFile} imports missing module: ${rawSpec}`);
                }
            });
        }
    } finally {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
});

test('all relative imports inside assets/js/*.js resolve to existing files', () => {
    const importRegex = /from\s+['"](\.[^'"]+)['"]|import\s+['"](\.[^'"]+)['"]/g;
    for (const jsFile of jsFiles) {
        const content = fs.readFileSync(path.join(JS_DIR, jsFile), 'utf8');
        for (const imp of content.matchAll(importRegex)) {
            const rawSpec = (imp[1] || imp[2]).split('?')[0].split('#')[0];
            const resolved = path.resolve(JS_DIR, rawSpec);
            assert.ok(fs.existsSync(resolved), `assets/js/${jsFile} imports missing module: ${rawSpec}`);
        }
    }
});

test('no HTML or JS file references removed pages, stale 10-branch copy, or removed inventory WebSocket topic', () => {
    const forbidden = [
        { pattern: /support\.html/i, reason: 'Removed support.html link' },
        { pattern: /admin-support\.html/i, reason: 'Removed admin-support.html link' },
        { pattern: /admin-address\.html/i, reason: 'Removed admin-address.html link' },
        { pattern: /10\s+chi\s+nhánh/i, reason: 'Stale 10-branch copy' },
        { pattern: /\/topic\/inventory\//i, reason: 'Removed /topic/inventory/ subscription' },
        { pattern: /(branch-store|location-modal)\.js|\/api\/branches|CONFIG\.BRANCHES|3\s+chi\s+nhánh|tồn kho chi nhánh/i, reason: 'Removed multi-branch storefront flow' },
        { pattern: /pickup-branch|pickupBranchName|branchList|branch-avail|Multi-Branch Availability/i, reason: 'Removed multi-branch storefront identifiers' }
    ];

    const targets = [
        ...htmlFiles.map(f => ({ label: f, content: fs.readFileSync(path.join(ROOT, f), 'utf8') })),
        ...jsFiles.map(f => ({ label: `assets/js/${f}`, content: fs.readFileSync(path.join(JS_DIR, f), 'utf8') }))
    ];

    for (const target of targets) {
        for (const rule of forbidden) {
            assert.equal(
                rule.pattern.test(target.content),
                false,
                `${target.label} contains forbidden reference (${rule.reason})`
            );
        }
    }
});

test('customer storefront files do not display exact stock quantities', () => {
    const storefrontFiles = [
        { label: 'assets/js/home.js', fullPath: path.join(JS_DIR, 'home.js') },
        { label: 'detailproductuser.html', fullPath: path.join(ROOT, 'detailproductuser.html') },
        { label: 'checkout.html', fullPath: path.join(ROOT, 'checkout.html') }
    ];
    const forbiddenStockCountPatterns = [
        /Còn\s+\$\{[^}]+\}\s+(máy|SP|sản phẩm)/i,
        /\$\{[^}]*stock[^}]*\}\s+sản phẩm có sẵn/i
    ];

    for (const file of storefrontFiles) {
        const content = fs.readFileSync(file.fullPath, 'utf8');
        for (const pattern of forbiddenStockCountPatterns) {
            assert.equal(
                pattern.test(content),
                false,
                `${file.label} must not expose exact stock count to customers`
            );
        }
    }
});

test('chat-widget removes robot avatar, uses Tư vấn sản phẩm label, and includes compare-bar clearance rules', () => {
    const chatJs = fs.readFileSync(path.join(JS_DIR, 'chat-widget.js'), 'utf8');
    assert.equal(chatJs.includes('ai-avatar'), false, 'chat-widget.js must not include robot avatar');
    assert.equal(chatJs.includes('Tư vấn sản phẩm'), true, 'chat-widget.js must display Tư vấn sản phẩm label');
    assert.equal(chatJs.includes('body.has-compare-bar .ai-fab'), true, 'chat-widget.js must offset FAB above compare bar');

    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.equal(
        indexHtml.includes('@media (hover: hover) and (pointer: fine) and (min-width: 769px)'),
        true,
        'index.html must restrict floating consult overlay to desktop hover pointers'
    );

    const authJs = fs.readFileSync(path.join(JS_DIR, 'auth.js'), 'utf8');
    assert.equal(
        /toast\.(warning|error)\([^)]*dang-nhap-admin/i.test(authJs),
        false,
        'auth.js must never disclose admin login route in customer error toasts'
    );

    const homeJs = fs.readFileSync(path.join(JS_DIR, 'home.js'), 'utf8');
    const detailHtml = fs.readFileSync(path.join(ROOT, 'detailproductuser.html'), 'utf8');
    assert.equal(/đánh thức máy chủ|khởi động lại sau thời gian nghỉ/i.test(homeJs), false, 'home.js must not show server wake-up copy');
    assert.equal(/đánh thức máy chủ|Máy chủ có thể đang khởi động lại/i.test(detailHtml), false, 'detailproductuser.html must not show server wake-up copy');
});
