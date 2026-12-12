<script def>
{"target":"_blank","navigationBarTitleText":"小墨书童","description":"打开已配对的书，逐段阅读并记录私人感想"}
</script>
<script setup>
const base = "https://island.joyhouse.chat/api/guided";
const deviceKey = "island-guided-device";
export default {
  data: { screenText:"", screenLabel:"", more:false, code:"", paired:false, title:"小墨书童", source:"", guide:"", question:"", excerpt:"", draft:"", status:"", recording:false, retryAvailable:false, voiceEnabled:false, voiceStatus:"" },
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
    if(!this.recognition)this.listen("command");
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
    this.cardKey="";this.screens=[];
    this.token="";
    this.current=null;
    localStorage.removeItem(deviceKey);
    localStorage.removeItem(deviceKey+"-code");
    this.recognition?.abort();
    this.recognition=null;
    this.draftTarget=null;
    this.setData({paired:false,recording:false,draft:"",code:"",guide:"",excerpt:"",source:"",question:"",title:"小墨书童"});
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
    if(voice.status && !this.data.voiceStatus){const recognition=this.recognition;this.recognition=null;recognition?.abort();this.setData({recording:false});speechSynthesis.cancel();}
    this.setData({voiceEnabled:!!voice.enabled,voiceStatus:voice.status || ""});

    if(!this.data.paired)this.setData({status:"眼镜已连接"});
    this.setData({paired:true,title:passage.title,source:"原书第 "+passage.page+" 页",code:""});
    const key=[state.bookId,state.version,passage.page,passage.guide,passage.question,state.pagePrepared].join("|");
    if(key!==this.cardKey){
      this.cardKey=key;
      this.parts=this.splitText(passage.guide);
      const kind=state.pagePrepared ? "解释" : "本段导读";
      this.screens=this.parts.map((text,i)=>({text,label:kind+" "+(i+1)+"/"+this.parts.length}));
      this.questionStart=this.screens.length;
      if(passage.question){
        const questions=this.splitText(passage.question);
        questions.forEach((text,i)=>this.screens.push({text,label:"问题 "+(i+1)+"/"+questions.length}));
      }
      this.showScreen(0);
    }
  },
  splitText(value){
    const chars=Array.from((value || "本页暂时没有解释。").trim().replace(/\s+/g," "));
    const parts=[];
    while(chars.length){
      let end=Math.min(42,chars.length);
      if(end<chars.length){
        for(let i=end-1;i>=20;i--)if("。？！；，、 ".includes(chars[i])){end=i+1;break;}
      }
      parts.push(chars.splice(0,end).join("").trim());
    }
    return parts;
  },
  showScreen(index){
    if(!this.screens?.length)return;
    this.screenIndex=Math.max(0,Math.min(index,this.screens.length-1));
    const screen=this.screens[this.screenIndex];
    this.setData({screenText:screen.text,screenLabel:screen.label,more:false});
  },
  previousScreen(){this.showScreen(this.screenIndex-1);},
  nextScreen(){this.showScreen(this.screenIndex+1);},
  questionScreen(){this.showScreen(this.questionStart);},
  explainScreen(){this.showScreen(0);},
  tools(){this.setData({more:!this.data.more});},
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
    const page=state.passage.page+delta;
    if(!state.pageCount){this.setData({status:"本书暂未建立原书页码索引"});return;}
    if(page<1 || page>state.pageCount){this.setData({status:page<1?"已是第一页":"已是最后一页"});return;}
    return this.perform(()=>this.call("/books/"+state.bookId+"/position","PUT",{page,version:state.version,revision:state.revision}),"");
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
    const text=this.data.screenText;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text),"enqueue");
  },
  dictate(){
    if(this.recognition){this.recognition.stop();return;}
    if(!this.current || this.running || this.data.draft || this.data.voiceStatus)return;
    this.listen("note");
  },
  listen(mode){
    try {
      speechSynthesis.cancel();
      const state=this.current;
      const recognition=new SpeechRecognition();
      this.recognition=recognition;
      recognition.lang="zh-CN";
      recognition.interimResults=false;
      const target=mode==="note" ? {bookId:state.bookId,version:state.version,passageId:state.passage.id,id:globalThis.crypto?.randomUUID?.() || state.noteId} : null;
      let text="";
      recognition.onresult=event=>{
        if(!this.active || this.recognition!==recognition)return;
        text=Array.from(event.results).filter(result=>result.isFinal!==false)
          .map(result=>result[0]?.transcript || "").join("").trim().slice(0,1000);
      };
      recognition.onerror=e=>{
        if(!this.active || this.recognition!==recognition)return;
        this.recognition=null;
        this.setData({status:e.message || "没听清，请重试",recording:false});
      };
      recognition.onend=()=>{
        if(!this.active || this.hidden || this.recognition!==recognition)return;
        this.recognition=null;this.setData({recording:false});
        if(!this.current || this.data.voiceStatus)return;
        if(mode==="command"){
          const command=text.replace(/[\s，。！？、,.!?]/g,"");
          if(this.data.draft){
            if(command==="重试")return this.deliverDraft();
            if(command==="取消口述")return this.discard();
          }else{
            if(command==="口述感想")return this.dictate();
            if(command==="下一屏")return this.nextScreen();
            if(command==="上一屏")return this.previousScreen();
            if(command==="看问题")return this.questionScreen();
            if(command==="回到解释" || command==="看解释")return this.explainScreen();
            if(command==="原书下一页" || command==="下一页")return this.next();
            if(command==="原书上一页" || command==="上一页")return this.previous();
          }
          this.setData({status:this.data.draft ? "可说「重试」或「取消口述」" : "要记下想法，请说「乐奇」，再说「口述感想」"});
          return;
        }
        if(!text){this.setData({status:"没听清，请重新口述"});return;}
        this.draftTarget=target;
        this.setData({draft:text,status:"正在同步口述草稿"});
        return this.deliverDraft();
      };
      this.setData({recording:true,status:mode==="note" ? "请说感想，停顿后草稿将同步到手机" : (this.data.draft ? "请说「重试」或「取消口述」" : "请说「口述感想」")});
      recognition.start();
    } catch(e){this.recognition=null;this.setData({recording:false,status:e.message || "麦克风未启动，请检查眼镜权限"});}
  },
  discard(){
    if(this.running)return;
    this.draftTarget=null;this.setData({draft:"",status:"已取消口述"});
  },
  deliverDraft(){
    const target=this.draftTarget, text=this.data.draft;
    if(!target || !text || this.running || this.data.recording || this.data.voiceStatus)return;
    this.setData({retryAvailable:false});
    return this.perform(async()=>{
      await this.call("/books/"+target.bookId+"/dictations/"+target.id,"PUT",{
        passageId:target.passageId,version:target.version,text
      });
      this.draftTarget=null;this.setData({draft:""});
    },"草稿已到手机，可继续阅读").then(()=>{
      if(this.active && this.data.draft)this.setData({retryAvailable:true});
    });
  }
};
</script>
<page>
  <view class="reader">
    <text class="line">{{status}}</text>
    <text class="meta">{{source}}</text>
    <view ink:if="{{!paired}}"><text class="title">小墨书童</text><text class="code">{{code}}</text><text>手机打开本书，在连接设置里输入八位码。</text></view>
    <view ink:if="{{paired}}">
      <text class="meta">{{screenLabel}}</text>
      <text class="line">{{screenText}}</text>
      <view class="controls"><button bindtap="previousScreen">上一屏</button><button bindtap="nextScreen">下一屏</button><button bindtap="tools">工具</button></view>
      <view ink:if="{{!more && !draft && !recording}}" class="controls"><button bindtap="previous">原书上一页</button><button bindtap="next">原书下一页</button></view>
      <view ink:if="{{more || draft || recording || voiceStatus}}">
      <button bindtap="speak">朗读本屏</button>
      <button ink:if="{{!voiceStatus && !draft}}" bindtap="dictate">{{recording ? "结束聆听" : "口述感想"}}</button>
      <view ink:if="{{draft && !voiceStatus && retryAvailable}}"><button bindtap="deliverDraft">重试</button><button bindtap="discard">取消口述</button></view>
      <button ink:if="{{voiceEnabled && !draft}}" bindtap="conversation">{{voiceStatus ? "结束或取消对话" : "和小墨聊本段"}}</button>
      <text ink:if="{{voiceStatus}}" class="line">{{voiceStatus === "requested" ? "等待手机确认" : (voiceStatus === "active" ? "声网会话已创建" : "正在处理会话")}}</text>
      </view>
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
