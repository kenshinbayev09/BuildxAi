// Басты модуль: күй, интерфейс, 3D-сахна, қимылдар және ЖИ-агент арасындағы байланыс.
import { SiteScene } from './scene.js';
import { City } from './city.js';
import { OsmCity, loadMapData, toMapData, saveToCache } from './osm.js';
import { MiniViewer } from './mini.js';
import { Sound } from './sound.js';
import { CATALOG, MAT_SOURCES } from './materials.js';
import { GestureController } from './gestures.js';
import { TYPES, STAGES, DEFAULT_PRICES, clamp, estimate, schedule, trainModel, parseSmeta, SAMPLE_SMETA } from './estimator.js';

const $ = (id) => document.getElementById(id);
const LOC = 'kk-KZ', NUM = 'ru-RU';   // қазақша сан жазуы: мыңдық — бос орын, ондық — үтір (ru-RU-мен бірдей, барлық браузерде бар)
const MON = ['қаң', 'ақп', 'нау', 'сәу', 'мам', 'мау', 'шіл', 'там', 'қыр', 'қаз', 'қар', 'жел'];
const WD = ['жс', 'дс', 'сс', 'ср', 'бс', 'жм', 'сб'];
const fmt = (n) => Math.round(n).toLocaleString(NUM) + ' ₸';
const fmtM = (n) => n >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' млрд ₸' : (n / 1e6).toFixed(1).replace('.', ',') + ' млн ₸';
const num = (n, d = 0) => (+n).toLocaleString(NUM, { maximumFractionDigits: d });
const dfmt = (d) => `${d.getDate()} ${MON[d.getMonth()]}`;

// ---------- Күй ----------
let state = { type: 'house', W: 20, L: 25, floors: 2, stage: 0, lot: 0, workers: 8, wall: null };
let prices = { ...DEFAULT_PRICES };
try {
  const m = location.hash.match(/^#p=(.+)$/);
  if (m) {
    const s = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    if (TYPES[s.type]) state = { ...state, ...s.state, type: s.type };
    if (s.prices) prices = { ...prices, ...s.prices };
  }
} catch { /* сілтеме қате — әдепкі баптаулармен жұмыс істейміз */ }

const model = trainModel();
const scene = new SiteScene($('view'));
let weather = null;

// ---------- Кезеңдер ----------

const sound = new Sound();
function goStage(n, animate = true) {
  n = clamp(n, 0, 10);
  if (n === state.stage) return;
  if (animate && n === state.stage + 1) sound.stage(n);
  state.stage = n;
  scene.setStage(n, animate);
  renderStage();
  renderAgent();
}
const next = () => {
  if (scene.mode === 'city') { scene.goSite(true); renderStage(); return; }
  if (scene.isAnimating()) { scene.finish(); return; }          // қайта басу — кезеңді мерзімінен бұрын аяқтау
  if (state.stage < 10) goStage(state.stage + 1); else toast('Барлық 10 кезең салынды');
};
scene.onProgress = (n, p) => { $('stageProg').style.width = (n === 0 ? 0 : p * 100) + '%'; };
scene.onStageEnd = (n) => {
  if (n === 10) { toast('Нысан тапсыруға дайын! 🎉'); sound.pay(); if (rec) setTimeout(() => stopRec(true), 3500); }
  if (play) play = setTimeout(() => { if (state.stage >= 10) stopPlay(); else next(); }, 500);
};
const prev = () => goStage(state.stage - 1);

// ---------- Кезең материалының шағын экраны ----------
let mini; try { mini = new MiniViewer($('matCanvas')); } catch (e) { mini = { show() {} }; console.warn('Шағын экран өшірілді:', e); }
function renderMaterial() {
  const s = state.stage;
  if (scene.mode === 'city' || s === 0) { $('matCard').style.display = 'none'; return; }
  $('matCard').style.display = '';
  const e = estimate(state, prices), P = e.parts, m = e.mats, brick = m.bricks > 0;
  const L = {
    1: ['soil', 'Топырақты тегістеу', `${num(state.W * state.L)} м² учаске · бульдозер`],
    2: ['soil', 'Қазаншұңқыр топырағы', `${num(P.pitVol)} м³ қазу · экскаватор`],
    3: ['rebar', 'А500С арматура + бетон', `${num(P.rebarFound, 1)} т арматура · ${num(P.concFound)} м³ бетон`],
    4: ['concrete', 'М300 бетон — қаңқа', `${num(P.concFrame)} м³ · ${num(P.rebarFrame, 1)} т арматура`],
    5: m.cinders ? ['block', 'Шлакоблок 390×190×190', `${num(m.cinders)} дана · бір данасы ${fmt(prices.cinder)}`] : [brick ? 'brick' : 'block', brick ? 'Керамикалық кірпіш' : 'D500 газоблок', `${num(brick ? m.bricks : m.blocks)} дана · бір данасы ${fmt(brick ? prices.brick : prices.block)}`],
    6: ['roof', 'Шатыр', `≈ ${num(P.roofArea)} м² жабын`],
    7: ['window', state.type === 'tower' ? 'Шыны қасбет (витраж)' : 'Екі камералы шыны пакет', `${num(m.windows)} дана · бір данасы ${fmt(prices.window)}`],
    8: ['pipes', 'Құбырлар мен кабель', 'су құбыры, жылыту, электр'],
    9: ['finish', 'Сылақ және бояу', `стяжкаға ${num(P.cementScreed)} қап цемент`],
    10: ['plants', 'Көгал және ағаштар', 'учаскені абаттандыру'],
  }[s];
  mini.show(L[0]); $('matName').textContent = L[1]; $('matSpec').textContent = L[2];
  $('matCost').textContent = 'Кезең: ' + fmtM(e.stageCost[s - 1]);
}

// ---------- Ғимарат / учаске карточкасы ----------
function showCard(c) {
  $('objCard').hidden = false;
  $('objKind').textContent = c.kind; $('objTitle').textContent = c.title;
  $('objRows').innerHTML = c.rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  if (c.cost) { $('objCost').parentElement.style.display = ''; $('objCost').textContent = fmtM(c.cost) + ' (±25 %)'; $('objRate').textContent = c.rate ? `≈ ${fmt(c.rate)} / м² — BuildxAi моделі, 2026 жылғы бағалар` : ''; }
  else $('objCost').parentElement.style.display = 'none';
  $('objFacts').innerHTML = c.facts.map(f => `<li>${f}</li>`).join('');
  $('objSrc').innerHTML = c.sources.length ? 'Дереккөздер: ' + c.sources.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' · ') : 'Бұл ғимарат туралы ашық деректер табылмады; OSM деректері мен модель бағасы көрсетілген.';
  $('agent').scrollTop = 0;
}
$('objClose').addEventListener('click', () => { $('objCard').hidden = true; scene.highlight(null); });
scene.onBuildingClick = (info) => showCard(info);
function showLotCard(lot) {
  const f = scene.city.lotFacts?.(lot);
  showCard({ title: lot.name, kind: lot.kind || 'Бос учаске', rows: [['Құрылысқа арналған өлшемі', `${lot.W}×${lot.L} м`], ['Дереккөз', lot.src === 'osm' ? 'OpenStreetMap (landuse)' : lot.src === 'grid' ? 'OSM деректерін талдау' : 'макет'], ['Ұсынылатын түрі', TYPES[lot.type].name]],
    facts: [...(f?.facts || []), '«Бос» мәртебесі — ашық деректер бойынша, заңды мәртебе емес. Жер кадастрында тексеру қажет.'], sources: f?.sources || [] });
}

