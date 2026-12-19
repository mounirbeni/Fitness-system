"use client";

import { useEffect } from "react";
import { sendClientError } from "@/lib/client-error";

/** Last resort when the root layout itself fails: no providers or styles here. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    sendClientError(error, "global-boundary");
  }, [error]);
  const digest = error && typeof error === "object" && "digest" in error && error.digest ? String(error.digest) : null;
  return (
    <html lang="fr">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#0a0a0a", color: "#fafafa", fontFamily: "system-ui, sans-serif" }}>
        <title>MBNFit</title>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Un problème est survenu · Something went wrong</h1>
          <p style={{ color: "#a3a3a3", fontSize: 14, margin: "0 0 20px" }}>
            L’erreur a été enregistrée. · The error has been recorded.
          </p>
          <button onClick={() => retry()} style={{ background: "#e5322d", color: "#fff", border: 0, borderRadius: 8, padding: "10px 18px", fontSize: 14, cursor: "pointer" }}>
            Réessayer · Try again
          </button>
          {digest ? <p style={{ color: "#737373", fontSize: 12, marginTop: 16 }}>Ref: {digest}</p> : null}
        </div>
      </body>
    </html>
  );
}
