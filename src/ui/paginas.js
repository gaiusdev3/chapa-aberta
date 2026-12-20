// Abas de página inteira: planta, lista de corte, plano de corte, orçamento, exportar, configurações.
import { estado, mudar, trocarProjeto, notificar } from './estado.js';
import { listaConsolidada, listaCSV, orcamento, resumoFitas, resumoFerragens } from '../core/lista.js';
import { planoDeCorte, pontoNaChapa } from '../core/nesting.js';
import { dxfDaChapa, gcodeDaChapa, etiquetasCSV } from '../core/cnc.js';
import { macroFreeCAD } from '../core/freecad.js';
import { plantaRetangular, plantaDeLevantamento, ehLevantamento, configPadrao, todasAsPecas, pecasDoModulo } from '../core/projeto.js';
import { esc, fmt, moeda, pct, baixar, aviso, slug, corPorTexto, num } from './util.js';

// ---------------- Planta ----------------
export function paginaImovel(el, ctx = {}) {
  const pl = estado.projeto.planta;
  const linhaRet = (r) => r.map((v) => `<td><input type="number" step="any" value="${v}"></td>`).join('');
  const a3 = estado.projeto.ambiente3d;
  const og = a3?.origemMm || pl.origemGlbMm || [0, 0];
  el.innerHTML = `
  <div class="cab-pagina"><h2>Imóvel</h2></div>
  <p>Todas as medidas em milímetros, vistas de cima: <b>X</b> cresce para a direita e <b>Z</b> para baixo. Cada parede é um retângulo [x0, z0, x1, z1]; portas, janelas e passagens são retângulos sobre a parede. Os módulos encostam nas faces das paredes.</p>
  <div class="cartoes no-print">
    <div class="cartao">
      <span>Ambiente retangular novo</span>
      <div class="campo"><label>Nome</label><input id="ambNome" type="text" value="Cozinha"></div>
      <div class="campo"><label>Largura (X)</label><input id="ambL" type="number" value="3000"></div>
      <div class="campo"><label>Profundidade (Z)</label><input id="ambP" type="number" value="2400"></div>
      <div class="campo"><label>Pé-direito</label><input id="ambH" type="number" value="2600"></div>
      <button class="btn peq" id="btAmb">Substituir a planta</button>
    </div>
    <div class="cartao" style="max-width:360px">
      <span>Importar levantamento</span>
      <p class="resumo" style="margin:6px 0">Aceita o <code>medidas.json</code> do gerador de apartamento (paredes, portas, janelas, passagens, pisos e rebaixo em cm). Mantém os módulos.</p>
      <label class="btn peq">Escolher arquivo…<input type="file" id="arqLev" accept=".json" hidden></label>
    </div>
    <div class="cartao" style="max-width:380px">
      <span>Modelo 3D do imóvel (.glb) — opcional</span>
      <p class="resumo" style="margin:6px 0">${a3 ? `Usando <b>${esc(a3.nome || a3.url || 'modelo.glb')}</b> na Maquete e no Andar. As paredes da tabela continuam valendo para encostar os móveis e conferir colisões.` : 'Sem modelo: a Maquete é gerada a partir das paredes abaixo. Se tiver um .glb do imóvel (em metros), ele aparece com pisos, louças e esquadrias.'}</p>
      <div class="campo"><label>Origem X / Z do .glb na planta (mm)</label><span><input id="ogX" type="number" value="${og[0]}" style="width:80px"> <input id="ogZ" type="number" value="${og[1]}" style="width:80px"></span></div>
      <label class="btn peq">Escolher .glb…<input type="file" id="arqGlb" accept=".glb,model/gltf-binary" hidden></label>
      ${a3 ? '<button class="btn peq perigo" id="tirarGlb">Remover modelo</button>' : ''}
      ${a3 && (ctx.itensGlb?.() || []).length ? `<p class="resumo" style="margin:10px 0 4px">Itens existentes no modelo (desmarque o que vai ser retirado na obra):</p>${ctx.itensGlb().map((n) => `<label class="chk" style="display:flex;margin:3px 0"><input type="checkbox" data-item-glb="${esc(n)}" ${(a3.ocultar || []).includes(n) ? '' : 'checked'}> ${esc(n)}</label>`).join('')}` : ''}
    </div>
    <div class="cartao">
      <span>Pé-direito geral (mm)</span>
      <input id="peDireito" type="number" value="${pl.peDireito}">
      ${pl.origem ? `<p class="resumo" style="margin-top:6px">${esc(pl.origem)}</p>` : ''}
    </div>
  </div>
  <h3>Paredes</h3>
  <div class="bloco"><table class="tabela-edit" id="tabParedes"><thead><tr><th>Id</th><th>Nome</th><th>x0</th><th>z0</th><th>x1</th><th>z1</th><th>Conferir</th><th></th></tr></thead><tbody>
  ${pl.paredes.map((w, i) => `<tr data-i="${i}"><td><input value="${esc(w.id)}" data-k="id"></td><td><input value="${esc(w.nome || '')}" data-k="nome"></td>${linhaRet(w.ret)}<td>${w.confirmar ? '📏 a confirmar' : ''}</td><td><button class="btn peq" data-del="${i}">×</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="no-print"><button class="btn peq" id="addParede">+ parede</button></div>
  <h3>Portas, janelas e passagens</h3>
  <div class="bloco"><table class="tabela-edit" id="tabAberturas"><thead><tr><th>Id</th><th>Tipo</th><th>Nome</th><th>x0</th><th>z0</th><th>x1</th><th>z1</th><th>Altura</th><th>Peitoril</th><th></th></tr></thead><tbody>
  ${(pl.aberturas || []).map((a, i) => `<tr data-i="${i}"><td><input value="${esc(a.id)}" data-k="id"></td><td><select data-k="tipo">${['porta', 'janela', 'passagem'].map((t) => `<option ${a.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></td><td><input value="${esc(a.nome || '')}" data-k="nome"></td>${linhaRet(a.ret)}<td><input type="number" value="${a.altura ?? ''}" data-k="altura"></td><td><input type="number" value="${a.peitoril ?? 0}" data-k="peitoril"></td><td><button class="btn peq" data-del="${i}">×</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="no-print"><button class="btn peq" id="addAbertura">+ abertura</button></div>
  <h3>Elétrica (tomadas, interruptores, quadro, interfone, pontos de luz)</h3>
  <p class="resumo">X/Z: ponto na face da parede (ou no teto, para luz). Altura: centro da peça, do chão. Normal: lado para onde a peça olha (1,0 = +X · -1,0 = −X · 0,1 = +Z · 0,-1 = −Z).</p>
  <div class="bloco"><table class="tabela-edit" id="tabEle"><thead><tr><th>Tipo</th><th>Nome</th><th>X</th><th>Z</th><th>Altura</th><th>Normal</th><th>Conferir</th><th></th></tr></thead><tbody>
  ${(pl.eletrica || []).map((e, i) => `<tr data-i="${i}"><td><select data-k="tipo">${['tomada', 'interruptor', 'quadro', 'interfone', 'luz'].map((t) => `<option ${e.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></td><td><input data-k="nome" value="${esc(e.nome || '')}"></td><td><input type="number" data-k="x" value="${e.x}"></td><td><input type="number" data-k="z" value="${e.z}"></td><td><input type="number" data-k="y" value="${e.y}"></td><td><input data-k="n" value="${(e.n || [0, 0]).join(',')}" style="width:60px"></td><td><input type="checkbox" data-k="confirmar" ${e.confirmar ? 'checked' : ''}></td><td><button class="btn peq" data-del="${i}">×</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="no-print"><button class="btn peq" id="addEle">+ ponto elétrico</button></div>
  <h3>Ambientes e rebaixos</h3>
  <div class="bloco"><table class="tabela-edit" id="tabAmb"><thead><tr><th>Ambiente</th><th>Retângulos do piso (x0,z0,x1,z1; …)</th><th></th></tr></thead><tbody>
  ${(pl.ambientes || []).map((a, i) => `<tr data-i="${i}"><td><input value="${esc(a.nome)}" data-k="nome"></td><td><input value="${a.rets.map((r) => r.join(',')).join('; ')}" data-k="rets"></td><td><button class="btn peq" data-del="${i}">×</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="bloco"><table class="tabela-edit" id="tabReb" style="margin-top:8px"><thead><tr><th>Rebaixo</th><th>Altura do teto (mm)</th><th>Retângulos (x0,z0,x1,z1; …)</th><th></th></tr></thead><tbody>
  ${(pl.rebaixos || []).map((a, i) => `<tr data-i="${i}"><td><input value="${esc(a.nome)}" data-k="nome"></td><td><input type="number" value="${a.altura}" data-k="altura"></td><td><input value="${a.rets.map((r) => r.join(',')).join('; ')}" data-k="rets"></td><td><button class="btn peq" data-del="${i}">×</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="no-print"><button class="btn peq" id="addAmb">+ ambiente</button> <button class="btn peq" id="addReb">+ rebaixo</button></div>`;

  const lerRets = (s) => s.split(';').map((t) => t.split(',').map((v) => num(v))).filter((r) => r.length === 4 && r.every(Number.isFinite));
  const tabela = (id, lista, aplicar) => {
    el.querySelectorAll(`#${id} tbody tr`).forEach((tr) => {
      const i = +tr.dataset.i;
      tr.querySelectorAll('input,select').forEach((inp) => inp.addEventListener('change', () => mudar((pr) => aplicar(lista(pr)[i], tr), { oque: 'planta' })));
      tr.querySelector('[data-del]')?.addEventListener('click', () => mudar((pr) => lista(pr).splice(i, 1), { oque: 'planta' }));
    });
  };
  const comRet = (o, tr) => {
    const nums = [...tr.querySelectorAll('td > input[type=number]')].slice(0, 4).map((i) => num(i.value));
    o.ret = nums;
    tr.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.type === 'number' ? num(i.value) : i.value; });
  };
  tabela('tabParedes', (pr) => pr.planta.paredes, comRet);
  tabela('tabAberturas', (pr) => (pr.planta.aberturas ||= []), comRet);
  tabela('tabAmb', (pr) => (pr.planta.ambientes ||= []), (o, tr) => { o.nome = tr.querySelector('[data-k=nome]').value; o.rets = lerRets(tr.querySelector('[data-k=rets]').value); });
  tabela('tabReb', (pr) => (pr.planta.rebaixos ||= []), (o, tr) => { o.nome = tr.querySelector('[data-k=nome]').value; o.altura = num(tr.querySelector('[data-k=altura]').value); o.rets = lerRets(tr.querySelector('[data-k=rets]').value); });
  tabela('tabEle', (pr) => (pr.planta.eletrica ||= []), (o, tr) => {
    tr.querySelectorAll('[data-k]').forEach((i) => {
      const k = i.dataset.k;
      o[k] = k === 'confirmar' ? i.checked : k === 'n' ? i.value.split(',').map((v) => num(v)) : i.type === 'number' ? num(i.value) : i.value;
    });
  });
  el.querySelector('#addEle').onclick = () => mudar((pr) => (pr.planta.eletrica ||= []).push({ tipo: 'tomada', nome: 'Tomada', x: 0, z: 0, y: 300, n: [0, 1], confirmar: true }), { oque: 'planta' });
  el.querySelector('#addParede').onclick = () => mudar((pr) => pr.planta.paredes.push({ id: `W${pr.planta.paredes.length + 1}`, nome: 'Parede', ret: [0, 0, 1000, 150] }), { oque: 'planta' });
  el.querySelector('#addAbertura').onclick = () => mudar((pr) => (pr.planta.aberturas ||= []).push({ id: `A${(pr.planta.aberturas || []).length + 1}`, tipo: 'janela', nome: 'Janela', ret: [0, 0, 1000, 150], altura: 1100, peitoril: 1100 }), { oque: 'planta' });
  el.querySelector('#addAmb').onclick = () => mudar((pr) => (pr.planta.ambientes ||= []).push({ nome: 'Ambiente', rets: [[0, 0, 1000, 1000]] }), { oque: 'planta' });
  el.querySelector('#addReb').onclick = () => mudar((pr) => (pr.planta.rebaixos ||= []).push({ nome: 'Rebaixo', altura: 2400, rets: [[0, 0, 1000, 400]] }), { oque: 'planta' });
  el.querySelector('#peDireito').onchange = (e) => mudar((pr) => { pr.planta.peDireito = num(e.target.value, 2600); }, { oque: 'planta' });
  el.querySelector('#btAmb').onclick = () => {
    if (estado.projeto.modulos.length && !confirm('Substituir a planta? Os módulos continuam no projeto, mas talvez fiquem fora das paredes novas.')) return;
    const nome = el.querySelector('#ambNome').value || 'Ambiente';
    mudar((pr) => { pr.planta = plantaRetangular(nome, num(el.querySelector('#ambL').value, 3000), num(el.querySelector('#ambP').value, 2400), num(el.querySelector('#ambH').value, 2600)); }, { oque: 'planta' });
    notificar('enquadrar');
  };
  const og2 = () => [num(el.querySelector('#ogX').value), num(el.querySelector('#ogZ').value)];
  el.querySelector('#ogX').onchange = el.querySelector('#ogZ').onchange = () => mudar((pr) => { if (pr.ambiente3d) pr.ambiente3d.origemMm = og2(); else pr.planta.origemGlbMm = og2(); }, { oque: 'ambiente' });
  el.querySelectorAll('[data-item-glb]').forEach((c) => c.addEventListener('change', () => mudar((pr) => {
    const o = new Set(pr.ambiente3d.ocultar || []);
    if (c.checked) o.delete(c.dataset.itemGlb); else o.add(c.dataset.itemGlb);
    pr.ambiente3d.ocultar = [...o];
  }, { oque: 'modulos' })));
  el.querySelector('#tirarGlb')?.addEventListener('click', () => mudar((pr) => { delete pr.ambiente3d; }, { oque: 'ambiente' }));
  el.querySelector('#arqGlb').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const buf = new Uint8Array(await f.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    mudar((pr) => { pr.ambiente3d = { nome: f.name, dados: btoa(bin), origemMm: og2() }; }, { oque: 'ambiente' });
    aviso('Modelo 3D do imóvel carregado.');
  };
  el.querySelector('#arqLev').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!ehLevantamento(obj)) throw new Error('Esse arquivo não tem "paredes[].retangulo_cm".');
      mudar((pr) => { pr.planta = plantaDeLevantamento(obj); }, { oque: 'planta' });
      notificar('enquadrar');
      aviso('Levantamento importado.');
    } catch (err) { alert(`Não consegui importar: ${err.message}`); }
    e.target.value = '';
  };
}

