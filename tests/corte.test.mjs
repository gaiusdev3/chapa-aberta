import { test } from 'node:test';
import assert from 'node:assert/strict';
import { otimizarMaterial, planoDeCorte, pontoNaChapa } from '../src/core/nesting.js';
import { novoProjeto, criarModulo } from '../src/core/projeto.js';
import { listaCSV, orcamento, resumoFitas } from '../src/core/lista.js';
import { dxfDaChapa, gcodeDaChapa } from '../src/core/cnc.js';
import { macroFreeCAD } from '../src/core/freecad.js';

const chapa = { comprimento: 2750, largura: 1850, veio: false };
const sobrep = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('nenhuma peça se sobrepõe e todas ficam dentro da chapa (com serra e refilo)', () => {
  const pecas = [];
  let n = 0;
  for (const [c, l, q] of [[720, 544, 10], [770, 544, 6], [770, 100, 8], [717, 397, 8], [2100, 580, 2], [600, 300, 7], [1200, 450, 3]])
    for (let i = 0; i < q; i++) pecas.push({ ref: `p${n++}`, comprimento: c, largura: l });
  const r = otimizarMaterial(pecas, chapa, { serra: 4, refilo: 10 });
  assert.equal(r.grandes.length, 0);
  const total = r.chapas.reduce((s, c) => s + c.pecas.length, 0);
  assert.equal(total, pecas.length);
  for (const ch of r.chapas) {
    for (const p of ch.pecas) {
      assert.ok(p.x >= 10 && p.y >= 10 && p.x + p.w <= 2740 && p.y + p.h <= 1840, JSON.stringify(p));
    }
    for (let i = 0; i < ch.pecas.length; i++) for (let j = i + 1; j < ch.pecas.length; j++) {
      const a = { ...ch.pecas[i], w: ch.pecas[i].w + 4, h: ch.pecas[i].h + 4 };
      assert.ok(!sobrep(a, ch.pecas[j]), `sobreposição ${JSON.stringify(ch.pecas[i])} ${JSON.stringify(ch.pecas[j])}`);
    }
  }
  // área mínima teórica
  const area = pecas.reduce((s, p) => s + p.comprimento * p.largura, 0);
  assert.ok(r.chapas.length <= Math.ceil(area / (2730 * 1830)) + 1, `usou ${r.chapas.length} chapas`);
});

test('material com veio não gira peças', () => {
  const r = otimizarMaterial([{ ref: 'a', comprimento: 1800, largura: 300 }, { ref: 'b', comprimento: 300, largura: 1800 }, { ref: 'c', comprimento: 500, largura: 2000 }], { ...chapa, veio: true }, {});
  for (const p of r.chapas.flatMap((c) => c.pecas)) assert.equal(p.rot, false);
  assert.deepEqual(r.grandes.map((p) => p.ref), ['c']); // 2000 no sentido da largura da chapa não cabe sem girar
});

test('peça maior que a chapa é reportada', () => {
  const r = otimizarMaterial([{ ref: 'g', comprimento: 3000, largura: 600 }], chapa, {});
  assert.equal(r.grandes.length, 1);
  assert.equal(r.chapas.length, 0);
});

test('rotação na chapa é rotação, não espelho', () => {
  const peca = { comprimento: 700, largura: 400 };
  const col = { x: 100, y: 100, w: 400, h: 700, rot: true };
  const a = pontoNaChapa(col, peca, 0, 0), b = pontoNaChapa(col, peca, 700, 0), c = pontoNaChapa(col, peca, 0, 400);
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  assert.ok(cross > 0); // mesma orientação que a peça sem girar (700*400 > 0)
  for (const q of [a, b, c]) assert.ok(q.x >= 100 && q.x <= 500 && q.y >= 100 && q.y <= 800);
});

function projetoExemplo() {
  const pr = novoProjeto();
  for (const id of ['balcao-pia', 'balcao-gaveteiro-3', 'aereo-2-portas', 'torre-forno-micro', 'gabinete-banheiro-portas']) pr.modulos.push(criarModulo(id));
  return pr;
}

test('plano de corte do projeto, orçamento, CSV, DXF, G-code e FreeCAD', () => {
  const pr = projetoExemplo();
  const plano = planoDeCorte(pr);
  assert.ok(plano.totalChapas >= 3);
  for (const g of plano.grupos) assert.equal(g.grandes.length, 0, g.material);
  const orc = orcamento(pr, plano);
  assert.ok(orc.totais.geral > 0);
  assert.ok(resumoFitas(pr)[0].metros > 0);
  const csv = listaCSV(pr);
  assert.match(csv, /^\ufeffMaterial;Qtd;Comprimento/);
  const g = plano.grupos.find((x) => x.material === 'mdf15-branco') || plano.grupos[0];
  const dxf = dxfDaChapa(g, 0);
  assert.match(dxf, /ENTITIES/);
  assert.match(dxf, /FURO_D35_P13/);
  assert.match(dxf, /\r\nEOF\r\n$/);
  const gc = gcodeDaChapa(g, 0, pr.config.cnc);
  assert.match(gc, /G21 G90/);
  assert.match(gc, /M30\n$/);
  assert.ok(!/NaN|undefined/.test(gc + dxf));
  const fc = macroFreeCAD(pr);
  assert.match(fc, /Part::Box/);
  assert.ok(!/NaN|undefined/.test(fc));
});
