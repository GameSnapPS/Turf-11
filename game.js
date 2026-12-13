import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.187.0/three.module.min.js';
(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
let W = innerWidth, H = innerHeight, DPR = 1;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const hyp = Math.hypot;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
const seeded = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const poisson = l => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L && k < 12); return k - 1; };
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const colorDist = (a, b) => { const A = hexRgb(a), B = hexRgb(b); return hyp(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

// ---------- palette: the only colours used anywhere ----------
const PAL = {
  inkDark: '#181A1F',        // --ink-dark: outlines, type, shadows, UI borders
  paperCream: '#F4EFE2',     // --paper-cream: pitch lines, posts, ball, cards, light text
  turfBase: '#2E8B57',       // --turf-base: main grass
  turfStripe: '#257347',     // --turf-stripe: mowed stripes
  turfShadow: '#1B4D32',     // --turf-shadow: ground contact shadows
  kitVermilion: '#E04836',   // --kit-vermilion: kits, shoot/kick indicators
  kitCobalt: '#2B5B84',      // --kit-cobalt: kits, secondary buttons
  ochreGold: '#E5A93C',      // --ochre-gold: main buttons, trophy, active selection
  terracottaWarm: '#C86D51', // --terracotta-warm: skin, brick trim
  slateMist: '#8FA3B0'       // --slate-mist: crowd, nets, disabled states
};

// ---------- the world (1 unit is roughly 3.5cm, so this is a full-size 104 x 67 m pitch) ----------
const PW = 2970, PH = 1920, CX = PW / 2, CY = PH / 2;
const GW = 208, GH = 70, GD = 56;
const BOX_D = 466, BOX_W = 1142, SIX_D = 156, SIX_W = 518, SPOT = 312, CIRC = 260;
const PR = 12, BR = 5.5, GRAV = 560, TILT = .72, ZH = .92, JUMP = Math.sqrt(560 / 760);
// run about 5.8 m/s, sprint about 8.9 m/s; players take a moment to get up to speed and to turn
const RUN = 166, SPRINT = 254, ACC = 900, DT = 1 / 60;
// how the ball slows down: rolling on grass (a steady drag plus air drag that grows with speed), and in the air
const ROLL_C = 38, ROLL_Q = 5.8e-4, AIR_K = .14;

// how the computer plays. Easy and Normal are slower, react later, press less and make more mistakes. 'team' is your own team-mates.
// decide: seconds between on-ball decisions; settle: time to control a pass before using it; react: delay before pressing a new ball carrier
// pressLine: how far up the pitch they start closing you down (fraction of the pitch from their goal); sprintFrom: distance beyond which the presser sprints
// contain: how far off the ball the presser waits; stepIn: how often (per second) they step in to try to win it; touch: first-touch quality
const SKILL = {
  easy:   { decide: .95, settle: .7,  react: .5,  shotNoise: .12,  passErr: .072, powErr: .18, passVar: 75, tackle: .9,  tackleWin: .36, nick: .5,  slide: 0,   kReact: .22, catch: 700, range: 530, speed: .86,  pressLine: .46, sprintFrom: 1e9, contain: 42, stepIn: .4,  cover: false, penGuess: .22, carrySprint: .22, touch: .77, smart: false, dive: 210 },
  normal: { decide: .7,  settle: .5,  react: .32, shotNoise: .092, passErr: .04,  powErr: .1,  passVar: 50, tackle: 1.4, tackleWin: .45, nick: .8,  slide: .15, kReact: .21, catch: 750, range: 610, speed: .92,  pressLine: .62, sprintFrom: 280, contain: 36, stepIn: .7,  cover: false, penGuess: .34, carrySprint: .47, touch: .88, smart: false, dive: 218 },
  hard:   { decide: .5,  settle: .38, react: .18, shotNoise: .065, passErr: .02,  powErr: .045, passVar: 28, tackle: 2.6, tackleWin: .6,  nick: 1.6, slide: .45, kReact: .135, catch: 855, range: 690, speed: 1.03, pressLine: .87, sprintFrom: 110, contain: 31, stepIn: 1.4, cover: true,  penGuess: .44, carrySprint: .72, touch: 1, smart: true, dive: 245 },
  team:   { decide: .6,  settle: .45, react: .3,  shotNoise: .085, passErr: .03,  powErr: .07, passVar: 40, tackle: 1.8, tackleWin: .5,  nick: 1.1, slide: .2,  kReact: .17, catch: 800, range: 620, speed: 1,    pressLine: .62, sprintFrom: 220, contain: 34, stepIn: 1,   cover: false, penGuess: .35, carrySprint: .5,  touch: 1, smart: true, dive: 225 }
};

// kits: [shirt, shorts, socks, trim, pattern]  pattern 0 plain, 1 stripes, 2 hoops, 3 checks, 4 sash, 5 halves
const TEAMS = (() => {
  const ink = PAL.inkDark, cream = PAL.paperCream, green = PAL.turfShadow, red = PAL.kitVermilion, blue = PAL.kitCobalt, gold = PAL.ochreGold, slate = PAL.slateMist;
  return [
    { c: 'ENG', n: 'England',     r: 4, h: [cream, blue, cream, red, 0],    a: [red, cream, red, cream, 0],     gk: gold },
    { c: 'SCO', n: 'Scotland',    r: 3, h: [blue, cream, blue, cream, 0],   a: [gold, blue, gold, blue, 0],     gk: slate },
    { c: 'WAL', n: 'Wales',       r: 3, h: [red, red, red, green, 0],       a: [cream, green, cream, red, 0],   gk: gold },
    { c: 'IRL', n: 'Ireland',     r: 3, h: [cream, green, green, green, 2], a: [gold, green, gold, green, 0],   gk: red },
    { c: 'FRA', n: 'France',      r: 5, h: [blue, cream, red, cream, 0],    a: [cream, blue, cream, red, 0],    gk: gold },
    { c: 'ESP', n: 'Spain',       r: 5, h: [red, blue, blue, gold, 0],      a: [gold, red, gold, red, 0],       gk: slate },
    { c: 'GER', n: 'Germany',     r: 5, h: [cream, ink, cream, ink, 0],     a: [ink, ink, red, red, 0],         gk: gold },
    { c: 'NED', n: 'Netherlands', r: 4, h: [gold, gold, gold, blue, 0],     a: [blue, blue, blue, gold, 0],     gk: slate },
    { c: 'POR', n: 'Portugal',    r: 4, h: [red, green, red, gold, 0],      a: [cream, cream, cream, green, 0], gk: slate },
    { c: 'ITA', n: 'Italy',       r: 4, h: [slate, cream, slate, blue, 0],  a: [cream, slate, cream, blue, 0],  gk: gold },
    { c: 'BRA', n: 'Brazil',      r: 5, h: [gold, blue, cream, green, 0],   a: [blue, cream, blue, gold, 0],    gk: slate },
    { c: 'ARG', n: 'Argentina',   r: 5, h: [cream, ink, cream, slate, 1],   a: [ink, ink, slate, slate, 0],     gk: gold },
    { c: 'CRO', n: 'Croatia',     r: 4, h: [cream, cream, blue, red, 3],    a: [blue, blue, blue, red, 0],      gk: gold },
    { c: 'USA', n: 'USA',         r: 3, h: [cream, blue, cream, red, 4],    a: [blue, blue, blue, red, 4],      gk: gold },
    { c: 'MEX', n: 'Mexico',      r: 3, h: [cream, green, red, green, 1],   a: [ink, ink, red, red, 0],         gk: gold },
    { c: 'JPN', n: 'Japan',       r: 3, h: [blue, blue, blue, cream, 0],    a: [cream, blue, cream, red, 0],    gk: gold },
    { c: 'NGA', n: 'Nigeria',     r: 3, h: [cream, green, cream, green, 4], a: [gold, green, gold, green, 0],   gk: red },
    { c: 'MAR', n: 'Morocco',     r: 4, h: [red, green, red, green, 5],     a: [cream, red, cream, green, 0],   gk: slate }
  ];
})();
// 4-4-2. x: how far up the pitch the player's slot is (0 own goal line, 1 the other), y: across the pitch (0 to 1)
// r: line (GK, D, M, F), p: position (GK, FB full back, CB centre back, WM wide midfield, CM centre mid, ST striker)
const FORM = [
  { r: 'GK', p: 'GK', x: .02, y: .5 },
  { r: 'D', p: 'FB', x: .2, y: .12 }, { r: 'D', p: 'CB', x: .17, y: .37 }, { r: 'D', p: 'CB', x: .17, y: .63 }, { r: 'D', p: 'FB', x: .2, y: .88 },
  { r: 'M', p: 'WM', x: .43, y: .12 }, { r: 'M', p: 'CM', x: .38, y: .38 }, { r: 'M', p: 'CM', x: .38, y: .62 }, { r: 'M', p: 'WM', x: .43, y: .88 },
  { r: 'F', p: 'ST', x: .6, y: .42 }, { r: 'F', p: 'ST', x: .62, y: .58 }
];
const NUMS = [1, 3, 5, 6, 2, 11, 8, 4, 7, 9, 10];
const POS_SPD = { GK: .95, CB: .96, FB: 1.02, CM: .99, WM: 1.03, ST: 1.01 };
// where the attacking team stands for its corners: [distance up the pitch, offset across from the middle; minus is the near post side]
const CORNER_SLOTS = [[PW - 110, -70], [PW - 150, 45], [PW - 235, -15], [PW - 300, 95], [PW - 290, -125], [PW - BOX_D - 70, 10]];
const SKINS = [PAL.terracottaWarm];
const HAIRS = [PAL.inkDark, PAL.inkDark, PAL.inkDark, PAL.inkDark, PAL.ochreGold, PAL.ochreGold];

const S = { phase: 'menu', demo: true, mode: 'demo', teams: [], players: [], ball: null, human: -1, clock: 0, half: 1,
  matchLen: 360, lenSetting: 360, possTeam: -1, diff: 'normal', phaseT: 0, firstKick: 0, restart: null, celebrate: null, goals: [],
  now: 0, paused: false, pens: null, cup: null, last: null, ftPens: false, recorded: false, hintOn: true, stats: {} };
const cam = { x: CX, y: CY, zoom: 1, shake: 0 };
const PARTS = [], PRED = [];
const newStats = () => ({ goals: 0, shots: 0, passes: 0, throws: 0, corners: 0, goalkicks: 0, saves: 0, tackles: 0, lofts: 0, nicks: 0, heavy: 0 });

// attack frame: a = distance from a team's own goal line
const toA = (T, x) => T.dir === 1 ? x : PW - x;
const fromA = (T, a) => T.dir === 1 ? a : PW - a;
const oppGoalX = T => T.dir === 1 ? PW : 0;
const ownGoalX = T => T.dir === 1 ? 0 : PW;
const inOwnBox = (T, x, y) => { const a = toA(T, x); return a > -20 && a < BOX_D && Math.abs(y - CY) < BOX_W / 2; };

// ---------- input ----------
const keys = {}, pressed = {}, released = {};
const ACTIONS = [['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'], ['pass', 'Pass'], ['shoot', 'Shoot / slide'],
  ['chip', 'Chip / cross'], ['thru', 'Through ball'], ['sw', 'Switch (point at a player)'], ['cyc', 'Switch to next'], ['sprint', 'Sprint']];
const PRESETS = {
  classic: { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], pass: ['KeyM', null], shoot: ['KeyJ', null], chip: ['KeyL', null], thru: ['KeyI', null], sw: ['KeyQ', null], cyc: ['KeyE', null], sprint: ['KeyP', 'KeyO'] },
  arrows: { up: ['ArrowUp', null], down: ['ArrowDown', null], left: ['ArrowLeft', null], right: ['ArrowRight', null], pass: ['KeyS', null], shoot: ['KeyD', null], chip: ['KeyA', null], thru: ['KeyW', null], sw: ['KeyQ', null], cyc: ['KeyR', null], sprint: ['KeyE', 'ShiftLeft'] }
};
const PRESET_TEXT = {
  classic: 'WASD or the arrows to move, with the actions under your right hand: M pass, J shoot, L chip, I through ball, Q and E switch, P or O sprint.',
  arrows: 'The arrows to move, with the actions under your left hand: S pass, D shoot, A chip, W through ball, Q and R switch, E or Shift sprint.',
  custom: 'Your own keys. Click any key to change it.'
};
const CTL = { preset: 'classic', custom: null };
let KB = {}, GAME_KEYS = new Set(), capture = null;
const cloneKeys = k => { const o = {}; for (const [a] of ACTIONS) o[a] = [(k[a] && k[a][0]) || null, (k[a] && k[a][1]) || null]; return o; };
function cleanKeys(k) { if (!k || typeof k !== 'object') return null; const o = {}; for (const [a] of ACTIONS) { const v = Array.isArray(k[a]) ? k[a] : []; o[a] = [0, 1].map(i => typeof v[i] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v[i]) ? v[i] : null); } return o; }
function applyKeys(k) { KB = cloneKeys(k); GAME_KEYS = new Set(Object.values(KB).flat().filter(Boolean).concat(['Space'])); }
function useControls(c) {
  CTL.preset = c && (c.preset === 'custom' || PRESETS[c.preset]) ? c.preset : 'classic';
  CTL.custom = cleanKeys(c && c.custom);
  if (CTL.preset === 'custom' && !CTL.custom) CTL.preset = 'classic';
  applyKeys(CTL.preset === 'custom' ? CTL.custom : PRESETS[CTL.preset]);
}
function saveControls() { try { localStorage.setItem('jl-keys', JSON.stringify(CTL)); } catch (e) {} }
try { useControls(JSON.parse(localStorage.getItem('jl-keys') || 'null')); } catch (e) { useControls(null); }
const KEYNAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', Space: 'Space', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Backslash: '#', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down' };
function keyName(c) { if (!c) return '–'; if (KEYNAMES[c]) return KEYNAMES[c]; if (/^Key[A-Z]$/.test(c)) return c.slice(3); if (/^Digit\d$/.test(c)) return c.slice(5); if (/^Numpad\d$/.test(c)) return 'Num ' + c.slice(6); return c; }
const down = a => KB[a].some(c => c && keys[c]);
const hit = a => KB[a].some(c => c && pressed[c]);
function inputVec() { let x = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), y = (down('down') ? 1 : 0) - (down('up') ? 1 : 0); if (x && y) { x *= .7071; y *= .7071; } return { x, y }; }
function clearEdges() { for (const k in pressed) delete pressed[k]; for (const k in released) delete released[k]; }
const inMatch = () => !S.demo && ['kickoff', 'play', 'restart', 'goal', 'half', 'ft', 'pens'].includes(S.phase);
addEventListener('keydown', e => {
  if (capture) { e.preventDefault(); captureKey(e); return; }
  if (e.code === 'Escape' && !$('sCtl').classList.contains('hidden')) { closeControls(); return; }
  if (GAME_KEYS.has(e.code) && inMatch()) e.preventDefault();
  if (!keys[e.code]) pressed[e.code] = true;
  keys[e.code] = true;
  if (e.code === 'Escape') togglePause();
  else if (e.code === 'KeyH' && inMatch()) toggleHint();
});
addEventListener('keyup', e => { keys[e.code] = false; released[e.code] = true; });
addEventListener('blur', () => { for (const k in keys) { if (keys[k]) released[k] = true; keys[k] = false; } });

// ---------- sound (made on the fly, no files) ----------
let AC = null, MG = null, NB = null, AMB = null, muted = false;
try { muted = localStorage.getItem('jl-mute') === '1'; } catch (e) {}
function audioOn() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    MG = AC.createGain(); MG.gain.value = .5; MG.connect(AC.destination);
    const len = AC.sampleRate * 2; NB = AC.createBuffer(1, len, AC.sampleRate);
    const d = NB.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = AC.createBufferSource(); s.buffer = NB; s.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = .5;
    AMB = AC.createGain(); AMB.gain.value = 0; s.connect(f); f.connect(AMB); AMB.connect(MG); s.start();
  } catch (e) { AC = null; }
}
function ambLevel(v) { if (AMB && AC) AMB.gain.setTargetAtTime(muted ? 0 : v, AC.currentTime, .5); }
function envG(t, a, peak, d) { const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(MG); return g; }
function tone(type, f0, f1, d, v) { const t = AC.currentTime, o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(envG(t, .005, v, d)); o.start(t); o.stop(t + d + .05); }
function hiss(d, v, freq, q) { const t = AC.currentTime, s = AC.createBufferSource(); s.buffer = NB; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; s.connect(f); f.connect(envG(t, .02, v, d)); s.start(t, Math.random()); s.stop(t + d + .1); }
function wobbleTone(f, lfo, depth, d, v, type) { const t = AC.currentTime, o = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f; l.frequency.value = lfo; lg.gain.value = depth; l.connect(lg); lg.connect(o.frequency); o.connect(envG(t, .01, v, d)); o.start(t); l.start(t); o.stop(t + d + .05); l.stop(t + d + .05); }
function sfx(n, v = 1) {
  if (!AC || muted || S.demo) return;
  try {
    switch (n) {
      case 'pass': tone('sine', 190, 70, .09, .45 * v); hiss(.03, .12 * v, 2200, 1); break;
      case 'shot': tone('sine', 150, 45, .16, .8 * v); hiss(.05, .3 * v, 1500, .8); break;
      case 'chip': tone('sine', 240, 90, .11, .45 * v); break;
      case 'head': tone('triangle', 320, 150, .08, .35 * v); break;
      case 'thud': tone('sine', 120, 60, .07, .3 * v); break;
      case 'post': tone('triangle', 880, 860, .4, .35 * v); tone('sine', 1320, 1300, .28, .18 * v); break;
      case 'catch': hiss(.07, .3 * v, 600, 1); tone('sine', 160, 90, .06, .3 * v); break;
      case 'parry': tone('sine', 210, 80, .09, .5 * v); hiss(.05, .25 * v, 900, 1); break;
      case 'tackle': hiss(.13, .32 * v, 700, .7); break;
      case 'fall': tone('sine', 120, 55, .14, .5 * v); hiss(.09, .22 * v, 500, .8); break;
      case 'whistle': wobbleTone(2650, 34, 90, .32 * v, .12, 'square'); break;
      case 'goal': hiss(2.6, .5, 900, .6); hiss(2.2, .22, 2400, .8); break;
      case 'ooh': hiss(1.2, .3, 480, .7); break;
    }
  } catch (e) {}
}
function whistleEnd() { sfx('whistle', 1); setTimeout(() => sfx('whistle', 1), 330); setTimeout(() => sfx('whistle', 2.2), 660); }

// ---------- teams and players ----------
function makeTeam(ti, idx, dir, away, skill, human) {
  const d = TEAMS[ti], k = away ? d.a : d.h;
  const T = { idx, ti, d, dir, human, sk: SKILL[skill], score: 0, players: [], ctl: null, chaser: null, chaseP: null, presser: null, cover: null,
    hasBall: false, oppHas: false, switchCD: 0, swAim: false, swPick: null, lostAt: -9, oppLine: PW * .7, passPick: null, kit: { shirt: k[0], shorts: k[1], socks: k[2], trim: k[3], pat: k[4], gk: d.gk } };
  const rng = seeded(ti * 977 + 31), spd = (.94 + .02 * d.r) * (human ? 1 : T.sk.speed);
  // wide players and full backs are a little quicker than centre backs; everyone differs a little
  FORM.forEach((f, i) => T.players.push(makePlayer(T, i, f, rng, spd * POS_SPD[f.p] * (.97 + rng() * .06))));
  return T;
}
function makePlayer(T, i, f, rng, spd) {
  return { team: T, idx: i, role: f.r, pos: f.p, base: f, num: NUMS[i], gk: i === 0, spd, stepUntil: 0, dribSprint: false,
    x: 0, y: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, face: 0, faceTo: null, stamina: 1, sprinting: false,
    state: 'run', stT: 0, kickCD: 0, tackleCD: 0, jz: 0, jvz: 0, holding: false, holdT: 0, stagger: 0, shotSeen: -1,
    autoT: null, autoUntil: 0, decideT: rng() * .3, drib: null, gotBallAt: -9, buffer: null, charge: null, chargeT: 0,
    headerAt: -9, headerKind: 'shot', tackleHit: false, fallDir: 0, diveDir: 1, celeb: null, armsUp: false, sad: false,
    ph: rng() * TAU, mv: 0, yaw: 0, look: 0, dF: 1, dR: 0, rT: 9, rDir: 0, diveH: .5, cT: 9, cH: .5, pT: 9, pSide: 1, pH: .5, dist: null, bH: 0, kT: 9, kDir: 0, kPow: .5, kKind: 'kick', kLoft: false, hdT: 9, hdDir: 0, stN: 1, gKind: 'fallen', fallUp: false, lyYaw: 0,
    gw: 0, hw: 0, aw: 0, sw: 0, tw: 0, jw: 0, rig: null, blink: 1 + rng() * 4,
    skin: SKINS[Math.floor(rng() * SKINS.length)], hair: HAIRS[Math.floor(rng() * HAIRS.length)], hs: Math.floor(rng() * 3) };
}
function placePlayer(p, x, y, face) {
  p.x = x; p.y = y; p.vx = p.vy = p.dvx = p.dvy = 0; p.face = face;
  p.yaw = face; p.look = 0; p.mv = 0; p.dF = 1; p.dR = 0; p.kT = p.hdT = p.rT = p.cT = p.pT = 9; p.dist = null; p.bH = 0; p.gw = p.hw = p.aw = p.sw = p.tw = p.jw = 0; p.rig = null;
  p.state = 'run'; p.stT = 0; p.jz = p.jvz = 0; p.autoUntil = 0; p.charge = null; p.buffer = null; p.celeb = null;
  p.stagger = 0; p.holding = false; p.armsUp = false; p.sad = false; p.kickCD = 0; p.shotSeen = -1;
}
const newBall = () => ({ x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, px: CX, py: CY, owner: null, last: null, lastTeam: -1,
  intended: null, intendedUntil: 0, roll: 0, inNet: false, fromSet: 0 });
const isCtl = p => S.human >= 0 && !!S.teams[S.human] && S.teams[S.human].ctl === p;
function setCtl(T, p) { if (!p || T.ctl === p) return; if (T.ctl) T.ctl.charge = null; T.ctl = p; T.switchCD = .5; }
function nearestTo(T, x, y, noGK, ex) { let m = 1e9, r = null; for (const p of T.players) { if ((noGK && p.gk) || p === ex) continue; const d = hyp(p.x - x, p.y - y); if (d < m) { m = d; r = p; } } return r; }

function startMatch(a, b, opt) {
  const clash = colorDist(TEAMS[a].h[0], TEAMS[b].h[0]) < 140, hu = opt.demo ? -1 : 0;
  S.teams = [makeTeam(a, 0, 1, false, 'team', hu === 0), makeTeam(b, 1, -1, clash, opt.demo ? 'team' : S.diff, false)];
  S.players = S.teams[0].players.concat(S.teams[1].players); fixKeeperKits();
  S.ball = newBall(); S.human = hu; S.demo = !!opt.demo; S.mode = opt.mode; S.possTeam = -1;
  S.matchLen = opt.demo ? 100 : S.lenSetting; S.clock = 0; S.half = 1; S.goals = []; S.pens = null; S.recorded = false; S.ftPens = false;
  S.firstKick = Math.random() < .5 ? 0 : 1; S.paused = false; S.stats = newStats();
  PARTS.length = 0;
  setupKickoff(S.firstKick);
  cam.x = CX; cam.y = CY;
  updateHud();
}
function fixKeeperKits() {
  for (const T of S.teams) {
    const O = S.teams[1 - T.idx], opts = [T.d.gk, PAL.ochreGold, PAL.slateMist, PAL.inkDark, PAL.kitVermilion, PAL.kitCobalt, PAL.paperCream];
    let best = opts[0], bs = -1;
    for (const c of opts) { const s = Math.min(colorDist(c, O.kit.shirt), colorDist(c, T.kit.shirt), colorDist(c, O.kit.gk || PAL.inkDark)); if (s > 150 && c === opts[0]) { best = c; break; } if (s > bs) { bs = s; best = c; } }
    T.kit.gk = best;
  }
}
function startDemo() { const ids = shuffle(TEAMS.map((_, i) => i)); startMatch(ids[0], ids[1], { demo: true, mode: 'demo' }); }
function setupKickoff(ti) {
  S.phase = 'kickoff'; S.phaseT = S.demo ? .6 : 1.5; S.restart = null; S.celebrate = null;
  const b = S.ball; Object.assign(b, { x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, inNet: false, intended: null, fromSet: 0 });
  const kicker = S.teams[ti].players.find(p => p.role === 'F'), partner = S.teams[ti].players.find(p => p.role === 'F' && p !== kicker);
  for (const T of S.teams) {
    T.players.forEach((p, i) => {
      const f = p.base; let a, y;
      if (i === 0) { a = 40; y = CY; }
      else { a = Math.min(CX * (.25 + f.x * 1.15), CX - 40); y = CY + (f.y - .5) * PH * .8; }
      if (p === kicker) { a = CX - 15; y = CY; }
      else if (p === partner) { a = CX - 90; y = CY + 60; }
      else if (T.idx !== ti && hyp(a - CX, y - CY) < CIRC + 18) a = CX - CIRC - 20;
      placePlayer(p, fromA(T, a), y, T.dir === 1 ? 0 : Math.PI);
    });
    T.ctl = null; T.lostAt = -9; T.passPick = null; T.swAim = false; T.swPick = null;
  }
  S.possTeam = -1;
  b.owner = kicker; b.last = kicker; b.lastTeam = ti; kicker.gotBallAt = S.now;
  if (S.human >= 0) { const HT = S.teams[S.human]; setCtl(HT, HT.idx === ti ? kicker : nearestTo(HT, CX, CY, true)); }
  if (!S.demo) toast('Kick off');
}

