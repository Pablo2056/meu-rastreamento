"use strict";
// Regras das notificações personalizadas do Atomic.
// Usado pelo app (navegador) e pelo servidor (Node) — mesma mensagem nos dois.
(function (global) {
  const PADRAO = {
    venda: true,            // avisar a cada venda
    primeiraDoDia: true,    // mensagem especial na 1ª venda do dia
    meta: true,             // avisar quando bater a meta do dia
    resumoMeioDia: true,    // resumo da manhã
    horaMeioDia: "12:00",
    resumoFimDia: true,     // resumo do dia
    horaFimDia: "21:00",
    semVenda: true,         // avisar se ficar muito tempo sem vender
    horasSemVenda: 4,
    metaVendas: 10,         // meta de vendas por dia (0 = sem meta)
    metaFaturamento: 0,     // meta de faturamento por dia (0 = sem meta)
    vendaBoa: 50,           // a partir daqui a venda é "boa"
    vendaGrande: 100        // a partir daqui a venda é "grande"
  };

  function comPadrao(cfg) { return { ...PADRAO, ...(cfg || {}) }; }
  function dinheiro(v, moeda) {
    const simbolo = moeda === "EUR" ? "€" : moeda === "BRL" ? "R$" : (moeda || "R$");
    return simbolo + " " + Number(v || 0).toFixed(2).replace(".", ",");
  }
  function onde(venda) {
    const anuncio = venda.conteudo || venda.utm_content || "";
    const campanha = venda.campanha || venda.utm_campaign || "";
    if (anuncio && campanha) return `📣 Anúncio ${anuncio} · ${campanha}`;
    if (anuncio) return `📣 Anúncio ${anuncio}`;
    if (campanha) return `📣 Campanha ${campanha}`;
    return "";
  }
  // Linhas curtas, valor em destaque na primeira linha.
  function linhas(...partes) { return partes.filter(Boolean).join("\n"); }

  // Mensagem de venda personalizada por faixa de valor / momento do dia.
  // ctx: { vendasHoje, faturamentoHoje } JÁ contando esta venda.
  function mensagemVenda(venda, ctx, cfgBruta) {
    const cfg = comPadrao(cfgBruta);
    const valor = Number(venda.valor || 0);
    const destaque = `💵 ${dinheiro(valor, venda.moeda)}`;
    const oferta = `🛍️ ${venda.oferta || "Venda"}`;
    const origem = onde(venda);
    const hoje = ctx && ctx.vendasHoje
      ? `📅 Hoje: ${ctx.vendasHoje} venda(s) · ${dinheiro(ctx.faturamentoHoje, venda.moeda)}` : "";

    const bateuMetaVendas = cfg.metaVendas > 0 && ctx && ctx.vendasHoje >= cfg.metaVendas && ctx.vendasHoje - 1 < cfg.metaVendas;
    const bateuMetaFat = cfg.metaFaturamento > 0 && ctx && ctx.faturamentoHoje >= cfg.metaFaturamento &&
      (ctx.faturamentoHoje - valor) < cfg.metaFaturamento;
    if (cfg.meta && (bateuMetaVendas || bateuMetaFat)) {
      return { tipo: "meta", titulo: "Atomic · 🏆 Meta do dia batida!",
        texto: linhas(destaque, oferta, origem, "🎯 Você bateu a meta de hoje!", hoje) };
    }
    if (cfg.primeiraDoDia && ctx && ctx.vendasHoje === 1) {
      return { tipo: "primeira", titulo: "Atomic · 🌅 Primeira venda do dia!",
        texto: linhas(destaque, oferta, origem, "☀️ O dia começou bem, bora pra próxima!") };
    }
    if (valor >= cfg.vendaGrande) {
      return { tipo: "grande", titulo: "Atomic · 🔥 Venda grande!",
        texto: linhas(destaque, oferta, origem, "✨ Essa foi das boas!", hoje) };
    }
    if (valor >= cfg.vendaBoa) {
      return { tipo: "boa", titulo: "Atomic · 💰 Venda boa!",
        texto: linhas(destaque, oferta, origem, hoje) };
    }
    return { tipo: "venda", titulo: "Atomic · 💰 Venda nova!",
      texto: linhas(destaque, oferta, origem, hoje) };
  }

  // Resumo de meio-dia / fim do dia. stats: { vendas, faturamento, moeda, gasto }
  function mensagemResumo(tipo, stats, cfgBruta) {
    const cfg = comPadrao(cfgBruta);
    const s = stats || { vendas: 0, faturamento: 0 };
    const lucro = s.gasto != null ? `💵 Lucro: ${dinheiro(s.faturamento - s.gasto, s.moeda)}` : "";
    const meta = cfg.metaVendas > 0 ? `🎯 Meta: ${s.vendas}/${cfg.metaVendas} vendas` : "";
    if (tipo === "meio-dia") {
      return { tipo: "resumo-meio-dia", titulo: "Atomic · ☀️ Meio-dia: resumo da manhã",
        texto: s.vendas
          ? linhas(`💰 ${s.vendas} venda(s) · ${dinheiro(s.faturamento, s.moeda)}`, lucro, meta, "🚀 Bora pra tarde!")
          : linhas("Manhã sem venda ainda.", meta, "👀 Confere se o anúncio tá rodando.") };
    }
    return { tipo: "resumo-fim-dia", titulo: "Atomic · 🌙 Resumo do dia",
      texto: s.vendas
        ? linhas(`💰 ${s.vendas} venda(s) · ${dinheiro(s.faturamento, s.moeda)}`, lucro, meta)
        : linhas("Hoje não teve venda.", meta, "🌱 Amanhã a gente ajusta e tenta de novo.") };
  }

  function mensagemSemVenda(horas, ultimaVendaTexto) {
    return { tipo: "sem-venda", titulo: "Atomic · ⏰ Faz tempo sem venda",
      texto: linhas(`Já são ${horas}h sem vender.`,
        ultimaVendaTexto ? `🕐 Última venda: ${ultimaVendaTexto}` : "",
        "👀 Vale conferir anúncio, página e checkout.") };
  }

  const api = { PADRAO, comPadrao, mensagemVenda, mensagemResumo, mensagemSemVenda, dinheiro };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NotificacoesPablo = api;
})(typeof window !== "undefined" ? window : globalThis);
