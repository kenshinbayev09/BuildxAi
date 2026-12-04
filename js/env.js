// Окружение (өз кодымыз): Сырдария суының толқындары, түнгі терезелер, көше шамдары, аспан.
import * as THREE from 'three';

// ---------- Су: екі қабатты жылжымалы толқын картасы ----------
export const WATER_TIME = { value: 0 };

function waterNormals(size = 256) {
  // Плиткаланатын биіктік өрісі: бүтін жиіліктері бар синусоидалар қосындысы
  const waves = [[3, 1, 1.0, 0.3], [-2, 4, 0.7, 1.1], [5, -3, 0.45, 2.2], [1, 7, 0.35, 0.7], [-7, 2, 0.3, 4.0], [9, 6, 0.18, 1.9], [-4, -9, 0.15, 3.3], [12, -5, 0.1, 5.1]];
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0;
    for (const [kx, ky, a, ph] of waves) {
      const arg = TAU * (kx * x + ky * y) / size + ph, cs = Math.cos(arg) * a;
      dx += cs * kx; dy += cs * ky;
    }
    const s = 0.09, nx = -dx * s, ny = -dy * s, nz = 1, l = Math.hypot(nx, ny, nz);
    const i = (y * size + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
let _wn;
export function waterMaterial(color = 0x2b6f80) {
  _wn = _wn || waterNormals();
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.12, normalMap: _wn, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.3 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WATER_TIME;
    sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN = (texture2D(normalMap, vNormalMapUv + vec2(uTime * 0.018, uTime * 0.011)).xyz * 2.0 - 1.0)
            + (texture2D(normalMap, vNormalMapUv * 1.63 + vec2(-uTime * 0.014, uTime * 0.019)).xyz * 2.0 - 1.0);
  mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
#endif`);
  };
  m.customProgramCacheKey = () => 'buildx-water';
  return m;
}
// UV жазық проекция (x, z) және беттерді жоғары қарату
export function planarUV(geo, scale = 30) {
  if (geo.index) geo = geo.toNonIndexed();
  const p = geo.attributes.position.array, uv = new Float32Array(p.length / 3 * 2);
  for (let i = 0, j = 0; i < p.length; i += 9, j += 6) {
    // үшбұрыш төмен қараса — төбелерін ауыстыру
    const ax = p[i], az = p[i + 2], bx = p[i + 3], bz = p[i + 5], cx = p[i + 6], cz = p[i + 8];
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (ny < 0) { for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } }
  }
  for (let i = 0, j = 0; i < p.length; i += 3, j += 2) { uv[j] = p[i] / scale; uv[j + 1] = p[i + 2] / scale; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const col = geo.attributes.color; if (col) col.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ---------- Терезелер: күндізгі карта + түнгі жарық (4×4 ұяшық) ----------
export function windowTextures(seed = 3) {
  const S = 256, C = S / 4;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [c1, g1] = mk(), [c2, g2] = mk();
  g1.fillStyle = '#ffffff'; g1.fillRect(0, 0, S, S);
  g2.fillStyle = '#000000'; g2.fillRect(0, 0, S, S);
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = i * C + C * 0.2, y = j * C + C * 0.22, w = C * 0.6, h = C * 0.56;
    g1.fillStyle = '#d9d6cf'; g1.fillRect(x - 3, y - 3, w + 6, h + 6);           // жақтау
    const gr = g1.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#5d7480'); gr.addColorStop(1, '#2c3a42');
    g1.fillStyle = gr; g1.fillRect(x, y, w, h);
    g1.fillStyle = '#c9c5bd'; g1.fillRect(x + w / 2 - 1.5, y, 3, h);
    g1.fillStyle = 'rgba(0,0,0,.18)'; g1.fillRect(x - 3, y + h + 3, w + 6, 4);    // терезе алды
    if (rnd() < 0.42) {
      const warm = ['#ffd38a', '#ffe2a8', '#fff1cf', '#ffc46b'][Math.floor(rnd() * 4)];
      const gl = g2.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w * 0.7);
      gl.addColorStop(0, warm); gl.addColorStop(1, '#6b4a1e');
      g2.fillStyle = gl; g2.fillRect(x, y, w, h);
    }
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  return { map: tex(c1), emissive: tex(c2) };
}

// ---------- Зәулім үйдің шыны қасбеті (curtain wall): 4×4 панель ----------
export function curtainTextures(seed = 11) {
  const S = 256, C = S / 4;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [c1, g1] = mk(), [c2, g2] = mk();
  g2.fillStyle = '#000'; g2.fillRect(0, 0, S, S);
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = i * C, y = j * C, tone = 0.85 + rnd() * 0.3;
    const gr = g1.createLinearGradient(x, y, x + C, y + C);
    gr.addColorStop(0, `rgb(${120 * tone | 0},${165 * tone | 0},${190 * tone | 0})`); gr.addColorStop(1, `rgb(${52 * tone | 0},${82 * tone | 0},${102 * tone | 0})`);
    g1.fillStyle = gr; g1.fillRect(x, y, C, C);
    g1.fillStyle = '#2a3238'; g1.fillRect(x, y + C * 0.8, C, C * 0.2);            // аралық панель (spandrel)
    g1.fillStyle = '#c8ced2'; g1.fillRect(x, y, C, 2); g1.fillRect(x, y, 2, C); g1.fillRect(x + C / 2 - 1, y, 2, C * 0.8); // импосттар
    if (rnd() < 0.45) { g2.fillStyle = ['#ffe7b8', '#fff4dc', '#ffd696', '#e6f0ff'][Math.floor(rnd() * 4)]; g2.fillRect(x + 3, y + 3, C - 6, C * 0.8 - 6); }
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: tex(c1), emissive: tex(c2) };
}

