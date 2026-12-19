import { describe, expect, it } from "vitest";
import { describeError, fingerprintOf, isBrowserNoise, isControlFlow, normalizeMessage, sanitizeUrl, shortUserAgent, topAppFrame } from "@/lib/error-format";

describe("describeError", () => {
  it("reads Error, digest and cause chain", () => {
    const e = Object.assign(new Error("outer", { cause: new TypeError("inner") }), { digest: "123" });
    const d = describeError(e);
    expect(d.name).toBe("Error");
    expect(d.message).toBe("outer");
    expect(d.digest).toBe("123");
    expect(d.stack).toContain("Caused by: TypeError: inner");
  });
  it("handles strings and plain values", () => {
    expect(describeError("boom")).toMatchObject({ name: "Error", message: "boom" });
    expect(describeError({ code: 7 })).toMatchObject({ name: "NonError", message: '{"code":7}' });
    expect(describeError(undefined).message).toBeTruthy();
  });
});

describe("sanitizeUrl", () => {
  it("removes invite tokens and unknown query values", () => {
    expect(sanitizeUrl("/invite/AbC123secret?next=/x&preview=1")).toBe("/invite/[redacted]?next=[redacted]&preview=1");
    expect(sanitizeUrl("https://mbnfit.vercel.app/members/42?token=s3cr3t")).toBe("/members/42?token=[redacted]");
  });
  it("keeps plain paths", () => {
    expect(sanitizeUrl("/dashboard")).toBe("/dashboard");
    expect(sanitizeUrl(null)).toBeNull();
  });
});

describe("grouping", () => {
  const stack = (line: number) => `Error: x\n    at load (webpack:///src/server/queries/site.ts:${line}:9)\n    at node_modules/react/index.js:1:1`;
  it("ignores ids, numbers and line numbers", () => {
    const a = fingerprintOf({ source: "server", name: "Error", message: "Member 3f2b8c1e-1111-4222-8333-123456789abc not found (42)", stack: stack(10) });
    const b = fingerprintOf({ source: "server", name: "Error", message: "Member 9a9b8c1e-1111-4222-8333-ffffffffffff not found (7)", stack: stack(99) });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });
  it("separates different errors and places", () => {
    const a = fingerprintOf({ source: "server", name: "Error", message: "A", stack: stack(1) });
    expect(fingerprintOf({ source: "server", name: "Error", message: "B", stack: stack(1) })).not.toBe(a);
    expect(fingerprintOf({ source: "client", name: "Error", message: "A", stack: stack(1) })).not.toBe(a);
    expect(fingerprintOf({ source: "server", name: "Error", message: "A", stack: stack(1), route: "/(app)/x" })).not.toBe(a);
  });
  it("finds the first frame in our code", () => {
    expect(topAppFrame(stack(5))).toBe("at load (src/server/queries/site.ts");
    expect(topAppFrame("Error: x\n    at load (/home/me/app/src/lib/a.ts:3:4)")).toBe("at load (src/lib/a.ts");
  });
  it("is the same across deployments and hosts (build chunks are skipped)", () => {
    const prod = "Error: Boom 12\n    at /var/task/.next/server/chunks/_0nlew4p8b5kso._.js:1:6727\n    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)";
    const local = "Error: Boom 99\n    at /home/user/app/.next/server/chunks/_9zzz._.js:1:1\n    at process.processTicksAndRejections (node:internal/process/task_queues:103:5)";
    expect(topAppFrame(prod)).toBe("");
    expect(fingerprintOf({ source: "api", name: "Error", message: "Boom 12", stack: prod, route: "/api/x" })).toBe(
      fingerprintOf({ source: "api", name: "Error", message: "Boom 99", stack: local, route: "/api/x" }),
    );
    const c1 = "Error: x\n    at https://mbnfit.vercel.app/_next/static/immutable/chunks/2mpc1dhxfwde1.js:1:9922";
    const c2 = "Error: x\n    at http://localhost:3005/_next/static/chunks/0qui2r5qfkwmh.js:1:9922";
    expect(fingerprintOf({ source: "client", name: "Error", message: "x", stack: c1 })).toBe(fingerprintOf({ source: "client", name: "Error", message: "x", stack: c2 }));
    expect(normalizeMessage('PayPal 404 RESOURCE_NOT_FOUND (debug_id abc)')).toBe("PayPal # RESOURCE_NOT_FOUND");
  });
});

describe("filters", () => {
  it("skips Next.js redirects and notFound", () => {
    expect(isControlFlow(Object.assign(new Error("x"), { digest: "NEXT_REDIRECT;replace;/sign-in;307;" }))).toBe(true);
    expect(isControlFlow(Object.assign(new Error("x"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" }))).toBe(true);
    expect(isControlFlow(new Error("real"))).toBe(false);
  });
  it("drops browser noise", () => {
    expect(isBrowserNoise("Script error.", null)).toBe(true);
    expect(isBrowserNoise("ResizeObserver loop completed with undelivered notifications.", null)).toBe(true);
    expect(isBrowserNoise("x", "at foo (chrome-extension://abc/content.js:1:1)")).toBe(true);
    expect(isBrowserNoise("Cannot read properties of undefined", "at a (https://mbnfit.vercel.app/_next/x.js:1:1)")).toBe(false);
  });
  it("summarises user agents", () => {
    expect(shortUserAgent("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toBe("Chrome 131 · Android");
    expect(shortUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari 18 · iOS");
    expect(shortUserAgent(null)).toBe("—");
  });
});
