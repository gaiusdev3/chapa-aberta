// Gerador paramétrico de módulos (caixas de MDF).
// Unidade: milímetros. Coordenadas locais do módulo:
//   x = largura (esquerda → direita, olhando de frente)
//   y = altura (chão do módulo → cima)
//   z = profundidade (fundo/parede = 0 → frente)
// Cada peça traz "box" (posição 3D local) e as medidas de corte:
//   comprimento (sentido do veio), largura, espessura, fitas e furos de face.
// Furos: {x, y, diam, prof} na face A da peça; x ao longo do comprimento,
// y a partir da borda c1. Bordas: c1 (y=0), c2 (y=largura), l1 (x=0), l2 (x=comprimento).

const r1 = (v) => Math.round(v * 10) / 10;

export class ErroModulo extends Error {}

function ctxDe(modulo, cfg) {
  const p = modulo.params || {};
  const mats = { ...cfg.materiaisPadrao, ...(p.materiais || {}) };
  const chapa = (id) => {
    const c = cfg.chapas[id];
    if (!c) throw new ErroModulo(`Material "${id}" não existe no catálogo`);
    return c;
  };
  return {
    p,
    pad: { ...cfg.padroes, ...(p.padroes || {}) },
    mat: {
      caixa: chapa(mats.caixa),
      frente: chapa(mats.frente),
      fundo: chapa(mats.fundo),
      gaveta: chapa(mats.gaveta || mats.caixa),
      fundoGaveta: chapa(mats.fundoGaveta || mats.fundo),
    },
    pecas: [],
    ferragens: {},
    avisos: [],
    extras: [],
  };
}

function addFerragem(ctx, id, qtd) {
  if (qtd <= 0) return;
  ctx.ferragens[id] = r1((ctx.ferragens[id] || 0) + qtd);
}

function peca(ctx, { nome, papel, c, l, box, fitas = {}, furos = [], obs = '', topo = 0 }) {
  const m = ctx.mat[papel];
  if (c <= 0 || l <= 0) throw new ErroModulo(`Peça "${nome}" ficou com medida inválida (${r1(c)} × ${r1(l)}). Aumente as dimensões do módulo.`);
  const pc = {
    nome, papel, material: m.id, comprimento: r1(c), largura: r1(l), espessura: m.espessura,
    fitas: { c1: !!fitas.c1, c2: !!fitas.c2, l1: !!fitas.l1, l2: !!fitas.l2 },
    furos: furos.map((f) => ({ x: r1(f.x), y: r1(f.y), diam: f.diam, prof: f.prof })),
    furosTopo: topo, obs,
    box: { x: r1(box.x), y: r1(box.y), z: r1(box.z), w: r1(box.w), h: r1(box.h), d: r1(box.d) },
  };
  ctx.pecas.push(pc);
  return pc;
}

const TODAS = { c1: true, c2: true, l1: true, l2: true };

function qtdDobradicas(h) {
  if (h <= 900) return 2;
  if (h <= 1600) return 3;
  if (h <= 2000) return 4;
  return 5;
}

function posicoesAoLongo(comp, n, ponta) {
  if (n === 1) return [comp / 2];
  const out = [];
  for (let i = 0; i < n; i++) out.push(ponta + (comp - 2 * ponta) * i / (n - 1));
  return out;
}

// Distribui as alturas das frentes (de cima para baixo).
function distribuirFrentes(frentes, total, gap) {
  const n = frentes.length;
  const livre = total - gap * (n - 1);
  let fixo = 0, estrelas = 0;
  for (const f of frentes) {
    if (f.altura === '*' || f.altura == null || f.altura === '') estrelas++;
    else fixo += Number(f.altura);
  }
  const alturas = frentes.map((f) => (f.altura === '*' || f.altura == null || f.altura === '') ? null : Number(f.altura));
  if (estrelas > 0) {
    const h = (livre - fixo) / estrelas;
    if (h < 60) throw new ErroModulo(`As alturas fixas das frentes (${fixo} mm) não cabem na altura do módulo. Sobram ${r1(h)} mm para as frentes automáticas.`);
    return alturas.map((a) => (a == null ? h : a));
  }
  const dif = livre - fixo;
  if (Math.abs(dif) > 0.05) alturas[n - 1] += dif; // a última frente absorve a diferença
  if (alturas[n - 1] < 60) throw new ErroModulo('As alturas das frentes passam da altura do módulo.');
  return alturas;
}

