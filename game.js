/* Bhaago Bike! — an Indian highway bike-brawl racer.
   Pseudo-3D road renderer + all art drawn procedurally on canvas (no image assets). */
'use strict';
(() => {
// ===================================================================== helpers
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const easeIn = (a, b, p) => a + (b - a) * p * p;
const easeInOut = (a, b, p) => a + (b - a) * ((-Math.cos(p * Math.PI) / 2) + 0.5);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fmt = n => '₹' + Math.round(n).toLocaleString('en-IN');
const $ = id => document.getElementById(id);

// ===================================================================== constants
const SEG = 200;                // segment length (world units)
const ROAD_W = 2000;            // half road width
const CAM_H = 1200;             // camera height
const CAM_D = 1 / Math.tan((100 / 2) * Math.PI / 180);
const DRAW = 180;               // segments drawn
const PLAYER_Z = CAM_H * CAM_D; // player distance in front of camera
const KMH = 100;                // world units / second per km/h
const HORIZON = 0.4;            // where the road vanishes (fraction of height)
const PW = 0.13;                // bike width (normalised to half road)
const LANES = [-0.66, 0, 0.66];
const CENTRIFUGAL = 0.2;

const BIKES = [
  { id: 'scooter', name: 'Chhotu Scooter', price: 0, top: 100, accel: 0.6, handling: 1.15, hp: 80, kick: 18, color: '#ff5fa2', desc: 'Cute, light, everyone underestimates it.' },
  { id: 'commuter', name: 'Commuter 125', price: 6000, top: 114, accel: 0.66, handling: 1.0, hp: 100, kick: 22, color: '#2f7cf6', desc: 'Office bike. 70 kmpl, zero fear.' },
  { id: 'thumper', name: 'Thumper 350', price: 18000, top: 126, accel: 0.62, handling: 0.88, hp: 150, kick: 32, color: '#2b2b2b', desc: 'Dug-dug-dug. Heavy bike, heavier kicks.' },
  { id: 'racer', name: 'Racer 220', price: 35000, top: 145, accel: 0.85, handling: 1.08, hp: 95, kick: 24, color: '#e63946', desc: 'For speed junkies. Challans love you.' },
];

// Each route is a place (land + kinds of roadside); the time of day and weather are rolled fresh every race.
const ROUTES = [
  { name: 'Dhaba Dash', length: 4600, traffic: 1.0, curves: 1.0, hills: 0.6, cows: 6, breakers: 3, land: 'dry', zones: { village: 4, open: 3.5, town: 2.5 }, peds: 0.7, rain: 0.15, km: 18 },
  { name: 'Ghat Section', length: 5000, traffic: 0.9, curves: 1.5, hills: 1.6, cows: 4, breakers: 2, land: 'ghat', zones: { ghat: 7, village: 3 }, peds: 0.4, rain: 0.45, km: 22 },
  { name: 'City Bypass', length: 5000, traffic: 1.7, curves: 0.8, hills: 0.4, cows: 12, breakers: 5, land: 'city', zones: { city: 6, town: 4 }, peds: 1.4, rain: 0.2, km: 20 },
  { name: 'Mandi Road', length: 5600, traffic: 1.3, curves: 1.2, hills: 1.0, cows: 5, breakers: 3, land: 'plain', zones: { open: 4, town: 3.5, village: 2.5 }, peds: 0.8, rain: 0.2, km: 26 },
];
const LANDS = {
  dry:   { grass: ['#bfa75e', '#b59d56'], hills: ['#b08a5e', '#8f6c47'], trees: 'palm' },
  ghat:  { grass: ['#4f8f3a', '#478638'], hills: ['#3d6e4c', '#2b5438'], trees: 'tree' },
  city:  { grass: ['#8dbf4f', '#84b548'], hills: ['#8f9c90', '#76857a'], trees: 'mix', skyline: true },
  plain: { grass: ['#93bd55', '#8ab34e'], hills: ['#7f9f70', '#5f8052'], trees: 'tree' },
};
// ground beside the road, per zone (null = the land's own grass)
const ZONE_GROUND = { city: ['#a8a090', '#a29a8a'], town: ['#b5a27f', '#ae9b78'], village: ['#9cbf4a', '#c8b04a'], open: null, ghat: null };
// sky = how it should finally look; mul = the light everything else is multiplied by
const TIMES = {
  morning:   { sky: ['#6fa8dc', '#b5d3ea', '#ffe1b5'], sun: '#fff4d0', sunY: 0.8, mul: '#fff0de', cloud: '#ffffff' },
  afternoon: { sky: ['#3f9dff', '#86c8ff', '#d4ecff'], sun: '#fffbe0', sunY: 0.25, mul: '#ffffff', cloud: '#ffffff' },
  evening:   { sky: ['#ff6a3d', '#ffa552', '#ffd98a'], sun: '#fff1b8', sunY: 0.86, mul: '#ffd6b0', cloud: '#ffb48a' },
  night:     { sky: ['#070b24', '#141c48', '#27306a'], sun: '#f4f1d0', sunY: 0.35, mul: '#6f7bb8', cloud: '#2a3358', night: true },
};
const WEATHER = {
  clear:  { clouds: 3 },
  cloudy: { clouds: 9, sky: '#8d98a4', skyAmt: 0.55, mul: '#d9dde3', cloud: '#a7b0ba', noSun: true },
  rain:   { clouds: 13, sky: '#5f6d7a', skyAmt: 0.72, mul: '#b0b9c4', cloud: '#6e7984', noSun: true, rain: true, fogD: 3 },
  fog:    { clouds: 0, sky: '#d8dbdb', skyAmt: 0.78, mul: '#ecedee', fogD: 11, dimSun: true },
};
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbHex = a => '#' + a.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const mixC = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); };
const mulC = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v * y[i] / 255)); };
const unmulC = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v * 255 / Math.max(1, y[i]))); };
let forceSky = null;   // debug: ?sky=night-rain
{ const m = location.search.match(/[?&]sky=(\w+)-(\w+)/); if (m) forceSky = { time: m[1], weather: m[2] }; }
function rollSky(rt) {
  if (forceSky && TIMES[forceSky.time] && WEATHER[forceSky.weather]) return Object.assign({}, forceSky);
  const time = pick(['morning', 'afternoon', 'evening', 'night']);
  const r = Math.random(), wet = rt.rain;
  let weather = r < wet ? 'rain' : r < wet + 0.22 ? 'cloudy' : r < wet + 0.36 ? 'fog' : 'clear';
  if (weather === 'fog' && time === 'afternoon') weather = 'cloudy';   // fog burns off by noon
  return { time, weather };
}
function makeTheme(rt, sky) {
  const tm = TIMES[sky.time], wx = WEATHER[sky.weather], land = LANDS[rt.land], night = !!tm.night;
  const mul = wx.mul ? mulC(tm.mul, wx.mul) : tm.mul;
  const grey = wx.sky ? (night ? mixC(wx.sky, '#141a30', 0.78) : wx.sky) : null;
  const skyF = tm.sky.map(col => grey ? mixC(col, grey, wx.skyAmt) : col);           // final look
  const wet = !!wx.rain;
  const road = wet ? ['#4a4d53', '#474a50'] : ['#5d5c61', '#59585d'];
  return {
    time: sky.time, weather: sky.weather, land: rt.land, night, mul: mul === '#ffffff' ? null : mul,
    sky: skyF.map(col => unmulC(col, mul)), fog: unmulC(skyF[2], mul), fogD: (wx.fogD || 0) + (night ? 4 : 3),
    sun: wx.noSun ? null : unmulC(tm.sun, mul), sunY: tm.sunY, moon: night, dimSun: !!wx.dimSun, stars: night && sky.weather === 'clear',
    clouds: Array.from({ length: wx.clouds }, () => ({ x: Math.random(), y: rand(0.04, 0.3), s: rand(0.6, 1.5) })),
    cloud: unmulC(wx.cloud ? (night ? mixC(wx.cloud, '#1c2240', 0.7) : wx.cloud) : tm.cloud, mul),
    hills: land.hills, grass: land.grass, trees: land.trees, skyline: !!land.skyline,
    road, wet, rain: wet, lights: night || (wet && sky.time === 'evening'),
    lane: '#e9e9e2', laneF: mixC('#e9e9e2', road[0], 0.55),
    patch: wet ? ['#3c3f45', '#6b7684'] : ['#4a494f', '#6e6c70'], dirt: ['#a8875a', '#a18256'], kites: !night && !wet && sky.weather !== 'fog' && rt.land !== 'ghat',
  };
}
const RIDER_NAMES = ['Pappu', 'Bunty', 'Chintu', 'Golu', 'Rocky Bhai', 'Munna', 'Tinku'];
const ROUTE_MUSIC = [{ bpm: 104, key: 0 }, { bpm: 96, key: -2 }, { bpm: 112, key: 2 }, { bpm: 100, key: -5 }];
const PHRASES = ['HORN OK PLEASE', 'USE DIPPER AT NIGHT', 'BURI NAZAR WALE TERA MUH KALA', 'DEKHO MAGAR PYAR SE', 'MERA BHARAT MAHAN', 'JAI MATA DI', 'MAA KA AASHIRWAD'];
const BILLBOARDS = [
  { lines: ['SPEED THRILLS,', 'CHALLAN KILLS'], bg: '#d62828', fg: '#fff' },
  { lines: ['GHAR PE KOI', 'WAIT KAR RAHA HAI'], bg: '#1d3557', fg: '#ffd60a' },
  { lines: ['HELMET PEHNO,', 'SMART BANO'], bg: '#2a9d8f', fg: '#fff' },
  { lines: ['SHARMA SWEETS', '2 KM AHEAD ➜'], bg: '#ffb703', fg: '#6a040f' },
  { lines: ['BEST CUTTING CHAI', 'ON THE HIGHWAY'], bg: '#7f4f24', fg: '#fff3b0' },
  { lines: ['LOAN IN 5 MIN!!', 'CALL NOW'], bg: '#ffffff', fg: '#d00000' },
  { lines: ['HONK LESS,', 'LIVE MORE'], bg: '#3a86ff', fg: '#fff' },
  { lines: ['FRESH GANNA JUICE', '₹20 ONLY'], bg: '#80b918', fg: '#1b4332' },
];
const DHABAS = ['APNA DHABA', 'BHAI-BHAI DHABA', 'PUNJABI TADKA', 'SHER DHABA', 'HIGHWAY HUT'];
const PRIZES = [5000, 3000, 2000, 1000, 500, 300, 200, 100];

const TT = { // traffic types: width (normalised), length (units), speed range km/h, spawn weight
  auto:   { w: 0.27, len: 300, spd: [30, 48], weight: 30 },
  car:    { w: 0.34, len: 420, spd: [55, 75], weight: 22 },
  truck:  { w: 0.46, len: 800, spd: [36, 52], weight: 18 },
  bus:    { w: 0.48, len: 900, spd: [44, 60], weight: 10 },
  family: { w: 0.15, len: 180, spd: [26, 40], weight: 14 },
};
const SW = { shop: 1500, garbage: 520, cart: 640, crowd: 440, pole: 220, hut: 1300, hay: 700, rock: 900, wall: 1700, palm: 900, tree: 1100, milestone: 260, billboard: 1800, dhaba: 2000, chai: 800, temple: 1300, house: 1600, lamp: 260, limit: 420, camera: 420, checkpost: 1300, bsign: 420, gate: 4400 };

// ===================================================================== save data
const SAVE_KEY = 'hh_save_v1';
const I18N = window.HH_I18N;
function defaultLang() {
  // phones in a regional language get that language; everyone else hears desi Hindi
  const l = (navigator.language || '').toLowerCase().slice(0, 2);
  return ['te', 'ta', 'kn', 'ml', 'gu'].includes(l) ? l : 'hi';
}
let save = { money: 0, owned: ['scooter'], bike: 'scooter', level: 0, races: 0, lang: defaultLang(), sfx: true, music: true, voice: 'real', gaali: false };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s === 'object') save = Object.assign(save, s); } catch (e) { }
if (typeof save.sound === 'boolean') { save.sfx = save.music = save.sound; delete save.sound; }   // v1.0 save
if (!I18N.V[save.lang]) save.lang = 'hi';          // e.g. "hing" (Hinglish) from v1.3 is now part of Hindi
save.voice = save.voice === 'off' ? 'off' : 'real';   // the Cartoon option is gone (cartoon voices are still the fallback)
save.sfx = true;                                   // sound effects are always on
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }

// ===================================================================== text & dialogue
// Menus and HUD are always English. save.lang only picks the language characters SPEAK.
function fill(s, p) { return p ? s.replace(/\{(\w+)\}/g, (_, k) => (p[k] !== undefined ? p[k] : '')) : s; }
function t(key, p) { const s = I18N.S.en[key]; return s === undefined ? key : fill(s, p); }
const ordinal = n => I18N.ORD.en(n);
const langInfo = () => I18N.LANGS.find(l => l.id === save.lang) || I18N.LANGS[0];
// Which phone voice speaks this language, and which text set it reads. null = no real voice (cartoon).
function voiceRoute() {
  for (const opt of langInfo().voice) for (const tag of opt.tags) if (Voice.hasReal(tag)) return { tag, text: opt.text, fallback: !!opt.fallback };
  return null;
}
const realVoices = () => save.voice === 'real' && !!voiceRoute();
/* Pick a line. pool = I18N.V (dialogue) or I18N.P (taunts). With Desi Gaali Mode on, the spicy *G
   version is used most of the time when there is one. Returns the text to show and speak, the
   phone-voice tag to use when there's no recording, and the text of the recorded clip (the
   S version when there is one: the same line without changing numbers in it). */
function pickLine(pool, key, p) {
  const set = pool[save.lang] || pool.en;
  if (save.gaali && set[key + 'G'] && Math.random() < 0.85) key += 'G';
  const v = set[key]; if (v === undefined) return null;
  const i = Array.isArray(v) ? (p && p._i !== undefined ? p._i : (Math.random() * v.length) | 0) : -1;
  const at = s => { const x = i < 0 ? s : s[Math.min(i, s.length - 1)]; return fill(x, p); };
  const route = save.voice === 'real' ? voiceRoute() : null;
  const pv = set[key + 'S'] !== undefined ? set[key + 'S'] : v;
  return { show: at(v), spoken: at(v), tag: route ? route.tag : langInfo().voice[0].tags[0], packText: at(pv) };
}

/* ---- voice pack (recorded with Gemini TTS by tools/make_voices.py into www/voices) ----
   Each line is recorded once per voice group; riders in a group share recordings but play them
   at slightly different speeds so they don't sound identical. Voice set = dialogue language. */
const VOICE_SET = new Proxy({}, { get: (_, k) => k });
const CAST = { announcer: 'announcer', cop: 'cop', player: 'player', auto: 'auto', ped: 'passerby',
  Pappu: 'rivalA', Bunty: 'rivalA', Tinku: 'rivalA', Chintu: 'rivalB', Golu: 'rivalB', Munna: 'rivalB', 'Rocky Bhai': 'rivalC' };