function renderStage() {
  const s = state.stage;
  renderMaterial();
  setTimeout(() => { $('stageCard').title = $('stageDesc').textContent; }, 0);
  $('btnMap').textContent = scene.mode === 'city' ? 'Учаскеге' : 'Карта';
  if (scene.mode === 'city') {
    $('stageName').textContent = 'Учаскені таңдаңыз';
    $('stageDesc').textContent = scene.city.isReal
      ? 'Қызылорданың нақты картасы (OpenStreetMap). Жасыл белгілер — бос орындар: OSM-дегі құрылыс алаңдары мен бос жерлер және жол бойындағы салынбаған аумақтар. Белгіні басыңыз.'
      : 'Жасыл белгісі бар кез келген бос учаскені басыңыз: камера жақындап, сол жерде құрылыс басталады. Макет стильдендірілген.';
    $('stageNum').textContent = scene.city.isReal ? 'НАҚТЫ КАРТА · OSM' : 'МАКЕТ · ҚЫЗЫЛОРДА';
    return;
  }
  if (s === 0) {
    $('stageNum').textContent = 'УЧАСКЕ · ' + TYPES[state.type].name.toUpperCase();
    $('stageName').textContent = 'Құрылысқа дайын';
    $('stageDesc').textContent = 'Камераға шымшу қимылын көрсетіңіз немесе «Кезеңді салу» батырмасын басыңыз.';
  } else {
    const st = STAGES[s - 1];
    $('stageNum').textContent = `КЕЗЕҢ ${s} / 10`;
    $('stageName').textContent = st.name;
    $('stageDesc').textContent = st.desc + (st.waitText ? ' ' + st.waitText + '.' : '');
  }
  $('btnPrev').disabled = s === 0;
  $('btnNext').textContent = s >= 10 ? 'Дайын ✓' : 'Кезеңді салу ▶';
}

// ---------- Баптаулар ----------
function syncInputs() {
  const T = TYPES[state.type];
  document.querySelectorAll('#types button').forEach(b => b.classList.toggle('on', b.dataset.t === state.type));
  state.floors = clamp(state.floors, T.floors[0], T.floors[1]);
  Object.assign($('f'), { min: T.floors[0], max: T.floors[1], value: state.floors });
  $('w').value = state.W; $('l').value = state.L;
  $('wV').textContent = state.W; $('lV').textContent = state.L; $('fV').textContent = state.floors;
  $('crew').value = state.workers; $('crewV').textContent = state.workers;
  document.querySelectorAll('[data-p]').forEach(i => { i.value = prices[i.dataset.p]; });
  $('inf').value = prices.inflation; $('infV').textContent = prices.inflation;
}

function rebuild(camera = 'keep') {
  syncInputs();
  scene.setup(state, camera);
  const e = estimate(state, prices);
  $('footHint').textContent = `Құрылыс дағы ${num(e.fw)}×${num(e.fd)} м (шекарадан 3 м шегініс), ғимарат ауданы ${num(e.area)} м². Учаске ${num(state.W * state.L)} м² — 2500 м²-ге дейін.`;
  renderStage();
  renderAgent();
}

document.querySelectorAll('#types button').forEach(b => b.addEventListener('click', () => setType(b.dataset.t)));
let rbTimer;
const debounced = () => { clearTimeout(rbTimer); rbTimer = setTimeout(rebuild, 120); };
$('w').addEventListener('input', e => { state.W = +e.target.value; $('wV').textContent = state.W; debounced(); });
$('l').addEventListener('input', e => { state.L = +e.target.value; $('lV').textContent = state.L; debounced(); });
$('crew').addEventListener('input', e => {
  state.workers = +e.target.value; $('crewV').textContent = state.workers;
  scene.setWorkers(state.workers); renderAgent();
});
$('f').addEventListener('input', e => { state.floors = +e.target.value; $('fV').textContent = state.floors; debounced(); });
document.querySelectorAll('[data-p]').forEach(i => i.addEventListener('input', () => {
  const v = parseFloat(i.value); if (v >= 0) { prices[i.dataset.p] = v; renderAgent(); }
}));
$('inf').addEventListener('input', e => { prices.inflation = +e.target.value; $('infV').textContent = prices.inflation; renderAgent(); });