// Ақшыл тас қасбет + тік терезе жолақтары (ТҮК және зәулім үй). Бір тайл = 4 аралық × 4 қабат.
export function stoneFacadeTextures(seed = 11, { stone = [228, 224, 216] } = {}) {
  const S = 512, C = S / 4;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [c1, g1] = mk(), [c2, g2] = mk();
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [r0, gg0, b0] = stone;
  g1.fillStyle = `rgb(${r0},${gg0},${b0})`; g1.fillRect(0, 0, S, S);
  for (let k = 0; k < 2600; k++) { const v = (rnd() - 0.5) * 18; g1.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 120})`; g1.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 3, 1 + rnd() * 2); }
  g2.fillStyle = '#000'; g2.fillRect(0, 0, S, S);
  for (let j = 0; j < 4; j++) {
    const y = j * C;
    g1.fillStyle = 'rgba(120,112,100,.22)'; g1.fillRect(0, y + C - 3, S, 2);               // қабатаралық шов
    g1.fillStyle = 'rgba(120,112,100,.12)'; g1.fillRect(0, y + C / 2, S, 1);
    for (let i = 0; i < 4; i++) {
      const x = i * C, wx = x + C * 0.27, ww = C * 0.46;
      g1.fillStyle = 'rgba(70,64,56,.35)'; g1.fillRect(wx - 5, y, 5, C); g1.fillRect(wx + ww, y, 3, C);   // терең ойық көлеңкесі
      const gr = g1.createLinearGradient(wx, y, wx + ww, y + C);
      const t = 0.85 + rnd() * 0.3;
      gr.addColorStop(0, `rgb(${70 * t | 0},${88 * t | 0},${100 * t | 0})`); gr.addColorStop(0.55, `rgb(${38 * t | 0},${48 * t | 0},${56 * t | 0})`); gr.addColorStop(1, `rgb(${58 * t | 0},${72 * t | 0},${84 * t | 0})`);
      g1.fillStyle = gr; g1.fillRect(wx, y, ww, C);
      g1.fillStyle = '#2b2f31'; g1.fillRect(wx, y + C * 0.84, ww, C * 0.16);                     // қараңғы аралық панель
      g1.fillStyle = '#4b5154'; g1.fillRect(wx, y, ww, 3); g1.fillRect(wx + ww / 2 - 1.5, y, 3, C * 0.84); g1.fillRect(wx, y + C * 0.56, ww, 2);
      if (rnd() < 0.35) { g1.fillStyle = 'rgba(190,215,225,.28)'; g1.fillRect(wx, y + C * 0.5, ww, C * 0.34); g1.fillStyle = '#6d7477'; g1.fillRect(wx, y + C * 0.5, ww, 2); } // шыны қоршау
      if (rnd() < 0.42) { g2.fillStyle = ['#ffe2a8', '#fff0d0', '#ffd08a', '#f3f0ff'][Math.floor(rnd() * 4)]; g2.fillRect(wx + 3, y + 5, ww - 6, C * 0.78); }
    }
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: tex(c1), emissive: tex(c2) };
}

// ---------- Көше шамдары: бағана + шам + жарқыл (instanced) ----------
let _glow;
export function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.25, 'rgba(255,205,120,.55)'); gr.addColorStop(1, 'rgba(255,180,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c); return _glow;
}
// pts: [[x, z, angle]], h — бағана биіктігі
export function makeLamps(pts, { h = 7, scale = 1, glow = 9 } = {}) {
  const g = new THREE.Group(); g.userData.isLamps = true;
  if (!pts.length) return g;
  const arm = 1.4 * scale;
  const pole = new THREE.CylinderGeometry(0.09 * scale, 0.14 * scale, h, 6).translate(0, h / 2, 0);
  const armG = new THREE.BoxGeometry(arm, 0.08 * scale, 0.08 * scale).translate(arm / 2, h - 0.1, 0);
  const headG = new THREE.BoxGeometry(0.75 * scale, 0.16 * scale, 0.32 * scale).translate(arm, h - 0.2, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f3c, metalness: 0.5, roughness: 0.45 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xe8e6df, emissive: 0xffd28a, emissiveIntensity: 0, roughness: 0.4 });
  const merged = mergeTwo(pole, armG);
  const iPole = new THREE.InstancedMesh(merged, poleMat, pts.length), iHead = new THREE.InstancedMesh(headG, headMat, pts.length);
  const o = new THREE.Object3D(), gp = new Float32Array(pts.length * 3);
  pts.forEach(([x, z, a, y = 0], k) => {
    o.position.set(x, y, z); o.rotation.set(0, a, 0); o.updateMatrix();
    iPole.setMatrixAt(k, o.matrix); iHead.setMatrixAt(k, o.matrix);
    gp[k * 3] = x + Math.cos(a) * arm; gp[k * 3 + 1] = y + h - 0.45 * scale; gp[k * 3 + 2] = z - Math.sin(a) * arm;
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const glowMat = new THREE.PointsMaterial({ map: glowTexture(), size: glow * scale, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
  const pGlow = new THREE.Points(geo, glowMat); pGlow.visible = false; pGlow.frustumCulled = false;
  g.add(iPole, iHead, pGlow);
  g.userData.setNight = (f) => { headMat.emissiveIntensity = f * 2.4; glowMat.opacity = Math.min(1, f * 1.1); pGlow.visible = f > 0.02; };
  return g;
}
function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry(), A = a.toNonIndexed(), B = b.toNonIndexed();
  const cat = (n) => { const x = A.attributes[n].array, y = B.attributes[n].array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); return new THREE.BufferAttribute(z, A.attributes[n].itemSize); };
  g.setAttribute('position', cat('position')); g.setAttribute('normal', cat('normal'));
  return g;
}
export function setNightLamps(root, f) { root.traverse(o => o.userData?.setNight?.(f)); }

// ---------- Аспан: градиент сфера + жұлдыздар ----------
export function makeSky() {
  const g = new THREE.Group(); g.renderOrder = -10;
  const uni = { top: { value: new THREE.Color(0x3d6fb0) }, mid: { value: new THREE.Color(0x9cc3e0) }, bot: { value: new THREE.Color(0xd9e6ea) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w * 0.9999; }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h*1.6,0.0,1.0),0.7)) : mix(mid, bot, clamp(-h*4.0,0.0,1.0)); gl_FragColor = vec4(c,1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); dome.renderOrder = -10; dome.frustumCulled = false;
  const N = 1400, sp = new Float32Array(N * 3); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const th = r() * Math.PI * 2, y = 0.08 + r() * 0.92, rr = Math.sqrt(1 - y * y); sp[i * 3] = Math.cos(th) * rr * 0.98; sp[i * 3 + 1] = y * 0.98; sp[i * 3 + 2] = Math.sin(th) * rr * 0.98; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, depthTest: true, fog: false }));
  stars.renderOrder = -9; stars.frustumCulled = false;
  // Күн дискісі мен ай (аспан сферасының ішінде)
  const sunTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,250,235,1)'); gr.addColorStop(0.2, 'rgba(255,220,150,.55)'); gr.addColorStop(0.5, 'rgba(255,190,110,.15)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, depthTest: true, depthWrite: false, fog: false, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending }));
  sunDisc.scale.setScalar(0.32); sunDisc.renderOrder = -9;
  const moonTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(235,240,255,1)'); gr.addColorStop(0.3, 'rgba(225,232,255,.95)'); gr.addColorStop(0.38, 'rgba(180,200,255,.25)'); gr.addColorStop(1, 'rgba(160,180,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, depthTest: true, depthWrite: false, fog: false, toneMapped: false, transparent: true }));
  moon.scale.setScalar(0.09); moon.renderOrder = -9; moon.visible = false;
  g.add(dome, stars, sunDisc, moon);
  g.userData = { uni, stars, sunDisc, moon };
  return g;
}

// ---------- Көліктер: корпус + шыны кабина (vertex colors × instance color) және түнгі шамдар ----------
function colored(geo, c) {
  geo = geo.toNonIndexed(); const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo;
}
function mergeList(list) {
  const g = new THREE.BufferGeometry(), names = ['position', 'normal', 'color'];
  names.forEach(nm => {
    const total = list.reduce((s, x) => s + x.attributes[nm].array.length, 0), out = new Float32Array(total); let off = 0;
    list.forEach(x => { out.set(x.attributes[nm].array, off); off += x.attributes[nm].array.length; });
    g.setAttribute(nm, new THREE.BufferAttribute(out, 3));
  });
  return g;
}
export function carGeometry() {
  return mergeList([
    colored(new THREE.BoxGeometry(4.4, 0.85, 1.9).translate(0, 0.72, 0), [1, 1, 1]),
    colored(new THREE.BoxGeometry(2.3, 0.62, 1.7).translate(-0.25, 1.45, 0), [0.22, 0.27, 0.3]),
    colored(new THREE.BoxGeometry(2.0, 0.08, 1.72).translate(-0.25, 1.78, 0), [1, 1, 1]),
    colored(new THREE.CylinderGeometry(0.33, 0.33, 2.0, 10).rotateX(Math.PI / 2).translate(1.35, 0.33, 0), [0.08, 0.08, 0.08]),
    colored(new THREE.CylinderGeometry(0.33, 0.33, 2.0, 10).rotateX(Math.PI / 2).translate(-1.35, 0.33, 0), [0.08, 0.08, 0.08]),
  ]);
}
export function makeCarLights(n) {
  const g = mergeList([
    colored(new THREE.BoxGeometry(0.1, 0.22, 0.4).translate(2.22, 0.85, 0.62), [1, 0.95, 0.8]),
    colored(new THREE.BoxGeometry(0.1, 0.22, 0.4).translate(2.22, 0.85, -0.62), [1, 0.95, 0.8]),
    colored(new THREE.PlaneGeometry(9, 2.6).rotateX(-Math.PI / 2).translate(6.6, 0.06, 0), [0.45, 0.4, 0.28]),   // жолдағы жарық дағы
    colored(new THREE.BoxGeometry(0.1, 0.18, 0.35).translate(-2.22, 0.9, 0.65), [1, 0.1, 0.05]),
    colored(new THREE.BoxGeometry(0.1, 0.18, 0.35).translate(-2.22, 0.9, -0.65), [1, 0.1, 0.05]),
  ]);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), n);
  m.visible = false; m.frustumCulled = false; m.renderOrder = 2;
  return m;
}
