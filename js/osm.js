// Қызылорданың нақты картасы OpenStreetMap-тен (© OpenStreetMap қатысушылары, ODbL).
// 1) Жүктеу: data/kyzylorda.json → браузер кэші (IndexedDB) → Overpass API.
// 2) Ықшам форматқа түрлендіру (қала орталығынан метрмен).
// 3) 3D құру: қабат санына қарай ғимараттар (терезелер, жеке үйлердің шатырлары), көшелер, толқынды су,
//    темір жол, саябақтар, ағаштар, көліктер, көше шамдары, жазулар.
// 4) Бос учаскелер: OSM landuse=construction/brownfield/greenfield + жол бойындағы бос жерлерді талдау.
import * as THREE from 'three';
import { buildingCard, factsFor, LEFT_BANK } from './facts.js';
import { waterMaterial, planarUV, windowTextures, makeLamps, setNightLamps, carGeometry, makeCarLights } from './env.js';

// Қызылорда орталығы ≈ 44°51′30″ с. е., 65°30′15″ ш. б.
export const CENTER = { lat: 44.8584, lon: 65.5041 };
// Жылдамдық үшін карта тек орталық аймақпен шектеледі (CLIP полигоны, [ендік, бойлық]).
export const CLIP = [[44.8726, 65.4544], [44.8783, 65.4674], [44.881, 65.4785], [44.8835, 65.4993], [44.8824, 65.5109], [44.8736, 65.5205],
  [44.867, 65.5264], [44.8629, 65.5397], [44.8549, 65.5474], [44.8445, 65.5498], [44.8319, 65.5487], [44.826, 65.5452], [44.8157, 65.542],
  [44.8065, 65.5389], [44.798, 65.5332], [44.7919, 65.5191], [44.7868, 65.502], [44.7874, 65.4969], [44.7963, 65.4895], [44.8139, 65.4815],
  [44.8196, 65.4786], [44.8274, 65.4671], [44.8336, 65.4562], [44.8397, 65.4508], [44.8448, 65.4488], [44.8596, 65.4497]];
export const BBOX = { s: 44.786, w: 65.447, n: 44.885, e: 65.551 };  // CLIP полигонының шекарасы
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
const FORMAT = 'stroyplan-map-1';

export function overpassQuery(b = BBOX) {
  const bb = `${b.s},${b.w},${b.n},${b.e}`;
  return `[out:json][timeout:180];
(
  way["building"](${bb});
  relation["building"]["type"="multipolygon"](${bb});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)$"](${bb});
  way["waterway"~"^(river|canal)$"](${bb});
  way["natural"="water"](${bb});
  relation["natural"="water"](${bb});
  way["railway"="rail"](${bb});
  way["leisure"~"^(park|garden|stadium|pitch)$"](${bb});
  way["landuse"~"^(construction|brownfield|greenfield|grass|forest|cemetery|recreation_ground)$"](${bb});
  relation["landuse"~"^(construction|brownfield|greenfield)$"](${bb});
);
out geom qt;`;
}

// ---------- IndexedDB кэші ----------
const DB = 'stroyplan-map', STORE = 'maps', KEY = 'kyzylorda-v1';
function idb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function cacheGet() {
  try { const db = await idb(); return await new Promise(res => { const q = db.transaction(STORE).objectStore(STORE).get(KEY); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
  catch { return null; }
}
async function cachePut(v) {
  try { const db = await idb(); db.transaction(STORE, 'readwrite').objectStore(STORE).put(v, KEY); } catch { /* кэшсіз */ }
}

// Картаны жүктеу: қосымшаның жанындағы файл → кэш → Overpass
export async function loadMapData(onStatus = () => {}) {
  if (location.protocol.startsWith('http')) {
    try {
      onStatus('data/kyzylorda.json карта файлын іздеп жатырмын…');
      const r = await fetch('data/kyzylorda.json', { cache: 'force-cache' });
      if (r.ok) { const d = toMapData(await r.json()); if (d) return { data: d, source: 'data/kyzylorda.json файлы' }; }
    } catch { /* файл жоқ */ }
  }
  onStatus('Сақталған картаны тексеріп жатырмын…');
  const cached = await cacheGet();
  if (cached?.format === FORMAT) return { data: cached, source: 'браузердегі сақталған көшірме' };
  const q = overpassQuery();
  let lastErr;
  for (const url of ENDPOINTS) {
    const ctrl = new AbortController(), t0 = Date.now();
    const tick = setInterval(() => onStatus(`OpenStreetMap жүктелуде: ${new URL(url).host} · ${Math.round((Date.now() - t0) / 1000)} с`), 500);
    const to = setTimeout(() => ctrl.abort(), 120000);
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      onStatus('OSM деректерін өңдеп жатырмын…');
      const d = toMapData(await r.json());
      if (!d || !d.buildings.length) throw new Error('бос жауап');
      cachePut(d);
      return { data: d, source: 'OpenStreetMap (' + new URL(url).host + ')' };
    } catch (e) { lastErr = e; }
    finally { clearInterval(tick); clearTimeout(to); }
  }
  throw lastErr || new Error('OpenStreetMap-пен байланыс жоқ');
}
export async function saveToCache(d) { await cachePut(d); }

// ---------- OSM → ықшам формат ----------
const kx = 111320 * Math.cos((CENTER.lat * Math.PI) / 180), kz = 110574;
const proj = (p) => [Math.round((p.lon - CENTER.lon) * kx * 10) / 10, Math.round(-(p.lat - CENTER.lat) * kz * 10) / 10];
const flat = (geom) => { const a = []; geom.forEach(p => a.push(...proj(p))); return a; };

function ringArea(r) { let s = 0; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n; s += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; } return Math.abs(s) / 2; }
function closeRing(a) { // бірінші нүктенің қайталануын алып тастау
  if (a.length >= 4 && a[0] === a[a.length - 2] && a[1] === a[a.length - 1]) return a.slice(0, -2);
  return a;
}
function stitch(segs) { // мультиполигон бөліктерін тұйық сақиналарға тігу
  const rings = [], pool = segs.map(s => s.slice());
  while (pool.length) {
    let ring = pool.shift(), guard = 0;
    while (guard++ < 500) {
      const ex = ring[ring.length - 2], ez = ring[ring.length - 1];
      if (ring.length > 6 && Math.hypot(ex - ring[0], ez - ring[1]) < 0.5) break;
      let found = false;
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i], n = s.length;
        if (Math.hypot(s[0] - ex, s[1] - ez) < 0.5) { ring = ring.concat(s.slice(2)); pool.splice(i, 1); found = true; break; }
        if (Math.hypot(s[n - 2] - ex, s[n - 1] - ez) < 0.5) { const rv = []; for (let k = n - 2; k >= 0; k -= 2) rv.push(s[k], s[k + 1]); ring = ring.concat(rv.slice(2)); pool.splice(i, 1); found = true; break; }
      }
      if (!found) break;
    }
    if (ring.length >= 8) rings.push(closeRing(ring));
  }
  return rings;
}
function polysOf(el) {
  if (el.type === 'way' && el.geometry?.length >= 4) return [closeRing(flat(el.geometry))];
  if (el.type === 'relation' && el.members) return stitch(el.members.filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry?.length >= 2).map(m => flat(m.geometry)));
  return [];
}

