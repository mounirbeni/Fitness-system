import type { Instrumentation } from "next";

/**
 * Every unhandled server error (pages, route handlers, server actions, proxy)
 * goes to the error reports. Errors that code catches itself are reported
 * where they are caught (see reportError).
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./lib/error-report");
  const header = (k: string) => {
    const v = request.headers[k];
    return Array.isArray(v) ? v[0] : (v ?? null);
  };
  const source = context.routeType === "route" ? "api" : context.routeType === "action" ? "action" : context.routeType === "proxy" ? "proxy" : "server";

  let userId: string | null = null;
  try {
    const { auth } = await import("./lib/auth");
    const h = new Headers();
    for (const [k, v] of Object.entries(request.headers)) if (v != null) h.set(k, Array.isArray(v) ? v.join(", ") : v);
    const session = await Promise.race([auth.api.getSession({ headers: h }), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    userId = session?.user.id ?? null;
  } catch {
    // The session store may be what failed; report without the user.
  }
  const gymId = /(?:^|;\s*)active_gym=([^;]+)/.exec(header("cookie") ?? "")?.[1] ?? null;

  await reportError(err, {
    source,
    route: context.routePath,
    url: request.path,
    method: request.method,
    statusCode: 500,
    userId,
    gymId,
    userAgent: header("user-agent"),
    context: { renderSource: context.renderSource, routerKind: context.routerKind, revalidateReason: context.revalidateReason ?? null },
  });
};
