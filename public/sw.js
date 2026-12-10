/* Mumble 2.0 service worker — deliberately minimal and safe.
 *
 * Strategy: network-first for page navigations (so users always get the
 * freshest app), cache-first only for the static icon assets. Nothing
 * else is cached, so a bad deploy can never serve a stale app shell.
 * If registration fails, the app works exactly the same without it.
 */
const CACHE_NAME = "mumble-redefined-icons-v1";
const ICON_URLS = ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ICON_URLS))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Only handle same-origin icon requests; everything else goes to the network.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!ICON_URLS.includes(url.pathname)) return;
  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ??
        fetch(event.request).then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        }),
    ),
  );
});
