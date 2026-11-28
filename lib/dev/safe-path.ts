/**
 * A `?go=` value from a URL, made safe to navigate to: only a path on this site
 * ("/today", "/welcome/gate?gate=poster"). Anything that could leave the site
 * ("https://…", "//host", "/\host", "javascript:…") or isn't a path falls back.
 */
export function safeAppPath(raw: string | null | undefined, fallback = "/today"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // control characters (a tab or newline inside "/\t/host") are dropped by URL parsers and can turn a path into a host
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  try {
    const base = "http://cadence.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}