// ---------- simulation ----------
function step(dt) {
  S.now += dt;
  partsTick(dt);
  switch (S.phase) {
    case 'kickoff': S.phaseT -= dt; idleTick(dt); if (S.phaseT <= 0) { S.phase = 'play'; sfx('whistle', 1); } break;
    case 'play': playTick(dt); break;
    case 'restart': restartTick(dt); break;
    case 'goal': goalTick(dt); break;
    case 'half': S.phaseT -= dt; idleTick(dt); if (S.phaseT <= 0) secondHalf(); break;
    case 'ft': S.phaseT -= dt; idleTick(dt); if (S.phaseT <= 0) { if (S.ftPens) { S.ftPens = false; startPens(S.teams[0].ti, S.teams[1].ti, true); } else showResult(); } break;
    case 'pens': pensTick(dt); break;
    default: idleTick(dt);
  }
  clearEdges();
}
function idleTick(dt) {
  const b = S.ball;
  for (const p of S.players) {
    timers(p, dt);
    p.vx *= .85; p.vy *= .85; p.x += p.vx * dt; p.y += p.vy * dt; p.sprinting = false;
    if (p.state === 'run' && b.owner !== p) p.face += angDiff(p.face, Math.atan2(b.y - p.y, b.x - p.x)) * Math.min(1, 5 * dt);
  }
  ballTick(dt); bodies(dt);
}
function playTick(dt) {
  S.clock += dt;
  teamContext(dt);
  for (const p of S.players) timers(p, dt);
  if (S.human >= 0) humanTick(S.teams[S.human], dt, false);
  for (const p of S.players) if (!isCtl(p)) aiTick(p, dt);
  physicsPlayers(dt);
  for (const p of S.players) stateContacts(p);
  ballTick(dt);
  ballInteractions(dt);
  if (S.phase === 'play') rulesCheck();
  bodies(dt);
  const end = S.matchLen / 2 * S.half;
  if (S.phase === 'play' && S.clock >= end && (!shotInFlight() || S.clock > end + 2.5)) endHalf();
}
function restartTick(dt) {
  const R = S.restart, T = S.teams[R.team], tk = R.taker;
  R.t += dt;
  teamContext(dt);
  for (const p of S.players) timers(p, dt);
  const hs = S.human >= 0 ? S.teams[S.human] : null;
  if (hs && hs !== T) humanTick(hs, dt, true);
  for (const p of S.players) { if (p === tk) { p.dvx = p.dvy = 0; continue; } if (!isCtl(p)) aiTick(p, dt); }
  if (S.human === T.idx && R.t > .3) { const iv = inputVec(); if (iv.x || iv.y) R.aim = Math.atan2(iv.y, iv.x); }
  if (S.human === T.idx) T.passPick = R.kind === 'corner' ? null : pickTarget(tk, Math.cos(R.aim), Math.sin(R.aim), { gk: true, cone: .5, max: tk.holding ? 650 : 1300 });
  tk.faceTo = R.aim;
  physicsPlayers(dt);
  tk.x = R.px; tk.y = R.py; tk.vx = tk.vy = 0;
  for (const p of S.players) { if (p.team === T) continue; const d = hyp(p.x - tk.x, p.y - tk.y); if (d < 120 && d > .1) { const k = (120 - d) / d * .25; p.x += (p.x - tk.x) * k; p.y += (p.y - tk.y) * k; } }
  ballTick(dt); bodies(dt);
  if (R.t < .55) return;
  if (S.human === T.idx) {
    const ax = Math.cos(R.aim), ay = Math.sin(R.aim);
    tk.face = R.aim;
    if (hit('pass')) humanPass(tk, ax, ay);
    else if (hit('thru')) humanThrough(tk, ax, ay);
    else if (hit('chip') || hit('shoot')) humanChip(tk, ax, ay, .6);
    else if (R.t > 8) aiRestartKick(tk, R);
  } else if (R.t > R.delay) aiRestartKick(tk, R);
}
function goalTick(dt) {
  S.phaseT -= dt;
  const C = S.celebrate;
  for (const p of S.players) {
    timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false;
    if (p.state !== 'run') continue;
    if (C.scorer === p) celebTick(p, dt);
    else if (C.scorer && p.team === C.T && !p.gk) { if (hyp(C.scorer.x - p.x, C.scorer.y - p.y) > 34) moveTo(p, C.scorer.x, C.scorer.y, true); p.armsUp = true; }
    else if (p.team !== C.T) p.sad = true;
    else p.armsUp = true;
  }
  physicsPlayers(dt); ballTick(dt); bodies(dt);
  if (S.phaseT <= 0) {
    for (const p of S.players) { p.armsUp = false; p.sad = false; p.celeb = null; }
    if (S.clock >= S.matchLen / 2 * S.half) endHalf(); else setupKickoff(1 - C.T.idx);
  }
}
function celebTick(p, dt) {
  const c = p.celeb; if (!c) return;
  c.t += dt; p.armsUp = true;
  if (c.type === 'spin') { p.faceTo = p.face + 1.2; if (c.t < .7) moveTo(p, c.tx, c.ty, true); }
  else if (c.type === 'slide' && c.t > .75 && !c.done) { c.done = true; const a = Math.atan2(c.ty - p.y, c.tx - p.x); setSt(p, 'slide', .9); p.face = a; p.vx = Math.cos(a) * 330; p.vy = Math.sin(a) * 330; spawnGrass(p.x, p.y); }
  else if (!c.done) moveTo(p, c.tx, c.ty, true);
}

// ---------- reading the game ----------
function teamContext(dt) {
  const b = S.ball, own = b.owner;
  if (S.now - (S.predT || -9) > .05) { predictBall(); S.predT = S.now; }
  const change = !!own && S.possTeam !== own.team.idx;
  if (own) S.possTeam = own.team.idx;
  for (const T of S.teams) {
    const wasOpp = T.oppHas;
    T.hasBall = !!own && own.team === T; T.oppHas = !!own && own.team !== T;
    if (T.oppHas && !wasOpp) T.lostAt = S.now;
    T.chaser = T.presser = T.cover = null; T.switchCD -= dt;
    // the deepest outfield player of the other side: our forwards don't stand beyond it
    let line = 0; for (const q of S.teams[1 - T.idx].players) if (!q.gk) line = Math.max(line, toA(T, q.x));
    T.oppLine = line;
    let ctl = S.human === T.idx ? T.ctl : null;
    if (S.phase !== 'play') continue;
    // you just lost the ball and your player is miles away: hand you the nearest one
    if (ctl && change && T.oppHas && hyp(ctl.x - own.x, ctl.y - own.y) > 420) { const n = nearestTo(T, own.x, own.y, true); if (n) { setCtl(T, n); ctl = n; } }
    if (!own) {
      if (b.intended && b.intended.team === T && S.now < b.intendedUntil) {
        // meet the pass just before it arrives, unless an opponent could get to it first: then go and get it early
        const tArr = (b.arriveAt || 0) - S.now; let tOpp = 9;
        for (const q of S.teams[1 - T.idx].players) if (q.state === 'run' && !q.gk) tOpp = Math.min(tOpp, interceptFor(q).t);
        T.meetT = tOpp < tArr + .1 ? 0 : Math.max(0, tArr - .45);
        if (b.intended !== ctl) { T.chaser = b.intended; T.chaseP = interceptFor(b.intended, T.meetT).pt; }
        continue;
      }
      // they've passed it: if your player is far from where it's going, hand you the team-mate nearest the man receiving it
      if (ctl && !T.swAim && b.intended && b.intended.team !== T && T.switchCD <= 0 && S.now < b.intendedUntil) {
        const r = b.intended, ax = r.autoT ? r.autoT.x : r.x, ay = r.autoT ? r.autoT.y : r.y;
        let m = null, md = 1e9; for (const q of T.players) { if (q.gk || q.state !== 'run') continue; const d = hyp(q.x - ax, q.y - ay); if (d < md) { md = d; m = q; } }
        const dc = hyp(ctl.x - ax, ctl.y - ay);
        if (m && m !== ctl && dc > 300 && dc > md + 150 && !steeringTo(ctl, ax, ay)) { setCtl(T, m); T.switchCD = 1; ctl = m; }
      }
      let best = null, bt = 1e9, bp = null;
      const boxBall = predInOwnBox(T);
      for (const p of T.players) {
        if (p.state !== 'run' && p.state !== 'tackle') continue;
        if (p.gk && !boxBall) continue;
        const r = interceptFor(p), t = r.t - (p.gk ? .2 : 0);
        if (t < bt) { bt = t; best = p; bp = r.pt; }
      }
      if (!best || best === ctl) continue;
      if (ctl) {
        const rc = interceptFor(ctl).t;
        if (rc < bt + .35) continue;
        if (!best.gk && !T.swAim && T.switchCD <= 0 && rc > bt + .7 && hyp(ctl.x - b.x, ctl.y - b.y) > 200) { setCtl(T, best); continue; }
      }
      T.chaser = best; T.chaseP = bp;
    } else if (T.oppHas && !own.holding) {
      // the presser is whoever can get across the carrier's path soonest (someone in front of them, not someone chasing from behind)
      let best = null, bd = 1e9, second = null, sd = 1e9;
      for (const p of T.players) {
        if (p.gk || p.state !== 'run' || p === ctl) continue;
        const d = interceptFor(p).t - (p === T.lastPresser ? .25 : 0);
        if (d < bd) { second = best; sd = bd; best = p; bd = d; } else if (d < sd) { second = p; sd = d; }
      }
      if (ctl) {
        // your player is out of the play and a team-mate is much better placed: hand you that one (not while you're chasing it yourself)
        if (best && !T.swAim && T.switchCD <= 0 && hyp(ctl.x - own.x, ctl.y - own.y) > 260 && interceptFor(ctl).t > bd + 1 && !steeringTo(ctl, own.x, own.y)) {
          setCtl(T, best); T.switchCD = 1.2; ctl = best; best = second; bd = sd;
        }
        if (best && (hyp(ctl.x - own.x, ctl.y - own.y) < 150 || interceptFor(ctl).t < bd)) { T.cover = best; best = null; }
      }
      else if (T.sk.cover) T.cover = second;
      T.presser = T.lastPresser = best;
    }
  }
}
// you're pressing the keys roughly towards that spot
const steeringTo = (p, x, y) => { const iv = inputVec(); if (!iv.x && !iv.y) return false; const dx = x - p.x, dy = y - p.y, d = hyp(dx, dy) || 1; return (iv.x * dx + iv.y * dy) / d > .5; };
function predictBall() {
  PRED.length = 0; const b = S.ball;
  if (b.owner) { const o = b.owner; for (let i = 0; i <= 30; i++) { const t = i * .1; PRED.push({ t, x: o.x + o.vx * t, y: o.y + o.vy * t, z: 0 }); } return; }
  let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz; const h = .05, fa = Math.exp(-AIR_K * h);
  PRED.push({ t: 0, x, y, z });
  for (let i = 1; i <= 64; i++) {
    if (z > 0 || vz > 0) { vz -= GRAV * h; vx *= fa; vy *= fa; }
    x += vx * h; y += vy * h; z += vz * h;
    if (z <= 0) { z = 0; if (vz < -70) { vz = -vz * .5; vx *= .86; vy *= .86; } else vz = 0; }
    if (z === 0 && vz === 0) { const sp = hyp(vx, vy); if (sp > 0) { const ns = Math.max(0, sp - (ROLL_C + ROLL_Q * sp * sp) * h); vx *= ns / sp; vy *= ns / sp; } }
    if (i % 2 === 0) PRED.push({ t: i * h, x: clamp(x, -20, PW + 20), y: clamp(y, -20, PH + 20), z });
  }
}
// ground passes: the kick speed that gets the ball d units away still rolling at speed va, and how long that takes
const ROLL_S = Math.sqrt(ROLL_Q / ROLL_C), ROLL_T = 1 / Math.sqrt(ROLL_C * ROLL_Q);
const rollKick = (d, va) => Math.sqrt(Math.max(va * va, ((ROLL_C + ROLL_Q * va * va) * Math.exp(2 * ROLL_Q * d) - ROLL_C) / ROLL_Q));
const rollTime = (v0, va) => ROLL_T * (Math.atan(v0 * ROLL_S) - Math.atan(va * ROLL_S));
// a firm pass that is still easy to control when it arrives: a bit quicker over longer distances
const arriveSpeed = d => clamp(200 + d * .09, 210, 300);
// ...and if an opponent could step into its path before it gets there, hit it firmer to beat them (as far as that's possible)
function passPace(p, tx, ty, d) {
  const b = S.ball, ux = (tx - b.x) / d, uy = (ty - b.y) / d, base = arriveSpeed(d); let va = base, ok = true;
  for (const k of [0, 70, 140, 210]) {
    va = base + k; const v0 = rollKick(d, va), k0 = ROLL_C + ROLL_Q * v0 * v0; let ok = true;
    for (const q of S.players) {
      if (q.team === p.team || q.state === 'fallen') continue;
      const s = (q.x - b.x) * ux + (q.y - b.y) * uy; if (s < -8 || s > d + 20) continue;
      const perp = Math.abs((q.x - b.x) * uy - (q.y - b.y) * ux), reach = Math.max(0, perp - PR - BR - 8);
      if (perp < PR + BR + 6) { ok = false; break; }   // standing right in its path: no pace gets it past them
      const vs = Math.sqrt(Math.max(0, (k0 * Math.exp(-2 * ROLL_Q * Math.min(s, d)) - ROLL_C) / ROLL_Q));
      if (reach / (SPRINT * q.spd * .92) + .18 < rollTime(v0, vs)) { ok = false; break; }
    }
    if (ok) break;
  }
  return { va, ok };
}
// the ball is close enough to the dribbler's feet to be kicked
const atFeet = p => hyp(S.ball.x - p.x, S.ball.y - p.y) < 36;
// how far the dribbler has knocked the ball ahead of them (0 at the feet, 1 well clear): a loose touch is easier to nick
const exposed = o => clamp((hyp(S.ball.x - o.x, S.ball.y - o.y) - 27) / 12, 0, 1);
// the earliest point on the ball's path this player can get to in time (not before minT seconds from now)
function interceptFor(p, minT = 0) {
  const sp = SPRINT * p.spd * .92;
  for (const s of PRED) { if (s.z > 60 || s.t < minT) continue; if ((hyp(s.x - p.x, s.y - p.y) - PR - BR) / sp <= s.t + .04) return { t: s.t, pt: s }; }
  const s = PRED[PRED.length - 1] || { t: 0, x: S.ball.x, y: S.ball.y };
  return { t: s.t + hyp(s.x - p.x, s.y - p.y) / sp, pt: s };
}
function predInOwnBox(T) { const b = S.ball, e = PRED[PRED.length - 1] || b; return inOwnBox(T, b.x, b.y) || inOwnBox(T, e.x, e.y); }
function nearestOppDist(x, y, T) { let m = 1e9; for (const q of S.players) { if (q.team === T || q.state === 'fallen') continue; const d = hyp(q.x - x, q.y - y); if (d < m) m = d; } return m; }
function nearestOpp(x, y, T, noGK) { let m = 1e9, r = null; for (const q of S.players) { if (q.team === T || (noGK && q.gk)) continue; const d = hyp(q.x - x, q.y - y); if (d < m) { m = d; r = q; } } return r; }
function laneBlocked(T, x1, y1, x2, y2, w = 22, noGK = false) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
  for (const q of S.players) {
    if (q.team === T || (noGK && q.gk) || q.state === 'fallen') continue;
    const t = ((q.x - x1) * dx + (q.y - y1) * dy) / L2; if (t < .05 || t > 1) continue;
    if (hyp(q.x - (x1 + dx * t), q.y - (y1 + dy * t)) < w) return true;
  }
  return false;
}