export function gerarCaixa(modulo, cfg) {
  const ctx = ctxDe(modulo, cfg);
  const { p, pad } = ctx;
  const L = Number(p.largura), A = Number(p.altura), P = Number(p.profundidade);
  const R = Number(p.rodape || 0);
  if (!(L > 0 && A > 0 && P > 0)) throw new ErroModulo('Largura, altura e profundidade precisam ser maiores que zero.');
  const e = ctx.mat.caixa.espessura, ef = ctx.mat.frente.espessura, eb = ctx.mat.fundo.espessura;
  const temFundo = p.fundo !== false;
  const pd = temFundo ? P - eb : P;     // profundidade das laterais
  const z0 = temFundo ? eb : 0;
  const y0 = R;
  const Li = L - 2 * e;
  if (Li < 50) throw new ErroModulo('Módulo estreito demais para a espessura da chapa.');
  const mf = pad.minifix;
  const T = Math.min(pad.alturaTravessa, pd);

  // Furos das laterais (face interna). x = altura a partir da base da lateral; y a partir do fundo (c1).
  const furosLateral = [];
  // Junções horizontais: {nome, yCentro (local da lateral), prof, zIni (a partir do fundo da lateral)}
  const juncoes = [];
  const posProf = (zIni, prof) => (prof >= 250 ? [zIni + mf.distBorda, zIni + prof - mf.distBorda] : [zIni + prof / 2]);
  const furosHorizontal = (comp, prof) => {
    const fs = [];
    const ys = prof >= 250 ? [mf.distBorda, prof - mf.distBorda] : [prof / 2];
    for (const y of ys) {
      fs.push({ x: mf.tamborDistPonta, y, diam: mf.tamborDiam, prof: mf.tamborProf });
      fs.push({ x: comp - mf.tamborDistPonta, y, diam: mf.tamborDiam, prof: mf.tamborProf });
    }
    return fs;
  };
  const horizontal = (nome, yLocal, zIni, prof, fitas, obs = '') => {
    const furos = cfg.juncao === 'minifix' ? furosHorizontal(Li, prof) : [];
    const n = posProf(zIni, prof).length;
    juncoes.push({ yCentro: yLocal + e / 2, zs: posProf(zIni, prof) });
    peca(ctx, { nome, papel: 'caixa', c: Li, l: prof, fitas, furos, obs, topo: 2 * n * 2,
      box: { x: e, y: y0 + yLocal, z: z0 + zIni, w: Li, h: e, d: prof } });
    return n;
  };

  // Base
  let nJuncoes = horizontal('Base', 0, 0, pd, { c2: true });
  // Topo
  if (p.topo === 'pia') {
    // balcão de cuba: sem travessas deitadas (a cuba desce por ali); só uma régua em pé na frente
    peca(ctx, { nome: 'Travessa frontal em pé', papel: 'caixa', c: Li, l: T, fitas: { c2: true }, obs: 'Em pé, logo atrás das portas, sob a bancada',
      box: { x: e, y: y0 + A - T, z: z0 + pd - e, w: Li, h: T, d: e } });
    addFerragem(ctx, 'parafuso-4x40', 4);
  } else if (p.topo === 'travessas') {
    nJuncoes += horizontal('Travessa frontal', A - e, pd - T, T, { c2: true });
    nJuncoes += horizontal('Travessa traseira', A - e, 0, T, {});
  } else {
    nJuncoes += horizontal('Topo', A - e, 0, pd, { c2: true });
  }

  // Frentes
  const fo = pad.folgaExterna, g = pad.folgaEntreFrentes;
  const frentes = (p.frentes && p.frentes.length) ? p.frentes : [{ tipo: 'aberto', altura: '*' }];
  const alturas = distribuirFrentes(frentes, A - 2 * fo, g);
  const zonas = [];
  let topoZona = y0 + A - fo; // y do topo da frente (mundo local)
  frentes.forEach((f, i) => {
    const h = alturas[i];
    zonas.push({ ...f, h, yTop: topoZona, yBot: topoZona - h });
    topoZona = topoZona - h - g;
  });

  // Divisórias horizontais fixas entre zonas (exceto entre gavetas)
  const divisorias = []; // y local (centro), na referência da lateral
  for (let i = 0; i < zonas.length - 1; i++) {
    const a = zonas[i], b = zonas[i + 1];
    if (a.tipo === 'gaveta' && b.tipo === 'gaveta') continue;
    const yFront = a.yBot - g / 2; // mundo local
    const yLocal = yFront - y0 - e / 2;
    divisorias.push(yLocal);
    nJuncoes += horizontal(b.tipo === 'nicho' || a.tipo === 'nicho' ? 'Prateleira fixa (nicho)' : 'Prateleira fixa', yLocal, 0, pd, { c2: true });
  }
  // Vão interno de cada zona (y local da lateral). As divisórias estão de cima para baixo;
  // o y de cada divisória é a face de baixo dela.
  const intervalos = [];
  {
    const tetos = [A - e, ...divisorias];
    const pisos = [...divisorias.map((d) => d + e), e];
    let k = 0;
    for (let i = 0; i < zonas.length; i++) {
      intervalos.push({ topo: tetos[k], piso: pisos[k] });
      const prox = zonas[i + 1];
      if (prox && !(zonas[i].tipo === 'gaveta' && prox.tipo === 'gaveta')) k++;
    }
  }

  // Prateleiras móveis
  const nPrat = Number(p.prateleiras || 0);
  if (nPrat > 0) {
    let alvo = -1, melhor = 0;
    zonas.forEach((z, i) => {
      if ((z.tipo === 'porta' || z.tipo === 'aberto' || z.tipo === 'basculante') && intervalos[i].topo - intervalos[i].piso > melhor) {
        melhor = intervalos[i].topo - intervalos[i].piso; alvo = i;
      }
    });
    if (alvo < 0) ctx.avisos.push('Prateleiras ignoradas: não há zona de porta ou aberta.');
    else {
      const { topo, piso } = intervalos[alvo];
      const vao = topo - piso;
      const pp = pd - pad.recuoPrateleira;
      for (let k = 1; k <= nPrat; k++) {
        const yBaixo = piso + (vao - nPrat * e) * k / (nPrat + 1) + (k - 1) * e;
        peca(ctx, { nome: 'Prateleira', papel: 'caixa', c: Li - 2, l: pp, fitas: { c2: true },
          box: { x: e + 1, y: y0 + yBaixo, z: z0, w: Li - 2, h: e, d: pp } });
        const pp5 = pad.pinoPrateleira;
        for (const yy of [pp5.distBorda, pp - pp5.distBorda]) {
          furosLateral.push({ x: yBaixo - 5, y: yy, diam: pp5.diam, prof: pp5.prof });
        }
        addFerragem(ctx, 'suporte-prateleira', 4);
      }
    }
  }

  // Junções → furos nas laterais (pino do minifix) e ferragens
  for (const j of juncoes) {
    for (const zz of j.zs) {
      if (cfg.juncao === 'minifix') furosLateral.push({ x: j.yCentro, y: zz, diam: mf.pinoDiam, prof: mf.pinoProf });
    }
  }
  if (cfg.juncao === 'minifix') {
    addFerragem(ctx, 'minifix-15', nJuncoes * 2);
    addFerragem(ctx, 'cavilha-8x30', nJuncoes * 2);
  } else {
    addFerragem(ctx, 'parafuso-4x40', nJuncoes * 2);
  }

  // Laterais
  for (const [nome, x] of [['Lateral esquerda', 0], ['Lateral direita', L - e]]) {
    peca(ctx, { nome, papel: 'caixa', c: A, l: pd, fitas: { c2: true }, furos: furosLateral,
      box: { x, y: y0, z: z0, w: e, h: A, d: pd } });
  }

  // Fundo
  if (temFundo) {
    peca(ctx, { nome: 'Fundo', papel: 'fundo', c: A - 2, l: L - 2, obs: 'Pregado/parafusado atrás da caixa',
      box: { x: 1, y: y0 + 1, z: 0, w: L - 2, h: A - 2, d: eb } });
    addFerragem(ctx, 'parafuso-3,5x14', Math.ceil(2 * (L + A) / 150));
  } else {
    ctx.extras.push('Sem fundo (passagem de hidráulica/elétrica): reforce com a travessa traseira.');
  }

  // Frentes
  const pux = pad.puxador;
  const aereo = !!p.aereo;
  const puxador = (pc, horizontalBar, opts) => {
    if (pux.tipo === 'perfil') addFerragem(ctx, 'puxador-perfil', r1(opts.compPerfil / 1000));
    else if (pux.tipo === 'botao') { addFerragem(ctx, ['dourado', 'champanhe'].includes(pux.acabamento) ? `puxador-botao-${pux.acabamento}` : 'puxador-botao', 1); pc.furos.push({ ...opts.ponto, diam: pux.diam, prof: pc.espessura }); }
    else if (pux.tipo === 'barra') {
      addFerragem(ctx, pux.acabamento === 'dourado' ? 'puxador-barra-128-dourado' : 'puxador-barra-128', 1);
      const { x, y } = opts.ponto, d = pux.entreFuros / 2;
      if (horizontalBar) { pc.furos.push({ x: x - d, y, diam: pux.diam, prof: pc.espessura }, { x: x + d, y, diam: pux.diam, prof: pc.espessura }); }
      else { pc.furos.push({ x: x - d, y, diam: pux.diam, prof: pc.espessura }, { x: x + d, y, diam: pux.diam, prof: pc.espessura }); }
    }
    else if (pux.tipo === 'concha') {
      // concha sempre na horizontal; furos a 96 mm (ou entreFuros) entre centros
      addFerragem(ctx, `puxador-concha-${pux.acabamento || 'inox'}`, 1);
      const d = (pux.entreFurosConcha || 96) / 2;
      const { x, y } = opts.ponto;
      if (horizontalBar) pc.furos.push({ x: x - d, y, diam: pux.diam, prof: pc.espessura }, { x: x + d, y, diam: pux.diam, prof: pc.espessura });
      else {
        const yc = Math.min(Math.max(y, d + 10), pc.largura - d - 10);
        pc.furos.push({ x, y: yc - d, diam: pux.diam, prof: pc.espessura }, { x, y: yc + d, diam: pux.diam, prof: pc.espessura });
      }
    }
    // 'cava' / 'nenhum': sem ferragem
  };
  const zFrente = P;
  zonas.forEach((z, i) => {
    const h = z.h;
    if (z.tipo === 'porta') {
      // Canto cego: faixa de frente fixa no lado que fica escondido atrás do outro braço do L.
      const cego = Math.max(0, Number(z.cego || 0));
      const ladoCego = z.ladoCego === 'dir' ? 'dir' : 'esq';
      let x0 = fo, livre = L - 2 * fo;
      if (cego > 0) {
        const wf = cego - fo;
        if (wf < 50 || L - fo - cego - g < 200) throw new ErroModulo(`Canto cego de ${cego} mm não deixa espaço para a porta. Aumente a largura do módulo.`);
        peca(ctx, { nome: 'Frente fixa (canto cego)', papel: 'frente', c: h, l: wf, fitas: TODAS, obs: 'Fixada por dentro com cantoneiras',
          box: { x: ladoCego === 'esq' ? fo : L - cego, y: z.yBot, z: zFrente, w: wf, h, d: ef } });
        addFerragem(ctx, 'cantoneira-l', 2);
        livre = L - fo - cego - g;
        x0 = ladoCego === 'esq' ? cego + g : fo;
      }
      const n = Number(z.portas) || (livre > 600 ? 2 : 1);
      const w = (livre - (n - 1) * g) / n;
      if (w > 650) ctx.avisos.push(`Porta com ${r1(w)} mm de largura: acima de 600 mm a porta tende a empenar. Use 2 portas.`);
      for (let k = 0; k < n; k++) {
        const ladoEsq = n === 2 ? k === 0 : (z.lado || 'esq') === 'esq';
        const nd = qtdDobradicas(h);
        const dob = pad.dobradica;
        // Peça vista pela face interna (face A): a borda da dobradiça esquerda fica à direita.
        const yDob = ladoEsq ? w - dob.distBorda : dob.distBorda;
        const furos = posicoesAoLongo(h, nd, dob.distPonta).map((x) => ({ x, y: yDob, diam: dob.diam, prof: dob.prof }));
        const nome = n === 1 ? 'Porta' : (k === 0 ? 'Porta esquerda' : 'Porta direita');
        const pc = peca(ctx, { nome, papel: 'frente', c: h, l: w, fitas: TODAS, furos,
          box: { x: x0 + k * (w + g), y: z.yBot, z: zFrente, w, h, d: ef } });
        pc.dobradica = ladoEsq ? 'esq' : 'dir';
        addFerragem(ctx, 'dobradica-35', nd);
        const yPux = ladoEsq ? pux.distBorda : w - pux.distBorda;
        const xPux = aereo ? pux.distBorda + pux.entreFuros / 2 : h - pux.distBorda - pux.entreFuros / 2;
        puxador(pc, false, { ponto: { x: xPux, y: yPux }, compPerfil: w });
      }
    } else if (z.tipo === 'basculante') {
      // 1 ou mais portas basculantes lado a lado (cada uma com dobradiças no topo e 2 pistões)
      const n = Math.max(1, Number(z.portas) || 1);
      const w = (L - 2 * fo - (n - 1) * g) / n;
      const nd = w <= 600 ? 2 : 3;
      const dob = pad.dobradica;
      for (let k = 0; k < n; k++) {
        const furos = posicoesAoLongo(w, nd, dob.distPonta).map((x) => ({ x, y: h - dob.distBorda, diam: dob.diam, prof: dob.prof }));
        const nome = n === 1 ? 'Porta basculante' : `Porta basculante ${k + 1}`;
        const pc = peca(ctx, { nome, papel: 'frente', c: w, l: h, fitas: TODAS, furos,
          box: { x: fo + k * (w + g), y: z.yBot, z: zFrente, w, h, d: ef } });
        addFerragem(ctx, 'dobradica-35', nd);
        addFerragem(ctx, 'pistao-gas', 2);
        puxador(pc, true, { ponto: { x: w / 2, y: pux.distBorda }, compPerfil: w });
      }
    } else if (z.tipo === 'gaveta') {
      const w = L - 2 * fo;
      const pc = peca(ctx, { nome: 'Frente de gaveta', papel: 'frente', c: w, l: h, fitas: TODAS,
        box: { x: fo, y: z.yBot, z: zFrente, w, h, d: ef } });
      puxador(pc, true, { ponto: { x: w / 2, y: h > 250 ? h - 60 : h / 2 }, compPerfil: w });
      // Caixa da gaveta
      const lc = pad.corredicas.filter((c) => c <= pd - pad.folgaFundoGaveta).pop();
      if (!lc) throw new ErroModulo(`Profundidade de ${pd} mm não comporta corrediça de ${pad.corredicas[0]} mm.`);
      const eg = ctx.mat.gaveta.espessura, ebg = ctx.mat.fundoGaveta.espessura;
      const bw = Li - 2 * pad.folgaCorredica;
      const vaoInterno = intervalos[i].topo - intervalos[i].piso;
      const hg = Math.max(60, Math.min(h - pad.folgaAlturaGaveta, 300, vaoInterno - 30));
      const yb = Math.max(z.yBot + 10, y0 + intervalos[i].piso + 12);
      const xg = e + pad.folgaCorredica;
      peca(ctx, { nome: 'Gaveta · lateral', papel: 'gaveta', c: lc, l: hg, fitas: { c2: true }, box: { x: xg, y: yb, z: P - lc, w: eg, h: hg, d: lc } });
      peca(ctx, { nome: 'Gaveta · lateral', papel: 'gaveta', c: lc, l: hg, fitas: { c2: true }, box: { x: xg + bw - eg, y: yb, z: P - lc, w: eg, h: hg, d: lc } });
      peca(ctx, { nome: 'Gaveta · contrafrente', papel: 'gaveta', c: bw - 2 * eg, l: hg, fitas: { c2: true }, box: { x: xg + eg, y: yb, z: P - eg, w: bw - 2 * eg, h: hg, d: eg } });
      peca(ctx, { nome: 'Gaveta · traseira', papel: 'gaveta', c: bw - 2 * eg, l: hg, fitas: { c2: true }, box: { x: xg + eg, y: yb, z: P - lc, w: bw - 2 * eg, h: hg, d: eg } });
      peca(ctx, { nome: 'Gaveta · fundo', papel: 'fundoGaveta', c: lc, l: bw, box: { x: xg, y: yb - ebg, z: P - lc, w: bw, h: ebg, d: lc } });
      addFerragem(ctx, `corredica-${lc}`, 1);
      addFerragem(ctx, 'parafuso-3,5x14', 20);
      addFerragem(ctx, 'parafuso-4x40', 8);
    }
  });

  // Rodapé / pés / fixação
  if (R > 0) {
    const nPes = L > 900 ? 6 : 4;
    addFerragem(ctx, 'pe-regulavel', nPes);
    if (p.rodapeFrontal !== false) {
      peca(ctx, { nome: 'Rodapé', papel: 'frente', c: L, l: R - 10, fitas: { c1: true }, obs: 'Encaixado nos clips dos pés',
        box: { x: 0, y: 5, z: P - 50 - ef, w: L, h: R - 10, d: ef } });
      addFerragem(ctx, 'clip-rodape', 2);
    }
  } else if (p.fixacao === 'parede' || p.aereo || p.suspenso) {
    if (p.aereo) addFerragem(ctx, 'pendural-aereo', 1);
    else addFerragem(ctx, 'cantoneira-l', 2);
    addFerragem(ctx, 'parafuso-bucha-8', 4);
  }

  if (p.estiloFrente === 'shaker') {
    for (const pc of ctx.pecas) if (pc.papel === 'frente' && /^(Porta|Frente de gaveta)/.test(pc.nome)) pc.obs = [pc.obs, 'Frente shaker/provençal: usinar moldura de 60 mm e rebaixo de 4 mm no centro (face externa)'].filter(Boolean).join(' · ');
  }
  if (p.observacao) ctx.extras.push(p.observacao);
  const prof = P + (zonas.some((z) => ['porta', 'gaveta', 'basculante'].includes(z.tipo)) ? ef : 0);
  return { pecas: ctx.pecas, ferragens: ctx.ferragens, avisos: ctx.avisos, extras: ctx.extras,
    dim: { w: L, h: A + R, d: prof }, zonas: zonas.map((z) => ({ tipo: z.tipo, h: r1(z.h) })) };
}

