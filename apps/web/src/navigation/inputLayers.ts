import { useLayoutEffect, useRef, type RefObject } from "react";

// Match the visual stacking order. Opening a map over a journal preserves the
// journal, and a question over an animal profile owns Escape until dismissed.
const frontToBack = [
  "question",
  "workshop",
  "card",
  "bookshelf",
  "shop",
  "menu",
  "profile",
  "journal",
] as const;
type Layer = (typeof frontToBack)[number];
const active = new Set<Layer>();
export function topInputLayer() {
  return frontToBack.find((layer) => active.has(layer));
}

export function useInputLayer(
  layer: Layer,
  visible: boolean,
  ref: RefObject<HTMLElement | null>,
  close: () => void,
) {
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    const root = ref.current;
    if (!visible || !root) return;
    const previous = document.activeElement;
    active.add(layer);
    window.dispatchEvent(new Event("blur"));
    if (topInputLayer() === layer) root.focus();
    function key(e: KeyboardEvent) {
      if (topInputLayer() !== layer || !root) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      // An independently opened modal (for example the login dialog) owns its keys.
      if (!root.contains(target) && target?.closest('[aria-modal="true"]'))
        return;
      const plain = !e.isComposing && !e.altKey && !e.metaKey && !e.ctrlKey;
      const bagKey =
        layer === "menu" &&
        e.key.toLowerCase() === "b" &&
        !target?.closest("input,textarea,select,[contenteditable=true]");
      if (plain && (e.key === "Escape" || bagKey)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) dismiss.current();
        return;
      }
      if (e.key === "Tab") {
        const items = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
          ),
        ).filter((el) => el.getClientRects().length);
        if (
          !items.length ||
          !root.contains(target) ||
          (e.shiftKey
            ? target === items[0] || target === root
            : target === items.at(-1))
        ) {
          e.preventDefault();
          (e.shiftKey ? items.at(-1) : items[0])?.focus();
        }
      }
      if (!root.contains(target)) {
        e.stopImmediatePropagation();
        if (plain && (e.key === " " || e.key === "Enter")) e.preventDefault();
      }
    }
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      active.delete(layer);
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        (root.contains(document.activeElement) ||
          document.activeElement === document.body)
      )
        previous.focus();
    };
  }, [layer, visible, ref]);
}
