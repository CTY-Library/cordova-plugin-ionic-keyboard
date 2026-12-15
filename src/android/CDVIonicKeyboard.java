package io.ionic.keyboard;

import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaInterface;
import org.apache.cordova.CordovaPlugin;
import org.apache.cordova.CordovaWebView;
import org.apache.cordova.PluginResult;
import org.json.JSONArray;
import org.json.JSONException;

import android.content.Context;
import android.graphics.Rect;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver.OnGlobalLayoutListener;
import android.view.ViewTreeObserver.OnPreDrawListener;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;

public class CDVIonicKeyboard extends CordovaPlugin {
    private View content;
    private OnGlobalLayoutListener layoutListener;
    private OnPreDrawListener overlayListener;
    private CallbackContext keyboardCallback;
    private int previousHeight;

    @Override
    public void initialize(CordovaInterface cordova, CordovaWebView webView) {
        super.initialize(cordova, webView);
        configureSoftInputMode();
        content = webView.getView();
        if (Build.VERSION.SDK_INT >= 30) {
            installOverlayInsets();
        } else {
            View root = content.getRootView();
            Rect visible = new Rect();
            layoutListener = () -> {
                root.getWindowVisibleDisplayFrame(visible);
                int height = root.getHeight() - visible.bottom;
                notifyKeyboard(height > 100 * root.getResources().getDisplayMetrics().density ? height : 0);
            };
            content.getViewTreeObserver().addOnGlobalLayoutListener(layoutListener);
        }
    }

    @android.annotation.TargetApi(30)
    private void installOverlayInsets() {
        final boolean edgeToEdge = preferences.getBoolean("AndroidEdgeToEdge", false)
                || preferences.getBoolean("Fullscreen", false);
        // Cordova 15 writes the IME margin during inset dispatch. Other plugins can
        // replace inset listeners, so inspect the final WebView layout instead.
        overlayListener = () -> {
            WindowInsets insets = content.getRootWindowInsets();
            if (insets == null) {
                return true;
            }
            int ime = insets.getInsets(WindowInsets.Type.ime()).bottom;
            notifyKeyboard(ime);
            if (ime == 0 || !(content.getLayoutParams() instanceof ViewGroup.MarginLayoutParams)) {
                return true;
            }
            ViewGroup.MarginLayoutParams params = (ViewGroup.MarginLayoutParams) content.getLayoutParams();
            if (params.bottomMargin != ime) {
                return true;
            }
            int bottom = edgeToEdge ? 0 : insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()).bottom;
            if (ime <= bottom) {
                return true;
            }
            params.bottomMargin = bottom;
            content.setLayoutParams(params);
            return false;
        };
        content.getViewTreeObserver().addOnPreDrawListener(overlayListener);
    }

    private void notifyKeyboard(int heightPx) {
        if (keyboardCallback == null) {
            return;
        }
        int height = (int) (heightPx / content.getResources().getDisplayMetrics().density);
        if (height == previousHeight) {
            return;
        }
        previousHeight = height;
        Log.d("CDVIonicKeyboard", "imePx=" + heightPx + " webViewHeight=" + content.getHeight());
        PluginResult result = new PluginResult(PluginResult.Status.OK, height > 0 ? "S" + height : "H");
        result.setKeepCallback(true);
        keyboardCallback.sendPluginResult(result);
    }

    private void configureSoftInputMode() {
        Window window = cordova.getActivity().getWindow();
        int existingMode = window.getAttributes().softInputMode;
        int preservedStateMode = existingMode & ~WindowManager.LayoutParams.SOFT_INPUT_MASK_ADJUST;
        window.setSoftInputMode(
                preservedStateMode | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
        );
    }

    public boolean execute(String action, JSONArray args, final CallbackContext callbackContext) throws JSONException {
        if ("hide".equals(action)) {
            cordova.getThreadPool().execute(new Runnable() {
                public void run() {
                    //http://stackoverflow.com/a/7696791/1091751
                    InputMethodManager inputManager = (InputMethodManager) cordova.getActivity().getSystemService(Context.INPUT_METHOD_SERVICE);
                    View v = cordova.getActivity().getCurrentFocus();

                    if (v == null) {
                        callbackContext.error("No current focus");
                    } else {
                        inputManager.hideSoftInputFromWindow(v.getWindowToken(), InputMethodManager.HIDE_NOT_ALWAYS);
                        callbackContext.success(); // Thread-safe.
                    }
                }
            });
            return true;
        }
        if ("show".equals(action)) {
            cordova.getThreadPool().execute(new Runnable() {
                public void run() {
                    ((InputMethodManager) cordova.getActivity().getSystemService(Context.INPUT_METHOD_SERVICE)).toggleSoftInput(0, InputMethodManager.HIDE_IMPLICIT_ONLY);
                    callbackContext.success(); // Thread-safe.
                }
            });
            return true;
        }
        if ("init".equals(action)) {
            cordova.getActivity().runOnUiThread(() -> {
                if (content == null) {
                    callbackContext.error("Keyboard plugin destroyed");
                    return;
                }
                keyboardCallback = callbackContext;
                previousHeight = 0;
                if (Build.VERSION.SDK_INT >= 30) {
                    content.invalidate();
                } else {
                    layoutListener.onGlobalLayout();
                }
            });
            return true;
        }
        return false;  // Returning false results in a "MethodNotFound" error.
    }

    @Override
    public void onReset() {
        keyboardCallback = null;
    }

    @Override
    public void onDestroy() {
        if (content != null && content.getViewTreeObserver().isAlive()) {
            if (Build.VERSION.SDK_INT >= 30) {
                content.getViewTreeObserver().removeOnPreDrawListener(overlayListener);
            } else {
                content.getViewTreeObserver().removeOnGlobalLayoutListener(layoutListener);
            }
        }
        keyboardCallback = null;
        overlayListener = null;
        layoutListener = null;
        content = null;
    }

}