export function gerarPainel(modulo, cfg) {
  const ctx = ctxDe(modulo, cfg);
  const { p } = ctx;
  const papel = p.papel || 'frente';
  const esp = ctx.mat[papel].espessura;
  const L = Number(p.largura), A = Number(p.altura), P = Number(p.profundidade);
  let box, c, l;
  if (p.orientacao === 'lateral') { box = { x: 0, y: 0, z: 0, w: esp, h: A, d: P }; c = A; l = P; }
  else if (p.orientacao === 'horizontal') { box = { x: 0, y: 0, z: 0, w: L, h: esp, d: P }; c = L; l = P; }
  else { box = { x: 0, y: 0, z: 0, w: L, h: A, d: esp }; c = A; l = L; }
  const fitas = p.fitas || TODAS;
  peca(ctx, { nome: p.nomePeca || 'Painel', papel, c, l, fitas, box });
  if (p.fixacao === 'parede') { addFerragem(ctx, 'cantoneira-l', 2); addFerragem(ctx, 'parafuso-bucha-8', 4); }
  if (p.observacao) ctx.extras.push(p.observacao);
  return { pecas: ctx.pecas, ferragens: ctx.ferragens, avisos: ctx.avisos, extras: ctx.extras, dim: { w: box.w, h: box.h, d: box.d }, zonas: [] };
}