const ROAD_W = { motorway: 18, trunk: 16, primary: 14, secondary: 12, tertiary: 10, unclassified: 7, residential: 6.5, living_street: 5, service: 4 };
const ROAD_RANK = { motorway: 5, trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1, living_street: 1, service: 0 };

function buildingInfo(t, area) {
  const b = t.building;
  let cat = 'other', h = area > 600 ? 12 : area > 200 ? 7 : 4.5;
  if (/^(house|detached|semidetached_house|bungalow|residential|terrace|farm)$/.test(b)) { cat = 'house'; h = area > 400 ? 9 : 5; }
  else if (/^(apartments|dormitory|flats)$/.test(b)) { cat = 'apart'; h = area > 350 ? 16 : 10; }
  else if (t.shop === 'mall' || /(mall|молл|трц|трк|торгов|сауда)/i.test(t.name || '')) { cat = 'mall'; h = area > 3000 ? 16 : 12; }
  else if (/^(commercial|retail|office|supermarket|kiosk|hotel)$/.test(b)) { cat = 'comm'; h = area > 800 ? 12 : 7; }
  else if (/^(industrial|warehouse|factory|hangar|service)$/.test(b)) { cat = 'ind'; h = 8; }
  else if (/^(school|kindergarten|university|college|hospital|public|government|civic|train_station|transportation)$/.test(b)) { cat = 'pub'; h = 12; }
  else if (/^(mosque|church|religious|cathedral|temple)$/.test(b) || t.amenity === 'place_of_worship') { cat = 'rel'; h = 16; }
  else if (/^(garage|garages|shed|hut|roof|carport|cabin)$/.test(b)) { cat = 'gar'; h = 3; }
  const lv = parseFloat(t['building:levels']), hh = parseFloat(t.height);
  if (hh > 0) h = hh; else if (lv > 0) h = lv * 3.2 + 1;
  return { cat, h: Math.min(150, Math.max(2.5, h)), lv: lv > 0 ? lv : null };
}

