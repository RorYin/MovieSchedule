package com.cineschedule.studio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.pm.PackageInfoCompat;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {

    private static final String PREFS_NAME = "cineschedule_prefs";
    private static final String KEY_EXTRACTED_VERSION = "extracted_version_code";
    private static final int REQ_WRITE_STORAGE = 201;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private WebView webView;
    private LinearLayout loadingOverlay;
    private TextView loadingText;
    private volatile int serverPort = 0;
    private long lastBackPressMs = 0L;

    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;

    private byte[] pendingDownloadBytes;
    private String pendingDownloadName;
    private String pendingDownloadMime;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        fileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (filePathCallback == null) {
                    return;
                }
                Uri[] results = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
        );

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0B0F19"));
        root.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        root.addView(buildTopSwitcherBar());

        FrameLayout contentFrame = new FrameLayout(this);
        LinearLayout.LayoutParams frameParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            0,
            1.0f
        );
        contentFrame.setLayoutParams(frameParams);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0F19"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost() != null ? uri.getHost() : "";
                if ("127.0.0.1".equals(host) || "localhost".equals(host)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    Toast.makeText(MainActivity.this, "No app found to open link", Toast.LENGTH_SHORT).show();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (loadingOverlay != null) {
                    loadingOverlay.setVisibility(View.GONE);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent;
                try {
                    intent = params.createIntent();
                } catch (Exception ex) {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                }
                try {
                    fileChooserLauncher.launch(intent);
                    return true;
                } catch (Exception ex) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Could not open file chooser", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        contentFrame.addView(webView);
        loadingOverlay = buildLoadingOverlay();
        contentFrame.addView(loadingOverlay);
        root.addView(contentFrame);

        setContentView(root);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - lastBackPressMs < 2000) {
                    finish();
                } else {
                    lastBackPressMs = now;
                    Toast.makeText(MainActivity.this, "Press Back again to exit", Toast.LENGTH_SHORT).show();
                }
            }
        });

        bootEmbeddedPythonServer();
    }

    private LinearLayout buildTopSwitcherBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(Color.parseColor("#0E1422"));
        int padH = dp(10);
        int padV = dp(5);
        bar.setPadding(padH, padV, padH, padV);

        TextView brand = new TextView(this);
        brand.setText("CineSchedule");
        brand.setTextColor(Color.parseColor("#F2B749"));
        brand.setTypeface(Typeface.DEFAULT_BOLD);
        brand.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        LinearLayout.LayoutParams brandParams = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1.0f
        );
        brand.setLayoutParams(brandParams);
        bar.addView(brand);

        bar.addView(makeNavPill("All", "/"));
        bar.addView(makeNavPill("Grand", "/grand"));
        bar.addView(makeNavPill("Raghavendra", "/raghavendra"));
        bar.addView(makeActionPill("Reload", v -> {
            if (webView != null && serverPort > 0) {
                webView.reload();
            }
        }));

        return bar;
    }

    private Button makeNavPill(String label, String routePath) {
        return makeActionPill(label, v -> loadServerRoute(routePath));
    }

    private Button makeActionPill(String label, View.OnClickListener listener) {
        Button btn = new Button(this);
        btn.setAllCaps(false);
        btn.setText(label);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        btn.setTextColor(Color.parseColor("#E2E8F0"));
        btn.setBackgroundColor(Color.parseColor("#182235"));
        btn.setMinHeight(0);
        btn.setMinimumHeight(0);
        btn.setMinWidth(0);
        btn.setMinimumWidth(0);
        btn.setPadding(dp(9), dp(4), dp(9), dp(4));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.leftMargin = dp(5);
        btn.setLayoutParams(lp);
        btn.setOnClickListener(listener);
        return btn;
    }

    private LinearLayout buildLoadingOverlay() {
        LinearLayout overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setGravity(Gravity.CENTER);
        overlay.setBackgroundColor(Color.parseColor("#0B0F19"));
        overlay.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        ProgressBar spinner = new ProgressBar(this);
        overlay.addView(spinner);

        loadingText = new TextView(this);
        loadingText.setText("Starting CineSchedule Studio server...");
        loadingText.setTextColor(Color.parseColor("#CBD5E1"));
        loadingText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        loadingText.setPadding(dp(20), dp(14), dp(20), 0);
        loadingText.setGravity(Gravity.CENTER);
        overlay.addView(loadingText);
        return overlay;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private void loadServerRoute(String routePath) {
        if (webView == null || serverPort <= 0) {
            return;
        }
        String cleanPath = routePath.startsWith("/") ? routePath : "/" + routePath;
        webView.loadUrl("http://127.0.0.1:" + serverPort + cleanPath);
    }

    private void bootEmbeddedPythonServer() {
        executor.execute(() -> {
            try {
                File webappRoot = ensureWebAppExtracted();
                if (!Python.isStarted()) {
                    Python.start(new AndroidPlatform(getApplicationContext()));
                }
                Python py = Python.getInstance();
                PyObject launcher = py.getModule("android_launcher");
                int boundPort = launcher.callAttr("start_server", webappRoot.getAbsolutePath(), 8000).toInt();
                serverPort = boundPort;

                waitForHealth(boundPort);
                mainHandler.post(() -> loadServerRoute("/"));
            } catch (Exception ex) {
                mainHandler.post(() -> {
                    if (loadingText != null) {
                        loadingText.setText("Failed to start server:\n" + ex.getMessage());
                    }
                    Toast.makeText(MainActivity.this, "Startup error: " + ex.getMessage(), Toast.LENGTH_LONG).show();
                });
            }
        });
    }

    private File ensureWebAppExtracted() throws IOException {
        File webappRoot = new File(getFilesDir(), "webapp");
        File dataDir = new File(webappRoot, "data");
        if (!dataDir.exists() && !dataDir.mkdirs()) {
            throw new IOException("Could not create data directory");
        }

        long currentVersion = 1L;
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            currentVersion = PackageInfoCompat.getLongVersionCode(pInfo);
        } catch (PackageManager.NameNotFoundException ignored) {
        }

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        long extractedVersion = prefs.getLong(KEY_EXTRACTED_VERSION, -1L);
        File staticDir = new File(webappRoot, "static");

        if (extractedVersion != currentVersion || !staticDir.exists()) {
            AssetManager assets = getAssets();
            copyAssetTree(assets, "webapp/static", staticDir, true);
            copyAssetTree(assets, "webapp/template", new File(webappRoot, "template"), false);
            prefs.edit().putLong(KEY_EXTRACTED_VERSION, currentVersion).apply();
        }
        return webappRoot;
    }

    private void copyAssetTree(AssetManager assets, String assetPath, File destDir, boolean overwrite) throws IOException {
        String[] children = assets.list(assetPath);
        if (children == null || children.length == 0) {
            // Either an empty folder or a file
            try (InputStream in = assets.open(assetPath)) {
                if (destDir.exists() && !overwrite) {
                    return;
                }
                File parent = destDir.getParentFile();
                if (parent != null && !parent.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    parent.mkdirs();
                }
                try (OutputStream out = new FileOutputStream(destDir)) {
                    byte[] buf = new byte[8192];
                    int len;
                    while ((len = in.read(buf)) > 0) {
                        out.write(buf, 0, len);
                    }
                }
            } catch (IOException notAFile) {
                if (!destDir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    destDir.mkdirs();
                }
            }
            return;
        }

        if (!destDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            destDir.mkdirs();
        }
        for (String child : children) {
            copyAssetTree(assets, assetPath + "/" + child, new File(destDir, child), overwrite);
        }
    }

    private void waitForHealth(int port) {
        long deadline = System.currentTimeMillis() + 5000L;
        while (System.currentTimeMillis() < deadline) {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL("http://127.0.0.1:" + port + "/api/health").openConnection();
                conn.setConnectTimeout(400);
                conn.setReadTimeout(400);
                if (conn.getResponseCode() == 200) {
                    return;
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
            try {
                Thread.sleep(80L);
            } catch (InterruptedException ignored) {
                break;
            }
        }
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void saveBase64File(String filename, String mimeType, String base64Data) {
            if (base64Data == null || base64Data.isEmpty()) {
                return;
            }
            byte[] bytes;
            try {
                bytes = Base64.decode(base64Data, Base64.DEFAULT);
            } catch (IllegalArgumentException ex) {
                mainHandler.post(() ->
                    Toast.makeText(MainActivity.this, "Could not decode export data", Toast.LENGTH_SHORT).show()
                );
                return;
            }

            String safeName = (filename == null || filename.trim().isEmpty())
                ? "cineschedule-export.png"
                : filename.replaceAll("[^a-zA-Z0-9._-]", "_");
            String resolvedMime = (mimeType == null || mimeType.trim().isEmpty())
                ? "application/octet-stream"
                : mimeType;

            mainHandler.post(() -> saveBytesToDownloads(safeName, resolvedMime, bytes));
        }
    }

    private void saveBytesToDownloads(String filename, String mimeType, byte[] bytes) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CineSchedule");
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    throw new IOException("Failed to create MediaStore entry");
                }
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) {
                        throw new IOException("Failed to open output stream");
                    }
                    out.write(bytes);
                }
                Toast.makeText(this, "Saved to Downloads/CineSchedule/" + filename, Toast.LENGTH_LONG).show();
            } catch (Exception ex) {
                Toast.makeText(this, "Save failed: " + ex.getMessage(), Toast.LENGTH_LONG).show();
            }
            return;
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE)
            != PackageManager.PERMISSION_GRANTED) {
            pendingDownloadBytes = bytes;
            pendingDownloadName = filename;
            pendingDownloadMime = mimeType;
            ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
                REQ_WRITE_STORAGE
            );
            return;
        }
        writeLegacyDownloadFile(filename, bytes);
    }

    private void writeLegacyDownloadFile(String filename, byte[] bytes) {
        File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        File folder = new File(downloads, "CineSchedule");
        if (!folder.exists()) {
            //noinspection ResultOfMethodCallIgnored
            folder.mkdirs();
        }
        File outFile = new File(folder, filename);
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(bytes);
            Toast.makeText(this, "Saved to Downloads/CineSchedule/" + filename, Toast.LENGTH_LONG).show();
        } catch (IOException ex) {
            Toast.makeText(this, "Save failed: " + ex.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_WRITE_STORAGE && pendingDownloadBytes != null) {
            byte[] data = pendingDownloadBytes;
            String name = pendingDownloadName;
            pendingDownloadBytes = null;
            pendingDownloadName = null;
            pendingDownloadMime = null;
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                writeLegacyDownloadFile(name, data);
            } else {
                Toast.makeText(this, "Storage permission required to save downloads", Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    protected void onDestroy() {
        executor.shutdownNow();
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