// ---------- Карта ----------
scene.onLotClick = (lot) => {
  stopPlay();
  const k = scene.city.lots.indexOf(lot);
  Object.assign(state, { lot: k, W: lot.W, L: lot.L, type: lot.type, floors: TYPES[lot.type].def, workers: TYPES[lot.type].crew, stage: 0 });
  rebuild('none');
  scene.goSite(true);
  renderStage();
  showLotCard(lot);
  toast(`${lot.name}${lot.kind ? ' · ' + lot.kind : ''}: ${lot.W}×${lot.L} м — құрылысты бастаймыз`);
};
$('btnMap').addEventListener('click', () => {
  if (scene.mode === 'city') scene.goSite(true);
  else { if (pendingCity) return switchCity(pendingCity, true); scene.showCity(true); }
  renderStage();
});

// ---------- Қызылорданың нақты картасы (OpenStreetMap) ----------
let mockCity = scene.city, realCity = null, pendingCity = null, mapData = null;
const mapStatus = (t) => { $('mapStatus').textContent = t; };
function switchCity(city, fly) {
  pendingCity = null;
  city.group.visible = true; scene.scene.add(city.group);
  stopPlay();
  scene.setCity(city);
  Object.assign(state, { lot: 0, stage: 0 });
  const l = city.lots[0];
  Object.assign(state, { W: l.W, L: l.L, type: l.type, floors: TYPES[l.type].def, workers: TYPES[l.type].crew });
  scene.mode = 'city';
  rebuild('none');
  fly ? scene.showCity(true) : scene.showCity(false);
  $('osmAttr').style.display = city.isReal ? 'block' : 'none';
  document.querySelectorAll('#mapSeg button').forEach(b => b.classList.toggle('on', (b.dataset.m === 'real') === !!city.isReal));
  renderStage();
}
async function buildReal(data, source) {
  const c = new OsmCity(scene.scene, data);
  mapData = data = c.data;   // орталық аймақпен кесілген карта
  c.group.visible = false;
  await c.build((t, p) => mapStatus(`${t} (${Math.round(p * 100)} %)`));
  c.group.visible = true;
  realCity = c;
  const nOsm = c.lots.filter(l => l.src === 'osm').length, nGrid = c.lots.filter(l => l.src === 'grid').length;
  mapStatus(`Нақты карта: ${data.buildings.length.toLocaleString(NUM)} ғимарат, ${data.roads.length.toLocaleString(NUM)} көше. Бос орындар: OSM-нен ${nOsm}, талдау бойынша ${nGrid}. Дереккөз: ${source}.`);
  $('btnMapSave').disabled = false;
  if (scene.mode === 'city' || state.stage === 0) switchCity(c, true);
  else { pendingCity = c; c.group.visible = false; toast('Нақты карта дайын — «Карта» батырмасын басыңыз'); }
}
async function loadReal() {
  try {
    const { data, source } = await loadMapData(mapStatus);
    await buildReal(data, source);
  } catch (e) {
    mapStatus('OpenStreetMap жүктелмеді (' + (e.message || 'желі жоқ') + '). Макет жұмыс істейді. Карта файлын жүктеуге болады.');
  }
}
document.querySelectorAll('#mapSeg button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.m === 'mock') { if (realCity) realCity.group.visible = false; mockCity.group.visible = true; scene.scene.add(mockCity.group); switchCity(mockCity, true); }
  else if (realCity) { realCity.group.visible = true; scene.scene.add(realCity.group); switchCity(realCity, true); }
  else { mapStatus('Нақты карта жүктелуде…'); loadReal(); }
}));
$('btnMapSave').addEventListener('click', () => {
  if (!mapData) return;
  try {
    const blob = new Blob([JSON.stringify(mapData)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kyzylorda.json';
    document.body.appendChild(a); a.click(); a.remove();
    toast('kyzylorda.json файлы сақталды — оны GitHub-тағы data/ қалтасына салыңыз');
  } catch { toast('Браузер файлды сақтауға рұқсат бермеді'); }
});
$('mapFile').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; if (!f) return;
  try {
    mapStatus('Карта файлы оқылуда…');
    const d = toMapData(JSON.parse(await f.text()));
    if (!d) throw new Error('белгісіз формат');
    saveToCache(d);
    if (realCity) { realCity.group.removeFromParent(); realCity = null; }
    await buildReal(d, f.name + ' файлы');
  } catch (err) { mapStatus('Файл сәйкес келмеді: ' + err.message); }
});

// ---------- Сахнадағы ауа райы ----------
let wxMode = 'auto', wxAuto = 'clear';
function weatherKind(cur) {
  if (!cur) return 'clear';
  const c = cur.weather_code;
  if ([71, 73, 75, 77, 85, 86].includes(c) || (cur.precipitation > 0 && cur.temperature_2m < 0)) return 'snow';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95 || cur.precipitation > 0) return 'rain';
  if (cur.cloud_cover >= 60 || c === 3 || c === 45 || c === 48) return 'cloudy';
  return 'clear';
}
function applyWeather() {
  const k = wxMode === 'auto' ? wxAuto : wxMode;
  scene.setWeather(k);
  document.querySelectorAll('#wxSeg button').forEach(b => b.classList.toggle('on', b.dataset.w === wxMode));
}
document.querySelectorAll('#wxSeg button').forEach(b => b.addEventListener('click', () => { wxMode = b.dataset.w; applyWeather(); }));

// ---------- Смета ----------
$('btnSample').addEventListener('click', () => { $('smeta').value = SAMPLE_SMETA; });
$('smetaFile').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; if (!f) return;
  $('smeta').value = await f.text();
  applySmeta();
});
$('btnParse').addEventListener('click', applySmeta);

function applySmeta() {
  const text = $('smeta').value.trim();
  if (!text) { $('parsed').textContent = 'Смета мәтінін қойыңыз немесе «Үлгі» батырмасын басыңыз.'; return; }
  const r = parseSmeta(text);
  if (r.type) state.type = r.type;
  const T = TYPES[state.type];
  if (r.floors) state.floors = clamp(r.floors, T.floors[0], T.floors[1]);
  else if (r.type) state.floors = T.def;
  if (r.W) state.W = clamp(r.W, 14, 50);
  if (r.L) state.L = clamp(r.L, 14, 50);
  Object.assign(prices, r.prices);
  state.stage = 0;
  $('parsed').textContent = r.found.length ? 'Агент таныды: ' + r.found.join(' · ') : 'Ештеңе танылмады. Ғимарат түрін, қабат санын, учаске өлшемін (мысалы, 20 x 25) және бағаларды көрсетіңіз.';
  rebuild();
  toast(r.found.length ? 'Смета талданды, ғимарат жиналды' : 'Сметаны талдау мүмкін болмады');
}

