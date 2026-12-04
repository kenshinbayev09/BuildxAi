// Қызылорданың стильдендірілген 3D-макеті: көпірі бар Сырдария (толқындар, қайықтар), пойызы бар темір жол,
// кварталдар, саябақтар, орталық алаң, көліктер, көше шамдары және құрылысқа бос учаскелер.
// Бұл дәл карта емес — құрылыс орнын таңдауға арналған көрнекі макет.
import * as THREE from 'three';
import { buildingCard, LEFT_BANK } from './facts.js';
import { waterMaterial, planarUV, makeLamps, setNightLamps, carGeometry, makeCarLights } from './env.js';

const COLS = 7, ROWS = 5, CELL = 80, LOT = 64;
export const CITY = { COLS, ROWS, CELL, LOT };

const rngF = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const cellPos = (i, j) => new THREE.Vector3((i - (COLS - 1) / 2) * CELL, 0, (j - (ROWS - 1) / 2) * CELL);

// Бос учаскелер: ұяшық, учаске өлшемі, ұсынылатын түр
export const LOTS = [
  { i: 2, j: 2, W: 20, L: 25, type: 'house',   name: 'Учаске 1' },
  { i: 4, j: 1, W: 46, L: 22, type: 'complex', name: 'Учаске 2' },
  { i: 5, j: 3, W: 40, L: 40, type: 'tower',   name: 'Учаске 3' },
  { i: 1, j: 3, W: 30, L: 30, type: 'house',   name: 'Учаске 4' },
  { i: 0, j: 1, W: 50, L: 30, type: 'complex', name: 'Учаске 5' },
  { i: 6, j: 2, W: 36, L: 36, type: 'tower',   name: 'Учаске 6' },
  { i: -1, j: -1, W: 40, L: 40, type: 'complex', name: 'Сол жағалау 1', kind: 'Сырдарияның сол жағалауы', lb: true, at: [-110, 440] },
  { i: -1, j: -1, W: 44, L: 30, type: 'tower',   name: 'Сол жағалау 2', kind: 'Сырдарияның сол жағалауы', lb: true, at: [110, 440] },
].map(l => ({ ...l, pos: l.at ? new THREE.Vector3(l.at[0], 0, l.at[1]) : cellPos(l.i, l.j) }));

const at = (m, x, y, z) => { m.position.set(x, y, z); m.receiveShadow = true; return m; };
const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

