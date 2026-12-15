const SHELL_CACHE = "xtracker-shell-v2";
const PAGES_CACHE = "xtracker-pages-v2";
const TRACKED_PAGE_PATHS = new Set([
  "/dashboard",
  "/items",
  "/members",
  "/categories",
]);

const PRECACHE_URLS = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/images/login-vault.jpg",
];

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Offline · ExpiryVault</title>
    <style>
      body {
        margin: 0;
        font-family: system-ui, -apple-system, sans-serif;
        background: #f4f7fc;
        color: #0f172a;
        display: grid;
        place-items: center;
        min-height: 100vh;
        padding: 24px;
      }
      .card {
        max-width: 360px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 20px;
        padding: 24px;
        text-align: center;
        box-shadow: 0 10px 30px -12px rgba(15, 23, 42, 0.12);
      }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #475569; margin: 0 0 16px; line-height: 1.5; }
      button {
        border: 0;
        border-radius: 999px;
        background: #2563eb;
        color: #fff;
        font-weight: 600;
        font-size: 14px;
        padding: 10px 20px;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>You are offline</h1>
      <p>Connect once while signed in to cache your dashboard for offline viewing.</p>
      <button onclick="window.location.reload()">Try again</button>
    </div>
  </body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== PAGES_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_PAGES_CACHE") {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});

function isStaticShellRequest(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/images/") ||
    pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) {
    return;
  }

  // Clear cached authenticated pages when user hits /login.
  if (request.mode === "navigate" && url.pathname === "/login") {
    event.waitUntil(caches.delete(PAGES_CACHE));
    return;
  }

  // Cache static shell assets with Cache-First + background refresh.
  if (isStaticShellRequest(url.pathname)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkResponse = await networkPromise;
        return networkResponse || Response.error();
      })
    );
    return;
  }

  // Network-First for authenticated document navigations, caching last-viewed pages.
  if (request.mode === "navigate" && TRACKED_PAGE_PATHS.has(url.pathname)) {
    event.respondWith(
      (async () => {
        const pagesCache = await caches.open(PAGES_CACHE);
        try {
          const networkResponse = await fetch(request);
          if (
            networkResponse &&
            networkResponse.ok &&
            !networkResponse.redirected
          ) {
            await pagesCache.put(url.pathname, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedPage =
            (await pagesCache.match(url.pathname)) ||
            (await pagesCache.match("/dashboard"));
          if (cachedPage) {
            return cachedPage;
          }
          return new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }
      })()
    );
  }
});
