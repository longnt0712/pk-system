const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const app = path.join(__dirname, '..');
const executablePath = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(fs.existsSync);

const header = fs.readFileSync(path.join(app, 'common/views/navs/header-hoz.html'), 'utf8');
const shell = fs.readFileSync(path.join(app, 'common/views/application.html'), 'utf8')
    .replace(/\sdata-ng-(include|controller)="([^"]*)"/g, (attribute, directive, value) =>
        directive === 'controller' && value === 'HeaderController' || directive === 'include' && value.includes('navs/header-hoz.html') ? attribute : '')
    .replace('<div ui-view class="fade-in-up"> </div>', '<div id="content-probe" style="min-height:1400px;position:relative"><button id="page-tool" style="position:absolute;top:0;right:0;z-index:20">Page action</button>Page content</div>');
const styles = [...header.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n');

for (const viewport of [
    {width: 320, height: 568}, {width: 390, height: 844},
    {width: 768, height: 1024}, {width: 1024, height: 768},
    {width: 1180, height: 820}, {width: 1366, height: 1024},
    {width: 1920, height: 1080}
]) test('header stays in flow and account menu is usable at ' + viewport.width + 'x' + viewport.height, async () => {
    const browser = await playwright.chromium.launch({headless: true, executablePath});
    try {
        const page = await browser.newPage({viewport, reducedMotion: 'reduce'});
        const errors = [], restartRequests = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.abort());
        await page.route('http://header-layout.test/**', route => {
            if (route.request().isNavigationRequest()) {
                return route.fulfill({contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + shell + '</body></html>'});
            }
            if (route.request().url() === 'http://header-layout.test/api/system/server-restart' && route.request().method() === 'GET') {
                return route.fulfill({json: {available: viewport.width === 1920, sqlAvailable: viewport.width === 1920}});
            }
            if (route.request().method() === 'POST' && route.request().url().startsWith('http://header-layout.test/api/system/server-restart')) {
                restartRequests.push([new URL(route.request().url()).pathname, route.request().postDataJSON()]);
                return route.fulfill({status: 202, json: {message: 'Đã gửi yêu cầu.'}});
            }
            return route.abort();
        });
        await page.goto('http://header-layout.test/');
        for (const css of ['external/bootstrap.min.css', 'components-md.min.css', 'plugins-md.min.css', 'layout-hoz.min.css', 'default.min.css', 'custom.css']) {
            await page.addStyleTag({path: path.join(app, 'assets/css', css)});
        }
        await page.addStyleTag({content: styles});
        for (const script of ['jquery.min.js', 'bootstrap.min.js', 'angular.min.js']) {
            await page.addScriptTag({path: path.join(app, 'assets/scripts/external', script)});
        }
        await page.evaluate(nav => {
            const settings = {permissionsLoaded: true, ieltsRoom: true, salesEnabled: false, isAdmin: true, isViewer: true,
                campaignsEnabled: true, fairsEnabled: true, assetsPath: 'assets', api: {baseUrl: '/', apiV1Url: 'api/'}};
            window.Hrm = angular.module('HeaderLayoutTest', []).value('$state', {}).value('settings', settings)
                .value('toastr', {info() {}, error(message) { headerErrors.push(message); }});
            window.Layout = {initContent() {}};
            window.headerErrors = [];
            Hrm.value('$exceptionHandler', error => headerErrors.push(error.message));
            Hrm.run(['$rootScope', '$templateCache', (root, templates) => {
                root.appVersion = 'header-layout-test';
                templates.put('common/views/navs/header-hoz.html?v=' + root.appVersion, nav);
                root.settings = settings;
                root.currentUser = {person: {lastName: 'NGUYỄN', firstName: 'NGƯỜI DÙNG THỬ NGHIỆM'}, username: 'long.tablet.account', hasPhoto: false};
                root.canManageOwnProfile = () => true;
                root.$state = {current: {name: 'application.dashboard'}, includes: () => false};
            }]);
        }, header.match(/<nav\b[\s\S]*?<\/nav>/)[0]);
        await page.addScriptTag({path: path.join(app, 'application.controllers.js')});
        await page.evaluate(() => angular.bootstrap(document.body, ['HeaderLayoutTest']));
        await page.locator('.learning-login-nav').waitFor();
        if (viewport.width === 390) {
            for (const variant of [
                {enabled: false, admin: true, navigation: true, visible: false, documents: 0},
                {enabled: true, play: true, navigation: true, visible: true, documents: 0},
                {enabled: true, gift: true, navigation: true, visible: true, documents: 0},
                {enabled: true, visible: false, documents: 0},
                {enabled: true, education: true, visible: false, documents: 2},
                {enabled: true, studentManagement: true, visible: false, documents: 1},
                {enabled: true, documentAccess: true, visible: false, documents: 1},
                {enabled: true, admin: true, visible: false, documents: 2}
            ]) {
                await page.evaluate(variant => {
                    const root = angular.element(document.body).scope();
                    root.$apply(() => Object.assign(root.settings, {fairsEnabled: variant.enabled,
                        campaignsEnabled: variant.enabled, fairNavigationVisible: !!variant.navigation,
                        isAdmin: !!variant.admin, isFairPlay: !!variant.play, isFairGift: !!variant.gift,
                        isEducationManagerment: !!variant.education, isStudentManagerment: !!variant.studentManagement,
                        tnttDocumentAccess: !!variant.documentAccess}));
                }, variant);
                assert.equal(await page.locator('.fair-nav').count(), variant.visible ? 1 : 0, 'fair menu respects domain and role: ' + JSON.stringify(variant));
                assert.equal(await page.locator('.server-restart-action').count(), variant.admin ? 2 : 0);
                const links = await page.locator('.tntt-documents-nav .dropdown-menu a').evaluateAll(links =>
                    links.map(link => [link.textContent.trim(), link.getAttribute('href')]));
                assert.deepEqual(links, [['Tài liệu', '/tai-lieu'], ['Mặt hàng hội chợ', '/hoi-cho/quan-tri']].slice(0, variant.documents));
                assert.equal(await page.locator('.navbar-nav > li:not(.tntt-documents-nav) .dropdown-menu a')
                    .filter({hasText: 'Mặt hàng hội chợ'}).count(), 0);
            }
        }
        assert.equal(await page.locator('.learning-nav-brand--ielts .learning-brand-text').isVisible(),
            viewport.width < 768 || viewport.width > 1535, 'tablet and small laptop keep the logo without the brand text');
        assert.equal(await page.locator('.learning-nav-brand--ielts .learning-brand-icon').isVisible(), true);
        assert.equal((await page.locator('.battle-modes-nav > a').textContent()).trim(), 'BATTLE');
        assert.equal((await page.locator('.test-room-nav > a').textContent()).trim(), 'TEST');
        assert.equal(await page.locator('.global-theme-toggle-label').count(), 0, 'Setup label is removed');
        assert.equal(await page.locator('.learning-login-nav a[href="product"]').count(), 0, 'IELTS sales entry is absent');
        const collapse = page.locator('#bs-example-navbar-collapse-1');
        if (viewport.width < 768) {
            assert.equal(await collapse.isVisible(), false, 'mobile menu starts collapsed');
            const geometry = await page.locator('.navbar-toggle').boundingBox();
            const nav = await page.locator('.learning-login-nav').boundingBox();
            assert.ok(geometry.x >= nav.x && geometry.x + geometry.width <= nav.x + nav.width + 1, 'hamburger stays inside navbar');
            await page.locator('.navbar-toggle').click();
            await page.waitForFunction(() => document.querySelector('#bs-example-navbar-collapse-1').classList.contains('in') && !document.querySelector('#bs-example-navbar-collapse-1').classList.contains('collapsing'));
        }
        if (viewport.width === 390 || viewport.width === 1920) {
            await page.evaluate(() => {
                const root = angular.element(document.body).scope();
                root.$apply(() => { root.settings.salesEnabled = true; });
            });
            const flower = page.locator('.flower-nav');
            assert.equal(await flower.evaluate(item => item.previousElementSibling.querySelector('a').getAttribute('href')), 'product');
            await flower.locator(':scope > a').click();
            assert.deepEqual(await flower.locator('.dropdown-menu a:visible').evaluateAll(links =>
                links.map(link => link.getAttribute('href'))), ['campaigns', '/campaign/advent2026/guide.html']);
            await flower.locator(':scope > a').click();
            await page.evaluate(() => {
                const root = angular.element(document.body).scope();
                root.$apply(() => { root.settings.salesEnabled = false; });
            });
        }
        await page.locator('.global-theme-toggle').click();
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains('global-dark-mode')), true, 'unlabelled theme control still enables dark mode');
        await page.locator('.global-theme-toggle').click();
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains('global-dark-mode')), false, 'theme control can return to light mode');
        const inspectGeometry = () => page.evaluate(() => {
            const rect = element => { const r = element.getBoundingClientRect(); return {left: r.left, right: r.right, top: r.top, bottom: r.bottom}; };
            return {
                header: rect(document.querySelector('.page-header')),
                navbar: rect(document.querySelector('.learning-login-nav')),
                content: rect(document.querySelector('#content-probe')),
                items: [...document.querySelectorAll('.learning-login-nav .navbar-nav > li > a')].filter(a => a.getClientRects().length).map(rect),
                scrollWidth: document.documentElement.scrollWidth,
                width: innerWidth,
                headerLayer: getComputedStyle(document.querySelector('.page-header')).zIndex
            };
        });
        for (const dark of [false, true]) {
            await page.evaluate(dark => document.documentElement.classList.toggle('global-dark-mode', dark), dark);
            const geometry = await inspectGeometry();
            assert.ok(geometry.header.bottom >= geometry.navbar.bottom - 1, 'header contains every navigation row');
            assert.ok(geometry.content.top >= geometry.navbar.bottom - 1, 'content begins after navigation');
            assert.ok(geometry.scrollWidth <= geometry.width, 'no page overflow');
            assert.ok(Number(geometry.headerLayer) < 1040, 'header remains below modal backdrop');
            for (const item of geometry.items) {
                assert.ok(item.left >= geometry.navbar.left - 1 && item.right <= geometry.navbar.right + 1, 'navigation item fits navbar');
                assert.ok(item.bottom <= geometry.navbar.bottom + 1, 'navigation item contributes to header height');
            }
            for (const item of await page.locator('.learning-login-nav .navbar-nav > li:has(> .dropdown-menu)').all()) {
                await item.locator(':scope > a').click();
                const menu = item.locator(':scope > .dropdown-menu');
                assert.equal(await menu.isVisible(), true, 'navigation dropdown opens');
                const bounds = await menu.boundingBox();
                assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1, 'navigation dropdown fits viewport');
                const action = menu.locator(':scope > li > a').first();
                await action.scrollIntoViewIfNeeded();
                assert.equal(await action.evaluate(element => {
                    const r = element.getBoundingClientRect();
                    return element.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
                }), true, 'dropdown action is not covered by page content');
                await item.locator(':scope > a').click();
            }
            await page.locator('.user-dropdown-mobile > a').click();
            assert.equal(await page.locator('.user-dropdown-menu').isVisible(), true);
            const account = await page.locator('.user-dropdown-menu').boundingBox();
            assert.ok(account.x >= 0 && account.x + account.width <= viewport.width + 1, 'account dropdown fits viewport');
            const logout = page.locator('.user-dropdown-menu > li:last-child > a');
            await logout.scrollIntoViewIfNeeded();
            assert.equal(await logout.evaluate(element => {
                const r = element.getBoundingClientRect();
                return element.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
            }), true, 'account action is not covered by page content');
            await page.locator('.user-dropdown-mobile > a').click();
        }
        if (viewport.width === 1920 || viewport.width === 390) {
            const system = page.locator('.learning-login-nav .navbar-nav > li').filter({hasText: 'System'});
            const toggle = system.locator(':scope > a');
            const actions = system.locator('.server-restart-action a');
            await toggle.click();
            assert.equal(await actions.count(), 2);
            assert.match(await actions.first().innerText(), /Reset server/i);
            assert.match(await actions.last().innerText(), /Reset SQL Server/i);
            if (viewport.width === 390) {
                assert.equal(await actions.last().getAttribute('aria-disabled'), 'true');
                await actions.last().dispatchEvent('click');
                assert.deepEqual(restartRequests, []);
            } else {
                const prompts = [];
                page.on('dialog', async dialog => {
                    prompts.push(dialog.message());
                    if (prompts.length === 1) { await dialog.dismiss(); }
                    else { await dialog.accept(); }
                });
                await actions.last().click();
                assert.deepEqual(restartRequests, []);
                for (const action of [actions.first(), actions.last()]) {
                    await toggle.click();
                    await Promise.all([page.waitForResponse(response => response.request().method() === 'POST'), action.click()]);
                }
                assert.match(prompts[1], /dịch vụ ứng dụng/);
                assert.match(prompts[2], /SQL Server/);
                assert.deepEqual(restartRequests, [
                    ['/api/system/server-restart', {confirmed: true}],
                    ['/api/system/server-restart/sql', {confirmed: true}]
                ]);
            }
        }
        if (viewport.width === 1180) {
            const system = page.locator('.learning-login-nav .navbar-nav > li').filter({hasText: 'System'});
            await system.locator(':scope > a').click();
            for (const width of [1024, 1366, 768]) {
                await page.setViewportSize({width, height: 820});
                await page.evaluate(() => new Promise(requestAnimationFrame));
                const bounds = await system.locator(':scope > .dropdown-menu').boundingBox();
                assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1, 'open dropdown is repositioned after rotation');
            }
            await page.setViewportSize({width: 390, height: 844});
            await page.locator('.navbar-toggle').click();
            await page.waitForFunction(() => document.querySelector('#bs-example-navbar-collapse-1').classList.contains('in') && !document.querySelector('#bs-example-navbar-collapse-1').classList.contains('collapsing'));
            await system.locator(':scope > a').click();
            assert.deepEqual(await system.locator(':scope > .dropdown-menu').evaluate(menu => ({position: getComputedStyle(menu).position, transform: getComputedStyle(menu).transform})), {position: 'static', transform: 'none'}, 'phone dropdown returns to normal flow after rotation');
            await page.setViewportSize(viewport);
            await page.evaluate(() => new Promise(requestAnimationFrame));
            const bounds = await system.locator(':scope > .dropdown-menu').boundingBox();
            assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width + 1, 'dropdown fits again when returning to tablet width');
            await system.locator(':scope > a').click();
        }
        if (viewport.width < 768) {
            await page.locator('.navbar-toggle').click();
            await page.waitForFunction(() => !document.querySelector('#bs-example-navbar-collapse-1').classList.contains('in') && !document.querySelector('#bs-example-navbar-collapse-1').classList.contains('collapsing'));
            assert.equal(await collapse.isVisible(), false, 'mobile menu can close again');
            const geometry = await inspectGeometry();
            assert.ok(geometry.content.top >= geometry.navbar.bottom - 1, 'collapsed header still reserves its height');
        }
        if (viewport.width === 1920) {
            const dashboard = fs.readFileSync(path.join(app, 'dashboards/views/general-alt.html'), 'utf8');
            const salesTile = dashboard.match(/<!-- BÁN HÀNG -->([\s\S]*?)<!-- LỚP NHÀ THỜ -->/)[1];
            await page.evaluate(template => {
                const host = document.createElement('div');
                document.body.appendChild(host);
                const injector = angular.element(document.body).injector();
                window.salesTileScope = angular.element(document.body).scope().$new();
                salesTileScope.vm = {};
                angular.element(host).append(injector.get('$compile')(template)(salesTileScope));
            }, salesTile);
            for (const variant of [
                {enabled: false, admin: true, staff: true, manager: true, menu: false, tile: false},
                {enabled: true, admin: true, menu: true, tile: true},
                {enabled: true, staff: true, menu: true, tile: true},
                {enabled: true, manager: true, menu: false, tile: true},
                {enabled: true, menu: false, tile: false}
            ]) {
                await page.evaluate(variant => salesTileScope.$apply(() => {
                    Object.assign(salesTileScope.settings, {salesEnabled: variant.enabled, isAdmin: !!variant.admin, isStaff: !!variant.staff});
                    Object.assign(salesTileScope.vm, {isRoleAdmin: !!variant.admin, isRoleStaff: !!variant.staff, isRoleStaffManagement: !!variant.manager});
                }), variant);
                assert.equal(await page.locator('.learning-login-nav a[href="product"]').count(), variant.menu ? 1 : 0, JSON.stringify(variant));
                assert.equal(await page.locator('.learning-tile-shop').count(), variant.tile ? 1 : 0, JSON.stringify(variant));
            }
        }
        await page.evaluate(() => {
            const header = document.querySelector('.page-wrapper-top');
            angular.element(header).scope().$destroy();
            document.querySelector('.user-dropdown-mobile').classList.add('open');
            document.querySelector('.user-dropdown-menu').style.setProperty('--header-dropdown-shift', '7px');
            dispatchEvent(new Event('resize'));
        });
        assert.equal(await page.locator('.user-dropdown-menu').evaluate(menu => menu.style.getPropertyValue('--header-dropdown-shift')), '7px', 'destroying the header removes its resize listener');
        assert.deepEqual(errors, [], 'real ng-include header handles viewport events without uncaught errors');
        assert.deepEqual(await page.evaluate(() => headerErrors), [], 'destroying the included header does not raise an Angular error');
    } finally {
        await browser.close();
    }
});
