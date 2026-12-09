import type { ReactNode } from "react";
import type { SubSceneId } from "@island/contracts";
import {
  Compass,
  Flower2,
  Footprints,
  ArrowUpRight,
  Check,
} from "lucide-react";

/** Scene activities stay visible; editing tools only appear during decoration. */
export default function SceneMenu({
  scene,
  short,
  editing,
  reason,
  onEdit,
  onDone,
  onWalk,
  onGuide,
  onExplore,
  children,
}: {
  scene: SubSceneId;
  short: string;
  editing: boolean;
  reason: string;
  onEdit: (plant?: boolean) => void;
  onDone: () => void;
  onWalk: () => void;
  onGuide: () => void;
  onExplore: () => void;
  children: ReactNode;
}) {
  const gardening = scene === "garden" || scene === "nursery";
  return (
    <>
      {editing ? (
        <section className="scene-editor" aria-label={`布置${short}`}>
          <header>
            <strong>布置{short}</strong>
            <button className="small-button" onClick={onDone}>
              <Check size={16} />
              完成布置
            </button>
          </header>
          {reason && <p role="status">{reason}</p>}
          {children}
        </section>
      ) : scene !== "library" && (
        <nav className="toolbar activity-toolbar" aria-label="场景活动">
          {scene === "dinosaur" ? (
            <>
              <button
                className="tool"
                aria-label="公园导览 · 四处发现"
                onClick={onGuide}
              >
                <Compass size={20} />
                <span>公园导览</span>
              </button>
              <button className="tool" onClick={onExplore}>
                <ArrowUpRight size={20} />
                <span>探索外围</span>
              </button>
            </>
          ) : (
            <>
              {gardening && (
                <button
                  className="tool"
                  disabled={!!reason}
                  onClick={() => onEdit(true)}
                >
                  <Flower2 size={20} />
                  <span>种植</span>
                </button>
              )}
              <button className="tool" onClick={onWalk}>
                <Footprints size={20} />
                <span>逛一逛</span>
              </button>

            </>
          )}

        </nav>
      )}
      {!editing && reason && (
        <p className="menu-status" role="status">
          {reason}
        </p>
      )}
    </>
  );
}
