import { estado, aoMudar, carregarLocal, notificar, mudar, trocarProjeto, desfazerUm, refazerUm, podeDesfazer, podeRefazer, moduloSel, detectarServidor, servidor, vigiarArquivo } from './estado.js';
import { novoProjeto, validarProjeto, ehLevantamento, plantaDeLevantamento, pecasDoModulo } from '../core/projeto.js';
import { modeloPorId } from '../core/modelos.js';
import { Planta2D } from './planta2d.js';
import { Cena } from './cena3d.js';
import { renderInspetor, acaoModulo } from './propriedades.js';
import { renderCatalogo } from './catalogo.js';
import { paginaImovel, paginaPecas, paginaCorte, paginaOrcamento, paginaExportar, paginaConfig } from './paginas.js';
import { aplicarIcones, icone } from './icones.js';
import { $, $$, esc, fmt, baixar, aviso, slug } from './util.js';

const VISTAS = ['maquete', 'andar', 'planta'];
const PAGINAS = { imovel: (el) => paginaImovel(el, { itensGlb: () => cena.itensGlb || [] }), pecas: paginaPecas, corte: paginaCorte, orcamento: paginaOrcamento, exportar: (el) => paginaExportar(el, { png: () => cena.png() }), config: paginaConfig };
const DICAS = {
  maquete: 'Arraste para girar · clique num móvel: as setas movem (verde = altura) e o Ímã gruda em parede, teto e móveis · PageUp/PageDown sobe/desce',
  andar: 'Arraste para olhar · WASD ou setas para andar · clique num móvel para editar · Esc volta à maquete',
  planta: 'Arraste o fundo para mover · roda aproxima · arraste um móvel para reposicionar (Alt: livre)',
  imovel: 'Medidas do imóvel em milímetros', pecas: 'Lista de corte agrupada por material', corte: 'Plano de corte otimizado por chapa',
  orcamento: 'Material, fitas e ferragens', exportar: 'Arquivos para loja de corte, CNC e FreeCAD', config: 'Valem só para este projeto',
};

let catalogoAberto = localStorage.getItem('chapa-aberta:catalogo') !== '0';
let planta, cena;

