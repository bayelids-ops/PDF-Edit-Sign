package com.pdfsign.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hosts the PDF-sign web app (app/src/main/assets/www) in a WebView.
 * The page is served from https://appassets.androidplatform.net so fetch(), WebAssembly
 * and IndexedDB behave as on a normal website. Saving goes through AndroidBridge.save().
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/www/index.html";
    private static final int REQ_PICK = 1;
    private static final int REQ_SAVE = 2;
    private static final int MAX_OPEN_BYTES = 80 * 1024 * 1024;

    private WebView web;
    private ValueCallback<Uri[]> pickCallback;
    private byte[] pendingSave;
    private byte[] pendingOpen;
    private String pendingOpenName;
    /** The file the page is about to fetch from /open/<openId>. Read on a WebView thread. */
    private volatile byte[] openBytes;
    private volatile int openId;
    private boolean pageReady;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost()) && ("/open/" + openId).equals(u.getPath())) {
                    byte[] b = openBytes;
                    openBytes = null;
                    if (b != null) return new WebResourceResponse("application/pdf", null, new ByteArrayInputStream(b));
                }
                return loader.shouldInterceptRequest(u);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                deliverPendingOpen();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pickCallback != null) pickCallback.onReceiveValue(null);
                pickCallback = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mimeFor(params.getAcceptTypes()));
                try {
                    startActivityForResult(Intent.createChooser(i, null), REQ_PICK);
                } catch (ActivityNotFoundException e) {
                    pickCallback = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.loadUrl(START);
        handleIntent(getIntent());
    }

    /** The page's accept="" lists, mapped to one Android mime type. */
    private static String mimeFor(String[] accept) {
        String all = accept == null ? "" : String.join(",", accept).toLowerCase();
        if (all.contains("pdf")) return "application/pdf";
        if (all.contains("image")) return "image/*";
        return "*/*"; // fonts: Android has no reliable font mime type
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(intent.getAction())) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(intent.getAction())) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return;
        final Uri u = uri;
        io.execute(() -> {
            try (InputStream in = getContentResolver().openInputStream(u)) {
                if (in == null) throw new Exception("no stream");
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] chunk = new byte[64 * 1024];
                int n;
                while ((n = in.read(chunk)) > 0) {
                    buf.write(chunk, 0, n);
                    if (buf.size() > MAX_OPEN_BYTES) throw new Exception("too large");
                }
                byte[] data = buf.toByteArray();
                String name = displayName(u);
                main.post(() -> {
                    pendingOpen = data;
                    pendingOpenName = name;
                    deliverPendingOpen();
                });
            } catch (Exception e) {
                main.post(() -> Toast.makeText(this, "לא הצלחתי לפתוח את הקובץ", Toast.LENGTH_LONG).show());
            }
        });
    }

    private String displayName(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) return n;
            }
        } catch (Exception ignored) { }
        String last = u.getLastPathSegment();
        return last != null ? last : "document.pdf";
    }

    private void deliverPendingOpen() {
        if (!pageReady || pendingOpen == null) return;
        openBytes = pendingOpen;
        openId++;
        String js = "window.__openFromUrl&&window.__openFromUrl('/open/" + openId + "'," + JSONObject.quote(pendingOpenName) + ")";
        pendingOpen = null;
        pendingOpenName = null;
        web.evaluateJavascript(js, null);
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_PICK) {
            if (pickCallback != null) {
                Uri[] picked = null;
                if (result == RESULT_OK && data != null && data.getData() != null) picked = new Uri[]{data.getData()};
                pickCallback.onReceiveValue(picked);
                pickCallback = null;
            }
        } else if (req == REQ_SAVE) {
            final byte[] bytes = pendingSave;
            pendingSave = null;
            if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) {
                savedResult(false);
                return;
            }
            final Uri target = data.getData();
            io.execute(() -> {
                boolean ok;
                try (OutputStream out = getContentResolver().openOutputStream(target, "wt")) {
                    if (out == null) throw new Exception("no stream");
                    out.write(bytes);
                    ok = true;
                } catch (Exception e) {
                    ok = false;
                }
                final boolean done = ok;
                main.post(() -> {
                    if (!done) Toast.makeText(this, "השמירה נכשלה", Toast.LENGTH_LONG).show();
                    savedResult(done);
                });
            });
        }
    }

    private void savedResult(boolean ok) {
        web.evaluateJavascript("window.__androidSaved&&window.__androidSaved(" + ok + ")", null);
    }

    @Override
    public void onBackPressed() {
        // the page closes a dialog, the search or the signing view first; otherwise leave the app
        web.evaluateJavascript(
                "!!(window.__back&&window.__back())",
                v -> { if (!"true".equals(v)) finish(); });
    }

    @Override
    protected void onDestroy() {
        io.shutdown();
        web.destroy();
        super.onDestroy();
    }

    private class Bridge {
        @JavascriptInterface
        public void save(String filename, String b64) {
            final byte[] bytes;
            try {
                bytes = Base64.decode(b64, Base64.DEFAULT);
            } catch (Exception e) {
                main.post(() -> savedResult(false));
                return;
            }
            main.post(() -> {
                pendingSave = bytes;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(filename.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
                i.putExtra(Intent.EXTRA_TITLE, filename);
                try {
                    startActivityForResult(i, REQ_SAVE);
                } catch (ActivityNotFoundException e) {
                    pendingSave = null;
                    savedResult(false);
                }
            });
        }
    }
}
