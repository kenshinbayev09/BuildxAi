// Сметаның ЖИ-агенті: материалдар бойынша есеп + оқу іріктемесінде үйретілген регрессия моделі.
// Барлық бағалар — бағдарлы, интерфейсте өзгертіледі.

export const TYPES = {
  house:   { name: 'Үй',         crew: 8,  floors: [1, 3],   def: 2,  floorH: 3.0, maxFoot: [14, 12], wall: 'brick', slabH: 0.5, pit: 1.5, frame: 0.18, complexity: 1.0 },
  complex: { name: 'ТҮК',        crew: 24, floors: [5, 12],  def: 9,  floorH: 3.0, maxFoot: [40, 16], wall: 'block', slabH: 0.8, pit: 3.0, frame: 0.32, complexity: 1.15 },
  tower:   { name: 'Зәулім үй',  crew: 40, floors: [16, 40], def: 25, floorH: 3.3, maxFoot: [24, 24], wall: 'block', slabH: 1.2, pit: 8.0, frame: 0.38, complexity: 1.6 },
};

export const STAGES = [
  { name: 'Учаскені дайындау',       short: 'Учаске',       desc: 'Аумақты тазалау, жерді тегістеу, осьтерді белгілеу.',  baseDays: 3 },
  { name: 'Жер жұмыстары',           short: 'Қазаншұңқыр',  desc: 'Қазаншұңқыр, траншеялар, негізді дайындау.',           baseDays: 5 },
  { name: 'Іргетас',                 short: 'Іргетас',      desc: 'Арматуралау, қалып орнату, бетон құю.',                baseDays: 8,  wait: 7, waitText: 'Бетон шамамен 7 күнде жүктемеге дайын болады (+20 °C кезінде), толық беріктік — 28 күн' },
  { name: 'Ғимарат қаңқасы',         short: 'Қаңқа',        desc: 'Бағаналар, арқалықтар, жабындар.',                     baseDays: 14, wait: 3, waitText: 'Қалыпты алар алдында жабындар беріктік жинайды' },
  { name: 'Қабырғаларды тұрғызу',    short: 'Қабырғалар',   desc: 'Кірпіш, блоктар, қалқалар.',                           baseDays: 18, wait: 2, waitText: 'Ерітінді қатуы үшін қалауда үзілістер' },
  { name: 'Шатыр',                   short: 'Шатыр',        desc: 'Шатырды монтаждау.',                                   baseDays: 7 },
  { name: 'Қасбет',                  short: 'Қасбет',       desc: 'Жылыту, қаптау, терезелер.',                           baseDays: 14 },
  { name: 'Инженерлік жүйелер',      short: 'Инженерия',    desc: 'Электр, сумен жабдықтау, жылыту.',                     baseDays: 14 },
  { name: 'Ішкі әрлеу',              short: 'Әрлеу',        desc: 'Сылақ, едендер, бояу.',                                baseDays: 22, wait: 3, waitText: 'Стяжка мен сылақтың кебуі' },
  { name: 'Аяқтау',                  short: 'Тапсыру',      desc: 'Тексеру, абаттандыру, тапсыруға дайындау.',            baseDays: 5 },
];

export const DEFAULT_PRICES = {
  cement: 3000,     // ₸, 50 кг қап (satu.kz: М400–М450, 2 900–3 300 ₸)
  concrete: 32000,  // ₸, 1 м³ тауарлық бетон
  rebar: 360000,    // ₸, 1 тонна (satu.kz: А500С 350–375 мың ₸)
  brick: 120,       // ₸, 1 дана (керамикалық)
  block: 1000,      // ₸, 1 газоблок D500 600×300×200 (28 000 ₸/м³ × 0,036 м³)
  window: 85000,    // ₸, 1 терезе
  cinder: 240,      // ₸, 1 шлакоблок 390×190×190
  roof: 2600,       // ₸, 1 м² шатыр жабыны (металл черепица)
  inflation: 0,     // «Егер» сценарийі, %
};

// Жұмыс бағалары (материал + еңбек, ₸/м²). Калибрлеу: ҚР ҰСБ деректері бойынша Қызылорда облысында
// 2026 ж. қаңтар–қыркүйекте 1 м² тұрғын үй салудың орташа нақты құны ≈ 214,9 мың ₸ (bes.media, 16.10.2026).
export const ENG_M2 = 30000;     // инженерлік желілер: су, кәріз, жылыту, электр
export const FINISH_M2 = 36000;  // ішкі әрлеу: сылақ, еден, бояу
export const CALIB = { region: 'Қызылорда облысы', perM2: 214900, period: '2026 ж. қаңтар–қыркүйек', src: 'https://bes.media/news/gde-v-kazahstane-dorozhe-stroit-zhile-v-liderah-vostochno-kazahstanskaya-oblast/' };

