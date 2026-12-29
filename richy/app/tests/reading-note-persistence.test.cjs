const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vmModule = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../question/controllers/IELTSReadingActualTestController.js'), 'utf8');

function setup(blocked = false) {
    const stored = new Map(), calls = [], pending = [], timers = [];
    function timeout(callback, delay) { const timer = {callback, delay, cancelled: false}; timers.push(timer); return timer; }
    timeout.cancel = timer => { if (timer) timer.cancelled = true; };
    const context = vmModule.createContext({
        Date, JSON, String, usesHomeworkPracticeTimer: () => false,
        vm: {isVideoHomeworkPractice: () => false, currentUser: {id: 7}, testSessionMode: 'STUDY', isComprehensiveRoute: false, isWritingRoute: false, isListeningRoute: false},
        legacyModeDraftStorageKey: 'legacy-mode', legacyReadingDraftStorageKey: 'legacy',
        $stateParams: {ieltsReadingTestId: 42},
        readingDraftBaseKey: 'ieltsReadingInProgress:7', readingDraftTaskSuffix: '',
        readingDraftSubmitted: false, readingAttemptKey:null, readingSubmissionState:null, requestedReadingDraftKey:null, readingAttemptMayReplaceLocalDraft:false,
        newReadingAttemptKey:()=> 'b'.repeat(32), restoreReadingSubmissionIdentity() {},
        angular: {copy: structuredClone, isArray: Array.isArray, isDefined: value => value !== undefined, forEach: (items, callback) => (items || []).forEach(callback), noop() {}},
        $timeout: timeout,
        $window: {localStorage: {
            getItem(key) { if (blocked) throw Error('blocked'); return stored.get(key); },
            setItem(key, value) { if (blocked) throw Error('quota'); stored.set(key, value); },
            removeItem(key) { if (blocked) throw Error('blocked'); stored.delete(key); }
        }},
        service: {
            saveLearningDraft(payload) { calls.push(payload); return new Promise(resolve => pending.push(saved => resolve(saved === undefined ? {id:1,draftKey:payload.draftKey,payload:payload.payload} : saved))); },
            deleteLearningDraft(key) { calls.push({deleted: key}); return Promise.resolve(); }
        }
    });
    context.maximumAssignedPart = 4;
    vmModule.runInContext(source.slice(source.indexOf('        function normalizeAssignedParts('), source.indexOf('        vm.assignedParts = normalizeAssignedParts(')), context);
    const start = source.indexOf('        function readingDraftStorageKey(');
    const end = source.indexOf('        function loadReadingLearningDrafts()', start);
    vmModule.runInContext(source.slice(start, end), context);
    const loadStart = source.indexOf('        function loadReadingLearningDrafts()');
    vmModule.runInContext(source.slice(loadStart, source.indexOf('        if (!vm.assignmentTaskId) {', loadStart)), context);
    const waitStart = source.indexOf('        function waitForReadingLearningDrafts(');
    vmModule.runInContext(source.slice(waitStart, source.indexOf('        function readReadingDraft(', waitStart)), context);
    const restoreStart = source.indexOf('        function readReadingDraft(');
    vmModule.runInContext(source.slice(restoreStart, source.indexOf('        function clearReadingDraft()', restoreStart)), context);
    const clearStart = source.indexOf('        function clearReadingDraft()');
    vmModule.runInContext(source.slice(clearStart, source.indexOf('        function serializeReadingDraftResults()', clearStart)), context);
    return {context, calls, pending, stored, timers};
}

