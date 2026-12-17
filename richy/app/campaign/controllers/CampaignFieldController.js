(function () {
    'use strict';
    var app = angular.module('Hrm.Campaign');
    app.controller('CampaignFieldController', ['$scope', '$state', '$stateParams', '$window', '$timeout', 'settings', 'CampaignService', 'AuthSession', 'AdventSheetPdf',
        function ($scope, $state, $stateParams, $window, $timeout, settings, service, auth, sheetPdf) {
            var vm = this, generation = 0, timer, destroyed = false, deniedManaged = false, seen = {};
            var exportGeneration = 0, exporter = $window.GardenImageExport;
            vm.settings = settings;
            vm.gardens = []; vm.classes = []; vm.query = ''; vm.classId = null; vm.hasMore = false;
            if (settings.campaignsEnabled !== true) { $state.go('login', {showHome: true}, {location: 'replace'}); return; }
            vm.canSeeManagers = function () {
                return !destroyed && !deniedManaged && auth.hasCredentials() && settings.permissionsLoaded === true &&
                    (settings.isAdmin === true || settings.isEducationManagerment === true || settings.isStudentManagerment === true);
            };
            vm.canExport = function () { return !destroyed && !deniedManaged && auth.hasCredentials() && settings.permissionsLoaded === true && settings.isAdmin === true; };
            function exportCurrent(request) { return request === exportGeneration && vm.canExport(); }
            function checkExport(request) { if (!exportCurrent(request)) { throw {cancelled: true}; } }
            vm.cancelExport = function () { ++exportGeneration; vm.exportBusy = false; vm.exportingId = null; };
            vm.closeExport = function () { vm.cancelExport(); vm.exportDialog = false; };
            vm.exportImage = function (garden) {
                if (!vm.canExport() || vm.exportBusy || vm.exportingId != null) { return; }
                var request = ++exportGeneration;
                vm.exportingId = garden.id; vm.exportError = '';
                return exporter.create(vm.campaign, garden).then(function (blob) {
                    if (exportCurrent(request)) { exporter.download(blob, exporter.fileName(garden)); }
                }).catch(function (error) { if (exportCurrent(request)) { vm.exportError = error.message || 'Chưa xuất được ảnh. Vui lòng thử lại.'; } })
                    .finally(function () { if (request === exportGeneration) { vm.exportingId = null; $scope.$evalAsync(); } });
            };
            vm.openExport = function () {
                if (!vm.canExport() || !vm.classesLoaded || vm.exportingId != null) { return; }
                vm.exportOptions = vm.classes.map(function (item) { return {id: item.id, name: item.name, selected: true}; });
                vm.exportOptions.push({id: 0, name: 'Chưa xếp lớp', selected: true});
                vm.exportAll = true; vm.exportDialog = true; vm.exportError = ''; vm.exportStatus = ''; vm.exportCount = 0;
            };
            vm.toggleExportAll = function () { vm.exportOptions.forEach(function (item) { item.selected = vm.exportAll; }); };
            vm.exportSelectionChanged = function () { vm.exportAll = vm.exportOptions.every(function (item) { return item.selected; }); };
            vm.hasExportSelection = function () { return (vm.exportOptions || []).some(function (item) { return item.selected; }); };
            vm.exportClasses = function () {
                if (!vm.canExport() || vm.exportBusy || vm.exportingId != null || !vm.exportDialog || !vm.hasExportSelection()) { return; }
                var request = ++exportGeneration, campaign = vm.campaign, zip = exporter.archive(), count = 0;
                var chosen = vm.exportOptions.filter(function (item) { return item.selected; });
                vm.exportBusy = true; vm.exportError = ''; vm.exportCount = 0;
                function status(message) { checkExport(request); vm.exportStatus = message; vm.exportCount = count; $scope.$evalAsync(); }
                function readClass(option) {
                    var cursors = {}, ids = {}, folder = exporter.safeName(option.name) + '-' + option.id;
                    function page(cursor) {
                        checkExport(request); status('Đang tải lớp ' + option.name + '…');
                        return service.fieldExport(campaign.id, {classId: option.id, cursor: cursor, size: 12}).then(function (response) {
                            checkExport(request); var data = response.data, chain = Promise.resolve();
                            (data.gardens || []).forEach(function (garden) {
                                chain = chain.then(function () {
                                    checkExport(request); if (ids[garden.id]) { return; } ids[garden.id] = true;
                                    status('Đang tạo ảnh: ' + garden.fullName + ' · ' + option.name);
                                    return exporter.create(data.campaign || campaign, garden).then(function (blob) {
                                        checkExport(request); return zip.add(folder + '/' + exporter.fileName(garden), blob);
                                    }).then(function () { checkExport(request); count++; vm.exportCount = count; $scope.$evalAsync(); });
                                });
                            });
                            return chain.then(function () {
                                checkExport(request);
                                if (!data.hasMore) { return; }
                                if (!data.nextCursor || cursors[data.nextCursor] || data.nextCursor === cursor || !(data.gardens || []).length) { throw new Error('Phân trang xuất ảnh bị gián đoạn. Vui lòng thử lại.'); }
                                cursors[data.nextCursor] = true; return page(data.nextCursor);
                            });
                        });
                    }
                    return page('');
                }
                var chain = Promise.resolve();
                chosen.forEach(function (option) { chain = chain.then(function () { return readClass(option); }); });
                return chain.then(function () {
                    checkExport(request);
                    if (!count) { throw new Error('Các lớp đã chọn chưa có vườn hoa để xuất.'); }
                    var blob = zip.finish(); checkExport(request);
                    exporter.download(blob, vm.isAdvent ? 'Canh-dong-hoa-Sao-Belem-2026.zip' : 'Canh-dong-hoa-Man-Coi-2026.zip');
                    vm.exportStatus = 'Đã xuất ' + count + ' ảnh trong file ZIP.';
                }).catch(function (error) {
                    if (exportCurrent(request) && !error.cancelled) {
                        vm.exportError = error.message || errorMessage(error); vm.exportStatus = '';
                        if (error.status === 401 || error.status === 403) { loseManagedAccess(); }
                    }
                }).finally(function () { zip = null; if (request === exportGeneration) { vm.exportBusy = false; $scope.$evalAsync(); } });
            };
            function errorMessage(error) { return error.data && error.data.message || 'Chưa tải được cánh đồng hoa. Vui lòng thử lại.'; }
            vm.loadMore = function () {
                if (destroyed || !vm.campaign || vm.loading || !vm.hasMore || vm.exportDialog || vm.weeklySheets) { return; }
                var request = generation, managed = vm.canSeeManagers();
                vm.loading = true; vm.error = '';
                return service.field(vm.campaign.id, {classId: vm.classId || undefined, q: vm.query.trim(), cursor: vm.cursor || '', size: 6}, managed)
                    .then(function (response) {
                        if (destroyed || request !== generation || managed !== vm.canSeeManagers()) { return; }
                        (response.data.gardens || []).forEach(function (garden) {
                            if (!seen[garden.id]) { seen[garden.id] = true; vm.gardens.push(garden); }
                        });
                        vm.hasMore = response.data.hasMore === true && !!response.data.nextCursor;
                        vm.cursor = response.data.nextCursor;
                    }, function (error) {
                        if (destroyed || request !== generation) { return; }
                        if (managed && (error.status === 401 || error.status === 403)) {
                            loseManagedAccess(); return;
                        }
                        vm.error = errorMessage(error);
                    }).finally(function () { if (!destroyed && request === generation) { vm.loading = false; } });
            };
            vm.reload = function () {
                $timeout.cancel(timer); ++generation; seen = {}; vm.gardens = []; vm.closeGarden();
                vm.cursor = ''; vm.hasMore = true; vm.loading = false; vm.error = '';
                return vm.loadMore();
            };
            vm.searchChanged = function () {
                // Invalidate immediately so old search results cannot arrive during debounce.
                $timeout.cancel(timer); ++generation; vm.loading = false; vm.hasMore = false; vm.closeGarden(); vm.gardens = [];
                timer = $timeout(vm.reload, 400);
            };
            vm.closeSheet = function () { vm.sheet = null; };
            vm.openGarden = function (garden) { vm.closeSheet(); vm.selected = garden; };
            vm.closeGarden = function () { vm.closeSheet(); vm.selected = null; };
            vm.loadSheet = function (week) {
                if (!vm.canSeeManagers() || !vm.selected || !vm.campaign) { return; }
                var weekCount = vm.sheet && vm.sheet.weekCount;
                var request = vm.sheet = {week: week, weekCount: weekCount, loading: true};
                return service.fieldSheet(vm.campaign.id, vm.selected.id, week).then(function (response) {
                    if (request !== vm.sheet || !vm.canSeeManagers()) { return; }
                    var data = response.data;
                    request.week = data.week;
                    request.weekCount = data.weekCount;
                    request.days = data.dates.map(function (date) {
                        var weekday = new Date(date + 'T00:00:00Z').getUTCDay();
                        return {date: date, label: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday],
                            shortDate: date.slice(8) + '/' + date.slice(5, 7)};
                    });
                    var checks = Object.create(null);
                    data.checks.forEach(function (check) { checks[check.itemKey + ':' + check.date] = true; });
                    request.rows = vm.campaign.flowerItems.map(function (item) {
                        return {key: item.itemKey, name: item.name, checks: request.days.map(function (day) {
                            return !!checks[item.itemKey + ':' + day.date];
                        })};
                    });
                    request.prayerWritten = data.prayerWritten;
                }, function (error) {
                    if (request !== vm.sheet || !vm.canSeeManagers()) { return; }
                    if (error.status === 401 || error.status === 403) {
                        loseManagedAccess(); return;
                    }
                    request.error = (error.data && error.data.message) || 'Chưa tải được phiếu Hoa Thiêng. Vui lòng thử lại.';
                }).finally(function () { request.loading = false; });
            };
            vm.openSheet = function (garden) {
                if (!vm.canSeeManagers()) { return; }
                vm.openGarden(garden);
                return vm.loadSheet();
            };
            vm.closeWeeklySheets = function () { vm.weeklySheets = null; };
            function formatSheetDate(date) { return date.split('-').reverse().join('/'); }
            function paperModels(data) {
                var days = data.dates.map(function (date) { return {date: date}; });
                return data.sheets.map(function (sheet) {
                    var checks = Object.create(null);
                    sheet.checks.forEach(function (check) { checks[check.itemKey + ':' + check.date] = true; });
                    return {student: sheet, studentMode: true, readOnly: true,
                        adventWeek: vm.adventWeeks[data.week], weekIndex: data.week, weekDays: days,
                        adventItems: vm.adventItems, checks: checks, prayerText: sheet.prayerText,
                        formatDate: formatSheetDate};
                });
            }
            vm.openWeeklySheets = function (week) {
                if (!vm.canSeeManagers() || !vm.adventItems) { return; }
                var previous = vm.weeklySheets;
                vm.weeklySheets = {week: week, papers: [], classIds: previous ? previous.classIds : (vm.classId ? [vm.classId] : []),
                    query: previous ? previous.query : vm.query.trim()};
                return vm.loadWeeklySheets();
            };
            vm.loadWeeklySheets = function () {
                var gallery = vm.weeklySheets;
                if (!gallery || gallery.loading || !vm.canSeeManagers()) { return; }
                gallery.loading = true; gallery.error = '';
                var filters = {week: gallery.week, classIds: gallery.classIds, q: gallery.query, afterId: gallery.afterId, size: 8};
                return service.fieldSheets(vm.campaign.id, filters).then(function (response) {
                    if (gallery !== vm.weeklySheets || !vm.canSeeManagers()) { return; }
                    var data = response.data;
                    gallery.week = data.week;
                    if (data.total != null) { gallery.total = data.total; }
                    gallery.dates = data.dates.map(formatSheetDate);
                    gallery.afterId = data.nextAfterId;
                    gallery.papers = gallery.papers.concat(paperModels(data));
                }, function (error) {
                    if (gallery !== vm.weeklySheets || !vm.canSeeManagers()) { return; }
                    if (error.status === 401 || error.status === 403) { loseManagedAccess(); return; }
                    gallery.error = (error.data && error.data.message) || 'Chưa tải được các phiếu Hoa Thiêng. Vui lòng thử lại.';
                }).finally(function () { gallery.loading = false; });
            };
            function showStatisticsRows(statistics) {
                var rows = [];
                function append(node, depth) {
                    node.indent = Math.min(depth, 4) * 16;
                    node.expanded = !!statistics.expanded[node.row.id];
                    rows.push(node);
                    if (node.expanded) {
                        node.children.forEach(function (child) { append(child, depth + 1); });
                    }
                }
                statistics.roots.forEach(function (node) { append(node, 0); });
                statistics.rows = rows;
            }
            function buildStatisticsTree(statistics) {
                var classes = Object.create(null), byId = Object.create(null);
                vm.classes.forEach(function (item) { classes[item.id] = item; });
                var nodes = statistics.data.classes.map(function (row) {
                    return byId[row.id] = {row: row, children: [], parent: null};
                });
                nodes.forEach(function (node) {
                    var item = classes[node.row.id];
                    var parent = item && byId[item.parentId];
                    if (!parent) { return; }
                    for (var ancestor = parent; ancestor; ancestor = ancestor.parent) {
                        if (ancestor === node) { return; }
                    }
                    node.parent = parent;
                    parent.children.push(node);
                });
                statistics.roots = nodes.filter(function (node) { return !node.parent; });
                showStatisticsRows(statistics);
            }
            vm.toggleStatisticsBranch = function (node) {
                var statistics = vm.weeklySheets.statistics;
                statistics.expanded[node.row.id] = !node.expanded;
                showStatisticsRows(statistics);
            };
            vm.loadStatistics = function (period) {
                var gallery = vm.weeklySheets;
                if (!gallery || !vm.canSeeManagers()) { return; }
                if (gallery.statistics && gallery.statistics.loading && gallery.statistics.period === period) { return; }
                var statistics = gallery.statistics = {loading: true, period: period, expanded: Object.create(null)};
                function current() {
                    return gallery === vm.weeklySheets && statistics === gallery.statistics && vm.canSeeManagers();
                }
                var request;
                if (period === 'campaign') {
                    request = service.fieldCampaignStatistics(vm.campaign.id);
                } else if (period == null) {
                    request = service.fieldSheetStatistics(vm.campaign.id);
                } else {
                    request = service.fieldSheetClassParticipants(vm.campaign.id, period);
                }
                return request.then(function (response) {
                    if (!current()) { return; }
                    statistics.data = response.data;
                    if (vm.classesLoaded) { buildStatisticsTree(statistics); }
                }, function (error) {
                    if (!current()) { return; }
                    if (error.status === 401 || error.status === 403) { loseManagedAccess(); return; }
                    statistics.error = (error.data && error.data.message) || 'Chưa tải được thống kê Hoa Thiêng.';
                }).finally(function () { statistics.loading = false; });
            };
            vm.toggleWeeklyStatistics = function () {
                if (!vm.weeklySheets) { return; }
                if (vm.weeklySheets.statistics) { vm.weeklySheets.statistics = null; return; }
                return vm.loadStatistics();
            };
            vm.cancelWeeklyPdf = function () {
                if (vm.weeklySheets) { vm.weeklySheets.pdf = null; }
            };
            vm.exportWeeklyPdf = function () {
                var gallery = vm.weeklySheets;
                if (!gallery || gallery.week == null || (gallery.pdf && gallery.pdf.busy) || !vm.canSeeManagers()) { return; }
                var week = gallery.week, pdf;
                var status = gallery.pdf = {busy: true, pages: 0};
                function current() { return vm.weeklySheets === gallery && gallery.pdf === status && vm.canSeeManagers(); }
                function checkCurrent() { if (!current()) { throw {cancelled: true}; } }
                function readPage(afterId) {
                    checkCurrent();
                    return service.fieldSheets(vm.campaign.id, {week: week, afterId: afterId, size: 12}).then(function (response) {
                        checkCurrent();
                        var data = response.data;
                        if (data.total != null) { status.total = data.total; }
                        if (data.week !== week || (data.nextAfterId && (data.nextAfterId <= (afterId || 0) || !data.sheets.length))) {
                            throw new Error('Danh sách phiếu theo tuần bị gián đoạn. Vui lòng thử lại.');
                        }
                        if (!data.sheets.length) { return; }
                        var chain = pdf ? Promise.resolve(pdf) : sheetPdf.create(vm.adventWeeks[week]);
                        chain = chain.then(function (file) { pdf = file; checkCurrent(); });
                        paperModels(data).forEach(function (paper) {
                            chain = chain.then(function () { checkCurrent(); return pdf.append(paper); })
                                .then(function () { checkCurrent(); status.pages++; $scope.$evalAsync(); });
                        });
                        return chain.then(function () { if (data.nextAfterId) { return readPage(data.nextAfterId); } });
                    });
                }
                return readPage().then(function () {
                    checkCurrent();
                    if (status.total != null && status.total !== status.pages) {
                        throw new Error('Số phiếu của tuần vừa thay đổi. Vui lòng xuất lại.');
                    }
                    if (!status.pages) { status.message = 'Tuần này chưa có phiếu để xuất.'; return; }
                    return pdf.save().then(function (blob) {
                        checkCurrent();
                        exporter.download(blob, 'Hoa-Thieng-Sao-Belem-Tuan-' + ('0' + (week + 1)).slice(-2) + '.pdf');
                        status.message = 'Đã xuất ' + status.pages + ' phiếu.';
                    });
                }).catch(function (error) {
                    if (!current() || error.cancelled) { return; }
                    if (error.status === 401 || error.status === 403) { loseManagedAccess(); return; }
                    status.error = error.message || (error.data && error.data.message) || 'Chưa xuất được PDF. Vui lòng thử lại.';
                }).finally(function () {
                    if (pdf) { pdf.close(); }
                    if (current()) { status.busy = false; $scope.$evalAsync(); }
                });
            };
            vm.back = function () { $state.go('campaigns'); };
            function loseManagedAccess() {
                deniedManaged = true; vm.closeExport(); vm.closeWeeklySheets();
                if (vm.campaign) { vm.reload(); }
            }
            var stopPermissions = $scope.$watch(vm.canSeeManagers, function (allowed, previous) {
                if (!allowed) { vm.closeWeeklySheets(); }
                if (allowed !== previous && vm.campaign) { vm.reload(); }
            });
            var stopExportPermissions = $scope.$watch(vm.canExport, function (allowed) { if (!allowed) { vm.closeExport(); } });
            var stopExpiry = $scope.$on('session:expired', loseManagedAccess);
            var stopLogout = $scope.$on('$unauthorized', loseManagedAccess);
            vm.start = function () {
                vm.starting = true; vm.startError = '';
                return service.getByShareCode($stateParams.campaignCode).then(function (response) {
                    if (destroyed) { return; }
                    if (!$window.FlowerGarden2026.fieldEnabled(response.data)) { throw {data: {message: 'Chiến dịch này chưa có cánh đồng hoa.'}}; }
                    vm.campaign = response.data;
                    vm.isAdvent = $window.FlowerGarden2026.isAdvent(vm.campaign);
                    if (vm.isAdvent) {
                        vm.adventWeeks = $window.AdventCampaign2026.weeks;
                        vm.adventItems = $window.AdventCampaign2026.sheetItems(vm.campaign);
                    }
                    vm.reload();
                    return service.fieldClasses(vm.campaign.id).then(function (result) {
                        if (destroyed) { return; }
                        vm.classes = result.data; vm.classesLoaded = true; vm.classesError = '';
                        var statistics = vm.weeklySheets && vm.weeklySheets.statistics;
                        if (statistics && statistics.data) { buildStatisticsTree(statistics); }
                    }, function () {
                        if (!destroyed) { vm.classesError = 'Chưa tải được danh sách lớp.'; }
                    });
                }).catch(function (error) { if (!destroyed) { vm.startError = errorMessage(error); } })
                    .finally(function () { if (!destroyed) { vm.starting = false; } });
            };
            $scope.$on('$destroy', function () { destroyed = true; vm.closeExport(); vm.closeWeeklySheets(); ++generation; $timeout.cancel(timer); stopPermissions(); stopExportPermissions(); stopExpiry(); stopLogout(); vm.closeGarden(); vm.gardens = []; });
            vm.start();
        }]);

    app.directive('campaignFieldArt', ['$window', function ($window) {
        return {restrict: 'A', scope: {campaign: '=', colors: '='}, link: function (scope, element) {
            var svg = $window.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', '0 0 940 1672'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
            element[0].appendChild(svg);
            var stop = scope.$watchGroup(['campaign', 'colors'], function () {
                if (!scope.campaign) { return; }
                // Shared with PNG export: only generated geometry and whitelisted colors enter SVG.
                svg.innerHTML = $window.FlowerGarden2026.svgMarkup(scope.campaign, scope.colors || []);
            });
            scope.$on('$destroy', stop);
        }};
    }]);
    app.directive('campaignFieldMore', ['$window', function ($window) {
        return {restrict: 'A', link: function (scope, element) {
            if (!$window.IntersectionObserver) { return; }
            var observer = new $window.IntersectionObserver(function (entries) {
                if (entries.some(function (entry) { return entry.isIntersecting; }) && !scope.vm.error) {
                    scope.$evalAsync(function () { scope.vm.loadMore(); });
                }
            }, {root: element[0].closest('.campaign-field-page'), rootMargin: '300px'});
            var stop = scope.$watch('vm.loading + ":" + vm.hasMore + ":" + vm.error + ":" + vm.exportDialog + ":" + !!vm.weeklySheets', function () {
                observer.unobserve(element[0]);
                if (!scope.vm.loading && scope.vm.hasMore && !scope.vm.error && !scope.vm.exportDialog && !scope.vm.weeklySheets) { observer.observe(element[0]); }
            });
            scope.$on('$destroy', function () { stop(); observer.disconnect(); });
        }};
    }]);
    app.directive('campaignFieldDialog', ['$window', '$timeout', function ($window, $timeout) {
        return {restrict: 'A', link: function (scope, element) {
            var previous = $window.document.activeElement;
            var timer = $timeout(function () { var button = element[0].querySelector('button'); if (button) { button.focus(); } }, 0, false);
            function key(event) {
                if (event.key === 'Escape') {
                    var gallery = scope.vm.weeklySheets;
                    scope.$evalAsync(gallery ? (gallery.statistics ? scope.vm.toggleWeeklyStatistics : scope.vm.closeWeeklySheets)
                        : scope.vm.exportDialog ? scope.vm.closeExport : scope.vm.closeGarden);
                }
                if (event.key === 'Tab') {
                    var items = Array.prototype.filter.call(element[0].querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]'), function (item) { return item.getClientRects().length; });
                    if (!items.length) { return; }
                    var first = items[0], last = items[items.length - 1], current = $window.document.activeElement;
                    if (event.shiftKey && (current === first || items.indexOf(current) < 0)) { event.preventDefault(); last.focus(); }
                    else if (!event.shiftKey && (current === last || items.indexOf(current) < 0)) { event.preventDefault(); first.focus(); }
                }
            }
            element.on('keydown', key);
            scope.$on('$destroy', function () { $timeout.cancel(timer); element.off('keydown', key); if (previous && previous.isConnected) { previous.focus({preventScroll: true}); } });
        }};
    }]);
})();