// ---------- ЖИ-агент ----------
function renderAgent() {
  const e = estimate(state, prices);
  const pm = model.predict(state.type, state.floors, e.area) * (1 + prices.inflation / 100);
  const modelTotal = pm * e.area;
  const lo = (pm - 1.96 * model.sigma) * e.area, hi = (pm + 1.96 * model.sigma) * e.area;
  $('tBottom').textContent = fmtM(e.total);
  $('tModel').textContent = fmtM(modelTotal);
  const diff = (e.total - modelTotal) / modelTotal * 100;
  $('tCompare').textContent = `Материалдар бойынша 1 м² — ${fmt(e.perM2)}. Ұқсас жобалар диапазоны: ${fmtM(Math.max(lo, 0))} – ${fmtM(hi)}. Айырмашылық ${diff > 0 ? '+' : ''}${diff.toFixed(1).replace('.', ',')} %.`;

  const maxC = Math.max(...e.stageCost);
  const spent = e.stageCost.slice(0, state.stage).reduce((a, b) => a + b, 0);
  $('stageCosts').innerHTML = STAGES.map((s, i) => {
    const cls = i + 1 < state.stage ? 'done' : i + 1 === state.stage ? 'now' : '';
    return `<div class="sc ${cls}"><span>${i + 1}. ${s.name}</span><span>${fmtM(e.stageCost[i])}</span><div class="bar"><i style="width:${e.stageCost[i] / maxC * 100}%"></i></div></div>`;
  }).join('') + `<p class="hint">Ағымдағы кезеңге дейін игерілді: <b style="color:var(--ink)">${fmtM(spent)}</b> / ${fmtM(e.total)} (${Math.round(spent / e.total * 100)} %)</p>`;

  const m = e.mats;
  const rows = [
    ['Бетон', num(m.concrete) + ' м³', m.concrete * prices.concrete],
    ['Арматура', num(m.rebar, 1) + ' т', m.rebar * prices.rebar],
    ['Цемент (ерітінді, стяжка)', num(m.cement) + ' қап', m.cement * prices.cement],
    m.bricks ? ['Кірпіш', num(m.bricks) + ' дана', m.bricks * prices.brick] : m.cinders ? ['Шлакоблок', num(m.cinders) + ' дана', m.cinders * prices.cinder] : ['Газоблок', num(m.blocks) + ' дана', m.blocks * prices.block],
    ['Терезелер', num(m.windows) + ' дана', m.windows * prices.window],
  ];
  $('mats').innerHTML = rows.map(r => `<tr><td>${r[0]}<br><small style="color:var(--muted)">${r[1]}</small></td><td>${fmtM(r[2] * (1 + prices.inflation / 100))}</td></tr>`).join('');
  renderCO2(e);

  const sch = schedule(state);
  const days = Math.round((sch[9].to - sch[0].from) / 864e5);
  $('schedTotal').textContent = `≈ ${days} күн (${(days / 30).toFixed(1).replace('.', ',')} ай), ${dfmt(sch[0].from)} – ${dfmt(sch[9].to)}. Сұр түспен — материалдың қатуы.`;
  $('sched').innerHTML = sch.map((s, i) => {
    const l = s.startDay / days * 100, w = s.work / days * 100, ww = s.wait / days * 100;
    return `<div class="sd" title="${s.waitText || ''}"><span>${i + 1}. ${s.short} · ${s.work}${s.wait ? '+' + s.wait : ''} күн</span><div class="g"><i style="left:${l}%;width:${Math.max(w, 1)}%"></i>${s.wait ? `<i class="w" style="left:${l + w}%;width:${ww}%"></i>` : ''}</div></div>`;
  }).join('');

  // Үш түрді осы учаскеде салыстыру (әдепкі қабат санымен)
  $('cmp').innerHTML = ['house', 'complex', 'tower'].map(t => {
    const st = { ...state, type: t, floors: t === state.type ? state.floors : TYPES[t].def, workers: t === state.type ? state.workers : TYPES[t].crew };
    const ee = estimate(st, prices), ss = schedule(st), dd = Math.round((ss[9].to - ss[0].from) / 864e5);
    return `<tr class="${t === state.type ? 'on' : ''}" data-t="${t}"><td>${TYPES[t].name} · ${st.floors} қабат<br><small style="color:var(--muted)">${num(ee.area)} м² · ${(dd / 30).toFixed(1).replace('.', ',')} ай</small></td><td>${fmtM(ee.total * (1 + prices.inflation / 100))}</td></tr>`;
  }).join('');
  renderInsights(e, pm, diff, sch);
  renderPick();
}
document.getElementById('cmp').addEventListener('click', (ev) => { const tr = ev.target.closest('tr'); if (tr && tr.dataset.t !== state.type) setType(tr.dataset.t); });

