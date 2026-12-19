// Painel flutuante com a biblioteca de modelos (miniatura da frente de cada módulo).
import { estado, notificar } from './estado.js';
import { MODELOS, CATEGORIAS } from '../core/modelos.js';
import { gerarModulo } from '../core/gerador.js';
import { esc } from './util.js';
import { icone } from './icones.js';

const cacheMini = new Map();

/** Elevação frontal do modelo em SVG (portas, gavetas, nichos e puxadores). */
export function miniatura(modelo, cfg) {
  if (cacheMini.has(modelo.id)) return cacheMini.get(modelo.id);
  const p = modelo.params;
  let svg;
  try {
    const g = gerarModulo({ id: 'mini', params: JSON.parse(JSON.stringify(p)) }, cfg);
    const W = g.dim.w, H = g.dim.h;
    const pad = Math.max(W, H) * 0.08;
    const vb = `${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`;
    const sw = Math.max(W, H) / 70;
    const Y = (y, h) => H - y - h;
    const out = [];
    if (g.espaco) {
      out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#7d8f8b" stroke-width="${sw}" stroke-dasharray="${sw * 4} ${sw * 3}"/>`);
      out.push(`<path d="M0 0L${W} ${H}M${W} 0L0 ${H}" stroke="#b9c4c1" stroke-width="${sw * 0.7}"/>`);
    } else {
      const caixa = g.pecas.filter((x) => /^Lateral|^Base|^Topo|^Travessa|^Prateleira fixa|^Painel|^Lateral de acabamento|^Prateleira$/.test(x.nome) && x.papel !== 'frente');
      const xs = g.pecas.map((x) => x.box.x), ys = g.pecas.map((x) => x.box.y);
      void xs; void ys;
      out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#efe3d1" stroke="#7a6248" stroke-width="${sw}"/>`);
      for (const c of caixa) if (c.nome.startsWith('Prateleira')) out.push(`<rect x="${c.box.x}" y="${Y(c.box.y, c.box.h)}" width="${c.box.w}" height="${c.box.h}" fill="#c9b08f"/>`);
      for (const f of g.pecas.filter((x) => x.papel === 'frente')) {
        const b = f.box;
        out.push(`<rect x="${b.x}" y="${Y(b.y, b.h)}" width="${b.w}" height="${b.h}" fill="#fbf7f0" stroke="#7a6248" stroke-width="${sw * 0.8}"/>`);
        if (f.nome.startsWith('Frente de gaveta')) out.push(`<line x1="${b.x + b.w * 0.35}" x2="${b.x + b.w * 0.65}" y1="${Y(b.y + b.h - Math.min(60, b.h / 2), 0)}" y2="${Y(b.y + b.h - Math.min(60, b.h / 2), 0)}" stroke="#56605f" stroke-width="${sw * 1.3}" stroke-linecap="round"/>`);
        if (f.nome.startsWith('Porta') && f.dobradica) {
          const x = f.dobradica === 'esq' ? b.x + b.w - 40 : b.x + 40;
          const alto = Number(p.elevacao || 0) >= 900;
          const y0 = alto ? b.y + 40 : b.y + b.h - 190;
          out.push(`<line x1="${x}" x2="${x}" y1="${Y(y0, 0)}" y2="${Y(y0 + 150, 0)}" stroke="#56605f" stroke-width="${sw * 1.3}" stroke-linecap="round"/>`);
        }
        if (f.nome === 'Porta basculante') out.push(`<line x1="${b.x + b.w * 0.35}" x2="${b.x + b.w * 0.65}" y1="${Y(b.y + 40, 0)}" y2="${Y(b.y + 40, 0)}" stroke="#56605f" stroke-width="${sw * 1.3}" stroke-linecap="round"/>`);
      }
      if (Number(p.rodape) > 0) out.push(`<rect x="0" y="${H - p.rodape}" width="${W}" height="${p.rodape}" fill="#d8c3a5"/>`);
    }
    svg = `<svg viewBox="${vb}" preserveAspectRatio="xMidYMax meet">${out.join('')}</svg>`;
  } catch {
    svg = `<svg viewBox="0 0 24 24">${icone('cabinet')}</svg>`;
  }
  cacheMini.set(modelo.id, svg);
  return svg;
}

export function renderCatalogo(el) {
  const cfg = estado.projeto.config;
  const busca = (el.querySelector('#buscaCatalogo')?.value || '').toLowerCase();
  const aberto = JSON.parse(localStorage.getItem('chapa-aberta:catAberto') || '{}');
  const h = [`<div class="card-head"><h2>Catálogo</h2><button class="square mini" id="fecharCatalogo" title="Recolher" aria-label="Recolher catálogo">${icone('x')}</button></div>
  <label class="busca">${icone('search')}<input id="buscaCatalogo" placeholder="Buscar módulo" value="${esc(busca)}"></label>
  <div class="cat-scroll">`];
  for (const cat of CATEGORIAS) {
    const itens = MODELOS.filter((m) => m.categoria === cat && (!busca || `${m.nome} ${cat}`.toLowerCase().includes(busca)));
    if (!itens.length) continue;
    const abrir = busca || aberto[cat] !== false;
    h.push(`<details ${abrir ? 'open' : ''} data-cat="${esc(cat)}"><summary>${esc(cat)}<small>${itens.length}</small></summary><div class="grade-modelos">`);
    for (const m of itens) {
      const p = m.params;
      h.push(`<button class="modelo ${estado.armado === m.id ? 'armado' : ''}" data-modelo="${m.id}" title="${esc(m.nome)} — clique e depois clique no ambiente">
        <span class="mini">${miniatura(m, cfg)}</span><b>${esc(m.nome)}</b><small>${Math.round(p.largura / 10)} × ${Math.round((Number(p.altura) + Number(p.rodape || 0)) / 10)} × ${Math.round(p.profundidade / 10)} cm</small></button>`);
    }
    h.push('</div></details>');
  }
  h.push('</div>');
  el.innerHTML = h.join('');
  const inp = el.querySelector('#buscaCatalogo');
  inp.addEventListener('input', () => { const pos = inp.selectionStart; renderCatalogo(el); const n = el.querySelector('#buscaCatalogo'); n.focus(); n.setSelectionRange(pos, pos); });
  el.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => {
    if (busca) return;
    const a = JSON.parse(localStorage.getItem('chapa-aberta:catAberto') || '{}');
    a[d.dataset.cat] = d.open;
    localStorage.setItem('chapa-aberta:catAberto', JSON.stringify(a));
  }));
  el.querySelectorAll('[data-modelo]').forEach((b) => b.addEventListener('click', () => {
    estado.armado = estado.armado === b.dataset.modelo ? null : b.dataset.modelo;
    notificar('armado');
  }));
  el.querySelector('#fecharCatalogo').onclick = () => notificar('catalogo-fechar');
}