// ---------- computer players ----------
function aiTick(p, dt) {
  p.dvx = p.dvy = 0; p.sprinting = false;
  if (p.state !== 'run') return;
  const T = p.team, b = S.ball;
  if (p.gk) { aiKeeper(p, dt); return; }
  if (b.owner === p) { aiCarrier(p, dt); return; }
  if (T.chaser === p) { const c = T.chaseP; moveTo(p, c.x, c.y, hyp(c.x - p.x, c.y - p.y) > 70); return; }
  if (p.autoUntil > S.now && p.autoT) { moveTo(p, p.autoT.x, p.autoT.y, true); return; }
  const oppBall = b.owner && b.owner.team !== T;
  if (T.presser === p && oppBall) { aiPress(p, dt); return; }
  if (T.cover === p && oppBall) { aiCover(p); return; }
  // jog back into shape; only sprint when well out of position (and later still on the easier levels)
  // walk when nearly in place, jog when a bit out, sprint only when well out of position (later still on the easier levels)
  const h = homePos(p), d = hyp(h.x - p.x, h.y - p.y);
  moveTo(p, h.x, h.y, d > (oppBall ? 260 : 340) / Math.max(.6, T.sk.speed * T.sk.speed));
  const s = hyp(p.dvx, p.dvy), cap = Math.max(40, d * 1.5); if (s > cap) { p.dvx *= cap / s; p.dvy *= cap / s; }
}
function moveTo(p, tx, ty, sprint) {
  const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
  if (d < 4) { p.dvx = p.dvy = 0; return; }
  const spr = sprint && p.stamina > .15;
  const sp = Math.min((spr ? SPRINT : RUN) * p.spd * (S.ball.owner === p ? .9 : 1), d * 4.5);
  p.dvx = dx / d * sp; p.dvy = dy / d * sp; p.sprinting = spr && sp > RUN;
}
function homePos(p) {
  const T = p.team, b = S.ball, f = p.base, ba = toA(T, b.x), R = S.restart;
  if (R && R.kind === 'corner' && R.team === T.idx && p.role !== 'D') {
    const k = T.players.filter(q => q.role !== 'D' && !q.gk).indexOf(p), s = CORNER_SLOTS[clamp(k, 0, CORNER_SLOTS.length - 1)];
    return { x: fromA(T, s[0]), y: CY + s[1] * (R.py < CY ? 1 : -1) };
  }
  // the team moves as a block that follows the ball: deeper and narrower without it, longer and wider with it
  let back, depth, width, shift;
  if (T.hasBall) { back = clamp(ba - PW * .37, PW * .1, PW * .5); depth = PW * .5; width = PH * .86; shift = .16; }
  else if (T.oppHas) { back = clamp(ba - PW * .27, Math.max(PW * .055, Math.min(PW * .15, ba - 120)), PW * .42); depth = PW * .3; width = PH * .58; shift = .37; }   // the back line holds around the edge of the box
  else { back = clamp(ba - PW * .3, PW * .08, PW * .45); depth = PW * .38; width = PH * .72; shift = .26; }
  let a = back + (f.x - .17) / .45 * depth, y = CY + (f.y - .5) * width + (b.y - CY) * shift;
  if (T.hasBall) {
    if (p.pos === 'FB' && (f.y - .5) * (b.y - CY) > 0 && ba > PW * .45) a += PW * .1;   // the full back on the ball's side gets forward
    if (p.role === 'F') a = Math.max(a, Math.min(PW - 260, ba + 140));                   // strikers stay ahead of the ball
    a = Math.min(a, T.oppLine + (p.role === 'F' ? 25 : -40));                             // but nobody hangs around behind their defence
  }
  if (R && R.kind === 'corner' && R.team !== T.idx && p.role !== 'F') a = Math.min(a, BOX_D - 60);   // defending a corner: back into the box
  a = clamp(a, 60, PW - 110); y = clamp(y, 40, PH - 40);
  let x = fromA(T, a);
  if (T.hasBall) {
    // drift away from the nearest opponent to offer a pass
    const q = nearestOpp(x, y, T);
    if (q) { const d = hyp(q.x - x, q.y - y); if (d < 140 && d > .1) { const k = (140 - d) * .6 / d; x += (x - q.x) * k; y += (y - q.y) * k; } }
  } else if (T.oppHas && p.role !== 'F') {
    // pick up the nearest opponent in your zone and stay between them and goal
    const q = nearestOpp(x, y, T, true);
    if (q && q !== b.owner && hyp(q.x - x, q.y - y) < 230) {
      const gx = ownGoalX(T), gdx = gx - q.x, gdy = CY - q.y, gl = hyp(gdx, gdy) || 1;
      x = lerp(x, q.x + gdx / gl * 70, .5); y = lerp(y, q.y + gdy / gl * 70, .5);
    }
  }
  return { x: clamp(x, 20, PW - 20), y: clamp(y, 20, PH - 20) };
}
function aiPress(p, dt) {
  const o = S.ball.owner, T = p.team, sk = T.sk, b = S.ball;
  // a moment to react to the new ball carrier before closing them down
  if (S.now - T.lostAt < sk.react) { p.dvx = p.vx * .9; p.dvy = p.vy * .9; return; }
  const gx = ownGoalX(T), gdx = gx - b.x, gdy = CY - b.y, gl = hyp(gdx, gdy) || 1, d = hyp(b.x - p.x, b.y - p.y);
  // only close the ball down in the zone this level presses in; further up, just jog and shadow it from a distance
  const engaged = toA(T, o.x) < sk.pressLine * PW || d < 150;
  const off = !engaged ? 210 : p.stepUntil > S.now ? 2 : sk.contain;
  const tx = b.x + o.vx * .3 + gdx / gl * off, ty = b.y + o.vy * .3 + gdy / gl * off;
  // sprint to close down from far away, or to chase a carrier who is getting away (never on Easy)
  const away = (o.vx * (o.x - p.x) + o.vy * (o.y - p.y)) / (d || 1);
  moveTo(p, tx, ty, engaged && (hyp(tx - p.x, ty - p.y) > sk.sprintFrom || (sk.sprintFrom < 1e8 && away > 60 && d > sk.contain + 25)));
  if (!engaged) { const s = hyp(p.dvx, p.dvy), cap = RUN * .8 * p.spd; if (s > cap) { p.dvx *= cap / s; p.dvy *= cap / s; } p.sprinting = false; return; }
  // wait off the ball, then every so often step in to try and win it; if the carrier runs straight at you, stand your ground
  const at = (o.vx * (p.x - o.x) + o.vy * (p.y - o.y)) / (d || 1);
  if (p.stepUntil < S.now && ((d < sk.contain + 30 && Math.random() < sk.stepIn * dt) || (at > 120 && d < sk.contain + 60))) p.stepUntil = S.now + rnd(.35, .6);
  if (p.tackleCD > 0) return;
  const bd = d || 1;
  if (bd < 30 && Math.random() < sk.tackle * dt) startTackle(p, (b.x - p.x) / bd, (b.y - p.y) / bd);
  else if (bd < 48 && bd > 26 && Math.random() < sk.slide * dt) startSlide(p, (b.x - p.x) / bd, (b.y - p.y) / bd);
}
function aiCover(p) { const o = S.ball.owner, T = p.team, gx = ownGoalX(T), dx = gx - o.x, dy = CY - o.y, d = hyp(dx, dy) || 1, k = Math.min(140, d * .4); moveTo(p, o.x + dx / d * k, o.y + dy / d * k, true); }
function aiCarrier(p, dt) {
  const T = p.team, sk = T.sk, gx = oppGoalX(T), dG = hyp(gx - p.x, CY - p.y), press = nearestOppDist(p.x, p.y, T), a = toA(T, p.x);
  p.decideT -= dt;
  if (p.decideT <= 0 && S.now - p.gotBallAt > sk.settle && atFeet(p)) {
    p.decideT = sk.decide * rnd(.7, 1.3);
    if (dG < sk.range) {
      const ang = Math.abs(Math.atan2(CY - p.y, Math.abs(gx - p.x))), clear = !laneBlocked(T, p.x, p.y, gx, CY, 20, true);
      const chance = dG < 300 ? .9 : clear ? .25 + .6 * (1 - (dG - 300) / Math.max(1, sk.range - 300)) : .08;
      if (ang < 1.05 && Math.random() < chance) { aiShoot(p, dG); return; }
    }
    // from wide near the byline, whip a cross in
    if (a > PW - 660 && Math.abs(p.y - CY) > BOX_W / 2 - 90 && Math.random() < .6) { const c = crossTarget(p); if (c.r) { loftTo(p, c.x, c.y, c.r); return; } }
    // under pressure almost any safe pass will do; with time and space, keep the ball and carry it unless a good pass is on
    const bp = bestPass(p, 1150), need = (press < 40 ? -80 : press < 70 ? 40 : press < 115 ? 120 : 190) + (spaceAhead(p) ? 90 : 0);
    if (bp && bp.s > need) { if (bp.blocked && bp.d > 240) loftTo(p, bp.lead.x, bp.lead.y, bp.r); else passTo(p, bp.r); return; }
    p.drib = dribbleTarget(p);
    p.dribSprint = Math.random() < sk.carrySprint;
  }
  const tg = p.drib || { x: gx, y: CY };
  let dx = tg.x - p.x, dy = tg.y - p.y; const dl = hyp(dx, dy) || 1; dx /= dl; dy /= dl;
  let ax = 0, ay = 0;
  for (const q of S.players) {
    if (q.team === T || q.state === 'fallen') continue;
    const qx = q.x - p.x, qy = q.y - p.y, qd = hyp(qx, qy); if (qd > 150 || qd < 1) continue;
    const fr = (qx * dx + qy * dy) / qd; if (fr < -.3) continue;
    const w = (150 - qd) / 150 * 1.6 * (.6 + fr * .4); ax -= qx / qd * w; ay -= qy / qd * w;
  }
  if (p.y < 90) ay += (90 - p.y) / 90 * 1.5;
  if (p.y > PH - 90) ay -= (p.y - PH + 90) / 90 * 1.5;
  if (p.x < 60) ax += 1.2;
  if (p.x > PW - 60) ax -= 1.2;
  let mx = dx + ax, my = dy + ay; const ml = hyp(mx, my) || 1; mx /= ml; my /= ml;
  const spr = p.dribSprint && press > 140 && p.stamina > .35 && a < PW - 300 && spaceAhead(p), sp = (spr ? SPRINT : RUN) * p.spd * .9;
  p.dvx = mx * sp; p.dvy = my * sp; p.sprinting = spr;
}
function dribbleTarget(p) {
  const T = p.team, a = toA(T, p.x);
  if (a > PW - BOX_D - 120) return { x: fromA(T, PW - 90), y: CY + clamp(p.y - CY, -GW * .8, GW * .8) };
  return { x: fromA(T, Math.min(PW - 260, a + 420)), y: clamp(p.y + rnd(-200, 200), 160, PH - 160) };
}
const spaceAhead = p => nearestOppDist(p.x + p.team.dir * 130, p.y, p.team) > 110;
function aiShoot(p, dG) {
  const T = p.team, gx = oppGoalX(T), k = S.teams[1 - T.idx].players[0], top = CY - GW / 2 + 24, bot = CY + GW / 2 - 24;
  let gy = Math.abs(k.y - top) > Math.abs(k.y - bot) ? top : bot;
  if (Math.random() < .25) gy = gy === top ? bot : top;
  shootAt(p, gx, gy, clamp(.5 + dG / 2200 + rnd(0, .2), .5, .92), T.sk.shotNoise);
}
function bestPass(p, maxD) {
  const T = p.team, press = nearestOppDist(p.x, p.y, T), pa = toA(T, p.x); let best = null;
  for (const r of T.players) {
    if (r === p || r.state !== 'run') continue;
    if (r.gk && !(press < 60 && pa < PW * .3)) continue;
    const lx = r.x + r.vx * .45, ly = r.y + r.vy * .45, d = hyp(lx - p.x, ly - p.y);
    if (d < 110 || d > maxD) continue;
    const prog = toA(T, lx) - pa, space = Math.min(180, nearestOppDist(lx, ly, T)), blocked = laneBlocked(T, p.x, p.y, lx, ly, 26 + d * .03);
    const s = prog * .35 + space * .85 - Math.abs(d - 420) * .07 + (r.role === 'F' && toA(T, lx) > PW - 800 ? 45 : 0) - (blocked ? 260 : 0) + rnd(-1, 1) * T.sk.passVar;
    if (!best || s > best.s) best = { r, s, d, blocked, lead: { x: lx, y: ly } };
  }
  return best;
}
function crossTarget(p) {
  const T = p.team; let best = null, bs = -1e9;
  for (const r of T.players) {
    if (r === p || r.gk) continue;
    if (toA(T, r.x) < PW - BOX_D - 30 || Math.abs(r.y - CY) > BOX_W / 2 - 120) continue;
    const s = Math.min(160, nearestOppDist(r.x, r.y, T)) - Math.abs(r.y - CY) * .25 + rnd(0, 40);
    if (s > bs) { bs = s; best = r; }
  }
  if (best) return { x: best.x, y: best.y, r: best };
  return { x: fromA(T, PW - SPOT + 20), y: CY + rnd(-90, 90), r: null };
}
function aiRestartKick(tk, R) {
  const T = tk.team;
  if (R.kind === 'corner') { const c = crossTarget(tk); loftTo(tk, c.x, c.y, c.r); return; }
  const bp = bestPass(tk, R.kind === 'throw' ? 620 : 1150);
  if (bp) { if (R.kind === 'throw' || bp.blocked) loftTo(tk, bp.lead.x, bp.lead.y, bp.r); else passTo(tk, bp.r); }
  else loftTo(tk, fromA(T, clamp(toA(T, tk.x) + 420, 200, PW - 300)), clamp(tk.y, 200, PH - 200), null);
}
function aiKeeper(k, dt) {
  const T = k.team, b = S.ball, gx = ownGoalX(T);
  if (b.owner === k) {
    k.holdT -= dt; if (!k.holding) k.holdT = Math.min(k.holdT, .3);
    const D = k.dist;
    k.faceTo = D && D.r ? Math.atan2(D.r.y - k.y, D.r.x - k.x) : T.dir === 1 ? 0 : Math.PI;
    if (D) { D.t += dt; if (D.t >= D.rel) releaseDist(k); }
    else if (k.holdT <= 0) keeperDistribute(k);
    return;
  }
  const a = toA(T, b.x), va = T.dir * b.vx;
  let threat = false;
  if (!b.owner && b.intended !== k && va < -240 && a < 1150) {
    const t = a / -va, yh = b.y + b.vy * t, zh = b.z + b.vz * t - .5 * GRAV * t * t;
    threat = t < 1.6 && Math.abs(yh - CY) < GW / 2 + 45 && zh < GH + 30;
  }
  if (threat) { if (k.shotSeen < 0) { k.shotSeen = S.now; k.reactT = T.sk.kReact * rnd(.7, 1.45); } } else k.shotSeen = -1;
  // a shot is coming: for a moment the keeper is set and can't move (reaction time), then shuffles across or dives
  if (threat && S.now - k.shotSeen < k.reactT) { k.dvx = k.vx * .2; k.dvy = k.vy * .2; return; }
  if (threat) {
    const tK = Math.max(.02, (a - toA(T, k.x)) / -va), yK = clamp(b.y + b.vy * tK, CY - GW / 2 - 12, CY + GW / 2 + 12), dy = yK - k.y;
    k.faceTo = T.dir === 1 ? 0 : Math.PI;
    const zK = b.z + b.vz * tK - .5 * GRAV * tK * tK;
    if (Math.abs(dy) > 26 && tK < .6) startDive(k, Math.sign(dy), Math.abs(dy), tK, (zK - 8) / 55);
    else { moveTo(k, k.x, yK, true); const s = hyp(k.dvx, k.dvy), cap = T.sk.dive * .75; if (s > cap) { k.dvx *= cap / s; k.dvy *= cap / s; } }
    return;
  }
  if (!b.owner && T.chaser === k) { moveTo(k, T.chaseP.x, T.chaseP.y, true); return; }
  // stand on the line between the ball and the middle of the goal, a little further off the line as the ball gets closer
  const bdx = b.x - gx, bdy = b.y - CY, bd = hyp(bdx, bdy) || 1, r = clamp(24 + (1100 - bd) * .045, 24, 75);
  let tx = gx + bdx / bd * r; const ty = clamp(CY + bdy / bd * r, CY - GW / 2 + 8, CY + GW / 2 - 8);
  tx = T.dir === 1 ? Math.max(tx, 10) : Math.min(tx, PW - 10);
  moveTo(k, tx, ty, false);
  k.faceTo = Math.atan2(b.y - k.y, b.x - k.x);
}
function startDive(k, sgn, dist, t, h = .5) {
  if (k.state !== 'run') return;
  setSt(k, 'dive', .6); k.diveDir = sgn; k.vx *= .3; k.diveH = clamp(h, 0, 1); k.cT = k.pT = 9;
  k.vy = sgn * clamp(dist / Math.max(.12, t) + 50, 120, k.team.sk.dive * rnd(.85, 1.12));
  k.jvz = lerp(40, 215, k.diveH) * JUMP;   // a little hop for a low ball, a real spring for a high one
  k.face = k.x > CX ? Math.PI : 0;
}
function keeperDistribute(k) {
  const T = k.team; let best = null, bs = -1e9;
  for (const r of T.players) {
    if (r === k) continue;
    const d = hyp(r.x - k.x, r.y - k.y); if (d < 150 || d > 1000) continue;
    const s = Math.min(180, nearestOppDist(r.x, r.y, T)) * 1.1 - d * .06 + toA(T, r.x) * .03 - (laneBlocked(T, k.x, k.y, r.x, r.y, 30) ? 260 : 0) + rnd(0, 40);
    if (s > bs) { bs = s; best = r; }
  }
  // short: roll it out; medium: throw it; otherwise kick it long. Not with the ball at his feet (after a back pass): just pass it.
  if (!k.holding) { k.holding = false; if (best && bs > 60) passTo(k, best); else loftTo(k, fromA(T, PW * rnd(.48, .62)), CY + rnd(-520, 520), null); return; }
  const kind = best && bs > 60 ? (hyp(best.x - k.x, best.y - k.y) < 430 ? 'roll' : 'gthrow') : 'punt';
  k.dist = { kind, r: kind === 'punt' ? null : best, t: 0, rel: kind === 'roll' ? .36 : kind === 'gthrow' ? .42 : .4 };
  k.bH = kind === 'punt' ? 0 : 1;
}
function releaseDist(k) {
  const D = k.dist, T = k.team; k.dist = null; k.holding = false; k.bH = 0;
  if (D.kind === 'roll') { passTo(k, D.r); k.kKind = 'roll'; }
  else if (D.kind === 'gthrow') { const d = hyp(D.r.x - k.x, D.r.y - k.y); loftTo(k, D.r.x, D.r.y, D.r, clamp(d / 640, .55, 1.3)); k.kKind = 'gthrow'; }
  else { loftTo(k, fromA(T, PW * rnd(.48, .62)), CY + rnd(-520, 520), null); k.kKind = 'kick'; k.kPow = 1; k.kLoft = true; }
}

// ---------- kicking ----------
function kick(p, vx, vy, vz, target) {
  const b = S.ball, thr = p.holding && !p.gk;
  b.owner = null; p.holding = false;
  b.vx = vx; b.vy = vy; b.vz = vz; b.through = false; if (b.z < 1) b.z = 1;
  if (S.human >= 0 && !isCtl(p) && S.teams[S.human]) S.teams[S.human].passKeys = null;
  b.last = p; b.lastTeam = p.team.idx; b.intended = target || null; S.lastKick = { x: b.x, y: b.y, z: b.z, sp: hyp(vx, vy), t: S.now, gk: p.gk };
  p.kickCD = .28; p.charge = null; p.chargeT = 0; p.buffer = null;
  p.kT = 0; p.kDir = hyp(vx, vy) > 1 ? Math.atan2(vy, vx) : p.face; p.kPow = clamp(hyp(vx, vy) / 900, .2, 1); p.kLoft = vz > 190; p.kKind = thr ? 'throw' : 'kick';
  if (S.phase === 'restart') { S.phase = 'play'; S.restart = null; b.fromSet = S.now; }
}
const loftTime = d => clamp(.55 + d / 900, .6, 2.1);
function receiverAuto(r, tx, ty, t) { const b = S.ball; b.intended = r; b.intendedUntil = S.now + t + .6; b.arriveAt = S.now + t; r.autoT = { x: tx, y: ty }; r.autoUntil = S.now + t + .5; }

// a ground pass into the receiver's path, struck so it arrives at a speed they can control. Your passes go exactly where you aim.
function passTo(p, r) {
  const b = S.ball, me = isCtl(p), sk = p.team.sk; let tx = r.x, ty = r.y;
  for (let i = 0; i < 3; i++) { const d = hyp(tx - b.x, ty - b.y), va = arriveSpeed(d), t = rollTime(rollKick(d, va), va); tx = r.x + r.vx * t * .85; ty = r.y + r.vy * t * .85; }
  tx = clamp(tx, 15, PW - 15); ty = clamp(ty, 15, PH - 15);
  const d = hyp(tx - b.x, ty - b.y) || 1, va = me || sk.smart ? Math.min(passPace(p, tx, ty, d).va, me ? 520 : 440 * sk.touch) : arriveSpeed(d), v0 = rollKick(d, va), v = v0 * (me ? 1 : 1 + rnd(-1, 1) * sk.powErr);
  const ang = Math.atan2(ty - b.y, tx - b.x) + rnd(-1, 1) * (me ? .008 : sk.passErr);
  kick(p, Math.cos(ang) * v, Math.sin(ang) * v, b.z > 10 ? 0 : rnd(0, 18), r);
  receiverAuto(r, tx, ty, rollTime(v0, va));
  S.stats.passes++; sfx('pass');
}
function loftTo(p, tx, ty, r, flight) {
  const b = S.ball, me = isCtl(p), sk = p.team.sk, ft = d => flight || loftTime(d);
  if (r) for (let i = 0; i < 2; i++) { const t = ft(hyp(tx - b.x, ty - b.y)); tx = r.x + r.vx * t * .8; ty = r.y + r.vy * t * .8; }
  tx = clamp(tx, 10, PW - 10); ty = clamp(ty, 10, PH - 10);
  // launch speed that lands it on the spot, allowing for air drag
  const d = hyp(tx - b.x, ty - b.y) || 1, t = ft(d), v = d * AIR_K / (1 - Math.exp(-AIR_K * t)) * (me ? 1 : 1 + rnd(-1, 1) * sk.powErr * .6), vz = (.5 * GRAV * t * t - b.z) / t;
  const ang = Math.atan2(ty - b.y, tx - b.x) + rnd(-1, 1) * (me ? .012 : sk.passErr);
  kick(p, Math.cos(ang) * v, Math.sin(ang) * v, vz, r);
  if (r) receiverAuto(r, tx, ty, t);
  S.stats.passes++; S.stats.lofts++; sfx('chip');
}
// shots: about 20 m/s on a gentle one up to about 35 m/s flat out
function shootAt(p, gx, gy, pow, noise) {
  const b = S.ball, dx = gx - b.x, dy = gy - b.y, d = hyp(dx, dy) || 1, ang = Math.atan2(dy, dx) + rnd(-1, 1) * noise;
  const sp = 560 + 440 * pow, t = d / sp * (1 + AIR_K * d / sp * .5), h = clamp(5 + pow * pow * pow * 70 + rnd(-1, 1) * noise * 110, 0, 150);
  kick(p, Math.cos(ang) * sp, Math.sin(ang) * sp, clamp((h - b.z + .5 * GRAV * t * t) / t, 0, 520), null);
  S.stats.shots++; sfx('shot');
}
function startTackle(p, dx, dy) {
  if (p.state !== 'run' || p.tackleCD > 0) return;
  setSt(p, 'tackle', .22); p.tackleHit = false; p.face = Math.atan2(dy, dx);
  p.vx += dx * 150; p.vy += dy * 150; p.tackleCD = .75;
}
function startSlide(p, dx, dy) {
  if (p.state !== 'run' || p.tackleCD > 0) return;
  setSt(p, 'slide', .6); p.tackleHit = false; p.face = Math.atan2(dy, dx);
  const sp = Math.max(300, hyp(p.vx, p.vy) + 120) * p.spd; p.vx = dx * sp; p.vy = dy * sp; p.tackleCD = 1.1; p.charge = null; spawnGrass(p.x, p.y);
}
function pokeAway(p, o) {
  const b = S.ball, a = p.face + rnd(-.6, .6), sp = rnd(140, 240);
  b.owner = null; o.holding = false; b.vx = Math.cos(a) * sp + o.vx * .3; b.vy = Math.sin(a) * sp + o.vy * .3; b.vz = rnd(0, 40);
  o.kickCD = .35; o.stagger = .25; o.charge = null; b.last = p; b.lastTeam = p.team.idx; b.intended = null; S.stats.nicks++; sfx('thud', .6);
}
function knockDown(q, a) {
  setSt(q, 'fallen', 1); q.fallDir = a; q.fallUp = Math.cos(q.face - a) < 0; q.lyYaw = q.fallUp ? a + Math.PI : a;
  q.vx += Math.cos(a) * 120; q.vy += Math.sin(a) * 120; q.charge = null; q.holding = false;
  const b = S.ball; if (b.owner === q) { b.owner = null; b.vx = q.vx * .8 + rnd(-60, 60); b.vy = q.vy * .8 + rnd(-60, 60); b.vz = rnd(0, 60); }
  spawnPuff(q.x, q.y); sfx('fall');
}

// ---------- you ----------
function humanTick(T, dt, moveOnly) {
  const b = S.ball;
  let p = T.ctl;
  if (!p || p.gk) { p = nearestTo(T, b.x, b.y, true); setCtl(T, p); }
  // switching: point the direction keys roughly at a team-mate and press switch to get him; with no direction you get the one
  // best placed to close the ball down. While the key is held a marker shows who you'd get; letting go switches.
  if (hit('sw') && b.owner !== p) T.swAim = true;
  if (T.swAim) {
    T.swPick = switchPick(T, p, inputVec());
    if (!down('sw') || b.owner === p) { const n = b.owner === p ? null : T.swPick; T.swAim = false; T.swPick = null; if (n) { setCtl(T, n); p = n; } }
  }
  if (hit('cyc') && b.owner !== p) { const list = T.players.filter(q => !q.gk).sort((u, v) => hyp(u.x - b.x, u.y - b.y) - hyp(v.x - b.x, v.y - b.y)); p = list[(list.indexOf(p) + 1) % list.length]; setCtl(T, p); }
  p.dvx = p.dvy = 0; p.sprinting = false;
  const iv = inputVec(), has = b.owner === p, moving = !!(iv.x || iv.y);
  const aim = moving ? Math.atan2(iv.y, iv.x) : p.face, ax = Math.cos(aim), ay = Math.sin(aim);
  if (p.state === 'run') {
    const spr = down('sprint') && p.stamina > .05, max = (spr ? SPRINT : RUN) * p.spd * (has ? .92 : 1);
    // a pass is on its way to you: your player goes to meet it (or runs onto a through ball). While you keep holding the
    // direction you passed in, it's ignored; press a different direction (or let go and press again) and it nudges the run.
    if (!has && !b.owner && b.intended === p && S.now < b.intendedUntil) {
      const c = b.through && p.autoT ? p.autoT : interceptFor(p, T.meetT || 0).pt, pk = T.passKeys;
      moveTo(p, c.x, c.y, true);
      if (pk && (iv.x !== pk.x || iv.y !== pk.y)) T.passKeys = null;
      if (moving && !T.passKeys) { p.dvx = p.dvx * .55 + iv.x * max * .45; p.dvy = p.dvy * .55 + iv.y * max * .45; }
    }
    else {
      if (moving) { p.dvx = iv.x * max; p.dvy = iv.y * max; p.sprinting = spr; p.autoUntil = 0; }
      else if (p.autoUntil > S.now && p.autoT) moveTo(p, p.autoT.x, p.autoT.y, true);
      // a loose ball about to roll right past you: your player moves towards it a bit (unless you're steering away from it)
      if (!has && !b.owner && !b.inNet && p.kickCD <= 0 && !(b.last === p && S.lastKick && S.now - S.lastKick.t < .6)) {
        let c = null, cd = 80;
        for (const s of PRED) { if (s.t > .7) break; if (s.z > 30) continue; const d = hyp(s.x - p.x, s.y - p.y); if (d < cd) { cd = d; c = s; } }
        if (c && cd > 8) {
          const dx = (c.x - p.x) / cd, dy = (c.y - p.y) / cd;
          if (!moving) moveTo(p, c.x, c.y, false);
          else if (iv.x * dx + iv.y * dy > -.3) { p.dvx = p.dvx * .55 + dx * max * .45; p.dvy = p.dvy * .55 + dy * max * .45; }
        }
      }
    }
  }
  // who a pass would go to right now (shown with a ring under them)
  T.passPick = has ? pickTarget(p, ax, ay, { gk: true, cone: .5 }) : null;
  if (moveOnly) return;
  const bd = hyp(b.x - p.x, b.y - p.y), loose = !b.owner, near = loose && bd < 110 && !b.inNet;
  if (has) {
    // the ball has to be at your feet to kick it: when you have knocked it ahead, the kick happens as you reach it
    const feet = atFeet(p);
    if (p.buffer && feet && S.now - p.buffer.t < .5) { const bf = p.buffer; p.buffer = null; doAction(p, bf); return; }
    if (hit('pass')) { if (feet) humanPass(p, ax, ay); else p.buffer = { a: 'pass', t: S.now, dir: aim }; }
    else if (hit('thru')) { if (feet) humanThrough(p, ax, ay); else p.buffer = { a: 'thru', t: S.now, dir: aim }; }
    else {
      if (!p.charge) { if (hit('shoot')) { p.charge = 'shoot'; p.chargeT = 0; } else if (hit('chip')) { p.charge = 'chip'; p.chargeT = 0; } }
      if (p.charge) {
        p.chargeT += dt;
        if (!down(p.charge) || p.chargeT > 1.25) {
          const pow = Math.min(1, p.chargeT / .95), a = p.charge; p.charge = null;
          if (!feet) p.buffer = { a, t: S.now, pow, dir: aim };
          else if (a === 'shoot') humanShoot(p, iv, ax, ay, pow); else humanChip(p, ax, ay, pow);
        }
      }
    }
    return;
  }
  if (p.charge) { p.chargeT += dt; if (!down(p.charge)) { p.buffer = { a: p.charge, t: S.now, pow: Math.min(1, p.chargeT / .95), dir: aim }; p.charge = null; } }
  const aerialNear = loose && b.z > 14 && bd < 95;
  if (hit('shoot')) {
    if (aerialNear) { p.headerAt = S.now; p.headerKind = 'shot'; }
    else if (near) { p.charge = 'shoot'; p.chargeT = 0; }
    else if (p.state === 'run') startSlide(p, ax, ay);
  }
  if (hit('pass')) {
    if (aerialNear) { p.headerAt = S.now; p.headerKind = 'pass'; }
    else if (near) p.buffer = { a: 'pass', t: S.now, dir: aim };
  }
  if (near && hit('chip')) { p.charge = 'chip'; p.chargeT = 0; }
  if (near && hit('thru')) p.buffer = { a: 'thru', t: S.now, dir: aim };
}
// who the switch key gives you. Pointing: the team-mate roughly that way from your player (a wide arc), preferring ones nearer the ball.
// No direction: when they have the ball, whoever can get across the carrier's path soonest; otherwise whoever is nearest the ball.
function switchPick(T, p, iv) {
  const b = S.ball, own = b.owner, pointing = !!(iv.x || iv.y), il = hyp(iv.x, iv.y) || 1;
  let best = null, bs = -1e9;
  for (const q of T.players) {
    if (q === p || q.gk || q.state === 'fallen') continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy) || 1, db = hyp(q.x - b.x, q.y - b.y);
    let s;
    if (pointing) { const c = (dx * iv.x + dy * iv.y) / (d * il); if (c < .2) continue; s = c * 600 - db * .3 - d * .1; }
    else if (own && own.team !== T) s = -interceptFor(q).t * 400 - db * .1;
    else s = -db;
    if (s > bs) { bs = s; best = q; }
  }
  return best || (pointing ? switchPick(T, p, { x: 0, y: 0 }) : null);
}
// who a pass in this direction goes to: the team-mate closest to where you aim, preferring nearer and unmarked ones.
// If nobody is roughly that way it looks wider, rather than passing to no one (unless o.strict).
function pickTarget(p, ax, ay, o) {
  const T = p.team, pa = toA(T, p.x); let best = null, bs = -1e9;
  for (const cone of o.strict ? [o.cone] : [o.cone, -.25]) {
    for (const r of T.players) {
      if (r === p || r.state === 'fallen' || (r.gk && !o.gk)) continue;
      const lx = r.x + r.vx * .3, ly = r.y + r.vy * .3, dx = lx - p.x, dy = ly - p.y, d = hyp(dx, dy);
      if (d < 50 || d > (o.max || 1300)) continue;
      const c = (dx * ax + dy * ay) / d; if (c < cone) continue;
      const s = c * 520 - d * .16 + Math.min(140, nearestOppDist(lx, ly, T)) * .45 - (laneBlocked(T, p.x, p.y, lx, ly, 20 + d * .02) ? 90 : 0)
        - (passPace(p, lx, ly, d).ok ? 0 : 110) + (o.fwd ? (toA(T, lx) - pa) * .2 : 0) - (r.gk ? 120 : 0);
      if (s > bs) { bs = s; best = r; }
    }
    if (best) break;
  }
  return best;
}
function humanPass(p, ax, ay) {
  const iv = inputVec(); p.team.passKeys = { x: iv.x, y: iv.y };
  const thr = p.holding && !p.gk, r = pickTarget(p, ax, ay, { gk: true, cone: .5, max: thr ? 650 : 1300 });
  if (r) { if (thr) loftTo(p, r.x, r.y, r); else passTo(p, r); if (!r.gk) setCtl(p.team, r); }
  else { const v = rollKick(300, 200); kick(p, ax * v, ay * v, 0, null); sfx('pass'); }
}
function humanThrough(p, ax, ay) {
  const iv = inputVec(); p.team.passKeys = { x: iv.x, y: iv.y };
  const T = p.team, r = pickTarget(p, ax, ay, { cone: .35, fwd: true, max: 1300 });
  if (!r) { humanPass(p, ax, ay); return; }
  // into the space in front of the runner, towards goal, timed so they arrive together with the ball
  const gx = oppGoalX(T), gl = hyp(gx - r.x, CY - r.y) || 1, b = S.ball;
  let rx = ax * .5 + (gx - r.x) / gl * .5, ry = ay * .5 + (CY - r.y) / gl * .5; const rl = hyp(rx, ry) || 1; rx /= rl; ry /= rl;
  let tx = r.x, ty = r.y, t = 1, v = 300;
  for (let i = 0; i < 3; i++) {
    const lead = clamp(SPRINT * r.spd * .85 * t, 120, 560);
    tx = clamp(r.x + rx * lead, 40, PW - 40); ty = clamp(r.y + ry * lead, 40, PH - 40);
    v = rollKick(hyp(tx - b.x, ty - b.y), 180); t = rollTime(v, 180);
  }
  const d = hyp(tx - b.x, ty - b.y) || 1;
  kick(p, (tx - b.x) / d * v, (ty - b.y) / d * v, 0, r); b.through = true;
  receiverAuto(r, tx, ty, t); r.autoUntil = S.now + t + .8;
  setCtl(T, r); S.stats.passes++; sfx('pass');
}
function humanShoot(p, iv, ax, ay, pow) {
  const T = p.team, b = S.ball, gx = oppGoalX(T), tx = gx - b.x, ty = CY - b.y, tl = hyp(tx, ty) || 1;
  // pushing away from goal while shooting: a big clearance
  if (iv.x * T.dir < -.3 && (ax * tx + ay * ty) / tl < -.2) { const sp = 520 + 400 * pow; kick(p, ax * sp, ay * sp, 140 + 150 * pow, null); sfx('shot'); return; }
  const side = iv.y ? Math.sign(iv.y) : -Math.sign((b.y - CY) || (Math.random() - .5));
  shootAt(p, gx, CY + side * (GW / 2 - (iv.y ? 16 : 28)), pow, .016 + (pow > .9 ? .03 : 0));
}
function humanChip(p, ax, ay, pow) {
  const T = p.team, b = S.ball, iv = inputVec(); T.passKeys = { x: iv.x, y: iv.y };
  // from out wide in the final third it's a cross into the box
  if (toA(T, p.x) > PW - 720 && Math.abs(p.y - CY) > BOX_W / 2 - 140) {
    const r = pickTarget(p, ax, ay, { cone: -.3, max: 900, strict: true }), c = r && toA(T, r.x) > PW - BOX_D - 60 ? { x: r.x, y: r.y, r } : crossTarget(p);
    loftTo(p, c.x, c.y, c.r); if (c.r) setCtl(T, c.r); return;
  }
  const r = pickTarget(p, ax, ay, { cone: .65, max: 1500, strict: true });
  if (r) { loftTo(p, r.x, r.y, r); setCtl(T, r); return; }
  const d = 260 + 900 * pow; loftTo(p, b.x + ax * d, b.y + ay * d, null);
}
function doAction(p, bf) {
  const ax = Math.cos(bf.dir), ay = Math.sin(bf.dir);
  if (bf.a === 'pass') humanPass(p, ax, ay);
  else if (bf.a === 'thru') humanThrough(p, ax, ay);
  else if (bf.a === 'chip') humanChip(p, ax, ay, bf.pow ?? .6);
  else humanShoot(p, inputVec(), ax, ay, bf.pow ?? .75);
}

