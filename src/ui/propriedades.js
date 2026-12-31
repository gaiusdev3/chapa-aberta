// Inspetor (cartão da direita): módulo selecionado ou resumo do projeto.
import { estado, mudar, moduloSel, notificar, servidor } from './estado.js';
import { pecasDoModulo, verificarProjeto, novoId, localParaPlanta, ajustarNaParede } from '../core/projeto.js';
import { modeloPorId } from '../core/modelos.js';
import { planoDeCorte } from '../core/nesting.js';
import { esc, fmt, num, aviso } from './util.js';
import { icone } from './icones.js';

const TIPOS_FRENTE = [['porta', 'Porta'], ['gaveta', 'Gaveta'], ['basculante', 'Basculante'], ['nicho', 'Nicho'], ['aberto', 'Aberto']];

const campoNum = (rotulo, caminho, valor, extra = '') => `<div class="campo"><label>${rotulo}</label><input type="number" step="any" data-c="${caminho}" data-t="num" value="${esc(valor ?? '')}" ${extra}></div>`;
const campoSel = (rotulo, caminho, valor, opcoes, t = 'txt') => `<div class="campo"><label>${rotulo}</label><select data-c="${caminho}" data-t="${t}">${opcoes.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(valor ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
const campoChk = (rotulo, caminho, valor) => `<div class="campo"><label>${rotulo}</label><input type="checkbox" data-c="${caminho}" data-t="bool" ${valor ? 'checked' : ''}></div>`;
const trioNum = (itens) => `<div class="grade3">${itens.map(([r, c, v]) => `<label>${r}<input type="number" step="any" data-c="${c}" data-t="num" value="${esc(v ?? '')}"></label>`).join('')}</div>`;

function definir(obj, caminho, valor) {
  const ps = caminho.split('.');
  let o = obj;
  for (let i = 0; i < ps.length - 1; i++) { o[ps[i]] ??= {}; o = o[ps[i]]; }
  const k = ps[ps.length - 1];
  if (valor === undefined || valor === '') delete o[k]; else o[k] = valor;
}

export function ambienteDoModulo(m) {
  const pr = estado.projeto;
  const g = pecasDoModulo(m, pr.config);
  const c = localParaPlanta(m, g.dim.w / 2, g.dim.d / 2);
  const amb = (pr.planta.ambientes || []).find((a) => a.rets.some((r) => c.x >= r[0] - 50 && c.x <= r[2] + 50 && c.z >= r[1] - 50 && c.z <= r[3] + 50));
  return amb?.nome || 'Fora dos ambientes';
}

export function renderInspetor(el) {
  const m = moduloSel();
  if (!m) { el.innerHTML = resumoProjeto(); ligarResumo(el); return; }
  const pr = estado.projeto;
  const g = pecasDoModulo(m, pr.config);
  const p = m.params;
  const tipo = p.tipo || 'caixa';
  const chapas = Object.values(pr.config.chapas).map((c) => [c.id, c.nome]);
  const optMat = [['', 'Padrão do projeto'], ...chapas];
  const modelo = modeloPorId(m.modelo);
  const h = [];
  h.push(`<div class="insp-titulo"><div><small>${esc(modelo?.categoria || 'Módulo')} · ${esc(ambienteDoModulo(m))}</small><input type="text" data-c="nome" data-t="txt" value="${esc(m.nome)}" aria-label="Nome do módulo"></div>
    <button class="square mini" data-acao="fechar" title="Fechar (Esc)" aria-label="Fechar">${icone('x')}</button></div>`);
  h.push(`<div class="dims"><b>${fmt(g.dim.w)}</b> L × <b>${fmt(g.dim.h)}</b> A × <b>${fmt(g.dim.d)}</b> P mm${Number(p.elevacao) ? ` · a ${fmt(p.elevacao)} do chão` : ''}</div>`);
  h.push('<div class="insp-scroll">');
  const avisos = [];
  if (g.erro) avisos.push(`<li class="erro">${icone('alert')}${esc(g.erro)}</li>`);
  for (const a of g.avisos) avisos.push(`<li class="aviso">${icone('alert')}${esc(a)}</li>`);
  for (const a of verificarProjeto(pr).filter((x) => (x.modulo === m.id || x.outro === m.id) && !x.texto.includes(g.erro || '§'))) avisos.push(`<li class="${a.nivel}">${icone('alert')}${esc(a.texto.replace(`${m.nome}: `, ''))}</li>`);
  if (avisos.length) h.push(`<ul class="avisos" style="margin-bottom:8px">${[...new Set(avisos)].join('')}</ul>`);

  h.push('<div class="secao"><h3>Medidas (mm)</h3>');
  if (tipo === 'painel') {
    h.push(campoSel('Orientação', 'params.orientacao', p.orientacao, [['lateral', 'Vertical, de lado'], ['frontal', 'Vertical, de frente'], ['horizontal', 'Horizontal']]));
    h.push(trioNum([['Largura', 'params.largura', p.largura], ['Altura', 'params.altura', p.altura], ['Profund.', 'params.profundidade', p.profundidade]]));
    h.push(campoNum('Altura do chão', 'params.elevacao', p.elevacao));
    h.push(campoSel('Material de', 'params.papel', p.papel, [['frente', 'Frente'], ['caixa', 'Caixa']]));
    h.push('<p class="nota">A espessura vem do material escolhido.</p>');
  } else if (tipo === 'tampo') {
    h.push(`<div class="campo"><label>Material</label><input type="text" data-c="params.nomeMaterial" data-t="txt" value="${esc(p.nomeMaterial || '')}"></div>`);
    h.push(trioNum([['Comprimento', 'params.largura', p.largura], ['Espessura', 'params.altura', p.altura], ['Profund.', 'params.profundidade', p.profundidade]]));
    h.push(campoNum('Altura do chão (embaixo)', 'params.elevacao', p.elevacao));
    h.push(`<div class="campo"><label>Cor</label><input type="color" data-c="params.cor" data-t="txt" value="${esc(p.cor || '#f1f0ec')}"></div>`);
    h.push(`<p class="nota">Superfície pronta a ${fmt(num(p.elevacao) + num(p.altura))} mm do chão. Não entra no corte de MDF: aparece no orçamento como item a encomendar.</p>`);
  } else if (tipo === 'espaco') {
    h.push(`<div class="campo"><label>Rótulo</label><input type="text" data-c="params.rotulo" data-t="txt" value="${esc(p.rotulo || '')}"></div>`);
    h.push(trioNum([['Largura', 'params.largura', p.largura], ['Altura', 'params.altura', p.altura], ['Profund.', 'params.profundidade', p.profundidade]]));
    h.push(campoNum('Altura do chão', 'params.elevacao', p.elevacao));
    h.push('</div><div class="secao"><h3>Modelo 3D (.glb)</h3>');
    if (p.modelo3d?.url) {
      h.push(`<p class="nota" style="margin-bottom:6px"><b>${esc(p.modelo3d.url)}</b> — escalado para as medidas acima.</p>`);
      h.push(`<div class="acoes"><button class="btn peq" data-acao="girarModelo" data-icon="rotate">Virar a frente 90°</button><button class="btn peq perigo" data-acao="tirarModelo" data-icon="trash">Remover</button></div>`);
    } else {
      h.push('<p class="nota" style="margin-bottom:6px">Coloque o modelo do eletrodoméstico (geladeira, fogão, máquina) para ver no 3D. Ele é esticado para caber nas medidas acima.</p>');
    }
    h.push(`<label class="btn peq">${icone('up2')}Escolher .glb…<input type="file" accept=".glb,model/gltf-binary" data-acao-arquivo="modelo3d" hidden></label>`);
  } else {
    h.push(trioNum([['Largura', 'params.largura', p.largura], ['Altura caixa', 'params.altura', p.altura], ['Profund.', 'params.profundidade', p.profundidade]]));
    h.push(trioNum([['Pés/rodapé', 'params.rodape', p.rodape], ['Altura do chão', 'params.elevacao', p.elevacao], ['Prateleiras', 'params.prateleiras', p.prateleiras || 0]]));
  }
  h.push('</div>');

  if (tipo === 'caixa') {
    h.push(`<div class="secao"><h3>Frentes <small style="text-transform:none;letter-spacing:0;font-weight:500">de cima para baixo · altura ou *</small></h3>`);
    (p.frentes || []).forEach((f, i) => {
      const z = g.zonas?.[i];
      const autoDuas = +f.portas === 0 && num(p.largura) > 600;
      h.push(`<div class="frente" data-i="${i}">
        <select data-f="tipo" aria-label="Tipo">${TIPOS_FRENTE.map(([v, n]) => `<option value="${v}" ${f.tipo === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input data-f="altura" value="${esc(f.altura ?? '*')}" title="${z ? `${fmt(z.h)} mm` : ''}" aria-label="Altura">
        ${f.tipo === 'basculante' ? `<select data-f="portas" title="Basculantes lado a lado"><option value="1">1 pt</option><option value="2" ${+f.portas === 2 ? 'selected' : ''}>2 pt</option><option value="3" ${+f.portas === 3 ? 'selected' : ''}>3 pt</option></select>` : f.tipo === 'porta' ? `<select data-f="portas" title="Número de portas"><option value="0">auto</option><option value="1" ${+f.portas === 1 ? 'selected' : ''}>1 pt</option><option value="2" ${+f.portas === 2 ? 'selected' : ''}>2 pt</option></select>` : '<span></span>'}
        ${f.tipo === 'porta' && +f.portas !== 2 && !autoDuas ? `<select data-f="lado" title="Lado da dobradiça"><option value="esq">esq</option><option value="dir" ${f.lado === 'dir' ? 'selected' : ''}>dir</option></select>` : '<span></span>'}
        <span class="bts"><button data-acao="subir" title="Subir">↑</button><button data-acao="remover" title="Remover">×</button></span>
      </div>`);
    });
    h.push(`<div class="acoes"><button class="btn peq" data-acao="addFrente" data-icon="plus">Frente</button></div></div>`);
    h.push('<div class="secao"><h3>Construção e acabamento</h3>');
    h.push(campoSel('Topo', 'params.topo', p.topo, [['travessas', 'Travessas (com pedra)'], ['pia', 'Balcão de cuba (régua em pé)'], ['inteiro', 'Tampo de MDF']]));
    if (p.topo === 'travessas' && !p.suspenso) h.push(campoChk('Mostrar tampo de pedra', 'params.tampo', p.tampo !== false));
    h.push(campoChk('Fundo', 'params.fundo', p.fundo !== false));
    h.push(campoSel('Estilo da frente', 'params.estiloFrente', p.estiloFrente || '', [['', 'Lisa'], ['shaker', 'Shaker / provençal (moldura)']]));
    if (num(p.rodape) > 0) h.push(campoChk('Rodapé frontal', 'params.rodapeFrontal', p.rodapeFrontal !== false));
    h.push(campoSel('Puxador', 'params.padroes.puxador.tipo', p.padroes?.puxador?.tipo || '', [['', `Padrão (${pr.config.padroes.puxador.tipo})`], ['perfil', 'Perfil de alumínio'], ['barra', 'Barra 128 mm'], ['concha', 'Concha 96 mm'], ['botao', 'Botão'], ['cava', 'Cava / usinado'], ['nenhum', 'Sem puxador']]));
    if (p.padroes?.puxador?.tipo && !['cava', 'nenhum'].includes(p.padroes.puxador.tipo)) h.push(campoSel('Acabamento do puxador', 'params.padroes.puxador.acabamento', p.padroes.puxador.acabamento || 'inox', [['inox', 'Inox / alumínio'], ['dourado', 'Dourado'], ['champanhe', 'Champanhe']]));
    const iPorta = (p.frentes || []).findIndex((f) => f.tipo === 'porta');
    if (iPorta >= 0) {
      h.push(campoNum('Canto cego (mm)', `params.frentes.${iPorta}.cego`, p.frentes[iPorta].cego || 0));
      if (num(p.frentes[iPorta].cego) > 0) h.push(campoSel('Lado do canto cego', `params.frentes.${iPorta}.ladoCego`, p.frentes[iPorta].ladoCego || 'esq', [['esq', 'Esquerda'], ['dir', 'Direita']]));
    }
    h.push(campoSel('Caixa', 'params.materiais.caixa', p.materiais?.caixa || '', optMat));
    h.push(campoSel('Frentes', 'params.materiais.frente', p.materiais?.frente || '', optMat));
    h.push(campoSel('Fundo', 'params.materiais.fundo', p.materiais?.fundo || '', optMat));
    h.push('</div>');
  }

  h.push('<div class="secao"><h3>Posição</h3>');
  h.push(`<div class="grade3"><label>X<input type="number" step="any" data-c="x" data-t="num" value="${Math.round(m.x)}"></label><label>Z<input type="number" step="any" data-c="z" data-t="num" value="${Math.round(m.z)}"></label><label>Giro<select data-c="rot" data-t="num" style="height:32px;border:1px solid var(--hair);border-radius:8px;background:#fff">${[0, 90, 180, 270].map((r) => `<option value="${r}" ${(m.rot || 0) === r ? 'selected' : ''}>${r}°</option>`).join('')}</select></label></div>`);
  h.push(`<div class="acoes"><button class="btn peq" data-acao="girar" data-icon="rotate">Girar</button><button class="btn peq" data-acao="duplicar" data-icon="copy">Duplicar</button><button class="btn peq perigo" data-acao="excluir" data-icon="trash">Excluir</button></div></div>`);

  if (g.pecas.length) {
    h.push(`<div class="secao"><h3>${g.pecas.length} peças</h3><table class="tab-mini"><tbody>${resumirPecas(g.pecas).map((x) => `<tr><td>${x.qtd}×</td><td>${esc(x.nome)}</td><td class="n">${fmt(x.comprimento)} × ${fmt(x.largura)}</td></tr>`).join('')}</tbody></table></div>`);
    const fer = Object.entries(g.ferragens);
    if (fer.length) h.push(`<div class="secao"><h3>Ferragens</h3><table class="tab-mini"><tbody>${fer.map(([id, q]) => `<tr><td class="n" style="text-align:left">${fmt(q)}</td><td>${esc(pr.config.ferragens[id]?.nome || id)}</td></tr>`).join('')}</tbody></table></div>`);
  }
  for (const x of g.extras || []) h.push(`<p class="nota" style="margin-top:8px">${esc(x)}</p>`);
  h.push('</div>');
  el.innerHTML = h.join('');
  for (const b of el.querySelectorAll('[data-icon]')) if (!b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', icone(b.dataset.icon));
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
        if (['params.largura', 'params.profundidade', 'x', 'z', 'rot'].includes(inp.dataset.c)) {
          const aj = ajustarNaParede(estado.projeto, alvo);
          if (aj) setTimeout(() => aviso(`${aj.campo === 'largura' ? 'Largura' : 'Profundidade'} ajustada de ${fmt(aj.de)} para ${fmt(aj.para)} mm para encostar na parede.`, 4000));
        }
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
  el.querySelector('[data-acao-arquivo=modelo3d]')?.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const nome = f.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
    const pr = estado.projeto;
    if (!pr.arquivo || !servidor.disponivel) {
      alert('Para usar modelos 3D de móveis, abra o projeto pelo servidor local (iniciar.bat --abrir meus-projetos/…): o .glb é copiado para a pasta do projeto.');
      return;
    }
    const pasta = pr.arquivo.split('/').slice(0, -1).join('/');
    const r = await fetch(`api/arquivo?arquivo=${encodeURIComponent(`${pasta}/${nome}`)}`, { method: 'PUT', body: f });
    if (!r.ok) { alert(`Não consegui copiar o arquivo: ${await r.text()}`); return; }
    mudar(() => { m.params.modelo3d = { url: nome, rot: 0 }; });
  });
}

