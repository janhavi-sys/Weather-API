


// Use fixed app version (from package.json)
// Bump cache version to force clients to pick up new assets (WebP etc.)
const CACHE_VERSION = "app-cache-v2.0.0"; // Updated cache version
const CORE_ASSETS = [
  "/", 
  "/index.html", 
  "/style.css", 
  "/script.js", 
  // Prefer webp builds; include png fallback
  "/assets/WeatherBackground.webp",
  "/assets/WeatherBackground.png",
  "/assets/gssoc logo.webp",
  "/assets/gssoc logo.png",
];

// Install event: Cache core assets with partial success logging
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((url) =>
            fetch(url)
              .then((response) => {
                if (response.ok) return cache.put(url, response);
                // Clone response before caching
                const responseClone = response.clone();
                console.warn(`Skipped caching: ${url} - ${response.status}`);
              })
              .catch((err) => console.warn(`Fetch failed for: ${url}`, err)),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

// Activate event: Remove outdated caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey)),
        ),
      ),
  );
  self.clients.claim();
});

// Fetch event: Use different strategies per request type
const ASSET_CACHE = CACHE_VERSION + "::assets";
const API_CACHE = CACHE_VERSION + "::api";

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const networkFetch = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  return cached || (await networkFetch) || (await caches.match('/fallback.png'));
}

async function networkFirst(request) {
  const cache = await caches.open(API_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    return cached || new Response('Network error', { status: 504 });
  }
}

// Utility to trim cache size
async function trimCache(cacheName, maxItems = 50) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    for (let i = 0; i < keys.length - maxItems; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Network-first for API endpoints
  if (url.pathname.startsWith('/api/') || url.hostname.includes('/api/')) {
    event.respondWith(networkFirst(event.request));
    return;
  }

  // Stale-while-revalidate for images, fonts and core assets
  if (event.request.destination === 'image' || event.request.destination === 'font' || ['/', '/index.html', '/style.css', '/script.js', '/fallback.png'].includes(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event.request));
    event.waitUntil(trimCache(ASSET_CACHE, 60));
    return;
  }

  // Default: try cache, then network
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request)).catch(() => caches.match('/index.html'))
  );
});

// Periodic Sync: Refresh dynamic content (not core assets)
self.addEventListener("periodicsync", (event) => {
  if (event.tag === "weather-sync") {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const recentSearches = await getRecentSearches();

        if (recentSearches && recentSearches.length > 0) {
          await Promise.all(
            recentSearches.slice(0, 3).map(async (city) => {
              // Limit to 3 most recent
              try {
                const encodedCity = encodeURIComponent(city);
                const url = `https://weather-api-ex1z.onrender.com/api/weather/${encodedCity}`;
                const response = await fetch(url);
                if (response.ok) {
                  await cache.put(url, response.clone());
                  console.log(`✅ Updated weather cache for ${city}`);
                } else {
                  console.warn(
                    `Failed to update weather for ${city} - Status: ${response.status}`,
                  );
                }
              } catch (err) {
                console.error(
                  `Network error while updating weather for ${city}`,
                  err,
                );
              }
            }),
          );
        }

        try {
          const configResponse = await fetch(
            "https://weather-api-ex1z.onrender.com/config",
          );
          if (configResponse.ok) {
            await cache.put(
              "https://weather-api-ex1z.onrender.com/config",
              configResponse.clone(),
            );
            console.log("✅ Updated config cache");
          }
        } catch (err) {
          console.error("Failed to update config cache", err);
        }
      })(),
    );
  }
});

// Helper: Get recent searches from clients
async function getRecentSearches() {
  try {
    const clients = await self.clients.matchAll();

    if (clients.length > 0) {
      const client = clients[0]; // Use the first available client

      return new Promise((resolve) => {
        const messageChannel = new MessageChannel();

        messageChannel.port1.onmessage = (event) => {
          if (event.data && event.data.recentSearches) {
            resolve(event.data.recentSearches);
          } else {
            resolve(["London", "New York", "Tokyo"]); // Fallback
          }
        };

        client.postMessage({ type: "GET_RECENT_SEARCHES" }, [
          messageChannel.port2,
        ]);

        // Timeout after 5 seconds
        setTimeout(() => {
          resolve(["London", "New York", "Tokyo"]);
        }, 5000);
      });
    }

    // Fallback: return some default cities if no clients
    return ["London", "New York", "Tokyo"];
  } catch (err) {
    console.error("Failed to get recent searches", err);
    return [];
  }
}