test('Study and Serious use independent keys and payloads', () => {
    const {context: c} = setup();
    const study = c.readingDraftStorageKey(42, 'STUDY');
    const serious = c.readingDraftStorageKey(42, 'SERIOUS');
    assert.notEqual(study, serious);
    c.storeReadingDraft(study, {savedAt: '2026-10-07', annotationNotes: ['study'], annotations: ['highlight']});
    c.storeReadingDraft(serious, {savedAt: '2026-10-07', annotationNotes: ['serious'], annotations: []});
    assert.deepEqual(Array.from(c.readStoredDraft(study).annotationNotes), ['study']);
    assert.deepEqual(Array.from(c.readStoredDraft(study).annotations), ['highlight']);
    assert.deepEqual(Array.from(c.readStoredDraft(serious).annotationNotes), ['serious']);
});

test('restore filters legacy drafts by mode, account and test; reload retains annotations', () => {
    const {context: c, stored} = setup();
    const study = {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'STUDY', savedAt: '2026-10-06', annotationNotes: ['study'], annotations: ['highlight']};
    c.storeReadingDraft(c.readingDraftStorageKey(42, 'STUDY'), study);
    c.storeReadingDraft('legacy', {...study, savedAt: '2026-10-07'});
    assert.equal(c.readReadingDraft(42, 'SERIOUS'), null);
    c.storeReadingDraft('legacy', {...study, userId: 8});
    assert.equal(c.readReadingDraft(42, 'STUDY').userId, 7);
    assert.equal(c.readReadingDraft(99, 'STUDY'), null);
    // Simulate a fresh controller with only the persisted browser contents.
    const reloaded = setup();
    for (const [key, payload] of stored) reloaded.stored.set(key, payload);
    assert.deepEqual(Array.from(reloaded.context.readReadingDraft(42, 'STUDY').annotations), ['highlight']);
});

test('blocked local storage still preserves loaded notes in memory and sends cloud save', () => {
    const {context: c, calls} = setup(true);
    const draft = {savedAt: '2026-10-07', annotationNotes: ['important']};
    c.storeReadingDraft('study', draft);
    c.saveReadingLearningDraft('study', draft);
    assert.deepEqual(Array.from(c.readStoredDraft('study').annotationNotes), ['important']);
    assert.equal(JSON.parse(calls[0].payload).annotationNotes[0], 'important');
});

test('cloud saves are ordered and a deletion waits for outstanding saves', async () => {
    const {context: c, calls, pending} = setup();
    c.saveReadingLearningDraft('study', {annotationNotes: ['old']});
    c.saveReadingLearningDraft('study', {annotationNotes: ['new']});
    c.deleteReadingLearningDraft('study');
    assert.equal(calls.length, 1);
    pending.shift()();
    await new Promise(setImmediate);
    assert.equal(calls.length, 2);
    assert.equal(JSON.parse(calls[1].payload).annotationNotes[0], 'new');
    pending.shift()();
    await new Promise(setImmediate);
    assert.equal(calls[2].deleted, 'study');
});

test('a second device with empty or blocked local storage restores notes and highlights from server', async () => {
    for (const blocked of [false, true]) {
        const {context: c, stored} = setup(blocked);
        const payload = {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'STUDY', savedAt: '2026-10-07', annotationNotes: [{id: 'n1', specificNote: 'Ghi chú'}], annotations: [{start: 0, end: 7, highlighted: true}]};
        c.service.getLearningDrafts = () => Promise.resolve([{draftKey: c.readingDraftStorageKey(42, 'STUDY'), draftType: 'IELTS', savedAt: Date.now(), payload: JSON.stringify(payload)}]);
        assert.equal(stored.size, 0);
        assert.equal(await c.loadReadingLearningDrafts(), true);
        const restored = c.readReadingDraft(42, 'STUDY');
        assert.equal(restored.annotationNotes[0].specificNote, 'Ghi chú');
        assert.equal(restored.annotations[0].highlighted, true);
        assert.equal(c.readReadingDraft(42, 'SERIOUS'), null);
    }
});

