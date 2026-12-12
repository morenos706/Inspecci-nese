/**
 * Service worker — Sistema de Gestión de Amenazas - SST · Prebel
 *
 * - Pantallas de trabajo en campo (Plan Navidad y registro de novedades): primero la red;
 *   sin señal, la última copia guardada en el teléfono. Otra pantalla sin señal: /offline.
 * - Archivos de la aplicación (/_next/static, con huella en el nombre): primero la copia guardada.
 * - Íconos y marca: la copia guardada y se actualiza en segundo plano.
 * - Los datos (RSC, API) y los envíos (POST) no pasan por aquí: sin señal, la pantalla
 *   guarda el registro en la cola del teléfono (IndexedDB) y lo envía al volver la conexión.
 *
 * La lista de pantallas coincide con OFFLINE_PAGES en src/lib/offline.ts.
 */
const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const FALLBACK = "/offline";
const OFFLINE_PATHS = ["/christmas", "/christmas/new", "/christmas/handovers/new", "/incidents/new", FALLBACK];
const ASSET_RE = /\/_next\/static\/[^"'\\\s<>()]+/g;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const sameOrigin = (url) => url.origin === self.location.origin;
const isOfflinePage = (url) => OFFLINE_PATHS.includes(url.pathname);
const pageKey = (url) => url.pathname + url.search;

async function cachedPage(url) {
  const cache = await caches.open(PAGES);
  return (
    (await cache.match(pageKey(url), { ignoreVary: true })) ||
    (await cache.match(url.pathname, { ignoreVary: true, ignoreSearch: true })) ||
    (await cache.match(FALLBACK, { ignoreVary: true, ignoreSearch: true }))
  );
}

const offlineResponse = () =>
  new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión</title>' +
      '<body style="font-family:system-ui;padding:2rem;color:#1f2937"><h1>Sin conexión</h1><p>Esta pantalla no está guardada en el teléfono. ' +
      "Vuelve a intentarlo cuando tengas señal.</p></body>",
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

async function page(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected && isOfflinePage(url)) {
      const copy = response.clone();
      caches.open(PAGES).then((c) => c.put(pageKey(url), copy));
    }
    return response;
  } catch {
    return (await cachedPage(url)) || offlineResponse();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    caches.open(STATIC).then((c) => c.put(request, copy));
  }
  return response;
}

async function staleWhileRevalidate(request) {
  const cached = await caches.match(request, { ignoreVary: true });
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(STATIC).then((c) => c.put(request, copy));
      }
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || fresh;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!sameOrigin(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(page(request));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else if (/^\/(icons|brand)\//.test(url.pathname) || url.pathname === "/manifest.webmanifest" || url.pathname === "/icon.png") {
    event.respondWith(staleWhileRevalidate(request));
  }
});

/** Guarda las pantallas indicadas y todos los archivos que necesitan para abrirlas sin señal. */
async function precache(urls) {
  const pages = await caches.open(PAGES);
  const assets = await caches.open(STATIC);
  const keep = new Set();
  let complete = true;
  for (const u of urls) {
    const url = new URL(u, self.location.origin);
    try {
      const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok || response.redirected) {
        complete = false;
        continue;
      }
      const html = await response.clone().text();
      await pages.put(pageKey(url), response);
      for (const path of new Set(html.match(ASSET_RE) || [])) keep.add(path);
    } catch {
      complete = false;
    }
  }
  // Archivos de la aplicación y, dentro de las hojas de estilo, las fuentes.
  const queue = [...keep];
  while (queue.length) {
    const path = queue.shift();
    let response = await assets.match(path);
    if (!response) {
      try {
        response = await fetch(path);
        if (!response.ok) continue;
        await assets.put(path, response.clone());
      } catch {
        complete = false;
        continue;
      }
    }
    if (path.endsWith(".css")) {
      const css = await response.text();
      for (const m of css.matchAll(/url\((?:"|')?(\/_next\/static\/[^"')]+)/g)) {
        if (!keep.has(m[1])) {
          keep.add(m[1]);
          queue.push(m[1]);
        }
      }
    }
  }
  // Sin errores: se eliminan los archivos de versiones anteriores que ya nadie usa.
  if (complete && keep.size) {
    for (const request of await assets.keys()) {
      const path = new URL(request.url).pathname;
      if (path.startsWith("/_next/static/") && !keep.has(path)) await assets.delete(request);
    }
  }
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "precache" && Array.isArray(data.urls)) event.waitUntil(precache(data.urls));
  // Al cerrar sesión se borran las pantallas guardadas (la cola de registros se conserva).
  if (data.type === "clear") event.waitUntil(caches.delete(PAGES));
});