// ---------- bodies moving ----------
function timers(p, dt) {
  p.kickCD -= dt; p.tackleCD -= dt; if (p.stagger > 0) p.stagger -= dt;
  if (p.state !== 'run') { p.stT -= dt; if (p.stT <= 0) endState(p); }
  if (p.sprinting && hyp(p.vx, p.vy) > RUN * .9) p.stamina = Math.max(0, p.stamina - .2 * dt); else p.stamina = Math.min(1, p.stamina + .09 * dt);
  if (p.jz > 0 || p.jvz > 0) { p.jvz -= GRAV * dt; p.jz += p.jvz * dt; if (p.jz <= 0) { p.jz = 0; p.jvz = 0; } }
}
function endState(p) {
  const was = p.state;
  if (was === 'slide' || was === 'dive') { p.gKind = was; setSt(p, 'getup', was === 'dive' ? .5 : .32); }
  else if (was === 'fallen') { p.gKind = was; setSt(p, 'getup', .4); }
  else { p.state = 'run'; p.stT = 0; }
}
function physicsPlayers(dt) {
  const P = S.players;
  for (const p of P) {
    let dvx = p.dvx, dvy = p.dvy, acc = S.ball.owner === p ? ACC * .8 : ACC;
    if (p.state === 'slide') { const f = Math.exp(-2.4 * dt); p.vx *= f; p.vy *= f; acc = 0; }
    else if (p.state === 'dive') { const f = Math.exp(-1.6 * dt); p.vx *= f; p.vy *= f; acc = 0; }
    else if (p.state === 'fallen' || p.state === 'getup') { dvx = dvy = 0; acc = 700; }
    else if (p.state === 'tackle') acc = 500;
    if (p.stagger > 0) { dvx *= .45; dvy *= .45; }
    if (acc > 0) { let ax = dvx - p.vx, ay = dvy - p.vy; const al = hyp(ax, ay), m = acc * dt; if (al > m) { ax *= m / al; ay *= m / al; } p.vx += ax; p.vy += ay; }
    p.x = clamp(p.x + p.vx * dt, -55, PW + 55); p.y = clamp(p.y + p.vy * dt, -45, PH + 45);
    for (const gx of [0, PW]) {
      const inside = gx === 0 ? p.x < -2 : p.x > PW + 2;
      if (inside && Math.abs(p.y - CY) < GW / 2 + PR) { if (Math.abs(p.y - CY) > GW / 2 - 2) p.y = CY + Math.sign(p.y - CY) * (GW / 2 + PR); else p.x = gx === 0 ? -2 : PW + 2; }
    }
    if (p.state === 'run' || p.state === 'tackle') {
      const sp = hyp(p.vx, p.vy), tf = p.faceTo != null ? p.faceTo : sp > 25 ? Math.atan2(p.vy, p.vx) : Math.atan2(S.ball.y - p.y, S.ball.x - p.x);
      p.face += angDiff(p.face, tf) * Math.min(1, 14 * dt);
    }
    p.faceTo = null;
  }
  for (let i = 0; i < P.length; i++) {
    const a = P[i]; if (a.state === 'fallen') continue;
    for (let j = i + 1; j < P.length; j++) {
      const c = P[j]; if (c.state === 'fallen') continue;
      const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy, md = PR * 2;
      if (d2 < md * md && d2 > 1e-4) {
        const d = Math.sqrt(d2), push = (md - d) / 2, nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
      }
    }
  }
}
function stateContacts(p) {
  const b = S.ball;
  if (p.state === 'tackle' && !p.tackleHit) {
    const fx = p.x + Math.cos(p.face) * 14, fy = p.y + Math.sin(p.face) * 14;
    if (b.z < 16 && hyp(b.x - fx, b.y - fy) < 18) {
      p.tackleHit = true; const o = b.owner;
      if (o && o.team !== p.team) {
        if (o.holding) return;
        if (Math.random() < (isCtl(p) ? .7 : p.team.sk.tackleWin) + exposed(o) * .2) { if (Math.random() < .45) gainBall(p); else pokeAway(p, o); o.stagger = .35; o.kickCD = .35; S.stats.tackles++; sfx('tackle'); }
        else p.stagger = .3;
      } else if (!o) { const sp = Math.max(160, hyp(b.vx, b.vy) * .4); b.vx = Math.cos(p.face) * sp; b.vy = Math.sin(p.face) * sp; b.last = p; b.lastTeam = p.team.idx; b.intended = null; p.kickCD = .15; }
    }
  } else if (p.state === 'slide') {
    const fx = p.x + Math.cos(p.face) * 16, fy = p.y + Math.sin(p.face) * 16, sp = hyp(p.vx, p.vy);
    if (!p.tackleHit && b.z < 16 && hyp(b.x - fx, b.y - fy) < 20 && !(b.owner && (b.owner.holding || b.owner.team === p.team))) {
      p.tackleHit = true; if (b.owner) { b.owner.stagger = .4; b.owner.kickCD = .4; S.stats.tackles++; }
      const a = p.face + rnd(-.35, .35), v = rnd(260, 360);
      b.owner = null; b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = rnd(20, 90); b.last = p; b.lastTeam = p.team.idx; b.intended = null; p.kickCD = .3; sfx('tackle');
    }
    if (sp > 120) for (const q of S.players) { if (q.team === p.team || q.state === 'fallen' || q.state === 'getup' || q.holding) continue; if (hyp(q.x - fx, q.y - fy) < 20) knockDown(q, p.face); }
  }
}

// ---------- the ball ----------
function ballTick(dt) {
  const b = S.ball; b.px = b.x; b.py = b.y;
  const o = b.owner;
  if (o) {
    if (o.holding) {
      const R = o.rig;
      if (R) { b.x = R.ball[0]; b.y = R.ball[1]; b.z = Math.max(0, R.ball[2] - BR); } else { b.x = o.x + Math.cos(o.face) * 8; b.y = o.y + Math.sin(o.face) * 8; b.z = 28; }
      b.vx = o.vx; b.vy = o.vy; b.vz = 0; return;
    }
    // dribbling: the ball sits just ahead in the direction you're running, trails round a sharp turn,
    // and at a sprint gets knocked further ahead every stride (where a defender can nick it)
    const sp = hyp(o.vx, o.vy), mx = sp > 25 ? o.vx / sp : Math.cos(o.face), my = sp > 25 ? o.vy / sp : Math.sin(o.face);
    let fx = Math.cos(o.face) * .4 + mx * .6, fy = Math.sin(o.face) * .4 + my * .6; const fl = hyp(fx, fy) || 1; fx /= fl; fy /= fl;
    const spr = clamp((sp - RUN) / (SPRINT - RUN), 0, 1), ahead = PR + 6 + sp * .03 + spr * 12 * (.5 + .5 * Math.sin(o.ph));
    // the ball is pulled towards that spot by a damped spring that also matches the dribbler's speed, so it keeps its
    // place on a straight run but carries on for a moment when you turn sharply
    const tx = o.x + fx * ahead, ty = o.y + fy * ahead, w = 10 - 3 * spr;
    b.vx += (w * w * (tx - b.x) + 2 * w * (o.vx - b.vx)) * dt; b.vy += (w * w * (ty - b.y) + 2 * w * (o.vy - b.vy)) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(0, b.z - 220 * dt); b.vz = 0;
    b.roll += sp * dt * .16; return;
  }
  if (b.z > 0 || b.vz > 0) { b.vz -= GRAV * dt; const f = Math.exp(-AIR_K * dt); b.vx *= f; b.vy *= f; }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.z <= 0) { b.z = 0; if (b.vz < -70) { const imp = -b.vz; b.vz = imp * .5; b.vx *= .86; b.vy *= .86; if (imp > 160) sfx('thud', Math.min(1, imp / 500)); } else b.vz = 0; }
  if (b.z === 0 && b.vz === 0) { const sp = hyp(b.vx, b.vy); if (sp > 0) { const ns = Math.max(0, sp - (ROLL_C + ROLL_Q * sp * sp) * dt); b.vx *= ns / sp; b.vy *= ns / sp; } }
  b.roll += hyp(b.vx, b.vy) * dt * .16;
  if (b.inNet) netConstrain(b);
}
function netConstrain(b) {
  const left = b.x < CX, back = left ? -GD + BR : PW + GD - BR, line = left ? -BR : PW + BR;
  if (left ? b.x < back : b.x > back) { b.x = back; b.vx *= -.15; b.vy *= .5; b.vz *= .5; }
  if (left ? b.x > line : b.x < line) { b.x = line; b.vx *= -.2; }
  const yl = GW / 2 - BR; if (Math.abs(b.y - CY) > yl) { b.y = CY + Math.sign(b.y - CY) * yl; b.vy *= -.2; }
  if (b.z > GH - BR) { b.z = GH - BR; b.vz = -Math.abs(b.vz) * .2; }
  const f = Math.exp(-2.5 * DT); b.vx *= f; b.vy *= f;
}
function ballInteractions(dt) {
  const b = S.ball;
  if (b.owner) { contest(dt); return; }
  if (b.inNet) return;
  let best = null, bd = 1e9;
  for (const p of S.players) {
    if (p.kickCD > 0 || (p.state !== 'run' && p.state !== 'tackle' && p.state !== 'dive')) continue;
    const hands = p.gk && inOwnBox(p.team, p.x, p.y), dv = p.state === 'dive';
    // your side stretches for a ball that comes close: a long way (about 2 m) for a pass meant for them, about 1.2 m for any other
    const ext = !p.gk && p.state === 'run' && S.human === p.team.idx && b.z < 34 ? (b.intended === p ? 54 : 32) : 0;
    const reach = hands ? (dv ? 23 : 20) : Math.max(PR + BR + 2.5, ext);
    const cx = dv ? p.x : p.x + Math.cos(p.face) * 3, cy = dv ? p.y + p.diveDir * 10 : p.y + Math.sin(p.face) * 3, d = segDist(cx, cy, b.px, b.py, b.x, b.y);
    if (d > reach || b.z > (hands ? (dv ? 66 : 84) : 66) + p.jz) continue;
    if (d < bd) { bd = d; best = p; }
  }
  if (best) { if (bd > PR + BR + 5 && !best.gk) { best.rT = 0; best.rDir = Math.atan2(b.y - best.y, b.x - best.x); } touchBall(best); }
}
function segDist(x, y, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy; const t = L > 1e-6 ? clamp(((x - x1) * dx + (y - y1) * dy) / L, 0, 1) : 0; return hyp(x - x1 - dx * t, y - y1 - dy * t); }
function touchBall(p) {
  const b = S.ball, T = p.team, rs = hyp(b.vx - p.vx, b.vy - p.vy, b.vz);
  if (p.gk && inOwnBox(T, p.x, p.y)) { b.last = p; b.lastTeam = T.idx; keeperTouch(p, rs); return; }
  if (b.z < 15) {
    // first touch: you always get a pass that was meant for you under control; the computer's control depends on its level
    // (running onto a pass doesn't make it harder to control: judge it mostly by how hard it was struck)
    const mine = b.intended === p, lim = isCtl(p) ? 620 + (mine ? 200 : 0) : (mine ? 600 : 430) * T.sk.touch, rq = mine ? Math.max(hyp(b.vx, b.vy), rs * .6) : rs;
    if (rq < lim) gainBall(p); else if (rq < lim + 300) heavyTouch(p); else deflect(p);
  }
  else aerial(p);
  b.last = p; b.lastTeam = T.idx;
}
function gainBall(p) {
  const b = S.ball, T = p.team;
  b.owner = p; b.intended = null; b.vz = 0; b.z = Math.min(b.z, 4); b.vx = lerp(b.vx, p.vx, .7); b.vy = lerp(b.vy, p.vy, .7);
  p.gotBallAt = S.now; p.autoUntil = 0; p.decideT = Math.min(p.decideT, T.sk.decide * .6) + .08; p.drib = null; p.dribSprint = false; p.stepUntil = 0;
  if (p.gk) { p.holding = false; p.holdT = .3; }
  if (S.human === T.idx && !p.gk) { setCtl(T, p); T.passKeys = null; }
  if (p.buffer && S.now - p.buffer.t < .45 && isCtl(p)) { const bf = p.buffer; p.buffer = null; doAction(p, bf); }
}
// a heavy first touch: the ball bounces off the foot and has to be chased down
function heavyTouch(p) {
  const b = S.ball, a = p.face + rnd(-.8, .8), sp = rnd(70, 150);
  b.vx = p.vx * .6 + Math.cos(a) * sp; b.vy = p.vy * .6 + Math.sin(a) * sp; b.vz = rnd(10, 50);
  b.intended = null; p.kickCD = .22; S.stats.heavy++; sfx('thud', .5);
}
function deflect(p) {
  const b = S.ball; let nx = b.x - p.x, ny = b.y - p.y; const d = hyp(nx, ny) || 1; nx /= d; ny /= d;
  let rx = b.vx - p.vx, ry = b.vy - p.vy; const vn = rx * nx + ry * ny; if (vn < 0) { rx -= 1.6 * vn * nx; ry -= 1.6 * vn * ny; }
  b.vx = p.vx + rx * .42 + rnd(-40, 40); b.vy = p.vy + ry * .42 + rnd(-40, 40); b.vz = Math.abs(b.vz) * .3 + rnd(20, 90);
  b.intended = null; p.kickCD = .2; sfx('thud', .6);
}
function aerial(p) {
  const b = S.ball, T = p.team, ctl = isCtl(p);
  if (p.jz === 0 && b.z > 38) p.jvz = 210 * JUMP;
  let act = 'cushion';
  if (ctl) { if (S.now - p.headerAt < .5) act = p.headerKind; }
  else {
    const dG = hyp(oppGoalX(T) - p.x, CY - p.y);
    if (dG < 560 && Math.abs(p.y - CY) < BOX_W / 2 - 150) act = 'shot';
    else if (toA(T, p.x) < PW * .4) act = 'clear';
    else if (Math.random() < .4) act = 'pass';
  }
  p.kickCD = .22; b.intended = null;
  if (act === 'shot') {
    let gy = CY + rnd(-1, 1) * (GW / 2 - 14);
    if (ctl) { const iy = inputVec().y; if (iy) gy = CY + Math.sign(iy) * (GW / 2 - 14); }
    const gx = oppGoalX(T), dx = gx - b.x, dy = gy - b.y, d = hyp(dx, dy) || 1, sp = rnd(520, 680), t = d / sp;
    b.vx = dx / d * sp; b.vy = dy / d * sp; b.vz = clamp((18 - b.z + .5 * GRAV * t * t) / t, -320, 260);
    S.stats.shots++; sfx('head');
  } else if (act === 'clear') {
    b.vx = T.dir * rnd(360, 520); b.vy = (b.y < CY ? -1 : 1) * rnd(40, 200); b.vz = rnd(200, 300); sfx('head');
  } else if (act === 'pass') {
    const bp = bestPass(p, 560);
    if (bp) { const dx = bp.r.x - b.x, dy = bp.r.y - b.y, d = hyp(dx, dy) || 1, sp = clamp(170 + d, 260, 560); b.vx = dx / d * sp; b.vy = dy / d * sp; b.vz = 60; b.intended = bp.r; b.intendedUntil = S.now + 1.4; if (ctl) setCtl(T, bp.r); sfx('head'); }
    else act = 'cushion';
  }
  if (act === 'cushion') { b.vx = p.vx * .9 + (b.vx - p.vx) * .12; b.vy = p.vy * .9 + (b.vy - p.vy) * .12; b.vz = Math.min(60, Math.abs(b.vz) * .15); p.kickCD = .12; sfx('thud', .5); }
  if (act !== 'cushion') {
    p.hdDir = hyp(b.vx, b.vy) > 30 ? Math.atan2(b.vy, b.vx) : p.face;
    if (b.z < 26) { p.kT = 0; p.kDir = p.hdDir; p.kPow = .35; p.kLoft = false; p.kKind = 'kick'; } else p.hdT = 0;
  }
}
function keeperTouch(k, rs) {
  const b = S.ball, cs = k.team.sk.catch;
  let pc = rs < cs * .7 ? .97 : rs < cs ? .8 : rs < cs * 1.3 ? .35 : .08;
  if (k.state === 'dive') pc *= .75;
  b.intended = null;
  if (rs > 300) S.stats.saves++;
  // the hands go to the ball (high, chest-high or down low) and then gather it in; a parry pushes it away with the nearer hand
  const ch = clamp((b.z - 6) / 50, 0, 1), sy = (b.x - k.x) * -Math.sin(k.yaw) + (b.y - k.y) * Math.cos(k.yaw);
  if (Math.random() < pc) { b.owner = k; k.holding = true; k.holdT = S.demo ? .7 : rnd(.9, 1.5); b.vx = b.vy = b.vz = 0; k.gotBallAt = S.now; k.cT = 0; k.cH = ch; sfx('catch'); }
  else {
    k.pT = 0; k.pH = ch; k.pSide = sy >= 0 ? 1 : -1;
    const side = b.y >= k.y ? 1 : -1, dx = (k.x > CX ? -1 : 1) * rnd(-.3, 1), dy = side * rnd(.6, 1.6), dl = hyp(dx, dy), sp = Math.max(170, rs * rnd(.25, .45));
    b.vx = dx / dl * sp; b.vy = dy / dl * sp; b.vz = rnd(90, 230); k.kickCD = .45; sfx('parry');
  }
}
function contest(dt) {
  const b = S.ball, o = b.owner; if (o.holding || S.phase !== 'play') return;
  for (const p of S.players) {
    if (p.team === o.team || p.state !== 'run' || p.kickCD > 0) continue;
    const me = isCtl(p);
    if (hyp(b.x - p.x, b.y - p.y) < PR + BR + (me ? 3.5 : 1)) {
      if (Math.random() < (me ? 2 : p.team.sk.nick) * (1 + 2 * exposed(o)) * dt) {
        S.stats.tackles++;
        if (me && Math.random() < .4) { gainBall(p); o.stagger = .3; o.kickCD = .3; sfx('tackle'); } else pokeAway(p, o);
        return;
      }
    } else if (me) {
      // shoulder to shoulder or from behind: pushing into them knocks it loose now and then
      const dx = o.x - p.x, dy = o.y - p.y, d = hyp(dx, dy) || 1, closing = ((p.vx - o.vx) * dx + (p.vy - o.vy) * dy) / d;
      if (d < PR * 2 + 5 && closing > 40 && Math.random() < .9 * dt) { S.stats.tackles++; pokeAway(p, o); return; }
    }
  }
}

// ---------- rules ----------
function frameCollide() {
  const b = S.ball; let hitF = false;
  for (const gx of [0, PW]) {
    if (b.z < GH + 1) for (const py of [CY - GW / 2, CY + GW / 2]) {
      const dx = b.x - gx, dy = b.y - py, d = hyp(dx, dy);
      if (d < BR + 3 && d > .01) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vy -= 1.75 * vn * ny; b.x = gx + nx * (BR + 3.1); b.y = py + ny * (BR + 3.1); hitF = true; } }
    }
    const was = gx === 0 ? b.px >= 0 : b.px <= PW, now = gx === 0 ? b.x < 0 : b.x > PW;
    if (was && now && Math.abs(b.y - CY) < GW / 2 && Math.abs(b.z - GH) < BR + 2.5) { b.x = gx === 0 ? 1 : PW - 1; b.vx *= -.5; b.vz = b.z >= GH ? Math.abs(b.vz) * .5 + 60 : -Math.abs(b.vz) * .5; hitF = true; }
  }
  if (hitF) { b.owner = null; b.intended = null; sfx('post'); cam.shake = Math.max(cam.shake, 5); }
}
function rulesCheck() {
  const b = S.ball;
  if (!b.owner) frameCollide();
  if (b.inNet) return;
  if (b.fromSet && (S.now - b.fromSet > 1.5 || (b.y > 4 && b.y < PH - 4 && b.x > 4 && b.x < PW - 4))) b.fromSet = 0;
  const gx = b.x < -BR * .5 ? 0 : b.x > PW + BR * .5 ? PW : -1;
  if (gx >= 0) {
    if (Math.abs(b.y - CY) < GW / 2 - 1 && b.z < GH - BR * .5) { goalScored(S.teams.find(T => oppGoalX(T) === gx)); return; }
    if (!b.fromSet && (gx === 0 ? b.x < -BR : b.x > PW + BR)) {
      const def = S.teams.find(T => ownGoalX(T) === gx);
      if (b.lastTeam === def.idx) startRestart('corner', 1 - def.idx, gx, b.y < CY ? 0 : PH); else startRestart('goalkick', def.idx, 0, 0);
      return;
    }
  }
  if (!b.fromSet && (b.y < -BR || b.y > PH + BR)) startRestart('throw', b.lastTeam === 0 ? 1 : 0, clamp(b.x, 25, PW - 25), b.y < 0 ? 0 : PH);
}
function startRestart(kind, ti, x, y) {
  const T = S.teams[ti], b = S.ball;
  for (const p of S.players) { p.charge = null; p.buffer = null; p.autoUntil = 0; }
  for (const Q of S.teams) { Q.swAim = false; Q.swPick = null; }
  b.vx = b.vy = b.vz = 0; b.inNet = false; b.intended = null; b.z = 0;
  if (kind === 'goalkick') {
    const k = T.players[0], gx = ownGoalX(T);
    placePlayer(k, gx + T.dir * SIX_D * .7, CY, T.dir === 1 ? 0 : Math.PI);
    b.owner = k; k.holding = true; k.hw = 1; k.holdT = S.demo ? .8 : 1.5; b.x = k.x; b.y = k.y; b.last = k; b.lastTeam = ti;
    for (const p of S.players) if (p.team !== T && inOwnBox(T, p.x, p.y)) p.x = fromA(T, BOX_D + 25);
    S.restart = null; S.phase = 'play'; S.stats.goalkicks++;
    if (!S.demo) toast('Goal kick');
    return;
  }
  let tk = null, bd = 1e9;
  for (const p of T.players) { if (p.gk) continue; const d = hyp(p.x - x, p.y - y); if (d < bd) { bd = d; tk = p; } }
  let px, py, face;
  if (kind === 'throw') {
    px = x; py = y === 0 ? -7 : PH + 7;
    face = (y === 0 ? 1 : -1) * Math.PI / 2 + (y === 0 ? -1 : 1) * T.dir * .35;
    b.x = px; b.y = py; S.stats.throws++;
  } else {
    const bx0 = x === 0 ? 4 : PW - 4, by0 = y === 0 ? 4 : PH - 4;
    face = Math.atan2(CY - by0, (x === 0 ? 240 : PW - 240) - bx0);
    px = bx0 - Math.cos(face) * (PR + 5); py = by0 - Math.sin(face) * (PR + 5);
    b.x = bx0; b.y = by0; S.stats.corners++;
  }
  placePlayer(tk, px, py, face);
  tk.holding = kind === 'throw'; tk.hw = tk.holding ? 1 : 0;
  b.owner = tk; b.last = tk; b.lastTeam = ti; b.fromSet = S.now;
  // corners wait a few seconds so both teams can get into the box (the pitch is big now)
  S.restart = { kind, team: ti, taker: tk, px, py, t: 0, aim: face, delay: kind === 'corner' ? (S.demo ? 2.6 : rnd(3.4, 4.2)) : S.demo ? .5 : rnd(.9, 1.4) };
  S.phase = 'restart';
  if (S.human === ti) setCtl(T, tk);
  if (!S.demo) { toast(kind === 'throw' ? 'Throw-in' : 'Corner'); sfx('whistle', .5); }
}
function goalScored(T) {
  const b = S.ball, sc = b.last, own = !!sc && sc.team !== T;
  b.inNet = true; b.owner = null; b.intended = null; T.score++; S.stats.goals++;
  S.goals.push({ t: T.idx, num: sc ? sc.num : 0, min: Math.max(1, Math.min(90, Math.ceil(S.clock / S.matchLen * 90))), own });
  S.phase = 'goal'; S.phaseT = S.demo ? 2.2 : 3.6;
  S.celebrate = { T, scorer: own ? null : sc };
  for (const p of S.players) { p.charge = null; p.buffer = null; p.autoUntil = 0; if (p.state === 'tackle') p.state = 'run'; }
  if (sc && !own) sc.celeb = { type: ['run', 'slide', 'spin'][Math.floor(Math.random() * 3)], t: 0, tx: oppGoalX(T) - T.dir * 70, ty: sc.y < CY ? 40 : PH - 40, done: false };
  cam.shake = 9;
  if (!S.demo) { banner(own ? 'OWN GOAL!' : 'GOAL!', scoreLine()); sfx('goal'); confetti(T); }
  updateHud();
}
const scoreLine = () => `${S.teams[0].d.c} ${S.teams[0].score} – ${S.teams[1].score} ${S.teams[1].d.c}`;
function endHalf() {
  for (const p of S.players) { p.charge = null; p.buffer = null; }
  if (S.half === 1) { S.phase = 'half'; S.phaseT = S.demo ? 1 : 2.8; if (!S.demo) { banner('HALF TIME', scoreLine()); sfx('whistle', 1.6); } }
  else fullTime();
}
function secondHalf() { S.half = 2; for (const T of S.teams) T.dir *= -1; setupKickoff(1 - S.firstKick); }
function fullTime() {
  if (S.demo) { startDemo(); return; }
  whistleEnd();
  const [A, B] = S.teams;
  S.phase = 'ft'; S.phaseT = 2.4;
  if (S.mode === 'cup' && A.score === B.score) { S.ftPens = true; banner('PENALTIES!', scoreLine()); }
  else banner('FULL TIME', scoreLine());
}
function shotInFlight() { const b = S.ball; if (b.owner) return false; const sp = hyp(b.vx, b.vy); return sp > 350 && ((b.vx < 0 && b.x < 800) || (b.vx > 0 && b.x > PW - 800)); }

