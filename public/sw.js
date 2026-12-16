// DuoEstudo — service worker anti-versão-antiga (2026.12.16.2).
// Navegação e arquivos de controle são network-first sem cache HTTP: o ícone
// da tela inicial sempre busca o index novo. Só os assets com hash do Vite
// (imutáveis) usam cache. Ao ativar, apaga caches de versões anteriores e
// assume as abas abertas na hora (skipWaiting + clients.claim), o que faz a
// página recarregar já na versão nova. Nada aqui toca localStorage/Supabase.
const VERSION = "2026.12.16.2";
const CACHE = "duoestudo-" + VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase/CDN: rede direto

  const isNavigation = request.mode === "navigate";
  const isControlFile = ["/", "/index.html", "/manifest.json", "/sw.js"].includes(url.pathname);
  if (isNavigation || isControlFile) {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request, { cache: "no-store" });
        } catch {
          const cache = await caches.open(CACHE);
          return (await cache.match("/index.html")) || Response.error();
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) void cache.put(request, response.clone());
        return response;
      })(),
    );
  }
});
