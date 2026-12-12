/** A source and the material available for the next explanation or question. */
export interface CompanionSubject<K extends "book" | "card" | "island"> {
  kind: K;
  objectId: string;
  source: string;
  title: string;
}
export interface CompanionObservation extends CompanionSubject<
  "book" | "card"
> {
  guide: string;
  question: string;
}
export interface RegisteredCard {
  code: string;
  title: string;
  source: string;
  evidence: string;
  guide: string;
  question: string;
}
export interface CompanionFocus {
  revision: number;
  card: RegisteredCard | null;
}
