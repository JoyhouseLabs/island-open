import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { speciesProfiles, type Species } from "@island/contracts";
import { groundHeight } from "@island/world-core";
import { agentById } from "../animals/registry";
import { society, societyLineNow } from "./runtime";

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The line being spoken, above the speaker's head. One plain-text node owned
 * by this canvas — no nested React roots, like the visitor name labels. Its
 * text changes only between lines; its place is written every frame.
 */
export function SocietyBubbles() {
  const gl = useThree((s) => s.gl);
  const node = useRef<HTMLDivElement | null>(null);
  const shown = useRef<{ speaker: string; text: string } | null>(null);
  const point = useMemo(() => new Vector3(), []);
  useEffect(() => {
    const el = document.createElement("div");
    el.className = "society-bubble";
    Object.assign(el.style, {
      position: "absolute",
      top: "0",
      left: "0",
      width: "max-content",
      maxWidth: "min(280px, 44vw)",
      pointerEvents: "none",
      zIndex: "21",
      display: "none",
    });
    el.append(
      Object.assign(document.createElement("b"), { className: "society-bubble-name" }),
      Object.assign(document.createElement("span"), { className: "society-bubble-text" }),
    );
    gl.domElement.parentElement?.appendChild(el);
    node.current = el;
    return () => {
      node.current = null;
      shown.current = null;
      el.remove();
    };
  }, [gl]);
  useFrame(({ camera, size }) => {
    const el = node.current;
    if (!el) return;
    const line = societyLineNow();
    if (!line) {
      el.style.display = "none";
      return;
    }
    if (shown.current?.text !== line.text || shown.current.speaker !== line.speaker) {
      shown.current = line;
      el.querySelector("b")!.textContent = `${line.speaker}：`;
      el.querySelector("span")!.textContent = line.text;
      if (!reduced())
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    }
    // Visitors have no local animal for the speaker: the relayed pose stands in.
    const pose = society.remote.get(line.agentId) ?? agentById(line.agentId);
    if (!pose) {
      el.style.display = "none";
      return;
    }
    const head = speciesProfiles[pose.kind as Species]?.behavior.headY ?? 2;
    point
      .set(pose.x, groundHeight(pose.x, pose.z) + head + 0.5, pose.z)
      .project(camera);
    const visible =
      point.z >= -1 &&
      point.z <= 1 &&
      Math.abs(point.x) <= 1 &&
      Math.abs(point.y) <= 1;
    el.style.display = visible ? "block" : "none";
    if (visible)
      el.style.transform = `translate3d(${((point.x + 1) * size.width) / 2}px,${((1 - point.y) * size.height) / 2}px,0) translate(-50%,-100%)`;
  });
  return null;
}
