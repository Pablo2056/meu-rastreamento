"use strict";
// Servidor do Pablo: recebe venda de todos os gateways — Cakto / Wiven /
// Lastlink / Hotmart (webhook),
// guarda a venda e avisa no celular dele com Web Push. Sem mensalidade
// em hospedagem gratuita (Render/Railway). Ver README.md.
const http = require("http");
const fs = require("fs");
const path = require("path");
const Notificacoes = require("./notificacoes.js");
let webpush = null;
try { webpush = require("web-push"); } catch { console.warn("web-push não instalado: rode npm install"); }

const PORT = process.env.PORT || 3000;
const ARQUIVO = path.join(__dirname, "dados.json");
const SEGREDO = process.env.WEBHOOK_SECRET || "";

let vapidPublica = process.env.VAPID_PUBLIC_KEY || "";
function configurarVapid() {
  if (!webpush) return;
  let privada = process.env.VAPID_PRIVATE_KEY || "";
  if (!vapidPublica || !privada) {
    const dados = lerDados();
    if (!dados.vapid) { dados.vapid = webpush.generateVAPIDKeys(); salvarDados(dados); }
    vapidPublica = dados.vapid.publicKey; privada = dados.vapid.privateKey;
  }
  webpush.setVapidDetails(process.env.VAPID_EMAIL || "mailto:atomic@exemplo.com", vapidPublica, privada);
}

function lerDados() {
  try { return JSON.parse(fs.readFileSync(ARQUIVO, "utf8")); }
  catch { return { vendas: [], assinaturas: [], configNotificacoes: null, avisosFeitos: {} }; }
}
function salvarDados(d) { fs.writeFileSync(ARQUIVO, JSON.stringify(d, null, 2)); }

// Procura um valor em qualquer canto do JSON que o gateway mandou.
function procurar(obj, nomes) {
  if (!obj || typeof obj !== "object") return undefined;
  for (const [chave, valor] of Object.entries(obj)) {
    if (nomes.includes(chave.toLowerCase()) && valor !== null && typeof valor !== "object") return valor;
  }
  for (const valor of Object.values(obj)) {
    if (valor && typeof valor === "object") {
      const achou = procurar(valor, nomes);
      if (achou !== undefined) return achou;
    }
  }
  return undefined;
}
function numero(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v.replace(/[^\d.,-]/g, "").replace(",", ".")) || 0;
  return 0;
}

// Transforma o aviso de cada gateway num formato único.
function normalizar(gateway, corpo) {
  const status = String(procurar(corpo, ["status", "event", "evento", "type", "payment_status"]) || "").toLowerCase();
  const aprovada = gateway === "hotmart" ? /purchase_approved|purchase_complete/.test(status) : (/aprov|paid|pago|approved|completed|confirm/.test(status) || status === "");
  const valorBruto = numero(procurar(corpo, ["amount", "value", "valor", "price", "total", "net_amount", "valor_liquido", "commission"]));
  // Alguns gateways mandam em centavos (ex.: 1790 = 17,90).
  const valor = valorBruto >= 1000 && Number.isInteger(valorBruto) ? valorBruto / 100 : valorBruto;
  const utm = (nome) => String(procurar(corpo, [nome]) || "");
  const hot = gateway === "hotmart" ? (corpo.data || {}) : {};
  return {
    gateway,
    aprovada,
    oferta: String(hot.product?.name || procurar(corpo, ["product_name", "product", "produto", "offer_name", "nome_produto", "title"]) || gateway),
    valor: numero((hot.commissions || []).find((c) => c.source === "PRODUCER")?.value) || numero(hot.purchase?.price?.value) || valor,
    moeda: String((hot.commissions || []).find((c) => c.source === "PRODUCER")?.currency_value || hot.purchase?.price?.currency_value || procurar(corpo, ["currency", "moeda"]) || (gateway === "cakto" ? "EUR" : "BRL")),
    utm_source: utm("utm_source"),
    utm_medium: utm("utm_medium"),
    utm_campaign: utm("utm_campaign"),
    utm_content: utm("utm_content"),
    data: new Date().toISOString(),
    transacao: String(hot.purchase?.transaction || procurar(corpo, ["transaction","id_transacao","order_id"]) || ""),
    bruto: corpo
  };
}

