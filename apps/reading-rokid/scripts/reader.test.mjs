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
  return { api, calls, dictate() {
    api.dictate();
    recognizer.onresult({ results: [{ 0: { transcript: "我的练习" }, isFinal: true }] });
    recognizer.stop();
  } };
}
test("recognition alone cannot write a note and cancelling discards the draft", async () => {
  const {api,calls,dictate} = screen();
  dictate(); assert.equal(api.data.draft, "我的练习"); assert.equal(calls.length,0);
  api.discard(); await api.save(); assert.equal(calls.length,0);
});
test("confirmation keeps the original passage and retries with the same id", async () => {
  const {api,calls,dictate} = screen();
  dictate();
  api.current = { bookId: "b", version: 8, passage: {id:"p2"} };
  const record = api.call;
  api.call = async (...args) => { await record(...args); throw Error("connection interrupted"); };
  await api.save(); assert.equal(api.data.draft,"我的练习");
  api.call = record; await api.save();
  assert.equal(calls.length,2); assert.equal(calls[0][0],"/books/a/notes");
  assert.equal(calls[1][2].id,calls[0][2].id);
  assert.equal(calls[1][2].passageId,"p1"); assert.equal(calls[1][2].version,2);
  assert.equal(api.data.draft,"");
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
  api.current.next="p2";api.current.revision=2;
  api.refresh=()=>new Promise(resolve=>{finish=resolve;});
  const poll=api.tick();const tap=api.next();
  await api.next();assert.equal(calls.length,0);
  api.refresh=async()=>{};finish();await poll;await tap;
  assert.equal(calls.length,1);assert.equal(calls[0][2].passageId,"p2");
});

test("a dictated draft can be sent to its paired phone without saving a note", async () => {
  const {api,calls,dictate} = screen();
  dictate();
  api.current.passage.id = "another";
  await api.sendToPhone();
  assert.match(calls[0][0], /^\/books\/a\/dictations\//);
  assert.equal(calls[0][1], "PUT");
  assert.equal(calls[0][2].passageId, "p1");
  assert.equal(calls[0][2].text, "我的练习");
  assert.equal(api.data.draft, "");
});

test("a fresh wakeup reviews the draft before an exact spoken transfer command", async () => {
  const {api,calls}=screen();
  const wake=()=>api.onVoiceWakeup({preventDefault() {}});
  function result(text) {
    api.recognition.onresult({results:[{0:{transcript:text},isFinal:true}]});
    return api.recognition.onend();
  }
  wake();
  const first=api.recognition;
  wake();
  assert.equal(api.recognition,first);
  await result("我还没决定是否发到手机");
  assert.equal(api.data.draft,"我还没决定是否发到手机");
  wake(); await result("不要发到手机");
  assert.equal(calls.length,0);
  wake(); await result("发到手机。");
  assert.equal(calls.length,1);
  assert.match(calls[0][0],/dictations/);
  assert.equal(calls[0][2].text,"我还没决定是否发到手机");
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