async function iniciar() {
  carregarLocal();
  aplicarIcones();
  await detectarServidor();
  const qs = new URLSearchParams(location.search);
  const abrir = qs.get('abrir');
  if (abrir) {
    try {
      const r = await fetch(abrir, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const obj = await r.json();
      obj.arquivo = abrir;
      trocarProjeto(obj, { historico: false });
      if (servidor.disponivel) estado.salvo = 'arquivo';
    } catch (err) { aviso(`Não consegui abrir ${abrir} (${err.message})`, 5000); }
  } else if (qs.get('exemplo')) {
    try {
      const r = await fetch(`exemplos/${qs.get('exemplo').replace(/[^a-z0-9-]/g, '')}.json`);
      if (!r.ok) throw new Error(r.status);
      trocarProjeto(await r.json(), { historico: false });
    } catch (err) { aviso(`Exemplo não encontrado (${err.message})`); }
    history.replaceState(null, '', location.pathname + location.hash);
  }

  planta = new Planta2D($('#planta2d'));
  cena = new Cena($('#stage'), { rotulo: $('#rotulo'), mapa: $('#mapa'), local: $('#local') });
  cena.reservaEsquerda = () => (catalogoAberto && estado.modo === 'maquete' ? 330 : 0);
  cena.reservaDireita = () => (estado.modo === 'maquete' ? 380 : 0);
  cena.iniciar();
  ligarTopo();
  ligarFerramentas();
  aoMudar(reagir);
  const inicial = location.hash.slice(1);
  irPara(VISTAS.includes(inicial) || PAGINAS[inicial] ? inicial : 'maquete');
  renderTudo('projeto');
  vigiarArquivo();
}

// ---------------- modos ----------------
function irPara(modo) {
  if (modo === 'andar' && estado.armado) { estado.armado = null; }
  const anterior = estado.modo;
  estado.modo = modo;
  const vista = VISTAS.includes(modo);
  $$('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === modo)));
  $('#pagina').hidden = vista;
  cena.canvas.hidden = modo !== 'maquete' && modo !== 'andar';
  $('#planta2d').hidden = modo !== 'planta';
  $('#ferramentas').hidden = !vista;
  $$('.so-maquete').forEach((b) => { b.hidden = modo !== 'maquete' || (b.id === 'btExistentes' && !cena.temGlb); });
  $$('.so-planta').forEach((b) => { b.hidden = modo !== 'planta' && modo !== 'maquete'; });
  $$('.so-andar').forEach((b) => { b.hidden = modo !== 'andar'; });
  $('#btCatalogo').hidden = modo === 'andar';
  $('#focoAmbiente').hidden = modo === 'andar';
  $('#zoom').hidden = !(modo === 'maquete' || modo === 'planta');
  $('#mapBox').hidden = modo !== 'andar';
  $('#pad').hidden = modo !== 'andar';
  renderPaineis();
  $('#hint').textContent = DICAS[modo] || '';
  if (modo === 'maquete' || modo === 'andar') {
    cena.definirModo(modo);
    if (anterior !== modo && modo === 'maquete') requestAnimationFrame(() => cena.enquadrar(cena.foco, true));
  }
  if (modo === 'planta') requestAnimationFrame(() => planta.render());
  if (!vista) renderPagina();
  history.replaceState(null, '', `${location.search}#${modo}`);
}

function renderPaineis() {
  const m = estado.modo;
  const cat = $('#catalogo');
  cat.hidden = !(catalogoAberto && (m === 'maquete' || m === 'planta'));
  $('#btCatalogo').setAttribute('aria-pressed', String(catalogoAberto));
  if (!cat.hidden) renderCatalogo(cat);
  const insp = $('#inspetor');
  insp.hidden = !VISTAS.includes(m) || (m === 'andar' && !estado.sel);
  if (!insp.hidden) renderInspetor(insp);
  renderArmado();
}

function renderArmado() {
  const el = $('#armado');
  const mod = estado.armado && modeloPorId(estado.armado);
  el.hidden = !mod || !VISTAS.includes(estado.modo);
  if (!mod) return;
  el.innerHTML = `<span>Inserindo <b>${esc(mod.nome)}</b> — clique no ambiente. Shift insere vários.</span><button id="cancelaArmado">Cancelar (Esc)</button>`;
  $('#cancelaArmado').onclick = () => { estado.armado = null; notificar('armado'); };
}

function renderPagina() {
  const f = PAGINAS[estado.modo];
  if (!f) return;
  const el = $('#paginaConteudo');
  const y = $('#pagina').scrollTop;
  f(el);
  $('#pagina').scrollTop = y;
}

function renderStatus() {
  const pr = estado.projeto;
  $('#nomeProjeto').value = pr.nome;
  const st = $('#status');
  st.className = '';
  if (pr.arquivo && servidor.disponivel) {
    if (estado.salvo === 'salvando') { st.textContent = 'Salvando…'; st.className = 'salvando'; }
    else if (estado.salvo === 'erro') { st.textContent = 'Não consegui gravar o arquivo — cópia salva no navegador'; }
    else { st.textContent = `Salvo em ${pr.arquivo}`; st.className = 'salvo'; }
  } else st.textContent = `Pé-direito de ${fmt(pr.planta.peDireito / 10)} cm · salvo neste navegador`;
  $('#btDesfazer').disabled = !podeDesfazer();
  $('#btRefazer').disabled = !podeRefazer();
}

function renderNota() {
  const pl = estado.projeto.planta;
  const n = [...pl.paredes, ...(pl.aberturas || []), ...(pl.rebaixos || [])].filter((x) => x.confirmar).length;
  $('#note').textContent = n ? `${n} medidas do imóvel aguardam confirmação` : '';
}

function renderListas() {
  const ambs = estado.projeto.planta.ambientes || [];
  const foco = $('#focoAmbiente');
  const atual = foco.value;
  foco.innerHTML = `<option value="">Imóvel inteiro</option>${ambs.map((a, i) => `<option value="${i}">${esc(a.nome)}</option>`).join('')}`;
  if ([...foco.options].some((o) => o.value === atual)) foco.value = atual;
  $('#lugares').innerHTML = `<option value="" selected disabled>Ir para…</option>${ambs.map((a) => `<option>${esc(a.nome)}</option>`).join('')}`;
}

function renderTudo(oque) {
  renderStatus();
  renderNota();
  renderListas();
  renderPaineis();
  planta.render();
  cena.atualizar(oque);
  if (!VISTAS.includes(estado.modo)) renderPagina();
}

function reagir(oque) {
  if (oque === 'salvo') { renderStatus(); return; }
  if (oque === 'catalogo-fechar') { catalogoAberto = false; localStorage.setItem('chapa-aberta:catalogo', '0'); renderPaineis(); return; }
  if (oque === 'ambiente3d') { $('#btExistentes').hidden = estado.modo !== 'maquete' || !cena.temGlb; return; }
  if (oque === 'enquadrar') { planta.enquadrar(); cena.enquadrar(); return; }
  if (oque === 'armado') {
    if (estado.armado && estado.modo === 'andar') irPara('maquete');
    if (!estado.armado) cena.gFantasma?.clear();
    renderTudo('modulos');
    return;
  }
  if (oque === 'selecao') {
    renderPaineis();
    planta.render();
    cena.construirModulos();
    return;
  }
  if (oque === 'posicao') {
    planta.render();
    cena.construirModulos();
    renderStatus();
    return;
  }
  renderTudo(oque);
}

// ---------------- topo ----------------
function ligarTopo() {
  $$('[data-modo]').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.modo)));
  $('#nomeProjeto').addEventListener('change', (e) => mudar((p) => { p.nome = e.target.value.trim() || 'Projeto'; }, { oque: 'nome' }));
  $('#btDesfazer').onclick = desfazerUm;
  $('#btRefazer').onclick = refazerUm;
  $('#btAjuda').onclick = () => $('#guia').showModal();
  $('#fecharGuia').onclick = () => $('#guia').close();
  $('#arquivoAbrir').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (ehLevantamento(obj)) {
        mudar((p) => { p.planta = plantaDeLevantamento(obj); }, { oque: 'planta' });
        aviso('Levantamento importado como planta do imóvel.');
      } else {
        trocarProjeto(validarProjeto(obj));
        aviso(`Projeto “${obj.nome}” aberto.`);
      }
      notificar('enquadrar');
    } catch (err) { alert(`Não consegui abrir: ${err.message}`); }
    e.target.value = '';
  });
}