// ---------- the players: one solid human figure, posed from a few joint angles ----------
// No springs and no wobble. Each player is a fixed skeleton. The sim only works out a handful of
// angles (stride, lean, kick, tackle...) and rigOf() turns them into joint positions in the pitch's 3D space.
const FIG = { hipW: 3.4, shW: 6.2, thigh: 12.4, shin: 11.4, uarm: 8.6, farm: 7.8, torso: 15.4, neck: 2, headR: 5, foot: 6.2 };
const PK = ['pit', 'rol', 'minZ', 'thR', 'knR', 'abR', 'thL', 'knL', 'abL', 'aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL', 'hPit'];
// pit: lean forward / back   rol: roll to the side   minZ: lowest the hips may go
// th: thigh swing   kn: knee bend   ab: leg out to the side   aT / aA / aK: arm swing / out to the side / elbow bend   hPit: head nod
const mk = o => Object.assign({ pit: 0, rol: 0, minZ: 0, thR: 0, knR: .1, abR: .08, thL: 0, knL: .1, abL: .08, aTR: 0, aAR: .14, aKR: .12, aTL: 0, aAL: .14, aKL: .12, hPit: 0 }, o);
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function blend(P, Q, w) { if (w > 0) { w = Math.min(1, w); for (const k of PK) P[k] += (Q[k] - P[k]) * w; } }
const vA = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vN = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vD = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const POSE = {
  tackle: mk({ pit: .5, thR: 1.35, knR: .12, abR: .05, thL: -.55, knL: 1.4, abL: .12, aTR: -.5, aAR: .8, aKR: .3, aTL: .7, aAL: .9, aKL: .4, hPit: -.4 }),
  slide: mk({ pit: -1.2, minZ: 5.4, thR: 0, knR: .12, abR: .05, thL: .55, knL: 1.5, abL: .15, aTR: .5, aAR: 1.1, aKR: .3, aTL: .5, aAL: 1.1, aKL: .3, hPit: 1 }),
  down: mk({ pit: 1.45, minZ: 4.4, thR: .15, knR: .8, abR: .12, thL: -.1, knL: .2, abL: .2, aTR: 2.9, aAR: .9, aKR: .2, aTL: 2.9, aAL: .9, aKL: .2, hPit: -.5 }),
  up: mk({ pit: -1.45, minZ: 4.4, thR: .1, knR: .9, abR: .15, thL: -.05, knL: .2, abL: .2, aTR: .4, aAR: 1.2, aKR: .3, aTL: .4, aAL: 1.2, aKL: .3, hPit: .6 }),
  dive: mk({ pit: .12, minZ: 8, thR: -.25, knR: .5, abR: .1, thL: -.45, knL: .9, abL: .1, aTR: 2.9, aAR: .1, aKR: .1, aTL: 2.9, aAL: .1, aKL: .1 }),
  ready: mk({ pit: .26, thR: .38, knR: .85, abR: .2, thL: .38, knL: .85, abL: .2, aTR: 1, aAR: .85, aKR: .7, aTL: 1, aAL: .85, aKL: .7, hPit: -.2 }),
  holdG: mk({ pit: .1, aTR: 1.05, aAR: -.05, aKR: 1.45, aTL: 1.05, aAL: -.05, aKL: 1.45 }),
  holdT: mk({ pit: -.14, aTR: 2.75, aAR: 0, aKR: 1, aTL: 2.75, aAL: 0, aKL: 1, hPit: -.3 }),
  cheer: mk({ pit: -.05, aTR: 2.95, aAR: .5, aKR: .2, aTL: 2.95, aAL: .5, aKL: .2, hPit: -.3 }),
  sad: mk({ pit: .24, hPit: .6, aTR: .12, aAR: .1, aKR: .08, aTL: .12, aAL: .1, aKL: .08 }),
  stag: mk({ pit: -.16, hPit: .25, aTR: .3, aAR: .55, aTL: .3, aAL: .55 }),
  air: mk({ thR: .55, knR: 1, thL: .1, knL: .85, aTR: 1.2, aAR: .8, aKR: .4, aTL: 1.2, aAL: .8, aKL: .4 }),
  // a lunge: one leg stretched out to the ball, the other bent behind, arms out for balance
  reach: mk({ pit: .32, thR: .85, knR: .1, abR: .22, thL: -.4, knL: 1.25, abL: .12, aTR: -.4, aAR: .75, aKR: .3, aTL: .6, aAL: .9, aKL: .4, hPit: .3 })
};
function diveQ(p) {
  const h = p.diveH, side = p.diveDir * (Math.cos(p.face) >= 0 ? 1 : -1);
  return mk({ pit: lerp(.16, -.06, h), rol: side * lerp(1.45, 1.02, h), minZ: lerp(3.2, 7, h),
    thR: lerp(-.12, .75, h), knR: lerp(.28, 1.35, h), abR: lerp(.08, .16, h), thL: lerp(-.32, -.22, h), knL: lerp(.5, .35, h), abL: .2,
    aTR: lerp(2.98, 3.08, h), aAR: lerp(.12, .22, h), aKR: .06, aTL: lerp(2.95, 2.6, h), aAL: lerp(.14, .38, h), aKL: .1, hPit: lerp(.1, -.2, h) });
}
const layerFor = (p, kind) => kind === 'slide' ? POSE.slide : kind === 'dive' ? diveQ(p) : p.fallUp ? POSE.up : POSE.down;
function setSt(p, st, dur) { p.state = st; p.stT = dur; p.stN = dur || 1; }

// walking and running: legs swing against the arms, knees bend as each leg comes through
function locoPose(p) {
  const m = p.mv, mm = Math.min(1, m), g = ease(m / .14), A = (.1 + .78 * mm + .26 * Math.max(0, m - 1)) * g, k0 = .1 + .3 * mm, k1 = (.3 + 1.2 * mm) * g;
  const P = mk({ pit: .03 + .2 * Math.min(1.2, m) * g });
  for (const [K, off] of [['R', 0], ['L', Math.PI]]) {
    const ph = p.ph + off, u = ((ph + Math.PI) % TAU + TAU) % TAU - Math.PI;
    P['th' + K] = A * Math.sin(ph);
    P['kn' + K] = k0 + k1 * Math.exp(-(((u + .35) / .9) ** 2));
    P['aT' + K] = -.95 * A * Math.sin(ph) + .1 * m * g;
    P['aK' + K] = .2 + .9 * mm * g;
    P['aA' + K] = .12 + .1 * mm;
  }
  P.hPit = -P.pit * .85;
  return P;
}
function kickLayer(p, P) {
  const t = p.kT; if (t > .38) return 0;
  const w = ease(t / .025) * (1 - ease((t - .16) / .22));
  if (p.kKind === 'roll') {   // follow-through of an underarm roll: low, the arm swinging through after the ball
    const u = ease(t / .12);
    blend(P, mk({ pit: lerp(.6, .3, u), thR: -.25, knR: .55, thL: .75, knL: 1.1, abL: .12, aTR: lerp(.1, 1.25, u), aAR: .12, aKR: .1, aTL: .7, aAL: .6, aKL: .4, hPit: .3 }), w);
    return w;
  }
  if (p.kKind === 'gthrow') {   // follow-through of an overarm throw
    const u = ease(t / .1);
    blend(P, mk({ pit: lerp(-.1, .38, u), thR: -.3, knR: .4, thL: .5, knL: .6, aTR: lerp(2.9, .85, u), aAR: .25, aKR: .1, aTL: 1.1, aAL: .6, aKL: .3, hPit: .1 }), w);
    return w;
  }
  if (p.kKind === 'throw') {
    const u = ease(t / .16);
    blend(P, mk({ pit: lerp(-.2, .4, u), aTR: lerp(2.9, 1.2, u), aTL: lerp(2.9, 1.2, u), aAR: .08, aAL: .08, aKR: lerp(1, .15, u), aKL: lerp(1, .15, u), hPit: lerp(-.3, .2, u) }), w);
    return w;
  }
  const pw = p.kPow, u = ease(t / .08), fo = ease((t - .08) / .22);
  blend(P, mk({ pit: -.08 - .18 * pw - (p.kLoft ? .12 : 0), thR: lerp(.8, 1.05 + .45 * pw, u) - fo * .4, knR: lerp(.75, .1, u) + fo * .5, abR: .04, thL: -.2, knL: .5, abL: .1,
    aTL: .95, aAL: .5, aKL: .5, aTR: -.7, aAR: .5, aKR: .5, hPit: .12 }), w);
  return w;
}
// the keeper's set position: knees bent, weight forward, hands up in front at waist height. The stride carries on
// underneath (half size), so moving across the goal becomes a shuffle rather than a glide.
function readyLayer(p, P, w) {
  if (w <= .001) return;
  const Q = Object.assign({}, P); Q.pit = P.pit * .5 + .24; Q.hPit = -.18;
  for (const K of ['R', 'L']) { Q['th' + K] = P['th' + K] * .5 + .3; Q['kn' + K] = P['kn' + K] * .5 + .7; Q['ab' + K] = .22; Q['aT' + K] = .55; Q['aA' + K] = .36; Q['aK' + K] = 1.05; }
  blend(P, Q, w);
}
// a standing catch: hands meet the ball where it is (over the head, at the chest, or scooped up off the grass), then pull it in
function catchLayer(p, P) {
  const t = p.cT; if (t > .5 || !p.holding || p.state !== 'run') return 0;
  const w = ease(t / .03) * (1 - ease((t - .1) / .32)), h = p.cH;
  blend(P, mk({ pit: lerp(.62, -.1, h), hPit: lerp(.45, -.35, h), thR: lerp(.55, .08, h), knR: lerp(1.15, .25, h), thL: lerp(.55, .08, h), knL: lerp(1.15, .25, h), abR: .18, abL: .18,
    aTR: lerp(.5, 2.65, h), aAR: .2, aKR: lerp(.2, .45, h), aTL: lerp(.5, 2.65, h), aAL: .2, aKL: lerp(.2, .45, h) }), w);
  return w;
}
// a parry: the nearer arm punches out at the ball (when standing; in a dive the arms are already stretched out)
function parryLayer(p, P) {
  const t = p.pT; if (t > .38 || p.state === 'dive') return 0;
  const w = ease(t / .04) * (1 - ease((t - .14) / .22)), K = p.pSide > 0 ? 'R' : 'L', Q = Object.assign({}, P);
  Q['aT' + K] = lerp(1.25, 2.75, p.pH); Q['aA' + K] = 1.05; Q['aK' + K] = .05; Q.rol = P.rol + p.pSide * .22; Q.pit = P.pit - .05;
  blend(P, Q, w); return w;
}
// the wind-up before the keeper lets go: an underarm roll, an overarm throw, or dropping it onto the foot for a kick
function distLayer(p, P) {
  const D = p.dist; if (!D) return 0;
  const u = ease(D.t / D.rel), w = ease(D.t / .08);
  let Q;
  if (D.kind === 'roll') Q = mk({ pit: lerp(.2, .62, u), thR: lerp(.1, -.25, u), knR: lerp(.3, .55, u), thL: lerp(.1, .75, u), knL: lerp(.3, 1.15, u), abL: .12,
    aTR: lerp(.4, -1.15, u), aAR: .14, aKR: .12, aTL: lerp(.6, .85, u), aAL: .5, aKL: .4, hPit: .25 });
  else if (D.kind === 'gthrow') Q = mk({ pit: lerp(0, -.2, u), thR: lerp(0, -.25, u), knR: .3, thL: lerp(0, .45, u), knL: .45,
    aTR: lerp(1.3, 3.95, u), aAR: .32, aKR: lerp(.8, 1.25, u), aTL: lerp(1.2, 1.55, u), aAL: .5, aKL: .4, hPit: -.22 });
  else Q = mk({ pit: .04, thR: lerp(0, -.4, u), knR: lerp(.2, .65, u), thL: .12, knL: .3,
    aTR: lerp(1.05, 1.3, u), aAR: -.05, aKR: lerp(1.45, .45, u), aTL: lerp(1.05, 1.3, u), aAL: -.05, aKL: lerp(1.45, .45, u) });
  blend(P, Q, w); return w;
}
function reachLayer(p, P) {
  const t = p.rT; if (t > .45) return 0;
  const w = ease(t / .07) * (1 - ease((t - .22) / .2));
  blend(P, POSE.reach, w);
  return w;
}
function headLayer(p, P) {
  const t = p.hdT; if (t > .42) return 0;
  const w = ease(t / .04) * (1 - ease((t - .2) / .22)), u = ease(t / .14);
  blend(P, mk({ pit: lerp(-.4, .5, u), hPit: lerp(-.3, .5, u), thR: .9, knR: 1.1, thL: -.3, knL: .8, aTR: .5, aAR: 1, aKR: .4, aTL: .5, aAL: 1, aKL: .4 }), w);
  return w;
}
function poseOf(p) {
  const P = locoPose(p), st = p.state, prog = p.stN > 0 ? 1 - p.stT / p.stN : 1;
  let act = 0;
  readyLayer(p, P, p.gw);
  blend(P, p.gk ? POSE.holdG : POSE.holdT, p.hw);
  let act0 = p.gk ? catchLayer(p, P) : 0;
  if (p.aw > .01) { const sh = Math.sin(S.now * 14) * .1, Q = Object.assign({}, POSE.cheer); Q.aTR += sh; Q.aTL -= sh; blend(P, Q, p.aw); }
  blend(P, POSE.sad, p.sw);
  blend(P, POSE.stag, p.tw);
  blend(P, POSE.air, p.jw);
  if (st === 'tackle') { const w = ease(prog / .3) * (1 - ease((prog - .7) / .3)); blend(P, POSE.tackle, w); act = w; }
  else if (st === 'slide') { const w = ease(prog / .15); blend(P, POSE.slide, w); act = w; }
  else if (st === 'fallen') { const w = ease(prog / .13); blend(P, p.fallUp ? POSE.up : POSE.down, w); act = w; }
  else if (st === 'dive') {
    const w = ease(prog / .16); blend(P, diveQ(p), w); act = w;
    // caught it in mid-air: gather it into the chest
    if (p.holding) { const Q = Object.assign({}, P); for (const k of ['aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL']) Q[k] = POSE.holdG[k]; blend(P, Q, p.hw * ease(p.cT / .25)); }
  }
  else if (st === 'getup') { const w = 1 - ease(prog); blend(P, layerFor(p, p.gKind), w); act = w; }
  act = Math.max(act, act0, p.gk ? distLayer(p, P) : 0, p.gk ? parryLayer(p, P) : 0, kickLayer(p, P), headLayer(p, P), reachLayer(p, P));
  const k = Math.min(1, act);
  let dF = lerp(p.dF, 1, k), dR = lerp(p.dR, 0, k); const l = Math.hypot(dF, dR) || 1;
  return { P, dF: dF / l, dR: dR / l };
}
// joint positions in pitch space (x, y along the ground, z up). The pelvis is lifted so the boots always sit on the grass.
function rigOf(p, P, dF, dR) {
  const yaw = p.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw), cb = Math.cos(P.pit), sb = Math.sin(P.pit), cr = Math.cos(P.rol), sr = Math.sin(P.rol);
  const f2 = [cy * cb, sy * cb, -sb], u1 = [cy * sb, sy * sb, cb], r0 = [-sy, cy, 0];
  const r2 = [r0[0] * cr - u1[0] * sr, r0[1] * cr - u1[1] * sr, -u1[2] * sr], u2 = [u1[0] * cr + r0[0] * sr, u1[1] * cr + r0[1] * sr, u1[2] * cr];
  const sw = [f2[0] * dF + r2[0] * dR, f2[1] * dF + r2[1] * dR, f2[2] * dF + r2[2] * dR];
  const dir = (th, ab, s) => { const c = Math.cos(th), n = Math.sin(th), a = Math.sin(ab) * s; return vN([-u2[0] * c + sw[0] * n + r2[0] * a, -u2[1] * c + sw[1] * n + r2[1] * a, -u2[2] * c + sw[2] * n + r2[2] * a]); };
  const o = [p.x, p.y, 0], legs = [], arms = [];
  for (const s of [1, -1]) {
    const K = s > 0 ? 'R' : 'L', th = P['th' + K], ab = P['ab' + K], ts = th - P['kn' + K];
    const hip = vA(o, r2, s * FIG.hipW), knee = vA(hip, dir(th, ab, s), FIG.thigh), shin = dir(ts, ab * .5, s), ank = vA(knee, shin, FIG.shin);
    const pf = clamp((ts - .3) / 1, 0, .85), cs = Math.cos(ts) * (1 - pf), sn = Math.sin(ts) * (1 - pf);
    const ft = vN([f2[0] * cs + u2[0] * sn + shin[0] * pf, f2[1] * cs + u2[1] * sn + shin[1] * pf, f2[2] * cs + u2[2] * sn + shin[2] * pf]);
    legs.push({ hip, knee, ank, heel: vA(ank, ft, -1.2), toe: vA(ank, ft, FIG.foot) });
  }
  const sh0 = vA(o, u2, FIG.torso - 1);
  for (const s of [1, -1]) {
    const K = s > 0 ? 'R' : 'L', th = P['aT' + K], ab = P['aA' + K], kf = P['aK' + K];
    const sh = vA(sh0, r2, s * FIG.shW), el = vA(sh, dir(th, ab, s), FIG.uarm), hand = vA(el, dir(th + kf, ab * .6, s), FIG.farm);
    arms.push({ sh, el, hand });
  }
  const hp = P.hPit, chp = Math.cos(hp), shp = Math.sin(hp), neck = vA(o, u2, FIG.torso + .2);
  const uh = vN([u2[0] * chp + f2[0] * shp, u2[1] * chp + f2[1] * shp, u2[2] * chp + f2[2] * shp]);
  const fh0 = [f2[0] * chp - u2[0] * shp, f2[1] * chp - u2[1] * shp, f2[2] * chp - u2[2] * shp], cl = Math.cos(p.look), sl = Math.sin(p.look);
  const fh = vN([fh0[0] * cl + r2[0] * sl, fh0[1] * cl + r2[1] * sl, fh0[2] * cl + r2[2] * sl]), rh = vN([r2[0] * cl - fh0[0] * sl, r2[1] * cl - fh0[1] * sl, r2[2] * cl - fh0[2] * sl]);
  const hc = vA(neck, uh, FIG.neck + FIG.headR);
  // keep every part above the grass
  let lift = Math.max(0, P.minZ);
  for (const L of legs) lift = Math.max(lift, 2.1 - L.heel[2], 2.1 - L.toe[2], 2.3 - L.knee[2]);
  for (const A of arms) lift = Math.max(lift, 1.9 - A.hand[2], 1.7 - A.el[2], 2.6 - A.sh[2]);
  lift = Math.max(lift, FIG.headR * .85 - hc[2], 3.2 - o[2]);
  lift += p.jz;
  const all = [o, neck, hc]; for (const L of legs) all.push(L.hip, L.knee, L.ank, L.heel, L.toe); for (const A of arms) all.push(A.sh, A.el, A.hand);
  for (const v of all) v[2] += lift;
  // torso and shorts as boxes (their outline on screen is worked out when drawing)
  const box = (h0, h1, w0, w1, d0, d1) => { const q = []; for (const [h, w, d] of [[h0, w0, d0], [h1, w1, d1]]) for (const a of [-1, 1]) for (const b of [-1, 1]) q.push(vA(vA(vA(o, u2, h), r2, a * w), f2, b * d)); return q; };
  const hm = [(arms[0].hand[0] + arms[1].hand[0]) / 2, (arms[0].hand[1] + arms[1].hand[1]) / 2, (arms[0].hand[2] + arms[1].hand[2]) / 2];
  const A0 = arms[0], fa = vN([A0.hand[0] - A0.el[0], A0.hand[1] - A0.el[1], A0.hand[2] - A0.el[2]]);
  const ball = p.gk ? (p.bH ? vA(A0.hand, fa, BR * .85) : vA(vA(hm, f2, 1.8), u2, 1)) : vA(hm, u2, BR + .8);
  // where the shadow falls: a disc when upright, a long smear when lying or sliding
  const bx = (legs[0].ank[0] + legs[1].ank[0]) / 2, by = (legs[0].ank[1] + legs[1].ank[1]) / 2, L = Math.hypot(hc[0] - bx, hc[1] - by);
  const shadow = L > 9 ? { x: (hc[0] + bx) / 2, y: (hc[1] + by) / 2, rx: L / 2 + 6, ry: 6.5, rot: Math.atan2(hc[1] - by, hc[0] - bx) } : { x: p.x, y: p.y, rx: 10.5, ry: 10.5, rot: 0 };
  return { o, u2, r2, legs, arms, neck, hc, fh, rh, uh, f2, chest: vA(o, u2, 9), shirt: box(3.8, FIG.torso - .6, 5.2, 6.6, 3.7, 4.1), shorts: box(-1.2, 5, 5.4, 5.4, 3.8, 3.8), ball, shadow, lift };
}
function bodies(dt) { for (const p of S.players) body(p, dt); }
// the sim side: runs every tick, keeps the smooth bits (stride, head turn, arm raises) moving
function body(p, dt) {
  const sp = hyp(p.vx, p.vy), st = p.state, b = S.ball, run = st === 'run';
  p.kT += dt; p.hdT += dt; p.rT += dt; p.cT += dt; p.pT += dt;
  p.mv += ((run ? sp / RUN : 0) - p.mv) * Math.min(1, 12 * dt);
  if (run && sp > 8) p.ph = (p.ph + sp / (26 + .46 * sp) * TAU * dt) % TAU;
  let yaw = p.face;
  if (st === 'fallen') yaw = p.lyYaw;
  else if (st === 'getup' && p.gKind === 'fallen') yaw = p.lyYaw + angDiff(p.lyYaw, p.face) * ease((1 - p.stT / p.stN) * 1.3);
  else {
    const wk = p.kT < .4 ? ease(p.kT / .05) * (1 - ease((p.kT - .2) / .16)) : 0, wh = p.hdT < .44 ? ease(p.hdT / .05) * (1 - ease((p.hdT - .22) / .18)) : 0;
    const wr = p.rT < .45 ? ease(p.rT / .06) * (1 - ease((p.rT - .22) / .2)) : 0;
    if (wk > 0) yaw += angDiff(yaw, p.kDir) * wk;
    if (wr > 0) yaw += angDiff(yaw, p.rDir) * wr;
    if (wh > 0) yaw += angDiff(yaw, p.hdDir) * wh;
  }
  p.yaw = yaw;
  if (sp > 25) { const a = Math.atan2(p.vy, p.vx) - yaw, k = Math.min(1, 10 * dt); p.dF += (Math.cos(a) - p.dF) * k; p.dR += (Math.sin(a) - p.dR) * k; const l = hyp(p.dF, p.dR) || 1; p.dF /= l; p.dR /= l; }
  p.look += ((run ? clamp(angDiff(yaw, Math.atan2(b.y - p.y, b.x - p.x)), -1, 1) : 0) - p.look) * Math.min(1, 9 * dt);
  const k10 = Math.min(1, 10 * dt);
  p.gw += ((p.gk && run && !p.holding && !p.dist && (hyp(b.x - p.x, b.y - p.y) < 420 || p.shotSeen >= 0 || S.phase === 'pens') ? 1 : 0) - p.gw) * Math.min(1, (p.shotSeen >= 0 ? 16 : 10) * dt);
  p.hw += ((p.holding ? 1 : 0) - p.hw) * Math.min(1, 14 * dt);
  p.aw += ((p.armsUp && run ? 1 : 0) - p.aw) * k10;
  p.sw += ((p.sad && run ? 1 : 0) - p.sw) * k10;
  p.tw += ((p.stagger > 0 && run ? 1 : 0) - p.tw) * Math.min(1, 16 * dt);
  p.jw += ((p.jz > 1.5 ? 1 : 0) - p.jw) * Math.min(1, 20 * dt);
  p.blink -= dt; if (p.blink < -.13) p.blink = rnd(2, 6);
  const q = poseOf(p); p.rig = rigOf(p, q.P, q.dF, q.dR);
}

