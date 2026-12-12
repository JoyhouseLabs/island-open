// Tab-local drafts are kept separate from confirmed account notes.
export type ReadingDraft = { id: string; text: string; received?: string[] };
export type ReadingDrafts = Record<string, ReadingDraft>;
export function readDrafts(storage: Storage, key: string): ReadingDrafts {
  try {
    const raw = JSON.parse(storage.getItem(key) || "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([k, v]) => {
        const d = v as Partial<ReadingDraft> | null;
        return (
          k.includes("/") &&
          d &&
          typeof d.id === "string" &&
          /^[\da-f-]{36}$/i.test(d.id) &&
          typeof d.text === "string" &&
          d.text.length > 0 &&
          (!d.received || (Array.isArray(d.received) && d.received.every(id => typeof id === "string"))) &&
          d.text.length <= 1000
        );
      }),
    ) as ReadingDrafts;
  } catch {
    return {};
  }
}
export function persistDrafts(
  storage: Storage,
  key: string,
  drafts: ReadingDrafts,
) {
  try {
    if (Object.keys(drafts).length)
      storage.setItem(key, JSON.stringify(drafts));
    else storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export function pairingCode(text: string) {
  return text.normalize("NFKC").replace(/\D/g, "").slice(0, 8);
}
