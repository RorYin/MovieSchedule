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
import android.graphics.drawable.GradientDrawable;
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
import android.webkit.CookieManager;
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
import android.widget.ScrollView;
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
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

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
import java.util.LinkedHashMap;
import java.util.Map;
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
    private LinearLayout bmsOverlay;
    private WebView bmsWebView;
    private ScrollView chooserOverlay;
    private TextView loadingText;
    private TextView currentCinemaChip;
    private volatile int serverPort = 0;
    private boolean hasLoadedCinemaRoute = false;
    private long lastBackPressMs = 0L;

    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;

    private byte[] pendingDownloadBytes;
    private String pendingDownloadName;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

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

        // Respect device status/notification bar, cutouts, navigation bar, and soft keyboard
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime()
            );
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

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
                if (loadingOverlay != null && hasLoadedCinemaRoute) {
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
        bmsOverlay = buildBmsImporterOverlay();
        bmsOverlay.setVisibility(View.GONE);
        contentFrame.addView(bmsOverlay);

        chooserOverlay = buildCinemaChooserOverlay();
        chooserOverlay.setVisibility(View.GONE);
        contentFrame.addView(chooserOverlay);

        loadingOverlay = buildLoadingOverlay();
        contentFrame.addView(loadingOverlay);
        root.addView(contentFrame);

        setContentView(root);
        ViewCompat.requestApplyInsets(root);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bmsOverlay != null && bmsOverlay.getVisibility() == View.VISIBLE) {
                    if (bmsWebView != null && bmsWebView.canGoBack()) {
                        bmsWebView.goBack();
                    } else {
                        bmsOverlay.setVisibility(View.GONE);
                    }
                    return;
                }
                if (chooserOverlay != null && chooserOverlay.getVisibility() == View.VISIBLE && hasLoadedCinemaRoute) {
                    chooserOverlay.setVisibility(View.GONE);
                    return;
                }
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
        bar.setPadding(dp(10), dp(6), dp(10), dp(6));

        TextView brand = new TextView(this);
        brand.setText("CineSchedule");
        brand.setTextColor(Color.parseColor("#F2B749"));
        brand.setTypeface(Typeface.DEFAULT_BOLD);
        brand.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        bar.addView(brand);

        currentCinemaChip = new TextView(this);
        currentCinemaChip.setText("Select Cinema");
        currentCinemaChip.setTextColor(Color.parseColor("#94A3B8"));
        currentCinemaChip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        currentCinemaChip.setPadding(dp(8), 0, dp(8), 0);
        LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1.0f
        );
        currentCinemaChip.setLayoutParams(chipParams);
        bar.addView(currentCinemaChip);

        bar.addView(makeActionPill("Switch Cinema", v -> showCinemaChooser()));
        bar.addView(makeActionPill("Reload", v -> {
            if (webView != null && serverPort > 0 && hasLoadedCinemaRoute) {
                webView.reload();
            }
        }));

        return bar;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private LinearLayout buildBmsImporterOverlay() {
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setBackgroundColor(Color.parseColor("#0B0F19"));
        container.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(Color.parseColor("#111827"));
        header.setPadding(dp(10), dp(8), dp(10), dp(8));

        header.addView(makeActionPill("Close", v -> {
            if (bmsOverlay != null) {
                bmsOverlay.setVisibility(View.GONE);
            }
        }));

        TextView title = new TextView(this);
        title.setText("BookMyShow — Raghavendra");
        title.setTextColor(Color.parseColor("#E2E8F0"));
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        title.setPadding(dp(8), 0, dp(8), 0);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1.0f
        );
        title.setLayoutParams(tp);
        header.addView(title);

        header.addView(makeActionPill("Reload", v -> {
            if (bmsWebView != null) {
                bmsWebView.reload();
            }
        }));

        Button importBtn = makeActionPill("Import Schedule", v -> captureBmsScheduleAndReturn());
        importBtn.setBackgroundColor(Color.parseColor("#F2B749"));
        importBtn.setTextColor(Color.parseColor("#0B0F19"));
        importBtn.setTypeface(Typeface.DEFAULT_BOLD);
        header.addView(importBtn);

        container.addView(header);

        TextView hintBar = new TextView(this);
        hintBar.setText("Complete any check if shown, wait until movies & timings appear, then tap Import Schedule.");
        hintBar.setTextColor(Color.parseColor("#94A3B8"));
        hintBar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        hintBar.setBackgroundColor(Color.parseColor("#0E1422"));
        hintBar.setPadding(dp(10), dp(4), dp(10), dp(6));
        container.addView(hintBar);

        bmsWebView = new WebView(this);
        bmsWebView.setBackgroundColor(Color.WHITE);
        bmsWebView.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            0,
            1.0f
        ));
        WebSettings bmsSettings = bmsWebView.getSettings();
        bmsSettings.setJavaScriptEnabled(true);
        bmsSettings.setDomStorageEnabled(true);
        bmsSettings.setDatabaseEnabled(true);
        bmsSettings.setUseWideViewPort(true);
        bmsSettings.setLoadWithOverviewMode(true);
        String defaultUa = bmsSettings.getUserAgentString();
        if (defaultUa != null) {
            bmsSettings.setUserAgentString(defaultUa.replace("; wv)", ")"));
        }
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(bmsWebView, true);

        bmsWebView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    return false;
                }
                return true;
            }
        });

        container.addView(bmsWebView);
        return container;
    }

    private void openBmsImporter(String url) {
        if (bmsOverlay == null || bmsWebView == null) {
            return;
        }
        bmsOverlay.setVisibility(View.VISIBLE);
        bmsWebView.loadUrl(url);
    }

    private void captureBmsScheduleAndReturn() {
        if (bmsWebView == null || webView == null) {
            return;
        }
        String extractScript =
            "(function(){return {"
            + "url: location.href || '',"
            + "initialState: (typeof window.__INITIAL_STATE__ === 'object' && window.__INITIAL_STATE__) ? window.__INITIAL_STATE__ : null,"
            + "pageText: document.body ? document.body.innerText : '',"
            + "html: document.documentElement ? document.documentElement.outerHTML : ''"
            + "};})();";
        bmsWebView.evaluateJavascript(extractScript, rawResult -> {
            if (rawResult == null || "null".equals(rawResult) || !rawResult.trim().startsWith("{")) {
                Toast.makeText(
                    MainActivity.this,
                    "Page is still loading — wait until showtimes appear, then tap Import Schedule.",
                    Toast.LENGTH_LONG
                ).show();
                return;
            }
            if (bmsOverlay != null) {
                bmsOverlay.setVisibility(View.GONE);
            }
            String jsDeliver = "window.__receiveBookMyShowCapture && window.__receiveBookMyShowCapture(" + rawResult + ");";
            webView.evaluateJavascript(jsDeliver, null);
        });
    }

    private ScrollView buildCinemaChooserOverlay() {
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#0B0F19"));
        scroll.setFillViewport(true);
        scroll.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER);
        container.setPadding(dp(24), dp(28), dp(24), dp(28));

        TextView title = new TextView(this);
        title.setText("CineSchedule Studio");
        title.setTextColor(Color.parseColor("#F2B749"));
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f);
        title.setGravity(Gravity.CENTER);
        container.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Choose your cinema to continue.\nYou will be asked for that cinema's password.");
        subtitle.setTextColor(Color.parseColor("#94A3B8"));
        subtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setPadding(0, dp(8), 0, dp(22));
        container.addView(subtitle);

        container.addView(makeCinemaCard(
            "Grand Cinemas",
            "Hosur • 4 Screens • 4K RGB Laser • TicketNew Sync",
            true,
            () -> selectCinema("Grand Cinemas", "/grand")
        ));

        container.addView(makeCinemaCard(
            "Raghavendra Cinemas",
            "DCI-FLAT 1.85:1 • 4K Laser • Dolby Atmos",
            false,
            () -> selectCinema("Raghavendra Cinemas", "/raghavendra")
        ));

        container.addView(makeCinemaCard(
            "All Cinemas (Admin)",
            "Master password login • Access all cinema presets",
            false,
            () -> selectCinema("All Cinemas", "/")
        ));

        scroll.addView(container);
        return scroll;
    }

    private View makeCinemaCard(String name, String details, boolean primary, Runnable onSelect) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(18), dp(16), dp(18), dp(16));

        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(14));
        if (primary) {
            bg.setColor(Color.parseColor("#182338"));
            bg.setStroke(dp(1), Color.parseColor("#F2B749"));
        } else {
            bg.setColor(Color.parseColor("#131B2E"));
            bg.setStroke(dp(1), Color.parseColor("#2A3650"));
        }
        card.setBackground(bg);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.bottomMargin = dp(14);
        card.setLayoutParams(lp);

        TextView titleView = new TextView(this);
        titleView.setText(name);
        titleView.setTextColor(primary ? Color.parseColor("#F2B749") : Color.parseColor("#F8FAFC"));
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f);
        card.addView(titleView);

        TextView descView = new TextView(this);
        descView.setText(details);
        descView.setTextColor(Color.parseColor("#94A3B8"));
        descView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        descView.setPadding(0, dp(4), 0, 0);
        card.addView(descView);

        card.setClickable(true);
        card.setFocusable(true);
        card.setOnClickListener(v -> onSelect.run());
        return card;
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
        btn.setPadding(dp(10), dp(5), dp(10), dp(5));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lp.leftMargin = dp(6);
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

    private void showCinemaChooser() {
        if (serverPort <= 0) {
            return;
        }
        if (chooserOverlay != null) {
            chooserOverlay.setVisibility(View.VISIBLE);
        }
    }

    private void selectCinema(String label, String routePath) {
        hasLoadedCinemaRoute = true;
        if (currentCinemaChip != null) {
            currentCinemaChip.setText(label);
        }
        if (chooserOverlay != null) {
            chooserOverlay.setVisibility(View.GONE);
        }
        if (loadingOverlay != null) {
            loadingOverlay.setVisibility(View.VISIBLE);
            if (loadingText != null) {
                loadingText.setText("Opening " + label + "...");
            }
        }
        loadServerRoute(routePath);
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
                mainHandler.post(() -> {
                    if (loadingOverlay != null) {
                        loadingOverlay.setVisibility(View.GONE);
                    }
                    showCinemaChooser();
                });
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
        File presetsDir = new File(webappRoot, "presets");
        File envFile = new File(webappRoot, ".env");

        boolean versionUpgraded = (extractedVersion != currentVersion);
        AssetManager assets = getAssets();
        if (versionUpgraded || !staticDir.exists() || !presetsDir.exists()) {
            copyAssetTree(assets, "webapp/static", staticDir, true);
            copyAssetTree(assets, "webapp/template", new File(webappRoot, "template"), true);
            copyAssetTree(assets, "webapp/presets", presetsDir, true);
            File seedMarker = new File(dataDir, ".seed_presets_pending");
            if (!seedMarker.exists()) {
                //noinspection ResultOfMethodCallIgnored
                seedMarker.createNewFile();
            }
            prefs.edit().putLong(KEY_EXTRACTED_VERSION, currentVersion).apply();
        }
        syncDefaultEnvFile(assets, envFile, versionUpgraded);
        return webappRoot;
    }

    private void syncDefaultEnvFile(AssetManager assets, File destEnv, boolean versionUpgraded) {
        try (InputStream in = assets.open("webapp/env.default")) {
            String defaultText = readStreamUtf8(in);
            if (!destEnv.exists()) {
                try (FileOutputStream out = new FileOutputStream(destEnv)) {
                    out.write(defaultText.getBytes(StandardCharsets.UTF_8));
                }
                return;
            }
            String existingText;
            try (FileInputStream ein = new FileInputStream(destEnv)) {
                existingText = readStreamUtf8(ein);
            }
            Map<String, String> existingPairs = parseEnvPairs(existingText);
            Map<String, String> defaultPairs = parseEnvPairs(defaultText);

            boolean changed = false;
            for (Map.Entry<String, String> entry : defaultPairs.entrySet()) {
                String k = entry.getKey();
                String defVal = entry.getValue();
                if (defVal == null || defVal.isEmpty()) {
                    continue;
                }
                String curVal = existingPairs.get(k);
                if (curVal == null || curVal.isEmpty() || (versionUpgraded && !defVal.equals(curVal))) {
                    existingPairs.put(k, defVal);
                    changed = true;
                }
            }
            if (changed) {
                StringBuilder outBuf = new StringBuilder();
                for (Map.Entry<String, String> entry : existingPairs.entrySet()) {
                    outBuf.append(entry.getKey()).append('=').append(entry.getValue()).append('\n');
                }
                try (FileOutputStream out = new FileOutputStream(destEnv)) {
                    out.write(outBuf.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
        } catch (IOException ignored) {
        }
    }

    private Map<String, String> parseEnvPairs(String text) {
        Map<String, String> map = new LinkedHashMap<>();
        for (String rawLine : text.split("\\r?\\n")) {
            String line = rawLine.trim();
            if (line.isEmpty() || line.startsWith("#") || !line.contains("=")) {
                continue;
            }
            int idx = line.indexOf('=');
            String k = line.substring(0, idx).trim();
            String v = line.substring(idx + 1).trim();
            if (!k.isEmpty()) {
                map.put(k, v);
            }
        }
        return map;
    }

    private String readStreamUtf8(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096];
        int n;
        while ((n = in.read(chunk)) > 0) {
            buf.write(chunk, 0, n);
        }
        return buf.toString(StandardCharsets.UTF_8.name());
    }

    private void copyAssetTree(AssetManager assets, String assetPath, File destDir, boolean overwrite) throws IOException {
        String[] children = assets.list(assetPath);
        if (children == null || children.length == 0) {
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
        public void openBookMyShowImporter(String targetUrl) {
            if (targetUrl == null || !targetUrl.startsWith("https://in.bookmyshow.com/")) {
                return;
            }
            mainHandler.post(() -> openBmsImporter(targetUrl));
        }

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
