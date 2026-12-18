// Painel lateral: propriedades do módulo selecionado ou resumo do projeto.
import { estado, mudar, moduloSel, notificar } from './estado.js';
import { pecasDoModulo, verificarProjeto, novoId, caixaNaPlanta } from '../core/projeto.js';
import { esc, fmt, num } from './util.js';

const TIPOS_FRENTE = [['porta', 'Porta'], ['gaveta', 'Gaveta'], ['basculante', 'Basculante'], ['nicho', 'Nicho'], ['aberto', 'Aberto']];

function campoNum(rotulo, caminho, valor, extra = '') {
  return `<div class="campo"><label>${rotulo}</label><input type="number" step="any" data-c="${caminho}" data-t="num" value="${esc(valor ?? '')}" ${extra}></div>`;
}
function campoSel(rotulo, caminho, valor, opcoes, t = 'txt') {
  return `<div class="campo"><label>${rotulo}</label><select data-c="${caminho}" data-t="${t}">${opcoes.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(valor ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
}
function campoChk(rotulo, caminho, valor) {
  return `<div class="campo"><label>${rotulo}</label><input type="checkbox" data-c="${caminho}" data-t="bool" ${valor ? 'checked' : ''}></div>`;
}

function definir(obj, caminho, valor) {
  const ps = caminho.split('.');
  let o = obj;
  for (let i = 0; i < ps.length - 1; i++) { o[ps[i]] ??= {}; o = o[ps[i]]; }
  const k = ps[ps.length - 1];
  if (valor === undefined || valor === '') delete o[k]; else o[k] = valor;
}

export function renderPropriedades(el) {
  const m = moduloSel();
  if (!m) { el.innerHTML = resumoProjeto(); ligarResumo(el); return; }
  const pr = estado.projeto;
  const g = pecasDoModulo(m, pr.config);
  const p = m.params;
  const tipo = p.tipo || 'caixa';
  const chapas = Object.values(pr.config.chapas).map((c) => [c.id, c.nome]);
  const optMat = [['', '(padrão do projeto)'], ...chapas];
  const h = [];
  h.push(`<h3><input type="text" data-c="nome" data-t="txt" value="${esc(m.nome)}" style="width:100%;font-weight:600"></h3>`);
  if (g.erro) h.push(`<ul class="avisos"><li class="erro">${esc(g.erro)}</li></ul>`);
  for (const a of g.avisos) h.push(`<ul class="avisos"><li class="aviso">${esc(a)}</li></ul>`);
  h.push('<h4>Medidas (mm)</h4>');
  if (tipo === 'painel') {
    h.push(campoSel('Orientação', 'params.orientacao', p.orientacao, [['lateral', 'Vertical, de lado'], ['frontal', 'Vertical, de frente'], ['horizontal', 'Horizontal (prateleira/tampo)']]));
    h.push(campoNum('Largura', 'params.largura', p.largura));
    h.push(campoNum('Altura', 'params.altura', p.altura));
    h.push(campoNum('Profundidade', 'params.profundidade', p.profundidade));
    h.push('<div class="resumo">A espessura vem do material; a medida no eixo da espessura é ignorada.</div>');
    h.push(campoNum('Altura do chão', 'params.elevacao', p.elevacao));
    h.push(campoSel('Material de', 'params.papel', p.papel, [['frente', 'Frente'], ['caixa', 'Caixa']]));
  } else if (tipo === 'espaco') {
    h.push(`<div class="campo"><label>Rótulo</label><input type="text" data-c="params.rotulo" data-t="txt" value="${esc(p.rotulo || '')}"></div>`);
    h.push(campoNum('Largura', 'params.largura', p.largura));
    h.push(campoNum('Altura', 'params.altura', p.altura));
    h.push(campoNum('Profundidade', 'params.profundidade', p.profundidade));
    h.push(campoNum('Altura do chão', 'params.elevacao', p.elevacao));
  } else {
    h.push(campoNum('Largura', 'params.largura', p.largura));
    h.push(campoNum('Altura da caixa', 'params.altura', p.altura));
    h.push(campoNum('Profundidade da caixa', 'params.profundidade', p.profundidade));
    h.push(campoNum('Pés / rodapé', 'params.rodape', p.rodape));
    h.push(campoNum('Altura do chão', 'params.elevacao', p.elevacao));
    h.push(`<div class="resumo">Total: ${fmt(g.dim.w)} L × ${fmt(g.dim.h)} A × ${fmt(g.dim.d)} P (com frentes). Topo a ${fmt(num(p.elevacao) + g.dim.h)} mm do chão.</div>`);
    h.push('<h4>Construção</h4>');
    h.push(campoSel('Topo', 'params.topo', p.topo, [['travessas', 'Travessas (balcão com pedra)'], ['inteiro', 'Tampo inteiro']]));
    h.push(campoChk('Fundo', 'params.fundo', p.fundo !== false));
    h.push(campoNum('Prateleiras móveis', 'params.prateleiras', p.prateleiras || 0, 'min="0" max="12" step="1"'));
    if (num(p.rodape) > 0) h.push(campoChk('Rodapé frontal', 'params.rodapeFrontal', p.rodapeFrontal !== false));
    h.push(campoSel('Puxador', 'params.padroes.puxador.tipo', p.padroes?.puxador?.tipo || '', [['', `(padrão: ${pr.config.padroes.puxador.tipo})`], ['perfil', 'Perfil de alumínio'], ['barra', 'Barra 128 mm (fura a frente)'], ['botao', 'Botão (fura a frente)'], ['cava', 'Cava / usinado'], ['nenhum', 'Sem puxador (toque)']]));
    h.push('<h4>Frentes (de cima para baixo)</h4>');
    h.push('<div class="resumo" style="margin-bottom:6px">Altura em mm ou * para dividir o que sobra. Portas: 0 = automático (2 portas acima de 600 mm).</div>');
    (p.frentes || []).forEach((f, i) => {
      const z = g.zonas?.[i];
      h.push(`<div class="frente" data-i="${i}">
        <select data-f="tipo">${TIPOS_FRENTE.map(([v, n]) => `<option value="${v}" ${f.tipo === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input data-f="altura" value="${esc(f.altura ?? '*')}" title="${z ? `${fmt(z.h)} mm` : ''}">
        ${f.tipo === 'porta' ? `<select data-f="portas" title="Número de portas"><option value="0">auto</option><option value="1" ${+f.portas === 1 ? 'selected' : ''}>1</option><option value="2" ${+f.portas === 2 ? 'selected' : ''}>2</option></select>` : '<span></span>'}
        ${f.tipo === 'porta' && +f.portas !== 2 && !(+f.portas === 0 && num(p.largura) > 600) ? `<select data-f="lado" title="Lado da dobradiça"><option value="esq">esq</option><option value="dir" ${f.lado === 'dir' ? 'selected' : ''}>dir</option></select>` : '<span></span>'}
        <span class="bts"><button data-acao="subir" title="Subir">↑</button><button data-acao="remover" title="Remover">×</button></span>
      </div>`);
    });
    h.push('<div class="linha-botoes"><button data-acao="addFrente">+ frente</button></div>');
    h.push('<h4>Materiais</h4>');
    h.push(campoSel('Caixa', 'params.materiais.caixa', p.materiais?.caixa || '', optMat));
    h.push(campoSel('Frentes', 'params.materiais.frente', p.materiais?.frente || '', optMat));
    h.push(campoSel('Fundo', 'params.materiais.fundo', p.materiais?.fundo || '', optMat));
  }
  h.push('<h4>Posição na planta</h4>');
  h.push(campoNum('X', 'x', Math.round(m.x)));
  h.push(campoNum('Z', 'z', Math.round(m.z)));
  h.push(campoSel('Rotação', 'rot', m.rot || 0, [[0, '0° (frente para baixo)'], [90, '90° (frente para a direita)'], [180, '180° (frente para cima)'], [270, '270° (frente para a esquerda)']], 'num'));
  h.push(`<div class="linha-botoes"><button data-acao="girar">Girar 90° (R)</button><button data-acao="duplicar">Duplicar (Ctrl+D)</button><button data-acao="excluir" class="perigo">Excluir (Del)</button></div>`);
  if (g.pecas.length) {
    h.push(`<h4>${g.pecas.length} peças</h4><table><tbody>${resumirPecas(g.pecas).map((x) => `<tr><td>${x.qtd}×</td><td>${esc(x.nome)}</td><td class="n">${fmt(x.comprimento)} × ${fmt(x.largura)}</td></tr>`).join('')}</tbody></table>`);
    const fer = Object.entries(g.ferragens);
    if (fer.length) h.push(`<h4>Ferragens</h4><table><tbody>${fer.map(([id, q]) => `<tr><td class="n">${fmt(q)}</td><td>${esc(pr.config.ferragens[id]?.nome || id)}</td></tr>`).join('')}</tbody></table>`);
  }
  for (const x of g.extras || []) h.push(`<p class="resumo" style="margin-top:8px">ℹ ${esc(x)}</p>`);
  el.innerHTML = h.join('');
  ligarModulo(el, m);
}

