/**
 * Catching the two wild birds. Pure rules: the server runs them inside its
 * transaction with a roll from its own random source, and the client runs the
 * same function for a guest island that is not signed in.
 */
import {
  BIRD_RULES,
  speciesProfiles,
  wildBirdSpecies,
  type BirdOutcome,
  type BirdRequest,
  type BirdPlay,
  type WildBird,
} from "@island/contracts";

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

/** True when a point on the main island is close enough to throw a ball at the bird. */
export function birdInRange(bird: WildBird, point: { x: number; z: number }): boolean {
  if (bird === "zapdos") {
    const home = wildBirdHomes.zapdos;
    return Math.hypot(point.x - home.x, point.z - home.z) <= home.reach;
  }
  const home = wildBirdHomes.fighter;
  const dx = (point.x - home.x) / home.rx;
  const dz = (point.z - home.z) / home.rz;
  return dx * dx + dz * dz <= 1;
}

const emptyCounts = () => ({ zapdos: 0, fighter: 0 });

export function emptyBirdPlay(): BirdPlay {
  return {
    version: 1,
    revision: 0,
    balls: BIRD_RULES.startBalls,
    caught: { zapdos: false, fighter: false },
    throws: emptyCounts(),
    escapedInRow: emptyCounts(),
    restUntil: 0,
    giftDay: null,
    history: [],
  };
}

/** Beijing calendar day of a moment, as YYYY-MM-DD. */
export function birdGiftDay(now: number): string {
  return new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);
}

export function birdGiftReady(state: BirdPlay, now: number): boolean {
  return state.giftDay !== birdGiftDay(now) && state.balls < BIRD_RULES.maxBalls;
}

export function birdChance(bird: WildBird, weather?: string): number {
  if (bird === "zapdos") {
    return weather === "thunder" ? BIRD_RULES.stormChance : BIRD_RULES.chance.zapdos;
  }
  return BIRD_RULES.chance.fighter;
}

/** A bird that just escaped rests for a while; nothing can be thrown at either bird meanwhile. */
export function birdResting(state: BirdPlay, now: number): boolean {
  return now < state.restUntil;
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
  const next: BirdPlay = {
    ...state,
    caught: { ...state.caught },
    throws: { ...state.throws },
    escapedInRow: { ...state.escapedInRow },
    history: [...state.history],
  };

  if (action.op === "gift") {
    if (state.balls >= BIRD_RULES.maxBalls) refuse("BALLS_FULL", "背包里的精灵球已经装满了，先用掉一个再来领。");
    if (state.giftDay === birdGiftDay(now)) refuse("GIFT_TAKEN", "今天的精灵球已经领过啦，明天再来。");
    next.balls += 1;
    next.giftDay = birdGiftDay(now);
    next.revision += 1;
    return { state: next, message: "领到了今天的精灵球，是手作小屋送的。" };
  }

  const bird = action.bird;
  const label = labels[bird];
  if (state.caught[bird]) refuse("BIRD_CAUGHT", `${label}已经和你一起住在岛上啦。`);
  if (state.balls <= 0) refuse("NO_BALLS", "手里没有精灵球了。明天的精灵球会送来。");
  if (now < state.restUntil) refuse("BIRD_RESTING", `${label}刚躲开一个球，缓一缓再来。`);

  const chance = birdChance(bird, opts.weather);
  const guaranteed = state.escapedInRow[bird] + 1 >= BIRD_RULES.pity[bird];
  const roll = opts.roll ? opts.roll() : Math.random();
  const caught = guaranteed || roll < chance;

  next.balls -= 1;
  next.throws[bird] += 1;
  next.revision += 1;
  next.history = [...next.history, { at: now, bird, caught }].slice(-20);
  if (caught) {
    next.caught[bird] = true;
    next.escapedInRow[bird] = 0;
    next.restUntil = 0;
    return {
      state: next,
      outcome: { bird, caught: true, roll, chance, guaranteed },
      message:
        bird === "zapdos"
          ? `${label}收下了你的挑战，从现在起会一直跟着你走。想让它等在山顶，在它的档案里点「回家」。`
          : `${label}被你收服啦！它会一直跟着你跑。想让它自己玩，在它的档案里点「回家」。`,
    };
  }
  next.escapedInRow[bird] += 1;
  next.restUntil = now + BIRD_RULES.restMs[bird];
  return {
    state: next,
    outcome: { bird, caught: false, roll, chance, guaranteed },
    message:
      bird === "zapdos"
        ? `${label}带着一道电光飞了出来。雷雨的时候，它更愿意被收服。`
        : `${label}撞开球冲了过来，它要撞你一下！`,
  };
}
