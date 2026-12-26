/**
 * Created by nguyen the dat on 23/4/2018.
 */
(function () {
    'use strict';

    angular.module('Hrm.PersonDate').controller('PersonDateController', PersonDateController);

    PersonDateController.$inject = [
        '$rootScope',
        '$scope',
        'toastr',
        '$timeout',
        'settings',
        'Utilities',
        '$uibModal',
        'PersonDateService',
        'Upload',
        '$cookies',
        'QuestionService',
        '$stateParams',
        '$filter',
        'blockUI',
        '$q'
    ];

    angular.module('Hrm.PersonDate').directive('myDatePicker', function () {
        return {
            restrict: 'A',
            require: '?ngModel',
            link: function (scope, element, attrs, ngModelController) {
                var datepickerFormat = 'dd/mm/yyyy';

                function buildLocalDate(year, month, day) {
                    var date = new Date(year, month - 1, day);
                    if (date.getFullYear() !== year ||
                        date.getMonth() !== month - 1 ||
                        date.getDate() !== day) {
                        return null;
                    }
                    date.setHours(0, 0, 0, 0);
                    return date;
                }

                function toLocalDate(value) {
                    if (value === null || value === undefined || value === '') return null;
                    if (angular.isDate(value)) {
                        if (isNaN(value.getTime())) return null;
                        return buildLocalDate(value.getFullYear(), value.getMonth() + 1, value.getDate());
                    }
                    if (angular.isNumber(value)) {
                        var numberDate = new Date(value);
                        return isNaN(numberDate.getTime()) ? null :
                            buildLocalDate(numberDate.getFullYear(), numberDate.getMonth() + 1, numberDate.getDate());
                    }
                    if (angular.isString(value)) {
                        var text = value.trim();
                        var vietnameseDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
                        if (vietnameseDate) {
                            return buildLocalDate(parseInt(vietnameseDate[3], 10),
                                parseInt(vietnameseDate[2], 10), parseInt(vietnameseDate[1], 10));
                        }
                        // Preserve the calendar part of ISO values; timezone must not change the date.
                        var isoDate = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(text);
                        if (isoDate) {
                            return buildLocalDate(parseInt(isoDate[1], 10),
                                parseInt(isoDate[2], 10), parseInt(isoDate[3], 10));
                        }
                    }
                    return null;
                }

                function formatLocalDate(value) {
                    var date = toLocalDate(value);
                    if (!date) return '';
                    return ('0' + date.getDate()).slice(-2) + '/' +
                        ('0' + (date.getMonth() + 1)).slice(-2) + '/' + date.getFullYear();
                }

                element.datepicker({
                    autoclose: true,
                    keyboardNavigation: false,
                    todayHighlight: true,
                    forceParse: false,
                    container: 'body',
                    format: datepickerFormat
                });

                if (!ngModelController) return;

                ngModelController.$formatters.push(function (modelValue) {
                    return formatLocalDate(modelValue);
                });

                ngModelController.$parsers.push(function (viewValue) {
                    var text = viewValue === null || viewValue === undefined ? '' : String(viewValue).trim();
                    if (!text) {
                        ngModelController.$setValidity('date', true);
                        return null;
                    }
                    var parsedDate = toLocalDate(text);
                    ngModelController.$setValidity('date', !!parsedDate);
                    return parsedDate || undefined;
                });

                ngModelController.$render = function () {
                    var value = formatLocalDate(ngModelController.$modelValue);
                    element.val(value);
                    element.datepicker('update', value || '');
                };

                element.on('changeDate.myDatePicker', function (evt) {
                    scope.$applyAsync(function () {
                        var value = evt.date ? formatLocalDate(evt.date) : '';
                        ngModelController.$setViewValue(value);
                        ngModelController.$render();
                    });
                });

                element.on('clearDate.myDatePicker', function () {
                    scope.$applyAsync(function () {
                        ngModelController.$setViewValue('');
                        ngModelController.$render();
                    });
                });

                element.on('blur.myDatePicker', function () {
                    scope.$applyAsync(function () {
                        ngModelController.$setViewValue(element.val());
                        if (ngModelController.$valid) ngModelController.$render();
                    });
                });

                element.on('$destroy', function () {
                    element.off('.myDatePicker');
                    element.datepicker('destroy');
                });
            }
        };
    });

    angular.module('Hrm.PersonDate').directive('compile', ['$compile', function ($compile) {
        return function(scope, element, attrs) {
            scope.$watch(
                function(scope) {
                    return scope.$eval(attrs.compile);
                },
                function(value) {
                    element.html(value);
                    $compile(element.contents())(scope);
                }
            )};
    }]);

    angular.module('Hrm.PersonDate').directive('fileDownload',function(){
        return{
            restrict:'A',
            scope:{
                fileDownload:'=',
                fileName:'=',
            },

            link:function(scope,elem,atrs){


                scope.$watch('fileDownload',function(newValue, oldValue){

                    if(newValue!=undefined && newValue!=null){
                        console.debug('Downloading a new file');
                        var isFirefox = typeof InstallTrigger !== 'undefined';
                        var isSafari = Object.prototype.toString.call(window.HTMLElement).indexOf('Constructor') > 0;
                        var isIE = /*@cc_on!@*/false || !!document.documentMode;
                        var isEdge = !isIE && !!window.StyleMedia;
                        var isChrome = !!window.chrome && !!window.chrome.webstore || window.chrome!=null;;
                        var isOpera = (!!window.opr && !!opr.addons) || !!window.opera || navigator.userAgent.indexOf(' OPR/') >= 0;
                        var isBlink = (isChrome || isOpera) && !!window.CSS;

                        if(isFirefox || isIE || isChrome){
                            if(isChrome){
                                console.log('Manage Google Chrome download');
                                var url = window.URL || window.webkitURL;
                                var fileURL = url.createObjectURL(scope.fileDownload);
                                var downloadLink = angular.element('<a></a>');//create a new  <a> tag element
                                downloadLink.attr('href',fileURL);
                                downloadLink.attr('download',scope.fileName);
                                downloadLink.attr('target','_self');
                                downloadLink[0].click();//call click function
                                url.revokeObjectURL(fileURL);//revoke the object from URL
                            }
                            if(isIE){
                                console.log('Manage IE download>10');
                                window.navigator.msSaveOrOpenBlob(scope.fileDownload,scope.fileName);
                            }
                            if(isFirefox){
                                console.log('Manage Mozilla Firefox download');
                                var url = window.URL || window.webkitURL;
                                var fileURL = url.createObjectURL(scope.fileDownload);
                                var a=elem[0];//recover the <a> tag from directive
                                a.href=fileURL;
                                a.download=scope.fileName;
                                a.target='_self';
                                a.click();//we call click function
                            }


                        }else{
                            alert('SORRY YOUR BROWSER IS NOT COMPATIBLE');
                        }
                    }
                });

            }
        }
    });

    angular.module('Hrm.PersonDate').filter('removeHTMLTags', function() {

        return function(text) {

            return  text ? String(text).replace(/<[^>]+>/gm, '') : '';

        };

    });

    function PersonDateController($rootScope, $scope, toastr, $timeout, settings, utils, modal, service, Upload,$cookies,questionService,$stateParams,$filter, blockUI,$q) {
        $scope.$on('$viewContentLoaded', function () {
            // initialize core components
            App.initAjax();
        });

        // set sidebar closed and body solid layout mode
        $rootScope.settings.layout.pageContentWhite = true;
        $rootScope.settings.layout.pageBodySolid = false;
        $rootScope.settings.layout.pageSidebarClosed = false;
        var vm = this;

        function isIeltsRoomDomain() {
            var hostname = String(window.location.hostname || '')
                .toLowerCase()
                .replace(/^www\./, '');
            return hostname === 'ieltsroom.com';
        }

        vm.directorySchoolId = isIeltsRoomDomain() ? 1 : 2;

        vm.currentUser = JSON.parse($cookies.getAll()["education.user"]);
        vm.myUser = {};
        vm.myUser.id = vm.currentUser.id;
        // vm.myUser.username = vm.currentUser.username;
        vm.myUser.name = vm.currentUser.displayName;
        vm.myUser.roles = vm.currentUser.roles;
        vm.isRoleView = false;
        vm.isRoleUser = false;
        vm.isRoleAdmin = false;
        vm.isRoleStaff = false;
        vm.isRoleStaffManagement = false;
        vm.isRoleStudentManagerment = false;

        angular.forEach(vm.myUser.roles, function(value, key) {
            if(value.name === "ROLE_VIEWER"){
                vm.isRoleView = true;
            }
            if(value.name === "ROLE_USER"){
                vm.isRoleUser = true;
                console.log('User');
            }
            if(value.name === "ROLE_ADMIN"){
                vm.isRoleAdmin = true;
                console.log('Admin');
            }
            if(value.name === "ROLE_STAFF"){
                vm.isRoleStaff = true;
                console.log('Staff');
            }
            if(value.name === "ROLE_STAFF_MANAGEMENT"){
                vm.isRoleStaffManagement = true;
                console.log('staff');
            }
            if(value.name === "ROLE_STUDENT_MANAGEMENT"){
                vm.isRoleStudentManagerment = true;
                console.log('isRoleStudentManagerment');
            }
            if(value.name === "ROLE_EDUCATION_MANAGEMENT" || value.educationManagement === true){
                vm.isRoleEducationManagerment = true;
                console.log('isRoleEducationManagerment');
            }
        });

        vm.personDate = {};
        vm.personDates = [];
        vm.selectedPersonDates = [];
        vm.pageIndex = 1;
        vm.pageSize = 1000;
        vm.searchDto = vm.searchDto || {};
        vm.searchDto.schoolId = vm.directorySchoolId;
        vm.searchDto.user = vm.searchDto.user || {};
        vm.searchDto.user.person = vm.searchDto.user.person || {};
        vm.searchTextClient = '';
        vm.searchEnrollmentClass = 1;
        vm.enrollmentClasses = [
            // {id: 1, name: "DCN1"},
            // {id: 2, name: "DCN2"},
            // {id: 3, name: "HATT1A"},
            // {id: 4, name: "HATT1B"},
            // {id: 5, name: "HATT2"},
            // {id: 6, name: "HATT3A"},
            // {id: 7, name: "HATT3B"},
            // {id: 8, name: "TS1"},
            // {id: 9, name: "TS2"},
            // {id: 10, name: "TS3A"},
            // {id: 11, name: "TS3B"},
            // {id: 12, name: "HT"},
            // {id: 13, name: "SĐ"},
            // {id: 14, name: "KHÁC"},
            // {id: null, name: "Tất cả"}
        ];




        vm.searchDto.groupId = null;
        vm.groupChange = function (refreshList) {
            if(vm.searchDto.group != null){
                vm.searchDto.groupId = vm.searchDto.group.id;
            }else {
                vm.searchDto.groupId = null;
            }
            if (refreshList === true) {
                vm.pageIndex = 1;
                return vm.getPage();
            }
        };
        service.getAllGroups().then(function (data) {
            if (data && data.length > 0) {
                vm.groups = data;
                console.log(vm.groups);
            } else {
                vm.groups = [];
            }
        });

        // map id -> name cho nhanh
        vm.enrollmentClassMap = {};
        angular.forEach(vm.enrollmentClasses, function (cls) {
            vm.enrollmentClassMap[cls.id] = cls.name;
        });

        function normalizeVietnameseTonePositionForSearch(text) {
            text = String(text || '');

            var map = {
                // oa: Hoà -> Hòa
                'oà': 'òa',
                'oá': 'óa',
                'oả': 'ỏa',
                'oã': 'õa',
                'oạ': 'ọa',

                'Oà': 'Òa',
                'Oá': 'Óa',
                'Oả': 'Ỏa',
                'Oã': 'Õa',
                'Oạ': 'Ọa',

                'OÀ': 'ÒA',
                'OÁ': 'ÓA',
                'OẢ': 'ỎA',
                'OÃ': 'ÕA',
                'OẠ': 'ỌA',

                // oe: Khoẻ -> Khỏe
                'oè': 'òe',
                'oé': 'óe',
                'oẻ': 'ỏe',
                'oẽ': 'õe',
                'oẹ': 'ọe',

                'Oè': 'Òe',
                'Oé': 'Óe',
                'Oẻ': 'Ỏe',
                'Oẽ': 'Õe',
                'Oẹ': 'Ọe',

                'OÈ': 'ÒE',
                'OÉ': 'ÓE',
                'OẺ': 'ỎE',
                'OẼ': 'ÕE',
                'OẸ': 'ỌE',

                // uy: Thuý -> Thúy
                'uỳ': 'ùy',
                'uý': 'úy',
                'uỷ': 'ủy',
                'uỹ': 'ũy',
                'uỵ': 'ụy',

                'Uỳ': 'Ùy',
                'Uý': 'Úy',
                'Uỷ': 'Ủy',
                'Uỹ': 'Ũy',
                'Uỵ': 'Ụy',

                'UỲ': 'ÙY',
                'UÝ': 'ÚY',
                'UỶ': 'ỦY',
                'UỸ': 'ŨY',
                'UỴ': 'ỤY'
            };

            return text.replace(
                /o[àáảãạ]|O[àáảãạ]|O[ÀÁẢÃẠ]|o[èéẻẽẹ]|O[èéẻẽẹ]|O[ÈÉẺẼẸ]|u[ỳýỷỹỵ]|U[ỳýỷỹỵ]|U[ỲÝỶỸỴ]/g,
                function (match) {
                    return map[match] || match;
                }
            );
        }

        function normalizeTextForClientSearch(text) {
            var result = String(text || '');

            if (typeof result.normalize === 'function') {
                result = result.normalize('NFC');
            }

            result = normalizeVietnameseTonePositionForSearch(result);

            if (typeof result.normalize === 'function') {
                result = result.normalize('NFC');
            }

            return result
                .toLowerCase()
                .replace(/\s+/g, ' ')
                .trim();
        }

        vm.clearSearchClient = function () {
            vm.searchTextClient = '';
            vm.searchEnrollmentClass = null;
        };

        vm.searchClient = function (item) {
            if (!item || !item.user || !item.user.person) {
                return false;
            }

            var person = item.user.person;
            var matchName = true;

            if (vm.searchTextClient && vm.searchTextClient.trim() !== '') {
                var fullName = (
                    (person.patron || '') + ' ' +
                    (person.lastName || '') + ' ' +
                    (person.firstName || '')
                );

                var normalizedFullName = normalizeTextForClientSearch(fullName);
                var normalizedKeyword = normalizeTextForClientSearch(vm.searchTextClient);

                matchName = normalizedFullName.indexOf(normalizedKeyword) !== -1;
            }

            return matchName;
        };


        vm.users = [];
        vm.getUsers = function () {
            service.getUsers(vm.filter, vm.pageIndex, vm.pageSize).then(function (data) {
                vm.users = data.content;
                console.log(vm.users);
                // vm.bsTableControl.options.data = vm.users;
                // vm.bsTableControl.options.totalRows = data.totalElements;
                // console.log(vm.bsTableControl.options.totalRows);
            });
        };
        vm.getUsers();

        // URL logo (cùng domain là dễ nhất)
        vm.logoUrl = '/assets/images/logo-xu-doan.png';

        vm.qrPreview = null;

        // ===== Helpers =====
        function loadImage(url) {
            return $q(function (resolve, reject) {
                var img = new Image();
                img.crossOrigin = 'anonymous'; // cần nếu logo từ domain khác + có CORS
                img.onload = function () { resolve(img); };
                img.onerror = function (e) { reject(e); };
                img.src = url;
            });
        }

        // cắt chữ thành nhiều dòng để vừa bề ngang canvas
        function wrapTextLines(ctx, text, maxWidth) {
            if (!text) return [];
            var words = String(text).split(' ');
            // nếu username không có khoảng trắng, vẫn wrap theo ký tự
            if (words.length === 1) {
                var s = words[0], lines = [], line = '';
                for (var i = 0; i < s.length; i++) {
                    var test = line + s[i];
                    if (ctx.measureText(test).width > maxWidth && line) {
                        lines.push(line);
                        line = s[i];
                    } else {
                        line = test;
                    }
                }
                if (line) lines.push(line);
                return lines;
            }

            var lines = [];
            var line = words[0];
            for (var w = 1; w < words.length; w++) {
                var testLine = line + ' ' + words[w];
                if (ctx.measureText(testLine).width <= maxWidth) {
                    line = testLine;
                } else {
                    lines.push(line);
                    line = words[w];
                }
            }
            lines.push(line);
            return lines;
        }

        // vẽ logo dạng tròn
        function drawCircularImage(ctx, img, x, y, size) {
            var r = size / 2;
            ctx.save();
            ctx.beginPath();
            ctx.arc(x + r, y + r, r, 0, Math.PI * 2, true);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, x, y, size, size);
            ctx.restore();
        }

        // ===== Main: QR + logo + username text =====
        function generateQrPro(username, logoUrl, opts) {
            opts = opts || {};
            var qrSize = opts.qrSize || 260;
            var paddingBottom = opts.paddingBottom || 72; // chỗ cho text
            var logoRatio = opts.logoRatio || 0.22; // logo chiếm ~22% QR
            var margin = opts.margin != null ? opts.margin : 1;

            return $q(function (resolve, reject) {
                QRCode.toCanvas(username, {
                    width: qrSize,
                    margin: margin,
                    errorCorrectionLevel: 'H'
                }, function (err, qrCanvas) {
                    if (err) return reject(err);

                    // canvas cuối cùng (cao hơn để có text)
                    var finalCanvas = document.createElement('canvas');
                    finalCanvas.width = qrCanvas.width;
                    finalCanvas.height = qrCanvas.height + paddingBottom;

                    var ctx = finalCanvas.getContext('2d');

                    // nền trắng
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

                    // vẽ QR
                    ctx.drawImage(qrCanvas, 0, 0);

                    // chuẩn bị vẽ text
                    ctx.fillStyle = '#111';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.font = '600 16px Arial';

                    // load logo rồi vẽ
                    loadImage(logoUrl).then(function (logoImg) {
                        var size = Math.floor(qrCanvas.width * logoRatio);
                        var x = Math.floor((qrCanvas.width - size) / 2);
                        var y = Math.floor((qrCanvas.height - size) / 2);

                        // nền trắng bo góc phía sau logo (để dễ quét)
                        var pad = Math.floor(size * 0.18);
                        var rx = x - pad, ry = y - pad;
                        var rw = size + pad * 2, rh = size + pad * 2;

                        // rounded rect
                        var radius = Math.min(16, Math.floor(rw * 0.18));
                        ctx.save();
                        ctx.beginPath();
                        ctx.moveTo(rx + radius, ry);
                        ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, radius);
                        ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, radius);
                        ctx.arcTo(rx, ry + rh, rx, ry, radius);
                        ctx.arcTo(rx, ry, rx + rw, ry, radius);
                        ctx.closePath();
                        ctx.fillStyle = '#ffffff';
                        ctx.fill();
                        ctx.restore();

                        // vẽ logo tròn
                        drawCircularImage(ctx, logoImg, x, y, size);

                        // vẽ text username dưới QR (auto wrap)
                        var maxTextWidth = finalCanvas.width - 24;
                        var lines = wrapTextLines(ctx, username, maxTextWidth);
                        if (lines.length > 2) lines = lines.slice(0, 2); // tối đa 2 dòng cho gọn

                        var startY = qrCanvas.height + 26;
                        var lineHeight = 20;

                        ctx.fillStyle = '#111';
                        ctx.font = '600 16px Arial';
                        for (var i = 0; i < lines.length; i++) {
                            ctx.fillText(lines[i], finalCanvas.width / 2, startY + i * lineHeight);
                        }

                        resolve(finalCanvas.toDataURL('image/png'));
                    }).catch(function () {
                        // logo fail: vẫn vẽ text và trả QR
                        var maxTextWidth = finalCanvas.width - 24;
                        var lines = wrapTextLines(ctx, username, maxTextWidth);
                        if (lines.length > 2) lines = lines.slice(0, 2);

                        var startY = qrCanvas.height + 26;
                        var lineHeight = 20;

                        ctx.fillStyle = '#111';
                        ctx.font = '600 16px Arial';
                        for (var i = 0; i < lines.length; i++) {
                            ctx.fillText(lines[i], finalCanvas.width / 2, startY + i * lineHeight);
                        }

                        resolve(finalCanvas.toDataURL('image/png'));
                    });
                });
            });
        }

        // ===== Public: open modal =====
        vm.openQr = function (dataUrl,person) {
            vm.zoomPerson = person;
            vm.qrPreview = dataUrl;
            $('#qrModal').modal('show'); // Bootstrap 3/4
        };

        // ===== Ngày hiển thị danh sách điểm danh phía trên: chỉ 1 ngày =====
        vm.attendanceDate = new Date();

        // Ngày quét QR độc lập với bộ lọc danh sách và mặc định là ngày mở trang.
        vm.qrAttendanceDate = new Date();

