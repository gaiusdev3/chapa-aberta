import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novoProjeto, criarModulo, pecasDoModulo, todasAsPecas } from '../src/core/projeto.js';
import { MODELOS } from '../src/core/modelos.js';

const cfg = novoProjeto().config;

test('todos os modelos da biblioteca geram peças sem erro', () => {
  for (const m of MODELOS) {
    const mod = criarModulo(m.id);
    const g = pecasDoModulo(mod, cfg);
    assert.equal(g.erro, null, `${m.id}: ${g.erro}`);
    if (!['espaco', 'tampo'].includes(m.params.tipo)) assert.ok(g.pecas.length > 0, m.id);
    for (const p of g.pecas) {
      assert.ok(p.comprimento > 0 && p.largura > 0, `${m.id} ${p.nome}`);
      for (const f of p.furos) {
        assert.ok(f.x >= 0 && f.x <= p.comprimento && f.y >= 0 && f.y <= p.largura, `${m.id} ${p.nome} furo fora da peça ${JSON.stringify(f)} em ${p.comprimento}x${p.largura}`);
      }
    }
  }
});

test('balcão 2 portas 800×720×550 tem as medidas esperadas', () => {
  const g = pecasDoModulo(criarModulo('balcao-2-portas'), cfg);
  const por = (n) => g.pecas.filter((p) => p.nome === n);
  assert.equal(por('Lateral esquerda')[0].comprimento, 720);
  assert.equal(por('Lateral esquerda')[0].largura, 544); // 550 - fundo 6
  assert.equal(por('Base')[0].comprimento, 770);         // 800 - 2×15
  assert.equal(por('Travessa frontal')[0].largura, 100);
  const portas = g.pecas.filter((p) => p.nome.startsWith('Porta'));
  assert.equal(portas.length, 2);
  // (800 - 2×1,5 - 3) / 2 = 397 ; altura 720 - 3 = 717
  assert.equal(portas[0].largura, 397);
  assert.equal(portas[0].comprimento, 717);
  assert.equal(g.ferragens['dobradica-35'], 4);
  assert.equal(g.ferragens['pe-regulavel'], 4);
  assert.equal(g.ferragens['suporte-prateleira'], 4);
  assert.equal(g.dim.h, 820);
});

test('gaveteiro: frentes somam a altura e a corrediça cabe', () => {
  const g = pecasDoModulo(criarModulo('balcao-gaveteiro-3'), cfg);
  const frentes = g.pecas.filter((p) => p.nome === 'Frente de gaveta');
  assert.equal(frentes.length, 3);
  const soma = frentes.reduce((s, p) => s + p.largura, 0) + 2 * 3;
  assert.ok(Math.abs(soma - 717) < 0.2, String(soma));
  assert.equal(g.ferragens['corredica-500'], 3);
  // caixa da gaveta: 500 - 30 - 2×12,7 = 444,6 de largura externa
  const fundo = g.pecas.find((p) => p.nome === 'Gaveta · fundo');
  assert.equal(fundo.largura, 444.6);
});

test('peças 3D ficam dentro do volume do módulo', () => {
  for (const id of ['balcao-gaveta-porta', 'torre-forno-micro', 'aereo-2-portas', 'gabinete-banheiro-gavetas']) {
    const g = pecasDoModulo(criarModulo(id), cfg);
    for (const p of g.pecas) {
      const b = p.box;
      assert.ok(b.x >= -0.1 && b.y >= -0.1 && b.z >= -0.1, `${id} ${p.nome}`);
      assert.ok(b.x + b.w <= g.dim.w + 0.1 && b.y + b.h <= g.dim.h + 0.1 && b.z + b.d <= g.dim.d + 0.1, `${id} ${p.nome} ${JSON.stringify(b)} dim ${JSON.stringify(g.dim)}`);
    }
  }
});

test('medida impossível vira erro legível, não exceção', () => {
  const m = criarModulo('balcao-gaveteiro-3');
  m.params.altura = 200;
  const g = pecasDoModulo(m, cfg);
  assert.match(g.erro, /altura/i);
});

test('todasAsPecas numera peças por módulo', () => {
  const pr = novoProjeto();
  pr.modulos.push(criarModulo('aereo-1-porta'));
  const ps = todasAsPecas(pr);
  assert.ok(ps.every((p) => p.id.startsWith(pr.modulos[0].id)));
});

