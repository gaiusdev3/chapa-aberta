import { estado, aoMudar, carregarLocal, notificar, mudar, trocarProjeto, desfazerUm, refazerUm, podeDesfazer, podeRefazer, moduloSel } from './estado.js';
import { MODELOS, CATEGORIAS } from '../core/modelos.js';
import { novoProjeto, validarProjeto, ehLevantamento, plantaDeLevantamento, pecasDoModulo } from '../core/projeto.js';
import { Planta2D } from './planta2d.js';
import { Vista3D } from './vista3d.js';
import { renderPropriedades, acaoModulo } from './propriedades.js';
import { paginaPlanta, paginaPecas, paginaCorte, paginaOrcamento, paginaExportar, paginaConfig } from './paginas.js';
import { $, $$, esc, fmt, baixar, aviso, slug } from './util.js';

carregarLocal();

const planta = new Planta2D($('#vista2d'));
const vista3d = new Vista3D($('#vista3d'));
let modoVista = localStorage.getItem('chapa-aberta:vista') || '2d';

// ---------- Biblioteca ----------
function renderBiblioteca() {
  const cfg = estado.projeto.config;
  const h = [];
  for (const cat of CATEGORIAS) {
    h.push(`<h4>${esc(cat)}</h4>`);
    for (const m of MODELOS.filter((x) => x.categoria === cat)) {
      const p = m.params;
      const medidas = p.tipo === 'painel' || p.tipo === 'espaco' ? `${p.largura} × ${p.altura} × ${p.profundidade}` : `${p.largura} × ${p.altura} × ${p.profundidade}`;
      h.push(`<button class="item ${estado.armado === m.id ? 'armado' : ''}" data-modelo="${m.id}" title="Clique e depois clique na planta">${esc(m.nome)}<small>${medidas} mm</small></button>`);
    }
  }
  void cfg;
  $('#biblioteca').innerHTML = h.join('');
  $$('#biblioteca [data-modelo]').forEach((b) => b.addEventListener('click', () => {
    estado.armado = estado.armado === b.dataset.modelo ? null : b.dataset.modelo;
    if (modoVista === '3d') definirModo('ambos');
    renderBiblioteca();
    planta.render();
  }));
  $('#dicaVista').textContent = estado.armado
    ? 'Clique na planta para inserir (encosta na parede mais próxima). Shift: inserir vários. Esc: cancelar.'
    : 'Clique num modelo à esquerda e depois na planta. Arraste para mover: encosta na parede sozinho (Alt solta livre). Desmarque “aéreos” para pegar o balcão de baixo.';
}

// ---------- Vistas ----------
function definirModo(m) {
  modoVista = m;
  localStorage.setItem('chapa-aberta:vista', m);
  $$('#modoVista button').forEach((b) => b.classList.toggle('ativo', b.dataset.modo === m));
  $('#vista2d').hidden = m === '3d';
  $('#vista3d').hidden = m === '2d';
  if (m !== '2d') { vista3d.iniciar(); vista3d.atualizar('tudo'); vista3d.redimensionar(); }
  requestAnimationFrame(() => planta.render());
}
$$('#modoVista button').forEach((b) => b.addEventListener('click', () => definirModo(b.dataset.modo)));
$('#mostrarAereos').addEventListener('change', (e) => { planta.mostrarAereos = e.target.checked; planta.render(); });
$('#paredesTransp').addEventListener('change', (e) => { vista3d.paredesTransparentes = e.target.checked; vista3d.atualizar('planta'); });

function renderFoco() {
  const ambs = estado.projeto.planta.ambientes || [];
  $('#focoAmbiente').innerHTML = `<option value="">Enquadrar: tudo</option>${ambs.map((a, i) => `<option value="${i}">${esc(a.nome)}</option>`).join('')}`;
}
$('#focoAmbiente').addEventListener('change', (e) => {
  const i = e.target.value;
  const rets = i === '' ? null : estado.projeto.planta.ambientes[+i].rets;
  planta.enquadrar(rets);
  if (vista3d.iniciado) vista3d.enquadrar(rets);
});

