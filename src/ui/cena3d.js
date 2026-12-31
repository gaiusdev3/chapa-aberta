// Cena 3D: maquete (ortográfica), andar (primeira pessoa), móveis, ambiente do imóvel.
// Unidades da cena em metros; projeto em milímetros (planta: x → direita, z → baixo).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { estado, mudar, marcarHistorico, notificar } from './estado.js';
import { pecasDoModulo, caixaNaPlanta, localParaPlanta, criarModulo, ajustarNaParede } from '../core/projeto.js';
import { posicionar, ehAlto, imantar } from './posicionar.js';
import { fmt } from './util.js';

const M = 0.001;
const CORTE = 1.35;
const OLHO = 1580;
const clamp = (a, l, h) => Math.max(l, Math.min(h, a));
const COR_PAREDE = 0xefe9df, COR_TOPO = 0x536f6b, COR_SEL = 0x0a8f84;

function texturaPiso(base, junta, passo = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.025})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = junta; g.lineWidth = 2;
  for (let p = 0; p <= 256; p += passo) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 256); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(256, p); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texturaMadeira(cor) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = cor; g.fillRect(0, 0, 64, 512);
  for (let x = 0; x < 64; x += 1) {
    const a = 0.04 + 0.06 * Math.abs(Math.sin(x * 0.7 + Math.sin(x * 0.13) * 3));
    g.fillStyle = `rgba(60,35,15,${a})`;
    g.fillRect(x, 0, 1, 512);
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,240,220,.05)'; g.fillRect(Math.random() * 64, 0, 1 + Math.random() * 2, 512); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- texturas procedurais para dar realismo (sem arquivos externos) ----------
const texCache = {};
function ruido(tipo) {
  if (texCache[tipo]) return texCache[tipo];
  const N = 512, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const img = g.createImageData(N, N);
  // ruído de valor em várias oitavas (contínuo nas bordas)
  const grade = (s) => { const a = new Float32Array(s * s); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const oitavas = tipo === 'reboco' ? [[8, 0.35], [32, 0.3], [128, 0.35]] : tipo === 'porcelanato' ? [[4, 0.5], [12, 0.3], [64, 0.2]] : [[16, 0.4], [64, 0.35], [256, 0.25]];
  const gs = oitavas.map(([s]) => grade(s));
  const amostra = (a, s, x, y) => {
    const fx = x * s, fy = y * s, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const v = (i, j) => a[((j % s + s) % s) * s + ((i % s + s) % s)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    oitavas.forEach(([s, w], k) => { v += amostra(gs[k], s, x / N, y / N) * w; });
    let c;
    if (tipo === 'porcelanato') { c = 225 + v * 30; if (Math.random() < 0.0015) c -= 25; }
    else if (tipo === 'reboco') c = 200 + v * 55;
    else c = 215 + v * 40;
    const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, c));
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  texCache[tipo] = t;
  return t;
}

/** UV planar em metros (coordenadas do mundo) para malhas sem UV — o modelo do levantamento não tem. */
function uvPlanar(geo, escala, mundo) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  if (!p || !n) return;
  const nm = new THREE.Matrix3().getNormalMatrix(mundo);
  const v = new THREE.Vector3(), nv = new THREE.Vector3();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mundo);
    nv.fromBufferAttribute(n, i).applyMatrix3(nm);
    const ax = Math.abs(nv.x), ay = Math.abs(nv.y), az = Math.abs(nv.z);
    let a, b;
    if (ay >= ax && ay >= az) { a = v.x; b = v.z; } else if (ax >= az) { a = v.z; b = v.y; } else { a = v.x; b = v.y; }
    uv[i * 2] = a / escala; uv[i * 2 + 1] = b / escala;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Troca os materiais lisos do levantamento por versões com textura sutil (reboco, porcelanato, forro). */
function realcarModelo(raiz) {
  raiz.updateMatrixWorld(true);
  raiz.traverse((o) => {
    if (!o.isMesh) return;
    const nome = o.material?.name || '';
    const tipo = /reboco|forro/i.test(nome) ? 'reboco' : /porcelanato|cer[aâ]mica|bancada|louça/i.test(nome) ? 'porcelanato' : null;
    if (!tipo) return;
    if (!o.geometry.attributes.uv) { o.geometry = o.geometry.clone(); uvPlanar(o.geometry, tipo === 'reboco' ? 1.2 : 0.9, o.matrixWorld); }
    const m = o.material.clone();
    const t = ruido(tipo);
    if (tipo === 'reboco') { m.bumpMap = t; m.bumpScale = 0.6; m.roughnessMap = t; m.roughness = 0.95; m.map = t; }
    else { m.map = t; m.roughnessMap = null; m.roughness = /louça/i.test(nome) ? 0.12 : 0.22; m.envMapIntensity = 1.2; }
    o.material = m;
  });
}

/** Trechos de uma parede depois de tirar os vãos (aberturas) que a cruzam. */
export function trechosDaParede(w, aberturas, filtro = () => true) {
  const [x0, z0, x1, z1] = w.ret;
  const eixoX = (x1 - x0) >= (z1 - z0);
  const vaos = [];
  for (const a of aberturas || []) {
    if (!filtro(a)) continue;
    const r = a.ret;
    const ix0 = Math.max(x0, r[0]), ix1 = Math.min(x1, r[2]), iz0 = Math.max(z0, r[1]), iz1 = Math.min(z1, r[3]);
    if (ix1 - ix0 < 1 || iz1 - iz0 < 1) continue;
    vaos.push({ a: eixoX ? ix0 : iz0, b: eixoX ? ix1 : iz1, ab: a });
  }
  vaos.sort((p, q) => p.a - q.a);
  const ini = eixoX ? x0 : z0, fim = eixoX ? x1 : z1;
  const cheios = [];
  let cur = ini;
  for (const v of vaos) { if (v.a > cur) cheios.push([cur, v.a]); cur = Math.max(cur, v.b); }
  if (cur < fim) cheios.push([cur, fim]);
  const ret = ([a, b]) => (eixoX ? [a, z0, b, z1] : [x0, a, x1, b]);
  return { eixoX, vaos, cheios: cheios.map(ret), ret };
}

export class Cena {
  constructor(el, hud) {
    this.el = el;
    this.hud = hud; // {rotulo, mapa, local}
    this.modo = 'maquete';
    this.cortado = false;
    this.oposta = false;
    this.existentes = true;
    this.iniciado = false;
    this.sujo = true;
    this.teclas = new Set();
    this.olhar = { x: 0, z: 0, yaw: 0, pitch: -0.1 };
    this.foco = null;
  }

