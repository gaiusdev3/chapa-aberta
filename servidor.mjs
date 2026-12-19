// Servidor local mínimo (sem dependências): node servidor.mjs [porta]
// Abre http://localhost:5178 no navegador. Os módulos ES do app não funcionam via file://.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const raiz = resolve(fileURLToPath(new URL('.', import.meta.url)));
const porta = Number(process.argv[2] || process.env.PORT || 5178);
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8' };

function abrirNavegador(url) {
  if (process.argv.includes('--sem-navegador')) return;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd);
}

const servidor = createServer(async (req, res) => {
  try {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (caminho === '/__chapa-aberta') { res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); return; }
    if (caminho.endsWith('/')) caminho += 'index.html';
    const arq = normalize(join(raiz, caminho));
    if (!arq.startsWith(raiz)) { res.writeHead(403).end(); return; }
    const s = await stat(arq);
    if (!s.isFile()) throw new Error('não é arquivo');
    res.writeHead(200, { 'Content-Type': tipos[extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(arq));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Não encontrado');
  }
});

let tentativa = porta;
servidor.on('error', async (err) => {
  if (err.code !== 'EADDRINUSE') { console.error('Erro ao iniciar:', err.message); process.exit(1); }
  // A porta está ocupada: se já for o Chapa Aberta, só abre o navegador.
  try {
    const r = await fetch(`http://127.0.0.1:${tentativa}/__chapa-aberta`);
    if (r.ok && (await r.text()) === 'ok') {
      const url = `http://localhost:${tentativa}/`;
      console.log(`O Chapa Aberta já está rodando em ${url} — abrindo o navegador.`);
      abrirNavegador(url);
      setTimeout(() => process.exit(0), 1500);
      return;
    }
  } catch { /* outro programa na porta */ }
  if (tentativa - porta >= 20) { console.error('Nenhuma porta livre entre', porta, 'e', tentativa); process.exit(1); }
  tentativa++;
  servidor.listen(tentativa, '127.0.0.1');
});
servidor.on('listening', () => {
  const url = `http://localhost:${tentativa}/`;
  console.log(`Chapa Aberta rodando em ${url}`);
  console.log('Deixe esta janela aberta enquanto usa o app. Feche-a (ou Ctrl+C) para parar.');
  abrirNavegador(url);
});
servidor.listen(tentativa, '127.0.0.1');
