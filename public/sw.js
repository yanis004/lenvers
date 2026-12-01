// Service worker de L’envers : rend le site installable et lisible sans réseau.
// — Pages : réseau d'abord (toujours l'actu la plus fraîche), copie en cache si hors ligne.
// — Styles, scripts, images, polices : cache d'abord, rafraîchi en arrière-plan.
// — API, administration, connexion, flux audio : jamais mis en cache.
const VERSION = "lenvers-v14";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const OFFLINE_URL = "/legacy/hors-ligne.html";

const PRECACHE = [
    OFFLINE_URL,
    "/legacy/index.html",
    "/legacy/style.css",
    "/legacy/theme.js",
    "/legacy/data.js",
    "/legacy/lectures.js",
    "/legacy/site.js",
    "/legacy/images/favicon.png",
    "/legacy/images/logo.png",
    "/legacy/images/icons/icon-192.png"
];

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(PAGES).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

function neverCache(url) {
    return url.pathname.startsWith("/api/")
        || url.pathname.startsWith("/admin")
        || url.pathname.startsWith("/auth/")
        || url.pathname.startsWith("/reader-access")
        || url.pathname.includes("admin")
        || url.pathname.startsWith("/_next/");
}

async function trimCache(name, max) {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)));
}

async function networkFirstPage(request, { offlinePage = true } = {}) {
    const cache = await caches.open(PAGES);
    try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
            cache.put(request, response.clone());
            trimCache(PAGES, 40);
        }
        return response;
    } catch {
        return (await cache.match(request, { ignoreVary: true }))
            || (offlinePage ? (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) || cache.match(OFFLINE_URL) : Response.error());
    }
}

async function staleWhileRevalidate(request) {
    const cache = await caches.open(ASSETS);
    const cached = await cache.match(request, { ignoreVary: true });
    // Les réponses « opaques » (images d'autres sites sans CORS) ne sont pas gardées :
    // le navigateur compte chacune pour plusieurs Mo de quota.
    const network = fetch(request).then((response) => {
        if (response.ok && response.type !== "opaque") {
            cache.put(request, response.clone());
            trimCache(ASSETS, 160);
        }
        return response;
    }).catch(() => cached);
    return cached || network;
}

self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (request.method !== "GET") return;
    const url = new URL(request.url);

    // Flux audio (radio, podcasts) et lectures partielles : laissés au navigateur.
    if (request.headers.has("range") || request.destination === "audio" || request.destination === "video") return;

    if (url.origin === self.location.origin) {
        // La liste des articles : réseau d'abord, dernière copie si hors ligne
        // (sinon le site afficherait son contenu de démonstration).
        if (url.pathname === "/api/site-data") {
            event.respondWith(networkFirstPage(request, { offlinePage: false }));
            return;
        }
        if (neverCache(url)) return;
        if (request.mode === "navigate" || request.destination === "document") {
            event.respondWith(networkFirstPage(request));
            return;
        }
        if (["style", "script", "image", "font", "manifest"].includes(request.destination)) {
            // Styles et scripts : réseau d'abord pour ne jamais garder une ancienne version après une mise à jour.
            if (request.destination === "style" || request.destination === "script") {
                event.respondWith(fetch(request).then((response) => {
                    if (response.ok) {
                        // Copie faite tout de suite : plus tard, la page aura déjà lu la réponse.
                        const copy = response.clone();
                        caches.open(ASSETS).then((cache) => cache.put(request, copy));
                    }
                    return response;
                }).catch(async () => (await caches.match(request, { ignoreVary: true })) || Response.error()));
                return;
            }
            event.respondWith(staleWhileRevalidate(request));
        }
        return;
    }

    // Polices Google et photos d'articles : cache d'abord, pour un affichage rapide et hors ligne.
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com"
        || (request.destination === "image" && url.protocol === "https:")) {
        event.respondWith(staleWhileRevalidate(request));
    }
});

// ── Notifications push : alerte envoyée depuis l'administration ──
self.addEventListener("push", (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { title: "L’envers", body: event.data ? event.data.text() : "" };
    }
    const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/legacy/index.html";
    event.waitUntil(self.registration.showNotification(data.title || "L’envers", {
        body: data.body || "",
        icon: "/legacy/images/icons/icon-192.png",
        badge: "/legacy/images/icons/icon-192.png",
        image: data.image || undefined,
        tag: data.tag || undefined,
        lang: "fr",
        data: { url }
    }));
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || "/legacy/index.html", self.location.origin).href;
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const same = windows.find((client) => client.url === target);
        if (same) return same.focus();
        const any = windows.find((client) => new URL(client.url).origin === self.location.origin);
        if (any && "navigate" in any) {
            await any.focus();
            return any.navigate(target);
        }
        return self.clients.openWindow(target);
    })());
});