/** Tampo/bancada de pedra ou porcelanato: aparece no 3D e no orçamento como item a encomendar, não entra no corte de MDF. */
export function gerarTampo(modulo) {
  const p = modulo.params;
  const L = Number(p.largura), D = Number(p.profundidade), E = Number(p.altura || 30);
  if (!(L > 0 && D > 0 && E > 0)) throw new ErroModulo('Largura, profundidade e espessura do tampo precisam ser maiores que zero.');
  const area = Math.round((L * D) / 1e4) / 100;
  const nome = p.nomeMaterial || 'Tampo';
  const extras = [`${nome}: ${r1(L)} × ${r1(D)} mm, ${r1(E)} mm de espessura (${String(area).replace('.', ',')} m²) — encomendar à parte.`];
  for (const r of p.recortes || []) extras.push(`Recorte ${r.nome || ''} ${r.w} × ${r.d} mm a ${r.x} mm da ponta e ${r.z} mm da parede.`.replace('  ', ' '));
  if (p.observacao) extras.push(p.observacao);
  return { pecas: [], ferragens: {}, avisos: [], extras, dim: { w: L, h: E, d: D }, zonas: [], tampo: true,
    visual: [{ box: { x: 0, y: 0, z: 0, w: L, h: E, d: D }, cor: p.cor || '#f1f0ec', recortes: (p.recortes || []).filter((r) => r.w > 0 && r.d > 0) }] };
}

export function gerarModulo(modulo, cfg) {
  const tipo = modulo.params?.tipo || 'caixa';
  if (tipo === 'painel') return gerarPainel(modulo, cfg);
  if (tipo === 'tampo') return gerarTampo(modulo, cfg);
  if (tipo === 'espaco') {
    const p = modulo.params;
    return { pecas: [], ferragens: {}, avisos: [], extras: p.observacao ? [p.observacao] : [],
      dim: { w: Number(p.largura), h: Number(p.altura), d: Number(p.profundidade) }, zonas: [], espaco: true };
  }
  return gerarCaixa(modulo, cfg);
}
