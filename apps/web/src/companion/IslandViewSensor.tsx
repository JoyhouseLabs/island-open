import { useContext, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Mesh, Object3D, Raycaster, Vector2 } from "three";
import type { IslandView } from "@island/contracts";
import { IslandGuideContext } from "./IslandGuide";
import { roomSite, type GuideSite } from "./guide-sites";
import { flowerBeds, landmarks, zoneAt } from "@island/world-core";
import { agentById, playerAgent } from "../animals/registry";
import { proximity } from "../dialogue/proximity";

const center = new Vector2(0, 0);
export function viewArea(x: number, z: number, previous?: IslandView["area"]) {
  const margin = previous === "flowerbed" ? 2.2 : 1.5;
  return flowerBeds.some(
    (b) =>
      Math.abs(x - b.x) <= b.w / 2 + margin &&
      Math.abs(z - b.z) <= b.d / 2 + margin,
  )
    ? "flowerbed"
    : zoneAt({ x, z });
}
export function facingResident(
  meshes: Mesh[],
  ray: Raycaster,
): IslandView["facing"] {
  const residents: Mesh[] = [],
    blockers: Mesh[] = [];
  const owner = new Map<Mesh, string>();
  for (const mesh of meshes) {
    let root: Object3D | null = mesh;
    while (root && typeof root.userData.companionResident !== "string")
      root = root.parent;
    if (root) {
      residents.push(mesh);
      owner.set(mesh, root.userData.companionResident);
    } else blockers.push(mesh);
  }
  const hit = ray.intersectObjects(residents, false)[0];
  if (!hit) return null;
  const id = owner.get(hit.object as Mesh)!;
  const agent = agentById(id);
  if (!agent) return null;
  const far = ray.far;
  try {
    ray.far = hit.distance;
    for (const mesh of blockers)
      if (ray.intersectObject(mesh, false).length) return null;
  } finally {
    ray.far = far;
  }
  return { id, name: agent.name ?? agent.kind };
}
export default function IslandViewSensor({ site }: { site: GuideSite }) {
  const guide = useContext(IslandGuideContext);
  return guide?.stream ? (
    <ActiveSensor
      site={site}
      report={(view) => guide.stream?.emit({ type: "scene.observed", view })}
    />
  ) : null;
}
function ActiveSensor({
  site,
  report,
}: {
  site: GuideSite;
  report: (v: IslandView | null) => void;
}) {
  const ray = useRef(new Raycaster()),
    next = useRef(0),
    lastArea = useRef<IslandView["area"]>(undefined);
  const priorHit = useRef<string | null>(null),
    stable = useRef<IslandView["facing"]>(null);
  useFrame(({ camera, scene, clock }) => {
    if (clock.elapsedTime < next.current) return;
    next.current = clock.elapsedTime + 0.5;
    const player = playerAgent();
    if (document.hidden || (!player && site === "island")) {
      report(null);
      return;
    }
    if (typeof site !== "string" && site.area === "wilderness") {
      report({ ...site, facing: null, nearby: null });
      return;
    }
    ray.current.setFromCamera(center, camera);
    ray.current.far = camera.far;
    const meshes: Mesh[] = [];
    scene.traverseVisible((node) => {
      if (
        node instanceof Mesh &&
        node.material &&
        !node.userData.companionIgnore
      ) {
        const materials = Array.isArray(node.material)
          ? node.material
          : [node.material];
        if (
          materials.some(
            (m) => m.visible && (!m.transparent || m.opacity >= 0.5),
          )
        )
          meshes.push(node);
      }
    });
    const hit = facingResident(meshes, ray.current);
    stable.current = (hit?.id ?? null) === priorHit.current ? hit : null;
    priorHit.current = hit?.id ?? null;
    const speaker = player ? proximity.speaker : null;
    const subjects = {
      facing: stable.current,
      nearby: speaker
        ? { id: speaker.id, name: speaker.name ?? speaker.kind }
        : null,
    };
    if (site !== "island") {
      report({
        ...(typeof site === "string" ? roomSite(site, player) : site),
        ...subjects,
      });
      return;
    }
    if (!player) return;
    lastArea.current = viewArea(player.x, player.z, lastArea.current);
    const landmark = landmarks.find(
      (l) => Math.hypot(l.x - player.x, l.z - player.z) < 12,
    );
    report({
      area: lastArea.current,
      ...subjects,
      spot: landmark?.name,
      hint:
        landmark?.description ??
        (lastArea.current === "flowerbed"
          ? "看看花圃里有哪些颜色，哪两种最相配？"
          : "沿小径走走，靠近伙伴可以交谈。打开地图选择想去的地方。"),
    });
  });
  return null;
}