// ===== Ngày dùng cho phần thống kê: cho chọn khoảng ngày =====
        vm.statStartDate = new Date();
        vm.statEndDate = new Date();

// ===== Ngày dùng để tạo bảng điểm danh trong phần thiết lập =====
        vm.setupAttendanceDate = new Date();
        vm.attendanceClassSelection = [];
        vm.attendanceClassSelectionLoading = false;
        vm.attendanceClassCreationSaving = false;
        vm.attendanceClassSelectionError = '';
        vm.attendanceClassModalInstance = null;
        vm.attendanceSetupSelectedDate = null;
        vm.attendanceCreationReport = [];
        vm.attendanceCreationReportDate = null;
        vm.attendanceReportModalInstance = null;

        vm.searchDto.user = {};
        vm.searchDto.user.person = {};
        vm.searchDto.user.person.enrollmentClassId = null;

        vm.resetSum = function () {
            vm.totalStudent = 0;
            vm.totalMass1 = 0;
            vm.totalMass2 = 0;
            vm.totalMass3 = 0;
            vm.totalMass5 = 0;
            vm.totalMass6 = 0;
            vm.totalClass1 = 0;
            vm.totalClass2 = 0;
            vm.totalClass3 = 0;
            vm.totalClass5 = 0;
            vm.totalClass6 = 0;

            vm.totalGoToChurch = 0;
            vm.totalGoToClass = 0;
            vm.totalAbsentChurch = 0;
            vm.totalAbsentClass = 0;
        };

        function refreshAttendanceSummary() {
            vm.resetSum();

            angular.forEach(vm.personDates || [], function (value) {
                if (value.statusMass == 1) vm.totalMass1 += 1;
                if (value.statusMass == 2) vm.totalMass2 += 1;
                if (value.statusMass == 3) vm.totalMass3 += 1;
                if (value.statusMass == 5) vm.totalMass5 += 1;
                if (value.statusMass == 6) vm.totalMass6 += 1;
                if (value.statusClass == 1) vm.totalClass1 += 1;
                if (value.statusClass == 2) vm.totalClass2 += 1;
                if (value.statusClass == 3) vm.totalClass3 += 1;
                if (value.statusClass == 5) vm.totalClass5 += 1;
                if (value.statusClass == 6) vm.totalClass6 += 1;
            });

            vm.totalGoToChurch = vm.totalMass1 + vm.totalMass3 + vm.totalMass5;
            vm.totalGoToClass = vm.totalClass1 + vm.totalClass3 + vm.totalClass5;
            vm.totalAbsentChurch = vm.totalMass2 + vm.totalMass6;
            vm.totalAbsentClass = vm.totalClass2 + vm.totalClass6;
        }

        function parseDateOnly(value) {
            if (!value) return null;

            var m = null;

            if (angular.isDate(value)) {
                m = moment(value);
            } else if (angular.isNumber(value)) {
                m = moment(value);
            } else if (angular.isString(value)) {
                var text = value.trim();

                // Không dùng new Date('08/05/2026') hoặc Date.parse('08/05/2026')
                m = moment(text, ['DD/MM/YYYY', 'D/M/YYYY'], true);

                if (!m.isValid()) {
                    m = moment(text, moment.ISO_8601, true);
                }
            } else {
                m = moment(value);
            }

            if (!m || !m.isValid()) {
                return null;
            }

            var d = m.toDate();
            d.setHours(0, 0, 0, 0);
            return d;
        }

        function getSearchDateRange(startValue, endValue) {
            var start = parseDateOnly(startValue);
            var end = parseDateOnly(endValue);

            if (!start || !end) {
                toastr.warning('Ngày không hợp lệ. Vui lòng nhập theo định dạng dd/MM/yyyy.', 'Thông báo');
                return null;
            }

            if (start > end) {
                toastr.warning('Từ ngày không được lớn hơn đến ngày.', 'Thông báo');
                return null;
            }

            return {
                start: start,
                end: end,
                startTime: start.getTime(),
                endTime: end.getTime()
            };
        }


        /*
         * =========================
         * SORT TÊN GIỐNG BẢNG USER
         * =========================
         *
         * Không dùng patron vì patron là tên thánh.
         *
         * Ví dụ:
         * lastName  = Nguyễn Thị
         * firstName = Lan Anh
         *
         * Khóa sắp xếp:
         * anh | lan | thị | nguyễn
         *
         * Quan trọng:
         * Dùng chính AngularJS orderBy giống bảng User.
         * Không dùng Intl.Collator vì có thể cho thứ tự khác
         * với bảng User ở các tên như Linh A, An, Anh, Linh B.
         */
        function normalizeVietnameseNameSortText(value) {
            if (value === null || value === undefined) {
                return '';
            }

            var text = String(value)
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();

            /*
             * Chuẩn hóa Unicode:
             * Nguyễn và Nguyễn có thể nhìn giống nhau
             * nhưng được lưu bằng mã Unicode khác nhau.
             */
            if (typeof text.normalize === 'function') {
                text = text.normalize('NFC');
            }

            return text;
        }

        function removeTrailingNameNoteForSort(value) {
            var text = normalizeVietnameseNameSortText(value);
            var oldText;

            /*
             * Loại bỏ ghi chú ở cuối tên:
             * Hải Đăng (nghỉ học) -> Hải Đăng
             * Hoàng Long (15/3)   -> Hoàng Long
             * Đức Phúc [bỏ]       -> Đức Phúc
             */
            do {
                oldText = text;

                text = text
                    .replace(/\s*\([^()]*\)\s*$/g, '')
                    .replace(/\s*\[[^\[\]]*\]\s*$/g, '')
                    .trim();
            } while (text !== oldText);

            return text;
        }

        function buildVietnameseNameSortKey(person) {
            if (!person) {
                return '';
            }

            var lastName = normalizeVietnameseNameSortText(person.lastName);
            var firstName = removeTrailingNameNoteForSort(person.firstName);

            var fullName = normalizeVietnameseNameSortText(
                lastName + ' ' + firstName
            );

            if (!fullName) {
                return '';
            }

            var nameParts = fullName.split(' ');
            var reversedParts = [];

            for (var i = nameParts.length - 1; i >= 0; i--) {
                var part = normalizeVietnameseNameSortText(nameParts[i]);

                if (part) {
                    reversedParts.push(part);
                }
            }

            /*
             * Giống chính xác cách tạo khóa bên bảng User.
             */
            return reversedParts.join('|');
        }

        vm.getPersonDateNameSortValue = function (personDate) {
            if (
                !personDate ||
                !personDate.user ||
                !personDate.user.person
            ) {
                return '';
            }

            return buildVietnameseNameSortKey(
                personDate.user.person
            );
        };

        vm.sortPersonDatesLikeUserTable = function (personDates) {
            var source = angular.isArray(personDates)
                ? personDates
                : [];

            /*
             * $filter('orderBy') là cùng cơ chế đang dùng ở bảng User:
             *
             * user in vm.users
             * | orderBy:vm.getSortValue:vm.sortReverse
             */
            return $filter('orderBy')(
                source,
                vm.getPersonDateNameSortValue,
                false
            );
        };

        /*
         * Sort phần thống kê bằng đúng quy tắc của bảng User.
         * Không dùng tên Thánh (patron) làm khóa sắp xếp.
         */
        vm.getStatisticNameSortValue = function (row) {
            if (!row) {
                return '';
            }

            if (row._person) {
                return buildVietnameseNameSortKey(row._person);
            }

            return row.nameSortKey || '';
        };

        vm.sortStatisticRowsLikeUserTable = function (rows) {
            var source = angular.isArray(rows)
                ? rows
                : [];

            return $filter('orderBy')(
                source,
                vm.getStatisticNameSortValue,
                false
            );
        };

        var attendanceListRequest = 0;
        vm.getPage = function () {
            var request = ++attendanceListRequest;
            var selectedDate = parseDateOnly(vm.attendanceDate);
            var selectedClassId = vm.searchDto.user && vm.searchDto.user.person
                ? normalizeId(vm.searchDto.user.person.enrollmentClassId)
                : null;
            var selectedGroupId = normalizeId(vm.searchDto.groupId);
            var searchKeyword = String(vm.searchTextClient || '')
                .replace(/\s+/g, ' ')
                .trim();

            if (!selectedDate) {
                toastr.warning('Ngày không hợp lệ. Vui lòng nhập theo định dạng dd/MM/yyyy.', 'Thông báo');
                return;
            }

            /*
             * Chỉ tải khi có lớp, Ban/Hội hoặc từ khóa trong phạm vi schoolId.
             * Không có bộ lọc thì giữ bảng trống, tránh tải toàn bộ điểm danh.
             */
            if (selectedClassId === null && selectedGroupId === null && searchKeyword === '') {
                vm.personDates = [];
                vm.totalStudent = 0;
                vm.searchDto.textSearch = null;
                vm.searchDto.attendanceClassId = null;
                refreshAttendanceSummary();
                return;
            }

            vm.attendanceDate = selectedDate;

            // Danh sách phía trên chỉ lấy đúng 1 ngày
            vm.searchDto.startDate = selectedDate.getTime();
            vm.searchDto.endDate = selectedDate.getTime();
            vm.searchDto.user.person.enrollmentClassId = selectedClassId;
            vm.searchDto.attendanceClassId = selectedClassId;
            vm.searchDto.groupId = selectedGroupId;
            vm.searchDto.textSearch = searchKeyword || null;

            vm.resetSum();
            blockUI.start();

            return service.getPage(angular.copy(vm.searchDto), vm.pageIndex, vm.pageSize)
                .then(function (data) {
                    if (request !== attendanceListRequest) { return; }
                    /*
                     * Mỗi lần tải hoặc tải lại danh sách đều sắp xếp
                     * bằng đúng AngularJS orderBy giống bảng User.
                     *
                     * vm.personDates được gán bằng mảng đã sắp xếp nên:
                     * - bảng hiển thị đúng thứ tự;
                     * - tìm kiếm client giữ đúng thứ tự;
                     * - xuất Excel và PNG cũng theo đúng thứ tự hiển thị.
                     */
                    vm.personDates = vm.sortPersonDatesLikeUserTable(
                        data.content || []
                    );

                    vm.totalStudent = data.totalElements || 0;

                    refreshAttendanceSummary();
                })
                .catch(function (err) {
                    if (request !== attendanceListRequest) { return; }
                    console.error(err);
                    toastr.error('Tải danh sách điểm danh thất bại.', 'Lỗi');
                })
                .finally(function () {
                    blockUI.stop();
                });
        };

        vm.enrollmentClassesLoading = false;
        vm.enrollmentClassesError = false;
        vm.loadEnrollmentClasses = function () {
            if (vm.enrollmentClassesLoading) { return; }
            vm.enrollmentClassesLoading = true;
            vm.enrollmentClassesError = false;
            return service.getEnrolmentClass({schoolId: vm.directorySchoolId}, 1, 1000000).then(function (data) {
                vm.enrollmentClasses = data.content || [];
                vm.enrollmentClassMap = {};
                angular.forEach(vm.enrollmentClasses, function (cls) {
                    vm.enrollmentClassMap[cls.id] = cls.name;
                });
                if (vm.rebuildClassFilterTree) { vm.rebuildClassFilterTree(); }
            }).catch(function () {
                vm.enrollmentClassesError = true;
            }).finally(function () {
                vm.enrollmentClassesLoading = false;
            });
        };
        vm.loadEnrollmentClasses();

        // =====================================================
        // THỐNG KÊ ĐIỂM DANH THEO LỚP / ĐỘI - THEO DOMAIN
        // =====================================================

        function createEmptyStudentCountStatistics() {
            return {
                total: 0,
                male: 0,
                female: 0,
                unknown: 0,
                present: 0,
                excused: 0,
                unexcused: 0,
                unmarked: 0,
                massPresent: 0,
                massExcused: 0,
                classes: [],
                extracurricularClasses: [],
                sections: []
            };
        }

        function normalizeId(value) {
            if (value === null || value === undefined || value === '') return null;
            var id = Number(value);
            return isNaN(id) ? null : id;
        }

        function findEnrollmentClass(classId) {
            var normalizedId = normalizeId(classId);
            var found = null;

            angular.forEach(vm.enrollmentClasses || [], function (enrollmentClass) {
                if (normalizeId(enrollmentClass.id) === normalizedId) found = enrollmentClass;
            });

            return found;
        }

        vm.classFilterRows = [];
        vm.classFilterSearch = '';
        vm.classFilterExpanded = {};
        vm.classFilterModalInstance = null;

        function classFilterText(value) {
            return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
        }

        vm.attendanceClassLabel = function (record) {
            var person = record && record.user && record.user.person;
            var name = vm.enrollmentClassMap[person && person.enrollmentClassId] || '';
            if (!record || !record.choirMember) return name;
            return name && !/(^|\s)ca\s*doan(\s|$)/.test(classFilterText(name))
                ? name + ', CA ĐOÀN' : 'CA ĐOÀN';
        };

        vm.classFilterLabel = function () {
            var selected = vm.searchDto.user.person.enrollmentClassId;
            var parts = [], visited = {};
            var current = findEnrollmentClass(selected);
            while (current && Number(current.schoolId) === vm.directorySchoolId && !visited[current.id]) {
                visited[current.id] = true;
                parts.unshift(current.name || current.code || String(current.id));
                current = findEnrollmentClass(current.parentId);
            }
            return parts.join(' / ');
        };

        vm.rebuildClassFilterTree = function () {
            var nodes = [], byId = {}, children = {}, roots = [], included = {};
            var query = classFilterText(vm.classFilterSearch);
            angular.forEach(vm.enrollmentClasses || [], function (item) {
                if (!item || Number(item.schoolId) !== vm.directorySchoolId) { return; }
                var id = normalizeId(item.id);
                if (id === null || byId[id]) { return; }
                var node = {id: id, parentId: normalizeId(item.parentId), name: item.name || '', code: item.code || ''};
                nodes.push(node); byId[id] = node; children[id] = [];
            });
            angular.forEach(nodes, function (node) {
                if (node.parentId !== node.id && byId[node.parentId]) { children[node.parentId].push(node); }
                else { roots.push(node); }
            });
            function sort(items) { items.sort(function (a, b) { return a.name.localeCompare(b.name, 'vi') || a.id - b.id; }); }
            sort(roots); angular.forEach(children, sort);
            if (query) {
                angular.forEach(nodes, function (node) {
                    var path = [], current = node, seen = {};
                    while (current && !seen[current.id]) {
                        seen[current.id] = true; path.push(current.name); current = byId[current.parentId];
                    }
                    if (classFilterText(path.join(' ') + ' ' + node.code).indexOf(query) < 0) { return; }
                    current = node; seen = {};
                    while (current && !seen[current.id]) {
                        seen[current.id] = true; included[current.id] = true; current = byId[current.parentId];
                    }
                });
            }
            var rows = [], visited = {};
            function append(node, level) {
                if (visited[node.id] || (query && !included[node.id])) { return; }
                visited[node.id] = true;
                node.level = level; node.hasChildren = children[node.id].length > 0;
                node.childCount = children[node.id].length;
                node.expanded = !!query || vm.classFilterExpanded[node.id] === true;
                rows.push(node);
                if (node.expanded) { angular.forEach(children[node.id], function (child) { append(child, level + 1); }); }
            }
            angular.forEach(roots, function (node) { append(node, 0); });
            // Old malformed cycles have no root; show them once without changing stored relationships.
            angular.forEach(nodes, function (node) {
                if (visited[node.id]) { return; }
                var current = node, seen = {};
                while (current && !seen[current.id]) { seen[current.id] = true; current = byId[current.parentId]; }
                if (current) { append(node, 0); }
            });
            vm.classFilterRows = rows;
        };

        vm.toggleClassFilterNode = function (row) {
            if (!row.hasChildren || classFilterText(vm.classFilterSearch)) { return; }
            vm.classFilterExpanded[row.id] = !vm.classFilterExpanded[row.id];
            vm.rebuildClassFilterTree();
        };

        vm.openClassFilter = function (refreshList) {
            if (vm.classFilterModalInstance) { return; }
            vm.classFilterRefreshList = refreshList === true;
            vm.classFilterSearch = '';
            vm.classFilterExpanded = {};
            vm.rebuildClassFilterTree();
            var instance = modal.open({
                animation: true, templateUrl: 'attendance_class_filter_modal.html', scope: $scope,
                size: 'lg', windowClass: 'attendance-class-filter-window'
            });
            vm.classFilterModalInstance = instance;
            function closed() { if (vm.classFilterModalInstance === instance) { vm.classFilterModalInstance = null; } }
            instance.result.then(closed, closed);
        };

        vm.selectClassFilter = function (row) {
            var selected = row && findEnrollmentClass(row.id);
            if (!selected || vm.enrollmentClassesLoading || vm.enrollmentClassesError || Number(selected.schoolId) !== vm.directorySchoolId) { return; }
            var id = normalizeId(selected.id);
            vm.searchDto.user.person.enrollmentClassId = id;
            vm.searchDto.attendanceClassId = id;
            vm.pageIndex = 1;
            if (vm.classFilterModalInstance) { vm.classFilterModalInstance.close(); }
            if (vm.classFilterRefreshList) { return vm.getPage(); }
        };

        vm.clearClassFilter = function (refreshList) {
            vm.searchDto.user.person.enrollmentClassId = null;
            vm.searchDto.attendanceClassId = null;
            vm.pageIndex = 1;
            if (vm.classFilterModalInstance) { vm.classFilterModalInstance.close(); }
            if (refreshList === true) { return vm.getPage(); }
        };

        function getDirectorySchoolParentClasses() {
            return (vm.enrollmentClasses || []).filter(function (enrollmentClass) {
                if (!enrollmentClass ||
                    Number(enrollmentClass.schoolId) !== vm.directorySchoolId) return false;
                var parentId = normalizeId(enrollmentClass.parentId);
                return parentId === null || !findEnrollmentClass(parentId);
            }).sort(function (a, b) {
                return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
            });
        }

        function getDirectChildClasses(parentClassId) {
            var parentId = normalizeId(parentClassId);
            return (vm.enrollmentClasses || []).filter(function (enrollmentClass) {
                return enrollmentClass &&
                    Number(enrollmentClass.schoolId) === vm.directorySchoolId &&
                    normalizeId(enrollmentClass.parentId) === parentId;
            }).sort(function (a, b) {
                return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
            });
        }

        function getClassAndDescendantIds(classId) {
            var rootId = normalizeId(classId);
            var result = rootId === null ? [] : [rootId];
            var changed = true;

            while (changed) {
                changed = false;
                angular.forEach(vm.enrollmentClasses || [], function (enrollmentClass) {
                    var itemId = normalizeId(enrollmentClass.id);
                    var parentId = normalizeId(enrollmentClass.parentId);
                    if (result.indexOf(parentId) >= 0 && result.indexOf(itemId) < 0) {
                        result.push(itemId);
                        changed = true;
                    }
                });
            }

            return result;
        }

        function getUserClassIds(user) {
            var ids = [];
            var primaryId = user && user.person ? normalizeId(user.person.enrollmentClassId) : null;
            if (primaryId !== null) ids.push(primaryId);

            angular.forEach((user && user.enrollmentClassIds) || [], function (classId) {
                var id = normalizeId(classId);
                if (id !== null && ids.indexOf(id) < 0) ids.push(id);
            });
            return ids;
        }

        function getRootDirectorySchoolClass(enrollmentClass) {
            var current = enrollmentClass;
            var visited = {};

            while (current && normalizeId(current.parentId) !== null) {
                var currentId = normalizeId(current.id);
                if (currentId !== null && visited[currentId]) break;
                if (currentId !== null) visited[currentId] = true;
                var parent = findEnrollmentClass(current.parentId);
                if (!parent || Number(parent.schoolId) !== vm.directorySchoolId) break;
                current = parent;
            }
            return current && Number(current.schoolId) === vm.directorySchoolId
                ? current
                : null;
        }

        function getUserParentClass(user) {
            var ids = getUserClassIds(user);
            for (var i = 0; i < ids.length; i++) {
                var parentClass = getRootDirectorySchoolClass(findEnrollmentClass(ids[i]));
                if (parentClass && !isExtracurricularClass(parentClass)) return parentClass;
            }
            return null;
        }

        function isExtracurricularClass(enrollmentClass) {
            return !isIeltsRoomDomain() && !!enrollmentClass &&
                /(^|\s)ca\s*doan(\s|$)/.test(classFilterText(enrollmentClass.name));
        }

        function userBelongsToParent(user, parentClassId) {
            var parentId = normalizeId(parentClassId);
            var belongs = false;
            angular.forEach(getUserClassIds(user), function (classId) {
                var root = getRootDirectorySchoolClass(findEnrollmentClass(classId));
                if (root && normalizeId(root.id) === parentId) belongs = true;
            });
            return belongs;
        }

        function getUserTeam(user, parentClassId) {
            var parentId = normalizeId(parentClassId);
            var ids = getUserClassIds(user);

            for (var i = 0; i < ids.length; i++) {
                var current = findEnrollmentClass(ids[i]);
                var visited = {};
                while (current) {
                    var currentId = normalizeId(current.id);
                    var currentParentId = normalizeId(current.parentId);
                    if (currentParentId === parentId) return current;
                    if (currentParentId === null || currentId === null || visited[currentId]) break;
                    visited[currentId] = true;
                    current = findEnrollmentClass(currentParentId);
                }
            }
            return null;
        }

        function isActiveStudent(user) {
            var active = user && (
                user.active === true || user.active === 1 || user.active === '1' ||
                String(user.active).toLowerCase() === 'true'
            );
            var expectedRole = isIeltsRoomDomain() ? 'ROLE_VIEWER' : 'ROLE_STUDENT';
            var student = false;
            angular.forEach((user && user.roles) || [], function (role) {
                if (role && role.name === expectedRole) student = true;
            });
            return active && student;
        }

        function createAttendanceStatisticRow(id, name) {
            return {
                id: id,
                name: name,
                total: 0,
                male: 0,
                female: 0,
                unknown: 0,
                present: 0,
                excused: 0,
                unexcused: 0,
                unmarked: 0,
                massPresent: 0,
                massExcused: 0
            };
        }

        function addGender(target, user) {
            var gender = user && user.person && user.person.gender
                ? String(user.person.gender).toUpperCase() : 'U';
            if (gender === 'M') target.male += 1;
            else if (gender === 'F') target.female += 1;
            else target.unknown += 1;
        }

        function addAttendance(target, attendance, extracurricular) {
            var status = attendance ? Number(attendance.statusClass) : null;
            if (extracurricular) {
                status = attendance && attendance.extraClass != null ? Number(attendance.extraClass) : null;
                // A class-scoped choir register may have used the class attendance column.
                if (status === null && attendance && attendance.attendanceClassId != null) { status = Number(attendance.statusClass); }
            }
            if (status === 1 || status === 3) target.present += 1;
            else if (status === 6) target.excused += 1;
            else if (status === 2) target.unexcused += 1;
            else target.unmarked += 1;

            var massStatus = attendance ? Number(attendance.statusMass) : null;
            // Muộn vẫn là có mặt, cùng với có đi lễ và ca đoàn.
            if (massStatus === 1 || massStatus === 3 || massStatus === 5) {
                target.massPresent += 1;
            } else if (massStatus === 6) {
                target.massExcused += 1;
            }
        }

        function buildAttendanceByUserId(records) {
            var map = {};
            angular.forEach(records || [], function (record) {
                var userId = record && record.user ? normalizeId(record.user.id) : null;
                if (userId === null) return;
                var entry = map[userId] || (map[userId] = {classes: {}, legacy: null});
                // Choir membership shares the primary register, including when only the choir is selected.
                var classId = normalizeId(record.attendanceClassId);
                if (record.choirMember && (classId === null ||
                        classId === normalizeId(record.user.person && record.user.person.enrollmentClassId) ||
                        isExtracurricularClass(getRootDirectorySchoolClass(findEnrollmentClass(classId))))) {
                    entry.choir = record;
                }
                if (classId === null) { entry.legacy = record; }
                else {
                    var root = getRootDirectorySchoolClass(findEnrollmentClass(classId));
                    entry.classes[root ? normalizeId(root.id) : classId] = record;
                }
            });
            return map;
        }

        function getStatisticAttendance(byUser, userId, classId) {
            var entry = byUser[normalizeId(userId)];
            if (!entry) return null;
            if (entry.choir && isExtracurricularClass(findEnrollmentClass(classId))) return entry.choir;
            return entry.classes[normalizeId(classId)] || entry.legacy || entry.choir;
        }

        function countStatisticStudent(target, user, attendance, extracurricular) {
            target.total += 1;
            addGender(target, user);
            addAttendance(target, attendance, extracurricular);
        }

        function buildStudentCountStatistics(users, attendanceRecords) {
            var result = createEmptyStudentCountStatistics();
            var rowsById = {};
            var teamMode = vm.studentCountStatisticsMode === 'team';
            var teamIsExtracurricular = teamMode && isExtracurricularClass(findEnrollmentClass(vm.studentCountSelectedParentClassId));
            var attendanceByUserId = buildAttendanceByUserId(attendanceRecords);

            if (teamMode) {
                angular.forEach(getDirectChildClasses(vm.studentCountSelectedParentClassId), function (team) {
                    rowsById[normalizeId(team.id)] = createAttendanceStatisticRow(team.id, team.name);
                });
            } else {
                angular.forEach(vm.studentCountSelectedClassIds || [], function (classId) {
                    var parentClass = findEnrollmentClass(classId);
                    if (parentClass) {
                        rowsById[normalizeId(parentClass.id)] = createAttendanceStatisticRow(
                            parentClass.id,
                            parentClass.name
                        );
                    }
                });
            }

            angular.forEach(users || [], function (user) {
                if (!isActiveStudent(user)) return;
                var row, parentClass, extracurricularRows = [], seenClasses = {};

                if (!teamMode) {
                    angular.forEach(getUserClassIds(user), function (classId) {
                        var root = getRootDirectorySchoolClass(findEnrollmentClass(classId));
                        var rootId = root && normalizeId(root.id);
                        if (root && isExtracurricularClass(root) && rowsById[rootId] && !seenClasses[rootId]) {
                            extracurricularRows.push(rowsById[rootId]); seenClasses[rootId] = true;
                        }
                    });
                }

                if (teamMode) {
                    if (!userBelongsToParent(user, vm.studentCountSelectedParentClassId)) return;
                    var team = getUserTeam(user, vm.studentCountSelectedParentClassId);
                    if (team) row = rowsById[normalizeId(team.id)];
                    else {
                        row = rowsById.unassigned;
                        if (!row) {
                            row = createAttendanceStatisticRow('unassigned', 'Chưa xếp đội');
                            rowsById.unassigned = row;
                        }
                    }
                } else {
                    parentClass = getUserParentClass(user);
                    if (parentClass) row = rowsById[normalizeId(parentClass.id)];
                }

                if (!row && !extracurricularRows.length) return;
                var attendanceClassId = teamMode ? vm.studentCountSelectedParentClassId : parentClass && parentClass.id;
                var attendance = getStatisticAttendance(attendanceByUserId, user.id, row ? attendanceClassId : extracurricularRows[0].id);
                countStatisticStudent(result, user, attendance, teamIsExtracurricular || !row);
                if (row) { countStatisticStudent(row, user, attendance, teamIsExtracurricular); }
                angular.forEach(extracurricularRows, function (extraRow) {
                    countStatisticStudent(extraRow, user, getStatisticAttendance(attendanceByUserId, user.id, extraRow.id), true);
                });
            });

            angular.forEach(rowsById, function (row) {
                var target = !teamMode && isExtracurricularClass(findEnrollmentClass(row.id))
                    ? result.extracurricularClasses : result.classes;
                target.push(row);
            });
            function rowOrder(a, b) {
                if (a.id === 'unassigned') return 1;
                if (b.id === 'unassigned') return -1;
                return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
            }
            result.classes.sort(rowOrder);
            result.extracurricularClasses.sort(rowOrder);
            result.sections = [
                {title: vm.studentCountStatisticsResultTitle, rows: result.classes, label: teamMode ? 'Đội' : 'Lớp', attendance: teamIsExtracurricular ? 'Học ngoại khóa' : 'Đi học'},
                {title: 'Lớp ngoại khóa', rows: result.extracurricularClasses, label: 'Lớp', attendance: 'Học ngoại khóa'}
            ];
            return result;
        }

        vm.chooseStudentCountStatisticsMode = function (mode) {
            vm.studentCountStatisticsMode = mode;
            if (mode === 'class') {
                vm.studentCountSelectedClassIds = vm.studentCountParentClasses.map(function (item) {
                    return normalizeId(item.id);
                });
                vm.studentCountStatisticsStep = 'class-selection';
            } else {
                vm.studentCountSelectedParentClassId = null;
                vm.studentCountStatisticsStep = 'team-class-selection';
            }
        };

        vm.isAllStudentCountClassesSelected = function () {
            return vm.studentCountParentClasses.length > 0 &&
                vm.studentCountSelectedClassIds.length === vm.studentCountParentClasses.length;
        };

        vm.toggleAllStudentCountClasses = function () {
            vm.studentCountSelectedClassIds = vm.isAllStudentCountClassesSelected() ? [] :
                vm.studentCountParentClasses.map(function (item) { return normalizeId(item.id); });
        };

        vm.isStudentCountClassSelected = function (classId) {
            return vm.studentCountSelectedClassIds.indexOf(normalizeId(classId)) >= 0;
        };

        vm.toggleStudentCountClass = function (classId) {
            var id = normalizeId(classId);
            var index = vm.studentCountSelectedClassIds.indexOf(id);
            if (index >= 0) vm.studentCountSelectedClassIds.splice(index, 1);
            else if (id !== null) vm.studentCountSelectedClassIds.push(id);
        };

        vm.backStudentCountStatisticsStep = function () {
            if (vm.studentCountStatisticsStep === 'results') {
                vm.studentCountStatisticsStep = vm.studentCountStatisticsMode === 'team'
                    ? 'team-class-selection' : 'class-selection';
            } else {
                vm.studentCountStatisticsStep = 'mode';
                vm.studentCountStatisticsMode = null;
            }
        };

        vm.confirmStudentCountStatistics = function () {
            if (vm.studentCountStatisticsMode === 'class' && !vm.studentCountSelectedClassIds.length) {
                toastr.warning('Vui lòng chọn ít nhất một lớp.', 'Thông báo');
                return;
            }
            if (vm.studentCountStatisticsMode === 'team' &&
                normalizeId(vm.studentCountSelectedParentClassId) === null) {
                toastr.warning('Vui lòng chọn lớp muốn thống kê đội.', 'Thông báo');
                return;
            }

            var selectedDate = parseDateOnly(vm.attendanceDate);
            if (!selectedDate) {
                toastr.warning('Ngày thống kê không hợp lệ.', 'Thông báo');
                return;
            }

            var requestedClassIds = [];
            if (vm.studentCountStatisticsMode === 'team') {
                requestedClassIds = getClassAndDescendantIds(vm.studentCountSelectedParentClassId);
                var selectedParent = findEnrollmentClass(vm.studentCountSelectedParentClassId);
                vm.studentCountStatisticsResultTitle = 'Thống kê đội của lớp ' +
                    (selectedParent ? selectedParent.name : '');
            } else {
                angular.forEach(vm.studentCountSelectedClassIds, function (classId) {
                    angular.forEach(getClassAndDescendantIds(classId), function (id) {
                        if (requestedClassIds.indexOf(id) < 0) requestedClassIds.push(id);
                    });
                });
                vm.studentCountStatisticsResultTitle = 'Thống kê theo lớp';
            }

            var userFilter = {
                active: true,
                schoolId: vm.directorySchoolId,
                roles: [],
                groups: [],
                enrollmentClassIds: requestedClassIds
            };
            var attendanceFilter = {
                schoolId: vm.directorySchoolId,
                startDate: selectedDate.getTime(),
                endDate: selectedDate.getTime(),
                user: {person: {}}
            };

            vm.studentCountStatisticsLoading = true;
            vm.studentCountStatisticsError = '';
            vm.studentCountStatisticsStep = 'results';

            $q.all([
                service.getUsers(userFilter, 1, 100000),
                service.getPage(attendanceFilter, 1, 100000)
            ]).then(function (responses) {
                vm.studentCountStatistics = buildStudentCountStatistics(
                    responses[0] && angular.isArray(responses[0].content) ? responses[0].content : [],
                    responses[1] && angular.isArray(responses[1].content) ? responses[1].content : []
                );
                vm.studentCountStatisticsLoading = false;
            }, function () {
                vm.studentCountStatisticsLoading = false;
                vm.studentCountStatisticsError = 'Không tải được dữ liệu thống kê. Vui lòng thử lại.';
            });
        };

        vm.openStudentCountStatisticsModal = function () {
            var selectedDate = parseDateOnly(vm.attendanceDate);
            vm.studentCountParentClasses = getDirectorySchoolParentClasses();
            vm.studentCountSelectedClassIds = [];
            vm.studentCountSelectedParentClassId = null;
            vm.studentCountStatistics = createEmptyStudentCountStatistics();
            vm.studentCountStatisticsLoading = false;
            vm.studentCountStatisticsError = '';
            vm.studentCountStatisticsMode = null;
            vm.studentCountStatisticsStep = 'mode';
            vm.studentCountStatisticsDateText = selectedDate
                ? $filter('date')(selectedDate, 'dd/MM/yyyy') : '';

            vm.studentCountStatisticsModalInstance = modal.open({
                animation: true,
                templateUrl: 'student_count_statistics_modal.html',
                scope: $scope,
                size: 'lg'
            });
        };

        /**
         * New event account
         */
        vm.newObject = function () {

            vm.personDate.schoolId = vm.directorySchoolId;
            vm.personDate.attendanceClassId = vm.searchDto.user.person.enrollmentClassId || null;
            vm.personDate.isNew = true;
            // vm.personDate.userId = vm.currentUser.id;

            var modalInstance = modal.open({
                animation: true,
                templateUrl: 'edit_object_modal.html',
                scope: $scope,
                size: 'md',
                // backdrop: 'static',
            });

            modalInstance.result.then(function (confirm) {
                if (confirm == 'yes') {
                    service.saveObject(vm.personDate).then(function (data) {
                        vm.getPage();
                        vm.personDate = {};
                        if(data.message != null){
                            toastr.info(data.message, 'Notification');
                        }else{
                            toastr.error('Error.', 'Warning');
                        }

                    });


                }
            }, function () {
                vm.personDate = {};
            });
        };

        /**
         * Edit a account
         */
        $scope.editObject = function (id) {
            service.getOne(id).then(function (data) {
                vm.personDate = data;
                vm.personDate.isNew = false;
                var modalInstance = modal.open({
                    animation: true,
                    templateUrl: 'edit_object_modal.html',
                    scope: $scope,
                    size: 'md',
                    // backdrop: 'static',
                });

                modalInstance.result.then(function (confirm) {
                    if (confirm == 'yes') {
                        service.saveObject(vm.personDate).then(function (data) {
                            vm.getPage();
                            vm.personDate = {};
                            if(data.message != null){
                                toastr.info(data.message, 'Notification');
                            }else{
                                toastr.error('Error.', 'Warning');
                            }
                        });
                    }
                }, function () {
                    vm.personDate = {};
                });
            });
        };

        vm.confirmCheck = function () {


            // generateQrPro(vm.checkPerson.user.username, vm.logoUrl, { qrSize: 240 }).then(function (url) {
            //     $timeout(function () {
            //         vm.checkPerson.qrcodeByUsername = url;
            //     }, 0);
            // }).catch(function (e) {
            //     console.error('QR error:', e);
            // });

            var modalInstance = modal.open({
                animation: true,
                templateUrl: 'confirm_check_object_modal.html',
                scope: $scope,
                size: 'md',
                // backdrop: 'static',
            });

            modalInstance.result.then(function (confirm) {
                if (confirm == 'yes') {

                }
            }, function () {
            });
        };

        /**
         * Delete accounts
         */
        $scope.deleteObject = function (id) {
            var modalInstance = modal.open({
                animation: true,
                templateUrl: 'confirm_delete_modal.html',
                scope: $scope,
                size: 'md'
            });

            modalInstance.result.then(function (confirm) {
                if (confirm == 'yes') {
                    console.log(vm.selectedPersonDates);
                    service.deleteObject(id, function success() {
                        toastr.info('Bạn đã xóa thành công', 'Thông báo');
                        vm.getPage();
                    }, function failure() {
                        toastr.error('Có lỗi xảy ra khi xóa bản ghi.', 'Lỗi');
                    });
                }
            }, function () {
            });
        };

        vm.scanning = false;
        vm.status = "Idle";

        var html5QrCode = null;

        function updateStatus(msg) {
            vm.status = msg;
            $scope.$applyAsync();
        }

        // chống bắn nhiều lần liên tục
        var scanLock = false;
        var lastText = null;
        var lastAt = 0;

        vm.pendingCheckType = null;
        vm.qrAttendanceTypeModalInstance = null;

        // Shared QR schedule. Manual attendance deliberately bypasses these rules.
        vm.attendanceConfig = null;
        vm.attendanceConfigLoading = false;
        vm.attendanceConfigSaving = false;
        vm.attendanceConfigModalInstance = null;
        var attendanceClockOffsetMs = 0;
        var attendanceConfigRequest = null;

        vm.canManageAttendanceConfig = function () {
            return !!(vm.isRoleAdmin || vm.isRoleEducationManagerment);
        };

        vm.loadAttendanceConfig = function () {
            if (attendanceConfigRequest) return attendanceConfigRequest;
            vm.attendanceConfigLoading = true;
            attendanceConfigRequest = service.getAttendanceConfig().then(function (config) {
                if (!config || attendanceTimeMinutes(config.qrSwitchTime) === null) {
                    return $q.reject({message: 'Không tải được cấu hình giờ điểm danh.'});
                }
                vm.attendanceConfig = config;
                attendanceClockOffsetMs = config.serverTimeMillis != null && isFinite(Number(config.serverTimeMillis))
                    ? Number(config.serverTimeMillis) - Date.now() : 0;
                return config;
            }).finally(function () {
                vm.attendanceConfigLoading = false;
                attendanceConfigRequest = null;
            });
            return attendanceConfigRequest;
        };

        function attendanceTimeMinutes(value) {
            if (!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(value || ''))) return null;
            var parts = value.split(':');
            return Number(parts[0]) * 60 + Number(parts[1]);
        }

        vm.attendanceLateTime = function (start, minutes) {
            var startMinutes = attendanceTimeMinutes(start);
            if (startMinutes === null || minutes === null || minutes === undefined || minutes === '') return '';
            var threshold = startMinutes + Number(minutes);
            if (!isFinite(threshold) || threshold % 1 !== 0 || threshold < 0 || threshold >= 1440) return '';
            return ('0' + Math.floor(threshold / 60)).slice(-2) + ':' + ('0' + (threshold % 60)).slice(-2);
        };

        vm.openAttendanceConfig = function () {
            if (!vm.canManageAttendanceConfig() || vm.attendanceConfigModalInstance) return;
            return vm.loadAttendanceConfig().then(function (config) {
                if (vm.attendanceConfigModalInstance) return;
                vm.attendanceConfigDraft = angular.copy(config);
                vm.attendanceConfigError = '';
                vm.attendanceConfigModalInstance = modal.open({
                    animation: true,
                    templateUrl: 'attendance_config_modal.html',
                    scope: $scope,
                    size: 'md',
                    backdrop: 'static'
                });
                vm.attendanceConfigModalInstance.result.then(angular.noop, angular.noop).finally(function () {
                    vm.attendanceConfigModalInstance = null;
                });
            }).catch(function (error) {
                toastr.error(attendanceSaveErrorMessage(error), 'Cấu hình điểm danh');
            });
        };

        vm.saveAttendanceConfig = function () {
            if (!vm.canManageAttendanceConfig() || vm.attendanceConfigSaving) return;
            vm.attendanceConfigSaving = true;
            vm.attendanceConfigError = '';
            return service.saveAttendanceConfig(angular.copy(vm.attendanceConfigDraft)).then(function (config) {
                vm.attendanceConfig = config;
                vm.attendanceConfigModalInstance.close('saved');
                toastr.success('Đã lưu cấu hình điểm danh.', 'Thông báo');
            }).catch(function (error) {
                vm.attendanceConfigError = attendanceSaveErrorMessage(error);
            }).finally(function () {
                vm.attendanceConfigSaving = false;
            });
        };

        function vietnamTimeMinutes() {
            var now = new Date(Date.now() + attendanceClockOffsetMs + 7 * 60 * 60 * 1000);
            return now.getUTCHours() * 60 + now.getUTCMinutes();
        }

        function qrMassClosedMessage() {
            return 'QR Lễ đã khóa từ ' + vm.attendanceConfig.qrSwitchTime + '.';
        }

        function qrClassNotOpenMessage() {
            return 'QR Giáo lý và Ngoại khóa chỉ mở từ ' + vm.attendanceConfig.qrSwitchTime + '.';
        }

        vm.isMassAttendanceAllowed = function () {
            return !!vm.attendanceConfig && vietnamTimeMinutes() < attendanceTimeMinutes(vm.attendanceConfig.qrSwitchTime);
        };

        vm.isClassAttendanceAllowed = function () {
            return !!vm.attendanceConfig && vietnamTimeMinutes() >= attendanceTimeMinutes(vm.attendanceConfig.qrSwitchTime);
        };

        vm.openQrAttendanceTypeModal = function () {
            vm.pendingCheckType = null;
            vm.qrAttendanceTypeModalInstance = modal.open({
                animation: true,
                templateUrl: 'qr_attendance_type_modal.html',
                scope: $scope,
                size: 'md',
                backdrop: 'static'
            });

            vm.qrAttendanceTypeModalInstance.result.then(angular.noop, angular.noop).finally(function () {
                vm.qrAttendanceTypeModalInstance = null;
                vm.pendingCheckType = null;
            });
        };

        vm.confirmQrAttendanceType = function () {
            if (!vm.attendanceConfig) {
                toastr.warning('Vui lòng tải cấu hình giờ điểm danh trước khi mở camera.', 'Thông báo');
                return;
            }
            var selectedType = Number(vm.pendingCheckType);
            if (selectedType !== 1 && selectedType !== 2 && selectedType !== 3) {
                toastr.warning('Vui lòng chọn loại điểm danh.', 'Thông báo');
                return;
            }
            if (selectedType === 1 && !vm.isMassAttendanceAllowed()) {
                vm.pendingCheckType = null;
                toastr.warning(qrMassClosedMessage(), 'Thông báo');
                return;
            }
            if ((selectedType === 2 || selectedType === 3) && !vm.isClassAttendanceAllowed()) {
                vm.pendingCheckType = null;
                toastr.warning(qrClassNotOpenMessage(), 'Thông báo');
                return;
            }

            vm.checkType = selectedType;
            if (vm.qrAttendanceTypeModalInstance) {
                vm.qrAttendanceTypeModalInstance.close('confirmed');
            }
            $timeout(function () {
                vm.start();
            }, 150);
        };

        vm.toggleCamera = function () {
            if (vm.scanning) {
                vm.stop();
                return;
            }

            var selectedDate = parseDateOnly(vm.qrAttendanceDate);
            if (!selectedDate) {
                toastr.warning('Ngày điểm danh không hợp lệ. Vui lòng nhập theo định dạng dd/MM/yyyy.', 'Thông báo');
                return;
            }
            vm.qrAttendanceDate = selectedDate;
            return vm.loadAttendanceConfig().then(function () {
                vm.openQrAttendanceTypeModal();
            }).catch(function (error) {
                toastr.error(attendanceSaveErrorMessage(error), 'Không mở được điểm danh QR');
            });
        };

        vm.start = function () {

            if (!window.isSecureContext) {
                alert("Camera requires HTTPS.");
                updateStatus("Blocked: Not HTTPS.");
                return;
            }

            if (!window.Html5Qrcode) {
                alert("QR library failed to load.");
                updateStatus("Library not loaded.");
                return;
            }

            // nếu đang chạy rồi thì không start lại
            if (vm.scanning) return;

            vm.scanning = true;
            updateStatus("Starting camera...");

            html5QrCode = new Html5Qrcode("reader");

            html5QrCode.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: { width: 250, height: 250 } },
                function (decodedText) {

                    // khóa để tránh gọi save liên tục nhiều lần / 1 QR
                    var now = Date.now();
                    if (scanLock) return;

                    // chống trùng cùng mã trong vài giây (do camera đọc lặp)
                    if (decodedText === lastText && (now - lastAt) < 2500) return;

                    scanLock = true;
                    lastText = decodedText;
                    lastAt = now;

                    // gọi API / lưu
                    // nếu saveByScanQr trả về promise thì càng tốt
                    try {
                        // alert(decodedText);
                        var maybePromise = vm.saveByScanQr(decodedText);

                        // Chỉ mở khóa sau khi API đã trả về, kể cả thành công hay thất bại.
                        if (maybePromise && typeof maybePromise.then === "function") {
                            var releaseScanLock = function () {
                                setTimeout(function () { scanLock = false; }, 1200);
                            };
                            maybePromise.then(releaseScanLock, releaseScanLock);
                        } else {
                            // nếu không trả promise, vẫn mở khóa sau 1 chút
                            setTimeout(function () { scanLock = false; }, 1200);
                        }
                    } catch (e) {
                        scanLock = false;
                        alert("saveByScanQr error: " + (e && e.message ? e.message : e));
                    }

                    // ✅ QUAN TRỌNG: KHÔNG vm.stop() ở đây nữa
                    // camera vẫn chạy => iOS Safari sẽ không hỏi quyền lại
                }
            ).then(function () {
                updateStatus("Camera started. Point at QR code.");
            }).catch(function (err) {
                vm.scanning = false;
                updateStatus("Camera failed: " + err);
                alert("Camera failed: " + err);
            });
        };

        vm.stop = function () {
            if (!html5QrCode || !vm.scanning) return;

            updateStatus("Stopping camera...");

            html5QrCode.stop()
                .then(function () {
                    return html5QrCode.clear();
                })
                .finally(function () {
                    vm.scanning = false;
                    updateStatus("Stopped.");
                    $scope.$applyAsync();
                });
        };

        $scope.$on("$destroy", function () {
            if (vm.scanning) vm.stop();
        });

        //statusMass =>  1: có đi lễ ; 2: không đi lễ; 3: muộn; 5: ca đoàn; 6: Phép (lễ)

        //statusClass => 1: có đi học ; 2: không đi học; 3: muộn; 5: ca đoàn; 6: Phép (GL)

        vm.statusMasses = [
            {id: 1,name: "CÓ ĐI LỄ"},
            {id: 2,name: "KHÔNG ĐI LỄ"},
            {id: 3,name: "MUỘN"},
            {id: 5,name: "CA ĐOÀN"},
            {id: 6,name: "PHÉP (LỄ)"}
        ];

        vm.statusClasses = [
            {id: 1,name: "CÓ ĐI HỌC"},
            {id: 2,name: "KHÔNG ĐI HỌC"},
            {id: 3,name: "MUỘN"},
            {id: 5,name: "CA ĐOÀN"},
            {id: 6,name: "PHÉP (GL)"}
        ];

        vm.extraClasses = [
            {id: 1,name: "CÓ ĐI NK"},
            {id: 2,name: "KHÔNG ĐI NK"},
            {id: 3,name: "MUỘN"},
            {id: 5,name: "CA ĐOÀN"},
            {id: 6,name: "PHÉP (GL)"}
        ];

        vm.resetPersonDate = function (user,status,username) {
            vm.personDate = {};
            vm.personDate.schoolId = vm.directorySchoolId;
            vm.personDate.attendanceClassId = vm.searchDto.user.person.enrollmentClassId || null;
            vm.personDate.user = {};
            vm.personDate.user.username = username;
            if(user != null){
                vm.personDate.user.id = user.id;
            }

            // var now = new Date();

            if(vm.checkType == 1){ //điểm danh lễ
                // vm.personDate.timeGoToChurch = Date.parse(now);
                vm.personDate.statusMass = status;
            }
            if(vm.checkType == 2){ //điểm danh học GL
                // vm.personDate.timeGoToClass = Date.parse(now);
                vm.personDate.statusClass = status;
            }
            if(vm.checkType == 3){ //điểm danh học ngoại khóa
                // vm.personDate.timeGoToClass = Date.parse(now);
                vm.personDate.extraClass = status;
            }
            // alert(vm.personDate.user.username + "hehe");
        };

        vm.checkPerson = {};

        function applySavedPersonDate(target, data) {
            target.choirMember = data.choirMember;
            target.statusMass = data.statusMass;
            target.timeGoToChurch = data.timeGoToChurch;
            target.statusClass = data.statusClass;
            target.timeGoToClass = data.timeGoToClass;
            target.extraClass = data.extraClass;
            target.timeGoToExtraClass = data.timeGoToExtraClass;
            target.modifiedBy = data.modifiedBy;
            target.modifiedDate = data.modifiedDate;
        }

        function applyQrSavedAttendance(target, data, selectedType) {
            if (selectedType === 1) {
                target.statusMass = data.statusMass;
                target.timeGoToChurch = data.timeGoToChurch;
            } else if (selectedType === 2) {
                target.statusClass = data.statusClass;
                target.timeGoToClass = data.timeGoToClass;
            } else if (selectedType === 3) {
                target.extraClass = data.extraClass;
                target.timeGoToExtraClass = data.timeGoToExtraClass;
            }
            target.modifiedBy = data.modifiedBy;
            target.modifiedDate = data.modifiedDate;
        }

        function attendanceSaveErrorMessage(error) {
            if (error && error.data && error.data.message) return error.data.message;
            if (error && error.message) return error.message;
            return 'Điểm danh thất bại. Vui lòng kiểm tra ngày và thử lại.';
        }

        vm.saveByScanQr = function (username) {
            var normalizedUsername = String(username || '').trim();
            if (/^https?:\/\//i.test(normalizedUsername)) {
                var qrUrl;
                try { qrUrl = new window.URL(normalizedUsername); } catch (error) { }
                var allowedHost = qrUrl && (qrUrl.hostname === window.location.hostname || qrUrl.hostname === 'tnttphungkhoang.com' || /\.tnttphungkhoang\.com$/.test(qrUrl.hostname));
                if (!allowedHost || qrUrl.pathname !== '/hoa-thieng' || !/^#[A-Za-z0-9_-]{43}$/.test(qrUrl.hash)) {
                    toastr.error('Link QR học sinh không hợp lệ.', 'Điểm danh QR thất bại');
                    return $q.reject({message: 'Link QR học sinh không hợp lệ.'});
                }
                return service.resolveStudentQr(qrUrl.hash.slice(1)).then(function (data) {
                    return vm.saveByScanQr(data.studentCode);
                }, function (error) {
                    toastr.error('Không nhận diện được mã QR học sinh.', 'Điểm danh QR thất bại');
                    return $q.reject(error);
                });
            }
            var selectedDate = parseDateOnly(vm.qrAttendanceDate);
            var selectedType = Number(vm.checkType);

            if (!selectedDate) {
                var invalidDateMessage = 'Ngày điểm danh không hợp lệ.';
                return $q.reject({message: invalidDateMessage});
            }
            if (!normalizedUsername) {
                return $q.reject({message: 'Mã học sinh trong QR không hợp lệ.'});
            }
            if (selectedType !== 1 && selectedType !== 2 && selectedType !== 3) {
                return $q.reject({message: 'Vui lòng chọn loại điểm danh trước khi quét.'});
            }
            if (!vm.attendanceConfig) {
                return $q.reject({message: 'Chưa tải được cấu hình giờ điểm danh.'});
            }
            // The server checks the current schedule on every scan, including changes from another device.
            var request = {
                schoolId: vm.directorySchoolId,
                user: {username: normalizedUsername}
            };
            if (selectedType === 1) request.statusMass = 1;
            if (selectedType === 2) request.statusClass = 1;
            if (selectedType === 3) request.extraClass = 1;

            var attendanceDate = moment(selectedDate).format('YYYY-MM-DD');
            return service.saveByQr(request, attendanceDate).then(function (data) {
                if (!data || !data.id || !data.user) {
                    return $q.reject({message: 'Máy chủ không xác nhận được bản ghi điểm danh.'});
                }

                var selectedTypeSaved = vm.isAttendanceChecked(data, selectedType);
                if (!selectedTypeSaved) {
                    return $q.reject({message: 'Máy chủ chưa lưu đúng loại điểm danh đã chọn.'});
                }

                angular.forEach(vm.personDates || [], function (personDate) {
                    if (personDate && personDate.user &&
                        (!data.choirMember || String(personDate.id) === String(data.id)) &&
                        String(personDate.user.id) === String(data.user.id)) {
                        applyQrSavedAttendance(personDate, data, selectedType);
                    }
                });
                refreshAttendanceSummary();
                vm.personDate = {};
                vm.checkPerson = data;
                vm.checkPerson.status = selectedType === 1
                    ? data.statusMass
                    : (selectedType === 2 ? data.statusClass : data.extraClass);
                vm.checkPerson.qrCheckType = selectedType;
                if (data.qrAlreadyRecorded === true) {
                    var typeName = selectedType === 1 ? 'Lễ' : (selectedType === 2 ? 'Giáo lý' : 'Ngoại khóa');
                    toastr.info((data.user.username || normalizedUsername) + ' đã được điểm danh ' + typeName
                        + ' ngày ' + attendanceDate.split('-').reverse().join('/') + '.', 'Đã điểm danh trước đó');
                }
                vm.confirmCheck();
                return data;
            }).catch(function (error) {
                vm.personDate = {};
                var message = attendanceSaveErrorMessage(error);
                if (vm.scanning && /^QR (Lễ đã khóa|Giáo lý và Ngoại khóa chỉ mở)/.test(message)) {
                    vm.stop();
                }
                toastr.error(message, 'Điểm danh QR thất bại');
                return $q.reject(error);
            });
        };

        /**
         * Kiểm tra mục này đang được tính là "đã điểm danh" hay chưa.
         *
         * Lễ:
         *   1 = Có đi lễ, 3 = Muộn, 5 = Ca đoàn.
         *
         * Giáo lý / Ngoại khóa:
         *   1 = Có đi, 3 = Muộn.
         *
         * Các trạng thái null, 2 (không đi) và 6 (phép) được xem là
         * chưa điểm danh để nút màu xanh được hiển thị.
         */
        vm.isAttendanceChecked = function (personDate, checkType) {
            if (!personDate) {
                return false;
            }

            var status = null;

            if (checkType == 1) {
                status = personDate.statusMass;
            } else if (checkType == 2) {
                status = personDate.statusClass;
            } else if (checkType == 3) {
                status = personDate.extraClass;
            }

            status = parseInt(status, 10);

            if (checkType == 1) {
                return status === 1 || status === 3 || status === 5;
            }

            return status === 1 || status === 3;
        };

        /**
         * Chỉ dùng một nút:
         * - Chưa điểm danh: nút xanh, bấm để lưu trạng thái 1.
         * - Đã điểm danh: nút đỏ, bấm để hủy về trạng thái 2.
         */
        vm.toggleAttendanceByClick = function (personDate, user, checkType) {
            var nextStatus = vm.isAttendanceChecked(personDate, checkType)
                ? 2
                : 1;

            vm.saveByClick(personDate, user, checkType, nextStatus);
        };

        vm.saveByClick = function (personDate,user,checkType,status) {
            if (
                checkType == 3 &&
                vm.showExtraFeatures !== true
            ) {
                return;
            }

            // console.log(username);
            vm.checkType = checkType;
            vm.resetPersonDate(user,status,null);
            vm.personDate.id = personDate.id;
            vm.personDate.attendanceClassId = personDate.attendanceClassId || null;
            vm.personDate.description = personDate.description;

            return service.saveObject(vm.personDate).then(function (data) {
                // vm.getPage();
                applySavedPersonDate(personDate, data);
                refreshAttendanceSummary();
                // personDate = data;
                vm.personDate = {};
                // console.log(data);
                vm.checkPerson = data;
                if(checkType == 1){
                    vm.checkPerson.status = data.statusMass;
                }
                if(checkType == 2){
                    vm.checkPerson.status = data.statusClass;
                }
                if(checkType == 3){
                    vm.checkPerson.status = data.extraClass;
                }
                vm.confirmCheck();
                return data;
            }).catch(function (error) {
                vm.personDate = {};
                toastr.error(attendanceSaveErrorMessage(error), 'Điểm danh thất bại');
            });
        };

        vm.saveNote = function (personDate) {
            if (!personDate || !personDate.id) {
                toastr.warning('Không tìm thấy bản ghi để lưu ghi chú.', 'Thông báo');
                return;
            }

            personDate.savingNote = true;
            personDate.noteSaved = false;

            var noteObject = {
                id: personDate.id,
                description: personDate.description,
                user: {
                    id: personDate.user && personDate.user.id ? personDate.user.id : null
                }
            };

            service.saveObject(noteObject)
                .then(function (data) {
                    if (data) {
                        personDate.description = data.description;
                    }

                    personDate.noteSaved = true;

                    $timeout(function () {
                        personDate.noteSaved = false;
                    }, 1000);
                })
                .catch(function (err) {
                    console.error(err);
                    toastr.error('Lưu ghi chú thất bại.', 'Lỗi');
                })
                .finally(function () {
                    personDate.savingNote = false;
                });
        };

        vm.openPhotoPreview = function (user) {
            if (!user || !user.username) {
                return;
            }

            vm.photoPreviewUser = user;
            vm.photoPreviewUrl = settings.api.baseUrl + 'public/users/photo/' + user.username + '?v=' + new Date().getTime();

            $('#photoPreviewModal').modal('show');
        };

        vm.closePhotoPreview = function () {
            vm.photoPreviewUser = {};
            vm.photoPreviewUrl = null;
            $('#photoPreviewModal').modal('hide');
        };

        // vm.saveStatus = function (personDate) {
        //     service.saveObject(personDate).then(function (data) {
        //         // vm.getPage();
        //         // vm.personDate = {};
        //         // console.log(data);
        //         // vm.checkPerson = data;
        //         // vm.confirmCheck();
        //     });
        // };


        // var date = new Date();
        // vm.startDate = new Date();
        // vm.endDate = new Date();

        // vm.startDate.setHours(0, 0, 0, 0);
        // vm.endDate.setHours(0, 0, 0, 0);

        vm.setDateForBills = function () {
            var range = getSearchDateRange(vm.statStartDate, vm.statEndDate);
            if (!range) return false;

            vm.statStartDate = range.start;
            vm.statEndDate = range.end;

            return true;
        };

