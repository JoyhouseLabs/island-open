/** A source and the material available for the next explanation or question. */
export interface CompanionObservation {
  kind: "book" | "card";
  objectId: string;
  source: string;
  title: string;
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
