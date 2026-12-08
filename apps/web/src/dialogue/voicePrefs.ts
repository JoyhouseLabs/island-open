import { useSyncExternalStore } from "react";

export type VoicePrefs = { scriptTts: boolean };

const KEY = "island-voice-prefs-v1";
let prefs: VoicePrefs = { scriptTts: true };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
  if (typeof saved?.scriptTts === "boolean") prefs.scriptTts = saved.scriptTts;
} catch {
  /* Private browsing keeps the default. */
}
const listeners = new Set<() => void>();

export function getVoicePrefs() {
  return prefs;
}
export function setVoicePref(key: keyof VoicePrefs, value: boolean) {
  prefs = { ...prefs, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* Keep the choice for this visit only. */
  }
  for (const l of listeners) l();
}
export function onVoicePrefsChanged(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useVoicePrefs(): VoicePrefs {
  return useSyncExternalStore(onVoicePrefsChanged, getVoicePrefs);
}