function resumirPecas(pecas) {
  const mp = new Map();
  for (const p of pecas) {
    const k = `${p.nome}|${p.comprimento}|${p.largura}`;
    if (!mp.has(k)) mp.set(k, { ...p, qtd: 0 });
    mp.get(k).qtd++;
  }
  return [...mp.values()];
}

function ligarModulo(el, m) {
  el.querySelectorAll('[data-c]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const t = inp.dataset.t;
      let v = t === 'bool' ? inp.checked : inp.value;
      if (t === 'num') v = v === '' ? undefined : num(v);
      mudar(() => {
        const alvo = estado.projeto.modulos.find((x) => x.id === m.id);
        if (inp.dataset.c === 'rot') alvo.rot = ((v % 360) + 360) % 360;
        else definir(alvo, inp.dataset.c, v);
        if (alvo.params.padroes?.puxador && !alvo.params.padroes.puxador.tipo) delete alvo.params.padroes.puxador;
        if (alvo.params.padroes?.puxador) alvo.params.padroes.puxador = { ...estado.projeto.config.padroes.puxador, ...alvo.params.padroes.puxador };
      });
    });
  });
  el.querySelectorAll('.frente').forEach((row) => {
    const i = +row.dataset.i;
    row.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener('change', () => {
      mudar(() => {
        const f = estado.projeto.modulos.find((x) => x.id === m.id).params.frentes[i];
        const k = inp.dataset.f;
        let v = inp.value;
        if (k === 'altura') v = v.trim() === '*' || v.trim() === '' ? '*' : num(v);
        if (k === 'portas') v = +v;
        f[k] = v;
      });
    }));
  });
  el.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', () => acaoModulo(b.dataset.acao, m, b)));
}

