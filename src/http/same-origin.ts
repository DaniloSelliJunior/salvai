// Route handlers (route.ts) get no CSRF protection from Next.js; only Server
// Actions compare Origin with Host. Without these checks, any website open in
// the browser could send files to http://127.0.0.1:3000/api/materials.

// While the app runs only on the author's notebook (docs/especificacao.md, section 5).
// Stage 10 (hosting) must replace this list with the real domain.
const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

// Blocks DNS rebinding: a page from evil.example whose DNS points to
// 127.0.0.1 looks same-origin to the browser (so it could even read the
// response), but it still sends Host: evil.example. Every route checks this,
// reads included; pages and Server Functions, in getDb() (src/db/index.ts).
export function isLocalHost(request: { headers: Pick<Headers, "get"> }): boolean {
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return LOCAL_HOSTNAMES.has(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

// For routes that change data: local Host and a request started by the app's
// own pages.
export function isLocalSameOriginRequest(request: { headers: Pick<Headers, "get"> }): boolean {
  if (!isLocalHost(request)) return false;

  // Sent by every current browser: who started the request.
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return false;

  // Older browsers: the page's origin must be this server.
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== `http://${request.headers.get("host")}`) {
    return false;
  }

  // No browser headers at all (curl, scripts on this machine): allowed, since
  // the server only listens on 127.0.0.1.
  return true;
}
