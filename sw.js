// Keeps mdv itself in the browser, so it opens without a network. Documents are
// never among what is kept. tools/pack.sh writes the version and the list.
"use strict";

const CACHE = "mdv-4881a0371236";
const FILES = ["./app.js","./core.js","./core.wasm","./document.js","./figures.js","./fonts.css","./icon-192.png","./icon-512.png","./icon-maskable.png","./icon.svg","./","./manifest.webmanifest","./panel.css","./panel.js","./paths.js","./sample.md","./settings.js","./sources.js","./style.css","./themes.css","./vendor/fonts/KaTeX_AMS-Regular.woff2","./vendor/fonts/KaTeX_Caligraphic-Bold.woff2","./vendor/fonts/KaTeX_Caligraphic-Regular.woff2","./vendor/fonts/KaTeX_Fraktur-Bold.woff2","./vendor/fonts/KaTeX_Fraktur-Regular.woff2","./vendor/fonts/KaTeX_Main-Bold.woff2","./vendor/fonts/KaTeX_Main-BoldItalic.woff2","./vendor/fonts/KaTeX_Main-Italic.woff2","./vendor/fonts/KaTeX_Main-Regular.woff2","./vendor/fonts/KaTeX_Math-BoldItalic.woff2","./vendor/fonts/KaTeX_Math-Italic.woff2","./vendor/fonts/KaTeX_SansSerif-Bold.woff2","./vendor/fonts/KaTeX_SansSerif-Italic.woff2","./vendor/fonts/KaTeX_SansSerif-Regular.woff2","./vendor/fonts/KaTeX_Script-Regular.woff2","./vendor/fonts/KaTeX_Size1-Regular.woff2","./vendor/fonts/KaTeX_Size2-Regular.woff2","./vendor/fonts/KaTeX_Size3-Regular.woff2","./vendor/fonts/KaTeX_Size4-Regular.woff2","./vendor/fonts/KaTeX_Typewriter-Regular.woff2","./vendor/fonts/UDEVGothic35LG-Bold.woff2","./vendor/fonts/UDEVGothic35LG-Regular.woff2","./vendor/fonts/UDEVGothicLG-Bold.woff2","./vendor/fonts/UDEVGothicLG-Regular.woff2","./vendor/highlight.min.js","./vendor/katex.min.css","./vendor/katex.min.js","./vendor/mermaid.min.js"];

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
