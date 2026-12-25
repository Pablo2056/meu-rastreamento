"use strict";
// Regras das notificações personalizadas do Meu Rastreamento.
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
    if (anuncio && campanha) return ` · anúncio ${anuncio} (${campanha})`;
    if (anuncio) return ` · anúncio ${anuncio}`;
    if (campanha) return ` · campanha ${campanha}`;
    return "";
  }

  // Mensagem de venda personalizada por faixa de valor / momento do dia.
  // ctx: { vendasHoje, faturamentoHoje } JÁ contando esta venda.
  function mensagemVenda(venda, ctx, cfgBruta) {
    const cfg = comPadrao(cfgBruta);
    const valor = Number(venda.valor || 0);
    const base = `${venda.oferta || "Venda"} — ${dinheiro(valor, venda.moeda)}${onde(venda)}`;
    const hoje = ctx && ctx.vendasHoje ? ` Hoje: ${ctx.vendasHoje} venda(s), ${dinheiro(ctx.faturamentoHoje, venda.moeda)}.` : "";

    const bateuMetaVendas = cfg.metaVendas > 0 && ctx && ctx.vendasHoje >= cfg.metaVendas && ctx.vendasHoje - 1 < cfg.metaVendas;
    const bateuMetaFat = cfg.metaFaturamento > 0 && ctx && ctx.faturamentoHoje >= cfg.metaFaturamento &&
      (ctx.faturamentoHoje - valor) < cfg.metaFaturamento;
    if (cfg.meta && (bateuMetaVendas || bateuMetaFat)) {
      return { tipo: "meta", titulo: "🏆 Meta do dia batida!",
        texto: `${base}. Você bateu a meta de hoje.${hoje}` };
    }
    if (cfg.primeiraDoDia && ctx && ctx.vendasHoje === 1) {
      return { tipo: "primeira", titulo: "🌅 Primeira venda do dia!",
        texto: `${base}. O dia começou bem, bora pra próxima!` };
    }
    if (valor >= cfg.vendaGrande) {
      return { tipo: "grande", titulo: "🔥 Venda grande!",
        texto: `${base}. Essa foi das boas!${hoje}` };
    }
    if (valor >= cfg.vendaBoa) {
      return { tipo: "boa", titulo: "💰 Venda boa!",
        texto: `${base}.${hoje}` };
    }
    return { tipo: "venda", titulo: "💰 Venda nova!", texto: `${base}.${hoje}` };
  }

  // Resumo de meio-dia / fim do dia. stats: { vendas, faturamento, moeda, gasto }
  function mensagemResumo(tipo, stats, cfgBruta) {
    const cfg = comPadrao(cfgBruta);
    const s = stats || { vendas: 0, faturamento: 0 };
    const lucro = s.gasto != null ? ` Lucro: ${dinheiro(s.faturamento - s.gasto, s.moeda)}.` : "";
    const meta = cfg.metaVendas > 0 ? ` Meta: ${s.vendas}/${cfg.metaVendas} vendas.` : "";
    if (tipo === "meio-dia") {
      return { tipo: "resumo-meio-dia", titulo: "☀️ Meio-dia: resumo da manhã",
        texto: s.vendas
          ? `Até agora: ${s.vendas} venda(s), ${dinheiro(s.faturamento, s.moeda)}.${lucro}${meta} Bora pra tarde!`
          : `Manhã sem venda ainda.${meta} Confere se o anúncio tá rodando.` };
    }
    return { tipo: "resumo-fim-dia", titulo: "🌙 Resumo do dia",
      texto: s.vendas
        ? `Hoje fechou com ${s.vendas} venda(s), ${dinheiro(s.faturamento, s.moeda)}.${lucro}${meta}`
        : `Hoje não teve venda.${meta} Amanhã a gente ajusta e tenta de novo.` };
  }

  function mensagemSemVenda(horas, ultimaVendaTexto) {
    return { tipo: "sem-venda", titulo: "⏰ Faz tempo sem venda",
      texto: `Já são ${horas}h sem vender${ultimaVendaTexto ? ` (última: ${ultimaVendaTexto})` : ""}. Vale conferir anúncio, página e checkout.` };
  }

  const api = { PADRAO, comPadrao, mensagemVenda, mensagemResumo, mensagemSemVenda, dinheiro };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NotificacoesPablo = api;
})(typeof window !== "undefined" ? window : globalThis);
