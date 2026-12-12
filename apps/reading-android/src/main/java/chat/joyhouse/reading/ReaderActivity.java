package chat.joyhouse.reading;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.LinearLayout;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.graphics.Typeface;
import android.view.Gravity;
import android.util.TypedValue;

/** First-party web reader with Android's document picker. Voice capture requires a separate native confirmation. */
public final class ReaderActivity extends Activity {
    private WebView reader;
    private LinearLayout bar;
    private ValueCallback<Uri[]> pendingFile;
    private String origin;
    private static final String DEFAULT_ORIGIN = "https://island.joyhouse.chat";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        origin = getPreferences(MODE_PRIVATE).getString("origin", DEFAULT_ORIGIN);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(20), 0, dp(8), 0);
        bar.setBackgroundColor(0xfff8f7f0);
        TextView brand = new TextView(this);
        brand.setText("小墨书童");
        brand.setTextSize(16);
        brand.setTextColor(0xff193b32);
        brand.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        bar.addView(brand, new LinearLayout.LayoutParams(0, -2, 1));
        Button settings = new Button(this, null, android.R.attr.borderlessButtonStyle);
        settings.setText("连接设置");
        settings.setTextSize(14);
        settings.setTextColor(0xff50665b);
        settings.setLetterSpacing(0);
        settings.setMinHeight(dp(48));
        settings.setOnClickListener(v -> openSettings());
        bar.addView(settings);
        layout.addView(bar);
        reader = new WebView(this);
        reader.getSettings().setUserAgentString(reader.getSettings().getUserAgentString()+" IslandReadingAndroid/6");
        reader.getSettings().setJavaScriptEnabled(true);
        reader.getSettings().setDomStorageEnabled(true);
        reader.getSettings().setAllowFileAccess(false);
        reader.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                bar.setVisibility(android.view.View.VISIBLE);
            }
            @Override public void onPageFinished(WebView view, String url) {
                syncNavigation(view);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if ("island-reading".equals(uri.getScheme())) {
                    if (req.isForMainFrame() && req.hasGesture() && "settings".equals(uri.getHost())
                            && ReadingFlow.isReader(origin, view.getUrl())) {
                        configure();
                        return true;
                    }
                    if(req.isForMainFrame() && req.hasGesture() && "voice".equals(uri.getHost()) &&
                       ReadingFlow.isReader(origin, view.getUrl())) {
                        Intent call = new Intent(ReaderActivity.this,ConversationActivity.class);
                        call.setData(uri); call.putExtra("origin",origin); startActivityForResult(call,2);
                    }
                    return true;
                }
                if ("https".equals(uri.getScheme())) return false;
                return !("http".equals(uri.getScheme()) && isLocal(uri.getHost()));
            }
        });
        reader.setWebChromeClient(new WebChromeClient() {
            @Override public void onReceivedTitle(WebView view, String title) {
                syncNavigation(view);
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!ReadingFlow.isReader(origin, view.getUrl())) return false;
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/pdf");
                startActivityForResult(pick, 1);
                return true;
            }
        });
        layout.addView(reader, new LinearLayout.LayoutParams(-1,0,1));
        setContentView(layout);
        reader.loadUrl(origin + "/read-along");
    }
    // The shelf, older web readers and external sign-in pages keep the native controls.
    private void syncNavigation(WebView view) {
        if (!ReadingFlow.isReader(origin, view.getUrl())) {
            bar.setVisibility(android.view.View.VISIBLE);
            return;
        }
        view.evaluateJavascript("!!document.querySelector('nav.reader-top .reader-device-trigger')",
            result -> bar.setVisibility("true".equals(result) && ReadingFlow.isReader(origin, view.getUrl())
                ? android.view.View.GONE : android.view.View.VISIBLE));
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private static boolean isLocal(String host) {
        return "localhost".equals(host) || "127.0.0.1".equals(host);
    }
    private void openSettings() {
        if (!ReadingFlow.isReader(origin, reader.getUrl())) {
            configure();
            return;
        }
        reader.evaluateJavascript("window.dispatchEvent(new Event('island-reading-settings',{cancelable:true}))",
                result -> { if (!"false".equals(result) && !isFinishing()) configure(); });
    }

    private void configure() {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setSelectAllOnFocus(true);
        input.setText(origin);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Island 服务地址")
            .setView(input).setNegativeButton("取消", null).setPositiveButton("连接", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            Uri uri = Uri.parse(input.getText().toString().trim());
            if (uri.getHost() == null || uri.getUserInfo() != null ||
                !("https".equals(uri.getScheme()) || ("http".equals(uri.getScheme()) && isLocal(uri.getHost())))) {
                input.setError("填写 HTTPS 地址，或本机 localhost 地址"); return;
            }
            origin = uri.getScheme() + "://" + uri.getEncodedAuthority();
            getPreferences(MODE_PRIVATE).edit().putString("origin", origin).apply();
            reader.loadUrl(origin + "/read-along");
            dialog.dismiss();
        });
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(request==2 && result==RESULT_OK && data!=null && reader!=null && ReadingFlow.isReader(origin, reader.getUrl())){
            String target=data.getStringExtra("passage"), book=data.getStringExtra("book");
            if(target!=null && book!=null)reader.evaluateJavascript("window.dispatchEvent(new CustomEvent('island-reading-note',{detail:{book:"+org.json.JSONObject.quote(book)+",passage:"+org.json.JSONObject.quote(target)+",version:"+data.getIntExtra("edition",-1)+"}}))",null);
        }
        if (request == 1 && pendingFile != null) {
            Uri uri = data == null ? null : data.getData();
            pendingFile.onReceiveValue(result == RESULT_OK && uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
            pendingFile = null;
        }
    }
    @Override public void onBackPressed() {
        if (ReadingFlow.isReader(origin, reader.getUrl())) {
            reader.evaluateJavascript("(()=>{const d=document.querySelector('dialog[data-reading-tools][open]');"
                    + "if(!d)return false;d.close();return true})()", result -> {
                if (!"true".equals(result)) navigateBack();
            });
        } else navigateBack();
    }

    private void navigateBack() {
        if (reader.canGoBack()) reader.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        reader.destroy();
        super.onDestroy();
    }
}
