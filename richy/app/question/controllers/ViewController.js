(function () {
    'use strict';

    angular.module('Hrm.Question').controller('ViewController', ViewController);

    ViewController.$inject = [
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
        'TopicService',
        'ComprehensiveListening',

    ];
    angular.module('Hrm.Question').directive('inputFieldSelection', function(){
        return{
            restrict: 'A',
            scope:{
                onSelected: '='
            },
            link:function(scope, elem, attrs){
                elem.on('select', function(){
                    var text = elem.val().substring(elem.prop('selectionStart'),
                        elem.prop('selectionEnd'));
                    scope.onSelected(text);
                });

                elem.on('blur', function(){ scope.onSelected('') });
                elem.on('keydown', function(){ scope.onSelected('')});
                elem.on('mousedown', function(){ scope.onSelected('')  });
            }
        }
    });

    angular.module('Hrm.Question').directive('myDraggable', ['$document', function($document) {
        return {
            link: function(scope, element, attr) {
                var startX = 0, startY = 0, x = 0, y = 0;

                element.css({
                    position: 'absolute',

                    cursor: 'all-scroll'

                });

                element.on('mousedown', function(event) {

                    startX = event.pageX - x;
                    startY = event.pageY - y;
                    $document.on('mousemove', mousemove);
                    $document.on('mouseup', mouseup);
                });

                function mousemove(event) {
                    y = event.pageY - startY;
                    x = event.pageX - startX;
                    element.css({
                        top: y + 'px',
                        left:  x + 'px'
                    });
                }

                function mouseup() {
                    $document.off('mousemove', mousemove);
                    $document.off('mouseup', mouseup);
                }

            }
        };
    }]);

    angular.module('Hrm.Question').directive('compile', ['$compile', function ($compile) {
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

    angular.module('Hrm.Question').directive('cellHighlight', function() {
        return {
            restrict: 'C',
            link: function postLink(scope, iElement, iAttrs) {
                iElement.find('td')
                    .mouseover(function() {
                        $(this).parent('tr').css('opacity', '0.7');
                    }).mouseout(function() {
                    $(this).parent('tr').css('opacity', '1.0');
                });
            }
        };
    });

    angular.module('Hrm.Question').directive('context', [

        function() {
            return {
                restrict: 'A',
                scope: '@&',
                compile: function compile(tElement, tAttrs, transclude) {
                    return {
                        post: function postLink(scope, iElement, iAttrs, controller) {
                            var ul = $('#' + iAttrs.context),
                                last = null;

                            ul.css({
                                'display': 'none'
                            });
                            $(iElement).bind('contextmenu', function(event) {
                                event.preventDefault();
                                ul.css({
                                    position: "fixed",
                                    display: "block",
                                    left: event.clientX + 'px',
                                    top: event.clientY + 'px'
                                });
                                last = event.timeStamp;
                            });

                            $(document).click(function(event) {
                                var target = $(event.target);
                                if (!target.is(".popover") && !target.parents().is(".popover")) {
                                    if (last === event.timeStamp)
                                        return;
                                    ul.css({
                                        'display': 'none'
                                    });
                                }
                            });
                        }
                    };
                }
            };
        }
    ]);

    angular.module('Hrm.Question').directive('ngRightClick', function($parse) {
        return function(scope, element, attrs) {
            var fn = $parse(attrs.ngRightClick);
            element.bind('contextmenu', function(event) {
                scope.$apply(function() {
                    event.preventDefault();
                    fn(scope, {$event:event});
                });
            });
        };
    });

    function ViewController($rootScope, $scope, toastr, $timeout, settings, utils, modal, service, $location,$stateParams,$window,blockUI,$sce,$cookies,topicService,listening) {
        $scope.$on('$viewContentLoaded', function () {

            App.initAjax();
        });

        $rootScope.settings.layout.pageContentWhite = true;
        $rootScope.settings.layout.pageBodySolid = false;
        $rootScope.settings.layout.pageSidebarClosed = false;

        var vm = this;
        vm.isDirectAssignedDailyListening = !!$stateParams.assignmentTaskId && !$stateParams.assignmentTopicId && $stateParams.assignmentSourceQuestionId != null;
        vm.isStandaloneDailyListening = $stateParams.dailyListeningId != null || vm.isDirectAssignedDailyListening;
        var requestedDailyListeningId = $stateParams.dailyListeningId != null ? $stateParams.dailyListeningId : $stateParams.assignmentSourceQuestionId;
        vm.standaloneDailyListeningId = /^\d+$/.test(String(requestedDailyListeningId || '')) && Number(requestedDailyListeningId) > 0
            ? Number(requestedDailyListeningId) : null;
        vm.standaloneListeningLoading = false;
        vm.standaloneListeningError = '';
        vm.showVoiceOption = true;
        vm.blockCopyPasteOnlyMode8 = false;

        $timeout(function () {
            loadVoices(0);
        }, 0);

        (function () {

            function isBlockMode8Now() {
                return vm && vm.blockCopyPasteOnlyMode8 === true;
            }

            function blockEvent(e) {
                if (!isBlockMode8Now()) {
                    return true;
                }

                e.preventDefault();
                e.stopPropagation();

                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }

                return false;
            }

            document.addEventListener('copy', function (e) {
                return blockEvent(e);
            }, true);

            document.addEventListener('cut', function (e) {
                return blockEvent(e);
            }, true);

            document.addEventListener('paste', function (e) {
                return blockEvent(e);
            }, true);

            document.addEventListener('contextmenu', function (e) {
                return blockEvent(e);
            }, true);

            document.addEventListener('drop', function (e) {
                return blockEvent(e);
            }, true);

            document.addEventListener('dragover', function (e) {
                return blockEvent(e);
            }, true);

            document.addEventListener('keydown', function (e) {
                if (!isBlockMode8Now()) {
                    return true;
                }

                var key = (e.key || '').toLowerCase();
                var keyCode = e.which || e.keyCode;

                var isCopy = e.ctrlKey && key === 'c';
                var isCut = e.ctrlKey && key === 'x';
                var isPaste = e.ctrlKey && key === 'v';
                var isShiftInsertPaste = e.shiftKey && keyCode === 45;

                if (isCopy || isCut || isPaste || isShiftInsertPaste) {
                    return blockEvent(e);
                }

                return true;
            }, true);

            document.addEventListener('focus', function (e) {
                if (!isBlockMode8Now()) {
                    return true;
                }

                var el = e.target;

                if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
                    el.setAttribute('autocomplete', 'off');
                    el.setAttribute('autocorrect', 'off');
                    el.setAttribute('autocapitalize', 'off');
                    el.setAttribute('spellcheck', 'false');
                }

                return true;
            }, true);

        })();

        window.addEventListener('beforeunload', function (e) {

            e.preventDefault();
            e.returnValue = '';
        });

        vm.currentUser = JSON.parse($cookies.getAll()["education.user"]);

        vm.question = {};
        vm.questions = [];
        vm.questionTable = [];
        vm.showQuestionTable = false;

        vm.toggleQuestionTable = function () {
            vm.showQuestionTable = !vm.showQuestionTable;
        };

        vm.selectedQuestions = [];
        vm.gapTableSearchText = '';
        vm.allGapQuestions = [];
        vm.showGapTitleTable = true;

        vm.toggleGapTitleTable = function () {
            vm.showGapTitleTable = !vm.showGapTitleTable;

            if (vm.showGapTitleTable && vm.bsTableControl && vm.bsTableControl.options) {
                $timeout(function () {
                    vm.bsTableControl.options.data = angular.copy(vm.questions || []);
                    vm.bsTableControl.options.totalRows = (vm.questions || []).length;
                }, 0);
            }
        };
        vm.searchGapTableByName = function () {
            var keyword = (vm.gapTableSearchText || '').toLowerCase().trim();

            if (!vm.allGapQuestions || vm.allGapQuestions.length === 0) {
                vm.allGapQuestions = angular.copy(vm.questions || []);
            }

            var filteredQuestions = [];

            if (keyword.length === 0) {
                filteredQuestions = angular.copy(vm.allGapQuestions);
            } else {
                filteredQuestions = vm.allGapQuestions.filter(function (item) {
                    var title = (
                        item.question ||
                        item.title ||
                        item.name ||
                        ''
                    ).toLowerCase();

                    return title.indexOf(keyword) !== -1;
                });
            }

            vm.questions = filteredQuestions;

            if (vm.bsTableControl && vm.bsTableControl.options) {
                vm.bsTableControl.options.data = vm.questions;
                vm.bsTableControl.options.totalRows = vm.questions.length;
            }

            if (vm.questions.length > 0) {
                $scope.chooseFillingGaps(0);
            } else {
                vm.currentCard = {};
                vm.fillingGapQuestion = '';
            }
        };

        vm.clearGapTableSearch = function () {
            vm.gapTableSearchText = '';
            vm.searchGapTableByName();
        };
        vm.pageIndex = 1;
        vm.pageSize = 10000;
        vm.searchDto = {};
        vm.answer = null;
        vm.answers = [];

        vm.myUser = {};
        vm.myUser.id = vm.currentUser.id;

        function getFullName(user) {
            if (user && user.person) {
                var firstName = user.person.firstName || '';
                var lastName = user.person.lastName || '';
                var fullName = (lastName + ' ' + firstName).trim();

                if (fullName) {
                    return fullName;
                }
            }

            return user.displayName || user.username || '';
        }

        vm.myUser.name = getFullName(vm.currentUser);

        vm.myUser.roles = vm.currentUser.roles;
        vm.isRoleView = false;
        vm.isRoleUser = false;
        vm.isRoleAdmin = false;
        angular.forEach(vm.myUser.roles, function(value, key) {
            if(value.name === "ROLE_VIEWER"){
                vm.isRoleView = true;
            }
            if(value.name === "ROLE_USER"){
                vm.isRoleUser = true;
            }
            if(value.name === "ROLE_ADMIN"){
                vm.isRoleAdmin = true;
            }
        });

        vm.users = [

            {id: 26,name:'EM YÊU INH LÍCH'},
            {id: 33,name:'CHURCH'}
        ];

        vm.haveInHashUsers = false;
        angular.forEach(vm.users, function(value, key) {
            if(value.id == vm.myUser.id){
                vm.haveInHashUsers = true;
            }
        });
        if(vm.haveInHashUsers == false){
            vm.users.push(vm.myUser);
        }

        // Đây là nguồn dữ liệu từ vựng, không phải người đang làm bài.
        // Chọn nguồn dùng chung trước khi tải category/topic để link giao bài
        // của học sinh luôn tìm thấy topic thuộc EM YÊU INH LÍCH.
        vm.selectedUser = vm.users[0];

        vm.type = {id: 1, name: "Multiple Choices", notice: "T/F/NG or Y/N/NG is also multiple choice question"};
        vm.types = [
            {id: 1, name: "Multiple Choices", notice: "T/F/NG or Y/N/NG is also multiple choice question"},
            {id: 2, name: "Filling Gaps", notice: "Fill words in gaps"},
            {id: 3, name: "Filling Gaps Enter", notice: "Fill A-G in gaps"},
            {id: 4, name: "Matching Heading", notice: "Drag and Drop"}
        ];

        vm.status = {id: 3, name: "Tất cả"};
        vm.statuses = [

            {id: 4, name: "Đánh dấu"},
            {id: 3, name: "Tất cả"}

        ];

        vm.searchDto.upper = 100;
        vm.searchDto.lower = 0;
        vm.searchDto.type = 100;
        vm.searchDto.pageSize = 1;
        vm.searchDto.pageIndex = 1;
        vm.currentPosition = 0;
        vm.currentPosition1 = 0;
        vm.currentCard = {};
        vm.currentCard1 = {};
        vm.questions1 = [];

        vm.totalCard = 0;
        vm.showListFlashCard = false;

        function createQuestionsWithOptions(parents, optionCount, shouldShuffleAnswers) {
            if (!Array.isArray(parents)) {
                throw new Error('parents phải là một array');
            }

            var totalOptions = optionCount || 4;
            shouldShuffleAnswers = shouldShuffleAnswers === true;

            if (totalOptions < 2) {
                throw new Error('optionCount phải >= 2');
            }

            function shuffle(arr) {
                var result = arr.slice();
                for (var i = result.length - 1; i > 0; i--) {
                    var j = Math.floor(Math.random() * (i + 1));
                    var temp = result[i];
                    result[i] = result[j];
                    result[j] = temp;
                }
                return result;
            }

            function pickWrongAnswers(source, currentId, count) {
                var filtered = source.filter(function(item) {
                    return item.id !== currentId;
                });

                // Chỉ random đáp án sai khi người dùng ấn nút trộn câu hỏi.
                if (shouldShuffleAnswers) {
                    filtered = shuffle(filtered);
                }

                return filtered.slice(0, count);
            }

            return parents.map(function(parent) {
                var wrongAnswers = pickWrongAnswers(parents, parent.id, totalOptions - 1)
                    .map(function(item) {
                        return {
                            id: item.id,
                            question: item.question,
                            motherTongue: item.motherTongue,
                            pronounceUk: item.pronounceUk, pronounceUs: item.pronounceUs,
                            pronounce: item.pronounce,
                            ordinalNumber: item.ordinalNumber,
                            result: false,
                            correct: false
                        };
                    });

                var correctAnswer = {
                    id: parent.id,
                    question: parent.question,
                    motherTongue: parent.motherTongue,
                    pronounceUk: parent.pronounceUk, pronounceUs: parent.pronounceUs,
                    pronounce: parent.pronounce,
                    ordinalNumber: parent.ordinalNumber,
                    result: false,
                    correct: true
                };

                var answers = [correctAnswer].concat(wrongAnswers);

                // Mặc định đáp án giữ nguyên thứ tự: đáp án đúng ở vị trí 1, các đáp án sai theo thứ tự dữ liệu.
                // Khi ấn trộn câu hỏi (vm.doShuffle), đáp án mới được trộn.
                if (shouldShuffleAnswers) {
                    answers = shuffle(answers);
                }

                return {
                    ...parent,
                    questions: answers
            };
            });
        }

        $scope.pageChanged = function() {
            vm.getPageFlashCard();
        };

        vm.searchDto.questionType = {id: 6};
        vm.searchDto.userId = vm.selectedUser.id;
        vm.numberFlipCard = 6;

        vm.modes = [
            {id:8,name: 'FILLING GAPS'},
            {id:13,name: 'MCQs (TRẮC NGHIỆM)'},
            {id:12,name: 'ĐIỀN TỪ'},
            {id:6,name: 'QUIZ BATTLE 2'},
            {id:7,name: 'QUIZ BATTLE TUG OF WAR'},
            {id:9,name: 'FLIPPING CARD'},
            {id:10,name: 'FLIPPING CARD IMAGES'},
            {id:1,name: 'NORMAL'},
            {id:4,name: 'REWRITE'},
            {id:11,name: 'FILLING GAPS VNI'},
            {id:15,name: 'FILLING GAPS VNI 2'},
            {id:14, name: 'GUESS THE WORD'}
        ];
        vm.mode = {id:8,name: 'FILLING GAPS'};
        vm.rawQuestions = [];

        // Danh sách "Hiển thị tất cả" của MCQ dùng state riêng,
        // không thay đổi currentCard/currentPosition của giao diện câu hỏi cũ.
        vm.showAllMcqQuestions = false;
        vm.allMcqQuestions = [];
        vm.allMcqWasShuffled = false;
        vm.allMcqAnswersWereShuffled = false;
        vm.allMcqTopicNames = [];
        vm.allMcqShowUnderFourAnswers = true;

        vm.getPageFlashCard = function () {
            if (vm.isDirectAssignedDailyListening && vm.assignmentLaunch.verified !== true) { return; }
            vm.searchDto.questionType = {id: 6};
            vm.searchDto.userId = vm.selectedUser.id;
            vm.searchDto.pageSize = 5000;
            vm.resetFlipCard();

            // Dữ liệu tìm kiếm mới phải đóng danh sách MCQ cũ ở phía dưới.
            vm.showAllMcqQuestions = false;
            vm.allMcqQuestions = [];
            vm.allMcqWasShuffled = false;
            vm.allMcqTopicNames = [];
            vm.allMcqShowUnderFourAnswers = true;
            vm.allMcqAnswersWereShuffled = false;

            if(!vm.isStandaloneDailyListening && (vm.searchDto.questionTopics == null || vm.searchDto.questionTopics.length <= 0)){
                alert('Phải chọn bài từ vựng cần học rồi ấn tìm kiếm');
                return;
            }

            blockUI.start();
            vm.standaloneListeningLoading = vm.isStandaloneDailyListening;
            vm.standaloneListeningError = '';
            var listeningCardId = vm.isStandaloneDailyListening ? vm.standaloneDailyListeningId :
                (vm.mode.id === 8 ? vm.assignmentLaunch.sourceQuestionId : null);
            var request = listeningCardId ? service.getOne(listeningCardId).then(function (card) {
                var shared = card && Number((card.questionType || {}).id) === 11 && card.testFormat === 'DAILY_LISTENING' && (Number(card.status) === 7 || (vm.isRoleAdmin && Number(card.status) === 6));
                var old = card && Number((card.questionType || {}).id) === 6 && (!vm.isStandaloneDailyListening || Number(card.status) === 5);
                if (!shared && !old) {
                    throw new Error('Không tìm thấy bài Daily Listening.');
                }
                return {content: [card], totalElements: 1};
            }) : service.getPageForGames(vm.searchDto, vm.searchDto.pageIndex, vm.searchDto.pageSize);
            request.then(function (data) {
                blockUI.stop();
                vm.standaloneListeningLoading = false;
                if (vm.mode.id === 8 && vm.assignmentLaunch.sourceQuestionId && data && angular.isArray(data.content)) {
                    data.content = data.content.filter(function (question) {
                        return question && String(question.id) === String(vm.assignmentLaunch.sourceQuestionId);
                    });
                    data.totalElements = data.content.length;
                    if (!data.content.length) {
                        toastr.warning('Bài nghe/Track được giao không còn trong Topic này.');
                    }
                }
                vm.rawQuestions = data.content;

                if (vm.mode.id == 13) {
                    vm.rawQuestions = sortMcqQuestionsByCreatedFirst(vm.rawQuestions);
                }

                if (vm.mode.id == 9 || vm.mode.id == 10) {
                    vm.questions = data.content.splice(0, vm.numberFlipCard);

                    angular.forEach(vm.questions, function(value, key) {
                        value.display = true;
                        value.flipped = false;
                    });

                    vm.questions1 = angular.copy(vm.questions);

                    angular.forEach(vm.questions1, function(value, key) {
                        value.duplicate = true;
                        value.flipped = false;
                    });

                    vm.flippingQuestions = vm.questions.concat(vm.questions1);
                    shuffleArray(vm.flippingQuestions);

                } else if (vm.mode.id == 13) {
                    vm.questions = buildMcqQuestions(vm.rawQuestions);
                    vm.questions1 = [];

                } else if (vm.mode.id == 14) {
                    vm.questions = buildMcqQuestions(data.content, true).slice().reverse();
                    vm.questions1 = [];

                } else {
                    // Mặc định giữ nguyên thứ tự câu hỏi và thứ tự đáp án.
                    // Chỉ khi người dùng ấn nút trộn câu hỏi mới trộn cả câu hỏi và đáp án.
                    vm.questions = createQuestionsWithOptions(data.content);
                    vm.questions1 = createQuestionsWithOptions(data.content);
                }

                if(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12){

                    if (vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15) {
                        vm.showGapTitleTable = !vm.isStandaloneDailyListening;
                    }

                    if (vm.mode.id == 12) {
                        vm.showGapsTable = false;
                    }

                    vm.setUpTable();
                    vm.bsTableControl.options.sidePagination = 'client';

                    vm.questions = (vm.questions || []).sort(function (a, b) {
                        return (a.question || '').localeCompare((b.question || ''), 'en', {
                            numeric: true,
                            sensitivity: 'base'
                        });
                    });

                    vm.allGapQuestions = angular.copy(vm.questions);
                    vm.gapTableSearchText = '';

                    vm.bsTableControl.options.data = vm.questions;
                    vm.bsTableControl.options.totalRows = data.totalElements;
                }

                if(vm.mode.id == 1){

                    vm.questionTable = buildQuestionTable(createQuestionsWithOptions(data.content));
                }

                vm.totalCard = data.totalElements;
                vm.searchDto.totalItems = data.totalElements;
                vm.currentPosition = 0;
                vm.currentPosition1 = 0;
                if(angular.isUndefined(vm.questions)){
                    vm.questions = [];
                    vm.questions1 = [];
                    vm.currentCard = {};
                    vm.currentCard1 = {};
                    vm.totalCard = 0;
                } else {
                    vm.currentCard = vm.questions[vm.currentPosition];

                    if(vm.mode.id != 5){
                        vm.currentCard1 = vm.questions1[vm.currentPosition1];

                    }

                    if(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12){
                        vm.showGapAnswers = false;
                        vm.currentGapBlocks = null;
                        vm.fillingGapQuestion = processFillingGapsByMode(
                            vm.currentCard.motherTongue,
                            false,
                            true
                        );

                        if (vm.mode.id == 12) {
                            vm.lastSetCounter = 30;
                            $scope.counter = 30;
                        }

                        if (vm.questions && vm.questions.length > 0) {
                            $scope.chooseFillingGaps(0);
                        }

                        vm.setUpAudio();
                    }
                    if(vm.mode.id == 7){
                        vm.resetTugOfWarDefault();
                    }
                }

                if (vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12) {
                    vm.scrollToFillingGapsTop();
                }

                if (vm.mode.id == 10) {
                    vm.scrollToFlipExcelBoard();
                }

                if (vm.mode.id == 13 || vm.mode.id == 14) {
                    vm.showMcqQuestion = false;
                    vm.scrollToMcqTop();
                }
                resumeDailyListeningFromDashboard();
            }, function () {
                blockUI.stop(); vm.standaloneListeningLoading = false;
                if (vm.isStandaloneDailyListening) {
                    vm.standaloneListeningError = 'Không tải được bài Daily Listening. Bạn có thể thử lại.';
                } else { toastr.error('Không tải được danh sách bài.'); }
            });
        };

        vm.createQuiz = function (currentCard,player) {
            var mainQuestion = {};
            if(currentCard != null && angular.isDefined(currentCard)){
                mainQuestion.id = currentCard.id;
                mainQuestion.question = currentCard.question;
                mainQuestion.motherTongue = currentCard.motherTongue;
                mainQuestion.correct = true;

                var hasThisQuestion = false;
                angular.forEach(currentCard.questions, function(value, key) {
                    if(value.id == mainQuestion.id){
                        hasThisQuestion = true;
                    }
                });

                if(hasThisQuestion == false){
                    currentCard.questions.push(mainQuestion);
                }

                if(player == 2){
                    shuffleArray(currentCard.questions);
                } else {
                    shuffleArray(currentCard.questions);
                }
            }
        };

        function applyQuestionShuffle(shouldShuffleAnswers) {
            var shuffleAnswers = shouldShuffleAnswers === true;

            /*
             * MCQ sử dụng cấu trúc dữ liệu riêng.
             */
            if (vm.mode && vm.mode.id == 13) {
                vm.shuffleMcqQuestions(shuffleAnswers);
                return true;
            }

            /*
             * shuffleAnswers = true:
             * - Trộn câu hỏi.
             * - Trộn vị trí câu trả lời.
             *
             * shuffleAnswers = false:
             * - Trộn câu hỏi.
             * - Giữ nguyên vị trí câu trả lời.
             */
            vm.questions = createQuestionsWithOptions(
                vm.rawQuestions,
                4,
                shuffleAnswers
            );

            vm.questions1 = createQuestionsWithOptions(
                vm.rawQuestions,
                4,
                shuffleAnswers
            );

            // Luôn trộn thứ tự câu hỏi.
            shuffleArray(vm.questions);
            shuffleArray(vm.questions1);

            /*
             * Bảng của NORMAL MODE.
             * Khi shuffleAnswers = false, bảng cũng không được trộn đáp án.
             */
            if (vm.mode && vm.mode.id == 1) {
                vm.questionTable = buildQuestionTable(
                    vm.questions,
                    shuffleAnswers
                );
            }

            if (vm.mode && vm.mode.id == 7) {
                vm.assignTugEffects(vm.questions);
                vm.assignTugEffects(vm.questions1);
            }

            vm.currentPosition = 0;
            vm.currentPosition1 = 0;

            vm.currentCard =
                vm.questions.length > 0
                    ? vm.questions[0]
                    : {};

            vm.currentCard1 =
                vm.questions1.length > 0
                    ? vm.questions1[0]
                    : {};

            vm.isShowDetail = false;
            vm.answerRewriteWord = '';

            return true;
        }

        vm.doShuffle = function () {
            if (!vm.rawQuestions || vm.rawQuestions.length === 0) {
                toastr.warning(
                    'Chưa có dữ liệu để trộn. Hãy chọn bài và nhấn TÌM KIẾM.'
                );

                return null;
            }

            return openShuffleAnswersConfirmModal().result.then(
                function (shouldShuffleAnswers) {
                    return applyQuestionShuffle(shouldShuffleAnswers);
                },

                function () {
                    // Người dùng đóng modal hoặc bấm Hủy.
                    return false;
                }
            );
        };

        var shuffleArray = function(array) {
            var m = array.length, t, i;

            while (m) {

                i = Math.floor(Math.random() * m--);

                t = array[m];
                array[m] = array[i];
                array[i] = t;
            }

            return array;
        };
        vm.bsTableControl = {};
        vm.setUpTable = function () {
            vm.bsTableControl = {
                options: {
                    data: vm.questions,
                    idField: 'id',
                    sortable: true,
                    striped: true,
                    maintainSelected: true,
                    clickToSelect: false,
                    showColumns: false,
                    showToggle: false,
                    pagination: true,
                    pageSize: vm.pageSize,
                    pageList: [5, 10, 25, 50, 100],
                    locale: settings.locale,
                    sidePagination: 'server',
                    columns: service.getTableDefinitionQuestions(),
                    onCheck: function (row, $element) {
                        $scope.$apply(function () {
                            vm.selectedTestResults.push(row);
                        });
                    },
                    onCheckAll: function (rows) {
                        $scope.$apply(function () {
                            vm.selectedTestResults = rows;
                        });
                    },
                    onUncheck: function (row, $element) {
                        var index = utils.indexOf(row, vm.selectedTestResults);
                        if (index >= 0) {
                            $scope.$apply(function () {
                                vm.selectedTestResults.splice(index, 1);
                            });
                        }
                    },
                    onUncheckAll: function (rows) {
                        $scope.$apply(function () {
                            vm.selectedTestResults = [];
                        });
                    },
                    onPageChange: function (index, pageSize) {
                        vm.pageSize = pageSize;
                        vm.pageIndex = index;
                        vm.getPage();
                    }
                }
            };
        };

        $scope.chooseFillingGaps = function (index) {
            if (vm.mode && vm.mode.id == 8 && vm.currentCard && vm.currentCard.id != null) {
                persistDailyListeningDraft(false, false);
            }
            vm.currentPosition = index;
            vm.currentCard = vm.questions[index];
            vm.dailyListeningAttemptKey = null; vm.dailyListeningPendingResult = null;
            vm.dailyListeningDraftRestored = false;
            vm.dailyListeningDraftStarted = false;

            vm.resetFillingGapsRun();

            vm.fillingGapQuestion = processFillingGapsByMode(
                vm.currentCard.motherTongue,
                false,
                true
            );

            vm.allowChangeInformation = false;

            vm.setUpAudio();
            vm.setUpTestResult();
            vm.speakCurrentVni2Question();
        };

        vm.fillingGapAllQuestions = '';
        vm.fillingGapQuestion = '';
        vm.showGapAnswers = false;
        vm.currentGapAnswers = [];
        vm.currentGapBlocks = null;

        vm.minGapRatePercent = 30;
        vm.maxGapRatePercent = 100;

        function getSavedGapRatePercent() {
            var saved = localStorage.getItem('fillingGapRatePercent');
            var percent = parseFloat(saved);

            if (isNaN(percent)) {
                percent = 35;
            }

            if (percent < vm.minGapRatePercent) {
                percent = vm.minGapRatePercent;
            }

            if (percent > vm.maxGapRatePercent) {
                percent = vm.maxGapRatePercent;
            }

            return percent;
        }

        vm.gapRatePercent = getSavedGapRatePercent();
        vm.minVni2MaxWordsPerGap = 2;

        function getSavedVni2MaxWordsPerGap() {
            var saved = localStorage.getItem('fillingGapVni2MaxWordsPerGap');
            var value = parseInt(saved, 10);

            if (isNaN(value)) {
                value = 4;
            }

            if (value < vm.minVni2MaxWordsPerGap) {
                value = vm.minVni2MaxWordsPerGap;
            }

            return value;
        }

        vm.vni2MaxWordsPerGap = getSavedVni2MaxWordsPerGap();

        vm.getVni2MaxWordsPerGap = function () {
            var value = parseInt(vm.vni2MaxWordsPerGap, 10);

            if (isNaN(value)) {
                value = getSavedVni2MaxWordsPerGap();
            }

            if (value < vm.minVni2MaxWordsPerGap) {
                value = vm.minVni2MaxWordsPerGap;
            }

            vm.vni2MaxWordsPerGap = value;
            localStorage.setItem('fillingGapVni2MaxWordsPerGap', value);

            return value;
        };

        vm.changeVni2MaxWordsPerGap = function () {
            vm.getVni2MaxWordsPerGap();

            if (!vm.mode || vm.mode.id != 15) {
                return;
            }

            if (!vm.currentCard || !vm.currentCard.motherTongue) {
                return;
            }

            vm.showGapAnswers = false;

            // Reset cache để câu hiện tại được tạo lại theo số từ tối đa / gap mới.
            vm.currentGapBlocks = null;
            vm.currentGapAnswers = [];
            vm.gapAnswers = {};
            vm.gapValues = {};
            vm.gapCorrectMap = {};

            vm.resetGapProgressOnly();

            vm.fillingGapQuestion = processFillingGapsByMode(
                vm.currentCard.motherTongue,
                false,
                true
            );

            vm.percentage = 0;

            if (vm.testResult) {
                vm.testResult.testTime = 'GAPS 0%';
            }

        };


        vm.adjustGapRate = function (delta) {
            var percent = parseFloat(vm.gapRatePercent);

            if (isNaN(percent)) {
                percent = getSavedGapRatePercent();
            }

            percent = percent + delta;

            if (percent < vm.minGapRatePercent) {
                percent = vm.minGapRatePercent;
            }

            if (percent > vm.maxGapRatePercent) {
                percent = vm.maxGapRatePercent;
            }

            vm.gapRatePercent = percent;

            vm.changeGapRate();
        };

        vm.getGapRate = function () {
            var percent = parseFloat(vm.gapRatePercent);

            if (isNaN(percent)) {
                percent = 35;
            }

            if (percent < vm.minGapRatePercent) {
                percent = vm.minGapRatePercent;
            }

            if (percent > vm.maxGapRatePercent) {
                percent = vm.maxGapRatePercent;
            }

            vm.gapRatePercent = percent;

            localStorage.setItem('fillingGapRatePercent', percent);

            return percent / 100;
        };

        vm.resetGapProgressOnly = function () {
            vm.percentage = 0;
            vm.numberOfGaps = 0;
            vm.tempWrong = '';
            vm.isSaveTestResult = false;
            vm.savingTestResult = false;

            if (vm.testResult) {
                vm.testResult.id = null;
                vm.testResult.testTime = 'GAPS 0%';
                vm.testResult.testTakerPerformance = '';
            }

            if (angular.isDefined(vm.finishDailyVocab)) {
                vm.finishDailyVocab = 'Unfinished';
            }

            if (angular.isDefined(vm.finishFillingGaps)) {
                vm.finishFillingGaps = 'Unfinished';
            }

            if (angular.isDefined(vm.finishListening)) {
                vm.finishListening = 'Unfinished';
            }
        };

        vm.recalculateGapProgress = function () {
            var answers = vm.gapAnswers || {};
            var keys = Object.keys(answers);
            var correct = 0;

            angular.forEach(keys, function (key) {
                if (vm.gapCorrectMap && vm.gapCorrectMap[key] === true) {
                    correct++;
                }
            });

            vm.numberOfGaps = keys.length;

            if (vm.numberOfGaps <= 0) {
                vm.percentage = 0;
            } else {
                vm.percentage = Math.round((correct / vm.numberOfGaps) * 10000) / 100;
            }

            if (vm.testResult) {
                vm.testResult.testTime = 'GAPS ' + vm.percentage + '%';
            }
        };

        vm.changeGapRate = function () {
            vm.getGapRate();

            if (!vm.currentCard || !vm.currentCard.motherTongue) {
                return;
            }

            vm.showGapAnswers = false;

            // Reset toàn bộ cache gap cũ
            vm.currentGapBlocks = null;
            vm.currentGapAnswers = [];
            vm.gapAnswers = {};
            vm.gapValues = {};
            vm.gapCorrectMap = {};

            // Reset progress cũ
            vm.resetGapProgressOnly();

            // Generate lại câu với gap rate mới
            vm.fillingGapQuestion = processFillingGapsByMode(
                vm.currentCard.motherTongue,
                false,
                true
            );

            // Sau khi generate lại, processFillingGaps sẽ set lại vm.numberOfGaps.
            // Nhưng user chưa làm bộ gap mới nên progress phải về 0.
            vm.percentage = 0;

            if (vm.testResult) {
                vm.testResult.testTime = 'GAPS 0%';
            }

            if (vm.mode && vm.mode.id == 8) {
                $timeout(function () { persistDailyListeningDraft(false, true); }, 0);
            }
        };

        vm.toggleShowGapAnswers = function () {
            vm.showGapAnswers = !vm.showGapAnswers;

            if (vm.currentCard && vm.currentCard.motherTongue) {
                vm.fillingGapQuestion = processFillingGapsByMode(
                    vm.currentCard.motherTongue,
                    vm.showGapAnswers,
                    false
                );
            }
        };

        vm.selectAllFillingGaps = function () {
            vm.isShowAllFillingGaps = !vm.isShowAllFillingGaps;

            if (!vm.isShowAllFillingGaps) {
                vm.fillingGapAllQuestions = '';
                vm.fillingGapAllQuestionsPrintable = '';
                return;
            }

            vm.buildAllFillingGapsContent();
        };

        vm.clickShowListFlashCard = function () {
            if(vm.showListFlashCard == true){
                vm.showListFlashCard = false;
            } else{
                vm.showListFlashCard = true;
            }
        };

        vm.listFlashCard = 0;
        vm.listFlashCard = $stateParams.listFlashCard;
        vm.assignmentLaunch = {
            taskId: $stateParams.assignmentTaskId || null,
            topicId: $stateParams.assignmentTopicId || null,
            categoryId: $stateParams.assignmentCategoryId || null,
            sourceQuestionId: $stateParams.assignmentSourceQuestionId || null,
            applied: false
        };
        vm.isFlashCardMode = $stateParams.flashCardModeId | 0;

        vm.totalItems = 0;
        vm.pageIndexAnswer = 1;
        vm.pageSizeAnswer = 2;
        vm.searchDtoAnswer = {};
        vm.questionTypes = [];

        vm.questionTypeFlashCard = {};
        vm.getQuestionTypes = function () {
            service.getQuestionTypes(vm.searchDtoAnswer,vm.pageIndexAnswer, vm.pageSizeAnswer).then(function (data) {
                vm.questionTypes = data.content;
                vm.question.questionType = vm.questionTypes[0];

            });
        };

        vm.topicCategories = [];
        vm.searchTopicCategory = {};

        vm.topics = [];
        vm.topic = {};
        vm.topic.userId = vm.currentUser.id;
        vm.searchTopicDto = {};
        vm.searchTopicDto.userId = vm.selectedUser.id;

        function assignmentItemById(items, id) {
            var found = null;
            angular.forEach(items || [], function (item) {
                if (!found && item && String(item.id) === String(id)) { found = item; }
            });
            return found;
        }

        function applyAssignedListeningTopic() {
            if (!vm.assignmentLaunch.topicId || vm.assignmentLaunch.applied) { return; }
            var topic = assignmentItemById(vm.topics, vm.assignmentLaunch.topicId);
            if (!topic) { toastr.warning('Topic của bài được giao không còn trong danh sách.'); return; }
            vm.assignmentLaunch.applied = true;
            vm.mode = {id: 8, name: 'FILLING GAPS'};
            vm.selectedTopicToSearch = [topic];
            vm.searchTopicChange();
        }

        vm.getTopics = function () {
            blockUI.start();
            service.getTopicsForGames(vm.searchTopicDto,1, 10000000).then(function (data) {
                vm.topics = data.content;
                applyAssignedListeningTopic();
                blockUI.stop();
            });
        };

        /*
         * MẶC ĐỊNH KHI LOAD TRANG:
         * - Tự chọn category Grade 6.
         * - Tự load danh sách bài thuộc Grade 6.
         * - Nếu hệ thống không có Grade 6 thì fallback về category đầu tiên.
         *
         * Chỉ tác động phần chọn Topic Category / Topics,
         * không tự chạy DAILY VOCAB và không ảnh hưởng timer/game khác.
         */
        vm.getPageTopicCategory = function () {
            blockUI.start();

            service.getPageTopicCategory(vm.searchTopicCategory, 1, 100).then(
                function (data) {
                    vm.topicCategories = (data && data.content) ? data.content : [];

                    if (vm.topicCategories.length > 0) {
                        var grade6Category = null;

                        angular.forEach(vm.topicCategories, function (category) {
                            if (grade6Category) {
                                return;
                            }

                            var name = ((category && category.name) || '')
                                .toString()
                                .toLowerCase()
                                .trim();

                            var code = ((category && category.code) || '')
                                .toString()
                                .toLowerCase()
                                .trim();

                            var compactName = name.replace(/\s+/g, '');

                            if (
                                name === 'grade 6' ||
                                compactName === 'grade6' ||
                                name === 'lớp 6' ||
                                name === 'lop 6' ||
                                code === 'grade6' ||
                                code === 'grade 6'
                            ) {
                                grade6Category = category;
                            }
                        });

                        vm.searchTopicDto.topicCategory =
                            assignmentItemById(vm.topicCategories, vm.assignmentLaunch.categoryId) ||
                            grade6Category || vm.topicCategories[0];

                        /*
                         * Category đã được set xong mới gọi getTopics,
                         * nên ngay khi load trang dropdown bài học sẽ có
                         * danh sách của Grade 6.
                         */
                        vm.getTopics();
                    } else {
                        vm.topics = [];
                    }

                    blockUI.stop();
                },
                function () {
                    vm.topicCategories = [];
                    vm.topics = [];
                    blockUI.stop();
                }
            );
        };

        function initializeAssignedDailyListening() {
            vm.standaloneListeningLoading = true;
            if (!vm.standaloneDailyListeningId || !/^\d+$/.test(String(vm.assignmentLaunch.taskId || ''))) {
                vm.standaloneListeningLoading = false; vm.standaloneListeningError = 'Thông tin bài nghe được giao không hợp lệ.'; return;
            }
            service.getAssignedTask(vm.assignmentLaunch.taskId).then(function (task) {
                if (!task || String(task.taskId) !== String(vm.assignmentLaunch.taskId) || task.activityType !== 'DAILY_LISTENING'
                        || String(task.sourceQuestionId) !== String(vm.standaloneDailyListeningId)) {
                    vm.standaloneListeningLoading = false; vm.standaloneListeningError = 'Bài nghe không khớp với task được giao. Hãy mở lại từ trang chủ.'; return;
                }
                vm.assignmentLaunch.sourceQuestionId = task.sourceQuestionId;
                vm.assignmentLaunch.topicId = task.topicId || null; vm.assignmentLaunch.categoryId = task.categoryId || null;
                vm.assignmentLaunch.verified = true; vm.getPageFlashCard();
            }, function () {
                vm.standaloneListeningLoading = false; vm.standaloneListeningError = 'Không tải được bài nghe được giao. Bạn có thể tải lại trang để thử lại.';
            });
        }
        if (vm.isDirectAssignedDailyListening) { $timeout(initializeAssignedDailyListening, 0); }
        else if (vm.isStandaloneDailyListening) { $timeout(function () { vm.getPageFlashCard(); }, 0); }
        else { vm.getPageTopicCategory(); }

        vm.changePageSize = function () {

            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
        };

        vm.nextCard = function (player) {
            $scope.shutUp();
            vm.updateSpeechLangByMode();

            if(player == 2){

                if(vm.currentPosition1 + 1 < vm.totalCard){
                    vm.currentPosition1 = vm.currentPosition1 + 1;
                    vm.currentCard1 = vm.questions1[vm.currentPosition1];

                    vm.answerRewriteWord = '';
                    if(!vm.isMuted && vm.mode.id !=4){
                        $scope.sayIt(vm.currentCard1.question);
                    }
                }
            } else {

                if(vm.currentPosition + 1 < vm.totalCard){
                    if (vm.mode && vm.mode.id == 8) { persistDailyListeningDraft(false, false); }
                    vm.currentPosition = vm.currentPosition + 1;
                    vm.currentCard = vm.questions[vm.currentPosition];
                    vm.dailyListeningAttemptKey = null; vm.dailyListeningPendingResult = null;
                    vm.dailyListeningDraftRestored = false;
                    vm.dailyListeningDraftStarted = false;
                    vm.answerRewriteWord = '';

                    if(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12){
                        vm.syncCurrentFillingGapCard();
                    }

                    if(!vm.isMuted && vm.mode.id != 4 && vm.mode.id != 15){
                        $scope.sayIt(vm.currentCard.question);
                    }
                }
            }

            if (vm.mode.id == 13) {
                vm.showMcqQuestion = false;
            }
        };

        vm.backCard = function (player) {
            vm.updateSpeechLangByMode();

            if(player == 2 ){
                if(vm.currentPosition1 > 0){
                    vm.currentPosition1 = vm.currentPosition1 - 1;
                    vm.currentCard1 = vm.questions1[vm.currentPosition1];

                    vm.answerRewriteWord = '';
                    if(!vm.isMuted){
                        $scope.sayIt(vm.currentCard1.question);
                    }
                }
            }else {

                if(vm.currentPosition > 0){
                    if (vm.mode && vm.mode.id == 8) { persistDailyListeningDraft(false, false); }
                    vm.currentPosition = vm.currentPosition - 1;
                    vm.currentCard = vm.questions[vm.currentPosition];
                    vm.dailyListeningAttemptKey = null; vm.dailyListeningPendingResult = null;
                    vm.dailyListeningDraftRestored = false;
                    vm.dailyListeningDraftStarted = false;
                    vm.answerRewriteWord = '';

                    if(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12){
                        vm.syncCurrentFillingGapCard();
                    }

                    if(!vm.isMuted && vm.mode.id != 15){
                        $scope.sayIt(vm.currentCard.question);
                    }
                }
            }

            if (vm.mode.id == 13) {
                vm.showMcqQuestion = false;
            }
        };

        vm.enterSearchCode = function(){

            if(event.keyCode == 13){
                vm.codeChange();
            }
        };

        vm.codeChange=function () {
            vm.pageIndex = 1;

            if(vm.listFlashCard == 3 || vm.isFlashCardMode == 1){
                vm.getPageFlashCard();
            }

            if($stateParams.writingCollectionMode == 2){

                vm.getPageIELTSWriting();
            }
        };

        vm.newCard = {
            questionType : {
                code: 'FC',
                id: 6,
                name: 'Flash card',
                textSearch: null
            },
            status : 1,
            questionTopics: [],
            userId: vm.currentUser.id
        };
        if(settings.isAdmin == true){
            vm.newCard.website = 1;
        }

        vm.selectedTopicToAdd = [];
        vm.selectedTopicToSearch= [];
        vm.selectedTopicToEdit = [];

        function pushTopic(selectedTopics) {
            if(selectedTopics == null){
                return;
            }

            var questionTopics = [];

            for(var i = 0; i < selectedTopics.length; i++){
                var questionTopic = {};
                questionTopic.topic = selectedTopics[i];
                questionTopics.push(questionTopic);
            }

            return questionTopics;
        }

        function getListTopicFromCard(questionTopics) {
            if(questionTopics == null){
                return;
            }

            var topics = [];

            for(var i = 0; i < questionTopics.length; i++){
                var topic = {};
                topics.push(questionTopics[i].topic);
            }

            return topics;
        }

        vm.showTimer = false;

        vm.topicChange = function () {

            vm.newCard.questionTopics = pushTopic(vm.selectedTopicToAdd);

            if(vm.currentCard === null || typeof(vm.currentCard) !== "undefined"){
                vm.currentCard.questionTopics = pushTopic(vm.selectedTopicToEdit);
            }

        };

        vm.topicChangeItem = function (item) {

            item.questionTopics = pushTopic(item.selectedTopicToEdit);

        };

        vm.title = '';
        vm.searchTopicChange = function () {
            vm.blockCopyPasteOnlyMode8 = vm.mode && vm.mode.id == 8;

            vm.showTimer = false;

            if(vm.mode.id == 5){
                vm.endGame = true;
            }

            vm.title = '';
            vm.searchDto.questionTopics = pushTopic(vm.selectedTopicToSearch);
            for(var i = 0; i < vm.searchDto.questionTopics.length; i++){
                vm.title = vm.title + ' ' + vm.searchDto.questionTopics[i].topic.name;
            }

            if (vm.mode.id == 5) {
                if (vm.searchDto.questionTopics == null || vm.searchDto.questionTopics.length <= 0) {
                    alert('Phải chọn bài từ vựng cần học rồi ấn tìm kiếm');
                    return;
                }

                vm.resetDailyVocabRun();
            }

            if(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12){

                if(vm.searchDto.questionTopics == null || vm.searchDto.questionTopics.length <= 0){
                    alert('Phải chọn các bài nghe cần học rồi ấn tìm kiếm');
                    return;
                }

                vm.isSaveTestResult = false;
                vm.percentage = 0;
                vm.numberOfGaps = 0;

                vm.finishDailyVocab = "Unfinished";
            }

            if(vm.mode.id == 7){

                if(vm.searchDto.questionTopics == null || vm.searchDto.questionTopics.length <= 0){
                    alert('Phải chọn bài từ vựng rồi ấn tìm kiếm');
                    return;
                }
            }

            vm.setUpTestResult();

            vm.showTimer = true;

            vm.currentPosition = 0;
            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
        };

        vm.newFlashCard = function () {

            if(vm.newCard.question == null || angular.isUndefined(vm.newCard.question)){
                toastr.warning('Please fill in the word');
                return;
            }

            blockUI.start();
            service.saveObject(vm.newCard).then(function (data) {
                blockUI.stop();
                vm.getPageFlashCard();

                vm.newCard = {
                    questionType : {
                        code: 'FC',
                        id: 6,
                        name: 'Flash card',
                        textSearch: null
                    },
                    status : 1,
                    questionTopics: pushTopic(vm.selectedTopicToAdd),
                    userId: vm.currentUser.id
                };
                if(settings.isAdmin == true){
                    vm.newCard.website = 1;
                }

                if(data.message != null){
                    if(data.message === 'Successfully, but there is another card like this'){
                        toastr.warning(data.message, 'Warning');
                    } else{
                        toastr.info(data.message, 'Notification');
                    }
                }else{
                    toastr.error('Error.', 'Warning');
                }
            });

        };

        vm.editFlashCard = function (item) {

            service.saveObject(item).then(function (data) {
                vm.getPageFlashCard();

                if(data.message != null){
                    toastr.info(data.message, 'Notification');
                }else{
                    toastr.error('Error.', 'Warning');
                }
            });

        };

        vm.showDetailFlashCard = function (item) {
            item.selectedTopicToEdit = getListTopicFromCard(item.questionTopics);
            item.showDetail = true;
        };

        vm.hideDetailFlashCard = function (item) {
            item.showDetail = false;
        };

        vm.myAnswer = '';
        vm.flashCard = {};
        vm.answer = false;
        vm.reviewFlashCard = function () {
            vm.isReviewMode = true;

            vm.answer = false;
            vm.myAnswer = '';
            vm.flashCard = {};
            service.getRandomQuestion(vm.searchDto).then(function (data) {
                vm.question = data;
                vm.flashCard = vm.question;
                vm.showExamples = false;
                vm.showPronunciation = false;
                vm.question.isNew = false;

                var modalInstance = modal.open({
                    animation: true,
                    templateUrl: 'review_flash_card_modal.html',
                    scope: $scope,
                    size: 'md'
                });

                modalInstance.result.then(function (confirm) {
                    if (confirm == 'yes') {
                    }
                }, function () {
                    vm.question = {};
                });
            });
        };

        vm.clickNextInMode = function () {
            vm.answer = false;
            vm.myAnswer = '';
            vm.flashCard = {};
            service.getRandomQuestion(vm.searchDto).then(function (data) {
                vm.question = data;
                vm.flashCard = vm.question;
                vm.showExamples = false;
                vm.showPronunciation = false;
                vm.question.isNew = false;
            });
        };

        vm.clickAnswer = function () {
            if(vm.myAnswer.toLowerCase().trim() == vm.flashCard.question.toLowerCase()){
                vm.flashCard.timeReviewd = vm.flashCard.timeReviewd + 1;
                vm.flashCard.correctAnswer = vm.flashCard.correctAnswer + 1;
                vm.answer = true;
                service.saveObject(vm.flashCard, function success() {

                    toastr.info('À ghê!!!', 'Cũng kinh đấy :)');
                    service.getOne(vm.flashCard.id).then(function (data) {
                        vm.question = data;
                    });
                }, function failure() {
                    toastr.error('Có lỗi xảy ra khi lưu thông tin tài khoản.', 'Lỗi');
                });
            }
            if(vm.myAnswer.toLowerCase().trim() != vm.flashCard.question.toLowerCase()){
                vm.flashCard.timeReviewd = vm.flashCard.timeReviewd + 1;
                vm.flashCard.wrongAnswer = vm.flashCard.wrongAnswer + 1;
                vm.answer = false;
                service.saveObject(vm.flashCard, function success() {

                    toastr.warning('Sai cmnr!!!', 'Vãiii');
                    service.getOne(vm.flashCard.id).then(function (data) {
                        vm.question = data;
                    });
                }, function failure() {
                    toastr.error('Có lỗi xảy ra khi lưu thông tin tài khoản.', 'Lỗi');
                });
            }
        };

        vm.showPronunciation = false;
        vm.isShowPronunciation = function () {
            vm.showPronunciation = true;
        };
        vm.showExamples = false;

        vm.isShowExamples = function () {
            vm.showExamples = true;
        };

        function showBackFlashCard(text) {
            const notification = new Notification("Back: " + text,{

            });

        }

        function showNotification() {
            service.getRandomQuestion(vm.searchDto).then(function (data) {
                vm.question = data;
                var question = vm.question.question + " " + vm.question.pronounce;
                var description = '';
                description = vm.question.motherTongue.replace( /(<([^>]+)>)/ig, '');
                $scope.sayIt(vm.question.question);
                const notification = new Notification("Front: " + question,{
                });

                notification.onclick = function(event) {
                    event.preventDefault();
                    const notification2 = new Notification("Back: ",{
                        body: description
                    });
                };

            });

        }

        vm.isReviewMode = false;
        vm.timeGap = 36000;
        var idInterval;
        vm.startNoti = function () {
            toastr.info('Start Noti', 'Thông báo');

            if(Notification.permission === "granted") {

                clearInterval(idInterval);
                idInterval = setInterval(showNotification,vm.timeGap);
            } else if (Notification.permission !== "denied"){
                Notification.requestPermission().then(function (permission) {
                    if(permission === "granted"){

                    }
                });
            }
        };

        vm.statusChange = function () {
            vm.question.status = vm.status.id;
            vm.searchDto.status = vm.status.id;
            vm.currentPosition = 0;
            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
        };

        vm.clickNext = function () {
            if(vm.currentPosition <= vm.questions.length){
                vm.currentPosition = vm.currentPosition + 1;
                vm.currentCard = vm.questions[vm.currentPosition];
                vm.isShowDetail = false;

            }
        };

        vm.clickBack = function () {
            if(vm.currentPosition > 0){
                vm.currentPosition = vm.currentPosition - 1;
                vm.currentCard = vm.questions[vm.currentPosition];
                vm.isShowDetail = false;

            }
        };

        document.body.onkeydown = function(e){

            if(!vm.endGame) {

                if (e.keyCode == 81) {
                    var a = document.getElementById('answer-quiz-1-' + 0).click();
                }
                if (e.keyCode == 231 || e.keyCode == 87) {
                    var a = document.getElementById('answer-quiz-1-' + 1).click();
                }
                if (e.keyCode == 65) {
                    var a = document.getElementById('answer-quiz-1-' + 2).click();
                }
                if (e.keyCode == 83) {
                    var a = document.getElementById('answer-quiz-1-' + 3).click();
                }

                if (e.keyCode == 73) {
                    var a = document.getElementById('answer-quiz-2-' + 0).click();
                }
                if (e.keyCode == 79) {
                    var a = document.getElementById('answer-quiz-2-' + 1).click();
                }
                if (e.keyCode == 75) {
                    var a = document.getElementById('answer-quiz-2-' + 2).click();
                }
                if (e.keyCode == 76) {
                    var a = document.getElementById('answer-quiz-2-' + 3).click();
                }
            }
        };

        $scope.tinymceOptions = {
            height: 200,
            theme: 'modern',
            plugins: [
                'autosave print preview fullpage searchreplace autolink directionality visualblocks visualchars fullscreen image link media template table charmap hr pagebreak nonbreaking anchor insertdatetime advlist lists textcolor wordcount imagetools  contextmenu colorpicker textpattern '
            ],
            toolbar1: 'bold underline italic | forecolor backcolor  | removeformat | bullist numlist',
            content_css: [
                '//fonts.googleapis.com/css?family=Poppins:300,400,500,600,700',
                '/assets/css/tinymce_content.css'
            ],
            autoresize_bottom_margin: 0,
            statusbar: false,
            menubar: false
        };

        $scope.tinymceOptionsToReview = {
            height: 100,
            theme: 'modern',
            plugins: [
                'autosave print preview fullpage searchreplace autolink directionality visualblocks visualchars fullscreen image link media template table charmap hr pagebreak nonbreaking anchor insertdatetime advlist lists textcolor wordcount imagetools  contextmenu colorpicker textpattern '
            ],
            toolbar1: 'bold underline italic | forecolor backcolor | removeformat | bullist numlist',
            content_css: [
                '//fonts.googleapis.com/css?family=Poppins:300,400,500,600,700',
                '/assets/css/tinymce_content.css'
            ],
            autoresize_bottom_margin: 0,
            statusbar: false,
            menubar: false
        };

        function showNotification() {

            service.getRandomQuestion(vm.searchDto).then(function (data) {
                vm.question = data;
                var question = vm.question.question + " " + vm.question.pronounce;
                var description = '';
                if ((vm.question != null) && (vm.question.motherTongue != null)) {
                    description = vm.question.motherTongue.replace(/(<([^>]+)>)/ig, '');
                }
                $scope.sayIt(vm.question.question);

                const notification = new Notification("Front: " + question,{
                });

                notification.onclick = function(event) {
                    event.preventDefault();
                    const notification2 = new Notification("Back: ",{
                        body: description
                    });
                };

            });

        }

        vm.getSelectedText = function () {
            var text = "";
            if (window.getSelection) {
                text = window.getSelection().toString();
            } else if (document.selection && document.selection.type != "Control") {
                text = document.selection.createRange().text;
            }

            if(text.length > 0 && text.trim().length > 0){
                $window.open('https://dictionary.cambridge.org/vi/dictionary/english/'+ text, '_blank');
            }

        };

        vm.quizs = [

        ];

        const now = new Date();
        const currentDateTime = now.toLocaleString();
        vm.showDateTime = currentDateTime;

        vm.tempCounter = 90;

        vm.counterChange = function () {
            if(vm.tempCounter > 9999){
                alert('Not greater than 9999');

                $scope.counter = vm.tempCounter;

            }else if (vm.tempCounter <=0) {

                $scope.counter = vm.tempCounter;
                alert('Not lower than 0');
            }else {
                $scope.counter = vm.tempCounter;
            }
        };

        $scope.counter = 90;

        var mytimeout = null;
        var audio = document.getElementById("audio-1");
        vm.endGame = true;
        var tickTock = document.getElementById("tick-tock");
        var boomSound = document.getElementById("boom-sound");
        vm.lastSetCounter = null;
        vm.timerRunning = false;
        vm.timerPaused = false;
        vm.timeUpInGaps3 = false;

        // =====================================================
        // DAILY VOCAB TIMER - RIÊNG HOÀN TOÀN CHO MODE ID = 5
        // Không dùng mytimeout / $scope.counter của các mode khác.
        // =====================================================
        var dailyVocabTimeout = null;

        vm.dailyVocabDuration = 900;
        vm.dailyVocabCounter = vm.dailyVocabDuration;
        vm.dailyVocabRunning = false;
        vm.dailyVocabAnswersEnabled = false;

        /*
         * SET TIMER riêng cho DAILY VOCAB.
         * Ô SET TIMER của mode 5 bind trực tiếp vào vm.dailyVocabDuration,
         * nên thay đổi ở phía dưới sẽ cập nhật ngay đồng hồ phía trên.
         *
         * Không dùng vm.tempCounter / $scope.counter, vì hai biến đó
         * vẫn dành cho timer chung của các mode khác.
         */
        vm.dailyVocabTimerSettingChange = function () {
            var value = parseInt(vm.dailyVocabDuration, 10);

            // Khi người dùng đang xóa/gõ lại input, tạm thời không đổi đồng hồ.
            if (isNaN(value)) {
                return;
            }

            if (value > 9999) {
                alert('Not greater than 9999');
                return;
            }

            if (value <= 0) {
                alert('Not lower than 0');
                return;
            }

            vm.dailyVocabDuration = value;
            vm.dailyVocabCounter = value;
        };

        function cancelDailyVocabTimeout() {
            if (dailyVocabTimeout !== null) {
                $timeout.cancel(dailyVocabTimeout);
                dailyVocabTimeout = null;
            }
        }

        vm.stopDailyVocabTimer = function () {
            cancelDailyVocabTimeout();

            vm.dailyVocabRunning = false;
            vm.dailyVocabAnswersEnabled = false;

            if (audio) {
                try {
                    audio.pause();
                    audio.currentTime = 0;
                } catch (e) {
                    // Browser có thể chặn thao tác media trong một số trường hợp.
                }
            }
        };

        vm.resetDailyVocabTimer = function () {
            vm.stopDailyVocabTimer();

            vm.dailyVocabCounter = vm.dailyVocabDuration;
            vm.dailyVocabRunning = false;
            vm.dailyVocabAnswersEnabled = false;

            if (vm.mode && vm.mode.id == 5) {
                vm.endGame = true;
                vm.endGamePlayer1 = true;
                vm.endGamePlayer2 = true;
            }

            $scope.shutUp();
        };

        function dailyVocabTimeUp() {
            cancelDailyVocabTimeout();

            vm.dailyVocabCounter = 0;
            vm.dailyVocabRunning = false;
            vm.dailyVocabAnswersEnabled = false;

            vm.endGame = true;
            vm.endGamePlayer1 = true;
            vm.endGamePlayer2 = true;

            $scope.shutUp();

            if (audio) {
                try {
                    audio.pause();
                    audio.currentTime = 0;
                } catch (e) {
                    // Không làm gì.
                }
            }

            if (boomSound) {
                try {
                    boomSound.pause();
                    boomSound.currentTime = 0;
                    boomSound.play();
                } catch (e) {
                    // Không làm gì.
                }
            }
        }

        function dailyVocabTick() {
            if (vm.dailyVocabRunning !== true) {
                return;
            }

            if (vm.dailyVocabCounter <= 1) {
                dailyVocabTimeUp();
                return;
            }

            vm.dailyVocabCounter = vm.dailyVocabCounter - 1;
            dailyVocabTimeout = $timeout(dailyVocabTick, 1000);
        }

        vm.startDailyVocab = function () {
            // Hàm này chỉ dành cho DAILY VOCAB.
            if (!vm.mode || vm.mode.id != 5) {
                return;
            }

            // Không tạo thêm một timer nếu timer hiện tại đang chạy.
            if (vm.dailyVocabRunning === true) {
                return;
            }

            if (!vm.rawQuestions || vm.rawQuestions.length === 0) {
                toastr.warning(
                    'Chưa có dữ liệu. Hãy chọn bài và nhấn TÌM KIẾM trước.'
                );
                return;
            }

            $scope.shutUp();
            cancelDailyVocabTimeout();

            // Giữ nguyên hành vi DAILY VOCAB cũ:
            // bắt đầu bài thì trộn câu hỏi và vị trí đáp án.
            applyQuestionShuffle(true);

            vm.resetDailyVocabSaveState();
            vm.setUpTestResult();

            vm.finishDailyVocab = 'Unfinished';
            vm.allowChangeInformation = false;

            vm.dailyVocabCounter = vm.dailyVocabDuration;
            vm.dailyVocabRunning = true;
            vm.dailyVocabAnswersEnabled = true;

            vm.endGame = false;
            vm.endGamePlayer1 = false;
            vm.endGamePlayer2 = false;

            vm.blindMode = false;

            vm.streak = 0;
            vm.streakPlayer1 = 0;
            vm.streakPlayer2 = 0;

            vm.wrong = 0;
            vm.wrongPlayer1 = 0;
            vm.wrongPlayer2 = 0;

            vm.score1 = 0;
            vm.score2 = 0;
            vm.tempWrong = '';

            vm.showStart = true;
            vm.showWrong = false;
            vm.showCorrect = false;

            vm.resetBackgroundMusic();

            if (audio) {
                try {
                    audio.load();

                    if (vm.noBGMusic == false) {
                        audio.play();
                    }

                    audio.loop = true;
                } catch (e) {
                    // Không làm gì.
                }
            }

            if (!vm.isMuted &&
                vm.currentCard &&
                vm.currentCard.question) {
                $scope.sayIt(vm.currentCard.question);
            }

            // Giữ 900 ngay lúc bấm; sau 1 giây mới chuyển thành 899.
            dailyVocabTimeout = $timeout(dailyVocabTick, 1000);
        };

        function playTickTockLoop() {
            if (tickTock) {
                tickTock.pause();
                tickTock.currentTime = 0;
                tickTock.loop = true;
                tickTock.play();
            }
        }

        function stopTickTockLoop() {
            if (tickTock) {
                tickTock.pause();
                tickTock.currentTime = 0;
                tickTock.loop = false;
            }
        }

        vm.resetBackgroundMusic = function () {
            audio.load();
            var audioNumber = getRndInteger(1,8);

            if(audioNumber == 1){
                audio = document.getElementById("audio-1");
            }
            if(audioNumber == 2){

                audio = document.getElementById("audio-1");
            }
            if(audioNumber == 3){

                audio = document.getElementById("audio-5");
            }
            if(audioNumber == 4){

                audio = document.getElementById("audio-7");
            }
            if(audioNumber == 5){
                audio = document.getElementById("audio-5");
            }
            if(audioNumber == 6){
                audio = document.getElementById("audio-6");
            }
            if(audioNumber == 7){
                audio = document.getElementById("audio-7");
            }
        };

        vm.noBGMusic = true;

        var sai = document.getElementById("sai");
        var ngao = document.getElementById("ngao");
        var stupid = document.getElementById("stupid");
        var quec = document.getElementById("quec");
        var phaiChiu = document.getElementById("phai-chiu");
        var dungCoKeu = document.getElementById("dung-co-keu");
        var voTayPew = document.getElementById("vo-tay-pew");
        var applause = document.getElementById("applause");

        $scope.onTimeout = function () {
            if ($scope.counter <= 0) {
                $scope.counter = 0;
                vm.timerRunning = false;

                $timeout.cancel(mytimeout);
                mytimeout = null;

                stopTickTockLoop();

                if (boomSound) {
                    boomSound.pause();
                    boomSound.currentTime = 0;
                    boomSound.play();
                }

                vm.timeUpInGaps3 = true;

                audio.load();
                $scope.$broadcast('timer-stopped', 0);

                return;
            }

            $scope.counter = $scope.counter - 1;

            if ($scope.counter <= 0) {
                $scope.counter = 0;
                vm.timerRunning = false;
                vm.timerPaused = false;

                $timeout.cancel(mytimeout);
                mytimeout = null;

                stopTickTockLoop();

                if (boomSound) {
                    boomSound.pause();
                    boomSound.currentTime = 0;
                    boomSound.play();
                }

                vm.timeUpInGaps3 = true;

                audio.load();
                $scope.$broadcast('timer-stopped', 0);

                return;
            }

            mytimeout = $timeout($scope.onTimeout, 1000);
        };

        vm.finishDailyVocab = "Unfinished";
        $scope.startCount = function () {
            if (vm.tempCounter > 9999) {
                vm.tempCounter = 900;
                $scope.counter = vm.tempCounter;

                alert('Timer should not be greater than 9999');
                return;
            }

            if (vm.tempCounter <= 0) {
                vm.tempCounter = 900;
                $scope.counter = vm.tempCounter;

                alert('Timer should not be lower than 0');
                return;
            }

            function startTimerAfterShuffle() {
                vm.finishDailyVocab = 'Unfinished';

                if (vm.mode.id == 5) {
                    vm.resetDailyVocabSaveState();
                    vm.setUpTestResult();
                }

                vm.allowChangeInformation = false;

                $scope.refreshTimer();

                $scope.isRunning = false;

                mytimeout = $timeout(
                    $scope.onTimeout,
                    1000
                );

                audio.load();

                if (vm.noBGMusic == false) {
                    audio.play();
                }

                audio.loop = true;

                vm.endGame = false;
                vm.endGamePlayer1 = false;
                vm.endGamePlayer2 = false;

                vm.blindMode = false;

                vm.streak = 0;
                vm.streakPlayer1 = 0;
                vm.streakPlayer2 = 0;

                vm.wrong = 0;
                vm.wrongPlayer1 = 0;
                vm.wrongPlayer2 = 0;

                vm.score1 = 0;
                vm.score2 = 0;

                if (vm.mode.id != 4 &&
                    vm.currentCard &&
                    vm.currentCard.question) {
                    $scope.sayIt(vm.currentCard.question);
                }

                if (vm.mode.id == 7) {
                    vm.resetTugOfWarDefault();

                    vm.endGame = false;
                    vm.endGamePlayer1 = false;
                    vm.endGamePlayer2 = false;

                    if (tuongLai) {
                        tuongLai.load();
                        tuongLai.play();
                    }

                    mytimeout = $timeout(
                        $scope.onTimeout,
                        1000
                    );
                }
            }

            /*
             * DAILY VOCAB:
             * - Không mở modal hỏi trộn đáp án.
             * - Tự động trộn câu hỏi và vị trí câu trả lời.
             */
            if (vm.mode && vm.mode.id == 5) {
                if (!vm.rawQuestions || vm.rawQuestions.length === 0) {
                    toastr.warning(
                        'Chưa có dữ liệu để trộn. Hãy chọn bài và nhấn TÌM KIẾM.'
                    );

                    return;
                }

                applyQuestionShuffle(true);
                startTimerAfterShuffle();
                return;
            }

            /*
             * Các mode còn lại vẫn hỏi người dùng như trước.
             */
            var shufflePromise = vm.doShuffle();

            if (!shufflePromise ||
                !angular.isFunction(shufflePromise.then)) {
                return;
            }

            shufflePromise.then(function (shouldContinue) {
                /*
                 * Người dùng bấm Hủy hoặc đóng modal.
                 */
                if (shouldContinue !== true) {
                    return;
                }

                startTimerAfterShuffle();
            });
        };

        $scope.refreshTimer = function () {
            $scope.shutUp();
            $timeout.cancel(mytimeout);
            vm.resetBackgroundMusic();

            stopTickTockLoop();

            if (boomSound) {
                boomSound.pause();
                boomSound.currentTime = 0;
            }

            vm.resetBackgroundMusic();
            if (vm.mode.id == 7) {
                vm.resetTugOfWarDefault();
            }

            vm.timeUpInGaps3 = false;

            if (vm.mode.id == 12) {
                $scope.counter = 30;
                vm.scrollToFillingGapsTop();
            } else {
                $scope.counter = vm.tempCounter;
            }

            if (vm.mode.id == 7) {
                vm.resetTugOfWarDefault();
            }

            vm.endGame = false;
            if(vm.mode.id == 5){
                vm.endGame = true;
            }
            if(vm.players.length === 0){
                vm.indexPlayer = vm.indexPlayer + 1;
                vm.player ={
                    name: 'no name',
                    score: 0,
                    timeLeft: 0,
                    highestStreak: 0,
                    wrong: 0

                };
                vm.players.push(vm.player);
                vm.player ={
                    name: '',
                    score: 0,
                    timeLeft: 0,
                    highestStreak: 0,
                    wrong: 0

                };
            }
            else if(vm.players[vm.indexPlayer].name.length === 0 && vm.players[vm.indexPlayer].score !== 0){
                vm.indexPlayer = vm.indexPlayer + 1;
                vm.player ={
                    name: 'no name',
                    score: 0,
                    timeLeft: 0,
                    highestStreak: 0,
                    wrong: 0

                };
                vm.players.push(vm.player);
                vm.player ={
                    name: '',
                    score: 0,
                    timeLeft: 0,
                    highestStreak: 0,
                    wrong: 0

                };
            } else if(vm.players[vm.indexPlayer].name.length !== 0 && vm.players[vm.indexPlayer].score !== 0){
                vm.indexPlayer = vm.indexPlayer + 1;
                vm.player ={
                    name: 'no name',
                    score: 0,
                    timeLeft: 0,
                    highestStreak: 0,
                    wrong: 0

                };
                vm.players.push(vm.player);
                vm.player ={
                    name: '',
                    score: 0,
                    timeLeft: 0,
                    highestStreak: 0,
                    wrong: 0

                };
            }

            $scope.counter = vm.tempCounter;
            if(tuongLai != null){
                tuongLai.load();
            }

        };

        vm.endGame = true;
        vm.blindMode = false;
        vm.blindModeScore = 1500000;
        vm.streak = 0;
        vm.bonusTime = 2;
        vm.wrong = 0;
        function getRndInteger(min, max) {
            return Math.floor(Math.random() * (max - min) ) + min;
        }
        var stillInAQuestion = false;

        vm.answerQuiz = function (correct,item,questions) {

            angular.forEach(questions, function(value, key) {
                value.chosen = false;
            });

            if(correct == true){
                stillInAQuestion = false;
                if((vm.currentPosition + 1) >= vm.totalCard){
                    window.speechSynthesis.speak(new SpeechSynthesisUtterance("GAME OVER"));
                    if(vm.endGame == false){
                        vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score + ($scope.counter)/12;
                    }
                    vm.endGame = true;

                    $scope.refreshTimer();
                }else{
                    if(vm.endGame == false) {

                        vm.streak = vm.streak + 1;

                        if(vm.blindModeScore == vm.players[vm.indexPlayer].score){
                            vm.blindMode = true;
                        }

                        if(vm.streak >= 5){

                            $scope.counter= $scope.counter + vm.bonusTime;
                            vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score + parseInt(vm.streak/3);
                        }else{
                        }

                        if(vm.players[vm.indexPlayer].highestStreak < vm.streak){
                            vm.players[vm.indexPlayer].highestStreak = vm.streak;
                        }

                        vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score + 1;
                        vm.nextCard();
                    }
                }

            }else{
                if((vm.currentPosition + 1) >= vm.totalCard){
                    window.speechSynthesis.speak(new SpeechSynthesisUtterance("GAME OVER"));

                }else {
                    if(vm.endGame == false) {
                        vm.streak = 0;
                        vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score - 0.5;
                        if(stillInAQuestion == false){
                            vm.players[vm.indexPlayer].wrong = vm.players[vm.indexPlayer].wrong + 1;
                            stillInAQuestion = true;
                        }

                        if(getRndInteger(1,4) == 1){
                            sai.load();
                            sai.play();
                        }else if(getRndInteger(1,4) == 2){
                            ngao.load();
                            ngao.play();
                        }else if(getRndInteger(1,4) == 3){
                            stupid.load();
                            stupid.play();
                        }else {
                            stupid.load();
                            stupid.play();
                        }
                    }
                }
            }
        };

        vm.score1 = 0;
        vm.score2 = 0;
        vm.answerQuizBattle = function (correct,item,questions,player) {

            angular.forEach(questions, function(value, key) {
                value.chosen = false;
            });

            if(correct == true){

                if((vm.currentPosition + 1) >= vm.totalCard){
                    window.speechSynthesis.speak(new SpeechSynthesisUtterance("GAME OVER"));
                    if(vm.endGame == false){
                        if(player == 1){
                        }
                        if(player == 2){
                        }
                    }
                    vm.endGame = true;

                    $scope.refreshTimer();
                }else{
                    if(vm.endGame == false) {

                        if(vm.blindModeScore == vm.players[vm.indexPlayer].score){
                            vm.blindMode = true;
                        }

                        if(player == 1){
                            vm.score1 = vm.score1 + 1;
                        }
                        if(player == 2){
                            vm.score2 = vm.score2 + 1;
                        }

                        vm.nextCard();
                    }
                }

            }else{
                if(vm.endGame == false) {
                    if(player == 1){
                        vm.score1 = vm.score1 - 0.5;
                    }
                    if(player == 2){
                        vm.score2 = vm.score2 - 0.5;
                    }

                    toastr.error('Wrong !!!');
                    if(getRndInteger(1,4) == 1){
                        sai.load();
                        sai.play();
                    }else if(getRndInteger(1,4) == 2){
                        ngao.load();
                        ngao.play();
                    }else if(getRndInteger(1,4) == 3){
                        stupid.load();
                        stupid.play();
                    }else {
                        stupid.load();
                        stupid.play();
                    }

                }
            }
        };

        vm.streakPlayer1 = 0;
        vm.streakPlayer2 = 0;
        vm.wrongPlayer1 = 0;
        vm.wrongPlayer2 = 0;
        vm.endGamePlayer1 = false;
        vm.endGamePlayer2 = false;
        var stillInAQuestion1 = false;
        var stillInAQuestion2 = false;

        vm.answerQuizBattle2 = function (correct,item,questions,player) {
            angular.forEach(questions, function(value, key) {
                value.chosen = false;
            });

            if(correct == true){

                if(player == 1){
                    stillInAQuestion1 = false;
                    if((vm.currentPosition + 1) >= vm.totalCard){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance("Player one is OVER"));
                        if(vm.endGamePlayer1 == false){
                            vm.score1 = vm.score1 + ($scope.counter)/12;
                        }

                        vm.endGamePlayer1 = true;

                        if(vm.endGamePlayer1 && vm.endGamePlayer2){
                            vm.endGame = true;
                            $scope.refreshTimer();
                        }

                    }else{
                        if(vm.endGamePlayer1 == false) {
                            vm.streakPlayer1 = vm.streakPlayer1 + 1;

                            if(vm.streakPlayer1 >= 5){
                                vm.score1 = vm.score1 + parseInt(vm.streakPlayer1/3);
                            }else{
                                vm.score1 = vm.score1 + 1;
                            }

                            vm.nextCard();
                        }
                    }
                } else if(player == 2){
                    stillInAQuestion2 = false;
                    if((vm.currentPosition1 + 1) >= vm.totalCard){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance("Player two is OVER"));
                        if(vm.endGamePlayer2 == false){
                            vm.score2 = vm.score2 + ($scope.counter)/12;
                        }

                        vm.endGamePlayer2 = true;
                        if(vm.endGamePlayer1 && vm.endGamePlayer2){
                            vm.endGame = true;
                            $scope.refreshTimer();
                        }

                    }else{
                        if(vm.endGamePlayer2 == false) {
                            vm.streakPlayer2 = vm.streakPlayer2 + 1;

                            if(vm.streakPlayer2 >= 5){
                                vm.score2 = vm.score2 + parseInt(vm.streakPlayer2/3);
                            }else{
                                vm.score2 = vm.score2 + 1;

                            }
                            vm.nextCard(2);
                        }
                    }
                }

            }else{
                if(player == 1){
                    if(vm.endGamePlayer1 == false) {
                        if(player == 1){
                            if(stillInAQuestion1 == false){
                                vm.wrongPlayer1 = vm.wrongPlayer1 + 1;
                                stillInAQuestion1 = true;
                                if(vm.streakPlayer1 >= 5){
                                    vm.sayingWhenWrong();
                                }
                            }

                            vm.streakPlayer1 = 0;
                            vm.score1 = vm.score1 - 0.5;
                        }
                    }
                } else if (player == 2){
                    if(vm.endGamePlayer2 == false) {
                        if(player == 2){

                            if(stillInAQuestion2 == false){
                                vm.wrongPlayer2 = vm.wrongPlayer2 + 1;
                                stillInAQuestion2 = true;

                                if(vm.streakPlayer2 >= 5){
                                    vm.sayingWhenWrong();
                                }
                            }

                            vm.streakPlayer2 = 0;
                            vm.score2 = vm.score2 - 0.5;
                        }

                    }
                }
            }
        };

        vm.isSaveTestResult = false;
        vm.showStart = true;
        vm.showWrong = null;
        vm.showCorrect = null;

        vm.linkStart1 = 'https://lh3.googleusercontent.com/pw/AP1GczPEqogicPymXIHsXPhJdbo0Mg6-d5MJE8aJ1w4XbxXWe295w-ZDBc_HmtgDy_iwALkaM_yM99TedpZYmdvz5wbhl4QhdvbL8yEWZBs35wLU7y-iiM4VA-mAYRUmq9JfpUt5fJlaZC4C9P5qhjbcoKgB=w919-h919-s-no-gm?authuser=1';
        vm.linkStart2 = 'https://lh3.googleusercontent.com/pw/AP1GczMlQpFC5mxUfomDjlskHiy-_wKfnSN_YBmA8iWr-f17Ypb5siqavs308dIOTsrDYbQHIA2Ia3__A9jOwMDcP4-NBkJYB4X3iOzJzjfrwxGBzRFunsZof5okn6_0CBTTcHbHFNGrPan_cfnvY6WFLWiR=w919-h919-s-no-gm?authuser=1';

        vm.linkImageCorrect = 'https://lh3.googleusercontent.com/pw/AP1GczMWD3uVqUpqROszj5p_a0W5j2lvpD_Nuh8P0rCmeh03DNmj1CE-XOttzUpK7vWtBgjtbbdsuw_X-i3jskTDSxMloH5U_2scXD-B5BTpTchPfv8h1RQGIgx5PG0e22SHpYo5Pcf4GEIWi-TIxLvOkXMj=w989-h989-s-no-gm?authuser=1';

        vm.changeImageForAnswer = function () {

            if(getRndInteger(1,4) == 1){
                vm.linkImageWrong = 'https://lh3.googleusercontent.com/pw/AP1GczMUHTKwnGcAhVh37rguI5kYNzMR-dOPYNhaBRpzswBtoOsZoqBeuhRquwkh0lWUbxUQo4DoKo3fRB5Rr_0JwpD3L7V5_LIGwp81X866DIWdzqHAFLX6fc2Y-_Vzzl3iemRkC8gRe8nPLHiVHifRotM2=w989-h989-s-no-gm?authuser=1';
                vm.linkImageCorrect = 'https://lh3.googleusercontent.com/pw/AP1GczMWD3uVqUpqROszj5p_a0W5j2lvpD_Nuh8P0rCmeh03DNmj1CE-XOttzUpK7vWtBgjtbbdsuw_X-i3jskTDSxMloH5U_2scXD-B5BTpTchPfv8h1RQGIgx5PG0e22SHpYo5Pcf4GEIWi-TIxLvOkXMj=w989-h989-s-no-gm?authuser=1';
            }else if(getRndInteger(1,4) == 2){
                vm.linkImageWrong = 'https://lh3.googleusercontent.com/pw/AP1GczMjCTwNZ8YxHbhBnhF09K6XlW1HUJ4jeNHgE6wn_Rj2TxKGikeSXYx__oUL7xPWCVNOaPTETUvMJDSIEFgmA4msqSZQ3byIaY37oPaCXOOgxL-XdHqf-glIIIwiN8S1U47I3z3R6z_sq0TtH8T9lpO_=w989-h989-s-no-gm?authuser=1';
                vm.linkImageCorrect = 'https://lh3.googleusercontent.com/pw/AP1GczPL-li6WBV1fJoowvP5987OYY389QGXS01oLKysc4LAW-bljOk4B1wzGhyVRZNdEfP0aX3ajQYvZEFQTWFHQwsWnn1HvgGSOrjdtBamVUbn8BAACuoEXVNQalmz-IlFshHL3d_qYwoVuInT4i8nLVrN=w989-h989-s-no-gm?authuser=1';
            }else if(getRndInteger(1,4) == 3){
                vm.linkImageWrong = 'https://lh3.googleusercontent.com/pw/AP1GczMLB7Qj4lPY1GHl8v__m74-K0sEdJXzLN7Os2wgIcy3UxNRmMiX0BYXM1AB4PjPIwMVMehIoALtnrxoBL8T9O433ZmHh5g94--u4B6yz1BKrKp3bbBVRezoaP8bU1Aedfos5r89SZwni1oz-btiCcbO=w989-h989-s-no-gm?authuser=1';
                vm.linkImageCorrect = 'https://lh3.googleusercontent.com/pw/AP1GczPrexogtWayS4t4D5VRWp3UswdLhwuurFtsvqUe-Qy3HUELJ-N6D8_qSL0PYjemP14C3AcKMo4VO960W_8oaeQxuF5oB5L-9bw6MFkI1BPf6SNmda8y7cK15XqyPx3gul-HKaJKAA58XWRvbrSZu2d2=w989-h989-s-no-gm?authuser=1';
            }else {
                vm.linkImageWrong = 'https://lh3.googleusercontent.com/pw/AP1GczMLB7Qj4lPY1GHl8v__m74-K0sEdJXzLN7Os2wgIcy3UxNRmMiX0BYXM1AB4PjPIwMVMehIoALtnrxoBL8T9O433ZmHh5g94--u4B6yz1BKrKp3bbBVRezoaP8bU1Aedfos5r89SZwni1oz-btiCcbO=w989-h989-s-no-gm?authuser=1';
                vm.linkImageCorrect = 'https://lh3.googleusercontent.com/pw/AP1GczMlQpFC5mxUfomDjlskHiy-_wKfnSN_YBmA8iWr-f17Ypb5siqavs308dIOTsrDYbQHIA2Ia3__A9jOwMDcP4-NBkJYB4X3iOzJzjfrwxGBzRFunsZof5okn6_0CBTTcHbHFNGrPan_cfnvY6WFLWiR=w989-h989-s-no-gm?authuser=1';
            }

        };

        vm.changeImageForAnswer();

        vm.answerDailyVocab = function (correct, item, questions, player) {
            /*
             * DAILY VOCAB dùng state riêng hoàn toàn.
             * Không dùng vm.endGame / vm.endGamePlayer1 làm điều kiện chặn click,
             * vì các biến legacy này còn được nhiều mode/hàm timer cũ thay đổi.
             */
            if (!vm.mode || vm.mode.id != 5) {
                return;
            }

            if (vm.dailyVocabRunning !== true ||
                vm.dailyVocabAnswersEnabled !== true ||
                Number(vm.dailyVocabCounter) <= 0) {
                return;
            }

            if (!angular.isArray(questions) || !item) {
                return;
            }

            /*
             * Hỗ trợ correct ở dạng boolean, số hoặc chuỗi.
             */
            var isCorrect =
                correct === true ||
                correct === 1 ||
                String(correct).toLowerCase() === 'true';

            angular.forEach(questions, function (value) {
                value.chosen = false;
            });

            item.chosen = true;

            /*
             * Đồng bộ lại state legacy để các phần cũ không vô tình
             * coi DAILY VOCAB là đã kết thúc trong khi timer riêng vẫn chạy.
             */
            vm.endGame = false;

            if (player == 1) {
                vm.endGamePlayer1 = false;
            } else if (player == 2) {
                vm.endGamePlayer2 = false;
            }

            if (isCorrect) {
                vm.changeImageForAnswer();
                vm.showStart = false;
                vm.showWrong = false;
                vm.showCorrect = true;

                if (player == 1) {
                    stillInAQuestion1 = false;
                    vm.streakPlayer1 = Number(vm.streakPlayer1 || 0) + 1;

                    if (vm.streakPlayer1 >= 5) {
                        vm.score1 =
                            Number(vm.score1 || 0) +
                            parseInt(vm.streakPlayer1 / 3, 10);
                    } else {
                        vm.score1 = Number(vm.score1 || 0) + 1;
                    }

                    if ((vm.currentPosition + 1) >= vm.totalCard) {
                        vm.score1 =
                            Number(vm.score1 || 0) +
                            (Number(vm.dailyVocabCounter) / 12);

                        vm.score1 = Number(vm.score1).toFixed(2);
                        vm.currentPosition = vm.currentPosition + 1;

                        vm.endGamePlayer1 = true;
                        vm.endGame = true;

                        try {
                            window.speechSynthesis.speak(
                                new SpeechSynthesisUtterance("Player one is OVER")
                            );
                        } catch (speechError) {
                            // Speech lỗi không được làm hỏng xử lý đáp án.
                        }

                        if (vm.isSaveTestResult == false) {
                            vm.saveTestResult();
                        }

                        vm.stopDailyVocabTimer();
                        return;
                    }

                    vm.nextCard();
                    return;
                }

                if (player == 2) {
                    stillInAQuestion2 = false;
                    vm.streakPlayer2 = Number(vm.streakPlayer2 || 0) + 1;

                    if (vm.streakPlayer2 >= 5) {
                        vm.score2 =
                            Number(vm.score2 || 0) +
                            parseInt(vm.streakPlayer2 / 3, 10);
                    } else {
                        vm.score2 = Number(vm.score2 || 0) + 1;
                    }

                    if ((vm.currentPosition1 + 1) >= vm.totalCard) {
                        vm.score2 =
                            Number(vm.score2 || 0) +
                            (Number(vm.dailyVocabCounter) / 12);

                        vm.endGamePlayer2 = true;
                        vm.endGame = true;
                        vm.stopDailyVocabTimer();
                        return;
                    }

                    vm.nextCard(2);
                }

                return;
            }

            /*
             * Trả lời sai.
             */
            vm.changeImageForAnswer();
            vm.showStart = false;
            vm.showWrong = true;
            vm.showCorrect = false;

            if (player == 1) {
                vm.streakPlayer1 = 0;
                vm.score1 = Number(vm.score1 || 0) - 0.5;

                if (stillInAQuestion1 == false) {
                    vm.wrongPlayer1 = Number(vm.wrongPlayer1 || 0) + 1;
                    stillInAQuestion1 = true;

                    if (!vm.testResult) {
                        vm.setUpTestResult();
                    }

                    if (!vm.testResult.testTakerPerformance) {
                        vm.testResult.testTakerPerformance = '';
                    }

                    vm.testResult.testTakerPerformance =
                        vm.testResult.testTakerPerformance +
                        ((vm.currentCard && vm.currentCard.question) || '') +
                        ' --- ' +
                        ((vm.currentCard && vm.currentCard.motherTongue) || '') +
                        ' <br> ';

                    vm.tempWrong = vm.testResult.testTakerPerformance;
                }

                try {
                    vm.sayingWhenWrong();
                } catch (wrongSoundError) {
                    // Audio lỗi không được làm hỏng nút đáp án.
                }

                return;
            }

            if (player == 2) {
                vm.streakPlayer2 = 0;
                vm.score2 = Number(vm.score2 || 0) - 0.5;

                if (stillInAQuestion2 == false) {
                    vm.wrongPlayer2 = Number(vm.wrongPlayer2 || 0) + 1;
                    stillInAQuestion2 = true;
                }

                try {
                    vm.sayingWhenWrong();
                } catch (wrongSoundError2) {
                    // Audio lỗi không được làm hỏng nút đáp án.
                }
            }
        };


        vm.sayingWhenWrong = function () {
            if(getRndInteger(1,7) == 1){
                sai.load();
                sai.play();
            }else if(getRndInteger(1,7) == 2){

                phaiChiu.load();
                phaiChiu.play();
            }else if(getRndInteger(1,7) == 3){

                phaiChiu.load();
                phaiChiu.play();
            }else if(getRndInteger(1,7) == 4){
                quec.load();
                quec.play();
            }else if(getRndInteger(1,7) == 5){
                dungCoKeu.load();
                dungCoKeu.play();
            }else if(getRndInteger(1,7) == 6){
                phaiChiu.load();
                phaiChiu.play();
            }else {
                stupid.load();
                stupid.play();
            }
        };

        vm.showQuestionBattlel3 = true;
        var battleTimeout = null;

        vm.score = 0;
        vm.players = [];
        vm.indexPlayer = -1;
        vm.player ={
            name: '',
            score: 0,
            timeLeft: 0,
            highestStreak: 0,
            wrong: 0

        };

        vm.putPlayers = function () {
            vm.indexPlayer = vm.indexPlayer + 1;
            vm.players.push(vm.player);
            vm.player ={
                name: '',
                score: 0,
                timeLeft: 0,
                highestStreak: 0,
                wrong: 0

            };
        };

        vm.classes = [
            {id:10,name: 'CHURCH'},
            {id:1,name: 'GRADE 6'},
            {id:2,name: 'GRADE 7.1'},
            {id:10,name: 'GRADE 7.2'},
            {id:3,name: 'GRADE 8'},
            {id:4,name: 'GRADE 9'},
            {id:5,name: 'GRADE 10'},
            {id:6,name: 'GRADE 11'},
            {id:7,name: 'GRADE 12'},
            {id:8,name: 'iSpa07'},
            {id:9,name: 'iSpa09'},
        ];
        vm.class = null;

        if(vm.mode.id == 6 || vm.mode.id == 5 || vm.mode.id == 7){
            $scope.counter = 900;
            vm.tempCounter = 900;
        }

        if(vm.mode.id == 7){
            $scope.counter = 180;
            vm.tempCounter = 180;
        }

        var tuongLai = null;
        vm.modeChange = function () {
            // DAILY VOCAB có timer riêng. Đổi khỏi mode 5 thì chỉ dừng timer riêng này.
            if (!vm.mode || vm.mode.id != 5) {
                vm.stopDailyVocabTimer();
            }

            // Khi chuyển vào DAILY VOCAB: luôn bắt đầu ở 900 và đáp án vẫn ẩn.
            if (vm.mode && vm.mode.id == 5) {
                vm.resetDailyVocabTimer();
            }

            // Mỗi lần đổi mode, khu vực "Hiển thị tất cả" trở về trạng thái ẩn mặc định.
            vm.showAllMcqQuestions = false;
            vm.allMcqQuestions = [];
            vm.allMcqWasShuffled = false;
            vm.allMcqTopicNames = [];
            vm.allMcqShowUnderFourAnswers = true;

            vm.blockCopyPasteOnlyMode8 = vm.mode && vm.mode.id == 8;

            if (vm.mode && vm.mode.id == 1) {
                vm.showQuestionTable = false;
            }

            vm.updateSpeechLangByMode();
            if(vm.mode.id == 4){
                vm.doShuffle();
            }

            if(vm.mode.id == 6 || vm.mode.id == 7){
                $scope.counter = 900;
                vm.tempCounter = 900;
            }

            if(vm.mode.id == 7){
                $timeout(function () {
                    tuongLai = document.getElementById('tuong-lai');
                });
                if(tuongLai != null){
                    tuongLai.load();
                }

                $scope.counter = 180;
                vm.tempCounter = 180;
                vm.resetTugOfWarDefault();
            }

            if (vm.mode.id == 12 || vm.mode.id == 13 || vm.mode.id == 14) {
                vm.resetMcqGame();
                vm.lastSetCounter = 30;
                vm.tempCounter = 30;
                $scope.counter = 30;
                vm.showTimer = true;
                vm.isMuted = true;
            }else{
                vm.isMuted = false;
            }

            vm.setUpTestResult();
        };

        vm.answerRewriteWord = '';

        vm.playQuiz = function () {
            if(vm.isPlayQuiz == true){
                vm.isPlayQuiz = false;
            }else{
                vm.isPlayQuiz = true;
            }
        };

        vm.searchDto.numberOfAnswers = 4;
        vm.showQuestion = false;
        vm.showMotherTongue = true;

        vm.isMuted = false;

        vm.showVoiceOption = true;
        vm.loop = true;

        var supportMsg = document.getElementById('msg');

        if ('speechSynthesis' in window) {
            supportMsg.innerHTML = 'Your browser <strong>supports</strong> speech synthesis.';
        } else {
            supportMsg.innerHTML = 'Sorry your browser <strong>does not support</strong> speech synthesis.<br>Try this in <a href="https://www.google.co.uk/intl/en/chrome/browser/canary.html">Chrome Canary</a>.';
            supportMsg.classList.add('not-supported');
        }

        var voiceSelect = document.getElementById('voice');

        var volumeInput = document.getElementById('volume');
        var rateInput = document.getElementById('rate');
        var pitchInput = document.getElementById('pitch');

        vm.allVoices = null;

        function isIOS() {
            const userAgent = navigator.userAgent || navigator.vendor || (window.opera && opera.toString() === '[object Opera]');

            return /iPad|iPhone|iPod/.test(userAgent) && !window.MSStream;
        }

        var vm = this;
        vm.speechLang = 'en-US';

        vm.updateSpeechLangByMode = function () {
            vm.speechLang = (
                vm.mode &&
                (
                    vm.mode.id == 11 ||
                    vm.mode.id == 13 ||
                    vm.mode.id == 14 ||
                    vm.mode.id == 15
                )
            ) ? 'vi-VN' : 'en-US';
        };

        vm.updateSpeechLangByMode();

        var voices = [];
        var voiceSelect = document.getElementById('voice');
        var MAX_VOICE_RETRY = 20;
        var VOICE_RETRY_DELAY = 300;

        function getStrictVoices(allVoices) {
            var isiOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

            return allVoices.filter(function (voice) {
                if (!voice || !voice.lang) return false;

                if (voice.lang === 'vi-VN') {
                    return true;
                }

                if (isiOS) {
                    return (
                        (voice.lang === 'en-GB' && voice.name === 'Daniel') ||
                        (voice.lang === 'en-AU' && voice.name === 'Karen') ||
                        (voice.lang === 'en-US' && voice.name === 'Samantha')
                    );
                }

                return voice.lang === 'en-US' || voice.lang === 'en-GB';
            });
        }

        function renderVoiceOptions(filteredVoices) {
            if (!voiceSelect) {
                voiceSelect = document.getElementById('voice');
            }
            if (!voiceSelect) return;

            voiceSelect.innerHTML = '';

            filteredVoices.forEach(function (voice) {
                var option = document.createElement('option');
                option.value = voice.name;
                option.innerHTML = voice.name;
                voiceSelect.appendChild(option);
            });
        }

        function loadVoices(retryCount) {
            retryCount = retryCount || 0;

            var allVoices = window.speechSynthesis.getVoices();

            if ((!allVoices || allVoices.length === 0) && retryCount < MAX_VOICE_RETRY) {
                setTimeout(function () {
                    loadVoices(retryCount + 1);
                }, VOICE_RETRY_DELAY);
                return;
            }

            voices = getStrictVoices(allVoices || []);
            renderVoiceOptions(voices);
        }

        window.speechSynthesis.getVoices();

        loadVoices(0);
        setTimeout(function () { loadVoices(1); }, 500);
        setTimeout(function () { loadVoices(2); }, 1500);

        window.speechSynthesis.onvoiceschanged = function () {
            loadVoices(0);
        };

        function speak(text) {

            var msg = new SpeechSynthesisUtterance();

            msg.text = text;

            msg.volume = parseFloat(volumeInput.value);
            msg.rate = parseFloat(rateInput.value);
            msg.pitch = parseFloat(pitchInput.value);

            if (voiceSelect.value) {
                msg.voice = speechSynthesis.getVoices().filter(function (voice) {
                    return voice.name == voiceSelect.value;
                })[0];
            }

            window.speechSynthesis.speak(msg);

            msg.addEventListener("end", (event) => {
                if(vm.loopSpeech === true){
                window.speechSynthesis.speak(msg);
            }
        });
        }

        vm.test = null;
        vm.loopSpeech = false;

        $scope.sayIt = function (text) {
            if (!text || vm.isMuted) return;

            vm.updateSpeechLangByMode();

            var u = new SpeechSynthesisUtterance(String(text));
            u.lang = vm.speechLang;
            u.rate = 1;
            u.pitch = 1;
            u.volume = 1;

            var allVoices = window.speechSynthesis.getVoices() || [];

            var selectedVoice =
                allVoices.find(function (v) {
                    return v.lang === vm.speechLang;
                }) ||
                allVoices.find(function (v) {
                    return v.lang && v.lang.indexOf(vm.speechLang.substring(0, 2)) === 0;
                }) ||
                null;

            if (selectedVoice) {
                u.voice = selectedVoice;
            }

            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(u);
        };

        $scope.shutUp = function () {
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        };

        function getPlainSpeechText(value) {
            var temp = document.createElement('div');
            temp.innerHTML = String(value || '');

            return (temp.textContent || temp.innerText || '')
                .replace(/\s+/g, ' ')
                .trim();
        }

        vm.speakCurrentVni2Question = function () {
            if (!vm.mode || vm.mode.id != 15 || vm.isMuted || !vm.currentCard) {
                return;
            }

            var questionText = getPlainSpeechText(vm.currentCard.question);
            var currentCardId = vm.currentCard.id;

            if (!questionText) {
                return;
            }

            vm.updateSpeechLangByMode();

            $timeout(function () {
                var isSameCard =
                    vm.currentCard &&
                    (
                        angular.isUndefined(currentCardId) ||
                        vm.currentCard.id === currentCardId
                    );

                if (
                    vm.mode &&
                    vm.mode.id == 15 &&
                    !vm.isMuted &&
                    isSameCard
                ) {
                    $scope.sayIt(questionText);
                }
            }, 50);
        };

        vm.toggleVni2Mute = function () {
            vm.isMuted = !vm.isMuted;

            if (vm.isMuted) {
                $scope.shutUp();
                return;
            }

            // Khi bật âm thanh trở lại, đọc ngay câu hiện tại một lần.
            vm.speakCurrentVni2Question();
        };

        $scope.shutUp();

        vm.clickAnswerRewriteWord = function () {

            if(vm.endGame == true){
                return;
            }

            vm.answerRewriteWord = vm.answerRewriteWord.trim();
            vm.answerRewriteWord = vm.answerRewriteWord.toLowerCase();

            var root = '';

            root = vm.currentCard.question.trim();
            root = vm.currentCard.question.toLowerCase();

            if(vm.answerRewriteWord.trim() == root){

                vm.nextCard();
            } else {

                vm.wrong = vm.wrong + 1;

                if(getRndInteger(1,4) == 1){
                    sai.load();
                    sai.play();
                }else if(getRndInteger(1,4) == 2){
                    ngao.load();
                    ngao.play();
                }else if(getRndInteger(1,4) == 3){
                    stupid.load();
                    stupid.play();
                }else {
                    stupid.load();
                    stupid.play();
                }
            }

        };

        vm.typeAnswerRewriteWord = function () {
            if(vm.endGame == true){
                return;
            }

            if(event.keyCode == 13){
                vm.answerRewriteWord = vm.answerRewriteWord.trim();
                vm.answerRewriteWord = vm.answerRewriteWord.toLowerCase();

                var root = '';

                root = vm.currentCard.question.trim();
                root = vm.currentCard.question.toLowerCase();

                if(vm.answerRewriteWord.trim() == root){
                    vm.nextCard();
                } else {
                    vm.wrong = vm.wrong + 1;

                    if(getRndInteger(1,4) == 1){
                        sai.load();
                        sai.play();
                    }else if(getRndInteger(1,4) == 2){
                        ngao.load();
                        ngao.play();
                    }else if(getRndInteger(1,4) == 3){
                        stupid.load();
                        stupid.play();
                    }else {
                        stupid.load();
                        stupid.play();
                    }
                }
            }

        };

        vm.printFormsNumber = 1;

        vm.printForms = function (number) {
            vm.printFormsNumber = number;
            vm.questions1 = [];
            vm.questions2 = [];
            angular.forEach(vm.questions, function(value, key) {
                vm.questions1.push(value);
                vm.questions2.push(value);
            });

            shuffleArray1(vm.questions1);
            shuffleArray2(vm.questions2);

        };

        vm.print = function () {
            window.print();
        };

        $scope.deleteObject = function (id) {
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
                        vm.getPageFlashCard();
                    }, function failure() {
                        toastr.error('Có lỗi xảy ra khi xóa bản ghi.', 'Lỗi');
                    });
                }
            }, function () {
            });
        };

        vm.chooseUsers = function () {

            vm.searchDto.userId = vm.selectedUser.id;
            vm.searchTopicDto.userId = vm.selectedUser.id;
            vm.getTopics();
        };

        var fifteenSec = document.getElementById("15s");
        var tenSec = document.getElementById("10s");
        vm.fifteenSeconds = function () {
            fifteenSec.load();
            fifteenSec.play();
        };

        vm.tenSeconds = function () {
            tenSec.load();
            tenSec.play();
        };

        vm.loadAudio = function () {
            tenSec.load();
            fifteenSec.load();
        };

        $(document).keydown(function (event) {
            if (event.keyCode == 123) {
                return false;
            } else if (event.ctrlKey && event.shiftKey && event.keyCode == 73) {
                return false;
            }
        });

        vm.testResult = {};
        vm.setUpTestResult = function () {

            vm.testResult = {};

            vm.testResult.user = vm.currentUser;
            vm.testResult.testTakerPerformance = '';

            if(vm.mode.id == 5){
                vm.testResult.totalWord = vm.totalCard;
            }

            vm.isSaveTestResult = false;
        };
        vm.setUpTestResult();

        vm.tempWrong = '';
        vm.savingTestResult = false;

        vm.saveTestResult = function () {
            if (vm.savingTestResult === true) {
                return;
            }

            if (vm.mode.id == 5 && vm.isSaveTestResult === true) {
                return;
            }

            if (vm.isDirectAssignedDailyListening && vm.assignmentLaunch.verified !== true) {
                toastr.error('Chưa xác nhận được bài nghe được giao. Vui lòng tải lại trang.'); return;
            }
            vm.savingTestResult = true;

            vm.tempWrong = vm.testResult.testTakerPerformance;

            var isFillingGapMode = vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 12 || vm.mode.id == 15;
            var isDailyVocabMode = vm.mode.id == 5;

            if (isFillingGapMode) {
                if (vm.mode.id == 8) {
                    persistDailyListeningDraft(false, true);
                    vm.dailyListeningAttemptKey = vm.dailyListeningAttemptKey || createDailyListeningAttemptKey();
                    vm.testResult.clientAttemptKey = vm.dailyListeningAttemptKey;
                }
                vm.testResult.testType = 3;
                vm.testResult.testName = vm.currentCard.question;
                vm.testResult.testTime = "GAPS " + vm.percentage + "%";
                vm.testResult.resultStatus = (vm.isStandaloneDailyListening || (vm.currentCard || {}).testFormat === 'DAILY_LISTENING' ? Number(vm.percentage) >= 90 : Number(vm.percentage) > 85) ? 'SUCCESS' : 'FAILED';
                vm.testResult.sourceQuestionId = vm.currentCard && vm.currentCard.id
                    ? vm.currentCard.id
                    : null;
                vm.testResult.assignmentTaskId = vm.assignmentLaunch.taskId || null;
            } else if (isDailyVocabMode) {
                vm.testResult.testType = 1;
                vm.testResult.testName = vm.title.substring(0, 50);

                vm.testResult.testTime =
                    vm.totalCard.toString() + ' WORD(s)|' +
                    vm.score1.toString() + 'pt' +
                    '|INCORRECT: ' + vm.wrongPlayer1.toString() +
                    '|TIME: ' + vm.dailyVocabCounter + '/' + vm.dailyVocabDuration;

                vm.testResult.numberOfWords = vm.totalCard - vm.wrongPlayer1;
                vm.testResult.totalWord = vm.totalCard;
            }

            var assignedListeningPayload = vm.mode.id == 8 && vm.assignmentLaunch.taskId ?
                (vm.dailyListeningPendingResult || angular.copy(vm.testResult)) : null;
            if (assignedListeningPayload && !isCurrentAssignedListeningAttempt(assignedListeningPayload)) {
                vm.savingTestResult = false; vm.isSaveTestResult = false;
                vm.dailyListeningDraftStatus = 'error';
                vm.dailyListeningDraftMessage = 'Bản lưu đang chờ không khớp với bài được giao. Bản nháp vẫn được giữ; hãy mở lại đúng bài từ trang chủ.';
                toastr.error(vm.dailyListeningDraftMessage, 'Thông báo'); return;
            }
            if (assignedListeningPayload) {
                vm.dailyListeningPendingResult = angular.copy(assignedListeningPayload);
                persistDailyListeningDraft(false, true);
            }
            blockUI.start();

            service.saveTestResult(assignedListeningPayload || vm.testResult).then(function (data1) {
                blockUI.stop();
                if (assignedListeningPayload && !isCurrentAssignedListeningAttempt(assignedListeningPayload)) { return; }
                if (assignedListeningPayload && !assignedListeningAcknowledged(data1, assignedListeningPayload)) {
                    vm.isSaveTestResult = false; persistDailyListeningDraft(false, true);
                    vm.dailyListeningDraftStatus = 'error';
                    vm.dailyListeningDraftMessage = 'Chưa nhận được xác nhận lưu đúng bài được giao. Bản nháp vẫn được giữ để bạn thử lại.';
                    toastr.error(vm.dailyListeningDraftMessage, 'Thông báo'); return;
                }

                if (data1.messageCode == 1) {
                    toastr.error('Sai quá nhiều => chưa đạt', 'Thông báo');
                } else {
                    toastr.info('Lưu thành công', 'Thông báo');
                }

                if (isFillingGapMode) {
                    vm.testResult.id = data1.id;
                    vm.finishFillingGaps = "Finished";
                    vm.isSaveTestResult = true;
                    if (vm.mode.id == 8 && data1 && Number(data1.id) > 0) {
                        clearCurrentDailyListeningDraft();
                        vm.dailyListeningDraftStatus = 'submitted';
                        vm.dailyListeningDraftMessage = 'Kết quả đã được lưu trên hệ thống.';
                    }
                    return;
                }

                if (isDailyVocabMode) {
                    vm.testResult.id = data1.id;
                    vm.finishDailyVocab = data1.messageCode == 1 ? "Not Passed" : "Finished";
                    vm.isSaveTestResult = true;
                    return;
                }

                vm.setUpTestResult();

            }, function () {
                blockUI.stop();
                if (assignedListeningPayload && !isCurrentAssignedListeningAttempt(assignedListeningPayload)) { return; }
                if (vm.mode.id == 8) {
                    vm.isSaveTestResult = false;
                    persistDailyListeningDraft(false, true);
                    vm.dailyListeningDraftStatus = 'error';
                    vm.dailyListeningDraftMessage = 'Chưa gửi được kết quả. Bản nháp vẫn được giữ để bạn thử lại.';
                    toastr.error(vm.dailyListeningDraftMessage, 'Thông báo');
                } else {
                    toastr.error('Có lỗi xảy ra.', 'Thông báo');
                }

            }).finally(function () {
                vm.savingTestResult = false;
            });
        };

        vm.resetDailyVocabSaveState = function () {
            vm.isSaveTestResult = false;
            vm.savingTestResult = false;
            vm.finishDailyVocab = "Unfinished";

            vm.tempWrong = '';

            if (vm.testResult) {
                vm.testResult.id = null;
                vm.testResult.testTakerPerformance = '';
            }
        };

        vm.resetDailyVocabRun = function () {
            // Reset riêng DAILY VOCAB: về 900 và chưa cho hiện/chọn đáp án.
            vm.resetDailyVocabTimer();

            vm.isSaveTestResult = false;
            vm.savingTestResult = false;
            vm.finishDailyVocab = "Unfinished";

            vm.endGame = true;
            vm.endGamePlayer1 = true;
            vm.endGamePlayer2 = true;

            vm.currentPosition = 0;
            vm.currentPosition1 = 0;

            vm.score1 = 0;
            vm.score2 = 0;
            vm.streakPlayer1 = 0;
            vm.streakPlayer2 = 0;
            vm.wrongPlayer1 = 0;
            vm.wrongPlayer2 = 0;

            vm.tempWrong = '';
            if (vm.testResult) {
                vm.testResult.testTakerPerformance = '';
            }

            vm.showStart = true;
            vm.showWrong = false;
            vm.showCorrect = false;

            vm.dailyVocabRunning = false;
            vm.dailyVocabAnswersEnabled = false;
        };

        // ===============================
