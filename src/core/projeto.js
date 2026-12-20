// Modelo do projeto: planta (paredes, aberturas, ambientes) + módulos posicionados.
// Unidade: mm. Planta vista de cima: x para a direita, z para baixo.
// No 3D: x, y para cima, z (mesmo z da planta).
import { CHAPAS_PADRAO, FITAS_PADRAO, FERRAGENS_PADRAO, PADROES_CONSTRUTIVOS, indexar } from './materiais.js';
import { gerarModulo, ErroModulo } from './gerador.js';
import { modeloPorId } from './modelos.js';

export const FORMATO = 'chapa-aberta/projeto';
export const VERSAO = 1;

const clone = (o) => JSON.parse(JSON.stringify(o));

export function configPadrao() {
  return {
    chapas: indexar(clone(CHAPAS_PADRAO)),
    fitas: indexar(clone(FITAS_PADRAO)),
    ferragens: clone(FERRAGENS_PADRAO),
    padroes: clone(PADROES_CONSTRUTIVOS),
    materiaisPadrao: { caixa: 'mdf15-branco', frente: 'mdf15-branco', fundo: 'mdf6-branco' },
    juncao: 'minifix',
    corte: { serra: 4, refilo: 10, girarSemVeio: true },
    cnc: { ferramenta: 6, passo: 6, profExtra: 0.5, avanco: 3000, mergulho: 800, rpm: 18000, zSeguro: 15 },
    sobraFita: 0.10,
  };
}

export function plantaRetangular(nome, largura, profundidade, peDireito = 2600, esp = 150) {
  const L = largura, P = profundidade;
  return {
    peDireito,
    paredes: [
      { id: 'W1', nome: 'Parede do fundo', ret: [-esp, -esp, L + esp, 0] },
      { id: 'W2', nome: 'Parede direita', ret: [L, 0, L + esp, P] },
      { id: 'W3', nome: 'Parede da frente', ret: [-esp, P, L + esp, P + esp] },
      { id: 'W4', nome: 'Parede esquerda', ret: [-esp, 0, 0, P] },
    ],
    aberturas: [],
    ambientes: [{ nome, rets: [[0, 0, L, P]] }],
    rebaixos: [],
  };
}

