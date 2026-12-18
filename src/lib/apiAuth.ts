import { auth } from "./firebase";

// Attaches the signed-in Firebase ID token to same-origin API calls so the
// server can verify the caller. /api/health stays anonymous by design.
export function installApiAuth(): void {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
    const isProtectedApi = url.startsWith("/api/") && !url.startsWith("/api/health");
    if (!isProtectedApi) return originalFetch(input, init);

    await auth.authStateReady();
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return originalFetch(input, { ...init, headers });
  };
}