const CAST_RATE = { Pappu: 1.04, Bunty: 0.96, Tinku: 1.09, Chintu: 1.12, Golu: 0.93, Munna: 1.0, 'Rocky Bhai': 1.12 };
const GROUP_KEYS = {
  announcer: ['count', 'go', 'hello', 'challanS', 'ko', 'lead', 'final', 'first', 'podium', 'lose', 'wrecked', 'live'],
  cop: ['copShout', 'copShoutG', 'pullOver', 'pullOverG', 'copHit', 'copHitG', 'copKO', 'copLeave', 'copLeaveG', 'policeChallanS'],
  player: ['reply', 'replyG', 'gaveUp', 'gaveUpG', 'copChase', 'copChaseG', 'pothole', 'potholeG', 'breaker', 'breakerG', 'chai', 'camera', 'cameraG',
    'crash', 'crashG', 'cowHorn', 'cowHornG', 'idle', 'idleG', 'traffic', 'trafficG', 'speed', 'rain', 'fog', 'night', 'sun', 'behind', 'behindG', 'lowHp', 'lowHpG'],
  auto: ['auto', 'autoG'],
  passerby: ['ped', 'pedG'],
};
const RIVAL_KEYS = ['start', 'startG', 'passMe', 'passMeG', 'passed', 'passedG', 'koMe', 'koMeG', 'near', 'nearG'];
const clipId = (set, group, text) => Voice.hashId(set + '|' + group + '|' + Voice.clean(text));
function packClip(who, text) {
  if (!text || !CAST[who]) return null;
  const id = clipId(VOICE_SET[save.lang], CAST[who], text);
  return Voice.hasPreset(id) ? { id, rate: CAST_RATE[who] || 1 } : null;
}
const hasPack = () => Voice.packSize(VOICE_SET[save.lang]) > 0;
// Every line the voice pack needs: [{ id, set, group, text }]. Used by tools/make_voices.py.
function voiceManifest() {
  const out = [], seen = new Set();
  const add = (set, group, text) => { const id = clipId(set, group, text); if (!seen.has(id) && !/\{/.test(text)) { seen.add(id); out.push({ id, set, group, text: Voice.clean(text) }); } };
  for (const set of I18N.LANGS.map(l => l.id)) {
    const V = I18N.V[set], P = I18N.P[set];
    for (const group in GROUP_KEYS) for (const k of GROUP_KEYS[group]) for (const x of [].concat(V[k] || [])) add(set, group, x);
    for (const group of ['rivalA', 'rivalB', 'rivalC']) {
      for (const k of RIVAL_KEYS) for (const x of [].concat(V[k] || [])) add(set, group, x);
      for (const k in P) for (const x of P[k]) add(set, group, x);
    }
  }
  return out;
}
const taunt = kind => pickLine(I18N.P, kind);
const SPEAKER = { announcer: null, player: 'you', cop: 'havaldar', auto: 'autoDriver', ped: 'passerby' };
let chatT = 0;   // cooldown for optional chatter (overtakes, potholes…)
let lastTalk = 0, idleT = 0, wxSaid = false;   // self-talk: fills the quiet stretches
/* Someone says something: voiced, plus a subtitle (or a speech bubble over a visible rider).
   ent = the rider / cop entity talking, if any. */
function talk(who, ln, prio = 1, ent = null) {
  if (!ln) return false;
  const voiced = Voice.say(ln.spoken, who, ln.tag, prio, packClip(who, ln.packText));
  if (voiced) lastTalk = performance.now();
  if (!voiced && prio < 2 && save.voice !== 'off') return false;      // someone else is talking: drop it
  // keep the words on screen while they're spoken (plus a moment to finish reading)
  const sec = clamp((voiced ? Voice.lastDur : 0.4 + [...ln.show].length * 0.06) + 0.7, 1.4, 4.2);
  const pz = position + PLAYER_Z;
  if (ent && ent.z - pz > 150 && ent.z - pz < 9000 && ent.down <= 0) { ent.talk = ln.show; ent.talkT = sec; }
  else if (who !== 'announcer') subtitle(SPEAKER[who] !== undefined ? t(SPEAKER[who]) : who, ln.show, sec);
  return true;
}
function say(key, who, prio = 1, p, ent) { return talk(who, pickLine(I18N.V, key, p), prio, ent); }
function riderTalk(r, kind) { talk(r.name, taunt(kind), 1, r); }
/* A line that answers or follows another one: it waits until whoever is talking has finished,
   plus a short natural pause, instead of cutting them off. If that takes longer than maxWait ms
   the moment has passed and the line is dropped. o = { delay, maxWait, gap, chance, ent, p }. */
let pendingTalk = 0;
function sayNext(key, who, o = {}) {
  if (o.chance !== undefined && Math.random() > o.chance) return;
  const id = raceId, gap = o.gap !== undefined ? o.gap : 260;
  let waited = 0; pendingTalk++;
  const done = () => { pendingTalk = Math.max(0, pendingTalk - 1); };
  const tick = () => {
    if (raceId !== id || !(state === 'race' || state === 'countdown' || state === 'paused')) return done();
    if (state === 'paused') return void setTimeout(tick, 150);          // hold it through a pause
    if (save.voice !== 'off' && performance.now() < Voice.busyUntil + gap) {
      waited += 80; if (waited > (o.maxWait || 2500)) return done();
      return void setTimeout(tick, 80);
    }
    done(); say(key, who, 2, o.p, typeof o.ent === 'function' ? o.ent() : o.ent);
  };
  setTimeout(tick, o.delay || 0);
}
// Optional banter: rate-limited so the road doesn't turn into a talk show.
function chatter(key, who, chance, ent) {
  if (chatT > 0 || Math.random() > chance) return false;
  if (say(key, who, 1, null, ent)) { chatT = rand(3.5, 6); return true; }
  return false;
}
function subtitle(name, text, sec = 2.4) {
  const el = $('sub'); el.innerHTML = ''; const b = document.createElement('b'); b.textContent = name + ': ';
  el.append(b, document.createTextNode(text)); el.classList.add('show');
  clearTimeout(subtitle._h); subtitle._h = setTimeout(() => el.classList.remove('show'), sec * 1000);
}
function grunt(kind, who) { if (save.voice === 'real' && !hasPack() && !voiceRoute()) Voice.grunt(kind, who); }
// Render the common lines in the background so they're ready (with effects) when needed.
function prewarmVoices() {
  if (save.voice === 'real' && hasPack()) {          // decode the countdown now so it's instant
    const V = I18N.V[VOICE_SET[save.lang]];
    Voice.preload([].concat(V.count, V.go).map(x => clipId(VOICE_SET[save.lang], 'announcer', x)));
    return;
  }
  const route = save.voice === 'real' ? voiceRoute() : null; if (!route) return;
  const V = I18N.V[route.text], items = [];
  const add = (keys, who) => { for (const k of keys) for (const s of [].concat(V[k] || [])) if (!/\{/.test(s)) items.push({ text: s, who }); };
  add(['count', 'go'], 'announcer'); add(['copShout', 'pullOver'], 'cop');
  add(['ko', 'first', 'podium', 'lose', 'wrecked', 'hello'], 'announcer');
  add(['crash', 'pothole', 'breaker', 'chai', 'camera', 'copChase', 'gaveUp', 'cowHorn', 'reply'], 'player');
  add(['copHit', 'copKO', 'copLeave'], 'cop'); add(save.gaali ? ['autoG', 'auto'] : ['auto'], 'auto');
  Voice.prewarm(items, route.tag);
}

// ===================================================================== audio
const { Snd, Music, Voice } = window.HHAudio;
Snd.onThunder = () => { if (T.rain) lightT = 0.3; };
function applyAudio() { Snd.on.sfx = save.sfx; Snd.on.music = save.music; Snd.apply(); Voice.mode = save.voice; }
applyAudio();
// the phone's speech engine finished starting (or restarted after installing a voice)
Voice.onChange = () => { prewarmVoices(); if (!$('sSettings').classList.contains('hidden')) renderSettings(); };
function audioStart() { const was = !!Snd.ac; if (Snd.init()) { applyAudio(); syncMusic(); if (!was) { Voice.audioReady(); prewarmVoices(); } } }
// Run fn after ms, but only if we're still in the same race.
function later(ms, fn) {
  const id = raceId;
  const go = () => { if (raceId !== id) return; if (state === 'paused') return void setTimeout(go, 200); if (state === 'race' || state === 'countdown') fn(); };
  setTimeout(go, ms);
}
function syncMusic() {
  if (!Snd.ac) return;
  if (state === 'title' || state === 'garage' || state === 'settings') { Music.set({ mode: 'menu', bpm: 92, key: 0 }); Music.start(); }
  else if (state === 'race' || state === 'countdown') { Music.set(Object.assign({ mode: 'race' }, ROUTE_MUSIC[save.level % ROUTE_MUSIC.length])); Music.start(); }
  else Music.stop();
}

// ===================================================================== canvas
const cv = $('cv');
let c = cv.getContext('2d');   // painters draw on c; the sprite cache swaps it for an offscreen canvas
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const coarse = matchMedia('(pointer: coarse)').matches;
  $('rotate').classList.toggle('hidden', !(coarse && H > W));
}
window.addEventListener('resize', resize);
resize();
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (!isTouch) document.body.classList.add('desktop');

// ===================================================================== world state
let segments = [], finishSeg = 0, route = ROUTES[0], skyCond = { time: 'afternoon', weather: 'clear' }, T = makeTheme(route, skyCond);
let glows = [], curClip = 0, lightT = 0;
let hazards = [], pickups = [], traffic = [], riders = [], cop = null, cameras = [], checkposts = [];
let position = 0, speed = 0, playerX = 0, playerHp = 100, lean = 0, bgOffset = 0, clock = 0;
let state = 'title'; // title | countdown | race | paused | results
let countdown = 0, lastCount = -1, crash = 0, ghost = 0, pulled = 0, kickCd = 0, kickT = 0, kickSide = 1, hornCd = 0, shakeT = 0;
let finished = false, finishTimer = 0, wrecked = false, finalPos = 0, raceTime = 0, slipT = 0, flashT = 0;
let raceCash = 0, koBonus = 0, kos = 0, challans = [], tips = [], mooed = new Set(), honkBack = 0, lastResult = null;
let raceId = 0, startTalk = false, bubbles = [], preT = 0, preHold = 0, ledOnce = false, finalSaid = false;
let bike = BIKES[0];
const input = { left: false, right: false, brake: false };
const stars = Array.from({ length: 70 }, () => [Math.random(), Math.random() * 0.4, Math.random()]);
const kites = Array.from({ length: 4 }, (_, i) => ({ x: 0.15 + i * 0.22 + Math.random() * 0.08, y: 0.08 + Math.random() * 0.16, c: pick(['#e63946', '#ffd400', '#3a86ff', '#ff7b00', '#2a9d8f', '#c77dff']), p: Math.random() * 6 }));

const findSeg = z => segments[clamp(Math.floor(z / SEG), 0, segments.length - 1)];

// ===================================================================== track building
function buildTrack(rt, seed) {
  sprCache.clear();
  const R = rng(seed);
  segments = [];
  const lastY = () => segments.length ? segments[segments.length - 1].p2.world.y : 0;
  const addSeg = (curve, y) => {
    const n = segments.length;
    segments.push({ index: n, curve, sprites: [], ents: [], clip: 0, color: Math.floor(n / 3) % 2, finish: false,
      p1: { world: { y: lastY(), z: n * SEG }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEG }, camera: {}, screen: {} } });
  };
  const addRoad = (enter, hold, leave, curve, height) => {
    const sy = lastY(), ey = sy + height * SEG, total = enter + hold + leave;
    for (let i = 0; i < enter; i++) addSeg(easeIn(0, curve, i / enter), easeInOut(sy, ey, i / total));
    for (let i = 0; i < hold; i++) addSeg(curve, easeInOut(sy, ey, (enter + i) / total));
    for (let i = 0; i < leave; i++) addSeg(easeInOut(curve, 0, i / leave), easeInOut(sy, ey, (enter + hold + i) / total));
  };
  addRoad(10, 90, 10, 0, 0);
  while (segments.length < rt.length) {
    const r = R(), len = 20 + Math.floor(R() * 45);
    const hill = (R() - 0.5) * 2 * 40 * rt.hills;
    if (r < 0.3) addRoad(len, len, len, 0, hill);
    else {
      const curve = (R() < 0.5 ? -1 : 1) * Math.min(5, [1.5, 2.5, 3.5, 5][Math.floor(R() * 4)] * rt.curves);
      addRoad(len, Math.floor(len * (0.5 + R())), len, curve, hill * 0.6);
    }
  }
  finishSeg = segments.length;
  addRoad(20, DRAW + 260, 20, 0, -lastY() / SEG * 0.3);
  for (let i = finishSeg; i < finishSeg + 3; i++) segments[i].finish = true;

  // ----- what kind of place each stretch of road runs through
  const N = segments.length;
  const zk = Object.keys(rt.zones), zt = zk.reduce((t, k) => t + rt.zones[k], 0);
  const pickZone = () => { let r = R() * zt; for (const k of zk) { r -= rt.zones[k]; if (r <= 0) return k; } return zk[0]; };
  const ph = [R() * 9, R() * 9, R() * 9, R() * 9];
  const erode = (n, k) => clamp(0.03 + 0.035 * (Math.sin(n * 0.09 + ph[k]) + Math.sin(n * 0.23 + ph[k + 2])), 0, 0.09);
  for (let n = 0, z = zk[0], left = 120, fp = null, fpLeft = 0, mk = 1, mkLeft = 0, patch = null; n < N; n++) {
    if (--left <= 0) { z = pickZone(); left = 70 + Math.floor(R() * 150); fpLeft = mkLeft = 0; }
    if (--fpLeft <= 0) { fpLeft = 15 + Math.floor(R() * 40); fp = [0, 1].map(() => z === 'city' ? (R() < 0.6 ? 'good' : 'bad') : z === 'town' ? (R() < 0.45 ? 'bad' : R() < 0.5 ? 'good' : null) : null); }
    if (--mkLeft <= 0) { mkLeft = 20 + Math.floor(R() * 60); mk = z === 'open' || z === 'ghat' ? (R() < 0.35 ? 2 : 1) : z === 'city' ? (R() < 0.7 ? 1 : 0) : (R() < 0.25 ? 1 : 0); }
    if (patch && --patch.left <= 0) patch = null;
    if (!patch && R() < (z === 'open' ? 0.03 : 0.06)) { const w = 0.15 + R() * 0.45; patch = { a: -1 + R() * (2 - w), w, col: R() < 0.6 ? 0 : 1, left: 3 + Math.floor(R() * 10) }; }
    const sg = segments[n];
    sg.zone = z; sg.fp = (z === 'city' || z === 'town') ? fp : null; sg.mark = mk; sg.patch = patch;
    sg.sh = z === 'city' ? 1.34 : z === 'town' ? 1.16 + erode(n, 0) * 1.5 : z === 'ghat' ? 1.07 : 1.1 + erode(n, 1);
    sg.er = z === 'city' ? null : [erode(n, 0), erode(n, 1), erode(n + 1, 0), erode(n + 1, 1)].map(v => z === 'open' || z === 'ghat' ? v * 0.4 : v);
    sg.kerb = z === 'ghat' ? 'bw' : z === 'city' ? 'by' : null;
  }
  for (let n = 130; n < finishSeg - 40; n++) {         // zebra crossings in town: that's where people cross
    const zz = segments[n].zone;
    if ((zz === 'city' && R() < 0.012) || (zz === 'town' && R() < 0.005)) { segments[n].zebra = segments[n + 1].zebra = true; n += 60; }
  }

  // ----- scenery
  const place = (n, type, x, data) => { if (n >= 0 && n < N) segments[n].sprites.push({ type, x, data: data || {} }); };
  const treeData = () => {
    const kind = T.trees === 'mix' ? (R() < 0.4 ? 'palm' : 'tree') : (T.trees === 'palm' ? (R() < 0.6 ? 'palm' : 'tree') : 'tree');
    const greens = T.land === 'dry' ? ['#6b8f2a', '#82a536'] : T.land === 'ghat' ? ['#2e7d32', '#3f9142'] : ['#4c9a2a', '#5fb236'];
    return kind === 'palm' ? { type: 'palm', d: { f: R() < 0.5 ? -1 : 1, g: '#2f8a3a' } } : { type: 'tree', d: { g1: greens[0], g2: greens[1] } };
  };
  const side = () => R() < 0.5 ? -1 : 1;
  const crowd = () => ({ people: Array.from({ length: 1 + Math.floor(R() * 3) }, () => personLook(R)) });
  const wall = () => ({ ad: WALL_ADS[Math.floor(R() * WALL_ADS.length)], col: ['#f1e4c8', '#e8d5b0', '#f4f1ea'][Math.floor(R() * 3)] });
  place(6, 'gate', 0, { text: 'START · ' + rt.name.toUpperCase() });
  place(finishSeg, 'gate', 0, { text: 'FINISH 🏁', finish: true });
  for (let n = 12; n < N; n++) {
    const z = segments[n].zone, built = z === 'city' || z === 'town';
    if (n % 60 === 0 && n < finishSeg) {
      const km = Math.max(0, Math.round((finishSeg - n) / finishSeg * rt.km));
      place(n, 'milestone', -1.18, { t1: 'FINISH', t2: km + ' KM' });
      continue;
    }
    if (z === 'city' && n % 16 === 0) { const sd = n % 32 ? 1 : -1; place(n, 'lamp', sd * 1.1, { side: sd }); }
    else if (T.night && z !== 'city' && n % 24 === 0) { const sd = n % 48 ? 1 : -1; place(n, 'lamp', sd * 1.14, { side: sd }); }
    else if ((z === 'town' || z === 'village') && n % 14 === 7) place(n, 'pole', side() * 1.2, { tr: R() < 0.2, poster: R() < 0.3 ? ['#ff006e', '#ffd60a', '#3a86ff', '#06d6a0'][Math.floor(R() * 4)] : null });
    const treeP = { open: 0.6, village: 0.5, ghat: 0.9, town: 0.2, city: 0.1 }[z];
    if (n % 6 === 0 && R() < treeP) { const t = treeData(); place(n, t.type, side() * ((built ? 2.3 : 1.35) + R() * 2.4), t.d); }
    if (z === 'city' && n % 3 === 0 && R() < 0.85) { const sd = n % 6 ? 1 : -1; place(n, 'shop', sd * (1.4 + R() * 0.12), shopData(R)); }
    if (z === 'town' && n % 6 === 3 && R() < 0.7) place(n, 'shop', side() * (1.32 + R() * 0.2), shopData(R));
    if (z === 'town' && n % 9 === 4 && R() < 0.6) place(n, 'house', side() * (1.6 + R() * 0.6), houseData(R));
    if (built) {
      if (R() < 0.05) place(n, 'garbage', side() * 1.17, { bin: R() < 0.35, dog: R() < 0.3, f: side() });
      else if (R() < 0.035) place(n, 'cart', side() * 1.18, cartData(R));
      else if (R() < 0.06) place(n, 'crowd', side() * 1.18, crowd());
      else if (z === 'town' && R() < 0.012) place(n, 'wall', side() * 1.3, wall());
    }
    if (z === 'village') {
      if (n % 15 === 3 && R() < 0.55) place(n, 'hut', side() * (1.45 + R() * 1.2), { wall: ['#c98d5a', '#d9a066', '#e7c79c', '#b5835a'][Math.floor(R() * 4)], roof: ['#a8843c', '#8c6d32', '#b5552f'][Math.floor(R() * 3)] });
      else if (R() < 0.03) place(n, 'hay', side() * (1.4 + R() * 1.5), {});
      else if (R() < 0.012) place(n, 'cart', side() * 1.2, cartData(R));
      else if (R() < 0.02) place(n, 'crowd', side() * 1.2, crowd());
      else if (R() < 0.01) place(n, 'wall', side() * 1.35, wall());
    }
    if (z === 'open' && R() < 0.01) place(n, 'cart', side() * 1.22, cartData(R));
    if (z === 'ghat' && R() < 0.06) place(n, 'rock', side() * (1.25 + R() * 1.6), { c: ['#7d7468', '#8a8174', '#6d665c'][Math.floor(R() * 3)] });
    if (n % 95 === 47 && !built) place(n, 'billboard', side() * 1.5, BILLBOARDS[Math.floor(R() * BILLBOARDS.length)]);
    if (n % 130 === 70) {
      const sd = side(), k = R();
      if (!built && k < 0.35) place(n, 'dhaba', sd * 1.5, { name: DHABAS[Math.floor(R() * DHABAS.length)], wall: ['#f4d58d', '#e9c46a', '#f6bd60', '#ffd6a5'][Math.floor(R() * 4)] });
      else if (k < 0.6) place(n, 'chai', sd * 1.4, {});
      else if (k < 0.8) place(n, 'temple', sd * (built ? 1.7 : 1.5), {});
      else if (!built) place(n, 'house', sd * 1.5, houseData(R));
    }
  }

  // ----- events: cameras, checkposts, breakers, potholes, pickups
  hazards = []; pickups = []; cameras = []; checkposts = [];
  const camAt = [0.24, 0.58, 0.86], cpAt = [0.4, 0.72], brAt = [0.14, 0.33, 0.5, 0.66, 0.8, 0.94].slice(0, rt.breakers);
  for (const f of camAt) {
    const n = Math.floor(finishSeg * f), lim = R() < 0.5 ? 60 : 80;
    place(n, 'limit', -1.2, { limit: lim, label: 'SPEED CAMERA' });
    place(n + 55, 'camera', 1.2, { side: 1 });
    cameras.push({ zStart: n * SEG, z: (n + 55) * SEG, limit: lim, done: false });
  }
  for (const f of cpAt) {
    const n = Math.floor(finishSeg * f);
    place(n, 'limit', 1.2, { limit: 50, label: 'POLICE CHECKING' });
    place(n + 45, 'checkpost', -1.25, {});
    checkposts.push({ zStart: n * SEG, z: (n + 45) * SEG, limit: 50, done: false });
  }
  for (const f of brAt) {
    const n = Math.floor(finishSeg * f) + 20;
    place(n - 38, 'bsign', -1.2, {});
    hazards.push({ kind: 'hazard', type: 'breaker', z: n * SEG, x: 0, w: 2.0 });
  }
  const potholes = Math.floor(finishSeg / 160);
  for (let i = 0; i < potholes; i++) hazards.push({ kind: 'hazard', type: 'pothole', z: (150 + R() * (finishSeg - 200)) * SEG, x: (R() - 0.5) * 1.6, w: 0.22 + R() * 0.12 });
  const cashN = Math.floor(finishSeg / 70);
  for (let i = 0; i < cashN; i++) {
    const z = (120 + R() * (finishSeg - 160)) * SEG, x = (R() - 0.5) * 1.6;
    for (let k = 0; k < 3; k++) pickups.push({ kind: 'pickup', type: 'cash', z: z + k * 260, x, w: 0.12, taken: false });
  }
  const chaiN = Math.max(4, Math.floor(finishSeg / 450));
  for (let i = 0; i < chaiN; i++) pickups.push({ kind: 'pickup', type: 'chai', z: (300 + R() * (finishSeg - 400)) * SEG, x: (R() - 0.5) * 1.5, w: 0.13, taken: false });
}

function houseData(R) {
  return { col: ['#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff'][Math.floor(R() * 8)], h: 0.55 + R() * 0.45, tank: R() < 0.7 };
}

const SHOPS = ['KIRANA STORE', 'SAI MOBILES', 'NEW MEDICALS', 'BALAJI TAILORS', 'GUPTA SWEETS', 'XEROX · STD', 'HOTEL ANNAPURNA', 'PAAN CORNER', 'HARDWARE', 'FRESH JUICE', 'BIRYANI POINT', 'TYRE PUNCTURE', 'BANGLE STORE', 'TEA STALL', 'FANCY STORE', 'CHICKEN CENTRE', 'BAKERY', 'GENERAL STORE'];
const WALL_ADS = ['TUITION CLASSES · ADMISSION OPEN', 'SHREE CEMENT DEPOT', 'DR. RAO CLINIC ➜', 'STOP! DON\'T SPIT HERE', 'JAI HIND', 'BEST TMT BARS', 'SHAADI HALL · BOOK NOW', 'DRIVING SCHOOL ➜'];
const CARTS = [
  { name: 'PANI PURI', food: '#e9b44c' }, { name: 'BHEL PURI', food: '#d9a441' }, { name: 'VADA PAV', food: '#c98a2b' }, { name: 'MOMOS', food: '#f4ede0' },
  { name: 'CHAAT', food: '#d98b3a' }, { name: 'GOLA', food: '#e63946' }, { name: 'BHUTTA', food: '#f2c94c' }, { name: 'IDLI DOSA', food: '#f7f1e3' },
  { name: 'FRUITS', food: '#f77f00' }, { name: 'GANNA JUICE', food: '#9acd32' }, { name: 'PAV BHAJI', food: '#d9531e' }, { name: 'SAMOSA', food: '#d4a24c' },
];
const pickR = (R, a) => a[Math.floor(R() * a.length)];
function shopData(R) {
  return { name: pickR(R, SHOPS), wall: pickR(R, ['#f1e4c8', '#ffd6a5', '#caffbf', '#a0c4ff', '#ffadad', '#e9edc9', '#fdffb6', '#cdb4db']),
    board: pickR(R, ['#d62828', '#1d3557', '#2a9d8f', '#f77f00', '#6a040f', '#3a86ff', '#7b2cbf']), awn: pickR(R, ['#2b6cb0', '#e63946', '#2a9d8f', '#f4a261', null]),
    h: 0.5 + R() * 0.55, shutter: R(), tank: R() < 0.5, goods: R() < 0.6 };
}
function cartData(R) {
  const k = pickR(R, CARTS);
  return { name: k.name, food: k.food, cloth: pickR(R, ['#e63946', '#ffd60a', '#2a9d8f', '#f77f00', '#3a86ff']), umb: R() < 0.5,
    vendor: personLook(R, true), buyers: Array.from({ length: Math.floor(R() * 3) }, () => personLook(R)) };
}
// One person: shirt and trousers, or a salwar kurta / saree with a dupatta; sometimes a kid
function personLook(R, man) {
  const woman = !man && R() < 0.45, kid = !man && R() < 0.15;
  return { woman, kid, skin: pickR(R, ['#8d5524', '#a0662f', '#c68642', '#b5773c', '#7a4a1f']),
    top: woman ? pickR(R, ['#ff006e', '#ffbe0b', '#8338ec', '#06d6a0', '#e63946', '#f15bb5', '#2a9d8f']) : pickR(R, ['#ffffff', '#90e0ef', '#f4a261', '#e9c46a', '#adb5bd', '#8ecae6', '#c1121f', '#588157']),
    low: woman ? null : pickR(R, ['#2c3e66', '#3d405b', '#6c584c', '#f1f1f1', '#222']), dupatta: woman ? pickR(R, ['#ffd6e8', '#fff3b0', '#e0c3fc', '#caffbf']) : null,
    hair: R() < 0.12 && !woman ? '#9a9a9a' : '#151515', h: kid ? 0.62 : 0.9 + R() * 0.15, ph: R() * 6, umb: pickR(R, ['#111', '#1d3557', '#c1121f', '#7b2cbf']) };
}

