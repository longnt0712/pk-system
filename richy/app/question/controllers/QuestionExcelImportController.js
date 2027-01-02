/**
 * Import flash cards from Excel.
 *
 * Backend contract:
 * POST /api/question/import_excel/preview
 *      multipart/form-data, field name: file
 *
 * POST /api/question/import_excel/confirm
 *      application/json
 */
(function () {
    'use strict';

    angular.module('Hrm.Question')
        .directive('questionExcelImport', questionExcelImport)
        .directive('questionFileSelect', questionFileSelect)
        .directive('questionImportLoadMore', questionImportLoadMore)
        .controller('QuestionExcelImportModalController', QuestionExcelImportModalController);

    questionImportLoadMore.$inject = ['$window'];
    function questionImportLoadMore($window) {
        return {restrict: 'A', link: function (scope, element, attrs) {
            var node = element[0], observer = null, generation = 0, queued = false, destroyed = false;
            function disconnect() { if (observer) { observer.disconnect(); observer = null; } }
            var unwatch = scope.$watchGroup([
                attrs.questionImportLoadMoreItems, attrs.questionImportLoadMoreCount, attrs.questionImportLoadMoreEnabled
            ], function (values) {
                disconnect(); queued = false;
                var stamp = ++generation, items = values[0], count = Number(values[1]);
                if (destroyed || !values[2] || !items || !isFinite(count) || count < 0 || count >= items.length || !$window.IntersectionObserver) { return; }
                try {
                    observer = new $window.IntersectionObserver(function (entries) {
                        if (destroyed || stamp !== generation || queued || !entries.some(function (entry) { return entry.target === node && entry.isIntersecting; })) { return; }
                        queued = true;
                        scope.$evalAsync(function () {
                            if (destroyed || stamp !== generation) { return; }
                            disconnect(); scope.$eval(attrs.questionImportLoadMore);
                        });
                    }, {root: node.closest ? node.closest('.question-import-scroll') : null, rootMargin: '240px 0px'});
                    observer.observe(node);
                } catch (error) { disconnect(); }
            });
            scope.$on('$destroy', function () { destroyed = true; generation++; disconnect(); unwatch(); });
        }};
    }

    questionExcelImport.$inject = ['$uibModal', '$timeout'];

    function questionExcelImport($uibModal, $timeout) {
        return {
            restrict: 'A',
            scope: {
                topics: '=',
                importTemplateUrl: '@?',
                initialTopic: '=?',
                userId: '=',
                onTopicCreated: '&',
                onImported: '&'
            },
            link: function (scope, element) {
                function openImportModal() {
                    var modalInstance = $uibModal.open({
                        animation: true,
                        backdrop: 'static',
                        keyboard: false,
                        windowClass: scope.importTemplateUrl ? 'vocab-import-dialog' : undefined,
                        size: 'lg',
                        templateUrl: scope.importTemplateUrl || 'question_excel_import_modal.html',
                        controller: 'QuestionExcelImportModalController',
                        controllerAs: 'importVm',
                        resolve: {
                            importTopics: function () {
                                return angular.copy(scope.topics || []);
                            },
                            importInitialTopic: function () { return angular.copy(scope.initialTopic || null); },
                            importUserId: function () {
                                return scope.userId;
                            },
                            onImportTopicCreated: function () {
                                return function (topic) {
                                    scope.onTopicCreated({topic: topic});
                                };
                            }
                        }
                    });

                    modalInstance.result.then(function (result) {
                        if (result && result.imported) {
                            scope.onImported({
                                result: result.result
                            });
                        }
                    });
                }

                element.on('click', function (event) {
                    event.preventDefault();
                    event.stopPropagation();

                    $timeout(function () {
                        openImportModal();
                    }, 0);
                });

                scope.$on('$destroy', function () {
                    element.off('click');
                });
            }
        };
    }

    function questionFileSelect() {
        return {
            restrict: 'A',
            scope: {
                questionFileSelect: '&'
            },
            link: function (scope, element) {
                element.on('change', function () {
                    var file = element[0].files && element[0].files.length > 0
                        ? element[0].files[0]
                        : null;

                    scope.$applyAsync(function () {
                        scope.questionFileSelect({
                            file: file
                        });
                    });
                });

                scope.$on('$destroy', function () {
                    element.off('change');
                });
            }
        };
    }

    QuestionExcelImportModalController.$inject = [
        '$uibModalInstance',
        'QuestionService',
        'TopicService',
        'toastr',
        'importTopics',
        'importUserId',
        'onImportTopicCreated',
        'importInitialTopic'
    ];

    function QuestionExcelImportModalController(
        $uibModalInstance,
        questionService,
        topicService,
        toastr,
        importTopics,
        importUserId,
        onImportTopicCreated,
        importInitialTopic
    ) {
        var importVm = this;

        importVm.file = null;
        importVm.fileName = '';
        importVm.topics = importTopics || [];
        importVm.selectedTopic = importVm.topics.filter(function (topic) {
            return importInitialTopic && topic.id === importInitialTopic.id;
        })[0] || null;
        importVm.topicMode = importVm.topics.length ? 'existing' : 'new';
        importVm.newTopic = {name: '', topicCategory: null};
        importVm.topicCategories = [];
        importVm.loadingCategories = false;
        importVm.categoryLoadError = '';
        importVm.savingTopic = false;
        importVm.createdTopic = null;
        importVm.loadingPreview = false;
        importVm.loadingConfirm = false;
        importVm.preview = null;
        importVm.previewLimit = 40;
        importVm.updateEmptyFields = true;
        importVm.selectAll = true;

        importVm.onFileSelected = onFileSelected;
        importVm.loadPreview = loadPreview;
        importVm.confirmImport = confirmImport;
        importVm.backToFileSelection = backToFileSelection;
        importVm.toggleAllRows = toggleAllRows;
        importVm.onRowSelectionChanged = onRowSelectionChanged;
        importVm.onConflictCandidateChanged =
            onConflictCandidateChanged;
        importVm.getSelectedCount = getSelectedCount;
        importVm.isImportable = isImportable;
        importVm.toggleCreateNew = toggleCreateNew;
        importVm.getStatusText = getStatusText;
        importVm.getStatusClass = getStatusClass;
        importVm.cancel = cancel;
        importVm.downloadStaticTemplate = downloadStaticTemplate;
        importVm.onTopicModeChanged = onTopicModeChanged;
        importVm.loadTopicCategories = loadTopicCategories;
        importVm.canPreview = canPreview;
        importVm.loadMorePreviewRows = function () {
            if (!importVm.preview || importVm.loadingPreview || importVm.loadingConfirm) { return; }
            importVm.previewLimit = Math.min(importVm.preview.displayRows.length, importVm.previewLimit + 40);
        };

        var categoriesLoaded = false;
        if (importVm.topicMode === 'new') {
            loadTopicCategories();
        }

        function onTopicModeChanged() {
            if (importVm.topicMode === 'new' && !categoriesLoaded) {
                return loadTopicCategories();
            }
        }

        function loadTopicCategories() {
            if (importVm.loadingCategories || categoriesLoaded) {
                return;
            }
            importVm.loadingCategories = true;
            importVm.categoryLoadError = '';
            var categories = [];
            var pageSize = 100;

            function readPage(pageIndex) {
                return questionService.getPageTopicCategory({}, pageIndex, pageSize).then(function (data) {
                    var content = data && data.content || [];
                    categories = categories.concat(content);
                    var hasMore = data && angular.isDefined(data.totalPages)
                        ? pageIndex < data.totalPages
                        : content.length === pageSize;
                    if (hasMore && content.length) {
                        return readPage(pageIndex + 1);
                    }
                    importVm.topicCategories = categories;
                    categoriesLoaded = true;
                });
            }

            return readPage(1).catch(function (error) {
                importVm.categoryLoadError = getErrorMessage(error, 'Không thể tải category. Vui lòng thử lại.');
            }).finally(function () {
                importVm.loadingCategories = false;
            });
        }

        function canPreview() {
            if (!importVm.file || importVm.loadingPreview || importVm.loadingConfirm) {
                return false;
            }
            if (importVm.topicMode === 'existing') {
                return !!(importVm.selectedTopic && importVm.selectedTopic.id);
            }
            var name = (importVm.newTopic.name || '').trim();
            return !!(importUserId && name && name.length <= 100
                && importVm.newTopic.topicCategory && importVm.newTopic.topicCategory.id
                && !importVm.loadingCategories && !importVm.categoryLoadError);
        }

        function toggleCreateNew(row) {
            if (!row || !row.canCreateNew || importVm.loadingConfirm) { return; }
            row.createNew = !row.createNew;
            if (row.createNew && row.status === 'CONFLICT') {
                row.selectedExistingQuestionId = null;
                row.message = 'Hãy chọn một flashcard để gán topic';
            }
            row.selected = isImportable(row);
            onRowSelectionChanged();
            refreshSummary();
        }

        function refreshSummary() {
            var preview = importVm.preview;
            preview.summary = buildSummary(preview, preview.rows);
        }

        function onConflictCandidateChanged(row) {
            if (!row) {
                return;
            }

            if (row.createNew) {
                row.createNew = false;
                refreshSummary();
            }
            if (row.selectedExistingQuestionId) {
                row.importable = true;

                /*
                 * Tự tick sau khi chọn candidate.
                 * Người dùng vẫn có thể bỏ tick.
                 */
                row.selected = true;

                row.message =
                    'Đã chọn flashcard ID '
                    + row.selectedExistingQuestionId
                    + ' để gán topic';
            } else {
                row.importable = false;
                row.selected = false;

                row.message =
                    'Hãy chọn một flashcard để gán topic';
            }

            onRowSelectionChanged();
        }

        function downloadStaticTemplate(event) {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }

            var link = document.createElement('a');

            link.href = '/question/templates/flashcard_import_template.xlsx?v=ipa2';
            link.download = 'flashcard_import_template.xlsx';
            link.target = '_blank';

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        function onFileSelected(file) {
            if (importVm.loadingPreview || importVm.loadingConfirm) {
                return;
            }
            importVm.file = file;
            importVm.fileName = file ? file.name : '';
            importVm.preview = null;
            importVm.previewLimit = 40;

            if (!file) {
                return;
            }

            if (!isExcelFile(file.name)) {
                importVm.file = null;
                importVm.fileName = '';
                toastr.warning('Chỉ chấp nhận file .xlsx hoặc .xls', 'Excel import');
                return;
            }

            if (file.size > 10 * 1024 * 1024) {
                importVm.file = null;
                importVm.fileName = '';
                toastr.warning('File không được lớn hơn 10 MB', 'Excel import');
            }
        }

        function loadPreview() {
            if (importVm.loadingPreview || importVm.loadingConfirm) {
                return;
            }
            if (!importVm.file) {
                toastr.warning('Bạn chưa chọn file Excel', 'Excel import');
                return;
            }

            var file = importVm.file;
            if (importVm.topicMode === 'new') {
                var name = (importVm.newTopic.name || '').trim();
                if (!name || name.length > 100) {
                    toastr.warning('Vui lòng nhập tên topic từ 1 đến 100 ký tự.', 'Excel import');
                    return;
                }
                var category = importVm.newTopic.topicCategory;
                if (importVm.loadingCategories || importVm.categoryLoadError || !category || !category.id) {
                    toastr.warning('Vui lòng chọn category cho topic mới.', 'Excel import');
                    return;
                }
                if (!importUserId) {
                    toastr.error('Không xác định được người dùng. Vui lòng tải lại trang.', 'Excel import');
                    return;
                }

                importVm.loadingPreview = true;
                importVm.savingTopic = true;
                return topicService.saveObject({
                    name: name,
                    topicCategory: {id: category.id},
                    userId: importUserId,
                    isShow: true
                }).then(function (topic) {
                    importVm.savingTopic = false;
                    if (!topic || !topic.id) {
                        toastr.error(topic && topic.message || 'Máy chủ chưa xác nhận tạo topic.', 'Excel import');
                        return;
                    }
                    importVm.topics.push(topic);
                    importVm.selectedTopic = topic;
                    importVm.createdTopic = topic;
                    // Reuse this saved topic if preview fails or the file is changed.
                    importVm.topicMode = 'existing';
                    importVm.newTopic = {name: '', topicCategory: category};
                    onImportTopicCreated(angular.copy(topic));
                    return previewFile(file, topic);
                }, function (error) {
                    toastr.error(getErrorMessage(error, 'Không thể tạo topic mới.'), 'Excel import');
                }).finally(function () {
                    importVm.savingTopic = false;
                    importVm.loadingPreview = false;
                });
            }

            if (!importVm.selectedTopic || !importVm.selectedTopic.id) {
                toastr.warning('Bạn chưa chọn topic', 'Excel import');
                return;
            }

            importVm.loadingPreview = true;
            return previewFile(file, angular.copy(importVm.selectedTopic)).finally(function () {
                importVm.loadingPreview = false;
            });
        }

        function previewFile(file, topic) {
            return questionService.previewExcelImport(
                file,
                topic.id
            ).then(
                function (data) {
                    importVm.preview = normalizePreview(data);
                    importVm.previewLimit = Math.min(40, importVm.preview.displayRows.length);
                    importVm.preview.topicId =
                        importVm.preview.topicId || topic.id;
                    importVm.preview.topicName =
                        importVm.preview.topicName || topic.name;
                    importVm.selectAll = getSelectedCount() > 0;
                },
                function (error) {
                    toastr.error(
                        getErrorMessage(error, 'Không thể đọc file Excel'),
                        'Excel import'
                    );
                }
            );
        }

        function confirmImport() {
            if (importVm.loadingPreview || importVm.loadingConfirm) {
                return;
            }
            if (!importVm.preview) {
                toastr.warning('Chưa có dữ liệu preview', 'Excel import');
                return;
            }

            var selectedRows = [];

            angular.forEach(importVm.preview.rows, function (row) {
                if (row.selected && isImportable(row)) {
                    selectedRows.push({
                        rowNumber: row.rowNumber,
                        word: row.word,
                        pronounce: row.pronounce,
                        pronounceUk: row.pronounceUk,
                        pronounceUs: row.pronounceUs,
                        motherTongue: row.firstLanguage,
                        level: row.level,
                        status: row.status,
                        createNew: row.createNew === true,
                        existingQuestionId: row.createNew ? null : (row.existingQuestionId || row.questionId || null),
                        selectedExistingQuestionId: row.createNew ? null : (row.selectedExistingQuestionId || null)
                    });
                }
            });

            if (selectedRows.length === 0) {
                toastr.warning('Không có dòng hợp lệ nào được chọn', 'Excel import');
                return;
            }

            if (!importVm.preview.topicId) {
                toastr.error(
                    'Chưa xác định được topic. Vui lòng quay lại chọn topic và xem trước.',
                    'Excel import'
                );
                return;
            }

            var request = {
                batchId: importVm.preview.batchId || null,
                topicId: importVm.preview.topicId,
                updateEmptyFields: importVm.updateEmptyFields,
                rows: selectedRows
            };

            importVm.loadingConfirm = true;

            return questionService.confirmExcelImport(request).then(
                function (data) {
                    toastr.success(
                        data && data.message ? data.message : 'Import thành công',
                        'Excel import'
                    );

                    $uibModalInstance.close({
                        imported: true,
                        result: data
                    });
                },
                function (error) {
                    toastr.error(
                        getErrorMessage(error, 'Import không thành công'),
                        'Excel import'
                    );
                }
            ).finally(function () {
                importVm.loadingConfirm = false;
            });
        }

        function normalizePreview(data) {
            data = data || {};

            var rows = data.rows || data.items || [];
            var topic = data.topic || {};

            data.rows = rows;
            data.topicId = data.topicId || topic.id || null;
            data.topicName = data.topicName || topic.name || '';

            data.totalRows = angular.isDefined(data.totalRows)
                ? data.totalRows
                : rows.length;

            angular.forEach(rows, function (row) {

                /*
                 * Chuẩn hóa dữ liệu chính của từng dòng.
                 */
                row.rowNumber =
                    row.rowNumber ||
                    row.excelRow ||
                    row.index ||
                    '';

                row.word =
                    row.word ||
                    row.question ||
                    '';

                row.pronounce =
                    row.pronounce ||
                    row.pronunciation ||
                    '';

                row.firstLanguage =
                    row.firstLanguage ||
                    row.motherTongue ||
                    row.first_language ||
                    '';

                row.level =
                    row.level ||
                    row.cefrLevel ||
                    row.cefr ||
                    '';

                row.status =
                    (row.status || 'INVALID').toUpperCase();

                /*
                 * Backend trả candidates khi có nhiều word trùng.
                 * Nếu không có thì dùng mảng rỗng để tránh lỗi.
                 */
                row.candidates = row.candidates || [];

                /*
                 * Tạo nội dung hiển thị trong dropdown.
                 */
                angular.forEach(
                    row.candidates,
                    function (candidate) {

                        var candidateWord =
                            candidate.word ||
                            candidate.question ||
                            '';

                        var candidatePronounce = [
                            candidate.pronounceUk && 'UK ' + candidate.pronounceUk,
                            candidate.pronounceUs && 'US ' + candidate.pronounceUs
                        ].filter(Boolean).join(' · ') || candidate.pronounce || 'Chưa có IPA';

                        var candidateMeaning =
                            candidate.motherTongue ||
                            candidate.firstLanguage ||
                            'No first language';

                        var candidateLevel =
                            candidate.level ||
                            'No CEFR level';

                        var topicStatus =
                            candidate.alreadyInTopic === true
                                ? ' | Already in topic'
                                : '';

                        candidate.displayText =
                            'ID ' + candidate.id
                            + ' | ' + candidateWord
                            + ' | ' + candidatePronounce
                            + ' | ' + candidateMeaning
                            + ' | ' + candidateLevel
                            + topicStatus;
                    }
                );

                /*
                 * Với dòng CONFLICT:
                 * - Chưa chọn candidate: không cho tick.
                 * - Đã chọn candidate: cho tick.
                 */
                if (row.status === 'CONFLICT') {

                    row.importable =
                        !!row.selectedExistingQuestionId;

                    /*
                     * Khi mới preview thì mặc định không tick.
                     */
                    if (!angular.isDefined(row.selected)) {
                        row.selected = false;
                    }

                    /*
                     * Nếu backend trả selected=true nhưng chưa chọn candidate
                     * thì vẫn phải bỏ tick.
                     */
                    if (!row.selectedExistingQuestionId) {
                        row.selected = false;
                    }

                } else {

                    /*
                     * Các trạng thái bình thường:
                     * NEW, ADD_TOPIC...
                     */
                    if (!angular.isDefined(row.importable)) {
                        row.importable =
                            isImportableStatus(row.status);
                    }

                    if (!angular.isDefined(row.selected)) {
                        row.selected = row.importable;
                    }
                }

                /*
                 * Nếu backend không trả message thì frontend tự tạo.
                 */
                if (!row.message) {
                    row.message = getStatusText(row);
                }
            });

            data.summary = buildSummary(data, rows);

            // Keep each group in Excel order and leave rows unchanged for import.
            // Resolved conflicts stay at the top so choosing a card never moves a row.
            data.displayRows = rows.filter(function (row) {
                return row.status === 'CONFLICT';
            }).concat(rows.filter(function (row) {
                return row.status !== 'CONFLICT';
            }));

            return data;
        }

        function buildSummary(data, rows) {
            var summary = {
                total: rows.length,
                newCount: 0,
                addTopicCount: 0,
                alreadyInTopicCount: 0,
                duplicateInFileCount: 0,
                invalidCount: 0,
                conflictCount: 0
            };

            angular.forEach(rows, function (row) {
                switch (effectiveStatus(row)) {
                    case 'NEW':
                    case 'CREATE_NEW':
                        summary.newCount++;
                        break;

                    case 'ADD_TOPIC':
                    case 'EXISTING_ADD_TOPIC':
                        summary.addTopicCount++;
                        break;

                    case 'ALREADY_IN_TOPIC':
                        summary.alreadyInTopicCount++;
                        break;

                    case 'DUPLICATE_IN_FILE':
                        summary.duplicateInFileCount++;
                        break;

                    case 'CONFLICT':
                        summary.conflictCount++;
                        break;

                    default:
                        summary.invalidCount++;
                        break;
                }
            });

            summary.total = angular.isDefined(data.totalRows)
                ? data.totalRows
                : summary.total;

            return summary;
        }

        function toggleAllRows() {
            angular.forEach(importVm.preview.rows, function (row) {
                if (isImportable(row)) {
                    row.selected = importVm.selectAll;
                }
            });
        }

        function onRowSelectionChanged() {
            var importableCount = 0;
            var selectedCount = 0;

            angular.forEach(importVm.preview.rows, function (row) {
                if (isImportable(row)) {
                    importableCount++;

                    if (row.selected) {
                        selectedCount++;
                    }
                }
            });

            importVm.selectAll =
                importableCount > 0 &&
                importableCount === selectedCount;
        }

        function getSelectedCount() {
            if (!importVm.preview || !importVm.preview.rows) {
                return 0;
            }

            var count = 0;

            angular.forEach(importVm.preview.rows, function (row) {
                if (row.selected && isImportable(row)) {
                    count++;
                }
            });

            return count;
        }

        function isImportable(row) {
            if (!row) {
                return false;
            }

            if (row.createNew && row.canCreateNew) { return true; }

            if (row.status === 'CONFLICT') {
                return !!row.selectedExistingQuestionId;
            }

            if (angular.isDefined(row.importable)) {
                return row.importable === true;
            }

            return isImportableStatus(row.status);
        }

        function isImportableStatus(status) {
            return status === 'NEW' ||
                status === 'CREATE_NEW' ||
                status === 'ADD_TOPIC' ||
                status === 'EXISTING_ADD_TOPIC' ||
                status === 'ALREADY_IN_TOPIC';
        }

        function effectiveStatus(row) {
            return row ? (row.createNew ? 'CREATE_NEW' : row.status) : '';
        }

        function getStatusText(row) {
            var status = effectiveStatus(row);

            switch (status) {
                case 'NEW':
                case 'CREATE_NEW':
                    return 'Tạo từ mới';

                case 'ADD_TOPIC':
                case 'EXISTING_ADD_TOPIC':
                    return 'Từ đã tồn tại, sẽ gán thêm topic';

                case 'ALREADY_IN_TOPIC':
                    return 'Cập nhật trường còn trống';

                case 'DUPLICATE_IN_FILE':
                    return 'Bị trùng trong file Excel';

                case 'CONFLICT':
                    return 'Có nhiều dữ liệu trùng trong hệ thống';

                case 'INVALID':
                    return 'Dữ liệu không hợp lệ';

                default:
                    return status || 'Không xác định';
            }
        }

        function getStatusClass(row) {
            var status = effectiveStatus(row);

            if (status === 'NEW' || status === 'CREATE_NEW') {
                return 'label label-success';
            }

            if (status === 'ADD_TOPIC' || status === 'EXISTING_ADD_TOPIC') {
                return 'label label-info';
            }

            if (status === 'ALREADY_IN_TOPIC') {
                return 'label label-primary';
            }

            if (status === 'DUPLICATE_IN_FILE') {
                return 'label label-warning';
            }

            return 'label label-danger';
        }

        function backToFileSelection() {
            if (importVm.loadingPreview || importVm.loadingConfirm) {
                return;
            }
            importVm.preview = null;
            importVm.previewLimit = 40;
        }

        function cancel() {
            if (importVm.loadingPreview || importVm.loadingConfirm) {
                return;
            }
            $uibModalInstance.dismiss('cancel');
        }

        function isExcelFile(fileName) {
            if (!fileName) {
                return false;
            }

            var lowerName = fileName.toLowerCase();

            return lowerName.lastIndexOf('.xlsx') === lowerName.length - 5 ||
                lowerName.lastIndexOf('.xls') === lowerName.length - 4;
        }

        function getErrorMessage(error, fallback) {
            if (error && error.data) {
                if (angular.isString(error.data)) {
                    return error.data;
                }

                if (error.data.message) {
                    return error.data.message;
                }

                if (error.data.error) {
                    return error.data.error;
                }
            }

            return fallback;
        }
    }
})();
