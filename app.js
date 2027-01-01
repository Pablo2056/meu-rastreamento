"use strict";
// Atomic — app de rastreamento do Pablo (localStorage).
// Sem número inventado: começa vazio ("não verificado"); exemplos são marcados como EXEMPLO.

const CHAVE = "rastreamento-pablo-v1";
const $ = (s) => document.querySelector(s);

function ler() {
  try { return JSON.parse(localStorage.getItem(CHAVE)) || { vendas: [], gastos: [], exemplo: false }; }
  catch { return { vendas: [], gastos: [], exemplo: false }; }
}
function salvar(d) { localStorage.setItem(CHAVE, JSON.stringify(d)); }
const moeda = (v, m) => (m || "R$") + " " + Number(v || 0).toFixed(2).replace(".", ",");
const hoje = () => new Date().toISOString().slice(0, 10);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- navegação ----------
function irPara(tela) {
  document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("ativo", x.dataset.tela === tela));
  document.querySelectorAll(".tela").forEach((t) => t.classList.toggle("ativa", t.id === "tela-" + tela));
  window.scrollTo({ top: 0 });
}
document.querySelectorAll("nav button[data-tela]").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.tela)));
// Abre Ajustes já na seção certa (seção fechada não aparece só com scroll).
function abrirSecaoAjustes(id) {
  irPara("ajustes");
  const secao = document.getElementById(id);
  if (secao) { secao.open = true; setTimeout(() => secao.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }
}
window.abrirSecaoAjustes = abrirSecaoAjustes;
$("#btn-horarios-ajustes").addEventListener("click", () => abrirSecaoAjustes("config-notificacoes"));
$("#btn-resumo-webhooks")?.addEventListener("click", () => abrirSecaoAjustes("config-webhooks"));
$("#btn-ofertas-webhooks")?.addEventListener("click", () => abrirSecaoAjustes("config-webhooks"));
$("#seletor-oferta").addEventListener("change", render);
$("#btn-ocultar-ticket").addEventListener("click", (e) => {
  const corpo = $("#ticket-corpo");
  corpo.hidden = !corpo.hidden;
  e.target.textContent = corpo.hidden ? "Mostrar" : "Ocultar";
});

// ---------- render ----------
const GATEWAYS = { "Acervo do Marceneiro": "Cakto", "PsicoMapa": "Wiven", "Refrigeração na Prática": "Lastlink", "Outra": "gateway não definido" };
const pct = (v) => v == null || !isFinite(v) ? "—" : v.toFixed(1).replace(".", ",") + "%";
const vezes = (v) => v == null || !isFinite(v) ? "—" : v.toFixed(2).replace(".", ",") + "x";

function render() {
  const d = ler();
  $("#aviso-exemplo").hidden = !d.exemplo;
  const sel = $("#seletor-oferta").value;
  const todas = sel === "__todas";
  const vendas = todas ? d.vendas : d.vendas.filter((v) => v.oferta === sel);
  // Gasto da oferta: campanhas que aparecem nas vendas dela (ou tudo, em "Todas").
  const campanhas = new Set(vendas.map((v) => v.campanha).filter(Boolean));
  const gastos = todas ? d.gastos : d.gastos.filter((g) => campanhas.has(g.campanha));
  const faturamento = vendas.reduce((s, v) => s + Number(v.valor || 0), 0);
  const gasto = gastos.reduce((s, g) => s + Number(g.valor || 0), 0);
  const lucro = faturamento - gasto;
  const tem = vendas.length > 0;
  const moedaSel = vendas[0]?.moeda || (sel === "Acervo do Marceneiro" ? "€" : "R$");
  const vendasHoje = vendas.filter((v) => (v.data || "").slice(0, 10) === hoje()).length;

  $("#topo-oferta-info").textContent =
    `${vendas.length} venda(s) · ${tem ? moeda(faturamento, moedaSel) : "—"} · ${todas ? "todos os gateways" : GATEWAYS[sel] || ""}`;

  $("#m-lucro-moeda").textContent = moedaSel;
  $("#m-lucro").textContent = tem || gastos.length
    ? Math.abs(lucro).toFixed(2).replace(".", ",") : "—";
  if (tem && lucro < 0) $("#m-lucro").textContent = "-" + $("#m-lucro").textContent;
  $("#m-margem").textContent = tem && faturamento > 0 ? pct(lucro / faturamento * 100) : "—";
  $("#m-roas").textContent = gasto > 0 ? vezes(faturamento / gasto) : "—";
  $("#m-roi").textContent = gasto > 0 ? pct(lucro / gasto * 100) : "—";
  $("#m-faturamento").textContent = tem ? moeda(faturamento, moedaSel) : "—";
  $("#m-faturamento-nota").textContent = tem
    ? (d.exemplo ? "EXEMPLO — não é real" : "soma das vendas registradas") : "não verificado";
  desenharGrafico(vendas, moedaSel);

  $("#t-lucro").textContent = tem || gastos.length
    ? (lucro >= 0 ? "+" : "-") + moeda(Math.abs(lucro), moedaSel) : "—";
  $("#t-receita").textContent = tem ? moeda(faturamento, moedaSel) : "—";
  $("#t-investimento").textContent = gastos.length ? moeda(gasto, moedaSel) : "—";
  $("#t-roi").textContent = gasto > 0 ? vezes(faturamento / gasto) : "—";
  $("#t-cpa").textContent = tem && gasto > 0 ? moeda(gasto / vendas.length, moedaSel) : "—";
  $("#t-vendas").textContent = tem ? vendas.length : "—";
  $("#t-ticket").textContent = tem ? moeda(faturamento / vendas.length, moedaSel) : "—";
  $("#m-vendas-hoje").textContent = tem ? vendasHoje : "—";
  $("#m-vendas-nota").textContent = tem ? "vendas registradas hoje" : "não verificado";
  $("#m-total-vendas").textContent = tem ? vendas.length : "—";

  const ultimas = [...vendas].slice(-8).reverse();
  $("#lista-ultimas").innerHTML = ultimas.map((v) =>
    `<li><div class="linha"><strong>${esc(v.oferta)}</strong><strong>${moeda(v.valor, v.moeda)}</strong></div>
     <small>${esc(v.campanha || "sem campanha")} · ${esc(v.conteudo || "sem anúncio")} · ${new Date(v.data).toLocaleString("pt-BR")}${v.exemplo ? " · EXEMPLO" : ""}</small></li>`).join("");
  $("#vazio-resumo").hidden = tem;

  agrupar("#lista-ofertas", "#vazio-ofertas", d.vendas, (v) => v.oferta);
  renderHorarios();
  if (window.AtomicPainel) AtomicPainel.render(d);
}

// Gráfico de faturamento por hora (hoje), linha roxa neon; toque mostra a hora.
let horasGrafico = [];
function desenharGrafico(vendas, moedaSel) {
  const svg = $("#grafico-hora");
  const porHora = Array.from({ length: 24 }, () => ({ valor: 0, qtd: 0 }));
  for (const v of vendas) {
    const dt = new Date(v.data);
    if (isNaN(dt) || dt.toISOString().slice(0, 10) !== hoje()) continue;
    porHora[dt.getHours()].valor += Number(v.valor || 0);
    porHora[dt.getHours()].qtd++;
  }
  horasGrafico = porHora.map((h, i) => ({ ...h, hora: i, moeda: moedaSel }));
  const max = Math.max(...porHora.map((h) => h.valor), 0);
  const W = 340, H = 120, base = 104, topo = 14;
  const x = (i) => 8 + i * (W - 16) / 23;
  const y = (v) => max > 0 ? base - (v / max) * (base - topo) : base;
  let caminho = `M ${x(0)} ${y(porHora[0].valor)}`;
  for (let i = 1; i < 24; i++) {
    const xm = (x(i - 1) + x(i)) / 2;
    caminho += ` C ${xm} ${y(porHora[i - 1].valor)}, ${xm} ${y(porHora[i].valor)}, ${x(i)} ${y(porHora[i].valor)}`;
  }
  const agora = new Date().getHours();
  svg.innerHTML =
    `<defs><filter id="brilho" x="-20%" y="-40%" width="140%" height="180%">
       <feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
     </filter></defs>
     <line x1="4" y1="${base}" x2="${W - 4}" y2="${base}" stroke="rgba(56,189,248,.55)" stroke-width="2"/>
     <path d="${caminho}" fill="none" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round" filter="url(#brilho)"/>
     <circle cx="${x(agora)}" cy="${y(porHora[agora].valor)}" r="6" fill="#fff" stroke="#38bdf8" stroke-width="3.5" filter="url(#brilho)"/>`;
}
$("#grafico-hora").addEventListener("click", (e) => {
  const svg = $("#grafico-hora"), tip = $("#grafico-tip");
  const r = svg.getBoundingClientRect();
  const i = Math.max(0, Math.min(23, Math.round((e.clientX - r.left) / r.width * 23)));
  const h = horasGrafico[i] || { valor: 0, qtd: 0, hora: i, moeda: "R$" };
  tip.innerHTML = `${h.hora}h–${h.hora + 1}h<strong>${moeda(h.valor, h.moeda)}</strong>${h.qtd} venda(s)`;
  tip.style.left = Math.max(14, Math.min(86, i / 23 * 100)) + "%";
  tip.hidden = false;
});

function renderHorarios() {
  if (!window.NotificacoesPablo) return;
  let c; try { c = configNotificacoes(); } catch { return; } // config ainda carregando
  $("#h-meio-dia").textContent = c.resumoMeioDia ? `Ligado · todo dia às ${c.horaMeioDia}` : "Desligado";
  $("#h-fim-dia").textContent = c.resumoFimDia ? `Ligado · todo dia às ${c.horaFimDia}` : "Desligado";
  $("#h-sem-venda").textContent = c.semVenda ? `Ligado · avisa após ${c.horasSemVenda}h sem vender` : "Desligado";
  $("#h-meta").textContent = c.metaVendas > 0 ? `${c.metaVendas} venda(s) por dia` : "Sem meta definida";
}

function agrupar(listaSel, vazioSel, vendas, chaveFn, extraFn) {
  const mapa = new Map();
  for (const v of vendas) {
    const k = chaveFn(v);
    const atual = mapa.get(k) || { qtd: 0, total: 0, moeda: v.moeda };
    atual.qtd++; atual.total += Number(v.valor || 0);
    mapa.set(k, atual);
  }
  $(listaSel).innerHTML = [...mapa.entries()].map(([k, a]) =>
    `<li><div class="linha"><strong>${esc(k)}</strong><strong>${moeda(a.total, a.moeda)}</strong></div>
     <small>${a.qtd} venda(s)${extraFn ? esc(extraFn(k)) : ""}</small></li>`).join("");
  $(vazioSel).hidden = mapa.size > 0;
}

// ---------- apagar dados ----------
const apagar = () => { localStorage.removeItem(CHAVE); render(); };
// "Apagar exemplos" apaga SÓ o que é exemplo — venda real fica.
$("#btn-limpar-exemplo").addEventListener("click", () => {
  const d = ler();
  d.vendas = (d.vendas || []).filter((v) => !v.exemplo);
  d.gastos = (d.gastos || []).filter((g) => !g.exemplo);
  d.exemplo = false; salvar(d); render();
});
$("#btn-apagar").addEventListener("click", () => {
  if (!confirm("Apagar TODOS os dados deste celular? Vendas, campanhas salvas, token do Meta Ads e configurações somem.")) return;
  localStorage.removeItem(CHAVE);
  localStorage.removeItem("rastreamento-pablo-config-v1");
  localStorage.removeItem("rastreamento-pablo-avisos-v1");
  carregarConfig(); renderFbPerfis(); preencherFormSom(); preencherFormNotificacoes(); render();
  alert("Dados apagados ✔ O Atomic voltou ao zero.");
});

// ---------- notificações ----------
async function notificarLocal(titulo, texto, tipo) {
  // Som personalizado toca na hora, com o app aberto (venda e testes).
  if (!tipo || /venda|boa|grande|primeira|meta|teste/.test(tipo)) tocarSomVenda();
  if (!("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker?.ready.catch(() => null);
  const opcoes = { body: texto, icon: "icons/icon-192.png", badge: "icons/icon-192.png",
                   vibrate: [200, 100, 200], tag: tipo || "venda", renotify: true };
  if (reg) { await reg.showNotification(titulo, opcoes); }
  else new Notification(titulo, opcoes);
  return true;
}

// ---------- som da venda (WebAudio, sem arquivo) ----------
function configSom() {
  return { ligado: true, tipo: "caixa", volume: 80, ...(lerConfig().som || {}) };
}
function tocarSomVenda() {
  const c = configSom();
  if (c.ligado && window.SomPablo) SomPablo.tocar(c.tipo, c.volume / 100);
}
function preencherFormSom() {
  const c = configSom();
  $("#som-ligado").checked = !!c.ligado;
  $("#som-tipo").value = c.tipo;
  $("#som-volume").value = c.volume;
  $("#som-volume-valor").textContent = "· " + c.volume + "%";
}
function salvarSomAtual() {
  const c = lerConfig();
  c.som = { ligado: $("#som-ligado").checked, tipo: $("#som-tipo").value, volume: Number($("#som-volume").value) };
  salvarConfig(c);
}
$("#som-volume").addEventListener("input", (e) => {
  $("#som-volume-valor").textContent = "· " + e.target.value + "%";
});
$("#som-volume").addEventListener("change", salvarSomAtual);
$("#som-ligado").addEventListener("change", salvarSomAtual);
$("#som-tipo").addEventListener("change", (e) => {
  salvarSomAtual();
  if (window.SomPablo) SomPablo.tocar(e.target.value, Number($("#som-volume").value) / 100);
});
$("#btn-testar-som").addEventListener("click", () => {
  if (window.SomPablo) SomPablo.tocar($("#som-tipo").value, Number($("#som-volume").value) / 100);
});
$("#form-som").addEventListener("submit", (e) => {
  e.preventDefault();
  const c = lerConfig();
  c.som = { ligado: $("#som-ligado").checked, tipo: $("#som-tipo").value,
            volume: Number($("#som-volume").value) };
  salvarConfig(c);
  $("#msg-som").textContent = "Som salvo ✔" + (c.som.ligado ? " Toca quando cair venda." : " Fica desligado.");
  if (c.som.ligado) tocarSomVenda();
});
function estadoNotificacao() {
  const el = $("#estado-notificacao");
  if (!("Notification" in window)) { el.textContent = "Este navegador não suporta notificações."; return; }
  el.textContent = { granted: "✅ Notificações permitidas neste celular.",
                     denied: "⛔ Notificações bloqueadas. Libere nas configurações do navegador/app.",
                     default: "🔔 Notificações ainda não permitidas. Toque no botão abaixo." }[Notification.permission];
}
$("#btn-permissao").addEventListener("click", async () => {
  if ("Notification" in window) await Notification.requestPermission();
  estadoNotificacao();
});
$("#btn-teste-notificacao").addEventListener("click", async () => {
  if (!("Notification" in window)) { estadoNotificacao(); alert("Este navegador não suporta notificações."); return; }
  if (Notification.permission !== "granted") await Notification.requestPermission();
  estadoNotificacao();
  const ok = await notificarLocal("💰 Venda nova! (teste)",
    "💵 € 17,90\n🛍️ Acervo do Marceneiro\n📣 Anúncio ct1 · acervo-pt-01\nÉ só um teste.", "teste");
  if (!ok) alert("Permita as notificações primeiro.");
});

// Web Push real: precisa da chave pública VAPID do servidor (ver README).
$("#btn-push").addEventListener("click", async () => {
  const msg = $("#msg-push");
  const chave = $("#vapid").value.trim();
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) { msg.textContent = "Este navegador não suporta aviso com o app fechado. Instala o Atomic na tela inicial e tenta de novo."; return; }
  if (!chave) { msg.textContent = "Falta a chave pública VAPID do servidor. Sem servidor de push, só funciona a notificação local de teste."; return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ParaUint8(chave)
    });
    const c = lerConfig(); c.vapid = chave; salvarConfig(c);
    const servidor = (c.servidor || "").replace(/\/+$/, "");
    if (servidor) {
      const r = await fetch(servidor + "/push/assinar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
      msg.textContent = r.ok ? "✅ Aviso de venda ligado! Quando vender, toca neste celular mesmo com o app fechado."
                             : "Assinatura criada, mas o servidor não aceitou (erro " + r.status + "). Confere a URL do servidor.";
    } else {
      msg.textContent = "Assinatura criada. Falta preencher a URL do seu servidor nos Webhooks aqui embaixo e tocar de novo para o servidor guardar seu celular.";
    }
  } catch (err) { msg.textContent = "Não deu para assinar: " + err.message; }
});
function urlBase64ParaUint8(base64) {
  const pad = "=".repeat((4 - base64.length % 4) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data?.tipo === "push-expirou") $("#msg-push").textContent = "A assinatura push expirou — toque em Assinar de novo.";
});

