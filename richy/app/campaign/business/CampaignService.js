(function () {
    'use strict';
    angular.module('Hrm.Campaign').service('CampaignService', ['$http', 'settings', function ($http, settings) {
        var publicUrl = settings.api.baseUrl + 'public/campaigns';
        var privateUrl = settings.api.baseUrl + 'api/campaigns';
        this.list = function (query, page) {
            return $http.get(publicUrl, {params: {q: query || '', page: page || 1, size: 12}, skipSessionAuth: true});
        };
        this.get = function (id) { return $http.get(publicUrl + '/' + id, {skipSessionAuth: true}); };
        this.getByShareCode = function (code) { return $http.get(publicUrl + '/by-code/' + encodeURIComponent(code), {skipSessionAuth: true}); };
        this.save = function (campaign) {
            return campaign.id ? $http.put(privateUrl + '/' + campaign.id, campaign) : $http.post(privateUrl, campaign);
        };
        this.remove = function (id) { return $http.delete(privateUrl + '/' + id); };
        this.field = function (id, filters, managed) {
            return $http.get((managed ? privateUrl : publicUrl) + '/' + id + '/field', {
                params: filters, skipSessionAuth: !managed, timeout: 20000
            });
        };
        this.fieldClasses = function (id) {
            return $http.get(publicUrl + '/' + id + '/field/classes', {skipSessionAuth: true, timeout: 20000});
        };
        this.fieldExport = function (id, filters) {
            return $http.get(privateUrl + '/' + id + '/field/export', {params: filters, timeout: 20000});
        };
        this.fieldSheet = function (id, participantId, week) {
            return $http.get(privateUrl + '/' + id + '/field/participants/' + participantId + '/sheet', {
                params: {week: week}, timeout: 20000
            });
        };
        this.fieldSheets = function (id, filters) {
            return $http.get(privateUrl + '/' + id + '/field/sheets', {params: filters, timeout: 20000});
        };
        this.fieldSheetStatistics = function (id) {
            return $http.get(privateUrl + '/' + id + '/field/sheets/statistics', {timeout: 20000});
        };
        this.fieldCampaignStatistics = function (id) {
            return $http.get(privateUrl + '/' + id + '/field/sheets/statistics/campaign', {timeout: 20000});
        };
        this.fieldSheetClassParticipants = function (id, week) {
            return $http.get(privateUrl + '/' + id + '/field/sheets/statistics/participants', {params: {week: week}, timeout: 20000});
        };
        var flowerUrl = settings.api.baseUrl + 'public/campaign-flower/';
        this.scanStudentQr = function (studentCode) { return $http.post(flowerUrl + 'scan', {studentCode: studentCode}, {skipSessionAuth: true}); };
        this.studentLanding = function (token) { return $http.get(flowerUrl + encodeURIComponent(token), {skipSessionAuth: true}); };
        this.studentSheet = function (token, id, week) {
            return $http.get(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id, {params: {week: week}, skipSessionAuth: true});
        };
        this.checkFlower = function (token, id, date, key, completed) {
            return $http.put(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id + '/entries/' + encodeURIComponent(date) + '/' + encodeURIComponent(key), {completed: completed}, {skipSessionAuth: true});
        };
        this.checkFlowerAsAdmin = function (token, id, date, key, completed) {
            return $http.put(settings.api.baseUrl + 'api/campaign-flower/' + encodeURIComponent(token) + '/campaigns/' + id + '/entries/' + encodeURIComponent(date) + '/' + encodeURIComponent(key), {completed: completed});
        };
        this.saveWeeklyPrayer = function (token, id, week, text) {
            return $http.put(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id + '/prayers/' + week,
                {text: text}, {skipSessionAuth: true});
        };
        this.saveWeeklyPrayerAsAdmin = function (token, id, week, text) {
            return $http.put(settings.api.baseUrl + 'api/campaign-flower/' + encodeURIComponent(token) + '/campaigns/' + id + '/prayers/' + week,
                {text: text});
        };
        this.studentGarden = function (token, id) {
            return $http.get(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id + '/garden', {skipSessionAuth: true});
        };
        this.paintFlower = function (token, id, date, key, color) {
            return $http.put(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id + '/garden/' + encodeURIComponent(date) + '/' + encodeURIComponent(key), {color: color}, {skipSessionAuth: true});
        };
        this.resetFlowerPaint = function (token, id) {
            return $http.post(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id + '/garden/reset', {}, {skipSessionAuth: true});
        };
        this.eraseFlowerPetal = function (token, id, date, key) {
            return $http.delete(flowerUrl + encodeURIComponent(token) + '/campaigns/' + id + '/garden/' + encodeURIComponent(date) + '/' + encodeURIComponent(key), {skipSessionAuth: true});
        };
    }]);
})();