function confetti(T) { const cols = [T.kit.shirt, T.kit.trim, PAL.ochreGold, PAL.paperCream], cx = S.ball.x; for (let i = 0; i < 150; i++) PARTS.push({ kind: 'conf', x: cx + rnd(-420, 420), y: CY + rnd(-480, 480), z: rnd(140, 340), vx: rnd(-40, 40), vy: rnd(-40, 40), vz: rnd(-20, 50), life: rnd(2.5, 4), c: cols[i % 4], s: rnd(3, 5), r: rnd(0, 6) }); }
function spawnGrass(x, y) { for (let i = 0; i < 8; i++) PARTS.push({ kind: 'bit', x, y, z: 2, vx: rnd(-70, 70), vy: rnd(-70, 70), vz: rnd(60, 160), life: .6, c: i % 2 ? PAL.turfShadow : PAL.turfStripe, s: 2 }); }
function spawnPuff(x, y) { for (let i = 0; i < 6; i++) PARTS.push({ kind: 'puff', x: x + rnd(-8, 8), y: y + rnd(-8, 8), z: 4, vx: rnd(-30, 30), vy: rnd(-30, 30), vz: rnd(10, 40), life: .6, s: 4 }); }
function partsTick(dt) {
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const q = PARTS[i]; q.life -= dt; if (q.life <= 0) { PARTS.splice(i, 1); continue; }
    if (q.kind === 'conf') { q.vz = Math.max(q.vz - 110 * dt, -55); q.vx += Math.sin(S.now * 3 + q.r) * 25 * dt; } else if (q.kind === 'bit') q.vz -= GRAV * .6 * dt; else q.vz *= .95;
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.z < 0) { q.z = 0; q.vz = 0; q.vx *= .5; q.vy *= .5; }
  }
}

// ---------- penalties ----------
function startPens(a, b, fromMatch) {
  if (!fromMatch) {
    const clash = colorDist(TEAMS[a].h[0], TEAMS[b].h[0]) < 140;
    S.teams = [makeTeam(a, 0, 1, false, 'team', true), makeTeam(b, 1, -1, clash, S.diff, false)];
    S.players = S.teams[0].players.concat(S.teams[1].players); fixKeeperKits();
    S.ball = newBall(); S.human = 0; S.demo = false; S.mode = 'pens'; S.goals = []; S.clock = 0; S.half = 1; S.stats = newStats(); S.recorded = false; PARTS.length = 0;
  }
  S.phase = 'pens'; S.restart = null; S.celebrate = null;
  S.pens = { kicks: [[], []], first: Math.random() < .5 ? 0 : 1, n: 0, fromMatch, winner: -1 };
  banner('PENALTIES!');
  pensSetup();
  $('pdots').classList.remove('hidden'); updatePensHud(); updateHud();
}
function pensSetup() {
  const P = S.pens, ti = P.n % 2 === 0 ? P.first : 1 - P.first, T = S.teams[ti], O = S.teams[1 - ti];
  const sh = T.players[[9, 10, 6, 7, 5, 8, 2, 3, 1, 4, 0][Math.floor(P.n / 2) % 11]], kp = O.players[0], cnt = [0, 0];
  for (const p of S.players) { if (p === sh || p === kp) continue; const r = p.team.idx, i = cnt[r]++; placePlayer(p, CX + 30 + i * 24, CY + (r ? 60 : -60), 0); }
  placePlayer(sh, PW - SPOT - 48, CY + 16, 0);
  placePlayer(kp, PW - 7, CY, Math.PI);
  Object.assign(S.ball, { x: PW - SPOT, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, inNet: false, intended: null, last: null, fromSet: 0 });
  Object.assign(P, { shootT: ti, shooter: sh, keeper: kp, stage: 'aim', t: 0, aimY: CY, power: 0, charging: false, shot: null, touched: false, kickAt: 0, diveAt: -9, aiDive: null,
    humanShoots: S.human === ti, humanKeeps: S.human === 1 - ti, plan: { aimY: CY + rnd(-1, 1) * (GW / 2 - 4), power: rnd(.5, .9), delay: rnd(.9, 1.5) } });
  setHint();
}
function humanKeeper(P) {
  const kp = P.keeper, iv = inputVec();
  if (kp.state !== 'run') return;
  kp.dvy = iv.y * 160; kp.dvx = 0; kp.faceTo = Math.PI;
  if (hit('shoot') || hit('pass') || hit('chip') || hit('thru')) { if (iv.y) startDive(kp, Math.sign(iv.y), 95, .2, .5); else kp.jvz = 230 * JUMP; P.diveAt = S.now; }
}
function penKick(sh, shot) {
  const b = S.ball, dx = PW - b.x, dy = shot.aimY - b.y, d = hyp(dx, dy), pow = shot.power;
  const ang = Math.atan2(dy, dx) + rnd(-1, 1) * (.01 + pow * .018), sp = 560 + 500 * pow, t = d / sp * 1.02;
  const h = clamp(6 + Math.pow(pow, 2.4) * 70 + rnd(-5, 5), 2, 120);
  kick(sh, Math.cos(ang) * sp, Math.sin(ang) * sp, (h - b.z + .5 * GRAV * t * t) / t, null); sfx('shot');
}
function pensOutcome() {
  const b = S.ball, P = S.pens, kp = P.keeper;
  if (b.owner === kp) return 'save';
  if (!b.owner && !b.inNet && !P.touched && kp.kickCD <= 0) {
    const dv = kp.state === 'dive', cx = kp.x, cy = dv ? kp.y + kp.diveDir * 10 : kp.y;
    if (segDist(cx, cy, b.px, b.py, b.x, b.y) < (dv ? 26 : 21) && b.z < (dv ? 66 : 84) + kp.jz) { P.touched = true; keeperTouch(kp, hyp(b.vx, b.vy, b.vz)); if (b.owner === kp) return 'save'; }
  }
  frameCollide();
  if (b.x > PW + BR * .5) {
    if (Math.abs(b.y - CY) < GW / 2 - 1 && b.z < GH - BR * .5) { b.inNet = true; return 'goal'; }
    if (b.x > PW + BR) return P.touched ? 'save' : 'miss';
  }
  if (P.touched && b.vx < 0 && b.x < PW - SPOT) return 'save';
  if (S.now - P.kickAt > 2.2 || (hyp(b.vx, b.vy) < 25 && b.z < 1 && S.now - P.kickAt > .4)) return P.touched ? 'save' : 'miss';
  return null;
}
function pensWinner(k) {
  const a = k[0], c = k[1], sa = a.filter(Boolean).length, sc = c.filter(Boolean).length;
  if (a.length <= 5 && c.length <= 5) {
    if (sa + (5 - a.length) < sc) return 1;
    if (sc + (5 - c.length) < sa) return 0;
    if (a.length === 5 && c.length === 5 && sa !== sc) return sa > sc ? 0 : 1;
    return -1;
  }
  return a.length === c.length && sa !== sc ? (sa > sc ? 0 : 1) : -1;
}
function pensTick(dt) {
  const P = S.pens, b = S.ball, sh = P.shooter, kp = P.keeper;
  P.t += dt;
  for (const p of S.players) { timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false; }
  if (P.humanKeeps && (P.stage === 'aim' || P.stage === 'runup' || P.stage === 'flight')) humanKeeper(P);
  if (P.stage === 'aim') {
    if (P.humanShoots) {
      if (P.t > .4) {
        P.aimY = clamp(P.aimY + inputVec().y * 170 * dt, CY - GW / 2 - 26, CY + GW / 2 + 26);
        if (!P.charging && (hit('shoot') || hit('pass') || hit('chip'))) { P.charging = true; P.power = 0; }
        if (P.charging) { P.power = Math.min(1, P.power + dt / .95); if (!down('shoot') && !down('pass') && !down('chip')) { P.charging = false; P.shot = { aimY: P.aimY, power: P.power }; P.stage = 'runup'; P.t = 0; } }
      }
    } else if (P.t > P.plan.delay) { P.shot = { aimY: P.plan.aimY, power: P.plan.power }; P.stage = 'runup'; P.t = 0; }
  } else if (P.stage === 'runup') {
    const tx = b.x - 9, ty = b.y + 5;
    moveTo(sh, tx, ty, false);
    if (!P.humanKeeps && !P.aiDive && P.t > .25) { const right = Math.sign(P.shot.aimY - CY) || 1, central = Math.abs(P.shot.aimY - CY) < 18; P.aiDive = { side: Math.random() < kp.team.sk.penGuess ? (central ? 0 : right) : (Math.random() < .5 ? (central ? right : -right) : (central ? -right : 0)), at: 0 }; }
    if (hyp(sh.x - tx, sh.y - ty) < 7 || P.t > 1) {
      if (!P.humanShoots && kp.state === 'dive' && S.now - P.diveAt > .12 && Math.random() < .7) P.shot.aimY = CY - kp.diveDir * (GW / 2 - 14);
      sh.face = Math.atan2(P.shot.aimY - b.y, PW - b.x);
      penKick(sh, P.shot); P.stage = 'flight'; P.t = 0; P.kickAt = S.now;
      if (P.aiDive) P.aiDive.at = S.now + rnd(.04, .1);
    }
  } else if (P.stage === 'flight') {
    if (P.aiDive && P.aiDive.at && S.now >= P.aiDive.at && kp.state === 'run') { const bz = S.ball.z + S.ball.vz * .3 - .5 * GRAV * .09; if (P.aiDive.side) startDive(kp, P.aiDive.side, 90, .25, (bz - 8) / 55); else kp.jvz = 200 * JUMP; P.aiDive = null; }
    const res = pensOutcome();
    if (res) {
      P.stage = 'result'; P.t = 0; P.kicks[P.shootT].push(res === 'goal');
      banner(res === 'goal' ? 'GOAL!' : res === 'save' ? 'SAVED!' : 'MISSED!');
      if (res === 'goal') { sfx('goal'); confetti(S.teams[P.shootT]); sh.armsUp = true; } else { sfx('ooh'); if (res === 'save') kp.armsUp = true; }
      updatePensHud(); updateHud();
    }
  } else if (P.stage === 'result') {
    if (P.t > 1.9) {
      sh.armsUp = false; kp.armsUp = false; P.n++;
      const w = pensWinner(P.kicks);
      if (w >= 0) { P.stage = 'done'; P.t = 0; P.winner = w; banner(`${S.teams[w].d.c} WIN!`, 'on penalties'); } else pensSetup();
    }
  } else if (P.stage === 'done' && P.t > 2.4) { $('pdots').classList.add('hidden'); showResult(); return; }
  physicsPlayers(dt);
  if (kp.state === 'run' && P.stage !== 'flight' && P.stage !== 'result') kp.y = clamp(kp.y, CY - GW * .2, CY + GW * .2);
  kp.x = clamp(kp.x, PW - 34, PW - 2);
  if (P.stage === 'aim') { sh.x = PW - SPOT - 48; sh.y = CY + 16; }
  ballTick(dt);
  bodies(dt);
}
function updatePensHud() {
  const P = S.pens; if (!P) return;
  $('pdots').innerHTML = [0, 1].map(ti => { const ks = P.kicks[ti], n = Math.max(5, ks.length); let s = ''; for (let i = 0; i < n; i++) s += `<i class="${ks[i] === undefined ? '' : ks[i] ? 'g' : 'x'}"></i>`; return `<div class="pr"><b>${esc(S.teams[ti].d.c)}</b>${s}</div>`; }).join('');
}

// ---------- the cup ----------
function startCup(me) {
  const others = shuffle(TEAMS.map((_, i) => i).filter(i => i !== me)).slice(0, 7), all = shuffle([me, ...others]);
  S.cup = { me, rounds: [[[all[0], all[1]], [all[2], all[3]], [all[4], all[5]], [all[6], all[7]]]], results: [], r: 0, out: false, champion: -1 };
  showCup();
}
function cupMyMatch() { const C = S.cup; for (const [a, b] of C.rounds[C.r]) if (a === C.me || b === C.me) return a === C.me ? b : a; return -1; }
function simMatch(a, b) {
  const ra = TEAMS[a].r, rb = TEAMS[b].r, ga = poisson(clamp(1.3 + .32 * (ra - rb), .3, 3)), gb = poisson(clamp(1.3 + .32 * (rb - ra), .3, 3));
  return { w: ga > gb ? a : gb > ga ? b : (Math.random() < .5 + .08 * (ra - rb) ? a : b), ga, gb, pens: ga === gb };
}
function cupAdvance(res) {
  const C = S.cup, prs = C.rounds[C.r];
  C.results[C.r] = res;
  if (prs.length === 1) { C.champion = res[0].w; return; }
  const nx = []; for (let i = 0; i < prs.length; i += 2) nx.push([res[i].w, res[i + 1].w]);
  C.rounds.push(nx); C.r++;
}
function cupRecord(wti, gs, go, pens) {
  const C = S.cup;
  cupAdvance(C.rounds[C.r].map(([a, b]) => (a === C.me || b === C.me) ? { w: wti, ga: a === C.me ? gs : go, gb: a === C.me ? go : gs, pens } : simMatch(a, b)));
  if (wti !== C.me) C.out = true;
  while (C.out && C.champion < 0) cupAdvance(C.rounds[C.r].map(([a, b]) => simMatch(a, b)));
}

// ---------- drawing (3D, three.js) ----------
// Game space: x along the pitch, y across it, z up. In three.js that is (x, z, y): y is up.
const GL = { r: null, scene: null, cam: null, sun: null, flags: [], redraw: [], ring: null, ball: null, parts: null, models: new Map(), lastBall: null };
const CAM3 = { fov: 34, el: 52 * Math.PI / 180, vw: 1150, vh: 740 };
const UPV = new THREE.Vector3(0, 1, 0), ZV = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3();
const BL = new THREE.Vector3(), BU = new THREE.Vector3(), BF = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _col = new THREE.Color();
const DUM = new THREE.Object3D(), _bu = new THREE.Vector3();
const g3 = (a, out) => out.set(a[0], a[2], a[1]);
const MATS = {};
function mat(c, kind) {
  const k = (kind || 's') + c; if (MATS[k]) return MATS[k];
  return (MATS[k] = kind === 'l' ? new THREE.MeshLambertMaterial({ color: c }) : new THREE.MeshStandardMaterial({ color: c, roughness: .82, metalness: 0 }));
}
function texOf(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = GL.r ? Math.min(8, GL.r.capabilities.getMaxAnisotropy()) : 1; return t; }
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  if (GL.r) { GL.r.setPixelRatio(Math.min(DPR, 1.6)); GL.r.setSize(W, H, false); GL.cam.aspect = W / H; GL.cam.updateProjectionMatrix(); }
}
addEventListener('resize', resize);

function build3D() {
  const r = GL.r = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__test });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const sc = GL.scene = new THREE.Scene(); sc.background = new THREE.Color(PAL.inkDark);
  GL.cam = new THREE.PerspectiveCamera(CAM3.fov, W / H, 20, 7000);
  sc.add(new THREE.HemisphereLight(PAL.paperCream, PAL.turfBase, 1.9));
  const sun = GL.sun = new THREE.DirectionalLight(PAL.paperCream, 1.9);
  sun.position.set(CX - 520, 1300, CY - 640); sun.target.position.set(CX, 0, CY); sc.add(sun, sun.target);
  // the shadow map follows the camera round the big pitch; these let it move in whole shadow-map texels so edges don't crawl
  GL.sunOff = new THREE.Vector3(-520, 1300, -640);
  const sf = GL.sunOff.clone().negate().normalize(); GL.sunR = new THREE.Vector3().crossVectors(sf, UPV).normalize(); GL.sunU = new THREE.Vector3().crossVectors(GL.sunR, sf).normalize();
  sun.castShadow = true; const sh = sun.shadow; sh.mapSize.set(2048, 2048);
  Object.assign(sh.camera, { left: -1150, right: 1150, top: 900, bottom: -900, near: 200, far: 3600 }); sh.camera.updateProjectionMatrix();
  sh.bias = -.0004; sh.normalBias = .6; sh.radius = 3;
  buildGround(); buildLines(); buildGoal(0, 1); buildGoal(PW, -1); buildFlags(); buildBoards(); buildStands();
  GL.ball = makeBall(); sc.add(GL.ball);
  buildRing(); buildParts();
  mergeStatic();
}
function redraw3D() { for (const f of GL.redraw) f(); for (const md of GL.models.values()) { md.st.draw(); md.st.t.needsUpdate = true; } }

// ----- the stadium -----
function gplane(x0, y0, x1, y1, m, h) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), m);
  p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, h || 0, (y0 + y1) / 2); p.receiveShadow = true; GL.scene.add(p); return p;
}
function buildGround() {
  gplane(-900, -900, PW + 900, PH + 900, mat(PAL.turfShadow, 'l'), -.4);
  gplane(-120, -100, PW + 120, PH + 100, mat(PAL.turfStripe, 'l'), -.2);
  const sw = PW / 20; for (let i = 0; i < 20; i++) gplane(i * sw, -100, i * sw + sw, PH + 100, mat(i % 2 ? PAL.turfBase : PAL.turfStripe, 'l'), 0);
}
function buildLines() {
  const m = mat(PAL.paperCream, 'l'), lw = 3, h = .35;
  const bar = (x0, y0, x1, y1) => gplane(x0 - lw / 2, y0 - lw / 2, x1 + lw / 2, y1 + lw / 2, m, h);
  const rect = (x, y, w, hh) => { bar(x, y, x + w, y); bar(x, y + hh, x + w, y + hh); bar(x, y, x, y + hh); bar(x + w, y, x + w, y + hh); };
  const arc = (cx, cy, r, a0, a1, filled) => {
    const g = filled ? new THREE.CircleGeometry(r, 24) : new THREE.RingGeometry(r - lw / 2, r + lw / 2, Math.max(12, Math.round(r * (a1 - a0) / 4)), 1, -a1, a1 - a0);
    const o = new THREE.Mesh(g, m); o.rotation.x = -Math.PI / 2; o.position.set(cx, h, cy); o.receiveShadow = true; GL.scene.add(o);
  };
  rect(0, 0, PW, PH); bar(CX, 0, CX, PH);
  arc(CX, CY, CIRC, 0, TAU); arc(CX, CY, 3, 0, TAU, true);
  const th = Math.acos((BOX_D - SPOT) / CIRC);
  for (const s of [0, 1]) {
    const gx = s ? PW : 0, d = s ? -1 : 1;
    rect(s ? PW - BOX_D : 0, CY - BOX_W / 2, BOX_D, BOX_W);
    rect(s ? PW - SIX_D : 0, CY - SIX_W / 2, SIX_D, SIX_W);
    arc(gx + d * SPOT, CY, 3, 0, TAU, true);
    arc(gx + d * SPOT, CY, CIRC, s ? Math.PI - th : -th, s ? Math.PI + th : th);
  }
  for (const [x, y, a] of [[0, 0, 0], [PW, 0, Math.PI / 2], [PW, PH, Math.PI], [0, PH, Math.PI * 1.5]]) arc(x, y, 28, a, a + Math.PI / 2);
}
function tube(a, b, rad, m, seg) {
  g3(a, _a); g3(b, _b);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, _a.distanceTo(_b), seg || 10), m);
  c.position.copy(_a).add(_b).multiplyScalar(.5); c.quaternion.setFromUnitVectors(UPV, _c.copy(_b).sub(_a).normalize());
  c.castShadow = true; GL.scene.add(c); return c;
}
function buildGoal(gx, d) {
  const cream = mat(PAL.paperCream), bx = gx - d * GD, y1 = CY - GW / 2, y2 = CY + GW / 2, bh = GH * .78;
  tube([gx, y1, 0], [gx, y1, GH + 1.7], 1.7, cream, 12); tube([gx, y2, 0], [gx, y2, GH + 1.7], 1.7, cream, 12); tube([gx, y1, GH], [gx, y2, GH], 1.7, cream, 12);
  for (const [a, b] of [[[gx, y1, 0], [bx, y1, 0]], [[gx, y2, 0], [bx, y2, 0]], [[bx, y1, 0], [bx, y2, 0]], [[bx, y1, 0], [bx, y1, bh]], [[bx, y2, 0], [bx, y2, bh]],
    [[bx, y1, bh], [bx, y2, bh]], [[gx, y1, GH], [bx, y1, bh]], [[gx, y2, GH], [bx, y2, bh]]]) tube(a, b, .7, cream, 6);
  const P = [], L = (a, b) => P.push(a[0], a[2], a[1], b[0], b[2], b[1]), st = 6;
  const ny = Math.round(GW / st), nz = Math.round(bh / st), nx = Math.round(GD / st);
  for (let i = 0; i <= ny; i++) { const y = lerp(y1, y2, i / ny); L([bx, y, 0], [bx, y, bh]); L([gx, y, GH], [bx, y, bh]); }
  for (let i = 0; i <= nz; i++) { const z = bh * i / nz; L([bx, y1, z], [bx, y2, z]); }
  for (let i = 0; i <= nx; i++) { const t = i / nx, x = lerp(gx, bx, t), zt = lerp(GH, bh, t); L([x, y1, zt], [x, y2, zt]); for (const y of [y1, y2]) L([x, y, 0], [x, y, zt]); }
  for (let z = st; z < GH; z += st) for (const y of [y1, y2]) { const t = z <= bh ? 1 : (GH - z) / (GH - bh); L([gx, y, z], [lerp(gx, bx, t), y, z]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  GL.scene.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: PAL.paperCream, transparent: true, opacity: .55 })));
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(GD, GW), new THREE.MeshBasicMaterial({ color: PAL.inkDark, transparent: true, opacity: .16, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.set((gx + bx) / 2, .5, CY); GL.scene.add(shade);
}
function buildFlags() {
  const fm = new THREE.MeshStandardMaterial({ color: PAL.kitVermilion, roughness: .8, side: THREE.DoubleSide });
  for (const [x, y] of [[0, 0], [PW, 0], [0, PH], [PW, PH]]) {
    tube([x, y, 0], [x, y, 42], .8, mat(PAL.paperCream), 8);
    const piv = new THREE.Group(); piv.position.set(x, 37.5, y);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(13, 8.5), fm); f.position.x = 6.5; f.castShadow = true; piv.add(f); f.userData.dyn = true;
    GL.scene.add(piv); GL.flags.push({ piv, x });
  }
}
const ADS = ['TURF SEVENS', 'FULL TIME', 'GOLDEN BOOT', 'KICK OFF', 'PITCH & CO', 'NET GAIN'];
const ADC = [PAL.paperCream, PAL.ochreGold, PAL.paperCream, PAL.slateMist, PAL.kitVermilion, PAL.paperCream];
function buildBoards() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384;
  const draw = () => { const g = c.getContext('2d'); g.fillStyle = PAL.inkDark; g.fillRect(0, 0, 512, 384); g.font = '900 40px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ADS.forEach((t, i) => { g.fillStyle = ADC[i]; g.fillText(t, 256, i * 64 + 35); }); };
  draw(); const tex = texOf(c); GL.redraw.push(() => { draw(); tex.needsUpdate = true; });
  const adMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .7, metalness: 0 }), ink = mat(PAL.inkDark);
  const face = (k, x, y, rotY) => {
    const g = new THREE.PlaneGeometry(128, 16), uv = g.attributes.uv, v0 = 1 - (k % 6 + 1) / 6, v1 = 1 - (k % 6) / 6;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > .5 ? v1 : v0);
    const m = new THREE.Mesh(g, adMat); m.position.set(x, 8, y); m.rotation.y = rotY; m.receiveShadow = true; GL.scene.add(m);
  };
  const box = (w, d, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 16, d), ink); b.position.set(x, 8, y); b.castShadow = true; b.receiveShadow = true; GL.scene.add(b); };
  for (let x = -90, i = 0; x < PW + 90; x += 130, i++) {
    box(128, 2.4, x + 64, -80); face(i, x + 64, -78.7, 0);
    box(128, 2.4, x + 64, PH + 80); face(i + 3, x + 64, PH + 78.7, Math.PI);
  }
  for (let y = -64, i = 0; y < PH + 64; y += 130, i++) {
    box(2.4, 128, -104, y + 64); face(i + 1, -102.7, y + 64, Math.PI / 2);
    box(2.4, 128, PW + 104, y + 64); face(i + 4, PW + 102.7, y + 64, -Math.PI / 2);
  }
}
// merge static meshes that share a material into one mesh each (far fewer draw calls)
function mergeStatic() {
  const groups = new Map();
  for (const o of GL.scene.children.slice()) {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.userData.dyn) continue;
    const key = o.material.uuid + '|' + o.castShadow + '|' + o.receiveShadow;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const parts = list.map(o => { o.updateMatrix(); const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(o.matrix); return g; });
    let n = 0; for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let at = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, at * 3); nrm.set(g.attributes.normal.array, at * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, at * 2); at += g.attributes.position.count; g.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
    for (const o of list) GL.scene.remove(o);
    GL.scene.add(m);
  }
}
function crowdCanvas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'), rng = seeded(11);
  const cols = [PAL.slateMist, PAL.slateMist, PAL.slateMist, PAL.paperCream, PAL.paperCream, PAL.kitCobalt, PAL.kitVermilion, PAL.ochreGold, PAL.turfShadow];
  g.fillStyle = PAL.inkDark; g.fillRect(0, 0, 512, 256);
  for (let row = 0; row < 12; row++) {
    const y = 250 - row * 21;
    g.fillStyle = PAL.turfShadow; g.fillRect(0, y - 2, 512, 3);
    for (let x = 5 + (row % 2) * 7; x < 512; x += 14) {
      if (rng() < .12) continue;
      const cx = x + rng() * 3, cy = y - 3 - rng() * 2;
      g.fillStyle = cols[Math.floor(rng() * cols.length)]; g.fillRect(cx - 5, cy - 6, 10, 9);
      g.fillStyle = PAL.terracottaWarm; g.beginPath(); g.arc(cx, cy - 10, 4, 0, TAU); g.fill();
    }
  }
  return c;
}
function buildStands() {
  const base = texOf(crowdCanvas()), brick = mat(PAL.terracottaWarm), run = 260, rise = 175, slope = Math.hypot(run, rise);
  const stand = (cx, cz, len, nx, nz) => {
    const t = base.clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(len / 260, 1); t.needsUpdate = true;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, slope), new THREE.MeshLambertMaterial({ map: t }));
    p.position.set(cx - nx * run / 2, 14 + rise / 2, cz - nz * run / 2);
    p.lookAt(p.position.x + nx * rise, p.position.y + run, p.position.z + nz * rise);
    GL.scene.add(p);
  };
  stand(CX, -114, PW + 250, 0, 1); stand(CX, PH + 114, PW + 250, 0, -1); stand(-130, CY, PH + 228, 1, 0); stand(PW + 130, CY, PH + 228, -1, 0);
  const wall = (w, d, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 14, d), brick); b.position.set(x, 7, y); b.receiveShadow = true; GL.scene.add(b); };
  wall(PW + 252, 8, CX, -110); wall(PW + 252, 8, CX, PH + 110); wall(8, PH + 228, -126, CY); wall(8, PH + 228, PW + 126, CY);
}
function makeBall() {
  const g = new THREE.IcosahedronGeometry(BR, 2), pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, tips = [];
  for (let i = 0; i < ico.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(ico, i).normalize(); if (!tips.some(u => u.distanceTo(v) < 1e-3)) tips.push(v); }
  const cream = new THREE.Color(PAL.paperCream), ink = new THREE.Color(PAL.inkDark);
  for (let t = 0; t < n; t += 3) {
    let dark = false;
    for (let k = 0; k < 3; k++) { _a.fromBufferAttribute(pos, t + k).normalize(); if (tips.some(u => u.distanceTo(_a) < 1e-3)) dark = true; }
    for (let k = 0; k < 3; k++) (dark ? ink : cream).toArray(col, (t + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const nrm = g.attributes.normal; for (let i = 0; i < n; i++) { _a.fromBufferAttribute(pos, i).normalize(); nrm.setXYZ(i, _a.x, _a.y, _a.z); }
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: 0 })); m.castShadow = true; return m;
}
function buildRing() {
  const ring = (r0, r1, c, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 44), new THREE.MeshBasicMaterial(o ? { color: c, transparent: true, opacity: o, depthWrite: false } : { color: c })); m.rotation.x = -Math.PI / 2; return m; };
  const g = new THREE.Group(), a = ring(11.5, 17.2, PAL.inkDark, .45), b = ring(12.9, 15.7, PAL.ochreGold);
  g.add(a, b); b.position.y = .15; g.visible = false; GL.ring = g; GL.scene.add(g);
  // the team-mate your pass would go to
  const h = new THREE.Group(), c = ring(12, 16.4, PAL.inkDark, .4), e = ring(13.2, 15.2, PAL.paperCream);
  h.add(c, e); e.position.y = .15; h.visible = false; GL.pring = h; GL.scene.add(h);
}
function buildParts() {
  const mk = (geo, n) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
    for (let i = 0; i < n; i++) m.setColorAt(i, _col.set(PAL.paperCream));
    m.count = 0; GL.scene.add(m); return m;
  };
  GL.parts = { conf: mk(new THREE.PlaneGeometry(1, .5), 400), puff: mk(new THREE.SphereGeometry(1, 8, 6), 160), bit: mk(new THREE.BoxGeometry(1.2, 1.2, 1.2), 240) };
}

