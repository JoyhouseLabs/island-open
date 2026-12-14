import { z } from "zod";

// Build-time SDK for reviewed activities. No callback is deserialized from a pack.
export function defineActivity<
  const K extends string,
  const V extends number,
  T extends z.ZodType,
  W extends z.ZodType,
>(spec: {
  kind: K;
  version: V;
  label: string;
  task: T;
  work: W;
  initial: z.input<T>;
}) {
  if (
    !/^[a-z][a-z0-9-]{1,39}$/.test(spec.kind) ||
    !Number.isSafeInteger(spec.version) ||
    spec.version < 1
  )
    throw Error("Invalid activity identity");
  spec.task.parse(spec.initial);
  return Object.freeze({
    ...spec,
    capability: (spec.kind + "@" + spec.version) as `${K}@${V}`,
  });
}
export function registerActivities<
  const T extends readonly { kind: string; capability: string }[],
>(...plugins: T) {
  if (new Set(plugins.map((p) => p.kind)).size !== plugins.length)
    throw Error("活动编号重复");
  return Object.freeze(plugins);
}

const amount = z.number().int().min(1).max(6);
export const balanceActivity = defineActivity({
  kind: "balance-lab",
  version: 1,
  label: "杠杆平衡实验",
  task: z.strictObject({ mass: amount, arm: amount }),
  initial: { mass: 3, arm: 2 },
  work: z.strictObject({
    type: z.literal("balance"),
    mass: amount,
    arm: amount,
  }),
});
export type BalanceWork = z.infer<typeof balanceActivity.work>;
export const reviewedActivities = registerActivities(balanceActivity);
export function activityRequirements(
  lessons: readonly { steps: readonly { kind: string }[] }[],
) {
  const kinds = new Set(lessons.flatMap((l) => l.steps.map((s) => s.kind)));
  return reviewedActivities
    .filter((p) => kinds.has(p.kind))
    .map((p) => p.capability);
}