function spawnTraffic(rt, demo) {
  traffic = [];
  const types = Object.keys(TT), total = types.reduce((s, k) => s + TT[k].weight, 0);
  const count = Math.floor(rt.length / (26 / rt.traffic));
  const zMax = (finishSeg + DRAW) * SEG;
  for (let i = 0; i < count; i++) {
    let r = Math.random() * total, type = types[0];
    for (const k of types) { r -= TT[k].weight; if (r <= 0) { type = k; break; } }
    const d = TT[type];
    const x = pick(LANES) + rand(-0.08, 0.08);
    traffic.push({ kind: 'traffic', type, z: rand(demo ? 1500 : 4000, zMax), x, tx: x, lat: 0.55, latT: 0, lc: rand(2, 10),
      base: rand(d.spd[0], d.spd[1]) * KMH, speed: 0, w: d.w, len: d.len, data: trafficLook(type) });
  }
  for (const t of traffic) t.speed = t.base;
  const cows = rt.cows;
  for (let i = 0; i < cows; i++) {
    const vx = rand(0.05, 0.12) * (Math.random() < 0.5 ? -1 : 1);
    traffic.push({ kind: 'traffic', type: 'cow', z: rand(9000, (finishSeg - 50) * SEG), x: rand(-0.85, 0.85), vx, dir: Math.sign(vx), speed: 0, base: 0, w: 0.36, len: 160, data: {} });
  }
  // people crossing: at zebra crossings, and anywhere else they feel like it (it's India)
  for (let n = 140; n < finishSeg - 20; n++) {
    const sg = segments[n], z = sg.zone;
    const p = sg.zebra ? 0.9 : (z === 'city' ? 0.012 : z === 'town' ? 0.01 : z === 'village' ? 0.004 : 0) * rt.peds;
    if (Math.random() >= p) continue;
    const sd = Math.random() < 0.5 ? -1 : 1, k = 1 + Math.floor(Math.random() * (Math.random() < 0.3 ? 3 : 2));
    traffic.push({ kind: 'traffic', type: 'ped', z: n * SEG + 100, x: sd * 1.25, vx: -sd * rand(0.32, 0.45), st: 'wait', go: rand(14000, 30000), run: 0, hop: 0,
      speed: 0, base: 0, w: 0.08 * k, len: 120, data: { people: Array.from({ length: k }, () => personLook(Math.random)) } });
    n += 25;
  }
  traffic.sort((a, b) => a.z - b.z);
}

function trafficLook(type) {
  switch (type) {
    case 'auto': return Math.random() < 0.6 ? { body: '#1f8f3a', top: '#f2c200', phrase: pick(PHRASES) } : { body: '#f2c200', top: '#1c1c1c', phrase: pick(PHRASES) };
    case 'car': return { body: pick(['#f1f1f1', '#c0c0c8', '#d62828', '#1d3557', '#6c757d', '#e9c46a', '#2a9d8f']) };
    case 'truck': return { body: pick(['#f77f00', '#e63946', '#3a86ff', '#2a9d8f', '#ffb703']), tarp: pick(['#264653', '#6a994e', '#bc4749', '#1d3557']), trim: pick(['#ffd60a', '#fff', '#80ffdb']), phrase: pick(PHRASES) };
    case 'bus': return { body: pick(['#c62828', '#1565c0', '#2e7d32']), top: '#f3e9d2', dest: pick(['EXPRESS', 'PUNE', 'NASHIK', 'JAIPUR', 'MYSURU', 'INDORE']) };
    case 'family': return { bike: pick(['#e5e5e5', '#3a86ff', '#ff006e', '#606c38']), shirt: pick(['#ffffff', '#90e0ef', '#f4a261']), saree: pick(['#ff006e', '#ffbe0b', '#8338ec', '#06d6a0']), saree2: pick(['#ffd6e8', '#fff3b0', '#e0c3fc']) };
  }
  return {};
}

function spawnRiders(level) {
  riders = [];
  const base = 80 + level * 7;
  const shirts = ['#3a86ff', '#ff006e', '#8338ec', '#06d6a0', '#ffbe0b', '#f15bb5', '#00bbf9'];
  const bikesC = ['#222', '#c1121f', '#1d3557', '#606c38', '#7209b7', '#f77f00', '#0077b6'];
  for (let i = 0; i < 7; i++) {
    const hp = 60 + level * 8 + Math.random() * 20;
    riders.push({ kind: 'rider', name: RIDER_NAMES[i], z: PLAYER_Z + 500 + i * 380, x: [-0.45, 0.45, 0, -0.6, 0.6, -0.2, 0.25][i], tx: 0,
      speed: 0, top: (base + rand(-6, 14)) * KMH, hp, maxHp: hp, down: 0, kickCd: 1, kickT: 0, kickSide: 1, lean: 0, wander: rand(1, 4), dodgeT: 0,
      aggr: rand(0.2, 0.5) + level * 0.05, dmg: 5 + level * 1.5, w: PW,
      look: { bike: bikesC[i], shirt: shirts[i], pants: pick(['#2c3e66', '#3d405b', '#222']), helmet: Math.random() < 0.7 ? pick(['#111', '#fff', '#e63946', '#ffd400', '#3a86ff']) : null, num: String(i + 2) } });
  }
  for (const r of riders) r.tx = r.x;
}

// ===================================================================== race setup
function setupRoute(demo) {
  route = ROUTES[save.level % ROUTES.length];
  skyCond = rollSky(route); T = makeTheme(route, skyCond);
  buildTrack(route, 1000 + save.level * 7919);
  spawnTraffic(route, demo);
  cop = null;
  position = 0; speed = 0; playerX = 0; lean = 0; bgOffset = 0;
}

const routeSub = () => t('sub' + (save.level % ROUTES.length));
const skyLabel = () => t('tm_' + skyCond.time) + ' · ' + t('wx_' + skyCond.weather + (skyCond.weather === 'clear' && skyCond.time === 'night' ? 'N' : ''));

function startRace() {
  audioStart(); Voice.stop();
  bike = BIKES.find(b => b.id === save.bike) || BIKES[0];
  setupRoute(false);
  spawnRiders(save.level);
  playerHp = bike.hp; crash = ghost = pulled = kickCd = kickT = hornCd = shakeT = slipT = flashT = 0;
  finished = wrecked = false; finishTimer = 0; finalPos = 0; raceTime = 0;
  raceCash = koBonus = kos = 0; challans = []; mooed = new Set(); honkBack = 0; raceId++; startTalk = false; chatT = 0;
  preT = 2.3; preHold = 0; ledOnce = finalSaid = false; pendingTalk = 0; idleT = rand(7, 10); wxSaid = false;
  tips = save.races < 2 ? [{ t: 1.5, k: 'tip1' }, { t: 7, k: 'tip2' }, { t: 13, k: 'tip3' }] : [{ t: 2, m: route.name + ' · ' + skyLabel() }];
  if (save.races >= 2 && skyCond.weather === 'fog') tips.push({ t: 5, k: 'fogTip' });
  buildDots();
  show(null); $('hud').classList.remove('hidden');
  state = 'countdown'; countdown = 3.2; lastCount = -1;
  syncMusic();
  updateHud(true);
}

