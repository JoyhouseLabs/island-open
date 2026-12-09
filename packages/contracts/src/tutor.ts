import { z } from "zod";

/** Tutor chat: the client sends the lesson it is reading plus a question;
 *  the server grounds its system prompt in that chapter's text. */
export const tutorMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(2000),
  })
  .strict();
export const tutorChatRequestSchema = z
  .object({
    bookId: z.string().min(1).max(40),
    chapterId: z.string().min(1).max(40),
    lineIndex: z.number().int().min(0).max(300).optional(),
    question: z.string().trim().min(1).max(400),
    history: z.array(tutorMessageSchema).max(10).default([]),
  })
  .strict();
export type TutorChatRequest = z.infer<typeof tutorChatRequestSchema>;
export const tutorSpeechRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(300),
    voice: z.string().min(1).max(40).optional(),
  })
  .strict();
export type TutorSpeechRequest = z.infer<typeof tutorSpeechRequestSchema>;
