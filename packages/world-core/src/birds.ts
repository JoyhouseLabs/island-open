/**
 * Catching the island's animals with a ball. Pure rules: the server runs them
 * inside its transaction with a roll from its own random source, and the
 * client runs the same function for a guest island that is not signed in.
 * Who can be caught is the main island's residents table: every resident
 * with a `catchId`, the two wild birds among them.
 */
import {
  anyBirdPlaySchema,
  BIRD_RULES,
  speciesProfiles,
  wildBirdIds,
  wildBirdSpecies,
  type BirdOutcome,
  type BirdPlay,
  type BirdPlayV1,
  type BirdRequest,
  type WildBird,
} from "@island/contracts";
import { residents, type Resident } from "./residents.js";

export class BirdRuleError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "BirdRuleError";
  }
}
const refuse = (code: string, message: string): never => {
  throw new BirdRuleError(code, message);
};

/** Where each wild bird lives while it is wild, in main-island coordinates. */
export const wildBirdHomes = {
  // Perched on the main-island summit; circles above it in a thunderstorm.
  zapdos: { x: -10, z: -79, reach: 9 },
  // Runs a loop around 风眠草地; balls may be thrown from anywhere inside this oval.
  fighter: { x: 20, z: 69, rx: 18, rz: 12 },
} as const;

/** Throwing at anyone else: how close the player stands to the animal, and
 *  how far from home it may have wandered when the server judges that. The
 *  server only knows where homes are, so it takes the whole area a resident
 *  can reach — a favourite flower, a chat with a neighbour — as close enough. */
export const CATCH = { near: 8, roam: 30 } as const;

export type CatchTarget = {
  id: string;
  resident: Resident;
  /** One of the two wild birds: not a resident until caught, and it flies. */
  wild: boolean;
};

const table = new Map<string, CatchTarget>();
for (const resident of residents.island ?? []) {
  if (!resident.catchId) continue;
  if (table.has(resident.catchId))
    throw new Error(`two residents share the catch id "${resident.catchId}"`);
  table.set(resident.catchId, {
    id: resident.catchId,
    resident,
    wild: wildBirdIds.includes(resident.catchId as WildBird),
  });
}

/** Everything a ball can catch on the main island, in the order of the residents table. */
export const catchTargets: readonly CatchTarget[] = [...table.values()];
export const catchTarget = (id: string): CatchTarget | undefined => table.get(id);
export const isWildCatch = (id: string): id is WildBird => table.get(id)?.wild === true;
export const isCaught = (state: Pick<BirdPlay, "caught">, id: string): boolean =>
  state.caught.includes(id);
/** The caught animals that were residents before — the ones a gathering on the island would otherwise include. */
export const caughtResidentNames = (state: Pick<BirdPlay, "caught">): string[] =>
  catchTargets.filter((t) => !t.wild && isCaught(state, t.id)).map((t) => t.resident.name);

/** True when a point on the main island is close enough to throw a ball at the animal. */
export function birdInRange(id: string, point: { x: number; z: number }): boolean {
  if (id === "zapdos") {
    const home = wildBirdHomes.zapdos;
    return Math.hypot(point.x - home.x, point.z - home.z) <= home.reach;
  }
  if (id === "fighter") {
    const home = wildBirdHomes.fighter;
    const dx = (point.x - home.x) / home.rx;
    const dz = (point.z - home.z) / home.rz;
    return dx * dx + dz * dz <= 1;
  }
  const home = table.get(id)?.resident.home;
  if (!home) return false;
  return Math.hypot(point.x - home.x, point.z - home.z) <= home.r + CATCH.roam;
}

export function emptyBirdPlay(): BirdPlay {
  return {
    version: 2,
    revision: 0,
    balls: BIRD_RULES.startBalls,
    caught: [],
    throws: {},
    escapedInRow: {},
    restUntil: {},
    giftDay: null,
    history: [],
  };
}

/**
 * Brings a record up to date. Records written while only the two birds could
 * be caught are kept as they are until their next change; reading one must
 * not fail in the meantime. Nothing is lost: balls, the day's gift and both
 * birds' throws carry over, caught birds in the order the log remembers.
 */
export function upgradeBirdPlay(play: BirdPlay | BirdPlayV1): BirdPlay {
  if (play.version === 2) return play;
  const caught: string[] = [];
  for (const entry of play.history)
    if (entry.caught && play.caught[entry.bird] && !caught.includes(entry.bird))
      caught.push(entry.bird);
  for (const bird of wildBirdIds)
    if (play.caught[bird] && !caught.includes(bird)) caught.push(bird);
  return {
    version: 2,
    revision: play.revision,
    balls: play.balls,
    caught,
    throws: { ...play.throws },
    escapedInRow: { ...play.escapedInRow },
    // Both birds used to rest together after an escape; that is over within seconds.
    restUntil: play.restUntil > 0 ? { zapdos: play.restUntil, fighter: play.restUntil } : {},
    giftDay: play.giftDay,
    history: play.history.map(({ at, bird, caught: yes }) => ({ at, target: bird, caught: yes })),
  };
}

/** Reads a stored or saved record, whichever version wrote it. */
export function readBirdPlay(raw: unknown): BirdPlay {
  return upgradeBirdPlay(anyBirdPlaySchema.parse(raw));
}

/** Beijing calendar day of a moment, as YYYY-MM-DD. */
export function birdGiftDay(now: number): string {
  return new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);
}

export function birdGiftReady(state: BirdPlay, now: number): boolean {
  return state.giftDay !== birdGiftDay(now) && state.balls < BIRD_RULES.maxBalls;
}

