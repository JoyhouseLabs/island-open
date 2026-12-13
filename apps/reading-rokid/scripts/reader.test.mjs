import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { randomUUID } from "node:crypto";

const ink = await readFile(new URL("../pages/reader/index.ink", import.meta.url), "utf8");
const script = ink.match(/<script setup>([\s\S]*?)<\/script>/)[1];
function screen(createAgoraVoiceSession, runtime = {}) {
  const calls = [];
  let recognizer;
  const api = vm.runInNewContext(script.replace(/^import .*;$/m, "").replace("export default", "globalThis.page ="), {
    AbortController, createAgoraVoiceSession, clearTimeout, setTimeout, ...runtime, crypto: { randomUUID }, speechSynthesis: { cancel() {} },
    SpeechRecognition: class {
      constructor() { recognizer = this; }
      start() {}
      abort() { this.onend(); }
      stop() { this.onend(); }
    }
  });
  api.active = true;
  api.setData = patch => Object.assign(api.data, patch);
  api.current = { bookId: "a", passage: { id: "p1" }, version: 2 };
  api.data.title = "第一段";
  const callServer = api.call.bind(api);
  const refreshState = api.refresh.bind(api);
  api.refresh = async () => {};
  api.call = async (...args) => { calls.push(args); };
  const finish = text => {
    recognizer.onresult({ results: [{ 0: { transcript: text }, isFinal: true }] });
    return recognizer.onend();
  };
  return {api, calls, finish, callServer, refreshState};
}
test("explicit dictation relays one draft when ASR ends, preserving its original passage", async () => {
  const {api,calls,finish}=screen();
  api.dictate();
  api.current = {bookId:"b", version:8, passage:{id:"p2"}};
  api.recognition.onresult({results:[{0:{transcript:"我的"},isFinal:false}]});
  assert.equal(calls.length,0);
  await finish("我的练习");
  assert.equal(calls.length,1);
  assert.match(calls[0][0],/^\/books\/a\/dictations\//);
  assert.deepEqual({...calls[0][2]}, {version:2, passageId:"p1",text:"我的练习"});
  assert.equal(calls[0][1],"PUT");
  assert.equal(api.data.draft,"");
  assert.doesNotMatch(ink,/直接保存笔记|发到手机修改|bindtap="save"/);
});
test("a failed transfer keeps the draft and retry reuses the exact target", async () => {
  const {api,calls,finish}=screen();
  const record=api.call;
  api.call=async (...args)=>{ await record(...args); throw Error("connection interrupted"); };
  api.dictate(); await finish("我的练习");
  assert.equal(api.data.retryAvailable,true);
  assert.equal(api.data.draft,"我的练习");
  api.current.passage.id="other"; api.call=record;
  await api.deliverDraft();
  assert.deepEqual(calls[0],calls[1]);assert.equal(api.data.draft,"");
});
test("the explicit Android option requests a phone handoff", async()=>{
  const {api,calls}=screen();
  api.data.voiceEnabled=true; api.current.voice={enabled:true};
  await api.androidConversation();
  assert.equal(calls[0][0],"/books/a/voice/request");
  assert.equal(calls[0][2].passageId,"p1");
  api.data.voiceStatus="active";api.current.voice.id="session";
  api.dictate();assert.equal(api.recognition,undefined);
  await api.androidConversation();assert.equal(calls[1][1],"DELETE");assert.equal(calls[1][0],"/books/a/voice/session");
});
test("a tap while the glasses refresh is executed once after the poll",async()=>{
  const {api,calls}=screen();let finish;
  api.current.pageCount=240;api.current.passage.page=104;api.current.revision=2;
  api.refresh=()=>new Promise(resolve=>{finish=resolve;});
  const poll=api.tick();const tap=api.next();
  await api.next();assert.equal(calls.length,0);
  api.refresh=async()=>{};finish();await poll;await tap;
  assert.equal(calls.length,1);assert.equal(calls[0][2].page,105);
});

test("a wakeup waits for the exact dictation command before collecting a draft", async () => {
  const {api,calls,finish}=screen();
  const wake=()=>api.onVoiceWakeup({preventDefault() {}});
  wake(); const recognition=api.recognition;
  wake(); assert.equal(api.recognition,recognition);
  await finish("暂时不口述感想"); assert.equal(calls.length,0);
  wake(); await finish("口述感想。"); assert.equal(calls.length,0);
  await finish("我还没决定是否发到手机");
  assert.equal(calls.length,1);assert.equal(calls[0][2].text,"我还没决定是否发到手机");
});
test("leaving the page or receiving no final speech never transfers text", async () => {
  const {api,calls,finish}=screen();
  api.dictate(); await finish(""); assert.equal(calls.length,0);
  api.dictate(); const recognition=api.recognition;
  recognition.onresult({results:[{0:{transcript:"未完成"},isFinal:true}]});
  api.onHide(); await recognition.onend();assert.equal(calls.length,0);
});
test("background and unpaired wakeups leave the host in control", () => {
  const {api}=screen();
  api.onHide();
  const event={preventDefault(){assert.fail("unexpected interception");}};
  api.onVoiceWakeup(event);
  api.onShow();
  api.current=null;
  api.onVoiceWakeup(event);
  assert.equal(api.data.recording,false);
});

test("explanation screens and questions stay on the same PDF page",()=>{
  const {api,calls}=screen();
  const long="判断需要结合证据。".repeat(15);
  const parts=api.splitText(long);
  assert.equal(parts.join(""),long);
  assert.equal(parts.length,2);
  assert.ok(parts.every(p=>Array.from(p).length<=80));
  assert.deepEqual(Array.from(api.splitText("读".repeat(81))),["读".repeat(80),"读"]);
  api.screens=parts.map(text=>({label:"解释",text}));
  api.questionStart=api.screens.length;api.screens.push({label:"问题",text:"你的理由是什么？"});
  api.explainScreen();api.nextScreen();assert.equal(api.screenIndex,1);
  api.questionScreen();assert.equal(api.data.screenLabel,"问题");
  api.nextScreen();assert.equal(api.data.screenLabel,"问题");assert.equal(calls.length,0);
});

test("a direct call reserves on the glasses, starts the agent after media and releases on hide",async()=>{
  let backend, phase="idle", notify;
  const session={addEventListener:(_event,fn)=>{notify=fn;},removeEventListener(){},getState:()=>({lifecycle:phase}),
    async start(){const r=await backend.createSession({});await backend.startAgent({sessionId:r.id});phase="running";},
    async stop(){phase="stopped";notify();await backend.stopSession({sessionId:"direct-call"});}};
  const {api,calls}=screen(options=>{backend=options.backend;return session;});
  api.data.glassesEnabled=true; api.current.revision=3;
  api.call=async(path,method,body)=>{calls.push({path,method,body});return {id:"direct-call"};};
  await api.conversation();
  assert.equal(api.data.directPhase,"active");
  assert.deepEqual(calls.map(c=>c.path),["/books/a/voice/glasses","/books/a/voice/direct-call/glasses-start"]);
  assert.equal(calls[1].body.revision,3);
  api.dictate();assert.equal(api.recognition,undefined);
  api.onHide();
  assert.equal(api.direct,null);
  assert.equal(calls.at(-1).method,"DELETE");
});

test("an HTML network reply preserves the pairing and the next JSON poll clears the error", async () => {
  for (const [status, type] of [[200,"text/html"],[502,"application/json"],[403,""]]) {
    const responses = [
      new Response("<html>gateway</html>", { status, headers: { "content-type": type } }),
      Response.json({ paired:false }),
    ];
    const { api, callServer, refreshState } = screen(undefined, { fetch: async (_url, init) => {
      assert.equal(init.headers.Accept, "application/json");
      return responses.shift();
    } });
    api.call=callServer;
    api.refresh=refreshState;
    api.token="existing-token";
    api.data.code="12345678";
    await api.tick();
    assert.match(api.data.status,new RegExp("同步书页.*HTTP "+status));
    assert.doesNotMatch(api.data.status,/unexpected|gateway/i);
    assert.equal(api.token,"existing-token");
    assert.equal(api.data.code,"12345678");
    await api.tick();
    assert.equal(api.data.status,"请在主岛输入配对码。");
  }
});
test("invalid successful pairing responses cannot be saved and a new code can be obtained on retry",async()=>{
  const saved=new Map();
  const responses=[Response.json({}),Response.json({token:"fresh",code:"87654321"})];
  const {api,callServer,refreshState}=screen(undefined,{fetch:async()=>responses.shift(),localStorage:{setItem:(k,v)=>saved.set(k,v)}});
  api.call=callServer;api.refresh=refreshState;
  await api.tick();
  assert.match(api.data.status,/获取配对码/);
  assert.equal(saved.size,0);
  await api.tick();
  assert.equal(saved.get("island-guided-device"),"fresh");
  assert.equal(api.data.code,"87654321");
});

test("temple swipes highlight one available action and confirmation runs it once",()=>{
  const {api}=screen();
  const key=code=>{let handled=false;api.onKeyUp({code,preventDefault(){handled=true;}});return handled;};
  api.update({paired:true,glassesEnabled:true,voiceEnabled:true});
  const selected=()=>Array.from(api.data.buttons).filter(b=>b.chosen).map(b=>b.label);
  assert.deepEqual(selected(),["下一屏"]);
  key("ArrowDown");assert.deepEqual(selected(),["工具"]);
  key("Enter");assert.deepEqual(selected(),["返回"]);
  key("ArrowUp");assert.deepEqual(selected(),["用安卓通话"]);
  key("ArrowDown");key("Enter");assert.equal(api.data.more,false);
  key("ArrowDown");key("ArrowDown");assert.deepEqual(selected(),["原书下一页"]);
  let turns=0;api.next=()=>{turns++;};key("Enter");assert.equal(turns,1);
  api.update({voiceStatus:"active"});
  assert.ok(!api.data.buttons.some(b=>b.id==="next"));
  assert.equal(key("Backspace"),false);
  api.hidden=true;assert.equal(key("Enter"),false);
});

test("a registered observation replaces the book screen, keeps the question and restores the page", async () => {
  const {api, refreshState}=screen();
  const book={kind:"book",objectId:"naval/1/104",source:"原书第 104 页",title:"书",guide:"书页讲解",question:"书页问题？"};
  const card={kind:"card",objectId:"XM-001",source:"观察卡 XM-001",title:"观察叶序",guide:"找连续几个节。",question:"叶片从哪长出？"};
  let focus={revision:0,card:null}, observation=book;
  api.token="paired";
  api.call=async()=>({paired:true,bookId:"naval",version:1,passage:{page:104},focus,observation});
  await refreshState();
  focus={revision:1,card:{code:"XM-001"}};observation=card;
  await refreshState();
  assert.equal(api.data.screenText,card.guide);
  api.questionScreen();await refreshState();
  assert.equal(api.data.screenText,card.question);
  api.next();assert.equal(api.running,undefined);
  focus={revision:2,card:null};observation=book;
  await refreshState();
  assert.equal(api.data.screenText,book.guide);
  assert.equal(api.data.source,"原书第 104 页");
});

test("map entry notification appears once; a delayed answer cannot replace a newer view",async()=>{
  const {api}=screen();
  const view={area:"garden",facing:{name:"闪电鸟"},nearby:{name:"水伊布"}};
  const state={world:"home",revision:1,observation:{kind:"island",objectId:"home",source:"主岛",title:"花园",view},canAsk:true};
  api.update({islandMode:true});api.showMap(state);
  const bed={...state,revision:2,observation:{...state.observation,title:"花圃旁",view:{...view,area:"flowerbed"}}};
  api.showMap(bed);
  assert.equal(api.data.status,"已到花圃旁");
  assert.match(api.data.screenText,/正看着：闪电鸟。可以和水伊布交谈/);
  api.showMap(bed);assert.equal(api.data.status,"");
  api.call=async()=>{api.showMap({...state,revision:3});return {world:"home",revision:2,answer:"旧答案"};};
  await api.answerMap(api.current,"面前是谁？");
  assert.equal(api.data.mapAnswer,false);
  api.showMap({...state,observation:null});
  assert.equal(api.data.canAsk,false);
  assert.equal(api.data.screenLabel,"等待视野");
});

function islandDevice(entries, fetch) {
  const saved=new Map(Object.entries(entries));
  const localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  const {api,callServer,refreshState}=screen(undefined,{localStorage,fetch,setInterval(){}});
  api.refresh=refreshState;
  api.call=callServer;
  api.onLoad();
  return {api,saved};
}
const deviceKey="island-guided-device";
const mapKey=deviceKey+"-map";
test("a pending island code is stable and Enter cannot switch to book pairing",async()=>{
  const {api,saved}=islandDevice({[mapKey]:"pending",[mapKey+"-code"]:"22222222",[deviceKey+"-mode"]:"book"},
    async url=>{assert.ok(url.endsWith("/island/device"));return Response.json({paired:false});});
  assert.equal(api.data.code,"");
  await api.polling;
  assert.equal(api.data.code,"22222222");
  assert.equal(api.data.buttons.length,0);
  await api.onKeyUp({code:"Enter",preventDefault(){}});
  await api.tick();
  assert.equal(api.data.islandMode,true);
  assert.equal(api.data.code,"22222222");
  assert.equal(saved.get(mapKey),"pending");
});
test("an island code used from the old book slot recovers without a new code, even after a network error",async()=>{
  const requests=[];
  const {api,saved}=islandDevice({[deviceKey]:"recovered",[mapKey]:"pending",[mapKey+"-code"]:"22222222"},async(url,init)=>{
    assert.ok(url.endsWith("/island/device"));
    requests.push(init.headers.Authorization);
    if(requests.length===2)throw Error("offline");
    if(init.headers.Authorization==="Bearer pending")return Response.json({paired:false});
    return Response.json({paired:true,world:"home",revision:1,observation:null});
  });
  await api.polling.catch(()=>{});
  assert.equal(api.data.code,"");
  await api.tick();
  assert.equal(api.data.paired,true);
  assert.equal(api.data.screenLabel,"等待视野");
  assert.equal(saved.get(mapKey),"recovered");
  assert.equal(saved.has(mapKey+"-code"),false);
  assert.equal(saved.has(deviceKey),false);
  assert.ok(!api.data.buttons.some(b=>b.id==="switchGuide"));
  await api.tick();
  assert.deepEqual(requests,["Bearer pending","Bearer recovered","Bearer pending","Bearer recovered","Bearer recovered"]);
});
test("a rejected book token cannot revoke a pending main-island code",async()=>{
  const {api,saved}=islandDevice({[deviceKey]:"book",[mapKey]:"pending",[mapKey+"-code"]:"12345678"},async(url,init)=>
    init.headers.Authorization==="Bearer book" ? Response.json({error:{code:"DEVICE_EXPIRED"}},{status:401}) : Response.json({paired:false}));
  await api.polling;
  assert.equal(saved.get(mapKey),"pending");
  assert.equal(api.data.code,"12345678");
  assert.equal(api.data.paired,false);
});
test("a valid island binding takes precedence over an older book and ignores malformed polls",async()=>{
  let count=0;
  const {api,saved}=islandDevice({[deviceKey]:"book",[mapKey]:"linked",[mapKey+"-code"]:"11111111"},async(url,init)=>{
    assert.equal(init.headers.Authorization,"Bearer linked");
    return Response.json(++count===2?{}:{paired:true,world:"home",revision:count,observation:{title:"书屋",view:{hint:"第"+count+"页"}}});
  });
  await api.polling;
  await api.tick();
  assert.equal(api.data.screenLabel,"重连中");
  assert.equal(api.data.code,"");
  assert.equal(saved.get(mapKey),"linked");
  await api.tick();
  assert.equal(api.data.screenText,"第3页");
});

test("guide follows rooms every second, hides stale data, and recovers to the latest page",async()=>{
  let tick, delay, attempts=0;
  const localStorage={getItem:k=>k.endsWith("-mode")?"island":"paired",removeItem(){}};
  const {api,refreshState}=screen(undefined,{localStorage,setInterval(fn,ms){tick=fn;delay=ms;}});
  api.refresh=refreshState;
  api.call=async()=>{
    attempts++;
    if(attempts===2)throw Error("offline");
    return {paired:true,world:"home",revision:attempts,canAsk:true,
      observation:{title:"林间书屋 · 第"+attempts+"页",view:{area:"room",room:"library",hint:"想一想这句话的意思。"}}};
  };
  api.onLoad();await api.polling;
  assert.equal(delay,1000);
  assert.equal(api.data.screenText,"想一想这句话的意思。");
  tick();await api.polling.catch(()=>{});
  assert.equal(api.data.screenLabel,"重连中");
  assert.equal(api.data.canAsk,false);
  tick();assert.equal(attempts,2);
  api.retryAt=0;tick();await api.polling;
  assert.equal(api.data.source,"林间书屋 · 第3页");
  assert.equal(api.data.canAsk,true);
  api.onHide();tick();assert.equal(attempts,3);
});

test("guide voice starts only on command, keeps the channel across pages, shows replies and releases on hide",async()=>{
  let backend, phase="idle", notify;
  const session={addEventListener:(_event,fn)=>{notify=fn;},removeEventListener(){},getState:()=>({lifecycle:phase}),
    async start(){const r=await backend.createSession({});await backend.startAgent({sessionId:r.id});phase="running";},
    async stop(){phase="stopped";notify();await backend.stopSession({sessionId:"guide-call"});}};
  const {api,calls,finish}=screen(options=>{backend=options.backend;return session;});
  api.call=async(path,method,body)=>{calls.push({path,method,body});return {id:"guide-call"};};
  api.update({islandMode:true});
  const snapshot={world:"home",revision:1,canAsk:true,voice:{enabled:true},observation:{title:"主岛",view:{area:"garden"}}};
  api.showMap(snapshot);
  assert.equal(calls.length,0);
  api.onVoiceWakeup({preventDefault(){}});
  await finish("开始对话。");
  try{
    assert.equal(api.data.directPhase,"active");
    assert.equal(api.data.buttons[0].label,"结束通话");
    const page={...snapshot,revision:2,voice:{enabled:true,id:"guide-call",synced:true,caption:{key:"one",text:"比较两种做法。"}},observation:{title:"书屋",view:{hint:"正在读书"}}};
    api.showMap(page);
    assert.equal(api.data.screenText,"比较两种做法。");
    api.showMap({...page,revision:3,voice:{...page.voice,synced:false}});
    assert.equal(api.data.screenText,"正在读书");
    assert.deepEqual(calls.map(x=>x.path),["/island/voice/glasses","/island/voice/guide-call/glasses-start"]);
  }finally{ api.onHide(); }
  assert.equal(calls.at(-1).method,"DELETE");
  assert.equal(calls.at(-1).path,"/island/voice/guide-call");
});

test("a one-shot spoken question reads its answer aloud without opening a continuous call",async()=>{
  const spoken=[];
  const {api,finish}=screen(null,{SpeechSynthesisUtterance:class{constructor(t){spoken.push(t);}}});
  api.update({islandMode:true});
  api.showMap({world:"home",revision:1,canAsk:true,observation:{title:"实验室",view:{hint:"观察"}}});
  api.call=async(path,_,body)=>{
    assert.equal(path,"/island/question");assert.equal(body.question,"我在哪里？");
    return {world:"home",revision:1,answer:"你在实验室。"};
  };
  api.onVoiceWakeup({preventDefault(){}});
  await finish("问小墨，我在哪里？");
  assert.equal(api.data.screenText,"你在实验室。");
  assert.deepEqual(spoken,["你在实验室。"]);
});

test("guide start rejection clears connecting without a later poll or SDK notification",async()=>{
  let backend;
  const session={addEventListener(){},removeEventListener(){},getState:()=>({lifecycle:"stopping"}),
    async start(){const r=await backend.createSession({});await backend.startAgent({sessionId:r.id});},
    async stop(){}};
  const {api}=screen(options=>{backend=options.backend;return session;});
  api.update({islandMode:true});
  const view={world:"home",revision:1,voice:{enabled:true},observation:{title:"书屋",view:{area:"room"}}};
  api.showMap(view);
  api.call=async path=>{
    if(path.endsWith("glasses-start")){
      api.showMap(view);
      assert.equal(api.data.buttons[0].label,"取消连接");
      throw Error("请回到当前窗口再试");
    }
    return {id:"retry"};
  };
  await api.conversation();
  assert.equal(api.direct,null);
  assert.equal(api.data.directPhase,"");
  assert.equal(api.data.source,"书屋");
  assert.match(api.data.status,/当前窗口/);
  assert.equal(api.data.buttons[0].label,"开始对话");
});

test("stuck audio setup reports the exact stage, cancels once and ignores late completion",async()=>{
  const timers=new Map(), listeners=new Set();
  let finish,stops=0,setup="microphone";
  const session={
    getState:()=>({lifecycle:"starting",setup}),
    addEventListener:(_,fn)=>listeners.add(fn),
    removeEventListener:(_,fn)=>listeners.delete(fn),
    start(){for(const fn of listeners)fn();return new Promise(resolve=>{finish=resolve;});},
    async stop(){stops++;}
  };
  const {api:clocked}=screen(()=>session,{
    setTimeout(fn,delay){timers.set(fn,delay);return fn;},clearTimeout(fn){timers.delete(fn);}
  });
  clocked.update({islandMode:true});
  const snapshot={world:"home",revision:1,voice:{enabled:true},observation:{title:"主岛",view:{area:"garden"}}};
  clocked.showMap(snapshot);
  const pending=clocked.conversation();
  assert.equal(clocked.data.setupLabel,"打开麦克风");
  setup="transport";for(const fn of listeners)fn();
  clocked.showMap(snapshot);
  assert.equal(clocked.data.setupLabel,"接通声音");
  const timeout=[...timers].find(([,ms])=>ms===12000)[0];
  timeout();
  assert.equal(stops,1);
  assert.equal(timers.size,0);
  assert.equal(clocked.data.buttons[0].label,"开始对话");
  assert.match(clocked.data.status,/声音未接通/);
  finish();await pending;
  assert.equal(clocked.data.directPhase,"");
  assert.equal(clocked.data.setupLabel,"");
});

test("real voice state machine handles a connected peer when the WHIP notification is missed",async t=>{
  const {createAgoraVoiceSession}=await import("../lib/agora-aiui/session.js");
  const track={readyState:"live",stop(){this.readyState="ended";}};
  const node=()=>({connect(){},disconnect(){},gain:{}});
  class Audio extends EventTarget{
    createAnalyser=node;createMediaStreamSource=node;createGain=node;
    async resume(){} async close(){}
  }
  class Whip{
    peerConnection=Object.assign(new EventTarget(),{addTransceiver(){},connectionState:"connecting"});
    async connect(){}
    waitForConnection(){
      setTimeout(()=>{this.peerConnection.connectionState="connected";},5);
      return new Promise(()=>{});
    }
    async close(){}
  }
  for(const [key,value] of Object.entries({AudioContext:Audio,WHIPSession:Whip,navigator:{mediaDevices:{
    async getUserMedia(){return {getAudioTracks:()=>[track],getTracks:()=>[track]};}
  }}})){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];});
  }
  const stages=new Set();
  let starts=0;
  const session=createAgoraVoiceSession({timeout:2000,backend:{
    async createSession(){return {id:"test",whip:{channel:"test",uid:"reader",token:"fixture",baseURL:"https://example.test"}};},
    async startAgent(){starts++;},
    async stopSession(){}
  }});
  session.addEventListener("statechange",()=>stages.add(session.getState().setup));
  try{
    assert.equal((await session.start()).media,"connected");
    assert.equal(starts,1);
    assert.deepEqual([...stages],["audio","ticket","microphone","signaling","transport","agent"]);
  }finally{await session.stop();}
  assert.equal(track.readyState,"ended");
});