// Қызылордадағы жаңа үйлердің орташа сату бағасы (инвестор есебі үшін)
export const MARKET = { perM2: 392323, period: '2026 ж. қыркүйек', name: 'krisha.kz', src: 'https://krisha.kz/content/news/2026/2026-novostroyki-desheveyut-chto-proizoshlo-s-cenami-v-sentyabre' };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function footprint(type, W, L) {
  const T = TYPES[type];
  return [clamp(W - 6, 6, T.maxFoot[0]), clamp(L - 6, 6, T.maxFoot[1])];
}

export function geometry(s) {
  const T = TYPES[s.type];
  const [fw, fd] = footprint(s.type, s.W, s.L);
  const foot = fw * fd;
  const total = foot * s.floors;
  const H = s.floors * T.floorH;
  const perim = 2 * (fw + fd);
  return { T, fw, fd, foot, total, H, perim, plot: s.W * s.L };
}

// «Төменнен жоғары» есеп: материал көлемдері → кезеңдер құны.
export function estimate(s, prices = DEFAULT_PRICES) {
  const g = geometry(s);
  const { T, foot, total, H, perim, plot } = g;
  const k = 1 + (prices.inflation || 0) / 100;
  const cx = T.complexity;

  const concFound = foot * T.slabH * (s.type === 'house' ? 1 : 1.15);
  const concFrame = total * T.frame;            // монолит: жабын + бағаналар, м³ / м²
  const rebarFound = concFound * 0.08;
  const rebarFrame = concFrame * 0.11;
  const wallArea = perim * H * 0.75 + total * 0.4;
  const wk = s.wall || T.wall;                     // таңдалған қабырға материалы
  const bricks = wk === 'brick' ? wallArea * 102 : 0;
  const blocks = wk === 'block' ? wallArea * 5.6 : 0;
  const cinders = wk === 'cinder' ? wallArea * 12.8 : 0;
  const cementMortar = wallArea * 0.6;
  const cementScreed = total * 0.4;             // 50 мм стяжка ≈ 20 кг цемент / м²
  const windows = Math.round(perim / 3) * s.floors;
  const pitVol = foot * T.pit;

  const mats = {
    concrete: concFound + concFrame,
    rebar: rebarFound + rebarFrame,
    cement: cementMortar + cementScreed,
    bricks, blocks, cinders, windows,
  };

  const raw = [
    plot * 800,
    pitVol * 3500,
    concFound * prices.concrete + rebarFound * prices.rebar,
    (concFrame * prices.concrete + rebarFrame * prices.rebar) * cx,
    bricks * prices.brick + blocks * prices.block + cinders * (prices.cinder ?? 240) + cementMortar * prices.cement,
    foot * (s.type === 'house' ? 1.3 : 1.15) * (6400 + (prices.roof ?? 2600)),
    (perim * H * 12000 + windows * prices.window) * cx,
    total * ENG_M2 * cx,
    total * FINISH_M2 + cementScreed * prices.cement,
    total * 1500 + plot * 1200,
  ];
  const labor = [1.0, 1.0, 1.45, 1.5, 1.6, 1.4, 1.35, 1.5, 1.6, 1.3];
  const stageCost = raw.map((v, i) => v * labor[i] * k);
  const sum = stageCost.reduce((a, b) => a + b, 0);
  return { ...g, mats, stageCost, total: sum, area: total, perM2: sum / total,
    parts: { concFound, concFrame, rebarFound, rebarFrame, pitVol, wallArea, cementMortar, cementScreed, roofArea: foot * (s.type === 'house' ? 1.3 : 1.15), facadeArea: perim * H } };
}

// Материалдардың қату уақытын ескеретін жұмыс кестесі.
export function schedule(s, start = new Date()) {
  const g = geometry(s);
  const sizeF = Math.pow(s.floors, 0.5) * Math.pow(g.foot / 150, 0.2);
  // Бригада: жұмысшы көп болса — тезірек, бірақ тиімділік кемиді (көрсеткіш 0.7)
  const crew = clamp(s.workers || g.T.crew, 2, 80);
  const crewF = Math.pow(g.T.crew / crew, 0.7);
  let day = 0;
  return STAGES.map((st, i) => {
    const scale = i >= 3 && i <= 8 ? sizeF : Math.pow(g.foot / 150, 0.2);
    const work = Math.max(1, Math.round(st.baseDays * scale * g.T.complexity * crewF));
    const wait = st.wait || 0;
    const from = new Date(start.getTime() + day * 864e5);
    day += work + wait;
    const to = new Date(start.getTime() + day * 864e5);
    return { ...st, work, wait, from, to, startDay: day - work - wait };
  });
}

// ---------- «Ұқсас жобалар» моделі: оқу іріктемесіндегі сызықтық регрессия ----------
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const features = (type, floors, area) =>
  [1, floors, Math.log(area), type === 'complex' ? 1 : 0, type === 'tower' ? 1 : 0];

