// Planta baixa interativa (SVG em milímetros).
import { estado, mudar, marcarHistorico, notificar } from './estado.js';
import { pecasDoModulo, cantosNaPlanta, caixaNaPlanta, encostarNaParede, encaixarVizinhos, localParaPlanta, folgasAteParedes, criarModulo } from '../core/projeto.js';
import { modeloPorId } from '../core/modelos.js';
import { esc, fmt } from './util.js';

export class Planta2D {
  constructor(el) {
    this.el = el;
    this.vb = null; // {x, y, w, h}
    this.mouse = null;
    this.mostrarAereos = true;
    el.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    this.svg = el.querySelector('svg');
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointerleave', () => { this.mouse = null; if (estado.armado) this.render(); });
    this.svg.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    new ResizeObserver(() => this.render()).observe(el);
  }

  pt(e) {
    const p = this.svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const m = this.svg.getScreenCTM();
    if (!m) return { x: 0, z: 0 };
    const q = p.matrixTransform(m.inverse());
    return { x: q.x, z: q.y };
  }

  limites(rets) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of rets) { x0 = Math.min(x0, r[0]); z0 = Math.min(z0, r[1]); x1 = Math.max(x1, r[2]); z1 = Math.max(z1, r[3]); }
    return Number.isFinite(x0) ? [x0, z0, x1, z1] : [0, 0, 3000, 3000];
  }

  enquadrar(rets) {
    const [x0, z0, x1, z1] = this.limites(rets || estado.projeto.planta.paredes.map((w) => w.ret));
    const m = 400;
    this.vb = { x: x0 - m, y: z0 - m, w: x1 - x0 + 2 * m, h: z1 - z0 + 2 * m };
    this.ajustarProporcao();
    this.render();
  }

  ajustarProporcao() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height || !this.vb) return;
    const alvo = r.width / r.height, atual = this.vb.w / this.vb.h;
    if (atual < alvo) { const nw = this.vb.h * alvo; this.vb.x -= (nw - this.vb.w) / 2; this.vb.w = nw; }
    else { const nh = this.vb.w / alvo; this.vb.y -= (nh - this.vb.h) / 2; this.vb.h = nh; }
  }

  wheel(e) {
    e.preventDefault();
    const p = this.pt(e);
    const f = e.deltaY > 0 ? 1.12 : 1 / 1.12;
    const vb = this.vb;
    vb.x = p.x - (p.x - vb.x) * f; vb.y = p.z - (p.z - vb.y) * f;
    vb.w *= f; vb.h *= f;
    this.render();
  }

  moduloEm(p) {
    const lista = estado.projeto.modulos.slice().reverse();
    for (const m of lista) {
      const g = pecasDoModulo(m, estado.projeto.config);
      if (!this.mostrarAereos && ehAlto(m)) continue;
      const c = cantosNaPlanta(m, g.dim);
      if (dentro(p, c)) return m;
    }
    return null;
  }

  down(e) {
    const p = this.pt(e);
    this.svg.setPointerCapture(e.pointerId);
    if (estado.armado) { this.inserir(p, e.altKey); return; }
    const m = this.moduloEm(p);
    if (m) {
      estado.sel = m.id;
      const dim = pecasDoModulo(m, estado.projeto.config).dim;
      const centro = localParaPlanta(m, dim.w / 2, dim.d / 2);
      this.arraste = { tipo: 'modulo', id: m.id, dx: centro.x - p.x, dz: centro.z - p.z, moveu: false, inicio: { x: e.clientX, y: e.clientY } };
      notificar('selecao');
    } else {
      this.arraste = { tipo: 'pan', cx: e.clientX, cy: e.clientY, vb: { ...this.vb }, moveu: false };
    }
  }

  move(e) {
    const p = this.pt(e);
    this.mouse = { ...p, alt: e.altKey };
    const a = this.arraste;
    if (!a) { if (estado.armado) this.render(); return; }
    if (a.tipo === 'pan') {
      const r = this.svg.getBoundingClientRect();
      const s = this.vb.w / r.width;
      this.vb.x = a.vb.x - (e.clientX - a.cx) * s;
      this.vb.y = a.vb.y - (e.clientY - a.cy) * s;
      a.moveu = true;
      this.render();
      return;
    }
    if (a.tipo === 'modulo') {
      if (!a.moveu && Math.hypot(e.clientX - a.inicio.x, e.clientY - a.inicio.y) < 4) return;
      if (!a.moveu) { marcarHistorico(); a.moveu = true; }
      const m = estado.projeto.modulos.find((x) => x.id === a.id);
      const alvo = { x: p.x + a.dx, z: p.z + a.dz };
      mudar(() => posicionar(m, alvo, e.altKey), { historico: false, oque: 'posicao' });
    }
  }

  up(e) {
    const a = this.arraste;
    this.arraste = null;
    if (a && a.tipo === 'pan' && !a.moveu && estado.sel) { estado.sel = null; notificar('selecao'); }
    if (a && a.tipo === 'modulo' && a.moveu) notificar('tudo');
    try { this.svg.releasePointerCapture(e.pointerId); } catch { /* ok */ }
  }

  inserir(p, alt) {
    const modelo = estado.armado;
    const m = criarModulo(modelo);
    mudar((pr) => {
      posicionar(m, p, alt, pr);
      pr.modulos.push(m);
    });
    estado.sel = m.id;
    if (!window.event?.shiftKey) estado.armado = null;
    notificar('tudo');
  }

  render() {
    const pr = estado.projeto;
    if (!pr) return;
    if (!this.vb) { this.enquadrar(); return; }
    this.ajustarProporcao();
    const { planta, config } = pr;
    const vb = this.vb;
    const px = vb.w / Math.max(1, this.el.clientWidth); // mm por pixel
    const fs = 12 * px; // fonte de 12 px
    const out = [];
    out.push(`<defs><pattern id="hach" width="${8 * px}" height="${8 * px}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${8 * px}" stroke="#c98b4e" stroke-width="${1.2 * px}" opacity=".45"/></pattern>
      <pattern id="hachEsp" width="${10 * px}" height="${10 * px}" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="${10 * px}" stroke="#888" stroke-width="${1 * px}" opacity=".5"/></pattern></defs>`);
    // grade de 100 mm
    out.push(`<rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="#fbfaf7"/>`);
    for (const amb of planta.ambientes || []) for (const r of amb.rets) out.push(`<rect x="${r[0]}" y="${r[1]}" width="${r[2] - r[0]}" height="${r[3] - r[1]}" fill="#f1e9dd"/>`);
    for (const rb of planta.rebaixos || []) for (const r of rb.rets) out.push(`<rect x="${r[0]}" y="${r[1]}" width="${r[2] - r[0]}" height="${r[3] - r[1]}" fill="url(#hach)"><title>${esc(rb.nome)}: teto a ${fmt(rb.altura)} mm</title></rect>`);
    for (const rf of planta.referencias || []) out.push(`<rect x="${rf.ret[0]}" y="${rf.ret[1]}" width="${rf.ret[2] - rf.ret[0]}" height="${rf.ret[3] - rf.ret[1]}" fill="none" stroke="#9b8f80" stroke-dasharray="${4 * px} ${3 * px}" stroke-width="${px}"><title>Referência existente: ${esc(rf.nome)}</title></rect>`);
    for (const amb of planta.ambientes || []) {
      const r = amb.rets.slice().sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
      if (r) out.push(`<text x="${(r[0] + r[2]) / 2}" y="${(r[1] + r[3]) / 2}" font-size="${fs * 1.15}" fill="#b5a896" text-anchor="middle" font-weight="600" pointer-events="none">${esc(amb.nome.toUpperCase())}</text>`);
    }
    for (const w of planta.paredes) out.push(`<rect x="${w.ret[0]}" y="${w.ret[1]}" width="${w.ret[2] - w.ret[0]}" height="${w.ret[3] - w.ret[1]}" fill="#3b352e"><title>${esc(w.nome || w.id)}</title></rect>`);
    for (const a of planta.aberturas || []) {
      const [x0, z0, x1, z1] = a.ret;
      if (a.tipo === 'passagem') continue;
      const cor = a.tipo === 'janela' ? '#9cc8e0' : '#ffffff';
      out.push(`<rect x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" fill="${cor}" stroke="#2f7d73" stroke-width="${px}"><title>${esc(a.nome || a.id)} · ${a.tipo} ${fmt(Math.max(x1 - x0, z1 - z0))} mm${a.tipo === 'janela' ? ` · peitoril ${fmt(a.peitoril)} · altura ${fmt(a.altura)}` : ''}</title></rect>`);
      out.push(`<text x="${(x0 + x1) / 2}" y="${(z0 + z1) / 2}" font-size="${fs * 0.8}" fill="#2f7d73" text-anchor="middle" dominant-baseline="central" pointer-events="none" stroke="#fff" stroke-width="${2 * px}" paint-order="stroke">${esc(a.id)}</text>`);
    }
    // módulos: baixos primeiro, depois os altos (aéreos)
    const mods = pr.modulos.slice().sort((a, b) => (ehAlto(a) ? 1 : 0) - (ehAlto(b) ? 1 : 0));
    for (const m of mods) {
      if (!this.mostrarAereos && ehAlto(m) && m.id !== estado.sel) continue;
      out.push(this.desenharModulo(m, config, px, fs, m.id === estado.sel));
    }
    const sel = pr.modulos.find((m) => m.id === estado.sel);
    if (sel) out.push(this.cotas(sel, planta, config, px, fs));
    // fantasma ao inserir
    if (estado.armado && this.mouse) {
      const m = criarModulo(estado.armado);
      m.id = '__fantasma';
      posicionar(m, this.mouse, this.mouse.alt);
      out.push(`<g opacity=".6">${this.desenharModulo(m, config, px, fs, true)}</g>`);
    }
    // escala
    const passo = escolherPasso(vb.w / 6);
    const ex = vb.x + 20 * px, ey = vb.y + vb.h - 20 * px;
    out.push(`<g><line x1="${ex}" y1="${ey}" x2="${ex + passo}" y2="${ey}" stroke="#333" stroke-width="${2 * px}"/><text x="${ex}" y="${ey - 6 * px}" font-size="${fs}" fill="#333">${fmt(passo / 10, 0)} cm</text></g>`);
    this.svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    this.svg.innerHTML = out.join('');
    this.svg.style.cursor = estado.armado ? 'crosshair' : 'default';
  }

  desenharModulo(m, config, px, fs, sel) {
    const g = pecasDoModulo(m, config);
    const c = cantosNaPlanta(m, g.dim);
    const pts = c.map((p) => `${p.x},${p.z}`).join(' ');
    const alto = ehAlto(m);
    const esp = g.espaco;
    const fill = esp ? 'url(#hachEsp)' : (g.erro ? '#f3c7c2' : (alto ? 'rgba(90,130,180,.18)' : '#dcbf9c'));
    const stroke = sel ? '#1f6feb' : (alto ? '#5a82b4' : '#7a5a37');
    const out = [`<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${(sel ? 2.5 : 1.2) * px}" ${alto ? `stroke-dasharray="${6 * px} ${4 * px}"` : ''}/>`];
    // frente
    out.push(`<line x1="${c[3].x}" y1="${c[3].z}" x2="${c[2].x}" y2="${c[2].z}" stroke="${stroke}" stroke-width="${(sel ? 4 : 3) * px}"/>`);
    // rótulo
    const centro = localParaPlanta(m, g.dim.w / 2, g.dim.d / 2);
    let ang = -(m.rot || 0);
    if (ang <= -90 || ang > 90) ang += 180;
    if (ang > 90) ang -= 360;
    const nome = m.params.rotulo || m.nome;
    const tamanho = Math.min(fs, g.dim.d / 3.2, g.dim.w / Math.max(6, nome.length) * 1.5);
    out.push(`<text x="${centro.x}" y="${centro.z}" font-size="${tamanho}" text-anchor="middle" fill="${alto ? '#2d4f7a' : '#3e2b18'}" transform="rotate(${ang} ${centro.x} ${centro.z})" pointer-events="none"><tspan x="${centro.x}" dy="-0.2em">${esc(nome)}</tspan><tspan x="${centro.x}" dy="1.15em" font-size="${tamanho * 0.85}">${fmt(g.dim.w)} × ${fmt(g.dim.d)}${alto ? ` · ${fmt(m.params.elevacao)}↑` : ''}</tspan></text>`);
    return `<g data-id="${esc(m.id)}">${out.join('')}</g>`;
  }

  cotas(m, planta, config, px, fs) {
    const g = pecasDoModulo(m, config);
    const bb = caixaNaPlanta(m, g.dim);
    const f = folgasAteParedes(planta, bb);
    const out = [];
    const cz = (bb[1] + bb[3]) / 2, cx = (bb[0] + bb[2]) / 2;
    const linha = (x1, y1, x2, y2, v) => {
      if (!Number.isFinite(v) || v > 6000) return;
      out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#1f6feb" stroke-width="${px}" marker-start="" />`);
      out.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2}" font-size="${fs * 0.9}" fill="#1f6feb" text-anchor="middle" dominant-baseline="central" stroke="#fff" stroke-width="${3 * px}" paint-order="stroke">${fmt(v)}</text>`);
    };
    linha(bb[0] - f.esquerda, cz, bb[0], cz, f.esquerda);
    linha(bb[2], cz, bb[2] + f.direita, cz, f.direita);
    linha(cx, bb[1] - f.cima, cx, bb[1], f.cima);
    linha(cx, bb[3], cx, bb[3] + f.baixo, f.baixo);
    return `<g pointer-events="none">${out.join('')}</g>`;
  }
}

export function ehAlto(m) { return Number(m.params.elevacao || 0) >= 900; }

/** Coloca o módulo com o centro no ponto, encostando na parede mais próxima. */
export function posicionar(m, alvo, livre, projeto = estado.projeto) {
  const dim = pecasDoModulo(m, projeto.config).dim;
  if (!livre) {
    const r = encostarNaParede(projeto.planta, m, dim, alvo.x, alvo.z, 350);
    if (r) {
      Object.assign(m, { x: r.x, z: r.z, rot: r.rot });
      // ajusta a posição ao longo da parede para seguir o mouse
      encaixarVizinhos(projeto, m, dim);
      return;
    }
  }
  const t = (m.rot || 0) * Math.PI / 180;
  const ox = (dim.w / 2) * Math.cos(t) + (dim.d / 2) * Math.sin(t);
  const oz = -(dim.w / 2) * Math.sin(t) + (dim.d / 2) * Math.cos(t);
  m.x = Math.round(alvo.x - ox); m.z = Math.round(alvo.z - oz);
}

function dentro(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

function escolherPasso(v) {
  for (const s of [100, 200, 500, 1000, 2000, 5000]) if (s >= v) return s;
  return 10000;
}

export { modeloPorId };