// Giữ hàm này để không lỗi nếu chỗ cũ nào còn gọi vm.statistics()
        vm.statistics = function () {
            vm.getPage();
        };

        function directoryAttendanceClasses() {
            return (vm.enrollmentClasses || []).filter(function (item) {
                return item && item.id != null && Number(item.schoolId) === Number(vm.directorySchoolId);
            }).sort(function (first, second) {
                return String(first.name || '').localeCompare(String(second.name || ''), 'vi');
            });
        }

        vm.hasSelectedAttendanceClass = function () {
            return (vm.attendanceClassSelection || []).some(function (item) {
                return item.selected === true && item.alreadyCreated !== true;
            });
        };

        vm.selectAllAvailableAttendanceClasses = function (selected) {
            angular.forEach(vm.attendanceClassSelection || [], function (item) {
                if (!item.alreadyCreated) { item.selected = selected === true; }
            });
        };

        vm.createCheckList = function () {
            var selectedDate = parseDateOnly(vm.setupAttendanceDate);
            if (!selectedDate) {
                toastr.warning('Vui lòng chọn ngày hợp lệ theo định dạng dd/MM/yyyy.', 'Thông báo');
                return;
            }
            vm.attendanceSetupSelectedDate = selectedDate;
            vm.attendanceClassSelection = [];
            vm.attendanceClassSelectionLoading = true;
            vm.attendanceClassCreationSaving = false;
            vm.attendanceClassSelectionError = '';
            vm.attendanceClassModalInstance = modal.open({
                animation: true,
                templateUrl: 'attendance_class_selection_modal.html',
                scope: $scope,
                size: 'md',
                backdrop: 'static'
            });
            vm.attendanceClassModalInstance.result.finally(function () {
                vm.attendanceClassModalInstance = null;
            });

            var attendanceDate = moment(selectedDate).format('YYYY-MM-DD');
            service.getAttendanceClassStatuses(attendanceDate, vm.directorySchoolId).then(function (statuses) {
                var statusByClassId = {};
                angular.forEach(angular.isArray(statuses) ? statuses : [], function (status) {
                    if (status && status.classId != null) { statusByClassId[String(status.classId)] = status; }
                });
                vm.attendanceClassSelection = directoryAttendanceClasses().map(function (item) {
                    var status = statusByClassId[String(item.id)] || {};
                    var totalStudents = Math.max(0, Number(status.totalStudents) || 0);
                    var existingStudents = Math.max(0, Number(status.existingStudents) || 0);
                    var alreadyCreated = totalStudents === 0 || existingStudents >= totalStudents;
                    return {
                        id: item.id,
                        name: item.name,
                        totalStudents: totalStudents,
                        existingStudents: Math.min(existingStudents, totalStudents),
                        missingStudents: Math.max(0, totalStudents - existingStudents),
                        alreadyCreated: alreadyCreated,
                        selected: !alreadyCreated
                    };
                });
            }, function () {
                vm.attendanceClassSelectionError = 'Không tải được trạng thái điểm danh của các lớp.';
            }).finally(function () {
                vm.attendanceClassSelectionLoading = false;
            });
        };

        vm.confirmCreateCheckList = function () {
            if (vm.attendanceClassSelectionLoading || vm.attendanceClassCreationSaving) { return; }
            var classIds = (vm.attendanceClassSelection || []).filter(function (item) {
                return item.selected === true && item.alreadyCreated !== true;
            }).map(function (item) { return item.id; });
            if (!classIds.length) {
                toastr.warning('Không còn lớp nào được chọn để tạo bảng điểm danh.', 'Thông báo');
                return;
            }
            var selectedDate = vm.attendanceSetupSelectedDate;
            var attendanceDate = moment(selectedDate).format('YYYY-MM-DD');
            vm.attendanceClassCreationSaving = true;
            blockUI.start();
            service.saveListByEnrollmentClasses({
                attendanceDate: attendanceDate,
                schoolId: vm.directorySchoolId,
                classIds: classIds
            }).then(function (reports) {
                vm.attendanceCreationReport = (angular.isArray(reports) ? reports : []).map(function (item) {
                    item = item || {};
                    item.totalStudents = Math.max(0, Number(item.totalStudents) || 0);
                    item.existingStudents = Math.max(0, Number(item.existingStudents) || 0);
                    item.createdStudents = Math.max(0, Number(item.createdStudents) || 0);
                    item.missingStudentNames = angular.isArray(item.missingStudentNames)
                        ? item.missingStudentNames.sort(function (first, second) {
                            return String(first || '').localeCompare(String(second || ''), 'vi');
                        }) : [];
                    item.complete = item.existingStudents >= item.totalStudents && item.missingStudentNames.length === 0;
                    return item;
                }).sort(function (first, second) {
                    return String(first.className || '').localeCompare(String(second.className || ''), 'vi');
                });
                vm.attendanceCreationReportDate = new Date(selectedDate);
                if (vm.attendanceClassModalInstance) { vm.attendanceClassModalInstance.close('created'); }
                vm.attendanceReportModalInstance = modal.open({
                    animation: true,
                    templateUrl: 'attendance_creation_report_modal.html',
                    scope: $scope,
                    size: 'md',
                    backdrop: 'static'
                });
                vm.attendanceReportModalInstance.result.finally(function () {
                    vm.attendanceReportModalInstance = null;
                });
                vm.attendanceDate = new Date(selectedDate);
                vm.getPage();
            }, function () {
                toastr.error('Tạo bảng điểm danh thất bại.', 'Lỗi');
            }).finally(function () {
                vm.attendanceClassCreationSaving = false;
                blockUI.stop();
            });
        };
        vm.checkType = null; // 1: Lễ, 2: Giáo lý, 3: Ngoại khóa
        vm.checkDate = new Date();

        vm.checkTypeChange = function () {
            if(vm.checkType == 1){
                vm.checkDate.setHours(8, 0, 0, 0);
            }
            if(vm.checkType == 2){
                vm.checkDate.setHours(9, 0, 0, 0);
            }
        };

        vm.startSetUp = false;
        vm.finishSetup = false;

        vm.setUpForChecking = function () {
            vm.finishSetup = true;
        };

        vm.statusMass = [
            {id:1}
        ];

        // =========================
        // EXPORT PNG / EXCEL
        // =========================

        vm.exportDateText = '';

        vm.exportDateText = '';
        vm.exportPreviewRows = [];
        vm.exportPreviewHeaders = [];

        vm.exportSelectedColumns = [];
        vm.exportAllRows = [];

        /*
         * Mặc định ẩn toàn bộ phần liên quan đến ngoại khóa.
         * Chỉ checkbox "HIỂN THỊ NGOẠI KHÓA" mới bật lại tất cả.
         */
        vm.showExtraFeatures = false;

        vm.showMass = true;
        vm.showClass = true;
        vm.showExtra = false;

        vm.onExtraFeatureVisibilityChange = function () {
            var enabled = vm.showExtraFeatures === true;

            /*
             * Phần thống kê dùng vm.showExtra.
             * Đồng bộ biến này với checkbox tổng.
             */
            vm.showExtra = enabled;

            /*
             * Ẩn/hiện các cột ngoại khóa trong modal xuất file.
             */
            angular.forEach(vm.exportColumns || [], function (col) {
                if (!col.extraOnly) {
                    return;
                }

                col.checked = enabled &&
                    col.defaultCheckedWhenExtraVisible === true;
            });

            if (angular.isFunction(vm.updateVisibleStatisticDates)) {
                vm.updateVisibleStatisticDates();
            }

            if (angular.isFunction(vm.refreshExportData)) {
                vm.refreshExportData();
            }
        };

        vm.exportColumns = [
            {
                key: 'stt',
                title: 'STT',
                checked: true,
                width: 8,
                align: 'center',
                getter: function (personDate, index) {
                    return index + 1;
                }
            },
            {
                key: 'fullName',
                title: 'TÊN',
                checked: true,
                width: 35,
                align: 'left',
                getter: function (personDate, index) {
                    return vm.getFullName(personDate);
                }
            },
            {
                key: 'birthDate',
                title: 'NGÀY SINH',
                checked: true,
                width: 15,
                align: 'center',
                getter: function (personDate, index) {
                    return vm.getBirthDateText(personDate);
                }
            },
            {
                key: 'mass',
                title: 'LỄ',
                checked: true,
                width: 18,
                align: 'center',
                getter: function (personDate, index) {
                    return vm.getStatusMassName(personDate.statusMass);
                },
                classGetter: function (personDate) {
                    return vm.getStatusMassClass(personDate.statusMass);
                },
                excelFillGetter: function (personDate) {
                    return vm.getExcelFillByStatus(personDate.statusMass);
                }
            },
            {
                key: 'class',
                title: 'GL',
                checked: true,
                width: 18,
                align: 'center',
                getter: function (personDate, index) {
                    return vm.getStatusClassName(personDate.statusClass);
                },
                classGetter: function (personDate) {
                    return vm.getStatusClassClass(personDate.statusClass);
                },
                excelFillGetter: function (personDate) {
                    return vm.getExcelFillByStatus(personDate.statusClass);
                }
            },
            {
                key: 'extraClass',
                title: 'NGOẠI KHÓA',
                checked: false,
                extraOnly: true,
                defaultCheckedWhenExtraVisible: true,
                width: 18,
                align: 'center',
                getter: function (personDate, index) {
                    return vm.getStatusExtraClassName(personDate.extraClass);
                },
                classGetter: function (personDate) {
                    return vm.getStatusExtraClassClass(personDate.extraClass);
                },
                excelFillGetter: function (personDate) {
                    return vm.getExcelFillByStatus(personDate.extraClass);
                }
            },
            {
                key: 'enrollmentClass',
                title: 'LỚP',
                checked: true,
                width: 15,
                align: 'center',
                getter: function (personDate, index) {
                    return vm.attendanceClassLabel(personDate);
                }
            },
            {
                key: 'description',
                title: 'GHI CHÚ',
                checked: true,
                width: 30,
                align: 'left',
                getter: function (personDate, index) {
                    return personDate ? (personDate.description || '') : '';
                }
            },
            {
                key: 'timeGoToChurch',
                title: 'GIỜ ĐI LỄ',
                checked: false,
                width: 20,
                align: 'center',
                getter: function (personDate, index) {
                    return personDate && personDate.timeGoToChurch
                        ? $filter('date')(personDate.timeGoToChurch, 'dd/MM/yyyy HH:mm')
                        : '';
                }
            },
            {
                key: 'timeGoToClass',
                title: 'GIỜ ĐI GL',
                checked: false,
                width: 20,
                align: 'center',
                getter: function (personDate, index) {
                    return personDate && personDate.timeGoToClass
                        ? $filter('date')(personDate.timeGoToClass, 'dd/MM/yyyy HH:mm')
                        : '';
                }
            },
            {
                key: 'timeGoToExtraClass',
                title: 'GIỜ ĐI NGOẠI KHÓA',
                checked: false,
                extraOnly: true,
                defaultCheckedWhenExtraVisible: false,
                width: 22,
                align: 'center',
                getter: function (personDate, index) {
                    return personDate && personDate.timeGoToExtraClass
                        ? $filter('date')(personDate.timeGoToExtraClass, 'dd/MM/yyyy HH:mm')
                        : '';
                }
            }
        ];

        vm.getSelectedExportColumns = function () {
            return (vm.exportColumns || []).filter(function (col) {
                if (col.extraOnly && vm.showExtraFeatures !== true) {
                    return false;
                }

                return col.checked;
            });
        };

        vm.moveExportColumnUp = function (index) {
            if (index <= 0) return;
            var temp = vm.exportColumns[index - 1];
            vm.exportColumns[index - 1] = vm.exportColumns[index];
            vm.exportColumns[index] = temp;
            vm.refreshExportData();
        };

        vm.moveExportColumnDown = function (index) {
            if (index >= vm.exportColumns.length - 1) return;
            var temp = vm.exportColumns[index + 1];
            vm.exportColumns[index + 1] = vm.exportColumns[index];
            vm.exportColumns[index] = temp;
            vm.refreshExportData();
        };

        vm.buildExportRows = function () {
            var selectedColumns = vm.getSelectedExportColumns();
            var rows = vm.getFilteredPersonDates() || [];

            return rows.map(function (personDate, rowIndex) {
                var item = {
                    _source: personDate
                };

                angular.forEach(selectedColumns, function (col) {
                    item[col.key] = col.getter(personDate, rowIndex);
                });

                return item;
            });
        };

        vm.refreshExportPreview = function () {
            var selectedColumns = vm.getSelectedExportColumns();
            vm.exportPreviewHeaders = selectedColumns;
            vm.exportPreviewRows = vm.buildExportRows().slice(0, 5);
        };

        vm.exportMode = 'excel';

        function openExportModalByMode(mode) {
            var rows = vm.getFilteredPersonDates();

            if (!rows || rows.length === 0) {
                toastr.warning('Không có dữ liệu để xuất.', 'Thông báo');
                return;
            }

            vm.exportMode = mode === 'image'
                ? 'image'
                : 'excel';

            vm.refreshExportData();

            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'export_attendance_modal.html',
                scope: $scope,
                size: 'lg',
                backdrop: 'static'
            });
        }

        vm.openExportExcelModal = function () {
            openExportModalByMode('excel');
        };

        vm.openExportImageModal = function () {
            openExportModalByMode('image');
        };

        /*
         * Giữ lại hàm cũ để các vị trí cũ nếu còn gọi sẽ không bị lỗi.
         */
        vm.openExportModal = function () {
            openExportModalByMode('excel');
        };

        $scope.$watch(function () {
            return (vm.exportColumns || []).map(function (col) {
                return col.checked ? '1' : '0';
            }).join('|');
        }, function () {
            vm.refreshExportData();
        });

        vm.getFilteredPersonDates = function () {
            var filteredRows = $filter('filter')(
                vm.personDates || [],
                vm.searchClient
            );

            /*
             * Xuất Excel/PNG và preview luôn theo đúng thứ tự
             * đang hiển thị ở bảng User.
             */
            return vm.sortPersonDatesLikeUserTable(filteredRows);
        };

        vm.getFullName = function (personDate) {
            if (!personDate || !personDate.user || !personDate.user.person) return '';
            return [
                personDate.user.person.patron || '',
                personDate.user.person.lastName || '',
                personDate.user.person.firstName || ''
            ].join(' ').replace(/\s+/g, ' ').trim();
        };

        vm.getBirthDateText = function (personDate) {
            if (!personDate || !personDate.user || !personDate.user.person || !personDate.user.person.birthDate) {
                return '';
            }
            return $filter('date')(personDate.user.person.birthDate, 'dd/MM/yyyy');
        };

        vm.getStatusMassName = function (status) {
            var map = {
                1: 'CÓ ĐI LỄ',
                2: 'KHÔNG ĐI LỄ',
                3: 'MUỘN',
                5: 'CA ĐOÀN',
                6: 'PHÉP (LỄ)'
            };
            return map[status] || '';
        };

        vm.getStatusClassName = function (status) {
            var map = {
                1: 'CÓ ĐI HỌC',
                2: 'KHÔNG ĐI HỌC',
                3: 'MUỘN',
                5: 'CA ĐOÀN',
                6: 'PHÉP (GL)'
            };
            return map[status] || '';
        };

        vm.getStatusMassClass = function (status) {
            if (status == 1) return 'status-class-green';
            if (status == 2) return 'status-class-red';
            if (status == 3) return 'status-class-late';
            if (status == 5) return 'status-class-info';
            if (status == 6) return 'status-class-warning';
            return '';
        };

        vm.getStatusClassClass = function (status) {
            if (status == 1) return 'status-class-green';
            if (status == 2) return 'status-class-red';
            if (status == 3) return 'status-class-late';
            if (status == 5) return 'status-class-info';
            if (status == 6) return 'status-class-warning';
            return '';
        };

        vm.getExcelFillByStatus = function (status) {
            if (status == 1) return 'E4FFF5';
            if (status == 2) return 'E87867';
            if (status == 5) return '17A2B8';
            if (status == 6) return 'FFC107';
            return null;
        };

        vm.getStatusExtraClassName = function (status) {
            var map = {
                1: 'CÓ ĐI HỌC',
                2: 'KHÔNG ĐI HỌC',
                3: 'MUỘN',
                5: 'CA ĐOÀN',
                6: 'PHÉP (NGOẠI KHÓA)'
            };
            return map[status] || '';
        };

        vm.getStatusExtraClassClass = function (status) {
            if (status == 1) return 'status-class-green';
            if (status == 2) return 'status-class-red';
            if (status == 3) return 'status-class-late';
            if (status == 5) return 'status-class-info';
            if (status == 6) return 'status-class-warning';
            return '';
        };

        vm.exportAttendancePng = function () {
            vm.refreshExportData();

            var exportEl = document.getElementById('attendance-export-wrapper');
            var rows = vm.getFilteredPersonDates();
            var selectedColumns = vm.exportSelectedColumns;

            if (!exportEl) {
                toastr.error('Không tìm thấy vùng export PNG.', 'Lỗi');
                return;
            }

            if (!rows || rows.length === 0) {
                toastr.warning('Không có dữ liệu để xuất.', 'Thông báo');
                return;
            }

            if (!selectedColumns.length) {
                toastr.warning('Vui lòng chọn ít nhất 1 cột.', 'Thông báo');
                return;
            }

            if (typeof html2canvas === 'undefined') {
                toastr.error('Thiếu thư viện html2canvas.', 'Lỗi');
                return;
            }

            vm.exportDateText = $filter('date')(new Date(), 'dd/MM/yyyy HH:mm:ss');

            blockUI.start();

            var oldDisplay = exportEl.style.display;
            exportEl.style.display = 'block';

            $timeout(function () {
                html2canvas(exportEl, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: '#ffffff'
                }).then(function (canvas) {
                    canvas.toBlob(function (blob) {
                        exportEl.style.display = oldDisplay || 'none';

                        if (!blob) {
                            blockUI.stop();
                            toastr.error('Xuất PNG thất bại.', 'Lỗi');
                            return;
                        }

                        saveAs(blob, 'diem-danh-' + $filter('date')(new Date(), 'dd-MM-yyyy-HH-mm-ss') + '.png');
                        blockUI.stop();
                        toastr.success('Xuất PNG thành công.', 'Thông báo');
                    });
                }).catch(function (err) {
                    console.error(err);
                    exportEl.style.display = oldDisplay || 'none';
                    blockUI.stop();
                    toastr.error('Xuất PNG thất bại.', 'Lỗi');
                });
            }, 300);
        };

        vm.exportAttendanceExcel = function () {
            var rows = vm.getFilteredPersonDates();
            vm.refreshExportData();
            var selectedColumns = vm.exportSelectedColumns;

            if (!rows || rows.length === 0) {
                toastr.warning('Không có dữ liệu để xuất.', 'Thông báo');
                return;
            }

            if (!selectedColumns.length) {
                toastr.warning('Vui lòng chọn ít nhất 1 cột.', 'Thông báo');
                return;
            }

            if (typeof ExcelJS === 'undefined') {
                toastr.error('Thiếu thư viện ExcelJS.', 'Lỗi');
                return;
            }

            blockUI.start();

            var workbook = new ExcelJS.Workbook();
            var worksheet = workbook.addWorksheet('DiemDanh');

            worksheet.columns = selectedColumns.map(function (col) {
                return {
                    header: col.title,
                    key: col.key,
                    width: col.width || 20
                };
            });

            var headerRow = worksheet.getRow(1);
            headerRow.eachCell(function (cell) {
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: '4472C4' }
                };
                cell.border = {
                    top: { style: 'thin', color: { argb: '000000' } },
                    left: { style: 'thin', color: { argb: '000000' } },
                    bottom: { style: 'thin', color: { argb: '000000' } },
                    right: { style: 'thin', color: { argb: '000000' } }
                };
            });
            headerRow.height = 24;

            angular.forEach(rows, function (personDate, index) {
                var rowData = {};

                angular.forEach(selectedColumns, function (col) {
                    rowData[col.key] = col.getter(personDate, index);
                });

                var row = worksheet.addRow(rowData);

                angular.forEach(selectedColumns, function (col, colIndex) {
                    var cell = row.getCell(colIndex + 1);

                    cell.alignment = {
                        vertical: 'middle',
                        horizontal: col.align || 'center',
                        wrapText: true
                    };

                    cell.border = {
                        top: { style: 'thin', color: { argb: '000000' } },
                        left: { style: 'thin', color: { argb: '000000' } },
                        bottom: { style: 'thin', color: { argb: '000000' } },
                        right: { style: 'thin', color: { argb: '000000' } }
                    };

                    if (col.excelFillGetter) {
                        var fillColor = col.excelFillGetter(personDate);
                        if (fillColor) {
                            cell.fill = {
                                type: 'pattern',
                                pattern: 'solid',
                                fgColor: { argb: fillColor }
                            };

                            if (fillColor === 'E87867' || fillColor === '17A2B8') {
                                cell.font = { color: { argb: 'FFFFFFFF' } };
                            }
                        }
                    }
                });

                row.height = 22;
            });

            workbook.xlsx.writeBuffer().then(function (buffer) {
                saveAs(
                    new Blob(
                        [buffer],
                        { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
                    ),
                    'diem-danh-' + $filter('date')(new Date(), 'dd-MM-yyyy-HH-mm-ss') + '.xlsx'
                );

                blockUI.stop();
                toastr.success('Xuất Excel thành công.', 'Thông báo');
            }).catch(function (err) {
                console.error(err);
                blockUI.stop();
                toastr.error('Xuất Excel thất bại.', 'Lỗi');
            });
        };

        vm.confirmExportExcel = function () {
            if (vm.modalInstance) {
                vm.modalInstance.close();
            }
            vm.exportAttendanceExcel();
        };

        vm.confirmExportPng = function () {
            if (vm.modalInstance) {
                vm.modalInstance.close();
            }
            vm.exportAttendancePng();
        };

        vm.refreshExportData = function () {
            var rows = vm.getFilteredPersonDates() || [];

            vm.exportSelectedColumns =
                vm.getSelectedExportColumns();

            vm.exportPreviewHeaders = vm.exportSelectedColumns.slice();

            vm.exportAllRows = rows.map(function (personDate, index) {
                var row = {
                    _source: personDate
                };

                angular.forEach(vm.exportSelectedColumns, function (col) {
                    row[col.key] = col.getter(personDate, index);
                });

                return row;
            });

            vm.exportPreviewRows = vm.exportAllRows.slice(0, 5);
        };


        //theo ngày
        vm.dailyStatisticDates = [];
        vm.dailyStatisticRows = [];
        vm.visibleStatisticDates = [];

        // Giữ lại 2 biến cũ để code cũ không bị lỗi
        vm.onlySundayColumns = false;
        vm.onlySaturdayColumns = false;

        // Checkbox 7 ngày
        vm.weekdayOptions = [
            { value: 0, label: 'Sun', checked: true },
            { value: 1, label: 'Mon', checked: true },
            { value: 2, label: 'Tue', checked: true },
            { value: 3, label: 'Wed', checked: true },
            { value: 4, label: 'Thu', checked: true },
            { value: 5, label: 'Fri', checked: true },
            { value: 6, label: 'Sat', checked: true }
        ];

        vm.loadDailyStatistics = function () {
            var range = getSearchDateRange(vm.statStartDate, vm.statEndDate);
            if (!range) return;

            vm.statStartDate = range.start;
            vm.statEndDate = range.end;

            var fromDate = new Date(range.start);
            var toDate = new Date(range.end);

            fromDate.setHours(0, 0, 0, 0);
            toDate.setHours(0, 0, 0, 0);

            if (fromDate > toDate) {
                toastr.warning("Từ ngày không được lớn hơn đến ngày", "Thông báo");
                return;
            }

            vm.dailyStatisticDates = buildDateColumns(fromDate, toDate);

            var search = angular.copy(vm.searchDto || {});
            search.attendanceClassId = normalizeId(search.user && search.user.person
                ? search.user.person.enrollmentClassId : null);

            if (search.group && search.group.id) {
                search.groupId = search.group.id;
            } else {
                search.groupId = null;
            }

            // Phần thống kê dùng khoảng ngày riêng
            search.startDate = fromDate.getTime();
            search.endDate = toDate.getTime();

            blockUI.start();

            service.getPage(search, 1, 10000)
                .then(function (data) {
                    var records = (data && data.content) ? data.content : [];

                    vm.dailyStatisticRows = buildStatisticRows(records, vm.dailyStatisticDates);
                    vm.updateVisibleStatisticDates();
                })
                .catch(function (err) {
                    console.error(err);
                    toastr.error('Tải thống kê thất bại.', 'Lỗi');
                })
                .finally(function () {
                    blockUI.stop();
                });
        };

        function buildDateColumns(fromDate, toDate) {
            var dates = [];
            var current = new Date(fromDate);

            while (current <= toDate) {
                var m = moment(current);
                var label = m.locale('en').format('ddd, DD/MM');
                label = label.charAt(0).toUpperCase() + label.slice(1);

                dates.push({
                    key: m.format('YYYY-MM-DD'),
                    label: label,
                    weekday: m.day(),
                    isSunday: m.day() === 0,
                    isSaturday: m.day() === 6
                });

                current.setDate(current.getDate() + 1);
            }

            return dates;
        }

        function getFullName(user) {
            if (!user || !user.person) return '';
            return [
                user.person.patron || '',
                user.person.lastName || '',
                user.person.firstName || ''
            ].join(' ').replace(/\s+/g, ' ').trim();
        }

        function buildStatisticRows(records, dateColumns) {
            var map = {};

            angular.forEach(records, function (item) {
                if (!item || !item.user || !item.user.person) return;

                var userId = item.user.id;
                var fullName = [
                    item.user.person.patron || '',
                    item.user.person.lastName || '',
                    item.user.person.firstName || ''
                ].join(' ').replace(/\s+/g, ' ').trim();

                if (!map[userId]) {
                    map[userId] = {
                        userId: userId,
                        fullName: fullName,
                        birthDate: item.user.person.birthDate ? moment(item.user.person.birthDate).format('DD/MM/YYYY') : '',
                        className: vm.attendanceClassLabel(item),

                        /*
                         * Giữ person và sort key để phần thống kê,
                         * Excel và ảnh dùng đúng thứ tự như bảng User.
                         */
                        _person: item.user.person,
                        nameSortKey: buildVietnameseNameSortKey(item.user.person),

                        days: {}
                    };

                    angular.forEach(dateColumns, function (d) {
                        map[userId].days[d.key] = {
                            mass: null,
                            class: null,
                            extra: null
                        };
                    });
                }

                var dateKey = null;

                if (item.createDate) {
                    dateKey = moment(item.createDate).format('YYYY-MM-DD');
                } else if (item.modifiedDate) {
                    dateKey = moment(item.modifiedDate).format('YYYY-MM-DD');
                }

                if (!dateKey || !map[userId].days[dateKey]) return;

                map[userId].days[dateKey] = {
                    mass: item.statusMass,
                    class: item.statusClass,
                    extra: item.extraClass
                };
            });

            var rows = Object.keys(map).map(function (key) {
                map[key].sundaySummary = buildSundaySummary(map[key].days, dateColumns);
                map[key].saturdaySummary = buildSaturdaySummary(map[key].days, dateColumns);
                map[key].rangeSummary = buildRangeSummary(map[key].days, dateColumns);
                map[key].visibleSummary = buildRangeSummary(map[key].days, dateColumns);
                return map[key];
            });

            return vm.sortStatisticRowsLikeUserTable(rows);
        }

        vm.showStat = false;

        function buildSundaySummary(days, dateColumns) {
            var summary = {
                massYes: 0,
                massTotal: 0,
                classYes: 0,
                classTotal: 0
            };

            angular.forEach(dateColumns, function (day) {
                if (!day.isSunday) return;

                var value = days[day.key];
                if (!value) return;

                // LỄ
                if (value.mass != null) {
                    summary.massTotal++;
                    if (value.mass == 1 || value.mass == 5) {
                        summary.massYes++;
                    }
                }

                // GIÁO LÝ
                if (value.class != null) {
                    summary.classTotal++;
                    if (value.class == 1) {
                        summary.classYes++;
                    }
                }
            });

            return summary;
        }

        function getSelectedWeekdayMap() {
            var map = {};
            var count = 0;

            angular.forEach(vm.weekdayOptions, function (day) {
                if (day.checked) {
                    map[day.value] = true;
                    count++;
                }
            });

            return {
                map: map,
                count: count
            };
        }

        vm.getVisibleStatisticDates = function () {
            return vm.visibleStatisticDates || [];
        };

        vm.updateVisibleStatisticDates = function () {
            if (!vm.dailyStatisticDates || !vm.dailyStatisticDates.length) {
                vm.visibleStatisticDates = [];
                vm.refreshVisibleSummaries();
                return;
            }

            var selected = getSelectedWeekdayMap();

            // Nếu bỏ hết tick thì không hiện cột ngày nào
            if (selected.count === 0) {
                vm.visibleStatisticDates = [];
                vm.onlySundayColumns = false;
                vm.onlySaturdayColumns = false;
                vm.refreshVisibleSummaries();
                return;
            }

            // Giữ mode cũ để không ảnh hưởng code export/style cũ
            vm.onlySundayColumns = selected.count === 1 && selected.map[0] === true;
            vm.onlySaturdayColumns = selected.count === 1 && selected.map[6] === true;

            vm.visibleStatisticDates = vm.dailyStatisticDates.filter(function (d) {
                return selected.map[d.weekday] === true;
            });

            vm.refreshVisibleSummaries();
        };

        vm.refreshVisibleSummaries = function () {
            angular.forEach(vm.dailyStatisticRows || [], function (row) {
                row.visibleSummary = buildRangeSummary(row.days || {}, vm.visibleStatisticDates || []);
            });
        };

        vm.showAllColumns = function () {
            angular.forEach(vm.weekdayOptions, function (day) {
                day.checked = true;
            });

            vm.onlySundayColumns = false;
            vm.onlySaturdayColumns = false;

            vm.updateVisibleStatisticDates();
        };

