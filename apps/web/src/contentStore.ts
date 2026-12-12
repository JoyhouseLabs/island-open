import {
  createElement,
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  animalConfigSchema,
  bookSchema,
  books as builtinBooks,
  knowledgeCardSchema,
  builtinCards,
  placeSchema,
  type AnimalConfig,
  type Book,
  type IntelligenceStatus,
  type KnowledgeCard,
  type PlaceConfig,
} from "@island/contracts";
import { api } from "./api";
import { registerPlaces } from "./places/specs";

export type ContentFeed = {
  animals: AnimalConfig[];
  places: PlaceConfig[];
  cards: KnowledgeCard[];
};

/** The optional feature flags mirrored from /api/capabilities. */
export interface FeatureFlags {
  learning?: boolean;
  cards: boolean;
  speakingEntities: boolean;
  ecology: boolean;
  society: boolean;
  birds: boolean;
  study: boolean;
}

/** Whose island the content lists belong to. A world id reads the owner's
 *  configuration (a visit); otherwise the signed-in person's own island. */
export type IslandConfigScope = {
  userId?: string | null;
  worldId?: string;
  token?: string;
};

const IslandConfigContext = createContext<IslandConfigScope>({});

export function IslandConfigProvider({
  userId = null,
  worldId,
  token,
  children,
}: IslandConfigScope & { children: ReactNode }) {
  return createElement(
    IslandConfigContext.Provider,
    { value: { userId, worldId, token } },
    children,
  );
}

export function useIslandConfig() {
  return useContext(IslandConfigContext);
}

const feeds = new Map<string, Promise<ContentFeed>>();
const fallbackFeed = (): ContentFeed => ({
  animals: [],
  places: [],
  cards: [...builtinCards],
});

function scopeKey(scope: IslandConfigScope) {
  return scope.worldId
    ? `world:${scope.worldId}:${scope.token ?? ""}`
    : `self:${scope.userId ?? ""}`;
}

function contentQuery(scope: IslandConfigScope) {
  if (!scope.worldId) return "";
  const params = new URLSearchParams({ world: scope.worldId });
  if (scope.token) params.set("t", scope.token);
  return `?${params}`;
}

const bookRequests = new Map<string, Promise<Book[]>>();

function shelfBooks(scope: IslandConfigScope) {
  const key = scopeKey(scope);
  const current = bookRequests.get(key);
  if (current) return current;
  const pending = api<{ books: unknown[] }>(`/content/books${contentQuery(scope)}`)
    .then(({ books }) => books.flatMap(book => {
      if (!book || typeof book !== "object") return [];
      const { hasGuidedPdf, ...definition } = book as Record<string, unknown>;
      const parsed = bookSchema.safeParse(definition);
      return parsed.success ? [{ ...parsed.data, hasGuidedPdf: hasGuidedPdf === true }] : [];
    }))
    .catch(() => builtinBooks)
    .finally(() => bookRequests.delete(key));
  bookRequests.set(key, pending);
  return pending;
}

/** Refresh when a shelf or reader opens; share only concurrent requests. */
export function useShelfBooks() {
  const scope = useIslandConfig();
  const key = scopeKey(scope);
  const [result, setResult] = useState<{ key: string; books: Book[] } | null>(null);
  useEffect(() => {
    let active = true;
    void shelfBooks(scope).then((books) => {
      if (active) setResult({ key, books });
    });
    return () => { active = false; };
    // scopeKey identifies the island and account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result?.key === key ? result.books : null;
}

/**
 * Animals, places and knowledge cards installed on one island.
 */
export function contentFeed(scope: IslandConfigScope = {}): Promise<ContentFeed> {
  const key = scopeKey(scope);
  const cached = feeds.get(key);
  if (cached) return cached;
  const query = contentQuery(scope);
  const pending = (async () => {
    const [animalsRes, placesRes, cardsRes] = await Promise.all([
      api<{ animals: unknown[] }>(`/content/animals${query}`).catch(() => null),
      api<{ places: unknown[] }>(`/content/places${query}`).catch(() => null),
      api<{ cards: unknown[] }>(`/content/cards${query}`).catch(() => null),
    ]);
    const animals = (animalsRes?.animals ?? [])
      .map((a) => animalConfigSchema.safeParse(a))
      .filter((r): r is { success: true; data: AnimalConfig } => r.success)
      .map((r) => r.data);
    const places = (placesRes?.places ?? [])
      .map((p) => placeSchema.safeParse(p))
      .filter((r): r is { success: true; data: PlaceConfig } => r.success)
      .map((r) => r.data);
    const cards = (cardsRes?.cards ?? [])
      .map((c) => knowledgeCardSchema.safeParse(c))
      .filter((r): r is { success: true; data: KnowledgeCard } => r.success)
      .map((r) => r.data);
    registerPlaces(places);
    return {
      animals,
      places,
      cards: cards.length ? cards : [...builtinCards],
    };
  })().catch(() => {
    feeds.delete(key);
    return fallbackFeed();
  });
  feeds.set(key, pending);
  return pending;
}

export function useContentFeed() {
  const scope = useIslandConfig();
  const key = scopeKey(scope);
  const [feed, setFeed] = useState<ContentFeed | null>(null);
  useEffect(() => {
    let alive = true;
    void contentFeed(scope).then((next) => {
      if (alive) setFeed(next);
    });
    return () => {
      alive = false;
    };
    // scopeKey covers the fields that change the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return feed;
}

/**
 * Content animals by their live agent id ("content-<id>"), registered while
 * rendering so dialogue can find the speaker's config and persona.
 */
export const npcSpeakers = new Map<string, AnimalConfig>();

let intelligence: Promise<IntelligenceStatus> | null = null;
/** Whether the backend LLM is configured (cached; failures read as off). */
export function intelligenceStatus(): Promise<IntelligenceStatus> {
  return (intelligence ??= api<IntelligenceStatus>("/intelligence/status").catch(
    () => ({ tutor: false, npc: false, speech: false, asr: false, model: null }),
  ));
}

let featureFlags: Promise<FeatureFlags> | null = null;
const FLAGS_OFF: FeatureFlags = {
  learning: false,
  cards: false,
  speakingEntities: false,
  ecology: false,
  society: false,
  birds: false,
  study: false,
};
/** Which optional features the server switched on (cached; failures read as off). */
export function featuresStatus(): Promise<FeatureFlags> {
  return (featureFlags ??= api<{ features?: Partial<FeatureFlags> }>(
    "/capabilities",
  )
    .then((c) => ({ ...FLAGS_OFF, ...c.features }))
    .catch(() => FLAGS_OFF));
}

/** The knowledge card describing one subject, if this island has one. */
export function cardForSubject(
  feed: ContentFeed | null,
  subject: string,
): KnowledgeCard | undefined {
  return feed?.cards.find((c) => c.subject === subject);
}
