(function () {
    'use strict';

    angular.module('Hrm.Question')
        .service('BattleQuizOnlineService', BattleQuizOnlineService);

    BattleQuizOnlineService.$inject = [
        '$http',
        '$q',
        '$document',
        '$rootScope',
        'settings',
        '$timeout'
    ];

    function BattleQuizOnlineService(
        $http,
        $q,
        $document,
        $rootScope,
        settings,
        $timeout
    ) {
        var self = this;
        self.setClassicAutoAdvance = function (roomCode, enabled, sequence, videoRound) {
            var control = {autoAdvance: enabled === true};
            if (sequence != null) { control.questionSequence = sequence; control.videoQuestionRound = videoRound || 0; }
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/classic-auto', control)
                .then(function (response) { return response.data; });
        };
        self.nextClassicQuestion = function (roomCode, sequence, deadline, videoRound) {
            var control = {questionSequence: sequence, questionEndsAt: deadline};
            if (videoRound != null) { control.videoQuestionRound = videoRound; }
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/classic-next', control)
                .then(function (response) { return response.data; });
        };
        self.videoEvent = function (roomCode, sequence, event, seconds) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/video', {
                questionSequence: sequence, event: event, seconds: seconds
            }, {timeout: 10000}).then(function (response) { return response.data; });
        };
        self.getVideoQuestions = function (roomCode) {
            return $http.get(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/video-questions', {timeout: 10000})
                .then(function (response) { return response.data; });
        };
        self.reopenVideoQuestion = function (roomCode, currentSequence, targetSequence, videoSourceId) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/video', {
                questionSequence: currentSequence, event: 'REOPEN', seconds: 0,
                targetQuestionSequence: targetSequence, videoSourceId: videoSourceId
            }, {timeout: 10000}).then(function (response) { return response.data; });
        };
        self.setQuestionTimerPaused = function (roomCode, paused) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/question-timer', {paused: paused === true}, {timeout: 10000})
                .then(function (response) { return response.data; });
        };
        var apiUrl = settings.api.baseUrl + settings.api.apiV1Url + 'battle-online';

        var socketClient = null;
        var roomSubscription = null;
        var arenaSubscription = null;
        var currentRoomCode = null;
        // Diệt Quỷ Ngu: học sinh nghe kênh nhỏ chỉ có quỷ của đội mình (vẽ mờ trên màn hình).
        var laneSubscription = null, laneKey = null;

        self.subscribeDemonLane = function (roomCode, teamNumber, onLane) {
            var key = roomCode + ':' + teamNumber;
            if (laneSubscription && laneKey === key) { return true; }
            self.unsubscribeDemonLane();
            if (!socketClient || !socketClient.connected || currentRoomCode !== roomCode || !(Number(teamNumber) > 0)) { return false; }
            try {
                laneSubscription = socketClient.subscribe(
                    '/topic/battle-online/room/' + roomCode + '/arena/lane/' + teamNumber,
                    function (message) {
                        var lane;
                        try { lane = angular.fromJson(message.body); } catch (ignoreLaneJson) { return; }
                        $rootScope.$evalAsync(function () { onLane(lane, Number(teamNumber)); });
                    }
                );
                laneKey = key;
                return true;
            } catch (ignoreLaneSubscribe) {
                laneSubscription = null; laneKey = null;
                return false;
            }
        };

        self.unsubscribeDemonLane = function () {
            if (laneSubscription) {
                try { laneSubscription.unsubscribe(); } catch (ignoreLaneDisconnect) {}
            }
            laneSubscription = null; laneKey = null;
        };

        self.getActiveMusicTracks = function () {
            return $http.get(apiUrl.replace(/battle-online$/, 'battle-music-config/active'))
                .then(function (response) { return response.data; });
        };

        self.getBattleMusicConfig = function () {
            return $http.get(apiUrl.replace(/battle-online$/, 'battle-music-config/admin'))
                .then(function (response) { return response.data; });
        };

        self.saveBattleMusicConfig = function (config) {
            return $http.put(
                apiUrl.replace(/battle-online$/, 'battle-music-config/admin'),
                config || {tracks: []}
            ).then(function (response) { return response.data; });
        };

        self.createRoom = function (createDto) {
            return $http.post(apiUrl + '/rooms', createDto || {})
                .then(function (response) { return response.data; });
        };

        self.getAdminRooms = function () {
            return $http.get(apiUrl + '/admin/rooms', {cache: false, timeout: 10000})
                .then(function (response) { return response.data; });
        };

        self.terminateAdminRoom = function (roomCode) {
            return $http.post(apiUrl + '/admin/rooms/' + encodeURIComponent(normalizeRoomCode(roomCode)) + '/terminate', {}, {timeout: 15000})
                .then(function (response) { return response.data; });
        };

        self.joinRoom = function (roomCode) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/join',
                {}
            ).then(function (response) { return response.data; });
        };

        self.leaveRoom = function (roomCode) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/leave',
                {}
            ).then(function (response) { return response.data; });
        };

        self.getRoom = function (roomCode) {
            return $http.get(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode)
            ).then(function (response) { return response.data; });
        };
        function exerciseCatalogRequest(method, url, data, params) {
            var abort = $q.defer(), reason = '', settled = false;
            var timeout = $timeout(function () { reason = 'timeout'; abort.resolve(); }, 15000);
            var options = {timeout: abort.promise, cache: false};
            if (params) { options.params = params; }
            var request = (method === 'GET' ? $http.get(url, options) : $http.post(url, data, options))
                .then(function (response) { return response.data; }, function (error) {
                    if (reason) { return $q.reject({status: -1, battleCatalogTimeout: reason === 'timeout', battleCatalogCancelled: reason === 'cancelled'}); }
                    return $q.reject(error);
                }).finally(function () { settled = true; $timeout.cancel(timeout); });
            request.cancel = function () {
                if (settled || reason) { return; }
                reason = 'cancelled'; $timeout.cancel(timeout); abort.resolve();
            };
            return request;
        }

        self.getExerciseTests = function (filter, page, size) {
            page = Math.max(1, Math.floor(Number(page) || 1));
            size = Math.max(1, Math.min(50, Math.floor(Number(size) || 12)));
            return exerciseCatalogRequest('POST', apiUrl + '/exercise-tests/' + page + '/' + size, filter || {});
        };

        self.getExerciseFolders = function () {
            return exerciseCatalogRequest('GET', apiUrl.replace(/battle-online$/, 'test_folder'), null,
                {allTeachers: true, testMode: 'COMPREHENSIVE'});
        };

        self.extendMatchTime = function (roomCode) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/time-extension', {}, {timeout: 10000})
                .then(function (response) { return response.data; });
        };

        self.finishMatch = function (roomCode) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/finish', {}, {timeout: 10000})
                .then(function (response) { return response.data; });
        };

        self.updateDisplayName = function (roomCode, displayName) {
            return $http.put(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/display-name',
                {displayName: displayName}
            ).then(function (response) { return response.data; });
        };

        self.selectPet = function (petKey) {
            return $http.post(
                apiUrl + '/pet-selection',
                {petKey: petKey}
            ).then(function (response) { return response.data; });
        };

        self.setSpectator = function (roomCode, spectator) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/spectator',
                {spectator: spectator === true}
            ).then(function (response) { return response.data; });
        };

        self.kickPlayer = function (roomCode, targetUsername) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) +
                '/players/' + encodeURIComponent(String(targetUsername || '')) +
                '/kick',
                {}
            ).then(function (response) { return response.data; });
        };

        self.setPlayerCarry = function (roomCode, targetUsername, enabled) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/players/' +
                encodeURIComponent(String(targetUsername || '')) + '/carry', {enabled: enabled === true})
                .then(function (response) { return response.data; });
        };

        self.randomizeTeams = function (roomCode) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/teams/randomize', {})
                .then(function (response) { return response.data; });
        };

        self.assignPlayerTeam = function (roomCode, targetUsername, teamNumber) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/team',
                {
                    targetUsername: targetUsername,
                    teamNumber: teamNumber
                }
            ).then(function (response) { return response.data; });
        };

        self.updateSettings = function (roomCode, dto) {
            return $http.put(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/settings',
                dto || {}
            ).then(function (response) { return response.data; });
        };

        self.openDemonBag = function (roomCode, bagId, choice) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/demon-bag', null, {
                params: {bagId: bagId, choice: choice}
            }).then(function (response) { return response.data; });
        };

        self.claimGift = function (roomCode, giftId) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/gift', {giftId: giftId})
                .then(function (response) { return response.data; });
        };

        self.finishGiftOpening = function (roomCode) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/gift-opening/finish', {})
                .then(function (response) { return response.data; });
        };

        self.extendGiftOpening = function (roomCode) {
            return $http.post(apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/gift-opening/extend', {})
                .then(function (response) { return response.data; });
        };

        self.startMatch = function (roomCode) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/start',
                {}
            ).then(function (response) { return response.data; });
        };

        self.restartMatch = function (roomCode) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/restart',
                {}
            ).then(function (response) { return response.data; });
        };

        self.answer = function (
            roomCode,
            questionId,
            answerKey,
            questionSequence,
            exerciseAnswers,
            autoSubmitted,
            videoQuestionRound
        ) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/answer',
                {
                    questionId: questionId,
                    answerKey: answerKey,
                    exerciseAnswers: exerciseAnswers,
                    autoSubmitted: autoSubmitted === true,
                    videoQuestionRound: videoQuestionRound || 0,
                    questionSequence: questionSequence
                }
            ).then(function (response) { return response.data; });
        };

        self.useSkill = function (roomCode, targetUsername, skillType, sourceUsername, eggId) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/skill',
                {
                    targetUsername: targetUsername,
                    skillType: skillType || null,
                    sourceUsername: sourceUsername,
                    eggId: eggId
                }
            ).then(function (response) { return response.data; });
        };

        self.answerText = function (
            roomCode,
            questionId,
            answerText,
            questionSequence,
            autoSubmitted
        ) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/answer',
                {
                    questionId: questionId,
                    answerText: answerText,
                    questionSequence: questionSequence,
                    autoSubmitted: autoSubmitted === true
                }
            ).then(function (response) { return response.data; });
        };

        self.revealGuessLetter = function (roomCode, index) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/guess-letter',
                {index: index}
            ).then(function (response) { return response.data; });
        };

        self.revealGuessAnswer = function (roomCode) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/guess-answer',
                {}
            ).then(function (response) { return response.data; });
        };

        self.nextGuessQuestion = function (roomCode) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/guess-next',
                {}
            ).then(function (response) { return response.data; });
        };

        self.choosePassword = function (roomCode, optionKey, customPassword) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/password',
                {
                    optionKey: optionKey || null,
                    customPassword: customPassword || null
                }
            ).then(function (response) { return response.data; });
        };

        self.guessPassword = function (roomCode, optionKey, passwordGuessEndsAt) {
            return $http.post(
                apiUrl + '/rooms/' + normalizeRoomCode(roomCode) + '/password-guess',
                {optionKey: optionKey, passwordGuessEndsAt: Number(passwordGuessEndsAt || 0)}
            ).then(function (response) { return response.data; });
        };

        self.connectRealtime = connectRealtime;
        self.disconnectRealtime = disconnectRealtime;

        function normalizeRoomCode(value) {
            return String(value || '')
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .trim();
        }

        function ensureRealtimeLibraries() {
            if (window.SockJS && window.Stomp) {
                return $q.when(true);
            }

            return loadScript(
                'https://cdn.jsdelivr.net/npm/sockjs-client@1.1.5/dist/sockjs.min.js',
                'SockJS'
            ).then(function () {
                return loadScript(
                    'https://cdnjs.cloudflare.com/ajax/libs/stomp.js/2.3.3/stomp.min.js',
                    'Stomp'
                );
            }).then(
                function () {
                    return !!window.SockJS && !!window.Stomp;
                },
                function () {
                    return false;
                }
            );
        }

        function loadScript(url, globalName) {
            var deferred = $q.defer();

            if (window[globalName]) {
                deferred.resolve(true);
                return deferred.promise;
            }

            var selector = 'script[data-battle-online-lib="' + globalName + '"]';
            var existing = $document[0].querySelector(selector);

            if (existing) {
                var checks = 0;

                function waitForGlobal() {
                    if (window[globalName]) {
                        deferred.resolve(true);
                        return;
                    }

                    checks += 1;

                    if (checks >= 50) {
                        deferred.reject();
                        return;
                    }

                    window.setTimeout(waitForGlobal, 100);
                }

                waitForGlobal();
                return deferred.promise;
            }

            var script = $document[0].createElement('script');
            script.async = true;
            script.src = url;
            script.setAttribute('data-battle-online-lib', globalName);

            script.onload = function () {
                if (window[globalName]) {
                    deferred.resolve(true);
                } else {
                    deferred.reject();
                }
            };

            script.onerror = function () {
                deferred.reject();
            };

            $document[0].head.appendChild(script);
            return deferred.promise;
        }

        function connectRealtime(roomCode, onRoomUpdate, onConnectionChanged, onArenaUpdate) {
            var deferred = $q.defer();

            roomCode = normalizeRoomCode(roomCode);
            disconnectRealtime();

            if (!roomCode) {
                deferred.resolve(false);
                return deferred.promise;
            }

            ensureRealtimeLibraries().then(function (available) {
                if (!available) {
                    fireConnection(onConnectionChanged, false);
                    deferred.resolve(false);
                    return;
                }

                try {
                    var socketUrl = settings.api.baseUrl + 'public/battle-online-ws';
                    var socket = new window.SockJS(socketUrl);

                    socketClient = window.Stomp.over(socket);
                    socketClient.debug = function () {};
                    currentRoomCode = roomCode;

                    socketClient.connect(
                        {},
                        function () {
                            if (!socketClient || currentRoomCode !== roomCode) {
                                deferred.resolve(false);
                                return;
                            }

                            roomSubscription = socketClient.subscribe(
                                '/topic/battle-online/room/' + roomCode,
                                function (message) {
                                    var room;

                                    try {
                                        room = angular.fromJson(message.body);
                                    } catch (e) {
                                        return;
                                    }

                                    $rootScope.$evalAsync(function () {
                                        if (angular.isFunction(onRoomUpdate)) {
                                            onRoomUpdate(room);
                                        }
                                    });
                                }
                            );

                            if (angular.isFunction(onArenaUpdate)) {
                                arenaSubscription = socketClient.subscribe(
                                    '/topic/battle-online/room/' + roomCode + '/arena',
                                    function (message) {
                                        var arena;
                                        try { arena = angular.fromJson(message.body); } catch (ignoreArenaJson) { return; }
                                        $rootScope.$evalAsync(function () { onArenaUpdate(arena); });
                                    }
                                );
                            }
                            fireConnection(onConnectionChanged, true);
                            deferred.resolve(true);
                        },
                        function () {
                            fireConnection(onConnectionChanged, false);
                            deferred.resolve(false);
                        }
                    );

                    socket.onclose = function () {
                        fireConnection(onConnectionChanged, false);
                    };
                } catch (e) {
                    fireConnection(onConnectionChanged, false);
                    deferred.resolve(false);
                }
            });

            return deferred.promise;
        }

        function fireConnection(callback, connected) {
            if (!angular.isFunction(callback)) {
                return;
            }

            $rootScope.$evalAsync(function () {
                callback(connected === true);
            });
        }

        function disconnectRealtime() {
            self.unsubscribeDemonLane();
            if (arenaSubscription) {
                try { arenaSubscription.unsubscribe(); } catch (ignoreArenaDisconnect) {}
                arenaSubscription = null;
            }
            if (roomSubscription) {
                try {
                    roomSubscription.unsubscribe();
                } catch (e) {}
                roomSubscription = null;
            }

            if (socketClient) {
                try {
                    if (socketClient.connected) {
                        socketClient.disconnect(angular.noop);
                    }
                } catch (e) {}

                socketClient = null;
            }

            currentRoomCode = null;
        }
    }
})();
