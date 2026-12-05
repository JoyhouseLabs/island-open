import type { Species } from "@island/world-core";
import type { AnimalAnim } from "./meshes/shared";
import { PandaMesh } from "./meshes/panda";
import { GiraffeMesh } from "./meshes/giraffe";
import { WolfMesh } from "./meshes/wolf";
import { VaporeonMesh } from "./meshes/vaporeon";
import { CatMesh } from "./meshes/cat";
import { UmbreonMesh } from "./meshes/umbreon";
import { PikachuMesh } from "./meshes/pikachu";
import { SylveonMesh } from "./meshes/sylveon";
import { LeafeonMesh } from "./meshes/leafeon";
import { ZapdosMesh, ZapfistMesh } from "./meshes/bird";

// The meshes themselves are in ./meshes/, one species per file; this file
// only says which species is drawn with which, and hands out their types.
export type { AnimalAction, AnimalAnim } from "./meshes/shared";

/** Which mesh each species renders with. The walking fox is the shared GLB
 *  (useFox); admin-placed "fox" animals reuse the panda build, as before.
 *  Adding a species without a mesh entry is a compile error here — the
 *  geometry lives in ./meshes/, one species per file. `/animal-preview.html`
 *  shows every one of them side by side. */
const meshes: Record<
  Species,
  (props: { anim: AnimalAnim }) => ReturnType<typeof PandaMesh>
> = {
  fox: PandaMesh,
  panda: PandaMesh,
  giraffe: GiraffeMesh,
  wolf: WolfMesh,
  vaporeon: VaporeonMesh,
  cat: CatMesh,
  umbreon: UmbreonMesh,
  pikachu: PikachuMesh,
  sylveon: SylveonMesh,
  leafeon: LeafeonMesh,
  zapdos: ZapdosMesh,
  zapfist: ZapfistMesh,
};

export function AnimalMesh({
  species,
  anim,
}: {
  species: Species;
  anim: AnimalAnim;
}) {
  const Mesh = meshes[species];
  return <Mesh anim={anim} />;
}
