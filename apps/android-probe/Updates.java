package tech.ugnai.probe;

import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import javax.net.ssl.HttpsURLConnection;

final class Updates {
    private static final String REPO = "zernanvash/ugnai";
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private final Probe app;
    private boolean busy, waiting, closed;
    private File ready;
    private AlertDialog dialog;

    Updates(Probe app) { this.app = app; }

    private boolean visible() {
        return !closed && !app.isFinishing() && app.hasWindowFocus();
    }

    void close() {
        closed = true;
        if (dialog != null) dialog.dismiss();
    }

    private void toast(String text) {
        Toast.makeText(app, text, Toast.LENGTH_SHORT).show();
    }

    void check(boolean manual) {
        if (busy) { if (manual) toast("Checking for updates..."); return; }
        busy = true;
        if (manual) toast("Checking GitHub...");
        IO.execute(() -> {
            try {
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                fetch("https://api.github.com/repos/" + REPO + "/releases/latest", body, 512*1024);
                JSONObject release = new JSONObject(body.toString("UTF-8"));
                String tag = release.getString("tag_name");
                if (!tag.matches("android-[1-9][0-9]{0,8}")) throw new IOException();
                int code = Integer.parseInt(tag.substring(8));
                PackageManager pm = app.getPackageManager();
                PackageInfo installed = pm.getPackageInfo(app.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                if (code <= installed.getLongVersionCode()) {
                    done(manual, "You have the latest build.");
                    return;
                }
                JSONArray assets = release.getJSONArray("assets");
                JSONObject apk = null;
                for (int i=0; i<assets.length(); i++) {
                    JSONObject item = assets.getJSONObject(i);
                    if ("UGNAI.apk".equals(item.getString("name"))) apk = item;
                }
                if (apk == null) throw new IOException();
                int size = apk.getInt("size");
                String digest = apk.getString("digest");
                if (size <= 0 || size > 64*1024*1024 || !digest.matches("sha256:[a-f0-9]{64}")) throw new IOException();
                String notes = release.optString("body", "");
                String summary = notes.substring(0, Math.min(400, notes.length()));
                app.runOnUiThread(() -> {
                    busy = false;
                    if (!visible()) return;
                    app.onDictionary(() -> {
                        dialog = new AlertDialog.Builder(app).setTitle("UGN.AI update available")
                            .setMessage("Build " + code + " / " + (size+999999)/1000000 + " MB\n\n" + summary)
                            .setNegativeButton("Later", null)
                            .setPositiveButton("Download", (d,w) -> download(installed,tag,code,size,digest)).show();
                    }, manual);
                });
            } catch (Exception e) { done(manual, "Could not check GitHub. Try again later."); }
        });
    }

    private void done(boolean notify, String message) {
        app.runOnUiThread(() -> {
            busy = false;
            if (notify && visible()) toast(message);
        });
    }

    private void download(PackageInfo installed, String tag, int code, int size, String digest) {
        busy = true;
        dialog = new AlertDialog.Builder(app).setTitle("Downloading update")
            .setMessage("Checking file and app signature...").setCancelable(false).show();
        IO.execute(() -> {
            File file = new File(app.getCacheDir(), tag + ".apk");
            try {
                MessageDigest hash = MessageDigest.getInstance("SHA-256");
                try (OutputStream out = new java.security.DigestOutputStream(new FileOutputStream(file),hash)) {
                    fetch("https://github.com/" + REPO + "/releases/download/" + tag + "/UGNAI.apk", out, size);
                }
                StringBuilder actual = new StringBuilder("sha256:");
                for (byte b : hash.digest()) actual.append(String.format("%02x", b & 255));
                if (file.length() != size || !digest.equals(actual.toString())) throw new IOException();
                PackageInfo candidate = app.getPackageManager().getPackageArchiveInfo(file.getPath(),
                    PackageManager.GET_SIGNING_CERTIFICATES);
                if (candidate == null || !installed.packageName.equals(candidate.packageName)
                    || candidate.getLongVersionCode() != code || code <= installed.getLongVersionCode()
                    || !Arrays.equals(installed.signingInfo.getApkContentsSigners(),
                                      candidate.signingInfo.getApkContentsSigners())) throw new IOException();
                app.runOnUiThread(() -> {
                    busy = false;
                    if (closed) return;
                    dialog.dismiss();
                    ready = file;
                    if (!app.isFinishing() && app.isResumedForUpdate()) install();
                });
            } catch (Exception e) {
                file.delete();
                app.runOnUiThread(() -> {
                    busy = false;
                    if (closed) return;
                    dialog.dismiss();
                    toast("Download or verification failed. Tap Updates to retry.");
                });
            }
        });
    }

    void resume() {
        if (waiting) {
            waiting = false;
            if (!app.getPackageManager().canRequestPackageInstalls()) {
                toast("Install permission declined. Your current app still works.");
                ready = null;
            }
        }
        if (ready != null) install();
    }

    private void install() {
        try {
            if (!app.getPackageManager().canRequestPackageInstalls()) {
                dialog = new AlertDialog.Builder(app).setTitle("Allow updates from UGN.AI")
                    .setMessage("Enable Allow from this source in Android settings, then return to confirm installation.")
                    .setNegativeButton("Later", (d,w) -> ready = null)
                    .setCancelable(false)
                    .setPositiveButton("Settings", (d,w) -> {
                        try {
                            waiting = true;
                            app.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + app.getPackageName())));
                        } catch (RuntimeException e) { waiting = false; ready = null; toast("Settings unavailable."); }
                    }).show();
                return;
            }
            Uri uri = Uri.parse("content://" + app.getPackageName() + ".updates/" + ready.getName());
            ready = null;
            app.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (RuntimeException e) { ready = null; toast("Android installer unavailable."); }
    }

    private static void fetch(String address, OutputStream out, int limit) throws IOException {
        URL url = new URL(address);
        for (int redirect=0; redirect<4; redirect++) {
            if (!"https".equals(url.getProtocol()) || url.getUserInfo()!=null || url.getPort()!=-1 ||
                !Arrays.asList("api.github.com","github.com","release-assets.githubusercontent.com",
                    "objects.githubusercontent.com").contains(url.getHost())) throw new IOException();
            HttpsURLConnection c = (HttpsURLConnection)url.openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                c.setRequestProperty("User-Agent","UGNAI-Android");
                int status = c.getResponseCode();
                if (status >= 300 && status < 400) {
                    url = new URL(url,c.getHeaderField("Location"));
                    continue;
                }
                if (status != 200) throw new IOException();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[16384];
                    for (int n; (n=in.read(buf))!=-1;) {
                        if ((limit-=n)<0) throw new IOException();
                        out.write(buf,0,n);
                    }
                }
                return;
            } finally { c.disconnect(); }
        }
        throw new IOException();
    }
}