// ---------- instalar (PWA) ----------
let promptInstalar = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); promptInstalar = e; $("#btn-instalar").hidden = false;
});
async function instalarAtomic() {
  if (!promptInstalar) { alert("Pra instalar: toca nos três pontinhos do navegador → Adicionar à tela inicial. Aí o Atomic vira um app no seu celular."); return; }
  promptInstalar.prompt(); await promptInstalar.userChoice;
  promptInstalar = null; $("#btn-instalar").hidden = true;
}
$("#btn-instalar").addEventListener("click", instalarAtomic);
$("#btn-instalar-ajustes")?.addEventListener("click", instalarAtomic);

// ---------- service worker ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

estadoNotificacao();
render();

// ---------- configurações (ficam só neste celular) ----------
const CHAVE_CONFIG = "rastreamento-pablo-config-v1";
function lerConfig() {
  try { return JSON.parse(localStorage.getItem(CHAVE_CONFIG)) || {}; } catch { return {}; }
}
function salvarConfig(c) { localStorage.setItem(CHAVE_CONFIG, JSON.stringify(c)); }

// Facebook / Meta Ads
// ID do app da Meta do Pablo, já embutido: o botão abre a permissão direto,
// sem ele precisar colar nada. O campo nos Ajustes continua editável.
const FB_APP_ID_PADRAO = "1226951763018543";
function fbAppIdValido(v) {
  const id = String(v ?? "").trim().replace(/\D/g, "");
  return /^\d{10,20}$/.test(id) ? id : "";
}
function fbAppIdSeguro(...candidatos) {
  for (const candidato of candidatos) {
    const id = fbAppIdValido(candidato);
    if (id) return id;
  }
  return FB_APP_ID_PADRAO;
}
function fbContaNormalizada(v) {
  const limpo = String(v || "").trim().replace(/^act_/i, "").replace(/\D/g, "");
  return limpo ? "act_" + limpo : "";
}
function carregarConfig() {
  const c = lerConfig();
  $("#fb-conta").value = c.fbConta || "";
  $("#fb-token").value = c.fbToken || "";
  // Um valor vazio/inválido salvo numa versão antiga nunca pode travar a conexão:
  // corrige na abertura e volta sempre para o ID padrão embutido.
  c.fbAppId = fbAppIdSeguro(c.fbAppId);
  salvarConfig(c);
  $("#fb-app-id").value = c.fbAppId;
  $("#fb-redirect-uri").value = fbRedirectUri();
  $("#vapid").value = c.vapid || "";
  document.querySelectorAll(".gateway").forEach((g) => {
    const gw = g.dataset.gateway, dados = (c.webhooks || {})[gw] || {};
    g.querySelector(".wh-servidor").value = dados.servidor || c.servidor || "https://atomic-servidor.onrender.com";
    g.querySelector(".wh-segredo").value = dados.segredo || "";
    atualizarUrlWebhook(g);
  });
}
const fbEsc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const FB_STATUS = { 1: "Ativa", 2: "Desativada", 3: "Pagamento pendente", 7: "Em análise", 8: "Aguardando pagamento", 9: "Período de tolerância", 100: "Fechando", 101: "Fechada" };
function fbErroTokenVencido(j, m) {
  const codigo = Number(j?.error?.code || 0);
  return codigo === 190 || /error validating access token|session has expired|token.*(expired|invalid)|expired.*token/i.test(String(m || ""));
}
async function fbFetch(url) {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const m = (j.error && j.error.message) || ("erro " + r.status);
    let erro;
    if (fbErroTokenVencido(j, m)) {
      marcarFbTokenVencido();
      erro = new Error("o token venceu. Toca em Reconectar no Meta Ads e aprova de novo — sua conta escolhida e suas listas salvas ficam guardadas.");
      erro.tokenVencido = true;
    } else if (/permission|ads_read|ads_management/i.test(m)) {
      erro = new Error("o token não tem permissão de anúncios. Reconecta no Meta Ads uma vez pra liberar ler e ativar/desativar.");
    } else erro = new Error(m);
    erro.codigoMeta = Number(j?.error?.code || 0);
    throw erro;
  }
  return j;
}
async function fbChamar(caminho) {
  const token = $("#fb-token").value.trim() || lerConfig().fbToken || "";
  if (!token) throw new Error("cola o token primeiro");
  const sep = caminho.includes("?") ? "&" : "?";
  return fbFetch("https://graph.facebook.com/v21.0/" + caminho + sep + "access_token=" + encodeURIComponent(token));
}
// Busca TODAS as páginas da lista (segue paging.next até acabar).
async function fbListarTudo(caminho) {
  let j = await fbChamar(caminho);
  const itens = [...(j.data || [])];
  let guard = 0;
  while (j.paging && j.paging.next && guard++ < 20) {
    j = await fbFetch(j.paging.next);
    itens.push(...(j.data || []));
  }
  return itens;
}
// ---------- validade e renovação do token do Meta ----------
// Token curto do Facebook vence rápido. Guardamos quando vence, avisamos
// antes e tentamos renovar sozinho pelo SDK (sessão do Facebook já aberta
// neste celular). Sem segredo do app em lugar nenhum: só o ID público.
const FB_ESCOPO = "ads_read,ads_management,pages_show_list";
function fbTokenEstado(c) {
  c = c || lerConfig();
  const expiraEm = Number(c.fbTokenExpiraEm || 0);
  const restanteMs = expiraEm ? expiraEm - Date.now() : null;
  const duracaoMs = Number(c.fbTokenDuracaoSeg || 0) * 1000;
  // Avisa antes: até 24h antes num token longo; num token curto, nos
  // últimos ~20% da vida dele (mínimo 10 min), sem alarmar ao conectar.
  const limiteAvisoMs = duracaoMs
    ? Math.min(24 * 3600e3, Math.max(10 * 60e3, duracaoMs * 0.2))
    : 60 * 60e3;
  const vencido = !!c.fbToken && (!!c.fbTokenVencido || (restanteMs !== null && restanteMs <= 0));
  return { temToken: !!c.fbToken, expiraEm, restanteMs, vencido,
    pertoDeVencer: !vencido && restanteMs !== null && restanteMs <= limiteAvisoMs,
    origem: c.fbTokenOrigem || "" };
}
function fbTempoRestante(ms) {
  if (ms == null) return "";
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return min <= 1 ? "menos de 1 minuto" : min + " minutos";
  const h = Math.floor(min / 60), m = min % 60;
  if (h < 48) return h + "h" + (m ? " " + m + "min" : "");
  return Math.round(h / 24) + " dias";
}
function renderFbTokenStatus() {
  const caixa = $("#fb-token-status"); if (!caixa) return;
  const c = lerConfig(), e = fbTokenEstado(c);
  const btn = $("#btn-fb-oauth");
  if (btn) btn.textContent = e.vencido || e.pertoDeVencer ? "📘 Reconectar no Meta Ads" : "📘 Conectar no Meta Ads";
  caixa.className = "nota fb-token-status" + (e.vencido ? " token-vencido" : e.pertoDeVencer ? " token-perto" : "");
  if (!e.temToken) { caixa.textContent = ""; caixa.hidden = true; return; }
  caixa.hidden = false;
  const quando = e.expiraEm ? new Date(e.expiraEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  caixa.textContent = e.vencido
    ? "⚠️ A permissão do Meta venceu. Toca em Reconectar no Meta Ads, aprova lá e volta: a conta escolhida continua a mesma e campanhas, conjuntos e anúncios são puxados de novo sozinhos. Nada do que já estava salvo foi apagado."
    : e.pertoDeVencer
      ? "⏰ A permissão do Meta vence em " + fbTempoRestante(e.restanteMs) + " (" + quando + "). O Atomic tenta renovar sozinho; se não der, toca em Reconectar no Meta Ads antes de vencer."
      : e.expiraEm
        ? "✔ Permissão do Meta válida até " + quando + " (faltam " + fbTempoRestante(e.restanteMs) + ")."
        : "✔ Token do Meta salvo neste celular. O Meta não informou a validade dele; se vencer, o Atomic avisa aqui e mostra o botão Reconectar.";
}
function marcarFbTokenVencido() {
  const c = lerConfig();
  if (!c.fbTokenVencido) { c.fbTokenVencido = true; salvarConfig(c); }
  renderFbTokenStatus();
}
let fbSdkPromise = null, fbRenovandoPromise = null;
function carregarFbSdk() {
  if (window.FB?.getLoginStatus) return Promise.resolve(window.FB);
  if (fbSdkPromise) return fbSdkPromise;
  fbSdkPromise = new Promise((resolve, reject) => {
    const limite = setTimeout(() => reject(new Error("SDK do Facebook demorou demais")), 12000);
    const pronto = () => {
      clearTimeout(limite);
      try {
        window.FB.init({ appId: fbAppIdAtual(), cookie: true, xfbml: false, version: "v21.0" });
        resolve(window.FB);
      } catch (err) { reject(err); }
    };
    const antigo = document.getElementById("facebook-jssdk");
    if (antigo) { antigo.addEventListener("load", pronto, { once: true }); return; }
    const script = document.createElement("script");
    script.id = "facebook-jssdk"; script.async = true; script.defer = true;
    script.crossOrigin = "anonymous";
    script.src = "https://connect.facebook.net/pt_BR/sdk.js";
    script.onload = pronto;
    script.onerror = () => { clearTimeout(limite); fbSdkPromise = null; reject(new Error("não carregou o SDK do Facebook")); };
    document.head.appendChild(script);
  });
  return fbSdkPromise;
}
function fbSdkLoginStatus(FB) {
  return new Promise((resolve) => {
    let feito = false;
    const limite = setTimeout(() => { if (!feito) { feito = true; resolve(null); } }, 10000);
    try {
      // true = pergunta de novo pro Facebook, sem depender de cache do SDK.
      FB.getLoginStatus((resposta) => {
        if (feito) return; feito = true; clearTimeout(limite); resolve(resposta || null);
      }, true);
    } catch { clearTimeout(limite); resolve(null); }
  });
}
// Tenta renovar sem o Pablo tocar em nada. Só funciona se a sessão do
// Facebook neste celular ainda estiver aberta e autorizada; senão devolve
// false e a tela mostra o botão grande Reconectar (OAuth direto).
async function tentarRenovarTokenFacebook(opcoes) {
  opcoes = opcoes || {};
  if (fbRenovandoPromise) return fbRenovandoPromise;
  const c0 = lerConfig(), e0 = fbTokenEstado(c0);
  if (!e0.temToken) return false;
  if (!e0.vencido && !e0.pertoDeVencer && !opcoes.forcar) return false;
  if (!opcoes.forcar && Date.now() - Number(c0.fbUltimaTentativaRenovacao || 0) < 2 * 60e3) return false;
  fbRenovandoPromise = (async () => {
    const c = lerConfig();
    c.fbUltimaTentativaRenovacao = Date.now(); salvarConfig(c);
    try {
      const FB = await carregarFbSdk();
      const resposta = await fbSdkLoginStatus(FB);
      const auth = resposta?.status === "connected" ? resposta.authResponse : null;
      const tokenNovo = String(auth?.accessToken || "").trim();
      if (!tokenNovo) { if (e0.vencido) marcarFbTokenVencido(); return false; }
      const duracaoSeg = Number(auth.expiresIn || 0);
      const expiraEm = duracaoSeg > 0 ? Date.now() + duracaoSeg * 1000 : 0;
      // Mesmo token e mesma validade não é renovação: não finge que resolveu.
      if (tokenNovo === c0.fbToken && (!expiraEm || expiraEm <= Number(c0.fbTokenExpiraEm || 0) + 60e3)) {
        if (e0.vencido) marcarFbTokenVencido();
        return false;
      }
      const ok = await conectarFacebook(tokenNovo, { origem: "sdk", expiraEm, duracaoSeg,
        retorno: opcoes.retorno || "", puxarAutomatico: opcoes.puxarAutomatico });
      if (ok) $("#msg-facebook").textContent = "✅ Permissão do Meta renovada sozinha, sem você precisar tocar em nada.";
      return ok;
    } catch { if (e0.vencido) marcarFbTokenVencido(); return false; }
    finally { fbRenovandoPromise = null; renderFbTokenStatus(); }
  })();
  return fbRenovandoPromise;
}
async function verificarValidadeTokenMeta() {
  const e = fbTokenEstado();
  if (e.vencido && !lerConfig().fbTokenVencido) marcarFbTokenVencido();
  renderFbTokenStatus();
  if (e.vencido || e.pertoDeVencer) await tentarRenovarTokenFacebook({});
}
function renderFbPerfis() {
  renderFbTokenStatus();
  const caixa = $("#fb-perfis"); if (!caixa) return;
  const c = lerConfig();
  const contas = Array.isArray(c.fbContas) ? c.fbContas : [];
  const paginas = Array.isArray(c.fbPaginas) ? c.fbPaginas : [];
  if (!c.fbToken && !contas.length) {
    caixa.innerHTML = `<div class="fb-vazio"><strong>Nenhuma conta conectada ainda</strong>
      <p>Toca em <b>Conectar no Meta Ads</b> aqui em cima, aprova a permissão na tela oficial do Facebook — suas contas e Páginas aparecem aqui pra você escolher.</p></div>`;
    return;
  }
  if (!contas.length) {
    caixa.innerHTML = `<div class="fb-vazio"><strong>Token salvo, contas ainda não buscadas</strong>
      <p>Toca em <b>Conectar no Meta Ads</b> pra buscar todas as contas que seu perfil alcança.</p></div>`;
    return;
  }
  const escolhida = fbContaNormalizada(c.fbConta);
  caixa.innerHTML = `
    ${c.fbPerfil ? `<div class="fb-perfil">${c.fbPerfil.foto ? `<img src="${fbEsc(c.fbPerfil.foto)}" alt="">` : `<span class="fb-avatar">📘</span>`}
      <div><small>Perfil conectado</small><strong>${fbEsc(c.fbPerfil.nome || "Facebook")}</strong></div></div>` : ""}
    <h3 class="subtitulo-config">Escolha a conta de anúncios</h3>
    <p class="nota">Toca numa conta: ela fica salva e as campanhas dela são puxadas na hora.</p>
    <div class="fb-lista" role="radiogroup" aria-label="Contas de anúncios">
      ${contas.map((a) => {
        const id = fbContaNormalizada(a.id || a.account_id);
        const ativa = id === escolhida;
        return `<label class="fb-cartao ${ativa ? "escolhida" : ""}">
          <input type="radio" name="fb-conta-escolha" value="${fbEsc(id)}" ${ativa ? "checked" : ""}>
          <span class="fb-cartao-corpo"><strong>${fbEsc(a.nome || id)}</strong>
          <small>${fbEsc(id)}${a.moeda ? " · " + fbEsc(a.moeda) : ""}${a.fuso ? " · " + fbEsc(a.fuso) : ""}</small></span>
          <span class="fb-selo ${Number(a.status) === 1 ? "ok" : ""}">${fbEsc(FB_STATUS[a.status] || "Status " + (a.status ?? "—"))}</span>
          ${ativa ? `<span class="fb-check">✓ escolhida</span>` : ""}
        </label>`;
      }).join("")}
    </div>
    ${paginas.length ? `<h3 class="subtitulo-config">Suas Páginas do Facebook</h3>
    <p class="nota">Só pra você ver e deixar uma marcada — campanha puxa pela conta de anúncios acima.</p>
    <div class="fb-lista" role="radiogroup" aria-label="Páginas do Facebook">
      ${paginas.map((pg) => `<label class="fb-cartao ${String(c.fbPaginaId || "") === String(pg.id) ? "escolhida" : ""}">
        <input type="radio" name="fb-pagina-escolha" value="${fbEsc(pg.id)}" ${String(c.fbPaginaId || "") === String(pg.id) ? "checked" : ""}>
        ${pg.foto ? `<img class="fb-foto" src="${fbEsc(pg.foto)}" alt="">` : `<span class="fb-avatar">📄</span>`}
        <span class="fb-cartao-corpo"><strong>${fbEsc(pg.nome || pg.id)}</strong><small>${fbEsc(pg.categoria || "Página")} · ${fbEsc(pg.id)}</small></span>
      </label>`).join("")}
    </div>` : `<p class="nota">Páginas não vieram com este token (falta a permissão pages_show_list) — as contas acima funcionam do mesmo jeito.</p>`}`;
  caixa.querySelectorAll('input[name="fb-conta-escolha"]').forEach((r) => r.addEventListener("change", async () => {
    const cfg = lerConfig();
    const conta = (cfg.fbContas || []).find((a) => fbContaNormalizada(a.id || a.account_id) === r.value);
    cfg.fbConta = r.value;
    cfg.fbContaNome = conta ? conta.nome : "";
    // Não apaga a lista salva: ela só é substituída quando a puxada da conta
    // nova voltar com campanhas. Se voltar vazia/erro, a última boa fica.
    salvarConfig(cfg);
    $("#fb-conta").value = cfg.fbConta;
    renderFbPerfis();
    $("#msg-facebook").textContent = "Conta escolhida: " + (cfg.fbContaNome || cfg.fbConta) + " ✔ Puxando as campanhas dela…";
    if (window.AtomicPainel?.puxarCampanhasFacebook) await AtomicPainel.puxarCampanhasFacebook(true);
  }));
  caixa.querySelectorAll('input[name="fb-pagina-escolha"]').forEach((r) => r.addEventListener("change", () => {
    const cfg = lerConfig();
    const pg = (cfg.fbPaginas || []).find((x) => String(x.id) === r.value);
    cfg.fbPaginaId = r.value; cfg.fbPaginaNome = pg ? pg.nome : "";
    salvarConfig(cfg); renderFbPerfis();
    $("#msg-facebook").textContent = "Página marcada: " + (cfg.fbPaginaNome || r.value) + " ✔";
  }));
}
async function aguardarPainelEPuxar() {
  for (let i = 0; i < 50 && !window.AtomicPainel?.puxarCampanhasFacebook; i++)
    await new Promise((r) => setTimeout(r, 100));
  if (window.AtomicPainel?.puxarCampanhasFacebook) await AtomicPainel.puxarCampanhasFacebook(false);
}
async function conectarFacebook(tokenInformado, opcoes) {
  opcoes = opcoes || {};
  const msg = $("#msg-facebook"), btn = $("#btn-fb-conectar"), btnOauth = $("#btn-fb-oauth");
  const token = String(tokenInformado || $("#fb-token").value).trim();
  if (!token) { msg.textContent = "Cola o token primeiro — o passo a passo tá logo abaixo."; $("#fb-token").focus(); return false; }
  $("#fb-token").value = token;
  const c = lerConfig();
  const tokenTrocou = c.fbToken !== token;
  c.fbToken = token;
  c.fbTokenOrigem = opcoes.origem || (tokenInformado ? c.fbTokenOrigem || "oauth" : "manual");
  if (opcoes.expiraEm) { c.fbTokenExpiraEm = opcoes.expiraEm; c.fbTokenDuracaoSeg = Number(opcoes.duracaoSeg || 0); }
  else if (tokenTrocou && c.fbTokenOrigem === "manual") { c.fbTokenExpiraEm = 0; c.fbTokenDuracaoSeg = 0; }
  c.fbTokenVencido = false;
  salvarConfig(c); renderFbTokenStatus();
  btn.disabled = true; if (btnOauth) btnOauth.disabled = true; msg.textContent = "Conectando e buscando suas contas…";
  try {
    const [perfil, contas] = await Promise.all([
      fbChamar("me?fields=id,name,picture{url}").catch(() => null),
      fbListarTudo("me/adaccounts?fields=name,account_id,id,account_status,currency,timezone_name&limit=100")
    ]);
    let paginas = [];
    try { paginas = await fbListarTudo("me/accounts?fields=id,name,category,picture{url}&limit=100"); } catch { paginas = []; }
    const cfg = lerConfig();
    cfg.fbToken = token;
    cfg.fbPerfil = perfil ? { id: perfil.id, nome: perfil.name, foto: perfil.picture?.data?.url || "" } : cfg.fbPerfil || null;
    cfg.fbContas = contas.map((a) => ({ id: fbContaNormalizada(a.id || a.account_id), account_id: String(a.account_id || "").replace(/\D/g, ""),
      nome: a.name || "", status: a.account_status, moeda: a.currency || "", fuso: a.timezone_name || "" }));
    cfg.fbPaginas = paginas.map((pg) => ({ id: String(pg.id), nome: pg.name || "", categoria: pg.category || "", foto: pg.picture?.data?.url || "" }));
    cfg.fbConectadoEm = Date.now();
    cfg.fbTokenVencido = false;
    if (opcoes.expiraEm) { cfg.fbTokenExpiraEm = opcoes.expiraEm; cfg.fbTokenDuracaoSeg = Number(opcoes.duracaoSeg || 0); }
    cfg.fbTokenOrigem = opcoes.origem || cfg.fbTokenOrigem || "";
    // Mantém a escolha anterior se ela ainda existir; senão deixa pra ele tocar e escolher.
    // Conta salva fora da lista nova: mantém conta e listas (nada some);
    // o aviso diz pra escolher uma conta da lista.
    cfg.fbContaForaLista = !!(cfg.fbConta && cfg.fbContas.length && !cfg.fbContas.some((a) => a.id === fbContaNormalizada(cfg.fbConta)));
    if (cfg.fbContaForaLista) cfg.fbAviso = "⚠️ A conta que estava escolhida não apareceu nessa conexão — mantive suas campanhas salvas. Toca numa conta da lista em Ajustes → Meta Ads pra puxar dela.";
    salvarConfig(cfg);
    renderFbPerfis();
    msg.textContent = cfg.fbContas.length
      ? "✅ Conectado" + (cfg.fbPerfil?.nome ? " como " + cfg.fbPerfil.nome : "") + "! Achei " + cfg.fbContas.length +
        " conta(s) de anúncios" + (cfg.fbPaginas.length ? " e " + cfg.fbPaginas.length + " Página(s)" : "") +
        (cfg.fbConta ? ". Conta em uso: " + (cfg.fbContaNome || cfg.fbConta) + "." : ". Agora toca na conta que você quer usar 👇")
      : "✅ Token funcionando, mas nenhuma conta de anúncios apareceu pra este perfil.";
    renderFbTokenStatus();
    // Reconectou com a conta já escolhida: volta pra Campanhas (se foi de lá
    // que ele tocou) e puxa campanhas/conjuntos/anúncios sozinho, sem ele
    // precisar escolher a conta de novo. Sem conta escolhida, fica nos
    // Ajustes pra ele tocar numa conta da lista.
    const podePuxar = !!(cfg.fbConta && !cfg.fbContaForaLista);
    if (podePuxar && opcoes.retorno === "campanhas") irPara("anuncios");
    if (podePuxar && opcoes.puxarAutomatico !== false) {
      msg.textContent += " Puxando campanhas, conjuntos e anúncios da conta escolhida…";
      await aguardarPainelEPuxar();
    } else if (!podePuxar) {
      irPara("ajustes");
      $("#fb-perfis")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
    return true;
  } catch (err) {
    if (err.tokenVencido) marcarFbTokenVencido();
    msg.textContent = "❌ Não conectou: " + err.message;
    renderFbPerfis();
    return false;
  } finally { btn.disabled = false; if (btnOauth) btnOauth.disabled = false; renderFbTokenStatus(); }
}

// ---------- permissão oficial do Facebook (OAuth, igual à UTMify) ----------
function fbRedirectUri() { return "https://pablo2056.github.io/meu-rastreamento/"; }
function fbAppIdAtual() {
  // O campo avançado é opcional. Vazio, incompleto ou inválido — inclusive um
  // valor ruim que já esteja no localStorage — nunca bloqueia nem pede ID:
  // usa o ID padrão embutido e já corrige campo + configuração salva.
  const campo = $("#fb-app-id");
  const c = lerConfig();
  const id = fbAppIdSeguro(campo?.value, c.fbAppId);
  if (campo) campo.value = id;
  c.fbAppId = id;
  salvarConfig(c);
  return id;
}
function iniciarOAuthFacebook(opcoes) {
  opcoes = opcoes || {};
  const msg = $("#msg-facebook");
  const appId = fbAppIdAtual();
  const state = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
  const retorno = opcoes.retorno || (document.querySelector(".tela.ativa")?.id === "tela-anuncios" ? "campanhas" : "ajustes");
  try {
    sessionStorage.setItem("atomic-fb-oauth-state", state);
    sessionStorage.setItem("atomic-fb-oauth-retorno", retorno);
  } catch {}
  const url = "https://www.facebook.com/v21.0/dialog/oauth?" + new URLSearchParams({
    client_id: appId,
    redirect_uri: fbRedirectUri(),
    response_type: "token",
    scope: FB_ESCOPO,
    state,
    auth_type: "rerequest"
  });
  msg.textContent = "Abrindo o Meta pra você permitir…";
  location.assign(url);
}
// Botões da aba Campanhas (painel.js) usam o mesmo fluxo e estas ajudas.
window.AtomicMetaAds = { conectar: iniciarOAuthFacebook, reconectar: iniciarOAuthFacebook,
  tentarRenovarToken: tentarRenovarTokenFacebook, estadoToken: fbTokenEstado,
  marcarTokenVencido: marcarFbTokenVencido, tempoRestante: fbTempoRestante };

async function trocarTokenLongo(token) {
  try {
    const servidor = (lerConfig().servidor || "https://atomic-servidor.onrender.com").replace(/\/+$/, "");
    const r = await fetch(servidor + "/meta/trocar-token", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const j = await r.json();
    if (r.ok && j.token) return j;
  } catch {}
  return null;
}
function capturarRetornoOAuthFacebook() {
  if (!location.hash || location.hash.length < 2) return false;
  const params = new URLSearchParams(location.hash.slice(1));
  // Retorno do APK Atomic Widget (login no Chrome): quem trata é a ponte no index.html.
  if ((params.get("state") || "").startsWith("atomicapp.")) return true;
  const token = params.get("access_token");
  const erro = params.get("error_description") || params.get("error");
  if (!token && !erro) return false;
  // Limpa o hash na hora: token não fica na barra de endereço nem no histórico visível.
  history.replaceState(null, "", location.pathname + location.search);
  let retorno = "";
  try { retorno = sessionStorage.getItem("atomic-fb-oauth-retorno") || ""; sessionStorage.removeItem("atomic-fb-oauth-retorno"); } catch {}
  if (retorno !== "campanhas") irPara("ajustes");
  const msg = $("#msg-facebook");
  if (erro) { msg.textContent = "❌ O Facebook não autorizou: " + erro; return true; }
  let stateSalvo = "";
  try { stateSalvo = sessionStorage.getItem("atomic-fb-oauth-state") || ""; sessionStorage.removeItem("atomic-fb-oauth-state"); } catch {}
  if (stateSalvo && params.get("state") !== stateSalvo) {
    msg.textContent = "❌ Retorno do Facebook não conferiu (state diferente). Toca em Conectar no Meta Ads de novo.";
    return true;
  }
  const c = lerConfig();
  c.fbToken = token;
  const expira = Number(params.get("expires_in") || 0);
  c.fbTokenExpiraEm = expira > 0 ? Date.now() + expira * 1000 : 0;
  c.fbTokenDuracaoSeg = expira > 0 ? expira : 0;
  c.fbTokenOrigem = "oauth"; c.fbTokenVencido = false;
  salvarConfig(c);
  $("#fb-token").value = token;
  renderFbTokenStatus();
  msg.textContent = "✅ Permissão aprovada no Meta! " + (c.fbConta
    ? "Mantive sua conta escolhida e já puxo campanhas, conjuntos e anúncios…"
    : "Buscando suas contas pra você escolher…");
  trocarTokenLongo(token).then((longo) => {
    if (!longo) return;
    const c2 = lerConfig();
    c2.fbToken = longo.token;
    c2.fbTokenExpiraEm = longo.expiraEmSeg > 0 ? Date.now() + longo.expiraEmSeg * 1000 : 0;
    c2.fbTokenDuracaoSeg = longo.expiraEmSeg || 0;
    c2.fbTokenVencido = false;
    salvarConfig(c2); $("#fb-token").value = longo.token; renderFbTokenStatus();
    msg.textContent = "✅ Permissão do Meta vale por ~60 dias agora.";
  });
  conectarFacebook(token, { origem: "oauth", expiraEm: c.fbTokenExpiraEm,
    duracaoSeg: expira, retorno, puxarAutomatico: true });
  return true;
}
// Só valida ao sair do campo avançado; digitar/apagar nunca salva ID inválido.
$("#fb-app-id").addEventListener("change", fbAppIdAtual);
$("#btn-fb-oauth").addEventListener("click", () => iniciarOAuthFacebook({ retorno: "ajustes" }));
$("#form-facebook").addEventListener("submit", (e) => { e.preventDefault(); conectarFacebook(); });
$("#btn-fb-gasto").addEventListener("click", async () => {
  const c = lerConfig();
  if (!c.fbToken || !c.fbConta) { $("#msg-facebook").textContent = "Toca em Conectar no Meta Ads, permite lá no Meta e escolhe uma conta primeiro 👇"; renderFbPerfis(); $("#fb-perfis")?.scrollIntoView({ behavior: "smooth" }); return; }
  if (window.AtomicPainel?.puxarCampanhasFacebook) await AtomicPainel.puxarCampanhasFacebook(true);
});

// Webhooks por gateway
function atualizarUrlWebhook(g) {
  const servidor = g.querySelector(".wh-servidor").value.trim().replace(/\/+$/, "");
  g.querySelector(".wh-url").value = servidor ? servidor + "/webhook/" + g.dataset.gateway : "";
}
document.querySelectorAll(".gateway").forEach((g) => {
  // URL do servidor é uma só: digitou num gateway, vale pra todos.
  g.querySelector(".wh-servidor").addEventListener("input", () => {
    const v = g.querySelector(".wh-servidor").value;
    document.querySelectorAll(".gateway").forEach((outro) => {
      outro.querySelector(".wh-servidor").value = v; atualizarUrlWebhook(outro);
    });
  });
  g.querySelector(".btn-copiar").addEventListener("click", async () => {
    const campo = g.querySelector(".wh-url"), url = campo.value;
    if (!url) { $("#msg-webhooks").textContent = "Preenche a URL do seu servidor primeiro."; g.querySelector(".wh-servidor").focus(); return; }
    try { await navigator.clipboard.writeText(url); $("#msg-webhooks").textContent = "Link copiado ✔ Cola lá dentro do gateway."; }
    catch {
      campo.select();
      const ok = document.execCommand && document.execCommand("copy");
      $("#msg-webhooks").textContent = ok ? "Link copiado ✔" : "Não deu pra copiar sozinho — o link tá selecionado, copia na mão.";
    }
  });
});
// Campos avançados salvam ao sair deles (nada fica digitado e perdido).
$("#fb-conta").addEventListener("change", () => {
  const c = lerConfig();
  const conta = fbContaNormalizada($("#fb-conta").value);
  $("#fb-conta").value = conta;
  // Trocar a conta na mão também não apaga a lista salva (só puxada boa substitui).
  c.fbConta = conta; salvarConfig(c);
  $("#msg-facebook").textContent = conta ? "Conta salva: " + conta + " ✔ Toca em Puxar campanhas." : "Conta manual apagada.";
});
$("#vapid").addEventListener("change", () => { const c = lerConfig(); c.vapid = $("#vapid").value.trim(); salvarConfig(c); });
$("#btn-salvar-webhooks").addEventListener("click", () => {
  const c = lerConfig(); c.webhooks = c.webhooks || {};
  document.querySelectorAll(".gateway").forEach((g) => {
    c.webhooks[g.dataset.gateway] = {
      servidor: g.querySelector(".wh-servidor").value.trim().replace(/\/+$/, ""),
      segredo: g.querySelector(".wh-segredo").value.trim()
    };
    if (c.webhooks[g.dataset.gateway].servidor) c.servidor = c.webhooks[g.dataset.gateway].servidor;
  });
  c.vapid = $("#vapid").value.trim();
  salvarConfig(c);
  $("#msg-webhooks").textContent = "Configurações salvas neste celular ✔";
});
carregarConfig();
renderFbPerfis();
if (!capturarRetornoOAuthFacebook()) verificarValidadeTokenMeta();
setInterval(() => { renderFbTokenStatus(); verificarValidadeTokenMeta(); }, 60 * 1000);
preencherFormSom();

// ---------- notificações personalizadas ----------
function configNotificacoes() {
  return NotificacoesPablo.comPadrao(lerConfig().notificacoes);
}
function preencherFormNotificacoes() {
  const c = configNotificacoes();
  $("#nt-venda").checked = !!c.venda;
  $("#nt-primeira").checked = !!c.primeiraDoDia;
  $("#nt-meta").checked = !!c.meta;
  $("#nt-meta-vendas").value = c.metaVendas;
  $("#nt-meta-fat").value = c.metaFaturamento;
  $("#nt-venda-boa").value = c.vendaBoa;
  $("#nt-venda-grande").value = c.vendaGrande;
  $("#nt-meio-dia").checked = !!c.resumoMeioDia;
  $("#nt-hora-meio-dia").value = c.horaMeioDia;
  $("#nt-fim-dia").checked = !!c.resumoFimDia;
  $("#nt-hora-fim-dia").value = c.horaFimDia;
  $("#nt-sem-venda").checked = !!c.semVenda;
  $("#nt-horas-sem-venda").value = c.horasSemVenda;
}
$("#form-notificacoes").addEventListener("submit", async (e) => {
  e.preventDefault();
  const c = lerConfig();
  c.notificacoes = {
    venda: $("#nt-venda").checked,
    primeiraDoDia: $("#nt-primeira").checked,
    meta: $("#nt-meta").checked,
    metaVendas: Number($("#nt-meta-vendas").value) || 0,
    metaFaturamento: Number($("#nt-meta-fat").value) || 0,
    vendaBoa: Number($("#nt-venda-boa").value) || 50,
    vendaGrande: Number($("#nt-venda-grande").value) || 100,
    resumoMeioDia: $("#nt-meio-dia").checked,
    horaMeioDia: $("#nt-hora-meio-dia").value || "12:00",
    resumoFimDia: $("#nt-fim-dia").checked,
    horaFimDia: $("#nt-hora-fim-dia").value || "21:00",
    semVenda: $("#nt-sem-venda").checked,
    horasSemVenda: Math.max(1, Number($("#nt-horas-sem-venda").value) || 4)
  };
  salvarConfig(c);
  let extra = "";
  // Se já tem servidor, manda as preferências pra ele usar no push com app fechado.
  const servidor = (c.servidor || "").replace(/\/+$/, "");
  if (servidor) {
    try {
      const r = await fetch(servidor + "/config-notificacoes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(c.notificacoes)
      });
      extra = r.ok ? " Também salvei no seu servidor." : " (O servidor não aceitou agora; ficou salvo no celular.)";
    } catch { extra = " (Servidor não respondeu agora; ficou salvo no celular.)"; }
  }
  $("#msg-notificacoes").textContent = "Notificações salvas ✔" + extra;
});
preencherFormNotificacoes();
render(); // agora com configurações carregadas (Horários)

// Testar cada tipo (valores de teste, marcados como teste)
document.querySelectorAll(".btn-teste-tipo").forEach((b) => b.addEventListener("click", async () => {
  if ("Notification" in window && Notification.permission !== "granted") await Notification.requestPermission();
  estadoNotificacao();
  const cfg = configNotificacoes();
  const vendaTeste = { oferta: "Acervo do Marceneiro (teste)", moeda: "€", conteudo: "ct1", campanha: "acervo-pt-01" };
  let m;
  switch (b.dataset.tipo) {
    case "boa": m = NotificacoesPablo.mensagemVenda({ ...vendaTeste, valor: cfg.vendaBoa }, { vendasHoje: 3, faturamentoHoje: cfg.vendaBoa + 35.8 }, cfg); break;
    case "grande": m = NotificacoesPablo.mensagemVenda({ ...vendaTeste, valor: cfg.vendaGrande }, { vendasHoje: 4, faturamentoHoje: cfg.vendaGrande + 53.7 }, cfg); break;
    case "primeira": m = NotificacoesPablo.mensagemVenda({ ...vendaTeste, valor: 17.9 }, { vendasHoje: 1, faturamentoHoje: 17.9 }, cfg); break;
    case "meta": {
      const meta = cfg.metaVendas > 0 ? cfg.metaVendas : 10;
      m = NotificacoesPablo.mensagemVenda({ ...vendaTeste, valor: 17.9 }, { vendasHoje: meta, faturamentoHoje: meta * 17.9 }, { ...cfg, metaVendas: meta });
      break;
    }
    case "meio-dia": m = NotificacoesPablo.mensagemResumo("meio-dia", statsHoje(), cfg); break;
    case "fim-dia": m = NotificacoesPablo.mensagemResumo("fim-dia", statsHoje(), cfg); break;
    case "sem-venda": m = NotificacoesPablo.mensagemSemVenda(cfg.horasSemVenda, ""); break;
    default: m = NotificacoesPablo.mensagemVenda({ ...vendaTeste, valor: 17.9 }, { vendasHoje: 2, faturamentoHoje: 35.8 }, cfg);
  }
  const ok = await notificarLocal(m.titulo, m.texto, "teste-" + m.tipo);
  if (!ok) alert("Permita as notificações primeiro.");
}));

function statsHoje() {
  const d = ler();
  const doDia = d.vendas.filter((v) => (v.data || "").slice(0, 10) === hoje());
  const gasto = d.gastos.filter((g) => (g.data || "").slice(0, 10) === hoje())
    .reduce((s, g) => s + Number(g.valor || 0), 0);
  return {
    vendas: doDia.length,
    faturamento: doDia.reduce((s, v) => s + Number(v.valor || 0), 0),
    moeda: doDia[0]?.moeda || "R$",
    gasto: d.gastos.length ? gasto : null
  };
}

// Relógio dos resumos e do aviso sem venda (com o app aberto).
// Com o servidor publicado, ele faz isso mesmo com o app fechado.
const CHAVE_AVISOS = "rastreamento-pablo-avisos-v1";
function avisosFeitos() { try { return JSON.parse(localStorage.getItem(CHAVE_AVISOS)) || {}; } catch { return {}; } }
function marcarAviso(chave) {
  const a = avisosFeitos(); a[chave] = new Date().toISOString();
  localStorage.setItem(CHAVE_AVISOS, JSON.stringify(a));
}
async function verificarHorarios() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const cfg = configNotificacoes();
  const agora = new Date();
  const hhmm = String(agora.getHours()).padStart(2, "0") + ":" + String(agora.getMinutes()).padStart(2, "0");
  const feitos = avisosFeitos();
  const jaFez = (tipo) => (feitos[tipo] || "").slice(0, 10) === hoje();

  if (cfg.resumoMeioDia && hhmm >= cfg.horaMeioDia && !jaFez("resumo-meio-dia")) {
    const m = NotificacoesPablo.mensagemResumo("meio-dia", statsHoje(), cfg);
    if (await notificarLocal(m.titulo, m.texto, m.tipo)) marcarAviso("resumo-meio-dia");
  }
  if (cfg.resumoFimDia && hhmm >= cfg.horaFimDia && !jaFez("resumo-fim-dia")) {
    const m = NotificacoesPablo.mensagemResumo("fim-dia", statsHoje(), cfg);
    if (await notificarLocal(m.titulo, m.texto, m.tipo)) marcarAviso("resumo-fim-dia");
  }
  if (cfg.semVenda && !jaFez("sem-venda")) {
    const d = ler();
    const ultima = d.vendas.length ? new Date(d.vendas[d.vendas.length - 1].data) : null;
    // Sem nenhuma venda registrada, não fica apitando à toa.
    if (ultima && (agora - ultima) / 36e5 >= cfg.horasSemVenda) {
      const m = NotificacoesPablo.mensagemSemVenda(cfg.horasSemVenda,
        ultima.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
      if (await notificarLocal(m.titulo, m.texto, m.tipo)) marcarAviso("sem-venda");
    }
  }
}
verificarHorarios();
setInterval(verificarHorarios, 60 * 1000);
