(function () {
    'use strict';
    angular.module('Hrm.Campaign').constant('AdventPaperTemplateUrl', 'campaign/views/advent-paper.html?v=' + window.APP_VERSION);
    angular.module('Hrm.Campaign').directive('campaignAdventPaper', ['AdventPaperTemplateUrl', function (templateUrl) {
        return {restrict: 'E', scope: {vm: '<model'}, templateUrl: templateUrl};
    }]);
    angular.module('Hrm.Campaign').directive('campaignAdventIdentity', ['$window', function ($window) {
        return {restrict: 'A', link: function (scope, element, attrs) {
            var field = element[0], text = field.firstElementChild;
            function fit() {
                text.style.width = '';
                text.style.transform = '';
                var available = field.clientWidth, needed = text.offsetWidth;
                if (!available || needed <= available) { return; }
                if (attrs.campaignAdventIdentityLines === '2') {
                    var maximumHeight = text.offsetHeight * 2;
                    var minimumWidth = available, maximumWidth = needed;
                    // Tìm độ rộng nhỏ nhất để tên lớp xuống dòng mà vẫn vừa dòng kẻ.
                    while (minimumWidth < maximumWidth) {
                        var candidate = Math.floor((minimumWidth + maximumWidth) / 2);
                        text.style.width = candidate + 'px';
                        if (text.offsetHeight <= maximumHeight) { maximumWidth = candidate; }
                        else { minimumWidth = candidate + 1; }
                    }
                    text.style.width = minimumWidth + 'px';
                    needed = minimumWidth;
                }
                if (needed > available) { text.style.transform = 'scaleX(' + available / needed + ')'; }
            }
            scope.$watch(attrs.campaignAdventIdentity, function (value) {
                text.textContent = value || '';
                fit();
            });
            // Giữ nội dung trong đúng chiều dài dòng kẻ khi xoay máy hoặc đổi khổ in.
            var observer = $window.ResizeObserver && new $window.ResizeObserver(fit);
            if (observer) { observer.observe(field); }
            $window.addEventListener('beforeprint', fit);
            scope.$on('$destroy', function () {
                if (observer) { observer.disconnect(); }
                $window.removeEventListener('beforeprint', fit);
            });
        }};
    }]);
    angular.module('Hrm.Campaign').directive('campaignAdventPinch', ['$window', function ($window) {
        return {restrict: 'A', link: function (scope, element) {
            var frame = element[0], paper = frame.querySelector('.campaign-advent-paper');
            var scale = 1, pinch;
            function points(touches) {
                var first = touches[0], second = touches[1];
                return {
                    x: (first.clientX + second.clientX) / 2,
                    y: (first.clientY + second.clientY) / 2,
                    gap: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
                };
            }
            function start(event) {
                if (event.touches.length !== 2) { return; }
                var center = points(event.touches), box = paper.getBoundingClientRect();
                if (!center.gap || !box.width || !box.height) { return; }
                if (event.cancelable) { event.preventDefault(); }
                pinch = {
                    gap: center.gap, scale: scale,
                    x: (center.x - box.left) / box.width, y: (center.y - box.top) / box.height
                };
            }
            function move(event) {
                if (!pinch || event.touches.length !== 2) { return; }
                if (event.cancelable) { event.preventDefault(); }
                var center = points(event.touches);
                scale = Math.min(3, Math.max(1, pinch.scale * center.gap / pinch.gap));
                frame.style.setProperty('--campaign-advent-sheet-width', scale * 100 + '%');
                var box = paper.getBoundingClientRect();
                frame.scrollLeft += box.left + pinch.x * box.width - center.x;
                var fullscreen = $window.document.fullscreenElement || $window.document.webkitFullscreenElement;
                var page = (fullscreen && fullscreen.contains(frame) ? fullscreen : frame.closest('.field-dialog')) || $window;
                page.scrollBy(0, box.top + pinch.y * box.height - center.y);
            }
            function end(event) {
                if (pinch && (event.touches.length < 2 || event.type === 'touchcancel')) {
                    if (event.cancelable) { event.preventDefault(); }
                    pinch = null;
                }
            }
            frame.addEventListener('touchstart', start, {passive: false});
            frame.addEventListener('touchmove', move, {passive: false});
            frame.addEventListener('touchend', end, {passive: false});
            frame.addEventListener('touchcancel', end);
            scope.$on('$destroy', function () {
                frame.removeEventListener('touchstart', start);
                frame.removeEventListener('touchmove', move);
                frame.removeEventListener('touchend', end);
                frame.removeEventListener('touchcancel', end);
            });
        }};
    }]);
})();
