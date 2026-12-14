import { IslandGuideContext, useIslandGuide } from "./companion/IslandGuide";
import DismountButton from "./player/DismountButton";
import StoryPlayLayer from "./stories/StoryPlayLayer";
import GrowthToasts from "./progress/GrowthToasts";
import SocietyFeed from "./society/SocietyFeed";
import GameNavigation from "./navigation/GameNavigation";
import { ResidentLife } from "./animals/mind";
import { residentWorld } from "./animals/mindState";
import { learningTravel } from "./learning/travel";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Outlet, useLocation } from "react-router";
import { useWorld } from "./useWorld";
import { useAudio } from "./useAudio";
import type { Focus } from "./Island";
import { paths } from "./routes";
import { AVATAR_KEY, loadAvatar, type AvatarConfig } from "./player/avatar";
import { presence, usePresence } from "./presence/client";
import { growth } from "./progress/store";
import { IslandConfigProvider } from "./contentStore";
import CardModal from "./cards/CardModal";
import AnimalDetails from "./animals/AnimalDetails";
import StudyCard from "./study/StudyCard";
import { study } from "./study/store";
import { dialogue } from "./dialogue/store";
import { BirdSession } from "./birds/BirdSession";
import { sceneRegistry } from "@island/contracts";
import { animalDetails } from "./animals/detailsStore";
import { menus } from "./navigation/store";

type Quality = "auto" | "low" | "high";
type Session = {
  world: ReturnType<typeof useWorld>;
  audio: ReturnType<typeof useAudio>;
  quality: Quality;
  setQuality: Dispatch<SetStateAction<Quality>>;
  islandEntry: Focus;
  setIslandEntry: Dispatch<SetStateAction<Focus>>;
  avatar: AvatarConfig | null;
  setAvatar: Dispatch<SetStateAction<AvatarConfig | null>>;
  walking: boolean;
  setWalking: Dispatch<SetStateAction<boolean>>;
};
const Context = createContext<Session | null>(null);
export function useHomeSession() {
  const session = useContext(Context);
  if (!session) throw new Error("家园页面需要共享会话。");
  return session;
}
export default function HomeSession({viewOnly = false}: {viewOnly?: boolean}) {
  const world = useWorld(undefined, viewOnly),
    location = useLocation();
  const audio = useAudio(world.notify, {
    weather: world.snapshot.environment.weather ?? "sun",
    coastal:
      location.pathname === paths.island || location.pathname === paths.beach,
  });
  const [quality, setQuality] = useState<Quality>("auto");
  const [islandEntry, setIslandEntry] = useState<Focus>(null);
  // Enter every fresh visit with a visible resident; keep any saved outfit.
  const [avatar, setAvatar] = useState<AvatarConfig | null>(loadAvatar);
  const [walking, setWalking] = useState(true);
  useEffect(() => {
    try {
      if (avatar) localStorage.setItem(AVATAR_KEY, JSON.stringify(avatar));
      else localStorage.removeItem(AVATAR_KEY);
    } catch {
      /* Private browsing keeps the choice for this visit only. */
    }
  }, [avatar]);
  // Owner-side presence: connect every scene of one's own island (no share
  // token needed) so visiting players can see and greet the host. The room
  // key is <island world id>:<scene>, so both sides land together.
  useEffect(() => {
    residentWorld.current = world.record?.id
      ? { worldId: world.record.id }
      : null;
    return () => {
      residentWorld.current = null;
    };
  }, [world.record?.id, world.user?.id]);
  const recordId = world.record?.id,
    userName = world.user?.name,
    scene =
      Object.entries(paths).find(
        ([, p]) => p === location.pathname.replace(/\/+$/, ""),
      )?.[0];
  const room = sceneRegistry.find((entry) => entry.id === scene)?.id;
  useEffect(() => {
    growth.bind(world.user?.id ?? null);
  }, [world.user?.id]);
  // Which island's caught animals walk with this player, and which wait at home.
  const companionScope = `home:${world.user?.id ?? "local"}:${world.record?.id ?? "draft"}`;
  useEffect(() => {
    animalDetails.close();
  }, [location.pathname]);
  // Who is playing, for the questions an animal asks its owner: a visitor
  // is never asked, and a question asked on one island does not follow to
  // another. Nothing asks over a chat or a panel that is already open.
  const studyOwner = !!world.user && world.user.provider !== "guest";
  const guide = useIslandGuide(
    studyOwner && world.user ? world.user.id : null,
    recordId ?? null,
    location.pathname,
  );
  const studyPlayer = world.user?.id;
  const studyWorld = world.record?.id;
  useEffect(() => {
    study.bind(
      { owner: studyOwner, player: studyPlayer, world: studyWorld },
      () => !dialogue.open && !dialogue.npc && !dialogue.playerChat && !animalDetails.selected && !menus.panel,
    );
    void study.load();
    return () => study.bind({ owner: false }, () => false);
  }, [studyOwner, studyPlayer, studyWorld, location.pathname]);
  useEffect(() => {
    if (!room || !recordId || !avatar || !userName) {
      presence.disconnect();
      return;
    }
    presence.connect({
      worldId: recordId,
      scene: room,
      name: userName,
      avatar,
    });
  }, [recordId, room, avatar, userName]);
  useEffect(() => () => presence.disconnect(), []);
  // Co-play refresh: when the room says the island changed (a visitor
  // planted, or this browser's other tab saved), pick it up — silently
  // while clean, with a nudge while there are unsaved local edits.
  const { worldEvent } = usePresence();
  useEffect(() => {
    if (viewOnly || !worldEvent || worldEvent.scene !== "island") return;
    if (world.record && worldEvent.revision <= world.record.revision) return;
    if (world.status === "dirty" || world.status === "saving")
      world.notify(
        "岛上有了新变化（朋友种下了什么）。记得先保存，再载入云端。",
      );
    else void world.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldEvent?.at]);
  learningTravel.worldId = world.record?.id ?? null;
  return (
    <Context.Provider
      value={{
        world,
        audio,
        quality,
        setQuality,
        islandEntry,
        setIslandEntry,
        avatar,
        setAvatar,
        walking,
        setWalking,
      }}
    >
      {world.ready ? (
        <BirdSession
          key={`${companionScope}:${world.snapshot.seed}`}
          scope={companionScope}
          worldId={studyOwner ? recordId ?? null : null}
          seed={world.snapshot.seed}
          available={!studyOwner || !!recordId}
          onIsland={room === "island"}
        >
          <IslandConfigProvider userId={world.user?.id ?? null}>
            <IslandGuideContext.Provider value={guide}><Outlet /></IslandGuideContext.Provider>
            <DismountButton />
            <StoryPlayLayer key={world.user?.id ?? "local"} userId={world.user?.id ?? null} />
            <SocietyFeed active={location.pathname === paths.island} />
            <GameNavigation context={{ userId: world.user?.id ?? null, homeId: world.record?.id, seed: world.snapshot.seed, scene: scene ?? "place", compact: location.pathname === paths.lamp || /^\/(books|studio|stories)(\/|$)/.test(location.pathname) }} />
            <CardModal />
            <ResidentLife
              worldId={world.record?.id}
              enabled={!viewOnly && !!world.user && world.user.provider !== "guest"}
            />
            <AnimalDetails scope={companionScope} />
            <StudyCard />
            {/* Once per session, not per page: any page may raise a note. */}
            <GrowthToasts />
          </IslandConfigProvider>
        </BirdSession>
      ) : (
        <div className="scene-loading" role="status">
          正在读取你的家园…
        </div>
      )}
    </Context.Provider>
  );
}