// Көппәтерлі үйлердің терезелері: күндізгі карта + түнде жанатын терезелер
function windowTextures() {
  const mk = () => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; return [c, c.getContext('2d')]; };
  const [c1, g] = mk(), [c2, e] = mk();
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 256); e.fillStyle = '#000'; e.fillRect(0, 0, 128, 256);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 10; y < 256; y += 21) for (let x = 8; x < 128; x += 20) {
    g.fillStyle = '#d6d2ca'; g.fillRect(x - 1.5, y - 1.5, 15, 15);
    g.fillStyle = '#41535c'; g.fillRect(x, y, 12, 12);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 5, 12);
    if (rnd() < 0.4) { e.fillStyle = ['#ffd38a', '#ffe7b5', '#fff3d6', '#ffc46b'][Math.floor(rnd() * 4)]; e.fillRect(x, y, 12, 12); }
  }
  const t = (c) => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  return { map: t(c1), emissive: t(c2) };
}
// Жеке үйдің қабырғасы: екі терезе + цоколь
function houseTextures() {
  const mk = () => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; return [c, c.getContext('2d')]; };
  const [c1, g] = mk(), [c2, e] = mk();
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#9d958a'; g.fillRect(0, 52, 128, 12);
  e.fillStyle = '#000'; e.fillRect(0, 0, 128, 64);
  [[22, 18], [78, 18]].forEach(([x, y], k) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(x - 3, y - 3, 34, 28); g.fillStyle = '#3e5059'; g.fillRect(x, y, 28, 22);
    g.fillStyle = '#e9e4da'; g.fillRect(x + 13, y, 2, 22);
    if (k === 0) { e.fillStyle = '#ffd38a'; e.fillRect(x, y, 28, 22); }
  });
  const t = (c) => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return x; };
  return { map: t(c1), emissive: t(c2) };
}
function labelSprite(text, sub) {
  // Анық қара қалың жазу, фонсыз, ақ жиекпен
  const c = document.createElement('canvas'); c.width = 1024; c.height = 300;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.lineJoin = 'round';
  const line = (t, y, size, fill, weight = 800) => {
    g.font = `${weight} ${size}px Inter, "Segoe UI", system-ui, sans-serif`;
    g.lineWidth = size * 0.22; g.strokeStyle = 'rgba(255,255,255,0.92)'; g.strokeText(t, 512, y);
    g.fillStyle = fill; g.fillText(t, 512, y);
  };
  line(text, 130, 110, '#0a0a0a'); line(sub, 245, 72, '#2b2f2c', 700);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, transparent: true, opacity: 0.92, toneMapped: false }));
  s.scale.set(36, 10.5, 1); s.renderOrder = 10; s.userData.isLabel = true; return s;
}
function ribbon(pts, width, y, mat) {
  const pos = [], idx = [];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    const t = b.clone().sub(a).normalize(), n = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(width / 2);
    const p = pts[k];
    pos.push(p.x + n.x, y, p.z + n.z, p.x - n.x, y, p.z - n.z);
    if (k < pts.length - 1) { const i = k * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

export class City {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.cars = []; this.lotHits = []; this.markers = []; this.ghost = []; this.focus = 0; this.focusT = 0; this.buildingHits = []; this.labels = []; this.night = -1;
    this.lots = LOTS; this.fogMul = 1; this.cloudScale = 1; this.isReal = false; this.bounds = { R: 400 };
    const rnd = rngF(7);
    const G = this.group;
    const ext = { x: (COLS / 2) * CELL, z: (ROWS / 2) * CELL };
    this.ext = ext;

    // Жер (дала), кварталдар негізі, көшелер
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1400).rotateX(-Math.PI / 2), M(0x8c8a5e));
    ground.position.set(0, -0.35, 40); ground.receiveShadow = true; G.add(ground);
    const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(ext.x * 2 + 40, ext.z * 2 + 40).rotateX(-Math.PI / 2), M(0x26292a));
    asphalt.position.y = -0.3; asphalt.receiveShadow = true; G.add(asphalt);

    // Көше белгілері
    const dashes = [];
    for (let j = 0; j <= ROWS; j++) for (let x = -ext.x - 15; x < ext.x + 15; x += 9) dashes.push([x, (j - ROWS / 2) * CELL, 0]);
    for (let i = 0; i <= COLS; i++) for (let z = -ext.z - 15; z < ext.z + 15; z += 9) dashes.push([(i - COLS / 2) * CELL, z, 1]);
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.05, 0.35), M(0xe9e4d4), dashes.length);
    const o = new THREE.Object3D();
    dashes.forEach(([x, z, r], k) => { o.position.set(x, -0.27, z); o.rotation.set(0, r ? Math.PI / 2 : 0, 0); o.updateMatrix(); dash.setMatrixAt(k, o.matrix); });
    G.add(dash);

    // Кварталдар
    const houses = [], roofs = [], blocks = [], trees = [];
    const center = { i: 3, j: 2 }, parks = [[3, 3], [5, 0], [1, 0]];
    const isLot = (i, j) => LOTS.some(l => l.i === i && l.j === j);
    const plateMat = M(0xcfc8b6), lotMat = M(0xc2a676);
    for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
      const c = cellPos(i, j);
      const lot = isLot(i, j);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(LOT + 4, 0.3, LOT + 4).translate(0, -0.15, 0), lot ? lotMat : plateMat);
      plate.position.set(c.x, -0.17, c.z); plate.receiveShadow = true; G.add(plate);
      if (lot) continue;
      if (i === center.i && j === center.j) { this.buildCenter(c); continue; }
      if (i === 5 && j === 4) { this.buildMall(c); continue; }
      if (i === 1 && j === 1) { this.buildTheatre(c); continue; }
      if (i === 6 && j === 0) { this.buildUniversity(c); continue; }
      if (parks.some(([a, b]) => a === i && b === j)) {
        for (let k = 0; k < 46; k++) trees.push([c.x + (rnd() - 0.5) * (LOT - 6), c.z + (rnd() - 0.5) * (LOT - 6), 0.8 + rnd() * 0.7]);
        const pond = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.2, 28), M(0x2c7d8f, { roughness: 0.1, metalness: 0.3 }));
        pond.position.set(c.x + 8, 0.05, c.z - 6); G.add(pond);
        G.add(at(new THREE.Mesh(new THREE.BoxGeometry(LOT, 0.06, 3), M(0xe2dccb)), c.x, 0.04, c.z + 14));
        continue;
      }
      const r = rnd();
      if (r < 0.4) { // жеке үйлер
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
          const w = 9 + rnd() * 4, d = 8 + rnd() * 3, h = 3.5 + rnd() * 3.5;
          const x = c.x - 20 + a * 20 + (rnd() - 0.5) * 3, z = c.z - 20 + b * 20 + (rnd() - 0.5) * 3;
          houses.push([x, z, w, h, d, [0xe8dcc2, 0xf3efe6, 0xd9a47c, 0xc9c1ad][Math.floor(rnd() * 4)]]);
          roofs.push([x, z, w, h, d, [0x7a3b2a, 0x3d4a41, 0x5a5550][Math.floor(rnd() * 3)]]);
          if (rnd() < 0.7) trees.push([x + w / 2 + 2.5, z + (rnd() - 0.5) * 6, 0.7 + rnd() * 0.4]);
        }
      } else if (r < 0.82) { // көпқабатты үйлер
        const n = 2 + Math.floor(rnd() * 2);
        for (let k = 0; k < n; k++) {
          const along = rnd() < 0.5, h = (5 + Math.floor(rnd() * 5)) * 3;
          const w = along ? 46 : 13, d = along ? 13 : 40;
          const x = c.x + (along ? 0 : -20 + k * 20), z = c.z + (along ? -20 + k * 20 : 0);
          blocks.push([x, z, w, h, d, [0xe9e4d8, 0xd6dde0, 0xe8d6b9, 0xcfd8cf][Math.floor(rnd() * 4)]]);
        }
        for (let k = 0; k < 8; k++) trees.push([c.x + (rnd() - 0.5) * 56, c.z + (rnd() - 0.5) * 56, 0.7]);
      } else { // биік үйлер
        blocks.push([c.x - 12, c.z - 8, 18, 45 + rnd() * 40, 18, 0x9fc3cf]);
        blocks.push([c.x + 14, c.z + 12, 16, 30 + rnd() * 25, 16, 0xb7cdd6]);
        blocks.push([c.x, c.z + 22, 50, 6, 14, 0xd8d3c6]);
      }
    }

    // Сол жағалау: биік үйлері бар жаңа шағынаудан, көпірден жол
    const lbz = ext.z + 230;
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(14, 0.3, 260), M(0x26292a)), 0, -0.32, lbz + 20));
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(620, 0.3, 14), M(0x26292a)), 0, -0.31, lbz + 90));
    [[-250, lbz - 20], [-190, lbz + 30], [250, lbz - 20], [200, lbz + 40], [-300, lbz + 130], [300, lbz + 140], [-150, lbz + 140], [160, lbz + 150]].forEach(([x, z], k) => {
      blocks.push([x, z, 18, 36 + (k % 4) * 9, 18, [0xdfe7ea, 0xe9e1cf, 0xd2dee0][k % 3]]);
      blocks.push([x + 22, z, 12, 24, 30, 0xe9e4d8]);
      for (let q = 0; q < 4; q++) trees.push([x - 14 + q * 9, z + 20, 0.8]);
    });
    LOTS.filter(l => l.lb).forEach(l => G.add(at(new THREE.Mesh(new THREE.BoxGeometry(LOT + 4, 0.3, LOT + 4).translate(0, -0.15, 0), lotMat), l.pos.x, -0.17, l.pos.z)));

    const inst = (geo, mat, list, fn) => {
      this.ghost.push(mat);
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, k) => { fn(o, it); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, new THREE.Color(it[5] ?? 0xffffff)); });
      m.castShadow = m.receiveShadow = true; G.add(m); return m;
    };
    const ht = houseTextures();
    this.houseMat = M(0xffffff, { map: ht.map, emissiveMap: ht.emissive, emissive: 0xffffff, emissiveIntensity: 0 });
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.houseMat, houses, (o, [x, z, w, h, d]) => { o.position.set(x, 0, z); o.rotation.set(0, 0, 0); o.scale.set(w, h, d); });
    inst(new THREE.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), M(0xffffff), roofs, (o, [x, z, w, h, d]) => { o.position.set(x, h, z); o.rotation.set(0, 0, 0); o.scale.set(w, Math.min(w, d) * 0.35, d); });
    const wt = windowTextures();
    this.blockMat = M(0xffffff, { map: wt.map, emissiveMap: wt.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6 });
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.blockMat, blocks, (o, [x, z, w, h, d]) => { o.position.set(x, 0, z); o.rotation.set(0, 0, 0); o.scale.set(w, h, d); });
    // Шатыр парапеттері және техникалық қабаттар
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), M(0x6b706c), blocks, (o, [x, z, w, h, d]) => { o.position.set(x, h, z); o.scale.set(w * 0.35, 2.2, d * 0.35); });
    inst(new THREE.CylinderGeometry(0.25, 0.3, 2.4, 6).translate(0, 1.2, 0), M(0x5b3e28), trees.map(t => [...t, , , 0x5b3e28]), (o, [x, z, s]) => { o.position.set(x, 0, z); o.scale.setScalar(s); });
    inst(new THREE.IcosahedronGeometry(2.2, 0).translate(0, 3.6, 0), M(0xffffff), trees.map((t, k) => [...t, , , k % 2 ? 0x2f8a45 : 0x4a9a3c]), (o, [x, z, s]) => { o.position.set(x, 0, z); o.scale.setScalar(s); });

    this.buildRiver(ext);
    this.buildRail(ext);
    this.buildStation(ext);
    this.buildArena(ext);
    this.buildCars(ext, rnd);
    this.buildLots();
    this.buildLamps(ext);
  }

  buildMall(c) {
    const G = this.group;
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x4d7f9c, metalness: 0.2, roughness: 0.04, clearcoat: 1, envMapIntensity: 2.4 });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(c.x + x, y, c.z + z); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    add(new THREE.BoxGeometry(56, 14, 36).translate(0, 7, 0), M(0xeceae4), 0, 0, -6);
    add(new THREE.BoxGeometry(40, 10, 0.4).translate(0, 5, 0), glass, 0, 2, 12.3);
    add(new THREE.BoxGeometry(56.4, 1.2, 36.4).translate(0, 0.6, 0), M(0x22c55e), 0, 13.4, -6);
    add(new THREE.CylinderGeometry(8, 8, 3, 28).translate(0, 1.5, 0), glass, 10, 14.6, -8);
    add(new THREE.BoxGeometry(60, 0.1, 18), M(0x3a3d3e), 0, 0.05, 22);
    const sign = labelSprite('Aray City Mall', 'СОО · басыңыз'); sign.position.set(c.x, 26, c.z); G.add(sign); this.labels.push(sign);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(56, 16, 36).translate(0, 8, 0), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(c.x, 0, c.z - 6);
    hit.userData.info = buildingCard({ name: 'Aray City Mall', cat: 'mall', height: 15, levels: 3, footprint: 56 * 36 });
    hit.userData.info.title += ' (макет)';
    G.add(hit); this.buildingHits.push(hit);
  }

  // Қосымша белгілі ғимараттар (макет, орны шартты) — басқанда карточка ашылады
  landmark(G, info, x, z, w, h, d, label, sub = 'макет · басыңыз') {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, 0, z); hit.userData.info = info; info.title += ' (макет, орны шартты)'; info.rows = info.rows.map(([k, v]) => [k, String(v).replace(' (OSM)', ' (макет)')]);
    G.add(hit); this.buildingHits.push(hit);
    const lab = labelSprite(label, sub); lab.position.set(x, h + 9, z); G.add(lab); this.labels.push(lab);
  }
  buildTheatre(c) {
    const G = this.group, stone = M(0xe9dcc3), col = M(0xf6f1e6), roof = M(0x8a3b2a), glass = new THREE.MeshPhysicalMaterial({ color: 0x4d7f9c, roughness: 0.05, clearcoat: 1, envMapIntensity: 2 });
    this.ghost.push(stone, col, roof);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(c.x + x, y, c.z + z); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(LOT, 0.2, LOT), M(0xdcd5c6)), c.x, 0.02, c.z));
    add(new THREE.BoxGeometry(40, 14, 26).translate(0, 7, 0), stone, 0, 0, -6);
    add(new THREE.BoxGeometry(24, 6, 22).translate(0, 3, 0), stone, 0, 14, -8);
    add(new THREE.BoxGeometry(44, 1.2, 4).translate(0, 0.6, 0), stone, 0, 13, 9);
    for (let k = 0; k < 8; k++) add(new THREE.CylinderGeometry(0.8, 0.9, 12, 12).translate(0, 6, 0), col, -17.5 + k * 5, 1, 9);
    add(new THREE.BoxGeometry(44, 1, 6).translate(0, 0.5, 0), stone, 0, 0, 9);
    add(new THREE.ConeGeometry(15, 5, 4).rotateY(Math.PI / 4).scale(1.5, 1, 0.35).translate(0, 2.5, 0), roof, 0, 14.2, 9);
    add(new THREE.BoxGeometry(30, 4, 0.3).translate(0, 2, 0), glass, 0, 2, 7.2);
    for (let k = 0; k < 10; k++) G.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(2, 0).translate(0, 3.4, 0), M(0x3f8a43)), c.x - 27 + (k % 5) * 13, 0, c.z + 22 + Math.floor(k / 5) * 6));
    this.landmark(G, buildingCard({ name: 'Бекежанов атындағы драма театры', cat: 'pub', height: 20, levels: 3, footprint: 40 * 26 }), c.x, c.z - 4, 44, 20, 32, '🎭 Театр');
  }
  buildUniversity(c) {
    const G = this.group, wall = M(0xf1ead9), blue = M(0x2f6db5, { roughness: 0.4 }), glass = new THREE.MeshPhysicalMaterial({ color: 0x5b8fae, roughness: 0.05, clearcoat: 1, envMapIntensity: 2 });
    this.ghost.push(wall, blue);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(c.x + x, y, c.z + z); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(LOT, 0.2, LOT), M(0xd9d3c4)), c.x, 0.02, c.z));
    add(new THREE.BoxGeometry(50, 18, 14).translate(0, 9, 0), wall, 0, 0, -16);
    add(new THREE.BoxGeometry(14, 18, 34).translate(0, 9, 0), wall, -18, 0, 4);
    add(new THREE.BoxGeometry(14, 18, 34).translate(0, 9, 0), wall, 18, 0, 4);
    add(new THREE.BoxGeometry(12, 26, 12).translate(0, 13, 0), glass, 0, 0, -16);
    add(new THREE.CylinderGeometry(6.5, 6.5, 3, 24).translate(0, 1.5, 0), blue, 0, 26, -16);
    [-18, 18].forEach(x => add(new THREE.BoxGeometry(14.4, 1, 34.4).translate(0, 0.5, 0), blue, x, 18, 4));
    add(new THREE.BoxGeometry(50.4, 1, 14.4).translate(0, 0.5, 0), blue, 0, 18, -16);
    add(new THREE.BoxGeometry(18, 0.1, 24), M(0x5b9a45), 0, 0.15, 8);
    this.landmark(G, buildingCard({ name: 'Қорқыт Ата атындағы Қызылорда университеті', cat: 'pub', height: 18, levels: 5, footprint: 50 * 14 + 2 * 14 * 34 }), c.x, c.z - 4, 50, 28, 50, '🎓 Университет');
  }
  buildStation(ext) {
    const G = this.group, z = -ext.z - 22, x = -120, wall = M(0xd9b48a), trim = M(0xf3ede0), roof = M(0x3d5a4a);
    this.ghost.push(wall, trim, roof);
    const add = (geo, mat, dx, y, dz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x + dx, y, z + dz); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    add(new THREE.BoxGeometry(46, 9, 12).translate(0, 4.5, 0), wall, 0, 0, 0);
    add(new THREE.BoxGeometry(14, 14, 13).translate(0, 7, 0), wall, 0, 0, 0);
    add(new THREE.ConeGeometry(10, 5, 4).rotateY(Math.PI / 4).scale(1, 1, 0.95).translate(0, 2.5, 0), roof, 0, 14, 0);
    add(new THREE.BoxGeometry(47, 0.8, 13).translate(0, 0.4, 0), trim, 0, 9, 0);
    for (let k = -2; k <= 2; k++) add(new THREE.BoxGeometry(3, 4.5, 0.3).translate(0, 2.25, 0), M(0x2c3a42), k * 8.5, 2, 6.1);
    add(new THREE.CylinderGeometry(1.6, 1.6, 0.4, 20).rotateX(Math.PI / 2), trim, 0, 11, 6.6);
    add(new THREE.BoxGeometry(70, 0.5, 6), M(0xb9b3a7), 0, 0, -9);
    this.landmark(G, buildingCard({ name: 'Қызылорда теміржол вокзалы', cat: 'pub', height: 14, levels: 2, footprint: 46 * 12 }), x, z, 48, 16, 14, '🚉 Вокзал');
  }
  buildArena(ext) {
    const G = this.group, cx = 0, cz = ext.z + 420, seat = M(0xe9eef0), red = M(0xc8102e, { roughness: 0.5 }), grass = M(0x3f9a45);
    this.ghost.push(seat, red);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(62, 70, 18, 48, 1, true).scale(1, 1, 0.72).translate(0, 9, 0), seat); ring.material.side = THREE.DoubleSide; ring.position.set(cx, 0, cz); ring.castShadow = true; G.add(ring);
    const band = new THREE.Mesh(new THREE.TorusGeometry(64, 1.4, 6, 48).rotateX(Math.PI / 2).scale(1, 1, 0.72), red); band.position.set(cx, 18, cz); G.add(band);
    const roof = new THREE.Mesh(new THREE.RingGeometry(46, 66, 48).rotateX(-Math.PI / 2).scale(1, 1, 0.72), M(0xf5f7f8, { side: THREE.DoubleSide, transparent: true, opacity: 0.85 })); roof.position.set(cx, 19, cz); G.add(roof);
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(68, 0.3, 44), grass), cx, 0.1, cz));
    for (let k = 0; k < 5; k++) G.add(at(new THREE.Mesh(new THREE.BoxGeometry(68 / 5, 0.32, 44), M(k % 2 ? 0x46a24c : 0x3a9040)), cx - 27.2 + k * 13.6, 0.12, cz));
    [[-60, -40], [60, -40], [-60, 40], [60, 40]].forEach(([dx, dz]) => { G.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 34, 8).translate(0, 17, 0), M(0x9aa1a5)), cx + dx, 0, cz + dz)); G.add(at(new THREE.Mesh(new THREE.BoxGeometry(6, 3, 1), M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.3 })), cx + dx, 34, cz + dz)); });
    this.landmark(G, buildingCard({ name: 'Қайсар Арена', cat: 'pub', height: 20, levels: 4, footprint: 5000 }), cx, cz, 130, 20, 96, '⚽ Қайсар Арена');
  }

  buildCenter(c) {
    const G = this.group, stone = M(0xe7e1d3), turq = M(0x2bb3a3, { roughness: 0.35, metalness: 0.2 }), white = M(0xf5f3ee);
    this.ghost.push(turq, white);
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(LOT, 0.2, LOT), stone), c.x, 0.02, c.z));
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(c.x + x, y, c.z + z); m.castShadow = m.receiveShadow = true; G.add(m); };
    add(new THREE.BoxGeometry(26, 12, 26).translate(0, 6, 0), white, 0, 0, -8);
    add(new THREE.CylinderGeometry(9, 9, 4, 24).translate(0, 2, 0), white, 0, 12, -8);
    add(new THREE.SphereGeometry(9, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), turq, 0, 16, -8);
    [[-13, -21], [13, -21], [-13, 5], [13, 5]].forEach(([x, z]) => { add(new THREE.CylinderGeometry(1.1, 1.4, 30, 12).translate(0, 15, 0), white, x, 0, z); add(new THREE.ConeGeometry(1.4, 4, 12).translate(0, 2, 0), turq, x, 30, z); });
    add(new THREE.CylinderGeometry(5, 5, 0.8, 24), M(0x2c7d8f, { roughness: 0.1 }), 0, 0.4, 20);
    const lab = labelSprite('Айтбай мешіті', 'макет · басыңыз'); lab.position.set(c.x, 40, c.z - 8); G.add(lab); this.labels.push(lab);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30).translate(0, 15, 0), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(c.x, 0, c.z - 8);
    hit.userData.info = buildingCard({ name: 'Айтбай мешіті', cat: 'rel', height: 14, footprint: 26 * 26 });
    hit.userData.info.title += ' (макет, орны шартты)';
    G.add(hit); this.buildingHits.push(hit);
  }

  buildRiver(ext) {
    const pts = [];
    for (let x = -800; x <= 800; x += 20) pts.push(new THREE.Vector3(x, 0, ext.z + 70 + Math.sin(x / 110) * 28));
    this.group.add(ribbon(pts, 110, -0.32, M(0xd2bd8c)));
    // Су: толқын картасы екі бағытта жылжиды (env.js)
    const wg = ribbon(pts, 78, -0.22, M(0)).geometry;
    const water = new THREE.Mesh(planarUV(wg, 26), waterMaterial()); water.receiveShadow = true;
    this.group.add(water); this.water = water;
    // Жағадағы қамыс және көбік жолағы
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xe9f2ef, transparent: true, opacity: 0.35 });
    [-38, 38].forEach(off => { const f = ribbon(pts.map(p => p.clone().add(new THREE.Vector3(0, 0, off))), 2.2, -0.2, foamMat); this.group.add(f); });
    // Қайықтар
    this.riverZ = (x) => ext.z + 70 + Math.sin(x / 110) * 28;
    this.boats = [];
    [[-300, 1, -12], [120, -1, 14], [480, 1, -6]].forEach(([x, dir, off]) => {
      const b = new THREE.Group();
      b.add(at(new THREE.Mesh(new THREE.BoxGeometry(9, 1.2, 3.2).translate(0, 0.6, 0), M(0xf2f4f2)), 0, 0, 0));
      b.add(at(new THREE.Mesh(new THREE.ConeGeometry(1.6, 3, 4).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4).scale(1, 0.4, 1), M(0xf2f4f2)), 5.9, 0.6, 0));
      b.add(at(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 2.4).translate(0, 0.7, 0), M(0x1d4a5e, { roughness: 0.1 })), -1, 1.2, 0));
      b.add(at(new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.25, 3.3), M(0xc6ff3d)), 0, 0.3, 0));
      this.group.add(b); this.boats.push({ b, x, dir, off, v: 5 + Math.abs(off) * 0.2 });
    });
    const bx = 0, bz = ext.z + 70 + Math.sin(bx / 110) * 28;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 130).translate(0, 0.6, 0), M(0xbfbab0)); deck.position.set(bx, 1.5, bz - 20); deck.castShadow = true; this.group.add(deck);
    for (let z = -60; z <= 30; z += 22) { const p = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), M(0x8d8a83)); p.position.set(bx, 0.6, bz - 20 + z); this.group.add(p); }
    [-7.5, 7.5].forEach(x => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 130), M(0x22c55e)); r.position.set(bx + x, 3.2, bz - 20); this.group.add(r); });
  }

  buildRail(ext) {
    const z = -ext.z - 40, G = this.group;
    G.add(at(new THREE.Mesh(new THREE.BoxGeometry(1600, 0.5, 9), M(0x7c776d)), 0, -0.2, z));
    const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 4), M(0x5b3e28), 640), o = new THREE.Object3D();
    for (let k = 0; k < 640; k++) { o.position.set(-800 + k * 2.5, 0.1, z); o.updateMatrix(); sl.setMatrixAt(k, o.matrix); }
    G.add(sl);
    [-0.8, 0.8].forEach(dz => G.add(at(new THREE.Mesh(new THREE.BoxGeometry(1600, 0.2, 0.15), M(0x9aa1a5, { metalness: 0.7, roughness: 0.3 })), 0, 0.3, z + dz)));
    // Пойыз
    this.train = new THREE.Group(); this.train.position.set(-500, 0.4, z);
    const loco = new THREE.Mesh(new THREE.BoxGeometry(16, 4.4, 3.4).translate(0, 2.2, 0), M(0x22c55e)); loco.castShadow = true; this.train.add(loco);
    this.train.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(16.1, 0.6, 3.5).translate(0, 2.8, 0), M(0xf2f4f2)), {}));
    for (let k = 1; k <= 7; k++) { const w = new THREE.Mesh(new THREE.BoxGeometry(14, 3.8, 3.2).translate(0, 1.9, 0), M(k % 2 ? 0x8a3b2a : 0x5b6168)); w.position.x = -k * 15; w.castShadow = true; this.train.add(w); }
    G.add(this.train);
  }

  buildCars(ext, rnd) {
    const n = 46, colors = [0xffffff, 0x1f2937, 0xb91c1c, 0x2563eb, 0x9ca3af, 0x22c55e, 0xfacc15];
    this.carMesh = new THREE.InstancedMesh(carGeometry(), M(0xffffff, { vertexColors: true, roughness: 0.35, metalness: 0.35 }), n);
    this.carLights = makeCarLights(n); this.group.add(this.carLights);
    this.carMesh.castShadow = true;
    for (let k = 0; k < n; k++) {
      const horiz = rnd() < 0.55, dir = rnd() < 0.5 ? 1 : -1;
      const line = horiz ? (Math.floor(rnd() * (ROWS + 1)) - ROWS / 2) * CELL : (Math.floor(rnd() * (COLS + 1)) - COLS / 2) * CELL;
      const span = horiz ? ext.x + 20 : ext.z + 20;
      this.cars.push({ horiz, dir, line: line + dir * 3, s: (rnd() * 2 - 1) * span, span, v: 9 + rnd() * 7 });
      this.carMesh.setColorAt(k, new THREE.Color(colors[k % colors.length]));
    }
    this.group.add(this.carMesh);
  }

  buildLots() {
    const G = this.group, edge = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.6 });
    LOTS.forEach((l, k) => {
      const m = new THREE.Group(); m.position.copy(l.pos);
      const s = LOT - 2;
      [[0, -s / 2, s, 0.8], [0, s / 2, s, 0.8], [-s / 2, 0, 0.8, s], [s / 2, 0, 0.8, s]].forEach(([x, z, w, d]) => m.add(at(new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), edge), x, 0.15, z)));
      const pin = new THREE.Group();
      pin.add(at(new THREE.Mesh(new THREE.ConeGeometry(2.4, 6, 20).rotateX(Math.PI), edge), 0, 3, 0));
      pin.add(at(new THREE.Mesh(new THREE.SphereGeometry(3.2, 20, 14), edge), 0, 7.5, 0));
      const label = labelSprite(l.name, l.lb ? `сол жағалау · ${l.W}×${l.L} м` : `${l.W}×${l.L} м · басыңыз`); label.position.y = 20; pin.add(label); this.labels.push(label);
      m.add(pin); m.userData = { pin, lot: l, k };
      const hit = new THREE.Mesh(new THREE.BoxGeometry(LOT, 30, LOT).translate(0, 15, 0), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(l.pos); hit.userData.lot = l; G.add(hit); this.lotHits.push(hit);
      G.add(m); this.markers.push(m);
    });
  }

  view() { return { target: new THREE.Vector3(0, 0, 170), pos: new THREE.Vector3(260, 640, 930), min: 60, max: 1800 }; }
  // Учаске режимінде жазулар мен белгілер жасырылады — көрініс таза
  setFocus(on) { this.focusT = on ? 1 : 0; this.labels.forEach(l => (l.visible = !on)); this.markers.forEach(m => (m.userData.pin.visible = !on)); }

  // Көше шамдары кварталдар арасындағы көшелер бойымен
  buildLamps(ext) {
    const pts = [], near = (v, lines) => lines.some(q => Math.abs(v - q) < 9);
    const hz = [], vx = [];
    for (let j = 0; j <= ROWS; j++) hz.push((j - ROWS / 2) * CELL);
    for (let i = 0; i <= COLS; i++) vx.push((i - COLS / 2) * CELL);
    hz.forEach(z => { for (let x = -ext.x + 8; x <= ext.x - 8; x += 26) if (!near(x, vx)) { pts.push([x, z + 5.3, Math.PI / 2, -0.3], [x + 13, z - 5.3, -Math.PI / 2, -0.3]); } });
    vx.forEach(x => { for (let z = -ext.z + 8; z <= ext.z - 8; z += 26) if (!near(z, hz)) { pts.push([x + 5.3, z, Math.PI, -0.3], [x - 5.3, z + 13, 0, -0.3]); } });
    // Көпір бойында
    for (let z = -60; z <= 30; z += 18) { const bz = ext.z + 70 + Math.sin(0) * 28 - 20 + z; pts.push([7.6, bz, Math.PI, 2.1], [-7.6, bz + 9, 0, 2.1]); }
    this.lamps = makeLamps(pts, { h: 7, glow: 11 }); this.group.add(this.lamps);
  }
  setNight(f) {
    if (Math.abs(f - this.night) < 1e-3) return; this.night = f;
    setNightLamps(this.lamps, f);
    if (this.blockMat) this.blockMat.emissiveIntensity = f * 1.25;
    if (this.houseMat) this.houseMat.emissiveIntensity = f * 1.1;
    this.carLights.visible = f > 0.05; this.carLights.material.opacity = Math.min(1, f * 1.2);
  }

  lotFacts(lot) { return lot.lb ? LEFT_BANK : null; }

  setActiveLot(lot) { this.markers.forEach(m => (m.visible = m.userData.lot !== lot)); this.active = lot; }

  update(dt, t) {
    const o = new THREE.Object3D();
    if (Math.abs(this.focus - this.focusT) > 0.001) {   // фокус режимі: қала жартылай мөлдір болады
      this.focus += (this.focusT - this.focus) * Math.min(1, dt * 3);
      const op = 1 - this.focus * 0.7;
      this.ghost.forEach(m => { m.opacity = op; m.transparent = op < 0.99; m.depthWrite = op >= 0.99; m.needsUpdate = true; });
    }
    this.cars.forEach((c, k) => {
      c.s += c.dir * c.v * dt;
      if (c.s > c.span) c.s = -c.span; if (c.s < -c.span) c.s = c.span;
      if (c.horiz) { o.position.set(c.s, -0.28, c.line); o.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0); }
      else { o.position.set(c.line, -0.28, c.s); o.rotation.set(0, c.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0); }
      o.updateMatrix(); this.carMesh.setMatrixAt(k, o.matrix); if (this.carLights.visible) this.carLights.setMatrixAt(k, o.matrix);
    });
    this.carMesh.instanceMatrix.needsUpdate = true; if (this.carLights.visible) this.carLights.instanceMatrix.needsUpdate = true;
    this.train.position.x += dt * 16; if (this.train.position.x > 700) this.train.position.x = -700;
    this.boats?.forEach(o => {
      o.x += o.dir * o.v * dt; if (o.x > 760) o.x = -760; if (o.x < -760) o.x = 760;
      const z = this.riverZ(o.x) + o.off, z2 = this.riverZ(o.x + o.dir * 4) + o.off;
      o.b.position.set(o.x, -0.15 + Math.sin(t * 1.6 + o.x) * 0.08, z);
      o.b.rotation.y = Math.atan2(-(z2 - z), o.dir * 4) ; o.b.rotation.z = Math.sin(t * 1.3 + o.off) * 0.03;
    });
    this.markers.forEach((m, k) => { m.userData.pin.position.y = 2 + Math.sin(t * 2 + k) * 1.2; m.userData.pin.rotation.y = t * 0.8; });
  }
}