test('slow server restore waits; timeout cannot open or autosave an empty test', async () => {
    const {context: c, timers} = setup();
    let resolve, opened = 0, failed = 0;
    c.service.getLearningDrafts = () => new Promise(done => { resolve = done; });
    c.waitForReadingLearningDrafts(() => opened++, () => failed++);
    assert.equal(opened, 0);
    assert.equal(timers[0].delay, 10000);
    timers[0].callback();
    assert.equal(failed, 1);
    resolve([]);
    await new Promise(setImmediate);
    assert.equal(opened, 0);
    // Retrying starts a new API request and is allowed to open after it succeeds.
    c.service.getLearningDrafts = () => Promise.resolve([]);
    c.waitForReadingLearningDrafts(() => opened++, () => failed++);
    await new Promise(setImmediate);
    assert.equal(opened, 1);
});

test('assigned restore scopes the request and ignores unrelated malformed drafts, but protects the current attempt', async () => {
    const {context: c, timers, calls} = setup();
    Object.assign(c.vm, {assignmentTaskId: 732, assignedParts: [1], isComprehensiveRoute: true});
    const key = c.readingDraftStorageKey(42, 'SERIOUS');
    const attempt = 'a'.repeat(32);
    const draft = {userId: 7, testId: 42, assignmentTaskId: 732, clientAttemptKey: attempt, answeredCount: 13};
    const row = {draftKey: key + ':attempt:' + attempt, draftType: 'IELTS', savedAt: Date.now(), payload: JSON.stringify(draft)};
    let resolve, opened = 0, failed = 0;
    const start = () => c.waitForReadingLearningDrafts(() => opened++, () => failed++);
    c.service.getLearningDrafts = id => {
        assert.equal(id, 732);
        return new Promise(done => { resolve = done; });
    };
    start();
    assert.equal(timers[0].delay, 30000);
    timers[0].callback();
    resolve([row]);
    await new Promise(setImmediate);
    assert.equal(failed, 1);
    assert.ok(!c.readStoredDraft(key));
    start();
    resolve([{...row, payload: '{'}]);
    await new Promise(setImmediate);
    assert.equal(failed, 2);
    assert.equal(opened, 0);
    start();
    resolve([{...row, draftKey: key + ':section:other', payload: '{'}, row]);
    await new Promise(setImmediate);
    assert.equal(opened, 1);
    assert.equal(c.readStoredDraft(key).answeredCount, 13);
    assert.equal(c.readStoredDraft(row.draftKey).answeredCount, 13);
    assert.deepEqual(calls, []);
});

test('failed or malformed server restore does not proceed; an older response cannot replace retry data', async () => {
    const {context: c} = setup();
    let opened = 0, failed = 0;
    c.service.getLearningDrafts = () => Promise.reject(Error('offline'));
    c.waitForReadingLearningDrafts(() => opened++, () => failed++);
    await new Promise(setImmediate);
    assert.equal(opened, 0); assert.equal(failed, 1);
    c.service.getLearningDrafts = () => Promise.resolve([{draftKey: c.readingDraftStorageKey(42, 'STUDY'), draftType: 'IELTS', payload: '{bad json'}]);
    assert.equal(await c.loadReadingLearningDrafts(), false);
    let resolveOld;
    c.service.getLearningDrafts = () => new Promise(resolve => { resolveOld = resolve; });
    const old = c.loadReadingLearningDrafts();
    c.service.getLearningDrafts = () => Promise.resolve([]);
    await c.loadReadingLearningDrafts();
    resolveOld([{draftKey: c.readingDraftStorageKey(42, 'STUDY'), draftType: 'IELTS', savedAt: Date.now(), payload: JSON.stringify({annotationNotes: ['stale']})}]);
    assert.equal(await old, false);
    assert.equal(c.readStoredDraft(c.readingDraftStorageKey(42, 'STUDY')), null);
});

