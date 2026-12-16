var argscheck = require('cordova/argscheck'),
    utils = require('cordova/utils'),
    exec = require('cordova/exec'),
    channel = require('cordova/channel');

var Keyboard = function () {};

function installKeyboardOverlay() {
    if (window.top === window && navigator.virtualKeyboard &&
            typeof navigator.virtualKeyboard.overlaysContent === 'boolean') {
        navigator.virtualKeyboard.overlaysContent = true;
    }

    var app;
    var width;
    var height;
    var original;
    var observer;
    var focused = false;
    var visible = false;

    function logLayout(reason) {
        console.debug('CDVIonicKeyboard ' + reason +
            ' viewport=' + window.innerWidth + 'x' + window.innerHeight +
            ' visual=' + (window.visualViewport && window.visualViewport.height) +
            ' app=' + (app && app.offsetHeight) + ' baseline=' + height +
            ' scrollY=' + window.scrollY);
    }

    function restore() {
        if (original) {
            if (app.style.minHeight === height + 'px') {
                app.style.setProperty('min-height', original.value, original.priority);
            }
            if (original.anchor && app.style.position === 'fixed') {
                app.style.setProperty('position', original.position, original.positionPriority);
            }
            original = null;
            if (observer) {
                observer.observe(app);
            }
        }
    }

    function measure() {
        var current = document.querySelector('ion-app');
        if (app !== current) {
            restore();
            if (observer) {
                observer.disconnect();
            }
            app = current;
            if (app && observer) {
                observer.observe(app);
            }
        }
        width = window.innerWidth;
        height = app && app.offsetHeight;
    }

    function update() {
        if (window.innerWidth !== width || !app || !app.isConnected || (!visible && !focused)) {
            restore();
            measure();
            return;
        }
        if (!original && height > 0) {
            logLayout('lock-before-resize');
            if (observer) {
                observer.disconnect();
            }
            original = {
                value: app.style.minHeight,
                priority: app.style.getPropertyPriority('min-height'),
                anchor: window.getComputedStyle(app).position === 'absolute',
                position: app.style.position,
                positionPriority: app.style.getPropertyPriority('position')
            };
            // An oversized absolute root lets WebView scroll the entire document
            // to the focused input, moving the footer by the keyboard height.
            if (original.anchor) {
                app.style.setProperty('position', 'fixed', 'important');
            }
            app.style.setProperty('min-height', height + 'px', 'important');
        }
    }

    if (window.ResizeObserver) {
        observer = new ResizeObserver(update);
    }
    measure();
    function prepareOverlay(event) {
        var target = event.composedPath ? event.composedPath()[0] : event.target;
        if (!target.matches || target.inputMode === 'none' || target.readOnly || target.disabled) {
            return;
        }
        if (!target.isContentEditable && !target.matches('textarea') &&
                !(target.matches('input') && /^(text|search|tel|url|email|password|number)$/.test(target.type))) {
            return;
        }
        if (!visible && !focused && !original) {
            measure();
        }
        focused = true;
        update();
    }

    // Lock before the first IME animation frame, not after a resize notification.
    document.addEventListener('focus', prepareOverlay, true);
    document.addEventListener('pointerdown', function (event) {
        // Android Back can dismiss the IME without blurring the input.
        var target = event.composedPath ? event.composedPath()[0] : event.target;
        if (target.matches && target.matches(':focus')) {
            prepareOverlay(event);
        }
    }, true);
    document.addEventListener('focusout', function () {
        if (!focused) {
            return;
        }
        focused = false;
        // A focus transfer between editors should not reset the baseline.
        window.requestAnimationFrame(function () {
            if (!visible && !focused) {
                restore();
                measure();
            }
        });
    });
    window.addEventListener('resize', update);
    return function (showing) {
        visible = showing;
        logLayout(showing ? 'show' : 'hide');
        if (visible) {
            update();
        } else {
            focused = false;
            restore();
            measure();
        }
    };
}

Keyboard.fireOnShow = function (height) {
    Keyboard.isVisible = true;
    cordova.fireWindowEvent('keyboardDidShow', {
        'keyboardHeight': height
    });

    // To support the keyboardAttach directive listening events
    // inside Ionic's main bundle
    cordova.fireWindowEvent('native.keyboardshow', {
        'keyboardHeight': height
    });
};

Keyboard.fireOnHide = function () {
    Keyboard.isVisible = false;
    cordova.fireWindowEvent('keyboardDidHide');

    // To support the keyboardAttach directive listening events
    // inside Ionic's main bundle
    cordova.fireWindowEvent('native.keyboardhide');
};

Keyboard.fireOnHiding = function () {
    cordova.fireWindowEvent('keyboardWillHide');
};

Keyboard.fireOnShowing = function (height) {
    cordova.fireWindowEvent('keyboardWillShow', {
        'keyboardHeight': height
    });
};

Keyboard.hideFormAccessoryBar = Keyboard.hideKeyboardAccessoryBar = function (hide) {
    console.warn("Keyboard.hideKeyboardAccessoryBar() not supported in Android");
};

Keyboard.hide = function () {
    exec(null, null, "CDVIonicKeyboard", "hide", []);
};

Keyboard.show = function () {
    exec(null, null, "CDVIonicKeyboard", "show", []);
};

Keyboard.disableScroll = function (disable) {
    console.warn("Keyboard.disableScroll() not supported in Android");
};

Keyboard.setResizeMode = function (mode) {
    console.warn("Keyboard.setResizeMode() not supported in Android");
}

Keyboard.setKeyboardStyle = function(style) {
    console.warn("Keyboard.setKeyboardStyle() not supported in Android");
};

channel.onCordovaReady.subscribe(function () {
    var setOverlayVisible = installKeyboardOverlay();
    exec(success, null, 'CDVIonicKeyboard', 'init', []);

    function success(msg) {
        var action = msg.charAt(0);
        if (action === 'S') {
            var keyboardHeight = parseInt(msg.substr(1));
            setOverlayVisible(true);
            Keyboard.fireOnShowing(keyboardHeight);
            Keyboard.fireOnShow(keyboardHeight);

        } else if (action === 'H') {
            setOverlayVisible(false);
            Keyboard.fireOnHiding();
            Keyboard.fireOnHide();
        }
    }
});


Keyboard.isVisible = false;

module.exports = Keyboard;
