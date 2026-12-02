/**
 * Created by bizic on 28/8/2016.
 */
(function () {
    'use strict';

    angular.module('Hrm.User').controller('UserController', UserController);

    UserController.$inject = [
        '$rootScope',
        '$scope',
        '$timeout',
        'settings',
        '$uibModal',
        'toastr',
        'blockUI',
        'bsTableAPI',
        'Utilities',
        'focus',
        'UserService',
        '$q',
        'Upload',
        '$cookies',
        '$filter'
    ];

    angular.module('Hrm.User').directive('cropperSource', ['$timeout', function ($timeout) {
        return {
            restrict: 'A',
            link: function (scope, element) {
                function onLoad() {
                    $timeout(function () {
                        if (scope.profilePhoto && scope.profilePhoto.initCropperFromElement) {
                            scope.profilePhoto.initCropperFromElement(element[0]);
                        }
                    }, 100);
                }

                element.on('load', onLoad);

                scope.$on('$destroy', function () {
                    element.off('load', onLoad);
                });
            }
        };
    }]);

    angular.module('Hrm.User').directive('myDatePicker', function () {
        return {
            restrict: 'A',
            require: '?ngModel',
            link: function (scope, element, attrs, ngModelController) {

                // Private variables
                var datepickerFormat = 'dd/mm/yyyy',
                    momentFormat = 'DD/MM/YYYY',
                    datepicker,
                    elPicker;

                // Init date picker and get objects http://bootstrap-datepicker.readthedocs.org/en/release/index.html
                datepicker = element.datepicker({
                    autoclose: true,
                    keyboardNavigation: false,
                    todayHighlight: true,
                    format: datepickerFormat
                });
                elPicker = datepicker.data('datepicker').picker;

                // Adjust offset on show
                datepicker.on('show', function (evt) {
                    elPicker.css('left', parseInt(elPicker.css('left')) + +attrs.offsetX);
                    elPicker.css('top', parseInt(elPicker.css('top')) + +attrs.offsetY);
                });

                // Only watch and format if ng-model is present https://docs.angularjs.org/api/ng/type/ngModel.NgModelController
                if (ngModelController) {
                    // So we can maintain time
                    var lastModelValueMoment;

                    ngModelController.$formatters.push(function (modelValue) {
                        //
                        // Date -> String
                        //

                        // Get view value (String) from model value (Date)
                        var viewValue,
                            m = moment(modelValue);
                        if (modelValue && m.isValid()) {
                            // Valid date obj in model
                            lastModelValueMoment = m.clone(); // Save date (so we can restore time later)
                            viewValue = m.format(momentFormat);
                        } else {
                            // Invalid date obj in model
                            lastModelValueMoment = undefined;
                            viewValue = undefined;
                        }

                        // Update picker
                        element.datepicker('update', viewValue);

                        // Update view
                        return viewValue;
                    });

                    ngModelController.$parsers.push(function (viewValue) {
                        //
                        // String -> Date
                        //

                        // Get model value (Date) from view value (String)
                        var modelValue,
                            m = moment(viewValue, momentFormat, true);
                        if (viewValue && m.isValid()) {
                            // Valid date string in view
                            if (lastModelValueMoment) { // Restore time
                                m.hour(lastModelValueMoment.hour());
                                m.minute(lastModelValueMoment.minute());
                                m.second(lastModelValueMoment.second());
                                m.millisecond(lastModelValueMoment.millisecond());
                            }
                            modelValue = m.toDate();
                        } else {
                            // Invalid date string in view
                            modelValue = undefined;
                        }

                        // Update model
                        return modelValue;
                    });

                    datepicker.on('changeDate', function (evt) {
                        // Only update if it's NOT an <input> (if it's an <input> the datepicker plugin trys to cast the val to a Date)
                        if (evt.target.tagName !== 'INPUT') {
                            ngModelController.$setViewValue(moment(evt.date).format(momentFormat)); // $seViewValue basically calls the $parser above so we need to pass a string date value in
                            ngModelController.$render();
                        }
                    });
                }

            }
        };
    });

    function UserController($rootScope, $scope, $timeout, settings, modal, toastr, blockUI, bsTableAPI, utils, focus, service,$q,Upload,$cookies,$filter) {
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

        vm.isIeltsRoomDomain = isIeltsRoomDomain();
        vm.directorySchoolId = vm.isIeltsRoomDomain ? 1 : 2;
        vm.directorySchoolName = vm.directorySchoolId === 1
            ? 'IELTS ROOM'
            : 'TNTT PHÙNG KHOANG';

        // window.addEventListener('beforeunload', function (e) {
        //     // Cancel the event
        //     e.preventDefault(); // If you prevent default behavior in Mozilla Firefox prompt will always be shown
        //     // Chrome requires returnValue to be set
        //     e.returnValue = '';
        // });

        // search user by username
        /*
         * Mặc định chỉ hiển thị người dùng đang kích hoạt.
         *
         * - Checkbox chưa tích: active = true.
         * - Checkbox đã tích: active = null để backend trả về cả active=true và active=false.
         */
        vm.showInactiveUsers = false;
        vm.showUnassignedStudents = false;

        vm.filter = {
            keyword: '',
            active: true,
            roles: [],
            groups: [],
            filtered: 0
        };

        // Khoảng ngày nhập học được hiểu là khoảng createDate của tài khoản.
        vm.createdDateFrom = null;
        vm.createdDateTo = null;
        vm.appliedCreatedDateFrom = null;
        vm.appliedCreatedDateTo = null;

        // Trường được chọn theo domain hiện tại để danh sách và bộ lọc luôn đồng bộ.
        vm.advancedSearchSchools = [
            {id: vm.directorySchoolId, name: vm.directorySchoolName}
        ];

        vm.advancedSearchApplied = {
            active: false,
            schoolId: vm.directorySchoolId,
            startDate: null,
            endDate: null,
            classIds: []
        };

        vm.advancedSearchDraft = {
            schoolId: vm.directorySchoolId,
            startDate: null,
            endDate: null,
            classIds: []
        };

        vm.changeInactiveUsersVisibility = function () {
            vm.filter.active = vm.showInactiveUsers === true
                ? null
                : true;

            vm.search();
        };

        vm.changeUnassignedStudentsVisibility = function () {
            if (vm.isIeltsRoomDomain && vm.showUnassignedStudents === true) {
                vm.filter.enrollmentClass = null;
                vm.advancedSearchApplied = {
                    active: false,
                    schoolId: vm.directorySchoolId,
                    startDate: null,
                    endDate: null,
                    classIds: []
                };
                vm.appliedCreatedDateFrom = null;
                vm.appliedCreatedDateTo = null;
            }
            vm.search();
        };

        vm.filterQuickEnrollmentClass = function (enrollmentClass) {
            return enrollmentClass && Number(enrollmentClass.schoolId) === vm.directorySchoolId &&
                (vm.isIeltsRoomDomain || (enrollmentClass.staffClass === true) === (vm.directoryAccountType === 'STAFF'));
        };

        vm.searchByQuickEnrollmentClass = function () {
            /*
             * Tìm nhanh theo một lớp sẽ thay thế bộ lọc nâng cao, tránh trường
             * hợp hai danh sách lớp và hai khoảng ngày cùng được áp dụng.
             */
            vm.advancedSearchApplied = {
                active: false,
                schoolId: vm.directorySchoolId,
                startDate: null,
                endDate: null,
                classIds: []
            };
            vm.appliedCreatedDateFrom = null;
            vm.appliedCreatedDateTo = null;
            vm.search();
        };

        vm.user = {};
        vm.users = [];
        vm.selectedUsers = [];

        // TNTT profile: member type, student branch, and rank are independent of account permissions.
        vm.tnttMemberTypes = [
            {code: 'DOAN_SINH', name: 'Đoàn sinh'},
            {code: 'DU_TRUONG', name: 'Dự trưởng'},
            {code: 'HUYNH_TRUONG', name: 'Huynh trưởng'},
            {code: 'TRO_TA', name: 'Trợ tá'},
            {code: 'TRO_UY', name: 'Trợ úy'},
            {code: 'TUYEN_UY', name: 'Tuyên úy'}
        ];
        vm.tnttBranches = [
            {code: 'CHIEN_CON', name: 'Chiên con'},
            {code: 'AU_NHI', name: 'Ấu nhi'},
            {code: 'THIEU_NHI', name: 'Thiếu nhi'},
            {code: 'NGHIA_SI', name: 'Nghĩa sĩ'},
            {code: 'HIEP_SI', name: 'Hiệp sĩ'}
        ];
        vm.tnttLevels = [
            {value: 1, name: 'Cấp I'},
            {value: 2, name: 'Cấp II'},
            {value: 3, name: 'Cấp III'}
        ];
        vm.tnttLeaderLevels = vm.tnttLevels.concat([{value: 4, name: 'Đặc cấp'}]);

        function tnttOptionName(options, value, key) {
            for (var i = 0; i < options.length; i++) {
                if (options[i][key] === value) return options[i].name;
            }
            return '';
        }

        vm.getTnttMemberTypeName = function (person) {
            return tnttOptionName(vm.tnttMemberTypes, (person || {}).tnttMemberType, 'code');
        };
        vm.getTnttBranchName = function (person) {
            return person && person.tnttMemberType === 'DOAN_SINH'
                ? tnttOptionName(vm.tnttBranches, person.tnttBranch, 'code') : '';
        };
        vm.getTnttLevelName = function (person) {
            if (!person) return '';
            var options = person.tnttMemberType === 'HUYNH_TRUONG' ? vm.tnttLeaderLevels
                : person.tnttMemberType === 'DOAN_SINH' ? vm.tnttLevels : [];
            return tnttOptionName(options, person.tnttLevel, 'value');
        };
        vm.getTnttProfileLabel = function (user) {
            var person = (user || {}).person || {};
            var name = vm.getTnttBranchName(person) || vm.getTnttMemberTypeName(person);
            var rank = vm.getTnttLevelName(person);
            return name ? name + (rank ? ' — ' + rank : '') : '';
        };
        vm.getTnttSortValue = function (person) {
            person = person || {};
            var typeIndex = vm.tnttMemberTypes.map(function (item) { return item.code; })
                .indexOf(person.tnttMemberType);
            if (typeIndex < 0) return 9999;
            var branchIndex = vm.tnttBranches.map(function (item) { return item.code; })
                .indexOf(person.tnttBranch);
            return typeIndex * 1000 + (branchIndex < 0 ? 9 : branchIndex) * 10 + (person.tnttLevel || 0);
        };
        vm.changeTnttMemberType = function (person) {
            person = person || vm.user.person;
            person.tnttBranch = null;
            person.tnttLevel = null;
        };
        vm.changeTnttBranch = function (person) {
            (person || vm.user.person).tnttLevel = null;
        };
        vm.getTnttProfileError = function (person) {
            person = person || {};
            var type = person.tnttMemberType || null;
            var branch = person.tnttBranch || null;
            var level = person.tnttLevel == null ? null : person.tnttLevel;
            var error = '';
            if (type && !vm.getTnttMemberTypeName(person)) error = 'Thành phần TNTT không hợp lệ.';
            else if (branch && !vm.getTnttBranchName(person)) error = 'Ngành sinh hoạt chỉ áp dụng cho đoàn sinh và phải là ngành hợp lệ.';
            else if (level != null && !vm.getTnttLevelName(person)) error = 'Cấp TNTT không phù hợp với thành phần đã chọn.';
            else if (type === 'DOAN_SINH' && level != null && !branch) error = 'Vui lòng chọn ngành trước khi chọn cấp đoàn sinh.';
            return error;
        };
        vm.validateTnttProfile = function () {
            if (vm.isIeltsRoomDomain) return true;
            var person = vm.user.person || {};
            var error = vm.getTnttProfileError(person);
            if (error) { toastr.error(error, 'Thông báo'); return false; }
            // Send explicit null when clearing a field, including the empty select option.
            person.tnttMemberType = person.tnttMemberType || null;
            person.tnttBranch = person.tnttBranch || null;
            person.tnttLevel = person.tnttLevel == null ? null : person.tnttLevel;
            return true;
        };
        // End TNTT profile.

        // TNTT bulk editor.
        var tnttFields = ['tnttMemberType', 'tnttBranch', 'tnttLevel'];
        vm.tnttBulkMemberTypes = [{code: '__CLEAR__', name: 'Xóa thành phần'}].concat(vm.tnttMemberTypes);
        vm.tnttBulkBranches = [{code: '__CLEAR__', name: 'Xóa ngành'}].concat(vm.tnttBranches);
        vm.tnttBulkLevels = [{value: '__CLEAR__', name: 'Xóa cấp'}].concat(vm.tnttLeaderLevels);
        function copyTnttProfile(person) {
            person = person || {};
            return {
                tnttMemberType: person.tnttMemberType || null,
                tnttBranch: person.tnttBranch || null,
                tnttLevel: person.tnttLevel == null ? null : person.tnttLevel
            };
        }
        vm.canEditTntt = function () {
            return !vm.isIeltsRoomDomain && !!(vm.isRoleAdmin || vm.isRoleStudentManagerment || vm.isRoleEducationManagerment);
        };
        vm.openTnttBulkModal = function () {
            if (!vm.canEditTntt() || (vm.tnttBulk && vm.tnttBulk.saving)) return;
            vm.tnttBulk = {
                rows: vm.getDisplayedUsers().map(function (user) {
                    var person = user.person || {};
                    return {
                        id: user.id,
                        name: ((person.lastName || '') + ' ' + (person.firstName || '')).trim()
                            || person.displayName || user.username,
                        username: user.username,
                        birthDate: person.birthDate,
                        profile: copyTnttProfile(person),
                        original: copyTnttProfile(person),
                        edit: {tnttMemberType: false, tnttBranch: false, tnttLevel: false},
                        error: '', saved: false
                    };
                }),
                columns: {tnttMemberType: false, tnttBranch: false, tnttLevel: false},
                editAll: false,
                values: {tnttMemberType: null, tnttBranch: null, tnttLevel: null},
                saving: false, completed: 0, total: 0, message: ''
            };
            vm.tnttBulkModalInstance = modal.open({
                animation: true, templateUrl: 'tntt_bulk_modal.html', scope: $scope,
                size: 'lg', windowClass: 'tntt-bulk-window', backdrop: 'static', keyboard: false
            });
        };
        function syncTnttEditAll() {
            vm.tnttBulk.editAll = tnttFields.every(function (field) { return vm.tnttBulk.columns[field]; });
        }
        vm.toggleTnttEditAll = function () {
            if (vm.tnttBulk.saving) return;
            tnttFields.forEach(function (field) {
                vm.tnttBulk.columns[field] = vm.tnttBulk.editAll;
                vm.tnttBulk.rows.forEach(function (row) { row.edit[field] = vm.tnttBulk.editAll; });
            });
        };
        vm.toggleTnttColumn = function (field) {
            if (vm.tnttBulk.saving || tnttFields.indexOf(field) < 0) return;
            vm.tnttBulk.rows.forEach(function (row) { row.edit[field] = vm.tnttBulk.columns[field]; });
            syncTnttEditAll();
        };
        vm.syncTnttColumn = function (field) {
            vm.tnttBulk.columns[field] = vm.tnttBulk.rows.length > 0 && vm.tnttBulk.rows.every(function (row) {
                return row.edit[field];
            });
            syncTnttEditAll();
        };
        vm.applyTnttColumnValue = function (field) {
            var bulk = vm.tnttBulk;
            if (!vm.canEditTntt() || bulk.saving || tnttFields.indexOf(field) < 0 || !bulk.columns[field]) return;
            var value = bulk.values[field];
            if (value == null) return;
            var optionKey = field === 'tnttLevel' ? 'value' : 'code';
            var options = field === 'tnttMemberType' ? vm.tnttBulkMemberTypes
                : field === 'tnttBranch' ? vm.tnttBulkBranches : vm.tnttBulkLevels;
            var label = tnttOptionName(options, value, optionKey);
            if (!label) return;
            if (value === '__CLEAR__') value = null;
            var applied = 0;
            bulk.rows.forEach(function (row) {
                var profile = copyTnttProfile(row.profile);
                // Apply only where the chosen value is valid; leave other member types unchanged.
                if (field === 'tnttBranch' && profile.tnttMemberType !== 'DOAN_SINH') return;
                if (field === 'tnttLevel' && profile.tnttMemberType !== 'DOAN_SINH'
                    && profile.tnttMemberType !== 'HUYNH_TRUONG') return;
                if (profile[field] !== value) {
                    profile[field] = value;
                    if (field === 'tnttMemberType') vm.changeTnttMemberType(profile);
                    if (field === 'tnttBranch') vm.changeTnttBranch(profile);
                }
                if (vm.getTnttProfileError(profile)) return;
                applied++;
                if (tnttFields.some(function (key) { return profile[key] !== row.profile[key]; })) {
                    row.profile = profile;
                    vm.tnttDraftChanged(row);
                }
            });
            bulk.values[field] = null;
            var skipped = bulk.rows.length - applied;
            bulk.message = 'Đã áp dụng “' + label + '” cho ' + applied + '/' + bulk.rows.length + ' học sinh.'
                + (skipped ? ' ' + skipped + ' dòng không phù hợp được giữ nguyên.' : '')
                + ' Bấm Lưu thay đổi để ghi dữ liệu.';
        };
        vm.tnttRowChanged = function (row) {
            var current = copyTnttProfile(row.profile);
            return tnttFields.some(function (field) { return current[field] !== row.original[field]; });
        };
        vm.tnttChangedCount = function () {
            return vm.tnttBulk ? vm.tnttBulk.rows.filter(vm.tnttRowChanged).length : 0;
        };
        vm.tnttDraftChanged = function (row) {
            row.error = ''; row.saved = false; vm.tnttBulk.message = '';
        };
        vm.closeTnttBulkModal = function () {
            if (!vm.tnttBulk.saving) vm.tnttBulkModalInstance.dismiss();
        };
        vm.saveTnttBulk = function () {
            if (!vm.canEditTntt() || vm.tnttBulk.saving) return;
            var bulk = vm.tnttBulk;
            var changed = bulk.rows.filter(vm.tnttRowChanged);
            if (!changed.length) return;
            var invalid = false;
            changed.forEach(function (row) {
                row.error = vm.getTnttProfileError(row.profile);
                if (row.error) invalid = true;
            });
            if (invalid) {
                bulk.message = 'Vui lòng kiểm tra các dòng báo lỗi trước khi lưu.';
                return;
            }
            bulk.saving = true; bulk.completed = 0; bulk.total = changed.length; bulk.message = '';
            var saved = 0;
            // Sequential requests keep server load bounded and allow failed rows to be retried independently.
            var queue = $q.when();
            changed.forEach(function (row) {
                queue = queue.then(function () {
                    var current = copyTnttProfile(row.profile);
                    var patch = {};
                    tnttFields.forEach(function (field) {
                        if (current[field] !== row.original[field]) patch[field] = current[field];
                    });
                    // Re-selecting the same rank after changing branch/type must still persist that rank.
                    if (patch.hasOwnProperty('tnttMemberType') || patch.hasOwnProperty('tnttBranch'))
                        patch.tnttLevel = current.tnttLevel;
                    return service.saveTnttProfile(row.id, patch).then(function (person) {
                        row.profile = copyTnttProfile(person);
                        row.original = copyTnttProfile(person);
                        row.error = ''; row.saved = true; saved++;
                        vm.users.forEach(function (user) {
                            if (user.id !== row.id) return;
                            user.person = user.person || {};
                            tnttFields.forEach(function (field) { user.person[field] = row.profile[field]; });
                        });
                    }, function (response) {
                        row.error = response && response.data && response.data.message
                            || 'Không lưu được. Vui lòng thử lại.';
                    }).finally(function () { bulk.completed++; });
                });
            });
            return queue.finally(function () {
                bulk.saving = false;
                var failed = changed.length - saved;
                bulk.message = 'Đã lưu ' + saved + '/' + changed.length + ' học sinh.'
                    + (failed ? ' ' + failed + ' dòng chưa lưu; bấm Lưu để thử lại.' : '');
                if (!failed) toastr.success(bulk.message, 'Thông báo');
            });
        };
        // End TNTT bulk editor.

		vm.vocabularyLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
		vm.showVocabularyExperienceSection = [
			'ieltsroom.com',
			'www.ieltsroom.com',
			'localhost',
			'127.0.0.1',
			'::1',
			'[::1]'
		].indexOf(String(window.location.hostname || '').toLowerCase()) !== -1;

		function getVocabularyTotalWords(user) {
			if (user && user.totalVocabularyWordsLearned != null) {
				return Math.max(0, Number(user.totalVocabularyWordsLearned) || 0);
			}

			return Math.max(0, Number((user || {}).vocabularyExperienceLevel) || 0) * 1000 +
				Math.max(0, Number((user || {}).vocabularyExperienceWords) || 0);
		}

		vm.getVocabularyExperienceLevel = function (user) {
			return Math.floor(getVocabularyTotalWords(user || vm.user) / 1000);
		};

		vm.getVocabularyExperienceWords = function (user) {
			return getVocabularyTotalWords(user || vm.user) % 1000;
		};

		vm.getVocabularyExperienceThreshold = function () {
			return 1000;
		};

		vm.getVocabularyExperiencePercent = function (user) {
			var threshold = vm.getVocabularyExperienceThreshold();
			return threshold > 0
				? Math.min(100, Math.round(vm.getVocabularyExperienceWords(user) * 100 / threshold))
				: 0;
		};


        
        vm.enrollmentClasses = [
            // {id: 14, name: "CHIÊN CON 1", old: "DCN1"},
            // {id: 15, name: "CHIÊN CON 2", old: "DNC2"},
            // {id: 16, name: "CHIÊN CON 3", old: "DCN3"},
            // {id: 17, name: "ẤU NHI 1", old: "HATT1"},
            // {id: 18, name: "ẤU NHI 2", old: "HATT2"},
            // {id: 19, name: "ẤU NHI 3", old: "HATT3"},
            // {id: 20, name: "Thiếu nhi 1", old: "TS1"},
            // {id: 21, name: "Thiếu nhi 2", old: "TS2"},
            // {id: 22, name: "Thiếu nhi 3", old: "TS3"},
            // {id: 23, name: "Nghĩa sĩ 1", old: "TS3"},
            //
            //
            //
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
            // {id: 24, name: "KHÁC"}

        ];
        vm.enrollmentClassesLoading = false;
        vm.enrollmentClassesError = false;
        vm.loadEnrollmentClasses = function () {
            if (vm.enrollmentClassesLoading) { return; }
            vm.enrollmentClassesLoading = true;
            vm.enrollmentClassesError = false;
            return service.getEnrollmentClassTree(vm.directorySchoolId).then(function (data) {
                vm.enrollmentClasses = angular.isArray(data) ? data : [];
                prepareEnrollmentClassTree();
            }).catch(function () {
                vm.enrollmentClassesError = true;
            }).finally(function () {
                vm.enrollmentClassesLoading = false;
            });
        };
        vm.loadEnrollmentClasses();

		function prepareEnrollmentClassTree() {
			var byId = {};
			angular.forEach(vm.enrollmentClasses, function (item) {
				byId[toNumberOrNull(item.id)] = item;
			});

			function getLabel(item, visited) {
				if (!item) {
					return '';
				}
				if (item.treeLabel) {
					return item.treeLabel;
				}
				visited = visited || {};
				if (visited[item.id]) {
					return item.name || '';
				}
				visited[item.id] = true;
				var parent = item.parentId ? byId[toNumberOrNull(item.parentId)] : null;
				item.treeLabel = parent
					? getLabel(parent, visited) + ' / ' + (item.name || '')
					: (item.name || '');
				return item.treeLabel;
			}

			angular.forEach(vm.enrollmentClasses, function (item) {
				getLabel(item, {});
			});
			vm.enrollmentClasses.sort(function (a, b) {
				return (a.treeLabel || '').localeCompare(b.treeLabel || '', 'vi');
			});
		}
        function toNumberOrNull(value) {
            if (value === null || value === undefined || value === '') {
                return null;
            }

            var numberValue = Number(value);

            return isNaN(numberValue) ? null : numberValue;
        }

        vm.findEnrollmentClass = function (classId) {
            var normalizedClassId = toNumberOrNull(classId);

            if (normalizedClassId === null) {
                return null;
            }

            for (var i = 0; i < vm.enrollmentClasses.length; i++) {
                if (toNumberOrNull(vm.enrollmentClasses[i].id) === normalizedClassId) {
                    return vm.enrollmentClasses[i];
                }
            }

            return null;
        };

        vm.getEnrollmentClassName = function (classId) {
            var enrollmentClass = vm.findEnrollmentClass(classId);
            return enrollmentClass ? enrollmentClass.name : '';
        };

		vm.getEnrollmentClassNames = function (user) {
			if (!user) {
				return '';
			}
			var ids = angular.isArray(user.enrollmentClassIds)
				? user.enrollmentClassIds.slice()
				: [];
			var primaryId = user.person ? toNumberOrNull(user.person.enrollmentClassId) : null;
			if (primaryId !== null && ids.map(toNumberOrNull).indexOf(primaryId) < 0) {
				ids.unshift(primaryId);
			}
			var names = [];
			angular.forEach(ids, function (id) {
				var item = vm.findEnrollmentClass(id);
				if (item && names.indexOf(item.treeLabel || item.name) < 0) {
					names.push(item.treeLabel || item.name);
				}
			});
			return names.join(', ');
		};

		vm.getClassAndDescendantIds = function (classId) {
			var normalizedId = toNumberOrNull(classId);
			if (normalizedId === null) {
				return [];
			}
			var result = [normalizedId];
			var changed = true;
			while (changed) {
				changed = false;
				angular.forEach(vm.enrollmentClasses, function (item) {
					var itemId = toNumberOrNull(item.id);
					var parentId = toNumberOrNull(item.parentId);
					if (result.indexOf(parentId) >= 0 && result.indexOf(itemId) < 0) {
						result.push(itemId);
						changed = true;
					}
				});
			}
			return result;
		};
        vm.genders = [
            {id: 'M', name: "NAM"},
            {id: 'F', name: "NỮ"},
            {id: 'U', name: "KHÔNG RÕ"},
        ];

        vm.zaloStatuses = [
            {id: 1, name: "CÓ TRONG NHÓM"},
            {id: 2, name: "KHÔNG CÓ TRONG NHÓM"}
        ];
        vm.zaloStatuses = [
            { id: 1, name: "CÓ TRONG NHÓM" },
            { id: 2, name: "KHÔNG CÓ TRONG NHÓM" }
        ];

        vm.getZaloStatusName = function (statusId) {
            for (var i = 0; i < vm.zaloStatuses.length; i++) {
                if (vm.zaloStatuses[i].id === statusId) {
                    return vm.zaloStatuses[i].name;
                }
            }
            return "";
        };

        vm.getZaloStatusClass = function (statusId) {
            if (statusId === 1) {
                return "zalo-status-green";
            }
            if (statusId === 2) {
                return "zalo-status-gray";
            }
            return "";
        };
        // vm.user.enrollmentClass = vm.enrollmentClasses[0].id;

        vm.roles = [];
        vm.groups = [];
        vm.educationAssignableRoles = [];
        vm.educationManagedRoles = [];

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
        vm.isRoleEducationManagerment = false;

        angular.forEach(vm.myUser.roles, function(value, key) {
            if(value.name === "ROLE_VIEWER"){
                vm.isRoleView = true;
            }
            if(value.name === "ROLE_USER"){
                vm.isRoleUser = true;
                // console.log('User');
            }
            if(value.name === "ROLE_ADMIN"){
                vm.isRoleAdmin = true;

                // console.log('Admin');
            }
            if(value.name === "ROLE_STAFF"){
                vm.isRoleStaff = true;
                // console.log('Staff');
            }
            if(value.name === "ROLE_STAFF_MANAGEMENT"){
                vm.isRoleStaffManagement = true;
                // console.log('ROLE_STAFF_MANAGEMENT');
            }
            if(value.name === "ROLE_STUDENT_MANAGEMENT"){
                vm.isRoleStudentManagerment = true;
                // angular.forEach(vm.roles, function(value1, key1) {
                //     if(value1.name === "ROLE_STUDENT"){
                //         vm.filter.roles.add(value1);
                //     }
                // });
                // console.log('ROLE_STUDENT_MANAGEMENT');
            }
            if(value.name === "ROLE_EDUCATION_MANAGEMENT" || value.educationManagement === true){
                vm.isRoleEducationManagerment = true;
                // angular.forEach(vm.roles, function(value1, key1) {
                //     if(value1.name === "ROLE_STUDENT"){
                //         vm.filter.roles.add(value1);
                //     }
                // });
                // console.log('ROLE_STUDENT_MANAGEMENT');
            }
        });

        /**
         * Get all roles
         */
        vm.roles = [];
        vm.groups = [];

        function findRoleByName(roleName) {
            var foundRole = null;

            angular.forEach(vm.roles, function (role) {
                if (role && role.name === roleName) {
                    foundRole = role;
                }
            });

            return foundRole;
        }

        function getDefaultStudentRole() {
            return getStudentDirectoryRole();
        }

        function getDefaultDirectoryRole() {
            if (vm.directoryAccountType !== 'STAFF') { return getDefaultStudentRole(); }
            var staff = findRoleByName('ROLE_STAFF');
            return staff ? [staff] : [];
        }

        function getStudentDirectoryRole() {
            var roleName = isIeltsRoomDomain()
                ? 'ROLE_VIEWER'
                : 'ROLE_STUDENT';
            var role = findRoleByName(roleName);
            return role ? [role] : [];
        }

        function getDirectorySearchRoles() {
            // Backend áp dụng phạm vi school/role theo domain cho cả danh sách và tìm kiếm.
            return [];
        }

        function isEducationManagedRole(role) {
            if (!role || !role.name) {
                return false;
            }

            return role.name === 'ROLE_STUDENT_MANAGEMENT' ||
                role.name === 'ROLE_STUDENT' ||
                role.name === 'ROLE_STAFF';
        }

        function refreshEducationAssignableRoles() {
            vm.educationAssignableRoles = [];

            angular.forEach(vm.roles, function (role) {
                if (isEducationManagedRole(role)) {
                    vm.educationAssignableRoles.push(role);
                }
            });
        }

        function syncEducationManagedRoles(user) {
            vm.educationManagedRoles = [];

            if (!user || !user.roles) {
                return;
            }

            angular.forEach(vm.educationAssignableRoles, function (availableRole) {
                var selected = false;

                angular.forEach(user.roles, function (userRole) {
                    if (userRole && userRole.name === availableRole.name) {
                        selected = true;
                    }
                });

                if (selected) {
                    vm.educationManagedRoles.push(availableRole);
                }
            });
        }
        // if(vm.isRoleAdmin){
        service.getAllRoles().then(function (data) {
            if (data && data.length > 0) {
                vm.roles = data;
            } else {
                vm.roles = [];
            }

            refreshEducationAssignableRoles();

            if (vm.user && vm.user.isNew === true && (!vm.user.roles || vm.user.roles.length === 0)) {
                vm.user.roles = getDefaultDirectoryRole();
            }

            vm.getUsers();
        });
        // }


        vm.processEducationPrograms = function () {
            vm.educationPrograms = [];
            vm.userEducationPrograms = [];
            service.getEducationPrograms(vm.filter, 1, 1000000).then(function (data) {
                vm.educationPrograms = data.content;
                vm.userEducationPrograms = [];

                angular.forEach(vm.educationPrograms, function(value, key) {
                    var userEducationProgram = {};
                    userEducationProgram.user = {};
                    userEducationProgram.educationProgram = value;
                    userEducationProgram.name = value.name;
                    vm.userEducationPrograms.push(userEducationProgram);
                });
                console.log(vm.userEducationPrograms);
            });
        };

        // vm.processEducationPrograms();

        vm.userEducationProgramsChange = function (s) {
            // angular.forEach(vm.educationPrograms, function(value, key) {
            //
            // });
        };

        // UI
        vm.modalInstance = null;

        // pagination
        vm.pageIndex = 1;
        vm.pageSize = 25;
        vm.directoryAccountType = 'STUDENT';
        var directoryRequest = 0;
        vm.selectDirectoryAccountType = function (type) {
            if (type === vm.directoryAccountType) { return; }
            vm.directoryAccountType = type;
            if (!vm.isIeltsRoomDomain) {
                vm.filter.enrollmentClass = null;
                vm.advancedSearchApplied.classIds = [];
                vm.advancedSearchApplied.active = !!(vm.appliedCreatedDateFrom || vm.appliedCreatedDateTo);
            }
            vm.showUnassignedStudents = false;
            vm.users = [];
            vm.selectedUsers = [];
            vm.search();
        };

        /**
         * Get a list of users
         */
        vm.getUsers = function () {
            var request = ++directoryRequest;
			var requestFilter = angular.copy(vm.filter);
			requestFilter.schoolId = vm.directorySchoolId;
            requestFilter.directoryAccountType = vm.directoryAccountType;
			requestFilter.withoutEnrollmentClass = vm.directoryAccountType === 'STUDENT'
                && vm.isIeltsRoomDomain && vm.showUnassignedStudents === true;
			requestFilter.enrollmentClassIds = vm.advancedSearchApplied.active
				? vm.advancedSearchApplied.classIds.slice()
				: vm.getClassAndDescendantIds(requestFilter.enrollmentClass);
            if (requestFilter.withoutEnrollmentClass) {
                requestFilter.enrollmentClass = null;
                requestFilter.enrollmentClassIds = [];
            }
            // Explicit classes include their members regardless of account role (e.g. HT).
            requestFilter.roles = getDirectorySearchRoles();
			requestFilter.startDate = vm.appliedCreatedDateFrom
				? toCalendarDate(vm.appliedCreatedDateFrom).getTime()
				: null;
			requestFilter.endDate = vm.appliedCreatedDateTo
				? toCalendarDate(vm.appliedCreatedDateTo).getTime()
				: null;

			service.getUsers(requestFilter, vm.pageIndex, vm.pageSize).then(function (data) {
                if (request !== directoryRequest) { return; }
                var users = angular.isArray(data.content) ? data.content : [];

                vm.users = users;
                vm.users.totalElement = data.totalElements;
            }, function () {
                if (request === directoryRequest) { toastr.error('Không tải được danh sách tài khoản.'); }
            });
        };

        function toCalendarDate(value) {
            if (!value) {
                return null;
            }

            if (angular.isArray(value) && value.length >= 3) {
                var arrayDate = new Date(Number(value[0]), Number(value[1]) - 1, Number(value[2]));
                return isNaN(arrayDate.getTime()) ? null : arrayDate;
            }

            var parsedDate = value instanceof Date ? value : new Date(value);
            return isNaN(parsedDate.getTime()) ? null : parsedDate;
        }

        function toCalendarDayNumber(value) {
            var date = toCalendarDate(value);
            return date === null
                ? null
                : new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
        }

        // =====================================================
        // THỐNG KÊ TÀI KHOẢN ĐANG KÍCH HOẠT - THEO DOMAIN
        // =====================================================

        function createEmptyStudentStatistics() {
            return {
                total: 0,
                male: 0,
                female: 0,
                unknown: 0,
                classes: []
            };
        }

        vm.studentStatistics = createEmptyStudentStatistics();
        vm.studentStatisticsLoading = false;
        vm.studentStatisticsError = '';

        function getUserEnrollmentClassIds(user) {
            var ids = [];
            var primaryId = user && user.person
                ? toNumberOrNull(user.person.enrollmentClassId)
                : null;

            if (primaryId !== null) {
                ids.push(primaryId);
            }

            angular.forEach((user && user.enrollmentClassIds) || [], function (classId) {
                var normalizedId = toNumberOrNull(classId);

                if (normalizedId !== null && ids.indexOf(normalizedId) < 0) {
                    ids.push(normalizedId);
                }
            });

            return ids;
        }

        function isDirectorySchoolAccount(user) {
            if (!user) {
                return false;
            }

            if (
                Number(user.schoolId) === vm.directorySchoolId ||
                (user.person && Number(user.person.schoolId) === vm.directorySchoolId)
            ) {
                return true;
            }

            var belongsToDirectorySchool = false;

            angular.forEach(getUserEnrollmentClassIds(user), function (classId) {
                var enrollmentClass = vm.findEnrollmentClass(classId);

                if (enrollmentClass &&
                    Number(enrollmentClass.schoolId) === vm.directorySchoolId) {
                    belongsToDirectorySchool = true;
                }
            });

            return belongsToDirectorySchool;
        }

        function isActiveStudentAccount(user) {
            return user && (
                user.active === true ||
                user.active === 1 ||
                user.active === '1' ||
                String(user.active).toLowerCase() === 'true'
            );
        }

        function addGenderCount(target, user) {
            var gender = user && user.person && user.person.gender
                ? String(user.person.gender).toUpperCase()
                : 'U';

            if (gender === 'M') {
                target.male += 1;
            } else if (gender === 'F') {
                target.female += 1;
            } else {
                target.unknown += 1;
            }
        }

        function addRoleCounts(target, user) {
            var roles = (user && user.roles) || [];
            var countedRoles = {};

            if (!target.roleCountMap) {
                target.roleCountMap = {};
            }

            if (roles.length === 0) {
                target.roleCountMap['KHÔNG CÓ ROLE'] =
                    (target.roleCountMap['KHÔNG CÓ ROLE'] || 0) + 1;
                return;
            }

            angular.forEach(roles, function (role) {
                var roleName = role && role.name
                    ? String(role.name)
                    : 'KHÔNG CÓ ROLE';

                if (countedRoles[roleName] === true) {
                    return;
                }

                countedRoles[roleName] = true;

                target.roleCountMap[roleName] =
                    (target.roleCountMap[roleName] || 0) + 1;
            });
        }

        function finalizeRoleCounts(row) {
            row.roleCounts = [];

            angular.forEach(row.roleCountMap || {}, function (count, roleName) {
                row.roleCounts.push({
                    name: roleName,
                    count: count
                });
            });

            row.roleCounts.sort(function (a, b) {
                if (b.count !== a.count) {
                    return b.count - a.count;
                }
                return String(a.name).localeCompare(String(b.name));
            });

            delete row.roleCountMap;
        }

        function getDirectorySchoolParentClasses() {
            return (vm.enrollmentClasses || []).filter(function (enrollmentClass) {
                if (!enrollmentClass ||
                    Number(enrollmentClass.schoolId) !== vm.directorySchoolId) {
                    return false;
                }

                var parentId = toNumberOrNull(enrollmentClass.parentId);
                return parentId === null || !vm.findEnrollmentClass(parentId);
            }).sort(function (a, b) {
                return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
            });
        }

        function getDirectChildClasses(parentClassId) {
            var normalizedParentId = toNumberOrNull(parentClassId);

            return (vm.enrollmentClasses || []).filter(function (enrollmentClass) {
                return enrollmentClass &&
                    Number(enrollmentClass.schoolId) === vm.directorySchoolId &&
                    toNumberOrNull(enrollmentClass.parentId) === normalizedParentId;
            }).sort(function (a, b) {
                return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
            });
        }

        function getRootDirectorySchoolClass(enrollmentClass) {
            var current = enrollmentClass;
            var visited = {};

            while (current && toNumberOrNull(current.parentId) !== null) {
                var currentId = toNumberOrNull(current.id);

                if (currentId !== null && visited[currentId]) {
                    break;
                }

                if (currentId !== null) {
                    visited[currentId] = true;
                }

                var parent = vm.findEnrollmentClass(current.parentId);

                if (!parent || Number(parent.schoolId) !== vm.directorySchoolId) {
                    break;
                }

                current = parent;
            }

            return current && Number(current.schoolId) === vm.directorySchoolId
                ? current
                : null;
        }

        function getUserParentClass(user) {
            var classIds = getUserEnrollmentClassIds(user);

            for (var i = 0; i < classIds.length; i++) {
                var enrollmentClass = vm.findEnrollmentClass(classIds[i]);
                var parentClass = getRootDirectorySchoolClass(enrollmentClass);

                if (parentClass) {
                    return parentClass;
                }
            }

            return null;
        }

        function getUserTeamInParent(user, parentClassId) {
            var normalizedParentId = toNumberOrNull(parentClassId);
            var classIds = getUserEnrollmentClassIds(user);

            for (var i = 0; i < classIds.length; i++) {
                var current = vm.findEnrollmentClass(classIds[i]);
                var visited = {};

                while (current) {
                    var currentId = toNumberOrNull(current.id);
                    var currentParentId = toNumberOrNull(current.parentId);

                    if (currentParentId === normalizedParentId) {
                        return current;
                    }

                    if (
                        currentParentId === null ||
                        currentId === null ||
                        visited[currentId]
                    ) {
                        break;
                    }

                    visited[currentId] = true;
                    current = vm.findEnrollmentClass(currentParentId);
                }
            }

            return null;
        }

        function userBelongsToParentClass(user, parentClassId) {
            var normalizedParentId = toNumberOrNull(parentClassId);
            var belongs = false;

            angular.forEach(getUserEnrollmentClassIds(user), function (classId) {
                var rootClass = getRootDirectorySchoolClass(vm.findEnrollmentClass(classId));

                if (rootClass && toNumberOrNull(rootClass.id) === normalizedParentId) {
                    belongs = true;
                }
            });

            return belongs;
        }

        function createStatisticRow(id, name) {
            return {
                id: id,
                name: name,
                total: 0,
                male: 0,
                female: 0,
                unknown: 0,
                roleCountMap: {},
                roleCounts: []
            };
        }

        function buildStudentStatistics(users) {
            var statistics = createEmptyStudentStatistics();
            var classRowsById = {};
            var isTeamMode = vm.studentStatisticsMode === 'team';

            if (isTeamMode) {
                angular.forEach(
                    getDirectChildClasses(vm.studentStatisticsSelectedParentClassId),
                    function (teamClass) {
                        var teamId = toNumberOrNull(teamClass.id);
                        classRowsById[teamId] = createStatisticRow(
                            teamId,
                            teamClass.name || ('Đội ' + teamId)
                        );
                    }
                );
            } else {
                angular.forEach(vm.studentStatisticsSelectedClassIds || [], function (classId) {
                    var parentClass = vm.findEnrollmentClass(classId);
                    var parentClassId = toNumberOrNull(classId);

                    if (parentClass && parentClassId !== null) {
                        classRowsById[parentClassId] = createStatisticRow(
                            parentClassId,
                            parentClass.name || ('Lớp ' + parentClassId)
                        );
                    }
                });
            }

            angular.forEach(users || [], function (user) {
                if (isActiveStudentAccount(user) !== true ||
                    isDirectorySchoolAccount(user) !== true) {
                    return;
                }
                var row;

                if (isTeamMode) {
                    if (!userBelongsToParentClass(user, vm.studentStatisticsSelectedParentClassId)) {
                        return;
                    }

                    var teamClass = getUserTeamInParent(
                        user,
                        vm.studentStatisticsSelectedParentClassId
                    );

                    if (teamClass) {
                        row = classRowsById[toNumberOrNull(teamClass.id)];
                    } else {
                        row = classRowsById.unassigned;

                        if (!row) {
                            row = createStatisticRow('unassigned', 'Chưa xếp đội');
                            classRowsById.unassigned = row;
                        }
                    }
                } else {
                    var parentClass = getUserParentClass(user);

                    if (parentClass) {
                        row = classRowsById[toNumberOrNull(parentClass.id)];
                    }
                }

                if (!row) {
                    return;
                }

                statistics.total += 1;
                addGenderCount(statistics, user);
                row.total += 1;
                addGenderCount(row, user);
                addRoleCounts(row, user);
            });

            angular.forEach(classRowsById, function (row) {
                finalizeRoleCounts(row);
                statistics.classes.push(row);
            });

            statistics.classes.sort(function (a, b) {
                if (a.id === 'unassigned') {
                    return 1;
                }
                if (b.id === 'unassigned') {
                    return -1;
                }
                return String(a.name).localeCompare(String(b.name), 'vi');
            });

            return statistics;
        }

        // TNTT branch statistics are read-only and use the same scoped directory API.
        var studentStatisticsGeneration = 0;
        $scope.$on('$destroy', function () { studentStatisticsGeneration++; });
        vm.tnttStatistics = null;
        vm.tnttStatisticsIncludeInactive = false;
        vm.tnttStatisticsFilter = null;
        vm.tnttStatisticsDetails = [];
        vm.showTnttStatisticsDetails = function (kind, key, name) {
            vm.tnttStatisticsFilter = key == null ? null : {kind: kind, key: key};
            vm.tnttStatisticsDetailsTitle = name ? 'Cần bổ sung / kiểm tra: ' + name : 'Tất cả học sinh cần bổ sung / kiểm tra';
            vm.tnttStatisticsDetails = ((vm.tnttStatistics || {}).issues || []).filter(function (item) {
                return key == null || (kind === 'class' ? item.classId === key : item.branchId === key);
            });
        };
        vm.exportTnttStatistics = function () {
            if (vm.studentStatisticsLoading || vm.studentStatisticsError || !vm.tnttStatistics) return;
            try {
                var workbook = window.TnttProfileStatistics.workbook(XLSX, vm.tnttStatistics);
                window.StudentQrWorkbook.download(XLSX.write(workbook, {bookType: 'xlsx', type: 'array'}),
                    'thong_ke_nganh_cap_TNTT_' + moment().format('YYYYMMDD_HHmmss') + '.xlsx');
            } catch (error) { toastr.error('Không xuất được file Excel. Vui lòng thử lại.', 'Thông báo'); }
        };
        vm.chooseStudentStatisticsMode = function (mode) {
            if (mode === 'branch' && vm.isIeltsRoomDomain) return;
            studentStatisticsGeneration++;
            vm.studentStatisticsMode = mode;
            vm.studentStatisticsError = '';
            vm.studentStatisticsLoading = false;
            vm.tnttStatistics = null;
            vm.studentStatisticsParentClasses = getDirectorySchoolParentClasses().filter(function (item) {
                return mode !== 'branch' || !!window.TnttProfileStatistics.expected(item.name);
            });

            if (mode === 'class' || mode === 'branch') {
                vm.studentStatisticsSelectedClassIds = vm.studentStatisticsParentClasses.map(
                    function (parentClass) {
                        return toNumberOrNull(parentClass.id);
                    }
                );
                vm.studentStatisticsStep = 'class-selection';
            } else {
                vm.studentStatisticsSelectedParentClassId = null;
                vm.studentStatisticsStep = 'team-class-selection';
            }
        };

        vm.isAllParentClassesSelected = function () {
            return vm.studentStatisticsParentClasses.length > 0 &&
                vm.studentStatisticsSelectedClassIds.length ===
                    vm.studentStatisticsParentClasses.length;
        };

        vm.toggleAllParentClasses = function () {
            if (vm.isAllParentClassesSelected()) {
                vm.studentStatisticsSelectedClassIds = [];
                return;
            }

            vm.studentStatisticsSelectedClassIds = vm.studentStatisticsParentClasses.map(
                function (parentClass) {
                    return toNumberOrNull(parentClass.id);
                }
            );
        };

        vm.isParentClassSelected = function (classId) {
            return vm.studentStatisticsSelectedClassIds.indexOf(toNumberOrNull(classId)) >= 0;
        };

        vm.toggleParentClass = function (classId) {
            var normalizedClassId = toNumberOrNull(classId);
            var index = vm.studentStatisticsSelectedClassIds.indexOf(normalizedClassId);

            if (index >= 0) {
                vm.studentStatisticsSelectedClassIds.splice(index, 1);
            } else if (normalizedClassId !== null) {
                vm.studentStatisticsSelectedClassIds.push(normalizedClassId);
            }
        };

        vm.backStudentStatisticsStep = function () {
            studentStatisticsGeneration++;
            vm.studentStatisticsLoading = false;
            if (vm.studentStatisticsStep === 'results') {
                vm.studentStatisticsStep = vm.studentStatisticsMode === 'team'
                    ? 'team-class-selection'
                    : 'class-selection';
                return;
            }

            vm.studentStatisticsStep = 'mode';
            vm.studentStatisticsMode = null;
        };

        vm.loadStudentStatistics = function () {
            if (
                vm.studentStatisticsMode !== 'team' &&
                vm.studentStatisticsSelectedClassIds.length === 0
            ) {
                toastr.warning('Vui lòng chọn ít nhất một lớp.', 'Thông báo');
                return;
            }

            if (
                vm.studentStatisticsMode === 'team' &&
                toNumberOrNull(vm.studentStatisticsSelectedParentClassId) === null
            ) {
                toastr.warning('Vui lòng chọn lớp muốn thống kê đội.', 'Thông báo');
                return;
            }

            var requestedClassIds = [];

            if (vm.studentStatisticsMode === 'team') {
                requestedClassIds = vm.getClassAndDescendantIds(
                    vm.studentStatisticsSelectedParentClassId
                );
                vm.studentStatisticsResultTitle = 'Thống kê đội của lớp ' +
                    (vm.getEnrollmentClassName(vm.studentStatisticsSelectedParentClassId) || '');
            } else {
                angular.forEach(vm.studentStatisticsSelectedClassIds, function (classId) {
                    angular.forEach(vm.getClassAndDescendantIds(classId), function (descendantId) {
                        if (requestedClassIds.indexOf(descendantId) < 0) {
                            requestedClassIds.push(descendantId);
                        }
                    });
                });
                vm.studentStatisticsResultTitle = 'Thống kê theo lớp';
            }

            var statisticsFilter = {
                directoryAccountType: 'STUDENT',
                keyword: '',
                active: vm.studentStatisticsMode === 'branch' && vm.tnttStatisticsIncludeInactive ? null : true,
                roles: getDirectorySearchRoles(requestedClassIds),
                groups: [],
                filtered: 0,
                schoolId: vm.directorySchoolId,
                enrollmentClassIds: requestedClassIds
            };

            vm.studentStatisticsLoading = true;
            vm.studentStatisticsError = '';
            vm.studentStatisticsStep = 'results';
            vm.tnttStatistics = null;
            var generation = ++studentStatisticsGeneration;
            if (vm.studentStatisticsMode === 'branch') {
                function failStatistics() {
                    if (generation !== studentStatisticsGeneration) return;
                    vm.studentStatisticsLoading = false;
                    vm.studentStatisticsError = 'Không tải đủ dữ liệu thống kê. Vui lòng thử lại.';
                }
                function loadStatisticsPage(page, users) {
                    return service.getUsers(statisticsFilter, page, 500).then(function (data) {
                        if (generation !== studentStatisticsGeneration) return;
                        if (!data || !angular.isArray(data.content) || data.totalElements == null || !isFinite(Number(data.totalElements))) {
                            failStatistics(); return;
                        }
                        var batch = data && angular.isArray(data.content) ? data.content : [];
                        var combined = users.concat(batch), total = Number(data && data.totalElements);
                        if (isFinite(total) && total > combined.length) {
                            if (!batch.length) { failStatistics(); return; }
                            return loadStatisticsPage(page + 1, combined);
                        }
                        vm.tnttStatistics = window.TnttProfileStatistics.build(combined, vm.enrollmentClasses,
                            vm.studentStatisticsSelectedClassIds, vm.tnttStatisticsIncludeInactive);
                        vm.showTnttStatisticsDetails(null, null);
                        vm.studentStatisticsLoading = false;
                    }, failStatistics);
                }
                return loadStatisticsPage(1, []);
            }

            service.getUsers(statisticsFilter, 1, 1000000).then(
                function (data) {
                    if (generation !== studentStatisticsGeneration) return;
                    vm.studentStatistics = buildStudentStatistics(
                        data && angular.isArray(data.content) ? data.content : []
                    );
                    vm.studentStatisticsLoading = false;
                },
                function () {
                    if (generation !== studentStatisticsGeneration) return;
                    vm.studentStatisticsLoading = false;
                    vm.studentStatisticsError = 'Không tải được dữ liệu thống kê. Vui lòng thử lại.';
                }
            );
        };

        vm.openStudentStatisticsModal = function () {
            studentStatisticsGeneration++;
            vm.tnttStatistics = null;
            vm.tnttStatisticsIncludeInactive = false;
            vm.studentStatistics = createEmptyStudentStatistics();
            vm.studentStatisticsError = '';
            vm.studentStatisticsLoading = false;
            vm.studentStatisticsMode = null;
            vm.studentStatisticsStep = 'mode';
            vm.studentStatisticsParentClasses = getDirectorySchoolParentClasses();
            vm.studentStatisticsSelectedClassIds = [];
            vm.studentStatisticsSelectedParentClassId = null;

            vm.studentStatisticsModalInstance = modal.open({
                animation: true,
                templateUrl: 'student_statistics_modal.html',
                scope: $scope,
                size: 'lg'
            });
            var statisticsModal = vm.studentStatisticsModalInstance;
            function statisticsClosed() {
                if (vm.studentStatisticsModalInstance !== statisticsModal) return;
                studentStatisticsGeneration++; vm.studentStatisticsLoading = false;
                vm.studentStatisticsModalInstance = null;
            }
            statisticsModal.result.then(statisticsClosed, statisticsClosed);
        };

        $scope.pageChanged = function() {
            // $log.log('Page changed to: ' + $scope.currentPage);
            vm.getUsers();
        };

        /**
         * Get all user groups
         */
        service.getAllGroups().then(function (data) {
            if (data && data.length > 0) {
                vm.groups = data;
            } else {
                vm.groups = [];
            }
        });

        vm.saveUser = function () {

            normalizeStudentAccountBeforeSave();

            if (!vm.user.person) {
                vm.user.person = {};
            }

            if (!vm.validateTnttProfile()) return;

            if (!vm.user.person.firstName || !vm.user.person.lastName) {
                toastr.error('Vui lòng nhập đầy đủ họ tên người dùng!', 'Thông báo');
                focus('vm.user.person.displayName');
                return;
            }

            if (!vm.user.email || vm.user.email.trim().length <= 0) {
                toastr.error('Vui lòng nhập địa chỉ email!', 'Thông báo');
                focus('vm.user.email');
                return;
            }

            if (!vm.user.id) {
                if (!vm.user.username || vm.user.username.trim().length <= 0) {
                    toastr.error('Vui lòng nhập tên đăng nhập!', 'Thông báo');
                    focus('vm.user.username');
                    return;
                }
            }

            if (!vm.user.id) {
                if (!vm.user.password || vm.user.password.trim().length <= 0) {
                    toastr.error('Vui lòng nhập mật khẩu!', 'Thông báo');
                    focus('vm.user.password');
                    return;
                }

                if (vm.user.password != vm.user.confirmPassword) {
                    toastr.error('Mật khẩu không khớp nhau!', 'Thông báo');
                    focus('vm.user.confirmPassword');
                    return;
                }
            }

            if (!vm.user.roles || vm.user.roles.length <= 0) {
                toastr.error('Vui lòng chọn ít nhất một vai trò cho người dùng!', 'Thông báo');
                return;
            }

            // Check for duplicate username & email
            service.getUserByUsername(vm.user.username).then(function (data) {
                if (data && data.id) {
                    if (!vm.user.id || (vm.user.id && data.id != vm.user.id)) {
                        toastr.error('Tên đăng nhập đã tồn tại!', 'Thông báo');
                        focus('vm.user.username');
                        return;
                    }
                }

                service.emailAlreadyUsed(vm.user).then(function (data2) {
                    if (data2 && data2 == true && (vm.user.id==null || vm.user.id==0) ) {
                        toastr.error('Địa chỉ email đã tồn tại!', 'Thông báo');
                        focus('vm.user.email');
                        return;
                    }

                    service.saveUser(vm.user, function successCallback(data) {
                        toastr.info('Đã lưu thông tin người dùng thành công!', 'Thông báo');

                        // Reload users
                        vm.getUsers();

                    }, function errorCallback(response) {
                        toastr.error(response.data && response.data.message || 'Có lỗi xảy ra khi lưu.', 'Thông báo');
                    });
                });
            });
        };

        vm.saveUserBasicInfo = function () {

            normalizeStudentAccountBeforeSave();

            if (!vm.user.person) {
                vm.user.person = {};
            }

            if (!vm.validateTnttProfile()) return;

            if (!vm.user.person.firstName || !vm.user.person.lastName) {
                toastr.error('Vui lòng nhập đầy đủ họ tên người dùng!', 'Thông báo');
                focus('vm.user.person.displayName');
                return;
            }

            if (!vm.user.email || vm.user.email.trim().length <= 0) {
                toastr.error('Vui lòng nhập địa chỉ email!', 'Thông báo');
                focus('vm.user.email');
                return;
            }

            if (!vm.user.id) {
                if (!vm.user.username || vm.user.username.trim().length <= 0) {
                    toastr.error('Vui lòng nhập tên đăng nhập!', 'Thông báo');
                    focus('vm.user.username');
                    return;
                }
            }

            if (!vm.user.id) {
                if (!vm.user.password || vm.user.password.trim().length <= 0) {
                    toastr.error('Vui lòng nhập mật khẩu!', 'Thông báo');
                    focus('vm.user.password');
                    return;
                }

                if (vm.user.password != vm.user.confirmPassword) {
                    toastr.error('Mật khẩu không khớp nhau!', 'Thông báo');
                    focus('vm.user.confirmPassword');
                    return;
                }
            }

            if (
                vm.isRoleEducationManagerment !== true &&
                (!vm.user.roles || vm.user.roles.length <= 0)
            ) {
                toastr.error('Vui lòng chọn ít nhất một vai trò cho người dùng!', 'Thông báo');
                return;
            }

            // Check for duplicate username & email
            service.getUserByUsername(vm.user.username).then(function (data) {
                if (data && data.id) {
                    if (!vm.user.id || (vm.user.id && data.id != vm.user.id)) {
                        toastr.error('Tên đăng nhập đã tồn tại!', 'Thông báo');
                        focus('vm.user.username');
                        return;
                    }
                }

                service.emailAlreadyUsed(vm.user).then(function (data2) {
                    if (data2 && data2 == true && (vm.user.id==null || vm.user.id==0) ) {
                        toastr.error('Địa chỉ email đã tồn tại!', 'Thông báo');
                        focus('vm.user.email');
                        return;
                    }

                    var userToSave = angular.copy(vm.user);

                    if (vm.isRoleEducationManagerment === true) {
                        userToSave.roles = angular.copy(
                            vm.educationManagedRoles || []
                        );
                    }

                    service.saveUserBasicInfo(userToSave, function successCallback(data) {
                        toastr.info('Đã lưu thông tin người dùng thành công!', 'Thông báo');

                        // Reload users
                        vm.getUsers();

                    }, function errorCallback(response) {
                        toastr.error(response.data && response.data.message || 'Có lỗi xảy ra khi lưu.', 'Thông báo');
                    });
                });
            });
        };

        /**
         * Create a new user
         */
        /**
         * Create a new user
         */
        // vm.studentCodePrefix = 'gl52026';
        // vm.studentCodeSerialLength = 4;
        vm.studentEmailSuffix = '@';

        function getIdValue(value) {
            if (value === null || value === undefined || value === '') {
                return null;
            }

            if (angular.isObject(value) && value.id !== undefined) {
                return value.id;
            }

            return value;
        }

        function escapeRegExp(text) {
            return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }

        function parseStudentCodeByPrefix(username, prefix) {
            if (!username || !prefix) {
                return null;
            }

            var code = String(username).trim();
            var classPrefix = String(prefix).trim();

            if (code.indexOf(classPrefix) !== 0) {
                return null;
            }

            var numberText = code.substring(classPrefix.length);

            if (!/^\d+$/.test(numberText)) {
                return null;
            }

            return {
                originalCode: code,
                prefix: classPrefix,
                number: parseInt(numberText, 10),
                numberLength: numberText.length
            };
        }

        function leftPadNumber(numberValue, length) {
            var text = String(numberValue);

            while (text.length < length) {
                text = '0' + text;
            }

            return text;
        }

        function getSelectedEnrollmentClassIdForGenerateCode() {
            if (!vm.user || !vm.user.person) {
                return null;
            }

            return getIdValue(vm.user.person.enrollmentClassId);
        }
        function normalizeStudentAccountBeforeSave() {
            if (!vm.user) {
                return;
            }

            if (vm.user.username !== null && vm.user.username !== undefined) {
                vm.user.username = String(vm.user.username)
                    .trim()
                    .toLowerCase();
            }

            if (vm.user.email !== null && vm.user.email !== undefined) {
                vm.user.email = String(vm.user.email)
                    .trim()
                    .toLowerCase();
            }

			if (!angular.isArray(vm.user.enrollmentClassIds)) {
				vm.user.enrollmentClassIds = [];
			}
			var normalized = [];
			angular.forEach(vm.user.enrollmentClassIds, function (classId) {
				var id = toNumberOrNull(classId);
				if (id !== null && normalized.indexOf(id) < 0) {
					normalized.push(id);
				}
			});
			var primaryId = vm.user.person ? toNumberOrNull(vm.user.person.enrollmentClassId) : null;
			if (primaryId !== null && normalized.indexOf(primaryId) < 0) {
				normalized.unshift(primaryId);
			}
			vm.user.enrollmentClassIds = normalized;
        }

		vm.syncPrimaryClassMembership = function () {
			normalizeStudentAccountBeforeSave();
		};
        vm.generateNextStudentAccount = function () {
            if (!vm.user) {
                vm.user = {};
            }

            if (!vm.user.person) {
                vm.user.person = {};
            }

            var classId = getSelectedEnrollmentClassIdForGenerateCode();

            if (classId === null || classId === undefined || classId === '') {
                toastr.warning('Vui lòng chọn lớp trước khi load mã học sinh.', 'Thông báo');
                return;
            }

            var classCode = getSelectedEnrollmentClassCodeForGenerateCode();

            if (classCode === null || classCode === undefined || classCode === '') {
                toastr.warning('Lớp đang chọn chưa có mã code. Vui lòng cập nhật enrollmentClass.code trước.', 'Thông báo');
                return;
            }

            var searchFilter = {
                keyword: '',
                active: null,
                roles: [],
                groups: [],
                filtered: 0,
                enrollmentClass: classId
            };

            blockUI.start();

            service.getUsers(searchFilter, 1, 1000000).then(function (data) {
                var users = [];

                if (data && data.content) {
                    users = data.content;
                }

                if (!users || users.length === 0) {
                    vm.user.username = '';
                    vm.user.email = '';

                    toastr.warning(
                        'Lớp này chưa có học sinh nào. Vui lòng nhập tay mã học sinh đầu tiên với prefix: ' + classCode,
                        'Thông báo'
                    );
                    return;
                }

                var maxCodeInfo = null;

                angular.forEach(users, function (user) {
                    if (!user || !user.username) {
                        return;
                    }

                    var codeInfo = parseStudentCodeByPrefix(user.username, classCode);

                    if (!codeInfo) {
                        return;
                    }

                    if (maxCodeInfo === null || codeInfo.number > maxCodeInfo.number) {
                        maxCodeInfo = codeInfo;
                    }
                });

                if (maxCodeInfo === null) {
                    vm.user.username = '';
                    vm.user.email = '';

                    toastr.warning(
                        'Lớp này chưa có mã học sinh hợp lệ theo prefix "' + classCode + '". Vui lòng nhập tay mã đầu tiên.',
                        'Thông báo'
                    );
                    return;
                }

                var nextNumber = maxCodeInfo.number + 1;

                /*
                 * Giữ độ dài phần số theo mã lớn nhất hiện có.
                 * Ví dụ gl20240122 => numberLength = 4 => next gl20240123.
                 */
                var nextNumberText = leftPadNumber(nextNumber, maxCodeInfo.numberLength);
                var nextCode = classCode + nextNumberText;

                vm.user.username = nextCode;
                vm.user.email = nextCode + vm.studentEmailSuffix;

                toastr.success(
                    'Mã lớn nhất: ' + maxCodeInfo.originalCode + '. Đã tạo mã mới: ' + nextCode,
                    'Thông báo'
                );
            }, function () {
                toastr.error('Không load được danh sách mã học sinh.', 'Thông báo');
            }).finally(function () {
                blockUI.stop();
            });
        };
        vm.hasSelectedEnrollmentClass = function () {
            if (!vm.user || !vm.user.person) {
                return false;
            }

            var classId = getIdValue(vm.user.person.enrollmentClassId);

            return classId !== null &&
                classId !== undefined &&
                classId !== '';
        };
        function getSelectedEnrollmentClassForGenerateCode() {
            var classId = getSelectedEnrollmentClassIdForGenerateCode();

            if (classId === null || classId === undefined || classId === '') {
                return null;
            }

            return vm.findEnrollmentClass(classId);
        }

        function getSelectedEnrollmentClassCodeForGenerateCode() {
            var enrollmentClass = getSelectedEnrollmentClassForGenerateCode();

            if (!enrollmentClass) {
                return null;
            }

            if (!enrollmentClass.code || String(enrollmentClass.code).trim() === '') {
                return null;
            }

            return String(enrollmentClass.code).trim();
        }
        vm.newUser = function () {
            vm.user = {
                isNew: true,
                active: true,
                roles: getDefaultDirectoryRole(),
				enrollmentClassIds: [],
                person: {}
            };

            if (!vm.isIeltsRoomDomain && vm.directoryAccountType === 'STUDENT') vm.user.person.tnttMemberType = 'DOAN_SINH';

            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'edit_modal.html',
                scope: $scope,
                size: 'md',
                backdrop: 'static'
            });
        };

        /**
         * Edit an existing user
         *
         * @param userId
         */
        vm.editUser = function (userId) {

            service.getUser(userId).then(function (data) {

                if (data && data.id) {

					vm.user = data;
					vm.user.enrollmentClassIds = angular.isArray(vm.user.enrollmentClassIds)
						? vm.user.enrollmentClassIds
						: [];
					vm.syncPrimaryClassMembership();
                    vm.user.isNew = false;
                    syncEducationManagedRoles(vm.user);

                    vm.modalInstance = modal.open({
                        animation: true,
                        templateUrl: 'edit_modal.html',
                        scope: $scope,
                        size: 'md',
                        backdrop: 'static'
                    });
                }
            });
        };

        /**
         * Save user's new password
         */
        vm.saveNewPassword = function () {
            if (!vm.user || !vm.user.id) {
                return;
            }

            vm.user.password1 = vm.user.password1.trim();
            vm.user.password2 = vm.user.password2.trim();

            if (vm.user.password1 == '') {
                toastr.error('Bạn vui lòng nhập mật khẩu mới!', 'Thông báo');
                focus('vm.user.password1');
                return;
            }

            // console.log(vm.user.password1);
            // console.log(vm.user.password2);

            if (vm.user.password1 != vm.user.password2) {
                toastr.error('Mật khẩu không trùng nhau!', 'Thông báo');
                focus('vm.user.password2');
                return;
            }

            var userObj = {
                id: vm.user.id,
                fullname: vm.user.displayName,
                username: vm.user.username,
                password: vm.user.password1
            };

            service.changePassword(userObj, function success() {
                toastr.info('Bạn đã cập nhật thành công mật khẩu cho người dùng [ ' + userObj.fullname + ' ].', 'Thông báo');
            }, function error() {
                toastr.error('Có lỗi xảy ra khi cập nhật mật khẩu. Mật khẩu của người dùng vẫn được giữ nguyên như cũ.', 'Thông báo');
            }).then(function (data) {

                vm.user = {};

                if (vm.modalInstance) {
                    vm.modalInstance.close(null);
                }
            });
        };

        /**
         * Change user password
         * @param userId
         */
        vm.changeUserPassword = function (userId) {
            service.getUser(userId).then(function (data) {
                if (data && data.id) {

                    vm.user = data;
                    vm.user.isNew = false;

                    vm.modalInstance = modal.open({
                        animation: true,
                        templateUrl: 'change_user_password_modal.html',
                        scope: $scope,
                        size: 'md',
                        backdrop: 'static',
                    });
                }
            });
        };

        /**
         * Delete a selected user
         */
        // vm.deleteUsers = function () {
        //     vm.modalInstance = modal.open({
        //         animation: true,
        //         templateUrl: 'confirm_delete_modal.html',
        //         scope: $scope,
        //         size: 'md',
        //         backdrop: 'static',
        //     });
        //
        //     vm.modalInstance.result.then(function (confirm) {
        //         if (confirm == 'yes') {
        //             blockUI.start();
        //             service.deleteUsers(vm.selectedUsers[0], function success() {
        //                 // Refresh list
        //                 vm.getUsers();
        //
        //                 // Block UI
        //                 blockUI.stop();
        //
        //                 // Notify
        //                 toastr.info('Bạn đã xoá thành công ' + vm.selectedUsers.length + ' bản ghi.', 'Thông báo');
        //
        //                 // Clear selected tags
        //                 vm.selectedUsers = [];
        //             }, function failure() {
        //                 // Block UI
        //                 blockUI.stop();
        //
        //                 toastr.error('Có lỗi xảy ra khi xóa bản khi.', 'Thông báo');
        //             });
        //         }
        //     }, function () {
        //         console.log('Modal dismissed at: ' + new Date());
        //     });
        // };

        vm.deleteUser = function (userId) {
            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'confirm_delete_modal.html',
                scope: $scope,
                size: 'md'
            });

            vm.modalInstance.result.then(function (confirm) {
                if (confirm == 'yes') {
                    blockUI.start();
                    service.deleteUser(userId, function success() {
                        // Refresh list
                        vm.getUsers();

                        // Block UI
                        blockUI.stop();

                        // Notify
                        toastr.info('Bạn đã xoá thành công', 'Thông báo');
                    }, function failure() {
                        // Block UI
                        blockUI.stop();

                        toastr.error('Có lỗi xảy ra khi xóa bản khi.', 'Thông báo');
                    });
                }
            }, function () {
                console.log('Modal dismissed at: ' + new Date());
            });
        };

        /**
         * Open search form...
         */
        vm.filterTemp = {};

        vm.getAdvancedSearchClasses = function () {
            var schoolId = toNumberOrNull(vm.advancedSearchDraft.schoolId);

            return (vm.enrollmentClasses || []).filter(function (enrollmentClass) {
                return vm.filterQuickEnrollmentClass(enrollmentClass) &&
                    Number(enrollmentClass.schoolId) === schoolId;
            });
        };

        function getAllAdvancedSearchClassIds() {
            return vm.getAdvancedSearchClasses().map(function (enrollmentClass) {
                return toNumberOrNull(enrollmentClass.id);
            }).filter(function (classId) {
                return classId !== null;
            });
        }

        vm.resetAdvancedSearchDraft = function () {
            vm.advancedSearchDraft.schoolId = vm.directorySchoolId;
            vm.advancedSearchDraft.startDate = null;
            vm.advancedSearchDraft.endDate = null;
            vm.advancedSearchDraft.classIds = getAllAdvancedSearchClassIds();
        };

        vm.onAdvancedSearchSchoolChanged = function () {
            // Đổi trường sẽ luôn chọn toàn bộ lớp của trường đó.
            vm.advancedSearchDraft.classIds = getAllAdvancedSearchClassIds();
        };

        vm.isAdvancedSearchClassSelected = function (classId) {
            var normalizedId = toNumberOrNull(classId);
            return vm.advancedSearchDraft.classIds.indexOf(normalizedId) >= 0;
        };

        vm.toggleAdvancedSearchClass = function (classId) {
            var normalizedId = toNumberOrNull(classId);
            var selectedIndex = vm.advancedSearchDraft.classIds.indexOf(normalizedId);

            if (selectedIndex >= 0) {
                vm.advancedSearchDraft.classIds.splice(selectedIndex, 1);
            } else if (normalizedId !== null) {
                vm.advancedSearchDraft.classIds.push(normalizedId);
            }
        };

        vm.isAllAdvancedSearchClassesSelected = function () {
            var allClassIds = getAllAdvancedSearchClassIds();
            return allClassIds.length > 0 &&
                allClassIds.every(function (classId) {
                    return vm.advancedSearchDraft.classIds.indexOf(classId) >= 0;
                });
        };

        vm.toggleAllAdvancedSearchClasses = function () {
            vm.advancedSearchDraft.classIds = vm.isAllAdvancedSearchClassesSelected()
                ? []
                : getAllAdvancedSearchClassIds();
        };

        vm.confirmAdvancedSearch = function (closeModal) {
            var fromDay = toCalendarDayNumber(vm.advancedSearchDraft.startDate);
            var toDay = toCalendarDayNumber(vm.advancedSearchDraft.endDate);

            if (fromDay !== null && toDay !== null && fromDay > toDay) {
                toastr.warning('Từ ngày không được lớn hơn đến ngày.', 'Thông báo');
                return;
            }

            if (!vm.advancedSearchDraft.classIds.length) {
                toastr.warning('Bạn cần chọn ít nhất một lớp.', 'Thông báo');
                return;
            }

            closeModal('apply');
        };

        vm.advancedSearch = function () {
            if (vm.advancedSearchApplied.active) {
                vm.advancedSearchDraft = angular.copy(vm.advancedSearchApplied);
            } else {
                vm.resetAdvancedSearchDraft();
            }

            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'search_user_modal.html',
                scope: $scope,
                size: 'lg',
                backdrop: 'static',
            });

            vm.modalInstance.result.then(function (confirm) {
                if (confirm === 'apply') {
                    vm.advancedSearchApplied = angular.copy(vm.advancedSearchDraft);
                    vm.advancedSearchApplied.active = true;
                    vm.appliedCreatedDateFrom = vm.advancedSearchApplied.startDate || null;
                    vm.appliedCreatedDateTo = vm.advancedSearchApplied.endDate || null;
                    vm.filter.enrollmentClass = null;
                    vm.search();
                } else if (confirm === 'clear') {
                    vm.advancedSearchApplied = {
                        active: false,
                        schoolId: vm.directorySchoolId,
                        startDate: null,
                        endDate: null,
                        classIds: []
                    };
                    vm.appliedCreatedDateFrom = null;
                    vm.appliedCreatedDateTo = null;
                    vm.search();
                }
            });
        };

        vm.changeGroups = function () {
            // vm.filter.groups = 
        };

        /**
         * Perform search
         */
        /*
         * Mặc định mỗi lần vào màn hình hoặc load lại danh sách
         * sẽ sắp xếp theo tên.
         */
        vm.sortKey = 'fullName';
        vm.sortReverse = false;

        vm.sortBy = function (key) {
            if (vm.sortKey === key) {
                vm.sortReverse = !vm.sortReverse;
            } else {
                vm.sortKey = key;
                vm.sortReverse = false;
            }
        };

        vm.getSortIcon = function (key) {
            if (vm.sortKey !== key) {
                return 'fa-sort';
            }

            return vm.sortReverse ? 'fa-sort-desc' : 'fa-sort-asc';
        };

        vm.getEnrollmentClassName = function (classId) {
            var normalizedClassId = toNumberOrNull(classId);

            if (normalizedClassId === null) {
                return '';
            }

            var found = null;

            angular.forEach(vm.enrollmentClasses || [], function (item) {
                if (toNumberOrNull(item.id) === normalizedClassId) {
                    found = item;
                }
            });

            return found ? found.name : '';
        };

        /*
         * Natural sort key for values containing both text and numbers.
         * Example: view2 < view10 < view111 (instead of view10 < view111 < view2).
         */
        function buildNaturalSortKey(value) {
            if (value === null || value === undefined) {
                return '';
            }

            return String(value)
                .trim()
                .toLowerCase()
                .replace(/\d+/g, function (numberPart) {
                    return ('00000000000000000000' + numberPart).slice(-20);
                });
        }

        vm.getSortValue = function (user) {
            if (!user) {
                return '';
            }

            var person = user.person || {};

            switch (vm.sortKey) {
                case 'patron':
                    return person.patron || '';

                case 'fullName':
                    return buildVietnameseNameSortKey(person);

                case 'birthDate':
                    return person.birthDate ? new Date(person.birthDate).getTime() : 0;

                case 'username':
                    return buildNaturalSortKey(user.username);

                case 'motherFullName':
                    return person.motherFullName || '';

                case 'motherPhoneNumber':
                    return person.motherPhoneNumber || '';

                case 'fatherFullName':
                    return person.fatherFullName || '';

                case 'fatherPhoneNumber':
                    return person.fatherPhoneNumber || '';

                case 'phoneNumber':
                    return person.phoneNumber || '';

                case 'enrollmentClass':
					return vm.getEnrollmentClassNames(user).toLowerCase();

                case 'vocabularyExperience':
                    return getVocabularyTotalWords(user);

                case 'tnttProfile':
                    return vm.getTnttSortValue(person);

                case 'zaloStatus':
                    return vm.getZaloStatusName(person.zaloStatus).toLowerCase();

                case 'active':
                    return user.active ? 1 : 0;

                default:
                    return '';
            }
        };
        /*
         * Lấy danh sách đúng theo thứ tự đang hiển thị trên bảng.
         *
         * Không thay đổi mảng vm.users gốc.
         */
        vm.getDisplayedUsers = function () {
            var source = angular.isArray(vm.users)
                ? vm.users
                : [];

            return $filter('orderBy')(
                source,
                vm.getSortValue,
                vm.sortReverse
            );
        };

        function normalizeVietnameseText(value) {
            if (value === null || value === undefined) {
                return '';
            }

            var text = String(value)
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();

            /*
             * Chuẩn hóa các trường hợp:
             * Nguyễn và Nguyễn
             * Thủy và Thủy
             */
            if (text.normalize) {
                text = text.normalize('NFC');
            }

            return text;
        }

        /*
         * Xóa ghi chú ở cuối tên.
         *
         * Hải Đăng (nghỉ học) => Hải Đăng
         * Hoàng Long (15/3)   => Hoàng Long
         * Đức Phúc [bỏ]       => Đức Phúc
         */
        function removeNameNote(value) {
            var text = normalizeVietnameseText(value);
            var oldText;

            do {
                oldText = text;

                text = text
                    .replace(/\s*\([^()]*\)\s*$/g, '')
                    .replace(/\s*\[[^\[\]]*\]\s*$/g, '')
                    .trim();
            } while (text !== oldText);

            return text;
        }

        /*
         * Tạo khóa sort từ cuối tên về đầu.
         *
         * lastName  = Nguyễn Thị
         * firstName = Lan Anh
         *
         * fullName:
         * Nguyễn Thị Lan Anh
         *
         * sortKey:
         * anh | lan | thị | nguyễn
         */
        function buildVietnameseNameSortKey(person) {
            if (!person) {
                return '';
            }

            var lastName = normalizeVietnameseText(person.lastName);
            var firstName = removeNameNote(person.firstName);

            var fullName = normalizeVietnameseText(
                lastName + ' ' + firstName
            );

            if (!fullName) {
                return '';
            }

            var nameParts = fullName.split(' ');
            var reversedParts = [];

            for (var i = nameParts.length - 1; i >= 0; i--) {
                var part = normalizeVietnameseText(nameParts[i]);

                if (part) {
                    reversedParts.push(part);
                }
            }

            /*
             * Dùng ký tự phân cách để tránh trường hợp các từ
             * bị nối liền nhau.
             */
            return reversedParts.join('|');
        }

        vm.hasAnyFilterValue = function () {
            var f = vm.filter || {};

            var hasKeyword =
                f.keyword != null &&
                String(f.keyword).replace(/\s+/g, ' ').trim() !== '';

            var hasGroups =
                f.groups != null &&
                f.groups.length > 0;

            var hasRoles =
                f.roles != null &&
                f.roles.length > 0;

            var hasEnrollmentClass =
                f.enrollmentClass !== null &&
                f.enrollmentClass !== undefined &&
                f.enrollmentClass !== '';

            var hasCreatedDate = !!vm.appliedCreatedDateFrom || !!vm.appliedCreatedDateTo;
            var hasAdvancedSearch = vm.advancedSearchApplied && vm.advancedSearchApplied.active;

            /*
             * active=true là bộ lọc mặc định của màn hình, không phải điều kiện
             * tìm kiếm do người dùng nhập. Vì vậy không dùng active để đổi
             * pageSize từ 25 lên 1000 hoặc bật khung thông báo bộ lọc.
             */
            var hasUnassignedStudents = vm.isIeltsRoomDomain && vm.showUnassignedStudents === true;
            return hasKeyword || hasGroups || hasRoles || hasEnrollmentClass || hasCreatedDate || hasAdvancedSearch || hasUnassignedStudents;
        };

        vm.applyPageSizeByFilter = function () {
            vm.pageSize = vm.hasAnyFilterValue() ? 1000 : 25;
        };

        vm.syncModalEnrollmentClassToFilter = function () {
            var selectedClassId = null;

            if (vm.user && vm.user.person) {
                selectedClassId = vm.user.person.enrollmentClassId;
            }

            if (selectedClassId === undefined || selectedClassId === '') {
                selectedClassId = null;
            }

            // Cập nhật filter bên ngoài
            vm.filter.enrollmentClass = selectedClassId;

            // Về trang đầu
            vm.pageIndex = 1;

            console.log('Lớp trong modal:', selectedClassId);
            console.log('Filter bên ngoài:', vm.filter.enrollmentClass);

            // Gọi search để load lại bảng phía sau
            vm.search();
        };  

        vm.search = function () {
            if (vm.filter && vm.filter.keyword != null) {
                vm.filter.keyword = String(vm.filter.keyword)
                    .replace(/\s+/g, ' ')
                    .trim();
            }

            var hasFilter = vm.hasAnyFilterValue();

            vm.filter.filtered = hasFilter ? 1 : 0;

            vm.applyPageSizeByFilter();

            console.log('Filter:', vm.filter);
            console.log('Page size:', vm.pageSize);

            vm.pageIndex = 1;
            vm.getUsers();
        };

        vm.searchByCreatedDate = function () {
            var fromDay = toCalendarDayNumber(vm.createdDateFrom);
            var toDay = toCalendarDayNumber(vm.createdDateTo);

            if (fromDay !== null && toDay !== null && fromDay > toDay) {
                toastr.warning('Từ ngày không được lớn hơn đến ngày.', 'Thông báo');
                return;
            }

            vm.appliedCreatedDateFrom = vm.createdDateFrom || null;
            vm.appliedCreatedDateTo = vm.createdDateTo || null;
            vm.search();
        };

        vm.reloadUserListFromModal = function () {
            // Apply the class from the account editor only if it belongs to the current tab.
            var classId = vm.user && vm.user.person && vm.user.person.enrollmentClassId;
            if (classId && (vm.isIeltsRoomDomain || vm.filterQuickEnrollmentClass(vm.findEnrollmentClass(classId)))) {
                vm.filter.enrollmentClass = classId;
            }

            vm.pageIndex = 1;

            vm.search();

            toastr.info('Đã load lại danh sách.', 'Thông báo');
        };

        /**
         * When removing a selected filter criteria
         *
         * @param type
         * @param id
         */
        vm.onFilterRemoved = function (type, item) {

            if (!type || !item) {
                return;
            }

            var index = -1;

            switch (type) {
                case '_keyword':
                    vm.filter.keyword = '';

                    break;
                case '_roles':
                    index = utils.indexOf(item, vm.filter.roles);
                    if (index >= 0) {
                        vm.filter.roles.splice(index, 1);
                    }

                    break;
                case '_groups':
                    index = utils.indexOf(item, vm.filter.groups);
                    if (index >= 0) {
                        vm.filter.groups.splice(index, 1);
                    }

                    break;
            }

            vm.search();
        };

        /**
         * Get Firstname & Lastname from fullname
         */
        // $scope.$watch('vm.user.person.displayName', function (newVal, oldVal) {
        //
        //     console.log(
        //         '[WATCH person.displayName]',
        //         'OLD =', oldVal,
        //         'NEW =', newVal
        //     );
        //
        //     if (!newVal) {
        //         return;
        //     }
        //
        //     var fullname = String(newVal).trim();
        //
        //     if (fullname.length <= 0) {
        //         return;
        //     }
        //
        //     var spaceIndex = fullname.indexOf(' ');
        //
        //     if (spaceIndex > 0) {
        //
        //         console.log(
        //             '[WATCH] TRƯỚC:',
        //             vm.user.person.firstName,
        //             vm.user.person.lastName
        //         );
        //
        //         vm.user.person.firstName = fullname.substr(0, spaceIndex);
        //         vm.user.person.lastName = fullname.substr(spaceIndex + 1);
        //
        //         console.log(
        //             '[WATCH] SAU:',
        //             vm.user.person.firstName,
        //             vm.user.person.lastName
        //         );
        //     }
        // });

        /**
         * Table definition
         */
        // vm.bsTableControl = {
        //     options: {
        //         data: vm.users,
        //         idField: 'id',
        //         sortable: true,
        //         striped: true,
        //         maintainSelected: true,
        //         clickToSelect: false,
        //         showColumns: false,
        //         singleSelect: true,
        //         showToggle: false,
        //         pagination: true,
        //         pageSize: vm.pageSize,
        //         pageList: [5, 10, 25, 50, 100],
        //         locale: settings.locale,
        //         sidePagination: 'server',
        //         columns: service.getTableDefinition(),
        //         onCheck: function (row, $element) {
        //             $scope.safeApply(function () {
        //                 vm.selectedUsers = [];
        //                 if (row.username && row.username != 'admin') {
        //                     vm.selectedUsers.push(row);
        //                 } else {
        //                     bsTableAPI('bsTableControl', 'uncheckBy', {field: 'username', values: ['admin']});
        //                 }
        //             });
        //         },
        //         onUncheck: function (row, $element) {
        //             $scope.safeApply(function () {
        //                 vm.selectedUsers = [];
        //             });
        //         },
        //         onPageChange: function (index, pageSize) {
        //             vm.pageSize = pageSize;
        //             vm.pageIndex = index;
        //
        //             vm.getUsers();
        //         }
        //     }
        // };

        // URL logo (cùng domain là dễ nhất)
        vm.logoUrl = '/assets/images/logo-xu-doan.png';

        vm.qrPreview = null;
        var qrLogoPromise = null;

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
            var paddingBottom = opts.paddingBottom != null ? opts.paddingBottom : 72;
            var logoRatio = opts.logoRatio || 0.22; // logo chiếm ~22% QR
            var margin = opts.margin != null ? opts.margin : 1;

            return $q(function (resolve, reject) {
                // Short numeric codes need enough modules around the logo to remain readable.
                var qrVersion = Math.max(4, QRCode.create(username, {errorCorrectionLevel: 'H'}).version);
                QRCode.toCanvas(username, {
                    width: qrSize,
                    margin: margin,
                    version: qrVersion,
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
                    if (!qrLogoPromise) { qrLogoPromise = loadImage(logoUrl); }
                    qrLogoPromise.then(function (logoImg) {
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
        vm.zoomPerson = {};
        vm.showStudentQr = function (user) {
            if (!settings.campaignsEnabled || !user || !user.username || vm.studentQrLoading) { return; }
            vm.studentQrLoading = true;
            return generateQrPro(String(user.username), vm.logoUrl, {qrSize: 1024, paddingBottom: 0, logoRatio: 0.20, margin: 4})
                .then(function (image) {
                    vm.openQr(image, user.person, String(user.username));
            }).catch(function (error) {
                toastr.error(error && error.data && error.data.message || 'Không tạo được QR học sinh. Vui lòng thử lại.');
            }).finally(function () { vm.studentQrLoading = false; });
        };
        vm.openQr = function (dataUrl,person,studentCode) {
            vm.currentQrCode = studentCode || '';
            vm.zoomPerson = person;
            vm.qrPreview = dataUrl;
            $('#qrModal').modal('show'); // Bootstrap 3/4
        };

        vm.photoPreviewUser = {};
        vm.photoPreviewUrl = null;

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

        $scope.profilePhoto = {

            uploadedFile: null,
            errorFile: null,
            selectedUser: null,
            isUploading: false,

            loadedImageData: null,
            croppedImage: null,

            cropper: null,
            cropModalInstance: null,

            resetState: function () {

                if ($scope.profilePhoto.cropper) {
                    $scope.profilePhoto.cropper.destroy();
                    $scope.profilePhoto.cropper = null;
                }

                $scope.profilePhoto.uploadedFile = null;
                $scope.profilePhoto.errorFile = null;
                $scope.profilePhoto.selectedUser = null;
                $scope.profilePhoto.isUploading = false;

                $scope.profilePhoto.loadedImageData = null;
                $scope.profilePhoto.croppedImage = null;
            },

            openCropModal: function () {

                if ($scope.profilePhoto.cropper) {
                    $scope.profilePhoto.cropper.destroy();
                    $scope.profilePhoto.cropper = null;
                }

                $scope.profilePhoto.cropModalInstance = modal.open({
                    animation: true,
                    templateUrl: 'user_list_crop_photo_modal.html',
                    scope: $scope,
                    size: 'lg',
                    backdrop: 'static'
                });
            },

            closeCropModal: function () {

                if ($scope.profilePhoto.cropper) {
                    $scope.profilePhoto.cropper.destroy();
                    $scope.profilePhoto.cropper = null;
                }

                if ($scope.profilePhoto.cropModalInstance) {
                    $scope.profilePhoto.cropModalInstance.close();
                    $scope.profilePhoto.cropModalInstance = null;
                }

                $timeout(function () {
                    $scope.profilePhoto.resetState();
                }, 100);
            },

            initCropperFromElement: function (imgEl) {

                if (!imgEl) return;

                if ($scope.profilePhoto.cropper) {
                    $scope.profilePhoto.cropper.destroy();
                    $scope.profilePhoto.cropper = null;
                }

                $scope.profilePhoto.cropper = new Cropper(imgEl, {
                    aspectRatio: 1,
                    viewMode: 1,
                    dragMode: 'move',
                    autoCropArea: 1,
                    responsive: true,
                    restore: false,
                    guides: true,
                    center: true,
                    highlight: false,
                    cropBoxMovable: true,
                    cropBoxResizable: true,
                    background: false,

                    ready: function () {
                        $scope.$applyAsync(function () {
                            $scope.profilePhoto.updatePreview();
                        });
                    },

                    crop: function () {
                        $scope.$applyAsync(function () {
                            $scope.profilePhoto.updatePreview();
                        });
                    }
                });
            },

            updatePreview: function () {

                if (!$scope.profilePhoto.cropper) return;

                try {

                    var canvas = $scope.profilePhoto.cropper.getCroppedCanvas({
                        width: 400,
                        height: 400,
                        imageSmoothingEnabled: true,
                        imageSmoothingQuality: 'high',
                        fillColor: '#fff'
                    });

                    if (canvas) {
                        $scope.profilePhoto.croppedImage = canvas.toDataURL('image/jpeg', 0.9);
                    }

                } catch (e) {
                    console.error(e);
                }
            },

            readFileAsDataURL: function (file) {

                return new Promise(function (resolve, reject) {

                    var reader = new FileReader();

                    reader.onload = function (e) {
                        resolve(e.target.result);
                    };

                    reader.onerror = reject;

                    reader.readAsDataURL(file);
                });
            },

            triggerUpload: function (file, errFiles, user) {

                $scope.profilePhoto.resetState();

                $scope.profilePhoto.uploadedFile = file || null;
                $scope.profilePhoto.errorFile = errFiles && errFiles[0] ? errFiles[0] : null;
                $scope.profilePhoto.selectedUser = user || null;

                if ($scope.profilePhoto.errorFile) {

                    if ($scope.profilePhoto.errorFile.$error === 'maxSize') {
                        toastr.error('Ảnh vượt quá 10MB');
                    } else {
                        toastr.error('Ảnh không hợp lệ');
                    }

                    return;
                }

                if (!file) return;

                if (!user || !user.id) {
                    toastr.error('Không xác định được user');
                    return;
                }

                var fileName = (file.name || '').toLowerCase();
                var fileType = (file.type || '').toLowerCase();

                var isHeic =
                    fileType === 'image/heic' ||
                    fileType === 'image/heif' ||
                    fileName.endsWith('.heic') ||
                    fileName.endsWith('.heif');

                function loadToCropModal(finalFile) {

                    $scope.profilePhoto.uploadedFile = finalFile;

                    $scope.profilePhoto.readFileAsDataURL(finalFile).then(function (dataUrl) {

                        $scope.$applyAsync(function () {
                            $scope.profilePhoto.loadedImageData = dataUrl;
                            $scope.profilePhoto.croppedImage = null;
                        });

                        $timeout(function () {
                            $scope.profilePhoto.openCropModal();
                        }, 120);

                    }).catch(function () {
                        toastr.error('Không thể đọc ảnh');
                    });
                }

                if (isHeic) {

                    heic2any({
                        blob: file,
                        toType: 'image/jpeg',
                        quality: 0.9
                    }).then(function (converted) {

                        var blob = Array.isArray(converted) ? converted[0] : converted;

                        var jpgFile = new File(
                            [blob],
                            file.name.replace(/\.(heic|heif)$/i, '.jpg'),
                            {
                                type: 'image/jpeg',
                                lastModified: Date.now()
                            }
                        );

                        loadToCropModal(jpgFile);

                    }).catch(function () {
                        toastr.error('Không thể chuyển HEIC sang JPG');
                    });

                } else {

                    loadToCropModal(file);

                }
            },

            canvasToFile: function (canvas, originalName) {

                return new Promise(function (resolve, reject) {

                    canvas.toBlob(function (blob) {

                        if (!blob) {
                            reject();
                            return;
                        }

                        var outputFile = new File(
                            [blob],
                            (originalName || 'avatar.jpg').replace(/\.(png|jpeg|jpg)$/i, '.jpg'),
                            {
                                type: 'image/jpeg',
                                lastModified: Date.now()
                            }
                        );

                        resolve(outputFile);

                    }, 'image/jpeg', 0.85);

                });
            },

            startUploadCroppedFile: function () {

                if (!$scope.profilePhoto.cropper) {
                    toastr.error('Chưa có vùng crop');
                    return;
                }

                if (!$scope.profilePhoto.selectedUser) {
                    toastr.error('Không xác định user');
                    return;
                }

                var canvas = $scope.profilePhoto.cropper.getCroppedCanvas({
                    width: 400,
                    height: 400,
                    fillColor: '#fff'
                });

                if (!canvas) {
                    toastr.error('Không thể crop ảnh');
                    return;
                }

                $scope.profilePhoto.isUploading = true;

                $scope.profilePhoto.canvasToFile(
                    canvas,
                    $scope.profilePhoto.uploadedFile.name
                ).then(function (file) {

                    $scope.profilePhoto.startUploadFile(
                        file,
                        $scope.profilePhoto.selectedUser
                    );

                }).catch(function () {

                    toastr.error('Không thể tạo file sau crop');

                });
            },

            startUploadFile: function (file, user) {

                var url =
                    settings.api.baseUrl +
                    settings.api.apiPrefix +
                    'users/photo/upload/'+user.id;

                file.upload = Upload.upload({
                        url: url,
                        data: {
                            file: file,
                            userId: user.id,
                            username: user.username
                        }
                    })

                    .progress(function (evt) {

                        $scope.$applyAsync(function () {

                            if (!$scope.profilePhoto.uploadedFile) {
                                $scope.profilePhoto.uploadedFile = file;
                            }

                            $scope.profilePhoto.uploadedFile.progress =
                                parseInt(100 * evt.loaded / evt.total);

                        });

                    })

                    .success(function () {

                        toastr.success('Upload ảnh thành công');

                        /*
                         * Refresh only the avatar that has just been updated.
                         * Changing photoVersion changes that image's ng-src and
                         * bypasses the browser cache without reloading vm.users.
                         */
                        var newPhotoVersion = new Date().getTime();

                        $scope.$applyAsync(function () {
                            user.photoVersion = newPhotoVersion;
                            user.hasPhoto = true;

                            if (vm.photoPreviewUser && vm.photoPreviewUser.id === user.id) {
                                vm.photoPreviewUrl = settings.api.baseUrl +
                                    'public/users/photo/' + user.username +
                                    '?v=' + newPhotoVersion;
                            }
                        });

                        if ($scope.profilePhoto.cropper) {
                            $scope.profilePhoto.cropper.destroy();
                            $scope.profilePhoto.cropper = null;
                        }

                        if ($scope.profilePhoto.cropModalInstance) {
                            $scope.profilePhoto.cropModalInstance.close();
                            $scope.profilePhoto.cropModalInstance = null;
                        }

                        $scope.profilePhoto.resetState();

                    })

                    .error(function () {

                        toastr.error('Upload thất bại');

                        $scope.profilePhoto.isUploading = false;

                    });
            }

        };

        vm.exportColumns = [
            {
                key: 'stt',
                title: 'STT',
                checked: true,
                disabled: true,
                getter: function (user, index) {
                    return index + 1;
                }
            },
            {
                key: 'patron',
                title: 'TÊN THÁNH',
                checked: true,
                getter: function (user, index) {
                    return user && user.person ? (user.person.patron || '') : '';
                }
            },
            {
                key: 'fullName',
                title: 'TÊN',
                checked: true,
                getter: function (user, index) {
                    if (!user || !user.person) return '';
                    return ((user.person.lastName || '') + ' ' + (user.person.firstName || '')).trim();
                }
            },
            {
                key: 'birthDate',
                title: 'NGÀY SINH',
                checked: true,
                getter: function (user, index) {
                    if (!user || !user.person || !user.person.birthDate) return '';
                    return moment(user.person.birthDate).format('DD/MM/YYYY');
                }
            },
            {
                key: 'username',
                title: 'MÃ HỌC SINH',
                checked: true,
                getter: function (user, index) {
                    return user ? (user.username || '') : '';
                }
            },
            {
                key: 'motherFullName',
                title: 'HỌ VÀ TÊN MẸ',
                checked: true,
                getter: function (user, index) {
                    return user && user.person ? (user.person.motherFullName || '') : '';
                }
            },
            {
                key: 'motherPhoneNumber',
                title: 'SĐT MẸ',
                checked: true,
                getter: function (user, index) {
                    return user && user.person ? (user.person.motherPhoneNumber || '') : '';
                }
            },
            {
                key: 'fatherFullName',
                title: 'HỌ VÀ TÊN BỐ',
                checked: true,
                getter: function (user, index) {
                    return user && user.person ? (user.person.fatherFullName || '') : '';
                }
            },
            {
                key: 'fatherPhoneNumber',
                title: 'SĐT BỐ',
                checked: true,
                getter: function (user, index) {
                    return user && user.person ? (user.person.fatherPhoneNumber || '') : '';
                }
            },
            {
                key: 'phoneNumber',
                title: 'SĐT CÁ NHÂN',
                checked: true,
                getter: function (user, index) {
                    return user && user.person ? (user.person.phoneNumber || '') : '';
                }
            },
            {
                key: 'enrollmentClass',
                title: 'LỚP',
                checked: true,
                getter: function (user, index) {
					return vm.getEnrollmentClassNames(user);
                }
            }
            // ,
            // {
            //     key: 'zaloStatus',
            //     title: 'CÓ BỐ MẸ TRONG NHÓM ZALO?',
            //     checked: true,
            //     getter: function (user, index) {
            //         return user && user.person ? vm.getZaloStatusName(user.person.zaloStatus) : '';
            //     }
            // },
            // {
            //     key: 'active',
            //     title: 'TRẠNG THÁI',
            //     checked: true,
            //     getter: function (user, index) {
            //         return user && user.active ? 'KÍCH HOẠT' : 'KHÔNG KÍCH HOẠT';
            //     }
            // }
        ];

        if (!vm.isIeltsRoomDomain) {
            vm.exportColumns.splice(5, 0, {
                key: 'qrImage', title: 'ẢNH QR', checked: true, isImage: true, excelOnly: true,
                getter: function (user) { return user && user.username ? String(user.username) : ''; }
            });
            vm.exportColumns.push(
                {key: 'tnttMemberType', title: 'THÀNH PHẦN TNTT', checked: true,
                    getter: function (user) { return vm.getTnttMemberTypeName((user || {}).person); }},
                {key: 'tnttBranch', title: 'NGÀNH TNTT', checked: true,
                    getter: function (user) { return vm.getTnttBranchName((user || {}).person); }},
                {key: 'tnttLevel', title: 'CẤP TNTT', checked: true,
                    getter: function (user) { return vm.getTnttLevelName((user || {}).person); }}
            );
        }

        vm.exportPreviewRows = [];
        var exportPreviewGeneration = 0;

        vm.getSelectedExportColumns = function () {
            return (vm.exportColumns || []).filter(function (col) {
                return col.checked && !(col.excelOnly && vm.exportMode === 'image');
            });
        };

        vm.buildExportPreviewRows = function () {
            var selectedColumns = vm.getSelectedExportColumns();
            var generation = ++exportPreviewGeneration;

            /*
             * Preview theo đúng thứ tự đang hiển thị.
             */
            var previewSource = vm.getDisplayedUsers().slice(0, 5);

            vm.exportPreviewRows = previewSource.map(function (user, rowIndex) {
                var row = {};

                angular.forEach(selectedColumns, function (col) {
                    row[col.key] = col.getter(user, rowIndex);
                });

                return row;
            });
            if (selectedColumns.some(function (col) { return col.isImage; })) {
                vm.exportPreviewRows.forEach(function (row) {
                    if (!row.qrImage) { return; }
                    generateQrPro(row.qrImage, vm.logoUrl, {qrSize: 1024, paddingBottom: 0, logoRatio: 0.20, margin: 4})
                        .then(function (image) { if (generation === exportPreviewGeneration) { row.qrImageData = image; } })
                        .catch(function () { if (generation === exportPreviewGeneration) { row.qrImageError = true; } });
                });
            }
        };

        vm.moveExportColumnUp = function (index) {
            if (index <= 0) return;
            var temp = vm.exportColumns[index - 1];
            vm.exportColumns[index - 1] = vm.exportColumns[index];
            vm.exportColumns[index] = temp;
            vm.buildExportPreviewRows();
        };

        vm.moveExportColumnDown = function (index) {
            if (index >= vm.exportColumns.length - 1) return;
            var temp = vm.exportColumns[index + 1];
            vm.exportColumns[index + 1] = vm.exportColumns[index];
            vm.exportColumns[index] = temp;
            vm.buildExportPreviewRows();
        };

        vm.exportMode = 'excel';
        vm.exportDateText = '';

        vm.openExportExcelModal = function () {
            vm.exportMode = 'excel';
            vm.exportDateText = moment().format('DD/MM/YYYY HH:mm');
            vm.buildExportPreviewRows();

            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'export_excel_modal.html',
                scope: $scope,
                size: 'lg',
                backdrop: 'static'
            });
        };

        vm.openExportImageModal = function () {
            vm.exportMode = 'image';
            vm.exportDateText = moment().format('DD/MM/YYYY HH:mm');
            vm.buildExportPreviewRows();

            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'export_excel_modal.html',
                scope: $scope,
                size: 'lg',
                backdrop: 'static'
            });
        };

        vm.buildExportRowsBySelectedColumns = function () {
            var selectedColumns = vm.getSelectedExportColumns();

            /*
             * Dùng danh sách đã sort giống bảng đang hiển thị.
             */
            var displayedUsers = vm.getDisplayedUsers();

            return displayedUsers.map(function (user, index) {
                var row = {};

                angular.forEach(selectedColumns, function (col) {
                    row[col.key] = col.getter(user, index);
                });

                return row;
            });
        };

        vm.exportStudentsToExcel = function () {
            if (vm.exportExcelBusy) { return; }
            var selectedColumns = vm.getSelectedExportColumns();

            if (!selectedColumns.length) {
                toastr.warning('Vui lòng chọn ít nhất 1 cột để xuất Excel.', 'Thông báo');
                return;
            }

            /*
             * Lấy đúng danh sách đang được nhìn thấy trên bảng.
             */
            var displayedUsers = vm.getDisplayedUsers().slice();

            var rows = displayedUsers.map(function (user, index) {
                var row = {};

                angular.forEach(selectedColumns, function (col) {
                    row[col.title] = col.isImage ? '' : col.getter(user, index);
                });

                return row;
            });

            if (!rows.length) {
                toastr.warning('Không có dữ liệu để xuất Excel.', 'Thông báo');
                return;
            }

            var worksheet = XLSX.utils.json_to_sheet(rows);
            var qrColumn = selectedColumns.findIndex(function (col) { return col.isImage; });

            var columnWidths = selectedColumns.map(function (col) {
                return col.isImage ? {wpx: 94} : { wch: Math.max(col.title.length + 2, 18) };
            });
            worksheet['!cols'] = columnWidths;
            if (qrColumn >= 0) {
                worksheet['!rows'] = [{}].concat(displayedUsers.map(function () { return {hpt: 70.5}; }));
            }

            var workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Danh sách học sinh');

            var fileName = 'danh_sach_hoc_sinh_' + moment().format('YYYYMMDD_HHmmss') + '.xlsx';
            var images = [], nextIndex = 0, missingCodes = 0;
            vm.exportExcelBusy = true; vm.exportExcelCompleted = 0; vm.exportExcelTotal = displayedUsers.length;
            function nextQr() {
                if (qrColumn < 0 || nextIndex >= displayedUsers.length) { return $q.when(); }
                var index = nextIndex++, code = displayedUsers[index] && displayedUsers[index].username;
                if (!code) { missingCodes++; vm.exportExcelCompleted = nextIndex; return $timeout(nextQr, 0); }
                return generateQrPro(String(code), vm.logoUrl, {qrSize: 1024, paddingBottom: 0, logoRatio: 0.20, margin: 4})
                    .then(function (image) {
                        images.push({row: index + 1, col: qrColumn, dataUrl: image});
                        vm.exportExcelCompleted = nextIndex;
                        return nextIndex % 10 === 0 ? $timeout(nextQr, 0) : nextQr();
                    });
            }
            return $q.when().then(nextQr).then(function () {
                if (qrColumn >= 0) {
                    window.StudentQrWorkbook.download(window.StudentQrWorkbook.withImages(XLSX, workbook, images), fileName);
                } else { XLSX.writeFile(workbook, fileName); }
                toastr.success('Xuất file Excel thành công.', 'Thông báo');
                if (missingCodes) { toastr.warning(missingCodes + ' học sinh chưa có mã; ô ảnh QR được để trống.', 'Thông báo'); }
                if (vm.modalInstance) { vm.modalInstance.close(); }
            }).catch(function (error) {
                toastr.error(error && error.message || 'Không xuất được file Excel. Vui lòng thử lại.', 'Thông báo');
            }).finally(function () { vm.exportExcelBusy = false; });
        };

        function exportImageEscapeHtml(value) {
            if (value === null || value === undefined) {
                return '';
            }

            return String(value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        }

        function getExportImageColumnWidth(col) {
            if (!col || !col.key) {
                return 140;
            }

            switch (col.key) {
                case 'stt':
                    return 60;
                case 'patron':
                    return 120;
                case 'fullName':
                    return 180;
                case 'birthDate':
                    return 130;
                case 'username':
                    return 160;
                case 'motherFullName':
                    return 220;
                case 'motherPhoneNumber':
                    return 150;
                case 'fatherFullName':
                    return 220;
                case 'fatherPhoneNumber':
                    return 150;
                case 'phoneNumber':
                    return 150;
                case 'enrollmentClass':
                    return 100;
                case 'zaloStatus':
                    return 180;
                case 'roles':
                    return 220;
                case 'active':
                    return 140;
                default:
                    return 160;
            }
        }

        function buildFullExportImageHtml(selectedColumns, rows) {
            var nowText = moment().format('DD/MM/YYYY HH:mm');
            var tableWidth = 0;

            angular.forEach(selectedColumns, function (col) {
                tableWidth += getExportImageColumnWidth(col);
            });

            if (tableWidth < 900) {
                tableWidth = 900;
            }

            var html = '';

            html += '<div id="exportImageFullArea" style="';
            html += 'background:#ffffff;';
            html += 'padding:28px 32px;';
            html += 'font-family:Arial, Helvetica, sans-serif;';
            html += 'color:#333;';
            html += 'width:' + (tableWidth + 64) + 'px;';
            html += 'box-sizing:border-box;';
            html += '">';

            html += '<div style="';
            html += 'font-size:24px;';
            html += 'font-weight:700;';
            html += 'text-align:center;';
            html += 'margin-bottom:22px;';
            html += 'text-transform:uppercase;';
            html += '">DANH SÁCH HỌC SINH</div>';

            html += '<table style="';
            html += 'border-collapse:collapse;';
            html += 'width:' + tableWidth + 'px;';
            html += 'table-layout:fixed;';
            html += 'font-size:14px;';
            html += '">';

            html += '<thead><tr>';

            angular.forEach(selectedColumns, function (col) {
                var width = getExportImageColumnWidth(col);

                html += '<th style="';
                html += 'width:' + width + 'px;';
                html += 'background:#2b1b13;';
                html += 'color:#ffffff;';
                html += 'border:1px solid #ffffff;';
                html += 'padding:10px 8px;';
                html += 'text-align:center;';
                html += 'vertical-align:middle;';
                html += 'font-weight:700;';
                html += 'box-sizing:border-box;';
                html += 'word-break:break-word;';
                html += 'white-space:normal;';
                html += '">';
                html += exportImageEscapeHtml(col.title);
                html += '</th>';
            });

            html += '</tr></thead>';

            html += '<tbody>';

            angular.forEach(rows, function (row, rowIndex) {
                var bgColor = rowIndex % 2 === 0 ? '#eee9e5' : '#ffffff';

                html += '<tr>';

                angular.forEach(selectedColumns, function (col) {
                    var width = getExportImageColumnWidth(col);
                    var value = row[col.key];

                    html += '<td style="';
                    html += 'width:' + width + 'px;';
                    html += 'background:' + bgColor + ';';
                    html += 'border:1px solid #ffffff;';
                    html += 'padding:9px 8px;';
                    html += 'vertical-align:middle;';
                    html += 'box-sizing:border-box;';
                    html += 'line-height:1.45;';
                    html += 'word-break:break-word;';
                    html += 'white-space:normal;';
                    html += '">';
                    html += exportImageEscapeHtml(value);
                    html += '</td>';
                });

                html += '</tr>';
            });

            html += '</tbody>';
            html += '</table>';

            html += '<div style="';
            html += 'font-size:13px;';
            html += 'color:#666;';
            html += 'text-align:right;';
            html += 'margin-top:18px;';
            html += '">Ngày xuất: ' + exportImageEscapeHtml(nowText) + '</div>';

            html += '</div>';

            return html;
        }

        vm.exportStudentsToImage = function () {
            var selectedColumns = vm.getSelectedExportColumns();

            if (!selectedColumns.length) {
                toastr.warning('Vui lòng chọn ít nhất 1 cột để xuất ảnh.', 'Thông báo');
                return;
            }

            if (!vm.users || !vm.users.length) {
                toastr.warning('Không có dữ liệu để xuất ảnh.', 'Thông báo');
                return;
            }

            if (typeof html2canvas === 'undefined') {
                toastr.error('Chưa tải thư viện html2canvas. Vui lòng kiểm tra file index.html.', 'Thông báo');
                return;
            }

            var rows = vm.buildExportRowsBySelectedColumns();

            if (!rows || !rows.length) {
                toastr.warning('Không có dữ liệu để xuất ảnh.', 'Thông báo');
                return;
            }

            blockUI.start('Đang xuất ảnh...');

            var oldExportWrapper = document.getElementById('exportImageFullWrapper');
            if (oldExportWrapper && oldExportWrapper.parentNode) {
                oldExportWrapper.parentNode.removeChild(oldExportWrapper);
            }

            var wrapper = document.createElement('div');
            wrapper.id = 'exportImageFullWrapper';

            wrapper.style.position = 'absolute';
            wrapper.style.left = '-100000px';
            wrapper.style.top = '0';
            wrapper.style.zIndex = '-1';
            wrapper.style.background = '#ffffff';
            wrapper.style.overflow = 'visible';

            wrapper.innerHTML = buildFullExportImageHtml(selectedColumns, rows);

            document.body.appendChild(wrapper);

            $timeout(function () {
                var exportElement = document.getElementById('exportImageFullArea');

                if (!exportElement) {
                    blockUI.stop();

                    if (wrapper && wrapper.parentNode) {
                        wrapper.parentNode.removeChild(wrapper);
                    }

                    toastr.error('Không tìm thấy vùng dữ liệu để xuất ảnh.', 'Thông báo');
                    return;
                }

                var exportWidth = exportElement.scrollWidth;
                var exportHeight = exportElement.scrollHeight;

                html2canvas(exportElement, {
                    backgroundColor: '#ffffff',
                    scale: 2,
                    useCORS: true,
                    allowTaint: true,
                    logging: false,
                    scrollX: 0,
                    scrollY: 0,
                    width: exportWidth,
                    height: exportHeight,
                    windowWidth: exportWidth,
                    windowHeight: exportHeight
                }).then(function (canvas) {
                    var imageData = canvas.toDataURL('image/png');
                    var fileName = 'danh_sach_hoc_sinh_' + moment().format('YYYYMMDD_HHmmss') + '.png';

                    var link = document.createElement('a');
                    link.href = imageData;
                    link.download = fileName;

                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);

                    if (wrapper && wrapper.parentNode) {
                        wrapper.parentNode.removeChild(wrapper);
                    }

                    blockUI.stop();
                    toastr.success('Xuất ảnh thành công.', 'Thông báo');

                    if (vm.modalInstance) {
                        vm.modalInstance.close();
                    }

                    $scope.$applyAsync();
                }).catch(function (error) {
                    console.error('Export image error:', error);

                    if (wrapper && wrapper.parentNode) {
                        wrapper.parentNode.removeChild(wrapper);
                    }

                    blockUI.stop();
                    toastr.error('Có lỗi xảy ra khi xuất ảnh.', 'Thông báo');

                    $scope.$applyAsync();
                });
            }, 500);
        };

        $scope.$watch(function () {
            return (vm.exportColumns || []).map(function (col) {
                return col.checked;
            }).join('|');
        }, function () {
            vm.buildExportPreviewRows();
        });

        vm.filterEnrollmentClassByRole = function (so) {
            return so && Number(so.schoolId) === vm.directorySchoolId;
        };

    }

})();
