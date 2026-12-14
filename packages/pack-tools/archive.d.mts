import type { CoursePack } from "@island/contracts";
export function inspectBytes(
  bytes: Buffer,
): Promise<{ pack: CoursePack; hash: string }>;
export function inspectArchive(path: string): ReturnType<typeof inspectBytes>;
export function buildArchive(input: unknown): Buffer;
export function digest(bytes: Buffer): string;
export function readDirectory(path: string): Promise<CoursePack>;
export function createDirectory(
  path: string,
  lessons: string[],
): Promise<CoursePack>;
export function preflightFlatMap(pack: CoursePack): void;
