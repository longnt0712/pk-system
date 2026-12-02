(function () {
    'use strict';

    angular.module('Hrm.EnrolmentClass').controller('EnrolmentClassController', EnrolmentClassController);

    // Gọi biểu thức một lần khi phần tử sắp cuộn tới (cách 200px). Trình duyệt cũ: gọi ngay.
    angular.module('Hrm.EnrolmentClass').directive('revealOnScroll', ['$parse', function ($parse) {
        return {
            restrict: 'A',
            link: function (scope, element, attrs) {
                var onReveal = $parse(attrs.revealOnScroll), done = false, observer = null;
                function reveal() {
                    if (done) { return; }
                    done = true;
                    if (observer) { observer.disconnect(); observer = null; }
                    scope.$evalAsync(function () { onReveal(scope); });
                }
                if (!window.IntersectionObserver) { reveal(); return; }
                observer = new window.IntersectionObserver(function (entries) {
                    if (entries.some(function (entry) { return entry.isIntersecting; })) { reveal(); }
                }, {rootMargin: '200px 0px'});
                observer.observe(element[0]);
                scope.$on('$destroy', function () { if (observer) { observer.disconnect(); } });
            }
        };
    }]);

    angular.module('Hrm.EnrolmentClass').directive('homeworkProgressWheel', function () {
        return {
            restrict: 'A',
            link: function (scope, element) {
                var control = element[0];
                function ancestor(node, className) {
                    for (var parent = node.parentElement; parent; parent = parent.parentElement) {
                        if (parent.classList.contains(className)) { return parent; }
                    }
                    return null;
                }
                function wheel(event) {
                    // Keep browser zoom and normal scrolling on unfocused controls.
                    if (event.ctrlKey || !event.cancelable || control.ownerDocument.activeElement !== control || control.disabled) { return; }
                    var table = ancestor(control, 'class-homework-review-table');
                    if (!table) { return; }
                    // Native select can repaint its selected option while a scroll is composited.
                    // Remove focus first so the status color stays stable during table scrolling.
                    control.blur();
                    event.preventDefault(); event.stopPropagation();
                    var dx = event.deltaX || 0, dy = event.deltaY || 0;
                    if (event.deltaMode === 1) { dx *= 20; dy *= 20; }
                    else if (event.deltaMode === 2) { dx *= table.clientWidth; dy *= table.clientHeight; }
                    if (event.shiftKey && !dx) { dx = dy; dy = 0; }
                    var beforeTop = table.scrollTop, beforeLeft = table.scrollLeft;
                    table.scrollTop += dy; table.scrollLeft += dx;
                    var outer = ancestor(table, 'class-day-plan-body');
                    if (outer) {
                        outer.scrollTop += dy - (table.scrollTop - beforeTop);
                        outer.scrollLeft += dx - (table.scrollLeft - beforeLeft);
                    }
                }
                control.addEventListener('wheel', wheel, {passive: false});
                scope.$on('$destroy', function () { control.removeEventListener('wheel', wheel); });
            }
        };
    });

    EnrolmentClassController.$inject = [
        '$rootScope', '$scope', 'toastr', '$uibModal', 'EnrolmentClassService', '$state', '$stateParams', 'ClassAssignmentPicker', 'TeachingPdf', '$q'
    ];

    function EnrolmentClassController($rootScope, $scope, toastr, modal, service, $state, $stateParams, assignmentPicker, teachingPdf, $q) {
        $scope.$on('$viewContentLoaded', function () {
            App.initAjax();
        });

        $rootScope.settings.layout.pageContentWhite = true;
        $rootScope.settings.layout.pageBodySolid = false;
        $rootScope.settings.layout.pageSidebarClosed = false;

        var vm = this;
        vm.schoolId = Number(($state.current.data || {}).enrolmentSchoolId) === 1 ? 1 : 2;
        vm.listTitle = vm.schoolId === 1 ? 'Lớp tiếng Anh' : 'Lớp nhà thờ';
        vm.scheduleClassId = Number($stateParams.scheduleClassId) || null;
        vm.schedulePageMode = vm.scheduleClassId !== null;
        vm.schedulePageLoading = vm.schedulePageMode;
        vm.schedulePageError = '';
        vm.schedulePageLoaded = false;
        vm.schedulePageUrl = function (item) {
            if (!item || !item.id) { return ''; }
            return $state.href($state.current.name, {scheduleClassId: item.id}, {absolute: true});
        };
        vm.classListUrl = function () {
            return $state.href($state.current.name, {scheduleClassId: null}, {absolute: true});
        };
        vm.canAccessList = function () {
            var s = $rootScope.settings || {};
            var manager = s.isAdmin || s.isEducationManagerment || s.isStudentManagerment || s.isStaff;
            if (vm.schoolId === 1) {
                return window.location.hostname.toLowerCase() === 'ieltsroom.com' && !!(manager || s.isViewer);
            }
            return !!(manager || !s.isViewer);
        };
        var classLoadRequest = 0;
        vm.allClasses = [];
        vm.visibleClasses = [];
        vm.teacherCandidates = [];
        vm.candidatesLoading = false;
        vm.candidatesError = false;
        var candidatesRequest = 0;
        vm.expanded = {};
        vm.searchText = '';
        vm.enrolmentClass = {};
        vm.churchClassTypes = [
            {value: false, label: 'Lớp học sinh'},
            {value: true, label: 'Lớp phụ trách'}
        ];
        vm.saving = false;
        vm.modalInstance = null;
        vm.teamBoard = null;
        vm.teamBoardModal = null;
        vm.teamSearchText = '';
        vm.teamBoardSaving = false;
		vm.scheduleClass = null;
		vm.scheduleEntries = [];
		vm.scheduleCalendarDays = [];
		vm.scheduleWeekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
		vm.scheduleMonthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
		vm.scheduleTopics = [];
		vm.scheduleListeningItems = [];
		vm.scheduleListeningItemsLoading = false;
		var scheduleListeningItemsRequest = 0;
		vm.assignableIeltsTests = [];
		vm.assignableIeltsTestsLoading = false;
		vm.scheduleLoading = false;
		vm.scheduleSettingsLoading = false;
		vm.scheduleSettingsError = false;
		vm.scheduleTopicsLoading = false;
		vm.taskCategoryTopics = [];
		vm.taskCategoryTopicsError = false;
		vm.scheduleTopicCategories = [];
		vm.scheduleTopicCategoriesLoading = false;
		vm.scheduleTopicCategoriesError = false;
		vm.scheduleTopicCategoriesSaving = false;
		vm.topicCategorySettingsLoaded = false;
		vm.topicCategorySearch = '';
		vm.scheduleSaving = false;
		vm.scheduleDaySaving = false;
		vm.scheduleDayDeleting = false;
		vm.scheduleDayIsExtraDate = false;
		vm.scheduleModal = null;
		vm.scheduleDayModal = null;
		vm.scheduleDay = null;
		vm.scheduleStudents = [];
		vm.scheduleStudentsLoading = false;
		vm.scheduleStudentsError = false;
		vm.scheduleTaskCategories = [];
		vm.scheduleTopicSources = [];
		vm.comprehensiveTaskCategories = [];
		vm.taskEditor = null;
		vm.taskEditorIndex = -1;
		vm.taskStatuses = [{id: 'TODO', name: 'Chưa làm'}, {id: 'IN_PROGRESS', name: 'Đang thực hiện'}, {id: 'DONE', name: 'Hoàn thành'}];
		vm.homeworkProgressLevels = [10, 20, 30, 40, 50, 60, 70, 80, 90];
		vm.studentTaskStatuses = [{id: 'TODO', name: 'Chưa làm (0%)'}, {id: 'DONE', name: 'Đã làm (100%)'}, {id: 'NEEDS_REVIEW', name: 'Cần bổ sung'}];
        angular.forEach(vm.homeworkProgressLevels, function (percent) { vm.studentTaskStatuses.push({id: 'PROGRESS_' + percent,
            name: (percent >= 85 ? 'Đã làm' : percent > 40 ? 'Chưa hoàn thành' : 'Chưa làm') + ' (' + percent + '%)'}); });
		var scheduleStudentsRequest = 0;
        var scheduleAttendanceRequest = 0;
        var homeworkReviewRequest = 0;
        var homeworkCellSaveRequest = 0;
        var homeworkCellDrafts = {};
        var homeworkCellSaveQueue = [], homeworkCellSaveActive = false;
        vm.homeworkCellSaving = false;
        vm.previousHomeworkDay = null;
        vm.previousHomeworkTasks = [];
        vm.homeworkReviewRows = [];
        vm.homeworkReviewLoading = false;
        vm.homeworkReviewError = false;
        vm.homeworkReviewSearch = '';
        vm.homeworkReviewFilter = 'ALL';
        vm.homeworkColumnVisibility = {
            number: true,
            overall: true,
            attendance: true,
            tasks: {}
        };
        vm.scheduleAttendanceByStudent = {};
        vm.scheduleAttendanceLoading = false;
        vm.scheduleAttendanceLoaded = false;
        vm.scheduleAttendanceError = false;
		vm.topicSelectionOpen = {classTopicIds: false, homeworkTopicIds: false};
		vm.weeklyDayOptions = [
			{value: 1, label: 'Thứ 2', shortLabel: 'T2'},
			{value: 2, label: 'Thứ 3', shortLabel: 'T3'},
			{value: 3, label: 'Thứ 4', shortLabel: 'T4'},
			{value: 4, label: 'Thứ 5', shortLabel: 'T5'},
			{value: 5, label: 'Thứ 6', shortLabel: 'T6'},
			{value: 6, label: 'Thứ 7', shortLabel: 'T7'},
			{value: 7, label: 'Chủ nhật', shortLabel: 'CN'}
		];
		vm.originalParentId = null;

		vm.isAdmin = function () {
			var currentSettings = $rootScope.settings || {};
			return currentSettings.isAdmin === true;
		};

		vm.canCreateRootClass = function () {
			var currentSettings = $rootScope.settings || {};
			return currentSettings.isAdmin === true
				|| (vm.schoolId === 2 && currentSettings.isEducationManagerment === true);
		};

		vm.findClass = function (classId) {
			var found = null;
			angular.forEach(vm.allClasses, function (item) {
				if (!found && item.id === classId) {
					found = item;
				}
			});
			return found;
		};

        vm.load = function () {
            var request = ++classLoadRequest;
            if ($rootScope.settings.permissionsLoaded === false || !vm.canAccessList()) {
                vm.allClasses = [];
                vm.rebuildTree();
                return;
            }
            service.getTree(vm.schoolId).then(function (data) {
                if (request !== classLoadRequest || !vm.canAccessList()) { return; }
                vm.allClasses = (angular.isArray(data) ? data : []).filter(function (item) {
                    return Number(item.schoolId) === vm.schoolId;
                });
                angular.forEach(vm.allClasses, function (item) {
                    if (angular.isUndefined(vm.expanded[item.id])) {
                        vm.expanded[item.id] = true;
                    }
                });
                vm.rebuildTree();
                if (vm.schedulePageMode && !vm.schedulePageLoaded) {
                    var scheduleItem = vm.findClass(vm.scheduleClassId);
                    vm.schedulePageLoading = false;
                    if (!scheduleItem || scheduleItem.parentId || scheduleItem.canEdit !== true) {
                        vm.schedulePageError = 'Không tìm thấy lớp hoặc bạn không có quyền thiết lập lớp này.';
                        return;
                    }
                    vm.schedulePageLoaded = true;
                    vm.openClassSchedule(scheduleItem);
                }
            }, function () {
                if (request !== classLoadRequest) { return; }
                vm.allClasses = [];
                vm.rebuildTree();
                if (vm.schedulePageMode) {
                    vm.schedulePageLoading = false;
                    vm.schedulePageError = 'Không tải được thông tin lớp. Vui lòng thử lại.';
                }
                toastr.error('Không tải được ' + vm.listTitle.toLowerCase() + '. Vui lòng thử lại.', 'Lỗi');
            });
        };

        vm.loadTeachers = function (parentClassId, pruneSelection, classId) {
            var request = ++candidatesRequest;
            vm.candidatesLoading = true;
            vm.candidatesError = false;
            return service.getResponsibleCandidates(parentClassId, classId).then(function (data) {
                if (request !== candidatesRequest) { return; }
                vm.candidatesLoading = false;
                vm.teacherCandidates = angular.isArray(data) ? data : [];
                angular.forEach(vm.teacherCandidates, function (candidate) {
                    candidate.originalDisplayName = candidate.originalDisplayName || candidate.displayName;
                    candidate.displayName = responsibleDisplayName(candidate);
                });
				vm.teacherCandidates.sort(function (a, b) {
					return (a.displayName || a.username || '').localeCompare(
						b.displayName || b.username || '', 'vi');
				});

				if (pruneSelection && vm.enrolmentClass) {
					var allowed = {};
					angular.forEach(vm.teacherCandidates, function (candidate) {
						allowed[candidate.id] = true;
					});
					vm.enrolmentClass.deputyTeacherIds = (vm.enrolmentClass.deputyTeacherIds || []).filter(function (id) {
						return allowed[id] === true;
					});
                    if (!allowed[vm.enrolmentClass.primaryTeacherId]) {
                        vm.enrolmentClass.primaryTeacherId = null;
                    }
				}
            }, function () {
                if (request !== candidatesRequest) { return; }
                vm.candidatesLoading = false;
                vm.candidatesError = true;
                vm.teacherCandidates = [];
                toastr.error('Không tải được danh sách người phụ trách. Vui lòng thử lại.', 'Lỗi');
            });
        };

        vm.primaryChanged = function () {
            var primary = vm.enrolmentClass.primaryTeacherId;
            vm.enrolmentClass.deputyTeacherIds = (vm.enrolmentClass.deputyTeacherIds || []).filter(function (id) {
                return !sameTeamId(id, primary);
            });
        };

        vm.deputyCandidates = function () {
            return vm.teacherCandidates.filter(function (candidate) {
                return !sameTeamId(candidate.id, vm.enrolmentClass.primaryTeacherId);
            });
        };

		vm.parentChanged = function () {
			vm.loadTeachers(vm.enrolmentClass.parentId, true, vm.enrolmentClass.id);
		};

        vm.rebuildTree = function () {
            var byId = {};
            var children = {};
            var roots = [];
            var query = (vm.searchText || '').toLowerCase().trim();
            var included = {};

            angular.forEach(vm.allClasses, function (item) {
                byId[item.id] = item;
                children[item.id] = [];
            });

            angular.forEach(vm.allClasses, function (item) {
                if (item.parentId && byId[item.parentId] && item.parentId !== item.id) {
                    children[item.parentId].push(item);
                } else {
                    roots.push(item);
                }
            });

			function treeLabel(item, path) {
				path = path || {};
				if (!item || path[item.id]) {
					return item ? (item.name || '') : '';
				}
				path[item.id] = true;
				var parent = item.parentId ? byId[item.parentId] : null;
				return parent
					? treeLabel(parent, path) + ' / ' + (item.name || '')
					: (item.name || '');
			}
			angular.forEach(vm.allClasses, function (item) {
				item.treeLabel = treeLabel(item, {});
			});

            function sortItems(items) {
                items.sort(function (a, b) {
                    return (a.name || '').localeCompare(b.name || '', 'vi', {numeric: true});
                });
            }

            sortItems(roots);
            angular.forEach(children, sortItems);

            if (query) {
                angular.forEach(vm.allClasses, function (item) {
                    var haystack = ((item.name || '') + ' ' + (item.code || '')).toLowerCase();
                    if (haystack.indexOf(query) < 0) {
                        return;
                    }
                    var current = item;
                    var guard = {};
                    while (current && !guard[current.id]) {
                        included[current.id] = true;
                        guard[current.id] = true;
                        current = current.parentId ? byId[current.parentId] : null;
                    }
                });
            }

            var result = [];
            var visited = {};
            function append(item, level) {
                if (!item || visited[item.id] || (query && !included[item.id])) {
                    return;
                }
                visited[item.id] = true;
                item.level = level;
                item.levelMarkers = [];
                for (var depth = 0; depth < level; depth++) {
                    item.levelMarkers.push(depth);
                }
                item.hasChildren = children[item.id].length > 0;
                result.push(item);
                if (query || vm.expanded[item.id]) {
                    angular.forEach(children[item.id], function (child) {
                        append(child, level + 1);
                    });
                }
            }

            angular.forEach(roots, function (root) { append(root, 0); });
            vm.visibleClasses = result;
        };

        vm.toggle = function (item) {
            if (!item.hasChildren) {
                return;
            }
            vm.expanded[item.id] = !vm.expanded[item.id];
            vm.rebuildTree();
        };

        vm.teacherNames = function (item, primaryOnly) {
            return (item.teachers || []).filter(function (teacher) {
                return sameTeamId(teacher.id, item.primaryTeacherId) === primaryOnly;
            }).map(function (teacher) {
                return responsibleDisplayName(teacher);
            }).join(', ');
        };

        function responsibleDisplayName(user) {
            if (!user) {
                return '';
            }

            var person = user.person || {};
            // Match the student list: family name followed by given name, including compound names.
            var lastName = cleanDisplayText(person.lastName || user.lastName || '');
            var firstName = cleanDisplayText(person.firstName || user.firstName || '');
            var fullName = cleanDisplayText(lastName + ' ' + firstName);

            if (fullName) {
                return fullName;
            }

            fullName = cleanDisplayText(user.originalDisplayName || user.displayName || '');
            if (fullName) {
                return fullName;
            }

            return user.username || '';
        }

        function cleanDisplayText(value) {
            if (value === null || angular.isUndefined(value)) {
                return '';
            }
            return String(value).replace(/\s+/g, ' ').trim();
        }

        function sameTeamId(first, second) {
            if (first === null || angular.isUndefined(first)) {
                return second === null || angular.isUndefined(second);
            }
            if (second === null || angular.isUndefined(second)) {
                return false;
            }
            return String(first) === String(second);
        }

        vm.decorateTeamBoard = function (board) {
            if (!board) {
                vm.teamBoard = null;
                return;
            }
            board.unassignedStudents = board.unassignedStudents || [];
            board.teams = board.teams || [];
            board.columns = [{
                id: null,
                name: 'Chưa phân đội',
                code: '',
                unassigned: true,
                students: board.unassignedStudents
            }].concat(board.teams);

            angular.forEach(board.columns, function (column) {
                column.students = column.students || [];
                sortTeamStudents(column.students);
                angular.forEach(column.students, function (student) {
                    student._teamId = column.id;
                    student._targetTeamId = column.id;
                });
            });
            vm.teamBoard = board;
        };

        vm.openTeamBoard = function (item) {
            if (!item || !item.id || item.canManageTeams !== true) {
                toastr.warning('Bạn không được phân đội cho lớp này.', 'Thông báo');
                return;
            }
            vm.teamSearchText = '';
            service.getTeamBoard(item.id).then(function (data) {
                if (!data) {
                    toastr.error('Không tải được danh sách phân đội.', 'Lỗi');
                    return;
                }
                vm.decorateTeamBoard(data);
                vm.teamBoardModal = modal.open({
                    animation: true,
                    templateUrl: 'team_board_modal.html',
                    scope: $scope,
                    size: 'lg',
                    windowClass: 'class-management-modal-window team-board-modal-window',
                    backdrop: 'static'
                });
            }, function () {
                toastr.error('Không tải được danh sách phân đội hoặc bạn không có quyền.', 'Lỗi');
            });
        };

        function normalizeVietnameseText(value) {
            if (value === null || angular.isUndefined(value)) {
                return '';
            }

            var text = String(value)
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();

            if (text.normalize) {
                text = text.normalize('NFC');
            }

            return text;
        }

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

        function studentNameParts(student) {
            var person = student && student.person ? student.person : {};
            return {
                lastName: student && student.lastName
                    ? student.lastName
                    : (person.lastName || ''),
                firstName: student && student.firstName
                    ? student.firstName
                    : (person.firstName || '')
            };
        }

        function buildTeamStudentNameSortKey(student) {
            var parts = studentNameParts(student);
            var fullName = normalizeVietnameseText(
                normalizeVietnameseText(parts.lastName) + ' ' +
                removeNameNote(parts.firstName)
            );

            if (!fullName) {
                fullName = normalizeVietnameseText(
                    student && (student.displayName || student.username)
                );
            }

            if (!fullName) {
                return '';
            }

            return fullName.split(' ').reverse().join('|');
        }

        function sortTeamStudents(students) {
            students.sort(function (first, second) {
                var firstKey = buildTeamStudentNameSortKey(first);
                var secondKey = buildTeamStudentNameSortKey(second);

                if (firstKey < secondKey) {
                    return -1;
                }
                if (firstKey > secondKey) {
                    return 1;
                }

                return normalizeVietnameseText(first && first.username)
                    .localeCompare(normalizeVietnameseText(second && second.username));
            });
        }

        vm.studentName = function (student) {
            if (!student) {
                return '';
            }

            var parts = studentNameParts(student);
            var fullName = (parts.lastName + ' ' + parts.firstName)
                .replace(/\s+/g, ' ')
                .trim();

            return fullName || student.displayName || student.username || 'Học sinh';
        };

        vm.teamStudentFilter = function (student) {
            var gender = (student.person || {}).gender || student.gender || '';
            if (vm.teamStudentGender && gender !== vm.teamStudentGender) { return false; }
            var query = (vm.teamSearchText || '').toLowerCase().trim();
            if (!query) {
                return true;
            }
            var value = (vm.studentName(student) + ' ' + (student.username || '')).toLowerCase();
            return value.indexOf(query) >= 0;
        };

        vm.teamGenderOptions = [{id:'M',label:'Nam',icon:'fa-mars'},{id:'F',label:'Nữ',icon:'fa-venus'},{id:'MIXED',label:'Tổng hợp',icon:'fa-users'}];
        vm.isCaptain = function (column, student) { return sameTeamId(column.captainId, student.id); };
        vm.isDeputy = function (column, student) { return (column.deputyIds || []).some(function (id) { return sameTeamId(id, student.id); }); };
        vm.changeTeamSettings = function (column, payload) {
            if (!vm.teamBoard || !column || column.unassigned || vm.teamBoardSaving) { return; }
            vm.teamBoardSaving = true;
            payload.expectedKey = column.leadershipKey;
            return service.updateTeamSettings(vm.teamBoard.classId, column.id, payload).then(function (data) {
                if (!data) { throw new Error('Chưa lưu được đội.'); }
                vm.decorateTeamBoard(data);
                vm.teamBoardSaving = false;
            }).catch(function (error) {
                toastr.error(error && error.data && error.data.message || 'Chưa lưu được đội. Danh sách sẽ được tải lại.', 'Thông báo');
                vm.reloadTeamBoard();
            });
        };
        vm.chooseTeamGender = function (column, gender) {
            if ((column.gender || 'MIXED') === gender) { return; }
            return vm.changeTeamSettings(column, {gender:gender});
        };
        vm.chooseTeamLeader = function (column, student, role) {
            var selected = role === 'CAPTAIN' ? vm.isCaptain(column,student) : vm.isDeputy(column,student);
            return vm.changeTeamSettings(column, {userId:student.id,role:selected?'MEMBER':role});
        };

        vm.findTeamColumn = function (teamId) {
            var found = null;
            angular.forEach((vm.teamBoard && vm.teamBoard.columns) || [], function (column) {
                if (!found && sameTeamId(column.id, teamId)) {
                    found = column;
                }
            });
            return found;
        };

        vm.removeDraggedStudent = function (sourceColumn, student) {
            if (!sourceColumn || !student) {
                return;
            }
            for (var index = 0; index < sourceColumn.students.length; index++) {
                if (sourceColumn.students[index].id === student.id) {
                    sourceColumn.students.splice(index, 1);
                    return;
                }
            }
        };

        vm.persistStudentMove = function (student, targetTeamId) {
            if (!vm.teamBoard || !student || vm.teamBoardSaving) {
                return;
            }
            vm.teamBoardSaving = true;
            service.moveStudentToTeam(vm.teamBoard.classId, {
                userId: student.id,
                targetTeamId: targetTeamId
            }).then(function (data) {
                if (!data) {
                    toastr.error('Không thể chuyển đội cho học sinh.', 'Lỗi');
                    vm.reloadTeamBoard();
                    return;
                }
                vm.decorateTeamBoard(data);
                vm.teamBoardSaving = false;
            }, function () {
                toastr.error('Không thể chuyển đội. Danh sách sẽ được tải lại.', 'Lỗi');
                vm.reloadTeamBoard();
            });
        };

        vm.dropStudent = function (targetColumn, student) {
            if (!targetColumn || !student || vm.teamBoardSaving || sameTeamId(student._teamId, targetColumn.id)) {
                return false;
            }
            targetColumn.students.push(student);
            student._teamId = targetColumn.id;
            student._targetTeamId = targetColumn.id;
            vm.persistStudentMove(student, targetColumn.id);
            return true;
        };

        vm.moveStudentFromSelect = function (student) {
            if (!student || vm.teamBoardSaving || sameTeamId(student._teamId, student._targetTeamId)) {
                return;
            }
            var sourceColumn = vm.findTeamColumn(student._teamId);
            var targetColumn = vm.findTeamColumn(student._targetTeamId);
            if (!targetColumn) {
                student._targetTeamId = student._teamId;
                return;
            }
            vm.removeDraggedStudent(sourceColumn, student);
            targetColumn.students.push(student);
            student._teamId = targetColumn.id;
            vm.persistStudentMove(student, targetColumn.id);
        };

        vm.reloadTeamBoard = function () {
            if (!vm.teamBoard || !vm.teamBoard.classId) {
                vm.teamBoardSaving = false;
                return;
            }
            service.getTeamBoard(vm.teamBoard.classId).then(function (data) {
                vm.decorateTeamBoard(data);
                vm.teamBoardSaving = false;
            }, function () {
                vm.teamBoardSaving = false;
            });
        };

		vm.openClassSchedule = function (item) {
			if (!item || !item.id || item.canEdit !== true || item.parentId) {
				toastr.warning('Bạn không được thiết lập lịch cho lớp này.', 'Thông báo');
				return;
			}
			vm.scheduleClass = angular.copy(item);
			vm.scheduleClass.visibleTopicCategoryIds = [];
			vm.scheduleClass.hiddenTopicCategoryIds = [];
			vm.taskEditor = null;
			vm.scheduleTaskCategories = [];
			vm.scheduleTopicSources = [];
			vm.comprehensiveTaskCategories = [];
			vm.loadScheduleStudents();
			vm.scheduleClass.weeklySessions = [];
			vm.scheduleTopics = [];
			vm.scheduleTopicCategories = [];
			// Category chỉ tải khi cuộn tới "Thiết lập bài học" hoặc khi mở form task.
			vm.scheduleTopicCategoriesRequested = false;
			vm.scheduleTopicCategoriesLoading = false;
			vm.scheduleTopicCategoriesError = false;
			vm.weeklySessionsRevealed = false;
			vm.learningSettingsRevealed = false;
			vm.scheduleTopicCategoriesSaving = false;
			vm.topicCategorySettingsLoaded = false;
			vm.topicCategorySearch = '';
			vm.scheduleListeningItems = [];
			vm.scheduleListeningItemsLoading = false;
			vm.assignableIeltsTests = [];
			vm.scheduleMonthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
			vm.scheduleMonthLabel = 'THÁNG ' + (vm.scheduleMonthDate.getMonth() + 1)
				+ ' / ' + vm.scheduleMonthDate.getFullYear();
			vm.scheduleSettingsLoading = true;
			vm.scheduleSettingsError = false;
			vm.assignableIeltsTestsLoading = false;
			vm.scheduleLoading = true;
			if (!vm.schedulePageMode) {
				vm.scheduleModal = modal.open({
					animation: true,
					templateUrl: 'class_schedule_modal.html',
					scope: $scope,
					size: 'lg',
					windowClass: 'class-management-modal-window class-schedule-modal-window',
					backdrop: 'static'
				});
			}

			service.getOne(item.id).then(function (classData) {
				if (!classData || classData.canEdit !== true) {
					throw new Error('forbidden');
				}
				vm.scheduleClass = angular.extend(vm.scheduleClass, angular.copy(classData));
				vm.scheduleClass.hiddenTopicCategoryIds = angular.isArray(classData.hiddenTopicCategoryIds)
					? classData.hiddenTopicCategoryIds.slice() : [];
				vm.topicCategorySettingsLoaded = true;
				vm.initializeTopicCategoryVisibility();
				vm.scheduleClass.weeklySessions = (classData.weeklySessions || []).map(function (session) {
					return {
						id: session.id,
						dayOfWeek: session.dayOfWeek,
						startTimeValue: parseScheduleTime(session.startTime),
						endTimeValue: parseScheduleTime(session.endTime)
					};
				});
				vm.scheduleSettingsLoading = false;
				vm.scheduleSettingsError = false;
				if (!vm.scheduleLoading) { vm.buildScheduleCalendar(); }
			}, function () {
				vm.scheduleSettingsLoading = false;
				vm.scheduleSettingsError = true;
				toastr.error('Không tải được các buổi học đã thiết lập.', 'Lỗi');
			});

			vm.loadScheduleMonth();
		};

		vm.revealWeeklySessions = function () {
			vm.weeklySessionsRevealed = true;
		};

		vm.revealLearningSettings = function () {
			vm.learningSettingsRevealed = true;
			vm.ensureScheduleTopicCategories();
		};

		vm.ensureScheduleTopicCategories = function () {
			if (!vm.scheduleClass || vm.scheduleTopicCategoriesRequested) { return; }
			vm.refreshScheduleTopicCategories();
		};

		vm.loadScheduleMonth = function () {
			if (!vm.scheduleClass || !vm.scheduleClass.id) { return; }
			var firstDay = moment(vm.scheduleMonthDate).startOf('month').format('YYYY-MM-DD');
			var lastDay = moment(vm.scheduleMonthDate).endOf('month').format('YYYY-MM-DD');
			vm.scheduleLoading = true;
            var request = ++scheduleMonthRequest, classId = vm.scheduleClass.id;
			return service.getSchedule(classId, firstDay, lastDay).then(function (data) {
                if (request !== scheduleMonthRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId) { return; }
				vm.scheduleEntries = angular.isArray(data) ? data : [];
				vm.buildScheduleCalendar();
				vm.scheduleLoading = false;
			}, function () {
                if (request !== scheduleMonthRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId) { return; }
				vm.scheduleEntries = [];
				vm.buildScheduleCalendar();
				vm.scheduleLoading = false;
				toastr.error('Không tải được lịch trong tháng.', 'Lỗi');
			});
		};

        var scheduleMonthRequest = 0, scheduleSessionRequest = 0, scheduleDaySnapshot = '';
		vm.buildScheduleCalendar = function () {
			var year = vm.scheduleMonthDate.getFullYear();
			var month = vm.scheduleMonthDate.getMonth();
			var daysInMonth = new Date(year, month + 1, 0).getDate();
			var firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
			var entriesByDate = {};
			var weeklyDays = {};
			angular.forEach((vm.scheduleClass && vm.scheduleClass.weeklySessions) || [], function (session) {
				if (session.dayOfWeek) { weeklyDays[session.dayOfWeek] = true; }
			});
			angular.forEach(vm.scheduleEntries, function (entry) {
				entriesByDate[entry.scheduleDate] = entry;
			});
			var cells = [];
			for (var blank = 0; blank < firstWeekday; blank++) {
				cells.push({isBlank: true});
			}
			var todayKey = moment().format('YYYY-MM-DD');
			for (var day = 1; day <= daysInMonth; day++) {
				var dayDate = new Date(year, month, day);
				var dateKey = moment(dayDate).format('YYYY-MM-DD');
				var dayOfWeek = ((dayDate.getDay() + 6) % 7) + 1;
				var entry = entriesByDate[dateKey] || null;
				cells.push({
					isBlank: false,
					day: day,
					dateKey: dateKey,
					isToday: dateKey === todayKey,
					isClassDay: !(entry && (entry.movedToDate || entry.dayOff)) && (weeklyDays[dayOfWeek] === true || !!entry),
					isDayOff: !!(entry && entry.dayOff),
					isMovedSource: !!(entry && entry.movedToDate),
					isMovedTarget: !!(entry && entry.movedFromDate && !entry.movedToDate),
					isExtraDate: !!entry && weeklyDays[dayOfWeek] !== true && !entry.movedFromDate
						&& !entry.movedToDate && !entry.dayOff,
					entry: entry,
					classCount: entry ? (entry.classTopicIds || []).length || entry.classTopicCount || 0 : 0,
					homeworkCount: entry ? (entry.homeworkTopicIds || []).length || entry.homeworkTopicCount || 0 : 0,
					taskCount: entry ? (entry.tasks || []).length || entry.taskCount || 0 : 0,
					// Học bù chung chỉ hiện ở buổi thực sự diễn ra (không nghỉ, không bị dời đi).
					makeupMinutes: entry && !entry.dayOff && !entry.movedToDate ? Number(entry.makeupMinutes) || 0 : 0
				});
			}
			while (cells.length % 7) { cells.push({isBlank: true}); }
			vm.scheduleCalendarDays = cells;
			vm.scheduleMonthLabel = 'THÁNG ' + (month + 1) + ' / ' + year;
		};

		vm.changeScheduleMonth = function (offset) {
			vm.scheduleMonthDate = new Date(
				vm.scheduleMonthDate.getFullYear(),
				vm.scheduleMonthDate.getMonth() + offset,
				1
			);
			vm.loadScheduleMonth();
		};

		vm.saveScheduleSettings = function () {
			if (vm.scheduleSaving || vm.scheduleSettingsLoading || vm.scheduleSettingsError || !vm.scheduleClass) { return; }
			var weeklySessions = [];
			var uniqueSessions = {};
			var invalid = false;
			angular.forEach(vm.scheduleClass.weeklySessions || [], function (session, index) {
				var startTime = formatScheduleTime(session.startTimeValue);
				var endTime = formatScheduleTime(session.endTimeValue);
				if (!session.dayOfWeek || !startTime || !endTime || endTime <= startTime) {
					invalid = true;
					return;
				}
				var key = session.dayOfWeek + '|' + startTime + '|' + endTime;
				if (uniqueSessions[key]) { invalid = true; return; }
				uniqueSessions[key] = true;
				weeklySessions.push({
					dayOfWeek: session.dayOfWeek,
					startTime: startTime,
					endTime: endTime,
					displayOrder: index
				});
			});
			if (invalid) {
				toastr.warning('Hãy chọn đủ ngày, giờ học và giờ tan học; giờ tan phải sau giờ học và không được trùng buổi.', 'Thông báo');
				return;
			}
			vm.scheduleSaving = true;
			service.saveScheduleSettings(vm.scheduleClass.id, {
				weeklySessions: weeklySessions
			}).then(function (saved) {
				vm.scheduleSaving = false;
				if (!saved) {
					toastr.error('Không lưu được giờ học.', 'Lỗi');
					return;
				}
				vm.scheduleClass.weeklySessions = (saved.weeklySessions || []).map(function (session) {
					return {
						id: session.id,
						dayOfWeek: session.dayOfWeek,
						startTimeValue: parseScheduleTime(session.startTime),
						endTimeValue: parseScheduleTime(session.endTime)
					};
				});
				vm.loadScheduleMonth();
				toastr.success('Đã lưu lịch học hằng tuần.', 'Thông báo');
			}, function () {
				vm.scheduleSaving = false;
				toastr.error('Không lưu được giờ học.', 'Lỗi');
			});
		};

		vm.addWeeklySession = function () {
			if (vm.scheduleSaving || vm.scheduleSettingsLoading || vm.scheduleSettingsError) { return; }
			var usedDays = {};
			angular.forEach(vm.scheduleClass.weeklySessions || [], function (session) {
				if (session.dayOfWeek) { usedDays[session.dayOfWeek] = true; }
			});
			var suggestedDay = null;
			angular.forEach(vm.weeklyDayOptions, function (option) {
				if (suggestedDay === null && !usedDays[option.value]) { suggestedDay = option.value; }
			});
			vm.scheduleClass.weeklySessions = vm.scheduleClass.weeklySessions || [];
			vm.scheduleClass.weeklySessions.push({
				dayOfWeek: suggestedDay,
				startTimeValue: null,
				endTimeValue: null
			});
		};

		vm.removeWeeklySession = function (index) {
			if (vm.scheduleSaving || vm.scheduleSettingsLoading || vm.scheduleSettingsError) { return; }
			vm.scheduleClass.weeklySessions.splice(index, 1);
		};

		vm.initializeTopicCategoryVisibility = function () {
			if (!vm.scheduleClass || !vm.topicCategorySettingsLoaded || vm.scheduleTopicCategoriesLoading) { return; }
			var hidden = {};
			angular.forEach(vm.scheduleClass.hiddenTopicCategoryIds || [], function (id) { hidden[String(id)] = true; });
			vm.scheduleClass.visibleTopicCategoryIds = vm.scheduleTopicCategories.filter(function (category) {
				return hidden[String(category.id)] !== true;
			}).map(function (category) {
				return category.id;
			});
		};

		vm.isVisibleTopicCategory = function (category) {
			return !!category && (vm.scheduleClass.visibleTopicCategoryIds || []).some(function (id) {
				return String(id) === String(category.id);
			});
		};

		vm.toggleTopicCategory = function (category) {
			if (!category || vm.scheduleTopicCategoriesSaving) { return; }
			var ids = vm.scheduleClass.visibleTopicCategoryIds || [];
			var foundIndex = -1;
			angular.forEach(ids, function (id, index) {
				if (String(id) === String(category.id)) { foundIndex = index; }
			});
			if (foundIndex >= 0) { ids.splice(foundIndex, 1); }
			else { ids.push(category.id); }
			vm.scheduleClass.visibleTopicCategoryIds = ids;
		};

		vm.selectAllTopicCategories = function (selected) {
			if (vm.scheduleTopicCategoriesSaving) { return; }
			vm.scheduleClass.visibleTopicCategoryIds = selected
				? vm.scheduleTopicCategories.map(function (category) { return category.id; }) : [];
		};

		vm.saveTopicCategoryVisibility = function () {
			if (!vm.scheduleClass || !vm.scheduleClass.id || vm.scheduleTopicCategoriesSaving
					|| !vm.topicCategorySettingsLoaded || vm.scheduleSettingsError || !vm.scheduleTopicCategoriesRequested
					|| vm.scheduleTopicCategoriesLoading || vm.scheduleTopicCategoriesError) { return; }
			var visible = {};
			angular.forEach(vm.scheduleClass.visibleTopicCategoryIds || [], function (id) {
				visible[String(id)] = true;
			});
			var hiddenIds = vm.scheduleTopicCategories.filter(function (category) {
				return visible[String(category.id)] !== true;
			}).map(function (category) {
				return category.id;
			});
			vm.scheduleTopicCategoriesSaving = true;
			service.saveTopicCategoryVisibility(vm.scheduleClass.id, {
				hiddenTopicCategoryIds: hiddenIds
			}).then(function (saved) {
				vm.scheduleTopicCategoriesSaving = false;
				if (!saved) {
					toastr.error('Không lưu được category bài học.', 'Lỗi');
					return;
				}
				vm.scheduleClass.hiddenTopicCategoryIds = angular.isArray(saved.hiddenTopicCategoryIds)
					? saved.hiddenTopicCategoryIds.slice() : [];
				vm.initializeTopicCategoryVisibility();
				toastr.success('Đã lưu category học sinh được phép xem.', 'Thông báo');
			}, function () {
				vm.scheduleTopicCategoriesSaving = false;
				toastr.error('Không lưu được category bài học.', 'Lỗi');
			});
		};

		function parseScheduleTime(value) {
			if (!value || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) { return null; }
			var parts = value.split(':');
			return new Date(1970, 0, 1, parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 0);
		}

		function formatScheduleTime(value) {
			if (!value || !angular.isFunction(value.getHours)) { return null; }
			var hours = value.getHours();
			var minutes = value.getMinutes();
			return (hours < 10 ? '0' : '') + hours + ':' + (minutes < 10 ? '0' : '') + minutes;
		}

		function isExtraScheduleDate(day) {
			if (!day || !day.id || !isFinite(Number(day.id)) || !day.scheduleDate
					|| day.movedFromDate || day.movedToDate || day.movedDayId) { return false; }
			var date = moment(day.scheduleDate, 'YYYY-MM-DD', true);
			if (!date.isValid()) { return false; }
			var isoDay = date.isoWeekday(), weekly = false;
			angular.forEach((vm.scheduleClass && vm.scheduleClass.weeklySessions) || [], function (session) {
				if (Number(session.dayOfWeek) === isoDay) { weekly = true; }
			});
			return !weekly;
		}

		vm.openScheduleDay = function (cell) {
			if (!cell || cell.isBlank || vm.scheduleLoading || vm.scheduleMoving || vm.scheduleDayDeleting) { return; }
            homeworkCellSaveRequest++; homeworkCellDrafts = {}; vm.homeworkCellSaving = false;
            homeworkCellSaveQueue.forEach(function (job) { job.completion.resolve(false); });
            homeworkCellSaveQueue = []; homeworkCellSaveActive = false;
			scheduleAttendanceRequest++;
			vm.scheduleAttendanceByStudent = {};
			vm.scheduleAttendanceLoading = false;
			vm.scheduleAttendanceLoaded = false;
			vm.scheduleAttendanceError = false;
			vm.scheduleDay = angular.copy(cell.entry || {
				enrolmentClassId: vm.scheduleClass.id,
				scheduleDate: cell.dateKey,
				classTopicIds: [],
				homeworkTopicIds: []
			});
			vm.scheduleDay.classTopicIds = vm.scheduleDay.classTopicIds || [];
			vm.scheduleDay.homeworkTopicIds = vm.scheduleDay.homeworkTopicIds || [];
			vm.scheduleDay.tasks = vm.scheduleDay.tasks || [];
			vm.scheduleDay.classNotes = vm.scheduleDay.classNotes || '';
			vm.scheduleDay.homeworkNotes = vm.scheduleDay.homeworkNotes || '';
			vm.scheduleDay.makeupMinutes = vm.scheduleDay.makeupMinutes == null ? 0 : Number(vm.scheduleDay.makeupMinutes);
            vm.scheduleDaySaveState = 'idle';
            vm.scheduleDayDeleting = false;
            vm.scheduleDayIsExtraDate = isExtraScheduleDate(vm.scheduleDay);
            vm.scheduleMove = null; vm.scheduleSessionError = false; vm.scheduleSessionLoading = false;
            scheduleDaySnapshot = JSON.stringify(scheduleDayPayload());
			vm.taskEditor = null;
			vm.topicSelectionOpen = {classTopicIds: false, homeworkTopicIds: false};
			vm.scheduleDayModal = modal.open({
				animation: true,
				templateUrl: 'class_schedule_day_modal.html',
				scope: $scope,
				size: 'lg',
				windowClass: 'class-management-modal-window class-schedule-day-modal-window',
				keyboard: false,
				backdrop: 'static'
			});
            if (vm.scheduleDayModal.result && angular.isFunction(vm.scheduleDayModal.result.then)) {
                var openedModal = vm.scheduleDayModal;
                var invalidateSession = function () {
                    if (vm.scheduleDayModal === openedModal) { scheduleSessionRequest++; homeworkReviewRequest++; }
                };
                vm.scheduleDayModal.result.then(invalidateSession, invalidateSession);
            }
            vm.homeworkReviewSearch = ''; vm.homeworkReviewFilter = 'ALL';
            vm.loadPreviousHomework();
            vm.loadScheduleAttendance();
            vm.loadScheduleSession();
		};

        function scheduleDayPayload() {
            var day = vm.scheduleDay;
            return {id: day.id || null, scheduleDate: day.scheduleDate, version: day.version == null ? null : day.version,
                classTopicIds: day.classTopicIds || [], homeworkTopicIds: day.homeworkTopicIds || [],
                classNotes: day.classNotes || '', homeworkNotes: day.homeworkNotes || '',
                dayOff: day.dayOff === true,
                makeupMinutes: day.makeupMinutes == null || day.makeupMinutes === '' ? 0 : Number(day.makeupMinutes),
                tasks: (day.tasks || []).map(scheduleTaskPayload)};
        }

        vm.loadScheduleSession = function () {
            if (!angular.isFunction(service.getScheduleSession)) { return; }
            var request = ++scheduleSessionRequest, classId = vm.scheduleClass.id, date = vm.scheduleDay.scheduleDate;
            vm.scheduleSessionLoading = true; vm.scheduleSessionError = false;
            vm.teachingPdfPrevious = []; vm.teachingPdfCurrent = [];
            return service.getScheduleSession(classId, date).then(function (info) {
                if (request !== scheduleSessionRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId
                    || !vm.scheduleDay || vm.scheduleDay.scheduleDate !== date) { return; }
                vm.scheduleSessionLoading = false;
                if (!info || info.scheduleDate !== date || !angular.isArray(info.tasks)) { vm.scheduleSessionError = true; return; }
                vm.scheduleDay = angular.copy(info);
                vm.scheduleDay.classNotes = vm.scheduleDay.classNotes || ''; vm.scheduleDay.homeworkNotes = vm.scheduleDay.homeworkNotes || '';
				vm.scheduleDay.makeupMinutes = vm.scheduleDay.makeupMinutes == null ? 0 : Number(vm.scheduleDay.makeupMinutes);
                vm.scheduleDaySaveState = 'idle';
                vm.scheduleDayIsExtraDate = isExtraScheduleDate(vm.scheduleDay);
                scheduleDaySnapshot = JSON.stringify(scheduleDayPayload());
                if (vm.scheduleDay.movedToDate) { vm.previousHomeworkDay = null; vm.previousHomeworkTasks = []; }
                refreshTeachingPdf(classId, date);
            }, function () {
                if (request !== scheduleSessionRequest || vm.scheduleClass.id !== classId || vm.scheduleDay.scheduleDate !== date) { return; }
                vm.scheduleSessionLoading = false; vm.scheduleSessionError = true;
                toastr.error('Không tải được buổi học và hạn mặc định. Hãy thử lại; chưa được lưu kế hoạch.', 'Lỗi');
            });
        };

        function refreshTeachingPdf(classId, date, keepCurrent) {
            if (!keepCurrent) { vm.teachingPdfPrevious = []; vm.teachingPdfCurrent = []; }
            if (!teachingPdf || vm.schoolId !== 1 || vm.scheduleDay.dayOff || vm.scheduleDay.movedToDate) { return; }
            var day = vm.scheduleDay;
            teachingPdf.list(classId, date).then(function (catalog) {
                if (vm.scheduleDay !== day) { return; }
                vm.teachingPdfCurrent = catalog.current || [];
                vm.teachingPdfPrevious = (catalog.previous || []).filter(function (run) {
                    return !vm.teachingPdfCurrent.some(function (current) { return current.id === run.id; });
                });
            }, angular.noop);
        }

        vm.teachingPdfUrl = function (run) {
            return $state.href('application.englishClassPdf', {
                classId: vm.scheduleClass.id, date: vm.scheduleDay.scheduleDate, runId: run.id
            });
        };

        var refreshPdfOnFocus;
        vm.prepareTeachingPdfTab = function (event) {
            var day = vm.scheduleDay;
            if (!day || vm.teachingPdfOpen || vm.teachingPdfCompleting || vm.scheduleDaySaving || vm.scheduleSessionLoading
                || vm.scheduleSessionError || day.dayOff || day.movedToDate) {
                event.preventDefault(); return;
            }
            if (JSON.stringify(scheduleDayPayload()) !== scheduleDaySnapshot) {
                event.preventDefault();
                toastr.warning('Hãy chờ kế hoạch tự lưu rồi mở PDF.');
                return;
            }
            stopPdfFocusRefresh();
            var classId = vm.scheduleClass.id;
            refreshPdfOnFocus = function () {
                stopPdfFocusRefresh();
                $scope.$evalAsync(function () {
                    if (vm.scheduleDay === day && vm.scheduleClass && vm.scheduleClass.id === classId) {
                        refreshTeachingPdf(classId, day.scheduleDate, true);
                    }
                });
            };
            window.addEventListener('focus', refreshPdfOnFocus);
        };

        function stopPdfFocusRefresh() {
            if (!refreshPdfOnFocus) { return; }
            window.removeEventListener('focus', refreshPdfOnFocus);
            refreshPdfOnFocus = null;
        }
        $scope.$on('$destroy', stopPdfFocusRefresh);

        vm.openTeachingPdf = function () {
            var day = vm.scheduleDay;
            if (!day || vm.teachingPdfOpen || vm.teachingPdfCompleting || vm.scheduleDaySaving || vm.scheduleSessionLoading
                || vm.scheduleSessionError || day.dayOff || day.movedToDate) { return; }
            if (JSON.stringify(scheduleDayPayload()) !== scheduleDaySnapshot) {
                toastr.warning('Hãy chờ kế hoạch tự lưu rồi mở PDF.'); return;
            }
            var classId = vm.scheduleClass.id;
            vm.teachingPdfOpen = true;
            teachingPdf.open(classId, day.scheduleDate).then(function (changed) {
                if (changed && vm.scheduleDay === day) { vm.loadScheduleSession(); }
            }, angular.noop).finally(function () { vm.teachingPdfOpen = false; });
        };

        vm.confirmCompleteTeachingPdf = function (run) {
            var day = vm.scheduleDay;
            if (!day || !run || run.completed || vm.teachingPdfOpen || vm.teachingPdfCompleting
                || vm.scheduleSessionLoading || vm.scheduleSessionError || vm.scheduleDaySaving
                || day.dayOff || day.movedToDate || vm.teachingPdfCurrent.indexOf(run) < 0) { return; }

            var classId = vm.scheduleClass.id;
            vm.teachingPdfCompleting = run;
            var confirmModal = modal.open({
                templateUrl: 'confirm_complete_teaching_pdf.html',
                scope: $scope,
                size: 'md',
                windowClass: 'class-management-modal-window',
                ariaLabelledBy: 'confirm-complete-teaching-pdf-title'
            });
            confirmModal.result.then(function () {
                if (vm.scheduleDay !== day) { return; }
                return teachingPdf.complete(classId, day.scheduleDate, run.id).then(function () {
                    run.completed = true;
                    toastr.success('Đã đánh dấu hoàn thành tài liệu PDF.');
                }, function (error) {
                    var message = error && error.status === 409
                        ? 'Tiến trình PDF vừa thay đổi ở phiên khác. Hãy thử đánh dấu lại.'
                        : 'Chưa xác nhận được tài liệu PDF đã hoàn thành. Hãy thử lại.';
                    toastr.error(message);
                });
            }, angular.noop).finally(function () { vm.teachingPdfCompleting = null; });
        };

        vm.openMovedScheduleDay = function () {
            var date = vm.scheduleDay && vm.scheduleDay.movedToDate;
            if (!date || vm.scheduleMoving) { return; }
            if (vm.scheduleDayModal) { vm.scheduleDayModal.close(); }
            vm.openScheduleDay({dateKey: date});
        };

		vm.deleteExtraScheduleDay = function () {
			if (!vm.scheduleDayIsExtraDate || !vm.scheduleDay || !vm.scheduleDay.id || vm.scheduleDayDeleting
					|| vm.scheduleDaySaving || vm.homeworkCellSaving || vm.scheduleMoving || vm.scheduleSessionLoading
					|| vm.scheduleSessionError || vm.taskEditor || vm.homeworkHasDrafts()) { return; }
			if (JSON.stringify(scheduleDayPayload()) !== scheduleDaySnapshot) {
				toastr.warning('Có thay đổi đang chờ tự động lưu. Hãy chờ lưu xong rồi xóa ngày thêm riêng.');
				return;
			}
			var tasks = (vm.scheduleDay.tasks || []).length;
			var topics = (vm.scheduleDay.classTopicIds || []).length + (vm.scheduleDay.homeworkTopicIds || []).length;
			var detail = tasks || topics
				? ' Thao tác này cũng xóa ' + tasks + ' task và ' + topics + ' topic đã gắn với ngày này.' : '';
			if (!window.confirm('Xóa ngày thêm riêng ' + vm.scheduleDayLabel() + '?' + detail + ' Không thể hoàn tác.')) { return; }
			var classId = vm.scheduleClass.id, dayId = vm.scheduleDay.id, version = vm.scheduleDay.version;
			vm.scheduleDayDeleting = true;
			service.deleteExtraScheduleDay(classId, dayId, version).then(function (deleted) {
				vm.scheduleDayDeleting = false;
				if (deleted !== true) {
					toastr.error('Server chưa xác nhận xóa ngày thêm riêng.', 'Lỗi'); return;
				}
				scheduleSessionRequest++; homeworkReviewRequest++;
				if (vm.scheduleDayModal) { vm.scheduleDayModal.close(); }
				vm.loadScheduleMonth();
				toastr.success('Đã xóa ngày thêm riêng cùng nội dung của ngày đó.', 'Thông báo');
			}, function (error) {
				vm.scheduleDayDeleting = false;
				toastr.error(error && error.data && error.data.message ? error.data.message
					: 'Không xóa được ngày thêm riêng. Hãy tải lại lịch.', 'Lỗi');
			});
		};

        vm.cancelScheduleMove = function () {
            var day = vm.scheduleDay;
            if (!day || !day.movedFromDate || day.movedToDate || !day.id || day.version == null
                || vm.scheduleMoving || vm.scheduleDaySaving || vm.scheduleDayDeleting || vm.homeworkCellSaving
                || vm.scheduleSessionLoading || vm.scheduleSessionError || vm.homeworkHasDrafts() || vm.taskEditor) { return; }
            if (JSON.stringify(scheduleDayPayload()) !== scheduleDaySnapshot) {
                toastr.warning('Hãy chờ lưu xong thay đổi trước khi hủy dời.'); return;
            }
            if (!window.confirm('Trả buổi học về ngày gốc? Nội dung và hạn bài tập nhập tay hiện tại sẽ được giữ.')) { return; }
            vm.scheduleMoving = true;
            service.cancelScheduleMove(vm.scheduleClass.id, day.id, day.version).then(function (saved) {
                vm.scheduleMoving = false;
                if (!saved || saved.id !== day.id || !saved.scheduleDate || saved.movedFromDate || saved.movedToDate) {
                    toastr.error('Chưa xác nhận hủy dời. Hãy tải lại lịch để kiểm tra.'); return;
                }
                scheduleSessionRequest++; homeworkReviewRequest++;
                if (vm.scheduleDayModal) { vm.scheduleDayModal.close(); }
                vm.scheduleMonthDate = moment(saved.scheduleDate, 'YYYY-MM-DD', true).startOf('month').toDate();
                vm.loadScheduleMonth();
                toastr.success('Đã trả buổi học về ' + moment(saved.scheduleDate, 'YYYY-MM-DD').format('DD/MM/YYYY') + '.');
            }, function (error) {
                vm.scheduleMoving = false;
                toastr.error(error && error.data && error.data.message ? error.data.message : 'Không hủy dời được buổi học.');
            });
        };

        vm.openScheduleMove = function () {
			if (vm.scheduleDaySaving || vm.scheduleDayDeleting || vm.homeworkCellSaving || vm.scheduleSessionLoading || vm.scheduleSessionError || vm.taskEditor
				|| vm.scheduleDay.dayOff) { return; }
            vm.scheduleMove = {dateValue: null, startTimeValue: parseScheduleTime(vm.scheduleDay.sessionStartTime),
                endTimeValue: parseScheduleTime(vm.scheduleDay.sessionEndTime), reason: '', shiftManualDeadlines: false};
        };

        vm.moveScheduleDay = function () {
            if (!vm.scheduleMove || vm.scheduleMoving || vm.scheduleDaySaving || vm.homeworkCellSaving
                || vm.scheduleSessionLoading || vm.scheduleSessionError || vm.homeworkHasDrafts() || vm.taskEditor) { return; }
            if (JSON.stringify(scheduleDayPayload()) !== scheduleDaySnapshot) {
				toastr.warning('Có thay đổi đang chờ tự động lưu. Hãy rời ô đang sửa và chờ báo “Đã tự động lưu” rồi dời buổi.'); return;
            }
            var move = vm.scheduleMove, date = move.dateValue && moment(move.dateValue).isValid() ? moment(move.dateValue).format('YYYY-MM-DD') : null;
            var start = formatScheduleTime(move.startTimeValue), end = formatScheduleTime(move.endTimeValue);
            if (!date || date === vm.scheduleDay.scheduleDate || !start || !end || end <= start) {
                toastr.warning('Chọn ngày mới và đủ giờ học / giờ tan; giờ tan phải sau giờ học.'); return;
            }
            var classId = vm.scheduleClass.id, fromDate = vm.scheduleDay.scheduleDate;
            vm.scheduleMoving = true;
            service.moveScheduleDay(classId, {dayId: vm.scheduleDay.id || null, dayVersion: vm.scheduleDay.version,
                fromDate: fromDate, toDate: date, startTime: start, endTime: end, reason: move.reason || '',
                shiftManualDeadlines: move.shiftManualDeadlines === true}).then(function (saved) {
                vm.scheduleMoving = false;
                if (!saved || saved.scheduleDate !== date || saved.id == null || saved.version == null || !angular.isArray(saved.tasks)) {
                    toastr.error('Chưa xác nhận dời buổi. Hãy tải lại lịch kiểm tra trước khi thử lại.'); return;
                }
                scheduleSessionRequest++; homeworkReviewRequest++;
                if (vm.scheduleDayModal) { vm.scheduleDayModal.close(); }
                vm.scheduleMonthDate = moment(date, 'YYYY-MM-DD', true).startOf('month').toDate();
                vm.loadScheduleMonth();
				var movedTaskCount = (saved.tasks || []).length;
				toastr.success('Đã dời buổi cùng ' + movedTaskCount + ' task sang '
					+ moment(date, 'YYYY-MM-DD').format('DD/MM/YYYY') + ' · ' + start + '–' + end + '.');
            }, function (error) {
                vm.scheduleMoving = false;
                toastr.error(error && error.data && error.data.message ? error.data.message : 'Không dời được buổi. Kế hoạch chưa bị ghi đè.');
            });
		};

        vm.loadPreviousHomework = function (discardDrafts) {
            if (vm.homeworkCellSaving) { return; }
            if (vm.homeworkHasDrafts() && !discardDrafts) { toastr.warning('Có sửa tiến độ chưa lưu. Hãy thử lưu lại hoặc chọn bỏ sửa và tải lại bảng.'); return; }
            homeworkCellDrafts = {};
            if (!vm.scheduleClass || !vm.scheduleDay || !vm.scheduleDay.scheduleDate) { return; }
            var request = ++homeworkReviewRequest;
            var classId = vm.scheduleClass.id, dateKey = vm.scheduleDay.scheduleDate;
            vm.previousHomeworkDay = null; vm.previousHomeworkTasks = [];
            vm.homeworkReviewLoading = true; vm.homeworkReviewError = false;
            vm.buildHomeworkReviewRows();
            return service.getPreviousScheduleDay(classId, dateKey).then(function (day) {
                if (request !== homeworkReviewRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId
                    || !vm.scheduleDay || vm.scheduleDay.scheduleDate !== dateKey) { return; }
                vm.previousHomeworkDay = day && day.scheduleDate ? day : null;
                vm.previousHomeworkTasks = (day && angular.isArray(day.tasks) ? day.tasks : []).filter(function (task) {
                    return task && task.section === 'HOMEWORK';
                });
                vm.homeworkReviewLoading = false;
                vm.buildHomeworkReviewRows();
            }, function () {
                if (request !== homeworkReviewRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId
                    || !vm.scheduleDay || vm.scheduleDay.scheduleDate !== dateKey) { return; }
                vm.homeworkReviewLoading = false; vm.homeworkReviewError = true;
                vm.buildHomeworkReviewRows();
            });
        };

        vm.previousHomeworkLabel = function () {
            return vm.previousHomeworkDay ? moment(vm.previousHomeworkDay.scheduleDate, 'YYYY-MM-DD').format('DD/MM/YYYY') : '';
        };

        vm.exportingHomeworkImage = false;
        vm.exportingHomeworkTasksImage = false;
        vm.imagePreview = null;
        vm.imagePreviewModal = null;

        function homeworkExportValue(text, original) {
            var value = document.createElement('div');
            value.textContent = text || '—';
            value.style.cssText = 'min-width:180px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:7px;'
                + 'background:#f8fafc;color:#334155;font-size:12px;font-weight:700;white-space:normal;';
            if (original && original.classList.contains('is-done')) {
                value.style.background = '#e6f7ed'; value.style.color = '#17633a'; value.style.borderColor = '#86cea7';
            } else if (original && original.classList.contains('is-review')) {
                value.style.background = '#fff4db'; value.style.color = '#85520b'; value.style.borderColor = '#e4bd69';
            } else if (original && original.classList.contains('is-todo')) {
                value.style.background = '#fff0f2'; value.style.color = '#a12740'; value.style.borderColor = '#e9a6b2';
            } else if (original && original.classList.contains('is-progress')) {
                value.style.background = '#eaf2ff'; value.style.color = '#2757a1'; value.style.borderColor = '#91b4e8';
            } else if (original && original.classList.contains('is-present')) {
                value.style.background = '#e6f7ed'; value.style.color = '#17633a'; value.style.borderColor = '#86cea7';
            } else if (original && original.classList.contains('is-absent')) {
                value.style.background = '#fff0f2'; value.style.color = '#a12740'; value.style.borderColor = '#e9a6b2';
            }
            return value;
        }

        // Khung "HỌC BÙ CHUNG" to, rõ cho ảnh xuất; null khi buổi này không có học bù.
        function makeupImageBanner() {
            var minutes = vm.scheduleDay ? Number(vm.scheduleDay.makeupMinutes) : 0;
            if (!(minutes > 0)) { return null; }
            var banner = document.createElement('div');
            banner.style.cssText = 'display:flex;align-items:center;gap:12px;margin:0 0 16px;padding:12px 18px;'
                + 'border:2px solid #f59e0b;border-radius:14px;background:#fff1dc;'
                + 'color:#9a3412;font-family:Arial,sans-serif;';
            var icon = document.createElement('span');
            icon.textContent = '⏰';
            icon.style.cssText = 'font-size:28px;line-height:1;';
            var label = document.createElement('span');
            label.textContent = 'HỌC BÙ CHUNG: ' + minutes + ' PHÚT';
            label.style.cssText = 'font-size:24px;font-weight:900;letter-spacing:.5px;';
            banner.appendChild(icon); banner.appendChild(label);
            return banner;
        }

        function prepareHomeworkImageElement(sourceTable, attendanceOnly) {
            var root = document.createElement('div');
            // Export layout is independent of the interactive table's intrinsic
            // widths and hidden comment measurements.
            root.className = 'class-homework-image-export';
            root.style.cssText = 'position:fixed;left:0;top:0;z-index:-2147483647;overflow:visible;max-height:none;'
                + 'box-sizing:border-box;padding:22px;background:#fff;border:0;border-radius:0;color:#25324b;pointer-events:none;';

            var title = document.createElement('h2');
            title.textContent = attendanceOnly ? 'ĐIỂM DANH' : 'TIẾN ĐỘ BÀI TẬP VỀ NHÀ';
            title.style.cssText = 'margin:0 0 6px;color:#25324b;font:700 20px Arial,sans-serif;';
            root.appendChild(title);

            var subtitle = document.createElement('div');
            subtitle.textContent = (vm.scheduleClass && vm.scheduleClass.name ? vm.scheduleClass.name + ' · ' : '')
                + 'Buổi học ' + (attendanceOnly ? vm.scheduleDayLabel() : vm.previousHomeworkLabel()) + ' · '
                + vm.filteredHomeworkRows().length + ' học sinh'
                + (attendanceOnly ? '' : ' · ' + vm.previousHomeworkTasks.length + ' tasks');
            subtitle.style.cssText = 'margin-bottom:16px;color:#64748b;font:13px Arial,sans-serif;';
            root.appendChild(subtitle);
            // Keep display:flex — html2canvas 1.4.1 drops the text of inline-flex boxes.
            var makeup = makeupImageBanner();
            if (makeup) { root.appendChild(makeup); }

            var table = sourceTable.cloneNode(true);
            if (attendanceOnly) {
                angular.forEach(table.querySelectorAll('.class-homework-review-overall'), function (cell) { cell.remove(); });
            }
            var columns = document.createElement('colgroup');
            var tableWidth = 0;
            angular.forEach(table.querySelectorAll('thead tr:first-child > th'), function (header) {
                var width = header.classList.contains('class-homework-review-cell') ? 260
                    : header.classList.contains('class-homework-review-name') ? 200
                    : header.classList.contains('class-attendance-cell') ? 210
                    : header.textContent.trim() === '#' ? 42 : 150;
                var column = document.createElement('col');
                column.style.width = width + 'px';
                columns.appendChild(column);
                tableWidth += width;
            });
            table.insertBefore(columns, table.firstChild);
            root.style.width = (tableWidth + 44) + 'px';
            table.style.cssText = 'width:' + tableWidth + 'px;min-width:0;max-width:none;margin:0;border-collapse:collapse;table-layout:fixed;'
                + 'background:#fff;color:#25324b;font-family:Arial,sans-serif;font-size:14px;line-height:1.5;';

            var originalSelects = sourceTable.querySelectorAll('select.class-homework-progress-select');
            var clonedSelects = table.querySelectorAll('select.class-homework-progress-select');
            angular.forEach(clonedSelects, function (select, index) {
                var original = originalSelects[index];
                var selected = original && original.options[original.selectedIndex];
                select.parentNode.replaceChild(homeworkExportValue(selected ? selected.text : '', original), select);
            });

            var originalAttendanceFlags = sourceTable.querySelectorAll('.class-attendance-flags');
            var clonedAttendanceFlags = table.querySelectorAll('.class-attendance-flags');
            angular.forEach(clonedAttendanceFlags, function (flags, index) {
                var original = originalAttendanceFlags[index];
                var present = original && original.querySelector('input[type="checkbox"]');
                var text = present && present.checked ? 'Có đi học' : 'Nghỉ học';
                flags.parentNode.replaceChild(homeworkExportValue(text, present && present.checked
                    ? {classList: {contains: function (name) { return name === 'is-present'; }}}
                    : {classList: {contains: function (name) { return name === 'is-absent'; }}}), flags);
            });

            var originalNotes = sourceTable.querySelectorAll('input.class-homework-cell-note');
            var clonedNotes = table.querySelectorAll('input.class-homework-cell-note');
            angular.forEach(clonedNotes, function (input, index) {
                var note = document.createElement('div');
                note.textContent = originalNotes[index] && originalNotes[index].value
                    ? originalNotes[index].value : '—';
                note.style.cssText = 'margin-top:7px;max-width:260px;color:#64748b;font-size:11px;white-space:normal;overflow-wrap:anywhere;';
                var field = input.parentNode;
                field.parentNode.replaceChild(note, field);
            });

            var originalAttendanceNotes = sourceTable.querySelectorAll('input.class-attendance-note');
            var clonedAttendanceNotes = table.querySelectorAll('input.class-attendance-note');
            angular.forEach(clonedAttendanceNotes, function (input, index) {
                var note = document.createElement('div');
                note.textContent = originalAttendanceNotes[index] && originalAttendanceNotes[index].value
                    ? originalAttendanceNotes[index].value : '—';
                note.style.cssText = 'margin-top:7px;max-width:260px;color:#64748b;font-size:11px;white-space:normal;overflow-wrap:anywhere;';
                input.parentNode.replaceChild(note, input);
            });

            angular.forEach(table.querySelectorAll('button,[role="status"],[role="alert"],.class-export-ignore'), function (element) {
                if (element.parentNode) { element.parentNode.removeChild(element); }
            });
            angular.forEach(table.querySelectorAll('th,td'), function (cell) {
                cell.style.cssText = 'position:static;box-sizing:border-box;width:auto;min-width:0;max-width:none;'
                    + 'padding:10px;vertical-align:top;white-space:normal;overflow-wrap:anywhere;word-break:normal;'
                    + 'background:' + (cell.tagName === 'TH' ? '#f1f4fc' : '#fff') + ';color:#25324b;border:1px solid #dfe6f1;';
            });
            angular.forEach(table.querySelectorAll('.class-homework-task-title,.class-homework-review-note,.class-homework-review-name > strong'), function (text) {
                text.style.cssText += ';display:block;width:auto;max-width:100%;white-space:normal;overflow:visible;'
                    + 'text-overflow:clip;overflow-wrap:anywhere;word-break:normal;';
            });
            root.appendChild(table);
            return root;
        }

        function openClassImagePreview(canvas, fileName, title, description) {
            vm.imagePreview = {
                dataUrl: canvas.toDataURL('image/png'),
                fileName: fileName,
                title: title,
                description: description,
                width: canvas.width,
                height: canvas.height,
                zoomPercent: 35
            };
            vm.imagePreviewModal = modal.open({
                animation: true,
                templateUrl: 'class_image_preview_modal.html',
                scope: $scope,
                size: 'lg',
                windowClass: 'class-management-modal-window class-image-preview-modal-window',
                backdrop: 'static'
            });
            if (vm.imagePreviewModal.result && angular.isFunction(vm.imagePreviewModal.result.then)) {
                var openedModal = vm.imagePreviewModal;
                var clearPreview = function () {
                    if (vm.imagePreviewModal === openedModal) {
                        vm.imagePreviewModal = null;
                        vm.imagePreview = null;
                    }
                };
                vm.imagePreviewModal.result.then(clearPreview, clearPreview);
            }
        }

        vm.downloadImagePreview = function () {
            if (!vm.imagePreview || !vm.imagePreview.dataUrl) { return; }
            var link = document.createElement('a');
            link.href = vm.imagePreview.dataUrl;
            link.download = vm.imagePreview.fileName || ('homework_' + moment().format('YYYYMMDD_HHmm') + '.png');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toastr.success('Đã tải ảnh xuống máy.', 'Thông báo');
        };

        vm.setImagePreviewZoom = function (percent) {
            if (!vm.imagePreview) { return; }
            var next = Math.round(Number(percent) || 100);
            vm.imagePreview.zoomPercent = Math.max(20, Math.min(200, next));
        };

        vm.changeImagePreviewZoom = function (delta) {
            if (!vm.imagePreview) { return; }
            vm.setImagePreviewZoom((vm.imagePreview.zoomPercent || 100) + Number(delta || 0));
        };

        function renderClassImagePreview(exportElement, options) {
            document.body.appendChild(exportElement);
            var width = Math.ceil(exportElement.scrollWidth), height = Math.ceil(exportElement.scrollHeight);
            var scale = Math.min(2, 16000 / Math.max(width, 1), 16000 / Math.max(height, 1),
                Math.sqrt(100000000 / Math.max(width * height, 1)));

            return window.html2canvas(exportElement, {
                backgroundColor: '#ffffff', scale: scale, useCORS: true, logging: false,
                width: width, height: height, windowWidth: width, windowHeight: height
            }).then(function (canvas) {
                if (exportElement.parentNode) { exportElement.parentNode.removeChild(exportElement); }
                $scope.$evalAsync(function () {
                    options.onDone();
                    openClassImagePreview(canvas, options.fileName, options.title, options.description);
                });
            }).catch(function () {
                if (exportElement.parentNode) { exportElement.parentNode.removeChild(exportElement); }
                $scope.$evalAsync(function () { options.onDone(); });
                toastr.error(options.errorMessage || 'Có lỗi khi tạo ảnh xem trước.', 'Lỗi');
            });
        }

        vm.canExportHomeworkReviewImage = function () {
            return vm.filteredHomeworkRows().length > 0 && (vm.previousHomeworkTasks.length > 0
                || (vm.scheduleAttendanceLoaded && vm.isHomeworkColumnVisible('attendance')));
        };

        vm.exportHomeworkReviewImage = function () {
            if (vm.exportingHomeworkImage) { return; }
            if (!window.html2canvas) { toastr.error('Thiếu thư viện html2canvas để xuất ảnh.', 'Lỗi'); return; }
            if (!vm.canExportHomeworkReviewImage()) {
                toastr.warning('Không có dữ liệu để xuất ảnh.', 'Thông báo'); return;
            }
            var source = document.querySelector('.class-schedule-day-modal-window .class-homework-review-table table');
            if (!source) { toastr.error('Không tìm thấy bảng tiến độ để xuất ảnh.', 'Lỗi'); return; }

            vm.exportingHomeworkImage = true;
            var attendanceOnly = !vm.previousHomeworkTasks.length;
            var day = attendanceOnly ? vm.scheduleDay : vm.previousHomeworkDay;
            var exportElement = prepareHomeworkImageElement(source, attendanceOnly);
            renderClassImagePreview(exportElement, {
                fileName: (attendanceOnly ? 'diem_danh_' : 'tien_do_homework_') + ((day && day.scheduleDate) || moment().format('YYYY-MM-DD'))
                    + '_' + moment().format('HHmm') + '.png',
                title: attendanceOnly ? 'Xem trước điểm danh' : 'Xem trước tiến độ Homework',
                description: attendanceOnly ? 'Kiểm tra điểm danh buổi học trước khi tải ảnh.' : 'Kiểm tra nội dung và bảng tiến độ trước khi tải ảnh.',
                errorMessage: attendanceOnly ? 'Có lỗi khi tạo ảnh điểm danh.' : 'Có lỗi khi tạo ảnh xem trước bảng tiến độ.',
                onDone: function () { vm.exportingHomeworkImage = false; }
            });
        };

        function prepareHomeworkTasksImageElement() {
            var tasks = vm.tasksForSection('HOMEWORK');
            var root = document.createElement('div');
            root.style.cssText = 'position:fixed;left:0;top:0;z-index:-2147483647;overflow:visible;'
                + 'width:900px;padding:34px;background:linear-gradient(145deg,#f5f3ff,#eff6ff 46%,#ecfeff);'
                + 'color:#172554;font-family:Arial,sans-serif;pointer-events:none;';

            var header = document.createElement('div');
            header.style.cssText = 'position:relative;overflow:hidden;padding:24px 26px;border-radius:22px;'
                + 'background:linear-gradient(125deg,#6d5dfc,#8055e9 52%,#169bc5);color:#fff;'
                + 'box-shadow:0 14px 30px rgba(79,70,229,.22);';
            var kicker = document.createElement('div');
            kicker.textContent = 'KẾ HOẠCH HỌC TẬP';
            kicker.style.cssText = 'font-size:11px;font-weight:900;letter-spacing:1.6px;opacity:.82;';
            var title = document.createElement('h1');
            title.textContent = 'BÀI TẬP VỀ NHÀ';
            title.style.cssText = 'margin:7px 0 8px;font-size:30px;line-height:1.1;font-weight:900;';
            var subtitle = document.createElement('div');
            subtitle.textContent = (vm.scheduleClass && vm.scheduleClass.name ? vm.scheduleClass.name : 'Lớp học')
                + '  •  Buổi học ' + vm.scheduleDayLabel();
            subtitle.style.cssText = 'font-size:14px;font-weight:700;opacity:.92;';
            header.appendChild(kicker); header.appendChild(title); header.appendChild(subtitle);
            root.appendChild(header);
            var makeup = makeupImageBanner();
            if (makeup) { makeup.style.margin = '18px 0 0'; root.appendChild(makeup); }

            var topics = vm.selectedScheduleTopics('homeworkTopicIds');
            if (topics.length) {
                var topicBox = document.createElement('div');
                topicBox.textContent = '📚 Bài học: ' + topics.map(function (topic) { return topic.name; }).join('  •  ');
                topicBox.style.cssText = 'margin-top:18px;padding:13px 16px;border:1px solid #c4b5fd;border-radius:14px;'
                    + 'background:rgba(255,255,255,.88);color:#5b21b6;font-size:13px;font-weight:800;';
                root.appendChild(topicBox);
            }

            if (vm.scheduleDay.homeworkNotes) {
                var reminder = document.createElement('div');
                reminder.textContent = '💬 Dặn dò: ' + vm.scheduleDay.homeworkNotes;
                reminder.style.cssText = 'margin-top:12px;padding:13px 16px;border:1px solid #fde68a;border-radius:14px;'
                    + 'background:#fffbeb;color:#854d0e;font-size:13px;font-weight:700;white-space:pre-wrap;';
                root.appendChild(reminder);
            }

            var list = document.createElement('div');
            list.style.cssText = 'display:flex;flex-direction:column;gap:12px;margin-top:18px;';
            angular.forEach(tasks, function (task, index) {
                var card = document.createElement('div');
                card.style.cssText = 'display:grid;grid-template-columns:46px 1fr;gap:14px;padding:17px 18px;'
                    + 'border:1px solid ' + (index % 2 ? '#bae6fd' : '#ddd6fe') + ';border-radius:17px;'
                    + 'background:' + (index % 2 ? 'linear-gradient(110deg,#fff,#ecfeff)' : 'linear-gradient(110deg,#fff,#f5f3ff)') + ';'
                    + 'box-shadow:0 8px 18px rgba(30,64,175,.07);';
                var number = document.createElement('div');
                number.textContent = index + 1;
                number.style.cssText = 'width:42px;height:42px;display:flex;align-items:center;justify-content:center;'
                    + 'border-radius:14px;background:linear-gradient(135deg,#8b5cf6,#2563eb);color:#fff;'
                    + 'font-size:18px;font-weight:900;box-shadow:0 7px 15px rgba(79,70,229,.22);';
                var content = document.createElement('div');
                var taskTitle = document.createElement('div');
                taskTitle.textContent = task.title;
                taskTitle.style.cssText = 'color:#172554;font-size:17px;font-weight:900;line-height:1.35;';
                content.appendChild(taskTitle);

                var metaItems = [];
                if (vm.taskHasTopics(task)) { metaItems.push(vm.taskSelectedTopics(task).map(function (topic) {
                    return (topic.categoryName || 'Topic') + ': ' + topic.name;
                }).join(' / ')); }
                if (task.sourceQuestionTitle) { metaItems.push('Track: ' + task.sourceQuestionTitle); }
                if (task.topicId) { metaItems.push('Bắt đầu: ' + vm.taskStartLabel(task)); }
                if (task.topicId) { metaItems.push('Yêu cầu: ' + (task.requiredAttempts || 1) + (vm.taskTopicIds(task).length > 1 ? ' lần mỗi topic' : ' lần đạt')); }
                if (task.resolvedDueDate || task.dueDate) { metaItems.push('Hạn: ' + vm.taskDueLabel(task)); }
                if (metaItems.length) {
                    var meta = document.createElement('div');
                    meta.textContent = metaItems.join('  •  ');
                    meta.style.cssText = 'margin-top:7px;color:#475569;font-size:12px;font-weight:700;line-height:1.5;';
                    content.appendChild(meta);
                }
                if (task.notes) {
                    var notes = document.createElement('div');
                    notes.textContent = task.notes;
                    notes.style.cssText = 'margin-top:8px;padding:9px 11px;border-radius:10px;background:#f8fafc;'
                        + 'color:#64748b;font-size:12px;line-height:1.45;white-space:pre-wrap;';
                    content.appendChild(notes);
                }
                card.appendChild(number); card.appendChild(content); list.appendChild(card);
            });
            root.appendChild(list);

            var footer = document.createElement('div');
            footer.textContent = '✨ Hoàn thành từng nhiệm vụ đúng hạn nhé!';
            footer.style.cssText = 'margin-top:20px;text-align:center;color:#6d28d9;font-size:13px;font-weight:900;';
            root.appendChild(footer);
            return root;
        }

        vm.previewHomeworkTasksImage = function () {
            if (vm.exportingHomeworkTasksImage) { return; }
            if (!window.html2canvas) { toastr.error('Thiếu thư viện html2canvas để xuất ảnh.', 'Lỗi'); return; }
            var tasks = vm.tasksForSection('HOMEWORK');
            if (!tasks.length) { toastr.warning('Chưa có Homework task để xuất ảnh.', 'Thông báo'); return; }
            vm.exportingHomeworkTasksImage = true;
            renderClassImagePreview(prepareHomeworkTasksImageElement(), {
                fileName: 'homework_phai_lam_' + (vm.scheduleDay.scheduleDate || moment().format('YYYY-MM-DD'))
                    + '_' + moment().format('HHmm') + '.png',
                title: 'Xem trước Homework phải làm',
                description: 'Ảnh này chỉ gồm nội dung bài giao để gửi cho học sinh.',
                errorMessage: 'Có lỗi khi tạo ảnh Homework phải làm.',
                onDone: function () { vm.exportingHomeworkTasksImage = false; }
            });
        };

        vm.homeworkHasDrafts = function () { return Object.keys(homeworkCellDrafts).length > 0; };
        vm.isHomeworkColumnVisible = function (column) {
            return vm.homeworkColumnVisibility[column] !== false;
        };
        vm.isHomeworkTaskColumnVisible = function (task) {
            return !task || task.id == null || vm.homeworkColumnVisibility.tasks[String(task.id)] !== false;
        };
        vm.toggleHomeworkTaskColumn = function (task) {
            if (!task || task.id == null) { return; }
            var key = String(task.id);
            vm.homeworkColumnVisibility.tasks[key] = !vm.isHomeworkTaskColumnVisible(task);
        };
        vm.setAllHomeworkColumnsVisible = function () {
            vm.homeworkColumnVisibility.number = true;
            vm.homeworkColumnVisibility.overall = true;
            vm.homeworkColumnVisibility.attendance = true;
            vm.homeworkColumnVisibility.tasks = {};
        };
        vm.visibleHomeworkColumnCount = function () {
            var count = 1; // Cột học sinh luôn hiển thị để ảnh vẫn xác định được từng em.
            if (vm.isHomeworkColumnVisible('number')) { count++; }
            if (vm.isHomeworkColumnVisible('overall')) { count++; }
            if (vm.isHomeworkColumnVisible('attendance')) { count++; }
            angular.forEach(vm.previousHomeworkTasks || [], function (task) {
                if (vm.isHomeworkTaskColumnVisible(task)) { count++; }
            });
            return count;
        };

        vm.bulkSetHomeworkTaskStatus = function (task) {
            var status = task && task.bulkStatus;
            if (!task || !task.id || !status || task.bulkSaving || vm.scheduleDaySaving || !vm.previousHomeworkDay) { return; }
            var allowed = ['TODO', 'DONE', 'NEEDS_REVIEW'];
            angular.forEach(vm.homeworkProgressLevels, function (percent) { allowed.push('PROGRESS_' + percent); });
            if (allowed.indexOf(status) < 0) { task.bulkStatus = ''; return; }

            var taskIndex = -1;
            angular.forEach(vm.previousHomeworkTasks, function (candidate, index) {
                if (String(candidate.id) === String(task.id)) { taskIndex = index; }
            });
            if (taskIndex < 0) { task.bulkStatus = ''; return; }

            var rows = (vm.homeworkReviewRows || []).slice(0);
            if (!rows.length) { task.bulkStatus = ''; toastr.warning('Lớp chưa có học sinh để cập nhật.'); return; }
            if (rows.some(function (row) { return row.cells[taskIndex] && row.cells[taskIndex].saving; })) {
                task.bulkStatus = ''; toastr.warning('Task này đang lưu. Bạn có thể sửa các task khác.'); return;
            }
            var classId = vm.scheduleClass.id, currentDate = vm.scheduleDay.scheduleDate;
            var reviewRequest = homeworkReviewRequest;
            task.bulkSaving = true;
            task.bulkError = '';
            var saves = rows.map(function (row) {
                var cell = row.cells[taskIndex];
                if (!cell) { return $q.when(false); }
                cell.editStatus = status;
                vm.markHomeworkCellDirty(cell);
                return cell.dirty ? vm.saveHomeworkCell(row, cell, true) : $q.when(true);
            });
            return $q.all(saves).then(function (results) {
                if (reviewRequest !== homeworkReviewRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId
                    || !vm.scheduleDay || vm.scheduleDay.scheduleDate !== currentDate) { return; }
                var completed = results.filter(function (saved) { return saved; }).length;
                angular.forEach(vm.previousHomeworkTasks, function (savedTask) {
                    if (String(savedTask.id) === String(task.id)) {
                        savedTask.bulkSaving = false; savedTask.bulkStatus = '';
                        savedTask.bulkError = completed === rows.length ? ''
                            : 'Đã lưu ' + completed + '/' + rows.length + ' học sinh. Hãy thử lại các ô báo lỗi.';
                    }
                });
                if (completed === rows.length) { toastr.success('Đã đánh dấu ' + completed + ' học sinh cho task “' + (task.title || '') + '”.'); }
            });
        };
        vm.markHomeworkCellDirty = function (cell) {
            cell.dirty = cell.editStatus !== cell.status || (cell.editNotes || '') !== cell.notes;
            cell.error = '';
            if (cell.dirty) { homeworkCellDrafts[cell.key] = cell; }
            else { delete homeworkCellDrafts[cell.key]; }
        };
        vm.saveHomeworkCell = function (row, cell, silent) {
            if (!cell.dirty || cell.saving || !vm.previousHomeworkDay || vm.scheduleDaySaving) { return $q.when(false); }
            if ((cell.editNotes || '').length > 1000) { cell.error = 'Nhận xét tối đa 1000 ký tự.'; return $q.when(false); }
            if (!vm.previousHomeworkDay.id || !cell.taskId || vm.previousHomeworkDay.version == null) {
                cell.error = 'Ngày/task chưa được lưu hoặc backend chưa hỗ trợ. Hãy tải lại bảng.'; return $q.when(false);
            }
            var completion = $q.defer();
            cell.saving = true; cell.queued = true; cell.error = '';
            homeworkCellDrafts[cell.key] = cell;
            homeworkCellSaveQueue.push({row: row, cell: cell, silent: silent, completion: completion,
                request: homeworkCellSaveRequest, reviewRequest: homeworkReviewRequest,
                classId: vm.scheduleClass.id, dayId: vm.previousHomeworkDay.id,
                previousDate: vm.previousHomeworkDay.scheduleDate, currentDate: vm.scheduleDay.scheduleDate});
            vm.homeworkCellSaving = true;
            saveNextHomeworkCell();
            return completion.promise;
        };

        function saveNextHomeworkCell() {
            if (homeworkCellSaveActive) { return; }
            var job = homeworkCellSaveQueue.shift();
            if (!job) { vm.homeworkCellSaving = false; return; }
            var cell = job.cell;
            function isCurrent() {
                return job.request === homeworkCellSaveRequest && job.reviewRequest === homeworkReviewRequest
                    && vm.scheduleClass && vm.scheduleClass.id === job.classId
                    && vm.scheduleDay && vm.scheduleDay.scheduleDate === job.currentDate;
            }
            if (!isCurrent()) {
                cell.saving = false; cell.queued = false;
                job.completion.resolve(false); saveNextHomeworkCell(); return;
            }
            homeworkCellSaveActive = true; cell.queued = false;
            var status = cell.automatic && cell.editStatus === cell.status ? cell.manualStatus || 'TODO' : cell.editStatus;
            var payload = {studentUserId: job.row.id, status: status, notes: cell.editNotes || '', dayVersion: vm.previousHomeworkDay.version};
            function fail(error, stopQueue) {
                if (!isCurrent()) { return; }
                cell.error = error && error.data && error.data.message ? error.data.message
                    : 'Không xác nhận được lưu. Thử lưu lại; nếu kế hoạch đã thay đổi, hãy tải lại bảng.';
                if (stopQueue) {
                    homeworkCellSaveQueue.splice(0).forEach(function (pending) {
                        pending.cell.saving = false; pending.cell.queued = false;
                        pending.cell.error = cell.error; pending.completion.resolve(false);
                    });
                }
            }
            service.updateTaskProgress(job.classId, job.dayId, cell.taskId, payload).then(function (saved) {
                if (!isCurrent()) { return false; }
                if (!saved || saved.id !== job.dayId || saved.scheduleDate !== job.previousDate || saved.version == null
                    || saved.version <= payload.dayVersion || !angular.isArray(saved.tasks)) {
                    fail({data: {message: 'Backend chưa xác nhận lưu tiến độ. Hãy tải lại bảng để kiểm tra.'}}, true);
                    return false;
                }
                var currentTasks = {};
                vm.previousHomeworkTasks.forEach(function (task) { currentTasks[task.id] = task; });
                saved.tasks.forEach(function (task) {
                    var current = currentTasks[task.id];
                    if (current) { task.bulkSaving = current.bulkSaving; task.bulkStatus = current.bulkStatus; task.bulkError = current.bulkError; }
                });
                delete homeworkCellDrafts[cell.key];
                vm.previousHomeworkDay = saved;
                vm.previousHomeworkTasks = saved.tasks.filter(function (task) { return task.section === 'HOMEWORK'; });
                for (var i = 0; i < vm.scheduleEntries.length; i++) {
                    if (vm.scheduleEntries[i].scheduleDate === job.previousDate) { vm.scheduleEntries[i] = saved; break; }
                }
                vm.buildHomeworkReviewRows();
                if (!job.silent) { toastr.success('Đã lưu tiến độ và nhận xét của học sinh.'); }
                return true;
            }, function (error) {
                fail(error, error && error.status === 409);
                return false;
            }).catch(function (error) {
                fail(error, true);
                return false;
            }).then(function (saved) {
                cell.saving = false; cell.queued = false;
                job.completion.resolve(saved);
                if (job.request === homeworkCellSaveRequest) { homeworkCellSaveActive = false; saveNextHomeworkCell(); }
            });
        }

        function scheduleAttendanceCell(studentId, record) {
            var key = String(studentId);
            var current = vm.scheduleAttendanceByStudent[key];
            if (current && !record) {
                if (vm.scheduleAttendanceLoaded && current.status == null && !current.dirty && !current.saving) {
                    current.editStatus = 1;
                    current.present = true;
                    current.dirty = true;
                    current.defaultPending = true;
                }
                return current;
            }
            if (current && current.dirty) { return current; }
            var status = record && record.statusClass != null ? Number(record.statusClass) : null;
            var notes = record && record.description ? record.description : '';
            var shouldDefaultPresent = vm.scheduleAttendanceLoaded && status == null;
            current = current || {};
            current.id = record && record.id ? record.id : null;
            current.status = status;
            current.notes = notes;
            current.editStatus = status == null ? 1 : status;
            current.editNotes = notes;
            current.present = current.editStatus === 1;
            current.dirty = shouldDefaultPresent;
            current.defaultPending = shouldDefaultPresent;
            current.saving = false;
            current.error = '';
            vm.scheduleAttendanceByStudent[key] = current;
            return current;
        }

        vm.loadScheduleAttendance = function () {
            if (!vm.scheduleClass || !vm.scheduleDay || !vm.scheduleDay.scheduleDate) { return; }
            var request = ++scheduleAttendanceRequest;
            var classId = vm.scheduleClass.id;
            var date = vm.scheduleDay.scheduleDate;
            vm.scheduleAttendanceLoading = true;
            vm.scheduleAttendanceLoaded = false;
            vm.scheduleAttendanceError = false;
            return service.getScheduleAttendance(classId, date).then(function (records) {
                if (request !== scheduleAttendanceRequest || !vm.scheduleClass || vm.scheduleClass.id !== classId
                    || !vm.scheduleDay || vm.scheduleDay.scheduleDate !== date) { return; }
                vm.scheduleAttendanceLoaded = true;
                angular.forEach(angular.isArray(records) ? records : [], function (record) {
                    if (record && record.user && record.user.id != null) {
                        scheduleAttendanceCell(record.user.id, record);
                    }
                });
                vm.scheduleAttendanceLoading = false;
                vm.buildHomeworkReviewRows();
            }, function () {
                if (request !== scheduleAttendanceRequest) { return; }
                vm.scheduleAttendanceLoading = false;
                vm.scheduleAttendanceLoaded = false;
                vm.scheduleAttendanceError = true;
            });
        };

        vm.markScheduleAttendanceDirty = function (row) {
            var cell = row && row.attendance;
            if (!cell) { return; }
            cell.editStatus = cell.present ? 1 : 2;
            var savedStatus = cell.status == null ? 1 : cell.status;
            cell.dirty = cell.editStatus !== savedStatus || (cell.editNotes || '') !== (cell.notes || '');
            cell.error = '';
        };

        vm.saveScheduleAttendance = function (row) {
            var cell = row && row.attendance;
            if (!cell || !cell.dirty || cell.saving || !vm.scheduleClass || !vm.scheduleDay) { return; }
            if ((cell.editNotes || '').length > 1000) { cell.error = 'Ghi chú tối đa 1000 ký tự.'; return; }
            var classId = vm.scheduleClass.id;
            var date = vm.scheduleDay.scheduleDate;
            cell.saving = true;
            cell.error = '';
            return service.updateScheduleAttendance(classId, row.id, date, {
                statusClass: cell.editStatus,
                makeupMinutes: 0,
                description: cell.editNotes || ''
            }).then(function (saved) {
                if (!vm.scheduleClass || vm.scheduleClass.id !== classId || !vm.scheduleDay
                    || vm.scheduleDay.scheduleDate !== date) { return; }
                if (!saved || !saved.user || String(saved.user.id) !== String(row.id)) {
                    cell.saving = false;
                    cell.error = 'Backend chưa xác nhận lưu điểm danh.';
                    return;
                }
                cell.id = saved.id;
                cell.status = saved.statusClass == null ? null : Number(saved.statusClass);
                cell.notes = saved.description || '';
                cell.editStatus = cell.status;
                cell.editNotes = cell.notes;
                cell.present = cell.editStatus === 1;
                cell.dirty = false;
                cell.defaultPending = false;
                cell.saving = false;
            }, function (error) {
                cell.saving = false;
                cell.error = error && error.data && error.data.message
                    ? error.data.message
                    : 'Không lưu được điểm danh. Vui lòng thử lại.';
            });
        };

        function saveDefaultScheduleAttendanceRows() {
            if (!vm.scheduleAttendanceLoaded || vm.scheduleAttendanceLoading || vm.scheduleAttendanceError) { return; }
            angular.forEach(vm.homeworkReviewRows || [], function (row) {
                if (row.attendance && row.attendance.defaultPending && row.attendance.dirty && !row.attendance.saving) {
                    row.attendance.defaultPending = false;
                    vm.saveScheduleAttendance(row);
                }
            });
        }

        vm.buildHomeworkReviewRows = function () {
            var lookups = vm.previousHomeworkTasks.map(function (task) {
                var lookup = {};
                angular.forEach(task.studentProgress || [], function (progress) {
                    if (progress && progress.studentUserId != null) { lookup[String(progress.studentUserId)] = progress; }
                });
                return lookup;
            });
            vm.homeworkReviewRows = vm.scheduleStudents.map(function (student) {
                var done = 0, needsReview = 0, recorded = 0, partial = 0, progressTotal = 0;
                var cells = lookups.map(function (lookup, index) {
                    var progress = lookup[String(student.id)];
                    var status = progress && progress.status !== 'UNRECORDED' ? progress.status : 'TODO';
                    if (progress && progress.status !== 'UNRECORDED') { recorded++; }
                    var taskId = vm.previousHomeworkTasks[index].id, key = taskId + ':' + student.id;
                    var cell = homeworkCellDrafts[key] || {status: status, notes: progress ? progress.notes || '' : '',
                        taskId: taskId, key: key, editStatus: status, editNotes: progress ? progress.notes || '' : '',
                        automatic: !!(progress && progress.automatic), manualStatus: progress && progress.manualStatus,
                        resultPercent: progress && progress.resultPercent};
                    var percent = vm.homeworkProgressPercent(cell);
                    progressTotal += percent;
                    if (percent > 0 && percent < 100) { partial++; }
                    if (percent >= 85 && status !== 'NEEDS_REVIEW') { done++; }
                    if (status === 'NEEDS_REVIEW') { needsReview++; }
                    cell.label = vm.homeworkProgressLabel(cell);
                    return cell;
                });
                var total = cells.length;
                var status = !total ? 'NO_TASKS' : done === total ? 'DONE' : needsReview ? 'NEEDS_REVIEW'
                    : 'INCOMPLETE';
                return {id: student.id, name: student.taskDisplayName || student.displayName || student.username,
                    username: student.username || '', cells: cells, done: done, total: total, status: status,
                    attendance: scheduleAttendanceCell(student.id, null),
                    progressPercent: total ? Math.round(progressTotal / total) : 0,
                    label: !total ? 'Chưa có Tasks để đối chiếu' : status === 'DONE' ? 'Đã hoàn thành'
                        : status === 'NEEDS_REVIEW' ? 'Cần bổ sung'
                        : (partial || done) ? 'Đang làm — ' + Math.round(progressTotal / total) + '%'
                        : done ? done + '/' + total + ' đã làm' : 'Chưa làm'};
            });
            vm.homeworkReviewDoneCount = vm.homeworkReviewRows.filter(function (row) { return row.status === 'DONE'; }).length;
            saveDefaultScheduleAttendanceRows();
        };

        vm.filteredHomeworkRows = function () {
            var query = (vm.homeworkReviewSearch || '').toLowerCase().trim();
            return vm.homeworkReviewRows.filter(function (row) {
                return (!query || ((row.name || '') + ' ' + row.username).toLowerCase().indexOf(query) !== -1)
                    && (vm.homeworkReviewFilter === 'ALL' || (vm.homeworkReviewFilter === 'DONE' ? row.status === 'DONE'
                        : row.total > 0 && row.status !== 'DONE'));
            });
        };

		vm.scheduleDayLabel = function () {
			return vm.scheduleDay && vm.scheduleDay.scheduleDate
				? moment(vm.scheduleDay.scheduleDate, 'YYYY-MM-DD').format('DD/MM/YYYY') : '';
		};

		vm.toggleTopicSelection = function (field) {
            if (vm.scheduleSessionLoading || vm.scheduleSessionError || vm.scheduleMoving) { return; }
			vm.topicSelectionOpen[field] = !vm.topicSelectionOpen[field];
			if (vm.topicSelectionOpen[field]) {
				var selectedClass = vm.scheduleClass;
				service.getScheduleTopics().then(function (topics) {
					if (vm.scheduleClass === selectedClass) { vm.rememberScheduleTopics(topics); }
				}, function () { toastr.warning('Không tải được danh sách topic.'); });
			}
		};

		vm.selectedScheduleTopics = function (field) {
			var selectedIds = vm.scheduleDay && vm.scheduleDay[field] ? vm.scheduleDay[field] : [];
			var selectedLookup = {};
			angular.forEach(selectedIds, function (id) { selectedLookup[String(id)] = true; });
			var dayTopics = vm.scheduleDay && vm.scheduleDay[field === 'classTopicIds' ? 'classTopics' : 'homeworkTopics'];
			return (dayTopics || vm.scheduleTopics).filter(function (topic) {
				return topic && selectedLookup[String(topic.id)] === true;
			});
		};

		vm.markScheduleDayDirty = function () {
            if (!vm.scheduleDaySaving && !vm.scheduleDayDeleting) { vm.scheduleDaySaveState = 'dirty'; }
        };

		vm.toggleScheduleDayOff = function () {
			if (!vm.scheduleDay || vm.scheduleDay.movedToDate || vm.scheduleDaySaving || vm.scheduleDayDeleting || vm.scheduleMoving
				|| vm.homeworkCellSaving || vm.scheduleSessionLoading || vm.scheduleSessionError || vm.taskEditor) { return; }
			var previous = vm.scheduleDay.dayOff === true;
			vm.scheduleDay.dayOff = !previous;
			vm.saveScheduleDay({
				successMessage: vm.scheduleDay.dayOff ? 'Đã đánh dấu buổi nghỉ học.' : 'Đã mở lại buổi học.',
				onError: function () { if (vm.scheduleDay) { vm.scheduleDay.dayOff = previous; } }
			});
		};

        vm.autoSaveScheduleDay = function () {
            vm.markScheduleDayDirty();
            $scope.$evalAsync(function () {
                vm.saveScheduleDay({silent: true});
            });
        };

		vm.saveScheduleDay = function (options) {
            options = options || {};
            if (vm.homeworkCellSaving) { vm.scheduleDaySaveState = 'dirty'; return; }
			if (vm.scheduleDaySaving || vm.scheduleDayDeleting || vm.scheduleMoving || vm.scheduleSessionLoading || vm.scheduleSessionError
                || !vm.scheduleDay || vm.scheduleDay.movedToDate) { return; }
			if (vm.taskEditor && !options.allowTaskEditor) { vm.scheduleDaySaveState = 'dirty'; return; }
			var makeupMinutes = vm.scheduleDay.makeupMinutes == null || vm.scheduleDay.makeupMinutes === ''
				? 0 : Number(vm.scheduleDay.makeupMinutes);
			if (!isFinite(makeupMinutes) || makeupMinutes < 0 || makeupMinutes > 1440 || Math.floor(makeupMinutes) !== makeupMinutes) {
				vm.scheduleDaySaveState = 'error';
                toastr.warning('Số phút học bù chung phải là số nguyên từ 0 đến 1440.'); return;
			}
			vm.scheduleDay.makeupMinutes = makeupMinutes;
			vm.scheduleDaySaving = true;
			vm.scheduleDaySaveState = 'saving';
			return service.saveScheduleDay(vm.scheduleClass.id, scheduleDayPayload()).then(function (saved) {
				vm.scheduleDaySaving = false;
				if (!saved) {
					vm.scheduleDaySaveState = 'error';
					if (angular.isFunction(options.onError)) { options.onError(); }
					toastr.error('Không lưu được kế hoạch ngày học.', 'Lỗi');
					return;
				}
				if (!angular.isArray(saved.tasks) || saved.version == null) {
					vm.scheduleDaySaveState = 'error';
					if (angular.isFunction(options.onError)) { options.onError(); }
					toastr.error('Backend chưa hỗ trợ Tasks. Chưa xác nhận lưu tasks; hãy cập nhật backend trước.', 'Cần cập nhật');
					return;
				}
                if (angular.isFunction(options.validateSaved)) {
                    var validationError = options.validateSaved(saved);
                    if (validationError) {
                        vm.scheduleDaySaveState = 'error';
                        if (angular.isFunction(options.onError)) { options.onError(); }
                        toastr.error(validationError, 'Chưa xác nhận lưu'); return;
                    }
                }
				var replaced = false;
				for (var i = 0; i < vm.scheduleEntries.length; i++) {
					if (vm.scheduleEntries[i].scheduleDate === saved.scheduleDate) {
						vm.scheduleEntries[i] = saved;
						replaced = true;
						break;
					}
				}
				if (!replaced) { vm.scheduleEntries.push(saved); }
				vm.scheduleDay = angular.copy(saved);
				vm.scheduleDay.classNotes = vm.scheduleDay.classNotes || '';
				vm.scheduleDay.homeworkNotes = vm.scheduleDay.homeworkNotes || '';
				vm.scheduleDay.makeupMinutes = vm.scheduleDay.makeupMinutes == null ? 0 : Number(vm.scheduleDay.makeupMinutes);
				vm.scheduleDayIsExtraDate = isExtraScheduleDate(vm.scheduleDay);
				scheduleDaySnapshot = JSON.stringify(scheduleDayPayload());
				vm.scheduleDaySaveState = 'saved';
				vm.buildScheduleCalendar();
				if (angular.isFunction(options.onSuccess)) { options.onSuccess(saved); }
				if (options.successMessage) { toastr.success(options.successMessage, 'Thông báo'); }
			}, function (error) {
				vm.scheduleDaySaving = false;
				vm.scheduleDaySaveState = 'error';
				if (angular.isFunction(options.onError)) { options.onError(); }
				toastr.error(error && error.data && error.data.message ? error.data.message : 'Không lưu được kế hoạch ngày học.', 'Lỗi');
			});
		};

		vm.loadScheduleStudents = function () {
			var request = ++scheduleStudentsRequest;
			vm.scheduleStudents = []; vm.scheduleStudentsLoading = true; vm.scheduleStudentsError = false;
            vm.buildHomeworkReviewRows();
			return service.getScheduleStudents(vm.scheduleClass.id).then(function (students) {
				if (request !== scheduleStudentsRequest) { return; }
				var seen = {};
				vm.scheduleStudents = (angular.isArray(students) ? students : []).filter(function (student) {
					if (!student || student.id == null || seen[String(student.id)]) { return false; }
					seen[String(student.id)] = true; student.taskDisplayName = responsibleDisplayName(student); return true;
				});
				vm.scheduleStudents.sort(function (a, b) { return (a.taskDisplayName || '').localeCompare(b.taskDisplayName || '', 'vi'); });
				vm.scheduleStudentsLoading = false;
				vm.buildHomeworkReviewRows();
                if (vm.scheduleClass && vm.scheduleMonthDate) { vm.buildScheduleCalendar(); }
			}, function () {
				if (request !== scheduleStudentsRequest) { return; }
				vm.scheduleStudentsLoading = false; vm.scheduleStudentsError = true;
                vm.buildHomeworkReviewRows();
                if (vm.scheduleClass && vm.scheduleMonthDate) { vm.buildScheduleCalendar(); }
			});
		};

		var taskCategoriesById = new Map(), taskCategoryChildren = new Map(), expandedTaskCategories = new Set();
		vm.buildScheduleTaskCategories = function () {
			vm.scheduleTaskCategories = vm.scheduleTopicCategories.map(function (category) {
				return {id: String(category.id), name: category.name || 'Category #' + category.id,
					parentId: category.parentId == null ? null : String(category.parentId)};
			});
			vm.scheduleTaskCategories.sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); });
			vm.scheduleTaskCategories.push({id: 'uncategorized', name: 'Không phân loại'});
			taskCategoriesById = new Map();
			taskCategoryChildren = new Map();
			vm.scheduleTaskCategories.forEach(function (category) { taskCategoriesById.set(category.id, category); });
			vm.scheduleTaskCategories.forEach(function (category) {
				var parentId = taskCategoriesById.has(category.parentId) ? category.parentId : null;
				if (!taskCategoryChildren.has(parentId)) { taskCategoryChildren.set(parentId, []); }
				taskCategoryChildren.get(parentId).push(category);
			});
			if (vm.taskCategoryPickerOpen) { vm.rebuildTaskCategoryTree(); }
		};

		function taskCategoryPath(id) {
			var path = [], seen = new Set(), category = taskCategoriesById.get(id);
			while (category && !seen.has(category.id)) {
				seen.add(category.id);
				path.unshift(category);
				category = taskCategoriesById.get(category.parentId);
			}
			return path;
		}

		function taskCategorySearchText(value) {
			return normalizeVietnameseText(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
		}

		vm.rebuildTaskCategoryTree = function () {
			var query = taskCategorySearchText(vm.taskCategorySearch), matches = new Set(), rows = [];
			if (query) {
				vm.scheduleTaskCategories.forEach(function (category) {
					if (taskCategorySearchText(category.name).indexOf(query) >= 0) {
						taskCategoryPath(category.id).forEach(function (ancestor) { matches.add(ancestor.id); });
					}
				});
			}
			function visibleChildren(parentId) {
				var children = taskCategoryChildren.get(parentId) || [];
				return query ? children.filter(function (child) { return matches.has(child.id); }) : children;
			}
			function append(parentId, depth) {
				visibleChildren(parentId).forEach(function (category) {
					var hasChildren = visibleChildren(category.id).length > 0;
					var expanded = hasChildren && (!!query || expandedTaskCategories.has(category.id));
					rows.push({category: category, hasChildren: hasChildren, expanded: expanded, indent: Math.min(depth, 6) * 16});
					if (expanded) { append(category.id, depth + 1); }
				});
			}
			append(null, 0);
			vm.taskCategoryTreeRows = rows;
		};

		vm.taskCategoryLabel = function () {
			var task = vm.taskEditor;
			if (!task || !task.categoryKey) { return ''; }
			return taskCategoryPath(task.categoryKey).map(function (category) { return category.name; }).join(' / ') || task.categoryName;
		};

		vm.toggleTaskCategoryPicker = function () {
			vm.taskCategoryPickerOpen = !vm.taskCategoryPickerOpen;
			if (!vm.taskCategoryPickerOpen) { return; }
			vm.taskCategorySearch = '';
			taskCategoryPath(vm.taskEditor.categoryKey).slice(0, -1).forEach(function (ancestor) {
				expandedTaskCategories.add(ancestor.id);
			});
			vm.rebuildTaskCategoryTree();
		};

		vm.toggleTaskCategoryBranch = function (row) {
			if (row.expanded) { expandedTaskCategories.delete(row.category.id); }
			else { expandedTaskCategories.add(row.category.id); }
			vm.rebuildTaskCategoryTree();
		};

		vm.selectTaskCategory = function (id) {
			vm.taskCategoryPickerOpen = false;
			if (!vm.taskEditor || vm.taskEditor.categoryKey === id) { return; }
			vm.taskEditor.categoryKey = id;
			return vm.taskCategoryChanged();
		};

		var DEFAULT_SCHEDULE_TOPIC_SOURCE_ID = 26;
		var DEFAULT_SCHEDULE_TOPIC_CATEGORY_NAME = 'GRADE 6';

		vm.buildScheduleTopicSources = function () {
			var sources = {}, result = [];
			angular.forEach(vm.scheduleTopics, function (topic) {
				if (!topic || topic.userId == null) { return; }
				var key = String(topic.userId);
				if (!sources[key]) {
					sources[key] = {id: topic.userId, name: key === String(DEFAULT_SCHEDULE_TOPIC_SOURCE_ID)
						? 'EM YÊU INH LỊCH' : (topic.username || ('NGUỒN ' + topic.userId))};
					result.push(sources[key]);
				}
			});
			if (!sources[String(DEFAULT_SCHEDULE_TOPIC_SOURCE_ID)]) {
				result.push({id: DEFAULT_SCHEDULE_TOPIC_SOURCE_ID, name: 'EM YÊU INH LỊCH'});
			}
			result.sort(function (a, b) {
				if (String(a.id) === String(DEFAULT_SCHEDULE_TOPIC_SOURCE_ID)) { return -1; }
				if (String(b.id) === String(DEFAULT_SCHEDULE_TOPIC_SOURCE_ID)) { return 1; }
				return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
			});
			vm.scheduleTopicSources = result;
		};

		vm.rebuildComprehensiveTaskCategories = function () {
			var seen = {}, result = [];
			if (!vm.taskEditor || vm.taskEditor.topicSourceId == null) {
				vm.comprehensiveTaskCategories = result; return;
			}
			angular.forEach(vm.scheduleTopics, function (topic) {
				if (!topic || String(topic.userId) !== String(vm.taskEditor.topicSourceId)) { return; }
				var key = topic.categoryId == null ? 'uncategorized' : String(topic.categoryId);
				if (!seen[key]) {
					seen[key] = true;
					result.push({id: key, name: topic.categoryName || 'Không phân loại'});
				}
			});
			result.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'vi'); });
			vm.comprehensiveTaskCategories = result;
		};

		vm.initializeComprehensiveAssignment = function (keepSelection) {
			if (!vm.taskEditor || vm.taskEditor.activityType !== 'COMPREHENSIVE') { return; }
			vm.taskEditor.topicId = null; vm.taskEditor.topicSourceId = null; vm.taskEditor.categoryKey = null;
			if (!keepSelection) { vm.taskEditor.ieltsTestId = null; vm.taskEditor.testFolderId = null; }
		};
		vm.comprehensiveFolderChanged = function (id) {
			if (vm.taskEditor) { if (id !== undefined) { vm.taskEditor.testFolderId = id; } vm.taskEditor.ieltsTestId = null; }
		};

		vm.comprehensiveSourceChanged = function () {
			if (!vm.taskEditor) { return; }
			vm.taskEditor.categoryKey = null;
			vm.taskEditor.topicId = null;
			vm.taskEditor.ieltsTestId = null;
			vm.rebuildComprehensiveTaskCategories();
			angular.forEach(vm.comprehensiveTaskCategories, function (category) {
				if (vm.taskEditor.categoryKey == null && String(category.name || '').trim().toUpperCase()
						=== DEFAULT_SCHEDULE_TOPIC_CATEGORY_NAME) {
					vm.taskEditor.categoryKey = category.id;
				}
			});
		};

		vm.comprehensiveCategoryChanged = function () {
			if (!vm.taskEditor) { return; }
			vm.taskEditor.topicId = null;
			vm.taskEditor.ieltsTestId = null;
		};

		vm.comprehensiveTopicChanged = function () {
			if (vm.taskEditor) { vm.taskEditor.ieltsTestId = null; }
		};

        vm.taskTopicIds = function (task) {
            if (!task) { return []; }
            var source = task.activityType === 'DAILY_VOCAB' && angular.isArray(task.topicIds)
                ? task.topicIds : (task.topicId == null ? [] : [task.topicId]);
            var seen = {};
            return source.map(Number).filter(function (id) {
                if (!isFinite(id) || id <= 0 || Math.floor(id) !== id || seen[id]) { return false; }
                seen[id] = true; return true;
            });
        };
        vm.taskSelectedTopics = function (task) {
            var known = {};
            angular.forEach((task && task.topics) || [], function (topic) {
                known[String(topic.topicId)] = {id: topic.topicId, name: topic.topicName,
                    categoryId: topic.categoryId, categoryName: topic.categoryName};
            });
            angular.forEach(vm.scheduleTopics, function (topic) { known[String(topic.id)] = topic; });
            return vm.taskTopicIds(task).map(function (id) {
                return known[String(id)] || {id: id, name: Number(task.topicId) === id && task.topicName || 'Topic #' + id,
                    categoryId: Number(task.topicId) === id ? task.categoryId : null,
                    categoryName: Number(task.topicId) === id ? task.categoryName : ''};
            });
        };
        vm.taskSelectedTopicLabels = function (task) {
            // ng-repeat can compare these strings even when topic metadata is rebuilt on each digest.
            return vm.taskSelectedTopics(task).map(function (topic) {
                return (topic.categoryName || 'Không phân loại') + ' → ' + (topic.name || '');
            });
        };
        vm.taskHasTopics = function (task) { return vm.taskTopicIds(task).length > 0; };
        vm.directListeningAssignmentsEnabled = function () {
            return !!((vm.scheduleClass && vm.scheduleClass.directListeningAssignmentsEnabled === true)
                || (vm.scheduleDay && vm.scheduleDay.directListeningAssignmentsEnabled === true));
        };
        vm.multiTopicVocabEnabled = function () {
            return !!((vm.scheduleClass && vm.scheduleClass.multiTopicVocabEnabled === true)
                || (vm.scheduleDay && vm.scheduleDay.multiTopicVocabEnabled === true));
        };
        vm.taskTopicChoices = function () {
            var task = vm.taskEditor;
            if (!task) { return []; }
            var selected = vm.taskTopicIds(task).map(String);
            return vm.scheduleTopics.filter(function (topic) { return selected.indexOf(String(topic.id)) >= 0; })
                .concat(vm.taskTopics().filter(function (topic) { return selected.indexOf(String(topic.id)) < 0; }));
        };

        vm.rememberScheduleTopics = function (topics) {
            var byId = new Map(vm.scheduleTopics.map(function (topic) { return [String(topic.id), topic]; }));
            angular.forEach(topics, function (topic) { byId.set(String(topic.id), topic); });
            vm.scheduleTopics = Array.from(byId.values());
        };
        function updateTaskVocabTitle(task) {
            if ((task.title || '').trim() && task.title !== task._autoVocabTitle) {
                delete task._autoVocabTitle;
                return;
            }
            var topics = task.activityType === 'DAILY_VOCAB' ? vm.taskSelectedTopics(task) : [];
            var name = topics.length ? (topics[0].name || '').trim() : '';
            if (name) {
                var title = 'Làm từ ' + name;
                if (topics.length > 1 || title.length > 200) { title = title.slice(0, 199).trimEnd() + '…'; }
                task._autoVocabTitle = task.title = title;
            } else if (task._autoVocabTitle) {
                task.title = '';
                delete task._autoVocabTitle;
            }
        }
        vm.taskVocabTopicsChanged = function () {
            if (!vm.taskEditor) { return; }
            vm.taskEditor.topicIds = vm.taskTopicIds(vm.taskEditor);
            vm.taskEditor.topicId = vm.taskEditor.topicIds[0] || null;
            updateTaskVocabTitle(vm.taskEditor);
        };
        vm.homeworkProgressPercent = function (progress) {
            if (!progress) { return 0; }
            var status = progress.editStatus || progress.status;
            if (progress.automatic && status === progress.status && progress.resultPercent != null
                && isFinite(Number(progress.resultPercent))) {
                return Math.max(0, Math.min(100, Number(progress.resultPercent)));
            }
            if (status === 'DONE') { return 100; }
            var match = /^PROGRESS_([1-9]\d?)$/.exec(status || '');
            return match ? Number(match[1]) : 0;
        };
        vm.homeworkProgressClass = function (cell) {
            if ((cell.editStatus || cell.status) === 'NEEDS_REVIEW') { return 'is-review'; }
            var percent = vm.homeworkProgressPercent(cell);
            return percent >= 85 ? 'is-done' : percent > 40 ? 'is-progress' : 'is-todo';
        };
        vm.homeworkProgressLabel = function (cell, optionStatus) {
            var status = optionStatus || cell.editStatus || cell.status;
            if (status === 'NEEDS_REVIEW') { return 'Cần bổ sung'; }
            var percent = vm.homeworkProgressPercent(optionStatus && optionStatus !== (cell.editStatus || cell.status)
                ? {status: optionStatus} : cell);
            var display = Math.round(percent * 100) / 100;
            // Display rounding must not move a result across either status boundary.
            if (percent < 85 && display >= 85) { display = 84.99; }
            if (percent > 40 && display <= 40) { display = 40.01; }
            return (percent >= 85 ? 'Đã làm' : percent > 40 ? 'Chưa hoàn thành' : 'Chưa làm') + ' (' + display + '%)';
        };
        vm.homeworkHasExactProgress = function (cell) {
            return cell && cell.automatic && /^PROGRESS_([1-9]\d?)$/.test(cell.status || '')
                && vm.homeworkProgressLevels.indexOf(Number(cell.status.substring(9))) < 0;
        };

		vm.tasksForSection = function (section) {
			return ((vm.scheduleDay && vm.scheduleDay.tasks) || []).filter(function (task) { return task.section === section; });
		};

        /* Comprehensive assignment sections and timing: the server owns the question membership. */
        var comprehensivePreviewRequest = 0;
        vm.comprehensiveAssignmentsEnabled = function () {
            return !!((vm.scheduleDay && vm.scheduleDay.comprehensiveAssignmentsEnabled === true)
                || (vm.scheduleClass && vm.scheduleClass.comprehensiveAssignmentsEnabled === true));
        };
        function comprehensivePlanSignature(task) {
            return JSON.stringify([String(task.ieltsTestId || ''), Number(task.comprehensiveQuestionLimit) || null]);
        }
        function comprehensiveMinutesValid(value, allowZero) {
            return value != null && isFinite(Number(value)) && Math.floor(Number(value)) === Number(value)
                && Number(value) >= (allowZero ? 0 : 1) && Number(value) <= 1440;
        }
        function comprehensiveSectionCount(section) {
            return section.questionCount == null ? (section.questionIds || []).length : Number(section.questionCount);
        }
        function comprehensivePlanValid(sections) {
            var seen = {};
            return angular.isArray(sections) && sections.length > 0 && sections.every(function (section, index) {
                if (!section || Number(section.number) !== index + 1 || !angular.isArray(section.questionIds)
                        || !section.questionIds.length || comprehensiveSectionCount(section) !== section.questionIds.length) { return false; }
                return section.questionIds.every(function (id) {
                    id = Number(id);
                    if (!isFinite(id) || id <= 0 || Math.floor(id) !== id || seen[id]) { return false; }
                    seen[id] = true; return true;
                });
            });
        }
        function initializeComprehensiveSectionTime(section, fallback) {
            if (section.durationMinutes == null) { section.durationMinutes = fallback == null ? 60 : Number(fallback); }
            section._comprehensiveTimeMode = Number(section.durationMinutes) === 0 ? 'UNTIMED' : 'TIMED';
            section._comprehensiveTimedMinutes = Number(section.durationMinutes) > 0 ? Number(section.durationMinutes) : (Number(fallback) > 0 ? Number(fallback) : 60);
        }
        vm.initializeComprehensiveTaskSettings = function (task) {
            comprehensivePreviewRequest++; vm.taskComprehensivePlanLoading = false; vm.taskComprehensivePlanError = '';
            if (!task || task.activityType !== 'COMPREHENSIVE') { return; }
            task._comprehensiveSplit = Number(task.comprehensiveQuestionLimit) > 0;
            task._comprehensiveTimeMode = task.comprehensiveTimeLimitMinutes != null && Number(task.comprehensiveTimeLimitMinutes) === 0 ? 'UNTIMED' : 'TIMED';
            task._comprehensiveTimedMinutes = Number(task.comprehensiveTimeLimitMinutes) > 0 ? Number(task.comprehensiveTimeLimitMinutes) : 60;
            task._comprehensiveExerciseId = String(task.ieltsTestId || '');
            task.comprehensiveSections = angular.isArray(task.comprehensiveSections) ? task.comprehensiveSections : [];
            angular.forEach(task.comprehensiveSections, function (section) { initializeComprehensiveSectionTime(section, task.comprehensiveTimeLimitMinutes); });
            task._comprehensivePlanSignature = task._comprehensiveSplit && comprehensivePlanValid(task.comprehensiveSections) ? comprehensivePlanSignature(task) : null;
        };
        vm.comprehensivePlanChanged = function () {
            comprehensivePreviewRequest++; vm.taskComprehensivePlanLoading = false; vm.taskComprehensivePlanError = '';
            if (!vm.taskEditor) { return; }
            vm.taskEditor.comprehensiveSections = []; vm.taskEditor._comprehensivePlanSignature = null;
        };
        vm.comprehensiveSplitChanged = function () {
            var task = vm.taskEditor; if (!task) { return; }
            task.comprehensiveQuestionLimit = task._comprehensiveSplit ? (Number(task.comprehensiveQuestionLimit) || 50) : null;
            vm.comprehensivePlanChanged();
        };
        vm.comprehensiveExerciseChanged = function () {
            var task = vm.taskEditor;
            if (!task || task.activityType !== 'COMPREHENSIVE') { return; }
            var id = String(task.ieltsTestId || '');
            if (task._comprehensiveExerciseId !== id) { vm.comprehensivePlanChanged(); task._comprehensiveExerciseId = id; }
        };
        vm.comprehensiveTimeChanged = function () {
            var task = vm.taskEditor; if (!task) { return; }
            task.comprehensiveTimeLimitMinutes = task._comprehensiveTimeMode === 'UNTIMED' ? 0 : task._comprehensiveTimedMinutes;
            angular.forEach(task.comprehensiveSections || [], function (section) {
                section.durationMinutes = task.comprehensiveTimeLimitMinutes;
                initializeComprehensiveSectionTime(section, task.comprehensiveTimeLimitMinutes);
            });
        };
        vm.comprehensiveSectionTimeChanged = function (section) {
            section.durationMinutes = section._comprehensiveTimeMode === 'UNTIMED' ? 0 : section._comprehensiveTimedMinutes;
        };
        vm.previewTaskComprehensiveSections = function () {
            var task = vm.taskEditor;
            if (!task || task.activityType !== 'COMPREHENSIVE' || !task._comprehensiveSplit || !task.ieltsTestId) { return; }
            var limit = Number(task.comprehensiveQuestionLimit);
            if (!isFinite(limit) || Math.floor(limit) !== limit || limit < 2 || limit > 1000) { vm.taskComprehensivePlanError = 'Số câu mục tiêu mỗi phần cần từ 2 đến 1.000.'; return; }
            var duration = task.comprehensiveTimeLimitMinutes;
            if (duration != null && !comprehensiveMinutesValid(duration, true)) { vm.taskComprehensivePlanError = 'Thời gian cần từ 1 đến 1.440 phút, hoặc chọn Không tính giờ.'; return; }
            var request = ++comprehensivePreviewRequest, signature = comprehensivePlanSignature(task);
            vm.taskComprehensivePlanLoading = true; vm.taskComprehensivePlanError = ''; task._comprehensivePlanSignature = null;
            return service.previewComprehensiveSections({ieltsTestId: task.ieltsTestId, comprehensiveQuestionLimit: limit,
                comprehensiveTimeLimitMinutes: duration == null ? null : Number(duration)}).then(function (sections) {
                if (request !== comprehensivePreviewRequest || vm.taskEditor !== task || signature !== comprehensivePlanSignature(task)) { return; }
                if (!comprehensivePlanValid(sections)) { throw new Error('Backend chưa trả về cách chia hợp lệ. Hãy thử xem lại cách chia.'); }
                task.comprehensiveSections = angular.copy(sections);
                angular.forEach(task.comprehensiveSections, function (section) {
                    // A teacher can change the timing control while the preview is in flight.
                    section.durationMinutes = task.comprehensiveTimeLimitMinutes == null ? 60 : task.comprehensiveTimeLimitMinutes;
                    initializeComprehensiveSectionTime(section, task.comprehensiveTimeLimitMinutes);
                });
                task._comprehensivePlanSignature = signature;
            }).catch(function (error) {
                if (request !== comprehensivePreviewRequest || vm.taskEditor !== task) { return; }
                vm.taskComprehensivePlanError = (error && error.data && error.data.message) || (error && error.message) || 'Chưa xem được cách chia. Hãy kiểm tra kết nối hoặc cập nhật backend rồi thử lại.';
            }).finally(function () { if (request === comprehensivePreviewRequest && vm.taskEditor === task) { vm.taskComprehensivePlanLoading = false; } });
        };
        vm.validateComprehensiveTask = function (task) {
            if (!task || task.activityType !== 'COMPREHENSIVE') { return ''; }
            var duration = task.comprehensiveTimeLimitMinutes;
            if (!vm.comprehensiveAssignmentsEnabled() && (Number(task.comprehensiveQuestionLimit) > 0
                    || (duration != null && Number(duration) !== 60))) {
                return 'Cần cập nhật backend rồi tải lại kế hoạch trước khi dùng chia phần hoặc đổi thời gian bài Tổng hợp.';
            }
            if ((duration != null && !comprehensiveMinutesValid(duration, true))
                    || (task._comprehensiveTimeMode === 'TIMED' && !comprehensiveMinutesValid(task._comprehensiveTimedMinutes, false))) {
                return 'Thời gian cần từ 1 đến 1.440 phút, hoặc chọn Không tính giờ.';
            }
            if (!task._comprehensiveSplit && !(Number(task.comprehensiveQuestionLimit) > 0)) { return ''; }
            var limit = Number(task.comprehensiveQuestionLimit);
            if (!isFinite(limit) || Math.floor(limit) !== limit || limit < 2 || limit > 1000) { return 'Số câu mục tiêu mỗi phần cần từ 2 đến 1.000.'; }
            if (vm.taskComprehensivePlanLoading || task._comprehensivePlanSignature !== comprehensivePlanSignature(task) || !comprehensivePlanValid(task.comprehensiveSections)) {
                return 'Bấm “Xem cách chia” và kiểm tra các phần trước khi giao bài.';
            }
            if (task.comprehensiveSections.some(function (section) {
                return !comprehensiveMinutesValid(section.durationMinutes, true)
                    || (section._comprehensiveTimeMode === 'TIMED' && !comprehensiveMinutesValid(section._comprehensiveTimedMinutes, false));
            })) { return 'Thời gian của từng phần cần từ 1 đến 1.440 phút, hoặc Không tính giờ.'; }
            return '';
        };
        vm.taskComprehensiveTimingLabel = function (task) {
            if (!task || task.activityType !== 'COMPREHENSIVE') { return ''; }
            if (Number(task.comprehensiveQuestionLimit) > 0 && (task.comprehensiveSections || []).length) {
                return task.comprehensiveSections.length + ' phần · ' + task.comprehensiveSections.map(function (section) {
                    return 'Phần ' + section.number + ': ' + comprehensiveSectionCount(section) + ' câu, '
                        + (Number(section.durationMinutes) === 0 ? 'không tính giờ' : (section.durationMinutes == null ? 60 : section.durationMinutes) + ' phút');
                }).join(' · ');
            }
            return task.comprehensiveTimeLimitMinutes != null && Number(task.comprehensiveTimeLimitMinutes) === 0 ? 'Không tính giờ'
                : (task.comprehensiveTimeLimitMinutes == null ? 60 : task.comprehensiveTimeLimitMinutes) + ' phút / lượt';
        };
        /* End comprehensive assignment settings. */
        var taskCategoryListRequest = 0;
        vm.refreshScheduleTopicCategories = function () {
            var request = ++taskCategoryListRequest;
            vm.scheduleTopicCategoriesRequested = true;
            vm.scheduleTopicCategoriesLoading = true;
            vm.scheduleTopicCategoriesError = false;
            return service.getScheduleTopicCategories().then(function (categories) {
                if (request !== taskCategoryListRequest) { return; }
                vm.scheduleTopicCategories = angular.isArray(categories) ? categories : [];
                vm.scheduleTopicCategoriesLoading = false;
                vm.buildScheduleTaskCategories();
                vm.initializeTopicCategoryVisibility();
            }, function () {
                if (request !== taskCategoryListRequest) { return; }
                vm.scheduleTopicCategoriesLoading = false;
                vm.scheduleTopicCategoriesError = true;
                toastr.warning('Không cập nhật được danh sách category bài học.');
            });
        };

        var taskCategoryTopicsRequest = 0;
        vm.loadTaskCategoryTopics = function () {
            var request = ++taskCategoryTopicsRequest, task = vm.taskEditor;
            var key = task && task.categoryKey;
            vm.taskCategoryTopics = [];
            vm.taskCategoryTopicsError = false;
            vm.scheduleTopicsLoading = !!(key && !vm.isIeltsTask(task) && task.activityType !== 'DAILY_LISTENING');
            if (!vm.scheduleTopicsLoading) { return; }
            return service.getScheduleTopicsByCategory(key).then(function (topics) {
                if (request !== taskCategoryTopicsRequest || vm.taskEditor !== task) { return; }
                vm.scheduleTopicsLoading = false;
                vm.taskCategoryTopicsError = !angular.isArray(topics);
                if (!vm.taskCategoryTopicsError) {
                    vm.taskCategoryTopics = topics;
                    vm.rememberScheduleTopics(topics);
                    updateTaskVocabTitle(task);
                }
            }, function () {
                if (request !== taskCategoryTopicsRequest || vm.taskEditor !== task) { return; }
                vm.scheduleTopicsLoading = false;
                vm.taskCategoryTopicsError = true;
            });
        };

        vm.taskEditorLoading = function () {
            var task = vm.taskEditor;
            if (!task) { return false; }
            return vm.taskExercisePickerOpen
                || (!vm.isIeltsTask(task) && task.activityType !== 'DAILY_LISTENING'
                    && (vm.scheduleTopicCategoriesLoading || vm.scheduleTopicsLoading))
                || (task.activityType === 'DAILY_LISTENING' && vm.scheduleListeningItemsLoading)
                || (vm.isIeltsTask(task) && vm.assignableIeltsTestsLoading)
                || (task.activityType === 'COMPREHENSIVE' && (vm.taskExerciseVideoLoading || vm.taskComprehensivePlanLoading));
        };

        vm.openNewScheduleTask = function (section) {
            if (vm.taskEditor) { return; }
            vm.openScheduleTask(section);
            if (vm.taskEditor) { vm.refreshScheduleTopicCategories(); }
        };


		vm.openScheduleTask = function (section, task) {
			if (vm.scheduleDaySaving || vm.homeworkCellSaving || vm.scheduleMoving || vm.scheduleSessionLoading || vm.scheduleSessionError || vm.taskEditor) { return; }
			if (!task && vm.scheduleDay.tasks.length >= 100) { toastr.warning('Tối đa 100 tasks cho một ngày.'); return; }
			vm.taskEditorIndex = task ? vm.scheduleDay.tasks.indexOf(task) : -1;
			vm.taskEditor = angular.copy(task || {section: section, title: '', notes: '', status: 'TODO', topicId: null,
				activityType: 'DAILY_VOCAB', requiredAttempts: 1, studentProgress: []});
			vm.taskEditor.activityType = vm.taskEditor.activityType || 'DAILY_VOCAB';
            vm.ensureScheduleTopicCategories();
            vm.taskCategoryPickerOpen = false;
            vm.taskEditor.topicIds = vm.taskTopicIds(vm.taskEditor);
            vm.taskEditorError = '';
			vm.taskEditor.shuffleQuestions = task ? task.shuffleQuestions === true : true;
            var defaultParts = !angular.isArray(vm.taskEditor.ieltsParts) && vm.taskEditor.ieltsPart == null;
			if (vm.isIeltsTask(vm.taskEditor)) {
				vm.taskEditor.ieltsParts = angular.isArray(vm.taskEditor.ieltsParts) ? vm.taskEditor.ieltsParts.slice()
					: (vm.taskEditor.ieltsPart != null ? [Number(vm.taskEditor.ieltsPart)] : vm.ieltsPartsForTask());
			}
            vm.taskEditor.deadlineAutomatic = section === 'HOMEWORK' && (task
                ? task.deadlineAutomatic === true || (task.deadlineAutomatic == null && !task.dueDate) : true);
            vm.taskEditor.legacyDateOnly = !!(task && task.dueDate && !task.dueTime);
            vm.taskEditor.dueDateValue = vm.taskEditor.dueDate ? moment(vm.taskEditor.dueDate + 'T' + (vm.taskEditor.dueTime || '23:59'), 'YYYY-MM-DDTHH:mm', true).toDate() : null;
            vm.taskDeadlineChanged();
			vm.taskEditor.categoryKey = vm.taskEditor.topicId == null ? null : (vm.taskEditor.categoryId == null ? 'uncategorized' : String(vm.taskEditor.categoryId));
			vm.taskEditor.studentProgress = vm.taskEditor.studentProgress || [];
			vm.taskEditor.autoCompleteFromTopic = vm.taskEditor.autoCompleteFromTopic !== false;
			vm.taskEditor.requiredAttempts = Math.max(1, Number(vm.taskEditor.requiredAttempts) || 1);
			vm.taskEditor.showProgress = false;
			if (vm.taskEditor.activityType === 'COMPREHENSIVE') {
				vm.initializeComprehensiveAssignment(true);
                if (vm.initializeComprehensiveTaskSettings) { vm.initializeComprehensiveTaskSettings(vm.taskEditor); }
			}
			vm.rememberScheduleTopics(vm.taskSelectedTopics(vm.taskEditor));
			vm.loadTaskCategoryTopics();
			vm.loadTaskListeningItems(true);
            loadTaskIeltsExercise(vm.taskEditor, defaultParts);
            if (typeof modal !== 'undefined' && modal.open) {
                var editor = vm.taskEditor;
                var editorModal = vm.taskEditorModal = modal.open({
                    animation: true, templateUrl: 'class_schedule_task_editor_modal.html', scope: $scope,
                    windowClass: 'class-management-modal-window class-task-editor-modal-window',
                    keyboard: false, backdrop: 'static'
                });
                if (editorModal.result && angular.isFunction(editorModal.result.then)) {
                    var clearEditor = function () {
                        if (vm.taskEditorModal === editorModal) {
                            vm.taskEditorModal = null;
                            if (vm.taskEditor === editor) { vm.taskEditor = null; vm.taskEditorIndex = -1; vm.refreshTaskExerciseVideo(); }
                        }
                    };
                    editorModal.result.then(clearEditor, clearEditor);
                }
            }
		};

        function loadTaskIeltsExercise(task, defaultParts) {
            var id = task.ieltsTestId, type = task.activityType;
            vm.assignableIeltsTests = [];
            vm.assignableIeltsTestsLoading = !!id && vm.isIeltsTask(task);
            if (!vm.assignableIeltsTestsLoading) { vm.refreshTaskExerciseVideo(); return; }
            function stillLoading() {
                return vm.assignableIeltsTestsLoading && vm.taskEditor === task && task.activityType === type && task.ieltsTestId === id;
            }
            function unavailable() {
                if (stillLoading()) { toastr.warning('Không tải được thông tin đề đã giao. Mở Chọn bài để chọn lại.'); }
            }
            return assignmentPicker.getSelected(type, id).then(function (test) {
                if (!stillLoading()) { return; }
                if (!test || String(test.id) !== String(id)) { unavailable(); return; }
                vm.assignableIeltsTests = [test];
                if (type === 'IELTS_WRITING' && defaultParts) { vm.selectAllTaskParts(); }
                vm.refreshTaskExerciseVideo();
            }, unavailable).finally(function () {
                if (stillLoading()) { vm.assignableIeltsTestsLoading = false; }
            });
        }

		vm.cancelScheduleTask = function () {
            if (vm.scheduleDaySaving || vm.taskExercisePickerOpen) { return; }
            var editorModal = vm.taskEditorModal;
            vm.taskEditorModal = null; vm.taskEditor = null; vm.taskEditorIndex = -1; vm.taskEditorError = '';
            vm.refreshTaskExerciseVideo();
            if (editorModal) { editorModal.close(); }
        };
        vm.taskDeadlineChanged = function () {
            if (!vm.taskEditor) { return; }
            if (vm.taskEditor.deadlineAutomatic) {
                vm.taskEditor.dueDateValue = vm.scheduleDay.defaultHomeworkDeadline
                    ? moment(vm.scheduleDay.defaultHomeworkDeadline, 'YYYY-MM-DDTHH:mm', true).toDate() : null;
                vm.taskEditor.legacyDateOnly = false;
            }
        };
        vm.taskDeadlineEdited = function () { if (vm.taskEditor) { vm.taskEditor.legacyDateOnly = false; } };
		vm.taskCategoryChanged = function () {
			var task = vm.taskEditor;
			if (!task) { return; }
			task.topicId = null;
			if (task.activityType === 'DAILY_VOCAB') {
				task.topicIds = [];
				task.topics = [];
				updateTaskVocabTitle(task);
			} else {
				task.sourceQuestionId = null;
				vm.scheduleListeningItems = [];
			}
			return vm.loadTaskCategoryTopics();
		};
		vm.taskTopicChanged = function () {
			if (!vm.taskEditor) { return; }
			vm.taskEditor.sourceQuestionId = null;
			vm.loadTaskListeningItems(false);
		};
		vm.loadTaskListeningItems = function (keepSelection) {
			var request = ++scheduleListeningItemsRequest;
			vm.scheduleListeningItems = [];
			if (!vm.taskEditor || vm.taskEditor.activityType !== 'DAILY_LISTENING' || !vm.taskEditor.topicId) {
				vm.scheduleListeningItemsLoading = false;
				if (keepSelection && vm.taskEditor && vm.taskEditor.activityType === 'DAILY_LISTENING'
                        && vm.taskEditor.sourceQuestionId && !vm.taskEditor.topicId) {
                    vm.scheduleListeningItems = [{id: vm.taskEditor.sourceQuestionId, question: vm.taskEditor.sourceQuestionTitle || '', direct: true}];
                } else if (!keepSelection && vm.taskEditor) { vm.taskEditor.sourceQuestionId = null; }
				return;
			}
			vm.scheduleListeningItemsLoading = true;
			service.getScheduleListeningItems(vm.taskEditor.topicId).then(function (items) {
				if (request !== scheduleListeningItemsRequest) { return; }
				vm.scheduleListeningItems = (angular.isArray(items) ? items : []).sort(function (a, b) {
					return String(a.question || '').localeCompare(String(b.question || ''), 'en', {numeric: true, sensitivity: 'base'});
				});
				vm.scheduleListeningItemsLoading = false;
			}, function () {
				if (request !== scheduleListeningItemsRequest) { return; }
				vm.scheduleListeningItemsLoading = false;
				toastr.error('Không tải được danh sách bài nghe/Track.', 'Lỗi');
			});
		};
		vm.taskActivityTypeChanged = function (browse) {
			if (!vm.taskEditor) { return; }
            vm.taskCategoryPickerOpen = false;
            vm.assignableIeltsTests = [];
            vm.assignableIeltsTestsLoading = false;
			vm.taskEditor.testFolderId = null; vm.taskEditor.ieltsTestTitle = ''; vm.taskEditor.sourceQuestionTitle = '';
            vm.taskEditor.topicIds = vm.taskEditor.activityType === 'DAILY_VOCAB'
                ? (vm.taskEditor.topicId == null ? [] : [vm.taskEditor.topicId]) : [];
            updateTaskVocabTitle(vm.taskEditor);
            vm.taskEditorError = '';
			vm.taskEditor.autoCompleteFromTopic = vm.taskEditor.activityType === 'DAILY_VOCAB'
				|| vm.taskEditor.activityType === 'DAILY_LISTENING';
			if (vm.taskEditor.activityType === 'COMPREHENSIVE') {
				vm.taskEditor.topicId = null; vm.taskEditor.categoryKey = null;
				vm.taskEditor.sourceQuestionId = null; vm.scheduleListeningItems = [];
				vm.taskEditor.ieltsTestId = null; vm.taskEditor.ieltsPart = 1;
				vm.taskEditor.ieltsParts = [1];
				vm.taskEditor.shuffleQuestions = true;
				vm.initializeComprehensiveAssignment(false);
                vm.taskEditor.comprehensiveQuestionLimit = null; vm.taskEditor.comprehensiveTimeLimitMinutes = null; vm.taskEditor.comprehensiveSections = [];
                if (vm.initializeComprehensiveTaskSettings) { vm.initializeComprehensiveTaskSettings(vm.taskEditor); }
			} else if (vm.isIeltsTask(vm.taskEditor)) {
				vm.taskEditor.topicId = null; vm.taskEditor.categoryKey = null;
				vm.taskEditor.sourceQuestionId = null; vm.scheduleListeningItems = [];
				vm.taskEditor.ieltsTestId = null; vm.taskEditor.ieltsPart = null;
				vm.selectAllTaskParts();
			} else {
				vm.taskEditor.ieltsTestId = null; vm.taskEditor.ieltsPart = null;
				vm.taskEditor.ieltsParts = null;
				if (vm.taskEditor.activityType !== 'DAILY_LISTENING') {
					vm.taskEditor.sourceQuestionId = null; vm.scheduleListeningItems = [];
				} else {
					vm.loadTaskListeningItems(false);
				}
			}
			vm.loadTaskCategoryTopics();
            vm.refreshTaskExerciseVideo();
			if (browse && (vm.isIeltsTask(vm.taskEditor) || vm.taskEditor.activityType === 'DAILY_LISTENING')) {
				vm.openTaskExercisePicker();
			}
		};

        vm.taskSelectedExerciseTitle = function () {
            var task = vm.taskEditor;
            if (!task) { return ''; }
            if (task.activityType === 'DAILY_LISTENING') {
                var item = vm.scheduleListeningItems.filter(function (file) { return String(file.id) === String(task.sourceQuestionId); })[0];
                return task.sourceQuestionTitle || (item && item.question) || '';
            }
            var test = vm.assignableIeltsTests.filter(function (file) { return String(file.id) === String(task.ieltsTestId); })[0];
            return task.ieltsTestTitle || (test && test.title) || '';
        };

        var taskExerciseVideoCache = {}, taskExerciseVideoTask = null, taskExerciseShufflePreference = false;
        function exerciseVideoMetadata(test) {
            if (!test) { return null; }
            var passage = (test.subQuestions || [])[0];
            if (passage && String(passage.videoUrl || '').trim()) { return true; }
            return angular.isArray(test.subQuestions) ? false : null;
        }
        vm.taskHasComprehensiveVideo = function (task) {
            if (!task || task.activityType !== 'COMPREHENSIVE' || !task.ieltsTestId) { return false; }
            var cached = taskExerciseVideoCache[String(task.ieltsTestId)];
            if (cached && cached.hasVideo != null) { return cached.hasVideo; }
            var test = vm.assignableIeltsTests.filter(function (item) { return String(item.id) === String(task.ieltsTestId); })[0];
            return exerciseVideoMetadata(test) === true;
        };
        vm.refreshTaskExerciseVideo = function () {
            var task = vm.taskEditor;
            if (task !== taskExerciseVideoTask) {
                taskExerciseVideoTask = task;
                taskExerciseShufflePreference = !!task && task.shuffleQuestions === true;
            } else if (task && !vm.taskExerciseVideo) {
                taskExerciseShufflePreference = task.shuffleQuestions === true;
            }
            vm.taskExerciseVideo = false; vm.taskExerciseVideoLoading = false; vm.taskExerciseVideoError = false;
            if (!task || task.activityType !== 'COMPREHENSIVE' || !task.ieltsTestId) { return; }
            var id = String(task.ieltsTestId);
            task.shuffleQuestions = taskExerciseShufflePreference;
            function stillSelected() {
                return vm.taskEditor === task && task.activityType === 'COMPREHENSIVE' && String(task.ieltsTestId) === id;
            }
            function applyVideo(hasVideo) {
                if (!stillSelected()) { return; }
                vm.taskExerciseVideo = hasVideo; vm.taskExerciseVideoLoading = false;
                task.shuffleQuestions = hasVideo ? false : taskExerciseShufflePreference;
            }
            var entry = taskExerciseVideoCache[id];
            if (entry && entry.hasVideo != null) { applyVideo(entry.hasVideo); return; }
            var test = vm.assignableIeltsTests.filter(function (item) { return String(item.id) === id; })[0];
            var metadata = exerciseVideoMetadata(test);
            if (metadata != null) { taskExerciseVideoCache[id] = {hasVideo: metadata}; applyVideo(metadata); return; }
            vm.taskExerciseVideoLoading = true;
            if (!entry || !entry.promise) {
                entry = taskExerciseVideoCache[id] = {};
                entry.promise = service.getAssignmentExerciseDetails(id).then(function (details) {
                    var hasVideo = exerciseVideoMetadata(details);
                    if (!details || String(details.id) !== id || hasVideo == null) { throw new Error('Incomplete exercise metadata'); }
                    entry.hasVideo = hasVideo;
                    return hasVideo;
                });
            }
            return entry.promise.then(applyVideo, function () {
                if (taskExerciseVideoCache[id] === entry) { delete taskExerciseVideoCache[id]; }
                if (stillSelected()) { vm.taskExerciseVideoLoading = false; vm.taskExerciseVideoError = true; }
            });
        };

        vm.openTaskExercisePicker = function () {
            var task = vm.taskEditor;
            if (!task || vm.taskExercisePickerOpen || vm.scheduleDaySaving || vm.homeworkCellSaving) { return; }
            vm.taskExercisePickerOpen = true;
            var type = task.activityType;
            assignmentPicker.open({activityType: type, topicId: task.topicId,
                selectedId: type === 'DAILY_LISTENING' ? task.sourceQuestionId : task.ieltsTestId}).then(function (selection) {
                if (vm.taskEditor !== task || task.activityType !== type) { return; }
                var test = selection.test;
                task.testFolderId = test.testFolder ? test.testFolder.id : null;
                if (type === 'DAILY_LISTENING') {
                    scheduleListeningItemsRequest++;
                    vm.scheduleListeningItemsLoading = false;
                    var topic = selection.topic;
                    task.topicId = topic ? topic.id : null; task.topicName = topic ? topic.name : '';
                    task.categoryId = topic ? topic.categoryId : null; task.categoryName = topic ? topic.categoryName : '';
                    task.categoryKey = topic ? (topic.categoryId == null ? 'uncategorized' : String(topic.categoryId)) : null;
                    task.sourceQuestionId = test.id; task.sourceQuestionTitle = test.title;
                    if (topic && !vm.scheduleTopics.some(function (item) { return String(item.id) === String(topic.id); })) { vm.scheduleTopics.push(topic); }
                    vm.scheduleListeningItems = [{id: test.id, question: test.title, direct: !topic && test.testFormat === 'DAILY_LISTENING'}];
                } else {
                    task.ieltsTestId = test.id; task.ieltsTestTitle = test.title;
                    vm.assignableIeltsTests = [test];
                    vm.assignableIeltsTestsLoading = false;
                    vm.selectAllTaskParts();
                }
                if (!(task.title || '').trim()) { task.title = test.title || ''; }
                if (vm.comprehensiveExerciseChanged) { vm.comprehensiveExerciseChanged(); }
                vm.refreshTaskExerciseVideo();
            }, angular.noop).finally(function () { vm.taskExercisePickerOpen = false; });
        };
		vm.isIeltsTask = function (task) {
			return !!task && (task.activityType === 'IELTS_READING' || task.activityType === 'IELTS_LISTENING'
				|| task.activityType === 'IELTS_WRITING' || task.activityType === 'COMPREHENSIVE');
		};
		vm.ieltsPartsForTask = function (task) {
			task = task || vm.taskEditor;
			if (task && task.activityType === 'COMPREHENSIVE') { return [1]; }
			if (task && task.activityType === 'IELTS_WRITING') {
				var test = vm.assignableIeltsTests.filter(function (item) { return String(item.id) === String(task.ieltsTestId); })[0];
				return test ? [1, 2].filter(function (part) { return part === 1 ? test.hasWritingTask1 : test.hasWritingTask2; }) : [1, 2];
			}
			return task && task.activityType === 'IELTS_LISTENING'
				? [1, 2, 3, 4] : [1, 2, 3];
		};
		vm.selectAllTaskParts = function () {
			if (vm.taskEditor) { vm.taskEditor.ieltsParts = vm.ieltsPartsForTask(); }
		};
		vm.taskIeltsPartsLabel = function (task) {
			var parts = angular.isArray(task.ieltsParts) ? task.ieltsParts : (task.ieltsPart != null ? [task.ieltsPart] : []);
			return (task.activityType === 'IELTS_WRITING' ? 'Task ' : 'Part ') + parts.slice().sort(function (a, b) { return a - b; }).join(', ');
		};
		vm.comprehensiveTaskTopics = function () {
			if (!vm.taskEditor || vm.taskEditor.topicSourceId == null || !vm.taskEditor.categoryKey) { return []; }
			return vm.scheduleTopics.filter(function (topic) {
				return topic && String(topic.userId) === String(vm.taskEditor.topicSourceId)
					&& (topic.categoryId == null ? 'uncategorized' : String(topic.categoryId)) === vm.taskEditor.categoryKey;
			});
		};
		vm.taskTopics = function () {
			return vm.taskCategoryTopics;
		};

		vm.taskStudentProgress = function (student) {
			var found = null;
			angular.forEach(vm.taskEditor.studentProgress, function (entry) {
				if (String(entry.studentUserId) === String(student.id)) { found = entry; }
			});
			if (!found) {
				found = {studentUserId: student.id, status: 'TODO', notes: ''}; vm.taskEditor.studentProgress.push(found);
			}
			return found;
		};

		function scheduleTaskPayload(task) {
			var progress = (task.studentProgress || []).map(function (entry) {
				return {studentUserId: entry.studentUserId, status: entry.automatic ? entry.manualStatus || 'TODO' : entry.status,
					notes: entry.notes || ''};
			}).filter(function (entry) { return entry.status !== 'TODO' || (entry.notes || '').trim(); });
			return {id: task.id || null, section: task.section, title: task.title, notes: task.notes || '',
				dueDate: task.deadlineAutomatic === true ? null : task.dueDate || null,
                dueTime: task.deadlineAutomatic === true ? null : task.dueTime || null,
                deadlineAutomatic: task.deadlineAutomatic == null ? null : task.deadlineAutomatic,
                status: task.status || 'TODO', topicId: task.topicId || null,
                topicIds: task.activityType === 'DAILY_VOCAB' ? vm.taskTopicIds(task) : null,
				sourceQuestionId: task.sourceQuestionId || null,
				ieltsTestId: task.ieltsTestId || null, ieltsPart: task.ieltsPart || null,
				ieltsParts: angular.isArray(task.ieltsParts) ? task.ieltsParts.slice() : null,
				activityType: task.activityType || 'DAILY_VOCAB',
				shuffleQuestions: task.activityType === 'COMPREHENSIVE' ? task.shuffleQuestions === true && !vm.taskHasComprehensiveVideo(task) : null,
                comprehensiveQuestionLimit: task.activityType === 'COMPREHENSIVE' ? task.comprehensiveQuestionLimit || null : null,
                comprehensiveTimeLimitMinutes: task.activityType === 'COMPREHENSIVE' && task.comprehensiveTimeLimitMinutes != null ? Number(task.comprehensiveTimeLimitMinutes) : null,
                comprehensiveSections: task.activityType === 'COMPREHENSIVE' && angular.isArray(task.comprehensiveSections) ? task.comprehensiveSections.map(function (section) {
                    return {key: section.key || null, number: Number(section.number), questionIds: (section.questionIds || []).slice(),
                        questionCount: section.questionCount, firstOrdinal: section.firstOrdinal, lastOrdinal: section.lastOrdinal,
                        durationMinutes: section.durationMinutes == null ? null : Number(section.durationMinutes)};
                }) : null,
				autoCompleteFromTopic: task.autoCompleteFromTopic !== false,
				requiredAttempts: Math.max(1, Number(task.requiredAttempts) || 1),
				studentProgress: progress};
		}

		vm.commitScheduleTask = function () {
			if (!vm.taskEditor || vm.scheduleDaySaving || vm.homeworkCellSaving || vm.taskExercisePickerOpen) { return; }
            if (vm.assignableIeltsTestsLoading || vm.taskExerciseVideoLoading || vm.taskExerciseVideoError) {
                toastr.warning('Hãy tải xong thông tin bài tập trước khi lưu task.'); return;
            }
            vm.taskEditorError = '';
			if (vm.validateComprehensiveTask) {
                var comprehensiveError = vm.validateComprehensiveTask(vm.taskEditor);
                if (comprehensiveError) { vm.taskEditorError = comprehensiveError; toastr.warning(comprehensiveError); return; }
            }
			var task = angular.copy(vm.taskEditor); task.title = (task.title || '').trim();
            task.topicIds = task.activityType === 'DAILY_VOCAB' ? vm.taskTopicIds(task) : [];
            if (task.activityType === 'DAILY_VOCAB') { task.topicId = task.topicIds[0] || null; }
            if (task.topicIds.length > 1 && !vm.multiTopicVocabEnabled()) {
                vm.taskEditorError = 'Backend hiện tại chưa hỗ trợ nhiều topic trong một task. Cần cập nhật backend trước khi lưu.';
                toastr.warning(vm.taskEditorError, 'Cần cập nhật backend'); return;
            }
            var directListening = task.activityType === 'DAILY_LISTENING' && !!task.sourceQuestionId && !task.topicId;
            if (directListening && !vm.directListeningAssignmentsEnabled()) {
                vm.taskEditorError = 'Backend hiện tại chưa hỗ trợ giao trực tiếp bài Daily Listening. Cần cập nhật backend trước khi lưu.';
                toastr.warning(vm.taskEditorError, 'Cần cập nhật backend'); return;
            }
            var selectedTopics = [];
            angular.forEach(task.topicIds, function (id) {
                var found = vm.scheduleTopics.filter(function (topic) { return String(topic.id) === String(id); })[0];
                if (found) { selectedTopics.push(found); }
            });
            if (selectedTopics.length !== task.topicIds.length) { toastr.warning('Có topic không còn tồn tại. Hãy chọn lại.'); return; }
            task.topics = selectedTopics.map(function (topic) { return {topicId: topic.id, topicName: topic.name,
                categoryId: topic.categoryId, categoryName: topic.categoryName}; });
            if (vm.taskHasComprehensiveVideo(task)) { task.shuffleQuestions = false; }
			if (!task.title || task.title.length > 200) { toastr.warning('Nhập tên task từ 1 đến 200 ký tự.'); return; }
			if ((task.topicId || directListening || vm.isIeltsTask(task)) && (!/^\d+$/.test(String(task.requiredAttempts)) || Number(task.requiredAttempts) < 1
					|| Number(task.requiredAttempts) > 100)) {
				toastr.warning('Số lần phải làm cần từ 1 đến 100.'); return;
			}
			if (task.activityType === 'COMPREHENSIVE') { task.topicId = null; delete task.testFolderId; }
			var availableParts = vm.ieltsPartsForTask(task);
			if (vm.isIeltsTask(task) && (!task.ieltsTestId || !angular.isArray(task.ieltsParts) || !task.ieltsParts.length
					|| task.ieltsParts.some(function (part) { return availableParts.indexOf(part) < 0; }))) {
				toastr.warning(task.activityType === 'COMPREHENSIVE'
					? 'Hãy chọn bài tập tổng hợp.'
					: 'Hãy chọn đề IELTS và ít nhất một ' + (task.activityType === 'IELTS_WRITING' ? 'Writing Task' : 'Part') + ' cần làm.'); return;
			}
			if (vm.isIeltsTask(task)) {
				task.ieltsParts.sort(function (a, b) { return a - b; });
				task.ieltsPart = task.ieltsParts[0];
			}
			if (task.activityType === 'DAILY_LISTENING' && task.topicId && !task.sourceQuestionId) {
				toastr.warning('Hãy chọn bài nghe/Track cụ thể trong Topic.'); return;
			}
			task.requiredAttempts = (task.topicId || directListening || vm.isIeltsTask(task)) ? Number(task.requiredAttempts) : 1;
			if (task.dueDateValue && !moment(task.dueDateValue).isValid()) { toastr.warning('Hạn hoàn thành không hợp lệ.'); return; }
            if (task.deadlineAutomatic && !vm.scheduleDay.defaultHomeworkDeadline) {
                toastr.warning('Chưa có giờ tan buổi kế tiếp. Hãy thiết lập lịch hoặc bỏ hạn tự động và nhập ngày giờ.'); return;
            }
			task.dueDate = !task.deadlineAutomatic && task.dueDateValue ? moment(task.dueDateValue).format('YYYY-MM-DD') : null;
            task.dueTime = !task.deadlineAutomatic && task.dueDateValue && !task.legacyDateOnly ? moment(task.dueDateValue).format('HH:mm') : null;
            var assigned = task.id && vm.scheduleDay.movedFromDate && vm.scheduleDay.movedFromDate < vm.scheduleDay.scheduleDate
                ? vm.scheduleDay.movedFromDate : vm.scheduleDay.scheduleDate;
			if (task.dueDate && task.dueDate < assigned) { toastr.warning('Hạn hoàn thành không được trước ngày giao bài.'); return; }
            task.resolvedDueDate = task.deadlineAutomatic ? vm.scheduleDay.defaultHomeworkDeadline.slice(0, 10) : task.dueDate;
            task.resolvedDueTime = task.deadlineAutomatic ? vm.scheduleDay.defaultHomeworkDeadline.slice(11, 16) : task.dueTime;
			var defaultStart = vm.scheduleDay.defaultTaskStart
				? moment(vm.scheduleDay.defaultTaskStart, 'YYYY-MM-DDTHH:mm', true) : null;
			task.resolvedStartDate = defaultStart && defaultStart.isValid()
				? defaultStart.format('YYYY-MM-DD') : vm.scheduleDay.scheduleDate;
			task.resolvedStartTime = defaultStart && defaultStart.isValid()
				? defaultStart.format('HH:mm') : null;
			var topic = null;
			angular.forEach(vm.scheduleTopics, function (item) { if (String(item.id) === String(task.topicId)) { topic = item; } });
			if (task.topicId != null && !topic) { toastr.warning('Topic không còn tồn tại. Hãy chọn lại.'); return; }
			task.topicName = topic ? topic.name : ''; task.categoryId = topic ? topic.categoryId : null;
			task.categoryName = topic ? topic.categoryName : '';
			var listeningItem = null;
			angular.forEach(vm.scheduleListeningItems, function (item) {
				if (String(item.id) === String(task.sourceQuestionId)) { listeningItem = item; }
			});
			if (task.sourceQuestionId != null && (!listeningItem || (directListening && listeningItem.direct !== true))) {
				toastr.warning('Bài nghe/Track không còn hợp lệ. Hãy chọn lại.'); return;
			}
			task.sourceQuestionTitle = listeningItem ? listeningItem.question : '';
			var ieltsTest = null;
			angular.forEach(vm.assignableIeltsTests, function (item) { if (String(item.id) === String(task.ieltsTestId)) { ieltsTest = item; } });
			if (vm.isIeltsTask(task) && !ieltsTest) { toastr.warning('Đề bài tập không còn tồn tại. Hãy chọn lại.'); return; }
			task.ieltsTestTitle = ieltsTest ? ieltsTest.title : '';
			task.studentProgress = scheduleTaskPayload(task).studentProgress;
			delete task.showProgress; delete task.dueDateValue; delete task.categoryKey; delete task.topicSourceId;
			delete task._confirmDelete; delete task.legacyDateOnly;
            Object.keys(task).forEach(function (key) { if (key.indexOf('_comprehensive') === 0) { delete task[key]; } });
            var addingTask = vm.taskEditorIndex < 0;
            var taskIndex = addingTask ? vm.scheduleDay.tasks.length : vm.taskEditorIndex;
            var previousTask = addingTask ? null : vm.scheduleDay.tasks[taskIndex];
            if (addingTask) { vm.scheduleDay.tasks.push(task); }
            else { vm.scheduleDay.tasks[taskIndex] = task; }
            vm.saveScheduleDay({allowTaskEditor: true,
                successMessage: addingTask ? 'Đã thêm và tự động lưu task.' : 'Đã cập nhật và tự động lưu task.',
                validateSaved: function (saved) {
                    if (task.activityType === 'COMPREHENSIVE') {
                        var comprehensiveSaved = task.id ? saved.tasks.filter(function (item) { return String(item.id) === String(task.id); })[0] : saved.tasks[taskIndex];
                        var expectedLimit = Number(task.comprehensiveQuestionLimit) || null;
                        var expectedDuration = task.comprehensiveTimeLimitMinutes == null ? 60 : Number(task.comprehensiveTimeLimitMinutes);
                        if (!comprehensiveSaved || comprehensiveSaved.activityType !== 'COMPREHENSIVE'
                                || String(comprehensiveSaved.ieltsTestId) !== String(task.ieltsTestId)
                                || (Number(comprehensiveSaved.comprehensiveQuestionLimit) || null) !== expectedLimit
                                || (comprehensiveSaved.comprehensiveTimeLimitMinutes == null ? 60 : Number(comprehensiveSaved.comprehensiveTimeLimitMinutes)) !== expectedDuration) {
                            return 'Backend chưa xác nhận đúng cách chia/thời gian bài Tổng hợp. Cần cập nhật backend hoặc tải lại kế hoạch trước khi lưu lại.';
                        }
                        if (expectedLimit) {
                            var expectedSections = task.comprehensiveSections || [], savedSections = comprehensiveSaved.comprehensiveSections || [];
                            if (expectedSections.length !== savedSections.length || expectedSections.some(function (section, index) {
                                var actual = savedSections[index];
                                return !actual || Number(actual.number) !== Number(section.number) || Number(actual.durationMinutes) !== Number(section.durationMinutes)
                                    || JSON.stringify((actual.questionIds || []).map(Number)) !== JSON.stringify((section.questionIds || []).map(Number));
                            })) { return 'Backend chưa xác nhận đúng các phần và thời gian đã chọn. Hãy tải lại kế hoạch để đối chiếu.'; }
                        }
                    }
                    if (directListening) {
                        var directSaved = task.id ? saved.tasks.filter(function (item) { return String(item.id) === String(task.id); })[0] : saved.tasks[taskIndex];
                        if (!directSaved || directSaved.activityType !== 'DAILY_LISTENING' || directSaved.topicId != null
                                || String(directSaved.sourceQuestionId) !== String(task.sourceQuestionId)
                                || Number(directSaved.requiredAttempts) !== Number(task.requiredAttempts)) {
                            return 'Backend chưa xác nhận đúng bài Daily Listening đã chọn. Hãy tải lại kế hoạch trước khi lưu lại.';
                        }
                    }
                    if (task.topicIds.length < 2) { return ''; }
                    var savedTask = task.id ? saved.tasks.filter(function (item) { return String(item.id) === String(task.id); })[0]
                        : saved.tasks[taskIndex];
                    return savedTask && JSON.stringify(vm.taskTopicIds(savedTask)) === JSON.stringify(task.topicIds)
                        ? '' : 'Backend chưa xác nhận đủ các topic đã chọn. Hãy tải lại kế hoạch trước khi lưu lại.';
                },
                onSuccess: function () { vm.cancelScheduleTask(); },
                onError: function () {
                    if (addingTask) { vm.scheduleDay.tasks.splice(taskIndex, 1); }
                    else { vm.scheduleDay.tasks[taskIndex] = previousTask; }
                    vm.taskEditorError = 'Chưa lưu được task. Các thông tin bạn nhập vẫn được giữ; hãy kiểm tra và thử lại.';
                }
            });
		};

		vm.removeScheduleTask = function (task) {
			if (vm.scheduleDaySaving || vm.homeworkCellSaving || vm.taskEditor) { return; }
			if (!task._confirmDelete) { task._confirmDelete = true; return; }
			var index = vm.scheduleDay.tasks.indexOf(task);
			if (index >= 0) {
				var removedTask = vm.scheduleDay.tasks.splice(index, 1)[0];
				vm.saveScheduleDay({
					successMessage: 'Đã xóa và tự động lưu task.',
					onError: function () { vm.scheduleDay.tasks.splice(Math.min(index, vm.scheduleDay.tasks.length), 0, removedTask); }
				});
			}
		};

		vm.taskStatusLabel = function (task) {
            if (task.section === 'HOMEWORK') {
                if (vm.scheduleStudentsLoading || vm.scheduleStudentsError || !vm.scheduleStudents.length) { return 'Chưa làm'; }
                var recorded = (task.studentProgress || []).filter(function (entry) { return entry.status !== 'UNRECORDED'
                    && vm.scheduleStudents.some(function (student) { return String(student.id) === String(entry.studentUserId); }); });
                return vm.taskIsDone(task) ? 'Đã hoàn thành' : recorded.length ? 'Chưa hoàn thành' : 'Chưa làm';
            }
			return task.status === 'DONE' ? 'Hoàn thành' : (task.status === 'IN_PROGRESS' ? 'Đang thực hiện' : 'Chưa làm');
		};
        vm.taskIsDone = function (task) {
            if (task.section !== 'HOMEWORK') { return task.status === 'DONE'; }
            return !vm.scheduleStudentsLoading && !vm.scheduleStudentsError && vm.scheduleStudents.length > 0
                && vm.scheduleStudents.every(function (student) { return (task.studentProgress || []).some(function (entry) {
                    return String(entry.studentUserId) === String(student.id) && entry.status === 'DONE';
                }); });
        };
        function taskDeadline(task) {
            var date = task.resolvedDueDate || task.dueDate, time = task.resolvedDueTime || task.dueTime;
            if (!date) { return null; }
            return time ? moment(date + 'T' + time, 'YYYY-MM-DDTHH:mm', true) : moment(date, 'YYYY-MM-DD', true).endOf('day');
        }
		vm.taskOverdue = function (task) { var due = taskDeadline(task); return !vm.taskIsDone(task) && !!due && due.isBefore(moment()); };
		vm.taskDueLabel = function (task) { var due = taskDeadline(task); return due ? due.format('DD/MM/YYYY HH:mm') + (!task.resolvedDueTime && !task.dueTime ? ' (hết ngày)' : '') : ''; };
		vm.taskStartLabel = function (task) {
			var fallback = vm.scheduleDay && vm.scheduleDay.defaultTaskStart
				? moment(vm.scheduleDay.defaultTaskStart, 'YYYY-MM-DDTHH:mm', true) : null;
			var date = task.resolvedStartDate || (fallback && fallback.isValid() ? fallback.format('YYYY-MM-DD') : null);
			var time = task.resolvedStartTime || (fallback && fallback.isValid() ? fallback.format('HH:mm') : null);
			return date ? moment(date + 'T' + (time || '00:00'), 'YYYY-MM-DDTHH:mm', true).format('DD/MM/YYYY HH:mm') : '';
		};
		vm.taskCompletion = function (task) {
			if (vm.scheduleStudentsLoading || vm.scheduleStudentsError) { return 'Chưa tải được tiến độ lớp'; }
			var done = {};
			angular.forEach(task.studentProgress || [], function (entry) { if (entry.status === 'DONE') { done[String(entry.studentUserId)] = true; } });
			var count = vm.scheduleStudents.filter(function (student) { return done[String(student.id)]; }).length;
			return count + '/' + vm.scheduleStudents.length + ' học sinh đã làm';
		};

        vm.classTypeLabel = function (item) {
            return item && item.parentId ? 'đội' : 'lớp';
        };

        vm.openEditor = function (item, parentId) {
            if (item && item.id) {
				if (item.canEdit !== true) {
					toastr.warning('Bạn không được sửa ' + vm.classTypeLabel(item) + ' này.', 'Thông báo');
					return;
				}
                service.getOne(item.id).then(function (data) {
					var object = data || {};
					if (object.canEdit !== true) {
						toastr.warning('Bạn không được sửa ' + vm.classTypeLabel(object) + ' này.', 'Thông báo');
						return;
					}
					vm.loadTeachers(object.parentId, false, object.id).then(function () {
						if (!vm.candidatesError) { vm.showEditor(object); }
					});
                });
                return;
            }
			var parent = parentId ? vm.findClass(parentId) : null;
			if (parentId && (!parent || parent.canAddChild !== true)) {
				toastr.warning('Bạn không được thêm đội vào lớp này.', 'Thông báo');
				return;
			}
			if (parent && vm.schoolId === 2 && parent.parentId) {
				toastr.warning('Chỉ có thể tạo đội trực thuộc lớp.', 'Thông báo');
				return;
			}
			if (!parentId && !vm.canCreateRootClass()) {
				toastr.warning('Bạn không được tạo lớp.', 'Thông báo');
				return;
			}
            var newObject = {
                isNew: true,
                parentId: parentId || null,
				schoolId: parent ? parent.schoolId : vm.schoolId,
                teacherIds: []
            };
			vm.loadTeachers(newObject.parentId, false, newObject.id).then(function () {
				if (!vm.candidatesError) { vm.showEditor(newObject); }
			});
        };

        vm.showEditor = function (object) {
            vm.enrolmentClass = angular.copy(object || {});
            vm.enrolmentClass.isNew = !vm.enrolmentClass.id;
            if (vm.schoolId === 2) {
                vm.enrolmentClass.staffClass = vm.enrolmentClass.staffClass === true;
            }
            vm.enrolmentClass.teacherIds = vm.enrolmentClass.teacherIds || [];
            vm.enrolmentClass.primaryTeacherId = vm.enrolmentClass.primaryTeacherId || null;
            vm.enrolmentClass.deputyTeacherIds = angular.isArray(vm.enrolmentClass.deputyTeacherIds)
                ? vm.enrolmentClass.deputyTeacherIds : vm.enrolmentClass.teacherIds.slice();
            vm.primaryChanged();
			vm.originalParentId = vm.enrolmentClass.parentId || null;
            vm.modalInstance = modal.open({
                animation: true,
                templateUrl: 'edit_object_modal.html',
                scope: $scope,
                size: 'lg',
                windowClass: 'class-management-modal-window'
            });
        };

        vm.availableParents = function () {
			var hasTeams = vm.schoolId === 2 && vm.enrolmentClass.id && (Number(vm.enrolmentClass.childCount) > 0 || vm.allClasses.some(function (item) {
				return sameTeamId(item.parentId, vm.enrolmentClass.id);
			}));
			var candidates = vm.allClasses.filter(function (item) {
				return item.canAddChild === true || sameTeamId(item.id, vm.originalParentId);
			});
            var forbidden = {};
            if (vm.enrolmentClass.id) { forbidden[vm.enrolmentClass.id] = true; }
            var changed = true;
            while (changed) {
                changed = false;
			angular.forEach(vm.allClasses, function (item) {
                if (item.parentId && forbidden[item.parentId] && !forbidden[item.id]) {
                        forbidden[item.id] = true;
                        changed = true;
                    }
                });
            }
			return candidates.filter(function (item) {
				if (forbidden[item.id]) { return false; }
				// Keep existing relationships editable without creating another level in church classes.
				return vm.schoolId !== 2 || sameTeamId(item.id, vm.originalParentId) || (!item.parentId && !hasTeams);
			});
        };

        vm.saveObject = function () {
            if (!vm.canAccessList() || Number(vm.enrolmentClass.schoolId) !== vm.schoolId) {
                toastr.warning('Lớp hoặc đội không thuộc danh sách hiện tại.', 'Thông báo');
                return;
            }
            if (vm.saving || vm.candidatesLoading || vm.candidatesError) { return; }
            if (!vm.enrolmentClass.name || !vm.enrolmentClass.name.trim()) {
                toastr.warning('Bạn chưa nhập tên ' + vm.classTypeLabel(vm.enrolmentClass) + '.', 'Thông báo');
                return;
            }
            if (vm.schoolId === 2 && vm.enrolmentClass.parentId && !vm.availableParents().some(function (item) {
                return sameTeamId(item.id, vm.enrolmentClass.parentId);
            })) {
                toastr.warning('Đội chỉ được thuộc một lớp. Hãy kiểm tra lại lớp đã chọn.', 'Thông báo');
                return;
            }
            vm.primaryChanged();
            var assignedIds = vm.enrolmentClass.deputyTeacherIds.slice();
            if (vm.enrolmentClass.primaryTeacherId != null) {
                assignedIds.push(vm.enrolmentClass.primaryTeacherId);
            }
            var allowedIds = {};
            angular.forEach(vm.teacherCandidates, function (candidate) { allowedIds[candidate.id] = true; });
            if (assignedIds.some(function (id) { return !allowedIds[id]; })) {
                toastr.warning('Có người phụ trách không còn thuộc danh sách được phép. Hãy chọn lại.', 'Thông báo');
                return;
            }
            vm.enrolmentClass.teacherIds = assignedIds;
            vm.saving = true;
            service.saveObject(vm.enrolmentClass).then(function (saved) {
                vm.saving = false;
                if (saved !== true) {
                    toastr.error('Không thể lưu. Hãy kiểm tra lớp và người phụ trách đã chọn.', 'Lỗi');
                    return;
                }
                toastr.success('Đã lưu ' + vm.classTypeLabel(vm.enrolmentClass) + '.', 'Thông báo');
                if (vm.modalInstance) {
                    vm.modalInstance.close();
                }
                vm.load();
            }, function () {
                vm.saving = false;
                toastr.error('Có lỗi khi lưu ' + vm.classTypeLabel(vm.enrolmentClass) + '.', 'Lỗi');
            });
        };

        vm.confirmDelete = function (item) {
			if (!item || item.canEdit !== true) {
				toastr.warning('Bạn không được xóa ' + vm.classTypeLabel(item) + ' này.', 'Thông báo');
				return;
			}
            vm.enrolmentClassToDelete = item;
            var confirmModal = modal.open({
                animation: true,
                templateUrl: 'confirm_delete_modal.html',
                scope: $scope,
                size: 'md',
                windowClass: 'class-management-modal-window'
            });
            confirmModal.result.then(function (answer) {
                if (answer !== 'yes') {
                    return;
                }
                service.deleteObject(item.id).then(function (deleted) {
                    if (deleted !== true) {
                        toastr.warning('Không thể xóa ' + vm.classTypeLabel(item) + ' đang có đội hoặc học sinh.', 'Thông báo');
                        return;
                    }
                    toastr.success('Đã xóa ' + vm.classTypeLabel(item) + '.', 'Thông báo');
                    vm.load();
                });
            });
        };

        $scope.$watchGroup(['settings.permissionsLoaded', 'settings.isViewer', 'settings.isAdmin',
            'settings.isEducationManagerment', 'settings.isStudentManagerment', 'settings.isStaff'], function () {
            vm.load();
        });
    }
})();
