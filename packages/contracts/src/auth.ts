import { z } from "zod";

/** How a provider of accounts says who signed in. `email` is the address-and-
 *  password kind that needs no WeChat; `guest` is a short-lived visitor. */
export const providerSchema = z.enum([
  "development",
  "wechat",
  "guest",
  "joyhouse",
  "email",
]);
export type Provider = z.infer<typeof providerSchema>;

/** What an account may do in the console. `editor` edits content and its
 *  drafts; only `admin` publishes, uploads assets and handles users, agents
 *  and operations. Granted by the server, never chosen by the account. */
export const userRoles = ["user", "editor", "admin"] as const;
export type UserRole = (typeof userRoles)[number];

export interface User {
  id: string;
  name: string;
  provider: Provider;
  /** Server-granted only; undefined means a regular account. */
  role?: UserRole;
  /** Only for an `email` account, and only in its owner's own session:
   *  the address as it was registered, and whether it has been confirmed. */
  email?: { address: string; verified: boolean };
}

export interface AuthConfig {
  development: boolean;
  /** Unified JoyHouse authorization-code + PKCE login, handled by the API. */
  joyhouse?: boolean;
  /** A short-lived named visitor, available without WeChat. */
  guest: boolean;
  website: boolean;
  h5: boolean;
  /** Signing up and logging in with an email address and a password. */
  email?: boolean;
  /** Whether a forgotten password can be reset by mail: the server has a
   *  mail server configured. */
  emailReset?: boolean;
  storage: "postgresql";
}

/** An address as a person types it. One `@`, a dot in the domain, nothing
 *  else clever: the confirmation mail, when there is one, is the real test. */
export const emailSchema = z
  .string()
  .trim()
  .max(254)
  .regex(/^[^\s@]+@([^\s@.]+\.)+[^\s@]{2,}$/, "请填写完整的邮箱地址。");
/** The address as it is stored and looked up. */
export const normalizeEmail = (email: string) => emailSchema.parse(email).toLowerCase();

/** Length is the only rule, as the current guidance asks; a list of common
 *  passwords is not kept, so nothing here leaks what anyone chose. */
export const passwordSchema = z
  .string()
  .min(8, "密码至少 8 位。")
  .max(128, "密码最多 128 位。");

/** What friends visiting the island will see. */
export const nicknameSchema = z
  .string()
  .trim()
  .max(12, "昵称最多 12 个字。")
  .refine((name) => !/[\u0000-\u001f]/.test(name), "昵称里不能有控制字符。");

export const emailRegisterSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: nicknameSchema.optional(),
});
export const emailLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "请输入密码。").max(128),
});
export const emailForgotSchema = z.object({ email: emailSchema });
export const emailResetSchema = z.object({
  token: z.string().min(20).max(128),
  password: passwordSchema,
});
export type EmailRegisterInput = z.infer<typeof emailRegisterSchema>;
export type EmailLoginInput = z.infer<typeof emailLoginSchema>;
