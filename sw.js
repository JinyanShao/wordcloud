const CACHE_NAME = "wordcloud-v14-p1-data";
const SHARD_CACHE_NAME = "wordcloud-shards-v1";
const MAX_SHARD_ENTRIES = 220;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./lang-init.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./styles.css?v=panel-display-5",
  "./app.js?v=fr-default-1",
  "./graph-core.json?v=split-senses-1",
  "./graph-details.json?v=split-details-1",
  "./learner-sense-content.js?v=learning-21",
  "./learning/i18n.mjs?v=fr-default-1",
  "./learning/study.mjs?v=fr-default-1",
  "./learning/study-store.mjs",
  "./learning/trace-store.mjs?v=trace-1",
  "./learning/speech.mjs?v=learning-21",
  "./learning/gist-sync.mjs",
  "./learning/root-galaxies.mjs",
  "./learning/vendor/ts-fsrs.mjs",
  "./learning/contexts.json?v=learning-21",
  "./learning/decks/curated-prototype.json",
  "./learning/decks/prototype-decks.json",
  "./learning/lexical-policy.mjs?v=fr-default-1",
  "./learning/core-relations.json?v=lexical-1",
  "./learning/gloss-overrides.json?v=lexical-1",
];

function isShardRequest(url) {
  return (
    url.pathname.includes("/graph-senses/") ||
    url.pathname.includes("/learning/forms/") ||
    url.pathname.includes("/learning/meta/")
  );
}

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  for (let i = 0; i < excess; i += 1) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([CACHE_NAME, SHARD_CACHE_NAME]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function offlineFallback(contentType = "text/plain; charset=utf-8", body = "") {
  if (typeof Response !== "function") return undefined;
  return new Response(body, { status: 503, statusText: "Offline", headers: { "Content-Type": contentType } });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(async () => (await caches.match("./index.html")) || (await caches.match("./")) || offlineFallback("text/html; charset=utf-8"))
    );
    return;
  }

  if (isShardRequest(url)) {
    event.respondWith(
      caches.open(SHARD_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response.ok) {
            await cache.put(request, response.clone());
            await trimCache(cache, MAX_SHARD_ENTRIES);
          }
          return response;
        } catch (_) {
          return offlineFallback("application/json; charset=utf-8", "{}");
        }
      })
    );
    return;
  }

  const isVersioned = url.searchParams.has("v");
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || offlineFallback());

      if (cached) {
        if (!isVersioned) {
          // Stale-while-revalidate for unversioned assets so updates propagate without blocking.
          void networkFetch;
        }
        return cached;
      }
      return networkFetch;
    })
  );
});