// ===================================================================== gameplay
function toast(msg) {
  const el = $('toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._h); toast._h = setTimeout(() => el.classList.remove('show'), 1900);
}
function big(msg) { const b = $('big'); b.textContent = msg; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }

// Challans keep translation keys so the results screen follows the current language.
function addChallan(titleKey, reasonKey, params, amt, police) {
  amt = Math.round(amt / 100) * 100;
  challans.push({ reasonKey, params, amt });
  $('slipH').textContent = t(titleKey); $('slipR').textContent = t(reasonKey, params); $('slipA').textContent = fmt(amt);
  $('slipStamp').textContent = t('stamp');
  const s = $('slip'); s.classList.remove('hidden'); s.style.animation = 'none'; void s.offsetWidth; s.style.animation = '';
  slipT = 2.4; Snd.challan();
  say(police ? 'policeChallan' : 'challan', police ? 'cop' : 'announcer', 2, { amt });
}

function hurtPlayer(d) {
  if (wrecked || finished) return;              // past the finish line the prize is safe
  playerHp -= d; shakeT = Math.max(shakeT, 0.4);
  if (playerHp <= 0) {
    playerHp = 0; wrecked = true; crash = 3; speed *= 0.3; Snd.crash(); grunt('aah', 'player');
    big(t('wreckedBig')); later(500, () => { Voice.busyUntil = 0; say('wrecked', 'announcer', 2); });
  }
}

function crashPlayer(o) {
  crash = 1.6; speed *= 0.15; shakeT = 1; Snd.crash(); grunt('aah', 'player');
  if (o.z !== undefined) position = o.z - PLAYER_Z - 160;
  hurtPlayer(o.type === 'cow' ? 10 : o.type === 'scenery' ? 8 : 16);
  if (!wrecked) say('crash', 'player', 2);
  // the auto driver yells back once you've said your bit
  if (o.type === 'auto' && !wrecked) sayNext('auto', 'auto', { delay: 300, maxWait: 2200 });
  if (o.type === 'cow') Snd.moo(1);
  if (o.type === 'truck') Snd.truckHorn(0.9);
  if (o.type === 'cow' && !cop && !wrecked && Math.random() < 0.6) later(900, () => spawnCop('rCow'));
}

function spawnCop(reasonKey, params) {
  if (cop || finished || wrecked || state !== 'race') return;
  const pz = position + PLAYER_Z;
  cop = { kind: 'cop', isCop: true, name: 'Havaldar', z: pz - 2600, x: playerX, tx: playerX, speed: Math.max(speed, 5000), hp: 70, maxHp: 70,
    down: 0, timer: 15, near: 0, leaving: false, reasonKey, params, w: PW, kickT: 0, lean: 0,
    look: { bike: '#f2f2f2', shirt: '#c9a86a', pants: '#a88a55', helmet: '#f5f5f5', cop: true } };
  if (save.races < 3) toast(t('copSpawn'));      // how-to hint, only in the first races
  // siren first, then the havaldar on his radio, then you panic
  later(500, () => { if (cop && !cop.down) say('copShout', 'cop', 2); });
  sayNext('copChase', 'player', { delay: 700, maxWait: 2600, chance: 0.85 });
}

function playerKick() {
  if (state !== 'race' || kickCd > 0 || crash > 0 || pulled > 0 || finished) return;
  kickCd = 0.45; kickT = 0.26;
  const pz = position + PLAYER_Z;
  let best = null, bs = 1e9;
  for (const r of cop ? riders.concat([cop]) : riders) {
    if (r.down > 0) continue;
    const dz = r.z - pz, dx = r.x - playerX;
    if (Math.abs(dz) < 280 && Math.abs(dx) < 0.36) { const s = Math.abs(dz) + Math.abs(dx) * 600; if (s < bs) { bs = s; best = r; } }
  }
  if (!best) { kickSide = input.left ? -1 : input.right ? 1 : -kickSide; Snd.whoosh(); return; }
  kickSide = Math.sign(best.x - playerX) || 1;
  const dmg = bike.kick * rand(0.8, 1.25);
  best.hp -= dmg; best.x = clamp(best.x + kickSide * 0.16, -1, 1); best.tx = best.x; best.speed *= 0.88;
  Snd.kick(); grunt('hup', 'player'); shakeT = Math.max(shakeT, 0.15);
  if (best.hp <= 0) {
    best.down = best.isCop ? 6 : 4;
    grunt('aah', best.isCop ? 'cop' : best.name);
    if (best.isCop) say('copKO', 'cop', 2, null, best);
    else {
      kos++; koBonus += 200; Snd.ko(); toast(t('ko', { name: best.name }));
      const victim = best; say('koMe', victim.name, 2, null, victim);
      sayNext('ko', 'announcer', { delay: 200, maxWait: 2500 });          // the commentator reacts after the cry
      if (!cop && Math.random() < 0.3) later(2600, () => spawnCop('rRash'));
    }
  } else if (best.isCop) say('copHit', 'cop', 2, null, best);
  else { grunt('oof', best.name); riderTalk(best, 'hit'); }
}

function horn() {
  if (state !== 'race' || hornCd > 0) return;
  hornCd = 0.35; Snd.horn(bike.id);
  const pz = position + PLAYER_Z; let cow = false, answered = false;
  for (const v of traffic) {
    const d = v.z - pz;
    if (d > 0 && d < 4200 && Math.abs(v.x - playerX) < 0.55) {
      if (v.type === 'cow') { cow = true; continue; }
      if (v.type === 'ped') { v.run = 1.5; continue; }
      const opts = LANES.filter(L => Math.abs(L - playerX) > 0.38);
      v.tx = opts.reduce((a, b) => Math.abs(b - v.x) < Math.abs(a - v.x) ? b : a);
      v.latT = 1.6; v.lc = rand(3, 6);
      // HORN OK PLEASE: trucks and autos sometimes honk back
      if (!answered && honkBack <= 0 && d < 2500 && Math.random() < 0.5) {
        if (v.type === 'truck' || v.type === 'bus') { Snd.truckHorn(0.7); answered = true; }
        else if (v.type === 'auto') { Snd.autoHorn(0.8); answered = true; }
        if (answered) honkBack = 3;
      }
    }
  }
  if (cow) { Snd.moo(0.7); later(rand(350, 600), () => chatter('cowHorn', 'player', 0.8)); }
}

function updateTraffic(dt, pz) {
  for (const t of traffic) {
    if (t.type === 'cow') { t.x += t.vx * dt; if (t.x > 0.95 || t.x < -0.95) { t.vx *= -1; t.x = clamp(t.x, -0.95, 0.95); } t.dir = Math.sign(t.vx); continue; }
    if (t.type === 'ped') {
      const d = t.z - pz;
      if (t.st === 'wait' && d > 0 && d < t.go) t.st = 'cross';
      if (t.st === 'cross') {
        if (d > 0 && d < 2600 && Math.abs(t.x - playerX) < 0.3) t.run = Math.max(t.run, 0.4);     // a bike is coming: hurry!
        t.x += t.vx * dt * (t.run > 0 ? 2.4 : 1); t.run -= dt;
        if (Math.abs(t.x) > 1.28 && Math.sign(t.x) === Math.sign(t.vx)) t.st = 'done';
      }
      if (t.hop > 0) t.hop = Math.max(0, t.hop - dt * 2.5);
      continue;
    }
    t.z += t.speed * dt;
    t.latT -= dt;
    const lat = t.latT > 0 ? 1.5 : t.lat;
    if (t.x !== t.tx) t.x += clamp(t.tx - t.x, -lat * dt, lat * dt);
    t.lc -= dt;
    if (t.lc <= 0) { t.lc = rand(4, 12) * (t.type === 'auto' ? 0.5 : 1); if (Math.random() < 0.5) t.tx = clamp(pick(LANES) + rand(-0.1, 0.1), -0.8, 0.8); }
    t.speed += clamp(t.base - t.speed, -3000 * dt, 1500 * dt);
  }
  // keep vehicles near the player from driving through each other
  // (and from flattening people on the zebra crossing: they stop for them)
  const near = traffic.filter(t => t.z > pz - 3000 && t.z < pz + DRAW * SEG && t.type !== 'cow' && (t.type !== 'ped' || t.st === 'cross'));
  for (const a of near) for (const b of near) {
    if (a === b || a.type === 'ped') continue; const d = b.z - a.z;
    if (d > 0 && d < a.len + 350 && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.speed > b.speed) { a.speed = b.speed; if (a.lc > 1.5) a.lc = 1.5; }
  }
}

function freeLane(z, x, w) {
  let best = x, bd = 9;
  for (const L of [-0.7, -0.35, 0, 0.35, 0.7]) {
    let ok = true;
    for (const t of traffic) { const d = t.z - z; if (d > -200 && d < 1600 && Math.abs(t.x - L) < (t.w + w) / 2 + 0.05) { ok = false; break; } }
    if (ok && Math.abs(L - x) < bd) { bd = Math.abs(L - x); best = L; }
  }
  return best;
}

function updateRiders(dt, pz) {
  for (const r of riders) {
    r.kickCd -= dt; r.kickT = Math.max(0, r.kickT - dt); r.dodgeT -= dt; if (r.talkT > 0) r.talkT -= dt;
    if (r.down > 0) {
      r.down -= dt; r.speed = Math.max(0, r.speed - 15000 * dt); r.z += r.speed * dt;
      if (r.down <= 0) { r.hp = r.maxHp * 0.6; r.x = clamp(r.x, -0.8, 0.8); r.tx = r.x; }
      continue;
    }
    if (state === 'countdown') continue;
    const gap = r.z - pz;
    let target = r.top * clamp(1 - gap / 50000, 0.86, 1.08);
    let block = null;
    for (const t of traffic) {
      const d = t.z - r.z;
      if (d > 0 && d < 1500 && Math.abs(t.x - r.x) < (t.w + r.w) / 2 + 0.05) { if (!block || d < block.d) block = { t, d }; }
    }
    if (block) { if (r.dodgeT <= 0) { r.tx = freeLane(r.z, r.x, r.w); r.dodgeT = 0.5; } if (block.d < 450) target *= 0.8; }
    else {
      r.wander -= dt;
      if (r.wander <= 0) { r.wander = rand(2, 5); r.tx = clamp(r.x + rand(-0.5, 0.5), -0.85, 0.85); }
      if (Math.abs(gap) < 700 && !finished && Math.random() < r.aggr * dt * 1.5) r.tx = clamp(playerX + (r.x < playerX ? -0.22 : 0.22), -0.9, 0.9);
    }
    r.speed += clamp(target - r.speed, -9000 * dt, 3500 * dt);
    r.x += clamp(r.tx - r.x, -1.1 * dt, 1.1 * dt);
    r.lean = lerp(r.lean, clamp((r.tx - r.x) * 3, -1, 1) * 0.2, 6 * dt);
    const zPrev = r.z; r.z += r.speed * dt;
    // overtakes start some banter
    const ahead = r.z > pz;
    // (a beat after the pass, like a real reaction; only if they're still close by)
    if (r.ahead !== undefined && ahead !== r.ahead && state === 'race' && !finished && Math.abs(r.x - playerX) < 1 && chatT <= 0) {
      const key = ahead ? 'passMe' : 'passed';
      later(rand(250, 550), () => { if (r.down <= 0 && Math.abs(r.z - (position + PLAYER_Z)) < 2500) chatter(key, r.name, 0.5, r); });
    }
    r.ahead = ahead;
    if (r.z > (segments.length - DRAW - 5) * SEG) { r.z = (segments.length - DRAW - 5) * SEG; r.speed = 0; }
    for (const t of traffic) {
      const d = t.z - r.z;
      if (t.type === 'ped') { if (d > -60 && d < 200 && Math.abs(t.x - r.x) < (t.w + r.w) / 2) { r.speed = Math.min(r.speed, 2500); t.run = 1; } continue; }
      if (d > -t.len * 0.4 && d < 60 && r.speed > t.speed + 500 && Math.abs(t.x - r.x) < (t.w + r.w) / 2 * 0.8) { r.down = 2.5; r.speed *= 0.3; r.z = t.z - 90; break; }
    }
    for (const h of hazards) if (zPrev < h.z && r.z >= h.z && (h.type === 'breaker' || Math.abs(h.x - r.x) < (h.w + r.w) / 2)) r.speed *= h.type === 'breaker' ? 0.6 : 0.8;
    // fight the player
    const dz = r.z - pz, dx = playerX - r.x;
    if (r.kickCd <= 0 && Math.abs(dz) < 240 && Math.abs(dx) < 0.32 && Math.abs(dx) > 0.03 && crash <= 0 && pulled <= 0 && ghost <= 0 && !finished && state === 'race') {
      if (Math.random() < r.aggr * dt * 1.8) {
        r.kickCd = rand(1.2, 2.6); r.kickT = 0.26; r.kickSide = Math.sign(dx);
        playerX += Math.sign(dx) * 0.14; Snd.kick(); grunt('oof', 'player');
        riderTalk(r, 'kick');
        hurtPlayer(r.dmg * rand(0.8, 1.2));
      }
    }
    if (Math.abs(dz) < 150 && Math.abs(dx) < 0.12 && crash <= 0) {
      const push = (0.12 - Math.abs(dx)) * 0.5, s = Math.sign(dx) || 1;
      playerX += s * push; r.x -= s * push;
    }
  }
}

function updateCop(dt, pz) {
  if (!cop) { Snd.siren(0, clock); $('police').classList.add('hidden'); return; }
  const k = cop; const dz = k.z - pz;
  k.kickT = Math.max(0, k.kickT - dt); if (k.talkT > 0) k.talkT -= dt;
  $('police').classList.toggle('hidden', k.down > 0 || k.leaving);
  Snd.siren(k.down > 0 ? 0 : clamp(1 - Math.abs(dz) / 8000, 0, 1) * 0.05, clock);
  if (k.down > 0) {
    k.down -= dt; k.speed = Math.max(0, k.speed - 15000 * dt); k.z += k.speed * dt;
    if (k.down <= 0) cop = null; return;
  }
  if (k.leaving) {
    k.speed = Math.max(0, k.speed - 9000 * dt); k.z += k.speed * dt; k.x = lerp(k.x, 1.25, dt * 1.5);
    if (dz < -4000 || dz > 30000) cop = null; return;
  }
  k.timer -= dt;
  if (k.timer <= 0 || finished) {
    if (!finished) { say('copLeave', 'cop', 2, null, k); sayNext('gaveUp', 'player', { delay: 200, maxWait: 2500, chance: 0.85 }); }
    k.leaving = true; return;
  }
  const maxS = bike.top * KMH;
  const target = dz < -250 ? maxS * 1.08 : speed;
  k.speed += clamp(target - k.speed, -12000 * dt, 6500 * dt);
  if (Math.abs(dz) < 2200) { const tx = clamp(playerX + (k.x < playerX ? -0.17 : 0.17), -1, 1); k.x += clamp(tx - k.x, -0.8 * dt, 0.8 * dt); }
  k.lean = lerp(k.lean, 0, dt * 4);
  k.z += k.speed * dt;
  if (Math.abs(dz) < 220 && Math.abs(playerX - k.x) < 0.27 && crash <= 0 && pulled <= 0) {
    if (k.near === 0 && clock - (k.warnAt || -99) > 4) { k.warnAt = clock; say('pullOver', 'cop', 2, null, k); }
    k.near += dt;
    if (k.near > 1.0) {
      pulled = 2.4; k.leaving = true; k.speed = speed * 0.5;
      addChallan('trafficPolice', k.reasonKey, k.params, 2000 * (1 + save.level * 0.25), true);
    }
  } else k.near = Math.max(0, k.near - dt * 0.5);
}

function updateRace(dt) {
  const maxS = bike.top * KMH;
  kickCd = Math.max(0, kickCd - dt); kickT = Math.max(0, kickT - dt); hornCd = Math.max(0, hornCd - dt);
  ghost = Math.max(0, ghost - dt); shakeT = Math.max(0, shakeT - dt * 2.5); flashT = Math.max(0, flashT - dt);
  if (slipT > 0) { slipT -= dt; if (slipT <= 0) $('slip').classList.add('hidden'); }
  const pz0 = position + PLAYER_Z;

  if (state === 'countdown' && preT > 0) {      // on the start line: a rival trash-talks, you may answer
    preT -= dt;
    if (!startTalk && preT < 2.0) {
      startTalk = true;
      const near = riders.filter(r => r.z > pz0 + 200).sort((a, b) => a.z - b.z).slice(0, 3);
      const r = near.length ? pick(near) : null;
      if (r && say('start', r.name, 2, null, r)) sayNext('reply', 'player', { maxWait: 3000, gap: 300, chance: 0.6 });
    }
    // don't start counting while someone is mid-sentence (but never hold up the race more than 3 s)
    if (preT <= 0 && (pendingTalk > 0 || performance.now() < Voice.busyUntil + 250) && (preHold += dt) < 3) preT = 1e-4;
    updateTraffic(dt, pz0); updateRiders(dt, pz0);
    Snd.engine(0.1, true, bike.id);
    return;
  }
  if (state === 'countdown') {
    countdown -= dt; const k = Math.ceil(countdown);
    if (k !== lastCount) {
      lastCount = k;
      if (k > 0 && k <= 3) { big(String(k)); Snd.beep(440); say('count', 'announcer', 2, { _i: k - 1 }); Voice.busyUntil = 0; }
      else if (k <= 0) { big(t('go')); Snd.beep(880, 0.35); state = 'race'; Voice.busyUntil = 0; say('go', 'announcer', 2); }
    }
    updateTraffic(dt, pz0); updateRiders(dt, pz0);
    Snd.engine(0.1, true, bike.id);
    return;
  }
  raceTime += dt;
  honkBack -= dt; chatT -= dt;
  for (const tp of tips) if (!tp.done && raceTime > tp.t) { tp.done = true; toast(tp.k ? t(tp.k) : tp.m); }
  // the commentator calls the big moments: taking the lead, and the last kilometre
  if (!finished && !ledOnce && raceTime > 6 && !riders.some(r => r.z > pz0)) { ledOnce = true; sayNext('lead', 'announcer', { maxWait: 2000 }); }
  if (!finished && !finalSaid && pz0 > finishSeg * SEG * 0.92) { finalSaid = true; sayNext('final', 'announcer', { maxWait: 3000 }); }
  // nobody has said anything for a while: someone talks to themselves, a rival teases you, or the commentator fills in
  if (!finished && (idleT -= dt) <= 0) {
    if (crash > 0 || pulled > 0 || pendingTalk > 0 || performance.now() - Math.max(lastTalk, Voice.busyUntil) < 3500) idleT = 1.2;
    else { idleT = rand(8, 14); selfTalk(pz0); }
  }

  const seg = findSeg(pz0), pct = speed / maxS;
  if (crash > 0) {
    crash -= dt; speed = Math.max(0, speed - maxS * 1.5 * dt);
    if (crash <= 0) { if (wrecked) { endRace(); return; } ghost = 1.5; playerX = clamp(playerX, -0.9, 0.9); }
  } else if (pulled > 0) {
    pulled -= dt; speed = Math.max(0, speed - maxS * 2.5 * dt); playerX = lerp(playerX, 0.9, dt * 2);
    if (pulled <= 0) ghost = 1;
  } else if (!finished) {
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    playerX += steer * dt * 2.1 * Math.max(0.35, pct) * bike.handling;
    playerX -= dt * 2 * pct * pct * seg.curve * CENTRIFUGAL;
    lean = lerp(lean, steer * 0.22, 8 * dt);
    if (input.brake) speed -= maxS * 1.3 * dt;
    else speed += maxS * (bike.accel / 4) * (1 - 0.55 * pct) * dt;
    if (Math.abs(playerX) > 1.05) { if (speed > maxS * 0.4) speed -= maxS * 0.9 * dt; shakeT = Math.max(shakeT, 0.12); }
  }
  if (finished) {
    speed = Math.max(0, speed - maxS * 0.45 * dt); playerX = lerp(playerX, 0, dt); lean = lerp(lean, 0, dt * 4);
    finishTimer -= dt; if (finishTimer <= 0) { endRace(); return; }
  }
  if (crash > 0 || pulled > 0) lean = lerp(lean, 0, dt * 6);
  speed = clamp(speed, 0, maxS); playerX = clamp(playerX, -2.3, 2.3);
  position += speed * dt;
  const pz = position + PLAYER_Z;
  bgOffset += seg.curve * pct * dt * 30;

  updateTraffic(dt, pz);
  updateRiders(dt, pz);
  updateCop(dt, pz);

  // traffic collisions
  if (ghost <= 0 && crash <= 0 && !finished) {
    for (const t of traffic) {
      const d = t.z - pz;
      if (d < -t.len || d > 120) continue;
      if (t.type === 'ped') {
        if (!t.bump && d > -t.len && d < 90 && Math.abs(t.x - playerX) < (t.w + PW) / 2 * 0.85) {
          t.bump = true; t.hop = 1; t.run = 2; t.st = 'cross'; t.vx = (t.x >= playerX ? 1 : -1) * Math.max(0.5, Math.abs(t.vx));
          speed *= 0.35; shakeT = 0.6; Snd.thud(); grunt('uff', 'player'); sayNext('ped', 'ped', { delay: 250, maxWait: 1800 });
        }
        continue;
      }
      if (d > -t.len * 0.5 && d < 70 && Math.abs(t.x - playerX) < (t.w + PW) / 2 * 0.8) {
        if (speed - t.speed > 1500 || t.type === 'cow') crashPlayer(t);
        else { speed = t.speed * 0.9; position = t.z - PLAYER_Z - 90; }
        break;
      }
    }
  }
  // roadside objects
  if (Math.abs(playerX) > 1.1 && ghost <= 0 && crash <= 0) {
    for (const s of seg.sprites) {
      if (s.type === 'gate') continue;
      const sw = SW[s.type] / ROAD_W, cx = s.x + Math.sign(s.x) * sw / 2;
      if (Math.abs(playerX - cx) < (sw * 0.55 + PW) / 2) { crashPlayer({ type: 'scenery' }); playerX = Math.sign(playerX) * 0.9; break; }
    }
  }
  // hazards
  if (crash <= 0) for (const h of hazards) {
    if (pz0 < h.z && pz >= h.z) {
      if (h.type === 'breaker') {
        if (speed / KMH > 45) { speed *= 0.45; hurtPlayer(6); shakeT = 0.8; Snd.breaker(); grunt('uff', 'player'); later(250, () => chatter('breaker', 'player', 0.8)); }
        else { shakeT = 0.25; Snd.thud(); }
      } else if (Math.abs(h.x - playerX) < (h.w + PW) / 2) { speed *= 0.65; hurtPlayer(4); shakeT = 0.6; Snd.thud(); grunt('uff', 'player'); later(200, () => chatter('pothole', 'player', 0.8)); }
    }
  }
  // pickups
  for (const p of pickups) {
    if (p.taken || Math.abs(p.z - pz) > 160 || crash > 0) continue;
    if (Math.abs(p.x - playerX) < (p.w + PW) / 2) {
      p.taken = true;
      if (p.type === 'cash') { raceCash += 100; Snd.cash(); }
      else { playerHp = Math.min(bike.hp, playerHp + bike.hp * 0.3); Snd.slurp(); later(450, () => { grunt('ahh', 'player'); say('chai', 'player', 1); }); }
    }
  }
  // speed cameras & checkposts
  const kmh = speed / KMH;
  for (const cam of cameras) if (!cam.done && pz >= cam.z) {
    cam.done = true; flashT = 0.35; Snd.shutter();
    if (kmh > cam.limit + 4) { addChallan('eChallan', 'rOver', { kmh: Math.round(kmh), limit: cam.limit }, 500 + (kmh - cam.limit) * 25); sayNext('camera', 'player', { delay: 300, maxWait: 3000, chance: 0.75 }); }
    else toast(t('cameraOk'));
  }
  for (const cp of checkposts) if (!cp.done && pz >= cp.z) {
    cp.done = true;
    if (kmh > cp.limit + 4) { if (cop) addChallan('trafficPolice', 'rCheckpost', { kmh: Math.round(kmh) }, 2000 * (1 + save.level * 0.25), true); else spawnCop('rCheckpost', { kmh: Math.round(kmh) }); }
    else toast(t('checkpostOk'));
  }
  // cows moo when you get near them
  for (const v of traffic) if (v.type === 'cow' && !mooed.has(v) && v.z - pz > 0 && v.z - pz < 2600) { mooed.add(v); Snd.moo(0.8); }
  // finish
  if (!finished && !wrecked && pz >= finishSeg * SEG) {
    finished = true; finishTimer = 3.6;
    finalPos = 1 + riders.filter(r => r.z > pz).length;
    big(ordinal(finalPos) + '!'); Snd.fanfare(); Snd.cheer(); Music.stop();
    if (finalPos <= 3) Snd.crackers(finalPos === 1 ? 9 : 5);
    Voice.busyUntil = 0;
    later(600, () => say(finalPos === 1 ? 'first' : finalPos <= 3 ? 'podium' : 'lose', 'announcer', 2));
  }
  Snd.engine(speed / maxS, crash <= 0, bike.id);
  Snd.skidding(input.brake && speed > maxS * 0.35 && crash <= 0, speed / maxS);
}

// Pick something fitting to say right now (weights favour whatever is happening around you).
function selfTalk(pz) {
  const kmh = speed / KMH, pos = 1 + riders.filter(r => r.z > pz).length;
  const opts = [];
  const nearR = riders.find(r => r.down <= 0 && r.z - pz > 150 && r.z - pz < 1200 && Math.abs(r.x - playerX) < 0.9);
  if (nearR) opts.push(['near', nearR.name, nearR, 3]);
  if (kmh < bike.top * 0.6 && traffic.some(t => t.type !== 'cow' && t.type !== 'ped' && t.z - pz > 0 && t.z - pz < 1600 && Math.abs(t.x - playerX) < 0.4)) opts.push(['traffic', 'player', null, 3]);
  if (playerHp < bike.hp * 0.35) opts.push(['lowHp', 'player', null, 2]);
  const wx = T.rain ? 'rain' : T.weather === 'fog' ? 'fog' : T.night ? 'night' : T.time === 'afternoon' && T.weather === 'clear' ? 'sun' : null;
  if (wx && !wxSaid) opts.push([wx, 'player', null, 3]);
  if (pos >= 6 && raceTime > 25) opts.push(['behind', 'player', null, 2]);
  if (kmh > bike.top * 0.95) opts.push(['speed', 'player', null, 1.2]);
  opts.push(['idle', 'player', null, 1.5], ['live', 'announcer', null, 1]);
  let r = Math.random() * opts.reduce((s, o) => s + o[3], 0), o = opts[0];
  for (const x of opts) { r -= x[3]; if (r <= 0) { o = x; break; } }
  if (o[0] === wx) wxSaid = true;
  if (say(o[0], o[1], 1, null, o[2]) && o[0] === 'near') sayNext('reply', 'player', { gap: 300, maxWait: 2500, chance: 0.55 });
}

function updateDemo(dt) {
  position += 4200 * dt;
  if (position > (finishSeg - 300) * SEG) position = 0;
  const seg = findSeg(position + PLAYER_Z);
  bgOffset += seg.curve * 0.5 * dt * 30;
  updateTraffic(dt, position + PLAYER_Z);
}

function endRace() {
  if (state === 'results') return;
  state = 'results'; Snd.engine(0, false, bike.id); Snd.siren(0, clock); Snd.skidding(false, 0);
  $('hud').classList.add('hidden');
  const mult = 1 + save.level * 0.25;
  const prize = wrecked ? 0 : PRIZES[finalPos - 1] * mult;
  const fines = challans.reduce((s, ch) => s + ch.amt, 0);
  const net = prize + raceCash + koBonus - fines;
  save.money = Math.max(0, save.money + net); save.races++;
  const promoted = !wrecked && finalPos <= 3;
  if (promoted) save.level++;
  persist();
  lastResult = { prize, net, promoted, wrecked, finalPos, raceCash, koBonus, kos, challans: challans.slice(), routeName: route.name };
  renderResults();
  syncMusic();
  show('sResults');
}
function renderResults() {
  const r = lastResult; if (!r) return;
  $('rTitle').textContent = r.wrecked ? t('rWrecked') : r.finalPos === 1 ? t('rFirst') : t('rFinished', { pos: ordinal(r.finalPos), n: r.finalPos });
  $('rSub').textContent = r.routeName + ' · ' + (r.promoted ? t('rPromoted') : r.wrecked ? t('rTryAgain') : t('rTop3'));
  let html = `<div>${t('lPrize')}</div><div class="pos">${fmt(r.prize)}</div>`;
  html += `<div>${t('lCash')}</div><div class="pos">${fmt(r.raceCash)}</div>`;
  html += `<div>${t('lKO', { n: r.kos })}</div><div class="pos">${fmt(r.koBonus)}</div>`;
  if (!r.challans.length) html += `<div>${t('lChallans')}</div><div class="pos">${t('lNone')}</div>`;
  for (const ch of r.challans) html += `<div>${t('lChallan')} <small>${escapeHtml(t(ch.reasonKey, ch.params))}</small></div><div class="neg">−${fmt(ch.amt)}</div>`;
  html += `<div class="tot">${t('lNet')}</div><div class="tot ${r.net < 0 ? 'neg' : 'pos'}">${r.net < 0 ? '−' : ''}${fmt(Math.abs(r.net))}</div>`;
  html += `<div>${t('lWallet')}</div><div style="color:#ffe066;font-weight:800">${fmt(save.money)}</div>`;
  $('rList').innerHTML = html;
  $('rNext').textContent = r.promoted ? t('nextRoute') : t('retry');
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); }

// ===================================================================== rendering: road
function project(p, camX, camY, camZ) {
  p.camera.x = -camX; p.camera.y = p.world.y - camY; p.camera.z = p.world.z - camZ;
  const s = p.screen.scale = CAM_D / p.camera.z;
  p.screen.x = Math.round(W / 2 + s * p.camera.x * W / 2);
  p.screen.y = Math.round((H * HORIZON - s * p.camera.y * H / 2) * DPR) / DPR; // snap to device pixels: no seams
  p.screen.w = Math.round(s * ROAD_W * W / 2);
}
function quad(x1, y1, x2, y2, x3, y3, x4, y4, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill(); }
function drawSeg(seg, fog) {
  const a = seg.p1.screen, b = seg.p2.screen, alt = seg.color, z = seg.zone;
  const x1 = a.x, y1 = a.y, w1 = a.w, x2 = b.x, y2 = b.y, w2 = b.w; // y values are whole pixels, so strips meet without seams
  // a strip of road between two lateral offsets (in half-road widths), e.g. band(-1, 1) is the whole road
  const band = (l1, r1, col, l2 = l1, r2 = r1) => quad(x1 + w1 * l1, y1, x1 + w1 * r1, y1, x2 + w2 * r2, y2, x2 + w2 * l2, y2, col);
  const gr = ZONE_GROUND[z] || T.grass;
  c.fillStyle = gr[alt]; c.fillRect(0, y2, W, y1 - y2);
  const sh = seg.sh || 1.12;
  band(-sh, sh, T.dirt[alt]);                                     // kaccha shoulder: dust and gravel
  if (seg.fp) for (const sd of [-1, 1]) {                         // footpaths: painted kerb, then paving (good or broken)
    const f = seg.fp[sd < 0 ? 0 : 1]; if (!f) continue;
    const kc = seg.kerb === 'by' ? (seg.index % 2 ? '#1e1e1e' : '#ffd400') : (seg.index % 2 ? '#1e1e1e' : '#eeeeee');
    if (f === 'good') {
      band(sd * 1.04, sd * 1.3, alt ? '#bdb3a4' : '#c4baab');
      band(sd * 1.0, sd * 1.045, kc);
    } else {
      band(sd * 1.04, sd * 1.24, alt ? '#a19583' : '#998d7b');
      if ((seg.index * 7) % 5 < 2) band(sd * (1.08 + (seg.index % 3) * 0.04), sd * (1.16 + (seg.index % 3) * 0.04), T.dirt[1]);  // missing slabs
      if (seg.index % 4) band(sd * 1.0, sd * 1.04, seg.index % 2 ? '#3a3a3a' : '#a8a8a0');
    }
  }
  if (seg.kerb === 'bw') {                                         // ghat road: black & white parapet stones
    const k = seg.index % 2 ? '#1e1e1e' : '#f2f2f2';
    band(-1.07, -1.02, k); band(1.02, 1.07, k);
  }
  band(-1, 1, T.road[alt]);
  if (seg.patch) { const p = seg.patch; band(p.a, p.a + p.w, T.patch[p.col]); }      // tar patches and (in rain) puddles
  if (seg.er) {                                                    // broken road edges where the tar meets the mud
    const e = seg.er;
    band(-1, -1 + e[0], T.dirt[alt], -1, -1 + e[2]);
    band(1 - e[1], 1, T.dirt[alt], 1 - e[3], 1);
  }
  if (seg.finish) {
    const n = 10;
    for (let i = 0; i < n; i++) if ((i + seg.index) % 2 === 0) band(-1 + 2 * i / n, -1 + 2 * (i + 1) / n, '#f5f5f5');
  } else if (seg.zebra) {
    for (let i = 0; i < 9; i++) band(-0.9 + i * 0.2, -0.9 + i * 0.2 + 0.11, '#e8e8e0');
  } else if (seg.mark) {
    const col = seg.mark === 2 ? T.lane : T.laneF;
    if (seg.mark === 2 || seg.zone === 'ghat') { band(-0.95, -0.93, col); band(0.93, 0.95, col); }
    if (!alt && (seg.mark === 2 || seg.index % 6 < 2)) for (const lx of [-1 / 3, 1 / 3]) band(lx - 0.012, lx + 0.012, col);
  }
  if (fog > 0.01) { c.globalAlpha = fog; c.fillStyle = T.fog; c.fillRect(0, y2, W, a.y - y2); c.globalAlpha = 1; } // no overlap: avoids double-fogged seams
}