export function acaoModulo(acao, m, b) {
  const pr = estado.projeto;
  if (acao === 'girar') mudar(() => { m.rot = ((m.rot || 0) + 90) % 360; });
  else if (acao === 'excluir') { mudar(() => { pr.modulos = pr.modulos.filter((x) => x.id !== m.id); }); estado.sel = null; notificar('selecao'); }
  else if (acao === 'duplicar') {
    const c = JSON.parse(JSON.stringify(m));
    c.id = novoId();
    const dim = pecasDoModulo(m, pr.config).dim;
    const t = (m.rot || 0) * Math.PI / 180;
    c.x = m.x + Math.cos(t) * dim.w; c.z = m.z - Math.sin(t) * dim.w;
    mudar(() => pr.modulos.push(c));
    estado.sel = c.id; notificar('selecao');
  } else if (acao === 'addFrente') mudar(() => { (m.params.frentes ||= []).push({ tipo: 'gaveta', altura: '*' }); });
  else if (acao === 'subir' || acao === 'remover') {
    const i = +b.closest('.frente').dataset.i;
    mudar(() => {
      const fs = m.params.frentes;
      if (acao === 'remover') fs.splice(i, 1);
      else if (i > 0) [fs[i - 1], fs[i]] = [fs[i], fs[i - 1]];
    });
  }
}

function resumoProjeto() {
  const pr = estado.projeto;
  const av = verificarProjeto(pr);
  const n = pr.modulos.length;
  const pecas = pr.modulos.reduce((s, m) => s + pecasDoModulo(m, pr.config).pecas.length, 0);
  const lista = av.length
    ? av.map((a) => `<li class="${a.nivel}" data-mod="${esc(a.modulo)}">${a.nivel === 'erro' ? '⛔' : '⚠'} ${esc(a.texto)}</li>`).join('')
    : (n ? '<li class="ok">✓ Nenhum conflito encontrado.</li>' : '');
  const confirmar = [...pr.planta.paredes, ...(pr.planta.aberturas || []), ...(pr.planta.rebaixos || [])].filter((x) => x.confirmar).length;
  return `<h3>${esc(pr.nome)}</h3>
  <div class="resumo">${n} módulos · ${pecas} peças</div>
  <h4>Conferência</h4>
  <ul class="avisos">${lista}</ul>
  ${confirmar ? `<p class="resumo" style="margin-top:8px">📏 A planta tem ${confirmar} medidas marcadas “a confirmar”. Meça no local e corrija em <b>Planta</b> antes de mandar cortar.</p>` : ''}
  <h4>Como usar</h4>
  <ol class="resumo" style="padding-left:18px;line-height:1.5">
    <li>Ajuste a planta (aba <b>Planta</b>) ou importe o levantamento do seu imóvel.</li>
    <li>Escolha um modelo à esquerda e clique na planta. Ele encosta na parede sozinho. Segure Shift para inserir vários.</li>
    <li>Clique num módulo para editar medidas, frentes e materiais.</li>
    <li>Confira a <b>Lista de corte</b>, o <b>Plano de corte</b> e o orçamento.</li>
    <li>Exporte DXF/G-code para a CNC ou o CSV para a loja que corta.</li>
  </ol>
  <h4>Atalhos</h4>
  <div class="resumo">Del exclui · R gira · Ctrl+D duplica · setas movem 10 mm (Shift: 1 mm) · Esc cancela · Ctrl+Z/Ctrl+Y</div>`;
}

function ligarResumo(el) {
  el.querySelectorAll('[data-mod]').forEach((li) => li.addEventListener('click', () => { estado.sel = li.dataset.mod; notificar('selecao'); }));
}

export { caixaNaPlanta };
