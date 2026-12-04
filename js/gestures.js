// Қимылды тану: MediaPipe Hand Landmarker (Google-дың дайын моделі) + біздің қимыл логикасы.
const VER = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const CONNECT = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

export const GESTURE_NAMES = {
  none: 'Қолыңызды камераға көрсетіңіз',
  pinch: 'Шымшу — кезеңді саламыз',
  palm: 'Алақан — айналдыру',
  fist: 'Жұдырық — кезеңді болдырмау',
  victory: 'Екі саусақ — түн / күн',
  two: 'Екі қол — жақындату / айналдыру',
  point: 'Сұқ саусақ — қабат саны',
  thumb: 'Лайк — автоқұрылыс',
  three: 'Үш саусақ — ғимарат түрі',
  rock: '«Ешкі» — презентация режимі',
  other: 'Қол табылды',
};

function classify(l) {
  const d = (a, b) => Math.hypot(l[a].x - l[b].x, l[a].y - l[b].y);
  const size = d(0, 9) || 1e-3;
  const ext = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, p]) => d(t, 0) > d(p, 0) * 1.08);
  const n = ext.filter(Boolean).length;
  const pinchRatio = d(4, 8) / size;
  const thumbUp = d(4, 5) / size > 0.55 && l[4].y < l[3].y && l[3].y < l[2].y && l[4].y < l[5].y;
  if (pinchRatio < 0.3 && (ext[1] || ext[2] || ext[3])) return 'pinch';
  if (n === 0) return thumbUp ? 'thumb' : 'fist';
  if (ext[0] && !ext[1] && !ext[2] && !ext[3]) return 'point';
  if (ext[0] && ext[1] && !ext[2] && !ext[3]) return 'victory';
  if (ext[0] && ext[1] && ext[2] && !ext[3]) return 'three';
  if (ext[0] && !ext[1] && !ext[2] && ext[3]) return 'rock';
  if (n >= 4) return 'palm';
  return 'other';
}

export class GestureController {
  constructor(video, canvas, onEvent, onStatus) {
    Object.assign(this, { video, canvas, onEvent, onStatus });
    this.ctx = canvas.getContext('2d');
    this.running = false;
    this.last = { g: 'none', since: 0, frames: 0, x: null, y: null, fired: 0 };
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Браузер камераға рұқсат бермейді (HTTPS қажет).');
    this.onStatus('Қолды тану моделі жүктелуде…');
    const vision = await import(CDN);
    const { FilesetResolver, HandLandmarker } = vision;
    const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
    const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.6, minTrackingConfidence: 0.5 });
    try { this.lm = await HandLandmarker.createFromOptions(files, opts('GPU')); }
    catch { this.lm = await HandLandmarker.createFromOptions(files, opts('CPU')); }

    this.onStatus('Камера қосылуда…');
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.running = true;
    this.onStatus(GESTURE_NAMES.none);
    this.loop();
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach(t => t.stop());
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  loop() {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2) {
      if (this.canvas.width !== v.videoWidth) { this.canvas.width = v.videoWidth; this.canvas.height = v.videoHeight; }
      const now = performance.now();
      const res = this.lm.detectForVideo(v, now);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      const hands = res.landmarks || [], hand = hands[0];
      if (hands.length >= 2) { this.draw(hands[0]); this.draw(hands[1]); this.handleTwo(hands[0], hands[1], now); }
      else if (hand) { this.two = null; this.draw(hand); this.handle(hand, now); }
      else if (this.last.g !== 'none') { this.last = { ...this.last, g: 'none', x: null, y: null, sx: undefined, sy: undefined, cand: null, candN: 0 }; this.onStatus(GESTURE_NAMES.none, 'none'); }
    }
    requestAnimationFrame(() => this.loop());
  }

  draw(l) {
    const c = this.ctx, w = this.canvas.width, h = this.canvas.height;
    c.lineWidth = 3; c.strokeStyle = 'rgba(240,138,60,.9)';
    for (const [a, b] of CONNECT) { c.beginPath(); c.moveTo(l[a].x * w, l[a].y * h); c.lineTo(l[b].x * w, l[b].y * h); c.stroke(); }
    c.fillStyle = '#fff';
    for (const p of l) { c.beginPath(); c.arc(p.x * w, p.y * h, 3.5, 0, Math.PI * 2); c.fill(); }
  }

  // Екі қол: қолдарды алшақтату/жақындату — масштаб, «руль» сияқты бұру — айналдыру
  handleTwo(a, b, now) {
    const ax = 1 - a[9].x, ay = a[9].y, bx = 1 - b[9].x, by = b[9].y;
    const d = Math.hypot(ax - bx, ay - by), ang = Math.atan2(by - ay, bx - ax);
    const T = this.two;
    if (!T) { this.two = { d, ang, sd: d, sang: ang }; this.last.g = 'two'; this.onStatus(GESTURE_NAMES.two, 'two'); return; }
    T.sd += (d - T.sd) * 0.35;
    let da = ang - T.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    T.sang = T.sang + da * 0.35; T.ang = ang;
    const ratio = T.d / Math.max(0.02, T.sd);
    if (Math.abs(ratio - 1) > 0.012) { this.onEvent('zoom', Math.pow(ratio, 1.6)); T.d = T.sd; }
    if (Math.abs(T.sang) > 0.01) { this.onEvent('rotate', T.sang * 1.4); T.sang = 0; }
  }

  handle(l, now) {
    const raw = classify(l);
    const s = this.last;
    if (raw === s.cand) s.candN = (s.candN || 0) + 1; else { s.cand = raw; s.candN = 1; }
    const g = s.candN >= 4 || raw === s.g ? raw : s.g;   // дірілді сүзу
    // дірілді жою үшін қол орнын айналы бейнелеп, тегістейміз
    const rx = 1 - l[9].x, ry = l[9].y;
    s.sx = s.sx === undefined ? rx : s.sx + (rx - s.sx) * 0.35;
    s.sy = s.sy === undefined ? ry : s.sy + (ry - s.sy) * 0.35;
    const x = s.sx, y = s.sy;
    if (g !== s.g) {
      s.g = g; s.since = now; s.frames = 0; s.x = x; s.y = y; s.done = false;
      this.onStatus(GESTURE_NAMES[g], g);
    }
    s.frames++;
    const cooldown = now - s.fired > 900;

    if (g === 'pinch' && !s.done && s.frames >= 1 && cooldown) { s.done = true; s.fired = now; this.onEvent('next'); }
    const hold = (ms, ev) => { if (!s.done && now - s.since > ms && cooldown) { s.done = true; s.fired = now; this.onEvent(ev); } };
    if (g === 'fist') hold(900, 'prev');
    if (g === 'thumb') hold(800, 'auto');
    if (g === 'three') hold(900, 'type');
    if (g === 'rock') hold(900, 'present');
    if (g === 'point') {
      if (s.acc === undefined || s.frames === 1) s.acc = 0;
      s.acc += y - s.y;
      if (Math.abs(s.acc) > 0.07) { this.onEvent('floors', s.acc < 0 ? 1 : -1); s.acc = 0; }
    }
    if (g === 'palm' && s.x !== null) {
      const dx = x - s.x;
      if (Math.abs(dx) > 0.006) this.onEvent('rotate', dx * 5);
    }
    if (g === 'victory') hold(900, 'night');
    s.x = x; s.y = y;
  }
}
