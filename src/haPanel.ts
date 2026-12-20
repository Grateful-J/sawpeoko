// Home Assistant owns the outer URL. Only copy the public app route, never
// the session-specific address of its iframe, search string or fragment.
export function haPanel() {
  try {
    if (window.parent !== window && location.pathname.startsWith("/api/hassio_ingress/")) {
      const match = /^(\/(?:app\/|hassio\/ingress\/)?[a-z0-9]+_sawpeoko)(?:\/P\/(SHOP-[A-F0-9]{64}))?\/?$/.exec(window.parent.location.pathname);
      if (match) return { path: match[1], scan: match[2] };
    }
  } catch { /* A cross-origin frame cannot supply a trusted panel route. */ }
  return null;
}