function drawBackground() {
  const hy = H * HORIZON;
  const g = c.createLinearGradient(0, 0, 0, hy + 10);
  g.addColorStop(0, T.sky[0]); g.addColorStop(0.65, T.sky[1]); g.addColorStop(1, T.sky[2]);
  c.fillStyle = g; c.fillRect(0, 0, W, hy + 12);
  if (T.stars) { for (const s of stars) { c.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(clock * 0.8 + s[2] * 9)); circ(s[0] * W, s[1] * H, 1.2, '#fff'); } c.globalAlpha = 1; }
  if (T.sun && !T.moon) {
    const sx = W * 0.7 - (bgOffset * 0.2 % W), sy = hy - (hy * (1 - T.sunY)) * 0.9, r = H * (T.sunY > 0.7 ? 0.1 : 0.07);
    const gl = c.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 3.2);
    gl.addColorStop(0, T.dimSun ? 'rgba(255,250,235,.35)' : 'rgba(255,240,180,.7)'); gl.addColorStop(1, 'rgba(255,240,180,0)');
    c.fillStyle = gl; c.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
    c.globalAlpha = T.dimSun ? 0.55 : 1; circ(sx, sy, r, T.sun); c.globalAlpha = 1;
  }
  for (const k of T.clouds) {
    const cx = ((k.x * W * 1.4 - bgOffset * 0.15 - clock * 4) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * 0.2, cy = k.y * hy, r = H * 0.05 * k.s;
    c.globalAlpha = T.rain ? 0.9 : 0.75;
    ell(cx, cy, r * 2.2, r * 0.7, T.cloud); ell(cx - r * 0.9, cy - r * 0.2, r, r * 0.75, T.cloud); ell(cx + r * 0.6, cy - r * 0.45, r * 1.2, r * 0.9, T.cloud);
  }
  c.globalAlpha = 1;
  if (T.kites) for (const k of kites) {
    const kx = ((k.x * W - bgOffset * 0.4) % W + W) % W, ky = k.y * H + Math.sin(clock * 1.3 + k.p) * 6, s = H * 0.03;
    c.save(); c.translate(kx, ky); c.rotate(Math.sin(clock * 2 + k.p) * 0.25);
    c.fillStyle = k.c; c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.8, 0); c.lineTo(0, s * 1.1); c.lineTo(-s * 0.8, 0); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -s); c.lineTo(0, s * 1.1); c.moveTo(-s * 0.8, 0); c.lineTo(s * 0.8, 0); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(0, s * 1.1); c.quadraticCurveTo(s * 2, s * 6, s * 6, H); c.stroke();
    c.restore();
  }
  hills(T.hills[0], bgOffset * 0.35, hy + 2, H * 0.13, 0.005, 1);
  if (T.skyline) skyline(bgOffset * 0.5, hy + 4);
  hills(T.hills[1], bgOffset * 0.7, hy + 4, H * (T.skyline ? 0.03 : 0.075), 0.011, 2);
  c.fillStyle = T.grass[0]; c.fillRect(0, hy + 3, W, H);
}
// far-off town: water tanks, flats and a mobile tower
function skyline(off, base) {
  const u = H * 0.012, span = W + 300;
  for (let i = 0; i < 26; i++) {
    const bx = ((i * 97 - off) % span + span) % span - 150, h = (3 + (i * 37 % 11)) * u, w = (5 + (i * 13 % 7)) * u;
    c.fillStyle = i % 3 ? '#9aa3a6' : '#8c9598'; c.fillRect(bx, base - h, w, h);
    if (T.night) { c.fillStyle = '#ffd27a'; for (let k = 0; k < 4; k++) if ((i + k) % 3 === 0) c.fillRect(bx + u * (1 + k % 2 * 2), base - h + u * (1 + k), u * 0.8, u * 0.6); }
    if (i % 5 === 2) { c.fillStyle = '#8c9598'; c.fillRect(bx + w / 2 - u * 0.2, base - h - u * 3, u * 0.4, u * 3); c.fillRect(bx + w / 2 - u * 1.5, base - h - u * 4.5, u * 3, u * 1.6); }
    if (i % 9 === 4) { line(bx + w / 2, base - h, bx + w / 2, base - h - u * 9, '#7f888b', 1); }
  }
}
function hills(col, off, base, amp, freq, seed) {
  c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8) {
    const t = x + off;
    c.lineTo(x, base - amp * (0.55 + 0.3 * Math.sin(t * freq + seed) + 0.15 * Math.sin(t * freq * 2.7 + seed * 3)));
  }
  c.lineTo(W, H); c.closePath(); c.fill();
}

// ===================================================================== rendering: sprite painters
function rr(x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function frr(x, y, w, h, r, col) { if (w <= 0 || h <= 0) return; c.fillStyle = col; rr(x, y, w, h, r); c.fill(); }
function circ(x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); c.fill(); }
function ell(x, y, rx, ry, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); c.fill(); }
function line(x1, y1, x2, y2, col, lw) { c.strokeStyle = col; c.lineWidth = Math.max(1, lw); c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function txt(s, x, y, size, col, weight) { if (size < 6) return; c.font = `${weight || 800} ${size}px 'Baloo 2', system-ui, sans-serif`; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); }
function shadow(x, y, w) { ell(x, y, w * 0.5, Math.max(1, w * 0.07), 'rgba(0,0,0,0.28)'); }

