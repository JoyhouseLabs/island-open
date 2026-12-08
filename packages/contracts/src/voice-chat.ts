import { z } from "zod";
import { npcChatRequestSchema } from "./content.js";
import { tutorChatRequestSchema } from "./tutor.js";

const credits = z.number().int().min(1).max(100_000_000);

export const voiceSettingsSchema = z.object({
  enabled: z.boolean(),
  price: credits,
  dailyLimit: credits,
  version: z.number().int().positive(),
}).strict().refine(({ price, dailyLimit }) => dailyLimit >= price);

export const voiceFamilySchema = z.object({
  enabled: z.boolean(),
  dailyLimit: credits.nullable(),
}).strict();

export const voiceTargetSchema = z.discriminatedUnion("kind", [
  npcChatRequestSchema.omit({ message: true }).extend({ kind: z.literal("npc") }),
  tutorChatRequestSchema.omit({ question: true }).extend({ kind: z.literal("tutor"), history: tutorChatRequestSchema.shape.history }),
]);

export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;
export type VoiceAdminSettings = VoiceSettings & { updatedAt: string | null; updatedBy: string | null };
export type VoiceFamily = z.infer<typeof voiceFamilySchema>;
export type VoiceTarget = z.infer<typeof voiceTargetSchema>;

export type VoiceQuote = {
  accountId: string;
  enabled: boolean;
  available: boolean;
  price: number;
  version: number;
  balance: number;
  remainingToday: number;
  dailyLimit: number;
  family: VoiceFamily;
};

export type VoiceTurn = {
  id: string;
  state: "processing" | "charged" | "text" | "failed" | "cancelled";
  credits: number;
  transcript: string | null;
  reply: string | null;
  hasAudio: boolean;
  message: string | null;
};
