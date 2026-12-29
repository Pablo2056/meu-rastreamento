"use strict";
/* Atomic — Modo Bloqueio.
   PWA pelo link NÃO cria widget de verdade na tela de bloqueio do Android.
   O mais perto possível, sem inventar: (1) tela cheia dentro do app com
   relógio, meta diária, gasto, ROI e lucro de hoje; (2) notificação fixa
   opcional (service worker) com os mesmos números, que o Android mostra na
   tela de bloqueio e que atualiza quando os dados são puxados/renderizados
   com o app aberto. Toque na notificação abre o Atomic no Modo Bloqueio. */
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

  // Números de HOJE, só do que está salvo neste celular (vendas do webhook +
  // gasto puxado do Meta). Nada inventado: sem dado, mostra "—".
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
    return { agora, moeda, vendas: aprovadas.length, faturamento, gasto, temGasto: gastosHoje.length > 0,
      lucro, roi: gasto > 0 ? lucro / gasto * 100 : null,
      roas: gasto > 0 ? faturamento / gasto : null, meta, metaFat,
      atualizado: cfg.fbAtualizado || "", periodoGasto: cfg.fbPeriodo || "" };
  }

  function textoMeta(n) {
    if (!n.meta) return "sem meta diária definida";
    if (n.meta.tipo === "faturamento")
      return `${fmt(n.meta.feito, n.moeda)} de ${fmt(n.meta.alvo, n.moeda)} · faltam ${fmt(Math.max(0, n.meta.alvo - n.meta.feito), n.moeda)}`;
    return `${n.meta.feito} de ${n.meta.alvo} venda(s)`;
  }

  // ---------- tela cheia ----------
  let aberto = false, relogio = null, refresco = null, wakeLock = null;
  function pintar() {
    const n = numerosHoje();
    const hora = n.agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const data = n.agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    $("#blq-hora").textContent = hora;
    $("#blq-data").textContent = data.charAt(0).toUpperCase() + data.slice(1);
    $("#blq-meta-pct").textContent = n.meta ? Math.round(n.meta.pct) + "%" : "—";
    $("#blq-meta-barra").style.width = (n.meta ? n.meta.pct : 0) + "%";
    $("#blq-meta-texto").textContent = "🎯 Meta diária: " + textoMeta(n);
    $("#blq-gasto").textContent = n.temGasto ? fmt(n.gasto, n.moeda) : "—";
    $("#blq-roi").textContent = pct(n.roi);
    $("#blq-lucro").textContent = (n.vendas || n.temGasto) ? fmtSinal(n.lucro, n.moeda) : "—";
    $("#blq-lucro").classList.toggle("negativo", n.lucro < 0 && (n.vendas || n.temGasto));
    $("#blq-fat").textContent = n.vendas ? `${n.vendas} venda(s) · fat. ${fmt(n.faturamento, n.moeda)}` : "nenhuma venda aprovada hoje ainda";
    const att = n.atualizado ? new Date(n.atualizado) : null;
    $("#blq-atualizado").textContent = att && !isNaN(att)
      ? "Gasto puxado do Meta às " + att.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + (n.periodoGasto && n.periodoGasto !== "hoje" ? ` (período: ${n.periodoGasto})` : "")
      : "Gasto ainda não puxado do Meta hoje";
    pintarBotaoNotificacao();
    return n;
  }
  function pintarBotaoNotificacao() {
    const ligada = !!lerCfg().bloqueioNotificacao;
    const b = $("#blq-btn-notificacao");
    if (b) { b.textContent = ligada ? "🔔 Notificação fixa ligada — tocar pra desligar" : "🔔 Ativar na tela de bloqueio (notificação fixa)"; b.setAttribute("aria-pressed", ligada); }
    const estado = $("#blq-notificacao-estado");
    if (estado) estado.textContent = ligada
      ? "Ligada: fica na tela de bloqueio e atualiza quando o Atomic puxa dados. Toque nela pra abrir aqui."
      : "Desligada.";
  }
  async function abrir() {
    aberto = true;
    $("#modo-bloqueio").hidden = false;
    document.body.classList.add("bloqueio-aberto");
    pintar();
    clearInterval(relogio); relogio = setInterval(pintar, 1000);
    clearInterval(refresco); refresco = setInterval(() => { pintar(); atualizarNotificacao(); }, 60 * 1000);
    try { await document.documentElement.requestFullscreen?.(); } catch (_) {}
    try { wakeLock = await navigator.wakeLock?.request("screen"); } catch (_) {}
  }
  async function fechar() {
    aberto = false;
    $("#modo-bloqueio").hidden = true;
    document.body.classList.remove("bloqueio-aberto");
    clearInterval(relogio); clearInterval(refresco);
    try { await wakeLock?.release(); } catch (_) {} wakeLock = null;
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (_) {}
    if (location.hash === "#bloqueio") history.replaceState(null, "", location.pathname + location.search);
  }

  // ---------- notificação fixa (service worker) ----------
  let ultimaAssinatura = "";
  async function atualizarNotificacao(forcar) {
    if (!lerCfg().bloqueioNotificacao) return false;
    if (!("Notification" in window) || Notification.permission !== "granted") return false;
    const n = numerosHoje();
    const titulo = `Atomic hoje · Lucro ${(n.vendas || n.temGasto) ? fmtSinal(n.lucro, n.moeda) : "—"}`;
    const corpo = [
      `🎯 Meta: ${n.meta ? Math.round(n.meta.pct) + "% · " + textoMeta(n) : "sem meta definida"}`,
      `💸 Gasto: ${n.temGasto ? fmt(n.gasto, n.moeda) : "—"} · ROI: ${pct(n.roi)}`,
      `🛒 ${n.vendas} venda(s) · fat. ${n.vendas ? fmt(n.faturamento, n.moeda) : "—"}`
    ].join("\n");
    const assinatura = titulo + "|" + corpo;
    if (!forcar && assinatura === ultimaAssinatura) return true; // sem mudança, não reposta
    ultimaAssinatura = assinatura;
    const opcoes = { body: corpo, icon: "icons/icon-192.png", badge: "icons/icon-192.png",
      tag: "atomic-bloqueio", renotify: false, silent: true, requireInteraction: true,
      data: { url: "./index.html#bloqueio", tipo: "bloqueio" } };
    try {
      const reg = await navigator.serviceWorker?.ready.catch(() => null);
      if (reg) await reg.showNotification(titulo, opcoes);
      else new Notification(titulo, opcoes);
      return true;
    } catch (_) { return false; }
  }
  async function desligarNotificacao() {
    const c = lerCfg(); c.bloqueioNotificacao = false; salvarCfg(c);
    ultimaAssinatura = "";
    try {
      const reg = await navigator.serviceWorker?.ready.catch(() => null);
      const lista = reg ? await reg.getNotifications({ tag: "atomic-bloqueio" }) : [];
      lista.forEach((x) => x.close());
    } catch (_) {}
    pintarBotaoNotificacao();
  }
  async function alternarNotificacao() {
    if (lerCfg().bloqueioNotificacao) { await desligarNotificacao(); return; }
    const estado = $("#blq-notificacao-estado");
    if (!("Notification" in window)) { if (estado) estado.textContent = "Este navegador não suporta notificação."; return; }
    if (Notification.permission !== "granted") await Notification.requestPermission();
    if (window.estadoNotificacao) estadoNotificacao();
    if (Notification.permission !== "granted") {
      if (estado) estado.textContent = "Notificação bloqueada: libera nas configurações do Android/navegador e toca de novo.";
      return;
    }
    const c = lerCfg(); c.bloqueioNotificacao = true; salvarCfg(c);
    const ok = await atualizarNotificacao(true);
    pintarBotaoNotificacao();
    if (!ok && estado) estado.textContent = "Não deu pra mostrar a notificação agora. Tenta de novo.";
  }

  // ---------- meta diária editável aqui mesmo ----------
  function salvarMeta() {
    const campo = $("#blq-meta-campo");
    const valor = Number(String(campo.value || "").replace(/\./g, "").replace(",", "."));
    if (!isFinite(valor) || valor < 0) { campo.focus(); return; }
    const c = lerCfg();
    c.notificacoes = { ...(window.NotificacoesPablo ? NotificacoesPablo.comPadrao(c.notificacoes) : c.notificacoes || {}), metaFaturamento: valor };
    salvarCfg(c);
    const nt = $("#nt-meta-fat"); if (nt) nt.value = valor;
    $("#blq-meta-form").hidden = true;
    pintar(); atualizarNotificacao(true);
  }

  // ---------- ligações ----------
  document.querySelector('[data-acao="bloqueio"]')?.addEventListener("click", () => {
    const folha = $("#acoes-rapidas"), fundo = $("#acoes-fundo");
    if (folha) folha.hidden = true; if (fundo) fundo.hidden = true;
    abrir();
  });
  $("#btn-abrir-bloqueio-ajustes")?.addEventListener("click", abrir);
  $("#blq-fechar")?.addEventListener("click", fechar);
  $("#blq-btn-notificacao")?.addEventListener("click", alternarNotificacao);
  $("#blq-editar-meta")?.addEventListener("click", () => {
    const form = $("#blq-meta-form"), n = numerosHoje();
    form.hidden = !form.hidden;
    if (!form.hidden) { $("#blq-meta-campo").value = n.metaFat || ""; $("#blq-meta-campo").focus(); }
  });
  $("#blq-meta-salvar")?.addEventListener("click", salvarMeta);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && aberto) fechar(); });
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    if (aberto) { pintar(); try { wakeLock = await navigator.wakeLock?.request("screen"); } catch (_) {} }
    atualizarNotificacao();
  });
  window.addEventListener("storage", () => { if (aberto) pintar(); atualizarNotificacao(); });
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.tipo === "abrir-bloqueio") abrir(); });

  // Toque na notificação / atalho do ícone abre direto aqui.
  if (location.hash === "#bloqueio") abrir();
  // Se já estava ligada, refresca com os números salvos ao abrir o app.
  atualizarNotificacao();

  window.AtomicBloqueio = { abrir, fechar, pintar, atualizarNotificacao, numerosHoje };
})();
