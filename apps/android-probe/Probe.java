package tech.ugnai.probe;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import java.io.IOException;

public final class Probe extends Activity {
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private WebView view;
    private Updates updates;
    boolean isResumedForUpdate() { return resumed; }

    void onDictionary(Runnable action, boolean manual) {
        if (view == null) return;
        view.evaluateJavascript("!document.getElementById('library').hidden", result -> {
            if (!resumed || view == null || isFinishing()) return;
            if ("true".equals(result)) action.run();
            else if (manual) android.widget.Toast.makeText(this, "Return to the dictionary to update.",
                android.widget.Toast.LENGTH_SHORT).show();
        });
    }
    private static final String CAMERA = android.Manifest.permission.CAMERA;
    private static final int CAMERA_REQUEST = 17;
    private PermissionRequest pending;
    private boolean resumed, asking;

    private boolean allowed(PermissionRequest request) {
        String[] resources = request.getResources();
        return view != null && ROOT.equals(request.getOrigin().toString()) && (ROOT + "index.html").equals(view.getUrl())
            && resources.length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]);
    }

    private void resolve(boolean accept) {
        PermissionRequest request = pending;
        pending = null;
        if (request == null) return;
        if (accept && allowed(request) && checkSelfPermission(CAMERA) == 0)
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else request.deny();
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code != CAMERA_REQUEST) return;
        asking = false;
        if (results.length != 1 || results[0] != 0) resolve(false);
        else if (resumed) resolve(true);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if ("tech.ugnai.preview".equals(getPackageName())) updates = new Updates(this);
        view = new WebView(this);
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!resumed || asking || pending != null || !allowed(request)) {
                    request.deny();
                    return;
                }
                pending = request;
                if (checkSelfPermission(CAMERA) == 0) resolve(true);
                else {
                    asking = true;
                    requestPermissions(new String[]{CAMERA}, CAMERA_REQUEST);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pending == request) pending = null;
            }
        });
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView failed, RenderProcessGoneDetail detail) {
                // A dead WebView cannot be reused. Restart only on explicit input.
                if (failed != view) return true;
                pending = null;
                view = null;
                android.widget.Button retry = new android.widget.Button(Probe.this);
                retry.setText("Display interrupted. Reopen dictionary");
                retry.setOnClickListener(button -> recreate());
                setContentView(retry);
                failed.destroy();
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (updates != null && (ROOT + "index.html").equals(url)) updates.check(false);
                // Software GL on the remote AVD can crash during GPU inference.
                if ("ranchu".equals(android.os.Build.HARDWARE) && (ROOT + "index.html").equals(url)) {
                    v.evaluateJavascript("document.getElementById('mode').value='CPU'", null);
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                if (updates != null && request.isForMainFrame() && request.hasGesture()
                    && (ROOT + "updates").equals(request.getUrl().toString())) updates.check(true);
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith(ROOT) && !url.contains("..")) {
                    String mime = url.endsWith(".js") ? "text/javascript" :
                        url.endsWith(".wasm") ? "application/wasm" :
                        url.endsWith(".html") ? "text/html" : "application/octet-stream";
                    try {
                        return new WebResourceResponse(mime, null, getAssets().open(url.substring(ROOT.length())));
                    } catch (IOException missing) { /* Return a local error below. */ }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Missing", null, null);
            }
        });
        setContentView(view);
        view.loadUrl(ROOT + "index.html");
    }

    @Override public void onBackPressed() {
        if (view == null) { super.onBackPressed(); return; }
        view.evaluateJavascript("window.probeBack?.()", result -> {
            if (!"true".equals(result) && resumed) super.onBackPressed();
        });
    }

    private void release() {
        resolve(false);
        if (view != null) view.evaluateJavascript("window.stopPractice?.()", null);
    }

    @Override protected void onPause() {
        resumed = false;
        // The Android permission dialog itself pauses the Activity.
        if (!asking) release();
        if (view != null) view.onPause();
        super.onPause();
    }
    @Override protected void onStop() { release(); super.onStop(); }
    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (updates != null) updates.resume();
        if (view != null) view.onResume();
        if (!asking) resolve(true);
    }
    @Override protected void onDestroy() { if (updates != null) updates.close(); resolve(false); if (view != null) view.destroy(); super.onDestroy(); }
}
