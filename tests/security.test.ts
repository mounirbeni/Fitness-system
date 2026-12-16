import { describe, expect, it } from "vitest";
import { assignableRoles, can, PERMISSIONS } from "@/lib/permissions";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { whatsappLink } from "@/lib/whatsapp";
import { slugify } from "@/lib/slug";

describe("permissions", () => {
  it("keeps money away from coaches", () => {
    for (const p of ["payments.create", "payments.void", "cash.use", "cash.readAll", "subscriptions.sell"] as const) {
      expect(can("coach", p)).toBe(false);
    }
  });
  it("receptionists cannot void, discount, or read other registers", () => {
    expect(can("receptionist", "payments.create")).toBe(true);
    expect(can("receptionist", "payments.void")).toBe(false);
    expect(can("receptionist", "subscriptions.manage")).toBe(false);
    expect(can("receptionist", "cash.readAll")).toBe(false);
    expect(can("receptionist", "payments.readAll")).toBe(false);
  });
  it("owner-only areas", () => {
    for (const p of ["audit.read", "settings.manage", "billing.manage"] as const) {
      expect(PERMISSIONS[p]).toEqual(["owner"]);
    }
  });
  it("owner can do everything", () => {
    for (const p of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]) expect(can("owner", p)).toBe(true);
  });
  it("nobody can grant owner, and managers cannot create managers", () => {
    expect(assignableRoles("owner")).not.toContain("owner");
    expect(assignableRoles("manager")).toEqual(["receptionist", "coach"]);
    expect(assignableRoles("receptionist")).toEqual([]);
    expect(assignableRoles("coach")).toEqual([]);
  });
});

describe("safeRedirectPath", () => {
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/ok\r\nSet-Cookie: x", 42, null])(
    "blocks %j",
    (v) => expect(safeRedirectPath(v)).toBe("/dashboard"),
  );
  it("allows local paths", () => expect(safeRedirectPath("/members?filter=debt")).toBe("/members?filter=debt"));
});

describe("whatsappLink", () => {
  it("normalizes Moroccan numbers", () => {
    expect(whatsappLink("06 12 34 56 78", "Salut")).toBe("https://wa.me/212612345678?text=Salut");
    expect(whatsappLink("+212 7 12 34 56 78", "x")).toBe("https://wa.me/212712345678?text=x");
    expect(whatsappLink("00212612345678", "x")).toBe("https://wa.me/212612345678?text=x");
  });
  it("encodes the message and rejects junk", () => {
    expect(whatsappLink("0612345678", "a&b=c")).toContain("text=a%26b%3Dc");
    expect(whatsappLink("123", "x")).toBeNull();
    expect(whatsappLink(null, "x")).toBeNull();
  });
});

describe("slugify", () => {
  it("handles accents and symbols", () => {
    expect(slugify("Atlas Gym — Maârif")).toBe("atlas-gym-maarif");
    expect(slugify("💪💪")).toBe("gym");
  });
});
