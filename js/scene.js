// 3D құрылыс алаңы: учаске, 10 кезеңмен салынатын ғимарат және өз жұмысын істейтін техника.
// Әр кезең ~5 с анимацияланады: бульдозер тазалайды, экскаватор қазады, миксер бетон құяды,
// мұнаралы кран материалдарды қоймадан ғимаратқа тасиды. Тәулік уақыты: күндіз / кеш / түн.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { geometry } from './estimator.js';
import { City } from './city.js';
import { WATER_TIME, makeSky, makeLamps, setNightLamps, stoneFacadeTextures, waterMaterial, carGeometry } from './env.js';

export const STAGE_DURATION = 5;

// ---------- анимация математикасы ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAng = (a, b, t) => {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + d * t;
};
function keys(t, arr) {
  if (t <= arr[0][0]) return arr[0][1];
  for (let i = 0; i < arr.length - 1; i++) {
    const [t0, v0] = arr[i], [t1, v1] = arr[i + 1];
    if (t <= t1) return lerp(v0, v1, ease(seg(t, t0, t1)));
  }
  return arr[arr.length - 1][1];
}

// ---------- материалдар ----------
const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const MAT = {
  base: M(0x1c221e), road: M(0x0c0f0d), curb: M(0x3a463e), plotRough: M(0x5f7a3a), plotFlat: M(0xb99a6a),
  dirt: M(0x6b4a2f), pit: M(0x2e1f14), concrete: M(0xa7a49c), slab: M(0xb8b5ad), column: M(0x8d8a83),
  brick: M(0xa94e35), block: M(0xd7d1c3), roofHouse: M(0x2f3a33), roofFlat: M(0x505a53), trim: M(0xe9ede9),
  door: M(0x3b2a1e), mach: M(0xf5b70a, { roughness: 0.45, metalness: 0.15 }), dark: M(0x1c1d1c, { roughness: 0.6 }),
  rubber: M(0x121212, { roughness: 0.9 }), steel: M(0x8f9692, { metalness: 0.6, roughness: 0.35 }),
  steelDark: M(0x4a504c, { metalness: 0.5, roughness: 0.4 }), glass: M(0x1d4a5e, { metalness: 0.4, roughness: 0.08 }),
  white: M(0xf2f4f2, { roughness: 0.5 }), drum: M(0x22c55e, { roughness: 0.45 }), wood: M(0x9b6a3c),
  pipeBlue: M(0x2f7fd0), pipeRed: M(0xd0472f), pipeYellow: M(0xe8c22c), leaf: M(0x2f8a45), leaf2: M(0x3fa55a),
  trunk: M(0x5b3e28), lawn: M(0x4f9a4a), path: M(0xd6d2c6), stake: M(0xf4efe6), line: M(0x22c55e),
  bush: M(0x4d6d2e), cinder: M(0x8f8c86, { roughness: 0.95 }), rock: M(0x8d877e), counter: M(0x6c6f6c), cable: M(0x222222),
  rebar: M(0x8a4b2c, { metalness: 0.6, roughness: 0.5 }), gblock: M(0xe6e4dc, { roughness: 0.95 }),
  vest: M(0xff7a1a, { emissive: 0x401800 }), vest2: M(0xd7f542, { emissive: 0x2a3000 }), jeans: M(0x2f3e5c), shirt: M(0x3b4a42), reflect: M(0xf2f2f2, { emissive: 0x777777 }), helmetY: M(0xf5c518), helmetO: M(0xff7a1a), skin: M(0xc68e62), helmet: M(0xf4f4f0), fence: M(0x1f6f3f), cabin: M(0xeef2ee), cone: M(0xff6a00),
};
// Шыны: қоршаған ортаны шағылыстырады (environment map), сәл көгілдір реңкпен
const WIN_OFF = new THREE.MeshPhysicalMaterial({ color: 0x3f6f8c, metalness: 0.15, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4, reflectivity: 0.9 });
const WIN_ON = new THREE.MeshPhysicalMaterial({ color: 0xffe6b0, emissive: 0xffc463, emissiveIntensity: 0.85, roughness: 0.15, clearcoat: 1, envMapIntensity: 1.2 });
const FRAME = new THREE.MeshStandardMaterial({ color: 0xf4f5f2, roughness: 0.45 });
const FRAME_DARK = new THREE.MeshStandardMaterial({ color: 0x26292b, roughness: 0.4, metalness: 0.5 });   // hi-tech үй: антрацит рамалар
const CAP = new THREE.MeshStandardMaterial({ color: 0x34383b, roughness: 0.5, metalness: 0.35 });          // шатыр қалпағы, қараңғы ойық
const STONE = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.8 });
const RENDER_W = new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 0.55 });                    // ақ сылақ (hi-tech)
const PAVE = new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.9 }), HEDGE = new THREE.MeshStandardMaterial({ color: 0x3c6a34, roughness: 1 });
const ROUGH_C = new THREE.Color(0x8a9a5a), FLAT_C = new THREE.Color(0xd8b98a);
// Бұлт текстурасы: бірнеше жұмсақ радиал дақ — бу/тұман сияқты
let _cloud;
function cloudTexture() {
  if (_cloud) return _cloud;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  let s = 21; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 26; k++) {
    const x = S * (0.25 + r() * 0.5), y = S * (0.3 + r() * 0.4), rad = S * (0.12 + r() * 0.2);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  // шетін жұмсарту
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(S / 2, S / 2, S * 0.15, S / 2, S / 2, S / 2); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, S, S);
  _cloud = new THREE.CanvasTexture(c); _cloud.colorSpace = THREE.SRGBColorSpace; return _cloud;
}
// Топырақ текстурасы: шу + ұсақ тастар + шөп шоқтары (бір рет жасалады)
let _ground;
function groundTex() {
  if (_ground) return _ground;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const img = g.createImageData(S, S); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < S * S; i++) { const v = 200 + r() * 55; img.data[i * 4] = v; img.data[i * 4 + 1] = v * 0.97; img.data[i * 4 + 2] = v * 0.92; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 260; k++) { g.fillStyle = r() < 0.5 ? 'rgba(90,75,60,.35)' : 'rgba(255,250,240,.35)'; g.beginPath(); g.arc(r() * S, r() * S, 0.6 + r() * 2.2, 0, 7); g.fill(); }
  for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(70,90,40,.25)'; g.beginPath(); g.ellipse(r() * S, r() * S, 4 + r() * 10, 2 + r() * 6, r() * 3, 0, 7); g.fill(); }
  _ground = new THREE.CanvasTexture(c); _ground.wrapS = _ground.wrapT = THREE.RepeatWrapping; _ground.colorSpace = THREE.SRGBColorSpace; _ground.anisotropy = 8;
  return _ground;
}

// ---------- геометрия ----------
function shadow(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; }
function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
function box(w, h, d, mat, x = 0, y = 0, z = 0) { // табаны y деңгейінде
  const m = mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), mat); m.position.set(x, y, z); return m;
}
function cbox(w, h, d, mat, x = 0, y = 0, z = 0) { // ортасы y деңгейінде
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
}
function cyl(r, h, mat, x = 0, y = 0, z = 0, seg = 12) {
  const m = mesh(new THREE.CylinderGeometry(r, r, h, seg).translate(0, h / 2, 0), mat); m.position.set(x, y, z); return m;
}
function wheel(r, w, x, y, z) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(r, r, w, 18).rotateX(Math.PI / 2), MAT.rubber));
  g.add(mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.04, 12).rotateX(Math.PI / 2), MAT.steel));
  g.position.set(x, y, z); return g;
}
const UP = new THREE.Vector3(0, 1, 0);
function strut(a, b, t = 0.09) { // a нүктесінен b нүктесіне дейінгі арқалық
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.BoxGeometry(t, len, t);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Кранның торлы діңгегі
function latticeMast(h, w) {
  const g = [], s = 2.2, n = Math.max(2, Math.ceil(h / s)), hw = w / 2;
  const c = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]];
  c.forEach(([x, z]) => g.push(strut(V(x, 0, z), V(x, h, z), 0.16)));
  for (let i = 0; i < n; i++) {
    const y0 = (i * h) / n, y1 = ((i + 1) * h) / n;
    for (let k = 0; k < 4; k++) {
      const [ax, az] = c[k], [bx, bz] = c[(k + 1) % 4];
      g.push(strut(V(ax, y1, az), V(bx, y1, bz), 0.08));
      g.push(i % 2 ? strut(V(ax, y0, az), V(bx, y1, bz), 0.07) : strut(V(bx, y0, bz), V(ax, y1, az), 0.07));
    }
  }
  return mergeGeometries(g);
}
// Жебенің үшбұрышты фермасы, x осі бойымен x0-ден x1-ге дейін
function truss(x0, x1, hgt = 1.0, wid = 0.9) {
  const g = [], s = 1.6, n = Math.max(2, Math.ceil(Math.abs(x1 - x0) / s)), hz = wid / 2;
  g.push(strut(V(x0, 0, -hz), V(x1, 0, -hz), 0.12), strut(V(x0, 0, hz), V(x1, 0, hz), 0.12), strut(V(x0, hgt, 0), V(x1, hgt, 0), 0.12));
  for (let i = 0; i < n; i++) {
    const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), m = (a + b) / 2;
    g.push(strut(V(a, 0, -hz), V(m, hgt, 0), 0.06), strut(V(m, hgt, 0), V(b, 0, -hz), 0.06));
    g.push(strut(V(a, 0, hz), V(m, hgt, 0), 0.06), strut(V(m, hgt, 0), V(b, 0, hz), 0.06));
    g.push(strut(V(b, 0, -hz), V(b, 0, hz), 0.06));
  }
  return mergeGeometries(g);
}

// ---------- техника (алдыңғы жағы +x бағытына қарайды) ----------
function track(len, h, w, z) {
  const g = new THREE.Group();
  g.add(cbox(len - h, h, w, MAT.rubber, 0, h / 2, z));
  [-1, 1].forEach(s => { const c = mesh(new THREE.CylinderGeometry(h / 2, h / 2, w, 16).rotateX(Math.PI / 2), MAT.rubber); c.position.set(s * (len - h) / 2, h / 2, z); g.add(c); });
  for (let i = 0; i < 5; i++) { const r = mesh(new THREE.CylinderGeometry(h * 0.28, h * 0.28, w + 0.04, 10).rotateX(Math.PI / 2), MAT.steel); r.position.set(-(len - h) / 2 + i * (len - h) / 4, h / 2, z); g.add(r); }
  return g;
}

function makeDozer() {
  const g = new THREE.Group();
  g.add(track(3.4, 0.75, 0.62, -0.92), track(3.4, 0.75, 0.62, 0.92));
  g.add(cbox(2.7, 0.9, 1.75, MAT.mach, -0.1, 1.15, 0));
  g.add(cbox(1.5, 0.55, 1.45, MAT.mach, 0.65, 1.85, 0));
  g.add(cbox(1.5, 0.12, 0.1, MAT.dark, 0.65, 1.7, 0.75));
  g.add(cbox(1.15, 1.15, 1.35, MAT.mach, -0.75, 2.15, 0));
  g.add(cbox(1.17, 0.68, 1.37, MAT.glass, -0.72, 2.25, 0));
  g.add(cbox(1.35, 0.1, 1.55, MAT.dark, -0.75, 2.78, 0));
  g.add(cyl(0.07, 0.75, MAT.dark, 0.95, 2.1, 0.45));
  const ripper = new THREE.Group(); ripper.position.set(-1.6, 0.9, 0);
  ripper.add(cbox(0.6, 0.15, 1.2, MAT.dark, -0.2, 0, 0), cbox(0.12, 0.7, 0.12, MAT.steelDark, -0.45, -0.35, 0));
  g.add(ripper);
  const blade = new THREE.Group(); blade.position.set(1.95, 0, 0);
  blade.add(mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.7, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(0.25, 0.6, 0), MAT.steelDark));
  blade.add(cbox(0.14, 1.12, 2.7, MAT.mach, 0.0, 0.6, 0));
  blade.add(cbox(1.1, 0.16, 0.16, MAT.mach, -0.55, 0.65, 0.98), cbox(1.1, 0.16, 0.16, MAT.mach, -0.55, 0.65, -0.98));
  blade.add(cbox(0.9, 0.1, 0.1, MAT.steel, -0.5, 1.2, 0.5), cbox(0.9, 0.1, 0.1, MAT.steel, -0.5, 1.2, -0.5));
  g.add(blade);
  g.userData = { blade };
  return shadow(g);
}