export function toMapData(json) {
  if (!json) return null;
  if (json.format === FORMAT) return json;
  if (!Array.isArray(json.elements)) return null;
  const d = { format: FORMAT, center: CENTER, attribution: '© OpenStreetMap қатысушылары (ODbL)', created: new Date().toISOString(),
    buildings: [], roads: [], waterPolys: [], waterLines: [], rails: [], green: [], landuse: [] };
  for (const el of json.elements) {
    const t = el.tags || {};
    if (t.building && t.building !== 'no') {
      for (const r of polysOf(el)) {
        const a = ringArea(r); if (a < 8 || r.length < 6) continue; const bi = buildingInfo(t, a);
        const b = { p: r, h: bi.h, c: bi.cat, n: t.name || undefined };
        if (t.name || a > 1200 || t.shop || t.amenity || t.tourism) b.i = { lv: bi.lv || undefined, sd: t.start_date || undefined, ad: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ') || undefined };
        d.buildings.push(b);
      }
    } else if (t.highway && ROAD_W[t.highway] && el.geometry) {
      d.roads.push({ p: flat(el.geometry), k: t.highway, n: t.name || t['name:ru'] || undefined });
    } else if (t.waterway && el.geometry) {
      d.waterLines.push({ p: flat(el.geometry), k: t.waterway, n: t.name || undefined });
    } else if (t.natural === 'water') {
      polysOf(el).forEach(r => d.waterPolys.push({ p: r, n: t.name || undefined }));
    } else if (t.railway === 'rail' && el.geometry) {
      d.rails.push({ p: flat(el.geometry) });
    } else if (t.leisure || /^(grass|forest|cemetery|recreation_ground)$/.test(t.landuse || '')) {
      polysOf(el).forEach(r => d.green.push({ p: r, k: t.leisure || t.landuse, n: t.name || undefined }));
    } else if (/^(construction|brownfield|greenfield)$/.test(t.landuse || '')) {
      polysOf(el).forEach(r => d.landuse.push({ p: r, k: t.landuse, n: t.name || undefined }));
    }
  }
  return d;
}

// ---------- аймақты кесу (ескі толық кэш те осы арқылы өтеді) ----------
const CLIP_XZ = (() => { const a = []; CLIP.forEach(([lat, lon]) => a.push(...proj({ lat, lon }))); return a; })();
function clipLine(p, inside) { // сызықты аймақ ішіндегі бөліктерге бөлу
  const runs = []; let cur = [];
  for (let i = 0; i < p.length; i += 2) {
    if (inside(p[i], p[i + 1])) cur.push(p[i], p[i + 1]);
    else { if (cur.length >= 4) runs.push(cur); cur = []; }
  }
  if (cur.length >= 4) runs.push(cur);
  return runs;
}
export function clipMapData(d) {
  if (!d || d.clipped === CLIP_XZ.length) return d;
  const inP = (x, z) => pointInPoly(x, z, CLIP_XZ);
  const [a, b, c, e] = bboxOf(CLIP_XZ), m = 400;   // су сызықтары үшін кеңірек шекара
  const inWide = (x, z) => x > a - m && x < c + m && z > b - m && z < e + m;
  const mid = (r) => { const q = bboxOf(r); return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; };
  const lines = (arr, f) => { const out = []; arr.forEach(o => clipLine(o.p, f).forEach(p => out.push({ ...o, p }))); return out; };
  const anyIn = (r, f) => { for (let i = 0; i < r.length; i += 2) if (f(r[i], r[i + 1])) return true; return false; };
  return { ...d, clipped: CLIP_XZ.length,
    buildings: d.buildings.filter(o => inP(...mid(o.p))),
    roads: lines(d.roads, inP), rails: lines(d.rails, inP), waterLines: lines(d.waterLines, inWide),
    waterPolys: d.waterPolys.filter(o => anyIn(o.p, inWide)),
    green: d.green.filter(o => inP(...mid(o.p))), landuse: d.landuse.filter(o => inP(...mid(o.p))) };
}

// ---------- геометрия ----------
const LANDMARKS = new Set(['aytbay', 'station', 'muratbayev', 'kaisar', 'theatre', 'airport']);
const COLORS = { house: 0xd9c6a2, apart: 0xe9e4d8, comm: 0xcfdbe0, mall: 0xdfe8ec, ind: 0xb9b4aa, pub: 0xf1e3bf, rel: 0xf7f7f3, gar: 0xa9a59d, other: 0xd6d0c4 };
const pts2 = (a) => { const out = []; for (let i = 0; i < a.length; i += 2) out.push(new THREE.Vector2(a[i], a[i + 1])); return out; };
function pointInPoly(x, z, r) {
  let inside = false;
  for (let i = 0, n = r.length / 2, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function bboxOf(r) { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); e = Math.max(e, r[i + 1]); } return [a, b, c, e]; }

class Buf { // бір геометрияға біріктіруге арналған жинақтауыш
  constructor() { this.pos = []; this.col = []; }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, c) { this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz); for (let i = 0; i < 3; i++) this.col.push(c.r, c.g, c.b); }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
}
class WBuf { // қабырғалар: позиция + түс (астыңғы жағы күңгірт) + UV
  constructor() { this.pos = []; this.col = []; this.uv = []; }
  quad(ax, az, bx, bz, y0, y1, u0, u1, v1, top, bot) {
    this.pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    for (const c of [bot, bot, top, bot, top, top]) this.col.push(c.r, c.g, c.b);
    this.uv.push(u0, 0, u1, 0, u1, v1, u0, 0, u1, v1, u0, v1);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
}
// Полигонның бағытталған шаршы шекарасы (бас осі — PCA)
export function obb(r) {
  let mx = 0, mz = 0; const n = r.length / 2; for (let i = 0; i < n; i++) { mx += r[i * 2]; mz += r[i * 2 + 1]; } mx /= n; mz /= n;
  let sxx = 0, szz = 0, sxz = 0; for (let i = 0; i < n; i++) { const x = r[i * 2] - mx, z = r[i * 2 + 1] - mz; sxx += x * x; szz += z * z; sxz += x * z; }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), c = Math.cos(ang), s = Math.sin(ang);
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (let i = 0; i < n; i++) { const x = r[i * 2] - mx, z = r[i * 2 + 1] - mz, u = x * c + z * s, v = -x * s + z * c; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
  return { cx: mx + c * (a0 + a1) / 2 - s * (b0 + b1) / 2, cz: mz + s * (a0 + a1) / 2 + c * (b0 + b1) / 2, du: a1 - a0, dv: b1 - b0, ang };
}
// Жеке үйдің төрт беткейлі шатыры (кішкене шығыңқы)
function hipRoof(buf, r, y, col) {
  let { cx, cz, du, dv, ang } = obb(r);
  if (dv > du) { [du, dv] = [dv, du]; ang += Math.PI / 2; }
  const c = Math.cos(ang), s = Math.sin(ang), hu = du / 2 + 0.35, hv = dv / 2 + 0.35, rh = Math.min(3.2, dv * 0.36), rg = Math.max(0, hu - hv);
  const P = (u, v, yy) => [cx + u * c - v * s, yy, cz + u * s + v * c];
  const A = P(-hu, -hv, y), B = P(hu, -hv, y), Cc = P(hu, hv, y), D = P(-hu, hv, y), R1 = P(-rg, 0, y + rh), R2 = P(rg, 0, y + rh);
  const lit = col.clone().multiplyScalar(1.08), shade = col.clone().multiplyScalar(0.8);
  const T = (a, b, e, k) => buf.tri(...a, ...b, ...e, k);
  T(A, B, R2, lit); T(A, R2, R1, lit); T(Cc, D, R1, shade); T(Cc, R1, R2, shade); T(B, Cc, R2, col); T(D, A, R1, col);
}
function flatPoly(buf, r, y, c) {
  const contour = pts2(r);
  if (contour.length < 3) return;
  let faces; try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch { return; }
  for (const [a, b, e] of faces) buf.tri(contour[a].x, y, contour[a].y, contour[e].x, y, contour[e].y, contour[b].x, y, contour[b].y, c);
}
function ribbon(buf, p, w, y, c) {
  const n = p.length / 2; if (n < 2) return;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = p[b * 2] - p[a * 2], tz = p[b * 2 + 1] - p[a * 2 + 1]; const len = Math.hypot(tx, tz) || 1; tx /= len; tz /= len;
    const nx = -tz * w / 2, nz = tx * w / 2;
    L.push(p[i * 2] + nx, p[i * 2 + 1] + nz); R.push(p[i * 2] - nx, p[i * 2 + 1] - nz);
  }
  for (let i = 0; i < n - 1; i++) {
    buf.tri(L[i * 2], y, L[i * 2 + 1], R[i * 2], y, R[i * 2 + 1], L[i * 2 + 2], y, L[i * 2 + 3], c);
    buf.tri(R[i * 2], y, R[i * 2 + 1], R[i * 2 + 2], y, R[i * 2 + 3], L[i * 2 + 2], y, L[i * 2 + 3], c);
  }
}
function textSprite(text, sub, color = '#22c55e', w = 0.16) {
  // Анық қара қалың жазу, фонсыз (мөлдір), ақ жиекпен — картаны жаппайды, кез келген фонда оқылады
  const c = document.createElement('canvas'); c.width = 1024; c.height = sub ? 250 : 140;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.lineJoin = 'round';
  const line = (t, y, size, fill, weight = 800) => {
    g.font = `${weight} ${size}px Inter, "Segoe UI", system-ui, sans-serif`;
    g.lineWidth = size * 0.22; g.strokeStyle = 'rgba(255,255,255,0.92)'; g.strokeText(t, 512, y);
    g.fillStyle = fill; g.fillText(t, 512, y);
  };
  line(text.slice(0, 26), sub ? 110 : 100, 92, '#0a0a0a');
  if (sub) line(sub.slice(0, 34), 205, 62, '#2b2f2c', 700);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 4;
  // depthTest: true — жазулар ғимараттар арқылы көрінбейді
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, transparent: true, opacity: 0.9, sizeAttenuation: false, toneMapped: false }));
  s.scale.set(w * 1.15, w * 1.15 * c.height / c.width, 1); s.renderOrder = 20; return s;
}

