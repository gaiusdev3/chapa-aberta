import { estado } from './estado.js';
import { pecasDoModulo, encostarNaParede, encaixarVizinhos, caixaNaPlanta, alturaDoTeto } from '../core/projeto.js';

export function ehAlto(m) { return Number(m.params.elevacao || 0) >= 900; }

/** Coloca o módulo com o centro no ponto, encostando na parede mais próxima. */
export function posicionar(m, alvo, livre, projeto = estado.projeto) {
  const dim = pecasDoModulo(m, projeto.config).dim;
  if (!livre) {
    const r = encostarNaParede(projeto.planta, m, dim, alvo.x, alvo.z, 350);
    if (r) {
      Object.assign(m, { x: r.x, z: r.z, rot: r.rot });
      // ajusta a posição ao longo da parede para seguir o mouse
      encaixarVizinhos(projeto, m, dim);
      return;
    }
  }
  const t = (m.rot || 0) * Math.PI / 180;
  const ox = (dim.w / 2) * Math.cos(t) + (dim.d / 2) * Math.sin(t);
  const oz = -(dim.w / 2) * Math.sin(t) + (dim.d / 2) * Math.cos(t);
  m.x = Math.round(alvo.x - ox); m.z = Math.round(alvo.z - oz);
}


/**
 * Ímã do gizmo: aproxima bordas do móvel de paredes, teto/rebaixo, chão e bordas de outros móveis
 * (dentro de `raio` mm), só nos eixos que estão sendo arrastados. Devolve a posição ajustada.
 */
export function imantar(projeto, m, alvo, eixos = 'XYZ', raio = 60) {
  const dim = pecasDoModulo(m, projeto.config).dim;
  const tmp = { ...m, x: alvo.x, z: alvo.z };
  const bb = caixaNaPlanta(tmp, dim);
  const outros = projeto.modulos.filter((o) => o.id !== m.id && !o.params.embutido).map((o) => {
    const od = pecasDoModulo(o, projeto.config).dim;
    const e = Number(o.params.elevacao || 0);
    return { bb: caixaNaPlanta(o, od), y0: e, y1: e + od.h };
  });
  const y0 = alvo.y, y1 = alvo.y + dim.h;
  const cruza = (a0, a1, b0, b1, folga = 0) => a0 < b1 + folga && b0 < a1 + folga;
  const melhor = (bordas, alvos) => {
    let d = null;
    for (const b of bordas) for (const t of alvos) { const v = t - b; if (Math.abs(v) <= raio && (d == null || Math.abs(v) < Math.abs(d))) d = v; }
    return d || 0;
  };
  const r = { ...alvo };
  if (eixos.includes('X')) {
    const ts = [];
    for (const w of projeto.planta.paredes) if (cruza(bb[1], bb[3], w.ret[1], w.ret[3])) ts.push(w.ret[0], w.ret[2]);
    for (const o of outros) if (cruza(bb[1], bb[3], o.bb[1], o.bb[3], 300)) ts.push(o.bb[0], o.bb[2]);
    r.x += melhor([bb[0], bb[2]], ts);
  }
  if (eixos.includes('Z')) {
    const ts = [];
    for (const w of projeto.planta.paredes) if (cruza(bb[0], bb[2], w.ret[0], w.ret[2])) ts.push(w.ret[1], w.ret[3]);
    for (const o of outros) if (cruza(bb[0], bb[2], o.bb[0], o.bb[2], 300)) ts.push(o.bb[1], o.bb[3]);
    r.z += melhor([bb[1], bb[3]], ts);
  }
  if (eixos.includes('Y')) {
    const teto = alturaDoTeto(projeto.planta, bb);
    const tb = [0], tt = [teto];
    for (const o of outros) if (cruza(bb[0], bb[2], o.bb[0], o.bb[2], 5) && cruza(bb[1], bb[3], o.bb[1], o.bb[3], 5)) { tb.push(o.y1, o.y0); tt.push(o.y0, o.y1); }
    const d0 = melhor([y0], tb), d1 = melhor([y1], tt);
    const d = !d0 ? d1 : !d1 ? d0 : (Math.abs(d0) <= Math.abs(d1) ? d0 : d1);
    r.y = Math.max(0, Math.min(teto - dim.h, r.y + d));
  }
  r.y = Math.max(0, r.y);
  return r;
}