export function acaoModulo(acao, m, b) {
  const pr = estado.projeto;
  if (acao === 'fechar') { estado.sel = null; notificar('selecao'); }
  else if (acao === 'girarModelo') mudar(() => { m.params.modelo3d.rot = ((m.params.modelo3d.rot || 0) + 90) % 360; });
  else if (acao === 'tirarModelo') mudar(() => { delete m.params.modelo3d; });
  else if (acao === 'girar') mudar(() => { m.rot = ((m.rot || 0) + 90) % 360; });
  else if (acao === 'excluir') { estado.sel = null; mudar(() => { pr.modulos = pr.modulos.filter((x) => x.id !== m.id); }); }
  else if (acao === 'duplicar') {
    const c = JSON.parse(JSON.stringify(m));
    c.id = novoId();
    const dim = pecasDoModulo(m, pr.config).dim;
    const t = (m.rot || 0) * Math.PI / 180;
    c.x = m.x + Math.cos(t) * dim.w; c.z = m.z - Math.sin(t) * dim.w;
    estado.sel = c.id;
    mudar(() => pr.modulos.push(c));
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

let cachePlano = { chave: '', n: 0 };
function chapasEstimadas(pr) {
  const chave = JSON.stringify([pr.modulos.map((m) => m.params), pr.config.chapas, pr.config.corte]);
  if (chave !== cachePlano.chave) { cachePlano = { chave, n: pr.modulos.length ? planoDeCorte(pr).totalChapas : 0 }; }
  return cachePlano.n;
}

function resumoProjeto() {
  const pr = estado.projeto;
  const av = verificarProjeto(pr);
  const n = pr.modulos.length;
  const pecas = pr.modulos.reduce((s, m) => s + pecasDoModulo(m, pr.config).pecas.length, 0);
  const lista = av.length
    ? av.map((a) => `<li class="${a.nivel}" data-mod="${esc(a.modulo)}">${icone('alert')}<span>${esc(a.texto)}</span></li>`).join('')
    : (n ? `<li class="ok">${icone('check')}<span>Nenhum conflito entre móveis, paredes, portas e janelas.</span></li>` : '');
  const porAmb = {};
  for (const m of pr.modulos) (porAmb[ambienteDoModulo(m)] ||= []).push(m);
  const confirmar = [...pr.planta.paredes, ...(pr.planta.aberturas || []), ...(pr.planta.rebaixos || [])].filter((x) => x.confirmar).length;
  return `<div class="card-head"><h2>Projeto</h2><small>${n} móveis</small></div>
  <div class="insp-scroll">
  <div class="numeros"><div><b>${n}</b><span>módulos</span></div><div><b>${pecas}</b><span>peças</span></div><div><b>${chapasEstimadas(pr)}</b><span>chapas</span></div></div>
  ${n ? `<div class="secao"><h3>Conferência</h3><ul class="avisos">${lista}</ul></div>` : ''}
  ${n ? `<div class="secao"><h3>Móveis</h3><ul class="lista-mod">${Object.entries(porAmb).map(([amb, ms]) => `<li class="amb">${esc(amb)}</li>${ms.map((m) => { const d = pecasDoModulo(m, pr.config).dim; return `<li data-mod="${esc(m.id)}"><span>${esc(m.nome)}</span><small>${fmt(d.w)} × ${fmt(d.h)}</small></li>`; }).join('')}`).join('')}</ul></div>`
    : '<div class="secao"><p class="nota">Escolha um módulo no <b>Catálogo</b> à esquerda e clique num ambiente para começar. Ele encosta sozinho na parede.</p></div>'}
  ${confirmar ? `<div class="secao"><p class="nota">${confirmar} medidas do imóvel estão marcadas “a confirmar”. Meça no local e corrija em <b>Imóvel</b> (ícone da casa) antes de mandar cortar.</p></div>` : ''}
  </div>`;
}

function ligarResumo(el) {
  el.querySelectorAll('[data-mod]').forEach((li) => li.addEventListener('click', () => { estado.sel = li.dataset.mod; notificar('selecao'); }));
}
