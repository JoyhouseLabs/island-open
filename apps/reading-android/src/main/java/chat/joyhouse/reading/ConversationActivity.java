package chat.joyhouse.reading;

import android.Manifest;
import android.app.Activity;
import android.media.AudioDeviceCallback;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.*;
import android.view.WindowManager;
import android.webkit.CookieManager;

import io.agora.rtc2.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

import java.util.concurrent.*;
import org.json.JSONObject;

/** Uses the Android RTC SDK. The in-app WebView never receives microphone access. */
public final class ConversationActivity extends Activity {
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService network=Executors.newSingleThreadExecutor();
    private String origin,book,passage,base,cookie;
    private volatile String id;
    private int edition, expectedAgent=1;
    private volatile boolean stopped=false;
    private boolean starting=false, joined=false;
    private String passageTitle;
    private RtcEngine rtc;
    private AudioManager audio;
    private AudioDeviceInfo selected;
    private boolean phone=false;
    private ConversationScreen screen;
    private static final int MICROPHONE_PERMISSION = 21, BLUETOOTH_PERMISSION = 22;
    private final AudioDeviceCallback deviceChanges = new AudioDeviceCallback() {
        @Override public void onAudioDevicesAdded(AudioDeviceInfo[] added) { showDevices(); }
        @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) { showDevices(); }
    };

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        Uri args=getIntent().getData();
        if(args==null){finish();return;}
        origin=getIntent().getStringExtra("origin");
        book=args.getQueryParameter("book");passage=args.getQueryParameter("passage");id=args.getQueryParameter("request");
        try{edition=Integer.parseInt(args.getQueryParameter("version"));}catch(Exception e){finish();return;}
        if(origin==null||book==null||passage==null||edition<1){finish();return;}
        passageTitle=args.getQueryParameter("title");
        base=origin+"/api/guided/books/"+Uri.encode(book)+"/voice";
        cookie=CookieManager.getInstance().getCookie(origin);
        audio=(AudioManager)getSystemService(AUDIO_SERVICE);
        screen = new ConversationScreen(this, passageTitle, this::finish, () -> {
            setResult(RESULT_OK, new android.content.Intent().putExtra("book", book)
                    .putExtra("passage", passage).putExtra("edition", edition));
            finish();
        }, this::primaryAction);
        audio.registerAudioDeviceCallback(deviceChanges, main);
        showDevices();
    }

    @Override protected void onResume() {
        super.onResume();
        showDevices();
    }

    private void showDevices() {
        if (screen == null || starting || stopped) return;
        screen.clearDevices();
        boolean found = false;
        boolean selectedAvailable = false;
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                != PackageManager.PERMISSION_GRANTED) {
            screen.device("查找蓝牙眼镜", "允许访问附近设备", false, true, () -> {
                showDevices();
                requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, BLUETOOTH_PERMISSION);
            });
        } else if (Build.VERSION.SDK_INT >= 31) {
            for (AudioDeviceInfo device : audio.getAvailableCommunicationDevices()) {
                if (device.getType() != AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        && device.getType() != AudioDeviceInfo.TYPE_BLE_HEADSET) continue;
                found = true;
                boolean checked = selected != null && selected.getId() == device.getId();
                selectedAvailable |= checked;
                screen.device(device.getProductName().toString(), "蓝牙通话", checked, true, () -> {
                    selected = device;
                    phone = false;
                    screen.clearMessage();
                    showDevices();
                });
            }
            if (!found) screen.device("未发现可通话的眼镜", "请检查系统蓝牙里的通话音频", false, false, () -> {});
        }
        if (!selectedAvailable) selected = null;
        screen.device("手机", "使用手机麦克风和扬声器", phone, true, () -> {
            selected = null;
            phone = true;
            screen.clearMessage();
            showDevices();
        });
        screen.ready(phone || selected != null);
    }

    private void primaryAction() {
        if (stopped) { finish(); return; }
        if (starting) { fail("对话已结束，麦克风已关闭。"); return; }
        if (!phone && selected == null) return;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROPHONE_PERMISSION);
        } else {
            startSelectedDevice();
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        if (stopped || starting) return;
        if (request == BLUETOOTH_PERMISSION) {
            showDevices();
            if (grants.length == 0 || grants[0] != PackageManager.PERMISSION_GRANTED)
                screen.message("要使用眼镜，请在系统设置中允许「附近设备」。也可以选择手机。");
        } else if (request == MICROPHONE_PERMISSION) {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                startSelectedDevice();
            else screen.message("请在系统设置中允许使用麦克风，再开始对话。");
        }
    }

    private void startSelectedDevice() {
        if (stopped || starting || (!phone && selected == null)) return;
        if (!route()) {
            audio.setMode(AudioManager.MODE_NORMAL);
            selected = null;
            phone = false;
            showDevices();
            screen.message("这个设备暂时无法通话，请重新选择。");
            return;
        }
        starting = true;
        screen.calling(phone ? "手机通话" : selected.getProductName().toString());
        screen.message("正在连接小墨…");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        network.execute(this::begin);
    }
    private boolean route(){
        audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
        if(Build.VERSION.SDK_INT>=31){
            if(!phone)return selected!=null && audio.setCommunicationDevice(selected);
            for(AudioDeviceInfo d:audio.getAvailableCommunicationDevices())if(d.getType()==AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)return audio.setCommunicationDevice(d);
            return false;
        }
        audio.setSpeakerphoneOn(true);return phone;
    }
    private JSONObject api(String method,String suffix,JSONObject body) throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(base+suffix).openConnection();
        try{
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(13000);c.setRequestMethod(method);
            c.setRequestProperty("Cookie",cookie==null?"":cookie);c.setRequestProperty("Origin",origin);
            if("GET".equals(method) && id!=null)c.setRequestProperty("X-Island-Voice",id);
            if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
                try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}}
            int code=c.getResponseCode();
            if(code<200||code>=300){
                throw new IOException(ReadingFlow.responseHint(code));
            }
            try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))){
                StringBuilder b=new StringBuilder();String line;while((line=in.readLine())!=null)b.append(line);
                return new JSONObject(b.toString());
            }
        }finally{c.disconnect();}
    }
    private void begin(){
        try{
            if(stopped)return;
            JSONObject target=new JSONObject().put("passageId",passage).put("version",edition);
            if(id==null)id=api("POST","/request",target).getString("id");
            if(stopped)return;
            JSONObject j=api("POST","/"+Uri.encode(id)+"/start",target);
            main.post(()->{if(!stopped)connect(j);});
        }catch(Exception e){main.post(()->fail("无法开始实时对话。"+(e instanceof IOException ? e.getMessage():"请检查配置。")));}
    }
    private void connect(JSONObject j){
        try{
            expectedAgent=j.getInt("agentUid");
            RtcEngineConfig cfg=new RtcEngineConfig();cfg.mContext=getApplicationContext();cfg.mAppId=j.getString("appId");
            cfg.mEventHandler=new IRtcEngineEventHandler(){
                @Override public void onJoinChannelSuccess(String channel,int uid,int elapsed){main.post(()->{if(!stopped){if(!route()){fail("通话设备已断开。");return;}if(!joined)screen.message("已进入语音频道，等待小墨。");}});}
                @Override public void onUserJoined(int uid,int elapsed){if(uid==expectedAgent)main.post(()->{if(!stopped){joined=true;screen.message("小墨已进入频道，可以说话，也可以在它说话时插话。");}});}
                @Override public void onUserOffline(int uid,int reason){if(uid==expectedAgent)main.post(()->fail("小墨已离开本次会话。"));}
                @Override public void onError(int err){main.post(()->fail("声网音频连接出错（"+err+"）。"));}
            };
            rtc=RtcEngine.create(cfg);rtc.setChannelProfile(Constants.CHANNEL_PROFILE_COMMUNICATION);rtc.enableAudio();
            ChannelMediaOptions media=new ChannelMediaOptions();media.publishMicrophoneTrack=true;media.autoSubscribeAudio=true;media.autoSubscribeVideo=false;media.publishCameraTrack=false;
            int rc=rtc.joinChannel(j.getString("token"),j.getString("channel"),j.getInt("uid"),media);
            if(rc!=0)throw new IOException();
            main.postDelayed(()->{if(!joined)fail("未收到小墨入会通知，请检查声网、模型及语音配置。");},25000);
            main.postDelayed(this::poll,3000);
        }catch(Exception e){fail("安卓 RTC 初始化失败，请检查音频设备。");}
    }
    private void poll(){
        if(stopped)return;
        if(Build.VERSION.SDK_INT>=31 && selected!=null){
            AudioDeviceInfo d=audio.getCommunicationDevice();
            if(d==null || d.getId()!=selected.getId()){fail("已选眼镜音频断开，已停止录音。");return;}
        }
        network.execute(()->{try{
            JSONObject s=api("GET","",null);
            main.post(()->{if(stopped)return;if(!id.equals(s.optString("id"))||!"active".equals(s.optString("status")))fail("会话已结束。");else main.postDelayed(this::poll,3000);});
        }catch(Exception e){main.post(()->fail("和 Island 的连接已中断，已停止录音。"));}});
    }
    private void fail(String s){if(stopped)return;screen.message(s);stopCall();screen.finished();}
    private void stopCall(){
        if(stopped)return;stopped=true;main.removeCallbacksAndMessages(null);
        if(rtc!=null){rtc.leaveChannel();RtcEngine.destroy();rtc=null;}
        if(audio!=null && starting){if(Build.VERSION.SDK_INT>=31)audio.clearCommunicationDevice();else audio.setSpeakerphoneOn(false);audio.setMode(AudioManager.MODE_NORMAL);}
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        network.execute(()->{try{if(id!=null)api("DELETE","/"+Uri.encode(id),null);}catch(Exception ignored){}});
        network.shutdown();
    }
    @Override protected void onStop(){super.onStop();if(starting && !stopped){fail("离开通话页面，麦克风已关闭。");}}
    @Override protected void onDestroy(){if(audio!=null)audio.unregisterAudioDeviceCallback(deviceChanges);stopCall();super.onDestroy();}
}
