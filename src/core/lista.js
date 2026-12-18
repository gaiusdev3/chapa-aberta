// Lista de corte, fitas, ferragens e orçamento.
import { todasAsPecas, pecasDoModulo } from './projeto.js';

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

export function fitaDaPeca(p) {
  let mm = 0;
  if (p.fitas.c1) mm += p.comprimento;
  if (p.fitas.c2) mm += p.comprimento;
  if (p.fitas.l1) mm += p.largura;
  if (p.fitas.l2) mm += p.largura;
  return mm;
}

/** Agrupa peças iguais (material, medidas, fitas e furação). */
export function listaConsolidada(projeto) {
  const grupos = new Map();
  for (const p of todasAsPecas(projeto)) {
    const furos = JSON.stringify(p.furos);
    const chave = [p.material, p.comprimento, p.largura, p.fitas.c1, p.fitas.c2, p.fitas.l1, p.fitas.l2, p.nome, furos].join('|');
    if (!grupos.has(chave)) grupos.set(chave, { ...p, qtd: 0, modulos: [] });
    const g = grupos.get(chave);
    g.qtd++;
    if (!g.modulos.includes(p.moduloNome)) g.modulos.push(p.moduloNome);
  }
  return [...grupos.values()].sort((a, b) => a.material.localeCompare(b.material) || b.comprimento - a.comprimento || b.largura - a.largura);
}

export function resumoFitas(projeto) {
  const { config } = projeto;
  const porFita = {};
  for (const p of todasAsPecas(projeto)) {
    const mat = config.chapas[p.material];
    if (!mat || !mat.fita) continue;
    porFita[mat.fita] = (porFita[mat.fita] || 0) + fitaDaPeca(p);
  }
  return Object.entries(porFita).map(([id, mm]) => {
    const f = config.fitas[id] || { nome: id, preco: 0 };
    const metros = Math.ceil((mm / 1000) * (1 + config.sobraFita));
    return { id, nome: f.nome, metrosLiquidos: r1(mm / 1000), metros, preco: f.preco, total: r2(metros * f.preco) };
  });
}

export function resumoFerragens(projeto) {
  const tot = {};
  for (const m of projeto.modulos) {
    const g = pecasDoModulo(m, projeto.config);
    for (const [id, q] of Object.entries(g.ferragens)) tot[id] = (tot[id] || 0) + q;
  }
  return Object.entries(tot).map(([id, qtd]) => {
    const f = projeto.config.ferragens[id] || { nome: id, un: 'un', preco: 0 };
    const q = f.un === 'm' ? Math.ceil(qtd * 10) / 10 : Math.ceil(qtd);
    return { id, nome: f.nome, un: f.un, qtd: q, preco: f.preco, total: r2(q * f.preco) };
  }).sort((a, b) => a.nome.localeCompare(b.nome));
}

export function orcamento(projeto, planoCorte) {
  const chapas = [];
  for (const g of planoCorte.grupos) {
    const mat = projeto.config.chapas[g.material];
    chapas.push({ id: g.material, nome: mat.nome, qtd: g.chapas.length, preco: mat.preco, total: r2(g.chapas.length * mat.preco),
      aproveitamento: g.aproveitamento });
  }
  const fitas = resumoFitas(projeto);
  const ferragens = resumoFerragens(projeto);
  const soma = (l) => r2(l.reduce((s, x) => s + x.total, 0));
  return { chapas, fitas, ferragens, totais: { chapas: soma(chapas), fitas: soma(fitas), ferragens: soma(ferragens), geral: r2(soma(chapas) + soma(fitas) + soma(ferragens)) } };
}

const csvCampo = (v) => {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const num = (v) => String(v).replace('.', ',');

/** CSV (separador ;) no formato usual de serviços de corte: uma linha por peça agrupada. */
export function listaCSV(projeto) {
  const linhas = [['Material', 'Qtd', 'Comprimento', 'Largura', 'Espessura', 'Veio', 'Fita C1', 'Fita C2', 'Fita L1', 'Fita L2', 'Peça', 'Módulos', 'Furos de face', 'Observação']];
  for (const p of listaConsolidada(projeto)) {
    const mat = projeto.config.chapas[p.material];
    linhas.push([mat?.nome || p.material, p.qtd, num(p.comprimento), num(p.largura), num(p.espessura), mat?.veio ? 'Sim' : 'Não',
      p.fitas.c1 ? 1 : 0, p.fitas.c2 ? 1 : 0, p.fitas.l1 ? 1 : 0, p.fitas.l2 ? 1 : 0, p.nome, p.modulos.join(', '), p.furos.length, p.obs || '']);
  }
  return '\ufeff' + linhas.map((l) => l.map(csvCampo).join(';')).join('\r\n') + '\r\n';
}
