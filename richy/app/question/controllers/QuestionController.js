/**
 * Created by nguyen the dat on 23/4/2018.
 */
(function () {
    'use strict';

    angular.module('Hrm.Question').controller('QuestionController', QuestionController);

    QuestionController.$inject = [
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
        // 'Pubnub'
        // 'pubnub.angular.service'
        // 'dndLists'
        // 'ngSanitize',
        
    ];
    
    /**
     * Filters an array of drop effects using a HTML5 effectAllowed string.
     */
    function filterEffects(effects, effectAllowed) {
        if (effectAllowed == 'all') return effects;
        return effects.filter(function(effect) {
            return effectAllowed.toLowerCase().indexOf(effect) != -1;
        });
    }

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
                    // border: '1px solid red',
                    // backgroundColor: 'lightgrey',
                    cursor: 'all-scroll'
                    // 'z-index': 2
                });

                element.on('mousedown', function(event) {
                    // Prevent default dragging of selected content
                    // event.preventDefault();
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
                            //$(iElement).click(function(event) {
                            //  ul.css({
                            //    position: "fixed",
                            //    display: "block",
                            //    left: event.clientX + 'px',
                            //    top: event.clientY + 'px'
                            //  });
                            //  last = event.timeStamp;
                            //});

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

    // Rightclick directive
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

    function QuestionController($rootScope, $scope, toastr, $timeout, settings, utils, modal, service, $location,$stateParams,$window,blockUI,$sce,$cookies,topicService) {
        $scope.$on('$viewContentLoaded', function () {
            // initialize core components
            App.initAjax();
        });

        // set sidebar closed and body solid layout mode
        $rootScope.settings.layout.pageContentWhite = true;
        $rootScope.settings.layout.pageBodySolid = false;
        $rootScope.settings.layout.pageSidebarClosed = false;

        var vm = this;


        window.addEventListener('beforeunload', function (e) {
            // Cancel the event
            e.preventDefault(); // If you prevent default behavior in Mozilla Firefox prompt will always be shown
            // Chrome requires returnValue to be set
            e.returnValue = '';
        });


        vm.currentUser = JSON.parse($cookies.getAll()["education.user"]);
        vm.canManageFullFlashCards = settings.isAdmin === true;
        vm.canDeleteFlashCards = vm.canManageFullFlashCards || (vm.currentUser.roles || []).some(function (role) {
            return role.name === 'ROLE_USER';
        });
        vm.flashCardTextLimits = {question: 200, pronounce: 200, motherTongue: 500, description: 2000};
        vm.descriptionLength = function (value) {
            var element = document.createElement('template');
            element.innerHTML = value || '';
            return (element.content.textContent || '').length;
        };
        vm.flashCardTextError = function (card) {
            if (!card || !card.question || !card.question.trim()) { return 'Vui lòng nhập từ cần lưu.'; }
            if (card.question.trim().length > vm.flashCardTextLimits.question) { return 'Word vượt quá 200 ký tự.'; }
            if ((card.pronounceUk || '').length > 200) { return 'IPA Anh–Anh vượt quá 200 ký tự.'; }
            if ((card.pronounceUs || '').length > 200) { return 'IPA Anh–Mỹ vượt quá 200 ký tự.'; }
            if ((card.pronounce || '').length > vm.flashCardTextLimits.pronounce) { return 'Phiên âm vượt quá 200 ký tự.'; }
            if ((card.motherTongue || '').length > vm.flashCardTextLimits.motherTongue) { return 'Nghĩa tiếng Việt vượt quá 500 ký tự.'; }
            if (vm.canManageFullFlashCards && vm.descriptionLength(card.description) > vm.flashCardTextLimits.description) {
                return 'Description vượt quá 2.000 ký tự nội dung.';
            }
            return '';
        };
        vm.loadVocabularyUsage = function () {
            if (!service.getVocabularyUsage) { return; }
            vm.vocabularyUsageError = '';
            return service.getVocabularyUsage().then(function (data) {
                vm.vocabularyUsage = data;
            }, function () {
                vm.vocabularyUsageError = 'Chưa tải được hạn mức từ vựng. Bạn có thể thử lại; máy chủ vẫn kiểm tra hạn mức khi lưu.';
            });
        };
        vm.loadVocabularyUsage();
        // console.log(vm.currentUser);
        
        vm.question = {};
        vm.questions = [];
        vm.selectedQuestions = [];
        vm.pageIndex = 1;
        vm.pageSize = 10000;
        vm.searchDto = {};        
        vm.answer = null;
        vm.answers = [];

        vm.type = {id: 1, name: "Multiple Choices", notice: "T/F/NG or Y/N/NG is also multiple choice question"};
        vm.types = [
            {id: 1, name: "Multiple Choices", notice: "T/F/NG or Y/N/NG is also multiple choice question"},
            {id: 2, name: "Filling Gaps", notice: "Fill words in gaps"},
            {id: 3, name: "Filling Gaps Enter", notice: "Fill A-G in gaps"},
            {id: 4, name: "Matching Heading", notice: "Drag and Drop"}
        ];
        //1:writing; 2: wimpy kid; 3: idiom - expression; 4: other

        vm.status = {id: 3, name: "Tất cả (no listening)"};
        vm.statuses = [
            // {id: 1, name: "Chưa thuộc"},
            // {id: 2, name: "Thuộc"},
            {id: 3, name: "Tất cả (no listening)"},
            {id: 4, name:"Đánh dấu"},
            {id: 5, name: "Listening"},
            // {id: 3, name:"Tất cả"}
        ];

        vm.searchDto.upper = 100;
        vm.searchDto.lower = 0;
        vm.searchDto.type = 100;
        vm.searchDto.pageSize = 5;
        vm.searchDto.pageIndex = 1;
        vm.searchDto.findExactWord = true;
        vm.currentPosition = 0;
        vm.currentCard = {};

        vm.ieltsWritingTests = [];

        vm.ieltsReadingTests = [];
        vm.ieltsReadingTest = {
            questionType: {
                code: 'IELTSRT',
                id: 11,
                name: 'IELTS Writing Test',
                textSearch: null
            },
            type: 0,
            status: 1,
            questionTopics: [],
            countWords: 0,
            ordinalNumber: 1,
            subQuestions: []
        };  //create a new test

        vm.totalCard = 0;
        vm.showListFlashCard = true;
        vm.showLevelTable = false;
        vm.levelTableLoading = false;
        vm.levelTableWords = [];
        vm.selectedFlashCardIds = {};
        vm.flashCardDeleteBusy = false;
        vm.flashCardDeleteConfirmOpen = false;
        vm.flashCardsLoading = false;

        vm.isListeningFlashCardList = function () {
            return !!vm.status && vm.status.id === 5 && vm.searchDto.status === 5;
        };

        function getSelectableFlashCards() {
            if (vm.flashCardsLoading) {
                return [];
            }
            return (vm.questions || []).filter(function (item) {
                return item && item.id && !item._rowSaving && !item._levelSaving;
            });
        }

        vm.getSelectedFlashCards = function () {
            return getSelectableFlashCards().filter(function (item) {
                return vm.selectedFlashCardIds[item.id] === true;
            });
        };

        vm.allFlashCardsSelected = function () {
            var cards = getSelectableFlashCards();
            return cards.length > 0 && cards.length === vm.getSelectedFlashCards().length;
        };

        vm.toggleAllFlashCards = function () {
            if (vm.flashCardDeleteBusy || vm.flashCardDeleteConfirmOpen) {
                return;
            }
            var selectAll = !vm.allFlashCardsSelected();
            vm.selectedFlashCardIds = {};
            angular.forEach(getSelectableFlashCards(), function (item) {
                if (selectAll) {
                    vm.selectedFlashCardIds[item.id] = true;
                }
            });
        };

        function confirmDeleteFlashCards(cards) {
            if (!cards.length || vm.flashCardDeleteBusy || vm.flashCardDeleteConfirmOpen) {
                return;
            }
            // Snapshot the visible selection before opening the confirmation dialog.
            cards = cards.map(function (item) {
                return {id: item.id, question: item.question, motherTongue: item.motherTongue};
            });
            vm.flashCardDeleteConfirmOpen = true;
            var modalInstance = modal.open({
                animation: true,
                templateUrl: 'confirm_delete_flashcards_modal.html',
                scope: $scope,
                size: 'md',
                controller: ['$scope', function (confirmScope) {
                    confirmScope.flashCardsToDelete = cards;
                }]
            });

            modalInstance.result.then(function (confirm) {
                vm.flashCardDeleteConfirmOpen = false;
                if (confirm !== 'yes') {
                    return;
                }
                vm.flashCardDeleteBusy = true;
                vm.flashCardDeleteCompleted = 0;
                vm.flashCardDeleteTotal = cards.length;
                blockUI.start();
                var deletedCount = 0;
                var failedCount = 0;

                function deleteNext(index) {
                    vm.flashCardDeleteCompleted = index;
                    if (index < cards.length) {
                        // Use the existing API sequentially and inspect its boolean result.
                        service.deleteObject(cards[index].id).then(function (deleted) {
                            if (deleted === true) {
                                deletedCount++;
                            } else {
                                failedCount++;
                            }
                            deleteNext(index + 1);
                        }, function () {
                            failedCount++;
                            deleteNext(index + 1);
                        });
                        return;
                    }

                    vm.flashCardDeleteBusy = false;
                    blockUI.stop();
                    if (failedCount > 0) {
                        toastr.error('Không thể xóa ' + failedCount + ' thẻ. Vui lòng thử lại.');
                    }
                    if (deletedCount > 0) {
                        vm.loadVocabularyUsage();
                        toastr.success('Đã xóa ' + deletedCount + ' flashcard.');
                        var remaining = Math.max(0, vm.searchDto.totalItems - deletedCount);
                        var lastPage = Math.max(1, Math.ceil(remaining / vm.searchDto.pageSize));
                        vm.searchDto.pageIndex = Math.min(vm.searchDto.pageIndex, lastPage);
                        vm.getPageFlashCard();
                        if (vm.showLevelTable) {
                            vm.loadLevelTable();
                        }
                    }
                }

                deleteNext(0);
            }, function () {
                vm.flashCardDeleteConfirmOpen = false;
            });
        }

        vm.deleteListeningCard = function (item) {
            if (!vm.isListeningFlashCardList() || !item || item.status !== 5) {
                return;
            }
            var cards = getSelectableFlashCards().filter(function (card) {
                return card === item;
            });
            confirmDeleteFlashCards(cards);
        };

        vm.deleteSelectedFlashCards = function () {
            confirmDeleteFlashCards(vm.getSelectedFlashCards());
        };

        // $scope.setPage = function (pageNo) {
        //     $scope.currentPage = pageNo;
        // };

        $scope.pageChanged = function() {
            // $log.log('Page changed to: ' + $scope.currentPage);
            vm.getPageFlashCard();
        };

        $scope.pageChangedOnlyQuestion = function() {
            // $log.log('Page changed to: ' + $scope.currentPage);
            vm.getPageOnlyQuestion();
        };

        // $scope.maxSize = 5;
        // $scope.bigTotalItems = 175;
        // $scope.bigCurrentPage = 1;

        vm.questions1 = [];
        vm.questions2 = [];
        vm.questions3 = [];
        vm.questions4 = [];
        vm.questions5 = [];
        vm.questions6 = [];
        vm.questions7 = [];

        vm.getPageOnlyQuestion = function () {
            blockUI.start();
            service.getPageOnlyQuestion(vm.searchDto, vm.searchDto.pageIndex, vm.searchDto.pageSize).then(function (data) {
                vm.questions = data.content;
                blockUI.stop();
                console.log(vm.questions);
                //tạm thời
                vm.totalCard = data.totalElements; //cmt tạm
                vm.searchDto.totalItems = data.totalElements;
            });
        };


        var flashCardPageRequest = 0;
        vm.getPageFlashCard = function () {
            var requestId = ++flashCardPageRequest;
            vm.selectedFlashCardIds = {};
            vm.flashCardsLoading = true;
            vm.searchDto.questionType = {id: 6};
            vm.searchDto.username = vm.currentUser.username;
            vm.searchDto.userId = vm.currentUser.id;
            var search = angular.copy(vm.searchDto);
            return service.getPage(search, search.pageIndex, search.pageSize).then(function (data) {
                if (requestId !== flashCardPageRequest) { return; }
                vm.questions = data.content;
                vm.flashCardsLoading = false;
                vm.selectedFlashCardIds = {};
                
                //tạm thời
                vm.totalCard = data.totalElements; //cmt tạm
                vm.searchDto.totalItems = data.totalElements;
                vm.currentPosition = 0;
                // console.log(data.content);
                if(!vm.questions || vm.questions.length === 0){
                    vm.questions = [];
                    vm.currentCard = {};
                    vm.totalCard = 0;
                } else {
                    vm.currentCard = vm.questions[vm.currentPosition];
                    vm.createQuiz(vm.currentCard);
                }

                if (vm.isFlashCardMode == 1) {
                    vm.doShuffle();
                }

                vm.questions1 = [];
                vm.questions2 = [];
                vm.questions3 = [];
                vm.questions4 = [];
                vm.questions5 = [];
                vm.questions6 = [];
                vm.questions7 = [];
                angular.forEach(vm.questions, function(value, key) {
                    vm.questions1.push(value);
                    vm.questions2.push(value);
                    vm.questions3.push(value);
                    vm.questions4.push(value);
                    vm.questions5.push(value);
                    vm.questions6.push(value);
                    vm.questions7.push(value);
                });

                shuffleArray1(vm.questions1);
                shuffleArray2(vm.questions2);
                shuffleArray2(vm.questions3);
                shuffleArray2(vm.questions4);
                shuffleArray2(vm.questions5);
                shuffleArray2(vm.questions6);
                shuffleArray2(vm.questions7);

            }, function () {
                if (requestId !== flashCardPageRequest) { return; }
                vm.flashCardsLoading = false;
                toastr.error('Không thể tải danh sách flashcard. Vui lòng thử lại.');
            });
        };
        vm.clickShowListFlashCard = function () {
            if(vm.showListFlashCard == true){
                vm.showListFlashCard = false;
            } else{
                vm.showListFlashCard = true;
            }
        };

        vm.loadLevelTable = function () {
            if(!vm.searchDto.questionTopics || vm.searchDto.questionTopics.length === 0) {
                toastr.warning('Vui lòng chọn ít nhất một topic trước khi hiển thị bảng từ.');
                vm.showLevelTable = false;
                return;
            }

            var levelSearch = angular.copy(vm.searchDto);
            levelSearch.questionType = {id: 6};
            levelSearch.username = vm.currentUser.username;
            levelSearch.userId = vm.currentUser.id;
            vm.levelTableLoading = true;

            service.getFlashCardLevels(levelSearch).then(function (data) {
                vm.levelTableWords = data || [];
                angular.forEach(vm.levelTableWords, function (item) {
                    item._lastSavedLevel = item.level || '';
                });
                vm.levelTableLoading = false;
            }, function () {
                vm.levelTableLoading = false;
                vm.showLevelTable = false;
                toastr.error('Không thể tải bảng từ của topic.');
            });
        };

        vm.exportFlashCardsExcel = function () {
            if(vm.canManageFullFlashCards && (!vm.searchDto.questionTopics || vm.searchDto.questionTopics.length === 0)) {
                toastr.warning('Vui lòng chọn ít nhất một topic trước khi xuất Excel.');
                return;
            }

            if(typeof ExcelJS === 'undefined' || typeof saveAs === 'undefined') {
                toastr.error('Không thể tải thư viện xuất Excel.');
                return;
            }

            var levelSearch = angular.copy(vm.searchDto);
            levelSearch.questionType = {id: 6};
            levelSearch.username = vm.currentUser.username;
            levelSearch.userId = vm.currentUser.id;
            blockUI.start();

            return service.getFlashCardLevels(levelSearch).then(function (data) {
                var words = data || [];
                var workbook = new ExcelJS.Workbook();
                var worksheet = workbook.addWorksheet('Flashcards');

                worksheet.columns = [
                    {header: 'Word', key: 'word', width: 32},
                    {header: 'IPA UK', key: 'pronounceUk', width: 30}, {header: 'IPA US', key: 'pronounceUs', width: 30},
                    {header: 'First language', key: 'firstLanguage', width: 42},
                    {header: 'CEFR level', key: 'level', width: 16}, {header: 'Pronounce', key: 'pronounce', width: 28}
                ];

                angular.forEach(words, function (item) {
                    worksheet.addRow({
                        word: item.question || '',
                        pronounceUk: item.pronounceUk || '', pronounceUs: item.pronounceUs || '',
                        pronounce: item.pronounce || '',
                        firstLanguage: item.motherTongue || '',
                        level: item.level || ''
                    });
                });

                worksheet.views = [{state: 'frozen', ySplit: 1}];
                worksheet.autoFilter = {
                    from: 'A1',
                    to: 'F' + Math.max(1, words.length + 1)
                };

                var headerRow = worksheet.getRow(1);
                headerRow.font = {bold: true, color: {argb: 'FFFFFFFF'}};
                headerRow.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: {argb: 'FF4F6BED'}
                };
                headerRow.alignment = {vertical: 'middle'};
                headerRow.height = 24;

                for(var rowIndex = 2; rowIndex <= Math.max(2, words.length + 1); rowIndex++) {
                    worksheet.getCell('E' + rowIndex).dataValidation = {
                        type: 'list',
                        allowBlank: true,
                        formulae: ['"A1,A2,B1,B2,C1,C2"'],
                        showErrorMessage: true,
                        errorTitle: 'CEFR level không hợp lệ',
                        error: 'Chỉ chọn A1, A2, B1, B2, C1 hoặc C2.'
                    };
                }

                return workbook.xlsx.writeBuffer().then(function (buffer) {
                    var topicName = (vm.title || 'flashcards')
                        .trim()
                        .replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '-')
                        .replace(/^-+|-+$/g, '') || 'flashcards';
                    var blob = new Blob([buffer], {
                        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    });
                    saveAs(blob, topicName + '-cefr.xlsx');
                    toastr.success('Đã xuất ' + words.length + ' flashcard.');
                });
            }).catch(function (error) {
                toastr.error(error && error.data && error.data.message
                    ? error.data.message : 'Không thể xuất danh sách flashcard.');
            }).finally(function () {
                blockUI.stop();
            });
        };

        vm.onFlashCardImported = function () {
            vm.getPageFlashCard();
            if(vm.showLevelTable) {
                vm.loadLevelTable();
            }
        };

        vm.toggleLevelTable = function () {
            vm.showLevelTable = !vm.showLevelTable;
            if(vm.showLevelTable) {
                vm.loadLevelTable();
            }
        };

        vm.saveLevelInline = function (item) {
            if(!item || item._levelSaving) {
                return;
            }
            var previousLevel = item._lastSavedLevel || '';
            item._levelSaving = true;
            item._levelSaved = false;
            item._levelError = false;

            service.updateFlashCardLevel(item.id, item.level).then(function (data) {
                item.level = data.level || '';
                item._lastSavedLevel = item.level;
                angular.forEach(vm.questions || [], function (question) {
                    if(question.id === item.id) {
                        question.level = item.level;
                    }
                });
                if(vm.currentCard && vm.currentCard.id === item.id) {
                    vm.currentCard.level = item.level;
                }
                item._levelSaving = false;
                item._levelSaved = true;
                $timeout(function () {
                    item._levelSaved = false;
                }, 1500);
            }, function (error) {
                item.level = previousLevel;
                item._levelSaving = false;
                item._levelError = true;
                toastr.error(error && error.data && error.data.message
                    ? error.data.message : 'Không thể lưu level của từ.');
            });
        };

        vm.listFlashCard = 0;
        vm.listFlashCard = $stateParams.listFlashCard;
        vm.isFlashCardMode = $stateParams.flashCardModeId | 0; // flashCardModeId = 1 => in this mode.

        vm.getPageFlashCard();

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

        vm.getQuestionTypes();

        vm.topicCategories = [];
        vm.searchTopicCategory = {};
        vm.getPageTopicCategory = function () {
            blockUI.start();
            service.getPageTopicCategory(vm.searchTopicCategory,1, 100).then(function (data) {
                blockUI.stop();

                vm.topicCategories = data.content;
                // if(vm.topicCategories != null){
                    // vm.searchTopicDto.topicCategory = vm.topicCategories[0];
                // }
                // vm.getTopics();
            });
        };
        vm.getPageTopicCategory();

        //----------------------- Flash Card -------------------------//
        vm.topics = [];
        vm.topic = {};
        vm.topic.userId = vm.currentUser.id;
        vm.searchTopicDto = {};
        vm.searchTopicDto.username = vm.currentUser.username;
        vm.searchTopicDto.userId = vm.currentUser.id;

        var topicListRequest = 0;
        vm.getTopics = function () {
            var requestId = ++topicListRequest;
            return service.getTopics(angular.copy(vm.searchTopicDto),1, 10000000).then(function (data) {
                if (requestId !== topicListRequest) { return; }
                vm.topics = data.content;
            }, function () {
                if (requestId !== topicListRequest) { return; }
                toastr.error('Không thể cập nhật danh sách topic. Vui lòng thử lại.');
            });
        };
        vm.saveTopic = function () {

            topicService.saveObject(vm.topic).then(function (data) {
                vm.topic = {};
                vm.topic.userId = vm.currentUser.id;
                vm.getTopics();
                if(data.message != null){
                    toastr.info(data.message, 'Notification');
                }else{
                    toastr.error('Error.', 'Warning');
                }

            });
        };

        vm.editTopic = function (item) {
            // console.log(item);
            // console.log('editing...');
        };

        vm.loadMore = function () {
            vm.searchDto.pageSize = vm.searchDto.pageSize + 15;
            vm.getPageFlashCard();
        };


        vm.loadAll = function () {
            vm.searchDto.pageSize = 10000000;
            vm.getPageFlashCard();
        };

        vm.changePageSize = function () {
            //calculate page index
            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
        };

        vm.changePageSizeOnlyQuestion = function () {
            //calculate page index
            vm.searchDto.pageIndex = 1;
            vm.getPageOnlyQuestion();
        };
        
        vm.nextCard = function () {
            // if(vm.currentPosition + 1 < vm.totalCard){
            if(vm.currentPosition + 1 < vm.searchDto.pageSize){
                vm.showQuestionTemp = false;
                tenSec.load();

                vm.currentPosition = vm.currentPosition + 1;
                vm.currentCard = vm.questions[vm.currentPosition];
                vm.createQuiz(vm.currentCard);
                vm.answerRewriteWord = '';
                // console.log("next");
                if(vm.isPlayQuiz || vm.isPlayRewriteWord){
                    if(!vm.isMuted){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));
                    }

                }

            }

        };

        vm.backCard = function () {
            if(vm.currentPosition > 0){
                vm.currentPosition = vm.currentPosition - 1;
                vm.currentCard = vm.questions[vm.currentPosition];
                vm.createQuiz(vm.currentCard);
                vm.answerRewriteWord = '';
                // console.log("back");

                if(vm.isPlayQuiz || vm.isPlayRewriteWord){
                    if(!vm.isMuted){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));
                    }
                }

            }

        };

        vm.doShuffle = function() {
            shuffleArray(vm.questions);
            vm.currentPosition = 0;
            vm.currentCard = vm.questions[vm.currentPosition];
            vm.isShowDetail = false;
            vm.createQuiz(vm.currentCard);
            vm.answerRewriteWord = '';
            // console.log('...');
        };

        // -> Fisher–Yates shuffle algorithm
        var shuffleArray = function(array) {
            var m = array.length, t, i;

            // While there remain elements to shuffle
            while (m) {
                // Pick a remaining element…
                i = Math.floor(Math.random() * m--);

                // And swap it with the current element.
                t = array[m];
                array[m] = array[i];
                array[i] = t;
            }

            return array;
        };

        // -> Fisher–Yates shuffle algorithm
        var shuffleArray1 = function(array) {
            var m = array.length, t, i;

            // While there remain elements to shuffle
            while (m) {
                // Pick a remaining element…
                i = Math.floor(Math.random() * m--);

                // And swap it with the current element.
                t = array[m];
                array[m] = array[i];
                array[i] = t;
            }

            return array;
        };

        // -> Fisher–Yates shuffle algorithm
        var shuffleArray2 = function(array) {
            var m = array.length, t, i;

            // While there remain elements to shuffle
            while (m) {
                // Pick a remaining element…
                i = Math.floor(Math.random() * m--);

                // And swap it with the current element.
                t = array[m];
                array[m] = array[i];
                array[i] = t;
            }

            return array;
        };

        vm.selectType = function () {
            // console.log(vm.question);
        };

        vm.enterSearchCode = function(){
            // console.log(event.keyCode);
            if(event.keyCode == 13){//Phím Enter
                vm.codeChange();
            }
        };

        vm.codeChange=function () {
            vm.pageIndex = 1;
            // vm.bsTableControl.state.pageNumber.state = 1;
            if(vm.listFlashCard == 3 || vm.isFlashCardMode == 1){
                // console.log('listFlashCard');
                vm.getPageFlashCard();
            }

            if($stateParams.writingCollectionMode == 2){
                // console.log('IELTSWriting');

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

        function buildNewCard() {
            var card = {
                questionType: {
                    code: 'FC',
                    id: 6,
                    name: 'Flash card',
                    textSearch: null
                },
                status: 1,
                questionTopics: pushTopic(vm.selectedTopicToAdd),
                userId: vm.currentUser.id
            };

            if (settings.isAdmin == true) {
                card.website = 1;
            }

            return card;
        }

        vm.newCard = buildNewCard();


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

        vm.topicChange = function () {

            vm.newCard.questionTopics = pushTopic(vm.selectedTopicToAdd);

            if(vm.currentCard === null || typeof(vm.currentCard) !== "undefined"){
                vm.currentCard.questionTopics = pushTopic(vm.selectedTopicToEdit);
            }

            vm.currentPosition = 0;
            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
        };

        vm.topicChangeItem = function (item) {

            item.questionTopics = pushTopic(item.selectedTopicToEdit);

        };

        vm.title = '';
        vm.searchTopicChange = function () {
            vm.title = '';
            vm.searchDto.questionTopics = pushTopic(vm.selectedTopicToSearch);
            for(var i = 0; i < vm.searchDto.questionTopics.length; i++){
                vm.title = vm.title + ' ' + vm.searchDto.questionTopics[i].topic.name;
            }
            console.log(vm.title);
            vm.currentPosition = 0;
            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
            if(vm.showLevelTable) {
                vm.loadLevelTable();
            }
        };

        // vm.newFlashCard = function () {
        //
        //     if(vm.newCard.question == null || angular.isUndefined(vm.newCard.question)){
        //         toastr.warning('Please fill in the word');
        //         return;
        //     }
        //
        //     // service.saveObject(vm.newCard, function success() {
        //     //     vm.getPageFlashCard();
        //     //     toastr.info('Save successfully');
        //     //     vm.newCard = {
        //     //         questionType : {
        //     //             code: 'FC',
        //     //             id: 6,
        //     //             name: 'Flash card',
        //     //             textSearch: null
        //     //         },
        //     //         status : 1,
        //     //         questionTopics: [],
        //     //         userId: vm.currentUser.id
        //     //     };
        //     //     vm.selectedTopicToAdd = [];
        //     // }, function failure() {
        //     //     toastr.error('There is something wrong!!');
        //     // });
        //     blockUI.start();
        //     service.saveObject(vm.newCard).then(function (data) {
        //         blockUI.stop();
        //         vm.getPageFlashCard();
        //         // toastr.info('Save successfully');
        //         vm.newCard = {
        //             questionType : {
        //                 code: 'FC',
        //                 id: 6,
        //                 name: 'Flash card',
        //                 textSearch: null
        //             },
        //             status : 1,
        //             questionTopics: pushTopic(vm.selectedTopicToAdd),
        //             userId: vm.currentUser.id
        //         };
        //         if(settings.isAdmin == true){
        //             vm.newCard.website = 1;
        //         }
        //         // vm.newCard.questionTopics = pushTopic(vm.selectedTopicToAdd);
        //         // vm.topicChange();
        //         // vm.selectedTopicToAdd = [];
        //         if(data.message != null){
        //             if(data.message === 'Successfully, but there is another card like this'){
        //                 toastr.warning(data.message, 'Warning');
        //             } else{
        //                 toastr.info(data.message, 'Notification');
        //             }
        //         }else{
        //             toastr.error('Error.', 'Warning');
        //         }
        //     });
        //
        // };

        vm.newFlashCard = function () {
            if (vm.newCardSaving) { return; }
            var textError = vm.flashCardTextError(vm.newCard);
            if (textError) {
                toastr.warning(textError);
                return;
            }
            if (vm.vocabularyUsage && vm.vocabularyUsage.wordLimitReached) {
                toastr.warning(vm.vocabularyUsage.wordLimitMessage);
                return;
            }

            vm.newCardSaving = true;
            blockUI.start();
            return service.saveObject(vm.newCard).then(function (data) {
                if (!data || !data.id) {
                    toastr.error(data && data.message || 'Không thể lưu từ mới.');
                    vm.loadVocabularyUsage();
                    return;
                }
                vm.newCard = buildNewCard();
                if (data.message != null) {
                    if (data.message === 'Successfully, but there is another card like this') {
                        toastr.warning(data.message, 'Warning');
                    } else {
                        toastr.info(data.message, 'Notification');
                    }
                } else {
                    toastr.success('Đã thêm từ mới.');
                }
                vm.loadVocabularyUsage();
                return vm.getPageFlashCard();
            }, function (error) {
                toastr.error(error && error.data && error.data.message || 'Không thể lưu từ mới. Vui lòng thử lại.');
            }).finally(function () {
                vm.newCardSaving = false;
                blockUI.stop();
            });
        };



        vm.editFlashCard = function (item) {

            if (!item || item._rowSaving) {
                return;
            }
            var textError = vm.flashCardTextError(item);
            if (textError) { toastr.warning(textError); return; }

            item._rowSaving = true;
            item._rowSaved = false;
            item._rowSaveError = false;

            return service.saveObject(item).then(function (data) {
                if(data && data.id) {
                    // API /save trả về chính flashcard vừa được đọc lại từ database.
                    // Cập nhật object hiện tại để Angular chỉ render lại đúng dòng này.
                    angular.extend(item, data);
                    item._rowSaving = false;
                    item._rowSaved = true;

                    angular.forEach(vm.levelTableWords || [], function (levelItem) {
                        if(levelItem.id === item.id) {
                            levelItem.question = item.question;
                            levelItem.motherTongue = item.motherTongue;
                            levelItem.level = item.level || '';
                            levelItem._lastSavedLevel = levelItem.level;
                        }
                    });

                    $timeout(function () {
                        item._rowSaved = false;
                    }, 1500);
                    toastr.success('Đã lưu dòng vừa sửa.');
                } else {
                    item._rowSaving = false;
                    item._rowSaveError = true;
                    toastr.error(data && data.message ? data.message : 'Không thể lưu dòng này.');
                }
            }, function (error) {
                item._rowSaving = false;
                item._rowSaveError = true;
                toastr.error(error && error.data && error.data.message
                    ? error.data.message : 'Không thể lưu dòng này.');
            });

        };

        vm.saveImportant = function (item) {

            item.status = 4;

            service.saveObject(item).then(function (data) {
                vm.getPageFlashCard();
                // toastr.info('Save successfully');
                if(data.message != null){
                    toastr.info(data.message, 'Notification');
                }else{
                    toastr.error('Error.', 'Warning');
                }
            });

        };

        vm.saveTypeNormal = function (item) {

            item.status = 1;

            service.saveObject(item).then(function (data) {
                vm.getPageFlashCard();
                // toastr.info('Save successfully');
                if(data.message != null){
                    toastr.info(data.message, 'Notification');
                }else{
                    toastr.error('Error.', 'Warning');
                }
            });

        };

        vm.saveListening = function (item) {

            item.status = 5;

            service.saveObject(item).then(function (data) {
                vm.getPageFlashCard();
                // toastr.info('Save successfully');
                if(data.message != null){
                    toastr.info(data.message, 'Notification');
                }else{
                    toastr.error('Error.', 'Warning');
                }
            });

        };

        vm.duplicateFlashCard = function (item) {
            if (!vm.canManageFullFlashCards || !item) return;

            var newItem = {
                question: item.question,
                pronounceUk: item.pronounceUk || '', pronounceUs: item.pronounceUs || '',
                pronounce: item.pronounce,
                motherTongue: item.motherTongue,
                description: item.description,
                examples: item.examples,
                status: item.status || 1,
                questionType: item.questionType || { id: 6 },
                userId: vm.currentUser.id,
                questionTopics: []
            };

            // copy topic, KHÔNG copy id của QuestionTopic
            if (item.questionTopics && item.questionTopics.length > 0) {
                angular.forEach(item.questionTopics, function (qt) {
                    if (qt && qt.topic && qt.topic.id) {
                        newItem.questionTopics.push({
                            topic: {
                                id: qt.topic.id,
                                name: qt.topic.name
                            }
                        });
                    }
                });
            }

            service.saveObject(newItem).then(function (data) {
                vm.getPageFlashCard();
                toastr.success('Duplicated!', 'OK');
            });
        };
        
        vm.showDetailFlashCard = function (item) {
            // console.log(item);
            item.selectedTopicToEdit = getListTopicFromCard(item.questionTopics);
            // item.questionTopics = pushTopic(vm.selectedTopicToAdd);
            item.showDetail = true;
        };

        vm.hideDetailFlashCard = function (item) {
            item.showDetail = false;
        };

        vm.myAnswer = '';
        // vm.clickAnswer = false;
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
                        // if(vm.myAnswer == vm.question.question){
                        //     vm.question.timeReviewed = vm.question.timeReviewed++;
                        //     vm.question.correctAnswer = vm.question.correctAnswer++;
                        //         service.saveObject(vm.question, function success() {
                        //
                        //         toastr.info('À ghê!!!', 'Cũng kinh đấy :)');
                        //         vm.question = {};
                        //     }, function failure() {
                        //             console.log(vm.question);
                        //             toastr.error('Có lỗi xảy ra khi lưu thông tin tài khoản.', 'Lỗi');
                        //     });
                        // }
                        // if(vm.myAnswer != vm.question.question){
                        //     vm.question.timeReviewed = vm.question.timeReviewed++;
                        //     vm.question.wrongAnswer = vm.question.wrongAnswer++;
                        //     service.saveObject(vm.question, function success() {
                        //
                        //         // vm.getPageFlashCard();
                        //         toastr.warning('Sai cmnr!!!', 'Vãiii');
                        //         vm.question = {};
                        //     }, function failure() {
                        //         console.log(vm.question);
                        //         toastr.error('Có lỗi xảy ra khi lưu thông tin tài khoản.', 'Lỗi');
                        //     });
                        // }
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
            // console.log(vm.flashCard);
            if(vm.myAnswer.toLowerCase().trim() == vm.flashCard.question.toLowerCase()){
                vm.flashCard.timeReviewd = vm.flashCard.timeReviewd + 1;
                vm.flashCard.correctAnswer = vm.flashCard.correctAnswer + 1;
                // console.log(vm.flashCard);
                vm.answer = true;
                service.saveObject(vm.flashCard, function success() {

                    toastr.info('À ghê!!!', 'Cũng kinh đấy :)');
                    service.getOne(vm.flashCard.id).then(function (data) {
                        vm.question = data;
                    });
                }, function failure() {
                    // console.log(vm.question);
                    toastr.error('Có lỗi xảy ra khi lưu thông tin tài khoản.', 'Lỗi');
                });
            }
            if(vm.myAnswer.toLowerCase().trim() != vm.flashCard.question.toLowerCase()){
                vm.flashCard.timeReviewd = vm.flashCard.timeReviewd + 1;
                vm.flashCard.wrongAnswer = vm.flashCard.wrongAnswer + 1;
                vm.answer = false;
                service.saveObject(vm.flashCard, function success() {

                    // vm.getPageFlashCard();
                    toastr.warning('Sai cmnr!!!', 'Vãiii');
                    service.getOne(vm.flashCard.id).then(function (data) {
                        vm.question = data;
                    });
                }, function failure() {
                    // console.log(vm.question);
                    toastr.error('Có lỗi xảy ra khi lưu thông tin tài khoản.', 'Lỗi');
                });
            }
        };

        vm.showPronunciation = false;
        vm.isShowPronunciation = function () {
            // console.log('show');
            vm.showPronunciation = true;
        };
        vm.showExamples = false;

        vm.isShowExamples = function () {
            // console.log('show');
            vm.showExamples = true;
        };

        function showBackFlashCard(text) {
            const notification = new Notification("Back: " + text,{
                // body: text
            });

        }

        function showNotification() {
            // console.log(vm.type.id);
            service.getRandomQuestion(vm.searchDto).then(function (data) {
                vm.question = data;
                var question = vm.question.question + " " + vm.question.pronounce;
                var description = '';
                // if ((vm.question.description == null) || (vm.question.description == '')){
                //     description = vm.question.description.replace( /(<([^>]+)>)/ig, '');
                description = vm.question.motherTongue.replace( /(<([^>]+)>)/ig, '');
                $scope.sayIt(vm.question.question);
                // }
                const notification = new Notification("Front: " + question,{
                });

                notification.onclick = function(event) {
                    event.preventDefault(); // prevent the browser from focusing the Notification's tab
                    const notification2 = new Notification("Back: ",{
                        body: description
                    });
                };

                // var x = setTimeout(showBackFlashCard(description),10000);

                // clearTimeout(x);
            });

        }

        vm.isReviewMode = false;
        vm.timeGap = 36000;
        var idInterval;
        vm.startNoti = function () {


            toastr.info('Start Noti', 'Thông báo');


            if(Notification.permission === "granted") {
                // showNotification();
                // console.log(123);
                // setTimeout(showNotification,500);
                clearInterval(idInterval);
                idInterval = setInterval(showNotification,vm.timeGap);
            } else if (Notification.permission !== "denied"){
                Notification.requestPermission().then(function (permission) {
                    if(permission === "granted"){
                        // showNotification();
                        // setTimeout(showNotification,300000);
                        // setInterval(showNotification,500);
                    }
                });
            }

            // clearInterval(idInterval);
            //
            // setInterval(showNotification,vm.timeGap);


        };

        // var idInterval;

        // if(Notification.permission === "granted") {
        //     // showNotification();
        //     // console.log(123);
        //     // setTimeout(showNotification,500);
        //     idInterval = setInterval(showNotification,vm.timeGap);
        // } else if (Notification.permission !== "denied"){
        //     Notification.requestPermission().then(function (permission) {
        //         if(permission === "granted"){
        //             // showNotification();
        //             // setTimeout(showNotification,300000);
        //             // setInterval(showNotification,500);
        //         }
        //     });
        // }

        vm.statusChange = function () {
            vm.question.status = vm.status.id;
            vm.searchDto.status = vm.status.id;
            vm.currentPosition = 0;
            vm.searchDto.pageIndex = 1;
            vm.getPageFlashCard();
            // console.log(vm.question);
        };

        vm.clickNext = function () {
            if(vm.currentPosition <= vm.questions.length){
                vm.currentPosition = vm.currentPosition + 1;
                vm.currentCard = vm.questions[vm.currentPosition];
                vm.isShowDetail = false;
                vm.createQuiz(vm.currentCard);
            }
        };

        vm.clickBack = function () {
            if(vm.currentPosition > 0){
                vm.currentPosition = vm.currentPosition - 1;
                vm.currentCard = vm.questions[vm.currentPosition];
                vm.isShowDetail = false;
                vm.createQuiz(vm.currentCard);
            }
        };

        vm.isShowDetail = false;
        vm.showDetails = function () {
            vm.isShowDetail = true;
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
            // console.log(vm.type.id);
            service.getRandomQuestion(vm.searchDto).then(function (data) {
                vm.question = data;
                var question = vm.question.question + " " + vm.question.pronounce;
                var description = '';
                if ((vm.question != null) && (vm.question.motherTongue != null)) {
                    description = vm.question.motherTongue.replace(/(<([^>]+)>)/ig, '');
                }
                $scope.sayIt(vm.question.question);
                // }
                const notification = new Notification("Front: " + question,{
                });

                notification.onclick = function(event) {
                    event.preventDefault(); // prevent the browser from focusing the Notification's tab
                    const notification2 = new Notification("Back: ",{
                        body: description
                    });
                };

                // var x = setTimeout(showBackFlashCard(description),10000);

                // clearTimeout(x);
            });

        }

        // vm.startNoti = function () {
        //     var idInterval;
        //
        //     toastr.info('Start Noti', 'Thông báo');
        //
        //
        //     if(Notification.permission === "granted") {
        //         // showNotification();
        //         // console.log(123);
        //         // setTimeout(showNotification,500);
        //         idInterval = setInterval(showNotification,vm.timeGap);
        //     } else if (Notification.permission !== "denied"){
        //         Notification.requestPermission().then(function (permission) {
        //             if(permission === "granted"){
        //                 // showNotification();
        //                 // setTimeout(showNotification,300000);
        //                 // setInterval(showNotification,500);
        //             }
        //         });
        //     }
        //
        //     clearInterval(idInterval);
        //
        //     setInterval(showNotification,vm.timeGap);
        //
        //
        // };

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
        //timer
        vm.counterChange = function () {
            $scope.counter = vm.tempCounter;
        };
        $scope.counter = 90;
        vm.tempCounter = 90;
        var mytimeout = null; // the current timeoutID
        var audio = document.getElementById("audio1");
        var well = document.getElementById("well");
        var sai = document.getElementById("sai");
        var ngao = document.getElementById("ngao");
        var stupid = document.getElementById("stupid");
        var endSound = document.getElementById("end-sound");

        // actual timer method, counts down every second, stops on zero
        $scope.onTimeout = function() {
            if($scope.counter ===  0 || $scope.counter < 0) {
                $scope.counter = 0;
                audio.load();
                window.speechSynthesis.speak(new SpeechSynthesisUtterance("Time's up"));
                $scope.$broadcast('timer-stopped', 0);
                $timeout.cancel(mytimeout);
                return;
            }
            $scope.counter--;

            // if($scope.counter == 90){
            //     audio.load();
            //     // audio.loop = true;
            //     audio.play();
            // }

            if($scope.counter == 0){
                // audio.loop = false;
                vm.endGame = true;
            }
            mytimeout = $timeout($scope.onTimeout, 1000);
        };

        $scope.startCount = function() {
            $scope.refreshTimer();
            vm.doShuffle();
            $scope.isRunning = false;
            mytimeout = $timeout($scope.onTimeout, 1000);
            audio.load();
            audio.play();
            audio.loop = true;

            vm.endGame = false;
            vm.blindMode = false;
            vm.streak = 0;

            window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));

        };

        $scope.refreshTimer = function () {
            $timeout.cancel(mytimeout);
            audio.load();

            // $scope.counter = 90;
            $scope.counter = vm.tempCounter;
        };
        //--//

        //timer
        vm.counterChange = function () {
            $scope.counter = vm.tempCounter;
        };
        $scope.counter = 90;
        vm.tempCounter = 90;
        var mytimeout = null; // the current timeoutID
        var audio = document.getElementById("audio1");

        vm.resetBackgroundMusic = function () {
            audio.load();
            if(getRndInteger(1,4) == 1){
                console.log(1);
                audio = document.getElementById("endgame");
            }else if(getRndInteger(1,4) == 2){
                console.log(2);
                audio = document.getElementById("mixue");
            }else if(getRndInteger(1,4) == 3){
                console.log(3);
                audio = document.getElementById("audio1");
            }else {
                audio = document.getElementById("audio1");
            }
        };


        var well = document.getElementById("well");
        var sai = document.getElementById("sai");
        var ngao = document.getElementById("ngao");
        var stupid = document.getElementById("stupid");
        var endSound = document.getElementById("end-sound");

        // actual timer method, counts down every second, stops on zero
        $scope.onTimeout = function() {
            if($scope.counter ===  0 || $scope.counter < 0) {
                $scope.counter = 0;
                audio.load();
                window.speechSynthesis.speak(new SpeechSynthesisUtterance("Time's up"));
                $scope.$broadcast('timer-stopped', 0);
                $timeout.cancel(mytimeout);
                return;
            }
            $scope.counter--;

            // if($scope.counter == 90){
            //     audio.load();
            //     // audio.loop = true;
            //     audio.play();
            // }

            if($scope.counter == 0){
                // audio.loop = false;
                vm.endGame = true;
            }
            mytimeout = $timeout($scope.onTimeout, 1000);
        };

        $scope.startCount = function() {
            $scope.refreshTimer();
            vm.doShuffle();
            $scope.isRunning = false;
            mytimeout = $timeout($scope.onTimeout, 1000);
            audio.load();
            audio.play();
            audio.loop = true;

            vm.endGame = false;
            vm.blindMode = false;
            vm.streak = 0;

            window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));

        };

        $scope.refreshTimer = function () {
            $timeout.cancel(mytimeout);
            vm.resetBackgroundMusic();

            // audio.load();

            // $scope.counter = 90;
            $scope.counter = vm.tempCounter;
        };
        //--//

        //answer quiz
        vm.endGame = false;
        vm.blindMode = false;
        vm.blindModeScore = 1500000;
        vm.streak = 0;
        vm.bonusTime = 2;
        function getRndInteger(min, max) {
            return Math.floor(Math.random() * (max - min) ) + min;
        }


        vm.answerQuiz = function (correct,item,questions) {

            angular.forEach(questions, function(value, key) {
                value.chosen = false;
            });

            // item.chosen = true;


            if(correct == true){
                if((vm.currentPosition + 1) >= vm.searchDto.pageSize){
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
                            // toastr.info('+ 5s !!!');
                            $scope.counter= $scope.counter + vm.bonusTime;
                            vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score + parseInt(vm.streak/3);
                            toastr.success('Correct; +'+vm.bonusTime+'; bonus score: ' + parseInt(vm.streak/3));
                        }else{
                            toastr.info('Correct !!!');
                        }

                        if(vm.players[vm.indexPlayer].highestStreak < vm.streak){
                            vm.players[vm.indexPlayer].highestStreak = vm.streak;
                        }

                        vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score + 1;
                        vm.nextCard();
                    }
                }

            }else{
                if((vm.currentPosition + 1) >= vm.searchDto.pageSize){
                    window.speechSynthesis.speak(new SpeechSynthesisUtterance("GAME OVER"));

                }else {
                    if(vm.endGame == false) {
                        vm.streak = 0;
                        vm.players[vm.indexPlayer].score = vm.players[vm.indexPlayer].score - 0.5;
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
            }
        };

        vm.score = 0;
        vm.players = [];
        vm.indexPlayer = -1;
        vm.player ={
            name: '',
            score: 0,
            timeLeft: 0,
            highestStreak: 0
            // index: 1,
        };

        vm.putPlayers = function () {
            vm.indexPlayer = vm.indexPlayer + 1;
            vm.players.push(vm.player);
            vm.player ={
                name: '',
                score: 0,
                timeLeft: 0,
                highestStreak: 0
                // index: 1,
            };
        };

        //--//
        
        vm.isNormal = true;
        vm.isPlayQuiz = false;
        vm.isPlayQuiz2 = false;
        vm.isPlayRewriteWord = false;
        // service.getRandomQuestionQuiz(vm.searchDto).then(function (data) {
        //     console.log(data);
        // });
        //
        vm.answerRewriteWord = '';

        vm.changeMode = function (mode) {
            if(mode == 'normal'){
                vm.isNormal = true;
                vm.isPlayQuiz = false;
                vm.isPlayQuiz2 = false;
                vm.isPlayRewriteWord = false;
            }
            if(mode == 'quiz'){
                vm.isNormal = false;
                vm.isPlayQuiz = true;
                vm.isPlayQuiz2 = false;
                vm.isPlayRewriteWord = false;
                vm.isMuted = false;
                if(!vm.isMuted){
                    if(vm.currentCard != null && angular.isDefined(vm.currentCard)){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));
                    }
                }
            }
            if(mode == 'quiz2'){
                vm.isNormal = false;
                vm.isPlayQuiz = false;
                vm.isPlayQuiz2 = true;
                vm.isPlayRewriteWord = false;
                vm.isMuted = false;
                if(!vm.isMuted){
                    if(vm.currentCard != null && angular.isDefined(vm.currentCard)){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));
                    }
                }
            }
            if(mode == 'rewrite'){
                vm.isNormal = false;
                vm.isPlayQuiz = false;
                vm.isPlayQuiz2 = false;
                vm.isPlayRewriteWord = true;
                vm.isMuted = false;
                if(!vm.isMuted){
                    if(vm.currentCard != null && angular.isDefined(vm.currentCard)){
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));
                    }
                }
            }
        };

        vm.playQuiz = function () {
            if(vm.isPlayQuiz == true){
                vm.isPlayQuiz = false;
            }else{
                vm.isPlayQuiz = true;
                // window.speechSynthesis.speak(new SpeechSynthesisUtterance(vm.currentCard.question));
            }
        };

        vm.searchDto.numberOfAnswers = 4;
        vm.createQuiz = function (currentCard) {
            var mainQuestion = {};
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

            shuffleArray(currentCard.questions);
        };
        
        vm.isMuted = true;
        // $scope.theText = "Welcome to the speech enabled world!";
        $scope.sayIt = function (text) {
            // console.log(vm.isMuted);
            if(!vm.isMuted){
                window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
            }
        };


        vm.clickAnswerRewriteWord = function () {
            // console.log(event.keyCode);
            if(event.keyCode == 39) {//Phím ->
                vm.nextCard();
            }

            if(event.keyCode == 37) {//Phím ->
                vm.backCard();
            }

            if(event.keyCode == 13){//Phím Enter
                vm.answerRewriteWord = vm.answerRewriteWord.trim();
                vm.answerRewriteWord = vm.answerRewriteWord.toLowerCase();

                var root = '';

                root = vm.currentCard.question.trim();
                root = vm.currentCard.question.toLowerCase();
                
                if(vm.answerRewriteWord.trim() == root){
                    toastr.info('Correct !!!');
                } else {
                    toastr.error('Wrong !!!');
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
            
            if(number == 11){
                vm.getPageOnlyQuestion();
            }
            // vm.questions1 = x1;
            // vm.questions2 = shuffleArray(vm.questions);
        };
        
        vm.print = function () {
            window.print();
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
                    console.log(vm.selectedShops);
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


        //add words by text
        vm.text = 'how are you today?';
        var specialChars = "!@#$^&%*()+=-[]\/{}|:<>?,.";



        vm.splitText = function () {

            for (var i = 0; i < specialChars.length; i++) {
                vm.text = vm.text.replace(new RegExp("\\" + specialChars[i], "gi"), "");
            }

            var list = vm.text.split(" ");
            vm.words = [];

            vm.words = Array.from(new Set(vm.text.split(' '))).toString();
            vm.words = vm.words.split(",");
            console.log(vm.words);
        };

        vm.checkWords = function (word) {
            vm.searchDto.textSearch = word;
            vm.codeChange();
        };

        vm.addToNewCard = function (word) {
            vm.newCard.question = word;
        };

        var tenSec = document.getElementById("10s");
        var quec = document.getElementById("quec");
        vm.tenSeconds = function () {
            tenSec.load();
            tenSec.play();
        };

        vm.showQuestionTemp = false;

        vm.clickShowQuestionTemp = function () {
            // quec.load();
            quec.play();
            vm.showQuestionTemp = true;
        };





        //end add words by text//

        // binggo
        // vm.bingo = [];
        // vm.bingos = [];
        // vm.textBingo = '';
        //
        // vm.textBingoChange = function () {
        //     // vm.bingo = vm.textBingo.split("\n");
        //     // vm.bingos = [];
        //     for(var i = 0; i < 1; i++){
        //         var a = vm.textBingo.split("\n");
        //         shuffleArray(a);
        //         vm.bingos.push(a);
        //     }
        //     console.log(vm.bingos);
        // };




        //------------------ End Flash Card ---------------------------------//






    }

})();