test('server synchronization indicator only confirms successful saves and shows failures', async () => {
    const {context: c, pending} = setup();
    c.saveReadingLearningDraft('study', {annotationNotes: ['saved']});
    assert.equal(c.vm.readingDraftSyncStatus, 'saving');
    pending.shift()();
    await new Promise(setImmediate);
    assert.equal(c.vm.readingDraftSyncStatus, 'saved');
    c.service.saveLearningDraft = () => Promise.reject(Error('offline'));
    c.saveReadingLearningDraft('study', {annotationNotes: ['unsaved']});
    await new Promise(setImmediate);
    assert.equal(c.vm.readingDraftSyncStatus, 'error');
});

test('submission during annotation restore and missing anchors preserve saved annotation records', () => {
    const {context: c} = setup();
    c.annotationContainerIds = ['passage-text-1'];
    c.document = {getElementById: () => null};
    c.annotation = {containerId: 'passage-text-1', start: 0, end: 7, highlighted: true, hasNote: true, noteId: 'n1'};
    const serializeStart = source.indexOf('        function serializeReadingAnnotations()');
    vmModule.runInContext(source.slice(serializeStart, source.indexOf('        function textRangeForOffsets(', serializeStart)), c);
    const restoreStart = source.indexOf('        function restoreReadingAnnotations(');
    vmModule.runInContext(source.slice(restoreStart, source.indexOf('        function buildIeltsLearningState()', restoreStart)), c);
    vmModule.runInContext('pendingReadingAnnotations = [annotation];', c);
    assert.equal(c.serializeReadingAnnotations()[0].noteId, 'n1');
    vmModule.runInContext('pendingReadingAnnotations = null;', c);
    c.restoreReadingAnnotations([c.annotation]);
    assert.equal(c.serializeReadingAnnotations()[0].highlighted, true);
    assert.equal(c.serializeReadingAnnotations()[0].noteId, 'n1');
});

function apiService(transport) {
    let Service;
    const context = vmModule.createContext({
        angular: {
            module: () => ({service(name, definition) { Service = definition; }}),
            copy: structuredClone, isArray: Array.isArray, noop() {}
        }
    });
    const code = fs.readFileSync(path.join(__dirname, '../question/business/QuestionService.js'), 'utf8');
    vmModule.runInContext(code, context);
    return new Service({
        get: (url, options) => Promise.resolve().then(() => transport('GET', url, options)),
        post: (url, data) => Promise.resolve().then(() => transport('POST', url, data))
    }, {when: Promise.resolve.bind(Promise), reject: Promise.reject.bind(Promise)}, null,
    {api: {baseUrl: 'https://example.test/', apiV1Url: 'api/'}}, {});
}

test('assignment query and extended timeout only apply to assigned drafts', async () => {
    const requests = [];
    const service = apiService((method, url, options) => {
        requests.push(structuredClone(options));
        return {data: []};
    });
    await service.getLearningDrafts(732);
    await service.getLearningDrafts();
    assert.deepEqual(requests, [{params: {assignmentTaskId: 732}, timeout: 30000}, {}]);
});

test('actual API service saves to the server endpoint and a fresh client reads its payload', async () => {
    let saved;
    const transport = (method, url, data) => {
        if (method === 'POST') {
            assert.equal(url, 'https://example.test/api/test_result/draft/save');
            saved = {...data, savedAt: Date.now()}; return {data: saved};
        }
        assert.equal(url, 'https://example.test/api/test_result/drafts');
        return {data: [saved]};
    };
    const first = apiService(transport);
    await first.saveLearningDraft({draftKey: 'study', draftType: 'IELTS', payload: JSON.stringify({annotationNotes: [{specificNote: 'Ghi chú tiếng Việt'}]})});
    const second = apiService(transport);
    assert.equal(JSON.parse((await second.getLearningDrafts())[0].payload).annotationNotes[0].specificNote, 'Ghi chú tiếng Việt');
});

test('actual API service rejects an invalid server response instead of treating it as no saved notes', async () => {
    const service = apiService(() => ({data: '<html>Login</html>'}));
    await assert.rejects(service.getLearningDrafts(), /Invalid learning drafts response/);
});

