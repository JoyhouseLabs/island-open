import { packStructureCells } from "@island/world-core";
import { type Picked, type Scene } from "./map-state";
import { useId } from "react";
export const icons = {
  tree: "树",
  bench: "椅",
  lamp: "灯",
  flower: "花",
  rock: "石",
  pond: "水",
};
export default function EditorGrid({
  scene,
  selection,
  layer,
  place,
  choose,
}: {
  scene: Scene;
  selection: Picked | null;
  layer: string;
  place: (x: number, z: number) => void;
  choose: (p: Picked) => void;
}) {
  const grid = useId().replace(/[^a-z0-9]/gi, ""),
    size = scene.ground.size,
    half = size / 2,
    space = scene.space;
  const is = (group: Picked["group"], index: number) =>
    selection?.group === group && selection.index === index;
  return (
    <svg
      className="map-grid"
      aria-label="地图网格"
      viewBox={[-half, -half, size, size].join(" ")}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        place(
          Math.floor(((e.clientX - box.left) * size) / box.width - half),
          Math.floor(((e.clientY - box.top) * size) / box.height - half),
        );
      }}
    >
      <defs>
        <pattern id={grid} width="1" height="1" patternUnits="userSpaceOnUse">
          <path
            d="M0 1V0H1"
            stroke="#264933"
            opacity=".24"
            strokeWidth=".045"
            fill="none"
          />
        </pattern>
      </defs>
      <rect
        width={size}
        height={size}
        x={-half}
        y={-half}
        rx={scene.ground.shape === "disc" ? half : 0}
        fill={scene.ground.color}
      />
      <rect
        width={size}
        height={size}
        x={-half}
        y={-half}
        fill={"url(#" + grid + ")"}
      />
      <path
        d={"M-" + half + " 0H" + half + "M0 -" + half + "V" + half}
        stroke="#315b4f"
        opacity=".36"
        strokeWidth=".06"
      />
      {space?.structures.map((item, index) => {
        const active = is("structures", index),
          dim = layer !== "all" && layer !== item.id && !active;
        return (
          <g
            key={item.id}
            opacity={dim ? 0.17 : 1}
            pointerEvents={dim ? "none" : "auto"}
            onClick={(e) => {
              e.stopPropagation();
              choose({ group: "structures", index });
            }}
          >
            {Array.from(packStructureCells(item))
              .filter((p) => item.kind !== "pillar" || p.y === 0)
              .map((p) => (
                <rect
                  key={p.x + "," + p.z}
                  x={p.x}
                  y={p.z}
                  width="1"
                  height="1"
                  rx=".08"
                  stroke={active ? "#fff" : "#633f2b"}
                  strokeWidth={active ? 0.13 : 0.04}
                  fill={
                    active
                      ? "#c94826"
                      : item.kind === "stairs"
                        ? "#f1b34c"
                        : item.kind === "pillar"
                          ? "#654131"
                          : "#bf865a"
                  }
                />
              ))}
            {item.kind === "stairs" && (
              <text
                x={item.x + 0.5}
                y={item.z + 0.8}
                fontSize=".86"
                textAnchor="middle"
              >
                {"↓→↑←"[item.rotation]}
              </text>
            )}
          </g>
        );
      })}
      {!space && (
        <text
          x={0}
          y={Math.round(size / 4)}
          textAnchor="middle"
          fontSize={size / 32}
          fill="#10362c"
        >
          入口
        </text>
      )}
      {scene.props.map((p, index) => (
        <g
          key={index}
          transform={"translate(" + p.x + "," + p.z + ")"}
          onClick={(e) => {
            e.stopPropagation();
            choose({ group: "props", index });
          }}
        >
          <circle
            r={p.kind === "pond" ? p.scale * 2.5 : size / 42}
            stroke="#fff"
            strokeWidth=".1"
            fill={
              is("props", index)
                ? "#d84f2c"
                : p.kind === "pond"
                  ? "#3283aa"
                  : "#24715a"
            }
          />
          <text
            y={size / 140}
            textAnchor="middle"
            fontSize={size / 41}
            fill="white"
          >
            {icons[p.kind]}
          </text>
        </g>
      ))}
      {space?.anchors.map(
        (a, index) =>
          (layer === "all" || layer === a.surface) && (
            <g
              key={a.id}
              transform={"translate(" + (a.x + 0.5) + "," + (a.z + 0.5) + ")"}
              onClick={(e) => {
                e.stopPropagation();
                choose({ group: "anchors", index });
              }}
            >
              <circle
                r=".62"
                stroke="#fff"
                strokeWidth=".09"
                fill={
                  is("anchors", index)
                    ? "#c53926"
                    : a.lesson
                      ? "#244eaa"
                      : "#146852"
                }
              />
              <text y=".22" fontSize=".62" textAnchor="middle" fill="#fff">
                {space.entry === a.id ? "门" : index + 1}
              </text>
            </g>
          ),
      )}
    </svg>
  );
}