// ---------------- Lista de corte ----------------
let porModulo = false;
export function paginaPecas(el) {
  const pr = estado.projeto;
  const lista = listaConsolidada(pr);
  if (!lista.length) { el.innerHTML = '<div class="vazio">Nenhuma peça ainda. Insira módulos na aba Projeto.</div>'; return; }
  const fit = (p) => ['c1', 'c2', 'l1', 'l2'].filter((k) => p.fitas[k]).map((k) => k.toUpperCase()).join(' ') || '–';
  const linhas = [];
  if (porModulo) {
    for (const m of pr.modulos) {
      const ps = todasAsPecas({ ...pr, modulos: [m] });
      if (!ps.length) continue;
      linhas.push(`<tr class="grupo"><td colspan="8">${esc(m.nome)}</td></tr>`);
      for (const p of ps) linhas.push(`<tr><td class="n">1</td><td>${esc(p.nome)}</td><td class="n">${fmt(p.comprimento)}</td><td class="n">${fmt(p.largura)}</td><td class="n">${p.espessura}</td><td>${esc(pr.config.chapas[p.material]?.nome)}</td><td>${fit(p)}</td><td class="n">${p.furos.length || ''}</td></tr>`);
    }
  } else {
    let mat = null, area = 0;
    const fecha = () => { if (mat) linhas.push(`<tr><td></td><td colspan="7" class="resumo">Área líquida: ${fmt(area / 1e6, 2)} m²</td></tr>`); };
    for (const p of lista) {
      if (p.material !== mat) { fecha(); mat = p.material; area = 0; linhas.push(`<tr class="grupo"><td colspan="8">${esc(pr.config.chapas[mat]?.nome || mat)}</td></tr>`); }
      area += p.comprimento * p.largura * p.qtd;
      linhas.push(`<tr><td class="n">${p.qtd}</td><td>${esc(p.nome)}${p.obs ? `<br><small class="resumo">${esc(p.obs)}</small>` : ''}</td><td class="n">${fmt(p.comprimento)}</td><td class="n">${fmt(p.largura)}</td><td class="n">${p.espessura}</td><td>${esc(p.modulos.join(', '))}</td><td>${fit(p)}</td><td class="n">${p.furos.length || ''}</td></tr>`);
    }
    fecha();
  }
  const fitas = resumoFitas(pr);
  el.innerHTML = `
  <div class="no-print" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
    <h2 style="margin-right:auto;font-size:24px;letter-spacing:-.6px">Lista de corte</h2>
    <label class="chk"><input type="checkbox" id="porModulo" ${porModulo ? 'checked' : ''}> separar por módulo</label>
    <button class="btn peq" id="csv">Baixar CSV</button><button class="btn peq" onclick="window.print()">Imprimir</button>
  </div>
  <p class="resumo">Comprimento = sentido do veio. Fitas: C1/C2 = bordas do comprimento, L1/L2 = bordas da largura. “Furos” conta a furação de face exportada para a CNC.</p>
  <div class="bloco"><table><thead><tr><th class="n">Qtd</th><th>Peça</th><th class="n">Comp.</th><th class="n">Larg.</th><th class="n">Esp.</th><th>${porModulo ? 'Material' : 'Módulos'}</th><th>Fitas</th><th class="n">Furos</th></tr></thead><tbody>${linhas.join('')}</tbody></table></div>
  <h3>Fita de borda</h3>
  <div class="bloco"><table><thead><tr><th>Fita</th><th class="n">Líquido (m)</th><th class="n">Comprar (m, +${fmt(pr.config.sobraFita * 100)}%)</th></tr></thead><tbody>${fitas.map((f) => `<tr><td>${esc(f.nome)}</td><td class="n">${fmt(f.metrosLiquidos)}</td><td class="n">${f.metros}</td></tr>`).join('')}</tbody></table></div>`;
  el.querySelector('#porModulo').onchange = (e) => { porModulo = e.target.checked; paginaPecas(el); };
  el.querySelector('#csv').onclick = () => baixar(`${slug(pr.nome)}-lista-de-corte.csv`, listaCSV(pr), 'text/csv;charset=utf-8');
}

