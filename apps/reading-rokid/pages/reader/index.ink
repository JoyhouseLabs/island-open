<script def>
{"target":"_blank","navigationBarTitleText":"岛上精读","description":"打开已配对的书，逐段阅读并记录私人感想"}
</script>
<script setup>
const base = "https://island.joyhouse.chat/api/guided";
const deviceKey = "island-guided-device";
export default {
  data: { code:"", paired:false, title:"岛上精读", source:"", guide:"", question:"", excerpt:"", draft:"", status:"", recording:false, voiceEnabled:false, voiceStatus:"" },
  onLoad() {
    this.active = true;
    this.token = localStorage.getItem(deviceKey) || "";
    this.setData({code:localStorage.getItem(deviceKey+"-code") || ""});
    this.tick();
    this.timer = setInterval(()=>this.tick(),4000);
  },
  onHide() {
    this.hidden=true;
    const recognition=this.recognition;
    this.recognition=null;
    this.setData({recording:false});
    recognition?.abort();
  },
  onShow(){this.hidden=false;},
  onVoiceWakeup(event){
    if(!this.active || this.hidden || !this.current || this.data.voiceStatus || this.running)return;
    event.preventDefault();
    if(!this.recognition)this.listen(!!this.data.draft);
  },
  onUnload() {
    this.active=false;
    clearInterval(this.timer);
    this.recognition?.abort();
    speechSynthesis.cancel();
  },
  async call(path, method="GET", body) {
    const response = await fetch(base+path, {
      method, headers:{ ...(body ? {"Content-Type":"application/json"} : {}), ...(this.token ? {Authorization:"Bearer "+this.token} : {}) },
      ...(body ? {body:JSON.stringify(body)} : {})
    });
    const result = await response.json();
    if(!response.ok) {
      if(result?.error?.code==="DEVICE_EXPIRED" || (path==="/device" && [401,403,404].includes(response.status))) this.resetDevice();
      throw new Error(result.error?.message || "连接失败，请重试");
    }
    return result;
  },
  resetDevice() {
    this.setData({voiceEnabled:false,voiceStatus:""});
    this.token="";
    this.current=null;
    localStorage.removeItem(deviceKey);
    localStorage.removeItem(deviceKey+"-code");
    this.recognition?.abort();
    this.recognition=null;
    this.draftTarget=null;
    this.setData({paired:false,recording:false,draft:"",code:"",guide:"",excerpt:"",source:"",question:"",title:"岛上精读"});
  },
  async refresh() {
    if (!this.token) {
      const pair = await this.call("/devices","POST",{});
      if(!this.active)return;
      this.token=pair.token;
      localStorage.setItem(deviceKey,pair.token);
      localStorage.setItem(deviceKey+"-code",pair.code);
      this.setData({code:pair.code,status:"请在五分钟内配对，过期会自动换码。"});
      return;
    }
    const state=await this.call("/device");
    if (!this.active || !state.paired) return;
    const passage=state.passage;
    this.current=state;
    const voice=state.voice || {};
    if(voice.status && !this.data.voiceStatus){this.recognition?.abort();speechSynthesis.cancel();}
    this.setData({voiceEnabled:!!voice.enabled,voiceStatus:voice.status || ""});

    if(!this.data.paired)this.setData({status:"眼镜已连接"});
    this.setData({paired:true, title:passage.title, source:(state.index+1)+"/"+state.count+" · PDF "+passage.page+" 页",
      guide:passage.guide,question:passage.question,excerpt:state.excerpt || passage.text || "",code:""});
  },
  async tick() {
    if(!this.active || this.polling || this.running) return;
    this.polling=this.refresh();
    try{await this.polling;}
    catch(e){if(this.active)this.setData({status:e.message || "连接暂时中断，正在重试"});}
    finally{this.polling=null;}
  },
  async perform(action, status) {
    if(this.running || !this.current)return;
    this.running=true;
    try{
      if(this.polling)await this.polling;
      if(!this.active || !this.current)return;
      await action();await this.refresh();if(this.active)this.setData({status});
    }catch(e){if(this.active)this.setData({status:e.message || "操作未完成，请重试"});}
    finally{this.running=false;}
  },
  move(delta) {
    if(!this.current || this.data.draft || this.recognition || this.data.voiceStatus)return;
    const state=this.current;
    const next=delta<0 ? state.previous : state.next;
    if(!next)return;
    return this.perform(()=>this.call("/books/"+state.bookId+"/position","PUT",{passageId:next,version:state.version,revision:state.revision}),"已同步");
  },
  previous(){return this.move(-1);},
  next(){return this.move(1);},
  conversation(){
    if(!this.current || this.data.draft || this.recognition || !this.data.voiceEnabled)return;
    const s=this.current, path="/books/"+s.bookId+"/voice";
    if(s.voice?.id)return this.perform(()=>this.call(path+"/"+s.voice.id,"DELETE"),"已请求结束对话");
    speechSynthesis.cancel();
    return this.perform(()=>this.call(path+"/request","POST",{version:s.version,passageId:s.passage.id}),"请在安卓应用确认麦克风与播放设备");
  },
  speak(){
    if(!this.current || this.recognition || this.data.voiceStatus)return;
    const parts=[this.data.excerpt,this.data.guide,this.data.question].filter(Boolean);
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(parts.join("。")),"enqueue");
  },
  dictate(){
    if(this.recognition){this.recognition.stop();return;}
    if(!this.current || this.data.draft || this.data.voiceStatus)return;
    this.listen(false);
  },
  listen(review){
    try {
      speechSynthesis.cancel();
      const state=this.current;
      const recognition=new SpeechRecognition();
      this.recognition=recognition;
      recognition.lang="zh-CN";
      recognition.interimResults=false;
      if(!review)this.draftTarget={bookId:state.bookId,version:state.version,passageId:state.passage.id,title:this.data.title,id:state.noteId || crypto.randomUUID()};
      let command="";
      recognition.onresult=event=>{
        if(!this.active || this.recognition!==recognition)return;
        const result=event.results[event.resultIndex || 0];
        const text=result?.[0]?.transcript?.trim();
        if(!text || result.isFinal===false)return;
        if(review){
          command=text.replace(/[\s，。！？、,.!?]/g,"");
        }else{
          this.setData({draft:text.slice(0,1000),status:"核对后再说「乐奇」，然后说「发到手机」"});
        }
      };
      recognition.onerror=e=>{
        if(!this.active || this.recognition!==recognition)return;
        this.setData({status:e.message || "语音识别失败，请重试",recording:false});this.recognition=null;
      };
      recognition.onend=()=>{
        if(!this.active || this.recognition!==recognition)return;
        this.recognition=null;this.setData({recording:false});
        if(review){
          if(command==="发到手机" || command==="发到手机修改")return this.sendToPhone();
          if(command==="取消口述")return this.discard();
          this.setData({status:"草稿已保留。再说「乐奇」，然后说「发到手机」"});
        }else if(!this.data.draft)this.setData({status:"没听清，请再说「乐奇」后讲出感想"});
      };
      this.setData({recording:true,status:review ? "请说「发到手机」或「取消口述」" : "正在听，请说出你的感想"});
      recognition.start();
    } catch(e){this.recognition=null;this.setData({recording:false,status:e.message || "麦克风未启动，请检查眼镜权限"});}
  },
  discard(){this.draftTarget=null;this.setData({draft:"",status:"已取消"});},
  sendToPhone(){
    const target=this.draftTarget, text=this.data.draft;
    if(!target || !text || this.data.recording)return;
    return this.perform(async()=>{
      await this.call("/books/"+target.bookId+"/dictations/"+target.id,"PUT",{
        passageId:target.passageId,version:target.version,text
      });
      this.setData({draft:""});this.draftTarget=null;
    },"已发送。请在手机本段的私人笔记中核对。");
  },
  save(){
    const target=this.draftTarget;
    if(!target || !this.data.draft)return;
    return this.perform(async()=>{
      await this.call("/books/"+target.bookId+"/notes","POST",{id:target.id,passageId:target.passageId,version:target.version,text:this.data.draft});
      this.setData({draft:""});this.draftTarget=null;
    },"已保存私人笔记");
  }
};
</script>
<page>
  <view class="reader">
    <text class="line">{{status}}</text>
    <text ink:if="{{paired && !voiceStatus && !recording && !draft}}" class="line">说「乐奇」，再说感想</text>
    <text class="meta">{{source}}</text>
    <text class="title">{{title}}</text>
    <view ink:if="{{!paired}}"><text class="code">{{code}}</text><text>手机打开本书，点「使用眼镜？连接设备」，输入上面的八位码。</text></view>
    <view ink:if="{{draft}}"><text class="line">核对私人笔记</text><text class="line">{{draft}}</text><button bindtap="sendToPhone" disabled="{{recording}}">发到手机修改</button><button bindtap="save" disabled="{{recording}}">直接保存笔记</button><button disabled="{{recording}}" bindtap="discard">取消</button></view>
    <view ink:if="{{paired && !draft}}">
      <button ink:if="{{!voiceStatus}}" bindtap="dictate">{{recording ? "结束口述" : "口述感想"}}</button>
      <text ink:if="{{excerpt}}" class="line">{{excerpt}}</text>
      <text class="line">{{guide}}</text><text class="line">{{question}}</text>
      <button ink:if="{{voiceEnabled}}" bindtap="conversation">{{voiceStatus ? "结束或取消对话" : "和小墨聊本段"}}</button>
      <text ink:if="{{voiceStatus}}" class="line">{{voiceStatus === "requested" ? "等待手机确认" : (voiceStatus === "active" ? "声网会话已创建" : "正在处理会话")}}</text>
      <view ink:if="{{!voiceStatus}}" class="controls"><button bindtap="previous">上一段</button><button bindtap="speak">朗读</button><button bindtap="next">下一段</button></view>
    </view>
  </view>
</page>
<style>
.reader {padding:12px;color:#00ff76;background:#000000;}
.title,.code,.line,.meta {display:block;margin-bottom:8px;}
.title,.code {font-size:28px;font-weight:bold;}
.line {font-size:20px;}
.controls {display:flex;flex-direction:row;}
button {font-size:18px;border:1px solid #00ff76;color:#00ff76;background:#000000;}
</style>
