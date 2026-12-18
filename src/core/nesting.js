// Otimizador de plano de corte (guilhotina), adequado para seccionadora e CNC.
// Testa várias ordenações e regras de divisão e fica com o melhor resultado:
// menos chapas e, empatando, a última chapa mais vazia (sobra aproveitável).
import { todasAsPecas } from './projeto.js';

const ORDENS = {
  area: (a, b) => b.w * b.h - a.w * a.h,
  maiorLado: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  perimetro: (a, b) => (b.w + b.h) - (a.w + a.h),
  comprimento: (a, b) => b.w - a.w || b.h - a.h,
  largura: (a, b) => b.h - a.h || b.w - a.w,
};

function empacotar(itens, W, H, k, girar, ordem, regraDiv, regraEnc) {
  const lista = itens.slice().sort(ORDENS[ordem]);
  const chapas = [];
  const novaChapa = () => { const c = { livres: [{ x: 0, y: 0, w: W + k, h: H + k }], pecas: [] }; chapas.push(c); return c; };
  for (const it of lista) {
    let feito = false;
    for (const ch of chapas) { if (colocar(ch, it)) { feito = true; break; } }
    if (!feito) {
      const ch = novaChapa();
      if (!colocar(ch, it)) return null;
    }
  }
  return chapas;

  function colocar(ch, it) {
    let melhor = null;
    const orientacoes = [[it.w, it.h, false]];
    if (girar && it.girar) orientacoes.push([it.h, it.w, true]);
    ch.livres.forEach((f, i) => {
      for (const [w, h, rot] of orientacoes) {
        const ww = w + k, hh = h + k;
        if (ww <= f.w + 1e-6 && hh <= f.h + 1e-6) {
          const sobraA = f.w * f.h - ww * hh;
          const sobraCurta = Math.min(f.w - ww, f.h - hh);
          const nota = regraEnc === 'area' ? [sobraA, sobraCurta] : [sobraCurta, sobraA];
          if (!melhor || nota[0] < melhor.nota[0] - 1e-6 || (Math.abs(nota[0] - melhor.nota[0]) < 1e-6 && nota[1] < melhor.nota[1])) melhor = { i, w, h, ww, hh, rot, nota };
        }
      }
    });
    if (!melhor) return false;
    const f = ch.livres[melhor.i];
    ch.pecas.push({ ref: it.ref, x: f.x, y: f.y, w: melhor.w, h: melhor.h, rot: melhor.rot });
    // divide o retângulo livre (corte de guilhotina)
    const restoW = f.w - melhor.ww, restoH = f.h - melhor.hh;
    let a, b;
    const horizontal = regraDiv === 'menor' ? restoW < restoH : restoW >= restoH;
    if (horizontal) {
      a = { x: f.x + melhor.ww, y: f.y, w: restoW, h: melhor.hh };
      b = { x: f.x, y: f.y + melhor.hh, w: f.w, h: restoH };
    } else {
      a = { x: f.x + melhor.ww, y: f.y, w: restoW, h: f.h };
      b = { x: f.x, y: f.y + melhor.hh, w: melhor.ww, h: restoH };
    }
    ch.livres.splice(melhor.i, 1);
    for (const r of [a, b]) if (r.w > k + 1 && r.h > k + 1) ch.livres.push(r);
    return true;
  }
}

/**
 * pecas: [{ref, comprimento, largura}], chapa: {comprimento, largura, veio}
 * opcoes: {serra, refilo, girarSemVeio}
 */
export function otimizarMaterial(pecas, chapa, opcoes) {
  const k = opcoes.serra ?? 4, ref = opcoes.refilo ?? 10;
  const W = chapa.comprimento - 2 * ref, H = chapa.largura - 2 * ref;
  const girar = chapa.veio ? false : opcoes.girarSemVeio !== false;
  const grandes = [];
  const itens = [];
  for (const p of pecas) {
    const cabeNormal = p.comprimento <= W && p.largura <= H;
    const cabeGirada = girar && p.largura <= W && p.comprimento <= H;
    if (!cabeNormal && !cabeGirada) { grandes.push(p); continue; }
    itens.push({ ref: p.ref, w: p.comprimento, h: p.largura, girar: cabeGirada });
  }
  let melhor = null;
  for (const ordem of Object.keys(ORDENS)) for (const div of ['menor', 'maior']) for (const enc of ['area', 'lado']) {
    const r = empacotar(itens, W, H, k, girar, ordem, div, enc);
    if (!r) continue;
    const ult = r[r.length - 1];
    const usoUlt = ult ? ult.pecas.reduce((s, p) => s + p.w * p.h, 0) : 0;
    const nota = r.length * 1e13 + usoUlt;
    if (!melhor || nota < melhor.nota) melhor = { nota, chapas: r, ordem, div, enc };
  }
  const chapas = (melhor?.chapas || []).map((c) => {
    const area = c.pecas.reduce((s, p) => s + p.w * p.h, 0);
    return {
      pecas: c.pecas.map((p) => ({ ...p, x: p.x + ref, y: p.y + ref })),
      sobras: c.livres.filter((f) => f.w - k >= 100 && f.h - k >= 100).map((f) => ({ x: f.x + ref, y: f.y + ref, w: Math.min(f.w - k, W - f.x), h: Math.min(f.h - k, H - f.y) })).filter((f) => f.w > 0 && f.h > 0),
      aproveitamento: area / (chapa.comprimento * chapa.largura),
    };
  });
  const areaP = chapas.reduce((s, c) => s + c.pecas.reduce((t, p) => t + p.w * p.h, 0), 0);
  return { chapas, grandes, aproveitamento: chapas.length ? areaP / (chapas.length * chapa.comprimento * chapa.largura) : 0,
    estrategia: melhor ? `${melhor.ordem}/${melhor.div}/${melhor.enc}` : '' };
}

/** Plano de corte do projeto inteiro, separado por material. */
export function planoDeCorte(projeto) {
  const pecas = todasAsPecas(projeto);
  const porMat = {};
  for (const p of pecas) (porMat[p.material] ||= []).push({ ...p, ref: p.id });
  const grupos = [];
  for (const [material, lista] of Object.entries(porMat)) {
    const chapa = projeto.config.chapas[material];
    const r = otimizarMaterial(lista, chapa, projeto.config.corte);
    grupos.push({ material, chapa, ...r, pecas: Object.fromEntries(lista.map((p) => [p.ref, p])) });
  }
  return { grupos, totalChapas: grupos.reduce((s, g) => s + g.chapas.length, 0) };
}

/** Transforma um ponto da peça (x ao longo do comprimento, y a partir de c1) para a chapa. */
export function pontoNaChapa(colocada, peca, px, py) {
  if (!colocada.rot) return { x: colocada.x + px, y: colocada.y + py };
  // girada 90°: comprimento da peça fica no eixo y da chapa
  return { x: colocada.x + (peca.largura - py), y: colocada.y + px };
}