function renderInsights(e, pm, diff, sch) {
  const out = [];
  const [, wFloor, wLogA, wCx, wTw] = model.w;
  out.push(`Ұқсас жобалар моделі (R² = ${model.r2.toFixed(2).replace('.', ',')}, ${model.n} жоба): әр қосымша қабат 1 м² бағасын ${wFloor > 0 ? '+' : ''}${fmt(wFloor)} өзгертеді.`);
  out.push(`Ауқым әсері: аудан екі есе өскенде 1 м² бағасы ${fmt(wLogA * Math.log(2))} өзгереді.`);
  const top = e.stageCost.indexOf(Math.max(...e.stageCost));
  out.push(`Ең қымбат кезең — «${STAGES[top].name}»: бюджеттің ${Math.round(e.stageCost[top] / e.total * 100)} %.`);
  const found = e.stageCost[2] + e.stageCost[3];
  out.push(`Іргетас пен қаңқа бірге — ${fmtM(found)} (${Math.round(found / e.total * 100)} %): бетон мен арматура бағасы осы жерде ең қатты әсер етеді.`);
  {
    const crew = state.workers, more = schedule({ ...state, workers: crew + 5 });
    const dNow = Math.round((sch[9].to - sch[0].from) / 864e5), dMore = Math.round((more[9].to - more[0].from) / 864e5);
    out.push(`${crew} адамдық бригада: мерзім ≈ ${dNow} күн. Тағы +5 жұмысшы мерзімді ${dNow - dMore} күнге қысқартады (еңбек шығыны мен жұмыс құны іс жүзінде өзгермейді).`);
  }
  if (Math.abs(diff) > 15) out.push({ w: true, t: `Материалдар бойынша есеп ұқсас жобалардан ${diff.toFixed(0)} %-ға өзгеше. Сметадағы бағаларды тексеріңіз.` });
  if (prices.inflation) {
    const base = estimate(state, { ...prices, inflation: 0 }).total;
    out.push({ w: prices.inflation > 0, t: `Сценарий: бағалар ${Math.abs(prices.inflation)} %-ға ${prices.inflation > 0 ? 'өсті' : 'төмендеді'} — бюджет ${prices.inflation > 0 ? '+' : '−'}${fmtM(Math.abs(e.total - base))}.` });
  }
  if (weather) {
    const cold = weather.daily.temperature_2m_min.filter(t => t < 5).length;
    const rain = weather.daily.precipitation_sum.filter(p => p > 2).length;
    const wind = weather.daily.wind_speed_10m_max.filter(v => v > 15).length;
    if (cold) out.push({ w: true, t: `7 күннің ${cold} күнінде түнде +5 °C-тан төмен: іргетас пен қаңқаны құйғанда бетонды жылыту немесе аязға қарсы қоспалар керек.` });
    if (rain) out.push({ w: true, t: `${rain} күн жауын-шашынмен: шатыр мен сыртқы әрлеуді құрғақ күндерге ауыстырыңыз.` });
    if (wind) out.push({ w: true, t: `${wind} күн желдің жылдамдығы 15 м/с-тан жоғары: кран жұмысы шектелуі мүмкін.` });
  }
  if (todNow() !== 'day') {
    out.push({ w: false, t: 'Кешкі/түнгі ауысым: алаң прожекторлармен жарықтандырылған. Тұрғын аймақта шулы жұмыстарды күндізге жоспарлаған дұрыс.' });
  }
  $('insights').innerHTML = out.map(o => typeof o === 'string' ? `<li>${o}</li>` : `<li class="${o.w ? 'warn' : ''}">${o.t}</li>`).join('');
}

// ---------- Көміртегі ізі: материалдар × ICE v3 коэффициенттері (A1–A3, кгCO₂e/кг) ----------
const EF = { concrete: 0.112, cement: 0.912, rebar: 1.99, brick: 0.213, aac: 0.28, ggbs: 0.0416, cblock: 0.09 };
function co2Of(m, P) {
  const parts = [
    ['Бетон', m.concrete * 2400 * EF.concrete],
    ['Арматура (болат)', m.rebar * 1000 * EF.rebar],
    ['Цемент (ерітінді, стяжка)', m.cement * 50 * EF.cement],
    m.bricks ? ['Кірпіш', m.bricks * 2.3 * EF.brick] : m.cinders ? ['Шлакоблок', m.cinders * 18 * EF.cblock] : ['Газоблок', m.blocks * 18 * EF.aac],
  ];
  return { parts, total: parts.reduce((a, p) => a + p[1], 0) };
}
function renderCO2(e) {
  const c = co2Of(e.mats, e.parts), max = Math.max(...c.parts.map(p => p[1])), t = (kg) => (kg / 1000).toFixed(kg > 99500 ? 0 : 1).replace('.', ',') + ' т';
  // Жасыл баламалар: бетондағы цементтің 30 %-ы — домна шлагы (GGBS); кірпіштің орнына газоблок (сол қабырға ауданына)
  const conc = c.parts[0][1], cemShare = 0.12;           // бетонның шамамен 12 %-ы цемент (масса бойынша)
  const ggbsSave = e.mats.concrete * 2400 * cemShare * 0.3 * (EF.cement - EF.ggbs);
  const tips = [`Бетондағы цементтің 30 %-ын домна шлагымен (GGBS) алмастыру: ≈ −${t(ggbsSave)} CO₂ (−${Math.round(ggbsSave / c.total * 100)} %).`];
  if (e.mats.bricks) {
    const aacKg = e.mats.bricks * 2.3 * 0.42 * EF.aac;     // газоблок қабырғасы кірпішке қарағанда ≈2,4 есе жеңіл
    const save = e.mats.bricks * 2.3 * EF.brick - aacKg;
    tips.push(`Кірпіштің орнына газоблок: ≈ −${t(save)} CO₂ (−${Math.round(save / c.total * 100)} %), қабырға жеңілдейді.`);
  }
  $('co2').innerHTML = `<div class="co2Top"><strong>${t(c.total)} CO₂e</strong><small>${num(c.total / e.area)} кг / м² · ${Math.round(conc / c.total * 100)} % — бетон</small></div>`
    + c.parts.map(([n, v]) => `<div class="sc"><span>${n}</span><span>${t(v)}</span><div class="bar"><i style="width:${v / max * 100}%"></i></div></div>`).join('')
    + `<ul class="ins">${tips.map(x => `<li>${x}</li>`).join('')}</ul><p class="hint">Коэффициенттер: ICE v3 дерекқоры (бетон 0,112; цемент 0,912; газоблок 0,28 кгCO₂e/кг), «өндірістен қақпаға дейін» (A1–A3). Бағдарлы баға.</p>`;
}