// Оқу іріктемесі: 160 модельденген жоба. Нарықтық шашырау ±12 % (лог-қалыпты шу).
export function makeDataset(n = 160) {
  const r = rng(42);
  const keys = Object.keys(TYPES);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const type = keys[Math.floor(r() * keys.length)];
    const T = TYPES[type];
    const floors = T.floors[0] + Math.floor(r() * (T.floors[1] - T.floors[0] + 1));
    const W = 14 + Math.floor(r() * 37), L = 14 + Math.floor(r() * 37);
    const e = estimate({ type, floors, W, L });
    const noise = Math.exp((r() + r() + r() - 1.5) * 0.24);
    rows.push({ type, floors, area: e.area, perM2: e.perM2 * noise });
  }
  return rows;
}

function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

export function trainModel(rows = makeDataset()) {
  const X = rows.map(r => features(r.type, r.floors, r.area));
  const y = rows.map(r => r.perM2);
  const p = X[0].length;
  const XtX = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => X.reduce((s, x) => s + x[i] * x[j], 0)));
  const Xty = Array.from({ length: p }, (_, i) => X.reduce((s, x, k) => s + x[i] * y[k], 0));
  const w = solve(XtX, Xty);
  const pred = X.map(x => x.reduce((s, v, i) => s + v * w[i], 0));
  const mean = y.reduce((a, b) => a + b, 0) / y.length;
  const ssRes = y.reduce((s, v, i) => s + (v - pred[i]) ** 2, 0);
  const ssTot = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const sigma = Math.sqrt(ssRes / (y.length - p));
  return {
    w, sigma, r2: 1 - ssRes / ssTot, n: rows.length,
    predict(type, floors, area) {
      const x = features(type, floors, area);
      return x.reduce((s, v, i) => s + v * w[i], 0);
    },
  };
}

// ---------- Сметаны мәтіннен талдау (қазақша және орысша) ----------
const KW = {
  cement: /цемент/i,
  concrete: /бетон/i,
  rebar: /арматур/i,
  brick: /кирпич|кірпіш/i,
  block: /газобл|пенобл|блок/i,
  window: /окн|стеклопакет|терезе|шыны пакет/i,
};

const KK = { cement: 'цемент', concrete: 'бетон', rebar: 'арматура', brick: 'кірпіш', block: 'газоблок', window: 'терезе' };

export function parseSmeta(text) {
  const out = { prices: {}, found: [] };
  const t = text.toLowerCase();
  if (/небоскр|высотн|башн|зәулім|мұнара/.test(t)) out.type = 'tower';
  else if (/жк|түк|жилой комплекс|тұрғын үй кешен|многоэтаж|многоквартир|көппәтер|көпқабат/.test(t)) out.type = 'complex';
  else if (/дом|коттедж|частн|үй/.test(t)) out.type = 'house';
  if (out.type) out.found.push('түрі: ' + TYPES[out.type].name);

  const fl = t.match(/(\d+)\s*(?:-?\s*)?(?:этаж|эт\.|қабат)/);
  if (fl) { out.floors = +fl[1]; out.found.push('қабат: ' + out.floors); }

  const sz = t.match(/(\d+(?:[.,]\d+)?)\s*[xх×*]\s*(\d+(?:[.,]\d+)?)/);
  if (sz) {
    out.W = Math.round(parseFloat(sz[1].replace(',', '.')));
    out.L = Math.round(parseFloat(sz[2].replace(',', '.')));
    out.found.push(`учаске: ${out.W}×${out.L} м`);
  }

  // Бағалар: валютасы бар жолдарға басымдық (₸, тг, теңге); қабат туралы жолдар өткізіледі
  const cand = {};
  for (const line of text.split(/\r?\n/)) {
    if (/этаж|қабат/i.test(line)) continue;
    const clean = line.replace(/(\d)[\s  ]+(?=\d{3}\b)/g, '$1');
    const nums = clean.match(/\d+(?:[.,]\d+)?/g);
    if (!nums) continue;
    const cur = /₸|тг|тенге|теңге|kzt/i.test(line);
    for (const [key, re] of Object.entries(KW)) {
      if (!re.test(line)) continue;
      const v = parseFloat(nums[nums.length - 1].replace(',', '.'));
      if (v > 0 && (!cand[key] || (cur && !cand[key].cur))) cand[key] = { v, cur };
      break;
    }
  }
  for (const [key, { v }] of Object.entries(cand)) { out.prices[key] = v; out.found.push(`${KK[key]}: ${v.toLocaleString('ru-RU')} ₸`); }
  return out;
}

export const SAMPLE_SMETA = `Нысан: жеке тұрғын үй, 2 қабат
Учаске: 20 x 25 м
Цемент М400 (50 кг қап) — 2 750 ₸
Тауарлық бетон М300, м3 — 33 000 ₸
Арматура А500, т — 395 000 ₸
Керамикалық кірпіш, дана — 80 ₸
ПВХ терезе, дана — 90 000 ₸`;
