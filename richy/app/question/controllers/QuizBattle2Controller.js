(function () {
    'use strict';

    angular.module('Hrm.Question').controller(
        'QuizBattle2Controller',
        QuizBattle2Controller
    );

    QuizBattle2Controller.$inject = [
        '$rootScope',
        '$scope',
        'toastr',
        '$timeout',
        'QuestionService',
        '$stateParams',
        'blockUI',
        '$cookies'
    ];

    function QuizBattle2Controller(
        $rootScope,
        $scope,
        toastr,
        $timeout,
        service,
        $stateParams,
        blockUI,
        $cookies
    ) {
        var vm = this;

        $scope.$on('$viewContentLoaded', function () {
            if (window.App && App.initAjax) {
                App.initAjax();
            }
        });

        if ($rootScope.settings && $rootScope.settings.layout) {
            $rootScope.settings.layout.pageContentWhite = true;
            $rootScope.settings.layout.pageBodySolid = false;
            $rootScope.settings.layout.pageSidebarClosed = false;
        }

        vm.mode = {id: 6, name: 'QUIZ BATTLE 2'};
        vm.listFlashCard = $stateParams.listFlashCard || 0;

        function getCookieValue(name) {
            if ($cookies.get) {
                return $cookies.get(name);
            }

            if ($cookies.getAll) {
                var allCookies = $cookies.getAll();
                return allCookies ? allCookies[name] : null;
            }

            return null;
        }

        function getCurrentUser() {
            var raw = getCookieValue('education.user');

            if (!raw) {
                return {};
            }

            try {
                return angular.fromJson(raw);
            } catch (e) {
                return {};
            }
        }

        function getFullName(user) {
            if (user && user.person) {
                var firstName = user.person.firstName || '';
                var lastName = user.person.lastName || '';
                var fullName = (lastName + ' ' + firstName).trim();

                if (fullName) {
                    return fullName;
                }
            }

            return (
                (user && user.displayName) ||
                (user && user.username) ||
                ''
            );
        }

        vm.currentUser = getCurrentUser();

        vm.myUser = {
            id: vm.currentUser.id,
            name: getFullName(vm.currentUser),
            roles: vm.currentUser.roles || []
        };

        vm.isRoleView = false;
        vm.isRoleUser = false;
        vm.isRoleAdmin = false;

        angular.forEach(vm.myUser.roles, function (role) {
            if (!role) {
                return;
            }

            if (role.name === 'ROLE_VIEWER') {
                vm.isRoleView = true;
            }

            if (role.name === 'ROLE_USER') {
                vm.isRoleUser = true;
            }

            if (role.name === 'ROLE_ADMIN') {
                vm.isRoleAdmin = true;
            }
        });

        vm.users = [
            {id: 26, name: 'EM YÊU INH LÍCH'},
            {id: 33, name: 'CHURCH'}
        ];

        var currentUserAlreadyExists = false;

        angular.forEach(vm.users, function (user) {
            if (user.id == vm.myUser.id) {
                currentUserAlreadyExists = true;
            }
        });

        if (!currentUserAlreadyExists && vm.myUser.id != null) {
            vm.users.push(vm.myUser);
        }

        vm.selectedUser = vm.users[0];

        if (vm.isRoleView) {
            angular.forEach(vm.users, function (user) {
                if (user.id == 26) {
                    vm.selectedUser = user;
                }
            });
        } else if (vm.myUser.id != null) {
            angular.forEach(vm.users, function (user) {
                if (user.id == vm.myUser.id) {
                    vm.selectedUser = user;
                }
            });
        }

        vm.searchDto = {
            upper: 100,
            lower: 0,
            type: 100,
            /*
             * QUIZ BATTLE 2 LAZY LOAD:
             * chỉ lấy 50 câu mỗi request.
             */
            pageSize: 50,
            pageIndex: 1,
            questionType: {id: 6},
            userId: vm.selectedUser.id
        };

        vm.searchTopicDto = {
            userId: vm.selectedUser.id
        };

        vm.searchTopicCategory = {};
        vm.topicCategories = [];
        vm.topics = [];
        vm.selectedTopicToSearch = [];

        vm.rawQuestions = [];
        vm.questions = [];
        vm.questions1 = [];
        vm.currentCard = {};
        vm.currentCard1 = {};
        vm.currentPosition = 0;
        vm.currentPosition1 = 0;
        vm.totalCard = 0;
        vm.title = '';

        function pushTopic(selectedTopics) {
            var result = [];

            angular.forEach(selectedTopics || [], function (topic) {
                result.push({topic: topic});
            });

            return result;
        }

        function normalizeCategoryText(value) {
            return String(value || '').toLowerCase().trim();
        }

        function findGrade6Category(categories) {
            var found = null;

            angular.forEach(categories || [], function (category) {
                if (found) {
                    return;
                }

                var name = normalizeCategoryText(category && category.name);
                var code = normalizeCategoryText(category && category.code);
                var compactName = name.replace(/\s+/g, '');

                if (
                    name === 'grade 6' ||
                    compactName === 'grade6' ||
                    name === 'lớp 6' ||
                    name === 'lop 6' ||
                    code === 'grade6' ||
                    code === 'grade 6'
                ) {
                    found = category;
                }
            });

            return found;
        }

        vm.getTopics = function () {
            if (!vm.searchTopicDto.topicCategory) {
                vm.topics = [];
                return;
            }

            blockUI.start();

            service.getTopicsForGames(
                vm.searchTopicDto,
                1,
                10000000
            ).then(
                function (data) {
                    vm.topics = data && data.content ? data.content : [];
                },
                function () {
                    vm.topics = [];
                    toastr.error(
                        'Không tải được danh sách bài.',
                        'Thông báo'
                    );
                }
            ).finally(function () {
                blockUI.stop();
            });
        };

        vm.getPageTopicCategory = function () {
            blockUI.start();

            service.getPageTopicCategory(
                vm.searchTopicCategory,
                1,
                100
            ).then(
                function (data) {
                    vm.topicCategories =
                        data && data.content ? data.content : [];

                    if (vm.topicCategories.length === 0) {
                        vm.topics = [];
                        return;
                    }

                    vm.searchTopicDto.topicCategory =
                        findGrade6Category(vm.topicCategories) ||
                        vm.topicCategories[0];

                    vm.getTopics();
                },
                function () {
                    vm.topicCategories = [];
                    vm.topics = [];

                    toastr.error(
                        'Không tải được Grade.',
                        'Thông báo'
                    );
                }
            ).finally(function () {
                blockUI.stop();
            });
        };

        vm.chooseUsers = function () {
            if (!vm.selectedUser) {
                return;
            }

            vm.searchDto.userId = vm.selectedUser.id;
            vm.searchTopicDto.userId = vm.selectedUser.id;

            vm.selectedTopicToSearch = [];
            vm.rawQuestions = [];
            vm.questions = [];
            vm.questions1 = [];
            vm.currentCard = {};
            vm.currentCard1 = {};
            vm.currentPosition = 0;
            vm.currentPosition1 = 0;
            vm.totalCard = 0;

            vm.timerDuration = 0;
            vm.counter = 0;

            /*
             * Ignore mọi request nền của user/bài cũ.
             */
            resetLazyQuestionState(true);

            vm.resetBattle(true);
            vm.getPageTopicCategory();
        };

        vm.categoryChange = function () {
            /*
             * Đổi Category vẫn tải danh sách Topic của Category mới,
             * nhưng KHÔNG xóa các Topic đã chọn trước đó.
             */
            vm.getTopics();
        };

        function shuffleArray(array) {
            var result = (array || []).slice();
            var m = result.length;
            var t;
            var i;

            while (m) {
                i = Math.floor(Math.random() * m--);

                t = result[m];
                result[m] = result[i];
                result[i] = t;
            }

            return result;
        }

        /*
         * =====================================================
         * FAST QUESTION BUILDER
         * =====================================================
         *
         * Bản cũ filter toàn bộ source cho từng câu.
         * Bản mới random trực tiếp 3 đáp án sai.
         */
        function isSameQuestion(left, right) {
            if (!left || !right) {
                return false;
            }

            if (
                left.id != null &&
                right.id != null
            ) {
                return left.id == right.id;
            }

            return left === right;
        }

        function pickFastWrongAnswers(
            source,
            current,
            count,
            shouldShuffle
        ) {
            var pool = source || [];
            var result = [];
            var usedIndexes = {};
            var needed = Math.max(0, count || 0);

            if (
                needed <= 0 ||
                pool.length <= 1
            ) {
                return result;
            }

            if (shouldShuffle === true) {
                var maxAttempts =
                    Math.max(
                        20,
                        pool.length * 3
                    );

                var attempts = 0;

                while (
                    result.length < needed &&
                    attempts < maxAttempts
                ) {
                    attempts = attempts + 1;

                    var randomIndex =
                        Math.floor(
                            Math.random() *
                            pool.length
                        );

                    if (usedIndexes[randomIndex]) {
                        continue;
                    }

                    var candidate =
                        pool[randomIndex];

                    if (
                        !candidate ||
                        isSameQuestion(
                            candidate,
                            current
                        )
                    ) {
                        continue;
                    }

                    usedIndexes[randomIndex] = true;
                    result.push(candidate);
                }
            }

            if (result.length < needed) {
                var index;

                for (
                    index = 0;
                    index < pool.length;
                    index = index + 1
                ) {
                    if (result.length >= needed) {
                        break;
                    }

                    if (usedIndexes[index]) {
                        continue;
                    }

                    var fallback =
                        pool[index];

                    if (
                        !fallback ||
                        isSameQuestion(
                            fallback,
                            current
                        )
                    ) {
                        continue;
                    }

                    usedIndexes[index] = true;
                    result.push(fallback);
                }
            }

            return result;
        }

        function createOneQuestionWithOptions(
            parent,
            answerSource,
            optionCount,
            shouldShuffleAnswers
        ) {
            if (!parent) {
                return {};
            }

            var totalOptions =
                optionCount || 4;

            var shuffleAnswers =
                shouldShuffleAnswers === true;

            var wrongAnswers =
                pickFastWrongAnswers(
                    answerSource || [],
                    parent,
                    totalOptions - 1,
                    shuffleAnswers
                )
                .map(function (item) {
                    return {
                        id: item.id,
                        question: item.question,
                        motherTongue: item.motherTongue,
                        pronounceUk: item.pronounceUk, pronounceUs: item.pronounceUs,
                        pronounce: item.pronounce,
                        ordinalNumber: item.ordinalNumber,
                        result: false,
                        chosen: false,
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
                chosen: false,
                correct: true
            };

            var answers =
                [correctAnswer].concat(
                    wrongAnswers
                );

            if (shuffleAnswers) {
                answers =
                    shuffleArray(answers);
            }

            var question =
                angular.copy(parent);

            question.questions = answers;

            return question;
        }

        function createQuestionsWithOptions(
            parents,
            optionCount,
            shouldShuffleAnswers,
            answerSource
        ) {
            var source =
                parents || [];

            var answerPool =
                answerSource || source;

            return source.map(function (parent) {
                return createOneQuestionWithOptions(
                    parent,
                    answerPool,
                    optionCount,
                    shouldShuffleAnswers
                );
            });
        }

        /*
         * =====================================================
         * BALANCED FREEZE SKILL
         * =====================================================
         *
         * Mục tiêu: skill chỉ là gia vị.
         * Trọng tâm vẫn là học thuộc + tốc độ trả lời.
         *
         * - < 10 câu: 0 freeze.
         * - Khoảng 8% số câu có freeze.
         * - Tối đa 3 freeze / player / trận.
         * - Không rơi vào 3 câu đầu và 2 câu cuối.
         * - Chia đều theo các đoạn của trận.
         * - Hai player dùng CHUNG cùng các mốc tiến trình
         *   skill -> cùng số lượng, cùng vị trí thứ tự,
         *   giảm tối đa yếu tố may mắn.
         */
        function getFreezeSkillCount(totalQuestions) {
            var total = parseInt(totalQuestions, 10);

            if (isNaN(total) || total < 10) {
                return 0;
            }

            /*
             * CÀNG NHIỀU CÂU -> TỶ LỆ FREEZE TĂNG NHẸ.
             *
             * 10 - 29 câu : ~7%
             * 30 - 49 câu : ~8%
             * 50 - 79 câu : ~9%
             * 80+ câu     : ~10%
             *
             * Trần 8 skill / player / trận để game vẫn
             * phụ thuộc chủ yếu vào học thuộc + tốc độ.
             */
            var rate = 0.07;

            if (total >= 80) {
                rate = 0.10;
            } else if (total >= 50) {
                rate = 0.09;
            } else if (total >= 30) {
                rate = 0.08;
            }

            var count = Math.round(total * rate);

            if (count < 1) {
                count = 1;
            }

            if (count > 8) {
                count = 8;
            }

            return count;
        }

        function buildBalancedFreezePositions(totalQuestions) {
            var total = parseInt(totalQuestions, 10);
            var positions = [];
            var skillCount = getFreezeSkillCount(total);

            if (skillCount <= 0) {
                return positions;
            }

            /*
             * Index 0-based:
             * firstAllowed = 3  => bỏ 3 câu đầu.
             * lastAllowed = total - 3 => bỏ 2 câu cuối.
             */
            var firstAllowed = 3;
            var lastAllowed = total - 3;

            if (lastAllowed < firstAllowed) {
                return positions;
            }

            var usableCount =
                lastAllowed - firstAllowed + 1;

            var segmentSize =
                usableCount / skillCount;

            var segmentIndex;

            for (
                segmentIndex = 0;
                segmentIndex < skillCount;
                segmentIndex = segmentIndex + 1
            ) {
                var segmentStart = Math.floor(
                    firstAllowed +
                    (segmentIndex * segmentSize)
                );

                var segmentEnd = Math.floor(
                    firstAllowed +
                    ((segmentIndex + 1) * segmentSize)
                ) - 1;

                if (segmentIndex === skillCount - 1) {
                    segmentEnd = lastAllowed;
                }

                if (segmentEnd < segmentStart) {
                    segmentEnd = segmentStart;
                }

                /*
                 * Random chỉ ở bên trong từng đoạn.
                 * Sau đó dùng CHUNG vị trí này cho cả P1/P2.
                 */
                var position =
                    segmentStart +
                    Math.floor(
                        Math.random() *
                        (segmentEnd - segmentStart + 1)
                    );

                positions.push(position);
            }

            return positions;
        }

        function applyFreezePositions(
            questions,
            positions
        ) {
            var positionMap = {};

            angular.forEach(
                positions || [],
                function (position) {
                    positionMap[position] = true;
                }
            );

            angular.forEach(
                questions || [],
                function (question, index) {
                    question.hasFreezeSkill =
                        positionMap[index] === true;

                    question.freezeConsumed = false;
                }
            );
        }

        /*
         * =====================================================
         * BREAK STREAK SKILL
         * =====================================================
         *
         * Tỷ lệ thấp hơn Freeze:
         * - khoảng 6% tổng số câu
         * - tối đa 2 lần / player / trận
         * - hai bên dùng chung mốc tiến trình
         * - tránh 3 câu đầu + 2 câu cuối
         * - ưu tiên KHÔNG trùng với Freeze
         *
         * Skill chỉ reset streak đối thủ về 0.
         * Không trừ score.
         */
        function getBreakStreakSkillCount(totalQuestions) {
            var total = parseInt(totalQuestions, 10);

            if (isNaN(total) || total < 12) {
                return 0;
            }

            /*
             * BREAK STREAK hiếm hơn FREEZE.
             *
             * 12 - 29 câu : ~4%
             * 30 - 49 câu : ~5%
             * 50 - 79 câu : ~6%
             * 80+ câu     : ~7%
             *
             * Trần 6 skill / player / trận.
             *
             * Hai player vẫn có cùng số skill + cùng mốc,
             * và BREAK STREAK vẫn tránh trùng câu FREEZE.
             */
            var rate = 0.04;

            if (total >= 80) {
                rate = 0.07;
            } else if (total >= 50) {
                rate = 0.06;
            } else if (total >= 30) {
                rate = 0.05;
            }

            var count = Math.round(total * rate);

            if (count < 1) {
                count = 1;
            }

            if (count > 6) {
                count = 6;
            }

            return count;
        }

        function buildBalancedBreakStreakPositions(
            totalQuestions,
            blockedPositions
        ) {
            var total = parseInt(totalQuestions, 10);
            var positions = [];
            var blockedMap = {};

            angular.forEach(
                blockedPositions || [],
                function (position) {
                    blockedMap[position] = true;
                }
            );

            var skillCount =
                getBreakStreakSkillCount(total);

            if (skillCount <= 0) {
                return positions;
            }

            var firstAllowed = 3;
            var lastAllowed = total - 3;

            if (lastAllowed < firstAllowed) {
                return positions;
            }

            var candidates = [];
            var index;

            for (
                index = firstAllowed;
                index <= lastAllowed;
                index = index + 1
            ) {
                if (blockedMap[index] !== true) {
                    candidates.push(index);
                }
            }

            if (candidates.length <= 0) {
                return positions;
            }

            if (skillCount > candidates.length) {
                skillCount = candidates.length;
            }

            /*
             * Chia đều candidates thành từng đoạn.
             * Mỗi đoạn chọn 1 mốc ngẫu nhiên.
             */
            var segmentSize =
                candidates.length / skillCount;

            var segmentIndex;

            for (
                segmentIndex = 0;
                segmentIndex < skillCount;
                segmentIndex = segmentIndex + 1
            ) {
                var start = Math.floor(
                    segmentIndex * segmentSize
                );

                var end = Math.floor(
                    (segmentIndex + 1) * segmentSize
                ) - 1;

                if (segmentIndex === skillCount - 1) {
                    end = candidates.length - 1;
                }

                if (end < start) {
                    end = start;
                }

                var pickedArrayIndex =
                    start +
                    Math.floor(
                        Math.random() *
                        (end - start + 1)
                    );

                if (candidates[pickedArrayIndex] != null) {
                    positions.push(
                        candidates[pickedArrayIndex]
                    );
                }
            }

            return positions;
        }

        function applyBreakStreakPositions(
            questions,
            positions
        ) {
            var positionMap = {};

            angular.forEach(
                positions || [],
                function (position) {
                    positionMap[position] = true;
                }
            );

            angular.forEach(
                questions || [],
                function (question, index) {
                    question.hasBreakStreakSkill =
                        positionMap[index] === true;

                    question.breakStreakConsumed = false;
                }
            );
        }

        /*
         * =====================================================
         * STEAL SCORE SKILL - CƯỚP 5% ĐIỂM
         * =====================================================
         *
         * Hiếm hơn FREEZE / BREAK STREAK:
         * 12 - 29 câu : ~2%
         * 30 - 49 câu : ~3%
         * 50 - 79 câu : ~4%
         * 80+ câu     : ~5%
         *
         * Tối đa 4 skill / player / trận.
         * Hai bên dùng chung mốc tiến trình.
         * Không trùng FREEZE và BREAK STREAK.
         */
        function getStealScoreSkillCount(totalQuestions) {
            var total = parseInt(totalQuestions, 10);

            if (isNaN(total) || total < 12) {
                return 0;
            }

            var rate = 0.02;

            if (total >= 80) {
                rate = 0.05;
            } else if (total >= 50) {
                rate = 0.04;
            } else if (total >= 30) {
                rate = 0.03;
            }

            var count = Math.round(total * rate);

            if (count < 1) {
                count = 1;
            }

            if (count > 4) {
                count = 4;
            }

            return count;
        }

        function buildBalancedStealScorePositions(
            totalQuestions,
            blockedPositions,
            plannedCount
        ) {
            var total = parseInt(totalQuestions, 10);
            var positions = [];
            var blockedMap = {};

            angular.forEach(
                blockedPositions || [],
                function (position) {
                    blockedMap[position] = true;
                }
            );

            var skillCount = plannedCount == null ? getStealScoreSkillCount(total) : plannedCount;

            if (skillCount <= 0) {
                return positions;
            }

            var firstAllowed = 3;
            var lastAllowed = total - 3;

            if (lastAllowed < firstAllowed) {
                return positions;
            }

            var candidates = [];
            var index;

            for (
                index = firstAllowed;
                index <= lastAllowed;
                index = index + 1
            ) {
                if (blockedMap[index] !== true) {
                    candidates.push(index);
                }
            }

            if (candidates.length <= 0) {
                return positions;
            }

            if (skillCount > candidates.length) {
                skillCount = candidates.length;
            }

            var segmentSize =
                candidates.length / skillCount;

            var segmentIndex;

            for (
                segmentIndex = 0;
                segmentIndex < skillCount;
                segmentIndex = segmentIndex + 1
            ) {
                var start = Math.floor(
                    segmentIndex * segmentSize
                );

                var end = Math.floor(
                    (segmentIndex + 1) * segmentSize
                ) - 1;

                if (segmentIndex === skillCount - 1) {
                    end = candidates.length - 1;
                }

                if (end < start) {
                    end = start;
                }

                var pickedArrayIndex =
                    start +
                    Math.floor(
                        Math.random() *
                        (end - start + 1)
                    );

                if (candidates[pickedArrayIndex] != null) {
                    positions.push(
                        candidates[pickedArrayIndex]
                    );
                }
            }

            return positions;
        }

        function applyStealScorePositions(
            questions,
            positions
        ) {
            var positionMap = {};

            angular.forEach(
                positions || [],
                function (position) {
                    positionMap[position] = true;
                }
            );

            angular.forEach(
                questions || [],
                function (question, index) {
                    question.hasStealScoreSkill =
                        positionMap[index] === true;

                    question.stealScoreConsumed = false;
                }
            );
        }

        /*
         * =====================================================
         * LAZY LOAD / BUFFER
         * =====================================================
         */
        var LAZY_PAGE_SIZE = 50;
        var PREFETCH_THRESHOLD = 20;
        var PREPARE_CHUNK_SIZE = 8;
        var PREPARE_CHUNK_DELAY = 12;

        var lazyGeneration = 0;
        var lazyNextPage = 1;
        var lazyPrepareTimer = null;
        var lazyRetryTimer = null;
        var lazyRetryCount = 0;

        vm.loadedCardCount = 0;
        vm.loadingMoreQuestions = false;
        vm.allQuestionsLoaded = false;
        vm.lazyLoadError = false;

        vm.player1BufferWaiting = false;
        vm.player2BufferWaiting = false;

        var battleFreezePositions = [];
        var battleBreakStreakPositions = [];
        var battleStealScorePositions = [];

        var battleFreezeMap = {};
        var battleBreakStreakMap = {};
        var battleStealScoreMap = {};
        var battleRedistributionMap = {};

        function cancelLazyTimers() {
            if (lazyPrepareTimer !== null) {
                $timeout.cancel(lazyPrepareTimer);
                lazyPrepareTimer = null;
            }

            if (lazyRetryTimer !== null) {
                $timeout.cancel(lazyRetryTimer);
                lazyRetryTimer = null;
            }
        }

        function positionsToMap(positions) {
            var result = {};

            angular.forEach(
                positions || [],
                function (position) {
                    result[position] = true;
                }
            );

            return result;
        }

        function buildBattleSkillPlan() {
            battleFreezePositions =
                buildBalancedFreezePositions(
                    vm.totalCard
                );

            battleBreakStreakPositions =
                buildBalancedBreakStreakPositions(
                    vm.totalCard,
                    battleFreezePositions
                );

            var blocked =
                battleFreezePositions.concat(
                    battleBreakStreakPositions
                );

            battleStealScorePositions =
                buildBalancedStealScorePositions(
                    vm.totalCard,
                    blocked
                );

            battleFreezeMap =
                positionsToMap(
                    battleFreezePositions
                );

            battleBreakStreakMap =
                positionsToMap(
                    battleBreakStreakPositions
                );

            battleStealScoreMap =
                positionsToMap(
                    battleStealScorePositions
                );
            var hundredths = battleFreezePositions.length * 49;
            var remainder = hundredths % 100;
            var redistributionCount = Math.floor(hundredths / 100) + (remainder > 0 && Math.random() * 100 < remainder ? 1 : 0);
            battleRedistributionMap = positionsToMap(buildBalancedStealScorePositions(
                vm.totalCard, blocked.concat(battleStealScorePositions), redistributionCount
            ));
        }

        function applyBattleSkillsToQuestion(
            question,
            globalIndex
        ) {
            if (!question) {
                return;
            }

            question.hasFreezeSkill =
                battleFreezeMap[globalIndex] === true;

            question.freezeConsumed = false;

            question.hasBreakStreakSkill =
                battleBreakStreakMap[globalIndex] === true;

            question.breakStreakConsumed = false;

            question.hasStealScoreSkill =
                battleStealScoreMap[globalIndex] === true;

            question.stealScoreConsumed = false;
            question.hasRedistributionSkill = battleRedistributionMap[globalIndex] === true;
            question.redistributionConsumed = false;
        }

        function applyBattleSkillsToQuestions(
            questions,
            globalStartIndex
        ) {
            angular.forEach(
                questions || [],
                function (question, index) {
                    applyBattleSkillsToQuestion(
                        question,
                        globalStartIndex + index
                    );
                }
            );
        }

        function updateLazyLoadedCount() {
            vm.loadedCardCount =
                Math.min(
                    vm.questions
                        ? vm.questions.length
                        : 0,
                    vm.questions1
                        ? vm.questions1.length
                        : 0
                );
        }

        function resetLazyQuestionState(
            clearQuestions
        ) {
            lazyGeneration =
                lazyGeneration + 1;

            cancelLazyTimers();

            lazyNextPage = 1;
            lazyRetryCount = 0;

            vm.loadingMoreQuestions = false;
            vm.allQuestionsLoaded = false;
            vm.lazyLoadError = false;

            vm.player1BufferWaiting = false;
            vm.player2BufferWaiting = false;

            vm.loadedCardCount = 0;

            battleFreezePositions = [];
            battleBreakStreakPositions = [];
            battleStealScorePositions = [];

            battleFreezeMap = {};
            battleBreakStreakMap = {};
            battleStealScoreMap = {};
            battleRedistributionMap = {};

            if (clearQuestions === true) {
                vm.rawQuestions = [];
                vm.questions = [];
                vm.questions1 = [];

                vm.currentCard = {};
                vm.currentCard1 = {};

                vm.currentPosition = 0;
                vm.currentPosition1 = 0;

                vm.totalCard = 0;
            }
        }

        function prepareBattleQuestions(
            shouldShuffleAnswers
        ) {
            buildBattleSkillPlan();

            var player1Parents =
                shuffleArray(
                    vm.rawQuestions || []
                );

            var player2Parents =
                shuffleArray(
                    vm.rawQuestions || []
                );

            vm.questions =
                createQuestionsWithOptions(
                    player1Parents,
                    4,
                    shouldShuffleAnswers,
                    vm.rawQuestions
                );

            vm.questions1 =
                createQuestionsWithOptions(
                    player2Parents,
                    4,
                    shouldShuffleAnswers,
                    vm.rawQuestions
                );

            applyBattleSkillsToQuestions(
                vm.questions,
                0
            );

            applyBattleSkillsToQuestions(
                vm.questions1,
                0
            );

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

            vm.player1BufferWaiting = false;
            vm.player2BufferWaiting = false;

            updateLazyLoadedCount();
        }

        function getRemainingReadyQuestions(
            player
        ) {
            if (player === 2) {
                return Math.max(
                    0,
                    vm.questions1.length -
                    vm.currentPosition1 -
                    1
                );
            }

            return Math.max(
                0,
                vm.questions.length -
                vm.currentPosition -
                1
            );
        }

        function shouldPrefetchQuestions() {
            if (
                vm.timerRunning !== true ||
                vm.endGame === true ||
                vm.battleTimeUp === true ||
                vm.loadingMoreQuestions === true ||
                vm.allQuestionsLoaded === true
            ) {
                return false;
            }

            var remaining1 =
                vm.endGamePlayer1 === true
                    ? 999999
                    : getRemainingReadyQuestions(1);

            var remaining2 =
                vm.endGamePlayer2 === true
                    ? 999999
                    : getRemainingReadyQuestions(2);

            return (
                Math.min(
                    remaining1,
                    remaining2
                ) <= PREFETCH_THRESHOLD
            );
        }

        function setCurrentPlayerCard(
            player,
            position
        ) {
            if (player === 2) {
                vm.currentPosition1 = position;

                vm.currentCard1 =
                    vm.questions1[position] || {};

                vm.flipped2 = false;
                vm.player2BufferWaiting = false;

                sayIt(
                    vm.currentCard1 &&
                    vm.currentCard1.question
                );

                return;
            }

            vm.currentPosition = position;

            vm.currentCard =
                vm.questions[position] || {};

            vm.flipped1 = false;
            vm.player1BufferWaiting = false;

            sayIt(
                vm.currentCard &&
                vm.currentCard.question
            );
        }

        function resumeWaitingPlayers() {
            if (
                vm.player1BufferWaiting === true &&
                vm.currentPosition + 1 <
                    vm.questions.length
            ) {
                setCurrentPlayerCard(
                    1,
                    vm.currentPosition + 1
                );
            }

            if (
                vm.player2BufferWaiting === true &&
                vm.currentPosition1 + 1 <
                    vm.questions1.length
            ) {
                setCurrentPlayerCard(
                    2,
                    vm.currentPosition1 + 1
                );
            }
        }

        function prepareBackgroundBatch(
            batch,
            requestGeneration,
            done
        ) {
            if (
                requestGeneration !== lazyGeneration
            ) {
                done();
                return;
            }

            var source =
                vm.rawQuestions || [];

            var parents1 =
                shuffleArray(batch || []);

            var parents2 =
                shuffleArray(batch || []);

            var startIndex =
                Math.min(
                    vm.questions.length,
                    vm.questions1.length
                );

            var index = 0;

            function processChunk() {
                if (
                    requestGeneration !== lazyGeneration
                ) {
                    lazyPrepareTimer = null;
                    done();
                    return;
                }

                if (
                    vm.timerRunning !== true ||
                    vm.endGame === true
                ) {
                    lazyPrepareTimer = null;
                    done();
                    return;
                }

                var end =
                    Math.min(
                        index + PREPARE_CHUNK_SIZE,
                        batch.length
                    );

                var localIndex;

                for (
                    localIndex = index;
                    localIndex < end;
                    localIndex = localIndex + 1
                ) {
                    var globalIndex =
                        startIndex + localIndex;

                    var question1 =
                        createOneQuestionWithOptions(
                            parents1[localIndex],
                            source,
                            4,
                            true
                        );

                    var question2 =
                        createOneQuestionWithOptions(
                            parents2[localIndex],
                            source,
                            4,
                            true
                        );

                    applyBattleSkillsToQuestion(
                        question1,
                        globalIndex
                    );

                    applyBattleSkillsToQuestion(
                        question2,
                        globalIndex
                    );

                    vm.questions.push(question1);
                    vm.questions1.push(question2);
                }

                index = end;

                updateLazyLoadedCount();
                resumeWaitingPlayers();

                if (index < batch.length) {
                    lazyPrepareTimer =
                        $timeout(
                            processChunk,
                            PREPARE_CHUNK_DELAY
                        );

                    return;
                }

                lazyPrepareTimer = null;
                done();
            }

            lazyPrepareTimer =
                $timeout(
                    processChunk,
                    0
                );
        }

        function appendUniqueRawQuestions(batch) {
            var existing = {};
            var result = [];

            angular.forEach(
                vm.rawQuestions || [],
                function (question) {
                    if (
                        question &&
                        question.id != null
                    ) {
                        existing[
                            String(question.id)
                        ] = true;
                    }
                }
            );

            angular.forEach(
                batch || [],
                function (question) {
                    if (!question) {
                        return;
                    }

                    if (question.id == null) {
                        vm.rawQuestions.push(question);
                        result.push(question);
                        return;
                    }

                    var key =
                        String(question.id);

                    if (existing[key]) {
                        return;
                    }

                    existing[key] = true;

                    vm.rawQuestions.push(question);
                    result.push(question);
                }
            );

            return result;
        }

        function scheduleLazyRetry() {
            if (
                vm.timerRunning !== true ||
                vm.endGame === true ||
                vm.allQuestionsLoaded === true
            ) {
                return;
            }

            if (lazyRetryCount >= 3) {
                return;
            }

            lazyRetryCount =
                lazyRetryCount + 1;

            if (lazyRetryTimer !== null) {
                $timeout.cancel(
                    lazyRetryTimer
                );
            }

            lazyRetryTimer =
                $timeout(
                    function () {
                        lazyRetryTimer = null;
                        loadNextQuestionPage();
                    },
                    1200 * lazyRetryCount
                );
        }

        function loadNextQuestionPage() {
            if (
                vm.loadingMoreQuestions === true ||
                vm.allQuestionsLoaded === true ||
                vm.timerRunning !== true ||
                vm.endGame === true
            ) {
                return;
            }

            var requestGeneration =
                lazyGeneration;

            var page =
                lazyNextPage;

            vm.loadingMoreQuestions = true;
            vm.lazyLoadError = false;

            service.getPageForGames(
                vm.searchDto,
                page,
                LAZY_PAGE_SIZE
            ).then(
                function (data) {
                    if (
                        requestGeneration !==
                        lazyGeneration
                    ) {
                        return;
                    }

                    var content =
                        data && data.content
                            ? data.content
                            : [];

                    if (
                        data &&
                        angular.isDefined(
                            data.totalElements
                        )
                    ) {
                        vm.totalCard =
                            Number(
                                data.totalElements
                            ) || vm.totalCard;
                    }

                    lazyNextPage =
                        page + 1;

                    var appended =
                        appendUniqueRawQuestions(
                            content
                        );

                    if (
                        vm.rawQuestions.length >=
                            vm.totalCard ||
                        content.length <
                            LAZY_PAGE_SIZE ||
                        content.length === 0
                    ) {
                        vm.allQuestionsLoaded = true;
                    }

                    if (appended.length === 0) {
                        vm.loadingMoreQuestions = false;
                        updateLazyLoadedCount();
                        resumeWaitingPlayers();
                        return;
                    }

                    prepareBackgroundBatch(
                        appended,
                        requestGeneration,
                        function () {
                            if (
                                requestGeneration !==
                                lazyGeneration
                            ) {
                                return;
                            }

                            vm.loadingMoreQuestions = false;
                            vm.lazyLoadError = false;
                            lazyRetryCount = 0;

                            updateLazyLoadedCount();
                            resumeWaitingPlayers();

                            if (
                                shouldPrefetchQuestions()
                            ) {
                                loadNextQuestionPage();
                            }
                        }
                    );
                },
                function () {
                    if (
                        requestGeneration !==
                        lazyGeneration
                    ) {
                        return;
                    }

                    vm.loadingMoreQuestions = false;
                    vm.lazyLoadError = true;

                    scheduleLazyRetry();
                }
            );
        }

        function scheduleQuestionPrefetch(force) {
            if (
                vm.timerRunning !== true ||
                vm.endGame === true ||
                vm.battleTimeUp === true ||
                vm.allQuestionsLoaded === true ||
                vm.loadingMoreQuestions === true
            ) {
                return;
            }

            if (
                force === true ||
                shouldPrefetchQuestions()
            ) {
                loadNextQuestionPage();
            }
        }

        function loadInitialQuestionPage() {
            var requestGeneration =
                lazyGeneration;

            vm.loadingMoreQuestions = true;
            vm.lazyLoadError = false;

            blockUI.start();

            service.getPageForGames(
                vm.searchDto,
                1,
                LAZY_PAGE_SIZE
            ).then(
                function (data) {
                    if (
                        requestGeneration !==
                        lazyGeneration
                    ) {
                        return;
                    }

                    var content =
                        data && data.content
                            ? data.content
                            : [];

                    vm.rawQuestions =
                        content.slice();

                    vm.totalCard =
                        data &&
                        angular.isDefined(
                            data.totalElements
                        )
                            ? Number(
                                data.totalElements
                            ) || content.length
                            : content.length;

                    lazyNextPage = 2;

                    vm.allQuestionsLoaded =
                        (
                            vm.rawQuestions.length >=
                            vm.totalCard
                        ) ||
                        content.length <
                            LAZY_PAGE_SIZE;

                    vm.questions =
                        createQuestionsWithOptions(
                            content,
                            4,
                            false,
                            content
                        );

                    vm.questions1 =
                        createQuestionsWithOptions(
                            content,
                            4,
                            false,
                            content
                        );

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

                    updateLazyLoadedCount();

                    applyDefaultBattleTimer();

                    vm.loadingMoreQuestions = false;

                    vm.resetBattle(true);
                },
                function () {
                    if (
                        requestGeneration !==
                        lazyGeneration
                    ) {
                        return;
                    }

                    vm.loadingMoreQuestions = false;
                    vm.lazyLoadError = true;

                    vm.rawQuestions = [];
                    vm.questions = [];
                    vm.questions1 = [];

                    vm.currentCard = {};
                    vm.currentCard1 = {};

                    vm.totalCard = 0;
                    vm.loadedCardCount = 0;

                    vm.timerDuration = 0;
                    vm.counter = 0;

                    toastr.error(
                        'Không tải được dữ liệu QUIZ BATTLE 2.',
                        'Thông báo'
                    );
                }
            ).finally(function () {
                blockUI.stop();
            });
        }

        vm.getPageFlashCard = function () {
            if (
                !vm.searchDto.questionTopics ||
                vm.searchDto.questionTopics.length <= 0
            ) {
                toastr.warning(
                    'Phải chọn bài từ vựng cần học rồi ấn TÌM KIẾM.'
                );
                return;
            }

            vm.searchDto.questionType = {id: 6};
            vm.searchDto.userId =
                vm.selectedUser.id;

            vm.searchDto.pageSize =
                LAZY_PAGE_SIZE;

            vm.searchDto.pageIndex = 1;

            resetLazyQuestionState(true);

            loadInitialQuestionPage();
        };

        vm.searchTopicChange = function () {
            vm.searchDto.questionTopics =
                pushTopic(vm.selectedTopicToSearch);

            if (
                !vm.searchDto.questionTopics ||
                vm.searchDto.questionTopics.length === 0
            ) {
                toastr.warning(
                    'Phải chọn bài từ vựng cần học rồi ấn TÌM KIẾM.'
                );
                return;
            }

            vm.title = '';

            angular.forEach(
                vm.searchDto.questionTopics,
                function (questionTopic) {
                    if (
                        questionTopic &&
                        questionTopic.topic &&
                        questionTopic.topic.name
                    ) {
                        vm.title += ' ' + questionTopic.topic.name;
                    }
                }
            );

            vm.getPageFlashCard();
        };

        vm.isMuted = false;

        function shutUp() {
            if (window.EnglishSpeech) { window.EnglishSpeech.cancel(); }
        }

        function sayIt(text) {
            if (
                vm.isMuted ||
                !text ||
                !window.EnglishSpeech
            ) {
                return;
            }

            window.EnglishSpeech.speak(text, {
                lang: 'en-US',
                rate: 0.95,
                pitch: 1,
                volume: 1
            });
        }

        vm.sayPlayerQuestion = function (player) {
            if (player === 2) {
                sayIt(vm.currentCard1 && vm.currentCard1.question);
                return;
            }

            sayIt(vm.currentCard && vm.currentCard.question);
        };

        function announce(text) {
            if (
                !window.EnglishSpeech
            ) {
                return;
            }

            window.EnglishSpeech.speak(text, {
                lang: 'en-US',
                rate: 0.95,
                interrupt: false
            });
        }

        var battleTimer = null;

        /*
         * TIMER MẶC ĐỊNH = TỔNG SỐ TỪ x 5 GIÂY
         * Ví dụ:
         * 32 từ -> 160 giây
         * 50 từ -> 250 giây
         */
        vm.timerDuration = 0;
        vm.counter = 0;
        vm.timerRunning = false;
        vm.battleTimeUp = false;

        function getDefaultBattleTimerSeconds() {
            var total =
                parseInt(vm.totalCard, 10);

            if (isNaN(total) || total < 0) {
                total = 0;
            }

            return total * 5;
        }

        function applyDefaultBattleTimer() {
            var seconds =
                getDefaultBattleTimerSeconds();

            vm.timerDuration = seconds;
            vm.counter = seconds;
        }

        function cancelBattleTimer() {
            if (battleTimer !== null) {
                $timeout.cancel(battleTimer);
                battleTimer = null;
            }
        }

        function stopAudioById(id) {
            var audio = document.getElementById(id);

            if (!audio) {
                return;
            }

            try {
                audio.pause();
                audio.currentTime = 0;
            } catch (e) {
                // Không cần xử lý thêm.
            }
        }

        function playAudioById(id) {
            var audio = document.getElementById(id);

            if (!audio) {
                return;
            }

            try {
                audio.pause();
                audio.currentTime = 0;

                var playPromise = audio.play();

                if (
                    playPromise &&
                    angular.isFunction(playPromise.catch)
                ) {
                    playPromise.catch(angular.noop);
                }
            } catch (e) {
                // Browser có thể chặn autoplay.
            }
        }

        /*
         * =====================================================
         * BACKGROUND MUSIC
         * =====================================================
         * Giống DAILY VOCAB:
         * - mặc định TẮT
         * - bật trong lúc trận đang chạy -> phát ngay
         * - tắt -> dừng ngay
         * - mỗi lượt START chọn ngẫu nhiên 1 bài
         * - reset / hết giờ / trận kết thúc -> dừng
         */
        vm.backgroundMusicEnabled = false;

        var backgroundAudio = null;

        function stopBackgroundMusic() {
            if (!backgroundAudio) {
                return;
            }

            try {
                backgroundAudio.pause();
                backgroundAudio.currentTime = 0;
                backgroundAudio.loop = false;
            } catch (e) {
                // Không để lỗi audio ảnh hưởng game.
            }

            backgroundAudio = null;
        }

        function startBackgroundMusic() {
            stopBackgroundMusic();

            if (
                vm.backgroundMusicEnabled !== true ||
                vm.timerRunning !== true ||
                vm.endGame === true
            ) {
                return;
            }

            var ids = [
                'quiz-battle-bg-1',
                'quiz-battle-bg-5',
                'quiz-battle-bg-6',
                'quiz-battle-bg-7'
            ];

            var available = [];

            angular.forEach(ids, function (id) {
                var element =
                    document.getElementById(id);

                if (element) {
                    available.push(element);
                }
            });

            if (available.length === 0) {
                return;
            }

            backgroundAudio =
                available[
                    Math.floor(
                        Math.random() *
                        available.length
                    )
                ];

            try {
                backgroundAudio.pause();
                backgroundAudio.currentTime = 0;
                backgroundAudio.loop = true;

                var playPromise =
                    backgroundAudio.play();

                if (
                    playPromise &&
                    angular.isFunction(playPromise.catch)
                ) {
                    playPromise.catch(angular.noop);
                }
            } catch (e) {
                backgroundAudio = null;
            }
        }

        vm.toggleBackgroundMusic = function () {
            vm.backgroundMusicEnabled =
                vm.backgroundMusicEnabled === true;

            if (
                vm.backgroundMusicEnabled === true &&
                vm.timerRunning === true &&
                vm.endGame !== true
            ) {
                startBackgroundMusic();
                return;
            }

            stopBackgroundMusic();
        };

        function battleTick() {
            if (vm.timerRunning !== true) {
                return;
            }

            if (vm.counter <= 1) {
                vm.counter = 0;
                vm.timerRunning = false;
                vm.battleTimeUp = true;

                /*
                 * HẾT GIỜ = KHÓA GAME NGAY.
                 *
                 * - click đáp án không còn xử lý
                 * - keyboard không còn xử lý
                 * - taunt / skill cũng dừng
                 * - muốn chơi lại phải RESET
                 */
                vm.endGame = true;

                battleTimer = null;

                clearBattleEffects();
                stopBackgroundMusic();

                playAudioById('quiz-battle-boom');
                return;
            }

            vm.counter = vm.counter - 1;
            battleTimer = $timeout(battleTick, 1000);
        }

        vm.timerSettingChange = function () {
            var value =
                parseInt(vm.timerDuration, 10);

            if (isNaN(value) || value < 1) {
                value = 1;
            }

            /*
             * Cho phép bộ từ rất lớn.
             * Không còn bị giới hạn 9999 giây.
             */
            if (value > 999999) {
                value = 999999;
            }

            vm.timerDuration = value;

            if (vm.timerRunning !== true) {
                vm.counter = value;
            }
        };

        var stillInAQuestion1 = false;
        var stillInAQuestion2 = false;

        /*
         * =====================================================
         * CÀ KHỊA / TAUNT
         * =====================================================
         * P1 = E
         * P2 = P
         * Cooldown 5 giây.
         * Không ảnh hưởng score.
         */
        var tauntPhrases = [
            'Nhanh lên bạn ơi 😏',
            'Câu này mà cũng phải nghĩ à? 😂',
            'Tôi đang đợi bạn đấy 😎',
            'Streak đâu rồi? 🔥',
            'Ủa, căng vậy sao? 🤭',
            'Come on! 😈',
            'Too slow! ⚡',
            'Đừng nhìn tôi, nhìn câu hỏi đi 😌',
            'Tập trung nào đối thủ ơi 😏',
            'Sắp theo không kịp rồi kìa 😎'
        ];

        vm.tauntCooldown1 = 0;
        vm.tauntCooldown2 = 0;

        vm.tauntOnPlayer1 = '';
        vm.tauntOnPlayer2 = '';

        var tauntCooldownTimer1 = null;
        var tauntCooldownTimer2 = null;
        var tauntBubbleTimer1 = null;
        var tauntBubbleTimer2 = null;

        var lastTauntIndex1 = -1;
        var lastTauntIndex2 = -1;

        function cancelTimeoutSafe(timer) {
            if (timer !== null) {
                $timeout.cancel(timer);
            }
        }

        function clearTauntBubble(player) {
            if (player === 1) {
                cancelTimeoutSafe(tauntBubbleTimer1);
                tauntBubbleTimer1 = null;
                vm.tauntOnPlayer1 = '';
                return;
            }

            cancelTimeoutSafe(tauntBubbleTimer2);
            tauntBubbleTimer2 = null;
            vm.tauntOnPlayer2 = '';
        }

        function showTauntOnPlayer(
            targetPlayer,
            message
        ) {
            clearTauntBubble(targetPlayer);

            if (targetPlayer === 1) {
                vm.tauntOnPlayer1 = message;

                tauntBubbleTimer1 = $timeout(
                    function () {
                        vm.tauntOnPlayer1 = '';
                        tauntBubbleTimer1 = null;
                    },
                    1900
                );

                return;
            }

            vm.tauntOnPlayer2 = message;

            tauntBubbleTimer2 = $timeout(
                function () {
                    vm.tauntOnPlayer2 = '';
                    tauntBubbleTimer2 = null;
                },
                1900
            );
        }

        function getRandomTaunt(player) {
            var lastIndex =
                player === 1
                    ? lastTauntIndex1
                    : lastTauntIndex2;

            var index = Math.floor(
                Math.random() *
                tauntPhrases.length
            );

            if (
                tauntPhrases.length > 1 &&
                index === lastIndex
            ) {
                index =
                    (index + 1) %
                    tauntPhrases.length;
            }

            if (player === 1) {
                lastTauntIndex1 = index;
            } else {
                lastTauntIndex2 = index;
            }

            return tauntPhrases[index];
        }

        function startTauntCooldown(player) {
            if (player === 1) {
                cancelTimeoutSafe(tauntCooldownTimer1);
                vm.tauntCooldown1 = 5;
            } else {
                cancelTimeoutSafe(tauntCooldownTimer2);
                vm.tauntCooldown2 = 5;
            }

            function tick() {
                if (player === 1) {
                    if (vm.tauntCooldown1 <= 1) {
                        vm.tauntCooldown1 = 0;
                        tauntCooldownTimer1 = null;
                        return;
                    }

                    vm.tauntCooldown1 =
                        vm.tauntCooldown1 - 1;

                    tauntCooldownTimer1 =
                        $timeout(tick, 1000);

                    return;
                }

                if (vm.tauntCooldown2 <= 1) {
                    vm.tauntCooldown2 = 0;
                    tauntCooldownTimer2 = null;
                    return;
                }

                vm.tauntCooldown2 =
                    vm.tauntCooldown2 - 1;

                tauntCooldownTimer2 =
                    $timeout(tick, 1000);
            }

            if (player === 1) {
                tauntCooldownTimer1 =
                    $timeout(tick, 1000);
            } else {
                tauntCooldownTimer2 =
                    $timeout(tick, 1000);
            }
        }

        vm.taunt = function (player) {
            if (vm.endGame === true) {
                return;
            }

            if (
                player === 1 &&
                vm.tauntCooldown1 > 0
            ) {
                return;
            }

            if (
                player === 2 &&
                vm.tauntCooldown2 > 0
            ) {
                return;
            }

            showTauntOnPlayer(
                player === 1 ? 2 : 1,
                getRandomTaunt(player)
            );

            startTauntCooldown(player);
        };


        /*
         * =====================================================
         * FREEZE SKILL
         * =====================================================
         * Trả lời đúng câu có ❄:
         * đóng băng đối thủ đúng 3 giây.
         *
         * Freeze không stack.
         */
        vm.player1Frozen = false;
        vm.player2Frozen = false;

        vm.freezeSeconds1 = 0;
        vm.freezeSeconds2 = 0;

        var freezeTimer1 = null;
        var freezeTimer2 = null;

        function isPlayerFrozen(player) {
            return (
                player === 1
                    ? vm.player1Frozen
                    : vm.player2Frozen
            );
        }

        function cancelFreezeTimer(player) {
            if (player === 1) {
                cancelTimeoutSafe(freezeTimer1);
                freezeTimer1 = null;
                return;
            }

            cancelTimeoutSafe(freezeTimer2);
            freezeTimer2 = null;
        }

        function clearFreezeState(player) {
            cancelFreezeTimer(player);

            if (player === 1) {
                vm.player1Frozen = false;
                vm.freezeSeconds1 = 0;
                return;
            }

            vm.player2Frozen = false;
            vm.freezeSeconds2 = 0;
        }

        function freezePlayer(player) {
            /*
             * Không cộng dồn thời gian freeze.
             */
            if (isPlayerFrozen(player)) {
                return;
            }

            if (
                player === 1 &&
                vm.endGamePlayer1 === true
            ) {
                return;
            }

            if (
                player === 2 &&
                vm.endGamePlayer2 === true
            ) {
                return;
            }

            clearFreezeState(player);

            if (player === 1) {
                vm.player1Frozen = true;
                vm.freezeSeconds1 = 3;
            } else {
                vm.player2Frozen = true;
                vm.freezeSeconds2 = 3;
            }

            function tickFreeze() {
                if (player === 1) {
                    if (vm.freezeSeconds1 <= 1) {
                        clearFreezeState(1);
                        return;
                    }

                    vm.freezeSeconds1 =
                        vm.freezeSeconds1 - 1;

                    freezeTimer1 =
                        $timeout(tickFreeze, 1000);

                    return;
                }

                if (vm.freezeSeconds2 <= 1) {
                    clearFreezeState(2);
                    return;
                }

                vm.freezeSeconds2 =
                    vm.freezeSeconds2 - 1;

                freezeTimer2 =
                    $timeout(tickFreeze, 1000);
            }

            if (player === 1) {
                freezeTimer1 =
                    $timeout(tickFreeze, 1000);
            } else {
                freezeTimer2 =
                    $timeout(tickFreeze, 1000);
            }
        }

        function triggerFreezeSkill(player) {
            var card =
                player === 1
                    ? vm.currentCard
                    : vm.currentCard1;

            if (
                !card ||
                card.hasFreezeSkill !== true ||
                card.freezeConsumed === true
            ) {
                return;
            }

            card.freezeConsumed = true;

            freezePlayer(
                player === 1 ? 2 : 1
            );
        }


        /*
         * =====================================================
         * BREAK STREAK EFFECT
         * =====================================================
         */
        vm.breakStreakHit1 = false;
        vm.breakStreakHit2 = false;

        var breakStreakFxTimer1 = null;
        var breakStreakFxTimer2 = null;

        function clearBreakStreakFx(player) {
            if (player === 1) {
                cancelTimeoutSafe(breakStreakFxTimer1);
                breakStreakFxTimer1 = null;
                vm.breakStreakHit1 = false;
                return;
            }

            cancelTimeoutSafe(breakStreakFxTimer2);
            breakStreakFxTimer2 = null;
            vm.breakStreakHit2 = false;
        }

        function showBreakStreakFx(player) {
            clearBreakStreakFx(player);

            if (player === 1) {
                vm.breakStreakHit1 = true;

                breakStreakFxTimer1 = $timeout(
                    function () {
                        vm.breakStreakHit1 = false;
                        breakStreakFxTimer1 = null;
                    },
                    1300
                );

                return;
            }

            vm.breakStreakHit2 = true;

            breakStreakFxTimer2 = $timeout(
                function () {
                    vm.breakStreakHit2 = false;
                    breakStreakFxTimer2 = null;
                },
                1300
            );
        }

        function triggerBreakStreakSkill(player) {
            var card =
                player === 1
                    ? vm.currentCard
                    : vm.currentCard1;

            if (
                !card ||
                card.hasBreakStreakSkill !== true ||
                card.breakStreakConsumed === true
            ) {
                return;
            }

            card.breakStreakConsumed = true;

            /*
             * P1 kích hoạt -> phá streak P2.
             * P2 kích hoạt -> phá streak P1.
             *
             * Chỉ reset streak, KHÔNG trừ score.
             */
            if (player === 1) {
                if (vm.streakPlayer2 > 0) {
                    vm.streakPlayer2 = 0;
                    showBreakStreakFx(2);
                }

                return;
            }

            if (vm.streakPlayer1 > 0) {
                vm.streakPlayer1 = 0;
                showBreakStreakFx(1);
            }
        }

        /*
         * =====================================================
         * STEAL SCORE EFFECT
         * =====================================================
         *
         * Trả lời đúng câu 💰:
         * - lấy 5% điểm HIỆN TẠI của đối thủ
         * - trừ đúng số đó khỏi đối thủ
         * - cộng đúng số đó cho người kích hoạt
         * - không tự sinh thêm điểm
         *
         * Nếu đối thủ <= 0 điểm thì skill vẫn bị tiêu hao,
         * nhưng không cướp điểm âm.
         */
        vm.stealScoreHit1 = false;
        vm.stealScoreHit2 = false;

        vm.stealScoreAmount1 = 0;
        vm.stealScoreAmount2 = 0;

        var stealScoreFxTimer1 = null;
        var stealScoreFxTimer2 = null;

        function roundBattleScore(value) {
            var number = Number(value);

            if (isNaN(number)) {
                number = 0;
            }

            return Math.round(number * 100) / 100;
        }

        function clearStealScoreFx(player) {
            if (player === 1) {
                cancelTimeoutSafe(stealScoreFxTimer1);
                stealScoreFxTimer1 = null;
                vm.stealScoreHit1 = false;
                vm.stealScoreAmount1 = 0;
                return;
            }

            cancelTimeoutSafe(stealScoreFxTimer2);
            stealScoreFxTimer2 = null;
            vm.stealScoreHit2 = false;
            vm.stealScoreAmount2 = 0;
        }

        function showStealScoreFx(
            targetPlayer,
            amount
        ) {
            clearStealScoreFx(targetPlayer);

            if (targetPlayer === 1) {
                vm.stealScoreHit1 = true;
                vm.stealScoreAmount1 = amount;

                stealScoreFxTimer1 = $timeout(
                    function () {
                        vm.stealScoreHit1 = false;
                        vm.stealScoreAmount1 = 0;
                        stealScoreFxTimer1 = null;
                    },
                    1500
                );

                return;
            }

            vm.stealScoreHit2 = true;
            vm.stealScoreAmount2 = amount;

            stealScoreFxTimer2 = $timeout(
                function () {
                    vm.stealScoreHit2 = false;
                    vm.stealScoreAmount2 = 0;
                    stealScoreFxTimer2 = null;
                },
                1500
            );
        }

        function triggerStealScoreSkill(player) {
            var card =
                player === 1
                    ? vm.currentCard
                    : vm.currentCard1;

            if (
                !card ||
                card.hasStealScoreSkill !== true ||
                card.stealScoreConsumed === true
            ) {
                return;
            }

            card.stealScoreConsumed = true;

            var opponentScore =
                player === 1
                    ? Number(vm.score2 || 0)
                    : Number(vm.score1 || 0);

            if (
                isNaN(opponentScore) ||
                opponentScore <= 0
            ) {
                return;
            }

            var stolen =
                roundBattleScore(
                    opponentScore * 0.05
                );

            if (stolen <= 0) {
                return;
            }

            if (player === 1) {
                vm.score2 =
                    roundBattleScore(
                        Number(vm.score2 || 0) -
                        stolen
                    );

                vm.score1 =
                    roundBattleScore(
                        Number(vm.score1 || 0) +
                        stolen
                    );

                showStealScoreFx(2, stolen);
                return;
            }

            vm.score1 =
                roundBattleScore(
                    Number(vm.score1 || 0) -
                    stolen
                );

            vm.score2 =
                roundBattleScore(
                    Number(vm.score2 || 0) +
                    stolen
                );

            showStealScoreFx(1, stolen);
        }

        function redistributableBattlePoints() {
            var first = Number(vm.score1 || 0), second = Number(vm.score2 || 0);
            return first === second ? 0 : Math.round(Math.max(0, first, second) * 0.05);
        }

        vm.canRedistributeBattleScore = function () {
            return redistributableBattlePoints() > 0;
        };

        function triggerRedistributionSkill(player) {
            var card = player === 1 ? vm.currentCard : vm.currentCard1;
            if (!card || !card.hasRedistributionSkill || card.redistributionConsumed) { return; }
            card.redistributionConsumed = true;
            var points = redistributableBattlePoints();
            if (!(points > 0)) { return; }
            var receiver = vm.score1 > vm.score2 ? 2 : 1;
            var firstDelta = receiver === 1 ? points : -points;
            vm.score1 = roundBattleScore(vm.score1 + firstDelta);
            vm.score2 = roundBattleScore(vm.score2 - firstDelta);
            toastr.info('P' + (3 - receiver) + ' chuyển ' + points + ' điểm cho P' + receiver + '.', '⚖️ Chia điểm');
        }

        /*
         * Nếu trả lời SAI câu có skill:
         * skill biến mất ngay và không thể kích hoạt lại
         * dù sau đó trả lời đúng cùng câu.
         */
        function consumeCurrentCardSkillsOnWrong(player) {
            var card =
                player === 1
                    ? vm.currentCard
                    : vm.currentCard1;

            if (!card) {
                return;
            }

            if (card.hasFreezeSkill === true) {
                card.freezeConsumed = true;
            }

            if (card.hasBreakStreakSkill === true) {
                card.breakStreakConsumed = true;
            }

            if (card.hasStealScoreSkill === true) {
                card.stealScoreConsumed = true;
            }
            if (card.hasRedistributionSkill) { card.redistributionConsumed = true; }
        }

        function clearBattleEffects() {
            clearFreezeState(1);
            clearFreezeState(2);

            clearTauntBubble(1);
            clearTauntBubble(2);

            cancelTimeoutSafe(tauntCooldownTimer1);
            cancelTimeoutSafe(tauntCooldownTimer2);

            tauntCooldownTimer1 = null;
            tauntCooldownTimer2 = null;

            vm.tauntCooldown1 = 0;
            vm.tauntCooldown2 = 0;

            clearBreakStreakFx(1);
            clearBreakStreakFx(2);

            clearStealScoreFx(1);
            clearStealScoreFx(2);
        }

        function startBattleAfterShuffle(shouldShuffleAnswers) {
            cancelBattleTimer();
            stopAudioById('quiz-battle-boom');
            shutUp();

            clearBattleEffects();

            prepareBattleQuestions(shouldShuffleAnswers === true);

            vm.counter =
                parseInt(vm.timerDuration, 10);

            if (
                isNaN(vm.counter) ||
                vm.counter < 1
            ) {
                applyDefaultBattleTimer();
            }

            vm.timerRunning = true;
            vm.battleTimeUp = false;

            vm.endGame = false;
            vm.endGamePlayer1 = false;
            vm.endGamePlayer2 = false;

            vm.streakPlayer1 = 0;
            vm.streakPlayer2 = 0;
            vm.wrongPlayer1 = 0;
            vm.wrongPlayer2 = 0;
            vm.score1 = 0;
            vm.score2 = 0;

            stillInAQuestion1 = false;
            stillInAQuestion2 = false;

            vm.flipped1 = false;
            vm.flipped2 = false;

            startBackgroundMusic();

            /*
             * Chơi ngay batch đầu, đồng thời tải batch kế tiếp.
             */
            scheduleQuestionPrefetch(true);

            sayIt(vm.currentCard && vm.currentCard.question);

            battleTimer = $timeout(battleTick, 1000);
        }

        vm.startBattle = function () {
            if (vm.battleTimeUp === true) {
                toastr.warning(
                    'Đã hết giờ. Hãy nhấn RESET trước khi chơi lại.',
                    'QUIZ BATTLE 2'
                );
                return;
            }

            if (
                !vm.rawQuestions ||
                vm.rawQuestions.length === 0
            ) {
                toastr.warning(
                    'Chưa có dữ liệu. Hãy chọn bài và nhấn TÌM KIẾM trước.'
                );
                return;
            }

            var duration =
                parseInt(vm.timerDuration, 10);

            /*
             * Nếu timer bị xóa/trống,
             * tự trả về totalCard x 5.
             */
            if (isNaN(duration) || duration < 1) {
                applyDefaultBattleTimer();

                duration =
                    parseInt(vm.timerDuration, 10);
            }

            if (
                isNaN(duration) ||
                duration < 1 ||
                duration > 999999
            ) {
                toastr.warning(
                    'Thời gian phải từ 1 đến 999999 giây.'
                );
                return;
            }

            /*
             * BẤM ĐỒNG HỒ = BẮT ĐẦU NGAY.
             *
             * true:
             * - shuffle thứ tự câu hỏi
             * - shuffle vị trí 4 đáp án
             *
             * Không hiện popup hỏi nữa.
             */
            startBattleAfterShuffle(true);
        };

        vm.resetBattle = function (keepLoadedQuestions) {
            cancelBattleTimer();
            stopAudioById('quiz-battle-boom');
            stopBackgroundMusic();
            shutUp();

            clearBattleEffects();

            vm.battleTimeUp = false;

            vm.counter =
                parseInt(vm.timerDuration, 10);

            if (
                isNaN(vm.counter) ||
                vm.counter < 0
            ) {
                vm.counter = 0;
            }

            vm.timerRunning = false;

            vm.endGame = true;
            vm.endGamePlayer1 = false;
            vm.endGamePlayer2 = false;

            vm.streakPlayer1 = 0;
            vm.streakPlayer2 = 0;
            vm.wrongPlayer1 = 0;
            vm.wrongPlayer2 = 0;
            vm.score1 = 0;
            vm.score2 = 0;

            stillInAQuestion1 = false;
            stillInAQuestion2 = false;

            vm.flipped1 = false;
            vm.flipped2 = false;

            vm.player1BufferWaiting = false;
            vm.player2BufferWaiting = false;

            if (
                keepLoadedQuestions === true &&
                vm.rawQuestions &&
                vm.rawQuestions.length > 0
            ) {
                vm.currentPosition = 0;
                vm.currentPosition1 = 0;

                vm.currentCard =
                    vm.questions.length > 0 ? vm.questions[0] : {};

                vm.currentCard1 =
                    vm.questions1.length > 0 ? vm.questions1[0] : {};
            }
        };

        vm.score1 = 0;
        vm.score2 = 0;
        vm.streakPlayer1 = 0;
        vm.streakPlayer2 = 0;
        vm.wrongPlayer1 = 0;
        vm.wrongPlayer2 = 0;
        vm.endGame = true;
        vm.endGamePlayer1 = false;
        vm.endGamePlayer2 = false;
        vm.flipped1 = false;
        vm.flipped2 = false;

        function isPlayerWaitingForBuffer(player) {
            return (
                player === 2
                    ? vm.player2BufferWaiting
                    : vm.player1BufferWaiting
            ) === true;
        }

        vm.nextCard = function (player) {
            shutUp();

            if (player === 2) {
                if (
                    vm.currentPosition1 + 1 <
                    vm.questions1.length
                ) {
                    setCurrentPlayerCard(
                        2,
                        vm.currentPosition1 + 1
                    );

                    scheduleQuestionPrefetch(false);
                    return;
                }

                if (
                    vm.currentPosition1 + 1 <
                    vm.totalCard
                ) {
                    vm.player2BufferWaiting = true;
                    scheduleQuestionPrefetch(true);
                }

                return;
            }

            if (
                vm.currentPosition + 1 <
                vm.questions.length
            ) {
                setCurrentPlayerCard(
                    1,
                    vm.currentPosition + 1
                );

                scheduleQuestionPrefetch(false);
                return;
            }

            if (
                vm.currentPosition + 1 <
                vm.totalCard
            ) {
                vm.player1BufferWaiting = true;
                scheduleQuestionPrefetch(true);
            }
        };

        function getRndInteger(min, max) {
            return Math.floor(Math.random() * (max - min)) + min;
        }

        vm.sayingWhenWrong = function () {
            var randomNumber = getRndInteger(1, 8);

            if (randomNumber === 1) {
                playAudioById('quiz-battle-sai');
            } else if (
                randomNumber === 2 ||
                randomNumber === 3 ||
                randomNumber === 6
            ) {
                playAudioById('quiz-battle-phai-chiu');
            } else if (randomNumber === 4) {
                playAudioById('quiz-battle-quec');
            } else if (randomNumber === 5) {
                playAudioById('quiz-battle-dung-co-keu');
            } else {
                playAudioById('quiz-battle-stupid');
            }
        };

        vm.answerQuizBattle2 = function (
            correct,
            item,
            questions,
            player
        ) {
            if (
                vm.endGame === true ||
                vm.battleTimeUp === true ||
                vm.timerRunning !== true ||
                Number(vm.counter) <= 0 ||
                isPlayerFrozen(player) ||
                isPlayerWaitingForBuffer(player)
            ) {
                return;
            }

            angular.forEach(questions || [], function (value) {
                value.chosen = false;
            });

            if (correct == true) {
                if (player == 1) {
                    triggerFreezeSkill(1);
                    triggerBreakStreakSkill(1);
                    triggerStealScoreSkill(1);
                    triggerRedistributionSkill(1);

                    stillInAQuestion1 = false;

                    if ((vm.currentPosition + 1) >= vm.totalCard) {
                        announce('Player one is OVER');

                        if (vm.endGamePlayer1 == false) {
                            vm.score1 =
                                vm.score1 + (vm.counter / 12);
                        }

                        vm.endGamePlayer1 = true;

                        if (
                            vm.endGamePlayer1 &&
                            vm.endGamePlayer2
                        ) {
                            vm.endGame = true;
                            vm.timerRunning = false;

                            cancelBattleTimer();
                            stopBackgroundMusic();
                        }
                    } else if (vm.endGamePlayer1 == false) {
                        vm.streakPlayer1 = vm.streakPlayer1 + 1;

                        if (vm.streakPlayer1 >= 5) {
                            vm.score1 =
                                vm.score1 +
                                parseInt(vm.streakPlayer1 / 3, 10);
                        } else {
                            vm.score1 = vm.score1 + 1;
                        }

                        vm.nextCard(1);
                    }
                } else if (player == 2) {
                    triggerFreezeSkill(2);
                    triggerBreakStreakSkill(2);
                    triggerStealScoreSkill(2);
                    triggerRedistributionSkill(2);

                    stillInAQuestion2 = false;

                    if ((vm.currentPosition1 + 1) >= vm.totalCard) {
                        announce('Player two is OVER');

                        if (vm.endGamePlayer2 == false) {
                            vm.score2 =
                                vm.score2 + (vm.counter / 12);
                        }

                        vm.endGamePlayer2 = true;

                        if (
                            vm.endGamePlayer1 &&
                            vm.endGamePlayer2
                        ) {
                            vm.endGame = true;
                            vm.timerRunning = false;

                            cancelBattleTimer();
                            stopBackgroundMusic();
                        }
                    } else if (vm.endGamePlayer2 == false) {
                        vm.streakPlayer2 = vm.streakPlayer2 + 1;

                        if (vm.streakPlayer2 >= 5) {
                            vm.score2 =
                                vm.score2 +
                                parseInt(vm.streakPlayer2 / 3, 10);
                        } else {
                            vm.score2 = vm.score2 + 1;
                        }

                        vm.nextCard(2);
                    }
                }

                return;
            }

            /*
             * Sai câu có skill => mất skill ngay.
             */
            consumeCurrentCardSkillsOnWrong(player);

            if (player == 1 && vm.endGamePlayer1 == false) {
                if (stillInAQuestion1 == false) {
                    vm.wrongPlayer1 = vm.wrongPlayer1 + 1;
                    stillInAQuestion1 = true;

                    if (vm.streakPlayer1 >= 5) {
                        vm.sayingWhenWrong();
                    }
                }

                vm.streakPlayer1 = 0;
                vm.score1 = vm.score1 - 0.5;
            } else if (
                player == 2 &&
                vm.endGamePlayer2 == false
            ) {
                if (stillInAQuestion2 == false) {
                    vm.wrongPlayer2 = vm.wrongPlayer2 + 1;
                    stillInAQuestion2 = true;

                    if (vm.streakPlayer2 >= 5) {
                        vm.sayingWhenWrong();
                    }
                }

                vm.streakPlayer2 = 0;
                vm.score2 = vm.score2 - 0.5;
            }
        };

        function isTypingTarget(target) {
            if (!target) {
                return false;
            }

            var tagName = (target.tagName || '').toLowerCase();

            return (
                tagName === 'input' ||
                tagName === 'textarea' ||
                tagName === 'select' ||
                target.isContentEditable === true
            );
        }

        function getAnswerByIndex(player, index) {
            var card =
                player === 2 ? vm.currentCard1 : vm.currentCard;

            if (
                !card ||
                !card.questions ||
                !card.questions[index]
            ) {
                return null;
            }

            return card.questions[index];
        }

        function chooseAnswerFromKeyboard(player, index) {
            var answer = getAnswerByIndex(player, index);

            if (!answer) {
                return;
            }

            var card =
                player === 2 ? vm.currentCard1 : vm.currentCard;

            vm.answerQuizBattle2(
                answer.correct,
                answer,
                card.questions,
                player
            );
        }

        function keyboardHandler(event) {
            if (
                vm.endGame === true ||
                vm.battleTimeUp === true ||
                vm.timerRunning !== true ||
                Number(vm.counter) <= 0 ||
                isTypingTarget(event.target) ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.repeat
            ) {
                return;
            }

            var code = event.code || '';
            var key = String(event.key || '').toLowerCase();

            /*
             * CÀ KHỊA:
             * P1 = E
             * P2 = P
             */
            if (
                code === 'KeyE' ||
                key === 'e'
            ) {
                if (event.preventDefault) {
                    event.preventDefault();
                }

                $scope.$evalAsync(function () {
                    vm.taunt(1);
                });

                return;
            }

            if (
                code === 'KeyP' ||
                key === 'p'
            ) {
                if (event.preventDefault) {
                    event.preventDefault();
                }

                $scope.$evalAsync(function () {
                    vm.taunt(2);
                });

                return;
            }

            var player = 0;
            var index = -1;

            if (code === 'KeyQ' || key === 'q') {
                player = 1;
                index = 0;
            } else if (
                code === 'KeyW' ||
                key === 'w' ||
                key === 'ư'
            ) {
                player = 1;
                index = 1;
            } else if (code === 'KeyA' || key === 'a') {
                player = 1;
                index = 2;
            } else if (code === 'KeyS' || key === 's') {
                player = 1;
                index = 3;
            } else if (code === 'KeyI' || key === 'i') {
                player = 2;
                index = 0;
            } else if (code === 'KeyO' || key === 'o') {
                player = 2;
                index = 1;
            } else if (code === 'KeyK' || key === 'k') {
                player = 2;
                index = 2;
            } else if (code === 'KeyL' || key === 'l') {
                player = 2;
                index = 3;
            }

            if (player === 0 || index < 0) {
                return;
            }

            if (event.preventDefault) {
                event.preventDefault();
            }

            $scope.$evalAsync(function () {
                chooseAnswerFromKeyboard(player, index);
            });
        }

        document.addEventListener('keydown', keyboardHandler);

        $scope.$on('$destroy', function () {
            cancelBattleTimer();
            cancelLazyTimers();

            clearBattleEffects();
            stopBackgroundMusic();
            shutUp();

            document.removeEventListener(
                'keydown',
                keyboardHandler
            );
        });

        vm.getPageTopicCategory();
    }
})();
