"use strict";
// Som de notificação personalizado do Meu Rastreamento.
// Gerado na hora com WebAudio — nenhum arquivo de áudio externo.
// Sons: "caixa" (caixa registradora), "moeda" (moedas caindo), "sino" (sino curto).
(function (global) {
  let ctx = null;
  function audio() {
    if (!ctx) ctx = new (global.AudioContext || global.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  // Uma nota com ataque rápido e queda suave (tipo moeda/sino).
  function nota(ac, destino, freq, inicio, duracao, volume, tipo) {
    const osc = ac.createOscillator();
    const ganho = ac.createGain();
    osc.type = tipo || "sine";
    osc.frequency.value = freq;
    ganho.gain.setValueAtTime(0.0001, inicio);
    ganho.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), inicio + 0.008);
    ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
    osc.connect(ganho).connect(destino);
    osc.start(inicio);
    osc.stop(inicio + duracao + 0.05);
  }
  // Ruído curto filtrado: o "clac" mecânico da caixa / moedas batendo.
  function ruido(ac, destino, inicio, duracao, volume, freqFiltro) {
    const amostras = Math.max(1, Math.floor(ac.sampleRate * duracao));
    const buffer = ac.createBuffer(1, amostras, ac.sampleRate);
    const dados = buffer.getChannelData(0);
    for (let i = 0; i < amostras; i++) dados[i] = (Math.random() * 2 - 1) * (1 - i / amostras);
    const fonte = ac.createBufferSource();
    fonte.buffer = buffer;
    const filtro = ac.createBiquadFilter();
    filtro.type = "bandpass";
    filtro.frequency.value = freqFiltro;
    filtro.Q.value = 1.1;
    const ganho = ac.createGain();
    ganho.gain.value = volume;
    fonte.connect(filtro).connect(ganho).connect(destino);
    fonte.start(inicio);
  }

  const SONS = {
    // Cha-ching: clac da gaveta + duas moedas brilhantes subindo.
    caixa(ac, destino, t, v) {
      ruido(ac, destino, t, 0.07, v * 0.5, 2600);
      nota(ac, destino, 1568, t + 0.05, 0.35, v * 0.55);        // sol agudo
      nota(ac, destino, 2093, t + 0.13, 0.55, v * 0.6);         // dó mais agudo
      nota(ac, destino, 2637, t + 0.13, 0.4, v * 0.22);         // brilho
      ruido(ac, destino, t + 0.13, 0.05, v * 0.25, 5200);
    },
    // Moedas caindo: três pings rápidos descendo/subindo.
    moeda(ac, destino, t, v) {
      nota(ac, destino, 1976, t, 0.3, v * 0.55);
      nota(ac, destino, 2637, t + 0.09, 0.35, v * 0.5);
      nota(ac, destino, 2349, t + 0.18, 0.5, v * 0.55);
      ruido(ac, destino, t + 0.02, 0.04, v * 0.2, 6000);
      ruido(ac, destino, t + 0.11, 0.04, v * 0.18, 6500);
    },
    // Sino curto e limpo, um toque só.
    sino(ac, destino, t, v) {
      nota(ac, destino, 1319, t, 0.9, v * 0.6);
      nota(ac, destino, 2637, t, 0.45, v * 0.18);
      nota(ac, destino, 3951, t, 0.22, v * 0.07);
    }
  };

  // tocar("caixa" | "moeda" | "sino", volume 0..1)
  function tocar(nome, volume) {
    try {
      const ac = audio();
      const v = Math.min(1, Math.max(0, volume == null ? 0.8 : Number(volume)));
      if (!v) return false;
      const mestre = ac.createGain();
      mestre.gain.value = v;
      mestre.connect(ac.destination);
      (SONS[nome] || SONS.caixa)(ac, mestre, ac.currentTime + 0.01, 0.9);
      return true;
    } catch (_) { return false; }
  }

  global.SomPablo = { tocar, nomes: Object.keys(SONS) };
})(typeof window !== "undefined" ? window : globalThis);
