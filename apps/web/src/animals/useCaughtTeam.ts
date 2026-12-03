import { catchTarget } from "@island/world-core";
import { useBirdSession } from "../birds/BirdSession";
import { catchAgentId } from "../birds/store";
import { useGrowth } from "../progress/store";
import { companionMode, useCompanionModes } from "./companionsStore";

export function useCaughtTeam() {
  const play = useBirdSession();
  const { state } = useGrowth();
  useCompanionModes();
  return (play?.ready ? play.state.caught : []).flatMap((id) => {
    const target = catchTarget(id);
    if (!target || (target.resident.unlockId && !state.owned[target.resident.unlockId])) return [];
    return [{ ...target, agentId: catchAgentId(id), mode: companionMode(id) }];
  });
}
