import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { featuresStatus } from "../contentStore";
import { bindCompanions } from "../animals/companionsStore";
import { useBirdPlay } from "./useBirdPlay";

const Context = createContext<ReturnType<typeof useBirdPlay> | null>(null);

export function useBirdSession() {
  return useContext(Context);
}

export function BirdSession({ scope, worldId, seed, available, onIsland, children }: {
  scope: string;
  worldId: string | null;
  seed: number;
  available: boolean;
  onIsland: boolean;
  children: ReactNode;
}) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    void featuresStatus().then((flags) => { if (active) setEnabled(flags.birds); });
    return () => { active = false; };
  }, []);
  useLayoutEffect(() => bindCompanions(scope), [scope]);
  const play = useBirdPlay({ enabled: enabled && available, worldId, localKey: String(seed), onIsland });
  return <Context.Provider value={enabled && available ? play : null}>{children}</Context.Provider>;
}