function callWithDelayedCleanup(guide=true){
  let starts=0,stops=0,connect,cleanup;
  const session={
    getState:()=>({lifecycle:"starting"}),
    addEventListener(){},removeEventListener(){},
    start(){starts++;return new Promise(resolve=>{connect=resolve;});},
    stop(){stops++;return new Promise(resolve=>{cleanup=resolve;});}
  };
  const {api,finish}=screen(()=>session);
  api.update({paired:true,islandMode:guide,glassesEnabled:true});
  if(guide)api.showMap({world:"home",revision:1,voice:{enabled:true},observation:{title:"主岛",view:{area:"garden"}}});
  const pending=api.conversation();
  return {api,finish,pending,connect,cleanup:()=>cleanup(),counts:()=>[starts,stops]};
}

test("a tap cancels during setup before teardown and ignores duplicate button and temple events",async()=>{
  const {api,counts,cleanup,connect,pending}=callWithDelayedCleanup();
  const tap=()=>api.tapAction({currentTarget:{dataset:{action:"endDirect"}}});
  assert.equal(api.data.buttons[0].id,"endDirect");
  tap();
  assert.equal(api.data.status,"已取消连接");
  assert.equal(api.data.directPhase,"");
  assert.equal(api.data.buttons[0].label,"开始对话");
  tap();
  api.onKeyUp({code:"Enter",preventDefault(){}});
  connect();await pending;
  assert.equal(api.direct,null);
  assert.deepEqual(counts(),[1,1]);
  cleanup();
});

