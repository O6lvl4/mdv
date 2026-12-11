// Keeps mdv itself in the browser, so it opens without a network. Documents are
// never among what is kept. tools/pack.sh writes the version and the list.
"use strict";

const CACHE = "mdv-VERSION";
const FILES = ["FILES"];

addEventListener("install", (e) => {
  // "reload": the parts of one version come from the site together, not from an older copy.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

addEventListener("activate", (e) => {
  const drop = (names) => Promise.all(names.filter((n) => n.startsWith("mdv-") && n !== CACHE).map((n) => caches.delete(n)));
  e.waitUntil(caches.keys().then(drop).then(() => self.clients.claim()));
});

const answer = async (request) => {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request.mode === "navigate" ? "./" : request);
  if (kept) return kept;
  const response = await fetch(request);
  // A font that was not in the list is kept once it has been used.
  if (response.ok && request.url.endsWith(".woff2")) await cache.put(request, response.clone());
  return response;
};

addEventListener("fetch", (e) => {
  if (e.request.method === "GET" && new URL(e.request.url).origin === location.origin) e.respondWith(answer(e.request));
});