function ligarFerramentas() {
  $('#btCatalogo').onclick = () => { catalogoAberto = !catalogoAberto; localStorage.setItem('chapa-aberta:catalogo', catalogoAberto ? '1' : '0'); renderPaineis(); };
  $('#btCorte').onclick = () => { cena.alternarCorte(); $('#btCorte').setAttribute('aria-pressed', String(cena.cortado)); };
  $('#btOposta').onclick = () => cena.vistaOposta();
  $('#btRealista').setAttribute('aria-pressed', String(cena.realista));
  $('#btRealista').onclick = () => { cena.alternarRealista(); $('#btRealista').setAttribute('aria-pressed', String(cena.realista)); };
  $('#btIma').setAttribute('aria-pressed', String(cena.ima));
  $('#btIma').onclick = () => { cena.alternarIma(); $('#btIma').setAttribute('aria-pressed', String(cena.ima)); };
  $('#btExistentes').onclick = () => { cena.alternarExistentes(); $('#btExistentes').setAttribute('aria-pressed', String(cena.existentes)); };
  $('#btAereos').onclick = () => {
    planta.mostrarAereos = !planta.mostrarAereos;
    cena.semAereos = !planta.mostrarAereos;
    $('#btAereos').setAttribute('aria-pressed', String(planta.mostrarAereos));
    planta.render(); cena.construirModulos();
  };
  $('#focoAmbiente').onchange = (e) => {
    const i = e.target.value;
    const rets = i === '' ? null : estado.projeto.planta.ambientes[+i].rets;
    planta.enquadrar(rets);
    cena.enquadrar(rets);
  };
  $('#lugares').onchange = (e) => { cena.irPara(e.target.value); e.target.selectedIndex = 0; cena.canvas.focus(); };
  const zoom2d = (r) => {
    const vb = planta.vb;
    if (!vb) return;
    const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2;
    vb.w /= r; vb.h /= r; vb.x = cx - vb.w / 2; vb.y = cy - vb.h / 2;
    planta.render();
  };
  $('#zMais').onclick = () => (estado.modo === 'planta' ? zoom2d(1.25) : cena.zoom(1.25));
  $('#zMenos').onclick = () => (estado.modo === 'planta' ? zoom2d(0.8) : cena.zoom(0.8));
  $('#zFit').onclick = () => { if (estado.modo === 'planta') planta.enquadrar(cena.foco); else cena.enquadrar(cena.foco); };
  for (const b of $$('[data-move]')) {
    b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); cena.teclas.add(b.dataset.move); b.classList.add('active'); };
    b.onlostpointercapture = () => { cena.teclas.delete(b.dataset.move); b.classList.remove('active'); };
    b.oncontextmenu = (e) => e.preventDefault();
  }
}

// ---------------- teclado ----------------
document.addEventListener('keydown', (e) => {
  if ($('#guia').open) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { if (e.key === 'Escape') e.target.blur(); return; }
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) refazerUm(); else desfazerUm(); return; }
  if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); refazerUm(); return; }
  if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); baixar(`${slug(estado.projeto.nome)}.chapa-aberta.json`, JSON.stringify(estado.projeto, null, 1), 'application/json'); return; }
  if (e.key === 'Escape') {
    if (estado.armado) { estado.armado = null; notificar('armado'); }
    else if (estado.modo === 'andar') irPara('maquete');
    else if (estado.sel) { estado.sel = null; notificar('selecao'); }
    return;
  }
  if (!VISTAS.includes(estado.modo) || estado.modo === 'andar' && /^(Key[WASD]|Arrow)/.test(e.code)) return;
  const m = moduloSel();
  if (!m) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); acaoModulo('excluir', m); }
  else if (e.key.toLowerCase() === 'r' && !ctrl) acaoModulo('girar', m);
  else if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); acaoModulo('duplicar', m); }
  else if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault();
    const d = (e.shiftKey ? 1 : 10) * (e.key === 'PageUp' ? 1 : -1);
    mudar(() => { m.params.elevacao = Math.max(0, Number(m.params.elevacao || 0) + d); }, { oque: 'posicao' });
  }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const d = e.shiftKey ? 1 : 10;
    const [dx, dz] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    mudar(() => { m.x += dx; m.z += dz; }, { oque: 'posicao' });
  }
});

iniciar();
window.chapaAberta = { estado, pecasDoModulo, fmt, get cena() { return cena; }, get planta() { return planta; }, irPara, icone };