export function novoProjeto(nome = 'Meu projeto') {
  return {
    formato: FORMATO, versao: VERSAO, nome,
    id: `P${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    criadoEm: new Date().toISOString(),
    planta: plantaRetangular('Cozinha', 3000, 2400),
    config: configPadrao(),
    modulos: [],
  };
}

let seq = 0;
export function novoId(prefixo = 'M') {
  seq++;
  return `${prefixo}${Date.now().toString(36)}${seq.toString(36)}`;
}

export function criarModulo(modeloId, extra = {}) {
  const mod = modeloPorId(modeloId);
  if (!mod) throw new Error(`Modelo ${modeloId} não encontrado`);
  return {
    id: novoId(), modelo: modeloId, nome: mod.nome,
    params: { ...clone(mod.params), ...(extra.params || {}) },
    x: extra.x ?? 0, z: extra.z ?? 0, rot: extra.rot ?? 0,
  };
}

/** Gera (com cache por assinatura) as peças de um módulo. */
const cache = new Map();
export function pecasDoModulo(modulo, cfg) {
  const chave = JSON.stringify([modulo.params, cfg.chapas, cfg.padroes, cfg.materiaisPadrao, cfg.juncao]);
  const c = cache.get(modulo.id);
  if (c && c.chave === chave) return c.res;
  let res;
  try { res = gerarModulo(modulo, cfg); res.erro = null; }
  catch (err) {
    if (!(err instanceof ErroModulo)) console.error(err);
    res = { pecas: [], ferragens: {}, avisos: [], extras: [], dim: { w: +modulo.params.largura || 100, h: +modulo.params.altura || 100, d: +modulo.params.profundidade || 100 }, zonas: [], erro: err.message };
  }
  cache.set(modulo.id, { chave, res });
  return res;
}

// ---- Geometria na planta ----
const RAD = Math.PI / 180;
/** Converte um ponto local do módulo (x, z) para a planta. */
export function localParaPlanta(mod, lx, lz) {
  const t = (mod.rot || 0) * RAD, c = Math.cos(t), s = Math.sin(t);
  return { x: mod.x + lx * c + lz * s, z: mod.z - lx * s + lz * c };
}
export function plantaParaLocal(mod, px, pz) {
  const t = (mod.rot || 0) * RAD, c = Math.cos(t), s = Math.sin(t);
  const dx = px - mod.x, dz = pz - mod.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
export function cantosNaPlanta(mod, dim) {
  return [[0, 0], [dim.w, 0], [dim.w, dim.d], [0, dim.d]].map(([a, b]) => localParaPlanta(mod, a, b));
}
export function caixaNaPlanta(mod, dim) {
  const cs = cantosNaPlanta(mod, dim);
  const xs = cs.map((p) => p.x), zs = cs.map((p) => p.z);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
const sobrepoe = (a, b, tol = 0) => a[0] < b[2] - tol && b[0] < a[2] - tol && a[1] < b[3] - tol && b[1] < a[3] - tol;
const faixaY = (mod, dim) => [Number(mod.params.elevacao || 0), Number(mod.params.elevacao || 0) + dim.h];
const sobrepoeY = (a, b) => a[0] < b[1] - 1 && b[0] < a[1] - 1;

/** Faces das paredes (segmentos) com a normal apontando para fora da parede. */
export function facesDasParedes(planta) {
  const faces = [];
  for (const w of planta.paredes) {
    const [x0, z0, x1, z1] = w.ret;
    faces.push({ parede: w.id, a: { x: x0, z: z0 }, b: { x: x1, z: z0 }, n: { x: 0, z: -1 } });
    faces.push({ parede: w.id, a: { x: x0, z: z1 }, b: { x: x1, z: z1 }, n: { x: 0, z: 1 } });
    faces.push({ parede: w.id, a: { x: x0, z: z0 }, b: { x: x0, z: z1 }, n: { x: -1, z: 0 } });
    faces.push({ parede: w.id, a: { x: x1, z: z0 }, b: { x: x1, z: z1 }, n: { x: 1, z: 0 } });
  }
  return faces;
}

/** Encosta o módulo na face de parede mais próxima do ponto (px,pz). */
export function encostarNaParede(planta, mod, dim, px, pz, raio = 400) {
  let melhor = null;
  for (const f of facesDasParedes(planta)) {
    const dx = f.b.x - f.a.x, dz = f.b.z - f.a.z;
    const len2 = dx * dx + dz * dz;
    let t = ((px - f.a.x) * dx + (pz - f.a.z) * dz) / len2;
    if (t < -0.01 || t > 1.01) continue;
    t = Math.max(0, Math.min(1, t));
    const qx = f.a.x + t * dx, qz = f.a.z + t * dz;
    // o ponto precisa estar do lado de fora da parede (dentro do ambiente)
    const lado = (px - qx) * f.n.x + (pz - qz) * f.n.z;
    if (lado < -5) continue;
    const dist = Math.hypot(px - qx, pz - qz);
    if (dist > raio + dim.d) continue;
    if (!melhor || dist < melhor.dist) melhor = { f, qx, qz, dist };
  }
  if (!melhor) return null;
  const { f } = melhor;
  const rot = Math.round(Math.atan2(f.n.x, f.n.z) / RAD);
  const t = rot * RAD;
  const ex = { x: Math.cos(t), z: -Math.sin(t) }; // eixo x local na planta
  // centraliza a largura no ponto do mouse, limitado à extensão da face
  const s = (px - f.a.x) * ex.x + (pz - f.a.z) * ex.z; // posição ao longo da face
  const sa = 0, sb = (f.b.x - f.a.x) * ex.x + (f.b.z - f.a.z) * ex.z;
  const lo = Math.min(sa, sb), hi = Math.max(sa, sb);
  let ini = s - dim.w / 2;
  ini = Math.max(lo, Math.min(hi - dim.w, ini));
  return { x: f.a.x + ex.x * ini, z: f.a.z + ex.z * ini, rot: ((rot % 360) + 360) % 360, parede: f.parede };
}

/**
 * Ajusta o módulo ao longo da parede em relação aos vizinhos com o mesmo giro e na mesma linha:
 * se sobrepõe um vizinho (na mesma faixa de altura), vai para a ponta livre mais próxima;
 * se ficou a menos de 60 mm de uma ponta, encosta nela.
 */
export function encaixarVizinhos(projeto, mod, dim) {
  const t = (mod.rot || 0) * RAD;
  const ex = { x: Math.cos(t), z: -Math.sin(t) };
  const ez = { x: Math.sin(t), z: Math.cos(t) };
  const e0 = Number(mod.params.elevacao || 0), e1 = e0 + dim.h;
  const vizinhos = [];
  for (const o of projeto.modulos) {
    if (o.id === mod.id || ((o.rot || 0) - (mod.rot || 0)) % 360 !== 0) continue;
    const od = pecasDoModulo(o, projeto.config).dim;
    const oe0 = Number(o.params.elevacao || 0), oe1 = oe0 + od.h;
    if (!(e0 < oe1 - 1 && oe0 < e1 - 1)) continue;
    const so = o.x * ex.x + o.z * ex.z, no = o.x * ez.x + o.z * ez.z;
    vizinhos.push({ so, no, w: od.w, d: od.d });
  }
  let total = 0;
  for (let it = 0; it < 4; it++) {
    const s0 = mod.x * ex.x + mod.z * ex.z, n0 = mod.x * ez.x + mod.z * ez.z;
    let ajuste = null;
    for (const v of vizinhos) {
      // faixas de profundidade precisam se cruzar para haver conflito
      if (!(n0 < v.no + v.d - 1 && v.no < n0 + dim.d - 1)) continue;
      const sobrepoe = s0 < v.so + v.w - 1 && v.so < s0 + dim.w - 1;
      for (const alvo of [v.so + v.w, v.so - dim.w]) {
        const d = alvo - s0;
        if ((sobrepoe || Math.abs(d) < 60) && (ajuste == null || Math.abs(d) < Math.abs(ajuste))) {
          // não aceita um alvo que caia em cima de outro vizinho
          const ns = s0 + d;
          const bate = vizinhos.some((u) => u !== v && n0 < u.no + u.d - 1 && u.no < n0 + dim.d - 1 && ns < u.so + u.w - 1 && u.so < ns + dim.w - 1);
          if (!bate) ajuste = d;
        }
      }
    }
    if (ajuste == null || Math.abs(ajuste) < 0.01) break;
    mod.x += ex.x * ajuste; mod.z += ex.z * ajuste;
    total += ajuste;
  }
  return total || null;
}

/**
 * Se o módulo entra numa parede, reduz a largura (ponta direita) ou a profundidade (frente)
 * até encostar nela. Devolve { campo, de, para } ou null. Usado ao editar medidas e ao inserir.
 */
export function ajustarNaParede(projeto, mod) {
  const p = mod.params;
  if (p.embutido) return null;
  const tipo = p.tipo || 'caixa';
  const g = pecasDoModulo(mod, projeto.config);
  const dim = g.dim;
  const bb = caixaNaPlanta(mod, dim);
  let melhor = null;
  for (const w of projeto.planta.paredes) {
    if (!sobrepoe(bb, w.ret, 0.5)) continue;
    // parede em coordenadas locais do módulo (giros de 90° → retângulo exato)
    const cs = [[w.ret[0], w.ret[1]], [w.ret[2], w.ret[1]], [w.ret[2], w.ret[3]], [w.ret[0], w.ret[3]]].map(([x, z]) => plantaParaLocal(mod, x, z));
    const lx0 = Math.min(...cs.map((c) => c.x)), lx1 = Math.max(...cs.map((c) => c.x));
    const lz0 = Math.min(...cs.map((c) => c.z)), lz1 = Math.max(...cs.map((c) => c.z));
    if (!(lx0 < dim.w - 0.5 && lx1 > 0.5 && lz0 < dim.d - 0.5 && lz1 > 0.5)) continue;
    const opcoes = [];
    // largura: a parede tem que começar depois da origem (ponta esquerda fica onde está)
    const campoW = tipo === 'painel' && p.orientacao === 'lateral' ? null : 'largura';
    if (campoW && lx0 > 100) opcoes.push({ campo: 'largura', corte: dim.w - lx0 });
    // profundidade: a parede está na frente do módulo
    if (!(tipo === 'painel' && p.orientacao === 'frontal') && lz0 > 100) opcoes.push({ campo: 'profundidade', corte: dim.d - lz0 });
    // a menor redução que resolve esta parede; outras paredes são tratadas na recursão abaixo
    const menor = opcoes.sort((a, b) => a.corte - b.corte)[0];
    if (menor) { melhor = menor; break; }
  }
  if (!melhor) return null;
  const de = Number(p[melhor.campo]);
  const para = Math.floor((de - melhor.corte) * 10) / 10;
  if (para < 100 || para >= de) return null;
  p[melhor.campo] = para;
  // se ainda colide (ex.: duas paredes), tenta de novo
  const resto = ajustarNaParede(projeto, mod);
  return resto && resto.campo === melhor.campo ? { campo: melhor.campo, de, para: resto.para } : { campo: melhor.campo, de, para };
}

/** Conferência: colisões com paredes, outros módulos, portas e janelas. */
export function verificarProjeto(projeto) {
  const avisos = [];
  const { planta, config } = projeto;
  const itens = projeto.modulos.map((m) => {
    const g = pecasDoModulo(m, config);
    return { m, g, bb: caixaNaPlanta(m, g.dim), y: faixaY(m, g.dim) };
  });
  for (const it of itens) {
    if (it.g.erro) avisos.push({ modulo: it.m.id, nivel: 'erro', texto: `${it.m.nome}: ${it.g.erro}` });
    for (const a of it.g.avisos) avisos.push({ modulo: it.m.id, nivel: 'aviso', texto: `${it.m.nome}: ${a}` });
    for (const w of planta.paredes) {
      if (sobrepoe(it.bb, w.ret, 2)) avisos.push({ modulo: it.m.id, nivel: 'erro', texto: `${it.m.nome} entra na parede ${w.nome || w.id}.` });
    }
    for (const ab of planta.aberturas || []) {
      const exp = [ab.ret[0] - 25, ab.ret[1] - 25, ab.ret[2] + 25, ab.ret[3] + 25];
      if (!sobrepoe(it.bb, exp, 0)) continue;
      const yAb = [ab.peitoril || 0, (ab.peitoril || 0) + (ab.altura || planta.peDireito)];
      if (!sobrepoeY(it.y, yAb)) continue;
      const oque = ab.tipo === 'janela' ? 'cobre a janela' : (ab.tipo === 'porta' ? 'bloqueia a porta' : 'bloqueia a passagem');
      avisos.push({ modulo: it.m.id, nivel: 'aviso', texto: `${it.m.nome} ${oque} ${ab.nome || ab.id}.` });
    }
    const teto = alturaDoTeto(planta, it.bb);
    if (it.y[1] > teto + 0.5) avisos.push({ modulo: it.m.id, nivel: 'erro', texto: `${it.m.nome} passa do teto/rebaixo (${Math.round(it.y[1])} mm > ${teto} mm).` });
  }
  // pontos elétricos na parede cobertos por móveis
  for (const el of planta.eletrica || []) {
    if (el.tipo === 'luz') continue;
    const h = (TAM_ELETRICA[el.tipo] || [100, 100])[1];
    for (const it of itens) {
      if (it.g.tampo || it.m.params.embutido) continue;
      const perto = el.x >= it.bb[0] - 30 && el.x <= it.bb[2] + 30 && el.z >= it.bb[1] - 30 && el.z <= it.bb[3] + 30;
      if (!perto || !(el.y + h / 2 > it.y[0] && el.y - h / 2 < it.y[1])) continue;
      const nome = el.nome || el.tipo;
      if (el.tipo === 'quadro') avisos.push({ modulo: it.m.id, nivel: 'erro', texto: `${it.m.nome} tampa o ${nome}: o quadro precisa ficar acessível (deixe porta ou recorte).` });
      else avisos.push({ modulo: it.m.id, nivel: 'aviso', texto: `${it.m.nome} fica na frente de ${nome} (${Math.round(el.y)} mm do chão): mude o ponto ou faça recorte.` });
    }
  }
  for (let i = 0; i < itens.length; i++) for (let j = i + 1; j < itens.length; j++) {
    const a = itens[i], b = itens[j];
    if (a.m.params.embutido || b.m.params.embutido) continue; // cuba, cooktop: ficam dentro da bancada/balcão de propósito
    if (sobrepoe(a.bb, b.bb, 2) && sobrepoeY(a.y, b.y)) avisos.push({ modulo: a.m.id, outro: b.m.id, nivel: 'erro', texto: `${a.m.nome} e ${b.m.nome} se sobrepõem.` });
  }
  return avisos;
}

/** Tamanho (largura, altura) em mm dos pontos elétricos de parede. */
export const TAM_ELETRICA = { tomada: [55, 100], interruptor: [55, 100], quadro: [320, 420], interfone: [90, 210], luz: [150, 150] };

export function alturaDoTeto(planta, bb) {
  let h = planta.peDireito || 2600;
  for (const r of planta.rebaixos || []) for (const ret of r.rets) if (sobrepoe(bb, ret, 1)) h = Math.min(h, r.altura);
  return h;
}

/** Distâncias livres da caixa do módulo até as paredes mais próximas, nos 4 sentidos. */
export function folgasAteParedes(planta, bb) {
  const res = { esquerda: Infinity, direita: Infinity, cima: Infinity, baixo: Infinity };
  for (const w of planta.paredes) {
    const [x0, z0, x1, z1] = w.ret;
    const cruzaZ = z0 < bb[3] && bb[1] < z1, cruzaX = x0 < bb[2] && bb[0] < x1;
    if (cruzaZ && x1 <= bb[0] + 0.5) res.esquerda = Math.min(res.esquerda, bb[0] - x1);
    if (cruzaZ && x0 >= bb[2] - 0.5) res.direita = Math.min(res.direita, x0 - bb[2]);
    if (cruzaX && z1 <= bb[1] + 0.5) res.cima = Math.min(res.cima, bb[1] - z1);
    if (cruzaX && z0 >= bb[3] - 0.5) res.baixo = Math.min(res.baixo, z0 - bb[3]);
  }
  return res;
}

// ---- Importação de levantamento (medidas.json do apartamento-3d) ----
export function ehLevantamento(obj) {
  return obj && Array.isArray(obj.paredes) && obj.paredes[0] && Array.isArray(obj.paredes[0].retangulo_cm);
}

export function plantaDeLevantamento(lev) {
  const cm = (v) => Math.round(v * 10 * 10) / 10;
  const ret = (r) => r.map(cm);
  const planta = {
    peDireito: cm(lev.pe_direito_cm || 260),
    paredes: lev.paredes.map((w) => ({ id: w.id, nome: w.nome, ret: ret(w.retangulo_cm), confirmar: /CONFIRMAR/.test(`${w.situacao_das_faces} ${w.situacao_espessura}`) })),
    aberturas: [],
    ambientes: [],
    rebaixos: [],
    origem: 'Importado de levantamento (medidas.json)',
  };
  if (Array.isArray(lev.origem_glb_na_planta_cm)) planta.origemGlbMm = lev.origem_glb_na_planta_cm.map(cm);
  for (const p of lev.portas || []) planta.aberturas.push({ id: p.id, tipo: 'porta', nome: p.nome, ret: ret(p.retangulo_cm), parede: p.parede, altura: cm(p.altura_cm), peitoril: 0, confirmar: p.situacao === 'A CONFIRMAR' });
  for (const j of lev.janelas || []) planta.aberturas.push({ id: j.id, tipo: 'janela', nome: j.nome, ret: ret(j.retangulo_cm), parede: j.parede, altura: cm(j.altura_cm), peitoril: cm(j.peitoril_cm), confirmar: j.situacao === 'A CONFIRMAR' });
  for (const v of lev.passagens || []) planta.aberturas.push({ id: v.id, tipo: 'passagem', nome: v.nome, ret: ret(v.retangulo_cm), altura: cm(v.altura_cm), peitoril: 0, piso: true });
  if (lev.pisos_cm) for (const [nome, rs] of Object.entries(lev.pisos_cm)) planta.ambientes.push({ nome, rets: rs.map(ret) });
  if (lev.rebaixo) planta.rebaixos.push({ nome: 'Rebaixo de teto', altura: cm(lev.rebaixo.pe_direito_cm), rets: lev.rebaixo.retangulos_cm.map(ret), confirmar: true });
  for (const r of lev.referencias || []) if (r.retangulo_cm) planta.referencias = [...(planta.referencias || []), { nome: r.nome, ret: ret(r.retangulo_cm) }];
  return planta;
}

export function validarProjeto(obj) {
  if (!obj || obj.formato !== FORMATO) throw new Error('Arquivo não é um projeto do Chapa Aberta.');
  const base = configPadrao();
  obj.config = { ...base, ...obj.config,
    chapas: { ...base.chapas, ...(obj.config?.chapas || {}) },
    fitas: { ...base.fitas, ...(obj.config?.fitas || {}) },
    ferragens: { ...base.ferragens, ...(obj.config?.ferragens || {}) },
    padroes: { ...base.padroes, ...(obj.config?.padroes || {}) },
    corte: { ...base.corte, ...(obj.config?.corte || {}) },
    cnc: { ...base.cnc, ...(obj.config?.cnc || {}) },
  };
  obj.modulos = obj.modulos || [];
  obj.id ||= `P${Date.now().toString(36)}`;
  obj.planta = obj.planta || plantaRetangular('Ambiente', 3000, 3000);
  return obj;
}

/** Peças de todos os módulos, com referência ao módulo. */
export function todasAsPecas(projeto) {
  const out = [];
  for (const m of projeto.modulos) {
    const g = pecasDoModulo(m, projeto.config);
    g.pecas.forEach((p, i) => out.push({ ...p, id: `${m.id}-${i + 1}`, modulo: m.id, moduloNome: m.nome }));
  }
  return out;
}
