(function () {
    'use strict';

    angular.module('Hrm.Question')
        .controller(
            'BattleQuizOnlineController',
            BattleQuizOnlineController
        );

    BattleQuizOnlineController.$inject = [
        '$rootScope',
        '$scope',
        '$state',
        '$stateParams',
        '$interval',
        '$timeout',
        '$cookies',
        '$window',
        'toastr',
        'blockUI',
        'QuestionService',
        'BattleQuizOnlineService',
        'BattleSessionLogin'
    ];

    function BattleQuizOnlineController(
        $rootScope,
        $scope,
        $state,
        $stateParams,
        $interval,
        $timeout,
        $cookies,
        $window,
        toastr,
        blockUI,
        questionService,
        battleService,
        battleSessionLogin
    ) {
        var vm = this;

        if (
            $rootScope.settings &&
            $rootScope.settings.layout
        ) {
            $rootScope.settings.layout.pageContentWhite =
                true;

            $rootScope.settings.layout.pageBodySolid =
                false;

            $rootScope.settings.layout.pageSidebarClosed =
                false;
        }

        vm.room = null;
        syncMobilePlayingPageState(true);
        vm.roomCodeInput = '';

        vm.creatingRoom = false;
        vm.joiningRoom = false;
        vm.savingSettings = false;
        vm.savingLobbyTopics = false;
        vm.lobbyTopicEditorOpen = false;
        vm.startingMatch = false;
        vm.refreshingPrivateState = false;
        vm.changingSpectator = false;
        vm.kickingPlayer = false;
        vm.assigningTeamUsername = '';
        vm.assigningTeamNumber = 0;
        vm.carrySavingUsername = '';
        vm.randomizingTeams = false;
        vm.teamManagerOpen = false;
        vm.teamManagerNewUsernames = [];
        var teamManagerTrigger = null, teamManagerParent = null, teamManagerNextSibling = null;
        var teamManagerSeenRoom = '', teamManagerSeenPlayers = Object.create(null);
        vm.draggingPlayerUsername = '';

        vm.realtimeConnected = false;
        vm.connectionMode = 'CONNECTING';

        vm.answerLocked = false;
        vm.lastAnswerCorrect = null;
        vm.lastAnswerPartial = false;
        vm.lastAnswerMessage = '';
        vm.guessAnswerText = '';
        vm.revealingGuessLetter = false;
        vm.guessSubmitting = false;
        vm.revealingGuessAnswer = false;
        vm.advancingGuessQuestion = false;

        vm.usingSkill = false;
        vm.choosingPassword = false;
        vm.guessingPassword = false;
        vm.passwordGuessStage = 'idle';
        vm.passwordGuessResult = null;
        vm.passwordGuessTargetName = '';
        vm.availableSkillTargets = [];
        vm.skillTargetModalOpen = false;
        vm.personalSkillNotice = null;
        vm.skillHitEffect = null;
        vm.redistributionNotice = null;
        vm.redistributionPick = null;
        vm.redistributionDonors = [];
        vm.redistributionRecipients = [];
        vm.rankingModalOpen = false;
        vm.skillActivityModalOpen = false;
        vm.petPickerModalOpen = false;
        vm.wrongQuestionsModalOpen = false;
        vm.wrongQuestions = [];
        vm.kickConfirmModalOpen = false;
        vm.playerToKick = null;
        vm.qrModalOpen = false;
        vm.scannerModalOpen = false;
        vm.roomLink = '';
        vm.qrImageUrl = '';
        vm.cameraStarting = false;
        vm.cameraError = '';
        vm.cameraActive = false;
        vm.cameraAwaitingPermission = true;
        vm.cameraZoomSupported = false;
        vm.cameraZoom = 1;
        vm.cameraZoomMin = 1;
        vm.cameraZoomMax = 1;
        vm.cameraZoomStep = 0.1;

        /*
         * CLASSIC: số giây của câu hiện tại.
         * COUNTDOWN: tổng số giây còn lại của trận.
         */
        vm.countdown = 0;

        vm.vocabPickerOpen = false;
        vm.vocabSearch = '';
        vm.vocabRows = [];
        vm.loadingTopics = false;
        vm.topicLoadError = '';
        var vocabCategoryRequest, vocabOwnerId;
        var vocabRoots = [], vocabExpanded = Object.create(null);
        var vocabRowBatchSize = 120;
        vm.finishedRoomRemainingLabel = '';
        var topicLoadRequestId = 0;
        vm.topicOwners = [];
        vm.selectedTopicOwner = null;

        // Keep selected topics when switching category, as in the task assignment picker.
        vm.selectedTopicsToCreate = [];
        vm.questionSource = 'VOCABULARY';
        vm.exerciseTests = [];
        vm.selectedExerciseTests = [];
        vm.exerciseAnswers = {};
        vm.findMistakesEditor = {};
        vm.exerciseSearch = '';
        vm.exercisePage = 1;
        vm.exerciseTotalPages = 1;
        vm.exercisePickerVersion = $window.APP_VERSION || '20261016_1';
        vm.exercisePickerOpen = false; vm.exerciseFolderId = null;
        vm.exerciseFolders = []; vm.visibleExerciseFolders = []; vm.exerciseBreadcrumbs = [];
        var exerciseFolderRequest = 0, exercisePickerTrigger = null, exerciseFolderLoad = null, exerciseTestLoad = null;
        function rebuildExerciseFolders() {
            var byId = {}, query = String(vm.exerciseSearch || '').trim().toLocaleLowerCase();
            vm.exerciseFolders.forEach(function (folder) { byId[String(folder.id)] = folder; });
            vm.visibleExerciseFolders = vm.exerciseFolders.filter(function (folder) {
                return query ? String(folder.name || '').toLocaleLowerCase().indexOf(query) >= 0 :
                    vm.exerciseFolderId == null ? !byId[String(folder.parentId)] : String(folder.parentId) === String(vm.exerciseFolderId);
            });
            vm.exerciseBreadcrumbs = [];
            var current = byId[String(vm.exerciseFolderId)], seen = {};
            while (current && !seen[String(current.id)]) {
                seen[String(current.id)] = true; vm.exerciseBreadcrumbs.unshift(current); current = byId[String(current.parentId)];
            }
        }
        vm.loadExerciseFolders = function () {
            var request = ++exerciseFolderRequest;
            if (exerciseFolderLoad && exerciseFolderLoad.cancel) { exerciseFolderLoad.cancel(); }
            vm.exerciseFolderError = ''; vm.loadingExerciseFolders = true;
            var promise = battleService.getExerciseFolders ? battleService.getExerciseFolders() : null;
            exerciseFolderLoad = promise;
            if (promise) {
                return promise.then(function (folders) {
                    if (destroyed || request !== exerciseFolderRequest) { return; }
                    exerciseFolderLoad = null;
                    vm.exerciseFolders = folders || []; vm.loadingExerciseFolders = false; rebuildExerciseFolders();
                }, function (error) {
                    if (destroyed || request !== exerciseFolderRequest) { return; }
                    exerciseFolderLoad = null; vm.loadingExerciseFolders = false;
                    vm.exerciseFolderError = error && error.battleCatalogTimeout
                        ? 'Tải thư mục quá 15 giây. Bấm để thử lại.' : 'Không tải được thư mục. Bấm để thử lại.';
                });
            } else { vm.loadingExerciseFolders = false; }
        };
        function cancelExerciseCatalogRequests() {
            exerciseFolderRequest++; exerciseRequestId++; exerciseTopicRequestId++;
            if (exerciseFolderLoad && exerciseFolderLoad.cancel) { exerciseFolderLoad.cancel(); }
            if (exerciseTestLoad && exerciseTestLoad.cancel) { exerciseTestLoad.cancel(); }
            exerciseFolderLoad = null; exerciseTestLoad = null;
            vm.loadingExerciseFolders = false; vm.loadingExercises = false; vm.loadingExerciseTopics = false;
        }
        vm.openExercisePicker = function (event) {
            vm.exercisePickerOpen = true; exercisePickerTrigger = (event && event.currentTarget) || exercisePickerTrigger;
            vm.loadExerciseFolders();
            if (vm.exerciseFilterMode === 'TOPIC' && (exerciseTopicsOwnerId !== vm.exerciseTopicOwnerId || !exerciseTopicsLoaded)) {
                vm.loadExerciseTopicSource();
            }
            $window.document.body.classList.add('battle-exercise-picker-open');
            $timeout(vm.focusExercisePicker, 0);
            rebuildExerciseFolders(); return vm.loadExerciseTests(1);
        };
        vm.focusExercisePicker = function () {
            var input = vm.exercisePickerOpen && $window.document.getElementById('battle-exercise-folder-search');
            if (input && input.focus) { input.focus(); }
        };
        vm.closeExercisePicker = function () {
            vm.exercisePickerOpen = false; cancelExerciseCatalogRequests();
            $window.document.body.classList.remove('battle-exercise-picker-open');
            if (exercisePickerTrigger && exercisePickerTrigger.focus) { exercisePickerTrigger.focus(); }
            exercisePickerTrigger = null;
        };
        vm.openExerciseFolder = function (id) { vm.exerciseFolderId = id == null ? null : id; vm.exerciseSearch = ''; rebuildExerciseFolders(); return vm.loadExerciseTests(1); };
        vm.searchExerciseCatalog = function () { rebuildExerciseFolders(); return vm.loadExerciseTests(1); };
        vm.exerciseFilterMode = 'ALL';
        vm.exerciseTopicOwnerId = null;
        vm.exerciseTopicCategoryId = null;
        vm.exerciseTopicId = null;
        vm.exerciseTopicCategories = [];
        vm.exerciseSourceTopics = [];
        vm.exerciseTopics = [];
        var exerciseRequestId = 0, exerciseTopicRequestId = 0, exerciseTopicsOwnerId = null, exerciseTopicsLoaded = false;
        vm.loadExerciseTopicSource = function () {
            var requestId = ++exerciseTopicRequestId;
            exerciseTopicsLoaded = false;
            vm.exerciseTopicCategoryId = null; vm.exerciseTopicId = null;
            vm.exerciseTopicCategories = []; vm.exerciseSourceTopics = []; vm.exerciseTopics = [];
            vm.loadingExerciseTopics = true; vm.exerciseTopicError = '';
            return questionService.getTopicsForGames({userId: vm.exerciseTopicOwnerId}, 1, 10000000).then(function (data) {
                if (requestId !== exerciseTopicRequestId) { return; }
                exerciseTopicsOwnerId = vm.exerciseTopicOwnerId;
                exerciseTopicsLoaded = true;
                vm.exerciseSourceTopics = (data && data.content) || [];
                vm.exerciseTopics = vm.exerciseSourceTopics;
                var seen = {};
                vm.exerciseSourceTopics.forEach(function (topic) {
                    var category = topic.topicCategory;
                    if (category && category.id != null && !seen[category.id]) {
                        seen[category.id] = true; vm.exerciseTopicCategories.push(category);
                    }
                });
                vm.exerciseTopicCategories.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
                vm.loadingExerciseTopics = false;
            }, function () {
                if (requestId !== exerciseTopicRequestId) { return; }
                vm.loadingExerciseTopics = false; vm.exerciseTopicError = 'Không tải được topic. Bấm để thử lại.';
            });
        };
        vm.changeExerciseFilter = function () {
            if (vm.exerciseFilterMode === 'TOPIC' && exerciseTopicsOwnerId !== vm.exerciseTopicOwnerId) { vm.loadExerciseTopicSource(); }
            return vm.loadExerciseTests(1);
        };
        vm.changeExerciseTopicSource = function () { vm.loadExerciseTopicSource(); return vm.loadExerciseTests(1); };
        vm.changeExerciseTopicCategory = function () {
            vm.exerciseTopicId = null;
            vm.exerciseTopics = vm.exerciseSourceTopics.filter(function (topic) {
                return vm.exerciseTopicCategoryId == null || (topic.topicCategory && topic.topicCategory.id === vm.exerciseTopicCategoryId);
            });
            return vm.loadExerciseTests(1);
        };
        vm.loadExerciseTests = function (page) {
            var requestId = ++exerciseRequestId, filterByTopics = vm.exerciseFilterMode === 'TOPIC';
            if (exerciseTestLoad && exerciseTestLoad.cancel) { exerciseTestLoad.cancel(); }
            vm.loadingExercises = true; vm.exerciseLoadError = '';
            vm.exercisePage = page || 1;
            var searchingFolders = vm.exercisePickerOpen && String(vm.exerciseSearch || '').trim().length > 0;
            var request = battleService.getExerciseTests({questionType: {id: 11}, type: 100, status: 7, lower: 0, upper: 100,
                testFolderId: vm.exercisePickerOpen && !searchingFolders ? vm.exerciseFolderId : null,
                withoutTestFolder: vm.exercisePickerOpen && !searchingFolders && vm.exerciseFolderId == null,
                includeSubfolders: searchingFolders || !vm.exercisePickerOpen,
                withoutTopics: vm.exerciseFilterMode === 'UNASSIGNED',
                topicOwnerUserId: filterByTopics ? vm.exerciseTopicOwnerId : null,
                topicCategoryId: filterByTopics ? vm.exerciseTopicCategoryId : null,
                topicId: filterByTopics ? vm.exerciseTopicId : null,
                testFormat: 'COMPREHENSIVE', textSearch: vm.exerciseSearch, findExactWord: false}, vm.exercisePage, 12);
            exerciseTestLoad = request;
            return request.then(function (data) {
                if (destroyed || requestId !== exerciseRequestId) { return; }
                exerciseTestLoad = null;
                vm.exerciseTests = (data && data.content) || [];
                vm.exerciseTotalPages = Math.max(1, Math.ceil(Number(data && data.totalElements || 0) / 12));
                vm.loadingExercises = false;
            }, function (error) {
                if (destroyed || requestId !== exerciseRequestId) { return; }
                exerciseTestLoad = null; vm.loadingExercises = false; vm.exerciseTests = [];
                vm.exerciseLoadError = error && error.battleCatalogTimeout
                    ? 'Tải đề quá 15 giây. Bấm Thử lại hoặc chọn thư mục khác.' : 'Không tải được danh sách đề. Bấm Thử lại.';
            });
        };
        vm.changeQuestionSource = function (event) {
            if (vm.questionSource === 'COMPREHENSIVE') { vm.openExercisePicker(event); }
            else if (vm.exercisePickerOpen) { vm.closeExercisePicker(); }
            else { cancelExerciseCatalogRequests(); }
        };
        vm.addExerciseTest = function (test) {
            if (!test || vm.selectedExerciseTests.some(function (item) { return item.id === test.id; })) { return; }
            if (vm.selectedExerciseTests.length >= 10) { toastr.warning('Chọn tối đa 10 đề.'); return; }
            vm.selectedExerciseTests.push({id: test.id, title: test.title || 'Đề tổng hợp ' + test.id,
                findMistakes: test.findMistakes === true || undefined});
        };
        vm.removeExerciseTest = function (test) {
            vm.selectedExerciseTests = vm.selectedExerciseTests.filter(function (item) { return item.id !== test.id; });
        };
        vm.locksFindMistakesMode = function () {
            return vm.questionSource === 'COMPREHENSIVE' && vm.selectedExerciseTests.some(function (test) { return test.findMistakes; });
        };
        vm.isFindMistakesRace = function () { return !!(vm.room && vm.room.findMistakesRace); };
        vm.exerciseInputDisabled = function () {
            if (vm.sessionLoginRequired) { return true; }
            if (vm.isFindMistakesRace() && vm.room.findMistakesRank > 0) { return true; }
            return !vm.room || vm.room.status !== 'PLAYING' || isSpectator() || vm.answerLocked || vm.claimingGift || vm.giftModalOpen || vm.rottenEggModalOpen || vm.demonBagModalOpen ||
                !!vm.hostVideoReplay ||
                (vm.room.videoSynchronized && vm.room.videoPhase !== 'ANSWERING') ||
                vm.countdown <= 0 || isMeFrozen() || isWrongAnswerPenaltyActive() || vm.isDemonPlayerEliminated() ||
                vm.room.pendingSkillType || vm.room.passwordSelectionRequired || vm.room.pendingPasswordGuessTargetUsername ||
                (isGuessWordMode() && vm.room.guessPhase && vm.room.guessPhase !== 'QUESTION');
        };
        vm.submitExercise = function (automatic) {
            if (vm.sessionLoginRequired) { return; }
            if (!vm.room || vm.room.status !== 'PLAYING' || vm.room.giftOpening || !vm.room.currentQuestion || !vm.room.currentQuestion.exercise ||
                    (vm.room.videoSynchronized && vm.room.videoPhase !== 'ANSWERING') ||
                    (!automatic && vm.exerciseInputDisabled()) || vm.answerLocked || isSpectator()) { return; }
            var exercise = vm.room.currentQuestion.exercise;
            if (automatic && (exercise.answerMode === 'SINGLE' || vm.room.questionTimerPaused || vm.countdown > 0)) { return; }
            var findingMistakes = exercise.answerMode === 'FIND_MISTAKES';
            if (!automatic && !findingMistakes && exercise.answerMode !== 'LISTENING' && exercise.items.some(function (item) {
                var values = vm.exerciseAnswers[item.id] || [];
                return !values.length || values.some(function (value) { return !String(value || '').trim(); });
            })) { toastr.warning('Điền đủ các đáp án trước khi nộp.'); return; }
            var submittedAnswers = angular.copy(vm.exerciseAnswers);
            if (findingMistakes) {
                var pack = vm.findMistakesEditor.pack;
                var edit = pack && pack._findMistakesEdit;
                var correction = edit && String(edit.text || '').trim();
                var slot = edit && pack.subQuestions[edit.index];
                submittedAnswers = {};
                exercise.items.forEach(function (item) {
                    var saved = (vm.exerciseAnswers[item.id] || [])[0];
                    var value = correction && slot && String(slot.id) === String(item.id)
                        ? edit.candidate.id + '|' + correction : saved;
                    if (value) { submittedAnswers[item.id] = [value]; }
                });
                if (!automatic && !Object.keys(submittedAnswers).length) {
                    toastr.warning('Chọn và sửa ít nhất một vị trí trước khi nộp.');
                    return;
                }
            }
            if (exercise.answerMode === 'LISTENING') {
                // Blank gaps count as incorrect on the server; 90% is sufficient.
                angular.forEach(exercise.items, function (item) {
                    var values = submittedAnswers[item.id];
                    if (!values || !values.length) { submittedAnswers[item.id] = ['']; }
                });
            }
            if (automatic) {
                var key = String(vm.room.currentQuestion.id) + ':' + String(vm.room.currentQuestion.sequence);
                if (autoSubmittedQuestionKey === key || !exercise.items.some(function (item) {
                    return (submittedAnswers[item.id] || []).some(function (value) { return !!String(value || '').trim(); });
                })) { return; }
                autoSubmittedQuestionKey = key;
            }
            answer({key: 'EXERCISE', exerciseAnswers: submittedAnswers, autoSubmitted: automatic === true});
        };

        vm.hostVideoApi = {};
        vm.hostVideoSeconds = 0;
        vm.hostVideoDuration = 0;
        vm.videoSyncError = '';
        vm.hostVideoQuestionModalOpen = false;
        vm.hostVideoQuestionListOpen = false;
        vm.hostVideoAnswersOpen = false; vm.hostVideoAnswers = null;
        var hostVideoAnswersFocus, hostVideoReviewRefreshPending = false;
        vm.hostVideoQuestionList = [];
        vm.hostVideoQuestionListLoading = false;
        vm.hostVideoQuestionListError = '';
        var hostVideoListRequest = 0, hostVideoListSource = '', hostVideoListFocus;
        var hostVideoListScrollKey = '', hostVideoListScrollTimer;
        vm.hostVideoReplay = null;
        vm.hostVideoReplayConfirmOpen = false;
        vm.hostVideoReopening = false;
        vm.hostVideoReplayError = '';
        vm.hostQuestionTimerBusy = false;
        vm.matchControlBusy = false;
        vm.canExtendMatchTime = function () {
            if (!vm.room || vm.room.status !== 'PLAYING' || !isHost() || vm.countdown <= 0) { return false; }
            if (vm.room.giftOpening) { return true; }
            if (vm.room.videoSynchronized) { return vm.room.videoPhase === 'ANSWERING'; }
            return !isGuessWordMode() || vm.room.guessPhase === 'QUESTION';
        };
        function runHostMatchControl(action) {
            if (!vm.room || vm.room.status !== 'PLAYING' || !isHost() || vm.matchControlBusy) { return; }
            var code = vm.room.code;
            vm.matchControlBusy = true;
            return battleService[action](code).then(function (room) {
                if (vm.room && vm.room.code === code) { applyRoom(room, false); }
            }, showRequestError).finally(function () { vm.matchControlBusy = false; });
        }
        vm.extendMatchTime = function () {
            if (!vm.canExtendMatchTime()) { return; }
            return runHostMatchControl('extendMatchTime');
        };
        vm.finishMatch = function () { return runHostMatchControl('finishMatch'); };
        vm.isClassicMode = function () { return !!(vm.room && vm.room.settings && vm.room.settings.mode === 'CLASSIC'); };
        vm.canControlQuestionAdvance = function () { return !!(vm.room && (vm.isClassicMode() || vm.room.videoSynchronized)); };
        vm.isClassicAuto = function () { return !vm.room || vm.room.classicAutoAdvance !== false; };
        vm.classicPreviewAnswerKey = '';
        vm.isClassicHostPreview = function () {
            return vm.isClassicMode() && vm.room.status === 'PLAYING' && !vm.room.videoSynchronized && isHost() && isSpectator();
        };
        vm.selectClassicPreview = function (option) {
            if (vm.isClassicHostPreview() && option && vm.room.currentQuestion &&
                    (vm.room.currentQuestion.answers || []).some(function (answer) { return answer.key === option.key; })) {
                vm.classicPreviewAnswerKey = option.key;
            }
        };
        function runClassicControl(action) {
            if (!vm.canControlQuestionAdvance() || vm.room.status !== 'PLAYING' || !isHost() || vm.matchControlBusy || vm.hostVideoReplay) { return; }
            if (action === 'nextClassicQuestion' && (vm.isClassicAuto() || !vm.room.classicAnswerRevealed)) { return; }
            var code = vm.room.code, sequence = vm.room.currentQuestion && vm.room.currentQuestion.sequence;
            var deadline = vm.room.questionEndsAt, video = vm.room.videoSynchronized === true;
            var round = Number(vm.room.videoQuestionRound || 0), generation = videoMatchGeneration;
            vm.matchControlBusy = true;
            var request = action === 'setClassicAutoAdvance'
                ? (video ? battleService.setClassicAutoAdvance(code, !vm.isClassicAuto(), sequence, round) : battleService.setClassicAutoAdvance(code, !vm.isClassicAuto()))
                : (video ? battleService.nextClassicQuestion(code, sequence, deadline, round) : battleService.nextClassicQuestion(code, sequence, deadline));
            return request.then(function (room) {
                if (!destroyed && vm.room && vm.room.code === code && vm.room.status === 'PLAYING' && vm.room.questionEndsAt === deadline &&
                        (!video || (Number(vm.room.videoQuestionRound || 0) === round && generation === videoMatchGeneration)) &&
                        (vm.room.currentQuestion && vm.room.currentQuestion.sequence) === sequence) { applyRoom(room, false); }
            }, showRequestError).finally(function () { vm.matchControlBusy = false; });
        }
        vm.toggleClassicAuto = function () { return runClassicControl('setClassicAutoAdvance'); };
        vm.nextClassicQuestion = function () { return runClassicControl('nextClassicQuestion'); };
        vm.hostVideoFullscreen = false;
        vm.videoAnswerToast = null;
        var hostVideoQuestionKey = '', hostVideoQuestionFocus;
        var videoAnswerToastTimer, videoMatchGeneration = 0, lastVideoAnswerToastSequence = 0;
        var videoTransitionKey = '', videoCheckpointPending = false, videoCheckpointAt = 0;
        var videoRetryTimer, hostVideoStateKey = '', hostVideoSourceId = '';
        var hostVideoResume = null;
        vm.toggleHostQuestionTimer = function () {
            if (vm.hostQuestionTimerBusy || !canShowHostVideoQuestion()) { return; }
            var code = vm.room.code, pause = vm.room.questionTimerPaused !== true;
            vm.hostQuestionTimerBusy = true;
            battleService.setQuestionTimerPaused(code, pause).then(function (room) {
                if (vm.room && vm.room.code === code) { applyRoom(room, false); }
            }, showRequestError).finally(function () { vm.hostQuestionTimerBusy = false; });
        };
        function syncHostVideoFullscreen() {
            var stage = $window.document.getElementById('battle-host-video-stage');
            vm.hostVideoFullscreen = $window.document.fullscreenElement === stage;
        }
        function hostVideoFullscreenChanged() {
            $scope.$evalAsync(function () { syncHostVideoFullscreen(); if (vm.teamManagerOpen) { placeTeamManager(); } });
        }
        vm.toggleHostVideoFullscreen = function () {
            var stage = $window.document.getElementById('battle-host-video-stage');
            if (!stage) { return; }
            if ($window.document.fullscreenElement === stage) {
                if ($window.document.exitFullscreen) { $window.document.exitFullscreen(); }
            } else if (stage.requestFullscreen) {
                var request = stage.requestFullscreen();
                if (request && request.catch) { request.catch(function () { vm.videoSyncError = 'Trình duyệt không cho mở toàn màn hình.'; }); }
            }
        };
        vm.videoQuestionOpen = function () { return !vm.room || !vm.room.videoSynchronized || vm.room.videoPhase === 'ANSWERING'; };
        function canShowHostVideoQuestion() {
            return isHost() && vm.room && vm.room.status === 'PLAYING' && vm.room.videoSynchronized &&
                vm.room.videoPhase === 'ANSWERING' && !vm.hostVideoReplay && vm.room.currentQuestion && vm.room.currentQuestion.exercise;
        }
        vm.openHostVideoQuestionModal = function () {
            if (!canShowHostVideoQuestion()) { return; }
            vm.closeHostVideoQuestionList(); vm.closeHostVideoAnswers();
            if (!vm.hostVideoQuestionModalOpen) { hostVideoQuestionFocus = $window.document.activeElement; }
            vm.hostVideoQuestionModalOpen = true;
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.add('battle-host-question-modal-open'); }
            $timeout(function () {
                var modal = $window.document.getElementById('battle-host-video-question-modal');
                if (vm.hostVideoQuestionModalOpen && modal && modal.focus) { modal.focus(); }
            });
        };
        vm.closeHostVideoQuestionModal = function () {
            var wasOpen = vm.hostVideoQuestionModalOpen;
            vm.hostVideoQuestionModalOpen = false;
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.remove('battle-host-question-modal-open'); }
            if (wasOpen && hostVideoQuestionFocus && hostVideoQuestionFocus.focus && hostVideoQuestionFocus.isConnected !== false) {
                hostVideoQuestionFocus.focus();
            }
            hostVideoQuestionFocus = null;
        };
        function syncHostVideoQuestionModal() {
            if (!canShowHostVideoQuestion()) {
                vm.closeHostVideoQuestionModal(); hostVideoQuestionKey = ''; return;
            }
            var key = vm.room.code + ':' + vm.room.currentQuestion.sequence + ':' + (vm.room.videoQuestionRound || 0);
            if (hostVideoQuestionKey !== key) {
                hostVideoQuestionKey = key; if (!vm.hostVideoAnswersOpen) { vm.openHostVideoQuestionModal(); }
            }
        }
        function refreshHostVideoReview() {
            if (!isHost() || !vm.room || !vm.room.videoSynchronized || destroyed || typeof battleService.getRoom !== 'function') { return; }
            if (vm.refreshingPrivateState) { hostVideoReviewRefreshPending = true; return; }
            refreshPrivateRoomState();
        }
        function latestHostVideoReview() {
            if (!isHost() || !vm.room) { return null; }
            if (vm.room.videoReview) { return vm.room.videoReview; }
            // Compatibility with a server that already supports manual Classic review.
            if (vm.room.videoSynchronized && vm.room.classicAnswerRevealed && vm.room.currentQuestion &&
                    (vm.room.classicStudentAnswers || []).length) {
                return {questionSequence: vm.room.currentQuestion.sequence, videoQuestionRound: vm.room.videoQuestionRound || 0,
                    questionPreview: vm.room.currentQuestion.exercise && vm.room.currentQuestion.exercise.title,
                    correctAnswer: vm.room.classicCorrectAnswer, studentAnswers: vm.room.classicStudentAnswers || []};
            }
            return null;
        }
        function focusHostVideoAnswers() {
            $timeout(function () {
                var modal = $window.document.getElementById('battle-host-video-answers-modal');
                if (vm.hostVideoAnswersOpen && modal && modal.focus) { modal.focus(); }
            });
        }
        vm.hasHostVideoReview = function () { return !!latestHostVideoReview(); };
        vm.openHostVideoAnswers = function () {
            if (!isHost() || !vm.room || ['PLAYING', 'FINISHED'].indexOf(vm.room.status) < 0 ||
                    (!vm.room.videoSynchronized && !latestHostVideoReview())) { return; }
            var origin = $window.document.activeElement;
            vm.closeHostVideoQuestionModal(); vm.closeHostVideoQuestionList();
            hostVideoAnswersFocus = origin;
            vm.hostVideoAnswers = angular.copy(latestHostVideoReview());
            vm.hostVideoAnswersOpen = true;
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.add('battle-host-video-answers-open'); }
            focusHostVideoAnswers();
            if (!vm.hostVideoAnswers) { refreshHostVideoReview(); }
        };
        vm.closeHostVideoAnswers = function () {
            var wasOpen = vm.hostVideoAnswersOpen;
            vm.hostVideoAnswersOpen = false; vm.hostVideoAnswers = null;
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.remove('battle-host-video-answers-open'); }
            var origin = hostVideoAnswersFocus && hostVideoAnswersFocus.isConnected !== false ? hostVideoAnswersFocus :
                $window.document.getElementById('battle-host-video-answers-open');
            if (wasOpen && origin && origin.focus) { origin.focus(); }
            hostVideoAnswersFocus = null;
        };
        vm.closeHostVideoQuestionList = function () {
            var wasOpen = vm.hostVideoQuestionListOpen;
            vm.hostVideoQuestionListOpen = false; hostVideoListRequest++;
            $timeout.cancel(hostVideoListScrollTimer); hostVideoListScrollKey = '';
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.remove('battle-host-question-list-open'); }
            if (wasOpen && hostVideoListFocus && hostVideoListFocus.focus && hostVideoListFocus.isConnected !== false) { hostVideoListFocus.focus(); }
            hostVideoListFocus = null;
        };
        function scrollHostVideoQuestionList(force) {
            if (!vm.hostVideoQuestionListOpen || vm.hostVideoQuestionListLoading || !vm.hostVideoQuestionList.length || !vm.room.currentQuestion) { return; }
            var key = vm.room.code + ':' + vm.hostVideoQuestionListCurrentSequence();
            if (!force && key === hostVideoListScrollKey) { return; }
            hostVideoListScrollKey = key;
            $timeout.cancel(hostVideoListScrollTimer);
            hostVideoListScrollTimer = $timeout(function () {
                if (!vm.hostVideoQuestionListOpen || destroyed) { return; }
                var modal = $window.document.getElementById('battle-host-video-question-list');
                var viewport = modal && modal.querySelector('.battle-online-host-question-list-body');
                var row = modal && modal.querySelector('li.is-current');
                if (!row || !viewport || !viewport.clientHeight) { return; }
                var viewportTop = viewport.getBoundingClientRect().top + 8;
                var viewportBottom = viewportTop + viewport.clientHeight - 16;
                var rowBounds = row.getBoundingClientRect();
                if (rowBounds.top < viewportTop) {
                    viewport.scrollTop -= viewportTop - rowBounds.top;
                } else if (rowBounds.bottom > viewportBottom) {
                    viewport.scrollTop += rowBounds.bottom - viewportBottom;
                }
            });
        }
        function hostVideoListResize() { scrollHostVideoQuestionList(true); }
        vm.hostVideoQuestionListCurrentSequence = function () {
            return vm.hostVideoReplay ? vm.hostVideoReplay.sequence : vm.room && vm.room.currentQuestion && vm.room.currentQuestion.sequence;
        };
        function clearHostVideoReplay() {
            vm.hostVideoReplayConfirmOpen = false; vm.hostVideoReplay = null; vm.hostVideoReplayError = '';
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.remove('battle-host-video-replay-confirm-open'); }
        }
        vm.seekHostVideoQuestion = function (question) {
            if (!isHost() || !vm.room || vm.room.status !== 'PLAYING' || !vm.hostVideoApi.ready ||
                    vm.hostVideoReopening || !currentVideo() || !question || !vm.hostVideoQuestionList.some(function (item) { return item.sequence === question.sequence; })) { return; }
            vm.closeHostVideoQuestionList(); vm.closeHostVideoQuestionModal(); vm.closeHostVideoAnswers(); $timeout.cancel(videoRetryTimer);
            vm.hostVideoReplay = {sequence: question.sequence, seconds: question.seconds, preview: question.preview,
                sourceId: currentVideo().videoSourceId, roomCode: vm.room.code};
            vm.hostVideoApi.pause(); vm.hostVideoApi.seek(question.seconds);
            vm.hostVideoReplayConfirmOpen = true; vm.hostVideoReplayError = '';
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.add('battle-host-video-replay-confirm-open'); }
            $timeout(function () {
                var modal = $window.document.getElementById('battle-host-video-replay-confirm');
                if (vm.hostVideoReplayConfirmOpen && modal && modal.focus) { modal.focus(); }
            });
        };
        vm.confirmHostVideoReplay = function (reopen) {
            if (!vm.hostVideoReplay || vm.hostVideoReopening || !vm.room || vm.room.status !== 'PLAYING') { return; }
            if (!reopen) {
                vm.hostVideoReplayConfirmOpen = false;
                if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.remove('battle-host-video-replay-confirm-open'); }
                vm.hostVideoApi.play();
                $timeout(function () { var button = $window.document.getElementById('battle-host-video-resume-match'); if (button && button.focus) { button.focus(); } });
                return;
            }
            var selected = vm.hostVideoReplay, generation = videoMatchGeneration;
            vm.hostVideoReopening = true; vm.hostVideoReplayError = '';
            battleService.reopenVideoQuestion(vm.room.code, vm.room.currentQuestion.sequence, selected.sequence, selected.sourceId).then(function (room) {
                if (destroyed || !vm.room || vm.room.code !== selected.roomCode || generation !== videoMatchGeneration) { return; }
                clearHostVideoReplay(); applyRoom(room, false); syncHostVideo(true); syncHostVideoQuestionModal();
            }, function () {
                if (vm.hostVideoReplay === selected) { vm.hostVideoReplayError = 'Không mở lại được câu hỏi. Hãy thử lại.'; }
            }).finally(function () { vm.hostVideoReopening = false; });
        };
        vm.resumeHostVideoMatch = function () {
            if (vm.hostVideoReopening) { return; }
            vm.hostVideoSeconds = vm.room && vm.room.videoPositionSeconds || 0;
            clearHostVideoReplay(); syncHostVideo(true); syncHostVideoQuestionModal();
        };
        vm.openHostVideoQuestionList = function () {
            if (!isHost() || !vm.room || vm.room.status !== 'PLAYING' || !currentVideo() || !currentVideo().videoUrl) { return; }
            vm.closeHostVideoQuestionModal(); vm.closeHostVideoAnswers();
            if (!vm.hostVideoQuestionListOpen) { hostVideoListFocus = $window.document.activeElement; }
            vm.hostVideoQuestionListOpen = true; vm.hostVideoQuestionListLoading = true;
            hostVideoListScrollKey = '';
            vm.hostVideoQuestionList = []; vm.hostVideoQuestionListError = '';
            if ($window.document.body && $window.document.body.classList) { $window.document.body.classList.add('battle-host-question-list-open'); }
            var request = ++hostVideoListRequest, code = vm.room.code;
            hostVideoListSource = currentVideo().videoSourceId;
            $timeout(function () {
                var modal = $window.document.getElementById('battle-host-video-question-list');
                if (vm.hostVideoQuestionListOpen && modal && modal.focus) { modal.focus(); }
            });
            battleService.getVideoQuestions(code).then(function (items) {
                if (request !== hostVideoListRequest || destroyed || !vm.hostVideoQuestionListOpen) { return; }
                vm.hostVideoQuestionList = items; vm.hostVideoQuestionListLoading = false;
                scrollHostVideoQuestionList(true);
            }, function () {
                if (request !== hostVideoListRequest || destroyed || !vm.hostVideoQuestionListOpen) { return; }
                vm.hostVideoQuestionListLoading = false; vm.hostVideoQuestionListError = 'Không tải được danh sách câu hỏi. Hãy thử lại.';
            });
        };
        function clearVideoAnswerToast() {
            $timeout.cancel(videoAnswerToastTimer); videoAnswerToastTimer = null; vm.videoAnswerToast = null;
        }
        function showVideoAnswerToast(correct, sequence, result) {
            if (isSpectator() || sequence < lastVideoAnswerToastSequence) { return; }
            lastVideoAnswerToastSequence = sequence;
            clearVideoAnswerToast();
            var total = result && result.findMistakesTotal;
            vm.videoAnswerToast = {correct: correct, label: correct ? 'Correct' : 'Incorrect'};
            if (total) {
                vm.videoAnswerToast.partial = result.findMistakesCorrect > 0 && !correct;
                vm.videoAnswerToast.label = 'Sửa đúng ' + result.findMistakesCorrect + '/' + total + ' lỗi';
            }
            videoAnswerToastTimer = $timeout(clearVideoAnswerToast, 2200);
        }
        function currentVideo() { return vm.room && vm.room.currentQuestion && vm.room.currentQuestion.exercise; }
        function sendVideoEvent(event, seconds) {
            if (vm.sessionLoginRequired) { return; }
            if (!isHost() || !vm.room || vm.room.status !== 'PLAYING' || !currentVideo() || !currentVideo().videoUrl) { return; }
            var code = vm.room.code, sequence = vm.room.currentQuestion.sequence;
            var key = code + ':' + sequence + ':' + event;
            if (event !== 'PROGRESS' && videoTransitionKey.indexOf(code + ':' + sequence + ':') === 0) { return; }
            if (event === 'PROGRESS') {
                if (videoCheckpointPending) { return; }
                videoCheckpointPending = true;
            } else { videoTransitionKey = key; }
            battleService.videoEvent(code, sequence, event, seconds).then(function (room) {
                if (event === 'PROGRESS') { return; }
                if (vm.room && vm.room.code === code && vm.room.currentQuestion && vm.room.currentQuestion.sequence === sequence) {
                    vm.videoSyncError = ''; applyRoom(room, false);
                }
            }, function () {
                if (event === 'PROGRESS' || !vm.room || vm.room.code !== code || !vm.room.currentQuestion || vm.room.currentQuestion.sequence !== sequence) { return; }
                if ((event === 'CUE' && vm.room.videoPhase !== 'WATCHING') || (event === 'ENDED' && vm.room.videoPhase !== 'CONTINUING')) { return; }
                vm.videoSyncError = 'Đang thử đồng bộ lại với lớp...';
                $timeout.cancel(videoRetryTimer);
                videoRetryTimer = $timeout(function () {
                    if (vm.room && vm.room.code === code && vm.room.currentQuestion && vm.room.currentQuestion.sequence === sequence &&
                            ((event === 'CUE' && vm.room.videoPhase === 'WATCHING') || (event === 'ENDED' && vm.room.videoPhase === 'CONTINUING'))) {
                        sendVideoEvent(event, seconds);
                    }
                }, 1500);
            }).finally(function () {
                if (event === 'PROGRESS') { videoCheckpointPending = false; }
                else if (videoTransitionKey === key) { videoTransitionKey = ''; }
            });
        }
        function syncHostVideo(force, previousRoom) {
            if (vm.sessionLoginRequired) { return; }
            var content = currentVideo();
            if (!isHost() || vm.hostVideoReplay || !vm.hostVideoApi.ready || !content || !content.videoUrl || hostVideoSourceId !== content.videoSourceId) { return; }
            var key = vm.room.code + ':' + content.videoSourceId + ':' + vm.room.currentQuestion.sequence + ':' + vm.room.videoPhase + ':' + (vm.room.videoQuestionRound || 0);
            if (!force && key === hostVideoStateKey) { return; }
            hostVideoStateKey = key;
            if (vm.room.videoPhase === 'ANSWERING') {
                hostVideoResume = null;
                vm.hostVideoApi.pause();
                vm.hostVideoApi.seek(content.videoTimeSeconds);
            } else {
                var previousVideo = previousRoom && previousRoom.currentQuestion && previousRoom.currentQuestion.exercise;
                var resuming = previousRoom && previousRoom.code === vm.room.code && previousRoom.videoPhase === 'ANSWERING' &&
                    previousVideo && previousVideo.videoSourceId === content.videoSourceId;
                if (force || resuming) {
                    vm.hostVideoSeconds = vm.room.videoPositionSeconds || 0;
                    // An embedded player can still report the old position while the seek is pending.
                    var rewindSeconds = resuming ? previousVideo.videoTimeSeconds - vm.hostVideoSeconds : 0;
                    hostVideoResume = rewindSeconds > 0 ? {cue: previousVideo.videoTimeSeconds, until: Date.now() + rewindSeconds * 1000} : null;
                    vm.hostVideoApi.seek(vm.hostVideoSeconds);
                }
                vm.hostVideoApi.play();
            }
        }
        vm.hostVideoReady = function (api, sourceId) {
            if (sourceId != null && sourceId !== (currentVideo() || {}).videoSourceId) { return; }
            vm.hostVideoApi = api; hostVideoSourceId = (currentVideo() || {}).videoSourceId;
            vm.hostVideoSeconds = vm.room.videoPositionSeconds || 0; vm.hostVideoDuration = 0;
            syncHostVideo(true);
        };
        vm.playHostVideo = function () { if (!vm.sessionLoginRequired && vm.hostVideoApi.ready && (vm.hostVideoReplay || vm.room.videoPhase !== 'ANSWERING')) { vm.hostVideoApi.play(); } };
        vm.hostVideoState = function (playing, sourceId) {
            if (vm.sessionLoginRequired) { if (playing && vm.hostVideoApi.ready) { vm.hostVideoApi.pause(); } return; }
            if (sourceId != null && sourceId !== (currentVideo() || {}).videoSourceId) { return; }
            if (playing && !vm.hostVideoReplay && vm.room && vm.room.videoPhase === 'ANSWERING' && vm.hostVideoApi.ready) { vm.hostVideoApi.pause(); }
        };
        vm.hostVideoProgress = function (seconds, duration, sourceId) {
            if (vm.sessionLoginRequired) { return; }
            if (sourceId != null && sourceId !== (currentVideo() || {}).videoSourceId) { return; }
            if (!vm.hostVideoReplay && hostVideoResume) {
                if (seconds >= hostVideoResume.cue && Date.now() < hostVideoResume.until) { return; }
                hostVideoResume = null;
            }
            vm.hostVideoSeconds = seconds; vm.hostVideoDuration = duration;
            if (vm.hostVideoReplay && !vm.hostVideoReplayConfirmOpen) {
                vm.hostVideoQuestionList.forEach(function (question) {
                    if (question.seconds <= seconds) { vm.hostVideoReplay.sequence = question.sequence; }
                });
                scrollHostVideoQuestionList(false);
            }
            var content = currentVideo();
            if (!isHost() || vm.hostVideoReplay || !content || !content.videoUrl || !vm.room || vm.room.status !== 'PLAYING') { return; }
            if (vm.room.videoPhase === 'ANSWERING') { return; }
            if (vm.room.videoPhase === 'WATCHING' && seconds >= content.videoTimeSeconds) {
                vm.hostVideoApi.pause(); vm.hostVideoApi.seek(content.videoTimeSeconds);
                sendVideoEvent('CUE', seconds); return;
            }
            if (vm.room.videoPhase === 'CONTINUING' && duration > 0 && seconds >= duration) { vm.hostVideoEnded(); return; }
            if (Date.now() - videoCheckpointAt >= 1000) {
                videoCheckpointAt = Date.now(); sendVideoEvent('PROGRESS', seconds);
            }
        };
        vm.hostVideoEnded = function (sourceId) {
            if (vm.sessionLoginRequired) { return; }
            if (vm.hostVideoReplay || (hostVideoResume && Date.now() < hostVideoResume.until)) { return; }
            if (sourceId != null && sourceId !== (currentVideo() || {}).videoSourceId) { return; }
            if (vm.room && vm.room.videoPhase === 'CONTINUING') { sendVideoEvent('ENDED', vm.hostVideoSeconds); }
            else if (vm.room && vm.room.videoPhase === 'WATCHING') {
                vm.videoSyncError = 'Video đã hết trước mốc câu hỏi. Kiểm tra mốc thời gian trong đề.';
            }
        };

        var GUESS_VOICE_VOLUME_KEY = 'battle-online-guess-voice-volume';

        vm.hostSettings = {
            mode: 'CLASSIC',
            shuffleExerciseQuestions: true,

            questionCount: 20,
            secondsPerQuestion: 10,

            countdownMinutes: 5,
            wrongAnswerFreezeSeconds: 3,
            skillsEnabled: true,
            disabledSkillTypes: [],
            giftSpawnSeconds: 3,
            giftBasePoints: 10,
            teamCount: 0,
            doubleActionUsername: '',
            doubleActionUsernames: null,
            guessLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
            guessAdvanceMode: 'AUTO'
        };

        vm.guessLevelOptions = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
        vm.guessVoiceVolume = readGuessVoiceVolume();
        vm.autoReadEnabled = true;
        vm.toggleAutoRead = function () {
            if (!isHost() || !vm.room || vm.room.status !== 'PLAYING') { return; }
            vm.autoReadEnabled = !vm.autoReadEnabled;
            if (!vm.autoReadEnabled && $window.EnglishSpeech) {
                try { $window.EnglishSpeech.cancel(); } catch (ignoreSpeechCancel) { /* Speech must not interrupt the game. */ }
            }
        };

        vm.teamCountOptions = [
            {value: 0, label: 'KHÔNG CHIA ĐỘI'},
            {value: 2, label: '2 ĐỘI'},
            {value: 3, label: '3 ĐỘI'},
            {value: 4, label: '4 ĐỘI'},
            {value: 5, label: '5 ĐỘI'},
            {value: 6, label: '6 ĐỘI'},
            {value: 7, label: '7 ĐỘI'},
            {value: 8, label: '8 ĐỘI'},
            {value: 9, label: '9 ĐỘI'},
            {value: 10, label: '10 ĐỘI'}
        ];

        vm.classicQuestionCountTouched = false;

        /*
         * Khi HOST đang chỉnh mode ở lobby, các WebSocket/polling
         * update do preload không được ghi đè lựa chọn local.
         * Flag sẽ được clear sau khi saveSettings thành công.
         */
        vm.hostModeDirty = false;
        vm.hostExerciseShuffleDirty = false;
        vm.hostSecondsPerQuestionDirty = false;
        vm.hostCountdownMinutesDirty = false;
        vm.hostWrongFreezeDirty = false;
        vm.hostSkillsDirty = false;
        vm.skillOptions = [
            {type: 'FREEZE', name: 'Đóng băng', icon: '❄️'},
            {type: 'REDISTRIBUTE_SCORE', name: 'Chia điểm', icon: '⚖️'},
            {type: 'INVERT', name: 'Đảo lộn', icon: '🙃'},
            {type: 'BREAK_STREAK', name: 'Phá streak', icon: '💥'},
            {type: 'STEAL_SCORE', name: 'Cướp điểm', icon: '💰'},
            {type: 'FIRE_UP', name: 'Cháy lên', icon: '🔥'},
            {type: 'MONEY_BEG', name: 'Xin tí tiền', icon: '🤑'},
            {type: 'RESET_PASSWORD', name: 'Đặt lại mật khẩu', icon: '🔐'},
            {type: 'UNFREEZE', name: 'Giải băng đồng đội', icon: '🧊'}
        ];
        var eggSkillTypes = ['FREEZE', 'STEAL_SCORE', 'INVERT', 'REDISTRIBUTE_SCORE'];
        vm.eggSkillOptions = eggSkillTypes.map(function (type) {
            return vm.skillOptions.filter(function (skill) { return skill.type === type; })[0];
        });
        var demonDefenseSkillOptions = vm.skillOptions.filter(function (skill) {
            return skill.type !== 'STEAL_SCORE';
        });
        vm.getHostSkillOptions = function () {
            if (vm.hostSettings.mode === 'LUM_NGAY') { return vm.eggSkillOptions; }
            return vm.hostSettings.mode === 'DEMON_DEFENSE' ? demonDefenseSkillOptions : vm.skillOptions;
        };
        function normalizeDisabledSkills(types) {
            return (Array.isArray(types) ? types : []).filter(function (type, index, all) {
                return all.indexOf(type) === index && vm.skillOptions.some(function (skill) { return skill.type === type; });
            });
        }
        vm.isHostSkillSelected = function (type) {
            return (vm.hostSettings.disabledSkillTypes || []).indexOf(type) < 0;
        };
        vm.toggleHostSkill = function (type) {
            if (!isHost() || vm.savingSettings || vm.hostSettings.skillsEnabled === false ||
                    !vm.getHostSkillOptions().some(function (skill) { return skill.type === type; })) { return; }
            var disabled = normalizeDisabledSkills(vm.hostSettings.disabledSkillTypes), index = disabled.indexOf(type);
            if (index < 0) { disabled.push(type); } else { disabled.splice(index, 1); }
            vm.hostSettings.disabledSkillTypes = disabled;
            vm.hostSkillsDirty = true;
        };
        vm.isGameSkillEnabled = function (type) {
            return !!vm.room && vm.room.settings.skillsEnabled !== false &&
                (vm.room.settings.mode !== 'LUM_NGAY' || eggSkillTypes.indexOf(type) >= 0) &&
                (vm.room.settings.mode !== 'DEMON_DEFENSE' || type !== 'STEAL_SCORE') &&
                (vm.room.settings.disabledSkillTypes || []).indexOf(type) < 0;
        };
        vm.claimingGift = false;
        vm.lastGiftReward = null;
        vm.giftModalOpen = false;
        var giftModalReturnFocus = null;
        vm.lumLuckyAppearance = 'PUMPKIN';
        vm.giftLuckyAppearance = function () {
            var appearance = vm.room && vm.room.lumLuckyAppearance;
            return appearance === 'PUMPKIN' || appearance === 'LIGHTNING' ? appearance : vm.lumLuckyAppearance;
        };
        vm.giftLuckyName = function () { return vm.giftLuckyAppearance() === 'LIGHTNING' ? 'Sét may mắn' : 'Bí ngô may mắn'; };
        vm.giftLuckyIcon = function () { return vm.giftLuckyAppearance() === 'LIGHTNING' ? '⚡' : '🎃'; };
        vm.giftLuckyImage = function () {
            return getGiftImageWithVersion(vm.giftLuckyAppearance() === 'LIGHTNING'
                ? 'assets/images/battle-lightning.svg' : 'assets/images/battle-pumpkin.svg');
        };
        vm.isLumNgayMode = function () { return !!vm.room && vm.room.settings.mode === 'LUM_NGAY'; };
        var rottenEggThrowCost = 3;
        var rottenEggSkill = 'ROTTEN_EGG_THROW';
        vm.rottenEggModalOpen = false;
        vm.rottenEggTargets = [];
        var rottenEggReturnFocus = null;
        vm.rottenEggThrowCost = rottenEggThrowCost;
        function isRottenEggPlay() {
            return vm.isLumNgayMode() && !vm.isFindMistakesRace() && vm.room.status === 'PLAYING' && !vm.room.giftOpening && !vm.room.videoSynchronized;
        }
        vm.showRottenEggThrow = function () {
            var player = getMe();
            return isRottenEggPlay() && vm.room.settings.skillsEnabled !== false && player && !player.spectator &&
                typeof player.rottenEggCount === 'number';
        };
        function canOfferRottenEgg() {
            return !destroyed && !vm.sessionLoginRequired && vm.showRottenEggThrow() &&
                vm.room.matchEndsAt > serverNow() && !vm.room.pendingSkillType && !vm.isDragonBallCelebrationActive() &&
                !isMeFrozen() && !isWrongAnswerPenaltyActive() && getMe().rottenEggCount >= rottenEggThrowCost;
        }
        function isRottenEggTarget(player) {
            var me = getMe();
            return !!(player && player.username !== vm.currentUser.username && player.connected && !player.spectator &&
                !(player.skillImmunityEndsAt > serverNow()) &&
                !(vm.room.settings.teamCount >= 2 && me && me.teamNumber >= 1 && player.teamNumber === me.teamNumber));
        }
        function closeRottenEggModal() {
            if (!vm.rottenEggModalOpen) { return; }
            vm.rottenEggModalOpen = false;
            var previous = rottenEggReturnFocus;
            rottenEggReturnFocus = null;
            if (previous && !destroyed) {
                $timeout(function () {
                    if (!destroyed && !vm.rottenEggModalOpen && !vm.giftModalOpen && !vm.skillTargetModalOpen && previous.isConnected) {
                        previous.focus({preventScroll: true});
                    }
                }, 0);
            }
        }
        function syncRottenEggModal(returnFocus) {
            var players = !vm.giftModalOpen && !vm.claimingGift && canOfferRottenEgg()
                ? (vm.room.players || []).filter(isRottenEggTarget) : [];
            vm.rottenEggTargets = ((vm.room && vm.room.rottenEggTargetUsernames) || []).map(function (username) {
                return players.filter(function (player) { return player.username === username; })[0];
            }).filter(function (player) { return !!player; });
            if (!vm.rottenEggTargets.length) { closeRottenEggModal(); return; }
            if (vm.rottenEggModalOpen) { return; }
            rottenEggReturnFocus = returnFocus || $window.document.activeElement;
            vm.rottenEggModalOpen = true;
            $timeout(function () {
                var dialog = $window.document.getElementById('battle-target-skill-modal');
                if (!destroyed && vm.rottenEggModalOpen && dialog) { dialog.focus({preventScroll: true}); }
            }, 0);
        }
        vm.throwRottenEgg = function (player) {
            if (!vm.rottenEggModalOpen || vm.throwingRottenEgg || !canOfferRottenEgg() || !player ||
                    (vm.room.rottenEggTargetUsernames || []).indexOf(player.username) < 0 ||
                    !(vm.room.players || []).some(function (target) {
                        return target.username === player.username && isRottenEggTarget(target);
                    })) { return; }
            var code = vm.room.code, gameId = vm.room.giftDrop && vm.room.giftDrop.gameId;
            function isCurrentGame() {
                return !destroyed && isRottenEggPlay() && vm.room.code === code &&
                    vm.room.giftDrop && vm.room.giftDrop.gameId === gameId;
            }
            vm.throwingRottenEgg = true;
            return battleService.useSkill(code, player.username, rottenEggSkill).then(function (room) {
                if (isCurrentGame()) { applyRoom(room, false); }
            }, function (error) {
                if (!isCurrentGame()) { return; }
                showRequestError(error);
                refreshPrivateRoomState();
            }).finally(function () { vm.throwingRottenEgg = false; });
        };
        vm.activeRottenEggSplats = function () {
            if (!isRottenEggPlay()) { return []; }
            var player = getMe();
            var splat = player && !player.spectator && player.rottenEggSplat;
            return splat && splat.correctAnswersRemaining > 0 ? [splat] : [];
        };
        vm.isGiftLightningActive = function () {
            var effect = vm.room && vm.room.giftLightning;
            return !!(vm.isLumNgayMode() && vm.room.status === 'PLAYING' && effect && effect.endsAt > serverNow() && effect.startsAt <= serverNow());
        };
        vm.giftLightningSeconds = function () { return vm.isGiftLightningActive() ? Math.max(0, Math.ceil((vm.room.giftLightning.endsAt - serverNow()) / 1000)) : 0; };
        vm.giftPerryProtectionSeconds = function () {
            if (!vm.isLumNgayMode() || vm.room.status !== 'PLAYING' || isSpectator()) { return 0; }
            var endsAt = Number(vm.room.giftDrop && vm.room.giftDrop.perryHatProtectionEndsAt || 0);
            return Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
        };
        vm.giftDragonBallBoostSeconds = function () {
            if (!vm.isLumNgayMode() || vm.room.status !== 'PLAYING' || isSpectator()) { return 0; }
            var effect = vm.room.giftDrop || {};
            if (!(effect.dragonBallBoostStars >= 1 && effect.dragonBallBoostStars <= 7)) { return 0; }
            return Math.max(0, Math.ceil((Number(effect.dragonBallBoostEndsAt || 0) - serverNow()) / 1000));
        };
        vm.giftDragonBallBoostImage = function () {
            var stars = Number(vm.room && vm.room.giftDrop && vm.room.giftDrop.dragonBallBoostStars || 0);
            return stars >= 1 && stars <= 7
                ? getGiftImageWithVersion('assets/images/learning-pets/dragon-ball-' + stars + '/pet.png') : '';
        };
        vm.hostSettingsTemplate = 'question/views/battle_online_host_settings.html?v=' + encodeURIComponent($window.APP_VERSION || '') + '&vocabPicker=20261028_1';
        vm.eggHostTemplate = 'question/views/battle_online_egg_host.html?v=' + encodeURIComponent($window.APP_VERSION || '') + '&luckyAppearance=20261028_1';
        vm.demonArenaTemplate = 'question/views/battle_online_demon_arena.html?v=' + encodeURIComponent($window.APP_VERSION || '');
        vm.dragonBallCollectionTemplate = 'question/views/battle_online_dragon_collection.html?v=' + encodeURIComponent($window.APP_VERSION || '');
        vm.dragonBallCollection = [1,2,3,4,5,6,7].map(function (stars, index) {
            return {stars: stars, column: [2,4,1,3,5,2,4][index] + ' / span 2',
                image: getGiftImageWithVersion('assets/images/learning-pets/dragon-ball-' + stars + '/pet.png')};
        });
        vm.hasCollectedDragonBall = function (stars) {
            var collection = vm.room && vm.room.giftDrop && vm.room.giftDrop.collectedDragonBalls || [];
            return collection.indexOf(stars) >= 0;
        };
        vm.dragonBallCollectionCount = function () {
            var count = 0;
            for (var stars = 1; stars <= 7; stars++) { if (vm.hasCollectedDragonBall(stars)) { count++; } }
            return count;
        };
        vm.giftSkillImmunitySeconds = function (player) {
            if (!vm.isLumNgayMode() || vm.room.status !== 'PLAYING') { return 0; }
            var endsAt = player ? player.skillImmunityEndsAt : vm.room.giftDrop && vm.room.giftDrop.dragonBallImmunityEndsAt;
            return Math.max(0, Math.ceil((Number(endsAt || 0) - serverNow()) / 1000));
        };
        vm.dragonBallCelebrationSeconds = function () {
            if (!vm.isLumNgayMode() || isSpectator() || ['PLAYING','FINISHED'].indexOf(vm.room.status) < 0) { return 0; }
            var effect = vm.room.giftDrop || {};
            if (expiredDragonBallCelebrations[vm.room.code + ':' + effect.dragonBallCollectionCompletedAt]) { return 0; }
            var end = Number(effect.dragonBallCelebrationEndsAt || 0);
            return Math.max(0, Math.ceil((end - serverNow()) / 1000));
        };
        vm.isDragonBallCelebrationActive = function () { return vm.dragonBallCelebrationSeconds() > 0; };
        var expiredDragonBallCelebrations = {};
        var dragonBallCelebrationWasActive = false, dragonBallCelebrationReturnFocus = null;
        var dragonBallCollectionRefreshKey = '';
        function syncDragonBallCollection() {
            var player = getMe(), effect = vm.room && vm.room.giftDrop;
            if (!vm.isLumNgayMode() || !effect || isSpectator() || !player ||
                    !(player.skillImmunityEndsAt > 0) || effect.dragonBallCollectionCompletedAt > 0 || vm.refreshingPrivateState) { return; }
            var key = vm.room.code + ':' + player.skillImmunityEndsAt;
            if (key !== dragonBallCollectionRefreshKey) {
                dragonBallCollectionRefreshKey = key;
                refreshPrivateRoomState();
            }
        }
        function syncDragonBallCelebration() {
            var effect = vm.room && vm.room.giftDrop || {};
            if (effect.dragonBallCollectionCompletedAt > 0 && effect.dragonBallCelebrationEndsAt <= serverNow()) {
                expiredDragonBallCelebrations[vm.room.code + ':' + effect.dragonBallCollectionCompletedAt] = true;
            }
            var active = vm.isDragonBallCelebrationActive();
            if (active === dragonBallCelebrationWasActive) { return; }
            dragonBallCelebrationWasActive = active;
            if (active) {
                dragonBallCelebrationReturnFocus = $window.document.activeElement;
                $window.document.body.classList.add('battle-dragon-celebrating');
                $timeout(function () {
                    var modal = $window.document.getElementById('battle-dragon-celebration');
                    if (vm.isDragonBallCelebrationActive() && modal && modal.focus) { modal.focus(); }
                }, 0);
            } else {
                $window.document.body.classList.remove('battle-dragon-celebrating');
                var previousFocus = dragonBallCelebrationReturnFocus;
                dragonBallCelebrationReturnFocus = null;
                $timeout(function () {
                    if (!destroyed && previousFocus && previousFocus.focus && previousFocus.isConnected !== false) { previousFocus.focus(); }
                }, 0);
            }
        }
        vm.giftClaimDisabled = function () {
            if (vm.sessionLoginRequired) { return true; }
            if (vm.isFindMistakesRace() && !vm.room.giftOpening) { return true; }
            if (!vm.isLumNgayMode() || vm.room.status !== 'PLAYING' || isSpectator() || vm.isDragonBallCelebrationActive() || vm.claimingGift ||
                    !!vm.room.pendingSkillType || vm.room.giftCredits <= 0 || vm.room.giftCredits == null || vm.countdown <= 0) { return true; }
            if (vm.room.videoSynchronized) { return vm.room.giftOpening !== true; }
            return vm.answerLocked || vm.usingSkill || isMeFrozen() || isWrongAnswerPenaltyActive();
        };
        function getGiftImageWithVersion(image) {
            var version = $window.APP_VERSION || '';
            return image + (version ? (image.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(version) : '');
        }
        function getLegacyGiftRewardLevel(level) {
            level = Number(level);
            return isFinite(level) && level >= 0 && level < 21 ? Math.floor(level) : 0;
        }
        vm.getGiftRewardImage = function (level, skillType, reward) {
            if (Number(level) === -4) {
                return reward && typeof reward.rewardImage === 'string' && reward.rewardImage.trim()
                    ? getGiftImageWithVersion(reward.rewardImage.trim()) : vm.giftLuckyImage();
            }
            if (skillType) { level = 0; }
            if (level === -1) {
                return getGiftImageWithVersion('assets/images/learning-pets/lum-ngay/rotten-egg.png');
            }
            if (!skillType && (level >= 0 || Number(level) === -3) && reward && typeof reward.rewardImage === 'string' && reward.rewardImage.trim()) {
                return getGiftImageWithVersion(reward.rewardImage.trim());
            }
            if (!skillType && Number(level) === -3) {
                return getGiftImageWithVersion('assets/images/learning-pets/perry/perry-hat.png');
            }
            if (!skillType && Number(level) === 21) {
                return getGiftImageWithVersion('assets/images/learning-pets/perry/pet-level-4.png');
            }
            level = getLegacyGiftRewardLevel(level);
            var pets = ['MAM_HOC','CAPYBARA_EGG','CUTE_DOG','CUTE_TOM_CAT','CUTE_JERRY_MOUSE','CUTE_TUFFY_MOUSE','CUTE_PIKACHU'];
            return getPlayerPetImage({selectedPetKey: pets[Math.floor(level / 3)], vocabularyExperienceLevel: level});
        };
        vm.getGiftRewardLabel = function (level, skillType, reward) {
            if (Number(level) === -4) {
                return reward && typeof reward.rewardLabel === 'string' && reward.rewardLabel.trim()
                    ? reward.rewardLabel.trim() : vm.giftLuckyName() + ' — cả phòng +10% tỉ lệ pet từ Mèo Tom trở lên trong 30 giây';
            }
            if (skillType) { return 'Trứng ' + getSkillLabel(skillType); }
            if (level === -1) { return 'Trứng thối'; }
            if ((level >= 0 || Number(level) === -3) && reward && typeof reward.rewardLabel === 'string' && reward.rewardLabel.trim()) {
                return reward.rewardLabel.trim();
            }
            if (Number(level) === -3) { return 'Mũ Perry'; }
            if (Number(level) === 21) { return 'Perry'; }
            level = getLegacyGiftRewardLevel(level);
            var names = ['Mầm Học','Capybara','Cute Dog','Mèo Tom','Chuột Jerry','Chuột Tuffy','Pikachu'];
            return (level % 3 === 0 ? 'Trứng ' : level % 3 === 1 ? 'Trứng vỡ ' : '') + names[Math.floor(level / 3)];
        };
        function focusGiftModal(selector) {
            $timeout(function () {
                if (!vm.giftModalOpen) { return; }
                var modal = $window.document.getElementById('battle-gift-modal');
                var control = modal && modal.querySelector && modal.querySelector(selector);
                if (control && control.focus) { control.focus(); }
                else if (modal && modal.focus) { modal.focus(); }
            }, 0);
        }
        vm.openGiftModal = function () {
            var finalOpening = vm.room && vm.room.giftOpening === true;
            if (vm.isFindMistakesRace() && !finalOpening) { return; }
            if (!vm.isLumNgayMode() || vm.room.status !== 'PLAYING' || isSpectator() || vm.isDragonBallCelebrationActive() || vm.claimingGift ||
                    vm.giftModalOpen || vm.rottenEggModalOpen || (vm.room.videoSynchronized && !finalOpening) ||
                    (!finalOpening && !(vm.room.giftCredits > 0)) || vm.room.pendingSkillType) { return; }
            giftModalReturnFocus = $window.document.activeElement;
            vm.lastGiftReward = null;
            vm.giftModalOpen = true;
            $window.document.body.classList.add('battle-gift-modal-open');
            focusGiftModal('.battle-online-gift-grid button:not([disabled])');
        };
        function focusSkillTarget() {
            $timeout(function () {
                var target = $window.document.querySelector && $window.document.querySelector('.battle-online-skill-target-card:not([disabled]), #battle-redistribution-skip');
                if (!vm.giftModalOpen && !destroyed && target && target.focus) { target.focus(); }
            }, 0);
        }
        vm.closeGiftModal = function (force) {
            if (vm.claimingGift && force !== true) { return; }
            if (force !== true && vm.room && vm.room.status === 'PLAYING' && vm.room.giftOpening === true) { return; }
            vm.giftModalOpen = false;
            vm.lastGiftReward = null;
            $window.document.body.classList.remove('battle-gift-modal-open');
            var trigger = giftModalReturnFocus;
            giftModalReturnFocus = null;
            if (force !== true && vm.skillTargetModalOpen) {
                focusSkillTarget();
            } else if (force !== true && trigger && trigger.focus) {
                $timeout(function () { if (!vm.giftModalOpen && !destroyed) { trigger.focus(); } }, 0);
            }
        };
        vm.dismissGiftReward = function () {
            if (!vm.lastGiftReward) { return; }
            if (vm.room && vm.room.status === 'PLAYING' && vm.room.giftOpening === true) {
                vm.lastGiftReward = null;
                focusGiftModal('.battle-online-gift-grid button:not([disabled])');
            } else { vm.closeGiftModal(); }
        };
        vm.claimGift = function (gift) {
            if (!gift || !vm.giftModalOpen || vm.lastGiftReward || vm.giftClaimDisabled()) { return; }
            var code = vm.room.code, gameId = vm.room.giftDrop && vm.room.giftDrop.gameId;
            var skillReturnFocus;
            vm.claimingGift = true;
            return battleService.claimGift(code, gift.id).then(function (result) {
                if (!vm.room || vm.room.code !== code ||
                        !vm.room.giftDrop || vm.room.giftDrop.gameId !== gameId) { return; }
                var finalReward = result.room && result.room.status === 'FINISHED' &&
                    (result.room.findMistakesRace || result.skillType === 'REDISTRIBUTE_SCORE');
                applyRoom(result.room, false);
                if (!result.room || (!finalReward && (result.room.status !== 'PLAYING' ||
                        (result.room.videoSynchronized && result.room.giftOpening !== true)))) { return; }
                if (result.skillType === 'REDISTRIBUTE_SCORE' && vm.room.redistributionChoice) {
                    vm.closeGiftModal(true);
                    focusSkillTarget();
                    return;
                }
                if (result.rewardLevel === -1 && canOfferRottenEgg() && (vm.room.players || []).some(isRottenEggTarget)) {
                    skillReturnFocus = giftModalReturnFocus;
                    vm.closeGiftModal(true);
                    return;
                }
                vm.lastGiftReward = {level: result.rewardLevel, points: result.points};
                if (result.redistributedPoints > 0) { vm.lastGiftReward.redistributedPoints = result.redistributedPoints; }
                if (result.skillType) { vm.lastGiftReward.skillType = result.skillType; }
                if (result.rewardImage) { vm.lastGiftReward.rewardImage = result.rewardImage; }
                if (result.rewardLabel) { vm.lastGiftReward.rewardLabel = result.rewardLabel; }
                if (finalReward) {
                    vm.giftModalOpen = true;
                    $window.document.body.classList.add('battle-gift-modal-open');
                }
                focusGiftModal('.battle-online-gift-continue');
            }, function (error) { showRequestError(error); refreshPrivateRoomState(); })
            .finally(function () {
                vm.claimingGift = false;
                syncRottenEggModal(skillReturnFocus);
            });
        };
        vm.finishingGiftOpening = false;
        vm.finishGiftOpening = function () {
            if (!isHost() || vm.finishingGiftOpening || !vm.room || vm.room.giftOpening !== true) { return; }
            var code = vm.room.code; vm.finishingGiftOpening = true;
            return battleService.finishGiftOpening(code).then(function (room) {
                if (vm.room && vm.room.code === code) { applyRoom(room, false); }
            }, showRequestError).finally(function () { vm.finishingGiftOpening = false; });
        };
        vm.extendGiftOpening = function () {
            if (!isHost() || vm.finishingGiftOpening || !vm.room || vm.room.giftOpening !== true) { return; }
            var code = vm.room.code; vm.finishingGiftOpening = true;
            return battleService.extendGiftOpening(code).then(function (room) {
                if (vm.room && vm.room.code === code) { applyRoom(room, false); }
            }, showRequestError).finally(function () { vm.finishingGiftOpening = false; });
        };
        vm.hostTeamCountDirty = false;
        vm.hostDoubleActionDirty = false;
        vm.hostGuessLevelsDirty = false;
        vm.hostGuessAdvanceModeDirty = false;

        vm.currentUser =
            readCurrentUser();

        vm.selectedBattlePetKey = String(
            (vm.currentUser || {}).selectedLearningPet || 'MAM_HOC'
        ).toUpperCase();
        vm.savingBattlePet = false;
        var battlePetOptionsLevel = null;
        var battlePetOptionsHalloween = null;
        var battlePetOptionsChristmas = null;
        var battlePetOptions = [];

        vm.currentUserDisplayName =
            getFullName(
                vm.currentUser
            );

        vm.battleDisplayName = '';
        vm.battleDisplayNameDirty = false;
        vm.battleDisplayNameInitialized = false;
        vm.savingBattleDisplayName = false;

        vm.topicOwners = buildTopicOwners();
        vm.exerciseTopicOwnerId = vm.topicOwners.length ? vm.topicOwners[0].id : null;
        vm.selectedTopicOwner = vm.topicOwners.length
            ? vm.topicOwners[0]
            : null;

        var pollingTimer = null;
        var realtimeGeneration = 0;
        var countdownTimer = null;
        var skillHitEffectTimer = null;
        var redistributionNoticeTimer = null;
        var passwordGuessPhaseTimer = null;
        var passwordGuessRequestTimer = null;
        var passwordGuessAttemptId = 0;
        var passwordGuessResultRoom = null;
        var battleViewMusicPlayer = null;
        var battleViewMusicPlayerReady = false;
        var battleViewMusicApiLoading = false;
        var battleViewMusicApiPollTimer = null;
        var battleViewMusicWaitingForMatch = false;
        var battleViewMusicQueue = [];
        var battleViewMusicLastTrackId = '';
        var battleViewMusicLoadFailures = 0;
        var battleViewMusicConfigReady = false;
        var demonDangerMusicTrackIds = ['MR-ZRkhZK0M'];
        var demonDangerMusicActive = false;
        var lightningMusicActive = false, lightningMusicPlayer = null, lightningMusicReady = false;
        var lightningMusicTrackIds = ['gOMUTUvVwEk'], lightningMusicLastTrackId = '', lightningMusicFailures = 0;
        var demonDangerMusicPlayer = null;
        var demonDangerMusicPlayerReady = false;
        var demonDangerMusicLastTrackId = '';
        var demonDangerMusicLoadFailures = 0;
        var finishCelebrationAudio = null;
        var guessTickAudio = null;
        var lastGuessTickSecond = null;
        var lastSpokenGuessRevealKey = '';
        var autoSubmittedQuestionKey = '';
        var finishCelebrationAudioUnlocked = false;
        var finishCelebrationAudioUnlocking = false;
        var finishCelebrationPlaybackPending = false;
        var finishCelebrationPlaybackStarted = false;
        var battleViewMusicTrackIds = [
            'MU0Yp0qmYEs',
            '9vdmlmg1QiA',
            'RRpINBQCI48'
        ];
        vm.musicMenuOpen = false;
        var musicModalTrigger = null;
        vm.musicPlaying = false;
        vm.musicPausedByUser = false;
        vm.musicRepeatMode = 'ALL';
        vm.musicVolume = 65;
        try {
            var savedMusicVolume = $window.localStorage.getItem('battleHostMusicVolume');
            if (savedMusicVolume !== null && isFinite(Number(savedMusicVolume))) {
                vm.musicVolume = Math.max(0, Math.min(100, Number(savedMusicVolume)));
            }
        } catch (ignoreMusicStorageError) { /* Storage may be disabled. */ }
        vm.musicTracks = battleViewMusicTrackIds.map(function (videoId, index) {
            return {videoId: videoId, name: 'Nhạc battle ' + (index + 1)};
        });
        var qrScanner = null;
        var qrScannerRunning = false;
        var qrScanHandled = false;
        var qrZoomApplyTimer = null;
        var levelPreviewTimer = null;
        var destroyed = false;
        var battleLoginGeneration = 0;
        vm.sessionLoginRequired = false;
        if (battleSessionLogin) {
            battleSessionLogin.bind($scope, {
                active: function () { return !destroyed && !!vm.room; },
                user: function () { return vm.currentUser; },
                roomCode: function () { return vm.room && vm.room.code; },
                pause: function () {
                    battleLoginGeneration++;
                    vm.sessionLoginRequired = true;
                    stopRealtimeAndPolling();
                    resetPasswordGuessDisplay();
                    passwordGuessExpiryRefreshPending = false; hostVideoReviewRefreshPending = false;
                    $timeout.cancel(videoRetryTimer);
                    hostVideoStateKey = '';
                    if (vm.hostVideoApi && vm.hostVideoApi.ready) { vm.hostVideoApi.pause(); }
                    if ($window.EnglishSpeech) { $window.EnglishSpeech.cancel(); }
                },
                resume: function (user, isCurrent) {
                    var code = vm.room.code;
                    return battleService.getRoom(code).then(function (room) {
                        if (!isCurrent() || destroyed || !vm.room || vm.room.code !== code) { throw {sessionChanged: true}; }
                        vm.currentUser = user; vm.currentUserDisplayName = getFullName(user);
                        vm.answerLocked = false; vm.guessSubmitting = false; vm.refreshingPrivateState = false;
                        vm.sessionLoginRequired = false;
                        applyRoom(room, false);
                        if (vm.room && vm.room.code === code) { connectRealtime(code); }
                    }, function (error) {
                        if (isCurrent() && (error.status === 403 || error.status === 404)) {
                            vm.sessionLoginRequired = false; handleRoomAccessError(error); return;
                        }
                        throw error;
                    });
                }
            });
        }

        /*
         * Đồng bộ clock client/server.
         */
        var serverTimeOffset = 0;
        var lastSeenEventId = 0;
        var activeWrongQuestionMatchKey = '';
        var kickedNavigationHandled = false;
        var wrongAnswerPenaltyWasActive = false;


        /* =====================================================
           EXPOSE
           ===================================================== */

        vm.isHost = isHost;
        vm.openMusicModal = openMusicModal;
        vm.closeMusicModal = closeMusicModal;
        vm.toggleMusicPlayback = toggleMusicPlayback;
        vm.selectMusicTrack = selectMusicTrack;
        vm.skipMusicTrack = skipMusicTrack;
        vm.updateMusicVolume = updateMusicVolume;
        vm.getMusicTrackName = getMusicTrackName;
        vm.toggleMusicRepeat = function () {
            vm.musicRepeatMode = vm.musicRepeatMode === 'ALL' ? 'ONE' : 'ALL';
        };
        vm.isCurrentMusicTrack = function (track) {
            return track.videoId === battleViewMusicLastTrackId;
        };
        vm.isCountdownMode = isCountdownMode;
        vm.isMoneyBegMode = isMoneyBegMode;
        vm.isEscapeDumbDemonMode = isEscapeDumbDemonMode;
        vm.isDemonDefenseMode = isDemonDefenseMode;
        vm.demonArena = null;
        vm.demonClock = 0;
        vm.demonWarning = '';
        vm.unfreezeModalOpen = false;
        vm.getDemonTeamPlayers = getDemonTeamPlayers;
        vm.getDemonShotStyle = getDemonShotStyle;
        vm.getDemonLightningPath = function (team, shot) {
            var start = getDemonGunX(team, shot.username), endY = 7 + shot.progress * 73;
            var midX = (start + 50) / 2, midY = (88 + endY) / 2;
            return 'M ' + start + ' 88 L ' + (midX + 4) + ' ' + (midY + 7) +
                ' L ' + (midX - 4) + ' ' + (midY - 2) + ' L ' + (midX + 3) + ' ' + (midY - 5) + ' L 50 ' + endY;
        };
        vm.demonBagModalOpen = false;
        vm.demonBagOpening = false;
        vm.demonBagError = '';
        var demonBagAttempt = null, demonBagOpenedId = null, demonBagSeenCount = 0, demonBagReturnFocus = null;

        vm.hasDemonBag = function () {
            return !!(vm.room && vm.room.status === 'PLAYING' && vm.room.demonBag && vm.room.demonBag.id &&
                isDemonDefenseMode() && !isSpectator() && !vm.isDemonPlayerEliminated());
        };
        function focusDemonBagModal(selector) {
            $timeout(function () {
                if (!vm.demonBagModalOpen || vm.sessionLoginRequired || destroyed) { return; }
                var modal = $window.document.getElementById('battle-demon-bag-modal');
                var target = modal && selector && modal.querySelector(selector);
                if (modal) { (target || modal).focus({preventScroll: true}); }
            }, 0, false);
        }
        vm.openDemonBagModal = function () {
            if (!vm.hasDemonBag() || vm.demonBagModalOpen || vm.sessionLoginRequired) { return; }
            demonBagSeenCount = vm.room.demonBag.count;
            demonBagReturnFocus = $window.document.activeElement;
            vm.demonBagModalOpen = true;
            focusDemonBagModal();
        };
        vm.closeDemonBagModal = function () {
            if (vm.demonBagOpening) { return; }
            var trigger = demonBagReturnFocus;
            vm.demonBagModalOpen = false;
            demonBagReturnFocus = null;
            clearDemonBagReceipt();
            $timeout(function () {
                if (vm.demonBagModalOpen || vm.sessionLoginRequired || destroyed) { return; }
                var target = trigger && trigger.isConnected ? trigger : $window.document.getElementById('battle-demon-bag-trigger');
                if (target && target.focus) { target.focus({preventScroll: true}); }
            }, 0, false);
        };
        function clearDemonBagReceipt() {
            demonBagOpenedId = null;
            vm.demonBagError = '';
        }
        function resetDemonBagModal() {
            vm.demonBagModalOpen = false;
            vm.demonBagOpening = false;
            demonBagAttempt = null;
            demonBagSeenCount = 0;
            demonBagReturnFocus = null;
            clearDemonBagReceipt();
        }
        function syncDemonBagModal() {
            var count = vm.hasDemonBag() ? vm.room.demonBag.count : 0;
            if (count > demonBagSeenCount) { vm.openDemonBagModal(); }
            if (!count && vm.demonBagModalOpen && !vm.demonBagOpening && !vm.getDemonBagReward()) { vm.closeDemonBagModal(); }
            demonBagSeenCount = count;
        }
        vm.getDemonBagReward = function () {
            var bag = vm.room && vm.room.demonBag;
            return bag && bag.lastReward && bag.lastReward.bagId === demonBagOpenedId ? bag.lastReward : null;
        };
        vm.getDemonBagRewardText = function (reward) {
            if (reward.prize === 'PERMANENT_GUN') { return '+1 tháp pha lê đến hết trận'; }
            if (reward.prize === 'TEMPORARY_GUN') { return '+1 tháp pha lê trong 20 giây'; }
            if (reward.prize === 'LIGHTNING') {
                return reward.hits ? 'Sét đánh trúng ' + reward.hits + ' máu quỷ · +' + reward.points + ' điểm'
                    : 'Sét đã bắn, hiện chưa có quỷ trong làn';
            }
            if (reward.prize === 'ANGEL_SCEPTER') {
                return '👼 QUYỀN TRƯỢNG THIÊN SỨ! Giáng ' + reward.hits + ' máu quỷ · +' + reward.points + ' điểm';
            }
            return 'Túi này trống';
        };
        // Angel Scepter effect: holyAt is the lane's last strike in game time (same clock as demonClock).
        var DEMON_HOLY_EFFECT_MS = 2600;
        vm.isDemonHolyActive = function (team) {
            var at = team && Number(team.holyAt);
            if (!at) { return false; }
            var age = vm.demonClock - at;
            return age >= -500 && age < DEMON_HOLY_EFFECT_MS;
        };
        vm.showNextDemonBag = function () {
            clearDemonBagReceipt();
            focusDemonBagModal('.demon-bag-options button');
        };
        vm.openDemonBag = function (choice) {
            var room = vm.room, bag = room && room.demonBag;
            if (!vm.demonBagModalOpen || !vm.hasDemonBag() || vm.demonBagOpening || vm.getDemonBagReward()) { return; }
            var attempt = {room: room};
            demonBagAttempt = attempt;
            demonBagOpenedId = bag.id;
            vm.demonBagOpening = true;
            vm.demonBagError = '';
            function isCurrent() {
                return !destroyed && !vm.sessionLoginRequired && demonBagAttempt === attempt &&
                    vm.room && vm.room.status === 'PLAYING' && sameDemonMatch(room, vm.room);
            }
            return battleService.openDemonBag(room.code, bag.id, choice).then(function (incoming) {
                if (!isCurrent()) { return; }
                if (incoming && Number(incoming.serverTime) > Number(vm.room.serverTime)) {
                    applyRoom(incoming, false);
                } else {
                    mergeDemonBag(vm.room, incoming);
                }
                if (!vm.getDemonBagReward()) { vm.demonBagError = 'Chưa xác nhận được phần thưởng. Hãy mở lại túi.'; }
            }, function (error) {
                if (!isCurrent()) { return; }
                vm.demonBagError = error && error.data && error.data.message || 'Chưa mở được túi. Hãy thử lại.';
                refreshPrivateRoomState();
            }).finally(function () {
                if (demonBagAttempt === attempt) {
                    demonBagAttempt = null;
                    vm.demonBagOpening = false;
                    syncDemonBagModal();
                    if (vm.getDemonBagReward()) { focusDemonBagModal('.demon-bag-result button'); }
                }
            });
        };
        vm.getDemonPosition = getDemonPosition;
        vm.getMyDemonTeam = getMyDemonTeam;
        vm.getDemonTeamProgress = getDemonTeamProgress;
        vm.getDemonTrackPercent = getDemonTrackPercent;
        vm.getDemonTrackStatus = getDemonTrackStatus;
        vm.getDemonGunX = getDemonGunX;
        vm.getDemonPlayerName = getDemonPlayerName;
        vm.getDemonBullets = getDemonBullets;
        // Tháp Pha Lê: số tia (đạn) quyết định bậc hình ảnh của tháp.
        var demonTowerNames = ['', 'Mầm Pha Lê', 'Song Tinh', 'Tam Tinh', 'Vương Miện', 'Huyền Thoại'];
        function getDemonTowerTier(player) {
            var bullets = getDemonBullets(player);
            return bullets >= 6 ? 5 : bullets >= 4 ? 4 : Math.max(1, bullets);
        }
        vm.getDemonTowerTier = getDemonTowerTier;
        // Level progress = this level's wave: waveKills of waveTotal demons (boss included from level 2).
        vm.getDemonWaveTotal = function (team) { return Math.max(0, Number(team && team.waveTotal) || 0); };
        vm.getDemonWaveKills = function (team) {
            return Math.min(vm.getDemonWaveTotal(team), Math.max(0, Number(team && team.waveKills) || 0));
        };
        vm.getDemonWaveRemaining = function (team) { return vm.getDemonWaveTotal(team) - vm.getDemonWaveKills(team); };
        vm.getDemonLevelPercent = function (team) {
            var total = vm.getDemonWaveTotal(team);
            if (team && team.waveCleared) { return 100; }
            return total ? Math.floor(100 * vm.getDemonWaveKills(team) / total) : 0;
        };
        vm.getDemonRoomLevel = function () {
            var state = vm.demonArena || (vm.room && vm.room.demonDefense) || {};
            return Number(state.level) || 1;
        };
        // x2 per eliminated team for demons entering from now on (to finish the match sooner).
        vm.getDemonHealthMultiplier = function () {
            var state = vm.demonArena || (vm.room && vm.room.demonDefense) || {};
            return Math.max(1, Number(state.demonHealthMultiplier) || 1);
        };
        vm.getDemonKindHealth = function (kind) {
            var state = vm.demonArena || (vm.room && vm.room.demonDefense) || {};
            return (kind + (Number(state.demonHealthBonus) || 0)) * vm.getDemonHealthMultiplier();
        };
        vm.getDemonKindLabel = function (demon) {
            var kind = Number(demon.kind) || Math.min(3, Number(demon.maxHealth) || 1);
            return demon.boss ? '👑 NGU SIÊU BÁ KHÍ' : kind >= 3 ? 'SIÊU NGU' : kind === 2 ? 'RẤT NGU' : 'NGU';
        };
        vm.getDemonSprite = function (demon) {
            var kind = demon.boss ? 3 : Number(demon.kind) || Math.min(3, Number(demon.maxHealth) || 1);
            return 'assets/images/battle-demons/' + (kind >= 3 ? 'terribly-dumb-demon.svg' : kind === 2 ? 'very-dumb-demon.svg' : 'dumb-demon.svg');
        };
        vm.getDemonTowerName = function (player) { return demonTowerNames[getDemonTowerTier(player)]; };
        vm.getDemonShotTier = function (team, username) {
            var players = getDemonTeamPlayers(team.number);
            for (var i = 0; i < players.length; i++) {
                if (players[i].username === username) { return getDemonTowerTier(players[i]); }
            }
            return 1;
        };
        vm.getDemonResultLabel = function (team) {
            if (vm.demonArena && vm.demonArena.finished && team.rank === 1) {
                return vm.demonArena.teams.filter(function (candidate) { return candidate.rank === 1; }).length > 1
                    ? 'ĐỒNG HẠNG 1' : 'CHIẾN THẮNG!';
            }
            return team.eliminatedAt ? 'ĐÃ BỊ LOẠI' : 'HẾT GIỜ';
        };
        vm.getTeamCountOptions = function () {
            return vm.hostSettings.mode === 'DEMON_DEFENSE'
                ? vm.teamCountOptions.filter(function (option) { return option.value >= 2; }) : vm.teamCountOptions;
        };
        vm.getUnfreezeTargets = getUnfreezeTargets;
        vm.openUnfreezeModal = function () { vm.unfreezeModalOpen = true; };
        vm.closeUnfreezeModal = function () { vm.unfreezeModalOpen = false; };
        vm.useUnfreeze = function (player) { useSkill(player, 'UNFREEZE'); };
        vm.isDemonPlayerEliminated = function () { return isDemonDefenseMode() && !!(getMe() && getMe().demonEliminated); };
        vm.demonWarningSound = true;
        vm.toggleDemonWarningSound = toggleDemonWarningSound;
        vm.isGuessWordMode = isGuessWordMode;
        vm.getBattleModeLabel = getBattleModeLabel;
        vm.getDumbBallPercent = getDumbBallPercent;
        vm.getDumbBallStatus = getDumbBallStatus;
        vm.isSpectator = isSpectator;
        vm.canKickPlayer = canKickPlayer;
        vm.canManageTeams = canManageTeams;
        vm.teamManagementBusy = teamManagementBusy;
        vm.canRandomizeTeams = canRandomizeTeams;
        vm.randomizeTeams = randomizeTeams;
        vm.refreshLobbySettingsViewport = refreshLobbySettingsViewport;
        vm.openTeamManager = openTeamManager;
        vm.closeTeamManager = closeTeamManager;
        vm.canToggleCarry = canToggleCarry;
        vm.toggleCarryPlayer = toggleCarryPlayer;
        vm.hasDoubleActionPlayers = function () { return getDoubleActionUsernames().length > 0; };
        vm.isTeamManagerNewPlayer = function (player) { return vm.teamManagerNewUsernames.indexOf(player.username) >= 0; };
        vm.isTeamEliminated = function (number) {
            var teams = vm.room && vm.room.demonDefense && vm.room.demonDefense.teams || [];
            return isDemonDefenseMode() && teams.some(function (team) { return Number(team.number) === Number(number) && !!team.eliminatedAt; });
        };
        vm.me = getMe;

        vm.createRoom = createRoom;
        vm.joinRoom = joinRoom;
        vm.leaveRoom = leaveRoom;

        vm.chooseTopicOwner = chooseTopicOwner;
        vm.toggleVocabPicker = toggleVocabPicker;
        vm.closeVocabPickerOnEscape = function (event) {
            if (event.key !== 'Escape') { return; }
            event.stopPropagation();
            vm.vocabPickerOpen = false;
            event.currentTarget.parentNode.querySelector('.battle-online-vocab-trigger').focus();
        };
        vm.loadVocabTree = loadVocabTree;
        vm.toggleVocabFolder = toggleVocabFolder;
        vm.updateVocabRows = updateVocabRows;
        vm.isVocabTopicSelected = isVocabTopicSelected;
        vm.toggleVocabTopic = toggleVocabTopic;
        vm.showMoreVocabRows = function () { vm.vocabRowLimit += vocabRowBatchSize; };
        vm.vocabPickerTemplate = 'question/views/battle_online_vocab_picker.html?v=20261118-tree-1';
        vm.formatTopicNames = formatTopicNames;
        vm.openLobbyTopicEditor = openLobbyTopicEditor;
        vm.closeLobbyTopicEditor = closeLobbyTopicEditor;
        vm.saveLobbyTopics = saveLobbyTopics;

        vm.selectMode = selectMode;
        vm.markClassicQuestionCountTouched =
            markClassicQuestionCountTouched;
        vm.markSecondsPerQuestionTouched =
            markSecondsPerQuestionTouched;
        vm.markCountdownMinutesTouched =
            markCountdownMinutesTouched;

        vm.saveSettings = saveSettings;
        vm.markWrongFreezeTouched = markWrongFreezeTouched;
        vm.markTeamCountTouched = markTeamCountTouched;
        vm.toggleGuessLevel = toggleGuessLevel;
        vm.isGuessLevelSelected = isGuessLevelSelected;
        vm.getPlayableQuestionCount = getPlayableQuestionCount;
        vm.updateGuessVoiceVolume = updateGuessVoiceVolume;
        vm.previewGuessVoice = previewGuessVoice;

        vm.saveBattleDisplayName = saveBattleDisplayName;
        vm.toggleSpectator = toggleSpectator;
        vm.assignPlayerTeam = assignPlayerTeam;
        vm.dropPlayerIntoTeam = dropPlayerIntoTeam;
        vm.onLobbyPlayerDragStart = onLobbyPlayerDragStart;
        vm.onLobbyPlayerDragEnd = onLobbyPlayerDragEnd;
        vm.getLobbyTeamPlayers = getLobbyTeamPlayers;
        vm.getLobbySpectators = getLobbySpectators;
        vm.getTeamNumbers = getTeamNumbers;
        vm.getTeamSummaries = getTeamSummaries;
        vm.hasTeamMode = hasTeamMode;
        vm.getEscapeTeamPlayerCount = getEscapeTeamPlayerCount;
        vm.getEscapeSmallerTeamNumber = getEscapeSmallerTeamNumber;
        vm.areEscapeTeamsUneven = areEscapeTeamsUneven;
        vm.getEscapeDoubleActionCandidates = getEscapeDoubleActionCandidates;
        vm.markDoubleActionTouched = markDoubleActionTouched;
        vm.isDoubleActionPlayer = isDoubleActionPlayer;
        vm.getDoubleActionPlayerName = getDoubleActionPlayerName;
        vm.getFirePowerLabel = getFirePowerLabel;
        vm.openKickConfirm = openKickConfirm;
        vm.closeKickConfirm = closeKickConfirm;
        vm.confirmKickPlayer = confirmKickPlayer;
        vm.getActivePlayerCount = getActivePlayerCount;
        vm.getSpectatorCount = getSpectatorCount;
        vm.startMatch = startMatch;
        vm.restartMatch = restartMatch;

        vm.answer = answer;
        vm.submitGuessWord = submitGuessWord;
        vm.submitGuessWordOnKeydown = submitGuessWordOnKeydown;
        vm.activateGuessInput = activateGuessInput;
        vm.revealGuessLetter = revealGuessLetter;
        vm.revealGuessAnswer = revealGuessAnswer;
        vm.nextGuessQuestion = nextGuessQuestion;
        vm.selectGuessAdvanceMode = selectGuessAdvanceMode;
        vm.getGuessLetters = getGuessLetters;
        vm.getGuessTypedLetterCount = getGuessTypedLetterCount;
        vm.getGuessRequiredLetterCount = getGuessRequiredLetterCount;
        vm.getGuessInputMaxLength = getGuessInputMaxLength;
        vm.getQuestionTimePercent = getQuestionTimePercent;
        vm.useSkill = useSkill;
        vm.choosePassword = choosePassword;
        vm.guessPassword = guessPassword;
        vm.getPasswordGuessGroups = getPasswordGuessGroups;
        vm.dismissPasswordGuessResult = dismissPasswordGuessResult;
        vm.getSkillLabel = getSkillLabel;
        vm.getSkillIcon = getSkillIcon;
        vm.isMeFrozen = isMeFrozen;
        vm.getFreezeRemaining = getFreezeRemaining;
        vm.isMeInverted = isMeInverted;
        vm.isWrongAnswerPenaltyActive = isWrongAnswerPenaltyActive;
        vm.getWrongAnswerPenaltyRemaining = getWrongAnswerPenaltyRemaining;
        vm.isMeBurning = isMeBurning;
        vm.isPlayerBurning = isPlayerBurning;
        vm.getBurnRemaining = getBurnRemaining;
        vm.dismissPersonalSkillNotice = dismissPersonalSkillNotice;
        vm.getPlayerDisplayName = getPlayerDisplayName;
        vm.getPlayerPetImage = getPlayerPetImage;
        vm.getBattlePetOptions = getBattlePetOptions;
        vm.getBattlePetOptionImage = getBattlePetOptionImage;
        vm.getSelectedBattlePetLabel = getSelectedBattlePetLabel;
        vm.openPetPickerModal = openPetPickerModal;
        vm.closePetPickerModal = closePetPickerModal;
        vm.selectBattlePet = selectBattlePet;
        vm.getFinalPlayerDisplayName = getFinalPlayerDisplayName;
        vm.getPlayerRankPraise = getPlayerRankPraise;
        vm.getSkillEventMessage = getSkillEventMessage;
        vm.getActiveSkillEffectType = getActiveSkillEffectType;
        vm.getActiveSkillEffectIcon = getActiveSkillEffectIcon;
        vm.getActiveSkillEffectTitle = getActiveSkillEffectTitle;
        vm.getActiveSkillEffectActor = getActiveSkillEffectActor;
        vm.openRankingModal = openRankingModal;
        vm.closeRankingModal = closeRankingModal;
        vm.openSkillActivityModal = openSkillActivityModal;
        vm.closeSkillActivityModal = closeSkillActivityModal;
        vm.openWrongQuestionsModal = openWrongQuestionsModal;
        vm.closeWrongQuestionsModal = closeWrongQuestionsModal;
        vm.openQrModal = openQrModal;
        vm.closeQrModal = closeQrModal;
        vm.openScannerModal = openScannerModal;
        vm.closeScannerModal = closeScannerModal;
        vm.requestCameraAccess = requestCameraAccess;
        vm.applyCameraZoom = applyCameraZoom;
        vm.formatScore = formatScore;

        vm.copyRoomLink = copyRoomLink;
        vm.sayCurrentQuestion =
            sayCurrentQuestion;

        vm.getPlayerClass =
            getPlayerClass;

        vm.formatTime =
            formatTime;

        vm.getPreloadPercent =
            getPreloadPercent;


        /* =====================================================
           USER
           ===================================================== */

        function readCurrentUser() {
            var raw =
                $cookies.get(
                    'education.user'
                );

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
            if (
                user &&
                user.person
            ) {
                var first =
                    user.person.firstName || '';

                var last =
                    user.person.lastName || '';

                var full =
                    (last + ' ' + first)
                        .trim();

                if (full) {
                    return full;
                }
            }

            var displayName = String(
                user && user.displayName || ''
            ).trim();

            var username = String(
                user && user.username || ''
            ).trim();

            return displayName &&
                displayName.toLowerCase() !== username.toLowerCase()
                    ? displayName
                    : 'Người chơi';
        }


        function getPlayerDisplayName(player) {
            var displayName = String(
                player && player.displayName || ''
            ).trim();

            var username = String(
                player && player.username || ''
            ).trim();

            if (
                displayName &&
                displayName.toLowerCase() !== username.toLowerCase()
            ) {
                return displayName;
            }

            if (
                username &&
                username === vm.currentUser.username &&
                vm.currentUserDisplayName !== 'Người chơi'
            ) {
                return vm.currentUserDisplayName;
            }

            return 'Người chơi';
        }


        function hasAdminPetAccess() {
            var roles = (vm.currentUser || {}).roles || [];
            for (var index = 0; index < roles.length; index += 1) {
                if (roles[index] && roles[index].name === 'ROLE_ADMIN') { return true; }
            }
            return false;
        }


        function isHalloweenPetSeason() {
            // Use the room's server clock and UTC+7, independent of device timezone.
            var date = new Date(serverNow() + 7 * 60 * 60 * 1000);
            var month = date.getUTCMonth() + 1;
            return month === 10 || (month === 11 && date.getUTCDate() <= 5);
        }

        function isChristmasPetSeason() {
            var date = new Date(serverNow() + 7 * 60 * 60 * 1000);
            var month = date.getUTCMonth() + 1;
            return month === 12 || (month === 11 && date.getUTCDate() >= 5);
        }


        function getPlayerPetImage(player) {
            var version = $window.APP_VERSION || '';
            var suffix = version ? '?v=' + encodeURIComponent(version) : '';
            var level = Math.max(
                0,
                Number(player && player.vocabularyExperienceLevel) || 0
            );
            var petKey = String(
                player && player.selectedPetKey || 'MAM_HOC'
            ).toUpperCase();
            var ownAdminPet = player && player.username &&
                player.username === (vm.currentUser || {}).username && hasAdminPetAccess();
            if ((player && player.allPetsUnlocked === true) || ownAdminPet) {
                level = Math.max(level, 26);
            }
            if (petKey === 'HALLOWEEN_PUMPKIN' &&
                    (isHalloweenPetSeason() || (player && player.allPetsUnlocked === true) || ownAdminPet)) {
                return 'assets/images/learning-pets/halloween-pumpkin/pet.png' + suffix;
            }
            if ((petKey === 'CHRISTMAS_TREE' || petKey === 'SANTA_REINDEER' || petKey === 'OLAF') &&
                    (isChristmasPetSeason() || (player && player.allPetsUnlocked === true) || ownAdminPet)) {
                return 'assets/images/learning-pets/' +
                    petKey.toLowerCase().replace(/_/g, '-') + '/pet.svg' + suffix;
            }
            if (petKey === 'ARAGONDA' && level >= 26) {
                return 'assets/images/learning-pets/aragonda/pet.svg' + suffix;
            }

            var dragonBall = /^DRAGON_BALL_([1-7])$/.exec(petKey);
            if (dragonBall && level >= 5 + Number(dragonBall[1])) {
                return 'assets/images/learning-pets/dragon-ball-' + dragonBall[1] + '/pet.png' + suffix;
            }
            if (petKey === 'CUTE_PERRY' && level >= 4) {
                return 'assets/images/learning-pets/perry/pet-level-4.png' + suffix;
            }
            if (petKey === 'SPARKLING_LIGHTNING' && level >= 20) {
                return 'assets/images/learning-pets/sparkling-lightning/pet-level-20.png' + suffix;
            }
            if (petKey === 'GOKU_KID' && level >= 21) {
                return 'assets/images/learning-pets/goku-kid/' + (level >= 22 ? 'pet-level-22.png' : 'egg-level-21.png') + suffix;
            }
            if (petKey === 'GOKU_SSJ1' && level >= 23) {
                return 'assets/images/learning-pets/goku-kid/pet-level-23.png' + suffix;
            }
            if (petKey === 'GOKU_SSJ2' && level >= 24) {
                return 'assets/images/learning-pets/goku-kid/pet-level-24.svg' + suffix;
            }
            if (petKey === 'GOKU_SSJ4' && level >= 25) {
                return 'assets/images/learning-pets/goku-kid/pet-level-25.png' + suffix;
            }

            if (petKey === 'CUTE_PIKACHU' && level >= 18) {
                if (level >= 20) {
                    return 'assets/images/learning-pets/pikachu/pet-level-20.png' + suffix;
                }
                if (level === 19) {
                    return 'assets/images/learning-pets/pikachu/egg-level-19.png' + suffix;
                }
                return 'assets/images/learning-pets/pikachu/egg-level-18.png' + suffix;
            }

            if (petKey === 'CUTE_TUFFY_MOUSE' && level >= 15) {
                if (level >= 17) {
                    return 'assets/images/learning-pets/tuffy-mouse/pet-level-17.png' + suffix;
                }
                if (level === 16) {
                    return 'assets/images/learning-pets/tuffy-mouse/egg-level-16.png' + suffix;
                }
                return 'assets/images/learning-pets/tuffy-mouse/egg-level-15.png' + suffix;
            }

            if (petKey === 'CUTE_JERRY_MOUSE' && level >= 12) {
                if (level >= 14) {
                    return 'assets/images/learning-pets/jerry-mouse/pet-level-14.png' + suffix;
                }
                if (level === 13) {
                    return 'assets/images/learning-pets/jerry-mouse/egg-level-13.png' + suffix;
                }
                return 'assets/images/learning-pets/jerry-mouse/egg-level-12.png' + suffix;
            }

            if (petKey === 'CUTE_TOM_CAT' && level >= 9) {
                if (level >= 11) {
                    return 'assets/images/learning-pets/cute-tom-cat/pet-level-11.png' + suffix;
                }
                if (level === 10) {
                    return 'assets/images/learning-pets/cute-tom-cat/egg-level-10.png' + suffix;
                }
                return 'assets/images/learning-pets/cute-tom-cat/egg-level-9.png' + suffix;
            }

            if (petKey === 'CUTE_DOG' && level >= 6) {
                if (level >= 8) {
                    return 'assets/images/learning-pets/cute-dog/pet-level-8.png' + suffix;
                }
                if (level === 7) {
                    return 'assets/images/learning-pets/cute-dog/egg-level-7.png' + suffix;
                }
                return 'assets/images/learning-pets/cute-dog/egg-level-6.png' + suffix;
            }

            if (petKey === 'CAPYBARA_EGG' && level >= 3) {
                if (level >= 5) {
                    return 'assets/images/learning-pets/capybara/pet-level-5.png' + suffix;
                }
                if (level === 4) {
                    return 'assets/images/learning-pets/capybara/egg-level-4.png' + suffix;
                }
                return 'assets/images/learning-pets/capybara/egg-level-3.png' + suffix;
            }

            if (level === 0) {
                return 'assets/images/learning-pets/mam-hoc/egg-level-0.png' + suffix;
            }
            if (level === 1) {
                return 'assets/images/learning-pets/mam-hoc/egg-level-1.png' + suffix;
            }
            return 'assets/images/learning-pets/mam-hoc/pet-hatched-fallback.png' + suffix;
        }


        function getBattlePetOptions() {
            var me = getMe();
            var level = Math.max(
                0,
                Number(
                    me && me.vocabularyExperienceLevel != null
                        ? me.vocabularyExperienceLevel
                        : (vm.currentUser || {}).vocabularyExperienceLevel
                ) || 0
            );
            var adminAccess = (me && me.allPetsUnlocked === true) || hasAdminPetAccess();
            var halloweenAvailable = !!adminAccess || isHalloweenPetSeason();
            var christmasAvailable = !!adminAccess || isChristmasPetSeason();
            if (adminAccess) {
                level = Math.max(level, 26);
            }

            /*
             * ng-options theo dõi collection bằng $watchCollection. Nếu tạo
             * object mới ở mỗi digest, Angular luôn cho rằng collection đã
             * đổi và rơi vào lỗi $rootScope:infdig. Chỉ dựng lại options khi
             * level hoặc mùa pet thay đổi để giữ cùng reference giữa các digest.
             */
            if (!halloweenAvailable && vm.selectedBattlePetKey === 'HALLOWEEN_PUMPKIN') {
                vm.selectedBattlePetKey = 'MAM_HOC';
            }
            if (!christmasAvailable && (vm.selectedBattlePetKey === 'CHRISTMAS_TREE' || vm.selectedBattlePetKey === 'SANTA_REINDEER' || vm.selectedBattlePetKey === 'OLAF')) {
                vm.selectedBattlePetKey = 'MAM_HOC';
            }
            if (battlePetOptionsLevel === level && battlePetOptionsHalloween === halloweenAvailable &&
                    battlePetOptionsChristmas === christmasAvailable) {
                return battlePetOptions;
            }

            battlePetOptionsLevel = level;
            battlePetOptionsHalloween = halloweenAvailable;
            battlePetOptionsChristmas = christmasAvailable;
            battlePetOptions = [{
                key: 'MAM_HOC',
                label: level < 2 ? 'Trứng Mầm Học' : 'Mầm Học'
            }];
            if (level >= 26) { battlePetOptions.push({key: 'ARAGONDA', label: 'Aragonda'}); }
            if (halloweenAvailable) {
                battlePetOptions.push({key: 'HALLOWEEN_PUMPKIN', label: 'Bí ngô Halloween'});
            }
            if (christmasAvailable) {
                battlePetOptions.push({key: 'CHRISTMAS_TREE', label: 'Cây thông Noel'},
                    {key: 'SANTA_REINDEER', label: 'Ông già Noel cưỡi tuần lộc'},
                    {key: 'OLAF', label: 'Olaf'});
            }
            if (level >= 3) {
                battlePetOptions.push({
                    key: 'CAPYBARA_EGG',
                    label: level >= 5
                        ? 'Capybara'
                        : (level === 4 ? 'Trứng capybara đang nứt' : 'Trứng capybara')
                });
            }
            if (level >= 4) {
                battlePetOptions.push({key: 'CUTE_PERRY', label: 'Perry'});
            }
            if (level >= 6) {
                battlePetOptions.push({
                    key: 'CUTE_DOG',
                    label: level >= 8
                        ? 'Cute Dog'
                        : (level === 7 ? 'Trứng Cute Dog đang nứt' : 'Trứng Cute Dog')
                });
            }
            if (level >= 9) {
                battlePetOptions.push({
                    key: 'CUTE_TOM_CAT',
                    label: level >= 11
                        ? 'Mèo Tom'
                        : (level === 10 ? 'Trứng Mèo Tom đang nứt' : 'Trứng Mèo Tom')
                });
            }
            if (level >= 12) {
                battlePetOptions.push({
                    key: 'CUTE_JERRY_MOUSE',
                    label: level >= 14
                        ? 'Chuột Jerry'
                        : (level === 13 ? 'Trứng Chuột Jerry đang nứt' : 'Trứng Chuột Jerry')
                });
            }
            if (level >= 15) {
                battlePetOptions.push({
                    key: 'CUTE_TUFFY_MOUSE',
                    label: level >= 17
                        ? 'Chuột Tuffy'
                        : (level === 16 ? 'Trứng Chuột Tuffy đang nứt' : 'Trứng Chuột Tuffy')
                });
            }
            if (level >= 18) {
                battlePetOptions.push({
                    key: 'CUTE_PIKACHU',
                    label: level >= 20
                        ? 'Pikachu'
                        : (level === 19 ? 'Trứng Pikachu đang nứt' : 'Trứng Pikachu')
                });
            }
            if (level >= 20) {
                battlePetOptions.push({key: 'SPARKLING_LIGHTNING', label: 'Tia sét lấp lánh'});
            }
            if (level >= 21) {
                battlePetOptions.push({
                    key: 'GOKU_KID',
                    label: level >= 22 ? 'Goku nhí' : 'Trứng Goku nhí'
                });
            }
            if (level >= 23) {
                battlePetOptions.push({key: 'GOKU_SSJ1', label: 'Son Goku Siêu Saiyan'});
            }
            if (level >= 24) {
                battlePetOptions.push({key: 'GOKU_SSJ2', label: 'Son Goku Siêu Saiyan cấp 2'});
            }
            if (level >= 25) {
                battlePetOptions.push({key: 'GOKU_SSJ4', label: 'Son Goku Siêu Saiyan 4'});
            }
            for (var stars = 1; stars <= 7; stars++) {
                if (level >= 5 + stars) {
                    battlePetOptions.push({key: 'DRAGON_BALL_' + stars, label: 'Ngọc rồng ' + stars + ' sao'});
                }
            }
            return battlePetOptions;
        }


        function getBattlePetOptionImage(petKey) {
            var me = getMe() || {};
            return getPlayerPetImage({
                selectedPetKey: petKey,
                allPetsUnlocked: me.allPetsUnlocked === true || hasAdminPetAccess(),
                vocabularyExperienceLevel:
                    me.vocabularyExperienceLevel != null
                        ? me.vocabularyExperienceLevel
                        : (vm.currentUser || {}).vocabularyExperienceLevel
            });
        }


        function getSelectedBattlePetLabel() {
            var options = getBattlePetOptions();
            var selectedKey = String(
                vm.selectedBattlePetKey || 'MAM_HOC'
            ).toUpperCase();

            for (var index = 0; index < options.length; index += 1) {
                if (options[index].key === selectedKey) {
                    return options[index].label;
                }
            }

            return 'Trứng Mầm Học';
        }


        function openPetPickerModal() {
            if (
                vm.room &&
                vm.room.status === 'LOBBY' &&
                getBattlePetOptions().length
            ) {
                vm.petPickerModalOpen = true;
            }
        }


        function closePetPickerModal() {
            if (!vm.savingBattlePet) {
                vm.petPickerModalOpen = false;
            }
        }


        function selectBattlePet(petKey) {
            if (vm.savingBattlePet) { return; }

            var me = getMe();
            var previousPetKey = String(
                me && me.selectedPetKey ||
                (vm.currentUser || {}).selectedLearningPet ||
                'MAM_HOC'
            ).toUpperCase();
            if (previousPetKey === 'HALLOWEEN_PUMPKIN' && !isHalloweenPetSeason() &&
                    !(me && me.allPetsUnlocked === true) && !hasAdminPetAccess()) {
                previousPetKey = 'MAM_HOC';
            }
            if ((previousPetKey === 'CHRISTMAS_TREE' || previousPetKey === 'SANTA_REINDEER' || previousPetKey === 'OLAF') && !isChristmasPetSeason() &&
                    !(me && me.allPetsUnlocked === true) && !hasAdminPetAccess()) {
                previousPetKey = 'MAM_HOC';
            }
            var requestedPetKey = String(
                petKey || vm.selectedBattlePetKey || ''
            ).toUpperCase();
            var owned = false;

            angular.forEach(getBattlePetOptions(), function (option) {
                if (option.key === requestedPetKey) {
                    owned = true;
                }
            });

            if (!owned) { return; }

            vm.selectedBattlePetKey = requestedPetKey;
            if (requestedPetKey === previousPetKey) {
                vm.petPickerModalOpen = false;
                return;
            }

            vm.savingBattlePet = true;
            battleService.selectPet(vm.selectedBattlePetKey).then(function (data) {
                vm.selectedBattlePetKey = data.selectedPetKey || 'MAM_HOC';
                vm.currentUser.selectedLearningPet = vm.selectedBattlePetKey;
                try {
                    $cookies.putObject('education.user', vm.currentUser);
                } catch (ignoreCookie) {}
                var me = getMe();
                if (me) {
                    me.selectedPetKey = vm.selectedBattlePetKey;
                    me.vocabularyExperienceLevel = data.vocabularyExperienceLevel;
                    me.allPetsUnlocked = data.allPetsUnlocked === true;
                }
                $rootScope.$broadcast(
                    'learningPetSelectionChanged',
                    vm.selectedBattlePetKey
                );
                vm.petPickerModalOpen = false;
                toastr.success('Đã đổi pet hiển thị.', 'Battle Online');
            }, function (error) {
                vm.selectedBattlePetKey = previousPetKey;
                showRequestError(error);
            }).finally(function () {
                vm.savingBattlePet = false;
            });
        }


        function getFinalPlayerDisplayName(player) {
            var displayName = getPlayerDisplayName(player);
            var realName = String(
                player && player.realName || ''
            ).trim();

            if (
                realName &&
                realName.toLowerCase() !== displayName.toLowerCase()
            ) {
                return displayName + ' - ' + realName;
            }

            return displayName;
        }


        function getPlayerRankPraise(player) {
            var rank = Number(player && player.rank || 0);
            var finished = vm.room && vm.room.status === 'FINISHED';

            if (rank === 1) {
                return finished
                    ? '👑 Nhà vô địch trận đấu'
                    : '👑 Đang dẫn đầu trận đấu';
            }

            if (rank === 2) {
                return finished
                    ? '🥈 Á quân đầy ấn tượng'
                    : '🥈 Đang bám đuổi rất sát';
            }

            if (rank === 3) {
                return finished
                    ? '🥉 Cán đích trong top 3'
                    : '🥉 Giữ vững phong độ nhé';
            }

            return '';
        }


        function buildTopicOwners() {
            var owners = [];
            var currentUserId = vm.currentUser && vm.currentUser.id;

            if (currentUserId != null) {
                owners.push({
                    id: currentUserId,
                    name: currentUserId == 26
                        ? 'EM YÊU INH LÍCH — TỪ CỦA TÔI'
                        : 'TỪ CỦA TÔI'
                });
            }

            if (String(currentUserId || '') !== '26') {
                owners.push({
                    id: 26,
                    name: 'EM YÊU INH LÍCH'
                });
            }

            return owners;
        }


        /* =====================================================
           ROOM HELPERS
           ===================================================== */

        function normalizeRoomCode(value) {
            return String(value || '')
                .toUpperCase()
                .replace(
                    /[^A-Z0-9]/g,
                    ''
                )
                .trim();
        }


        function routeRoomCode() {
            var code =
                normalizeRoomCode(
                    $stateParams.roomCode
                );

            if (
                code === '0' ||
                code === 'NULL' ||
                code === 'UNDEFINED'
            ) {
                return '';
            }

            return code;
        }


        function isHost() {
            return !!(
                vm.room &&
                vm.currentUser &&
                vm.room.hostUsername ===
                    vm.currentUser.username
            );
        }


        function getMe() {
            var found = null;

            angular.forEach(
                (
                    vm.room &&
                    vm.room.players
                ) || [],
                function (player) {
                    if (
                        !found &&
                        player.username ===
                            vm.currentUser.username
                    ) {
                        found = player;
                    }
                }
            );

            return found;
        }


        function isSpectator() {
            var me = getMe();

            return !!(
                me &&
                me.spectator === true
            );
        }


        function canKickPlayer(player) {
            return !!(
                isHost() &&
                vm.room &&
                (
                    vm.room.status === 'LOBBY' ||
                    vm.room.status === 'PLAYING'
                ) &&
                player &&
                player.username &&
                player.username !== vm.currentUser.username &&
                player.host !== true
            );
        }


        function getActivePlayerCount() {
            var count = 0;

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (player && player.spectator !== true) {
                        count += 1;
                    }
                }
            );

            return count;
        }


        function getSpectatorCount() {
            var count = 0;

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (player && player.spectator === true) {
                        count += 1;
                    }
                }
            );

            return count;
        }


        function isCountdownMode() {
            var mode =
                vm.room &&
                vm.room.settings
                    ? vm.room.settings.mode
                    : '';

            mode = String(mode || '')
                .toUpperCase()
                .trim();

            return mode === 'COUNTDOWN' ||
                mode === 'LUM_NGAY' ||
                mode === 'DEMON_DEFENSE' ||
                mode === 'MONEY_BEG' ||
                mode === 'ESCAPE_DUMB_DEMON' ||
                mode === 'WHO_IS_DUMBER';
        }


        function isCountdownLikeValue(mode) {
            mode = String(mode || '').toUpperCase().trim();
            return mode === 'COUNTDOWN' ||
                mode === 'LUM_NGAY' ||
                mode === 'DEMON_DEFENSE' ||
                mode === 'MONEY_BEG' ||
                mode === 'ESCAPE_DUMB_DEMON' ||
                mode === 'WHO_IS_DUMBER';
        }


        function isMoneyBegMode() {
            var mode = vm.room && vm.room.settings
                ? vm.room.settings.mode
                : vm.hostSettings.mode;

            return String(mode || '').toUpperCase().trim() === 'MONEY_BEG';
        }


        function isEscapeDumbDemonMode() {
            var mode = vm.room && vm.room.settings
                ? vm.room.settings.mode
                : vm.hostSettings.mode;

            mode = String(mode || '').toUpperCase().trim();

            return mode === 'ESCAPE_DUMB_DEMON' ||
                mode === 'WHO_IS_DUMBER';
        }


        function isDemonDefenseMode() {
            var mode = vm.room && vm.room.settings ? vm.room.settings.mode : vm.hostSettings.mode;
            return mode === 'DEMON_DEFENSE';
        }

        function getDemonBullets(player) {
            player = player || {};
            if (Number(player.demonBullets) > 0) { return Number(player.demonBullets); }
            var base = Math.max(1, Number(player.demonMinimumBullets || 0), Math.floor(Number(player.streak || 0) / 10));
            return isDoubleActionPlayer(player) ? base * 2 : base;
        }
        function getDemonTeamPlayers(number) {
            return ((vm.room && vm.room.players) || []).filter(function (player) {
                return !player.spectator && Number(player.teamNumber) === Number(number);
            }).sort(function (a, b) {
                return String(a.username).localeCompare(String(b.username));
            });
        }
        function getDemonPlayerName(username) {
            var player = ((vm.room && vm.room.players) || []).filter(function (candidate) { return candidate.username === username; })[0];
            return player ? getPlayerDisplayName(player) : username;
        }
        function getDemonGunX(team, username) {
            var players = getDemonTeamPlayers(team.number), index = 0;
            for (var i = 0; i < players.length; i++) { if (players[i].username === username) { index = i; break; } }
            return 100 * (index + 0.5) / Math.max(1, players.length);
        }
        function getDemonPosition(demon, team) {
            var arena = vm.demonArena;
            var elapsed = arena && !arena.finished && !team.eliminatedAt && (!vm.room.videoSynchronized || vm.room.videoPhase === 'ANSWERING')
                ? Math.max(0, Math.min(1200, vm.demonClock - arena.snapshotAt)) : 0;
            return 7 + Math.min(1, demon.progress + elapsed * demon.speed) * 73;
        }
        function getDemonShotStyle(shot) { return {opacity: vm.demonClock - shot.at < 700 ? 1 : 0}; }
        function getMyDemonTeam() {
            var me = getMe(), state = vm.room && vm.room.demonDefense;
            if (!isDemonDefenseMode() || isHost() || !me || me.spectator || !state) { return null; }
            var teams = state.teams || [];
            for (var index = 0; index < teams.length; index++) {
                if (Number(teams[index].number) === Number(me.teamNumber)) { return teams[index]; }
            }
            return null;
        }
        function getDemonTeamProgress(team) {
            var state = vm.room && vm.room.demonDefense;
            if (!state || !team) { return null; }
            if (team.eliminatedAt) { return 1; }
            // Student summaries carry one position, rather than the host's full animation feed.
            if (team.nearestDemonProgress == null || !isFinite(Number(team.nearestDemonProgress))) { return null; }
            var elapsed = !state.finished && vm.room.status === 'PLAYING' && (!vm.room.videoSynchronized || vm.room.videoPhase === 'ANSWERING')
                ? Math.max(0, Math.min(1200, vm.demonClock - Number(state.snapshotAt || 0))) : 0;
            var speed = Math.max(0, Number(team.nearestDemonSpeed) || 0);
            return Math.max(0, Math.min(1, Number(team.nearestDemonProgress) + elapsed * speed));
        }
        function getDemonTrackPercent(team) {
            var progress = getDemonTeamProgress(team);
            if (progress === null) { return 0; }
            var threshold = Number((vm.room.demonDefense || {}).dangerProgress);
            if (!(threshold > 0 && threshold < 1)) { threshold = 0.75; }
            // Place the actual game danger threshold at the middle of the horizontal track.
            return progress <= threshold ? progress / threshold * 50
                : 50 + (progress - threshold) / (1 - threshold) * 50;
        }
        function getDemonTrackStatus(team) {
            if (team && team.eliminatedAt) { return 'ĐÃ BỊ LOẠI'; }
            if (getDemonTeamProgress(team) === null) { return 'ĐANG ĐỒNG BỘ'; }
            return team.danger ? 'NGUY HIỂM' : 'AN TOÀN';
        }
        function getUnfreezeTargets() {
            var me = getMe();
            return ((vm.room && vm.room.players) || []).filter(function (player) {
                return me && player.username !== me.username && !player.spectator && player.connected &&
                    !player.demonEliminated && player.teamNumber === me.teamNumber && Number(player.frozenUntil) > serverNow();
            });
        }

        var demonAudioContext = null, lastDemonSoundAt = 0;
        function toggleDemonWarningSound() {
            vm.demonWarningSound = !vm.demonWarningSound;
            if (vm.demonWarningSound) { prepareDemonAudio(); }
        }
        function prepareDemonAudio() {
            if (!isHost() || (!isDemonDefenseMode() && vm.hostSettings.mode !== 'DEMON_DEFENSE') || !vm.demonWarningSound) { return; }
            try {
                var AudioContext = $window.AudioContext || $window.webkitAudioContext;
                if (!demonAudioContext && AudioContext) { demonAudioContext = new AudioContext(); }
                if (demonAudioContext && demonAudioContext.state === 'suspended') {
                    var resumed = demonAudioContext.resume();
                    if (resumed && resumed.catch) { resumed.catch(angular.noop); }
                }
            } catch (ignoreDemonAudio) { /* Match remains playable without audio. */ }
        }
        function playDemonWarningSound() {
            if (!vm.demonWarningSound || !demonAudioContext || demonAudioContext.state !== 'running' ||
                    vm.demonClock - lastDemonSoundAt < 900) { return; }
            lastDemonSoundAt = vm.demonClock;
            try {
                for (var pulse = 0; pulse < 2; pulse++) {
                    var oscillator = demonAudioContext.createOscillator(), gain = demonAudioContext.createGain();
                    var at = demonAudioContext.currentTime + pulse * 0.2;
                    oscillator.frequency.setValueAtTime(210 - pulse * 45, at);
                    gain.gain.setValueAtTime(0.0001, at);
                    gain.gain.exponentialRampToValueAtTime(0.08, at + 0.015);
                    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.15);
                    oscillator.connect(gain); gain.connect(demonAudioContext.destination);
                    oscillator.start(at); oscillator.stop(at + 0.16);
                    oscillator.onended = (function (o, g) { return function () { o.disconnect(); g.disconnect(); }; })(oscillator, gain);
                }
            } catch (ignoreDemonPulse) { /* No effect on questions. */ }
        }
        function sameDemonMatch(first, second) {
            return !!(first && second && first.code === second.code && first.demonDefense && second.demonDefense &&
                first.demonDefense.startedAt === second.demonDefense.startedAt);
        }
        function mergeDemonBag(previous, incoming) {
            if (!sameDemonMatch(previous, incoming) || previous.status !== 'PLAYING' || incoming.status !== 'PLAYING') { return; }
            var bag = incoming.demonBag;
            if (bag && (!previous.demonBag || bag.version >= previous.demonBag.version)) {
                previous.demonBag = bag;
            } else {
                incoming.demonBag = previous.demonBag;
            }
        }
        // Boss alert for students: vibrate once and flash a red frame when a new boss enters MY lane.
        // The first snapshot of a match (or after reload/team change) only records the baseline.
        vm.demonBossAlert = false;
        var demonBossSeen = {key: null, count: 0}, demonBossAlertTimer = null;
        function checkDemonBossArrival(state, team) {
            if (!team) { return; }
            var key = state.startedAt + ':' + team.number, count = Number(team.bossCount) || 0;
            if (demonBossSeen.key !== key) { demonBossSeen = {key: key, count: count}; return; }
            if (count <= demonBossSeen.count) { return; }
            demonBossSeen.count = count;
            if (team.eliminatedAt) { return; }
            try {
                if ($window.navigator && typeof $window.navigator.vibrate === 'function') { $window.navigator.vibrate([220, 90, 220]); }
            } catch (ignoreVibrate) { /* Unsupported devices (e.g. iPhone Safari) just show the frame. */ }
            vm.demonBossAlert = true;
            if (demonBossAlertTimer) { $timeout.cancel(demonBossAlertTimer); }
            demonBossAlertTimer = $timeout(function () { vm.demonBossAlert = false; demonBossAlertTimer = null; updateDemonDefenseView(); }, 2800);
        }
        $scope.$on('$destroy', function () { if (demonBossAlertTimer) { $timeout.cancel(demonBossAlertTimer); } });
        function applyDemonArena(arena) {
            if (!isHost() || !isDemonDefenseMode() || !arena) { return; }
            if (vm.demonArena && (arena.startedAt < vm.demonArena.startedAt ||
                    (arena.startedAt === vm.demonArena.startedAt && arena.snapshotAt < vm.demonArena.snapshotAt))) { return; }
            vm.demonArena = arena;
            vm.demonClock = serverNow() - Number((vm.room || {}).demonTimeOffsetMillis || 0);
            syncBattleViewMusic();
        }
        // ===== Quỷ mờ trên màn hình học sinh: chỉ đội mình, lấy từ kênh /arena/lane/{đội} =====
        vm.demonLane = null;
        function syncDemonLaneSubscription(me) {
            var wanted = vm.room && isDemonDefenseMode() && vm.room.status === 'PLAYING' && !isHost() && me && !me.spectator
                ? Number(me.teamNumber) || 0 : 0;
            if (!wanted) {
                if (angular.isFunction(battleService.unsubscribeDemonLane)) { battleService.unsubscribeDemonLane(); }
                vm.demonLane = null;
                return;
            }
            if (vm.demonLane && vm.demonLane.teamNumber !== wanted) { vm.demonLane = null; }
            // Returns false until the socket is connected; the 250 ms countdown retries.
            if (angular.isFunction(battleService.subscribeDemonLane)) {
                battleService.subscribeDemonLane(vm.room.code, wanted, applyDemonLane);
            }
        }
        function applyDemonLane(lane, teamNumber) {
            var me = getMe();
            if (!lane || !me || Number(me.teamNumber) !== teamNumber) { return; }
            if (vm.demonLane && vm.demonLane.teamNumber === teamNumber && (lane.startedAt < vm.demonLane.startedAt ||
                    (lane.startedAt === vm.demonLane.startedAt && lane.snapshotAt < vm.demonLane.snapshotAt))) { return; }
            var team = (lane.teams || []).filter(function (candidate) { return candidate.number === teamNumber; })[0];
            vm.demonLane = {teamNumber: teamNumber, startedAt: lane.startedAt, snapshotAt: lane.snapshotAt,
                demons: team && !team.eliminatedAt ? team.demons || [] : [], eliminated: !!(team && team.eliminatedAt)};
        }
        // Spawn at 6% of the screen height, danger line (75% of the path) and lose line (100%) below.
        var DEMON_SCREEN_TOP = 6, DEMON_SCREEN_SPAN = 80;
        vm.demonScreenDangerTop = DEMON_SCREEN_TOP + DEMON_SCREEN_SPAN * 0.75;
        vm.demonScreenLoseTop = DEMON_SCREEN_TOP + DEMON_SCREEN_SPAN;
        vm.getStudentDemonTop = function (demon) {
            var lane = vm.demonLane, frozenGame = !vm.room || vm.room.status !== 'PLAYING' ||
                (vm.room.videoSynchronized && vm.room.videoPhase !== 'ANSWERING');
            var elapsed = lane && !frozenGame ? Math.max(0, Math.min(1200, vm.demonClock - lane.snapshotAt)) : 0;
            var progress = Math.min(1, (Number(demon.progress) || 0) + elapsed * (Number(demon.speed) || 0));
            return DEMON_SCREEN_TOP + progress * DEMON_SCREEN_SPAN;
        };
        vm.getStudentDemonLeft = function (demon) {
            // Spread demons across the width so they do not stack on one column.
            return demon.boss ? 50 : 14 + ((Number(demon.id) * 37) % 73);
        };

        function updateDemonDefenseView() {
            vm.demonWarning = '';
            vm.demonWarningCleared = false;
            syncDemonLaneSubscription(getMe());
            if (!isDemonDefenseMode() || !vm.room || vm.room.status !== 'PLAYING') { return; }
            var state = vm.room.demonDefense, me = getMe();
            vm.demonClock = serverNow() - Number((vm.room || {}).demonTimeOffsetMillis || 0);
            if (!state) { return; }
            if (!isHost()) {
                var team = state.teams.filter(function (candidate) { return me && candidate.number === me.teamNumber; })[0];
                checkDemonBossArrival(state, team);
                if (team && !team.eliminatedAt) {
                    if (vm.demonBossAlert) { vm.demonWarning = '👑 NGU SIÊU BÁ KHÍ XUẤT HIỆN! Cả đội tập trung bắn!'; }
                    else if (team.danger) { vm.demonWarning = '🚨 ĐỘI MÌNH ĐANG NGUY HIỂM! Trả lời đúng để cứu đội!'; }
                    else if (team.waveCleared) {
                        vm.demonWarning = '✅ Đội đã diệt hết quỷ level này! Chờ các đội khác — trả lời đúng vẫn có cơ hội mở túi mù 🎁';
                        vm.demonWarningCleared = true;
                    }
                    else if (state.phase === 'WARNING') { vm.demonWarning = '⚠️ Bầy quỷ đang tới!'; }
                    else if (state.phase === 'HORDE') { vm.demonWarning = '👹 Bầy quỷ đã tới!'; }
                }
            } else if (vm.demonArena && vm.demonArena.teams.some(function (team) { return team.danger; })) {
                playDemonWarningSound();
            }
            if (vm.isDemonPlayerEliminated()) { vm.unfreezeModalOpen = false; }
        }

        function isGuessWordMode() {
            var mode = vm.room && vm.room.settings
                ? vm.room.settings.mode
                : vm.hostSettings.mode;

            return String(mode || '').toUpperCase().trim() === 'GUESS_WORD';
        }


        function getBattleModeLabel() {
            if (vm.isLumNgayMode()) { return '🎁 LỤM NGAY'; }
            if (isDemonDefenseMode()) { return '👹 DIỆT QUỶ NGU'; }
            if (isEscapeDumbDemonMode()) {
                return '👹 THOÁT KHỎI QUỶ NGU';
            }

            return isMoneyBegMode()
                ? '🤑 XIN TÍ TIỀN'
                : '⏳ COUNTDOWN';
        }


        function getDumbBallPercent() {
            var maximum = Math.max(
                1,
                Number(vm.room && vm.room.dumbBallMaxDistance || 1)
            );
            var position = Number(
                vm.room && vm.room.dumbBallPosition || 0
            );

            position = Math.max(-maximum, Math.min(maximum, position));

            /* Chừa 8% ở hai đầu để quả cầu không tràn khỏi thanh trên mobile. */
            return 8 + ((position + maximum) / (2 * maximum)) * 84;
        }


        function getDumbBallStatus() {
            var maximum = Math.max(
                1,
                Number(vm.room && vm.room.dumbBallMaxDistance || 1)
            );
            var position = Number(
                vm.room && vm.room.dumbBallPosition || 0
            );
            var finished = vm.room && vm.room.status === 'FINISHED';

            if (position === 0) {
                return finished
                    ? 'HÒA: QUỶ NGU vẫn đứng giữa hai đội.'
                    : 'QUỶ NGU đang đứng chính giữa hai đội.';
            }

            var dumbTeam = position < 0 ? 1 : 2;
            var winningTeam = dumbTeam === 1 ? 2 : 1;
            var steps = Math.min(maximum, Math.abs(position));

            if (finished) {
                return 'ĐỘI ' + dumbTeam + ' BỊ QUỶ NGU BẮT • ĐỘI ' +
                    winningTeam + ' ĐÃ THOÁT!';
            }

            return 'QUỶ NGU đang đứng bên ĐỘI ' + dumbTeam + ' • ' +
                steps + '/' + maximum + ' bước.';
        }


        /* =====================================================
           SELECT LESSON BEFORE CREATE ROOM
           ===================================================== */

        function normalizeText(value) {
            return String(value || '')
                .toLowerCase()
                .trim();
        }


        function toggleVocabPicker(event) {
            vm.vocabPickerOpen = !vm.vocabPickerOpen;
            if (!vm.vocabPickerOpen) { return; }
            loadVocabTree();
            if (event && event.currentTarget) {
                var trigger = event.currentTarget;
                $timeout(function () {
                    var input = trigger.parentNode.querySelector('.battle-online-vocab-search');
                    if (vm.vocabPickerOpen && input) { input.focus(); }
                });
            }
        }

        function getPageTopicCategory() {
            if (!vocabCategoryRequest) {
                var categories = [];
                function read(page) {
                    return questionService.getPageTopicCategory({}, page, 100).then(function (data) {
                        categories = categories.concat((data && data.content) || []);
                        return data && page < data.totalPages ? read(page + 1) : categories;
                    });
                }
                vocabCategoryRequest = read(1);
                vocabCategoryRequest.catch(function () { vocabCategoryRequest = null; });
            }
            return vocabCategoryRequest;
        }

        function loadVocabTree() {
            var owner = vm.selectedTopicOwner || {id: vm.currentUser.id};
            if (vm.loadingTopics || vocabOwnerId === owner.id) { return; }
            var request = ++topicLoadRequestId;
            vm.loadingTopics = true;
            vm.topicLoadError = '';
            var categoriesRequest = getPageTopicCategory();
            return questionService.getAllTopics({userId: owner.id}).then(function (topics) {
                return categoriesRequest.then(function (categories) {
                    if (destroyed || request !== topicLoadRequestId) { return; }
                    vocabRoots = buildVocabTree(categories, topics || [], owner);
                    vocabOwnerId = owner.id;
                    updateVocabRows();
                });
            }).catch(function () {
                if (!destroyed && request === topicLoadRequestId) {
                    vm.topicLoadError = 'Không tải được thư mục hoặc bài từ vựng. Bấm để thử lại.';
                }
            }).finally(function () {
                if (request === topicLoadRequestId) { vm.loadingTopics = false; }
            });
        }

        function resetVocabTree() {
            topicLoadRequestId++;
            vocabOwnerId = null;
            vocabRoots = [];
            vocabExpanded = Object.create(null);
            vm.loadingTopics = false;
            vm.vocabSearch = '';
            vm.topicLoadError = '';
            updateVocabRows();
        }

        function chooseTopicOwner() {
            resetVocabTree();
            vm.selectedTopicsToCreate = [];
            if (vm.vocabPickerOpen) { loadVocabTree(); }
        }

        function foldVocabName(value) {
            return String(value || '').toLowerCase().normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
        }

        function buildVocabTree(categories, topics, owner) {
            var byId = Object.create(null), seenTopics = Object.create(null), roots = [];
            function createFolder(id, name, parentId) {
                return {id: id, name: name, parentId: parentId, folders: [], topics: []};
            }
            categories.forEach(function (category) {
                if (category && category.id != null) {
                    byId[category.id] = createFolder(category.id, category.name, category.parentId);
                }
            });
            topics.forEach(function (topic) {
                if (!topic || topic.id == null || seenTopics[topic.id]) { return; }
                seenTopics[topic.id] = true;
                var key = topic.categoryId == null ? 'uncategorized' : topic.categoryId;
                var folder = byId[key];
                if (!folder) {
                    folder = byId[key] = createFolder(key, topic.categoryName || 'Chưa phân nhóm', null);
                }
                var name = topic.name || 'Bài từ vựng';
                folder.topics.push({
                    id: topic.id, name: name,
                    ownerId: owner.id, categoryId: topic.categoryId, categoryName: folder.name,
                    displayName: (owner.name ? owner.name + ' — ' : '') + folder.name + ' — ' + name
                });
            });

            function findParent(folder) {
                var ancestor = byId[folder.parentId], seen = Object.create(null);
                seen[folder.id] = true;
                while (ancestor) {
                    if (seen[ancestor.id]) { return null; }
                    seen[ancestor.id] = true;
                    ancestor = byId[ancestor.parentId];
                }
                return byId[folder.parentId];
            }
            Object.keys(byId).forEach(function (key) {
                var folder = byId[key], parent = findParent(folder);
                (parent ? parent.folders : roots).push(folder);
            });

            function byName(left, right) {
                return String(left.name).localeCompare(String(right.name), 'vi', {numeric: true});
            }
            function hasContent(folder) {
                folder.folders = folder.folders.filter(hasContent).sort(byName);
                folder.topics.sort(byName);
                return folder.topics.length || folder.folders.length;
            }
            return roots.filter(hasContent).sort(byName);
        }

        function updateVocabRows() {
            var query = foldVocabName(vm.vocabSearch);
            var rows = [];
            function visit(folder, depth, matchingAncestor) {
                var row = {key: 'folder:' + folder.id, folder: folder, name: folder.name, depth: depth};
                var start = rows.length;
                rows.push(row);
                var matchingBranch = matchingAncestor || (query && foldVocabName(folder.name).indexOf(query) >= 0);
                if (query || vocabExpanded[folder.id]) {
                    folder.folders.forEach(function (child) { visit(child, depth + 1, matchingBranch); });
                    folder.topics.forEach(function (topic) {
                        if (!query || matchingBranch || foldVocabName(topic.name).indexOf(query) >= 0) {
                            rows.push({key: 'topic:' + topic.id, topic: topic, name: topic.name, depth: depth + 1});
                        }
                    });
                }
                row.expanded = rows.length > start + 1;
                if (query && !row.expanded) { rows.pop(); }
            }
            vocabRoots.forEach(function (folder) { visit(folder, 0, false); });
            vm.vocabRows = rows;
            vm.vocabRowLimit = vocabRowBatchSize;
        }

        function toggleVocabFolder(folder) {
            vocabExpanded[folder.id] = !vocabExpanded[folder.id];
            updateVocabRows();
        }

        function isVocabTopicSelected(topic) {
            return vm.selectedTopicsToCreate.some(function (item) { return String(item.id) === String(topic.id); });
        }

        function toggleVocabTopic(topic) {
            if (vm.creatingRoom || vm.savingLobbyTopics) { return; }
            if (isVocabTopicSelected(topic)) {
                vm.selectedTopicsToCreate = vm.selectedTopicsToCreate.filter(function (item) { return String(item.id) !== String(topic.id); });
            } else {
                vm.selectedTopicsToCreate.push(topic);
            }
        }

        function formatTopicNames(topicNames) {
            var names = topicNames || [];

            return names.length
                ? names.join(' • ')
                : 'Bài từ vựng';
        }


        function findTopicOwnerById(ownerId) {
            var matched = null;

            angular.forEach(vm.topicOwners || [], function (owner) {
                if (!matched && owner && String(owner.id) === String(ownerId)) {
                    matched = owner;
                }
            });

            return matched;
        }


        function openLobbyTopicEditor() {
            if (!vm.room || vm.room.status !== 'LOBBY' || !isHost()) {
                return;
            }

            var settings = vm.room.settings || {};
            var owner = findTopicOwnerById(settings.questionOwnerUserId) ||
                vm.topicOwners[0] || null;
            var topicIds = settings.topicIds || [];
            var topicNames = settings.topicNames || [];

            if (String((vm.selectedTopicOwner || {}).id) !== String((owner || {}).id)) { resetVocabTree(); }
            vm.selectedTopicOwner = owner;
            vm.vocabPickerOpen = false;
            vm.vocabSearch = '';
            updateVocabRows();
            vm.selectedTopicsToCreate = [];

            angular.forEach(topicIds, function (topicId, index) {
                var displayName = topicNames[index] || ('Bài từ vựng ' + topicId);

                vm.selectedTopicsToCreate.push({
                    id: topicId,
                    name: displayName,
                    displayName: displayName,
                    ownerId: owner ? owner.id : settings.questionOwnerUserId,
                    ownerName: owner ? owner.name : 'TỪ CỦA TÔI',
                    categoryName: 'Đang sử dụng'
                });
            });

            vm.lobbyTopicEditorOpen = true;
            if (vm.questionSource === 'COMPREHENSIVE') { vm.openExercisePicker(); }
        }


        function closeLobbyTopicEditor(event) {
            if (event && event.target !== event.currentTarget) { return; }
            if (vm.savingLobbyTopics) {
                return;
            }

            vm.lobbyTopicEditorOpen = false;
            if (vm.exercisePickerOpen) { vm.closeExercisePicker(); }
            if (vm.room) { applyRoom(vm.room, false); }
        }


        function saveLobbyTopics() {
            if (!vm.room || vm.room.status !== 'LOBBY' || !isHost() ||
                    vm.savingLobbyTopics || vm.savingSettings) { return; }
            if (vm.questionSource === 'COMPREHENSIVE') {
                if (!vm.selectedExerciseTests.length) { toastr.warning('Chọn ít nhất một đề tổng hợp.'); return; }
                vm.savingLobbyTopics = true;
                battleService.updateSettings(vm.room.code, buildSettingsDto()).then(function (room) {
                    vm.lobbyTopicEditorOpen = false; applyRoom(room, false);
                }, showRequestError).finally(function () { vm.savingLobbyTopics = false; });
                return;
            }
            if (!vm.room || vm.room.status !== 'LOBBY' || !isHost() ||
                vm.savingLobbyTopics || vm.savingSettings) {
                return;
            }

            if (!vm.selectedTopicsToCreate.length) {
                toastr.warning(
                    'Hãy giữ lại ít nhất một bài từ vựng.',
                    'BATTLE ONLINE'
                );
                return;
            }

            var settingsDto = buildSettingsDto();
            settingsDto.topicIds = [];
            settingsDto.topicNames = [];
            settingsDto.questionOwnerUserId = vm.selectedTopicOwner
                ? vm.selectedTopicOwner.id
                : vm.currentUser.id;

            angular.forEach(vm.selectedTopicsToCreate, function (topic) {
                if (!topic || topic.id == null) {
                    return;
                }

                settingsDto.topicIds.push(topic.id);
                settingsDto.topicNames.push(
                    topic.displayName || topic.name || ''
                );
            });

            vm.savingLobbyTopics = true;

            battleService.updateSettings(vm.room.code, settingsDto)
                .then(function (room) {
                    vm.classicQuestionCountTouched = false;
                    vm.hostModeDirty = false;
                    vm.hostExerciseShuffleDirty = false;
                    vm.hostCountdownMinutesDirty = false;
                    vm.hostWrongFreezeDirty = false;
                    vm.hostSkillsDirty = false;
                    vm.hostTeamCountDirty = false;
                    vm.hostDoubleActionDirty = false;
                    vm.hostGuessLevelsDirty = false;
                    vm.hostGuessAdvanceModeDirty = false;
                    vm.lobbyTopicEditorOpen = false;

                    applyRoom(room, false);

                    toastr.success(
                        'Đã đổi bài. Server đang nạp lại topic mới.',
                        'BATTLE ONLINE'
                    );
                }, showRequestError)
                .finally(function () {
                    vm.savingLobbyTopics = false;
                });
        }


        /* =====================================================
           CREATE / JOIN
           ===================================================== */

        function createRoom() {
            if (vm.creatingRoom) {
                return;
            }

            if (
                vm.questionSource === 'COMPREHENSIVE' ? !vm.selectedExerciseTests.length :
                (!vm.selectedTopicsToCreate || vm.selectedTopicsToCreate.length === 0)
            ) {
                toastr.warning(
                    vm.questionSource === 'COMPREHENSIVE' ? 'Chọn ít nhất một đề tổng hợp trước khi tạo phòng.' : 'Thêm ít nhất một bài từ vựng trước khi tạo phòng.',
                    'BATTLE ONLINE'
                );
                return;
            }

            vm.creatingRoom = true;
            blockUI.start();

            var createDto = {
                questionSource: vm.questionSource,
                exerciseTestIds: vm.questionSource === 'COMPREHENSIVE' ? vm.selectedExerciseTests.map(function (test) { return test.id; }) : [],
                topicIds: [],
                topicNames: [],
                questionOwnerUserId:
                    vm.selectedTopicOwner
                        ? vm.selectedTopicOwner.id
                        : vm.currentUser.id
            };

            angular.forEach(
                vm.selectedTopicsToCreate,
                function (topic) {
                    if (!topic || topic.id == null) {
                        return;
                    }

                    createDto.topicIds.push(topic.id);
                    createDto.topicNames.push(
                        topic.displayName ||
                        topic.name ||
                        ''
                    );
                }
            );

            if (vm.questionSource === 'COMPREHENSIVE') { createDto.topicIds = []; createDto.topicNames = []; }
            battleService
                .createRoom(
                    createDto
                )
                .then(
                    function (room) {
                        toastr.success(
                            'Đã tạo phòng ' +
                            room.code +
                            (room.allQuestionsLoaded ? '. Đề đã sẵn sàng.' : '. Đang nạp bài trong phòng chờ.'),
                            'BATTLE ONLINE'
                        );

                        $state.go(
                            'application.battle_quiz_online_room',
                            {
                                roomCode:
                                    room.code
                            }
                        );
                    },
                    showRequestError
                )
                .finally(
                    function () {
                        vm.creatingRoom = false;
                        blockUI.stop();
                    }
                );
        }


        function joinRoom() {
            var code =
                normalizeRoomCode(
                    vm.roomCodeInput
                );

            if (!code) {
                toastr.warning(
                    'Nhập mã phòng trước.',
                    'BATTLE ONLINE'
                );
                return;
            }

            $state.go(
                'application.battle_quiz_online_room',
                {
                    roomCode: code
                }
            );
        }


        function joinCurrentRouteRoom() {
            var code =
                routeRoomCode();

            if (
                !code ||
                vm.joiningRoom
            ) {
                return;
            }

            vm.joiningRoom = true;
            vm.roomCodeInput = code;

            blockUI.start();

            battleService
                .joinRoom(code)
                .then(
                    function (room) {
                        applyRoom(
                            room,
                            false
                        );

                        connectRealtime(
                            code
                        );
                    },
                    function (error) {
                        showRequestError(
                            error
                        );

                        $state.go(
                            'application.battle_quiz_online'
                        );
                    }
                )
                .finally(
                    function () {
                        vm.joiningRoom = false;
                        blockUI.stop();
                    }
                );
        }


        function leaveRoom() {
            if (!vm.room) {
                $state.go(
                    'application.battle_quiz_online'
                );

                return;
            }

            var code =
                vm.room.code;

            battleService
                .leaveRoom(code)
                .finally(
                    function () {
                        stopRealtimeAndPolling();

                        vm.closeGiftModal(true);
                        resetDemonBagModal();
                        vm.room = null;
                        vm.qrModalOpen = false;
                        vm.musicMenuOpen = false;
                        vm.battleDisplayName = '';
                        vm.battleDisplayNameDirty = false;
                        vm.battleDisplayNameInitialized = false;
                        syncMobilePlayingPageState();
                        stopBattleViewMusic(true);
                        vm.rankingModalOpen = false;
                        vm.skillActivityModalOpen = false;
                        vm.wrongQuestionsModalOpen = false;
                        vm.kickConfirmModalOpen = false;
                        vm.playerToKick = null;
                        vm.wrongQuestions = [];
                        activeWrongQuestionMatchKey = '';

                        $state.go(
                            'application.battle_quiz_online'
                        );
                    }
                );
        }


        /* =====================================================
           REALTIME / POLLING
           ===================================================== */

        function connectRealtime(code) {
            if (destroyed || vm.sessionLoginRequired) { return; }
            var generation = ++realtimeGeneration;
            vm.connectionMode =
                'CONNECTING';

            /* Keep a lightweight REST reconciliation while the client is still
               in the lobby/countdown. A mobile WebSocket can stay connected yet
               miss the host's START frame when the browser is briefly suspended. */
            startPolling();

            battleService
                .connectRealtime(
                    code,

                    function (room) {
                        if (destroyed || vm.sessionLoginRequired || generation !== realtimeGeneration) { return; }
                        /*
                         * WebSocket COUNTDOWN là generic:
                         * không có câu private của từng account.
                         */
                        applyRoom(
                            room,
                            true
                        );
                    },

                    function (connected) {
                        if (destroyed || vm.sessionLoginRequired || generation !== realtimeGeneration) { return; }
                        vm.realtimeConnected =
                            connected === true;

                        if (connected) {
                            vm.connectionMode =
                                'REALTIME';

                            startPolling();
                        } else {
                            vm.connectionMode =
                                'POLLING';

                            startPolling();
                        }
                    },
                    isHost() ? applyDemonArena : null
                )
                .then(
                    function (connected) {
                        if (destroyed || vm.sessionLoginRequired || generation !== realtimeGeneration) { return; }
                        if (!connected) {
                            vm.connectionMode =
                                'POLLING';

                            startPolling();
                        }
                    }
                );
        }


        function startPolling() {
            if (vm.sessionLoginRequired) { return; }
            if (
                pollingTimer ||
                !vm.room ||
                destroyed
            ) {
                return;
            }

            pollingTimer =
                $interval(
                    function () {
                        if (
                            !vm.room ||
                            destroyed
                        ) {
                            return;
                        }

                        if (
                            vm.realtimeConnected &&
                            vm.room.status !== 'LOBBY' &&
                            vm.room.status !== 'COUNTDOWN'
                        ) {
                            return;
                        }

                        var generation = realtimeGeneration, roomCode = vm.room.code;
                        battleService
                            .getRoom(
                                roomCode
                            )
                            .then(
                                function (room) {
                                    if (generation !== realtimeGeneration || !vm.room || vm.room.code !== roomCode) { return; }
                                    applyRoom(
                                        room,
                                        false
                                    );
                                },
                                function (error) {
                                    if (generation !== realtimeGeneration || !vm.room || vm.room.code !== roomCode) { return; }
                                    handleRoomAccessError(error);
                                }
                            );
                    },
                    1000
                );
        }


        function stopPolling() {
            if (pollingTimer) {
                $interval.cancel(
                    pollingTimer
                );

                pollingTimer = null;
            }
        }


        function stopRealtimeAndPolling() {
            realtimeGeneration++;
            battleService
                .disconnectRealtime();

            stopPolling();

            vm.realtimeConnected =
                false;
        }


        function refreshPrivateRoomState() {
            if (vm.sessionLoginRequired) { return; }
            if (
                !vm.room ||
                vm.refreshingPrivateState ||
                destroyed
            ) {
                return;
            }

            var privateRoomCode = vm.room.code;
            var privateLoginGeneration = battleLoginGeneration;
            vm.refreshingPrivateState =
                true;

            battleService
                .getRoom(
                    vm.room.code
                )
                .then(
                    function (room) {
                        if (!destroyed && privateLoginGeneration === battleLoginGeneration && vm.room && vm.room.code === privateRoomCode) {
                            applyRoom(room, false);
                        }
                    },
                    function (error) {
                        if (!destroyed && privateLoginGeneration === battleLoginGeneration && vm.room && vm.room.code === privateRoomCode) { handleRoomAccessError(error); }
                    }
                )
                .finally(
                    function () {
                        if (privateLoginGeneration !== battleLoginGeneration) { return; }
                        vm.refreshingPrivateState =
                            false;
                        if (passwordGuessExpiryRefreshPending) {
                            passwordGuessExpiryRefreshPending = false;
                            refreshPrivateRoomState();
                        } else if (hostVideoReviewRefreshPending) {
                            hostVideoReviewRefreshPending = false; refreshHostVideoReview();
                        }
                    }
                );
        }


        /* =====================================================
           APPLY ROOM
           ===================================================== */

        function roomContainsCurrentUser(room) {
            var found = false;

            angular.forEach(
                (room && room.players) || [],
                function (player) {
                    if (
                        player &&
                        player.username === vm.currentUser.username
                    ) {
                        found = true;
                    }
                }
            );

            return found;
        }


        function handleKickedFromRoom() {
            exitRoomAfterRemoteRemoval(
                'HOST đã kích bạn khỏi phòng.',
                'BATTLE ONLINE'
            );
        }


        function handleExpiredRoom() {
            exitRoomAfterRemoteRemoval(
                vm.room && vm.room.status === 'FINISHED'
                    ? 'Phòng đã tự hủy sau 5 phút hiển thị kết quả.'
                    : 'Phòng đã hết hạn hoặc không còn tồn tại.',
                'PHÒNG ĐÃ HẾT HẠN'
            );
        }


        function handleRoomAccessError(error) {
            if (!error) {
                return;
            }

            if (error.status === 403) {
                handleKickedFromRoom();
            } else if (error.status === 404) {
                handleExpiredRoom();
            }
        }


        function exitRoomAfterRemoteRemoval(message, title) {
            if (kickedNavigationHandled || destroyed) {
                return;
            }

            kickedNavigationHandled = true;

            stopRealtimeAndPolling();

            vm.closeGiftModal(true);
            resetDemonBagModal();
            vm.room = null;
            vm.qrModalOpen = false;
            vm.musicMenuOpen = false;
            syncMobilePlayingPageState();
            stopBattleViewMusic(true);
            vm.rankingModalOpen = false;
            vm.skillActivityModalOpen = false;
            vm.wrongQuestionsModalOpen = false;
            vm.skillTargetModalOpen = false;
            vm.kickConfirmModalOpen = false;
            vm.playerToKick = null;

            toastr.warning(
                message,
                title
            );

            $state.go(
                'application.battle_quiz_online'
            );
        }

        function applyRoom(
            incoming,
            fromGenericSocket
        ) {
            if (destroyed || vm.sessionLoginRequired) { return; }
            if (
                !incoming ||
                !incoming.code
            ) {
                return;
            }

            if (incoming.status === 'EXPIRED') {
                handleExpiredRoom();
                return;
            }

            var previousRoom =
                vm.room;
            mergeDemonBag(previousRoom, incoming);
            if (previousRoom && previousRoom.code === incoming.code && previousRoom.adminTerminated) {
                if (incoming.status !== 'FINISHED' ||
                        (previousRoom.serverTime && incoming.serverTime && incoming.serverTime < previousRoom.serverTime)) { return; }
                incoming.adminTerminated = true;
            }
            if (previousRoom && previousRoom.code === incoming.code && previousRoom.classicAnswerRevealed &&
                    previousRoom.serverTime && incoming.serverTime && incoming.serverTime < previousRoom.serverTime) { return; }
            if (fromGenericSocket !== true && previousRoom && previousRoom.code === incoming.code &&
                    incoming.passwordGuessEndsAt > 0 &&
                    incoming.passwordGuessEndsAt <= Number(expiredPasswordGuessDeadlines[incoming.code] || 0)) { return; }
            if (previousRoom && previousRoom.code === incoming.code && (previousRoom.videoSynchronized || incoming.videoSynchronized) &&
                    Number(incoming.videoRevision || 0) < Number(previousRoom.videoRevision || 0)) {
                syncDemonBagModal();
                return;
            }
            if (previousRoom && previousRoom.code === incoming.code && previousRoom.giftDrop && incoming.giftDrop &&
                    previousRoom.giftDrop.gameId === incoming.giftDrop.gameId && (incoming.status === 'PLAYING' || incoming.status === 'FINISHED')) {
                // The collection is monotonic within a draw session, including a final-credit completion.
                var previousBalls = previousRoom.giftDrop.collectedDragonBalls || [];
                if (incoming.giftDrop.collectedDragonBalls == null) { incoming.giftDrop.collectedDragonBalls = previousBalls.slice(0); }
                else {
                    angular.forEach(previousBalls, function (stars) {
                        if (incoming.giftDrop.collectedDragonBalls.indexOf(stars) < 0) { incoming.giftDrop.collectedDragonBalls.push(stars); }
                    });
                    incoming.giftDrop.collectedDragonBalls.sort(function (a,b) { return a-b; });
                }
                if (Number(previousRoom.giftDrop.dragonBallCollectionCompletedAt || 0) > Number(incoming.giftDrop.dragonBallCollectionCompletedAt || 0)) {
                    angular.forEach(['dragonBallCollectionCompletedAt','dragonBallImmunityEndsAt','dragonBallCelebrationEndsAt','dragonBallScoreBefore','dragonBallScoreAfter'], function (field) {
                        incoming.giftDrop[field] = previousRoom.giftDrop[field];
                    });
                }
                // Room history and a player's own pool advance independently.
                incoming.giftDrop.perryHatProtectionEndsAt = Math.max(
                    Number(previousRoom.giftDrop.perryHatProtectionEndsAt || 0),
                    Number(incoming.giftDrop.perryHatProtectionEndsAt || 0));
                // Public updates omit personal effects. Use the latest pickup time, even when a new ball is weaker.
                if (Number(incoming.giftDrop.dragonBallBoostEndsAt || 0) < Number(previousRoom.giftDrop.dragonBallBoostEndsAt || 0)) {
                    incoming.giftDrop.dragonBallBoostStars = previousRoom.giftDrop.dragonBallBoostStars;
                    incoming.giftDrop.dragonBallBoostEndsAt = previousRoom.giftDrop.dragonBallBoostEndsAt;
                    incoming.giftDrop.dragonBallBoostPetLabel = previousRoom.giftDrop.dragonBallBoostPetLabel;
                }
                if (incoming.giftDrop.version < previousRoom.giftDrop.version) {
                    incoming.giftDrop.claims = previousRoom.giftDrop.claims;
                    incoming.giftDrop.version = previousRoom.giftDrop.version;
                    incoming.players = previousRoom.players;
                    incoming.rottenEggTargetUsernames = previousRoom.rottenEggTargetUsernames;
                }
                if (fromGenericSocket === true) {
                    incoming.rottenEggTargetUsernames = (previousRoom.rottenEggTargetUsernames || []).slice(0);
                }
                if ((incoming.giftDrop.gifts == null || incoming.giftDrop.poolVersion < previousRoom.giftDrop.poolVersion) && !isSpectator()) {
                    incoming.giftDrop.gifts = previousRoom.giftDrop.gifts;
                    incoming.giftDrop.poolVersion = previousRoom.giftDrop.poolVersion;
                }
                if (incoming.giftCreditVersion == null || incoming.giftCreditVersion < previousRoom.giftCreditVersion) {
                    incoming.giftCredits = previousRoom.giftCredits; incoming.giftCreditVersion = previousRoom.giftCreditVersion;
                }
            } else {
                vm.closeGiftModal(true);
                closeRottenEggModal();
            }

            if (
                previousRoom &&
                previousRoom.code === incoming.code &&
                !roomContainsCurrentUser(incoming)
            ) {
                handleKickedFromRoom();
                return;
            }

            var previousQuestion =
                previousRoom &&
                previousRoom.currentQuestion
                    ? previousRoom.currentQuestion
                    : null;

            var previousQuestionId =
                previousQuestion
                    ? previousQuestion.id
                    : null;

            var previousQuestionSequence =
                previousQuestion
                    ? previousQuestion.sequence
                    : null;

            var previousStatus =
                previousRoom
                    ? previousRoom.status
                    : null;
            var giftOpeningStarted = incoming.giftOpening === true &&
                (!previousRoom || previousRoom.code !== incoming.code || previousRoom.giftOpening !== true);

            var shouldSpeakGuessReveal = !!(
                incoming.settings &&
                incoming.settings.mode === 'GUESS_WORD' &&
                incoming.guessAnswerRevealed === true &&
                incoming.lastGuessWord &&
                (
                    !previousRoom ||
                    previousRoom.guessAnswerRevealed !== true ||
                    previousRoom.lastGuessWord !== incoming.lastGuessWord ||
                    previousRoom.lastGuessSequence !== incoming.lastGuessSequence
                )
            );

            /*
             * COUNTDOWN websocket broadcast không có câu private.
             * Giữ câu hiện tại của account thay vì bị null.
             */
            if (
                fromGenericSocket === true &&
                incoming.status === 'PLAYING' &&
                incoming.settings &&
                isCountdownLikeValue(incoming.settings.mode) &&
                incoming.giftOpening !== true &&
                !incoming.currentQuestion &&
                previousQuestion
            ) {
                incoming.currentQuestion =
                    previousQuestion;

                incoming.currentQuestionIndex =
                    previousRoom
                        .currentQuestionIndex;
            }

            /*
             * pendingSkillType cũng là state riêng của account.
             * Broadcast generic không được làm mất popup chọn mục tiêu.
             */
            if (
                fromGenericSocket === true &&
                incoming.status === 'PLAYING' &&
                incoming.settings &&
                isCountdownLikeValue(incoming.settings.mode) &&
                !incoming.pendingSkillType &&
                previousRoom &&
                previousRoom.pendingSkillType
            ) {
                incoming.pendingSkillType =
                    previousRoom.pendingSkillType;
            }

            if (fromGenericSocket === true && previousRoom && previousRoom.code === incoming.code &&
                    incoming.status === 'PLAYING' && incoming.pendingSkillType === 'REDISTRIBUTE_SCORE') {
                incoming.redistributionChoice = previousRoom.redistributionChoice;
            }

            /*
             * Danh sách 4 mục tiêu là state riêng do backend random.
             * Generic WebSocket không được làm mất danh sách đang hiện
             * trong modal của account hiện tại.
             */
            if (
                fromGenericSocket === true &&
                incoming.status === 'PLAYING' &&
                incoming.settings &&
                isCountdownLikeValue(incoming.settings.mode) &&
                incoming.pendingSkillType &&
                (
                    !incoming.pendingSkillTargetUsernames ||
                    !incoming.pendingSkillTargetUsernames.length
                ) &&
                previousRoom &&
                previousRoom.pendingSkillTargetUsernames &&
                previousRoom.pendingSkillTargetUsernames.length
            ) {
                incoming.pendingSkillTargetUsernames =
                    previousRoom.pendingSkillTargetUsernames.slice(0);
            }

            /*
             * Chi tiết câu vừa sai là private state. WebSocket chung không
             * được làm mất overlay ôn lại hoặc làm lộ đáp án cho người khác.
             */
            if (
                fromGenericSocket === true &&
                incoming.status === 'PLAYING' &&
                incoming.settings &&
                isCountdownLikeValue(incoming.settings.mode) &&
                previousRoom
            ) {
                incoming.wrongAnswerPenaltyUntil =
                    previousRoom.wrongAnswerPenaltyUntil;
                incoming.wrongAnswerQuestion =
                    previousRoom.wrongAnswerQuestion;
                incoming.wrongAnswerCorrectAnswer =
                    previousRoom.wrongAnswerCorrectAnswer;
                incoming.wrongAnswerSelectedAnswer =
                    previousRoom.wrongAnswerSelectedAnswer;
            }

            /*
             * Các trường mật khẩu là private REST state. Generic WebSocket
             * không chứa chúng nên luôn giữ bản riêng đang có của account.
             */
            if (
                fromGenericSocket === true &&
                incoming.status === 'PLAYING' &&
                incoming.settings &&
                incoming.settings.mode === 'MONEY_BEG' &&
                previousRoom
            ) {
                incoming.passwordSelectionRequired =
                    previousRoom.passwordSelectionRequired === true;
                incoming.passwordOptions =
                    (previousRoom.passwordOptions || []).slice(0);
                incoming.pendingPasswordGuessTargetUsername =
                    previousRoom.pendingPasswordGuessTargetUsername;
                incoming.pendingPasswordGuessTargetDisplayName =
                    previousRoom.pendingPasswordGuessTargetDisplayName;
                incoming.passwordGuessOptions =
                    (previousRoom.passwordGuessOptions || []).slice(0);
                incoming.passwordGuessEndsAt = previousRoom.passwordGuessEndsAt;
            }

            if (
                incoming.pendingPasswordGuessTargetUsername &&
                (
                    !previousRoom ||
                    previousRoom.pendingPasswordGuessTargetUsername !==
                        incoming.pendingPasswordGuessTargetUsername ||
                    Number(previousRoom.passwordGuessEndsAt || 0) !== Number(incoming.passwordGuessEndsAt || 0)
                )
            ) {
                resetPasswordGuessDisplay();
            }

            /*
             * Một số mobile có thể giữ HTML/controller khác phiên bản trong
             * cache, làm modal mở nhưng không khớp bất kỳ phase nào. Khi private
             * state vẫn có đủ lựa chọn, luôn tự đưa giao diện về phase idle.
             */
            if (
                incoming.pendingPasswordGuessTargetUsername &&
                incoming.passwordGuessOptions &&
                incoming.passwordGuessOptions.length &&
                vm.passwordGuessStage !== 'idle' &&
                vm.passwordGuessStage !== 'loading' &&
                vm.passwordGuessStage !== 'result'
            ) {
                resetPasswordGuessDisplay();
            }

            if (incoming.giftOpening === true && giftOpeningStarted && fromGenericSocket === true) {
                incoming.currentQuestion = null;
                if (!incoming.redistributionChoice) { incoming.pendingSkillType = null; }
                incoming.pendingSkillTargetUsernames = [];
                incoming.wrongAnswerPenaltyUntil = 0;
                incoming.wrongAnswerQuestion = null;
                incoming.wrongAnswerCorrectAnswer = null;
                incoming.wrongAnswerSelectedAnswer = null;
                vm.answerLocked = false;
                clearSkillHitEffect();
            }
            var sameVideoReviewRound = previousRoom && previousRoom.code === incoming.code &&
                Number(previousRoom.videoQuestionRound || 0) === Number(incoming.videoQuestionRound || 0);
            if (fromGenericSocket === true && previousRoom && previousRoom.code === incoming.code &&
                    previousRoom.status === 'PLAYING' && incoming.status !== 'LOBBY' && incoming.findMistakesRace && incoming.findMistakesRank == null) {
                incoming.findMistakesRank = previousRoom.findMistakesRank;
                incoming.findMistakesEggMinimum = previousRoom.findMistakesEggMinimum;
            }
            if (fromGenericSocket === true && sameVideoReviewRound && incoming.status !== 'LOBBY' &&
                    !(previousStatus !== 'PLAYING' && incoming.status === 'PLAYING') &&
                    incoming.hostUsername === vm.currentUser.username && !incoming.videoReview) {
                incoming.videoReview = previousRoom.videoReview;
            }
            vm.room = incoming;
            syncTeamManagement(previousRoom, incoming);
            if (incoming.status === 'LOBBY' && isHost()) { $timeout(refreshLobbySettingsViewport, 0, false); }
            var preserveFinalEggReveal = incoming.status === 'FINISHED' && vm.lastGiftReward &&
                (incoming.findMistakesRace || vm.lastGiftReward.skillType === 'REDISTRIBUTE_SCORE') &&
                previousRoom && previousRoom.code === incoming.code && previousRoom.giftDrop && incoming.giftDrop &&
                previousRoom.giftDrop.gameId === incoming.giftDrop.gameId;
            if (vm.giftModalOpen && !preserveFinalEggReveal && (incoming.status !== 'PLAYING' ||
                    (previousRoom && previousRoom.giftOpening === true && incoming.giftOpening !== true))) { vm.closeGiftModal(true); }
            var videoRoundChanged = !!(previousRoom && Number(previousRoom.videoQuestionRound || 0) !== Number(incoming.videoQuestionRound || 0));
            if (((!previousRoom || previousRoom.code !== incoming.code || previousStatus !== 'PLAYING') && incoming.status === 'PLAYING') || videoRoundChanged) {
                videoMatchGeneration++; lastVideoAnswerToastSequence = 0; clearVideoAnswerToast();
            } else if (incoming.status === 'LOBBY' || (previousRoom && previousRoom.code !== incoming.code)) {
                clearVideoAnswerToast();
            }
            if (vm.hostVideoReplay && (!isHost() || incoming.status !== 'PLAYING' || vm.hostVideoReplay.roomCode !== incoming.code ||
                    !currentVideo() || vm.hostVideoReplay.sourceId !== currentVideo().videoSourceId || videoRoundChanged)) { clearHostVideoReplay(); }
            if (previousRoom && previousRoom.code === incoming.code &&
                    previousRoom.hostUsername !== incoming.hostUsername && isDemonDefenseMode()) {
                connectRealtime(incoming.code);
            }
            if (!sameDemonMatch(previousRoom, incoming) || incoming.status !== 'PLAYING' ||
                    isSpectator() || vm.isDemonPlayerEliminated()) {
                resetDemonBagModal();
            }
            syncDemonBagModal();
            if (vm.isDemonPlayerEliminated()) {
                incoming.currentQuestion = null;
                incoming.pendingSkillType = null;
                incoming.pendingSkillTargetUsernames = [];
                incoming.wrongAnswerPenaltyUntil = 0;
                vm.unfreezeModalOpen = false;
                clearSkillHitEffect();
            }
            if (!isDemonDefenseMode() || incoming.status === 'LOBBY') {
                vm.demonArena = null; vm.unfreezeModalOpen = false;
            } else if (isHost() && fromGenericSocket !== true && incoming.demonDefense) {
                applyDemonArena(incoming.demonDefense);
            }
            var currentPetPlayer = getMe();
            if (currentPetPlayer && !vm.savingBattlePet) {
                vm.selectedBattlePetKey = String(
                    currentPetPlayer.selectedPetKey || 'MAM_HOC'
                ).toUpperCase();
            }
            syncBattleDisplayName(incoming);
            syncMobilePlayingPageState();
            if (isSpectator()) { vm.closeGiftModal(true); }
            if (giftOpeningStarted && !isSpectator()) {
                if (fromGenericSocket === true || !incoming.giftDrop || incoming.giftDrop.gifts == null) {
                    refreshPrivateRoomState();
                } else {
                    vm.openGiftModal();
                }
            } else if (incoming.giftOpening === true && !isSpectator() && !vm.giftModalOpen &&
                    incoming.giftDrop && incoming.giftDrop.gifts != null) {
                vm.openGiftModal();
            }
            syncBattleViewMusic();

            if (shouldSpeakGuessReveal) {
                speakRevealedGuessAnswer(incoming);
            }

            if (incoming.status !== 'LOBBY') {
                if (vm.exercisePickerOpen) { vm.closeExercisePicker(); }
                vm.lobbyTopicEditorOpen = false;
                vm.petPickerModalOpen = false;
            }
            // Live room updates must not dismiss QR while the match is running.
            if (incoming.status === 'FINISHED' || (previousRoom && previousRoom.code !== incoming.code)) {
                vm.qrModalOpen = false;
                vm.musicMenuOpen = false;
            }

            vm.availableSkillTargets = [];

            var playersByUsername = {};

            angular.forEach(
                incoming.players || [],
                function (player) {
                    if (
                        player &&
                        player.username
                    ) {
                        playersByUsername[player.username] = player;
                    }
                }
            );

            angular.forEach(
                incoming.pendingSkillTargetUsernames || [],
                function (targetUsername) {
                    var target = playersByUsername[targetUsername];

                    if (
                        target &&
                        target.connected === true &&
                        target.spectator !== true &&
                        target.username !== vm.currentUser.username && Number(target.skillImmunityEndsAt || 0) <= serverNow()
                    ) {
                        vm.availableSkillTargets.push(target);
                    }
                }
            );

            vm.skillTargetModalOpen =
                incoming.status === 'PLAYING' &&
                !isSpectator() &&
                !!incoming.pendingSkillType &&
                incoming.pendingSkillType !== 'RESET_PASSWORD' &&
                !incoming.passwordSelectionRequired &&
                !incoming.pendingPasswordGuessTargetUsername;
            syncRedistributionChoice(incoming.redistributionChoice);

            if (incoming.status === 'LOBBY' || (previousRoom && previousRoom.code !== incoming.code) ||
                    (previousStatus !== 'PLAYING' && incoming.status === 'PLAYING')) { clearRedistributionNotice(); }
            processSkillEvents(incoming.recentEvents || []);

            if (incoming.serverTime) {
                serverTimeOffset =
                    Number(
                        incoming.serverTime
                    ) -
                    new Date().getTime();
            }

            if (incoming.settings) {
                if (!isHost() || incoming.status !== 'LOBBY' || !vm.hostExerciseShuffleDirty) {
                    vm.hostSettings.shuffleExerciseQuestions = incoming.settings.shuffleExerciseQuestions !== false;
                }
                if (!vm.lobbyTopicEditorOpen) {
                    vm.questionSource = incoming.settings.questionSource || 'VOCABULARY';
                    vm.selectedExerciseTests = (incoming.settings.exerciseTestIds || []).map(function (id, index) {
                        return {id: id, title: (incoming.settings.topicNames || [])[index] || 'Đề tổng hợp ' + id,
                            findMistakes: (incoming.settings.findMistakesTestIds || []).indexOf(id) >= 0 || undefined};
                    });
                }
                /*
                 * HOST có thể đang vừa click COUNTDOWN nhưng server
                 * chưa nhận save. Preload background vẫn broadcast room
                 * với mode cũ CLASSIC, nên không được kéo UI về CLASSIC.
                 *
                 * Non-host vẫn luôn nhận mode chính thức từ server.
                 * Khi không có chỉnh sửa local, HOST cũng sync bình thường.
                 */
                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostModeDirty !== true
                ) {
                    vm.hostSettings.mode =
                        incoming.settings.mode ||
                        'CLASSIC';
                }

                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostSecondsPerQuestionDirty !== true
                ) {
                    vm.hostSettings.secondsPerQuestion =
                        incoming.settings
                            .secondsPerQuestion ||
                        vm.hostSettings
                            .secondsPerQuestion;
                }

                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostGuessLevelsDirty !== true
                ) {
                    vm.hostSettings.guessLevels =
                        incoming.settings.guessLevels && incoming.settings.guessLevels.length
                            ? incoming.settings.guessLevels.slice(0)
                            : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
                }

                /*
                 * Khi HOST vừa chọn cách chuyển câu, giữ nguyên bản nháp cho
                 * tới khi bấm Lưu mode. Một số broadcast preload có thể đến
                 * đúng lúc và không đủ thông tin nhận diện HOST; không được
                 * dùng giá trị AUTO trong gói đó để ghi đè lựa chọn local.
                 * Non-host không thể bật dirty flag vì hàm chọn đã chặn.
                 */
                if (
                    incoming.status !== 'LOBBY' ||
                    vm.hostGuessAdvanceModeDirty !== true
                ) {
                    vm.hostSettings.guessAdvanceMode =
                        incoming.settings.guessAdvanceMode === 'HOST_CONTROL'
                            ? 'HOST_CONTROL'
                            : 'AUTO';
                }

                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostCountdownMinutesDirty !== true
                ) {
                    vm.hostSettings.countdownMinutes =
                        incoming.settings
                            .countdownMinutes ||
                        vm.hostSettings
                            .countdownMinutes;
                }

                if (!isHost() || incoming.status !== 'LOBBY' || !vm.hostSkillsDirty) {
                    vm.hostSettings.skillsEnabled = incoming.settings.skillsEnabled !== false;
                    vm.hostSettings.disabledSkillTypes = normalizeDisabledSkills(incoming.settings.disabledSkillTypes);
                    vm.hostSettings.giftSpawnSeconds = incoming.settings.giftSpawnSeconds || 3;
                    vm.hostSettings.giftBasePoints = incoming.settings.giftBasePoints || 10;
                }

                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostWrongFreezeDirty !== true
                ) {
                    vm.hostSettings.wrongAnswerFreezeSeconds =
                        incoming.settings.wrongAnswerFreezeSeconds || 3;
                }

                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostTeamCountDirty !== true
                ) {
                    vm.hostSettings.teamCount =
                        Number(incoming.settings.teamCount || 0);
                }

                if (
                    !isHost() ||
                    incoming.status !== 'LOBBY' ||
                    vm.hostDoubleActionDirty !== true
                ) {
                    vm.hostSettings.doubleActionUsername = incoming.settings.doubleActionUsername || '';
                    vm.hostSettings.doubleActionUsernames = Array.isArray(incoming.settings.doubleActionUsernames)
                        ? normalizeCarryUsernames(incoming.settings.doubleActionUsernames) : null;
                }

                /*
                 * Classic mặc định = toàn bộ bài.
                 * Chỉ auto-set nếu Host chưa tự sửa field.
                 */
                if (isHost() && incoming.status === 'LOBBY') {
                    if (
                        !vm.classicQuestionCountTouched &&
                        incoming.availableQuestionCount > 0
                    ) {
                        vm.hostSettings.questionCount =
                            incoming.availableQuestionCount;
                    }
                } else {
                    vm.hostSettings.questionCount =
                        incoming.settings
                            .questionCount ||
                        vm.hostSettings
                            .questionCount;
                }
            }

            var newQuestion =
                incoming.currentQuestion;

            var newQuestionId =
                newQuestion
                    ? newQuestion.id
                    : null;

            var newQuestionSequence =
                newQuestion
                    ? newQuestion.sequence
                    : null;

            var questionChanged =
                !!newQuestion &&
                (
                    newQuestionId !==
                        previousQuestionId ||
                    newQuestionSequence !==
                        previousQuestionSequence || videoRoundChanged ||
                    !previousRoom || previousRoom.code !== incoming.code || previousStatus !== 'PLAYING'
                );

            if (questionChanged) {
                vm.exerciseAnswers = {};
                vm.findMistakesEditor = {};
                vm.classicPreviewAnswerKey = '';
                vm.answerLocked = false;
                vm.guessSubmitting = false;
                vm.lastAnswerCorrect = null;
                vm.lastAnswerPartial = false;
                vm.lastAnswerMessage = '';
                autoSubmittedQuestionKey = '';

                if (isGuessWordMode()) {
                    vm.guessAnswerText = '';
                    lastGuessTickSecond = null;
                }

                if (!isWrongAnswerPenaltyActive() && !isGuessWordMode()) {
                    sayCurrentQuestion(true);
                }
            }

            if (incoming.videoSynchronized && incoming.status === 'PLAYING') {
                var videoPlayer = getMe();
                vm.answerLocked = incoming.videoPhase !== 'ANSWERING' || incoming.classicAnswerRevealed === true || !!(videoPlayer && videoPlayer.answeredCurrentQuestion);
                syncHostVideo(false, previousRoom);
                if (incoming.videoPhase === 'CONTINUING' && vm.hostVideoDuration > 0 && vm.hostVideoSeconds >= vm.hostVideoDuration) { vm.hostVideoEnded(); }
            }

            if (
                incoming.status !==
                    'PLAYING'
            ) {
                vm.answerLocked =
                    incoming.status ===
                    'FINISHED';
            } else if (
                isGuessWordMode() &&
                incoming.guessPhase &&
                incoming.guessPhase !== 'QUESTION'
            ) {
                vm.answerLocked = true;
            } else if (!incoming.videoSynchronized && vm.isClassicMode() && incoming.currentQuestion) {
                var currentClassicPlayer = getMe();
                vm.answerLocked = vm.answerLocked || incoming.classicAnswerRevealed === true ||
                    !!(currentClassicPlayer && currentClassicPlayer.answeredCurrentQuestion === true);
            } else if (!incoming.videoSynchronized && isGuessWordMode() && incoming.currentQuestion) {
                var currentGuessPlayer = getMe();
                vm.answerLocked = !questionChanged && !!(
                    currentGuessPlayer &&
                    currentGuessPlayer.answeredCurrentQuestion === true
                );
            }

            /*
             * Người chơi COUNTDOWN vừa nhận broadcast START
             * nhưng generic socket không chứa câu riêng:
             * GET private state đúng 1 lần để lấy câu.
             */
            if (
                incoming.status ===
                    'PLAYING' &&
                incoming.settings &&
                isCountdownLikeValue(incoming.settings.mode) &&
                incoming.giftOpening !== true &&
                !incoming.currentQuestion &&
                !incoming.pendingSkillType &&
                !incoming.passwordSelectionRequired &&
                !incoming.pendingPasswordGuessTargetUsername &&
                !isSpectator() && !vm.isDemonPlayerEliminated()
            ) {
                refreshPrivateRoomState();
            }

            /*
             * Khi vừa chuyển từ lobby sang PLAYING,
             * reset feedback.
             */
            if (
                previousStatus !==
                    'PLAYING' &&
                incoming.status ===
                    'PLAYING'
            ) {
                resetFinishCelebrationSound();
                prepareWrongQuestionHistory(incoming);
                vm.lastAnswerCorrect = null;
                vm.lastAnswerPartial = false;
                vm.lastAnswerMessage = '';
                vm.guessAnswerText = '';
                vm.guessSubmitting = false;
                lastGuessTickSecond = null;
                vm.personalSkillNotice = null;
                clearSkillHitEffect();
            }

            if (
                previousStatus === 'PLAYING' &&
                incoming.status === 'FINISHED'
            ) {
                requestFinishCelebrationSound();
            }

            if (vm.hostVideoAnswersOpen && (!isHost() || !previousRoom || previousRoom.code !== incoming.code ||
                    incoming.status === 'LOBBY' || videoRoundChanged || (previousStatus !== 'PLAYING' && incoming.status === 'PLAYING'))) { vm.closeHostVideoAnswers(); }
            if (vm.hostVideoAnswersOpen && !vm.hostVideoAnswers && latestHostVideoReview()) {
                vm.hostVideoAnswers = angular.copy(latestHostVideoReview());
            }
            if (vm.hostVideoAnswersOpen && previousStatus !== incoming.status) { focusHostVideoAnswers(); }
            updateCountdown();
            if (fromGenericSocket === true && !vm.giftModalOpen && !vm.claimingGift && canOfferRottenEgg() && vm.rottenEggTargets.length <
                    Math.min(4, (vm.room.players || []).filter(isRottenEggTarget).length)) {
                refreshPrivateRoomState();
            }
            if (vm.hostVideoQuestionListOpen && (!isHost() || incoming.status !== 'PLAYING' ||
                    !currentVideo() || currentVideo().videoSourceId !== hostVideoListSource)) { vm.closeHostVideoQuestionList(); }
            syncHostVideoQuestionModal();
            scrollHostVideoQuestionList(false);
            if (fromGenericSocket === true && isHost() && incoming.videoSynchronized &&
                    (incoming.status === 'PLAYING' || incoming.status === 'FINISHED') &&
                    (questionChanged || !previousRoom || previousRoom.videoPhase !== incoming.videoPhase ||
                     (incoming.classicAnswerRevealed && !previousRoom.classicAnswerRevealed) ||
                     (incoming.status === 'FINISHED' && previousStatus !== 'FINISHED'))) {
                refreshHostVideoReview();
            }
        }


        /* =====================================================
           MODE SETTINGS
           ===================================================== */

        function selectMode(mode) {
            if (!isHost() || vm.locksFindMistakesMode()) {
                return;
            }

            mode = String(mode || '').toUpperCase().trim();

            if (mode === 'WHO_IS_DUMBER') {
                mode = 'ESCAPE_DUMB_DEMON';
            }

            vm.hostSettings.mode =
                mode === 'COUNTDOWN' ||
                mode === 'LUM_NGAY' ||
                mode === 'DEMON_DEFENSE' ||
                mode === 'MONEY_BEG' ||
                mode === 'ESCAPE_DUMB_DEMON' ||
                mode === 'GUESS_WORD'
                    ? mode
                    : 'CLASSIC';

            if (vm.hostSettings.mode === 'ESCAPE_DUMB_DEMON') {
                vm.hostSettings.teamCount = 2;
                vm.hostTeamCountDirty = true;
            }
            if (vm.hostSettings.mode === 'DEMON_DEFENSE') {
                vm.hostSettings.teamCount = Math.max(2, Number(vm.hostSettings.teamCount) || 2);
                vm.hostTeamCountDirty = true;
            }

            /*
             * Giữ lựa chọn này qua các room update do lazy preload.
             * Save/Start sẽ gửi mode lên server và clear flag.
             */
            vm.hostModeDirty = true;
        }


        function markClassicQuestionCountTouched() {
            vm.classicQuestionCountTouched =
                true;
        }


        function markSecondsPerQuestionTouched() {
            vm.hostSecondsPerQuestionDirty = true;
        }


        function markCountdownMinutesTouched() {
            vm.hostCountdownMinutesDirty = true;
        }


        function markWrongFreezeTouched() {
            vm.hostWrongFreezeDirty = true;
        }


        function markTeamCountTouched() {
            vm.hostTeamCountDirty = true;
        }


        function markDoubleActionTouched() {
            vm.hostDoubleActionDirty = true;
        }


        function isGuessLevelSelected(level) {
            return vm.hostSettings.guessLevels.indexOf(level) >= 0;
        }


        function toggleGuessLevel(level) {
            var index = vm.hostSettings.guessLevels.indexOf(level);
            if (index >= 0) {
                if (vm.hostSettings.guessLevels.length > 1) {
                    vm.hostSettings.guessLevels.splice(index, 1);
                }
            } else {
                vm.hostSettings.guessLevels.push(level);
            }
            vm.hostGuessLevelsDirty = true;
            scheduleLevelPreviewSave();
        }


        function scheduleLevelPreviewSave() {
            if (levelPreviewTimer) {
                $timeout.cancel(levelPreviewTimer);
            }

            levelPreviewTimer = $timeout(function persistLevelPreview() {
                levelPreviewTimer = null;
                if (!vm.room || vm.room.status !== 'LOBBY' || !isHost()) {
                    return;
                }
                if (vm.savingSettings) {
                    scheduleLevelPreviewSave();
                    return;
                }
                saveSettings(true);
            }, 250, false);
        }


        function getPlayableQuestionCount() {
            var requested = parseInt(vm.hostSettings.questionCount, 10) || 0;
            var available = vm.room
                ? parseInt(vm.room.availableQuestionCount, 10) || 0
                : 0;
            return available > 0 ? Math.min(requested, available) : 0;
        }


        function selectGuessAdvanceMode(mode) {
            if (!isHost()) {
                return;
            }

            vm.hostSettings.guessAdvanceMode =
                mode === 'HOST_CONTROL' ? 'HOST_CONTROL' : 'AUTO';
            vm.hostGuessAdvanceModeDirty = true;
        }


        function clampInteger(
            value,
            min,
            max,
            fallback
        ) {
            value =
                parseInt(
                    value,
                    10
                );

            if (isNaN(value)) {
                value = fallback;
            }

            return Math.min(
                max,
                Math.max(
                    min,
                    value
                )
            );
        }


        function buildSettingsDto() {
            return {
                questionSource: vm.questionSource,
                shuffleExerciseQuestions: vm.questionSource === 'COMPREHENSIVE' && !vm.locksFindMistakesMode() && vm.hostSettings.shuffleExerciseQuestions === true,
                exerciseTestIds: vm.questionSource === 'COMPREHENSIVE' ? vm.selectedExerciseTests.map(function (test) { return test.id; }) : [],
                mode: vm.locksFindMistakesMode() ? 'LUM_NGAY' : (
                    vm.hostSettings.mode === 'COUNTDOWN' ||
                    vm.hostSettings.mode === 'LUM_NGAY' ||
                    vm.hostSettings.mode === 'DEMON_DEFENSE' ||
                    vm.hostSettings.mode === 'MONEY_BEG' ||
                    vm.hostSettings.mode === 'ESCAPE_DUMB_DEMON' ||
                    vm.hostSettings.mode === 'GUESS_WORD'
                        ? vm.hostSettings.mode
                        : 'CLASSIC'),

                questionCount:
                    clampInteger(
                        vm.hostSettings
                            .questionCount,
                        1,
                        5000,
                        vm.room &&
                        vm.room.totalLessonWords
                            ? vm.room
                                .totalLessonWords
                            : 20
                    ),

                secondsPerQuestion:
                    clampInteger(
                        vm.hostSettings
                            .secondsPerQuestion,
                        3,
                        120,
                        10
                    ),

                countdownMinutes:
                    clampInteger(
                        vm.hostSettings
                            .countdownMinutes,
                        1,
                        180,
                        5
                    ),

                skillsEnabled: vm.hostSettings.skillsEnabled !== false,
                giftSpawnSeconds: clampInteger(vm.hostSettings.giftSpawnSeconds, 1, 60, 3),
                giftBasePoints: clampInteger(vm.hostSettings.giftBasePoints, 1, 10000, 10),
                disabledSkillTypes: normalizeDisabledSkills(vm.hostSettings.disabledSkillTypes),
                guessLevels: vm.hostSettings.guessLevels.slice(0),

                guessAdvanceMode:
                    vm.hostSettings.guessAdvanceMode === 'HOST_CONTROL'
                        ? 'HOST_CONTROL'
                        : 'AUTO',

                wrongAnswerFreezeSeconds:
                    clampInteger(
                        vm.hostSettings.wrongAnswerFreezeSeconds,
                        1,
                        60,
                        3
                    ),

                teamCount:
                    vm.hostSettings.mode === 'ESCAPE_DUMB_DEMON'
                        ? 2
                        : vm.hostSettings.mode === 'DEMON_DEFENSE'
                            ? clampInteger(vm.hostSettings.teamCount, 2, 10, 2)
                        : clampInteger(
                            vm.hostSettings.teamCount,
                            0,
                            10,
                            0
                        ),

                doubleActionUsernames: (vm.hostSettings.mode === 'ESCAPE_DUMB_DEMON' || Number(vm.hostSettings.teamCount || 0) >= 2)
                    ? getDoubleActionUsernames() : [],
                doubleActionUsername: (vm.hostSettings.mode === 'ESCAPE_DUMB_DEMON' || Number(vm.hostSettings.teamCount || 0) >= 2)
                    ? (getDoubleActionUsernames()[0] || '') : ''
            };
        }


        function saveSettings(silent) {
            if (
                !vm.room ||
                !isHost() ||
                vm.savingSettings
            ) {
                return null;
            }

            vm.savingSettings =
                true;

            var guessLevelsSent = vm.hostSettings.guessLevels.slice(0).sort().join(',');

            var promise =
                battleService
                    .updateSettings(
                        vm.room.code,
                        buildSettingsDto()
                    );

            promise
                .then(
                    function (room) {
                        /*
                         * Server đã nhận mode mới, từ đây có thể sync
                         * room.settings.mode trở lại bình thường.
                         */
                        vm.hostModeDirty = false;
                        vm.hostExerciseShuffleDirty = false;
                        vm.hostSecondsPerQuestionDirty = false;
                        vm.hostCountdownMinutesDirty = false;
                        vm.hostWrongFreezeDirty = false;
                        vm.hostSkillsDirty = false;
                        vm.hostTeamCountDirty = false;
                        vm.hostDoubleActionDirty = false;
                        var levelsChangedWhileSaving = vm.hostSettings.guessLevels.slice(0).sort().join(',') !== guessLevelsSent;
                        vm.hostGuessLevelsDirty = levelsChangedWhileSaving;
                        vm.hostGuessAdvanceModeDirty = false;

                        applyRoom(
                            room,
                            false
                        );

                        if (levelsChangedWhileSaving) {
                            scheduleLevelPreviewSave();
                        }

                        if (
                            silent !==
                            true
                        ) {
                            toastr.success(
                                'Đã lưu chế độ chơi.',
                                'BATTLE ONLINE'
                            );
                        }
                    },
                    showRequestError
                )
                .finally(
                    function () {
                        vm.savingSettings =
                            false;
                    }
                );

            return promise;
        }


        /* =====================================================
           READY / START
           ===================================================== */

        function syncBattleDisplayName(room) {
            if (
                vm.battleDisplayNameInitialized &&
                vm.battleDisplayNameDirty
            ) {
                return;
            }

            angular.forEach(room && room.players || [], function (player) {
                if (
                    player &&
                    player.username === vm.currentUser.username
                ) {
                    vm.battleDisplayName = String(
                        player.displayName ||
                        player.realName ||
                        vm.currentUserDisplayName ||
                        ''
                    ).trim();
                    vm.battleDisplayNameInitialized = true;
                }
            });
        }


        function saveBattleDisplayName() {
            var displayName = String(vm.battleDisplayName || '')
                .trim()
                .replace(/\s+/g, ' ');

            if (
                !vm.room ||
                vm.room.status !== 'LOBBY' ||
                vm.savingBattleDisplayName
            ) {
                return;
            }

            if (!displayName) {
                toastr.warning('Tên hiển thị không được để trống.', 'BATTLE ONLINE');
                return;
            }

            if (displayName.length > 30) {
                toastr.warning('Tên hiển thị tối đa 30 ký tự.', 'BATTLE ONLINE');
                return;
            }

            vm.savingBattleDisplayName = true;

            battleService
                .updateDisplayName(vm.room.code, displayName)
                .then(function (room) {
                    vm.battleDisplayName = displayName;
                    vm.battleDisplayNameDirty = false;
                    applyRoom(room, false);
                    toastr.success('Đã lưu tên hiển thị trong trận.', 'BATTLE ONLINE');
                }, showRequestError)
                .finally(function () {
                    vm.savingBattleDisplayName = false;
                });
        }

        function toggleSpectator() {
            var me = getMe();
            if (isDemonDefenseMode()) { return; }

            if (
                !vm.room ||
                vm.room.status !== 'LOBBY' ||
                !isHost() ||
                !me ||
                vm.changingSpectator
            ) {
                return;
            }

            vm.changingSpectator = true;

            battleService
                .setSpectator(
                    vm.room.code,
                    me.spectator !== true
                )
                .then(
                    function (room) {
                        applyRoom(room, false);

                        toastr.success(
                            isSpectator()
                                ? 'Bạn đang ở chế độ khán giả.'
                                : 'Bạn đã trở lại chế độ người chơi.',
                            'BATTLE ONLINE'
                        );
                    },
                    showRequestError
                )
                .finally(
                    function () {
                        vm.changingSpectator = false;
                    }
                );
        }


        function assignPlayerTeam(player, requestedTeamNumber) {
            var isCurrentPlayer = !!(
                player &&
                vm.currentUser &&
                String(player.username || '') ===
                    String(vm.currentUser.username || '')
            );

            if (
                !vm.room ||
                ['LOBBY', 'PLAYING'].indexOf(vm.room.status) < 0 ||
                (!isHost() && (vm.room.status !== 'LOBBY' || !isCurrentPlayer)) ||
                !player ||
                player.spectator ||
                teamManagementBusy()
            ) {
                return;
            }

            var teamNumber = clampInteger(
                requestedTeamNumber !== undefined &&
                    requestedTeamNumber !== null
                    ? requestedTeamNumber
                    : player.teamNumber,
                1,
                Number(vm.room.settings.teamCount || 0),
                1
            );

            var assignmentRoomCode = vm.room.code;
            vm.assigningTeamUsername = player.username;
            vm.assigningTeamNumber = teamNumber;

            battleService
                .assignPlayerTeam(
                    vm.room.code,
                    player.username,
                    teamNumber
                )
                .then(
                    function (room) {
                        if (!applyTeamManagementRoom(room, assignmentRoomCode)) { return; }
                        if (isCurrentPlayer && !isHost()) {
                            toastr.success(
                                'Bạn đã chuyển sang ĐỘI ' + teamNumber + '.',
                                'BATTLE ONLINE'
                            );
                        }
                    },
                    function (error) {
                        showRequestError(error);
                        refreshPrivateRoomState();
                    }
                )
                .finally(
                    function () {
                        vm.assigningTeamUsername = '';
                        vm.assigningTeamNumber = 0;
                        vm.draggingPlayerUsername = '';
                    }
                );
        }


        function findLobbyPlayer(username) {
            var found = null;

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (
                        !found &&
                        player &&
                        String(player.username || '') === String(username || '')
                    ) {
                        found = player;
                    }
                }
            );

            return found;
        }


        function dropPlayerIntoTeam(teamNumber, draggedPlayer) {
            if (
                !vm.room ||
                ['LOBBY', 'PLAYING'].indexOf(vm.room.status) < 0 ||
                !isHost() ||
                teamManagementBusy() ||
                !draggedPlayer ||
                draggedPlayer.spectator === true
            ) {
                return false;
            }

            var player = findLobbyPlayer(draggedPlayer.username);
            var targetTeamNumber = clampInteger(
                teamNumber,
                1,
                Number(vm.room.settings.teamCount || 0),
                0
            );

            if (
                !player ||
                !targetTeamNumber ||
                Number(player.teamNumber || 0) === targetTeamNumber
            ) {
                vm.draggingPlayerUsername = '';
                return false;
            }

            assignPlayerTeam(player, targetTeamNumber);

            /*
             * dnd-drop nhận true để biết việc chuyển đội được API xử lý,
             * không tự chèn bản sao player vào mảng hiển thị.
             */
            return true;
        }


        function onLobbyPlayerDragStart(player) {
            if (!isHost() || teamManagementBusy() || !player || player.spectator === true) {
                return;
            }

            vm.draggingPlayerUsername = String(player.username || '');
        }


        function onLobbyPlayerDragEnd() {
            vm.draggingPlayerUsername = '';
        }


        function getLobbyTeamPlayers(teamNumber) {
            var result = [];

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (
                        player &&
                        player.spectator !== true &&
                        Number(player.teamNumber || 0) === Number(teamNumber)
                    ) {
                        result.push(player);
                    }
                }
            );

            return result;
        }


        function getLobbySpectators() {
            var result = [];

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (player && player.spectator === true) {
                        result.push(player);
                    }
                }
            );

            return result;
        }


        function hasTeamMode() {
            return !!(
                vm.room &&
                vm.room.settings &&
                Number(vm.room.settings.teamCount || 0) >= 2
            );
        }


        function getTeamNumbers() {
            var result = [];
            var count = vm.room && vm.room.settings
                ? Number(vm.room.settings.teamCount || 0)
                : 0;

            for (var team = 1; team <= count; team += 1) {
                result.push(team);
            }

            return result;
        }


        var teamSummarySignature = '', cachedTeamSummaries = [];
        function stableTeamSummaries(summaries) {
            var signature = JSON.stringify(summaries);
            if (signature !== teamSummarySignature) {
                teamSummarySignature = signature; cachedTeamSummaries = summaries;
            }
            return cachedTeamSummaries;
        }

        function getTeamSummaries() {
            if (!hasTeamMode()) {
                return stableTeamSummaries([]);
            }
            if (isDemonDefenseMode() && vm.room.demonDefense) {
                return stableTeamSummaries(vm.room.demonDefense.teams.map(function (team) {
                    var players = getDemonTeamPlayers(team.number);
                    return {number: team.number, rank: team.rank, score: team.points != null ? team.points : team.kills, memberCount: team.memberCount,
                        survivedMs: team.survivedMs, rescues: team.rescues,
                        correctCount: players.reduce(function (sum, player) { return sum + Number(player.correctCount || 0); }, 0),
                        wrongCount: players.reduce(function (sum, player) { return sum + Number(player.wrongCount || 0); }, 0)};
                }));
            }

            var count = Number(vm.room.settings.teamCount || 0);
            var summaries = [];
            var byNumber = {};

            for (var team = 1; team <= count; team += 1) {
                var summary = {
                    number: team,
                    score: 0,
                    correctCount: 0,
                    wrongCount: 0,
                    memberCount: 0,
                    rank: 0
                };

                summaries.push(summary);
                byNumber[team] = summary;
            }

            angular.forEach(
                vm.room.players || [],
                function (player) {
                    var target = player && !player.spectator
                        ? byNumber[Number(player.teamNumber || 0)]
                        : null;

                    if (!target) {
                        return;
                    }

                    target.score += Number(player.score || 0);
                    target.correctCount += Number(player.correctCount || 0);
                    target.wrongCount += Number(player.wrongCount || 0);
                    target.memberCount += 1;
                }
            );

            summaries.sort(
                function (left, right) {
                    if (left.score !== right.score) {
                        return right.score - left.score;
                    }

                    if (left.correctCount !== right.correctCount) {
                        return right.correctCount - left.correctCount;
                    }

                    return left.number - right.number;
                }
            );

            angular.forEach(
                summaries,
                function (summary, index) {
                    summary.rank = index + 1;
                }
            );

            return stableTeamSummaries(summaries);
        }


        function getEscapeTeamPlayerCount(teamNumber) {
            var count = 0;

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (
                        player &&
                        player.connected === true &&
                        player.spectator !== true &&
                        Number(player.teamNumber || 0) === Number(teamNumber)
                    ) {
                        count += 1;
                    }
                }
            );

            return count;
        }


        function getEscapeSmallerTeamNumber() {
            if (
                !vm.room ||
                vm.hostSettings.mode !== 'ESCAPE_DUMB_DEMON'
            ) {
                return 0;
            }

            var teamOneCount = getEscapeTeamPlayerCount(1);
            var teamTwoCount = getEscapeTeamPlayerCount(2);

            if (teamOneCount === teamTwoCount) {
                return 0;
            }

            return teamOneCount < teamTwoCount ? 1 : 2;
        }


        function areEscapeTeamsUneven() {
            return getEscapeSmallerTeamNumber() > 0;
        }


        function getEscapeDoubleActionCandidates() {
            var result = [];

            if (!hasTeamMode()) {
                return result;
            }

            angular.forEach(
                (vm.room && vm.room.players) || [],
                function (player) {
                    if (
                        player &&
                        player.connected === true &&
                        player.spectator !== true &&
                        Number(player.teamNumber || 0) > 0
                    ) {
                        result.push(player);
                    }
                }
            );

            result.sort(
                function (left, right) {
                    return getPlayerDisplayName(left).localeCompare(
                        getPlayerDisplayName(right)
                    );
                }
            );

            return result;
        }


        function normalizeCarryUsernames(values) {
            var result = [];
            (values || []).forEach(function (value) {
                value = String(value || '').trim();
                if (value && result.indexOf(value) < 0) { result.push(value); }
            });
            return result;
        }
        function getDoubleActionUsernames() {
            var staged = isHost() && vm.room && vm.room.status === 'LOBBY' && vm.hostDoubleActionDirty === true;
            var settings = staged ? vm.hostSettings : vm.room && vm.room.settings || vm.hostSettings;
            return Array.isArray(settings.doubleActionUsernames) ? normalizeCarryUsernames(settings.doubleActionUsernames)
                : normalizeCarryUsernames([settings.doubleActionUsername]);
        }
        function isDoubleActionPlayer(player) {
            return !!(player && player.username && getDoubleActionUsernames().indexOf(String(player.username)) >= 0);
        }
        function getDoubleActionPlayerName() {
            var usernames = getDoubleActionUsernames();
            return ((vm.room && vm.room.players) || []).filter(function (player) { return usernames.indexOf(player.username) >= 0; })
                .map(getPlayerDisplayName).join(', ');
        }
        function canManageTeams() {
            return !!(vm.room && isHost() && hasTeamMode() && ['LOBBY', 'PLAYING'].indexOf(vm.room.status) >= 0);
        }
        function teamManagementBusy() {
            return !!(vm.randomizingTeams || vm.assigningTeamUsername || vm.carrySavingUsername);
        }
        function canRandomizeTeams() {
            return !!(canManageTeams() && getTeamNumbers().filter(function (number) { return !vm.isTeamEliminated(number); }).length >= 2 &&
                (vm.room.players || []).some(function (player) {
                    return !player.spectator && !player.demonEliminated && Number(player.teamNumber) > 0 && !vm.isTeamEliminated(player.teamNumber);
                }));
        }
        function randomizeTeams() {
            if (!canRandomizeTeams() || teamManagementBusy() || !battleService.randomizeTeams) { return; }
            var roomCode = vm.room.code;
            vm.randomizingTeams = true;
            return battleService.randomizeTeams(roomCode).then(function (room) {
                applyTeamManagementRoom(room, roomCode);
            }, showRequestError).finally(function () { vm.randomizingTeams = false; });
        }
        function refreshLobbySettingsViewport() {
            var document = $window.document;
            if (!document || !document.getElementById) { return; }
            var panel = document.getElementById('battle-online-lobby-settings');
            if (!panel || !panel.style || !panel.getBoundingClientRect) { return; }
            if (Number($window.innerWidth || 0) <= 820) { panel.style.removeProperty('--battle-lobby-panel-top'); return; }
            var top = Math.max(12, panel.getBoundingClientRect().top);
            panel.style.setProperty('--battle-lobby-panel-top', top + 'px');
        }
        function canToggleCarry(player) {
            return !!(canManageTeams() && player && !player.spectator && player.teamNumber > 0);
        }
        function toggleCarryPlayer(player) {
            if (!canToggleCarry(player) || teamManagementBusy() || !battleService.setPlayerCarry) { return; }
            var carryRoomCode = vm.room.code;
            vm.carrySavingUsername = player.username;
            battleService.setPlayerCarry(carryRoomCode, player.username, !isDoubleActionPlayer(player)).then(function (room) {
                if (applyTeamManagementRoom(room, carryRoomCode)) { vm.hostDoubleActionDirty = false; }
            }, showRequestError).finally(function () { vm.carrySavingUsername = ''; });
        }
        function applyTeamManagementRoom(room, expectedCode) {
            if (!room || !vm.room || vm.room.code !== expectedCode || room.code !== expectedCode ||
                    (vm.room.status === 'FINISHED' && room.status !== 'FINISHED') ||
                    (Number(room.serverTime || 0) && Number(vm.room.serverTime || 0) > Number(room.serverTime))) { return false; }
            applyRoom(room, false); return true;
        }
        function placeTeamManager() {
            var document = $window.document, layer = document.getElementById('battle-team-manager-layer');
            if (!layer || !layer.parentNode) { return; }
            if (!teamManagerParent) { teamManagerParent = layer.parentNode; teamManagerNextSibling = layer.nextSibling; }
            var parent = vm.teamManagerOpen && document.fullscreenElement || teamManagerParent;
            if (layer.parentNode !== parent) {
                if (parent === teamManagerParent && teamManagerNextSibling && teamManagerNextSibling.parentNode === parent) {
                    parent.insertBefore(layer, teamManagerNextSibling);
                } else { parent.appendChild(layer); }
            }
        }
        function openTeamManager(event) {
            if (!canManageTeams()) { return; }
            if (event) { teamManagerTrigger = event.currentTarget || null; }
            vm.teamManagerOpen = true;
            $timeout(function () {
                if (!vm.teamManagerOpen) { return; }
                placeTeamManager();
                var modal = $window.document.getElementById('battle-team-manager');
                if (modal && modal.focus) { modal.focus(); }
            }, 0);
        }
        function closeTeamManager() {
            vm.teamManagerOpen = false; vm.teamManagerNewUsernames = []; vm.draggingPlayerUsername = '';
            vm.kickConfirmModalOpen = false;
            placeTeamManager();
            if (teamManagerTrigger && teamManagerTrigger.focus) { teamManagerTrigger.focus(); }
            teamManagerTrigger = null;
        }
        function syncTeamManagement(previous, incoming) {
            var reset = teamManagerSeenRoom !== incoming.code ||
                (incoming.status === 'LOBBY' && previous && previous.status !== 'LOBBY');
            if (reset) { teamManagerSeenRoom = incoming.code; teamManagerSeenPlayers = Object.create(null); }
            var mayOpen = !reset && previous && previous.code === incoming.code && previous.status === 'PLAYING' &&
                incoming.status === 'PLAYING' && canManageTeams();
            var added = [];
            (incoming.players || []).forEach(function (player) {
                if (mayOpen && !teamManagerSeenPlayers[player.username] && !player.spectator && player.username !== incoming.hostUsername) {
                    added.push(player.username);
                }
                teamManagerSeenPlayers[player.username] = true;
            });
            if (!canManageTeams()) { if (vm.teamManagerOpen) { closeTeamManager(); } return; }
            if (added.length) {
                vm.teamManagerNewUsernames = normalizeCarryUsernames(vm.teamManagerNewUsernames.concat(added));
                openTeamManager();
            }
        }


        function getFirePowerLabel(player) {
            if (!isEscapeDumbDemonMode()) {
                return 'x1.2';
            }

            return isDoubleActionPlayer(player)
                ? '4 BƯỚC'
                : '2 BƯỚC';
        }


        function openKickConfirm(player) {
            if (!canKickPlayer(player)) {
                return;
            }

            vm.playerToKick = player;
            vm.kickConfirmModalOpen = true;
        }


        function closeKickConfirm() {
            if (vm.kickingPlayer) {
                return;
            }

            vm.kickConfirmModalOpen = false;
            vm.playerToKick = null;
        }


        function confirmKickPlayer() {
            var target = vm.playerToKick;

            if (
                !canKickPlayer(target) ||
                vm.kickingPlayer
            ) {
                return;
            }

            vm.kickingPlayer = true;

            battleService
                .kickPlayer(
                    vm.room.code,
                    target.username
                )
                .then(
                    function (room) {
                        var name = getPlayerDisplayName(target);

                        vm.kickConfirmModalOpen = false;
                        vm.playerToKick = null;

                        applyRoom(room, false);

                        toastr.success(
                            'Đã kích ' + name + ' khỏi phòng.',
                            'BATTLE ONLINE'
                        );
                    },
                    showRequestError
                )
                .finally(
                    function () {
                        vm.kickingPlayer = false;
                    }
                );
        }


        function startMatch() {
            prepareDemonAudio();
            if (
                !vm.room ||
                !isHost() ||
                vm.startingMatch ||
                vm.savingLobbyTopics
            ) {
                return;
            }

            if (vm.lobbyTopicEditorOpen) {
                toastr.warning(
                    'Hãy lưu hoặc hủy phần đổi bài trước khi START.',
                    'BATTLE ONLINE'
                );
                return;
            }

            if (!vm.room.questionsReady) {
                toastr.warning(
                    'Server chưa READY đủ 4 từ để tạo đáp án.',
                    'BATTLE ONLINE'
                );

                return;
            }

            var settingsPromise =
                saveSettings(true);

            if (!settingsPromise) {
                return;
            }

            vm.startingMatch =
                true;

            if (isSpectator()) {
                battleViewMusicWaitingForMatch = true;
                playBattleViewMusic();
            }

            settingsPromise
                .then(
                    function () {
                        return battleService
                            .startMatch(
                                vm.room.code
                            );
                    }
                )
                .then(
                    function (room) {
                        applyRoom(
                            room,
                            false
                        );
                    },
                    showRequestError
                )
                .finally(
                    function () {
                        vm.startingMatch =
                            false;

                        if (
                            !vm.room ||
                            vm.room.status !== 'PLAYING'
                        ) {
                            battleViewMusicWaitingForMatch = false;
                            syncBattleViewMusic();
                        }
                    }
                );
        }


        function restartMatch() {
            if (
                !vm.room ||
                vm.room.adminTerminated ||
                !isHost()
            ) {
                return;
            }

            battleService
                .restartMatch(
                    vm.room.code
                )
                .then(
                    function (room) {
                        vm.classicQuestionCountTouched =
                            false;

                        vm.hostModeDirty =
                            false;

                        vm.hostCountdownMinutesDirty =
                            false;

                        vm.hostWrongFreezeDirty =
                            false;

                        vm.hostSkillsDirty = false;

                        vm.hostTeamCountDirty =
                            false;

                        vm.hostDoubleActionDirty =
                            false;

                        vm.hostGuessLevelsDirty =
                            false;

                        vm.hostGuessAdvanceModeDirty =
                            false;

                        vm.personalSkillNotice =
                            null;

                        lastSeenEventId = 0;

                        applyRoom(
                            room,
                            false
                        );
                    },
                    showRequestError
                );
        }


        /* =====================================================
           ANSWER
           ===================================================== */

        function answer(option) {
            if (vm.sessionLoginRequired) { return; }
            var automatic = option && option.autoSubmitted === true;
            if (
                !vm.room ||
                vm.room.status !==
                    'PLAYING' ||
                !vm.room.currentQuestion ||
                !option ||
                vm.answerLocked ||
                vm.hostVideoReplay ||
                (!automatic && (vm.claimingGift || vm.giftModalOpen || vm.rottenEggModalOpen || vm.demonBagModalOpen || vm.unfreezeModalOpen)) ||
                vm.room.pendingSkillType ||
                vm.room.passwordSelectionRequired ||
                vm.room.pendingPasswordGuessTargetUsername ||
                isSpectator() ||
                vm.isDemonPlayerEliminated() ||
                isMeFrozen() ||
                isWrongAnswerPenaltyActive()
            ) {
                return;
            }

            if (
                (vm.countdown <= 0 && !automatic) ||
                (vm.canControlQuestionAdvance() && vm.room.classicAnswerRevealed)
            ) {
                return;
            }

            vm.answerLocked =
                true;

            var question =
                vm.room.currentQuestion;

            var checkCurrentQuestion = automatic || (isGuessWordMode() && !!question.exercise);
            var videoAnswerRequest = vm.room.videoSynchronized === true;
            var submittedVideoMatchGeneration = videoMatchGeneration;
            var submittedRoomCode = vm.room.code;
            var submittedLoginGeneration = battleLoginGeneration;
            var submittedGiftGameId = vm.isLumNgayMode() && vm.room.giftDrop && vm.room.giftDrop.gameId;
            function isCurrentAnswerRequest() {
                if (vm.sessionLoginRequired || submittedLoginGeneration !== battleLoginGeneration) { return false; }
                var current = vm.room && vm.room.currentQuestion;
                if (submittedGiftGameId && (!vm.room || vm.room.code !== submittedRoomCode ||
                        vm.room.status !== 'PLAYING' || !vm.room.giftDrop || vm.room.giftDrop.gameId !== submittedGiftGameId)) { return false; }
                if (videoAnswerRequest && (submittedVideoMatchGeneration !== videoMatchGeneration || !vm.room ||
                        vm.room.code !== submittedRoomCode || vm.room.status !== 'PLAYING')) { return false; }
                return !checkCurrentQuestion || videoAnswerRequest || (vm.room && vm.room.code === submittedRoomCode &&
                    vm.room.status === 'PLAYING' && current && current.id === question.id && current.sequence === question.sequence);
            }

            battleService
                .answer(
                    vm.room.code,
                    question.id,
                    option.key,
                    question.sequence,
                    option.exerciseAnswers,
                    option.autoSubmitted,
                    vm.room.videoQuestionRound || 0
                )
                .then(
                    function (result) {
                        if (videoAnswerRequest && submittedLoginGeneration === battleLoginGeneration && !destroyed && vm.room && vm.room.code === submittedRoomCode &&
                                submittedVideoMatchGeneration === videoMatchGeneration &&
                                (vm.room.status === 'PLAYING' || vm.room.status === 'FINISHED')) {
                            showVideoAnswerToast(result.correct === true, question.sequence, result);
                        }
                        if (!isCurrentAnswerRequest()) { return; }
                        if (
                            isCountdownMode() &&
                            result.correct !== true
                        ) {
                            rememberWrongQuestion(
                                question,
                                result
                            );
                        }

                        /*
                         * COUNTDOWN server trả room private
                         * chứa câu random tiếp theo.
                         */
                        if (result.room) {
                            applyRoom(
                                result.room,
                                false
                            );
                        }

                        // The final submission can resume the video before its HTTP response arrives.
                        if (videoAnswerRequest && (!vm.room.currentQuestion || vm.room.status !== 'PLAYING' ||
                                vm.room.currentQuestion.id !== question.id || vm.room.currentQuestion.sequence !== question.sequence)) { return; }

                        vm.lastAnswerCorrect =
                            result.correct ===
                            true;
                        vm.lastAnswerPartial = result.findMistakesCorrect > 0 && result.correct !== true;

                        vm.lastAnswerMessage =
                            (videoAnswerRequest && result.correct !== true && !result.findMistakesTotal ? 'SAI RỒI!' : result.message) ||
                            (
                                result.correct
                                    ? 'CHÍNH XÁC!'
                                    : 'SAI RỒI!'
                            );

                        /*
                         * CLASSIC chờ tất cả / timer.
                         * COUNTDOWN đã nhận câu tiếp nên mở khóa.
                         */
                        if (isCountdownMode() && !vm.room.videoSynchronized) {
                            /*
                             * COUNTDOWN/THOÁT KHỎI QUỶ NGU không chờ
                             * người chơi khác. Luôn nhả khóa request sau
                             * response; pending skill/penalty đã có guard riêng.
                             */
                            vm.answerLocked = false;
                            if (result.correct === true && vm.isLumNgayMode() && vm.room &&
                                    vm.room.code === submittedRoomCode && result.room && result.room.giftDrop &&
                                    vm.room.giftDrop && result.room.giftDrop.gameId === vm.room.giftDrop.gameId) {
                                vm.openGiftModal();
                            }
                            if (
                                vm.room &&
                                !vm.room.currentQuestion &&
                                !vm.room.pendingSkillType &&
                                !vm.room.passwordSelectionRequired &&
                                !vm.room.pendingPasswordGuessTargetUsername
                            ) {
                                refreshPrivateRoomState();
                            }
                        }
                    },
                    function (error) {
                        if (!isCurrentAnswerRequest()) { return; }
                        if (videoAnswerRequest && (!vm.room.currentQuestion ||
                                vm.room.currentQuestion.id !== question.id || vm.room.currentQuestion.sequence !== question.sequence)) { return; }
                        vm.answerLocked = false;

                        showRequestError(
                            error
                        );

                        if (
                            isCountdownMode()
                        ) {
                            refreshPrivateRoomState();
                        }
                    }
                );
        }


        function syncRedistributionChoice(choice) {
            if (!choice || vm.room.status !== 'PLAYING' || vm.room.pendingSkillType !== 'REDISTRIBUTE_SCORE') {
                vm.redistributionPick = null;
                vm.redistributionDonors = [];
                vm.redistributionRecipients = [];
                return;
            }
            if (vm.redistributionPick && vm.redistributionPick.eggId === choice.eggId) { return; }
            vm.redistributionPick = {eggId: choice.eggId, source: null, target: null};
            function cardFor(username) {
                var label = choice.playerNames && choice.playerNames[username];
                if (!label) {
                    var player = (vm.room.players || []).find(function (entry) { return entry.username === username; });
                    label = player ? getPlayerDisplayName(player) : username;
                }
                return {username: username, label: label};
            }
            vm.redistributionDonors = (choice.donorOrder || Object.keys(choice.donors)).map(cardFor);
            vm.redistributionRecipients = choice.recipients.map(cardFor);
            if (!vm.giftModalOpen && vm.skillTargetModalOpen) { focusSkillTarget(); }
        }

        vm.redistributionGiftPoints = function (username) {
            return vm.room.redistributionChoice.donors[username];
        };

        vm.submitRedistribution = function (skip) {
            var pick = vm.redistributionPick;
            if (!pick || !vm.skillTargetModalOpen || vm.usingSkill || vm.giftModalOpen ||
                    (vm.isLumNgayMode() && (isMeFrozen() || isWrongAnswerPenaltyActive())) ||
                    (!skip && (!pick.source || !pick.target))) { return; }
            var code = vm.room.code;
            vm.usingSkill = true;
            return battleService.useSkill(code, skip ? null : pick.target, 'REDISTRIBUTE_SCORE',
                    skip ? null : pick.source, pick.eggId).then(function (room) {
                if (!destroyed && vm.room && vm.room.code === code && vm.redistributionPick === pick) {
                    applyRoom(room, false);
                    vm.answerLocked = false;
                }
            }, function (error) {
                showRequestError(error);
                refreshPrivateRoomState();
            }).finally(function () { vm.usingSkill = false; });
        };


        function useSkill(player, skillType) {
            if (
                !vm.room ||
                !vm.isGameSkillEnabled(skillType || vm.room.pendingSkillType) ||
                (!vm.room.pendingSkillType && skillType !== 'UNFREEZE') ||
                vm.usingSkill ||
                (vm.isLumNgayMode() && (vm.giftModalOpen || isMeFrozen() || isWrongAnswerPenaltyActive())) ||
                !player ||
                !player.username
            ) {
                return;
            }

            vm.usingSkill = true;

            battleService
                .useSkill(
                    vm.room.code,
                    player && player.username,
                    skillType
                )
                .then(
                    function (room) {
                        applyRoom(room, false);
                        if (skillType === 'UNFREEZE') { vm.unfreezeModalOpen = false; }

                        if (isCountdownMode()) {
                            vm.answerLocked = false;
                        }
                    },
                    function (error) {
                        showRequestError(error);
                        refreshPrivateRoomState();
                    }
                )
                .finally(
                    function () {
                        vm.usingSkill = false;
                    }
                );
        }


        function submitGuessWord(autoSubmitted) {
            if (vm.sessionLoginRequired) { return; }
            autoSubmitted = autoSubmitted === true;
            var text = String(vm.guessAnswerText || '').trim();
            if (!isGuessWordMode() || !text || !vm.room ||
                vm.room.status !== 'PLAYING' || !vm.room.currentQuestion ||
                (vm.room.guessPhase && vm.room.guessPhase !== 'QUESTION') ||
                vm.answerLocked ||
                vm.guessSubmitting || isSpectator() ||
                (!autoSubmitted && vm.countdown <= 0)) {
                return;
            }

            var question = vm.room.currentQuestion;
            var questionKey =
                String(question.id || '') + ':' +
                String(question.sequence || vm.room.currentQuestionIndex || '');

            if (
                autoSubmitted &&
                autoSubmittedQuestionKey === questionKey
            ) {
                return;
            }

            if (autoSubmitted) {
                autoSubmittedQuestionKey = questionKey;
                /*
                 * Khóa ngay tại máy học sinh để không gửi lặp khi timer vẫn
                 * tick ở 0 trong lúc request đang đi tới server.
                 */
                vm.answerLocked = true;
            }

            // A late response for the previous question must not lock the new input.
            var submittedRoomCode = vm.room.code;
            function isCurrentGuessRequest() {
                var current = vm.room && vm.room.currentQuestion;
                return vm.room && vm.room.code === submittedRoomCode &&
                    vm.room.status === 'PLAYING' && current &&
                    current.id === question.id && current.sequence === question.sequence;
            }

            vm.guessSubmitting = true;
            battleService.answerText(
                vm.room.code,
                question.id,
                text,
                question.sequence,
                autoSubmitted
            ).then(
                function (result) {
                    if (!isCurrentGuessRequest()) { return; }
                    vm.answerLocked = true;
                    vm.lastAnswerCorrect = result.correct === true;
                    vm.lastAnswerPartial = false;
                    vm.lastAnswerMessage =
                        (autoSubmitted ? 'ĐÃ TỰ ĐỘNG NỘP. ' : '') +
                        (
                            result.message ||
                            (result.correct ? 'CHÍNH XÁC!' : 'CHƯA ĐÚNG.')
                        );
                },
                function (error) {
                    if (!isCurrentGuessRequest()) { return; }
                    if (autoSubmitted) {
                        /*
                         * Có thể server vừa chốt câu vì người khác cũng nộp
                         * đúng thời điểm. Không bật toast gây giật màn hình;
                         * lấy trạng thái mới để đi tiếp.
                         */
                        vm.answerLocked = true;
                        refreshPrivateRoomState();
                    } else {
                        vm.answerLocked = false;
                        showRequestError(error);
                    }
                }
            ).finally(function () {
                if (isCurrentGuessRequest()) { vm.guessSubmitting = false; }
            });
        }


        function submitGuessWordOnKeydown(event) {
            if (!event || (event.key !== 'Enter' && event.keyCode !== 13)) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            submitGuessWord(false);
        }


        function activateGuessInput(event) {
            if (isSpectator()) {
                return;
            }

            /*
             * Safari iOS có thể giữ trạng thái bàn phím đóng sau khi input từng
             * là readonly. Input luôn được phép focus; quyền gửi đáp án vẫn được
             * kiểm tra ở submitGuessWord và phía server.
             */
            if (
                vm.room &&
                vm.room.status === 'PLAYING' &&
                vm.room.guessPhase === 'QUESTION' &&
                vm.countdown > 0
            ) {
                var currentGuessPlayer = getMe();
                if (!currentGuessPlayer || currentGuessPlayer.answeredCurrentQuestion !== true) {
                    vm.answerLocked = false;
                }
            }

            var input = event && (event.currentTarget || event.target);
            if (!input || typeof input.focus !== 'function') {
                return;
            }
            try {
                input.focus({preventScroll: true});
            } catch (ignore) {
                input.focus();
            }
            if (typeof input.setSelectionRange === 'function') {
                var cursorPosition = String(input.value || '').length;
                input.setSelectionRange(cursorPosition, cursorPosition);
            }
        }


        function autoSubmitAnswerAtTimeout() {
            if (vm.room && vm.room.currentQuestion && vm.room.currentQuestion.exercise) {
                if (!isGuessWordMode() || vm.room.guessPhase === 'QUESTION') { vm.submitExercise(true); }
                return;
            }
            if (!isGuessWordMode() || !vm.room ||
                vm.room.status !== 'PLAYING' ||
                vm.room.guessPhase !== 'QUESTION' ||
                !vm.room.currentQuestion ||
                isSpectator() || vm.answerLocked || vm.guessSubmitting ||
                !String(vm.guessAnswerText || '').trim()) {
                return;
            }

            var me = getMe();
            if (me && me.answeredCurrentQuestion === true) {
                return;
            }

            submitGuessWord(true);
        }


        function revealGuessAnswer() {
            if (!isHost() || !isGuessWordMode() || vm.revealingGuessAnswer ||
                !vm.room || vm.room.guessPhase !== 'WAITING_HOST') {
                return;
            }

            if ($window.EnglishSpeech) { $window.EnglishSpeech.resume(); }

            vm.revealingGuessAnswer = true;
            battleService.revealGuessAnswer(vm.room.code)
                .then(function (room) {
                    applyRoom(room, false);
                }, showRequestError)
                .finally(function () {
                    vm.revealingGuessAnswer = false;
                });
        }


        function nextGuessQuestion() {
            if (!isHost() || !isGuessWordMode() || vm.advancingGuessQuestion ||
                !vm.room || vm.room.guessPhase !== 'WAITING_HOST') {
                return;
            }

            vm.advancingGuessQuestion = true;
            battleService.nextGuessQuestion(vm.room.code)
                .then(function (room) {
                    applyRoom(room, false);
                }, showRequestError)
                .finally(function () {
                    vm.advancingGuessQuestion = false;
                });
        }


        function getGuessLetters() {
            var masked = String(
                vm.room && vm.room.currentQuestion &&
                vm.room.currentQuestion.maskedWord || ''
            );
            var result = [];
            for (var index = 0; index < masked.length; index += 1) {
                result.push({
                    index: index,
                    value: masked.charAt(index),
                    blank: masked.charAt(index) === '_',
                    space: /\s/.test(masked.charAt(index))
                });
            }
            return result;
        }


        function isGuessLetter(value) {
            if (!value) {
                return false;
            }
            if (value === '_') {
                return true;
            }
            return /[0-9]/.test(value) ||
                value.toLocaleUpperCase() !== value.toLocaleLowerCase();
        }


        function countGuessLetters(value) {
            var source = String(value || '');
            var total = 0;
            for (var index = 0; index < source.length; index += 1) {
                if (isGuessLetter(source.charAt(index))) {
                    total += 1;
                }
            }
            return total;
        }


        function getGuessTypedLetterCount() {
            return countGuessLetters(vm.guessAnswerText);
        }


        function getGuessRequiredLetterCount() {
            return countGuessLetters(
                vm.room && vm.room.currentQuestion &&
                vm.room.currentQuestion.maskedWord
            );
        }


        function getGuessInputMaxLength() {
            var masked = String(
                vm.room && vm.room.currentQuestion &&
                vm.room.currentQuestion.maskedWord || ''
            );
            return Math.max(1, masked.length || getGuessRequiredLetterCount());
        }


        function revealGuessLetter(letter) {
            if (!isHost() || !isGuessWordMode() || !letter ||
                !letter.blank || vm.revealingGuessLetter) {
                return;
            }

            vm.revealingGuessLetter = true;
            battleService.revealGuessLetter(vm.room.code, letter.index)
                .then(function (room) {
                    applyRoom(room, false);
                }, showRequestError)
                .finally(function () {
                    vm.revealingGuessLetter = false;
                });
        }


        function getQuestionTimePercent() {
            var total = Math.max(
                1,
                vm.room && vm.room.guessPhase === 'REVIEW'
                    ? 3
                    : Number(vm.room && vm.room.settings &&
                        vm.room.settings.secondsPerQuestion || 1)
            );
            var questionEndsAt = Number(vm.room && vm.room.questionEndsAt || 0);
            var remainingMilliseconds = questionEndsAt
                ? questionEndsAt - (new Date().getTime() + serverTimeOffset)
                : Number(vm.countdown || 0) * 1000;
            return Math.max(0, Math.min(100,
                (remainingMilliseconds / (total * 1000)) * 100));
        }


        function choosePassword(option) {
            if (
                !vm.room ||
                !vm.room.passwordSelectionRequired ||
                !option ||
                !option.key ||
                vm.choosingPassword
            ) {
                return;
            }

            submitPasswordChoice(option.key);
        }


        function submitPasswordChoice(optionKey) {
            if (
                !vm.room ||
                !vm.room.passwordSelectionRequired ||
                vm.choosingPassword
            ) {
                return;
            }

            vm.choosingPassword = true;

            battleService
                .choosePassword(vm.room.code, optionKey, null)
                .then(
                    function (room) {
                        applyRoom(room, false);
                        toastr.success(
                            'Mật khẩu bí mật của bạn đã được lưu.',
                            'ĐÃ CHỌN MẬT KHẨU'
                        );
                    },
                    showRequestError
                )
                .finally(function () {
                    vm.choosingPassword = false;
                });
        }


        var expiredPasswordGuessRefreshKey = '';
        var expiredPasswordGuessDeadlines = {};
        var passwordGuessExpiryRefreshPending = false;
        vm.passwordGuessSeconds = function () {
            var endsAt = Number(vm.room && vm.room.passwordGuessEndsAt || 0);
            return endsAt ? Math.max(0, Math.ceil((endsAt - serverNow()) / 1000)) : 0;
        };
        vm.passwordGuessExpired = function () {
            return !!(vm.room && vm.room.passwordGuessEndsAt > 0 &&
                (vm.room.passwordGuessEndsAt <= Number(expiredPasswordGuessDeadlines[vm.room.code] || 0) || vm.passwordGuessSeconds() <= 0));
        };
        function expirePasswordGuessView() {
            if (!vm.room || vm.room.status !== 'PLAYING' || !isMoneyBegMode() ||
                    !vm.room.pendingPasswordGuessTargetUsername || !vm.passwordGuessExpired() ||
                    vm.guessingPassword || vm.passwordGuessStage === 'loading' || vm.passwordGuessStage === 'result') { return; }
            var key = vm.room.code + ':' + vm.room.passwordGuessEndsAt;
            expiredPasswordGuessDeadlines[vm.room.code] = Math.max(
                Number(expiredPasswordGuessDeadlines[vm.room.code] || 0), Number(vm.room.passwordGuessEndsAt));
            vm.room.pendingSkillType = null;
            vm.room.pendingSkillTargetUsernames = [];
            vm.room.pendingPasswordGuessTargetUsername = null;
            vm.room.pendingPasswordGuessTargetDisplayName = null;
            vm.room.passwordGuessOptions = [];
            vm.room.passwordGuessEndsAt = 0;
            resetPasswordGuessDisplay();
            if (key !== expiredPasswordGuessRefreshKey) {
                expiredPasswordGuessRefreshKey = key;
                if (vm.refreshingPrivateState) { passwordGuessExpiryRefreshPending = true; }
                else { refreshPrivateRoomState(); }
            }
        }

        function getPasswordGuessGroups() {
            var options = vm.room && vm.room.passwordGuessOptions || [];
            var groups = [];

            for (var index = 0; index < options.length; index += 1) {
                groups.push(options.slice(index, index + 1));
            }

            return groups;
        }


        function guessPassword(option) {
            if (vm.passwordGuessExpired()) { expirePasswordGuessView(); return; }
            if (
                !vm.room ||
                !vm.room.pendingPasswordGuessTargetUsername ||
                !option ||
                !option.key ||
                vm.guessingPassword
            ) {
                return;
            }

            clearPasswordGuessTimers();

            var attemptId =
                ++passwordGuessAttemptId;

            vm.guessingPassword = true;
            vm.passwordGuessStage = 'loading';
            vm.passwordGuessResult = null;
            vm.passwordGuessTargetName =
                vm.room.pendingPasswordGuessTargetDisplayName ||
                vm.room.pendingPasswordGuessTargetUsername;
            passwordGuessResultRoom = null;

            /*
             * Không để request mạng treo giữ học sinh mãi trong modal. Sau
             * 12 giây, khôi phục lựa chọn và tải lại private room state.
             */
            passwordGuessRequestTimer = $timeout(
                function () {
                    passwordGuessRequestTimer = null;

                    if (
                        attemptId !== passwordGuessAttemptId ||
                        destroyed
                    ) {
                        return;
                    }

                    resetPasswordGuessDisplay();

                    toastr.warning(
                        'Kết nối chậm. Danh sách mật mã đã được khôi phục, hãy thử lại.',
                        'ĐÃ TỰ KHÔI PHỤC'
                    );

                    refreshPrivateRoomState();
                },
                12000
            );

            battleService
                .guessPassword(vm.room.code, option.key, vm.room.passwordGuessEndsAt)
                .then(
                    function (result) {
                        if (
                            attemptId !== passwordGuessAttemptId ||
                            destroyed
                        ) {
                            return;
                        }

                        cancelPasswordGuessRequestTimer();
                        result = result || {};

                        passwordGuessPhaseTimer = $timeout(
                            function () {
                                passwordGuessPhaseTimer = null;

                                if (
                                    attemptId !== passwordGuessAttemptId ||
                                    destroyed
                                ) {
                                    return;
                                }

                                vm.passwordGuessStage = 'result';
                                vm.passwordGuessResult = {
                                    correct: isPasswordGuessCorrect(result),
                                    amount: Number(result.amount || 0),
                                    message: result.message || ''
                                };
                                vm.guessingPassword = false;
                                passwordGuessResultRoom = result.room || null;
                            },
                            550
                        );
                    },
                    function (error) {
                        if (
                            attemptId !== passwordGuessAttemptId ||
                            destroyed
                        ) {
                            return;
                        }

                        resetPasswordGuessDisplay();
                        showRequestError(error);
                        refreshPrivateRoomState();
                    }
                );
        }


        function dismissPasswordGuessResult() {
            if (vm.passwordGuessStage !== 'result') {
                return;
            }

            var nextRoom = passwordGuessResultRoom;

            resetPasswordGuessDisplay();

            if (
                nextRoom &&
                vm.room &&
                vm.room.status === 'PLAYING' &&
                vm.room.code === nextRoom.code
            ) {
                applyRoom(nextRoom, false);
                return;
            }

            refreshPrivateRoomState();
        }


        function isPasswordGuessCorrect(result) {
            if (!result) {
                return false;
            }

            if (
                isServerTrueValue(result.correct) ||
                isServerTrueValue(result.isCorrect) ||
                isServerTrueValue(result.success)
            ) {
                return true;
            }

            /*
             * Backend chỉ chuyển điểm bên trong nhánh correct=true.
             * Vì vậy amount > 0 là bằng chứng chắc chắn lượt HACK đã đúng.
             */
            if (Number(result.amount || 0) > 0) {
                return true;
            }

            /*
             * Trường hợp đối thủ đang có 0 điểm: đoán đúng nhưng amount=0.
             * Khi đó dùng message backend làm lớp xác nhận cuối cùng.
             */
            var message = String(result.message || '')
                .trim()
                .toUpperCase();

            return (
                message === 'CORRECT' ||
                message.indexOf('CORRECT!') === 0
            );
        }


        function isServerTrueValue(value) {
            if (value === true || value === 1) {
                return true;
            }

            var normalized = String(value == null ? '' : value)
                .trim()
                .toLowerCase();

            return (
                normalized === 'true' ||
                normalized === '1' ||
                normalized === 'correct' ||
                normalized === 'success'
            );
        }


        function cancelPasswordGuessRequestTimer() {
            if (!passwordGuessRequestTimer) {
                return;
            }

            $timeout.cancel(passwordGuessRequestTimer);
            passwordGuessRequestTimer = null;
        }


        function clearPasswordGuessTimers() {
            cancelPasswordGuessRequestTimer();

            if (passwordGuessPhaseTimer) {
                $timeout.cancel(passwordGuessPhaseTimer);
                passwordGuessPhaseTimer = null;
            }
        }


        function resetPasswordGuessDisplay() {
            passwordGuessAttemptId += 1;
            clearPasswordGuessTimers();

            vm.guessingPassword = false;
            vm.passwordGuessStage = 'idle';
            vm.passwordGuessResult = null;
            vm.passwordGuessTargetName = '';
            passwordGuessResultRoom = null;
        }


        function ensureFinishCelebrationAudio() {
            if (destroyed) {
                return null;
            }

            if (!finishCelebrationAudio) {
                try {
                    finishCelebrationAudio = new $window.Audio(
                        'assets/audio/battle-online-finish-yay.mp3'
                    );
                    finishCelebrationAudio.preload = 'auto';
                    finishCelebrationAudio.volume = 0.92;
                    finishCelebrationAudio.load();
                } catch (ignoreAudioCreateError) {
                    finishCelebrationAudio = null;
                }
            }

            return finishCelebrationAudio;
        }


        /*
         * Mobile Safari chỉ cho phát âm thanh sau một thao tác của người dùng.
         * Lần chạm đầu tiên sẽ mở khóa audio ở mức âm lượng 0 để tiếng chúc
         * mừng vẫn phát được khi WebSocket báo trận đã kết thúc.
         */
        function unlockFinishCelebrationAudio() {
            if (
                finishCelebrationAudioUnlocked ||
                finishCelebrationAudioUnlocking ||
                finishCelebrationPlaybackPending ||
                finishCelebrationPlaybackStarted
            ) {
                return;
            }

            var audio = ensureFinishCelebrationAudio();

            if (!audio) {
                return;
            }

            finishCelebrationAudioUnlocking = true;
            audio.volume = 0;
            audio.currentTime = 0;

            var playPromise;

            try {
                playPromise = audio.play();
            } catch (ignoreUnlockError) {
                finishCelebrationAudioUnlocking = false;
                audio.volume = 0.92;
                return;
            }

            function finishUnlock(success) {
                audio.pause();
                audio.currentTime = 0;
                audio.volume = 0.92;
                finishCelebrationAudioUnlocking = false;
                finishCelebrationAudioUnlocked = success === true;
            }

            if (playPromise && typeof playPromise.then === 'function') {
                playPromise.then(
                    function () {
                        finishUnlock(true);
                    },
                    function () {
                        finishUnlock(false);
                    }
                );
            } else {
                finishUnlock(true);
            }
        }


        function playFinishCelebrationSound() {
            if (
                destroyed ||
                finishCelebrationPlaybackStarted ||
                !finishCelebrationPlaybackPending
            ) {
                return;
            }

            var audio = ensureFinishCelebrationAudio();

            if (!audio) {
                return;
            }

            finishCelebrationPlaybackStarted = true;
            audio.pause();
            audio.currentTime = 0;
            audio.volume = 0.92;

            var playPromise;

            try {
                playPromise = audio.play();
            } catch (ignoreCelebrationPlayError) {
                finishCelebrationPlaybackStarted = false;
                return;
            }

            if (playPromise && typeof playPromise.then === 'function') {
                playPromise.then(
                    function () {
                        finishCelebrationPlaybackPending = false;
                    },
                    function () {
                        /* Click tiếp theo trên màn hình sẽ thử phát lại. */
                        finishCelebrationPlaybackStarted = false;
                    }
                );
            } else {
                finishCelebrationPlaybackPending = false;
            }
        }


        function requestFinishCelebrationSound() {
            if (finishCelebrationPlaybackStarted) {
                return;
            }

            stopBattleViewMusic(true);
            finishCelebrationPlaybackPending = true;
            playFinishCelebrationSound();
        }


        function resetFinishCelebrationSound() {
            finishCelebrationPlaybackPending = false;
            finishCelebrationPlaybackStarted = false;

            if (finishCelebrationAudio) {
                finishCelebrationAudio.pause();
                finishCelebrationAudio.currentTime = 0;
                finishCelebrationAudio.volume = 0.92;
            }
        }


        function destroyFinishCelebrationAudio() {
            resetFinishCelebrationSound();
            finishCelebrationAudio = null;
            finishCelebrationAudioUnlocked = false;
            finishCelebrationAudioUnlocking = false;
        }


        function shouldPrepareBattleViewMusic() {
            return !!(
                vm.room &&
                (isSpectator() || isHost()) &&
                (
                    vm.room.status === 'LOBBY' ||
                    vm.room.status === 'PLAYING'
                )
            );
        }


        function shouldPlayBattleViewMusic() {
            return !!(
                vm.room &&
                !(vm.room.videoSynchronized && vm.room.currentQuestion && vm.room.currentQuestion.exercise.videoUrl) &&
                vm.room.status === 'PLAYING' &&
                (isSpectator() || isHost())
            );
        }


        function hasDemonMusicDanger() {
            var arena = vm.demonArena || (vm.room && vm.room.demonDefense);
            return !!(shouldPlayBattleViewMusic() && isDemonDefenseMode() && arena && !arena.finished &&
                arena.teams && arena.teams.some(function (team) { return team.danger && !team.eliminatedAt; }));
        }

        function currentBattleMusicTrackIds() {
            return battleViewMusicTrackIds;
        }

        function hasGiftLightningMusic() {
            return shouldPlayBattleViewMusic() && vm.isGiftLightningActive() && lightningMusicTrackIds.length > 0;
        }
        function pauseLightningMusic() {
            if (lightningMusicPlayer && lightningMusicReady) {
                try { lightningMusicPlayer.pauseVideo(); } catch (ignoreLightningPause) { /* Match continues without audio. */ }
            }
        }
        function nextLightningMusic() {
            if (!lightningMusicTrackIds.length || !lightningMusicReady) { return; }
            var index = lightningMusicTrackIds.indexOf(lightningMusicLastTrackId);
            lightningMusicLastTrackId = lightningMusicTrackIds[(index + 1) % lightningMusicTrackIds.length];
            try { lightningMusicPlayer.loadVideoById(lightningMusicLastTrackId); } catch (ignoreLightningNext) { /* Keep the game playable. */ }
        }
        function playLightningMusic() {
            if (destroyed || !lightningMusicActive || vm.musicPausedByUser || !shouldPlayBattleViewMusic() ||
                    !lightningMusicTrackIds.length || lightningMusicFailures >= lightningMusicTrackIds.length) { return; }
            if (!lightningMusicPlayer && $window.YT && typeof $window.YT.Player === 'function' &&
                    $window.document.getElementById('battle-online-lightning-music-player')) {
                try {
                    lightningMusicLastTrackId = lightningMusicTrackIds[0];
                    lightningMusicPlayer = new $window.YT.Player('battle-online-lightning-music-player', {
                        height: '200', width: '200', videoId: lightningMusicLastTrackId,
                        playerVars: {autoplay: 0, controls: 0, disablekb: 1, fs: 0, playsinline: 1, rel: 0},
                        events: {
                            onReady: function () { lightningMusicReady = true; playLightningMusic(); },
                            onStateChange: function (event) {
                                if (destroyed || !lightningMusicActive) { return; }
                                $scope.$evalAsync(function () { if (lightningMusicActive) { vm.musicPlaying = event.data === $window.YT.PlayerState.PLAYING; } });
                                if (event.data === $window.YT.PlayerState.PLAYING) {
                                    lightningMusicFailures = 0;
                                    if (vm.musicPausedByUser || !shouldPlayBattleViewMusic()) { pauseLightningMusic(); }
                                } else if (event.data === $window.YT.PlayerState.ENDED && !vm.musicPausedByUser && shouldPlayBattleViewMusic()) { nextLightningMusic(); }
                            },
                            onError: function () {
                                if (!lightningMusicActive || destroyed) { return; }
                                lightningMusicFailures++;
                                if (!vm.musicPausedByUser && lightningMusicFailures < lightningMusicTrackIds.length) { nextLightningMusic(); }
                            }
                        }
                    });
                } catch (ignoreLightningCreate) { lightningMusicPlayer = null; lightningMusicReady = false; }
            }
            if (!lightningMusicPlayer || !lightningMusicReady) { return; }
            try {
                lightningMusicPlayer.setVolume(vm.musicVolume); lightningMusicPlayer.unMute();
                if (lightningMusicPlayer.getPlayerState() !== $window.YT.PlayerState.PLAYING) { lightningMusicPlayer.playVideo(); }
            } catch (ignoreLightningPlay) { /* A user gesture can retry playback. */ }
        }

        function pauseDemonDangerMusic() {
            if (!demonDangerMusicPlayer || !demonDangerMusicPlayerReady) { return; }
            try { demonDangerMusicPlayer.pauseVideo(); }
            catch (ignoreDangerPauseError) { /* The warning iframe may be unavailable. */ }
        }

        function stopDemonDangerMusic() {
            if (!demonDangerMusicPlayer || !demonDangerMusicPlayerReady) { return; }
            try { demonDangerMusicPlayer.stopVideo(); }
            catch (ignoreDangerStopError) { /* Keep the match running. */ }
        }

        function loadNextDemonDangerMusicTrack() {
            if (!demonDangerMusicPlayerReady || !demonDangerMusicTrackIds.length) { return; }
            var index = demonDangerMusicTrackIds.indexOf(demonDangerMusicLastTrackId);
            demonDangerMusicLastTrackId = demonDangerMusicTrackIds[(index + 1) % demonDangerMusicTrackIds.length];
            try { demonDangerMusicPlayer.loadVideoById(demonDangerMusicLastTrackId); }
            catch (ignoreDangerLoadError) { /* Warning playback does not affect the regular playlist. */ }
        }

        function playDemonDangerMusic() {
            if (destroyed || !demonDangerMusicActive || vm.musicPausedByUser || !shouldPlayBattleViewMusic() ||
                    demonDangerMusicLoadFailures >= demonDangerMusicTrackIds.length) { return; }
            if (!demonDangerMusicPlayer && $window.YT && typeof $window.YT.Player === 'function' &&
                    $window.document.getElementById('battle-online-demon-danger-music-player')) {
                try {
                    demonDangerMusicLastTrackId = demonDangerMusicTrackIds[0];
                    demonDangerMusicPlayer = new $window.YT.Player('battle-online-demon-danger-music-player', {
                        height: '200', width: '200', videoId: demonDangerMusicLastTrackId,
                        playerVars: {autoplay: 0, controls: 0, disablekb: 1, fs: 0, playsinline: 1, rel: 0},
                        events: {
                            onReady: function () {
                                demonDangerMusicPlayerReady = true;
                                playDemonDangerMusic();
                            },
                            onStateChange: function (event) {
                                if (destroyed || !demonDangerMusicActive) { return; }
                                $scope.$evalAsync(function () {
                                    if (demonDangerMusicActive) { vm.musicPlaying = event.data === $window.YT.PlayerState.PLAYING; }
                                });
                                if (event.data === $window.YT.PlayerState.PLAYING) {
                                    demonDangerMusicLoadFailures = 0;
                                    if (vm.musicPausedByUser || !shouldPlayBattleViewMusic()) { pauseDemonDangerMusic(); }
                                } else if (event.data === $window.YT.PlayerState.ENDED && !vm.musicPausedByUser && shouldPlayBattleViewMusic()) {
                                    loadNextDemonDangerMusicTrack();
                                }
                            },
                            onError: function () {
                                if (destroyed || !demonDangerMusicActive) { return; }
                                demonDangerMusicLoadFailures++;
                                if (!vm.musicPausedByUser && shouldPlayBattleViewMusic() &&
                                        demonDangerMusicLoadFailures < demonDangerMusicTrackIds.length) {
                                    loadNextDemonDangerMusicTrack();
                                }
                            }
                        }
                    });
                } catch (ignoreDangerPlayerError) { demonDangerMusicPlayer = null; demonDangerMusicPlayerReady = false; }
            }
            if (!demonDangerMusicPlayer || !demonDangerMusicPlayerReady) { return; }
            try {
                demonDangerMusicPlayer.setVolume(vm.musicVolume);
                demonDangerMusicPlayer.unMute();
                if (demonDangerMusicPlayer.getPlayerState() !== $window.YT.PlayerState.PLAYING) { demonDangerMusicPlayer.playVideo(); }
            } catch (ignoreDangerPlayError) { /* A later user gesture can retry playback. */ }
        }

        function nextBattleViewMusicTrackId() {
            if (!battleViewMusicQueue.length) {
                battleViewMusicQueue = currentBattleMusicTrackIds().slice(0);

                for (
                    var index = battleViewMusicQueue.length - 1;
                    index > 0;
                    index -= 1
                ) {
                    var swapIndex = Math.floor(Math.random() * (index + 1));
                    var temporary = battleViewMusicQueue[index];

                    battleViewMusicQueue[index] = battleViewMusicQueue[swapIndex];
                    battleViewMusicQueue[swapIndex] = temporary;
                }

                if (
                    battleViewMusicQueue.length > 1 &&
                    battleViewMusicQueue[0] === battleViewMusicLastTrackId
                ) {
                    var first = battleViewMusicQueue[0];
                    battleViewMusicQueue[0] = battleViewMusicQueue[1];
                    battleViewMusicQueue[1] = first;
                }
            }

            battleViewMusicLastTrackId = battleViewMusicQueue.shift();
            return battleViewMusicLastTrackId;
        }


        function ensureBattleViewMusicPlayer() {
            if (destroyed || !battleViewMusicConfigReady || battleViewMusicPlayer) {
                return;
            }

            if (
                $window.YT &&
                typeof $window.YT.Player === 'function'
            ) {
                createBattleViewMusicPlayer();
                return;
            }

            if (battleViewMusicApiLoading) {
                return;
            }

            battleViewMusicApiLoading = true;

            var document = $window.document;
            var script = document.getElementById('youtube-iframe-api-script');

            if (!script) {
                script = document.createElement('script');
                script.id = 'youtube-iframe-api-script';
                script.src = 'https://www.youtube.com/iframe_api';
                script.async = true;

                (document.head || document.body).appendChild(script);
            }

            var waited = 0;

            battleViewMusicApiPollTimer = $window.setInterval(
                function () {
                    waited += 100;

                    if (
                        $window.YT &&
                        typeof $window.YT.Player === 'function'
                    ) {
                        clearBattleViewMusicApiPoll();
                        battleViewMusicApiLoading = false;
                        createBattleViewMusicPlayer();
                        return;
                    }

                    if (waited >= 15000) {
                        clearBattleViewMusicApiPoll();
                        battleViewMusicApiLoading = false;
                    }
                },
                100
            );
        }


        function clearBattleViewMusicApiPoll() {
            if (!battleViewMusicApiPollTimer) {
                return;
            }

            $window.clearInterval(battleViewMusicApiPollTimer);
            battleViewMusicApiPollTimer = null;
        }


        function createBattleViewMusicPlayer() {
            if (
                destroyed ||
                battleViewMusicPlayer ||
                !$window.YT ||
                typeof $window.YT.Player !== 'function' ||
                !$window.document.getElementById('battle-online-view-music-player')
            ) {
                return;
            }

            try {
                battleViewMusicPlayer = new $window.YT.Player(
                    'battle-online-view-music-player',
                    {
                        height: '200',
                        width: '200',
                        videoId: battleViewMusicLastTrackId || nextBattleViewMusicTrackId(),
                        playerVars: {
                            autoplay: 0,
                            controls: 0,
                            disablekb: 1,
                            fs: 0,
                            playsinline: 1,
                            rel: 0
                        },
                        events: {
                            onReady: function (event) {
                                battleViewMusicPlayerReady = true;

                                try {
                                    event.target.setVolume(vm.musicVolume);
                                    event.target.unMute();
                                    if (battleViewMusicLastTrackId && event.target.getVideoData().video_id !== battleViewMusicLastTrackId) {
                                        event.target.cueVideoById(battleViewMusicLastTrackId);
                                    }
                                } catch (ignoreVolumeError) {
                                    // Trình duyệt sẽ dùng âm lượng hiện tại.
                                }

                                if (
                                    shouldPlayBattleViewMusic() ||
                                    battleViewMusicWaitingForMatch
                                ) {
                                    playBattleViewMusic();
                                }
                            },
                            onStateChange: function (event) {
                                if (!destroyed && !demonDangerMusicActive && !lightningMusicActive) {
                                    $scope.$evalAsync(function () {
                                        if (!demonDangerMusicActive && !lightningMusicActive) { vm.musicPlaying = event.data === $window.YT.PlayerState.PLAYING; }
                                    });
                                }
                                if (
                                    $window.YT &&
                                    event.data === $window.YT.PlayerState.PLAYING
                                ) {
                                    battleViewMusicLoadFailures = 0;
                                }

                                if (
                                    $window.YT &&
                                    event.data === $window.YT.PlayerState.ENDED &&
                                    !demonDangerMusicActive && !lightningMusicActive &&
                                    !vm.musicPausedByUser &&
                                    (
                                        shouldPlayBattleViewMusic() ||
                                        battleViewMusicWaitingForMatch
                                    )
                                ) {
                                    if (vm.musicRepeatMode === 'ONE' && battleViewMusicLastTrackId) {
                                        selectMusicTrack({videoId: battleViewMusicLastTrackId});
                                    } else {
                                        loadNextBattleViewMusicTrack();
                                    }
                                }
                            },
                            onError: function () {
                                battleViewMusicLoadFailures += 1;

                                if (
                                    battleViewMusicLoadFailures <
                                        currentBattleMusicTrackIds().length &&
                                    !demonDangerMusicActive && !lightningMusicActive &&
                                    !vm.musicPausedByUser &&
                                    (
                                        shouldPlayBattleViewMusic() ||
                                        battleViewMusicWaitingForMatch
                                    )
                                ) {
                                    loadNextBattleViewMusicTrack();
                                }
                            }
                        }
                    }
                );
            } catch (ignorePlayerError) {
                battleViewMusicPlayer = null;
                battleViewMusicPlayerReady = false;
            }
        }


        function loadNextBattleViewMusicTrack() {
            if (
                !battleViewMusicPlayer ||
                !battleViewMusicPlayerReady
            ) {
                return;
            }

            try {
                battleViewMusicPlayer.loadVideoById(
                    nextBattleViewMusicTrackId()
                );
            } catch (ignoreNextTrackError) {
                // Không làm gián đoạn giao diện trận nếu YouTube bị chặn.
            }
        }


        function playBattleViewMusic() {
            if (vm.musicPausedByUser) { return; }
            if (
                !shouldPlayBattleViewMusic() &&
                !battleViewMusicWaitingForMatch
            ) {
                return;
            }

            ensureBattleViewMusicPlayer();

            if (lightningMusicActive) { pauseBattleViewMusic(); playLightningMusic(); return; }
            if (demonDangerMusicActive) {
                pauseBattleViewMusic();
                playDemonDangerMusic();
                return;
            }

            if (
                !battleViewMusicPlayer ||
                !battleViewMusicPlayerReady
            ) {
                return;
            }

            try {
                battleViewMusicPlayer.setVolume(vm.musicVolume);
                battleViewMusicPlayer.unMute();

                if (
                    !$window.YT ||
                    battleViewMusicPlayer.getPlayerState() !==
                        $window.YT.PlayerState.PLAYING
                ) {
                    battleViewMusicPlayer.playVideo();
                }
            } catch (ignorePlayError) {
                // Lần click tiếp theo trên màn hình view sẽ thử phát lại.
            }
        }


        function pauseBattleViewMusic() {
            if (
                !battleViewMusicPlayer ||
                !battleViewMusicPlayerReady
            ) {
                return;
            }

            try {
                battleViewMusicPlayer.pauseVideo();
            } catch (ignorePauseError) {
                // Bỏ qua nếu iframe đã bị trình duyệt thu hồi.
            }
        }


        function stopBattleViewMusic(resetPlaylist) {
            battleViewMusicWaitingForMatch = false;
            vm.musicPlaying = false;
            demonDangerMusicActive = false;
            stopDemonDangerMusic();
            lightningMusicActive = false;
            if (lightningMusicPlayer && lightningMusicReady) {
                try { lightningMusicPlayer.stopVideo(); } catch (ignoreLightningStop) { /* Room is closing. */ }
            }
            lightningMusicFailures = 0;

            if (
                battleViewMusicPlayer &&
                battleViewMusicPlayerReady
            ) {
                try {
                    battleViewMusicPlayer.stopVideo();
                } catch (ignoreStopError) {
                    // Bỏ qua nếu iframe đã bị trình duyệt thu hồi.
                }
            }

            if (resetPlaylist === true) {
                battleViewMusicQueue = [];
                battleViewMusicLoadFailures = 0;
            }
        }


        function syncBattleViewMusic() {
            var lightning = hasGiftLightningMusic();
            if (lightning !== lightningMusicActive) {
                lightningMusicActive = lightning;
                if (lightning) { pauseBattleViewMusic(); } else { pauseLightningMusic(); }
            }
            var danger = hasDemonMusicDanger() && demonDangerMusicTrackIds.length > 0;
            if (danger !== demonDangerMusicActive) {
                demonDangerMusicActive = danger;
                demonDangerMusicLoadFailures = 0;
                if (danger) {
                    pauseBattleViewMusic();
                } else {
                    stopDemonDangerMusic();
                }
                if (danger && demonDangerMusicPlayer && demonDangerMusicPlayerReady) {
                    try {
                        demonDangerMusicLastTrackId = demonDangerMusicTrackIds[0];
                        demonDangerMusicPlayer.cueVideoById(demonDangerMusicLastTrackId);
                    } catch (ignoreDangerMusicError) { /* Keep the match running. */ }
                }
            }
            if (!shouldPrepareBattleViewMusic()) {
                stopBattleViewMusic(true);
                return;
            }

            ensureBattleViewMusicPlayer();

            if (shouldPlayBattleViewMusic()) {
                battleViewMusicWaitingForMatch = false;
                playBattleViewMusic();
            } else if (!battleViewMusicWaitingForMatch) {
                pauseBattleViewMusic();
                pauseDemonDangerMusic();
                pauseLightningMusic();
            }
        }


        function battleViewMusicGestureHandler() {
            if (finishCelebrationPlaybackPending) {
                playFinishCelebrationSound();
            } else {
                unlockFinishCelebrationAudio();
            }

            if (
                shouldPlayBattleViewMusic() ||
                battleViewMusicWaitingForMatch
            ) {
                playBattleViewMusic();
            }
        }


        function destroyBattleViewMusic() {
            lightningMusicActive = false;
            if (lightningMusicPlayer) { try { lightningMusicPlayer.destroy(); } catch (ignoreLightningDestroy) { /* Route is closing. */ } }
            lightningMusicPlayer = null; lightningMusicReady = false;
            clearBattleViewMusicApiPoll();
            battleViewMusicApiLoading = false;
            battleViewMusicWaitingForMatch = false;
            demonDangerMusicActive = false;
            if (demonDangerMusicPlayer) {
                try { demonDangerMusicPlayer.destroy(); } catch (ignoreDangerDestroyError) { /* Route is closing. */ }
            }
            demonDangerMusicPlayer = null;
            demonDangerMusicPlayerReady = false;

            if (battleViewMusicPlayer) {
                try {
                    battleViewMusicPlayer.destroy();
                } catch (ignoreDestroyError) {
                    // Player có thể đã tự hủy khi đổi route.
                }
            }

            battleViewMusicPlayer = null;
            battleViewMusicPlayerReady = false;
            battleViewMusicQueue = [];
        }


        function loadBattleViewMusicConfig() {
            return battleService.getActiveMusicTracks().then(function (config) {
                vm.lumLuckyAppearance = config && config.lumLuckyAppearance === 'LIGHTNING' ? 'LIGHTNING' : 'PUMPKIN';
                var trackIds = [];
                var dangerTrackIds = [];
                var lightningIds = [];
                var tracks = [];
                angular.forEach((config && config.tracks) || [], function (track) {
                    if (track && track.purpose === 'LUM_LIGHTNING') {
                        if (track.videoId && lightningIds.indexOf(track.videoId) < 0) { lightningIds.push(track.videoId); }
                        return;
                    }
                    if (track && track.purpose === 'DEMON_DANGER') {
                        if (track.videoId && dangerTrackIds.indexOf(track.videoId) < 0) { dangerTrackIds.push(track.videoId); }
                        return;
                    }
                    if (track && track.videoId && trackIds.indexOf(track.videoId) < 0) {
                        trackIds.push(track.videoId);
                        tracks.push({videoId: track.videoId, name: track.name || 'Nhạc battle ' + trackIds.length});
                    }
                });
                demonDangerMusicTrackIds = dangerTrackIds;
                lightningMusicTrackIds = lightningIds;
                if (!trackIds.length) { return; }
                battleViewMusicTrackIds = trackIds;
                vm.musicTracks = tracks;
                battleViewMusicQueue = [];
                battleViewMusicLastTrackId = '';
                battleViewMusicLoadFailures = 0;
            }, angular.noop).finally(function () {
                battleViewMusicConfigReady = true;
                if (shouldPrepareBattleViewMusic()) { syncBattleViewMusic(); }
            });
        }


        function getMusicTrackName() {
            if (lightningMusicActive) { return 'Lụm ngay — ' + vm.giftLuckyName(); }
            if (demonDangerMusicActive) { return 'Nhạc Diệt Quỷ Ngu lúc nguy hiểm'; }
            for (var index = 0; index < vm.musicTracks.length; index += 1) {
                if (vm.musicTracks[index].videoId === battleViewMusicLastTrackId) {
                    return vm.musicTracks[index].name;
                }
            }
            return 'Chọn bài nhạc';
        }

        function openMusicModal(event) {
            if (!vm.room || vm.room.status !== 'PLAYING' || !isHost()) { return; }
            musicModalTrigger = event && event.currentTarget;
            vm.musicMenuOpen = true;
            $timeout(function () {
                var closeButton = $window.document.getElementById('battle-online-music-close');
                if (vm.musicMenuOpen && closeButton && closeButton.focus) { closeButton.focus(); }
            }, 0);
        }

        function closeMusicModal() {
            vm.musicMenuOpen = false;
            if (musicModalTrigger && musicModalTrigger.focus) { musicModalTrigger.focus(); }
            musicModalTrigger = null;
        }

        function toggleMusicPlayback() {
            if (vm.musicPlaying) {
                vm.musicPausedByUser = true;
                vm.musicPlaying = false;
                pauseBattleViewMusic();
                pauseDemonDangerMusic();
                pauseLightningMusic();
            } else {
                vm.musicPausedByUser = false;
                playBattleViewMusic();
            }
        }

        function selectMusicTrack(track) {
            if (!track || currentBattleMusicTrackIds().indexOf(track.videoId) < 0) { return; }
            battleViewMusicLastTrackId = track.videoId;
            battleViewMusicQueue = [];
            battleViewMusicLoadFailures = 0;
            ensureBattleViewMusicPlayer();
            if (!battleViewMusicPlayerReady || !battleViewMusicPlayer) { return; }
            try {
                if (vm.musicPausedByUser || demonDangerMusicActive || lightningMusicActive) {
                    battleViewMusicPlayer.cueVideoById(track.videoId);
                } else {
                    battleViewMusicPlayer.loadVideoById(track.videoId);
                    updateMusicVolume();
                }
            } catch (ignoreSelectMusicError) { /* Do not interrupt the match. */ }
        }

        function skipMusicTrack(direction) {
            var ids = currentBattleMusicTrackIds();
            if (!ids.length) { return; }
            var index = ids.indexOf(battleViewMusicLastTrackId);
            index = (index + direction + ids.length) % ids.length;
            selectMusicTrack({videoId: ids[index]});
        }

        function updateMusicVolume() {
            vm.musicVolume = Math.max(0, Math.min(100, Number(vm.musicVolume) || 0));
            try {
                $window.localStorage.setItem('battleHostMusicVolume', String(vm.musicVolume));
            } catch (ignoreMusicStorageError) { /* Storage may be disabled. */ }
            if (battleViewMusicPlayer && battleViewMusicPlayerReady) {
                try { battleViewMusicPlayer.setVolume(vm.musicVolume); }
                catch (ignoreMusicVolumeError) { /* Player may be unavailable. */ }
            }
            if (demonDangerMusicPlayer && demonDangerMusicPlayerReady) {
                try { demonDangerMusicPlayer.setVolume(vm.musicVolume); }
                catch (ignoreDangerVolumeError) { /* Warning player may be unavailable. */ }
            }
            if (lightningMusicPlayer && lightningMusicReady) {
                try { lightningMusicPlayer.setVolume(vm.musicVolume); } catch (ignoreLightningVolume) { /* Audio is optional. */ }
            }
        }


        /*
         * Footer và navbar nằm ngoài template Battle. Gắn trạng thái lên body
         * để CSS có thể ẩn toàn bộ phần phụ khi trận đang PLAYING trên mobile.
         */
        function syncMobilePlayingPageState(forceClear) {
            var body =
                $window.document &&
                $window.document.body;

            if (!body || !body.classList) {
                return;
            }

            var playing =
                forceClear !== true &&
                vm.room &&
                vm.room.status === 'PLAYING';

            if (playing) {
                body.classList.add('battle-online-mobile-playing');
            } else {
                body.classList.remove('battle-online-mobile-playing');
            }
        }


        function getSkillLabel(type) {
            if (type === rottenEggSkill) { return 'NÉM TRỨNG THỐI'; }
            if (type === 'REDISTRIBUTE_SCORE') { return 'CHIA ĐIỂM'; }
            if (type === 'FREEZE') {
                return 'ĐÓNG BĂNG 3 GIÂY';
            }

            if (type === 'INVERT') {
                return 'ĐẢO LỘN 7 GIÂY';
            }

            if (type === 'BREAK_STREAK') {
                return isDemonDefenseMode() ? 'PHÁ STREAK: TRỪ 10' : 'PHÁ STREAK';
            }
            if (type === 'UNFREEZE') { return 'GIẢI BĂNG ĐỒNG ĐỘI'; }

            if (type === 'STEAL_SCORE') {
                return 'CƯỚP 5% ĐIỂM';
            }

            if (type === 'FIRE_UP') {
                return isEscapeDumbDemonMode()
                    ? 'CHÁY LÊN: ĐẨY ' +
                        (isDoubleActionPlayer(getMe()) ? '4' : '2') +
                        ' BƯỚC TRONG 15 GIÂY'
                    : 'CHÁY LÊN x1.2 TRONG 15 GIÂY';
            }

            if (type === 'MONEY_BEG') {
                return 'XIN TÍ TIỀN – ĐOÁN MẬT KHẨU';
            }

            if (type === 'RESET_PASSWORD') {
                return 'ĐẶT LẠI MẬT KHẨU';
            }

            return 'SKILL';
        }


        function getSkillIcon(type) {
            if (type === rottenEggSkill) { return '🥚'; }
            if (type === 'REDISTRIBUTE_SCORE') { return '⚖️'; }
            if (type === 'UNFREEZE') { return '🧊'; }
            if (type === 'FREEZE') {
                return '❄️';
            }

            if (type === 'INVERT') {
                return '🙃';
            }

            if (type === 'BREAK_STREAK') {
                return '💥';
            }

            if (type === 'STEAL_SCORE') {
                return '💰';
            }

            if (type === 'FIRE_UP') {
                return '🔥';
            }

            if (type === 'MONEY_BEG') {
                return '🤑';
            }

            if (type === 'RESET_PASSWORD') {
                return '🔐';
            }

            return '⚡';
        }


        function serverNow() {
            return new Date().getTime() + serverTimeOffset;
        }


        function isMeFrozen() {
            var me = getMe();

            return !!(
                me &&
                Number(me.frozenUntil || 0) > serverNow()
            );
        }


        function getFreezeRemaining() {
            var me = getMe();

            if (!me) {
                return 0;
            }

            return Math.max(
                0,
                Math.ceil(
                    (
                        Number(me.frozenUntil || 0) -
                        serverNow()
                    ) / 1000
                )
            );
        }


        function isMeInverted() {
            var me = getMe();

            return !!(
                me &&
                Number(me.invertedUntil || 0) > serverNow()
            );
        }


        function isPlayerBurning(player) {
            return !!(
                player &&
                Number(player.burningUntil || 0) > serverNow()
            );
        }


        function isMeBurning() {
            return isPlayerBurning(getMe());
        }


        function getBurnRemaining() {
            var me = getMe();

            if (!me) {
                return 0;
            }

            return Math.max(
                0,
                Math.ceil(
                    (
                        Number(me.burningUntil || 0) -
                        serverNow()
                    ) / 1000
                )
            );
        }


        function processSkillEvents(events) {
            var newestId = lastSeenEventId;

            for (var index = events.length - 1; index >= 0; index -= 1) {
                var event = events[index];
                var eventId = Number(event && event.id || 0);

                if (eventId <= lastSeenEventId) {
                    continue;
                }

                newestId = Math.max(newestId, eventId);

                if (event.type === 'REDISTRIBUTE_SCORE') {
                    showRedistributionNotice(event);
                    continue;
                }

                if (
                    event.type !== rottenEggSkill &&
                    event.targetUsername === vm.currentUser.username &&
                    event.actorUsername !== vm.currentUser.username &&
                    (
                        event.type !== 'MONEY_BEG' ||
                        Number(event.amount || 0) > 0
                    )
                ) {
                    vm.personalSkillNotice = {
                        id: eventId,
                        icon: getSkillIcon(event.type),
                        message: buildPersonalSkillMessage(event)
                    };

                    if (event.type === 'UNFREEZE') { clearSkillHitEffect(); }
                    else { showSkillHitEffect(event); }
                }
            }

            lastSeenEventId = newestId;
        }


        function clearRedistributionNotice() {
            if (redistributionNoticeTimer) {
                $timeout.cancel(redistributionNoticeTimer);
                redistributionNoticeTimer = null;
            }
            vm.redistributionNotice = null;
        }

        function showRedistributionNotice(event) {
            if (!vm.room || (vm.room.status !== 'PLAYING' && vm.room.status !== 'FINISHED') ||
                    !event.scoreChanges || !Object.prototype.hasOwnProperty.call(event.scoreChanges, vm.currentUser.username)) { return; }
            var points = Number(event.scoreChanges[vm.currentUser.username]);
            var age = Number(vm.room.serverTime || Date.now()) - Number(event.createdAt);
            if (!points || age > 5000) { return; }

            var loss = points < 0;
            var actor = String(event.actorDisplayName || '').trim() || event.actorUsername || 'Một người chơi';
            clearRedistributionNotice();
            vm.redistributionNotice = {
                loss: loss,
                points: (loss ? '−' : '+') + formatScore(Math.abs(points)),
                message: event.actorUsername === vm.currentUser.username ? 'Bạn (' + actor + ') vừa dùng Chia điểm.' :
                    actor + (loss ? ' vừa cướp điểm của bạn.' : ' vừa tặng điểm cho bạn.')
            };
            redistributionNoticeTimer = $timeout(function () {
                redistributionNoticeTimer = null;
                vm.redistributionNotice = null;
            }, 3000);
        }


        function buildPersonalSkillMessage(event) {
            var actor =
                safeEventName(
                    event.actorDisplayName,
                    event.actorUsername,
                    'Một người chơi'
                );

            if (event.type === 'FREEZE') {
                return actor + ' vừa đóng băng bạn trong 3 giây.';
            }

            if (event.type === 'INVERT') {
                return actor + ' vừa đảo ngược màn hình của bạn trong 7 giây.';
            }

            if (event.type === 'BREAK_STREAK') {
                return actor + (isDemonDefenseMode() ? ' vừa trừ ' + Number(event.amount || 0) + ' streak của bạn.' : ' vừa phá streak của bạn.');
            }
            if (event.type === 'UNFREEZE') { return actor + ' vừa giải băng cho bạn.'; }

            if (event.type === 'MONEY_BEG') {
                return actor + ' vừa đoán đúng mật khẩu và xin được ' +
                    formatScore(event.amount) + ' điểm của bạn.';
            }

            return actor + ' vừa cướp ' +
                formatScore(event.amount) +
                ' điểm của bạn.';
        }


        function dismissPersonalSkillNotice() {
            vm.personalSkillNotice = null;
        }


        function safeEventName(displayName, username, fallback) {
            displayName = String(displayName || '').trim();
            username = String(username || '').trim();

            return displayName &&
                displayName.toLowerCase() !== username.toLowerCase()
                    ? displayName
                    : fallback;
        }


        function getSkillEventMessage(event) {
            event = event || {};

            var actor = safeEventName(
                event.actorDisplayName,
                event.actorUsername,
                'Một người chơi'
            );

            var target = safeEventName(
                event.targetDisplayName,
                event.targetUsername,
                'người chơi khác'
            );

            if (event.type === rottenEggSkill) { return actor + ' vừa ném trứng thối vào ' + target + '.'; }
            if (event.type === 'REDISTRIBUTE_SCORE') {
                return actor + ' vừa chuyển ' + formatScore(event.amount) + ' điểm từ nhóm đầu sang nhóm cuối.';
            }

            if (event.type === 'FREEZE') {
                return actor + ' vừa đóng băng ' + target + ' trong 3 giây.';
            }

            if (event.type === 'INVERT') {
                return actor + ' vừa đảo ngược màn hình của ' + target +
                    ' trong 7 giây.';
            }

            if (event.type === 'BREAK_STREAK') {
                return actor + (isDemonDefenseMode() ? ' vừa trừ ' + Number(event.amount || 0) + ' streak của ' : ' vừa phá streak của ') + target + '.';
            }
            if (event.type === 'UNFREEZE') { return actor + ' vừa giải băng cho ' + target + '.'; }

            if (event.type === 'STEAL_SCORE') {
                return actor + ' vừa cướp ' +
                    formatScore(event.amount) + ' điểm của ' + target + '.';
            }

            if (event.type === 'MONEY_BEG') {
                return Number(event.amount || 0) > 0
                    ? actor + ' đoán đúng mật khẩu và xin được ' +
                        formatScore(event.amount) + ' điểm của ' + target + '.'
                    : actor + ' đoán sai mật khẩu của ' + target +
                        ', không xin được điểm.';
            }

            if (event.type === 'RESET_PASSWORD') {
                return actor + ' vừa dùng skill ĐẶT LẠI MẬT KHẨU.';
            }

            return isEscapeDumbDemonMode()
                ? actor + ' vừa kích hoạt CHÁY LÊN: câu đúng đẩy QUỶ NGU ' +
                    (isDoubleActionPlayer({username: event.actorUsername}) ? 4 : 2) +
                    ' bước trong 15 giây.'
                : actor + ' vừa kích hoạt CHÁY LÊN x1.2 trong 15 giây.';
        }


        function clearSkillHitEffect() {
            if (skillHitEffectTimer) {
                $timeout.cancel(skillHitEffectTimer);
                skillHitEffectTimer = null;
            }

            vm.skillHitEffect = null;
        }


        function showSkillHitEffect(event) {
            clearSkillHitEffect();

            vm.skillHitEffect = {
                id: event.id,
                type: event.type,
                amount: event.amount,
                actorName: safeEventName(
                    event.actorDisplayName,
                    event.actorUsername,
                    'Một người chơi'
                )
            };

            var duration = event.type === 'FREEZE'
                ? Math.max(3200, getFreezeRemaining() * 1000 + 350)
                : 2200;

            skillHitEffectTimer = $timeout(
                function () {
                    vm.skillHitEffect = null;
                    skillHitEffectTimer = null;
                },
                duration
            );
        }


        function getActiveSkillEffectType() {
            return isMeFrozen()
                ? 'FREEZE'
                : vm.skillHitEffect && vm.skillHitEffect.type || '';
        }


        function getActiveSkillEffectIcon() {
            return getSkillIcon(getActiveSkillEffectType());
        }


        function getActiveSkillEffectTitle() {
            var type = getActiveSkillEffectType();

            if (type === 'FREEZE') {
                return 'ĐÓNG BĂNG';
            }

            if (type === 'INVERT') {
                return 'MÀN HÌNH BỊ ĐẢO';
            }

            if (type === 'BREAK_STREAK') {
                return isDemonDefenseMode() ? 'BỊ TRỪ ' + Number(vm.skillHitEffect && vm.skillHitEffect.amount || 0) + ' STREAK' : 'STREAK BỊ PHÁ';
            }

            if (type === 'STEAL_SCORE') {
                return 'BỊ CƯỚP ' + formatScore(
                    vm.skillHitEffect && vm.skillHitEffect.amount
                ) + ' ĐIỂM';
            }

            if (type === 'MONEY_BEG') {
                return 'BỊ XIN 40% ĐIỂM';
            }

            return 'TRÚNG SKILL';
        }


        function getActiveSkillEffectActor() {
            return vm.skillHitEffect && vm.skillHitEffect.actorName
                ? vm.skillHitEffect.actorName + ' vừa dùng skill lên bạn'
                : '';
        }


        function openRankingModal() {
            vm.rankingModalOpen = true;
        }


        function closeRankingModal() {
            vm.rankingModalOpen = false;
        }


        function openSkillActivityModal() {
            vm.skillActivityModalOpen = true;
        }


        function closeSkillActivityModal() {
            vm.skillActivityModalOpen = false;
        }


        function openWrongQuestionsModal() {
            vm.wrongQuestionsModalOpen = true;
        }


        function closeWrongQuestionsModal() {
            vm.wrongQuestionsModalOpen = false;
        }


        function getWrongQuestionMatchKey(room) {
            if (
                !room ||
                !room.code ||
                !room.matchEndsAt ||
                !vm.currentUser.username
            ) {
                return '';
            }

            return [
                'battle-online-wrong-questions',
                room.code,
                vm.currentUser.username,
                room.matchEndsAt
            ].join(':');
        }


        function prepareWrongQuestionHistory(room) {
            var matchKey = getWrongQuestionMatchKey(room);

            if (!matchKey || matchKey === activeWrongQuestionMatchKey) {
                return;
            }

            activeWrongQuestionMatchKey = matchKey;
            vm.wrongQuestions = [];
            vm.skillActivityModalOpen = false;
            vm.wrongQuestionsModalOpen = false;

            try {
                var saved = $window.sessionStorage.getItem(matchKey);
                var parsed = saved ? angular.fromJson(saved) : [];

                if (angular.isArray(parsed)) {
                    vm.wrongQuestions = parsed;
                }
            } catch (e) {
                vm.wrongQuestions = [];
            }
        }


        function saveWrongQuestionHistory() {
            if (!activeWrongQuestionMatchKey) {
                return;
            }

            try {
                $window.sessionStorage.setItem(
                    activeWrongQuestionMatchKey,
                    angular.toJson(vm.wrongQuestions)
                );
            } catch (e) {
                // Vẫn giữ trong RAM nếu trình duyệt chặn sessionStorage.
            }
        }


        function extractCorrectAnswer(source) {
            source = source || {};

            var direct =
                source.correctAnswerText ||
                source.correctAnswer ||
                source.motherTongue ||
                '';

            if (String(direct).trim()) {
                return String(direct).trim();
            }

            var correct = '';

            angular.forEach(
                source.questionAnswers || [],
                function (questionAnswer) {
                    if (correct || !questionAnswer) {
                        return;
                    }

                    if (
                        questionAnswer.correct === true ||
                        questionAnswer.isCorrect === true
                    ) {
                        correct =
                            questionAnswer.correctAnswer ||
                            (
                                questionAnswer.answer &&
                                questionAnswer.answer.answer
                            ) ||
                            questionAnswer.answer ||
                            '';
                    }
                }
            );

            return String(correct || '').trim();
        }


        function storeWrongQuestion(
            question,
            correctAnswer,
            expectedMatchKey
        ) {
            correctAnswer = String(correctAnswer || '').trim();

            if (!question || !correctAnswer) {
                return;
            }

            prepareWrongQuestionHistory(vm.room);

            if (
                expectedMatchKey &&
                expectedMatchKey !== activeWrongQuestionMatchKey
            ) {
                return;
            }

            var questionKey = String(
                question.id != null
                    ? question.id
                    : question.question || ''
            );

            var exists = vm.wrongQuestions.some(
                function (item) {
                    return String(item.questionKey) === questionKey;
                }
            );

            if (exists) {
                return;
            }

            vm.wrongQuestions.unshift({
                questionKey: questionKey,
                question: question.question,
                pronounce: question.pronounce,
                correctAnswer: correctAnswer
            });

            saveWrongQuestionHistory();
        }


        function rememberWrongQuestion(question, answerResult) {
            if (!question) {
                return;
            }

            prepareWrongQuestionHistory(vm.room);

            var matchKey = activeWrongQuestionMatchKey;

            var answerFromResult = extractCorrectAnswer(answerResult);

            var correctKey =
                answerResult &&
                (
                    answerResult.correctOptionKey ||
                    answerResult.correctKey
                );

            if (!answerFromResult && correctKey) {
                angular.forEach(
                    question.answers || [],
                    function (answer) {
                        if (
                            !answerFromResult &&
                            answer &&
                            String(answer.key) === String(correctKey)
                        ) {
                            answerFromResult = answer.text;
                        }
                    }
                );
            }

            if (answerFromResult) {
                storeWrongQuestion(
                    question,
                    answerFromResult,
                    matchKey
                );
                return;
            }

            /*
             * DTO chơi online không công khai đáp án đúng. Chỉ sau khi
             * người chơi trả lời sai mới lấy chi tiết câu để lưu phần ôn lại.
             */
            questionService.getOne(question.id).then(
                function (questionDetail) {
                    storeWrongQuestion(
                        question,
                        extractCorrectAnswer(questionDetail),
                        matchKey
                    );
                },
                angular.noop
            );
        }


        function isWrongAnswerPenaltyActive() {
            return !!(
                vm.room &&
                !vm.room.videoSynchronized &&
                Number(vm.room.wrongAnswerPenaltyUntil || 0) > serverNow()
            );
        }


        function getWrongAnswerPenaltyRemaining() {
            if (!vm.room) {
                return 0;
            }

            return Math.max(
                0,
                Math.ceil(
                    (
                        Number(vm.room.wrongAnswerPenaltyUntil || 0) -
                        serverNow()
                    ) / 1000
                )
            );
        }


        function formatScore(value) {
            value = Number(value || 0);

            if (Math.floor(value) === value) {
                return String(value);
            }

            return value.toFixed(1);
        }


        /* =====================================================
           TIMER
           ===================================================== */

        function playGuessTick() {
            try {
                if (!guessTickAudio) {
                    guessTickAudio = new $window.Audio('music/tick-tock.mp3');
                    guessTickAudio.preload = 'auto';
                    guessTickAudio.volume = 0.35;
                }
                guessTickAudio.currentTime = 0;
                var playResult = guessTickAudio.play();
                if (playResult && angular.isFunction(playResult.catch)) {
                    playResult.catch(angular.noop);
                }
            } catch (ignoreGuessTickError) {
                /* Trình duyệt có thể chặn audio trước tương tác đầu tiên. */
            }
        }

        function updateCountdown() {
            if (vm.sessionLoginRequired) { return; }
            syncDragonBallCollection();
            syncDragonBallCelebration();
            syncRottenEggModal();
            expirePasswordGuessView();
            if (lightningMusicActive !== hasGiftLightningMusic()) { syncBattleViewMusic(); }
            updateDemonDefenseView();
            vm.finishedRoomRemainingLabel = '';
            if (vm.room && vm.room.status === 'FINISHED' && vm.room.finishedExpiresAt) {
                var remaining = Math.max(0, Math.ceil(
                    (Number(vm.room.finishedExpiresAt) - new Date().getTime() - serverTimeOffset) / 1000
                ));
                vm.finishedRoomRemainingLabel = Math.floor(remaining / 60) + ':' +
                    ('0' + (remaining % 60)).slice(-2);
            }
            if (
                !vm.room ||
                vm.room.status !==
                    'PLAYING'
            ) {
                vm.countdown = 0;
                wrongAnswerPenaltyWasActive = false;
                return;
            }

            var serverNow =
                new Date().getTime() +
                serverTimeOffset;

            var endAt =
                vm.room.giftOpening === true
                    ? Number(vm.room.giftOpeningEndsAt || vm.room.matchEndsAt || 0)
                    : vm.room.questionTimerPaused === true
                    ? serverNow + Number(vm.room.questionTimerRemainingMillis || 0)
                    : isCountdownMode() && !vm.room.videoSynchronized
                    ? Number(
                        vm.room.matchEndsAt ||
                        0
                    )
                    : Number(
                        vm.room.questionEndsAt ||
                        0
                    );

            if (!endAt) {
                vm.countdown = 0;
                return;
            }

            vm.countdown =
                Math.max(
                    0,
                    Math.ceil(
                        (
                            endAt -
                            serverNow
                        ) /
                        1000
                    )
                );

            if (isGuessWordMode() && vm.room.guessPhase === 'QUESTION' &&
                vm.countdown > 0 &&
                vm.countdown !== lastGuessTickSecond) {
                lastGuessTickSecond = vm.countdown;
                playGuessTick();
            }

            if (
                vm.countdown <= 0
            ) {
                /*
                 * Học sinh đã gõ nhưng quên bấm gửi vẫn được tính. Request
                 * tự nộp được server dành một khoảng đệm ngắn để tránh rớt
                 * câu trả lời đúng lúc đồng hồ vừa chuyển về 0.
                 */
                autoSubmitAnswerAtTimeout();
                vm.answerLocked =
                    true;
            }

            var wrongPenaltyActive =
                isWrongAnswerPenaltyActive();

            if (
                wrongAnswerPenaltyWasActive &&
                !wrongPenaltyActive &&
                vm.room.currentQuestion &&
                !isSpectator()
            ) {
                sayCurrentQuestion(true);
            }

            wrongAnswerPenaltyWasActive =
                wrongPenaltyActive;
        }


        function getPreloadPercent() {
            if (
                !vm.room ||
                !vm.room.totalLessonWords ||
                vm.room.totalLessonWords <= 0
            ) {
                return 8;
            }

            var percent =
                (
                    Number(
                        vm.room.loadedQuestionCount ||
                        0
                    ) /
                    Number(
                        vm.room.totalLessonWords
                    )
                ) * 100;

            return Math.max(
                0,
                Math.min(
                    100,
                    percent
                )
            );
        }


        function formatTime(seconds) {
            seconds =
                Math.max(
                    0,
                    parseInt(
                        seconds,
                        10
                    ) || 0
                );

            var minutes =
                Math.floor(
                    seconds / 60
                );

            var rest =
                seconds % 60;

            return (
                minutes +
                ':' +
                (
                    rest < 10
                        ? '0'
                        : ''
                ) +
                rest
            );
        }


        /* =====================================================
           SPEECH / COPY
           ===================================================== */

        function clampGuessVoiceVolume(value) {
            value = parseInt(value, 10);
            return isNaN(value) ? 100 : Math.max(40, Math.min(100, value));
        }

        function readGuessVoiceVolume() {
            try {
                return clampGuessVoiceVolume(
                    $window.localStorage.getItem(GUESS_VOICE_VOLUME_KEY)
                );
            } catch (ignoreStorageError) {
                return 100;
            }
        }

        function updateGuessVoiceVolume() {
            vm.guessVoiceVolume = clampGuessVoiceVolume(vm.guessVoiceVolume);
            try {
                $window.localStorage.setItem(
                    GUESS_VOICE_VOLUME_KEY,
                    String(vm.guessVoiceVolume)
                );
            } catch (ignoreStorageError) {
                // Chế độ riêng tư có thể chặn localStorage.
            }
        }

        function speakGuessText(word) {
            word = String(word || '').trim();
            if (!word || !$window.EnglishSpeech) {
                return;
            }

            if (guessTickAudio) {
                guessTickAudio.pause();
                guessTickAudio.currentTime = 0;
            }

            $window.EnglishSpeech.speak(word, {
                lang: 'en-US',
                rate: 0.88,
                pitch: 1,
                volume: clampGuessVoiceVolume(vm.guessVoiceVolume) / 100
            });
        }

        function previewGuessVoice() {
            updateGuessVoiceVolume();
            speakGuessText('example');
        }

        function speakRevealedGuessAnswer(room) {
            var word = String(room && room.lastGuessWord || '').trim();
            var revealKey = [
                room && room.code || '',
                room && room.lastGuessSequence || '',
                word
            ].join(':');

            if (!word || revealKey === lastSpokenGuessRevealKey ||
                !$window.EnglishSpeech) {
                return;
            }

            lastSpokenGuessRevealKey = revealKey;
            if (!vm.autoReadEnabled) { return; }

            try {
                speakGuessText(word);
            } catch (e) {
                // Speech không được ảnh hưởng game.
            }
        }

        function sayCurrentQuestion(automatic) {
            if (automatic === true && !vm.autoReadEnabled) { return; }
            if (vm.room && vm.room.videoSynchronized && vm.room.videoPhase !== 'ANSWERING') { return; }
            if (
                !vm.room ||
                !vm.room.currentQuestion ||
                !vm.room.currentQuestion
                    .question ||
                !$window.EnglishSpeech
            ) {
                return;
            }

            try {
                $window.EnglishSpeech.speak(
                    vm.room.currentQuestion.question,
                    {lang: 'en-US', rate: 0.95}
                );
            } catch (e) {
                // Speech không được ảnh hưởng game.
            }
        }


        function getRoomLink() {
            if (!vm.room) {
                return '';
            }

            return (
                $window.location.origin +
                '/battle-quiz-online/' +
                vm.room.code
            );
        }


        function copyRoomLink() {
            var link = getRoomLink();

            if (!link) {
                return;
            }

            if (
                $window.navigator &&
                $window.navigator.clipboard &&
                angular.isFunction(
                    $window.navigator
                        .clipboard
                        .writeText
                )
            ) {
                $window.navigator
                    .clipboard
                    .writeText(link)
                    .then(
                        function () {
                            toastr.success(
                                'Đã copy link phòng.'
                            );
                        }
                    );

                return;
            }

            var temp =
                $window.document
                    .createElement(
                        'textarea'
                    );

            temp.value =
                link;

            $window.document.body
                .appendChild(
                    temp
                );

            temp.select();

            try {
                $window.document
                    .execCommand(
                        'copy'
                    );

                toastr.success(
                    'Đã copy link phòng.'
                );
            } catch (e) {
                toastr.info(
                    link
                );
            }

            $window.document.body
                .removeChild(
                    temp
                );
        }


        function openQrModal() {
            vm.roomLink = getRoomLink();

            if (!vm.roomLink) {
                return;
            }

            /*
             * QR luôn lấy origin hiện tại, vì vậy đổi giữa các domain
             * triển khai không cần sửa code hay cấu hình cố định.
             */
            vm.qrImageUrl =
                'https://api.qrserver.com/v1/create-qr-code/' +
                '?size=1000x1000&margin=20&format=png&data=' +
                encodeURIComponent(vm.roomLink);

            vm.qrModalOpen = true;
        }


        function closeQrModal() {
            vm.qrModalOpen = false;
        }


        function openScannerModal() {
            vm.cameraStarting = false;
            vm.cameraError = '';
            vm.cameraActive = false;
            vm.cameraAwaitingPermission = true;
            resetCameraZoomState();
            vm.scannerModalOpen = true;
            qrScanHandled = false;
        }


        function closeScannerModal() {
            vm.scannerModalOpen = false;
            vm.cameraStarting = false;
            vm.cameraActive = false;
            vm.cameraAwaitingPermission = true;
            stopQrScanner();
        }


        /*
         * iOS Safari chỉ hiện hộp xin quyền camera ổn định khi
         * getUserMedia được gọi trực tiếp từ thao tác chạm của người dùng.
         * Vì vậy không tự mở camera bằng $timeout sau khi mở modal nữa.
         */
        function requestCameraAccess() {
            if (
                vm.cameraStarting ||
                vm.cameraActive ||
                !vm.scannerModalOpen
            ) {
                return;
            }

            if (
                !$window.navigator ||
                !$window.navigator.mediaDevices ||
                !$window.navigator.mediaDevices.getUserMedia
            ) {
                vm.cameraError = getCameraErrorMessage({
                    name: 'NotSupportedError'
                });
                return;
            }

            /*
             * Không gọi getUserMedia để "thử quyền" trước nữa.
             * html5-qrcode phải nhận chính luồng camera đầu tiên;
             * iOS dễ lỗi khi camera bị mở -> đóng -> mở lại liên tiếp.
             */
            if (!$window.Html5Qrcode) {
                vm.cameraStarting = true;
                vm.cameraError = '';

                loadQrScannerLibrary()
                    .then(
                        function () {
                            $scope.$evalAsync(
                                function () {
                                    vm.cameraStarting = false;
                                    vm.cameraAwaitingPermission = true;
                                    vm.cameraError =
                                        'Đã tải xong bộ quét. Chạm BẬT CAMERA một lần nữa.';
                                }
                            );
                        }
                    )
                    .catch(
                        function () {
                            $scope.$evalAsync(
                                function () {
                                    vm.cameraStarting = false;
                                    vm.cameraAwaitingPermission = true;
                                    vm.cameraError =
                                        'Không tải được bộ quét QR. Hãy tải lại trang rồi thử lại.';
                                }
                            );
                        }
                    );

                return;
            }

            vm.cameraStarting = true;
            vm.cameraActive = false;
            vm.cameraAwaitingPermission = false;
            vm.cameraError = '';

            /*
             * Gọi scanner.start ngay trong lần chạm này để Safari
             * hiện hộp xin quyền và giữ nguyên cùng một camera stream.
             */
            startQrScanner();
        }


        function getCameraErrorMessage(error) {
            var errorName =
                error && error.name
                    ? String(error.name)
                    : '';

            var errorText =
                String(
                    error && (error.message || error)
                        ? (error.message || error)
                        : ''
                ).toLowerCase();

            if (
                errorName === 'NotAllowedError' ||
                errorName === 'PermissionDeniedError' ||
                errorName === 'SecurityError' ||
                errorText.indexOf('notallowed') >= 0 ||
                errorText.indexOf('permission denied') >= 0 ||
                errorText.indexOf('permission dismissed') >= 0
            ) {
                return (
                    'Safari đang chặn quyền camera. Nhấn biểu tượng bên trái ' +
                    'thanh địa chỉ → Cài đặt trang web → Camera → Cho phép, ' +
                    'sau đó tải lại trang. Nếu vẫn bị chặn, vào Cài đặt ' +
                    'iPhone → Ứng dụng → Safari → Camera → Hỏi.'
                );
            }

            if (
                errorName === 'NotFoundError' ||
                errorName === 'DevicesNotFoundError' ||
                errorText.indexOf('notfound') >= 0 ||
                errorText.indexOf('no camera') >= 0
            ) {
                return 'Không tìm thấy camera trên thiết bị này.';
            }

            if (
                errorName === 'NotReadableError' ||
                errorName === 'TrackStartError' ||
                errorName === 'AbortError' ||
                errorText.indexOf('notreadable') >= 0 ||
                errorText.indexOf('could not start video') >= 0
            ) {
                return (
                    'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng ' +
                    'camera/video rồi thử lại.'
                );
            }

            if (errorName === 'NotSupportedError') {
                return (
                    'Trình duyệt không hỗ trợ camera. Hãy mở trang bằng HTTPS ' +
                    'trong Safari hoặc Chrome mới nhất.'
                );
            }

            return (
                'Không mở được camera. Hãy kiểm tra HTTPS, quyền camera ' +
                'và thử lại.'
            );
        }


        function loadQrScannerLibrary() {
            if ($window.Html5Qrcode) {
                return $window.Promise.resolve();
            }

            return new $window.Promise(
                function (resolve, reject) {
                    var scriptId =
                        'battle-online-html5-qrcode';

                    var existing =
                        $window.document.getElementById(scriptId);

                    if (existing) {
                        if (
                            existing.getAttribute('data-load-failed') === 'true' ||
                            existing.getAttribute('data-loaded') === 'true'
                        ) {
                            existing.parentNode.removeChild(existing);
                            existing = null;
                        }
                    }

                    if (existing) {
                        existing.addEventListener('load', resolve, {once: true});
                        existing.addEventListener('error', reject, {once: true});
                        return;
                    }

                    var script =
                        $window.document.createElement('script');

                    script.id = scriptId;
                    script.async = true;
                    script.src =
                        'https://unpkg.com/html5-qrcode@2.3.8/' +
                        'html5-qrcode.min.js';

                    script.onload = function () {
                        script.setAttribute('data-loaded', 'true');
                        resolve();
                    };

                    script.onerror = function (error) {
                        script.setAttribute('data-load-failed', 'true');
                        reject(error);
                    };

                    $window.document.head.appendChild(script);
                }
            );
        }


        function startQrScanner() {
            if (
                !vm.scannerModalOpen ||
                destroyed
            ) {
                return;
            }

            if (
                !$window.navigator ||
                !$window.navigator.mediaDevices ||
                !$window.navigator.mediaDevices.getUserMedia
            ) {
                vm.cameraStarting = false;
                vm.cameraActive = false;
                vm.cameraAwaitingPermission = true;
                vm.cameraError =
                    getCameraErrorMessage({
                        name: 'NotSupportedError'
                    });
                return;
            }

            var scanner;

            try {
                scanner = new $window.Html5Qrcode(
                    'battle-online-qr-reader',
                    {
                        experimentalFeatures: {
                            useBarCodeDetectorIfSupported: true
                        }
                    },
                    false
                );
            } catch (createError) {
                vm.cameraStarting = false;
                vm.cameraActive = false;
                vm.cameraAwaitingPermission = true;
                vm.cameraError =
                    getCameraErrorMessage(createError);
                return;
            }

            qrScanner = scanner;

            /*
             * Phiên bản html5-qrcode đang dùng chỉ chấp nhận đúng 1 key
             * trong cameraIdOrConfig. Vì vậy phải truyền chính xác
             * {facingMode: 'environment'}; thêm width/height ở đây sẽ
             * làm thư viện từ chối trước khi camera được mở.
             */
            startQrScannerCamera(scanner)
                .then(
                    function () {
                        if (
                            !vm.scannerModalOpen ||
                            destroyed ||
                            qrScanner !== scanner
                        ) {
                            return scanner.stop()
                                .catch(angular.noop)
                                .then(
                                    function () {
                                        try {
                                            scanner.clear();
                                        } catch (e) {
                                            // Ignore cleanup.
                                        }
                                    }
                                );
                        }

                        qrScannerRunning = true;
                        configureRunningCamera(scanner);

                        $scope.$evalAsync(
                            function () {
                                vm.cameraStarting = false;
                                vm.cameraActive = true;
                                vm.cameraAwaitingPermission = false;
                            }
                        );
                    }
                )
                .catch(
                    function (error) {
                        qrScannerRunning = false;

                        if (qrScanner === scanner) {
                            qrScanner = null;
                        }

                        try {
                            scanner.clear();
                        } catch (e) {
                            // Ignore cleanup after a failed start.
                        }

                        if (
                            $window.console &&
                            angular.isFunction(
                                $window.console.error
                            )
                        ) {
                            $window.console.error(
                                '[Battle Online QR] Camera start failed:',
                                error
                            );
                        }

                        if (
                            destroyed ||
                            !vm.scannerModalOpen
                        ) {
                            return;
                        }

                        $scope.$evalAsync(
                            function () {
                                vm.cameraStarting = false;
                                vm.cameraActive = false;
                                vm.cameraAwaitingPermission = true;
                                vm.cameraError =
                                    getCameraErrorMessage(error);
                            }
                        );
                    }
                );
        }


        function startQrScannerCamera(scanner) {
            return scanner.start(
                {
                    facingMode: 'environment'
                },
                {
                    fps: 12,
                    qrbox: function (width, height) {
                        var available = Math.max(
                            180,
                            Math.min(width, height) - 24
                        );

                        var size = Math.min(
                            520,
                            Math.floor(available * 0.86)
                        );

                        return {
                            width: size,
                            height: size
                        };
                    }
                },
                handleScannedRoom,
                angular.noop
            );
        }


        function stopQrScanner() {
            var scanner = qrScanner;

            qrScanner = null;
            cancelCameraZoomApply();
            resetCameraZoomState();
            vm.cameraActive = false;

            if (!scanner) {
                qrScannerRunning = false;
                return $window.Promise.resolve();
            }

            var stopped = qrScannerRunning
                ? scanner.stop()
                : $window.Promise.resolve();

            qrScannerRunning = false;

            return stopped
                .catch(angular.noop)
                .then(
                    function () {
                        try {
                            scanner.clear();
                        } catch (e) {
                            // Ignore cleanup.
                        }
                    }
                );
        }


        function configureRunningCamera(scanner) {
            if (
                !scanner ||
                !angular.isFunction(
                    scanner.getRunningTrackCapabilities
                )
            ) {
                return;
            }

            var capabilities;
            var settings = {};

            try {
                capabilities =
                    scanner.getRunningTrackCapabilities() || {};

                if (
                    angular.isFunction(
                        scanner.getRunningTrackSettings
                    )
                ) {
                    settings =
                        scanner.getRunningTrackSettings() || {};
                }
            } catch (e) {
                return;
            }

            /*
             * Camera đã mở thành công rồi mới xin tăng chất lượng.
             * Constraint nào Safari không hỗ trợ sẽ bị bỏ qua mà không
             * làm tắt luồng quét đang chạy.
             */
            var qualityConstraints = {};
            var advancedConstraints = {};

            if (
                capabilities.width &&
                isFinite(capabilities.width.max)
            ) {
                qualityConstraints.width = {
                    ideal: Math.min(
                        1920,
                        capabilities.width.max
                    )
                };
            }

            if (
                capabilities.height &&
                isFinite(capabilities.height.max)
            ) {
                qualityConstraints.height = {
                    ideal: Math.min(
                        1080,
                        capabilities.height.max
                    )
                };
            }

            if (
                angular.isArray(capabilities.focusMode) &&
                capabilities.focusMode.indexOf('continuous') >= 0
            ) {
                advancedConstraints.focusMode = 'continuous';
            }

            var zoomSupported = (
                capabilities.zoom &&
                isFinite(capabilities.zoom.min) &&
                isFinite(capabilities.zoom.max) &&
                capabilities.zoom.max > capabilities.zoom.min
            );

            var initialZoom = 1;

            if (zoomSupported) {
                initialZoom = Math.min(
                    capabilities.zoom.max,
                    Math.max(
                        capabilities.zoom.min,
                        Math.max(
                            Number(settings.zoom) ||
                                capabilities.zoom.min,
                            1.5
                        )
                    )
                );

                advancedConstraints.zoom = initialZoom;

                $scope.$evalAsync(
                    function () {
                        vm.cameraZoomSupported = true;
                        vm.cameraZoomMin = capabilities.zoom.min;
                        vm.cameraZoomMax = capabilities.zoom.max;
                        vm.cameraZoomStep =
                            capabilities.zoom.step || 0.1;
                        vm.cameraZoom = initialZoom;
                    }
                );
            }

            if (Object.keys(advancedConstraints).length > 0) {
                qualityConstraints.advanced = [
                    advancedConstraints
                ];
            }

            if (
                Object.keys(qualityConstraints).length > 0 &&
                angular.isFunction(
                    scanner.applyVideoConstraints
                )
            ) {
                scanner.applyVideoConstraints(
                    qualityConstraints
                ).catch(
                    function (error) {
                        if (
                            $window.console &&
                            angular.isFunction(
                                $window.console.info
                            )
                        ) {
                            $window.console.info(
                                '[Battle Online QR] Giữ chất lượng camera mặc định:',
                                error
                            );
                        }
                    }
                );
            }
        }


        function applyCameraZoom() {
            if (
                !vm.cameraZoomSupported ||
                !qrScanner ||
                !qrScannerRunning ||
                !angular.isFunction(
                    qrScanner.applyVideoConstraints
                )
            ) {
                return;
            }

            cancelCameraZoomApply();

            qrZoomApplyTimer = $timeout(
                function () {
                    qrZoomApplyTimer = null;

                    if (
                        !qrScanner ||
                        !qrScannerRunning
                    ) {
                        return;
                    }

                    var zoom = Math.min(
                        vm.cameraZoomMax,
                        Math.max(
                            vm.cameraZoomMin,
                            Number(vm.cameraZoom) ||
                                vm.cameraZoomMin
                        )
                    );

                    vm.cameraZoom = zoom;

                    qrScanner.applyVideoConstraints({
                        advanced: [{
                            zoom: zoom
                        }]
                    }).catch(angular.noop);
                },
                80,
                false
            );
        }


        function cancelCameraZoomApply() {
            if (qrZoomApplyTimer) {
                $timeout.cancel(qrZoomApplyTimer);
                qrZoomApplyTimer = null;
            }
        }


        function resetCameraZoomState() {
            vm.cameraZoomSupported = false;
            vm.cameraZoom = 1;
            vm.cameraZoomMin = 1;
            vm.cameraZoomMax = 1;
            vm.cameraZoomStep = 0.1;
        }


        function parseScannedRoom(value) {
            value = String(value || '').trim();

            if (!value) {
                return null;
            }

            if (/^[A-Z0-9]{4,12}$/i.test(value)) {
                value =
                    $window.location.origin +
                    '/battle-quiz-online/' +
                    value;
            }

            try {
                var parsed = new $window.URL(
                    value,
                    $window.location.origin
                );

                if (
                    parsed.protocol !== 'https:' &&
                    parsed.protocol !== 'http:'
                ) {
                    return null;
                }

                var matched = parsed.pathname.match(
                    /^\/battle-quiz-online\/([A-Z0-9]{4,12})\/?$/i
                );

                if (!matched) {
                    return null;
                }

                var code = normalizeRoomCode(matched[1]);

                return {
                    code: code,
                    link:
                        parsed.origin +
                        '/battle-quiz-online/' +
                        code
                };
            } catch (e) {
                return null;
            }
        }


        function handleScannedRoom(decodedText) {
            if (qrScanHandled) {
                return;
            }

            var scanned = parseScannedRoom(decodedText);

            if (!scanned) {
                qrScanHandled = true;

                stopQrScanner().then(
                    function () {
                        if (destroyed) {
                            return;
                        }

                        $scope.$evalAsync(
                            function () {
                                vm.scannerModalOpen = false;
                                toastr.warning(
                                    'Mã QR này không phải link phòng Battle Online.'
                                );
                            }
                        );
                    }
                );

                return;
            }

            qrScanHandled = true;

            stopQrScanner().then(
                function () {
                    /*
                     * QR phòng hợp lệ được mở ngay, không hỏi xác nhận.
                     * Nếu chưa đăng nhập, application.js sẽ giữ mã phòng,
                     * đưa tới login rồi tự quay lại JOIN đúng phòng này.
                     */
                    $window.location.assign(scanned.link);
                }
            );
        }


        function getPlayerClass(player) {
            if (!player) {
                return {};
            }

            return {
                'is-rank-1': player.rank === 1,
                'is-rank-2': player.rank === 2,
                'is-rank-3': player.rank === 3,
                'is-player-burning': isPlayerBurning(player),
                'is-player-shielded': vm.giftSkillImmunitySeconds(player) > 0,
                'is-player-frozen':
                    Number(player.frozenUntil || 0) > serverNow(),
                'is-double-action-player': isDoubleActionPlayer(player),
                'is-kickable': canKickPlayer(player),
                'is-spectator': player.spectator === true
            };
        }


        function showRequestError(error) {
            if (vm.sessionLoginRequired || (error && (error.status === 401 || error.sessionChanged))) { return; }
            var message =
                error &&
                error.data &&
                error.data.message
                    ? error.data.message
                    : 'Không thể thực hiện thao tác.';

            toastr.error(
                message,
                'BATTLE ONLINE'
            );
        }


        /* =====================================================
           KEYBOARD
           ===================================================== */

        function keydownHandler(event) {
            if (vm.sessionLoginRequired) { return; }
            if (vm.isDragonBallCelebrationActive()) {
                event.preventDefault();
                if (event.stopPropagation) { event.stopPropagation(); }
                return;
            }
            if (vm.teamManagerOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) { event.preventDefault(); $scope.$evalAsync(vm.kickConfirmModalOpen ? closeKickConfirm : closeTeamManager); }
                else if (event.key === 'Tab' || event.keyCode === 9) {
                    var teamModal = $window.document.getElementById(vm.kickConfirmModalOpen ? 'battle-team-manager-kick' : 'battle-team-manager');
                    var teamControls = teamModal && teamModal.querySelectorAll('button:not([disabled]),select:not([disabled]),[tabindex="0"]');
                    if (teamControls && teamControls.length && (!teamModal.contains($window.document.activeElement) ||
                            (event.shiftKey && $window.document.activeElement === teamControls[0]) ||
                            (!event.shiftKey && $window.document.activeElement === teamControls[teamControls.length - 1]))) {
                        event.preventDefault(); (event.shiftKey ? teamControls[teamControls.length - 1] : teamControls[0]).focus();
                    }
                }
                return;
            }
            if (vm.exercisePickerOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) { event.preventDefault(); $scope.$evalAsync(vm.closeExercisePicker); }
                if (event.key === 'Tab' || event.keyCode === 9) {
                    var picker = $window.document.getElementById('battle-exercise-folder-modal');
                    var controls = picker && picker.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]');
                    if (controls && controls.length && (!picker.contains($window.document.activeElement) ||
                            (event.shiftKey && $window.document.activeElement === controls[0]) ||
                            (!event.shiftKey && $window.document.activeElement === controls[controls.length - 1]))) {
                        event.preventDefault(); (event.shiftKey ? controls[controls.length - 1] : controls[0]).focus();
                    }
                }
                return;
            }
            if ((vm.hostVideoQuestionModalOpen || vm.hostVideoQuestionListOpen || vm.hostVideoReplayConfirmOpen || vm.hostVideoAnswersOpen) && !vm.giftModalOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) {
                    event.preventDefault(); $scope.$evalAsync(vm.hostVideoAnswersOpen ? vm.closeHostVideoAnswers : vm.hostVideoReplayConfirmOpen ? function () { vm.confirmHostVideoReplay(false); } : vm.hostVideoQuestionModalOpen ? vm.closeHostVideoQuestionModal : vm.closeHostVideoQuestionList); return;
                }
                if (event.key === 'Tab' || event.keyCode === 9) {
                    var questionModal = $window.document.getElementById(vm.hostVideoAnswersOpen ? 'battle-host-video-answers-modal' : vm.hostVideoReplayConfirmOpen ? 'battle-host-video-replay-confirm' : vm.hostVideoQuestionModalOpen ? 'battle-host-video-question-modal' : 'battle-host-video-question-list');
                    var questionControls = questionModal && questionModal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary');
                    if (questionControls && questionControls.length) {
                        var firstQuestionControl = questionControls[0], lastQuestionControl = questionControls[questionControls.length - 1];
                        var activeQuestionControl = $window.document.activeElement;
                        if (!questionModal.contains(activeQuestionControl) || activeQuestionControl === questionModal ||
                                (event.shiftKey && activeQuestionControl === firstQuestionControl) ||
                                (!event.shiftKey && activeQuestionControl === lastQuestionControl)) {
                            event.preventDefault(); (event.shiftKey ? lastQuestionControl : firstQuestionControl).focus();
                        }
                    }
                    return;
                }
                if (vm.hostVideoQuestionListOpen || vm.hostVideoReplayConfirmOpen || vm.hostVideoAnswersOpen) { return; }
            }
            if (vm.giftModalOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) {
                    event.preventDefault(); $scope.$evalAsync(function () { vm.closeGiftModal(); });
                } else if (event.key === 'Tab' || event.keyCode === 9) {
                    var giftModal = $window.document.getElementById('battle-gift-modal');
                    var giftControls = giftModal && giftModal.querySelectorAll && giftModal.querySelectorAll('button:not([disabled])');
                    if (giftControls && giftControls.length) {
                        var firstGiftControl = giftControls[0], lastGiftControl = giftControls[giftControls.length - 1];
                        var activeGiftControl = $window.document.activeElement;
                        if (event.shiftKey && (activeGiftControl === firstGiftControl || !giftModal.contains(activeGiftControl))) {
                            event.preventDefault(); lastGiftControl.focus();
                        } else if (!event.shiftKey && (activeGiftControl === lastGiftControl || !giftModal.contains(activeGiftControl))) {
                            event.preventDefault(); firstGiftControl.focus();
                        }
                    } else {
                        event.preventDefault();
                        if (giftModal && giftModal.focus) { giftModal.focus(); }
                    }
                }
                return;
            }
            if (vm.rottenEggModalOpen || (vm.redistributionPick && vm.skillTargetModalOpen)) {
                if (event.key === 'Tab' || event.keyCode === 9) {
                    var targetModal = $window.document.getElementById('battle-target-skill-modal');
                    var targets = targetModal && targetModal.querySelectorAll('button:not([disabled]),select:not([disabled])');
                    var activeTarget = $window.document.activeElement;
                    if (!targets || !targets.length) { event.preventDefault(); }
                    else if (!targetModal.contains(activeTarget) || activeTarget === targetModal ||
                            activeTarget === (event.shiftKey ? targets[0] : targets[targets.length - 1])) {
                        event.preventDefault();
                        (event.shiftKey ? targets[targets.length - 1] : targets[0]).focus();
                    }
                }
                return;
            }
            if (vm.demonBagModalOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) {
                    event.preventDefault();
                    $scope.$evalAsync(vm.closeDemonBagModal);
                } else if (event.key === 'Tab' || event.keyCode === 9) {
                    var bagModal = $window.document.getElementById('battle-demon-bag-modal');
                    var bagControls = bagModal && bagModal.querySelectorAll('button:not([disabled])');
                    var activeControl = $window.document.activeElement;
                    if (!bagControls || !bagControls.length) {
                        event.preventDefault();
                    } else {
                        var first = bagControls[0], last = bagControls[bagControls.length - 1];
                        if (activeControl === bagModal || !bagModal.contains(activeControl) ||
                                activeControl === (event.shiftKey ? first : last)) {
                            event.preventDefault();
                            (event.shiftKey ? last : first).focus({preventScroll: true});
                        }
                    }
                }
                return;
            }
            if (vm.skillActivityModalOpen || vm.wrongQuestionsModalOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) {
                    event.preventDefault();
                    $scope.$evalAsync(function () {
                        closeSkillActivityModal(); closeWrongQuestionsModal();
                    });
                }
                return;
            }
            if (vm.unfreezeModalOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) {
                    event.preventDefault(); $scope.$evalAsync(vm.closeUnfreezeModal);
                }
                return;
            }
            // Keep keyboard navigation inside music controls, without answering the quiz.
            if (vm.musicMenuOpen) {
                if (event.key === 'Escape' || event.keyCode === 27) {
                    event.preventDefault();
                    $scope.$evalAsync(closeMusicModal);
                } else if (event.key === 'Tab' || event.keyCode === 9) {
                    var modal = $window.document.getElementById('battle-host-music-menu');
                    var controls = modal && modal.querySelectorAll('button:not([disabled]), input:not([disabled])');
                    if (controls && controls.length) {
                        var first = controls[0];
                        var last = controls[controls.length - 1];
                        var focused = $window.document.activeElement;
                        if (event.shiftKey && (focused === first || !modal.contains(focused))) {
                            event.preventDefault();
                            last.focus();
                        } else if (!event.shiftKey && (focused === last || !modal.contains(focused))) {
                            event.preventDefault();
                            first.focus();
                        }
                    }
                }
                return;
            }
            if (
                !vm.room ||
                vm.room.status !==
                    'PLAYING' ||
                !vm.room.currentQuestion ||
                vm.answerLocked ||
                vm.room.pendingSkillType ||
                vm.room.passwordSelectionRequired ||
                vm.room.pendingPasswordGuessTargetUsername ||
                isSpectator() ||
                isMeFrozen() ||
                isWrongAnswerPenaltyActive()
            ) {
                return;
            }

            var target =
                event.target ||
                event.srcElement;

            if (
                target &&
                (
                    target.tagName ===
                        'INPUT' ||
                    target.tagName ===
                        'TEXTAREA' ||
                    target.tagName ===
                        'SELECT'
                )
            ) {
                return;
            }

            var key =
                String(
                    event.key || ''
                ).toUpperCase();

            var exercise = vm.room.currentQuestion.exercise;
            if (exercise) {
                if (exercise.answerMode !== 'SINGLE' || vm.exerciseInputDisabled()) { return; }
                var choiceIndex = /^[A-Z]$/.test(key) ? key.charCodeAt(0) - 65 : /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
                var item = exercise.items[0];
                var choice = item && item.options[choiceIndex];
                if (!choice) { return; }
                event.preventDefault();
                $scope.$evalAsync(function () {
                    vm.exerciseAnswers[item.id] = [choice.key];
                    vm.submitExercise(false);
                });
                return;
            }

            var map = {
                '1': 0,
                '2': 1,
                '3': 2,
                '4': 3,
                'A': 0,
                'B': 1,
                'C': 2,
                'D': 3
            };

            if (
                !map.hasOwnProperty(
                    key
                )
            ) {
                return;
            }

            var option =
                vm.room
                    .currentQuestion
                    .answers[
                        map[key]
                    ];

            if (!option) {
                return;
            }

            event.preventDefault();

            $scope.$evalAsync(
                function () {
                    answer(option);
                }
            );
        }


        angular.element(
            $window.document
        ).on(
            'keydown',
            keydownHandler
        );
        angular.element($window).on('resize', hostVideoListResize);
        angular.element($window.document).on('fullscreenchange', hostVideoFullscreenChanged);
        angular.element($window).on('scroll resize', refreshLobbySettingsViewport);

        angular.element(
            $window.document
        ).on(
            'click',
            battleViewMusicGestureHandler
        );


        /* =====================================================
           INIT / DESTROY
           ===================================================== */

        countdownTimer =
            $interval(
                updateCountdown,
                250
            );

        $scope.$on(
            '$destroy',
            function () {
                destroyed = true;
                cancelExerciseCatalogRequests();
                closeTeamManager();
                $window.document.body.classList.remove('battle-dragon-celebrating');
                if (vm.exercisePickerOpen) { vm.closeExercisePicker(); }
                $timeout.cancel(videoRetryTimer);
                vm.closeHostVideoQuestionModal(); vm.closeHostVideoQuestionList(); vm.closeHostVideoAnswers(); clearHostVideoReplay(); clearVideoAnswerToast();
                angular.element($window).off('resize', hostVideoListResize);
                angular.element($window.document).off('fullscreenchange', hostVideoFullscreenChanged);
                angular.element($window).off('scroll resize', refreshLobbySettingsViewport);
                vm.closeGiftModal(true);
                resetDemonBagModal();
                if (demonAudioContext) {
                    var closingAudio = demonAudioContext.close();
                    if (closingAudio && closingAudio.catch) { closingAudio.catch(angular.noop); }
                    demonAudioContext = null;
                }
                syncMobilePlayingPageState(true);

                stopRealtimeAndPolling();

                if (countdownTimer) {
                    $interval.cancel(
                        countdownTimer
                    );

                    countdownTimer =
                        null;
                }

                if (levelPreviewTimer) {
                    $timeout.cancel(levelPreviewTimer);
                    levelPreviewTimer = null;
                }

                clearSkillHitEffect();
                clearRedistributionNotice();
                resetPasswordGuessDisplay();
                destroyBattleViewMusic();
                destroyFinishCelebrationAudio();
                if (guessTickAudio) {
                    guessTickAudio.pause();
                    guessTickAudio = null;
                }
                stopQrScanner();

                angular.element(
                    $window.document
                ).off(
                    'keydown',
                    keydownHandler
                );

                angular.element(
                    $window.document
                ).off(
                    'click',
                    battleViewMusicGestureHandler
                );

                try {
                    if ($window.EnglishSpeech) { $window.EnglishSpeech.cancel(); }
                } catch (e) {
                    // Ignore cleanup.
                }
            }
        );

        function selectExerciseFromLink(testId) {
            var requestId = ++exerciseRequestId;
            var request = battleService.getExerciseTests({id: testId}, 1, 1);
            exerciseTestLoad = request;

            function isCurrent() {
                return !destroyed && requestId === exerciseRequestId;
            }
            function select(test) {
                if (!isCurrent()) { return; }
                if (!test || String(test.id) !== testId) {
                    toastr.warning('Không tìm thấy đề Tổng hợp trong thư viện Battle.');
                    return;
                }
                vm.questionSource = 'COMPREHENSIVE';
                vm.addExerciseTest(test);
            }
            function failed(error) {
                if (!isCurrent()) { return; }
                exerciseTestLoad = null;
                showRequestError(error);
            }

            request.then(function (page) {
                if (!isCurrent()) { return; }
                exerciseTestLoad = null;
                var test = page && page.content && page.content[0];
                if (test && String(test.id) !== testId && questionService.getOne) {
                    // The previous backend ignores the catalog's ID filter.
                    return questionService.getOne(testId).then(function (legacyTest) {
                        select(legacyTest && legacyTest.testFormat === 'COMPREHENSIVE' ? legacyTest : null);
                    }, failed);
                }
                select(test);
            }, failed);
        }

        var linkedExerciseId = String($stateParams.exerciseId || '');
        if (/^[1-9]\d*$/.test(linkedExerciseId)) { selectExerciseFromLink(linkedExerciseId); }
        loadBattleViewMusicConfig();
        getPageTopicCategory();

        if (routeRoomCode()) {
            $timeout(
                joinCurrentRouteRoom,
                0
            );
        }
    }
})();
