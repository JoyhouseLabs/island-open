import type { ReactNode } from "react";
import { Check } from "lucide-react";

/** The tools of decorating appear only while decorating; what else the scene
 *  can do is on the dock (see `useSceneActivities`). */
export default function SceneMenu({
  short,
  editing,
  reason,
  onDone,
  children,
}: {
  short: string;
  editing: boolean;
  reason: string;
  onDone: () => void;
  children: ReactNode;
}) {
  return (
    <>
      {editing && (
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
      )}
      {!editing && reason && (
        <p className="menu-status" role="status">
          {reason}
        </p>
      )}
    </>
  );
}