function makeExcavator() {
  const g = new THREE.Group();
  g.add(track(3.8, 0.8, 0.72, -1.05), track(3.8, 0.8, 0.72, 1.05));
  g.add(cbox(2.0, 0.3, 1.4, MAT.dark, 0, 0.9, 0));
  const house = new THREE.Group(); house.position.y = 1.05; g.add(house);
  house.add(cbox(1.7, 0.25, 1.7, MAT.dark, 0, 0.12, 0));
  house.add(cbox(2.8, 1.0, 2.15, MAT.mach, -0.35, 0.75, 0));
  house.add(cbox(0.95, 1.0, 2.15, MAT.counter, -1.95, 0.7, 0));
  house.add(cbox(1.05, 1.35, 0.95, MAT.mach, 0.55, 1.9, 0.6));
  house.add(cbox(1.07, 0.85, 0.97, MAT.glass, 0.6, 1.98, 0.6));
  house.add(cbox(1.15, 0.08, 1.05, MAT.dark, 0.55, 2.6, 0.6));
  house.add(cyl(0.07, 0.75, MAT.dark, -0.9, 1.25, -0.65));
  house.add(cbox(1.2, 0.1, 0.9, MAT.steel, -0.6, 1.28, -0.35));
  const boom = new THREE.Group(); boom.position.set(0.95, 1.2, -0.25); house.add(boom);
  boom.add(mesh(new THREE.BoxGeometry(3.6, 0.5, 0.45).translate(1.8, 0, 0), MAT.mach));
  boom.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.8, 10).rotateZ(Math.PI / 2).translate(1.1, -0.42, 0), MAT.steel));
  const stick = new THREE.Group(); stick.position.set(3.6, 0, 0); boom.add(stick);
  stick.add(mesh(new THREE.BoxGeometry(2.5, 0.36, 0.34).translate(1.25, 0, 0), MAT.mach));
  stick.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 10).rotateZ(Math.PI / 2).translate(0.9, 0.3, 0), MAT.steel));
  const bucket = new THREE.Group(); bucket.position.set(2.5, 0, 0); stick.add(bucket);
  bucket.add(mesh(new THREE.BoxGeometry(0.95, 0.75, 1.0).translate(0.35, -0.3, 0), MAT.steelDark));
  for (let i = -1; i <= 1; i++) bucket.add(cbox(0.25, 0.1, 0.12, MAT.steel, 0.9, -0.62, i * 0.32));
  const load = cbox(0.8, 0.35, 0.85, MAT.dirt, 0.35, -0.05, 0); bucket.add(load);
  g.userData = { house, boom, stick, bucket, load };
  return shadow(g);
}

function makeMixer() {
  const g = new THREE.Group();
  g.add(cbox(6.6, 0.35, 1.9, MAT.dark, 0, 0.95, 0));
  [2.4, -1.0, -2.25].forEach(x => [-0.98, 0.98].forEach(z => g.add(wheel(0.52, 0.42, x, 0.52, z))));
  g.add(cbox(1.7, 1.75, 2.15, MAT.white, 2.55, 1.95, 0));
  g.add(cbox(0.08, 0.75, 1.9, MAT.glass, 3.41, 2.35, 0));
  g.add(cbox(1.2, 0.7, 2.17, MAT.glass, 2.6, 2.35, 0));
  g.add(cbox(1.72, 0.2, 2.17, MAT.drum, 2.55, 1.35, 0));
  g.add(cbox(0.6, 0.25, 2.0, MAT.dark, 3.5, 0.95, 0));
  const drumPivot = new THREE.Group(); drumPivot.position.set(-0.75, 2.35, 0); drumPivot.rotation.z = 0.2; g.add(drumPivot);
  const drum = new THREE.Group(); drumPivot.add(drum);
  drum.add(mesh(new THREE.CylinderGeometry(0.75, 1.2, 2.2, 22).rotateZ(Math.PI / 2).translate(0.4, 0, 0), MAT.drum));
  drum.add(mesh(new THREE.CylinderGeometry(1.2, 0.55, 1.6, 22).rotateZ(Math.PI / 2).translate(-1.5, 0, 0), MAT.drum));
  for (let i = 0; i < 3; i++) drum.add(mesh(new THREE.CylinderGeometry(1.0 - i * 0.12, 1.0 - i * 0.12, 0.14, 22).rotateZ(Math.PI / 2).translate(0.9 - i * 0.9, 0, 0).scale(1, 1.06, 1.06), MAT.white));
  const chute = cbox(1.4, 0.12, 0.45, MAT.steel, -3.5, 1.65, 0); chute.rotation.z = 0.45; g.add(chute);
  g.add(cbox(0.3, 1.1, 0.3, MAT.steelDark, -2.75, 1.4, 0));
  g.userData = { drum };
  return shadow(g);
}

function makeVan() {
  const g = new THREE.Group();
  [1.4, -1.3].forEach(x => [-0.85, 0.85].forEach(z => g.add(wheel(0.4, 0.3, x, 0.4, z))));
  g.add(cbox(4.4, 1.9, 1.8, MAT.white, -0.2, 1.55, 0));
  g.add(cbox(1.0, 0.85, 1.82, MAT.glass, 1.55, 1.95, 0));
  g.add(cbox(4.42, 0.25, 1.82, MAT.drum, -0.2, 1.1, 0));
  g.add(cbox(0.4, 0.15, 1.2, MAT.pipeYellow, -0.6, 2.55, 0));
  return shadow(g);
}

// Жұмысшы: каска, жарық шағылыстыратын жолақтары бар сигналдық жилет
function makeWorker(vest, helmet) {
  const g = new THREE.Group();
  const legL = cbox(0.16, 0.8, 0.16, MAT.jeans, 0, -0.4, -0.12), legR = cbox(0.16, 0.8, 0.16, MAT.jeans, 0, -0.4, 0.12);
  const hipL = new THREE.Group(), hipR = new THREE.Group(); hipL.position.y = hipR.position.y = 0.82;
  hipL.add(legL); hipR.add(legR);
  [hipL, hipR].forEach(h => h.add(cbox(0.24, 0.1, 0.17, MAT.dark, 0.04, -0.82, h === hipL ? -0.12 : 0.12)));
  g.add(hipL, hipR);
  g.add(cbox(0.3, 0.62, 0.48, MAT.shirt, 0, 1.13, 0));
  g.add(cbox(0.33, 0.5, 0.5, vest, 0, 1.17, 0));
  g.add(cbox(0.34, 0.05, 0.51, MAT.reflect, 0, 1.05, 0), cbox(0.34, 0.05, 0.51, MAT.reflect, 0, 1.28, 0));
  const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(0, 1.4, -0.31); armR.position.set(0, 1.4, 0.31);
  armL.add(cbox(0.12, 0.6, 0.12, MAT.shirt, 0, -0.3, 0)); armR.add(cbox(0.12, 0.6, 0.12, MAT.shirt, 0, -0.3, 0));
  g.add(armL, armR);
  g.add(mesh(new THREE.SphereGeometry(0.15, 12, 9).translate(0, 1.6, 0), MAT.skin));
  g.add(mesh(new THREE.SphereGeometry(0.19, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.67, 0), helmet));
  g.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 14).translate(0.03, 1.67, 0), helmet));
  g.userData = { hipL, hipR, armL, armR };
  return shadow(g);
}
function scaffold(fw, fd, H, y0, fh) {
  const g = [], off = 1.1, x0 = -fw / 2 - off, x1 = fw / 2 + off, z0 = -fd / 2 - off, z1 = fd / 2 + off;
  const sides = [[V(x0, 0, z1), V(x1, 0, z1)], [V(x1, 0, z1), V(x1, 0, z0)], [V(x0, 0, z0), V(x0, 0, z1)]];
  sides.forEach(([a, b]) => {
    const len = a.distanceTo(b), n = Math.max(2, Math.round(len / 2.6));
    for (let k = 0; k <= n; k++) { const p = a.clone().lerp(b, k / n); g.push(strut(V(p.x, y0, p.z), V(p.x, y0 + H + 1, p.z), 0.07)); }
    for (let y = y0 + fh; y <= y0 + H + 0.1; y += fh) {
      g.push(strut(V(a.x, y, a.z), V(b.x, y, b.z), 0.06), strut(V(a.x, y - fh * 0.5, a.z), V(b.x, y - fh * 0.5, b.z), 0.04));
    }
  });
  const planks = [];
  sides.forEach(([a, b]) => { for (let y = y0 + fh; y <= y0 + H + 0.1; y += fh) { const m = cbox(a.distanceTo(b), 0.06, 0.7, MAT.wood); m.position.copy(a.clone().lerp(b, 0.5)); m.position.y = y; m.lookAt(b.x, y, b.z); m.rotateY(Math.PI / 2); planks.push(m); } });
  const grp = new THREE.Group(); grp.add(mesh(mergeGeometries(g), MAT.steel)); planks.forEach(p => grp.add(p));
  return grp;
}

function tree(x, z, s = 1, mat = MAT.leaf) {
  const g = new THREE.Group();
  g.add(cyl(0.15 * s, 1.1 * s, MAT.trunk));
  [0, 1].forEach(i => { const c = mesh(new THREE.ConeGeometry((1.0 - i * 0.25) * s, 1.6 * s, 9), mat); c.position.y = (1.6 + i * 0.85) * s; g.add(c); });
  g.position.set(x, 0, z); return g;
}

// Қызылорда (44,85° с.е., 65,51° ш.б., UTC+5): күннің биіктігі, азимуты, шығуы мен батуы.
// Уақыт теңдеуі және атмосфералық рефракция (−0,833°) ескеріледі — қателік бірнеше минут.
export function solarAt(hour, date = new Date()) {
  const d = date, doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const R = Math.PI / 180, lat = 44.85 * R, dec = -23.44 * R * Math.cos(2 * Math.PI / 365 * (doy + 10));
  const B = 2 * Math.PI / 365 * (doy - 81), eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);   // минут
  const noon = 12 + (75 - 65.51) / 15 - eot / 60, H = (hour - noon) * 15 * R;
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const el = Math.asin(sinEl), az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat));
  const HS = Math.acos(clamp((Math.sin(-0.833 * R) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec)), -1, 1)) / R / 15;
  return { el: el / R, elR: el, az, rise: noon - HS, set: noon + HS, noon };
}