test('Test Result viewer reads the submitted server snapshot and resets previous result notes', () => {
    const context = vmModule.createContext({vm: {}, JSON});
    const code = fs.readFileSync(path.join(__dirname, '../test_result/controllers/TestResultController.js'), 'utf8');
    const start = code.indexOf('        vm.loadIeltsLearningState = function (testResult)');
    vmModule.runInContext(code.slice(start, code.indexOf('        vm.formatIeltsActiveDuration', start)), context);
    context.vm.loadIeltsLearningState({ieltsLearningState: JSON.stringify({sessionMode: 'STUDY', annotationNotes: ['study'], annotations: ['highlight']})});
    assert.equal(context.vm.ieltsLearningState.annotationNotes[0], 'study');
    context.vm.loadIeltsLearningState({ieltsLearningState: JSON.stringify({sessionMode: 'SERIOUS', annotationNotes: ['test']})});
    assert.deepEqual(Array.from(context.vm.ieltsLearningState.annotationNotes), ['test']);
    context.vm.loadIeltsLearningState({});
    assert.equal(Object.keys(context.vm.ieltsLearningState).length, 0);
});

test('leaving during startup cannot save before server restoration has completed', () => {
    const {context: c, calls} = setup();
    const start = source.indexOf('        function saveReadingDraft()');
    vmModule.runInContext(source.slice(start, source.indexOf('        function markStudyDraftCompleted(', start)), c);
    c.vm.ieltsReadingActualTest = {id: 42}; c.vm.isStartTest = true; c.vm.isStartingTest = true;
    c.saveReadingDraft();
    assert.equal(calls.length, 0);
});

test('opening a cloud draft URL waits for synchronization before auto-starting the test', async () => {
    let resolveDrafts;
    let draft = null;
    let starts = 0;
    const timers = [];
    function timeout(callback) { timers.push(callback); return callback; }
    const context = vmModule.createContext({
        vm: {isPreviewMode: false, isStartTest: false, isStartingTest: false, startTest() { starts++; }},
        readingDraftDestroyed: false,
        startFreshSeriousTest: false,
        requestedSessionMode: 'SERIOUS',
        readingLearningDraftsReady: new Promise(resolve => { resolveDrafts = resolve; }),
        readReadingDraft() { return draft; },
        $stateParams: {ieltsReadingTestId: 70233},
        $timeout: timeout,
        angular: {noop() {}},
        String
    });
    const start = source.lastIndexOf('        if (vm.isPreviewMode) {');
    const end = source.indexOf('        //--------------------- End Reading Actual test', start);
    vmModule.runInContext(source.slice(start, end), context);
    draft = {testId: 70233, sessionMode: 'SERIOUS'};
    resolveDrafts(true);
    await new Promise(setImmediate);
    assert.equal(starts, 0);
    assert.equal(timers.length, 1);
    timers.shift()();
    assert.equal(starts, 1);
    assert.equal(context.vm.testSessionMode, 'SERIOUS');
});

test('serious completion clears its server draft even when local storage is blocked, preserving Study', async () => {
    const {context: c, calls} = setup(true);
    c.vm.ieltsReadingActualTest = {id: 42}; c.vm.testSessionMode = 'SERIOUS';
    c.storeReadingDraft(c.readingDraftStorageKey(42, 'STUDY'), {annotationNotes: ['study']});
    c.storeReadingDraft(c.readingDraftStorageKey(42, 'SERIOUS'), {annotationNotes: ['serious']});
    c.clearReadingDraft();
    await new Promise(setImmediate);
    assert.ok(calls.some(call => call.deleted === c.readingDraftStorageKey(42, 'SERIOUS')));
    assert.equal(c.readStoredDraft(c.readingDraftStorageKey(42, 'SERIOUS')), null);
    assert.equal(c.readStoredDraft(c.readingDraftStorageKey(42, 'STUDY')).annotationNotes[0], 'study');
});

