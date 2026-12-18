// Exportação para CNC: DXF (R12, aceito por praticamente todo CAM) e G-code experimental.
import { pontoNaChapa } from './nesting.js';

const f3 = (v) => (Math.round(v * 1000) / 1000).toString();

class DXF {
  constructor() { this.e = []; }
  linha(layer, x1, y1, x2, y2) { this.e.push(['0', 'LINE', '8', layer, '10', f3(x1), '20', f3(y1), '30', '0', '11', f3(x2), '21', f3(y2), '31', '0']); }
  retangulo(layer, x, y, w, h) {
    const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const out = ['0', 'POLYLINE', '8', layer, '66', '1', '10', '0', '20', '0', '30', '0', '70', '1'];
    for (const [px, py] of pts) out.push('0', 'VERTEX', '8', layer, '10', f3(px), '20', f3(py), '30', '0');
    out.push('0', 'SEQEND', '8', layer);
    this.e.push(out);
  }
  circulo(layer, x, y, r) { this.e.push(['0', 'CIRCLE', '8', layer, '10', f3(x), '20', f3(y), '30', '0', '40', f3(r)]); }
  texto(layer, x, y, h, txt) { this.e.push(['0', 'TEXT', '8', layer, '10', f3(x), '20', f3(y), '30', '0', '40', f3(h), '1', txt.replace(/[^\x20-\x7e]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '') || '?')]); }
  toString() {
    const camadas = [...new Set(this.e.map((x) => x[3]))];
    const cor = (n) => (n === 'CHAPA' ? 8 : n.startsWith('CORTE') ? 1 : n.startsWith('FURO') ? 5 : 3);
    const tabelas = ['0', 'SECTION', '2', 'TABLES',
      '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0', '0', 'ENDTAB',
      '0', 'TABLE', '2', 'LAYER', '70', String(camadas.length),
      ...camadas.flatMap((n) => ['0', 'LAYER', '2', n, '70', '0', '62', String(cor(n)), '6', 'CONTINUOUS']),
      '0', 'ENDTAB', '0', 'ENDSEC'];
    return ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', ...tabelas, '0', 'SECTION', '2', 'ENTITIES', ...this.e.flat(), '0', 'ENDSEC', '0', 'EOF'].join('\r\n') + '\r\n';
  }
}

export const camadaFuro = (f) => `FURO_D${String(f.diam).replace('.', ',')}_P${String(f.prof).replace('.', ',')}`;

/**
 * DXF de uma chapa. Convenção: origem no canto inferior esquerdo da chapa,
 * vista de cima com a face A das peças para cima (o desenho fica igual ao da tela).
 * Camadas: CHAPA, CORTE (contorno das peças), FURO_D<diâmetro>_P<profundidade>, ETIQUETA.
 */
export function dxfDaChapa(grupo, chapaIdx) {
  const ch = grupo.chapas[chapaIdx];
  const { comprimento: W, largura: H, espessura } = grupo.chapa;
  const d = new DXF();
  const Y = (y) => H - y;
  d.retangulo('CHAPA', 0, 0, W, H);
  for (const c of ch.pecas) {
    const p = grupo.pecas[c.ref];
    d.retangulo(`CORTE_P${espessura}`, c.x, Y(c.y + c.h), c.w, c.h);
    for (const f of p.furos) {
      const q = pontoNaChapa(c, p, f.x, f.y);
      d.circulo(camadaFuro(f), q.x, Y(q.y), f.diam / 2);
    }
    const th = Math.max(8, Math.min(30, Math.min(c.w, c.h) / 6));
    d.texto('ETIQUETA', c.x + 10, Y(c.y + c.h / 2), th, `${p.nome} ${p.comprimento}x${p.largura}`);
  }
  return d.toString();
}

/**
 * G-code EXPERIMENTAL (mm, Z0 = face de cima da chapa). Furos e depois contornos
 * com compensação externa do raio da fresa, em passes. SIMULE no seu CAM antes de usar.
 */
