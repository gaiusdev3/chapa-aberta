// Estado global, histórico (desfazer/refazer) e salvamento automático.
import { novoProjeto, validarProjeto } from '../core/projeto.js';

const CHAVE = 'chapa-aberta:projeto';
const LIMITE = 80;

export const estado = {
  projeto: null,
  sel: null,        // id do módulo selecionado
  armado: null,     // id do modelo pronto para inserir
  aba: 'projeto',
};

const ouvintes = [];
const desfazer = [], refazer = [];

export function aoMudar(fn) { ouvintes.push(fn); }
export function notificar(oque = 'tudo') { for (const f of ouvintes) f(oque); }

export function carregarLocal() {
  try {
    const txt = localStorage.getItem(CHAVE);
    if (txt) { estado.projeto = validarProjeto(JSON.parse(txt)); return true; }
  } catch (e) { console.warn('Projeto salvo inválido', e); }
  estado.projeto = novoProjeto();
  return false;
}

let salvarT;
export function salvarLocal() {
  clearTimeout(salvarT);
  salvarT = setTimeout(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado.projeto)); } catch (e) { console.warn(e); }
  }, 250);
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

export function trocarProjeto(p) {
  marcarHistorico();
  estado.projeto = validarProjeto(p);
  estado.sel = null;
  salvarLocal();
  notificar('projeto');
}

export function podeDesfazer() { return desfazer.length > 0; }
export function podeRefazer() { return refazer.length > 0; }
export function desfazerUm() {
  if (!desfazer.length) return;
  refazer.push(JSON.stringify(estado.projeto));
  estado.projeto = validarProjeto(JSON.parse(desfazer.pop()));
  if (estado.sel && !estado.projeto.modulos.some((m) => m.id === estado.sel)) estado.sel = null;
  salvarLocal(); notificar('projeto');
}
export function refazerUm() {
  if (!refazer.length) return;
  desfazer.push(JSON.stringify(estado.projeto));
  estado.projeto = validarProjeto(JSON.parse(refazer.pop()));
  salvarLocal(); notificar('projeto');
}

export const moduloSel = () => estado.projeto.modulos.find((m) => m.id === estado.sel) || null;