function drawBiker(x, y, s, o) {
  if (s < 2) return;
  shadow(x, y, s * 0.75);
  c.save(); c.translate(x, y);
  if (o.down) { drawDowned(s, o); c.restore(); return; }
  c.rotate(o.lean || 0);
  frr(-s * 0.075, -s * 0.4, s * 0.15, s * 0.4, s * 0.06, '#141414');
  frr(s * 0.13, -s * 0.34, s * 0.14, s * 0.075, s * 0.035, '#b9b9c2');
  frr(-s * 0.21, -s * 0.68, s * 0.42, s * 0.28, s * 0.09, o.bike);
  frr(-s * 0.11, -s * 0.5, s * 0.22, s * 0.085, s * 0.015, '#fff');
  if (s > 90) txt(o.plate || 'MH 12', 0, -s * 0.457, s * 0.06, '#111');
  frr(-s * 0.09, -s * 0.64, s * 0.18, s * 0.05, s * 0.02, o.brake ? '#ff3b3b' : '#9e1b22');
  if (o.brake) ell(0, -s * 0.615, s * 0.2, s * 0.06, 'rgba(255,60,60,.35)');
  if (o.cop) {
    const on = ((clock * 6) | 0) % 2;
    frr(-s * 0.2, -s * 0.77, s * 0.18, s * 0.07, s * 0.02, on ? '#ff2d2d' : '#5a0b0b');
    frr(s * 0.02, -s * 0.77, s * 0.18, s * 0.07, s * 0.02, on ? '#1c3dff' : '#0b1a5a');
  }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const side of [-1, 1]) {
    c.strokeStyle = o.pants; c.lineWidth = Math.max(1, s * 0.11); c.beginPath();
    if (o.kick === side) {
      c.moveTo(side * s * 0.1, -s * 0.76); c.lineTo(side * s * 0.45, -s * 0.73); c.lineTo(side * s * 0.74, -s * 0.7); c.stroke();
      ell(side * s * 0.8, -s * 0.7, s * 0.075, s * 0.05, '#222');
    } else {
      c.moveTo(side * s * 0.12, -s * 0.78); c.lineTo(side * s * 0.25, -s * 0.6); c.lineTo(side * s * 0.22, -s * 0.42); c.stroke();
      ell(side * s * 0.23, -s * 0.38, s * 0.05, s * 0.035, '#222');
    }
  }
  c.fillStyle = '#262626'; c.fillRect(-s * 0.4, -s * 0.97, s * 0.8, s * 0.04);
  for (const side of [-1, 1]) { line(side * s * 0.34, -s * 0.97, side * s * 0.37, -s * 1.1, '#262626', s * 0.02); ell(side * s * 0.37, -s * 1.13, s * 0.05, s * 0.035, '#5d6470'); }
  frr(-s * 0.2, -s * 1.17, s * 0.4, s * 0.46, s * 0.12, o.shirt);
  if (o.cop && s > 70) txt('POLICE', 0, -s * 0.98, s * 0.075, '#2b2b2b');
  else if (o.num && s > 60) txt(o.num, 0, -s * 0.95, s * 0.14, 'rgba(255,255,255,.85)');
  for (const side of [-1, 1]) line(side * s * 0.17, -s * 1.08, side * s * 0.33, -s * 0.98, o.shirt, s * 0.09);
  if (o.helmet) { circ(0, -s * 1.29, s * 0.15, o.helmet); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-s * 0.025, -s * 1.43, s * 0.05, s * 0.22); }
  else { circ(0, -s * 1.26, s * 0.12, '#c68642'); ell(0, -s * 1.31, s * 0.125, s * 0.1, '#1b1b1b'); }
  c.restore();
}
function drawDowned(s, o) {
  circ(-s * 0.32, -s * 0.13, s * 0.13, '#141414'); circ(s * 0.32, -s * 0.13, s * 0.13, '#141414');
  frr(-s * 0.36, -s * 0.33, s * 0.72, s * 0.18, s * 0.07, o.bike);
  line(-s * 0.5, -s * 0.08, -s * 0.12, -s * 0.05, o.pants, s * 0.1);
  frr(-s * 0.98, -s * 0.15, s * 0.5, s * 0.14, s * 0.06, o.shirt);
  circ(-s * 1.04, -s * 0.12, s * 0.12, o.helmet || '#1b1b1b');
  if (s > 40) txt('💫', -s * 0.9, -s * 0.45 + Math.sin(clock * 6) * s * 0.04, s * 0.26, '#fff');
}
function drawFamily(x, y, s, o) {
  shadow(x, y, s * 0.8); c.save(); c.translate(x, y);
  frr(-s * 0.07, -s * 0.3, s * 0.14, s * 0.3, s * 0.06, '#141414');
  frr(-s * 0.27, -s * 0.66, s * 0.54, s * 0.4, s * 0.18, o.bike);
  frr(-s * 0.1, -s * 0.47, s * 0.2, s * 0.08, s * 0.015, '#fff');
  frr(-s * 0.08, -s * 0.6, s * 0.16, s * 0.05, s * 0.02, '#a3161f');
  frr(-s * 0.2, -s * 1.34, s * 0.4, s * 0.5, s * 0.12, o.shirt);
  for (const side of [-1, 1]) line(side * s * 0.17, -s * 1.22, side * s * 0.34, -s * 1.06, o.shirt, s * 0.09);
  circ(0, -s * 1.44, s * 0.13, '#1b1b1b');
  circ(-s * 0.31, -s * 1.12, s * 0.085, '#c68642'); ell(-s * 0.31, -s * 1.17, s * 0.088, s * 0.05, '#1b1b1b');
  frr(-s * 0.22, -s * 1.08, s * 0.44, s * 0.52, s * 0.15, o.saree);
  c.fillStyle = o.saree2; c.beginPath(); c.moveTo(s * 0.15, -s * 1.02);
  c.quadraticCurveTo(s * 0.5, -s * 1.0 + Math.sin(clock * 9) * s * 0.06, s * 0.66, -s * 0.84); c.lineTo(s * 0.52, -s * 0.78);
  c.quadraticCurveTo(s * 0.35, -s * 0.92, s * 0.15, -s * 0.86); c.fill();
  circ(0, -s * 1.17, s * 0.12, '#1b1b1b'); circ(0, -s * 1.08, s * 0.06, '#111');
  line(-s * 0.2, -s * 0.62, -s * 0.33, -s * 0.46, o.saree, s * 0.08);
  c.restore();
}
function drawAuto(x, y, s, o) {
  shadow(x, y, s * 1.05); c.save(); c.translate(x, y);
  frr(-s * 0.46, -s * 0.2, s * 0.15, s * 0.2, s * 0.05, '#141414'); frr(s * 0.31, -s * 0.2, s * 0.15, s * 0.2, s * 0.05, '#141414');
  frr(-s * 0.47, -s * 0.66, s * 0.94, s * 0.5, s * 0.08, o.body);
  frr(-s * 0.5, -s * 1.06, s, s * 0.46, s * 0.22, o.top);
  frr(-s * 0.22, -s * 0.96, s * 0.44, s * 0.17, s * 0.05, '#4f6d7a');
  c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(-s * 0.47, -s * 0.53, s * 0.94, s * 0.08);
  if (s > 70) txt(o.phrase, 0, -s * 0.488, s * 0.052, '#c1121f');
  frr(-s * 0.43, -s * 0.4, s * 0.1, s * 0.06, s * 0.02, '#d62828'); frr(s * 0.33, -s * 0.4, s * 0.1, s * 0.06, s * 0.02, '#d62828');
  frr(-s * 0.11, -s * 0.36, s * 0.22, s * 0.08, s * 0.01, '#ffd60a');
  c.restore();
}
function drawCar(x, y, s, o) {
  shadow(x, y, s * 1.05); c.save(); c.translate(x, y);
  frr(-s * 0.46, -s * 0.16, s * 0.16, s * 0.16, s * 0.04, '#141414'); frr(s * 0.3, -s * 0.16, s * 0.16, s * 0.16, s * 0.04, '#141414');
  frr(-s * 0.4, -s * 0.8, s * 0.8, s * 0.36, s * 0.14, o.body);
  frr(-s * 0.33, -s * 0.75, s * 0.66, s * 0.23, s * 0.07, '#26323f');
  frr(-s * 0.5, -s * 0.52, s, s * 0.38, s * 0.1, o.body);
  frr(-s * 0.48, -s * 0.46, s * 0.16, s * 0.07, s * 0.02, '#c81d25'); frr(s * 0.32, -s * 0.46, s * 0.16, s * 0.07, s * 0.02, '#c81d25');
  frr(-s * 0.12, -s * 0.36, s * 0.24, s * 0.08, s * 0.01, '#fff');
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-s * 0.5, -s * 0.22, s, s * 0.06);
  c.restore();
}
function drawTruck(x, y, s, o) {
  shadow(x, y, s * 1.05); c.save(); c.translate(x, y);
  frr(-s * 0.47, -s * 0.22, s * 0.2, s * 0.22, s * 0.04, '#111'); frr(s * 0.27, -s * 0.22, s * 0.2, s * 0.22, s * 0.04, '#111');
  c.fillStyle = '#222'; c.fillRect(-s * 0.5, -s * 0.32, s, s * 0.09);
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : '#e63946'; c.fillRect(-s * 0.5 + i * s * 0.125, -s * 0.31, s * 0.125, s * 0.06); }
  frr(-s * 0.5, -s * 1.25, s, s * 0.94, s * 0.03, o.body);
  c.fillStyle = o.tarp; c.beginPath(); c.moveTo(-s * 0.5, -s * 1.22); c.quadraticCurveTo(0, -s * 1.5, s * 0.5, -s * 1.22); c.closePath(); c.fill();
  c.strokeStyle = o.trim; c.lineWidth = Math.max(1, s * 0.025); c.strokeRect(-s * 0.46, -s * 1.2, s * 0.92, s * 0.84);
  frr(-s * 0.36, -s * 1.1, s * 0.72, s * 0.46, s * 0.06, '#fff5d6');
  if (s > 45) { txt('HORN', 0, -s * 1.0, s * 0.13, '#d62828'); txt('OK', 0, -s * 0.87, s * 0.1, '#1d3557'); txt('PLEASE', 0, -s * 0.74, s * 0.1, '#2a9d8f'); }
  else { c.fillStyle = '#d62828'; c.fillRect(-s * 0.25, -s * 1.02, s * 0.5, s * 0.06); c.fillStyle = '#2a9d8f'; c.fillRect(-s * 0.25, -s * 0.8, s * 0.5, s * 0.06); }
  if (s > 110) txt(o.phrase, 0, -s * 0.52, s * 0.045, '#fff');
  frr(-s * 0.48, -s * 0.46, s * 0.08, s * 0.08, s * 0.02, '#d62828'); frr(s * 0.4, -s * 0.46, s * 0.08, s * 0.08, s * 0.02, '#d62828');
  for (let i = 0; i < 12; i++) { c.fillStyle = ['#ff006e', '#ffbe0b', '#3a86ff', '#06d6a0'][i % 4]; c.beginPath(); const tx = -s * 0.46 + i * s * 0.083; c.moveTo(tx, -s * 0.36); c.lineTo(tx + s * 0.04, -s * 0.36); c.lineTo(tx + s * 0.02, -s * 0.31); c.fill(); }
  if (s > 60) { line(0, -s * 0.23, 0, -s * 0.15, '#444', 1); circ(0, -s * 0.13, s * 0.025, '#f4d35e'); for (const dx of [-1, 0, 1]) ell(dx * s * 0.02, -s * 0.08, s * 0.008, s * 0.03, '#2b9348'); }
  c.restore();
}
function drawBus(x, y, s, o) {
  shadow(x, y, s * 1.05); c.save(); c.translate(x, y);
  frr(-s * 0.46, -s * 0.2, s * 0.18, s * 0.2, s * 0.04, '#111'); frr(s * 0.28, -s * 0.2, s * 0.18, s * 0.2, s * 0.04, '#111');
  frr(-s * 0.32, -s * 1.31, s * 0.3, s * 0.13, s * 0.04, '#2a9d8f'); frr(0, -s * 1.28, s * 0.26, s * 0.1, s * 0.04, '#e9c46a');
  frr(-s * 0.5, -s * 1.2, s, s * 0.62, s * 0.1, o.top);
  frr(-s * 0.5, -s * 0.64, s, s * 0.48, s * 0.04, o.body);
  frr(-s * 0.42, -s * 1.08, s * 0.84, s * 0.32, s * 0.05, '#22313f');
  frr(-s * 0.3, -s * 1.17, s * 0.6, s * 0.075, s * 0.02, '#111');
  if (s > 60) txt(o.dest, 0, -s * 1.13, s * 0.055, '#ffb703');
  line(s * 0.36, -s * 1.2, s * 0.36, -s * 0.5, '#555', s * 0.015); line(s * 0.44, -s * 1.2, s * 0.44, -s * 0.5, '#555', s * 0.015);
  for (let i = 0; i < 6; i++) line(s * 0.36, -s * 1.15 + i * s * 0.11, s * 0.44, -s * 1.15 + i * s * 0.11, '#555', s * 0.012);
  frr(-s * 0.47, -s * 0.56, s * 0.1, s * 0.08, s * 0.02, '#d62828'); frr(s * 0.37, -s * 0.56, s * 0.1, s * 0.08, s * 0.02, '#d62828');
  frr(-s * 0.12, -s * 0.4, s * 0.24, s * 0.08, s * 0.01, '#ffd60a');
  c.restore();
}
function drawCow(x, y, s, o) {
  shadow(x, y, s * 0.95); c.save(); c.translate(x, y); c.scale(o.dir || 1, 1);
  const step = Math.sin(clock * 5) * s * 0.02;
  for (const [lx, ph] of [[-0.26, 1], [-0.16, -1], [0.18, -1], [0.28, 1]]) { c.fillStyle = '#e3dccd'; c.fillRect(s * lx, -s * 0.28, s * 0.06, s * 0.28 + ph * step); c.fillStyle = '#333'; c.fillRect(s * lx, -s * 0.03 + ph * step, s * 0.06, s * 0.03); }
  ell(0, -s * 0.38, s * 0.36, s * 0.16, '#f5f1e8');
  ell(s * 0.16, -s * 0.53, s * 0.1, s * 0.07, '#f5f1e8');
  ell(-s * 0.12, -s * 0.4, s * 0.08, s * 0.06, '#c9a27a'); ell(s * 0.05, -s * 0.32, s * 0.06, s * 0.04, '#c9a27a');
  c.strokeStyle = '#e3dccd'; c.lineWidth = Math.max(1, s * 0.03); c.beginPath(); c.moveTo(-s * 0.34, -s * 0.44); c.quadraticCurveTo(-s * 0.44, -s * 0.34, -s * 0.4, -s * 0.18); c.stroke();
  ell(-s * 0.4, -s * 0.17, s * 0.025, s * 0.04, '#555');
  ell(s * 0.33, -s * 0.44, s * 0.08, s * 0.08, '#f5f1e8');
  ell(s * 0.42, -s * 0.42, s * 0.1, s * 0.07, '#f5f1e8'); ell(s * 0.5, -s * 0.4, s * 0.04, s * 0.045, '#d9a5a0');
  c.strokeStyle = '#d8c9a8'; c.lineWidth = Math.max(1, s * 0.025); c.beginPath(); c.moveTo(s * 0.38, -s * 0.48); c.quadraticCurveTo(s * 0.36, -s * 0.6, s * 0.43, -s * 0.62); c.stroke();
  ell(s * 0.34, -s * 0.47, s * 0.04, s * 0.02, '#e8e0cf');
  for (let i = 0; i < 5; i++) circ(s * (0.27 + i * 0.012), -s * (0.43 - i * 0.04), s * 0.022, i % 2 ? '#ffbe0b' : '#ff7b00');
  c.restore();
}
function drawPickup(e, x, y, s) {
  const bob = Math.sin(clock * 5 + e.z * 0.01) * s * 0.12;
  shadow(x, y, s * 0.6);
  c.save(); c.translate(x, y - s * 0.6 + bob);
  if (e.type === 'cash') {
    c.rotate(Math.sin(clock * 3 + e.z) * 0.2);
    frr(-s * 0.5, -s * 0.26, s, s * 0.52, s * 0.05, '#8fd19e');
    c.strokeStyle = '#2d6a4f'; c.lineWidth = Math.max(1, s * 0.05); c.strokeRect(-s * 0.42, -s * 0.19, s * 0.84, s * 0.38);
    txt('₹', 0, s * 0.02, s * 0.42, '#1b4332');
  } else {
    c.fillStyle = '#b5532c'; c.beginPath(); c.moveTo(-s * 0.38, -s * 0.3); c.lineTo(s * 0.38, -s * 0.3); c.lineTo(s * 0.26, s * 0.3); c.lineTo(-s * 0.26, s * 0.3); c.closePath(); c.fill();
    ell(0, -s * 0.3, s * 0.38, s * 0.09, '#7f3b1d'); ell(0, -s * 0.29, s * 0.32, s * 0.065, '#c58b4a');
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(1, s * 0.05);
    for (const dx of [-0.12, 0.12]) { c.beginPath(); c.moveTo(s * dx, -s * 0.4); c.quadraticCurveTo(s * (dx + 0.1), -s * 0.55, s * dx, -s * 0.7 - Math.sin(clock * 4) * s * 0.04); c.stroke(); }
  }
  c.restore();
}
function drawHazard(e, x, y, s) {
  if (e.type === 'pothole') { ell(x, y - s * 0.02, s * 0.5, s * 0.11, '#5b5b62'); ell(x, y - s * 0.02, s * 0.42, s * 0.08, '#18181c'); }
  else { const h = Math.max(2, s * 0.022), n = 16; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#111' : '#ffd60a'; c.fillRect(x - s / 2 + i * s / n, y - h, s / n + 1, h); } }
}

// A light that should stay bright after dusk (drawn in the lighting pass, after the scene is darkened)
function glow(x, y, r, rgb, a = 0.55) { if (glowRec) { glowRec.push([x - SC0, y - SC0 * 1.7, r, rgb, a]); return; } if (T.lights && y <= curClip + 2 && glows.length < 90 && r > 1) glows.push({ x, y, r, rgb, a }); }
// One person, front-on. u = shoulder width in pixels; walk = leg phase (0 = standing still)
function drawPerson(x, y, u, o, walk = 0, umb = false) {
  const h = u * 3.7 * o.h, legH = h * 0.45, bodyH = h * 0.34, headR = h * 0.075, sw = walk ? Math.sin(walk) * u * 0.22 : 0, top = y - legH - bodyH;
  if (u < 1.2) { frr(x - u * 0.4, y - h, u * 0.8, h, u * 0.3, o.top); return; }
  if (o.woman) {
    const salwar = o.dupatta;
    line(x - u * 0.12, y - legH * 0.6, x - u * 0.12 - sw, y, salwar, u * 0.22); line(x + u * 0.12, y - legH * 0.6, x + u * 0.12 + sw, y, salwar, u * 0.22);
    frr(x - u * 0.38, top, u * 0.76, bodyH + legH * 0.5, u * 0.2, o.top);
    line(x - u * 0.3, top + bodyH * 0.1, x + u * 0.28, top + bodyH * 0.75, o.dupatta, u * 0.16);
  } else {
    line(x - u * 0.13, y - legH, x - u * 0.13 + sw, y, o.low, u * 0.24); line(x + u * 0.13, y - legH, x + u * 0.13 - sw, y, o.low, u * 0.24);
    frr(x - u * 0.4, top, u * 0.8, bodyH + u * 0.12, u * 0.18, o.top);
  }
  line(x - u * 0.36, top + bodyH * 0.15, x - u * 0.44 - sw * 0.6, top + bodyH * 0.85, o.top, u * 0.15);
  line(x + u * 0.36, top + bodyH * 0.15, x + u * 0.44 + sw * 0.6, top + bodyH * 0.85, o.top, u * 0.15);
  circ(x - u * 0.45 - sw * 0.6, top + bodyH * 0.9, u * 0.07, o.skin); circ(x + u * 0.45 + sw * 0.6, top + bodyH * 0.9, u * 0.07, o.skin);
  const hy = top - headR * 0.85;
  circ(x, hy, headR, o.skin);
  ell(x, hy - headR * 0.45, headR * 1.02, headR * 0.6, o.hair);
  if (o.woman) circ(x, hy - headR * 0.2, headR * 0.45, o.hair);
  if (umb) {
    line(x + u * 0.42, top + bodyH * 0.8, x + u * 0.42, y - h * 1.12, '#333', u * 0.07);
    c.fillStyle = o.umb; c.beginPath(); c.ellipse(x + u * 0.42, y - h * 1.1, u * 1.05, u * 0.55, 0, Math.PI, 0); c.closePath(); c.fill();
  }
}
function drawDog(x, y, s, dir) {
  c.save(); c.translate(x, y); c.scale(dir, 1);
  const st = Math.sin(clock * 3) * s * 0.01;
  for (const lx of [-0.22, -0.12, 0.14, 0.22]) frr(s * lx, -s * 0.2, s * 0.05, s * 0.2 + st, 0, '#8a5a2b');
  ell(0, -s * 0.24, s * 0.28, s * 0.1, '#b07a43');
  ell(s * 0.3, -s * 0.32, s * 0.1, s * 0.08, '#b07a43'); ell(s * 0.38, -s * 0.3, s * 0.07, s * 0.04, '#9c6a37');
  ell(s * 0.26, -s * 0.38, s * 0.03, s * 0.05, '#7a4a1f');
  line(-s * 0.26, -s * 0.28, -s * 0.38, -s * 0.38 + Math.sin(clock * 12) * s * 0.04, '#b07a43', s * 0.04);
  c.restore();
}
// people crossing the road (traffic entity): a family or friends, sometimes holding umbrellas
function drawPeds(x, y, s, e) {
  const ps = e.data.people, n = ps.length, u = s / n;
  const walking = e.st === 'cross', hop = (e.hop || 0) * u * 0.9;
  ps.forEach((p, i) => {
    const px = x + (i - (n - 1) / 2) * u * 1.05;
    shadow(px, y, u * 1.1);
    drawPerson(px, y - hop * Math.sin(Math.PI * (e.hop || 0)), u, p, walking ? clock * (e.run > 0 ? 17 : 9) + p.ph : 0, T.rain && !p.kid);
  });
}

const SCN2 = {
  shop(x, y, s, o) {
    const h = s * o.h, gf = s * 0.4, lit = T.lights;
    frr(x - s * 0.5, y - h, s, h, 0, o.wall);
    if (s < 14) { frr(x - s * 0.48, y - gf - s * 0.13, s * 0.96, s * 0.13, 0, o.board); frr(x - s * 0.44, y - gf + s * 0.02, s * 0.88, gf, 0, '#3b2f2a'); return; }
    c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x - s * 0.5, y - h, s, s * 0.03);
    if (o.h > 0.62) {
      for (const k of [-0.34, 0.14]) frr(x + s * k, y - h + s * 0.07, s * 0.2, s * 0.12, 0, lit ? '#ffd27a' : '#4a5d78');
      frr(x - s * 0.46, y - gf - s * 0.2, s * 0.92, s * 0.02, 0, '#666');
      for (let i = 0; i < 9; i++) c.fillRect(x - s * 0.45 + i * s * 0.11, y - gf - s * 0.2, Math.max(1, s * 0.01), s * 0.06);
      if (lit) for (const k of [-0.24, 0.24]) glow(x + s * k, y - h + s * 0.13, s * 0.22, '255,210,120', 0.35);
    }
    if (o.tank) frr(x + s * 0.2, y - h - s * 0.13, s * 0.17, s * 0.13, s * 0.03, '#1b1b1b');
    frr(x - s * 0.48, y - gf - s * 0.13, s * 0.96, s * 0.13, s * 0.01, o.board);
    if (s > 60) txt(o.name, x, y - gf - s * 0.063, s * 0.062, '#fff');
    frr(x - s * 0.44, y - gf + s * 0.02, s * 0.88, gf - s * 0.02, 0, lit ? '#6b5136' : '#3b2f2a');
    const sh = (gf - s * 0.02) * (0.12 + o.shutter * 0.35);
    c.fillStyle = '#8d9399'; c.fillRect(x - s * 0.44, y - gf + s * 0.02, s * 0.88, sh);
    if (s > 30) { c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 1; i < 5; i++) c.fillRect(x - s * 0.44, y - gf + s * 0.02 + sh * i / 5, s * 0.88, 1); }
    if (o.goods) {
      const gc = ['#e63946', '#ffd60a', '#2a9d8f', '#3a86ff', '#f77f00', '#ffffff'];
      for (let i = 0; i < 6; i++) frr(x - s * 0.4 + i * s * 0.135, y - s * 0.16 - (i % 2) * s * 0.06, s * 0.1, s * 0.09, s * 0.01, gc[(i + o.name.length) % 6]);
      frr(x - s * 0.42, y - s * 0.07, s * 0.84, s * 0.07, 0, '#7a5a3a');
    }
    if (o.awn) {
      c.fillStyle = o.awn; c.beginPath(); c.moveTo(x - s * 0.5, y - gf + s * 0.01); c.lineTo(x + s * 0.5, y - gf + s * 0.01); c.lineTo(x + s * 0.55, y - gf + s * 0.11); c.lineTo(x - s * 0.55, y - gf + s * 0.11); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 6; i++) c.fillRect(x - s * 0.5 + i * s * 0.18, y - gf + s * 0.01, s * 0.07, s * 0.1);
    }
    if (lit) glow(x, y - gf - s * 0.03, s * 0.45, '255,225,170', 0.22);
  },
  garbage(x, y, s, o) {
    if (o.bin) {
      const bx = x + o.f * s * 0.3;
      frr(bx - s * 0.17, y - s * 0.36, s * 0.34, s * 0.36, s * 0.03, '#2f7d3a'); frr(bx - s * 0.19, y - s * 0.4, s * 0.38, s * 0.06, s * 0.02, '#245f2c');
      ell(bx, y - s * 0.42, s * 0.16, s * 0.06, '#6b5d4a');
    }
    ell(x, y - s * 0.05, s * 0.5, s * 0.12, '#6b5d4a'); ell(x - s * 0.12, y - s * 0.12, s * 0.3, s * 0.11, '#7d6e57'); ell(x + s * 0.16, y - s * 0.1, s * 0.22, s * 0.09, '#5e5244');
    const bits = ['#3a86ff', '#e63946', '#ffffff', '#ffbe0b', '#2a9d8f', '#111111', '#ff70a6'];
    for (let i = 0; i < 11; i++) circ(x + (((i * 37) % 17) / 17 - 0.5) * s * 0.8, y - s * (0.04 + ((i * 13) % 7) / 7 * 0.16), s * 0.035, bits[i % bits.length]);
    ell(x - s * 0.32, y - s * 0.1, s * 0.11, s * 0.1, '#222'); ell(x + s * 0.34, y - s * 0.08, s * 0.1, s * 0.08, '#e9e9e9');
    frr(x + s * 0.02, y - s * 0.21, s * 0.16, s * 0.1, s * 0.01, '#c8a26b');
    if (o.dog) drawDog(x - o.f * s * 0.55, y, s * 0.5, o.f);
  },
  cart(x, y, s, o) {
    const u = s * 0.24, rain = T.rain;
    for (const b of o.buyers) drawPerson(x + s * (0.3 - o.buyers.indexOf(b) * 0.3), y, u, b, 0, rain);
    drawPerson(x + s * 0.05, y - s * 0.02, u, o.vendor);
    for (const wx of [-0.3, 0.3]) { c.strokeStyle = '#222'; c.lineWidth = Math.max(1, s * 0.025); c.beginPath(); c.arc(x + s * wx, y - s * 0.13, s * 0.13, 0, Math.PI * 2); c.stroke(); }
    frr(x - s * 0.45, y - s * 0.38, s * 0.9, s * 0.2, 0, o.cloth);
    frr(x - s * 0.48, y - s * 0.42, s * 0.96, s * 0.05, 0, '#8b5a2b');
    frr(x - s * 0.36, y - s * 0.62, s * 0.72, s * 0.2, s * 0.02, 'rgba(220,240,255,.55)');
    for (let i = 0; i < 12; i++) circ(x - s * 0.3 + (i % 6) * s * 0.12, y - s * (0.48 + Math.floor(i / 6) * 0.07), s * 0.035, o.food);
    if (o.umb) {
      line(x - s * 0.4, y - s * 0.42, x - s * 0.4, y - s * 1.05, '#555', s * 0.02);
      c.fillStyle = o.cloth; c.beginPath(); c.ellipse(x - s * 0.4, y - s * 1.02, s * 0.5, s * 0.2, 0, Math.PI, 0); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(x - s * 0.4, y - s * 1.22); c.lineTo(x - s * 0.6, y - s * 1.02); c.lineTo(x - s * 0.5, y - s * 1.02); c.closePath(); c.fill();
    } else {
      for (const px of [-0.44, 0.42]) line(x + s * px, y - s * 0.42, x + s * px, y - s * 0.9, '#555', s * 0.018);
      frr(x - s * 0.5, y - s * 0.96, s, s * 0.08, s * 0.02, o.cloth);
    }
    frr(x - s * 0.36, y - s * 0.8, s * 0.72, s * 0.13, s * 0.02, '#ffd60a');
    if (s > 50) txt(o.name, x, y - s * 0.735, s * 0.085, '#6a040f');
    glow(x, y - s * 0.75, s * 0.7, '255,220,140', 0.5);
  },
  crowd(x, y, s, o) {
    const n = o.people.length, u = s * 0.35;
    o.people.forEach((p, i) => { const px = x + (i - (n - 1) / 2) * u * 1.15; shadow(px, y, u); drawPerson(px, y, u, p, 0, T.rain && !p.kid); });
  },
  pole(x, y, s, o) {
    const top = y - s * 5.2;
    if (o.poster) frr(x - s * 0.5, y - s * 2.1, s, s * 0.8, 0, o.poster);
    line(x, y, x, top, '#a19f98', s * 0.32);
    line(x - s * 1.2, top + s * 0.3, x + s * 1.2, top + s * 0.3, '#6e6e6e', s * 0.12);
    if (o.tr) frr(x - s * 0.55, top + s * 1.6, s * 1.1, s * 0.9, s * 0.08, '#6b7b6e');
    c.strokeStyle = '#1b1b1b'; c.lineWidth = Math.max(1, s * 0.05);
    for (const k of [-1.1, -0.4, 0.4, 1.1]) {
      c.beginPath(); c.moveTo(x + s * k, top + s * 0.3); c.quadraticCurveTo(x + s * k * 2.4, top + s * (1.4 + Math.abs(k) * 0.3), x + s * k * 4.5, top + s * 0.9); c.stroke();
    }
    c.beginPath(); c.moveTo(x - s * 0.15, top + s * 1.1); c.bezierCurveTo(x + s * 0.9, top + s * 1.6, x - s * 0.9, top + s * 2.1, x + s * 0.2, top + s * 2.4); c.stroke();
  },
  hut(x, y, s, o) {
    frr(x - s * 0.4, y - s * 0.34, s * 0.8, s * 0.34, s * 0.02, o.wall);
    c.fillStyle = o.roof; c.beginPath(); c.moveTo(x - s * 0.5, y - s * 0.3); c.lineTo(x - s * 0.1, y - s * 0.62); c.lineTo(x + s * 0.1, y - s * 0.62); c.lineTo(x + s * 0.5, y - s * 0.3); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 8; i++) { const f = i / 7; c.moveTo(x - s * 0.1 + f * s * 0.2, y - s * 0.62); c.lineTo(x - s * 0.5 + f * s, y - s * 0.3); }
    c.stroke();
    frr(x - s * 0.08, y - s * 0.24, s * 0.16, s * 0.24, 0, '#3d2b1f');
    frr(x + s * 0.18, y - s * 0.22, s * 0.12, s * 0.09, 0, T.lights ? '#ffcf70' : '#2b2b2b');
    if (T.lights) glow(x + s * 0.24, y - s * 0.18, s * 0.2, '255,200,110', 0.5);
    frr(x - s * 0.62, y - s * 0.1, s * 0.28, s * 0.05, 0, '#b08850'); for (const lx of [-0.6, -0.36]) c.fillRect(x + s * lx, y - s * 0.07, Math.max(1, s * 0.02), s * 0.07);
  },
  hay(x, y, s) {
    c.fillStyle = '#d9b44a'; c.beginPath(); c.moveTo(x - s * 0.45, y); c.quadraticCurveTo(x - s * 0.45, y - s * 0.8, x, y - s * 0.85); c.quadraticCurveTo(x + s * 0.45, y - s * 0.8, x + s * 0.45, y); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,80,20,.35)'; c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < 5; i++) { c.moveTo(x - s * 0.42, y - s * i * 0.16); c.quadraticCurveTo(x, y - s * i * 0.16 - s * 0.05, x + s * 0.42, y - s * i * 0.16); }
    c.stroke(); line(x, y - s * 0.85, x, y - s * 1.05, '#6b4423', s * 0.03);
  },
  rock(x, y, s, o) {
    c.fillStyle = o.c; c.beginPath(); c.moveTo(x - s * 0.5, y); c.lineTo(x - s * 0.42, y - s * 0.3); c.lineTo(x - s * 0.15, y - s * 0.5); c.lineTo(x + s * 0.22, y - s * 0.45); c.lineTo(x + s * 0.48, y - s * 0.18); c.lineTo(x + s * 0.5, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(x - s * 0.15, y - s * 0.5); c.lineTo(x + s * 0.22, y - s * 0.45); c.lineTo(x + s * 0.05, y - s * 0.3); c.closePath(); c.fill();
    ell(x - s * 0.2, y - s * 0.02, s * 0.2, s * 0.04, '#4f7a3a');
  },
  wall(x, y, s, o) {
    frr(x - s * 0.5, y - s * 0.2, s, s * 0.2, 0, o.col);
    frr(x - s * 0.52, y - s * 0.22, s * 1.04, s * 0.03, 0, '#9b8f7a');
    c.fillStyle = 'rgba(80,60,40,.18)'; c.fillRect(x - s * 0.5, y - s * 0.04, s, s * 0.04);
    if (s > 80) txt(o.ad, x, y - s * 0.1, s * 0.05, '#b5171f');
  },
};

