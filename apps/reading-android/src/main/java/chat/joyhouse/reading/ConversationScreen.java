package chat.joyhouse.reading;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.*;

/** The reading session and its controls share one scroll surface at large font sizes. */
final class ConversationScreen {
    private static final int INK = 0xff193b32, SAGE = 0xffd8e4cb, PAPER = 0xfff8f7f0;
    private static final int MUTED = 0xff50665b, LINE = 0xffcad3c8;
    private static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT, WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;
    private final Activity activity;
    private final LinearLayout body, devices;
    private final TextView status, deviceTitle;
    private final Button start, note;

    ConversationScreen(Activity activity, String title, Runnable back, Runnable writeNote, Runnable action) {
        this.activity = activity;
        ScrollView scroll = new ScrollView(activity);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(PAPER);
        scroll.setVerticalScrollBarEnabled(false);
        activity.getWindow().setStatusBarColor(Color.TRANSPARENT);
        activity.getWindow().setNavigationBarColor(Color.TRANSPARENT);
        scroll.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        scroll.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });

        body = column();
        body.setPadding(dp(20), dp(4), dp(20), dp(16));
        scroll.addView(body);
        Button returnButton = button("‹  返回书页", INK, PAPER, back);
        body.addView(returnButton, new LinearLayout.LayoutParams(WRAP, WRAP));
        TextView heading = label("和小墨聊本段", 29, INK, true);
        add(body, heading, 9);

        LinearLayout passage = column();
        passage.setBackground(shape(INK, 18, 0));
        passage.setPadding(dp(20), dp(12), dp(18), dp(19));
        add(body, passage, 16);
        LinearLayout top = new LinearLayout(activity);
        top.setGravity(Gravity.CENTER_VERTICAL);
        passage.addView(top);
        top.addView(label("正在精读", 14, SAGE, false), new LinearLayout.LayoutParams(0, WRAP, 1));
        ImageView book = new ImageView(activity);
        book.setImageResource(R.drawable.reading_voice_book);
        book.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        top.addView(book, new LinearLayout.LayoutParams(dp(64), dp(40)));
        TextView passageTitle = label(title == null || title.trim().isEmpty() ? "当前段落" : title, 23, Color.WHITE, true);
        add(passage, passageTitle, 3);

        deviceTitle = label("通话设备", 18, INK, true);
        add(body, deviceTitle, 24);
        devices = column();
        add(body, devices, 0);
        status = label("", 15, MUTED, false);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        add(body, status, 12);
        status.setVisibility(View.GONE);

        body.addView(new View(activity), new LinearLayout.LayoutParams(1, dp(18), 1));
        TextView terms = label("每次最多 5 分钟。声网及语音、模型服务会处理麦克风音频。感想需另行保存。", 13, MUTED, false);
        add(body, terms, 6);
        start = button("开始对话", Color.WHITE, INK, action);
        add(body, start, 12);
        note = button("回到本段写感想", INK, PAPER, writeNote);
        add(body, note, 2);
        activity.setContentView(scroll);
    }

    void clearDevices() { devices.removeAllViews(); }

    void device(String name, String hint, boolean checked, boolean enabled, Runnable pick) {
        RadioButton row = new RadioButton(activity);
        SpannableString text = new SpannableString(name + "\n" + hint);
        int detailStart = name.length() + 1;
        text.setSpan(new RelativeSizeSpan(.86f), detailStart, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        text.setSpan(new ForegroundColorSpan(MUTED), detailStart, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        row.setText(text);
        row.setTextSize(15);
        row.setTextColor(enabled ? INK : MUTED);
        row.setButtonDrawable(new InsetDrawable(row.getButtonDrawable(), dp(8), 0, 0, 0));
        row.setButtonTintList(ColorStateList.valueOf(enabled ? INK : MUTED));
        row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x18003b28),
                shape(checked ? 0xffe6eddf : (enabled ? Color.WHITE : PAPER), 13, checked ? INK : LINE), null));
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(10), dp(9), dp(12), dp(9));
        row.setMinHeight(dp(54));
        row.setChecked(checked);
        row.setEnabled(enabled);
        row.setOnClickListener(v -> pick.run());
        add(devices, row, 8);
    }

    void ready(boolean selected) {
        start.setEnabled(selected);
        start.setAlpha(selected ? 1f : .55f);
    }

    void clearMessage() { status.setVisibility(View.GONE); }

    void message(String s) {
        status.setText(s);
        status.setVisibility(View.VISIBLE);
    }

    void calling(String deviceName) {
        devices.setVisibility(View.GONE);
        deviceTitle.setText(deviceName);
        start.setText("结束对话");
        ready(true);
    }

    void finished() {
        start.setText("返回书页");
        note.setText("写下这段的感想");
        ready(true);
    }

    private int dp(int value) { return Math.round(activity.getResources().getDisplayMetrics().density * value); }

    private LinearLayout column() {
        LinearLayout view = new LinearLayout(activity);
        view.setOrientation(LinearLayout.VERTICAL);
        return view;
    }

    private void add(LinearLayout parent, View child, int gap) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, WRAP);
        lp.topMargin = dp(gap);
        parent.addView(child, lp);
    }

    private TextView label(String value, int sp, int color, boolean bold) {
        TextView view = new TextView(activity);
        view.setText(value);
        view.setTextSize(sp);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private GradientDrawable shape(int fill, int radius, int border) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(dp(radius));
        if (border != 0) drawable.setStroke(dp(1), border);
        return drawable;
    }

    private Button button(String text, int color, int fill, Runnable action) {
        Button view = new Button(activity);
        view.setText(text);
        view.setAllCaps(false);
        view.setLetterSpacing(0);
        view.setTextSize(16);
        view.setTextColor(color);
        view.setMinHeight(dp(48));
        view.setMinWidth(0);
        view.setPadding(dp(12), dp(8), dp(12), dp(8));
        view.setStateListAnimator(null);
        view.setBackgroundTintList(null);
        view.setBackground(new RippleDrawable(ColorStateList.valueOf(0x3396b79b), shape(fill, 14, 0), null));
        view.setOnClickListener(v -> action.run());
        return view;
    }
}