test('assigned Serious draft restores only the matching task and Parts', () => {
    const {context: c} = setup();
    Object.assign(c.vm, {assignmentTaskId: 10, isPartAssignment: true, assignedPart: 1, assignedParts: [1, 3]});
    c.readingDraftTaskSuffix = ':task:10:parts:1-3';
    const taskKey = c.readingDraftStorageKey(42, 'SERIOUS');
    c.storeReadingDraft(taskKey, {
        userId: 7, testId: 42, testMode: 'READING', sessionMode: 'SERIOUS', assignmentTaskId: 10,
        assignmentPart: 1, assignmentParts: [1, 3], completed: false, savedAt: '2026-10-07',
        results: [{ordinalNumber: 1, clientAnswer: 'rats'}], annotationNotes: [{id: 'n1', specificNote: 'Assigned note'}]
    });
    const restored = c.readReadingDraft(42, 'SERIOUS');
    assert.equal(restored.assignmentTaskId, 10);
    assert.deepEqual(Array.from(restored.assignmentParts), [1, 3]);
    assert.equal(restored.results[0].clientAnswer, 'rats');
    assert.equal(restored.annotationNotes[0].specificNote, 'Assigned note');
    assert.equal(c.readReadingDraft(42, 'STUDY'), null);
});

test('assigned Serious and personal Study keep independent notes', () => {
    const {context: c} = setup();
    const sharedKey = c.readingDraftStorageKey(42, 'STUDY');
    c.storeReadingDraft(sharedKey, {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'STUDY',
        assignmentTaskId: null, annotationNotes: [{id: 'study-note', specificNote: 'Personal note'}], savedAt: '2026-10-07'});
    Object.assign(c.vm, {assignmentTaskId: 10, isPartAssignment: true, assignedPart: 2, assignedParts: [2]});
    c.readingDraftTaskSuffix = ':task:10:parts:2';
    const assignedKey = c.readingDraftStorageKey(42, 'SERIOUS');
    c.storeReadingDraft(assignedKey, {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'SERIOUS',
        assignmentTaskId: 10, assignmentPart: 2, assignmentParts: [2], isPartAssignment: true,
        annotationNotes: [{id: 'assigned-note', specificNote: 'Teacher assignment note'}], savedAt: '2026-10-08'});
    assert.notEqual(sharedKey, assignedKey);
    assert.equal(c.readReadingDraft(42, 'STUDY').annotationNotes[0].specificNote, 'Personal note');
    assert.equal(c.readReadingDraft(42, 'SERIOUS').annotationNotes[0].specificNote, 'Teacher assignment note');
});