// ---------------- Plano de corte ----------------
export function svgChapa(g, idx, pr) {
  const ch = g.chapas[idx];
  const { comprimento: W, largura: H } = g.chapa;
  const o = [`<svg viewBox="-20 -20 ${W + 40} ${H + 40}" xmlns="http://www.w3.org/2000/svg">`];
  o.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#f3efe8" stroke="#8a7d6b" stroke-width="3"/>`);
  for (const s of ch.sobras) o.push(`<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="none" stroke="#b8ac9a" stroke-width="2" stroke-dasharray="14 10"><title>Sobra ${fmt(s.w)} × ${fmt(s.h)}</title></rect>`);
  for (const c of ch.pecas) {
    const p = g.pecas[c.ref];
    o.push(`<g><rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" fill="${corPorTexto(p.modulo)}" stroke="#5b4a36" stroke-width="2"><title>${esc(p.nome)} · ${esc(p.moduloNome)} · ${fmt(p.comprimento)} × ${fmt(p.largura)}</title></rect>`);
    // fitas de borda
    const ed = c.rot
      ? { c1: [c.x + c.w, c.y, c.x + c.w, c.y + c.h], c2: [c.x, c.y, c.x, c.y + c.h], l1: [c.x, c.y, c.x + c.w, c.y], l2: [c.x, c.y + c.h, c.x + c.w, c.y + c.h] }
      : { c1: [c.x, c.y, c.x + c.w, c.y], c2: [c.x, c.y + c.h, c.x + c.w, c.y + c.h], l1: [c.x, c.y, c.x, c.y + c.h], l2: [c.x + c.w, c.y, c.x + c.w, c.y + c.h] };
    for (const k of ['c1', 'c2', 'l1', 'l2']) if (p.fitas[k]) { const [a, b, cc, d] = ed[k]; o.push(`<line x1="${a}" y1="${b}" x2="${cc}" y2="${d}" stroke="#c0392b" stroke-width="9" stroke-opacity=".75"/>`); }
    for (const f of p.furos) { const q = pontoNaChapa(c, p, f.x, f.y); o.push(`<circle cx="${q.x}" cy="${q.y}" r="${Math.max(f.diam / 2, 4)}" fill="#fff" stroke="#333" stroke-width="1.5"/>`); }
    const fs = Math.max(18, Math.min(46, Math.min(c.w, c.h) / 4.2, c.w / Math.max(8, p.nome.length) * 1.7));
    const vert = c.h > c.w * 1.6 && c.w < 220;
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    o.push(`<text x="${cx}" y="${cy}" font-size="${fs}" text-anchor="middle" fill="#2a241d" ${vert ? `transform="rotate(-90 ${cx} ${cy})"` : ''}><tspan x="${cx}" dy="-0.15em">${esc(p.nome)}</tspan><tspan x="${cx}" dy="1.1em" font-weight="600">${fmt(p.comprimento)} × ${fmt(p.largura)}</tspan></text></g>`);
  }
  o.push('</svg>');
  return o.join('');
}