// Manda uma notificação (já personalizada) para todos os celulares guardados.
async function enviarPush(mensagem) {
  if (!webpush || !vapidPublica) return false;
  const dados = lerDados();
  const texto = JSON.stringify({ titulo: mensagem.titulo, texto: mensagem.texto, tipo: mensagem.tipo, url: "./index.html" });
  const vivas = [];
  for (const assinatura of dados.assinaturas) {
    try { await webpush.sendNotification(assinatura, texto); vivas.push(assinatura); }
    catch (e) { if (e.statusCode !== 404 && e.statusCode !== 410) vivas.push(assinatura); }
  }
  dados.assinaturas = vivas;
  salvarDados(dados);
  return true;
}

function configNotificacoes() {
  return Notificacoes.comPadrao(lerDados().configNotificacoes);
}
// Data de hoje no fuso do Pablo (o servidor gratuito roda em UTC).
function hojeLocal() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.FUSO || "America/Fortaleza" }).format(new Date());
}
function statsHoje() {
  const hoje = hojeLocal();
  const doDia = lerDados().vendas.filter((v) => v.aprovada &&
    new Intl.DateTimeFormat("en-CA", { timeZone: process.env.FUSO || "America/Fortaleza" }).format(new Date(v.data)) === hoje);
  return {
    vendas: doDia.length,
    faturamento: doDia.reduce((soma, v) => soma + Number(v.valor || 0), 0),
    moeda: doDia[0] ? doDia[0].moeda : "BRL",
    gasto: null // gasto Meta ainda não entra no servidor
  };
}

async function avisarCelular(venda) {
  const cfg = configNotificacoes();
  if (!cfg.venda) return;
  const stats = statsHoje(); // já contando esta venda (foi salva antes)
  const mensagem = Notificacoes.mensagemVenda(
    { oferta: venda.oferta, valor: venda.valor, moeda: venda.moeda,
      conteudo: venda.utm_content, campanha: venda.utm_campaign },
    { vendasHoje: stats.vendas, faturamentoHoje: stats.faturamento }, cfg);
  await enviarPush(mensagem);
}

// Resumos por horário + aviso sem venda, com o app fechado.
// Só roda com o servidor PUBLICADO e acordado; no plano gratuito ele pode
// dormir sem uso e o resumo atrasa até a próxima visita/webhook acordar.
// (Para garantia total, um cron externo gratuito pode chamar GET / a cada
// poucos minutos só para manter o servidor acordado.)
async function verificarHorarios() {
  const cfg = configNotificacoes();
  const dados = lerDados();
  dados.avisosFeitos = dados.avisosFeitos || {};
  const agora = new Date();
  const hhmm = new Intl.DateTimeFormat("pt-BR", {
    timeZone: process.env.FUSO || "America/Fortaleza", hour: "2-digit", minute: "2-digit", hour12: false
  }).format(agora);
  const hoje = hojeLocal();
  const jaFez = (tipo) => dados.avisosFeitos[tipo] === hoje;
  const marcar = (tipo) => { const d = lerDados(); d.avisosFeitos = d.avisosFeitos || {}; d.avisosFeitos[tipo] = hoje; salvarDados(d); };

  if (cfg.resumoMeioDia && hhmm >= cfg.horaMeioDia && !jaFez("resumo-meio-dia")) {
    if (await enviarPush(Notificacoes.mensagemResumo("meio-dia", statsHoje(), cfg))) marcar("resumo-meio-dia");
  }
  if (cfg.resumoFimDia && hhmm >= cfg.horaFimDia && !jaFez("resumo-fim-dia")) {
    if (await enviarPush(Notificacoes.mensagemResumo("fim-dia", statsHoje(), cfg))) marcar("resumo-fim-dia");
  }
  if (cfg.semVenda && !jaFez("sem-venda")) {
    const aprovadas = dados.vendas.filter((v) => v.aprovada);
    const ultima = aprovadas.length ? new Date(aprovadas[aprovadas.length - 1].data) : null;
    if (ultima && (agora - ultima) / 36e5 >= cfg.horasSemVenda) {
      const hora = new Intl.DateTimeFormat("pt-BR", {
        timeZone: process.env.FUSO || "America/Fortaleza", hour: "2-digit", minute: "2-digit"
      }).format(ultima);
      if (await enviarPush(Notificacoes.mensagemSemVenda(cfg.horasSemVenda, hora))) marcar("sem-venda");
    }
  }
}
setInterval(() => { verificarHorarios().catch(() => {}); }, 60 * 1000);

