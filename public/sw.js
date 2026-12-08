// Service worker: lets the app open offline and load faster on repeat visits.
const VERSION = "sa-v1";
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;
const TILES = `${VERSION}-tiles`;
const MAX_TILES = 400;

// On install, save the home page plus every script and stylesheet it uses, so the app opens offline.
async function precache() {
  const shell = await caches.open(SHELL);
  const res = await fetch("/", { cache: "reload" });
  const html = await res.clone().text();
  await shell.put("/", res);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || [])];
  const stat = await caches.open(STATIC);
  await Promise.all([...assets, "/icons/icon-192.png", "/manifest.webmanifest"].map((u) => stat.add(u).catch(() => {})));
}
self.addEventListener("install", (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function cacheFirst(req, name) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(name)).put(req, res.clone());
  return res;
}

async function networkFirst(req, name, fallbackUrl) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(name)).put(req, res.clone());
    return res;
  } catch {
    return (await caches.match(req)) || (fallbackUrl && (await caches.match(fallbackUrl))) || Response.error();
  }
}

async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok || res.type === "opaque") { c.put(req, res.clone()); trim(name, MAX_TILES); }
    return res;
  }).catch(() => hit);
  return hit || fresh;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") return e.respondWith(networkFirst(req, SHELL, "/"));
    if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/geo/") || url.pathname.startsWith("/icons/") || url.pathname === "/pdf.worker.min.mjs")
      return e.respondWith(cacheFirst(req, STATIC));
    if (url.pathname.startsWith("/api/news")) return e.respondWith(networkFirst(req, STATIC));
    return;
  }
  // Map tiles: show saved tiles straight away and refresh them in the background.
  if (/tile\.openstreetmap\.org|api\.maptiler\.com|basemaps\.cartocdn\.com/.test(url.hostname)) {
    return e.respondWith(staleWhileRevalidate(req, TILES));
  }
});