const SCN = {
  palm(x, y, s, o) {
    c.strokeStyle = '#7a5230'; c.lineWidth = Math.max(1, s * 0.07); c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - s * 0.2 * o.f, y - s * 0.9, x + s * 0.08 * o.f, y - s * 1.7); c.stroke();
    const tx = x + s * 0.08 * o.f, ty = y - s * 1.7;
    c.strokeStyle = o.g; c.lineWidth = Math.max(1, s * 0.06);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + i * (Math.PI / 6), ex = tx + Math.cos(a) * s * 0.6, ey = ty + Math.sin(a) * s * 0.3 + s * 0.3 * (1 - Math.abs(Math.sin(a)));
      c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * s * 0.35, ty + Math.sin(a) * s * 0.4 - s * 0.05, ex, ey); c.stroke();
    }
    circ(tx, ty + s * 0.05, s * 0.05, '#5b3a1e');
  },
  tree(x, y, s, o) {
    frr(x - s * 0.06, y - s * 0.62, s * 0.12, s * 0.62, s * 0.03, '#6b4423');
    circ(x - s * 0.22, y - s * 0.72, s * 0.28, o.g1); circ(x + s * 0.22, y - s * 0.76, s * 0.27, o.g1); circ(x, y - s * 0.98, s * 0.33, o.g2);
  },
  milestone(x, y, s, o) {
    frr(x - s * 0.5, y - s * 0.8, s, s * 0.8, s * 0.04, '#f4f4f4');
    c.fillStyle = '#ffc300'; c.beginPath(); c.moveTo(x - s * 0.5, y - s * 0.8); c.arc(x, y - s * 0.8, s * 0.5, Math.PI, 0); c.closePath(); c.fill();
    if (s > 16) { txt(o.t1, x, y - s * 0.93, s * 0.19, '#222'); txt(o.t2, x, y - s * 0.48, s * 0.24, '#222'); }
  },
  billboard(x, y, s, o) {
    frr(x - s * 0.36, y - s * 0.5, s * 0.04, s * 0.5, 0, '#555'); frr(x + s * 0.32, y - s * 0.5, s * 0.04, s * 0.5, 0, '#555');
    frr(x - s * 0.5, y - s * 0.94, s, s * 0.46, s * 0.02, o.bg);
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = Math.max(1, s * 0.012); c.strokeRect(x - s * 0.47, y - s * 0.91, s * 0.94, s * 0.4);
    if (s > 40) o.lines.forEach((l, i) => txt(l, x, y - s * 0.94 + s * 0.46 * (i + 1) / (o.lines.length + 1), s * 0.075, o.fg));
  },
  dhaba(x, y, s, o) {
    frr(x - s * 0.5, y - s * 0.42, s, s * 0.42, 0, o.wall);
    c.fillStyle = '#7d8597'; c.beginPath(); c.moveTo(x - s * 0.56, y - s * 0.42); c.lineTo(x + s * 0.56, y - s * 0.42); c.lineTo(x + s * 0.48, y - s * 0.55); c.lineTo(x - s * 0.48, y - s * 0.55); c.closePath(); c.fill();
    frr(x - s * 0.4, y - s * 0.74, s * 0.8, s * 0.16, s * 0.02, '#c1121f');
    if (s > 50) txt(o.name, x, y - s * 0.66, s * 0.085, '#ffd60a');
    frr(x - s * 0.1, y - s * 0.3, s * 0.2, s * 0.3, 0, '#3d2b1f');
    frr(x - s * 0.4, y - s * 0.32, s * 0.18, s * 0.12, 0, '#ffe8a3'); frr(x + s * 0.22, y - s * 0.32, s * 0.18, s * 0.12, 0, '#ffe8a3');
    frr(x + s * 0.18, y - s * 0.1, s * 0.28, s * 0.04, 0, '#a47148'); c.fillStyle = '#6b4423'; c.fillRect(x + s * 0.19, y - s * 0.07, s * 0.02, s * 0.07); c.fillRect(x + s * 0.43, y - s * 0.07, s * 0.02, s * 0.07);
    for (let i = 0; i < 10; i++) circ(x - s * 0.45 + i * s * 0.1, y - s * 0.42 + Math.sin(i) * s * 0.01, Math.max(1, s * 0.012), ['#ff006e', '#ffbe0b', '#3a86ff', '#06d6a0'][(i + ((clock * 3) | 0)) % 4]);
  },
  chai(x, y, s) {
    line(x, y - s * 0.45, x, y - s * 0.95, '#444', s * 0.03);
    for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fff' : '#e63946'; c.beginPath(); c.moveTo(x, y - s * 1.05); c.lineTo(x - s * 0.5 + i * s / 6, y - s * 0.82); c.lineTo(x - s * 0.5 + (i + 1) * s / 6, y - s * 0.82); c.closePath(); c.fill(); }
    frr(x - s * 0.4, y - s * 0.45, s * 0.8, s * 0.3, s * 0.03, '#8b5a2b');
    circ(x - s * 0.25, y - s * 0.12, s * 0.11, '#222'); circ(x + s * 0.25, y - s * 0.12, s * 0.11, '#222');
    frr(x - s * 0.28, y - s * 0.42, s * 0.56, s * 0.13, s * 0.02, '#ffd60a');
    if (s > 40) txt('CHAI ₹10', x, y - s * 0.355, s * 0.1, '#6a040f');
  },
  temple(x, y, s) {
    frr(x - s * 0.5, y - s * 0.12, s, s * 0.12, 0, '#d9d2c5');
    frr(x - s * 0.32, y - s * 0.56, s * 0.64, s * 0.44, 0, '#fffaf0');
    frr(x - s * 0.1, y - s * 0.44, s * 0.2, s * 0.32, s * 0.1, '#5a3e2b');
    c.fillStyle = '#f6a14b'; c.beginPath(); c.moveTo(x - s * 0.3, y - s * 0.56); c.quadraticCurveTo(x - s * 0.24, y - s * 1.05, x, y - s * 1.22); c.quadraticCurveTo(x + s * 0.24, y - s * 1.05, x + s * 0.3, y - s * 0.56); c.closePath(); c.fill();
    circ(x, y - s * 1.24, s * 0.035, '#ffd60a');
    line(x, y - s * 1.24, x, y - s * 1.48, '#555', s * 0.012);
    c.fillStyle = '#ff7b00'; c.beginPath(); c.moveTo(x, y - s * 1.48); c.lineTo(x + s * 0.18, y - s * 1.43 + Math.sin(clock * 6) * s * 0.02); c.lineTo(x, y - s * 1.37); c.closePath(); c.fill();
  },
  house(x, y, s, o) {
    const h = s * o.h;
    frr(x - s * 0.5, y - h, s, h, 0, o.col);
    c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x - s * 0.5, y - h, s, s * 0.04);
    const rows = Math.max(1, Math.floor(o.h / 0.3));
    for (let r = 0; r < rows; r++) for (let k = 0; k < 3; k++) { frr(x - s * 0.38 + k * s * 0.28, y - h + s * 0.1 + r * s * 0.28, s * 0.18, s * 0.13, 0, T.lights && (r + k) % 2 ? '#ffd27a' : '#3d5a80'); if (T.lights && (r + k) % 2) glow(x - s * 0.29 + k * s * 0.28, y - h + s * 0.16 + r * s * 0.28, s * 0.16, '255,210,120', 0.3); }
    frr(x - s * 0.08, y - s * 0.22, s * 0.16, s * 0.22, 0, '#6b4423');
    if (o.tank) frr(x + s * 0.18, y - h - s * 0.17, s * 0.2, s * 0.17, s * 0.04, '#222');
  },
  lamp(x, y, s, o) {
    line(x, y, x, y - s * 3.4, '#777', s * 0.12);
    line(x, y - s * 3.4, x - o.side * s * 1.2, y - s * 3.5, '#777', s * 0.1);
    const lx = x - o.side * s * 1.2, ly = y - s * 3.45;
    ell(lx, ly, s * 0.35, s * 0.12, T.lights ? '#fff1c8' : '#c9c9c0');
    glow(lx, ly + s * 0.3, s * 2.6, '255,200,110', 0.6);
  },
  limit(x, y, s, o) {
    line(x, y, x, y - s * 1.6, '#888', s * 0.06);
    circ(x, y - s * 1.9, s * 0.45, '#d62828'); circ(x, y - s * 1.9, s * 0.35, '#fff');
    txt(String(o.limit), x, y - s * 1.88, s * 0.34, '#111');
    if (s > 22) { frr(x - s * 0.7, y - s * 1.4, s * 1.4, s * 0.3, s * 0.04, '#1d3557'); txt(o.label, x, y - s * 1.25, s * 0.14, '#fff'); }
  },
  camera(x, y, s, o) {
    line(x, y, x, y - s * 2.6, '#777', s * 0.08);
    const cx = x - o.side * s * 0.55;
    line(x, y - s * 2.6, cx, y - s * 2.6, '#777', s * 0.06);
    frr(cx - s * 0.3, y - s * 2.78, s * 0.6, s * 0.26, s * 0.04, '#e0e0e0');
    circ(cx - o.side * s * 0.3, y - s * 2.65, s * 0.08, '#222');
    circ(cx + o.side * s * 0.2, y - s * 2.72, s * 0.035, ((clock * 3) | 0) % 2 ? '#ff2d2d' : '#5a0b0b');
    if (s > 22) { frr(x - s * 0.6, y - s * 2.1, s * 1.2, s * 0.32, s * 0.04, '#ffd60a'); txt('📸 CAMERA', x, y - s * 1.94, s * 0.14, '#111'); }
  },
  checkpost(x, y, s) {
    for (const lx of [-0.42, 0.38]) frr(x + s * lx, y - s * 0.3, s * 0.04, s * 0.3, 0, '#444');
    c.save(); rr(x - s * 0.48, y - s * 0.34, s * 0.96, s * 0.12, s * 0.02); c.clip();
    for (let i = -2; i < 14; i++) { c.fillStyle = i % 2 ? '#fff' : '#d62828'; c.beginPath(); const bx = x - s * 0.48 + i * s * 0.08; c.moveTo(bx, y - s * 0.22); c.lineTo(bx + s * 0.08, y - s * 0.22); c.lineTo(bx + s * 0.16, y - s * 0.34); c.lineTo(bx + s * 0.08, y - s * 0.34); c.fill(); }
    c.restore();
    const px = x + s * 0.2;
    frr(px - s * 0.06, y - s * 0.22, s * 0.05, s * 0.22, 0, '#a88a55'); frr(px + s * 0.01, y - s * 0.22, s * 0.05, s * 0.22, 0, '#a88a55');
    frr(px - s * 0.08, y - s * 0.48, s * 0.16, s * 0.27, s * 0.04, '#c9a86a');
    circ(px, y - s * 0.54, s * 0.06, '#c68642'); frr(px - s * 0.07, y - s * 0.62, s * 0.14, s * 0.05, s * 0.02, '#c9a86a');
    line(px + s * 0.08, y - s * 0.44, px + s * 0.2, y - s * 0.62, '#c9a86a', s * 0.035);
    frr(x - s * 0.45, y - s * 0.75, s * 0.5, s * 0.15, s * 0.02, '#1d3557');
    if (s > 40) txt('POLICE CHECKING', x - s * 0.2, y - s * 0.675, s * 0.055, '#fff');
  },
  bsign(x, y, s) {
    line(x, y, x, y - s * 1.6, '#888', s * 0.06);
    c.fillStyle = '#d62828'; c.beginPath(); c.moveTo(x, y - s * 2.4); c.lineTo(x + s * 0.48, y - s * 1.6); c.lineTo(x - s * 0.48, y - s * 1.6); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y - s * 2.22); c.lineTo(x + s * 0.34, y - s * 1.68); c.lineTo(x - s * 0.34, y - s * 1.68); c.closePath(); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.ellipse(x, y - s * 1.72, s * 0.16, s * 0.1, 0, Math.PI, 0); c.fill();
    if (s > 22) { frr(x - s * 0.7, y - s * 1.55, s * 1.4, s * 0.3, s * 0.04, '#ffd60a'); txt('SPEED BREAKER', x, y - s * 1.4, s * 0.13, '#111'); }
  },
  gate(x, y, s, o) {
    frr(x - s * 0.5, y - s * 0.48, s * 0.025, s * 0.48, 0, '#ddd'); frr(x + s * 0.475, y - s * 0.48, s * 0.025, s * 0.48, 0, '#ddd');
    frr(x - s * 0.5, y - s * 0.52, s, s * 0.08, s * 0.01, o.finish ? '#1d3557' : '#ff7b00');
    txt(o.text, x, y - s * 0.48, s * 0.05, '#fff');
    for (let i = 0; i < 26; i++) { const f = i / 25, gx = x - s * 0.48 + f * s * 0.96, gy = y - s * 0.44 + Math.sin(f * Math.PI * 3) ** 2 * s * 0.04; circ(gx, gy, Math.max(1, s * 0.008), i % 2 ? '#ffbe0b' : '#ff7b00'); }
  },
};

Object.assign(SCN, SCN2);