function responder(res, codigo, obj) {
  res.writeHead(codigo, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  });
  res.end(JSON.stringify(obj));
}
function lerCorpo(req) {
  return new Promise((resolve) => {
    let texto = "";
    req.on("data", (p) => { texto += p; if (texto.length > 1e6) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(texto || "{}")); } catch { resolve({}); } });
  });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "OPTIONS") return responder(res, 204, {});

  if (url.pathname === "/" && req.method === "GET") {
    return responder(res, 200, { ok: true, servico: "Atomic", vendas: lerDados().vendas.length });
  }
  if (url.pathname === "/vapid-publica" && req.method === "GET") {
    return responder(res, 200, { chavePublica: vapidPublica || null });
  }
  if (url.pathname === "/vendas" && req.method === "GET") {
    return responder(res, 200, { vendas: lerDados().vendas.slice(-100) });
  }
  if (url.pathname === "/push/assinar" && req.method === "POST") {
    const assinatura = await lerCorpo(req);
    if (!assinatura || !assinatura.endpoint) return responder(res, 400, { erro: "assinatura inválida" });
    const dados = lerDados();
    if (!dados.assinaturas.some((a) => a.endpoint === assinatura.endpoint)) dados.assinaturas.push(assinatura);
    salvarDados(dados);
    return responder(res, 200, { ok: true, mensagem: "Celular guardado. Venda nova vai avisar aqui." });
  }

  if (url.pathname === "/config-notificacoes" && req.method === "POST") {
    const corpo = await lerCorpo(req);
    const dados = lerDados();
    dados.configNotificacoes = Notificacoes.comPadrao(corpo);
    salvarDados(dados);
    return responder(res, 200, { ok: true, mensagem: "Preferências de notificação salvas no servidor." });
  }
  if (url.pathname === "/config-notificacoes" && req.method === "GET") {
    return responder(res, 200, { config: configNotificacoes() });
  }


  if (url.pathname === "/meta/trocar-token" && req.method === "POST") {
    // Troca token curto do Meta (1-2h) por token longo (~60 dias).
    // Segredo do app fica só na variável de ambiente do servidor.
    const corpo = await lerCorpo(req).catch(() => ({}));
    const curto = String(corpo.token || "");
    const appId = process.env.META_APP_ID || "1226951763018543";
    const segredo = process.env.META_APP_SECRET || "";
    if (!curto) return responder(res, 400, { erro: "sem token" });
    if (!segredo) return responder(res, 503, { erro: "servidor sem segredo do app" });
    try {
      const u = "https://graph.facebook.com/v21.0/oauth/access_token?" + new URLSearchParams({
        grant_type: "fb_exchange_token", client_id: appId, client_secret: segredo, fb_exchange_token: curto });
      const r = await fetch(u); const j = await r.json();
      if (!r.ok || !j.access_token) return responder(res, 502, { erro: "Meta recusou a troca" });
      return responder(res, 200, { token: j.access_token, expiraEmSeg: j.expires_in || 0 });
    } catch { return responder(res, 502, { erro: "falha ao falar com o Meta" }); }
  }
  const casamento = url.pathname.match(/^\/webhook\/(cakto|wiven|lastlink|hotmart)$/);
  if (casamento && req.method === "POST") {
    if (SEGREDO && req.headers["x-webhook-secret"] !== SEGREDO && url.searchParams.get("segredo") !== SEGREDO) {
      return responder(res, 401, { erro: "chave secreta errada" });
    }
    const corpo = await lerCorpo(req);
    const venda = normalizar(casamento[1], corpo);
    const dados = lerDados();
    if (venda.transacao && dados.vendas.some((v) => v.transacao === venda.transacao && v.aprovada === venda.aprovada)) {
      return responder(res, 200, { ok: true, duplicada: true });
    }
    dados.vendas.push(venda);
    salvarDados(dados);
    if (venda.aprovada) await avisarCelular(venda);
    return responder(res, 200, { ok: true, aprovada: venda.aprovada });
  }

  return responder(res, 404, { erro: "não encontrado" });
});

configurarVapid();
servidor.listen(PORT, () => console.log("Servidor do Pablo rodando na porta " + PORT));