export class SiteScene {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    // Бейімделгіш ажыратымдылық: әлсіз компьютерде кадр жиілігі түссе, pixel ratio азаяды (лагсыз)
    this.dprMax = Math.min(window.devicePixelRatio || 1, 2); this.dpr = Math.min(this.dprMax, 1.5); this.perf = { acc: 0, n: 0 };
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Кинематографиялық түс: ACES тон-маппинг, жарқынырақ экспозиция
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x10251a);
    this.scene.fog = new THREE.Fog(0x10251a, 220, 1000);
    this.camera = new THREE.PerspectiveCamera(40, 1, 1, 2500);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.screenSpacePanning = false;          // жылжыту жер жазықтығы бойымен
    this.controls.panSpeed = 1.2;
    // WASD / Q E пернелерімен картаны жылжыту
    this.keys = new Set();
    addEventListener('keydown', e => { if (!e.target.matches?.('input,textarea')) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    // Шыны мен металдағы шынайы шағылыс үшін қоршаған орта
    try { const pmrem = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; }
    catch (e) { console.warn('Шағылыс өшірілді:', e); }
    this.hemi = new THREE.HemisphereLight(0xeaf4ff, 0x3a3226, 0.6); this.scene.add(this.hemi);
    this.sky = makeSky(); this.scene.add(this.sky);
    this.tod = 'day'; this.nightF = 0; this.hour = 13;
    this.sun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target);

    this.scene.fog.far = 1500;
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.city = new City(this.scene);
    this.mode = 'city'; this.fly = null; this.pendRot = 0;
    this.onLotClick = null;
    this.buildWeather();
    this.setWeather('clear');
    const dom = this.renderer.domElement, ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let down = null;
    dom.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    const pick = (e) => {
      const r = dom.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, this.camera);
      const hit = ray.intersectObjects(this.city.lotHits.filter(h => h.userData.lot !== this.city.active), false)[0];
      return hit?.object.userData.lot;
    };
    const pickBuilding = (e) => {
      const r = dom.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, this.camera);
      return ray.intersectObjects(this.city.buildingHits || [], false)[0]?.object;
    };
    dom.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const lot = pick(e); if (lot && this.onLotClick) return this.onLotClick(lot);
      const b = pickBuilding(e);
      if (b && this.onBuildingClick) { this.highlight(b); this.onBuildingClick(b.userData.info); }
    });
    let hoverT = 0;   // меңзер астындағы нысанды тексеру — 120 мс сайын бір рет (мыңдаған ғимаратта лаг болмауы үшін)
    dom.addEventListener('pointermove', e => {
      if (e.buttons || e.pointerType === 'touch') return;
      const now = performance.now(); if (now - hoverT < 120) return; hoverT = now;
      dom.style.cursor = (pick(e) || pickBuilding(e)) ? 'pointer' : 'grab';
    });
    this.clock = new THREE.Clock();
    this.targetRot = 0; this.targetZoom = 1;
    this.anim = null;
    this.onStageEnd = null; this.onProgress = null;

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    const prev = this.camera.aspect;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.state && Math.abs(prev - this.camera.aspect) / prev > 0.1) this.fitCamera();
  }

  // ================= сахнаны құру =================
  setup(state, camera = 'keep') {
    this.state = { ...state };
    this.g = geometry(state);
    this.world.clear();
    const lots = this.city.lots;
    this.lot = lots[state.lot ?? 0] || lots[0];
    this.world.position.copy(this.lot.pos);
    this.world.rotation.y = this.lot.rot || 0;
    this.city.setActiveLot(this.lot);
    this.anim = null;
    const { W, L, floors, type } = state;
    const { fw, fd, H, T } = this.g;
    const y0 = (this.y0 = T.slabH), fh = T.floorH;
    const E = (this.el = {});
    const W2 = W / 2, L2 = L / 2;

    // Диорама негізі, жол, учаске
    const baseMat = M(0x9a958c, { roughness: 1, map: groundTex().clone() }); baseMat.map.repeat.set((W + 10) / 6, (L + 12) / 6); baseMat.map.needsUpdate = true;
    const base = box(W + 10, 1.2, L + 12, baseMat, 0, -1.32, -1); base.castShadow = false; this.world.add(base);
    this.world.add(box(W + 10, 0.03, 3.4, MAT.road, 0, -0.12, L2 + 2.4));
    for (let x = -W2 - 3; x < W2 + 4; x += 3) this.world.add(box(1.4, 0.035, 0.18, MAT.trim, x, -0.1, L2 + 2.4));
    this.world.add(box(W + 10, 0.12, 0.25, MAT.curb, 0, -0.12, L2 + 0.55));
    E.plotMat = MAT.plotRough.clone(); E.plotMat.map = groundTex(); E.plotMat.map.repeat.set(W / 9, L / 9);
    const plot = box(W, 0.06, L, E.plotMat, 0, -0.06, 0); plot.castShadow = false; this.world.add(plot);

    // 1. Бұталар мен тастар + белгілеу
    const rnd = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    E.bushes = [];
    for (let i = 0; i < 22; i++) {
      const x = (rnd(i) - 0.5) * (W - 3), z = (rnd(i + 50) - 0.5) * (L - 3);
      const m = i % 3 ? mesh(new THREE.SphereGeometry(0.5 + rnd(i + 9) * 0.6, 9, 7), MAT.bush) : mesh(new THREE.DodecahedronGeometry(0.35 + rnd(i + 3) * 0.45), MAT.rock);
      m.position.set(x, 0.3, z); this.world.add(m);
      E.bushes.push({ m, x, z, y: 0.3, hit: 1 });
    }
    // Құрылыс қоқысы: кірпіш сынықтары, газоблок, шлакоблок, тақтайлар, шиналар, қоқыс үйінділері — бульдозер тазалайды
    const cinder = M(0x8f8c86, { roughness: 0.95 }), trash = M(0x4a4038, { roughness: 1 }), bag = M(0x2f3b33, { roughness: 0.6 }), bagB = M(0x2c4c7a, { roughness: 0.6 });
    const nCl = Math.max(4, Math.round(W * L / 140));
    for (let c = 0; c < nCl; c++) {
      const cx = (rnd(c + 300) - 0.5) * (W - 4), cz = (rnd(c + 400) - 0.5) * (L - 4), kind = c % 5;
      const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = rnd(c + 500) * 6.28;
      const n = 8 + Math.floor(rnd(c + 600) * 8);
      for (let k = 0; k < n; k++) {
        const ox = (rnd(c * 13 + k) - 0.5) * 2.0, oz = (rnd(c * 17 + k + 3) - 0.5) * 2.0, ry = rnd(c * 7 + k) * 3;
        let o;
        if (kind === 0) o = cbox(0.25, 0.065, 0.12, MAT.brick, ox, 0.035 + (k % 3) * 0.065, oz);                       // кірпіш
        else if (kind === 1) o = cbox(0.6, 0.25, 0.3, MAT.gblock, ox, 0.125 + (k % 2) * 0.25, oz);                     // газоблок
        else if (kind === 2) o = cbox(0.39, 0.19, 0.19, cinder, ox, 0.095, oz);                                         // шлакоблок
        else if (kind === 3) { o = cbox(2.2, 0.05, 0.18, MAT.wood, ox, 0.03 + k * 0.05, oz); }                          // тақтайлар
        else o = k % 3 === 0 ? mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 16).rotateX(Math.PI / 2).translate(ox, 0.12, oz), MAT.rubber)
          : mesh(new THREE.DodecahedronGeometry(0.3 + rnd(c + k) * 0.35).translate(ox, 0.2, oz), k % 2 ? trash : (k % 4 ? bag : bagB));   // шина, қоқыс
        o.rotation.y = ry; g.add(o);
      }
      g.scale.setScalar(1.45); this.world.add(g);
      E.bushes.push({ m: g, x: cx, z: cz, y: 0, s: 1.45, hit: 1 });
    }
    E.stakes = new THREE.Group();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => E.stakes.add(box(0.15, 1, 0.15, MAT.stake, (sx * fw) / 2, 0, (sz * fd) / 2)));
    E.stakes.add(box(fw, 0.04, 0.05, MAT.line, 0, 0.8, -fd / 2), box(fw, 0.04, 0.05, MAT.line, 0, 0.8, fd / 2), box(0.05, 0.04, fd, MAT.line, -fw / 2, 0.8, 0), box(0.05, 0.04, fd, MAT.line, fw / 2, 0.8, 0));
    this.world.add(E.stakes);

    // 2. Қазаншұңқыр және үйінді
    E.pit = box(fw + 1.2, 0.03, fd + 1.2, MAT.pit, 0, 0.006, 0); this.world.add(E.pit);
    E.pitRim = new THREE.Group();
    E.pitRim.add(box(fw + 1.6, 0.22, 0.35, MAT.dirt, 0, 0, -fd / 2 - 0.8), box(0.35, 0.22, fd + 1.6, MAT.dirt, fw / 2 + 0.8, 0, 0));
    this.world.add(E.pitRim);

    // 3. Іргетас: екі қабатты арматура торы, содан кейін бетон
    E.slab = box(fw + 0.6, y0, fd + 0.6, MAT.concrete); this.world.add(E.slab);
    { const g = [], st = fw > 20 ? 0.8 : 0.5;
      [0.08, y0 - 0.1].forEach(y => {
        for (let x = -fw / 2; x <= fw / 2 + 0.01; x += st) g.push(strut(V(x, y, -fd / 2), V(x, y, fd / 2), 0.035));
        for (let z = -fd / 2; z <= fd / 2 + 0.01; z += st) g.push(strut(V(-fw / 2, y + 0.04, z), V(fw / 2, y + 0.04, z), 0.035));
      });
      for (let x = -fw / 2; x <= fw / 2 + 0.01; x += st * 3) for (let z = -fd / 2; z <= fd / 2 + 0.01; z += st * 3) g.push(strut(V(x, 0.05, z), V(x, y0 - 0.05, z), 0.03));
      E.rebar = mesh(mergeGeometries(g), MAT.rebar); this.world.add(E.rebar); }

    // 4. Қаңқа
    E.columns = new THREE.Group(); E.slabs = [];
    const nx = Math.max(2, Math.round(fw / 5) + 1), nz = Math.max(2, Math.round(fd / 5) + 1);
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++)
      E.columns.add(box(0.4, H, 0.4, MAT.column, -fw / 2 + 0.3 + ((fw - 0.6) * a) / (nx - 1), 0, -fd / 2 + 0.3 + ((fd - 0.6) * b) / (nz - 1)));
    E.columns.position.y = y0; this.world.add(E.columns);
    { const g = []; E.columns.children.forEach(c => [[-0.12, -0.12], [0.12, -0.12], [0.12, 0.12], [-0.12, 0.12]].forEach(([a, b]) => g.push(strut(V(c.position.x + a, 0, c.position.z + b), V(c.position.x + a, 1.1, c.position.z + b), 0.04))));
      E.starters = mesh(mergeGeometries(g), MAT.rebar); this.world.add(E.starters); }
    for (let f = 1; f <= floors; f++) { const s = box(fw, 0.25, fd, MAT.slab, 0, y0 + f * fh - 0.25, 0); E.slabs.push(s); this.world.add(s); }

    // 5. Қабырғалар
    E.walls = new THREE.Group(); E.walls.position.y = y0;
    const wk = this.state.wall || T.wall, wm = wk === 'brick' ? MAT.brick : wk === 'cinder' ? MAT.cinder : MAT.block, t = 0.3;
    E.walls.add(box(fw, H, t, wm, 0, 0, -fd / 2 + t / 2), box(fw, H, t, wm, 0, 0, fd / 2 - t / 2), box(t, H, fd - 2 * t, wm, -fw / 2 + t / 2, 0, 0), box(t, H, fd - 2 * t, wm, fw / 2 - t / 2, 0, 0));
    this.world.add(E.walls);

    // 6. Шатыр
    const top = y0 + H;
    E.roof = new THREE.Group(); E.roof.position.y = top;
    if (type === 'house') {
      // Hi-tech минимализм: алға шығып тұрған жұқа жалпақ шатыр, антрацит жиек, шыны қоршаулы терраса
      E.roof.add(box(fw + 1.8, 0.32, fd + 2.2, RENDER_W, 0, 0, 0.5), box(fw + 1.82, 0.1, fd + 2.22, FRAME_DARK, 0, 0.32, 0.5));
      const rw = Math.min(fw * 0.4, 4.5), rd = Math.min(fd * 0.45, 4);
      { // шыны пентхаус: жұқа ақ плита, антрацит тіректер, үш жағы панорамалық шыны
        const px = -fw / 2 + rw / 2 + 0.6, pz = -fd / 2 + rd / 2 + 0.6;
        E.roof.add(box(rw - 0.2, 2.3, rd - 0.2, WIN_OFF, px, 0.42, pz), box(rw + 0.9, 0.22, rd + 0.9, RENDER_W, px + 0.2, 2.72, pz + 0.2), box(rw + 0.92, 0.06, rd + 0.92, FRAME_DARK, px + 0.2, 2.94, pz + 0.2));
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => E.roof.add(box(0.14, 2.3, 0.14, FRAME_DARK, px + a * (rw / 2 - 0.05), 0.42, pz + b * (rd / 2 - 0.05))));
        E.roof.add(box(0.06, 2.3, rd - 0.2, FRAME_DARK, px, 0.42, pz));
      }
      const rail = new THREE.MeshPhysicalMaterial({ color: 0xa9d4e2, transparent: true, opacity: 0.3, roughness: 0.05, envMapIntensity: 2 });
      E.roof.add(box(fw, 1.0, 0.05, rail, 0, 0.42, fd / 2 - 0.1), box(0.05, 1.0, fd, rail, fw / 2 - 0.1, 0.42, 0));
    } else {
      // Ақшыл тас парапет, шегіністегі шыны қабат және қараңғы «қалпақ» (суреттегідей)
      E.roof.add(box(fw + 0.5, 0.3, fd + 0.5, MAT.roofFlat), box(fw + 0.5, 1.0, 0.25, STONE, 0, 0, -fd / 2 - 0.12), box(fw + 0.5, 1.0, 0.25, STONE, 0, 0, fd / 2 + 0.12), box(0.25, 1.0, fd + 0.5, STONE, -fw / 2 - 0.12, 0, 0), box(0.25, 1.0, fd + 0.5, STONE, fw / 2 + 0.12, 0, 0));
      const tw = type === 'tower', parts = tw ? [[-fw / 4 - 0.3, fw / 2 - 0.6], [fw / 4 + 0.3, fw / 2 - 0.6]] : [[0, fw - 1.5]];
      const ph = tw ? 3.2 : 2.6;
      parts.forEach(([x, w]) => {
        E.roof.add(box(w * 0.82, ph, fd * 0.7, WIN_OFF, x, 0.3, 0));                                   // шегіністегі шыны
        E.roof.add(box(w + 1.6, 0.35, fd + 1.4, CAP, x, 0.3 + ph + 0.4, 0));                          // қалпақ
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => E.roof.add(box(0.25, ph + 0.4, 0.25, CAP, x + a * w * 0.42, 0.3, b * fd * 0.36)));
      });
      E.roof.add(box(Math.min(fw * 0.25, 4), 1.6, Math.min(fd * 0.3, 4), MAT.roofFlat, tw ? 0 : fw / 4, 0.3, -fd * 0.25));
      // Түнде жанатын LED «тәж» — қалпақтың жиегі
      E.crownMat = new THREE.MeshStandardMaterial({ color: 0xdfffb0, emissive: 0xc6ff3d, emissiveIntensity: 0, roughness: 0.4 });
      parts.forEach(([x, w]) => E.roof.add(box(w + 1.66, 0.16, 0.16, E.crownMat, x, 0.3 + ph + 0.46, fd / 2 + 0.71), box(w + 1.66, 0.16, 0.16, E.crownMat, x, 0.3 + ph + 0.46, -fd / 2 - 0.71),
        box(0.16, 0.16, fd + 1.44, E.crownMat, x + w / 2 + 0.81, 0.3 + ph + 0.46, 0), box(0.16, 0.16, fd + 1.44, E.crownMat, x - w / 2 - 0.81, 0.3 + ph + 0.46, 0)));
      if (tw) {   // тікұшақ алаңы және шпиль
        const hx = -fw / 4 - 0.3, hy = 0.3 + ph + 0.58, hr = Math.min(fw / 4, fd / 2) * 0.8;
        E.roof.add(mesh(new THREE.CylinderGeometry(hr, hr, 0.1, 32).translate(hx, hy + 0.05, 0), MAT.steelDark));
        const hm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.15 });
        E.roof.add(mesh(new THREE.TorusGeometry(hr * 0.8, 0.07, 6, 40).rotateX(Math.PI / 2).translate(hx, hy + 0.11, 0), hm));
        E.roof.add(box(0.22, 0.02, hr * 0.9, hm, hx - hr * 0.25, hy + 0.1, 0), box(0.22, 0.02, hr * 0.9, hm, hx + hr * 0.25, hy + 0.1, 0), box(hr * 0.5, 0.02, 0.22, hm, hx, hy + 0.1, 0));
        E.roof.add(mesh(new THREE.CylinderGeometry(0.06, 0.28, 9, 8).translate(fw / 4 + 0.3, hy + 4.5, -fd * 0.15), MAT.steel));
      }
      if (tw) {
        E.beacon = mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2010, emissiveIntensity: 1.5 }));
        E.beacon.position.set(fw / 4 + 0.3, 0.3 + ph + 0.58 + 9.2, -fd * 0.15); E.roof.add(E.beacon);
      }
    }
    this.world.add(E.roof);

    // 7. Қасбет: терезелер (instanced), белдеулер, есік
    const slots = [];
    const side = (len, put) => { const n = Math.max(1, Math.floor(len / (type === 'house' ? 3.6 : 3))); for (let k = 0; k < n; k++) put(-len / 2 + ((k + 0.5) * len) / n); };
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * fh + (type === 'house' ? 0.12 : fh * 0.32);
      side(fw, x => { slots.push([x, y, fd / 2, 0, 1]); slots.push([x, y, -fd / 2, 0, -1]); });
      side(fd, z => { slots.push([fw / 2, y, z, 1, 1]); slots.push([-fw / 2, y, z, 1, -1]); });
    }
    const ww = type === 'house' ? 2.3 : 1.6, wh = type === 'house' ? fh * 0.78 : 1.6;   // үйде — еденнен төбеге дейінгі панорамалық терезе
    const wg = new THREE.BoxGeometry(ww, wh, 0.06).translate(0, wh / 2, 0);
    const ft = 0.09, fgeo = mergeGeometries([
      new THREE.BoxGeometry(ww + ft * 2, ft, 0.12).translate(0, wh + ft / 2, 0), new THREE.BoxGeometry(ww + ft * 2, ft * 1.6, 0.18).translate(0, -ft * 0.4, 0.03),
      new THREE.BoxGeometry(ft, wh, 0.12).translate(-ww / 2 - ft / 2, wh / 2, 0), new THREE.BoxGeometry(ft, wh, 0.12).translate(ww / 2 + ft / 2, wh / 2, 0),
      new THREE.BoxGeometry(ft * 0.7, wh, 0.1).translate(0, wh / 2, 0), new THREE.BoxGeometry(ww, ft * 0.7, 0.1).translate(0, wh * 0.68, 0),
    ]);
    const mkInst = (mat, off, geo = wg) => {
      const inst = new THREE.InstancedMesh(geo, mat, slots.length), o = new THREE.Object3D();
      slots.forEach(([x, y, z, r, s], i) => {
        o.position.set(r ? x + s * off : x, y, r ? z : z + s * off);
        o.rotation.set(0, r ? Math.PI / 2 : 0, 0); o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
      });
      inst.castShadow = true; this.world.add(inst); return inst;
    };
    if (type !== 'house') slots.length = 0;                     // ТҮК/зәулім үй — терезелер қасбет текстурасында (жеңіл)
    E.winDark = mkInst(WIN_OFF, 0.06); E.winLit = mkInst(WIN_ON, 0.08); E.winFrame = mkInst(type === 'house' ? FRAME_DARK : FRAME, 0.1, fgeo); E.winN = slots.length;
    E.bands = new THREE.Group();
    E.bands.add(box(1.4, 2.2, 0.15, type === 'house' ? FRAME_DARK : MAT.door, 0, y0, fd / 2 + 0.08));
    this.world.add(E.bands);
    E.balc = null; E.curtain = null;
    if (type !== 'house') this.buildTowerFacade();
    if (type === 'house') this.buildHouseDetails();

    // 8. Инженерия
    E.eng = new THREE.Group();
    const zb = -fd / 2 - 0.25;
    E.eng.add(cyl(0.12, H, MAT.pipeBlue, -fw / 2 + 1, y0, zb), cyl(0.12, H, MAT.pipeRed, -fw / 2 + 1.5, y0, zb), cyl(0.1, H, MAT.pipeYellow, -fw / 2 + 2, y0, zb));
    E.eng.add(box(1.6, 1.2, 1.2, MAT.steel, -fw / 2 - 1.1, 0, fd / 4));
    this.world.add(E.eng);
    E.trench = new THREE.Group();
    E.trench.add(box(0.25, 0.05, L2 - fd / 2, MAT.pipeBlue, -fw / 2 + 1, 0.01, -(fd / 2 + (L2 - fd / 2) / 2)));
    E.trench.add(box(W2 - fw / 2, 0.05, 0.25, MAT.pipeYellow, -(fw / 2 + (W2 - fw / 2) / 2), 0.01, -fd / 2 + 1));
    this.world.add(E.trench);

    // 9. Әрлеу: кіреберіс күнқағары (үйде — подъезд/веранда)
    E.canopy = new THREE.Group();
    if (type === 'house') {
      // консольді жұқа күнқағар (тірегі жоқ), жарық жолағы, баспалдақ
      E.canopy.add(box(4.6, 0.18, 2.2, RENDER_W, 0.6, y0 + 2.7, fd / 2 + 1.1), box(4.6, 0.04, 0.06, new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd28a, emissiveIntensity: 0.8 }), 0.6, y0 + 2.68, fd / 2 + 2.1));
      E.canopy.add(box(2.6, y0 * 0.5, 1.2, MAT.concrete, 0, 0, fd / 2 + 1.0), box(2.2, y0, 0.6, MAT.concrete, 0, 0, fd / 2 + 0.45));
    } else {
      const cw = type === 'tower' ? 7 : 4.2;
      E.canopy.add(box(cw, 0.22, 2.4, MAT.steelDark, 0, y0 + (type === 'tower' ? 2 * fh : 2.6), fd / 2 + 1.2), box(cw, 0.06, 0.06, MAT.line, 0, y0 + (type === 'tower' ? 2 * fh : 2.6) - 0.02, fd / 2 + 2.4));
      [-cw / 2 + 0.2, cw / 2 - 0.2].forEach(x => E.canopy.add(cyl(0.08, type === 'tower' ? 2 * fh : 2.6, MAT.steel, x, y0, fd / 2 + 2.3, 8)));
    }
    this.world.add(E.canopy);

    // 10. Абаттандыру
    E.lawn = box(W, 0.02, L, MAT.lawn, 0, 0.012, 0); this.world.add(E.lawn);
    E.path = box(1.6, 0.03, L2 - fd / 2, MAT.path, 0, 0.04, fd / 2 + (L2 - fd / 2) / 2); this.world.add(E.path);
    E.trees = [];
    const nT = Math.max(5, Math.floor((W + L) / 5));
    for (let k = 0; k < nT; k++) {
      const q = k / nT;
      const x = q < 0.5 ? -W2 + 1 + (W - 2) * q * 2 : -W2 + 1;
      const z = q < 0.5 ? -L2 + 1 : -L2 + 1 + (L - 2) * (q - 0.5) * 2;
      const tr = tree(x, z, 0.75 + (k % 3) * 0.15, k % 2 ? MAT.leaf : MAT.leaf2); E.trees.push(tr); this.world.add(tr);
    }
    [[W2 - 1.2, L2 - 1.2], [-W2 + 1.2, L2 - 1.2]].forEach(([x, z]) => { const tr = tree(x, z); E.trees.push(tr); this.world.add(tr); });
    E.land = this.buildLandscape(); this.world.add(E.land);

    this.buildMachines();
    this.buildDetails();
    this.buildSiteLights();
    if (camera === 'fit' || (camera === 'keep' && this.mode === 'site')) this.mode === 'site' && this.applyView(this.siteView());
    this.updateSun();
    this.pose(state.stage, 1);
    this.applyNight();
  }

  buildDetails() {
    const { W, L } = this.state, { fw, fd, H, T } = this.g, E = this.el, W2 = W / 2, L2 = L / 2;
    // Қақпасы бар қоршау
    E.fence = new THREE.Group();
    const gate = 9, panel = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), m = box(len, 2, 0.08, MAT.fence);
      m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); m.rotation.y = Math.atan2(-(z2 - z1), x2 - x1); E.fence.add(m);
      const n = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= n; k++) E.fence.add(box(0.12, 2.3, 0.12, MAT.dark, lerp(x1, x2, k / n), 0, lerp(z1, z2, k / n)));
    };
    panel(-W2, -L2, W2, -L2); panel(-W2, -L2, -W2, L2); panel(W2, -L2, W2, L2);
    panel(-W2, L2, -gate / 2, L2); panel(gate / 2, L2, W2, L2);
    [-gate / 2 - 0.6, gate / 2 + 0.6].forEach(x => E.fence.add(mesh(new THREE.ConeGeometry(0.3, 0.8, 10).translate(0, 0.4, 0), MAT.cone).translateX(x).translateZ(L2 + 0.8)));
    this.world.add(E.fence);
    // Тұрмыстық вагондар мен дәретхана
    E.cabins = new THREE.Group();
    const cab = (y) => { const g = new THREE.Group(); g.add(box(6, 2.5, 2.4, MAT.cabin, 0, y, 0), box(6.02, 0.3, 2.42, MAT.drum, 0, y + 0.2, 0), box(1.2, 0.8, 0.05, MAT.glass, -1.5, y + 1.2, 1.21), box(1.2, 0.8, 0.05, MAT.glass, 1.5, y + 1.2, 1.21)); return g; };
    E.cabins.add(cab(0), cab(2.5), box(1.2, 2.3, 1.2, MAT.drum, 4, 0, 0));
    E.cabins.position.set(clamp(-W2 + 3.5, -W2 + 3.5, -fw / 2 - 3.5), 0, clamp(-L2 + 1.6, -L2 + 1.6, 0));
    if (-W2 + 3.5 + 3 > -fw / 2 - 0.5) { E.cabins.rotation.y = Math.PI / 2; E.cabins.position.set(-W2 + 1.6, 0, -L2 + 4); E.cabins.scale.setScalar(0.8); }
    this.world.add(shadow(E.cabins));
    // Ғимарат айналасындағы құрылыс ормандары
    E.scaffold = scaffold(fw, fd, this.g.H, this.y0, T.floorH); this.world.add(shadow(E.scaffold));
    E.workers = [];
    this.setWorkers(this.state.workers || T.crew);
  }

  // ТҮК және зәулім үй: ақшыл тас қасбет, тік терезе жолақтары, пилястрлар, екі қабатты шыны лобби (анықтамалық суреттегідей)
  buildTowerFacade() {
    const E = this.el, { fw, fd, H } = this.g, floors = this.state.floors, y0 = this.y0, fh = this.g.T.floorH, tw = this.state.type === 'tower';
    const ft = stoneFacadeTextures(7 + floors, { stone: tw ? [230, 227, 220] : [226, 219, 207] });
    const lh = 2 * fh, ch = H - lh, bay = 2.4, off = 0.2;
    E.curtainMat = new THREE.MeshStandardMaterial({ map: ft.map, emissiveMap: ft.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.75, metalness: 0.05 });
    const face = (w, rot, x, z) => {   // UV қабат/аралық санына қарай масштабталады — бір материал, бұрмаланусыз
      const g = new THREE.PlaneGeometry(w, ch), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / bay) / 4, uv.getY(i) * (floors - 2) / 4);
      return g.rotateY(rot).translate(x, lh + ch / 2, z);
    };
    const G = (E.curtain = new THREE.Group()); G.position.y = y0;
    const shell = mesh(mergeGeometries([face(fw, 0, 0, fd / 2 + off), face(fw, Math.PI, 0, -fd / 2 - off), face(fd, Math.PI / 2, fw / 2 + off, 0), face(fd, -Math.PI / 2, -fw / 2 - off, 0)]), E.curtainMat);
    G.add(shell);
    // Пилястрлар (бұрыштар), лобби үстіндегі белдеу, әр 4 қабатта жұқа карниз
    const rel = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => rel.push(new THREE.BoxGeometry(1.1, H + 0.4, 1.1).translate(a * (fw / 2 + off - 0.35), H / 2 + 0.2, b * (fd / 2 + off - 0.35))));
    rel.push(new THREE.BoxGeometry(fw + 2 * off + 0.5, 0.45, fd + 2 * off + 0.5).translate(0, lh, 0));
    for (let f = 6; f < floors - 1; f += 4) rel.push(new THREE.BoxGeometry(fw + 2 * off + 0.12, 0.12, fd + 2 * off + 0.12).translate(0, f * fh, 0));
    G.add(mesh(mergeGeometries(rel), STONE));
    // Зәулім үйде: алдыңғы/артқы қасбеттің ортасында қараңғы шыны ойық (екі көлем сияқты)
    if (tw) { const sw = Math.max(2.4, fw * 0.16); G.add(box(sw, ch + 0.4, fd + 2 * off + 0.3, CAP, 0, lh, 0)); }
    // Лобби: биік шыны, ішінде жылы жарық, тас бағандар
    const lob = new THREE.MeshPhysicalMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.32, roughness: 0.04, envMapIntensity: 2 });
    G.add(box(fw - 1.2, lh - 0.25, fd - 1.2, lob, 0, 0, 0), box(fw - 1.4, 0.2, fd - 1.4, M(0xfff1d0, { emissive: 0xffd28a, emissiveIntensity: 0.6 }), 0, lh - 0.55, 0));
    const cols = []; const n = Math.max(2, Math.round(fw / 4));
    for (let k = 0; k <= n; k++) { const x = -fw / 2 + 0.3 + k * (fw - 0.6) / n; cols.push(new THREE.BoxGeometry(0.45, lh, 0.45).translate(x, lh / 2, fd / 2 - 0.4), new THREE.BoxGeometry(0.45, lh, 0.45).translate(x, lh / 2, -fd / 2 + 0.4)); }
    const mull = []; for (let k = 0; k <= n * 3; k++) mull.push(new THREE.BoxGeometry(0.06, lh - 0.3, 0.06).translate(-fw / 2 + 0.6 + k * (fw - 1.2) / (n * 3), lh / 2, fd / 2 - 0.58));
    G.add(mesh(mergeGeometries(cols), STONE), mesh(mergeGeometries(mull), FRAME_DARK));
    // Лобби витражы қалау қабырғасын жабады (алдыңғы, артқы, бүйір қасбеттер)
    const sf = mergeGeometries([new THREE.BoxGeometry(fw - 0.2, lh - 0.2, 0.06).translate(0, lh / 2, fd / 2 + 0.06), new THREE.BoxGeometry(fw - 0.2, lh - 0.2, 0.06).translate(0, lh / 2, -fd / 2 - 0.06),
      new THREE.BoxGeometry(0.06, lh - 0.2, fd - 0.2).translate(fw / 2 + 0.06, lh / 2, 0), new THREE.BoxGeometry(0.06, lh - 0.2, fd - 0.2).translate(-fw / 2 - 0.06, lh / 2, 0)]);
    E.lobbyMat = WIN_OFF.clone(); E.lobbyMat.emissive = new THREE.Color(0xffc98a); E.lobbyMat.emissiveIntensity = 0;   // түнде лобби жылы жарықпен жанады
    G.add(mesh(sf, E.lobbyMat));
    this.world.add(G);
  }
  // Hi-tech үй: ақ сылақ қабығы, антрацит «портал» жақтау, ағаш ламельдер, қараңғы цоколь
  buildHouseDetails() {
    const E = this.el, { fw, fd, H } = this.g, y0 = this.y0, fh = this.g.T.floorH;
    E.walls.add(box(fw + 0.14, 0.45, fd + 0.14, M(0x2b2d2e, { roughness: 0.8 }), 0, -0.05, 0));          // цоколь
    E.bands.add(box(fw + 0.08, H, fd + 0.08, RENDER_W, 0, y0, 0));                                        // ақ сылақ
    const pw = Math.min(fw * 0.45, 6), px = fw / 2 - pw / 2 - 0.4, z = fd / 2 + 0.25, fr = [];
    fr.push(new THREE.BoxGeometry(0.35, H, 0.5).translate(px - pw / 2, H / 2, z), new THREE.BoxGeometry(0.35, H, 0.5).translate(px + pw / 2, H / 2, z), new THREE.BoxGeometry(pw + 0.35, 0.35, 0.5).translate(px, H - 0.17, z));
    if (this.state.floors > 1) fr.push(new THREE.BoxGeometry(pw, 0.25, 1.1).translate(px, fh, z + 0.3));   // балкон тақтасы
    E.bands.add(mesh(mergeGeometries(fr).translate(0, y0, 0), FRAME_DARK));
    const sl = []; const sx = -fw / 2 + 0.6;
    for (let k = 0; k < 9; k++) sl.push(new THREE.BoxGeometry(0.09, Math.min(H, fh * 1.6), 0.14).translate(sx + k * 0.2, Math.min(H, fh * 1.6) / 2, fd / 2 + 0.12));
    E.bands.add(mesh(mergeGeometries(sl).translate(0, y0, 0), MAT.wood));
  }
  // Абаттандыру: тас төсеніш алаң, айналасы шыршалы гүлзарлар, жарық бағандары (суреттегідей)
  buildLandscape() {
    const { W, L, type } = this.state, { fw, fd } = this.g, W2 = W / 2, L2 = L / 2, G = new THREE.Group();
    const front = L2 - fd / 2;
    if (front < 2.5) return G;
    G.add(box(Math.min(W - 2, fw + 6), 0.05, Math.min(5, front - 0.5), PAVE, 0, 0.03, fd / 2 + Math.min(5, front - 0.5) / 2));
    const hedges = [], lawns = [], posts = [];
    const pl = (x, z, r) => { if (Math.abs(x) + r > W2 - 0.5 || z + r > L2 - 0.3) return; hedges.push(new THREE.CylinderGeometry(r, r, 0.5, 20).translate(x, 0.25, z)); lawns.push(new THREE.CylinderGeometry(r - 0.25, r - 0.25, 0.08, 20).translate(x, 0.52, z)); };
    const zc = fd / 2 + Math.min(5, front - 0.5) + Math.max(1.5, (front - 5) / 2);
    if (front > 6) { [-1, 1].forEach(sg => { pl(sg * (fw * 0.3 + 2), zc, 1.8); pl(sg * (fw * 0.5 + 3), zc - 0.5, 1.2); }); }
    [-1, 1].forEach(sg => { const x = sg * (fw / 2 + 1.4); if (Math.abs(x) + 0.6 < W2) hedges.push(new THREE.BoxGeometry(0.8, 0.7, fd * 0.8).translate(x, 0.35, 0)); });
    for (let z = fd / 2 + 1.5; z < L2 - 0.5; z += 3.5) [-1.4, 1.4].forEach(x => posts.push(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8).translate(x, 0.4, z)));
    if (hedges.length) G.add(mesh(mergeGeometries(hedges), HEDGE));
    if (lawns.length) G.add(mesh(mergeGeometries(lawns), MAT.lawn));
    if (posts.length) G.add(mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd28a, emissiveIntensity: 0.9 })));
    if (type === 'house') {
      // Артқы аулада: ағаш террасасы бар бассейн және шезлонгтар; кіреберісте көлік
      const back = L2 - fd / 2, pw = Math.min(fw * 0.5, 7), pd = Math.min(back - 2.6, 3.4);
      if (pd >= 2) {
        const pz = -fd / 2 - 1.3 - pd / 2, px = fw / 2 - pw / 2 - 0.5;
        G.add(box(pw + 2.4, 0.12, pd + 1.6, MAT.wood, px - 0.4, 0.02, pz));
        G.add(box(pw + 0.3, 0.16, pd + 0.3, RENDER_W, px, 0.04, pz));
        const water = mesh(new THREE.PlaneGeometry(pw, pd).rotateX(-Math.PI / 2), waterMaterial(0x2aa7c9)); water.position.set(px, 0.21, pz); water.receiveShadow = true; G.add(water);
        [0, 1].forEach(k => { const lx = px - pw / 2 - 0.9, lz = pz - pd / 2 + 0.7 + k * 1.1; G.add(box(0.7, 0.3, 1.8, RENDER_W, lx, 0.14, lz).rotateY(Math.PI / 2), box(0.7, 0.35, 0.08, RENDER_W, lx + 0.8, 0.44, lz)); });
      }
      if (L2 - fd / 2 > 6 && W2 - 2 > 2) {
        const car = new THREE.Mesh(carGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x1d2a3a, roughness: 0.25, metalness: 0.6 }));
        car.castShadow = true; car.scale.setScalar(0.92); car.rotation.y = Math.PI / 2; car.position.set(-Math.min(fw / 2, W2 - 2.2) + 1.2, 0.05, fd / 2 + 3.4);
        G.add(car, box(2.4, 0.04, 5.2, PAVE, car.position.x, 0.02, car.position.z));
      }
    }
    return G;
  }
  // Алаңдағы жарық: көше шамдары және прожектор мачталары
  buildSiteLights() {
    const E = this.el, { W, L } = this.state, { fw, fd, H } = this.g, W2 = W / 2, L2 = L / 2;
    const pts = []; for (let x = -W2 - 3; x <= W2 + 3; x += Math.max(10, W / 2)) pts.push([x, L2 + 0.9, -Math.PI / 2]);
    E.lamps = makeLamps(pts, { h: 6.5, glow: 8 }); this.world.add(E.lamps);
    E.floods = new THREE.Group(); E.spots = [];
    const mh = clamp(H * 0.45, 9, 26);
    [[-W2 + 0.7, -L2 + 0.7], [-W2 + 0.7, L2 - 2.2]].forEach(([x, z]) => {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      g.add(mesh(latticeMast(mh, 0.6), MAT.steelDark));
      const head = new THREE.Group(); head.position.y = mh; g.add(head); head.lookAt(0, H * 0.25, 0);
      const lampMat = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, emissive: 0xfff3d6, emissiveIntensity: 0 });
      [-0.45, 0.45].forEach(dx => { head.add(cbox(0.75, 0.55, 0.3, MAT.dark, dx, 0, 0)); head.add(cbox(0.62, 0.42, 0.04, lampMat, dx, 0, 0.17)); });
      const sp = new THREE.SpotLight(0xfff1d6, 0, 0, Math.PI / 5, 0.5, 0); sp.position.set(x, mh, z);
      sp.target.position.set(0, H * 0.25, 0);
      this.world.add(sp, sp.target); E.spots.push({ sp, lampMat });
      E.floods.add(g);
    });
    this.world.add(E.floods);
  }

  // Тәулік уақыты: 'day' | 'evening' | 'night'
  applyNight() {
    const f = this.nightF, E = this.el;
    if (this._envK !== this.envK || this._envSetup !== this.el) { this._envK = this.envK; this._envSetup = this.el; this.applyEnv(); }
    WIN_ON.emissiveIntensity = 0.85 + f * 1.1;
    if (E) {
      if (E.lamps) setNightLamps(E.lamps, f);
      const site = E.floods?.visible;
      E.spots?.forEach(({ sp, lampMat }) => { sp.intensity = site ? f * 2.6 : 0; lampMat.emissiveIntensity = site ? f * 3 : 0; });
      if (E.crownMat) E.crownMat.emissiveIntensity = this.stage >= 6 ? 0.2 + f * 2.2 : 0;
      if (E.lobbyMat) E.lobbyMat.emissiveIntensity = this.stage >= 9 ? f * 0.55 : 0;
      if (E.curtainMat) E.curtainMat.emissiveIntensity = (this.stage >= 9 ? 0.25 + f * 0.9 : 0) * (this.stage === 9 ? this.p : 1);
    }
    this.city?.setNight?.(f);
  }

  // Алаңдағы жұмысшылар: ғимарат бойымен жүреді, бір бөлігі орнында жұмыс істейді
  setWorkers(n) {
    const E = this.el; if (!E) return;
    E.workers.forEach(o => this.world.remove(o.w));
    const { W, L } = this.state, { fw, fd } = this.g, W2 = W / 2, L2 = L / 2;
    const r = (i) => Math.abs(Math.sin(i * 78.233 + 1.7) * 43758.5453) % 1;
    const inPlot = (v) => V(clamp(v.x, -W2 + 0.8, W2 - 0.8), 0, clamp(v.z, -L2 + 0.8, L2 - 0.8));
    E.workers = [];
    for (let k = 0; k < n; k++) {
      const side = k % 4, off = 1.3 + r(k) * 2.2, t0 = r(k + 11), t1 = r(k + 23);
      const half = side % 2 ? fd / 2 : fw / 2, along = (t) => (t * 2 - 1) * (half + 1);
      const P = (t) => side === 0 ? V(along(t), 0, fd / 2 + off) : side === 1 ? V(fw / 2 + off, 0, along(t)) : side === 2 ? V(along(t), 0, -fd / 2 - off) : V(-fw / 2 - off, 0, along(t));
      const idle = r(k + 5) < 0.3;
      const a = inPlot(P(t0)), b = idle ? a.clone() : inPlot(P(t1));
      const w = makeWorker(k % 3 === 1 ? MAT.vest2 : MAT.vest, [MAT.helmet, MAT.helmetY, MAT.helmetO][k % 3]);
      if (idle) w.rotation.y = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side];
      w.visible = E.cabins?.visible ?? false;
      this.world.add(w);
      E.workers.push({ w, a, b, idle, sp: 0.12 + r(k + 7) * 0.12, ph: r(k + 3) * 2 });
    }
    this.state.workers = n;
  }

  buildMachines() {
    const { W, L } = this.state, { fw, fd, H } = this.g;
    const W2 = W / 2, L2 = L / 2, E = this.el;
    const sc = clamp(Math.min(W, L) / 26, 0.6, 1.15); // техника масштабы учаске өлшеміне қарай
    this.sc = sc;
    this.roadZ = L2 + 2.4;

    // Бульдозер: ирек тазалау бағыты
    E.dozer = makeDozer(); E.dozer.scale.setScalar(sc); this.world.add(E.dozer);
    const m = 2.2 * sc, rows = 4, pts = [V(-W2 - 7, 0, this.roadZ), V(-W2 + m, 0, L2 - m)];
    for (let r = 0; r < rows; r++) {
      const z = lerp(L2 - m, -L2 + m, r / (rows - 1));
      const xs = r % 2 ? [W2 - m, -W2 + m] : [-W2 + m, W2 - m];
      pts.push(V(xs[0], 0, z), V(xs[1], 0, z));
    }
    pts.push(V(W2 - m - 1, 0, L2 - m));
    this.dozerPath = this.makePath(pts);
    // бульдозер әр бұтаның жанынан өтетін сәт
    E.bushes.forEach(b => {
      let best = 1e9, bp = 0.5;
      for (let i = 0; i <= 300; i++) {
        const p = this.pathAt(this.dozerPath, i / 300).pos, d = Math.hypot(p.x - b.x, p.z - b.z);
        if (d < best) { best = d; bp = i / 300; }
      }
      b.hit = bp * 0.9 + 0.05;
    });

    // Экскаватор
    E.exc = makeExcavator(); E.exc.scale.setScalar(sc); this.world.add(E.exc);
    this.excSpot = V(clamp(-fw / 2 - 1.2 * sc, -W2 + 2.2 * sc, 0), 0, clamp(fd / 2 + 2.0 * sc, 0, L2 - 1.8 * sc));
    this.excFace = Math.atan2(-(0 - this.excSpot.z), 0 - this.excSpot.x);
    const dumpAng = this.excFace + 1.5, reach = 5.2 * sc;
    E.pile = mesh(new THREE.ConeGeometry(1.7 * sc, 1.7 * sc, 10), MAT.dirt);
    E.pile.position.set(clamp(this.excSpot.x + Math.cos(dumpAng) * reach, -W2 + 1.5, W2 - 1.5), 0.85 * sc, clamp(this.excSpot.z - Math.sin(dumpAng) * reach, -L2 + 1.5, L2 - 1.5));
    this.world.add(E.pile);

    // Бетон араластырғыш және сервистік фургон
    E.mixer = makeMixer(); E.mixer.scale.setScalar(sc); this.world.add(E.mixer);
    E.van = makeVan(); E.van.scale.setScalar(sc); this.world.add(E.van);

    // Материалдар қоймасы (кран осы жерден алады)
    this.yard = V(clamp(fw / 2 + 2.2, 0, W2 - 1.6), 0.9, clamp(fd / 2 + 1.6, 0, L2 - 1.6));
    E.yard = new THREE.Group(); E.yard.position.set(this.yard.x, 0, this.yard.z);
    for (let i = 0; i < 3; i++) E.yard.add(box(3.2, 0.25, 0.3, MAT.steelDark, -0.3, i * 0.27, -0.9 + i * 0.05));
    const wk = this.state.wall || this.g.T.wall, wallMat = wk === 'brick' ? MAT.brick : wk === 'cinder' ? MAT.cinder : MAT.gblock;
    for (let k = 0; k < 3; k++) E.yard.add(box(1.1, 0.15, 1.1, MAT.wood, 0.9 + (k % 2) * 1.3, 0, 0.6 + Math.floor(k / 2) * 1.3), box(1.0, 0.8, 1.0, wallMat, 0.9 + (k % 2) * 1.3, 0.15, 0.6 + Math.floor(k / 2) * 1.3));
    for (let k = 0; k < 4; k++) E.yard.add(box(3.4, 0.1, 0.1, MAT.rebar, -0.4, 0.8 + k * 0.11, -1.4 + (k % 2) * 0.12));
    E.yard.add(box(1.4, 1.2, 0.3, MAT.glass, -1.0, 0, 0.7));
    this.world.add(E.yard);

    // Мұнаралы кран
    const cr = (this.cr = {});
    cr.x = clamp(fw / 2 + 2.8, 2, W2 - 1.2); cr.z = -clamp(fd / 2 + 2.8, 2, L2 - 1.2);
    cr.top = Math.max(16, H + this.y0 + 9);
    cr.jibL = Math.max(fw, fd) + Math.max(fw, fd) * 0.35 + 7;
    const G = (cr.group = new THREE.Group()); G.position.set(cr.x, 0, cr.z);
    G.add(box(4, 1, 4, MAT.concrete, 0, 0, 0));
    const mast = mesh(latticeMast(cr.top - 1, 1.7), MAT.mach); mast.position.y = 1; G.add(mast);
    const slew = (cr.slew = new THREE.Group()); slew.position.y = cr.top; G.add(slew);
    slew.add(cbox(2.2, 0.6, 2.2, MAT.dark, 0, 0.3, 0));
    slew.add(cbox(1.6, 1.4, 1.2, MAT.mach, 0.8, 1.2, 1.3), cbox(1.62, 0.8, 1.22, MAT.glass, 0.95, 1.35, 1.3));
    [mesh(latticeMast(5, 1.1), MAT.mach), mesh(truss(0.8, cr.jibL, 1.1, 1.0), MAT.mach), mesh(truss(-0.8, -cr.jibL * 0.32, 0.8, 1.0), MAT.mach)].forEach(o => { o.position.y = 0.6; slew.add(o); });
    const cjEnd = -cr.jibL * 0.32;
    for (let i = 0; i < 3; i++) slew.add(cbox(0.6, 1.6, 1.3, MAT.concrete, cjEnd + 0.6 + i * 0.65, -0.2, 0));
    const apex = V(0, 5.6, 0);
    slew.add(mesh(mergeGeometries([strut(apex, V(cr.jibL * 0.66, 1.7, 0), 0.05), strut(apex, V(cr.jibL, 1.7, 0), 0.05), strut(apex, V(cjEnd, 1.4, 0), 0.05)]), MAT.cable));
    const trolley = (cr.trolley = new THREE.Group()); trolley.position.set(cr.jibL * 0.6, 0.5, 0); slew.add(trolley);
    trolley.add(cbox(1.2, 0.35, 1.0, MAT.dark, 0, 0, 0));
    cr.cable = box(0.08, 1, 0.08, MAT.cable); trolley.add(cr.cable);
    const hook = (cr.hook = new THREE.Group()); trolley.add(hook);
    hook.add(cbox(0.7, 0.6, 0.45, MAT.mach, 0, -0.3, 0), cbox(0.72, 0.15, 0.47, MAT.dark, 0, -0.55, 0));
    const pay = (cr.pay = {});
    const P = (o) => { o.visible = false; hook.add(o); return o; };
    pay.beams = P(new THREE.Group()); for (let i = 0; i < 3; i++) pay.beams.add(cbox(3.6, 0.25, 0.3, MAT.steelDark, 0, -1.6 - i * 0.27, -0.3 + i * 0.3));
    pay.beams.add(mesh(mergeGeometries([strut(V(0, -0.6, 0), V(-1.5, -1.45, 0), 0.04), strut(V(0, -0.6, 0), V(1.5, -1.45, 0), 0.04)]), MAT.cable));
    pay.pallet = P(new THREE.Group()); pay.pallet.add(cbox(1.2, 0.15, 1.2, MAT.wood, 0, -1.9, 0), cbox(1.1, 0.8, 1.1, wallMat, 0, -1.43, 0));
    pay.pallet.add(mesh(mergeGeometries([strut(V(0, -0.6, 0), V(-0.55, -1.05, -0.55), 0.04), strut(V(0, -0.6, 0), V(0.55, -1.05, 0.55), 0.04)]), MAT.cable));
    pay.roof = P(new THREE.Group()); pay.roof.add(cbox(Math.min(fw, 5), 0.25, Math.min(fd, 5), this.state.type === 'house' ? RENDER_W : CAP, 0, -1.6, 0));
    pay.window = P(new THREE.Group()); pay.window.add(cbox(2.2, 1.5, 0.25, MAT.glass, 0, -1.6, 0), cbox(2.4, 0.12, 0.3, MAT.trim, 0, -0.85, 0));
    shadow(G);
    this.world.add(G);
    cr.hookY = cr.top - 4;
  }

  makePath(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return { pts, cum, total: cum[cum.length - 1] };
  }
  pathAt(P, f) {
    const d = clamp(f, 0, 1) * P.total;
    let i = 1; while (i < P.pts.length - 1 && P.cum[i] < d) i++;
    const a = P.pts[i - 1], b = P.pts[i], t = (d - P.cum[i - 1]) / Math.max(1e-6, P.cum[i] - P.cum[i - 1]);
    return { pos: a.clone().lerp(b, clamp(t, 0, 1)), dir: b.clone().sub(a).normalize() };
  }
  place(obj, pos, dir) { obj.position.set(pos.x, 0, pos.z); if (dir) obj.rotation.y = Math.atan2(-dir.z, dir.x); }

  // ================= кран =================
  craneTarget(pt) {
    const dx = pt.x - this.cr.x, dz = pt.z - this.cr.z;
    return { a: Math.atan2(-dz, dx), r: clamp(Math.hypot(dx, dz), 3, this.cr.jibL - 1.2) };
  }
  setCrane(a, r, hookY) {
    const cr = this.cr;
    cr.slew.rotation.y = a; cr.trolley.position.x = r;
    const len = Math.max(0.6, cr.top + 0.5 - hookY);
    cr.cable.scale.y = len; cr.cable.position.y = -len; cr.hook.position.y = -len;
    cr.angle = a; cr.r = r; cr.hookY = hookY;
  }
  setPayload(kind) { for (const [k, o] of Object.entries(this.cr.pay)) o.visible = k === kind; }
  // Бір көтеру циклі: қойма → ғимарат
  craneCycle(c, from, to, kind) {
    const A = this.craneTarget(from), B = this.craneTarget(to);
    const s1 = ease(seg(c, 0, 0.2)), s2 = ease(seg(c, 0.45, 0.7));
    const a = s2 > 0 ? lerpAng(A.a, B.a, s2) : lerpAng(B.a, A.a, s1);
    const r = s2 > 0 ? lerp(A.r, B.r, s2) : lerp(B.r, A.r, s1);
    const safe = this.cr.top - 3.5;
    const hy = keys(c, [[0, safe], [0.2, safe], [0.32, from.y + 2], [0.38, from.y + 2], [0.5, safe], [0.7, safe], [0.82, to.y + 2], [0.9, to.y + 2], [1, safe]]);
    this.setCrane(a, r, hy);
    this.setPayload(c > 0.35 && c < 0.88 ? kind : null);
  }

  // ================= сахна күйі: n-нен кіші кезеңдер дайын, n кезеңі p прогресінде =================
  pose(n, p) {
    const E = this.el, { W, L, floors } = this.state, { fw, fd, H, T } = this.g;
    const y0 = this.y0, fh = T.floorH, W2 = W / 2;
    const pr = (i) => (i < n ? 1 : i > n ? 0 : p);
    const show = (o, s) => { o.visible = s > 0.002; if (o.visible) o.scale.y = s; };
    this.stage = n; this.p = p;
    this.craneBusy = false;

    // 1-кезең: бульдозер, бұталар, учаске түсі, белгілеу
    const p1 = pr(1);
    E.bushes.forEach(b => {
      const k = seg(p1, b.hit - 0.01, b.hit + 0.05);
      b.m.visible = k < 1; b.m.scale.setScalar((b.s || 1) * (1 - k * 0.9)); b.m.position.y = b.y - k * 0.5;
    });
    E.plotMat.color.copy(ROUGH_C).lerp(FLAT_C, ease(seg(p1, 0.08, 0.92)));
    show(E.stakes, ease(seg(p1, 0.85, 1)) * (1 - seg(pr(3), 0.3, 0.45)));

    // 2-кезең: қазаншұңқыр
    const p2 = pr(2), dig = seg(p2, 0.2, 0.95);
    E.pit.visible = p2 > 0.15; E.pit.scale.set(lerp(0.15, 1, dig), 1, lerp(0.15, 1, dig));
    show(E.pitRim, ease(seg(p2, 0.3, 0.95)));
    E.pile.visible = dig > 0.05; E.pile.scale.setScalar(lerp(0.2, 1, dig));
    if (n >= 4) E.pile.scale.setScalar(Math.max(0.0, 1 - seg(n === 4 ? p : 1, 0, 1)) * 0.6 + 0.4);

    // 3-кезең: іргетас, кран өседі
    const p3 = pr(3);
    show(E.slab, ease(seg(p3, 0.35, 0.88)));
    show(E.rebar, n === 3 ? ease(seg(p, 0.04, 0.3)) : n > 3 ? 1 : 0);
    if (n > 3) E.rebar.visible = false;

    // 4–7 кезеңдер — кран материалдарды тасиды
    const cycles = (pp, nC) => {
      const q = seg(pp, 0.05, 0.97), k = Math.min(nC - 1, Math.floor(q * nC));
      return { k, c: q * nC - k, reveal: (k + seg(q * nC - k, 0.8, 0.92)) / nC };
    };
    const drop = (k, y) => { const o = [[-1, -1], [1, 1], [1, -1], [-1, 1]][k % 4]; return V((o[0] * fw) / 4, y, (o[1] * fd) / 4); };

    const p4 = pr(4), c4 = cycles(p4, 3);
    const fr = p4 >= 1 ? 1 : c4.reveal;
    const nf = Math.ceil(fr * floors - 1e-6);
    E.slabs.forEach((s, i) => (s.visible = i < nf));
    show(E.columns, fr);
    E.starters.visible = n === 4 && p > 0.05 && p < 0.99 || (n === 5 && p < 0.3);
    E.starters.position.y = y0 + nf * fh - 0.25;
    const p5 = pr(5), c5 = cycles(p5, 3);
    show(E.walls, p5 >= 1 ? 1 : c5.reveal);
    const p6 = pr(6), c6 = cycles(p6, 1);
    show(E.roof, p6 >= 1 ? 1 : ease(seg(c6.c, 0.82, 0.95)) * (p6 > 0 ? 1 : 0));
    const p7 = pr(7);
    E.winDark.count = Math.round(E.winN * seg(p7, 0.08, 0.95)); E.winDark.visible = E.winDark.count > 0;
    E.winFrame.count = E.winDark.count; E.winFrame.visible = E.winDark.visible;
    show(E.bands, ease(seg(p7, 0.3, 0.95)));
    if (E.balc) { const c = Math.round(E.balc.n * seg(p7, 0.15, 0.9)); E.balc.parts.forEach(m => { m.count = c; m.visible = c > 0; }); }
    if (E.curtain) show(E.curtain, ease(seg(p7, 0.05, 0.9)));
    if (E.floods) E.floods.visible = n >= 1 && n <= 9;

    // 8–10 кезеңдер
    const p8 = pr(8);
    show(E.eng, ease(seg(p8, 0.25, 0.9)));
    E.trench.visible = p8 > 0.2; E.trench.scale.set(1, 1, 1);
    const p9 = pr(9);
    E.winLit.count = Math.round(E.winN * seg(p9, 0.05, 0.95)); E.winLit.visible = E.winLit.count > 0;
    show(E.canopy, ease(seg(p9, 0.6, 0.9)));
    const p10 = pr(10);
    const lw = ease(seg(p10, 0.3, 0.7));
    E.lawn.visible = lw > 0.002; E.lawn.scale.set(lw, 1, lw);
    E.path.visible = lw > 0.5; E.path.scale.set(1, 1, seg(p10, 0.5, 0.75) || 0.001);
    if (E.land) show(E.land, ease(seg(p10, 0.4, 0.8)));
    E.trees.forEach((tr, k) => { const s = ease(seg(p10, 0.45 + (0.45 * k) / E.trees.length, 0.55 + (0.45 * k) / E.trees.length)); tr.visible = s > 0.01; tr.scale.setScalar(Math.max(0.01, s)); });
    E.yard.visible = n >= 3 && n <= 9;

    // ---------- алаң бөлшектері ----------
    const site = n >= 1 && !(n === 10 && p > 0.35);
    show(E.fence, n === 1 ? ease(seg(p, 0.05, 0.4)) : site ? 1 : 0);
    E.cabins.visible = site; E.workers.forEach(o => (o.w.visible = site));
    const sc5 = pr(5) >= 1 ? 1 : (n === 5 ? (cycles(p, 3).reveal + 0.08) : 0);
    show(E.scaffold, n >= 8 ? 0 : (n === 7 && p > 0.9 ? 1 - seg(p, 0.9, 1) : Math.min(1, sc5)));

    // ---------- техника ----------
    const R = this.roadZ;
    // Бульдозер
    E.dozer.visible = n <= 1;
    if (n === 0) this.place(E.dozer, V(-W2 - 7, 0, R), V(1, 0, 0));
    if (n === 1) {
      const a = this.pathAt(this.dozerPath, seg(p, 0, 0.96));
      this.place(E.dozer, a.pos, a.dir);
      E.dozer.userData.blade.position.y = p < 0.96 ? 0 : 0.25;
    }
    // Экскаватор
    const X = E.exc.userData;
    E.exc.visible = n === 2;
    if (n === 2) {
      const drive = ease(seg(p, 0, 0.18));
      const start = V(-W2 - 6, 0, R);
      const pos = start.clone().lerp(this.excSpot, drive);
      const startH = Math.atan2(-(this.excSpot.z - start.z), this.excSpot.x - start.x);
      E.exc.position.copy(pos);
      E.exc.rotation.y = lerpAng(startH, this.excFace, ease(seg(p, 0.18, 0.24)));
      const q = seg(p, 0.24, 0.97) * 3, c = p >= 0.97 ? 1 : q - Math.floor(q);
      const digging = p > 0.24 && p < 0.97;
      X.boom.rotation.z = digging ? keys(c, [[0, 0.45], [0.28, -0.25], [0.42, 0.6], [0.8, 0.6], [1, 0.45]]) : 0.55;
      X.stick.rotation.z = digging ? keys(c, [[0, -1.3], [0.28, -0.7], [0.42, -1.45], [0.8, -1.45], [1, -1.3]]) : -1.5;
      X.bucket.rotation.z = digging ? keys(c, [[0, -0.4], [0.28, -1.7], [0.62, -1.7], [0.74, 0.35], [1, -0.4]]) : -1.2;
      X.house.rotation.y = digging ? keys(c, [[0, 0], [0.42, 0], [0.62, 1.5], [0.8, 1.5], [1, 0]]) : 0;
      X.load.visible = digging && c > 0.28 && c < 0.72;
    }
    // Бетон араластырғыш (3-кезең)
    E.mixer.visible = n === 3 && p < 1;
    if (n === 3) {
      const stopX = clamp(fw / 2 * 0.3, -W2 + 4, W2 - 4);
      const x = p < 0.85 ? lerp(W2 + 14, stopX, ease(seg(p, 0, 0.22))) : lerp(stopX, -W2 - 16, ease(seg(p, 0.85, 1)));
      E.mixer.position.set(x, 0, R); E.mixer.rotation.y = Math.PI;
      this.mixerPour = p > 0.22 && p < 0.85;
    } else this.mixerPour = false;
    // Сервистік фургон (8-кезең)
    E.van.visible = n === 8 && p < 1;
    if (n === 8) {
      const stopX = -fw / 2;
      const x = p < 0.88 ? lerp(-W2 - 12, stopX, ease(seg(p, 0, 0.2))) : lerp(stopX, W2 + 14, ease(seg(p, 0.88, 1)));
      E.van.position.set(x, 0, R); E.van.rotation.y = 0;
    }

    // Кран: 3-кезеңде пайда болады, 10-кезеңде бөлшектеледі
    const cr = this.cr, G = cr.group;
    const grow = n < 3 ? 0 : n === 3 ? ease(seg(p, 0, 0.4)) : 1;
    const shrink = n === 10 ? ease(seg(p, 0.05, 0.4)) : 0;
    const cs = grow * (1 - shrink);
    G.visible = cs > 0.01 && n <= 10 && !(n === 10 && p >= 0.4);
    G.scale.set(1, Math.max(0.01, cs), 1);
    const lift = { 4: ['beams', c4, p4], 5: ['pallet', c5, p5], 6: ['roof', c6, p6], 7: ['window', cycles(p7, 2), p7] }[n];
    if (lift && p > 0 && p < 1) {
      const [kind, cy] = lift;
      const curTop = n === 4 ? y0 + Math.ceil(((cy.k + 1) / 3) * floors) * fh : y0 + H;
      const target = n === 6 ? V(0, y0 + H, 0) : drop(cy.k, n === 4 ? curTop : n === 5 ? y0 + ((cy.k + 1) / 3) * H : y0 + H * (0.4 + 0.3 * cy.k));
      this.craneCycle(cy.c, this.yard, target, kind);
      this.craneBusy = true;
    } else this.setPayload(null);

    if (E.curtainMat || E.spots) this.applyNight();
    if (this.onProgress) this.onProgress(n, p);
  }

  // ================= кезеңдерді басқару =================
  setStage(n, animate = true) {
    const prev = this.stage ?? 0;
    if (this.anim) this.finish(true);
    if (animate && n === prev + 1) { this.anim = { n, t: 0 }; this.pose(n, 0); }
    else { this.anim = null; this.pose(n, 1); }
  }
  isAnimating() { return !!this.anim; }
  finish(silent = false) {
    if (!this.anim) return;
    const n = this.anim.n; this.anim = null; this.pose(n, 1);
    if (!silent && this.onStageEnd) this.onStageEnd(n);
  }

  siteView() {
    const { W, L } = this.state;
    const h = Math.max(this.g.H + this.y0, this.cr ? this.cr.top * 0.6 : 0);
    const narrow = Math.pow(Math.min(1, this.camera.aspect / 1.2), -0.85);
    const d = Math.max(Math.max(W, L) * 1.35 + 12, h * 1.35) * narrow;
    const n = Math.hypot(0.75, 0.6, 0.85);
    const o = this.world.position;
    return { target: V(o.x, h * 0.3, o.z), pos: V(o.x + (d * 0.75) / n, h * 0.3 + (d * 0.6) / n, o.z + (d * 0.85) / n), min: Math.max(8, Math.max(W, L) * 0.4), max: d * 3 };
  }
  cityView() { return this.city.view(); }
  // Қаланы ауыстыру (макет ↔ нақты OSM картасы)
  setCity(city) {
    this.highlight(null);
    const old = this.city;
    if (old && old !== city) { old.group.removeFromParent(); old.group.traverse(o => { o.geometry?.dispose?.(); }); }
    this.city = city;
    const R = city.bounds?.R || 400;
    this.camera.far = Math.max(2500, R * 14); this.camera.updateProjectionMatrix();
    const cs = city.cloudScale || 1; this.wx.clouds.scale.set(cs, cs * 0.7, cs);
    this._envK = null;
    this.setWeather(this.wx.kind || 'clear');
    if (this.mode === 'site') city.setFocus(true);
  }
  applyView(v) { this.controls.target.copy(v.target); this.camera.position.copy(v.pos); this.controls.minDistance = v.min; this.controls.maxDistance = v.max; this.controls.update(); }
  flyTo(v, dur = 1.6) {
    this.controls.minDistance = Math.min(this.controls.minDistance, v.min); this.controls.maxDistance = Math.max(this.controls.maxDistance, v.max);
    this.fly = { v, t: 0, dur, p0: this.camera.position.clone(), t0: this.controls.target.clone() };
  }
  // Карта режимі: сол батырма — жылжыту (Google Maps сияқты), оң батырма — айналдыру; учаскеде керісінше
  setControlScheme(city) {
    const C = this.controls, M = THREE.MOUSE, T = THREE.TOUCH;
    C.mouseButtons = city ? { LEFT: M.PAN, MIDDLE: M.DOLLY, RIGHT: M.ROTATE } : { LEFT: M.ROTATE, MIDDLE: M.DOLLY, RIGHT: M.PAN };
    C.touches = city ? { ONE: T.PAN, TWO: T.DOLLY_ROTATE } : { ONE: T.ROTATE, TWO: T.DOLLY_PAN };
  }
  showCity(animate = true) { this.setControlScheme(true); this.mode = 'city'; this.city.setFocus(false); this.setWeather(this.wx.kind); this.updateSun(); animate ? this.flyTo(this.cityView()) : this.applyView(this.cityView()); }
  goSite(animate = true) { this.setControlScheme(false); this.mode = 'site'; this.city.setFocus(true); this.setWeather(this.wx.kind); this.updateSun(); animate ? this.flyTo(this.siteView(), 2.0) : this.applyView(this.siteView()); }
  fitCamera() { this.mode === 'site' ? this.applyView(this.siteView()) : this.applyView(this.cityView()); }
  updateSun() {
    const city = this.mode === 'city', c = this.sun.shadow.camera;
    this.sun.castShadow = !city;   // қала режимінде көлеңкелер өшірулі: үлкен қашықтықта олар «дірілдейді»
    const o = city ? this.cityView().target : this.world.position;
    const s = city ? Math.min(1500, (this.city.bounds?.R || 400) * 1.05) : Math.max(this.state.W, this.state.L, this.g.H + 10) * 1.1;
    this.sun.target.position.copy(o);
    const d = this.sunDir || new THREE.Vector3(0.45, 0.8, 0.3).normalize();
    this.sun.position.set(o.x + d.x * s * 2, d.y * s * 2, o.z + d.z * s * 2);
    c.left = c.bottom = -s * 1.2; c.right = c.top = s * 1.2; c.far = s * 6; c.near = 1;
    c.updateProjectionMatrix();
  }

  // ================= ауа райы =================
  buildWeather() {
    const W = (this.wx = {});
    W.clouds = new THREE.Group(); this.scene.add(W.clouds);
    // Бұлттар — бу сияқты жартылай мөлдір: әр шоғыр жұмсақ спрайттардан тұрады
    W.cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    const r = (i) => Math.abs(Math.sin(i * 91.7) * 4375.85) % 1;
    for (let k = 0; k < 44; k++) {
      const c = new THREE.Group(), np = 7 + Math.floor(r(k + 3) * 5), len = 70 + r(k + 9) * 80;
      for (let i = 0; i < np; i++) {
        const t = i / (np - 1), sz = (34 + r(k * 7 + i) * 30) * (0.6 + Math.sin(t * Math.PI) * 0.6);
        const sp = new THREE.Sprite(W.cloudMat); sp.scale.set(sz * 1.5, sz, 1);
        sp.position.set((t - 0.5) * len + (r(i + k) - 0.5) * 14, Math.sin(t * Math.PI) * 6 + r(i * 3 + k) * 4, (r(i * 5 + k) - 0.5) * 40);
        c.add(sp);
      }
      c.position.set((r(k) - 0.5) * 1200, 160 + r(k + 40) * 70, (r(k + 80) - 0.5) * 1000);
      c.userData.v = 3 + r(k + 5) * 4;
      W.clouds.add(c);
    }
    const N = 5000, pos = new Float32Array(N * 6);
    W.rainGeo = new THREE.BufferGeometry(); W.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    W.rain = new THREE.LineSegments(W.rainGeo, new THREE.LineBasicMaterial({ color: 0xaed4e6, transparent: true, opacity: 0.55 }));
    W.rain.frustumCulled = false; this.scene.add(W.rain);
    const S = 3500, sp = new Float32Array(S * 3);
    W.snowGeo = new THREE.BufferGeometry(); W.snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    W.snow = new THREE.Points(W.snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0.9 }));
    W.snow.frustumCulled = false; this.scene.add(W.snow);
    W.N = N; W.S = S; W.seeded = false;
  }
  setWeather(kind) { this.wx.kind = kind; this.wx.seeded = false; this.applyLighting(); }
  // Аспан, күн, жарық: ауа райы × тәулік уақыты
  // Қызылордадағы күн: биіктігі (°) және азимуты (оңтүстіктен батысқа, рад) — астрономиялық формула
  solar(hour = this.hour ?? 13) { return solarAt(hour); }
  setHour(h) { this.hour = ((h % 24) + 24) % 24; this.applyLighting(); }
  setTime(kind) { const S = this.solar(); this.setHour({ day: 13, evening: S.set - 0.15, night: 22.5 }[kind] ?? 13); }
  // Аспан, күн, жарық: ауа райы × күннің нақты биіктігі (жүгірткімен жылжиды)
  applyLighting() {
    const W = this.wx, kind = W.kind || 'clear';
    const C = (h) => new THREE.Color(h), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const grey = kind === 'clear' ? 0 : kind === 'cloudy' ? 0.45 : 0.65;
    const DAY = {
      clear:  { top: 0x2a74d0, mid: 0x86c2ee, bot: 0xd6e8f0, sun: 2.1, hemi: 0.7, clouds: 14 },
      cloudy: { top: 0x5a6b79, mid: 0x9fadb6, bot: 0xc2c9cc, sun: 1.2, hemi: 0.95, clouds: 44 },
      rain:   { top: 0x39434d, mid: 0x6f7c84, bot: 0x8a9498, sun: 0.55, hemi: 0.62, clouds: 44 },
      snow:   { top: 0x7a8690, mid: 0xbfc8cd, bot: 0xdde2e4, sun: 1.1, hemi: 1.0, clouds: 44 },
    }[kind];
    const g = (a, b) => C(a).lerp(C(b), grey);
    const P = {
      day: { top: C(DAY.top), mid: C(DAY.mid), bot: C(DAY.bot), sunC: C(0xfff6e8), cloudC: kind === 'clear' ? C(0xffffff) : C(kind === 'rain' ? 0x8d979b : 0xdfe3e2), hemiSky: C(0xeaf4ff), hemiG: C(0x3a3226), sun: DAY.sun, hemi: DAY.hemi },
      eve: { top: g(0x27305e, 0x2c3140), mid: g(0xee8a50, 0x8a6f68), bot: g(0xf7c48c, 0xa59088), sunC: C(0xffa565), cloudC: g(0xf4bfa0, 0x9a8a88), hemiSky: C(0xffc9a0), hemiG: C(0x2a2230), sun: 1.05 * (1 - grey * 0.5), hemi: 0.42 },
      night: { top: C(0x030712), mid: C(0x0d1730).lerp(C(0x1a1f2a), grey), bot: C(0x1a2742).lerp(C(0x262b36), grey), sunC: C(0x8fa8ff), cloudC: C(0x3a4258), hemiSky: C(0x3a4c7a), hemiG: C(0x0a0c10), sun: 0.32, hemi: 0.22 },
    };
    const S = this.solar(), el = S.el;
    let A, B, t;
    if (el >= 14) { A = P.day; B = P.day; t = 0; }
    else if (el >= 2) { A = P.eve; B = P.day; t = (el - 2) / 12; }
    else if (el >= -7) { A = P.night; B = P.eve; t = (el + 7) / 9; }
    else { A = P.night; B = P.night; t = 0; }
    const mix = (k) => typeof A[k] === 'number' ? A[k] + (B[k] - A[k]) * t : A[k].clone().lerp(B[k], t);
    const top = mix('top'), mid = mix('mid'), bot = mix('bot');
    const U = this.sky.userData.uni; U.top.value.copy(top); U.mid.value.copy(mid); U.bot.value.copy(bot);
    const night = 1 - sm(-5, 6, el);
    this.tod = el > 8 ? 'day' : el > -6 ? 'evening' : 'night';
    this.sky.userData.stars.material.opacity = (1 - sm(-12, -3, el)) * (kind === 'clear' ? 0.95 : 0.25);
    this.scene.background.copy(bot); this.scene.fog.color.copy(bot.clone().lerp(mid, 0.35));
    W.fogK = { clear: [3.5, 12], cloudy: [2.5, 9], rain: [1.2, 5], snow: [1.4, 5.5] }[kind];
    if (night > 0.9) W.fogK = [W.fogK[0] * 1.4, W.fogK[1] * 1.3];
    this.sun.color.copy(mix('sunC')); this.sun.intensity = mix('sun');
    this.hemi.color.copy(mix('hemiSky')); this.hemi.groundColor.copy(mix('hemiG')); this.hemi.intensity = mix('hemi');
    W.cloudMat.color.copy(mix('cloudC'));
    W.cloudMat.opacity = (kind === 'clear' ? 0.8 : 0.92) * (1 - night * 0.4);
    W.clouds.children.forEach((c, k) => (c.visible = k < (DAY.clouds ?? 12)));
    W.rain.visible = kind === 'rain'; W.snow.visible = kind === 'snow';
    // Күн бағыты: күндіз — нақты азимут/биіктік, түнде — ай (қарама-қарсы жақтан)
    const dirOf = (az, e) => new THREE.Vector3(-Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
    this.sunDir = el > -4 ? dirOf(S.az, Math.max(S.elR, 4 * Math.PI / 180)) : dirOf(S.az + Math.PI, 0.7);
    const sd = this.sky.userData;
    sd.sunDisc.visible = el > -3 && grey < 0.6; sd.sunDisc.position.copy(dirOf(S.az, S.elR).multiplyScalar(0.9));
    sd.sunDisc.material.color.copy(C(0xffffff).lerp(C(0xff8a3d), 1 - sm(0, 20, el)));
    sd.moon.visible = el < -4 && grey < 0.6; sd.moon.position.copy(dirOf(S.az + Math.PI, 0.7).multiplyScalar(0.9));
    this.nightF = night;
    this.envK = 0.1 + 0.9 * sm(-6, 10, el);
    this.updateSun();
    this.applyNight();
  }
  // Қоршаған орта шағылысының қарқыны (кеште/түнде IBL сахнаны жарық етпеуі үшін)
  applyEnv() {
    const k = this.envK ?? 1, seen = new Set();
    this.scene.traverse(o => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(m => { if (seen.has(m) || m.envMapIntensity === undefined) return; seen.add(m); if (m.userData.envBase === undefined) m.userData.envBase = m.envMapIntensity; m.envMapIntensity = m.userData.envBase * k; });
    });
  }
  updateWeather(dt, t) {
    const W = this.wx, c = this.controls.target, span = this.mode === 'city' ? 600 : 160, hgt = this.mode === 'city' ? 220 : 120;
    W.clouds.children.forEach(cl => { cl.position.x += cl.userData.v * dt; if (cl.position.x > 600) cl.position.x = -600; });
    const R = () => Math.random();
    if (W.rain.visible) {
      const a = W.rainGeo.attributes.position.array;
      for (let i = 0; i < W.N; i++) {
        const k = i * 6;
        let y = a[k + 1] - 95 * dt;
        if (!W.seeded || y < 0 || Math.abs(a[k] - c.x) > span || Math.abs(a[k + 2] - c.z) > span) {
          a[k] = c.x + (R() - 0.5) * 2 * span; a[k + 2] = c.z + (R() - 0.5) * 2 * span; y = W.seeded ? hgt : R() * hgt;
        }
        a[k + 1] = y; a[k + 3] = a[k] + 0.3; a[k + 4] = y + 2.6; a[k + 5] = a[k + 2];
      }
      W.rainGeo.attributes.position.needsUpdate = true;
    }
    if (W.snow.visible) {
      const a = W.snowGeo.attributes.position.array;
      for (let i = 0; i < W.S; i++) {
        const k = i * 3;
        let y = a[k + 1] - 6 * dt;
        if (!W.seeded || y < 0 || Math.abs(a[k] - c.x) > span || Math.abs(a[k + 2] - c.z) > span) {
          a[k] = c.x + (R() - 0.5) * 2 * span; a[k + 2] = c.z + (R() - 0.5) * 2 * span; y = W.seeded ? hgt : R() * hgt;
        }
        a[k + 1] = y; a[k] += Math.sin(t + i) * 0.02;
      }
      W.snowGeo.attributes.position.needsUpdate = true;
      W.snow.material.size = this.mode === 'city' ? 1.6 : 0.45;
    }
    if (W.rain.visible || W.snow.visible) W.seeded = true;
  }

  // Таңдалған ғимарат айналасындағы жасыл жиектеме
  highlight(obj) {
    if (this.hl) { this.hl.removeFromParent(); this.hl = null; }
    if (!obj || !obj.geometry || obj.isSprite) return;
    this.hl = new THREE.LineSegments(new THREE.EdgesGeometry(obj.geometry), new THREE.LineBasicMaterial({ color: 0x22c55e }));
    obj.updateMatrixWorld(); this.hl.applyMatrix4(obj.matrixWorld); this.scene.add(this.hl);
  }

  rotate(dx) { this.pendRot += dx; }
  zoom(f) { this.targetZoom *= f; }
  applyZoom(f) {
    const t = this.controls.target, p = this.camera.position, v = p.clone().sub(t);
    p.copy(t).add(v.setLength(clamp(v.length() * f, this.controls.minDistance, this.controls.maxDistance)));
  }
  snapshot() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }
  adaptQuality(dt) {
    const P = this.perf; P.acc += dt; P.n++;
    if (P.acc < 2) return;
    const ft = P.acc / P.n; P.acc = 0; P.n = 0;          // 2 секундтағы орташа кадр уақыты
    let d = this.dpr;
    if (ft > 1 / 32 && d > 0.75) d = Math.max(0.75, d - 0.25);
    else if (ft < 1 / 55 && d < this.dprMax) d = Math.min(this.dprMax, d + 0.25);
    if (d !== this.dpr) { this.dpr = d; this.renderer.setPixelRatio(d); this.resize(); }
  }

  tick() {
    const raw = this.clock.getDelta(), dt = Math.min(raw, 0.05), t = this.clock.elapsedTime;
    if (raw < 0.5) this.adaptQuality(raw);
    if (this.anim) {
      this.anim.t += dt;
      const p = Math.min(1, this.anim.t / STAGE_DURATION);
      if (p >= 1) this.finish(); else this.pose(this.anim.n, p);
    }
    const E = this.el;
    if (E) {
      // араластырғыш үнемі айналады, құю кезінде жылдамырақ
      if (E.mixer.visible) E.mixer.userData.drum.rotation.x += dt * (this.mixerPour ? 7 : 2);
      // жұмыс істеп тұрған техника корпусының тербелуі
      if (E.dozer.visible && this.anim?.n === 1) E.dozer.position.y = Math.abs(Math.sin(t * 18)) * 0.04;
      // бос тұрған кран баяу бұрылып, ілгегімен «тыныс алады»
      if (this.cr?.group.visible && !this.craneBusy) {
        const base = this.craneTarget(V(0, 0, 0)).a;
        const a = base + Math.sin(t * 0.25) * 0.5;
        this.setCrane(lerpAng(this.cr.angle ?? a, a, Math.min(1, dt * 2)), lerp(this.cr.r ?? 8, this.cr.jibL * 0.55, Math.min(1, dt * 1.5)), lerp(this.cr.hookY ?? 10, this.cr.top - 5 + Math.sin(t * 0.8) * 1.2, Math.min(1, dt * 1.5)));
      }
    }
    const k = 1 - Math.pow(0.001, dt);
    if (Math.abs(this.pendRot) > 1e-4) {      // қимылмен айналдыру: камера нысананы айналып ұшады
      const step = this.pendRot * k, tg = this.controls.target, v = this.camera.position.clone().sub(tg);
      v.applyAxisAngle(UP, -step); this.camera.position.copy(tg).add(v); this.pendRot -= step;
    }
    if (this.keys.size && !this.fly) {      // пернетақтамен жылжыту
      const K = this.keys, f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
      const r = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0), q = (K.has('KeyE') ? 1 : 0) - (K.has('KeyQ') ? 1 : 0);
      if (f || r || q) {
        const tg = this.controls.target, v = this.camera.position.clone().sub(tg), dist = v.length();
        const fwd = new THREE.Vector3(-v.x, 0, -v.z).normalize(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        const mv = fwd.multiplyScalar(f).add(right.multiplyScalar(r)).multiplyScalar(dist * 0.9 * dt);
        tg.add(mv); this.camera.position.add(mv);
        if (q) { v.applyAxisAngle(UP, q * dt * 1.2); this.camera.position.copy(tg).add(v); }
      }
    }
    if (this.fly) {
      const f = this.fly; f.t += dt; const e = ease(Math.min(1, f.t / f.dur));
      this.camera.position.lerpVectors(f.p0, f.v.pos, e);
      this.controls.target.lerpVectors(f.t0, f.v.target, e);
      if (f.t >= f.dur) { this.applyView(f.v); this.fly = null; }
    }
    this.city.update(dt, t);
    WATER_TIME.value = t;
    this.sky.position.copy(this.camera.position); this.sky.scale.setScalar(this.camera.far * 0.5);
    if (this.el?.beacon) this.el.beacon.material.emissiveIntensity = 0.6 + (Math.sin(t * 3) > 0.6 ? 2.5 : 0);
    { // тұман камера қашықтығына байланысты — алыстағанда сахна қараймайды
      const dist = this.camera.position.distanceTo(this.controls.target), k = this.wx.fogK || [3.5, 12];
      this.scene.fog.near = dist * k[0]; this.scene.fog.far = dist * k[1];
    }
    this.updateWeather(dt, t);
    if (this.el?.workers) this.el.workers.forEach(o => {
      if (!o.w.visible) return;
      const U = o.w.userData;
      if (o.idle) {                     // орнында жұмыс істейді: қолын сермейді (балға/күрек)
        o.w.position.copy(o.a);
        U.armR.rotation.z = -0.6 - Math.abs(Math.sin(t * 5 + o.ph * 7)) * 1.1; U.armL.rotation.z = -0.3;
        U.hipL.rotation.z = U.hipR.rotation.z = 0;
        return;
      }
      const q = (t * o.sp + o.ph) % 2, f = q < 1 ? q : 2 - q;
      o.w.position.lerpVectors(o.a, o.b, f);
      const d = o.b.clone().sub(o.a); o.w.rotation.y = Math.atan2(-d.z, d.x) + (q < 1 ? 0 : Math.PI);
      const sw = Math.sin(t * 8 + o.ph * 10) * 0.5;
      U.hipL.rotation.z = sw; U.hipR.rotation.z = -sw; U.armL.rotation.z = -sw * 0.8; U.armR.rotation.z = sw * 0.8;
    });
    if (Math.abs(this.targetZoom - 1) > 0.0005) { const step = Math.pow(this.targetZoom, k); this.applyZoom(step); this.targetZoom /= step; }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
