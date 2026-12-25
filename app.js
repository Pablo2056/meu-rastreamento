"use strict";
// App de rastreamento do Pablo — v1 local (localStorage).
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
document.querySelectorAll("nav button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("ativo", x === b));
    document.querySelectorAll(".tela").forEach((t) => t.classList.toggle("ativa", t.id === "tela-" + b.dataset.tela));
  });
});

// ---------- render ----------
function render() {
  const d = ler();
  const vendas = d.vendas, gastos = d.gastos;
  $("#aviso-exemplo").hidden = !d.exemplo;

  const faturamento = vendas.reduce((s, v) => s + Number(v.valor || 0), 0);
  const gasto = gastos.reduce((s, g) => s + Number(g.valor || 0), 0);
  const vendasHoje = vendas.filter((v) => (v.data || "").slice(0, 10) === hoje()).length;
  const tem = vendas.length > 0;

  $("#m-faturamento").textContent = tem ? moeda(faturamento, vendas[0].moeda) : "—";
  $("#m-faturamento-nota").textContent = tem ? (d.exemplo ? "EXEMPLO — não é real" : "soma das vendas registradas") : "não verificado";
  $("#m-vendas-hoje").textContent = tem ? vendasHoje : "—";
  $("#m-vendas-nota").textContent = tem ? "vendas registradas hoje" : "não verificado";
  $("#m-gasto").textContent = gastos.length ? moeda(gasto) : "—";
  $("#m-lucro").textContent = tem || gastos.length ? moeda(faturamento - gasto, vendas[0]?.moeda) : "—";
  $("#m-roas").textContent = gasto > 0 ? (faturamento / gasto).toFixed(2).replace(".", ",") + "x" : "—";
  $("#m-total-vendas").textContent = tem ? vendas.length : "—";

  const ultimas = [...vendas].slice(-8).reverse();
  $("#lista-ultimas").innerHTML = ultimas.map((v) =>
    `<li><div class="linha"><strong>${esc(v.oferta)}</strong><strong>${moeda(v.valor, v.moeda)}</strong></div>
     <small>${esc(v.campanha || "sem campanha")} · ${esc(v.conteudo || "sem anúncio")} · ${new Date(v.data).toLocaleString("pt-BR")}${v.exemplo ? " · EXEMPLO" : ""}</small></li>`).join("");
  $("#vazio-resumo").hidden = tem;

  agrupar("#lista-ofertas", "#vazio-ofertas", vendas, (v) => v.oferta);
  agrupar("#lista-anuncios", "#vazio-anuncios", vendas,
    (v) => `${v.campanha || "sem campanha"} / ${v.conteudo || "sem anúncio"}`,
    (chave) => {
      const g = gastos.filter((x) => `${x.campanha} / ${x.conteudo || "sem anúncio"}` === chave)
                      .reduce((s, x) => s + Number(x.valor || 0), 0);
      return g ? ` · gasto ${moeda(g)}` : " · gasto não verificado";
    });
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

// ---------- registrar venda / gasto ----------
$("#form-venda").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const venda = {
    oferta: f.get("oferta"), valor: Number(f.get("valor")), moeda: f.get("moeda"),
    campanha: f.get("campanha") || "", conteudo: f.get("conteudo") || "",
    data: new Date().toISOString(), origem: "manual"
  };
  const d = ler(); d.vendas.push(venda); salvar(d); render(); e.target.reset();
  $("#msg-registro").textContent = "Venda registrada ✔";
  if (f.get("notificar")) await notificarLocal("💰 Venda nova!",
    `${venda.oferta} — ${moeda(venda.valor, venda.moeda)}${venda.conteudo ? " (" + venda.conteudo + ")" : ""}`);
});

$("#form-gasto").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const d = ler();
  d.gastos.push({ campanha: f.get("campanha"), conteudo: f.get("conteudo") || "",
                  valor: Number(f.get("valor")), data: new Date().toISOString() });
  salvar(d); render(); e.target.reset();
});

// ---------- exemplos / apagar ----------
$("#btn-exemplos").addEventListener("click", () => {
  const agora = new Date().toISOString();
  salvar({ exemplo: true,
    vendas: [
      { oferta: "Acervo do Marceneiro", valor: 17.90, moeda: "€", campanha: "acervo-pt-01", conteudo: "ct1", data: agora, exemplo: true },
      { oferta: "Acervo do Marceneiro", valor: 17.90, moeda: "€", campanha: "acervo-pt-01", conteudo: "ct2", data: agora, exemplo: true },
      { oferta: "PsicoMapa", valor: 37.90, moeda: "R$", campanha: "psico-01", conteudo: "ct1", data: agora, exemplo: true }
    ],
    gastos: [{ campanha: "acervo-pt-01", conteudo: "ct1", valor: 10, data: agora }] });
  render();
});
const apagar = () => { localStorage.removeItem(CHAVE); render(); };
$("#btn-apagar").addEventListener("click", () => { if (confirm("Apagar todos os dados deste celular?")) apagar(); });
$("#btn-limpar-exemplo").addEventListener("click", apagar);

// ---------- notificações ----------
async function notificarLocal(titulo, texto) {
  if (!("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker?.ready.catch(() => null);
  if (reg) { await reg.showNotification(titulo, { body: texto, icon: "icons/icon-192.png", vibrate: [200, 100, 200], tag: "venda" }); }
  else new Notification(titulo, { body: texto });
  return true;
}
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
  if (Notification.permission !== "granted") await Notification.requestPermission();
  estadoNotificacao();
  const ok = await notificarLocal("💰 Venda nova! (teste)", "Acervo do Marceneiro — 17,90€ (ct1). É só um teste.");
  if (!ok) alert("Permita as notificações primeiro.");
});

