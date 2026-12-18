// Vista 3D (three.js). Unidades da cena em metros.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { estado, notificar } from './estado.js';
import { pecasDoModulo } from '../core/projeto.js';

const M = 0.001;

export class Vista3D {
  constructor(el) {
    this.el = el;
    this.iniciado = false;
    this.paredesTransparentes = true;
  }

  iniciar() {
    if (this.iniciado) return;
    this.iniciado = true;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.el.appendChild(r.domElement);
    this.renderer = r;
    this.cena = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    this.camera.position.set(3, 4, 6);
    this.ctrl = new OrbitControls(this.camera, r.domElement);
    this.ctrl.enableDamping = false;
    this.ctrl.addEventListener('change', () => this.desenhar());
    this.cena.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.6));
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.position.set(4, 8, 3);
    this.cena.add(sol);
    const sol2 = new THREE.DirectionalLight(0xffffff, 0.6);
    sol2.position.set(-5, 3, -4);
    this.cena.add(sol2);
    this.grupoPlanta = new THREE.Group();
    this.grupoModulos = new THREE.Group();
    this.cena.add(this.grupoPlanta, this.grupoModulos);
    this.ray = new THREE.Raycaster();
    let inicio = null;
    r.domElement.addEventListener('pointerdown', (e) => { inicio = { x: e.clientX, y: e.clientY }; });
    r.domElement.addEventListener('pointerup', (e) => {
      if (!inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 4) return;
      this.clicar(e);
    });
    new ResizeObserver(() => this.redimensionar()).observe(this.el);
    this.redimensionar();
  }

  redimensionar() {
    if (!this.iniciado) return;
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.desenhar();
  }

  desenhar() { if (this.iniciado) this.renderer.render(this.cena, this.camera); }

  limpar(g) {
    for (const o of [...g.children]) {
      g.remove(o);
      o.traverse((x) => { x.geometry?.dispose(); if (x.material && !x.material.compartilhado) x.material.dispose?.(); });
    }
  }

  construirPlanta() {
    const pr = estado.projeto;
    const { planta } = pr;
    this.limpar(this.grupoPlanta);
    const H = planta.peDireito || 2600;
    const matParede = new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: 0.95, transparent: this.paredesTransparentes, opacity: this.paredesTransparentes ? 0.35 : 1, depthWrite: !this.paredesTransparentes });
    const matPiso = new THREE.MeshStandardMaterial({ color: 0xd9cdbb, roughness: 1 });
    const matVidro = new THREE.MeshStandardMaterial({ color: 0x9cc8e0, transparent: true, opacity: 0.35, depthWrite: false });
    const matRebaixo = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
    const caixa = (x0, y0, z0, x1, y1, z1, mat) => {
      if (x1 - x0 < 0.5 || y1 - y0 < 0.5 || z1 - z0 < 0.5) return;
      const ms = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * M, (y1 - y0) * M, (z1 - z0) * M), mat);
      ms.position.set((x0 + x1) / 2 * M, (y0 + y1) / 2 * M, (z0 + z1) / 2 * M);
      this.grupoPlanta.add(ms);
      return ms;
    };
    for (const amb of planta.ambientes || []) for (const r of amb.rets) caixa(r[0], -20, r[1], r[2], 0, r[3], matPiso);
    if (!(planta.ambientes || []).length) {
      const xs = planta.paredes.flatMap((w) => [w.ret[0], w.ret[2]]), zs = planta.paredes.flatMap((w) => [w.ret[1], w.ret[3]]);
      caixa(Math.min(...xs), -20, Math.min(...zs), Math.max(...xs), 0, Math.max(...zs), matPiso);
    }
    for (const w of planta.paredes) {
      const [x0, z0, x1, z1] = w.ret;
      const eixoX = (x1 - x0) >= (z1 - z0);
      const vaos = [];
      for (const a of planta.aberturas || []) {
        const r = a.ret;
        const ix0 = Math.max(x0, r[0]), ix1 = Math.min(x1, r[2]), iz0 = Math.max(z0, r[1]), iz1 = Math.min(z1, r[3]);
        if (ix1 - ix0 < 1 || iz1 - iz0 < 1) continue;
        vaos.push({ a: eixoX ? ix0 : iz0, b: eixoX ? ix1 : iz1, ab: a });
      }
      vaos.sort((p, q) => p.a - q.a);
      const ini = eixoX ? x0 : z0, fim = eixoX ? x1 : z1;
      const trecho = (a, b, y0, y1, mat = matParede) => eixoX ? caixa(a, y0, z0, b, y1, z1, mat) : caixa(x0, y0, a, x1, y1, b, mat);
      let cur = ini;
      for (const v of vaos) {
        if (v.a > cur) trecho(cur, v.a, 0, H);
        const pe = v.ab.peitoril || 0, topo = pe + (v.ab.altura || H);
        if (pe > 0) trecho(v.a, v.b, 0, pe);
        if (topo < H) trecho(v.a, v.b, topo, H);
        if (v.ab.tipo === 'janela') {
          const meio = eixoX ? (z0 + z1) / 2 : (x0 + x1) / 2;
          if (eixoX) caixa(v.a, pe, meio - 4, v.b, topo, meio + 4, matVidro); else caixa(meio - 4, pe, v.a, meio + 4, topo, v.b, matVidro);
        }
        cur = Math.max(cur, v.b);
      }
      if (cur < fim) trecho(cur, fim, 0, H);
    }
    for (const rb of planta.rebaixos || []) for (const r of rb.rets) caixa(r[0], rb.altura, r[1], r[2], H, r[3], matRebaixo);
  }

  construirModulos() {
    const pr = estado.projeto;
    this.limpar(this.grupoModulos);
    this.alvos = [];
    const mats = {};
    const matDe = (id) => {
      if (!mats[id]) {
        const c = pr.config.chapas[id]?.cor || '#dddddd';
        mats[id] = new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.7, metalness: 0 });
      }
      return mats[id];
    };
    const linha = new THREE.LineBasicMaterial({ color: 0x5b5046 });
    const linhaSel = new THREE.LineBasicMaterial({ color: 0x1f6feb });
    for (const m of pr.modulos) {
      const g = pecasDoModulo(m, pr.config);
      const grupo = new THREE.Group();
      grupo.position.set(m.x * M, Number(m.params.elevacao || 0) * M, m.z * M);
      grupo.rotation.y = (m.rot || 0) * Math.PI / 180;
      grupo.userData.id = m.id;
      const sel = m.id === estado.sel;
      if (g.espaco || g.erro) {
        const geo = new THREE.BoxGeometry(g.dim.w * M, g.dim.h * M, g.dim.d * M);
        const ms = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: g.erro ? 0xe57373 : 0x9e9e9e, transparent: true, opacity: 0.25, depthWrite: false }));
        ms.position.set(g.dim.w / 2 * M, g.dim.h / 2 * M, g.dim.d / 2 * M);
        ms.userData.id = m.id;
        grupo.add(ms);
        const ed = new THREE.LineSegments(new THREE.EdgesGeometry(geo), sel ? linhaSel : linha);
        ed.position.copy(ms.position);
        grupo.add(ed);
        this.alvos.push(ms);
      }
      for (const p of g.pecas) {
        const b = p.box;
        const geo = new THREE.BoxGeometry(b.w * M, b.h * M, b.d * M);
        const ms = new THREE.Mesh(geo, matDe(p.material));
        ms.position.set((b.x + b.w / 2) * M, (b.y + b.h / 2) * M, (b.z + b.d / 2) * M);
        ms.userData.id = m.id;
        grupo.add(ms);
        const ed = new THREE.LineSegments(new THREE.EdgesGeometry(geo), sel ? linhaSel : linha);
        ed.position.copy(ms.position);
        grupo.add(ed);
        this.alvos.push(ms);
      }
      // tampo de pedra ilustrativo nos balcões com travessas (não entra na lista de corte)
      const p = m.params;
      if (!g.erro && p.tipo !== 'painel' && p.tipo !== 'espaco' && p.topo === 'travessas') {
        const esp = 30, balanco = 20;
        const geo = new THREE.BoxGeometry(g.dim.w * M, esp * M, (g.dim.d + balanco) * M);
        const ms = new THREE.Mesh(geo, this.matPedra ||= new THREE.MeshStandardMaterial({ color: 0x8e8a84, roughness: 0.4 }));
        ms.material.compartilhado = true;
        ms.position.set(g.dim.w / 2 * M, (g.dim.h + esp / 2) * M, (g.dim.d + balanco) / 2 * M);
        ms.userData.id = m.id;
        grupo.add(ms);
        this.alvos.push(ms);
      }
      this.grupoModulos.add(grupo);
    }
    this.desenhar();
  }

  atualizar(oque) {
    if (!this.iniciado) return;
    if (oque === 'projeto' || oque === 'planta' || oque === 'tudo' || !this.plantaFeita) { this.construirPlanta(); this.plantaFeita = true; }
    this.construirModulos();
    if (!this.enquadrado) { this.enquadrar(); this.enquadrado = true; }
  }

  enquadrar(rets) {
    const pr = estado.projeto;
    const rs = rets || pr.planta.paredes.map((w) => w.ret);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of rs) { x0 = Math.min(x0, r[0]); z0 = Math.min(z0, r[1]); x1 = Math.max(x1, r[2]); z1 = Math.max(z1, r[3]); }
    const cx = (x0 + x1) / 2 * M, cz = (z0 + z1) / 2 * M;
    const tam = Math.max(x1 - x0, z1 - z0, 2000) * M;
    this.ctrl.target.set(cx, 0.9, cz);
    this.camera.position.set(cx + tam * 0.7, tam * 1.1 + 1.6, cz + tam * 1.5);
    this.ctrl.update();
    this.desenhar();
  }

  clicar(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const hit = this.ray.intersectObjects(this.alvos || [], false)[0];
    estado.sel = hit ? hit.object.userData.id : null;
    notificar('selecao');
  }

  png() {
    this.desenhar();
    return this.renderer.domElement.toDataURL('image/png');
  }
}