export function gcodeDaChapa(grupo, chapaIdx, cnc) {
  const ch = grupo.chapas[chapaIdx];
  const { largura: H, espessura } = grupo.chapa;
  const R = cnc.ferramenta / 2;
  const L = [];
  const g = (s) => L.push(s);
  const Y = (y) => H - y;
  g(`(Chapa Aberta - ${grupo.chapa.nome} - chapa ${chapaIdx + 1})`);
  g('(EXPERIMENTAL: confira origem, fixacao e simule antes de cortar)');
  g(`(Fresa de topo D${cnc.ferramenta} - Z0 na face superior da chapa - origem X0 Y0 no canto inferior esquerdo)`);
  g('G21 G90 G17');
  g(`M3 S${cnc.rpm}`);
  g(`G0 Z${cnc.zSeguro}`);
  const passes = (prof) => { const out = []; for (let z = cnc.passo; z < prof; z += cnc.passo) out.push(z); out.push(prof); return out; };
  // Furos: os menores que a fresa pedem broca própria (pausa M0 para trocar)
  const furos = [];
  for (const c of ch.pecas) {
    const p = grupo.pecas[c.ref];
    for (const f of p.furos) { const q = pontoNaChapa(c, p, f.x, f.y); furos.push({ ...f, x: q.x, y: Y(q.y), peca: p.nome }); }
  }
  const pequenos = furos.filter((f) => f.diam < cnc.ferramenta - 0.01);
  const grandes = furos.filter((f) => f.diam >= cnc.ferramenta - 0.01);
  const diams = [...new Set(pequenos.map((f) => f.diam))].sort((a, b) => a - b);
  for (const d of diams) {
    g('M5'); g(`G0 Z${cnc.zSeguro}`);
    g(`(TROCA DE FERRAMENTA: coloque a broca D${d} e zere o Z na face da chapa)`);
    g('M0'); g(`M3 S${cnc.rpm}`);
    for (const f of pequenos.filter((x) => x.diam === d)) {
      const prof = Math.min(f.prof, espessura + cnc.profExtra);
      g(`(furo D${f.diam} P${f.prof} - ${f.peca})`);
      g(`G0 X${f3(f.x)} Y${f3(f.y)}`); g('G0 Z2');
      g(`G1 Z${f3(-prof)} F${cnc.mergulho}`); g(`G0 Z${cnc.zSeguro}`);
    }
  }
  if (diams.length) {
    g('M5'); g(`G0 Z${cnc.zSeguro}`);
    g(`(TROCA DE FERRAMENTA: volte a fresa de topo D${cnc.ferramenta} e zere o Z na face da chapa)`);
    g('M0'); g(`M3 S${cnc.rpm}`);
  }
  for (const f of grandes) {
    const { x, y } = f;
    const prof = Math.min(f.prof, espessura + cnc.profExtra);
    g(`(furo D${f.diam} P${f.prof} - ${f.peca})`);
    if (f.diam <= cnc.ferramenta + 0.01) {
      g(`G0 X${f3(x)} Y${f3(y)}`); g('G0 Z2');
      g(`G1 Z${f3(-prof)} F${cnc.mergulho}`); g(`G0 Z${cnc.zSeguro}`);
    } else {
      // bolsão circular: círculos concêntricos do centro para fora
      const raios = []; const rFinal = f.diam / 2 - R;
      for (let r = Math.min(R * 0.8, rFinal); r < rFinal; r += R * 0.8) raios.push(r);
      raios.push(rFinal);
      g(`G0 X${f3(x)} Y${f3(y)}`); g('G0 Z2');
      for (const z of passes(prof)) {
        g(`G1 Z${f3(-z)} F${cnc.mergulho}`);
        for (const r of raios) { g(`G1 X${f3(x + r)} Y${f3(y)} F${cnc.avanco}`); g(`G2 X${f3(x + r)} Y${f3(y)} I${f3(-r)} J0`); }
        g(`G1 X${f3(x)} Y${f3(y)}`);
      }
      g(`G0 Z${cnc.zSeguro}`);
    }
  }
  // Contornos: peças menores primeiro
  const ordem = ch.pecas.slice().sort((a, b) => a.w * a.h - b.w * b.h);
  const profTotal = espessura + cnc.profExtra;
  for (const c of ordem) {
    const p = grupo.pecas[c.ref];
    const x0 = c.x - R, x1 = c.x + c.w + R, y0 = Y(c.y + c.h) - R, y1 = Y(c.y) + R;
    g(`(contorno ${p.nome} ${p.comprimento}x${p.largura})`);
    g(`G0 X${f3(x0)} Y${f3(y0)}`); g('G0 Z2');
    for (const z of passes(profTotal)) {
      g(`G1 Z${f3(-z)} F${cnc.mergulho}`);
      // sentido convencional para corte externo (horário visto de cima)
      g(`G1 X${f3(x0)} Y${f3(y1)} F${cnc.avanco}`);
      g(`G1 X${f3(x1)} Y${f3(y1)}`);
      g(`G1 X${f3(x1)} Y${f3(y0)}`);
      g(`G1 X${f3(x0)} Y${f3(y0)}`);
    }
    g(`G0 Z${cnc.zSeguro}`);
  }
  g('M5'); g('G0 X0 Y0'); g('M30');
  return L.join('\n') + '\n';
}

export function etiquetasCSV(plano) {
  const linhas = [['Chapa', 'Material', 'Peça', 'Módulo', 'Comprimento', 'Largura', 'X', 'Y', 'Girada', 'Fitas', 'Furos']];
  plano.grupos.forEach((g) => g.chapas.forEach((ch, i) => ch.pecas.forEach((c) => {
    const p = g.pecas[c.ref];
    const fitas = ['c1', 'c2', 'l1', 'l2'].filter((k) => p.fitas[k]).join(' ').toUpperCase();
    linhas.push([i + 1, g.chapa.nome, p.nome, p.moduloNome, p.comprimento, p.largura, c.x, c.y, c.rot ? 'Sim' : 'Não', fitas, p.furos.length]);
  })));
  return '\ufeff' + linhas.map((l) => l.map((v) => /[;"]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v).replace(/^(\d+)\.(\d+)$/, '$1,$2')).join(';')).join('\r\n') + '\r\n';
}