// Far-away roadside sprites are painted once into a small image and then just stamped (busy city streets have hundreds).
const CACHED = { shop: 1, cart: 1, crowd: 1, garbage: 1, hut: 1, wall: 1, house: 1, hay: 1, rock: 1 };
const SC0 = 40, sprCache = new Map();
let glowRec = null;
function drawSprite(type, x, y, s, o) {
  if (!CACHED[type] || s > SC0) return SCN[type](x, y, s, o);
  const mode = (T.lights ? 1 : 0) + (T.rain ? 2 : 0);
  let e = sprCache.get(o);
  if (!e || e.mode !== mode) {
    const k = Math.min(2, DPR), im = document.createElement('canvas');
    im.width = Math.ceil(SC0 * 2 * k); im.height = Math.ceil(SC0 * 1.8 * k);
    const main = c; c = im.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); glowRec = [];
    try { SCN[type](SC0, SC0 * 1.7, SC0, o); } finally { c = main; }
    e = { im, mode, glows: glowRec }; glowRec = null;
    sprCache.set(o, e);
    if (sprCache.size > 240) sprCache.delete(sprCache.keys().next().value);
  }
  const k = s / SC0;
  c.drawImage(e.im, x - SC0 * k, y - SC0 * 1.7 * k, SC0 * 2 * k, SC0 * 1.8 * k);
  for (const g of e.glows) glow(x + g[0] * k, y + g[1] * k, g[2] * k, g[3], g[4]);
}
const TINY = { garbage: 1, crowd: 1, cart: 1, pole: 1, rock: 1, hay: 1, wall: 1, milestone: 1 };
// ===================================================================== render
function inView(seg) { return seg.p1.camera.z > CAM_D; }
function render(showPlayer) {
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (shakeT > 0) c.translate(rand(-1, 1) * shakeT * 7, rand(-1, 1) * shakeT * 7);
  drawBackground();
  if (!segments.length) return;
  const baseSeg = findSeg(position), basePct = (position % SEG) / SEG;
  const pz = position + PLAYER_Z, pSeg = findSeg(pz), pPct = (pz % SEG) / SEG;
  const playerY = lerp(pSeg.p1.world.y, pSeg.p2.world.y, pPct);
  let maxy = H, x = 0, dx = -(baseSeg.curve * basePct);
  const last = Math.min(segments.length - 1, baseSeg.index + DRAW);
  for (let i = baseSeg.index; i <= last; i++) {
    const seg = segments[i];
    seg.ents.length = 0;
    seg.clip = maxy;
    project(seg.p1, playerX * ROAD_W - x, playerY + CAM_H, position);
    project(seg.p2, playerX * ROAD_W - x - dx, playerY + CAM_H, position);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAM_D || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    const f = (i - baseSeg.index) / DRAW;
    drawSeg(seg, T.fogD ? 1 - Math.exp(-f * f * T.fogD) : 0);
    maxy = seg.p2.screen.y;
  }
  // bin dynamic entities into segments
  const lo = baseSeg.index, hi = last;
  const bin = e => { const k = Math.floor(e.z / SEG); if (k >= lo && k <= hi && e.z - position > 60) segments[k].ents.push(e); };
  for (const h of hazards) bin(h);
  for (const p of pickups) if (!p.taken) bin(p);
  for (const t of traffic) bin(t);
  for (const r of riders) bin(r);
  if (cop) bin(cop);

  glows.length = 0;
  for (let i = last; i >= baseSeg.index; i--) {
    const seg = segments[i];
    if (!inView(seg)) continue;
    const clipY = seg.clip, ff = (i - baseSeg.index) / DRAW;
    c.globalAlpha = T.fogD > 6 ? clamp(Math.exp(-ff * ff * T.fogD) * 1.15, 0, 1) : 1;      // thick fog swallows far things
    if (c.globalAlpha < 0.03) continue;
    for (const sp of seg.sprites) {
      const sc = seg.p1.screen.scale, sw = SW[sp.type] * sc * W / 2;
      if (sw < 1.5 || (sw < 9 && TINY[sp.type])) continue;            // small roadside clutter isn't worth drawing far away
      let sx = seg.p1.screen.x + sc * sp.x * ROAD_W * W / 2;
      if (sp.type !== 'gate') sx += Math.sign(sp.x) * sw / 2;
      const sy = seg.p1.screen.y;
      if (sx + sw * 1.5 < 0 || sx - sw * 1.5 > W) continue;
      withClip(clipY, sy, () => drawSprite(sp.type, sx, sy, sw, sp.data));
    }
    if (seg.ents.length) {
      seg.ents.sort((a, b) => (a.kind === 'hazard' ? 1e9 : 0) + b.z - ((b.kind === 'hazard' ? 1e9 : 0) + a.z));
      for (const e of seg.ents) {
        if (seg === pSeg && showPlayer && e.z < pz) continue;
        drawEnt(e, seg, clipY);
      }
    }
    if (seg === pSeg && showPlayer) {
      drawPlayer(pSeg, pPct);
      for (const e of seg.ents) if (e.z < pz) drawEnt(e, seg, clipY);
    }
  }
  c.globalAlpha = 1;
  lighting(showPlayer);

  for (const b of bubbles) drawBubble(b);
  bubbles.length = 0;
  if (T.night) {
    const g = c.createRadialGradient(W / 2, H * 0.95, H * 0.15, W / 2, H * 0.6, W * 0.7);
    g.addColorStop(0, 'rgba(5,5,25,0)'); g.addColorStop(1, 'rgba(5,5,25,.5)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  if (T.rain) {
    c.strokeStyle = 'rgba(210,225,255,.38)'; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 150; i++) { const rx = Math.random() * W, ry = Math.random() * H; c.moveTo(rx, ry); c.lineTo(rx - 4, ry + 16); }
    c.stroke();
  }
  if (lightT > 0) { c.fillStyle = `rgba(235,240,255,${lightT * (Math.sin(clock * 70) > 0 ? 1.6 : 0.5)})`; c.fillRect(0, 0, W, H); }
  if (flashT > 0) { c.fillStyle = `rgba(255,255,255,${flashT * 2})`; c.fillRect(0, 0, W, H); }
}
// Soft light blobs are pre-drawn once per colour; stamping an image is far cheaper than a new gradient per light.
const glowCache = new Map();
function glowImg(rgb, a) {
  const k = rgb + a; let im = glowCache.get(k);
  if (!im) {
    im = document.createElement('canvas'); im.width = im.height = 64;
    const g = im.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.4, `rgba(${rgb},${a * 0.45})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowCache.set(k, im);
  }
  return im;
}
// Time of day: darken/tint the whole scene, then add back the lights (lamps, shops, tail lights, your headlight, the moon).
function lighting(showPlayer) {
  if (T.mul) { c.globalCompositeOperation = 'multiply'; c.fillStyle = T.mul; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
  if (T.moon && T.sun) {
    const hy = H * HORIZON, sx = W * 0.7 - (bgOffset * 0.2 % W), sy = hy * 0.35, r = H * 0.05;
    const gl = c.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 3.2);
    gl.addColorStop(0, 'rgba(255,255,230,.3)'); gl.addColorStop(1, 'rgba(255,255,230,0)');
    c.fillStyle = gl; c.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
    c.globalAlpha = T.dimSun ? 0.5 : 1; circ(sx, sy, r, '#f4f1d0'); circ(sx - r * 0.3, sy - r * 0.2, r * 0.18, 'rgba(0,0,0,.08)'); circ(sx + r * 0.25, sy + r * 0.3, r * 0.12, 'rgba(0,0,0,.08)'); c.globalAlpha = 1;
  }
  if (!T.lights) return;
  c.globalCompositeOperation = 'lighter';
  for (const g of glows) c.drawImage(glowImg(g.rgb, g.a), g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
  if (showPlayer) {
    const g = c.createLinearGradient(0, H * 0.9, 0, H * HORIZON);
    g.addColorStop(0, 'rgba(255,240,190,.2)'); g.addColorStop(1, 'rgba(255,240,190,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(W / 2 - W * 0.04, H * 0.88); c.lineTo(W / 2 + W * 0.04, H * 0.88); c.lineTo(W / 2 + W * 0.25, H * HORIZON + 10); c.lineTo(W / 2 - W * 0.25, H * HORIZON + 10); c.closePath(); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
}
// Speech bubble over a rider who's talking.
function drawBubble(b) {
  const fs = clamp(b.s * 0.45, 13, 21);
  c.save(); c.globalAlpha = b.a;
  c.font = `800 ${fs}px "Baloo 2", sans-serif`;
  const tw = Math.min(c.measureText(b.text).width, W * 0.42), pad = fs * 0.6, bw = tw + pad * 2, bh = fs * 1.55;
  const x = clamp(b.x - bw / 2, 6, W - bw - 6), y = Math.max(52, b.y - bh - 8), tx = clamp(b.x, x + 14, x + bw - 14);
  c.fillStyle = '#fffdf2'; c.strokeStyle = '#1a1020'; c.lineWidth = 2.5;
  rr(x, y, bw, bh, bh / 2); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(tx - 7, y + bh - 1.5); c.lineTo(tx + 7, y + bh - 1.5); c.lineTo(tx - 2, y + bh + 9); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(tx - 7, y + bh); c.lineTo(tx - 2, y + bh + 9); c.lineTo(tx + 7, y + bh); c.stroke();
  c.fillStyle = '#1a1020'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(b.text, x + bw / 2, y + bh / 2 + fs * 0.08, tw);
  c.restore();
}
function withClip(clipY, sy, fn) {
  curClip = Math.min(clipY, H);
  if (clipY < sy) { if (clipY <= 0) return; c.save(); c.beginPath(); c.rect(0, 0, W, clipY); c.clip(); fn(); c.restore(); }
  else fn();
}
function drawEnt(e, seg, clipY) {
  const pct = (e.z % SEG) / SEG;
  const sc = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
  const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + sc * e.x * ROAD_W * W / 2;
  const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
  const s = e.w * ROAD_W * sc * W / 2;
  if (s < 1 || sx + s * 2 < 0 || sx - s * 2 > W) return;
  withClip(clipY, sy, () => {
    if (e.kind === 'rider' || e.kind === 'cop') {
      drawBiker(sx, sy, s, Object.assign({ lean: e.lean, down: e.down > 0, kick: e.kickT > 0 ? e.kickSide : 0 }, e.look));
      if (e.down <= 0) glow(sx, sy - s * 0.75, s * 0.9, e.kind === 'cop' ? (((clock * 4) | 0) % 2 ? '255,40,40' : '40,90,255') : '255,40,30', e.kind === 'cop' ? 0.8 : 0.5);
      if (e.talkT > 0 && e.talk && s > 6) bubbles.push({ x: sx, y: sy - s * 2.5, s, text: e.talk, a: Math.min(1, e.talkT * 3) });
    }
    else if (e.kind === 'pickup') drawPickup(e, sx, sy, s);
    else if (e.kind === 'hazard') drawHazard(e, sx, sy, s);
    else switch (e.type) {
      case 'auto': drawAuto(sx, sy, s, e.data); break;
      case 'car': drawCar(sx, sy, s, e.data); break;
      case 'truck': drawTruck(sx, sy, s, e.data); break;
      case 'bus': drawBus(sx, sy, s, e.data); break;
      case 'family': drawFamily(sx, sy, s, e.data); break;
      case 'cow': drawCow(sx, sy, s, e); break;
      case 'ped': drawPeds(sx, sy, s, e); break;
    }
    if (e.kind === 'traffic' && e.type !== 'cow' && e.type !== 'ped') { const tw = e.type === 'family' ? 0 : s * 0.38; glow(sx - tw, sy - s * 0.3, s * 0.35, '255,40,30', 0.55); if (tw) glow(sx + tw, sy - s * 0.3, s * 0.35, '255,40,30', 0.55); }
  });
}
function drawPlayer(pSeg, pPct) {
  if (ghost > 0 && ((clock * 12) | 0) % 2) return;
  const camY = lerp(pSeg.p1.camera.y, pSeg.p2.camera.y, pPct);
  let py = H * HORIZON - (CAM_D / PLAYER_Z) * camY * H / 2;
  const s = PW * ROAD_W * (CAM_D / PLAYER_Z) * W / 2;
  const pct = speed / (bike.top * KMH);
  py += Math.sin(clock * 40) * pct * 0.8 + (Math.abs(playerX) > 1.05 ? Math.sin(clock * 25) * 2 : 0);
  drawBiker(W / 2, py, s, { bike: bike.color, shirt: '#ff9f1c', pants: '#2b3a67', helmet: '#ffd400', lean, kick: kickT > 0 ? kickSide : 0, brake: input.brake || pulled > 0, down: crash > 0, plate: 'MH 01 BB', num: '1' });
}

// ===================================================================== HUD
let hudCache = {};
function buildDots() {
  const p = $('prog'); p.querySelectorAll('.pdot').forEach(d => d.remove());
  for (let i = 0; i < 8; i++) { const d = document.createElement('div'); d.className = 'pdot' + (i === 7 ? ' me' : ''); p.appendChild(d); }
}
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).innerHTML = v; } }
function updateHud(force) {
  if (force) hudCache = {};
  const pz = position + PLAYER_Z, kmh = Math.round(speed / KMH), total = finishSeg * SEG;
  const pos = finished ? finalPos : 1 + riders.filter(r => r.z > pz).length;
  setTxt('pos', `${pos}<sup>${ordinal(pos).slice(-2)}</sup><span>/8</span>`);
  setTxt('kmh', String(kmh));
  setTxt('cash', fmt(raceCash + koBonus));
  const fines = challans.reduce((s, ch) => s + ch.amt, 0);
  setTxt('fines', t('challan') + (fines ? ' −' + fmt(fines) : ' ₹0'));
  const hpPct = clamp(playerHp / bike.hp, 0, 1);
  const hpEl = $('hp'); hpEl.style.width = (hpPct * 100).toFixed(1) + '%'; hpEl.classList.toggle('low', hpPct < 0.35);
  $('progFill').style.width = clamp(pz / total, 0, 1) * 100 + '%';
  const dots = $('prog').querySelectorAll('.pdot');
  riders.forEach((r, i) => { if (dots[i]) dots[i].style.left = clamp(r.z / total, 0, 1) * 100 + '%'; });
  if (dots[7]) dots[7].style.left = clamp(pz / total, 0, 1) * 100 + '%';
  let zone = null;
  for (const z of cameras.concat(checkposts)) if (!z.done && pz >= z.zStart && pz < z.z) zone = z;
  const zEl = $('zone');
  if (zone) { zEl.classList.remove('hidden'); setTxt('zone', t('limit', { n: zone.limit })); } else zEl.classList.add('hidden');
  $('kmh').classList.toggle('over', !!zone && kmh > zone.limit + 4);
}

// ===================================================================== screens
const SCREENS = ['sTitle', 'sGarage', 'sResults', 'sPause', 'sSettings'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
// Fill every [data-i18n] element (the UI is English; only dialogue follows save.lang).
function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  // canvas speech bubbles need the Telugu / Tamil font loaded before they're drawn
  try { if (document.fonts) for (const s of ['हिंदी', 'తెలుగు', 'தமிழ்']) document.fonts.load('800 16px "Baloo 2"', s); } catch (e) { }
}
function fillTitle() {
  const i = save.level % ROUTES.length, rt = ROUTES[i], lap = Math.floor(save.level / ROUTES.length);
  $('tRoute').textContent = t('route', { n: save.level + 1, name: rt.name, sub: routeSub() }) + (lap ? ' · ' + t('hard', { n: lap + 1 }) : '');
  $('tWallet').textContent = t('wallet', { money: fmt(save.money), bike: (BIKES.find(b => b.id === save.bike) || BIKES[0]).name });
  $('tHint').textContent = isTouch ? t('hintTouch') : t('hintKeys');
}
function goTitle() {
  state = 'title'; Snd.engine(0, false, bike.id); Snd.siren(0, clock); Snd.skidding(false, 0); Voice.stop();
  $('hud').classList.add('hidden'); $('slip').classList.add('hidden');
  riders = []; cop = null; setupRoute(true);
  fillTitle();
  show('sTitle');
  syncMusic();
}
function goGarage() {
  show('sGarage');
  $('gWallet').textContent = t('wallet', { money: fmt(save.money), bike: (BIKES.find(b => b.id === save.bike) || BIKES[0]).name });
  const maxv = { top: 150, accel: 1, handling: 1.2, hp: 160, kick: 35 };
  $('cards').innerHTML = BIKES.map(b => {
    const owned = save.owned.includes(b.id), sel = save.bike === b.id;
    const stat = (n, v, m) => `<div class="stat"><span>${t(n)}</span><div><i style="width:${Math.round(v / m * 100)}%"></i></div></div>`;
    const btn = sel ? `<button class="btn-ghost" disabled>${t('riding')}</button>` : owned ? `<button class="btn-sec" data-sel="${b.id}">${t('ride')}</button>`
      : `<button class="btn-main" data-buy="${b.id}" ${save.money < b.price ? 'style="opacity:.45"' : ''}>${t('buy', { price: fmt(b.price) })}</button>`;
    return `<div class="card ${sel ? 'sel' : ''}"><div class="sw" style="background:${b.color}"></div><h3>${b.name}</h3><p>${t('d_' + b.id)}</p>
      ${stat('stSpeed', b.top, maxv.top)}${stat('stAccel', b.accel, maxv.accel)}${stat('stHandling', b.handling, maxv.handling)}${stat('stHealth', b.hp, maxv.hp)}${stat('stKick', b.kick, maxv.kick)}${btn}</div>`;
  }).join('');
}
$('cards').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  audioStart();
  if (btn.dataset.sel) { save.bike = btn.dataset.sel; bike = BIKES.find(b => b.id === save.bike); persist(); Snd.horn(save.bike); goGarage(); }
  if (btn.dataset.buy) {
    const b = BIKES.find(x => x.id === btn.dataset.buy);
    if (save.money >= b.price) { save.money -= b.price; save.owned.push(b.id); save.bike = b.id; bike = b; persist(); Snd.cash(); Snd.horn(b.id); goGarage(); }
    else { Snd.beep(200, 0.2); btn.textContent = t('needMore', { amt: fmt(b.price - save.money) }); }
  }
});

function pause() {
  if (state !== 'race' && state !== 'countdown') return;
  pausedFrom = state; state = 'paused'; Voice.stop();
  // silence the loops (engine, siren, skid, rain) and music, so Settings opened from pause is quiet
  if (Snd.ac) { Snd.engine(0, false, bike.id); Snd.siren(0, clock); Snd.skidding(false, 0); Snd.ambience(T, 0, false); }
  Music.stop(); Snd.suspend(); releaseInput();
  show('sPause');
}
let pausedFrom = 'race';
function resume() { if (state !== 'paused') return; state = pausedFrom; Snd.resume(); if (!finished) syncMusic(); show(null); last = performance.now(); }

// ----- settings
let settingsFrom = 'sTitle';
function openSettings() {
  audioStart();
  settingsFrom = state === 'paused' ? 'sPause' : state === 'results' ? 'sResults' : 'sTitle';
  if (state === 'paused') Snd.resume();        // let sound previews play while paused
  show('sSettings'); renderSettings();
}
function closeSettings() {
  langList(false);
  $('sConfirm').classList.add('hidden');
  if (state === 'paused') { Voice.stop(); Snd.suspend(); }
  show(settingsFrom);
}
// What the voice setting will actually do on this device.
function voiceStatus() {
  if (save.voice === 'off') return { k: 'vsOff' };
  if (hasPack()) return { k: 'vsPack' };
  const st = Voice.engineState();
  if (st === 0 && !voiceRoute()) return { k: 'vsWait' };
  if (st < 0) return { k: 'vsNone' };
  const r = voiceRoute(), web = !Voice.native();
  if (!r) return { k: web ? 'vsWeb' : 'vsMissing', warn: true, install: !web };
  return { k: 'vsOk' };
}
const langLabel = l => `<span class="lname"><b>${l.voiceName}</b>${l.name !== l.voiceName ? `<small>${l.name}</small>` : ''}</span>`;
function renderSettings() {
  $('setLangBtn').innerHTML = langLabel(langInfo());
  $('setLangs').innerHTML = I18N.LANGS.map(l => `<button class="ddopt ${l.id === save.lang ? 'sel' : ''}" data-lang="${l.id}">${langLabel(l)}</button>`).join('');
  const tog = (id, on) => { const el = $(id); el.classList.toggle('on', on); el.textContent = on ? t('on') : t('off'); };
  tog('setVoice', save.voice !== 'off'); tog('setMusic', save.music); tog('setGaali', save.gaali);
  const vs = voiceStatus(), lang = langInfo().voiceName;
  $('setVoiceNote').textContent = t(vs.k, { lang });
  $('setVoiceNote').classList.toggle('warn', !!vs.warn);
  $('setInstall').textContent = t('vInstall', { lang });
  $('setInstall').classList.toggle('hidden', !vs.install);
  if (vs.k === 'vsWait') setTimeout(() => { if (!$('sSettings').classList.contains('hidden')) renderSettings(); }, 700);
}
// Language dropdown: the list is fixed to the screen so the scrolling settings panel can't clip it.
const langOpen = () => !$('setLangs').classList.contains('hidden');
function langList(open) {
  const l = $('setLangs'), btn = $('setLangBtn');
  l.classList.toggle('hidden', !open); btn.classList.toggle('open', open);
  if (!open) return;
  const r = btn.getBoundingClientRect(), below = innerHeight - r.bottom - 8, above = r.top - 8, up = below < 220 && above > below;
  Object.assign(l.style, { right: Math.max(8, innerWidth - r.right) + 'px', minWidth: r.width + 'px', maxHeight: Math.max(120, up ? above : below) + 'px',
    top: up ? 'auto' : (r.bottom + 4) + 'px', bottom: up ? (innerHeight - r.top + 4) + 'px' : 'auto' });
  const sel = l.querySelector('.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
}
$('setLangBtn').onclick = () => langList(!langOpen());
document.addEventListener('pointerdown', e => { if (langOpen() && !e.target.closest('#setLangs, #setLangBtn')) langList(false); });
document.addEventListener('scroll', e => { if (langOpen() && e.target.id !== 'setLangs') langList(false); }, true);
window.addEventListener('resize', () => { if (langOpen()) langList(false); });
function testVoice() {
  audioStart();
  const who = pick(RIDER_NAMES);
  Voice.busyUntil = 0; talk(who, taunt(Math.random() < 0.5 ? 'kick' : 'hit'), 2);
}
$('setLangs').addEventListener('click', e => {
  const b = e.target.closest('[data-lang]'); if (!b) return;
  langList(false);
  if (b.dataset.lang === save.lang) return;
  save.lang = b.dataset.lang; persist(); Voice.reset(); applyLang(); renderSettings();
  audioStart(); Voice.busyUntil = 0; say('hello', 'announcer', 2); prewarmVoices();
});
$('setVoice').onclick = () => {
  save.voice = save.voice === 'off' ? 'real' : 'off'; persist(); applyAudio(); renderSettings();
  if (save.voice !== 'off') { testVoice(); prewarmVoices(); } else Voice.stop();
};
$('setInstall').onclick = () => { Voice.openSettings(); };
$('setMusic').onclick = () => { save.music = !save.music; persist(); applyAudio(); renderSettings(); };
$('setGaali').onclick = () => {
  if (save.gaali) { save.gaali = false; persist(); renderSettings(); return; }
  $('sConfirm').classList.remove('hidden');
};
$('cYes').onclick = () => { save.gaali = true; persist(); $('sConfirm').classList.add('hidden'); renderSettings(); testVoice(); };
$('cNo').onclick = () => $('sConfirm').classList.add('hidden');
$('setTest').onclick = testVoice;
$('setDone').onclick = closeSettings;
$('bSettings').onclick = openSettings;
$('pSettings').onclick = openSettings;
$('rSettings').onclick = openSettings;

$('bRace').onclick = startRace;
$('bGarage').onclick = () => { audioStart(); goGarage(); };
$('gBack').onclick = goTitle;
$('gRace').onclick = startRace;
$('rHome').onclick = goTitle;
$('rGarage').onclick = goGarage;
$('rNext').onclick = startRace;
$('pauseBtn').onclick = pause;
$('pResume').onclick = resume;
$('pQuit').onclick = () => { Snd.resume(); goTitle(); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pause(); Voice.stop(); Snd.suspend(); }
  else {
    if (state !== 'paused') Snd.resume();
    Voice.reset();          // the player may have installed a voice meanwhile
    if (!$('sSettings').classList.contains('hidden')) renderSettings();
  }
});
// Browsers only allow audio after a user gesture: start it on the first tap or key.
const firstGesture = () => { audioStart(); window.removeEventListener('pointerdown', firstGesture); window.removeEventListener('keydown', firstGesture); };
window.addEventListener('pointerdown', firstGesture); window.addEventListener('keydown', firstGesture);

// ===================================================================== input
const keyMap = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'brake', s: 'brake', S: 'brake' };
window.addEventListener('keydown', e => {
  if (keyMap[e.key]) { input[keyMap[e.key]] = true; e.preventDefault(); }
  else if (e.key === ' ' || e.key === 'k' || e.key === 'K') { playerKick(); e.preventDefault(); }
  else if (e.key === 'h' || e.key === 'H') horn();
  else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { if ($('sSettings').classList.contains('hidden')) state === 'paused' ? resume() : pause(); }
});
window.addEventListener('keyup', e => { if (keyMap[e.key]) input[keyMap[e.key]] = false; });
// a key held while switching away never sends its keyup: let go of everything
function releaseInput() { input.left = input.right = input.brake = false; document.querySelectorAll('.on').forEach(el => { if (el.closest('#controls')) el.classList.remove('on'); }); }
window.addEventListener('blur', releaseInput);

const steerEl = $('steer'); let steerId = null;
function steerSet(e) {
  const r = steerEl.getBoundingClientRect(), left = e.clientX < r.left + r.width / 2;
  input.left = left; input.right = !left;
  $('sL').classList.toggle('on', left); $('sR').classList.toggle('on', !left);
}
function steerOff(e) { if (e.pointerId !== steerId) return; steerId = null; input.left = input.right = false; $('sL').classList.remove('on'); $('sR').classList.remove('on'); }
steerEl.addEventListener('pointerdown', e => { e.preventDefault(); steerId = e.pointerId; try { steerEl.setPointerCapture(e.pointerId); } catch (_) { } steerSet(e); });
steerEl.addEventListener('pointermove', e => { if (e.pointerId === steerId) steerSet(e); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => steerEl.addEventListener(ev, steerOff));
document.querySelectorAll('.act').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (_) { }
    if (k === 'kick') playerKick(); else if (k === 'horn') horn(); else input[k] = true;
  });
  const off = () => { b.classList.remove('on'); if (k === 'brake') input.brake = false; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, off));
});
document.addEventListener('contextmenu', e => e.preventDefault());

// ===================================================================== main loop
const STEP = 1 / 60;
let last = performance.now(), acc = 0, hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);           // first, so one bad frame can't freeze the game
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state !== 'paused') { clock += dt; lightT = Math.max(0, lightT - dt); }
  if (state === 'race' || state === 'countdown') {
    acc += dt;
    while (acc >= STEP) { updateRace(STEP); acc -= STEP; if (state !== 'race' && state !== 'countdown') break; }
    hudT -= dt; if (hudT <= 0) { hudT = 0.05; if (state === 'race' || state === 'countdown') updateHud(); }
  } else if (state === 'title') { acc = 0; updateDemo(dt); }
  if (state !== 'paused') Snd.ambience(T, dt, state === 'race' || state === 'countdown' || state === 'title');
  render(state !== 'title');
}
applyLang();
goTitle();
requestAnimationFrame(frame);
setTimeout(prewarmVoices, 1500);

// Android back button (called from the native wrapper). Returns false when the app should close.
window.hhBack = () => {
  if (!$('sConfirm').classList.contains('hidden')) { $('sConfirm').classList.add('hidden'); return true; }
  if (langOpen()) { langList(false); return true; }
  if (!$('sSettings').classList.contains('hidden')) { closeSettings(); return true; }
  if (state === 'race' || state === 'countdown') { pause(); return true; }
  if (state === 'paused') { resume(); return true; }
  if (!$('sGarage').classList.contains('hidden') || state === 'results') { goTitle(); return true; }
  return false;
};

// debug hook for automated playtesting (only with ?debug in the URL)
if (/[?&]debug\b/.test(location.search)) window.__hh = { get state() { return state; }, get speed() { return speed / KMH; }, get pos() { return position; }, get x() { return playerX; }, get hp() { return playerHp; }, riders: () => riders, traffic: () => traffic, input, setSky(time, weather, level) { forceSky = time ? { time, weather } : null; if (level !== undefined) save.level = level; goTitle(); return T; }, get T() { return T; }, get idle() { return { idleT, lastTalk, busy: Voice.busyUntil, pendingTalk, crash, pulled }; }, segs: () => segments, startRace, playerKick, horn, save, Voice, Snd, Music, t, taunt, pickLine, voiceRoute, voiceManifest, clipId, talk, say, applyLang, openSettings, renderSettings,
  sim(sec, ai) { for (let s = 0; s < sec && (state === 'race' || state === 'countdown'); s += STEP) { clock += STEP; if (ai) ai(); updateRace(STEP); } updateHud(); render(true); return { state, kmh: Math.round(speed / KMH), x: +playerX.toFixed(2), hp: Math.round(playerHp), pos: 1 + riders.filter(r => r.z > position + PLAYER_Z).length, prog: +((position + PLAYER_Z) / (finishSeg * SEG)).toFixed(3), cash: raceCash + koBonus, kos, challans: challans.map(c => t(c.reasonKey, c.params) + ' ' + c.amt), cop: !!cop, crash: crash > 0 }; } };
// tools/make_voices.py export: send the list of voice lines to the local generator
if (/[?&]export\b/.test(location.search)) fetch('/__manifest', { method: 'POST', body: JSON.stringify(voiceManifest()) }).then(r => toast(r.ok ? 'Voice lines exported ✔' : 'Export failed'));
})();