export function paginaCorte(el) {
  const pr = estado.projeto;
  if (!pr.modulos.length) { el.innerHTML = '<div class="vazio">Nenhuma peça ainda. Insira módulos na aba Projeto.</div>'; return; }
  const plano = planoDeCorte(pr);
  estado.ultimoPlano = plano;
  const grandes = plano.grupos.flatMap((g) => g.grandes.map((p) => `${p.nome} (${p.moduloNome}) ${fmt(p.comprimento)} × ${fmt(p.largura)} em ${g.chapa.nome}`));
  const c = pr.config.corte;
  const h = [`<div class="no-print" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
    <h2 style="margin-right:auto;font-size:24px;letter-spacing:-.6px">Plano de corte</h2>
    <label>Serra <input type="number" id="serra" value="${c.serra}" style="width:60px"> mm</label>
    <label>Refilo <input type="number" id="refilo" value="${c.refilo}" style="width:60px"> mm</label>
    <label class="chk"><input type="checkbox" id="girar" ${c.girarSemVeio !== false ? 'checked' : ''}> girar peças sem veio</label>
    <button class="btn peq" id="dxfTodos">Baixar DXF de todas</button><button class="btn peq" onclick="window.print()">Imprimir</button>
  </div>
  <div class="cartoes">
    <div class="cartao"><b>${plano.totalChapas}</b><span>chapas no total</span></div>
    ${plano.grupos.map((g) => `<div class="cartao"><b>${g.chapas.length} × ${esc(g.chapa.nome)}</b><span>aproveitamento ${pct(g.aproveitamento)} · ${fmt(g.chapa.comprimento)} × ${fmt(g.chapa.largura)}${g.chapa.veio ? ' · com veio' : ''}</span></div>`).join('')}
  </div>
  <div class="legenda"><span><i style="background:#c0392b"></i>fita de borda</span><span><i style="background:#fff;border:1px solid #333;border-radius:50%"></i>furo de face (face A para cima)</span><span><i style="border:1px dashed #b8ac9a"></i>sobra ≥ 100 mm</span><span>Cores = módulo de origem</span></div>`];
  if (grandes.length) h.push(`<div class="alerta">⛔ Peças maiores que a chapa (não entram no plano): ${grandes.map(esc).join('; ')}</div>`);
  plano.grupos.forEach((g, gi) => g.chapas.forEach((ch, i) => {
    h.push(`<div class="chapa"><header><b>${esc(g.chapa.nome)} · chapa ${i + 1}/${g.chapas.length}</b><span class="resumo">${ch.pecas.length} peças · aproveitamento ${pct(ch.aproveitamento)}</span>
      <span class="no-print"><button class="btn peq" data-dxf="${gi}:${i}">DXF</button> <button class="btn peq" data-gcode="${gi}:${i}" title="Experimental: simule antes de usar">G-code</button></span></header>${svgChapa(g, i, pr)}</div>`);
  }));
  el.innerHTML = h.join('');
  const atual = (fn) => mudar((p) => fn(p.config.corte), { oque: 'config' });
  el.querySelector('#serra').onchange = (e) => atual((cc) => { cc.serra = num(e.target.value, 4); });
  el.querySelector('#refilo').onchange = (e) => atual((cc) => { cc.refilo = num(e.target.value, 10); });
  el.querySelector('#girar').onchange = (e) => atual((cc) => { cc.girarSemVeio = e.target.checked; });
  const nomeArq = (g, i, ext) => `${slug(pr.nome)}-${g.material}-chapa${String(i + 1).padStart(2, '0')}.${ext}`;
  el.querySelectorAll('[data-dxf]').forEach((b) => b.onclick = () => { const [gi, i] = b.dataset.dxf.split(':').map(Number); const g = plano.grupos[gi]; baixar(nomeArq(g, i, 'dxf'), dxfDaChapa(g, i), 'application/dxf'); });
  el.querySelectorAll('[data-gcode]').forEach((b) => b.onclick = () => { const [gi, i] = b.dataset.gcode.split(':').map(Number); const g = plano.grupos[gi]; baixar(nomeArq(g, i, 'nc'), gcodeDaChapa(g, i, pr.config.cnc)); });
  el.querySelector('#dxfTodos').onclick = () => baixarTodosDXF(pr, plano);
}

