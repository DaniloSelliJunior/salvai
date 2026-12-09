// Route handlers (route.ts) get no CSRF protection from Next.js; only Server
// Actions compare Origin with Host. Without this check, any website open in
// the browser could send files to http://127.0.0.1:3000/api/materials.

// While the app runs only on the author's notebook (AGENTS.md, section 5).
// Stage 10 (hosting) must replace this list with the real domain.
const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function isLocalSameOriginRequest(request: Request): boolean {
  const host = request.headers.get("host");
  if (!host) return false;

  // A page from evil.example whose DNS points to 127.0.0.1 ("DNS rebinding")
  // looks same-origin to the browser, but still sends Host: evil.example.
  let hostname: string;
  try {
    hostname = new URL(`http://${host}`).hostname;
  } catch {
    return false;
  }
  if (!LOCAL_HOSTNAMES.has(hostname)) return false;

  // Sent by every current browser: who started the request.
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return false;

  // Older browsers: the page's origin must be this server.
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== `http://${host}`) return false;

  // No browser headers at all (curl, scripts on this machine): allowed, since
  // the server only listens on 127.0.0.1.
  return true;
}
