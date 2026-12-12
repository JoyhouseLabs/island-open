import { useLayoutEffect, useRef, useState } from "react";
import {
  readingDirectory,
  readingPageRange,
  type ReadingPassage,
} from "@island/contracts";

type Props = {
  passages: ReadingPassage[];
  current: ReadingPassage;
  busy: boolean;
  onChoose: (id: string) => void;
};

export function PassageDirectory({ passages, current, busy, onChoose }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLElement>(null);
  const groups = readingDirectory(passages);
  const term = query.trim().toLocaleLowerCase();
  const page = /^\d+$/.test(term) ? Number(term) : undefined;
  const visible = groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter(({ passage }) =>
        page !== undefined
          ? passage.page <= page && page <= (passage.endPage ?? passage.page)
          : (passage.title + " " + passage.source)
              .toLocaleLowerCase()
              .includes(term),
      ),
    }))
    .filter((group) => group.entries.length);
  const activeChapter = groups.find((group) =>
    group.entries.some((e) => e.passage.id === current.id),
  );
  useLayoutEffect(() => {
    const panel = list.current;
    if (!panel || !open) return;
    const row = panel.querySelector<HTMLElement>('[aria-current="location"]');
    panel.scrollTop =
      !term && row ? Math.max(0, row.offsetTop - panel.clientHeight / 3) : 0;
  }, [open, current.id, term]);

  function close() {
    setOpen(false);
    setQuery("");
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div
      className="passage-directory"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="directory-trigger"
        aria-expanded={open}
        aria-controls="passage-directory-panel"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="directory-icon" aria-hidden="true">
          ☰
        </span>
        <strong>阅读目录</strong>
        <span className="directory-location">{activeChapter?.name}</span>
        <span className="directory-caret" aria-hidden="true" />
      </button>
      <div id="passage-directory-panel" hidden={!open}>
        {open && (
          <>
            <input
              type="search"
              value={query}
              aria-label="搜索目录"
              placeholder="搜索章节、段名或 PDF 页码"
              onChange={(e) => setQuery(e.target.value)}
            />
            <nav
              ref={list}
              aria-label="精读段落目录"
              className="directory-list"
            >
              {visible.map((group) => (
                <details
                  className="directory-chapter"
                  key={group.entries[0]!.passage.id}
                  open={
                    !!term ||
                    group.entries.some((e) => e.passage.id === current.id)
                  }
                >
                  <summary>
                    <strong>{group.name}</strong>
                    <small>{group.entries.length} 段</small>
                  </summary>
                  {group.entries.map(({ passage, number }) => {
                    const selected = passage.id === current.id;
                    const source = passage.source
                      .split(" · ")
                      .slice(1)
                      .join(" · ");
                    return (
                      <button
                        key={passage.id}
                        type="button"
                        className="directory-row"
                        aria-current={selected ? "location" : undefined}
                        disabled={busy}
                        onClick={() => {
                          close();
                          if (!selected) onChoose(passage.id);
                        }}
                      >
                        <span className="directory-number">{number}</span>
                        <span className="directory-entry">
                          <strong>{passage.title}</strong>
                          <small>
                            {source && source + " · "}第{" "}
                            {readingPageRange(passage)} 页
                          </small>
                        </span>
                        {selected && (
                          <span className="directory-current">在读</span>
                        )}
                      </button>
                    );
                  })}
                </details>
              ))}
              {!visible.length && <p role="status">没有找到匹配的段落。</p>}
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
