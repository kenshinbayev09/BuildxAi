// Шағын экран: ағымдағы кезең материалының 3D үлгісі (кірпіш, газоблок, арматура, бетон, терезе…)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const M = (c, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...x });

function canvasTex(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const noise = (g, w, h, base, dots, col, r = 2) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < dots; i++) { g.fillStyle = col; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * r + 0.4, 0, Math.PI * 2); g.fill(); } };

const MODELS = {
  soil() {
    const g = new THREE.Group();
    const tex = canvasTex((c, w, h) => noise(c, w, h, '#7a5536', 900, 'rgba(40,25,10,.6)', 2.5));
    const pile = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.1, 24, 4), M(0xffffff, { map: tex, roughness: 1 }));
    pile.position.y = 0.2; g.add(pile);
    for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + Math.random() * 0.08), M(0x8d877e)); s.position.set((Math.random() - 0.5) * 2, -0.3, (Math.random() - 0.5) * 2); g.add(s); }
    return g;
  },
  rebar() {
    const g = new THREE.Group(), mat = M(0x8a4b2c, { metalness: 0.7, roughness: 0.45 }), geos = [];
    for (let k = 0; k < 7; k++) {
      const x = (k % 4) * 0.22 - 0.33, y = Math.floor(k / 4) * 0.2;
      geos.push(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 10).rotateZ(Math.PI / 2).translate(0, y, x));
      for (let r = -1.2; r <= 1.2; r += 0.12) geos.push(new THREE.TorusGeometry(0.065, 0.012, 4, 10).rotateY(Math.PI / 2).rotateX(0.4).translate(r, y, x));
    }
    g.add(new THREE.Mesh(mergeGeometries(geos), mat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 1.1), M(0x222222)));
    return g;
  },
  concrete() {
    const g = new THREE.Group();
    const tex = canvasTex((c, w, h) => { noise(c, w, h, '#a9a69e', 1400, 'rgba(70,70,70,.35)', 1.6); for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); } });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), M(0xffffff, { map: tex, roughness: 0.95 })));
    const bar = M(0x8a4b2c, { metalness: 0.6 });
    [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]].forEach(([x, z]) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8), bar); r.position.set(x, 1.0, z); g.add(r); });
    return g;
  },
  brick() {
    const g = new THREE.Group();
    const tex = canvasTex((c, w, h) => noise(c, w, h, '#b4512f', 500, 'rgba(90,30,10,.45)', 2));
    const mat = M(0xffffff, { map: tex, roughness: 0.9 });
    const rows = [[0, 0], [1.3, 0], [0.65, 0.52], [-0.65, 0.52], [1.95, 0.52]];
    rows.forEach(([x, y]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.46, 0.6), mat); b.position.set(x - 0.65, y - 0.2, 0); g.add(b); });
    const mortar = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.06, 0.58), M(0xd9d2c3)); mortar.position.set(0, 0.06, 0); g.add(mortar);
    return g;
  },
  block() {
    const g = new THREE.Group();
    const tex = canvasTex((c, w, h) => noise(c, w, h, '#ecebe4', 2200, 'rgba(120,120,110,.5)', 1.8));
    const mat = M(0xffffff, { map: tex, roughness: 1 });
    const a = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 0.9), mat); a.position.y = 0.4; g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 0.9), mat); b.position.set(0.3, -0.4, 0); g.add(b);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.92), M(0xbdbab0)); grip.position.set(0, 0.78, 0); g.add(grip);
    return g;
  },
  roof() {
    const geo = new THREE.PlaneGeometry(2.6, 1.8, 60, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.06);
    geo.computeVertexNormals(); geo.rotateX(-Math.PI / 2.6);
    return new THREE.Mesh(geo, M(0x2f3a33, { metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide }));
  },
  window() {
    const g = new THREE.Group(), fr = M(0xf4f5f2, { roughness: 0.4 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x5b8fae, metalness: 0.1, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.6, transparent: true, opacity: 0.85 });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.0, 0.06), glass));
    [[0, 1.05, 1.98, 0.12], [0, -1.05, 1.98, 0.12], [-0.95, 0, 0.12, 2.2], [0.95, 0, 0.12, 2.2], [0, 0, 0.08, 2.0], [0, 0.4, 1.8, 0.08]].forEach(([x, y, w, h]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), fr); m.position.set(x, y, 0); g.add(m); });
    return g;
  },
  pipes() {
    const g = new THREE.Group();
    [[0x2f7fd0, -0.5], [0xd0472f, 0], [0xe8c22c, 0.5]].forEach(([c, x]) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 16), M(c, { roughness: 0.4 })); p.position.x = x; g.add(p);
      const e = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.14, 10, 16, Math.PI / 2), M(c, { roughness: 0.4 })); e.position.set(x + 0.3, 1.1, 0); e.rotation.z = Math.PI / 2; g.add(e);
    });
    return g;
  },
  finish() {
    const g = new THREE.Group();
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.55, 1.0, 24), M(0xf2f4f2, { metalness: 0.3, roughness: 0.4 })); g.add(can);
    const paint = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.05, 24), M(0x22c55e, { roughness: 0.2 })); paint.position.y = 0.48; g.add(paint);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.61, 0.56, 0.4, 24, 1, true), M(0x22c55e)); g.add(label);
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 16).rotateZ(Math.PI / 2), M(0xeeeeee, { roughness: 1 })); roller.position.set(1.0, 0.1, 0.3); g.add(roller);
    return g;
  },
  plants() {
    const g = new THREE.Group();
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.15, 32), M(0x4f9a4a, { roughness: 1 })); lawn.position.y = -0.7; g.add(lawn);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.0, 8), M(0x5b3e28)); trunk.position.y = -0.15; g.add(trunk);
    [0.55, 0.95].forEach((y, i) => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.6 - i * 0.18, 0.8, 10), M(i ? 0x3fa55a : 0x2f8a45)); c.position.y = y; g.add(c); });
    return g;
  },
};

export class MiniViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    try { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; } catch { /* шағылыссыз */ }
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x223322, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(3, 5, 4); this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    this.camera.position.set(3.2, 2.2, 4.2); this.camera.lookAt(0, 0, 0);
    this.holder = new THREE.Group(); this.scene.add(this.holder);
    this.kind = null; this.cache = {};
    this.clock = new THREE.Clock();
    const loop = () => { this.render(); requestAnimationFrame(loop); };
    loop();
  }
  show(kind) {
    if (kind === this.kind) return;
    this.kind = kind;
    this.holder.clear();
    if (!kind || !MODELS[kind]) return;
    if (!this.cache[kind]) this.cache[kind] = MODELS[kind]();
    this.holder.add(this.cache[kind]);
    this.holder.scale.setScalar(0.01);
  }
  render() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    const dt = Math.min(0.05, this.clock.getDelta());
    this.holder.rotation.y += dt * 0.7;
    const s = this.holder.scale.x; if (s < 1) this.holder.scale.setScalar(Math.min(1, s + dt * 3.5));
    this.renderer.render(this.scene, this.camera);
  }
}