export function birdChance(id: string, weather?: string): number {
  if (id === "zapdos")
    return weather === "thunder" ? BIRD_RULES.stormChance : BIRD_RULES.chance.zapdos;
  if (id === "fighter") return BIRD_RULES.chance.fighter;
  return BIRD_RULES.chance.resident;
}

/** An animal that just escaped rests for a while; no ball may be thrown at it meanwhile. Without an id: is any resting. */
export function birdResting(state: BirdPlay, now: number, id?: string): boolean {
  return id === undefined
    ? Object.values(state.restUntil).some((until) => now < until)
    : now < (state.restUntil[id] ?? 0);
}

const labels: Record<WildBird, string> = {
  zapdos: speciesProfiles[wildBirdSpecies.zapdos].label,
  fighter: speciesProfiles[wildBirdSpecies.fighter].label,
};

/** Applies one request to the record. The caller checks for a stored receipt
 *  first, so a request that arrives twice is replayed rather than refused here. */
export function applyBirdPlay(
  state: BirdPlay,
  request: BirdRequest,
  now: number,
  opts: { weather?: string; roll?: () => number } = {},
): { state: BirdPlay; outcome?: BirdOutcome; message: string } {
  const action = request.action;
  if (request.expectedRevision !== state.revision)
    refuse("BIRD_CONFLICT", "岛上的记录刚刚更新了，刷新一下再试。");
  const copy = (): BirdPlay => ({
    ...state,
    caught: [...state.caught],
    throws: { ...state.throws },
    escapedInRow: { ...state.escapedInRow },
    restUntil: { ...state.restUntil },
    history: [...state.history],
  });

  if (action.op === "gift") {
    if (state.balls >= BIRD_RULES.maxBalls)
      refuse("BALLS_FULL", "背包里的精灵球已经装满了，先用掉一个再来领。");
    if (state.giftDay === birdGiftDay(now))
      refuse("GIFT_TAKEN", "今天的精灵球已经领过啦，明天再来。");
    const next = copy();
    next.balls += 1;
    next.giftDay = birdGiftDay(now);
    next.revision += 1;
    return { state: next, message: "领到了今天的精灵球，是手作小屋送的。" };
  }

  const id = action.target;
  const target = table.get(id);
  // The shape of an id is checked before this; an id nobody stands for is not.
  if (!target) return refuse("BIRD_UNKNOWN", "岛上没有这位伙伴。");
  const label = target.resident.name;
  const wild = target.wild;

  if (action.op === "release") {
    if (!state.caught.includes(id)) refuse("NOT_CAUGHT", `${label}还没有被收服。`);
    const next = copy();
    next.caught = next.caught.filter((caught) => caught !== id);
    delete next.escapedInRow[id];
    delete next.restUntil[id];
    next.revision += 1;
    return {
      state: next,
      message: wild
        ? id === "zapdos"
          ? `${label}飞回了山顶，又是一只野鸟了。`
          : `${label}跑回了风眠草地，又是一只野鸟了。`
        : `${label}回到了原来的家，又在岛上自在地散步。以后想它了，可以再收服。`,
    };
  }

  if (state.caught.includes(id))
    refuse("BIRD_CAUGHT", wild ? `${label}已经和你一起住在岛上啦。` : `${label}已经跟着你啦。`);
  // Said before anything about balls: with a full party, balls are not what is missing.
  if (state.caught.length >= BIRD_RULES.party)
    refuse(
      "PARTY_FULL",
      `最多只能带 ${BIRD_RULES.party} 个伙伴。想再收服，先在一位伙伴的档案里点「放生」。`,
    );
  if (state.balls <= 0) refuse("NO_BALLS", "手里没有精灵球了。明天的精灵球会送来。");
  if (now < (state.restUntil[id] ?? 0))
    refuse("BIRD_RESTING", `${label}刚躲开一个球，缓一缓再来。`);

  const chance = birdChance(id, opts.weather);
  const kind: WildBird | "resident" = wild ? (id as WildBird) : "resident";
  const escaped = state.escapedInRow[id] ?? 0;
  const guaranteed = escaped + 1 >= BIRD_RULES.pity[kind];
  const roll = opts.roll ? opts.roll() : Math.random();
  const caught = guaranteed || roll < chance;

  const next = copy();
  next.balls -= 1;
  next.throws[id] = (state.throws[id] ?? 0) + 1;
  next.revision += 1;
  next.history = [...state.history, { at: now, target: id, caught }].slice(-20);
  if (caught) {
    next.caught = [...state.caught, id];
    next.escapedInRow[id] = 0;
    delete next.restUntil[id];
    return {
      state: next,
      outcome: { target: id, caught: true, roll, chance, guaranteed },
      message: wild
        ? id === "zapdos"
          ? `${label}收下了你的挑战，从现在起会一直跟着你走。想让它等在山顶，在它的档案里点「回家」。`
          : `${label}被你收服啦！它会一直跟着你跑。想让它自己玩，在它的档案里点「回家」。`
        : `${label}被你收服啦！从现在起它会一直跟着你走。`,
    };
  }
  next.escapedInRow[id] = escaped + 1;
  next.restUntil[id] = now + BIRD_RULES.restMs[kind];
  return {
    state: next,
    outcome: { target: id, caught: false, roll, chance, guaranteed },
    message: wild
      ? id === "zapdos"
        ? `${label}带着一道电光飞了出来。雷雨的时候，它更愿意被收服。`
        : `${label}撞开球冲了过来，它要撞你一下！`
      : `${label}从球里钻了出来，跑开了。再试一次吧。`,
  };
}
