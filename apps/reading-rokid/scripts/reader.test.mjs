import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { randomUUID } from "node:crypto";

const ink = await readFile(new URL("../pages/reader/index.ink", import.meta.url), "utf8");
const script = ink.match(/<script setup>([\s\S]*?)<\/script>/)[1];
function screen() {
  const calls = [];
  let recognizer;
  const api = vm.runInNewContext(script.replace("export default", "globalThis.page ="), {
    crypto: { randomUUID }, speechSynthesis: { cancel() {} },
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
  api.refresh = async () => {};
  api.call = async (...args) => { calls.push(args); };
  const finish = text => {
    recognizer.onresult({ results: [{ 0: { transcript: text }, isFinal: true }] });
    return recognizer.onend();
  };
  return {api, calls, finish};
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
test("glasses only request voice, leaving the paid start and microphone consent to Android", async()=>{
  const {api,calls}=screen();
  api.data.voiceEnabled=true; api.current.voice={enabled:true};
  await api.conversation();
  assert.equal(calls[0][0],"/books/a/voice/request");
  assert.equal(calls[0][2].passageId,"p1");
  api.data.voiceStatus="active";api.current.voice.id="session";
  api.dictate();assert.equal(api.recognition,undefined);
  await api.conversation();assert.equal(calls[1][1],"DELETE");assert.equal(calls[1][0],"/books/a/voice/session");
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
  assert.equal(parts.join(""),long);assert.ok(parts.every(p=>Array.from(p).length<=42));
  api.screens=parts.map(text=>({label:"解释",text}));
  api.questionStart=api.screens.length;api.screens.push({label:"问题",text:"你的理由是什么？"});
  api.explainScreen();api.nextScreen();assert.equal(api.screenIndex,1);
  api.questionScreen();assert.equal(api.data.screenLabel,"问题");
  api.nextScreen();assert.equal(api.data.screenLabel,"问题");assert.equal(calls.length,0);
});