test('saving assigned Serious progress stays task-scoped and preserves personal Study notes', () => {
    const {context: c} = setup();
    Object.assign(c.vm, {ieltsReadingActualTest: {id: 42, title: 'Reading'}, isStartTest: true,
        assignmentTaskId: 10, isPartAssignment: true, assignedParts: [2], assignedPart: 2,
        testSessionMode: 'SERIOUS', availableIeltsParts: [1, 2, 3], availableIeltsQuestionCount: 40,
        annotationNotes: [{id: 'n1', specificNote: 'Assigned Part 2 note'}]});
    c.$scope = {counter: 0}; c.syncTimerForPersistence = () => {}; c.getActiveDurationSeconds = () => 60;
    c.getReadingDraftPartNumbers = () => [2];
    c.getReadingQuestionEntries = () => [{question: {ordinalNumber: 14}}];
    c.getAllReadingQuestionEntries = () => Array(40);
    c.serializeReadingDraftResults = () => [{ordinalNumber: 14, clientAnswer: 'C'}];
    c.serializeReadingQuestionStates = () => [{ordinalNumber: 14}];
    c.serializeCompleteListStates = () => [];
    c.serializeReadingAnnotations = () => [{containerId: 'passage-text-1', start: 0, end: 5, noteId: 'n1'}];
    const studyKey = c.readingDraftStorageKey(42, 'STUDY');
    c.storeReadingDraft(studyKey, {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'STUDY', savedAt: '2026-10-07',
        annotationNotes: [{id: 'personal', specificNote: 'Personal Study note'}]});
    const key = c.readingDraftStorageKey(42, 'SERIOUS');
    const start = source.indexOf('        function saveReadingDraft()');
    const audioStart = source.indexOf('        function serializeListeningAudioPositions()');
    vmModule.runInContext(source.slice(audioStart, source.indexOf('        function getReadingDraftPartNumbers()', audioStart)), c);
    vmModule.runInContext(source.slice(start, source.indexOf('        function findDraftQuestionState(', start)), c);
    c.saveReadingDraft();
    const draft = c.readStoredDraft(key);
    assert.deepEqual(Array.from(draft.results, row => row.clientAnswer), ['C']);
    assert.equal(draft.assignmentTaskId, 10); assert.equal(draft.isPartAssignment, true);
    assert.deepEqual(Array.from(draft.assignmentParts), [2]);
    assert.equal(draft.annotationNotes[0].specificNote, 'Assigned Part 2 note');
    assert.equal(c.readStoredDraft(studyKey).annotationNotes[0].specificNote, 'Personal Study note');
});

test('note anchors follow their text when selected Listening or Writing Parts change the shared pane', () => {
    const c = vmModule.createContext({textRangeForOffsets: (container, start, end) => ({start, end, text: container.textContent.slice(start, end)})});
    const start = source.indexOf('        function textRangeForAnnotation(');
    vmModule.runInContext(source.slice(start, source.indexOf('        function restoreReadingAnnotations(', start)), c);
    const record = {start: 30, end: 43, quote: 'important text', prefix: 'Task 2: ', suffix: ' to remember'};
    for (const text of ['Task 2: important text to remember', 'Task 1: previous work. Task 2: important text to remember']) {
        const restored = c.textRangeForAnnotation({textContent: text}, record);
        assert.equal(restored.text, 'important text');
        assert.equal(restored.start, text.indexOf('important text'));
    }
    assert.equal(c.textRangeForAnnotation({textContent: 'Task 1 contains other words'}, record), null, 'hidden Part records must not attach to other text');
});

test('preview is recognized before initialization can fetch or overwrite personal learning drafts', async () => {
    for (const route of ['ielts_reading_actual_test', 'ielts_listening_actual_test', 'ielts_writing_actual_test', 'comprehensive_test']) {
        const {context: c} = setup();
        c.$location = {path: () => '/' + route + '/preview-local', search: () => ({preview: '1'})};
        const start = source.indexOf('        var vm = this;', source.indexOf('    function IELTSReadingActualTestController('));
        vmModule.runInContext('(function () {' + source.slice(start, source.indexOf('        vm.videoApi = {};', start)) + '}).call(vm);', c);
        const key = c.readingDraftStorageKey(42, 'STUDY');
        const draft = {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'STUDY', savedAt: '2026-10-07',
            results: [{ordinalNumber: 1, clientAnswer: 'rats'}], annotationNotes: [{id: 'n1', specificNote: 'Keep this note'}],
            annotations: [{containerId: 'passage-text-1', start: 0, end: 4, hasNote: true, noteId: 'n1'}]};
        c.storeReadingDraft(key, draft);
        let requests = 0;
        c.service.getLearningDrafts = () => {
            requests++;
            return Promise.resolve([{draftKey: key, draftType: 'IELTS', savedAt: Date.now(), payload: JSON.stringify({...draft, annotationNotes: [], annotations: []})}]);
        };
        await c.loadReadingLearningDrafts();
        assert.equal(requests, 0, route + ' must not fetch personal learning drafts');
        assert.equal(c.vm.isPreviewMode, true);
        assert.equal(c.readStoredDraft(key).annotationNotes[0].specificNote, 'Keep this note');
        assert.equal(c.readStoredDraft(key).annotations[0].noteId, 'n1');
    }
});

