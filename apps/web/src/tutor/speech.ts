/** Free read-aloud using the device's speech engine. */

let utterance: SpeechSynthesisUtterance | null = null;

function zhVoice(): SpeechSynthesisVoice | null {
  try {
    return (
      speechSynthesis
        .getVoices()
        .find((v) => v.localService && v.lang.toLowerCase().startsWith("zh")) ?? null
    );
  } catch {
    return null;
  }
}

export function stopSpeaking() {
  if (utterance) {
    try {
      speechSynthesis.cancel();
    } catch {
      /* already stopped */
    }
    utterance = null;
  }
}

export function isSpeaking(): boolean {
  return !!utterance;
}

function speakViaBrowser(text: string, onEnd: (() => void) | undefined) {
  stopSpeaking();
  const voice = zhVoice();
  if (!voice || typeof SpeechSynthesisUtterance === "undefined") {
    onEnd?.();
    return;
  }
  const line = new SpeechSynthesisUtterance(text);
  line.lang = "zh-CN";
  line.rate = 0.9;
  line.voice = voice;
  line.onend = () => {
    if (utterance === line) utterance = null;
    onEnd?.();
  };
  utterance = line;
  try {
    speechSynthesis.speak(line);
  } catch {
    utterance = null;
    onEnd?.();
  }
}

export function speak(text: string, opts: { onEnd?: () => void } = {}) {
  speakViaBrowser(text, opts.onEnd);
}
