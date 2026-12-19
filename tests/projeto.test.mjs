import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ajustarNaParede, novoProjeto, criarModulo, localParaPlanta, plantaParaLocal, encostarNaParede, verificarProjeto, pecasDoModulo, plantaDeLevantamento, caixaNaPlanta, encaixarVizinhos } from '../src/core/projeto.js';

test('transformação local ↔ planta é inversa', () => {
  for (const rot of [0, 90, 180, 270, 33]) {
    const m = { x: 1234, z: -456, rot };
    const p = localParaPlanta(m, 300, 120);
    const l = plantaParaLocal(m, p.x, p.z);
    assert.ok(Math.abs(l.x - 300) < 1e-6 && Math.abs(l.z - 120) < 1e-6);
  }
});

test('encostar na parede: costas na parede e frente para o ambiente', () => {
  const pr = novoProjeto(); // ambiente 3000 × 2400, paredes por fora
  const m = criarModulo('balcao-2-portas');
  const dim = pecasDoModulo(m, pr.config).dim;
  // perto da parede de fundo (z = 0), frente para +z
  let r = encostarNaParede(pr.planta, m, dim, 1500, 200);
  assert.equal(r.rot, 0); assert.equal(r.z, 0);
  Object.assign(m, r);
  let bb = caixaNaPlanta(m, dim);
  assert.deepEqual([bb[1], bb[3]], [0, dim.d]);
  // perto da parede direita (x = 3000): frente para -x
  r = encostarNaParede(pr.planta, m, dim, 2900, 1200);
  Object.assign(m, r);
  bb = caixaNaPlanta(m, dim);
  assert.ok(Math.abs(bb[2] - 3000) < 1e-6, JSON.stringify(bb));
  assert.ok(Math.abs(bb[0] - (3000 - dim.d)) < 1e-6);
  assert.equal(verificarProjeto({ ...pr, modulos: [m] }).filter((a) => a.nivel === 'erro').length, 0);
});

test('conferência acusa módulo dentro da parede e sobreposição', () => {
  const pr = novoProjeto();
  const a = criarModulo('balcao-2-portas', { x: -100, z: 0 });
  const b = criarModulo('balcao-1-porta', { x: 200, z: 0 });
  pr.modulos.push(a, b);
  const av = verificarProjeto(pr).map((x) => x.texto).join('\n');
  assert.match(av, /entra na parede/);
  assert.match(av, /se sobrepõem/);
});

test('aéreo sobre balcão não é sobreposição (alturas diferentes)', () => {
  const pr = novoProjeto();
  pr.modulos.push(criarModulo('balcao-2-portas', { x: 0, z: 0 }), criarModulo('aereo-2-portas', { x: 0, z: 0 }));
  assert.equal(verificarProjeto(pr).filter((x) => /sobrepõem/.test(x.texto)).length, 0);
});

test('encaixe na ponta do vizinho', () => {
  const pr = novoProjeto();
  const a = criarModulo('balcao-2-portas', { x: 0, z: 0 });
  const b = criarModulo('balcao-1-porta', { x: 830, z: 0 });
  pr.modulos.push(a, b);
  encaixarVizinhos(pr, b, pecasDoModulo(b, pr.config).dim);
  assert.equal(b.x, 800);
});

test('importa um levantamento no formato medidas.json', () => {
  const pl = plantaDeLevantamento(JSON.parse(readFileSync(new URL('./fixtures/levantamento.json', import.meta.url), 'utf8')));
  assert.equal(pl.peDireito, 2575);
  assert.equal(pl.paredes.length, 4);
  assert.deepEqual(pl.paredes[0].ret, [-120, -120, 3120, 0]);
  assert.ok(pl.aberturas.some((a) => a.tipo === 'janela'));
  assert.ok(pl.ambientes.some((a) => /Cozinha/.test(a.nome)));
  assert.equal(pl.rebaixos[0].altura, 2375);
});

test('soltar em cima do vizinho na mesma parede encosta na ponta livre', () => {
  const pr = novoProjeto();
  const a = criarModulo('balcao-2-portas', { x: 1000, z: 0 });
  const b = criarModulo('balcao-1-porta', { x: 1700, z: 0 }); // sobrepõe 100 mm
  pr.modulos.push(a, b);
  encaixarVizinhos(pr, b, pecasDoModulo(b, pr.config).dim);
  assert.equal(b.x, 1800);
  const c = criarModulo('balcao-1-porta', { x: 900, z: 0 }); // sobrepõe pela esquerda
  pr.modulos.push(c);
  encaixarVizinhos(pr, c, pecasDoModulo(c, pr.config).dim);
  assert.equal(c.x, 600);
  // aéreo na mesma parede não empurra o balcão (alturas diferentes)
  const d = criarModulo('aereo-2-portas', { x: 1000, z: 0 });
  pr.modulos.push(d);
  encaixarVizinhos(pr, d, pecasDoModulo(d, pr.config).dim);
  assert.equal(d.x, 1000);
});

test('medida que entra na parede é reduzida até encostar', () => {
  const pr = novoProjeto(); // ambiente 3000 × 2400 (paredes por fora)
  const m = criarModulo('aereo-basculante', { x: 2500, z: 0, rot: 0 });
  m.params.largura = 793; // passa 293 mm da parede direita (x = 3000)
  pr.modulos.push(m);
  assert.deepEqual(ajustarNaParede(pr, m), { campo: 'largura', de: 793, para: 500 });
  assert.equal(m.params.largura, 500);
  assert.equal(ajustarNaParede(pr, m), null);
  // girado 270° na parede direita, crescendo para +z até a parede da frente (z = 2400)
  const a = criarModulo('aereo-1-porta', { x: 3000, z: 2000, rot: 270 });
  a.params.largura = 700;
  pr.modulos = [a];
  assert.equal(ajustarNaParede(pr, a).para, 400);
  // profundidade invadindo a parede oposta
  const b = criarModulo('balcao-1-porta', { x: 1000, z: 0, rot: 0 });
  b.params.profundidade = 2600;
  pr.modulos = [b];
  const r = ajustarNaParede(pr, b);
  assert.equal(r.campo, 'profundidade');
  assert.equal(pecasDoModulo(b, pr.config).dim.d, 2400);
});