test('a late learning-draft response cannot rewrite browser storage after entering Preview', async () => {
    const {context: c} = setup();
    const key = c.readingDraftStorageKey(42, 'STUDY');
    const draft = {userId: 7, testId: 42, testMode: 'READING', sessionMode: 'STUDY', savedAt: '2026-10-07', annotationNotes: ['Keep this note']};
    c.storeReadingDraft(key, draft);
    let resolve;
    c.service.getLearningDrafts = () => new Promise(done => { resolve = done; });
    const loading = c.loadReadingLearningDrafts();
    c.vm.isPreviewMode = true;
    resolve([{draftKey: key, draftType: 'IELTS', savedAt: Date.now(), payload: JSON.stringify({...draft, annotationNotes: []})}]);
    await loading;
    assert.equal(c.readStoredDraft(key).annotationNotes[0], 'Keep this note');
});

test('leaving a Study page after its passage DOM is removed retains note anchors and answers', () => {
    const {context: c, calls} = setup();
    c.vm.ieltsReadingActualTest = {id: 42, title: 'Study test'};
    Object.assign(c.vm, {isStartTest: true, passageNumber: 1, annotationNotes: [{id: 'n1', specificNote: 'Keep this note'}]});
    c.$scope = {counter: 100};
    c.syncTimerForPersistence = () => {};
    c.getActiveDurationSeconds = () => 30;
    c.getReadingQuestionEntries = () => [{passageNumber: 1, question: {ordinalNumber: 1}}];
    c.getAllReadingQuestionEntries = c.getReadingQuestionEntries;
    c.serializeReadingDraftResults = () => [{ordinalNumber: 1, clientAnswer: 'rats'}];
    c.serializeReadingQuestionStates = c.serializeCompleteListStates = () => [];
    c.serializeListeningAudioPositions = () => ({});
    c.annotationContainerIds = ['passage-text-1'];
    const marker = {textContent: 'rats', classList: {contains: name => name === 'has-note'},
        getAttribute: name => name === 'data-note-id' ? 'n1' : null};
    let container = {textContent: 'rats live here', querySelectorAll: () => [marker]};
    c.document = {getElementById: () => container, createRange: () => ({selectNodeContents() {}, setEndBefore() {}, toString: () => ''})};
    const serializeStart = source.indexOf('        function serializeReadingAnnotations()');
    vmModule.runInContext(source.slice(serializeStart, source.indexOf('        function textRangeForOffsets(', serializeStart)), c);
    const saveStart = source.indexOf('        function getReadingDraftPartNumbers()');
    vmModule.runInContext(source.slice(saveStart, source.indexOf('        function markStudyDraftCompleted(', saveStart)), c);
    c.saveReadingDraft();
    const key = c.readingDraftStorageKey(42, 'STUDY');
    assert.equal(c.readStoredDraft(key).annotations[0].noteId, 'n1');
    container = null;
    c.saveReadingDraft();
    const saved = c.readStoredDraft(key);
    assert.equal(saved.annotations.length, 1, 'route teardown must not erase anchors');
    assert.equal(saved.annotations[0].noteId, 'n1');
    assert.equal(saved.annotationNotes[0].specificNote, 'Keep this note');
    assert.equal(saved.results[0].clientAnswer, 'rats');
    assert.equal(JSON.parse(calls[0].payload).annotations[0].noteId, 'n1');
    // An explicit removal while the passage is mounted must still persist.
    container = {textContent: 'rats live here', querySelectorAll: () => []};
    c.vm.annotationNotes = [];
    c.saveReadingDraft();
    assert.equal(c.readStoredDraft(key).annotations.length, 0);
    assert.equal(c.readStoredDraft(key).annotationNotes.length, 0);
});
