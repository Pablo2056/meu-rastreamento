"use strict";
/* Atomic — só 3 negocinhos pequenos de hoje: meta diária, gasto/ROI e lucro.
   Sem tela grande: 3 cartões compactos no topo do Início + notificação fixa
   curtinha (uma linha) com os mesmos 3, que o Android mostra na tela de
   bloqueio. Atualiza quando os dados são puxados/renderizados com o app
   aberto. Números reais salvos neste celular; sem dado, mostra "—". */
(function () {
  const $ = (s) => document.querySelector(s);
  const CHAVE = "rastreamento-pablo-v1", CFG = "rastreamento-pablo-config-v1";
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || { vendas: [], gastos: [] }; } catch { return { vendas: [], gastos: [] }; } };
  const lerCfg = () => { try { return JSON.parse(localStorage.getItem(CFG)) || {}; } catch { return {}; } };
  const salvarCfg = (c) => localStorage.setItem(CFG, JSON.stringify(c));
  const soma = (a, f) => a.reduce((s, x) => s + Number(f(x) || 0), 0);
  const simbolo = (m) => m === "EUR" || m === "€" ? "€" : "R$";
  const fmt = (v, m) => simbolo(m) + " " + Math.abs(Number(v || 0)).toFixed(2).replace(".", ",");
  const fmtSinal = (v, m) => (v < 0 ? "-" : "") + fmt(v, m);
  const pct = (v) => v == null || !isFinite(v) ? "—" : v.toFixed(1).replace(".", ",") + "%";
  const mesmoDia = (iso, ref) => { const t = new Date(iso); return !isNaN(t) && t.getFullYear() === ref.getFullYear() && t.getMonth() === ref.getMonth() && t.getDate() === ref.getDate(); };
  // Ligada na versão antiga (Modo Bloqueio) continua ligada aqui.
  const notificacaoLigada = () => { const c = lerCfg(); return !!(c.miniNotificacao ?? c.bloqueioNotificacao); };

  // Números de HOJE, só do que está salvo (vendas do webhook + gasto do Meta).
  function numerosHoje() {
    const d = ler(), cfg = lerCfg(), regras = cfg.painel || {};
    const notif = (window.NotificacoesPablo ? NotificacoesPablo.comPadrao(cfg.notificacoes) : cfg.notificacoes || {});
    const agora = new Date();
    const vendasHoje = (d.vendas || []).filter((v) => mesmoDia(v.data, agora));
    const aprovadas = vendasHoje.filter((v) => (v.status || "aprovada") === "aprovada");
    const reembolsos = soma(vendasHoje.filter((v) => ["reembolso", "chargeback"].includes(v.status)), (v) => v.valor);
    const gastosHoje = (d.gastos || []).filter((g) => mesmoDia(g.data, agora));
    const faturamento = soma(aprovadas, (v) => v.valor);
    const gasto = soma(gastosHoje, (g) => g.valor);
    const taxas = faturamento * Number(regras.taxas || 0) / 100;
    const lucro = faturamento - gasto - taxas - reembolsos - Number(regras.custosApi || 0) / 30;
    const moeda = aprovadas[0]?.moeda || vendasHoje[0]?.moeda || "R$";
    const metaFat = Number(notif.metaFaturamento || 0);
    const metaVendas = Number(notif.metaVendas || 0);
    const meta = metaFat > 0
      ? { tipo: "faturamento", alvo: metaFat, feito: faturamento, pct: Math.min(100, faturamento / metaFat * 100) }
      : metaVendas > 0
        ? { tipo: "vendas", alvo: metaVendas, feito: aprovadas.length, pct: Math.min(100, aprovadas.length / metaVendas * 100) }
        : null;
    return { moeda, vendas: aprovadas.length, faturamento, gasto, temGasto: gastosHoje.length > 0,
      lucro, roi: gasto > 0 ? lucro / gasto * 100 : null, meta, metaFat };
  }

  // ---------- 3 cartões pequenos no topo do Início ----------
  function pintar() {
    const n = numerosHoje();
    const metaPct = $("#mini-meta-pct"); if (!metaPct) return n;
    metaPct.textContent = n.meta ? Math.round(n.meta.pct) + "%" : "—";
    $("#mini-meta-barra").style.width = (n.meta ? n.meta.pct : 0) + "%";
    $("#mini-meta-texto").textContent = !n.meta ? "toque pra definir"
      : n.meta.tipo === "faturamento" ? `${fmt(n.meta.feito, n.moeda)} de ${fmt(n.meta.alvo, n.moeda)}`
      : `${n.meta.feito} de ${n.meta.alvo} venda(s)`;
    $("#mini-gasto").textContent = n.temGasto ? fmt(n.gasto, n.moeda) : "—";
    $("#mini-roi").textContent = "ROI " + pct(n.roi);
    const lucroEl = $("#mini-lucro");
    lucroEl.textContent = (n.vendas || n.temGasto) ? fmtSinal(n.lucro, n.moeda) : "—";
    lucroEl.classList.toggle("negativo", n.lucro < 0 && (n.vendas || n.temGasto));
    $("#mini-vendas").textContent = n.vendas ? `${n.vendas} venda(s) hoje` : "hoje";
    pintarBotaoNotificacao();
    return n;
  }
  function pintarBotaoNotificacao() {
    const ligada = notificacaoLigada();
    const b = $("#btn-mini-notificacao");
    if (b) { b.textContent = ligada ? "🔔 Notificação pequena ligada — tocar pra desligar" : "🔔 Ligar notificação pequena"; b.setAttribute("aria-pressed", ligada); }
    const estado = $("#mini-notificacao-estado");
    if (estado) estado.textContent = ligada
      ? "Ligada: meta, gasto/ROI e lucro na tela de bloqueio. Atualiza quando o Atomic puxa dados."
      : "Desligada.";
    const acoes = $("#acoes-mini-estado");
    if (acoes) acoes.textContent = ligada ? "ligada · meta · gasto · lucro" : "desligada · meta · gasto · lucro";
  }

  // ---------- notificação fixa curtinha: só os 3 ----------
  let ultimaAssinatura = "";
  async function atualizarNotificacao(forcar) {
    if (!notificacaoLigada()) return false;
    if (!("Notification" in window) || Notification.permission !== "granted") return false;
    const n = numerosHoje();
    const titulo = `Atomic · Lucro ${(n.vendas || n.temGasto) ? fmtSinal(n.lucro, n.moeda) : "—"}`;
    const corpo = `🎯 Meta ${n.meta ? Math.round(n.meta.pct) + "%" : "—"} · 💸 Gasto ${n.temGasto ? fmt(n.gasto, n.moeda) : "—"} · ROI ${pct(n.roi)}`;
    const assinatura = titulo + "|" + corpo;
    if (!forcar && assinatura === ultimaAssinatura) return true; // sem mudança, não reposta
    ultimaAssinatura = assinatura;
    const opcoes = { body: corpo, icon: "icons/icon-192.png", badge: "icons/icon-192.png",
      tag: "atomic-mini", renotify: false, silent: true, requireInteraction: true,
      data: { url: "./index.html", tipo: "mini" } };
    try {
      const reg = await navigator.serviceWorker?.ready.catch(() => null);
      if (reg) {
        // Tira a notificação grande da versão antiga, se ainda estiver lá.
        (await reg.getNotifications({ tag: "atomic-bloqueio" })).forEach((x) => x.close());
        await reg.showNotification(titulo, opcoes);
      } else new Notification(titulo, opcoes);
      return true;
    } catch (_) { return false; }
  }
  async function desligarNotificacao() {
    const c = lerCfg(); c.miniNotificacao = false; delete c.bloqueioNotificacao; salvarCfg(c);
    ultimaAssinatura = "";
    try {
      const reg = await navigator.serviceWorker?.ready.catch(() => null);
      if (reg) for (const tag of ["atomic-mini", "atomic-bloqueio"])
        (await reg.getNotifications({ tag })).forEach((x) => x.close());
    } catch (_) {}
    pintarBotaoNotificacao();
  }
  async function alternarNotificacao() {
    if (notificacaoLigada()) { await desligarNotificacao(); return false; }
    const estado = $("#mini-notificacao-estado");
    if (!("Notification" in window)) { if (estado) estado.textContent = "Este navegador não suporta notificação."; return false; }
    if (Notification.permission !== "granted") await Notification.requestPermission();
    if (window.estadoNotificacao) estadoNotificacao();
    if (Notification.permission !== "granted") {
      if (estado) estado.textContent = "Notificação bloqueada: libera nas configurações do Android/navegador e toca de novo.";
      return false;
    }
    const c = lerCfg(); c.miniNotificacao = true; delete c.bloqueioNotificacao; salvarCfg(c);
    const ok = await atualizarNotificacao(true);
    pintarBotaoNotificacao();
    if (!ok && estado) estado.textContent = "Não deu pra mostrar a notificação agora. Tenta de novo.";
    return ok;
  }

  // ---------- meta diária: toque no cartãozinho ----------
  function salvarMeta() {
    const campo = $("#mini-meta-campo");
    const valor = Number(String(campo.value || "").replace(/\./g, "").replace(",", "."));
    if (!isFinite(valor) || valor < 0) { campo.focus(); return; }
    const c = lerCfg();
    c.notificacoes = { ...(window.NotificacoesPablo ? NotificacoesPablo.comPadrao(c.notificacoes) : c.notificacoes || {}), metaFaturamento: valor };
    salvarCfg(c);
    const nt = $("#nt-meta-fat"); if (nt) nt.value = valor;
    $("#mini-meta-form").hidden = true;
    pintar(); atualizarNotificacao(true);
  }

  // ---------- ligações ----------
  document.querySelector('[data-acao="mini-notificacao"]')?.addEventListener("click", async () => {
    const folha = $("#acoes-rapidas"), fundo = $("#acoes-fundo");
    if (folha) folha.hidden = true; if (fundo) fundo.hidden = true;
    await alternarNotificacao();
  });
  $("#btn-mini-notificacao")?.addEventListener("click", alternarNotificacao);
  $("#mini-meta")?.addEventListener("click", () => {
    const form = $("#mini-meta-form"), n = numerosHoje();
    form.hidden = !form.hidden;
    if (!form.hidden) { $("#mini-meta-campo").value = n.metaFat || ""; $("#mini-meta-campo").focus(); }
  });
  $("#mini-meta-salvar")?.addEventListener("click", salvarMeta);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    pintar(); atualizarNotificacao();
  });
  window.addEventListener("storage", () => { pintar(); atualizarNotificacao(); });

  pintar();
  // Se já estava ligada, refresca com os números salvos ao abrir o app.
  atualizarNotificacao();

  window.AtomicMini = { pintar, atualizarNotificacao, alternarNotificacao, numerosHoje };
  // Compatibilidade com o gancho antigo do painel.
  window.AtomicBloqueio = window.AtomicMini;
})();