// ----- the players: a mannequin-style body hung on the same skeleton the animations already drive -----
const PG = {};
const HEADP = [[.01, -5.6], [2.3, -5.25], [3.65, -4.25], [4.4, -2.7], [4.75, -.7], [4.82, 1.2], [4.55, 3], [3.75, 4.55], [2.45, 5.55], [.01, 5.95]];
const HPOLY = (() => {
  const pts = [];
  for (let i = 0; i < HEADP.length - 1; i++) for (let k = 0; k < 8; k++) pts.push([lerp(HEADP[i][0], HEADP[i + 1][0], k / 8), lerp(HEADP[i][1], HEADP[i + 1][1], k / 8)]);
  pts.push(HEADP[HEADP.length - 1]);
  let sAcc = 0; return pts.map((q, i) => { if (i) sAcc += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]); return { r: q[0], y: q[1], s: sAcc }; });
})();
function hpAt(sv) {
  for (let i = 1; i < HPOLY.length; i++) {
    const a = HPOLY[i - 1], b = HPOLY[i];
    if (sv <= b.s || i === HPOLY.length - 1) { const t = clamp((sv - a.s) / ((b.s - a.s) || 1), 0, 1), dr = b.r - a.r, dy = b.y - a.y, l = Math.hypot(dr, dy) || 1; return { r: lerp(a.r, b.r, t), y: lerp(a.y, b.y, t), nr: dy / l, ny: -dr / l }; }
  }
}
function sAtY(y) { for (let i = 1; i < HPOLY.length; i++) if (HPOLY[i].y >= y) { const a = HPOLY[i - 1], b = HPOLY[i]; return lerp(a.s, b.s, clamp((y - a.y) / ((b.y - a.y) || 1), 0, 1)); } return HPOLY[HPOLY.length - 1].s; }
// a hair cap: the head's own surface pushed out by off, from a hairline (front, side, back heights) up to the crown
function hairGeo(front, side, back, off) {
  const seg = 28, rows = 8, pos = [], nrm = [], idx = [], sEnd = HPOLY[HPOLY.length - 1].s;
  for (let i = 0; i <= seg; i++) {
    const phi = i / seg * TAU, c = Math.cos(phi), sn = Math.sin(phi), y0 = c >= 0 ? lerp(side, front, c) : lerp(side, back, -c), s0 = sAtY(y0);
    for (let j = 0; j <= rows; j++) {
      const q = hpAt(lerp(s0, sEnd, j / rows)), r = Math.max(0, q.r + q.nr * off), y = q.y + q.ny * off;
      pos.push(r * sn, y, r * c); nrm.push(q.nr * sn, q.ny, q.nr * c);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  // make sure the triangles face outwards
  const A = new THREE.Vector3().fromArray(pos, 0), B = new THREE.Vector3().fromArray(pos, (rows + 1) * 3), C = new THREE.Vector3().fromArray(pos, 3);
  const fn = B.clone().sub(A).cross(C.clone().sub(A)), mid = A.clone().add(B).add(C);
  if (fn.dot(mid) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); }
  return g;
}
function playerGeos() {
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg);
  const cyl = (r0, r1, h, s) => new THREE.CylinderGeometry(r0, r1, h, s || 12);
  PG.shirt = lathe([[7.65, 3], [7.5, 4.6], [7.3, 6.1], [7.5, 7.7], [8, 9.3], [8.45, 10.9], [8.6, 12.3], [8.25, 13.5], [7.4, 14.5], [6, 15.25], [4.2, 15.8], [2.5, 16.05]], 28).scale(1, 1, .64);
  PG.shorts = lathe([[.01, -3.6], [3.9, -3.3], [6.7, -2], [7.6, 0], [7.65, 1.6], [7.3, 3], [6.9, 4.4], [6.6, 5.6]], 24).scale(1, 1, .64);
  PG.thigh = cyl(3.35, 2.45, FIG.thigh); PG.shortsLeg = cyl(4.15, 3.95, FIG.thigh * .6, 16);
  PG.knee = new THREE.SphereGeometry(2.45, 12, 10);
  PG.shin = cyl(2.55, 1.75, FIG.shin * .86); PG.ankle = new THREE.SphereGeometry(1.8, 10, 8);
  PG.boot = new THREE.CapsuleGeometry(1.95, 4.2, 4, 12).rotateX(Math.PI / 2).scale(1.05, .78, 1);
  PG.uarm = cyl(2.05, 1.8, FIG.uarm); PG.sleeve = cyl(2.65, 2.5, FIG.uarm * .5, 14);
  PG.elbow = new THREE.SphereGeometry(1.82, 10, 8); PG.farm = cyl(1.82, 1.5, FIG.farm);
  PG.hand = new THREE.SphereGeometry(2.05, 12, 10).scale(.9, 1.1, 1); PG.glove = new THREE.SphereGeometry(2.7, 12, 10).scale(.9, 1.15, 1);
  PG.delt = new THREE.SphereGeometry(2.75, 14, 12);
  PG.neck = cyl(2.25, 2.45, 4.2);
  PG.collar = new THREE.TorusGeometry(2.6, .62, 6, 20);
  PG.head = lathe(HEADP, 22);
  PG.hair = [hairGeo(2.9, 1.9, -.3, .34), hairGeo(2.4, .5, -2.6, .62), hairGeo(3.2, 2.3, .5, .17)];
}
function shirtTex(p) {
  const k = p.team.kit, gk = p.gk, base = gk ? k.gk : k.shirt, trim = gk ? PAL.inkDark : k.trim;
  const c = document.createElement('canvas'); c.width = 384; c.height = 128;
  const draw = () => {
    const g = c.getContext('2d'), w = 384, h = 128;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (!gk && k.pat) {
      g.fillStyle = k.trim; g.strokeStyle = k.trim;
      if (k.pat === 1) for (let i = 1; i < 12; i += 2) g.fillRect((i - .5) * w / 12, 0, w / 12, h);
      else if (k.pat === 2) for (let j = 1; j < 7; j += 2) g.fillRect(0, j * h / 7, w, h / 7);
      else if (k.pat === 3) for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) { if ((i + j) % 2) g.fillRect(i * w / 16, j * h / 6, w / 16 + .5, h / 6 + .5); }
      else if (k.pat === 4) { g.lineWidth = 40; for (const o of [0, w, -w]) { g.beginPath(); g.moveTo(.15 * w + o, -10); g.lineTo(-.15 * w + o, h + 10); g.stroke(); } }
      else if (k.pat === 5) g.fillRect(0, 0, w / 2, h);
    }
    g.font = '900 64px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 10; g.strokeStyle = base; g.strokeText(p.num, w / 2, h * .42);
    g.fillStyle = trim; g.fillText(p.num, w / 2, h * .42);
  };
  draw();
  return { t: texOf(c), draw };
}
const BANK = {}, PMAT = new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0 }), X = new THREE.Object3D(), ONE3 = new THREE.Vector3(1, 1, 1);
function buildBanks() {
  const one = 24, two = 48;
  const defs = { shorts: [PG.shorts, one], collar: [PG.collar, one], neck: [PG.neck, one], head: [PG.head, one], hair0: [PG.hair[0], one], hair1: [PG.hair[1], one], hair2: [PG.hair[2], one],
    thigh: [PG.thigh, two], sl: [PG.shortsLeg, two], knee: [PG.knee, two], shin: [PG.shin, two], ankle: [PG.ankle, two], boot: [PG.boot, two],
    delt: [PG.delt, two], sleeve: [PG.sleeve, two], uarm: [PG.uarm, two], elbow: [PG.elbow, two], farm: [PG.farm, two], hand: [PG.hand, two], glove: [PG.glove, two] };
  for (const k in defs) {
    const [geo, cap] = defs[k], m = new THREE.InstancedMesh(geo, PMAT, cap);
    m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < cap; i++) m.setColorAt(i, _col.set(PAL.paperCream));
    m.count = 0; GL.scene.add(m); BANK[k] = { m, n: 0, cap };
  }
}
function emit(k, c) { const B = BANK[k]; if (B.n >= B.cap) return; _m4.compose(X.position, X.quaternion, ONE3); B.m.setMatrixAt(B.n, _m4); B.m.setColorAt(B.n, c); B.n++; }
function makeModel(p) {
  if (!PG.shirt) { playerGeos(); buildBanks(); }
  const k = p.team.kit, gk = p.gk, shirtC = gk ? k.gk : k.shirt, col = x => new THREE.Color(x);
  const st = shirtTex(p), shirtM = new THREE.MeshStandardMaterial({ map: st.t, roughness: .82, metalness: 0 });
  const shirt = new THREE.Mesh(PG.shirt, shirtM); shirt.castShadow = true; GL.scene.add(shirt);
  return { shirt, st, shirtM, gk, hs: p.hs % 3,
    c: { shorts: col(gk ? PAL.inkDark : k.shorts), socks: col(gk ? k.gk : k.socks), sleeve: col(shirtC), arm: col(gk ? shirtC : p.skin), skin: col(p.skin), boot: col(PAL.inkDark),
      hair: col(p.hair), trim: col(gk ? PAL.inkDark : k.trim), hand: col(gk ? PAL.paperCream : p.skin) } };
}
// put a mesh that runs along its own y axis between joints A and B (from fraction f0 to f1 of the way), its +y end towards A
function seg(o, A, B, f0, f1) {
  g3(A, _a); g3(B, _b);
  o.position.copy(_a).lerp(_b, ((f0 || 0) + (f1 === undefined ? 1 : f1)) / 2);
  o.quaternion.setFromUnitVectors(UPV, _c.copy(_a).sub(_b).normalize());
}
const put = (o, A) => g3(A, o.position);
function basis(o, L, U, F) { _m4.makeBasis(L, U, F); o.quaternion.setFromRotationMatrix(_m4); }
function syncModel(p, md) {
  if (!p.rig) body(p, 0);
  const R = p.rig, C = md.c;
  BL.set(-R.r2[0], -R.r2[2], -R.r2[1]); BU.set(R.u2[0], R.u2[2], R.u2[1]); BF.set(R.f2[0], R.f2[2], R.f2[1]);
  put(md.shirt, R.o); basis(md.shirt, BL, BU, BF); _bu.copy(BU);
  X.position.copy(md.shirt.position); X.quaternion.copy(md.shirt.quaternion); emit('shorts', C.shorts);
  put(X, R.neck); X.position.addScaledVector(_bu, -.35); X.quaternion.setFromUnitVectors(ZV, _bu); emit('collar', C.trim);
  g3(R.uh, BU); put(X, R.neck); X.position.addScaledVector(BU, 2.1); X.quaternion.setFromUnitVectors(UPV, BU); emit('neck', C.skin);
  BL.set(-R.rh[0], -R.rh[2], -R.rh[1]); BF.set(R.fh[0], R.fh[2], R.fh[1]);
  put(X, R.hc); basis(X, BL, BU, BF); emit('head', C.skin); emit('hair' + md.hs, C.hair);
  for (let i = 0; i < 2; i++) {
    const L = R.legs[i], A = R.arms[i];
    seg(X, L.hip, L.knee); emit('thigh', C.skin);
    seg(X, L.hip, L.knee, 0, .6); emit('sl', C.shorts);
    put(X, L.knee); emit('knee', C.skin);
    seg(X, L.knee, L.ank, .14, 1); emit('shin', C.socks);
    put(X, L.ank); emit('ankle', C.socks);
    g3(L.toe, _a); g3(L.heel, _b); BF.copy(_a).sub(_b).normalize();
    g3(L.knee, _c); g3(L.ank, _p); BU.copy(_c).sub(_p).normalize(); BU.addScaledVector(BF, -BU.dot(BF)).normalize(); BL.crossVectors(BU, BF);
    X.position.copy(_a).add(_b).multiplyScalar(.5).addScaledVector(BU, -.35); basis(X, BL, BU, BF); emit('boot', C.boot);
    put(X, A.sh); X.position.addScaledVector(_bu, -1.1); emit('delt', C.sleeve);
    seg(X, A.sh, A.el, 0, .5); emit('sleeve', C.sleeve);
    seg(X, A.sh, A.el); emit('uarm', C.arm);
    put(X, A.el); emit('elbow', C.arm);
    seg(X, A.el, A.hand); emit('farm', C.arm);
    g3(A.hand, X.position); g3(A.el, _a); _b.copy(X.position).sub(_a).normalize(); X.position.addScaledVector(_b, .8); X.quaternion.setFromUnitVectors(UPV, _b.negate());
    emit(md.gk ? 'glove' : 'hand', C.hand);
  }
}
function syncPlayers() {
  const seen = new Set();
  for (const k in BANK) BANK[k].n = 0;
  for (const p of S.players) { let md = GL.models.get(p); if (!md) { md = makeModel(p); GL.models.set(p, md); } syncModel(p, md); seen.add(p); }
  for (const [p, md] of GL.models) if (!seen.has(p)) { GL.scene.remove(md.shirt); md.st.t.dispose(); md.shirtM.dispose(); GL.models.delete(p); }
  for (const k in BANK) { const B = BANK[k]; B.m.count = B.n; B.m.instanceMatrix.needsUpdate = true; B.m.instanceColor.needsUpdate = true; }
}
function syncBall() {
  const b = S.ball, m = GL.ball, L = GL.lastBall;
  m.position.set(b.x, b.z + BR, b.y);
  if (L) { const dx = b.x - L.x, dy = b.y - L.y, d = hyp(dx, dy); if (d > .01 && d < 60) { _a.set(dy, 0, -dx).normalize(); _q.setFromAxisAngle(_a, d / BR); m.quaternion.premultiply(_q); } }
  GL.lastBall = { x: b.x, y: b.y };
}
function syncParts() {
  const P = GL.parts, n = { conf: 0, puff: 0, bit: 0 }, cap = { conf: 400, puff: 160, bit: 240 };
  for (const q of PARTS) {
    const kd = q.kind === 'conf' ? 'conf' : q.kind === 'puff' ? 'puff' : 'bit', m = P[kd], i = n[kd];
    if (i >= cap[kd]) continue; n[kd]++;
    DUM.position.set(q.x, q.z + 1, q.y);
    if (kd === 'conf') { DUM.rotation.set(q.r + S.now * 4, q.r * 1.3 + S.now * 3, 0); DUM.scale.setScalar(q.s); }
    else if (kd === 'puff') { DUM.rotation.set(0, 0, 0); DUM.scale.setScalar(Math.max(.5, q.s * q.life / .6)); }
    else { DUM.rotation.set(q.life * 9, q.life * 7, 0); DUM.scale.setScalar(1); }
    DUM.updateMatrix(); m.setMatrixAt(i, DUM.matrix); m.setColorAt(i, _col.set(kd === 'puff' ? PAL.slateMist : q.c));
  }
  for (const kd in P) { const m = P[kd]; m.count = n[kd]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}

// ----- the camera: high behind the near touchline, looking down at about 52 degrees, following the ball -----
function camDist() { const tv = Math.tan(CAM3.fov * Math.PI / 360), dh = CAM3.vh / 2 / tv; return Math.max(Math.min(CAM3.vw / 2 / (tv * W / H), dh * 1.35), dh); }
function frame3(D) {
  const el = CAM3.el, ph = CAM3.fov * Math.PI / 360, h = D * Math.sin(el), d = D * Math.cos(el);
  return { near: d - h / Math.tan(el + ph), far: h / Math.tan(el - ph) - d, hw: D * Math.tan(ph) * W / H };
}
function camTick(dt) {
  const b = S.ball; if (!b) return;
  let tx = b.x + clamp(b.vx, -400, 400) * .12, ty = b.y + clamp(b.vy, -400, 400) * .12 - b.z * .3;
  const C = S.celebrate;
  if (S.phase === 'goal' && C && C.scorer) { tx = C.scorer.x; ty = C.scorer.y; }
  if (S.phase === 'pens') { tx = PW - SPOT * .62; ty = CY; }
  // for a corner, frame the box rather than the corner flag
  if (S.phase === 'restart' && S.restart && S.restart.kind === 'corner') { tx = lerp(b.x, b.x < CX ? SPOT : PW - SPOT, .45); ty = lerp(b.y, CY, .55); }
  const D = camDist() * (S.phase === 'pens' ? .72 : 1);
  cam.d = cam.d ? cam.d + (D - cam.d) * Math.min(1, dt * 3) : D;
  const f = frame3(cam.d), mx = S.phase === 'pens' ? 420 : 140;
  const x0 = f.hw - mx, x1 = PW - f.hw + mx, y0 = -230 + f.far, y1 = PH + 120 - f.near;
  tx = x0 > x1 ? CX : clamp(tx, x0, x1); ty = y0 > y1 ? (y0 + y1) / 2 : clamp(ty, y0, y1);
  const k = 1 - Math.exp(-dt * 3.2); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  cam.shake = Math.max(0, cam.shake - dt * 18);
}
function placeCam() {
  const F = cam.fix, D = F ? F.d : (cam.d || camDist()), el = F ? F.el : CAM3.el, x = F ? F.x : cam.x, y = F ? F.y : cam.y;
  const sx = cam.shake ? rnd(-1, 1) * cam.shake * 1.4 : 0, sy = cam.shake ? rnd(-1, 1) * cam.shake * 1.4 : 0;
  GL.cam.position.set(x + sx, D * Math.sin(el), y + D * Math.cos(el) + sy);
  GL.cam.lookAt(x + sx * .5, 0, y + sy * .5);
  if (GL.sun && GL.sunR) {
    const tu = 2300 / 2048, tv = 1800 / 2048; _a.set(x, 0, y); const u = _a.dot(GL.sunR), v = _a.dot(GL.sunU);
    _a.addScaledVector(GL.sunR, Math.round(u / tu) * tu - u).addScaledVector(GL.sunU, Math.round(v / tv) * tv - v);
    GL.sun.target.position.copy(_a); GL.sun.position.copy(_a).add(GL.sunOff); GL.sun.target.updateMatrixWorld();
  }
}
// where a point in game space lands on screen (CSS pixels)
function scr(x, y, z) { _p.set(x, z, y).project(GL.cam); return [(_p.x + 1) / 2 * W, (1 - _p.y) / 2 * H, _p.z < 1]; }

const ctlShown = () => (!S.demo && S.human >= 0 && S.teams[S.human] && ['kickoff', 'play', 'restart'].includes(S.phase)) ? S.teams[S.human].ctl : null;
const swShown = () => { const c = ctlShown(), T = c && S.teams[S.human]; return T && T.swAim ? T.swPick : null; };
const pickShown = () => {
  const c = ctlShown(); if (!c || S.phase === 'kickoff') return null;
  const T = S.teams[S.human], R = S.restart;
  if (S.phase === 'restart') return R && R.team === T.idx ? T.passPick : null;
  return S.ball.owner === c ? T.passPick : null;
};
function render() {
  if (!GL.r) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  placeCam();
  if (S.ball) {
    syncPlayers(); syncBall(); syncParts();
    for (const f of GL.flags) f.piv.rotation.y = Math.sin(S.now * 6 + f.x) * .35;
    const c = ctlShown(); GL.ring.visible = !!c; if (c) GL.ring.position.set(c.x, .7, c.y);
    const pk = pickShown(); GL.pring.visible = !!pk; if (pk) GL.pring.position.set(pk.x, .6, pk.y);
  }
  GL.r.render(GL.scene, GL.cam);
  if (!S.ball) return;
  drawArrow(); drawPower();
  if (S.phase === 'pens') drawPensAim();
  drawRadar();
}
function drawArrow() {
  const tri = (p, col, k) => {
    const hc = p.rig.hc, [x, y] = scr(hc[0], hc[1], hc[2] + 16), s = clamp(H / 150, 4.5, 9) * k;
    ctx.fillStyle = col; ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = Math.max(1.5, s * .32); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - s, y - 1.2 * s); ctx.lineTo(x + s, y - 1.2 * s); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  const c = ctlShown(); if (c && c.rig) tri(c, PAL.ochreGold, 1);
  // a smaller cream marker over the team-mate your pass would go to, and a gold one over who the switch key would give you
  const pk = pickShown(); if (pk && pk.rig) tri(pk, PAL.paperCream, .75);
  const sw = swShown(); if (sw && sw.rig) tri(sw, PAL.ochreGold, .75);
}
function drawPower() {
  if (S.human < 0 || S.demo) return;
  const T = S.teams[S.human], p = T && T.ctl, P = S.pens;
  let pow = null, who = p;
  if (S.phase === 'pens' && P) { if (P.charging) { pow = P.power; who = P.shooter; } }
  else if (p && p.charge) pow = Math.min(1, p.chargeT / .95);
  if (pow === null || !who) return;
  const [x, y] = scr(who.x, who.y, 78 + who.jz), w = clamp(H / 22, 30, 56), h = clamp(H / 130, 5, 9);
  ctx.fillStyle = PAL.inkDark; ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = PAL.paperCream; ctx.fillRect(x - w / 2, y, w, h);
  ctx.fillStyle = pow > .9 ? PAL.kitVermilion : PAL.ochreGold; ctx.fillRect(x - w / 2, y, w * pow, h);
}
function drawPensAim() {
  const P = S.pens; if (!P || !P.humanShoots || P.stage !== 'aim') return;
  const b = scr(PW, P.aimY, 0), t = scr(PW, P.aimY, GH * .55), r = clamp(H / 140, 4, 9);
  for (const [c, lw] of [[PAL.inkDark, 6], [PAL.ochreGold, 3]]) {
    ctx.strokeStyle = c; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(t[0], t[1]); ctx.stroke();
    ctx.beginPath(); ctx.arc(t[0], t[1], r, 0, TAU); ctx.stroke();
  }
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawRadar() {
  if (S.demo || !S.teams.length || !['kickoff', 'play', 'restart', 'goal'].includes(S.phase)) return;
  // centred along the bottom; on a narrow screen it moves to the right so it doesn't sit under the controls box
  const w = Math.min(210, W * .28), h = w * PH / PW, x0 = W < 900 ? W - w - 22 : W / 2 - w / 2, y0 = H - h - 18;
  ctx.fillStyle = PAL.inkDark; rr(x0 - 2, y0 - 2, w + 8, h + 8, 8); ctx.fill();
  ctx.fillStyle = PAL.turfBase; ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 3; rr(x0 - 5, y0 - 5, w + 10, h + 10, 8); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = PAL.paperCream; ctx.lineWidth = 1.2; ctx.strokeRect(x0, y0, w, h);
  ctx.beginPath(); ctx.moveTo(x0 + w / 2, y0); ctx.lineTo(x0 + w / 2, y0 + h); ctx.stroke();
  const bw = BOX_D / PW * w, bh = BOX_W / PH * h; ctx.strokeRect(x0, y0 + h / 2 - bh / 2, bw, bh); ctx.strokeRect(x0 + w - bw, y0 + h / 2 - bh / 2, bw, bh);
  const pk = pickShown(), swp = swShown();
  for (const p of S.players) {
    const x = x0 + clamp(p.x / PW, 0, 1) * w, y = y0 + clamp(p.y / PH, 0, 1) * h;
    if (p === pk || p === swp) { ctx.strokeStyle = p === pk ? PAL.paperCream : PAL.ochreGold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, TAU); ctx.stroke(); }
    if (isCtl(p)) { ctx.fillStyle = PAL.ochreGold; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 1.2; ctx.stroke(); }
    ctx.fillStyle = p.gk ? p.team.kit.gk : p.team.kit.shirt; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const b = S.ball; ctx.fillStyle = PAL.paperCream; ctx.beginPath(); ctx.arc(x0 + clamp(b.x / PW, 0, 1) * w, y0 + clamp(b.y / PH, 0, 1) * h, 2.8, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 1.2; ctx.stroke();
}
// ---------- screens ----------
const SCREENS = ['sTitle', 'sPick', 'sCup', 'sCtl', 'sPause', 'sRes'];
const ICON_ON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const TROPHY = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><path d="M20 12h-7a8 8 0 0 0 9 12M44 12h7a8 8 0 0 1-9 12" stroke="#181A1F" stroke-width="6" fill="none"/><path d="M20 12h-7a8 8 0 0 0 9 12M44 12h7a8 8 0 0 1-9 12" stroke="#E5A93C" stroke-width="2.6" fill="none"/><path d="M19 8h26v14a13 13 0 0 1-26 0z" fill="#E5A93C" stroke="#181A1F" stroke-width="2.6"/><path d="M24 12h4v11a6 6 0 0 1-4-3z" fill="#F4EFE2"/><rect x="29" y="35" width="6" height="8" fill="#E5A93C" stroke="#181A1F" stroke-width="2.6"/><rect x="19" y="43" width="26" height="10" rx="2" fill="#181A1F"/></svg>';
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function hideScreens() { for (const s of SCREENS) $(s).classList.add('hidden'); }
function setHud(on) { $('hud').classList.toggle('hidden', !on); $('tr').classList.toggle('hidden', !on); $('hint').classList.toggle('hidden', !on || !S.hintOn); if (!on) $('pdots').classList.add('hidden'); }
function updateHud() {
  if (!S.teams.length) return;
  const [A, B] = S.teams, P = S.pens;
  $('hnA').textContent = A.d.c; $('hnB').textContent = B.d.c; $('hcA').style.background = A.kit.shirt; $('hcB').style.background = B.kit.shirt;
  $('hsc').textContent = S.phase === 'pens' && P ? `${P.kicks[0].filter(Boolean).length} – ${P.kicks[1].filter(Boolean).length}` : `${A.score} – ${B.score}`;
}
function hudTick() {
  if (S.demo || !S.teams.length) return;
  let t;
  if (S.phase === 'pens') t = 'Pens';
  else { const m = Math.min(90, S.clock / S.matchLen * 90); t = String(Math.floor(m)).padStart(2, '0') + ':' + String(Math.floor((m % 1) * 60)).padStart(2, '0'); }
  const el = $('hclk'); if (el.textContent !== t) el.textContent = t;
}
let toastTimer = 0;
function toast(m) { const el = $('toast'); el.textContent = m; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1400); }
function banner(big, small) { const el = $('banner'); el.innerHTML = esc(big) + (small ? `<small>${esc(small)}</small>` : ''); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
const kcap = c => `<kbd>${esc(keyName(c))}</kbd>`;
const keysOf = a => KB[a].filter(Boolean);
const kbd = a => keysOf(a).map(kcap).join('') || '<kbd>–</kbd>';
const kb1 = a => kcap(keysOf(a)[0]);
function moveKeys(firstOnly) {
  const dirs = ['up', 'left', 'down', 'right'], sets = [0, 1].map(i => dirs.map(d => KB[d][i])).filter(st => st.every(Boolean));
  if (!sets.length) return dirs.map(kbd).join('');
  return (firstOnly ? sets.slice(0, 1) : sets).map(st => st.map(kcap).join('')).join(' or ');
}
function setHint() {
  const P = S.pens;
  $('hint').innerHTML = S.phase === 'pens' && P
    ? (P.humanShoots ? `<b>Your penalty</b><br>${kb1('up')}${kb1('down')} aim, hold ${kb1('shoot')} for power and let go to shoot` : `<b>You're in goal</b><br>Hold ${kb1('up')} or ${kb1('down')} and press ${kb1('shoot')} to dive`)
    : `${moveKeys(true)} move &nbsp;${kbd('pass')} pass<br>Hold ${kbd('shoot')} shoot, or slide &nbsp;${kbd('chip')} chip<br>${kbd('thru')} through ball &nbsp;${kbd('sw')}${kbd('cyc')} switch<br>${kbd('sprint')} sprint &nbsp;<kbd>Esc</kbd> pause &nbsp;<kbd>H</kbd> hide`;
}
function refreshKeyText() { setHint(); }
let ctlFrom = 'sTitle', capturedAt = 0;
const BLOCKED = /^(Escape|Tab|KeyH|F\d{1,2}|Control(Left|Right)|Meta(Left|Right)|Alt(Left|Right)|OS(Left|Right)|ContextMenu|CapsLock|NumLock|ScrollLock|Pause|PrintScreen|Fn|FnLock)$/;
const actLabel = a => ACTIONS.find(x => x[0] === a)[1].toLowerCase();
function openControls(from) { ctlFrom = from; capture = null; $('ctlMsg').textContent = ''; renderControls(); show('sCtl'); }
function closeControls() { capture = null; show(ctlFrom); }
function renderControls() {
  $('ctlPresets').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.p === CTL.preset));
  $('ctlDesc').textContent = PRESET_TEXT[CTL.preset];
  const rows = list => list.map(([a, label]) => `<span class="cl">${esc(label)}</span>` + [0, 1].map(i => {
    const w = capture && capture.a === a && capture.i === i, c = KB[a][i];
    return `<button class="kb${w ? ' wait' : c ? '' : ' empty'}" data-a="${a}" data-i="${i}" aria-label="${esc(label)}, key ${i + 1}: ${w ? 'press a key' : c ? esc(keyName(c)) : 'none'}">${w ? 'Press a key' : esc(keyName(c))}</button>`;
  }).join('')).join('');
  $('ctlGrid').innerHTML = [ACTIONS.slice(0, 6), ACTIONS.slice(6)].map(l => `<div class="cg"><span></span><span class="h">Key 1</span><span class="h">Key 2</span>${rows(l)}</div>`).join('');
  const none = ACTIONS.filter(([a]) => !KB[a].some(Boolean)).map(([, l]) => l);
  $('ctlWarn').textContent = none.length ? `No key yet for: ${none.join(', ')}` : '';
}
function pickPreset(p) {
  if (p === 'custom') { CTL.preset = 'custom'; if (!CTL.custom) CTL.custom = cloneKeys(KB); applyKeys(CTL.custom); }
  else if (PRESETS[p]) { CTL.preset = p; applyKeys(PRESETS[p]); }
  capture = null; $('ctlMsg').textContent = ''; saveControls(); renderControls(); refreshKeyText();
}
function captureKey(e) {
  const c = e.code, { a, i } = capture;
  if (!c) return;
  if (c === 'Escape') { capture = null; $('ctlMsg').textContent = ''; renderControls(); return; }
  capturedAt = performance.now();
  if (c === 'Backspace' || c === 'Delete') { capture = null; setBinding(a, i, null); return; }
  if (BLOCKED.test(c)) { $('ctlMsg').textContent = /^(Control|Meta|Alt|OS)/.test(c) ? `${keyName(c)} can't be used because the browser uses it for shortcuts. Try another key.` : `${keyName(c)} can't be used. Try another key.`; return; }
  capture = null; setBinding(a, i, c);
}
function setBinding(a, i, c) {
  const k = cloneKeys(KB); let from = null;
  if (c) for (const [b] of ACTIONS) for (let j = 0; j < 2; j++) if (k[b][j] === c && !(b === a && j === i)) { k[b][j] = null; if (b !== a) from = b; }
  k[a][i] = c;
  for (const [b] of ACTIONS) if (!k[b][0] && k[b][1]) { k[b][0] = k[b][1]; k[b][1] = null; }
  CTL.preset = 'custom'; CTL.custom = k; applyKeys(k); saveControls();
  $('ctlMsg').textContent = !c ? `Cleared that ${actLabel(a)} key.` : from ? `${keyName(c)} is now ${actLabel(a)}. It was ${actLabel(from)} before.` : `${keyName(c)} is now ${actLabel(a)}.`;
  renderControls(); refreshKeyText();
}
function toggleHint() { S.hintOn = !S.hintOn; $('hint').classList.toggle('hidden', !S.hintOn); }
function focusGame() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); try { cv.focus({ preventScroll: true }); } catch (e) {} }
function togglePause() {
  if (S.demo) return;
  if (S.paused) { S.paused = false; hideScreens(); clearEdges(); focusGame(); return; }
  if (!inMatch()) return;
  S.paused = true; show('sPause');
}
function beginMatch(a, b, mode) { audioOn(); hideScreens(); startMatch(a, b, { mode }); S.last = { a, b, mode }; setHint(); setHud(true); ambLevel(.05); focusGame(); }
function beginPens(a, b) { audioOn(); hideScreens(); startPens(a, b, false); S.last = { a, b, mode: 'pens' }; setHud(true); ambLevel(.05); focusGame(); }
function quitToMenu() { S.paused = false; startDemo(); setHud(false); ambLevel(0); show('sTitle'); }
function showResult() {
  S.phase = 'full'; setHud(false); ambLevel(0);
  const [A, B] = S.teams, P = S.pens, isPens = S.mode === 'pens';
  const pa = P ? P.kicks[0].filter(Boolean).length : 0, pb = P ? P.kicks[1].filter(Boolean).length : 0;
  const w = A.score > B.score ? 0 : B.score > A.score ? 1 : (P && P.winner >= 0 ? P.winner : -1);
  $('rsTitle').textContent = isPens ? 'Shootout over' : 'Full time';
  $('rsScore').textContent = isPens ? `${A.d.c} ${pa} – ${pb} ${B.d.c}` : `${A.d.c} ${A.score} – ${B.score} ${B.d.c}`;
  $('rsInfo').textContent = w < 0 ? 'A draw!' : isPens ? `${S.teams[w].d.n} win the shootout!` : `${S.teams[w].d.n} win${P && P.winner >= 0 ? ` ${Math.max(pa, pb)}–${Math.min(pa, pb)} on penalties` : ''}!`;
  $('rsGoals').innerHTML = [0, 1].map(ti => { const g = S.goals.filter(x => x.t === ti); return g.length ? `<b>${esc(S.teams[ti].d.c)}</b> ` + g.map(x => `#${x.num} ${x.min}'${x.own ? ' (og)' : ''}`).join(', ') : ''; }).filter(Boolean).join('<br>');
  const btns = [];
  if (S.mode === 'cup') {
    if (!S.recorded && S.cup) { S.recorded = true; cupRecord(w === 0 ? S.cup.me : S.teams[1].ti, A.score, B.score, !!(P && P.winner >= 0)); }
    btns.push(['Continue', 'btn', showCup]);
  } else if (isPens) btns.push(['Go again', 'btn', () => beginPens(S.last.a, S.last.b)], ['New teams', 'btn alt', () => openPick('pens')], ['Menu', 'btn alt', quitToMenu]);
  else btns.push(['Rematch', 'btn', () => beginMatch(S.last.a, S.last.b, 'friendly')], ['New teams', 'btn alt', () => openPick('friendly')], ['Menu', 'btn alt', quitToMenu]);
  const box = $('rsBtns'); box.innerHTML = '';
  for (const [t, c, f] of btns) { const el = document.createElement('button'); el.className = c; el.textContent = t; el.onclick = f; box.appendChild(el); }
  show('sRes');
}
const RN = ['Quarter-final', 'Semi-final', 'Final'];
function matchBox(pr, res, me) {
  if (!pr) return '<div class="mb"><div class="mt">–</div><div class="mt">–</div></div>';
  const row = (t, g, w) => `<div class="mt${w ? ' w' : ''}${t === me ? ' me' : ''}"><span class="kc" style="background:${TEAMS[t].h[0]}"></span>${esc(TEAMS[t].c)}<b>${g ?? ''}</b></div>`;
  return `<div class="mb">${row(pr[0], res && res.ga, res && res.w === pr[0])}${row(pr[1], res && res.gb, res && res.w === pr[1])}${res && res.pens ? '<div class="pn">on pens</div>' : ''}</div>`;
}
function showCup() {
  const C = S.cup; if (!C) return quitToMenu();
  setHud(false); ambLevel(0);
  let h = '<div class="br">';
  for (let r = 0; r < 3; r++) {
    h += `<div class="col"><div class="rh">${['Quarter-finals', 'Semi-finals', 'Final'][r]}</div>`;
    for (let i = 0; i < [4, 2, 1][r]; i++) h += matchBox(C.rounds[r] && C.rounds[r][i], C.results[r] && C.results[r][i], C.me);
    h += '</div>';
  }
  h += `<div class="col"><div class="rh">Winner</div><div class="champ">${TROPHY}${C.champion >= 0 ? esc(TEAMS[C.champion].n) : '?'}</div></div></div>`;
  $('bracket').innerHTML = h;
  const go = $('cupGo');
  if (C.champion === C.me) { $('cupTitle').textContent = 'Champions!'; $('cupSub').textContent = `${TEAMS[C.me].n} win the cup. Wobbly legends.`; go.classList.add('hidden'); }
  else if (C.out) { $('cupTitle').textContent = 'Knocked out'; $('cupSub').textContent = `${TEAMS[C.me].n} are out. ${TEAMS[C.champion].n} went on to win it.`; go.classList.add('hidden'); }
  else { const o = cupMyMatch(); $('cupTitle').textContent = 'The cup'; $('cupSub').textContent = `${RN[C.r]}: ${TEAMS[C.me].n} v ${TEAMS[o].n}`; go.textContent = `Play the ${RN[C.r].toLowerCase()}`; go.classList.remove('hidden'); }
  show('sCup');
  if (C.champion === C.me) banner('CHAMPIONS!');
}
const pick = { mode: 'friendly', step: 1, mine: null, opp: null };
const SHIRT = 'M17 7 L10 10 L4 18 L10 23 L13 20 L13 42 L35 42 L35 20 L38 23 L44 18 L38 10 L31 7 Q24 12 17 7 Z';
function shirtSvg(k, id) {
  const s = k[0], tr = k[3], pat = k[4]; let p = '';
  if (pat === 1) p = [14, 21, 28, 35].map(x => `<rect x="${x}" y="0" width="3.5" height="48" fill="${tr}"/>`).join('');
  else if (pat === 2) p = [14, 22, 30, 38].map(y => `<rect x="0" y="${y}" width="48" height="4" fill="${tr}"/>`).join('');
  else if (pat === 3) { for (let y = 6; y < 44; y += 5) for (let x = 4; x < 46; x += 5) if (((x + y) / 5 | 0) % 2) p += `<rect x="${x}" y="${y}" width="5" height="5" fill="${tr}"/>`; }
  else if (pat === 4) p = `<path d="M8 12 L14 8 L40 40 L34 44 Z" fill="${tr}"/>`;
  else if (pat === 5) p = `<rect x="0" y="0" width="24" height="48" fill="${tr}"/>`;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="sc${id}"><path d="${SHIRT}"/></clipPath></defs><path d="${SHIRT}" fill="${s}"/><g clip-path="url(#sc${id})">${p}</g><path d="${SHIRT}" fill="none" stroke="#181A1F" stroke-width="2"/><path d="M19 8 Q24 13 29 8" fill="none" stroke="${tr}" stroke-width="2.2"/></svg>`;
}
function openPick(mode) { pick.mode = mode; pick.step = 1; pick.mine = null; pick.opp = null; renderPick(); show('sPick'); setHud(false); }
function renderPick() {
  const s2 = pick.step === 2, sel = s2 ? pick.opp : pick.mine;
  $('pkTitle').textContent = s2 ? 'Pick your opponent' : 'Pick your team';
  $('pkSub').textContent = pick.mode === 'cup' ? 'Win three knockout games to lift the cup.' : s2 ? `${TEAMS[pick.mine].n} will play…` : pick.mode === 'pens' ? 'Straight to a penalty shootout.' : 'A single match against the computer.';
  $('pkGrid').innerHTML = TEAMS.map((t, i) => `<button class="team${sel === i ? ' on' : ''}" data-i="${i}"${s2 && i === pick.mine ? ' disabled' : ''}>${shirtSvg(t.h, i)}<div>${esc(t.n)}</div><div class="stars" aria-label="${t.r} stars">${'★'.repeat(t.r)}${'☆'.repeat(5 - t.r)}</div></button>`).join('');
  $('pkSel').textContent = sel == null ? '' : TEAMS[sel].n;
  const go = $('pkGo'); go.disabled = sel == null;
  go.textContent = pick.mode === 'cup' ? 'Start the cup' : !s2 ? 'Next' : pick.mode === 'pens' ? 'Start shootout' : 'Kick off!';
}
function pickGo() {
  if (pick.step === 1) { if (pick.mine == null) return; if (pick.mode === 'cup') { startCup(pick.mine); return; } pick.step = 2; renderPick(); return; }
  if (pick.opp == null) return;
  if (pick.mode === 'pens') beginPens(pick.mine, pick.opp); else beginMatch(pick.mine, pick.opp, 'friendly');
}

// ---------- wiring ----------
$('logo').textContent = 'TURF SEVENS';
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { audioOn(); openPick(b.dataset.go); });
for (const [id, key] of [['segLen', 'len'], ['segDiff', 'diff']]) {
  $(id).querySelectorAll('button').forEach(b => b.onclick = () => {
    $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (key === 'len') S.lenSetting = +b.dataset.v; else S.diff = b.dataset.v;
    try { localStorage.setItem('jl-' + key, b.dataset.v); } catch (e) {}
  });
}
$('bCtl').onclick = () => openControls('sTitle');
$('psCtl').onclick = () => openControls('sPause');
$('ctlDone').onclick = closeControls;
$('ctlPresets').onclick = e => { const b = e.target.closest('button'); if (b) pickPreset(b.dataset.p); };
$('ctlGrid').onclick = e => {
  const b = e.target.closest('.kb'); if (!b || (e.detail === 0 && performance.now() - capturedAt < 400)) return;
  const a = b.dataset.a, i = +b.dataset.i;
  capture = capture && capture.a === a && capture.i === i ? null : { a, i };
  $('ctlMsg').textContent = capture ? 'Press the key you want. Esc cancels, Backspace clears it.' : '';
  renderControls();
  const nb = $('ctlGrid').querySelector(`.kb[data-a="${a}"][data-i="${i}"]`); if (nb) nb.focus();
};
$('sCtl').onclick = e => { if (capture && !e.target.closest('.kb')) { capture = null; $('ctlMsg').textContent = ''; renderControls(); } };
$('pkBack').onclick = () => { if (pick.step === 2) { pick.step = 1; pick.opp = null; renderPick(); } else show('sTitle'); };
$('pkGrid').onclick = e => { const b = e.target.closest('.team'); if (!b || b.disabled) return; const i = +b.dataset.i; if (pick.step === 2) pick.opp = i; else pick.mine = i; renderPick(); };
$('pkRand').onclick = () => { let i; do { i = Math.floor(Math.random() * TEAMS.length); } while (pick.step === 2 && i === pick.mine); if (pick.step === 2) pick.opp = i; else pick.mine = i; renderPick(); };
$('pkGo').onclick = pickGo;
$('cupGo').onclick = () => beginMatch(S.cup.me, cupMyMatch(), 'cup');
$('cupQuit').onclick = quitToMenu;
$('psResume').onclick = togglePause;
$('psRestart').onclick = () => { S.paused = false; const L = S.last; if (!L) return quitToMenu(); if (L.mode === 'pens') beginPens(L.a, L.b); else beginMatch(L.a, L.b, L.mode); };
$('psQuit').onclick = quitToMenu;
$('bPause').onclick = togglePause;
const sndIcon = () => { $('bSnd').innerHTML = muted ? ICON_OFF : ICON_ON; };
$('bSnd').onclick = () => { muted = !muted; sndIcon(); try { localStorage.setItem('jl-mute', muted ? '1' : '0'); } catch (e) {} audioOn(); ambLevel(inMatch() ? .05 : 0); focusGame(); };
sndIcon();

// ---------- start ----------
function boot(data) {
  try {
    const l = (data && data.len) || localStorage.getItem('jl-len'), d = (data && data.diff) || localStorage.getItem('jl-diff');
    if (l) { const b = $('segLen').querySelector(`[data-v="${+l}"]`); if (b) b.click(); }
    if (d && SKILL[d]) { const b = $('segDiff').querySelector(`[data-v="${d}"]`); if (b) b.click(); }
  } catch (e) {}
  if (data && data.cup && data.cup.rounds) S.cup = data.cup;
  if (data && data.ctl) { useControls(data.ctl); saveControls(); }
  refreshKeyText();
  try { build3D(); } catch (e) { GL.r = null; const t = document.querySelector('#sTitle .tag'); if (t) t.textContent = 'This game needs 3D graphics (WebGL), and this browser has them turned off.'; }
  resize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw3D);
  startDemo();
  show('sTitle');
  let last = performance.now(), acc = 0;
  const frame = t => {
    requestAnimationFrame(frame);
    let dt = (t - last) / 1000; last = t; if (!(dt > 0)) dt = 0; if (dt > .1) dt = .1;
    if (!S.paused) { acc += dt; let n = 0; while (acc >= DT && n < 5) { step(DT); acc -= DT; n++; } if (n === 5) acc = 0; }
    camTick(dt); render(); hudTick();
  };
  requestAnimationFrame(frame);
}
const HOT = window.claude && window.claude.hot;
if (HOT && HOT.snapshot) HOT.snapshot(() => ({ len: S.lenSetting, diff: S.diff, cup: S.cup, ctl: { preset: CTL.preset, custom: CTL.custom } }));
if (HOT && HOT.ready) HOT.ready(d => boot(d || {})); else boot((HOT && HOT.data) || {});
window.JL = { S, TEAMS, DT, PW, PH, SKILL, makeTeam, setupKickoff, startRestart, pickTarget, rollKick, rollTime, arriveSpeed, homePos, humanPass, humanThrough, passTo, interceptFor, cam, cv, ctx, PAL, FIG, body, poseOf, rigOf, setSt, knockDown, startSlide, startTackle, startDive, kick, placePlayer, KB: () => KB, CTL, keys, pressed, released, step, startMatch, startDemo, startPens, beginMatch, beginPens, startCup, cupMyMatch, showCup, render, camTick, GL, CAM3, scr, placeCam, openPick, quitToMenu,
  sim(sec) { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) step(DT); } };
})();
