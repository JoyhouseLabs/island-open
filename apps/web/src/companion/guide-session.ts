// This is a single tab's existing publisher, not a request to pair or take over.
// Never store a pairing code, device token, scene snapshot or reading text here.
const key = "island:guide:publisher:v1";
export type GuidePublisher = {
  owner: string;
  world: string;
  producer: string;
  tab: string;
  seq: number;
};

export function forgetGuide() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // The live connection also works without storage.
  }
}

export function rememberGuide(source: GuidePublisher) {
  try {
    sessionStorage.setItem(key, JSON.stringify(source));
  } catch {
    forgetGuide();
  }
}

export function savedGuide(
  owner: string,
  world?: string,
): GuidePublisher | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (
      saved?.owner === owner &&
      typeof saved.world === "string" &&
      /^[a-f0-9-]{36}$/.test(saved.world) &&
      (world === undefined || saved.world === world) &&
      typeof saved.tab === "string" &&
      /^[a-f0-9-]{36}$/.test(saved.tab) &&
      typeof saved.producer === "string" &&
      /^[\w-]{43}$/.test(saved.producer) &&
      Number.isSafeInteger(saved.seq) &&
      saved.seq >= 0 &&
      saved.seq < 2147483647
    )
      return saved;
  } catch {
    // Ignore an unreadable or incomplete session.
  }
  forgetGuide();
  return null;
}

// A duplicated tab can inherit sessionStorage. Only the original publisher may
// continue the sequence. A deliberate takeover always gets a new producer.
export async function claimGuide(tab: string): Promise<(() => void) | null> {
  if (!navigator.locks) return null;
  return new Promise((resolve) => {
    void navigator.locks
      .request("island:guide:" + tab, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null);
        return new Promise<void>((release) => resolve(release));
      })
      .catch(() => resolve(null));
  });
}
