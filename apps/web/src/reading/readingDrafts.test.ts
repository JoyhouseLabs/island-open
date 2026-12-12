import { describe, it, expect } from "vitest";
import { pairingCode, readDrafts, persistDrafts } from "./readingDrafts";
const id = "00000000-0000-4000-8000-000000000001";
function storage() {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
    removeItem: (k: string) => m.delete(k),
  } as Storage;
}
describe("reading session", () => {
  it("accepts pasted eight-digit codes with spaces, hyphens and full-width numerals", () => {
    expect(pairingCode("１２３４- ５６７８")).toBe("12345678");
  });
  it("preserves a retry id across reloads, scopes drafts and removes empty storage", () => {
    const s = storage(),
      drafts = { "2/abc": { id, text: "我的练习" } };
    expect(persistDrafts(s, "a/book", drafts)).toBe(true);
    expect(readDrafts(s, "a/book")).toEqual(drafts);
    expect(readDrafts(s, "b/book")).toEqual({});
    persistDrafts(s, "a/book", {});
    expect(s.getItem("a/book")).toBeNull();
  });
  it("handles damaged and unavailable storage", () => {
    const s = storage();
    s.setItem("a", "9");
    expect(readDrafts(s, "a")).toEqual({});
    s.setItem("a", "{");
    expect(readDrafts(s, "a")).toEqual({});
    expect(
      persistDrafts(
        {
          setItem() {
            throw Error();
          },
        } as unknown as Storage,
        "a",
        { "1/x": { id, text: "test" } },
      ),
    ).toBe(false);
  });
});
