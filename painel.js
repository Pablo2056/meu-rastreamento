"use strict";
/* Atomic — telas/funções inspiradas na estrutura do painel de referência:
   filtros, meta do mês, atalhos, métricas, insights, funil, campanhas,
   vendas por status e horários/criativos. Sem login: abre direto no painel. Sem dados de terceiros. */
(function () {
  const $ = (s) => document.querySelector(s);
  const CHAVE = "rastreamento-pablo-v1", CFG = "rastreamento-pablo-config-v1";
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || { vendas: [], gastos: [] }; } catch { return { vendas: [], gastos: [] }; } };
  const lerCfg = () => { try { return JSON.parse(localStorage.getItem(CFG)) || {}; } catch { return {}; } };
  const salvarCfg = (c) => localStorage.setItem(CFG, JSON.stringify(c));
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (v, m) => (m || "R$") + " " + Number(v || 0).toFixed(2).replace(".", ",");
  const pct = (v) => v == null || !isFinite(v) ? "—" : v.toFixed(1).replace(".", ",") + "%";
  const vezes = (v) => v == null || !isFinite(v) ? "—" : v.toFixed(2).replace(".", ",") + "x";
  const soma = (a, f) => a.reduce((s, x) => s + Number(f(x) || 0), 0);
  const statusDe = (v) => v.status || "aprovada";
  const platDe = (v) => v.plataforma || ({ "Acervo do Marceneiro": "Hotmart", "PsicoMapa": "Wiven", "Refrigeração na Prática": "Lastlink" }[v.oferta] || "Outra");

  const filtros = Object.assign({ periodo: "hoje", plataforma: "todas", produto: "todos", inicio: "", fim: "" }, lerCfg().filtros || {});
  let abaCamp = "campanhas", buscaCamp = "", soAtivos = false, statusVenda = "todas", selCampanha = null, selConjunto = null;
  const COLUNAS = [["veiculacao","Veiculação"],["gasto","Gasto"],["lucro","Lucro"],["roas","ROAS"],["vendas","Vendas"],["cpa","CPA"],["faturamento","Faturamento"],["diagnostico","Diagnóstico"],["margem","Margem"],["roi","ROI"],["ctr","CTR"],["cpc","CPC"],["cpm","CPM"],["frequencia","Frequência"],["hook","Hook"],["cliques","Cliques"],["pagina","Página"],["checkout","Checkout (IC)"],["custoIc","Custo/IC"],["paginaIc","Página→IC"],["convPagina","Conv. página"],["orderbumps","Order bumps"],["upsells","Upsells"]];

  function salvarFiltros() { const c = lerCfg(); c.filtros = filtros; salvarCfg(c); }
  function intervalo() {
    const agora = new Date(), dia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const hoje0 = dia(agora), fim = new Date(hoje0); fim.setDate(fim.getDate() + 1);
    if (filtros.periodo === "ontem") { const i = new Date(hoje0); i.setDate(i.getDate() - 1); return [i, hoje0]; }
    if (["7","14","30"].includes(filtros.periodo)) { const i = new Date(hoje0); i.setDate(i.getDate() - Number(filtros.periodo) + 1); return [i, fim]; }
    if (filtros.periodo === "mes") return [new Date(agora.getFullYear(), agora.getMonth(), 1), fim];
    if (filtros.periodo === "personalizado" && filtros.inicio && filtros.fim)
      return [new Date(filtros.inicio + "T00:00:00"), new Date(filtros.fim + "T23:59:59")];
    return [hoje0, fim];
  }
  const noPeriodo = (x, ini, fim) => { const t = new Date(x.data); return !isNaN(t) && t >= ini && t < fim; };

  // Animaçãozinha ao tocar: ondulação leve em qualquer botão, sem travar.
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    const onda = document.createElement("span"); onda.className = "onda-toque";
    onda.style.width = onda.style.height = d + "px";
    onda.style.left = (e.clientX - r.left - d / 2) + "px";
    onda.style.top = (e.clientY - r.top - d / 2) + "px";
    b.appendChild(onda); setTimeout(() => onda.remove(), 480);
  }, { passive: true });

  function chips() {
    const periodos = [["hoje","Hoje"],["ontem","Ontem"],["7","7 dias"],["14","14 dias"],["30","30 dias"],["mes","Mês"],["personalizado","Personalizado"]];
    $("#chips-periodo").innerHTML = periodos.map(([v, r]) =>
      `<button type="button" class="chip ${filtros.periodo === v ? "ativo" : ""}" data-periodo="${v}">${r}</button>`).join("");
    $("#filtros-data").hidden = filtros.periodo !== "personalizado";
    $("#data-inicio").value = filtros.inicio; $("#data-fim").value = filtros.fim;
    const PLATAFORMAS = [["todas","Todas as plataformas"],["Cakto","Cakto"],["Wiven","Wiven"],["Lastlink","Lastlink"],["Hotmart","Hotmart"],["Outra","Outra"]];
    const PRODUTOS = [["todos","Todos os produtos"],["Acervo do Marceneiro","Acervo do Marceneiro"],["PsicoMapa","PsicoMapa"],["Refrigeração na Prática","Refrigeração na Prática"],["Outra","Outra"]];
    $("#seletor-plataforma-valor").textContent = (PLATAFORMAS.find(([v]) => v === filtros.plataforma) || PLATAFORMAS[0])[1].replace("Todas as plataformas", "Todas");
    $("#seletor-produto-valor").textContent = (PRODUTOS.find(([v]) => v === filtros.produto) || PRODUTOS[0])[1].replace("Todos os produtos", "Todos");
    document.querySelectorAll("[data-periodo]").forEach((b) => { b.setAttribute("aria-pressed", filtros.periodo === b.dataset.periodo); b.onclick = () => {
      filtros.periodo = b.dataset.periodo;
      if (filtros.periodo === "personalizado" && (!filtros.inicio || !filtros.fim)) {
        const iso = (d) => d.toISOString().slice(0, 10), hojeD = new Date(), iniD = new Date(); iniD.setDate(iniD.getDate() - 6);
        filtros.inicio = iso(iniD); filtros.fim = iso(hojeD);
      }
      salvarFiltros(); render(ler());
    }; });
    const fecharSeletor = () => { $("#seletor-folha").hidden = true; $("#seletor-fundo").hidden = true; };
    const abrirSeletor = (titulo, opcoes, atual, aoEscolher) => {
      $("#seletor-titulo").textContent = titulo;
      $("#seletor-opcoes").innerHTML = opcoes.map(([v, r]) =>
        `<button type="button" class="${atual === v ? "opcao-escolhida" : ""}" data-opcao="${esc(v)}">${esc(r)}${atual === v ? "<small>✓</small>" : ""}</button>`).join("")
        + `<button type="button" class="acoes-fechar" data-opcao-fechar>Fechar</button>`;
      $("#seletor-fundo").hidden = false; $("#seletor-folha").hidden = false;
      $("#seletor-fundo").onclick = fecharSeletor;
      $("#seletor-opcoes").querySelectorAll("[data-opcao]").forEach((b) => b.onclick = () => { fecharSeletor(); aoEscolher(b.dataset.opcao); });
      $("#seletor-opcoes").querySelector("[data-opcao-fechar]").onclick = fecharSeletor;
    };
    $("#seletor-plataforma").onclick = () => abrirSeletor("Qual plataforma?", PLATAFORMAS, filtros.plataforma, (v) => { filtros.plataforma = v; salvarFiltros(); render(ler()); });
    $("#seletor-produto").onclick = () => abrirSeletor("Qual produto?", PRODUTOS, filtros.produto, (v) => {
      filtros.produto = v; salvarFiltros();
      $("#seletor-oferta").value = filtros.produto === "todos" ? "__todas" : filtros.produto; render(ler());
    });
  }

  function agrupar(vendas, fn) {
    const m = new Map();
    for (const v of vendas) { const k = fn(v) || "—"; const a = m.get(k) || { qtd: 0, total: 0, moeda: v.moeda }; a.qtd++; a.total += Number(v.valor || 0); m.set(k, a); }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total);
  }
  const linhasGrupo = (vendas, fn) => {
    const g = agrupar(vendas, fn);
    return g.length ? g.map(([k, a]) => `<div class="linha-item"><div>${esc(k)}<small>${a.qtd} venda(s)</small></div><b>${fmt(a.total, a.moeda)}</b></div>`).join("")
      : `<p class="sub">Sem vendas aprovadas no período.</p>`;
  };

  function render(d) {
    d = d || ler();
    const cfg = lerCfg(), regras = cfg.painel || {};
    chips();
    const h = new Date().getHours();
    $("#saudacao").textContent = (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + ",";
    $("#saudacao-nome").textContent = "Pablo";

    const [ini, fim] = intervalo();
    const dur = fim - ini, iniAnt = new Date(ini - dur);
    const filtraV = (lista, a, b) => lista.filter((v) => noPeriodo(v, a, b)
      && (filtros.plataforma === "todas" || platDe(v) === filtros.plataforma)
      && (filtros.produto === "todos" || v.oferta === filtros.produto));
    const vendas = filtraV(d.vendas || [], ini, fim);
    const aprovadas = vendas.filter((v) => statusDe(v) === "aprovada");
    const vendasAnt = filtraV(d.vendas || [], iniAnt, ini);
    const anteriores = vendasAnt.filter((v) => statusDe(v) === "aprovada");
    const campanhasVendas = new Set(aprovadas.map((v) => v.campanha).filter(Boolean));
    const gastos = (d.gastos || []).filter((g) => noPeriodo(g, ini, fim)
      && (filtros.produto === "todos" || campanhasVendas.has(g.campanha) || String(g.origem || "").startsWith("meta")));
    const moeda = aprovadas[0]?.moeda || (filtros.produto === "Acervo do Marceneiro" ? "€" : "R$");
    const faturamento = soma(aprovadas, (v) => v.valor);
    const fatAnterior = soma(anteriores, (v) => v.valor);
    const gasto = soma(gastos, (g) => g.valor);
    const taxas = faturamento * Number(regras.taxas || 0) / 100;
    const reembolsos = soma(vendas.filter((v) => ["reembolso","chargeback"].includes(statusDe(v))), (v) => v.valor);
    const lucro = faturamento - gasto - taxas - reembolsos - Number(regras.custosApi || 0) / 30;
    const cliques = soma(gastos, (g) => g.cliques), impressoes = soma(gastos, (g) => g.impressoes);
    const visitas = soma(gastos, (g) => g.visitas), ics = soma(gastos, (g) => g.ics);
    const gastoAnterior = soma((d.gastos || []).filter((g) => noPeriodo(g, iniAnt, ini)), (g) => g.valor);
    const reembAnterior = soma(vendasAnt.filter((v) => ["reembolso","chargeback"].includes(statusDe(v))), (v) => v.valor);
    const lucroAnterior = fatAnterior - gastoAnterior - fatAnterior * Number(regras.taxas || 0) / 100 - reembAnterior;
    window.__atomicResumo = { moeda, faturamento, fatAnterior, gasto, gastoAnterior, lucro, lucroAnterior,
      vendas: aprovadas.length, vendasAnt: anteriores.length,
      ticket: aprovadas.length ? faturamento / aprovadas.length : null,
      ticketAnt: anteriores.length ? fatAnterior / anteriores.length : null };
    const pendentes = vendas.filter((v) => statusDe(v) === "pendente");
    const front = aprovadas.filter((v) => (v.tipo || "front") === "front");
    const bumps = aprovadas.filter((v) => v.tipo === "orderbump"), upsells = aprovadas.filter((v) => v.tipo === "upsell");

    // Hero + ticket com os filtros (aprovadas)
    const heroTitulo = document.querySelector(".hero-titulo");
    if (heroTitulo) heroTitulo.innerHTML = `<span class="hero-icone">↗</span> ${lucro < 0 ? "Prejuízo" : "Lucro"} no período`;
    $("#m-lucro-moeda").textContent = moeda;
    $("#m-lucro").textContent = (aprovadas.length || gastos.length) ? (lucro < 0 ? "-" : "") + Math.abs(lucro).toFixed(2).replace(".", ",") : "—";
    $("#m-margem").textContent = faturamento > 0 ? pct(lucro / faturamento * 100) : "—";
    $("#m-roas").textContent = gasto > 0 ? vezes(faturamento / gasto) : "—";
    $("#m-roi").textContent = gasto > 0 ? pct(lucro / gasto * 100) : "—";
    $("#m-faturamento").textContent = aprovadas.length ? fmt(faturamento, moeda) : "—";
    $("#topo-oferta-info").textContent = `${aprovadas.length} venda(s) aprovada(s) · ${aprovadas.length ? fmt(faturamento, moeda) : "—"} · ${filtros.plataforma === "todas" ? "todas as plataformas" : filtros.plataforma}`;
    $("#t-lucro").textContent = (aprovadas.length || gastos.length) ? (lucro >= 0 ? "+" : "-") + fmt(Math.abs(lucro), moeda) : "—";
    $("#t-lucro").style.color = lucro < 0 ? "#fda4af" : "";
    $("#t-receita").textContent = aprovadas.length ? fmt(faturamento - taxas, moeda) : "—";
    $("#t-investimento").textContent = gastos.length ? fmt(gasto, moeda) : "—";
    $("#t-roi").textContent = gasto > 0 ? vezes(faturamento / gasto) : "—";
    $("#t-cpa").textContent = front.length && gasto > 0 ? fmt(gasto / front.length, moeda) : "—";
    $("#t-vendas").textContent = aprovadas.length ? front.length : "—";
    $("#t-ticket").textContent = aprovadas.length ? fmt(faturamento / aprovadas.length, moeda) : "—";

    // Anúncios agregados (gasto + vendas por utm_content)
    const anuncios = new Map();
    for (const g of gastos) {
      const k = g.conteudo || g.campanha || "sem anúncio";
      const a = anuncios.get(k) || { nome: k, campanha: g.campanha, conjunto: g.conjunto || "", gasto: 0, cliques: 0, impressoes: 0, visitas: 0, ics: 0, hook: 0, retencao: 0, ativo: g.ativo !== false, vendas: 0, faturamento: 0, bumps: 0, upsells: 0 };
      a.gasto += Number(g.valor || 0); a.cliques += Number(g.cliques || 0); a.impressoes += Number(g.impressoes || 0);
      a.visitas += Number(g.visitas || 0); a.ics += Number(g.ics || 0);
      a.hook = Math.max(a.hook, Number(g.hook || 0)); a.retencao = Math.max(a.retencao, Number(g.retencao || 0));
      anuncios.set(k, a);
    }
    for (const v of aprovadas) {
      const k = v.conteudo || "sem anúncio";
      const a = anuncios.get(k) || { nome: k, campanha: v.campanha, conjunto: "", gasto: 0, cliques: 0, impressoes: 0, visitas: 0, ics: 0, hook: 0, retencao: 0, ativo: true, vendas: 0, faturamento: 0, bumps: 0, upsells: 0 };
      a.vendas++; a.faturamento += Number(v.valor || 0);
      if (v.tipo === "orderbump") a.bumps++; if (v.tipo === "upsell") a.upsells++;
      anuncios.set(k, a);
    }
    const listaAnuncios = [...anuncios.values()].map((a) => { const lucroA = a.faturamento - a.gasto;
      return { ...a, lucro: lucroA,
      diagnostico: a.gasto === 0 && a.vendas === 0 ? "Pouco dado" : lucroA > 0 ? "No lucro" : a.vendas === 0 ? "Gastou sem vender" : "Prejuízo" }; })
      .sort((x, y) => y.gasto - x.gasto);
    const comLucro = listaAnuncios.filter((a) => a.lucro > 0);
    const semVender = listaAnuncios.filter((a) => a.gasto > 0 && a.vendas === 0);

    // Meta do mês (mês atual, todas as aprovadas)
    const mesIni = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const fatMes = soma((d.vendas || []).filter((v) => statusDe(v) === "aprovada" && new Date(v.data) >= mesIni), (v) => v.valor);
    const metaMes = Number(regras.metaMes || 0);
    const pctMeta = metaMes > 0 ? Math.min(100, fatMes / metaMes * 100) : 0;

    const porHora = Array.from({ length: 24 }, () => 0);
    aprovadas.forEach((v) => { const t = new Date(v.data); if (!isNaN(t)) porHora[t.getHours()]++; });
    const maxHora = Math.max(...porHora, 0);
    const gastoHora = Array.from({ length: 24 }, () => 0), receitaHora = Array.from({ length: 24 }, () => 0);
    gastos.forEach((g) => { const t = new Date(g.data); if (!isNaN(t)) gastoHora[t.getHours()] += Number(g.valor || 0); });
    aprovadas.forEach((v) => { const t = new Date(v.data); if (!isNaN(t)) receitaHora[t.getHours()] += Number(v.valor || 0); });

    const etapas = [["Cliques no link", cliques], ["Vis. página", visitas], ["Checkouts (IC)", ics], ["Vendas inic.", vendas.length], ["Vendas aprov.", aprovadas.length]];
    const baseFunil = Math.max(cliques, visitas, ics, vendas.length, aprovadas.length, 0);

    $("#painel-inicio").innerHTML = `
      <div class="cartao"><div class="meta-mes">
        <div class="anel" style="--p:${pctMeta.toFixed(0)}"><span>${metaMes > 0 ? pctMeta.toFixed(0) + "%" : "—"}</span></div>
        <div><p class="sub" style="margin:0">Meta do mês</p><strong style="font-size:21px">${fmt(fatMes, moeda)}</strong>
        <p class="sub">${metaMes > 0 ? `de ${fmt(metaMes, moeda)} · faltam ${fmt(Math.max(0, metaMes - fatMes), moeda)}` : "Defina a meta em Ajustes → Regras e metas"}</p></div>
      </div></div>
      <div class="cartao"><h2>Atalhos</h2><div class="atalhos" style="margin-top:12px">
        <button type="button" class="atalho" data-atalho="anuncios"><span>📣</span>Campanhas</button>
        <button type="button" class="atalho" data-atalho="ofertas"><span>🛒</span>Vendas</button>
        <button type="button" class="atalho" data-atalho="funil"><span>⏳</span>Funil</button>
        <button type="button" class="atalho" data-atalho="regras"><span>⭐</span>Regras</button>
      </div></div>
      <div class="grade-metricas">
        <div class="metrica"><span>Faturamento líquido</span><strong>${aprovadas.length ? fmt(faturamento - taxas, moeda) : "—"}</strong><small>${fatAnterior > 0 ? pct((faturamento - fatAnterior) / fatAnterior * 100) + " vs período anterior" : "sem período anterior pra comparar"}</small></div>
        <div class="metrica"><span>Gasto com anúncios</span><strong>${gastos.length ? fmt(gasto, moeda) : "—"}</strong><small>${cliques} clique(s) · CTR ${impressoes > 0 ? pct(cliques / impressoes * 100) : "—"}</small></div>
        <div class="metrica"><span>Custos de API</span><strong>${fmt(Number(regras.custosApi || 0), moeda)}</strong><small>Defina o gasto mensal em Ajustes</small></div>
        <div class="metrica"><span>Taxas das plataformas</span><strong>${fmt(taxas, moeda)}</strong><small>${Number(regras.taxas || 0)}% · defina em Ajustes</small></div>
        <div class="metrica"><span>Taxa de aprovação</span><strong>${vendas.length ? pct(aprovadas.length / vendas.length * 100) : "—"}</strong><small>${aprovadas.length} de ${vendas.length} venda(s)</small></div>
        <div class="metrica"><span>Pendentes</span><strong>${pendentes.length ? fmt(soma(pendentes, (v) => v.valor), moeda) : "—"}</strong><small>${pendentes.length} aguardando pagamento</small></div>
        <div class="metrica"><span>Reembolsos + chargeback</span><strong>${fmt(reembolsos, moeda)}</strong><small>${vendas.filter((v) => ["reembolso","chargeback"].includes(statusDe(v))).length} caso(s)</small></div>
        <div class="metrica"><span>Order bumps · Upsells</span><strong>${bumps.length} · ${upsells.length}</strong><small>${fmt(soma(bumps, (v) => v.valor) + soma(upsells, (v) => v.valor), moeda)} extras</small></div>
        <div class="metrica"><span>Custo por página</span><strong>${visitas > 0 ? fmt(gasto / visitas, moeda) : "—"}</strong><small>${visitas} visita(s)</small></div>
        <div class="metrica"><span>Custo por clique</span><strong>${cliques > 0 ? fmt(gasto / cliques, moeda) : "—"}</strong><small>${impressoes} impressão(ões)</small></div>
      </div>
      <div class="cartao"><h2>O que olhar agora</h2><p class="sub">Pouca venda ainda engana: olhe pelo menos 3 dias antes de decidir.</p>
        <div class="insight verde"><small>CADA VENDA PODE CUSTAR ATÉ</small><strong>${Number(regras.cpaMax || 0) > 0 ? fmt(Number(regras.cpaMax), moeda) : "—"}</strong><p>${Number(regras.cpaMax || 0) > 0 ? "Acima disso, o anúncio come seu lucro." : "Defina o CPA máximo em Ajustes → Regras e metas."}</p></div>
        <div class="insight verde"><small>ANÚNCIOS QUE DÃO LUCRO</small><p style="margin-top:8px">${comLucro.length ? comLucro.map((a) => `${esc(a.nome)} · ${fmt(a.lucro, moeda)}`).join("<br>") : "Nenhum anúncio no lucro neste período ainda."}</p></div>
        <div class="insight vermelho"><small>GASTARAM E NÃO VENDERAM</small>
          ${semVender.length ? semVender.map((a) => `<div class="linha-item"><div>${esc(a.nome)}<small>${esc(a.campanha || "")}</small></div><b>${fmt(a.gasto, moeda)}</b></div>`).join("") : `<p style="margin-top:8px">Nenhum anúncio gastando sem vender neste período.</p>`}
        </div>
      </div>
      <div class="cartao" id="cartao-funil"><h2>Funil <small style="color:var(--muted);font-size:13px">do anúncio até a compra</small></h2>
        <div class="funil-etapas">${etapas.map(([r]) => `<span>${r}</span>`).join("")}<span>Conversão</span></div>
        <div class="funil-barras">${etapas.map(([, n]) => `<i style="height:${baseFunil ? Math.max(3, n / baseFunil * 100) : 3}%"><b>${baseFunil ? pct(n / baseFunil * 100) : "0%"}</b></i>`).join("")}<i style="height:${cliques ? Math.max(3, aprovadas.length / cliques * 100) : 3}%"><b>${cliques ? pct(aprovadas.length / cliques * 100) : "0%"}</b></i></div>
        <div class="funil-etapas">${etapas.map(([, n]) => `<span><strong style="color:#fff">${n}</strong></span>`).join("")}<span><strong style="color:#fff">${cliques ? pct(aprovadas.length / cliques * 100) : "—"}</strong></span></div>
        <p class="sub" style="margin-top:12px">${impressoes} viram o anúncio · ${impressoes ? pct(cliques / impressoes * 100) : "—"} clicaram · ${vendas.filter((v) => statusDe(v) === "recusada").length} cancelaram/recusaram. Impressões e cliques vêm do Facebook conectado.</p>
      </div>
      <div class="cartao"><h2>Receita × gasto</h2><p class="sub">Por hora, no período. <span style="color:var(--azul-neon)">— Receita</span> · <span style="color:#fda4af">— Gasto</span></p>
        <div class="barras-hora">${receitaHora.map((v, i) => `<i title="${i}h receita ${fmt(v, moeda)} · gasto ${fmt(gastoHora[i], moeda)}" style="height:${Math.max(2, v / Math.max(...receitaHora, ...gastoHora, 1) * 100)}%"></i>`).join("")}</div>
        <div class="eixo"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
      </div>
      <div class="cartao"><h2>Vendas por hora</h2><p class="sub">${aprovadas.length} no total</p>
        <div class="barras-hora">${porHora.map((n, i) => `<i title="${i}h · ${n} venda(s)" style="height:${maxHora ? Math.max(2, n / maxHora * 100) : 2}%"></i>`).join("")}</div>
        <div class="eixo"><span>0h</span><span>4h</span><span>8h</span><span>12h</span><span>16h</span><span>20h</span><span>23h</span></div>
      </div>
      <div class="cartao"><h2>Vendas por produto</h2>${linhasGrupo(aprovadas, (v) => v.oferta)}</div>
      <div class="cartao"><h2>Melhores anúncios</h2>
        ${listaAnuncios.length ? listaAnuncios.slice(0, 8).map((a) => `<div class="linha-item"><div>${esc(a.nome)}<small>${esc(a.campanha || "")}</small></div><span class="selo">${a.diagnostico}</span><b>${fmt(a.gasto, moeda)}</b></div>`).join("") : `<p class="sub">Sem anúncios no período.</p>`}
      </div>
      <div class="cartao"><h2>De onde vêm as vendas</h2>${linhasGrupo(aprovadas, (v) => v.origemUtm || "sem utm_source")}</div>
      <div class="cartao"><h2>Forma de pagamento</h2>${linhasGrupo(aprovadas, (v) => v.pagamento || "não informada")}</div>
      <div class="cartao"><h2>Por plataforma</h2>${linhasGrupo(aprovadas, platDe)}</div>`;

    document.querySelectorAll("[data-atalho]").forEach((b) => b.onclick = () => {
      if (b.dataset.atalho === "funil") { $("#cartao-funil")?.scrollIntoView({ behavior: "smooth" }); return; }
      if (b.dataset.atalho === "regras") { window.abrirSecaoAjustes ? abrirSecaoAjustes("config-regras") : irPara("ajustes"); return; }
      irPara(b.dataset.atalho);
    });

    renderCampanhas(listaAnuncios, moeda, aprovadas, gastos);
    renderVendas(vendas, moeda);
    renderHorariosPainel(d);
    // 3 negocinhos + notificação pequena acompanham cada puxada/render.
    window.AtomicMini?.pintar?.();
    window.AtomicMini?.atualizarNotificacao?.();
  }

  // ---------- Campanhas: lista clara + Facebook real ----------
  let msgCamp = "", puxandoFb = false;
  const normNome = (t) => String(t || "").trim().toLowerCase();
  const periodoFb = () => {
    const mapa = { hoje: "today", ontem: "yesterday", "7": "last_7d", "14": "last_14d", "30": "last_30d", mes: "this_month" };
    if (filtros.periodo === "personalizado" && filtros.inicio && filtros.fim)
      return "time_range=" + encodeURIComponent(JSON.stringify({ since: filtros.inicio, until: filtros.fim }));
    return "date_preset=" + (mapa[filtros.periodo] || "today");
  };
  const rotuloPeriodo = () => ({ hoje: "hoje", ontem: "ontem", "7": "últimos 7 dias", "14": "últimos 14 dias", "30": "últimos 30 dias", mes: "este mês", personalizado: "período escolhido" }[filtros.periodo] || "hoje");

  const estadoTokenMeta = () => window.AtomicMetaAds?.estadoToken
    ? AtomicMetaAds.estadoToken(lerCfg())
    : { temToken: !!lerCfg().fbToken, vencido: !!lerCfg().fbTokenVencido, pertoDeVencer: false, expiraEm: Number(lerCfg().fbTokenExpiraEm || 0), restanteMs: null };
  function erroMeta(j, status) {
    const m = (j?.error && j.error.message) || ("erro " + status);
    const codigo = Number(j?.error?.code || 0);
    let erro;
    if (codigo === 190 || /error validating access token|session has expired|token.*(expired|invalid)|expired.*token/i.test(m)) {
      window.AtomicMetaAds?.marcarTokenVencido?.();
      erro = new Error("o token venceu.");
      erro.tokenVencido = true;
    } else if (/permission|ads_read|ads_management|(#200)|(#10)/i.test(m)) {
      erro = new Error("o Meta recusou por permissão. Reconecta no Meta Ads uma vez e permite de novo. (" + m + ")");
    } else erro = new Error(m);
    erro.codigoMeta = codigo;
    return erro;
  }
  async function fbGet(url) {
    const r = await fetch(url);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw erroMeta(j, r.status);
    return j;
  }
  // POST no Meta (ativar/pausar, orçamento): se o token venceu (190), tenta
  // renovar sozinho pelo SDK e repete a ação uma vez com o token novo.
  async function postMeta(id, params, jaTentouRenovar) {
    const token = String(lerCfg().fbToken || "").trim();
    if (!token) throw new Error("conecta no Meta Ads primeiro.");
    const r = await fetch("https://graph.facebook.com/v21.0/" + encodeURIComponent(id), {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...params, access_token: token }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) {
      const erro = erroMeta(j, r.status);
      if (erro.tokenVencido && !jaTentouRenovar && window.AtomicMetaAds?.tentarRenovarToken) {
        const renovou = await AtomicMetaAds.tentarRenovarToken({ forcar: true, puxarAutomatico: false });
        if (renovou) return postMeta(id, params, true);
        throw new Error("o token venceu e não deu pra renovar sozinho. Toca em Reconectar no Meta Ads aqui em cima, aprova lá e tenta de novo.");
      }
      throw erro;
    }
    return j;
  }
  async function fbListar(conta, token, caminho) {
    let url = "https://graph.facebook.com/v21.0/" + conta + caminho +
      (caminho.includes("?") ? "&" : "?") + "access_token=" + encodeURIComponent(token);
    const itens = [];
    for (let pagina = 0; pagina < 5 && url; pagina++) {
      const j = await fbGet(url);
      itens.push(...(j.data || []));
      url = j.paging?.next || "";
    }
    return itens;
  }

  async function puxarCampanhasFacebook(mostrarMsg, jaTentouRenovar) {
    if (puxandoFb) return;
    // Token vencido ou perto de vencer: tenta renovar sozinho pelo SDK
    // antes de puxar. Se não der e já venceu, não puxa com token morto e
    // não apaga nada — a tela mostra o botão grande Reconectar.
    const estadoAntes = estadoTokenMeta();
    if ((estadoAntes.vencido || estadoAntes.pertoDeVencer) && window.AtomicMetaAds?.tentarRenovarToken) {
      msgCamp = "⏰ A permissão do Meta " + (estadoAntes.vencido ? "venceu" : "tá perto de vencer") + " — tentando renovar sozinho…";
      render(ler());
      const renovou = await AtomicMetaAds.tentarRenovarToken({ puxarAutomatico: false });
      if (!renovou && estadoTokenMeta().vencido) {
        const cfgV = lerCfg();
        cfgV.fbUltimoErro = "o token venceu";
        cfgV.fbAviso = "⚠️ O token do Meta venceu e não deu pra renovar sozinho. Toca em Reconectar no Meta Ads, aprova lá e volta: sua conta escolhida continua a mesma e campanhas, conjuntos e anúncios são puxados de novo sozinhos. Mantive a última lista boa salva, nada foi apagado.";
        salvarCfg(cfgV); msgCamp = cfgV.fbAviso; render(ler());
        return;
      }
    }
    const cfg = lerCfg();
    const conta = String(cfg.fbConta || "").trim().replace(/^act_/i, "").replace(/\D/g, "");
    const token = String(cfg.fbToken || "").trim();
    if (!conta || !token) {
      msgCamp = token
        ? "Meta Ads conectado — falta escolher a conta: Ajustes → Meta Ads, toca numa conta da lista."
        : "Toca em Conectar no Meta Ads aqui em cima, permite lá no Meta e escolhe sua conta na volta.";
      const cfgS = lerCfg(); cfgS.fbAviso = msgCamp; salvarCfg(cfgS);
      render(ler());
      if (mostrarMsg) { window.abrirSecaoAjustes ? abrirSecaoAjustes("config-meta") : irPara("ajustes"); }
      return;
    }
    puxandoFb = true;
    msgCamp = "Puxando suas campanhas do Facebook (" + rotuloPeriodo() + ")…";
    render(ler());
    try {
      const errosNivel = {};
      const nivel = (nome, promessa) => promessa.catch((e) => { errosNivel[nome] = e.message; return []; });
      const [campanhasFb, conjuntosFb, anunciosFb, insights, insightsConj, insightsAnun] = await Promise.all([
        fbListar("act_" + conta, token, "/campaigns?fields=name,effective_status,status,daily_budget,lifetime_budget&limit=200"),
        nivel("conjuntos", fbListar("act_" + conta, token, "/adsets?fields=name,effective_status,status,campaign_id,daily_budget,lifetime_budget&limit=200")),
        nivel("anuncios", fbListar("act_" + conta, token, "/ads?fields=name,effective_status,status,campaign_id,adset_id&limit=200")),
        nivel("insightsCampanhas", fbListar("act_" + conta, token, "/insights?level=campaign&fields=campaign_id,campaign_name,spend,clicks,inline_link_clicks,impressions&limit=200&" + periodoFb())),
        nivel("insightsConjuntos", fbListar("act_" + conta, token, "/insights?level=adset&fields=adset_id,spend,clicks,inline_link_clicks,impressions&limit=200&" + periodoFb())),
        nivel("insightsAnuncios", fbListar("act_" + conta, token, "/insights?level=ad&fields=ad_id,spend,clicks,inline_link_clicks,impressions&limit=200&" + periodoFb()))
      ]);
      const porId = new Map(insights.map((i) => [String(i.campaign_id), i]));
      const lista = campanhasFb.map((c) => {
        const i = porId.get(String(c.id)) || {};
        return { id: String(c.id), nome: c.name || i.campaign_name || ("Campanha " + c.id),
          status: c.status || c.effective_status || "",
          orcamentoDiario: Number(c.daily_budget || 0), orcamentoVitalicio: Number(c.lifetime_budget || 0),
          gasto: Number(i.spend || 0), cliques: Number(i.inline_link_clicks ?? i.clicks ?? 0),
          impressoes: Number(i.impressions || 0) };
      });
      // Insights de campanha que não veio na lista (ex.: apagada) também entra.
      for (const i of insights) if (!lista.some((c) => c.id === String(i.campaign_id)))
        lista.push({ id: String(i.campaign_id), nome: i.campaign_name || ("Campanha " + i.campaign_id), status: "",
          gasto: Number(i.spend || 0), cliques: Number(i.inline_link_clicks ?? i.clicks ?? 0), impressoes: Number(i.impressions || 0) });

      const cfg2 = lerCfg();
      // NUNCA apagar a última lista boa: nível que voltou vazio ou com erro
      // mantém o que já estava salvo neste celular, com aviso na tela.
      const antigas = { campanhas: cfg2.fbCampanhas || [], conjuntos: cfg2.fbConjuntos || [], anuncios: cfg2.fbAnuncios || [] };
      const preservados = [];
      if (!lista.length && antigas.campanhas.length) preservados.push("campanhas");
      cfg2.fbCampanhas = lista.length ? lista : antigas.campanhas;
      const insConj = new Map(insightsConj.map((i) => [String(i.adset_id), i]));
      const insAnun = new Map(insightsAnun.map((i) => [String(i.ad_id), i]));
      const nomeCamp = new Map(cfg2.fbCampanhas.map((c) => [c.id, c.nome]));
      const nomeConj = new Map(conjuntosFb.map((c) => [String(c.id), c.name || ("Conjunto " + c.id)]));
      if (!conjuntosFb.length && antigas.conjuntos.length) preservados.push("conjuntos");
      cfg2.fbConjuntos = conjuntosFb.length ? conjuntosFb.map((c) => { const i = insConj.get(String(c.id)) || {}; return { id: String(c.id), nome: c.name || ("Conjunto " + c.id), status: c.status || c.effective_status || "", campanhaId: String(c.campaign_id || ""), campanhaNome: nomeCamp.get(String(c.campaign_id)) || "", orcamentoDiario: Number(c.daily_budget || 0), orcamentoVitalicio: Number(c.lifetime_budget || 0), gasto: Number(i.spend || 0), cliques: Number(i.inline_link_clicks ?? i.clicks ?? 0), impressoes: Number(i.impressions || 0) }; }) : antigas.conjuntos;
      if (!anunciosFb.length && antigas.anuncios.length) preservados.push("anúncios");
      cfg2.fbAnuncios = anunciosFb.length ? anunciosFb.map((c) => { const i = insAnun.get(String(c.id)) || {}; return { id: String(c.id), nome: c.name || ("Anúncio " + c.id), status: c.status || c.effective_status || "", campanhaId: String(c.campaign_id || ""), conjuntoId: String(c.adset_id || ""), campanhaNome: nomeCamp.get(String(c.campaign_id)) || "", conjuntoNome: nomeConj.get(String(c.adset_id)) || "", gasto: Number(i.spend || 0), cliques: Number(i.inline_link_clicks ?? i.clicks ?? 0), impressoes: Number(i.impressions || 0) }; }) : antigas.anuncios;
      cfg2.fbErrosNivel = errosNivel;
      const veioAlgo = lista.length || conjuntosFb.length || anunciosFb.length;
      cfg2.fbUltimaTentativa = new Date().toISOString();
      if (veioAlgo) {
        cfg2.fbAtualizado = cfg2.fbUltimaTentativa;
        cfg2.fbPeriodo = rotuloPeriodo();
        cfg2.fbContaListas = conta;
        cfg2.fbUltimoErro = "";
      }
      cfg2.fbAviso = preservados.length
        ? "⚠️ O Meta voltou sem " + preservados.join(", ") + " nessa puxada — mantive a última lista boa salva neste celular, nada foi apagado. Confere se a conta escolhida em Ajustes → Meta Ads é a certa e toca em Puxar de novo."
        : (Object.keys(errosNivel).length ? "⚠️ Não deu pra puxar " + Object.keys(errosNivel).join(", ") + ": " + Object.values(errosNivel)[0] + " Mantive o que já estava salvo. Reconecta no Meta Ads uma vez e permite de novo." : "");
      salvarCfg(cfg2);

      // Gasto do Facebook entra como gasto da campanha (substitui o total antigo,
      // pra não contar duas vezes). Vendas salvas não são tocadas.
      const d = ler();
      if (lista.length) d.gastos = (d.gastos || []).filter((g) => g.origem !== "meta" && g.origem !== "meta-campanha");
      const agora = new Date().toISOString();
      for (const c of lista) if (c.gasto > 0 || c.cliques > 0 || c.impressoes > 0)
        d.gastos.push({ campanha: c.nome, conteudo: "", valor: c.gasto, cliques: c.cliques,
          impressoes: c.impressoes, visitas: 0, ics: 0, conjunto: "", ativo: c.status === "ACTIVE",
          origem: "meta-campanha", metaId: c.id, data: agora });
      localStorage.setItem(CHAVE, JSON.stringify(d));
      const comGasto = lista.filter((c) => c.gasto > 0).length;
      msgCamp = cfg2.fbAviso || ("✅ " + lista.length + " campanha(s), " + cfg2.fbConjuntos.length + " conjunto(s) e " + cfg2.fbAnuncios.length + " anúncio(s) puxados (" + rotuloPeriodo() + "), " + comGasto + " campanha(s) com gasto.");
    } catch (err) {
      // Erro 190 no meio da puxada: tenta renovar pelo SDK e puxa de novo
      // uma vez. Sem renovação, mantém a última lista boa e avisa.
      if (err.tokenVencido && !jaTentouRenovar && window.AtomicMetaAds?.tentarRenovarToken) {
        puxandoFb = false;
        msgCamp = "⏰ O token do Meta venceu — tentando renovar sozinho…";
        render(ler());
        const renovou = await AtomicMetaAds.tentarRenovarToken({ forcar: true, puxarAutomatico: false });
        if (renovou) return puxarCampanhasFacebook(mostrarMsg, true);
      }
      const cfgE = lerCfg();
      cfgE.fbUltimoErro = err.message;
      cfgE.fbUltimaTentativa = new Date().toISOString();
      cfgE.fbAviso = err.tokenVencido
        ? "⚠️ O token do Meta venceu e não deu pra renovar sozinho. Toca em Reconectar no Meta Ads, aprova lá e volta: sua conta escolhida continua a mesma e tudo é puxado de novo sozinho. Mantive a última lista boa salva, nada foi apagado."
        : "❌ Não deu pra puxar do Meta: " + err.message + " Mantive a última lista boa salva neste celular, nada foi apagado.";
      salvarCfg(cfgE);
      msgCamp = cfgE.fbAviso;
    } finally {
      puxandoFb = false;
      render(ler());
    }
  }

  function agregarCampanhas(aprovadas, gastos) {
    const cfg = lerCfg();
    const fbLista = cfg.fbCampanhas || [];
    // utm_campaign pode vir com o nome ou com o ID da campanha do Facebook.
    const nomePorUtm = new Map();
    for (const c of fbLista) { nomePorUtm.set(normNome(c.nome), c.nome); nomePorUtm.set(String(c.id), c.nome); }
    const chaveGasto = (g) => abaCamp === "conjuntos" ? (g.conjunto || "sem conjunto")
      : abaCamp === "anuncios" ? (g.conteudo || g.campanha || "sem anúncio")
      : (g.campanha || "sem campanha");
    const chaveVenda = (v) => abaCamp === "conjuntos" ? null
      : abaCamp === "anuncios" ? (v.conteudo || "sem anúncio")
      : (nomePorUtm.get(normNome(v.campanha)) || nomePorUtm.get(String(v.campanha || "")) || v.campanha || "sem campanha");
    const mapa = new Map();
    const pega = (nome, chave) => {
      const k = chave || nome;
      const a = mapa.get(k) || { nome, campanha: "", conjunto: "", gasto: 0, cliques: 0, impressoes: 0,
        visitas: 0, ics: 0, vendas: 0, faturamento: 0, bumps: 0, upsells: 0,
        ativo: true, statusFb: "", fonte: "", moeda: "", metaId: "", tipoMeta: "",
        campanhaId: "", conjuntoId: "", orcamentoDiario: 0, orcamentoVitalicio: 0 };
      mapa.set(k, a); return a;
    };
    if (abaCamp === "campanhas") for (const c of fbLista) {
      const a = pega(c.nome, "meta:" + c.id);
      a.metaId = c.id; a.tipoMeta = "campanha"; a.campanhaId = c.id;
      a.orcamentoDiario = Number(c.orcamentoDiario || 0); a.orcamentoVitalicio = Number(c.orcamentoVitalicio || 0);
      a.statusFb = c.status; a.ativo = c.status === "ACTIVE"; a.fonte = "Facebook";
      // Campanha sem gasto no período continua aparecendo (gasto 0 de verdade).
      if (!gastos.some((g) => g.origem === "meta-campanha" && String(g.metaId) === c.id)) {
        a.gasto += Number(c.gasto || 0); a.cliques += Number(c.cliques || 0); a.impressoes += Number(c.impressoes || 0);
      }
    }
    const listaMetaNivel = (abaCamp === "conjuntos" ? (cfg.fbConjuntos || []) : abaCamp === "anuncios" ? (cfg.fbAnuncios || []) : [])
      .filter((c) => abaCamp === "conjuntos"
        ? (!selCampanha || String(c.campanhaId) === String(selCampanha.id))
        : (!selConjunto || String(c.conjuntoId) === String(selConjunto.id)) && (!selCampanha || String(c.campanhaId) === String(selCampanha.id)));
    for (const c of listaMetaNivel) {
      const a = pega(c.nome, "meta:" + c.id);
      a.metaId = c.id; a.tipoMeta = abaCamp === "conjuntos" ? "conjunto" : "anúncio";
      a.campanhaId = String(c.campanhaId || ""); a.conjuntoId = String(c.conjuntoId || c.id || "");
      a.campanha = c.campanhaNome || a.campanha; a.conjunto = c.conjuntoNome || a.conjunto;
      a.orcamentoDiario = Number(c.orcamentoDiario || 0); a.orcamentoVitalicio = Number(c.orcamentoVitalicio || 0);
      a.gasto += Number(c.gasto || 0); a.cliques += Number(c.cliques || 0); a.impressoes += Number(c.impressoes || 0);
      a.statusFb = c.status; a.ativo = c.status === "ACTIVE"; a.fonte = "Facebook";
    }
    for (const g of gastos) {
      if (abaCamp !== "campanhas" && !(g.conjunto || g.conteudo)) continue;
      const existente = [...mapa.values()].find((x) => x.nome === chaveGasto(g));
      if (abaCamp !== "campanhas" && listaMetaNivel.length && !existente) continue;
      const a = existente || pega(chaveGasto(g));
      a.temGastoLocal = true;
      a.campanha = g.campanha || a.campanha; a.conjunto = g.conjunto || a.conjunto;
      a.gasto += Number(g.valor || 0); a.cliques += Number(g.cliques || 0);
      a.impressoes += Number(g.impressoes || 0); a.visitas += Number(g.visitas || 0); a.ics += Number(g.ics || 0);
      if (g.origem === "meta-campanha") { a.fonte = "Facebook"; a.ativo = g.ativo !== false; if (abaCamp === "campanhas" && g.metaId) { a.metaId = String(g.metaId); a.tipoMeta = "campanha"; if (!a.statusFb) a.statusFb = a.ativo ? "ACTIVE" : "PAUSED"; } }
      else if (!a.fonte) a.fonte = "salvo neste celular";
      if (g.ativo === false && g.origem !== "meta-campanha") a.ativo = false;
    }
    for (const v of aprovadas) {
      const k = chaveVenda(v); if (!k) continue;
      const a = [...mapa.values()].find((x) => x.nome === k) || pega(k);
      a.campanha = a.campanha || v.campanha || "";
      a.vendas++; a.faturamento += Number(v.valor || 0); a.moeda = v.moeda || a.moeda;
      if (v.tipo === "orderbump") a.bumps++; if (v.tipo === "upsell") a.upsells++;
      if (!a.fonte) a.fonte = "vendas (utm)";
    }
    return [...mapa.values()].map((a) => {
      const lucro = a.faturamento - a.gasto;
      return { ...a, lucro,
        diagnostico: a.gasto === 0 && a.vendas === 0 ? "Sem gasto no período" : lucro > 0 ? "No lucro" : a.vendas === 0 ? "Gastou sem vender" : "Prejuízo" };
    }).sort((x, y) => y.gasto - x.gasto || y.faturamento - x.faturamento);
  }

  function renderCampanhas(listaAnuncios, moeda, aprovadas, gastos) {
    const d = ler(), cfg = lerCfg();
    const temToken = !!String(cfg.fbToken || "").trim();
    const contaAtual = String(cfg.fbConta || "").trim().replace(/^act_/i, "").replace(/\D/g, "");
    const conectado = !!(contaAtual && temToken);
    const contaDivergente = !!(cfg.fbContaListas && contaAtual && String(cfg.fbContaListas) !== contaAtual && (cfg.fbCampanhas || []).length);
    const estadoToken = estadoTokenMeta();
    const quandoVence = estadoToken.expiraEm ? new Date(estadoToken.expiraEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
    const faltam = window.AtomicMetaAds?.tempoRestante ? AtomicMetaAds.tempoRestante(estadoToken.restanteMs) : "";
    const bannerToken = estadoToken.vencido
      ? `<div class="alerta-token token-vencido"><strong>⚠️ A permissão do Meta venceu</strong>
          <p>Não deu pra renovar sozinho. Toca no botão, aprova lá no Meta e volta: <strong>sua conta escolhida continua a mesma</strong> e campanhas, conjuntos e anúncios são puxados de novo sozinhos. A lista salva aqui não foi apagada.</p>
          <button type="button" class="btn-meta-ads btn-reconectar-meta" data-reconectar-meta>📘 Reconectar no Meta Ads</button></div>`
      : estadoToken.pertoDeVencer
        ? `<div class="alerta-token token-perto"><strong>⏰ A permissão do Meta vence em ${esc(faltam)} (${esc(quandoVence)})</strong>
            <p>O Atomic tenta renovar sozinho. Pra garantir, reconecta antes de vencer — a conta escolhida continua a mesma.</p>
            <button type="button" class="btn-meta-ads btn-reconectar-meta" data-reconectar-meta>📘 Reconectar no Meta Ads</button></div>`
        : "";
    const motivoVazio = estadoToken.vencido ? "o <strong>token do Meta venceu</strong>: toca em <strong>Reconectar no Meta Ads</strong>, aprova lá e volta que eu puxo tudo de novo sozinho."
      : !temToken ? "sem conexão: falta <strong>conectar no Meta Ads</strong> e permitir lá no Meta."
      : !contaAtual ? "conectado, mas <strong>sem conta escolhida</strong>: Ajustes → Meta Ads, toca numa conta da lista."
      : cfg.fbUltimoErro ? "o Meta deu erro na última puxada: <strong>" + esc(cfg.fbUltimoErro) + "</strong>"
      : (cfg.fbErrosNivel && Object.keys(cfg.fbErrosNivel).length) ? "o Meta não liberou essa lista: <strong>" + esc(Object.values(cfg.fbErrosNivel)[0]) + "</strong> Reconecta uma vez e permite de novo."
      : !cfg.fbAtualizado ? "conta escolhida, mas <strong>ainda não puxou</strong>."
      : (selCampanha || selConjunto) ? "nada dentro dessa seleção."
      : "puxado do Meta e veio <strong>vazio nessa conta</strong> — confere se a conta escolhida em Ajustes → Meta Ads é a que tem as campanhas.";
    const rotuloFb = conectado ? "📘 Puxar campanhas do Meta Ads"
      : String(cfg.fbToken || "").trim() ? "📘 Escolher conta do Meta Ads" : "";
    const lista = agregarCampanhas(aprovadas || [], gastos || []);
    const totalCampanhas = (cfg.fbCampanhas || []).length || (abaCamp === "campanhas" ? lista.length : 0);
    const filtrada = lista.filter((a) => (!soAtivos || a.ativo) &&
      (!buscaCamp || (a.nome + " " + a.campanha).toLowerCase().includes(buscaCamp)));
    const statusTxt = (a) => a.statusFb === "ACTIVE" || (!a.statusFb && a.ativo) ? "Ativa"
      : a.statusFb ? "Pausada" : a.ativo ? "Ativa" : "Pausada";
    const metrica = (rotulo, valor, classe) =>
      `<div class="camp-metrica"><span>${rotulo}</span><strong class="${classe || ""}">${valor}</strong></div>`;
    const cartao = (a) => `
      <div class="campanha-card">
        <div class="camp-cabeca">
          <div class="info"><strong>${esc(a.nome)}</strong>
            <small>${abaCamp === "campanhas" ? "utm_campaign" : abaCamp === "conjuntos" ? "conjunto" : "anúncio (utm_content)"}${a.campanha && a.campanha !== a.nome ? " · " + esc(a.campanha) : ""} · ${esc(a.fonte || "")}</small></div>
          <span class="selo ${statusTxt(a) === "Ativa" ? "ativa" : "pausada"}">${statusTxt(a)}</span>
          ${a.metaId ? `<button type="button" class="interruptor ${statusTxt(a) === "Ativa" ? "ligado" : ""}" role="switch" aria-checked="${statusTxt(a) === "Ativa"}" aria-label="${statusTxt(a) === "Ativa" ? "Pausar" : "Ativar"} ${esc(a.tipoMeta || "campanha")} ${esc(a.nome)} no Meta" title="${statusTxt(a) === "Ativa" ? "Pausar" : "Ativar"} no Meta" data-meta-toggle="${esc(a.metaId)}" data-meta-nome="${esc(a.nome)}" data-meta-tipo="${esc(a.tipoMeta || "campanha")}" data-meta-ativo="${statusTxt(a) === "Ativa" ? "1" : "0"}"><i></i></button>` : ""}
        </div>
        <div class="camp-grade">
          ${metrica("Gasto", fmt(a.gasto, moeda))}
          ${metrica("Cliques", a.cliques)}
          ${metrica("Vendas", a.vendas)}
          ${metrica("Faturamento", a.vendas ? fmt(a.faturamento, a.moeda || moeda) : "—")}
          ${metrica("Lucro", (a.gasto || a.vendas) ? fmt(a.lucro, moeda) : "—", a.lucro > 0 ? "verde" : a.lucro < 0 ? "vermelho" : "")}
          ${metrica("ROAS", a.gasto > 0 ? vezes(a.faturamento / a.gasto) : "—")}
          ${metrica("CPA", a.vendas && a.gasto ? fmt(a.gasto / a.vendas, moeda) : "—")}
          ${metrica("Impressões", a.impressoes)}
        </div>
        <p class="camp-diag">${esc(a.diagnostico)}${a.fonte !== "Facebook" && a.temGastoLocal ? ` · <button type="button" class="link-botao" data-toggle="${esc(a.nome)}">${a.ativo ? "Pausar" : "Ativar"} no app</button>` : ""}</p>
        <div class="camp-botoes">
          ${abaCamp === "campanhas" && a.metaId ? `<button type="button" class="chip" data-abrir-conjuntos="${esc(a.metaId)}" data-nome="${esc(a.nome)}">Conjuntos ›</button>` : ""}
          ${abaCamp === "conjuntos" && a.metaId ? `<button type="button" class="chip" data-abrir-anuncios="${esc(a.metaId)}" data-nome="${esc(a.nome)}" data-campanha-id="${esc(a.campanhaId)}" data-campanha-nome="${esc(a.campanha)}">Anúncios ›</button>` : ""}
          ${a.metaId && (a.orcamentoDiario > 0 || a.orcamentoVitalicio > 0) ? `<button type="button" class="chip" data-orcamento="${esc(a.metaId)}" data-nome="${esc(a.nome)}" data-tipo="${esc(a.tipoMeta)}" data-diario="${a.orcamentoDiario}" data-vitalicio="${a.orcamentoVitalicio}">💰 Orçamento: ${a.orcamentoDiario > 0 ? fmt(a.orcamentoDiario / 100, moeda) + "/dia" : fmt(a.orcamentoVitalicio / 100, moeda) + " total"}</button>` : ""}
          ${a.metaId && abaCamp !== "anuncios" && !(a.orcamentoDiario > 0 || a.orcamentoVitalicio > 0) ? `<span class="nota">Orçamento fica no ${abaCamp === "campanhas" ? "conjunto" : "nível da campanha (CBO)"}</span>` : ""}
        </div>
      </div>`;
    $("#painel-campanhas").innerHTML = `
      ${bannerToken}
      <div class="camp-acoes">
        <button type="button" id="btn-conectar-meta-ads" class="btn-meta-ads" style="margin:0">📘 ${estadoToken.vencido || estadoToken.pertoDeVencer ? "Reconectar" : "Conectar"} no Meta Ads</button>
        ${rotuloFb ? `<button type="button" id="btn-puxar-fb" class="secundario" style="margin:0">${rotuloFb}</button>` : ""}
      </div>
      <p class="nota" style="margin-top:10px">Toca, abre o <strong>Meta</strong>, você <strong>permite</strong> lá e volta pro Atomic pra escolher a conta. <strong>Já conectou antes?</strong> Reconecta uma vez pra liberar <strong>ativar/desativar</strong> pelo interruptor.</p>
      ${cfg.fbAtualizado ? `<p class="nota" style="margin-top:10px">Facebook atualizado em ${new Date(cfg.fbAtualizado).toLocaleString("pt-BR")} · gasto de ${esc(cfg.fbPeriodo || "")}. Trocou o período nos filtros? Puxa de novo.</p>` : ""}
      ${estadoToken.expiraEm && !estadoToken.vencido && !estadoToken.pertoDeVencer ? `<p class="nota" style="margin-top:10px">✔ Permissão do Meta válida até ${esc(quandoVence)} (faltam ${esc(faltam)}).</p>` : ""}
      ${msgCamp || cfg.fbAviso ? `<p class="nota" style="margin-top:10px" role="status">${esc(msgCamp || cfg.fbAviso)}</p>` : ""}
      ${contaDivergente ? `<p class="nota" style="margin-top:10px">⚠️ A lista abaixo é da conta anterior — a conta escolhida agora ainda não trouxe campanhas. <button type="button" class="link-botao" data-escolher-conta>Escolher conta</button></p>` : ""}
      <div class="abas-camp" style="margin-top:14px">
        <button type="button" class="chip ${abaCamp === "campanhas" ? "ativo" : ""}" data-aba="campanhas">Campanhas<b>${abaCamp === "campanhas" ? lista.length : totalCampanhas}</b></button>
        <button type="button" class="chip ${abaCamp === "conjuntos" ? "ativo" : ""}" data-aba="conjuntos">Conjuntos<b>${(cfg.fbConjuntos || []).length}</b></button>
        <button type="button" class="chip ${abaCamp === "anuncios" ? "ativo" : ""}" data-aba="anuncios">Anúncios<b>${(cfg.fbAnuncios || []).length || listaAnuncios.length}</b></button>
      </div>
      ${(selCampanha || selConjunto) ? `<p class="nota trilha" style="margin-top:12px"><button type="button" class="link-botao" data-trilha="campanhas">Campanhas</button>${selCampanha ? ` › <button type="button" class="link-botao" data-trilha="conjuntos">${esc(selCampanha.nome)}</button>` : ""}${selConjunto ? ` › <strong>${esc(selConjunto.nome)}</strong>` : ""} <button type="button" class="chip" data-trilha="limpar">Ver todos</button></p>` : ""}
      <label style="margin-top:12px">Buscar pelo nome<input id="busca-camp" placeholder="Buscar campanha..." value="${esc(buscaCamp)}"></label>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px">
        <label class="check"><input type="checkbox" id="so-ativos" ${soAtivos ? "checked" : ""}> Apenas ativas</label>
        <span style="display:flex;gap:8px">
          <button type="button" class="chip" id="btn-csv">Copiar CSV</button>
          <button type="button" class="chip" id="btn-meta">Ver na Meta ↗</button>
        </span>
      </div>
      <div id="lista-campanhas">${filtrada.length ? filtrada.map(cartao).join("") : `
        <div class="vazio vazio-camp">
          <span class="vazio-icone">📣</span>
          <strong>Nenhum ${abaCamp === "conjuntos" ? "conjunto" : abaCamp === "anuncios" ? "anúncio" : "item"} aqui</strong>
          <p>${(buscaCamp || soAtivos) && lista.length ? "Nada com esse filtro. Limpa a busca ou desmarca <strong>Apenas ativas</strong>." : "Motivo: " + motivoVazio}</p>
          ${(buscaCamp || soAtivos) && lista.length ? `<button type="button" class="btn-meta-ads" data-limpar-filtro-camp>Limpar busca e filtro</button>`
            : estadoToken.vencido ? `<button type="button" class="btn-meta-ads btn-reconectar-meta" data-reconectar-meta>📘 Reconectar no Meta Ads</button>`
            : !temToken ? `<button type="button" class="btn-meta-ads" data-conectar-vazio>📘 Conectar no Meta Ads</button>`
            : !contaAtual ? `<button type="button" class="btn-meta-ads" data-escolher-conta>📘 Escolher conta</button>`
            : `<button type="button" class="btn-meta-ads" data-puxar-vazio>📘 Puxar do Meta Ads</button>`}
        </div>`}
      </div>
      <p class="nota">Venda liga na campanha pelo <strong>utm_campaign</strong> (nome ou ID da campanha do Facebook). O <strong>interruptor</strong> ativa/pausa <strong>no Meta de verdade</strong>. Se o Meta recusar por permissão, toca em <strong>Conectar no Meta Ads</strong> uma vez e permite de novo pra liberar ativar/desativar.</p>`;
    document.querySelectorAll("[data-aba]").forEach((b) => b.onclick = () => { abaCamp = b.dataset.aba; if (abaCamp === "campanhas") { selCampanha = null; selConjunto = null; } if (abaCamp === "conjuntos") selConjunto = null; render(ler()); });
    document.querySelectorAll("[data-abrir-conjuntos]").forEach((b) => b.onclick = () => { selCampanha = { id: b.dataset.abrirConjuntos, nome: b.dataset.nome }; selConjunto = null; abaCamp = "conjuntos"; render(ler()); });
    document.querySelectorAll("[data-abrir-anuncios]").forEach((b) => b.onclick = () => { if (b.dataset.campanhaId) selCampanha = { id: b.dataset.campanhaId, nome: b.dataset.campanhaNome || selCampanha?.nome || "Campanha" }; selConjunto = { id: b.dataset.abrirAnuncios, nome: b.dataset.nome }; abaCamp = "anuncios"; render(ler()); });
    document.querySelectorAll("[data-trilha]").forEach((b) => b.onclick = () => { const t = b.dataset.trilha; if (t === "limpar" || t === "campanhas") { selCampanha = null; selConjunto = null; abaCamp = t === "campanhas" ? "campanhas" : abaCamp; } if (t === "conjuntos") { selConjunto = null; abaCamp = "conjuntos"; } render(ler()); });
    document.querySelectorAll("[data-puxar-vazio]").forEach((b) => b.onclick = () => puxarCampanhasFacebook(true));
    document.querySelectorAll("[data-conectar-vazio]").forEach((b) => b.onclick = () => $("#btn-conectar-meta-ads")?.click());
    document.querySelectorAll("[data-reconectar-meta]").forEach((b) => b.onclick = () => $("#btn-conectar-meta-ads")?.click());
    document.querySelectorAll("[data-escolher-conta]").forEach((b) => b.onclick = () => window.abrirSecaoAjustes ? abrirSecaoAjustes("config-meta") : irPara("ajustes"));
    document.querySelectorAll("[data-limpar-filtro-camp]").forEach((b) => b.onclick = () => { buscaCamp = ""; soAtivos = false; render(ler()); });
    document.querySelectorAll("[data-orcamento]").forEach((b) => b.onclick = async () => {
      const diario = Number(b.dataset.diario || 0), vitalicio = Number(b.dataset.vitalicio || 0);
      const campo = diario > 0 ? "daily_budget" : "lifetime_budget";
      const atual = (diario > 0 ? diario : vitalicio) / 100;
      const entrada = prompt("Orçamento " + (diario > 0 ? "diário" : "total (vitalício)") + " de \"" + b.dataset.nome + "\"\nAtual: R$ " + atual.toFixed(2).replace(".", ",") + "\nNovo valor em R$:", atual.toFixed(2).replace(".", ","));
      if (entrada == null) return;
      const limpo = String(entrada).trim().replace(/[^0-9,.-]/g, "");
      const novo = Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
      if (!isFinite(novo) || novo <= 0) { msgCamp = "❌ Valor inválido. Digita tipo 30 ou 30,50."; render(ler()); return; }
      if (!confirm("Mudar orçamento de \"" + b.dataset.nome + "\" pra R$ " + novo.toFixed(2).replace(".", ",") + (diario > 0 ? "/dia" : " no total") + " no Meta?")) return;
      if (!String(lerCfg().fbToken || "").trim()) { msgCamp = "❌ Conecta no Meta Ads primeiro."; render(ler()); return; }
      b.disabled = true;
      try {
        await postMeta(b.dataset.orcamento, { [campo]: String(Math.round(novo * 100)) });
        const cfg2 = lerCfg();
        for (const chave of ["fbCampanhas", "fbConjuntos", "fbAnuncios"])
          for (const item of (cfg2[chave] || [])) if (String(item.id) === b.dataset.orcamento)
            { if (diario > 0) item.orcamentoDiario = Math.round(novo * 100); else item.orcamentoVitalicio = Math.round(novo * 100); }
        salvarCfg(cfg2);
        msgCamp = "✅ Orçamento de \"" + b.dataset.nome + "\" agora é R$ " + novo.toFixed(2).replace(".", ",") + (diario > 0 ? "/dia" : " no total") + " no Meta.";
      } catch (err) { msgCamp = "❌ Não deu pra mudar o orçamento: " + err.message; }
      render(ler());
    });
    $("#busca-camp").oninput = (e) => { buscaCamp = e.target.value.toLowerCase(); const v = e.target.value; render(ler()); const i = $("#busca-camp"); i.focus(); i.setSelectionRange(v.length, v.length); };
    $("#so-ativos").onchange = (e) => { soAtivos = e.target.checked; render(ler()); };
    $("#btn-conectar-meta-ads").onclick = () => {
      // Sempre abre direto a permissão oficial do Meta. Nunca rola para Ajustes
      // nem pede ID: se o fluxo principal ainda não carregou, usa o ID padrão.
      if (window.AtomicMetaAds?.conectar) { AtomicMetaAds.conectar({ retorno: "campanhas" }); return; }
      const state = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
      try { sessionStorage.setItem("atomic-fb-oauth-state", state); sessionStorage.setItem("atomic-fb-oauth-retorno", "campanhas"); } catch {}
      location.assign("https://www.facebook.com/v21.0/dialog/oauth?" + new URLSearchParams({
        client_id: "1226951763018543",
        redirect_uri: location.origin + location.pathname,
        response_type: "token",
        scope: "ads_read,ads_management,pages_show_list",
        state,
        auth_type: "rerequest"
      }));
    };
    const btnPuxar = $("#btn-puxar-fb");
    if (btnPuxar) btnPuxar.onclick = () => puxarCampanhasFacebook(true);
    $("#btn-csv").onclick = async () => {
      if (!filtrada.length) { alert("Nada pra copiar aqui — conecta no Meta Ads e puxa as campanhas primeiro."); return; }
      const csv = ["campanha;status;gasto;cliques;impressoes;vendas;faturamento;lucro;roas;cpa",
        ...filtrada.map((a) => [a.nome, statusTxt(a), a.gasto, a.cliques, a.impressoes, a.vendas, a.faturamento,
          a.lucro, a.gasto ? (a.faturamento / a.gasto).toFixed(2) : "", a.vendas && a.gasto ? (a.gasto / a.vendas).toFixed(2) : ""].join(";"))].join("\n");
      try { await navigator.clipboard.writeText(csv); alert("CSV copiado ✔"); } catch { alert(csv); }
    };
    $("#btn-meta").onclick = () => window.open("https://adsmanager.facebook.com/adsmanager/manage/campaigns", "_blank");
    document.querySelectorAll("[data-meta-toggle]").forEach((b) => b.onclick = async () => {
      const ativo = b.dataset.metaAtivo === "1";
      const novo = ativo ? "PAUSED" : "ACTIVE";
      const verbo = ativo ? "Pausar" : "Ativar";
      if (!confirm(verbo + " " + (b.dataset.metaTipo || "campanha") + " \"" + b.dataset.metaNome + "\" no Meta?")) return;
      if (!String(lerCfg().fbToken || "").trim()) { msgCamp = "❌ Conecta no Meta Ads primeiro pra ativar/desativar."; render(ler()); return; }
      b.disabled = true; b.setAttribute("aria-busy", "true");
      try {
        await postMeta(b.dataset.metaToggle, { status: novo });
        const cfg2 = lerCfg();
        for (const chave of ["fbCampanhas", "fbConjuntos", "fbAnuncios"])
          for (const item of (cfg2[chave] || [])) if (String(item.id) === b.dataset.metaToggle) item.status = novo;
        salvarCfg(cfg2);
        const dados = ler();
        for (const g of (dados.gastos || [])) if (String(g.metaId || "") === b.dataset.metaToggle) g.ativo = novo === "ACTIVE";
        localStorage.setItem(CHAVE, JSON.stringify(dados));
        msgCamp = "✅ " + (b.dataset.metaTipo || "Campanha") + " \"" + b.dataset.metaNome + "\" " + (novo === "ACTIVE" ? "ativada" : "pausada") + " no Meta.";
        render(ler());
      } catch (err) {
        msgCamp = "❌ Não deu pra " + verbo.toLowerCase() + ": " + err.message;
        render(ler());
      }
    });
    document.querySelectorAll("[data-toggle]").forEach((b) => b.onclick = () => {
      const dados = ler();
      dados.gastos.forEach((g) => {
        const k = abaCamp === "conjuntos" ? (g.conjunto || "sem conjunto")
          : abaCamp === "anuncios" ? (g.conteudo || g.campanha || "sem anúncio") : (g.campanha || "sem campanha");
        if (k === b.dataset.toggle) g.ativo = !(g.ativo !== false);
      });
      localStorage.setItem(CHAVE, JSON.stringify(dados)); render(dados);
    });
  }


  function renderVendas(vendas, moeda) {
    const conta = (st) => vendas.filter((v) => statusDe(v) === st);
    const card = (r, lista) => `<div class="metrica"><span>${r}</span><strong>${lista.length}${lista.length ? " · " + fmt(soma(lista, (v) => v.valor), moeda) : ""}</strong></div>`;
    const filtradas = statusVenda === "todas" ? vendas : conta(statusVenda);
    $("#painel-vendas").innerHTML = `
      <div class="grade-metricas" style="margin-top:0">
        ${card("Aprovadas", conta("aprovada"))}${card("Pendentes", conta("pendente"))}
        ${card("Recusadas", conta("recusada"))}${card("Reembolsos", conta("reembolso"))}
        ${card("Chargebacks", conta("chargeback"))}
        <div class="metrica"><span>Aprovação</span><strong>${vendas.length ? pct(conta("aprovada").length / vendas.length * 100) : "—"}</strong></div>
      </div>
      <div class="chips" style="margin-top:14px">${[["todas","Todas"],["aprovada","Aprovada"],["pendente","Pendente"],["recusada","Recusada"],["reembolso","Reembolso"],["chargeback","Chargeback"]]
        .map(([v, r]) => `<button type="button" class="chip ${statusVenda === v ? "ativo" : ""}" data-status="${v}">${r} (${v === "todas" ? vendas.length : conta(v).length})</button>`).join("")}</div>
      ${filtradas.length ? [...filtradas].reverse().map((v) => `
        <div class="anuncio-linha"><div class="info"><strong>${esc(v.oferta)}</strong>
        <small>${new Date(v.data).toLocaleString("pt-BR")} · ${esc(v.conteudo || "sem anúncio")} · ${esc(platDe(v))} · ${esc(v.pagamento || "")}</small></div>
        <span class="selo ${statusDe(v)}">${statusDe(v)}</span><b>${fmt(v.valor, v.moeda)}</b></div>`).join("")
        : `<p class="vazio">Nenhuma venda neste status e período.${vendas.length ? " Toca em <strong>Todas</strong> pra ver o resto." : " A venda entra sozinha pelo webhook — Ajustes → Vendas automáticas."}</p>`}`;
    document.querySelectorAll("[data-status]").forEach((b) => b.onclick = () => { statusVenda = b.dataset.status; render(ler()); });
  }

  function renderHorariosPainel(d) {
    const aprovadas = (d.vendas || []).filter((v) => statusDe(v) === "aprovada");
    const porHora = Array.from({ length: 24 }, () => 0);
    aprovadas.forEach((v) => { const t = new Date(v.data); if (!isNaN(t)) porHora[t.getHours()]++; });
    const max = Math.max(...porHora, 0), pico = porHora.indexOf(max);
    const criativos = new Map();
    (d.gastos || []).forEach((g) => { if (g.hook || g.retencao) criativos.set(g.conteudo || g.campanha, { nome: g.conteudo || g.campanha, hook: Number(g.hook || 0), retencao: Number(g.retencao || 0), impressoes: Number(g.impressoes || 0) }); });
    $("#painel-horarios").innerHTML = `
      <div class="cartao"><h2>Melhores horários para vender</h2>
        <p class="sub">${max ? `Pico às ${pico}h (${max} venda(s)). Bom horário para olhar as campanhas.` : "Ainda sem vendas aprovadas."}</p>
        <div class="barras-hora">${porHora.map((n, i) => `<i title="${i}h · ${n}" style="height:${max ? Math.max(2, n / max * 100) : 2}%"></i>`).join("")}</div>
        <div class="eixo"><span>1</span><span>5</span><span>9</span><span>13</span><span>17</span><span>21</span><span>23</span></div>
      </div>
      <div class="cartao"><h2>Criativos (vídeo)</h2>
        ${criativos.size ? [...criativos.values()].sort((a, b) => b.hook - a.hook).map((c) => `
          <div class="criativo"><div class="linha"><span>${esc(c.nome)}</span><span>Hook ${pct(c.hook)} · Ret. ${pct(c.retencao)}</span></div>
          <div class="trilha"><i style="width:${Math.min(100, c.hook)}%"></i></div></div>`).join("")
          : `<p class="sub">Sem criativos com hook/retenção ainda — isso aparece quando o Meta Ads estiver conectado e puxando os anúncios.</p>`}
        <p class="sub" style="margin-top:12px">Hook = quem deu play ÷ impressões. Retenção = quem viu 75% ÷ impressões.</p>
      </div>`;
  }

  // ---------- sem login: abre direto no painel ----------

  // ---------- topo / regras ----------
  $("#btn-olho").addEventListener("click", (e) => {
    const oculto = document.body.classList.toggle("valores-ocultos");
    e.currentTarget.setAttribute("aria-pressed", oculto);
    e.currentTarget.title = oculto ? "Mostrar valores" : "Ocultar valores";
  });
  $("#btn-atualizar").addEventListener("click", async (e) => {
    render(ler());
    const cfgA = lerCfg();
    if (cfgA.fbConta && cfgA.fbToken) { const btn = e.currentTarget; btn.disabled = true; try { await puxarCampanhasFacebook(false); } finally { btn.disabled = false; } }
  });
  $("#btn-ver-vendas").addEventListener("click", () => irPara("ofertas"));
  $("#seletor-oferta").addEventListener("change", (e) => {
    filtros.produto = e.target.value === "__todas" ? "todos" : e.target.value;
    salvarFiltros(); render(ler());
  });
  $("#data-inicio").addEventListener("change", (e) => { filtros.inicio = e.target.value; salvarFiltros(); render(ler()); });
  $("#data-fim").addEventListener("change", (e) => { filtros.fim = e.target.value; salvarFiltros(); render(ler()); });
  const regras = lerCfg().painel || {};
  $("#pn-meta-mes").value = regras.metaMes || ""; $("#pn-cpa-max").value = regras.cpaMax || "";
  $("#pn-custos-api").value = regras.custosApi || ""; $("#pn-taxas").value = regras.taxas || "";
  $("#form-painel").addEventListener("submit", (e) => {
    e.preventDefault();
    const c = lerCfg();
    c.painel = { metaMes: Number($("#pn-meta-mes").value) || 0, cpaMax: Number($("#pn-cpa-max").value) || 0,
      custosApi: Number($("#pn-custos-api").value) || 0, taxas: Number($("#pn-taxas").value) || 0 };
    salvarCfg(c); $("#msg-painel").textContent = "Regras e metas salvas ✔"; render(ler());
  });


  // ---------- Ações rápidas (botão + central) ----------
  const folha = $("#acoes-rapidas"), fundo = $("#acoes-fundo"), resultado = $("#acoes-resultado");
  function estadoAcoes() {
    const som = window.configSom ? configSom() : { ligado: true };
    $("#acoes-som-estado").textContent = som.ligado ? "ligado" : "desligado";
    $("#acoes-olho-estado").textContent = document.body.classList.contains("valores-ocultos") ? "ocultos" : "visíveis";
  }
  function abrirAcoes() { resultado.hidden = true; resultado.innerHTML = ""; estadoAcoes(); folha.hidden = false; fundo.hidden = false; }
  function fecharAcoes() { folha.hidden = true; fundo.hidden = true; }
  $("#btn-acoes-rapidas").addEventListener("click", abrirAcoes);
  fundo.addEventListener("click", fecharAcoes);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!folha.hidden) fecharAcoes();
    const sel = $("#seletor-folha"); if (sel && !sel.hidden) { sel.hidden = true; $("#seletor-fundo").hidden = true; }
  });
  const mostrarResultado = (html) => { resultado.innerHTML = html; resultado.hidden = false; resultado.scrollIntoView({ behavior: "smooth", block: "nearest" }); };
  const linhaComp = (rotulo, atual, anterior, formatar) => {
    const dif = (atual == null || anterior == null || !anterior) ? "—" : pct((atual - anterior) / Math.abs(anterior) * 100);
    return `<div class="linha-item"><div>${rotulo}<small>antes: ${anterior == null ? "—" : formatar(anterior)} · variação ${dif}</small></div><b>${atual == null ? "—" : formatar(atual)}</b></div>`;
  };
  document.querySelectorAll("[data-acao]").forEach((b) => b.addEventListener("click", async () => {
    const acao = b.dataset.acao;
    if (acao === "fechar") return fecharAcoes();
    if (acao === "financeiro") { fecharAcoes(); irPara("resumo"); setTimeout(() => $("#cartao-financeiro")?.scrollIntoView({ behavior: "smooth" }), 60); return; }
    if (acao === "comparar") {
      render(ler());
      const r = window.__atomicResumo || {};
      const m = (v) => fmt(v, r.moeda);
      mostrarResultado(`<h3>Comparar períodos</h3><p class="sub" style="margin:0 0 8px">Período escolhido nos filtros × período anterior do mesmo tamanho.</p>`
        + linhaComp("Faturamento", r.vendas ? r.faturamento : null, r.vendasAnt ? r.fatAnterior : null, m)
        + linhaComp("Lucro", (r.vendas || r.gasto) ? r.lucro : null, (r.vendasAnt || r.gastoAnterior) ? r.lucroAnterior : null, m)
        + linhaComp("Gasto com anúncios", r.gasto || null, r.gastoAnterior || null, m)
        + linhaComp("Vendas aprovadas", r.vendas || null, r.vendasAnt || null, (v) => v)
        + linhaComp("Ticket médio", r.ticket, r.ticketAnt, m)
        + ((!r.vendas && !r.vendasAnt) ? `<p class="sub" style="margin:10px 0 0">Sem vendas nos dois períodos ainda — nada pra comparar.</p>` : ""));
      return;
    }
    if (acao === "atualizar") {
      render(ler());
      const cfgA = lerCfg();
      if (cfgA.fbConta && cfgA.fbToken) { mostrarResultado(`<h3>Atualizando…</h3><p class="sub" style="margin:0">Puxando campanhas do Meta Ads.</p>`); await puxarCampanhasFacebook(false); mostrarResultado(`<h3>Atualizado ✔</h3><p class="sub" style="margin:0">Campanhas puxadas do Meta Ads agora.</p>`); }
      else mostrarResultado(`<h3>Atualizado ✔</h3><p class="sub" style="margin:0">Dados relidos neste celular. Conecta no Meta Ads pra puxar campanhas também.</p>`);
      return;
    }
    if (acao === "som") {
      const c = lerCfg(); c.som = { ligado: true, tipo: "caixa", volume: 80, ...(c.som || {}) };
      c.som.ligado = !c.som.ligado; salvarCfg(c);
      const caixa = $("#som-ligado"); if (caixa) caixa.checked = c.som.ligado;
      estadoAcoes();
      mostrarResultado(`<h3>Som de venda ${c.som.ligado ? "ligado 🔊" : "desligado 🔇"}</h3>`);
      if (c.som.ligado && window.tocarSomVenda) tocarSomVenda();
      return;
    }
    if (acao === "olho") { document.body.classList.toggle("valores-ocultos"); estadoAcoes(); return; }
    if (acao === "notificacoes") {
      if (!("Notification" in window)) return mostrarResultado(`<h3>Notificações</h3><p class="sub" style="margin:0">Este navegador não suporta notificações.</p>`);
      if (Notification.permission !== "granted") await Notification.requestPermission();
      if (window.estadoNotificacao) estadoNotificacao();
      if (Notification.permission === "granted" && window.notificarLocal) {
        await notificarLocal("🔔 Notificações de venda ativadas", "Quando cair venda, o Atomic avisa aqui. (teste)", "teste");
        mostrarResultado(`<h3>Notificações ativadas ✔</h3><p class="sub" style="margin:0">Mandei um aviso de teste pra você ver.</p>`);
      } else mostrarResultado(`<h3>Notificações bloqueadas</h3><p class="sub" style="margin:0">Libere nas configurações do navegador/app e toque de novo.</p>`);
      return;
    }
    if (acao === "ajustes") { fecharAcoes(); window.abrirSecaoAjustes ? abrirSecaoAjustes("config-regras") : irPara("ajustes"); return; }
    if (acao === "meta") { window.open("https://adsmanager.facebook.com/adsmanager/manage/campaigns", "_blank"); return; }
  }));

  window.AtomicPainel = { render, puxarCampanhasFacebook };
  let ultimaAberturaCamp = 0;
  document.querySelector('nav button[data-tela="anuncios"]')?.addEventListener("click", () => {
    // Filtros sempre começam limpos: nada de busca/"apenas ativas"/seleção
    // escondendo campanha, conjunto ou anúncio ao abrir a aba.
    abaCamp = "campanhas"; buscaCamp = ""; soAtivos = false; selCampanha = null; selConjunto = null;
    render(ler());
    const cfg = lerCfg();
    if (cfg.fbConta && cfg.fbToken && Date.now() - ultimaAberturaCamp > 60 * 1000) {
      ultimaAberturaCamp = Date.now();
      puxarCampanhasFacebook(false);
    }
  });
  render(ler());
  // Webhook Hotmart→Atomic: puxa vendas do servidor grátis ao abrir e a cada minuto.
  async function sincronizarVendasServidor() {
    const cfg = lerCfg();
    const servidor = (cfg.servidor || "https://atomic-servidor.onrender.com").replace(/\/+$/, "");
    if (!cfg.servidor) { cfg.servidor = servidor; salvarCfg(cfg); }
    try {
      const r = await fetch(servidor + "/vendas");
      if (!r.ok) return;
      const { vendas } = await r.json();
      const d = ler(); d.vendas = d.vendas || [];
      let mudou = false;
      for (const v of vendas || []) {
        if (!v.aprovada || /test postback/i.test(v.oferta || "")) continue;
        if (v.transacao && d.vendas.some((x) => x.transacao === v.transacao)) continue;
        d.vendas.push({ oferta: v.oferta, valor: v.valor, moeda: v.moeda === "EUR" ? "€" : v.moeda,
          status: "aprovada", plataforma: v.gateway === "hotmart" ? "Hotmart" : v.gateway,
          campanha: v.utm_campaign || "", conteudo: v.utm_content || "", origemUtm: v.utm_source || "",
          transacao: v.transacao || "", data: v.data });
        mudou = true;
      }
      if (mudou) { localStorage.setItem(CHAVE, JSON.stringify(d)); render(d); }
    } catch {}
  }
  sincronizarVendasServidor();
  setInterval(sincronizarVendasServidor, 60000);
})();
