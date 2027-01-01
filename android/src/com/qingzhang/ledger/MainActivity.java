package com.qingzhang.ledger;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private static final String APP_HOST = "appassets.local";
    private static final String DATA_FILE = "ledger_data.json";
    private static final String GITHUB_LATEST_API = "https://api.github.com/repos/augenstern798-dot/qingledger/releases/latest";
    private static final int REQ_EXPORT_FILE = 1001;
    private static final int REQ_IMPORT_JSON = 1002;
    private static final int REQ_UNKNOWN_SOURCES = 1003;

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private WebView webView;
    private boolean pageLoaded = false;
    private int lastSafeTopDp = 0;
    private int lastSafeBottomDp = 0;
    private long lastBackPressMs = 0L;
    private String pendingExportContent = null;
    private boolean pendingInstallAfterPermission = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        setupEdgeToEdge();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#F5F3EE"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMediaPlaybackRequiresUserGesture(false);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equals(uri.getHost())) {
                    String path = uri.getPath();
                    if (path == null || path.isEmpty() || "/".equals(path)) {
                        path = "/index.html";
                    }
                    String assetPath = path.startsWith("/") ? path.substring(1) : path;
                    try {
                        InputStream is = getAssets().open(assetPath);
                        return new WebResourceResponse(guessMimeType(path), "UTF-8", is);
                    } catch (IOException e) {
                        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                return uri == null || !APP_HOST.equals(uri.getHost());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                pushSafeAreas();
            }
        });

        setContentView(webView);
        attachInsetsListener(webView);
        registerBackHandler();

        webView.loadUrl("https://" + APP_HOST + "/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pendingInstallAfterPermission) {
            pendingInstallAfterPermission = false;
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                launchApkInstaller();
            }
        }
    }

    @Override
    protected void onDestroy() {
        ioExecutor.shutdownNow();
        super.onDestroy();
    }

    private void setupEdgeToEdge() {
        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
        } else {
            @SuppressWarnings("deprecation")
            int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            window.getDecorView().setSystemUiVisibility(flags);
        }
    }

    private void attachInsetsListener(View target) {
        target.setOnApplyWindowInsetsListener((v, insets) -> {
            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) density = 1f;

            int topPx;
            int bottomPx;
            int imeBottom = 0;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                topPx = bars.top;
                imeBottom = Math.max(0, ime.bottom);
                bottomPx = imeBottom > 0 ? 0 : bars.bottom;
            } else {
                @SuppressWarnings("deprecation")
                int sysTop = insets.getSystemWindowInsetTop();
                @SuppressWarnings("deprecation")
                int sysBottom = insets.getSystemWindowInsetBottom();
                topPx = sysTop;
                bottomPx = sysBottom;
            }

            v.setPadding(0, 0, 0, imeBottom);
            lastSafeTopDp = Math.round(topPx / density);
            lastSafeBottomDp = Math.round(bottomPx / density);
            pushSafeAreas();
            return insets;
        });
        target.requestApplyInsets();
    }

    private void pushSafeAreas() {
        if (!pageLoaded || webView == null) return;
        String js = "if(window.__setSafeArea){window.__setSafeArea("
                + lastSafeTopDp + "," + lastSafeBottomDp + ");}";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private void registerBackHandler() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::handleBackNavigation
            );
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            handleBackNavigation();
        } else {
            super.onBackPressed();
        }
    }

    private void handleBackNavigation() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "(function(){ return window.__onAndroidBack ? window.__onAndroidBack() : 'exit'; })()",
                value -> {
                    if (value != null && value.contains("handled")) {
                        return;
                    }
                    long now = System.currentTimeMillis();
                    if (now - lastBackPressMs < 2000L) {
                        finish();
                    } else {
                        lastBackPressMs = now;
                        Toast.makeText(MainActivity.this, "再按一次退出清账", Toast.LENGTH_SHORT).show();
                    }
                }
        );
    }

    @SuppressWarnings("deprecation")
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_UNKNOWN_SOURCES) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                pendingInstallAfterPermission = false;
                launchApkInstaller();
            }
            return;
        }
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            pendingExportContent = null;
            return;
        }
        Uri uri = data.getData();

        if (requestCode == REQ_EXPORT_FILE) {
            String content = pendingExportContent;
            pendingExportContent = null;
            if (content == null) return;
            try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                if (os != null) {
                    os.write(content.getBytes(StandardCharsets.UTF_8));
                    os.flush();
                    notifyExportDone("文件已保存成功");
                }
            } catch (IOException e) {
                notifyExportDone("保存失败：" + e.getMessage());
            }
        } else if (requestCode == REQ_IMPORT_JSON) {
            try (InputStream is = getContentResolver().openInputStream(uri)) {
                if (is != null) {
                    String text = readStreamUtf8(is);
                    String quoted = JSONObject.quote(text);
                    webView.post(() -> webView.evaluateJavascript(
                            "if(window.__onImportedJson){window.__onImportedJson(" + quoted + ");}",
                            null
                    ));
                }
            } catch (IOException e) {
                notifyExportDone("读取备份文件失败");
            }
        }
    }

    private String getCurrentVersionName() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName != null ? pi.versionName : "1.1.0";
        } catch (Exception e) {
            return "1.1.0";
        }
    }

    private static int compareVersions(String remote, String local) {
        String r = remote == null ? "" : remote.trim().replaceFirst("^[vV]", "");
        String l = local == null ? "" : local.trim().replaceFirst("^[vV]", "");
        String[] rp = r.split("[^0-9]+");
        String[] lp = l.split("[^0-9]+");
        int max = Math.max(rp.length, lp.length);
        for (int i = 0; i < max; i++) {
            int rv = (i < rp.length && !rp[i].isEmpty()) ? safeParseInt(rp[i]) : 0;
            int lv = (i < lp.length && !lp[i].isEmpty()) ? safeParseInt(lp[i]) : 0;
            if (rv != lv) return Integer.compare(rv, lv);
        }
        return 0;
    }

    private static int safeParseInt(String s) {
        try {
            return Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private HttpURLConnection openFollowingRedirects(String urlStr, String accept) throws IOException {
        String current = urlStr;
        for (int hops = 0; hops < 6; hops++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(20000);
            conn.setRequestProperty("User-Agent", "QingLedger-Android/" + getCurrentVersionName());
            if (accept != null) {
                conn.setRequestProperty("Accept", accept);
            }
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Empty redirect location");
                }
                current = loc;
                continue;
            }
            return conn;
        }
        throw new IOException("Too many redirects");
    }

    private void launchApkInstaller() {
        runOnUiThread(() -> {
            File apk = new File(getCacheDir(), ApkFileProvider.APK_NAME);
            if (!apk.exists()) {
                notifyUpdateDownloadResult(false, "安装包未找到，请重试");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
                pendingInstallAfterPermission = true;
                Toast.makeText(this, "请允许「清账」安装更新包，开启后自动继续", Toast.LENGTH_LONG).show();
                try {
                    Intent perm = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName()));
                    //noinspection deprecation
                    startActivityForResult(perm, REQ_UNKNOWN_SOURCES);
                } catch (Exception e) {
                    pendingInstallAfterPermission = false;
                    notifyUpdateDownloadResult(false, "请在系统设置中允许安装未知应用");
                }
                return;
            }
            try {
                Intent install = new Intent(Intent.ACTION_VIEW);
                install.setDataAndType(ApkFileProvider.CONTENT_URI, "application/vnd.android.package-archive");
                install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(install);
                notifyUpdateDownloadResult(true, "已拉起系统安装界面");
            } catch (Exception e) {
                notifyUpdateDownloadResult(false, "无法拉起安装器：" + e.getMessage());
            }
        });
    }

    private void notifyExportDone(String message) {
        if (webView == null) return;
        String quoted = JSONObject.quote(message);
        webView.post(() -> webView.evaluateJavascript(
                "if(window.__onExportDone){window.__onExportDone(" + quoted + ");}",
                null
        ));
    }

    private void notifyUpdateCheck(JSONObject payload) {
        if (webView == null) return;
        String quoted = JSONObject.quote(payload.toString());
        webView.post(() -> webView.evaluateJavascript(
                "if(window.__onUpdateCheckResult){window.__onUpdateCheckResult(" + quoted + ");}",
                null
        ));
    }

    private void notifyUpdateProgress(int pct) {
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "if(window.__onUpdateDownloadProgress){window.__onUpdateDownloadProgress(" + pct + ");}",
                null
        ));
    }

    private void notifyUpdateDownloadResult(boolean ok, String msg) {
        if (webView == null) return;
        String quoted = JSONObject.quote(msg != null ? msg : "");
        webView.post(() -> webView.evaluateJavascript(
                "if(window.__onUpdateDownloadResult){window.__onUpdateDownloadResult(" + ok + "," + quoted + ");}",
                null
        ));
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private static String readStreamUtf8(InputStream is) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) {
            baos.write(buf, 0, n);
        }
        return baos.toString(StandardCharsets.UTF_8.name());
    }

    private class AndroidBridge {

        @JavascriptInterface
        public String getAppVersion() {
            return getCurrentVersionName();
        }

        @JavascriptInterface
        public void checkForUpdate(boolean manual) {
            ioExecutor.execute(() -> {
                JSONObject out = new JSONObject();
                try {
                    out.put("manual", manual);
                    out.put("hasUpdate", false);
                    HttpURLConnection conn = openFollowingRedirects(GITHUB_LATEST_API, "application/vnd.github+json");
                    int code = conn.getResponseCode();
                    if (code != 200) {
                        conn.disconnect();
                        out.put("error", "GitHub HTTP " + code);
                        notifyUpdateCheck(out);
                        return;
                    }
                    String body;
                    try (InputStream is = conn.getInputStream()) {
                        body = readStreamUtf8(is);
                    } finally {
                        conn.disconnect();
                    }

                    JSONObject rel = new JSONObject(body);
                    String tag = rel.optString("tag_name", "");
                    String htmlUrl = rel.optString("html_url", "");
                    String notes = rel.optString("body", "");
                    String apkUrl = "";
                    long apkSize = 0L;

                    JSONArray assets = rel.optJSONArray("assets");
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject asset = assets.getJSONObject(i);
                            String name = asset.optString("name", "");
                            if (name.toLowerCase().endsWith(".apk")) {
                                apkUrl = asset.optString("browser_download_url", "");
                                apkSize = asset.optLong("size", 0L);
                                break;
                            }
                        }
                    }

                    String localVer = getCurrentVersionName();
                    boolean newer = !tag.isEmpty() && !apkUrl.isEmpty() && compareVersions(tag, localVer) > 0;
                    out.put("hasUpdate", newer);
                    out.put("version", tag);
                    out.put("htmlUrl", htmlUrl);
                    out.put("apkUrl", apkUrl);
                    out.put("size", apkSize);
                    out.put("notes", notes);
                    notifyUpdateCheck(out);
                } catch (Exception e) {
                    try {
                        out.put("error", "无法连接更新服务");
                    } catch (Exception ignored) {
                    }
                    notifyUpdateCheck(out);
                }
            });
        }

        @JavascriptInterface
        public void downloadAndInstallUpdate(String apkUrl) {
            if (apkUrl == null || !apkUrl.startsWith("https://")) {
                notifyUpdateDownloadResult(false, "无效的更新包地址");
                return;
            }
            ioExecutor.execute(() -> {
                File tmp = new File(getCacheDir(), ApkFileProvider.APK_NAME + ".tmp");
                File dst = new File(getCacheDir(), ApkFileProvider.APK_NAME);
                HttpURLConnection conn = null;
                try {
                    conn = openFollowingRedirects(apkUrl, "application/octet-stream");
                    int code = conn.getResponseCode();
                    if (code != 200) {
                        notifyUpdateDownloadResult(false, "下载失败 (HTTP " + code + ")");
                        return;
                    }
                    long total = conn.getContentLengthLong();
                    long read = 0L;
                    int lastPct = -1;
                    try (InputStream is = conn.getInputStream();
                         FileOutputStream fos = new FileOutputStream(tmp)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = is.read(buf)) != -1) {
                            fos.write(buf, 0, n);
                            read += n;
                            if (total > 0) {
                                int pct = (int) Math.min(100L, (read * 100L) / total);
                                if (pct != lastPct) {
                                    lastPct = pct;
                                    notifyUpdateProgress(pct);
                                }
                            }
                        }
                        fos.flush();
                    }
                    if (dst.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        dst.delete();
                    }
                    if (!tmp.renameTo(dst)) {
                        throw new IOException("重命名更新包失败");
                    }
                    notifyUpdateProgress(100);
                    launchApkInstaller();
                } catch (Exception e) {
                    if (tmp.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        tmp.delete();
                    }
                    notifyUpdateDownloadResult(false, "下载中断，可点击“浏览器下载”");
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            if (url == null || !url.startsWith("https://")) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void saveData(String json) {
            if (json == null) return;
            File tmp = new File(getFilesDir(), DATA_FILE + ".tmp");
            File dst = new File(getFilesDir(), DATA_FILE);
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(json.getBytes(StandardCharsets.UTF_8));
                fos.flush();
                if (dst.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    dst.delete();
                }
                //noinspection ResultOfMethodCallIgnored
                tmp.renameTo(dst);
            } catch (IOException ignored) {
            }
        }

        @JavascriptInterface
        public String loadData() {
            File f = new File(getFilesDir(), DATA_FILE);
            if (!f.exists()) return "";
            try (FileInputStream fis = new FileInputStream(f)) {
                return readStreamUtf8(fis);
            } catch (IOException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void haptic(String kind) {
            runOnUiThread(() -> {
                if (webView == null) return;
                int code = HapticFeedbackConstants.CLOCK_TICK;
                if ("confirm".equals(kind)) {
                    code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                            ? HapticFeedbackConstants.CONFIRM
                            : HapticFeedbackConstants.VIRTUAL_KEY;
                } else if ("heavy".equals(kind)) {
                    code = HapticFeedbackConstants.LONG_PRESS;
                }
                webView.performHapticFeedback(code);
            });
        }

        @JavascriptInterface
        public void setSystemBars(boolean isDark) {
            runOnUiThread(() -> {
                Window window = getWindow();
                int bg = Color.parseColor(isDark ? "#0E1110" : "#F5F3EE");
                if (webView != null) webView.setBackgroundColor(bg);
                window.getDecorView().setBackgroundColor(bg);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController ctrl = window.getInsetsController();
                    if (ctrl != null) {
                        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        ctrl.setSystemBarsAppearance(isDark ? 0 : mask, mask);
                    }
                } else {
                    @SuppressWarnings("deprecation")
                    int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
                    if (!isDark) {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        }
                    }
                    //noinspection deprecation
                    window.getDecorView().setSystemUiVisibility(flags);
                }
            });
        }

        @JavascriptInterface
        public void exportFile(String filename, String mime, String content) {
            runOnUiThread(() -> {
                pendingExportContent = content;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mime != null && !mime.isEmpty() ? mime : "text/plain");
                intent.putExtra(Intent.EXTRA_TITLE, filename != null ? filename : "qingzhang_export.txt");
                try {
                    //noinspection deprecation
                    startActivityForResult(intent, REQ_EXPORT_FILE);
                } catch (Exception e) {
                    pendingExportContent = null;
                    notifyExportDone("无法打开系统保存对话框");
                }
            });
        }

        @JavascriptInterface
        public void requestImportJson() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
                try {
                    //noinspection deprecation
                    startActivityForResult(intent, REQ_IMPORT_JSON);
                } catch (Exception e) {
                    notifyExportDone("无法打开文件选择器");
                }
            });
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, title != null ? title : "清账账单简报");
                send.putExtra(Intent.EXTRA_TEXT, text != null ? text : "");
                try {
                    startActivity(Intent.createChooser(send, "分享月度账单简报"));
                } catch (Exception e) {
                    notifyExportDone("无法调用系统分享");
                }
            });
        }
    }
}
