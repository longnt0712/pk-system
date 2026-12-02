(function () {
    'use strict';
    angular.module('Hrm.Campaign').factory('AdventSheetPdf', ['$window', '$compile', '$rootScope', '$templateRequest', '$timeout', '$q', '$ocLazyLoad', 'AdventPaperTemplateUrl',
        function ($window, $compile, $rootScope, $templateRequest, $timeout, $q, $ocLazyLoad, templateUrl) {
            var document = $window.document;
            var landscapeA5 = [595.28, 419.53];

            function loadImage(url) {
                return $q(function (resolve, reject) {
                    var image = new $window.Image();
                    image.onload = function () { resolve(image); };
                    image.onerror = function () { reject(new Error('Chưa tải được hình nền của phiếu Hoa Thiêng.')); };
                    image.src = url;
                });
            }

            function pngBytes(canvas) {
                return $q(function (resolve, reject) {
                    canvas.toBlob(function (blob) {
                        if (blob) { resolve(blob.arrayBuffer()); }
                        else { reject(new Error('Chưa tạo được ảnh phiếu Hoa Thiêng.')); }
                    }, 'image/png');
                }).finally(function () { canvas.width = canvas.height = 1; });
            }

            function create(week) {
                if (typeof $window.html2canvas !== 'function') {
                    return $q.reject(new Error('Chưa tải được thư viện xuất ảnh. Vui lòng tải lại trang.'));
                }
                var library = $window.PDFLib || $ocLazyLoad.load('assets/vendor/pdf-lib/pdf-lib.min.js?v=1.17.1');
                return $q.all([library, loadImage(week.image), $templateRequest(templateUrl)]).then(function (loaded) {
                    var image = loaded[1];
                    return $q.when($window.PDFLib.PDFDocument.create()).then(function (pdf) {
                        return preparePdf(pdf, image, loaded[2]);
                    });
                });
            }

            function preparePdf(pdf, image, template) {
                var width = image.naturalWidth, height = image.naturalHeight;
                var canvas = document.createElement('canvas');
                canvas.width = width; canvas.height = height;
                canvas.getContext('2d').drawImage(image, 0, 0);
                return pngBytes(canvas).then(function (bytes) { return pdf.embedPng(bytes); }).then(function (background) {
                    var stage = document.createElement('div');
                    stage.setAttribute('aria-hidden', 'true');
                    stage.style.cssText = 'position:fixed;top:0;left:-20000px;pointer-events:none;width:' + width + 'px';
                    document.body.appendChild(stage);
                    var scope = $rootScope.$new(true);
                    stage.appendChild($compile(template)(scope)[0]);
                    var paper = stage.querySelector('.campaign-advent-paper');

                    return {
                        append: function (model) {
                            scope.$evalAsync(function () { scope.vm = angular.extend({exporting: true}, model); });
                            return $timeout(function () {
                                return $window.html2canvas(paper, {
                                    backgroundColor: null, logging: false, scale: 1, width: width, height: height,
                                    windowWidth: width, windowHeight: height, scrollX: 0, scrollY: 0,
                                    ignoreElements: function (node) { return node.parentElement === document.body && node !== stage; },
                                    onclone: function (_, capture) {
                                        // The original image is embedded once. Capture the same template's filled areas over it.
                                        capture.querySelector('.campaign-advent-art').style.visibility = 'hidden';
                                    }
                                });
                            }, 0, false).then(pngBytes).then(function (overlay) {
                                return pdf.embedPng(overlay);
                            }).then(function (overlay) {
                                var page = pdf.addPage(landscapeA5);
                                var area = {x: 0, y: 0, width: landscapeA5[0], height: landscapeA5[1]};
                                page.drawImage(background, area);
                                page.drawImage(overlay, area);
                            });
                        },
                        save: function () { return $q.when(pdf.save()).then(function (bytes) { return new Blob([bytes], {type: 'application/pdf'}); }); },
                        close: function () { scope.$destroy(); stage.remove(); }
                    };
                });
            }

            return {create: create};
        }]);
})();
