// «Кілегейлі» құрылыс дыбыстары: Web Audio синтезі + пайдаланушы берген тыныш «delivered» дыбысы.
// Жылы төменгі жиіліктер, жұмсақ шабуыл, жаңғырық. Нысан аяқталғанда — Apple Pay сияқты жарқын «дың».
import { DELIVERED } from './sfx-data.js';
export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    try { this.enabled = localStorage.getItem('buildx-sound') !== 'off'; } catch { /* қойма жоқ */ }
  }

  // Іске қосу тек пайдаланушы басқаннан кейін мүмкін
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.6 : 0;
    // Жылы тізбек: төмен өткізгіш сүзгі → жұмсақ компрессор → шығыс + жаңғырық
    const warm = c.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 2600; warm.Q.value = 0.5;
    const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 220; body.gain.value = 3; body.Q.value = 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -22; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.3;
    const rev = c.createConvolver(); rev.buffer = this.impulse(1.9);
    const wet = c.createGain(); wet.gain.value = 0.28;
    this.master.connect(warm); warm.connect(body); body.connect(comp);
    body.connect(rev); rev.connect(wet); wet.connect(comp);
    comp.connect(c.destination);
    // Жарқын шина (сүзгісіз): төлем «дыңы» мен хабарлама дыбысы үшін
    this.bright = c.createGain(); this.bright.gain.value = this.enabled ? 0.7 : 0;
    const comp2 = c.createDynamicsCompressor(); comp2.threshold.value = -14; comp2.ratio.value = 3;
    this.bright.connect(comp2); comp2.connect(c.destination);
    const rev2 = c.createConvolver(); rev2.buffer = this.impulse(1.2); const wet2 = c.createGain(); wet2.gain.value = 0.18;
    this.bright.connect(rev2); rev2.connect(wet2); wet2.connect(comp2);
    fetch(DELIVERED).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(buf => { this.delivered = buf; }).catch(() => {});
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b = 0, b2 = 0; for (let i = 0; i < len; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); b2 = 0.9 * b2 + 0.1 * b; d[i] = b2 * 5; } // өте жұмсақ «қоңыр» шу
    this.noiseBuf = buf;
  }
  impulse(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), buf = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { lp = 0.7 * lp + 0.3 * (Math.random() * 2 - 1); d[i] = lp * Math.pow(1 - i / n, 2.6); } }
    return buf;
  }
  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('buildx-sound', this.enabled ? 'on' : 'off'); } catch { /* */ }
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.6 : 0, this.ctx.currentTime, 0.1);
    if (this.bright) this.bright.gain.setTargetAtTime(this.enabled ? 0.7 : 0, this.ctx.currentTime, 0.1);
    return this.enabled;
  }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }
  ok() { return this.ctx && this.enabled && this.ctx.state !== 'closed'; }

  env(g, t, a, peak, dur, r) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur - r));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  tone({ t = this.t, f = 440, f2, dur = 0.3, type = 'sine', vol = 0.1, a = 0.02, r = 0.2, det = 0 }) {
    if (!this.ok()) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.detune.value = det; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, a, vol, dur, r); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise({ t = this.t, dur = 0.5, f = 600, f2, q = 0.7, type = 'lowpass', vol = 0.06, a = 0.08, r = 0.3, lfo = 0 }) {
    if (!this.ok()) return;
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, a, vol, dur, r);
    if (lfo) { const o = c.createOscillator(), lg = c.createGain(); o.frequency.value = lfo; lg.gain.value = vol * 0.35; o.connect(lg); lg.connect(g.gain); o.start(t); o.stop(t + dur); }
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // Rhodes-ке ұқсас жұмсақ нота: негізгі тон + сәл ауытқыған октава
  note(t, f, dur = 1.4, vol = 0.06) {
    this.tone({ t, f, dur, vol, a: 0.012, r: dur * 0.85 });
    this.tone({ t, f, dur: dur * 0.9, vol: vol * 0.45, a: 0.02, r: dur * 0.8, det: 7 });
    this.tone({ t, f: f * 2, dur: dur * 0.5, vol: vol * 0.12, a: 0.01, r: dur * 0.45 });
  }

  // Тыныш хабарлама дыбысы (пайдаланушының файлы)
  msg(t = this.t, vol = 0.55, rate = 1) {
    if (!this.ok()) return;
    if (!this.delivered) { this.note(t, 659.25, 0.9, 0.04); return; }
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.delivered; src.playbackRate.value = rate; g.gain.value = vol;
    src.connect(g); g.connect(this.bright); src.start(t);
  }
  // Apple Pay сияқты жарқын, сыңғырлаған «дың-дың» (синтез)
  pay(t = this.t) {
    if (!this.ok()) return;
    const c = this.ctx, ding = (tt, f, v) => {
      [[1, v], [2, v * 0.35], [3.01, v * 0.12], [4.2, v * 0.05]].forEach(([m, vv]) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * m;
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(vv, tt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, tt + (m === 1 ? 1.1 : 0.45));
        o.connect(g); g.connect(this.bright); o.start(tt); o.stop(tt + 1.2);
      });
    };
    ding(t, 1318.51, 0.22); ding(t + 0.11, 1975.53, 0.2);
  }
  // Жұмсақ, тыныш «гүрс» — «Ai» жерге құлағанда
  thud(t = this.t, vol = 0.14) {
    this.tone({ t, f: 70, f2: 38, dur: 0.55, vol, a: 0.005, r: 0.5 });
    this.noise({ t, dur: 0.45, f: 220, f2: 90, vol: vol * 0.7, a: 0.004, r: 0.4 });
    this.noise({ t: t + 0.03, dur: 0.6, f: 600, f2: 200, type: 'bandpass', q: 0.6, vol: vol * 0.18, a: 0.01, r: 0.5 });
  }

  // ---- «аспаптар» ----
  knock(t = this.t, f = 420) { this.tone({ t, f, f2: f * 0.92, dur: 0.22, vol: 0.075, a: 0.004, r: 0.2 }); this.tone({ t, f: f * 2.01, dur: 0.1, vol: 0.012, a: 0.003, r: 0.09 }); }  // ағаш маримба
  clunk(t = this.t) { this.tone({ t, f: 96, f2: 62, dur: 0.5, vol: 0.16, a: 0.008, r: 0.45 }); this.noise({ t, dur: 0.22, f: 260, vol: 0.05, a: 0.01, r: 0.2 }); }
  whir(t, dur, up = true) { this.tone({ t, f: up ? 70 : 110, f2: up ? 110 : 70, dur, type: 'triangle', vol: 0.022, a: 0.25, r: 0.3 }); this.noise({ t, dur, f: 340, vol: 0.02, a: 0.25, r: 0.3 }); }
  rumble(t, dur, f = 120) { this.noise({ t, dur, f: f * 0.8, vol: 0.06, a: 0.6, r: 0.8, lfo: 4 }); this.tone({ t, f: 42, dur, vol: 0.03, a: 0.6, r: 0.8 }); }
  hydraulic(t) { this.noise({ t, dur: 0.8, f: 700, f2: 260, type: 'bandpass', q: 0.9, vol: 0.025, a: 0.15, r: 0.35 }); }
  pour(t, dur) { this.noise({ t, dur, f: 900, type: 'bandpass', q: 0.5, vol: 0.03, a: 0.7, r: 0.9, lfo: 1.2 }); }
  pad(t, freqs, dur = 2.4, vol = 0.025) { freqs.forEach((f, i) => { this.tone({ t, f, dur, vol, a: 0.6, r: 1.4, det: i % 2 ? 6 : -6 }); }); }
  chime(t = this.t) { [392, 493.88, 587.33, 783.99].forEach((f, i) => this.note(t + i * 0.14, f, 1.6, 0.055)); this.pad(t, [196, 293.66, 392], 2.8, 0.02); }
  click() { this.tone({ f: 660, f2: 600, dur: 0.07, vol: 0.025, a: 0.004, r: 0.06 }); }
  tick() { this.note(this.t, 784, 0.35, 0.025); }

  // Заставка дыбыстары (кран анимациясымен қатар, 3,8 с): тербеліс → ажырау → тыныш гүрс → хабарлама
  intro() {
    if (!this.ok()) return;
    const t = this.t;
    this.msg(t + 0.05, 0.4);
    this.pad(t + 0.1, [130.81, 196, 261.63], 4.0, 0.02);
    this.whir(t + 0.45, 1.15, true);
    this.whir(t + 1.6, 0.6, false);
    this.knock(t + 2.36, 784);                 // ілгектен ажырау
    this.thud(t + 2.66, 0.15); this.thud(t + 2.92, 0.05);
    this.note(t + 3.15, 523.25, 1.6, 0.04); this.note(t + 3.3, 783.99, 1.6, 0.03);
  }

  // Құрылыс кезеңінің дыбыстары (5 с) — әр кезеңнің соңында жұмсақ нота
  stage(n) {
    if (!this.ok()) return;
    const t = this.t, scale = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
    if (n === 1) { this.rumble(t, 4.8, 130); for (let k = 0; k < 4; k++) this.noise({ t: t + 0.8 + k * 1.0, dur: 0.5, f: 500, type: 'bandpass', q: 0.8, vol: 0.022 }); }
    if (n === 2) { this.rumble(t, 4.8, 110); [1.3, 2.6, 3.9].forEach(d => { this.hydraulic(t + d); this.noise({ t: t + d + 0.75, dur: 0.4, f: 220, vol: 0.05 }); }); }
    if (n === 3) { this.rumble(t, 4.8, 100); this.pour(t + 1.1, 3.0); }
    if (n >= 4 && n <= 7) {
      const cyc = n === 6 ? 1 : n === 7 ? 2 : 3, len = 4.6 / cyc;
      for (let k = 0; k < cyc; k++) {
        const s = t + 0.25 + k * len;
        this.whir(s + len * 0.1, len * 0.25, false); this.whir(s + len * 0.42, len * 0.2, true);
        this.whir(s + len * 0.72, len * 0.18, false); this.knock(s + len * 0.9, 330);
      }
      for (let k = 0; k < 5; k++) this.knock(t + 0.7 + k * 0.8 + Math.random() * 0.15, [392, 440, 523.25][k % 3]);
    }
    if (n === 8) { this.rumble(t, 1.2, 140); this.rumble(t + 4.2, 0.8, 140); for (let k = 0; k < 6; k++) this.knock(t + 1.4 + k * 0.4, [523.25, 587.33, 659.25][k % 3]); }
    if (n === 9) { for (let k = 0; k < 6; k++) this.knock(t + 0.4 + k * 0.65, [440, 523.25][k % 2]); }
    if (n === 10) { this.whir(t + 0.2, 1.4, false); this.pad(t + 3.6, [261.63, 392, 523.25], 2.4, 0.02); }
    else this.msg(t + 4.75, 0.35);
  }
}