// Web Push real: precisa da chave pública VAPID do servidor (ver README).
$("#btn-push").addEventListener("click", async () => {
  const msg = $("#msg-push");
  const chave = $("#vapid").value.trim();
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
$("#btn-instalar").addEventListener("click", async () => {
  if (!promptInstalar) return;
  promptInstalar.prompt(); await promptInstalar.userChoice;
  promptInstalar = null; $("#btn-instalar").hidden = true;
});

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
function fbContaNormalizada(v) {
  const limpo = String(v || "").trim().replace(/^act_/i, "").replace(/\D/g, "");
  return limpo ? "act_" + limpo : "";
}
function carregarConfig() {
  const c = lerConfig();
  $("#fb-conta").value = c.fbConta || "";
  $("#fb-token").value = c.fbToken || "";
  $("#vapid").value = c.vapid || "";
  document.querySelectorAll(".gateway").forEach((g) => {
    const gw = g.dataset.gateway, dados = (c.webhooks || {})[gw] || {};
    g.querySelector(".wh-servidor").value = dados.servidor || c.servidor || "";
    g.querySelector(".wh-segredo").value = dados.segredo || "";
    atualizarUrlWebhook(g);
  });
}
$("#form-facebook").addEventListener("submit", (e) => {
  e.preventDefault();
  const c = lerConfig();
  c.fbConta = fbContaNormalizada($("#fb-conta").value);
  c.fbToken = $("#fb-token").value.trim();
  salvarConfig(c);
  $("#fb-conta").value = c.fbConta;
  $("#msg-facebook").textContent = "Salvo neste celular ✔ Agora toca em Testar conexão.";
});
async function fbChamar(caminho) {
  const conta = fbContaNormalizada($("#fb-conta").value);
  const token = $("#fb-token").value.trim();
  if (!token) throw new Error("cola o token primeiro");
  const url = "https://graph.facebook.com/v21.0/" + caminho(conta) +
    (caminho(conta).includes("?") ? "&" : "?") + "access_token=" + encodeURIComponent(token);
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const m = (j.error && j.error.message) || ("erro " + r.status);
    if (/expired|session/i.test(m)) throw new Error("o token venceu. Gera um novo e cola aqui.");
    if (/permission|ads_read/i.test(m)) throw new Error("o token não tem permissão de leitura de anúncios (ads_read).");
    throw new Error(m);
  }
  return j;
}
$("#btn-fb-testar").addEventListener("click", async () => {
  const msg = $("#msg-facebook");
  msg.textContent = "Testando…";
  try {
    const conta = fbContaNormalizada($("#fb-conta").value);
    if (conta) {
      const j = await fbChamar((c) => c + "?fields=name,currency,account_status");
      msg.textContent = "✅ Conectado! Conta: " + (j.name || conta) + (j.currency ? " (" + j.currency + ")" : "") + ".";
    } else {
      const j = await fbChamar(() => "me/adaccounts?fields=name,account_id&limit=5");
      const nomes = (j.data || []).map((a) => a.name + " (act_" + a.account_id + ")").join(", ");
      msg.textContent = "✅ Token funcionando! Suas contas: " + (nomes || "nenhuma encontrada") + ". Cola o ID da conta aqui em cima e salva.";
    }
  } catch (err) { msg.textContent = "❌ Não conectou: " + err.message; }
});
$("#btn-fb-gasto").addEventListener("click", async () => {
  const msg = $("#msg-facebook");
  const conta = fbContaNormalizada($("#fb-conta").value);
  if (!conta) { msg.textContent = "Preenche o ID da conta de anúncios primeiro."; return; }
  msg.textContent = "Puxando gasto de hoje…";
  try {
    const j = await fbChamar((c) => c + "/insights?fields=spend&date_preset=today");
    const gasto = Number((j.data && j.data[0] && j.data[0].spend) || 0);
    const d = ler();
    d.gastos = d.gastos.filter((g) => !(g.origem === "meta" && (g.data || "").slice(0, 10) === hoje()));
    d.gastos.push({ campanha: "Meta Ads (automático)", conteudo: "", valor: gasto, data: new Date().toISOString(), origem: "meta" });
    salvar(d); render();
    msg.textContent = "✅ Gasto de hoje puxado: " + moeda(gasto) + ". Já entrou no Resumo.";
  } catch (err) { msg.textContent = "❌ Não deu: " + err.message; }
});

// Webhooks por gateway
function atualizarUrlWebhook(g) {
  const servidor = g.querySelector(".wh-servidor").value.trim().replace(/\/+$/, "");
  g.querySelector(".wh-url").value = servidor ? servidor + "/webhook/" + g.dataset.gateway : "";
}
document.querySelectorAll(".gateway").forEach((g) => {
  g.querySelector(".wh-servidor").addEventListener("input", () => atualizarUrlWebhook(g));
  g.querySelector(".btn-copiar").addEventListener("click", async () => {
    const url = g.querySelector(".wh-url").value;
    if (!url) { $("#msg-webhooks").textContent = "Preenche a URL do seu servidor primeiro."; return; }
    try { await navigator.clipboard.writeText(url); $("#msg-webhooks").textContent = "Link copiado ✔ Cola lá no gateway."; }
    catch { g.querySelector(".wh-url").select(); document.execCommand("copy"); $("#msg-webhooks").textContent = "Link copiado ✔"; }
  });
});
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
