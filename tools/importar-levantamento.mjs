#!/usr/bin/env node
// Converte um levantamento (medidas.json, em cm) para um projeto do Chapa Aberta.
// Uso: node tools/importar-levantamento.mjs medidas.json saida.chapa-aberta.json ["Nome do projeto"]
import { readFileSync, writeFileSync } from 'node:fs';
import { novoProjeto, plantaDeLevantamento, ehLevantamento } from '../src/core/projeto.js';

const [, , entrada, saida, nome] = process.argv;
if (!entrada || !saida) {
  console.error('Uso: node tools/importar-levantamento.mjs medidas.json saida.chapa-aberta.json ["Nome"]');
  process.exit(1);
}
const lev = JSON.parse(readFileSync(entrada, 'utf8'));
if (!ehLevantamento(lev)) { console.error('Arquivo sem paredes[].retangulo_cm'); process.exit(1); }
const pr = novoProjeto(nome || 'Levantamento importado');
pr.planta = plantaDeLevantamento(lev);
writeFileSync(saida, JSON.stringify(pr, null, 1));
console.log(`OK: ${pr.planta.paredes.length} paredes, ${pr.planta.aberturas.length} aberturas, ${pr.planta.ambientes.length} ambientes → ${saida}`);