  iniciar() {
    if (this.iniciado) return;
    this.iniciado = true;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.localClippingEnabled = true;
    r.domElement.tabIndex = 0;
    r.domElement.className = 'cena';
    this.el.prepend(r.domElement);
    this.renderer = r;
    this.canvas = r.domElement;
    this.cena = new THREE.Scene();
    // ambiente de reflexo (dá brilho ao porcelanato, ao dourado e ao inox)
    const pmrem = new THREE.PMREMGenerator(r);
    this.cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.cena.environmentIntensity = 0.55;
    this.camOrto = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.05, 120);
    this.camAndar = new THREE.PerspectiveCamera(68, 1, 0.02, 80);
    this.ctrl = new OrbitControls(this.camOrto, this.canvas);
    Object.assign(this.ctrl, { enableDamping: true, dampingFactor: 0.13, minZoom: 0.35, maxZoom: 14, maxPolarAngle: Math.PI * 0.49 });
    this.ctrl.addEventListener('change', () => { this.sujo = true; });
    this.hemi = new THREE.HemisphereLight(0xfffefa, 0xe9dccb, 1.25);
    this.cena.add(this.hemi);
    this.sol = new THREE.DirectionalLight(0xfff6e6, 1.7);
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(4096, 4096);
    this.sol.shadow.radius = 4;
    this.sol.shadow.bias = -0.00023;
    this.sol.shadow.normalBias = 0.014;
    this.cena.add(this.sol, this.sol.target);
    const fill = new THREE.DirectionalLight(0xe4efff, 0.6);
    fill.position.set(4, 3, -6);
    this.cena.add(fill);
    this.plano = new THREE.Plane(new THREE.Vector3(0, -1, 0), CORTE);
    this.realista = localStorage.getItem('chapa-aberta:realista') !== '0';
    this.composer = new EffectComposer(r);
    this.passeCena = new RenderPass(this.cena, this.camOrto);
    this.passeAO = new GTAOPass(this.cena, this.camOrto, 512, 512);
    this.passeAO.output = GTAOPass.OUTPUT.Default;
    this.passeAO.blendIntensity = 0.9;
    this.passeAO.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.2, thickness: 1.2, scale: 1.1, samples: 16 });
    this.passeAO.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    this.composer.addPass(this.passeCena);
    this.composer.addPass(this.passeAO);
    this.composer.addPass(new OutputPass());
    this.gAmbiente = new THREE.Group();
    this.gTampas = new THREE.Group();
    this.gModulos = new THREE.Group();
    this.gFantasma = new THREE.Group();
    this.cena.add(this.gAmbiente, this.gTampas, this.gModulos, this.gFantasma);
    this.ray = new THREE.Raycaster();
    this.ima = localStorage.getItem('chapa-aberta:ima') !== '0';
    this.criarGizmo();
    this.ligarPonteiro();
    new ResizeObserver(() => this.redimensionar()).observe(this.el);
    addEventListener('keydown', (e) => this.tecla(e, true));
    addEventListener('keyup', (e) => this.tecla(e, false));
    addEventListener('blur', () => this.teclas.clear());
    let antes = performance.now();
    const quadro = (agora) => {
      const dt = clamp((agora - antes) / 1000, 0, 0.05);
      antes = agora;
      if (this.modo === 'andar') this.andar(dt);
      if (this.modo === 'maquete') this.ctrl.update();
      if (this.sujo && this.visivel()) { this.desenhar(); this.sujo = false; }
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
    this.redimensionar();
  }

  visivel() { return this.el.offsetParent !== null && !this.canvas.hidden; }
  desenhar() {
    const cam = this.modo === 'andar' ? this.camAndar : this.camOrto;
    if (this.realista && this.composer) {
      this.passeCena.camera = cam;
      this.passeAO.camera = cam;
      this.composer.render();
    } else this.renderer.render(this.cena, cam);
    this.atualizarRotulo(cam);
  }

  redimensionar() {
    if (!this.iniciado) return;
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.camAndar.aspect = w / h;
    this.camAndar.fov = w < h ? 82 : 68;
    this.camAndar.updateProjectionMatrix();
    if (this.enquadradoUmaVez) this.enquadrar(this.foco, true); else this.sujo = true;
  }

  // ---------------- ambiente ----------------
  chaveAmbiente() {
    const pr = estado.projeto;
    return JSON.stringify([pr.id, pr.ambiente3d?.url, pr.ambiente3d?.dados?.length, pr.ambiente3d?.origemMm, pr.planta]);
  }

  async construirAmbiente() {
    const chave = this.chaveAmbiente();
    if (chave === this.ultimaChave) return;
    this.ultimaChave = chave;
    const pr = estado.projeto;
    this.limpar(this.gAmbiente);
    this.temGlb = false;
    this.itensGlb = [];
    if (pr.ambiente3d && (pr.ambiente3d.url || pr.ambiente3d.dados)) {
      try { await this.carregarGlb(pr); this.temGlb = true; this.pontosEletricos(); this.revestimentos(); }
      catch (err) { console.warn('Modelo 3D do imóvel não abriu, usando a planta.', err); this.ambienteProcedural(); }
    } else this.ambienteProcedural();
    this.tampas();
    this.sombraChao();
    this.ajustarSol();
    this.camadas();
    notificar('ambiente3d');
  }

  async carregarGlb(pr) {
    const a = pr.ambiente3d;
    let dados;
    if (a.dados) dados = Uint8Array.from(atob(a.dados), (c) => c.charCodeAt(0)).buffer;
    else {
      const base = pr.arquivo ? new URL(pr.arquivo, location.href) : location.href;
      const r = await fetch(new URL(a.url, base));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      dados = await r.arrayBuffer();
    }
    const gltf = await new GLTFLoader().parseAsync(dados, '');
    const [ox, oz] = a.origemMm || pr.planta.origemGlbMm || [0, 0];
    const g = gltf.scene;
    g.position.set(ox * M, 0, oz * M);
    g.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = !m.material.transparent;
      m.receiveShadow = true;
      if (m.material.transparent) m.material.depthWrite = false;
    });
    this.itensGlb = [];
    for (const o of g.children) {
      o.userData.classe ||= o.userData.extras?.classe;
      o.userData.nomeOriginal = o.userData.name || o.name;
      if (o.userData.classe === 'equipamento') this.itensGlb.push(o.userData.nomeOriginal);
    }
    realcarModelo(g);
    this.raizGlb = g;
    this.gAmbiente.add(g);
  }

  ambienteProcedural() {
    const { planta } = estado.projeto;
    const H = planta.peDireito || 2600;
    const g = this.gAmbiente;
    const mat = {
      parede: new THREE.MeshStandardMaterial({ color: COR_PAREDE, roughness: 0.95 }),
      topo: new THREE.MeshStandardMaterial({ color: COR_TOPO, roughness: 0.9 }),
      vidro: new THREE.MeshStandardMaterial({ color: 0xa9cfd8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.38, depthWrite: false }),
      aluminio: new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 0.4, metalness: 0.2 }),
      batente: new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.6 }),
      forro: new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 1, side: THREE.DoubleSide }),
      laje: new THREE.MeshStandardMaterial({ color: 0xcdbfae, roughness: 1 }),
    };
    const pisoSeco = texturaPiso('#ecd9bd', 'rgba(150,120,85,.35)');
    const pisoMolhado = texturaPiso('#e9ebe7', 'rgba(140,150,150,.45)', 64);
    const caixa = (x0, y0, z0, x1, y1, z1, m, classe) => {
      if (x1 - x0 < 0.5 || y1 - y0 < 0.5 || z1 - z0 < 0.5) return null;
      const ms = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * M, (y1 - y0) * M, (z1 - z0) * M), m);
      ms.position.set((x0 + x1) / 2 * M, (y0 + y1) / 2 * M, (z0 + z1) / 2 * M);
      ms.castShadow = !m.transparent; ms.receiveShadow = true;
      ms.userData.classe = classe;
      g.add(ms);
      return ms;
    };
    const ambs = planta.ambientes?.length ? planta.ambientes : [{ nome: '', rets: [this.limites()] }];
    for (const amb of ambs) {
      const molhado = /cozinha|banh|servi|lavand|wc|lavabo/i.test(amb.nome);
      for (const r of amb.rets) {
        const t = (molhado ? pisoMolhado : pisoSeco).clone();
        t.needsUpdate = true;
        t.repeat.set((r[2] - r[0]) / (molhado ? 1200 : 1200), (r[3] - r[1]) / 1200);
        const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
        const p = caixa(r[0], -12, r[1], r[2], 0, r[3], m, 'piso');
        if (p) { p.castShadow = false; }
      }
    }
    const L = this.limites();
    caixa(L[0], -120, L[1], L[2], -12, L[3], mat.laje, 'laje');
    for (const w of planta.paredes) {
      const { eixoX, vaos, cheios } = trechosDaParede(w, planta.aberturas);
      const [x0, z0, x1, z1] = w.ret;
      for (const r of cheios) caixa(r[0], 0, r[1], r[2], H, r[3], mat.parede, 'parede');
      for (const v of vaos) {
        const pe = v.ab.peitoril || 0, topo = pe + (v.ab.altura || H);
        const tr = (y0, y1, m = mat.parede) => (eixoX ? caixa(v.a, y0, z0, v.b, y1, z1, m, 'parede') : caixa(x0, y0, v.a, x1, y1, v.b, m, 'parede'));
        if (pe > 0) tr(0, pe);
        if (topo < H) tr(topo, H);
        const meio = eixoX ? (z0 + z1) / 2 : (x0 + x1) / 2;
        const esp = eixoX ? z1 - z0 : x1 - x0;
        const fx = (a, b, y0, y1, d, m) => (eixoX ? caixa(a, y0, meio - d / 2, b, y1, meio + d / 2, m, 'esquadria') : caixa(meio - d / 2, y0, a, meio + d / 2, y1, b, m, 'esquadria'));
        if (v.ab.tipo === 'janela') {
          const f = 40;
          fx(v.a, v.b, pe, topo, 6, mat.vidro);
          fx(v.a, v.a + f, pe, topo, 50, mat.aluminio); fx(v.b - f, v.b, pe, topo, 50, mat.aluminio);
          fx(v.a, v.b, pe, pe + f, 50, mat.aluminio); fx(v.a, v.b, topo - f, topo, 50, mat.aluminio);
          const meioV = (v.a + v.b) / 2; fx(meioV - 15, meioV + 15, pe, topo, 40, mat.aluminio);
          fx(v.a - 20, v.b + 20, pe - 20, pe, esp + 40, mat.batente);
        } else if (v.ab.tipo === 'porta') {
          const f = 70;
          fx(v.a, v.a + 15, 0, topo, esp + 20, mat.batente); fx(v.b - 15, v.b, 0, topo, esp + 20, mat.batente);
          fx(v.a - f + 15, v.a, 0, topo + f - 15, esp + 24, mat.batente); fx(v.b, v.b + f - 15, 0, topo + f - 15, esp + 24, mat.batente);
          fx(v.a, v.b, topo, topo + 15, esp + 20, mat.batente);
        }
      }
    }
    for (const rb of planta.rebaixos || []) for (const r of rb.rets) caixa(r[0], rb.altura, r[1], r[2], H, r[3], mat.forro, 'rebaixo');
    this.pontosEletricos();
    for (const amb of ambs) for (const r of amb.rets) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry((r[2] - r[0]) * M, (r[3] - r[1]) * M), mat.forro);
      p.rotation.x = Math.PI / 2;
      p.position.set((r[0] + r[2]) / 2 * M, H * M, (r[1] + r[3]) / 2 * M);
      p.userData.classe = 'teto';
      g.add(p);
    }
    // faixa escura no topo das paredes (como na maquete de arquiteto)
    for (const w of planta.paredes) {
      const { cheios } = trechosDaParede(w, []);
      for (const r of cheios) { const t = caixa(r[0], H, r[1], r[2], H + 2, r[3], mat.topo, 'topo'); if (t) t.castShadow = false; }
    }
  }

  /** Revestimentos de parede (tijolinho/metrô branco), recortando janelas e portas. */
  revestimentos() {
    const pl = estado.projeto.planta;
    if (!(pl.revestimentos || []).length) return;
    const texMetro = (pecaW, pecaH) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const g = c.getContext('2d');
      const lin = 4, colunas = 2; const tw = 512 / colunas, th = 512 / lin;
      g.fillStyle = '#d9d9d4'; g.fillRect(0, 0, 512, 512);
      for (let r = 0; r < lin; r++) for (let k = -1; k <= colunas; k++) {
        const x = k * tw + (r % 2 ? tw / 2 : 0), y = r * th;
        const grad = g.createLinearGradient(x, y, x, y + th);
        grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.5, '#f7f7f4'); grad.addColorStop(1, '#ecece8');
        g.fillStyle = grad; g.fillRect(x + 4, y + 4, tw - 8, th - 8);
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.userData = { blocoW: pecaW * colunas, blocoH: pecaH * lin };
      return t;
    };
    const grupo = new THREE.Group(); grupo.userData.classe = 'revestimento';
    for (const rv of pl.revestimentos) {
      const pw = rv.peca?.[0] || 150, ph = rv.peca?.[1] || 75;
      const base = texMetro(pw, ph);
      const [nx, nz] = rv.n;
      const eixoZ = !!nx; // parede perpendicular a X: corre ao longo de Z
      const fatias = [[rv.de, rv.ate, rv.y0, rv.y1]];
      for (const a of pl.aberturas || []) {
        const [ax0, az0, ax1, az1] = a.ret;
        const naParede = eixoZ ? (rv.valor >= ax0 - 1 && rv.valor <= ax1 + 1) : (rv.valor >= az0 - 1 && rv.valor <= az1 + 1);
        if (!naParede) continue;
        const a0 = eixoZ ? az0 : ax0, a1 = eixoZ ? az1 : ax1;
        const y0 = a.peitoril || 0, y1 = y0 + (a.altura || 1e9);
        for (let i = fatias.length - 1; i >= 0; i--) {
          const [s0, s1, f0, f1] = fatias[i];
          if (a1 <= s0 || a0 >= s1 || y1 <= f0 || y0 >= f1) continue;
          fatias.splice(i, 1);
          if (a0 > s0) fatias.push([s0, a0, f0, f1]);
          if (a1 < s1) fatias.push([a1, s1, f0, f1]);
          if (y0 > f0) fatias.push([Math.max(a0, s0), Math.min(a1, s1), f0, y0]);
          if (y1 < f1) fatias.push([Math.max(a0, s0), Math.min(a1, s1), y1, f1]);
        }
      }
      for (const [s0, s1, f0, f1] of fatias) {
        if (s1 - s0 < 5 || f1 - f0 < 5) continue;
        const w = s1 - s0, h = f1 - f0;
        const geo = new THREE.PlaneGeometry(w * M, h * M);
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (s0 + uv.getX(i) * w) / base.userData.blocoW, (f0 + uv.getY(i) * h) / base.userData.blocoH);
        const mat = new THREE.MeshPhysicalMaterial({ map: base, bumpMap: base, bumpScale: 1.5, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.08 });
        const ms = new THREE.Mesh(geo, mat);
        const meio = (s0 + s1) / 2, alt = (f0 + f1) / 2, off = 6;
        if (eixoZ) { ms.position.set((rv.valor + nx * off) * M, alt * M, meio * M); ms.rotation.y = nx > 0 ? Math.PI / 2 : -Math.PI / 2; }
        else { ms.position.set(meio * M, alt * M, (rv.valor + nz * off) * M); ms.rotation.y = nz > 0 ? 0 : Math.PI; }
        if ((eixoZ && nx < 0) || (!eixoZ && nz < 0)) { for (let i = 0; i < uv.count; i++) uv.setX(i, -uv.getX(i)); }
        ms.receiveShadow = true;
        grupo.add(ms);
      }
    }
    this.gAmbiente.add(grupo);
  }

  /** Tomadas, interruptores, quadro, interfone (na face da parede) e pontos de luz (no teto). */
  pontosEletricos() {
    const pl = estado.projeto.planta;
    const g = new THREE.Group();
    g.userData.classe = 'eletrica';
    const placa = new THREE.MeshStandardMaterial({ color: 0xfbfbf8, roughness: 0.5 });
    const furo = new THREE.MeshStandardMaterial({ color: 0x9a9a95, roughness: 0.6 });
    const quadro = new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.6 });
    const marca = new THREE.MeshBasicMaterial({ color: 0xd17a2a });
    for (const el of pl.eletrica || []) {
      const [w, h] = { tomada: [55, 100], interruptor: [55, 100], quadro: [320, 420], interfone: [90, 210], luz: [150, 150] }[el.tipo] || [80, 80];
      if (el.tipo === 'luz') {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 24), furo);
        d.position.set(el.x * M, el.y * M - 0.006, el.z * M);
        g.add(d);
        const fio = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), marca);
        fio.position.set(el.x * M, el.y * M - 0.06, el.z * M);
        g.add(fio);
        continue;
      }
      const [nx, nz] = el.n || [0, 1];
      const prof = el.tipo === 'quadro' ? 25 : el.tipo === 'interfone' ? 50 : 8;
      const geo = new THREE.BoxGeometry((nz ? w : prof) * M, h * M, (nz ? prof : w) * M);
      const ms = new THREE.Mesh(geo, el.tipo === 'quadro' ? quadro : placa);
      ms.position.set((el.x + nx * prof / 2) * M, el.y * M, (el.z + nz * prof / 2) * M);
      ms.castShadow = true;
      g.add(ms);
      if (el.tipo === 'tomada') {
        const f = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 16).rotateX(Math.PI / 2).rotateY(nz ? 0 : Math.PI / 2), furo);
        f.position.set((el.x + nx * (prof + 1)) * M, el.y * M, (el.z + nz * (prof + 1)) * M);
        g.add(f);
      }
      if (el.confirmar) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), marca);
        p.position.set((el.x + nx * (prof + 8)) * M, (el.y + h / 2 + 25) * M, (el.z + nz * (prof + 8)) * M);
        g.add(p);
      }
    }
    this.gAmbiente.add(g);
  }

  limites(rets) {
    const rs = rets || estado.projeto.planta.paredes.map((w) => w.ret);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of rs) { x0 = Math.min(x0, r[0]); z0 = Math.min(z0, r[1]); x1 = Math.max(x1, r[2]); z1 = Math.max(z1, r[3]); }
    return Number.isFinite(x0) ? [x0, z0, x1, z1] : [0, 0, 3000, 3000];
  }

  tampas() {
    this.limpar(this.gTampas);
    const { planta } = estado.projeto;
    const mat = new THREE.MeshBasicMaterial({ color: 0x455858 });
    const y = CORTE * 1000;
    for (const w of planta.paredes) {
      const { cheios } = trechosDaParede(w, planta.aberturas, (a) => (a.peitoril || 0) < y && (a.peitoril || 0) + (a.altura || 1e9) > y);
      for (const r of cheios) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry((r[2] - r[0]) * M, (r[3] - r[1]) * M), mat);
        m.rotation.x = -Math.PI / 2;
        m.position.set((r[0] + r[2]) / 2 * M, CORTE - 0.00001, (r[1] + r[3]) / 2 * M);
        this.gTampas.add(m);
      }
    }
  }

  sombraChao() {
    const L = this.limites();
    const marg = 1500;
    const W = L[2] - L[0] + 2 * marg, D = L[3] - L[1] + 2 * marg;
    const esc = 1024 / Math.max(W, D);
    const c = document.createElement('canvas');
    c.width = Math.ceil(W * esc); c.height = Math.ceil(D * esc);
    const g = c.getContext('2d');
    g.fillStyle = '#34281f';
    const { planta } = estado.projeto;
    const rets = [...planta.paredes.map((w) => w.ret), ...(planta.ambientes || []).flatMap((a) => a.rets)];
    for (const [blur, k] of [[32, 0.18], [8, 0.16]]) {
      g.globalAlpha = k; g.filter = `blur(${blur}px)`;
      for (const r of rets) g.fillRect((r[0] - L[0] + marg) * esc, (r[1] - L[1] + marg) * esc, (r[2] - r[0]) * esc, (r[3] - r[1]) * esc);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W * M, D * M), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((L[0] + L[2]) / 2 * M, -0.124, (L[1] + L[3]) / 2 * M);
    m.renderOrder = -1;
    m.userData.classe = 'sombra';
    this.gAmbiente.add(m);
    this.chao = m;
  }

  ajustarSol() {
    const L = this.limites();
    const cx = (L[0] + L[2]) / 2 * M, cz = (L[1] + L[3]) / 2 * M;
    const r = Math.max(L[2] - L[0], L[3] - L[1]) * M * 0.75 + 1;
    this.sol.position.set(cx - 4, 10, cz + 3);
    this.sol.target.position.set(cx, 0, cz);
    Object.assign(this.sol.shadow.camera, { left: -r, right: r, bottom: -r, top: r, near: 0.4, far: 30 });
    this.sol.shadow.camera.updateProjectionMatrix();
  }

  camadas() {
    const andar = this.modo === 'andar';
    const corte = this.cortado && !andar;
    const limpa = (x) => String(x || '').replace(/\s/g, '_').replace(/[[\].:/]/g, '');
    const ocultos = new Set((estado.projeto.ambiente3d?.ocultar || []).map(limpa));
    this.gAmbiente.traverse((o) => {
      const cl = o.userData.classe;
      if (cl === 'teto') o.visible = andar;
      if (cl === 'equipamento') o.visible = this.existentes && !ocultos.has(limpa(o.userData.nomeOriginal));
      if (cl === 'sombra' || cl === 'laje') o.visible = !andar;
      if (cl === 'topo') o.visible = !corte;
      if (o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { m.clippingPlanes = corte ? [this.plano] : null; m.needsUpdate = true; }
      }
    });
    this.gTampas.visible = corte;
    this.sol.castShadow = true;
    this.sol.intensity = andar ? 1.5 : 2.2;
    this.hemi.intensity = andar ? 1.35 : 1.0;
    this.renderer.toneMappingExposure = andar ? 1.0 : 0.82;
    this.cena.background = andar ? new THREE.Color(0xdde9ee) : null;
    this.sujo = true;
  }

  // ---------------- móveis ----------------
  materialDe(id) {
    this.mats ||= {};
    const ch = estado.projeto.config.chapas[id];
    const chave = `${id}|${ch?.cor}|${ch?.veio}`;
    if (!this.mats[chave]) {
      const cor = ch?.cor || '#dddddd';
      const m = new THREE.MeshPhysicalMaterial({ color: ch?.veio ? 0xffffff : new THREE.Color(cor), roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35 });
      if (ch?.veio) { m.map = texturaMadeira(cor); }
      else { m.roughnessMap = ruido('mdf'); m.bumpMap = ruido('mdf'); m.bumpScale = 0.08; }
      m.compartilhado = true;
      this.mats[chave] = m;
    }
    return this.mats[chave];
  }

  grupoDoModulo(m, fantasma = false) {
    const pr = estado.projeto;
    const g = pecasDoModulo(m, pr.config);
    const grupo = new THREE.Group();
    this._grupoAtual = grupo;
    grupo.position.set(m.x * M, Number(m.params.elevacao || 0) * M, m.z * M);
    grupo.rotation.y = (m.rot || 0) * Math.PI / 180;
    grupo.userData.id = m.id;
    const sel = m.id === estado.sel && !fantasma;
    const matFantasma = this.matFantasma ||= Object.assign(new THREE.MeshStandardMaterial({ color: COR_SEL, transparent: true, opacity: 0.35, depthWrite: false }), { compartilhado: true });
    const linha = sel ? (this.linhaSel ||= Object.assign(new THREE.LineBasicMaterial({ color: COR_SEL }), { compartilhado: true }))
      : (this.linha ||= Object.assign(new THREE.LineBasicMaterial({ color: 0x3b3128, transparent: true, opacity: 0.28 }), { compartilhado: true }));
    const add = (geo, mat, x, y, z, alvo = true, bordas = true) => {
      const ms = new THREE.Mesh(geo, fantasma ? matFantasma : mat);
      ms.position.set(x, y, z);
      ms.castShadow = !fantasma; ms.receiveShadow = true;
      ms.userData.id = m.id;
      grupo.add(ms);
      if (bordas && !fantasma) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), linha); e.position.copy(ms.position); grupo.add(e); }
      if (alvo && !fantasma) this.alvos.push(ms);
      return ms;
    };
    const modelo = !fantasma && g.espaco && m.params.modelo3d?.url ? this.modeloPronto(m.params.modelo3d) : null;
    if (modelo) {
      const obj = this.encaixarModelo(modelo, m.params.modelo3d, g.dim);
      obj.traverse((x) => {
        if (!x.isMesh) return;
        x.userData.id = m.id;
        x.castShadow = true; x.receiveShadow = true;
        this.alvos.push(x);
      });
      grupo.add(obj);
    } else if (g.espaco || g.erro) {
      const geo = new THREE.BoxGeometry(g.dim.w * M, g.dim.h * M, g.dim.d * M);
      const mat = new THREE.MeshStandardMaterial({ color: g.erro ? 0xe57373 : 0x9fb3b0, transparent: true, opacity: 0.22, depthWrite: false });
      add(geo, mat, g.dim.w / 2 * M, g.dim.h / 2 * M, g.dim.d / 2 * M);
    }
    for (const v of g.visual || []) {
      const b = v.box;
      this.matsTampo ||= {};
      const escuro = new THREE.Color(v.cor).getHSL({}).l < 0.3;
      const mt = this.matsTampo[v.cor] ||= Object.assign(new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(v.cor), roughness: escuro ? 0.05 : 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04,
        envMapIntensity: escuro ? 1.6 : 1.1,
      }), { compartilhado: true });
      if (v.recortes?.length) {
        // tampo com furos (cuba, cooktop): forma extrudada na vertical
        const forma = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(b.w * M, 0), new THREE.Vector2(b.w * M, b.d * M), new THREE.Vector2(0, b.d * M)]);
        for (const r of v.recortes) {
          const raio = Math.min(Number(r.raio ?? 10), r.w / 2, r.d / 2) * M;
          const [x0, z0, x1, z1] = [r.x * M, r.z * M, (r.x + r.w) * M, (r.z + r.d) * M];
          const furo = new THREE.Path();
          furo.moveTo(x0 + raio, z0); furo.lineTo(x1 - raio, z0); furo.quadraticCurveTo(x1, z0, x1, z0 + raio);
          furo.lineTo(x1, z1 - raio); furo.quadraticCurveTo(x1, z1, x1 - raio, z1);
          furo.lineTo(x0 + raio, z1); furo.quadraticCurveTo(x0, z1, x0, z1 - raio);
          furo.lineTo(x0, z0 + raio); furo.quadraticCurveTo(x0, z0, x0 + raio, z0);
          forma.holes.push(furo);
        }
        const geo = new THREE.ExtrudeGeometry(forma, { depth: b.h * M, bevelEnabled: false, curveSegments: 6 });
        geo.rotateX(Math.PI / 2);
        geo.translate(0, b.h * M, 0);
        add(geo, mt, b.x * M, b.y * M, b.z * M);
      } else add(new THREE.BoxGeometry(b.w * M, b.h * M, b.d * M), mt, (b.x + b.w / 2) * M, (b.y + b.h / 2) * M, (b.z + b.d / 2) * M);
    }
    for (const p of g.pecas) {
      const b = p.box;
      add(new THREE.BoxGeometry(b.w * M, b.h * M, b.d * M), this.materialDe(p.material), (b.x + b.w / 2) * M, (b.y + b.h / 2) * M, (b.z + b.d / 2) * M);
      if (p.papel === 'frente' && /^(Porta|Frente de gaveta)/.test(p.nome)) {
        if (m.params.estiloFrente === 'shaker') this.moldura(p, add);
        this.puxador(m, p, add);
      }
    }
    const p = m.params;
    if (!g.erro && p.tipo !== 'painel' && p.tipo !== 'espaco' && p.topo === 'travessas' && p.tampo !== false && !p.suspenso) {
      const esp = 30, bal = 20;
      add(new THREE.BoxGeometry(g.dim.w * M, esp * M, (g.dim.d + bal) * M), this.matPedra ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0x8c8780, roughness: 0.35 }), { compartilhado: true }),
        g.dim.w / 2 * M, (g.dim.h + esp / 2) * M, (g.dim.d + bal) / 2 * M);
    }
    if (sel) {
      const caixaSel = new THREE.Box3(new THREE.Vector3(-0.004, -0.004, -0.004), new THREE.Vector3(g.dim.w * M + 0.004, g.dim.h * M + 0.004, g.dim.d * M + 0.004));
      const h = new THREE.Box3Helper(caixaSel, COR_SEL);
      grupo.add(h);
    }
    return { grupo, g };
  }

  /** Frente shaker: moldura de 60 mm saltada 4 mm sobre a face (o miolo fica rebaixado). */
  moldura(p, add) {
    const b = p.box, f = Math.min(60, b.w / 5, b.h / 5), r = 4;
    const z = (b.z + b.d + r / 2) * M;
    const mat = this.materialDe(p.material);
    const tira = (x, y, w, h) => add(new THREE.BoxGeometry(w * M, h * M, r * M), mat, (x + w / 2) * M, (y + h / 2) * M, z, false, true);
    tira(b.x, b.y, b.w, f); tira(b.x, b.y + b.h - f, b.w, f);
    tira(b.x, b.y + f, f, b.h - 2 * f); tira(b.x + b.w - f, b.y + f, f, b.h - 2 * f);
  }

  /** Modelo .glb de um eletrodoméstico/peça pronta (cache por URL). Devolve null enquanto carrega. */
  modeloPronto(cfg) {
    this.modelos ||= new Map();
    const pr = estado.projeto;
    const base = pr.arquivo ? new URL(pr.arquivo, location.href) : new URL(location.href);
    const url = new URL(cfg.url, base).href;
    const c = this.modelos.get(url);
    if (c?.cena) return c.cena;
    if (!c) {
      const reg = { carregando: true };
      this.modelos.set(url, reg);
      new GLTFLoader().loadAsync(url).then((gltf) => {
        gltf.scene.traverse((x) => {
          x.userData.compartilhado = true;
          const ms = Array.isArray(x.material) ? x.material : (x.material ? [x.material] : []);
          for (const mm of ms) { mm.compartilhado = true; mm.side = THREE.DoubleSide; } // modelos com faces de um lado só (cubas) não ficam vazados
        });
        reg.cena = gltf.scene;
        this.construirModulos();
      }).catch((err) => { reg.erro = err; console.warn('Modelo 3D do móvel não abriu', url, err); });
    }
    return null;
  }

  /** Gira o modelo (rot em graus no eixo vertical) e escala para caber exatamente em L × A × P. */
  encaixarModelo(cena, cfg, dim) {
    const interno = cena.clone(true);
    interno.rotation.y = ((cfg.rot || 0) * Math.PI) / 180;
    const meio = new THREE.Group();
    meio.add(interno);
    meio.updateMatrixWorld(true);
    const caixa = new THREE.Box3().setFromObject(interno);
    const t = caixa.getSize(new THREE.Vector3());
    const fora = new THREE.Group();
    fora.add(meio);
    const sx = (dim.w * M) / (t.x || 1), sy = (dim.h * M) / (t.y || 1), sz = (dim.d * M) / (t.z || 1);
    fora.scale.set(sx, sy, sz);
    meio.position.set(-caixa.min.x, -caixa.min.y, -caixa.min.z);
    return fora;
  }

  puxador(m, p, add) {
    const pux = { ...estado.projeto.config.padroes.puxador, ...(m.params.padroes?.puxador || {}) };
    if (pux.tipo === 'cava' || pux.tipo === 'nenhum') return;
    const b = p.box;
    const z = (b.z + b.d) * M;
    const al = pux.acabamento === 'champanhe'
      ? (this.matChampanhe ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0xe6cf9e, roughness: 0.3, metalness: 0.9, envMapIntensity: 3.2 }), { compartilhado: true }))
      : pux.acabamento === 'dourado'
      ? (this.matOuro ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0xf0c060, roughness: 0.22, metalness: 0.9, envMapIntensity: 3.4 }), { compartilhado: true }))
      : (this.matAluminio ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0xd6d9db, roughness: 0.25, metalness: 1, envMapIntensity: 2 }), { compartilhado: true }));
    const aereo = !!m.params.aereo || Number(m.params.elevacao || 0) >= 900;
    const gaveta = p.nome.startsWith('Frente de gaveta');
    if (pux.tipo === 'perfil') {
      const y = aereo && !gaveta ? b.y + 8 : b.y + b.h - 8;
      add(new THREE.BoxGeometry(b.w * M, 16 * M, 14 * M), al, (b.x + b.w / 2) * M, y * M, z + 7 * M, false, false);
      return;
    }
    if (pux.tipo === 'botao') {
      const basc = p.nome.startsWith('Porta basculante');
      const x = gaveta || basc ? b.x + b.w / 2 : (p.dobradica === 'esq' ? b.x + b.w - 40 : b.x + 40);
      const y = gaveta ? b.y + b.h / 2 : basc ? b.y + 35 : (aereo ? b.y + 70 : b.y + b.h - 70);
      const extra = m.params.estiloFrente === 'shaker' ? 4 : 0;
      add(new THREE.CylinderGeometry(6 * M, 6 * M, 18 * M, 12).rotateX(Math.PI / 2), al, x * M, y * M, z + (9 + extra) * M, false, false);
      add(new THREE.SphereGeometry(15 * M, 18, 12).scale(1, 1, 0.75), al, x * M, y * M, z + (24 + extra) * M, false, false);
      return;
    }
    if (pux.tipo === 'concha') {
      // Puxador concha: casca de meio elipsoide (aberta para baixo) sobre uma base fina, como o modelo de 96 mm.
      let x, y;
      if (gaveta) { x = b.x + b.w / 2; y = b.y + b.h - Math.min(55, b.h / 2.2); }
      else if (p.nome === 'Porta basculante') { x = b.x + b.w / 2; y = b.y + 40; }
      else { x = p.dobradica === 'esq' ? b.x + b.w - 35 - 60 : b.x + 35 + 60; y = aereo ? b.y + 45 : b.y + b.h - 55; }
      this.geoConcha ||= (() => {
        const casca = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI, 0, Math.PI / 2); // y ≥ 0, z ≥ 0
        casca.scale(58 * M, 30 * M, 24 * M);
        casca.translate(0, -12 * M, 0);
        const base = new THREE.CylinderGeometry(1, 1, 1, 40, 1, false, -Math.PI / 2, Math.PI); // meia elipse no plano da porta
        base.rotateX(Math.PI / 2);
        base.scale(64 * M, 36 * M, 3 * M);
        base.translate(0, -12 * M, 1.5 * M);
        return { casca, base };
      })();
      const mat = this.matConcha?.[pux.acabamento] || ((this.matConcha ||= {})[pux.acabamento] = Object.assign(al.clone(), { side: THREE.DoubleSide, compartilhado: true }));
      for (const geo of [this.geoConcha.casca, this.geoConcha.base]) {
        const ms = new THREE.Mesh(geo, mat);
        ms.position.set(x * M, y * M, z);
        ms.castShadow = true;
        ms.userData.id = m.id;
        ms.geometry.userData.compartilhado = true;
        ms.userData.compartilhado = true;
        this._grupoAtual.add(ms);
      }
      return;
    }
    const L = 150;
    if (gaveta) add(new THREE.BoxGeometry(L * M, 12 * M, 12 * M), al, (b.x + b.w / 2) * M, (b.y + b.h - Math.min(60, b.h / 2)) * M, z + 25 * M, false, false);
    else {
      const x = p.dobradica === 'esq' ? b.x + b.w - 40 : b.x + 40;
      const y = aereo ? b.y + 40 + L / 2 : b.y + b.h - 40 - L / 2;
      add(new THREE.BoxGeometry(12 * M, L * M, 12 * M), al, x * M, y * M, z + 25 * M, false, false);
    }
  }

  construirModulos() {
    this.limpar(this.gModulos);
    this.alvos = [];
    this.selG = null;
    for (const m of estado.projeto.modulos) {
      if (this.semAereos && this.modo === 'maquete' && ehAlto(m) && m.id !== estado.sel) continue;
      const { grupo, g } = this.grupoDoModulo(m);
      this.gModulos.add(grupo);
      if (m.id === estado.sel) this.selG = { m, g };
    }
    this.sincronizarGizmo();
    this.sujo = true;
  }

  atualizar(oque) {
    if (!this.iniciado) return;
    if (['projeto', 'planta', 'tudo', 'ambiente'].includes(oque) || this.chaveAmbiente() !== this.ultimaChave) {
      this.construirAmbiente().then(() => { if (!this.enquadradoUmaVez) { this.enquadrar(); this.enquadradoUmaVez = true; } });
    }
    this.construirModulos();
    if (this.raizGlb) this.camadas();
    if (this.modo === 'andar') this.desenharMapa();
  }

  limpar(g) {
    for (const o of [...g.children]) {
      g.remove(o);
      o.traverse((x) => {
        if (x.userData.compartilhado) return;
        x.geometry?.dispose();
        const ms = Array.isArray(x.material) ? x.material : (x.material ? [x.material] : []);
        for (const m of ms) if (!m.compartilhado) { m.map?.dispose(); m.dispose(); }
      });
    }
  }

  // ---------------- gizmo de setas (mover em X, Y e Z) ----------------
  criarGizmo() {
    const gz = new TransformControls(this.camOrto, this.canvas);
    gz.setSpace('world');
    gz.setSize(0.5);
    // só as 3 setas: tira os quadrados de plano e o centro, e as pontas do lado negativo
    for (const grupo of [gz._gizmo.gizmo.translate, gz._gizmo.picker.translate]) {
      for (const h of [...grupo.children]) {
        const neg = h.geometry && (() => { h.geometry.computeBoundingBox(); const b = h.geometry.boundingBox; return b.max.x <= 0.01 && b.max.y <= 0.01 && b.max.z <= 0.01 && (b.min.x < -0.2 || b.min.y < -0.2 || b.min.z < -0.2); })();
        if (['XY', 'YZ', 'XZ', 'XYZ'].includes(h.name) || (grupo === gz._gizmo.gizmo.translate && neg)) grupo.remove(h);
      }
    }
    this.gizmo = gz;
    this.proxy = new THREE.Object3D();
    this.cena.add(this.proxy, gz.getHelper());
    gz.addEventListener('change', () => { this.sujo = true; });
    gz.addEventListener('dragging-changed', (e) => {
      this.ctrl.enabled = !e.value && this.modo === 'maquete';
      if (e.value) { marcarHistorico(); this.usouGizmo = true; }
      else notificar('tudo');
    });
    gz.addEventListener('objectChange', () => this.moverPeloGizmo());
  }

  moverPeloGizmo() {
    const m = estado.projeto.modulos.find((x) => x.id === estado.sel);
    if (!m) return;
    const o = this.offGizmo || { x: 0, y: 0, z: 0 };
    let alvo = { x: this.proxy.position.x / M - o.x, y: this.proxy.position.y / M - o.y, z: this.proxy.position.z / M - o.z };
    if (this.ima) alvo = imantar(estado.projeto, m, alvo, this.gizmo.axis || 'XYZ');
    alvo.y = Math.max(0, alvo.y);
    this.proxy.position.set((alvo.x + o.x) * M, (alvo.y + o.y) * M, (alvo.z + o.z) * M);
    mudar(() => {
      m.x = Math.round(alvo.x * 10) / 10;
      m.z = Math.round(alvo.z * 10) / 10;
      m.params.elevacao = Math.round(alvo.y * 10) / 10;
    }, { historico: false, oque: 'posicao' });
  }

  sincronizarGizmo() {
    if (!this.gizmo || this.gizmo.dragging) return;
    const m = estado.projeto.modulos.find((x) => x.id === estado.sel);
    if (this.modo === 'maquete' && m && !estado.armado) {
      // setas no centro do móvel
      const d = pecasDoModulo(m, estado.projeto.config).dim;
      const c = localParaPlanta(m, d.w / 2, d.d / 2);
      this.offGizmo = { x: c.x - m.x, y: d.h / 2, z: c.z - m.z };
      this.proxy.position.set(c.x * M, (Number(m.params.elevacao || 0) + d.h / 2) * M, c.z * M);
      if (this.gizmo.object !== this.proxy) this.gizmo.attach(this.proxy);
    } else if (this.gizmo.object) this.gizmo.detach();
    this.sujo = true;
  }

  alternarRealista(v = !this.realista) { this.realista = v; localStorage.setItem('chapa-aberta:realista', v ? '1' : '0'); this.sujo = true; }

  alternarIma(v = !this.ima) { this.ima = v; localStorage.setItem('chapa-aberta:ima', v ? '1' : '0'); }

  // ---------------- câmera ----------------
  enquadrar(rets, manterOrbita = false) {
    if (!this.iniciado) return;
    this.foco = rets || null;
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    const L = this.limites(rets);
    const H = (estado.projeto.planta.peDireito || 2600) * M;
    const alvo = new THREE.Vector3((L[0] + L[2]) / 2 * M, H * 0.45, (L[1] + L[3]) / 2 * M);
    const cam = this.camOrto;
    if (!manterOrbita || !this.enquadradoUmaVez) {
      const de = this.oposta ? new THREE.Vector3(0.65, 1.52, -1) : new THREE.Vector3(-0.47, 1.85, 1);
      cam.position.copy(de.normalize().multiplyScalar(30).add(alvo));
    } else {
      const dir = cam.position.clone().sub(this.ctrl.target).normalize();
      cam.position.copy(dir.multiplyScalar(30).add(alvo));
    }
    cam.lookAt(alvo);
    cam.updateMatrixWorld();
    const caixa = new THREE.Box3();
    for (const x of [L[0], L[2]]) for (const z of [L[1], L[3]]) for (const y of [-0.12, H]) caixa.expandByPoint(new THREE.Vector3(x * M, y, z * M).applyMatrix4(cam.matrixWorldInverse));
    const tam = caixa.getSize(new THREE.Vector3()), centro = caixa.getCenter(new THREE.Vector3());
    const reservaEsq = this.reservaEsquerda?.() || 0, reservaDir = this.reservaDireita?.() || 0;
    const uw = Math.max(200, w - reservaEsq - reservaDir - 60), uh = Math.max(200, h - 90);
    const altura = h * Math.max(tam.x / uw, tam.y / uh);
    // desloca para o centro da área útil (entre os painéis)
    const desloc = ((reservaEsq - reservaDir) / 2) * (altura / h);
    centro.x -= desloc;
    centro.z = 0;
    centro.applyQuaternion(cam.quaternion);
    cam.position.add(centro);
    this.ctrl.target.copy(alvo.add(centro));
    cam.zoom = 1;
    cam.top = altura / 2; cam.bottom = -altura / 2; cam.left = -altura * w / h / 2; cam.right = -cam.left;
    cam.updateProjectionMatrix();
    this.ctrl.update();
    this.enquadradoUmaVez = true;
    this.sujo = true;
  }

  zoom(r) {
    if (this.modo !== 'maquete') return;
    this.camOrto.zoom = clamp(this.camOrto.zoom * r, 0.35, 14);
    this.camOrto.updateProjectionMatrix();
    this.sujo = true;
  }

  definirModo(modo) {
    this.modo = modo;
    this.teclas.clear();
    this.ctrl.enabled = modo === 'maquete';
    this.gFantasma.clear();
    this.sincronizarGizmo();
    if (modo === 'andar' && !this.posicionado) this.irPara(null);
    this.camadas();
    if (modo === 'andar') { this.desenharMapa(); this.canvas.focus(); }
    this.sujo = true;
  }

  alternarCorte(v = !this.cortado) { this.cortado = v; this.camadas(); }
  alternarExistentes(v = !this.existentes) { this.existentes = v; this.camadas(); }
  vistaOposta() { this.oposta = !this.oposta; this.enquadrar(this.foco); }

  // ---------------- andar ----------------
  irPara(nome) {
    const pl = estado.projeto.planta;
    const amb = (pl.ambientes || []).find((a) => a.nome === nome) || this.ambienteInicial();
    let r = amb ? amb.rets.slice().sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0] : this.limites();
    const largo = r[2] - r[0] >= r[3] - r[1];
    const de = largo ? { x: r[0] + (r[2] - r[0]) * 0.2, z: (r[1] + r[3]) / 2 } : { x: (r[0] + r[2]) / 2, z: r[3] - (r[3] - r[1]) * 0.2 };
    const para = largo ? { x: r[2], z: (r[1] + r[3]) / 2 } : { x: (r[0] + r[2]) / 2, z: r[1] };
    if (!this.livre(de.x, de.z)) { de.x = (r[0] + r[2]) / 2; de.z = (r[1] + r[3]) / 2; }
    Object.assign(this.olhar, { x: de.x, z: de.z, yaw: Math.atan2(para.x - de.x, de.z - para.z), pitch: -0.12 });
    this.posicionado = true;
    this.aplicarOlhar();
  }

  ambienteInicial() {
    const pl = estado.projeto.planta;
    return (pl.ambientes || []).find((a) => /cozinha/i.test(a.nome)) || (pl.ambientes || [])[0];
  }

  aplicarOlhar() {
    const o = this.olhar;
    this.camAndar.position.set(o.x * M, OLHO * M, o.z * M);
    this.camAndar.rotation.set(o.pitch, -o.yaw, 0, 'YXZ');
    this.atualizarLocal();
    this.sujo = true;
  }

  atualizarLocal() {
    const o = this.olhar;
    const amb = (estado.projeto.planta.ambientes || []).find((a) => a.rets.some((r) => o.x >= r[0] && o.x <= r[2] && o.z >= r[1] && o.z <= r[3]));
    if (this.hud?.local) this.hud.local.textContent = amb?.nome || '';
    const loc = this.hud?.mapa?.querySelector('#locator');
    if (loc) loc.setAttribute('transform', `translate(${o.x} ${o.z}) rotate(${o.yaw * 180 / Math.PI})`);
  }

  bloqueios() {
    const pr = estado.projeto, pl = pr.planta;
    const chave = JSON.stringify([pl, pr.modulos.map((m) => [m.x, m.z, m.rot, m.params])]);
    if (chave === this.chaveBloq) return this.bloq;
    this.chaveBloq = chave;
    const passa = (a) => a.tipo === 'porta' || a.tipo === 'passagem';
    const b = [];
    for (const w of pl.paredes) b.push(...trechosDaParede(w, pl.aberturas, passa).cheios);
    for (const m of pr.modulos) {
      if (ehAlto(m)) continue;
      b.push(caixaNaPlanta(m, pecasDoModulo(m, pr.config).dim));
    }
    const celulas = (pl.ambientes || []).flatMap((a) => a.rets);
    for (const a of pl.aberturas || []) if (passa(a)) celulas.push(a.ret);
    this.bloq = { b, celulas: celulas.length ? celulas : [this.limites()] };
    return this.bloq;
  }

  livre(x, z) {
    const { b, celulas } = this.bloqueios();
    const dentro = celulas.some((r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
    return dentro && !b.some(([a, c, d, e]) => Math.hypot(Math.max(a - x, 0, x - d), Math.max(c - z, 0, z - e)) < 140);
  }

  andar(dt) {
    const k = (a, b) => Number(this.teclas.has(a) || this.teclas.has(b));
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), r = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    if (!f && !r) return;
    const o = this.olhar;
    const s = dt * 1380 / Math.hypot(r, f);
    const a = (f * Math.sin(o.yaw) + r * Math.cos(o.yaw)) * s, b = (-f * Math.cos(o.yaw) + r * Math.sin(o.yaw)) * s;
    if (this.livre(o.x + a, o.z)) o.x += a;
    if (this.livre(o.x, o.z + b)) o.z += b;
    this.aplicarOlhar();
  }

  tecla(e, desce) {
    if (this.modo !== 'andar') return;
    const t = e.target.tagName;
    if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return;
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) {
      e.preventDefault();
      if (desce) this.teclas.add(e.code); else this.teclas.delete(e.code);
    }
  }

  desenharMapa() {
    const svg = this.hud?.mapa;
    if (!svg) return;
    const pr = estado.projeto;
    const L = this.limites();
    const m = 300;
    svg.setAttribute('viewBox', `${L[0] - m} ${L[1] - m} ${L[2] - L[0] + 2 * m} ${L[3] - L[1] + 2 * m}`);
    const ps = [];
    for (const a of pr.planta.ambientes || []) for (const r of a.rets) ps.push(`<rect x="${r[0]}" y="${r[1]}" width="${r[2] - r[0]}" height="${r[3] - r[1]}" fill="#f3efe6"/>`);
    for (const m2 of pr.modulos) {
      const g = pecasDoModulo(m2, pr.config);
      const bb = caixaNaPlanta(m2, g.dim);
      ps.push(`<rect x="${bb[0]}" y="${bb[1]}" width="${bb[2] - bb[0]}" height="${bb[3] - bb[1]}" fill="${ehAlto(m2) ? 'none' : '#c9a57d'}" stroke="#8a6a45" stroke-width="20" ${ehAlto(m2) ? 'stroke-dasharray="60 40"' : ''}/>`);
    }
    for (const w of pr.planta.paredes) ps.push(`<rect x="${w.ret[0]}" y="${w.ret[1]}" width="${w.ret[2] - w.ret[0]}" height="${w.ret[3] - w.ret[1]}" fill="#536f6b"/>`);
    for (const a of pr.planta.aberturas || []) if (a.tipo !== 'janela') ps.push(`<rect x="${a.ret[0]}" y="${a.ret[1]}" width="${a.ret[2] - a.ret[0]}" height="${a.ret[3] - a.ret[1]}" fill="#f3efe6"/>`);
    ps.push('<g id="locator"><path d="M0 0 -560 -920Q0 -1160 560 -920Z" fill="#00a78e" opacity=".24"/><circle r="240" fill="#007d6c" stroke="#fff" stroke-width="70"/></g>');
    svg.innerHTML = ps.join('');
    this.atualizarLocal();
  }

  // ---------------- ponteiro ----------------
  raioDe(e) {
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.modo === 'andar' ? this.camAndar : this.camOrto);
    return this.ray;
  }

  acertarModulo(e) {
    const ray = this.raioDe(e);
    for (const hit of ray.intersectObjects(this.alvos || [], false)) {
      if (this.cortado && this.modo === 'maquete' && hit.point.y > CORTE + 0.001 && !hit.object.userData.id) continue;
      return { id: hit.object.userData.id, ponto: hit.point };
    }
    return null;
  }

  pontoNoPlano(e, y = 0) {
    const ray = this.raioDe(e);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? { x: p.x / M, z: p.z / M } : null;
  }

  ligarPonteiro() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      c.focus();
      if (this.modo === 'maquete' && this.gizmo?.object && this.gizmo.axis) { this.toque = null; return; }
      this.toque = { x: e.clientX, y: e.clientY, len: 0, id: e.pointerId };
      if (this.modo === 'andar') { try { c.setPointerCapture(e.pointerId); } catch { /* ok */ } return; }
      if (estado.armado) { this.ctrl.enabled = false; return; }
      const hit = this.acertarModulo(e);
      if (hit) {
        const m = estado.projeto.modulos.find((x) => x.id === hit.id);
        const g = pecasDoModulo(m, estado.projeto.config);
        const elev = Number(m.params.elevacao || 0) * M;
        const p = this.pontoNoPlano(e, elev);
        const centro = localParaPlanta(m, g.dim.w / 2, g.dim.d / 2);
        this.arraste = { id: m.id, dx: centro.x - (p?.x ?? centro.x), dz: centro.z - (p?.z ?? centro.z), elev, moveu: false };
        this.ctrl.enabled = false;
        try { c.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
        if (estado.sel !== m.id) { estado.sel = m.id; notificar('selecao'); }
      }
    }, { capture: true });
    c.addEventListener('pointermove', (e) => {
      const t = this.toque;
      if (t && t.id === e.pointerId) { t.len += Math.hypot(e.clientX - t.x, e.clientY - t.y); }
      if (this.modo === 'andar') {
        if (t && t.id === e.pointerId) {
          this.olhar.yaw += (e.clientX - t.x) * 0.005;
          this.olhar.pitch = clamp(this.olhar.pitch - (e.clientY - t.y) * 0.005, -1.38, 1.38);
          t.x = e.clientX; t.y = e.clientY;
          this.aplicarOlhar();
        }
        return;
      }
      if (t && t.id === e.pointerId) { t.x = e.clientX; t.y = e.clientY; }
      if (estado.armado) { this.mostrarFantasma(e); return; }
      const a = this.arraste;
      if (a) {
        if (!a.moveu && (t?.len || 0) < 4) return;
        if (!a.moveu) { marcarHistorico(); a.moveu = true; }
        const p = this.pontoNoPlano(e, a.elev);
        if (!p) return;
        const m = estado.projeto.modulos.find((x) => x.id === a.id);
        mudar(() => posicionar(m, { x: p.x + a.dx, z: p.z + a.dz }, e.altKey), { historico: false, oque: 'posicao' });
        return;
      }
      if (!t) {
        const hit = this.acertarModulo(e);
        c.style.cursor = hit ? 'pointer' : 'grab';
      }
    });
    const fim = (e) => {
      if (this.usouGizmo) { this.usouGizmo = false; this.toque = null; this.arraste = null; return; }
      const t = this.toque, a = this.arraste;
      this.toque = null; this.arraste = null;
      if (this.modo === 'maquete') this.ctrl.enabled = true;
      try { c.releasePointerCapture(e.pointerId); } catch { /* ok */ }
      if (!t) return;
      const clique = t.len < 5;
      if (a) { if (a.moveu) notificar('tudo'); return; }
      if (!clique) return;
      if (this.modo === 'maquete' && estado.armado) { this.inserir(e); return; }
      const hit = this.acertarModulo(e);
      const novo = hit ? hit.id : null;
      if (novo !== estado.sel) { estado.sel = novo; notificar('selecao'); }
    };
    c.addEventListener('pointerup', fim);
    c.addEventListener('pointercancel', () => { this.toque = null; this.arraste = null; if (this.modo === 'maquete') this.ctrl.enabled = true; });
    c.addEventListener('pointerleave', () => { if (estado.armado) { this.gFantasma.clear(); this.sujo = true; } });
  }

  mostrarFantasma(e) {
    const m = criarModulo(estado.armado);
    m.id = '__fantasma';
    const elev = Number(m.params.elevacao || 0) * M;
    const p = this.pontoNoPlano(e, elev);
    if (!p) return;
    posicionar(m, p, e.altKey);
    this.gFantasma.clear();
    this.gFantasma.add(this.grupoDoModulo(m, true).grupo);
    this.sujo = true;
  }

  inserir(e) {
    const m = criarModulo(estado.armado);
    const p = this.pontoNoPlano(e, Number(m.params.elevacao || 0) * M);
    if (!p) return;
    estado.sel = m.id;
    if (!e.shiftKey) { estado.armado = null; this.gFantasma.clear(); }
    mudar((pr) => { posicionar(m, p, e.altKey, pr); ajustarNaParede(pr, m); pr.modulos.push(m); });
    notificar('armado');
  }

  atualizarRotulo(cam) {
    const el = this.hud?.rotulo;
    if (!el) return;
    const s = this.selG;
    if (!s || this.modo === 'planta') { el.hidden = true; return; }
    const m = estado.projeto.modulos.find((x) => x.id === s.m.id);
    if (!m) { el.hidden = true; return; }
    const g = s.g;
    const topo = localParaPlanta(m, g.dim.w / 2, g.dim.d / 2);
    const v = new THREE.Vector3(topo.x * M, (Number(m.params.elevacao || 0) + g.dim.h) * M + 0.05, topo.z * M).project(cam);
    if (v.z > 1 || v.z < -1) { el.hidden = true; return; }
    const r = this.canvas.getBoundingClientRect();
    el.hidden = false;
    el.style.left = `${(v.x + 1) / 2 * r.width}px`;
    el.style.top = `${(1 - v.y) / 2 * r.height}px`;
    const el0 = Number(m.params.elevacao || 0);
    el.innerHTML = `<b>${m.nome.replace(/[<&]/g, '')}</b><span>${fmt(g.dim.w)} × ${fmt(g.dim.h)} × ${fmt(g.dim.d)} mm${el0 ? ` · ${fmt(el0)}–${fmt(el0 + g.dim.h)} do chão` : ''}</span>`;
  }

  png() { this.desenhar(); return this.canvas.toDataURL('image/png'); }
}