// ---------- Ауа райы (Open-Meteo, кілтсіз) ----------
async function loadWeather() {
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=44.85&longitude=65.51&current=temperature_2m,precipitation,cloud_cover,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&wind_speed_unit=ms&timezone=auto&forecast_days=7';
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    weather = await r.json();
    const d = weather.daily, cur = weather.current;
    wxAuto = weatherKind(cur); applyWeather();
    const names = { clear: 'ашық', cloudy: 'бұлтты', rain: 'жаңбыр', snow: 'қар' };
    $('weather').innerHTML = (cur ? `<p class="now">Қазір: <b>${Math.round(cur.temperature_2m)} °C</b>, ${names[wxAuto]}, бұлттылық ${cur.cloud_cover} %</p>` : '') + '<div class="wx">' + d.time.map((t, i) => {
      const risk = d.temperature_2m_min[i] < 5 || d.precipitation_sum[i] > 2 || d.wind_speed_10m_max[i] > 15;
      const day = WD[new Date(t).getDay()];
      return `<div class="${risk ? 'risk' : ''}" title="Жауын-шашын ${d.precipitation_sum[i]} мм, жел ${d.wind_speed_10m_max[i]} м/с">${day}<b>${Math.round(d.temperature_2m_max[i])}°</b>${Math.round(d.temperature_2m_min[i])}°</div>`;
    }).join('') + '</div><p class="hint">Жиектеме — жұмысқа қауіпті күн (аяз, жауын-шашын, жел). Дереккөз: Open-Meteo.</p>';
    renderAgent();
  } catch {
    $('weather').textContent = 'Болжам қолжетімсіз (желі жоқ немесе сұрау бұғатталған). Қалған функциялар жұмыс істейді.';
  }
}

// ---------- Қимылдар ----------
let gestures = null;
const camState = $('camState');
$('btnCam').addEventListener('click', async () => {
  if (gestures?.running) { gestures.stop(); $('cam').classList.remove('on'); $('btnCam').textContent = 'Камераны қосу'; camState.textContent = 'Камера өшірулі'; return; }
  gestures = new GestureController($('video'), $('overlay'), onGesture, (msg, g) => {
    camState.textContent = msg;
    camState.classList.toggle('act', g === 'pinch' || g === 'fist' || g === 'two');
  });
  $('btnCam').disabled = true;
  try {
    await gestures.start();
    $('cam').classList.add('on');
    $('btnCam').textContent = 'Өшіру';
  } catch (err) {
    camState.textContent = 'Камера қолжетімсіз';
    toast('Камера қосылмады: ' + (err?.message || 'рұқсат жоқ') + '. Батырмалармен басқарыңыз.');
  } finally { $('btnCam').disabled = false; }
});

const TYPE_ORDER = ['house', 'complex', 'tower'];
function setType(t) { state.type = t; state.floors = TYPES[t].def; state.workers = TYPES[t].crew; state.wall = null; state.stage = 0; rebuild(); }
function togglePresent() {
  document.body.classList.toggle('present');
  toast(document.body.classList.contains('present') ? 'Презентация режимі' : 'Қалыпты режим');
}
function onGesture(type, v) {
  if (type === 'next') { if (scene.isAnimating()) toast('Кезең әлі салынуда…'); else next(); }
  if (type === 'prev') { prev(); toast('Кезең болдырылмады'); }
  if (type === 'auto') $('btnPlay').click();
  if (type === 'present') togglePresent();
  if (type === 'night') $('btnNight').click();
  if (type === 'type') {
    const t = TYPE_ORDER[(TYPE_ORDER.indexOf(state.type) + 1) % 3];
    setType(t); toast('Ғимарат түрі: ' + TYPES[t].name);
  }
  if (type === 'floors') {
    const T = TYPES[state.type], f = clamp(state.floors + v, T.floors[0], T.floors[1]);
    if (f !== state.floors) { state.floors = f; rebuild(); toast('Қабат саны: ' + f); }
  }
  if (type === 'rotate') scene.rotate(v);
  if (type === 'zoom') scene.zoom(v);
}

// ---------- Батырмалар ----------
$('btnNext').addEventListener('click', next);
$('btnPrev').addEventListener('click', prev);
$('btnReset').addEventListener('click', () => { stopPlay(); scene.anim = null; state.stage = -1; goStage(0, false); });
let play = null;
const stopPlay = () => { clearTimeout(play); play = null; $('btnPlay').textContent = 'Авто'; };
$('btnPlay').addEventListener('click', () => {
  if (play) return stopPlay();
  if (state.stage >= 10) goStage(0, false);
  $('btnPlay').textContent = 'Тоқтату';
  play = -1;
  if (!scene.isAnimating()) next();
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input,textarea')) return;
  if (e.key === 'ArrowRight') next();
  if (e.key === 'ArrowLeft') prev();
  if (e.key === 'Escape' && document.body.classList.contains('present')) togglePresent();
  if (e.key === 'p' || e.key === 'з') togglePresent();
  if (e.key === 'n' || e.key === 'т') { todMode = todNow() === 'night' ? 'day' : 'night'; applyTod(); }
});

