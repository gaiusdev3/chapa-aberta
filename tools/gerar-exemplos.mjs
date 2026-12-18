// Gera exemplos/cozinha.json e exemplos/banheiro.json a partir da biblioteca.
import { writeFileSync } from 'node:fs';
import { novoProjeto, criarModulo, plantaRetangular, verificarProjeto } from '../src/core/projeto.js';

function salvar(pr, arq) {
  const av = verificarProjeto(pr).filter((a) => a.nivel === 'erro');
  if (av.length) { console.error(arq, av); process.exit(1); }
  pr.criadoEm = '2026-12-18T00:00:00.000Z';
  writeFileSync(new URL(`../exemplos/${arq}`, import.meta.url), JSON.stringify(pr, null, 1));
  console.log('ok', arq, pr.modulos.length, 'módulos');
}

// Cozinha em L, 3,20 × 2,60 m
{
  const pr = novoProjeto('Exemplo · cozinha em L');
  pr.planta = plantaRetangular('Cozinha', 3200, 2600, 2600);
  pr.planta.aberturas = [
    { id: 'J1', tipo: 'janela', nome: 'Janela', ret: [900, -150, 2100, 0], altura: 1100, peitoril: 1100 },
    { id: 'P1', tipo: 'porta', nome: 'Porta', ret: [2300, 2600, 3100, 2750], altura: 2100, peitoril: 0 },
  ];
  // parede do fundo (z = 0, frente para +z)
  let x = 0;
  const fundo = [['espaco-geladeira', 700], ['balcao-gaveteiro-3', 500], ['balcao-pia', 1200], ['balcao-cooktop', 600]];
  for (const [id, w] of fundo) { const m = criarModulo(id, { x, z: 0, rot: 0 }); m.params.largura = w; pr.modulos.push(m); x += w; }
  // aéreos fora da janela (janela de 900 a 2100)
  pr.modulos.push(criarModulo('aereo-basculante', { x: 0, z: 0, rot: 0, params: { largura: 700, elevacao: 1900 } }));
  pr.modulos.push(criarModulo('aereo-2-portas', { x: 2200, z: 0, rot: 0, params: { largura: 800 } }));
  // parede direita (x = 3200, frente para -x): torre
  const torre = criarModulo('torre-forno-micro', { x: 3200, z: 600, rot: 270 });
  pr.modulos.push(torre);
  pr.modulos.push(criarModulo('balcao-2-portas', { x: 3200, z: 1200, rot: 270, params: { largura: 800 } }));
  salvar(pr, 'cozinha.json');
}

// Banheiro 1,60 × 2,20 m
{
  const pr = novoProjeto('Exemplo · banheiro');
  pr.planta = plantaRetangular('Banheiro', 1600, 2200, 2500);
  pr.planta.aberturas = [{ id: 'P1', tipo: 'porta', nome: 'Porta', ret: [800, 2200, 1500, 2350], altura: 2100, peitoril: 0 }];
  pr.modulos.push(criarModulo('gabinete-banheiro-portas', { x: 0, z: 0, rot: 0 }));
  pr.modulos.push(criarModulo('espelheira', { x: 100, z: 0, rot: 0 }));
  pr.modulos.push(criarModulo('armario-sobre-vaso', { x: 0, z: 1500, rot: 90 }));
  salvar(pr, 'banheiro.json');
}