// FILLING GAPS AUDIO / YOUTUBE
// Mode 8 + Mode 11
// Link lấy từ: vm.currentCard.pronounce
// Nếu là YouTube => hiện video YouTube
// Nếu không phải YouTube => dùng thẻ audio như cũ
// ===============================

        vm.fillingGapQuestion = '';

        // ===============================
// FILLING GAPS AUDIO / YOUTUBE
// Mode 8 + Mode 11
// ===============================

        var mainAudio = null;

        var youtubeGapPlayer = null;
        var youtubeGapPlayerReady = false;
        var youtubeGapLoadToken = 0;
        var youtubeGapApiCallbacks = [];
        var youtubeGapApiLoading = false;
        var youtubeGapPendingAction = null;

        vm.playbackValue = vm.playbackValue || 1.0;
        vm.volumeValue = vm.volumeValue || 1.0;

        vm.isYoutubeAudio = false;
        vm.youtubeVideoId = null;
        vm.youtubeStartSeconds = 0;

        var dailyListeningDraftSaveTimer = null;
        var dailyListeningDraftHeartbeatTimer = null;
        var dailyListeningDraftsLoaded = false;
        vm.dailyListeningDraftAvailable = null;
        vm.dailyListeningDraftRestored = false;
        vm.dailyListeningDraftStatus = 'idle';
        vm.dailyListeningDraftMessage = '';
        vm.dailyListeningAttemptKey = null; vm.dailyListeningPendingResult = null;
        vm.dailyListeningDraftStarted = false;

        function isCurrentAssignedListeningAttempt(payload) {
            return !$scope.$$destroyed && vm.mode && vm.mode.id == 8
                && String(vm.assignmentLaunch.taskId || '') === String(payload.assignmentTaskId || '')
                && String((vm.currentCard || {}).id || '') === String(payload.sourceQuestionId || '')
                && vm.dailyListeningAttemptKey === payload.clientAttemptKey;
        }
        function assignedListeningAcknowledged(result, payload) {
            return !!(result && Number(result.id) > 0 && result.user
                && String(result.user.id) === String((payload.user || {}).id) && Number(result.testType) === 3
                && String(result.assignmentTaskId || '') === String(payload.assignmentTaskId || '')
                && String(result.sourceQuestionId || '') === String(payload.sourceQuestionId || '')
                && result.clientAttemptKey === payload.clientAttemptKey);
        }

        function isDailyListeningMode() {
            return vm.mode && vm.mode.id == 8;
        }

        function dailyListeningDraftPrefix() {
            return 'daily-listening-progress:v1:' + String(vm.currentUser && vm.currentUser.id || '') + ':';
        }

        function dailyListeningDraftKey(questionId, taskId) {
            var assignmentTaskId = arguments.length > 1 ? taskId : vm.assignmentLaunch.taskId;
            return dailyListeningDraftPrefix() + String(questionId) + (assignmentTaskId ? ':task:' + assignmentTaskId : '');
        }
        function dailyListeningDraftMatchesContext(draft) {
            if (String(draft.assignmentTaskId || '') !== String(vm.assignmentLaunch.taskId || '')) { return false; }
            var sourceId = vm.isStandaloneDailyListening ? vm.standaloneDailyListeningId : vm.assignmentLaunch.sourceQuestionId;
            return sourceId == null || String(draft.card.id) === String(sourceId);
        }

        function saveDailyListeningLearningDraft(key, draft, manual) {
            service.saveLearningDraft({
                draftKey: key,
                draftType: 'DAILY_LISTENING',
                title: (draft.card && draft.card.question) || 'Daily Listening',
                payload: JSON.stringify(draft),
                savedAt: Number(draft.updatedAt) || Date.now()
            }).then(function () {
                vm.dailyListeningDraftStatus = 'saved';
                vm.dailyListeningDraftMessage = (manual ? 'Đã lưu bài đang làm lúc ' : 'Đã tự động lưu lúc ')
                    + new Date(draft.updatedAt).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'});
            }, function () {
                vm.dailyListeningDraftStatus = 'error';
                vm.dailyListeningDraftMessage = 'Chưa đồng bộ được bản nháp lên database. Hệ thống sẽ thử lại.';
            });
        }

        function deleteDailyListeningLearningDraft(key) {
            if (key) { service.deleteLearningDraft(key).catch(angular.noop); }
        }

        function loadDailyListeningLearningDrafts() {
            if (!vm.currentUser || !vm.currentUser.id) { return null; }
            var prefix = dailyListeningDraftPrefix();
            return service.getLearningDrafts().then(function (items) {
                angular.forEach(items || [], function (item) {
                    if (!item || item.draftType !== 'DAILY_LISTENING' || !item.draftKey
                            || item.draftKey.indexOf(prefix) !== 0 || !item.payload) { return; }
                    try {
                        var serverDraft = JSON.parse(item.payload);
                        var localDraft = null;
                        try { localDraft = JSON.parse(window.localStorage.getItem(item.draftKey)); } catch (ignoreLocalRead) {}
                        if (!localDraft || Number(item.savedAt) >= Number(localDraft.updatedAt || 0)) {
                            window.localStorage.setItem(item.draftKey, item.payload);
                        }
                    } catch (ignoreServerDraft) {}
                });
            }, angular.noop);
        }

        function createDailyListeningAttemptKey() {
            var bytes = new Uint8Array(16);
            var crypto = window.crypto || window.msCrypto;

            if (crypto && crypto.getRandomValues) {
                crypto.getRandomValues(bytes);
            } else {
                for (var i = 0; i < bytes.length; i++) {
                    bytes[i] = Math.floor(Math.random() * 256);
                }
            }

            return Array.prototype.map.call(bytes, function (value) {
                return ('0' + value.toString(16)).slice(-2);
            }).join('');
        }

        function isValidDailyListeningDraft(draft, ignoreContext) {
            return !!(draft && draft.version === 1 && draft.modeId === 8
                && String(draft.ownerId) === String(vm.currentUser && vm.currentUser.id)
                && draft.card && draft.card.id != null && draft.card.motherTongue
                && typeof draft.fillingGapQuestion === 'string'
                && draft.gapAnswers && typeof draft.gapAnswers === 'object'
                && /^[a-f0-9]{32}$/.test(draft.clientAttemptKey || '')
                && Number(draft.updatedAt) > 0 && (ignoreContext === true || dailyListeningDraftMatchesContext(draft)));
        }

        function findLatestDailyListeningDraft(questionId) {
            var prefix = dailyListeningDraftPrefix();
            var targetId = vm.isStandaloneDailyListening ? vm.standaloneDailyListeningId : questionId;
            var latest = null;
            var staleKeys = [];

            try {
                for (var i = 0; i < window.localStorage.length; i++) {
                    var key = window.localStorage.key(i);
                    if (!key || key.indexOf(prefix) !== 0) { continue; }
                    if (targetId != null && key !== dailyListeningDraftKey(targetId)
                            && key !== dailyListeningDraftPrefix() + String(targetId)) { continue; }

                    var draft = null;
                    try { draft = JSON.parse(window.localStorage.getItem(key)); } catch (ignore) {}
                    if (!isValidDailyListeningDraft(draft, true)) {
                        staleKeys.push(key);
                    } else if (!dailyListeningDraftMatchesContext(draft)) { continue; }
                    else if (!latest || Number(draft.updatedAt) > Number(latest.updatedAt)) {
                        latest = draft;
                    }
                }
                angular.forEach(staleKeys, function (key) {
                    window.localStorage.removeItem(key);
                    deleteDailyListeningLearningDraft(key);
                });
            } catch (ignore) {
                vm.dailyListeningDraftStatus = 'error';
                vm.dailyListeningDraftMessage = 'Trình duyệt không đọc được bản nháp.';
            }

            return latest;
        }

        vm.refreshDailyListeningDraft = function () {
            vm.dailyListeningDraftAvailable = findLatestDailyListeningDraft();
            return vm.dailyListeningDraftAvailable;
        };

        function getDailyListeningAudioTime() {
            if (vm.isYoutubeAudio && youtubeGapPlayerReady && youtubeGapPlayer
                    && typeof youtubeGapPlayer.getCurrentTime === 'function') {
                try { return Math.max(0, Number(youtubeGapPlayer.getCurrentTime()) || 0); } catch (ignore) {}
            }

            var audio = getMainAudio();
            return audio ? Math.max(0, Number(audio.currentTime) || 0) : 0;
        }

        function syncDailyListeningValuesFromInputs() {
            vm.gapValues = vm.gapValues || {};
            angular.forEach(vm.gapAnswers || {}, function (answer, index) {
                var input = document.getElementById('gap-number-' + index);
                if (input) { vm.gapValues[index] = input.value || ''; }
            });
        }

        function hasDailyListeningProgress() {
            var hasValue = false;
            angular.forEach(vm.gapValues || {}, function (value) {
                if (value != null && String(value).trim()) { hasValue = true; }
            });
            return hasValue;
        }

        function currentDailyListeningCardSnapshot() {
            var card = vm.currentCard || {};
            return {
                id: card.id,
                question: card.question || '',
                motherTongue: card.motherTongue || '',
                pronounceUk: card.pronounceUk, pronounceUs: card.pronounceUs,
                pronounce: card.pronounce || '',
                testFormat: card.testFormat || null,
                questionType: angular.copy(card.questionType || null),
                status: card.status,
                questionTopics: angular.copy(card.questionTopics || [])
            };
        }

        function persistDailyListeningDraft(manual, force) {
            if (vm.assignmentLaunch.taskId && vm.isSaveTestResult === true && Number((vm.testResult || {}).id) > 0
                    && !vm.dailyListeningPendingResult) { return false; }
            if (!isDailyListeningMode() || !vm.currentCard || vm.currentCard.id == null
                    || !vm.fillingGapQuestion || !Object.keys(vm.gapAnswers || {}).length) {
                if (manual) { toastr.warning('Chưa có bài Daily Listening để lưu.'); }
                return false;
            }

            syncDailyListeningValuesFromInputs();
            if (!force && !hasDailyListeningProgress() && !vm.dailyListeningDraftRestored) { return false; }
            vm.dailyListeningAttemptKey = vm.dailyListeningAttemptKey || createDailyListeningAttemptKey();

            var draft = {
                version: 1,
                modeId: 8,
                ownerId: vm.currentUser.id,
                updatedAt: Date.now(),
                clientAttemptKey: vm.dailyListeningAttemptKey,
                pendingResult: vm.assignmentLaunch.taskId ? angular.copy(vm.dailyListeningPendingResult || null) : null,
                dailyListeningId: vm.isStandaloneDailyListening ? vm.standaloneDailyListeningId : null,
                assignmentTaskId: vm.assignmentLaunch.taskId || null,
                assignmentTopicId: vm.assignmentLaunch.topicId || null,
                assignmentCategoryId: vm.assignmentLaunch.categoryId || null,
                assignmentSourceQuestionId: vm.assignmentLaunch.sourceQuestionId || null,
                card: currentDailyListeningCardSnapshot(),
                fillingGapQuestion: vm.fillingGapQuestion,
                gapAnswers: angular.copy(vm.gapAnswers || {}),
                gapValues: angular.copy(vm.gapValues || {}),
                gapCorrectMap: angular.copy(vm.gapCorrectMap || {}),
                currentGapAnswers: angular.copy(vm.currentGapAnswers || []),
                gapRatePercent: Number(vm.gapRatePercent) || 35,
                percentage: Number(vm.percentage) || 0,
                numberOfGaps: Number(vm.numberOfGaps) || 0,
                audioTime: getDailyListeningAudioTime(),
                playbackValue: Number(vm.playbackValue) || 1,
                volumeValue: Number(vm.volumeValue),
                showGapTitleTable: vm.showGapTitleTable !== false
            };

            if (!isFinite(draft.volumeValue)) { draft.volumeValue = 1; }

            saveDailyListeningLearningDraft(dailyListeningDraftKey(draft.card.id), draft, manual === true);
            try {
                window.localStorage.setItem(dailyListeningDraftKey(draft.card.id), JSON.stringify(draft));
                if (vm.dailyListeningDraftAvailable && vm.dailyListeningDraftAvailable.card
                        && String(vm.dailyListeningDraftAvailable.card.id) === String(draft.card.id)) {
                    vm.dailyListeningDraftAvailable = null;
                }
                vm.dailyListeningDraftStarted = true;
                vm.dailyListeningDraftStatus = 'saved';
                vm.dailyListeningDraftMessage = (manual ? 'Đã lưu bài đang làm lúc ' : 'Đã tự động lưu lúc ')
                    + new Date(draft.updatedAt).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'});
                if (manual) { toastr.success('Đã gửi bản nháp Daily Listening lên database.'); }
                return true;
            } catch (ignore) {
                vm.dailyListeningDraftStatus = 'error';
                vm.dailyListeningDraftMessage = 'Không lưu được bản nháp trên trình duyệt này.';
                if (manual) { toastr.error(vm.dailyListeningDraftMessage); }
                return false;
            }
        }

        vm.saveDailyListeningDraft = function () {
            persistDailyListeningDraft(true, true);
        };

        function scheduleDailyListeningDraftSave() {
            if (!isDailyListeningMode()) { return; }
            if (dailyListeningDraftSaveTimer) { $timeout.cancel(dailyListeningDraftSaveTimer); }
            vm.dailyListeningDraftStatus = 'saving';
            vm.dailyListeningDraftMessage = 'Đang lưu bản nháp...';
            dailyListeningDraftSaveTimer = $timeout(function () {
                dailyListeningDraftSaveTimer = null;
                persistDailyListeningDraft(false, false);
            }, 450);
        }

        function removeDailyListeningDraft(draft) {
            if (!draft || !draft.card || draft.card.id == null) { return; }
            var keys = [dailyListeningDraftKey(draft.card.id, draft.assignmentTaskId || null)];
            if (draft.assignmentTaskId) { keys.push(dailyListeningDraftPrefix() + String(draft.card.id)); }
            angular.forEach(keys, function (key, index) {
                if (draft.assignmentTaskId) {
                    var stored = null;
                    try { stored = JSON.parse(window.localStorage.getItem(key)); } catch (ignoreRead) {}
                    if (stored && (String(stored.ownerId) !== String(vm.currentUser.id)
                            || String(stored.assignmentTaskId || '') !== String(draft.assignmentTaskId)
                            || String((stored.card || {}).id) !== String(draft.card.id)
                            || stored.clientAttemptKey !== draft.clientAttemptKey)) { return; }
                    // An unscoped key belongs to this old draft only when its stored identity proves it.
                    if (index > 0 && !stored) { return; }
                }
                try { window.localStorage.removeItem(key); } catch (ignore) {}
                deleteDailyListeningLearningDraft(key);
            });
        }

        function clearCurrentDailyListeningDraft() {
            var questionId = vm.currentCard && vm.currentCard.id;
            if (questionId != null) {
                removeDailyListeningDraft({card: {id: questionId}, assignmentTaskId: vm.assignmentLaunch.taskId || null,
                    clientAttemptKey: vm.dailyListeningAttemptKey});
            }
            vm.dailyListeningDraftAvailable = findLatestDailyListeningDraft();
            vm.dailyListeningDraftRestored = false;
            vm.dailyListeningAttemptKey = null; vm.dailyListeningPendingResult = null;
            vm.dailyListeningDraftStarted = false;
        }

        vm.discardDailyListeningDraft = function () {
            var draft = vm.dailyListeningDraftAvailable;
            if (!draft) { return; }
            if (!window.confirm('Làm lại từ đầu? Bản nháp Daily Listening này sẽ bị xóa.')) { return; }

            var wasCurrent = vm.currentCard && draft.card && String(vm.currentCard.id) === String(draft.card.id);
            removeDailyListeningDraft(draft);
            vm.dailyListeningDraftAvailable = findLatestDailyListeningDraft();
            vm.dailyListeningDraftRestored = false;
            vm.dailyListeningAttemptKey = null; vm.dailyListeningPendingResult = null;
            vm.dailyListeningDraftStarted = false;
            vm.dailyListeningDraftStatus = 'idle';
            vm.dailyListeningDraftMessage = '';

            if (wasCurrent && vm.currentCard && vm.currentCard.motherTongue) {
                vm.resetFillingGapsRun();
                vm.fillingGapQuestion = processFillingGapsByMode(vm.currentCard.motherTongue, false, true);
                vm.setUpTestResult();
                vm.setUpAudio();
            }
            toastr.info('Đã xóa bản nháp. Bạn có thể làm lại từ đầu.');
        };

        function restoreDailyListeningAudioPosition(seconds) {
            seconds = Math.max(0, Number(seconds) || 0);
            if (!seconds) { return; }
            var seekRevision = dailyListeningSeekRevision;

            $timeout(function () {
                if (seekRevision !== dailyListeningSeekRevision || $scope.$$destroyed) { return; }
                if (vm.isYoutubeAudio) {
                    runYoutubeAction(function (player) {
                        if (seekRevision !== dailyListeningSeekRevision) { return; }
                        try { player.seekTo(seconds, true); } catch (ignore) {}
                    });
                    return;
                }

                var audio = getMainAudio();
                if (!audio) { return; }
                var applyTime = function () {
                    if (seekRevision !== dailyListeningSeekRevision || $scope.$$destroyed) { return; }
                    try { audio.currentTime = Math.min(seconds, isFinite(audio.duration) ? audio.duration : seconds); }
                    catch (ignore) {}
                };
                if (audio.readyState >= 1) { applyTime(); }
                else { audio.addEventListener('loadedmetadata', applyTime, {once: true}); }
            }, 250);
        }

        vm.resumeDailyListeningDraft = function () {
            var draft = vm.dailyListeningDraftAvailable || findLatestDailyListeningDraft();
            if (!isValidDailyListeningDraft(draft)) {
                vm.dailyListeningDraftAvailable = null;
                toastr.warning('Bản nháp không còn hợp lệ.');
                return;
            }

            var card = null;
            angular.forEach(vm.questions || [], function (item) {
                if (item && String(item.id) === String(draft.card.id)) { card = item; }
            });
            if (card && String(card.motherTongue || '') !== String(draft.card.motherTongue || '')) {
                removeDailyListeningDraft(draft);
                vm.dailyListeningDraftAvailable = findLatestDailyListeningDraft();
                toastr.warning('Nội dung bài nghe đã được thay đổi nên không thể dùng bản nháp cũ.');
                return;
            }
            card = card || angular.copy(draft.card);

            vm.mode = {id: 8, name: 'FILLING GAPS'};
            if (draft.assignmentTaskId) {
                vm.assignmentLaunch.taskId = draft.assignmentTaskId;
                vm.assignmentLaunch.topicId = draft.assignmentTopicId || null;
                vm.assignmentLaunch.categoryId = draft.assignmentCategoryId || null;
                vm.assignmentLaunch.sourceQuestionId = draft.assignmentSourceQuestionId || draft.card.id;
            }
            vm.currentCard = card;
            var existingIndex = -1;
            angular.forEach(vm.questions || [], function (item, index) {
                if (item && String(item.id) === String(card.id)) { existingIndex = index; }
            });
            if (existingIndex < 0) {
                vm.questions = [card];
                vm.allGapQuestions = angular.copy(vm.questions);
                existingIndex = 0;
            }
            vm.currentPosition = existingIndex;
            vm.totalCard = vm.questions.length;
            vm.resetFillingGapsRun();
            vm.gapRatePercent = draft.gapRatePercent;
            vm.fillingGapQuestion = draft.fillingGapQuestion;
            vm.gapAnswers = angular.copy(draft.gapAnswers || {});
            vm.gapValues = angular.copy(draft.gapValues || {});
            vm.gapCorrectMap = angular.copy(draft.gapCorrectMap || {});
            vm.currentGapAnswers = angular.copy(draft.currentGapAnswers || []);
            vm.numberOfGaps = Number(draft.numberOfGaps) || Object.keys(vm.gapAnswers).length;
            vm.percentage = Number(draft.percentage) || 0;
            vm.playbackValue = Number(draft.playbackValue) || 1;
            vm.volumeValue = isFinite(Number(draft.volumeValue)) ? Number(draft.volumeValue) : 1;
            vm.showGapTitleTable = !vm.isStandaloneDailyListening && draft.showGapTitleTable !== false;
            vm.dailyListeningAttemptKey = draft.clientAttemptKey;
            vm.dailyListeningPendingResult = draft.assignmentTaskId && draft.pendingResult ? angular.copy(draft.pendingResult) : null;
            vm.dailyListeningDraftRestored = true;
            vm.dailyListeningDraftStarted = true;
            vm.dailyListeningDraftAvailable = null;
            vm.dailyListeningDraftStatus = 'restored';
            vm.dailyListeningDraftMessage = 'Đã khôi phục bài đang làm.';
            vm.setUpTestResult();
            vm.testResult.clientAttemptKey = vm.dailyListeningAttemptKey;

            vm.setUpTable();
            vm.bsTableControl.options.sidePagination = 'client';
            vm.bsTableControl.options.data = vm.questions;
            vm.bsTableControl.options.totalRows = vm.questions.length;
            vm.setUpAudio();
            restoreDailyListeningAudioPosition(draft.audioTime);

            $timeout(function () {
                angular.forEach(vm.gapAnswers || {}, function (answer, index) {
                    syncGapInputState(index, answer);
                });
            }, 100);
            toastr.success('Đã tiếp tục đúng bài Daily Listening đang làm dở.');
        };

        function dailyListeningDraftHeartbeat() {
            if (isDailyListeningMode() && (vm.dailyListeningDraftStarted || hasDailyListeningProgress())) {
                persistDailyListeningDraft(false, false);
            }
            dailyListeningDraftHeartbeatTimer = $timeout(dailyListeningDraftHeartbeat, 5000);
        }

        function persistDailyListeningOnHide() {
            if (document.visibilityState === 'hidden') { persistDailyListeningDraft(false, false); }
        }

        function persistDailyListeningBeforeUnload() {
            persistDailyListeningDraft(false, false);
        }

        function resumeDailyListeningFromDashboard() {
            if (!dailyListeningDraftsLoaded) { return; }
            // Loading the lesson after restoring a draft would replace its saved gaps and answers.
            var sourceId = vm.isStandaloneDailyListening ? vm.standaloneDailyListeningId : vm.assignmentLaunch.sourceQuestionId;
            if (sourceId && (vm.isStandaloneDailyListening || vm.assignmentLaunch.topicId) && (vm.standaloneListeningLoading || !vm.currentCard
                    || String(vm.currentCard.id) !== String(sourceId))) { return; }
            try {
                var dashboardListeningResumeKey = 'daily-listening-dashboard-resume:v1:'
                    + String(vm.currentUser && vm.currentUser.id || '');
                var requestedId = window.sessionStorage.getItem(dashboardListeningResumeKey);
                if (!requestedId) { return; }
                var draft = findLatestDailyListeningDraft(sourceId || (requestedId === '1' ? null : requestedId));
                if (requestedId && draft && (requestedId === '1' || requestedId === String(draft.card.id))) {
                    window.sessionStorage.removeItem(dashboardListeningResumeKey);
                    vm.dailyListeningDraftAvailable = draft;
                    $timeout(function () { vm.resumeDailyListeningDraft(); }, 0);
                }
            } catch (ignoreDashboardListeningResumeError) {}
        }
        function initializeDailyListeningDrafts() {
            dailyListeningDraftsLoaded = true;
            vm.refreshDailyListeningDraft();
            resumeDailyListeningFromDashboard();
        }
        var dailyListeningLearningDraftsReady = loadDailyListeningLearningDrafts();
        if (dailyListeningLearningDraftsReady && angular.isFunction(dailyListeningLearningDraftsReady.finally)) {
            dailyListeningLearningDraftsReady.finally(initializeDailyListeningDrafts);
        } else {
            initializeDailyListeningDrafts();
        }
        dailyListeningDraftHeartbeatTimer = $timeout(dailyListeningDraftHeartbeat, 5000);
        document.addEventListener('visibilitychange', persistDailyListeningOnHide, false);
        window.addEventListener('beforeunload', persistDailyListeningBeforeUnload, false);

        $scope.$on('$destroy', function () {
            if (dailyListeningDraftSaveTimer) { $timeout.cancel(dailyListeningDraftSaveTimer); }
            if (dailyListeningDraftHeartbeatTimer) { $timeout.cancel(dailyListeningDraftHeartbeatTimer); }
            document.removeEventListener('visibilitychange', persistDailyListeningOnHide, false);
            window.removeEventListener('beforeunload', persistDailyListeningBeforeUnload, false);
        });

        function getMainAudio() {
            if (!mainAudio) {
                mainAudio = document.getElementById('main-audio');
            }

            return mainAudio;
        }

        function getYoutubeVideoId(url) {
            if (!url) {
                return null;
            }

            var text = String(url).trim();

            var match = text.match(/(?:youtube\.com\/watch\?.*v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/|youtube\.com\/v\/)([a-zA-Z0-9_-]{11})/);

            if (match && match[1]) {
                return match[1];
            }

            match = text.match(/[?&]v=([a-zA-Z0-9_-]{11})/);

            if (match && match[1]) {
                return match[1];
            }

            return null;
        }
        function parseYoutubeTimeToSeconds(value) {
            if (!value) {
                return 0;
            }

            value = decodeURIComponent(String(value)).trim().toLowerCase();

            // Dạng: t=412 hoặc start=412
            if (/^\d+$/.test(value)) {
                return parseInt(value, 10) || 0;
            }

            // Dạng: t=6m52s, t=1h2m3s
            var total = 0;

            var hourMatch = value.match(/(\d+)h/);
            var minuteMatch = value.match(/(\d+)m/);
            var secondMatch = value.match(/(\d+)s/);

            if (hourMatch) {
                total += parseInt(hourMatch[1], 10) * 3600;
            }

            if (minuteMatch) {
                total += parseInt(minuteMatch[1], 10) * 60;
            }

            if (secondMatch) {
                total += parseInt(secondMatch[1], 10);
            }

            return total || 0;
        }

        function getYoutubeStartSeconds(url) {
            if (!url) {
                return 0;
            }

            var text = String(url).trim();

            // Hỗ trợ: ?t=412, &t=412, ?start=412, &start=412
            var match = text.match(/[?&#](?:t|start)=([^&#]+)/i);

            if (match && match[1]) {
                return parseYoutubeTimeToSeconds(match[1]);
            }

            return 0;
        }

        function flushYoutubeApiCallbacks() {
            youtubeGapApiLoading = false;

            while (youtubeGapApiCallbacks.length > 0) {
                var cb = youtubeGapApiCallbacks.shift();

                if (typeof cb === 'function') {
                    cb();
                }
            }
        }

        function loadYoutubeIframeApi(callback) {
            if (window.YT && window.YT.Player) {
                callback();
                return;
            }

            youtubeGapApiCallbacks.push(callback);

            if (!youtubeGapApiLoading && !document.getElementById('youtube-iframe-api-script')) {
                youtubeGapApiLoading = true;

                var oldReady = window.onYouTubeIframeAPIReady;

                window.onYouTubeIframeAPIReady = function () {
                    if (typeof oldReady === 'function') {
                        oldReady();
                    }

                    flushYoutubeApiCallbacks();
                };

                var tag = document.createElement('script');
                tag.id = 'youtube-iframe-api-script';
                tag.src = 'https://www.youtube.com/iframe_api';

                var firstScriptTag = document.getElementsByTagName('script')[0];
                firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
            }

            var waited = 0;
            var checkTimer = setInterval(function () {
                waited += 100;

                if (window.YT && window.YT.Player) {
                    clearInterval(checkTimer);
                    flushYoutubeApiCallbacks();
                }

                if (waited >= 10000) {
                    clearInterval(checkTimer);
                    // console.log('YouTube API chưa sẵn sàng sau 10s');
                }
            }, 100);
        }

        function getYoutubeWrap() {
            return document.querySelector('.youtube-gap-left .gap-youtube-player-wrap') ||
                document.querySelector('.gap-youtube-player-wrap');
        }

        function waitForYoutubeWrap(callback, attempt) {
            attempt = attempt || 0;

            var wrap = getYoutubeWrap();

            if (wrap) {
                callback(wrap);
                return;
            }

            if (attempt >= 50) {
                // console.log('Không tìm thấy .gap-youtube-player-wrap');
                return;
            }

            $timeout(function () {
                waitForYoutubeWrap(callback, attempt + 1);
            }, 100);
        }

        function rebuildYoutubePlayerHost(wrap) {
            wrap.innerHTML = '';

            var div = document.createElement('div');
            div.id = 'youtube-gap-player';

            wrap.appendChild(div);

            return div;
        }

        function destroyYoutubePlayer() {
            youtubeGapPlayerReady = false;

            if (youtubeGapPlayer && youtubeGapPlayer.destroy) {
                try {
                    youtubeGapPlayer.destroy();
                } catch (e) {
                    // console.log('Destroy YouTube player error:', e);
                }
            }

            youtubeGapPlayer = null;
        }

        function applyNormalAudioSettings() {
            var audio = getMainAudio();

            if (!audio) {
                return;
            }

            audio.playbackRate = vm.playbackValue;
            audio.volume = vm.volumeValue;
        }

        function applyYoutubeSettings() {
            if (!youtubeGapPlayer || !youtubeGapPlayerReady) {
                return;
            }

            try {
                if (youtubeGapPlayer.setVolume) {
                    youtubeGapPlayer.setVolume(Math.round(vm.volumeValue * 100));
                }

                if (youtubeGapPlayer.setPlaybackRate) {
                    youtubeGapPlayer.setPlaybackRate(vm.playbackValue);
                }
            } catch (e) {
                // console.log('Apply YouTube settings error:', e);
            }
        }

        function stopNormalAudio() {
            var audio = getMainAudio();

            if (!audio) {
                return;
            }

            try {
                audio.pause();
                audio.removeAttribute('src');
                audio.load();
            } catch (e) {
                // console.log(e);
            }
        }

        function stopYoutubeAudio() {
            if (youtubeGapPlayer && youtubeGapPlayer.pauseVideo) {
                try {
                    youtubeGapPlayer.pauseVideo();
                } catch (e) {
                    // console.log(e);
                }
            }
        }

        function loadYoutubeVideo(videoId, startSeconds) {
            if (!videoId) {
                return;
            }

            var token = ++youtubeGapLoadToken;

            // console.log('LOAD YOUTUBE VIDEO:', videoId);

            loadYoutubeIframeApi(function () {
                waitForYoutubeWrap(function (wrap) {
                    if (token !== youtubeGapLoadToken) {
                        return;
                    }

                    destroyYoutubePlayer();

                    var hostDiv = rebuildYoutubePlayerHost(wrap);

                    youtubeGapPlayerReady = false;

                    youtubeGapPlayer = new YT.Player(hostDiv.id, {
                        width: '100%',
                        height: '100%',
                        videoId: videoId,
                        host: 'https://www.youtube.com',
                        playerVars: {
                            playsinline: 1,
                            controls: 1,
                            rel: 0,
                            modestbranding: 1,
                            enablejsapi: 1,
                            start: startSeconds || 0,
                            origin: window.location.protocol + '//' + window.location.host
                        },
                        events: {
                            onReady: function (event) {
                                if (token !== youtubeGapLoadToken) {
                                    return;
                                }

                                youtubeGapPlayer = event.target;
                                youtubeGapPlayerReady = true;

                                window.youtubeGapPlayerDebug = event.target;

                                // console.log('YOUTUBE PLAYER READY:', {
                                //     videoId: videoId,
                                //     player: event.target
                                // });

                                applyYoutubeSettings();

                                if (startSeconds && startSeconds > 0) {
                                    try {
                                        event.target.seekTo(startSeconds, true);
                                    } catch (e) {
                                        // console.log('Seek start error:', e);
                                    }
                                }

                                if (typeof youtubeGapPendingAction === 'function') {
                                    var pending = youtubeGapPendingAction;
                                    youtubeGapPendingAction = null;
                                    pending();
                                }
                            },
                            onStateChange: function (event) {
                                if (!$scope.$$destroyed) { $scope.$evalAsync(function () { vm.gapAudioPlaying = event.data === 1 || event.data === 3; }); }
                                // console.log('YOUTUBE STATE:', event.data);

                                if (window.YT &&
                                    YT.PlayerState &&
                                    event.data === YT.PlayerState.ENDED) {
                                    event.target.seekTo(0, true);
                                }
                            },
                            onError: function (event) {
                                // console.log('YOUTUBE ERROR:', event.data);
                            }
                        }
                    });
                });
            });
        }

        function runYoutubeAction(action) {
            if (!vm.isYoutubeAudio) {
                return;
            }

            if (youtubeGapPlayerReady &&
                youtubeGapPlayer &&
                typeof youtubeGapPlayer.getCurrentTime === 'function' &&
                typeof youtubeGapPlayer.seekTo === 'function') {
                action(youtubeGapPlayer);
                return;
            }

            // console.log('YouTube player chưa ready, lưu action lại');

            youtubeGapPendingAction = function () {
                if (youtubeGapPlayerReady && youtubeGapPlayer) {
                    action(youtubeGapPlayer);
                }
            };

            if (vm.youtubeVideoId) {
                loadYoutubeVideo(vm.youtubeVideoId, vm.youtubeStartSeconds);
            }
        }

        function seekYoutubeBy(deltaSeconds) {
            runYoutubeAction(function (player) {
                var currentTime = 0;
                var duration = 0;
                var state = null;

                try {
                    currentTime = Number(player.getCurrentTime()) || 0;
                } catch (e) {
                    currentTime = 0;
                }

                try {
                    duration = Number(player.getDuration()) || 0;
                } catch (e) {
                    duration = 0;
                }

                try {
                    state = player.getPlayerState();
                } catch (e) {
                    state = null;
                }

                var newTime = currentTime + deltaSeconds;

                if (newTime < 0) {
                    newTime = 0;
                }

                if (duration && isFinite(duration) && newTime > duration) {
                    newTime = duration;
                }

                // console.log('YOUTUBE SEEK:', {
                //     currentTime: currentTime,
                //     newTime: newTime,
                //     duration: duration,
                //     state: state,
                //     deltaSeconds: deltaSeconds
                // });

                try {
                    player.seekTo(newTime, true);

                    $timeout(function () {
                        try {
                            var afterSeek = Number(player.getCurrentTime()) || 0;

                            // console.log('YOUTUBE AFTER SEEK:', {
                            //     afterSeek: afterSeek,
                            //     expected: newTime
                            // });

                            if (Math.abs(afterSeek - newTime) > 1.5) {
                                player.seekTo(newTime, true);
                            }
                        } catch (retryError) {
                            // console.log('YouTube seek retry error:', retryError);
                        }
                    }, 300);

                } catch (err) {
                    // console.log('YouTube seek error:', err);
                }
            });
        }

        var gapAudioStateElement = null;
        function syncGapAudioPlaying() {
            if (!$scope.$$destroyed && gapAudioStateElement) {
                $scope.$evalAsync(function () { vm.gapAudioPlaying = !!gapAudioStateElement && !gapAudioStateElement.paused && !gapAudioStateElement.ended; });
            }
        }
        function unbindGapAudioState() {
            if (gapAudioStateElement) {
                ['play', 'pause', 'ended', 'emptied'].forEach(function (name) { gapAudioStateElement.removeEventListener(name, syncGapAudioPlaying); });
                gapAudioStateElement = null;
            }
        }
        $scope.$on('$destroy', unbindGapAudioState);
        vm.setUpAudio = function () {
            vm.gapAudioPlaying = false;
            dailyListeningSeekRevision++;
            clearDailyListeningSeekWait();
            unbindGapAudioState();
            mainAudio = document.getElementById('main-audio');

            var mediaUrl = '';

            if (vm.currentCard && vm.currentCard.pronounce) {
                mediaUrl = String(vm.currentCard.pronounce).trim();
            }

            vm.youtubeVideoId = getYoutubeVideoId(mediaUrl);
            vm.youtubeStartSeconds = getYoutubeStartSeconds(mediaUrl);
            vm.isYoutubeAudio = !!vm.youtubeVideoId;

            // console.log('SETUP AUDIO:', {
            //     mediaUrl: mediaUrl,
            //     isYoutubeAudio: vm.isYoutubeAudio,
            //     youtubeVideoId: vm.youtubeVideoId
            // });

            if (vm.isYoutubeAudio) {
                stopNormalAudio();

                $timeout(function () {
                    loadYoutubeVideo(vm.youtubeVideoId, vm.youtubeStartSeconds);
                }, 150);

                return;
            }

            stopYoutubeAudio();
            destroyYoutubePlayer();

            $timeout(function () {
                var audio = getMainAudio();

                if (!audio) {
                    return;
                }

                audio.src = mediaUrl;
                audio.load();
                audio.loop = true;
                gapAudioStateElement = audio;
                ['play', 'pause', 'ended', 'emptied'].forEach(function (name) { audio.addEventListener(name, syncGapAudioPlaying); });

                applyNormalAudioSettings();
            }, 0);
        };

        var lastToggleYoutubeTime = 0;

        vm.togglePauseAudio = function (e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();

                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }
            }

            // console.log('CLICK PAUSE/PLAY:', {
            //     isYoutubeAudio: vm.isYoutubeAudio,
            //     youtubeVideoId: vm.youtubeVideoId
            // });

            if (vm.isYoutubeAudio) {
                var now = Date.now();

                if (now - lastToggleYoutubeTime < 300) {
                    return;
                }

                lastToggleYoutubeTime = now;

                runYoutubeAction(function (player) {
                    try {
                        var state = player.getPlayerState ? player.getPlayerState() : null;
                        var ytState = window.YT && YT.PlayerState ? YT.PlayerState : {
                            PLAYING: 1,
                            BUFFERING: 3
                        };

                        // console.log('YOUTUBE TOGGLE:', {
                        //     state: state
                        // });

                        if (state === ytState.PLAYING || state === ytState.BUFFERING) {
                            player.pauseVideo();
                        } else {
                            player.playVideo();
                        }
                    } catch (err) {
                        // console.log('Không điều khiển được YouTube pause/play:', err);
                    }
                });

                return;
            }

            var audio = getMainAudio();

            if (!audio) {
                return;
            }

            if (audio.paused) {
                var playPromise = audio.play();

                if (playPromise && playPromise.catch) {
                    playPromise.catch(function (err) {
                        // console.log('Audio play error:', err);
                    });
                }
            } else {
                audio.pause();
            }
        };

        var dailyListeningSeekWait = null;
        var dailyListeningSeekRevision = 0;
        function clearDailyListeningSeekWait() {
            if (dailyListeningSeekWait) {
                dailyListeningSeekWait.audio.removeEventListener('loadedmetadata', dailyListeningSeekWait.apply);
                dailyListeningSeekWait = null;
            }
        }
        $scope.$on('$destroy', clearDailyListeningSeekWait);

        vm.seekDailyListeningTo = function (seconds) {
            seconds = Number(seconds);
            if (!isFinite(seconds) || seconds < 0) { return; }
            dailyListeningSeekRevision++;
            function boundedTime(duration) { return isFinite(duration) && duration > 0 ? Math.min(seconds, duration) : seconds; }
            clearDailyListeningSeekWait();
            if (vm.isYoutubeAudio) {
                runYoutubeAction(function (player) {
                    player.seekTo(boundedTime(Number(player.getDuration())), true);
                    player.playVideo();
                    scheduleDailyListeningDraftSave();
                });
                return;
            }
            var audio = getMainAudio();
            if (!audio) { return; }
            function applyTime() {
                clearDailyListeningSeekWait();
                audio.currentTime = boundedTime(audio.duration);
                scheduleDailyListeningDraftSave();
            }
            if (audio.readyState >= 1) { applyTime(); }
            else {
                dailyListeningSeekWait = {audio: audio, apply: applyTime};
                audio.addEventListener('loadedmetadata', applyTime);
            }
            var playing = audio.play();
            if (playing && playing.catch) { playing.catch(angular.noop); }
        };

        vm.backwardAudio = function (e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();

                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }
            }

            // console.log('CLICK BACK:', {
            //     isYoutubeAudio: vm.isYoutubeAudio,
            //     youtubeVideoId: vm.youtubeVideoId
            // });

            var timeValue = 3;

            if (vm.isYoutubeAudio) {
                seekYoutubeBy(-timeValue);
                return;
            }

            var audio = getMainAudio();

            if (!audio) {
                return;
            }

            audio.currentTime = Math.max(0, (audio.currentTime || 0) - timeValue);
        };

        vm.forwardAudio = function (e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();

                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }
            }

            // console.log('CLICK FORWARD:', {
            //     isYoutubeAudio: vm.isYoutubeAudio,
            //     youtubeVideoId: vm.youtubeVideoId
            // });

            var timeValue = 3;

            if (vm.isYoutubeAudio) {
                seekYoutubeBy(timeValue);
                return;
            }

            var audio = getMainAudio();

            if (!audio) {
                return;
            }

            var duration = isFinite(audio.duration) ? audio.duration : (audio.currentTime || 0) + timeValue;

            audio.currentTime = Math.min(duration, (audio.currentTime || 0) + timeValue);
        };

        vm.increaseSpeed = function () {
            if (vm.playbackValue >= 4) {
                return;
            }

            vm.playbackValue = Math.round((vm.playbackValue + 0.1) * 10) / 10;

            if (vm.isYoutubeAudio) {
                applyYoutubeSettings();
                return;
            }

            applyNormalAudioSettings();
        };

        vm.decreaseSpeed = function () {
            if (vm.playbackValue <= 0.6) {
                return;
            }

            vm.playbackValue = Math.round((vm.playbackValue - 0.1) * 10) / 10;

            if (vm.isYoutubeAudio) {
                applyYoutubeSettings();
                return;
            }

            applyNormalAudioSettings();
        };

        vm.increaseVolume = function () {
            if (vm.volumeValue >= 1) {
                return;
            }

            vm.volumeValue = Math.round((vm.volumeValue + 0.05) * 100) / 100;

            if (vm.volumeValue > 1) {
                vm.volumeValue = 1;
            }

            if (vm.isYoutubeAudio) {
                applyYoutubeSettings();
                return;
            }

            applyNormalAudioSettings();
        };

        vm.decreaseVolume = function () {
            if (vm.volumeValue <= 0) {
                return;
            }

            vm.volumeValue = Math.round((vm.volumeValue - 0.05) * 100) / 100;

            if (vm.volumeValue < 0) {
                vm.volumeValue = 0;
            }

            if (vm.isYoutubeAudio) {
                applyYoutubeSettings();
                return;
            }

            applyNormalAudioSettings();
        };

        vm.backForthAudio = function (e) {
            e = e || window.event;

            var keyCode = e.which || e.keyCode;

            if (keyCode === 37) {
                vm.backwardAudio(e);
            }

            if (keyCode === 39) {
                vm.forwardAudio(e);
            }
        };

        vm.pauseAudio = function (e) {
            e = e || window.event;

            var keyCode = e.which || e.keyCode;

            if (keyCode === 32) {
                vm.togglePauseAudio(e);
            }
        };

        vm.onGapAudioShortcut = function (e) {
            e = e || window.event;

            if (!(vm.mode && vm.mode.id == 8)) {
                return;
            }

            var key = e.key || '';
            var code = e.code || '';
            var keyCode = e.which || e.keyCode;

            var isBackward =
                key === 'ArrowLeft' ||
                code === 'ArrowLeft' ||
                keyCode === 37 ||
                key === '<' ||
                (e.shiftKey && keyCode === 188) ||
                (e.shiftKey && code === 'Comma');

            var isForward =
                key === 'ArrowRight' ||
                code === 'ArrowRight' ||
                keyCode === 39 ||
                key === '>' ||
                (e.shiftKey && keyCode === 190) ||
                (e.shiftKey && code === 'Period');

            var isSpace =
                key === ' ' ||
                key === 'Spacebar' ||
                code === 'Space' ||
                keyCode === 32;

            if (!isBackward && !isForward && !isSpace) {
                return;
            }

            // Quan trọng:
            // Chặn input nhận phím này, nếu không:
            // - ArrowLeft/ArrowRight sẽ chỉ di chuyển con trỏ trong input
            // - Space sẽ chỉ nhập dấu cách trong input
            e.preventDefault();
            e.stopPropagation();

            if (e.stopImmediatePropagation) {
                e.stopImmediatePropagation();
            }

            if (isBackward) {
                vm.backwardAudio(e);
                return;
            }

            if (isForward) {
                vm.forwardAudio(e);
                return;
            }

            if (isSpace) {
                vm.togglePauseAudio(e);
            }
        };

        function handleGapAudioShortcutKeydown(e) {
            // Mode 11 không dùng audio shortcut nữa.
            // Để Space cho input xử lý nhảy sang gap tiếp theo.
            if (!(vm.mode && vm.mode.id == 8)) {
                return;
            }

            vm.onGapAudioShortcut(e);

            if (!$scope.$$phase) {
                $scope.$applyAsync();
            }
        }

