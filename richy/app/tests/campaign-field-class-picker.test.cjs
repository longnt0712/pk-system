const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {chromium} = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const app = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(app, file), 'utf8');
const pdfLibrary = 'assets/vendor/pdf-lib/pdf-lib.min.js';

test('Hoa thiêng uses the real class tree with public filtering on desktop and mobile', {timeout: 60000}, async () => {
    const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(fs.existsSync);
    const browser = await chromium.launch({headless: true, executablePath: chrome});
    const classes = [{id: 10, name: 'Ấu Nhi', code: 'AN', schoolId: 2, parentId: null},
        {id: 11, name: 'Lucia - Vâng Lời', code: 'LC', schoolId: 2, parentId: 10},
        {id: 20, name: 'Ca đoàn', code: 'CD', schoolId: 2, parentId: null}];
    const an = {id: 1, saintName: 'Đa Minh', fullName: 'Em An'};
    const binh = {id: 2, saintName: 'Anna', fullName: 'Em Bình'};
    const css = ['assets/css/external/bootstrap.min.css', 'assets/css/external/font-awesome.min.css',
        'common/class-tree-picker.css', 'campaign/campaign.css', 'campaign/field.css'].map(read).join('\n');
    try {
        for (const {width, advent, manager = false} of [{width: 1366}, {width: 390}, {width: 390, advent: true},
            {width: 1366, advent: true, manager: true}]) {
            const page = await browser.newPage({viewport: {width, height: 850}});
            const requests = [], sheetWeeks = [], galleryReads = [], classStatisticsWeeks = [], errors = [];
            let classReads = 0, statisticsReads = 0;
            page.on('pageerror', error => errors.push(error.message));
            await page.route('**/*', route => {
                const request = route.request(), url = new URL(request.url());
                assert.equal(request.method(), 'GET', 'Fixture must never write data');
                if (url.pathname.startsWith('/service/')) {
                    assert.equal(request.headers().authorization, undefined);
                    let result;
                    if (url.pathname.startsWith('/service/public/campaigns/by-code/')) {
                        const campaign = advent
                            ? {name: 'Hoa Thiêng Mùa Vọng – Giáng Sinh 2026', startDate: '2026-11-29', endDate: '2027-01-03'}
                            : {name: 'Cùng Mẹ, em yêu mến Chúa', startDate: '2026-10-01', endDate: '2026-10-31'};
                        result = {...campaign, id: 5, shareCode: 'c'.repeat(32), flowerItems: [{itemKey: 'p', name: 'Tham dự Thánh lễ'}]};
                        if (advent) {
                            result.flowerItems.push(...['Cầu nguyện', 'Hy sinh', 'Làm tông đồ'].map((name, index) => ({itemKey: 'p' + index, name})));
                        }
                    } else if (url.pathname === '/service/public/campaigns/5/field/classes') {
                        classReads++; result = classes;
                    } else if (url.pathname === '/service/' + (manager ? 'api' : 'public') + '/campaigns/5/field') {
                        requests.push(Object.fromEntries(url.searchParams));
                        const colors = [{date: '2026-11-29', itemKey: 'advent-weekly-prayer', paintColor: '#81D4FA'}];
                        result = {gardens: advent ? [{id: 1, fullName: 'Em An', completedCount: 2, classes: ['Ấu Nhi'], colors}] : [], hasMore: false};
                    } else if (manager && url.pathname === '/service/api/campaigns/5/field/participants/1/sheet') {
                        const week = url.searchParams.get('week');
                        sheetWeeks.push(week);
                        result = week === '1' ? {week: 1, weekCount: 5, dates: ['2026-12-06', '2026-12-07'], checks: [], prayerWritten: false}
                            : {week: 0, weekCount: 5, dates: ['2026-11-29', '2026-11-30'], checks: [{date: '2026-11-29', itemKey: 'p'}], prayerWritten: true};
                    } else if (manager && url.pathname === '/service/api/campaigns/5/field/sheets/statistics') {
                        statisticsReads++;
                        assert.equal(url.search, '');
                        result = {
                            weeks: [{week: 0, dates: ['2026-11-29', '2026-12-05']}, {week: 1, dates: ['2026-12-06', '2026-12-12']}],
                            classes: [{id: 10, name: 'Ấu Nhi', counts: [2, 1]}, {id: 11, name: 'Lucia - Vâng Lời', counts: [1, 0]},
                                {id: 20, name: 'Ca đoàn', counts: [0, 0]}]
                        };
                    } else if (manager && url.pathname === '/service/api/campaigns/5/field/sheets/statistics/campaign') {
                        assert.equal(url.search, '');
                        result = {
                            startDate: '2026-11-29', endDate: '2027-01-02', totals: {completed: 2, pending: 3},
                            classes: [{id: 10, name: 'Ấu Nhi', completed: 2, pending: 3, participants: [an, binh]},
                                {id: 11, name: 'Lucia - Vâng Lời', completed: 1, pending: 0, participants: [binh]},
                                {id: 20, name: 'Ca đoàn', completed: 0, pending: 0, participants: []}]
                        };
                    } else if (manager && url.pathname === '/service/api/campaigns/5/field/sheets/statistics/participants') {
                        const week = url.searchParams.get('week');
                        classStatisticsWeeks.push(week);
                        result = {
                            week: Number(week),
                            classes: [
                                {id: 10, name: 'Ấu Nhi', participants: week === '0' ? [an, binh] : [an]},
                                {id: 11, name: 'Lucia - Vâng Lời', participants: week === '0' ? [binh] : []},
                                {id: 20, name: 'Ca đoàn', participants: []}
                            ]
                        };
                    } else if (manager && url.pathname === '/service/api/campaigns/5/field/sheets') {
                        const week = url.searchParams.get('week'), afterId = url.searchParams.get('afterId');
                        const classIds = url.searchParams.getAll('classIds');
                        const filtered = classIds.length > 0;
                        galleryReads.push([week, afterId, classIds]);
                        if (url.searchParams.get('size') === '12') { assert.equal(url.searchParams.has('q'), false); }
                        const firstWeek = week !== '1';
                        const dates = ['29', '30'].map(day => '2026-11-' + day).concat(['01', '02', '03', '04', '05'].map(day => '2026-12-' + day));
                        const students = afterId || filtered ? [{id: 2, fullName: 'Em Bình', primaryClassName: 'Ấu Nhi', classes: ['Ấu Nhi', 'Lucia - Vâng Lời', 'Ca đoàn'], checks: [], prayerText: 'Lạy Chúa, xin giúp con sống yêu thương.'}]
                            : [{id: 1, fullName: 'Em An', primaryClassName: 'Ấu Nhi', classes: ['Ấu Nhi'], checks: [{date: dates[0], itemKey: 'p'}]}];
                        result = firstWeek ? {week: 0, total: afterId ? null : filtered ? 1 : 2, dates, sheets: students, nextAfterId: afterId || filtered ? null : 1}
                            : {week: 1, total: 0, dates: ['2026-12-06', '2026-12-12'], sheets: [], nextAfterId: null};
                    } else { throw Error('Unexpected API ' + url.pathname); }
                    return route.fulfill({contentType: 'application/json', body: JSON.stringify(result)});
                }
                const local = path.join(app, url.pathname.startsWith('/fonts/') ? 'assets' + url.pathname : url.pathname.replace(/^\//, ''));
                return fs.existsSync(local) && fs.statSync(local).isFile() ? route.fulfill({path: local}) :
                    route.fulfill({contentType: 'text/html', body: '<html></html>'});
            });
            await page.goto('http://flower-picker.test');
            await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + css +
                '</style></head><body><div ng-controller="CampaignFieldController as vm">' + read('campaign/views/field.html') + '</div></body></html>');
            for (const file of ['angular.min.js', 'ui-bootstrap-tpls.min.js']) {
                await page.addScriptTag({path: path.join(app, 'assets/scripts/external', file)});
            }
            await page.evaluate(manager => {
                window.APP_VERSION = 'test';
                angular.module('Hrm.Common', []);
                angular.module('Hrm.Campaign', ['Hrm.Common', 'ui.bootstrap'])
                    .value('settings', {campaignsEnabled: true, permissionsLoaded: true, isStudentManagerment: manager, api: {baseUrl: '/service/'}})
                    .value('AuthSession', {hasCredentials: () => manager})
                    .value('$ocLazyLoad', {load: url => new Promise((resolve, reject) => {
                        const script = document.createElement('script');
                        script.src = url; script.onload = resolve; script.onerror = reject; document.head.appendChild(script);
                    })})
                    .value('$state', {go() {}}).value('$stateParams', {campaignCode: 'c'.repeat(32)});
            }, manager);
            for (const file of ['common/directives/ClassTreePicker.js', 'campaign/business/CampaignService.js',
                'campaign/advent2026/AdventCampaign2026.js', 'campaign/advent2026/AdventPaper.js',
                'campaign/advent2026/AdventSheetPdf.js', 'campaign/rosary2026/FlowerGarden2026.js',
                'campaign/rosary2026/GardenImageExport.js', 'campaign/controllers/CampaignFieldController.js']) {
                await page.addScriptTag({path: path.join(app, file)});
            }
            if (manager && process.env.PK_FIELD_PDF_HTML2CANVAS) {
                await page.addScriptTag({path: process.env.PK_FIELD_PDF_HTML2CANVAS});
            } else if (manager) {
                await page.evaluate(() => {
                    window.html2canvas = paper => {
                        if (!paper.querySelector('.campaign-advent-name > span').textContent) { throw new Error('Paper was not filled'); }
                        if (paper.querySelector('.campaign-advent-class > span').textContent !== 'Ấu Nhi') { throw new Error('PDF must show only the main class'); }
                        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
                        return Promise.resolve(canvas);
                    };
                });
            }
            await page.evaluate(() => angular.bootstrap(document.body, ['Hrm.Campaign']));
            await page.waitForFunction(() => {
                const scope = angular.element(document.querySelector('class-tree-picker')).isolateScope();
                return scope && scope.picker.classes.length === 3;
            });
            assert.equal(requests.length, 1); assert.equal(classReads, 1);
            if (advent) {
                const allSheets = page.getByRole('button', {name: 'Xem tất cả phiếu Hoa Thiêng'});
                assert.equal(await allSheets.count(), manager ? 1 : 0);
                if (manager) {
                    await allSheets.click();
                    const gallery = page.getByRole('dialog', {name: 'Phiếu Hoa Thiêng', exact: true});
                    const columns = () => gallery.locator('.field-weekly-grid').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
                    assert.equal(await columns(), 4);
                    await page.setViewportSize({width: 390, height: 850});
                    assert.equal(await columns(), 1);
                    await page.setViewportSize({width, height: 850});
                    const paper = gallery.getByRole('article', {name: 'Phiếu Hoa Thiêng của Em An'});
                    await paper.locator('.campaign-advent-name').getByText('Em An').waitFor();
                    assert.match(await paper.getByRole('img', {name: /Phiếu tuần 1/}).getAttribute('src'), /tuan-1\.webp$/);
                    const mass = paper.getByRole('checkbox', {name: 'Tham dự Thánh lễ ngày 29/11/2026'});
                    assert.equal(await mass.isChecked(), true);
                    assert.equal(await mass.isDisabled(), true);
                    assert.equal(await paper.getByRole('checkbox').count(), 28);
                    await gallery.getByText('2 phiếu', {exact: true}).waitFor();
                    await gallery.getByRole('button', {name: 'Xem thêm phiếu'}).click();
                    const binh = gallery.getByRole('article', {name: 'Phiếu Hoa Thiêng của Em Bình'});
                    await binh.getByText('Lạy Chúa, xin giúp con sống yêu thương.', {exact: true}).waitFor();
                    assert.equal(await gallery.getByText('2 phiếu', {exact: true}).count(), 1);
                    const weeklyClass = gallery.getByRole('button', {name: 'Chọn lớp để lọc phiếu Hoa Thiêng'});
                    await weeklyClass.click();
                    const picker = page.locator('.class-tree-dialog');
                    await picker.getByRole('searchbox', {name: 'Tìm lớp hoặc đội'}).fill('vang loi');
                    await picker.locator('.class-tree-option').filter({hasText: 'Lucia'}).click();
                    await picker.getByRole('searchbox', {name: 'Tìm lớp hoặc đội'}).fill('ca doan');
                    await picker.locator('.class-tree-option').filter({hasText: 'Ca đoàn'}).click();
                    await picker.getByRole('button', {name: 'Áp dụng'}).click();
                    await picker.waitFor({state: 'detached'});
                    await gallery.getByText('1 phiếu', {exact: true}).waitFor();
                    assert.equal(await paper.count(), 0);
                    assert.equal(await binh.locator('.campaign-advent-class > span').textContent(), 'Ấu Nhi');
                    assert.match(await weeklyClass.innerText(), /Ấu Nhi.*Lucia.*Ca đoàn/);
                    await gallery.getByRole('button', {name: 'Thống kê', exact: true}).click();
                    const stats = gallery.getByRole('region', {name: /Bảng số em/});
                    await stats.getByRole('columnheader', {name: /Tuần 1/}).waitFor();
                    assert.equal(await stats.getByRole('columnheader', {name: /Tuần 2/}).count(), 1);
                    assert.equal(await stats.getByRole('row', {name: /Lucia/}).count(), 0);
                    await stats.getByRole('button', {name: 'Ấu Nhi', exact: true}).click();
                    assert.deepEqual(await stats.getByRole('row', {name: /Lucia/}).getByRole('cell').allTextContents(), ['1', '0']);
                    assert.equal(statisticsReads, 1);
                    await page.setViewportSize({width: 390, height: 850});
                    assert.ok(await stats.evaluate(element => element.scrollWidth > element.clientWidth));
                    await gallery.getByRole('button', {name: 'Thống kê theo lớp', exact: true}).click();
                    const classStats = gallery.getByRole('region', {name: 'Danh sách các em đã làm theo lớp'});
                    const weeklyRoot = classStats.getByRole('button', {name: 'Ấu Nhi', exact: true});
                    const weeklyTeam = classStats.getByRole('row', {name: /Lucia/});
                    const rootMembers = classStats.getByRole('list', {name: 'Các em đã làm trong Ấu Nhi', exact: true});
                    const teamMembers = classStats.getByRole('list', {name: 'Các em đã làm trong Lucia - Vâng Lời', exact: true});
                    await weeklyRoot.waitFor();
                    assert.equal(await weeklyRoot.getAttribute('aria-expanded'), 'false');
                    assert.equal(await classStats.getByRole('row', {name: /Ca đoàn/}).count(), 1);
                    assert.equal(await weeklyTeam.count(), 0);
                    assert.equal(await classStats.getByRole('listitem').count(), 0);
                    await weeklyRoot.press('Enter');
                    assert.equal(await weeklyRoot.getAttribute('aria-expanded'), 'true');
                    assert.deepEqual(await rootMembers.getByRole('listitem').allTextContents(), ['Đa Minh Em An', 'Anna Em Bình']);
                    await weeklyTeam.getByRole('button', {name: 'Lucia - Vâng Lời'}).click();
                    assert.deepEqual(await teamMembers.getByRole('listitem').allTextContents(), ['Anna Em Bình']);
                    await weeklyRoot.click();
                    assert.equal(await weeklyTeam.count(), 0);
                    assert.equal(await classStats.getByRole('listitem').count(), 0);
                    assert.ok(await classStats.evaluate(element => element.scrollWidth <= element.clientWidth));
                    const weekTwo = classStats.getByRole('button', {name: 'Tuần 2', exact: true});
                    await weekTwo.click();
                    await weeklyRoot.waitFor();
                    assert.equal(await weekTwo.getAttribute('aria-pressed'), 'true');
                    assert.equal(await weeklyTeam.count(), 0);
                    await weeklyRoot.click();
                    assert.deepEqual(await rootMembers.getByRole('listitem').allTextContents(), ['Đa Minh Em An']);
                    assert.deepEqual(await weeklyTeam.getByRole('cell').allTextContents(), ['0']);
                    assert.deepEqual(classStatisticsWeeks, ['0', '1']);
                    await classStats.getByRole('button', {name: 'Cả chiến dịch'}).click();
                    const campaignStats = gallery.getByRole('region', {name: 'Tiến độ cả chiến dịch', exact: true});
                    const campaignTable = campaignStats.getByRole('table', {name: 'Tiến độ cả chiến dịch theo lớp'});
                    await campaignTable.waitFor();
                    assert.deepEqual(await campaignStats.locator('dt').allTextContents(), ['Đã làm', 'Chưa làm']);
                    assert.deepEqual(await campaignStats.locator('dd').allTextContents(), ['2 em', '3 em']);
                    const campaignTeam = campaignTable.getByRole('row', {name: /Lucia/});
                    assert.equal(await campaignTeam.count(), 0);
                    assert.equal(await campaignTable.getByRole('listitem').count(), 0);
                    await campaignTable.getByRole('button', {name: 'Ấu Nhi', exact: true}).click();
                    assert.deepEqual(await campaignTeam.getByRole('cell').allTextContents(), ['1', '0']);
                    assert.deepEqual(await campaignTable.getByRole('list', {name: 'Các em đã làm trong Ấu Nhi', exact: true})
                        .getByRole('listitem').allTextContents(), ['Đa Minh Em An', 'Anna Em Bình']);
                    await campaignTeam.getByRole('button', {name: 'Lucia - Vâng Lời'}).click();
                    assert.deepEqual(await campaignTable.getByRole('list', {name: 'Các em đã làm trong Lucia - Vâng Lời', exact: true})
                        .getByRole('listitem').allTextContents(), ['Anna Em Bình']);
                    assert.equal(await campaignStats.getByRole('button', {name: 'Cả chiến dịch'}).getAttribute('aria-pressed'), 'true');
                    assert.ok(await campaignStats.evaluate(element => element.scrollWidth <= element.clientWidth));
                    await page.setViewportSize({width, height: 850});
                    await gallery.getByRole('button', {name: 'Xem phiếu', exact: true}).click();
                    assert.match(await weeklyClass.innerText(), /Lucia/);
                    await binh.waitFor();
                    assert.equal(await gallery.getByRole('button', {name: 'Tuần 1', exact: true}).getAttribute('aria-pressed'), 'true');
                    const [download] = await Promise.all([
                        Promise.race([
                            page.waitForEvent('download', {timeout: 20000}).catch(async error => {
                                throw new Error(error.message + '\n' + await gallery.locator('.field-weekly-toolbar').innerText());
                            }),
                            gallery.locator('.field-error').waitFor({timeout: 22000}).then(async () => {
                                throw new Error(await gallery.locator('.field-error').innerText());
                            })
                        ]),
                        gallery.getByRole('button', {name: 'Xuất PDF tuần này'}).click()
                    ]);
                    assert.equal(download.suggestedFilename(), 'Hoa-Thieng-Sao-Belem-Tuan-01.pdf');
                    const {PDFDocument} = require(path.join(app, pdfLibrary));
                    const pdf = await PDFDocument.load(fs.readFileSync(await download.path()));
                    assert.equal(pdf.getPageCount(), 2, 'Export includes all classes and pages in the selected week');
                    assert.ok(pdf.getPages().every(page => page.getWidth() > page.getHeight()));
                    await gallery.getByText('Đã xuất 2 phiếu.').waitFor();
                    if (process.env.PK_FIELD_PDF_OUTPUT) { await download.saveAs(process.env.PK_FIELD_PDF_OUTPUT); }
                    await gallery.getByRole('button', {name: 'Tuần 2', exact: true}).click();
                    await gallery.getByText('0 phiếu', {exact: true}).waitFor();
                    assert.equal(await gallery.getByRole('article').count(), 0);
                    assert.match(await weeklyClass.innerText(), /Lucia/);
                    assert.deepEqual(galleryReads, [[null, null, []], ['0', '1', []], ['0', null, ['11', '20']], ['0', null, []], ['0', '1', []], ['1', null, ['11', '20']]]);
                    await gallery.getByRole('button', {name: 'Về cánh đồng hoa'}).click();
                    await page.evaluate(() => {
                        const injector = angular.element(document.body).injector();
                        const scope = injector.get('$rootScope').$new();
                        const editor = scope.editor = {
                            studentMode: true, campaign: {id: 5}, student: {fullName: 'Em An', primaryClassName: 'Ấu Nhi', classes: ['Ấu Nhi', 'Ca đoàn']},
                            adventWeek: window.AdventCampaign2026.weeks[0], weekIndex: 0, adventItems: [{itemKey: 'p', name: 'Tham dự Thánh lễ'}],
                            weekDays: [{date: '2026-11-29'}], checks: {}, pendingChecks: {}, weeklyPrayer: {text: ''},
                            isDayLocked: () => false, canEditWeeklyPrayer: () => true, formatDate: () => '29/11/2026',
                            toggleFlower: () => { editor.saved = true; }
                        };
                        const element = angular.element('<campaign-advent-paper id="editable-paper" model="editor"></campaign-advent-paper>');
                        angular.element(document.querySelector('.field-shell')).append(element);
                        scope.$apply(() => injector.get('$compile')(element)(scope));
                    });
                    const editable = page.locator('#editable-paper');
                    await editable.getByRole('checkbox').waitFor({state: 'attached'});
                    assert.equal(await editable.locator('.campaign-advent-class > span').textContent(), 'Ấu Nhi');
                    const saved = await editable.evaluate(element => {
                        const checkbox = element.querySelector('input');
                        checkbox.click();
                        return angular.element(element).isolateScope().vm.saved;
                    });
                    assert.equal(saved, true, 'The shared template still allows normal student check changes');
                }
                const card = page.locator('.field-garden-card');
                assert.equal(await page.getByRole('heading', {name: 'Cánh đồng hoa Sao Bêlem'}).count(), 1);
                assert.match(await card.innerText(), /2 lượt tích\s+1 cánh đã tô/);
                assert.equal(await card.locator('.field-art-advent svg path[fill="#81D4FA"]').count(), 1);
                assert.equal(await card.locator('img[src*="vuon-hoa-phung-khoang-background"]').count(), 0);
                await card.getByRole('button', {name: 'Xem lớn vườn hoa của Em An'}).click();
                const gardenDialog = page.getByRole('dialog', {name: 'Em An'});
                assert.equal(await gardenDialog.locator('.field-art-advent svg path[fill="#81D4FA"]').count(), 1);
                assert.equal(await gardenDialog.getByRole('button', {name: 'Xem phiếu Hoa Thiêng'}).count(), manager ? 1 : 0);
                if (manager) {
                    assert.deepEqual(sheetWeeks, []);
                    await gardenDialog.getByRole('button', {name: 'Xem phiếu Hoa Thiêng'}).click();
                    await gardenDialog.getByRole('table').waitFor();
                    assert.match(await gardenDialog.getByRole('table').innerText(), /Tham dự Thánh lễ\s+✓/);
                    assert.match(await gardenDialog.innerText(), /Lời nguyện tuần này · Đã viết/);
                    await gardenDialog.getByRole('button', {name: 'Tuần sau →'}).click();
                    await gardenDialog.getByText('Tuần 2 / 5').waitFor();
                    await gardenDialog.getByText('Chưa viết', {exact: false}).waitFor();
                    assert.deepEqual(sheetWeeks, [null, '1']);
                    await gardenDialog.getByRole('button', {name: 'Về vườn hoa'}).click();
                    assert.equal(await gardenDialog.locator('.field-art-advent svg path[fill="#81D4FA"]').count(), 1);
                }
                await gardenDialog.getByRole('button', {name: 'Đóng'}).click();
                const cardSheet = card.getByRole('button', {name: 'Xem phiếu Hoa Thiêng của Em An'});
                assert.equal(await cardSheet.count(), manager ? 1 : 0);
                if (manager) {
                    await cardSheet.click();
                    await gardenDialog.getByRole('table').waitFor();
                    await gardenDialog.getByRole('button', {name: 'Đóng'}).click();
                    assert.deepEqual(sheetWeeks, [null, '1', null]);
                }
            }
            const trigger = page.getByRole('button', {name: 'Chọn lớp để lọc Hoa thiêng', exact: true});
            const dialog = page.locator('.class-tree-dialog');
            await trigger.click();
            await page.waitForFunction(() => {
                const modal = document.querySelector('.class-tree-picker-window');
                if (!modal || getComputedStyle(modal).opacity !== '1') { return false; }
                return new DOMMatrix(getComputedStyle(modal.querySelector('.modal-dialog')).transform).m42 === 0;
            });
            assert.equal(await dialog.locator('.class-tree-row').count(), 2);
            const layout = await page.evaluate(() => {
                const modal = document.querySelector('.class-tree-picker-window'), box = document.querySelector('.class-tree-dialog').getBoundingClientRect();
                return {z: +getComputedStyle(modal).zIndex, fieldZ: +getComputedStyle(document.querySelector('.campaign-field-page')).zIndex,
                    left: box.left, right: box.right, width: innerWidth};
            });
            assert.ok(layout.z > layout.fieldZ); assert.ok(layout.left >= 0 && layout.right <= layout.width);
            await dialog.getByRole('searchbox', {name: 'Tìm lớp hoặc đội'}).fill('vang loi');
            assert.equal(await dialog.locator('.class-tree-row').count(), 2);
            await dialog.locator('.class-tree-option').filter({hasText: 'Lucia'}).click();
            await dialog.waitFor({state: 'detached'});
            await page.waitForFunction(() => !angular.element(document.querySelector('class-tree-picker')).scope().vm.loading);
            assert.equal(requests.length, 2); assert.equal(requests[1].classId, '11'); assert.equal(requests[1].cursor, '');
            assert.match(await trigger.innerText(), /Ấu Nhi.*Lucia/);
            await page.evaluate(() => document.documentElement.classList.add('global-dark-mode'));
            await trigger.click();
            assert.equal(await dialog.locator('.class-tree-row').count(), 2, 'Reopening must reset to parent classes');
            await dialog.locator('.modal-footer').getByRole('button', {name: 'Đóng', exact: true}).click();
            await dialog.waitFor({state: 'detached'});
            assert.equal(requests.length, 2, 'Cancel must preserve the current filter');
            await page.getByRole('button', {name: 'Bỏ lọc lớp', exact: true}).click();
            await page.waitForFunction(() => !angular.element(document.querySelector('class-tree-picker')).scope().vm.loading);
            assert.equal(requests.length, 3); assert.equal(requests[2].classId, undefined);
            assert.equal(classReads, 1); assert.deepEqual(errors, []);
            await page.close();
        }
    } finally { await browser.close(); }
});
