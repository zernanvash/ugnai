package tech.ugnai.probe;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import java.io.IOException;

public final class Probe extends Activity {
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private WebView view;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith(ROOT) && !url.contains("..")) {
                    String mime = url.endsWith(".js") ? "text/javascript" :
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

    @Override protected void onPause() { view.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); view.onResume(); }
    @Override protected void onDestroy() { view.destroy(); super.onDestroy(); }
}
