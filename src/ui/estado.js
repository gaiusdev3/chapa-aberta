// Estado global, histórico (desfazer/refazer) e salvamento automático
// (navegador sempre; arquivo em meus-projetos/ quando aberto pelo servidor local).
import { novoProjeto, validarProjeto } from '../core/projeto.js';

const CHAVE = 'chapa-aberta:projeto';
const LIMITE = 80;

export const estado = {
  projeto: null,
  sel: null,        // id do módulo selecionado
  armado: null,     // id do modelo pronto para inserir
  modo: 'maquete',
  salvo: 'local',   // 'local' | 'salvando' | 'arquivo' | 'erro'
};

const ouvintes = [];
const desfazer = [], refazer = [];

export function aoMudar(fn) { ouvintes.push(fn); }
export function notificar(oque = 'tudo') { for (const f of ouvintes) f(oque); }

// ---------- IndexedDB para o modelo 3D do imóvel (pode ter vários MB) ----------
function idb() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open('chapa-aberta', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('glb');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
}
async function idbPut(k, v) { const db = await idb(); return new Promise((ok, f) => { const t = db.transaction('glb', 'readwrite'); t.objectStore('glb').put(v, k); t.oncomplete = ok; t.onerror = () => f(t.error); }); }
async function idbGet(k) { const db = await idb(); return new Promise((ok, f) => { const r = db.transaction('glb').objectStore('glb').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); }); }

export function carregarLocal() {
  try {
    const txt = localStorage.getItem(CHAVE);
    if (txt) {
      estado.projeto = validarProjeto(JSON.parse(txt));
      const a = estado.projeto.ambiente3d;
      if (a?.noIdb) idbGet(estado.projeto.id).then((d) => { if (d) { a.dados = d; delete a.noIdb; notificar('ambiente'); } }).catch(() => {});
      return true;
    }
  } catch (e) { console.warn('Projeto salvo inválido', e); }
  estado.projeto = novoProjeto();
  return false;
}

// ---------- servidor local ----------
export const servidor = { disponivel: false };
export async function detectarServidor() {
  try {
    const r = await fetch('__chapa-aberta', { cache: 'no-store' });
    servidor.disponivel = r.ok && (await r.text()) === 'ok';
  } catch { servidor.disponivel = false; }
  return servidor.disponivel;
}

function paraArquivo(p) {
  const c = JSON.parse(JSON.stringify(p));
  delete c.arquivo;
  return c;
}

let salvarT, arquivoT;
export function salvarLocal() {
  clearTimeout(salvarT);
  salvarT = setTimeout(() => {
    try {
      const p = estado.projeto;
      let txt;
      if (p.ambiente3d?.dados && p.ambiente3d.dados.length > 1_000_000) {
        idbPut(p.id, p.ambiente3d.dados).catch(() => {});
        const c = JSON.parse(JSON.stringify(p));
        delete c.ambiente3d.dados; c.ambiente3d.noIdb = true;
        txt = JSON.stringify(c);
      } else txt = JSON.stringify(p);
      localStorage.setItem(CHAVE, txt);
    } catch (e) { console.warn(e); }
  }, 250);
  if (estado.projeto.arquivo && servidor.disponivel) {
    clearTimeout(arquivoT);
    estado.salvo = 'salvando'; notificar('salvo');
    arquivoT = setTimeout(async () => {
      try {
        estado.projeto.revisao = (estado.projeto.revisao || 0) + 1;
        const r = await fetch(`api/salvar?arquivo=${encodeURIComponent(estado.projeto.arquivo)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(paraArquivo(estado.projeto), null, 1) });
        if (!r.ok) throw new Error(await r.text());
        estado.salvo = 'arquivo';
      } catch (e) { console.warn(e); estado.salvo = 'erro'; }
      notificar('salvo');
    }, 700);
  }
}

/** Se o arquivo do projeto mudou por fora (outro programa/aba), recarrega. */
let versaoInicial = null;
export function vigiarArquivo() {
  setInterval(async () => {
    // código do app mudou (atualização): recarrega a página quando não houver nada pendente
    if (servidor.disponivel && estado.salvo !== 'salvando') {
      try {
        const v = await (await fetch('__versao', { cache: 'no-store' })).text();
        if (versaoInicial == null) versaoInicial = v;
        else if (v !== versaoInicial) { location.reload(); return; }
      } catch { /* servidor fora */ }
    }
    const p = estado.projeto;
    if (!p.arquivo || !servidor.disponivel || estado.salvo === 'salvando' || document.hidden) return;
    try {
      const r = await fetch(p.arquivo, { cache: 'no-store' });
      if (!r.ok) return;
      const obj = await r.json();
      if ((obj.revisao || 0) > (p.revisao || 0)) {
        obj.arquivo = p.arquivo;
        const sel = estado.sel;
        estado.projeto = validarProjeto(obj);
        estado.sel = estado.projeto.modulos.some((m) => m.id === sel) ? sel : null;
        notificar('projeto');
      }
    } catch { /* tenta de novo */ }
  }, 3000);
}

export function marcarHistorico() {
  desfazer.push(JSON.stringify(estado.projeto));
  if (desfazer.length > LIMITE) desfazer.shift();
  refazer.length = 0;
}

/** Aplica uma alteração no projeto. */
export function mudar(fn, { historico = true, oque = 'tudo' } = {}) {
  if (historico) marcarHistorico();
  fn(estado.projeto);
  salvarLocal();
  notificar(oque);
}

export function trocarProjeto(p, { historico = true } = {}) {
  if (historico && estado.projeto) marcarHistorico();
  estado.projeto = validarProjeto(p);
  estado.sel = null;
  salvarLocal();
  notificar('projeto');
}

export function podeDesfazer() { return desfazer.length > 0; }
export function podeRefazer() { return refazer.length > 0; }
function restaurar(txt) {
  const arq = estado.projeto.arquivo;
  estado.projeto = validarProjeto(JSON.parse(txt));
  if (arq && !estado.projeto.arquivo) estado.projeto.arquivo = arq;
  if (estado.sel && !estado.projeto.modulos.some((m) => m.id === estado.sel)) estado.sel = null;
  salvarLocal(); notificar('projeto');
}
export function desfazerUm() { if (!desfazer.length) return; refazer.push(JSON.stringify(estado.projeto)); restaurar(desfazer.pop()); }
export function refazerUm() { if (!refazer.length) return; desfazer.push(JSON.stringify(estado.projeto)); restaurar(refazer.pop()); }

export const moduloSel = () => estado.projeto.modulos.find((m) => m.id === estado.sel) || null;
