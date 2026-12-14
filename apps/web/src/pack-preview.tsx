import "@island/contracts/strict-csp";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import Preview from "./CoursePreview";
const SpacePreview = lazy(() => import("./pack-space/SpacePreview"));

const root = createRoot(document.getElementById("preview")!);
const editing = location.hash === "#edit";
if (editing) document.title = "地图编辑器 · Island";
const Editor = lazy(() => import("./pack-space/MapEditor"));
fetch(editing ? "/editor.json" : "/preview.json", {
  credentials: "omit",
  headers: editing ? { "x-island-editor": "1" } : {},
})
  .then((response) => response.json())
  .then((data) => {
    if (data.error) throw Error(data.error);
    root.render(
      editing ? (
        <Suspense fallback={<p>正在打开地图…</p>}>
          <Editor
            initial={data.pack}
            wish={
              data.wishLabel
                ? {
                    label: data.wishLabel,
                    generate: async (input) => {
                      const r = await fetch("/wish", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(input),
                      });
                      if (!r.ok) throw Error((await r.text()) || "生成失败");
                      return r.json();
                    },
                  }
                : undefined
            }
            save={async (pack) => {
              const r = await fetch("/export", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(pack),
              });
              if (!r.ok) throw Error((await r.text()) || "无法导出");
              const a = document.createElement("a");
              a.href = URL.createObjectURL(await r.blob());
              a.download =
                pack.manifest.id.replace("/", "-") +
                "-" +
                pack.manifest.version +
                ".islandpack";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            }}
          />
        </Suspense>
      ) : data.manifest.schemaVersion === 2 ? (
        <Suspense fallback={<div role="status">正在准备场景…</div>}>
          <SpacePreview
            pack={data}
            renderLesson={(initial, onReturn) => (
              <Preview pack={data} initial={initial} onReturn={onReturn} />
            )}
          />
        </Suspense>
      ) : (
        <Preview pack={data} />
      ),
    );
  })
  .catch((e) =>
    root.render(
      <div className="learn-error" role="alert">
        请修正文件后刷新。<pre>{e.message}</pre>
      </div>,
    ),
  );