test('balcão de canto: frente fixa no lado cego e porta no resto', () => {
  const g = pecasDoModulo(criarModulo('balcao-canto-cego'), cfg);
  const fixa = g.pecas.find((p) => p.nome === 'Frente fixa (canto cego)');
  const porta = g.pecas.find((p) => p.nome === 'Porta');
  assert.equal(fixa.largura, 598.5);           // 600 - folga externa 1,5
  assert.equal(porta.largura, 1000 - 1.5 - 600 - 3); // 395,5
  assert.equal(fixa.box.x, 1.5);
  assert.equal(porta.box.x, 603);
  assert.ok(porta.box.x >= fixa.box.x + fixa.box.w);
  assert.equal(g.ferragens['dobradica-35'], 2);
});

test('tampo de porcelanato não entra no corte e vira item à parte', () => {
  const m = criarModulo('tampo-porcelanato');
  const g = pecasDoModulo(m, cfg);
  assert.equal(g.pecas.length, 0);
  assert.deepEqual(g.dim, { w: 1200, h: 30, d: 600 });
  assert.match(g.extras[0], /0,72 m²/);
});

test('puxador dourado conta a ferragem certa', () => {
  const m = criarModulo('balcao-2-portas');
  m.params.padroes = { puxador: { ...cfg.padroes.puxador, tipo: 'barra', acabamento: 'dourado' } };
  const g = pecasDoModulo(m, cfg);
  assert.equal(g.ferragens['puxador-barra-128-dourado'], 2);
  assert.equal(g.ferragens['puxador-barra-128'], undefined);
});

test('puxador concha: dois furos a 96 mm dentro da frente e ferragem pelo acabamento', () => {
  for (const id of ['balcao-gaveteiro-3', 'balcao-2-portas', 'aereo-1-porta']) {
    const m = criarModulo(id);
    m.params.padroes = { puxador: { ...cfg.padroes.puxador, tipo: 'concha', acabamento: 'champanhe' } };
    const g = pecasDoModulo(m, cfg);
    const frentes = g.pecas.filter((p) => /^(Porta|Frente de gaveta)/.test(p.nome));
    assert.equal(g.ferragens['puxador-concha-champanhe'], frentes.length, id);
    for (const f of frentes) {
      const fs = f.furos.filter((x) => x.diam === 5);
      assert.equal(fs.length, 2, `${id} ${f.nome}`);
      assert.equal(Math.hypot(fs[0].x - fs[1].x, fs[0].y - fs[1].y), 96);
      for (const x of fs) assert.ok(x.x >= 0 && x.x <= f.comprimento && x.y >= 0 && x.y <= f.largura);
    }
  }
});

test('tampo com recorte informa o furo e passa o recorte para o 3D', () => {
  const m = criarModulo('tampo-porcelanato');
  m.params.recortes = [{ nome: 'da cuba', x: 300, z: 90, w: 560, d: 420 }];
  const g = pecasDoModulo(m, cfg);
  assert.equal(g.visual[0].recortes.length, 1);
  assert.match(g.extras.join(' '), /Recorte da cuba 560 × 420 mm/);
});

test('duas basculantes lado a lado', () => {
  const m = criarModulo('aereo-basculante');
  m.params.largura = 1750;
  m.params.frentes = [{ tipo: 'basculante', altura: '*', portas: 2 }];
  const g = pecasDoModulo(m, cfg);
  const ps = g.pecas.filter((p) => p.nome.startsWith('Porta basculante'));
  assert.equal(ps.length, 2);
  assert.equal(ps[0].comprimento, (1750 - 3 - 3) / 2);
  assert.equal(ps[0].box.y, ps[1].box.y);
  assert.ok(ps[1].box.x > ps[0].box.x + ps[0].box.w);
  assert.equal(g.ferragens['pistao-gas'], 4);
});

test('balcão de pia sem travessas deitadas (topo "pia")', () => {
  const m = criarModulo('balcao-pia');
  m.params.topo = 'pia';
  const g = pecasDoModulo(m, cfg);
  assert.ok(!g.pecas.some((p) => p.nome === 'Travessa frontal' || p.nome === 'Travessa traseira'));
  const r = g.pecas.find((p) => p.nome === 'Travessa frontal em pé');
  assert.equal(r.box.h, 100);
  assert.ok(r.box.z + r.box.d <= 550 + 0.1);
});

test('frente shaker anota usinagem e botão dourado conta ferragem própria', () => {
  const m = criarModulo('aereo-2-portas');
  m.params.estiloFrente = 'shaker';
  m.params.padroes = { puxador: { ...cfg.padroes.puxador, tipo: 'botao', acabamento: 'dourado' } };
  const g = pecasDoModulo(m, cfg);
  assert.ok(g.pecas.filter((p) => p.nome.startsWith('Porta')).every((p) => /shaker/.test(p.obs)));
  assert.equal(g.ferragens['puxador-botao-dourado'], 2);
});
