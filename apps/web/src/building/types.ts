import type { BlockValue, Cell, DeviceInstance } from "@island/contracts";
import type { BlockSelection } from "@island/world-core";
import type { GlyphId } from "./itemGlyphs";
export type BuildMode = "build" | "remove" | "device";
export type BuildTarget =
  | {
      cell: Cell;
      top: boolean;
      surfaceY?: number;
      fillSlab?: boolean;
      normal?: Cell;
    }
  | { entityId: string }
  | { deviceId: string };
export type BatchEditor = {
  selection: BlockSelection | null;
  select: (start: Cell, end: Cell) => void;
  cancel: () => void;
  bounds?: { min: Cell; max: Cell };
};
export type BuildingEditor = {
  mode: BuildMode;
  block: BlockValue;
  batch?: BatchEditor;
  target: BuildTarget | null;
  select: (target: BuildTarget | null) => void;
  place: (target: BuildTarget) => void;
  reportTarget: (point: { x: number; y: number } | null) => void;
  previewError: string | null;
  device: DeviceInstance["definitionId"];
  held: GlyphId;
  rotation: 0 | 1 | 2 | 3;
  cutaway: boolean;
};