$('btnPresent').addEventListener('click', togglePresent);
function shareData() { return btoa(unescape(encodeURIComponent(JSON.stringify({ type: state.type, state: { W: state.W, L: state.L, floors: state.floors, stage: state.stage, lot: state.lot, workers: state.workers, wall: state.wall }, prices })))); }
$('btnShare').addEventListener('click', async () => {
  const data = shareData();
  const url = location.href.split('#')[0] + '#p=' + data;
  try { await navigator.clipboard.writeText(url); toast('Жобаның сілтемесі көшірілді'); }
  catch { history.replaceState(null, '', '#p=' + data); toast('Мекенжайды браузер жолынан көшіріңіз'); }
});
$('btnShot').addEventListener('click', () => {
  try {
    const a = document.createElement('a');
    a.href = scene.snapshot(); a.download = `buildxai-${state.type}-etap${state.stage}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Сурет сақталды');
  } catch { toast('Браузер суретті сақтауға рұқсат бермеді'); }
});

// ---------- Материалдарды таңдау терезесі: нарықтық баға + жалпы бюджетке әсері ----------
const curPick = (cat) => {
  if (cat.id === 'wall') return state.wall || TYPES[state.type].wall;
  const v = prices[cat.key]; return (cat.items.find(i => i.set.prices[cat.key] === v) || {}).id;
};
function renderPick() {
  if ($('matPick').hidden) return;
  const base = estimate(state, prices).total;
  $('mpBody').innerHTML = CATALOG.map(cat => `<div class="mpCat"><small>${cat.title}</small><div class="mpRow">${cat.items.map(it => {
    const st = { ...state, ...(it.set.wall ? { wall: it.set.wall } : {}) }, pr = { ...prices, ...it.set.prices };
    const d = estimate(st, pr).total - base, on = curPick(cat) === it.id;
    return `<button class="mpItem ${on ? 'on' : ''}" data-c="${cat.id}" data-i="${it.id}"><i style="background:${it.color}"></i><b>${it.name}</b><span>${it.note}</span><em>≈ ${num(it.price)} ₸ / ${it.unit}</em><u class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${on ? 'таңдалды' : (d > 0 ? '+' : '−') + fmtM(Math.abs(d))}</u></button>`;
  }).join('')}</div></div>`).join('');
  $('mpSrc').innerHTML = 'Бағалар — 2026 жылғы хабарландырулардан бағдар: ' + MAT_SOURCES.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' · ');
}
$('mpBody').addEventListener('click', (e) => {
  const b = e.target.closest('.mpItem'); if (!b) return;
  const it = CATALOG.find(c => c.id === b.dataset.c).items.find(i => i.id === b.dataset.i);
  if (it.set.wall) state.wall = it.set.wall;
  Object.assign(prices, it.set.prices);
  rebuild(); renderPick(); sound.tick?.();
  toast(`${it.name}: ≈ ${num(it.price)} ₸ / ${it.unit}`);
});
$('btnMats').addEventListener('click', () => { $('matPick').hidden = !$('matPick').hidden; $('btnMats').classList.toggle('on', !$('matPick').hidden); renderPick(); });
$('mpClose').addEventListener('click', () => { $('matPick').hidden = true; $('btnMats').classList.remove('on'); });

// ---------- QR-код: жазылар алқасы жобаны өз телефонында ашады ----------
$('btnQr').addEventListener('click', () => {
  const url = location.href.split('#')[0] + '#p=' + shareData();
  try {
    const q = window.qrcode(0, 'L'); q.addData(url); q.make();
    $('qrImg').innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  } catch (err) { $('qrImg').textContent = 'QR жасалмады: ' + err.message; }
  $('qrNote').textContent = location.protocol.startsWith('http') && !/localhost|127\.0\.0\.1/.test(location.host)
    ? url.split('#')[0] : 'Ескерту: QR телефонда ашылуы үшін қосымшаны интернеттегі сайттан (GitHub Pages) ашыңыз.';
  $('qrModal').hidden = false; sound.tick?.();
});
$('qrClose').addEventListener('click', () => { $('qrModal').hidden = true; });
$('qrModal').addEventListener('click', (e) => { if (e.target.id === 'qrModal') $('qrModal').hidden = true; });

// ---------- Құрылыс бейнесі: 10 кезеңді жазып, .webm жүктеу ----------
let rec = null;
function stopRec(save = true) {
  if (!rec) return;
  const r = rec; rec = null;
  r.save = save; try { r.mr.stop(); } catch { /* */ }
  scene.controls.autoRotate = r.orbit; $('btnOrbit').classList.toggle('on', r.orbit);
  $('btnVideo').textContent = '🎬 Бейне'; $('btnVideo').classList.remove('rec');
}
$('btnVideo').addEventListener('click', () => {
  if (rec) { stopRec(true); stopPlay(); return; }
  const cv = scene.renderer.domElement;
  if (!cv.captureStream || !window.MediaRecorder) return toast('Бұл браузер бейне жазуды қолдамайды (Chrome-ды пайдаланыңыз)');
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  const chunks = [], mr = new MediaRecorder(cv.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : undefined);
  const r = { mr, orbit: scene.controls.autoRotate, save: true };
  mr.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
  mr.onstop = () => {
    if (!r.save || !chunks.length) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
    a.download = `buildxai-${state.type}-${state.floors}qabat.webm`; document.body.appendChild(a); a.click(); a.remove();
    toast('Бейне сақталды — тапсырыс берушіге жіберуге болады 🎬');
  };
  stopPlay();
  if (scene.mode === 'city') scene.goSite(false);
  state.stage = -1; goStage(0, false); scene.applyView(scene.siteView());
  scene.controls.autoRotate = true; scene.controls.autoRotateSpeed = 0.9;
  rec = r; mr.start(500);
  $('btnVideo').textContent = '⏺ Тоқтату'; $('btnVideo').classList.add('rec');
  toast('Бейне жазылуда: 10 кезең ≈ 1 минут…');
  setTimeout(() => $('btnPlay').click(), 700);
});

let toastT;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- Тәулік уақыты: Қызылорданың нақты күн шығуы/батуы бойынша ----------
let todMode = 'auto';
function kzoClock() {           // Қызылорда уақыты (UTC+5)
  const d = new Date(), h = (d.getUTCHours() + 5 + d.getUTCMinutes() / 60) % 24;
  const doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const lat = 44.85 * Math.PI / 180, dec = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI / 365 * (doy + 10));
  const H = Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(dec)))) * 180 / Math.PI / 15;  // жарты күн ұзақтығы, сағ
  const noon = 12 + (75 - 65.51) / 15;                                                                   // күн тал түсі ≈ 12:38
  return { h, rise: noon - H, set: noon + H };
}
function todNow() { return scene.tod || 'day'; }
const hm = (x) => { x = ((x % 24) + 24) % 24; const H = Math.floor(x), M = Math.round((x - H) * 60); return `${String(M === 60 ? H + 1 : H).padStart(2, '0')}:${String(M % 60).padStart(2, '0')}`; };
function applyTod() {
  const { h, rise, set } = kzoClock(), names = { day: 'күндіз', evening: 'кеш', night: 'түн' };
  const hour = todMode === 'auto' ? h : todMode === 'day' ? 13 : todMode === 'evening' ? set - 0.15 : todMode === 'night' ? 22.5 : +$('hour').value;
  scene.setHour(hour);
  const t = scene.tod;
  $('hour').value = hour; $('hourV').textContent = hm(hour);
  $('sunIcon').textContent = t === 'night' ? '🌙' : t === 'evening' ? '🌇' : '☀️';
  $('btnNight').textContent = t === 'night' ? '☀️' : '🌙';
  document.querySelectorAll('#todSeg button').forEach(b => b.classList.toggle('on', b.dataset.d === todMode));
  $('todHint').textContent = (todMode === 'auto' ? `Авто: Қызылордада қазір ${hm(h)} → ${names[t]}. ` : `Уақыт ${hm(hour)} → ${names[t]}. `)
    + `Күн шығуы ≈ ${hm(rise)}, батуы ≈ ${hm(set)}. Сахнадағы жүгірткімен күнді жылжытыңыз.`;
  renderAgent();
}
document.querySelectorAll('#todSeg button').forEach(b => b.addEventListener('click', () => { todMode = b.dataset.d; applyTod(); }));
$('btnNight').addEventListener('click', () => { todMode = todNow() === 'night' ? 'day' : 'night'; applyTod(); toast(todMode === 'night' ? 'Түн: шамдар мен терезелер жанды' : 'Күндіз'); });
let hourRaf = 0;
$('hour').addEventListener('input', () => {
  todMode = 'manual'; $('hourV').textContent = hm(+$('hour').value);
  cancelAnimationFrame(hourRaf); hourRaf = requestAnimationFrame(() => { scene.setHour(+$('hour').value); const t = scene.tod; $('sunIcon').textContent = t === 'night' ? '🌙' : t === 'evening' ? '🌇' : '☀️'; document.querySelectorAll('#todSeg button').forEach(b => b.classList.remove('on')); });
});
$('hour').addEventListener('change', applyTod);
setInterval(() => { if (todMode === 'auto') applyTod(); }, 60000);

// ---------- Камераның баяу айналуы ----------
$('btnOrbit').addEventListener('click', () => {
  const on = !scene.controls.autoRotate;
  scene.controls.autoRotate = on; scene.controls.autoRotateSpeed = 0.7;
  $('btnOrbit').classList.toggle('on', on);
  toast(on ? 'Айналу қосулы' : 'Айналу өшірулі');
});

// ---------- Сметаны CSV файлына экспорттау (Excel ашады) ----------
$('btnCsv').addEventListener('click', () => {
  const e = estimate(state, prices), sch = schedule(state), k = 1 + prices.inflation / 100;
  const pm = model.predict(state.type, state.floors, e.area) * k, m = e.mats;
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`, R = (...c) => c.map(q).join(';');
  const rows = [
    R('BuildxAi — смета (бағдарлы)', (() => { const d = new Date(); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; })()),
    R('Ғимарат түрі', TYPES[state.type].name), R('Учаске, м', `${state.W} x ${state.L}`), R('Қабат саны', state.floors), R('Ғимарат ауданы, м²', Math.round(e.area)), R('Бригада, адам', state.workers),
    '',
    R('Кезең', 'Жұмыс, күн', 'Қату, күн', 'Құны, ₸'),
    ...STAGES.map((s, i) => R(`${i + 1}. ${s.name}`, sch[i].work, sch[i].wait || 0, Math.round(e.stageCost[i]))),
    '',
    R('Материал', 'Саны', 'Бірлік', 'Бағасы, ₸', 'Сомасы, ₸'),
    R('Бетон', Math.round(m.concrete), 'м³', prices.concrete, Math.round(m.concrete * prices.concrete * k)),
    R('Арматура', m.rebar.toFixed(1), 'т', prices.rebar, Math.round(m.rebar * prices.rebar * k)),
    R('Цемент', Math.round(m.cement), 'қап', prices.cement, Math.round(m.cement * prices.cement * k)),
    m.bricks ? R('Кірпіш', Math.round(m.bricks), 'дана', prices.brick, Math.round(m.bricks * prices.brick * k)) : m.cinders ? R('Шлакоблок', Math.round(m.cinders), 'дана', prices.cinder, Math.round(m.cinders * prices.cinder * k)) : R('Газоблок', Math.round(m.blocks), 'дана', prices.block, Math.round(m.blocks * prices.block * k)),
    R('Терезелер', Math.round(m.windows), 'дана', prices.window, Math.round(m.windows * prices.window * k)),
    '',
    R('Материалдар бойынша барлығы, ₸', Math.round(e.total)), R('Ұқсас жобалар моделінің болжамы, ₸', Math.round(pm * e.area)),
    R('Мерзімі, күн', Math.round((sch[9].to - sch[0].from) / 864e5)),
    R('Ескерту', 'Бағалар мен модель оқу мақсатында; нақты жобаға нақты бағалармен қайта есептеу керек.'),
  ];
  try {
    const blob = new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `buildxai-smeta-${state.type}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Смета CSV файлы ретінде жүктелді');
  } catch { toast('Браузер файлды сақтауға рұқсат бермеді'); }
});

// ---------- Дыбыс және заставка ----------
const sndBtn = () => { $('btnSound').textContent = sound.enabled ? '🔊' : '🔇'; };
sndBtn();
$('btnSound').addEventListener('click', () => { sound.start(); sound.toggle(); sndBtn(); });
scene.onLotClick && (() => { const f = scene.onLotClick; scene.onLotClick = (l) => { sound.start(); sound.msg(sound.t, 0.4); f(l); }; })();
function closeIntro() { $('intro').classList.add('hide'); setTimeout(() => $('intro').remove(), 800); }
$('introStart').addEventListener('click', () => {
  sound.start(); sound.intro();
  $('intro').classList.add('play');
  setTimeout(closeIntro, 4700);
});
$('introSkip').addEventListener('click', () => { sound.start(); closeIntro(); });

// ---------- Іске қосу ----------
const startStage = state.stage; state.stage = 0;
rebuild('none');
scene.showCity(false);
applyWeather();
applyTod();
setTimeout(loadReal, 300);
if (startStage) { scene.goSite(false); state.stage = startStage; scene.setStage(startStage, false); renderStage(); renderAgent(); }
loadWeather();
window.stroyplan = { scene, state: () => state, buildReal, toMapData };
