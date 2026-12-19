// Servidor local mínimo (sem dependências): node servidor.mjs [porta]
// Abre http://localhost:5178 no navegador. Os módulos ES do app não funcionam via file://.
import { createServer } from 'node:http';
import { readFile, stat, writeFile, rename, mkdir, readdir } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const raiz = resolve(fileURLToPath(new URL('.', import.meta.url)));
const args = process.argv.slice(2);
const iAbrir = args.indexOf('--abrir');
const abrir = iAbrir >= 0 ? args[iAbrir + 1] : null;
const porta = Number(args.find((a, i) => /^\d+$/.test(a) && args[i - 1] !== '--abrir') || process.env.PORT || 5178);
const caminhoInicial = (p) => `http://localhost:${p}/${abrir ? `?abrir=${encodeURIComponent(abrir.replace(/\\/g, '/'))}` : ''}#maquete`;
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8' };

// Grava projetos só dentro de meus-projetos/ e só arquivos .json (a origem é sempre localhost).
async function salvar(req, res, binario = false) {
  const rel = new URL(req.url, 'http://x').searchParams.get('arquivo') || '';
  const dest = normalize(join(raiz, rel));
  const pasta = join(raiz, 'meus-projetos');
  const ext = binario ? '.glb' : '.json';
  if (!dest.startsWith(pasta) || !dest.toLowerCase().endsWith(ext)) { res.writeHead(403).end(`Só é permitido salvar ${ext} em meus-projetos/`); return; }
  const host = req.headers.host || '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) { res.writeHead(403).end('host'); return; }
  const partes = [];
  let tam = 0;
  for await (const parte of req) { partes.push(parte); tam += parte.length; if (tam > 200e6) { res.writeHead(413).end(); return; } }
  const corpo = Buffer.concat(partes);
  if (binario) { if (corpo.subarray(0, 4).toString() !== 'glTF') { res.writeHead(400).end('Não é um .glb'); return; } }
  else { try { JSON.parse(corpo.toString('utf8')); } catch { res.writeHead(400).end('JSON inválido'); return; } }
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest + '.tmp', corpo);
  await rename(dest + '.tmp', dest);
  res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
}

// Versão do código do app (maior data de modificação): a aba aberta se recarrega quando muda.
async function versaoDoApp() {
  let maior = 0;
  const varrer = async (d) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) await varrer(p);
      else if (/\.(js|css|html)$/.test(e.name)) maior = Math.max(maior, (await stat(p)).mtimeMs);
    }
  };
  for (const d of ['src', 'css']) await varrer(join(raiz, d));
  maior = Math.max(maior, (await stat(join(raiz, 'index.html'))).mtimeMs);
  return String(Math.round(maior));
}

function abrirNavegador(url) {
  if (process.argv.includes('--sem-navegador')) return;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd);
}

const servidor = createServer(async (req, res) => {
  try {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (caminho === '/__chapa-aberta') { res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); return; }
    if (caminho === '/__versao') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end(await versaoDoApp()); return; }
    if (caminho === '/api/salvar' && req.method === 'PUT') { await salvar(req, res); return; }
    if (caminho === '/api/arquivo' && req.method === 'PUT') { await salvar(req, res, true); return; }
    if (caminho.endsWith('/')) caminho += 'index.html';
    const arq = normalize(join(raiz, caminho));
    if (!arq.startsWith(raiz)) { res.writeHead(403).end(); return; }
    const s = await stat(arq);
    if (!s.isFile()) throw new Error('não é arquivo');
    res.writeHead(200, { 'Content-Type': tipos[extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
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
      const url = caminhoInicial(tentativa);
      console.log(`O Chapa Aberta já está rodando em http://localhost:${tentativa}/ — abrindo o navegador.`);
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
  console.log(`Chapa Aberta rodando em http://localhost:${tentativa}/`);
  if (abrir) console.log(`Projeto: ${abrir} (salvo automaticamente)`);
  console.log('Deixe esta janela aberta enquanto usa o app. Feche-a (ou Ctrl+C) para parar.');
  abrirNavegador(caminhoInicial(tentativa));
});
servidor.listen(tentativa, '127.0.0.1');
