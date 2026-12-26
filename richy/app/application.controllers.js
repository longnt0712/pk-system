(function () {

    'use strict';

    /* Setup App Main Controller */
    Hrm.controller('AppController', ['$rootScope', '$scope', '$cookies', '$state', '$timeout', 'constants', 'settings', '$uibModal', 'toastr', 'Upload', 'focus', 'UserService', 'OAuth', 'AuthSession',
        function ($rootScope, $scope, $cookies, $state, $timeout, constants, settings, modal, toastr, Upload, focus, userService, OAuth, authSession) {
            // Used by ng-include URLs so Angular's template cache is refreshed
            // together with the JavaScript/CSS release version in index.html.
            $scope.appVersion = window.APP_VERSION || new Date().getTime();

            $scope.safeApply = function(fn) {
                var phase = this.$root.$$phase;
                if(phase == '$apply' || phase == '$digest') {
                    if(fn && (typeof(fn) === 'function')) {
                        fn();
                    }
                } else {
                    this.$apply(fn);
                }
            };

            $scope.$on('$viewContentLoaded', function () {

            });

            $scope.currentUser = {displayName: ''};
            $rootScope.$on('$onCurrentUserData', function (event, data) {
                if (data != null) {
                    $scope.currentUser = data;
                }

                if ($scope.currentUser.person && $scope.currentUser.person.displayName) {
                    $scope.currentUser.displayName = $scope.currentUser.person.displayName;
                } else {
                    $scope.currentUser.displayName = $scope.currentUser.username;
                }
            });

            $rootScope.$on('$userPhotoChanged', function(event, data) {
                $scope.currentUser.hasPhoto = true;

                angular.element('#_user_profile_photo_small').attr('src', settings.api.baseUrl + 'public/users/photo/' + $scope.currentUser.username + '?d=' + moment().format('MMDDYY-hhmmss'));
                angular.element('#_user_profile_photo_big').attr('src', settings.api.baseUrl + 'public/users/photo/' + $scope.currentUser.username + '?d=' + moment().format('MMDDYY-hhmmss'));
            });

            /**
             * Change password
             */
            $scope.changePassword = function () {
                if (!$scope.canManageOwnProfile($scope.currentUser)) {
                    return;
                }

                var modalInstance = modal.open({
                    animation: true,
                    templateUrl: 'change_password_modal.html',
                    scope: $scope,
                    size: 'md'
                });

                $scope.changePasswordObj = {
                    currentPassword: null,
                    newPassword: null,
                    newPasswordRep: null,
                    logoutAllDevices: true,
                    isSaving: false,
                    saveNewPassword: function () {
                        if ($scope.changePasswordObj.isSaving) { return; }
                        if (!$scope.changePasswordObj.currentPassword || $scope.changePasswordObj.currentPassword.trim() == '') {
                            toastr.error('Vui lòng nhập mật khẩu hiện thời của bạn.', 'Thông báo');
                            focus('_frm_change_password.current_password');
                            return;
                        }

                        if (!$scope.changePasswordObj.newPassword || $scope.changePasswordObj.newPassword.trim() == '') {
                            toastr.error('Vui lòng nhập mật khẩu mới.', 'Thông báo');
                            focus('_frm_change_password.new_password');
                            return;
                        }

                        if ($scope.changePasswordObj.newPassword != $scope.changePasswordObj.newPasswordRep) {
                            toastr.error('Mật khẩu mới không khớp nhau. Vui lòng kiểm tra lại!', 'Thông báo');
                            focus('_frm_change_password.new_password_rep');
                            return;
                        }

                        var form = $scope.changePasswordObj;
                        var logoutAllDevices = form.logoutAllDevices === true;
                        form.isSaving = true;
                        return userService.changePasswordSelf({
                            currentPassword: form.currentPassword,
                            password: form.newPassword,
                            logoutAllDevices: logoutAllDevices
                        }).then(function () {
                            form.currentPassword = form.newPassword = form.newPasswordRep = null;
                            modalInstance.close();
                            if (logoutAllDevices) { $scope.logout(); }
                            toastr.info(logoutAllDevices
                                ? 'Bạn đã cập nhật mật khẩu thành công và đăng xuất khỏi tất cả thiết bị. Vui lòng đăng nhập lại bằng mật khẩu mới.'
                                : 'Bạn đã cập nhật mật khẩu thành công.', 'Thông báo');
                        }, function () {
                            toastr.error('Chưa thể cập nhật mật khẩu. Kiểm tra mật khẩu hiện thời và kết nối rồi thử lại.', 'Thông báo');
                            focus('_frm_change_password.current_password');
                        }).finally(function () {
                            form.isSaving = false;
                        });
                    }
                };
            };

            /**
             * Upload profile photo
             */
            $scope.profilePhoto = {
                uploadedFile: null,
                errorFile: null,
                modalDialog: null,
                loadedImageData: '',
                cropper: {x: 0, y: 0, w: 0, h: 0, cropWidth: 300, cropHeight: 300},
                croppedImage: '',
                photoUrl: '',
                showUploadModal: function () {
                    if (!$scope.currentUser || !$scope.currentUser.id ||
                        !$scope.canManageOwnProfile($scope.currentUser)) {
                        return;
                    }

                    $scope.profilePhoto.modalDialog = modal.open({
                        animation: true,
                        templateUrl: 'upload_photo_modal.html',
                        scope: $scope,
                        backdrop: 'static',
                        keyboard: false,
                        size: 'md'
                    });
                },
                triggerUpload: function (file, errFiles) {
                    $scope.profilePhoto.uploadedFile = file;
                    $scope.profilePhoto.errorFile = errFiles && errFiles[0];
                },
                startUploadFile: function (file) {
                    if (file) {
                        var url = settings.api.baseUrl + settings.api.apiPrefix + 'users/photo/upload';

                        file.upload = Upload.upload({
                            url: url,
                            data: {file: file}
                        }).progress(function (evt) {
                            $scope.profilePhoto.uploadedFile.progress = Math.min(100, parseInt(100.0 * evt.loaded / evt.total));
                        }).success(function (data, status, headers, config) {
                            $timeout(function() {
                                $scope.profilePhoto.uploadedFile = null;
                                $scope.profilePhoto.errorFile = null;
                                $scope.profilePhoto.modalDialog.close();

                                $scope.profilePhoto.photoUrl = settings.api.baseUrl + 'public/users/photo/' + $scope.currentUser.username;

                                // Start cropping...
                                $scope.profilePhoto.modalDialog = modal.open({
                                    animation: true,
                                    templateUrl: 'crop_photo_modal.html',
                                    scope: $scope,
                                    backdrop: 'static',
                                    keyboard: false,
                                    size: 'md'
                                });

                                $scope.profilePhoto.modalDialog.result.then(function(confirm) {
                                    $scope.profilePhoto.cropper.x = $scope.profilePhoto.cropper.cropImageLeft;
                                    $scope.profilePhoto.cropper.y = $scope.profilePhoto.cropper.cropImageTop;
                                    $scope.profilePhoto.cropper.w = $scope.profilePhoto.cropper.cropImageWidth;
                                    $scope.profilePhoto.cropper.h = $scope.profilePhoto.cropper.cropImageHeight;
                                    $scope.profilePhoto.cropper.user = $scope.currentUser;

                                    userService.cropProfilePhoto($scope.profilePhoto.cropper).then(function(data) {
                                        // emit event...
                                        $rootScope.$emit('$userPhotoChanged', data);
                                    });
                                });
                            }, 500);
                        });
                    }
                },
                closeUploadFile: function () {
                    $scope.profilePhoto.uploadedFile = null;
                    $scope.profilePhoto.errorFile = null;

                    if ($scope.profilePhoto.modalDialog) {
                        $scope.profilePhoto.modalDialog.close();
                    }
                }
            };

            /**
             * Check if the current user has role [ROLE NAME]
             *
             * @param user
             * @param roleName
             */
            $scope.hasRole = function (user, roleName) {

                if (!user || !roleName || !user.id || !user.roles || user.roles.length <= 0) {
                    return false;
                }

                var ret = false;
                var roles = user.roles;
                angular.forEach(roles, function (role) {
                    if (role.name && role.name.toLowerCase() == roleName.toLowerCase()) {
                        ret = true;
                    }
                });

                return ret;
            };

            /**
             * Student/viewer-only accounts may only sign out from the account menu.
             * A user that also owns another role (staff/admin/manager...) keeps the
             * normal profile actions.
             */
            $scope.canManageOwnProfile = function (user) {
                if (!user || !user.roles || user.roles.length === 0) {
                    return false;
                }

                var restrictedRoles = {
                    ROLE_STUDENT: true,
                    ROLE_VIEWER: true
                };
                var hasKnownRole = false;
                var hasOtherRole = false;

                angular.forEach(user.roles, function (role) {
                    var roleName = role && (role.name || role.authority);
                    if (!roleName) return;

                    hasKnownRole = true;
                    if (!restrictedRoles[String(roleName).toUpperCase()]) {
                        hasOtherRole = true;
                    }
                });

                return hasKnownRole && hasOtherRole;
            };

            /**
             * Check if the current user has any of the given roles
             *
             * @param user
             * @param roleNames
             * @returns {boolean}
             */
            $scope.hasAnyRoles = function (user, roleNames) {

                if (!user || !user.id || !user.roles || user.roles.length <= 0 || !roleNames || roleNames.length <= 0) {
                    return false;
                }

                var ret = false;
                var _roles = user.roles;
                angular.forEach(_roles, function (_role) {
                    if (_role.authority) {
                        angular.forEach(roleNames, function (roleName) {
                            if (roleName) {
                                if (roleName.toLowerCase() == _role.authority.toLowerCase()) {
                                    ret = true;
                                }
                            }
                        });
                    }
                });

                return ret;
            };

            /**
             * Check if the current user has all of the given roles
             *
             * @param user
             * @param roleNames
             * @returns {boolean}
             */
            $scope.hasAllRoles = function (user, roleNames) {

                if (!user || !user.id || !user.roles || user.roles.length <= 0 || !roleNames || roleNames.length <= 0) {
                    return false;
                }

                var _roles = user.roles;
                var inAllRole = true;

                angular.forEach(_roles, function (_role) {
                    if (_role.authority) {
                        angular.forEach(roleNames, function (roleName) {
                            if (roleName) {
                                inAllRole = inAllRole && (roleName.toLowerCase() == _role.authority.toLowerCase());
                            }
                        });
                    }
                });

                return false;
            };

            /**
             * Logout...
             */
            $scope.logout = function () {
                authSession.logout();
                settings.isAdmin = false;
                settings.isViewer = false;
                settings.isFlashCardUser = false;
                settings.isStaff = false;
                settings.isStudentManagerment = false;
                settings.isEducationManagerment = false;
                $rootScope.islogOut = true;
                $state.go('login');
            };
        }
    ]);

    /***
     Layout Partials.
     By default the partials are loaded through AngularJS ng-include directive. In case they loaded in server side(e.g: PHP include function) then below partial
     initialization can be disabled and Layout.init() should be called on page load complete as explained above.
     ***/


    Hrm.controller('ServerRestartMenuController', ['$http', '$window', 'settings', 'toastr',
        function ($http, $window, settings, toastr) {
            var vm = this;
            var endpoint = settings.api.baseUrl + settings.api.apiV1Url + 'system/server-restart';
            vm.actions = [
                {
                    label: 'Reset server', icon: 'fa-power-off', url: endpoint, available: false,
                    confirmation: 'Khởi động lại dịch vụ ứng dụng? Người đang học hoặc chơi có thể bị ngắt kết nối.'
                },
                {
                    label: 'Reset SQL Server', icon: 'fa-database', url: endpoint + '/sql', available: false,
                    confirmation: 'Khởi động lại SQL Server (SQLEXPRESS)? Các ứng dụng dùng chung SQL Server sẽ tạm mất kết nối. Thao tác đang lưu có thể bị gián đoạn.'
                }
            ];
            vm.sending = false;
            vm.disabledReason = 'Đang kiểm tra…';
            $http.get(endpoint, {cache: false}).then(function (response) {
                var data = response.data || {};
                vm.actions[0].available = data.available === true;
                vm.actions[1].available = data.sqlAvailable === true;
                vm.disabledReason = 'Chưa khả dụng';
            }, function () {
                vm.disabledReason = 'Chưa kiểm tra được';
            });
            vm.restart = function (event, action) {
                event.preventDefault();
                if (!action.available || vm.sending || !$window.confirm(action.confirmation)) { return; }
                vm.sending = true;
                $http.post(action.url, {confirmed: true}).then(function (response) {
                    toastr.info(response.data && response.data.message || 'Đã gửi yêu cầu khởi động lại dịch vụ.');
                }, function (error) {
                    if (error.status === 403 || error.status === 503) { action.available = false; }
                    toastr.error(error.data && error.data.message || 'Chưa gửi được yêu cầu khởi động lại.');
                }).finally(function () { vm.sending = false; });
            };
        }]);

    /* Setup Layout Part - Header */
    Hrm.controller('HeaderController', ['$scope', '$state', '$element', '$window', function ($scope, $state, $element, $window) {
        // Bootstrap 3 anchors desktop menus to their button, but does not keep
        // them inside the viewport when a navigation row wraps on a tablet.
        function positionOpenMenus() {
            var viewportWidth = $window.document.documentElement.clientWidth;
            var desktop = $window.matchMedia('(min-width: 768px)').matches;
            var menus = $element[0].querySelectorAll('.learning-login-nav .navbar-nav > li > .dropdown-menu');
            angular.forEach(menus, function (menu) {
                menu.style.removeProperty('--header-dropdown-shift');
                if (!desktop || !menu.parentNode.classList.contains('open')) {
                    return;
                }
                var bounds = menu.getBoundingClientRect();
                var shift = bounds.left < 12 ? 12 - bounds.left :
                    (bounds.right > viewportWidth - 12 ? viewportWidth - 12 - bounds.right : 0);
                menu.style.setProperty('--header-dropdown-shift', shift + 'px');
            });
        }

        $element.on('shown.bs.dropdown', positionOpenMenus);
        $window.addEventListener('resize', positionOpenMenus);
        $window.addEventListener('orientationchange', positionOpenMenus);

        $scope.$on('$includeContentLoaded', function () {
            // Layout.initHeader($state);
            Layout.initContent();
        });

        $scope.$on('$destroy', function () {
            $element.off('shown.bs.dropdown', positionOpenMenus);
            $window.removeEventListener('resize', positionOpenMenus);
            $window.removeEventListener('orientationchange', positionOpenMenus);
            angular.forEach($element[0].querySelectorAll('.learning-login-nav .dropdown-menu'), function (menu) {
                menu.style.removeProperty('--header-dropdown-shift');
            });
        });
    }]);

    /* Setup Layout Part - Sidebar/Page header */
    Hrm.controller('SidebarController', ['$scope', 'settings', function ($scope, settings) {
        $scope.$on('$includeContentLoaded', function () {
            // Layout.initSidebar(); // init sidebar
        });
    }]);

    /* Setup Layout Part - Quick Sidebar */
    Hrm.controller('QuickSidebarController', ['$scope', function ($scope) {
        $scope.$on('$includeContentLoaded', function () {
            setTimeout(function () {
                // QuickSidebar.init(); // init quick sidebar
            }, 2000)
        });
    }]);

    Hrm.controller('PageHeadController', ['$scope', function($scope) {
        $scope.$on('$includeContentLoaded', function() {
            // Demo.init(); // init theme panel
        });
    }]);

    /* Setup Layout Part - Theme Panel */
    Hrm.controller('ThemePanelController', ['$scope', function ($scope) {
        $scope.$on('$includeContentLoaded', function () {
            // ThemeSettings.init(); // init theme panel
        });
    }]);

    /* Setup Layout Part - Footer */
    Hrm.controller('FooterController', ['$scope', 'settings', function ($scope, settings) {
        $scope.$on('$includeContentLoaded', function () {
            Layout.initFooter();
        });
    }]);

})();
