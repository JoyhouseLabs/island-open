import { describe, expect, it } from "vitest";
import {
  emailLoginSchema,
  emailRegisterSchema,
  nicknameSchema,
  normalizeEmail,
  passwordSchema,
} from "./auth.js";

describe("email sign-up and login input", () => {
  it("accepts an ordinary address and keeps its case only in the mailbox", () => {
    expect(normalizeEmail("  Ming@Example.COM ")).toBe("ming@example.com");
    expect(normalizeEmail("a.b+c@example.co.uk")).toBe("a.b+c@example.co.uk");
  });
  it("refuses what is not an address", () => {
    for (const bad of ["ming", "ming@", "@example.com", "ming@example", "ming @example.com", "ming@exa mple.com", "ming@@example.com", "x".repeat(250) + "@example.com"])
      expect(() => normalizeEmail(bad)).toThrow();
  });
  it("asks for eight characters at least and nothing else", () => {
    expect(passwordSchema.safeParse("12345678").success).toBe(true);
    expect(passwordSchema.safeParse("日月水火").success).toBe(false);
    expect(passwordSchema.safeParse("x".repeat(129)).success).toBe(false);
  });
  it("trims a nickname and bounds its length", () => {
    expect(nicknameSchema.parse("  小岛的主人 ")).toBe("小岛的主人");
    expect(nicknameSchema.safeParse("一".repeat(13)).success).toBe(false);
    expect(nicknameSchema.safeParse("a\u0007b").success).toBe(false);
    expect(nicknameSchema.safeParse("").success).toBe(true);
  });
  it("signs in with any password length, since a wrong one is only refused", () => {
    expect(emailLoginSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(true);
    expect(emailLoginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
  it("drops what was not asked for", () => {
    const parsed = emailRegisterSchema.parse({ email: "a@b.co", password: "long enough", name: " ", role: "admin" });
    expect(parsed).toEqual({ email: "a@b.co", password: "long enough", name: "" });
  });
});