// Bắt trên window, capture = true
// Như vậy kể cả focus đang ở input thì vẫn bắt được trước input
        window.addEventListener('keydown', handleGapAudioShortcutKeydown, true);

        $scope.$on('$destroy', function () {
            window.removeEventListener('keydown', handleGapAudioShortcutKeydown, true);
        });

        function toLowerCaseNonAccentVietnamese(str) {
            str = str.toLowerCase();
            str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
            str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
            str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
            str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
            str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
            str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
            str = str.replace(/đ/g, "d");
            str = str.replace(/ð/g, "d");

            str = str.replace(/\u0300|\u0301|\u0303|\u0309|\u0323/g, "");
            str = str.replace(/\u02C6|\u0306|\u031B/g, "");
            return str;
        }

        function toNonAccentVietnamese(str) {
            str = str.replace(/A|Á|À|Ã|Ạ|Â|Ấ|Ầ|Ẫ|Ậ|Ă|Ắ|Ằ|Ẵ|Ặ/g, "A");
            str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
            str = str.replace(/E|É|È|Ẽ|Ẹ|Ê|Ế|Ề|Ễ|Ệ/, "E");
            str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
            str = str.replace(/I|Í|Ì|Ĩ|Ị/g, "I");
            str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
            str = str.replace(/O|Ó|Ò|Õ|Ọ|Ô|Ố|Ồ|Ỗ|Ộ|Ơ|Ớ|Ờ|Ỡ|Ợ/g, "O");
            str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
            str = str.replace(/U|Ú|Ù|Ũ|Ụ|Ư|Ứ|Ừ|Ữ|Ự/g, "U");
            str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
            str = str.replace(/Y|Ý|Ỳ|Ỹ|Ỵ/g, "Y");
            str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
            str = str.replace(/Đ/g, "D");
            str = str.replace(/đ/g, "d");
            str = str.replace(/ð/g, "d");

            str = str.replace(/\u0300|\u0301|\u0303|\u0309|\u0323/g, "");
            str = str.replace(/\u02C6|\u0306|\u031B/g, "");
            return str;
        }

        vm.exactAnswer = false;
        function processText(text) {
            var regex = /(<([^>]+)>)/ig
                , body = text
                , answer = body.replace(regex, "");

            if (vm.exactAnswer === false) {

                answer = toLowerCaseNonAccentVietnamese(answer);
                answer = toNonAccentVietnamese(answer);
                answer = (answer.replace(/[`~!@#$%^&£*()_|+\-=?;:'"“”‘’,.<>\{\}\[\]\\\/]/gi, '')).replace(/  +/g, ' '); //special characters
                // answer = answer.toLowerCase();
                answer = answer.trim();

                answer = answer.replace(/  +/g, ' ');//redundant spaces

                answer = answer.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); //deaccent
                answer = stringToSlug(answer);
            }else{
                answer = (answer.replace(/[`~!@#$%^&£*()_|+\-=?;:'"“”‘’,.<>\{\}\[\]\\\/]/gi, '')).replace(/  +/g, ' '); //special characters
                answer = answer.toLowerCase();
                answer = answer.trim();

                answer = answer.replace(/  +/g, ' ');//redundant spaces
            }

            return answer;
        }

        function stringToSlug(str) {
            // remove accents
            var from = "àáãảạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệđùúủũụưừứửữựòóỏõọôồốổỗộơờớởỡợìíỉĩịäëïîöüûñçýỳỹỵỷ",
                to = "aaaaaaaaaaaaaaaaaeeeeeeeeeeeduuuuuuuuuuuoooooooooooooooooiiiiiaeiiouuncyyyyy";
            for (var i = 0, l = from.length; i < l; i++) {
                str = str.replace(RegExp(from[i], "gi"), to[i]);
            }

            str = str.toLowerCase()
                .trim()
                .replace(/[^a-z0-9\-]/g, ' ')
                .replace(/-+/g, ' ');

            return str;
        }

        function findMistakes(a, b) {
            var result = {};
            var textRight = '';
            var textFalse = '';
            var x = a.split(" ");
            var y = b.split(" ");

            for (var i = 0; i < x.length; i++) {
                if (x[i] === y[i]) {
                    textRight = textRight + " " + x[i];
                } else {
                    textFalse = textRight + " " + y[i];
                    textRight = textRight + " " + x[i];
                    break;
                }
            }

            result.textRight = textRight.trim();
            result.textFalse = textFalse.trim();
            // console.log(result);
            return result;
        }

        vm.result = {};
        vm.clickAnswer = function () {
            var a = processText(vm.currentCard.question);
            var b = processText(vm.currentCard.answer);
            // console.log(a);
            // console.log(b);

            if(a === b){
                toastr.success('Yesss !!!');
            }else {
                vm.result = findMistakes(a,b);
                toastr.error('Wrong !!!');
            }
        };

        //filling gaps
        function getRndInteger(min, max) {
            return Math.floor(Math.random() * (max - min) ) + min;
        }

        function isStrictlyNumber(value) {
            return typeof value === 'number';
        }

        function isFirstLetterCapital(str) {
            // console.log(Number(str));

            if (str.length === 0) {
                return false; // Handle empty strings
            }
            const firstLetter = str.charAt(0);

            return firstLetter === firstLetter.toUpperCase();
        }

        function checkIfDateOrNumber(str) {
            str = processText(str);
            if(!Number.isNaN(Number(str)) && angular.isNumber(Number(str))){
                // console.log(str);
                return true;
            }

            if(str.toLowerCase() === 'monday' || str.toLowerCase() === 'mondays'
                || str.toLowerCase() === 'tuesday' || str.toLowerCase() === 'tuesdays'
                || str.toLowerCase() === 'wednesday' || str.toLowerCase() === 'wednesdays'
                || str.toLowerCase() === 'thursday' || str.toLowerCase() === 'thursdays'
                || str.toLowerCase() === 'friday' || str.toLowerCase() === 'fridays'
                || str.toLowerCase() === 'saturday' || str.toLowerCase() === 'saturdays'
                || str.toLowerCase() === 'sunday' || str.toLowerCase() === 'sundays'
                || str.toLowerCase() === 'january'
                || str.toLowerCase() === 'february'
                || str.toLowerCase() === 'march'
                || str.toLowerCase() === 'april'
                || str.toLowerCase() === 'may'
                || str.toLowerCase() === 'june'
                || str.toLowerCase() === 'july'
                || str.toLowerCase() === 'august'
                || str.toLowerCase() === 'september'
                || str.toLowerCase() === 'october'
                || str.toLowerCase() === 'november'
                || str.toLowerCase() === 'december'){
                // console.log(str);
                return true;
            }
            return false;
        }

        function checkHaveAllLetterIsNormal(str) {
            if (!str || str.trim().length === 0) {
                return 2;
            }

            // Nếu có bất kỳ ký tự nào không phải chữ hoặc số thì trả về 2
            if (/[^a-zA-Z0-9À-ỹĐđ]/.test(str)) {
                return 2;
            }

            return 1;
        }

        function processFillingGaps(text) {
            if (!text) {
                vm.numberOfGaps = 0;
                vm.currentGapAnswers = [];
                vm.gapAnswers = {};
                vm.gapValues = {};
                vm.gapCorrectMap = {};
                return '';
            }

            function escapeForNgString(str) {
                return String(str || '')
                    .replace(/\\/g, '\\\\')
                    .replace(/'/g, "\\'");
            }

            function startsWithLetter(word) {
                return /^[A-Za-zÀ-ỹĂăÂâĐđÊêÔôƠơƯư]/.test(word);
            }
            function escapeTranscriptHtml(str) {
                return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            }

            function startsWithUppercaseLetter(word) {
                return /^[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ]/.test(word);
            }

            function isSingleUppercaseLetter(word) {
                return /^[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ]$/.test(word);
            }

            function isSingleDigit(word) {
                return /^[0-9]$/.test(word);
            }

            // Reset sạch data gap cũ trước khi tạo bộ gap mới
            vm.numberOfGaps = 0;
            vm.currentGapAnswers = [];
            vm.gapAnswers = {};
            vm.gapValues = {};
            vm.gapCorrectMap = {};

            var preserveLayout = vm.isStandaloneDailyListening || (vm.currentCard || {}).testFormat === 'DAILY_LISTENING';
            var source = preserveLayout ? listening.transcriptText(text) : String(text);
            var x = preserveLayout ? (source.match(/\S+/g) || []) : source.split(' ');
            var spacing = preserveLayout ? source.split(/\S+/g) : null;
            var processedText = '';
            var indexGap = 0;
            var gapRate = vm.getGapRate ? vm.getGapRate() : 0.35;

            for (var i = 0; i < x.length; i++) {
                if (preserveLayout) { processedText += spacing[i]; }
                var originalWord = x[i];
                var trimmedWord = (originalWord || '').trim();

                if (!trimmedWord) {
                    processedText += ' ';
                    continue;
                }

                var shouldMakeGap = false;

                if (!startsWithLetter(trimmedWord) && !/^[0-9]/.test(trimmedWord)) {
                    shouldMakeGap = false;
                }

                else if (isSingleUppercaseLetter(trimmedWord)) {
                    shouldMakeGap = true;
                }

                else if (isSingleDigit(trimmedWord)) {
                    shouldMakeGap = true;
                }

                else if (vm.mode.id == 8 && startsWithUppercaseLetter(trimmedWord)) {
                    shouldMakeGap = false;
                }

                else if (typeof checkIfDateOrNumber === 'function' && checkIfDateOrNumber(trimmedWord)) {
                    shouldMakeGap = true;
                }

                else {
                    if (trimmedWord.length > 1 && Math.random() < gapRate) {
                        shouldMakeGap = true;
                    }
                }

                if (shouldMakeGap) {
                    var gapWord = originalWord;
                    var gapWordEscaped = escapeForNgString(gapWord);
                    if (preserveLayout) { gapWordEscaped = escapeTranscriptHtml(gapWordEscaped); }

                    vm.gapAnswers[i] = gapWord;
                    vm.gapCorrectMap[i] = false;

                    vm.currentGapAnswers.push({
                        index: i,
                        answer: gapWord,
                        value: '',
                        result: false,
                        correct: false,
                        isCorrect: false,
                        isRight: false
                    });

                    indexGap++;

                    var input =
                        '<span class="gap-inline-wrap">' +
                        '<input autocomplete="off" ' +
                        'oncompositionstart="this.dataset.composing=\'1\'" ' +
                        'oncompositionend="this.dataset.composing=\'0\'; angular.element(this).triggerHandler(\'change\')" ' +
                        'ng-model="vm.gapValues[' + i + ']" ' +
                        'ng-keydown="vm.onGapKeydown($event,' + x.length + ',' + i + ',\'' + gapWordEscaped + '\')" ' +
                        'ng-change="vm.onGapInputChange(' + x.length + ',' + i + ',vm.currentCard.motherTongue,\'' + gapWordEscaped + '\')" ' +
                        'ng-keyup="vm.onGapKeyup($event,' + x.length + ',' + i + ',vm.currentCard.motherTongue,\'' + gapWordEscaped + '\')" ' +
                        'class="input-underline-only gap-inline-input" ' +
                        'type="text" ' +
                        'id="gap-number-' + i + '"' +
                        '/>' +
                        '<i class="fa fa-volume-up gap-inline-speaker" ' +
                        'ng-click="sayIt(\'' + gapWordEscaped + '\')"></i>' +
                        '</span>';

                    processedText += (preserveLayout ? '' : ' ') + input;
                } else {
                    processedText += preserveLayout ? '<span ng-non-bindable>' + escapeTranscriptHtml(originalWord) + '</span>' : ' ' + originalWord;
                }
            }

            vm.numberOfGaps = vm.currentGapAnswers.length;
            vm.percentage = 0;

            if (vm.testResult) {
                vm.testResult.testTime = 'GAPS 0%';
            }

            if (preserveLayout) { processedText += spacing[x.length]; }
            return preserveLayout ? processedText : processedText.trim();
        }

        function processFillingGapsVni2(text, forceShowAnswer, shouldRegenerate) {
            if (!text) {
                vm.numberOfGaps = 0;
                vm.currentGapAnswers = [];
                vm.currentGapBlocks = null;
                vm.gapAnswers = {};
                vm.gapValues = {};
                vm.gapCorrectMap = {};
                return '';
            }

            function escapeForNgString(str) {
                return String(str || '')
                    .replace(/\\/g, '\\\\')
                    .replace(/'/g, "\\'");
            }

            function escapeHtml(str) {
                return String(str || '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');
            }

            function startsWithLetter(word) {
                return /^[A-Za-zÀ-ỹĂăÂâĐđÊêÔôƠơƯư]/.test(word || '');
            }

            function shuffle(arr) {
                var result = arr.slice();

                for (var i = result.length - 1; i > 0; i--) {
                    var j = Math.floor(Math.random() * (i + 1));
                    var temp = result[i];
                    result[i] = result[j];
                    result[j] = temp;
                }

                return result;
            }

            function isGoodGapWord(word) {
                var trimmedWord = (word || '').trim();

                if (!trimmedWord) {
                    return false;
                }

                // Mode 15: chỉ những token bắt đầu bằng chữ mới được đưa vào gap.
                // Số, ngày tháng, mã có số, hoặc ký hiệu sẽ được giữ nguyên.
                if (!startsWithLetter(trimmedWord)) {
                    return false;
                }

                var clean = processTextByMode(trimmedWord);

                if (!clean) {
                    return false;
                }

                // Sau khi bỏ dấu câu, token vẫn phải có chữ.
                if (!/[A-Za-zÀ-ỹĂăÂâĐđÊêÔôƠơƯư]/.test(clean)) {
                    return false;
                }

                // Không cho token có số đi vào gap, ví dụ: 2024, 3D, B2, A1.
                if (/[0-9]/.test(clean)) {
                    return false;
                }

                if (checkHaveAllLetterIsNormal(clean) == 2) {
                    return false;
                }

                return true;
            }

            function canTakeBlock(start, len, selected, words) {
                if (start < 0 || start + len > words.length) {
                    return false;
                }

                for (var i = start; i < start + len; i++) {
                    if (selected[i] || !isGoodGapWord(words[i])) {
                        return false;
                    }
                }

                return true;
            }

            function getSafeVni2MaxWordsPerGap() {
                var maxWordsPerGap = vm.getVni2MaxWordsPerGap ? vm.getVni2MaxWordsPerGap() : 4;

                maxWordsPerGap = parseInt(maxWordsPerGap, 10);

                if (isNaN(maxWordsPerGap) || maxWordsPerGap < 2) {
                    maxWordsPerGap = 2;
                }

                return maxWordsPerGap;
            }

            function buildBlocksFromSelectedWords(words, selected, maxWordsPerGap) {
                var blocks = [];
                var i = 0;

                while (i < words.length) {
                    if (!selected[i]) {
                        i++;
                        continue;
                    }

                    var start = i;
                    var answerWords = [];

                    while (i < words.length && selected[i] && answerWords.length < maxWordsPerGap) {
                        answerWords.push(words[i]);
                        i++;
                    }

                    blocks.push({
                        start: start,
                        end: i - 1,
                        answer: answerWords.join(' ')
                    });
                }

                return blocks;
            }

            function buildAllWordsAsBlocks(words, maxWordsPerGap) {
                var selected = {};

                for (var i = 0; i < words.length; i++) {
                    if (isGoodGapWord(words[i])) {
                        selected[i] = true;
                    }
                }

                return buildBlocksFromSelectedWords(words, selected, maxWordsPerGap);
            }

            function buildVni2Blocks(words) {
                var maxWordsPerGap = getSafeVni2MaxWordsPerGap();
                var gapRate = vm.getGapRate ? vm.getGapRate() : 0.35;

                if (isNaN(gapRate)) {
                    gapRate = 0.35;
                }

                if (gapRate < 0.3) {
                    gapRate = 0.3;
                }

                if (gapRate > 1) {
                    gapRate = 1;
                }

                if (!words.length) {
                    return [];
                }

                // 100%: toàn bộ câu trở thành input, chia block theo Max từ / gap.
                if (gapRate >= 1) {
                    return buildAllWordsAsBlocks(words, maxWordsPerGap);
                }

                var selected = {};
                var goodIndexes = [];

                for (var i = 0; i < words.length; i++) {
                    if (isGoodGapWord(words[i])) {
                        goodIndexes.push(i);
                    }
                }

                if (!goodIndexes.length) {
                    return [];
                }

                var targetHiddenWords = Math.round(goodIndexes.length * gapRate);

                // 30% là mức ít gap nhất, nhưng vẫn tạo ít nhất 1 input nếu có từ hợp lệ.
                targetHiddenWords = Math.max(1, targetHiddenWords);
                targetHiddenWords = Math.min(targetHiddenWords, goodIndexes.length);

                var hiddenWordCount = 0;
                var starts = shuffle(goodIndexes);

                for (var s = 0; s < starts.length && hiddenWordCount < targetHiddenWords; s++) {
                    var start = starts[s];

                    if (selected[start]) {
                        continue;
                    }

                    var remaining = targetHiddenWords - hiddenWordCount;
                    var maxLenForThisBlock = Math.min(maxWordsPerGap, remaining, words.length - start);
                    var chosenLen = 0;

                    // Ưu tiên block dài nhất có thể để 30% thật sự ít gap hơn.
                    for (var len = maxLenForThisBlock; len >= 1; len--) {
                        if (canTakeBlock(start, len, selected, words)) {
                            chosenLen = len;
                            break;
                        }
                    }

                    if (chosenLen <= 0) {
                        continue;
                    }

                    for (var k = start; k < start + chosenLen; k++) {
                        selected[k] = true;
                    }

                    hiddenWordCount += chosenLen;
                }

                // Nếu vì random mà chưa đủ số từ cần ẩn, lấp thêm từng từ hợp lệ còn trống.
                if (hiddenWordCount < targetHiddenWords) {
                    for (var g = 0; g < goodIndexes.length && hiddenWordCount < targetHiddenWords; g++) {
                        var index = goodIndexes[g];

                        if (!selected[index]) {
                            selected[index] = true;
                            hiddenWordCount++;
                        }
                    }
                }

                return buildBlocksFromSelectedWords(words, selected, maxWordsPerGap);
            }

            var words = String(text).split(/\s+/).filter(Boolean);
            var processedText = '';

            if (
                shouldRegenerate === true ||
                !angular.isArray(vm.currentGapBlocks)
            ) {
                vm.currentGapBlocks = buildVni2Blocks(words);
            }

            // Reset sạch data gap cũ trước khi render lại từ cache block hiện tại.
            vm.numberOfGaps = 0;
            vm.currentGapAnswers = [];
            vm.gapAnswers = {};
            vm.gapValues = {};
            vm.gapCorrectMap = {};

            var blocks = vm.currentGapBlocks || [];
            var startMap = {};
            var hiddenMap = {};

            angular.forEach(blocks, function (block) {
                startMap[block.start] = block;

                for (var i = block.start; i <= block.end; i++) {
                    hiddenMap[i] = true;
                }

                vm.gapAnswers[block.start] = block.answer;
                vm.gapCorrectMap[block.start] = false;

                vm.currentGapAnswers.push({
                    index: block.start,
                    answer: block.answer,
                    value: '',
                    result: false,
                    correct: false,
                    isCorrect: false,
                    isRight: false
                });
            });

            for (var i = 0; i < words.length; i++) {
                if (startMap[i]) {
                    var block = startMap[i];
                    var answer = block.answer;
                    var answerEscaped = escapeForNgString(answer);
                    var inputWidth = Math.max(170, Math.min(520, answer.length * 15));

                    if (forceShowAnswer === true) {
                        processedText += ' <span class="gaps3-answer-chip">' + escapeHtml(answer) + '</span>';
                    } else {
                        processedText +=
                            ' <span class="gap-inline-wrap gap-inline-wrap-phrase">' +
                            '<input autocomplete="off" ' +
                            'oncompositionstart="this.dataset.composing=\'1\'" ' +
                            'oncompositionend="this.dataset.composing=\'0\'; angular.element(this).triggerHandler(\'change\')" ' +
                            'ng-model="vm.gapValues[' + block.start + ']" ' +
                            'ng-keydown="vm.onGapKeydown($event,' + words.length + ',' + block.start + ',\'' + answerEscaped + '\')" ' +
                            'ng-change="vm.onGapInputChange(' + words.length + ',' + block.start + ',vm.currentCard.motherTongue,\'' + answerEscaped + '\')" ' +
                            'ng-keyup="vm.onGapKeyup($event,' + words.length + ',' + block.start + ',vm.currentCard.motherTongue,\'' + answerEscaped + '\')" ' +
                            'class="input-underline-only gap-inline-input gap-inline-input-phrase" ' +
                            'type="text" ' +
                            'style="width: ' + inputWidth + 'px" ' +
                            'id="gap-number-' + block.start + '"' +
                            '/>' +
                            '<i class="fa fa-volume-up gap-inline-speaker" ' +
                            'ng-click="sayIt(\'' + answerEscaped + '\')"></i>' +
                            '</span>';
                    }

                    continue;
                }

                if (hiddenMap[i]) {
                    continue;
                }

                processedText += ' ' + words[i];
            }

            vm.numberOfGaps = vm.currentGapAnswers.length;
            vm.percentage = 0;

            if (vm.testResult) {
                vm.testResult.testTime = 'GAPS 0%';
            }

            return processedText.trim();
        }

        function getMainAudio() {
            if (!mainAudio) {
                mainAudio = document.getElementById('main-audio');
            }
            return mainAudio;
        }

        function updateCurrentGapAnswerState(index, typedValue, isCorrect) {
            angular.forEach(vm.currentGapAnswers || [], function (item) {
                if (String(item.index) === String(index)) {
                    item.value = typedValue || '';
                    item.result = isCorrect;
                    item.correct = isCorrect;
                    item.isCorrect = isCorrect;
                    item.isRight = isCorrect;
                }
            });
        }

        vm.tryAutoSaveFillingGaps = function () {
            if (!(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12)) {
                return;
            }

            if (vm.isSaveTestResult === true) {
                return;
            }

            var answers = vm.gapAnswers || {};
            var keys = Object.keys(answers);

            if (!keys.length) {
                vm.percentage = 0;
                vm.numberOfGaps = 0;

                if (vm.testResult) {
                    vm.testResult.testTime = 'GAPS 0%';
                }

                return;
            }

            var correctCount = 0;
            var allFilled = true;
            var allCorrect = true;

            angular.forEach(keys, function (key) {
                var typed = vm.gapValues ? vm.gapValues[key] : '';

                if (typed == null || String(typed).trim().length <= 0) {
                    allFilled = false;
                    allCorrect = false;

                    vm.gapCorrectMap[key] = false;
                    updateCurrentGapAnswerState(key, typed, false);

                    return;
                }

                var typedNormalized = normalizeGapAutoNext(typed);
                var answerNormalized = normalizeGapAutoNext(answers[key]);

                var correct = typedNormalized === answerNormalized;

                vm.gapCorrectMap[key] = correct;
                updateCurrentGapAnswerState(key, typed, correct);

                if (correct) {
                    correctCount++;
                } else {
                    allCorrect = false;
                }
            });

            vm.numberOfGaps = keys.length;

            vm.percentage = vm.numberOfGaps > 0
                ? Math.round((correctCount / vm.numberOfGaps) * 10000) / 100
                : 0;

            if (vm.testResult) {
                vm.testResult.testTime = 'GAPS ' + vm.percentage + '%';
            }

            if ((allFilled && allCorrect) || ((vm.isStandaloneDailyListening || (vm.currentCard || {}).testFormat === 'DAILY_LISTENING') && correctCount / keys.length >= 0.9)) {
                vm.isSaveTestResult = true;
                vm.saveTestResult();
            }
        };

        // vm.togglePauseAudio = function () {
        //     var audio = getMainAudio();
        //     if (!audio) return;
        //
        //     if (audio.paused) {
        //         audio.play();
        //     } else {
        //         audio.pause();
        //     }
        // };
        //
        // vm.backwardAudio = function () {
        //     var audio = getMainAudio();
        //     if (!audio) return;
        //
        //     var timeValue = 3;
        //     audio.currentTime = Math.max(0, (audio.currentTime || 0) - timeValue);
        // };
        //
        // vm.forwardAudio = function () {
        //     var audio = getMainAudio();
        //     if (!audio) return;
        //
        //     var timeValue = 3;
        //     var duration = isFinite(audio.duration) ? audio.duration : audio.currentTime + timeValue;
        //
        //     audio.currentTime = Math.min(duration, (audio.currentTime || 0) + timeValue);
        // };

        vm.onGapAudioShortcut = function (e) {
            e = e || window.event;

            var key = e.key || '';
            var keyCode = e.which || e.keyCode;

            var isBackward =
                key === 'ArrowLeft' ||
                keyCode === 37 ||
                key === '<' ||
                (e.shiftKey && keyCode === 188);

            var isForward =
                key === 'ArrowRight' ||
                keyCode === 39 ||
                key === '>' ||
                (e.shiftKey && keyCode === 190);

            var isSpace =
                key === ' ' ||
                key === 'Spacebar' ||
                keyCode === 32;

            if (!isBackward && !isForward && !isSpace) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            if (isBackward) {
                vm.backwardAudio();
            } else if (isForward) {
                vm.forwardAudio();
            } else if (isSpace) {
                vm.togglePauseAudio();
            }
        };

        vm.gapValues = {};
        vm.resetFillingGapsRun = function () {
            vm.gapValues = {};
            vm.gapAnswers = {};
            vm.gapCorrectMap = {};

            vm.currentGapAnswers = [];
            vm.currentGapBlocks = null;
            vm.showGapAnswers = false;

            vm.finishFillingGaps = "Unfinished";
            vm.percentage = 0;
            vm.numberOfGaps = 0;
            vm.result = {};

            if (vm.currentCard) {
                vm.currentCard.fillingGapsAnswer = '';
            }

            angular.forEach(document.querySelectorAll('input[id^="gap-number-"]'), function (el) {
                el.value = '';
                el.style.background = '';
            });
        };
        function normalizeVietnameseTonePositionForGap(text) {
            text = String(text || '');

            var map = {
                // oa: hoà -> hòa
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

                // oe: khoẻ -> khỏe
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

                // uy: thuý -> thúy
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

        function normalizeGapAutoNext(text) {
            var normalize = (typeof processTextByMode === 'function') ? processTextByMode : processText;

            var cleaned = String(text || '')
                .normalize('NFC')
                .replace(/^[\s"'“”‘’.,!?;:()\[\]{}_-]+/, '')
                .replace(/[\s"'“”‘’.,!?;:()\[\]{}_-]+$/, '');

            cleaned = normalizeVietnameseTonePositionForGap(cleaned);

            return normalize(cleaned).normalize('NFC');
        }
        function isMobileDevice() {
            return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i
                .test(navigator.userAgent || '');
        }
        function isGapSpaceKey(e) {
            var key = e && e.key;
            var keyCode = e && (e.which || e.keyCode);

            return key === ' ' ||
                key === 'Spacebar' ||
                keyCode === 32;
        }

        function focusNextGapInput(totalWords, index) {
            $timeout(function () {
                var currentInput = document.getElementById('gap-number-' + index);

                if (currentInput) {
                    currentInput.blur();
                }

                // Ưu tiên nhảy tới gap chưa đúng tiếp theo.
                for (var j = index + 1; j < totalWords; j++) {
                    var nextInput = document.getElementById('gap-number-' + j);

                    if (nextInput && !(vm.gapCorrectMap && vm.gapCorrectMap[j] === true)) {
                        nextInput.focus();
                        return;
                    }
                }

                // Nếu phía sau đều đã đúng thì fallback tới input tiếp theo bất kỳ.
                for (var k = index + 1; k < totalWords; k++) {
                    var fallbackInput = document.getElementById('gap-number-' + k);

                    if (fallbackInput) {
                        fallbackInput.focus();
                        return;
                    }
                }
            }, 0);
        }

        function isCurrentGapCorrect(index, gapWord) {
            var rawTyped = vm.gapValues ? vm.gapValues[index] : '';

            var typed = normalizeGapAutoNext(rawTyped);
            var answer = normalizeGapAutoNext(gapWord);

            return typed && typed === answer;
        }

        function stopGapKeyEvent(e) {
            if (!e) {
                return false;
            }

            if (e.preventDefault) {
                e.preventDefault();
            }

            if (e.stopPropagation) {
                e.stopPropagation();
            }

            if (e.stopImmediatePropagation) {
                e.stopImmediatePropagation();
            }

            return false;
        }

        function setGapInputLocked(input, locked) {
            if (!input) {
                return;
            }

            if (locked) {
                input.readOnly = true;
                input.setAttribute('readonly', 'readonly');

                if (input.classList) {
                    input.classList.add('gap-input-correct-locked');
                }
            } else {
                input.readOnly = false;
                input.removeAttribute('readonly');

                if (input.classList) {
                    input.classList.remove('gap-input-correct-locked');
                }
            }
        }

        function syncGapInputState(index, gapWord) {
            var currentInput = document.getElementById('gap-number-' + index);

            // Đọc trực tiếp từ input để không bị chậm ng-model.
            var rawTyped = currentInput
                ? currentInput.value
                : (vm.gapValues ? vm.gapValues[index] : '');

            vm.gapValues = vm.gapValues || {};
            vm.gapValues[index] = rawTyped;

            var typed = normalizeGapAutoNext(rawTyped);
            var answer = normalizeGapAutoNext(gapWord);
            var isCorrect = typed && typed === answer;

            vm.gapCorrectMap = vm.gapCorrectMap || {};
            vm.gapCorrectMap[index] = isCorrect;

            updateCurrentGapAnswerState(index, rawTyped, isCorrect);

            if (currentInput) {
                if (isCorrect) {
                    currentInput.style.background = 'rgba(183, 244, 216, 0.7)';

                    // Chỉ mode VNI 2 cần khóa input sau khi đúng.
                    // Mode VNI thường vẫn giữ behavior cũ.
                    if (vm.mode && vm.mode.id == 15) {
                        setGapInputLocked(currentInput, true);
                    }
                } else {
                    setGapInputLocked(currentInput, false);

                    if (rawTyped == null || String(rawTyped).trim().length <= 0) {
                        currentInput.style.background = '';
                    } else {
                        currentInput.style.background = 'rgba(255, 180, 180, 0.7)';
                    }
                }
            }

            return {
                currentInput: currentInput,
                rawTyped: rawTyped,
                isCorrect: isCorrect
            };
        }

        vm.onGapKeydown = function (e, totalWords, index, gapWord) {
            e = e || window.event;

            var key = e.key || '';
            var code = e.code || '';
            var keyCode = e.which || e.keyCode;

            var isSpace =
                key === ' ' ||
                key === 'Spacebar' ||
                code === 'Space' ||
                keyCode === 32;

            // MODE 15 - FILLING GAPS VNI 2:
            // - Khi chưa đúng: cho Space / Backspace / ArrowLeft / ArrowRight hoạt động bình thường.
            // - Khi đã đúng: khóa input, chặn sửa; nhấn Space sẽ nhảy sang gap tiếp theo.
            if (vm.mode && vm.mode.id == 15) {
                var stateVni2 = syncGapInputState(index, gapWord);

                if (!stateVni2.isCorrect) {
                    return true;
                }

                if (isSpace) {
                    stopGapKeyEvent(e);
                    focusNextGapInput(totalWords, index);
                    vm.tryAutoSaveFillingGaps();
                    return false;
                }

                // Cho Tab đi tiếp bằng hành vi mặc định của trình duyệt.
                if (key === 'Tab' || keyCode === 9) {
                    return true;
                }

                // Cho Enter phát âm như logic keyup hiện tại.
                if (key === 'Enter' || keyCode === 13) {
                    return true;
                }

                // Đã đúng rồi thì không cho gõ thêm, không cho xóa, không cho di chuyển caret.
                return stopGapKeyEvent(e);
            }

            // MODE 11:
            // Chỉ xử lý phím Space để nhảy gap.
            // Các phím khác như ArrowLeft, ArrowRight, Backspace, Delete, Home, End
            // phải return để con trỏ trong input hoạt động bình thường.
            if (vm.mode && vm.mode.id == 11) {
                if (!isSpace) {
                    return true;
                }

                stopGapKeyEvent(e);

                var currentInput = document.getElementById('gap-number-' + index);
                var rawTyped = currentInput ? currentInput.value : (vm.gapValues ? vm.gapValues[index] : '');
                var isCorrect = isCurrentGapCorrect(index, gapWord);

                vm.gapCorrectMap = vm.gapCorrectMap || {};
                vm.gapCorrectMap[index] = isCorrect;

                updateCurrentGapAnswerState(index, rawTyped, isCorrect);

                if (isCorrect) {
                    if (currentInput) {
                        currentInput.style.background = 'rgba(183, 244, 216, 0.7)';
                    }

                    focusNextGapInput(totalWords, index);
                } else {
                    if (currentInput) {
                        if (rawTyped == null || String(rawTyped).trim().length <= 0) {
                            currentInput.style.background = '';
                        } else {
                            currentInput.style.background = 'rgba(255, 180, 180, 0.7)';
                        }
                    }
                }

                vm.tryAutoSaveFillingGaps();
                return false;
            }

            // Mode khác giữ shortcut audio cũ.
            vm.onGapAudioShortcut(e);
        };
        vm.onGapInputChange = function (totalWords, index, fullText, gapWord) {
            var state = syncGapInputState(index, gapWord);
            var currentInput = state.currentInput;
            var isCorrect = state.isCorrect;

            if (isCorrect) {
                // Mode 8: tự nhảy luôn.
                // Mode 11 + Mode 15: trên mobile tự nhảy khi đúng; trên desktop vẫn dùng Space.
                if (vm.mode.id == 8 || ((vm.mode.id == 11 || vm.mode.id == 15) && isMobileDevice())) {
                    $timeout(function () {
                        if (currentInput) {
                            currentInput.blur();
                        }

                        for (var j = index + 1; j < totalWords; j++) {
                            var nextInput = document.getElementById('gap-number-' + j);

                            if (nextInput) {
                                nextInput.focus();
                                break;
                            }
                        }
                    }, 80);
                }
            }

            vm.tryAutoSaveFillingGaps();
            if (vm.mode && vm.mode.id == 8 && vm.isSaveTestResult !== true) {
                scheduleDailyListeningDraftSave();
            }
        };
        vm.onGapKeyup = function ($event, totalWords, index, fullText, gapWord) {
            var target = $event && $event.target;

            var isComposing =
                ($event && $event.isComposing) ||
                ($event && $event.keyCode === 229) ||
                (target && target.dataset && target.dataset.composing === '1');

            if (isComposing) {
                return;
            }

            if ($event && ($event.key === 'Enter' || $event.keyCode === 13)) {
                if ($event.preventDefault) {
                    $event.preventDefault();
                }

                if (gapWord) {
                    vm.updateSpeechLangByMode();
                    $scope.sayIt(gapWord);
                }
            }
        };

        function processTextByMode(text) {
            var oldExactAnswer = vm.exactAnswer;

            // mode 11: check tiếng Việt có dấu
            // mode 8: giữ logic cũ, check không dấu
            vm.exactAnswer = (vm.mode.id == 11 || vm.mode.id == 15);

            var result = processText(text);

            vm.exactAnswer = oldExactAnswer;
            return result;
        }

        function isHaveMistake(a, b, index) {
            var result = {};
            var textRight = '';
            var textFalse = '';
            var x = a.split(" ");
            var y = b.split(" ");

            var rest = true;

            for(var i = 0; i <= index; i++){
                if(x[i] === y[i]){
                    rest = false;

                }else {
                    rest = true;
                    return rest;
                }
            }

            return rest;
        }

        vm.speakSingleWord = function (e,text) {
            if(event.keyCode == 13){//Phím Enter
                $scope.sayIt(text);
            }
        };

        vm.finishFillingGaps = "Unfinished";
        // vm.testResult.testTakerPerformance = '';
        vm.percentage = 0;
        vm.fillingGaps = function (maxIndex, index, motherTongue) {
            // console.log(previousIndex);

            var x = motherTongue.split(" ");
            var gap = document.getElementById('gap-number-' + index).value;

            angular.forEach(x, function (value, key) {
                if (key === index) {
                    x[key] = gap;
                }
            });

            var y = '';
            angular.forEach(x, function (value, key) {
                y = y + " " + value;
            });

            vm.currentCard.fillingGapsAnswer = y;

            var a = processTextByMode(vm.currentCard.motherTongue);
            var b = processTextByMode(vm.currentCard.fillingGapsAnswer);

            if (!isHaveMistake(a, b, index)) {
                var nextIndex = index + 1;
                var inputId = 'gap-number-' + index;
                var id = 'gap-number-' + nextIndex;
                var nextGap = document.getElementById(id);

                const input = document.getElementById(inputId);
                input.style.background = 'rgba(183, 244, 216, 0.7)';

                if (nextGap === null) {
                    do {
                        // console.log('loop');
                        nextIndex = nextIndex + 1;
                        id = 'gap-number-' + nextIndex;
                        nextGap = document.getElementById(id);
                        if (nextGap !== null) {
                            // jQuery(id).trigger( e );
                            document.getElementById(id).focus();
                        }
                    } while (nextGap === null && nextIndex < maxIndex);
                } else {
                    // jQuery(id).trigger( e );
                    document.getElementById(id).focus();
                }

                if (nextGap === null) {
                    if(vm.mode.id != 8){
                        if(vm.currentPosition == 0 ) {
                            vm.nextCard();
                            vm.backCard();
                        } else{
                            vm.backCard();
                            vm.nextCard();
                        }
                    }
                }

                var complete = true;
                var numberOfCorrectAnswers = 0;
                for(var k = 0; k < maxIndex; k++){
                    if(document.getElementById('gap-number-' + k) != null){
                        var l = document.getElementById('gap-number-' + k).value;
                        if(l == null || l.length <= 0){
                            complete = false;
                        } else {
                            numberOfCorrectAnswers = numberOfCorrectAnswers + 1;
                        }
                    }
                }
                vm.percentage = (numberOfCorrectAnswers/vm.numberOfGaps)*100;
                vm.percentage = vm.percentage.toFixed(2);
                if(complete == true){
                    vm.saveTestResult();
                }
            }
        };

        vm.clickAnswerFillingGaps = function () {
            var a = processTextByMode(vm.currentCard.question);
            var b = processTextByMode(vm.currentCard.answer);
            if(a === b){
                toastr.success('Yesss !!!');
            }else {
                vm.result = findMistakes(a,b);
                toastr.error('Wrong !!!');
            }
        };

        vm.fillingGapAllQuestionsPrintable = '';
        function processFillingGapsForPrint(text) {
            if (!text) {
                return '';
            }

            function startsWithLetter(word) {
                return /^[A-Za-zÀ-ỹĂăÂâĐđÊêÔôƠơƯư]/.test(word);
            }

            function startsWithUppercaseLetter(word) {
                return /^[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ]/.test(word);
            }

            function isSingleUppercaseLetter(word) {
                return /^[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ]$/.test(word);
            }

            function isSingleDigit(word) {
                return /^[0-9]$/.test(word);
            }

            var x = String(text).split(' ');
            var processedText = '';
            var gapRate = vm.getGapRate ? vm.getGapRate() : 0.45;

            for (var i = 0; i < x.length; i++) {
                var originalWord = x[i];
                var trimmedWord = (originalWord || '').trim();

                if (!trimmedWord) {
                    processedText += ' ';
                    continue;
                }

                var shouldMakeGap = false;

                if (!startsWithLetter(trimmedWord) && !/^[0-9]/.test(trimmedWord)) {
                    shouldMakeGap = false;
                } else if (isSingleUppercaseLetter(trimmedWord)) {
                    shouldMakeGap = true;
                } else if (isSingleDigit(trimmedWord)) {
                    shouldMakeGap = true;
                } else if (vm.mode.id == 8 && startsWithUppercaseLetter(trimmedWord)) {
                    shouldMakeGap = false;
                } else if (typeof checkIfDateOrNumber === 'function' && checkIfDateOrNumber(trimmedWord)) {
                    shouldMakeGap = true;
                } else {
                    if (trimmedWord.length > 1 && Math.random() < gapRate) {
                        shouldMakeGap = true;
                    }
                }

                if (shouldMakeGap) {
                    processedText += ' <span class="gaps3-print-gap">_____</span>';
                } else {
                    processedText += ' ' + originalWord;
                }
            }

            return processedText.trim();
        }

        vm.buildAllFillingGapsContent = function () {
            vm.fillingGapAllQuestions = '';
            vm.fillingGapAllQuestionsPrintable = '';

            angular.forEach(vm.questions || [], function (value) {
                vm.fillingGapAllQuestions += '<br><br>';
                vm.fillingGapAllQuestions += value.question;
                vm.fillingGapAllQuestions += '<br>';
                vm.fillingGapAllQuestions += processFillingGapsByMode(value.motherTongue, true);

                vm.fillingGapAllQuestionsPrintable += '<br><br>';
                vm.fillingGapAllQuestionsPrintable += value.question;
                vm.fillingGapAllQuestionsPrintable += '<br>';
                vm.fillingGapAllQuestionsPrintable += processFillingGapsForPrint(value.motherTongue);
            });
        };
        //---filling gaps--//

        //youtube//
        vm.focusYoutube = function () {
            var player = document.getElementById("movie-player");
            player.focus();
        };
        //youtube//

        // flipping
        vm.flip1 = null;
        vm.flip2 = null;
        vm.flip3 = null;
        vm.currentIndex = -1;
        vm.inProcess = null;
        vm.reward = {};
        // vm.isFlipped = false;
        vm.cardScale = 82;
        vm.timeReset = 2000;
        vm.sentence = '';
        vm.sentenceImage = '';

        vm.clickFlipCardImage = function (item, index) {
            if (!item || item.display === false) {
                return;
            }

            // click lại chính card đang chọn
            if (vm.currentIndex === index) {
                item.flipped = true;
                return;
            } else {
                vm.currentIndex = index;
            }

            // đang xử lý 2 card thì không cho click card thứ 3
            if (vm.inProcess === true) {
                item.flipped = false;
                return;
            }

            // chọn 2 lá
            if (vm.flip1 === null) {
                vm.flip1 = item;
            } else if (vm.flip2 === null) {
                vm.flip2 = item;
            } else {
                item.flipped = false;
                return;
            }

            // có đủ 2 lá thì xử lý
            if (vm.flip1 !== null && vm.flip2 !== null) {
                vm.inProcess = true;

                // match
                if (vm.flip1.id === vm.flip2.id) {
                    $timeout(function () {
                        angular.forEach(vm.flippingQuestions, function (value) {
                            if (value.id === vm.flip1.id) {
                                value.display = false;
                            }
                        });

                        vm.sentence = item.pronounce;
                        vm.sentenceImage = item.question;

                        vm.flip1 = null;
                        vm.flip2 = null;
                        vm.currentIndex = -1;
                        vm.inProcess = false;

                        vm.reward = vm.rewards[Math.floor(Math.random() * vm.rewards.length)];

                        if (applause) {
                            applause.pause();
                            applause.currentTime = 0;
                            applause.play();
                        }

                        var modalInstance = modal.open({
                            animation: true,
                            templateUrl: 'reward.html',
                            scope: $scope,
                            size: 'md',
                            backdrop: 'static'
                        });

                        modalInstance.result.then(function (confirm) {
                            if (confirm === 'yes') {
                            }
                        }, function () {
                        });

                        if (vm.reward && vm.reward.audio) {
                            var rewardAudio = document.getElementById(vm.reward.audio);
                            if (rewardAudio) {
                                rewardAudio.play();
                            }
                        }
                    }, 300);
                } else {
                    // không match thì úp lại
                    $timeout(function () {
                        vm.flip1.flipped = false;
                        vm.flip2.flipped = false;

                        vm.flip1 = null;
                        vm.flip2 = null;
                        vm.currentIndex = -1;
                        vm.inProcess = false;
                    }, vm.timeReset || 2000);
                }
            }
        };

        vm.clickFlipCard = function (item,index) {
            // if(vm.mode.id == 10){
            //     vm.timeReset = 7000;
            // }
            //click liên tục vào 1 cái
            if(vm.currentIndex == index){
                item.flipped = true;
                return;
            }else{
                vm.currentIndex = index;
            }

            //không được lật cái thứ 3
            if(vm.inProcess == true){
                item.flipped = false;
                return;
            }

            // xử lý chính
            if(vm.flip1 == null){
                vm.flip1 = item;
            } else if(vm.flip2 == null) {
                vm.flip2 = item;
            } else {
                item.flipped = false;
            }

            if(vm.flip1 != null && vm.flip2 != null){
                vm.inProcess = true;
                //check if match
                if(vm.flip1.id == vm.flip2.id){
                    var timeoutFlip1;
                    timeoutFlip1 = $timeout(function(){

                        angular.forEach(vm.flippingQuestions, function(value, key) {
                            if(value.id === item.id){
                                value.display = false;
                            }
                        });
                        vm.flip1 = null;
                        vm.flip2 = null;
                        vm.currentIndex = -1;
                        vm.inProcess = false;

                        vm.reward = vm.rewards[Math.floor(Math.random()*vm.rewards.length)];

                        if (applause) {
                            applause.pause();
                            applause.currentTime = 0;
                            applause.play();
                        }

                        var modalInstance = modal.open({
                            animation: true,
                            templateUrl: 'reward.html',
                            scope: $scope,
                            size: 'md',
                            backdrop: 'static'
                        });

                        modalInstance.result.then(function (confirm) {
                            if (confirm == 'yes') {
                            }
                        }, function () {
                        });

                        if(vm.reward.type == 1){
                            // if(getRndInteger(1,3) == 1){
                            //     voTayPew.load();
                            //     voTayPew.play();
                            // }else if(getRndInteger(1,3) == 2){
                            //     applause.load();
                            //     applause.play();
                            // } else {
                            //     applause.load();
                            //     applause.play();
                            // }
                            applause.load();
                            applause.play();
                        } else if(vm.reward.type == 2){
                            if(getRndInteger(1,4) == 1){
                                phaiChiu.load();
                                phaiChiu.play();
                            }else if(getRndInteger(1,4) == 2){
                                dungCoKeu.load();
                                dungCoKeu.play();
                            }else if(getRndInteger(1,4) == 3){
                                voTayPew.load();
                                voTayPew.play();
                            } else {
                                phaiChiu.load();
                                phaiChiu.play();
                            }
                        }

                    },1500);

                } else {
                    var timeoutFlip2;
                    timeoutFlip2 = $timeout(function(){
                        vm.resetFlipCard();
                    },vm.timeReset);
                }
            }
        };

        vm.resetFlipCard = function (flip1,flip2) {

            angular.forEach(vm.flippingQuestions, function(value, key) {

                value.flipped = false;

            });

            vm.flip1 = null;
            vm.flip2 = null;
            vm.flip3 = null;
            vm.currentIndex = -1;
            vm.inProcess = false;

            // function secondCallFunction() {
            //     var timeoutFlip2;
            //     timeoutFlip2 = $timeout(function(){
            //         flip1.click();
            //         flip1.click();
            //
            //     },200);
            // }
            //
            // function firstCallFunction(myCallback) {
            //     var timeoutFlip1;
            //     timeoutFlip1 = $timeout(function(){
            //         flip1 = document.getElementById("flip-card-number-"+number1);
            //         flip2 = document.getElementById("flip-card-number-"+number2);
            //         console.log('here');
            //     },300);
            // }
            //
            // firstCallFunction(secondCallFunction);

        };

        vm.textReward = '';
        vm.textPunishment = '';

        vm.rewards = [];
        vm.punishments = [];

        vm.setUpReward = function () {
            vm.rewards = [];
            vm.punishments = [];

            var x = vm.textReward.split("\n");
            var y = vm.textPunishment.split("\n");

            for(var i = 0; i<x.length;i++){
                var reward = {};
                reward.id = i;
                reward.text = x[i];
                reward.type = 1; // thuong

                vm.rewards.push(reward);
            }

            for(var i = 0; i<y.length;i++){
                var punishment = {};
                punishment.id = i;
                punishment.text = y[i];
                punishment.type = 2; // thuong

                vm.punishments.push(punishment);
            }

            for(var i = 0; i < vm.punishments.length; i++){
                vm.rewards.push(vm.punishments[i]);
            }

            // console.log(vm.rewards);

            vm.isShowHidesetUpReward = false;

            toastr.info('Set up successfully');
        };

        vm.isShowHidesetUpReward = true;
        vm.showHideSetUpReward = function () {
            if(vm.isShowHidesetUpReward){
                vm.isShowHidesetUpReward = false;
            } else{
                vm.isShowHidesetUpReward = true;
            }
        };

        // flipping

        //------------------ End Flash Card ---------------------------------//

        function buildQuestionTable(data, shouldShuffleAnswers) {
            function shuffleArray(arr) {
                var array = angular.copy(arr || []);

                for (var i = array.length - 1; i > 0; i--) {
                    var j = Math.floor(Math.random() * (i + 1));
                    var temp = array[i];
                    array[i] = array[j];
                    array[j] = temp;
                }

                return array;
            }

            function getCardKey(card) {
                if (!card) return '';

                if (card.id != null) {
                    return 'id_' + card.id;
                }

                return 'q_' + (card.question || '').trim().toLowerCase();
            }

            function createAnswerFromCard(card, isCorrect) {
                return {
                    id: card && card.id != null ? card.id : null,
                    question: card && card.question ? card.question : '',
                    motherTongue: card && card.motherTongue ? card.motherTongue : '',
                    correct: isCorrect === true
                };
            }

            var sourceCards = angular.copy(data || []);

            return sourceCards.map(function (item) {
                var currentKey = getCardKey(item);

                /*
                 * NORMAL MODE:
                 * - Đáp án đúng luôn lấy từ card chính của dòng hiện tại.
                 * - Ba đáp án sai được lấy ngẫu nhiên từ các card khác.
                 * - Sau khi đủ 4 đáp án, luôn trộn để đáp án đúng có thể nằm
                 *   ở bất kỳ vị trí nào từ 1 đến 4.
                 */
                var wrongAnswerPool = sourceCards.filter(function (otherCard) {
                    return getCardKey(otherCard) !== currentKey;
                });

                wrongAnswerPool = shuffleArray(wrongAnswerPool);

                var displayAnswers = [
                    createAnswerFromCard(item, true)
                ];

                angular.forEach(wrongAnswerPool.slice(0, 3), function (wrongCard) {
                    displayAnswers.push(createAnswerFromCard(wrongCard, false));
                });

                // Trường hợp dữ liệu có ít hơn 4 card thì thêm ô trống cho đủ cột.
                while (displayAnswers.length < 4) {
                    displayAnswers.push({
                        id: null,
                        question: '',
                        motherTongue: '',
                        correct: false
                    });
                }

                // Luôn random vị trí đáp án đúng từ 1 đến 4.
                displayAnswers = shuffleArray(displayAnswers);

                var correctAnswerIndexes = [];

                angular.forEach(displayAnswers, function (answer, index) {
                    if (answer.correct === true) {
                        correctAnswerIndexes.push(index + 1);
                    }
                });

                return {
                    "Từ vựng": item.question || '',
                    "Đáp án 1": displayAnswers[0] ? (displayAnswers[0].motherTongue || '') : '',
                    "Đáp án 2": displayAnswers[1] ? (displayAnswers[1].motherTongue || '') : '',
                    "Đáp án 3": displayAnswers[2] ? (displayAnswers[2].motherTongue || '') : '',
                    "Đáp án 4": displayAnswers[3] ? (displayAnswers[3].motherTongue || '') : '',
                    "Time Limit": 20,
                    "Correct Answer(s)": correctAnswerIndexes.join(', ')
                };
            });
        }

        var tugResetTimeout = null;
        var tugMoveTimeout1 = null;
        var tugMoveTimeout2 = null;

        vm.cancelTugTimeouts = function () {
            if (tugResetTimeout) {
                $timeout.cancel(tugResetTimeout);
                tugResetTimeout = null;
            }
            if (tugMoveTimeout1) {
                $timeout.cancel(tugMoveTimeout1);
                tugMoveTimeout1 = null;
            }
            if (tugMoveTimeout2) {
                $timeout.cancel(tugMoveTimeout2);
                tugMoveTimeout2 = null;
            }
        };

        vm.getTugPointGain = function (streak) {
            // điểm cơ bản luôn là 1
            // streak càng cao thì mỗi câu đúng cộng càng nhiều
            if (streak >= 15) return 5;
            if (streak >= 10) return 4;
            if (streak >= 7) return 3;
            if (streak >= 4) return 2;
            return 1;
        };

        vm.tugWinPulls = 7;       // đổi 6 / 7 / 8 tùy ý
        vm.tugScore = 0;          // 0 là giữa, âm nghiêng P1, dương nghiêng P2
        vm.tugMoveDuration = 850; // ms
        vm.tugWinner = null;
        vm.tugStatusText = 'Kéo chùm năng lượng về phía mình';
        vm.pullCount1 = 0;
        vm.pullCount2 = 0;
        vm.isPulling1 = false;
        vm.isPulling2 = false;

        vm.getTugProgress = function () {
            return ((vm.tugScore + vm.tugWinPulls) / (vm.tugWinPulls * 2)) * 100;
        };

        vm.getTugPercent = function () {
            return vm.getTugProgress() + '%';
        };

        vm.getTugRightPercent = function () {
            return (100 - vm.getTugProgress()) + '%';
        };

        vm.tugBonusRate = 0.1;   // 10% câu hỏi đúng sẽ kéo 2 nhịp
        vm.tugPenaltyRate = 0.1; // 10% câu hỏi sai sẽ bị trừ 2 nhịp

        vm.assignTugEffects = function (questions) {
            if (!angular.isArray(questions) || questions.length === 0) return;

            var i;
            var indexes = [];
            var bonusCount = Math.floor(questions.length * vm.tugBonusRate);
            var penaltyCount = Math.floor(questions.length * vm.tugPenaltyRate);

            // reset effect cũ
            angular.forEach(questions, function (q) {
                q.tugEffect = null; // 'bonus2' | 'penalty2' | null
            });

            for (i = 0; i < questions.length; i++) {
                indexes.push(i);
            }

            shuffleArray(indexes);

            // nhóm kéo 2 nhịp khi trả lời đúng
            for (i = 0; i < bonusCount && i < indexes.length; i++) {
                questions[indexes[i]].tugEffect = 'bonus2';
            }

            // nhóm bị trừ 2 nhịp khi trả lời sai
            for (i = bonusCount; i < bonusCount + penaltyCount && i < indexes.length; i++) {
                questions[indexes[i]].tugEffect = 'penalty2';
            }
        };

        vm.getTugQuestionEffectClass = function (card) {
            if (!card || !card.tugEffect) return '';
            if (card.tugEffect === 'bonus2') return 'beam-question-card-gold';
            if (card.tugEffect === 'penalty2') return 'beam-question-card-red';
            return '';
        };

        vm.resetTugOfWarDefault = function () {
            vm.cancelTugTimeouts();
            $timeout.cancel(mytimeout);

            audio.load();

            vm.tugScore = 0;
            vm.tugWinner = null;
            vm.tugStatusText = 'Kéo chùm năng lượng về phía mình';
            vm.pullCount1 = 0;
            vm.pullCount2 = 0;
            vm.isPulling1 = false;
            vm.isPulling2 = false;

            vm.score1 = 0;
            vm.score2 = 0;
            vm.streakPlayer1 = 0;
            vm.streakPlayer2 = 0;
            vm.wrongPlayer1 = 0;
            vm.wrongPlayer2 = 0;

            stillInAQuestion1 = false;
            stillInAQuestion2 = false;

            // reset hoàn toàn trạng thái trận tug
            vm.endGame = true;
            vm.endGamePlayer1 = false;
            vm.endGamePlayer2 = false;
            vm.blindMode = false;

            $scope.counter = vm.tempCounter;
            // vm.tempCounter = 180;

            vm.currentPosition = 0;
            vm.currentPosition1 = 0;

            if (angular.isArray(vm.questions) && vm.questions.length > 0) {
                shuffleArray(vm.questions);
                vm.currentCard = vm.questions[0];
                // vm.createQuiz(vm.currentCard);

                if (vm.currentCard.questions) {
                    angular.forEach(vm.currentCard.questions, function (q) {
                        q.chosen = false;
                    });
                }
            } else {
                vm.currentCard = {};
            }

            if (angular.isArray(vm.questions1) && vm.questions1.length > 0) {
                shuffleArray(vm.questions1);
                vm.currentCard1 = vm.questions1[0];
                // vm.createQuiz(vm.currentCard1, 2);

                if (vm.currentCard1.questions) {
                    angular.forEach(vm.currentCard1.questions, function (q) {
                        q.chosen = false;
                    });
                }
            } else {
                vm.currentCard1 = {};
            }
        };

        vm.finishTugOfWar = function (winner) {
            vm.cancelTugTimeouts();

            vm.tugWinner = winner;
            vm.endGame = true;
            vm.isPulling1 = false;
            vm.isPulling2 = false;

            if (winner === 1) {
                vm.tugStatusText = 'PLAYER 1 THẮNG!';
            } else {
                vm.tugStatusText = 'PLAYER 2 THẮNG!';
            }

            $timeout.cancel(mytimeout);
            tuongLai.load();

            window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.tugStatusText));

            tugResetTimeout = $timeout(function () {
                vm.resetTugOfWarDefault();
            }, 100000);
        };

        vm.pullRope = function (player, step) {
            if (vm.endGame) return;

            step = step || 1;

            if (player === 1) {
                vm.tugScore = Math.max(-vm.tugWinPulls, vm.tugScore - step);
                if (vm.tugScore <= -vm.tugWinPulls) {
                    vm.finishTugOfWar(1);
                } else {
                    vm.tugStatusText = step === 2
                        ? 'PLAYER 1 KÉO X2!'
                        : 'PLAYER 1 ĐANG ÉP DẦN';
                }
            } else {
                vm.tugScore = Math.min(vm.tugWinPulls, vm.tugScore + step);
                if (vm.tugScore >= vm.tugWinPulls) {
                    vm.finishTugOfWar(2);
                } else {
                    vm.tugStatusText = step === 2
                        ? 'PLAYER 2 KÉO X2!'
                        : 'PLAYER 2 ĐANG ÉP DẦN';
                }
            }
        };

        vm.loopCardsForPlayer = function (player) {
            if (player === 1) {
                if ((vm.currentPosition + 1) >= vm.totalCard) {
                    shuffleArray(vm.questions);
                    vm.currentPosition = 0;
                    vm.currentCard = vm.questions[0];
                    // vm.createQuiz(vm.currentCard);
                } else {
                    vm.nextCard(1);
                }
            } else {
                if ((vm.currentPosition1 + 1) >= vm.totalCard) {
                    shuffleArray(vm.questions1);
                    vm.currentPosition1 = 0;
                    vm.currentCard1 = vm.questions1[0];
                    // vm.createQuiz(vm.currentCard1, 2);
                } else {
                    vm.nextCard(2);
                }
            }
        };

        vm.pushBackRope = function (player, step) {
            if (vm.endGame) return;

            step = step || 1;

            if (player === 1) {
                vm.tugScore = Math.min(vm.tugWinPulls, vm.tugScore + step);

                if (vm.tugScore >= vm.tugWinPulls) {
                    vm.finishTugOfWar(2);
                } else {
                    vm.tugStatusText = step === 2
                        ? 'PLAYER 1 BỊ TRỪ X2!'
                        : 'PLAYER 1 BỊ Never Give Up';
                }
            } else {
                vm.tugScore = Math.max(-vm.tugWinPulls, vm.tugScore - step);

                if (vm.tugScore <= -vm.tugWinPulls) {
                    vm.finishTugOfWar(1);
                } else {
                    vm.tugStatusText = step === 2
                        ? 'PLAYER 2 BỊ TRỪ X2!'
                        : 'PLAYER 2 BỊ Never Give Up';
                }
            }
        };

        vm.answerQuizBattle3 = function (correct, item, questions, player) {
            if (vm.endGame) return;

            if (player === 1 && vm.isPulling1) return;
            if (player === 2 && vm.isPulling2) return;

            angular.forEach(questions, function(value) {
                value.chosen = false;
            });
            item.chosen = true;

            var currentCard = player === 1 ? vm.currentCard : vm.currentCard1;
            var pullStep = 1;
            var pushStep = 1;

            if (currentCard && currentCard.tugEffect === 'bonus2') {
                pullStep = 2;
            }

            if (currentCard && currentCard.tugEffect === 'penalty2') {
                pushStep = 2;
            }

            if (correct === true) {
                if (player === 1) {
                    stillInAQuestion1 = false;
                    vm.streakPlayer1 = vm.streakPlayer1 + 1;
                    vm.score1 = vm.score1 + vm.getTugPointGain(vm.streakPlayer1);

                    vm.isPulling1 = true;
                    vm.pullRope(1, pullStep);

                    if (!vm.endGame) {
                        tugMoveTimeout1 = $timeout(function () {
                            vm.loopCardsForPlayer(1);
                            vm.isPulling1 = false;
                            tugMoveTimeout1 = null;
                        }, vm.tugMoveDuration);
                    } else {
                        vm.isPulling1 = false;
                    }
                } else {
                    stillInAQuestion2 = false;
                    vm.streakPlayer2 = vm.streakPlayer2 + 1;
                    vm.score2 = vm.score2 + vm.getTugPointGain(vm.streakPlayer2);

                    vm.isPulling2 = true;
                    vm.pullRope(2, pullStep);

                    if (!vm.endGame) {
                        tugMoveTimeout2 = $timeout(function () {
                            vm.loopCardsForPlayer(2);
                            vm.isPulling2 = false;
                            tugMoveTimeout2 = null;
                        }, vm.tugMoveDuration);
                    } else {
                        vm.isPulling2 = false;
                    }
                }
            } else {
                if (player === 1 && stillInAQuestion1 === false) {
                    vm.wrongPlayer1 = vm.wrongPlayer1 + 1;
                    vm.streakPlayer1 = 0;
                    stillInAQuestion1 = true;
                    vm.isPulling1 = true;

                    vm.pushBackRope(1, pushStep);
                    vm.sayingWhenWrong();

                    if (!vm.endGame) {
                        tugMoveTimeout1 = $timeout(function () {
                            vm.isPulling1 = false;
                            tugMoveTimeout1 = null;
                        }, vm.tugMoveDuration);
                    } else {
                        vm.isPulling1 = false;
                    }
                }

                if (player === 2 && stillInAQuestion2 === false) {
                    vm.wrongPlayer2 = vm.wrongPlayer2 + 1;
                    vm.streakPlayer2 = 0;
                    stillInAQuestion2 = true;
                    vm.isPulling2 = true;

                    vm.pushBackRope(2, pushStep);
                    vm.sayingWhenWrong();

                    if (!vm.endGame) {
                        tugMoveTimeout2 = $timeout(function () {
                            vm.isPulling2 = false;
                            tugMoveTimeout2 = null;
                        }, vm.tugMoveDuration);
                    } else {
                        vm.isPulling2 = false;
                    }
                }
            }
        };

        function stopGameByTimeout() {
            $scope.counter = 0;
            vm.endGame = true;

            if (vm.mode.id == 7) {
                vm.endGamePlayer1 = true;
                vm.endGamePlayer2 = true;
                vm.isPulling1 = false;
                vm.isPulling2 = false;

                if (angular.isFunction(vm.cancelTugTimeouts)) {
                    vm.cancelTugTimeouts();
                }

                // Hết giờ => ai điểm cao hơn thắng
                if (vm.score1 > vm.score2) {
                    vm.tugWinner = 1;
                    vm.tugStatusText = 'HẾT GIỜ - PLAYER 1 THẮNG!';
                } else if (vm.score2 > vm.score1) {
                    vm.tugWinner = 2;
                    vm.tugStatusText = 'HẾT GIỜ - PLAYER 2 THẮNG!';
                } else {
                    vm.tugWinner = 0;
                    vm.tugStatusText = 'HẾT GIỜ - HÒA!';
                }
            }

            if(vm.mode.id != 12){
                // window.speechSynthesis.speak(new SpeechSynthesisUtterance("Time's up"));
            }
            audio.load();
            $scope.$broadcast('timer-stopped', 0);
            $timeout.cancel(mytimeout);
        }

        function processFillingGapsByMode(text, forceShowAnswer, shouldRegenerate) {
            if (!text) return '';

            if (vm.mode.id == 15) {
                return processFillingGapsVni2(text, forceShowAnswer, shouldRegenerate);
            }

            if (vm.mode.id != 12) {
                return processFillingGaps(text);
            }

            vm.numberOfGaps = 0;
            vm.currentGapAnswers = vm.currentGapAnswers || [];
            vm.currentGapBlocks = vm.currentGapBlocks || null;

            var words = text.split(/\s+/).filter(Boolean);
            if (!words.length) return '';

            var processedText = '';
            var gapCount = parseInt(vm.gaps3Config && vm.gaps3Config.gapCount, 10) || 3;
            var maxWordsPerGap = parseInt(vm.gaps3Config && vm.gaps3Config.maxWordsPerGap, 10) || 4;
            var minWordsPerGap = 2;

            gapCount = Math.max(1, gapCount);
            maxWordsPerGap = Math.max(minWordsPerGap, maxWordsPerGap);

            function cleanWord(word) {
                return processText(word || '');
            }

            function shuffle(arr) {
                var a = arr.slice();
                for (var i = a.length - 1; i > 0; i--) {
                    var j = Math.floor(Math.random() * (i + 1));
                    var temp = a[i];
                    a[i] = a[j];
                    a[j] = temp;
                }
                return a;
            }

            function isGoodWord(word, indexInSentence) {
                var clean = cleanWord(word);
                if (!clean) return false;
                if (checkHaveAllLetterIsNormal(clean) == 2) return false;
                if (checkIfDateOrNumber(clean)) return false;
                return true;
            }

            function canTake(start, len, used) {
                if (start < 0 || start + len > words.length) return false;

                for (var i = start; i < start + len; i++) {
                    if (used[i]) return false;
                    if (!isGoodWord(words[i], i)) return false;
                }

                // tránh dính sát block khác
                if (used[start - 1] || used[start + len]) return false;

                return true;
            }

            function buildBlocks() {
                var used = {};
                var blocks = [];
                var starts = [];

                for (var i = 0; i < words.length; i++) {
                    starts.push(i);
                }
                starts = shuffle(starts);

                for (var s = 0; s < starts.length && blocks.length < gapCount; s++) {
                    var start = starts[s];
                    var lengths = [];

                    for (var len = minWordsPerGap; len <= maxWordsPerGap; len++) {
                        if (canTake(start, len, used)) {
                            lengths.push(len);
                        }
                    }

                    if (!lengths.length) continue;

                    lengths = shuffle(lengths);
                    var chosenLen = lengths[0];
                    var answerWords = words.slice(start, start + chosenLen);
                    var answer = answerWords.join(' ');

                    blocks.push({
                        start: start,
                        end: start + chosenLen - 1,
                        answer: answer
                    });

                    for (var k = start; k < start + chosenLen; k++) {
                        used[k] = true;
                    }
                }

                blocks.sort(function (a, b) {
                    return a.start - b.start;
                });

                return blocks;
            }

            if (
                shouldRegenerate === true ||
                !angular.isArray(vm.currentGapBlocks) ||
                !vm.currentGapBlocks.length
            ) {
                vm.currentGapBlocks = buildBlocks();
                vm.currentGapAnswers = vm.currentGapBlocks.map(function (b) {
                    return b.answer;
                });
            }

            var blocks = vm.currentGapBlocks || [];
            vm.numberOfGaps = blocks.length;

            var startMap = {};
            var hiddenMap = {};

            angular.forEach(blocks, function (block) {
                startMap[block.start] = block;
                for (var i = block.start; i <= block.end; i++) {
                    hiddenMap[i] = true;
                }
            });

            for (var i = 0; i < words.length; i++) {
                if (startMap[i]) {
                    var block = startMap[i];
                    var answer = block.answer;
                    var inputWidth = Math.max(90, Math.min(260, answer.length * 30));

                    if (forceShowAnswer === true) {
                        processedText += ' <span class="gaps3-answer-chip">' + answer + '</span>';
                    } else {
                        processedText +=
                            ' <span class="filling-gap-3-answer">' +
                            '<input autocomplete="off" ' +
                            'class="input-underline-only" ' +
                            'type="text" ' +
                            'style="width: ' + inputWidth + 'px" ' +
                            'id="gap-number-' + block.start + '"' +
                            '/>' +
                            '</span>';
                    }
                    continue;
                }

                if (hiddenMap[i]) {
                    continue;
                }

                processedText += ' ' + words[i];
            }

            return processedText.trim();
        }

        vm.showMcqQuestion = false;

        vm.toggleMcqQuestion = function () {
            vm.showMcqQuestion = !vm.showMcqQuestion;

            if (vm.showMcqQuestion) {
                var openQuestion = document.getElementById('open-question');
                if (openQuestion) {
                    openQuestion.pause();
                    openQuestion.currentTime = 0;

                    var playPromise = openQuestion.play();
                    if (playPromise && typeof playPromise.catch === 'function') {
                        playPromise.catch(function () {});
                    }
                }
            }
        };

        function pauseGameTimer() {
            vm.timerRunning = false;
            vm.timerPaused = true;

            $timeout.cancel(mytimeout);
            mytimeout = null;

            stopTickTockLoop();
        }

        function resumeGameTimer() {
            if (!$scope.counter || $scope.counter <= 0) {
                return;
            }

            vm.timerRunning = true;
            vm.timerPaused = false;
            vm.timeUpInGaps3 = false;

            playTickTockLoop();

            $timeout.cancel(mytimeout);
            mytimeout = $timeout($scope.onTimeout, 1000);
        }

        function startGameTimer(seconds) {
            // Đang chạy đúng nút đó -> bấm lần nữa thì dừng
            if (vm.timerRunning === true && vm.lastSetCounter === seconds) {
                pauseGameTimer();
                return;
            }

            // Đang pause đúng nút đó -> bấm lần nữa thì chạy tiếp
            if (vm.timerPaused === true && vm.lastSetCounter === seconds && $scope.counter > 0) {
                resumeGameTimer();
                return;
            }

            // Bấm nút khác, hoặc timer đã hết -> bắt đầu lại từ số giây mới
            vm.lastSetCounter = seconds;
            vm.tempCounter = seconds;
            $scope.counter = seconds;

            vm.timerRunning = true;
            vm.timerPaused = false;
            vm.timeUpInGaps3 = false;
            vm.showGapAnswers = false;

            $scope.refreshTimer();

            vm.lastSetCounter = seconds;
            vm.tempCounter = seconds;
            $scope.counter = seconds;

            vm.timerRunning = true;
            vm.timerPaused = false;
            vm.timeUpInGaps3 = false;
            vm.showGapAnswers = false;

            playTickTockLoop();

            $timeout.cancel(mytimeout);
            mytimeout = $timeout($scope.onTimeout, 1000);
        }

        vm.sixtySeconds = function () {
            startGameTimer(60);
        };

        vm.fiveSeconds = function () {
            startGameTimer(5);
        };

        vm.tenSeconds = function () {
            startGameTimer(10);
        };

        vm.fifteenSeconds = function () {
            startGameTimer(15);
        };

        vm.twentySeconds = function () {
            startGameTimer(20);
        };

        vm.thirtySeconds = function () {
            startGameTimer(30);
        };

        vm.playApplause = function () {
            if (applause) {
                applause.pause();
                applause.currentTime = 0;
                applause.play();
            }
        };

        vm.gaps3Config = {
            gapCount: 3,
            maxWordsPerGap: 4
        };

        vm.updateGaps3Preview = function () {
            if (!vm.currentCard || !vm.currentCard.motherTongue) {
                return;
            }

            vm.showGapAnswers = false;
            vm.currentGapBlocks = null;

            vm.fillingGapQuestion = processFillingGapsByMode(
                vm.currentCard.motherTongue,
                false,
                true
            );
        };

        vm.showGapsTable = false;

        vm.syncCurrentFillingGapCard = function () {
            if (!(vm.mode.id == 8 || vm.mode.id == 11 || vm.mode.id == 15 || vm.mode.id == 12)) {
                return;
            }

            if (!vm.currentCard) {
                return;
            }

            vm.resetFillingGapsRun();

            vm.fillingGapQuestion = processFillingGapsByMode(
                vm.currentCard.motherTongue,
                false,
                true
            );

            vm.allowChangeInformation = false;

            vm.setUpAudio();
            vm.setUpTestResult();
            vm.speakCurrentVni2Question();

            if (vm.bsTableControl && vm.bsTableControl.options) {
                vm.bsTableControl.options.data = angular.copy(vm.questions || []);
            }
        };

        vm.toggleGapsTable = function () {
            vm.showGapsTable = !vm.showGapsTable;

            if (vm.showGapsTable && vm.bsTableControl && vm.bsTableControl.options) {
                $timeout(function () {
                    vm.bsTableControl.options.data = angular.copy(vm.questions || []);
                }, 0);
            }
        };

        vm.shuffleGapsTable = function () {
            if (!vm.questions || !vm.questions.length) {
                return;
            }

            vm.questions = shuffleArray((vm.questions || []).slice());
            vm.questions1 = angular.copy(vm.questions);

            if (vm.bsTableControl && vm.bsTableControl.options) {
                vm.bsTableControl.options.data = angular.copy(vm.questions);
                vm.bsTableControl.options.totalRows = vm.questions.length;
            }

            vm.currentPosition = 0;
            vm.currentCard = vm.questions[0];

            if (typeof vm.syncCurrentFillingGapCard === 'function') {
                vm.syncCurrentFillingGapCard();
            }

            if (vm.isShowAllFillingGaps) {
                vm.buildAllFillingGapsContent();
            }
        };
        vm.isShowAllFillingGaps = false;

        vm.scrollToFillingGapsTop = function () {
            $timeout(function () {
                var el = document.getElementById('filling-gaps-top');
                if (el) {
                    el.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                } else {
                    $window.scrollTo(0, 0);
                }
            }, 100);
        };

        vm.gaps3Config = vm.gaps3Config || {};
        vm.gaps3Config.gapCount = vm.gaps3Config.gapCount || 3;
        vm.gaps3Config.maxWordsPerGap = vm.gaps3Config.maxWordsPerGap || 4;
        vm.gaps3Config.fontSize = vm.gaps3Config.fontSize || 40;
        vm.gaps3Config.lineHeight = vm.gaps3Config.lineHeight || 1.8;

        vm.guessWordAnswerHeight = 135;

        vm.cardBaseHeight = 260;

        vm.scrollToFlipExcelBoard = function () {
            $timeout(function () {
                var el = document.getElementById('flip-excel-board-top');
                if (el) {
                    el.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                } else {
                    $window.scrollTo({
                        top: 0,
                        behavior: 'smooth'
                    });
                }
            }, 100);
        };

        // MCQs
        function getMcqCreatedOrderValue(item, index) {
            if (!item) {
                return index;
            }

            var candidates = [
                item.createdDate,
                item.createDate,
                item.creationTime,
                item.createdAt,
                item.createdOn,
                item.dateCreated,
                item.insertDate,
                item.created,
                item.ordinalNumberQuestion,
                item.ordinalNumber,
                item.id
            ];

            for (var i = 0; i < candidates.length; i++) {
                var value = candidates[i];

                if (value === undefined || value === null || value === '') {
                    continue;
                }

                if (angular.isNumber(value)) {
                    return value;
                }

                var dateValue = Date.parse(value);
                if (!isNaN(dateValue)) {
                    return dateValue;
                }

                var numberValue = parseInt(value, 10);
                if (!isNaN(numberValue)) {
                    return numberValue;
                }
            }

            return index;
        }

        function sortMcqQuestionsByCreatedFirst(source) {
            if (!angular.isArray(source)) {
                return [];
            }

            return source.slice().sort(function (a, b) {
                var aOrder = getMcqCreatedOrderValue(a, 0);
                var bOrder = getMcqCreatedOrderValue(b, 0);

                if (aOrder === bOrder) {
                    return (a && a.id ? a.id : 0) - (b && b.id ? b.id : 0);
                }

                return aOrder - bOrder;
            });
        }

        function buildMcqQuestions(source, shouldShuffleAnswers) {
            if (!angular.isArray(source)) {
                return [];
            }

            shouldShuffleAnswers = shouldShuffleAnswers === true;

            var result = [];

            angular.forEach(source, function (question) {
                if (!question) {
                    return;
                }

                var answers = [];

                angular.forEach(question.questionAnswers || [], function (qa, index) {
                    if (!qa || !qa.answer || !qa.answer.answer) {
                        return;
                    }

                    answers.push({
                        id: qa.id,
                        text: qa.answer.answer,
                        correct: qa.correct === true,
                        chosen: false,
                        showCorrect: false,
                        revealed: false,
                        ordinalNumberQuestionAnswer: qa.ordinalNumberQuestionAnswer || index + 1
                    });
                });

                if (answers.length <= 0) {
                    return;
                }

                // Mặc định giữ nguyên thứ tự đáp án theo ordinalNumberQuestionAnswer.
                // Nếu backend không có ordinalNumberQuestionAnswer thì index + 1 ở trên sẽ giữ đúng thứ tự dữ liệu gốc.
                answers.sort(function (a, b) {
                    return (a.ordinalNumberQuestionAnswer || 0) - (b.ordinalNumberQuestionAnswer || 0);
                });

                // Chỉ khi người dùng bấm "Trộn câu hỏi" trong MCQs thì mới trộn đáp án.
                var displayAnswers = answers.slice();

                if (shouldShuffleAnswers) {
                    displayAnswers = shuffleArray(displayAnswers);
                }

                // Gán A/B/C/D theo vị trí hiển thị hiện tại.
                angular.forEach(displayAnswers, function (item, index) {
                    item.label = String.fromCharCode(65 + index); // A, B, C, D
                });

                var item = angular.copy(question);
                item.mcqAnswers = displayAnswers;
                item.mcqAnswered = false;
                item.mcqResult = null;
                item.mcqRevealMode = false;

                result.push(item);
            });

            return result;
        }

        /**
         * Chuẩn hóa nội dung để nhận biết các đáp án:
         * Đúng, Sai, True, False, Yes, No.
         */
        function normalizeMcqBooleanText(value) {
            var text = String(value || '')
                .toLowerCase()
                .trim();

            if (text.normalize) {
                text = text
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '');
            }

            return text
                .replace(/[.!?,:;]/g, '')
                .replace(/\s+/g, ' ')
                .trim();
        }

        /**
         * Xác định đáp án "Đúng" có phải là đáp án đúng hay không
         * đối với câu có dưới 4 phương án.
         */
        function getGeneratedTrueAnswerCorrect(question, originalAnswers) {
            var trueAnswer = null;
            var falseAnswer = null;

            angular.forEach(originalAnswers || [], function (answer) {
                if (!answer) {
                    return;
                }

                var normalizedText = normalizeMcqBooleanText(answer.text);

                if (
                    normalizedText === 'dung' ||
                    normalizedText === 'true' ||
                    normalizedText === 'yes'
                ) {
                    trueAnswer = answer;
                }

                if (
                    normalizedText === 'sai' ||
                    normalizedText === 'false' ||
                    normalizedText === 'no'
                ) {
                    falseAnswer = answer;
                }
            });

            /*
             * Nếu dữ liệu gốc đã có đáp án Đúng/True,
             * sử dụng trực tiếp giá trị correct của đáp án đó.
             */
            if (trueAnswer) {
                return trueAnswer.correct === true;
            }

            /*
             * Nếu dữ liệu gốc chỉ tìm thấy Sai/False:
             * - Sai là đáp án đúng thì Đúng phải là false.
             * - Sai không đúng thì Đúng phải là true.
             */
            if (falseAnswer) {
                return falseAnswer.correct !== true;
            }

            /*
             * Nếu chính câu hỏi có thuộc tính correct thì ưu tiên sử dụng.
             */
            if (
                question &&
                typeof question.correct === 'boolean'
            ) {
                return question.correct === true;
            }

            /*
             * Trường hợp thông thường:
             * dùng thuộc tính correct của đáp án gốc đầu tiên.
             */
            if (originalAnswers && originalAnswers.length > 0) {
                return originalAnswers[0].correct === true;
            }

            return false;
        }

        /**
         * Chuẩn bị một câu hỏi trong khu vực "Toàn bộ câu hỏi".
         *
         * - Có >= 4 đáp án: giữ nguyên đáp án.
         * - Có < 4 đáp án: chuyển thành Đúng/Sai.
         */
        function prepareAllMcqQuestionForAnswering(
            question,
            shouldShuffleAnswers
        ) {
            if (!question) {
                return question;
            }

            var originalAnswers = angular.copy(
                question.mcqAnswers || []
            );

            question.mcqOriginalAnswers = originalAnswers;
            question.mcqCorrectAnswerTexts =
                getOriginalCorrectAnswerTexts(question);
            question.mcqGeneratedTrueFalse =
                originalAnswers.length < 4;

            var displayAnswers = [];

            if (question.mcqGeneratedTrueFalse) {
                var trueIsCorrect =
                    getGeneratedTrueAnswerCorrect(
                        question,
                        originalAnswers
                    );

                displayAnswers = [
                    {
                        id: 'generated-true-' + (question.id || ''),
                        text: 'Đúng',
                        correct: trueIsCorrect,
                        chosen: false,
                        showCorrect: false,
                        revealed: false
                    },
                    {
                        id: 'generated-false-' + (question.id || ''),
                        text: 'Sai',
                        correct: !trueIsCorrect,
                        chosen: false,
                        showCorrect: false,
                        revealed: false
                    }
                ];

                /*
                 * Nếu người dùng chọn trộn đáp án ở modal,
                 * Đúng/Sai cũng sẽ được trộn vị trí.
                 */
                if (shouldShuffleAnswers === true) {
                    displayAnswers = shuffleArray(
                        displayAnswers
                    );
                }
            } else {
                displayAnswers = question.mcqAnswers || [];
            }

            angular.forEach(
                displayAnswers,
                function (answer, index) {
                    answer.label =
                        String.fromCharCode(65 + index);

                    answer.chosen = false;
                    answer.showCorrect = false;
                    answer.revealed = false;
                }
            );

            question.mcqAnswers = displayAnswers;
            question.mcqAnswered = false;
            question.mcqResult = null;
            question.mcqSelectedAnswer = null;

            return question;
        }

        function isCorrectMcqAnswer(answer) {
            if (!answer) {
                return false;
            }

            return (
                answer.correct === true ||
                answer.correct === 1 ||
                String(answer.correct).toLowerCase() === 'true'
            );
        }

        function getMcqAnswerDisplayText(answer) {
            if (!answer) {
                return '';
            }

            return (
                answer.text ||
                answer.answer ||
                answer.content ||
                answer.title ||
                answer.name ||
                ''
            );
        }

        function getOriginalCorrectAnswerTexts(question) {
            var originalAnswers =
                question.mcqOriginalAnswers || [];

            var correctAnswers =
                originalAnswers.filter(function (answer) {
                    return isCorrectMcqAnswer(answer);
                });

            /*
             * Một số câu chỉ có duy nhất một đáp án gốc
             * nhưng dữ liệu không có thuộc tính correct.
             */
            if (
                correctAnswers.length === 0 &&
                originalAnswers.length === 1
            ) {
                correctAnswers = originalAnswers.slice();
            }

            return correctAnswers
                .map(function (answer) {
                    return getMcqAnswerDisplayText(answer);
                })
                .filter(function (text) {
                    return String(text || '').trim().length > 0;
                });
        }

        /**
         * Người dùng chọn đáp án tại khu vực "Toàn bộ câu hỏi".
         */
        vm.answerAllMcqQuestion = function (
            question,
            selectedAnswer,
            event
        ) {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }

            if (
                !question ||
                !selectedAnswer ||
                question.mcqAnswered === true
            ) {
                return;
            }

            angular.forEach(
                question.mcqAnswers || [],
                function (answer) {
                    answer.chosen =
                        answer === selectedAnswer;

                    answer.showCorrect = false;
                }
            );

            question.mcqSelectedAnswer =
                selectedAnswer;

            question.mcqAnswered = true;

            question.mcqResult =
                selectedAnswer.correct === true
                    ? 'Correct'
                    : 'Wrong';

            /*
             * Câu dưới 4 phương án:
             * chỉ đánh dấu đáp án người dùng chọn.
             * Không tô Đúng/Sai và không hiện thông báo đúng/sai.
             */
            if (question.mcqGeneratedTrueFalse === true) {
                question.mcqCorrectAnswerTexts =
                    getOriginalCorrectAnswerTexts(question);

                return;
            }

            /*
             * Câu có từ 4 phương án:
             * vẫn hiển thị đáp án đúng như bình thường.
             */
            angular.forEach(
                question.mcqAnswers || [],
                function (answer) {
                    answer.showCorrect =
                        answer.correct === true;
                }
            );
        };

        vm.revealMcqChoice = function (answer) {
            if (!answer) {
                return;
            }

            answer.revealed = !answer.revealed;

            var ting = document.getElementById('ting');
            if (ting) {
                ting.pause();
                ting.currentTime = 0;
                ting.play();
            }
        };

        vm.mcqScore = 0;
        vm.mcqWrong = 0;
        vm.mcqFinished = '';

        vm.resetMcqGame = function () {
            vm.mcqScore = 0;
            vm.mcqWrong = 0;
            vm.mcqFinished = '';
        };

        vm.answerMCQ = function (answer) {
            if (!answer || !vm.currentCard || vm.currentCard.mcqAnswered === true) {
                return;
            }

            answer.chosen = true;
            vm.currentCard.mcqAnswered = true;

            angular.forEach(vm.currentCard.mcqAnswers || [], function (item) {
                if (item.correct === true) {
                    item.showCorrect = true;
                }
            });

            if (answer.correct === true) {
                vm.mcqScore = vm.mcqScore + 1;
                vm.currentCard.mcqResult = 'Correct';
            } else {
                vm.mcqWrong = vm.mcqWrong + 1;
                vm.currentCard.mcqResult = 'Wrong';
            }

            if (vm.currentPosition + 1 >= vm.questions.length) {
                vm.mcqFinished = 'Finished';
                return;
            }

            $timeout(function () {
                vm.nextCard();
            }, 800);
        };

        function openShuffleAnswersConfirmModal() {
            return modal.open({
                animation: true,
                size: 'md',
                backdrop: 'static',
                keyboard: false,
                windowClass: 'mcq-tntt-confirm-window mcq-show-all-options-window',

                template:
                '<div class="mcq-tntt-confirm-modal mcq-show-all-options-modal">' +

                '   <button type="button"' +
                '           class="mcq-tntt-confirm-close"' +
                '           ng-click="cancel()"' +
                '           aria-label="Đóng">×</button>' +

                '   <div class="mcq-tntt-confirm-cloud cloud-left">☁️</div>' +
                '   <div class="mcq-tntt-confirm-cloud cloud-right">☁️</div>' +

                '   <div class="mcq-tntt-confirm-stars">' +
                '       ⭐ ✨ 🔀 ✨ ⭐' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-badge">🔀</div>' +

                '   <div class="mcq-tntt-confirm-title">' +
                '       Tùy chọn trộn câu hỏi' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-subtitle">' +
                '       Bạn có muốn trộn cả các câu trả lời không?' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-message">' +
                '       Chọn “Có” để trộn cả câu hỏi và vị trí câu trả lời. ' +
                '       Chọn “Không” để chỉ trộn câu hỏi và giữ nguyên vị trí câu trả lời.' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-actions mcq-show-all-modal-actions">' +

                '       <button type="button"' +
                '               class="btn mcq-tntt-btn-no"' +
                '               ng-click="cancel()">' +
                '           Hủy' +
                '       </button>' +

                '       <button type="button"' +
                '               class="btn mcq-keep-order-btn"' +
                '               ng-click="choose(false)">' +
                '           Không, giữ nguyên đáp án' +
                '       </button>' +

                '       <button type="button"' +
                '               class="btn mcq-tntt-btn-yes"' +
                '               ng-click="choose(true)">' +
                '           Có, trộn câu trả lời' +
                '       </button>' +

                '   </div>' +
                '</div>',

                controller: [
                    '$scope',
                    '$uibModalInstance',

                    function ($scope, $uibModalInstance) {
                        $scope.choose = function (shouldShuffleAnswers) {
                            $uibModalInstance.close(
                                shouldShuffleAnswers === true
                            );
                        };

                        $scope.cancel = function () {
                            $uibModalInstance.dismiss('cancel');
                        };
                    }
                ]
            });
        }

        function openMcqConfirmModal(title, message) {
            var icon = title && title.indexOf('trộn') >= 0 ? '🔀' : '🎁';
            var confirmText = title && title.indexOf('trộn') >= 0 ? 'Có, trộn ngay' : 'Có, hiển thị';
            var subtitle = title && title.indexOf('trộn') >= 0 ? 'Cùng sắp xếp lại câu hỏi nhé!' : 'Mở đáp án thật cẩn thận nhé!';

            return modal.open({
                animation: true,
                size: 'md',
                backdrop: 'static',
                keyboard: false,
                windowClass: 'mcq-tntt-confirm-window',
                template:
                '<div class="mcq-tntt-confirm-modal">' +
                '   <button type="button" class="mcq-tntt-confirm-close" ng-click="cancel()" aria-label="Đóng">×</button>' +
                '   <div class="mcq-tntt-confirm-cloud cloud-left">☁️</div>' +
                '   <div class="mcq-tntt-confirm-cloud cloud-right">☁️</div>' +
                '   <div class="mcq-tntt-confirm-stars">⭐ ✨ 🌈 ✨ ⭐</div>' +
                '   <div class="mcq-tntt-confirm-badge">{{icon}}</div>' +
                '   <div class="mcq-tntt-confirm-title">{{title}}</div>' +
                '   <div class="mcq-tntt-confirm-subtitle">{{subtitle}}</div>' +
                '   <div class="mcq-tntt-confirm-message">{{message}}</div>' +
                '   <div class="mcq-tntt-confirm-actions">' +
                '       <button type="button" class="btn mcq-tntt-btn-no" ng-click="cancel()">🙈 Không</button>' +
                '       <button type="button" class="btn mcq-tntt-btn-yes" ng-click="ok()">{{confirmText}}</button>' +
                '   </div>' +
                '</div>',
                controller: ['$scope', '$uibModalInstance', function ($scope, $uibModalInstance) {
                    $scope.title = title;
                    $scope.message = message;
                    $scope.icon = icon;
                    $scope.subtitle = subtitle;
                    $scope.confirmText = confirmText;

                    $scope.ok = function () {
                        $uibModalInstance.close(true);
                    };

                    $scope.cancel = function () {
                        $uibModalInstance.dismiss('cancel');
                    };
                }]
            });
        }

        function openMcqShowAllOptionsModal() {
            return modal.open({
                animation: true,
                size: 'md',
                backdrop: 'static',
                keyboard: false,
                windowClass:
                    'mcq-tntt-confirm-window mcq-show-all-options-window',

                template:
                '<div class="mcq-tntt-confirm-modal mcq-show-all-options-modal">' +

                '   <button type="button"' +
                '           class="mcq-tntt-confirm-close"' +
                '           ng-click="cancel()"' +
                '           aria-label="Đóng">×</button>' +

                '   <div class="mcq-tntt-confirm-cloud cloud-left">☁️</div>' +
                '   <div class="mcq-tntt-confirm-cloud cloud-right">☁️</div>' +

                '   <div class="mcq-tntt-confirm-stars">' +
                '       ⭐ ✨ 🔀 ✨ ⭐' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-badge">🔀</div>' +

                '   <div class="mcq-tntt-confirm-title">' +
                '       Trộn câu trả lời' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-subtitle">' +
                '       Bạn có muốn trộn cả các câu trả lời không?' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-message">' +
                '       Chọn “Có” để trộn cả thứ tự câu hỏi và vị trí các câu trả lời. ' +
                '       Chọn “Không” để chỉ trộn thứ tự câu hỏi, còn vị trí câu trả lời được giữ nguyên.' +
                '   </div>' +

                '   <div class="mcq-tntt-confirm-actions mcq-show-all-modal-actions">' +

                '       <button type="button"' +
                '               class="btn mcq-tntt-btn-no"' +
                '               ng-click="cancel()">' +
                '           Hủy' +
                '       </button>' +

                '       <button type="button"' +
                '               class="btn mcq-keep-order-btn"' +
                '               ng-click="choose(false)">' +
                '           Không, giữ nguyên đáp án' +
                '       </button>' +

                '       <button type="button"' +
                '               class="btn mcq-tntt-btn-yes"' +
                '               ng-click="choose(true)">' +
                '           Có, trộn câu trả lời' +
                '       </button>' +

                '   </div>' +
                '</div>',

                controller: [
                    '$scope',
                    '$uibModalInstance',

                    function ($scope, $uibModalInstance) {
                        $scope.choose = function (shouldShuffleAnswers) {
                            $uibModalInstance.close(
                                shouldShuffleAnswers === true
                            );
                        };

                        $scope.cancel = function () {
                            $uibModalInstance.dismiss('cancel');
                        };
                    }
                ]
            });
        }

        function openMcqUnderFourAnswersModal() {
            return modal.open({
                animation: true,
                size: 'md',
                backdrop: 'static',
                keyboard: false,
                windowClass: 'mcq-tntt-confirm-window mcq-show-all-options-window',
                template:
                '<div class="mcq-tntt-confirm-modal mcq-show-all-options-modal">' +
                '   <button type="button" class="mcq-tntt-confirm-close" ng-click="cancel()" aria-label="Đóng">×</button>' +
                '   <div class="mcq-tntt-confirm-cloud cloud-left">☁️</div>' +
                '   <div class="mcq-tntt-confirm-cloud cloud-right">☁️</div>' +
                '   <div class="mcq-tntt-confirm-stars">⭐ ✨ 👁️ ✨ ⭐</div>' +
                '   <div class="mcq-tntt-confirm-badge">🔢</div>' +
                '   <div class="mcq-tntt-confirm-title">Câu hỏi có dưới 4 đáp án</div>' +
                '   <div class="mcq-tntt-confirm-subtitle">' +
                '       Bạn có muốn hiển thị đáp án của những câu hỏi có dưới 4 đáp án không?' +
                '   </div>' +
                '   <div class="mcq-tntt-confirm-message">' +
                '       Chọn “Có, hiển thị” để hiện các phương án của tất cả câu hỏi. ' +
                '       Chọn “Không hiển thị” để chỉ ẩn danh sách phương án của những câu có ít hơn 4 đáp án; ' +
                '       các câu có từ 4 đáp án trở lên vẫn hiển thị bình thường.' +
                '   </div>' +
                '   <div class="mcq-tntt-confirm-actions mcq-show-all-modal-actions">' +
                '       <button type="button" class="btn mcq-tntt-btn-no" ng-click="cancel()">Hủy</button>' +
                '       <button type="button" class="btn mcq-keep-order-btn" ng-click="choose(false)">' +
                '           Không hiển thị' +
                '       </button>' +
                '       <button type="button" class="btn mcq-tntt-btn-yes" ng-click="choose(true)">' +
                '           Có, hiển thị' +
                '       </button>' +
                '   </div>' +
                '</div>',
                controller: ['$scope', '$uibModalInstance', function ($scope, $uibModalInstance) {
                    $scope.choose = function (showUnderFourAnswers) {
                        $uibModalInstance.close(showUnderFourAnswers === true);
                    };

                    $scope.cancel = function () {
                        $uibModalInstance.dismiss('cancel');
                    };
                }]
            });
        }

        function getSelectedMcqTopicNames() {
            var names = [];
            var seen = {};

            function addName(value) {
                var name = String(value || '').trim();

                if (!name || seen[name]) {
                    return;
                }

                seen[name] = true;
                names.push(name);
            }

            angular.forEach(vm.selectedTopicToSearch || [], function (topic) {
                if (!topic) {
                    return;
                }

                addName(topic.name || topic.title || topic.code);
            });

            // Fallback cho trường hợp giao diện đã chuyển dữ liệu sang searchDto.
            if (names.length <= 0 &&
                vm.searchDto &&
                vm.searchDto.questionTopics) {
                angular.forEach(vm.searchDto.questionTopics, function (questionTopic) {
                    var topic = questionTopic && questionTopic.topic
                        ? questionTopic.topic
                        : questionTopic;

                    if (!topic) {
                        return;
                    }

                    addName(topic.name || topic.title || topic.code);
                });
            }

            // Fallback cuối cùng cho code cũ đang ghép tên bài vào vm.title.
            if (names.length <= 0 && vm.title) {
                addName(vm.title);
            }

            return names;
        }

        function escapeMcqPrintHtml(value) {
            return String(value == null ? '' : value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        }

        function createMcqPdfFileName(topicNames) {
            var baseName = topicNames && topicNames.length > 0
                ? topicNames.join(' - ')
                : 'CÂU HỎI MCQ';

            /*
             * Giữ nguyên tiếng Việt và khoảng trắng để tên file giống tên bài.
             * Chỉ thay các ký tự không hợp lệ trong tên file Windows/macOS.
             */
            baseName = baseName
                .replace(/[\\/:*?"<>|]+/g, '-')
                .replace(/\s+/g, ' ')
                .replace(/\s*-\s*/g, ' - ')
                .trim();

            // Tránh tên file quá dài khi chọn nhiều bài.
            if (baseName.length > 180) {
                baseName = baseName.substring(0, 180).trim();
            }

            if (!baseName) {
                baseName = 'CÂU HỎI MCQ';
            }

            return baseName;
        }

        vm.toggleAllMcqQuestions = function () {
            if (vm.showAllMcqQuestions === true) {
                vm.hideAllMcqQuestions();
                return;
            }

            if (
                !vm.rawQuestions ||
                vm.rawQuestions.length <= 0
            ) {
                toastr.warning(
                    'Chưa có dữ liệu MCQ. Hãy chọn bài và nhấn TÌM KIẾM.'
                );

                return;
            }

            /*
             * Modal hỏi:
             * Có muốn trộn cả các câu trả lời không?
             */
            openMcqShowAllOptionsModal().result.then(
                function (shouldShuffleAnswers) {
                    vm.showAllMcqQuestionsWithOption(
                        shouldShuffleAnswers
                    );
                },
                function () {
                    // Người dùng bấm Hủy.
                }
            );
        };

        vm.showAllMcqQuestionsWithOption = function (
            shouldShuffleAnswers
        ) {
            var shuffleAnswers =
                shouldShuffleAnswers === true;

            var source =
                sortMcqQuestionsByCreatedFirst(
                    vm.rawQuestions || []
                );

            /*
             * buildMcqQuestions:
             * - true: trộn các phương án gốc.
             * - false: giữ nguyên vị trí phương án gốc.
             */
            var displayQuestions =
                buildMcqQuestions(
                    source,
                    shuffleAnswers
                );

            /*
             * Trộn thứ tự câu hỏi.
             *
             * Nếu bạn chỉ muốn trộn câu hỏi trong trường hợp
             * người dùng chọn "Có", hãy giữ if này.
             */
            if (shuffleAnswers) {
                displayQuestions =
                    shuffleArray(displayQuestions);
            }

            /*
             * Chuẩn bị trạng thái chọn đáp án cho từng câu.
             * Câu dưới 4 đáp án được chuyển thành Đúng/Sai.
             */
            angular.forEach(
                displayQuestions,
                function (question) {
                    prepareAllMcqQuestionForAnswering(
                        question,
                        shuffleAnswers
                    );
                }
            );

            vm.allMcqQuestions = displayQuestions;

            vm.allMcqWasShuffled =
                shuffleAnswers;

            /*
             * Các câu dưới 4 đáp án luôn được hiển thị
             * bằng hai lựa chọn Đúng/Sai.
             */
            vm.allMcqShowUnderFourAnswers = true;

            vm.allMcqTopicNames =
                getSelectedMcqTopicNames();

            vm.showAllMcqQuestions = true;

            $timeout(function () {
                var element =
                    document.getElementById(
                        'mcq-all-questions-list'
                    );

                if (
                    element &&
                    element.scrollIntoView
                ) {
                    element.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                }
            }, 100);
        };

        vm.hideAllMcqQuestions = function () {
            vm.showAllMcqQuestions = false;
            vm.allMcqQuestions = [];
            vm.allMcqWasShuffled = false;
            vm.allMcqAnswersWereShuffled = false;
            vm.allMcqTopicNames = [];
            vm.allMcqShowUnderFourAnswers = true;
        };

        /**
         * Hàm dùng chung cho hai nút PDF:
         *
         * - exportAnswerKey = false:
         *   Xuất đúng câu hỏi/phương án đang hiển thị, không đánh dấu đáp án.
         *
         * - exportAnswerKey = true:
         *   Luôn xuất tất cả phương án và đánh dấu đáp án đúng.
         */
        function exportMcqPdf(exportAnswerKey) {
            if (vm.showAllMcqQuestions !== true ||
                !vm.allMcqQuestions ||
                vm.allMcqQuestions.length <= 0) {
                toastr.warning('Chưa có danh sách MCQ đang hiển thị để xuất PDF.');
                return;
            }

            var displayPrintContent = null;

            if (exportAnswerKey !== true) {
                displayPrintContent = document.getElementById(
                    'mcq-all-questions-print-content'
                );

                if (!displayPrintContent) {
                    toastr.error('Không tìm thấy nội dung MCQ cần xuất PDF.');
                    return;
                }
            }

            var now = new Date();

            function padNumber(value) {
                return value < 10 ? '0' + value : String(value);
            }

            var selectedTopicNames =
                vm.allMcqTopicNames && vm.allMcqTopicNames.length > 0
                    ? vm.allMcqTopicNames.slice()
                    : getSelectedMcqTopicNames();

            var basePdfTitle = createMcqPdfFileName(
                selectedTopicNames,
                now,
                padNumber
            );

            // Tên file câu hỏi giống đúng tên bài đã chọn.
            var displayPdfTitle = basePdfTitle;

            // File đáp án luôn có chữ "ĐÁP ÁN" ở ngay đầu tên.
            var answerKeyPdfTitle = 'ĐÁP ÁN - ' + basePdfTitle;

            var pdfHeadingHtml = selectedTopicNames.length > 0
                ? selectedTopicNames
                .map(function (topicName) {
                    return '<span class="mcq-pdf-topic-name">' +
                        escapeMcqPrintHtml(topicName) +
                        '</span>';
                })
                .join('')
                : '<span class="mcq-pdf-topic-name">' +
            'TOÀN BỘ CÂU HỎI MCQ' +
            '</span>';

            var currentBaseUrl = String(
                document.baseURI || $window.location.href
            )
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');

            var orderText = vm.allMcqWasShuffled
                ? 'Đã trộn câu hỏi và phương án'
                : 'Giữ nguyên thứ tự ban đầu';

            var underFourAnswersText = vm.allMcqShowUnderFourAnswers
                ? 'Hiển thị đáp án của câu có dưới 4 đáp án'
                : 'Ẩn đáp án của câu có dưới 4 đáp án';

            var displayMetaText =
                'BẢN ĐANG HIỂN THỊ - ' +
                orderText + ' - ' +
                underFourAnswersText + ' - Tổng cộng: ' +
                vm.allMcqQuestions.length +
                ' câu';

            var answerKeyMetaText =
                'BẢN ĐÁP ÁN ĐẦY ĐỦ - ' +
                orderText +
                ' - Luôn hiển thị tất cả phương án' +
                ' - Đáp án đúng được đánh dấu' +
                ' - Tổng cộng: ' +
                vm.allMcqQuestions.length +
                ' câu';

            var printStyles =
                '@page {' +
                '  size: A4 portrait;' +
                '  margin: 13mm 12mm 14mm;' +
                '}' +
                '* {' +
                '  box-sizing: border-box;' +
                '}' +
                'html, body {' +
                '  margin: 0;' +
                '  padding: 0;' +
                '  background: #ffffff;' +
                '  color: #172033;' +
                '  font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;' +
                '  font-size: 12pt;' +
                '  -webkit-print-color-adjust: exact !important;' +
                '  print-color-adjust: exact !important;' +
                '}' +
                '.mcq-pdf-document {' +
                '  width: 100%;' +
                '}' +
                '.mcq-pdf-title {' +
                '  margin: 0 0 7px;' +
                '  color: #253b80;' +
                '  font-size: 19pt;' +
                '  line-height: 1.28;' +
                '  text-align: center;' +
                '  overflow-wrap: anywhere;' +
                '}' +
                '.mcq-pdf-topic-name {' +
                '  display: block;' +
                '  margin: 0 0 3px;' +
                '}' +
                '.mcq-pdf-topic-name:last-child {' +
                '  margin-bottom: 0;' +
                '}' +
                '.mcq-pdf-meta {' +
                '  margin: 0 0 18px;' +
                '  color: #58657a;' +
                '  font-size: 10.5pt;' +
                '  line-height: 1.45;' +
                '  text-align: center;' +
                '}' +
                '.mcq-answer-key-banner {' +
                '  margin: 0 0 14px;' +
                '  padding: 10px 12px;' +
                '  border: 2px solid #2f855a;' +
                '  border-radius: 7px;' +
                '  background: #ecfdf3;' +
                '  color: #17643d;' +
                '  font-size: 11pt;' +
                '  font-weight: 800;' +
                '  text-align: center;' +
                '}' +
                '.mcq-all-status {' +
                '  display: flex;' +
                '  justify-content: space-between;' +
                '  gap: 12px;' +
                '  margin: 0 0 14px;' +
                '  padding: 10px 12px;' +
                '  border: 1px solid #b9c8e8;' +
                '  border-radius: 7px;' +
                '  background: #eef4ff;' +
                '  color: #263d78;' +
                '  font-size: 10.5pt;' +
                '}' +
                '.mcq-all-question-card {' +
                '  break-inside: avoid-page;' +
                '  page-break-inside: avoid;' +
                '  margin: 0 0 13px;' +
                '  padding: 13px 14px;' +
                '  border: 1px solid #cfd7e6;' +
                '  border-radius: 8px;' +
                '  background: #ffffff;' +
                '}' +
                '.mcq-all-question-header {' +
                '  margin: 0 0 8px;' +
                '}' +
                '.mcq-all-question-number {' +
                '  display: inline-block;' +
                '  padding: 4px 10px;' +
                '  border-radius: 999px;' +
                '  background: #4256b5;' +
                '  color: #ffffff;' +
                '  font-size: 10.5pt;' +
                '  font-weight: 700;' +
                '}' +
                '.mcq-all-passage {' +
                '  color: #251f1a;' +
                '  font-size: 13pt;' +
                '  font-weight: 700;' +
                '  line-height: 1.45;' +
                '  overflow-wrap: anywhere;' +
                '}' +
                '.mcq-all-passage p:first-child {' +
                '  margin-top: 0;' +
                '}' +
                '.mcq-all-passage p:last-child {' +
                '  margin-bottom: 0;' +
                '}' +
                '.mcq-all-question-text {' +
                '  margin-top: 8px;' +
                '  padding: 8px 10px;' +
                '  border-left: 4px solid #e4b42b;' +
                '  background: #fff9e8;' +
                '  color: #253b80;' +
                '  font-size: 11.5pt;' +
                '  font-weight: 700;' +
                '  line-height: 1.4;' +
                '}' +
                '.mcq-all-original-correct {' +
                '  margin-top: 10px;' +
                '  padding: 9px 10px;' +
                '  border: 1px solid #7bc79a;' +
                '  border-left: 4px solid #2f855a;' +
                '  border-radius: 6px;' +
                '  background: #ecfdf3;' +
                '  color: #14532d;' +
                '  break-inside: avoid;' +
                '  page-break-inside: avoid;' +
                '}' +
                '.mcq-all-original-correct-title {' +
                '  margin: 0 0 5px;' +
                '  color: #166534;' +
                '  font-size: 10.5pt;' +
                '  font-weight: 900;' +
                '  line-height: 1.35;' +
                '  text-transform: uppercase;' +
                '}' +
                '.mcq-all-original-correct-list {' +
                '  margin: 0;' +
                '  padding-left: 20px;' +
                '}' +
                '.mcq-all-original-correct-item {' +
                '  margin: 3px 0;' +
                '  font-size: 11pt;' +
                '  font-weight: 700;' +
                '  line-height: 1.4;' +
                '  overflow-wrap: anywhere;' +
                '}' +
                '.mcq-all-answer-list {' +
                '  display: grid;' +
                '  grid-template-columns: repeat(2, minmax(0, 1fr));' +
                '  gap: 7px;' +
                '  margin-top: 10px;' +
                '}' +
                '.mcq-all-answer-item {' +
                '  display: flex;' +
                '  align-items: flex-start;' +
                '  gap: 7px;' +
                '  min-height: 38px;' +
                '  padding: 8px 9px;' +
                '  border: 1px solid #d9dfeb;' +
                '  border-radius: 6px;' +
                '  background: #f8faff;' +
                '  color: #243047;' +
                '  line-height: 1.35;' +
                '  overflow-wrap: anywhere;' +
                '}' +
                '.mcq-all-answer-label {' +
                '  flex: 0 0 auto;' +
                '  color: #4f46a8;' +
                '  font-weight: 800;' +
                '}' +
                '.mcq-all-answer-text {' +
                '  min-width: 0;' +
                '}' +
                '.mcq-answer-key-correct {' +
                '  border: 2px solid #2f855a !important;' +
                '  background: #dcfce7 !important;' +
                '  color: #14532d !important;' +
                '  font-weight: 700;' +
                '}' +
                '.mcq-answer-key-correct .mcq-all-answer-label {' +
                '  color: #166534 !important;' +
                '}' +
                '.mcq-answer-key-badge {' +
                '  display: inline-block;' +
                '  flex: 0 0 auto;' +
                '  margin-left: auto;' +
                '  padding: 2px 6px;' +
                '  border: 1px solid #2f855a;' +
                '  border-radius: 999px;' +
                '  background: #ffffff;' +
                '  color: #166534;' +
                '  font-size: 8.5pt;' +
                '  font-weight: 900;' +
                '  white-space: nowrap;' +
                '}' +
                '.mcq-all-empty {' +
                '  padding: 12px;' +
                '  border: 1px solid #b9c8e8;' +
                '  border-radius: 6px;' +
                '  background: #f8faff;' +
                '}' +
                'img {' +
                '  max-width: 100% !important;' +
                '  height: auto !important;' +
                '}' +
                'table {' +
                '  max-width: 100% !important;' +
                '  border-collapse: collapse;' +
                '}' +
                '@media print {' +
                '  a {' +
                '    color: inherit;' +
                '    text-decoration: none;' +
                '  }' +
                '}';

            function buildFullAnswerKeyHtml() {
                var parts = [];

                parts.push(
                    '<div class="mcq-answer-key-banner">' +
                    '✓ TẤT CẢ PHƯƠNG ÁN ĐƯỢC HIỂN THỊ — ' +
                    'ĐÁP ÁN ĐÚNG ĐƯỢC ĐÁNH DẤU MÀU XANH' +
                    '</div>'
                );

                angular.forEach(
                    vm.allMcqQuestions,
                    function (question, questionIndex) {
                        if (!question) {
                            return;
                        }

                        parts.push('<div class="mcq-all-question-card">');
                        parts.push(
                            '<div class="mcq-all-question-header">' +
                            '<span class="mcq-all-question-number">' +
                            'Câu ' + (questionIndex + 1) +
                            '</span>' +
                            '</div>'
                        );

                        /*
                         * question.question đang được giao diện gốc hiển thị bằng
                         * ng-bind-html, vì vậy giữ nguyên HTML để ảnh, đoạn văn,
                         * bảng và định dạng tiếp tục xuất hiện trong bản PDF.
                         */
                        parts.push(
                            '<div class="mcq-all-passage">' +
                            String(question.question || '') +
                            '</div>'
                        );

                        if (question.pronounce) {
                            parts.push(
                                '<div class="mcq-all-question-text">' +
                                escapeMcqPrintHtml(question.pronounce) +
                                '</div>'
                            );
                        }

                        var answers = question.mcqAnswers || [];

                        if (answers.length > 0) {
                            parts.push('<div class="mcq-all-answer-list">');

                            angular.forEach(
                                answers,
                                function (answer, answerIndex) {
                                    if (!answer) {
                                        return;
                                    }

                                    var answerLabel = answer.label ||
                                        String.fromCharCode(65 + answerIndex);
                                    var isCorrect = answer.correct === true;
                                    var correctClass = isCorrect
                                        ? ' mcq-answer-key-correct'
                                        : '';

                                    parts.push(
                                        '<div class="mcq-all-answer-item' +
                                        correctClass +
                                        '">' +
                                        '<span class="mcq-all-answer-label">' +
                                        escapeMcqPrintHtml(answerLabel) +
                                        '.</span>' +
                                        '<span class="mcq-all-answer-text">' +
                                        escapeMcqPrintHtml(answer.text || '') +
                                        '</span>' +
                                        (
                                            isCorrect
                                                ? '<span class="mcq-answer-key-badge">' +
                                            '✓ ĐÁP ÁN ĐÚNG' +
                                            '</span>'
                                                : ''
                                        ) +
                                        '</div>'
                                    );
                                }
                            );

                            parts.push('</div>');

                            /*
                             * Chỉ bản PDF "XUẤT ĐÁP ÁN" dùng hàm này.
                             * Với câu dưới 4 phương án đã được đổi thành
                             * Đúng/Sai, in thêm đáp án đúng gốc giống phần:
                             * <div class="mcq-all-original-correct-title">
                             * trên giao diện.
                             */
                            if (question.mcqGeneratedTrueFalse === true) {
                                var originalCorrectAnswerTexts =
                                    question.mcqCorrectAnswerTexts ||
                                    getOriginalCorrectAnswerTexts(question);

                                if (
                                    originalCorrectAnswerTexts &&
                                    originalCorrectAnswerTexts.length > 0
                                ) {
                                    parts.push(
                                        '<div class="mcq-all-original-correct">' +
                                        '<div class="mcq-all-original-correct-title">' +
                                        'ĐÁP ÁN ĐÚNG GỐC' +
                                        '</div>' +
                                        '<ul class="mcq-all-original-correct-list">'
                                    );

                                    angular.forEach(
                                        originalCorrectAnswerTexts,
                                        function (correctAnswerText) {
                                            parts.push(
                                                '<li class="mcq-all-original-correct-item">' +
                                                escapeMcqPrintHtml(
                                                    correctAnswerText || ''
                                                ) +
                                                '</li>'
                                            );
                                        }
                                    );

                                    parts.push('</ul></div>');
                                }
                            }
                        } else {
                            parts.push(
                                '<div class="mcq-all-empty">' +
                                'Câu hỏi này không có phương án trả lời.' +
                                '</div>'
                            );
                        }

                        parts.push('</div>');
                    }
                );

                return parts.join('');
            }

            function buildPrintDocumentHtml(
                documentTitle,
                metaText,
                contentHtml
            ) {
                return (
                    '<!DOCTYPE html>' +
                    '<html lang="vi">' +
                    '<head>' +
                    '<meta charset="UTF-8">' +
                    '<meta name="viewport" ' +
                    'content="width=device-width, initial-scale=1.0">' +
                    '<base href="' + currentBaseUrl + '">' +
                    '<title>' +
                    escapeMcqPrintHtml(documentTitle) +
                    '</title>' +
                    '<style>' + printStyles + '</style>' +
                    '</head>' +
                    '<body>' +
                    '<main class="mcq-pdf-document">' +
                    '<h1 class="mcq-pdf-title">' +
                    pdfHeadingHtml +
                    '</h1>' +
                    '<div class="mcq-pdf-meta">' +
                    escapeMcqPrintHtml(metaText) +
                    '</div>' +
                    contentHtml +
                    '</main>' +
                    '</body>' +
                    '</html>'
                );
            }

            /*
             * In bằng iframe ẩn trong chính trang hiện tại.
             *
             * Không mở popup about:blank, vì Chrome có thể giữ tham chiếu tới
             * tài liệu trắng ban đầu và đưa chính trang trắng đó vào preview.
             * Iframe được nạp đầy đủ HTML, CSS, ảnh và font trước khi print().
             */
            function loadAndPrintDocument(
                documentTitle,
                metaText,
                contentHtml
            ) {
                var htmlDocument = buildPrintDocumentHtml(
                    documentTitle,
                    metaText,
                    contentHtml
                );

                var oldFrame = document.getElementById(
                    'mcq-hidden-print-frame'
                );

                if (oldFrame && oldFrame.parentNode) {
                    oldFrame.parentNode.removeChild(oldFrame);
                }

                var printFrame = document.createElement('iframe');
                printFrame.id = 'mcq-hidden-print-frame';
                printFrame.setAttribute('aria-hidden', 'true');
                printFrame.setAttribute('tabindex', '-1');
                printFrame.style.position = 'fixed';
                printFrame.style.right = '0';
                printFrame.style.bottom = '0';
                printFrame.style.width = '1px';
                printFrame.style.height = '1px';
                printFrame.style.border = '0';
                printFrame.style.opacity = '0';
                printFrame.style.pointerEvents = 'none';
                printFrame.style.zIndex = '-1';

                var printStarted = false;
                var frameLoaded = false;
                var cleanedUp = false;
                var cleanupTimer = null;
                var originalPageTitle = document.title;
                var pageTitleWasChanged = false;

                function cleanupPrintFrame() {
                    if (cleanedUp) {
                        return;
                    }

                    cleanedUp = true;

                    if (cleanupTimer) {
                        $window.clearTimeout(cleanupTimer);
                    }

                    if (pageTitleWasChanged) {
                        document.title = originalPageTitle;
                        pageTitleWasChanged = false;
                    }

                    $window.setTimeout(function () {
                        if (printFrame && printFrame.parentNode) {
                            printFrame.parentNode.removeChild(printFrame);
                        }
                    }, 300);
                }

                function runAfterPaint(frameWindow, callback) {
                    var requestFrame =
                        frameWindow.requestAnimationFrame ||
                        $window.requestAnimationFrame;

                    if (requestFrame) {
                        requestFrame.call(frameWindow, function () {
                            requestFrame.call(frameWindow, function () {
                                // Cho Chrome thêm thời gian phân trang A4.
                                $window.setTimeout(callback, 500);
                            });
                        });
                    } else {
                        $window.setTimeout(callback, 900);
                    }
                }

                function startPrint(frameWindow) {
                    if (printStarted) {
                        return;
                    }

                    printStarted = true;

                    runAfterPaint(frameWindow, function () {
                        try {
                            /*
                             * Chrome có thể lấy tên file từ title của iframe
                             * hoặc title của trang cha. Gán cả hai ngay trước
                             * khi in để tên Save as PDF luôn đúng.
                             */
                            if (frameWindow.document) {
                                frameWindow.document.title = documentTitle;
                            }

                            document.title = documentTitle;
                            pageTitleWasChanged = true;

                            frameWindow.focus();
                            frameWindow.print();
                        } catch (printError) {
                            cleanupPrintFrame();
                            toastr.error(
                                'Không thể mở hộp thoại in PDF. ' +
                                'Vui lòng tải lại trang và thử lại.'
                            );
                        }
                    });
                }

                function waitForResources(frameWindow, frameDocument) {
                    var images = frameDocument.images || [];
                    var pendingImages = 0;
                    var resourcesFinished = false;

                    function finishResources() {
                        if (resourcesFinished) {
                            return;
                        }

                        resourcesFinished = true;

                        if (
                            frameDocument.fonts &&
                            frameDocument.fonts.ready &&
                            typeof frameDocument.fonts.ready.then === 'function'
                        ) {
                            frameDocument.fonts.ready.then(
                                function () {
                                    startPrint(frameWindow);
                                },
                                function () {
                                    startPrint(frameWindow);
                                }
                            );
                        } else {
                            startPrint(frameWindow);
                        }
                    }

                    function imageFinished() {
                        pendingImages -= 1;

                        if (pendingImages <= 0) {
                            finishResources();
                        }
                    }

                    for (
                        var imageIndex = 0;
                        imageIndex < images.length;
                        imageIndex++
                    ) {
                        if (!images[imageIndex].complete) {
                            pendingImages += 1;
                            images[imageIndex].addEventListener(
                                'load',
                                imageFinished,
                                { once: true }
                            );
                            images[imageIndex].addEventListener(
                                'error',
                                imageFinished,
                                { once: true }
                            );
                        }
                    }

                    if (pendingImages <= 0) {
                        finishResources();
                    }

                    // Ảnh lỗi không được làm treo chức năng in.
                    $window.setTimeout(finishResources, 6000);
                }

                function onFrameLoaded() {
                    if (frameLoaded) {
                        return;
                    }

                    var frameWindow = printFrame.contentWindow;
                    var frameDocument =
                        printFrame.contentDocument ||
                        (frameWindow && frameWindow.document);

                    if (
                        !frameWindow ||
                        !frameDocument ||
                        !frameDocument.body ||
                        !frameDocument.querySelector('.mcq-pdf-document')
                    ) {
                        return;
                    }

                    frameLoaded = true;
                    frameWindow.onafterprint = cleanupPrintFrame;

                    waitForResources(frameWindow, frameDocument);

                    /*
                     * onafterprint đôi khi không chạy nếu người dùng hủy.
                     * Timer này chỉ dọn iframe, không đóng hay thay đổi trang.
                     */
                    cleanupTimer = $window.setTimeout(
                        cleanupPrintFrame,
                        120000
                    );
                }

                printFrame.addEventListener('load', onFrameLoaded);
                document.body.appendChild(printFrame);

                /*
                 * srcdoc là tài liệu riêng hoàn chỉnh nhưng không tạo popup.
                 * Chrome sẽ in contentWindow của iframe thay vì about:blank.
                 */
                if ('srcdoc' in printFrame) {
                    printFrame.srcdoc = htmlDocument;
                } else {
                    var frameDocument =
                        printFrame.contentDocument ||
                        printFrame.contentWindow.document;

                    frameDocument.open();
                    frameDocument.write(htmlDocument);
                    frameDocument.close();

                    $window.setTimeout(onFrameLoaded, 500);
                }

                /*
                 * Fallback nếu extension hoặc trình duyệt không phát load.
                 */
                $window.setTimeout(onFrameLoaded, 1500);
            }

            if (exportAnswerKey === true) {
                /*
                 * Bản đáp án được dựng trực tiếp từ dữ liệu để luôn có đủ
                 * phương án, kể cả khi giao diện đang ẩn câu dưới 4 đáp án.
                 */
                loadAndPrintDocument(
                    answerKeyPdfTitle,
                    answerKeyMetaText,
                    buildFullAnswerKeyHtml()
                );

                toastr.info(
                    'Đang chuẩn bị bản đáp án đầy đủ. ' +
                    'Đáp án đúng được đánh dấu màu xanh.'
                );
            } else {
                /*
                 * Bản câu hỏi lấy nguyên DOM đang hiển thị và không thêm
                 * bất kỳ dấu hiệu nào cho đáp án đúng.
                 */
                loadAndPrintDocument(
                    displayPdfTitle,
                    displayMetaText,
                    displayPrintContent.innerHTML
                );

                toastr.info(
                    'Đang chuẩn bị bản câu hỏi. ' +
                    'Vui lòng chờ nội dung tải xong trước khi hộp thoại in mở.'
                );
            }
        }

        vm.printAllMcqQuestionsPdf = function () {
            exportMcqPdf(false);
        };

        vm.printAllMcqAnswersPdf = function () {
            exportMcqPdf(true);
        };

        vm.confirmShowMcqAnswer = function () {
            openMcqConfirmModal(
                'Xác nhận hiển thị đáp án',
                'Bạn có thật sự muốn hiển thị đáp án không?'
            ).result.then(function () {
                vm.showMcqAnswer();
            }, function () {});
        };

        vm.confirmShuffleMcqQuestions = function () {
            return vm.doShuffle();
        };

        vm.shuffleMcqQuestions = function (shouldShuffleAnswers) {
            if (!vm.rawQuestions || vm.rawQuestions.length === 0) {
                toastr.warning(
                    'Chưa có dữ liệu MCQ để trộn.'
                );

                return false;
            }

            var shuffleAnswers = shouldShuffleAnswers === true;

            /*
             * buildMcqQuestions(..., true):
             * Trộn vị trí đáp án.
             *
             * buildMcqQuestions(..., false):
             * Giữ nguyên vị trí đáp án.
             */
            vm.questions = buildMcqQuestions(
                vm.rawQuestions,
                shuffleAnswers
            );

            // Câu hỏi luôn được trộn.
            shuffleArray(vm.questions);

            vm.questions1 = [];

            vm.currentPosition = 0;
            vm.currentPosition1 = 0;

            vm.currentCard =
                vm.questions.length > 0
                    ? vm.questions[0]
                    : {};

            vm.currentCard1 = {};

            vm.showMcqQuestion = false;

            vm.resetMcqGame();
            vm.scrollToMcqTop();

            return true;
        };

        vm.showMcqAnswer = function () {
            if (!vm.currentCard || !vm.currentCard.mcqAnswers) {
                return;
            }

            vm.showMcqQuestion = true;
            vm.currentCard.mcqAnswered = true;
            vm.currentCard.mcqRevealMode = true;

            angular.forEach(vm.currentCard.mcqAnswers, function (answer) {
                answer.showCorrect = (answer.correct === true);
            });

            if (applause) {
                applause.pause();
                applause.currentTime = 0;
                applause.play();
            }
        };

        vm.mcqPassageFontSize = 40;   // đoạn Kinh Thánh / đoạn lớn
        vm.mcqQuestionFontSize = 40;  // câu hỏi nhỏ
        vm.mcqAnswerFontSize = 40;    // đáp án

        vm.changeMcqFontSize = function () {
            if (!vm.mcqPassageFontSize || vm.mcqPassageFontSize < 20) {
                vm.mcqPassageFontSize = 20;
            }

            if (!vm.mcqQuestionFontSize || vm.mcqQuestionFontSize < 12) {
                vm.mcqQuestionFontSize = 12;
            }

            if (!vm.mcqAnswerFontSize || vm.mcqAnswerFontSize < 12) {
                vm.mcqAnswerFontSize = 12;
            }
        };

        vm.scrollToMcqTop = function () {
            function scrollWhenReady(retry) {
                $timeout(function () {
                    var el = document.getElementById(
                        vm.mode.id == 14 ? 'guess-word-question-area' : 'mcq-game-top'
                    );

                    if (!el) {
                        if (retry < 10) {
                            scrollWhenReady(retry + 1);
                        }
                        return;
                    }

                    var top = el.getBoundingClientRect().top + window.pageYOffset;

                    if (vm.mode.id == 14) {
                        top = top - 15;
                    }

                    // Cách 1: browser mới
                    if (document.scrollingElement) {
                        document.scrollingElement.scrollTo({
                            top: top,
                            behavior: 'smooth'
                        });
                    }

                    // Cách 2: fallback cho browser cũ / Angular template
                    $('html, body').animate({
                        scrollTop: top
                    }, 350);

                }, 150);
            }

            scrollWhenReady(0);
        };
        // end MCQs

        var gapMobileControlTimer = null;

        function updateGapMobileControlsPosition() {
            var isMobile = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
            var el = document.querySelector('.gap-mobile-fixed-audio-controls');

            if (!el || !isMobile) {
                return;
            }

            var controlHeight = el.offsetHeight || 65;
            var gap = 10;
            var topValue = 12;

            if (window.visualViewport) {
                var viewport = window.visualViewport;

                // Mép dưới thật của vùng nhìn thấy, đã trừ keyboard
                topValue = viewport.offsetTop + viewport.height - controlHeight - gap;

                // Không cho tụt xuống quá thấp
                var maxTop = window.innerHeight - controlHeight - gap;

                if (topValue > maxTop) {
                    topValue = maxTop;
                }

                // Không cho chui lên quá cao
                if (topValue < 8) {
                    topValue = 8;
                }
            } else {
                topValue = window.innerHeight - controlHeight - gap;
            }

            el.style.top = topValue + 'px';
            el.style.bottom = 'auto';
        }

        function moveGapMobileControlsToBody() {
            var el = document.querySelector('.gap-mobile-fixed-audio-controls');

            if (!el) {
                return;
            }

            if (el.parentNode !== document.body) {
                document.body.appendChild(el);
            }

            updateGapMobileControlsPosition();
        }

        function startGapMobileControlPositionLoop() {
            stopGapMobileControlPositionLoop();

            gapMobileControlTimer = setInterval(function () {
                moveGapMobileControlsToBody();
                updateGapMobileControlsPosition();
            }, 120);

            setTimeout(function () {
                stopGapMobileControlPositionLoop();
                updateGapMobileControlsPosition();
            }, 1800);
        }

        function stopGapMobileControlPositionLoop() {
            if (gapMobileControlTimer) {
                clearInterval(gapMobileControlTimer);
                gapMobileControlTimer = null;
            }
        }

        $timeout(function () {
            moveGapMobileControlsToBody();
            updateGapMobileControlsPosition();
        }, 500);

        window.addEventListener('resize', updateGapMobileControlsPosition, true);
        window.addEventListener('orientationchange', updateGapMobileControlsPosition, true);
        window.addEventListener('scroll', updateGapMobileControlsPosition, true);

        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', updateGapMobileControlsPosition);
            window.visualViewport.addEventListener('scroll', updateGapMobileControlsPosition);
        }

        document.addEventListener('focusin', function () {
            $timeout(function () {
                moveGapMobileControlsToBody();
                startGapMobileControlPositionLoop();
            }, 50);
        }, true);

        document.addEventListener('focusout', function () {
            $timeout(function () {
                updateGapMobileControlsPosition();
            }, 200);
        }, true);

        document.addEventListener('touchstart', function () {
            updateGapMobileControlsPosition();
        }, true);

        $scope.$on('$destroy', function () {
            stopGapMobileControlPositionLoop();

            window.removeEventListener('resize', updateGapMobileControlsPosition, true);
            window.removeEventListener('orientationchange', updateGapMobileControlsPosition, true);
            window.removeEventListener('scroll', updateGapMobileControlsPosition, true);

            if (window.visualViewport) {
                window.visualViewport.removeEventListener('resize', updateGapMobileControlsPosition);
                window.visualViewport.removeEventListener('scroll', updateGapMobileControlsPosition);
            }
        });
    }

})();
