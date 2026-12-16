/**
 * Light / dark / system preference. Stored in a plain, non-sensitive cookie and
 * applied by a tiny blocking script in <head> before first paint (no flash).
 */
export const COLOR_SCHEME_COOKIE = "color-scheme";
export const COLOR_SCHEMES = ["light", "dark", "system"] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/**
 * Inline script: resolves the preference and toggles `html.dark`.
 * Print pages (receipts, member cards) always stay light.
 */
export const COLOR_SCHEME_SCRIPT = `(function(){try{var d=document.documentElement,m=document.cookie.match(/(?:^|; )${COLOR_SCHEME_COOKIE}=(light|dark|system)/),p=m?m[1]:"system",q=window.matchMedia("(prefers-color-scheme: dark)");function a(){var on=location.pathname.indexOf("/print/")!==0&&(p==="dark"||(p==="system"&&q.matches));d.classList.toggle("dark",on);}a();q.addEventListener("change",function(){var n=document.cookie.match(/(?:^|; )${COLOR_SCHEME_COOKIE}=(light|dark|system)/);p=n?n[1]:"system";a();});}catch(e){}})();`;
