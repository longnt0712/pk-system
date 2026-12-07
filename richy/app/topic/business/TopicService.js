/**
 * Created by nguyen the dat on 23/4/2018.
 */
(function () {
    'use strict';

    angular.module('Hrm.Topic').service('TopicService', TopicService);

    TopicService.$inject = [
        '$http',
        '$q',
        '$filter',
        'settings',
        'Utilities'
    ];

    function TopicService($http, $q, $filter, settings, utils) {
        var self = this;
        var baseUrl = settings.api.baseUrl + settings.api.apiV1Url;
        // console.log(baseUrl);
        self.getPage = getPage;
        function lessonSourcePath(categoryId) {
            return baseUrl + 'topic/' + (categoryId == null ? 'uncategorized' : 'category/' + encodeURIComponent(categoryId));
        }
        self.getLessonSelection = function (categoryId, search) {
            return $http.get(lessonSourcePath(categoryId) + '/selection', {params: {search: search}, timeout: 30000})
                .then(function (response) { return response.data; });
        };
        self.changeLessons = function (categoryId, action, payload) {
            return $http.post(lessonSourcePath(categoryId) + '/bulk/' + action, payload)
                .then(function (response) { return response.data; });
        };
        self.getPageTopicCategory = getPageTopicCategory;
        self.saveCategory = function (category) {
            return $http.post(baseUrl + 'topic_category/save', category).then(function (response) { return response.data; });
        };
        self.deleteCategory = function (id) {
            return $http.delete(baseUrl + 'topic_category/delete/' + encodeURIComponent(id)).then(function (response) { return response.data; });
        };
        self.saveObject = saveObject;
        self.getOne = getOne;
        self.deleteObject = deleteObject;
        self.getTableDefinition = getTableDefinition;

        var restUrl = 'topic';
        self.setLessonVisibility = function (id, visible) {
            return $http.put(baseUrl + restUrl + '/' + encodeURIComponent(id) + '/visibility', {isShow: visible})
                .then(function (response) { return response.data; });
        };
        function getPage(searchDto, pageIndex, pageSize, successCallback, errorCallback) {
            var url = baseUrl + restUrl + '/get_page';
            url += '/'+pageIndex;
            url += '/' + ((pageSize > 0) ? pageSize : 25);
            // console.log(url);

            return utils.resolveAlt(url, 'POST', null, searchDto, {
                'Content-Type': 'application/json; charset=utf-8'
            }, successCallback, errorCallback);
        }

        function getPageTopicCategory(searchDto, pageIndex, pageSize, successCallback, errorCallback) {
            var url = baseUrl + 'topic_category' + '/get_page';
            url += '/'+pageIndex;
            url += '/' + ((pageSize > 0) ? pageSize : 25);

            return utils.resolveAlt(url, 'POST', null, searchDto, {
                'Content-Type': 'application/json; charset=utf-8'
            }, successCallback, errorCallback);
        }

        function saveObject(object, successCallback, errorCallback) {
            var url = baseUrl + restUrl + '/save';
            // Preserve the HTTP status/body so the form can explain failed saves.
            return $http({
                method: 'POST', url: url, data: angular.copy(object),
                headers: {'Content-Type': 'application/json; charset=utf-8'},
                timeout: 120000
            }).then(function (response) {
                if (angular.isFunction(successCallback)) { successCallback(response.data); }
                return response.data;
            }, function (response) {
                if (angular.isFunction(errorCallback)) { errorCallback(response); }
                return $q.reject(response);
            });
        }

        function getOne(id) {
            if (!id) {
                return $q.when(null);
            }

            var url = baseUrl + restUrl+'/' + 'get_one/' + id;
            return utils.resolve(url, 'GET', angular.noop, angular.noop);
        }

        function deleteObject(id, successCallback, errorCallback) {
            if (!id) {
                return $q.when(null);
            }
            var url = baseUrl+ restUrl + '/delete/' + id;
            return utils.resolveAlt(url, 'DELETE', null, null, {
                'Content-Type': 'application/json; charset=utf-8'
            }, successCallback, errorCallback);
        }

        self.test = test;
        self.getStream=getStream;
        function test(test, successCallback, errorCallback) {
            var url = baseUrl + 'file' + '/export_bill/';

            return utils.resolveAlt(url, 'POST', null, test, {
                'Content-Type': 'application/json; charset=utf-8'
            }, successCallback, errorCallback);
        }

        function getStream(){
            console.log("RUNNING");
            var deferred = $q.defer();

            $http({
                url:baseUrl +'file/exportTimeTable/'+semesterId+'/'+subjectId,
                method:"GET",//you can use also GET or POST

                headers:{'Content-type': 'application/json'},
                responseType : 'arraybuffer',//THIS IS IMPORTANT
            })
                .success(function (data) {
                    console.debug("SUCCESS");
                    deferred.resolve(data);
                }).error(function (data) {
                console.error("ERROR");
                deferred.reject(data);
            });

            return deferred.promise;
        };

        function getTableDefinition() {

            var _tableOperation = function (value, row, index) {
                var actions = '<a class="green-dark margin-right-20" href="#" data-ng-click="$parent.editObject(' + "'" + row.id + "'" + ')"><i class="icon-pencil margin-right-5"></i>Sửa</a>';
                if (settings.isAdmin) {
                    actions += '<a class="green-dark margin-right-20" href="#" data-ng-click="$parent.createGaps(' + "'" + row.id + "'" + ')"><i class="fa fa-pencil margin-right-5"></i>Create gaps</a>'
                        + '<a class="green-dark margin-right-20" target="_blank" href="topics/' + row.id + '" ><i class="fa fa-pencil margin-right-5"></i>Create normal</a>';
                }
                if (settings.isAdmin || settings.isFlashCardUser) actions += '<a class="green-dark margin-right-20" href="#" data-ng-click="$parent.deleteObject(' + "'" + row.id + "'" + ')"><i class="fa fa-trash margin-right-5"></i>Xóa</a>';
                return actions;
            };

            var _cellNowrap = function (value, row, index, field) {
                return {
                    classes: '',
                    css: {'white-space': 'nowrap'}
                };
            };

            var _isShowFormatter = function (value, row, index) {
                var isShow = row.isShow !== false;
                if (!settings.isAdmin) { return isShow ? 'Hiển thị' : 'Đang ẩn'; }
                var checked = isShow ? 'checked="checked"' : '';
                var nextValue = !isShow;

                return '<input type="checkbox" ' + checked +
                    ' onclick="event.stopPropagation();" ' +
                    ' data-ng-click="$parent.changeIsShow(' + "'" + row.id + "'" + ', ' + nextValue + ')" />';
            };

            return [
                {
                    field: 'state',
                    checkbox: true
                },
                {
                    field: '',
                    title: 'Thao tác',
                    switchable: true,
                    visible: true,
                    formatter: _tableOperation,
                    cellStyle: _cellNowrap
                },
                {
                    field: 'name',
                    title: 'Tên bài từ vựng',
                    sortable: true,
                    switchable: false,
                    cellStyle: _cellNowrap
                },
                {
                    field: 'isShow',
                    title: 'Hiển thị',
                    sortable: true,
                    switchable: true,
                    visible: true,
                    align: 'center',
                    formatter: _isShowFormatter,
                    cellStyle: _cellNowrap
                }
            ];
        }
    }

})();
