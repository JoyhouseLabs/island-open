import { z } from "zod";
const slug = z.string().regex(/^[a-z0-9-]{2,40}$/);
export const contentSourcesSchema = z
  .array(
    z.strictObject({
      id: slug,
      url: z.string().max(512),
      token: z.string().regex(/^[a-f0-9]{64}$/),
      keys: z.array(z.string().min(40).max(128)).min(1).max(4),
      publishers: z.array(slug).min(1).max(100),
    }),
  )
  .max(12);
export const catalogSchema = z.strictObject({
  format: z.literal(1),
  source: slug,
  revision: z.number().int().nonnegative(),
  nonce: z.string().regex(/^[a-f0-9]{32}$/),
  entries: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]{2,40}\/[a-z0-9-]{2,40}$/),
        version: z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/),
        hash: z.string().regex(/^[a-f0-9]{64}$/),
        publisher: slug,
        state: z.enum(["published", "withdrawn", "revoked"]),
        author: z.string().max(80),
        license: z.string().max(240),
        title: z.string().max(100),
        requires: z.array(z.string().min(1).max(60)).min(1).max(12),
        lessons: z.number().int().min(1).max(32),
        scenes: z.number().int().min(0).max(16),
        bytes: z.number().int().min(1).max(8388608),
        note: z.string().max(240),
        reason: z.string().max(180),
      }),
    )
    .max(500),
});
export type CatalogEntry = z.infer<typeof catalogSchema>["entries"][number];
export type SiteCatalog = {
  source: string;
  checkedAt: string | null;
  offline: boolean;
  entries: CatalogEntry[];
};
