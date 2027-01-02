/**
 * Created by nguyen the dat on 23/4/2018.
 */
(function () {
    'use strict';

    angular.module('Hrm.Question').controller('IELTSCreateReadingTestController', IELTSCreateReadingTestController);

    IELTSCreateReadingTestController.$inject = [
        '$rootScope',
        '$scope',
        'toastr',
        '$timeout',
        'settings',
        'Utilities',
        '$uibModal',
        'QuestionService',
        '$location',
        '$stateParams',
        '$window',
        'blockUI',
        '$sce',
        '$cookies',
        'ComprehensiveVideo',
        'ComprehensiveListening',
        'ComprehensiveFolders',
        '$q',
        'TestWordExport',
        'uiTinymceService',
        'ComprehensiveFindMistakes'
        // 'dndLists'
        // 'ngSanitize',
        
    ];

    function IELTSCreateReadingTestController($rootScope, $scope, toastr, $timeout, settings, utils, modal, service, $location,$stateParams,$window,blockUI,$sce,$cookies,video,listening,folders,$q,wordExport,editorService,mistakes) {
        $scope.$on('$viewContentLoaded', function () {
            // initialize core components
            App.initAjax();
        });

        // set sidebar closed and body solid layout mode
        $rootScope.settings.layout.pageContentWhite = true;
        $rootScope.settings.layout.pageBodySolid = false;
        $rootScope.settings.layout.pageSidebarClosed = false;

        var vm = this;

        function flushBuilderEditors() {
            try {
                editorService.flush();
                return true;
            } catch (editorError) {
                toastr.error('Chưa đọc được nội dung đang chỉnh sửa. Hãy giữ trang và thử lại thao tác.', 'Chưa thể tiếp tục');
                return false;
            }
        }

        vm.isComprehensiveMode = /\/create_comprehensive_test(?:\/|$)/i.test($location.path());
        vm.isWritingMode = /\/create_ielts_writing_test(?:\/|$)/i.test($location.path());
        vm.isListeningMode = !vm.isComprehensiveMode && !vm.isWritingMode && /\/create_ielts_listening_test(?:\/|$)/i.test($location.path());
        vm.isFlexibleMode = vm.isComprehensiveMode || vm.isWritingMode;
        vm.folderTestMode = vm.isComprehensiveMode ? 'COMPREHENSIVE' : (vm.isWritingMode ? 'WRITING' : (vm.isListeningMode ? 'LISTENING' : 'READING'));
        vm.comprehensiveContentMode = 'TEXT';
        vm.builderVideoApi = {};
        vm.videoDuration = 0;
        vm.formatVideoTime = video.formatTime;
        vm.isVideoBuilder = function () {
            var passage = (((vm.ieltsReadingTest || {}).subQuestions || [])[0]) || {};
            return vm.isComprehensiveMode && (vm.comprehensiveContentMode === 'VIDEO' || !!passage.videoUrl);
        };
        vm.setComprehensiveContentMode = function (mode) {
            if ((mode === 'VIDEO') === vm.isVideoBuilder()) { return; }
            var passage = (vm.ieltsReadingTest.subQuestions || [])[0];
            vm.comprehensiveContentMode = mode;
            if (mode === 'TEXT') { vm.savedBuilderVideoLink = passage.videoUrl; passage.videoUrl = null; }
            else { passage.videoUrl = vm.savedBuilderVideoLink || passage.videoUrl || ''; passage.type = 1; }
            vm.videoDuration = 0;
            vm.changeInTheProcessOfCreatingReadingTest();
            vm.refreshBuilderValidation();
        };
        vm.updateBuilderVideoLink = function () {
            vm.builderVideoSeconds = vm.videoDuration = 0;
            vm.changeInTheProcessOfCreatingReadingTest();
            vm.refreshBuilderValidation();
        };
        vm.builderVideoProgress = function (seconds, duration) {
            vm.builderVideoSeconds = seconds;
            if (duration > 0 && vm.videoDuration !== duration) { vm.videoDuration = duration; vm.refreshBuilderValidation(); }
        };
        vm.videoTimeInput = function (item) {
            if (item.videoAnswerSeconds == null) { item.videoAnswerSeconds = 20; }
            if (!angular.isDefined(item._videoTimeText) && item.videoTimeSeconds != null) {
                item._videoTimeText = video.formatTime(item.videoTimeSeconds);
            }
            return item._videoTimeText || '';
        };
        vm.updateVideoTime = function (item) {
            var value = String(item._videoTimeText || '').trim();
            item.videoTimeSeconds = video.parseTime(value);
            item._videoTimeError = value && item.videoTimeSeconds === null ? 'Nhập phút:giây, ví dụ 01:30 (giây từ 00 đến 59).' : '';
            vm.changeInTheProcessOfCreatingReadingTest();
            vm.refreshBuilderValidation();
        };
        vm.useCurrentVideoTime = function (item) {
            item._videoTimeText = video.formatTime(vm.builderVideoSeconds);
            vm.updateVideoTime(item);
        };
        vm.previewVideoTime = function (item) {
            if (item.videoTimeSeconds == null || !vm.builderVideoApi.ready) { return; }
            vm.builderVideoApi.seek(item.videoTimeSeconds);
            vm.builderVideoApi.play();
        };
        vm.addVideoQuestion = function () {
            var passage = vm.ieltsReadingTest.subQuestions[0], nextNumber = 1;
            getPartQuestions(0).forEach(function (entry) { nextNumber = Math.max(nextNumber, Number(entry.question.ordinalNumber) + 1); });
            var question = {question: '', ordinalNumber: nextNumber, questionType: {id: 19, code: 'IELTSRTQ'},
                subQuestions: [], questionAnswers: [], videoTimeSeconds: Math.floor(vm.builderVideoSeconds || 0)};
            for (var answerIndex = 0; answerIndex < 4; answerIndex++) {
                question.questionAnswers.push({answer: {answer: ''}, ordinalNumberQuestionAnswer: answerIndex + 1, correct: answerIndex === 0});
            }
            passage.subQuestions.push({type: 1, ordinalNumber: passage.subQuestions.length + 1, question: '<p>Xem video và chọn đáp án đúng.</p>',
                questionType: {id: 18, code: 'IELTSRTQ', name: 'IELTS Reading Test Package'}, isHaveChildren: true, subQuestions: [question]});
            vm.createPackage = true;
            vm.changeInTheProcessOfCreatingReadingTest();
            vm.refreshBuilderValidation();
        };
        vm.testModeName = vm.isComprehensiveMode ? 'Tổng hợp' : (vm.isWritingMode ? 'Writing' : (vm.isListeningMode ? 'Listening' : 'Reading'));
        vm.testModeIcon = vm.isComprehensiveMode ? 'fa-list-alt' : (vm.isWritingMode ? 'fa-pencil' : (vm.isListeningMode ? 'fa-headphones' : 'fa-book'));

        var userCookie = $cookies.get('education.user');
        var hasBuilderAccess = false;
        try {
            vm.currentUser = userCookie ? JSON.parse(userCookie) : {};
        } catch (ignoreInvalidUserCookie) {
            vm.currentUser = {};
        }

        angular.forEach(vm.currentUser.roles || [], function (role) {
            if (role && role.name === 'ROLE_ADMIN') {
                hasBuilderAccess = true;
                settings.isAdmin = true;
            }
        });

        if (!hasBuilderAccess) {
            $location.path(vm.isComprehensiveMode ? '/comprehensive_tests' :
                (vm.isWritingMode ? '/ielts_writing_tests' : (vm.isListeningMode ? '/ielts_listening_tests' : '/ielts_reading_tests')));
            return;
        }

        window.addEventListener('beforeunload', function (e) {
            // Cancel the event
            e.preventDefault(); // If you prevent default behavior in Mozilla Firefox prompt will always be shown
            // Chrome requires returnValue to be set
            e.returnValue = '';
        });

        vm.question = {};
        vm.questions = [];
        vm.selectedQuestions = [];
        vm.pageIndex = 1;
        vm.pageSize = 10000;
        vm.searchDto = {};
        // vm.searchDto.userId = vm.currentUser.id;
        vm.answer = null;
        vm.answers = [];

        vm.type = {id: 1, name: "Multiple Choices", notice: "T/F/NG or Y/N/NG is also multiple choice question"};
        vm.types = [
            {id: 1, name: "Multiple Choices", notice: "T/F/NG or Y/N/NG is also multiple choice question"},
            {id: 4, name: "Matching Heading", notice: "Drag and Drop"},
            {id: 5, name: "Multiple Choices - Multiple Answers", notice: "T/F/NG or Y/N/NG is also multiple choice question"},
            {id: 6, name: "Multiple Choices - Two column", notice: "Display two questions side by side; select this manually only when the original layout needs two columns"},
            {id: 7, name: "Multiple Answers - Legacy", notice: "Legacy data only; new Reading and Listening tests use Multiple Choices - Multiple Answers"},
            {id: 8, name: "Matching Heading - Listening", notice: "Drop box (temp)"},
            {id: 9, name: "MAPS - Listening", notice: "..."},
            {id: 10, name: "TABLE AND LIST", notice: "Use one shared A–Z list; its title can be edited for each package"},
            {id: 11, name: "Filling Gaps New (One Editor)", notice: "Write all questions in one editor; each }{SPACE}{ becomes the next numbered answer"},
            {id: 12, name: "MATCHING INFORMATION", notice: "Same creation and test layout as Table and List"},
            {id: 13, name: "COMPLETE LIST OF WORDS", notice: "One editor with ordered correct words followed by distractors; students drag a shuffled word list into the gaps"},
            {id: 14, name: "Complete each sentence with the correct ending", notice: "Use one shared A–Z list of endings; students drag each ending into the blank after a sentence"},
            {id: 15, name: "LISTENING - TWO-COLUMN DRAG & DROP", notice: "Left column contains the questions and drop zones; right column contains the shared answer bank"},
            {id: 16, name: "Writing Task 1", notice: "Nhập đề bài ở cột Văn bản; bài viết trên 150 từ được tính là đạt"},
            {id: 17, name: "Writing Task 2", notice: "Nhập đề bài ở cột Văn bản; bài viết trên 250 từ được tính là đạt"},
            {id: 18, name: "Daily Listening", notice: "Nhập link audio và transcript; hệ thống tự tạo ô trống và đáp án"},
            {id: 19, name: "Tìm và sửa lỗi (Find Mistakes)", notice: "Chọn một từ hoặc cụm từ rồi nhập cách sửa, lần lượt cho từng lỗi"},
            {id: 2, name: "Filling Gaps — Legacy", notice: "Dữ liệu hệ thống cũ — không dùng cho bài test mới", legacy: true},
            {id: 3, name: "Filling Gaps Enter — Legacy", notice: "Dữ liệu hệ thống cũ — không dùng cho bài test mới", legacy: true}
        ];
        vm.questionPackageTypes = vm.types.filter(function (type) {
            if (vm.isWritingMode) { return Number(type.id) === 16 || Number(type.id) === 17; }
            return Number(type.id) !== 7 && Number(type.id) !== 18 && Number(type.id) !== 19 &&
                (vm.isListeningMode || Number(type.id) !== 15) &&
                (vm.isComprehensiveMode || (Number(type.id) !== 16 && Number(type.id) !== 17));
        });
        vm.passageTypes = vm.types.filter(function (type) {
            return Number(type.id) <= 9 && Number(type.id) !== 7;
        });

        vm.matchingOptionLabel = function (index) {
            index = parseInt(index, 10);
            if (isNaN(index) || index < 0) {
                return '';
            }
            var label = '';
            do {
                label = String.fromCharCode(65 + (index % 26)) + label;
                index = Math.floor(index / 26) - 1;
            } while (index >= 0);
            return label;
        };

        vm.status = {id: 1, name: "Chưa thuộc"};
        vm.statuses = [
            {id: 1, name: "Chưa thuộc"},
            {id: 2, name: "Thuộc"},
            {id: 3, name: "Tất cả"}
            // {id: 3, name:"Tất cả"}
        ];


        vm.searchDto.upper = 100;
        vm.searchDto.lower = 0;
        vm.searchDto.type = 100;
        vm.searchDto.pageSize = 10;
        vm.searchDto.pageIndex = 1;
        vm.currentPosition = 0;
        vm.currentCard = {};

        vm.ieltsWritingTests = [];

        vm.ieltsReadingTests = [];
        vm.learningProgressByTestId = {};

        vm.refreshLearningProgress = function () {
            var progressByTestId = {};
            var userId = String(vm.currentUser.id || '');
            var prefix = 'ieltsReadingInProgress:' + userId;
            try {
                for (var storageIndex = 0; storageIndex < $window.localStorage.length; storageIndex++) {
                    var storageKey = $window.localStorage.key(storageIndex);
                    if (!storageKey || (storageKey !== prefix && storageKey.indexOf(prefix + ':') !== 0)) {
                        continue;
                    }
                    var draft = JSON.parse($window.localStorage.getItem(storageKey));
                    if (!draft || !draft.testId || String(draft.userId) !== userId || draft.sessionMode !== 'STUDY' || draft.assignmentSession) {
                        continue;
                    }
                    var isListeningDraft = draft.isListening === true || draft.testMode === 'LISTENING';
                    if ((draft.testMode === 'COMPREHENSIVE') !== vm.isComprehensiveMode ||
                        (draft.testMode === 'WRITING') !== vm.isWritingMode ||
                        isListeningDraft !== vm.isListeningMode) {
                        continue;
                    }
                    var mapKey = String(draft.testId);
                    var savedAt = new Date(draft.savedAt || 0).getTime() || 0;
                    if (!progressByTestId[mapKey] || savedAt > progressByTestId[mapKey].savedAtValue) {
                        draft.savedAtValue = savedAt;
                        progressByTestId[mapKey] = draft;
                    }
                }
            } catch (ignoreLearningProgressStorageError) {
                progressByTestId = {};
            }
            vm.learningProgressByTestId = progressByTestId;
        };

        vm.getLearningProgress = function (testId) {
            return vm.learningProgressByTestId[String(testId)] || null;
        };

        vm.formatLearningDuration = function (seconds) {
            var totalMinutes = Math.floor(Math.max(0, Number(seconds) || 0) / 60);
            if (totalMinutes < 60) { return totalMinutes + ' phút'; }
            return Math.floor(totalMinutes / 60) + ' giờ ' + (totalMinutes % 60) + ' phút';
        };

        vm.testCatalogUrl = function (item) {
            var route = vm.isComprehensiveMode ? 'comprehensive_test/' :
                (vm.isWritingMode ? 'ielts_writing_actual_test/' : (vm.isListeningMode ? 'ielts_listening_actual_test/' : 'ielts_reading_actual_test/'));
            return route + item.id + '?preview=1';
        };

        vm.seriousTestCatalogUrl = function (item) {
            var route = vm.isComprehensiveMode ? 'comprehensive_test/' :
                (vm.isWritingMode ? 'ielts_writing_actual_test/' : (vm.isListeningMode ? 'ielts_listening_actual_test/' : 'ielts_reading_actual_test/'));
            return route + item.id + '?sessionMode=SERIOUS&startFresh=1';
        };

        function refreshLearningProgressOnFocus() {
            $scope.$evalAsync(vm.refreshLearningProgress);
        }

        $window.addEventListener('focus', refreshLearningProgressOnFocus);
        $window.addEventListener('storage', refreshLearningProgressOnFocus);
        $scope.$on('$destroy', function () {
            $window.removeEventListener('focus', refreshLearningProgressOnFocus);
            $window.removeEventListener('storage', refreshLearningProgressOnFocus);
        });
        vm.refreshLearningProgress();

        function createListeningPartFour() {
            return {
                question: '',
                questionType: {
                    code: 'IELTSRTP4',
                    id: 15,
                    name: 'IELTS Listening Test Part 4'
                },
                ordinalNumber: 4,
                subQuestions: []
            };
        }

        function ensureListeningBuilderParts(test) {
            if (!test || !angular.isArray(test.subQuestions)) {
                return test;
            }
            if (!vm.isListeningMode) {
                angular.forEach(test.subQuestions, function (part) {
                    angular.forEach((part && part.subQuestions) || [], function (questionPackage) {
                        ensureMultipleAnswerPackage(questionPackage, true);
                    });
                });
                return test;
            }
            if (test.subQuestions.length < 4) {
                var partFour = createListeningPartFour();
                var partThree = test.subQuestions[2];
                if (partThree && angular.isArray(partThree.subQuestions)) {
                    var partThreePackages = [];
                    angular.forEach(partThree.subQuestions, function (questionPackage) {
                        var questions = (questionPackage && questionPackage.subQuestions) || [];
                        var belongsToPartFour = questions.length && questions.every(function (question) {
                            return Number(question.ordinalNumber) >= 31;
                        });
                        if (belongsToPartFour) {
                            partFour.subQuestions.push(questionPackage);
                        } else {
                            partThreePackages.push(questionPackage);
                        }
                    });
                    partThree.subQuestions = partThreePackages;
                }
                test.subQuestions.push(partFour);
            }
            test.subQuestions = test.subQuestions.slice(0, 4);
            angular.forEach(test.subQuestions, function (part, partIndex) {
                part.ordinalNumber = partIndex + 1;
                part.subQuestions = part.subQuestions || [];
                angular.forEach(part.subQuestions, function (questionPackage, packageIndex) {
                    questionPackage.ordinalNumber = packageIndex + 1;
                    ensureMultipleAnswerPackage(questionPackage, true);
                });
            });
            return test;
        }

        function ensureComprehensiveBuilder(test) {
            if (!vm.isFlexibleMode || !test) { return test; }
            test.testFormat = vm.isWritingMode ? 'WRITING' : 'COMPREHENSIVE';
            test.pronounce = null;
            test.subQuestions = test.subQuestions || [];
            var partTypes = [13, 14, 15];
            while (test.subQuestions.length < 3) {
                var partIndex = test.subQuestions.length;
                test.subQuestions.push({
                    question: '',
                    questionType: {id: partTypes[partIndex], code: 'IELTSRTP' + (partIndex + 1), name: 'Question list'},
                    ordinalNumber: partIndex + 1,
                    subQuestions: []
                });
            }
            // Passage type 6 is the existing candidate-layout flag for a
            // question-only test. Other values keep the Reading-style split.
            // Preserve saved choices and show the text by default for new tests.
            if (!angular.isDefined(test.subQuestions[0].type) || test.subQuestions[0].type === null) {
                test.subQuestions[0].type = 1;
            }
            test.subQuestions[0].question = test.subQuestions[0].question || '';
            var containsWritingTask = false;
            angular.forEach(test.subQuestions, function (part) {
                var nextQuestionNumber = 1;
                var listeningConverted = false;
                angular.forEach((part && part.subQuestions) || [], function (questionPackage) {
                    listeningConverted = listeningConverted || (Number(questionPackage.type) === 18 && !listening.isRuntime(questionPackage));
                    ensureDailyListeningPackage(questionPackage, nextQuestionNumber);
                    containsWritingTask = containsWritingTask || Number(questionPackage.type) === 16 || Number(questionPackage.type) === 17;
                    ensureWritingTaskPackage(questionPackage, nextQuestionNumber);
                    ensureMultipleAnswerPackage(questionPackage, true);
                    angular.forEach(questionPackage.subQuestions || [], function (question) {
                        nextQuestionNumber = Math.max(nextQuestionNumber, (parseInt(question.ordinalNumber, 10) || 0) + 1);
                    });
                });
                if (listeningConverted) {
                    nextQuestionNumber = 1;
                    angular.forEach(part.subQuestions || [], function (pack) {
                        angular.forEach(pack.subQuestions || [], function (question) { question.ordinalNumber = nextQuestionNumber++; });
                    });
                }
            });
            if (containsWritingTask) { test.subQuestions[0].type = 1; }
            return test;
        }

        function ensureWritingTaskPackage(questionPackage, fallbackOrdinalNumber) {
            var writingTaskType = questionPackage ? Number(questionPackage.type) : 0;
            if (writingTaskType !== 16 && writingTaskType !== 17) {
                return;
            }

            if (!plainText(questionPackage.question) || /^Writing Task [12]$/i.test(plainText(questionPackage.question))
                    || /Question\s*\?\s*to\s*\?/i.test(plainText(questionPackage.question))) {
                questionPackage.question = '<h3>' + (writingTaskType === 17 ? 'Writing Task 2' : 'Writing Task 1') + '</h3><p>Nhập đề bài tại đây.</p>';
            }
            questionPackage.isHaveChildren = true;
            questionPackage.subQuestions = questionPackage.subQuestions || [];

            var question = questionPackage.subQuestions[0] || {};
            question.question = questionPackage.question + ' response';
            question.questionType = question.questionType || {
                code: 'IELTSRTQ',
                id: 19,
                name: 'IELTS Reading Test Question'
            };
            question.ordinalNumber = parseInt(question.ordinalNumber, 10) || parseInt(fallbackOrdinalNumber, 10) || 1;
            question.subQuestions = [];
            question.questionAnswers = question.questionAnswers || [];

            var answer = question.questionAnswers[0] || {};
            answer.answer = answer.answer || {};
            answer.answer.answer = writingTaskType === 17 ? 'WRITING_TASK_2_RESPONSE' : 'WRITING_TASK_1_RESPONSE';
            answer.question = question.id ? {id: question.id} : (answer.question || {});
            answer.ordinalNumberQuestionAnswer = 1;
            answer.correct = true;
            question.questionAnswers = [answer];
            questionPackage.subQuestions = [question];
        }

        function ensureDailyListeningPackage(pack, fallbackOrdinalNumber) {
            if (!pack || Number(pack.type) !== 18) { return; }
            if (!plainText(pack.question) || /Question\s*\?\s*to\s*\?/i.test(plainText(pack.question))) { pack.question = 'Daily Listening'; }
            var question = (pack.subQuestions || [])[0] || {};
            question.question = 'Daily Listening';
            question.questionType = question.questionType || {id: 19, code: 'IELTSRTQ'};
            question.ordinalNumber = parseInt(question.ordinalNumber, 10) || fallbackOrdinalNumber || 1;
            question.subQuestions = [];
            var answer = (question.questionAnswers || [])[0] || {};
            answer.answer = answer.answer || {};
            answer.answer.answer = listening.responseMarker;
            answer.correct = true;
            answer.ordinalNumberQuestionAnswer = 1;
            answer.question = question.id ? {id: question.id} : {};
            question.questionAnswers = [answer];
            pack.subQuestions = [question];
            pack.isHaveChildren = true;
            pack.description = JSON.stringify({runtimeGaps: true});
        }

        vm.isComprehensivePassageVisible = function () {
            var passage = (((vm.ieltsReadingTest || {}).subQuestions || [])[0]) || {};
            return Number(passage.type) !== 6;
        };

        vm.hasWritingTaskPackage = function () {
            var passage = (((vm.ieltsReadingTest || {}).subQuestions || [])[0]) || {};
            return (passage.subQuestions || []).some(function (questionPackage) {
                return Number(questionPackage.type) === 16 || Number(questionPackage.type) === 17;
            });
        };

        vm.setComprehensivePassageVisibility = function (visible) {
            var passage = (((vm.ieltsReadingTest || {}).subQuestions || [])[0]);
            if (!passage) { return; }
            if (!visible && vm.hasWritingTaskPackage()) {
                toastr.warning('Writing Task cần hiển thị đề bài ở cột bên trái.', 'Không thể ẩn văn bản');
                passage.type = 1;
                return;
            }
            passage.type = visible ? 1 : 6;
            vm.changeInTheProcessOfCreatingReadingTest();
            vm.refreshBuilderValidation();
        };

        vm.selectedTestFolderId = null;
        vm.catalogTestFolderId = null;
        function prepareTestFolderForSave() {
            vm.ieltsReadingTest.testFolderId = vm.selectedTestFolderId || null;
            // A Listening draft must retain its type even before an audio link is entered.
            if (vm.folderTestMode) { vm.ieltsReadingTest.testFormat = vm.folderTestMode; }
            if (vm.isComprehensiveMode) { vm.ieltsReadingTest.questionTopics = []; }
        }
        vm.testFolderChanged = function (id) {
            if (id !== undefined) { vm.selectedTestFolderId = id; }
            prepareTestFolderForSave();
            vm.changeInTheProcessOfCreatingReadingTest();
        };
        vm.applyCatalogFolderFilter = function (id) {
            if (id !== undefined) { vm.catalogTestFolderId = id; updateCatalogFolderUrl(); }
            folders.applyFilter(vm.searchDto, vm.catalogTestFolderId, true, !vm.isComprehensiveMode);
            vm.getPageCreateIELTSReadingTest();
        };
        var updateCatalogFolderUrl = folders.bindUrl($scope, $location, vm, 'catalogTestFolderId', vm.applyCatalogFolderFilter);
        vm.catalogPaginationTotal = function () {
            // Keep the current page selectable when its last item is moved, avoiding an automatic page reload.
            return Math.max(Number(vm.bsTableControlCreateIELTSReadingTest.options.totalRows || 0),
                (Number(vm.searchDto.pageIndex || 1) - 1) * Number(vm.searchDto.pageSize || 10) + 1);
        };
        vm.catalogTitleUpdating = {};
        vm.catalogStatusUpdating = {};
        vm.isCatalogTitleSaving = function () {
            return Object.keys(vm.catalogTitleUpdating).some(function (id) { return vm.catalogTitleUpdating[id]; });
        };
        vm.isCatalogStatusSaving = function () {
            return Object.keys(vm.catalogStatusUpdating || {}).some(function (id) { return vm.catalogStatusUpdating[id]; });
        };
        vm.catalogTestStatusChanged = function (test, previousStatus) {
            (vm.ieltsReadingTests || []).some(function (row) {
                if (String(row.id) !== String(test.id)) { return false; }
                row.status = test.status; return true;
            });
            if (vm.ieltsReadingTest && String(vm.ieltsReadingTest.id) === String(test.id) && Number(vm.ieltsReadingTest.status) === Number(previousStatus)) {
                vm.ieltsReadingTest.status = test.status;
                if (vm.refreshBuilderValidation) { vm.refreshBuilderValidation(); }
            }
        };
        vm.catalogTestRenamed = function (test, previousTitle) {
            // Preserve a title already being edited in the builder, along with all unsaved questions.
            if (vm.ieltsReadingTest && String(vm.ieltsReadingTest.id) === String(test.id) &&
                    vm.ieltsReadingTest.title === previousTitle) {
                vm.ieltsReadingTest.title = test.title;
            }
        };
        vm.catalogTestMoved = function (test, deferFill) {
            var folderId = test.testFolder ? test.testFolder.id : null;
            if (vm.ieltsReadingTest && String(vm.ieltsReadingTest.id) === String(test.id)) {
                vm.ieltsReadingTest.testFolder = angular.copy(test.testFolder || null);
                vm.ieltsReadingTest.testFolderId = folderId;
                vm.selectedTestFolderId = vm.ieltsReadingTest.testFolderId;
            }
            var staysInCatalog = vm.searchDto.withoutTestFolder ? folderId == null :
                (vm.searchDto.testFolderId == null || (vm.searchDto.includeSubfolders ?
                    folders.contains(folderId, vm.searchDto.testFolderId, vm.folderTestMode) : String(folderId) === String(vm.searchDto.testFolderId)));
            var rows = vm.ieltsReadingTests || [], changed = false;
            var moveVersion;
            for (var index = 0; index < (vm.ieltsReadingTests || []).length; index++) {
                var item = vm.ieltsReadingTests[index];
                if (String(item.id) !== String(test.id)) { continue; }
                changed = true;
                if (staysInCatalog) {
                    item.testFolder = angular.copy(test.testFolder || null);
                    item.testFolderId = folderId;
                } else {
                    vm.ieltsReadingTests.splice(index, 1);
                    vm.bsTableControlCreateIELTSReadingTest.options.totalRows = Math.max(0,
                        Number(vm.bsTableControlCreateIELTSReadingTest.options.totalRows || 0) - 1);
                }
                break;
            }
            function fillVacantSlot() {
                if (vm.catalogLoading || vm.ieltsReadingTests !== rows || vm.catalogMoveVersion !== moveVersion) { return; }
                var offset = (Number(vm.searchDto.pageIndex || 1) - 1) * Number(vm.searchDto.pageSize || 10);
                var expected = Math.min(Number(vm.searchDto.pageSize || 10),
                    Number(vm.bsTableControlCreateIELTSReadingTest.options.totalRows || 0) - offset);
                if (rows.length >= expected) { return; }
                // Fetch only the next missing row, preserving the current cards and avoiding the catalog loader.
                var dto = angular.copy(vm.searchDto);
                service.getPageForTests(dto, offset + rows.length + 1, 1).then(function (data) {
                    if (vm.catalogLoading || vm.ieltsReadingTests !== rows || vm.catalogMoveVersion !== moveVersion) { return; }
                    var next = ((data || {}).content || [])[0];
                    if (!next || rows.some(function (row) { return String(row.id) === String(next.id); })) { return; }
                    rows.push(next);
                    fillVacantSlot();
                }, angular.noop);
            }
            if (changed) {
                moveVersion = vm.catalogMoveVersion = (vm.catalogMoveVersion || 0) + 1;
                if (!deferFill) { fillVacantSlot(); }
            }
        };
        vm.openCatalogMoveDialog = function (test) {
            if (!test || !test.id || vm.isCatalogStatusSaving() || vm.catalogMoveDialogOpen || vm.catalogMovePending ||
                    vm.savingReadingTest || vm.importingReadingTest || vm.catalogLoading) { return; }
            vm.catalogMoveDialogOpen = true;
            var instance = modal.open({
                templateUrl: 'question/views/comprehensive_move_test_folder_modal.html?v=' + encodeURIComponent($window.APP_VERSION || 'dev'),
                controllerAs: 'move',
                controller: ['$scope', '$uibModalInstance', function (dialogScope, dialogInstance) {
                    var dialog = this;
                    dialog.testTitle = test.title;
                    dialog.currentFolderId = test.testFolder ? test.testFolder.id : null;
                    dialog.selectedFolderId = dialog.currentFolderId;
                    dialog.choices = [];
                    dialog.collapsed = {};
                    dialog.load = function () {
                        dialog.loading = true; dialog.error = '';
                        return folders.load(false, false, vm.folderTestMode).then(function (items) {
                            dialog.choices = folders.options(items.filter(function (folder) { return folder.canManage; }), false);
                        }, function () { dialog.error = 'Không tải được folder. Bạn có thể thử lại.'; })
                            .finally(function () { dialog.loading = false; });
                    };
                    dialog.label = function (id) {
                        if (id == null) { return 'Folder của tôi (cấp gốc)'; }
                        var match = dialog.choices.filter(function (folder) { return String(folder.id) === String(id); })[0];
                        return match ? match.label : ((test.testFolder || {}).name || '');
                    };
                    dialog.hasChildren = function (folder) {
                        return dialog.choices.some(function (child) { return child.parentId === folder.id && child.id !== folder.id; });
                    };
                    dialog.visible = function (folder) {
                        var parentId = folder.parentId, seen = {};
                        while (parentId != null && !seen[parentId]) {
                            if (dialog.collapsed[parentId]) { return false; }
                            seen[parentId] = true;
                            var parent = dialog.choices.filter(function (item) { return item.id === parentId; })[0];
                            parentId = parent ? parent.parentId : null;
                        }
                        return true;
                    };
                    dialog.select = function (id) { if (!dialog.saving) { dialog.selectedFolderId = id; } };
                    dialog.canMove = function () {
                        return !dialog.loading && !dialog.saving && !vm.catalogMovePending && !vm.catalogLoading &&
                            !vm.savingReadingTest && !vm.importingReadingTest &&
                            String(dialog.selectedFolderId) !== String(dialog.currentFolderId) &&
                            (dialog.selectedFolderId == null || dialog.choices.some(function (folder) { return folder.id === dialog.selectedFolderId; }));
                    };
                    dialog.save = function () {
                        if (!dialog.canMove()) { return; }
                        dialog.saving = true; dialog.error = ''; vm.catalogMovePending = true;
                        folders.moveTest(test.id, dialog.selectedFolderId).then(function (saved) {
                            vm.catalogTestMoved(saved);
                            toastr.success('Đã chuyển bài đến ' + dialog.label(dialog.selectedFolderId) + '.', 'Thông báo');
                            dialog.saving = false;
                            dialogInstance.close(saved);
                        }, function (response) {
                            dialog.error = (response.data || {}).message || 'Không chuyển được bài. Bài vẫn ở vị trí cũ, bạn có thể thử lại.';
                        }).finally(function () { dialog.saving = false; vm.catalogMovePending = false; });
                    };
                    dialog.cancel = function () { if (!dialog.saving) { dialogInstance.dismiss('cancel'); } };
                    dialogScope.$on('modal.closing', function (event) { if (dialog.saving) { event.preventDefault(); } });
                    dialog.load();
                }]
            });
            instance.result.then(function () { vm.catalogMoveDialogOpen = false; }, function () { vm.catalogMoveDialogOpen = false; });
        };
        vm.chooseImportedTestFolder = function (test, initialFolderId) {
            if (!test || !test.id || vm.catalogMoveDialogOpen) { return; }
            vm.catalogMoveDialogOpen = true;
            try {
                return folders.chooseImportedFolder([test], vm.folderTestMode, initialFolderId, vm.catalogTestMoved).then(function (result) {
                    if (result) { vm.searchDto.textSearch = ''; vm.applyCatalogFolderFilter(result.folderId); toastr.success('Đã chọn folder cho bài vừa import.', 'Thông báo'); }
                }, angular.noop).finally(function () { vm.catalogMoveDialogOpen = false; });
            } catch (error) {
                vm.catalogMoveDialogOpen = false;
                toastr.warning('Bài đã import và lưu nháp. Bạn có thể chọn folder bằng nút Di chuyển.', 'Chọn folder sau');
            }
        };

        vm.ieltsReadingTest = {
            questionType: {
                code: 'IELTSRT',
                id: 11,
                name: 'IELTS ' + vm.testModeName + ' Test',
                textSearch: null
            },
            type: 0,
            status: 1,
            questionTopics: [],
            countWords: 0,
            ordinalNumber: 1,
            subQuestions: [],
            userId: vm.currentUser.id
        };  //create a new test

        var testCatalogRequestId = 0;
        vm.searchDto.testSort = 'NAME_ASC';
        vm.getPageCreateIELTSReadingTest = function () {
            var requestId = ++testCatalogRequestId;
            vm.searchDto.questionType = {id: 11};
            vm.searchDto.listeningTest = vm.isFlexibleMode ? null : vm.isListeningMode;
            vm.searchDto.testFormat = vm.isWritingMode ? 'WRITING' : (vm.isComprehensiveMode ? 'COMPREHENSIVE' : null);
            // IELTS administrators also manage legacy tests saved under another or missing owner.
            vm.searchDto.userId = vm.isComprehensiveMode ? vm.currentUser.id : null;
            var pageIndex = vm.searchDto.pageIndex;
            folders.applyFilter(vm.searchDto, vm.catalogTestFolderId, true, !vm.isComprehensiveMode);
            vm.searchDto.pageIndex = pageIndex;
            vm.catalogLoading = true;
            blockUI.start();
            service.getPageForTests(vm.searchDto, vm.searchDto.pageIndex, vm.searchDto.pageSize).then(function (data) {
                if (requestId !== testCatalogRequestId) { return; }
                blockUI.stop();
                data = data || {content: [], totalElements: 0};
                vm.catalogLoading = false;
                vm.ieltsReadingTests = data.content || [];
                vm.refreshLearningProgress();
                vm.bsTableControlCreateIELTSReadingTest.options.data = vm.ieltsReadingTests;
                vm.bsTableControlCreateIELTSReadingTest.options.totalRows = data.totalElements || 0;
                // x.focus();

            }, function () {
                if (requestId !== testCatalogRequestId) { return; }
                blockUI.stop();
                vm.ieltsReadingTests = [];
                vm.catalogLoading = false;
                vm.bsTableControlCreateIELTSReadingTest.options.data = [];
                vm.bsTableControlCreateIELTSReadingTest.options.totalRows = 0;
                toastr.error('Không tải được danh sách bài test.', 'Lỗi');
            });
        };

        vm.searchDto.pageSize = 10;
        vm.showHiddenTests = false;
        if(settings.isAdmin){
            // 9 is a search-only status: show drafts and published tests, excluding hidden tests.
            vm.searchDto.status = 9;
            vm.getPageCreateIELTSReadingTest();
            console.log('admin');
        }else{
            vm.searchDto.status = 7;
            vm.getPageCreateIELTSReadingTest();
            console.log('view');
        }


        $scope.pageChanged = function() {
            // $log.log('Page changed to: ' + $scope.currentPage);
            vm.getPageCreateIELTSReadingTest();
        };

        // function secondCallFunction() {
        //     var timeout;
        //     timeout = $timeout(function(){
        //         alert('222');
        //         timeout = null;
        //     },2000);
        // }
        //
        // function firstCallFunction(myCallback) {
        //     var timeout;
        //     timeout = $timeout(function(){
        //         alert('111');
        //         // myCallback('bbb');
        //     },3000);
        // }
        //
        // firstCallFunction(secondCallFunction);

        vm.getQuestionTypes = function () {
            service.getQuestionTypes(vm.searchDtoAnswer,vm.pageIndexAnswer, vm.pageSizeAnswer).then(function (data) {
                vm.questionTypes = data.content;
                vm.question.questionType = vm.questionTypes[0];

            });
        };
        
        //--------------------- Create Reading test -------------------------//
        vm.ieltsReadingTests = [];
        var example = '<p class="bold"><strong>Question ?  to ? ' + '</strong></p><p>Choose <strong>TRUE&nbsp;</strong>if the statement agrees with the information in the text, choose <strong>FALSE</strong> if the statement disagrees with the information in the text, or choose <strong>NOT GIVEN</strong> if there is no information on this</p>';

        // vm.readingQuestionTypes = [
        //     {
        //         id: 1,
        //         name: 'A, B, C, D, E, F, G...'
        //     },
        //     {
        //         id: 2,
        //         name: 'T/F/NG'
        //     },
        //     {
        //         id: 3,
        //         name: 'Y/N/NG'
        //     }
        // ];
        // vm.readingQuestionType = null;

        vm.ieltsReadingTest = {
            questionType : {
                code: 'IELTSRT',
                id: 11,
                name: vm.isListeningMode ? 'IELTS Listening Test' : 'IELTS Reading Test',
                textSearch: null
            },
            status : 6,
            questionTopics: [],
            countWords : 0,
            ordinalNumber: 1,
            userId: vm.currentUser.id,
            testFormat: vm.isWritingMode ? 'WRITING' : (vm.isComprehensiveMode ? 'COMPREHENSIVE' : null),
            subQuestions : [
                {
                    question: '',
                    questionType : {
                        code: 'IELTSRTP1',
                        id: 13,
                        name: 'IELTS Reading Test Passage 1'
                    },
                    ordinalNumber: 1,
                    subQuestions: [
                    //     {
                    //         question: example,
                    //         questionType : {
                    //             code: 'IELTSRTPK',
                    //             id: 18,
                    //             name: 'IELTS Reading Test Package',
                    //             textSearch: null
                    //         },
                    //         subQuestions : [],
                    //         ordinalNumber: 1
                    //     }
                    ]
                },
                {
                    question: '',
                    questionType : {
                        code: 'IELTSRTP2',
                        id: 14,
                        name: 'IELTS Reading Test Passage 2'
                    },
                    ordinalNumber: 2,
                    subQuestions: [
                        // {
                        //     question: example,
                        //     questionType : {
                        //         code: 'IELTSRTPK',
                        //         id: 18,
                        //         name: 'IELTS Reading Test Package',
                        //         textSearch: null
                        //     },
                        //     subQuestions : [],
                        //     ordinalNumber: 1
                        // }
                    ]
                },
                {
                    question: '',
                    questionType : {
                        code: 'IELTSRTP3',
                        id: 15,
                        name: 'IELTS Reading Test Passage 3'
                    },
                    ordinalNumber: 3,
                    subQuestions: [
                        // {
                        //     question: example,
                        //     questionType : {
                        //         code: 'IELTSRTPK',
                        //         id: 18,
                        //         name: 'IELTS Reading Test Package',
                        //         textSearch: null
                        //     },
                        //     subQuestions : [],
                        //     ordinalNumber: 1
                        // }
                    ]
                }
            ]
        };  //create a new test
        if (vm.isListeningMode) {
            vm.ieltsReadingTest.subQuestions.push(createListeningPartFour());
        }
        ensureComprehensiveBuilder(vm.ieltsReadingTest);
        vm.createPassageNumber = 1;

        function prepareSharedChoicePackagesForSave() {
            angular.forEach((vm.ieltsReadingTest || {}).subQuestions || [], function (part) {
                var nextQuestionNumber = 1;
                angular.forEach(part.subQuestions || [], function (questionPackage) {
                    ensureWritingTaskPackage(questionPackage, nextQuestionNumber);
                    ensureMultipleAnswerPackage(questionPackage, false);
                    ensureSharedChoicePackage(questionPackage);
                    angular.forEach(questionPackage.subQuestions || [], function (question) {
                        nextQuestionNumber = Math.max(nextQuestionNumber, (parseInt(question.ordinalNumber, 10) || 0) + 1);
                    });
                });
            });
        }

        function readingTestSaveError(response) {
            var status = Number(response && response.status);
            if (status === 401) { return 'Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi lưu bài.'; }
            if (status === 403) { return 'Tài khoản hiện tại không có quyền lưu bài này.'; }
            if (status === 413) { return 'Nội dung bài vượt giới hạn máy chủ. Giảm ảnh nhúng hoặc chia thành các bài nhỏ hơn rồi lưu lại.'; }
            if (status === -1 || (response && response.xhrStatus === 'timeout')) {
                return 'Máy chủ chưa xác nhận việc lưu bài. Kiểm tra kết nối và danh sách bài trước khi lưu lại.';
            }
            var detail = response && response.data && (response.data.message || response.data.error);
            if (!detail && response && response.message) { detail = response.message; }
            if (detail && !/^(Internal Server Error|Bad Request|Forbidden|Unauthorized)$/i.test(String(detail))) {
                return 'Không lưu được bài' + (status > 0 ? ' (HTTP ' + status + ')' : '') + ': ' + String(detail);
            }
            return 'Không thể lưu bài ' + vm.testModeName + (status > 0 ? ' (HTTP ' + status + ')' : '') + '. Dữ liệu chưa được xác nhận lưu trên máy chủ.';
        }

        vm.saveReadingTest = function (saveMode) {
            if (vm.savingReadingTest) { return vm.readingSavePromise; }
            if (vm.catalogMovePending) {
                toastr.warning('Đang chuyển bài vào folder. Hãy chờ lưu xong.', 'Chưa thể lưu bài');
                return $timeout(angular.noop);
            }
            if ((vm.catalogStatusUpdating || {})[(vm.ieltsReadingTest || {}).id]) {
                vm.lastSaveError = 'Hãy chờ cập nhật trạng thái bài này trước khi lưu nội dung.';
                toastr.warning(vm.lastSaveError, 'Đang đổi trạng thái');
                return $timeout(angular.noop);
            }
            if (vm.isCatalogTitleSaving && vm.isCatalogTitleSaving()) {
                toastr.warning('Đang lưu tên bài test. Hãy chờ lưu xong.', 'Chưa thể lưu bài');
                return $timeout(angular.noop);
            }
            if (!flushBuilderEditors()) { return $timeout(angular.noop); }
            vm.lastSaveError = '';
            if (vm.isVideoBuilder()) {
                var videoPassage = vm.ieltsReadingTest.subQuestions[0];
                var invalidTime = false;
                (videoPassage.subQuestions || []).forEach(function (pack) {
                    (Number(pack.type) === 1 ? (pack.subQuestions || []) : [pack]).forEach(function (item) {
                        if (item._videoTimeError) { invalidTime = true; }
                    });
                });
                if (invalidTime || (videoPassage.videoUrl && !video.parseUrl(videoPassage.videoUrl))) {
                    vm.lastSaveError = 'Kiểm tra lại link video và mốc phút:giây trước khi lưu.';
                    toastr.warning(vm.lastSaveError, 'Chưa thể lưu');
                    return $timeout(angular.noop);
                }
            }
            // Keep the shared A/B/C list in every child question before either
            // Save Draft or Publish serializes the builder model.
            prepareSharedChoicePackagesForSave();
            ensureComprehensiveBuilder(vm.ieltsReadingTest);
            prepareTestFolderForSave();
            vm.savingReadingTest = true;
            blockUI.start();
            vm.readingSavePromise = $timeout(function () {
                return service.saveObject(vm.ieltsReadingTest);
            }, 0).then(function (data) {
                if (!data || !data.id) {
                    vm.lastSaveError = (data && data.message) || 'Máy chủ không trả về mã bài đã lưu. Bài chưa được xác nhận lưu.';
                    if (!vm.importingReadingTest) { toastr.error(vm.lastSaveError, 'Không thể lưu'); }
                    return null;
                }
                vm.ieltsReadingTest = ensureComprehensiveBuilder(ensureListeningBuilderParts(data));
                vm.selectedTestFolderId = vm.ieltsReadingTest.testFolderId || null;
                vm.getOrdinalNumber(data);
                isHavingQuestions(vm.ieltsReadingTest);

                if(vm.createPassageNumber == 1){
                    vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage1 + 1;
                    // vm.toQuestion = vm.fromQuestion + 1;
                    if(vm.fromQuestion > 0){
                        vm.disableFromQuestion = true;
                    }
                }
                if(vm.createPassageNumber == 2){
                    vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage2 + 1;
                    // vm.toQuestion = vm.fromQuestion + 1;
                    if(vm.fromQuestion > 0){
                        vm.disableFromQuestion = true;
                    }
                }

                if(vm.createPassageNumber == 3){
                    vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage3 + 1;
                    // vm.toQuestion = vm.fromQuestion + 1;
                    if(vm.fromQuestion > 0){
                        vm.disableFromQuestion = true;
                    }
                }







                vm.refreshBuilderValidation();
                vm.getPageCreateIELTSReadingTest();
                var saveMessage = saveMode === 'publish' ? 'Đã kiểm tra và xuất bản bài ' + vm.testModeName + '.' :
                    (saveMode === 'preview' ? 'Đã lưu dữ liệu để mở bản xem trước.' : 'Đã lưu bản nháp.');
                vm.importError = '';
                if (!vm.importingReadingTest) { toastr.success(saveMessage, 'Thông báo'); }
                return data;
            }, function failure(response) {
                vm.lastSaveError = readingTestSaveError(response);
                if (!vm.importingReadingTest) { toastr.error(vm.lastSaveError, 'Không thể lưu'); }
                return null;
            }).finally(function () {
                blockUI.stop();
                vm.savingReadingTest = false;
                vm.readingSavePromise = null;
            });
            return vm.readingSavePromise;
        };

        var readingPartRules = vm.isFlexibleMode ? [
            {name: vm.isWritingMode ? 'Writing Tasks' : 'Danh sách câu hỏi', start: 1, end: Number.MAX_SAFE_INTEGER || 9007199254740991}
        ] : vm.isListeningMode ? [
            {name: 'Part 1', start: 1, end: 10},
            {name: 'Part 2', start: 11, end: 20},
            {name: 'Part 3', start: 21, end: 30},
            {name: 'Part 4', start: 31, end: 40}
        ] : [
            {name: 'Part 1', start: 1, end: 13},
            {name: 'Part 2', start: 14, end: 26},
            {name: 'Part 3', start: 27, end: 40}
        ];

        vm.builderSteps = vm.isFlexibleMode ? [
            {number: 1, title: vm.isWritingMode ? 'Thông tin bài Writing' : 'Thông tin bài tập', target: 'reading-builder-info'},
            {number: 2, title: vm.isWritingMode ? 'Task 1 / Task 2' : 'Danh sách câu hỏi', target: 'reading-builder-part-1'},
            {number: 3, title: 'Kiểm tra & xuất bản', target: 'reading-builder-review'}
        ] : [
            {number: 1, title: 'Thông tin bài thi', target: 'reading-builder-info'},
            {number: 2, title: 'Part 1', target: 'reading-builder-part-1'},
            {number: 3, title: 'Part 2', target: 'reading-builder-part-2'},
            {number: 4, title: 'Part 3', target: 'reading-builder-part-3'},
            {number: 5, title: 'Part 4', target: 'reading-builder-part-4', listeningOnly: true},
            {number: vm.isListeningMode ? 6 : 5, title: 'Kiểm tra & xuất bản', target: 'reading-builder-review'}
        ];

        vm.visibleBuilderSteps = vm.builderSteps.filter(function (step) {
            return vm.isFlexibleMode || !step.listeningOnly || vm.isListeningMode;
        });

        function plainText(value) {
            return (value || '')
                .replace(/<[^>]*>/g, ' ')
                .replace(/&nbsp;|&#160;/gi, ' ')
                .replace(/&[a-z0-9#]+;/gi, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        }

        vm.countOneEditorGaps = function (content, type) {
            var markers = vm.isComprehensiveMode && Number(type) === 11
                ? /\}\{\s*(?:SPACE|SENTENCE)\s*\}\{/gi
                : /\}\{\s*SPACE\s*\}\{/gi;
            var matches = String(content || '').match(markers);
            return matches ? matches.length : 0;
        };

        function ensureOneEditorPackage(questionPackage) {
            if (!questionPackage || Number(questionPackage.type) !== 11) {
                return;
            }
            questionPackage.subQuestions = questionPackage.subQuestions || [];
            questionPackage.subQuestions.sort(function (left, right) {
                return Number(left.ordinalNumber) - Number(right.ordinalNumber);
            });
            angular.forEach(questionPackage.subQuestions || [], function (question, questionIndex) {
                question.questionAnswers = question.questionAnswers || [];
                if (!question.questionAnswers.length) {
                    question.questionAnswers.push({
                        answer: {answer: ''},
                        question: {},
                        ordinalNumberQuestionAnswer: 1,
                        correct: true
                    });
                }
                question.questionAnswers.sort(function (left, right) {
                    return Number(left.ordinalNumberQuestionAnswer) - Number(right.ordinalNumberQuestionAnswer);
                });
                angular.forEach(question.questionAnswers, function (answer, answerIndex) {
                    answer.answer = answer.answer || {answer: ''};
                    answer.ordinalNumberQuestionAnswer = answerIndex + 1;
                    answer.correct = true;
                });
                if (questionIndex > 0 && /^Question number\s*\d*$/i.test(plainText(question.question))) {
                    question.question = '';
                }
            });
            if (questionPackage.subQuestions && questionPackage.subQuestions.length) {
                var firstQuestion = questionPackage.subQuestions[0];
                if (/^Question number\s*\d*$/i.test(plainText(firstQuestion.question))) {
                    firstQuestion.question = '';
                }
            }
        }

        function ensureCompleteListPackage(questionPackage) {
            if (!questionPackage || Number(questionPackage.type) !== 13) {
                return;
            }
            questionPackage.subQuestions = questionPackage.subQuestions || [];
            questionPackage.subQuestions.sort(function (left, right) {
                return Number(left.ordinalNumber) - Number(right.ordinalNumber);
            });
            if (!questionPackage.subQuestions.length) {
                return;
            }

            var firstCompleteListQuestion = questionPackage.subQuestions[0];
            firstCompleteListQuestion.questionAnswers = firstCompleteListQuestion.questionAnswers || [];
            firstCompleteListQuestion.questionAnswers.sort(function (left, right) {
                return Number(left.ordinalNumberQuestionAnswer) - Number(right.ordinalNumberQuestionAnswer);
            });
            var sourceAnswers = firstCompleteListQuestion.questionAnswers;
            angular.forEach(questionPackage.subQuestions, function (question, questionIndex) {
                question.questionAnswers = question.questionAnswers || [];
                question.questionAnswers.sort(function (left, right) {
                    return Number(left.ordinalNumberQuestionAnswer) - Number(right.ordinalNumberQuestionAnswer);
                });
                while (question.questionAnswers.length < sourceAnswers.length) {
                    var copiedAnswer = angular.copy(sourceAnswers[question.questionAnswers.length]);
                    delete copiedAnswer.id;
                    copiedAnswer.answer = copiedAnswer.answer || {answer: ''};
                    delete copiedAnswer.answer.id;
                    copiedAnswer.question = question.id != null ? {id: question.id} : {};
                    question.questionAnswers.push(copiedAnswer);
                }
                if (question.questionAnswers.length > sourceAnswers.length) {
                    question.questionAnswers = question.questionAnswers.slice(0, sourceAnswers.length);
                }
                angular.forEach(question.questionAnswers, function (answer, answerIndex) {
                    answer.answer = answer.answer || {answer: ''};
                    if (questionIndex > 0 && sourceAnswers[answerIndex] && sourceAnswers[answerIndex].answer) {
                        answer.answer.answer = sourceAnswers[answerIndex].answer.answer;
                    }
                    answer.ordinalNumberQuestionAnswer = answerIndex + 1;
                    answer.correct = answerIndex === questionIndex;
                });
                if (questionIndex > 0 && /^Question number\s*\d*$/i.test(plainText(question.question))) {
                    question.question = '';
                }
            });
            var firstQuestion = questionPackage.subQuestions[0];
            if (/^Question number\s*\d*$/i.test(plainText(firstQuestion.question))) {
                firstQuestion.question = '';
            }
        }

        function isSharedChoicePackage(questionPackage) {
            var type = Number(questionPackage && questionPackage.type);
            return type === 4 || type === 10 || type === 14 || type === 15;
        }

        function ensureSharedChoicePackage(questionPackage) {
            if (!isSharedChoicePackage(questionPackage)) {
                return;
            }
            questionPackage.subQuestions = questionPackage.subQuestions || [];
            questionPackage.subQuestions.sort(function (left, right) {
                return Number(left.ordinalNumber) - Number(right.ordinalNumber);
            });
            if (!questionPackage.subQuestions.length) {
                return;
            }

            var firstQuestion = questionPackage.subQuestions[0];
            firstQuestion.questionAnswers = firstQuestion.questionAnswers || [];
            firstQuestion.questionAnswers.sort(function (left, right) {
                return Number(left.ordinalNumberQuestionAnswer) - Number(right.ordinalNumberQuestionAnswer);
            });
            var sourceAnswers = firstQuestion.questionAnswers;

            angular.forEach(questionPackage.subQuestions, function (question, questionIndex) {
                question.questionAnswers = question.questionAnswers || [];
                question.questionAnswers.sort(function (left, right) {
                    return Number(left.ordinalNumberQuestionAnswer) - Number(right.ordinalNumberQuestionAnswer);
                });
                while (question.questionAnswers.length < sourceAnswers.length) {
                    var copiedAnswer = angular.copy(sourceAnswers[question.questionAnswers.length]);
                    delete copiedAnswer.id;
                    copiedAnswer.answer = copiedAnswer.answer || {answer: ''};
                    delete copiedAnswer.answer.id;
                    copiedAnswer.question = question.id != null ? {id: question.id} : {};
                    question.questionAnswers.push(copiedAnswer);
                }
                if (question.questionAnswers.length > sourceAnswers.length) {
                    question.questionAnswers = question.questionAnswers.slice(0, sourceAnswers.length);
                }
                angular.forEach(question.questionAnswers, function (answer, answerIndex) {
                    answer.answer = answer.answer || {answer: ''};
                    answer.ordinalNumberQuestionAnswer = answerIndex + 1;
                    if (questionIndex > 0 && sourceAnswers[answerIndex] && sourceAnswers[answerIndex].answer) {
                        answer.answer.answer = sourceAnswers[answerIndex].answer.answer;
                    }
                });
            });
        }

        function ensureMultipleAnswerPackage(questionPackage, mergeExistingCorrectAnswers) {
            if (!questionPackage) {
                return;
            }
            if (Number(questionPackage.type) === 7) {
                questionPackage.type = 5;
            }
            if (Number(questionPackage.type) !== 5) {
                return;
            }

            questionPackage.subQuestions = questionPackage.subQuestions || [];
            questionPackage.subQuestions.sort(function (left, right) {
                return Number(left.ordinalNumber) - Number(right.ordinalNumber);
            });
            if (!questionPackage.subQuestions.length) {
                return;
            }

            var firstQuestion = questionPackage.subQuestions[0];
            var sourceQuestion = firstQuestion;
            if (mergeExistingCorrectAnswers) {
                angular.forEach(questionPackage.subQuestions, function (question) {
                    if ((question.questionAnswers || []).length > (sourceQuestion.questionAnswers || []).length) {
                        sourceQuestion = question;
                    }
                });
            }
            sourceQuestion.questionAnswers = sourceQuestion.questionAnswers || [];
            var sourceAnswers = sourceQuestion.questionAnswers;
            var correctByIndex = {};

            angular.forEach(mergeExistingCorrectAnswers ? questionPackage.subQuestions : [firstQuestion], function (question) {
                angular.forEach(question.questionAnswers || [], function (answer, answerIndex) {
                    if (!answer.correct) {
                        return;
                    }
                    var answerText = plainText(answer.answer && answer.answer.answer).toLowerCase();
                    var matchedIndex = -1;
                    angular.forEach(sourceAnswers, function (sourceAnswer, sourceIndex) {
                        if (matchedIndex < 0 && plainText(sourceAnswer.answer && sourceAnswer.answer.answer).toLowerCase() === answerText) {
                            matchedIndex = sourceIndex;
                        }
                    });
                    correctByIndex[matchedIndex >= 0 ? matchedIndex : answerIndex] = true;
                });
            });

            var sharedQuestionText = firstQuestion.question || sourceQuestion.question || '';
            angular.forEach(questionPackage.subQuestions, function (question) {
                question.question = sharedQuestionText;
                question.questionAnswers = question.questionAnswers || [];
                while (question.questionAnswers.length < sourceAnswers.length) {
                    question.questionAnswers.push({answer: {answer: ''}, question: {}});
                }
                if (question.questionAnswers.length > sourceAnswers.length) {
                    question.questionAnswers = question.questionAnswers.slice(0, sourceAnswers.length);
                }
                angular.forEach(question.questionAnswers, function (answer, answerIndex) {
                    answer.answer = answer.answer || {answer: ''};
                    answer.answer.answer = sourceAnswers[answerIndex] && sourceAnswers[answerIndex].answer
                        ? sourceAnswers[answerIndex].answer.answer : '';
                    answer.ordinalNumberQuestionAnswer = answerIndex + 1;
                    answer.correct = !!correctByIndex[answerIndex];
                });
            });
        }

        vm.updateMultipleAnswerPackage = function (questionPackage) {
            ensureMultipleAnswerPackage(questionPackage, false);
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.sharedChoiceTitle = function (type) {
            type = Number(type);
            if (type === 4) {
                return 'List of Headings';
            }
            if (type === 14) {
                return 'List of Endings';
            }
            if (type === 15) {
                return 'Answer bank';
            }
            return 'Table and list';
        };

        vm.sharedChoiceLabel = function (type, index) {
            if (Number(type) === 4) {
                var roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
                return roman[index] || String(index + 1);
            }
            return vm.matchingOptionLabel(index);
        };

        vm.sharedChoiceHelp = function (type) {
            type = Number(type);
            if (type === 4) {
                return 'Nhập toàn bộ heading một lần tại đây theo thứ tự i, ii, iii… Hệ thống dùng chung danh sách này cho cả nhóm câu.';
            }
            if (type === 14) {
                return 'Nhập các phần kết thúc A, B, C… một lần tại đây. Học sinh sẽ kéo từng lựa chọn vào ô trống sau câu.';
            }
            if (type === 15) {
                return 'Nhập danh sách đáp án chung ở đây. Khi thi, câu hỏi và ô thả nằm bên trái; ngân hàng đáp án nằm bên phải.';
            }
            return 'Nhập tên một lần tại đây. Hệ thống hiển thị A, B, C… trên đầu bảng và danh sách tên ở dưới bảng.';
        };

        vm.sharedChoicePlaceholder = function (type, index) {
            if (Number(type) === 4) {
                return 'Heading ' + (index + 1);
            }
            if (Number(type) === 14) {
                return 'Nội dung ending ' + vm.matchingOptionLabel(index);
            }
            if (Number(type) === 15) {
                return 'Nội dung đáp án ' + vm.matchingOptionLabel(index);
            }
            return 'Tên người hoặc nhóm nghiên cứu ' + vm.matchingOptionLabel(index);
        };

        vm.updateSharedChoice = function (questionPackage, sourceAnswer) {
            if (!questionPackage || !sourceAnswer) {
                return;
            }
            ensureSharedChoicePackage(questionPackage);
            var ordinal = parseInt(sourceAnswer.ordinalNumberQuestionAnswer, 10);
            angular.forEach(questionPackage.subQuestions || [], function (question, questionIndex) {
                if (questionIndex === 0) {
                    return;
                }
                angular.forEach(question.questionAnswers || [], function (answer) {
                    if (parseInt(answer.ordinalNumberQuestionAnswer, 10) === ordinal) {
                        answer.answer = answer.answer || {};
                        answer.answer.answer = sourceAnswer.answer ? sourceAnswer.answer.answer : '';
                    }
                });
            });
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.addSharedChoiceAnswer = function (questionPackage) {
            if (!isSharedChoicePackage(questionPackage) || !questionPackage.subQuestions || !questionPackage.subQuestions.length) {
                return;
            }
            ensureSharedChoicePackage(questionPackage);
            var answerIndex = questionPackage.subQuestions[0].questionAnswers.length;
            angular.forEach(questionPackage.subQuestions, function (question) {
                question.questionAnswers = question.questionAnswers || [];
                question.questionAnswers.push({
                    answer: {answer: ''},
                    question: question.id ? {id: question.id} : {},
                    ordinalNumberQuestionAnswer: answerIndex + 1,
                    correct: false
                });
            });
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.removeSharedChoiceAnswer = function (questionPackage, answerIndex) {
            if (!isSharedChoicePackage(questionPackage) || !questionPackage.subQuestions || !questionPackage.subQuestions.length) {
                return;
            }
            if ((questionPackage.subQuestions[0].questionAnswers || []).length <= 1) {
                toastr.warning('Danh sách lựa chọn phải còn ít nhất 1 đáp án.', 'Không thể xóa');
                return;
            }
            angular.forEach(questionPackage.subQuestions, function (question) {
                question.questionAnswers = question.questionAnswers || [];
                question.questionAnswers.splice(answerIndex, 1);
            });
            ensureSharedChoicePackage(questionPackage);
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.updateMatchingName = vm.updateSharedChoice;

        vm.updateCompleteListContent = function (questionPackage) {
            ensureCompleteListPackage(questionPackage);
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.updateCompleteListWord = function (questionPackage, answerIndex) {
            if (!questionPackage || !questionPackage.subQuestions || !questionPackage.subQuestions.length) {
                return;
            }
            var source = questionPackage.subQuestions[0].questionAnswers[answerIndex];
            angular.forEach(questionPackage.subQuestions, function (question, questionIndex) {
                var target = question.questionAnswers && question.questionAnswers[answerIndex];
                if (target && source && source.answer) {
                    target.answer = target.answer || {};
                    target.answer.answer = source.answer.answer;
                    target.correct = answerIndex === questionIndex;
                }
            });
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.addCompleteListAnswer = function (questionPackage) {
            if (!questionPackage || Number(questionPackage.type) !== 13 ||
                !questionPackage.subQuestions || !questionPackage.subQuestions.length) {
                return;
            }
            ensureCompleteListPackage(questionPackage);
            var answerIndex = questionPackage.subQuestions[0].questionAnswers.length;
            angular.forEach(questionPackage.subQuestions, function (question, questionIndex) {
                question.questionAnswers = question.questionAnswers || [];
                question.questionAnswers.push({
                    answer: {answer: ''},
                    question: question.id ? {id: question.id} : {},
                    ordinalNumberQuestionAnswer: answerIndex + 1,
                    correct: answerIndex === questionIndex
                });
            });
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.removeCompleteListAnswer = function (questionPackage, answerIndex) {
            if (!questionPackage || Number(questionPackage.type) !== 13 ||
                !questionPackage.subQuestions || !questionPackage.subQuestions.length) {
                return;
            }
            var minimumAnswers = questionPackage.subQuestions.length;
            var currentAnswers = questionPackage.subQuestions[0].questionAnswers || [];
            if (currentAnswers.length <= minimumAnswers) {
                toastr.warning('Nhóm ' + minimumAnswers + ' câu phải có ít nhất ' + minimumAnswers + ' đáp án đúng.', 'Không thể xóa');
                return;
            }
            angular.forEach(questionPackage.subQuestions, function (question) {
                question.questionAnswers = question.questionAnswers || [];
                question.questionAnswers.splice(answerIndex, 1);
            });
            ensureCompleteListPackage(questionPackage);
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.addReadingQuestionAnswer = function (question, questionType) {
            if (!question) {
                return;
            }
            question.questionAnswers = question.questionAnswers || [];
            question.questionAnswers.push({
                answer: {answer: ''},
                question: question.id ? {id: question.id} : {},
                ordinalNumberQuestionAnswer: question.questionAnswers.length + 1,
                correct: Number(questionType) === 2 || Number(questionType) === 3 || Number(questionType) === 11
            });
            vm.changeInTheProcessOfCreatingReadingTest();
        };

        vm.removeReadingQuestionAnswer = function (question, answerIndex) {
            if (!question) {
                return;
            }
            question.questionAnswers = question.questionAnswers || [];
            if (question.questionAnswers.length <= 1) {
                toastr.warning('Mỗi câu phải còn ít nhất 1 đáp án.', 'Không thể xóa');
                return;
            }
            question.questionAnswers.splice(answerIndex, 1);
            angular.forEach(question.questionAnswers, function (answer, index) {
                answer.ordinalNumberQuestionAnswer = index + 1;
            });
            vm.changeInTheProcessOfCreatingReadingTest();
        };

        vm.onReadingPackageTypeChange = function (questionPackage, partIndex, packageIndex) {
            var previousWritingQuestion = questionPackage && questionPackage.subQuestions && questionPackage.subQuestions[0];
            var previousWritingAnswer = previousWritingQuestion && previousWritingQuestion.questionAnswers && previousWritingQuestion.questionAnswers[0];
            var wasWritingPackage = previousWritingAnswer && previousWritingAnswer.answer &&
                /^(WRITING_TASK_[12]_RESPONSE|DAILY_LISTENING_RESPONSE)$/.test(String(previousWritingAnswer.answer.answer || ''));
            if (wasWritingPackage && Number(questionPackage.type) !== 16 && Number(questionPackage.type) !== 17 && Number(questionPackage.type) !== 18) {
                questionPackage.question = example;
                questionPackage.subQuestions = [];
                questionPackage.isHaveChildren = false;
            }
            if (questionPackage && Number(questionPackage.type) === 7) {
                questionPackage.type = 5;
            }
            if (questionPackage && Number(questionPackage.type) === 18) {
                ensureDailyListeningPackage(questionPackage, 1);
                var nextNumber = 1;
                angular.forEach(vm.ieltsReadingTest.subQuestions[partIndex].subQuestions || [], function (pack) {
                    angular.forEach(pack.subQuestions || [], function (question) { question.ordinalNumber = nextNumber++; });
                });
            }
            if (questionPackage && Number(questionPackage.type) === 5) {
                ensureMultipleAnswerPackage(questionPackage, true);
            }
            if (questionPackage && Number(questionPackage.type) === 11) {
                vm.numberOfAnswers = 1;
                vm.tempAnswers = [{
                    answer: {answer: ''},
                    question: {},
                    ordinalNumberQuestionAnswer: 1,
                    correct: true,
                    packageNumber: packageIndex
                }];
                ensureOneEditorPackage(questionPackage);
            }
            if (questionPackage && Number(questionPackage.type) === 13) {
                ensureCompleteListPackage(questionPackage);
            }
            if (questionPackage && (Number(questionPackage.type) === 16 || Number(questionPackage.type) === 17)) {
                var existingQuestion = questionPackage.subQuestions && questionPackage.subQuestions[0];
                var writingQuestionNumber = existingQuestion && parseInt(existingQuestion.ordinalNumber, 10);
                if (!writingQuestionNumber) {
                    writingQuestionNumber = 1;
                    angular.forEach(getPartQuestions(partIndex), function (entry) {
                        if (entry.questionPackage !== questionPackage) {
                            writingQuestionNumber = Math.max(writingQuestionNumber, (parseInt(entry.question.ordinalNumber, 10) || 0) + 1);
                        }
                    });
                }
                ensureWritingTaskPackage(questionPackage, writingQuestionNumber);
                if (vm.ieltsReadingTest.subQuestions[partIndex]) {
                    vm.ieltsReadingTest.subQuestions[partIndex].type = 1;
                }
            }
            if (isSharedChoicePackage(questionPackage)) {
                ensureSharedChoicePackage(questionPackage);
            }
            if (questionPackage && Number(questionPackage.type) === 4 && vm.ieltsReadingTest.subQuestions[partIndex]) {
                vm.ieltsReadingTest.subQuestions[partIndex].type = 4;
            }
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.updateOneEditorContent = function (questionPackage) {
            ensureOneEditorPackage(questionPackage);
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        vm.updateDailyListening = function () { vm.changeInTheProcessOfCreatingReadingTest(); };

        vm.addFindMistakesPackage = function () {
            if (!vm.isComprehensiveMode) { return; }
            var passage = vm.ieltsReadingTest.subQuestions[0];
            vm.insertPackageAfter(0, (passage.subQuestions || []).length - 1);
            var pack = passage.subQuestions[passage.subQuestions.length - 1];
            pack.type = 19;
            pack.question = 'Tìm và sửa lỗi trong đoạn văn.';
            if (!plainText(passage.question) && !vm.hasWritingTaskPackage() && !vm.isVideoBuilder()) { passage.type = 6; }
            vm.updateFindMistakes(0);
        };

        vm.updateFindMistakes = function (partIndex, countChanged) {
            if (countChanged) {
                getPartQuestions(partIndex).forEach(function (entry, index) { entry.question.ordinalNumber = index + 1; });
            }
            vm.preparePart(partIndex);
            vm.changeInTheProcessOfCreatingReadingTest();
            vm.refreshBuilderValidation();
        };

        vm.addDailyListeningPackage = function () {
            if (!vm.isComprehensiveMode) { return; }
            var passage = vm.ieltsReadingTest.subQuestions[0];
            vm.insertPackageAfter(0, (passage.subQuestions || []).length - 1);
            var pack = passage.subQuestions[passage.subQuestions.length - 1];
            pack.type = 18;
            vm.onReadingPackageTypeChange(pack, 0, passage.subQuestions.length - 1);
            // A listening-only test does not need a separate reference passage.
            if (!plainText(passage.question) && !vm.hasWritingTaskPackage() && !vm.isVideoBuilder()) { passage.type = 6; }
        };

        vm.appendOneEditorGap = function (questionPackage) {
            ensureOneEditorPackage(questionPackage);
            if (!questionPackage || !questionPackage.subQuestions || !questionPackage.subQuestions.length) {
                return;
            }
            var firstQuestion = questionPackage.subQuestions[0];
            var content = String(firstQuestion.question || '');
            firstQuestion.question = content + (content ? ' ' : '') + '}{SPACE}{';
            vm.changeInTheProcessOfCreatingReadingTest(questionPackage);
        };

        function getPartQuestions(partIndex) {
            var test = vm.ieltsReadingTest || {};
            var passage = (test.subQuestions || [])[partIndex];
            var result = [];
            angular.forEach((passage && passage.subQuestions) || [], function (questionPackage, packageIndex) {
                angular.forEach(questionPackage.subQuestions || [], function (question) {
                    result.push({question: question, questionPackage: questionPackage, packageIndex: packageIndex});
                });
            });
            return result;
        }

        function buildReadingTestValidation() {
            var test = vm.ieltsReadingTest || {};
            var result = {
                valid: true,
                issues: [],
                totalQuestions: 0,
                percent: 0,
                parts: []
            };

            function addIssue(message, target, partIndex) {
                result.issues.push({message: message, target: target, partIndex: partIndex});
            }

            if (!plainText(test.title)) {
                addIssue('Chưa nhập tên bài thi.', 'reading-builder-info');
            }
            if (vm.isListeningMode && !plainText(test.pronounce)) {
                addIssue('Bài Listening chưa có link audio chính.', 'reading-builder-info');
            }

            angular.forEach(readingPartRules, function (rule, partIndex) {
                var passage = (test.subQuestions || [])[partIndex] || {};
                var packages = passage.subQuestions || [];
                var questionEntries = getPartQuestions(partIndex);
                var numberMap = {};
                var missing = [];
                var partIssueStart = result.issues.length;
                var matchingHeadingQuestionCount = 0;

                result.totalQuestions += questionEntries.length;

                if (vm.isVideoBuilder()) {
                    if (!video.parseUrl(passage.videoUrl)) {
                        addIssue('Chưa nhập link video hợp lệ (YouTube, TikTok đầy đủ hoặc MP4/WebM/OGG).', 'reading-builder-part-1', partIndex);
                    }
                    packages.forEach(function (pack) {
                        (pack.subQuestions || []).forEach(function (child) {
                            if (child.videoAnswerSeconds != null && (!Number.isInteger(Number(child.videoAnswerSeconds)) ||
                                    child.videoAnswerSeconds < 1 || child.videoAnswerSeconds > 3600)) {
                                addIssue('Câu ' + child.ordinalNumber + ': thời gian trả lời phải từ 1 đến 3600 giây.', 'reading-builder-part-1', partIndex);
                            }
                        });
                        (Number(pack.type) === 1 ? (pack.subQuestions || []) : [pack]).forEach(function (item) {
                            var label = Number(pack.type) === 1 ? 'Câu ' + item.ordinalNumber : 'Nhóm ' + pack.ordinalNumber;
                            if (item.videoAnswerSeconds != null && (!Number.isInteger(Number(item.videoAnswerSeconds)) ||
                                    item.videoAnswerSeconds < 1 || item.videoAnswerSeconds > 3600)) {
                                addIssue(label + ': thời gian trả lời phải từ 1 đến 3600 giây.', 'reading-builder-part-1', partIndex);
                            }
                            if (item._videoTimeError || item.videoTimeSeconds == null || item.videoTimeSeconds < 0) {
                                addIssue(label + ': chưa nhập mốc video hợp lệ, ví dụ 01:30.', 'reading-builder-part-1', partIndex);
                            } else if (vm.videoDuration > 0 && item.videoTimeSeconds >= vm.videoDuration) {
                                addIssue(label + ': mốc phải nhỏ hơn thời lượng video (' + video.formatTime(vm.videoDuration) + ').', 'reading-builder-part-1', partIndex);
                            }
                        });
                    });
                }
                if (!vm.isWritingMode && !vm.isListeningMode && !vm.isVideoBuilder() && (!vm.isComprehensiveMode || Number(passage.type) !== 6) && !plainText(passage.question)) {
                    addIssue(vm.isComprehensiveMode ? 'Đang bật hiển thị văn bản nhưng chưa nhập nội dung.' :
                        rule.name + ': chưa nhập nội dung bài đọc.', 'reading-builder-part-' + (partIndex + 1), partIndex);
                }
                if (!vm.isFlexibleMode && !vm.isListeningMode && !passage.type) {
                    addIssue(rule.name + ': chưa chọn dạng hiển thị bài đọc.', 'reading-builder-part-' + (partIndex + 1), partIndex);
                }
                if (!packages.length) {
                    addIssue(rule.name + ': chưa có nhóm câu hỏi.', 'reading-builder-part-' + (partIndex + 1), partIndex);
                }

                angular.forEach(packages, function (questionPackage, packageIndex) {
                    var packageTarget = 'reading-builder-part-' + (partIndex + 1);
                    if (!questionPackage.type) {
                        addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': chưa chọn dạng câu hỏi.', packageTarget, partIndex);
                    }
                    if (vm.isWritingMode && Number(questionPackage.type) !== 16 && Number(questionPackage.type) !== 17) {
                        addIssue('IELTS Writing chỉ được dùng Writing Task 1 hoặc Writing Task 2.', packageTarget, partIndex);
                    }
                    var instruction = plainText(questionPackage.question);
                    if (!instruction || /Question\s*\?\s*to\s*\?/i.test(instruction)) {
                        addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': hướng dẫn vẫn đang để mẫu.', packageTarget, partIndex);
                    }
                    if (!(questionPackage.subQuestions || []).length) {
                        addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': chưa tạo câu hỏi.', packageTarget, partIndex);
                    }
                    if (Number(questionPackage.type) === 4) {
                        matchingHeadingQuestionCount += (questionPackage.subQuestions || []).length;
                    }
                    if (Number(questionPackage.type) === 19) {
                        var passageChoices = mistakes.parse(questionPackage.motherTongue);
                        var errorQuestions = questionPackage.subQuestions || [];
                        var seenChoices = {};
                        if (!vm.isComprehensiveMode || passageChoices.invalid || passageChoices.candidates.length <= errorQuestions.length) {
                            addIssue('Tìm và sửa lỗi: đánh dấu các vị trí hợp lệ, gồm ít nhất một vị trí đúng.', packageTarget, partIndex);
                        }
                        if (!errorQuestions.length || errorQuestions.some(function (question) {
                            var answer = (question.questionAnswers || [])[0];
                            var key = mistakes.decode(answer && answer.answer && answer.answer.answer);
                            if (!key || !key.text.trim() || key.text.length > 200 || !passageChoices.candidates[key.id - 1] || seenChoices[key.id]) { return true; }
                            seenChoices[key.id] = true;
                            return false;
                        })) {
                            addIssue('Tìm và sửa lỗi: chọn ít nhất một lỗi và nhập cách sửa cho từng lỗi.', packageTarget, partIndex);
                        }
                    }
                    if (Number(questionPackage.type) === 18) {
                        if (!vm.isComprehensiveMode) { addIssue('Daily Listening chỉ dùng trong test tổng hợp.', packageTarget, partIndex); }
                        if (!listening.parseUrl(questionPackage.pronounce)) { addIssue('Daily Listening: chưa có link audio hoặc YouTube hợp lệ.', packageTarget, partIndex); }
                        if (!String(questionPackage.motherTongue || '').trim()) { addIssue('Daily Listening: chưa nhập transcript.', packageTarget, partIndex); }
                        if (String(questionPackage.motherTongue || '').trim() && !listening.candidates(questionPackage.motherTongue).count) {
                            addIssue('Daily Listening: transcript chưa có từ phù hợp để tạo ô trống.', packageTarget, partIndex);
                        }
                    }
                    if (Number(questionPackage.type) === 11 && (questionPackage.subQuestions || []).length) {
                        var oneEditorContent = questionPackage.subQuestions[0].question;
                        var gapCount = vm.countOneEditorGaps(oneEditorContent, 11);
                        var expectedGapCount = questionPackage.subQuestions.length;
                        if (!plainText(oneEditorContent)) {
                            addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': chưa nhập nội dung vào editor chung.', packageTarget, partIndex);
                        } else if (gapCount !== expectedGapCount) {
                            addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': có ' + gapCount + ' ô điền từ nhưng cần đúng ' + expectedGapCount + ' ô.', packageTarget, partIndex);
                        }
                    }
                    if (Number(questionPackage.type) === 13 && (questionPackage.subQuestions || []).length) {
                        var completeListContent = questionPackage.subQuestions[0].question;
                        var completeListGapCount = vm.countOneEditorGaps(completeListContent);
                        var completeListQuestionCount = questionPackage.subQuestions.length;
                        var completeListAnswerCount = (questionPackage.subQuestions[0].questionAnswers || []).length;
                        if (!plainText(completeListContent)) {
                            addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': chưa nhập nội dung Complete List of Words.', packageTarget, partIndex);
                        } else if (completeListGapCount !== completeListQuestionCount) {
                            addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': có ' + completeListGapCount + ' ô kéo-thả nhưng cần đúng ' + completeListQuestionCount + ' ô.', packageTarget, partIndex);
                        }
                        if (completeListAnswerCount < completeListQuestionCount) {
                            addIssue(rule.name + ', nhóm ' + (packageIndex + 1) + ': danh sách từ phải có ít nhất ' + completeListQuestionCount + ' từ.', packageTarget, partIndex);
                        }
                    }
                });

                if (vm.isWritingMode) {
                    var writingTypeCounts = {};
                    angular.forEach(packages, function (questionPackage) {
                        var writingType = Number(questionPackage.type);
                        writingTypeCounts[writingType] = (writingTypeCounts[writingType] || 0) + 1;
                    });
                    if ((writingTypeCounts[16] || 0) > 1) {
                        addIssue('Chỉ được tạo tối đa một Writing Task 1 trong một bài.', 'reading-builder-part-1', partIndex);
                    }
                    if ((writingTypeCounts[17] || 0) > 1) {
                        addIssue('Chỉ được tạo tối đa một Writing Task 2 trong một bài.', 'reading-builder-part-1', partIndex);
                    }
                }

                if (!vm.isFlexibleMode && matchingHeadingQuestionCount > 0) {
                    var headingPlaceholderCount = countHeadingPlaceholders(passage.question);
                    if (headingPlaceholderCount !== matchingHeadingQuestionCount) {
                        addIssue(rule.name + ': Matching Heading có ' + headingPlaceholderCount +
                            ' vị trí }{HEADING}{ nhưng cần đúng ' + matchingHeadingQuestionCount +
                            ' vị trí, đặt ngay sau nhãn Section A, B, C...',
                            'reading-builder-part-' + (partIndex + 1), partIndex);
                    }
                }

                angular.forEach(questionEntries, function (entry) {
                    var question = entry.question || {};
                    var number = parseInt(question.ordinalNumber, 10);
                    var questionTarget = 'reading-builder-part-' + (partIndex + 1);
                    if (!number || number < rule.start || (!vm.isFlexibleMode && number > rule.end)) {
                        addIssue(vm.isFlexibleMode ? 'Số thứ tự câu hỏi phải bắt đầu từ 1.' :
                            rule.name + ': có số câu ngoài khoảng ' + rule.start + '–' + rule.end + '.', questionTarget, partIndex);
                    } else if (numberMap[number]) {
                        addIssue(rule.name + ': câu ' + number + ' bị trùng.', questionTarget, partIndex);
                    } else {
                        numberMap[number] = true;
                    }

                    var questionText = plainText(question.question);
                    if (Number(entry.questionPackage.type) !== 11 && Number(entry.questionPackage.type) !== 18 && Number(entry.questionPackage.type) !== 13 && (!questionText || /^Question number\s*\d*$/i.test(questionText))) {
                        addIssue('Câu ' + (number || '?') + ': chưa nhập nội dung câu hỏi.', questionTarget, partIndex);
                    }

                    var answers = question.questionAnswers || [];
                    if (!answers.length) {
                        addIssue('Câu ' + (number || '?') + ': chưa có đáp án.', questionTarget, partIndex);
                    } else {
                        var hasBlankAnswer = false;
                        var correctAnswerCount = 0;
                        angular.forEach(answers, function (answer) {
                            var answerText = answer && answer.answer ? plainText(answer.answer.answer) : '';
                            hasBlankAnswer = hasBlankAnswer || !answerText || answerText.toLowerCase() === 'hihi';
                            if (answer.correct === true) {
                                correctAnswerCount++;
                            }
                        });
                        if (hasBlankAnswer) {
                            addIssue('Câu ' + (number || '?') + ': còn đáp án để trống.', questionTarget, partIndex);
                        }
                        if (correctAnswerCount === 0) {
                            addIssue('Câu ' + (number || '?') + ': chưa đánh dấu đáp án đúng.', questionTarget, partIndex);
                        } else if ((Number(entry.questionPackage.type) === 5 || Number(entry.questionPackage.type) === 7) && correctAnswerCount < 2) {
                            addIssue('Câu ' + (number || '?') + ': dạng nhiều đáp án cần đánh dấu ít nhất 2 đáp án đúng.', questionTarget, partIndex);
                        } else if (Number(entry.questionPackage.type) !== 2 && Number(entry.questionPackage.type) !== 3 &&
                            Number(entry.questionPackage.type) !== 5 && Number(entry.questionPackage.type) !== 7 &&
                            Number(entry.questionPackage.type) !== 11 && Number(entry.questionPackage.type) !== 18 && correctAnswerCount > 1) {
                            addIssue('Câu ' + (number || '?') + ': dạng này chỉ nên có 1 đáp án đúng.', questionTarget, partIndex);
                        }
                    }
                });

                if (vm.isFlexibleMode) {
                    for (var comprehensiveNumber = 1; comprehensiveNumber <= questionEntries.length; comprehensiveNumber++) {
                        if (!numberMap[comprehensiveNumber]) { missing.push(comprehensiveNumber); }
                    }
                } else {
                    for (var number = rule.start; number <= rule.end; number++) {
                        if (!numberMap[number]) {
                            missing.push(number);
                        }
                    }
                }
                if (missing.length) {
                    addIssue(rule.name + ': thiếu câu ' + missing.join(', ') + '.', 'reading-builder-part-' + (partIndex + 1), partIndex);
                }

                result.parts.push({
                    name: rule.name,
                    count: questionEntries.length,
                    expected: vm.isFlexibleMode ? questionEntries.length : rule.end - rule.start + 1,
                    missing: missing,
                    issueCount: result.issues.length - partIssueStart
                });
            });

            result.valid = result.issues.length === 0 && (vm.isFlexibleMode ? result.totalQuestions > 0 : result.totalQuestions === 40);
            var completedChecks = Math.max(0, 5 - Math.min(5, result.issues.length));
            result.percent = vm.isFlexibleMode ? (result.valid ? 100 : Math.min(95, result.totalQuestions ? 70 + completedChecks * 5 : completedChecks * 5)) :
                Math.min(100, Math.round(((result.totalQuestions / 40) * 80) + ((completedChecks / 5) * 20)));
            return result;
        }

        vm.refreshBuilderValidation = function () {
            vm.builderValidation = buildReadingTestValidation();
            return vm.builderValidation;
        };

        vm.goToBuilderTarget = function (target) {
            var element = document.getElementById(target);
            if (!element) {
                return;
            }
            if (!element.hasAttribute('tabindex')) { element.setAttribute('tabindex', '-1'); }
            try { element.focus({preventScroll: true}); } catch (ignoreFocusOptions) { element.focus(); }
            element.scrollIntoView({behavior: 'smooth', block: 'start'});
            angular.element(element).addClass('reading-builder-focus');
            $timeout(function () {
                angular.element(element).removeClass('reading-builder-focus');
            }, 1400);
        };

        vm.goToBuilderStep = function (stepIndex) {
            if (stepIndex === 4) {
                vm.openBuilderReviewModal();
                return;
            }
            if (stepIndex === 2 && vm.createPassageNumber < 2) {
                vm.createPassageNumber = 2;
            }
            if (stepIndex >= 3) {
                vm.createPassageNumber = 3;
            }
            $timeout(function () {
                vm.goToBuilderTarget(vm.builderSteps[stepIndex].target);
            });
        };

        vm.continueBuilder = function () {
            if (!flushBuilderEditors()) { return; }
            var validation = vm.refreshBuilderValidation();
            if (validation.issues.length) {
                vm.goToBuilderTarget(validation.issues[0].target);
            } else {
                vm.openBuilderReviewModal();
            }
        };

        vm.openBuilderReviewModal = function () {
            if (!flushBuilderEditors()) { return; }
            vm.refreshBuilderValidation();
            vm.showBuilderReview = true;
        };

        vm.closeBuilderReviewModal = function () {
            vm.showBuilderReview = false;
        };

        vm.toggleBuilderReview = function () {
            if (vm.showBuilderReview) {
                vm.closeBuilderReviewModal();
            } else {
                vm.openBuilderReviewModal();
            }
        };

        vm.openBuilderIssue = function (issue) {
            if (!issue || !issue.target) { return; }
            vm.closeBuilderReviewModal();
            $timeout(function () {
                vm.goToBuilderTarget(issue.target);
            }, 120);
        };

        vm.saveDraftReadingTest = function () {
            if (!flushBuilderEditors()) { return; }
            if ((vm.catalogStatusUpdating || {})[(vm.ieltsReadingTest || {}).id]) { return vm.saveReadingTest('draft'); }
            vm.ieltsReadingTest.status = 6;
            vm.refreshBuilderValidation();
            return vm.saveReadingTest('draft');
        };

        function clearOldReadingPreviews() {
            var previewPrefix = 'ieltsReadingPreview-';
            var keysToRemove = [];
            try {
                for (var storageIndex = 0; storageIndex < $window.localStorage.length; storageIndex++) {
                    var storageKey = $window.localStorage.key(storageIndex);
                    if (storageKey && storageKey.indexOf(previewPrefix) === 0) {
                        keysToRemove.push(storageKey);
                    }
                }
                angular.forEach(keysToRemove, function (storageKey) {
                    $window.localStorage.removeItem(storageKey);
                });
            } catch (ignorePreviewCleanupError) {
                // The following setItem call will show the useful error if storage is unavailable.
            }
        }

        vm.exportTestWord = function (item) {
            if (vm.exportingWord || vm.savingReadingTest || vm.importingReadingTest || vm.catalogMovePending ||
                (item && ((vm.catalogStatusUpdating || {})[item.id] || (vm.catalogTitleUpdating || {})[item.id]))) { return; }
            if (!item && !flushBuilderEditors()) { return; }
            vm.exportingWord = true;
            vm.exportingWordId = item ? item.id : null;
            // Catalog rows omit the question tree; the editor exports a snapshot of unsaved changes.
            var request = item ? service.getOne(item.id) : $q.when(angular.copy(vm.ieltsReadingTest));
            return request.then(function (test) {
                if (!test || (item && !test.id)) { throw new Error('Không tải được nội dung bài để xuất Word.'); }
                return wordExport.open(angular.copy(test), {testMode: vm.folderTestMode});
            }).catch(function (error) {
                if (error === 'cancel' || error === 'backdrop click' || error === 'escape key press') { return; }
                toastr.error((error && error.message) || 'Không tải được nội dung bài để xuất Word. Bạn có thể thử lại.', 'Xuất Word');
            }).finally(function () {
                vm.exportingWord = false;
                vm.exportingWordId = null;
            });
        };

        vm.previewReadingTest = function (partIndex) {
            if (!flushBuilderEditors()) { return; }
            var maximumPreviewPart = vm.isFlexibleMode ? 1 : (vm.isListeningMode ? 4 : 3);
            var targetPart = Math.max(1, Math.min(maximumPreviewPart, parseInt(partIndex, 10) || 1));
            var previewKey = 'ieltsReadingPreview-' + new Date().getTime();
            var previewStorage = 'local';
            var previewJson;
            clearOldReadingPreviews();
            try {
                previewJson = angular.toJson(vm.ieltsReadingTest);
                $window.localStorage.setItem(previewKey, previewJson);
            } catch (previewStorageError) {
                try {
                    previewStorage = 'session';
                    $window.sessionStorage.setItem(previewKey, previewJson || angular.toJson(vm.ieltsReadingTest));
                } catch (sessionPreviewStorageError) {
                    toastr.error('Không thể tạo dữ liệu Preview trên trình duyệt này.', 'Không thể mở Preview');
                    return;
                }
            }
            var baseElement = document.getElementsByTagName('base')[0];
            var appBaseUrl = baseElement ? baseElement.href : ($window.location.protocol + '//' + $window.location.host + '/');
            var previewRoute = vm.isComprehensiveMode ? 'comprehensive_test/' :
                (vm.isWritingMode ? 'ielts_writing_actual_test/' : (vm.isListeningMode ? 'ielts_listening_actual_test/' : 'ielts_reading_actual_test/'));
            var previewUrl = appBaseUrl.replace(/\/?$/, '/') + previewRoute + 'preview-local' +
                '?preview=1&previewPart=' + targetPart + '&previewKey=' + encodeURIComponent(previewKey) +
                '&previewStorage=' + previewStorage;
            var previewWindow = $window.open(previewUrl, '_blank');
            if (!previewWindow) {
                (previewStorage === 'session' ? $window.sessionStorage : $window.localStorage).removeItem(previewKey);
                toastr.warning('Trình duyệt đang chặn cửa sổ xem trước. Vui lòng cho phép pop-up.', 'Không thể mở Preview');
            }
        };

        vm.publishReadingTest = function () {
            if (!flushBuilderEditors()) { return; }
            if ((vm.catalogStatusUpdating || {})[(vm.ieltsReadingTest || {}).id]) { return vm.saveReadingTest('publish'); }
            var validation = vm.refreshBuilderValidation();
            if (!validation.valid) {
                toastr.warning('Bài thi còn ' + validation.issues.length + ' mục cần hoàn thiện.', 'Chưa thể xuất bản');
                vm.openBuilderReviewModal();
                return;
            }
            vm.ieltsReadingTest.status = 7;
            return vm.saveReadingTest('publish');
        };

        vm.preparePart = function (partIndex) {
            var rule = readingPartRules[partIndex];
            var used = {};
            angular.forEach(getPartQuestions(partIndex), function (entry) {
                used[parseInt(entry.question.ordinalNumber, 10)] = true;
            });
            var next = rule.start;
            while ((vm.isFlexibleMode || next <= rule.end) && used[next]) {
                next++;
            }
            vm.fromQuestion = vm.isFlexibleMode ? next : (next <= rule.end ? next : rule.end);
            vm.toQuestion = vm.fromQuestion;
            vm.numberOfAnswers = vm.numberOfAnswers > 0 ? vm.numberOfAnswers : 4;
            vm.createPackage = true;
            vm.createPassageNumber = Math.max(vm.createPassageNumber, partIndex + 1);
        };

        function validateQuestionRange(partIndex) {
            var rule = readingPartRules[partIndex];
            var from = parseInt(vm.fromQuestion, 10);
            var to = parseInt(vm.toQuestion, 10);
            if (!from || !to || from > to) {
                toastr.warning('Số câu bắt đầu phải nhỏ hơn hoặc bằng số câu kết thúc.', 'Kiểm tra khoảng câu');
                return false;
            }
            if (from < rule.start || (!vm.isFlexibleMode && to > rule.end)) {
                toastr.warning(rule.name + ' chỉ được dùng câu ' + rule.start + '–' + rule.end + '.', 'Sai khoảng câu');
                return false;
            }
            var used = {};
            angular.forEach(getPartQuestions(partIndex), function (entry) {
                used[parseInt(entry.question.ordinalNumber, 10)] = true;
            });
            for (var number = from; number <= to; number++) {
                if (used[number]) {
                    toastr.warning('Câu ' + number + ' đã tồn tại. Không thể tạo trùng số câu.', 'Trùng câu hỏi');
                    return false;
                }
            }
            if (parseInt(vm.numberOfAnswers, 10) <= 0) {
                toastr.warning('Mỗi câu phải có ít nhất 1 đáp án.', 'Kiểm tra đáp án');
                return false;
            }
            return true;
        }

        function isHavingQuestions (ieltsReadingTest) {
            ensureListeningBuilderParts(ieltsReadingTest);
            var passages = ieltsReadingTest.subQuestions;

            if(passages != null && passages.length){
                vm.createPassageNumber = vm.isFlexibleMode ? 1 : Math.min(passages.length, vm.isListeningMode ? 4 : 3);
                // var packagesForPassage2 = ieltsReadingTest.subQuestions[1].subQuestions;
                for(var i = 0; i< passages.length; i++){
                    var packages = passages[i].subQuestions;
                    if(packages != null){
                        for(var j = 0; j < packages.length; j++){
                            var questions = packages[j].subQuestions;
                            ensureOneEditorPackage(packages[j]);
                            ensureCompleteListPackage(packages[j]);
                            ensureSharedChoicePackage(packages[j]);
                            if(questions != null && questions.length > 0){
                                packages[j].isHaveChildren = true;
                            } else {
                                packages[j].isHaveChildren = false;
                            }
                            console.log(packages[j].isHaveChildren);
                        }
                        
                    }
                }

            }
        }

        vm.highestOrdinalNumberPassage = 0;
        vm.highestOrdinalNumberPackageForPassage1 = 0;
        vm.highestOrdinalNumberQuestionForPassage1 = 0;
        vm.highestOrdinalNumberQuestionAnswerForPassage1 = 0;

        vm.highestOrdinalNumberPackageForPassage2 = 0;
        vm.highestOrdinalNumberQuestionForPassage2 = 0;
        vm.highestOrdinalNumberQuestionAnswerForPassage2 = 0;

        vm.highestOrdinalNumberPackageForPassage3 = 0;
        vm.highestOrdinalNumberQuestionForPassage3 = 0;
        vm.highestOrdinalNumberQuestionAnswerForPassage3 = 0;

        vm.isShowConfigureQuestion = false;

        function getHighestOrdinalNumber(objects) {
            var temp = 0;
            if(objects != null){ //Passage
                for(var i = 0; i < objects.length; i++){
                    if(objects[i].ordinalNumber != null && objects[i].ordinalNumber > temp){
                        temp = objects[i].ordinalNumber;
                    }
                }
            }
            return temp;
        }

        function createReadingQuestionPackage() {
            return {
                question: example,
                questionType: {
                    code: 'IELTSRTQ',
                    id: 18,
                    name: 'IELTS Reading Test Package'
                },
                ordinalNumber: 0,
                subQuestions: [],
                isHaveChildren: false
            };
        }

        function renumberReadingPackages(partIndex) {
            var passage = (vm.ieltsReadingTest.subQuestions || [])[partIndex];
            angular.forEach((passage && passage.subQuestions) || [], function (questionPackage, packageIndex) {
                questionPackage.ordinalNumber = packageIndex + 1;
            });
        }

        vm.insertPackageAfter = function (partIndex, packageIndex) {
            var passage = (vm.ieltsReadingTest.subQuestions || [])[partIndex];
            if (!passage) {
                return;
            }
            vm.isShowConfigureQuestion = true;
            vm.createPackage = true;
            passage.subQuestions = passage.subQuestions || [];
            var insertIndex = Math.max(0, Math.min(passage.subQuestions.length, Number(packageIndex) + 1));
            var questionPackage = createReadingQuestionPackage();
            if (vm.isWritingMode) {
                var hasTaskOne = passage.subQuestions.some(function (pack) { return Number(pack.type) === 16; });
                var hasTaskTwo = passage.subQuestions.some(function (pack) { return Number(pack.type) === 17; });
                questionPackage.type = hasTaskOne && !hasTaskTwo ? 17 : 16;
            }
            passage.subQuestions.splice(insertIndex, 0, questionPackage);
            renumberReadingPackages(partIndex);
            if (vm.isWritingMode) { vm.onReadingPackageTypeChange(questionPackage, partIndex, insertIndex); }
            vm.preparePart(partIndex);
            vm.refreshBuilderValidation();
        };

        vm.addQuestionForPart = function (partIndex, packageIndex) {
            if (!validateQuestionRange(partIndex)) {
                return;
            }
            var passage = (vm.ieltsReadingTest.subQuestions || [])[partIndex];
            var questionPackage = passage && passage.subQuestions && passage.subQuestions[packageIndex];
            if (!questionPackage || !validateCompleteListOptionCount(questionPackage)) {
                return;
            }
            if (vm.tempAnswers.length !== parseInt(vm.numberOfAnswers, 10)) {
                vm.createTempAnswers(packageIndex);
            }
            for (var questionNumber = vm.fromQuestion; questionNumber <= vm.toQuestion; questionNumber++) {
                var question = {
                    question: 'Question number ' + questionNumber,
                    questionType: {
                        code: 'IELTSRTQ',
                        id: 19,
                        name: 'IELTS Reading Test Question'
                    },
                    ordinalNumber: questionNumber,
                    subQuestions: [],
                    questionAnswers: []
                };
                angular.forEach(vm.tempAnswers, function (tempAnswer, answerIndex) {
                    var answer = angular.copy(tempAnswer);
                    answer.ordinalNumberQuestionAnswer = answerIndex + 1;
                    question.questionAnswers.push(answer);
                });
                questionPackage.subQuestions.push(question);
            }
            ensureOneEditorPackage(questionPackage);
            ensureCompleteListPackage(questionPackage);
            ensureSharedChoicePackage(questionPackage);
            questionPackage.isHaveChildren = true;
            vm.getOrdinalNumber(vm.ieltsReadingTest);
            vm.refreshBuilderValidation();
        };

        vm.getOrdinalNumberPassage3 = function (ieltsReadingTest){
            vm.highestOrdinalNumberPackageForPassage3 = 0;
            vm.highestOrdinalNumberQuestionForPassage3 = 0;
            if(ieltsReadingTest!= null){
                var passages = ieltsReadingTest.subQuestions;
                vm.highestOrdinalNumberPassage = getHighestOrdinalNumber(passages);
                console.log('highest for passages: ' + vm.highestOrdinalNumberPassage);

                if(passages != null){
                    var packagesForPassage2 = ieltsReadingTest.subQuestions[1].subQuestions;
                    var packagesForPassage3 = ieltsReadingTest.subQuestions[2].subQuestions;
                    vm.highestOrdinalNumberPackageForPassage3 = getHighestOrdinalNumber(packagesForPassage3);
                    // vm.highestOrdinalNumberPackageForPassage2 = vm.highestOrdinalNumberPackageForPassage2 + vm.highestOrdinalNumberPackageForPassage1;

                    console.log('highest orinal number packages for passage 3: ' + vm.highestOrdinalNumberPackageForPassage3);
                    if(packagesForPassage3 != null){
                        var temp = 0;
                        for(var i = 0; i < ieltsReadingTest.subQuestions[2].subQuestions.length; i++){
                            var questionsForPassage3 = ieltsReadingTest.subQuestions[2].subQuestions[i].subQuestions;
                            temp = getHighestOrdinalNumber(questionsForPassage3);

                            if(vm.highestOrdinalNumberQuestionForPassage3 < temp){
                                vm.highestOrdinalNumberQuestionForPassage3 = temp;
                            }
                        }
                        console.log('highest orinal number questions for passage 3: ' + vm.highestOrdinalNumberQuestionForPassage3);
                    }else {
                        vm.highestOrdinalNumberQuestionForPassage3 = 0;
                    }
                }else {
                    vm.highestOrdinalNumberPackageForPassage3 = 0;
                    // vm.highestOrdinalNumberPackageForPassage1 = 0;
                }
            }else {
                vm.highestOrdinalNumberPassage = 0;
                vm.highestOrdinalNumberPackageForPassage3 = 0;
                // vm.highestOrdinalNumberPackageForPassage1 = 0;
            }

        };

        vm.getOrdinalNumberPassage2 = function (ieltsReadingTest){
            vm.highestOrdinalNumberPackageForPassage2 = 0;
            vm.highestOrdinalNumberQuestionForPassage2 = 0;
            if(ieltsReadingTest!= null){
                var passages = ieltsReadingTest.subQuestions;
                vm.highestOrdinalNumberPassage = getHighestOrdinalNumber(passages);
                console.log('highest for passages: ' + vm.highestOrdinalNumberPassage);

                if(passages != null){
                    var packagesForPassage2 = ieltsReadingTest.subQuestions[1].subQuestions;
                    var packagesForPassage1 = ieltsReadingTest.subQuestions[0].subQuestions;
                    vm.highestOrdinalNumberPackageForPassage2 = getHighestOrdinalNumber(packagesForPassage2);
                    // vm.highestOrdinalNumberPackageForPassage2 = vm.highestOrdinalNumberPackageForPassage2 + vm.highestOrdinalNumberPackageForPassage1;

                    console.log('highest orinal number packages for passage 2: ' + vm.highestOrdinalNumberPackageForPassage2);
                    if(packagesForPassage2 != null){
                        var temp = 0;
                        for(var i = 0; i < ieltsReadingTest.subQuestions[1].subQuestions.length; i++){
                            var questionsForPassage2 = ieltsReadingTest.subQuestions[1].subQuestions[i].subQuestions;
                            temp = getHighestOrdinalNumber(questionsForPassage2);

                            if(vm.highestOrdinalNumberQuestionForPassage2 < temp){
                                vm.highestOrdinalNumberQuestionForPassage2 = temp;
                            }
                        }
                        console.log('highest orinal number questions for passage 2: ' + vm.highestOrdinalNumberQuestionForPassage2);
                        vm.highestOrdinalNumberQuestionForPassage3 = vm.highestOrdinalNumberQuestionForPassage2;
                    }else {
                        vm.highestOrdinalNumberQuestionForPassage2 = 0;
                    }
                }else {
                    vm.highestOrdinalNumberPackageForPassage2 = 0;
                    // vm.highestOrdinalNumberPackageForPassage1 = 0;
                }
            }else {
                vm.highestOrdinalNumberPassage = 0;
                vm.highestOrdinalNumberPackageForPassage2 = 0;
                // vm.highestOrdinalNumberPackageForPassage1 = 0;
            }
            vm.getOrdinalNumberPassage3(ieltsReadingTest);
        };

        vm.getOrdinalNumber = function (ieltsReadingTest){
            vm.highestOrdinalNumberPackageForPassage1 = 0;
            vm.highestOrdinalNumberQuestionForPassage1 = 0;
            if(ieltsReadingTest!= null){
                var passages = ieltsReadingTest.subQuestions;
                vm.highestOrdinalNumberPassage = getHighestOrdinalNumber(passages);
                console.log('highest for passages: ' + vm.highestOrdinalNumberPassage);

                if(passages != null){
                    var packagesForPassage1 = ieltsReadingTest.subQuestions[0].subQuestions;
                    vm.highestOrdinalNumberPackageForPassage1 = getHighestOrdinalNumber(packagesForPassage1);
                    console.log('highest orinal number packages for passage 1: ' + vm.highestOrdinalNumberPackageForPassage1);
                    if(packagesForPassage1 != null){
                        var temp = 0;
                        for(var i = 0; i < ieltsReadingTest.subQuestions[0].subQuestions.length; i++){
                            var questionsForPassage1 = ieltsReadingTest.subQuestions[0].subQuestions[i].subQuestions;
                            temp = getHighestOrdinalNumber(questionsForPassage1);
                            if(vm.highestOrdinalNumberQuestionForPassage1 < temp){
                                vm.highestOrdinalNumberQuestionForPassage1 = temp;
                            }
                        }
                        console.log('highest orinal number questions for passage 1: ' + vm.highestOrdinalNumberQuestionForPassage1);
                        vm.highestOrdinalNumberQuestionForPassage2 = vm.highestOrdinalNumberQuestionForPassage1;
                    }else {
                        vm.highestOrdinalNumberQuestionForPassage1 = 0;
                    }
                }else {
                    vm.highestOrdinalNumberPackageForPassage1 = 0;
                    vm.highestOrdinalNumberPackageForPassage1 = 0;
                }
            }else {
                vm.highestOrdinalNumberPassage = 0;
                vm.highestOrdinalNumberPackageForPassage1 = 0;
                // vm.highestOrdinalNumberPackageForPassage1 = 0;
            }
            // vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage1 + 1;
            // vm.toQuestion = vm.fromQuestion + 1;
            // if(vm.fromQuestion > 0){
            //     vm.disableFromQuestion = true;
            // }
            // example = '<p class="bold"><strong>Question '+ vm.fromQuestion + ' to '+ vm.toQuestion + '</strong></p><p>Choose <strong>TRUE&nbsp;</strong>if the statement agrees with the information in the text, choose <strong>FALSE</strong> if the statement disagrees with the information in the text, or choose <strong>NOT GIVEN</strong> if there is no information on this</p>';
            vm.getOrdinalNumberPassage2(ieltsReadingTest);
        };

        $scope.editCreateIELTSReadingTest= function (id) {
            if ((vm.catalogStatusUpdating || {})[id] || vm.catalogMovePending) { return; }
            vm.createPackage = true;
            vm.isShowConfigureQuestion = false;

            // console.log(vm.ieltsReadingTest.subQuestions[0]);
            service.getOne(id).then(function (data) {
                vm.ieltsReadingTest = ensureComprehensiveBuilder(ensureListeningBuilderParts(data));
                vm.comprehensiveContentMode = vm.ieltsReadingTest.subQuestions[0].videoUrl ? 'VIDEO' : 'TEXT';
                vm.savedBuilderVideoLink = null;
                vm.builderVideoSeconds = vm.videoDuration = 0;
                vm.selectedTestFolderId = vm.ieltsReadingTest.testFolderId || null;
                vm.getOrdinalNumber(vm.ieltsReadingTest);

                isHavingQuestions(vm.ieltsReadingTest);

                if(vm.createPassageNumber == 1){
                    vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage1 + 1;
                    // vm.toQuestion = vm.fromQuestion + 1;
                    if(vm.fromQuestion > 0){
                        vm.disableFromQuestion = true;
                    }
                }
                if(vm.createPassageNumber == 2){
                    vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage2 + 1;
                    // vm.toQuestion = vm.fromQuestion + 1;
                    if(vm.fromQuestion > 0){
                        vm.disableFromQuestion = true;
                    }
                }

                if(vm.createPassageNumber == 3){
                    vm.fromQuestion = vm.highestOrdinalNumberQuestionForPassage3 + 1;
                    // vm.toQuestion = vm.fromQuestion + 1;
                    if(vm.fromQuestion > 0){
                        vm.disableFromQuestion = true;
                    }
                }

                vm.refreshBuilderValidation();
            }, function failure() {
                toastr.error('Có lỗi xảy ra khi thêm mới một tài khoản.', 'Thông báo');
            });
        };

        //the process of creating

        //passage 1
        vm.createPackage = false;
        vm.startCreateQuestionForPassage1 = function () {
            if(vm.ieltsReadingTest.title == null || vm.ieltsReadingTest.title == ""){
                toastr.warning('Please fill in the title.', 'Thông báo');
                return;
            }
            vm.createPackage = true;
            if (!vm.ieltsReadingTest.subQuestions[0].subQuestions.length) {
                vm.addPackageForPassage1();
            }

            // vm.saveReadingTest();
        };

        //configure question answer
        vm.tempAnswers = [];
        vm.numberOfAnswers = 1;
        vm.fromQuestion = 1;
        vm.toQuestion = 0;
        vm.disableFromQuestion = false;

        vm.createTempAnswers = function (index) {
            if(vm.numberOfAnswers <= 0){
                toastr.warning('number of answers must be higher than 0.', 'Thông báo');
                // vm.toQuestion = vm.fromQuestion + 1;
                return;
            }

            console.log('for package: ' + (index+1));
            vm.tempAnswers = [];
            for(var i = 0; i < vm.numberOfAnswers; i++){
                var item = {
                    answer: {
                        answer:''
                    },
                    question: {},
                    ordinalNumberQuestionAnswer : 0,
                    correct: false,
                    i:i,
                    packageNumber: index
                };
                vm.tempAnswers.push(item);
            }
        };

        vm.validateFromToQuestion = function () {
            if(vm.fromQuestion > vm.toQuestion){
                toastr.warning('to Question must be higher than from Question.', 'Thông báo');
                // vm.toQuestion = vm.fromQuestion + 1;
                return;
            }
        };

        function validateCompleteListOptionCount(questionPackage) {
            if (!questionPackage || Number(questionPackage.type) !== 13) {
                return true;
            }
            var questionCount = (parseInt(vm.toQuestion, 10) - parseInt(vm.fromQuestion, 10)) + 1;
            var optionCount = parseInt(vm.numberOfAnswers, 10) || 0;
            if (optionCount < questionCount) {
                toastr.warning('Complete List of Words cần ít nhất ' + questionCount + ' từ: ' +
                    questionCount + ' đáp án đúng trước, sau đó mới đến các từ nhiễu.', 'Thiếu từ trong danh sách');
                return false;
            }
            return true;
        }

        vm.addQuestionForPassage1 = function (index) {
            if (!validateQuestionRange(0)) {
                return;
            }

            if (!validateCompleteListOptionCount(vm.ieltsReadingTest.subQuestions[0].subQuestions[index])) {
                return;
            }

            if (vm.tempAnswers.length !== parseInt(vm.numberOfAnswers, 10)) {
                vm.createTempAnswers(index);
            }

            for(var i = vm.fromQuestion; i <= vm.toQuestion; i++){
                var item = {
                    question: 'Question number ',
                    questionType : {
                        code: 'IELTSRTQ',
                        id: 19,
                        name: 'IELTS Reading Test Question'
                    },
                    ordinalNumber: 0,
                    subQuestions: [],
                    questionAnswers: []
                };
                item.question = item.question +  i;
                item.ordinalNumber = i;
                // vm.ordinalNumberForQuestion = vm.ordinalNumberForQuestion + 1;

                if(vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions == null){
                    vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions = [];//question
                }

                vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions.push(item);

                for(var  j = 0; j < vm.tempAnswers.length; j++){
                    vm.tempAnswers[j].ordinalNumberQuestionAnswer = j + 1;
                    item.questionAnswers.push(angular.copy(vm.tempAnswers[j]));
                }

                // item.questionAnswers = tempAnswers;
            }
            ensureOneEditorPackage(vm.ieltsReadingTest.subQuestions[0].subQuestions[index]);
            ensureCompleteListPackage(vm.ieltsReadingTest.subQuestions[0].subQuestions[index]);
            ensureSharedChoicePackage(vm.ieltsReadingTest.subQuestions[0].subQuestions[index]);
            vm.ieltsReadingTest.subQuestions[0].subQuestions[index].isHaveChildren = true;
            vm.getOrdinalNumber(vm.ieltsReadingTest);
            vm.refreshBuilderValidation();




            //
            // var item = {
            //     question: 'Question number ',
            //     questionType : {
            //         code: 'IELTSRTQ',
            //         id: 19,
            //         name: 'IELTS Reading Test Question'
            //     },
            //     ordinalNumber: 0,
            //     subQuestions: [],
            //     questionAnswers: []
            // };
            // item.question = item.question +  (vm.highestOrdinalNumberQuestionForPassage1 + 1);
            // item.ordinalNumber = vm.highestOrdinalNumberQuestionForPassage1 + 1;
            // // vm.ordinalNumberForQuestion = vm.ordinalNumberForQuestion + 1;
            //
            // if(vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions == null){
            //     vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions = [];//question
            // }
            //
            // vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions.push(item);
            //
            // item.questionAnswers = tempAnswers;
            //
            //
            // vm.saveReadingTest();
        };
        


        vm.addAnswerForQuestionForPassage1 = function(index,items,type){
            var item = {
                answer: {
                    answer:'hihi'
                },
                question: {},
                ordinalNumberQuestionAnswer : 0
            };

            item.question.id = vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].id;
            // item.ordinalNumber =

            if(vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].questionAnswers == null){
                vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].questionAnswers = [];
            }
            var tempOrdinalNumber = 0;

            for(var i = 0; i< vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].questionAnswers.length; i++){
                if(vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].questionAnswers[i].ordinalNumberQuestionAnswer > tempOrdinalNumber){
                    tempOrdinalNumber = vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].questionAnswers[i].ordinalNumberQuestionAnswer;
                }
            }
            item.ordinalNumberQuestionAnswer = tempOrdinalNumber + 1;

            vm.ieltsReadingTest.subQuestions[0].subQuestions[vm.highestOrdinalNumberPackageForPassage1 - 1].subQuestions[index].questionAnswers.push(item);
            console.log('ordinal number for answer: ' + item.ordinalNumberQuestionAnswer);

            // vm.saveReadingTest();
        };

        vm.addPackageForPassage1 = function () {
            vm.isShowConfigureQuestion = true;

            var item = {
                question: example,
                questionType : {
                    code: 'IELTSRTQ',
                    id: 18,
                    name: 'IELTS Reading Test Package'
                },
                ordinalNumber: 0,
                subQuestions: [],
                isHaveChildren: false
            };

            console.log(item.ordinalNumber);

            if(vm.ieltsReadingTest.subQuestions[0].subQuestions == null){
                vm.ieltsReadingTest.subQuestions[0].subQuestions = [];
            }

            item.ordinalNumber = getHighestOrdinalNumber(vm.ieltsReadingTest.subQuestions[0].subQuestions) + 1;

            vm.ieltsReadingTest.subQuestions[0].subQuestions.push(item);
            vm.preparePart(0);
            vm.refreshBuilderValidation();

            // vm.saveReadingTest();

        };

        // vm.isStartCreatePassage2 = false;
        vm.startCreatePassage2 = function () {
            // vm.isStartCreatePassage2 = true;
            vm.createPassageNumber = 2;
            vm.createPackage = true;
            if (!vm.ieltsReadingTest.subQuestions[1].subQuestions.length) {
                vm.addPackageForPassage2();
            }
        };

        //passage 2
        vm.createPackagePassage2 = false;

        vm.startCreateQuestionForPassage2 = function () {
            if(vm.ieltsReadingTest.title == null || vm.ieltsReadingTest.title == ""){
                toastr.warning('Please fill in the title.', 'Thông báo');
                return;
            }
            vm.createPackage = true;

            // vm.saveReadingTest();
        };


        // vm.numberFrom = 0;
        // vm.numberTo= 0;

        vm.addQuestionForPassage2 = function (index) {
            if (!validateQuestionRange(1)) {
                return;
            }
            if (!validateCompleteListOptionCount(vm.ieltsReadingTest.subQuestions[1].subQuestions[index])) {
                return;
            }
            if (vm.tempAnswers.length !== parseInt(vm.numberOfAnswers, 10)) {
                vm.createTempAnswers(index);
            }
            for(var i = vm.fromQuestion; i <= vm.toQuestion; i++){
                var item = {
                    question: 'Question number ',
                    questionType : {
                        code: 'IELTSRTQ',
                        id: 19,
                        name: 'IELTS Reading Test Question'
                    },
                    ordinalNumber: 0,
                    subQuestions: [],
                    questionAnswers: []
                };

                item.question = item.question + i;
                item.ordinalNumber = i;
                // vm.ordinalNumberForQuestion = vm.ordinalNumberForQuestion + 1;

                if(vm.ieltsReadingTest.subQuestions[1].subQuestions[index].subQuestions == null){
                    vm.ieltsReadingTest.subQuestions[1].subQuestions[index].subQuestions = [];//question
                }

                vm.ieltsReadingTest.subQuestions[1].subQuestions[index].subQuestions.push(item);

                for(var  j = 0; j < vm.tempAnswers.length; j++){
                    vm.tempAnswers[j].ordinalNumberQuestionAnswer = j + 1;
                    item.questionAnswers.push(angular.copy(vm.tempAnswers[j]));
                }

                // item.questionAnswers = tempAnswers;
            }
            ensureOneEditorPackage(vm.ieltsReadingTest.subQuestions[1].subQuestions[index]);
            ensureCompleteListPackage(vm.ieltsReadingTest.subQuestions[1].subQuestions[index]);
            ensureSharedChoicePackage(vm.ieltsReadingTest.subQuestions[1].subQuestions[index]);
            vm.ieltsReadingTest.subQuestions[1].subQuestions[index].isHaveChildren = true;
            vm.getOrdinalNumber(vm.ieltsReadingTest);
            vm.refreshBuilderValidation();


            // var item = {
            //     question: 'Question number ',
            //     questionType : {
            //         code: 'IELTSRTQ',
            //         id: 19,
            //         name: 'IELTS Reading Test Question'
            //     },
            //     ordinalNumber: 0,
            //     subQuestions: [],
            //     questionAnswers: []
            // };
            // item.question = item.question +  (vm.highestOrdinalNumberQuestionForPassage2 + 1);
            // item.ordinalNumber = vm.highestOrdinalNumberQuestionForPassage2 + 1;
            // // vm.ordinalNumberForQuestion = vm.ordinalNumberForQuestion + 1;
            //
            // if(vm.ieltsReadingTest.subQuestions[1].subQuestions[index].subQuestions == null){
            //     vm.ieltsReadingTest.subQuestions[1].subQuestions[index].subQuestions = [];//question
            // }
            //
            // vm.ieltsReadingTest.subQuestions[1].subQuestions[index].subQuestions.push(item);
            // // vm.ieltsReadingTest.subQuestions[0].subQuestions[index].subQuestions.push(item);
            // // console.log(a);
            //
            // vm.saveReadingTest();
        };

        vm.addAnswerForQuestionForPassage2 = function(index){
            var item = {
                answer: {
                    answer:'hihi'
                },
                question: {},
                ordinalNumberQuestionAnswer : 0
            };

            vm.highestOrdinalNumberPackageForPassage2 = vm.highestOrdinalNumberPackageForPassage2 - vm.highestOrdinalNumberPackageForPassage1;

            item.question.id = vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].id;
            // item.ordinalNumber =

            if(vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].questionAnswers == null){
                vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].questionAnswers = [];
            }
            var tempOrdinalNumber = 0;

            for(var i = 0; i< vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].questionAnswers.length; i++){
                if(vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].questionAnswers[i].ordinalNumberQuestionAnswer > tempOrdinalNumber){
                    tempOrdinalNumber = vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].questionAnswers[i].ordinalNumberQuestionAnswer;
                }
            }
            item.ordinalNumberQuestionAnswer = tempOrdinalNumber + 1;

            vm.ieltsReadingTest.subQuestions[1].subQuestions[vm.highestOrdinalNumberPackageForPassage2 - 1].subQuestions[index].questionAnswers.push(item);
            console.log('ordinal number for answer: ' + item.ordinalNumberQuestionAnswer);

            // vm.saveReadingTest();
        };

        vm.addPackageForPassage2 = function () {
            vm.isShowConfigureQuestion = true;

            var item = {
                question: example,
                questionType : {
                    code: 'IELTSRTQ',
                    id: 18,
                    name: 'IELTS Reading Test Package'
                },
                ordinalNumber: 0,
                subQuestions: [],
                isHaveChildren: false
            };

            console.log(item.ordinalNumber);

            if(vm.ieltsReadingTest.subQuestions[1].subQuestions == null){
                vm.ieltsReadingTest.subQuestions[1].subQuestions = [];
            }

            item.ordinalNumber = getHighestOrdinalNumber(vm.ieltsReadingTest.subQuestions[1].subQuestions) + 1;

            vm.ieltsReadingTest.subQuestions[1].subQuestions.push(item);
            vm.preparePart(1);
            vm.refreshBuilderValidation();

            // vm.saveReadingTest();

        };

        vm.startCreatePassage3 = function () {
            vm.createPassageNumber = 3;
            vm.createPackage = true;
            if (!vm.ieltsReadingTest.subQuestions[2].subQuestions.length) {
                vm.addPackageForPassage3();
            }
        };

        //passage 3

        vm.startCreateQuestionForPassage3 = function () {
            if(vm.ieltsReadingTest.title == null || vm.ieltsReadingTest.title == ""){
                toastr.warning('Please fill in the title.', 'Thông báo');
                return;
            }
            vm.createPackage = true;

            // vm.saveReadingTest();
        };

        vm.addQuestionForPassage3 = function (index) {
            if (!validateQuestionRange(2)) {
                return;
            }
            if (!validateCompleteListOptionCount(vm.ieltsReadingTest.subQuestions[2].subQuestions[index])) {
                return;
            }
            if (vm.tempAnswers.length !== parseInt(vm.numberOfAnswers, 10)) {
                vm.createTempAnswers(index);
            }
            for(var i = vm.fromQuestion; i <= vm.toQuestion; i++){
                var item = {
                    question: 'Question number ',
                    questionType : {
                        code: 'IELTSRTQ',
                        id: 19,
                        name: 'IELTS Reading Test Question'
                    },
                    ordinalNumber: 0,
                    subQuestions: [],
                    questionAnswers: []
                };

                item.question = item.question + i;
                item.ordinalNumber = i;
                // vm.ordinalNumberForQuestion = vm.ordinalNumberForQuestion + 1;

                if(vm.ieltsReadingTest.subQuestions[2].subQuestions[index].subQuestions == null){
                    vm.ieltsReadingTest.subQuestions[2].subQuestions[index].subQuestions = [];//question
                }

                vm.ieltsReadingTest.subQuestions[2].subQuestions[index].subQuestions.push(item);

                for(var  j = 0; j < vm.tempAnswers.length; j++){
                    vm.tempAnswers[j].ordinalNumberQuestionAnswer = j + 1;
                    item.questionAnswers.push(angular.copy(vm.tempAnswers[j]));
                }

                // item.questionAnswers = tempAnswers;
            }
            ensureOneEditorPackage(vm.ieltsReadingTest.subQuestions[2].subQuestions[index]);
            ensureCompleteListPackage(vm.ieltsReadingTest.subQuestions[2].subQuestions[index]);
            ensureSharedChoicePackage(vm.ieltsReadingTest.subQuestions[2].subQuestions[index]);
            vm.ieltsReadingTest.subQuestions[2].subQuestions[index].isHaveChildren = true;
            vm.getOrdinalNumber(vm.ieltsReadingTest);
            vm.refreshBuilderValidation();
            
        };

        vm.addAnswerForQuestionForPassage3 = function(index){
            var item = {
                answer: {
                    answer:'hihi'
                },
                question: {},
                ordinalNumberQuestionAnswer : 0
            };

            vm.highestOrdinalNumberPackageForPassage3 = vm.highestOrdinalNumberPackageForPassage3 - vm.highestOrdinalNumberPackageForPassage2;

            item.question.id = vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].id;

            if(vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].questionAnswers == null){
                vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].questionAnswers = [];
            }
            var tempOrdinalNumber = 0;

            for(var i = 0; i< vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].questionAnswers.length; i++){
                if(vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].questionAnswers[i].ordinalNumberQuestionAnswer > tempOrdinalNumber){
                    tempOrdinalNumber = vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].questionAnswers[i].ordinalNumberQuestionAnswer;
                }
            }
            item.ordinalNumberQuestionAnswer = tempOrdinalNumber + 1;

            vm.ieltsReadingTest.subQuestions[2].subQuestions[vm.highestOrdinalNumberPackageForPassage3 - 1].subQuestions[index].questionAnswers.push(item);
            console.log('ordinal number for answer: ' + item.ordinalNumberQuestionAnswer);

            // vm.saveReadingTest();
        };

        vm.addPackageForPassage3 = function () {
            vm.isShowConfigureQuestion = true;

            var item = {
                question: example,
                questionType : {
                    code: 'IELTSRTQ',
                    id: 18,
                    name: 'IELTS Reading Test Package'
                },
                ordinalNumber: 0,
                subQuestions: [],
                isHaveChildren: false
            };

            console.log(item.ordinalNumber);

            if(vm.ieltsReadingTest.subQuestions[2].subQuestions == null){
                vm.ieltsReadingTest.subQuestions[2].subQuestions = [];
            }

            item.ordinalNumber = getHighestOrdinalNumber(vm.ieltsReadingTest.subQuestions[2].subQuestions) + 1;

            vm.ieltsReadingTest.subQuestions[2].subQuestions.push(item);
            vm.preparePart(2);
            vm.refreshBuilderValidation();

            // vm.saveReadingTest();

        };

        vm.startCreatePassage4 = function () {
            if (!vm.isListeningMode) {
                return;
            }
            ensureListeningBuilderParts(vm.ieltsReadingTest);
            vm.createPassageNumber = 4;
            vm.createPackage = true;
            if (!vm.ieltsReadingTest.subQuestions[3].subQuestions.length) {
                vm.insertPackageAfter(3, -1);
            }
        };

        vm.addPackageForPassage4 = function () {
            var passage = (vm.ieltsReadingTest.subQuestions || [])[3];
            var lastIndex = passage && passage.subQuestions ? passage.subQuestions.length - 1 : -1;
            vm.insertPackageAfter(3, lastIndex);
        };

        var _timeoutReading;
        vm.changeInTheProcessOfCreatingReadingTest = function (q) {
            // console.log(q);
            // if(_timeoutReading){ //if there is already a timeout in process cancel it
            //     $timeout.cancel(_timeoutReading);
            // }
            // _timeoutReading = $timeout(function(){
            //     vm.saveReadingTest();
            //     _timeoutReading = null;
            // },10000);
            if (_timeoutReading) {
                $timeout.cancel(_timeoutReading);
            }
            _timeoutReading = $timeout(function () {
                vm.refreshBuilderValidation();
                _timeoutReading = null;
            }, 180);
        };


        $scope.tinymceOptionsToCreateQuestionForReadingTest = {
            height: 100,
            // placeholder: "Ask a question or post an update...",
            // selector: 'textarea',
            // selector: '#tiny-answer',
            theme: 'modern',
            // selector: 'div',
            // auto_focus: true,
            // plugins: 'wordcount',
            plugins: [
                'image'
            ],
            toolbar1: ' image | alignleft aligncenter alignright alignjustify | removeformat',
            content_css: [
                '//fonts.googleapis.com/css?family=Poppins:300,400,500,600,700',
                '/assets/css/tinymce_content.css'
            ],

            // autoresize_bottom_margin: 0,
            statusbar: false,
            menubar: false
        };

        // Writing prompts often contain a full chart, map or illustration.
        // Give each task an editor close to the visible browser height so the
        // teacher can inspect the whole prompt without working through a slit.
        $scope.tinymceOptionsToCreateWritingTask = {
            height: Math.max(620, ($window.innerHeight || 900) - 230),
            min_height: 620,
            resize: true,
            theme: 'modern',
            plugins: [
                'image link table lists fullscreen preview'
            ],
            toolbar1: 'image link | bold italic underline | bullist numlist | alignleft aligncenter alignright alignjustify | removeformat | fullscreen preview',
            content_css: [
                '//fonts.googleapis.com/css?family=Poppins:300,400,500,600,700',
                '/assets/css/tinymce_content.css'
            ],
            statusbar: true,
            menubar: false
        };

        $scope.tinymceOptionsToCreateQuestionForReadingTestPassage = {
            height: 1000,
            // placeholder: "Ask a question or post an update...",
            // selector: 'textarea',
            theme: 'modern',
            // selector: 'div',
            // auto_focus: true,
            // plugins: 'wordcount',
            plugins: [
                'image'
            ],
            toolbar1: ' image | alignleft aligncenter alignright alignjustify | removeformat',
            content_css: [
                '//fonts.googleapis.com/css?family=Poppins:300,400,500,600,700',
                '/assets/css/tinymce_content.css'
            ],
        
            // autoresize_bottom_margin: 0,
            statusbar: false,
            menubar: false
        };

        $scope.tinyConFigQuestion = {
            height: 200,
            theme: 'modern',
            plugins: [
                'autosave print preview fullpage searchreplace autolink directionality visualblocks visualchars fullscreen image link media template table charmap hr pagebreak nonbreaking anchor insertdatetime advlist lists textcolor wordcount imagetools  contextmenu colorpicker textpattern '
            ],
            toolbar1: 'insertReadingGap | table | bold underline italic | forecolor backcolor | removeformat | bullist numlist | alignleft aligncenter alignright alignjustify',
            setup: function (editor) {
                function insertGap(marker) {
                    var bookmark = null;
                    try {
                        bookmark = editor.selection.getBookmark(2, true);
                    } catch (ignoreBookmarkError) {
                        bookmark = null;
                    }
                    editor.focus();
                    if (bookmark) {
                        try {
                            editor.selection.moveToBookmark(bookmark);
                        } catch (ignoreRestoreBookmarkError) {
                            // TinyMCE still inserts at its last valid caret when a saved bookmark is stale.
                        }
                    }
                    editor.undoManager.transact(function () {
                        editor.execCommand('mceInsertContent', false, marker);
                    });
                    editor.nodeChanged();
                    editor.fire('input');
                    editor.fire('change');
                    editor.save();

                    // ui-tinymce can miss a toolbar-generated change on an editor
                    // loaded from an existing test. Push the content into ngModel
                    // explicitly so the gap counter and the saved payload update now.
                    var textarea = editor.getElement();
                    var ngModelController = textarea ? angular.element(textarea).controller('ngModel') : null;
                    var currentContent = editor.getContent();
                    $scope.$evalAsync(function () {
                        if (ngModelController) {
                            ngModelController.$setViewValue(currentContent);
                            ngModelController.$setTouched();
                            ngModelController.$setDirty();
                        }
                        vm.changeInTheProcessOfCreatingReadingTest();
                    });
                }
                function insertGapButton(name, label, marker) {
                    editor.addButton(name, {
                        text: label,
                        icon: false,
                        tooltip: 'Chèn ký hiệu ' + marker + ' tại vị trí con trỏ',
                        onclick: function () { insertGap(marker); }
                    });
                }
                insertGapButton('insertReadingGap', 'Chèn ô điền từ', '}{SPACE}{');
                if (vm.isComprehensiveMode) {
                    insertGapButton('insertReadingSentence', 'Chèn ô viết cả câu', '}{SENTENCE}{');
                }
            },
            content_css: [
                '//fonts.googleapis.com/css?family=Poppins:300,400,500,600,700',
                '/assets/css/tinymce_content.css'
            ],
            autoresize_bottom_margin: 0,
            statusbar: false,
            menubar: false
        };

        $scope.tinyConFigOneEditorQuestion = vm.isComprehensiveMode
            ? angular.extend({}, $scope.tinyConFigQuestion, {
                toolbar1: $scope.tinyConFigQuestion.toolbar1.replace('insertReadingGap', 'insertReadingGap insertReadingSentence')
            })
            : $scope.tinyConFigQuestion;

        vm.bsTableControlCreateIELTSReadingTest = {
            options: {
                data: vm.ieltsReadingTests,
                idField: 'id',
                sortable: true,
                striped: true,
                maintainSelected: true,
                clickToSelect: false,
                showColumns: false,
                showToggle: false,
                pagination: true,
                pageSize: vm.searchDto.pageSize,
                pageList: [10, 25, 50, 100],
                locale: settings.locale,
                sidePagination: 'server',
                columns: service.getTableDefinitionCreateIELTSReadingTest(
                    vm.isComprehensiveMode ? 'comprehensive_test/' :
                        (vm.isWritingMode ? 'ielts_writing_actual_test/' : (vm.isListeningMode ? 'ielts_listening_actual_test/' : 'ielts_reading_actual_test/'))
                ),
                onCheck: function (row, $element) {
                    $scope.$apply(function () {
                        vm.selectedQuestions.push(row);
                    });
                },
                onCheckAll: function (rows) {
                    $scope.$apply(function () {
                        vm.selectedQuestions = rows;
                    });
                },
                onUncheck: function (row, $element) {
                    var index = utils.indexOf(row, vm.selectedpositiontitles);
                    if (index >= 0) {
                        $scope.$apply(function () {
                            vm.selectedQuestions.splice(index, 1);
                        });
                    }
                },
                onUncheckAll: function (rows) {
                    $scope.$apply(function () {
                        vm.selectedQuestions = [];
                    });
                },
                onPageChange: function (index, pageSize) {
                    vm.searchDto.pageSize = pageSize;
                    vm.searchDto.pageIndex = index;
                    vm.getPageCreateIELTSReadingTest();
                }
            }
        };

        $scope.deleteObject = function (id) {
            console.log(id);
            var modalInstance = modal.open({
                animation: true,
                templateUrl: 'confirm_delete_modal.html',
                scope: $scope,
                size: 'md'
            });

            modalInstance.result.then(function (confirm) {
                if (confirm == 'yes') {
                    service.deleteObject(id, function success() {
                        toastr.info('Bạn đã xóa thành công', 'Thông báo');
                        $scope.editCreateIELTSReadingTest(vm.ieltsReadingTest.id);
                    }, function failure() {
                        toastr.error('Có lỗi xảy ra khi xóa bản ghi.', 'Lỗi');
                    });
                }
            }, function () {
            });
        };

        vm.removeReadingPackage = function (partIndex, packageIndex, item) {
            var passage = (vm.ieltsReadingTest.subQuestions || [])[partIndex];
            if (!passage || !passage.subQuestions) {
                return;
            }

            var removeFromForm = function () {
                passage.subQuestions.splice(packageIndex, 1);
                renumberReadingPackages(partIndex);
                if (item && Number(item.type) === 19) { vm.updateFindMistakes(partIndex, true); }
                vm.getOrdinalNumber(vm.ieltsReadingTest);
                vm.refreshBuilderValidation();
            };

            if (!item || !item.id) {
                removeFromForm();
                return;
            }

            var modalInstance = modal.open({
                animation: true,
                templateUrl: 'confirm_delete_modal.html',
                scope: $scope,
                size: 'md'
            });
            modalInstance.result.then(function (confirm) {
                if (confirm !== 'yes') {
                    return;
                }
                service.deleteObject(item.id, function success() {
                    removeFromForm();
                    toastr.success('Đã xóa nhóm câu hỏi.', 'Thông báo');
                }, function failure() {
                    toastr.error('Không thể xóa nhóm câu hỏi.', 'Thông báo');
                });
            });
        };

        vm.enterSearchCode = function(keyboardEvent){
            // console.log(event.keyCode);
            keyboardEvent = keyboardEvent || $window.event;
            if(keyboardEvent && keyboardEvent.keyCode == 13){//Phím Enter
                vm.codeChange();
            }
        };

        vm.codeChange=function () {
            vm.searchDto.pageIndex = 1;
            vm.searchDto.findExactWord = false;
            vm.getPageCreateIELTSReadingTest();
        };

        vm.toggleHiddenTests = function () {
            vm.showHiddenTests = !vm.showHiddenTests;
            vm.searchDto.status = vm.showHiddenTests ? 8 : 9;
            vm.searchDto.pageIndex = 1;
            vm.getPageCreateIELTSReadingTest();
        };


        function findReadingTestCatalogRow(id) {
            var matched = null;
            angular.forEach(vm.ieltsReadingTests || [], function (item) {
                if (!matched && item && String(item.id) === String(id)) {
                    matched = item;
                }
            });
            return matched;
        }

        function removeReadingTestCatalogRow(id) {
            for (var index = (vm.ieltsReadingTests || []).length - 1; index >= 0; index--) {
                if (String(vm.ieltsReadingTests[index].id) === String(id)) {
                    vm.ieltsReadingTests.splice(index, 1);
                    break;
                }
            }
            vm.bsTableControlCreateIELTSReadingTest.options.totalRows = Math.max(
                0,
                Number(vm.bsTableControlCreateIELTSReadingTest.options.totalRows || 0) - 1
            );
            try {
                $('#bsTableControl').bootstrapTable('removeByUniqueId', id);
            } catch (ignoreCatalogTableRemoveError) {
                vm.bsTableControlCreateIELTSReadingTest.options.data = vm.ieltsReadingTests;
            }
        }

        function updateReadingTestCatalogRow(id, status) {
            var row = findReadingTestCatalogRow(id);
            if (row) {
                row.status = status;
            }
            try {
                $('#bsTableControl').bootstrapTable('updateByUniqueId', {
                    id: id,
                    row: {status: status}
                });
            } catch (ignoreCatalogTableUpdateError) {
                vm.bsTableControlCreateIELTSReadingTest.options.data = vm.ieltsReadingTests;
            }
        }

        function statusBelongsToCurrentCatalog(status) {
            return vm.showHiddenTests ? Number(status) === 8 : Number(status) !== 8;
        }

        function updateReadingTestCatalogStatus(id, status, successMessage) {
            if (!id || vm.catalogStatusUpdating[id]) {
                return;
            }
            vm.catalogStatusUpdating[id] = true;
            service.updateTestStatus(id, status).then(function (savedTest) {
                if (vm.ieltsReadingTest && String(vm.ieltsReadingTest.id) === String(id)) {
                    vm.ieltsReadingTest.status = status;
                }
                if (statusBelongsToCurrentCatalog(status)) {
                    updateReadingTestCatalogRow(id, status);
                } else {
                    removeReadingTestCatalogRow(id);
                }
                toastr.success(successMessage, 'Thông báo');
                return savedTest;
            }, function () {
                toastr.error('Không thể cập nhật trạng thái bài test.', 'Thông báo');
            }).finally(function () {
                delete vm.catalogStatusUpdating[id];
            });
        }

        $scope.hideReadingTest = function (id) {
            updateReadingTestCatalogStatus(id, 8, 'Đã ẩn bài test khỏi danh sách.');
        };

        $scope.restoreReadingTest = function (id) {
            // Restore as a draft so an old hidden test is never published accidentally.
            updateReadingTestCatalogStatus(id, 6, 'Đã khôi phục bài test về bản nháp.');
        };

        function readingQuestionType(id, code, name) {
            return {id: id, code: code, name: name};
        }

        function importedAnswer(answer, answerIndex) {
            var rawAnswer = angular.isObject(answer) ? answer : {text: answer};
            return {
                answer: {answer: String(rawAnswer.text || rawAnswer.answer || '')},
                question: {},
                ordinalNumberQuestionAnswer: answerIndex + 1,
                correct: rawAnswer.correct === true
            };
        }

        function importedQuestion(question, fallbackNumber) {
            var number = parseInt(question.number || question.ordinalNumber || fallbackNumber, 10);
            return {
                question: question.text || question.question || ('Question number ' + number),
                videoTimeSeconds: question.videoTimeSeconds == null ? null : question.videoTimeSeconds,
                questionType: readingQuestionType(19, 'IELTSRTQ', 'IELTS Reading Test Question'),
                ordinalNumber: number,
                subQuestions: [],
                questionAnswers: (question.answers || question.questionAnswers || []).map(importedAnswer)
            };
        }

        function importedGroup(group, groupIndex) {
            group = normalizeImportedMultipleAnswerGroup(group);
            var questions = group.questions || group.subQuestions || [];
            return {
                question: group.instructionHtml || group.instruction || group.question || '',
                title: group.listTitle || group.title || '',
                pronounce: group.audioUrl || group.pronounce || '',
                motherTongue: group.transcript || group.motherTongue || '',
                description: group.description || '',
                videoTimeSeconds: group.videoTimeSeconds == null ? null : group.videoTimeSeconds,
                questionType: readingQuestionType(18, 'IELTSRTPK', 'IELTS Reading Test Package'),
                ordinalNumber: parseInt(group.ordinalNumber || (groupIndex + 1), 10),
                type: parseInt(group.type, 10) || 1,
                isHaveChildren: questions.length > 0,
                subQuestions: questions.map(function (question, questionIndex) {
                    return importedQuestion(question, questionIndex + 1);
                })
            };
        }

        function importedPart(part, partIndex) {
            var passageTypeIds = [13, 14, 15, 15];
            var groups = part.groups || part.subQuestions || [];
            return {
                question: part.passageHtml || part.passage || part.question || '',
                pronounce: part.audioUrl || part.pronounce || '',
                videoUrl: part.videoUrl || null,
                type: angular.isDefined(part.type) ? Number(part.type) : undefined,
                questionType: readingQuestionType(
                    passageTypeIds[partIndex],
                    'IELTSRTP' + (partIndex + 1),
                    'IELTS ' + vm.testModeName + ' Test Part ' + (partIndex + 1)
                ),
                ordinalNumber: partIndex + 1,
                subQuestions: groups.map(importedGroup)
            };
        }

        function normalizeImportedMultipleAnswerGroup(group) {
            if (!group) {
                return group;
            }
            if (Number(group.type) === 7) {
                group.type = 5;
            }
            if (Number(group.type) !== 5 || !(group.questions || []).length) {
                return group;
            }

            var questions = group.questions;
            var primary = questions[0];
            var primaryAnswers = primary.answers || [];
            var correctByIndex = {};
            angular.forEach(questions, function (question) {
                angular.forEach(question.answers || [], function (answer, answerIndex) {
                    if (answer.correct) {
                        correctByIndex[answerIndex] = true;
                    }
                });
            });
            angular.forEach(questions, function (question) {
                question.text = primary.text;
                question.answers = primaryAnswers.map(function (answer, answerIndex) {
                    return {
                        text: answer.text,
                        correct: !!correctByIndex[answerIndex]
                    };
                });
            });
            return group;
        }

        function removeImportedIdentifiers(question) {
            if (!question) {
                return;
            }
            delete question.id;
            delete question.parent;
            delete question.user;
            delete question.createDate;
            delete question.modifiedDate;
            delete question.modifyDate;
            angular.forEach(question.questionTopics || [], function (questionTopic) {
                if (questionTopic) {
                    delete questionTopic.id;
                    delete questionTopic.question;
                }
            });
            angular.forEach(question.questionAnswers || [], function (questionAnswer, answerIndex) {
                if (!questionAnswer) {
                    return;
                }
                delete questionAnswer.id;
                questionAnswer.question = {};
                questionAnswer.ordinalNumberQuestionAnswer =
                    parseInt(questionAnswer.ordinalNumberQuestionAnswer, 10) || (answerIndex + 1);
                questionAnswer.answer = questionAnswer.answer || {answer: ''};
                delete questionAnswer.answer.id;
            });
            angular.forEach(question.subQuestions || [], removeImportedIdentifiers);
        }

        function normalizeImportedReadingTest(source) {
            source = source && source.test ? source.test : source;
            if (!source || !angular.isObject(source)) {
                throw new Error('File import không chứa dữ liệu bài test.');
            }

            var test;
            if (angular.isArray(source.parts)) {
                var expectedPartCount = vm.isComprehensiveMode || vm.isWritingMode ? 1 : (vm.isListeningMode ? 4 : 3);
                if (source.parts.length !== expectedPartCount) {
                    throw new Error('File import phải có đúng ' + expectedPartCount + ' parts.');
                }
                test = {
                    title: source.title,
                    pronounce: source.audioUrl || source.pronounce || null,
                    questionType: readingQuestionType(11, 'IELTSRT', 'IELTS ' + vm.testModeName + ' Test'),
                    type: 0,
                    status: 6,
                    questionTopics: [],
                    countWords: 0,
                    ordinalNumber: 1,
                    subQuestions: source.parts.map(importedPart)
                };
            } else {
                test = angular.copy(source);
            }

            if (!test.title || !String(test.title).trim()) {
                throw new Error('File import chưa có title.');
            }
            var expectedTestPartCount = vm.isComprehensiveMode || vm.isWritingMode ? 1 : (vm.isListeningMode ? 4 : 3);
            if (!angular.isArray(test.subQuestions) || test.subQuestions.length !== expectedTestPartCount) {
                throw new Error('Bài test phải có đúng ' + expectedTestPartCount + ' parts.');
            }

            removeImportedIdentifiers(test);
            test.title = String(test.title).trim();
            test.pronounce = test.pronounce == null ? '' : String(test.pronounce).trim();
            if (vm.isListeningMode && !test.pronounce) {
                throw new Error('File Listening chưa có Audio URL trong sheet THONG_TIN.');
            }
            if (!vm.isListeningMode && test.pronounce) {
                throw new Error('File này có Audio URL nên được xác định là Listening. Hãy import tại trang Tạo IELTS Listening Test.');
            }
            test.questionType = readingQuestionType(11, 'IELTSRT', 'IELTS ' + vm.testModeName + ' Test');
            test.status = 6;
            test.userId = vm.currentUser.id;
            test.ordinalNumber = parseInt(test.ordinalNumber, 10) || 1;
            test.questionTopics = test.questionTopics || [];

            var seenNumbers = {};
            var questionCount = 0;
            angular.forEach(test.subQuestions, function (part, partIndex) {
                var passageTypeIds = [13, 14, 15, 15];
                part.ordinalNumber = partIndex + 1;
                part.questionType = readingQuestionType(
                    passageTypeIds[partIndex],
                    'IELTSRTP' + (partIndex + 1),
                    'IELTS ' + vm.testModeName + ' Test Part ' + (partIndex + 1)
                );
                part.subQuestions = part.subQuestions || [];
                angular.forEach(part.subQuestions, function (group, groupIndex) {
                    group.ordinalNumber = parseInt(group.ordinalNumber, 10) || (groupIndex + 1);
                    group.questionType = readingQuestionType(18, 'IELTSRTPK', 'IELTS Reading Test Package');
                    group.type = parseInt(group.type, 10) || 1;
                    group.subQuestions = group.subQuestions || [];
                    if (vm.isWritingMode) { ensureWritingTaskPackage(group, Number(group.type) === 17 ? 2 : 1); }
                    group.isHaveChildren = group.subQuestions.length > 0;
                    angular.forEach(group.subQuestions, function (question) {
                        var questionNumber = parseInt(question.ordinalNumber, 10);
                        if (!questionNumber || questionNumber < 1 || (!vm.isComprehensiveMode && questionNumber > 40)) {
                            throw new Error(vm.isComprehensiveMode
                                ? 'Số câu hỏi phải bắt đầu từ 1.'
                                : 'Số câu hỏi phải nằm trong khoảng 1–40.');
                        }
                        if (seenNumbers[questionNumber]) {
                            throw new Error('Câu số ' + questionNumber + ' đang bị lặp trong file.');
                        }
                        seenNumbers[questionNumber] = true;
                        questionCount += 1;
                        question.questionType = readingQuestionType(19, 'IELTSRTQ', 'IELTS Reading Test Question');
                        question.subQuestions = question.subQuestions || [];
                        question.questionAnswers = question.questionAnswers || [];
                    });
                    ensureSharedChoicePackage(group);
                });
            });
            if (!questionCount) {
                throw new Error('File import chưa có câu hỏi nào.');
            }
            test.importedQuestionCount = questionCount;
            return vm.isComprehensiveMode ? ensureComprehensiveBuilder(test) : test;
        }

        function normalizedExcelText(value) {
            return String(value === null || value === undefined ? '' : value)
                .toLowerCase()
                .trim()
                .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
                .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
                .replace(/[ìíịỉĩ]/g, 'i')
                .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
                .replace(/[ùúụủũưừứựửữ]/g, 'u')
                .replace(/[ỳýỵỷỹ]/g, 'y')
                .replace(/đ/g, 'd')
                .replace(/[^a-z0-9]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        }

        function excelRowValue(row, aliases) {
            var result = '';
            angular.forEach(row, function (value, key) {
                if (result !== '') {
                    return;
                }
                var normalizedKey = normalizedExcelText(key);
                for (var i = 0; i < aliases.length; i++) {
                    if (normalizedKey === normalizedExcelText(aliases[i])) {
                        result = value;
                        return;
                    }
                }
            });
            return result;
        }

        function findExcelSheet(workbook, aliases, fallbackIndex) {
            for (var i = 0; i < workbook.SheetNames.length; i++) {
                var normalizedName = normalizedExcelText(workbook.SheetNames[i]);
                for (var j = 0; j < aliases.length; j++) {
                    if (normalizedName === normalizedExcelText(aliases[j])) {
                        return workbook.Sheets[workbook.SheetNames[i]];
                    }
                }
            }
            if (fallbackIndex < workbook.SheetNames.length) {
                return workbook.Sheets[workbook.SheetNames[fallbackIndex]];
            }
            return null;
        }

        function excelQuestionType(value, fallbackType) {
            if (value === '' || value === null || value === undefined) {
                return fallbackType || 1;
            }
            var numericType = /^\d+$/.test(String(value).trim()) ? Number(value) : NaN;
            var normalizedType = normalizedExcelText(value);
            if (numericType === 19 || normalizedType === 'tim va sua loi find mistakes' || normalizedType === 'tim va sua loi' || normalizedType === 'find mistakes') {
                if (!vm.isComprehensiveMode) { throw new Error('Import dạng Tìm và sửa lỗi (mã 19) tại trang Tạo bài tập tổng hợp.'); }
                return 19;
            }
            if (numericType === 18 || normalizedType === 'daily listening') {
                throw new Error('Daily Listening được tạo ở mục Tạo Daily Listening: nhập audio và transcript để hệ thống tự tạo ô trống.');
            }
            if (numericType >= 1 && numericType <= 15) {
                if (numericType === 6) { return 1; }
                if (numericType === 7) { return 5; }
                return numericType;
            }
            for (var i = 0; i < vm.types.length; i++) {
                if (normalizedExcelText(vm.types[i].name) === normalizedType) {
                    if (Number(vm.types[i].id) === 6) { return 1; }
                    if (Number(vm.types[i].id) === 7) { return 5; }
                    return vm.types[i].id;
                }
            }
            throw new Error('Loại câu hỏi "' + value + '" không hợp lệ. Vui lòng xem sheet LOAI_CAU_HOI.');
        }

        function excelPositiveInteger(value, field, rowNumber) {
            var text = String(value).trim();
            var number = Number(text);
            if (!/^\d+$/.test(text) || number < 1 || number > 2147483647) {
                throw new Error('Dòng ' + rowNumber + ': ' + field + ' phải là số nguyên dương, không nhập khoảng số hoặc số thập phân.');
            }
            return number;
        }

        function validateExcelCells(sheet, name) {
            angular.forEach(sheet, function (cell, address) {
                if (!/^[A-Z]+[1-9]\d*$/.test(address) || !cell) { return; }
                if (cell.f || cell.t === 'e') {
                    throw new Error('Sheet ' + name + ', ô ' + address + ': dùng giá trị trực tiếp, không dùng công thức hoặc ô lỗi Excel.');
                }
            });
        }

        function validateExcelContentColumns(sheet, videoUrl) {
            var rows = XLSX.utils.sheet_to_json(sheet, {header: 1, defval: '', raw: false});
            var headers = (rows[0] || []).map(normalizedExcelText);
            var seen = {};
            headers.forEach(function (header) {
                if (!header) { return; }
                if (seen[header]) { throw new Error('NOI_DUNG có tiêu đề cột bị lặp: ' + header + '. Giữ đúng dòng tiêu đề trong mẫu.'); }
                seen[header] = true;
            });
            var fields = [
                ['Part', 'Phần'], ['Nhóm', 'Group'], ['Loại câu hỏi', 'Type'],
                ['Số câu', 'Question number', 'Number'], ['Nội dung câu hỏi', 'Question'],
                ['Đáp án 1', 'Answer 1'], ['Đáp án đúng', 'Correct answer', 'Correct']
            ];
            if (videoUrl) { fields.push(['Mốc video', 'Mốc thời gian', 'Video time', 'Timestamp']); }
            fields.forEach(function (aliases) {
                if (!aliases.some(function (alias) { return headers.indexOf(normalizedExcelText(alias)) >= 0; })) {
                    throw new Error('NOI_DUNG thiếu cột "' + aliases[0] + '". Dùng dòng tiêu đề từ file mẫu; không gộp ô hoặc thêm tiêu đề phía trên.');
                }
            });
        }

        function importedFindMistakeRow(group, row, rowNumber, questionNumber) {
            var passage = String(excelRowValue(row, ['Nội dung câu hỏi', 'Question'])).trim();
            var label = 'Dòng ' + rowNumber + ', nhóm ' + group.ordinalNumber;
            if (!group.questions.length) {
                var parsed = mistakes.parse(passage);
                if (parsed.invalid || parsed.candidates.length < 2 || passage.length > 10000) {
                    throw new Error(label + ': nhập đoạn văn tối đa 10.000 ký tự ở dòng đầu, có ít nhất hai vị trí hợp lệ dạng [[từ hoặc cụm từ]].');
                }
                group.transcript = passage;
                group.findMistakeCandidateCount = parsed.candidates.length;
            } else if (passage && passage !== group.transcript) {
                throw new Error(label + ': Nội dung câu hỏi khác dòng đầu nhóm. Dùng Nhóm mới cho đoạn văn khác.');
            }
            var candidate = excelPositiveInteger(excelRowValue(row, ['Đáp án đúng', 'Correct answer', 'Correct']),
                'Đáp án đúng (vị trí [[...]] từ trái sang phải)', rowNumber);
            if (candidate > group.findMistakeCandidateCount) {
                throw new Error(label + ': vị trí lỗi ' + candidate + ' vượt quá số vùng [[...]] đã đánh dấu.');
            }
            if (group.questions.some(function (question) { return question.findMistakeCandidate === candidate; })) {
                throw new Error(label + ': vị trí lỗi ' + candidate + ' đã có đáp án trong nhóm.');
            }
            var correction = String(excelRowValue(row, ['Đáp án 1', 'Answer 1'])).trim();
            if (!correction || correction.length > 200) {
                throw new Error(label + ': nhập cách sửa từ 1 đến 200 ký tự vào Đáp án 1.');
            }
            for (var option = 2; option <= 12; option++) {
                if (String(excelRowValue(row, ['Đáp án ' + option, 'Answer ' + option])).trim()) {
                    throw new Error(label + ': mã 19 dùng Đáp án 1 cho cách sửa và Đáp án đúng cho vị trí lỗi.');
                }
            }
            if (group.questions.length + 1 >= group.findMistakeCandidateCount) {
                throw new Error(label + ': thêm ít nhất một vùng [[...]] đúng để học sinh có lựa chọn.');
            }
            return {
                number: questionNumber,
                sourceRow: rowNumber,
                findMistakeCandidate: candidate,
                text: 'Tìm và sửa lỗi trong đoạn văn',
                answers: [{text: mistakes.encode(candidate, correction), correct: true}]
            };
        }

        function validateImportedExcelParts(parts) {
            var numbers = [];
            angular.forEach(parts, function (part) {
                angular.forEach(part.groups, function (group) {
                    var questions = group.questions, first = questions[0];
                    if (!first) { throw new Error('Nhóm ' + group.ordinalNumber + ': chưa có dòng câu hỏi.'); }
                    var type = Number(group.type);
                    var label = 'Dòng ' + first.sourceRow + ', nhóm ' + group.ordinalNumber;
                    if (type === 11 || type === 13) {
                        var gaps = vm.countOneEditorGaps(first.text, type);
                        if (!first.hasText || gaps !== questions.length) {
                            var markerLabel = vm.isComprehensiveMode && type === 11 ? '}{SPACE}{ hoặc }{SENTENCE}{' : '}{SPACE}{';
                            throw new Error(label + ': có ' + gaps + ' ký hiệu ' + markerLabel + ' nhưng cần đúng ' + questions.length +
                                '. Đặt toàn bộ nội dung ở dòng đầu nhóm và tạo một dòng đáp án cho từng ô trống.');
                        }
                    }
                    var firstOptions = first.answers.map(function (answer) { return answer.text; });
                    angular.forEach(questions, function (question, index) {
                        numbers.push(question.number);
                        var rowLabel = 'Dòng ' + question.sourceRow + ', câu ' + question.number;
                        var correct = question.answers.filter(function (answer) { return answer.correct; });
                        if ([1, 4, 8, 9, 10, 12, 14, 15].indexOf(type) >= 0 && !question.hasText) {
                            throw new Error(rowLabel + ': thiếu Nội dung câu hỏi.');
                        }
                        if ([1, 4, 8, 9, 10, 12, 13, 14, 15].indexOf(type) >= 0 && correct.length !== 1) {
                            throw new Error(rowLabel + ': loại ' + type + ' cần đúng một Đáp án đúng.');
                        }
                        if (type === 1 && question.answers.length < 2) {
                            throw new Error(rowLabel + ': câu trắc nghiệm cần ít nhất hai lựa chọn.');
                        }
                        if ((type === 5 || type === 11 || type === 13) && index > 0 && question.hasText && question.text !== first.text) {
                            throw new Error(rowLabel + ': nội dung khác dòng đầu nhóm. Tạo Nhóm mới nếu đây là câu/đoạn dùng chung khác.');
                        }
                        if ([4, 5, 10, 13, 14, 15].indexOf(type) >= 0 &&
                                JSON.stringify(question.answers.map(function (answer) { return answer.text; })) !== JSON.stringify(firstOptions)) {
                            throw new Error(rowLabel + ': danh sách lựa chọn phải giống dòng đầu nhóm, đủ mục và cùng thứ tự.');
                        }
                        if (type === 13 && (firstOptions.length < questions.length || !question.answers[index] || !question.answers[index].correct)) {
                            throw new Error(rowLabel + ': mã 13 cần các từ đúng ở đầu danh sách theo thứ tự câu; Đáp án đúng lần lượt A, B, C...');
                        }
                    });
                });
            });
            if (vm.isComprehensiveMode) {
                numbers.sort(function (left, right) { return left - right; });
                for (var i = 0; i < numbers.length; i++) {
                    if (numbers[i] !== i + 1) {
                        throw new Error('Số câu của bài Tổng hợp phải liên tục từ 1. Kiểm tra câu ' + (i + 1) + ' bị thiếu hoặc lặp.');
                    }
                }
            }
        }

        function markExcelCorrectAnswers(answers, correctValue, questionNumber) {
            var tokens = String(correctValue === null || correctValue === undefined ? '' : correctValue)
                .split(/[,;|]/)
                .map(function (token) { return token.trim(); })
                .filter(function (token) { return token.length > 0; });
            if (!tokens.length) {
                throw new Error('Câu ' + questionNumber + ' chưa nhập cột Đáp án đúng.');
            }

            var matched = 0;
            angular.forEach(tokens, function (token) {
                var tokenMatched = false;
                var answerIndex = /^\d+$/.test(token) ? Number(token) - 1 : -1;
                if (!/^\d+$/.test(token) && /^[a-z]$/i.test(token)) {
                    answerIndex = token.toUpperCase().charCodeAt(0) - 65;
                }
                if (answerIndex >= 0 && answerIndex < answers.length) {
                    if (!answers[answerIndex].correct) {
                        answers[answerIndex].correct = true;
                        matched += 1;
                    }
                    tokenMatched = true;
                    return;
                }
                var normalizedToken = normalizedExcelText(token);
                angular.forEach(answers, function (answer) {
                    if (!answer.correct && normalizedExcelText(answer.text) === normalizedToken) {
                        answer.correct = true;
                        matched += 1;
                        tokenMatched = true;
                    }
                });
                if (!tokenMatched) {
                    throw new Error('Đáp án đúng "' + token + '" của câu ' + questionNumber + ' không khớp với các đáp án đã nhập.');
                }
            });
            if (!matched) {
                throw new Error('Đáp án đúng của câu ' + questionNumber + ' không khớp với các đáp án đã nhập.');
            }
        }

        function parseExcelMatchingOptions(value, rowNumber) {
            var text = String(value === null || value === undefined ? '' : value).trim();
            if (!text) {
                return [];
            }
            var chunks = text.split(/\r?\n|\s*\|\s*/);
            if (chunks.length === 1 && text.indexOf(';') >= 0) {
                chunks = text.split(/\s*;\s*/);
            }
            var options = chunks.map(function (chunk) {
                return String(chunk || '')
                    .replace(/^\s*(?:[ivxlcdm]+|[A-Z]|\d+)\s*[\).:=\-–—]\s*/i, '')
                    .trim();
            }).filter(function (option) {
                return option.length > 0;
            });
            if (options.length < 2 || options.length > 26) {
                throw new Error('Dòng ' + rowNumber + ': Danh sách dùng chung phải có từ 2 đến 26 lựa chọn, ngăn cách bằng dấu | hoặc xuống dòng.');
            }
            return options;
        }

        function countHeadingPlaceholders(content) {
            var matches = String(content || '').match(/\}\{\s*HEADING\s*\}\{/gi);
            return matches ? matches.length : 0;
        }

        function escapeRegularExpression(value) {
            return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }

        function matchingHeadingSectionLabel(question, fallbackIndex) {
            var text = plainText(question && (question.text || question.question));
            var match = text.match(/(?:section|paragraph)\s+([A-Z])\b/i) || text.match(/^([A-Z])(?:\s|$)/i);
            return match ? match[1].toUpperCase() : vm.matchingOptionLabel(fallbackIndex);
        }

        function ensureImportedHeadingPlaceholders(part, partIndex) {
            var passageHtml = String((part && part.passageHtml) || '');
            var matchingQuestions = [];
            angular.forEach((part && part.groups) || [], function (group) {
                if (Number(group.type) === 4) {
                    matchingQuestions = matchingQuestions.concat(group.questions || []);
                }
            });
            if (!matchingQuestions.length) {
                return;
            }

            angular.forEach(matchingQuestions, function (question, questionIndex) {
                var label = escapeRegularExpression(matchingHeadingSectionLabel(question, questionIndex));
                var alreadyMarked = new RegExp(
                    '<(?:p|h[1-6]|div)\\b[^>]*>\\s*(?:<(?:strong|b)\\b[^>]*>\\s*)?' + label +
                    '\\s*(?:</(?:strong|b)>\\s*)?\\}\{\\s*HEADING\\s*\\}\{',
                    'i'
                );
                if (alreadyMarked.test(passageHtml)) {
                    return;
                }
                var sectionMarker = new RegExp(
                    '(<(?:p|h[1-6]|div)\\b[^>]*>\\s*(?:<(?:strong|b)\\b[^>]*>\\s*)?' + label +
                    '\\s*(?:</(?:strong|b)>\\s*)?)(\\s*</(?:p|h[1-6]|div)>)',
                    'i'
                );
                passageHtml = passageHtml.replace(sectionMarker, '$1 }{HEADING}{$2');
            });

            var expectedCount = matchingQuestions.length;
            var actualCount = countHeadingPlaceholders(passageHtml);
            if (actualCount !== expectedCount) {
                throw new Error('Part ' + (partIndex + 1) + ': Matching Heading có ' + actualCount +
                    '/' + expectedCount + ' vị trí }{HEADING}{. Hãy đặt mỗi ký hiệu ngay sau nhãn Section A, B, C... trong Passage HTML.');
            }
            part.passageHtml = passageHtml;
            part.type = 4;
        }

        function writingTestFromExcel(info, contentSheet) {
            var mode = normalizedExcelText(info['loai bai'] || info['test type'] || '');
            if (mode && mode.indexOf('writing') < 0) { throw new Error('File này không phải mẫu Writing. Hãy import ở đúng loại test hoặc tải mẫu Writing mới.'); }
            if (String(info['audio url'] || info.audio || info['video url'] || '').trim()) { throw new Error('Writing không dùng Audio URL hoặc Video URL.'); }
            var headers = (XLSX.utils.sheet_to_json(contentSheet, {header: 1, defval: '', raw: false})[0] || []).map(normalizedExcelText), seenHeaders = {};
            headers.forEach(function (header) { if (header && seenHeaders[header]) { throw new Error('NOI_DUNG có tiêu đề cột bị lặp. Hãy dùng mẫu Writing mới.'); } seenHeaders[header] = true; });
            var taskHeaders = ['task', 'writing task', 'loai cau hoi', 'type'];
            var promptHeaders = ['de bai html', 'de bai', 'prompt html', 'huong dan html', 'noi dung cau hoi'];
            if (!headers.some(function (header) { return taskHeaders.indexOf(header) >= 0; }) || !headers.some(function (header) { return promptHeaders.indexOf(header) >= 0; })) {
                throw new Error('NOI_DUNG cần cột Task và Đề bài HTML. Hãy tải mẫu Writing mới.');
            }
            var groups = [], seen = {};
            XLSX.utils.sheet_to_json(contentSheet, {defval: '', raw: false}).forEach(function (row, index) {
                var taskCell = excelRowValue(row, ['Task', 'Writing Task']), typeCell = excelRowValue(row, ['Loại câu hỏi', 'Type']);
                var value = normalizedExcelText(taskCell || typeCell), task = /^(?:writing )?task 1$/.test(value) || value === '16' || (taskCell && value === '1') ? 1
                    : /^(?:writing )?task 2$/.test(value) || value === '17' || (taskCell && value === '2') ? 2 : null;
                if (!task) { throw new Error('Dòng ' + (index + 2) + ': Task phải là 1 hoặc 2 (mã loại câu hỏi cũ: 16 hoặc 17).'); }
                if (seen[task]) { throw new Error('Dòng ' + (index + 2) + ': Writing Task ' + task + ' bị lặp. Mỗi Task chỉ có một đề bài.'); }
                var prompt = excelRowValue(row, ['Đề bài HTML', 'Đề bài', 'Prompt HTML', 'Hướng dẫn HTML', 'Nội dung câu hỏi']);
                if (!plainText(prompt)) { throw new Error('Dòng ' + (index + 2) + ': chưa có đề bài Writing Task ' + task + '.'); }
                seen[task] = true; groups.push({type: task + 15, ordinalNumber: task, instructionHtml: String(prompt), questions: [{number: task, text: String(prompt), answers: []}]});
            });
            if (!groups.length) { throw new Error('NOI_DUNG chưa có đề Writing Task 1 hoặc Task 2.'); }
            groups.sort(function (first, second) { return first.type - second.type; });
            return normalizeImportedReadingTest({title: info['tieu de'] || info.title || '', parts: [{passageHtml: '', type: 1, groups: groups}]});
        }

        function downloadWritingImportTemplate() {
            if (!$window.XLSX) { toastr.error('Thư viện tạo Excel chưa tải được. Vui lòng tải lại trang.', 'IELTS Writing'); return; }
            var book = XLSX.utils.book_new();
            var sheets = [
                {name: 'HUONG_DAN', rows: [
                    ['MẪU IMPORT IELTS WRITING', 'HƯỚNG DẪN'],
                    ['THONG_TIN', 'Giữ Loại bài=WRITING và nhập Tiêu đề. Writing không dùng audio hoặc video.'],
                    ['NOI_DUNG', 'Mỗi dòng là một Task. Cột Task nhập 1 hoặc 2; Đề bài HTML chứa toàn bộ đề và ảnh/biểu đồ nếu có.'],
                    ['Số Task', 'Có thể nhập riêng Task 1, riêng Task 2 hoặc cả hai. Mỗi Task xuất hiện tối đa một lần.'],
                    ['HTML', 'Dùng <p>, <strong>, <em>, <br>, <ul>, <li> và <img src="URL_ảnh">. Giữ nguyên đề gốc; không chèn script/iframe hoặc công thức Excel.'],
                    ['Đáp án', 'Không nhập đáp án đúng hoặc bài viết học sinh. Hệ thống tự tạo vùng nhập bài đúng Task.'],
                    ['Sau import', 'Bài được lưu nháp, sau đó chọn folder. Bạn có thể kiểm tra, sửa và xuất bản sau.']
                ]},
                {name: 'PROMPT_CHATGPT', rows: [['PROMPT TẠO FILE WRITING'], ['Giữ nguyên các sheet và tiêu đề cột của mẫu này. Điền Tiêu đề trong THONG_TIN, giữ WRITING. Trong NOI_DUNG chỉ dùng cột Task (1 hoặc 2) và Đề bài HTML; mỗi Task một dòng, không trùng. Giữ đủ yêu cầu đề, biểu đồ/ảnh và chữ gốc. Không tự bịa dữ liệu, ảnh, audio hoặc đáp án. Không thêm câu hỏi trắc nghiệm. Xóa các dòng ví dụ và chỉ tạo các Task được cung cấp. Xuất file .xlsx để import, không chèn công thức Excel.']]},
                {name: 'THONG_TIN', rows: [['Trường', 'Giá trị'], ['Loại bài', 'WRITING'], ['Tiêu đề', 'IELTS Academic Writing Test 01']]},
                {name: 'NOI_DUNG', rows: [['Task', 'Đề bài HTML'], [1, '<p>The chart below shows changes in travel distances.</p><p>Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</p><p>Thay dòng này bằng biểu đồ/ảnh của đề thật.</p>'], [2, '<p>Some people believe that students should study alone, while others prefer studying in groups.</p><p>Discuss both views and give your own opinion.</p>']]}
            ];
            sheets.forEach(function (item) { var sheet = XLSX.utils.aoa_to_sheet(item.rows); sheet['!cols'] = [{wch: 32}, {wch: 130}]; XLSX.utils.book_append_sheet(book, sheet, item.name); });
            XLSX.writeFile(book, 'mau_import_ielts_writing.xlsx'); toastr.success('Đã tải file Excel mẫu Writing.', 'IELTS Writing');
        }

        function readingTestFromExcel(workbook) {
            var infoSheet = findExcelSheet(workbook, ['THONG_TIN', 'THÔNG TIN', 'INFO'], 1);
            var contentSheet = findExcelSheet(workbook, ['NOI_DUNG', 'NỘI DUNG', 'CONTENT'], 2);
            if (!infoSheet || !contentSheet) {
                throw new Error('File Excel phải có sheet THONG_TIN và NOI_DUNG. Hãy tải file mẫu để nhập đúng cấu trúc.');
            }
            validateExcelCells(infoSheet, 'THONG_TIN');
            validateExcelCells(contentSheet, 'NOI_DUNG');

            var infoRows = XLSX.utils.sheet_to_json(infoSheet, {header: 1, defval: '', raw: false});
            var info = {};
            angular.forEach(infoRows, function (row) {
                var key = normalizedExcelText(row[0]);
                if (key) {
                    info[key] = row[1];
                }
            });
            if (vm.isWritingMode) { return writingTestFromExcel(info, contentSheet); }
            var title = info['tieu de'] || info.title || '';
            var audioUrl = info['audio url'] || info.audio || '';
            var videoUrl = String(info['video url'] || info['link video'] || '').trim();
            var contentMode = normalizedExcelText(info['loai noi dung'] || info['content type'] || '');
            if (vm.isComprehensiveMode && contentMode && contentMode !== 'text' && contentMode !== 'video') {
                throw new Error('Loại nội dung trong THONG_TIN phải là TEXT hoặc VIDEO.');
            }
            if (contentMode === 'video' && !videoUrl) {
                throw new Error('Điền Video URL trong sheet THONG_TIN trước khi import câu hỏi video.');
            }
            if (videoUrl && !vm.isComprehensiveMode) {
                throw new Error('File có video cần được import tại trang Tạo bài tập tổng hợp.');
            }
            if (videoUrl && !video.parseUrl(videoUrl)) {
                throw new Error('Video URL không hợp lệ. Dùng link YouTube, TikTok đầy đủ hoặc file MP4/WebM/OGG.');
            }
            validateExcelContentColumns(contentSheet, videoUrl);
            var workbookMode = normalizedExcelText(info['loai bai'] || info['test type'] || '');
            if (workbookMode && vm.isComprehensiveMode &&
                    workbookMode.indexOf('tong hop') < 0 && workbookMode.indexOf('comprehensive') < 0) {
                throw new Error('Đây không phải file mẫu Tổng hợp. Hãy tải mẫu Tổng hợp mới tại trang này.');
            }
            if (workbookMode && !vm.isComprehensiveMode && vm.isListeningMode && workbookMode.indexOf('listening') < 0) {
                throw new Error('Đây là file mẫu Reading. Hãy import tại trang IELTS Reading hoặc tải mẫu Listening mới.');
            }
            if (workbookMode && !vm.isComprehensiveMode && !vm.isListeningMode && workbookMode.indexOf('reading') < 0) {
                throw new Error('Đây là file mẫu Listening. Hãy import tại trang IELTS Listening.');
            }

            var source = {
                title: title,
                audioUrl: audioUrl,
                parts: vm.isComprehensiveMode ? [
                    {passageHtml: '', type: 6, groups: []}
                ] : vm.isListeningMode ? [
                    {passageHtml: '', groups: []},
                    {passageHtml: '', groups: []},
                    {passageHtml: '', groups: []},
                    {passageHtml: '', groups: []}
                ] : [
                    {passageHtml: '', groups: []},
                    {passageHtml: '', groups: []},
                    {passageHtml: '', groups: []}
                ]
            };
            if (videoUrl) {
                source.parts[0].videoUrl = videoUrl;
                source.parts[0].type = 1;
            }
            if (vm.isListeningMode) {
                angular.forEach(source.parts, function (part, partIndex) {
                    part.audioUrl = info['audio part ' + (partIndex + 1)] || '';
                });
            }
            var rows = XLSX.utils.sheet_to_json(contentSheet, {defval: '', raw: false});
            var currentPartNumber = null;
            var currentGroupByPart = {};
            var groupsByPart = vm.isComprehensiveMode ? [{}] : (vm.isListeningMode ? [{}, {}, {}, {}] : [{}, {}, {}]);
            var logicalPartPassageSeen = {};
            var maximumPartNumber = vm.isComprehensiveMode ? 1 : (vm.isListeningMode ? 4 : 3);
            var questionRanges = vm.isComprehensiveMode ? [
                {start: 1, end: Number.MAX_SAFE_INTEGER || 9007199254740991}
            ] : vm.isListeningMode ? [
                {start: 1, end: 10},
                {start: 11, end: 20},
                {start: 21, end: 30},
                {start: 31, end: 40}
            ] : [
                {start: 1, end: 13},
                {start: 14, end: 26},
                {start: 27, end: 40}
            ];

            angular.forEach(rows, function (row, rowIndex) {
                var partCell = excelRowValue(row, ['Part', 'Phần']);
                if (partCell !== '') {
                    currentPartNumber = excelPositiveInteger(partCell, 'Part', rowIndex + 2);
                }
                if (!currentPartNumber || currentPartNumber < 1 || currentPartNumber > maximumPartNumber) {
                    throw new Error('Dòng ' + (rowIndex + 2) + ': Part phải là ' +
                        (vm.isComprehensiveMode ? '1.' : (vm.isListeningMode ? '1, 2, 3 hoặc 4.' : '1, 2 hoặc 3.')));
                }

                var storagePartIndex = currentPartNumber - 1;
                var part = source.parts[storagePartIndex];
                var passage = excelRowValue(row, ['Part HTML', 'Passage HTML', 'Nội dung passage', 'Passage']);
                if (String(passage).trim()) {
                    if (!logicalPartPassageSeen[currentPartNumber]) {
                        part.passageHtml = passage;
                        if (vm.isComprehensiveMode) {
                            part.type = 1;
                        }
                    }
                    logicalPartPassageSeen[currentPartNumber] = true;
                }

                var groupCell = excelRowValue(row, ['Nhóm', 'Group']);
                if (groupCell !== '') {
                    currentGroupByPart[currentPartNumber] = excelPositiveInteger(groupCell, 'Nhóm', rowIndex + 2);
                }
                var groupNumber = currentGroupByPart[currentPartNumber];
                if (!groupNumber || groupNumber < 1) {
                    throw new Error('Dòng ' + (rowIndex + 2) + ': chưa có số Nhóm.');
                }

                var typeCell = excelRowValue(row, ['Loại câu hỏi', 'Type']);
                var instruction = excelRowValue(row, ['Hướng dẫn HTML', 'Hướng dẫn', 'Instruction HTML']);
                var group = groupsByPart[currentPartNumber - 1][groupNumber];
                if (!group) {
                    if (typeCell === '') { throw new Error('Dòng ' + (rowIndex + 2) + ': nhập Loại câu hỏi ở dòng đầu nhóm ' + groupNumber + '.'); }
                    group = {
                        type: excelQuestionType(typeCell, 1),
                        instructionHtml: instruction || '',
                        listTitle: excelRowValue(row, ['Tiêu đề danh sách', 'List title', 'Answer bank title']),
                        ordinalNumber: groupNumber,
                        matchingOptions: [],
                        questions: []
                    };
                    groupsByPart[currentPartNumber - 1][groupNumber] = group;
                    part.groups.push(group);
                } else {
                    if (typeCell !== '') {
                        if (excelQuestionType(typeCell, group.type) !== group.type) {
                            throw new Error('Dòng ' + (rowIndex + 2) + ': các câu trong cùng Nhóm phải có cùng Loại câu hỏi. Tạo Nhóm mới cho loại khác.');
                        }
                    }
                    if (String(instruction).trim()) {
                        group.instructionHtml = instruction;
                    }
                    var listTitle = excelRowValue(row, ['Tiêu đề danh sách', 'List title', 'Answer bank title']);
                    if (String(listTitle).trim()) {
                        group.listTitle = listTitle;
                    }
                }

                var matchingOptionsCell = excelRowValue(row, [
                    'Danh sách dùng chung (A=... | B=...)',
                    'Danh sách dùng chung',
                    'Danh sách ghép (Matching Names)',
                    'Danh sách ghép',
                    'Danh sách người',
                    'Danh sách heading',
                    'Danh sách headings',
                    'Danh sách ending',
                    'Danh sách endings',
                    'Shared choices',
                    'Matching options',
                    'Option list'
                ]);
                if (String(matchingOptionsCell).trim()) {
                    if (group.type === 19) { throw new Error('Dòng ' + (rowIndex + 2) + ': để trống Danh sách dùng chung cho mã 19.'); }
                    group.matchingOptions = parseExcelMatchingOptions(matchingOptionsCell, rowIndex + 2);
                }

                var questionNumberCell = excelRowValue(row, ['Số câu', 'Question number', 'Number']);
                if (questionNumberCell === '') {
                    if (String(excelRowValue(row, ['Nội dung câu hỏi', 'Question'])).trim() ||
                            String(excelRowValue(row, ['Đáp án 1', 'Answer 1'])).trim() ||
                            String(excelRowValue(row, ['Đáp án đúng', 'Correct answer', 'Correct'])).trim()) {
                        throw new Error('Dòng ' + (rowIndex + 2) + ': có nội dung câu hỏi hoặc đáp án nhưng thiếu Số câu.');
                    }
                    return;
                }
                var questionNumber = excelPositiveInteger(questionNumberCell, 'Số câu', rowIndex + 2);
                var cueSeconds = null;
                if (videoUrl) {
                    var cueCell = String(excelRowValue(row, ['Mốc video', 'Mốc thời gian', 'Video time', 'Timestamp'])).trim();
                    cueSeconds = cueCell ? video.parseTime(cueCell) : null;
                    if ((cueCell && cueSeconds == null) || (!cueCell && (Number(group.type) === 1 || group.videoTimeSeconds == null))) {
                        throw new Error('Dòng ' + (rowIndex + 2) + ': nhập Mốc video theo phút:giây, ví dụ 01:30.');
                    }
                    if (Number(group.type) !== 1) {
                        if (group.videoTimeSeconds != null && cueSeconds != null && group.videoTimeSeconds !== cueSeconds) {
                            throw new Error('Dòng ' + (rowIndex + 2) + ': các câu trong nhóm ' + groupNumber + ' phải dùng cùng Mốc video.');
                        }
                        if (cueSeconds != null) { group.videoTimeSeconds = cueSeconds; }
                    }
                }
                var questionRange = questionRanges[currentPartNumber - 1];
                if (!questionNumber || questionNumber < questionRange.start || questionNumber > questionRange.end) {
                    throw new Error('Dòng ' + (rowIndex + 2) + ': Part ' + currentPartNumber +
                        ' chỉ được dùng câu ' + questionRange.start + '–' + questionRange.end + '.');
                }
                if (group.type === 19) {
                    group.instructionHtml = group.instructionHtml || 'Tìm và sửa lỗi trong đoạn văn.';
                    group.questions.push(importedFindMistakeRow(group, row, rowIndex + 2, questionNumber));
                    return;
                }
                var answers = [];
                if ((Number(group.type) === 4 || Number(group.type) === 10 || Number(group.type) === 14 || Number(group.type) === 15) && group.matchingOptions.length) {
                    angular.forEach(group.matchingOptions, function (option) {
                        answers.push({text: option, correct: false});
                    });
                } else {
                    var emptyAnswerSeen = false;
                    for (var answerNumber = 1; answerNumber <= 12; answerNumber++) {
                        var answerText = excelRowValue(row, ['Đáp án ' + answerNumber, 'Answer ' + answerNumber]);
                        if (String(answerText).trim()) {
                            if (emptyAnswerSeen) {
                                throw new Error('Dòng ' + (rowIndex + 2) + ': Đáp án 1–12 phải nhập liền từ cột 1, không bỏ trống cột giữa các lựa chọn.');
                            }
                            answers.push({text: String(answerText).trim(), correct: false});
                        } else {
                            emptyAnswerSeen = true;
                        }
                    }
                }
                if (!answers.length) {
                    throw new Error('Dòng ' + (rowIndex + 2) + ': câu ' + questionNumber + ' chưa có đáp án.');
                }
                markExcelCorrectAnswers(
                    answers,
                    excelRowValue(row, ['Đáp án đúng', 'Correct answer', 'Correct']),
                    questionNumber
                );
                group.questions.push({
                    number: questionNumber,
                    sourceRow: rowIndex + 2,
                    hasText: !!String(excelRowValue(row, ['Nội dung câu hỏi', 'Question'])).trim(),
                    videoTimeSeconds: Number(group.type) === 1 ? cueSeconds : null,
                    text: excelRowValue(row, ['Nội dung câu hỏi', 'Question']) || ('Question number ' + questionNumber),
                    answers: answers
                });
            });

            angular.forEach(source.parts, function (part) {
                part.groups.sort(function (left, right) {
                    return Number(left.ordinalNumber) - Number(right.ordinalNumber);
                });
                if (!part.type) {
                    part.type = 1;
                }
            });
            validateImportedExcelParts(source.parts);
            angular.forEach(source.parts, ensureImportedHeadingPlaceholders);
            return normalizeImportedReadingTest(source);
        }

        vm.importReadingTestFile = function (file, invalidFiles) {
            var importTitle = vm.isComprehensiveMode ? 'Import bài tập Tổng hợp' : 'Import IELTS ' + vm.testModeName;
            if (vm.importingReadingTest || vm.savingReadingTest || vm.catalogMovePending || vm.catalogMoveDialogOpen) { return; }
            if ((!file && invalidFiles && invalidFiles.length) || (file && file.size > 10 * 1024 * 1024)) {
                toastr.warning('File Excel không được lớn hơn 10 MB.', importTitle);
                return;
            }
            if (!file) {
                return;
            }
            if (!/\.(xlsx|xls)$/i.test(file.name || '')) {
                toastr.warning('Vui lòng chọn file Excel có đuôi .xlsx hoặc .xls.', importTitle);
                return;
            }
            if (!$window.XLSX) {
                toastr.error('Thư viện đọc Excel chưa tải được. Vui lòng tải lại trang.', importTitle);
                return;
            }

            vm.importError = '';
            vm.importingReadingTest = true;
            var importedFolderId = Number(vm.catalogTestFolderId) > 0 ? Number(vm.catalogTestFolderId) : null;
            var savedImport = null;
            var reader = new FileReader();
            reader.onload = function (event) {
                $scope.$applyAsync(function () {
                    try {
                        var workbook = XLSX.read(event.target.result, {type: 'array'});
                        var importedTest = readingTestFromExcel(workbook);
                        var importedQuestionCount = importedTest.importedQuestionCount;
                        delete importedTest.importedQuestionCount;
                        vm.ieltsReadingTest = importedTest;
                        vm.selectedTestFolderId = importedFolderId;
                        vm.comprehensiveContentMode = importedTest.subQuestions[0].videoUrl ? 'VIDEO' : 'TEXT';
                        vm.savedBuilderVideoLink = null;
                        vm.builderVideoSeconds = vm.videoDuration = 0;
                        vm.createPackage = true;
                        vm.getOrdinalNumber(vm.ieltsReadingTest);
                        isHavingQuestions(vm.ieltsReadingTest);
                        vm.refreshBuilderValidation();
                        vm.saveReadingTest('draft').then(function (savedTest) {
                            if (!savedTest || !savedTest.id) {
                                throw new Error(vm.lastSaveError || 'Máy chủ chưa xác nhận lưu bài.');
                            }
                            savedImport = savedTest;
                            if (!vm.isComprehensiveMode && !vm.isWritingMode && importedQuestionCount < 40) {
                                toastr.warning('Đã import và lưu ' + importedQuestionCount + '/40 câu. Bạn có thể bổ sung trước khi xuất bản.', importTitle);
                            } else {
                                toastr.success('Đã import và lưu bản nháp ' + importedQuestionCount + (vm.isWritingMode ? ' Task.' : ' câu.'), importTitle);
                            }
                        }).catch(function (error) {
                            vm.importError = (error.message || vm.lastSaveError || 'Không thể lưu bài sau import.') +
                                ' Câu hỏi đã đọc vẫn ở màn hình để bạn kiểm tra và lưu nháp lại.';
                            toastr.error(vm.importError, 'Import chưa lưu được');
                        }).finally(function () {
                            vm.importingReadingTest = false;
                            if (savedImport) { vm.chooseImportedTestFolder(savedImport, importedFolderId); }
                        });
                    } catch (error) {
                        vm.importingReadingTest = false;
                        vm.importError = error.message || 'File Excel không đúng định dạng.';
                        toastr.error(vm.importError, importTitle);
                    }
                });
            };
            reader.onerror = function () {
                $scope.$applyAsync(function () {
                    vm.importingReadingTest = false;
                    vm.importError = 'Không thể đọc file Excel đã chọn.';
                    toastr.error(vm.importError, importTitle);
                });
            };
            reader.readAsArrayBuffer(file);
        };

        vm.downloadReadingImportTemplate = function () {
            if (vm.isWritingMode) { return downloadWritingImportTemplate(); }
            var modeName = vm.testModeName;
            var modeUpper = String(modeName).toUpperCase();
            var videoTemplate = vm.isComprehensiveMode && vm.isVideoBuilder();
            var templateVideoUrl = videoTemplate
                ? (((vm.ieltsReadingTest || {}).subQuestions || [])[0] || {}).videoUrl || 'https://www.youtube.com/watch?v=M7lc1UVf-VE'
                : '';
            var contentHeader = ['Part', vm.isListeningMode ? 'Part HTML' : 'Passage HTML', 'Nhóm', 'Loại câu hỏi', 'Hướng dẫn HTML', 'Số câu', 'Nội dung câu hỏi', 'Đáp án 1', 'Đáp án 2', 'Đáp án 3', 'Đáp án 4', 'Đáp án 5', 'Đáp án 6', 'Đáp án 7', 'Đáp án 8', 'Đáp án 9', 'Đáp án 10', 'Đáp án 11', 'Đáp án 12', 'Danh sách dùng chung (A=... | B=...)', 'Đáp án đúng', 'Tiêu đề danh sách'];
            if (vm.isComprehensiveMode) { contentHeader.push('Mốc video'); }
            var audioInstruction = vm.isListeningMode
                ? 'Bắt buộc nhập URL HTTPS công khai trỏ trực tiếp tới file audio (ví dụ .mp3 hoặc .m4a). Không dùng link trang nghe cần đăng nhập.'
                : 'Phải để trống. Bài Reading và bài Tổng hợp không sử dụng Audio URL chính.';
            var automaticReadingHeader = 'Riêng Reading: không nhập dòng “READING PASSAGE 1/2/3” vì giao diện bài làm đã bỏ dòng này. Không nhập câu “You should spend about 20 minutes on Questions ...” vì hệ thống tự hiện đúng khoảng câu. Passage HTML bắt đầu từ tiêu đề riêng của bài đọc.';
            var passageHtmlInstruction = vm.isComprehensiveMode
                ? 'Không bắt buộc. Nếu cần văn bản tham khảo, nhập một lần ở dòng đầu Part 1; nếu để trống, giao diện làm bài chỉ hiển thị danh sách câu hỏi.'
                : vm.isListeningMode
                ? 'Giữ đủ tiêu đề riêng, phụ đề, ký hiệu A/B/C…, xuống dòng và nội dung gốc. Không tóm tắt hoặc tự sửa câu chữ của đề.'
                : 'Giữ đủ tiêu đề riêng của bài đọc, phụ đề, ký hiệu A/B/C…, xuống dòng và nội dung gốc. Không lặp tiêu đề READING PASSAGE và câu You should spend vì hệ thống tự hiện. Không tóm tắt hoặc tự sửa câu chữ của đề.';
            var promptPartHeaderInstruction = vm.isComprehensiveMode
                ? 'Với bài Tổng hợp, chỉ dùng Part 1. Passage HTML là văn bản tham khảo tùy chọn; không có văn bản thì để trống.'
                : vm.isListeningMode
                ? 'Với Listening, nhập nội dung/bối cảnh được in trong đề nếu có; không tự thêm nội dung không có trong đề gốc.'
                : automaticReadingHeader;
            var partStructureInstruction = vm.isComprehensiveMode
                ? 'Chỉ dùng Part 1; số lượng câu linh hoạt và đánh số liên tục từ 1, không bắt buộc đủ 40 câu.'
                : vm.isListeningMode
                ? 'Tạo đúng 4 parts: Part 1 câu 1–10, Part 2 câu 11–20, Part 3 câu 21–30, Part 4 câu 31–40.'
                : 'Tạo đúng 3 parts: Part 1 câu 1–13, Part 2 câu 14–26, Part 3 câu 27–40.';
            var partCountText = vm.isComprehensiveMode ? '1 danh sách câu hỏi linh hoạt' : (vm.isListeningMode ? '4 parts' : '3 parts');
            var part1PassageExample = vm.isComprehensiveMode
                ? '<h2>Văn bản tham khảo (không bắt buộc)</h2><p>Để trống ô này nếu bài chỉ có câu hỏi.</p>'
                : vm.isListeningMode
                ? '<h2>Listening Part 1</h2><p>Nhập nội dung hoặc bối cảnh của Part 1 nếu đề gốc có.</p>'
                : '<h2>Tiêu đề riêng của bài đọc</h2><p><em>Phụ đề nếu có</em></p><p>Dán nội dung bài tại đây; không nhập READING PASSAGE 1 và câu You should spend.</p>';
            var part2PassageExample = vm.isListeningMode
                ? '<h2>Listening Part 2</h2><p><strong>A</strong></p><p>Nội dung đoạn A.</p><p><strong>B</strong></p><p>Nội dung đoạn B.</p>'
                : '<h2>Tiêu đề riêng của bài đọc Part 2</h2><p><strong>A</strong> }{HEADING}{</p><p>Nội dung đoạn A.</p><p><strong>B</strong> }{HEADING}{</p><p>Nội dung đoạn B.</p>';
            var part3PassageExample = vm.isListeningMode
                ? '<h2>Listening Part 3</h2><p>Nhập nội dung hoặc bối cảnh của Part 3 nếu đề gốc có.</p>'
                : '<h2>Tiêu đề riêng của bài đọc Part 3</h2><p>Dán nội dung bài tại đây; không lặp tiêu đề Part tự động.</p>';
            var part4PassageExample = '<h2>Listening Part 4</h2><p>Nhập nội dung hoặc bối cảnh của Part 4 nếu đề gốc có.</p>';
            if (!$window.XLSX) {
                toastr.error('Thư viện tạo Excel chưa tải được. Vui lòng tải lại trang.', 'IELTS ' + modeName);
                return;
            }
            var workbook = XLSX.utils.book_new();
            workbook.Props = {
                Title: 'Mẫu import ' + (vm.isComprehensiveMode ? 'bài tập ' : 'IELTS ') + modeName,
                Subject: vm.isComprehensiveMode ? 'Bài tập Tổng hợp' : 'IELTS ' + modeName,
                Author: 'IELTS Room'
            };

            var oneEditorMarkers = vm.isComprehensiveMode ? '}{SPACE}{ hoặc }{SENTENCE}{' : '}{SPACE}{';
            var oneEditorAnswer = vm.isComprehensiveMode ? 'từ hoặc câu đúng' : 'từ đúng';
            var sentenceImportGuide = vm.isComprehensiveMode
                ? ' Dùng }{SPACE}{ cho đáp án ngắn và }{SENTENCE}{ cho yêu cầu viết hoặc viết lại cả câu. Có thể dùng cả hai trong cùng nhóm theo thứ tự số câu. Với ô viết cả câu, chép nguyên câu đáp án vào Đáp án 1.'
                : '';
            var findMistakesImportGuide = 'Dùng một Nhóm cho mỗi đoạn và một dòng cho mỗi lỗi. Ở dòng đầu nhóm, nhập đoạn văn vào Nội dung câu hỏi và đặt [[...]] quanh từng từ hoặc cụm từ có thể chọn, gồm ít nhất một vị trí đúng. Để trống Nội dung câu hỏi ở các dòng sau. Mỗi dòng nhập cách sửa vào Đáp án 1 và số thứ tự vùng sai từ trái sang phải vào Đáp án đúng. Các cột Đáp án 2–12 và Danh sách dùng chung để trống.';
            var guideRows = [
                ['HƯỚNG DẪN IMPORT ' + (vm.isComprehensiveMode ? 'BÀI TẬP ' : 'IELTS ') + modeUpper, 'ĐỌC KỸ TRƯỚC KHI TẠO FILE'],
                ['Mục tiêu', vm.isComprehensiveMode
                    ? 'Tạo một bài tập Tổng hợp gồm ' + partCountText + ', sau đó import trực tiếp tại trang Tạo bài tập tổng hợp.'
                    : 'Tạo đúng một bài IELTS ' + modeName + ' gồm ' + partCountText + ' và tối đa 40 câu, sau đó import trực tiếp tại trang IELTS ' + modeName + '.'],
                ['Bước 1', 'Trong THONG_TIN, giữ Loại bài=' + modeUpper + ', nhập Tiêu đề và Audio URL theo quy tắc bên dưới.' + (vm.isComprehensiveMode ? ' Bài có video: điền Video URL và đặt Loại nội dung=VIDEO; bài văn bản: để trống Video URL và dùng TEXT.' : '')],
                ['Audio URL chính', audioInstruction],
                ['Audio Part 1–4 (Listening)', vm.isListeningMode ? 'Nên nhập URL audio riêng cho từng Part trong THONG_TIN. Khi giao nhiệm vụ chỉ làm một Part, hệ thống chỉ phát audio của Part đó. Nếu ô Part để trống, hệ thống dùng Audio URL chính.' : 'Không áp dụng cho Reading/Tổng hợp; để trống.'],
                ['Bước 2', 'Thay toàn bộ dòng ví dụ trong NOI_DUNG bằng dữ liệu của đề thật; giữ nguyên tên sheet và tiêu đề cột.'],
                ['Bước 3', 'Mỗi dòng trong NOI_DUNG là một câu hỏi. Các dòng cùng Part + Nhóm tạo thành một question package.'],
                ['Bước 4', partStructureInstruction + ' Không lặp số câu.'],
                ['Bước 5', (vm.isListeningMode ? 'Part HTML' : 'Passage HTML') + ' chỉ cần nhập ở dòng đầu của mỗi Part. Nhóm, Loại câu hỏi, Hướng dẫn HTML và Danh sách dùng chung có thể bỏ trống ở dòng sau để kế thừa.'],
                [vm.isComprehensiveMode ? 'Tổng hợp: văn bản tham khảo' : 'Reading: tiêu đề Part tự động', vm.isComprehensiveMode ? passageHtmlInstruction : automaticReadingHeader],
                ['Bước 6', 'Đáp án đúng có thể nhập số thứ tự 1,2… hoặc chữ A,B,C…; nhiều đáp án ngăn cách bằng dấu phẩy, ví dụ A,C.'],
                ['HTML được phép', 'Dùng HTML đơn giản như <h2>, <h3>, <p>, <strong>, <em>, <br>, <ul>, <ol>, <li>. Không chèn script, iframe, CSS hoặc công thức Excel.'],
                ['Passage HTML', passageHtmlInstruction],
                ['Hướng dẫn HTML', 'Ghi nguyên phần Questions x–y và yêu cầu của nhóm, ví dụ Choose the correct letter, A–F.'],
                ['Nội dung câu hỏi', 'Ghi phần statement/question của đúng số câu. Không thêm số câu vào nội dung vì hệ thống tự hiển thị số.'],
                ['Đáp án 1–12', 'Dùng cho Multiple Choices, Complete List of Words và các loại thông thường. Nhập đủ lựa chọn theo đúng thứ tự; ô không dùng để trống.'],
                ['MATCHING HEADINGS (mã 4)', 'Nhóm câu hỏi dùng Loại câu hỏi=4. Cột Danh sách dùng chung nhập i=Heading thứ nhất | ii=Heading thứ hai | iii=Heading thứ ba... ở dòng đầu nhóm. Mỗi câu nhập Section A, Section B...; Đáp án đúng nhập vị trí heading A/B/C... hoặc 1/2/3...'],
                ['MATCHING HEADINGS - Passage', 'Trong Passage HTML, đặt đúng một }{HEADING}{ ngay sau từng nhãn đoạn cần ghép, ví dụ <p><strong>A</strong> }{HEADING}{</p>. Số ký hiệu phải bằng số câu Matching Heading và theo đúng thứ tự câu.'],
                ['MATCHING HEADINGS - tự sửa', 'Importer sẽ tự chèn ký hiệu nếu nhãn A/B/C... nằm riêng trong thẻ như <p><strong>A</strong></p>. Tuy vậy ChatGPT phải tạo sẵn }{HEADING}{ để file rõ ràng và không phụ thuộc tự nhận diện. Khi import, Part có nhóm mã 4 tự chuyển sang Matching Heading; không cần chọn tay.'],
                ['TABLE AND LIST (mã 10)', 'Nhập danh sách chung tại cột Danh sách dùng chung theo dạng A=Jim Bowler | B=Alan Thorne | C=Tim Flannery. Có thể nhập tiêu đề riêng của danh sách tại cột Tiêu đề danh sách; nếu trống hệ thống dùng “List of Researchers”.'],
                ['TABLE AND LIST - đáp án', 'Các cột Đáp án 1–12 để trống. Cột Đáp án đúng của mỗi câu nhập A/B/C… tương ứng lựa chọn đúng. Trên bài làm, bảng hiện A/B/C… và danh sách hiện dưới bảng.'],
                ['LISTENING TWO-COLUMN DRAG & DROP (mã 15)', 'Dùng cho dạng kéo-thả hai cột. Mỗi dòng là một nhãn/câu bên trái. Danh sách dùng chung là ngân hàng đáp án bên phải; Tiêu đề danh sách có thể là Features, Places, People…; Đáp án đúng nhập A/B/C…'],
                ['SENTENCE ENDINGS (mã 14)', 'Dùng cho “Complete each sentence with the correct ending”. Cột Danh sách dùng chung nhập A=is not backed... | B=is provided... ở dòng đầu nhóm. Nội dung câu hỏi là phần đầu của câu; Đáp án đúng nhập A/B/C... Học sinh kéo ending vào ô sau câu.'],
                ['FILLING GAPS MỚI / ONE EDITOR (mã 11)', 'Mọi dạng điền từ mới phải dùng mã 11. Dòng đầu nhóm chứa toàn bộ đoạn/các câu và đúng một ký hiệu ' + oneEditorMarkers + ' cho mỗi số câu. Mỗi số câu bắt buộc có một dòng riêng; Đáp án 1 của từng dòng là ' + oneEditorAnswer + ' của chính câu đó, Đáp án đúng nhập A. Các dòng sau chỉ được để trống Nội dung câu hỏi, không được bỏ dòng hoặc bỏ Đáp án 1.'],
                ['FILLING GAPS MỚI - ví dụ', 'Koster believes that games remove people’s fear of }{SPACE}{. Robertson’s view is associated with }{SPACE}{. Nhóm 2 câu phải có đúng 2 ký hiệu, đúng 2 dòng câu và cả 2 dòng đều phải có Đáp án 1. Không gõ dấu chấm/gạch dưới thay cho ô trống.'],
                ['FILLING GAPS CŨ (mã 2 và 3)', 'Chỉ giữ để tương thích và chỉnh sửa dữ liệu cũ. Không dùng mã 2 hoặc 3 khi ChatGPT tạo file import mới; luôn chuyển dạng điền từ mới sang mã 11.'],
                ['COMPLETE LIST OF WORDS (mã 13)', 'Dùng một editor và đúng một }{SPACE}{ cho mỗi câu. Nếu nhóm có N câu, phải tạo đủ N dòng câu. Trên MỌI dòng của nhóm, lặp lại nguyên vẹn cùng danh sách ở Đáp án 1–12: N đáp án đúng đặt trước theo đúng thứ tự số câu, rồi mới tới từ nhiễu. Danh sách A–J phải điền đủ cả 10 cột, không được dừng ở đáp án đầu. Đáp án đúng của dòng thứ 1/2/3... lần lượt là A/B/C...; không được chỉ nhập đáp án cho dòng đầu.'],
                ['MULTIPLE CHOICE - MỘT ĐÁP ÁN (mã 1)', 'Reading và Listening đều dùng mã 1, bố cục dọc một cột. Excel không dùng mã 6/Two column; nếu nhập mã 6, importer tự chuyển về mã 1.'],
                ['MULTIPLE ANSWERS (mã 5)', 'Reading và Listening dùng chung mã 5. Với nhóm Questions 21–22 hoặc Questions 1–3, tạo đủ 2 hoặc 3 dòng số câu nhưng lặp cùng Nội dung câu hỏi và cùng danh sách Đáp án 1–12. Mỗi dòng có thể đánh dấu một đáp án đúng riêng; importer tự hợp nhất và giao diện chỉ hiện một khối checkbox với dải số câu. Không dùng mã 7.'],
                ['Kiểm tra trước import', 'Đủ title; đúng ' + partCountText + '; ' + (vm.isComprehensiveMode ? 'số câu liên tục từ 1' : 'đúng khoảng số câu') + '; không trùng số; mỗi câu có đáp án; đáp án đúng khớp danh sách; không còn chữ mẫu.'],
                ['Dùng với ChatGPT', 'Gửi đề gốc cùng file mẫu này và yêu cầu ChatGPT đọc sheet PROMPT_CHATGPT. ChatGPT phải trả về một file .xlsx theo đúng cấu trúc, không trả JSON/CSV.']
            ];
            guideRows.push(
                ['Cấu trúc NOI_DUNG bắt buộc', 'Dòng 1 là tiêu đề cột; không gộp ô hoặc thêm tiêu đề phía trên. Giữ thứ tự và tên: ' + contentHeader.join(' | ')],
                ['Kiểm tra tự động trước lưu', 'Importer kiểm tra tên cột, số nguyên, số câu bị thiếu/lặp, loại trong cùng nhóm, lựa chọn bị lệch cột, đáp án đúng và số ký hiệu ô trống. Lỗi sẽ ghi rõ dòng hoặc ô cần sửa; file chưa hợp lệ chưa được gửi lên máy chủ.'],
                ['Xác nhận đã lưu', 'Chỉ thông báo import thành công sau khi máy chủ trả về mã bài đã lưu. Nếu API báo lỗi, câu hỏi đã đọc vẫn ở màn hình; đọc lỗi, sửa hoặc đăng nhập lại rồi bấm Lưu nháp. Không coi thông báo đã đọc file là đã lưu.']
            );
            if (vm.isComprehensiveMode) {
                guideRows.splice(3, 0,
                    ['VIẾT CẢ CÂU (mã 11)', sentenceImportGuide.trim() + ' Điền A tại Đáp án đúng. Xem câu 4 trong NOI_DUNG.'],
                    ['TÌM VÀ SỬA LỖI (mã 19)', findMistakesImportGuide + ' Xem nhóm 1 có một lỗi và nhóm 2 có bốn lỗi ở VI_DU_FIND_MISTAKES.'],
                    ['VIDEO - dùng chung mẫu này', 'Import bằng nút Import Excel hiện có. Điền Video URL trong THONG_TIN để hệ thống tự chuyển sang bài video: video bên trái, câu hỏi bên phải. Mỗi bài dùng một video. Link và câu hỏi ví dụ chỉ minh họa định dạng; thay bằng dữ liệu thật trước khi xuất bản.'],
                    ['VIDEO - link hỗ trợ', 'YouTube: link watch, youtu.be, Shorts hoặc live. TikTok: dùng link đầy đủ https://www.tiktok.com/@ten/video/123...; mở link rút gọn để lấy link đầy đủ. Có thể dùng link trực tiếp MP4/WebM/OGG. Video cần xem và nhúng được.'],
                    ['VIDEO - Mốc video', 'Cột Mốc video trong NOI_DUNG dùng văn bản phút:giây, ví dụ 01:30 = 1 phút 30 giây, 00:00 = đầu video; trên một giờ dùng 1:02:03. Không nhập 01:75 hoặc giờ Excel. Mốc phải nằm trong thời lượng video. Bài văn bản để trống cột này.'],
                    ['VIDEO - từng câu / nhóm câu', 'Mã 1: mỗi dòng câu hỏi có mốc riêng. Các loại dùng chung nội dung như mã 5, 11, 13, 19: nhập mốc ở dòng đầu nhóm; các dòng sau để trống để kế thừa hoặc lặp đúng mốc đó. Không dùng các mốc khác nhau trong cùng nhóm.'],
                    ['VIDEO - ví dụ và kiểm tra', 'Ví dụ: câu 1 tại 01:30, câu 2 tại 02:30, nhóm điền từ câu 3–4 tại 03:30. Sửa mốc và câu hỏi theo video thật. Sau import, kiểm tra link, thời lượng, đáp án, Folder và Xem trước rồi xuất bản. Đến mốc, video dừng để học sinh trả lời rồi tiếp tục.']
                );
            }
            var guideSheet = XLSX.utils.aoa_to_sheet(guideRows);
            guideSheet['!cols'] = [{wch: 31}, {wch: 125}];
            XLSX.utils.book_append_sheet(workbook, guideSheet, 'HUONG_DAN');

            var promptRows = [
                ['PROMPT DÀNH CHO CHATGPT - PHẢI THỰC HIỆN ĐÚNG TOÀN BỘ'],
                ['Bạn là chuyên gia số hóa ' + (vm.isComprehensiveMode ? 'bài tập tổng hợp' : 'đề IELTS ' + modeName) + '. Tôi gửi kèm (1) nội dung bài gốc và (2) file Excel mẫu này. Hãy phân tích toàn bộ nội dung và tạo một file Excel .xlsx hoàn chỉnh để tôi import trực tiếp vào hệ thống.'],
                ['YÊU CẦU BẮT BUỘC'],
                ['1. Giữ nguyên các sheet HUONG_DAN, PROMPT_CHATGPT, THONG_TIN, NOI_DUNG, LOAI_CAU_HOI và toàn bộ sheet VI_DU_*; không đổi tên cột trong NOI_DUNG.'],
                ['2. Trong THONG_TIN, giữ nguyên Loại bài=' + modeUpper + ', điền Tiêu đề và xử lý Audio URL theo quy tắc: ' + audioInstruction + (vm.isListeningMode ? ' Nếu đề cung cấp audio riêng, điền đúng Audio Part 1, Audio Part 2, Audio Part 3 và Audio Part 4; không tự bịa URL. Nếu chỉ có audio toàn bài, để trống các ô Part.' : '')],
                ['3. ' + partStructureInstruction + ' Giữ đúng số câu, thứ tự câu và đáp án gốc.'],
                ['4. Mỗi nhóm câu liên tiếp có cùng Part, Nhóm, Loại câu hỏi và Hướng dẫn HTML. Passage HTML chỉ lặp một lần ở dòng đầu mỗi Part.'],
                ['4A. ' + promptPartHeaderInstruction],
                ['5. Chọn mã theo LOAI_CAU_HOI: Multiple Choice một đáp án=1 cho cả Reading/Listening; Multiple Answers=5 cho cả Reading/Listening; Matching Headings=4; Table and List=10; mọi dạng điền từ/gap mới=11; Complete List of Words=13; Sentence Endings=14; Listening Two-column Drag & Drop=15. TUYỆT ĐỐI không dùng mã 2, 3, 6 hoặc 7 trong file mới. Mã 6/7 chỉ là dữ liệu cũ và importer sẽ chuyển 6→1, 7→5.'],
                ['6. Với mã 4, 10, 14 hoặc 15, cột Danh sách dùng chung nhập một lần ở dòng đầu nhóm theo dạng ký hiệu=nội dung, ngăn cách bằng |. Các dòng sau để trống cột này để kế thừa. Các cột Đáp án 1–12 để trống; Đáp án đúng nhập A/B/C… theo vị trí.'],
                ['6A. Riêng Matching Headings mã 4: Passage HTML phải có đúng một }{HEADING}{ sau từng nhãn đoạn được hỏi, ví dụ <p><strong>A</strong> }{HEADING}{</p>. Số }{HEADING}{ phải bằng số câu của nhóm và thứ tự A/B/C... phải trùng Nội dung câu hỏi Section A/Section B/Section C...'],
                ['7. Với mã 11, Nội dung câu hỏi ở dòng đầu nhóm chứa toàn bộ đoạn và đúng một ký hiệu ' + oneEditorMarkers + ' cho mỗi số câu theo đúng thứ tự. BẮT BUỘC tạo một dòng cho từng số câu; trên mỗi dòng nhập đầy đủ ' + oneEditorAnswer + ' của chính câu đó tại Đáp án 1 và nhập A tại Đáp án đúng. Chỉ Nội dung câu hỏi ở các dòng sau được để trống. Không được bỏ Đáp án 1 của câu thứ hai trở đi và không thay ký hiệu ô trống bằng dấu chấm/gạch dưới.' + sentenceImportGuide],
                ['7A. Với mã 13 Complete List of Words: nhóm N câu phải có đúng N ký hiệu }{SPACE}{ và đúng N dòng. Xác định đủ N đáp án đúng trước, sắp theo số câu tăng dần, rồi mới thêm từ nhiễu. Lặp lại TOÀN BỘ danh sách giống hệt ở các cột Đáp án 1–12 trên TẤT CẢ N dòng; Đáp án đúng của các dòng lần lượt A, B, C... Không chỉ điền dòng đầu và không được bỏ bất kỳ lựa chọn nào ở cuối danh sách. Ví dụ câu 31–35 có danh sách A–J: cả 5 dòng đều phải điền đủ cùng 10 đáp án, và Đáp án đúng lần lượt A/B/C/D/E.'],
                ['8. Với mã 1, nhập lựa chọn vào Đáp án 1–12 và đúng một Đáp án đúng. Tất cả Multiple Choice import từ Reading/Listening đều là một cột dọc; không dùng mã 6.'],
                ['8A. Với mã 5 Multiple Answers, nhóm N số câu phải có đúng N dòng liên tiếp, cùng Part + Nhóm, cùng câu hỏi và cùng danh sách lựa chọn. Ví dụ Questions 21–22: dòng 21 và 22 lặp nguyên câu hỏi và 5 đáp án; nếu A và C đúng thì nhập A ở dòng 21, C ở dòng 22 (hoặc A,C trên cả hai dòng). Importer hợp nhất thành một khối Questions 21–22, tự tích A và C, người dùng chỉ thấy một câu hỏi và một danh sách checkbox.'],
                ['9. Passage và hướng dẫn dùng HTML đơn giản. Giữ nguyên nội dung đề, chính tả, dấu câu, tên riêng, tiêu đề đoạn và ký hiệu A/B/C…; không tóm tắt.'],
                ['10. Không tạo macro, công thức, liên kết tới workbook ngoài, sheet phụ hoặc cột phụ. Không để ô lỗi Excel. File phải mở được bằng Excel và SheetJS.' + (vm.isComprehensiveMode ? ' Video URL là trường link video được phép sử dụng.' : '')],
                ['11. Tự kiểm tra từng dòng trước khi xuất file: ' + (vm.isComprehensiveMode ? 'số câu phải liên tục từ 1; chỉ dùng Part 1' : 'đủ 40 câu nếu đề đủ 40; đúng part') + '; không trùng/thiếu số; KHÔNG có dòng câu nào thiếu Đáp án 1 khi loại yêu cầu đáp án; Đáp án đúng khớp lựa chọn; mã 4 có số }{HEADING}{ bằng số câu; mã 11 và 13 có số ký hiệu ô trống bằng số câu. Với mã 13, kiểm tra mọi dòng đều có cùng danh sách đầy đủ và số đáp án đúng không nhỏ hơn số câu. Nếu còn thiếu dù chỉ một đáp án thì phải sửa xong mới tạo file.'],
                ['KẾT QUẢ ĐẦU RA'],
                ['Chỉ gửi lại file .xlsx hoàn chỉnh. Không gửi JSON, CSV hoặc hướng dẫn thay thế cho file. Nếu đề gốc thiếu dữ liệu, ghi rõ phần thiếu trong một tin nhắn ngắn và không tự bịa đáp án.']
            ];
            promptRows.splice(3, 0,
                ['TRƯỚC KHI LÀM: đọc THONG_TIN, dòng tiêu đề NOI_DUNG, LOAI_CAU_HOI và các ví dụ liên quan. Dùng chính workbook mẫu làm đầu ra; thay dữ liệu trong THONG_TIN và NOI_DUNG, giữ lại các sheet hướng dẫn. Không tạo một bảng mới theo suy đoán.'],
                ['SCHEMA NOI_DUNG: đúng ' + contentHeader.length + ' cột, dòng 1 theo thứ tự: ' + contentHeader.join(' | ') + '. Không đổi tên, bỏ, dịch hoặc gộp cột. Không thêm hàng tiêu đề/trang bìa trên dòng 1. Ô không sử dụng để trống thật, không ghi None, N/A, dấu gạch hoặc dấu ba chấm.'],
                ['MỖI DÒNG: một số câu nguyên dương duy nhất; không ghi 1–3 hoặc 1.5. Điền rõ Part, Nhóm và Loại câu hỏi trên từng dòng để tránh nhầm kế thừa. Các dòng cùng Part + Nhóm bắt buộc cùng loại; đổi Nhóm khi thay loại hoặc thay nội dung dùng chung.'],
                ['LỰA CHỌN: nhập liền từ Đáp án 1, không bỏ trống cột giữa. Mã 1 có ít nhất hai lựa chọn và đúng một đáp án đúng. Mã 5 dùng chung câu hỏi và danh sách lựa chọn trên mọi dòng. Mã 4/10/14/15 dùng một danh sách chung; không thay danh sách giữa nhóm.'],
                ['KIỂM TRA CUỐI: đọc lại file .xlsx đã lưu, kiểm tra từng dòng và từng nhóm theo các quy tắc dưới đây. Với mã 11/13, đếm các ký hiệu ô trống được phép và đối chiếu số dòng đáp án. Với mã 13, các dòng lặp cùng danh sách đủ từ và đáp án đúng A/B/C... theo thứ tự. Không trả file còn sai cột, thiếu câu hoặc thiếu đáp án.'],
                ['NẾU THIẾU DỮ LIỆU: hỏi đúng phần thiếu trước khi tạo file; không suy đoán câu hỏi, đáp án, link hay mốc video. Nếu công cụ hiện tại không tạo được file Excel, nói rõ giới hạn; không thay bằng Markdown/CSV/JSON hoặc hứa đã tạo file nhưng không đính kèm.']
            );
            if (vm.isComprehensiveMode) {
                promptRows.splice(11, 0,
                    ['2A. Mẫu Tổng hợp này dùng chung cho văn bản và video. Nếu đề có video, đặt Loại nội dung=VIDEO và điền đúng Video URL trong THONG_TIN. Dùng link YouTube, TikTok đầy đủ hoặc file MP4/WebM/OGG được cung cấp; không tự bịa link. Nếu bài văn bản, đặt TEXT và để trống Video URL cùng cột Mốc video.'],
                    ['2B. Bài video: nhập Mốc video dưới dạng chuỗi văn bản phút:giây (01:30), hoặc giờ:phút:giây (1:02:03), giữ định dạng Text. Mã 1 cần mốc cho từng dòng. Các loại dùng chung nội dung như mã 5, 11, 13 dùng một mốc cho cả nhóm; dòng đầu nhập mốc, dòng sau để trống hoặc lặp đúng mốc. Không dùng mốc vượt thời lượng video.'],
                    ['2C. Chỉ đặt câu hỏi và đáp án từ nội dung video/đề thật. Nếu chưa có nội dung video, đáp án hoặc mốc thời gian, báo phần thiếu để người dùng bổ sung; không suy đoán từ tên hay link video.']
                );
                promptRows.splice(-2, 0, ['12. Khi đề có dạng Tìm và sửa lỗi, dùng mã 19 và tham chiếu VI_DU_FIND_MISTAKES. ' + findMistakesImportGuide + ' Đánh số các vùng [[...]] theo đúng vị trí, kể cả khi hai vùng có cùng chữ. Với bài VIDEO, nhập một Mốc video ở dòng đầu của nhóm.']);
            }
            var promptSheet = XLSX.utils.aoa_to_sheet(promptRows);
            promptSheet['!cols'] = [{wch: 150}];
            XLSX.utils.book_append_sheet(workbook, promptSheet, 'PROMPT_CHATGPT');

            var infoRows = [
                ['Trường', 'Giá trị'],
                ['Loại bài', modeUpper],
                ['Tiêu đề', vm.isComprehensiveMode ? 'Bài tập tổng hợp 01' : 'IELTS Academic ' + modeName + ' Test 01'],
                ['Audio URL', vm.isListeningMode ? 'https://example.com/audio/ielts-listening-test-01.mp3' : '']
            ];
            if (vm.isComprehensiveMode) {
                infoRows.push(
                    ['Loại nội dung', videoTemplate ? 'VIDEO' : 'TEXT'],
                    ['Video URL', templateVideoUrl]
                );
            }
            if (vm.isListeningMode) {
                infoRows.push(
                    ['Audio Part 1', 'https://example.com/audio/ielts-listening-test-01-part-1.mp3'],
                    ['Audio Part 2', 'https://example.com/audio/ielts-listening-test-01-part-2.mp3'],
                    ['Audio Part 3', 'https://example.com/audio/ielts-listening-test-01-part-3.mp3'],
                    ['Audio Part 4', 'https://example.com/audio/ielts-listening-test-01-part-4.mp3']
                );
            }
            var infoSheet = XLSX.utils.aoa_to_sheet(infoRows);
            infoSheet['!cols'] = [{wch: 22}, {wch: 70}];
            XLSX.utils.book_append_sheet(workbook, infoSheet, 'THONG_TIN');

            var contentRows;
            if (vm.isComprehensiveMode) {
                contentRows = [
                    contentHeader,
                    [1, '', 1, 1, '<p><strong>Questions 1–2</strong></p><p>Choose the correct answer.</p>', 1, 'Nội dung câu hỏi 1', 'Lựa chọn A', 'Lựa chọn B', 'Lựa chọn C', 'Lựa chọn D', '', '', '', '', '', '', '', '', '', 'A', ''],
                    ['', '', '', '', '', 2, 'Nội dung câu hỏi 2', 'TRUE', 'FALSE', 'NOT GIVEN', '', '', '', '', '', '', '', '', '', '', 'A', ''],
                    ['', '', 2, 11, '<p><strong>Questions 3–4</strong></p>', 3, '<p>Write one word. Name: }{SPACE}{</p><p>Rewrite the whole sentence correctly: The number of participants increase from 1,200 to 1,500. }{SENTENCE}{</p>', 'Harbour', '', '', '', '', '', '', '', '', '', '', '', '', 'A', ''],
                    ['', '', '', '', '', 4, '', 'The number of participants increased from 1,200 to 1,500.', '', '', '', '', '', '', '', '', '', '', '', '', 'A', '']
                ];
            } else if (vm.isListeningMode) {
                contentRows = [
                    contentHeader,
                    [1, part1PassageExample, 1, 11, '<p><strong>Questions 1–2</strong></p><p>Write ONE WORD ONLY for each answer.</p>', 1, 'Name: }{SPACE}{. Preferred day: }{SPACE}{.', 'Harbour', '', '', '', '', '', '', '', '', '', '', '', '', 'A', ''],
                    ['', '', '', '', '', 2, '', 'Tuesday', '', '', '', '', '', '', '', '', '', '', '', '', 'A', ''],
                    [2, part2PassageExample, 1, 5, '<p><strong>Questions 11–12</strong></p><p>Choose TWO letters, A–E.</p>', 11, 'Which TWO features had the greatest impact?', 'the local examples', 'the broad focus', 'the practical suggestions', 'the policy implications', 'the visual material', '', '', '', '', '', '', '', '', 'A', ''],
                    ['', '', '', '', '', 12, 'Which TWO features had the greatest impact?', 'the local examples', 'the broad focus', 'the practical suggestions', 'the policy implications', 'the visual material', '', '', '', '', '', '', '', '', 'C', ''],
                    [3, part3PassageExample, 1, 15, '<p><strong>Questions 21–22</strong></p><p>Match each category with the correct feature and move it into the gap.</p>', 21, 'Impression fossils', '', '', '', '', '', '', '', '', '', '', '', '', 'A=They are very rare. | B=They are three-dimensional. | C=They contain plant-cell information.', 'A', 'Features'],
                    ['', '', '', '', '', 22, 'Cast fossils', '', '', '', '', '', '', '', '', '', '', '', '', '', 'B', 'Features'],
                    [4, part4PassageExample, 1, 1, '<p><strong>Questions 31–32</strong></p><p>Choose the correct answer.</p>', 31, 'Nội dung câu hỏi 31', 'Lựa chọn A', 'Lựa chọn B', 'Lựa chọn C', '', '', '', '', '', '', '', '', '', '', 'B', ''],
                    ['', '', '', '', '', 32, 'Nội dung câu hỏi 32', 'Lựa chọn A', 'Lựa chọn B', 'Lựa chọn C', '', '', '', '', '', '', '', '', '', '', 'C', '']
                ];
            } else {
                contentRows = [
                    contentHeader,
                    [1, part1PassageExample, 1, 1, '<p><strong>Questions 1–2</strong></p><p>Choose the correct answer.</p>', 1, 'Nội dung câu hỏi 1', 'Lựa chọn A', 'Lựa chọn B', 'Lựa chọn C', 'Lựa chọn D', '', '', '', '', '', '', '', '', '', 'A', ''],
                    ['', '', '', '', '', 2, 'Nội dung câu hỏi 2', 'TRUE', 'FALSE', 'NOT GIVEN', '', '', '', '', '', '', '', '', '', '', 'A', ''],
                    [2, part2PassageExample, 1, 4, '<p><strong>Questions 14–15</strong></p><p>Choose the correct heading for each section.</p>', 14, 'Section A', '', '', '', '', '', '', '', '', '', '', '', '', 'i=Heading about section B | ii=Heading about section A | iii=Heading not used', 'B', ''],
                    ['', '', '', '', '', 15, 'Section B', '', '', '', '', '', '', '', '', '', '', '', '', '', 'A', ''],
                    [3, part3PassageExample, 1, 10, '<p><strong>Questions 27–28</strong></p><p>Match each statement with the correct option, A–F.</p>', 27, 'Our human ancestors did not originate in only one area.', '', '', '', '', '', '', '', '', '', '', '', '', 'A=Jim Bowler | B=Alan Thorne | C=Tim Flannery | D=Rainer Grün | E=Richard Roberts and Tim Flannery | F=Judith Field and Richard Fullager', 'A', 'List of Researchers'],
                    ['', '', '', '', '', 28, 'The extinction of the megafauna happened within a particular period.', '', '', '', '', '', '', '', '', '', '', '', '', '', 'C', 'List of Researchers']
                ];
            }
            if (vm.isComprehensiveMode) {
                var exampleVideoCues = ['01:30', '02:30', '03:30', ''];
                angular.forEach(contentRows.slice(1), function (row, rowIndex) {
                    row.push(videoTemplate ? exampleVideoCues[rowIndex] : '');
                });
            }
            var contentSheet = XLSX.utils.aoa_to_sheet(contentRows);
            contentSheet['!cols'] = [
                {wch: 8}, {wch: 55}, {wch: 9}, {wch: 18}, {wch: 55}, {wch: 10}, {wch: 35},
                {wch: 20}, {wch: 20}, {wch: 20}, {wch: 20}, {wch: 20}, {wch: 20}, {wch: 20}, {wch: 20},
                {wch: 20}, {wch: 20}, {wch: 20}, {wch: 20}, {wch: 90}, {wch: 16}, {wch: 30}
            ];
            if (vm.isComprehensiveMode) {
                contentSheet['!cols'][7] = {wch: 55};
                contentSheet['!cols'].push({wch: 16});
                angular.forEach(contentRows.slice(1), function (row, rowIndex) {
                    var cueCell = contentSheet['W' + (rowIndex + 2)];
                    if (cueCell) { cueCell.z = '@'; }
                });
            }
            contentSheet['!autofilter'] = {ref: 'A1:' + (vm.isComprehensiveMode ? 'W' : 'V') + contentRows.length};
            XLSX.utils.book_append_sheet(workbook, contentSheet, 'NOI_DUNG');

            var typeImportNotes = {
                1: 'Một đáp án: dùng cho Multiple Choice của cả Reading và Listening, TRUE/FALSE/NOT GIVEN, YES/NO/NOT GIVEN. Nhập lựa chọn ở Đáp án 1–12 và một Đáp án đúng. Import luôn hiển thị dọc một cột.',
                2: 'LEGACY - Filling Gaps cũ. Chỉ dùng cho đề cũ; không dùng trong file import mới. Dạng điền từ mới phải dùng mã 11.',
                3: 'LEGACY - Filling Gaps Enter cũ. Chỉ dùng cho đề cũ; không dùng trong file import mới. Dạng điền từ mới phải dùng mã 11.',
                4: 'Matching Headings. Danh sách heading dùng chung nhập một lần; Passage HTML có một }{HEADING}{ sau mỗi nhãn A/B/C...; mỗi câu dùng Đáp án đúng A–Z theo vị trí heading. Importer tự đặt Part về loại Matching Heading.',
                5: 'Multiple Choices - Multiple Answers dùng chung cho Reading và Listening. Nhóm N số câu tạo N dòng cùng prompt/options; importer hợp nhất các đáp án đúng và người dùng chỉ thấy một khối checkbox có dải số câu.',
                6: 'LEGACY/UI ONLY - Multiple Choices - Two column. Không dùng trong Excel mới; importer luôn chuyển mã 6 về mã 1 dọc một cột.',
                7: 'LEGACY - Multiple Answers cũ của Listening. Không dùng trong Excel mới; importer luôn chuyển mã 7 về mã 5.',
                8: vm.isListeningMode ? 'Matching/drop box cho Listening; giữ đúng danh sách lựa chọn và thứ tự đáp án.' : 'Matching Heading kiểu Listening/drop box; không ưu tiên cho IELTS Reading.',
                9: vm.isListeningMode ? 'Map/diagram Listening; Passage HTML giữ ảnh/bản đồ và các vị trí cần trả lời.' : 'Map/diagram kiểu Listening; không ưu tiên cho IELTS Reading.',
                10: 'TABLE AND LIST. Danh sách dùng chung nhập ở cột Danh sách dùng chung; tiêu đề hiển thị nhập ở cột Tiêu đề danh sách; mỗi câu dùng Đáp án đúng A–Z.',
                11: 'Filling Gaps New / một editor. Dòng đầu chứa toàn bộ nội dung và đúng một ký hiệu ' + oneEditorMarkers + ' cho mỗi câu; bắt buộc đủ một dòng cho từng số câu; Đáp án 1 từng dòng là ' + oneEditorAnswer + ', Đáp án đúng=A. Không dùng mã 2 hoặc 3 cho đề mới.',
                12: 'MATCHING INFORMATION. Nhập cùng danh sách lựa chọn theo thứ tự ở Đáp án 1–12 cho mỗi câu.',
                13: 'Complete List of Words. Một editor; N đáp án đúng đặt trước theo thứ tự N câu, sau đó mới tới từ nhiễu. Phải lặp nguyên danh sách Đáp án 1–12 trên mọi dòng trong nhóm; danh sách A–J phải đủ 10 mục; Đáp án đúng lần lượt A/B/C... Không chỉ nhập dòng đầu.',
                14: 'Complete each sentence with the correct ending. Danh sách endings chung nhập ở cột Danh sách dùng chung; mỗi câu dùng Đáp án đúng A–Z.',
                15: 'Listening Two-column Drag & Drop. Mỗi câu là một nhãn bên trái; danh sách dùng chung là các thẻ kéo ở cột phải; dùng Tiêu đề danh sách để đặt tên cột phải.'
            };
            var typeRows = [['Mã', 'Loại câu hỏi', 'Quy tắc nhập chính xác']];
            angular.forEach(vm.questionPackageTypes, function (type) {
                if (Number(type.id) === 6 || Number(type.id) === 7 || Number(type.id) === 18 || Number(type.id) === 19) {
                    return;
                }
                typeRows.push([type.id, type.name, typeImportNotes[type.id] || type.notice]);
            });
            if (vm.isComprehensiveMode) {
                typeRows.push([19, 'Tìm và sửa lỗi (Find Mistakes)', 'Một dòng cho mỗi lỗi. Xem VI_DU_FIND_MISTAKES và HUONG_DAN.']);
            }
            var typeSheet = XLSX.utils.aoa_to_sheet(typeRows);
            typeSheet['!cols'] = [{wch: 10}, {wch: 42}, {wch: 75}];
            XLSX.utils.book_append_sheet(workbook, typeSheet, 'LOAI_CAU_HOI');

            var matchingExampleSheet = XLSX.utils.aoa_to_sheet([
                ['TABLE AND LIST (MÃ 10) - VÍ DỤ CHUẨN'],
                ['Tên hiển thị dưới bảng', 'Giá trị trong cột Danh sách dùng chung'],
                ['A', 'Jim Bowler'],
                ['B', 'Alan Thorne'],
                ['C', 'Tim Flannery'],
                ['D', 'Rainer Grün'],
                ['E', 'Richard Roberts and Tim Flannery'],
                ['F', 'Judith Field and Richard Fullager'],
                [],
                ['Chuỗi nhập vào NOI_DUNG'],
                ['A=Jim Bowler | B=Alan Thorne | C=Tim Flannery | D=Rainer Grün | E=Richard Roberts and Tim Flannery | F=Judith Field and Richard Fullager'],
                [],
                ['Quy tắc', 'Nhập chuỗi trên ở dòng đầu của nhóm mã 10. Các dòng câu tiếp theo cùng nhóm để trống cột Danh sách dùng chung. Đáp án đúng dùng A–F.']
            ]);
            matchingExampleSheet['!cols'] = [{wch: 28}, {wch: 125}];
            XLSX.utils.book_append_sheet(workbook, matchingExampleSheet, 'VI_DU_TABLE_AND_LIST');

            var headingExampleSheet = XLSX.utils.aoa_to_sheet([
                ['MATCHING HEADINGS (MÃ 4) - VÍ DỤ CHUẨN'],
                ['Ký hiệu trong đề', 'Nội dung heading'],
                ['i', 'Being able to experiment without consequences'],
                ['ii', 'Why stories are included in games'],
                ['iii', 'The key role of the unexpected for game players'],
                ['iv', 'Transferring features of games to other types of products'],
                [],
                ['Chuỗi nhập vào cột Danh sách dùng chung'],
                ['i=Being able to experiment without consequences | ii=Why stories are included in games | iii=The key role of the unexpected for game players | iv=Transferring features of games to other types of products'],
                [],
                ['Nội dung câu hỏi', 'Nhập tên section/đoạn cần ghép, ví dụ Section A.'],
                ['Đáp án đúng', 'Nhập A nếu đúng heading đầu tiên (i), B nếu đúng heading thứ hai (ii), C nếu đúng heading thứ ba (iii)… Hệ thống chấm theo vị trí trong danh sách.'],
                [],
                ['Passage HTML chuẩn', '<p><strong>A</strong> }{HEADING}{</p><p>Nội dung Section A...</p><p><strong>B</strong> }{HEADING}{</p><p>Nội dung Section B...</p>'],
                ['Vị trí ký hiệu', '}{HEADING}{ phải nằm ngay sau nhãn của section cần ghép. Có 6 câu Section A–F thì Passage phải có đúng 6 ký hiệu theo thứ tự A–F.'],
                ['Tự nhận diện khi import', 'Nếu passage chỉ có <p><strong>A</strong></p>, <p><strong>B</strong></p>..., hệ thống sẽ thử tự chèn. File do ChatGPT tạo vẫn phải ghi sẵn ký hiệu để tránh sai khi HTML phức tạp.'],
                ['Loại của Passage', 'Chỉ cần nhóm câu hỏi dùng mã 4. Khi import, hệ thống tự đặt Part/Passage thành Matching Heading; không cần sửa tay sau import.']
            ]);
            headingExampleSheet['!cols'] = [{wch: 34}, {wch: 125}];
            XLSX.utils.book_append_sheet(workbook, headingExampleSheet, 'VI_DU_MATCHING_HEADING');

            var endingExampleSheet = XLSX.utils.aoa_to_sheet([
                ['COMPLETE EACH SENTENCE WITH THE CORRECT ENDING (MÃ 14)'],
                ['Ký hiệu', 'Ending'],
                ['A', 'is not backed by scientific evidence.'],
                ['B', 'is provided by memory.'],
                ['C', 'has been especially fruitful in recent times.'],
                ['D', 'causes us to overlook other details.'],
                ['E', 'has sparked significant public debate.'],
                ['F', 'is challenging for us to accept.'],
                ['G', 'helps us see the overall picture more clearly.'],
                [],
                ['Chuỗi nhập vào cột Danh sách dùng chung'],
                ['A=is not backed by scientific evidence. | B=is provided by memory. | C=has been especially fruitful in recent times. | D=causes us to overlook other details. | E=has sparked significant public debate. | F=is challenging for us to accept. | G=helps us see the overall picture more clearly.'],
                [],
                ['Nội dung câu hỏi', 'Chỉ nhập phần đầu của từng câu, không thêm ending và không cần tự gõ ô trống. Giao diện tự đặt ô kéo-thả ngay sau nội dung.'],
                ['Đáp án đúng', 'Nhập A–G theo ending đúng. Chỉ nhập danh sách dùng chung ở dòng đầu của nhóm; các dòng sau để trống.']
            ]);
            endingExampleSheet['!cols'] = [{wch: 34}, {wch: 145}];
            XLSX.utils.book_append_sheet(workbook, endingExampleSheet, 'VI_DU_SENTENCE_ENDINGS');

            var oneWordExampleSheet = XLSX.utils.aoa_to_sheet([
                ['ONE WORD ONLY / FILLING GAPS NEW (MÃ 11)'],
                ['Trường', 'Giá trị mẫu và quy tắc'],
                ['Hướng dẫn HTML', '<p><strong>Questions 24–26</strong></p><p>Complete the sentences. Choose ONE WORD ONLY from the passage for each answer.</p>'],
                ['Nội dung câu hỏi ở dòng câu 24', 'Koster believes that games remove people’s fear of }{SPACE}{. Robertson’s view is that games feel exciting partly because of the }{SPACE}{ associated with them. Narrative games are structured so that the first and last parts are both }{SPACE}{.'],
                ['Nội dung câu hỏi ở dòng 25 và 26', 'Để trống. Toàn bộ nội dung chung chỉ đặt ở dòng đầu nhóm.'],
                ['Đáp án 1 dòng 24', 'Nhập đúng một từ là đáp án câu 24.'],
                ['Đáp án 1 dòng 25', 'Nhập đúng một từ là đáp án câu 25.'],
                ['Đáp án 1 dòng 26', 'Nhập đúng một từ là đáp án câu 26.'],
                ['Đáp án đúng của cả ba dòng', 'A'],
                ['Kiểm tra bắt buộc', 'Nhóm có 3 câu thì nội dung dòng đầu phải có đúng 3 ký hiệu }{SPACE}{ theo đúng thứ tự câu 24, 25, 26.']
            ]);
            oneWordExampleSheet['!cols'] = [{wch: 38}, {wch: 145}];
            XLSX.utils.book_append_sheet(workbook, oneWordExampleSheet, 'VI_DU_ONE_WORD_ONLY');

            var completeListExampleSheet = XLSX.utils.aoa_to_sheet([
                ['COMPLETE LIST OF WORDS (MÃ 13) - VÍ DỤ KHÔNG ĐƯỢC THIẾU ĐÁP ÁN'],
                ['Nhóm câu', '31–35 (5 câu, vì vậy phải có đúng 5 dòng và đúng 5 ký hiệu }{SPACE}{)'],
                ['Nội dung câu hỏi dòng 31', 'In cities, horse manure led to }{SPACE}{ and diseases. Horses might cause }{SPACE}{. The }{SPACE}{ was damaged. Producers created }{SPACE}{. Workers needed }{SPACE}{.'],
                ['Nội dung câu hỏi dòng 32–35', 'Để trống vì toàn bộ nội dung nằm trong editor chung ở dòng 31.'],
                [],
                ['Số câu', 'Đáp án 1 (A)', 'Đáp án 2 (B)', 'Đáp án 3 (C)', 'Đáp án 4 (D)', 'Đáp án 5 (E)', 'Đáp án 6 (F)', 'Đáp án 7 (G)', 'Đáp án 8 (H)', 'Đáp án 9 (I)', 'Đáp án 10 (J)', 'Đáp án đúng'],
                [31, 'unpleasant smells', 'injuries', 'environment', 'financial controls', 'food', 'diseases', 'untrained workers', 'small-scale cultivation', 'migrant workers', 'national governments', 'A'],
                [32, 'unpleasant smells', 'injuries', 'environment', 'financial controls', 'food', 'diseases', 'untrained workers', 'small-scale cultivation', 'migrant workers', 'national governments', 'B'],
                [33, 'unpleasant smells', 'injuries', 'environment', 'financial controls', 'food', 'diseases', 'untrained workers', 'small-scale cultivation', 'migrant workers', 'national governments', 'C'],
                [34, 'unpleasant smells', 'injuries', 'environment', 'financial controls', 'food', 'diseases', 'untrained workers', 'small-scale cultivation', 'migrant workers', 'national governments', 'D'],
                [35, 'unpleasant smells', 'injuries', 'environment', 'financial controls', 'food', 'diseases', 'untrained workers', 'small-scale cultivation', 'migrant workers', 'national governments', 'E'],
                [],
                ['Quy tắc bắt buộc', 'Danh sách A–J (Đáp án 1–10) phải được lặp giống hệt trên cả 5 dòng. Năm đáp án đúng nằm ở 5 vị trí đầu theo thứ tự câu 31–35; năm từ nhiễu đặt phía sau. Không được chỉ điền danh sách ở dòng 31 hoặc bỏ các đáp án cuối.']
            ]);
            completeListExampleSheet['!cols'] = [
                {wch: 28}, {wch: 30}, {wch: 24}, {wch: 24}, {wch: 24}, {wch: 24}, {wch: 24},
                {wch: 24}, {wch: 26}, {wch: 24}, {wch: 26}, {wch: 18}
            ];
            XLSX.utils.book_append_sheet(workbook, completeListExampleSheet, 'VI_DU_COMPLETE_LIST');

            var multipleAnswersExampleSheet = XLSX.utils.aoa_to_sheet([
                ['MULTIPLE CHOICES - MULTIPLE ANSWERS (MÃ 5)'],
                ['Mục tiêu hiển thị', 'Một khối Questions 21–22, một câu hỏi, một danh sách checkbox; người dùng chọn đúng 2 đáp án.'],
                ['Part', 'Nhóm', 'Loại câu hỏi', 'Số câu', 'Nội dung câu hỏi', 'Đáp án 1 (A)', 'Đáp án 2 (B)', 'Đáp án 3 (C)', 'Đáp án 4 (D)', 'Đáp án 5 (E)', 'Đáp án đúng'],
                [3, 1, 5, 21, 'Which TWO features had the greatest impact on the students?', 'the references to local problems', 'the broad focus of the examples', 'the practical suggestions for solutions', 'the type of issues discussed', 'the implications for government policy', 'A'],
                [3, 1, 5, 22, 'Which TWO features had the greatest impact on the students?', 'the references to local problems', 'the broad focus of the examples', 'the practical suggestions for solutions', 'the type of issues discussed', 'the implications for government policy', 'C'],
                [],
                ['Quy tắc bắt buộc', 'Hai dòng dùng cùng Part, cùng Nhóm=1, cùng mã 5, cùng câu hỏi và cùng năm lựa chọn. Dòng 21 đánh dấu A, dòng 22 đánh dấu C. Importer tự hợp nhất A+C và chỉ hiển thị một khối Questions 21–22.'],
                ['Cách khác hợp lệ', 'Có thể nhập A,C ở cột Đáp án đúng trên cả hai dòng; kết quả import vẫn tự gộp và tích đúng A cùng C.'],
                ['Không được dùng', 'Không dùng mã 7. Không tách thành hai câu hỏi hiển thị giống nhau. Không dùng mã 6/Two column cho dữ liệu Excel.']
            ]);
            multipleAnswersExampleSheet['!cols'] = [
                {wch: 24}, {wch: 18}, {wch: 18}, {wch: 12}, {wch: 65},
                {wch: 38}, {wch: 38}, {wch: 42}, {wch: 34}, {wch: 42}, {wch: 18}
            ];
            XLSX.utils.book_append_sheet(workbook, multipleAnswersExampleSheet, 'VI_DU_MULTIPLE_ANSWERS');

            if (vm.isComprehensiveMode) {
                var findMistakesExamples = [
                    [1, 1, 'Yesterday, [[she]] [[go]] to [[school]].', 'went', 2],
                    [2, 2, 'Last Sunday, [[my brother]] [[go]] to the market. He [[buy]] [[some apples]] and [[two loafs of bread]]. On the way home, he [[run into]] [[an old friend]].', 'went', 2],
                    [2, 3, '', 'bought', 3],
                    [2, 4, '', 'two loaves of bread', 5],
                    [2, 5, '', 'ran into', 6]
                ];
                var positionColumn = contentHeader.indexOf('Đáp án đúng');
                var findMistakesRows = findMistakesExamples.map(function (example) {
                    var row = [1, '', example[0], 19, '', example[1], example[2], example[3]];
                    row[positionColumn] = example[4];
                    return row;
                });
                var findMistakesSheet = XLSX.utils.aoa_to_sheet([contentHeader].concat(findMistakesRows));
                findMistakesSheet['!cols'] = contentSheet['!cols'].map(function (column) { return angular.copy(column); });
                findMistakesSheet['!cols'][6] = {wch: 130};
                XLSX.utils.book_append_sheet(workbook, findMistakesSheet, 'VI_DU_FIND_MISTAKES');
            }

            var templateFileName = vm.isComprehensiveMode
                ? 'mau_import_bai_tap_tong_hop.xlsx'
                : (vm.isListeningMode ? 'mau_import_ielts_listening.xlsx' : 'mau_import_ielts_reading.xlsx');
            XLSX.writeFile(workbook, templateFileName);
            toastr.success('Đã tải file Excel mẫu ' + modeName + '.', vm.isComprehensiveMode ? 'Bài tập Tổng hợp' : 'IELTS ' + modeName);
        };

        vm.status = {id: 3, name: "Tất cả (no listening)"};
        vm.statuses = [
            // {id: 1, name: "Chưa thuộc"},
            // {id: 2, name: "Thuộc"},
            // {id: 3, name: "Tất cả (no listening)"},
            // {id: 4, name:"Đánh dấu"},
            // {id: 5, name: "Listening"},
            {id: 6, name: "Bản nháp (chưa hiển thị)"},
            {id: 7, name: "Đã xuất bản (hiển thị)"},
        ];
        
        $scope.changeStatus = function (id,status) {
            updateReadingTestCatalogStatus(
                id,
                status,
                Number(status) === 7 ? 'Đã xuất bản bài test.' : 'Đã chuyển bài test về bản nháp.'
            );
        };

        vm.showAudioListening = false;

        vm.refreshBuilderValidation();


        //--------------------- End Create Reading test -------------------------//

    }

})();
