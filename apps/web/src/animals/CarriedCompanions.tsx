import type { Cell, IslandEntity } from "@island/contracts";
import type { WalkSpec } from "@island/world-core";
import { Animal } from "./Animal";
import { useCaughtTeam } from "./useCaughtTeam";

export type CompanionTerrain = Pick<WalkSpec, "height" | "walkable"> & {
  flightBlocked?: (from: Cell, to: Cell) => boolean;
};

export function CarriedCompanions({ scene, entities, terrain, speed }: {
  scene: string;
  entities: IslandEntity[];
  terrain: CompanionTerrain;
  speed: number;
}) {
  const team = useCaughtTeam();
  return team.filter((member) => member.mode === "follow").map((member) => (
    <Animal
      key={member.id}
      id={member.agentId}
      resident={member.resident}
      scene={scene}
      entities={entities}
      travel={{ terrain, speed }}
    />
  ));
}
