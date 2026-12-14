import "./IslandGuide.css";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import { pairingCode } from "../reading/readingDrafts";
import { Radio } from "lucide-react";
import { useGuidePublisher } from "./useGuidePublisher";
import { animalDetails } from "../animals/detailsStore";
import { observeActivity } from "../progress/store";
export function useIslandGuide(
  owner: string | null,
  world: string | null,
  path: string,
) {
  const guide=useGuidePublisher(owner,world,path);
  const {stream}=guide;
  useEffect(() => {
    if (!stream) return;
    const select = () =>
      stream.emit({
        type: "partner.selected",
        name: animalDetails.selected?.name ?? null,
      });
    const detach = animalDetails.subscribe(select);
    select();
    const unsubscribe = observeActivity((activity) =>
      stream.emit({ type: "activity.observed", activity }),
    );
    return () => {
      unsubscribe();
      detach();
    };
  }, [stream]);
  return guide;
}

export const IslandGuideContext = createContext<ReturnType<
  typeof useIslandGuide
> | null>(null);

// Only share the open published book and its selected line, never notes or chat.
export function useGuideReading(
  title?: string,
  page?: number,
  line?: string,
  question?: string,
  bookId?: string,
) {
  const stream = useContext(IslandGuideContext)?.stream;
  useLayoutEffect(() => {
    if (!stream || !title) return;
    stream.emit({ type: "reading.focused", title, page, line, question, bookId });
    return () => stream.emit({ type: "reading.closed" });
  }, [stream, title, page, line, question, bookId]);
}

export function IslandGuideControls() {
  const guide = useContext(IslandGuideContext);
  const dialog = useRef<HTMLDialogElement>(null),
    [code, setCode] = useState("");
  if (!guide?.available) return null;
  return (
    <>
      <button
        className={"circle-button" + (guide.active ? " active" : "")}
        title="岛上向导"
        aria-label="岛上向导"
        onClick={() => dialog.current?.showModal()}
      >
        <Radio size={18} />
      </button>
      <dialog
        ref={dialog}
        onClose={() => setCode("")}
        className="island-guide-dialog"
        aria-label="岛上向导"
      >
        <h2>岛上向导</h2>
        {guide.active ? (
          <>
            {!guide.notice && <p>此窗口已开启跟随，进入书屋和其他场景无需再配对。</p>}
            <button onClick={guide.stop}>停止跟随</button>
          </>
        ) : (
          <>
            {guide.onMainIsland ? (
              <>
                <p>打开眼镜里的「小墨书童」，输入主岛配对码。配对一次，读书和探索自动跟随。</p>
                <form onSubmit={event => {
                  event.preventDefault();
                  if (code.length === 8 && !guide.busy) {
                    void guide.follow(code);
                    setCode("");
                  }
                }}>
                  <label>
                    主岛配对码{" "}
                    <input
                      value={code}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0000 0000"
                      onChange={event => setCode(pairingCode(event.target.value))}
                    />
                  </label>
                  <button disabled={guide.busy || code.length !== 8}>配对并跟随</button>
                </form>
              </>
            ) : (
              <p>首次使用请<Link to="/island">回主岛配对</Link>，之后进入这里会自动跟随。</p>
            )}
            <button disabled={guide.busy} onClick={() => void guide.follow()}>
              已配对，跟随此窗口
            </button>
          </>
        )}
        {guide.notice && <p role="status">{guide.notice}</p>}
        <button onClick={() => dialog.current?.close()}>关闭</button>
      </dialog>
    </>
  );
}
