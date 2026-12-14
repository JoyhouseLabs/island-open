<script def>
{"target":"_blank","navigationBarTitleText":"小墨书童","description":"在主岛配对一次，跟随游戏、学习和阅读"}
</script>
<script setup>
import { createAgoraVoiceSession } from "../../lib/agora-aiui/session.js";
const base = "https://island.joyhouse.chat/api/guided";
// Keep the original official key. Custom builds never read the unscoped slot.
const deviceKey = base === "https://island.joyhouse.chat" + "/api/guided"
  ? "island-guided-device" : "island-guided-device:" + base;
// Keep touch, temple navigation, and the displayed actions in the same order.
function readerActions(state) {
  if (!state.paired) return [];
  if (state.islandMode) {
    if(state.directPhase)return [["endDirect",state.directPhase==="connecting" ? "取消连接" : "结束通话"],["mapOverview","岛上视野"]];
    if(state.recording)return [["finishListening","结束聆听"]];
    const actions=[];
    if(state.glassesEnabled)actions.push(["conversation","开始对话"]);
    if (state.canAsk && !state.recording) actions.push(["mapAsk","问小墨"]);
    actions.push(["mapOverview","岛上视野"]);
    if (state.mapAnswer || state.mapPages) actions.push(["nextScreen","下一屏"],["previousScreen","上一屏"]);
    return actions;
  }
  const screens=[["previousScreen","上一屏"],["nextScreen","下一屏"]];
  if (state.directPhase) return [...screens,["endDirect",state.directPhase==="connecting" ? "取消连接" : "结束眼镜通话"]];
  if (state.voiceStatus) return [...screens,["androidConversation","结束或取消对话"]];
  if (state.recording) return [...screens,["dictate","结束聆听"]];
  if (state.draft) return state.retryAvailable ? [...screens,["deliverDraft","重试"],["discard","取消口述"]] : screens;
  if (state.more) {
    const tools=[["tools","返回"],["speak","朗读本屏"]];
    if (!state.isCard) tools.push(["dictate","口述感想"]);
    if (state.voiceEnabled && !state.isCard) tools.push(["androidConversation","用安卓通话"]);
    return tools;
  }
  const actions=[...screens,["tools","工具"]];
  if (!state.isCard) actions.push(["previous","原书上一页"],["next","原书下一页"]);
  if (state.glassesEnabled) actions.push(["conversation","在眼镜上和小墨聊"]);
  return actions;
}
export default {
  data: { islandMode:false, canAsk:false, mapAnswer:false, mapPages:false, isCard:false, selected:"nextScreen", buttons:[], screenText:"", screenLabel:"", more:false, code:"", paired:false, title:"小墨书童", source:"", guide:"", question:"", excerpt:"", draft:"", status:"", recording:false, retryAvailable:false, voiceEnabled:false, glassesEnabled:false, directPhase:"", setupLabel:"", voiceStatus:"", voiceTransport:"" },
  update(patch) {
    if (["islandMode","canAsk","mapAnswer","mapPages","isCard","selected","paired","more","directPhase","voiceStatus","recording","draft","retryAvailable","voiceEnabled","glassesEnabled"].some(key=>key in patch)) {
      const state={...this.data,...patch};
      const actions=readerActions(state);
      const index=actions.findIndex(([id])=>id===state.selected);
      const cursor=index>=0 ? index : Math.max(0,actions.findIndex(([id])=>id==="nextScreen"));
      const start=Math.floor(cursor/3)*3;
      patch.selected=actions[cursor]?.[0] || "";
      patch.buttons=actions.slice(start,start+3).map(([id,label])=>({
        id, label, chosen:id===patch.selected
      }));
    }
    this.setData(patch);
  },
  onKeyUp(event) {
    if (!this.active || this.hidden) return;
    const actions=readerActions(this.data);
    if (!actions.length) return;
    const index=actions.findIndex(([id])=>id===this.data.selected);
    if (event.code==="Enter") {
      event.preventDefault();
      // Some temple taps dispatch both a button tap and Enter.
      if (Date.now()<(this.ignoreConfirmUntil || 0))return;
      if (index>=0) return this[actions[index][0]]();
      return;
    }
    const backwards=event.code==="ArrowUp" || event.code==="ArrowLeft";
    if (!backwards && event.code!=="ArrowDown" && event.code!=="ArrowRight") return;
    event.preventDefault();
    const next=(Math.max(0,index)+(backwards ? -1 : 1)+actions.length)%actions.length;
    this.update({selected:actions[next][0]});
  },
  tapAction(event) {
    if(!this.active || this.hidden)return;
    const id=event.currentTarget.dataset.action;
    if (!this.data.buttons.some(button=>button.id===id)) return;
    this.update({selected:id});
    return this[id]();
  },
  onLoad() {
    this.active = true;
    // The main island owns every scene, including the reader.
    this.loadMode(true);
    this.legacyToken=localStorage.getItem(deviceKey) || "";
    this.tick();
    let seconds=0;
    this.timer=setInterval(()=>{
      if(this.data.islandMode){
        if(!this.hidden && Date.now()>=(this.retryAt || 0))this.tick();
      }else if(++seconds%4===0)this.tick();
    },1000);
  },
  storageKey(){return this.data.islandMode ? deviceKey+"-map" : deviceKey;},
  loadMode(islandMode){
    const key=islandMode ? deviceKey+"-map" : deviceKey;
    this.current=null;this.cardKey="";this.screens=[];this.lastArea=null;this.retryAt=0;this.failures=0;
    this.token=localStorage.getItem(key) || "";
    this.lastCaption="";this.update({islandMode,glassesEnabled:false,paired:false,more:false,isCard:false,mapAnswer:false,mapPages:false,canAsk:false,
      status:this.token ? "正在恢复主岛连接…" : "正在获取配对码…",source:"",screenText:"",screenLabel:"",code:""});
  },
  mapOverview(){
    const s=this.current;
    if(!s?.view)return;
    const facing=s.view.facing?.name, nearby=s.view.nearby?.name;
    const who=facing && facing===nearby ? "正看着"+facing+"，可以和它交谈。" :
      (facing ? "正看着："+facing+"。" : "")+(nearby ? "可以和"+nearby+"交谈。" : "");
    const parts=this.splitText((who+(s.view.hint || "")) || "转动镜头看看周围，走近伙伴可以交谈。");
    this.screens=parts.map((text,i)=>({label:parts.length>1 ? "向导 "+(i+1)+"/"+parts.length : "岛上视野",text}));
    this.update({mapAnswer:false,mapPages:parts.length>1});this.showScreen(0);
  },
  showMap(snapshot){
    const s={world:snapshot.world,revision:snapshot.revision,canAsk:snapshot.canAsk,view:snapshot.observation?.view,location:snapshot.observation?.title};
    const previous=this.current;
    this.current=s;
    const changed=!previous || s.world!==previous.world || s.revision!==previous.revision || !!s.view!==!!previous.view;
    const voice=snapshot.voice;
    const talking=this.direct?.guide && this.data.directPhase==="active";
    if(talking && this.direct.id!==voice?.id && Date.now()>this.direct.started+3000){
      this.endDirect();
      return;
    }
    const label=talking ? (voice?.synced ? "通话中" : "同步中") : "";
    this.update({paired:true,code:"",glassesEnabled:!!s.view && !!voice?.enabled,canAsk:!!s.view && s.canAsk,
      source:(label ? label+" · " : "")+(s.location || "岛上向导")});
    if(!s.view){
      this.lastArea=null;this.screens=[];
      this.update({status:"",mapAnswer:false,mapPages:false,screenLabel:"等待视野",screenText:"请将游戏窗口切回前台。换窗口后在岛上向导里选择「已配对，跟随此窗口」。"});return;
    }
    if(changed){
      if(!this.direct)speechSynthesis.cancel();
      if(Date.now()>(this.noticeUntil || 0))this.update({status:this.lastArea && this.lastArea!==s.location ? "已到"+s.location : ""});
      this.lastArea=s.location;this.mapOverview();
    }else if(!this.recognition && !this.mapPending && !this.direct && Date.now()>(this.noticeUntil || 0))this.update({status:""});
    if(talking && voice?.synced && voice.caption?.key && voice.caption.key!==this.lastCaption){
      this.lastCaption=voice.caption.key;
      this.screens=[{text:voice.caption.text,label:"小墨"}];
      this.update({mapAnswer:true,status:""});this.showScreen(0);
    }
  },
  finishListening(){this.recognition?.stop();},
  mapAsk(){
    if(this.data.canAsk && !this.direct && !this.recognition && !this.mapPending)this.listen("mapQuestion");
  },
  async answerMap(state,question){
    if(!question){this.noticeUntil=Date.now()+3500;this.update({status:"没听清，请再问一次"});return;}
    if(!state?.view || this.direct || this.mapPending)return;
    this.mapPending=true;
    this.update({status:"小墨在想…"});
    try {
      const result=await this.call("/island/question","POST",{world:state.world,revision:state.revision,question:question.slice(0,240)});
      if(!this.active || this.hidden || !this.data.islandMode || !this.current?.view || result.world!==this.current.world || result.revision!==this.current.revision)return;
      const parts=this.splitText(result.answer);
      this.screens=parts.map((text,i)=>({text,label:"回答 "+(i+1)+"/"+parts.length}));
      this.update({mapAnswer:true,status:""});this.showScreen(0);
      try{speechSynthesis.speak(new SpeechSynthesisUtterance(result.answer),"enqueue");}catch{}
    }catch(e){this.noticeUntil=Date.now()+4000;if(this.active && this.data.islandMode)this.update({status:e.message || "暂时无法回答"});}
    finally{this.mapPending=false;}
  },
  onHide() {
    this.hidden=true;
    speechSynthesis.cancel();
    void this.endDirect();
    const recognition=this.recognition;
    this.recognition=null;
    this.update({recording:false});
    recognition?.abort();
  },
  onShow(){this.hidden=false;if(this.data.islandMode){this.retryAt=0;this.tick();}},
  onVoiceWakeup(event){
    if(!this.active || this.hidden)return;
    if(this.direct){
      event.preventDefault();
      if(!this.recognition)this.listen("stopCall");
      return;
    }
    if(!this.current || this.data.voiceStatus || this.mapPending || this.running)return;
    event.preventDefault();
    if(!this.recognition)this.listen("command");
  },
  onUnload() {
    this.active=false;
    void this.endDirect();
    clearInterval(this.timer);
    this.recognition?.abort();
    speechSynthesis.cancel();
  },
  async call(path, method="GET", body, signal, token=this.token) {
    const response = await fetch(base+path, {
      method, signal, cache:"no-store", headers:{ Accept:"application/json", ...(path==="/device" && this.direct?.id && this.data.directPhase==="active" ? {"X-Island-Voice":this.direct.id} : {}), ...(body ? {"Content-Type":"application/json"} : {}), ...(token ? {Authorization:"Bearer "+token} : {}) },
      ...(body ? {body:JSON.stringify(body)} : {})
    });
    const step=path==="/devices" ? "获取配对码" : path==="/device" ? "同步书页" : "连接伴读服务";
    const invalidReply=()=>new Error(step+"未成功（HTTP "+response.status+"），请检查眼镜网络。");
    const type=response.headers?.get("content-type") || "";
    if(type && !/^(application\/json|[^;]+\+json)(?:\s*;|$)/i.test(type))throw invalidReply();
    let result;
    try{result=await response.json();}catch{throw invalidReply();}
    if(!result || typeof result!=="object" || Array.isArray(result))throw invalidReply();
    if(!response.ok) {
      if(response.status===401 && result.error?.code==="DEVICE_EXPIRED"){
        if(token!==this.token)return null;
        this.resetDevice();
      }
      throw new Error(result.error?.message || "连接失败，请重试");
    }
    if(path==="/devices" && (typeof result.token!=="string" || !result.token || !/^\d{8}$/.test(result.code)))throw invalidReply();
    if(path==="/island/device" && (typeof result.paired!=="boolean" || (result.paired && !result.world)))throw invalidReply();
    if(path==="/device" && (typeof result.paired!=="boolean" || (result.paired && !result.passage)))throw invalidReply();
    return result;
  },
  resetDevice() {
    void this.endDirect();
    this.update({voiceEnabled:false,glassesEnabled:false,voiceStatus:""});
    this.cardKey="";this.screens=[];
    this.token="";
    this.current=null;
    localStorage.removeItem(this.storageKey());
    localStorage.removeItem(this.storageKey()+"-code");
    this.recognition?.abort();
    this.recognition=null;
    this.draftTarget=null;
    this.update({paired:false,recording:false,draft:"",code:"",guide:"",excerpt:"",source:"",question:"",title:"小墨书童"});
  },
  checkPairing(state){
    const key=this.storageKey()+"-code";
    if(state.paired){
      if(!this.data.paired && typeof localStorage!=="undefined")localStorage.removeItem(key);
      return true;
    }
    // A code cached at startup may already have been consumed by another screen.
    if(!this.data.code){
      const code=localStorage.getItem(key);
      if(!code){this.resetDevice();return false;}
      this.update({code,status:"五分钟内有效，配对后自动跟随。"});
    }
    return false;
  },
  async islandSnapshot(token){
    const abort=new AbortController();
    const timer=setTimeout(()=>abort.abort(),4000);
    try{return await this.call("/island/device","GET",undefined,abort.signal,token);}
    finally{clearTimeout(timer);}
  },
  async refresh() {
    if(this.data.islandMode){
      let state=this.token ? await this.islandSnapshot(this.token) : null;
      if(!this.active || this.hidden)return;
      // 1.0.18 could store a valid island binding in its book slot.
      // Only migrate a confirmed binding, never a book permission or unused code.
      if(!state?.paired && this.legacyToken && this.legacyToken!==this.token){
        const saved=await this.islandSnapshot(this.legacyToken);
        if(!this.active || this.hidden)return;
        if(saved?.paired){
          localStorage.setItem(this.storageKey(),this.legacyToken);
          this.token=this.legacyToken;
          localStorage.removeItem(deviceKey);
          localStorage.removeItem(deviceKey+"-code");
          state=saved;
        }
      }
      this.legacyToken="";
      if(state){
        if(this.checkPairing(state))this.showMap(state);
        else if(this.data.code && this.failures)this.update({status:"五分钟内有效，配对后自动跟随。"});
        return;
      }
    }
    if (!this.token) {
      const pair = await this.call("/devices","POST",{});
      if(!this.active)return;
      this.token=pair.token;
      localStorage.setItem(this.storageKey(),pair.token);
      localStorage.setItem(this.storageKey()+"-code",pair.code);
      this.update({code:pair.code,status:"五分钟内有效，配对后自动跟随。"});
      return;
    }
    const checkedId=this.direct?.id;
    const state=await this.call("/device");
    if (!this.active || !this.checkPairing(state)) return;
    const card=state.focus?.card;
    const passage=state.observation || state.passage;
    this.current=state;
    // Poll responses can reach the HUD after a local hangup.
    if(state.voice?.id && state.voice.id===this.dismissedVoice){
      state.voice={enabled:state.voice.enabled,glassesEnabled:state.voice.glassesEnabled};
    }
    const voice=state.voice || {};
    if(voice.status && !this.data.voiceStatus && !this.direct){const recognition=this.recognition;this.recognition=null;recognition?.abort();this.update({recording:false});speechSynthesis.cancel();}
    if(checkedId && this.direct?.id===checkedId &&
       (voice.id!==checkedId || voice.status==="closing" || this.direct.revision!==state.revision || this.direct.focusRevision!==(state.focus?.revision ?? 0))) void this.endDirect();
    this.update({voiceEnabled:!!voice.enabled,glassesEnabled:!!voice.glassesEnabled,voiceStatus:voice.status || "",voiceTransport:voice.transport || ""});

    if(!this.data.paired)this.update({status:"眼镜已连接"});
    this.update({paired:true,isCard:!!card,title:passage.title,source:state.observation?.source || ("原书第 "+state.passage.page+" 页"),code:""});
    const key=[state.focus?.revision,card?.code,state.bookId,state.version,state.observation?.objectId,state.passage.page,passage.guide,passage.question,state.pagePrepared].join("|");
    if(key!==this.cardKey){
      this.cardKey=key;
      this.parts=this.splitText(passage.guide);
      const kind=card || state.pagePrepared ? "解释" : "本段导读";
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
      // Four lines of about 20 full-width characters on the glasses.
      let end=Math.min(80,chars.length);
      if(end<chars.length){
        for(let i=end-1;i>=60;i--)if("。？！；，、 ".includes(chars[i])){end=i+1;break;}
      }
      parts.push(chars.splice(0,end).join("").trim());
    }
    return parts;
  },
  showScreen(index){
    if(!this.screens?.length)return;
    this.screenIndex=Math.max(0,Math.min(index,this.screens.length-1));
    const screen=this.screens[this.screenIndex];
    this.update({screenText:screen.text,screenLabel:screen.label,more:false});
  },
  previousScreen(){this.showScreen(this.screenIndex-1);},
  nextScreen(){this.showScreen(this.screenIndex+1);},
  questionScreen(){this.showScreen(this.questionStart);},
  explainScreen(){this.showScreen(0);},
  tools(){this.update({more:!this.data.more});},
  async tick() {
    if(!this.active || this.polling || this.running) return;
    this.polling=this.refresh();
    try{
      await this.polling;
      this.failures=0;this.retryAt=0;
      if(this.active && this.pollError && this.data.status===this.pollError)
        this.update({status:this.data.paired ? "眼镜已连接" : "请在主岛输入配对码。"});
      this.pollError="";
    }catch(e){
      await this.endDirect();
      if(this.data.islandMode && this.token){
        if(this.direct?.guide && this.failures>=2)void this.endDirect();
        this.retryAt=Date.now()+1000*Math.pow(2,Math.min(this.failures || 0,3));
        this.failures=(this.failures || 0)+1;
        this.current=null;this.screens=[];this.lastArea=null;
        if(this.active && !this.data.paired)this.update({status:"正在重新连接主岛…"});
        if(this.active && this.data.paired)this.update({source:"岛上向导",screenLabel:"重连中",screenText:"连接中断，正在重新获取当前位置。",canAsk:false,mapAnswer:false,mapPages:false,status:""});
        return;
      }
      this.pollError=(e.message || "连接暂时中断")+" 正在重试。";
      if(this.active)this.update(this.data.islandMode ? {status:this.pollError,canAsk:false} : {status:this.pollError});
    }
    finally{this.polling=null;}
  },
  async perform(action, status) {
    if(this.running || !this.current)return;
    this.running=true;
    try{
      if(this.polling)await this.polling;
      if(!this.active || !this.current)return;
      await action();await this.refresh();if(this.active)this.update({status});
    }catch(e){if(this.active)this.update({status:e.message || "操作未完成，请重试"});}
    finally{this.running=false;}
  },
  move(delta) {
    if(!this.current || this.data.draft || this.recognition || this.data.voiceStatus || this.direct)return;
    const state=this.current;
    if(state.focus?.card)return;
    const page=state.passage.page+delta;
    if(!state.pageCount){this.update({status:"本书暂未建立原书页码索引"});return;}
    if(page<1 || page>state.pageCount){this.update({status:page<1?"已是第一页":"已是最后一页"});return;}
    return this.perform(()=>this.call("/books/"+state.bookId+"/position","PUT",{page,version:state.version,revision:state.revision}),"");
  },
  previous(){return this.move(-1);},
  next(){return this.move(1);},
  async conversation(){
    if(this.direct || Date.now()<(this.ignoreConfirmUntil || 0))return;
    if(!this.active || this.hidden || this.running || !this.current || this.current.voice?.id ||
       this.data.draft || this.recognition || !this.data.glassesEnabled)return;
    speechSynthesis.cancel();
    const state=this.current,guide=this.data.islandMode;
    if(guide && (!state.view || this.mapPending))return;
    const target=guide ? {} : {version:state.version,passageId:state.passage.id,revision:state.revision,focusRevision:state.focus?.revision ?? 0,
      screen:{kind:this.screenIndex>=this.questionStart ? "question" : "guide",text:this.data.screenText}};
    const path=guide ? "/island/voice" : "/books/"+state.bookId+"/voice";
    const call={id:null,guide,revision:state.revision,focusRevision:target.focusRevision};
    const stages={audio:"准备音频",ticket:"获取通话凭据",microphone:"打开麦克风",signaling:"联系声网",transport:"接通声音",agent:"邀请小墨"};
    const failures={audio:"音频未就绪，请重开小墨书童",ticket:"未获得通话凭据，请重试",microphone:"麦克风未就绪，请检查权限或占用",
      signaling:"声网未响应，请检查网络后重试",transport:"声音未接通，请切换网络或用「问小墨」",agent:"小墨未入会，请重新开始"};
    const session=createAgoraVoiceSession({timeout:30000,cleanupTimeout:2500,backend:{
      createSession:async()=>{
        // Let an in-flight reservation resolve so SDK cleanup can release its exact id after cancellation.
        let reservation;
        try{reservation=await this.call(path+"/glasses","POST",target);}
        catch(e){call.startError=e.message;throw e;}
        call.id=reservation.id;
        return reservation;
      },
      startAgent:async({sessionId,signal})=>{
        try{return await this.call(path+"/"+sessionId+"/glasses-start","POST",target,signal);}
        catch(e){call.startError=e.message;throw e;}
      },
      stopSession:({sessionId,signal})=>this.call(path+"/"+sessionId,"DELETE",undefined,signal),
    }});
    call.session=session;
    this.direct=call;
    this.update({directPhase:"connecting",setupLabel:stages.audio,selected:"endDirect",status:""});
    const stepChanged=()=>{
      if(this.direct!==call || call.started || call.cancelled)return;
      const {setup,lifecycle}=session.getState();
      if(lifecycle==="stopping"){
        clearTimeout(call.stepTimer);
        this.update({setupLabel:"正在结束连接"});return;
      }
      if(lifecycle!=="starting" || !stages[setup] || call.stage===setup)return;
      call.stage=setup;
      this.update({setupLabel:stages[setup]});
      clearTimeout(call.stepTimer);
      call.stepTimer=setTimeout(timeout,12000);
    };
    const release=(force=false)=>{
      if(this.direct!==call)return;
      const {lifecycle,error}=session.getState();
      if(force!==true && lifecycle!=="failed" && lifecycle!=="stopped")return;
      session.removeEventListener("statechange",release);
      session.removeEventListener("statechange",stepChanged);
      clearTimeout(call.stepTimer);
      clearTimeout(call.startTimer);
      this.direct=null;
      this.dismissedVoice=call.id;
      this.ignoreConfirmUntil=Date.now()+450;
      if(this.current?.voice?.id===call.id)this.current.voice=null;
      const listening=this.recognition;
      this.recognition=null;
      if(listening)try{listening.abort();}catch{}
      this.noticeUntil=Date.now()+10000;
      if(guide && this.active && this.current?.view)this.mapOverview();
      const hints={TIMEOUT:"连接超时，请检查网络后重新开始",UNSUPPORTED:"眼镜运行环境缺少双向语音能力",MICROPHONE:"请检查眼镜麦克风权限",
        MEDIA:"眼镜音频未连通，请核对网络和声网双向 WHIP 开通状态",BACKEND:"眼镜通话未能创建，请稍后再试",AGENT:"小墨未能加入通话"};
      const reason=call.cancelled ? (call.started ? "通话已结束" : "已取消连接") :
        call.startError || (error ? ((!call.started && failures[call.stage]) || hints[error.code] || "眼镜语音未接通") : "眼镜通话已结束");
      if(this.active)this.update({directPhase:"",setupLabel:"",recording:false,voiceStatus:"",selected:guide ? "conversation" : "nextScreen",
        ...(guide ? {source:this.current?.location || "岛上向导"} : {}),status:reason});
    };
    call.release=()=>release(true);
    const timeout=()=>{
      if(this.direct!==call || call.started)return;
      call.startError=failures[call.stage] || "连接超时，请重试";
      release(true);
      void session.stop().catch(()=>{});
    };
    session.addEventListener("statechange",stepChanged);
    session.addEventListener("statechange",release);
    call.startTimer=setTimeout(timeout,33000);
    try{
      await session.start();
      if(this.direct!==call || call.cancelled || this.hidden || !this.active)return;
      clearTimeout(call.stepTimer);
      clearTimeout(call.startTimer);
      call.started=Date.now();
      this.lastCaption="";
      this.update({directPhase:"active",setupLabel:"",...(guide ? {source:"通话中 · "+(this.current.location || "岛上向导")} : {}),
        status:guide ? "通话中 · 说「挂断」结束" : "已接通 · 唤醒后说「挂断」结束"});
    }catch{
      if(this.direct===call){
        if(!call.startError && !session.getState().error)call.startError="眼镜语音未接通，请重试";
        release(true);
        await session.stop().catch(()=>{});
      }
    }
  },
  endDirect(){
    const call=this.direct;
    if(!call || call.cancelled)return;
    call.cancelled=true;
    // stop() aborts startup and stops local tracks synchronously. Do not wait
    // for WHIP, the audio context or the server to acknowledge teardown.
    try{
      const pending=call.session.stop();
      pending?.catch(()=>{});
    }finally{call.release();}
  },
  androidConversation(){
    if(this.direct || !this.current || this.data.draft || this.recognition || !this.data.voiceEnabled)return;
    const s=this.current, path="/books/"+s.bookId+"/voice";
    if(s.voice?.id)return this.perform(()=>this.call(path+"/"+s.voice.id,"DELETE"),"已请求结束对话");
    speechSynthesis.cancel();
    return this.perform(()=>this.call(path+"/request","POST",{version:s.version,passageId:s.passage.id}),"请在安卓应用确认麦克风与播放设备");
  },
  speak(){
    if(!this.current || this.recognition || this.data.voiceStatus || this.direct)return;
    const text=this.data.screenText;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text),"enqueue");
  },
  dictate(){
    if(this.recognition){this.recognition.stop();return;}
    if(!this.current || this.running || this.data.draft || this.data.voiceStatus || this.direct)return;
    if(!this.data.isCard)this.listen("note");
  },
  listen(mode){
    try {
      speechSynthesis.cancel();
      const state=this.current;
      const stopping=mode==="stopCall" ? this.direct : null;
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
        this.update({status:stopping ? "请点按取消或挂断" : e.message || "没听清，请重试",recording:false});
      };
      recognition.onend=()=>{
        if(!this.active || this.hidden || this.recognition!==recognition)return;
        this.recognition=null;this.update({recording:false});
        if(stopping){
          if(this.direct!==stopping)return;
          const phrase=text.replace(/[\s，。！、,.!]/g,"");
          if(/^(?:乐奇)?(?:取消连接|结束对话|结束通话|结束眼镜通话|挂断)$/.test(phrase))return this.endDirect();
          this.update({status:"要停止请说「挂断」或点按按钮"});
          return;
        }
        if(!this.current || this.data.voiceStatus || this.direct)return;
        if(mode==="mapQuestion")return this.answerMap(state,text);
        if(mode==="command"){
          const command=text.replace(/[\s，。！？、,.!?]/g,"");
          if(this.data.islandMode){
            if(command==="开始对话" || command==="和小墨聊"){
              if(this.data.glassesEnabled)return this.conversation();
              this.noticeUntil=Date.now()+4000;this.update({status:"等待游戏视野或语音服务"});return;
            }
            if(command==="问小墨")return this.mapAsk();
            if(command.startsWith("问小墨") && this.data.canAsk)return this.answerMap(state,text.replace(/^\s*问小墨[\s，。！？、,.!?]*/,""));
            if(command==="下一屏")return this.nextScreen();
            if(command==="上一屏")return this.previousScreen();
            this.mapOverview();return;
          }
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
          this.update({status:this.data.draft ? "可说「重试」或「取消口述」" : "要记下想法，请说「乐奇」，再说「口述感想」"});
          return;
        }
        if(!text){this.update({status:"没听清，请重新口述"});return;}
        this.draftTarget=target;
        this.update({draft:text,status:"正在同步口述草稿"});
        return this.deliverDraft();
      };
      this.update({recording:true,status:stopping ? "请说「取消连接」或「挂断」" : mode==="mapQuestion" ? "请说你想问的岛上问题" : this.data.islandMode ? "可说「开始对话」或「问小墨」" : mode==="note" ? "请说感想，停顿后草稿将同步到手机" : (this.data.draft ? "请说「重试」或「取消口述」" : "请说「口述感想」")});
      recognition.start();
    } catch(e){this.recognition=null;this.update({recording:false,status:e.message || "麦克风未启动，请检查眼镜权限"});}
  },
  discard(){
    if(this.running)return;
    this.draftTarget=null;this.update({draft:"",status:"已取消口述"});
  },
  deliverDraft(){
    const target=this.draftTarget, text=this.data.draft;
    if(!target || !text || this.running || this.data.recording || this.data.voiceStatus || this.direct)return;
    this.update({retryAvailable:false});
    return this.perform(async()=>{
      await this.call("/books/"+target.bookId+"/dictations/"+target.id,"PUT",{
        passageId:target.passageId,version:target.version,text
      });
      this.draftTarget=null;this.update({draft:""});
    },"草稿已到手机，可继续阅读").then(()=>{
      if(this.active && this.data.draft)this.update({retryAvailable:true});
    });
  }
};
</script>
<page>
  <view class="reader {{paired ? 'reading' : ''}}">
    <view ink:if="{{!paired}}">
      <view ink:if="{{code}}">
        <text class="pair-title">主岛配对码</text>
        <text class="code">{{code}}</text>
        <text class="pair-hint">在主岛打开「岛上向导」，输入此码。</text>
      </view>
      <text class="notice">{{status}}</text>
    </view>
    <view ink:if="{{paired}}">
      <view class="controls">
        <button ink:for="{{buttons}}" ink:key="id" class="action {{item.chosen ? 'chosen' : ''}}" data-action="{{item.id}}" bindtap="tapAction">{{item.chosen ? '› ' : ''}}{{item.label}}</button>
      </view>
      <text ink:if="{{setupLabel && !recording}}" class="body">{{setupLabel}}…</text>
      <text ink:if="{{(!setupLabel || recording) && status && status !== '眼镜已连接'}}" class="notice">{{status}}</text>
      <text class="location">{{source}} · {{screenLabel}}</text>
      <text class="body">{{screenText}}</text>
      <text ink:if="{{voiceStatus && !directPhase}}" class="notice">{{voiceStatus === "requested" ? (voiceTransport === "glasses" ? "等待眼镜连接" : "等待手机确认") : (voiceStatus === "active" ? "声网会话已创建" : "正在处理会话")}}</text>
    </view>
  </view>
</page>
<style>
.reader {padding:12px;color:#00ff76;background:#000000;}
.reading {padding:3px 10px;}
.location,.body,.notice {display:block;}
.location,.notice {font-size:16px;}
.body {font-size:20px;}
.pair-title {font-size:20px;margin-right:32px;}
.code {display:block;font-size:30px;font-weight:bold;margin:4px 0;}
.pair-hint {display:block;font-size:18px;}
.controls {display:flex;flex-direction:row;}
.action {font-size:18px;padding:2px 6px;margin-right:4px;border:1px solid #00ff76;color:#00ff76;background-color:#000000;}
.chosen {border:2px solid #00ff76;color:#000000;background-color:#00ff76;}
</style>
