import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/rate-limit", () => ({ hitRateLimit: vi.fn() }));
vi.mock("@/lib/error-report", () => ({ reportError: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: vi.fn(), getTranslations: vi.fn() }));

import { greetingName, renderMail } from "@/lib/mail";

const content = { subject: "S", title: "<b>T</b>", hello: "Hi", lines: ["a & b"], button: "Go", url: "https://x.test/?a=1&b=2", note: "N" };

describe("account emails", () => {
  it("greets real names only: a name can't carry a message or a link", () => {
    expect(greetingName(" Zoë O'Neil ")).toBe("Zoë O'Neil");
    expect(greetingName("محمد علي")).toBe("محمد علي");
    for (const bad of ["Win at evil.com", "http://evil", "a@b.c", "<img>", "x".repeat(41)]) expect(greetingName(bad)).toBe("");
  });
  it("escapes content, and keeps the plain link in the text version", () => {
    const m = renderMail(content, "en");
    expect(m.html).not.toContain("<b>T</b>");
    expect(m.text).toContain(content.url);
    expect(m.html).toContain('dir="ltr"');
  });
  it("is right-to-left in Arabic", () => expect(renderMail(content, "ar-MA").html).toContain('<html lang="ar-MA" dir="rtl">'));
});