export function baixarTodosDXF(pr, plano = planoDeCorte(pr)) {
  let n = 0;
  plano.grupos.forEach((g) => g.chapas.forEach((_, i) => {
    setTimeout(() => baixar(`${slug(pr.nome)}-${g.material}-chapa${String(i + 1).padStart(2, '0')}.dxf`, dxfDaChapa(g, i), 'application/dxf'), n++ * 350);
  }));
  aviso(`${n} arquivos DXF sendo baixados…`);
}

// ---------------- Orçamento ----------------
export function paginaOrcamento(el) {
  const pr = estado.projeto;
  if (!pr.modulos.length) { el.innerHTML = '<div class="vazio">Nenhum módulo ainda.</div>'; return; }
  const plano = planoDeCorte(pr);
  const o = orcamento(pr, plano);
  const tab = (titulo, cab, linhas, total) => `<h3>${titulo}</h3><div class="bloco"><table><thead><tr>${cab.map((c, i) => `<th class="${i ? 'n' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}<tr class="grupo"><td colspan="${cab.length - 1}">Subtotal</td><td class="n">${moeda(total)}</td></tr></tbody></table></div>`;
  el.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><h2 style="margin-right:auto;font-size:24px;letter-spacing:-.6px">Ferragens e orçamento de material</h2><button class="btn peq no-print" onclick="window.print()">Imprimir</button></div>
  <p class="resumo">Preços de referência: edite em <b>Configurações</b> com os valores da sua loja. Não inclui tampos de pedra, cubas, espelhos, mão de obra nem frete.</p>
  <div class="cartoes"><div class="cartao"><b>${moeda(o.totais.geral)}</b><span>total de material</span></div><div class="cartao"><b>${moeda(o.totais.chapas)}</b><span>chapas</span></div><div class="cartao"><b>${moeda(o.totais.fitas)}</b><span>fitas</span></div><div class="cartao"><b>${moeda(o.totais.ferragens)}</b><span>ferragens</span></div></div>
  ${tab('Chapas', ['Material', 'Qtd', 'Aproveitamento', 'Preço', 'Total'], o.chapas.map((c) => `<tr><td>${esc(c.nome)}</td><td class="n">${c.qtd}</td><td class="n">${pct(c.aproveitamento)}</td><td class="n">${moeda(c.preco)}</td><td class="n">${moeda(c.total)}</td></tr>`), o.totais.chapas)}
  ${tab('Fitas de borda', ['Fita', 'Metros', 'Preço/m', 'Total'], o.fitas.map((f) => `<tr><td>${esc(f.nome)}</td><td class="n">${f.metros}</td><td class="n">${moeda(f.preco)}</td><td class="n">${moeda(f.total)}</td></tr>`), o.totais.fitas)}
  ${tab('Ferragens', ['Item', 'Qtd', 'Un.', 'Preço', 'Total'], o.ferragens.map((f) => `<tr><td>${esc(f.nome)}</td><td class="n">${fmt(f.qtd)}</td><td class="n">${f.un}</td><td class="n">${moeda(f.preco)}</td><td class="n">${moeda(f.total)}</td></tr>`), o.totais.ferragens)}
  ${extrasHtml(pr)}`;
}

function extrasHtml(pr) {
  const out = [];
  const notas = new Set();
  for (const m of pr.modulos) {
    const p = m.params;
    const g = pecasDoModulo(m, pr.config);
    if (g.tampo) { for (const x of g.extras) notas.add(x); continue; }
    if (p.observacao) notas.add(`${m.nome}: ${p.observacao}`);
    if (p.tipo === 'caixa' && p.topo === 'travessas' && !p.suspenso && !pr.modulos.some((x) => x.params.tipo === 'tampo')) notas.add('Balcões com travessas: tampo/bancada de pedra a medir no local depois da montagem.');
  }
  for (const n of notas) out.push(`<li>${esc(n)}</li>`);
  return out.length ? `<h3>Itens fora da lista</h3><ul class="resumo">${out.join('')}</ul>` : '';
}

// ---------------- Exportar ----------------
export function paginaExportar(el, ctx) {
  const pr = estado.projeto;
  const cards = [
    ['projeto', 'Projeto (.json)', 'Arquivo completo para abrir de novo aqui ou compartilhar. Também é salvo sozinho no navegador.'],
    ['csv', 'Lista de corte (.csv)', 'Planilha com material, quantidade, medidas e fitas (C1 C2 L1 L2), no formato que as lojas de corte usam. Abre no Excel.'],
    ['etiquetas', 'Etiquetas (.csv)', 'Uma linha por peça com chapa, posição e fitas: serve para imprimir etiquetas e conferir a montagem.'],
    ['dxf', 'DXF por chapa', 'Contornos (camada CORTE_P15…), furos por camada FURO_D35_P13 etc. e etiquetas. Importe no seu CAM (Aspire, Fusion, ArtCAM, Promob Cut…). Face A para cima.'],
    ['gcode', 'G-code por chapa (experimental)', 'Furação e contorno externo com fresa de topo, Z0 na face da chapa. Sem tabs. SIMULE antes de cortar e ajuste em Configurações → CNC.'],
    ['freecad', 'Macro do FreeCAD (.FCMacro)', 'Recria as peças como Part::Box agrupadas por módulo. Abra no FreeCAD com a bancada Woodworking para vistas, furação e cotas.'],
    ['png', 'Imagem 3D (.png)', 'Captura da vista 3D atual para mandar ao cliente ou ao marceneiro.'],
  ];
  el.innerHTML = `<div class="cab-pagina"><h2>Exportar</h2></div><div class="grade-exportar">${cards.map(([id, t, d]) => `<div class="cartao"><b style="font-size:15px">${t}</b><p>${d}</p><button class="btn escuro" data-exp="${id}">Baixar</button></div>`).join('')}</div>`;
  const nome = slug(pr.nome);
  el.querySelectorAll('[data-exp]').forEach((b) => b.onclick = () => {
    const t = b.dataset.exp;
    if (t === 'projeto') baixar(`${nome}.chapa-aberta.json`, JSON.stringify(pr, null, 1), 'application/json');
    if (t === 'csv') baixar(`${nome}-lista-de-corte.csv`, listaCSV(pr), 'text/csv;charset=utf-8');
    if (t === 'etiquetas') baixar(`${nome}-etiquetas.csv`, etiquetasCSV(planoDeCorte(pr)), 'text/csv;charset=utf-8');
    if (t === 'dxf') baixarTodosDXF(pr);
    if (t === 'gcode') {
      const plano = planoDeCorte(pr); let n = 0;
      plano.grupos.forEach((g) => g.chapas.forEach((_, i) => setTimeout(() => baixar(`${nome}-${g.material}-chapa${String(i + 1).padStart(2, '0')}.nc`, gcodeDaChapa(g, i, pr.config.cnc)), n++ * 350)));
    }
    if (t === 'freecad') baixar(`${nome}.FCMacro`, macroFreeCAD(pr));
    if (t === 'png') {
      const url = ctx.png();
      if (!url) { aviso('Abra a vista 3D uma vez antes de exportar a imagem.'); return; }
      fetch(url).then((r) => r.blob()).then((bl) => baixar(`${nome}-3d.png`, bl));
    }
  });
}

// ---------------- Configurações ----------------
export function paginaConfig(el) {
  const pr = estado.projeto, c = pr.config;
  const chapas = Object.values(c.chapas);
  const optMat = (v) => chapas.map((x) => `<option value="${x.id}" ${x.id === v ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  const P = c.padroes;
  const n = (cam, v, step = 'any') => `<input type="number" step="${step}" data-cfg="${cam}" value="${v}">`;
  el.innerHTML = `<div class="cab-pagina"><h2>Configurações</h2></div>
  <p class="resumo">Valem só para este projeto e vão junto no arquivo .json.</p>
  <div class="cartoes">
    <div class="cartao"><span>Materiais padrão</span>
      <div class="campo"><label>Caixa</label><select data-cfg="materiaisPadrao.caixa">${optMat(c.materiaisPadrao.caixa)}</select></div>
      <div class="campo"><label>Frentes</label><select data-cfg="materiaisPadrao.frente">${optMat(c.materiaisPadrao.frente)}</select></div>
      <div class="campo"><label>Fundo</label><select data-cfg="materiaisPadrao.fundo">${optMat(c.materiaisPadrao.fundo)}</select></div>
      <div class="campo"><label>Junção</label><select data-cfg="juncao"><option value="minifix" ${c.juncao === 'minifix' ? 'selected' : ''}>Minifix + cavilha (com furação)</option><option value="parafuso" ${c.juncao === 'parafuso' ? 'selected' : ''}>Parafuso direto</option></select></div>
      <div class="campo"><label>Puxador padrão</label><select data-cfg="padroes.puxador.tipo">${[['perfil', 'Perfil'], ['barra', 'Barra 128 mm'], ['botao', 'Botão'], ['cava', 'Cava'], ['nenhum', 'Nenhum']].map(([v, t]) => `<option value="${v}" ${P.puxador.tipo === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    </div>
    <div class="cartao"><span>Folgas e construção (mm)</span>
      <div class="campo"><label>Folga externa das frentes</label>${n('padroes.folgaExterna', P.folgaExterna)}</div>
      <div class="campo"><label>Folga entre frentes</label>${n('padroes.folgaEntreFrentes', P.folgaEntreFrentes)}</div>
      <div class="campo"><label>Recuo das prateleiras</label>${n('padroes.recuoPrateleira', P.recuoPrateleira)}</div>
      <div class="campo"><label>Corrediça (por lado)</label>${n('padroes.folgaCorredica', P.folgaCorredica)}</div>
      <div class="campo"><label>Largura das travessas</label>${n('padroes.alturaTravessa', P.alturaTravessa)}</div>
      <div class="campo"><label>Caneco: distância da borda</label>${n('padroes.dobradica.distBorda', P.dobradica.distBorda)}</div>
      <div class="campo"><label>Tambor minifix: dist. da ponta</label>${n('padroes.minifix.tamborDistPonta', P.minifix.tamborDistPonta)}</div>
    </div>
    <div class="cartao"><span>Corte e CNC</span>
      <div class="campo"><label>Espessura da serra</label>${n('corte.serra', c.corte.serra)}</div>
      <div class="campo"><label>Refilo da chapa</label>${n('corte.refilo', c.corte.refilo)}</div>
      <div class="campo"><label>Fresa (Ø mm)</label>${n('cnc.ferramenta', c.cnc.ferramenta)}</div>
      <div class="campo"><label>Passo vertical (mm)</label>${n('cnc.passo', c.cnc.passo)}</div>
      <div class="campo"><label>Avanço (mm/min)</label>${n('cnc.avanco', c.cnc.avanco)}</div>
      <div class="campo"><label>Mergulho (mm/min)</label>${n('cnc.mergulho', c.cnc.mergulho)}</div>
      <div class="campo"><label>Rotação (RPM)</label>${n('cnc.rpm', c.cnc.rpm)}</div>
      <div class="campo"><label>Passar da chapa (mm)</label>${n('cnc.profExtra', c.cnc.profExtra)}</div>
      <div class="campo"><label>Sobra de fita (fração)</label>${n('sobraFita', c.sobraFita)}</div>
    </div>
  </div>
  <h3>Chapas</h3>
  <div class="bloco"><table class="tabela-edit" id="tabChapas"><thead><tr><th>Id</th><th>Nome</th><th>Esp.</th><th>Comp.</th><th>Larg.</th><th>Veio</th><th>Preço (R$)</th><th>Cor</th><th>Fita</th></tr></thead><tbody>
  ${chapas.map((x) => `<tr data-id="${esc(x.id)}"><td>${esc(x.id)}</td><td><input data-k="nome" value="${esc(x.nome)}"></td><td><input type="number" data-k="espessura" value="${x.espessura}"></td><td><input type="number" data-k="comprimento" value="${x.comprimento}"></td><td><input type="number" data-k="largura" value="${x.largura}"></td><td><input type="checkbox" data-k="veio" ${x.veio ? 'checked' : ''}></td><td><input type="number" step="0.01" data-k="preco" value="${x.preco}"></td><td><input type="color" data-k="cor" value="${x.cor}"></td><td><select data-k="fita"><option value="">(sem fita)</option>${Object.values(c.fitas).map((f) => `<option value="${f.id}" ${x.fita === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></td></tr>`).join('')}
  </tbody></table></div>
  <div class="no-print"><button class="btn peq" id="addChapa">+ chapa</button></div>
  <h3>Fitas de borda</h3>
  <div class="bloco"><table class="tabela-edit" id="tabFitas"><thead><tr><th>Id</th><th>Nome</th><th>Preço/m (R$)</th></tr></thead><tbody>
  ${Object.values(c.fitas).map((f) => `<tr data-id="${esc(f.id)}"><td>${esc(f.id)}</td><td><input data-k="nome" value="${esc(f.nome)}"></td><td><input type="number" step="0.01" data-k="preco" value="${f.preco}"></td></tr>`).join('')}
  </tbody></table></div>
  <h3>Ferragens</h3>
  <div class="bloco"><table class="tabela-edit" id="tabFerr"><thead><tr><th>Id</th><th>Nome</th><th>Un.</th><th>Preço (R$)</th></tr></thead><tbody>
  ${Object.entries(c.ferragens).map(([id, f]) => `<tr data-id="${esc(id)}"><td>${esc(id)}</td><td><input data-k="nome" value="${esc(f.nome)}"></td><td>${esc(f.un)}</td><td><input type="number" step="0.01" data-k="preco" value="${f.preco}"></td></tr>`).join('')}
  </tbody></table></div>
  <div class="no-print" style="margin-top:12px"><button class="btn peq perigo" id="resetCfg">Voltar tudo ao padrão</button></div>`;

  el.querySelectorAll('[data-cfg]').forEach((inp) => inp.addEventListener('change', () => {
    const v = inp.type === 'number' ? num(inp.value) : inp.value;
    mudar((p) => { const ps = inp.dataset.cfg.split('.'); let o = p.config; for (let i = 0; i < ps.length - 1; i++) o = o[ps[i]]; o[ps[ps.length - 1]] = v; }, { oque: 'config' });
  }));
  const tab = (id, alvo) => el.querySelectorAll(`#${id} tbody tr`).forEach((tr) => tr.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('change', () => {
    const k = inp.dataset.k;
    const v = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' ? num(inp.value) : inp.value);
    mudar((p) => { alvo(p)[tr.dataset.id][k] = v === '' && k === 'fita' ? null : v; }, { oque: 'config' });
  })));
  tab('tabChapas', (p) => p.config.chapas);
  tab('tabFitas', (p) => p.config.fitas);
  tab('tabFerr', (p) => p.config.ferragens);
  el.querySelector('#addChapa').onclick = () => {
    const id = prompt('Identificador da nova chapa (ex.: mdf18-cinza):');
    if (!id || estado.projeto.config.chapas[id]) return;
    mudar((p) => { p.config.chapas[id] = { id, nome: id, espessura: 15, comprimento: 2750, largura: 1850, veio: false, preco: 300, cor: '#cccccc', fita: 'fita-branca-22' }; }, { oque: 'config' });
  };
  el.querySelector('#resetCfg').onclick = () => { if (confirm('Voltar preços, chapas e folgas ao padrão?')) mudar((p) => { p.config = configPadrao(); }, { oque: 'config' }); };
}

export { trocarProjeto, resumoFerragens };