test("temple confirm hangs up immediately and cancels a pending voice command",async()=>{
  const {api,finish,counts,cleanup,connect,pending}=callWithDelayedCleanup(false);
  connect();await pending;
  api.onVoiceWakeup({preventDefault(){}});
  api.onKeyUp({code:"Enter",preventDefault(){}});
  assert.equal(api.data.status,"通话已结束");
  assert.equal(api.data.recording,false);
  await finish("挂断");
  assert.deepEqual(counts(),[1,1]);
  cleanup();
});

test("wake commands stop guide and book calls only on a complete stop phrase",async()=>{
  for(const phrase of ["取消连接","结束对话","结束通话","挂断","乐奇，挂断。"]){
    const {api,finish,counts,cleanup,connect,pending}=callWithDelayedCleanup(phrase!=="结束通话");
    const setup=phrase==="取消连接";
    if(!setup){connect();await pending;}
    if(!api.data.islandMode)api.update({voiceStatus:"active"});
    const say=text=>{api.onVoiceWakeup({preventDefault(){}});return finish(text);};
    await say("怎么挂断？");await say("请不要结束对话");await say("挂断？");
    assert.deepEqual(counts(),[1,0]);
    await say(phrase);
    assert.equal(api.direct,null);
    assert.equal(api.data.status,setup?"已取消连接":"通话已结束");
    assert.deepEqual(counts(),[1,1]);
    if(setup){connect();await pending;}
    cleanup();
  }
});
