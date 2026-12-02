import type { SubSceneId } from "@island/contracts";
// Species and Interest live in the contracts species registry now; they are
// re-exported so existing "@island/world-core" imports keep working.
import type { Interest, Species } from "@island/contracts";

export type { Interest, Species };

export type Resident = {
  species: Species;
  name: string;
  home: { x: number; z: number; r: number };
  prefer: Interest;
  /** Set when the resident only moves in after a growth unlock. */
  unlockId?: string;
  /** Set for every animal a ball can catch: its id in the catch record (see birds.ts). The two wild birds have it too, and only move in once caught. */
  catchId?: string;
};

/** Who lives where. Homes must sit on walkable ground (see walk.test.ts). */
export const residents: Partial<
  Record<"island" | SubSceneId, Resident[]>
> = {
  island: [
    { species: "panda", name: "团团", home: { x: -58, z: -14, r: 13 }, prefer: "flower", catchId: "tuantuan" },
    { species: "giraffe", name: "高高", home: { x: 26, z: 60, r: 15 }, prefer: "tree", catchId: "gaogao" },
    { species: "wolf", name: "风哨", home: { x: 8, z: -60, r: 12 }, prefer: "grass", unlockId: "resident-wolf", catchId: "fengshao" },
    { species: "vaporeon", name: "水伊布", home: { x: 36, z: 0, r: 9 }, prefer: "water", catchId: "vaporeon" },
    { species: "cat", name: "方方", home: { x: 6, z: 76, r: 6 }, prefer: "flower", catchId: "fangfang" },
    // Main-island summit, west of the mountain gate and clear of its rocks.
    { species: "pikachu", name: "皮卡丘", home: { x: -4, z: -80, r: 3 }, prefer: "grass", catchId: "pikachu" },
    { species: "sylveon", name: "仙子伊布", home: { x: -43, z: 56, r: 4 }, prefer: "flower", catchId: "sylveon" },
    // Open lawn south of the bookshop, clear of its gate. Trees start 24 units
    // out: closer ones drew this tree-lover under their canopies, out of sight.
    { species: "leafeon", name: "叶子伊布", home: { x: -82, z: 22, r: 4 }, prefer: "grass", catchId: "leafeon" },
    // Every resident above can be caught with a ball and then walks with the
    // player. Wild birds are the other way round: the client runs them from
    // wildBirdHomes in birds.ts, and they only move in here once caught.
    { species: "zapdos", name: "闪电鸟", home: { x: -9, z: -79, r: 2 }, prefer: "grass", catchId: "zapdos" },
    { species: "zapfist", name: "格斗闪电鸟", home: { x: 24, z: 64, r: 8 }, prefer: "grass", catchId: "fighter" },
  ],
  mountain: [
    { species: "wolf", name: "风哨", home: { x: 12, z: -16, r: 8 }, prefer: "grass", unlockId: "resident-wolf" },
  ],
  forest: [
    { species: "panda", name: "团团", home: { x: -2, z: -6, r: 15 }, prefer: "flower" },
  ],
  meadow: [
    { species: "giraffe", name: "高高", home: { x: 2, z: 6, r: 18 }, prefer: "tree" },
  ],
  pond: [
    { species: "giraffe", name: "高高", home: { x: -24, z: 16, r: 10 }, prefer: "water" },
    { species: "vaporeon", name: "水伊布", home: { x: -26, z: 8, r: 9 }, prefer: "water" },
  ],
  starlight: [
    { species: "umbreon", name: "月亮伊布", home: { x: 7, z: 12, r: 4 }, prefer: "grass" },
  ],
  home: [
    { species: "panda", name: "团团", home: { x: 6, z: 8, r: 7 }, prefer: "bench" },
  ],
};