// ---------- OSM деректерінен қала ----------
export class OsmCity {
  constructor(scene, data) {
    this.data = clipMapData(data); this.isReal = true;
    this.group = new THREE.Group(); scene.add(this.group);
    this.lotHits = []; this.markers = []; this.ghost = []; this.focus = 0; this.focusT = 0;
    this.cars = []; this.lots = []; this.buildingHits = []; this.labels = []; this.night = -1;
  }

  // Интерфейс қатып қалмас үшін бөліктеп құру
  async build(onProgress = () => {}) {
    const d = this.data, G = this.group, frame = () => new Promise(r => requestAnimationFrame(() => r()));
    // Ғимараттар бойынша шекаралар
    let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9;
    d.buildings.forEach(b => { const bb = bboxOf(b.p); minx = Math.min(minx, bb[0]); minz = Math.min(minz, bb[1]); maxx = Math.max(maxx, bb[2]); maxz = Math.max(maxz, bb[3]); });
    if (!d.buildings.length) { minx = minz = -2000; maxx = maxz = 2000; }
    this.bounds = { minx, minz, maxx, maxz, cx: (minx + maxx) / 2, cz: (minz + maxz) / 2, R: Math.max(maxx - minx, maxz - minz) / 2 };
    const B = this.bounds;
    this.fogMul = Math.max(3, B.R / 350); this.cloudScale = Math.max(1.6, B.R / 1000);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(B.R * 6, B.R * 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb4a77f, roughness: 1 }));
    ground.position.set(B.cx, -0.45, B.cz); ground.receiveShadow = true; G.add(ground);

    const vmat = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, ...extra });
    const C = (h) => new THREE.Color(h);

    // Жасыл аймақтар және су
    onProgress('Саябақтар мен су…', 0.05);
    const green = new Buf(), gcol = { park: C(0x5b8f47), garden: C(0x669c4f), grass: C(0x7fa35a), forest: C(0x3f7a3d), cemetery: C(0x8b9a7a), stadium: C(0x4f8f4f), pitch: C(0x4f8f4f), recreation_ground: C(0x6f9a52) };
    d.green.forEach(g => flatPoly(green, g.p, -0.33, gcol[g.k] || gcol.grass));
    if (green.pos.length) G.add(green.mesh(vmat()));
    const water = new Buf(), sandB = new Buf(), wc = C(0x2d7f8e), sand = C(0xd2bd8c);
    d.waterLines.forEach(w => { const wide = w.k === 'river'; ribbon(water, w.p, wide ? (d.waterPolys.length ? 22 : 160) : 9, -0.3, wc); ribbon(sandB, w.p, wide ? (d.waterPolys.length ? 30 : 200) : 13, -0.36, sand); });
    d.waterPolys.forEach(w => flatPoly(water, w.p, -0.28, wc));
    if (sandB.pos.length) G.add(sandB.mesh(vmat()));
    if (water.pos.length) {   // Сырдария: екі қабатты толқын картасы бар шағылысатын су
      const m = water.mesh(waterMaterial(0x2a6c7c)); m.geometry = planarUV(m.geometry, 45); m.geometry.deleteAttribute('color'); G.add(m);
    }

    // Саябақтар мен ормандағы ағаштар
    const trees = [];
    const rnd = (() => { let s = 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    d.green.filter(g => /park|forest|garden|recreation/.test(g.k)).forEach(g => {
      const bb = bboxOf(g.p), area = ringArea(g.p), n = Math.min(400, Math.floor(area / 250));
      for (let k = 0, tries = 0; k < n && tries < n * 4 && trees.length < 9000; tries++) {
        const x = bb[0] + rnd() * (bb[2] - bb[0]), z = bb[1] + rnd() * (bb[3] - bb[1]);
        if (pointInPoly(x, z, g.p)) { trees.push([x, z, 0.8 + rnd() * 0.8]); k++; }
      }
    });
    if (trees.length) {
      const o = new THREE.Object3D();
      const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 0).translate(0, 4, 0), new THREE.MeshStandardMaterial({ color: 0x3f8a43, roughness: 1 }), trees.length);
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.3, 2.6, 5).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: 0x5b3e28 }), trees.length);
      trees.forEach(([x, z, s], k) => { o.position.set(x, -0.3, z); o.scale.setScalar(s); o.updateMatrix(); crowns.setMatrixAt(k, o.matrix); trunks.setMatrixAt(k, o.matrix); });
      G.add(crowns, trunks); this.ghost.push(crowns.material, trunks.material);
    }

    // Жолдар
    onProgress('Көшелер…', 0.12);
    const roads = new Buf(), rc = C(0x2a2d2e), rc2 = C(0x232627), line = C(0xe8e3d2);
    const sorted = d.roads.slice().sort((a, b) => (ROAD_RANK[a.k] || 0) - (ROAD_RANK[b.k] || 0));
    sorted.forEach(r => {
      const w = ROAD_W[r.k] || 6, rank = ROAD_RANK[r.k] || 0;
      ribbon(roads, r.p, w, -0.27 + rank * 0.03, rank >= 3 ? rc2 : rc);
      if (w >= 12) ribbon(roads, r.p, 0.4, -0.27 + rank * 0.03 + 0.02, line);
    });
    if (roads.pos.length) G.add(roads.mesh(vmat({ roughness: 0.95 })));

    // Темір жол
    const rail = new Buf();
    d.rails.forEach(r => { ribbon(rail, r.p, 6, -0.29, C(0x8d877c)); ribbon(rail, r.p, 2.2, -0.25, C(0x5a4a3c)); });
    if (rail.pos.length) G.add(rail.mesh(vmat()));

    // Ғимараттар (бөліктеп): қабырғаларда терезе текстурасы (түнде жанады), жеке үйлерде төбесі бар шатыр
    const wt = windowTextures(17);
    this.wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: wt.map, emissiveMap: wt.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.8, side: THREE.DoubleSide });
    const rmat = vmat({ roughness: 0.7 }); this.ghost.push(this.wallMat, rmat);
    const ROOFS = [0x3d6fa8, 0x2f7d4f, 0x9b3b2f, 0x6f7275, 0x8a5a3a, 0x3d6fa8, 0x7a2f2a].map(C);
    const chunk = 2500;
    for (let s = 0; s < d.buildings.length; s += chunk) {
      onProgress(`Ғимараттар: ${Math.min(s + chunk, d.buildings.length).toLocaleString('ru-RU')} / ${d.buildings.length.toLocaleString('ru-RU')}`, 0.2 + 0.6 * (s / Math.max(1, d.buildings.length)));
      const walls = new WBuf(), roofs = new Buf();
      for (let i = s; i < Math.min(s + chunk, d.buildings.length); i++) {
        const b = d.buildings[i], r = b.p, n = r.length / 2, y0 = -0.3, y1 = b.h;
        const base = C(COLORS[b.c] || COLORS.other).offsetHSL(0, 0, ((i * 7919) % 100) / 100 * 0.08 - 0.04), roof = b.c === 'rel' ? C(0x2bb3a3) : b.c === 'mall' ? C(0x22c55e) : base.clone().multiplyScalar(0.82);
        const dark = base.clone().multiplyScalar(0.7), glazed = b.c !== 'gar', nf = Math.max(1, Math.round((y1 - y0) / 3.2));
        let u = 0;
        for (let k = 0; k < n; k++) {
          const j = (k + 1) % n, ax = r[k * 2], az = r[k * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
          const L = Math.hypot(bx - ax, bz - az), cells = Math.round(L / 3.5), du = cells ? cells / 4 : L / 14;
          if (glazed) walls.quad(ax, az, bx, bz, y0, y1, u, u + du, nf / 4, base, dark); else walls.quad(ax, az, bx, bz, y0, y1, 0.005, 0.005, 0.005, base, dark);
          u += du;
        }
        const area = ringArea(r);
        if (b.c === 'house' && n <= 14 && area < 450 && area > 25) hipRoof(roofs, r, y1, ROOFS[(i * 31) % ROOFS.length]);
        else flatPoly(roofs, r, y1, roof);
      }
      const m1 = walls.mesh(this.wallMat), m2 = roofs.mesh(rmat); m1.castShadow = m2.castShadow = false; G.add(m1, m2);
      await frame();
    }

    // Ірі және белгілі ғимараттар: басуға болады, оң жақта карточка ашылады
    const notable = d.buildings.map((b, i) => ({ b, a: ringArea(b.p) })).filter(o => o.b.n || o.a > 1500 || /rel|mall|pub/.test(o.b.c))
      .sort((x, y) => (factsFor(y.b.n) ? 1e9 : 0) + y.a - (factsFor(x.b.n) ? 1e9 : 0) - x.a).slice(0, 300);
    let labels = 0;
    notable.forEach(({ b, a }) => {
      const bb = bboxOf(b.p), w = bb[2] - bb[0], dd = bb[3] - bb[1];
      const hit = new THREE.Mesh(new THREE.BoxGeometry(w, b.h + 0.5, dd).translate(0, (b.h + 0.5) / 2, 0), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set((bb[0] + bb[2]) / 2, -0.3, (bb[1] + bb[3]) / 2);
      hit.userData.info = buildingCard({ name: b.n, cat: b.c, height: b.h, levels: b.i?.lv, footprint: a, address: b.i?.ad, start: b.i?.sd });
      G.add(hit); this.buildingHits.push(hit);
      const known = factsFor(b.n);
      // Жеңілдету: мектеп, балабақша, университет, дүкен т.б. жазулары алынды — тек тарихи/белгілі нысандар қалды
      if (known && LANDMARKS.has(known.id) && labels < 12) {
        const icon = b.c === 'rel' ? '🕌 ' : b.c === 'mall' ? '🛍 ' : b.c === 'pub' ? '🏛 ' : '★ ';
        const s = textSprite(icon + (known?.title || b.n || (b.c === 'rel' ? 'Мешіт' : 'СО')), null, b.c === 'rel' ? '#5eead4' : b.c === 'pub' ? '#bfdbfe' : '#fde68a', known ? 0.06 : 0.044);
        s.position.set(hit.position.x, b.h + 25, hit.position.z); s.userData.info = hit.userData.info; G.add(s); this.buildingHits.push(s); this.labels.push(s); labels++;
      }
    });

    // Жазулар: өзен және басты көшелер
    onProgress('Жазулар мен учаскелер…', 0.85);
    const river = d.waterLines.find(w => w.k === 'river') || d.waterPolys[0];
    if (river) { const p = river.p, i = Math.floor(p.length / 4) * 2; const s = textSprite(river.n || 'Сырдария', null, '#7dd3fc', 0.07); s.position.set(p[i], 30, p[i + 1]); G.add(s); this.labels.push(s); }
    const named = {};
    d.roads.filter(r => r.n && (ROAD_RANK[r.k] || 0) >= 3).forEach(r => { const len = r.p.length; if (!named[r.n] || named[r.n].p.length < len) named[r.n] = r; });
    Object.values(named).sort((a, b) => b.p.length - a.p.length).slice(0, 10).forEach(r => {
      const i = Math.floor(r.p.length / 4) * 2; const s = textSprite(r.n, null, '#e5e7eb', 0.05); s.position.set(r.p[i], 18, r.p[i + 1]); G.add(s); this.labels.push(s);
    });
    const city = textSprite('Қызылорда', 'BuildxAi · нақты OSM картасы', '#c6ff3d', 0.09); city.position.set(B.cx, 260, B.cz); G.add(city); this.labels.push(city);

    this.findLots();
    this.buildLotMarkers();
    this.buildCars();
    this.buildLamps();
    onProgress('Дайын', 1);
    return this;
  }

  // ---------- бос орындарды іздеу ----------
  findLots() {
    const d = this.data, B = this.bounds, lots = [];
    const pca = obb;
    const KIND = { construction: 'Құрылыс алаңы (OSM)', brownfield: 'Бос алаң (OSM)', greenfield: 'Салынбаған учаске (OSM)' };
    d.landuse.forEach(u => {
      const a = ringArea(u.p); if (a < 500 || a > 120000) return;
      const o = pca(u.p); if (Math.min(o.du, o.dv) < 22) return;
      lots.push({ x: o.cx, z: o.cz, W: Math.round(Math.min(50, Math.max(14, o.du - 6))), L: Math.round(Math.min(50, Math.max(14, o.dv - 6))), rot: -o.ang, kind: KIND[u.k], src: 'osm', area: a, ring: u.p, osmName: u.n });
    });
    // Талдау: жол бойындағы 60×60 м бос шаршылар (суда және саябақта емес)
    const cell = 20, gx0 = B.minx, gz0 = B.minz, NX = Math.ceil((B.maxx - B.minx) / cell) + 1, NZ = Math.ceil((B.maxz - B.minz) / cell) + 1;
    const occ = new Uint8Array(NX * NZ), road = new Uint8Array(NX * NZ);
    const mark = (arr, x, z, rad) => { const r = Math.ceil(rad / cell); const ci = Math.floor((x - gx0) / cell), cj = Math.floor((z - gz0) / cell); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const i = ci + a, j = cj + b; if (i >= 0 && j >= 0 && i < NX && j < NZ) arr[j * NX + i] = 1; } };
    d.buildings.forEach(b => { const bb = bboxOf(b.p); for (let x = bb[0]; x <= bb[2] + cell; x += cell) for (let z = bb[1]; z <= bb[3] + cell; z += cell) mark(occ, Math.min(x, bb[2]), Math.min(z, bb[3]), 4); });
    d.roads.forEach(r => { const p = r.p, w = ROAD_W[r.k] || 6; for (let i = 0; i < p.length - 2; i += 2) { const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.ceil(L / 8); for (let k = 0; k <= n; k++) { const x = p[i] + (p[i + 2] - p[i]) * k / n, z = p[i + 1] + (p[i + 3] - p[i + 1]) * k / n; mark(occ, x, z, w / 2 + 3); mark(road, x, z, 70); } } });
    d.rails.forEach(r => { const p = r.p; for (let i = 0; i < p.length - 2; i += 2) for (let k = 0; k <= 10; k++) mark(occ, p[i] + (p[i + 2] - p[i]) * k / 10, p[i + 1] + (p[i + 3] - p[i + 1]) * k / 10, 15); });
    d.waterLines.forEach(w => { const p = w.p; for (let i = 0; i < p.length - 2; i += 2) for (let k = 0; k <= 10; k++) mark(occ, p[i] + (p[i + 2] - p[i]) * k / 10, p[i + 1] + (p[i + 3] - p[i + 1]) * k / 10, w.k === 'river' ? 120 : 12); });
    const blockers = d.waterPolys.concat(d.green).map(g => ({ r: g.p, bb: bboxOf(g.p) }));
    // Өзеннің жағасы: сол жағалау — ескі орталыққа (0,0 нүктесі) қарама-қарсы жақ
    const riverLine = d.waterLines.filter(w => w.k === 'river').sort((a, b) => b.p.length - a.p.length)[0]?.p;
    const side = (x, z) => {
      if (!riverLine) return 0;
      let best = 1e18, sgn = 0;
      for (let i = 0; i < riverLine.length - 2; i += 2) {
        const ax = riverLine[i], az = riverLine[i + 1], bx = riverLine[i + 2], bz = riverLine[i + 3];
        const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
        const px = ax + vx * t - x, pz = az + vz * t - z, d2 = px * px + pz * pz;
        if (d2 < best) { best = d2; sgn = Math.sign(vx * (z - az) - vz * (x - ax)); }
      }
      return sgn;
    };
    const oldSide = side(0, 0), leftCand = [];
    const cand = [];
    for (let j = 1; j < NZ - 2; j++) for (let i = 1; i < NX - 2; i++) {
      let free = true;
      for (let a = -1; a <= 1 && free; a++) for (let b = -1; b <= 1 && free; b++) if (occ[(j + b) * NX + i + a]) free = false;
      if (!free || !road[j * NX + i]) continue;
      const x = gx0 + (i + 0.5) * cell, z = gz0 + (j + 0.5) * cell, dist = Math.hypot(x - B.cx, z - B.cz);
      if (blockers.some(o => x > o.bb[0] && x < o.bb[2] && z > o.bb[1] && z < o.bb[3] && pointInPoly(x, z, o.r))) continue;
      if (riverLine && oldSide && side(x, z) === -oldSide && dist < B.R * 1.1) leftCand.push({ x, z, dist });
      if (dist > B.R * 0.75) continue;
      cand.push({ x, z, dist });
    }
    cand.sort((a, b) => a.dist - b.dist);
    const want = Math.max(4, 12 - lots.length);
    for (const c of cand) {
      if (lots.filter(l => l.src === 'grid').length >= want) break;
      if (lots.some(l => Math.hypot(l.x - c.x, l.z - c.z) < 450)) continue;
      lots.push({ x: c.x, z: c.z, W: 40, L: 40, rot: 0, kind: 'Бос аумақ (OSM талдауы)', src: 'grid', area: 3600 });
    }
    // Сырдарияның сол жағалауында кемінде 3 орын
    leftCand.sort((a, b) => a.dist - b.dist);
    let lb = lots.filter(l => l.lb).length;
    for (const c of leftCand) {
      if (lb >= 3) break;
      if (lots.some(l => Math.hypot(l.x - c.x, l.z - c.z) < 400)) continue;
      lots.push({ x: c.x, z: c.z, W: 40, L: 40, rot: 0, kind: 'Сол жағалау · бос аумақ (OSM талдауы)', src: 'grid', area: 3600, lb: true }); lb++;
    }
    lots.forEach(l => { if (!l.lb && riverLine && oldSide && side(l.x, l.z) === -oldSide) { l.lb = true; l.kind = 'Сол жағалау · ' + l.kind; } });

    // Учаске өлшеміне қарай ғимарат түрі
    this.lots = lots.slice(0, 18).map((l, k) => {
      const sz = l.W * l.L, type = sz < 900 ? 'house' : sz < 1700 ? 'complex' : 'tower';
      return { ...l, pos: new THREE.Vector3(l.x, 0, l.z), type, name: `Учаске ${k + 1}`, i: k };
    });
    if (!this.lots.length) this.lots = [{ pos: new THREE.Vector3(B.cx, 0, B.cz), W: 30, L: 30, rot: 0, type: 'complex', name: 'Учаске 1', kind: 'Шартты учаске', src: 'none' }];
  }

  buildLotMarkers() {
    const G = this.group, edge = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    this.lots.forEach(l => {
      const m = new THREE.Group();
      // учаске контуры: нақты OSM полигоны немесе шаршы
      const ringPts = l.ring || (() => { const h = l.W / 2 + 5, v = l.L / 2 + 6; return [-h, -v, h, -v, h, v, -h, v].map((c, i) => i % 2 ? c + l.z : c + l.x); })();
      const loop = ringPts.concat(ringPts.slice(0, 2)), buf = new Buf();
      ribbon(buf, loop, 1.6, 0.05, new THREE.Color(0x22c55e));
      const outline = buf.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.add(outline);
      const pin = new THREE.Group(); pin.position.set(l.x, 0, l.z);
      pin.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 40, 8).translate(0, 20, 0), edge)));
      const label = textSprite(l.name, `${l.lb ? 'сол жағалау · ' : ''}${l.W}×${l.L} м · ${l.src === 'osm' ? 'OSM' : 'талдау'}`, '#c6ff3d', 0.075); label.position.y = 46; pin.add(label); this.labels.push(label);
      m.add(pin); m.userData = { pin, lot: l };
      label.userData.lot = l; this.lotHits.push(label);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(l.W + 10, 40, l.L + 12).translate(0, 20, 0), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(l.pos); hit.rotation.y = l.rot || 0; hit.userData.lot = l; G.add(hit); this.lotHits.push(hit);
      G.add(m); this.markers.push(m);
    });
  }

  buildCars() {
    const ways = this.data.roads.filter(r => (ROAD_RANK[r.k] || 0) >= 2 && r.p.length >= 4);
    if (!ways.length) return;
    const lens = ways.map(r => { let L = 0; for (let i = 0; i < r.p.length - 2; i += 2) L += Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]); return L; });
    const total = lens.reduce((a, b) => a + b, 0), n = Math.min(260, Math.max(30, Math.round(total / 120)));
    const colors = [0xffffff, 0x1f2937, 0xb91c1c, 0x2563eb, 0x9ca3af, 0x22c55e, 0xfacc15];
    this.carMesh = new THREE.InstancedMesh(carGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.35, metalness: 0.35 }), n);
    this.carLights = makeCarLights(n); this.group.add(this.carLights);
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < n; k++) {
      let pick = rnd() * total, w = 0; while (w < ways.length - 1 && pick > lens[w]) { pick -= lens[w]; w++; }
      const p = ways[w].p, cum = [0]; for (let i = 0; i < p.length - 2; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]));
      this.cars.push({ p, cum, L: cum[cum.length - 1], s: rnd() * cum[cum.length - 1], dir: rnd() < 0.5 ? 1 : -1, v: 9 + rnd() * 8, off: (ROAD_W[ways[w].k] || 8) / 4 });
      this.carMesh.setColorAt(k, new THREE.Color(colors[k % colors.length]));
    }
    this.group.add(this.carMesh);
  }

  view() {
    const B = this.bounds, R = B.R;
    return { target: new THREE.Vector3(B.cx, 0, B.cz), pos: new THREE.Vector3(B.cx + R * 0.3, R * 1.45, B.cz + R * 1.25), min: 80, max: R * 5 };
  }
  setFocus(on) { this.focusT = on ? 1 : 0; this.labels.forEach(l => (l.visible = !on)); this.markers.forEach(m => (m.userData.pin.visible = !on)); }
  lotFacts(lot) { return lot.lb ? LEFT_BANK : null; }
  // Көше шамдары: үшінші дәрежелі және одан жоғары жолдар бойымен әр ~45 м сайын
  buildLamps() {
    const pts = [], roads = this.data.roads.filter(r => (ROAD_RANK[r.k] || 0) >= 2);
    for (const r of roads) {
      const p = r.p, off = (ROAD_W[r.k] || 8) / 2 + 1.3; let acc = 20, side = 1;
      for (let i = 0; i < p.length - 2 && pts.length < 4500; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = Math.hypot(dx, dz); if (L < 0.1) continue;
        const tx = dx / L, tz = dz / L;
        while (acc < L) {
          const x = p[i] + tx * acc, z = p[i + 1] + tz * acc;
          pts.push(side > 0 ? [x - tz * off, z + tx * off, Math.atan2(tx, tz), -0.3] : [x + tz * off, z - tx * off, Math.atan2(-tx, -tz), -0.3]);
          side = -side; acc += 45;
        }
        acc -= L;
      }
    }
    this.lamps = makeLamps(pts, { h: 9, scale: 1.3, glow: 18 }); this.group.add(this.lamps);
  }
  setNight(f) {
    if (Math.abs(f - this.night) < 1e-3) return; this.night = f;
    if (this.lamps) setNightLamps(this.lamps, f);
    if (this.wallMat) this.wallMat.emissiveIntensity = f * 1.1;
    if (this.carLights) { this.carLights.visible = f > 0.05; this.carLights.material.opacity = Math.min(1, f * 1.2); }
  }
  setActiveLot(lot) { this.markers.forEach(m => (m.visible = m.userData.lot !== lot)); this.active = lot; }

  update(dt, t) {
    if (Math.abs(this.focus - this.focusT) > 0.001) {
      this.focus += (this.focusT - this.focus) * Math.min(1, dt * 3);
      const op = 1 - this.focus * 0.7;
      this.ghost.forEach(m => { m.opacity = op; m.transparent = op < 0.99; m.depthWrite = op >= 0.99; m.needsUpdate = true; });
    }
    if (this.carMesh) {
      const o = new THREE.Object3D();
      this.cars.forEach((c, k) => {
        c.s += c.dir * c.v * dt;
        if (c.s > c.L) { c.s = c.L; c.dir = -1; } if (c.s < 0) { c.s = 0; c.dir = 1; }
        let i = 1; while (i < c.cum.length - 1 && c.cum[i] < c.s) i++;
        const a = (i - 1) * 2, f = (c.s - c.cum[i - 1]) / Math.max(1e-6, c.cum[i] - c.cum[i - 1]);
        const dx = c.p[a + 2] - c.p[a], dz = c.p[a + 3] - c.p[a + 1], len = Math.hypot(dx, dz) || 1;
        const nx = (-dz / len) * c.off * c.dir, nz = (dx / len) * c.off * c.dir;
        o.position.set(c.p[a] + dx * f + nx, -0.2, c.p[a + 1] + dz * f + nz);
        o.rotation.set(0, Math.atan2(-dz, dx) + (c.dir < 0 ? Math.PI : 0), 0); o.updateMatrix();
        this.carMesh.setMatrixAt(k, o.matrix); if (this.carLights.visible) this.carLights.setMatrixAt(k, o.matrix);
      });
      this.carMesh.instanceMatrix.needsUpdate = true; if (this.carLights.visible) this.carLights.instanceMatrix.needsUpdate = true;
    }
  }
}
