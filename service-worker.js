// ============================================================
// service-worker.js
// Handles caching so the app works fully offline.
// ============================================================

// Cache name — change this string to bust the old cache on update
const CACHE_NAME = "taskflow-cache-v1";

// List of every file we want cached on install
const FILES_TO_CACHE = [
  "./index.html",
  "./styles.css",
  "./app.js",
  "./db.js",
  "./quotes.json",
  "./manifest.json",
  "./icons/icon-72x72.png",
  "./icons/icon-96x96.png",
  "./icons/icon-128x128.png",
  "./icons/icon-144x144.png",
  "./icons/icon-152x152.png",
  "./icons/icon-192x192.png",
  "./icons/icon-512x512.png"
];

// ── INSTALL ──────────────────────────────────────────────────
// Runs once when the service worker is first registered.
// We open the cache and store every file listed above.
self.addEventListener("install", (event) => {
  console.log("[SW] Installing and caching files…");

  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(FILES_TO_CACHE);
    })
  );

  // Skip waiting so the new SW activates immediately
  self.skipWaiting();
});

// ── ACTIVATE ─────────────────────────────────────────────────
// Runs after install. We delete any old caches here.
self.addEventListener("activate", (event) => {
  console.log("[SW] Activating…");

  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME) // keep only current
          .map((name) => caches.delete(name))    // delete the rest
      );
    })
  );

  // Immediately take control of all open tabs
  self.clients.claim();
});

// ── FETCH ────────────────────────────────────────────────────
// Every network request goes through here.
// Strategy: Cache-First → if not in cache, go to network,
//           then store the response for next time.
self.addEventListener("fetch", (event) => {
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      // If we have it cached, return it immediately
      if (cachedResponse) {
        return cachedResponse;
      }

      // Otherwise try the network
      return fetch(event.request).then((networkResponse) => {
        // Clone because a response body can only be read once
        const clone = networkResponse.clone();

        // Store it in cache for next time (only for same-origin)
        if (event.request.url.startsWith(self.location.origin)) {
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, clone);
          });
        }

        return networkResponse;
      });
    })
      // If both cache and network fail we let the error propagate
      .catch((err) => {
        console.error("[SW] Fetch failed:", err);
      })
  );
});
