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

createServer(async (req, res) => {
  try {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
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
}).listen(porta, '127.0.0.1', () => {
  const url = `http://localhost:${porta}/`;
  console.log(`Chapa Aberta rodando em ${url}  (Ctrl+C para parar)`);
  if (!process.argv.includes('--sem-navegador')) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  }
});
