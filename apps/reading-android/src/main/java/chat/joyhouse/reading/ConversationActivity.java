package chat.joyhouse.reading;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.*;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.widget.*;
import io.agora.rtc2.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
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
    private TextView status;
    private Button start;
    private static final int PERMISSION=21;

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
        LinearLayout layout=new LinearLayout(this);layout.setOrientation(1);layout.setPadding(36,80,36,40);
        setTitle("和小墨聊本段");status=new TextView(this);status.setTextSize(19);
        status.setText("麦克风音频将由声网及所配置的语音、模型服务处理。每次最多 5 分钟。对话不会自动写进笔记。");
        TextView heading=new TextView(this);heading.setTextSize(24);heading.setText(passageTitle==null?"和小墨聊本段":passageTitle);layout.addView(heading);
        start=new Button(this);start.setText("选择音频设备并开始");start.setOnClickListener(v->permission());
        Button end=new Button(this);end.setText("返回书页");end.setOnClickListener(v->finish());
        layout.addView(status);layout.addView(start);
        Button note=new Button(this);note.setText("回到本段写感想");note.setOnClickListener(v->{setResult(RESULT_OK,new android.content.Intent().putExtra("book",book).putExtra("passage",passage).putExtra("edition",edition));finish();});layout.addView(note);layout.addView(end);setContentView(layout);
    }
    private void permission(){
        ArrayList<String> list=new ArrayList<>();
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)list.add(Manifest.permission.RECORD_AUDIO);
        if(Build.VERSION.SDK_INT>=31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)!=PackageManager.PERMISSION_GRANTED)list.add(Manifest.permission.BLUETOOTH_CONNECT);
        if(list.isEmpty())choose();else requestPermissions(list.toArray(new String[0]),PERMISSION);
    }
    @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){
        super.onRequestPermissionsResult(r,p,g);
        if(r!=PERMISSION || stopped)return;
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){status.setText("没有麦克风权限，未启动声网会话。");return;}
        choose();
    }
    private void choose(){
        ArrayList<AudioDeviceInfo> devices=new ArrayList<>();
        ArrayList<String> labels=new ArrayList<>();
        if(Build.VERSION.SDK_INT>=31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED)
            for(AudioDeviceInfo d:audio.getAvailableCommunicationDevices())
                if(d.getType()==AudioDeviceInfo.TYPE_BLUETOOTH_SCO || d.getType()==AudioDeviceInfo.TYPE_BLE_HEADSET){devices.add(d);labels.add("蓝牙通话设备 · "+d.getProductName());}
        labels.add("使用手机通话设备（仅联调）");
        new AlertDialog.Builder(this).setTitle("选择实际收音和播放设备").setItems(labels.toArray(new String[0]),(a,i)->{
            selected=i<devices.size()?devices.get(i):null;phone=selected==null;
            if(starting)return;
            if(!route()){audio.setMode(AudioManager.MODE_NORMAL);status.setText("无法选择这个通话设备，请确认眼镜蓝牙支持通话音频。");return;}
            starting=true;start.setEnabled(false);status.setText("正在连接声网…");
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            network.execute(this::begin);
        }).setNegativeButton("取消",null).show();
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
                @Override public void onJoinChannelSuccess(String channel,int uid,int elapsed){main.post(()->{if(!stopped){if(!route()){fail("通话设备已断开。");return;}if(!joined)status.setText("已进入语音频道，等待小墨。");}});}
                @Override public void onUserJoined(int uid,int elapsed){if(uid==expectedAgent)main.post(()->{if(!stopped){joined=true;status.setText("小墨已进入频道，可以说话，也可以在它说话时插话。");}});}
                @Override public void onUserOffline(int uid,int reason){if(uid==expectedAgent)main.post(()->fail("小墨已离开本次会话。"));}
                @Override public void onError(int err){main.post(()->fail("声网音频连接出错（"+err+"）。"));}
            };
            rtc=RtcEngine.create(cfg);rtc.setChannelProfile(Constants.CHANNEL_PROFILE_COMMUNICATION);rtc.enableAudio();
            ChannelMediaOptions media=new ChannelMediaOptions();media.publishMicrophoneTrack=true;media.autoSubscribeAudio=true;media.autoSubscribeVideo=false;media.publishCameraTrack=false;
            int rc=rtc.joinChannel(j.getString("token"),j.getString("channel"),j.getInt("uid"),media);
            if(rc!=0)throw new IOException();
            main.postDelayed(()->{if(!joined)fail("未收到小墨入会通知，请检查声网、模型及语音配置。");},25000);
            main.postDelayed(()->fail("本次五分钟伴读已结束。"),300000);main.postDelayed(this::poll,3000);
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
    private void fail(String s){if(stopped)return;status.setText(s);stopCall();}
    private void stopCall(){
        if(stopped)return;stopped=true;main.removeCallbacksAndMessages(null);
        if(rtc!=null){rtc.leaveChannel();RtcEngine.destroy();rtc=null;}
        if(audio!=null && starting){if(Build.VERSION.SDK_INT>=31)audio.clearCommunicationDevice();else audio.setSpeakerphoneOn(false);audio.setMode(AudioManager.MODE_NORMAL);}
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        network.execute(()->{try{if(id!=null)api("DELETE","/"+Uri.encode(id),null);}catch(Exception ignored){}});
        network.shutdown();
    }
    @Override protected void onStop(){super.onStop();if(starting && !stopped){fail("离开通话页面，麦克风已关闭。");}}
    @Override protected void onDestroy(){stopCall();super.onDestroy();}
}