// Giữ lại để code cũ không lỗi nếu chỗ nào còn gọi
        vm.toggleOnlySundayColumns = function () {
            angular.forEach(vm.weekdayOptions, function (day) {
                day.checked = day.value === 0;
            });

            vm.updateVisibleStatisticDates();
        };

        vm.toggleOnlySaturdayColumns = function () {
            angular.forEach(vm.weekdayOptions, function (day) {
                day.checked = day.value === 6;
            });

            vm.updateVisibleStatisticDates();
        };

        function buildSaturdaySummary(days, dateColumns) {
            var summary = {
                massYes: 0,
                massTotal: 0,
                classYes: 0,
                classTotal: 0,
                extraYes: 0,
                extraTotal: 0
            };

            angular.forEach(dateColumns, function (day) {
                if (!day.isSaturday) return;

                var value = days[day.key];
                if (!value) return;

                // LỄ
                if (value.mass != null) {
                    summary.massTotal++;
                    if (value.mass == 1 || value.mass == 5) {
                        summary.massYes++;
                    }
                }

                // GIÁO LÝ
                if (value.class != null) {
                    summary.classTotal++;
                    if (value.class == 1) {
                        summary.classYes++;
                    }
                }

                // NGOẠI KHÓA
                if (value.extra != null) {
                    summary.extraTotal++;
                    if (value.extra == 1) {
                        summary.extraYes++;
                    }
                }
            });

            return summary;
        }

        vm.dayHasAnyVisibleData = function (day) {
            if (!vm.dailyStatisticRows || !vm.dailyStatisticRows.length) {
                return false;
            }

            for (var i = 0; i < vm.dailyStatisticRows.length; i++) {
                var row = vm.dailyStatisticRows[i];
                if (!row || !row.days || !row.days[day.key]) continue;

                var cell = row.days[day.key];

                if (vm.showMass && cell.mass != null) {
                    return true;
                }

                if (vm.showClass && cell.class != null) {
                    return true;
                }

                if (vm.showExtra && cell.extra != null) {
                    return true;
                }
            }

            return false;
        };

        function buildRangeSummary(days, dateColumns) {
            var summary = {
                massYes: 0,
                massTotal: 0,
                classYes: 0,
                classTotal: 0,
                extraYes: 0,
                extraTotal: 0
            };

            angular.forEach(dateColumns, function (day) {
                var value = days[day.key];
                if (!value) return;

                if (value.mass != null) {
                    summary.massTotal++;
                    if (value.mass == 1 || value.mass == 5) {
                        summary.massYes++;
                    }
                }

                if (value.class != null) {
                    summary.classTotal++;
                    if (value.class == 1) {
                        summary.classYes++;
                    }
                }

                if (value.extra != null) {
                    summary.extraTotal++;
                    if (value.extra == 1) {
                        summary.extraYes++;
                    }
                }
            });

            return summary;
        }

        vm.showAllColumns = function () {
            vm.onlySundayColumns = false;
            vm.onlySaturdayColumns = false;
            vm.updateVisibleStatisticDates();
        };

        vm.exportDailyStatisticExcel = async function () {
            vm.dailyStatisticRows = vm.sortStatisticRowsLikeUserTable(
                vm.dailyStatisticRows || []
            );

            if (!vm.dailyStatisticRows || !vm.dailyStatisticRows.length) {
                toastr.warning("Không có dữ liệu để xuất Excel", "Thông báo");
                return;
            }

            if (typeof ExcelJS === "undefined") {
                toastr.error("Thiếu thư viện ExcelJS", "Lỗi");
                return;
            }

            var workbook = new ExcelJS.Workbook();
            var worksheet = workbook.addWorksheet("Thong_ke_ngay");

            var visibleDates = vm.visibleStatisticDates || [];

            var headerRow1 = ["STT", "DANH SÁCH HỌC SINH", "NGÀY SINH", "LỚP"];
            var headerRow2 = ["", "", "", ""];

            angular.forEach(visibleDates, function (day) {
                headerRow1.push(day.label);

                var parts = [];
                if (vm.showMass) parts.push("Lễ");
                if (vm.showClass) parts.push("GL");
                if (vm.showExtra) parts.push("NK");

                headerRow2.push(parts.join(" | "));
            });

            headerRow1.push("Tổng kết ngày đã chọn");
            headerRow2.push("");

            worksheet.addRow(headerRow1);
            worksheet.addRow(headerRow2);

            angular.forEach(vm.dailyStatisticRows, function (row, index) {
                var excelRow = [];
                excelRow.push(index + 1);
                excelRow.push(row.fullName || "");
                excelRow.push(row.birthDate || "");
                excelRow.push(row.className || "");

                angular.forEach(visibleDates, function (day) {
                    var cell = (row.days && row.days[day.key]) ? row.days[day.key] : {};
                    var parts = [];

                    if (vm.showMass) {
                        parts.push((cell.mass == 1 || cell.mass == 5) ? "Có lễ" : "Không");
                    }
                    if (vm.showClass) {
                        parts.push(cell.class == 1 ? "Có GL" : "Không");
                    }
                    if (vm.showExtra) {
                        parts.push(cell.extra == 1 ? "Có NK" : "Không");
                    }

                    excelRow.push(parts.join("\n"));
                });

                var summaryText = [];
                var summary = row.visibleSummary || row.rangeSummary || {};

                if (vm.showMass) {
                    summaryText.push("Đi lễ " + (summary.massYes || 0) + "/" + (summary.massTotal || 0));
                }

                if (vm.showClass) {
                    summaryText.push("Đi học " + (summary.classYes || 0) + "/" + (summary.classTotal || 0));
                }

                if (vm.showExtra) {
                    summaryText.push("Ngoại khóa " + (summary.extraYes || 0) + "/" + (summary.extraTotal || 0));
                }

                excelRow.push(summaryText.join("\n"));
                worksheet.addRow(excelRow);
            });

            var columns = [
                { width: 8 },
                { width: 30 },
                { width: 14 },
                { width: 12 }
            ];

            for (var i = 0; i < visibleDates.length; i++) {
                columns.push({ width: 18 });
            }

            columns.push({ width: 22 });

            worksheet.columns = columns;

            // Style toàn bảng
            worksheet.eachRow(function (row, rowNumber) {
                row.eachCell(function (cell, colNumber) {
                    cell.border = {
                        top: { style: "thin" },
                        left: { style: "thin" },
                        bottom: { style: "thin" },
                        right: { style: "thin" }
                    };

                    cell.alignment = {
                        vertical: "middle",
                        horizontal: colNumber === 2 ? "left" : "center",
                        wrapText: true
                    };

                    if (rowNumber <= 2) {
                        cell.font = { bold: true };
                    }
                });
            });

            // Merge STT + tên
            worksheet.mergeCells(1, 1, 2, 1);
            worksheet.mergeCells(1, 2, 2, 2);
            worksheet.mergeCells(1, 3, 2, 3);
            worksheet.mergeCells(1, 4, 2, 4);

            // Style header ngày
            for (var c = 5; c <= 4 + visibleDates.length; c++) {
                var day = visibleDates[c - 5];
                var topCell = worksheet.getCell(1, c);
                var subCell = worksheet.getCell(2, c);

                if (day.isSunday) {
                    topCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFFFEAA7" }
                    };
                    subCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFFFEAA7" }
                    };
                } else if (day.isSaturday) {
                    topCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFE8F4FF" }
                    };
                    subCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFE8F4FF" }
                    };
                }
            }

            // Cột tổng kết cuối
            var summaryCol = 5 + visibleDates.length;
            worksheet.mergeCells(1, summaryCol, 2, summaryCol);
            var summaryHeaderCell = worksheet.getCell(1, summaryCol);
            summaryHeaderCell.font = { bold: true };

            if (vm.onlySundayColumns) {
                summaryHeaderCell.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: "FFEEF7FF" }
                };
            } else if (vm.onlySaturdayColumns) {
                summaryHeaderCell.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: "FFDFF0FF" }
                };
            } else {
                summaryHeaderCell.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: "FFF3F0FF" }
                };
            }

            // Tô màu thân bảng
            for (var r = 3; r <= worksheet.rowCount; r++) {
                for (var c2 = 3; c2 <= 2 + visibleDates.length; c2++) {
                    var d = visibleDates[c2 - 3];
                    var bodyCell = worksheet.getCell(r, c2);

                    if (d.isSunday) {
                        bodyCell.fill = {
                            type: "pattern",
                            pattern: "solid",
                            fgColor: { argb: "FFFFF7CC" }
                        };
                    } else if (d.isSaturday) {
                        bodyCell.fill = {
                            type: "pattern",
                            pattern: "solid",
                            fgColor: { argb: "FFE8F4FF" }
                        };
                    }
                }

                var summaryBodyCell = worksheet.getCell(r, summaryCol);
                if (vm.onlySundayColumns) {
                    summaryBodyCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFEEF7FF" }
                    };
                } else if (vm.onlySaturdayColumns) {
                    summaryBodyCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFDFF0FF" }
                    };
                } else {
                    summaryBodyCell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FFF3F0FF" }
                    };
                }
            }

            var buffer = await workbook.xlsx.writeBuffer();
            var blob = new Blob([buffer], {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            });

            saveAs(blob, buildDailyStatisticFileName("xlsx"));
        };

        vm.exportDailyStatisticImage = function () {
            vm.dailyStatisticRows = vm.sortStatisticRowsLikeUserTable(
                vm.dailyStatisticRows || []
            );

            if (!vm.dailyStatisticRows || !vm.dailyStatisticRows.length) {
                toastr.warning("Không có dữ liệu để xuất ảnh", "Thông báo");
                return;
            }

            if (typeof html2canvas === "undefined") {
                toastr.error("Thiếu thư viện html2canvas", "Lỗi");
                return;
            }

            /*
             * Chờ Angular cập nhật lại thứ tự DOM sau khi sort,
             * rồi mới chụp ảnh.
             */
            $timeout(function () {
                var table = document.getElementById("daily-statistic-wrapper");

                if (!table) {
                    toastr.error("Không tìm thấy bảng thống kê", "Lỗi");
                    return;
                }

                html2canvas(table, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: "#ffffff"
                }).then(function (canvas) {
                    var image = canvas.toDataURL("image/png");
                    var link = document.createElement("a");
                    link.href = image;
                    link.download = buildDailyStatisticFileName("png");
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                }).catch(function (err) {
                    console.error(err);
                    toastr.error("Xuất ảnh thất bại", "Lỗi");
                });
            }, 100);
        };

        function buildDailyStatisticFileName(ext) {
            var fromText = vm.startDate ? moment(vm.startDate).format("YYYYMMDD") : "from";
            var toText = vm.endDate ? moment(vm.endDate).format("YYYYMMDD") : "to";

            var mode = "toan_bo";
            if (vm.onlySundayColumns) {
                mode = "chu_nhat";
            } else if (vm.onlySaturdayColumns) {
                mode = "thu_7";
            }

            return "thong_ke_theo_ngay_" + mode + "_" + fromText + "_" + toText + "." + ext;
        }

        vm.getStatisticExcelHeaderStyle = function (day) {
            var style = {
                'text-align': 'center',
                'font-weight': 'bold',
                'border': '1px solid #000'
            };

            if (day && day.isSunday) {
                style['background'] = '#ffeaa7';
            } else if (day && day.isSaturday) {
                style['background'] = '#e8f4ff';
            }

            return style;
        };

        vm.getStatisticExcelCellStyle = function (day) {
            var style = {
                'text-align': 'center',
                'border': '1px solid #000',
                'vertical-align': 'top'
            };

            if (day && day.isSunday) {
                style['background'] = '#fff7cc';
            } else if (day && day.isSaturday) {
                style['background'] = '#e8f4ff';
            }

            return style;
        };

    }

})();
