// Service worker do Atomic, app de rastreamento do Pablo.
// 1) Cache do app para abrir offline / instalável.
// 2) Web Push: recebe a notificação de venda enviada pelo servidor (quando existir)
//    e mostra no celular mesmo com o app fechado.

const CACHE = "atomic-v25-modo-bloqueio";
const ARQUIVOS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./notificacoes.js",
  "./som.js",
  "./painel.js",
  "./bloqueio.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // Arquivos do próprio Atomic: rede primeiro, para uma versão antiga em cache
  // nunca prender o celular num botão/fluxo já corrigido. Sem rede, usa o cache.
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request)
        .then((resposta) => {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put(e.request, copia)).catch(() => {});
          return resposta;
        })
        .catch(() => caches.match(e.request).then((cache) => cache || caches.match("./index.html")))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cache) => cache || fetch(e.request).catch(() => caches.match("./index.html")))
  );
});

// --- Web Push (notificação de venda real) ---
// O servidor envia um JSON assim: { "titulo": "💰 Venda nova!", "texto": "💵 € 17,90\n🛍️ Acervo do Marceneiro", "url": "./index.html" }
self.addEventListener("push", (e) => {
  let dados = { titulo: "💰 Venda nova!", texto: "Você fez uma venda.", url: "./index.html" };
  try { if (e.data) dados = { ...dados, ...e.data.json() }; } catch (_) {
    try { dados.texto = e.data.text(); } catch (_) {}
  }
  if (!dados.texto && dados.corpo) dados.texto = dados.corpo;
  e.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.texto,
      icon: "icons/icon-192.png",
      badge: "icons/icon-192.png",
      vibrate: [200, 100, 200],
      tag: dados.tipo || "venda",
      data: { url: dados.url || "./index.html" }
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  const dados = e.notification.data || {};
  const url = dados.url || "./index.html";
  // Notificação fixa do Modo Bloqueio não fecha ao tocar: ela é o "widget".
  if (dados.tipo !== "bloqueio") e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (janelas) => {
      for (const janela of janelas) {
        if (dados.tipo === "bloqueio") janela.postMessage({ tipo: "abrir-bloqueio" });
        if ("focus" in janela) return janela.focus();
      }
      return clients.openWindow(url);
    })
  );
});

// Se a assinatura push expirar/trocar, avisa a página para assinar de novo.
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    clients.matchAll({ type: "window" }).then((janelas) =>
      janelas.forEach((j) => j.postMessage({ tipo: "push-expirou" })))
  );
});