// ---------- Abas ----------
const paginas = { planta: paginaPlanta, pecas: paginaPecas, corte: paginaCorte, orcamento: paginaOrcamento, exportar: (el) => paginaExportar(el, { png: () => (vista3d.iniciado ? vista3d.png() : null) }), config: paginaConfig };
function irPara(aba) {
  estado.aba = aba;
  $$('#abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
  $$('main > .aba').forEach((s) => s.classList.toggle('ativa', s.id === `aba-${aba}`));
  renderAba();
  if (aba === 'projeto') { planta.render(); vista3d.redimensionar(); renderPropriedades($('#propriedades')); }
  history.replaceState(null, '', `#${aba}`);
}
function renderAba() {
  const f = paginas[estado.aba];
  if (f) {
    const el = $(`#aba-${estado.aba}`);
    const y = el.scrollTop;
    f(el);
    el.scrollTop = y;
  }
}
$$('#abas button').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.aba)));

// ---------- Topo ----------
function renderTopo() {
  $('#nomeProjeto').value = estado.projeto.nome;
  $('#btDesfazer').disabled = !podeDesfazer();
  $('#btRefazer').disabled = !podeRefazer();
}
$('#nomeProjeto').addEventListener('change', (e) => mudar((p) => { p.nome = e.target.value.trim() || 'Projeto'; }, { oque: 'nome' }));
$('#btDesfazer').onclick = desfazerUm;
$('#btRefazer').onclick = refazerUm;
$('#btNovo').onclick = () => {
  if (estado.projeto.modulos.length && !confirm('Começar um projeto novo? Salve antes se quiser guardar o atual (o botão Desfazer ainda traz de volta).')) return;
  trocarProjeto(novoProjeto());
  notificar('enquadrar');
};
$('#btSalvar').onclick = () => baixar(`${slug(estado.projeto.nome)}.chapa-aberta.json`, JSON.stringify(estado.projeto, null, 1), 'application/json');
$('#arquivoAbrir').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    if (ehLevantamento(obj)) {
      mudar((p) => { p.planta = plantaDeLevantamento(obj); }, { oque: 'planta' });
      aviso('Levantamento importado como planta.');
    } else {
      trocarProjeto(validarProjeto(obj));
      aviso(`Projeto “${obj.nome}” aberto.`);
    }
    notificar('enquadrar');
  } catch (err) { alert(`Não consegui abrir: ${err.message}`); }
  e.target.value = '';
});

// ---------- Teclado ----------
document.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? refazerUm() : desfazerUm(); return; }
  if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); refazerUm(); return; }
  if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); $('#btSalvar').click(); return; }
  if (e.key === 'Escape') { estado.armado = null; renderBiblioteca(); planta.render(); return; }
  if (estado.aba !== 'projeto') return;
  const m = moduloSel();
  if (!m) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); acaoModulo('excluir', m); }
  else if (e.key.toLowerCase() === 'r' && !ctrl) acaoModulo('girar', m);
  else if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); acaoModulo('duplicar', m); }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const d = e.shiftKey ? 1 : 10;
    const [dx, dz] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    mudar(() => { m.x += dx; m.z += dz; }, { oque: 'posicao' });
  }
});

// ---------- Reação às mudanças ----------
let t3d;
aoMudar((oque) => {
  if (oque === 'enquadrar') { planta.enquadrar(); if (vista3d.iniciado) vista3d.enquadrar(); renderFoco(); return; }
  renderTopo();
  if (oque === 'projeto' || oque === 'planta' || oque === 'tudo') { renderFoco(); renderBiblioteca(); }
  planta.render();
  if (estado.aba === 'projeto' || oque === 'selecao') renderPropriedades($('#propriedades'));
  if (vista3d.iniciado && modoVista !== '2d') {
    clearTimeout(t3d);
    t3d = setTimeout(() => vista3d.atualizar(oque), oque === 'posicao' ? 30 : 0);
  }
  if (estado.aba !== 'projeto' && oque !== 'selecao') renderAba();
});

// ---------- Início ----------
renderTopo();
renderBiblioteca();
renderFoco();
renderPropriedades($('#propriedades'));
definirModo(modoVista);
const abaInicial = location.hash.slice(1);
irPara(paginas[abaInicial] ? abaInicial : 'projeto');
requestAnimationFrame(() => planta.enquadrar());

// Exemplo opcional: ?exemplo=cozinha carrega o projeto de exemplo
const qs = new URLSearchParams(location.search);
if (qs.get('exemplo')) {
  fetch(`exemplos/${qs.get('exemplo').replace(/[^a-z0-9-]/g, '')}.json`).then((r) => r.ok ? r.json() : Promise.reject(new Error(r.status)))
    .then((obj) => { trocarProjeto(obj); notificar('enquadrar'); history.replaceState(null, '', location.pathname + location.hash); })
    .catch((err) => aviso(`Exemplo não encontrado (${err.message})`));
}

window.chapaAberta = { estado, pecasDoModulo, fmt };
