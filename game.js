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

// ---------- palette: the only colours used for the pitch, the ground and the screens (look.css has the same ones; the names are from the first look) ----------
const PAL = {
  inkDark: '#1B3A66',        // navy: letters, outlines, the bars along the bottom
  paperCream: '#FFFFFF',     // white: pitch lines, posts, ball, buttons, light letters
  turfBase: '#56A84B',       // the grass
  turfStripe: '#4B9A43',     // its mowed stripes
  turfShadow: '#2F6E37',     // the ground round the pitch, the seats, flying bits of grass
  kitVermilion: '#E04836',   // red: red cards, a miss, too much power
  kitCobalt: '#2B5B84',      // deep blue: some of the fans
  ochreGold: '#FFD338',      // yellow: you, and whatever's picked
  terracottaWarm: '#2C66A8', // blue: the walls, a button under the mouse
  slateMist: '#A9BAC4',      // pale blue-grey: concrete, nets, what you can't press
  sky: '#9FD6F0'
};
// people and kits keep their own colours, whatever the screens look like
const KIT = { ink: '#23262E', white: '#FFFFFF', green: '#1B4D32', mid: '#257347', grass: '#2E8B57', red: '#E04836', blue: '#2B5B84', gold: '#F2B632', slate: '#8FA3B0', clay: '#C86D51', blond: '#D9A441' };

// ---------- the world (1 unit is roughly 3.5cm, so this is a full-size 104 x 67 m pitch) ----------
const PW = 2970, PH = 1920, CX = PW / 2, CY = PH / 2;
const GW = 208, GH = 70, GD = 56;
const BOX_D = 466, BOX_W = 1142, SIX_D = 156, SIX_W = 518, SPOT = 312, CIRC = 260;
const PR = 12, BR = 5.5, GRAV = 560, TILT = .72, ZH = .92, JUMP = Math.sqrt(560 / 760);
// run about 5.8 m/s, sprint about 8.9 m/s; players take a moment to get up to speed and to turn
const RUN = 166, SPRINT = 254, ACC = 900, DT = 1 / 60;
// how the ball slows down: rolling on grass (a steady drag plus air drag that grows with speed), and in the air
const ROLL_C = 38, ROLL_Q = 5.8e-4, AIR_K = .14;
// a struck shot flies under real gravity (half the game's, which keeps lofted passes and crosses snappy) and real air drag,
// which grows with the square of its speed, so it slows as it goes and drops a little at the end. A curled ball's bend fades slowly.
const SHOT_G = .5, SHOT_QD = 3.5e-4, SPIN_K = .35;
// the keeper's body, the same for every keeper (difficulty changes how well he reads and decides, not what he can physically do):
// v: fastest he can launch himself sideways; vz: hardest he can spring upwards; g: gravity on him in the air (real);
// load: the push-off; reach: fingertips from the hips at full stretch, sideways and upwards
// vt: the most take-off speed in all (a big spring upwards costs sideways reach)
// shots are struck SHOT_X times harder than real pace; keepers are quickened by the same factor (reactions, push-off, dive speed),
// so a save is exactly as likely as before. Their reach doesn't change.
const SHOT_X = 1.12;
const KD = { v: 190 * SHOT_X, vz: 185 * SHOT_X, vt: 215 * SHOT_X, g: 400 * SHOT_X * SHOT_X, load: .07 / SHOT_X, skid: 780, reach: 30, reachUp: 21, stand: 18 };
// shooting: a press of shoot shorter than TAP_MAX is a tap; a second tap within TAP_WIN makes it a power shot
const TAP_MAX = .2, TAP_WIN = .22, TAP_FIRE = .2;
// how long a hold takes to fill the power bar (seconds)
const CHARGE_FULL = .6;

// how the computer plays. Easy and Normal are slower, react later, press less and make more mistakes. 'team' is your own team-mates.
// on the ball: look: about how long he takes a touch and looks before he does anything; decide: seconds between decisions after that; misread: how far he
// misjudges whether a pass gets through (seconds); keep: how much better a pass has to be than keeping it; flair: how often he takes his man on;
// reach: how far he'll stretch for a pass meant for him; runs: how many forward runs at once; track: how well they run back and mark. settle: time to control the ball before shooting; react: delay before pressing a new ball carrier
// pressing: where and when they do it is pressBrain (its numbers are pr). The rest is how quick and how clean the man who goes to the ball is.
// sprintFrom: distance beyond which the presser sprints; contain: how far off the ball he waits; stepIn: how often (per second) he steps in to try
// to win it; still: how long you can stand still before he just comes and takes it; cover: how far behind him the second man stays (0: there isn't one)
// (pressLine is only your own team-mates: how far up the pitch they close down by themselves, as a fraction of the pitch)
// shooting: aim: how far shots stray (yours are .06); corner: how far inside the post they aim; need: how good a chance has to be before they
// shoot (they'd rather work it closer); judge: how badly they judge that; first: how often they hit a good one first time; touch: first-touch quality
// the keeper: kr reaction time (s); ke how far out (units) his first read of a shot is, typically; kt how fast that read sharpens (s);
// kp how far out of position he tends to be; kc how well he times committing (s); kg how often he guesses early; kd how often he
// pushes a save away to safety rather than back into play; catch the pace he can still hold; read how much of a curler's bend he sees
// help: how many team-mates come short for the man on the ball when he's pressed
// the keeper coming out: go how far from his goal he'll come (units); gh how often he hesitates; gj how badly he judges who gets there first (s);
// gs how good he is at taking it off somebody's feet; gb how long he takes to spread himself once he sees the shot coming (s); gf how often he brings a man down when he misses the ball
const SKILL = {
  easy:   { pr: { odds: .1, lost: .25, cd: 22, idle: 4.5, long: 11, line: .04, gap: 130 }, go: 300, gh: .45, gj: .2, gs: .58, gb: .3, gf: .3, far: 1, dare: .1, rest: 1.2, look: 1.1, decide: .5, misread: .11, flair: .3, reach: 38, runs: 2, track: .5,  keep: .022, settle: .7,  react: .42,  aim: .16,  corner: 42, need: .27, judge: .5, first: .12,  passErr: .055, powErr: .13, passVar: 75, tackle: 1.2,  tackleWin: .36, nick: .7,  slide: 0,   kr: .22, ke: 26, kt: .28, kp: 12, kc: .06, kg: .15, kd: .5, catch: 700, range: 530, speed: .915,  sprintFrom: 330, contain: 36, stepIn: .5,  still: .9, cover: 165, penGuess: .22, carrySprint: .45, touch: .85, smart: true, read: .35, help: 1 },
  normal: { pr: { odds: .3, lost: .5, cd: 15, idle: 3.5, long: 8.5, line: 0, gap: 90 }, go: 460, gh: .15, gj: .1, gs: .74, gb: .2, gf: .24, far: .6, dare: .25, rest: .85, look: .85, decide: .36, misread: .07, flair: .6, reach: 42, runs: 2, track: 1, keep: .022, settle: .5,  react: .28, aim: .11, corner: 25, need: .29, judge: .25, first: .45, passErr: .03,  powErr: .07,  passVar: 50, tackle: 2, tackleWin: .45, nick: 1.2,  slide: .15, kr: .19, ke: 18, kt: .21, kp: 5, kc: .03, kg: .05, kd: .75, catch: 750, range: 610, speed: .975,  sprintFrom: 200, contain: 28, stepIn: 1.15, still: .6, cover: 125, penGuess: .34, carrySprint: .65, touch: .95, smart: true, read: .5, help: 2 },
  hard:   { pr: { odds: .55, lost: .75, cd: 10, idle: 2.8, long: 7, line: -.02, gap: 62 }, go: 550, gh: .06, gj: .06, gs: .84, gb: .14, gf: .18, far: .3, dare: .5, rest: .6, look: .68, decide: .28, misread: .05, flair: .85, reach: 50, runs: 3, track: 1,  keep: .022, settle: .38, react: .2, aim: .09, corner: 21, need: .28, judge: .1, first: .75, passErr: .02,  powErr: .045, passVar: 28, tackle: 3, tackleWin: .6,  nick: 1.8, slide: .45, kr: .17, ke: 15, kt: .19, kp: 3, kc: .02, kg: .03, kd: .85, catch: 855, range: 690, speed: 1,    sprintFrom: 100, contain: 23, stepIn: 1.8, still: .35, cover: 95, penGuess: .44, carrySprint: .72, touch: 1, smart: true, read: .55, help: 2 },
  team:   { go: 510, gh: .08, gj: .07, gs: .82, gb: .15, gf: .18, far: .7, dare: .2, rest: .8, look: .85, decide: .35, misread: .08, flair: .35, reach: 36, runs: 2, track: 0,  keep: .022, settle: .45, react: .3,  aim: .08, corner: 27, need: .38, judge: .2, first: .4,  passErr: .03,  powErr: .07, passVar: 40, tackle: 1.8, tackleWin: .5,  nick: 1.1, slide: .2,  kr: .16, ke: 13, kt: .18, kp: 3, kc: .02, kg: .03, kd: .85, catch: 800, range: 620, speed: 1,    pressLine: .62, sprintFrom: 220, contain: 34, stepIn: 1,   still: 1e9, cover: 0, penGuess: .35, carrySprint: .5,  touch: 1, smart: true, read: .65, help: 2 }
};

// kits: [shirt, shorts, socks, trim, pattern]  pattern 0 plain, 1 stripes, 2 hoops, 3 checks, 4 sash, 5 halves
const TEAMS = (() => {
  const { ink, white: cream, green, red, blue, gold, slate } = KIT;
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
// every squad in squads.js is a team: the ones above take their kits and stars from it, the rest are added after them
(() => {
  const Q = window.TURF_SQUADS && TURF_SQUADS.T; if (!Q) return;
  const C = { Black: KIT.ink, Cream: KIT.white, Grass: KIT.grass, Green: KIT.mid, 'Dark green': KIT.green, Red: KIT.red, Blue: KIT.blue, Gold: KIT.gold, Clay: KIT.clay, Slate: KIT.slate };
  const P = ['Plain', 'Stripes', 'Hoops', 'Checks', 'Sash', 'Halves'], kit = k => k.map((c, i) => i < 4 ? C[c] || PAL.paperCream : Math.max(0, P.indexOf(c)));
  for (const c of Object.keys(Q).sort((a, b) => String(Q[a].n).localeCompare(String(Q[b].n)))) {
    const q = Q[c], t = { c, n: String(q.n), r: clamp(Math.round(+q.r) || 3, 1, 5), h: kit(q.h), a: kit(q.a), gk: C[q.gk] || KIT.gold }, old = TEAMS.find(o => o.c === c);
    if (old) Object.assign(old, t); else TEAMS.push(t);
  }
})();
// Formations: eleven spots each, keeper first. A new one only needs adding here: everything else goes by a spot's line and position, never
// by where it is in the list. x: how far up the pitch the spot is (0 own goal line, 1 the other), y: across the pitch (0 to 1)
// r: line (GK, D, M, F), p: position (GK, FB full back, CB centre back, WM wide midfield, CM centre mid, ST striker), n: shirt number
const FORMS = {
  '4-4-2': [
    { r: 'GK', p: 'GK', n: 1, x: .02, y: .5 },
    { r: 'D', p: 'FB', n: 3, x: .2, y: .12 }, { r: 'D', p: 'CB', n: 5, x: .17, y: .37 }, { r: 'D', p: 'CB', n: 6, x: .17, y: .63 }, { r: 'D', p: 'FB', n: 2, x: .2, y: .88 },
    { r: 'M', p: 'WM', n: 11, x: .43, y: .12 }, { r: 'M', p: 'CM', n: 8, x: .38, y: .38 }, { r: 'M', p: 'CM', n: 4, x: .38, y: .62 }, { r: 'M', p: 'WM', n: 7, x: .43, y: .88 },
    { r: 'F', p: 'ST', n: 9, x: .6, y: .42 }, { r: 'F', p: 'ST', n: 10, x: .62, y: .58 }
  ],
  // after a sending-off (these are never picked at the start)
  '4-4-1': [
    { r: 'GK', p: 'GK', n: 1, x: .02, y: .5 },
    { r: 'D', p: 'FB', n: 3, x: .2, y: .12 }, { r: 'D', p: 'CB', n: 5, x: .17, y: .37 }, { r: 'D', p: 'CB', n: 6, x: .17, y: .63 }, { r: 'D', p: 'FB', n: 2, x: .2, y: .88 },
    { r: 'M', p: 'WM', n: 11, x: .42, y: .13 }, { r: 'M', p: 'CM', n: 8, x: .38, y: .38 }, { r: 'M', p: 'CM', n: 4, x: .38, y: .62 }, { r: 'M', p: 'WM', n: 7, x: .42, y: .87 },
    { r: 'F', p: 'ST', n: 9, x: .61, y: .5 }
  ],
  '4-3-1': [
    { r: 'GK', p: 'GK', n: 1, x: .02, y: .5 },
    { r: 'D', p: 'FB', n: 3, x: .2, y: .14 }, { r: 'D', p: 'CB', n: 5, x: .17, y: .38 }, { r: 'D', p: 'CB', n: 6, x: .17, y: .62 }, { r: 'D', p: 'FB', n: 2, x: .2, y: .86 },
    { r: 'M', p: 'WM', n: 11, x: .41, y: .22 }, { r: 'M', p: 'CM', n: 8, x: .37, y: .5 }, { r: 'M', p: 'WM', n: 7, x: .41, y: .78 },
    { r: 'F', p: 'ST', n: 9, x: .61, y: .5 }
  ],
  '3-3-1': [
    { r: 'GK', p: 'GK', n: 1, x: .02, y: .5 },
    { r: 'D', p: 'CB', n: 3, x: .18, y: .22 }, { r: 'D', p: 'CB', n: 5, x: .17, y: .5 }, { r: 'D', p: 'CB', n: 2, x: .18, y: .78 },
    { r: 'M', p: 'WM', n: 11, x: .4, y: .2 }, { r: 'M', p: 'CM', n: 8, x: .37, y: .5 }, { r: 'M', p: 'WM', n: 7, x: .4, y: .8 },
    { r: 'F', p: 'ST', n: 9, x: .6, y: .5 }
  ],
  '3-2-1': [
    { r: 'GK', p: 'GK', n: 1, x: .02, y: .5 },
    { r: 'D', p: 'CB', n: 3, x: .18, y: .24 }, { r: 'D', p: 'CB', n: 5, x: .17, y: .5 }, { r: 'D', p: 'CB', n: 2, x: .18, y: .76 },
    { r: 'M', p: 'CM', n: 8, x: .38, y: .33 }, { r: 'M', p: 'CM', n: 4, x: .38, y: .67 },
    { r: 'F', p: 'ST', n: 9, x: .6, y: .5 }
  ]
};
// from its deepest outfield spot to its furthest forward one: the block stretches and squeezes between them
const formSpan = F => { const xs = F.filter(f => f.r !== 'GK').map(f => f.x), lo = Math.min(...xs); return { lo, len: Math.round((Math.max(...xs) - lo) * 1e6) / 1e6 || 1 }; };
const PEN_ORDER = ['ST', 'CM', 'WM', 'CB', 'FB', 'GK'];
const POS_SPD = { GK: .95, CB: .96, FB: 1.02, CM: .99, WM: 1.03, ST: 1.01 };
// where the attacking team stands for its corners: [distance up the pitch, offset across from the middle; minus is the near post side]
const CORNER_SLOTS = [[PW - 110, -70], [PW - 150, 45], [PW - 235, -15], [PW - 300, 95], [PW - 290, -125], [PW - BOX_D - 70, 10]];
// skin tones (people have their own colours): light to deep, picked from the reference sheet
const SKINS = ['#D9A07A', '#C08A5C', '#A86E4A', '#8A5A3C', '#6E4530', '#563626'];
const HAIRS = [KIT.ink, KIT.ink, '#3B2A1E', '#3B2A1E', KIT.blond, '#C98B3A'];
// how a player from squads.js looks: skin 1 (palest) to 8 (darkest), hair colours, and which shape each hairstyle is drawn with (-1 none, 0 to 2 the caps in model.js, 3 up HAIRSHAPE)
const TONES = ['#F0CDB2', '#E5B692', ...SKINS];
const HCOLS = { 'Black': KIT.ink, 'Dark brown': SKINS[5], 'Light brown': SKINS[3], 'Blonde': KIT.blond, 'Ginger': KIT.clay, 'Grey': KIT.slate, 'Bleached': '#F4EFE2' };
const HAIRDO = { 'Bald': -1, 'Crop': 0, 'Side part': 0, 'Slick back': 0, 'Short curls': 2, 'Twists': 2, 'Buzz cut': 3, 'Shaved': 3, 'Cornrows': 3, 'Fade': 4, 'Curly top fade': 5, 'Quiff': 6, 'Messy medium': 7, 'Curtains': 7, 'Long': 8, 'Small afro': 9, 'Big afro': 10, 'High top': 11, 'Mohawk': 12, 'Long dreads': 13, 'Top knot': 14, 'Man bun': 15, 'Ponytail': 16, 'Receding': 17 };
function lookLike(p, e) {
  if (TONES[e.skin - 1]) p.skin = TONES[e.skin - 1];
  if (HCOLS[e.hcol]) p.hair = HCOLS[e.hcol];
  if (e.hair in HAIRDO) p.hs = HAIRDO[e.hair];
  p.beard = Math.max(0, ['None', 'Stubble', 'Short beard', 'Goatee', 'Full beard', 'Moustache', 'Long beard'].indexOf(e.face)); p.band = !!e.band; p.girth = e.build === 'Strong' ? .32 : e.build === 'Slim' ? -.26 : 0;
}

const S = { phase: 'menu', demo: true, mode: 'demo', teams: [], players: [], ball: null, human: -1, clock: 0, half: 1,
  matchLen: 360, lenSetting: 360, possTeam: -1, diff: 'normal', phaseT: 0, firstKick: 0, restart: null, celebrate: null, goals: [], gone: [], short: -1, forfeit: -1,
  now: 0, paused: false, pens: null, last: null, ftPens: false, recorded: false, hintOn: true, stats: {} };
const cam = { x: CX, y: CY, zoom: 1, shake: 0 };
const PARTS = [], PRED = [];
const newStats = () => ({ goals: 0, shots: 0, finesse: 0, power: 0, passes: 0, throws: 0, corners: 0, goalkicks: 0, saves: 0, tackles: 0, lofts: 0, nicks: 0, heavy: 0, fouls: 0, blocks: 0 });

// attack frame: a = distance from a team's own goal line
const toA = (T, x) => T.dir === 1 ? x : PW - x;
const fromA = (T, a) => T.dir === 1 ? a : PW - a;
const oppGoalX = T => T.dir === 1 ? PW : 0;
const ownGoalX = T => T.dir === 1 ? 0 : PW;
const inOwnBox = (T, x, y) => { const a = toA(T, x); return a > -20 && a < BOX_D && Math.abs(y - CY) < BOX_W / 2; };

// ---------- input ----------
const keys = {}, pressed = {}, released = {};
const ACTIONS = [['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'], ['pass', 'Pass'], ['shoot', 'Shoot / slide'],
  ['sprint', 'Sprint (tap)'], ['tac', 'Tactics']];   // (three buttons, and the key for tactics. The chip and the through ball are still in the code, with no key: add 'chip' or 'thru' here and in PRESETS to bring one back)
const PRESETS = {
  classic: { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], pass: ['KeyM', null], shoot: ['KeyJ', null], sprint: ['KeyP', 'KeyO'], tac: ['KeyT', null] },
  arrows: { up: ['ArrowUp', null], down: ['ArrowDown', null], left: ['ArrowLeft', null], right: ['ArrowRight', null], pass: ['KeyS', null], shoot: ['KeyD', null], sprint: ['KeyE', 'KeyF'], tac: ['KeyT', null] }   // (not Shift: tapping it brings up Windows' Sticky Keys)
};
const PRESET_TEXT = {
  classic: 'Click any key to change it. Tap shoot twice for a power shot, or once to chip a keeper off his line. The faster you tap sprint, the faster you run. Without the ball, push a direction to get the player who can run at it that way.',
  arrows: 'Click any key to change it. Tap shoot twice for a power shot, or once to chip a keeper off his line. The faster you tap sprint, the faster you run. Without the ball, push a direction to get the player who can run at it that way.',
  custom: 'Your own keys. Click any key to change it. Esc (pause) and H (hide the tips) always stay the same.'
};
const CTL = { preset: 'classic', custom: null };
let KB = {}, GAME_KEYS = new Set(), capture = null;
const cloneKeys = k => { const o = {}; for (const [a] of ACTIONS) o[a] = [(k[a] && k[a][0]) || null, (k[a] && k[a][1]) || null]; return o; };
function cleanKeys(k) { if (!k || typeof k !== 'object') return null; const o = {}; for (const [a] of ACTIONS) { const v = Array.isArray(k[a]) ? k[a] : []; o[a] = [0, 1].map(i => typeof v[i] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v[i]) ? v[i] : null); } return o; }
function applyKeys(k) { KB = cloneKeys(k); GAME_KEYS = new Set(Object.values(KB).flat().filter(Boolean).concat(['Space'])); }
function useControls(c) {
  CTL.preset = c && (c.preset === 'custom' || PRESETS[c.preset]) ? c.preset : 'classic';
  CTL.custom = cleanKeys(c && c.custom);
  if (CTL.custom && !c.custom.tac && !Object.values(CTL.custom).flat().includes('KeyT')) CTL.custom.tac[0] = 'KeyT';   // (your own keys, from before there was one for tactics)
  if (CTL.preset === 'custom' && !CTL.custom) CTL.preset = 'classic';
  applyKeys(CTL.preset === 'custom' ? CTL.custom : PRESETS[CTL.preset]);
}
function saveControls() { try { localStorage.setItem('jl-keys', JSON.stringify(CTL)); } catch (e) {} }
try { useControls(JSON.parse(localStorage.getItem('jl-keys') || 'null')); } catch (e) { useControls(null); }
const KEYNAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', Space: 'Space', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Backslash: '#', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down' };
function keyName(c) { if (!c) return '–'; if (KEYNAMES[c]) return KEYNAMES[c]; if (/^Key[A-Z]$/.test(c)) return c.slice(3); if (/^Digit\d$/.test(c)) return c.slice(5); if (/^Numpad\d$/.test(c)) return 'Num ' + c.slice(6); return c; }
const down = a => !!KB[a] && KB[a].some(c => c && keys[c]) || !!keys['T_' + a];     // (T_: the buttons on a touch screen)
const hit = a => !!KB[a] && KB[a].some(c => c && pressed[c]) || !!pressed['T_' + a];
function inputVec() { if (TCH.x || TCH.y) return { x: TCH.x, y: TCH.y }; let x = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), y = (down('down') ? 1 : 0) - (down('up') ? 1 : 0); if (x && y) { x *= .7071; y *= .7071; } return { x, y }; }
// ---------- touch ----------
// On a phone or tablet: a stick that appears under the left thumb, buttons on the right. The stick is a direction, not a speed, like the keys.
// It's on from the start if a finger's the main pointer, or from the first touch; a playing key turns it off again.
const TCH = { on: false, x: 0, y: 0, id: null, bx: 0, by: 0, dir: null, n: 0, shown: false, hidAt: -9, g: null };
// has the direction really changed? (a thumb's never quite still)
const newDir = (a, b) => !(a.x || a.y) !== !(b.x || b.y) || !!(a.x || a.y) && a.x * b.x + a.y * b.y < .87;
const isTouch = e => e.pointerType === 'touch' || e.pointerType === 'pen' && TCH.on;
function touchMode(on) { if (TCH.on === on) return; TCH.on = on; document.body.classList.toggle('touch', on); if (!on) touchDrop(); setHint(); }
function touchDrop() { TCH.x = TCH.y = 0; TCH.id = TCH.dir = null; $('tKnob').parentNode.classList.add('hidden'); for (const k in keys) if (k.startsWith('T_')) keys[k] = false; for (const b of document.querySelectorAll('#tBtns button')) b.classList.remove('dn'); }
function stickTo(e) {
  const dx = e.clientX - TCH.bx, dy = e.clientY - TCH.by, d = Math.hypot(dx, dy), R = 46;
  $('tKnob').style.transform = `translate(${d > R ? dx / d * R : dx}px,${d > R ? dy / d * R : dy}px)`;
  if (d < 11) { TCH.x = TCH.y = 0; TCH.dir = null; return; }
  if (d > R * 1.6) { TCH.bx += dx * (1 - R * 1.6 / d); TCH.by += dy * (1 - R * 1.6 / d); const b = $('tKnob').parentNode; b.style.left = TCH.bx + 'px'; b.style.top = TCH.by + 'px'; }   // (it comes along if the thumb runs away)
  TCH.x = dx / d; TCH.y = dy / d;
  if (!TCH.dir || TCH.x * TCH.dir.x + TCH.y * TCH.dir.y < .77) { TCH.dir = { x: TCH.x, y: TCH.y }; TCH.n++; }
}
function touchWire() {
  const Z = $('tStick'), base = $('tKnob').parentNode;
  Z.addEventListener('pointerdown', e => { if (TCH.id != null) return; e.preventDefault(); TCH.id = e.pointerId; TCH.bx = e.clientX; TCH.by = e.clientY; base.style.left = TCH.bx + 'px'; base.style.top = TCH.by + 'px'; base.classList.remove('hidden'); try { Z.setPointerCapture(e.pointerId); } catch (x) {} stickTo(e); });
  Z.addEventListener('pointermove', e => { if (e.pointerId === TCH.id) stickTo(e); });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) Z.addEventListener(k, e => { if (e.pointerId === TCH.id) { TCH.id = TCH.dir = null; TCH.x = TCH.y = 0; base.classList.add('hidden'); } });
  for (const b of document.querySelectorAll('#tBtns button')) {
    const c = 'T_' + b.dataset.a; b.tabIndex = -1;
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} pressed[c] = keys[c] = true; b.classList.add('dn'); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { keys[c] = false; b.classList.remove('dn'); });
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchMode(true); }, true);
  addEventListener('contextmenu', e => { if (TCH.on) e.preventDefault(); });
  // a call comes in, or they look at something else: it waits
  document.addEventListener('visibilitychange', () => { if (!TCH.on) return; if (document.hidden) { touchDrop(); if (inMatch() && (!S.paused || TQ.hold > 0)) togglePause(); if (AC) AC.suspend(); } else if (AC) AC.resume(); });
  for (const b of document.querySelectorAll('.fsb')) { b.classList.toggle('hidden', !document.fullscreenEnabled); b.onclick = () => { const D = document; if (D.fullscreenElement) D.exitFullscreen().catch(() => {}); else D.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); }; }
  if (matchMedia('(pointer: coarse)').matches) touchMode(true);
}
const sceneOn = () => fsOn() || cineShown() || freeOn() || celOn() || endOn() || gsOn() || replayOn();
function touchTick() {
  if (!TCH.on && !TCH.shown) return;
  const sc = sceneOn(), on = TCH.on && !S.demo && (!S.paused || TQ.hold > 0) && S.human >= 0 && !sc && !fpOn() && ['kickoff', 'play', 'restart', 'goal'].includes(S.phase);
  if (sc !== TCH.sc) { TCH.sc = sc; if (sc) TCH.hidAt = performance.now(); }
  if (on !== TCH.shown) { TCH.shown = on; $('touch').classList.toggle('hidden', !on); if (!on) touchDrop(); }
  if (on) { const o = S.ball && S.ball.owner, t = o && o.team.idx !== S.human ? 'Slide' : 'Shoot', b = $('tShoot'); if (b.textContent !== t) b.textContent = t; }
}
// a thumb still going from the match doesn't skip the scene
const skipTap = e => !isTouch(e) || performance.now() - TCH.hidAt > 700;
// In goal: the gloves go as the finger goes, from where they are, so your hand's not in front of them
function gloveDrag(e, start) {
  const P = penP() || cam.pP, g = P && P.fp; if (!g) return;
  if (start || !TCH.g) { const q = fpProj(-(g.ty - CY) * P.s, g.tz); TCH.g = { x: e.clientX, y: e.clientY, X: (q[0] + 1) / 2 * W, Y: (1 - q[1]) / 2 * H, id: e.pointerId }; if (start) return; }
  if (e.pointerId !== TCH.g.id) return; const k = Math.max(1.5, W / 560);
  PTR.x = clamp(TCH.g.X + (e.clientX - TCH.g.x) * k, 0, W); PTR.y = clamp(TCH.g.Y + (e.clientY - TCH.g.y) * k, 0, H); PTR.mv = true;
}
function clearEdges() { PTR.hit = false; for (const k in pressed) delete pressed[k]; for (const k in released) delete released[k]; }
const inMatch = () => !S.demo && ['kickoff', 'play', 'restart', 'goal', 'half', 'ft', 'pens'].includes(S.phase);
addEventListener('keydown', e => {
  if (capture) { e.preventDefault(); captureKey(e); return; }
  // Space or Enter (freshly pressed) skips the goal-kick scene, and goes no further; the playing keys don't, as they're often down when the ball goes out
  if (SKIP_KEYS.includes(e.code) && !e.repeat && !S.paused && (fsSkip() || cineShown() && seqSkip() || freeSkip() || celSkip() || endSkip() || gsSkip())) { e.preventDefault(); return; }
  if (e.code === 'Escape' && !$('sCtl').classList.contains('hidden')) { closeControls(); return; }
  if (e.code === 'Escape' && !$('sSet').classList.contains('hidden')) { closeSettings(); return; }
  const tac = KB.tac.includes(e.code) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey;
  if (CU.part === 'tactics' && (e.code === 'Escape' || tac && !SKIP_KEYS.includes(e.code))) { cuTacDone(); return; }
  if (TCH.on && GAME_KEYS.has(e.code)) touchMode(false);
  if (GAME_KEYS.has(e.code) && inMatch() && !S.paused) e.preventDefault();   // (paused, Space presses the menu buttons)
  if (!keys[e.code]) pressed[e.code] = true;
  keys[e.code] = true;
  if (e.code === 'Escape') togglePause();
  else if (e.code === 'KeyH' && inMatch()) toggleHint();
  else if (tac && SCREENS.every(s => s === 'sPause' || $(s).classList.contains('hidden'))) cuTacAsk();
});
const SKIP_KEYS = ['Space', 'Enter', 'NumpadEnter'];
const cineShown = () => !!(S.restart && S.restart.cine && S.phase === 'restart' && (cam.cw || 0) > .05 && S.restart.stage !== 'ready');
addEventListener('pointerdown', e => { if (!S.paused && skipTap(e) && (fsOn() || cineShown() || freeOn() || celOn() || endOn() || gsSkipOn()) && !(e.target.closest && e.target.closest('button, .scr, a, input, #touch'))) { if (fsOn()) fsSkip(); else if (!(cineShown() && seqSkip())) freeSkip() || celSkip() || endSkip() || gsSkip(); } });
addEventListener('pointerdown', e => { if (penMine() && !fsOn() && !S.paused && !(e.target.closest && e.target.closest('button, .scr, a, input'))) PTR.hit = PTR.down = true; });
for (const k of ['pointermove', 'pointerdown']) addEventListener(k, e => { if (isTouch(e) && fpOn()) { gloveDrag(e, k === 'pointerdown'); return; } PTR.x = e.clientX; PTR.y = e.clientY; PTR.mv = true; });
for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { PTR.down = false; TCH.g = null; });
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
    AMB = AC.createGain(); AMB.gain.value = 0; s.connect(f); f.connect(AMB); AMB.connect(MG); s.start(); crowdWire();
  } catch (e) { AC = null; }
}
let ambV = 0;
function ambLevel(v) { ambV = v; if (AMB && AC) AMB.gain.setTargetAtTime(muted || CRW.on ? 0 : v, AC.currentTime, .5); }   // (once the crowd below's been mixed, it takes over)
function envG(t, a, peak, d) { const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(MG); return g; }
function tone(type, f0, f1, d, v) { const t = AC.currentTime, o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(envG(t, .005, v, d)); o.start(t); o.stop(t + d + .05); }
function hiss(d, v, freq, q) { const t = AC.currentTime, s = AC.createBufferSource(); s.buffer = NB; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; s.connect(f); f.connect(envG(t, .02, v, d)); s.start(t, Math.random()); s.stop(t + d + .1); }
function wobbleTone(f, lfo, depth, d, v, type) { const t = AC.currentTime, o = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f; l.frequency.value = lfo; lg.gain.value = depth; l.connect(lg); lg.connect(o.frequency); o.connect(envG(t, .01, v, d)); o.start(t); l.start(t); o.stop(t + d + .05); l.stop(t + d + .05); }
// ball on the frame: the thump of the ball, a short knock, and the ring of a hollow metal tube. Its tones are those of a
// struck bar (1 : 2.76 : 5.40 : 8.93 : 13.3), not a chord; the high ones die first, and a harder hit is a brighter one
function clang(v) {
  const t = AC.currentTime, f0 = 148 * (.95 + Math.random() * .1);
  const ring = (f, d, a) => { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .002); g.gain.setTargetAtTime(0, t + .002, d); o.connect(g); g.connect(MG); o.start(t); o.stop(t + d * 7); };
  for (const [r, d, a, hard] of [[1, .09, .3, 0], [2.757, .2, .3, 0], [5.404, .15, .2, .3], [8.933, .085, .13, .7], [13.34, .045, .08, 1]]) {
    const k = a * v * Math.pow(v, hard); ring(f0 * r, d, k * .7); ring(f0 * r * 1.006, d * .8, k * .3);   // (a pair a hair apart: the shimmer)
  }
  tone('sine', 170, 65, .09, .5 * v);
  const s = AC.createBufferSource(), lp = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = NB; lp.type = 'lowpass'; lp.frequency.value = 900 + 2600 * v;
  g.gain.setValueAtTime(.4 * v, t); g.gain.setTargetAtTime(0, t, .007); s.connect(lp); lp.connect(g); g.connect(MG); s.start(t, Math.random()); s.stop(t + .08);
}
function sfx(n, v = 1) {
  if (!AC || muted || S.demo) return;
  try {
    switch (n) {
      case 'pass': tone('sine', 190, 70, .09, .45 * v); hiss(.03, .12 * v, 2200, 1); break;
      case 'shot': tone('sine', 150, 45, .16, .8 * v); hiss(.05, .3 * v, 1500, .8); break;
      case 'chip': tone('sine', 240, 90, .11, .45 * v); break;
      case 'head': tone('triangle', 320, 150, .08, .35 * v); break;
      case 'touch': tone('sine', 140, 70, .07, .6 * v); hiss(.04, .3 * v, 900, .8); break;
      case 'thud': tone('sine', 120, 60, .07, .3 * v); break;
      case 'post': clang(v); break;
      case 'catch': hiss(.07, .3 * v, 600, 1); tone('sine', 160, 90, .06, .3 * v); break;
      case 'parry': tone('sine', 210, 80, .09, .5 * v); hiss(.05, .25 * v, 900, 1); break;
      case 'tackle': hiss(.13, .32 * v, 700, .7); break;
      case 'fall': tone('sine', 120, 55, .14, .5 * v); hiss(.09, .22 * v, 500, .8); break;
      case 'whistle': wobbleTone(2650, 34, 90, .32 * v, .12, 'square'); break;
      case 'goal': if (CRW.clips) break; hiss(2.6, .5, 900, .6); hiss(2.2, .22, 2400, .8); break;
      case 'tick': tone('sine', 520, 380, .05, .18 * v); break;
      case 'heart': tone('sine', 62, 38, .13, .75 * v); setTimeout(() => { try { tone('sine', 52, 34, .15, .5 * v); } catch (e) {} }, 170); break;
      case 'ooh': if (CRW.clips) break; hiss(1.2, .3, 480, .7); break;
      case 'smack': tone('sine', 130, 36, .22, .95 * v); tone('triangle', 420, 120, .05, .35 * v); hiss(.045, .55 * v, 1900, .7); hiss(.16, .2 * v, 420, .8); break;
      case 'boom': tone('sine', 105, 30, .32, .9 * v); tone('sine', 185, 50, .14, .75 * v); hiss(.06, .35 * v, 1500, .8); break;
      case 'step': tone('sine', 95, 48, .06, .32 * v); hiss(.035, .1 * v, 1300, .8); break;
    }
  } catch (e) {}
}
// ----- the crowd -----
// Hundreds of made-up voices (a buzz, vowels, a rise or a fall), clapping, whistles, a drum and the echo of the ground, mixed once in the background when
// the menu first comes up. bed: the noise they make all the time, turned up and down by crowdMood. The rest are played on top, by crowdSay in a match and
// by penNoise at a penalty: roar, groan, gasp, ooh, boo, cheer, clap, chant, claps.
const CRW = { bus: null, bed: null, lp: null, one: null, clips: null, lv: -1, f: 0, on: false, up: 1.8, lift: 0, hush: 0 };
const VOWEL = { ah: [[760, 7, 1], [1180, 8, .7], [2600, 9, .3]], oh: [[480, 6, 1], [860, 8, .6], [2500, 9, .12]], eh: [[580, 7, 1], [1750, 9, .55], [2550, 9, .3]], oo: [[330, 6, 1], [720, 8, .42], [2300, 9, .07]] };
async function crowdClip(dur, build) {
  const R = 24000, C = new OfflineAudioContext(2, Math.ceil(dur * R), R), out = C.createGain(), wet = C.createGain(), cv = C.createConvolver(), ir = C.createBuffer(2, R * 1.7, R), nb = C.createBuffer(1, R * 2, R);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 3.4) * Math.min(1, t / .03); } }
  { const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  cv.buffer = ir; wet.gain.value = .55; out.connect(C.destination); out.connect(cv); cv.connect(wet); wet.connect(C.destination);
  // a block of the stand: everyone in it goes through the same few mouths
  const block = (v, pan) => { const i = C.createGain(), p = C.createStereoPanner(), s = rnd(.9, 1.16); p.pan.value = pan; for (const [f, q, a] of VOWEL[v]) { const b = C.createBiquadFilter(), g = C.createGain(); b.type = 'bandpass'; b.frequency.value = f * s; b.Q.value = q * .55; g.gain.value = a; i.connect(b); b.connect(g); g.connect(p); } p.connect(out); return i; };
  const blocks = (vs, n) => Array.from({ length: n }, (_, i) => block(vs[i % vs.length], -.9 + 1.8 * i / (n - 1)));
  // one voice: from t for d seconds, its pitch following the shape in bend
  const voice = (to, t, d, v, bend, f = Math.random() < .28 ? rnd(230, 400) : rnd(105, 215)) => {
    if (t + d > dur) d = dur - t; if (d < .05) return; const o = C.createOscillator(), g = C.createGain(), n = 12, P = new Float32Array(n), G = new Float32Array(n);
    for (let i = 0; i < n; i++) { const u = i / (n - 1), k = u * (bend.length - 1), a = Math.floor(k); P[i] = f * lerp(bend[a], bend[Math.min(a + 1, bend.length - 1)], k - a) * rnd(.975, 1.025); G[i] = v * Math.min(1, u * d / .1) * Math.min(1, (1 - u) / .4) * rnd(.75, 1); }
    G[0] = G[n - 1] = 0; o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(P, t, d); g.gain.setValueCurveAtTime(G, t, d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d);
  };
  // breath and distance: noise, louder and quieter as in pts [time, level]
  const air = (f, q, pts) => { const s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(pts[0][1], 0); for (const [t, v] of pts.slice(1)) g.gain.linearRampToValueAtTime(v, t); s.connect(b); b.connect(g); g.connect(out); s.start(0, Math.random()); return b; };
  const claps = (n, when, v) => { const B = C.createBuffer(2, Math.ceil(dur * R), R), L = B.getChannelData(0), Q = B.getChannelData(1); for (let i = 0; i < n; i++) { const a = Math.floor(when() * R), p = Math.random(), k = v * rnd(.3, 1), dc = rnd(60, 130); let y = 0; for (let j = 0; j < 420 && a + j < L.length; j++) { y = y * .45 + (Math.random() * 2 - 1) * .55; const x = y * k * Math.exp(-j / dc); L[a + j] += x * (1 - p); Q[a + j] += x * p; } } const s = C.createBufferSource(); s.buffer = B; s.connect(out); s.start(0); };
  const whistle = (t, v) => { const o = C.createOscillator(), g = C.createGain(), p = C.createStereoPanner(), f = rnd(1900, 2900), d = rnd(.25, .7); p.pan.value = rnd(-.9, .9); o.frequency.setValueAtTime(f * .8, t); o.frequency.linearRampToValueAtTime(f, t + d * .3); o.frequency.linearRampToValueAtTime(f * rnd(.8, 1.1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .04); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(p); p.connect(out); o.start(t); o.stop(t + d); };
  // a big drum somewhere in the stand
  const drum = (t, v) => { const o = C.createOscillator(), g = C.createGain(); o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(54, t + .16); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.001, t + .34); o.connect(g); g.connect(out); o.start(t); o.stop(t + .36); };
  build({ blocks, voice, air, claps, whistle, drum });
  const B = await C.startRendering(); let m = 0; for (let c = 0; c < 2; c++) { const d = B.getChannelData(c); for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); }
  for (let c = 0; c < 2; c++) { const d = B.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .9 / (m || 1); }
  return B;
}
// (the mixing's done while the menu's up; crowdWire plugs it in once there's sound to plug it into)
async function crowdMake() {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const bed = await crowdClip(9, k => {     // talking, shouting out, a whistle here and there
    const b = k.blocks(['oh', 'eh', 'ah'], 9);
    for (let i = 0; i < 430; i++) k.voice(pick(b), rnd(0, 8.7), rnd(.12, .45), rnd(.05, .16), [rnd(.9, 1.1), rnd(.95, 1.25), rnd(.8, 1)]);
    for (let i = 0; i < 26; i++) k.voice(pick(b), rnd(0, 8), rnd(.5, 1), rnd(.16, .3), [1.1, 1.5, 1.2]);
    k.air(520, .5, [[0, .16], [9, .16]]); k.air(1300, .6, [[0, .05], [9, .05]]); k.claps(130, () => rnd(0, 8.9), .12); for (let i = 0; i < 5; i++) k.whistle(rnd(.3, 8), .035);
  });
  { const n = bed.sampleRate, L = bed.length - n; for (let c = 0; c < 2; c++) { const d = bed.getChannelData(c); for (let i = 0; i < n; i++) { const u = i / n; d[i] = d[i] * Math.sqrt(u) + d[L + i] * Math.sqrt(1 - u); } } CRW.loop = L / n; }   // (its end melts into its start, so it goes round without a join)
  // the whole ground at once: everybody's up within a third of a second, then it rolls on
  const roar = await crowdClip(7, k => {
    const b = k.blocks(['ah', 'eh', 'ah', 'oh'], 12);
    for (let i = 0; i < 190; i++) k.voice(pick(b), Math.pow(Math.random(), 2.4) * .32, rnd(1.1, 3), rnd(.2, .4), [rnd(.8, .95), 1.45, 1.55, 1.4, 1.1]);
    for (let i = 0; i < 230; i++) { const t = .7 + Math.pow(Math.random(), 1.4) * 5; k.voice(pick(b), t, rnd(.4, 1.3), rnd(.12, .26) * (1 - t / 8.5), [1.1, 1.6, 1.45, 1.1]); }
    k.air(700, .5, [[0, 0], [.05, .8], [.2, 1.1], [2, .75], [4, .4], [7, 0]]); k.air(1700, .6, [[0, 0], [.06, .2], [.25, .26], [2, .16], [4.5, .06], [7, 0]]); k.air(150, .5, [[0, 0], [.08, 1.5], [1.5, 1], [4, .3], [7, 0]]);
    k.claps(1900, () => .5 + Math.pow(Math.random(), .9) * 6, .17); for (let i = 0; i < 12; i++) k.whistle(rnd(.6, 5.5), .05);
  });
  const groan = await crowdClip(3.6, k => {
    const b = k.blocks(['oh', 'oh', 'ah'], 9);
    for (let i = 0; i < 170; i++) k.voice(pick(b), Math.random() * .28, rnd(.9, 2.2), rnd(.12, .28), [1.15, 1.2, 1, .82, .7]);
    k.air(480, .6, [[0, 0], [.2, .5], [.9, .3], [3.4, 0]]); for (let i = 0; i < 30; i++) k.voice(pick(b), rnd(1.4, 2.6), rnd(.3, .7), rnd(.05, .12), [1, 1.2, .9]);
  });
  const gasp = await crowdClip(1.3, k => {    // everyone breathes in
    const f = k.air(1000, .9, [[0, 0], [.28, .8], [.4, .1], [1.2, 0]]); f.frequency.setValueAtTime(600, 0); f.frequency.linearRampToValueAtTime(1700, .32);
    const b = k.blocks(['oh', 'ah'], 7); for (let i = 0; i < 45; i++) k.voice(pick(b), rnd(.02, .2), rnd(.15, .4), rnd(.03, .08), [1, 1.35, 1.3]);
  });
  // so close: up it goes, and down again
  const ooh = await crowdClip(2.6, k => {
    const b = k.blocks(['oo', 'oh', 'oh'], 10);
    for (let i = 0; i < 170; i++) k.voice(pick(b), Math.pow(Math.random(), 1.5) * .2, rnd(1, 2), rnd(.16, .32), [.86, 1.25, 1.34, 1.2, .95, .78]);
    k.air(420, .6, [[0, 0], [.12, .5], [.5, .55], [2.4, 0]]); k.air(1200, .6, [[0, 0], [.15, .16], [1.8, 0]]);
  });
  const boo = await crowdClip(4.8, k => {
    const b = k.blocks(['oo', 'oo', 'oh'], 10);
    for (let i = 0; i < 190; i++) k.voice(pick(b), Math.pow(Math.random(), 1.2) * 2.5, rnd(1.2, 2.4), rnd(.16, .32), [.98, 1.04, 1, .93, .84], Math.random() < .2 ? rnd(200, 290) : rnd(95, 165));
    k.air(300, .6, [[0, 0], [.5, .5], [3, .4], [4.7, 0]]); for (let i = 0; i < 26; i++) k.whistle(rnd(.1, 3.9), .07);
  });
  const cheer = await crowdClip(3, k => {
    const b = k.blocks(['eh', 'ah', 'eh'], 10);
    for (let i = 0; i < 130; i++) k.voice(pick(b), Math.pow(Math.random(), 1.6) * .7, rnd(.5, 1.5), rnd(.14, .3), [.95, 1.35, 1.4, 1.15]);
    k.air(800, .5, [[0, 0], [.12, .4], [.6, .4], [2.9, 0]]); k.claps(760, () => .25 + Math.random() * 2.4, .2); for (let i = 0; i < 5; i++) k.whistle(rnd(.3, 2), .05);
  });
  const clap = await crowdClip(4, k => { const b = k.blocks(['eh', 'ah'], 7); k.claps(2100, () => { const u = Math.random(); return 3.8 * (u < .5 ? u * .8 : .4 + (u - .5) * 1.15); }, .3); for (let i = 0; i < 24; i++) k.voice(pick(b), rnd(.1, 2.8), rnd(.3, .8), rnd(.05, .13), [1, 1.4, 1.2]); k.air(1500, .5, [[0, 0], [.4, .06], [3, .05], [3.9, 0]]); });
  // o-LE: short and low, then long and up
  const ole = await crowdClip(1.9, k => {
    const o = k.blocks(['oh'], 8), e = k.blocks(['eh'], 10);
    for (let i = 0; i < 110; i++) k.voice(o[i % 8], .02 + Math.random() * .06, rnd(.2, .28), rnd(.14, .28), [.92, .96, 1]);
    for (let i = 0; i < 170; i++) k.voice(e[i % 10], .27 + Math.random() * .07, rnd(.65, 1.1), rnd(.18, .34), [1.2, 1.36, 1.34, 1.2, .98]);
    k.air(600, .5, [[0, 0], [.08, .2], [.24, .1], [.34, .45], [1, .2], [1.8, 0]]);
  });
  // two songs, 16 beats each at 112 to the minute: a tune everyone sings (our own), and one that's mostly clapping
  const BT = 60 / 112, TUNE = [[0, 1, 165], [1, 1, 165], [2, .5, 196], [2.5, .5, 165], [3, 1, 147], [4, 1, 131], [5, 1, 147], [6, 1.8, 165], [8, 1, 165], [9, 1, 196], [10, .5, 220], [10.5, .5, 196], [11, 1, 165], [12, 1, 147], [13, 1, 131], [14, 1.8, 110]];
  const chant = await crowdClip(16 * BT + 1.1, k => {
    const b = k.blocks(['oh', 'oh', 'oo'], 9);
    for (const [at, d, f] of TUNE) for (let i = 0; i < 26; i++) k.voice(pick(b), Math.max(0, at * BT + rnd(-.03, .06)), d * BT * rnd(.95, 1.12), rnd(.16, .3), [rnd(.97, .99), 1, 1, rnd(.98, 1)], f * (i % 7 === 0 ? 2 : i % 9 === 0 ? 1.5 : 1) * rnd(.985, 1.015));
    for (let i = 0; i < 16; i++) { k.drum(i * BT, i % 4 ? .5 : .85); k.claps(i % 2 ? 60 : 24, () => Math.max(0, i * BT + (Math.random() + Math.random() - 1) * .035), .3); } k.air(520, .5, [[0, .1], [8, .12], [9.4, 0]]);
  });
  const claps = await crowdClip(16 * BT + 1.1, k => {
    const b = k.blocks(['eh', 'ah', 'eh'], 9), one = [0, 1, 2, 2.5, 3, 4, 4.5, 5, 5.5];
    for (const o of [0, 8]) { for (const t of one) { k.claps(120, () => Math.max(0, (o + t) * BT + (Math.random() + Math.random() - 1) * .03), .34); k.drum((o + t) * BT, .55); } for (const t of [6.5, 7]) for (let i = 0; i < 60; i++) k.voice(pick(b), (o + t) * BT + rnd(-.02, .05), rnd(.2, .32), rnd(.2, .36), [1, 1.2, .95]); }
    k.air(520, .5, [[0, .08], [8, .1], [9.4, 0]]);
  });
  CRW.made = { bed, clips: { roar, groan, gasp, ooh, boo, cheer, clap, chant, claps, ole } }; crowdWire();
}
function crowdWire() {
  if (!CRW.made || !AC || CRW.clips) return; const { bed, clips } = CRW.made;
  const t = AC.currentTime, comp = AC.createDynamicsCompressor(), s = AC.createBufferSource(), up = AC.createGain(), lim = AC.createDynamicsCompressor(), out = AC.createGain(); CRW.bus = AC.createGain(); CRW.bus.gain.value = muted ? 0 : 1; comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .2;
  lim.threshold.value = -2; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12; up.gain.value = CRW.up / 2; out.gain.value = 2; CRW.bus.connect(comp); comp.connect(up); up.connect(lim); lim.connect(out); out.connect(MG); CRW.one = AC.createGain(); CRW.one.connect(CRW.bus);   // (up: how loud the whole crowd is; lim: so the biggest roars don't crackle)
  CRW.bed = AC.createGain(); CRW.bed.gain.value = 0; CRW.lp = AC.createBiquadFilter(); CRW.lp.type = 'lowpass'; CRW.lp.frequency.value = 5000; s.buffer = bed; s.loop = true; s.loopEnd = CRW.loop; s.connect(CRW.lp); CRW.lp.connect(CRW.bed); CRW.bed.connect(CRW.bus); s.start(t);
  CRW.clips = clips;
}
// one of them, v loud, after a moment; f: muffled, as if from the far end   pan: from the left (-1) or the right
function crowdPlay(n, v, wait = 0, f = 12000, rate = rnd(.96, 1.04), pan = 0) {
  if (!CRW.clips || !AC || muted || S.demo) return false;
  const t = AC.currentTime + wait, s = AC.createBufferSource(), lp = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = CRW.clips[n]; s.playbackRate.value = rate; lp.type = 'lowpass'; lp.frequency.value = f; g.gain.value = v; if (n === 'chant' || n === 'claps') CRW.song = g.gain;
  s.connect(lp); lp.connect(g); if (pan && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(CRW.one); } else g.connect(CRW.one); s.start(t); return true;
}
// a side of the ground has its say. Yours are loud and all round you; theirs are fewer and farther off. The same thing isn't said twice on top of itself
const SAID = {}, SAY_GAP = { goal: 2, miss: 1.4, boo: 4, cheer: 2, clap: 3, chant: 6, claps: 6, ole: 1.5 };
function crowdSay(kind, ti, v = 1) {
  if (S.demo || !CRW.clips) return false; const now = CROWD.t, mine = S.human < 0 || ti === S.human, k = kind + ti; if (now - (SAID[k] == null ? -99 : SAID[k]) < SAY_GAP[kind]) return false; SAID[k] = now;
  const pan = (ti === CROWD.left ? -1 : 1) * (mine ? .15 : .5), r = () => crn(.96, 1.04), say = (n, a, b, w = 0, rate = r()) => crowdPlay(n, (mine ? a : b) * v, w, mine ? 12000 : 1600, rate, pan);
  if (kind === 'goal') {
    if (CRW.song) { CRW.song.setTargetAtTime(0, AC.currentTime, .12); CRW.song = null; }   // (nobody finishes the song)
    if (mine) { crowdPlay('roar', 1.4 * v, .02, 12000, r()); crowdPlay('roar', .95 * v, .1, 900, .72); crowdPlay('cheer', .8 * v, 1.5, 12000, r()); CRW.lift = 9; CRW.hush = 0; }   // (the second one's the rumble of the stands)
    else { crowdPlay('groan', 1 * v, .03, 12000, r()); crowdPlay('roar', .42 * v, .2, 1500, r(), pan); CRW.hush = 9; CRW.lift = 0; }                                            // (yours go quiet, and there's only their corner)
  } else if (kind === 'miss') { say('ooh', 1.2, .42, .02); say('clap', .4, .1, 1.3); if (!mine) crowdPlay('cheer', .4 * v, .5, 9000, r()); }                                      // (you've got away with it)
  else say(kind, { boo: 1, cheer: .85, clap: .7, chant: .75, claps: .8, ole: 1 }[kind], { boo: .4, cheer: .35, clap: .25, chant: .34, claps: .32, ole: .42 }[kind], 0, kind === 'chant' || kind === 'claps' ? 1 : r());
  return true;
}
// how it ended. good: for you   v: how much it mattered
function penNoise(good, v = 1, wait = .06) {
  if (good) { if (!crowdPlay('roar', 1.15 * v, wait)) { sfx('goal'); return; } crowdPlay('roar', .7 * v, wait + .12, 900, .72); }     // (the second one's the rumble of the stands)
  else if (crowdPlay('groan', 1 * v, wait)) crowdPlay('roar', .4 * v, wait + .15, 750, .95); else sfx('ooh');              // (and their lot, away at the other end)
}
// what they're up to. In play: a hum that grows as you get near their goal, and drops when they've scored. At a penalty: loud while you wait, louder before
// a big one, then a hush as he runs up
let crwAt = 0;
function crowdMood() {
  if (!CRW.clips) return;
  const P = penP(), pen = !S.demo && !!P && (S.phase === 'pens' || !!P.live), on = pen || inMatch() || !!CU.E || !!CT && !!CT.keep, k = P && P.crit ? 1.35 : 1; let v = 0, f = 5000, q = .4; const t = AC.currentTime, dt = clamp(t - crwAt, 0, .1); crwAt = t;
  CRW.lift = Math.max(0, (CRW.lift || 0) - dt); CRW.hush = Math.max(0, (CRW.hush || 0) - dt);
  if (pen) {
    const g = P.stage;
    if (g === 'watch' || g === 'wait' || g === 'setup' || g === 'aim') { v = (.4 + .22 * clamp(P.t / 2, 0, 1)) * k; f = 6500; }
    else if (g === 'go' || g === 'hold' || g === 'run' || g === 'runup') { v = .05; f = 420; q = .13; }
    else if (g === 'flight') { v = .06; f = 700; q = .1; }
    else { v = .5; f = 5000; q = .5; }
    if (P.end) { v = P.end.won ? .75 : .12; f = P.end.won ? 6500 : 900; q = .4; }
    if (P.cel && P.cel.hush) { v = .025; f = 600; q = .16; }
  } else if (CT) { if (on) { v = .2; f = 2400; } }     // (tactics, while a match waits)
  else if (CU.E) [v, f] = CU.E.D.hum(CU.E);     // (a scene in the cup)
  else if (on) {
    const b = S.ball, me = Math.max(0, S.human), T = S.teams, has = b.owner ? b.owner.team.idx : b.last ? b.last.team.idx : -1, mine = has === me;
    const d = has < 0 ? 9e9 : Math.abs(oppGoalX(T[has]) - b.x) + Math.abs(b.y - CY) * .4, near = Math.pow(clamp(1 - d / 1700, 0, 1), 1.3), late = S.clock > S.matchLen * .8 && Math.abs(T[0].score - T[1].score) < 2 ? .07 : 0;
    v = .2 + late + near * (mine ? .44 : .22) + .3 * clamp(CRW.lift / 4, 0, 1); f = 2600 + near * (mine ? 4800 : 1500) + (CRW.lift ? 2500 : 0); q = near > .3 ? .35 : .7;
    if (S.phase === 'restart' && S.restart && S.restart.kind === 'corner') { v = Math.max(v, S.restart.team === me ? .5 : .32); f = 5500; }
    if (S.phase === 'goal') { const w = S.celebrate && S.celebrate.T.idx === me; v = w ? .75 : .13; f = w ? 7000 : 1100; q = .4; } else if (CRW.hush) { const h = clamp(CRW.hush / 4, 0, 1); v *= 1 - .55 * h; f *= 1 - .45 * h; }
    f = Math.round(f / 200) * 200;
  }
  if (S.paused) v *= .3;
  if (on !== CRW.on) { CRW.on = on; ambLevel(ambV); }
  const one = S.demo ? 0 : S.paused ? .15 : pen && P.cel && P.cel.hush ? .04 : pen && P.humanKeeps && P.stage === 'go' ? .06 : 1; if (one !== CRW.dm) { CRW.dm = one; CRW.one.gain.setTargetAtTime(one, AC.currentTime, one === 1 ? .03 : .15); }   // (hushed: the roar that's still going fades too)
  if (Math.abs(v - CRW.lv) > .012 || f !== CRW.f) { CRW.lv = v; CRW.f = f; CRW.bed.gain.setTargetAtTime(v, AC.currentTime, q); CRW.lp.frequency.setTargetAtTime(f, AC.currentTime, q); }
}
// breathing in, or out
function breath(out, v) {
  if (!AC || muted || S.demo) return; const t = AC.currentTime, d = out ? .6 : .5, s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = NB; b.type = 'bandpass'; b.Q.value = 1.1; b.frequency.setValueAtTime(out ? 1150 : 1300, t); b.frequency.linearRampToValueAtTime(out ? 650 : 2100, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * (out ? .2 : .7)); g.gain.linearRampToValueAtTime(0, t + d); s.connect(b); b.connect(g); g.connect(MG); s.start(t, Math.random()); s.stop(t + d + .05);
}
function whistleEnd() { sfx('whistle', 1); setTimeout(() => sfx('whistle', 1), 330); setTimeout(() => sfx('whistle', 2.2), 660); }

// ---------- teams and players ----------
// a squad's eleven in the shape it really plays, from the positions in squads.js. Keepers, full backs, centre backs, wide men, midfielders and
// strikers keep the same line and position names as FORMS, so everything else treats them the same
const PLACE = { GK: ['GK', 'GK', .02, .5], RB: ['D', 'FB', .2, .88], LB: ['D', 'FB', .2, .12], RWB: ['D', 'FB', .23, .91], LWB: ['D', 'FB', .23, .09], CB: ['D', 'CB', .17], DM: ['M', 'CM', .34], CM: ['M', 'CM', .39],
  AM: ['M', 'CM', .52, .5], RM: ['M', 'WM', .43, .88], LM: ['M', 'WM', .43, .12], RW: ['F', 'WM', .58, .84], LW: ['F', 'WM', .58, .16], SS: ['F', 'ST', .57], ST: ['F', 'ST', .62] };
function formOf(E) {
  const has = p => E.some(e => e.pos === p), lab = e => e.pos === 'LB' && has('LWB') || e.pos === 'RB' && has('RWB') ? 'CB' : e.pos, L = E.map((e, i) => ({ e, k: lab(e), q: PLACE[lab(e)] || PLACE.CM, i }));
  const F = L.map(o => ({ r: o.q[0], p: o.q[1], n: o.e.num, x: o.q[2], y: o.q[3], e: o.e, o })), row = (l, ys) => l.forEach((f, i) => { f.y = ys[i]; });
  const cb = F.filter(f => f.p === 'CB'), md = F.filter(f => f.p === 'CM' && f.o.k !== 'AM'), st = F.filter(f => f.p === 'ST'), lf = f => f.e.foot === 'L' ? 1 : 0;
  row(cb, cb.length === 3 ? [.73, .5, .27] : cb.length === 2 ? [.63, .37] : cb.map((_, i) => (i + 1) / (cb.length + 1)));
  if (md.length === 3) {   // three in midfield: the holding one in the middle, a bit deeper
    const tac = f => (f.o.k === 'DM' ? 100 : 0) + (f.e.st ? +f.e.st[12] || 0 : 0), d = md.slice().sort((a, b) => tac(b) - tac(a))[0]; d.x = .34; d.y = .5; row(md.filter(f => f !== d).sort((a, b) => lf(a) - lf(b)), [.69, .31]); md.forEach(f => { if (f !== d) f.x = .41; });
  } else row(md.sort((a, b) => lf(a) - lf(b)), md.length === 2 ? [.62, .38] : md.map((_, i) => (i + 1) / (md.length + 1)));
  row(st.sort((a, b) => lf(a) - lf(b)), st.length === 2 ? has('AM') ? [.64, .36] : [.58, .42] : st.map((_, i) => (i + 1) / (st.length + 1)));
  if (has('RW') && has('AM')) for (const f of F) if (f.o.k === 'RW' || f.o.k === 'LW') { f.r = 'M'; f.x = .52; f.y = f.y > .5 ? .87 : .13; }   // (4-2-3-1: the wide men are midfielders)
  if (has('RM') && has('RWB')) for (const f of F) if (f.o.k === 'RM' || f.o.k === 'LM') f.y = f.y > .5 ? .77 : .23;                            // (5-4-1: inside the wing backs)
  const B = ['GK', 'D', 'M', 'F']; return F.sort((a, b) => B.indexOf(a.r) - B.indexOf(b.r) || a.o.i - b.o.i).map(f => { delete f.o; return f; });
}
// the eleven who start for a team, or null if squads.js hasn't got a proper one
function squadOf(d) {
  const q = window.TURF_SQUADS && TURF_SQUADS.T && TURF_SQUADS.T[d.c], E = q && Array.isArray(q.p) ? q.p.slice(0, 11) : [];
  return E.length === 11 && E.filter(e => e.pos === 'GK').length === 1 ? E : null;
}
// gives a team's players their names, heights, skin and hair (a team without a squad keeps its numbers, the heights in players.js and random looks; so does a man whose looks aren't known)
function nameTeam(T) {
  for (const p of T.players) {
    const e = p.base.e; if (!e) continue;
    p.name = String(e.n); p.sid = e.id; p.traits = Array.isArray(e.tr) ? e.tr : []; if (Number.isFinite(+e.ht) && +e.ht > 0) p.st.ht = clamp(e.ht / 100, 1.5, 2.15);
    lookLike(p, e); ownSkill(p);
  }
}
// ---------- what a player's own stats and traits do ----------
// Everything here multiplies what the level of play already does, by 1 for an average player in his position, a little more or less for a better or
// worse one. ST_MID: the average starter's stats, by position
const ST_MID = {
  GK: { spd: 43, qui: 46, sta: 34, pas: 39, crs: 22, vis: 56, dri: 29, tch: 34, tac: 18, rea: 20, str: 68, hea: 33, agg: 30, ref: 76, rch: 73, han: 74, gkp: 73, kic: 70 },
  CB: { spd: 65, qui: 62, sta: 71, pas: 70, crs: 57, vis: 60, dri: 60, tch: 69, tac: 76, rea: 75, str: 80, hea: 77, agg: 78 },
  FB: { spd: 78, qui: 76, sta: 78, pas: 72, crs: 72, vis: 70, dri: 73, tch: 75, tac: 74, rea: 72, str: 72, hea: 70, agg: 74 },
  CM: { spd: 66, qui: 71, sta: 79, pas: 78, crs: 70, vis: 76, dri: 75, tch: 77, tac: 67, rea: 67, str: 70, hea: 63, agg: 72 },
  WM: { spd: 82, qui: 83, sta: 72, pas: 70, crs: 70, vis: 72, dri: 79, tch: 76, tac: 43, rea: 43, str: 62, hea: 59, agg: 57 },
  ST: { spd: 76, qui: 73, sta: 70, pas: 67, crs: 59, vis: 68, dri: 71, tch: 74, tac: 31, rea: 32, str: 76, hea: 75, agg: 65 }
};
const isA = (p, t) => !!p.traits && p.traits.includes(t);
const stK = (p, s, w) => { const m = ST_MID[p.pos], v = p.st && p.st[s]; return m && m[s] && Number.isFinite(v) ? clamp(1 + (v - m[s]) * w, .8, 1.2) : 1; };
function ownSkill(p) {
  const K = p.team.sk, st = p.st, t = n => isA(p, n), up = (s, n) => { st[s] = Math.min(99, st[s] + n); };
  if (t('Curler')) up('cur', 5); if (t('Rocket')) up('pow', 5); if (t('Long ranger')) up('lng', 5); if (t('Ice cold')) up('cmp', 6); if (t('Chipper')) up('fin', 2);
  p.spd *= stK(p, 'spd', .0022); p.qk = stK(p, 'qui', .004) * (t('Jet start') ? 1.05 : 1); p.tire = (t('Engine') ? .85 : 1) / stK(p, 'sta', .006);
  p.keepK = stK(p, 'dri', .005) * stK(p, 'str', .005) * (t('Glue feet') ? 1.08 : 1) * (t('Tank') ? 1.08 : 1);
  p.headK = stK(p, 'hea', .008) * (t('Air boss') ? 1.08 : 1); p.pushK = stK(p, 'str', .006) * stK(p, 'agg', .004) * (t('Hard man') ? 1.15 : 1);
  // his own copy of the level (SKILL), with the numbers his stats change
  const S1 = p.sk = Object.create(K), win = stK(p, 'tac', .006), rd = stK(p, 'rea', .006) * (t('Ball thief') ? 1.08 : 1), set = (k, m) => { if (Number.isFinite(K[k]) && K[k] < 1e8) S1[k] = K[k] * m; };
  set('tackleWin', win); set('nick', win * (t('Ball thief') ? 1.06 : 1)); set('tackle', stK(p, 'agg', .005)); set('slide', stK(p, 'agg', .006)); set('stepIn', rd); set('react', 1 / rd); set('touch', stK(p, 'tch', .004));
  set('passVar', 1 / stK(p, 'vis', .008)); set('misread', 1 / stK(p, 'vis', .008));
  if (p.gk) {
    const q = stK(p, 'ref', .005) * (t('Cat') ? 1.03 : 1), g = stK(p, 'gkp', .008);
    set('kr', 1 / q); set('kt', 1 / q); set('ke', 1 / (q * stK(p, 'rch', .006))); set('kp', 1 / g); set('kc', 1 / g); set('kg', 1 / g); set('catch', stK(p, 'han', .004)); set('kd', Math.min(1.08, stK(p, 'han', .004))); set('penGuess', t('Penalty hero') ? 1.18 : 1);
    const sw = t('Sweeper'); set('go', g * (sw ? 1.2 : 1)); set('gj', (sw ? .75 : 1) / g); set('gh', (sw ? .4 : 1) / g); set('gs', Math.min(1.12, g * stK(p, 'han', .003))); set('gb', 1 / q);
  }
}
// how far his passes stray: 1 for an average passer, less for a better one. Crossing counts from out wide near goal, kicking for a keeper
function aimK(p, d, loft) {
  const wide = loft && !p.gk && toA(p.team, p.x) > PW - 760 && Math.abs(p.y - CY) > BOX_W / 2 - 160;
  return (wide ? isA(p, 'Crosser') ? .8 : 1 : d > 520 && isA(p, 'Long passer') ? .8 : isA(p, 'Through ball') ? .9 : 1) / stK(p, p.gk ? 'kic' : wide ? 'crs' : 'pas', .01);
}
const who = p => p.name || `no. ${p.num}`;
function makeTeam(ti, idx, dir, away, skill, human, form) {
  const d = TEAMS[ti], k = away ? d.a : d.h, own = !FORMS[form] && squadOf(d), tac = human && own ? cuTacOf(ti) : null, F = tac ? cuEleven(ti, tac) : own ? formOf(own) : FORMS[form] || FORMS['4-4-2'];
  const T = { form: F, span: formSpan(F), idx, ti, d, dir, human, sk: SKILL[skill], score: 0, players: [], ctl: null, chaser: null, chaseP: null, presser: null, cover: null,
    hasBall: false, oppHas: false, swK: '', swT: 0, lostAt: -9, att: false, attAt: -9, jobs: 0, brainT: 0, brainC: null, pressAt: -9, oppLine: PW * .7, passPick: null, kit: { shirt: k[0], shorts: k[1], socks: k[2], trim: k[3], pat: k[4], gk: d.gk } };
  const rng = seeded(ti * 977 + 31), spd = (.94 + .02 * d.r) * (human ? 1 : T.sk.speed);
  // wide players and full backs are a little quicker than centre backs; everyone differs a little
  F.forEach((f, i) => T.players.push(makePlayer(T, i, f, rng, spd * POS_SPD[f.p] * (.97 + rng() * .06))));
  for (const p of T.players) p.st = statsFor(d, p);
  if (human && own) cuPlan(T, tac);
  nameTeam(T); if (!T.sk.pressLine) { T.style = pressStyle(T); T.prs = { line: .44, on: false, hunt: 0, rest: 0, long: 0, wait: 0, turn: 0, side: 0, vary: rnd(.8, 1.25), blk: .31, lost: false, key: '', why: '' }; }
  return T;
}
// shooting stats (1 to 99): from the table in players.js if it has this player, otherwise a default for the position and the team's rating
// fin finishing, pow shot power, cur curve, lng long shots, cmp composure
const POS_ST = { GK: [18, 58, 22, 15, 40], CB: [38, 64, 36, 38, 56], FB: [46, 62, 58, 48, 54], CM: [62, 72, 68, 72, 68], WM: [66, 68, 74, 62, 64], ST: [80, 76, 66, 66, 74] };
const ST_KEYS = ['fin', 'pow', 'cur', 'lng', 'cmp'];
function statsFor(d, p) {
  const q = p.base.e, tbl = window.TURF_STATS, t = tbl && typeof tbl === 'object' ? tbl[d.c] : null, o = {};
  let e = t && typeof t === 'object' ? t[p.num] : null; if (q) { e = { foot: q.foot, wf: q.wf }; TURF_SQUADS.K.forEach((k, i) => { e[k] = q.st[i]; if (Number.isFinite(+q.st[i])) o[k] = clamp(+q.st[i], 1, 99); }); }   // (from squads.js if he's in it)
  ST_KEYS.forEach((k, i) => { const v = e && typeof e === 'object' ? +e[k] : NaN; o[k] = Number.isFinite(v) ? clamp(Math.round(v), 1, 99) : clamp(POS_ST[p.pos][i] + (d.r - 4) * 5, 1, 99); });
  // the stronger foot ('L' or 'R') and how good the other one is (1 to 5)
  o.foot = e && (e.foot === 'L' || e.foot === 'R') ? e.foot : (p.num * 7 + d.c.charCodeAt(0)) % 5 === 0 ? 'L' : 'R';
  const wf = e ? +e.wf : NaN; o.wf = Number.isFinite(wf) ? clamp(Math.round(wf), 1, 5) : 3;
  // height in metres: only how he looks (1.80 if it isn't given)
  const ht = e ? +e.ht : NaN; o.ht = Number.isFinite(ht) ? clamp(ht, 1.5, 2.15) : 1.8;
  return o;
}
function makePlayer(T, i, f, rng, spd) {
  return { team: T, idx: i, role: f.r, pos: f.p, base: f, num: f.n, gk: i === 0, spd, stepUntil: 0, dribSprint: false,
    x: 0, y: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, face: 0, faceTo: null, stamina: 1, sprinting: false,
    state: 'run', stT: 0, kickCD: 0, tackleCD: 0, jz: 0, jvz: 0, holding: false, holdT: 0, stagger: 0,
    autoT: null, autoUntil: 0, job: null, off: null, decideT: rng() * .3, drib: null, gotBallAt: -9, buffer: null, charge: null, chargeT: 0, wind: null, tap: null, st: null,
    headerAt: -9, headerKind: 'shot', tackleHit: false, fallDir: 0, diveDir: 1, celeb: null, armsUp: false, sad: false,
    ka: null, dv: null, ik: null, setW: 0, read: .5, spread: 0, spW: 0, gm: null, rush: 0, ro: 0, rk: null,
    ph: rng() * TAU, mv: 0, yaw: 0, look: 0, dF: 1, dR: 0, rT: 9, rDir: 0, diveH: .5, cT: 9, cH: .5, pT: 9, pSide: 1, pH: .5, dist: null, bH: 0, kT: 9, kDir: 0, kPow: .5, kKind: 'kick', kLoft: false, hdT: 9, hdDir: 0, stN: 1, gKind: 'fallen', fallUp: false, lyYaw: 0,
    gw: 0, hw: 0, aw: 0, sw: 0, tw: 0, jw: 0, rig: null, blink: 1 + rng() * 4, aF: 0, tr: 0, sp0: 0, hd: null,
    skin: SKINS[Math.floor(rng() * SKINS.length)], hair: HAIRS[Math.floor(rng() * HAIRS.length)], hs: Math.floor(rng() * 3),
    fl: null, re: null, reK: null, limp: 0, limpK: 'R', yo: 0, pnt: null,
    act: null, eye: null, fin: null, lp: null, hnd: null, pin: false, free: false, z: 0, nj: 0, shk: 0, warned: false, yel: 0 };
}
function placePlayer(p, x, y, face) {
  p.x = x; p.y = y; p.vx = p.vy = p.dvx = p.dvy = 0; p.face = face;
  p.yaw = face; p.look = 0; p.mv = 0; p.dF = 1; p.dR = 0; p.kT = p.hdT = p.rT = p.cT = p.pT = 9; p.dist = null; p.bH = 0; p.gw = p.hw = p.aw = p.sw = p.tw = p.jw = 0; p.rig = p.rd = p.fs = null; p.plw = 0; p.carryC = false; p.aF = p.tr = 0; p.sp0 = 0; p.hd = null;
  p.state = 'run'; p.stT = 0; p.jz = p.jvz = 0; p.autoUntil = 0; p.charge = null; p.buffer = null; p.celeb = null; p.wind = null; p.tap = null;
  p.stagger = 0; p.bt = null; p.inA = p.pdA = null; p.skT = 0; p.job = p.off = null; p.holding = false; p.armsUp = false; p.sad = false; p.kickCD = 0; p.ka = null; p.dv = null; p.ik = null; p.setW = 0; p.spread = 0; p.spW = 0; p.gm = p.rk = null; p.rush = p.ro = 0;
  p.fl = p.re = p.reK = null; p.limp = p.yo = 0; p.act = p.eye = null; p.shk = 0; p.fin = p.lp = p.hnd = p.ru = p.ln = p.pnt = null; p.pin = p.free = false; p.z = p.nj = 0;
}
// spin: how fast a curled ball turns (radians per second); gf: gravity on it (a struck shot falls slower than a lofted ball);
// qd: air drag that grows with speed (struck shots only)
const newBall = () => ({ x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, px: CX, py: CY, pz: 0, owner: null, last: null, lastTeam: -1,
  intended: null, intendedUntil: 0, roll: 0, inNet: false, fromSet: 0, spin: 0, gf: 1, qd: 0 });
const calm = b => { b.spin = 0; b.gf = 1; b.qd = 0; b.kn = 0; };
// the way out of the goal he's nearest (a keeper's 'forward': in a shoot-out both keepers use the same goal)
const gkOut = p => p.x < CX ? 0 : Math.PI, gkNear = p => Math.min(p.x, PW - p.x) < 700;
const isCtl = p => S.human >= 0 && !!S.teams[S.human] && S.teams[S.human].ctl === p;
function setCtl(T, p) { if (!p || T.ctl === p) return; if (T.ctl) T.ctl.charge = null; T.ctl = p; }
function nearestTo(T, x, y, noGK, ex) { let m = 1e9, r = null; for (const p of T.players) { if ((noGK && p.gk) || p === ex) continue; const d = hyp(p.x - x, p.y - y); if (d < m) { m = d; r = p; } } return r; }

// the second team changes shirts if they look too much like the first team's and the away ones stand out more
const kitClash = (a, b) => { const o = TEAMS[a].h[0], d = colorDist(o, TEAMS[b].h[0]); return d < 140 && colorDist(o, TEAMS[b].a[0]) > d; };
function startMatch(a, b, opt) {
  const clash = kitClash(a, b), hu = opt.demo ? -1 : 0; S.mode = opt.mode;     // (your team's tactics go by it)
  S.teams = [makeTeam(a, 0, 1, false, 'team', hu === 0), makeTeam(b, 1, -1, clash, opt.demo ? 'team' : S.diff, false)];
  S.players = S.teams[0].players.concat(S.teams[1].players); fixKeeperKits(); S.ref = makeRef(); S.gone = []; S.short = S.forfeit = -1; S.rp = null; REC.n = 0;
  S.ball = newBall(); S.human = hu; S.demo = !!opt.demo; S.mode = opt.mode; S.possTeam = -1; crowdKit(); bbReset();
  S.matchLen = opt.demo ? 100 : S.lenSetting; S.clock = 0; S.half = 1; S.goals = []; S.pens = S.pk = null; cam.pw = 0; S.recorded = false; S.ftPens = false;
  S.firstKick = Math.random() < .5 ? 0 : 1; S.paused = false; S.stats = newStats();
  PARTS.length = 0;
  setupKickoff(S.firstKick);
  cam.x = CX; cam.y = CY;
  updateHud();
}
function fixKeeperKits() {
  for (const T of S.teams) {
    const O = S.teams[1 - T.idx], opts = [T.d.gk, KIT.gold, KIT.slate, KIT.ink, KIT.red, KIT.blue, KIT.white];
    let best = opts[0], bs = -1;
    for (const c of opts) { const s = Math.min(colorDist(c, O.kit.shirt), colorDist(c, T.kit.shirt), colorDist(c, O.kit.gk || KIT.ink)); if (s > 150 && c === opts[0]) { best = c; break; } if (s > bs) { bs = s; best = c; } }
    T.kit.gk = best;
  }
}
function startDemo() { const ids = shuffle(TEAMS.map((_, i) => i)); startMatch(ids[0], ids[1], { demo: true, mode: 'demo' }); }
function setupKickoff(ti, quiet) {
  S.phase = 'kickoff'; S.phaseT = S.demo ? .6 : 1.5; S.restart = null; S.celebrate = null; S.gone = [];
  const b = S.ball; Object.assign(b, { x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, inNet: false, intended: null, fromSet: 0, spin: 0, gf: 1, qd: 0 });
  const kicker = S.teams[ti].players.find(p => p.role === 'F'), partner = S.teams[ti].players.find(p => p.role === 'F' && p !== kicker) || S.teams[ti].players.find(p => p.pos === 'CM');   // (a lone striker kicks off with a midfielder)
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
    T.ctl = null; T.lostAt = -9; T.passPick = null; T.swK = ''; T.swT = 0;
  }
  S.possTeam = -1; placeRef(CX - S.teams[ti].dir * 130, CY - 170, Math.atan2(170, S.teams[ti].dir * 130));
  // the ball's on the spot and it's not in play till it's kicked: he stands over it, on the far side from where he'll play it
  b.placed = true; b.no = null; b.last = kicker; b.lastTeam = ti; kicker.gotBallAt = S.now;
  const to = koPick(S.teams[ti], kicker) || partner, aim = to ? Math.atan2(to.y - CY, to.x - CX) : S.teams[ti].dir > 0 ? Math.PI : 0;
  S.ko = { team: ti, tk: kicker, aim, a: aim + Math.PI, r: 30, t: 0, live: false, go: null, delay: S.demo ? .15 : rnd(.3, .7) };
  placePlayer(kicker, CX + Math.cos(S.ko.a) * 30, CY + Math.sin(S.ko.a) * 30, aim);
  if (S.human >= 0) { const HT = S.teams[S.human]; setCtl(HT, HT.idx === ti ? kicker : nearestTo(HT, CX, CY, true)); }
  if (!S.demo && !quiet) toast('Kick off');
}

// ---------- simulation ----------
function step(dt) {
  if (S.fs && fsTick(dt)) { clearEdges(); return; }   // (the picture's on the fans, and the match waits)
  { const P = penP(); if (P && P.stop > 0) { P.stop -= dt; return; } if (P && P.slow > 0) { P.slow -= dt; dt *= .3; } else if (P && P.cut) dt *= wRate(P.cut); }   // (stop: the ball's just hit your gloves)
  S.now += dt; fpTick(dt);
  partsTick(dt); bbTick(dt); deadTick(dt);
  switch (S.phase) {
    case 'kickoff': koTick(dt); break;
    case 'play': playTick(dt); break;
    case 'restart': restartTick(dt); break;
    case 'goal': goalTick(dt); break;
    case 'half': S.phaseT -= dt; idleTick(dt); if (S.phaseT <= 0) secondHalf(); break;
    case 'ft': S.phaseT -= dt; idleTick(dt); if (S.phaseT <= 0) { if (S.ftPens) { S.ftPens = false; startPens(S.teams[0].ti, S.teams[1].ti, true); } else showResult(); } break;
    case 'pens': pensTick(dt); break;
    default: if (S.phase === 'full' && S.pens && S.pens.end) endTick(S.pens, dt); else idleTick(dt);   // (they carry on behind the result)
  }
  refTick(dt); if (S.gone.length) goneTick(dt); if (S.short >= 0) forfeitTick();
  if (!(S.rp && S.rp.G)) netTick(dt);
  visTick(dt); feetTick(dt);
  recTick(); replayTick(dt);
  clearEdges();
}
// ---------- the kick-off ----------
// The real rules: everyone in their own half, the other side outside the circle, nobody moves off till it's been kicked. He can
// play it any way he likes, but he can't touch it again until somebody else has (b.no, the same for every set piece)
const koPick = (T, k) => { let best = null, bs = -1e9; for (const r of T.players) { if (r.gk || r === k) continue; const d = hyp(r.x - CX, r.y - CY); if (d < 60 || d > 620) continue; const s = rnd(0, 130) - d * .14 + (r.role === 'F' || r.pos === 'CM' ? 60 : 0); if (s > bs) { bs = s; best = r; } } return best; };
function koTick(dt) {
  const K = S.ko; S.phaseT -= dt;
  if (K && !K.live && S.phaseT <= 0) { K.live = true; if (!S.demo) sfx('whistle', 1); }
  if (!K) { idleTick(dt); if (S.phaseT <= 0) S.phase = 'play'; return; }
  const p = K.tk, T = p.team, b = S.ball, me = S.human === T.idx;
  if (me && !K.go) { const iv = inputVec(); if (iv.x || iv.y) K.aim = Math.atan2(iv.y, iv.x); T.passPick = K.live ? pickTarget(p, Math.cos(K.aim), Math.sin(K.aim), { gk: true, cone: .5, max: 1300 }) : null; }
  // he walks round the ball to the far side of where he's aiming, then a step in and he plays it
  K.a += clamp(angDiff(K.a, K.aim + Math.PI), -4.5 * dt, 4.5 * dt); if (K.go) K.r = Math.max(PR + 5, K.r - 120 * dt);
  const vx = (b.x + Math.cos(K.a) * K.r - p.x) / dt, vy = (b.y + Math.sin(K.a) * K.r - p.y) / dt, v = hyp(vx, vy), m = Math.min(1, 150 / (v || 1));
  p.vx = vx * m / .85; p.vy = vy * m / .85;
  idleTick(dt);
  if (!K.live) return;
  K.t += dt;
  if (K.go) { if (K.r <= PR + 5 && Math.abs(angDiff(K.a, K.aim + Math.PI)) < .1 || K.t - K.goT > 1.2) { const g = K.go; K.go = null; b.placed = false; b.owner = p; g(); } return; }
  const act = f => { K.go = f; K.goT = K.t; }, ax = Math.cos(K.aim), ay = Math.sin(K.aim), auto = () => { const r = koPick(T, p); if (r) { K.aim = Math.atan2(r.y - b.y, r.x - b.x); act(() => { passTo(p, r); if (me) setCtl(T, r); }); } else act(() => humanPass(p, ax, ay)); };
  if (me) { if (hit('pass')) act(() => humanPass(p, ax, ay)); else if (hit('thru')) act(() => humanThrough(p, ax, ay)); else if (hit('chip') || hit('shoot')) act(() => humanChip(p, ax, ay, .6)); else if (K.t > 8) auto(); }
  else if (K.t > K.delay) auto();
}
function idleTick(dt) {
  const b = S.ball;
  for (const p of S.players) {
    timers(p, dt);
    p.vx *= .85; p.vy *= .85; p.x += p.vx * dt; p.y += p.vy * dt; p.sprinting = false;
    if (p.state === 'run' && b.owner !== p) { let tf = Math.atan2(b.y - p.y, b.x - p.x); if (p.gk && gkNear(p)) { const fw = gkOut(p); tf = fw + clamp(angDiff(fw, tf), -1.3, 1.3); } p.face += angDiff(p.face, tf) * Math.min(1, 5 * dt); }
  }
  ballTick(dt); bodies(dt);
}
function playTick(dt) {
  S.clock += dt; if (S.pk) pkTick(dt);
  teamContext(dt);
  for (const p of S.players) timers(p, dt);
  if (S.human >= 0 && !(S.pk && S.pk.live && S.pk.humanKeeps)) humanTick(S.teams[S.human], dt, false);
  for (const p of S.players) if (!isCtl(p)) aiTick(p, dt);
  blockTick(); skillTick(dt);
  physicsPlayers(dt);
  for (const p of S.players) stateContacts(p);
  ballTick(dt);
  if (S.phase === 'play') ballInteractions(dt);
  if (S.phase === 'play') rulesCheck();
  bodies(dt);
  const end = S.matchLen / 2 * S.half;
  if (S.phase === 'play' && S.clock >= end && !(S.pk && S.pk.live) && (!shotInFlight() || S.clock > end + 2.5)) endHalf();
}
function restartTick(dt) {
  const R = S.restart, T = S.teams[R.team], tk = R.taker;
  R.t += dt;
  teamContext(dt);
  for (const p of S.players) timers(p, dt);
  const hs = S.human >= 0 ? S.teams[S.human] : null;
  if (hs && hs !== T) humanTick(hs, dt, true);
  for (const p of S.players) { if (p === tk) { p.dvx = p.dvy = 0; continue; } if (!isCtl(p)) aiTick(p, dt); }
  // a goal kick: the other side clear the box (they walk out, nobody is moved)
  if (R.kind === 'goalkick') for (const p of S.teams[1 - R.team].players) if (!p.gk && inOwnBox(T, p.x, p.y)) moveTo(p, fromA(T, BOX_D + 40), p.y, false);
  const ready = R.stage === 'ready', free = R.kind === 'free';
  if (free) { freeTick(R, T, tk, dt); if (S.phase !== 'restart') return; if (!R.pen) freeGap(R, dt); }
  if (R.stage === 'ready' && !ready) return;   // (the taker couldn't get to the ball: it's just been put down for him)
  if (free && ['hurt', 'book', 'go'].includes(R.stage)) { if (R.stage === 'hurt') { tk.dvx = tk.dvy = 0; if (tk.state === 'run') tk.faceTo = Math.atan2(R.hy - tk.y, R.hx - tk.x); } }
  else if (!ready) seqTick(R, T, tk, dt);
  else {
    R.rt = S.rp ? 0 : R.rt + dt;   // (nobody takes it till the replay's over)
    if (S.human === T.idx && R.rt > .3) { const iv = inputVec(); if (iv.x || iv.y) { R.aim = Math.atan2(iv.y, iv.x); R.aimed = true; } }
    // a throw: he looks for whoever's free, until you point somewhere yourself
    if (R.kind === 'throw' && !R.aimed) { const o = throwPick(tk); R.pick = o; if (o) R.aim += clamp(angDiff(R.aim, Math.atan2(o.r.y - tk.y, o.r.x - tk.x)), -6 * dt, 6 * dt); }
    if (S.human === T.idx) T.passPick = R.kind === 'corner' ? null : pickTarget(tk, Math.cos(R.aim), Math.sin(R.aim), { gk: true, cone: .5, max: tk.holding ? 650 : 1300 });
    tk.faceTo = R.go ? Math.atan2(S.ball.y - tk.y, S.ball.x - tk.x) : R.aim;
    // a corner or a goal kick: a short run-up to the ball, then the kick
    if (R.go) { const dx = R.px - tk.x, dy = R.py - tk.y, d = hyp(dx, dy); if (d > 3) { const sp = Math.min(190, d * 7); tk.dvx = dx / d * sp; tk.dvy = dy / d * sp; } }
  }
  physicsPlayers(dt);
  if (ready && R.kind === 'throw') { tk.x = R.px; tk.y = R.py; tk.vx = tk.vy = 0; }
  if (R.kind !== 'goalkick' && !free && hyp(tk.x - R.px, tk.y - R.py) < 90) for (const p of S.players) { if (p.team === T) continue; const d = hyp(p.x - tk.x, p.y - tk.y); if (d < 120 && d > .1) { const k = (120 - d) / d * .25; p.x += (p.x - tk.x) * k; p.y += (p.y - tk.y) * k; } }
  ballTick(dt); bodies(dt);
  if (!ready || R.rt < .55) return;
  if (R.go) { if (hyp(R.px - tk.x, R.py - tk.y) < 4 || R.rt - R.goT > 1) { const g = R.go; R.go = null; S.ball.placed = false; S.ball.owner = tk; tk.face = R.aim; g(); } return; }
  const act = f => { if (R.kind === 'throw') f(); else { R.go = f; R.goT = R.rt; } };
  if (S.human === T.idx) {
    const ax = Math.cos(R.aim), ay = Math.sin(R.aim);
    if (hit('pass')) act(() => humanPass(tk, ax, ay));
    else if (hit('thru')) act(() => humanThrough(tk, ax, ay));
    else if (hit('chip') || hit('shoot')) act(() => humanChip(tk, ax, ay, .6));
    else if (R.rt > 8) act(() => aiRestartKick(tk, R));
  } else if (R.rt > R.delay && (R.kind !== 'throw' || !R.pick || R.pick.od > 62 || R.rt > R.delay + 2.6)) act(() => aiRestartKick(tk, R));
}
function goalTick(dt) {
  const C = S.celebrate; if (C.st && gsTick(C, dt)) return;
  S.phaseT -= dt;
  for (const p of S.players) {
    timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false;
    if (p.state !== 'run') continue;
    if (C.scorer === p) celebTick(p, dt);
    else if (C.scorer && p.team === C.T && !p.gk) { if (hyp(C.scorer.x - p.x, C.scorer.y - p.y) > 34) moveTo(p, C.scorer.x, C.scorer.y, true); p.armsUp = true; }
    else if (p.team !== C.T) p.sad = true;
    else p.armsUp = true;
  }
  physicsPlayers(dt); ballTick(dt); bodies(dt);
  if (S.phaseT <= 0 && !C.st) {
    for (const p of S.players) { p.armsUp = false; p.sad = false; p.celeb = null; }
    if (S.clock >= S.matchLen / 2 * S.half) endHalf(); else setupKickoff(1 - C.T.idx);
  }
}
function celebTick(p, dt) {
  const c = p.celeb; if (!c) return;
  c.t += dt; p.armsUp = true;
  if (hyp(c.tx - p.x, c.ty - p.y) > 12) moveTo(p, c.tx, c.ty, true);
  if (c.type === 'jump' && c.t > .7 && !c.done) { c.done = true; if (p.jz <= 0) p.jvz = 150 * JUMP; }
}

// ---------- reading the game ----------
// just won it, with a lot of them caught the wrong side of the ball: break quickly
function wonIt(T) {
  const ba = toA(T, S.ball.x); let back = 0; for (const q of S.teams[1 - T.idx].players) if (!q.gk && toA(T, q.x) > ba + 20) back++;
  T.fast = back <= 6 && ba < PW * .72 && T.sk.runs > 1 ? S.now + 6 : 0; T.runT = 0; const O = S.teams[1 - T.idx]; if (O.prs) O.prs.lost = true;
}
// the score and the clock (the computer's side only): 1 chasing it late on, -1 looking after a lead
function moodOf(T) {
  if (S.human === T.idx || !S.teams[1 - T.idx]) return 0; const d = T.score - S.teams[1 - T.idx].score, left = 1 - S.clock / S.matchLen;
  return d < 0 && left < .45 ? 1 : d > 0 && left < (d > 1 ? .4 : .2) ? -1 : 0;
}
// ---------- when the computer's team presses ----------
// Most of the time they keep their shape: up to T.prs.line (how far from your goal, as a fraction of the pitch) one of them only shadows the ball from
// a distance (T.shade), in the way of the middle; beyond it they close you down (aiPress). A press high up is something that's set off (pressBrain):
//   lost: they've just lost it up there; touch: a bad touch; back: a ball played back; turn: he's facing his own goal; side: he's by the touchline
//   idle: he's standing still with it; long: they've been knocking it about at the back for too long (these two always bring them out)
// Three go: one to the ball, and two in the way of the nearest passes (T.lanes). It lasts a few seconds, then they drop off again.
// The numbers for each level are pr in SKILL: odds: how often a chance to press is taken; lost: the same for having just lost it; cd: rest between
// presses (s); idle, long: how long you're allowed (s); line: how much deeper they start; gap: how tight on the passes. T.style: -1 sits deep, 1 presses high.
const pressStyle = T => {
  let n = 0, k = 0; for (const p of T.players) if (!p.gk && p.pos !== 'CB') for (const s of ['sta', 'agg', 'qui', 'tac']) { const m = ST_MID[p.pos][s], v = p.st[s]; if (Number.isFinite(v)) { n += v - m; k++; } }
  const back = T.form.filter(f => f.p === 'CB').length, up = T.form.filter(f => f.r === 'F').length; return clamp((k ? n / k * .13 : 0) + (up - 2) * .2 - (back > 2 ? .35 : 0) + STYLE0, -1, 1);
};
const STYLE0 = -.2;   // (so about a quarter of the teams press high, a quarter sit deep and the rest are in between)
function pressBrain(T, own, dt) {
  const q = T.prs, P = T.sk.pr, U = S.teams[1 - T.idx], b = S.ball, now = S.now, mood = moodOf(T), u = 1 - toA(T, b.x) / PW, hunting = now < q.hunt;
  q.line = .44 - .08 * T.style - .07 * mood + P.line;
  const man = own ? own.team === U ? own : null : b.intended && b.intended.team === U && now < b.intendedUntil ? b.intended : null;
  if (S.phase !== 'play' || own && own.team === T) { q.hunt = 0; q.on = false; q.long = q.turn = q.side = 0; }
  else if (man) {
    q.on = u > q.line - (q.on ? .05 : 0);
    const free = own && !own.holding, K = (mood > 0 ? .6 : 1) * (1 - .15 * T.style) * q.vary, idle = free ? now - (own.movedAt ?? now) : 0;
    q.long = u < q.line ? q.long + (own && own.holding ? 0 : u < .25 ? dt : dt * .5) : Math.max(0, q.long - dt * 2); q.wait = Math.max(q.long / (P.long * K), idle / (P.idle * K));
    q.turn = free && Math.cos(own.face) * U.dir < -.5 ? q.turn + dt : 0; q.side = free && Math.abs(own.y - CY) > PH / 2 - 125 ? q.side + dt : 0;
    if (hunting) { if (u > q.line + .1) q.hunt = now; }
    else if (q.hunt) { q.hunt = 0; q.rest = now + P.cd * rnd(.8, 1.25) / (1 + .3 * T.style); q.vary = rnd(.8, 1.25); q.long = 0; }
    else {
      const go = (why, t) => { q.hunt = now + t; q.why = why; }, near = r => T.players.filter(p => !p.gk && p.state === 'run' && hyp(p.x - b.x, p.y - b.y) < r).length;
      let fresh = 0, n = 0; for (const p of T.players) if (p.role !== 'D' && !p.gk) { fresh += p.stamina; n++; }
      const fit = clamp(.35 + .75 * fresh / (n || 1), .4, 1) * (mood > 0 ? 1.6 : mood < 0 ? .5 : 1) * (1 + .6 * T.style);
      if (q.lost && free) { if (u < .55 && near(420) > 1 && Math.random() < P.lost * fit) go('lost', 5); q.lost = false; }
      else if (u < q.line && q.wait > 1) go(idle > P.idle * K ? 'idle' : 'long', 7);
      else if (u < q.line && now > q.rest) {
        // one go at each chance (q.key), and only with somebody near enough to make something of it
        const v = hyp(b.vx, b.vy), k = now - (man.badT ?? -9) < .7 ? ['touch', man.badT] : !own && b.vx * U.dir < -.6 * v && b.last && (b.last.x - man.x) * U.dir > 150 ? ['back', b.intendedUntil] : q.turn > .7 ? ['turn', own.gotBallAt] : q.side > .5 ? ['side', own.gotBallAt] : null;
        if (k && k[0] + k[1] !== q.key) { q.key = k[0] + k[1]; if (near(560) && Math.random() < P.odds * fit) go(k[0], rnd(4.3, 5.7)); }
      }
    }
  }
  // the whole team comes up behind a press, and drops off after it: neither happens at once
  q.blk += ((now < q.hunt ? .44 : .31 + .06 * T.style + .04 * mood) - q.blk) * (1 - Math.exp(-dt / 1.3));
}
// nobody's pressing: a forward (or a midfielder, if they've none near) keeps an eye on the ball
function pickShade(T, x, y) {
  let best = null, bd = 1e9; for (const p of T.players) { if (p.gk || p.role === 'D' || p.state !== 'run') continue; const d = hyp(p.x - x, p.y - y) + (p.role === 'F' ? 0 : 260) + (toA(T, p.x) > toA(T, x) + 20 ? 120 : 0) - (p === T.lastShade ? 90 : 0); if (d < bd) { bd = d; best = p; } }
  T.shade = T.lastShade = best;
}
function aiShade(p) {
  const T = p.team, q = T.prs, b = S.ball, o = b.owner, m = o || b.intended; if (!m) { p.dvx = p.dvy = 0; return; }
  const x = o ? b.x : m.x, y = o ? b.y : m.y, u = 1 - toA(T, x) / PW, gx = ownGoalX(T) - x, gy = CY - y, gl = hyp(gx, gy) || 1, d = hyp(x - p.x, y - p.y);
  const off = lerp(440, 215, clamp((u - .15) / Math.max(.05, q.line - .15), 0, 1)) * (1 - .4 * clamp(q.wait - .4, 0, .6) / .6), tx = x + gx / gl * off, ty = y + gy / gl * off * 1.15;   // (he edges up as you take longer)
  const at = o ? (o.vx * (p.x - o.x) + o.vy * (p.y - o.y)) / (d || 1) : 0; moveTo(p, tx, ty, false);
  const s = hyp(p.dvx, p.dvy), cap = RUN * p.spd * (at > 60 && d < 260 || hyp(tx - p.x, ty - p.y) > 300 ? 1 : .68); if (s > cap) { p.dvx *= cap / s; p.dvy *= cap / s; }
  p.faceTo = Math.atan2(y - p.y, x - p.x);
  if (o && d < 34 && p.tackleCD <= 0 && Math.random() < (p.sk || T.sk).tackle / 60) startTackle(p, (x - p.x) / (d || 1), (y - p.y) / (d || 1));   // (you've run it into him)
}
// the two who go with the presser: in the way of the two nearest passes. The ball back to the keeper is left on
function pressLanes(T, m) {
  const L = T.lanes = [], to = m.team.players.filter(r => r !== m && !r.gk && r.state === 'run').map(r => ({ r, d: hyp(r.x - m.x, r.y - m.y) })).filter(c => c.d > 70 && c.d < 700).sort((a, c) => a.d - c.d).slice(0, 2);
  for (const { r, d } of to) {
    const g = Math.min(T.sk.pr.gap, d * .4), x = r.x + (m.x - r.x) / d * g, y = r.y + (m.y - r.y) / d * g; let bq = null, bd = 850;
    for (const p of T.players) { if (p.gk || p.pos === 'CB' || p.state !== 'run' || p === T.presser || p === T.cover || p === T.chaser || L.some(l => l.p === p)) continue; const e = hyp(p.x - x, p.y - y) - (T.laneP && T.laneP.includes(p) ? 60 : 0); if (e < bd) { bd = e; bq = p; } }
    if (bq) L.push({ p: bq, x, y });
  }
  T.laneP = L.map(l => l.p);
}
function teamContext(dt) {
  const b = S.ball, own = b.owner;
  if (S.now - (S.predT || -9) > .05) { predictBall(); S.predT = S.now; }
  if (own && S.possTeam !== own.team.idx && S.phase === 'play') wonIt(own.team);
  if (own) { S.possTeam = own.team.idx; if (own.movedAt == null || own.movedAt < own.gotBallAt || hyp(own.vx, own.vy) > 60) own.movedAt = S.now; }
  for (const T of S.teams) {
    const wasOpp = T.oppHas;
    T.hasBall = !!own && own.team === T; T.oppHas = !!own && own.team !== T;
    if (T.oppHas && !wasOpp) T.lostAt = S.now;
    // which side they keep coming down (-1 to 1): it takes about a minute to notice, and the better levels lean that way
    if (T.oppHas && S.phase === 'play' && toA(S.teams[1 - T.idx], b.x) > PW * .45) T.hab = (T.hab || 0) + (clamp((b.y - CY) / 600, -1, 1) - (T.hab || 0)) * dt * .035;
    T.chaser = T.presser = T.cover = T.shade = T.lanes = null; T.guards = null; backLine(T); if (T.prs) pressBrain(T, own, dt);
    // the deepest outfield player of the other side: our forwards don't stand beyond it
    let line = 0; for (const q of S.teams[1 - T.idx].players) if (!q.gk) line = Math.max(line, toA(T, q.x));
    T.oppLine = line;
    if (S.phase === 'play' || S.phase === 'restart') teamBrain(T);
    let ctl = S.human === T.idx ? T.ctl : null;
    if (S.phase !== 'play') continue; const hunt = T.prs && S.now < T.prs.hunt, soft = T.prs && !hunt && !T.prs.on;
    if (!own) {
      if (T.tac && T.tac.p > 0 && S.possTeam !== T.idx && b.intended && b.intended.team !== T) cuMarks(T, null, b.intended, ctl);   // (pressing: they stay with their men while a pass is on its way)
      if (b.intended && b.intended.team === T && S.now < b.intendedUntil) {
        // meet the pass just before it arrives, unless an opponent could get to it first: then go and get it early
        const tArr = (b.arriveAt || 0) - S.now; let tOpp = 9;
        for (const q of S.teams[1 - T.idx].players) if (q.state === 'run' && !q.gk) tOpp = Math.min(tOpp, interceptFor(q).t);
        T.meetT = b.thr ? (tOpp < tArr - .12 ? 0 : Math.max(0, tArr - .07)) : tOpp < tArr + .1 ? 0 : Math.max(0, tArr - .45);   // (a throw: let it come down to him)
        if (b.intended !== ctl) { T.chaser = b.intended; T.chaseP = interceptFor(b.intended, T.meetT).pt; }
        continue;
      }
      let best = null, bt = 1e9, bp = null;
      if (T.gkCall > S.now - .05) continue;
      for (const p of T.players) {
        if (p.state !== 'run' && p.state !== 'tackle') continue;
        if (p.gk || barred(p)) continue;   // (the keeper makes up his own mind: gkLoose)
        const r = interceptFor(p), t = r.t;
        if (t < bt) { bt = t; best = p; bp = r.pt; }
      }
      if (!best || best === ctl) continue;
      if (ctl) {
        const rc = interceptFor(ctl).t;
        if (rc < bt + .35) continue;
      }
      // a pass of yours that nobody's going to cut out: they don't chase it round your own half
      const to = T.prs && b.intended && b.intended.team !== T && S.now < b.intendedUntil ? b.intended : null;
      if (to && soft && bt > interceptFor(to).t - .05) { pickShade(T, to.x, to.y); continue; }
      T.chaser = best; T.chaseP = bp; if (to && hunt) pressLanes(T, to);
    } else if (T.oppHas && !own.holding) {
      if (soft && !inDanger(T, own.x, own.y)) { pickShade(T, own.x, own.y); continue; }
      // the presser is whoever can get across the carrier's path soonest (someone in front of them, not someone chasing from behind)
      let best = null, bd = 1e9, second = null, sd = 1e9; const box = inDanger(T, own.x, own.y), mine = S.human === T.idx && !box;
      for (const p of T.players) {
        if (p.gk || p.state !== 'run' || p === ctl) continue;
        const d = interceptFor(p).t - (p === T.lastPresser ? .25 : 0) + (mine && p.pos === 'CB' && (hyp(p.x - own.x, p.y - own.y) > 90 || toA(T, p.x) > toA(T, own.x)) ? 1.3 : 0) + (T.prs && p.pos === 'CB' && toA(T, own.x) > PW * .45 ? 1.3 : 0);   // (centre backs don't go chasing out)
        if (d < bd) { second = best; sd = bd; best = p; bd = d; } else if (d < sd) { second = p; sd = d; }
      }
      if (ctl) {
        if (best && (hyp(ctl.x - own.x, ctl.y - own.y) < 150 || interceptFor(ctl).t < bd)) { if (box ? hyp(ctl.x - own.x, ctl.y - own.y) > 48 : T.tac && T.tac.p > 0) T.cover = second; else { T.cover = best; best = null; } }   // (pressing: two of them go, and a third covers)
      }
      else if (T.sk.cover) T.cover = second;
      if (mine && T.cover && T.cover.pos === 'CB') T.cover = null;   // (he stays in the line behind them)
      T.presser = T.lastPresser = best; setGuards(T, own, ctl); if (hunt) pressLanes(T, own); if (T.tac && T.tac.p > 0) cuMarks(T, own, own, ctl);
    }
  }
}
function predictBall() {
  PRED.length = 0; const b = S.ball;
  if (b.owner) { const o = b.owner; for (let i = 0; i <= 30; i++) { const t = i * .1; PRED.push({ t, x: o.x + o.vx * t, y: o.y + o.vy * t, z: 0 }); } return; }
  const o = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, spin: b.spin, gf: b.gf, qd: b.qd }, h = .05;
  PRED.push({ t: 0, x: o.x, y: o.y, z: o.z });
  for (let i = 1; i <= 64; i++) {
    ballStep(o, h);
    if (i % 2 === 0) PRED.push({ t: i * h, x: clamp(o.x, -20, PW + 20), y: clamp(o.y, -20, PH + 20), z: o.z });
  }
}
// one step of a loose ball: gravity, air drag and curl in the air, bouncing, then rolling friction on the grass.
// The ball itself and everything that predicts it use this, so predictions match what really happens. Returns the bounce speed.
function ballStep(o, dt) {
  if (o.z > 0 || o.vz > 0) {
    o.vz -= GRAV * o.gf * dt;
    if (o.qd) { const f = Math.exp(-(AIR_K + o.qd * Math.hypot(o.vx, o.vy, o.vz)) * dt); o.vx *= f; o.vy *= f; o.vz *= f; }
    else { const f = Math.exp(-AIR_K * dt); o.vx *= f; o.vy *= f; }
    // a curled ball keeps its speed but its direction turns (sidespin pushes it sideways)
    if (o.spin) { const a = o.spin * dt, c = Math.cos(a), n = Math.sin(a), vx = o.vx; o.vx = vx * c - o.vy * n; o.vy = vx * n + o.vy * c; o.spin *= Math.exp(-SPIN_K * dt); }
    // a knuckleball (a power shot with almost no spin): it wobbles from side to side, so nobody can read it exactly
    if (o.kn) { o.knT += dt; const v = hyp(o.vx, o.vy) || 1, f = Math.sin(o.knT * 9 + o.knP) * o.kn * dt, vx = o.vx; o.vx -= o.vy / v * f; o.vy += vx / v * f; }
  }
  o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
  let imp = 0;
  if (o.z <= 0) { o.z = 0; o.spin = 0; o.gf = 1; o.qd = 0; o.kn = 0; if (o.vz < -70) { imp = -o.vz; o.vz = imp * .5; o.vx *= .86; o.vy *= .86; } else o.vz = 0; }
  if (o.z === 0 && o.vz === 0) { const sp = hyp(o.vx, o.vy); if (sp > 0) { const ns = Math.max(0, sp - (ROLL_C + ROLL_Q * sp * sp) * dt); o.vx *= ns / sp; o.vy *= ns / sp; } }
  return imp;
}
// follow a copy of a ball until it crosses the line x = X: when, and where (y and height), or null if it never gets there.
// sk scales the curl (a keeper who only half reads the bend expects only half of it)
function simFlight(b, X, maxT, sk = 1) {
  const o = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, spin: (b.spin || 0) * sk, gf: b.gf || 1, qd: b.qd || 0 }, s0 = Math.sign(X - o.x);
  if (!s0) return { t: 0, y: o.y, z: o.z };
  for (let t = DT; t <= maxT + 1e-9; t += DT) {
    const px = o.x, py = o.y, pz = o.z;
    ballStep(o, DT);
    if (Math.sign(X - o.x) !== s0) { const k = (X - px) / ((o.x - px) || 1e-9); return { t: t - DT + k * DT, y: lerp(py, o.y, k), z: lerp(pz, o.z, k) }; }
    if (o.z === 0 && o.vz === 0 && hyp(o.vx, o.vy) < 5) return null;
  }
  return null;
}
// ground passes: the kick speed that gets the ball d units away still rolling at speed va, and how long that takes
const ROLL_S = Math.sqrt(ROLL_Q / ROLL_C), ROLL_T = 1 / Math.sqrt(ROLL_C * ROLL_Q);
const rollKick = (d, va) => Math.sqrt(Math.max(va * va, ((ROLL_C + ROLL_Q * va * va) * Math.exp(2 * ROLL_Q * d) - ROLL_C) / ROLL_Q));
const rollTime = (v0, va) => ROLL_T * (Math.atan(v0 * ROLL_S) - Math.atan(va * ROLL_S));
// a firm pass that is still easy to control when it arrives: a bit quicker over longer distances
const arriveSpeed = d => clamp(200 + d * .09, 210, 300);
// ...and if an opponent could step into its path before it gets there, hit it firmer to beat them (as far as that's possible)
function passPace(p, tx, ty, d) {
  const b = S.ball, ux = (tx - b.x) / d, uy = (ty - b.y) / d, base = arriveSpeed(d); let va = base, ok = false;
  for (const k of [0, 70, 140, 210]) {
    va = base + k; const v0 = rollKick(d, va), k0 = ROLL_C + ROLL_Q * v0 * v0; ok = true;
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

// ---------- the team brain: movement off the ball ----------
// Everyone has a home spot in the formation (homePos). A few times a second each side with the ball also looks at who's got it and how
// tightly he's being pressed, and gives a player or two a job (p.job) that takes them out of their spot for a moment:
//   short: come and offer a pass he can actually play, each at a different angle, one of them forwards if there's a way
// The rest shift a few steps (p.off) to where they can be seen past their opponents. Jobs go by position, never by formation.
const HOLD = { CB: .5, FB: .32, WM: .22, CM: .16, ST: .22 };   // how reluctant each position is to leave its spot
const SHORT_R = [165, 235, 315], SHORT_N = 20, PRESSED = 230;
// how clear the way is from (x1, y1) to (x2, y2): the nearest any opponent is to that line
function laneGap(O, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1; let m = 1e9;
  for (const q of O) { const t = ((q.x - x1) * dx + (q.y - y1) * dy) / L2; if (t < .05) continue; const u = Math.min(1, t), d = hyp(q.x - x1 - dx * u, q.y - y1 - dy * u); if (d < m) m = d; }
  return m;
}
function teamBrain(T) {
  const b = S.ball, own = b.owner, R = S.restart;
  // who's got it, or is about to
  let c = null, cx = 0, cy = 0;
  if (S.phase === 'restart') { if (R && (R.kind === 'throw' || R.kind === 'free') && R.team === T.idx) { c = R.taker; cx = R.px; cy = R.py; } }
  else if (own) { if (own.team === T && !(own.gk && own.holding)) { c = own; cx = c.x + c.vx * .35; cy = c.y + c.vy * .35; } }
  else if (b.intended && b.intended.team === T && S.now < b.intendedUntil) { c = b.intended; const a = c.autoT && c.autoUntil > S.now ? c.autoT : c; cx = a.x; cy = a.y; }
  // (a ricochet or a loose touch: they carry on for a moment, unless the other side has it)
  if (!c && T.att && S.phase === 'play' && !own && !(b.intended && b.intended.team !== T && S.now < b.intendedUntil) && S.now - T.attAt < .45) return;
  T.att = !!c; if (c) T.attAt = S.now;
  if (!c) { if (T.jobs) { for (const p of T.players) { p.job = null; p.off = null; } T.jobs = 0; } T.brainT = 0; return; }
  if (c !== T.brainC) { T.brainC = c; T.brainT = Math.min(T.brainT, S.now + .05); }
  if (S.now < T.brainT) return;
  T.brainT = S.now + .2;
  if (S.phase === 'restart' && R.kind === 'throw') { throwBrain(T, R); return; }
  const O = S.teams[1 - T.idx].players.filter(q => q.state !== 'fallen'), near = (x, y) => { let m = 1e9; for (const q of O) { const d = hyp(q.x - x, q.y - y); if (d < m) m = d; } return m; };
  const dn = near(cx, cy), ca = toA(T, cx); if (dn < PRESSED || S.phase === 'restart') T.pressAt = S.now;
  const pressed = S.now - (T.pressAt ?? -9) < 1.2, busy = T.players.filter(p => p.job && p.job.kind === 'short' && S.now - p.job.at < 1.1).length, want = Math.min(T.sk.help, Math.max(busy, pressed ? T.sk.help : T.sk.help > 1 ? 1 : 0));
  // the places a pass could be played to around him, and how good each is whoever goes there
  const pts = []; if (S.phase === 'play') runBrain(T, c, cx, cy, ca, O);
  if (want) for (const r of SHORT_R) for (let i = 0; i < SHORT_N; i++) {
    const an = i / SHORT_N * TAU, x = cx + Math.cos(an) * r, y = cy + Math.sin(an) * r; if (x < 60 || x > PW - 60 || y < 50 || y > PH - 50) continue;
    const gap = laneGap(O, cx, cy, x, y), sp = near(x, y); if (gap < 30 || sp < 62) continue;
    pts.push({ x, y, an, a: toA(T, x), s: Math.min(gap, 85) * .9 + Math.min(sp, 170) * .6 + clamp(toA(T, x) - ca, -200, 250) * .1 - Math.abs(r - 235) * .08 });
  }
  const free = T.players.filter(p => !p.gk && p !== c && p.state === 'run' && !isCtl(p) && T.chaser !== p && !(p.autoUntil > S.now) && !(p.job && p.job.kind === 'run')), homes = new Map(), got = [];
  for (const p of free) { const was = p.off; p.off = null; homes.set(p, homePos(p)); p.off = was; }
  for (let k = 0; k < want; k++) {
    let best = null;
    for (const p of free) {
      if (got.some(g => g.p === p || (p.pos === 'ST' && g.p.pos === 'ST') || (p.role === 'D' && g.p.role === 'D'))) continue;
      const h = homes.get(p), J = p.job;
      if (hyp(p.x - cx, p.y - cy) > (pressed ? 640 : 480)) continue;
      for (const q of pts) {
        const go = hyp(q.x - p.x, q.y - p.y); if (go > 430) continue;
        if (p.role === 'F' && (ca > PW * .6 || q.a < ca - 20)) continue;   // (near goal the forwards stay up; elsewhere they drop in front of him, not behind him)
        if (p.pos === 'CB' && q.a > Math.max(ca + 30, toA(T, h.x) + 60)) continue;   // (centre backs offer a way back, they don't wander off upfield)
        let s = q.s - go * .3 - Math.max(0, hyp(q.x - h.x, q.y - h.y) - 90) * HOLD[p.pos];
        if (J) s += (S.now - J.at < 1.1 ? 75 : 34) - Math.min(24, hyp(q.x - J.x, q.y - J.y) * .16);   // (once he's going, he goes)
        for (const g of got) { const da = Math.abs(angDiff(g.an, q.an)); if (da < 1.25) s -= (1.25 - da) * 95; if (g.fwd ? q.a < ca : q.a > ca + 40) s += 22; }
        if (s > (best ? best.s : -1e9)) { let cr = 0; for (const m of T.players) if (m !== p && m !== c && hyp(m.x - q.x, m.y - q.y) < 105) cr++; s -= cr * 55; if (s > (best ? best.s : -1e9)) best = { p, x: q.x, y: q.y, an: q.an, fwd: q.a > ca + 40, s }; }
      }
    }
    if (!best) break; got.push(best);
  }
  T.jobs = 1;
  for (const p of T.players) {
    const g = got.find(q => q.p === p);
    if (p.job && p.job.kind === 'run') continue;
    if (!g) { p.job = null; continue; }
    // a marked man steps away first, to come back into the space he's made, unless there's no time for that
    if (!p.job) p.job = { kind: 'short', at: S.now, feint: dn > 110 && near(p.x, p.y) < 95 ? S.now + .3 : 0 };
    Object.assign(p.job, { x: g.x, y: g.y, c, hurry: pressed });
  }
  // the others: a few steps to where he can be found
  for (const p of T.players) if (p.job) p.off = null;
  for (const p of free) {
    if (p.job) continue;
    const h = homes.get(p); let bs = -1e9, bx = 0, by = 0;
    for (let i = 0; i < 13; i++) {
      const r = i === 0 ? 0 : i < 7 ? 70 : p.role === 'F' ? 170 : 130, an = i * TAU / 6 + (i > 6 ? .5 : 0), ox = Math.cos(an) * r, oy = Math.sin(an) * r, x = h.x + ox, y = h.y + oy; if (x < 40 || x > PW - 40 || y < 40 || y > PH - 40) continue;
      if (p.pos === 'CB' && ox * T.dir > 80) continue;
      const s = Math.min(laneGap(O, cx, cy, x, y), 70) * .8 + Math.min(near(x, y), 150) * .55 + (p.role === 'F' ? clamp(ox * T.dir, -80, 60) * .15 : 0) - r * .2 - (p.off ? hyp(ox - p.off.x, oy - p.off.y) * .12 : 0);
      if (s > bs) { bs = s; bx = ox; by = oy; }
    }
    p.off = { x: bx, y: by };
  }
}
// forward runs, a few at a time, and somebody always stays back (the centre backs, and one full back):
//   behind: a striker or a winger goes in behind their last line, through the biggest gap; overlap: the full back goes round the outside of
//   the man with the ball; late: a midfielder arrives at the edge of the box; box: with the ball out wide near goal, near post, far post and the penalty spot
const runners = T => T.players.filter(p => p.job && p.job.kind === 'run' && p.job.type !== 'box').length;
function runBrain(T, c, cx, cy, ca, O) {
  const go = (p, type, x, y, dur) => { p.job = { kind: 'run', type, x: clamp(x, 45, PW - 45), y: clamp(y, 45, PH - 45), at: S.now, until: S.now + dur, c }; p.off = null; p.runCd = S.now + dur + rnd(2.5, 5) * T.sk.rest; };
  for (const p of T.players) { const J = p.job; if (J && J.kind === 'run' && (S.now > J.until || p === c)) p.job = null; if (p.gg) { if (S.now - p.gg.at < .5 && p !== c && p.state === 'run' && !isCtl(p)) go(p, 'one-two', p.gg.x, p.gg.y, 1.7); p.gg = null; } }
  const can = p => p !== c && !p.gk && p.state === 'run' && !isCtl(p) && T.chaser !== p && !(p.autoUntil > S.now), side = Math.sign(cy - CY) || 1, sk = T.sk;
  // the box: from out wide the ball's coming in
  if (ca > PW - 780 && Math.abs(cy - CY) > 330) {
    const spots = [[PW - 95, -78], [PW - 150, 95], [PW - 290, 0], [PW - 185, 215]];
    for (const [i, s] of spots.entries()) {
      if (i >= 1 + sk.runs) break; const x = fromA(T, s[0]), y = CY - side * s[1]; let who = T.players.find(p => p.job && p.job.type === 'box' && p.job.i === i && can(p)), m = 620;
      if (!who) for (const p of T.players) { if (!can(p) || p.role === 'D' || p.job && p.job.type === 'box') continue; const d = hyp(p.x - x, p.y - y) - (p.role === 'F' && i < 2 ? 200 : 0); if (d < m) { m = d; who = p; } }
      if (who) { const at = who.job && who.job.type === 'box' ? who.job.at : S.now; go(who, 'box', x, y, .7); who.job.i = i; who.job.at = at; who.runCd = S.now + 1; }
    }
    return;
  }
  const fast = S.now < (T.fast || 0), max = sk.runs + (fast ? 1 : 0) + (moodOf(T) > 0 ? 1 : 0) - (moodOf(T) < 0 ? 1 : 0); if (S.now < (T.runT || 0) || runners(T) >= max || ca < PW * (sk.runs > 2 ? .2 : .27)) return;
  let best = null; const see = o => { o.s += rnd(0, .8); if (!best || o.s > best.s) best = o; };
  for (const p of T.players) {
    if (!can(p) || S.now < (p.runCd || 0) || p.pos === 'CB' || p.job && S.now - p.job.at < .5) continue; const a = toA(T, p.x), d = hyp(p.x - cx, p.y - cy);
    if ((p.pos === 'ST' || p.pos === 'WM') && T.oppLine < PW - 300 && a > T.oppLine - 420 && d < 950) {
      const ta = Math.min(PW - 130, Math.max(T.oppLine, a) + 240); let by = p.y, bg = -1;
      for (const o of [-190, -95, 0, 95, 190]) { const y = p.y + o; if (y < 70 || y > PH - 70) continue; let g = 1e9; for (const q of O) if (!q.gk) g = Math.min(g, hyp(toA(T, q.x) - T.oppLine, q.y - y)); g -= Math.abs(o) * .15; if (g > bg) { bg = g; by = y; } }
      see({ p, type: 'behind', x: fromA(T, ta), y: lerp(by, CY, .12), dur: 2.1, s: 1 + Math.min(bg, 160) / 160 + (p.pos === 'WM' && Math.sign(p.y - CY) !== side ? .3 : 0) });
    }
    if (p.pos === 'FB' && !(T.tac && T.tac.a < 0) && Math.sign(p.y - CY) === side && Math.abs(cy - CY) > 260 && ca > PW * .4 && ca < PW - 300 && d < 620 && c.pos !== 'FB' && !T.players.some(q => q.pos === 'FB' && q !== p && q.job && q.job.kind === 'run')) see({ p, type: 'overlap', x: fromA(T, Math.min(PW - 150, ca + 280)), y: CY + side * (PH / 2 - 75), dur: 2.6, s: 1.7 });
    if (p.pos === 'CM' && !(T.tac && T.tac.a < 0) && ca > PW * (T.tac && T.tac.a > 0 ? .5 : .58) && a < PW - 380) see({ p, type: 'late', x: fromA(T, PW - rnd(330, 470)), y: CY + (Math.sign(p.y - CY) || 1) * rnd(20, 190), dur: 2.3, s: 1.3 });
  }
  if (best) { go(best.p, best.type, best.x, best.y, best.dur); T.runT = S.now + rnd(.5, 1.3) * (fast ? .4 : 1) * (sk.runs > 2 ? .5 : 1.1); }
}
function doJob(p) {
  const J = p.job, b = S.ball;
  if (J.kind === 'run') { const d = hyp(J.x - p.x, J.y - p.y); moveTo(p, J.x, J.y, d > 45); if (d < 40) { J.until = Math.min(J.until, S.now + (J.type === 'box' ? .7 : .35)); p.faceTo = Math.atan2(b.y - p.y, b.x - p.x); } return; }
  if (J.feint > S.now) { const dx = p.x - J.x, dy = p.y - J.y; moveTo(p, p.x + dx, p.y + dy, false); p.dvx *= .75; p.dvy *= .75; p.faceTo = Math.atan2(b.y - p.y, b.x - p.x); return; }
  const d = hyp(J.x - p.x, J.y - p.y); moveTo(p, J.x, J.y, J.hurry && d > 70 && p.stamina > .3);
  if (hyp(p.dvx, p.dvy) < 120) p.faceTo = Math.atan2(b.y - p.y, b.x - p.x);   // (nearly there: he opens up to receive it)
}
function aiTick(p, dt) {
  p.dvx = p.dvy = 0; p.sprinting = false;
  if (S.pk && S.pk.live && S.pk.keeper === p) { pkKeeper(S.pk, dt); return; }
  if (p.state !== 'run') return;
  const T = p.team, b = S.ball;
  if (p.gk) { aiKeeper(p, dt); return; }
  if (b.owner === p) { aiCarrier(p, dt); return; }
  if (T.shade === p) { aiShade(p); return; }
  if (T.chaser === p) { const c = T.chaseP; moveTo(p, c.x, c.y, hyp(c.x - p.x, c.y - p.y) > 70); return; }
  if (p.autoUntil > S.now && p.autoT) { moveTo(p, p.autoT.x, p.autoT.y, true); return; }
  const oppBall = b.owner && b.owner.team !== T;
  if (T.presser === p && oppBall) { aiPress(p, dt); return; }
  if (T.cover === p && oppBall) { aiCover(p); return; }
  if (T.guards && (oppBall || T.tac)) { const g = T.guards.find(g => g.p === p); if (g) { moveTo(p, g.x, g.y, hyp(g.x - p.x, g.y - p.y) > 30); p.faceTo = Math.atan2(b.y - p.y, b.x - p.x); return; } }
  if (T.lanes) { const g = T.lanes.find(g => g.p === p); if (g) { const d = hyp(g.x - p.x, g.y - p.y); moveTo(p, g.x, g.y, d > 90); p.faceTo = Math.atan2(b.y - p.y, b.x - p.x); return; } }
  if (p.job && T.att) { doJob(p); return; }
  // jog back into shape; only sprint when well out of position (and later still on the easier levels)
  // walk when nearly in place, jog when a bit out, sprint only when well out of position (later still on the easier levels)
  const h = homePos(p), d = hyp(h.x - p.x, h.y - p.y);
  // lost it with him the wrong side of the ball: he runs back (how willingly depends on the level), and jogs once he's behind it again
  const line = S.human === T.idx && p.role === 'D' && !T.hasBall && !T.att && d > 60 && (toA(T, p.x) > toA(T, h.x) + 25 || p.pos === 'CB' && d > 110);   // (your back line gets straight back into place)
  const hold = T.tac && T.tac.p < 0 && oppBall, back = line || hold && p.role !== 'F' && d > 230 && toA(T, p.x) > toA(T, b.x) + 40   // (holding their shape: they only run if the ball's got past them, and otherwise take their time, which costs them less)
    || oppBall && T.sk.track && p.role !== 'F' && toA(T, b.x) < PW * .72 && toA(T, p.x) > toA(T, b.x) - 120 && d > 200 - 120 * T.sk.track;
  moveTo(p, h.x, h.y, back || d > (hold ? 420 : oppBall ? 260 : 340) / Math.max(.6, T.sk.speed * T.sk.speed));
  const s = hyp(p.dvx, p.dvy), cap = back ? 1e9 : Math.max(40, d * 1.5); if (s > cap) { p.dvx *= cap / s; p.dvy *= cap / s; }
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
  const ck = R && R.kind === 'corner' && R.team === T.idx && p.role !== 'D' ? T.players.filter(q => q.role !== 'D' && !q.gk).indexOf(p) - (T.players.filter(q => q.role !== 'D' && !q.gk).length - CORNER_SLOTS.length) : -1;
  if (ck >= 0) {   // (with more midfielders and forwards than places in the box, the first of them in the list hang back)
    const s = CORNER_SLOTS[ck];
    return { x: fromA(T, s[0]), y: CY + s[1] * (R.py < CY ? 1 : -1) };
  }
  // the team moves as a block that follows the ball: deeper and narrower without it, longer and wider with it
  let back, depth, width, shift; const att = T.hasBall || T.att, def = T.oppHas || (!att && S.teams[1 - T.idx].att);   // (a pass on its way to a team-mate still counts as having it)
  const mood = moodOf(T) * PW * .035;
  if (att) { back = clamp(ba - PW * .37, PW * .1, PW * .5) + mood; depth = PW * .5; width = PH * .86; shift = .16; }
  else if (def) { back = clamp(ba - PW * .27, Math.max(PW * .055, Math.min(PW * .15, ba - 120)), PW * (T.prs ? T.prs.blk : .42)) + (T.prs ? 0 : Math.max(0, mood)); depth = PW * .3; width = PH * .58; shift = .37; }   // the back line holds around the edge of the box
  else { back = clamp(ba - PW * .3, PW * .08, PW * .45); depth = PW * .38; width = PH * .72; shift = .26; }
  if (T.tac) [back, depth, width, shift] = cuBlock(T, def, ba, [back, depth, width, shift]);
  if (def && S.human === T.idx && p.pos === 'CB') shift = .24;   // (your centre backs stay in the middle when it's out wide)
  let a = back + (f.x - T.span.lo) / T.span.len * depth, y = CY + (f.y - .5) * width + (b.y - CY) * shift;
  // the wingers stay out by the line and level with the ball or ahead of it, so there's always a way out to them
  if (att && p.pos === 'WM') { a += PW * .1; y = CY + Math.sign(f.y - .5) * PH * .41 + (b.y - CY) * .08; }
  if (def && T.sk.smart && S.human !== T.idx) y += clamp(T.hab || 0, -.7, .7) * 110;
  if (att) {
    if (T.tac && T.tac.a) a += cuForward(T.tac.a, p, (f.y - .5) * (b.y - CY) > 0, ba);
    else if (p.pos === 'FB' && (f.y - .5) * (b.y - CY) > 0 && ba > PW * .45) a += PW * .1;   // the full back on the ball's side gets forward
    if (p.role === 'F') a = Math.max(a, Math.min(PW - 260, ba + 140));                   // strikers stay ahead of the ball
    a = Math.min(a, T.oppLine + (p.role === 'F' ? 25 : -40));                             // but nobody hangs around behind their defence
  }
  if (R && R.kind === 'corner' && R.team !== T.idx && p.role !== 'F') a = Math.min(a, BOX_D - 60);   // defending a corner: back into the box
  // one of your centre backs is out of position: the others close the gap he's left
  const H = def && S.human === T.idx ? T.hole : null; if (H && H.p !== p) {
    if (p.pos === 'CB') y = lerp(y, H.y, .42); else if (p === H.cm) { a = Math.min(a, H.a + 45); y = lerp(y, H.y, .8); }
    else if (p.pos === 'FB' && (f.y - .5) * (H.y - (CY + (b.y - CY) * .24)) > 0) y = lerp(y, H.y, .45);
  }
  a = clamp(a, 60, PW - 110); y = clamp(y, 40, PH - 40);
  let x = fromA(T, a);
  if (att) {
    // drift away from the nearest opponent to offer a pass
    const q = nearestOpp(x, y, T);
    if (q) { const d = hyp(q.x - x, q.y - y); if (d < 140 && d > .1) { const k = (140 - d) * .6 / d; x += (x - q.x) * k; y += (y - q.y) * k; } }
    if (p.off) { x += p.off.x; y += p.off.y; }
  } else if (def && p.role !== 'F') {
    // pick up the nearest opponent in your zone and stay between them and goal
    const q = nearestOpp(x, y, T, true);
    if (q && q !== b.owner && hyp(q.x - x, q.y - y) < 230) {
      const gx = ownGoalX(T), gdx = gx - q.x, gdy = CY - q.y, gl = hyp(gdx, gdy) || 1;
      const nb = toA(T, q.x) < BOX_D + 60 && !T.sk.track, a0 = x, y0 = y;   // (in the box your side marks tight too)
      const k = nb ? .8 : .5 + (T.sk.track || 0) * (toA(T, q.x) < PW * .4 ? .35 : .1), g = nb ? 40 : 70 - 30 * (T.sk.track || 0);   // (tighter near their own goal)
      x = lerp(x, q.x + gdx / gl * g, k); y = lerp(y, q.y + gdy / gl * g, k);
      if (p.pos === 'CB' && S.human === T.idx) { x = a0 + clamp(x - a0, -50, 50); y = y0 + clamp(y - y0, -95, 95); }   // (your centre backs don't get dragged about by a runner)
    }
  }
  return { x: clamp(x, 20, PW - 20), y: clamp(y, 20, PH - 20) };
}
function aiPress(p, dt) {
  const o = S.ball.owner, T = p.team, sk = p.sk || T.sk, b = S.ball;
  // a moment to react to the new ball carrier before closing them down
  const box = inDanger(T, o.x, o.y); if (S.now - T.lostAt < sk.react * (box ? .4 : 1)) { p.dvx = p.vx * .9; p.dvy = p.vy * .9; return; }
  const gx = ownGoalX(T), gdx = gx - b.x, gdy = CY - b.y, gl = hyp(gdx, gdy) || 1, d = hyp(b.x - p.x, b.y - p.y);
  // just past the line where they start he holds off a bit more, and gets tighter the further you come
  const q = T.prs, ez = q && S.now >= q.hunt ? 1 - clamp((1 - toA(T, o.x) / PW - q.line) / .13, 0, 1) : 0, hold = sk.contain + 45 * ez;
  // (your own team-mates only close down in the zone they press in: further up they shadow it from a distance)
  const engaged = !sk.pressLine || toA(T, o.x) < sk.pressLine * PW || d < 150;
  // standing still with it: no need to wait for a mistake, he goes in and takes it
  const still = S.now - (o.movedAt ?? S.now) > sk.still;
  // near their own goal nobody waits: get to him and get in the way of the shot
  const danger = box || !sk.pressLine && toA(T, o.x) < 620 && Math.abs(o.y - CY) < 420;
  const off = !engaged ? 210 : still || p.stepUntil > S.now ? 2 : danger ? sk.contain * .4 : hold;
  const tx = b.x + o.vx * .3 + gdx / gl * off, ty = b.y + o.vy * .3 + gdy / gl * off;
  // sprint to close down from far away, or to chase a carrier who is getting away (never on Easy)
  const away = (o.vx * (o.x - p.x) + o.vy * (o.y - p.y)) / (d || 1);
  moveTo(p, tx, ty, engaged && (box && d > 45 || hyp(tx - p.x, ty - p.y) > sk.sprintFrom || (sk.sprintFrom < 1e8 && away > 60 && d > hold + 25)));
  if (!engaged) { const s = hyp(p.dvx, p.dvy), cap = RUN * .8 * p.spd; if (s > cap) { p.dvx *= cap / s; p.dvy *= cap / s; } p.sprinting = false; return; }
  // wait off the ball, then every so often step in to try and win it; if the carrier runs straight at you, stand your ground
  const at = (o.vx * (p.x - o.x) + o.vy * (p.y - o.y)) / (d || 1);
  if (p.stepUntil < S.now && ((d < hold + 30 && Math.random() < sk.stepIn * (1 - .55 * ez) * dt) || (at > 120 && d < sk.contain + 60))) p.stepUntil = S.now + rnd(.35, .6);
  if (p.tackleCD > 0) return;
  const bd = d || 1;
  if (bd < 30 && Math.random() < sk.tackle * (still ? 2.5 : box ? 2.1 : danger ? 1.6 : 1) * dt) startTackle(p, (b.x - p.x) / bd, (b.y - p.y) / bd);
  else if (bd < 48 && bd > 26 && Math.random() < sk.slide * (box ? .35 : 1) * dt) startSlide(p, (b.x - p.x) / bd, (b.y - p.y) / bd);
}
function aiCover(p) { const o = S.ball.owner, T = p.team, gx = ownGoalX(T), dx = gx - o.x, dy = CY - o.y, d = hyp(dx, dy) || 1, k = Math.min(T.sk.cover || 140, d * .4), x = o.x + dx / d * k, y = o.y + dy / d * k; moveTo(p, x, y, !T.sk.cover || hyp(x - p.x, y - p.y) > 90); }
function aiCarrier(p, dt) {
  if (p.wind) { windTick(p, dt); return; }
  const T = p.team, sk = p.sk || T.sk, gx = oppGoalX(T), dG = hyp(gx - p.x, CY - p.y), press = nearestOppDist(p.x, p.y, T), a = toA(T, p.x);
  // good long-range shooters will try from a little further out, poor ones not as far
  const range = sk.range + (p.st.lng - 62) * 2.5, on = dG < range && atFeet(p);
  // one that comes to him right in front of goal: hit it first time
  if (p.snap) { p.snap = false; if (on && Math.abs(angDiff(p.face, Math.atan2(CY - p.y, gx - p.x))) < 1.5 && shotWorth(T, S.ball.x, S.ball.y) > sk.need) { aiShoot(p, dG); return; } }
  p.decideT -= dt; p.lookT = (p.lookT || 0) - dt;
  if (aiBeat(p, dG)) return;
  const own = on ? shotWorth(T, S.ball.x, S.ball.y) : 0;
  // near goal he looks up more often than he decides anything else. He shoots when the chance is good enough, and settles for less when he's
  // about to lose it or there's no way to get closer
  if (on && p.lookT <= 0 && S.now - p.gotBallAt > sk.settle * .75) {
    p.lookT = rnd(.12, .22) + sk.react * .3;
    const closer = press > 60 && spaceAhead(p), need = sk.need * (closer ? 1.25 : press < 45 ? .5 : .75) * Math.max(.3, 1 + randn() * sk.judge);
    // (from outside the box: fairly central, not too far, a clear sight of goal and time to hit it)
    const far = dG > 430 && dG < 500 + (p.st.lng - 62) && Math.abs(S.ball.y - CY) < 200 && press > 50 && Math.random() < sk.dare * clamp((p.st.lng - 45) / 25, .5, 1.2) && shotLane(T, S.ball.x, S.ball.y);
    if (own > need || far) { aiShoot(p, dG); return; }
  }
  if (p.tk && takeOn(p, press)) return;
  // near his own goal with somebody closing in there's no time for a look: the safe pass if there is one, or away with it
  if (a < PW * .3 && press < 85 && p.lookT <= 0 && !p.gk && S.now - p.gotBallAt > (a < PW * .17 ? .04 : .1) + sk.react * .4 && atFeet(p)) {
    p.lookT = .12 + sk.react * .3; const bp = bestPass(p, 900);
    if (bp && bp.od > (press < 50 ? .74 : .84)) { playPass(p, bp); return; }
    if (press < (a < PW * .18 ? 75 : 50) && clearIt(p)) return;   // (not into a man right in front of him: then he turns away first)
  }
  if (p.decideT <= 0 && S.now - p.gotBallAt > (p.look ?? sk.look) * clamp((press - 25) / 95, .15, 1) && atFeet(p)) {
    p.decideT = sk.decide * rnd(.7, 1.3);
    // what it's worth to keep it and carry it, against the best pass he can see. The longer he's had it, the more he looks to move it
    const keep = press < 45 ? .55 : press < 90 ? .78 : press < 140 ? .92 : .98, up = spaceAhead(p) ? 150 : 30, held = S.now - p.gotBallAt, mood = moodOf(T);
    const stay = worth(T, p.x + T.dir * up, p.y) * (.6 + .4 * Math.min(1, press / 150)) * keep - (1 - keep) * lossAt(T, p.x) + sk.keep * clamp(1.5 - held * .35, 0, 1.5) * (mood < 0 ? .4 : 1);
    const bp = bestPass(p, 1150);
    const duel = canTake(p);
    if (duel && Math.random() < sk.flair * (p.pos === 'WM' ? 1 : p.pos === 'ST' ? .8 : a > PW * .42 ? .5 : 0) && !(bp && bp.s > stay + .06)) { p.tk = duel; takeOn(p, press); return; }
    if (bp && bp.s > stay) { playPass(p, bp); return; }
  }
  carry(p, press, dt);
}
function clearIt(p) {
  // over nobody's head: the clearest way out, a bit towards the side he's on
  const T = p.team, b = S.ball, O = S.teams[1 - T.idx].players, sd = Math.sign(p.y - CY) || 1; let best = 0, bs = -1e9;
  for (let i = -4; i <= 4; i++) {
    const an = i * .3, ux = Math.cos(an) * T.dir, uy = Math.sin(an) * sd; let s = i * .05 - Math.abs(i) * .07; if (Math.abs(b.y + uy * 700 - CY) > PH / 2 - 130) s -= .7;
    for (const o of O) { const f = (o.x - b.x) * ux + (o.y - b.y) * uy, q = Math.abs((o.x - b.x) * uy - (o.y - b.y) * ux); if (f > -5 && f < 170 && q < 50) s -= (1 - f / 200) * 2; }
    if (s > bs) { bs = s; best = an; }
  }
  if (bs < -.75) return false;
  const d = rnd(700, 900); loftTo(p, b.x + Math.cos(best) * T.dir * d, b.y + Math.sin(best) * sd * d, null); return true;
}
const spaceAhead = p => nearestOppDist(p.x + p.team.dir * 130, p.y, p.team) > 110;
// where he takes it: a winger down his line and then in towards goal, anyone else at the goal
function carry(p, press, dt) {
  const T = p.team, a = toA(T, p.x), off = p.y - CY, wide = p.pos === 'WM' || p.pos === 'FB'; let tx, ty;
  if (wide && a < PW - 420 && Math.abs(off) > 250) { tx = a + 400; ty = CY + Math.sign(off) * Math.min(PH / 2 - 140, Math.abs(off) + 40); }
  else if (a > PW - BOX_D - 260) { tx = PW - 150; ty = CY + clamp(off * .35, -70, 70); }
  else { tx = a + 420; ty = CY + off * .8; }
  steer(p, fromA(T, tx) - p.x, ty - p.y, press, dt);
}
// he looks round for the way he can go: near the way he wants, away from anyone who could get to him, not off the pitch, no needless turning.
// With a clear run he opens up; with somebody right on him he gets his body in between
function steer(p, wx, wy, press, dt) {
  const T = p.team, sk = T.sk, wl = hyp(wx, wy) || 1; wx /= wl; wy /= wl;
  if (p.sdA == null || S.now > (p.sdT || 0)) {
    const O = [], hv = hyp(p.vx, p.vy), hx = hv > 30 ? p.vx / hv : Math.cos(p.face), hy = hv > 30 ? p.vy / hv : Math.sin(p.face); let bs = -1e9, bp = 0;
    for (const q of S.teams[1 - T.idx].players) if (q.state !== 'fallen' && hyp(q.x - p.x, q.y - p.y) < 300) O.push(q);
    for (let i = 0; i < 20; i++) {
      const an = Math.atan2(wy, wx) + i / 20 * TAU, dx = Math.cos(an), dy = Math.sin(an); let pen = 0;
      for (const q of O) for (const t of [.2, .45, .8]) { const d = hyp(q.x + q.vx * t * .7 - p.x - dx * 175 * t, q.y + q.vy * t * .7 - p.y - dy * 175 * t) - 70 * t; pen = Math.max(pen, clamp((48 - d) / 48, 0, 1) * (1.15 - t * .5)); }
      const nx = p.x + dx * 110, ny = p.y + dy * 110, s = dx * wx + dy * wy + (dx * hx + dy * hy) * .35 - pen * 1.9 - (nx < 40 || nx > PW - 40 || ny < 40 || ny > PH - 40 ? 1.6 : 0);
      if (s > bs) { bs = s; bp = pen; p.sdA = an; }
    }
    p.sdT = S.now + rnd(.09, .16) + sk.react * .15; p.sdP = bp;
    if (Math.abs(angDiff(Math.atan2(hy, hx), p.sdA)) > 2 && hv > 90 && S.now > (p.skT || 0) && atFeet(p)) { const q = skillMan(p, Math.atan2(hy, hx)); if (q && Math.random() < SK.use[skLv(T)] * clamp((skDri(p) - 68) / 18, 0, 1)) startSkill(p, q, 'drag', Math.atan2(hy, hx), p.sdA); }
  }
  const dx = Math.cos(p.sdA), dy = Math.sin(p.sdA), q = nearestOpp(p.x, p.y, T, true);
  // (a clear run: nobody near the next eight metres of it)
  const open = p.sdP < .1 && nearestOppDist(p.x + dx * 170, p.y + dy * 170, T) > 120 && dx * T.dir > -.2, past = q && ((q.x - p.x) * dx + (q.y - p.y) * dy) < press * .25;
  const go = open && p.stamina > .3 && (press > 90 || past || S.now < (T.fast || 0)) && toA(T, p.x) < PW - 260, sp = (go ? lerp(RUN, SPRINT, clamp(.35 + sk.carrySprint * .8, 0, 1)) : RUN * (press > 220 && toA(T, p.x) < PW * .4 ? .72 : 1)) * p.spd * .92;
  p.dvx = dx * sp; p.dvy = dy * sp; p.sprinting = go;
  if (q && press < 46 && p.sdP > .35) { const ux = (p.x - q.x) / press, uy = (p.y - q.y) / press; p.dvx = (ux * .75 + dx * .4) * RUN * .7; p.dvy = (uy * .75 + dy * .4) * RUN * .7; p.sprinting = false; }
}
// ---- taking a man on: he runs at him, shows him one side, cuts the other way and goes
function canTake(p) {
  const T = p.team, O = S.teams[1 - T.idx].players; let q = null, m = 210;
  for (const r of O) { if (r.gk || r.state === 'fallen') continue; const dx = (r.x - p.x) * T.dir, d = hyp(r.x - p.x, r.y - p.y); if (dx <= d * .55 && d < 110) return null; if (d < m && dx > d * .55) { m = d; q = r; } }
  if (!q || m < 45 || toA(T, p.x) > PW - 200 || p.stamina < .25) return null;
  // not into a crowd: nobody else close to where he'd come out on that side
  const room = s => { const x = q.x + T.dir * 90, y = q.y + s * 60; if (y < 45 || y > PH - 45) return -1; let n = 1e9; for (const r of O) if (r !== q && !r.gk && r.state !== 'fallen') n = Math.min(n, hyp(r.x - x, r.y - y)); return n; };
  const u = room(1), d = room(-1); if (Math.max(u, d) < 95) return null;
  return { q, at: S.now, t: S.now, ph: 0, side: u > d ? 1 : -1, both: Math.min(u, d) > 95 };
}
const TKP = { v: .85, tt: .34, d: 58, ft: .17, fa: .8, fmin: 80, th: 1.2, ct: .4, out: .5 };
function takeOn(p, press) {
  const K = p.tk, T = p.team, q = K.q, dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d, t = S.now - K.t, cl = (p.vx - q.vx) * ux + (p.vy - q.vy) * uy;
  if (S.now - K.at > 2.8 || q.state === 'fallen' || (K.ph < 2 && (d > 260 || ux * T.dir < .1))) { p.tk = null; return false; }
  const run = (an, v, spr) => { p.dvx = Math.cos(an) * v * p.spd * .92; p.dvy = Math.sin(an) * v * p.spd * .92; p.sprinting = !!spr; return true; };
  if (K.ph === 0) {
    for (const o of S.teams[1 - T.idx].players) if (o !== q && o.state === 'run' && hyp(o.x - p.x, o.y - p.y) < 95) { p.tk = null; return false; }   // (there's a second one: forget it)
    // he comes at him under control, and times it by how fast they're closing on each other
    if (d > TKP.d + Math.max(0, cl) * TKP.tt) return run(Math.atan2(uy * .8 + (CY - p.y) / 4000, ux), RUN * TKP.v);
    // against the way he's leaning, if there's room both sides
    const lean = q.vx * -uy + q.vy * ux; if (K.both && Math.abs(lean) > 25) K.side = Math.sign(-lean * T.dir);
    K.an = Math.atan2(uy, ux); K.s = K.side * T.dir; K.ph = d > TKP.fmin && Math.random() < T.sk.flair ? 1 : 2; K.t = S.now;
    // the good ones do it with a move
    if (S.now > (p.skT || 0) && atFeet(p) && Math.random() < SK.use[skLv(T)] * clamp((skDri(p) - 68) / 18, 0, 1)) { K.ph = 1; startSkill(p, q, Math.random() < .6 ? 'step' : 'cut', K.an, K.an + K.s * TKP.th); }
  }
  // a dip the wrong way, then hard across him, then straight on past
  if (K.ph === 1) { if (t < TKP.ft) return run(K.an - K.s * TKP.fa, RUN); K.ph = 2; K.t = S.now; }
  const by = (q.x - p.x) * T.dir < -6;
  if (K.ph === 2) { if (S.now - K.t < TKP.ct && !by) return run(K.an + K.s * TKP.th, SPRINT, true); K.ph = 3; K.t = S.now; }
  if (S.now - K.t > .8 || p.stamina < .1 || nearestOppDist(p.x + T.dir * 90, p.y, T) < 45) { p.tk = null; return false; }
  return run(Math.atan2(Math.sin(K.an + K.s * TKP.out), T.dir * Math.abs(Math.cos(K.an + K.s * TKP.out))), SPRINT, true);
}
// how good a chance is from here (0 to 1): how much of the goal he can see, then whether somebody's in the way
// (from outside the box there's more time to get a leg in, so the gap has to be bigger)
const laneW = (T, x, y) => 15 + 15 * clamp((hyp(oppGoalX(T) - x, CY - y) - 380) / 80, 0, 1);
const shotLane = (T, x, y) => { const gx = oppGoalX(T), w = laneW(T, x, y); return [-1, 1].some(s => !laneBlocked(T, x, y, gx, CY + s * (GW / 2 - 24), w, true)); };
function shotWorth(T, x, y) {
  const gx = oppGoalX(T), see = Math.abs(angDiff(Math.atan2(CY - GW / 2 - y, gx - x), Math.atan2(CY + GW / 2 - y, gx - x)));
  if (see < .2) return 0;
  return (shotLane(T, x, y) ? 1 : .3) / (1 + Math.exp(-10 * (see - .53)));
}
// he looks at where the keeper is and which corner is open, then picks the shot for it: driven, curled round him into the far corner, or a
// power shot from further out when he has the time. The keeper doesn't know which.
// (from outside the box he sets himself for it: how much cleaner that makes the strike depends on the level)
const longAim = (sk, d) => sk.aim * lerp(1, sk.far, clamp((d - 380) / 80, 0, 1));
function aiShoot(p, dG) {
  const T = p.team, sk = T.sk, b = S.ball, gx = oppGoalX(T), k = S.teams[1 - T.idx].players[0], press = nearestOppDist(p.x, p.y, T);
  // how far the keeper would have to go for each corner, measured where he's standing
  const u = clamp((k.x - b.x) / ((gx - b.x) || 1), .2, 1), gap = s => { const y = CY + s * (GW / 2 - 22); return Math.abs(b.y + (y - b.y) * u - k.y) / u - (laneBlocked(T, b.x, b.y, gx, y, laneW(T, b.x, b.y), true) ? 90 + (dG > 430 ? 150 : 0) : 0) + randn() * 60 * sk.judge; };
  const side = gap(-1) > gap(1) ? -1 : 1;
  if (dG > 430 && press > 105 && Math.random() < .7 * p.st.pow / 99) { startWind(p, side, false); return; }
  const aim = longAim(sk, dG);
  // tight to the post when he can pick his spot, further inside with a defender on him or on the run
  const inset = sk.corner + Math.abs(randn()) * sk.corner * .8 + (press < 60 ? 10 : 0) + (hyp(p.vx, p.vy) > 190 ? 4 : 0);
  takeShot(p, side, clamp(sweetSpot(p).s + randn() * aim * 1.2, .25, .95), aim, { ai: true, drive: dG > 430 && Math.random() < .8, inset: Math.min(inset, GW / 2 - 6) });
}
// ---------- beating a keeper who's come out ----------
// over him: only when he's well off his line, in the way, and there's room to get it up over him and down again under the bar
function chipOn(p) {
  const T = p.team, b = S.ball, k = S.teams[1 - T.idx].players[0], gx = oppGoalX(T), L = Math.abs(gx - b.x), u = (k.x - b.x) / ((gx - b.x) || 1), out = Math.abs(gx - k.x), d = hyp(k.x - b.x, k.y - b.y);
  if (S.phase !== 'play' || out < 125 || L > 1150 || L < 170 || u < .08 || u > .86 || d < 44 || d > 330 && out < 300 || b.z > 12) return null;
  const off = Math.abs(b.y + (CY - b.y) * u - k.y); return off < 95 && Math.abs(b.y - CY) < L * 1.1 ? { k, u, d, out, L } : null;
}
function chipShot(p, gy0) {
  const C = chipOn(p); if (!C) return false; const T = p.team, b = S.ball, st = p.st || {}, gx = oppGoalX(T);
  if (gy0 == null) { const iv = inputVec(), mv = iv.x || iv.y; if (mv && iv.x * T.dir < -.3) return false; gy0 = humanAimY(p, aimDir(p) ?? (mv ? Math.atan2(iv.y, iv.x) : p.face)); if (Math.abs(gy0 - CY) > GW / 2 + 70) return false; }
  // the flight: high enough where the keeper is, under the bar when it gets there (the good ones judge it better)
  const fin = (st.fin || 60) + (isA(p, 'Chipper') ? 14 : 0), er = lerp(.36, .17, clamp((fin - 45) / 50, 0, 1)) * (nearestOppDist(b.x, b.y, T) < 45 ? 1.4 : 1), clr = 100, h1 = 22, u = C.u, need = Math.max(20, clr - h1 * u) / (.5 * GRAV * u * (1 - u));
  const gy = clamp(gy0, CY - GW / 2 + 16, CY + GW / 2 - 16), d = hyp(gx - b.x, gy - b.y), t = clamp(Math.sqrt(need), .62, 1.75), v = d * AIR_K / (1 - Math.exp(-AIR_K * t)) * (1 + randn() * er * .75), vz = (h1 - b.z + .5 * GRAV * t * t) / t * (1 + randn() * er * .55), a = Math.atan2(gy - b.y, gx - b.x) + randn() * er * .3;
  kick(p, Math.cos(a) * v, Math.sin(a) * v, vz, null); Object.assign(S.lastKick, { kind: 'chip', q: .7, h: h1 }); p.kLoft = true; p.kPow = .45;
  S.stats.shots++; S.stats.chip = (S.stats.chip || 0) + 1; crowdEvent('chance', T.idx, gx === 0 ? 0 : 1); sfx('chip'); return true;
}
// the computer, one on one with a keeper who's come out: rolls it across, chips him, goes round him, or hits it (as he would anyway)
function aiBeat(p, dG) {
  const T = p.team, sk = p.sk || T.sk, b = S.ball, k = S.teams[1 - T.idx].players[0], gx = oppGoalX(T), d = hyp(k.x - b.x, k.y - b.y), out = Math.abs(gx - k.x), past = (k.x - b.x) * T.dir < 4;
  if (p.rk) {
    const R = p.rk; if (S.now > R.til || out < 60 || d > 200) p.rk = null;
    else {
      // wide of him, then in at the goal once he's by
      if (past && !R.by) { R.by = S.now; R.til = Math.min(R.til, S.now + .5); }
      const tx = R.by ? gx : k.x + T.dir * 46, ty = R.by ? CY + clamp(p.y - CY, -60, 60) : k.y + R.s * 66, l = hyp(tx - p.x, ty - p.y) || 1, v = lerp(RUN, SPRINT, .55) * p.spd * .92;
      if (R.by && atFeet(p) && S.now - R.by > .1) { p.rk = null; p.lookT = 0; return false; }
      p.dvx = (tx - p.x) / l * v; p.dvy = (ty - p.y) / l * v; p.sprinting = false; return true;
    }
  }
  if (out < 115 || d > 230 || dG > 760 || past || !atFeet(p) || S.now < (p.bkT || 0) || S.now - p.gotBallAt < sk.settle * .4) return false;
  p.bkT = S.now + rnd(.12, .22) + sk.react * .3;
  const com = k.state !== 'run', near = nearestOppDist(p.x, p.y, T);
  // somebody free beside him, with the goal open
  let best = null, bw = 0; for (const r of T.players) { if (r === p || r.gk || r.state !== 'run' || toA(T, r.x) < PW - 560 || toA(T, r.x) > PW - 40) continue; const w = shotWorth(T, r.x, r.y), rd = hyp(r.x - b.x, r.y - b.y); if (w > bw && rd > 90 && rd < 620 && passOdds(p, r.x + r.vx * .4, r.y + r.vy * .4, rd, arriveSpeed(rd)) > .8) { bw = w; best = r; } }
  if (best && bw > shotWorth(T, b.x, b.y) * .8 && Math.random() < .3 + .35 * sk.flair) { passTo(p, best); return true; }
  const fin = p.st.fin || 60, C = !com && d > 62 && d < 210 ? chipOn(p) : null;
  if (C && Math.random() < (isA(p, 'Chipper') ? .34 : .1) * clamp((fin - 35) / 40, .2, 1.3)) { chipShot(p, CY + clamp((CY - k.y) * .5 + randn() * 30, -70, 70)); return true; }
  if ((d < 120 || com && d < 170) && near > 34 && Math.random() < (com ? .55 : .2) * (.4 + .7 * sk.flair) * clamp((p.st.dri || 65) / 72, .6, 1.3)) {
    const s0 = Math.sign(b.y - k.y) || 1, room = s => { const y = k.y + s * 80, x = k.x; let m = 1e9; for (const q of S.teams[1 - T.idx].players) if (q !== k && q.state !== 'fallen') m = Math.min(m, hyp(q.x - x, q.y - y)); return Math.min(m, 200) - Math.abs(y - CY) * .5 + (s === s0 ? 40 : 0) - (com && k.gm && Math.sign(k.gm.uy) === s ? 60 : 0); };
    p.rk = { s: room(1) > room(-1) ? 1 : -1, til: S.now + 1.1, by: 0 }; return aiBeat(p, dG);
  }
  return false;
}
// what it's worth having the ball somewhere (about the chance of a goal coming from it), and what it costs to lose it there
// (further up is better, up to about the edge of the box; from there it's the middle that counts, so out wide by the corner flag he looks for a way in)
const worth = (T, x, y) => { const a = clamp(toA(T, x) / PW, 0, .86), w = clamp((a - .55) / .3, 0, 1) * Math.min(1, Math.abs(y - CY) / 800); return .012 + .04 * a + .26 * a * a * a * (1 - .55 * w) + shotWorth(T, x, y) * .5; };
const lossAt = (T, x) => { const a = clamp(toA(T, x) / PW, 0, 1); return .04 + .42 * (1 - a) ** 3; };
// how likely a pass along the ground gets there (0 to 1): at every point on its way, does anybody on the other side reach it before the ball?
function passOdds(p, tx, ty, d, va, miss = 0) {
  const b = S.ball, T = p.team, v0 = rollKick(d, va), k0 = ROLL_C + ROLL_Q * v0 * v0, R = S.human === 1 - T.idx ? 36 : PR + BR + 5, n = Math.max(3, Math.ceil(d / 75)); let m = .6;
  for (const o of S.teams[1 - T.idx].players) {
    if (o.state === 'fallen') continue; const ox = o.x + o.vx * .12, oy = o.y + o.vy * .12, os = SPRINT * o.spd * .95;
    for (let i = -1; i <= n; i++) { const s = i < 1 ? 45 + i * 25 : d * i / n, u = s / d, x = b.x + (tx - b.x) * u, y = b.y + (ty - b.y) * u, vs = Math.sqrt(Math.max(1, (k0 * Math.exp(-2 * ROLL_Q * s) - ROLL_C) / ROLL_Q)), w = hyp(x - ox, y - oy), g = w - R; let e = g <= 0 ? -.15 : g / os + .14 - rollTime(v0, vs); if (d - s < 100 && d - s < w - 4) e = Math.max(e, .065); if (e < m) m = e; }   // (a man right behind the receiver doesn't stop it getting to him)
  }
  return (nearestOppDist(b.x, b.y, T) < 45 ? .93 : 1) / (1 + Math.exp(-(m + miss - .05) * 16));
}
// a ball in the air is always a gamble: they have as long as it's up there to get to him, and nobody can hit one over a man right in front of him
function airOdds(p, x, y, t, miss = 0) {
  const T = p.team, b = S.ball, d = hyp(x - b.x, y - b.y) || 1, ux = (x - b.x) / d, uy = (y - b.y) / d; let m = .7, blk = 1;
  for (const o of S.teams[1 - T.idx].players) {
    if (o.state === 'fallen') continue; m = Math.min(m, Math.max(0, hyp(o.x + o.vx * .3 - x, o.y + o.vy * .3 - y) - 34) / (SPRINT * o.spd * .9) + .15 - t * .95);
    const s = (o.x - b.x) * ux + (o.y - b.y) * uy; if (s > 0 && s < 130 && Math.abs((o.x - b.x) * uy - (o.y - b.y) * ux) < 36) blk = .2;
  }
  return blk * (toA(T, x) > PW - 480 && Math.abs(y - CY) < 320 ? .6 : .36) / (1 + Math.exp(-(m - .2 + miss) * 7));
}
// the best pass he can see: to feet, into the space in front of a runner, or over the top. How likely it gets there, against what it's worth
function bestPass(p, maxD) {
  const T = p.team, b = S.ball, sk = p.sk || T.sk; let best = null;
  const see = o => { if (!best || o.s > best.s) best = o; }, fast = S.now < (T.fast || 0) ? 1.25 : 1, cost = lossAt(T, p.x) * (moodOf(T) < 0 ? 1.3 : 1);
  for (const r of T.players) {
    if (r === p || r.state !== 'run') continue;
    const near = nearestOppDist(p.x, p.y, T); if (r.gk && !(near < 80 && toA(T, p.x) < PW * .3)) continue;
    let tx = r.x, ty = r.y, d = 0, va = 0;
    for (let i = 0; i < 2; i++) { d = hyp(tx - b.x, ty - b.y); va = arriveSpeed(d); const t = rollTime(rollKick(d, va), va); tx = r.x + r.vx * t * .85; ty = r.y + r.vy * t * .85; }
    tx = clamp(tx, 25, PW - 25); ty = clamp(ty, 25, PH - 25); d = hyp(tx - b.x, ty - b.y);
    if (d < 95 || d > maxD) continue;
    const miss = randn() * sk.misread, wide = r.pos === 'WM' && Math.abs(ty - CY) > 380, val = (x, y) => { const sp = Math.min(1, nearestOppDist(x, y, T) / 170); return worth(T, x, y) * (.6 + .4 * sp) * fast + (wide ? sp * (.008 + Math.min(.022, (S.now - (T.wideAt || 0)) * .0015)) : 0); };
    const fv = val(tx, ty), pace = passPace(p, tx, ty, d), od = passOdds(p, tx, ty, d, sk.smart ? Math.min(pace.va, 440 * sk.touch) : va, miss) * (d > 700 ? .9 : 1);
    see({ kind: 'feet', r, d, od, s: od * fv - (1 - od) * cost - (r === p.gaveMe ? .004 : 0), blocked: od < .45, lead: { x: tx, y: ty } });
    if (S.phase !== 'play') continue;
    // somebody on the run: the space in front of him
    const J = r.job, fw = r.vx * T.dir; if (sk.runs > 1 && toA(T, r.x) > PW * .28 && (J && J.kind === 'run' && fw > 40 || fw > 140)) {
      const gx = J && J.kind === 'run' ? J.x - r.x : r.vx + T.dir * 60, gy = J && J.kind === 'run' ? J.y - r.y : r.vy, q = Math.random() < 1 - sk.misread * 3 ? runSpot(p, r, gx, gy) : null;
      if (q) { const o2 = passOdds(p, q.x, q.y, hyp(q.x - b.x, q.y - b.y), q.va, miss) * .94; see({ kind: 'thru', r, q, d, od: o2, s: o2 * worth(T, q.x, q.y) * fast * 1.05 + (wide ? .012 : 0) - (1 - o2) * cost, lead: q }); }
    }
    // over their heads, or a cross
    if (d > 300 && od < .75) { const t = loftTime(d), lx = clamp(r.x + r.vx * t * .8, 40, PW - 40), ly = clamp(r.y + r.vy * t * .8, 40, PH - 40), o3 = airOdds(p, lx, ly, t, miss), box = toA(T, lx) > PW - 480 && Math.abs(ly - CY) < 320 && Math.abs(b.y - CY) > 280 && toA(T, b.x) > PW * .6;
      see({ kind: 'loft', r, d, od: o3, s: o3 * (val(lx, ly) * .8 + (box ? .15 : 0)) - (1 - o3) * cost * (box ? .5 : 1), blocked: true, lead: { x: lx, y: ly } }); }
  }
  return best;
}
function playPass(p, o) {
  const T = p.team, r = o.r; if (r.pos === 'WM' && Math.abs(r.y - CY) > 300) T.wideAt = S.now; r.gaveMe = p;
  if (o.kind === 'thru') playThrough(p, r, o.q); else if (o.kind === 'loft') loftTo(p, o.lead.x, o.lead.y, r); else passTo(p, r);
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
// ---------- throw-ins ----------
// Five of them give the thrower something. Two work together: one comes short to his feet while the other shows down the line, and if it
// isn't thrown they swap, so there's always somebody arriving. One's inside, one's behind him for the safe one, and one goes in behind.
// Before he's ready they wait a bit further off, so there's room to come short into.
const TW = 1.7, THR_TK = { FB: -140, WM: -60, CB: 60, ST: 150 }, THR = [
  { k: 'a', s: [[62, 128], [205, 62]], w: [150, 235], who: { CM: 60, WM: 50, ST: 20, FB: 0, CB: -120 } },
  { k: 'b', s: [[205, 62], [62, 128]], w: [330, 80], who: { WM: 80, ST: 40, FB: 30, CM: 0, CB: -200 } },
  { k: 'back', s: [[-150, 95], [-175, 130]], w: [-210, 150], who: { FB: 70, CB: 60, CM: 10, WM: -40, ST: -250 } },
  { k: 'mid', s: [[10, 285], [-40, 250]], w: [40, 340], who: { CM: 80, ST: 20, WM: -20, FB: -40, CB: -60 } },
  { k: 'far', s: [[390, 190], [440, 130]], w: [290, 260], who: { ST: 90, WM: 40, CM: 10, FB: -80, CB: -250 } }];
function throwBrain(T, R) {
  const O = S.teams[1 - T.idx].players, inn = R.py < CY ? 1 : -1, ta = toA(T, R.px), Y = R.py < CY ? 0 : PH, ready = R.stage === 'ready', w = ready ? Math.floor(R.rt / TW) : -1;
  if (!R.th) R.th = {};
  const can = p => !!p && !p.gk && p !== R.taker && p.state === 'run' && !isCtl(p), used = new Set(Object.values(R.th).filter(can)), at = [];
  const near = (x, y) => { let m = 1e9; for (const q of O) if (q.state !== 'fallen') m = Math.min(m, hyp(q.x - x, q.y - y)); return m; };
  const spot = ([f, i]) => { let a = ta + f; const c = clamp(a, 70, PW - 70); i += Math.abs(a - c) * .8; return [fromA(T, c), Y + inn * Math.max(62, i)]; };
  for (const D of THR) {
    let [x, y] = spot(w < 0 ? D.w : D.s[w % 2]), p = R.th[D.k];
    if (!p || !can(p)) { let bs = -1e9; p = null; for (const q of T.players) { if (!can(q) || used.has(q)) continue; const d = hyp(q.x - x, q.y - y), s = D.who[q.pos] - d; if (d < 760 && s > bs) { bs = s; p = q; } } R.th[D.k] = p; if (!p) continue; used.add(p); }
    // a few steps either way to get off his man, without two of them ending up together
    let bs = -1e9, bx = x, by = y; const J0 = p.job && p.job.kind === 'throw' ? p.job : null;
    for (const [ox, oy] of [[0, 0], [45, 0], [-45, 0], [0, 40], [0, -30], [35, 35], [-35, 35]]) { const qx = clamp(x + ox, 24, PW - 24), qy = clamp(y + oy, 56, PH - 56); let s = Math.min(near(qx, qy), 120) - hyp(ox, oy) * .5 - (J0 ? hyp(qx - J0.x, qy - J0.y) * .12 : 0); for (const g of at) s -= Math.max(0, 95 - hyp(g[0] - qx, g[1] - qy)); if (s > bs) { bs = s; bx = qx; by = qy; } }
    at.push([bx, by]); p.off = null; p.job = { kind: 'throw', x: bx, y: by, at: S.now, feint: 0, c: R.taker, hurry: ready && D.k !== 'back' };
  }
  T.jobs = 1; for (const p of T.players) if (p.job && !used.has(p)) p.job = null;
}
// flat and quick to somebody close, a loop for the long ones; aimed to land a step in front of him
const throwT = d => clamp(.27 + d / 640, .38, 1.15);
function throwTo(p, r) {
  const b = S.ball; let t = .5, x = r.x, y = r.y;
  for (let i = 0; i < 2; i++) { t = throwT(hyp(x - b.x, y - b.y)); x = r.x + r.vx * t * .8; y = r.y + r.vy * t * .8; }
  const d = hyp(x - b.x, y - b.y) || 1, k = Math.min(26, d * .2) / d; x -= (x - b.x) * k; y -= (y - b.y) * k; if (y < 14 || y > PH - 14) y = clamp(y, 14, PH - 14);
  loftTo(p, x, y, null, throwT(d)); receiverAuto(r, x, y, throwT(d)); S.ball.thr = true;
}
// who to throw it to, and how free he'll be when it gets there
function throwPick(tk) {
  const T = tk.team, b = S.ball, ta = toA(T, tk.x); let best = null;
  for (const r of T.players) {
    if (r === tk || r.gk || r.state !== 'run') continue; const d0 = hyp(r.x - b.x, r.y - b.y); if (d0 < 60 || d0 > 600) continue;
    const t = throwT(d0), x = r.x + r.vx * t * .8, y = r.y + r.vy * t * .8; if (y < 24 || y > PH - 24) continue;
    let od = 1e9; for (const q of S.teams[1 - T.idx].players) if (q.state !== 'fallen') od = Math.min(od, hyp(q.x + q.vx * t * .6 - x, q.y + q.vy * t * .6 - y));
    const a = toA(T, x), s = Math.min(od, 130) - Math.max(0, d0 - 230) * .13 + (a - ta) * (ta < PW * .3 ? .02 : .06) + (r.job && r.job.kind === 'throw' ? 12 : 0) - (a < 520 && Math.abs(y - CY) < 420 ? 45 : 0);
    if (!best || s > best.s) best = { r, od, s };
  }
  return best;
}
function aiRestartKick(tk, R) {
  const T = tk.team;
  // a throw: he waits for somebody to get free, but not for ever
  if (R.kind === 'throw') { const o = throwPick(tk); if (o) { throwTo(tk, o.r); if (S.human === T.idx) setCtl(T, o.r); } else loftTo(tk, fromA(T, clamp(toA(T, tk.x) + 380, 100, PW - 100)), tk.y < CY ? 130 : PH - 130, null, 1.05); return; }
  if (R.kind === 'goalkick') { tk.holding = false; keeperDistribute(tk); return; }
  if (R.kind === 'corner') { const c = crossTarget(tk); loftTo(tk, c.x, c.y, c.r); return; }
  // a free kick within reach of the goal goes into the box
  if (R.kind === 'free' && toA(T, tk.x) > PW - 1000) { const c = crossTarget(tk); if (c.r) { loftTo(tk, c.x, c.y, c.r); return; } }
  const bp = bestPass(tk, 1150);
  if (bp) { if (bp.blocked) loftTo(tk, bp.lead.x, bp.lead.y, bp.r); else passTo(tk, bp.r); }
  else loftTo(tk, fromA(T, clamp(toA(T, tk.x) + 420, 200, PW - 300)), clamp(tk.y, 200, PH - 200), null);
}
// ---------- the keeper ----------
// Before a shot he takes up a sensible position (on the line that splits the angle between the posts, coming off his line as the
// ball gets closer), makes small adjustments and settles his feet when a shot looks likely. When it's struck he needs a moment to
// react, then reads where it's going: roughly at first, better as it comes. He commits once, as late as he can afford, and from
// then on he can't change his mind: a dive that has left the ground can't change direction, and it only covers so much of the goal.
function aiKeeper(k, dt) {
  const T = k.team, b = S.ball;
  if (b.owner === k) {
    k.holdT -= dt; if (!k.holding) k.holdT = Math.min(k.holdT, .3);
    const D = k.dist;
    k.faceTo = D && D.r ? Math.atan2(D.r.y - k.y, D.r.x - k.x) : T.dir === 1 ? 0 : Math.PI;
    if (D) { D.t += dt; if (D.t >= D.rel) releaseDist(k); }
    else if (k.holdT <= 0) keeperDistribute(k);
    return;
  }
  const K = keeperMind(k), lk = S.lastKick; k.rush = 0;
  // a new shot at his goal (from right in front of him, out here, there's no time to read it: gkReflex)
  if (lk && lk !== K.seen && lk.kind && !b.owner && b.last && b.last.team !== T && T.dir * b.vx < -150 && toA(T, b.x) < 1250) {
    if (lk.kind !== 'chip' && toA(T, k.x) > 75 && hyp(lk.x - k.x, lk.y - k.y) < 185) { K.seen = lk; K.plan = K.shot = null; K.rx = { at: S.now + (k.sk || T.sk).kr * rnd(.3, .6) / SHOT_X }; } else startRead(k, K, lk);
  }
  if (K.plan) { keeperMotor(k, dt); return; }
  if (K.rx && gkReflex(k, K)) return;
  // it's going over his head: back to his line as fast as he can
  if (K.over) { if (K.over !== lk || b.owner || b.inNet || toA(T, b.x) < 0) K.over = null; else { k.spread = 0; moveTo(k, fromA(T, 8), clamp(b.y + b.vy * .3, CY - GW / 2, CY + GW / 2), true); gkTurn(k); return; } }
  if (K.shot && keeperOnShot(k, K)) return;
  const shotOn = !b.owner && b.last && b.last.team !== T && lk && lk.kind && S.now - lk.t < 2.5 && hyp(b.vx, b.vy) > 260;
  // a loose ball he can claim, he goes for; a shot that looks like it's going wide, he stays set and watches
  if (!shotOn && !b.owner) { k.spread = 0; if (gkLoose(k, K, dt)) return; }
  if (b.owner && b.owner.team !== T && !b.owner.gk && gkRush(k, K, b.owner, dt)) return;
  keeperPosition(k, K, dt);
}
// going back: side on, his legs crossing over, his eyes on the ball
function gkTurn(k) { const f = gkOut(k), a = angDiff(f, Math.atan2(S.ball.y - k.y, S.ball.x - k.x)); k.rush = 1; k.faceTo = f + (Math.sign(a) || 1) * 1.25; }
const keeperMind = k => k.ka || (k.ka = { seen: null, shot: null, plan: null, pe: 0, peT: 0, peAt: 0 });
// where he stands before a shot: on the line from the ball that splits the angle between the posts, a little off his line,
// further out as the ball comes closer (that narrows the angle), staying near his line for a ball out wide. He isn't perfect:
// a keeper of a lower level drifts a little out of position. He shuffles there in small steps and settles as a shot looks likely.
function keeperPosition(k, K, dt) {
  const T = k.team, b = S.ball, sk = k.sk || T.sk, gx = ownGoalX(T), o = b.owner;
  const p1 = CY - GW / 2, p2 = CY + GW / 2, d1 = hyp(b.x - gx, b.y - p1), d2 = hyp(b.x - gx, b.y - p2), yl = p1 + (p2 - p1) * d1 / (d1 + d2);
  const bdx = b.x - gx, bdy = b.y - yl, bd = hyp(bdx, bdy) || 1, wide = Math.abs(bdx) / bd;
  let r = clamp(20 + (1050 - bd) * .05, 20, 72) * (.35 + .65 * wide);
  if (bd > 1150) r += clamp((bd - 1150) / 700, 0, 1) * sk.go * .22;   // (play's a long way off: he comes up behind his defenders, for the ball over the top)
  // one on one: the man with the ball is through on goal with no defender in the way: he comes out to narrow the angle,
  // staying a few metres off him (close enough to spread himself, not so close he can be gone round)
  const oneOn = o && o.team !== T && bd < 430 && wide > .55 && !laneBlocked(o.team, o.x, o.y, gx, CY, 55, true);
  if (oneOn) r = Math.max(r, Math.min(bd - 115, 170));
  if (S.now > K.peAt) { K.peT = randn() * sk.kp; K.peAt = S.now + rnd(1.2, 2.4); }
  K.pe += (K.peT - K.pe) * Math.min(1, dt * 1.5);
  let tx = gx + bdx / bd * r; const ty = clamp(yl + bdy / bd * r + K.pe, p1 + 10, p2 - 10);
  tx = T.dir === 1 ? Math.max(tx, 8) : Math.min(tx, PW - 8);
  moveTo(k, tx, ty, false);
  // how quickly he gets there: a jog while play is far away, small shuffling steps once someone could shoot, and nearly still
  // (feet set) when a shot is coming
  const threat = o && o.team !== T && toA(T, o.x) < 900, imminent = threat && (o.charge === 'shoot' || o.wind || o.tap || toA(T, o.x) < 620);
  // (coming out he moves quickly while the man is still some way off, then settles as he gets close: a keeper still running
  // when the shot comes can't react to it)
  const near = o && hyp(o.x - k.x, o.y - k.y) < 230;
  const cap = oneOn && !near && hyp(k.x - tx, k.y - ty) > 25 ? 150 : imminent || (oneOn && near) ? 26 : threat ? 70 : RUN * .75 * k.spd, sp = hyp(k.dvx, k.dvy);
  if (oneOn && !near) moveTo(k, tx, ty, true);
  if (toA(T, k.x) > toA(T, tx) + 55 && !oneOn) { moveTo(k, tx, ty, hyp(k.x - tx, k.y - ty) > 90); const v = hyp(k.dvx, k.dvy); if (v > 130 && hyp(b.x - k.x, b.y - k.y) > 150) { gkTurn(k); k.setW = 0; k.spread = 0; return; } }   // (caught up the pitch: back he goes)
  else if (sp > cap) { k.dvx *= cap / sp; k.dvy *= cap / sp; }
  k.faceTo = Math.atan2(b.y - k.y, b.x - k.x);
  k.setW = imminent ? 1 : threat ? .6 : 0;
  // a forward bearing down on him from close in: he makes himself big (wide stance, arms out low) to block what he can't react to
  k.spread = o && o.team !== T && ((hyp(o.x - gx, o.y - CY) < 300 && Math.abs(o.y - CY) < BOX_W / 2) || (oneOn && hyp(o.x - k.x, o.y - k.y) < 190)) ? 1 : 0;
}
// ---------- the keeper coming off his line ----------
// Three reasons to come: somebody's through on him with nobody to stop him (gkRush), a loose ball or a ball in behind he'll get to first
// (gkLoose), or a high one near his goal (the same). How far he'll come (go), how often he hesitates (gh), how badly he judges it (gj), how good he is
// at taking it off somebody's feet (gs) and how quickly he spreads himself (gb) are in SKILL, and his own stats and the Sweeper trait change them.
// Once he's committed to one of his moves (GM: k.gm, state 'gk') he can't change his mind, and whatever part of him the ball meets is what stops it.
// is he clean through? Nobody between him and the goal, or close enough to get across
function gkThrough(k, o) {
  const T = k.team, gx = ownGoalX(T), dx = gx - o.x, dy = CY - o.y, L = hyp(dx, dy) || 1;
  for (const q of T.players) {
    if (q === k || q.state === 'fallen' || q.state === 'hurt') continue; const ex = q.x - o.x, ey = q.y - o.y, s = (ex * dx + ey * dy) / L, w = Math.abs(ex * dy - ey * dx) / L;
    if (s > 6 && s < L && w < 34 + s * .42) return false;
    if (s > -14 && hyp(ex, ey) < 30) return false;   // (somebody's right on him already)
  }
  return true;
}
// where he and a loose ball can meet: in his hands inside the box (well above anybody's head), at his feet outside it
function gkMeet(k) {
  const T = k.team, sp = SPRINT * k.spd * .95; let last = null;
  for (const s of PRED) {
    const box = inOwnBox(T, s.x, s.y); last = s; if (s.z > (box ? 86 : 26)) continue;
    const d = Math.max(0, hyp(s.x - k.x, s.y - k.y) - (box ? 18 : PR + BR)); if (d / sp + (d > 40 ? .12 : 0) <= s.t + .04) return { t: s.t, x: s.x, y: s.y, z: s.z, box };
  }
  if (!last) return null; const d = hyp(last.x - k.x, last.y - k.y); return { t: last.t + d / sp, x: last.x, y: last.y, z: last.z, box: inOwnBox(T, last.x, last.y) };
}
function gkLoose(k, K, dt) {
  const T = k.team, b = S.ball, sk = k.sk || T.sk;
  if (b.owner || b.inNet || barred(k) || b.intended && b.intended.team === T && S.now < b.intendedUntil) { K.go = null; return false; }
  if (S.now >= (K.goT || 0)) {
    K.goT = S.now + .05; const m = gkMeet(k), a = m ? toA(T, m.x) : 0, off = m ? Math.abs(m.y - CY) : 0, was = K.go; K.go = null;
    if (m && a > -10) {
      // (how he sees this one: every new ball he judges afresh, the lower levels worse)
      if (K.jb !== S.lastKick) { K.jb = S.lastKick; K.je = randn() * sk.gj - (Math.random() < sk.gh ? .22 : 0); }
      let th = 9, us = 9, near = 0; for (const q of S.players) { if (q === k || q.state !== 'run' && q.state !== 'tackle') continue; const t = interceptFor(q).t; if (q.team === T) us = Math.min(us, t); else { th = Math.min(th, t); if (hyp(q.x - m.x, q.y - m.y) < 75) near++; } }
      const air = m.z > 36, lim = air ? sk.go * .52 : m.box ? BOX_D : sk.go, wideOk = air ? off < 270 : m.box ? off < BOX_W / 2 - 25 : off < 420;
      // how sure he has to be: near his goal it's worth a go even if it's close, outside the box he has to be certain
      const mar = (air ? -.12 : a < 250 && off < 260 ? .06 : m.box ? -.04 : -.16) + K.je + (was ? .16 : 0), close = hyp(m.x - k.x, m.y - k.y) < 50;
      if (a < lim && wideOk && m.t < th + mar && (m.t < us - .02 || th < us + .1 || was) || close && m.box) K.go = { t: S.now + m.t, x: m.x, y: m.y, z: m.z, box: m.box, near, air };
    }
  }
  const G = K.go; if (!G) return false;
  T.gkCall = S.now;   // (his ball: the others leave it)
  const dx = G.x - k.x, dy = G.y - k.y, d = hyp(dx, dy), left = G.t - S.now, bg = hyp(b.x - k.x, b.y - k.y); let nd = 1e9; for (const q of S.teams[1 - T.idx].players) if (q.state === 'run') nd = Math.min(nd, hyp(q.x - b.x, q.y - b.y));
  // straight through it, no slowing down
  if (d > 3) { const v = Math.min((k.stamina > .1 ? SPRINT : RUN) * k.spd, G.air || left > .5 ? d * 5 : 1e9, left > .06 && G.air ? d / left * 1.15 : 1e9); k.dvx = dx / d * v; k.dvy = dy / d * v; k.sprinting = v > RUN; k.rush = v > 120 ? 1 : 0; }
  k.faceTo = Math.atan2(b.y - k.y, b.x - k.x); k.setW = d < 60 ? .8 : 0;
  if (G.air && G.z > 52 && left < .26 && left > .05 && d < 46) { gmStart(k, G.near > 1 || G.near && Math.random() < .3 ? 'punch' : 'claim', G.x, G.y, left); return true; }
  if (!G.air && b.z < 16 && k.kickCD <= 0) {
    if (inOwnBox(T, b.x, b.y) && inOwnBox(T, k.x, k.y)) { if (nd < 110 && bg < 62 && bg > 14 && left < .3) gmStart(k, 'pounce', b.x + b.vx * .14, b.y + b.vy * .14); else if (nd >= 110 && b.z < 8 && bg < 70 && left < .17 && hyp(b.vx - k.vx, b.vy - k.vy) < 460) gmStart(k, 'scoop', b.x + b.vx * .13, b.y + b.vy * .13); }
    else if (nd < 90 && bg < 70 && bg > 20 && left < .32) gmStart(k, 'slidec', b.x + b.vx * .16, b.y + b.vy * .16);
  }
  return true;
}
// somebody's through on him. He sprints out to make the goal small, chops his steps as he gets close and is set, low and wide, by the time it can be hit.
// Then: at the feet if the touch gets away from him, a block if he shapes to shoot, or he stays big, gives ground and makes him decide
function gkRush(k, K, o, dt) {
  const T = k.team, b = S.ball, sk = k.sk || T.sk, gx = ownGoalX(T), p1 = CY - GW / 2, p2 = CY + GW / 2, d1 = hyp(b.x - gx, b.y - p1), d2 = hyp(b.x - gx, b.y - p2), yl = p1 + (p2 - p1) * d1 / (d1 + d2);
  const ld = .16, bdx = b.x - gx, bdy = b.y + clamp(o.vy, -200, 200) * ld - yl, bd = hyp(bdx, bdy) || 1, wide = Math.abs(bdx) / bd, g = hyp(b.x - k.x, b.y - k.y);
  if (S.now >= (K.thT || 0)) { K.thT = S.now + .06; K.th = o.state === 'run' && gkThrough(k, o); }
  if (K.th && wide > .42 && bd < sk.go + 330) { if (!K.r) K.r = { at: S.now + (Math.random() < sk.gh ? rnd(.35, .95) : rnd(.02, .14)) }; K.r.seen = S.now; }
  else if (K.r && S.now - K.r.seen > .3) K.r = null;
  if (!K.r || S.now < K.r.at) return false;
  const shaping = o.charge === 'shoot' || o.wind || o.tap, facing = Math.abs(angDiff(o.face, Math.atan2(CY - o.y, gx - o.x)));
  // a team-mate of his free in the middle: he can't sell himself, or it's rolled across to an empty goal
  let sq = false; for (const q of o.team.players) if (q !== o && !q.gk && q.state === 'run' && Math.abs(q.y - CY) < 230 && Math.abs(q.x - gx) < bd + 40 && hyp(q.x - o.x, q.y - o.y) > 110 && nearestOppDist(q.x, q.y, q.team) > 70) sq = true;
  const most = sk.go * (.3 + .7 * wide) * (sq ? .6 : 1), gap = sq ? 135 : 84, r = clamp(bd - gap, 24, most);
  const tx = gx + bdx / bd * r, ty = clamp(yl + bdy / bd * r + K.pe * .35, 40, PH - 40), e = hyp(tx - k.x, ty - k.y), back = toA(T, tx) < toA(T, k.x) - 6;
  moveTo(k, tx, ty, true);
  const cap = shaping && g < 260 ? 14 : g > 235 ? 1e9 : g > 165 ? 175 : back ? 125 : g > 115 ? 100 : 55, sp = hyp(k.dvx, k.dvy); if (sp > cap) { const wy = k.dvy, lat = shaping ? 45 : Math.abs(o.vy) < 90 && facing < 1 ? 120 : 72 * clamp((sk.gs - .38) / .4, .45, 1.1); k.dvx *= cap / sp; k.dvy = clamp(wy, -lat, lat); k.sprinting = false; }   // (quick across, on his toes, while the man's coming straight at him; slower once he's going round)
  k.rush = !back && g > 200 && e > 30 ? 1 : 0; k.faceTo = Math.atan2(b.y - k.y, b.x - k.x); k.setW = g < 300 ? 1 : .4; k.spread = g < 200 && e < 60 ? 1 : 0;
  if (S.now < (K.cd || 0) || k.kickCD > 0) return true;
  // at his feet: straight away for a loose touch, now and then when he brings it too close
  const loose = exposed(o), inB = inOwnBox(T, k.x, k.y) && inOwnBox(T, b.x, b.y), lead = .13, px = b.x + b.vx * lead, py = b.y + b.vy * lead, pg = hyp(px - k.x, py - k.y);
  if (pg < 68 && inB && b.z < 14 && !shaping && Math.random() < (loose > .3 ? 7 * loose : pg < 46 ? 3 : .5) * sk.gs * dt) { gmStart(k, 'smother', px, py); return true; }
  if (pg < 70 && !inB && b.z < 14 && loose > .35 && Math.random() < 7 * sk.gs * dt) { gmStart(k, 'slidec', px, py); return true; }
  // he's shaping to shoot (you can see it when it's a person; with the computer he has to guess it): down he goes, big
  if (g < 175) {
    if (shaping) { if (!K.shp) K.shp = S.now + sk.gb * rnd(.7, 1.4); if (S.now > K.shp) { K.shp = 0; gmStart(k, g < 78 ? 'star' : 'block', b.x, b.y); return true; } }
    else { K.shp = 0; if (g < 152 && bd < 520 && facing < .9 && atFeet(o) && !isCtl(o) && Math.random() < 11 * sk.gs * dt) { gmStart(k, g < 78 ? 'star' : 'block', b.x, b.y); return true; } }
  } else K.shp = 0;
  return true;
}
// a shot from right in front of him: no time to read it. An arm or a leg goes out on the side it's going
function gkReflex(k, K) {
  const X = K.rx; if (!X) return false; const b = S.ball; if (b.owner || S.now > X.at + .3) { K.rx = null; return false; }
  k.dvx = k.dvy = 0; k.setW = 1; k.spread = 1; k.faceTo = gkOut(k); if (S.now < X.at) return true;
  K.rx = null; const m = simFlight(b, k.x, .5); gmStart(k, 'star', b.x, m ? m.y : b.y); return true;
}
// ---------- his moves off the line ----------
// k: which, side: 1 his right, -1 his left, (ux, uy): the way he's going. t counts up in timers; how it looks is in GMP.
function gmStart(k, kind, x, y, tc = 0) {
  const K = keeperMind(k), dx = x - k.x, dy = y - k.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d, f = gkOut(k), fc = f + clamp(angDiff(f, Math.atan2(dy, dx)), -1.05, 1.05), n = -Math.sin(fc) * dx + Math.cos(fc) * dy, v = hyp(k.vx, k.vy);
  setSt(k, 'gk', 9); k.gm = { k: kind, t: 0, side: 1, ux, uy, x, y, tc, rel: 0, hold: kind === 'star' ? .3 : .42, got: 0 }; const G = k.gm;
  K.plan = K.shot = K.go = null; K.shp = 0; k.ik = null; k.dv = null; k.spread = 0; k.cT = k.pT = 9; k.sprinting = false; k.faceTo = null;
  if (kind === 'smother' || kind === 'pounce' || kind === 'slidec') k.face = fc;
  // which way: towards the ball; if it's straight at him, the way the man's taking it, or across the bigger side of the goal
  const ow = S.ball.owner, ov = ow && ow.team !== k.team ? ow.vy : 0; G.side = Math.abs(n) > 5 ? Math.sign(n) : Math.sign((Math.abs(ov) > 45 ? ov : CY - k.y) * Math.cos(fc)) || 1; k.diveDir = G.side * (Math.cos(k.face) >= 0 ? 1 : -1);
  if (kind === 'smother') { const s = clamp((d - 18) / .22, 120, 320); k.vx = ux * s; k.vy = uy * s; }
  else if (kind === 'pounce') { const s = clamp((d - 20) / .24, 90, 300); k.vx = ux * s; k.vy = uy * s; }
  else if (kind === 'scoop') { const s = Math.min(240, Math.max(0, d - 15) * 9); k.vx = ux * s; k.vy = uy * s; k.face = fc; }
  else if (kind === 'slidec') { const s = clamp(d / .2, 230, 360); k.vx = ux * s; k.vy = uy * s; }
  else if (kind === 'claim' || kind === 'punch') { const s = Math.min(220, d / Math.max(.08, tc)); k.vx = ux * s; k.vy = uy * s; k.jvz = clamp(GRAV * tc * 1.05, 95, 175); }
  else if (kind === 'star') { const s = Math.min(130, v + 60); k.vx = Math.cos(fc) * s * .6; k.vy = Math.sin(fc) * s; k.jvz = 26; if (!S.ball.owner && Math.abs(dy) > 8) k.vy = Math.sign(dy) * Math.min(210, 60 + Math.abs(dy) * 4); }
  else { k.vx *= .7; k.vy *= .7; }
  S.stats.gkm = (S.stats.gkm || 0) + 1;
  if (kind === 'slidec' || kind === 'smother' || kind === 'pounce') spawnBits(k);
}
function spawnBits(k) { for (let i = 0; i < 6; i++) PARTS.push({ kind: 'bit', x: k.x + (wR() - .5) * 12, y: k.y + (wR() - .5) * 12, z: 1.5, vx: k.vx * .3 + (wR() - .5) * 70, vy: k.vy * .3 + (wR() - .5) * 70, vz: 40 + wR() * 80, life: .45, c: i % 2 ? PAL.turfShadow : PAL.turfStripe, s: 1.8 }); }
// how quickly he slows down in each of them
function gmDrag(p) { const G = p.gm, t = G ? G.t : 9, k = G ? G.k : ''; return k === 'smother' ? t < .18 ? .4 : 6.5 : k === 'pounce' ? t < .2 ? .4 : 7 : k === 'slidec' ? 2.4 : k === 'claim' || k === 'punch' ? p.jz > 0 ? .3 : 9 : k === 'star' ? 4.5 : 9; }
// the clock (in every phase of the match, so he always gets up)
function gmClock(p, dt) {
  const G = p.gm; if (!G) { p.stT = 0; return; } p.stT = 1; G.t += dt; const t = G.t;
  if (G.k === 'block' || G.k === 'star') { if (!G.rel && (t > G.hold || p.holding && t > .3)) G.rel = t; if (G.rel && t > G.rel + .34) p.stT = 0; }
  else if (G.k === 'smother') { if (!G.land && t > .2) { G.land = t; if (S.phase === 'play') sfx('thud', .4); } if (t > (p.holding ? .95 : .46)) p.stT = 0; }
  else if (G.k === 'pounce') { if (!G.land && t > .2) { G.land = t; if (S.phase === 'play') sfx('thud', .4); } if (!G.rel && t > (p.holding ? .95 : .4)) G.rel = t; if (G.rel && t > G.rel + (p.holding ? .85 : .6)) p.stT = 0; }
  else if (G.k === 'slidec') { if (t > .5) p.stT = 0; }
  else if (G.k === 'scoop') { if (t > (p.holding ? .8 : .62)) p.stT = 0; }
  else { if (!G.land && t > .12 && p.jz <= 0) G.land = t; if (G.land && t > G.land + .26) p.stT = 0; }
}
function gmEnd(p) {
  const G = p.gm; p.gm = null; p.ik = null; const K = keeperMind(p); K.cd = S.now + .45; K.goT = 0;
  if (G && G.k === 'smother') {   // he's lying on his side: up the same way as after a dive
    p.dv = { at: S.now - 1, land: S.now - 1, z0: 7, vz: 0, ty: p.y, tz: 4, tc: .2, k: 'low', tf: .3, v: 100, vi: 0, vl: 0, one: null }; p.gKind = 'dive'; p.dv.up = p.holding ? 'ball' : S.ball.inNet || S.phase === 'goal' ? 'slow' : 'quick'; setSt(p, 'getup', DUP[p.dv.up].d); return;
  }
  if (G && G.k === 'slidec') { p.gKind = 'slideF'; setSt(p, 'getup', .8); return; }
  p.state = 'run'; p.stT = 0;
}
// he's got it
function gkGrab(k, h) {
  const b = S.ball; b.owner = k; b.last = k; b.lastTeam = k.team.idx; b.intended = null; calm(b); b.vx = b.vy = b.vz = 0; k.holding = true; k.holdT = S.demo ? .7 : rnd(.8, 1.3); k.gotBallAt = S.now; k.cT = 0; k.cH = h; sfx('catch');
}
// off somebody's feet, or a loose one knocked away: out, and away from the middle
function gkKnock(k, sp, up) {
  const b = S.ball, T = k.team, s = Math.sign(b.y - CY) || 1, a = Math.atan2(s * rnd(.5, 1.1), T.dir * rnd(.35, 1)); b.owner = null; b.intended = null; b.last = k; b.lastTeam = T.idx; calm(b); b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.vz = up; k.kickCD = .3;
}
// what happens to the ball while he's in one of his moves (a shot that hits him is still keeperSave's business)
function gmTick(k) {
  const G = k.gm; if (!G || k.state !== 'gk') return; const b = S.ball, T = k.team, sk = k.sk || T.sk, o = b.owner, t = G.t, box = inOwnBox(T, k.x, k.y) && inOwnBox(T, b.x, b.y), dn = G.k === 'smother' || G.k === 'pounce';
  if (k.holding) { if (k.ik && (k.ik.w -= .12) <= 0) k.ik = null; return; }
  // up out of a block as soon as it's no use: he's been gone round, or it's gone
  if ((G.k === 'block' || G.k === 'star') && !G.rel && t > .2 && (toA(T, b.x) < toA(T, k.x) - 12 || o && o.team !== T && hyp(b.x - k.x, b.y - k.y) > 150 && !(o.charge || o.tap || o.wind))) G.rel = t;
  // a shot at him while he's spread: his hands go out to it
  if (!dn && shotAtKeeper(k) && S.now - S.lastKick.t > sk.gb * .22) { const m = simFlight(b, k.x, .4); if (m && Math.abs(m.y - k.y) < 48 && m.z < 70) { if (!k.ik) k.ik = { x: k.x, y: m.y, z: m.z, w: 0, ty: m.y, tz: m.z }; k.ik.x = k.x + T.dir * 9; k.ik.y = m.y; k.ik.z = Math.max(4, m.z); k.ik.w = Math.min(1, k.ik.w + .2); return; } }
  // up for a high one: his hands go to meet it
  if ((G.k === 'claim' || G.k === 'punch') && !G.got && !o && t > .06 && hyp(b.x - k.x, b.y - k.y) < 48 && b.z > 26) { if (!k.ik) k.ik = { x: b.x, y: b.y, z: b.z, w: 0, ty: b.y, tz: b.z }; k.ik.x = b.x; k.ik.y = b.y; k.ik.z = b.z; k.ik.w = Math.min(G.k === 'claim' ? .85 : 1, k.ik.w + .14); }
  // his hands stay with the ball as he goes down on it
  else   if (dn && t < .42 && b.z < 24 && hyp(b.x - k.x, b.y - k.y) < 60) { if (!k.ik) k.ik = { x: b.x, y: b.y, z: b.z, w: 0, ty: b.y, tz: b.z }; k.ik.x = b.x; k.ik.y = b.y; k.ik.z = b.z; k.ik.w = Math.min(1, k.ik.w + .16); } else if (k.ik) k.ik.w *= .8;
  if (o && o.team !== T && !o.holding && !G.tried) {
    const h = keeperRigHit(k), near = dn && hyp(b.x - k.x - G.ux * 17, b.y - k.y - G.uy * 17) < 21 && t > .07 && t < .4, hand = near || h && (h.kind === 'hand' || h.kind === 'arm');
    if ((h || near) && !(hand && !box && !h)) {
      G.tried = true; const keep = o.keepK ?? 1, win = (dn ? sk.gs * (.58 + .4 * exposed(o)) : .6 * sk.gs + .1) / keep;
      if (Math.random() < win) {
        o.stagger = .4; o.kickCD = .45; o.charge = o.tap = o.wind = o.buffer = null; S.stats.tackles++; G.got = 1; crowdEvent('miss', 1 - T.idx, ownGoalX(T) === 0 ? 0 : 1);
        if (hand && box && dn && Math.random() < .78 * Math.min(1.15, sk.catch / T.sk.catch)) { S.stats.saves++; gkGrab(k, 0); } else { gkKnock(k, rnd(150, 270), rnd(10, 90)); sfx('parry'); }
        return;
      }
    }
  } else if (!o && !b.inNet && k.kickCD <= 0 && !shotAtKeeper(k)) {
    const rx = b.x - k.x, ry = b.y - k.y, d = hyp(rx, ry), rs = hyp(b.vx - k.vx, b.vy - k.vy, b.vz);
    if (dn && box && t > .06 && t < .5 && b.z < 24 && hyp(rx - G.ux * 17, ry - G.uy * 17) < 23) { G.got = 1; if (Math.random() < clamp(1.25 - rs / (1.1 * sk.catch), .15, .96)) gkGrab(k, 0); else { gkKnock(k, rnd(150, 260), rnd(20, 90)); sfx('parry'); } return; }
    // (rolling to him: into his hands, his knee down behind them)
    if (G.k === 'scoop' && box && t < .5 && b.z < 20 && d < (t < .1 ? 13 : 20)) { G.got = 1; gkGrab(k, 0); return; }
    if (G.k === 'slidec' && t > .04 && d < 32 && b.z < 18) { G.got = 1; const s = Math.sign(b.y - CY) || 1; b.vx = T.dir * rnd(330, 480); b.vy = s * rnd(190, 380); b.vz = rnd(70, 190); calm(b); b.intended = null; b.last = k; b.lastTeam = T.idx; k.kickCD = .35; sfx('tackle'); S.lastKick = { x: b.x, y: b.y, z: b.z, sp: 450, t: S.now, gk: true }; return; }
    if ((G.k === 'claim' || G.k === 'punch') && d < 19 && b.z > 26 && b.z < 78 + k.jz) {
      G.got = 1; let c = 0; for (const q of S.teams[1 - T.idx].players) if (hyp(q.x - k.x, q.y - k.y) < 40) c++;
      if (box && G.k === 'claim' && Math.random() < clamp(.97 - .07 * c - Math.max(0, rs - 420) / 900, .3, .97) * Math.min(1.05, sk.catch / T.sk.catch)) { gkGrab(k, 1); return; }
      // both fists: up and out, away from the middle
      gkKnock(k, rnd(300, 430), rnd(170, 260)); G.hit = t; sfx('parry'); return;
    }
  }
  // he's gone down and missed the ball, and there's somebody running into him: he brings him down, or he's hurdled
  if ((dn || G.k === 'slidec') && !G.got && !G.fl && t > .1 && t < .44) {
    const q = b.owner && b.owner.team !== T ? b.owner : !b.owner && b.last && b.last.team !== T && S.lastKick && !S.lastKick.kind ? b.last : null;
    if (q && q.state === 'run' && hyp(q.x - k.x - G.ux * 7, q.y - k.y - G.uy * 7) < 25 && hyp(q.vx, q.vy) > 80) {
      G.fl = true; if (foulsOn && Math.random() < sk.gf) foul(k, q, Math.atan2(q.y - k.y, q.x - k.x)); else { q.stagger = Math.max(q.stagger, .18); if (q.jz === 0) q.jvz = 70; }
    }
  }
}
// outside his box he can't pick it up: first time and a long way, towards the touchline if they're on top of him
function gkClear(k) {
  const T = k.team, b = S.ball, od = nearestOppDist(k.x, k.y, T), s = Math.sign(k.y - CY) || (Math.random() < .5 ? 1 : -1), a = toA(T, k.x);
  b.last = k; b.lastTeam = T.idx; b.intended = null; b.owner = k;
  if (od > 260) { gainBall(k); return; }
  if (od > 120) puntTo(k); else loftTo(k, fromA(T, clamp(a + rnd(620, 900), 0, PW - 200)), clamp(k.y + s * rnd(260, 620), 40, PH - 40), null, 1.15);
  k.kKind = 'kick'; k.kPow = 1; k.kLoft = true; sfx('shot', .8);
}
// the shot is struck: he picks it up after his reaction time (longer if he was caught moving: he has to plant his feet first).
// His first read is out by some distance (more for a quicker shot, less for a better keeper) and sharpens as the ball comes.
// a body between him and the ball as it's struck (a defender, an attacker) means he picks it up late
function screened(k, lk) {
  const dx = k.x - lk.x, dy = k.y - lk.y, L2 = dx * dx + dy * dy || 1, b = S.ball;
  for (const q of S.players) {
    if (q === k || q === b.last || q.state === 'fallen' || q.state === 'slide' || q.state === 'dive') continue;
    const u = ((q.x - lk.x) * dx + (q.y - lk.y) * dy) / L2;
    if (u > .15 && u < .92 && Math.abs((q.x - lk.x) * dy - (q.y - lk.y) * dx) / Math.sqrt(L2) < PR + 9) return true;
  }
  return false;
}
function startRead(k, K, lk) {
  const sk = k.sk || k.team.sk, mv = hyp(k.vx, k.vy), f = clamp(lk.sp / 900, .8, 1.4);
  K.seen = lk; K.plan = null;
  // reaction: mostly close to his level, now and then a beat slow; later still if he was moving or couldn't see it struck
  const react = (Math.max(.12, sk.kr * (.85 + .6 * Math.pow(Math.random(), 1.6))) + mv / 2000 + (screened(k, lk) ? rnd(.05, .1) : 0)) / SHOT_X;
  K.shot = { t0: lk.t, react, ey: randn() * sk.ke * f, ez: randn() * sk.ke * .55 * f,
    guess: Math.random() < sk.kg, margin: .03 + Math.abs(randn()) * sk.kc, v0: k.vy };
  k.read = clamp(sk.read * rnd(.5, 1.4), 0, 1);
  if (k.jz === 0 && mv < 40 && k.state === 'run') k.jvz = 36;   // the small set-hop as it's struck
}
// how far the keeper's fingertips get from his hips at full stretch towards a ball at height z, and how long a dive takes to
// cover a gap of `gap` (beyond that reach) to a ball at height z, after the push-off
const keeperReach = z => z < 46 ? KD.reach : lerp(KD.reach, KD.reachUp, clamp((z - 46) / 24, 0, 1));
function diveTime(gap, z) {
  const zp = keeperHipsAt(z), dz = zp - 22;
  const tv = dz > 0 ? (KD.vz - Math.sqrt(Math.max(0, KD.vz * KD.vz - 2 * KD.g * dz))) / KD.g || .4 : Math.sqrt(-2 * dz / KD.g);
  const vzu = dz > 0 ? Math.sqrt(2 * KD.g * dz) : 0, vl = Math.min(KD.v, Math.sqrt(Math.max(0, KD.vt * KD.vt - vzu * vzu)));
  return Math.max(Math.max(0, gap) / Math.max(40, vl), tv * .8);
}
// where his hips need to be for his hands to meet a ball at height z: lying out flat for a low ball, up in the air for a high one
const keeperHipsAt = z => z < 46 ? clamp(z - 3, 6, 40) : z - KD.reachUp * .75;
// once he has picked the shot up: watch, make a small adjustment if there's time, and commit when he has to
function keeperOnShot(k, K) {
  const b = S.ball, T = k.team, sk = k.sk || T.sk, sh = K.shot, el = S.now - sh.t0;
  // the shot is over: someone has touched it, it has stopped, or it's gone past him
  if (b.owner || (b.last && b.last.team === T) || T.dir * b.vx > -60 || toA(T, b.x) < toA(T, k.x) - 25) { K.shot = null; return false; }
  k.faceTo = gkOut(k); k.setW = 1;
  if (S.now - sh.t0 > .5) k.spread = 0;
  // still reacting: feet planting, nothing started yet
  if (el < sh.react) { k.dvx = k.dvy = 0; return true; }
  // a curler's bend shows itself as it travels: his read of it starts at his level and fills in over the flight
  const rd = k.read + (1 - k.read) * (1 - Math.exp(-el / .7));
  const m = simFlight(b, k.x, 2, rd);
  if (!m) { k.dvx = k.dvy = 0; return true; }
  if (S.lastKick.kind === 'chip' && m.z > 98) { K.shot = null; K.over = S.lastKick; return false; }
  // (his read sharpens from the moment it's struck: by the time he can move he has already seen some of its flight)
  const fade = Math.exp(-el * SHOT_X / sk.kt), py = m.y + sh.ey * fade, pz = Math.max(0, m.z + sh.ez * fade);
  // looks to be going wide or over: stay set and let it go (a misjudgement here is a goal)
  const g = simFlight(b, ownGoalX(T), 2, rd);
  if (g && (Math.abs(g.y + sh.ey * fade - CY) > GW / 2 + 18 || g.z + sh.ez * fade > GH + 10)) { k.dvx = k.dvy = 0; return true; }
  const dy = py - k.y, ady = Math.abs(dy), tArr = m.t;
  // close enough to take standing (or with one step), otherwise a dive. Time it needs: hands to the ball, or a step and the hands,
  // or planting his feet, the push-off and the flight
  // (a low one a little to the side: a quick step across and down with the hands, not a standing save or a full dive)
  const kind = ady < (pz < 12 ? 11 : KD.stand) && pz < 62 ? 'stand' : ady < 34 && pz < 52 ? 'step' : 'dive';
  const tNeed = kind === 'stand' ? .16 / SHOT_X : kind === 'step' ? .22 / SHOT_X : hyp(k.vx, k.vy) / ACC + KD.load + diveTime(ady - keeperReach(pz), pz);
  // he goes once he has read it well enough and there's only a little time to spare (so the dive doesn't have to be flat out),
  // or at the last moment he can; a keeper who guesses goes straight away
  const readIt = fade < .4;
  if (tArr <= tNeed + sh.margin || (readIt && tArr <= tNeed + .05 / SHOT_X + sh.margin) || (sh.guess && kind === 'dive')) { keeperCommit(k, K, kind, py, pz, tArr); keeperMotor(k, 0); return true; }
  // there's time: a small step across if it's well wide of him, otherwise stay set
  if (tArr > tNeed + .22 && ady > 20) { k.dvx = 0; k.dvy = Math.sign(dy) * 55; } else { k.dvx = k.dvy = 0; }
  return true;
}
function keeperCommit(k, K, kind, ty, tz, tArr) {
  // wrong-footed: he was moving the other way when it was struck, so he pushes off from the wrong foot (slower); moving the right
  // way he has already shifted his weight that way (a little quicker)
  const dir = Math.sign(ty - k.y) || 1, v0 = K.shot ? K.shot.v0 : 0, wrong = Math.abs(v0) > 20 ? (Math.sign(v0) === dir ? -1 : 1) : 0;
  K.plan = { kind, dir, ty, tz, arr: S.now + tArr, t: 0, phase: kind === 'dive' ? 'plant' : 'go', wrong };
  K.plan.foot = kind === 'step' && tz < 13 && tArr < .3 && Math.abs(ty - k.y) > 15;   // (a low one, quick, a step away: a foot goes out to it as well)
  k.ik = { x: k.x, y: ty, z: tz, w: 0, ty, tz };
}
// carrying out what he committed to. A dive: plant the feet, push off (a step out with the near foot), then launch. A standing
// save or a step: hands to where he thinks it's going. Nothing here can change the direction once it's chosen.
function keeperMotor(k, dt) {
  const K = keeperMind(k), P = K.plan, b = S.ball, T = k.team;
  if (!P) return;
  P.t += dt; k.faceTo = gkOut(k); k.setW = 1;
  if (P.kind === 'dive') {
    if (P.phase === 'plant') { k.dvx = k.dvy = 0; if (hyp(k.vx, k.vy) < 18) { P.phase = 'load'; P.lt = 0; } return; }
    if (P.phase === 'load') {
      P.lt += dt; k.dvx = 0; k.dvy = P.dir * 50;   // the push-off step
      if (P.lt >= KD.load + (P.wrong > 0 ? .05 : P.wrong < 0 ? -.03 : 0)) keeperDive(k, P);
      return;
    }
    return;
  }
  // standing save or a step: the body hardly moves (a step across, a crouch for a low one, a jump for a high one); the hands go to it
  const left = P.arr - S.now;
  k.dvx = 0; k.dvy = P.kind === 'step' && P.t < .14 / SHOT_X ? P.dir * 160 * SHOT_X : 0;
  if (P.tz > 48 && k.jz === 0 && left < .24 && !P.jumped) { P.jumped = true; k.jvz = clamp((P.tz - 40) * 5, 60, 190); }
  if (left < -.35 || b.owner || (b.last && b.last.team === T)) { K.plan = null; K.shot = null; }
}
// the dive itself: he leaves the ground sideways (and up for a high ball) as hard as the ball needs, up to what a keeper can do,
// aiming to get his hands to where he expects it. His hips then follow a free flight under gravity; he lands on his side.
function keeperDive(k, P) {
  const K = keeperMind(k), tc = Math.max(.08, P.arr - S.now), reach = keeperReach(P.tz), gap = Math.abs(P.ty - k.y) - reach;
  const zp = keeperHipsAt(P.tz), z0 = k.rig ? k.rig.o[2] : 22, vz = clamp((zp - z0 + .5 * KD.g * tc * tc) / tc, -120, KD.vz);
  // he explodes off the ground: near full speed, only easing off when that would carry his hands well past the ball
  const vmax = Math.sqrt(Math.max(0, KD.vt * KD.vt - Math.max(0, vz) ** 2));
  const vy = Math.min(vmax, KD.v, Math.max(40, gap / tc, Math.min(KD.v * .9, (Math.max(0, gap) + KD.reach * .22) / tc)));
  if (!penP() && !P.miss) { const m = simFlight(S.ball, k.x, 2, 1), d = m ? (m.y - k.y) * P.dir : 99; if (d < 6 && d > -44 && m.z < 34) P.miss = true; }   // (it's really going behind him: he read it wrong, or it was turned in. A leg goes back for it)
  setSt(k, 'dive', 1.2); k.diveDir = P.dir; k.diveH = clamp((P.tz - 8) / 55, 0, 1); k.cT = k.pT = 9;
  k.vx = k.team.dir * 28; k.vy = P.dir * vy; k.jz = 0; k.jvz = 0;
  k.dv = { at: S.now, z0, vz, ty: P.ty, tz: P.tz, tc, land: 0, k: diveKind(k, P, gap, tc), tf: (vz + Math.sqrt(vz * vz + 2 * KD.g * Math.max(0, z0 - 7))) / KD.g, v: vy, vi: 0 };
  k.dv.one = DIVE[k.dv.k].one || null;
  k.face = gkOut(k);
  K.plan = null; K.shot = null;
}
// the hips' height during a dive: free flight from take-off; once down he lies there (the pose keeps him above the grass)
function diveHips(k) { const D = k.dv; if (!D) return 0; const t = S.now - D.at; return D.z0 + D.vz * t - .5 * KD.g * t * t; }
// an older, simpler call used by penalties: dive towards side sgn for a ball at about height h (0 low to 1 high), arriving in t
function startDive(k, sgn, dist, t, h = .5) {
  if (k.state !== 'run') return;
  const K = keeperMind(k);
  K.plan = { kind: 'dive', dir: sgn, ty: k.y + sgn * (dist + KD.reach), tz: 8 + 55 * h, arr: S.now + Math.max(.2, t) + KD.load, t: 0, phase: 'load', lt: penP() ? KD.load * .4 : 0, wrong: 0 };
  k.ik = { x: k.x, y: K.plan.ty, z: K.plan.tz, w: 0, ty: K.plan.ty, tz: K.plan.tz };
}
// is a short one safe? Rolled, nobody gets to it on the way; thrown, nobody could be there by the time it comes down
function gkSafe(k, r, d) {
  const T = k.team, t = k.holding && d >= 430 ? clamp(d / 640, .55, 1.3) : 0;
  return t ? (nearestOppDist(r.x, r.y, T) > 170 + SPRINT * t * .95 ? 1 : 0) : passOdds(k, r.x + r.vx * .4, r.y + r.vy * .4, d, arriveSpeed(d), -.36) > .9 && nearestOppDist(r.x, r.y, T) > 110 ? 1 : 0;
}
// a long one: the computer's keeper picks out whichever forward or winger has the most room
function puntTo(k) {
  const T = k.team, bb = isA(k, 'Big boot') ? 1.1 : 1; if (S.human === T.idx) { loftTo(k, fromA(T, PW * rnd(.48, .62) * bb), CY + rnd(-520, 520), null); return; }
  let best = null, bs = -1e9; for (const r of T.players) { if (r.role !== 'F' && r.pos !== 'WM') continue; const s = Math.min(260, nearestOppDist(r.x, r.y, T)) + rnd(0, 90); if (s > bs) { bs = s; best = r; } }
  loftTo(k, fromA(T, clamp(best ? toA(T, best.x) : PW * .6, PW * .5, PW * .68 * bb)), best ? best.y : CY, null);
}
function keeperDistribute(k) {
  const T = k.team; let best = null, bs = -1e9;
  for (const r of T.players) {
    if (r === k) continue;
    const d = hyp(r.x - k.x, r.y - k.y); if (d < 150 || d > 1000) continue;
    const s = Math.min(180, nearestOppDist(r.x, r.y, T)) * 1.1 - d * .06 + toA(T, r.x) * .03 - ((S.human === T.idx ? laneBlocked(T, k.x, k.y, r.x, r.y, 30) : !gkSafe(k, r, d)) ? 260 : 0) + rnd(0, 40);
    if (s > bs) { bs = s; best = r; }
  }
  // short: roll it out; medium: throw it; otherwise kick it long. Not with the ball at his feet (after a back pass): just pass it.
  if (!k.holding) { k.holding = false; if (best && bs > 60) passTo(k, best); else puntTo(k); return; }
  const kind = best && bs > 60 ? (hyp(best.x - k.x, best.y - k.y) < 430 ? 'roll' : 'gthrow') : 'punt';
  k.dist = { kind, r: kind === 'punt' ? null : best, t: 0, rel: kind === 'roll' ? .36 : kind === 'gthrow' ? .42 : .4 };
  k.bH = kind === 'punt' ? 0 : 1;
}
function releaseDist(k) {
  const D = k.dist, T = k.team; k.dist = null; k.holding = false; k.bH = 0;
  if (D.kind === 'roll') { passTo(k, D.r); k.kKind = 'roll'; }
  else if (D.kind === 'gthrow') { const d = hyp(D.r.x - k.x, D.r.y - k.y); loftTo(k, D.r.x, D.r.y, D.r, clamp(d / 640, .55, 1.3)); k.kKind = 'gthrow'; }
  else { puntTo(k); k.kKind = 'kick'; k.kPow = 1; k.kLoft = true; }
}

// ---------- kicking ----------
function kick(p, vx, vy, vz, target) {
  const b = S.ball, thr = p.holding && !p.gk; b.carry = null; b.placed = false; p.plw = 0; p.carryC = false; p.kFootL = !!(p.st && p.st.foot === 'L');
  b.owner = null; p.holding = false;
  b.vx = vx; b.vy = vy; b.vz = vz; b.through = false; calm(b); if (b.z < 1) b.z = 1;
  if (S.human >= 0 && !isCtl(p) && S.teams[S.human]) S.teams[S.human].passKeys = null;
  b.last = p; b.lastTeam = p.team.idx; b.intended = target || null; S.lastKick = { x: b.x, y: b.y, z: b.z, sp: hyp(vx, vy), t: S.now, gk: p.gk };
  p.kickCD = .28; p.charge = null; p.chargeT = 0; p.buffer = null;
  p.kT = 0; p.kDir = hyp(vx, vy) > 1 ? Math.atan2(vy, vx) : p.face; p.kPow = clamp(hyp(vx, vy) / 900, .2, 1); p.kLoft = vz > 190; p.kKind = thr ? 'throw' : 'kick';
  const set = S.phase === 'restart' || S.phase === 'kickoff'; b.no = set ? p : null; b.noT = S.now; b.thr = thr;
  if (set) { S.phase = 'play'; S.restart = null; S.ko = null; b.fromSet = S.now; if (isCtl(p) && !target) setCtl(p.team, nearestTo(p.team, b.x + vx * .6, b.y + vy * .6, true, p)); }
}
// whoever took a set piece can't touch it again till somebody else has
const barred = p => { const b = S.ball; return b.no === p && b.last === p && S.now - b.noT < 6; };
const loftTime = d => clamp(.55 + d / 900, .6, 2.1);
function receiverAuto(r, tx, ty, t) { const b = S.ball; b.intended = r; b.intendedUntil = S.now + t + .6; b.arriveAt = S.now + t; r.autoT = { x: tx, y: ty }; r.autoUntil = S.now + t + .5; }

// mistakes come from being closed down: with time he hardly misplaces one, with a man on him he's rushed
const rushed = p => .6 + 1.5 * clamp((75 - nearestOppDist(p.x, p.y, p.team)) / 50, 0, 1);
// give and go: a short pass forwards, and he keeps running for the return
function giveGo(p, r) {
  const T = p.team, a = toA(T, p.x); if (S.phase !== 'play' || p.gk || p.pos === 'CB' || r.gk || a < PW * .42 || a > PW - 330 || hyp(r.x - p.x, r.y - p.y) > 420 || S.now < (p.runCd || 0) || Math.random() > .2 + T.sk.runs * .15) return;
  const y = clamp(p.y + (r.y > p.y ? -1 : 1) * 60, 70, PH - 70); p.gg = { x: fromA(T, Math.min(PW - 130, a + 330)), y, at: S.now };
}
// a ground pass into the receiver's path, struck so it arrives at a speed they can control. Your passes go exactly where you aim.
function passTo(p, r) {
  const b = S.ball, me = isCtl(p), sk = p.team.sk; let tx = r.x, ty = r.y;
  for (let i = 0; i < 3; i++) { const d = hyp(tx - b.x, ty - b.y), va = arriveSpeed(d), t = rollTime(rollKick(d, va), va); tx = r.x + r.vx * t * .85; ty = r.y + r.vy * t * .85; }
  tx = clamp(tx, 15, PW - 15); ty = clamp(ty, 15, PH - 15);
  const d = hyp(tx - b.x, ty - b.y) || 1, ak = aimK(p, d), va = me || sk.smart ? Math.min(passPace(p, tx, ty, d).va, me ? 520 : 440 * sk.touch) : arriveSpeed(d), v0 = rollKick(d, va), v = v0 * (me ? 1 : 1 + rnd(-1, 1) * sk.powErr * ak * rushed(p));
  const ang = Math.atan2(ty - b.y, tx - b.x) + rnd(-1, 1) * (me ? .008 : sk.passErr * rushed(p)) * ak;
  kick(p, Math.cos(ang) * v, Math.sin(ang) * v, b.z > 10 ? 0 : rnd(0, 18), r);
  receiverAuto(r, tx, ty, rollTime(v0, va)); giveGo(p, r);
  S.stats.passes++; sfx('pass');
}
function loftTo(p, tx, ty, r, flight) {
  const b = S.ball, me = isCtl(p), sk = p.team.sk, ft = d => flight || loftTime(d);
  if (r) for (let i = 0; i < 2; i++) { const t = ft(hyp(tx - b.x, ty - b.y)); tx = r.x + r.vx * t * .8; ty = r.y + r.vy * t * .8; }
  tx = clamp(tx, 10, PW - 10); ty = clamp(ty, 10, PH - 10);
  // launch speed that lands it on the spot, allowing for air drag
  const d = hyp(tx - b.x, ty - b.y) || 1, ak = aimK(p, d, true), t = ft(d), v = d * AIR_K / (1 - Math.exp(-AIR_K * t)) * (me ? 1 : 1 + rnd(-1, 1) * sk.powErr * .6 * ak), vz = (.5 * GRAV * t * t - b.z) / t;
  const ang = Math.atan2(ty - b.y, tx - b.x) + rnd(-1, 1) * (me ? .012 : sk.passErr * rushed(p)) * ak;
  kick(p, Math.cos(ang) * v, Math.sin(ang) * v, vz, r);
  if (r) receiverAuto(r, tx, ty, t);
  S.stats.passes++; S.stats.lofts++; sfx('chip');
}
// shots: about 20 m/s on a gentle one up to about 35 m/s flat out
// ---------- shooting ----------
// Three kinds of shot. normal: driven and fairly low. finesse: from an angle into the far corner, slower and curled in from
// outside the post. power: a double tap, wound up first, very hard and low but less accurate.
// side: which post (-1 the one at the top of the screen, 1 the bottom). base: the shooter's basic error (yours or the computer's level)
// o.aimed: you chose the corner with the direction keys (so it goes closer to the post); o.ai: the computer's shot
function takeShot(p, side, pow, base, o = {}) {
  const T = p.team, b = S.ball, gx = oppGoalX(T), off = b.y - CY, d = hyp(gx - b.x, off);
  const ang = Math.atan2(Math.abs(off), Math.abs(gx - b.x)), far = side === -Math.sign(off);
  // a finesse needs you to be aiming for that far corner (pressing towards it); the computer picks it by itself
  const onGoal = o.gy == null || Math.abs(o.gy - CY) < GW / 2 + 20;
  const kind = o.power ? 'power' : (o.ai && !o.drive || o.aimed) && far && onGoal && (o.gy == null || Math.abs(o.gy - CY) > GW / 4) && Math.abs(off) > 40 && ang > .26 && ang < 1.2 && d > 170 && d < 1000 ? 'finesse' : 'normal';
  // how far inside the post it's aimed
  const inset = o.inset != null ? o.inset : { normal: [28, 16, 14], finesse: [14, 12, 12], power: [30, 18, 16] }[kind][o.ai ? 2 : o.aimed ? 1 : 0];
  shootAt(p, gx, o.gy != null ? o.gy : CY + side * (GW / 2 - inset), pow, base, kind);
}
const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
// A shot. A placed shot about 25 m/s, a driven one 30-39 m/s, a power shot about 45 m/s, a finesse 24-30 m/s.
// It's struck nearly flat and kept low: launched a few degrees up, it rises a little, then drops slightly by the goal as it slows.
// Height comes from leaning back on an over-hit shot, from a finesse (lifted so it can bend in), or from a poor contact.
// How cleanly it's struck (contact, 0 to 1) decides how true it flies: a good contact goes where it was aimed, a poor one loses pace,
// flies higher (or skids along the ground), drifts off line and can slice. base: the shooter's basic spread (yours or the computer's level).
// o: test-only overrides ({ q } fixes the contact).
// the right amount of power for where he is: a band on the power bar. Close in it's low (full power from six yards flies over), from
// range it's higher. Better finishers have a wider band. Above it the shot climbs quickly (over the bar); below it it's soft.
function shotAcc(p, d) { const st = p.st || {}; return d < 520 ? st.fin || 60 : lerp(st.fin || 60, st.lng || 60, clamp((d - 520) / 380, 0, 1)); }
function sweetSpot(p) {
  const b = S.ball, d = hyp(oppGoalX(p.team) - b.x, CY - b.y), acc = shotAcc(p, d), s = clamp(.22 + d / 1150, .3, .86), w = .07 + .1 * acc / 99;
  return { s, lo: s - w * 1.3, hi: s + w * .7, acc };
}
function shootAt(p, gx, gy, pow, base, kind = 'normal', o = null) {
  const b = S.ball, st = p.st || { fin: 60, pow: 60, cur: 60, lng: 60, cmp: 60 }, d = hyp(gx - b.x, gy - b.y) || 1;
  // the technique that counts: finishing close in, long shots from further out, and curve as well for a finesse
  let acc = d < 520 ? st.fin : lerp(st.fin, st.lng, clamp((d - 520) / 380, 0, 1));
  if (kind === 'finesse') acc = (acc + st.cur) / 2;
  // contact: technique, then a defender close by (less so for a composed player), going for too much power, a power shot's
  // harder technique, shooting across the body, or hitting a ball off the ground
  const od = nearestOppDist(p.x, p.y, p.team), across = Math.abs(angDiff(p.face, Math.atan2(gy - b.y, gx - b.x)));
  let q = .6 + .35 * acc / 99 + randn() * (.05 + .07 * (1 - acc / 99));
  if (od < 75) q -= (1 - st.cmp / 99) * .25 * (75 - od) / 75;
  if (kind === 'power') q -= .07;
  const SW = sweetSpot(p), over = kind !== 'power' ? Math.max(0, pow - SW.hi) : 0, under = kind !== 'power' ? Math.max(0, SW.lo - pow) : 0;
  q -= over * .6;
  if (across > .9) q -= (across - .9) * .12;
  if (b.z > 8) q -= .08;
  const run = hyp(p.vx, p.vy); if (run > 150) q -= (run - 150) / 100 * .08;
  if (!isCtl(p)) q -= (base - .06) * .8 + randn() * .03;
  // which foot: the stronger one, unless the shot goes well across to that side of him (a right-footer shooting off to his right
  // tends to use his left); the weaker foot costs a little accuracy and pace, less the better it is
  const sF = st.foot === 'L' ? 'L' : 'R', rel = angDiff(p.face, Math.atan2(gy - b.y, gx - b.x)) * (sF === 'R' ? 1 : -1);
  const weak = o && o.foot ? o.foot !== sF : Math.random() < .06 + clamp((rel - .3) / .9, 0, .8) * (.6 + .1 * (st.wf || 3));
  const foot = weak ? (sF === 'R' ? 'L' : 'R') : sF, wk = weak ? (5 - (st.wf || 3)) / 4 : 0;
  q -= wk * .07; p.kFootL = foot === 'L';
  q = clamp(o && o.q != null ? o.q : q, 0, 1);
  // pace: from the power bar and the shot power stat; a poor contact loses some
  const pf = (1 + (st.pow - 70) * .0025) * (1 - wk * .05);
  let sp = (kind === 'power' ? 1380 * pf : kind === 'finesse' ? 760 + 180 * pow : lerp(760, 1150, pow) * pf) * (.86 + .14 * q) * (1 + randn() * .02) * SHOT_X;
  // height as it crosses the line: a placed shot just off the grass, a driven one up to about knee or thigh height, a power shot
  // low and hard, a finesse higher so it can bend in; holding the power right to the end leans him back and it rises (top corner or
  // over). A mis-hit mostly goes up (under the ball); now and then it's topped and skids along the ground.
  // height: a normal or power shot leaves the foot at a launch angle (a driven shot a few degrees, an over-hit one more), so close
  // in it stays low and fast and from range the same angle carries higher before it drops. A poor contact is mostly a bigger
  // angle (under the ball), now and then a topped one skidding along the ground. A finesse is set by its height at the line.
  const dG = hyp(gx - b.x, gy - b.y), tF = dG / sp * (1 + (AIR_K + SHOT_QD * sp) * dG / sp * .5), drop = .5 * GRAV * SHOT_G * tF * tF;
  const lineH = deg => dG * Math.tan(deg * Math.PI / 180) - drop;
  let h;
  if (kind === 'finesse') h = 22 + rnd(0, 26);
  else {
    // the height he means it to cross the line at (low for a soft one, about waist high for a hard one), as a launch angle, kept
    // shallow close in so a short shot is driven rather than lifted
    const hI = kind === 'power' ? rnd(4, 26) : (3 + 26 * Math.min(pow, SW.s) * rnd(.6, 1.2)) * (1 - under), aI = Math.min(Math.atan((hI + drop) / dG) * 180 / Math.PI, dG < 330 ? 5.5 : 9);
    // over the band he leans back and gets under it: it climbs fast
    let a = aI + over * rnd(30, 48) * (1.15 - .4 * SW.acc / 99);
    const ae = isCtl(p) ? .6 + 11 * Math.pow(1 - q, 1.3) : .4 + 9 * Math.pow(1 - q, 1.5), ar = randn();
    a += ar > -.4 ? Math.abs(ar) * ae : -Math.abs(ar) * ae * .5;
    h = Math.max(0, lineH(a));   // (too low and it skids in off the grass)
  }
  if (kind === 'finesse') { const hs = 4 + 110 * Math.pow(1 - q, 1.5), hr = randn(); h += (hr > -.4 ? Math.abs(hr) * hs : -Math.abs(hr) * hs * .5) + over * dG * rnd(.5, .8); }
  if (q < .45 && Math.random() < (.45 - q) * 1.6) { sp *= rnd(.55, .75); h = rnd(0, 6); }
  if (o && o.h != null) h = o.h;
  h = Math.max(0, h);
  // the swerve. A finesse bends in from outside the post (the better the curve stat, the bigger the bend). Any other shot has some
  // natural sidespin, curling the way his kicking foot sends it (a right foot towards his left), and a poor contact slices it.
  // A good shooter allows for the curl, so it still ends up near where he aimed; a poor one doesn't, and it drifts off.
  // A power shot has hardly any spin, but wobbles a little in the air (a knuckleball) and dips late; a driven shot dips a little.
  const curlS = foot === 'R' ? -1 : 1, ctl = clamp((acc * .6 + st.cur * .4 - 30) / 65, 0, 1);
  const gfK = SHOT_G * (kind === 'power' ? 1.2 : kind === 'normal' ? 1.08 : 1);
  let L;
  if (kind === 'finesse') {
    const bend = (.25 + .7 * st.cur / 99) * (1 - wk * .2);
    L = aimShot(b, gx, gy, sp, h, bend, gfK, SHOT_QD);
    L.spin *= 1 + randn() * (.05 + (1 - st.cur / 99) * .4 + (1 - q) * .25);
  } else {
    // mostly the way his foot sends it, now and then struck with the outside and the other way
    const cs = curlS * (Math.random() < .78 ? 1 : -1), nat = (kind === 'power' ? rnd(0, .02) : rnd(.05, .16) * (.7 + .6 * pow)) * (1 + wk * .3);
    L = aimShot(b, gx, gy, sp, h, nat * (.2 + .75 * ctl), gfK, SHOT_QD, cs);
    const t0 = dG / sp * (1 + (AIR_K + SHOT_QD * sp) * dG / sp * .5);
    L.spin = cs * nat / t0 + randn() * (1 - q) * (kind === 'power' ? .3 : .7);
    // topspin or backspin he didn't quite mean: it dips under or holds up (less of it for a good striker)
    L.gf = gfK * (1 + randn() * .1 * (1.25 - ctl));
  }
  // and how far off line it goes: a power shot sprays more, and so does a poor contact (a big gap between good and poor finishers).
  // The computer's shots work the same way as yours, only its basic spread depends on the level
  const sd = base * (kind === 'power' ? 1.3 : kind === 'finesse' ? .9 : 1) * (.2 + 2.7 * (1 - q));
  const ang = L.ang + randn() * sd;
  kick(p, Math.cos(ang) * sp, Math.sin(ang) * sp, L.vz, null); p.kFootL = foot === 'L';
  b.spin = L.spin; b.gf = L.gf; b.qd = SHOT_QD;
  b.kn = kind === 'power' ? rnd(260, 620) * (.7 + .8 * (1 - q)) : kind === 'normal' && pow > .78 && Math.random() < .3 ? rnd(80, 220) : 0; b.knP = rnd(0, TAU); b.knT = 0; Object.assign(S.lastKick, { kind, q, h }); if (kind === 'finesse') p.kKind = 'curl';
  if (kind === 'power') cam.shake = Math.max(cam.shake, isCtl(p) ? 3 : 0);
  S.stats.shots++; if (kind !== 'normal') S.stats[kind]++; if (hyp(gx - b.x, gy - b.y) < 800) crowdEvent('chance', p.team.idx, gx === 0 ? 0 : 1); sfx('shot', kind === 'power' ? 1.35 : kind === 'finesse' ? .8 : 1);
}
// the launch (direction and upward speed) that puts the ball through (gx, gy) at height h, allowing for drag, gravity and, for a
// curled shot, the bend: it's sent off wide of the target and turns `turn` radians on the way in. Found by flying it and correcting.
function aimShot(b, gx, gy, sp, h, turn, gf, qd = 0, sg = 0) {
  const dx = gx - b.x, dy = gy - b.y, d = hyp(dx, dy) || 1, c = Math.atan2(dy, dx), z0 = Math.max(b.z, 1);
  const t0 = d / sp * (1 + (AIR_K + qd * sp) * d / sp * .5), sgn = turn ? sg || Math.sign((CY - gy) * Math.cos(c)) || 1 : 0;
  const L = { ang: c - sgn * turn / 2, vz: (h - z0 + .5 * GRAV * gf * t0 * t0) / t0, spin: sgn * turn / t0, gf };
  const fly = (ang, vz) => simFlight({ x: b.x, y: b.y, z: z0, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, vz, spin: L.spin, gf, qd }, gx, 3);
  for (let i = 0; i < 5; i++) {
    const r = fly(L.ang, L.vz); if (!r) break;
    const r2 = fly(L.ang + .002, L.vz), dyda = r2 ? (r2.y - r.y) / .002 : 0;
    if (Math.abs(dyda) > 1) L.ang += clamp((gy - r.y) / dyda, -.05, .05);
    L.vz += (h - r.z) / Math.max(.1, r.t);
    if (Math.abs(gy - r.y) < .5 && Math.abs(h - r.z) < .5) break;
  }
  L.vz = clamp(L.vz, -60, 520);
  return L;
}
// a power shot: the shooter slows, draws the leg right back (the camera zooms in on yours), then strikes.
// A defender can still nick the ball during the wind-up.
function startWind(p, side, human) {
  p.wind = { t: 0, dur: human ? .38 : .42, side, human, aimed: false, dir: p.face };
  if (human && p.aimA == null) { p.aimA = p.face; p.aimAt = S.now; }
  p.charge = null; p.tap = null; p.buffer = null;
  if (human && !S.demo) cam.pz = { p, end: -9 };
}
function windTick(p, dt) {
  const W = p.wind, T = p.team, b = S.ball;
  W.t += dt; p.dvx = p.vx * .3; p.dvy = p.vy * .3; p.sprinting = false;
  if (W.human) { const iv = inputVec(); if (iv.x || iv.y) { p.aimA = (p.aimA ?? p.face) + clamp(angDiff(p.aimA ?? p.face, Math.atan2(iv.y, iv.x)), -3.2 * dt, 3.2 * dt); W.aimed = true; } p.aimAt = S.now; W.dir = p.aimA ?? W.dir; }
  p.faceTo = Math.atan2(CY - p.y, oppGoalX(T) - p.x);
  if (W.t >= W.dur && (atFeet(p) || W.t > W.dur + .3)) {
    p.wind = null; if (cam.pz && cam.pz.p === p) cam.pz.end = S.now;
    const gy = W.human ? humanAimY(p, W.dir) : null, side = gy != null ? Math.sign(gy - CY) || 1 : W.side || -Math.sign((b.y - CY) || (Math.random() - .5));
    takeShot(p, side, 1, W.human ? .06 : longAim(T.sk, hyp(oppGoalX(T) - b.x, CY - b.y)), { power: true, aimed: W.aimed, ai: !W.human, gy });
  }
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
  startFall(q, a, 0, 0, false); setSt(q, 'fallen', 1); q.fallDir = a; q.fallUp = Math.cos(q.face - a) < 0; q.lyYaw = q.fallUp ? a + Math.PI : a;
  q.vx += Math.cos(a) * 120; q.vy += Math.sin(a) * 120; q.charge = null; q.holding = false;
  const b = S.ball; if (b.owner === q) { b.owner = null; b.vx = q.vx * .8 + rnd(-60, 60); b.vy = q.vy * .8 + rnd(-60, 60); b.vz = rnd(0, 60); }
  spawnPuff(q.x, q.y); sfx('fall');
}

// ---------- you ----------
// sprinting is tapped, not held: each tap adds to a burst that fades on its own. About 2 taps a second is a small burst, 4 a good
// one, 6 or more flat out. It belongs to the team, so it carries over when you switch player.
const BURST_TAP = .26, BURST_T = .6;
const burstOf = T => (T.burst || 0) * Math.exp(-Math.max(0, S.now - (T.burstAt || 0)) / BURST_T);function humanTick(T, dt, moveOnly) {
  const b = S.ball;
  let p = T.ctl;
  if (!p || p.gk) { p = nearestTo(T, b.x, b.y, true); setCtl(T, p); }
  p = aimSwitch(T, p);
  p.dvx = p.dvy = 0; p.sprinting = false; p.spK = 1;
  if (hit('sprint') || keys.T_sprint && S.now - (T.burstAt || 0) > .25) { T.burst = Math.min(1, burstOf(T) + BURST_TAP); T.burstAt = S.now; }
  // (on a touch screen, holding it is like tapping steadily; tapping fast is still quicker. A tired player's burst is weaker)
  p.burst = Math.min(1, burstOf(T) * 1.12) * clamp((p.stamina - .03) / .17, 0, 1);
  const iv = inputVec(), has = b.owner === p, moving = !!(iv.x || iv.y);
  const aim = moving ? Math.atan2(iv.y, iv.x) : p.face, ax = Math.cos(aim), ay = Math.sin(aim);
  if (p.aimA != null && (p.charge === 'shoot' || p.tap)) { if (moving) p.aimA += clamp(angDiff(p.aimA, aim), -3.2 * dt, 3.2 * dt); p.aimAt = S.now; }
  if (p.state === 'run') {
    const spr = p.burst > .1, max = lerp(RUN, SPRINT, p.burst) * p.spd * (has ? .92 : 1);
    // a pass is on its way to you: your player goes to meet it (or runs onto a through ball). While you keep holding the
    // direction you passed in, it's ignored; press a different direction (or let go and press again) and it nudges the run.
    if (!has && !b.owner && b.intended === p && S.now < b.intendedUntil) {
      const c = b.through && p.autoT ? p.autoT : interceptFor(p, T.meetT || 0).pt, pk = T.passKeys;
      moveTo(p, c.x, c.y, true);
      if (pk && newDir(iv, pk)) T.passKeys = null;
      if (moving && !T.passKeys) { p.dvx = p.dvx * .55 + iv.x * max * .45; p.dvy = p.dvy * .55 + iv.y * max * .45; }
    }
    else {
      if (moving) { p.dvx = iv.x * max; p.dvy = iv.y * max; p.sprinting = spr; p.spK = p.burst; p.autoUntil = 0; }
      if (!has && lockOn(T, p, iv, moving, max, spr, dt)) {}
      else if (moving) {}
      else if (has && !b.skl) shield(p, dt);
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
  if (has && p.state === 'run') { const K = b.skl; skillInput(T, p, iv, moving); if (K && K.k === 'go') { if (moving) b.skl = null; else { const v = lerp(RUN, SPRINT, Math.max(p.burst, .6)) * p.spd * .92; p.dvx = Math.cos(K.to) * v; p.dvy = Math.sin(K.to) * v; p.sprinting = true; } } }
  // who a pass would go to right now (shown with a ring under them)
  T.passPick = has ? smartPass(p, ax, ay).r : null;
  if (moveOnly) return;
  const bd = hyp(b.x - p.x, b.y - p.y), loose = !b.owner, near = loose && bd < 110 && !b.inNet;
  if (has) {
    // the ball has to be at your feet to kick it: when you have knocked it ahead, the kick happens as you reach it
    const feet = atFeet(p);
    if (p.wind) { windTick(p, dt); return; }
    if (p.buffer && feet && S.now - p.buffer.t < .5) { const bf = p.buffer; p.buffer = null; doAction(p, bf); return; }
    // a quick tap of shoot waits a moment for a second tap: two quick taps make a power shot, one is a normal shot
    if (p.tap) {
      if (hit('shoot')) { startWind(p, 0, true); return; }
      if (hit('pass') || hit('thru') || hit('chip')) p.tap = null;
      else if (S.now - p.tap.p0 >= TAP_FIRE && S.now - p.tap.t > .03) { const tp = p.tap; p.tap = null; if (!feet) p.buffer = { a: 'shoot', t: S.now, pow: tp.pow, dir: aim, tap: true }; else if (!chipShot(p)) humanShoot(p, iv, ax, ay, tp.pow); return; }   // (a tap with the keeper well off his line: over him)
      else return;
    }
    if (hit('pass')) { if (feet) humanPass(p, ax, ay); else p.buffer = { a: 'pass', t: S.now, dir: aim }; }
    else if (hit('thru')) { if (feet) humanThrough(p, ax, ay); else p.buffer = { a: 'thru', t: S.now, dir: aim }; }
    else {
      if (!p.charge) { if (hit('shoot')) { p.charge = 'shoot'; p.chargeT = 0; p.pressT = S.now; p.aimA = iv.x || iv.y ? Math.atan2(iv.y, iv.x) : p.face; p.aimAt = S.now; } else if (hit('chip')) { p.charge = 'chip'; p.chargeT = 0; } }
      if (p.charge) {
        p.chargeT += dt;
        if (!down(p.charge) || p.chargeT > CHARGE_FULL + .2) {
          const pow = Math.min(1, p.chargeT / CHARGE_FULL), a = p.charge, tapped = a === 'shoot' && p.chargeT < TAP_MAX; p.charge = null;
          if (tapped) p.tap = { t: S.now, p0: p.pressT != null ? p.pressT : S.now - p.chargeT, pow: Math.max(pow, .45) };   // a quick tap is still a firm, driven strike
          else if (!feet) p.buffer = { a, t: S.now, pow, dir: aim };
          else if (a === 'shoot') humanShoot(p, iv, ax, ay, pow); else humanChip(p, ax, ay, pow);
        }
      }
    }
    return;
  }
  if (p.charge) { p.chargeT += dt; if (!down(p.charge)) { p.buffer = { a: p.charge, t: S.now, pow: Math.min(1, p.chargeT / CHARGE_FULL), dir: aim }; p.charge = null; } }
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
// switching, without the ball: push a new direction and you get the nearest player who'd be running at the ball that way (push left and
// it's the one just to the right of the ball). There's no key for it. A push has to last a few frames, so rolling from one key to the next doesn't count as two.
const SW_HOLD = .03, SW_CONE = .5, SW_NEAR = 85, SW_GUARD = 450;
// It also looks again by itself, for the direction you're already holding, when the play changes: they pass it, somebody new gets it, or
// your man's been beaten. Only for somebody clearly better placed, and never when you're in a challenge
function aimSwitch(T, p) {
  const b = S.ball, own = b.owner, iv = inputVec(), k = TCH.dir ? 'T' + TCH.n : iv.x || iv.y ? Math.sign(iv.x) + ',' + Math.sign(iv.y) : '';
  if (k !== T.swK) { T.swK = k; T.swT = k ? S.now : 0; }
  const push = !!T.swT && S.now - T.swT >= SW_HOLD; if (push) T.swT = 0;
  const R = S.restart, ours = S.phase === 'restart' ? R && R.team === T.idx : own ? own.team === T : b.intended && b.intended.team === T && S.now < b.intendedUntil;
  const sit = ours ? null : own || S.lastKick; if (sit !== T.swS) { T.swS = sit; T.swE = sit ? S.now + .09 : 0; }
  if (ours) return p;
  if (own && !T.swE && S.now - (T.swAt || 0) > .7 && toA(T, p.x) > toA(T, own.x) + 45 && hyp(p.x - own.x, p.y - own.y) > 100) T.swE = S.now + .01;   // (he's gone past your man)
  const auto = !push && S.phase === 'play' && !!T.swE && S.now >= T.swE; if (auto) T.swE = 0;
  if (!push && (!auto || S.now - (T.swAt || 0) < .35)) return p;
  const n = aimPick(T, p, iv, auto); if (n !== p) { T.swAt = S.now; T.swN = (T.swN || 0) + 1; } setCtl(T, n); return n;
}
function aimPick(T, p, iv, auto) {
  const b = S.ball, r = !b.owner && b.intended && b.intended.team !== T && S.now < b.intendedUntil ? b.intended : null, o = b.owner || r || b;
  // where he should be running to: the man on the ball, the man it's on its way to, or where a loose ball's rolling
  let bx = b.x + o.vx * .2, by = b.y + o.vy * .2; if (r) { bx = r.x + r.vx * .3; by = r.y + r.vy * .3; } else if (!b.owner && PRED.length) { const s = PRED[Math.min(4, PRED.length - 1)]; bx = s.x; by = s.y; }
  const still = !(iv.x || iv.y), at = q => { const dx = bx - q.x, dy = by - q.y, d = hyp(dx, dy) || 1; return { d, c: still ? 1 : (dx * iv.x + dy * iv.y) / d }; }, me = at(p), up = p.state !== 'fallen', ba = toA(T, bx);
  if (up && Math.min(me.d, hyp(b.x - p.x, b.y - p.y)) < (auto ? 120 : SW_NEAR)) return p;   // (right on the ball: you don't lose him in the middle of a challenge)
  let best = null, bs = 1e9, bd = 0;
  for (const q of T.players) {
    if (q.gk || q.state === 'fallen') continue;
    const a = at(q); if (a.c < (auto ? .25 : SW_CONE)) continue;
    // (somebody the wrong side of the ball isn't much use, and a centre back is only dragged out if he's close to it)
    const s = a.d * (1.8 - .8 * a.c) * (q === p ? (auto ? .7 : .88) : 1) - (q === p ? 18 : 0) + (toA(T, q.x) > ba + 30 ? 70 : 0) + (q.pos === 'CB' && a.d > 110 && !inDanger(T, bx, by) ? (auto ? 260 : 130) : 0);
    if (s < bs) { bs = s; best = q; bd = a.d; }
  }
  if (!best || best === p) return p;
  if (auto && still && !(me.d > 230 && bd < me.d * .55)) return p;
  // between the ball and your goal, dropping back or moving across: he stays yours unless the other one is much nearer the ball
  if (up && me.c < SW_CONE && me.d < SW_GUARD && toA(T, p.x) < ba - 20 && bd > me.d * .7) return p;
  return best;
}
// ---------- skills ----------
// No button for them. Running at a defender, a sharp change of direction does it with a move: a slight one is a stepover, a hard one to the side
// goes out and back in off the same foot, right round is a drag-back. Standing still, a tap of sprint is stepovers, and he goes when you push.
// The move itself is only for show (skillLayer, skillLeg); what it's worth is that the defender may go the wrong way for a moment (fool). How likely
// depends on how close he is, how good the two of them are, the level, and how many he's just seen. If he doesn't fall for it he steps in.
// near, far: how close he has to be   gap: the shortest time between two   settle: how long the new direction has to be held (between two keys)
// hold: how long he carries on the old way (selling it) before he goes   over: how long one stepover takes   use: how often the computer's best dribbler tries one
const SK = { near: 40, far: 112, gap: 2, settle: .045, hold: { step: .13, cut: .1, drag: 0 }, dur: { step: .3, cut: .34, drag: .4 }, over: .25,
  fool: { easy: .95, normal: .78, hard: .55, team: .68 }, wrong: { easy: .55, normal: .46, hard: .38, team: .42 }, use: { easy: .1, normal: .5, hard: .95, team: .5 } };
const skLv = T => S.demo || S.human === T.idx ? 'team' : S.diff, skDri = p => (p.st && p.st.dri) || 60;
// the defender it's for: the nearest one in the way he's running
function skillMan(p, an) {
  let r = null, m = SK.far; const c = Math.cos(an), n = Math.sin(an);
  for (const q of S.teams[1 - p.team.idx].players) { if (q.gk || q.state !== 'run' && q.state !== 'tackle') continue; const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy) || 1; if (d < m && (dx * c + dy * n) / d > .35) { m = d; r = q; } }
  return r;
}
// from, to: the way he was going and the way he's off to
function startSkill(p, q, k, from, to) {
  const s = Math.sign(angDiff(from, to)) || 1, d = skDri(p), n = k !== 'rush' ? 1 : d > 82 ? 3 : 2;
  S.ball.skl = { p, q, k, from, to, s, t: 0, n, foot: s > 0 ? 'L' : 'R', hold: isCtl(p) ? SK.hold[k] || 0 : 0, T: k === 'rush' ? n * SK.over : SK.dur[k], big: clamp((d - 55) / 30, .35, 1) };
  { const D = S.ball.drib; if (D && D.o === p && n && (k === 'step' || k === 'rush')) D.C = null; }   // (that foot's got something else to do)
  p.skT = S.now + SK.gap; S.stats.skills = (S.stats.skills || 0) + 1; if (k !== 'rush') fool(p, q, k, from, s);
}
// does he fall for it?
function fool(p, q, k, from, s, near) {
  const T = p.team, L = T.skL = (T.skL || []).filter(t => S.now - t < 9), lv = skLv(q.team), me = isCtl(q); L.push(S.now); if (!q || q.gk) return false;
  const d = hyp(q.x - p.x, q.y - p.y), at = d < SK.near && !near ? .45 : d < 90 ? 1 : .6, ok = Math.random() < SK.fool[lv] * at * (1 + (skDri(p) - 75) * .008) * (1 - ((q.st && q.st.tac || 65) - 65) * .004) * [1, 1, .65, .4, .25][Math.min(4, L.length)];
  if (!ok) { if (!me) q.stepUntil = Math.max(q.stepUntil || 0, S.now + .4); return false; }
  const D = SK.wrong[lv]; q.bt = { t: S.now + .05, end: S.now + .05 + D, an: k === 'drag' ? from : from - s * 1.45 }; if (q.state === 'tackle') q.tackleHit = true;
  if (!me) { q.tackleCD = Math.max(q.tackleCD, D); q.kickCD = Math.max(q.kickCD, D * .8); q.stepUntil = 0; }
  S.skW = { p, q, t: S.now, k, an: from }; return true;
}
// your side of it: what you've just done with the direction
function skillInput(T, p, iv, moving) {
  const b = S.ball, K = b.skl, a = moving ? Math.atan2(iv.y, iv.x) : null, v = hyp(p.dvx, p.dvy);
  if (K && K.p === p) {
    if (K.k === 'rush' && a != null && K.t > .16) { const g = K.q ? Math.atan2(K.q.y - p.y, K.q.x - p.x) : p.face; if (K.q) fool(p, K.q, 'step', g, Math.sign(angDiff(g, a)) || 1, true); b.skl = null; }
    else if (a == null || Math.abs(angDiff(K.to, a)) > .6) K.hold = 0;   // (you've changed your mind)
    p.inA = a; p.inL = S.now; p.pdA = null; return;
  }
  if (!atFeet(p) || p.charge || p.buffer || p.tap || p.wind || p.stagger > 0) { p.inA = a; p.inL = S.now; p.pdA = null; return; }
  if (a == null) {
    p.pdA = null; if (S.now - (p.inL || 0) > .12) p.inA = null;
    if (T.burstAt === S.now && S.now > (p.skT || 0) && hyp(p.vx, p.vy) < 60 && hyp(b.x - p.x, b.y - p.y) < 22) { const q = nearestOpp(p.x, p.y, T, true), qn = q && hyp(q.x - p.x, q.y - p.y) < 150 ? q : null, g = qn ? Math.atan2(qn.y - p.y, qn.x - p.x) : p.face; startSkill(p, qn, 'rush', g, g + .7); }
    return;
  }
  p.inL = S.now; if (p.inA == null || Math.abs(angDiff(p.inA, a)) < .5) { p.inA = a; p.pdA = null; return; }
  if (p.pdA == null) p.pd0 = S.now; if (p.pdA == null || Math.abs(angDiff(p.pdA, a)) > .35) { p.pdA = a; p.pdT = S.now; }
  const q = S.now > (p.skT || 0) && hyp(p.vx, p.vy) > 70 && S.now - p.pd0 < .15 ? skillMan(p, p.inA) : null;
  if (!q) { p.inA = a; p.pdA = null; return; }
  if (S.now - p.pdT < SK.settle) { p.dvx = Math.cos(p.inA) * v; p.dvy = Math.sin(p.inA) * v; return; }
  const c = Math.abs(angDiff(p.inA, a)); startSkill(p, q, c < 1.1 ? 'step' : c < 2 ? 'cut' : 'drag', p.inA, a); p.inA = a; p.pdA = null;
}
function skillTick(dt) {
  const b = S.ball, W = S.skW, K = b.skl;
  // past him: the crowd liked that
  if (W) { const p = W.p, q = W.q, d = hyp(q.x - p.x, q.y - p.y), by = (p.x - q.x) * Math.cos(W.an) + (p.y - q.y) * Math.sin(W.an); if (S.now - W.t > 1.5 || b.owner !== p) S.skW = null; else if (S.now - W.t > .2 && (W.k === 'drag' ? d > 80 : by > 10) && hyp(p.vx, p.vy) > 90) { S.skW = null; S.stats.beat = (S.stats.beat || 0) + 1; crowdEvent('clap', p.team.idx, 0, 1.6); crowdSay('ole', p.team.idx, W.k === 'drag' ? .8 : 1); } }
  if (!K) return; const p = K.p; if (b.owner !== p || p.state !== 'run' || p.wind || p.stagger > 0 || S.phase !== 'play') { b.skl = null; return; }
  K.t += dt; const v = hyp(p.dvx, p.dvy);
  if (K.k === 'rush') { p.dvx = p.dvy = 0; p.faceTo = K.q ? Math.atan2(K.q.y - p.y, K.q.x - p.x) : K.from; if (K.q && hyp(K.q.x - b.x, K.q.y - b.y) < 32) K.t = Math.max(K.t, K.T); }
  else if (K.t < K.hold) { const a = K.from - K.s * (K.k === 'cut' ? .28 : .12); p.dvx = Math.cos(a) * v; p.dvy = Math.sin(a) * v; }
  if (K.t < K.T) return;
  // stepovers done and nothing pushed: off past him by himself, on the side with more room
  if (K.k === 'rush' && K.q && isCtl(p)) {
    const g = Math.atan2(K.q.y - p.y, K.q.x - p.x), room = s => { const x = p.x + Math.cos(g + s * .75) * 120, y = p.y + Math.sin(g + s * .75) * 120; let m = 200; for (const q of S.teams[1 - p.team.idx].players) if (q !== K.q) m = Math.min(m, hyp(q.x - x, q.y - y)); return m - (y < 40 || y > PH - 40 || x < 30 || x > PW - 30 ? 400 : 0) + Math.cos(g + s * .75) * p.team.dir * 20; };
    const s = room(1) > room(-1) ? 1 : -1; fool(p, K.q, 'step', g, s, true); b.skl = { p, q: K.q, k: 'go', from: g, to: g + s * .75, s, t: 0, n: 0, foot: null, hold: 0, T: .4, big: K.big }; return;
  }
  b.skl = null;
}
// ---------- shielding ----------
// Standing still with the ball and an opponent close by: he steps round it to keep his body in between. Only so quickly, so it can be got round
const SHD = { r: 95, turn: 2.6, at: 13.5 };
function shield(p, dt) {
  const b = S.ball; if (p.charge || p.buffer || p.tap || p.wind || S.phase !== 'play' || hyp(p.vx, p.vy) > 80 || hyp(b.vx, b.vy) > 40 || hyp(b.x - p.x, b.y - p.y) > 24) { p.shA = null; return; }
  const q = nearestOpp(p.x, p.y, p.team, true); if (!q || hyp(q.x - p.x, q.y - p.y) > SHD.r) { p.shA = null; return; }
  if (p.shA == null) p.shA = Math.atan2(p.y - b.y, p.x - b.x);
  const g = angDiff(p.shA, Math.atan2(q.y - b.y, q.x - b.x)); if (Math.abs(g) > .25) p.shA += clamp(g, -SHD.turn * dt, SHD.turn * dt);
  const x = b.x + Math.cos(p.shA) * SHD.at - p.x, y = b.y + Math.sin(p.shA) * SHD.at - p.y; p.dvx = clamp(x * 9, -60, 60); p.dvy = clamp(y * 9, -60, 60); p.faceTo = Math.atan2(b.y - p.y, b.x - p.x); p.shT = S.now;
}
// ---------- locking on ----------
// Close to the man on the ball, your player squares up to him and helps you stay between him and your goal: about a third of
// his running is his own. He follows a moment late, and at a jog, so a good dribble or a burst still gets past. Pull away and he lets go
const LK = { in: 110, out: 150, off: 30, lag: .24, w: .34, idle: .55, spr: .2 };
function lockOn(T, p, iv, moving, max, spr, dt) {
  const b = S.ball, o = b.owner; if (S.phase !== 'play' || !o || o.team === T || o.gk || o.holding || p.state !== 'run' || p.bt) { p.lk = null; return false; }
  const dx = o.x - p.x, dy = o.y - p.y, d = hyp(dx, dy) || 1; if (d > (p.lk === o ? LK.out : LK.in) || toA(T, p.x) > toA(T, o.x) + 22) { p.lk = null; return false; }
  if (p.lk !== o) { p.lk = o; p.lvx = o.vx * .3; p.lvy = o.vy * .3; }
  const k = 1 - Math.exp(-dt / LK.lag); p.lvx += (o.vx - p.lvx) * k; p.lvy += (o.vy - p.lvy) * k;
  const gx = ownGoalX(T) - b.x, gy = CY - b.y, gl = hyp(gx, gy) || 1, to = moving ? (iv.x * dx + iv.y * dy) / d : 0, off = to > .5 ? 8 : LK.off;   // (pushing at him: he steps in)
  let wx = p.lvx + (b.x + gx / gl * off - p.x) * 5, wy = p.lvy + (b.y + gy / gl * off - p.y) * 5; const wl = hyp(wx, wy) || 1, cap = Math.max(RUN * 1.08 * p.spd, spr ? max * .95 : 0);
  if (moving && Math.max(to, (iv.x * wx + iv.y * wy) / wl) < -.3) { p.lk = null; return false; }
  if (wl > cap) { wx *= cap / wl; wy *= cap / wl; }
  const w = moving ? (spr ? LK.spr : LK.w) : LK.idle; p.dvx += (wx - p.dvx) * w; p.dvy += (wy - p.dvy) * w;
  if (hyp(p.dvx, p.dvy) < SPRINT * .85) p.faceTo = Math.atan2(b.y - p.y, b.x - p.x);
  T.lock = o; T.lockT = S.now; return true;
}
// ---------- defending the box ----------
// With the ball in or by the box nobody holds off. One goes to the man, one's behind him, and two stand in the way of a shot at either
// post. When it's struck, whoever's close enough gets a leg in the way or throws himself across it (S.stats.blocks)
const inDanger = (T, x, y) => toA(T, x) < BOX_D + 130 && Math.abs(y - CY) < BOX_W / 2 + 40;
const BLOCK = { easy: .35, normal: .5, hard: .65, team: .6 };
function setGuards(T, own, ctl) {
  T.guards = null; if (!inDanger(T, own.x, own.y)) return; const gx = ownGoalX(T), G = T.guards = [], dg = hyp(gx - own.x, CY - own.y);
  for (const s of [1, -1]) {
    const py = CY + s * (GW / 2 - 30), dx = gx - own.x, dy = py - own.y, l = hyp(dx, dy) || 1, k = clamp(dg * .4, 38, 105), x = own.x + dx / l * k, y = own.y + dy / l * k; let bq = null, bd = 250;
    for (const q of T.players) { if (q.gk || q === ctl || q === T.presser || q === T.cover || q.state !== 'run' || q.role === 'F' || G.some(g => g.p === q)) continue; const d = hyp(q.x - x, q.y - y); if (d < bd) { bd = d; bq = q; } }
    if (bq) G.push({ p: bq, x, y });
  }
}
function blockTick() {
  const K = S.lastKick, b = S.ball; if (!K || K === S.bkK) return; S.bkK = K; if (!K.kind || K.kind === 'pen' || S.pk || b.owner || !b.last || S.now - K.t > .1) return;
  const T = S.teams[1 - b.last.team.idx], v = hyp(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v; if (!inDanger(T, b.x, b.y) && toA(T, b.x) > 760) return;
  if (ux * T.dir > -.15) return; const pr = BLOCK[S.human === T.idx || S.demo ? 'team' : S.diff] ?? .5; let n = 0;
  const near = T.players.filter(q => !q.gk && q.state === 'run' && !isCtl(q)).map(q => { const al = (q.x - b.x) * ux + (q.y - b.y) * uy, pe = (q.x - b.x) * -uy + (q.y - b.y) * ux; return { q, al, pe }; }).filter(c => c.al > 12 && c.al < 430 && Math.abs(c.pe) < 95).sort((a, c) => a.al - c.al);
  for (const { q, al, pe } of near) {
    if (n > 1) break; const t = al / v, far = al > 170, go = Math.max(0, t - (far ? .13 : 0)), need = Math.abs(pe); if (need > 20 + go * 330 || Math.random() > pr * (toA(T, q.x) < BOX_D ? 1.15 : .8)) continue;
    n++; const x = q.x + uy * pe, y = q.y - ux * pe, a = need > 2 ? Math.atan2(y - q.y, x - q.x) : Math.atan2(-uy, -ux), big = need > 24; q.charge = null; q.buffer = null;
    const sp = clamp((need - 8) / Math.max(.07, go), 0, big ? 330 : 190); q.blk = q.blT = S.now; q.blS = Math.sign(angDiff(Math.atan2(-uy, -ux), a)) || 1; q.job = null;
    if (big) { setSt(q, 'slide', .5); q.face = a; q.vx = Math.cos(a) * sp; q.vy = Math.sin(a) * sp; spawnGrass(q.x, q.y); } else { setSt(q, 'tackle', .36); q.face = Math.atan2(-uy, -ux); q.vx = q.vx * .3 + Math.cos(a) * sp; q.vy = q.vy * .3 + Math.sin(a) * sp; }
    q.tackleHit = true; q.tackleCD = .8;
  }
}
const blocking = p => p.blk != null && S.now - p.blk < .5 && (p.state === 'tackle' || p.state === 'slide');
// it hits him and comes off: mostly back out or wide, with a good deal of the pace gone
function blockIt(p) {
  const b = S.ball, T = p.team, v = hyp(b.vx, b.vy), a = (T.dir > 0 ? 0 : Math.PI) + rnd(-1.45, 1.45), k = v * rnd(.2, .42); calm(b);
  b.vx = Math.cos(a) * k; b.vy = Math.sin(a) * k; b.vz = rnd(20, 170); b.last = p; b.lastTeam = T.idx; b.intended = null; b.no = null; p.kickCD = .35; p.blk = null; S.stats.blocks = (S.stats.blocks || 0) + 1; sfx('thud', 1); if (!S.demo) sfx('ooh', .6);
}
// ---------- your back line ----------
// your centre backs keep the middle shut: if one's been pulled out (or he's the one you've got), the other slides across, the full back
// on that side tucks in and a midfielder drops into the hole until he's back
function backLine(T) {
  T.hole = null; if (S.human !== T.idx || T.hasBall || T.att) return; const own = S.ball.owner; let w = 95;
  for (const p of T.players) { if (p.pos !== 'CB') continue; const h = lineSlot(T, p), out = hyp((toA(T, p.x) - h.a) * (toA(T, p.x) > h.a ? 1 : .4), (p.y - h.y) * .8) - (p === T.ctl || p === T.lastPresser ? 0 : 25); if (out > w) { w = out; T.hole = { p, a: h.a, y: h.y }; } }
  const H = T.hole; if (!H) return; let bd = 520; for (const p of T.players) { if (p.pos !== 'CM' || p === T.ctl || p === T.lastPresser || p.state !== 'run') continue; const d = hyp(toA(T, p.x) - H.a, p.y - H.y) - (T.holeCM === p ? 80 : 0); if (d < bd) { bd = d; H.cm = p; } } T.holeCM = H.cm;
}
const lineSlot = (T, p) => { const b = S.ball, ba = toA(T, b.x), at = clamp(ba - PW * .27, Math.max(PW * .055, Math.min(PW * .15, ba - 120)), PW * .42); return { a: (T.tac ? cuLine(T, at, ba) : at) + (p.base.x - T.span.lo) / T.span.len * PW * .3, y: CY + (p.base.y - .5) * PH * .58 + (b.y - CY) * .24 }; };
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
// Pass picks the kind of ball. Who it goes to is still where you aim (pickTarget); only out wide by their box does it look for somebody in the middle.
//   cross: you're out wide near their goal, aiming in, and there's a team-mate in the box (a short, clear one stays on the ground: a cut-back)
//   thru: he's running at their goal and would get to the space in front of him before anyone else
//   loft: somebody's standing in the way, and he's free where it lands
// Set pieces and throw-ins are left as they were.
function smartPass(p, ax, ay) {
  const T = p.team, b = S.ball, a = toA(T, p.x), inn = Math.sign(CY - p.y), plain = { k: 'pass', r: pickTarget(p, ax, ay, { gk: true, cone: .5, max: 1300 }) };
  if (S.phase !== 'play' || p.holding) return plain;
  if (a > PW - 720 && Math.abs(p.y - CY) > BOX_W / 2 - 140 && ay * inn > .3) {
    let best = null, bs = -1e9;
    for (const r of T.players) {
      if (r === p || r.gk || r.state === 'fallen' || toA(T, r.x) < PW - BOX_D - 60 || Math.abs(r.y - CY) > BOX_W / 2 - 60) continue;
      const dx = r.x - p.x, dy = r.y - p.y, d = hyp(dx, dy), c = (dx * ax + dy * ay) / (d || 1); if (d < 90 || d > 1000 || c < .5) continue;
      const s = c * 260 + Math.min(160, nearestOppDist(r.x, r.y, T)) - Math.abs(r.y - CY) * .2; if (s > bs) { bs = s; best = r; }
    }
    if (best) { const d = hyp(best.x - b.x, best.y - b.y); return { k: d < 340 && passPace(p, best.x, best.y, d).ok ? 'pass' : 'cross', r: best }; }
  }
  const r = plain.r; if (!r || r.gk) return plain;
  const d = hyp(r.x - b.x, r.y - b.y), sp = hyp(r.vx, r.vy);
  if (r.vx * T.dir > 70 && ax * T.dir > .2 && toA(T, r.x) > a - 60 && toA(T, r.x) > PW * .3 && d < 850) {
    const gx = oppGoalX(T) - r.x, gy = CY - r.y, gl = hyp(gx, gy) || 1, q = runSpot(p, r, r.vx / sp * .65 + gx / gl * .35, r.vy / sp * .65 + gy / gl * .35); if (q) return { k: 'thru', r, q };
  }
  if (d > 260 && d < 1000 && laneBlocked(T, b.x, b.y, r.x, r.y, 24) && !passPace(p, r.x, r.y, d).ok && nearestOppDist(r.x, r.y, T) > 150) return { k: 'loft', r };
  return plain;
}
// the furthest spot ahead of a runner that he and the ball reach together, before anyone on the other side could get to it (or to the ball on its
// way there). Nothing if there isn't one
const RUN_EDGE = .06;
function runSpot(p, r, rx, ry) {
  const T = p.team, b = S.ball, rl = hyp(rx, ry) || 1;
  for (const lead of [420, 340, 270, 210, 160, 115]) {
    const x = r.x + rx / rl * lead, y = r.y + ry / rl * lead; if (toA(T, x) > PW - 60 || y < 50 || y > PH - 50) continue;
    const d = hyp(x - b.x, y - b.y), run = lead / (SPRINT * r.spd * .88); let best = null;
    for (const va of [180, 230, 280, 330, 380]) { const v = rollKick(d, va), t = rollTime(v, va), e = Math.abs(t - run); if (!best || e < best.e) best = { x, y, t, v, va, e }; }
    if (best.e > .22) continue;
    const t = Math.max(best.t, run), ux = (x - b.x) / d, uy = (y - b.y) / d, k0 = ROLL_C + ROLL_Q * best.v * best.v; let ok = true;
    for (const o of S.players) {
      if (o.team === T || o.state === 'fallen') continue; const os = SPRINT * o.spd;
      if ((hyp(o.x + o.vx * .12 - x, o.y + o.vy * .12 - y) - 14) / os < t + RUN_EDGE) { ok = false; break; }
      const s = (o.x - b.x) * ux + (o.y - b.y) * uy; if (s < 0 || s > d) continue;
      const vs = Math.sqrt(Math.max(1, (k0 * Math.exp(-2 * ROLL_Q * s) - ROLL_C) / ROLL_Q)), per = Math.abs((o.x - b.x) * uy - (o.y - b.y) * ux);
      if (Math.max(0, per - PR - BR - 6) / os + .12 < rollTime(best.v, vs)) { ok = false; break; }
    }
    if (ok) return best;
  }
  return null;
}
// the space in front of a runner, and how hard to hit it so they get there together
function throughSpot(r, rx, ry) {
  const b = S.ball, rl = hyp(rx, ry) || 1; let tx = r.x, ty = r.y, t = 1, v = 300;
  for (let i = 0; i < 3; i++) {
    const lead = clamp(SPRINT * r.spd * .85 * t, 120, 560);
    tx = clamp(r.x + rx / rl * lead, 40, PW - 40); ty = clamp(r.y + ry / rl * lead, 40, PH - 40);
    v = rollKick(hyp(tx - b.x, ty - b.y), 180); t = rollTime(v, 180);
  }
  return { x: tx, y: ty, t, v };
}
function playThrough(p, r, q) {
  const b = S.ball, d = hyp(q.x - b.x, q.y - b.y) || 1;
  kick(p, (q.x - b.x) / d * q.v, (q.y - b.y) / d * q.v, 0, r); b.through = true;
  receiverAuto(r, q.x, q.y, q.t); r.autoUntil = S.now + q.t + .8;
  if (S.human === p.team.idx) setCtl(p.team, r); S.stats.passes++; sfx('pass'); giveGo(p, r);
}
function humanPass(p, ax, ay) {
  const iv = inputVec(); p.team.passKeys = { x: iv.x, y: iv.y };
  const thr = p.holding && !p.gk, G = thr ? { k: 'pass', r: pickTarget(p, ax, ay, { gk: true, cone: .5, max: 650 }) } : smartPass(p, ax, ay), r = G.r;
  S.lastPass = G.k;
  if (G.k === 'thru') { playThrough(p, r, G.q); return; }
  if (G.k === 'cross' || G.k === 'loft') { loftTo(p, r.x, r.y, r); setCtl(p.team, r); return; }
  if (r) { if (thr) throwTo(p, r); else passTo(p, r); if (!r.gk) setCtl(p.team, r); }
  else { const v = rollKick(300, 200); kick(p, ax * v, ay * v, 0, null); sfx('pass'); }
}
function humanThrough(p, ax, ay) {
  const iv = inputVec(); p.team.passKeys = { x: iv.x, y: iv.y };
  const T = p.team, r = pickTarget(p, ax, ay, { cone: .35, fwd: true, max: 1300 });
  if (!r || p.holding && !p.gk) { humanPass(p, ax, ay); return; }
  // into the space in front of the runner, towards goal, timed so they arrive together with the ball
  const gx = oppGoalX(T), gl = hyp(gx - r.x, CY - r.y) || 1;
  playThrough(p, r, throughSpot(r, ax * .5 + (gx - r.x) / gl * .5, ay * .5 + (CY - r.y) / gl * .5));
}
// your aim. The direction you're aiming (it turns smoothly towards the keys you hold while you shoot, so you can aim between
// the eight key directions) is measured against the way you're attacking: straight on is the middle of the goal, 45 degrees off
// is the corner, further round is wide (sideways is about four metres wide). No help for anyone, except that a good finisher
// whose aim is only just off gets pulled back a little (up to a fifth, nothing for an average one), and a wild aim is never saved.
function humanAimY(p, dir) {
  const T = p.team, b = S.ball, ph = angDiff(T.dir === 1 ? 0 : Math.PI, dir), a = Math.abs(ph), c = GW / 2 - 18, q = Math.PI / 4;
  const f = a <= q ? a / q * c : c + (a - q) / q * 134;
  const gy = CY + T.dir * Math.sign(ph) * f, lim = GW / 2 - 8, st = p.st || {}, d = hyp(oppGoalX(T) - b.x, CY - b.y);
  const sk = d < 520 ? st.fin || 60 : lerp(st.fin || 60, st.lng || 60, clamp((d - 520) / 380, 0, 1));
  const out = Math.abs(gy - CY) - lim, help = out > 0 && out < 36 ? clamp((sk - 60) / 35, 0, 1) * .2 * (1 - out / 36) : 0;
  return lerp(gy, clamp(gy, CY - lim, CY + lim), help);
}
const aimDir = p => p.aimA != null && S.now - (p.aimAt || -9) < 1.5 ? p.aimA : null;
function humanShoot(p, iv, ax, ay, pow) {
  const T = p.team, b = S.ball, gx = oppGoalX(T), tx = gx - b.x, ty = CY - b.y, tl = hyp(tx, ty) || 1;
  // pushing away from goal while shooting: a big clearance
  if (iv.x * T.dir < -.3 && (ax * tx + ay * ty) / tl < -.2) { const sp = 520 + 400 * pow; kick(p, ax * sp, ay * sp, 140 + 150 * pow, null); sfx('shot'); return; }
  // you aim it: the direction you hold (or, holding nothing, the way you're facing) measured against the line to the middle of
  // the goal. Straight at it is the middle, 45 degrees off is the corner, more than that is wide. Only a nudge of help back in.
  const gy = humanAimY(p, aimDir(p) ?? (iv.x || iv.y ? Math.atan2(iv.y, iv.x) : p.face));
  takeShot(p, Math.sign(gy - CY) || 1, pow, .06, { aimed: !!(iv.x || iv.y), gy });
}
function humanChip(p, ax, ay, pow) {
  const T = p.team, b = S.ball, iv = inputVec(), thr = p.holding && !p.gk; T.passKeys = { x: iv.x, y: iv.y };
  // from out wide in the final third it's a cross into the box
  if (!thr && toA(T, p.x) > PW - 720 && Math.abs(p.y - CY) > BOX_W / 2 - 140) {
    const r = pickTarget(p, ax, ay, { cone: -.3, max: 900, strict: true }), c = r && toA(T, r.x) > PW - BOX_D - 60 ? { x: r.x, y: r.y, r } : crossTarget(p);
    loftTo(p, c.x, c.y, c.r); if (c.r) setCtl(T, c.r); return;
  }
  const r = pickTarget(p, ax, ay, { cone: .65, max: thr ? 750 : 1500, strict: true });
  if (r) { loftTo(p, r.x, r.y, r); setCtl(T, r); return; }
  const d = thr ? 620 : 260 + 900 * pow; loftTo(p, b.x + ax * d, b.y + ay * d, null);
}
function doAction(p, bf) {
  const ax = Math.cos(bf.dir), ay = Math.sin(bf.dir);
  if (bf.a === 'pass') humanPass(p, ax, ay);
  else if (bf.a === 'thru') humanThrough(p, ax, ay);
  else if (bf.a === 'chip') humanChip(p, ax, ay, bf.pow ?? .6);
  else if (!(bf.tap && chipShot(p))) humanShoot(p, inputVec(), ax, ay, bf.pow ?? .75);
}

// ---------- bodies moving ----------
function timers(p, dt) {
  reTick(p, dt); p.kickCD -= dt; p.tackleCD -= dt; if (p.stagger > 0) p.stagger -= dt;
  if (p.state === 'dive' && p.dv) { const D = p.dv, t = S.now - D.at; if (!D.land && t > .12 && diveHips(p) <= 7) { D.land = S.now; D.vi = Math.max(0, KD.g * t - D.vz); D.vl = hyp(p.vx, p.vy); diveThud(p, D); } if ((D.land && S.now - D.land > .24) || t > 1.6) p.stT = 0; }
  if (p.state === 'gk') gmClock(p, dt);
  if (p.state !== 'run') { p.stT -= dt; if (p.stT <= 0) endState(p); }
  if (p.sprinting && hyp(p.vx, p.vy) > RUN * .9) p.stamina = Math.max(0, p.stamina - .2 * (p.tire ?? 1) * (isCtl(p) ? p.spK ?? 1 : 1) * dt); else p.stamina = Math.min(1, p.stamina + .09 * dt);
  if (p.jz > 0 || p.jvz > 0) { p.jvz -= GRAV * dt; p.jz += p.jvz * dt; if (p.jz <= 0) { p.jz = 0; p.jvz = 0; } }
}
function endState(p) {
  const was = p.state; if (was === 'gk') { gmEnd(p); return; }
  if (was === 'dive' && p.dv) { p.gKind = was; p.dv.up = p.holding ? 'ball' : S.ball.inNet || S.phase === 'goal' ? 'slow' : 'quick'; setSt(p, 'getup', DUP[p.dv.up].d); }   // (beaten, there's no hurry; with the ball still about he's straight up)
  else if (was === 'slide' || was === 'dive') { p.gKind = was; setSt(p, 'getup', was === 'dive' ? .6 : .32); }
  else if (was === 'fallen') { p.gKind = was; setSt(p, 'getup', .4); }
  else { p.state = 'run'; p.stT = 0; fallDone(p); if (was === 'getup' && p.gk) { p.dv = null; p.ik = null; } }
}
function physicsPlayers(dt) {
  const P = S.players;
  for (const p of P) {
    let dvx = p.dvx, dvy = p.dvy, acc = S.ball.owner === p ? ACC * .8 * (isCtl(p) ? 1 - .3 * (p.burst || 0) : 1) : ACC; acc *= p.qk ?? 1;   // (bursting with the ball, your turns are wider)
    if (p.state === 'slide') { const f = Math.exp(-2.4 * dt); p.vx *= f; p.vy *= f; acc = 0; }
    else if (p.state === 'dive') { const f = p.dv && p.dv.land ? Math.max(0, 1 - KD.skid * dt / (hyp(p.vx, p.vy) || 1)) : Math.exp(-(p.dv ? .2 : 1.6) * dt); p.vx *= f; p.vy *= f; acc = 0; }
    else if (p.state === 'gk') { const f = Math.exp(-gmDrag(p) * dt); p.vx *= f; p.vy *= f; acc = 0; }
    else if (p.state === 'fallen' || p.state === 'getup') { dvx = dvy = 0; acc = 700; }
    else if (p.state === 'hurt') { dvx = dvy = 0; acc = p.fl && p.fl.t < .4 ? 160 : 480; }   // (still travelling as he goes down, then the grass stops him)
    else if (p.state === 'tackle') acc = 500;
    if (S.ball.owner === p && isCtl(p) && acc > 0 && hyp(p.vx, p.vy) > 60) { const v = hyp(dvx, dvy); if (v < 30 || (dvx * p.vx + dvy * p.vy) / (v * hyp(p.vx, p.vy)) < -.6) acc = Math.max(acc, ACC * 1.1); }   // (you've let go, or want to go right back: he digs in)
    { const w = dribStep(p); if (w) { dvx = w[0]; dvy = w[1]; if (S.ball.drib.need) acc = ACC * 1.3; } }
    if (p.bt) { const B = p.bt; if (S.now > B.end + .35 || p.state !== 'run') p.bt = null; else if (S.now > B.end) { if (!isCtl(p)) { const v = hyp(dvx, dvy), m = RUN * .95 * p.spd; if (v > m) { dvx *= m / v; dvy *= m / v; } } } else if (S.now > B.t) { if (isCtl(p)) acc *= .55; else { const v = RUN * .62 * p.spd; dvx = Math.cos(B.an) * v; dvy = Math.sin(B.an) * v; } } }   // (sold a dummy: he goes the wrong way. Yours is only slower to turn. Then a moment before he's going again)
    if (p.stagger > 0) { dvx *= .45; dvy *= .45; }
    if (acc > 0) { let ax = dvx - p.vx, ay = dvy - p.vy; const al = hyp(ax, ay), m = acc * dt; if (al > m) { ax *= m / al; ay *= m / al; } p.vx += ax; p.vy += ay; }
    p.x = clamp(p.x + p.vx * dt, -55, PW + 55); p.y = clamp(p.y + p.vy * dt, -45, PH + 45);
    for (const gx of [0, PW]) {
      const inside = gx === 0 ? p.x < -2 : p.x > PW + 2;
      if (inside && Math.abs(p.y - CY) < GW / 2 + PR) { if (Math.abs(p.y - CY) > GW / 2 - 2) p.y = CY + Math.sign(p.y - CY) * (GW / 2 + PR); else p.x = gx === 0 ? -2 : PW + 2; }
    }
    if (p.state === 'run' || p.state === 'tackle') {
      const sp = hyp(p.vx, p.vy);
      let tf = p.faceTo != null ? p.faceTo : sp > 25 ? Math.atan2(p.vy, p.vx) : Math.atan2(S.ball.y - p.y, S.ball.x - p.x);
      // a keeper never turns his back on the pitch: going back towards his goal he backpedals, facing out
      if (p.gk && gkNear(p)) { const fw = gkOut(p); tf = fw + clamp(angDiff(fw, tf), -1.3, 1.3); }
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
        // (nobody shoves a man who's down: they go round him)
        if (a.state === 'hurt' || c.state === 'hurt') { if (a.state !== 'hurt') { a.x -= nx * push * 2; a.y -= ny * push * 2; } else if (c.state !== 'hurt') { c.x += nx * push * 2; c.y += ny * push * 2; } continue; }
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
        if (Math.random() < (isCtl(p) ? .7 * stK(p, 'tac', .004) : (p.sk || p.team.sk).tackleWin) / (o.keepK ?? 1) + exposed(o) * .2) { if (Math.random() < .45) gainBall(p); else pokeAway(p, o); o.stagger = .35; o.kickCD = .35; S.stats.tackles++; sfx('tackle'); }
        else p.stagger = .3;
      } else if (!o) { const sp = Math.max(160, hyp(b.vx, b.vy) * .4); b.vx = Math.cos(p.face) * sp; b.vy = Math.sin(p.face) * sp; calm(b); b.last = p; b.lastTeam = p.team.idx; b.intended = null; p.kickCD = .15; }
    }
  } else if (p.state === 'slide') {
    const fx = p.x + Math.cos(p.face) * 16, fy = p.y + Math.sin(p.face) * 16, sp = hyp(p.vx, p.vy);
    if (!p.tackleHit && b.z < 16 && hyp(b.x - fx, b.y - fy) < (isA(p, 'Slide master') ? 23 : 20) && !(b.owner && (b.owner.holding || b.owner.team === p.team))) {
      p.tackleHit = true; if (b.owner) { b.owner.stagger = .4; b.owner.kickCD = .4; S.stats.tackles++; }
      const a = p.face + rnd(-.35, .35), v = rnd(260, 360);
      b.owner = null; b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = rnd(20, 90); calm(b); b.last = p; b.lastTeam = p.team.idx; b.intended = null; p.kickCD = .3; sfx('tackle');
    }
    if (sp > 120 && !blocking(p)) for (const q of S.players) { if (q.team === p.team || q.state === 'fallen' || q.state === 'hurt' || q.state === 'getup' || q.holding) continue; if (hyp(q.x - fx, q.y - fy) < 20) slideHits(p, q); }
  }
}

// ---------- dribbling ----------
// There's one ball. While somebody's dribbling it rolls in a straight line, slowing on the grass, and only a touch of his foot changes that
// (dribTick, dribTouch). Running, a foot meets it as it comes through in the stride; when he turns, the better foot goes to it at once and cuts
// it the new way. A ball that's in front of him can't be hit backwards, so to stop or turn right round he kills it first, then takes it with him.
// The legs are drawn in V.rig (b.vis), a copy of his skeleton: the foot goes out to the ball for the touch, then straight back to his stride.
const FOOT_PH = { R: .9, L: .4 };   // when in the stride each foot comes through to meet the ball
const footD = (p, K) => { const d = (((p.ph / TAU - FOOT_PH[K]) % 1) + 1) % 1; return d > .5 ? d - 1 : d; };
// at: how far in front of him a foot meets it   swing: how long before a touch the foot sets off for it   cut: the same when he turns   out: and back
// gap: the shortest time between two touches   reach: the furthest he can touch it from   leg: how far a foot goes from his hip (fw), out to its own side, and across him
const DB = { at: 18, swing: .1, cut: .06, out: .12, gap: .08, reach: 25, leg: 17, side: 9, across: 7 };
const dribAcc = o => ACC * .8 * (isCtl(o) ? 1 - .3 * (o.burst || 0) : 1);
// where he'll be, and how fast he'll be going, in T seconds, the way he's trying to run now
function visAhead(o, T) {
  const ex = o.dvx - o.vx, ey = o.dvy - o.vy, e = hyp(ex, ey), ac = dribAcc(o), t1 = Math.min(T, e / ac), k = e > 1 ? t1 * ac / e : 1, vx = o.vx + ex * k, vy = o.vy + ey * k;
  return { x: o.x + (o.vx + vx) / 2 * t1 + vx * (T - t1), y: o.y + (o.vy + vy) / 2 * t1 + vy * (T - t1), vx, vy };
}
// the next time a foot comes through, at least about `want` seconds from now
function visNext(o, want) {
  const c = cadence(Math.max(hyp(o.vx, o.vy), hyp(o.dvx, o.dvy))); let N = null;
  for (const K of ['R', 'L']) { let t = ((-footD(o, K) % 1) + 1) % 1 / c; while (t < want * .75) t += .5 / c * 2; if (!N || t < N.t) N = { K, t }; }
  return N;
}
const dribStill = o => hyp(o.dvx, o.dvy) < 30 || S.now - (o.shT ?? -9) < .05;
// where the ball should be when he gets to it in T seconds: just in front of the foot that will meet it (standing still: by his feet)
function dribSpot(o, D, T, K) {
  const q = visAhead(o, T), v = hyp(q.vx, q.vy), hx = v > 30 ? q.vx / v : Math.cos(o.face), hy = v > 30 ? q.vy / v : Math.sin(o.face), s = K === 'R' ? 2.5 : -2.5;
  const at = dribStill(o) ? 13 : DB.at + Math.min(3, D.amp * .12);
  return { x: clamp(q.x + hx * at - hy * s, 4, PW - 4), y: clamp(q.y + hy * at + hx * s, 4, PH - 4) };
}
// the touch that would send it there: its new speed, and how it slows
function dribAim(o, D) {
  const b = S.ball, sp = Math.max(hyp(o.vx, o.vy), hyp(o.dvx, o.dvy)), A = clamp(D.amp, 2, 14), kick = isCtl(o) && (o.charge || o.buffer || o.tap), turn = hyp(o.dvx - o.vx, o.dvy - o.vy) > 70;
  const N = visNext(o, (kick || turn || A < 9 ? .5 : A < 12.5 ? 1 : 1.5) / cadence(sp)), G = dribSpot(o, D, N.t, N.K); let mx = (G.x - b.x) / N.t, my = (G.y - b.y) / N.t; const m = hyp(mx, my) || 1, c = Math.min(1, 430 / m); mx *= c; my *= c;
  const a = m * c < 20 ? 0 : Math.min(8 * A / (N.t * N.t), 230, 1.6 * m * c / N.t), ux = mx / (m * c), uy = my / (m * c);
  return { vx: mx + ux * a * N.t / 2, vy: my + uy * a * N.t / 2, ax: -ux * a, ay: -uy * a, N };
}
// where a foot's ankle goes to send a ball at (x, y) the way of (jx, jy), as far as his leg goes: behind it to knock it on, beside it to cut it, its side
// against it to drag it back. kill: the inside of the foot against its side. gap: how far short of the ball that leaves the foot
function dribFoot(o, x, y, jx, jy, K, kill) {
  const fx = Math.cos(o.yaw), fy = Math.sin(o.yaw), s = K === 'R' ? 1 : -1, j = hyp(jx, jy) || 1, a = (jx * fx + jy * fy) / j, c = (jy * fx - jx * fy) / j;
  let bk, sd; if (kill) { bk = 4; sd = s * (BR + 2.1); } else if (a >= 0) { bk = lerp(BR + FIG.foot - .8, BR, Math.abs(c)); sd = -c * (BR + 2.1); } else { bk = lerp(BR, .5, -a); sd = -(Math.abs(c) > .2 ? c : -s * .3) * (BR + 2.1); }
  const rx = x - o.x, ry = y - o.y, f0 = rx * fx + ry * fy - bk, n0 = ry * fx - rx * fy + sd - s * FIG.hipW; let f = clamp(f0, -9, DB.leg), n = s * clamp(n0 * s, -DB.across, DB.side); const h = hyp(f, n); if (h > DB.leg) { f *= DB.leg / h; n *= DB.leg / h; }
  n += s * FIG.hipW; return { x: o.x + fx * f - fy * n, y: o.y + fy * f + fx * n, gap: hyp(f - f0, n - s * FIG.hipW - n0) };
}
// a ball in front of him that has to stop or come back: 2, it's rolling and he has to kill it first; 1, it's (nearly) still and he can drag it back
function dribBack(o, A) {
  const b = S.ball, rx = b.x - o.x, ry = b.y - o.y, r = hyp(rx, ry) || 1, jx = A.vx - b.vx, jy = A.vy - b.vy, j = hyp(jx, jy); if (r < 7 || j < 60 || (jx * rx + jy * ry) / (j * r) > -.55) return 0;
  return dribStill(o) || (b.vx * rx + b.vy * ry) / r > 45 ? 2 : 1;
}
// what the ball makes him do with his feet, before the way he wants to go: catch up one he's knocked too far to turn yet; finish his step to one he's
// killing; and get right up to one he's about to drag back
function dribStep(p) {
  const D = S.ball.drib, b = S.ball; if (!D || D.o !== p || b.owner !== p || p.state !== 'run') return null; const x = b.x - p.x, y = b.y - p.y, d = hyp(x, y) || 1, sp = hyp(p.vx, p.vy); let v;
  if (D.need) v = Math.max(110, hyp(b.vx, b.vy) + (dribStill(p) ? 80 : 45)); else if ((D.hold || D.C && !D.C.done && D.C.kill) && d > 13) v = Math.max(sp, 60, hyp(b.vx, b.vy) * .95); else if (D.take && d > 11) v = Math.min(165, Math.sqrt(1300 * (d - 10))); else return null;
  return [x / d * v, y / d * v];
}
function dribTouch(o, D, C) {
  const b = S.ball, A = dribAim(o, D), back = dribBack(o, A) === 2; D.take = false;
  if (back) {
    // he kills it: it dies by where he'll be when he's turned (or stopped)
    const still = dribStill(o), T = still ? .19 : .17, q = visAhead(o, still ? .36 : T), rx = b.x - o.x, ry = b.y - o.y, r = hyp(rx, ry) || 1, ux = rx / r, uy = ry / r, s = C.K === 'R' ? 4 : -4, at = still ? 12 : 5;
    let gx = q.x + ux * at - uy * s - b.x, gy = q.y + uy * at + ux * s - b.y; const bk = gx * ux + gy * uy; if (bk < 0) { gx -= ux * bk; gy -= uy * bk; } const g = hyp(gx, gy), k = Math.min(1, 70 * T / (g || 1));
    b.vx = 2 * gx * k / T; b.vy = 2 * gy * k / T; D.ax = -b.vx / T; D.ay = -b.vy / T; D.N = { K: C.K, t: T }; D.take = !still;
  } else { b.vx = A.vx; b.vy = A.vy; D.ax = A.ax; D.ay = A.ay; D.N = A.N; }
  D.since = 0; D.hit = back ? 'kill' : 'touch';
}
function dribTick(o, dt) {
  const b = S.ball, sp = hyp(o.vx, o.vy), me = isCtl(o); let D = b.drib;
  if (!D || D.o !== o) D = b.drib = { o, amp: 0, ax: 0, ay: 0, N: null, C: null, since: 9, first: true, need: false, hit: null };
  const spr = clamp(me ? (sp / (.92 * o.spd) - RUN) / (SPRINT - RUN) : (sp - RUN) / (SPRINT - RUN), 0, 1), go = Math.min(1, sp / (RUN * .8));
  // how far he knocks it on: bigger the faster he goes, and biggest in your own burst (where a defender can nick it). About to kick: it stays at his feet
  const amp = go * (me ? 4.5 + 20 * spr : 4 + 4.5 * spr) * (me && (o.charge || o.buffer || o.tap || o.wind) ? .3 : 1); D.amp += (amp - D.amp) * Math.min(1, (amp < D.amp ? 9 : 5) * dt);
  b.z = Math.max(0, b.z - 220 * dt); b.vz = 0; calm(b); D.since += dt; D.hit = null; D.need = false;
  // swinging at it, or in a challenge: it runs along with him, just in front
  if (o.state !== 'run' || o.wind) {
    const hx = sp > 25 ? o.vx / sp : Math.cos(o.face), hy = sp > 25 ? o.vy / sp : Math.sin(o.face), w = 12, at = 17;
    b.vx += clamp(w * w * (o.x + hx * at - b.x) + 2 * w * (o.vx - b.vx), -2600, 2600) * dt; b.vy += clamp(w * w * (o.y + hy * at - b.y) + 2 * w * (o.vy - b.vy), -2600, 2600) * dt; b.x += b.vx * dt; b.y += b.vy * dt; D.C = null; D.N = null; D.ax = D.ay = 0; D.first = false; return;
  }
  // his first touch takes it with him, whichever way he's going
  if (D.first) { D.first = false; dribTouch(o, D, { K: visNext(o, .1).K }); }
  { const nx = b.vx + D.ax * dt, ny = b.vy + D.ay * dt; if (nx * b.vx + ny * b.vy <= 0) b.vx = b.vy = D.ax = D.ay = 0; else { b.vx = nx; b.vy = ny; } b.x += b.vx * dt; b.y += b.vy * dt; }
  if (!D.N) D.N = visNext(o, .1); D.N.t -= dt;
  let C = D.C; if (C && C.done) { C.out += dt; if (C.out > DB.out) C = D.C = null; }
  const still = dribStill(o), r = hyp(b.x - o.x, b.y - o.y); D.hold = (!C || C.done) && D.since <= DB.gap && dribBack(o, dribAim(o, D)) === 2;   // (he's only just touched it, and wants it back)
  const Z = b.skl && b.skl.p === o ? b.skl : null, over = Z && r < 24 && (Z.k === 'step' && Z.t < Math.max(Z.hold, .12) || Z.k === 'rush');   // (a foot's going round it: nobody touches it)
  if ((!C || C.done) && D.since > DB.gap && !over) {
    // is it no longer going where he is, or is it time for the next touch?
    const T = Math.max(.06, D.N.t), G = dribSpot(o, D, T, D.N.K), mv = hyp(b.vx, b.vy); let off;
    if (still) off = mv > 60 || (r < 8 || r > 21) && mv < 20; else { const px = b.x + b.vx * T + D.ax * T * T / 2, py = b.y + b.vy * T + D.ay * T * T / 2; off = hyp(px - G.x, py - G.y) > 8; if (Z && Z.k === 'cut' && !Z.out && r < DB.reach) { off = true; Z.out = true; } }
    if (off || !still && D.N.t < DB.swing) {
      const T1 = off ? DB.cut : Math.max(DB.cut, D.N.t), A = dribAim(o, D), bk = dribBack(o, A), kill = bk === 2, jx = A.vx - b.vx, jy = A.vy - b.vy; let K = D.N.K; D.take = bk === 1;
      // the foot that gets to it best, and rather one that's swinging through than one he's standing on
      if (off) { let best = 1e9; for (const k of ['R', 'L']) { const F = dribFoot(o, b.x + (b.vx - o.vx) * T1, b.y + (b.vy - o.vy) * T1, jx, jy, k, kill), d = footD(o, k), e = F.gap + (d > .08 && d < .45 && sp > 60 ? 3 : 0) + (Z && Z.foot ? (Z.k === 'cut') === (k === Z.foot) ? -4 : 0 : 0); if (e < best) { best = e; K = k; } } }
      if (!D.take || r < 17.5) C = D.C = { K, t: 0, T: T1, out: 0, done: false, kill, jx, jy, rel: null };
    }
  }
  if (C && !C.done) {
    C.t += dt; if (C.t >= C.T - 1e-6) {
      if (r < DB.reach) { const vx = b.vx, vy = b.vy; dribTouch(o, D, C); C.kill = D.hit === 'kill'; C.jx = b.vx - vx; C.jy = b.vy - vy; C.done = true; }
      else D.need = true;   // (it's too far off: he has to get to it first. See physicsPlayers)
    }
  }
}
// the drawn skeleton of whoever's got it: each foot out to the ball for its touch, then back
function skillLeg(K) {
  if (K.k !== 'step' && K.k !== 'rush' || K.big < .4) return null; const O = K.k === 'step' ? .19 : SK.over, i = Math.floor(K.t / O), u = K.t / O - i; if (i >= K.n) return null;
  return { K: i % 2 ? K.foot === 'R' ? 'L' : 'R' : K.foot, u, w: Math.min(1, u / .22, (1 - u) / .22) };
}
function visTick(dt) {
  const b = S.ball; if (!b) return;
  const o = b.owner; let V = b.vis;
  // the ball's gone while he was down over it: he comes back up smoothly
  if (V && V.o && V.o !== o && V.dip > .5) S.rise = { p: V.o, d: V.dip, rig: null };
  const U = S.rise; if (U) { U.d *= Math.exp(-14 * dt); if (U.d < .2 || U.p === o || U.p.state !== 'run' || U.p.holding || !S.players.includes(U.p)) S.rise = null; else { const q = poseOf(U.p, true); U.rig = rigOf(U.p, q.P, q.dF, q.dR); rigDip(U.rig, U.d, null, U.p.yaw); } }
  const D = b.drib; if (!o || o.holding || o.gk || b.carry || S.phase !== 'play' || !D || D.o !== o) { b.vis = null; return; }
  if (!V || V.o !== o) V = b.vis = { o, dx: 0, dy: 0, rig: null, dip: 0, C: null, gap: 0, F: { R: { u: 0, x: 0, y: 0 }, L: { u: 0, x: 0, y: 0 } } };
  const q = poseOf(o, true), R = V.rig = rigOf(o, q.P, q.dF, q.dR), C = D.C, s = htOf(o) / BODY_H, leg = FIG.thigh + FIG.shin - .3; V.C = C; V.gap = 0; let dip = 0;
  for (const K of ['R', 'L']) {
    const f = V.F[K], L = R.legs[K === 'R' ? 0 : 1];
    if (C && C.K === K && !C.done) {
      const T = Math.max(0, C.T - C.t), F = dribFoot(o, b.x + (b.vx - o.vx) * T, b.y + (b.vy - o.vy) * T, C.jx, C.jy, K, C.kill); f.x = F.x - o.x; f.y = F.y - o.y; f.u = Math.max(f.u, ease(Math.min(1, C.t / C.T))); V.gap = F.gap;
    } else if (C && C.K === K && C.out === 0) {
      const F = dribFoot(o, b.x - b.vx * dt, b.y - b.vy * dt, C.jx, C.jy, K, C.kill); f.x = F.x - o.x; f.y = F.y - o.y; f.u = 1; V.gap = F.gap; f.j = [C.jx, C.jy, hyp(C.jx, C.jy) || 1];
    } else if (f.u > 0) { if (f.j) { f.x += f.j[0] / f.j[2] * 26 * dt * f.u; f.y += f.j[1] / f.j[2] * 26 * dt * f.u; } f.u = Math.max(0, f.u - dt / (b.skl && b.skl.k === 'step' && b.skl.t < .13 ? .045 : DB.out)); if (!f.u) f.j = null; }   // (through the ball a touch, then back)
    if (!f.u) continue;
    f.A = [o.x + f.x / s, o.y + f.y / s, 3.3 / s]; const hd = Math.min(hyp(f.A[0] - L.hip[0], f.A[1] - L.hip[1]), 20); dip = Math.max(dip, clamp(L.hip[2] - f.A[2] - Math.sqrt(leg * leg - hd * hd), 0, 4) * ease(f.u));
  }
  // a stepover: the foot goes over the front of the ball from the inside out, without touching it
  const Z = b.skl && b.skl.p === o ? skillLeg(b.skl) : null; if (Z) {
    const f = V.F[Z.K], L = R.legs[Z.K === 'R' ? 0 : 1], k = Z.K === 'R' ? 1 : -1, u = Z.u, fx = Math.cos(o.yaw), fy = Math.sin(o.yaw), up = Math.sin(Math.PI * u), rx = b.x - o.x, ry = b.y - o.y;
    const F = Math.min(14.5, rx * fx + ry * fy - 4 + 6 * up), N = ry * fx - rx * fy + k * lerp(-6.5, 9.5, ease(u)); f.x = fx * F - fy * N; f.y = fy * F + fx * N; f.u = Math.max(Z.w, 1e-3); f.j = null;
    f.A = [o.x + f.x / s, o.y + f.y / s, (3.3 + 8.5 * up) / s];
  }
  // he sinks into it as far as he needs to for that foot to get there, the other leg bending under him
  V.dip += (dip - V.dip) * Math.min(1, 26 * dt); const on = ['R', 'L'].filter(K => V.F[K].u > 0); if (V.dip > .05) rigDip(R, V.dip, on.length ? R.legs[on[0] === 'R' ? 0 : 1] : null, o.yaw);
  for (const K of on) legTo(R.legs[K === 'R' ? 0 : 1], V.F[K].A, ease(V.F[K].u), o.yaw);
}
// lowers a drawn skeleton by d, its feet (all but leg `not`, which is on its way to the ball) staying where they are
function rigDip(R, d, not, yaw) {
  const seen = new Set(), dn = v => { if (v && !seen.has(v)) { seen.add(v); v[2] -= d; } };
  for (const v of [R.o, R.neck, R.hc, R.cw, R.chest]) dn(v); for (const A of R.arms) { dn(A.sh); dn(A.el); dn(A.hand); }
  for (const L of R.legs) { const a = L.ank.slice(), h = L.heel.slice(), t = L.toe.slice(), low = Math.min(h[2], t[2]) - d; dn(L.hip); dn(L.knee); dn(L.ank); dn(L.heel); dn(L.toe); if (L !== not && low < 2.1) { const up = 2.1 - low; legTo(L, [a[0], a[1], L.ank[2] + up], 1, yaw, true); } }
}
// puts a leg's ankle at A (as far as it reaches), by weight w: the knee bends forwards. Returns how far short it falls
function legTo(L, A, w, yaw, keep) {
  const H = L.hip, B = [lerp(L.ank[0], A[0], w), lerp(L.ank[1], A[1], w), lerp(L.ank[2], A[2], w)], a = FIG.thigh, c = FIG.shin; let v = [B[0] - H[0], B[1] - H[1], B[2] - H[2]], d = Math.hypot(v[0], v[1], v[2]) || 1;
  const r = clamp(d, 6, a + c - .15), n = [v[0] / d, v[1] / d, v[2] / d], ca = clamp((a * a + r * r - c * c) / (2 * a * r), -1, 1), sa = Math.sqrt(1 - ca * ca), f = [Math.cos(yaw), Math.sin(yaw), 0];
  // the knee keeps bending the way it was, more to the front the more he's reaching
  const kn = vA(H, n, vD([L.knee[0] - H[0], L.knee[1] - H[1], L.knee[2] - H[2]], n)), p0 = [L.knee[0] - kn[0] + f[0] * 4 * w, L.knee[1] - kn[1] + f[1] * 4 * w, L.knee[2] - kn[2]], pd = vD(p0, n), pl = vN([p0[0] - n[0] * pd, p0[1] - n[1] * pd, p0[2] - n[2] * pd]);
  const ft0 = vN([L.toe[0] - L.heel[0], L.toe[1] - L.heel[1], L.toe[2] - L.heel[2]]), ft = keep ? ft0 : vN([lerp(ft0[0], f[0], w), lerp(ft0[1], f[1], w), lerp(ft0[2], -.08, w)]);
  L.knee = vA(vA(H, n, a * ca), pl, a * sa); L.ank = vA(H, n, r); if (L.ank[2] < 2.6) L.ank[2] = 2.6; L.heel = vA(L.ank, ft, -1.2); L.toe = vA(L.ank, ft, FIG.foot);
  return Math.hypot(A[0] - L.ank[0], A[1] - L.ank[1], A[2] - L.ank[2]);
}
const seenBall = () => S.ball;
// how far through a stride he is since his last touch of the ball (0 to 1): the right foot meets it as it comes through
const TOUCH_PH = .9, strideU = p => ((p.ph / TAU - TOUCH_PH) % 1 + 1) % 1;
function ballTick(dt) {
  const b = S.ball; if (b.drib && b.drib.o !== b.owner) b.drib = null; if (b.skl && b.skl.p !== b.owner) b.skl = null;
  b.px = b.x; b.py = b.y; b.pz = b.z;
  if (b.carry) { carryTick(b, dt); return; }
  const o = b.owner;
  if (o) {
    if (o.holding) {
      const R = o.rig;
      if (R) { b.x = R.ball[0]; b.y = R.ball[1]; b.z = Math.max(0, R.ball[2] - BR); } else { b.x = o.x + Math.cos(o.face) * 8; b.y = o.y + Math.sin(o.face) * 8; b.z = 28; }
      b.vx = o.vx; b.vy = o.vy; b.vz = 0; calm(b); return;
    }
    dribTick(o, dt); b.roll += hyp(b.vx, b.vy) * dt * .16; return;
  }
  const imp = ballStep(b, dt); if (imp > 160) sfx('thud', Math.min(1, imp / 500));
  b.roll += hyp(b.vx, b.vy) * dt * .16;
  if (b.inNet) netConstrain(b);
  if (!b.owner && NETS.length) netBall(b, dt, true);
  // the posts and bar get the last word, so nothing (the netting included) leaves the ball inside one
  if (!b.owner) frameCollide();
}
// once it's in: it can't roll back out over the line onto the pitch (the netting does the rest)
function netConstrain(b) {
  const left = b.x < CX, line = left ? -BR : PW + BR;
  if (left ? b.x > line : b.x < line) { b.x = line; b.vx *= -.2; }
}
// ----- the nets: each goal's netting is one sheet of knots joined by strings (back, roof and sides sewn together), hung a
// little loose, laced to the posts and bar and tied here and there to the back frame and the ground. Knots have weight and
// move freely; a string only pulls, once it's taut. The ball and the knots it meets push each other, so a shot drags the net
// out until it's tight, the net takes the pace off it, and it drops down the netting. Once it's still it sleeps (no cost).
const NET_H = 6, NET_SUB = 10, NET_IT = 2, NET_G = 420, NET_AIR = 2.2, NET_BW = 1 / 80, NET_MU = .3, NET_OUT = 30, NET_R = BR + .7, NET_VMAX = 2600;
const NETS = [], _nuv = [0, 0, 0];
const netEdge = x => clamp(4 * Math.min(x, 1 - x), 0, 1);
function netMake(gx, d) {
  const bx = gx - d * GD, sx = Math.sign(bx - gx), y1 = CY - GW / 2, y2 = CY + GW / 2, bh = GH * .78, top = u => lerp(GH, bh, clamp(u, 0, 1));
  const rl = hyp(GD, GH - bh), rn = [sx * (GH - bh) / rl, 0, GD / rl], nw = Math.round(GW / NET_H), nd = Math.round(rl / NET_H), nh = Math.round((GH + bh) / 2 / NET_H);
  // the four sheets (they share the knots along their seams). uv: where a point is on a sheet, and how far outside it
  const P = [
    { k: 'back', nu: nw, nv: nh, lu: GW, lv: bh, n: [sx, 0, 0], slack: 1.07,
      at: (u, v, o) => { o[0] = bx; o[1] = lerp(y1, y2, u); o[2] = v * bh; },
      uv: (x, y, z, o) => { o[0] = (y - y1) / GW; o[1] = z / bh; o[2] = (x - bx) * sx; } },
    { k: 'roof', nu: nw, nv: nd, lu: GW, lv: rl, n: rn, slack: 1.025,
      at: (u, v, o) => { o[0] = gx + sx * GD * v; o[1] = lerp(y1, y2, u); o[2] = lerp(GH, bh, v); },
      uv: (x, y, z, o) => { const ax = x - gx, az = z - GH; o[0] = (y - y1) / GW; o[1] = (ax * sx * GD - az * (GH - bh)) / (rl * rl); o[2] = ax * rn[0] + az * rn[2]; } },
  ];
  for (const [yy, ny] of [[y1, -1], [y2, 1]])
    P.push({ k: 'side', nu: nd, nv: nh, lu: GD, lv: (GH + bh) / 2, n: [0, ny, 0], slack: 1.045,
      at: (u, v, o) => { o[0] = gx + sx * GD * u; o[1] = yy; o[2] = v * top(u); },
      uv: (x, y, z, o) => { const u = (x - gx) * sx / GD; o[0] = u; o[1] = z / top(u); o[2] = (y - yy) * ny; } });
  const key = new Map(), R = [], own = [], pin = [], E = new Map(), idx = [];
  P.forEach((p, k) => {
    const id = [], W = p.nu + 1;
    for (let j = 0; j <= p.nv; j++) for (let i = 0; i <= p.nu; i++) {
      p.at(i / p.nu, j / p.nv, _nuv); const h = _nuv.map(v => Math.round(v * 20)).join();
      let q = key.get(h); if (q === undefined) { q = own.length; key.set(h, q); R.push(..._nuv); own.push(k); pin.push(0); }
      id.push(q);
      // laced all along the posts and the bar; tied every third knot along the back frame and the ground, and at every corner
      const eu = i === 0 || i === p.nu, ev = j === 0 || j === p.nv;
      if (Math.abs(_nuv[0] - gx) < .01 || eu && ev || eu && j % 3 === 0 || ev && i % 3 === 0) pin[q] = 1;
    }
    for (let j = 0; j <= p.nv; j++) for (let i = 0; i <= p.nu; i++) for (const [c, w] of [[i < p.nu, 1], [j < p.nv, W]]) {
      if (!c) continue; const a = id[j * W + i], b = id[j * W + i + w], h = Math.min(a, b) + '_' + Math.max(a, b); if (E.has(h)) continue;
      const seam = w === 1 ? j === 0 || j === p.nv : i === 0 || i === p.nu;
      E.set(h, [a, b, hyp(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]) * (seam ? 1.015 : p.slack)]);
      if (!(w === 1 && j === 0 && p.k !== 'roof')) idx.push(a, b);            // (the ground row isn't drawn: it lies on the grass)
    }
  });
  const N = own.length, es = [...E.values()];
  const G = { i: NETS.length, gx, sx, P, N, rest: Float32Array.from(R), x: Float32Array.from(R), q: new Float32Array(N * 3), v: new Float32Array(N * 3), pin: Uint8Array.from(pin), own: Uint8Array.from(own),
    ea: Uint16Array.from(es, a => a[0]), eb: Uint16Array.from(es, a => a[1]), el: Float32Array.from(es, a => a[2]), pos: new Float32Array(N * 3), awake: false, done: false, hit: false, quiet: 0, idle: 0, dirty: true, shake: null };
  // let it hang: the other goal's is the same the other way round
  const O = NETS[0];
  if (O) for (let i = 0; i < N * 3; i++) G.rest[i] = i % 3 ? O.rest[i] : gx + sx * (O.rest[i] - O.gx) * O.sx;
  else { for (let i = 0; i < N; i++) if (!pin[i]) for (let c = 0; c < 3; c++) G.x[i * 3 + c] += P[own[i]].n[c] * (own[i] === 1 ? -1 : 1);
    for (let i = 0; i < 150; i++) netSim(G, DT, null); G.rest.set(G.x); }
  netReset(G); NETS.push(G);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(G.pos, 3)); geo.setIndex(idx);
  G.geo = geo; G.line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: PAL.paperCream, transparent: true, opacity: .55 }));
  G.line.frustumCulled = false; G.line.userData.dyn = true;
  return G;
}
function netReset(G) { G.x.set(G.rest); G.v.fill(0); G.awake = false; G.quiet = 0; netWrite(G); }
// knot positions into the line geometry (scene axes: x, height, y)
function netWrite(G) {
  const { x, pos } = G; for (let i = 0; i < x.length; i += 3) { pos[i] = x[i]; pos[i + 1] = x[i + 2]; pos[i + 2] = x[i + 1]; }
  G.dirty = true;
}
// one tick of a net, in small steps. B: a ball { c: centre, m: how it's moving, dv: what the net does to that, side: which side of each sheet }
function netSim(G, dt, B) {
  const { x, q, v, pin, ea, eb, el, own, N } = G, h = dt / NET_SUB, air = Math.exp(-(NET_AIR + 4 * G.idle) * h), M = N * 3, E = ea.length; let hit = 0;
  for (let ss = 0; ss < NET_SUB; ss++) {
    for (let i = 0; i < M; i += 3) { q[i] = x[i]; q[i + 1] = x[i + 1]; q[i + 2] = x[i + 2]; if (pin[i / 3]) continue; v[i + 2] -= NET_G * h; x[i] += v[i] * h; x[i + 1] += v[i + 1] * h; x[i + 2] += v[i + 2] * h; }
    let c, bx, by, bz, any = false;
    if (B) { c = B.c; for (let k = 0; k < 3; k++) c[k] += (B.m[k] + B.dv[k]) * h; if (c[2] < BR) c[2] = BR; bx = c[0]; by = c[1]; bz = c[2]; }
    for (let it = 0; it < NET_IT; it++) {
      for (let k = 0; k < E; k++) {
        const e = it & 1 ? E - 1 - k : k, a = ea[e] * 3, b = eb[e] * 3, wa = pin[ea[e]] ? 0 : 1, wb = pin[eb[e]] ? 0 : 1; if (!(wa + wb)) continue;
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l2 = dx * dx + dy * dy + dz * dz, L = el[e]; if (l2 <= L * L) continue;
        const l = Math.sqrt(l2), s = (l - L) / l / (wa + wb), sa = s * wa, sb = s * wb;
        x[a] += dx * sa; x[a + 1] += dy * sa; x[a + 2] += dz * sa; x[b] -= dx * sb; x[b + 1] -= dy * sb; x[b + 2] -= dz * sb;
      }
      if (B) for (let k = 0; k < N; k++) {
        const i = k * 3; let dx = x[i] - c[0], dy = x[i + 1] - c[1], dz = x[i + 2] - c[2]; if (dx > NET_R || dx < -NET_R || dy > NET_R || dy < -NET_R || dz > NET_R || dz < -NET_R) continue;
        const l2 = dx * dx + dy * dy + dz * dz; if (l2 >= NET_R * NET_R) continue;
        // a knot the ball has got past is put back on its own side of it
        const n = G.P[own[k]].n, sd = -B.side[own[k]], al = dx * n[0] + dy * n[1] + dz * n[2]; if (sd && al * sd < 0) { dx -= 2 * al * n[0]; dy -= 2 * al * n[1]; dz -= 2 * al * n[2]; }
        const l = Math.sqrt(l2) || 1e-3, wk = pin[k] ? 0 : 1, s = NET_R / l, w = 1 / (wk + NET_BW), px = c[0] + dx * s - x[i], py = c[1] + dy * s - x[i + 1], pz = c[2] + dz * s - x[i + 2];
        x[i] += px * wk * w; x[i + 1] += py * wk * w; x[i + 2] += pz * wk * w; c[0] -= px * NET_BW * w; c[1] -= py * NET_BW * w; c[2] -= pz * NET_BW * w; any = true;
        // the strings grip the ball a little
        if (wk && !it) { const g = NET_MU * h; x[i] += (B.m[0] + B.dv[0]) * g; x[i + 1] += (B.m[1] + B.dv[1]) * g; x[i + 2] += (B.m[2] + B.dv[2]) * g; }
      }
    }
    if (any) {
      if (c[2] < BR) c[2] = BR;
      let ex = (c[0] - bx) / h, ey = (c[1] - by) / h, ez = (c[2] - bz) / h, j = hyp(ex, ey, ez);
      if (j > 1e-4) {
        // the net soaks up nearly all of it: it can stop the ball dead, but only ever nudges it back out
        const D = B.dv, m = B.m; ex /= j; ey /= j; ez /= j; const u0 = (m[0] + D[0]) * ex + (m[1] + D[1]) * ey + (m[2] + D[2]) * ez; j = Math.min(j, Math.max(0, NET_OUT - u0));
        D[0] += ex * j; D[1] += ey * j; D[2] += ez * j; hit += j;
        const ux = m[0] + D[0], uy = m[1] + D[1], uz = m[2] + D[2], un = ux * ex + uy * ey + uz * ez, tx = ux - un * ex, ty = uy - un * ey, tz = uz - un * ez, tl = hyp(tx, ty, tz), g = tl > 1e-4 ? Math.min(1, NET_MU * j / tl) : 0;
        D[0] -= tx * g; D[1] -= ty * g; D[2] -= tz * g;
        const f = 1 - Math.exp(-3 * h); for (let k = 0; k < 3; k++) D[k] -= (m[k] + D[k]) * f;
      }
    }
    for (let i = 0; i < M; i += 3) {
      if (pin[i / 3]) continue; const lo = x[i + 2] < .3; if (lo) x[i + 2] = .3; const f = air * (lo ? .85 : 1);
      let a = (x[i] - q[i]) / h * f, b = (x[i + 1] - q[i + 1]) / h * f, d = (x[i + 2] - q[i + 2]) / h * air; const s = a * a + b * b + d * d; if (s > NET_VMAX * NET_VMAX) { const k = NET_VMAX / Math.sqrt(s); a *= k; b *= k; d *= k; }
      v[i] = a; v[i + 1] = b; v[i + 2] = d;
    }
  }
  return hit;
}
// a ball against the netting: o is the match ball or a dead ball. Which side of each sheet it's on is remembered while
// it's over the sheet, so a ball that's in stays in and one outside stays out.
function netBall(o, dt, live) {
  let nc = 0;
  for (const G of NETS) {
    if (Math.abs(o.x - G.gx) > GD + 60 || Math.abs(o.y - CY) > GW / 2 + 60 || o.z > GH + 60) { if (o.ns) for (let k = 0; k < 4; k++) o.ns[G.i * 4 + k] = 0; continue; }
    o.ns = o.ns || new Int8Array(8);
    const m = [o.vx, o.vy, o.vz], c = [o.x - m[0] * dt, o.y - m[1] * dt, Math.max(BR, o.z + BR - m[2] * dt)];
    for (let k = 0; k < 4; k++) {
      const p = G.P[k], key = G.i * 4 + k; p.uv(o.x, o.y, o.z + BR, _nuv);
      const u = _nuv[0], v = _nuv[1], mu = BR / p.lu, mv = BR / p.lv;
      if (live && o.inNet) o.ns[key] = -1;                     // a goal is in, whatever it does to the netting
      else if (u < -mu || u > 1 + mu || v < -mv || v > 1 + mv) o.ns[key] = 0;
      else if (!o.ns[key]) {      // (outside if it is now, or was a tick ago, unless it's just come over the goal line)
        const s = _nuv[2]; p.uv(c[0], c[1], c[2], _nuv); const front = p.k === 'side' ? _nuv[0] < 0 : p.k === 'roof' && _nuv[1] < 0;
        o.ns[key] = s >= 0 || _nuv[2] >= 0 && !front ? 1 : -1;
      }
    }
    // asleep: does it touch a knot on its way (and not just lie against it)?
    if (!G.awake) {
      const l = hyp(m[0], m[1], m[2]) * dt, n = Math.max(1, Math.ceil(l / 4)); if (l < .08) continue;
      let t = false; for (let a = 0; a <= n && !t; a++) { const X = c[0] + m[0] * dt * a / n, Y = c[1] + m[1] * dt * a / n, Z = c[2] + m[2] * dt * a / n; for (let i = 0; i < G.N * 3; i += 3) if (Math.abs(G.x[i] - X) < NET_R && Math.abs(G.x[i + 1] - Y) < NET_R && (G.x[i] - X) ** 2 + (G.x[i + 1] - Y) ** 2 + (G.x[i + 2] - Z) ** 2 < NET_R * NET_R) { t = true; break; } }
      if (!t) continue; G.awake = true; G.quiet = G.idle = 0;
    }
    const B = { c, m, dv: [0, 0, 0], side: o.ns.subarray(G.i * 4, G.i * 4 + 4) }, hit = netSim(G, dt, B); G.done = true; G.hit = hit > 25;
    if (hit > .01) {
      nc++; o.x = c[0]; o.y = c[1]; o.z = Math.max(0, c[2] - BR); o.vx = m[0] + B.dv[0]; o.vy = m[1] + B.dv[1]; o.vz = m[2] + B.dv[2]; o.spin = 0; o.kn = 0;
      if (live && !o.netHitT && hit > 60) { o.netHitT = .5; sfx('thud', Math.min(.6, hyp(m[0], m[1], m[2]) / 1500)); }
    }
    // never through it, whatever happens: a last stop some way beyond where the sheet hangs
    for (let k = 0; k < 4; k++) {
      const p = G.P[k], side = o.ns[G.i * 4 + k]; if (!side) continue; p.uv(o.x, o.y, o.z + BR, _nuv);
      const u = _nuv[0], v = _nuv[1]; if (!(live && o.inNet) && (u < -.1 || u > 1.1 || v < -.1 || v > 1.1)) continue;
      const mx = (side < 0 ? 12 : 8) + (side < 0 ? 26 : 14) * netEdge(clamp(u, 0, 1)) * (p.k === 'roof' ? netEdge(clamp(v, 0, 1)) : 1), over = (side < 0 ? _nuv[2] + BR : BR - _nuv[2]) - mx; if (over <= 0) continue;
      const dx = p.n[0] * side, dy = p.n[1] * side, dz = p.n[2] * side, vn = o.vx * dx + o.vy * dy + o.vz * dz; o.x += dx * over; o.y += dy * over; o.z = Math.max(0, o.z + dz * over); if (vn < 0) { o.vx -= vn * dx; o.vy -= vn * dy; o.vz -= vn * dz; }
    }
  }
  if (o.netHitT) o.netHitT = Math.max(0, o.netHitT - dt);
}
// nets nobody's ball moved this tick swing on by themselves until they're still
function netTick(dt) {
  for (const G of NETS) {
    if (G.shake) { G.shake.t += dt; if (G.shake.t > .4) G.shake = null; }
    if (!G.awake) continue;
    G.idle = G.done && G.hit ? 0 : Math.min(3, G.idle + dt); if (!G.done) netSim(G, dt, null); G.done = false;
    let s = 0; for (let i = 0; i < G.v.length; i++) { const a = Math.abs(G.v[i]); if (!(a <= s)) s = a; }
    if (!(s < 1e5)) { netReset(G); continue; }                 // (should it ever go wrong, it starts again as it hung)
    G.quiet = s < (G.idle < 3 ? 7 : 30) ? G.quiet + dt : 0; if (G.quiet > .35) { G.v.fill(0); G.awake = false; }
    netWrite(G);
  }
}
// the ball hits a post or the bar: the frame shudders and the netting next to it ripples
function netStrike(hp) {
  const G = NETS.find(g => g.gx === hp.gx); if (!G) return;
  const str = clamp(hp.vn / 900, .15, 1);
  G.shake = { t: 0, a: 1.4 * str, nx: hp.nx, ny: hp.ny };
  for (let k = 0; k < G.N; k++) { if (G.pin[k]) continue; const i = k * 3, r = hyp(G.x[i] - hp.x, G.x[i + 1] - hp.y, G.x[i + 2] - hp.z); if (r > 40) continue;
    const n = G.P[G.own[k]].n, a = 120 * str * (1 - r / 40) * (k & 1 ? 1 : -.4); for (let c = 0; c < 3; c++) G.v[i + c] += n[c] * a; }
  G.awake = true; G.quiet = G.idle = 0;
}function netRender() {
  for (const G of NETS) {
    if (G.dirty) { G.geo.attributes.position.needsUpdate = true; G.dirty = false; }
    if (G.grp) { const K = G.shake; if (K) { const o = K.a * Math.exp(-K.t * 12) * Math.sin(K.t * 2 * Math.PI * 24); G.grp.position.set(K.nx * o, 0, K.ny * o); } else G.grp.position.set(0, 0, 0); }
  }
}
function ballInteractions(dt) {
  const b = S.ball;
  for (const T of S.teams) { gmTick(T.players[0]); if (S.phase !== 'play') return; }
  if (b.owner) { contest(dt); return; }
  if (b.inNet) return;
  for (const T of S.teams) {
    const k = T.players[0];
    if (S.pk && S.pk.live && S.pk.fp && S.pk.keeper === k) { if (fpHit(S.pk)) return; continue; }
    if (k.kickCD <= 0 && (k.state === 'run' || k.state === 'dive' || k.state === 'getup' || k.state === 'gk') && shotAtKeeper(k)) { const h = keeperRigHit(k); if (h) { keeperSave(k, h); return; } }
  }
  let best = null, bd = 1e9;
  for (const p of S.players) {
    const bk = blocking(p); if (p.kickCD > 0 || (p.state !== 'run' && p.state !== 'tackle' && p.state !== 'dive' && !bk) || barred(p)) continue;
    if (p.gk && shotAtKeeper(p)) continue;
    const hands = p.gk && inOwnBox(p.team, p.x, p.y), dv = p.state === 'dive';
    // your side stretches for a ball that comes close: a long way (about 2 m) for a pass meant for them, about 1.2 m for any other
    const ext = p.gk || p.state !== 'run' || b.z >= 34 ? 0 : S.human === p.team.idx ? (b.intended === p ? 54 : 32) : b.intended === p ? p.team.sk.reach : 0;
    const reach = bk ? 27 : hands ? (dv ? 23 : 20) : Math.max(PR + BR + 2.5, ext);
    const cx = dv ? p.x : p.x + Math.cos(p.face) * 3, cy = dv ? p.y + p.diveDir * 10 : p.y + Math.sin(p.face) * 3, d = segDist(cx, cy, b.px, b.py, b.x, b.y);
    if (d > reach || b.z > (hands ? (dv ? 66 : 84) : 66) + p.jz) continue;
    if (d < bd) { bd = d; best = p; }
  }
  if (best && blocking(best) && hyp(b.vx, b.vy) > 260) { blockIt(best); return; }
  if (best) { if (bd > PR + BR + 5 && !best.gk) { best.rT = 0; best.rDir = Math.atan2(b.y - best.y, b.x - best.x); } touchBall(best); }
}
function segDist(x, y, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy; const t = L > 1e-6 ? clamp(((x - x1) * dx + (y - y1) * dy) / L, 0, 1) : 0; return hyp(x - x1 - dx * t, y - y1 - dy * t); }
function touchBall(p) {
  const b = S.ball, T = p.team, rs = hyp(b.vx - p.vx, b.vy - p.vy, b.vz);
  calm(b); if (b.no !== p) b.no = null;
  if (p.gk && inOwnBox(T, p.x, p.y)) { b.last = p; b.lastTeam = T.idx; keeperTouch(p, rs); return; }
  if (p.gk && S.phase === 'play' && b.z < 26) { gkClear(p); return; }
  if (b.z < 15) {
    // first touch: you always get a pass that was meant for you under control; the computer's control depends on its level
    // (running onto a pass doesn't make it harder to control: judge it mostly by how hard it was struck)
    const mine = b.intended === p, lim = isCtl(p) ? 620 + (mine ? 200 : 0) : (mine ? 600 : 430) * (p.sk || T.sk).touch, rq = mine ? Math.max(hyp(b.vx, b.vy), rs * .6) : rs;
    if (rq < lim) gainBall(p); else if (rq < lim + 300) heavyTouch(p); else deflect(p);
  }
  else aerial(p);
  b.last = p; b.lastTeam = T.idx;
}
function gainBall(p) {
  const b = S.ball, T = p.team;
  b.owner = p; b.intended = null; b.vz = 0; b.z = Math.min(b.z, 4); b.vx = lerp(b.vx, p.vx, .7); b.vy = lerp(b.vy, p.vy, .7);
  p.gotBallAt = S.now; p.autoUntil = 0; p.decideT = Math.min(p.decideT, T.sk.decide * .6) + .08; p.drib = null; p.dribSprint = false; p.stepUntil = 0; p.snap = !p.gk && Math.random() < T.sk.first; p.lookT = 0; p.tk = null; p.sdA = null; p.job = null;
  // a touch and a look before he does anything: longer at the back, quicker near their goal, on a break, or with a man on top of him
  { const u = toA(T, p.x) / PW, od = nearestOppDist(p.x, p.y, T); p.look = T.sk.look * rnd(.6, 1.4) * (u < .35 ? 1.25 : u > .7 ? .75 : 1) * (od < 60 ? .55 : od < 110 ? .8 : 1) * (S.now < (T.fast || 0) ? .7 : 1); if (od < 90 && Math.random() < T.sk.first * .3) p.look = .1; }
  if (p.gk) { p.holding = false; p.holdT = .3; }
  if (S.human === T.idx && !p.gk) { setCtl(T, p); T.passKeys = null; }
  if (p.buffer && S.now - p.buffer.t < .45 && isCtl(p)) { const bf = p.buffer; p.buffer = null; doAction(p, bf); }
}
// a heavy first touch: the ball bounces off the foot and has to be chased down
function heavyTouch(p) {
  const b = S.ball, a = p.face + rnd(-.8, .8), sp = rnd(70, 150);
  b.vx = p.vx * .6 + Math.cos(a) * sp; b.vy = p.vy * .6 + Math.sin(a) * sp; b.vz = rnd(10, 50);
  b.intended = null; p.kickCD = .22; S.stats.heavy++; p.badT = S.now; sfx('thud', .5);
}
function deflect(p) {
  const b = S.ball; let nx = b.x - p.x, ny = b.y - p.y; const d = hyp(nx, ny) || 1; nx /= d; ny /= d;
  let rx = b.vx - p.vx, ry = b.vy - p.vy; const vn = rx * nx + ry * ny; if (vn < 0) { rx -= 1.6 * vn * nx; ry -= 1.6 * vn * ny; }
  b.vx = p.vx + rx * .42 + rnd(-40, 40); b.vy = p.vy + ry * .42 + rnd(-40, 40); b.vz = Math.abs(b.vz) * .3 + rnd(20, 90);
  b.intended = null; p.kickCD = .2; sfx('thud', .6);
}
function aerial(p) {
  const b = S.ball, T = p.team, ctl = isCtl(p);
  if (p.jz === 0 && b.z > 38) p.jvz = 210 * JUMP * (1 + ((p.headK ?? 1) - 1) * .3);
  let act = 'cushion';
  if (ctl) { if (S.now - p.headerAt < .5) act = p.headerKind; }
  else if (!(b.thr && b.intended === p)) {   // (a throw to him: he takes it down)
    const dG = hyp(oppGoalX(T) - p.x, CY - p.y);
    if (dG < 560 && Math.abs(p.y - CY) < BOX_W / 2 - 150) act = 'shot';
    else if (toA(T, p.x) < PW * .4) act = 'clear';
    else if (Math.random() < .4) act = 'pass';
  }
  const mine = b.thr && b.intended === p, inn = b.y < CY ? 1 : -1; p.kickCD = .22; b.intended = null;
  if (act === 'cushion' && mine) {   // a throw to him: he kills it, a touch away from the line, and it's his
    const s = Math.abs(p.y - (inn > 0 ? 0 : PH)) < 130 ? 1 : 0; b.vx = p.vx * .55; b.vy = s ? inn * Math.max(26, p.vy * inn * .55) : p.vy * .55; b.vz = Math.min(0, b.vz * .3); p.kickCD = Math.sqrt(2 * Math.max(0, b.z - 10) / GRAV);   // (and lets it drop)
    b.intended = p; b.intendedUntil = S.now + .9; b.arriveAt = S.now + .2; p.autoUntil = 0; b.thr = false; sfx('thud', .5); return;
  }
  if (act === 'shot') {
    let gy = CY + rnd(-1, 1) * (GW / 2 - 14);
    if (ctl) { const iy = inputVec().y; if (Math.abs(iy) > .38) gy = CY + Math.sign(iy) * (GW / 2 - 14); }
    else if (Math.random() > T.sk.judge) gy = CY + (S.teams[1 - T.idx].players[0].y > CY ? -1 : 1) * rnd(.35, 1) * (GW / 2 - 14);
    const gx = oppGoalX(T), dx = gx - b.x, dy = gy - b.y, d = hyp(dx, dy) || 1, sp = rnd(520, 680) * (1 + ((p.headK ?? 1) - 1) * .5), t = d / sp;
    b.vx = dx / d * sp; b.vy = dy / d * sp; b.vz = clamp((18 - b.z + .5 * GRAV * t * t) / t, -320, 260);
    S.lastKick = { x: b.x, y: b.y, z: b.z, sp, t: S.now, gk: false, kind: 'header', q: .7 };   // the keeper treats a header at goal as a shot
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
  const b = S.ball, cs = (k.sk || k.team.sk).catch;
  let pc = rs < cs * .7 ? .97 : rs < cs ? .8 : rs < cs * 1.3 ? .35 : .08;
  if (k.state === 'dive') pc *= .75;
  b.intended = null;
  if (rs > 300) S.stats.saves++;
  // the hands go to the ball (high, chest-high or down low) and then gather it in; a parry pushes it away with the nearer hand
  const ch = clamp((b.z - 6) / 50, 0, 1), sy = (b.x - k.x) * -Math.sin(k.yaw) + (b.y - k.y) * Math.cos(k.yaw);
  if (Math.random() < pc) { b.owner = k; k.holding = true; k.holdT = S.demo ? .7 : rnd(.9, 1.5); b.vx = b.vy = b.vz = 0; k.gotBallAt = S.now;
    if (k.state === 'run' && S.phase === 'play' && b.z < 9 && rs < 460) gmStart(k, 'scoop', b.x, b.y);   // (rolling to him: a knee down behind his hands)
    k.cT = 0; k.cH = ch; sfx('catch'); }
  else {
    k.pT = 0; k.pH = ch; k.pSide = sy >= 0 ? 1 : -1;
    const side = b.y >= k.y ? 1 : -1, dx = (k.x > CX ? -1 : 1) * rnd(-.3, 1), dy = side * rnd(.6, 1.6), dl = hyp(dx, dy), sp = Math.max(170, rs * rnd(.25, .45));
    b.vx = dx / dl * sp; b.vy = dy / dl * sp; b.vz = rnd(90, 230); k.kickCD = .45; sfx('parry');
  }
}
// ---------- the keeper meeting a shot ----------
// A shot only touches the keeper if it actually meets him: his gloves, arms, body, head or legs where they are this moment
// (the same body you see). What happens then depends on where it hits, how hard it's travelling, its height, and whether he's
// at full stretch: both hands behind it (or into his midriff) at a pace he can handle is a catch; otherwise it comes off him,
// the gloves soaking up some of its pace, and a keeper who has time pushes it away from goal.
const v3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], d3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// closest points between segments p1-q1 and p2-q2 (3D): distance, and how far along each (0 to 1)
function segSeg(p1, q1, p2, q2) {
  const u = d3(q1, p1), v = d3(q2, p2), w = d3(p1, p2), a = vD(u, u), e = vD(v, v), f = vD(v, w);
  let s = 0, t = 0;
  if (a < 1e-9 && e < 1e-9) { s = t = 0; }
  else if (a < 1e-9) t = clamp(f / e, 0, 1);
  else {
    const c = vD(u, w);
    if (e < 1e-9) s = clamp(-c / a, 0, 1);
    else { const bb = vD(u, v), den = a * e - bb * bb; s = den > 1e-9 ? clamp((bb * f - c * e) / den, 0, 1) : 0; t = (bb * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((bb - c) / a, 0, 1); } }
  }
  const c1 = v3(p1, u, s), c2 = v3(p2, v, t);
  return { d: Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]), s, c1, c2 };
}
// his body as capsules (segment and radius), shifted by how far he has moved since the pose was worked out last tick
function keeperParts(k) {
  const R = k.rig; if (!R) return [];
  const sh = [k.x - R.o[0], k.y - R.o[1], (k.state === 'dive' ? (k.dv && k.dv.land ? 0 : diveHips(k) - R.o[2]) : k.jz - (R.jz || 0))], m = q => v3(q, sh);
  if (k.state !== 'dive') sh[2] = Math.max(-2, Math.min(2, sh[2]));
  const out = [];
  R.arms.forEach((A, i) => {
    const fd = vN(d3(A.hand, A.el)), g = v3(A.hand, fd, 1);
    out.push([m(g), m(g), 4, 'hand', i], [m(A.el), m(A.hand), 2.5, 'arm', i], [m(A.sh), m(A.el), 2.4, 'arm', i]);
  });
  out.push([m(v3(R.o, R.u2, 1.5)), m(R.neck), 7, 'body', -1], [m(R.hc), m(R.hc), 5, 'head', -1]);
  for (const L of R.legs) out.push([m(L.hip), m(L.knee), 3.5, 'leg', -1], [m(L.knee), m(L.ank), 2.7, 'leg', -1], [m(L.heel), m(L.toe), 2.3, 'leg', -1]);
  return out;
}
// the first part of him the ball's path this tick runs into, if any, and the moment it first touches (not where it would pass
// closest: a quick ball moves further than a glove is wide in one tick)
function ptSeg(P, A, B) { const ab = d3(B, A), t = clamp(vD(d3(P, A), ab) / (vD(ab, ab) || 1e-9), 0, 1), c = v3(A, ab, t); return { d: Math.hypot(P[0] - c[0], P[1] - c[1], P[2] - c[2]), c }; }
function keeperRigHit(k) {
  const b = S.ball, P0 = [b.px, b.py, b.pz + BR], P1 = [b.x, b.y, b.z + BR], u = d3(P1, P0);
  if (hyp(b.x - k.x, b.y - k.y) > 120 && hyp(b.px - k.x, b.py - k.y) > 120) return null;
  let best = null, hand = null;
  for (const [A, B, r, kind, arm] of keeperParts(k)) {
    const h = segSeg(P0, P1, A, B), R = r + BR; if (h.d >= R) continue;
    let lo = 0, hi = h.s;
    if (ptSeg(P0, A, B).d < R) hi = 0;
    else for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (ptSeg(v3(P0, u, m), A, B).d < R) hi = m; else lo = m; }
    const c1 = v3(P0, u, hi), q = ptSeg(c1, A, B), c = { s: hi, c1, c2: q.c, d: q.d, r, kind, arm };
    if (kind === 'hand' || kind === 'arm') { if (!hand || hi < hand.s) hand = c; }
    if (!best || hi < best.s) best = c;
  }
  // a glove or forearm that meets it at almost the same moment as his body gets there first: his hands lead
  if (hand && best !== hand && hand.s - best.s < 1) return hand;
  return best;
}
function keeperSave(k, h) {
  (S.saveParts = S.saveParts || {})[h.kind] = (S.saveParts[h.kind] || 0) + 1;
  if (S.phase === 'play') crowdEvent('miss', 1 - k.team.idx, ownGoalX(k.team) === 0 ? 0 : 1);
  const b = S.ball, T = k.team, sk = k.sk || T.sk, dv = k.state === 'dive', kz = dv && k.dv ? (k.dv.land ? 0 : k.dv.vz - KD.g * (S.now - k.dv.at)) : k.jvz;
  // put the ball back where it met him (so it can't pass through a glove) and work out the knock
  let n = d3(h.c1, h.c2); const nl = Math.hypot(n[0], n[1], n[2]), back = vN([-b.vx, -b.vy, -b.vz]);
  n = nl > 1e-6 ? [n[0] / nl, n[1] / nl, n[2] / nl] : back;
  const c = v3(h.c2, n, h.r + BR + .2);
  // a glove isn't a ball: the palm faces the shot, so even a ball that catches the edge of it is knocked back, not just grazed
  if (h.kind === 'hand') n = vN(v3([n[0] * .45, n[1] * .45, n[2] * .45], back, .55));
  b.x = c[0]; b.y = c[1]; b.z = Math.max(0, c[2] - BR);
  const kv = [k.vx, k.vy, kz], rv = d3([b.vx, b.vy, b.vz], kv), rs = Math.hypot(rv[0], rv[1], rv[2]);
  // can he hold it? Both gloves behind it, or it's into his body when he's on his feet
  const R = k.rig, gl = R ? R.arms.map(A => v3(A.hand, vN(d3(A.hand, A.el)), 1)) : [], bc = [b.x, b.y, b.z + BR];
  const both = gl.length === 2 && gl.every(g => Math.hypot(g[0] - bc[0], g[1] - bc[1], g[2] - bc[2]) < h.r + BR + 6);
  const chest = h.kind === 'body' && !dv;
  let pc = 0;
  if (both || chest) {
    const C = sk.catch; pc = clamp((1.45 * C - rs) / (.8 * C), 0, 1);
    if (dv) pc *= .7; if (b.z < 5 || b.z > 58) pc *= .8; if (chest) pc *= .9;
  }
  b.intended = null; b.last = k; b.lastTeam = T.idx; calm(b); k.kickCD = .4;
  if (rs > 300) S.stats.saves++;
  const ch = clamp((b.z - 6) / 50, 0, 1);
  if (Math.random() < pc) {
    b.owner = k; k.holding = true; k.holdT = S.demo ? .7 : rnd(.9, 1.5); b.vx = b.vy = b.vz = 0; k.gotBallAt = S.now; k.cT = 0; k.cH = ch; sfx('catch');
    return 'catch';
  }
  // it comes off him: gloves soak up the most pace, arms and body less; it keeps much of its speed along the surface
  const e = h.kind === 'hand' ? .3 : h.kind === 'arm' ? .38 : .48, fr = h.kind === 'hand' ? .65 : .8, vn = vD(rv, n);
  let out = rv;
  if (vn < 0) { const vt = v3(rv, n, -vn); out = v3([vt[0] * fr, vt[1] * fr, vt[2] * fr], n, -e * vn); }
  // a palm or a strong wrist pushes it on: away from goal (wide of the post, or over the bar for a high one) when he gets it right
  if (h.kind === 'hand' || h.kind === 'arm') {
    // (a ball near the middle goes out and wide, one near a post round the post; a poor parry drops back into play)
    const safe = Math.random() < sk.kd, side = Math.sign(b.y - CY) || (Math.random() < .5 ? -1 : 1), central = Math.abs(b.y - CY) < GW / 4;
    const dir = safe ? vN([T.dir * (central ? .8 : .1), side, b.z > 44 ? 1.1 : .35]) : vN([T.dir * rnd(.3, 1), rnd(-.6, .6), .3]);
    out = v3(out, dir, rnd(55, 120));
    k.pT = 0; k.pH = ch; const sy = (b.x - k.x) * -Math.sin(k.yaw) + (b.y - k.y) * Math.cos(k.yaw); k.pSide = sy >= 0 ? 1 : -1;
    sfx('parry');
  } else sfx('thud', .7);
  b.vx = out[0] + kv[0]; b.vy = out[1] + kv[1]; b.vz = out[2] + kv[2];
  return 'parry';
}
// is the ball an opponent's shot at this keeper's goal (so it can only be stopped by actually meeting him)?
function shotAtKeeper(k) {
  const b = S.ball, lk = S.lastKick;
  return !b.owner && !b.inNet && lk && lk.kind && b.last && b.last.team !== k.team && S.now - lk.t < 3 && inOwnBox(k.team, k.x, k.y);
}
function contest(dt) {
  const b = S.ball, o = b.owner; if (o.holding || S.phase !== 'play') return;
  for (const p of S.players) {
    if (p.team === o.team || p.state !== 'run' || p.kickCD > 0) continue;
    const me = isCtl(p);
    if (hyp(b.x - p.x, b.y - p.y) < PR + BR + (me ? 3.5 : 1)) {
      if (Math.random() < (me ? 2 * stK(p, 'tac', .004) : (p.sk || p.team.sk).nick) / (o.keepK ?? 1) * (1 + 2 * exposed(o)) * dt) {
        S.stats.tackles++;
        if (me && Math.random() < .4) { gainBall(p); o.stagger = .3; o.kickCD = .3; sfx('tackle'); } else pokeAway(p, o);
        return;
      }
    } else if (me) {
      // shoulder to shoulder or from behind: pushing into them knocks it loose now and then
      const dx = o.x - p.x, dy = o.y - p.y, d = hyp(dx, dy) || 1, closing = ((p.vx - o.vx) * dx + (p.vy - o.vy) * dy) / d;
      if (d < PR * 2 + 5 && closing > 40 && Math.random() < .9 * (p.pushK ?? 1) / (o.keepK ?? 1) * dt) { S.stats.tackles++; pokeAway(p, o); return; }
    }
  }
}

// ---------- fouls ----------
// Only a slide can be a foul: one that takes the player before it touches the ball. (Win the ball first and it's fair, even if he goes over it.)
// Play stops, he goes down and reacts, the ref blows and points, then it's a plain free kick from the spot, or a penalty if it
// happened inside the box. All of it runs as a restart of kind 'free': hurt (everyone stops), go (the taker gets the ball), then pick, walk,
// place, back and ready like any other.
let foulsOn = true;
const FREE_GAP = 200;   // how far the other side stand off a free kick
function slideHits(p, q) {
  const fair = !foulsOn || p.tackleHit || q.state === 'slide' || S.phase !== 'play';
  if (fair) knockDown(q, p.face); else foul(p, q, p.face);
}
function foul(p, q, a) {
  const T = q.team, b = S.ball, hx = q.x, hy = q.y;
  if (S.pk) { if (S.pk.live) penOver(S.pk, .2); S.pk = null; }
  S.stats.fouls++; const bk = sanction(p, q, a, b.owner === q || b.last === q && !b.owner);
  for (const r of S.players) { r.charge = null; r.buffer = null; r.autoUntil = 0; r.wind = null; r.tap = null; if (r.ka) { r.ka.plan = null; r.ka.shot = null; } if (!r.dv) r.ik = null; }
  if (b.owner === q) { b.vx = q.vx * .7 + Math.cos(a) * 50; b.vy = q.vy * .7 + Math.sin(a) * 50; b.vz = 30; }
  b.owner = null; b.intended = null; calm(b); q.holding = false;
  // where it's taken from
  let bx = clamp(hx, 30, PW - 30), by = clamp(hy, 30, PH - 30);
  const pen = inOwnBox(p.team, bx, by); if (pen) { bx = fromA(T, PW - SPOT); by = CY; }
  let tk = null, bd = 1e9;
  for (const r of T.players) { if (r.gk || r === q) continue; const d = hyp(r.x - bx, r.y - by) + (r.state === 'run' ? 0 : 600); if (d < bd) { bd = d; tk = r; } }
  if (pen) tk = penTaker(T);
  const face = Math.atan2(CY - by, oppGoalX(T) - bx);
  S.restart = { kind: 'free', pen, team: T.idx, taker: tk, bx, by, px: bx - Math.cos(face) * (PR + 5), py: by - Math.sin(face) * (PR + 5), aim: face, face, t: 0, rt: 0, st: 0, stage: 'hurt',
    hurt: q, who: p, hx, hy, cw: 0, bk, hitAt: S.now, men: S.players, delay: S.demo ? .5 : rnd(.8, 1.5) };
  S.phase = 'restart';
  if (S.human === T.idx) setCtl(T, tk);
  const behind = Math.cos(angDiff(q.face, a)) > .5;
  startFall(q, a, hx - p.x, hy - p.y, true); setSt(q, 'hurt', q.fl.len);
  const sh = q.fl.fam === 'b' ? 110 : 45; q.vx = q.vx * .8 + Math.cos(a) * sh; q.vy = q.vy * .8 + Math.sin(a) * sh; p.vx *= .45; p.vy *= .45; q.charge = null; q.sprinting = false;
  spawnPuff(q.x, q.y); spawnGrass(q.x, q.y); sfx('tackle'); sfx('fall');
  // how the one who did it takes it: sorry about it, or hands up, he never touched him
  const u = Math.random(); p.reK = behind ? (u < .5 ? 'sorry' : u < .8 ? 'innocent' : 'head') : u < .4 ? 'innocent' : u < .75 ? 'protest' : 'sorry';
  // two of the fouled player's team-mates want it given
  const near = T.players.filter(r => r !== q && !r.gk && r.state === 'run').sort((c, d) => hyp(c.x - hx, c.y - hy) - hyp(d.x - hx, d.y - hy));
  near.slice(0, 2).forEach((r, i) => { r.re = { k: 'appeal', t: -.45 - i * .25, dur: 1.5 }; });
}
// the free kick before it's ready: runs after everyone has decided where to go, and holds them back
function freeTick(R, T, tk, dt) {
  const b = S.ball, p = R.who, q = R.hurt, W = S.ref; R.st += dt;
  if (R.stage === 'hurt') {
    const f = Math.exp(-2.6 * dt); if (b.z < 4) { b.vx *= f; b.vy *= f; }
    // (it doesn't settle under the man on the ground)
    { const dx = b.x - q.x, dy = b.y - q.y, d = hyp(dx, dy) || 1; if (d < 44) { b.vx += dx / d * 420 * dt; b.vy += dy / d * 420 * dt; } }
    b.x = clamp(b.x, 12, PW - 12); b.y = clamp(b.y, 12, PH - 12);
    if (!R.blown && R.t > .32) { R.blown = true; sfx('whistle', 1.5); if (!S.demo) { if (R.pen) { banner('PENALTY!'); sfx('ooh'); } else { toast('Foul'); sfx('ooh', .5); } } if (R.pen) crowdEvent('chance', R.team, T.dir > 0 ? 1 : 0); }
    // the one who did it gets up slowly, then turns to the ref
    if (p.state === 'getup' && p.gKind === 'slide') { p.gKind = 'slideF'; p.stT = p.stN = 1.05; }
    if (p.reK && p.state === 'run' && R.t > .9) { p.re = { k: p.reK, t: 0, dur: p.reK === 'head' ? 1.7 : 2.1 }; p.reK = null; }
    if (R.st > 2.7 && (p.state === 'run' || R.st > 4)) {
      R.stage = 'go'; R.st = 0;
      if (R.bk) { if (bookMode === 'always' || bookMode === 'cards' && R.bk.k !== 'warn') bookStart(R); else bookStep(R.bk, 3); }
      if (R.stage === 'go') replayStart(R);
    }
  }
  // he gives the man on the ground some room
  if (p.state === 'run' && q.state === 'hurt') { const dx = p.x - q.x, dy = p.y - q.y, d = hyp(dx, dy) || 1; if (d < 78) { p.dvx = dx / d * 70; p.dvy = dy / d * 70; R.back = true; } else R.back = false; } else R.back = false;
  const cap = R.stage === 'hurt' ? (R.t < 1.2 ? 0 : 75) : 125;
  for (const r of S.players) {
    if (r === tk || r.state !== 'run') continue;
    const s = hyp(r.dvx, r.dvy), m = r === p && R.back ? 70 : r.re ? 0 : cap; if (s > m) { r.dvx *= m / s; r.dvy *= m / s; } r.sprinting = false;
    // looking at what happened, or having a word with the ref
    if (m === 0 || s < 30 || r === p && R.back) { const c = r.re && W ? W : R.t < 5 ? { x: R.hx, y: R.hy } : b; r.faceTo = r.gk ? null : Math.atan2(c.y - r.y, c.x - r.x); }
  }
  if (R.stage === 'book') { bookTick(R, tk, dt); return; }
  if (R.pen && R.stage === 'go') {   // (the picture's covered while everyone gets to his place)
    tk.dvx = tk.dvy = 0; if (S.rp) { R.hadRp = true; return; }
    if (R.pw == null) { R.pw = R.hadRp || S.demo ? 0 : .24; if (R.pw) wipe(); }
    R.pw -= dt; if (R.pw <= 0) penBegin(R); return;
  }
  if (R.t > 15 && R.stage !== 'ready' && !R.pen) { freeSet(R); return; }   // (whatever's in the way, it never hangs)
  if (R.stage === 'go') {
    // over to the ball (round the man on the ground, not through him)
    const d = hyp(b.x - tk.x, b.y - tk.y);
    b.vx *= .9; b.vy *= .9;
    seqGo(tk, b.x, b.y, true);
    if (d < 13 && tk.state === 'run') { b.owner = tk; b.last = tk; b.lastTeam = T.idx; tk.holding = false; tk.carryC = true; tk.dvx = tk.dvy = 0; R.stage = 'pick'; R.st = 0; }
    else if (R.st > 7) freeSet(R);
  }
}
// nobody stands too close to it: the other side back off, facing the ball, and his own team-mates leave him the spot
function freeGap(R, dt) {
  if (R.stage === 'hurt' || R.stage === 'book') return;
  for (const p of S.players) {
    if (p === R.taker || p.state !== 'run') continue;
    const own = p.team.idx === R.team, g = own ? 65 : p.gk ? 0 : FREE_GAP, dx = p.x - R.bx, dy = p.y - R.by, d = hyp(dx, dy) || 1;
    if (d < g) { const sp = Math.min(110, (g - d) * 3 + 20); p.dvx = dx / d * sp; p.dvy = dy / d * sp; p.faceTo = Math.atan2(-dy, -dx); }
  }
}
// everything straight to how it would have ended (a skip, or the taker couldn't get to the ball)
function freeSet(R) {
  const tk = R.taker, b = S.ball, bk = 30;
  tk.holding = false; tk.carryC = false; tk.plw = 0; tk.hw = 0; tk.re = null; tk.state = 'run';
  b.owner = null; b.carry = null; b.x = R.bx; b.y = R.by; b.z = 0; b.vx = b.vy = b.vz = 0; b.placed = true; b.last = tk; b.lastTeam = R.team; calm(b); GL.lastBall = null;
  R.bkx = R.px - Math.cos(R.face) * bk; R.bky = R.py - Math.sin(R.face) * bk;
  tk.x = R.bkx; tk.y = R.bky; tk.vx = tk.vy = tk.dvx = tk.dvy = 0; tk.face = tk.yaw = R.face;
  seqReady(R);
}
const freeOn = () => { const R = S.restart; return !S.demo && S.phase === 'restart' && !!R && R.kind === 'free' && (R.stage !== 'ready' && R.t > 1 || !!S.rp); };
function freeSkip() {
  if (!freeOn()) return false;
  const R = S.restart, q = R.hurt, W = S.ref; if (S.rp) S.rp = null; if (R.stage === 'ready') return true;
  if (R.bk && !R.bk.over) { if (R.stage === 'book') bookEnd(R); else { bookStep(R.bk, 3); R.bk.over = true; } }
  if (R.pen) { if (R.pw == null) { R.stage = 'go'; R.hadRp = false; } return true; }
  for (const p of [q, R.who]) { p.re = null; p.reK = null; if (p.state !== 'run') { p.state = 'run'; p.stT = 0; p.fl = null; } }
  q.limp = 3;
  // everyone who'd have walked clear by now is clear
  for (const p of S.players) if (p !== R.taker) { p.re = null; const o = p.team.idx !== R.team, m = o ? FREE_GAP : 60, dx = p.x - R.bx, dy = p.y - R.by, d = hyp(dx, dy) || 1; if (d < m) { p.x = clamp(R.bx + dx / d * m, 15, PW - 15); p.y = clamp(R.by + dy / d * m, 15, PH - 15); p.vx = p.vy = 0; } }
  if (W) { W.re = null; W.pnt = null; const s = R.by > CY ? -1 : 1; W.x = clamp(R.bx - S.teams[R.team].dir * 60, 40, PW - 40); W.y = R.by + s * 130; W.vx = W.vy = 0; }
  freeSet(R); return true;
}

// ---------- warnings and cards ----------
// A player's first ordinary foul is a warning. Another one after that is a yellow, and so is a bad one straight away: from behind with the ball
// out of reach, or stopping someone who's clean through. Red only ever comes from a second yellow, and a keeper is never sent off (a last
// warning instead). There's no limit: a side that goes below seven can't carry on, and loses the match.
let bookMode = 'always';
try { const m = localStorage.getItem('jl-book'); if (['always', 'cards', 'off'].includes(m)) bookMode = m; } catch (e) {}
function cleanThrough(q, p) {
  const T = q.team, a = toA(T, q.x); if (a < PW * .55 || Math.abs(q.y - CY) > BOX_W * .6) return false;
  return !S.teams[1 - T.idx].players.some(r => r !== p && !r.gk && toA(T, r.x) > a - 10 && Math.abs(r.y - lerp(q.y, CY, .4)) < 330);
}
function sanction(p, q, a, had) {
  if (S.demo) return null;
  const b = S.ball, reach = hyp(b.x - p.x - Math.cos(a) * 16, b.y - p.y - Math.sin(a) * 16), bad = Math.cos(angDiff(q.face, a)) > .6 && reach > 36 || had && cleanThrough(q, p);
  const k = !bad && !p.warned ? 'warn' : !p.yel ? 'yellow' : p.gk ? 'warn' : 'red';
  return { k, p, bad, t: 0, w: 0, on: false, done: 0 };
}
// what's written down. n: 1 the warning or the (second) yellow, 2 the red. Each happens once, however the scene ends
function bookStep(B, n) {
  const p = B.p, T = p.team;
  if (B.done < 1 && n >= 1) {
    B.done = 1;
    if (B.k === 'warn') { toast(p.yel ? `Last warning: ${who(p)}` : `Warning: ${who(p)}`); p.warned = true; }
    else { p.yel = (p.yel || 0) + 1; T.yc = (T.yc || 0) + 1; toast(B.k === 'red' ? `Second yellow: ${who(p)}` : `Yellow card: ${who(p)}`); }
    updateHud();
  }
  if (B.k === 'red' && B.done < 2 && n >= 2) { B.done = 2; T.rc = (T.rc || 0) + 1; toast(`Red card: ${who(p)} is off`); sfx('ooh', 1); updateHud(); }
  if (B.k === 'red' && B.done < 3 && n >= 3) { B.done = 3; sendOff(p); }
}
// off he goes: out of the team, but still there to be seen walking to the touchline. The others close up into a shape for the number they are
const SHORT = { 10: '4-4-1', 9: '4-3-1', 8: '3-3-1', 7: '3-2-1' };
function sendOff(p) {
  const T = p.team, i = T.players.indexOf(p); if (i < 1) return;
  T.players.splice(i, 1); S.players = S.players.filter(q => q !== p);
  if (T.ctl === p) { T.ctl = null; setCtl(T, nearestTo(T, S.ball.x, S.ball.y, true)); }
  if (T.lastPresser === p) T.lastPresser = null;
  p.job = p.off = null; p.charge = null; p.goneT = 0; p.wk = WKA.s; p.rd = p.fs = null; p.exitY = p.y < CY + 150 ? -50 : PH + 50; S.gone.push(p);
  if (T.players.length < 7) S.short = T.idx;
  const F = FORMS[SHORT[T.players.length]]; if (!F) return;
  const men = T.players.filter(q => !q.gk), spots = F.filter(f => f.r !== 'GK'), pairs = [];
  for (const q of men) for (const f of spots) pairs.push([hyp((q.base.x - f.x) * 1.4, q.base.y - f.y) + (q.role === f.r ? 0 : .15), q, f]);
  pairs.sort((c, d) => c[0] - d[0]); const dq = new Set(), df = new Set();
  for (const [, q, f] of pairs) { if (dq.has(q) || df.has(f)) continue; dq.add(q); df.add(f); q.base = f; q.role = f.r; q.pos = f.p; }
  T.form = F; T.span = formSpan(F);
}
// too few left to carry on: once he's been seen going, the ref ends it. It goes down as 3-0, or what it was if that's worse
const FORFEIT = 3;
function forfeitTick() {
  const R = S.restart; if (S.phase !== 'play' && S.phase !== 'restart' || R && S.phase === 'restart' && R.stage === 'book' || S.rp || S.gone.some(p => p.goneT < 2.8)) return;
  const L = S.teams[S.short], W = S.teams[1 - S.short]; S.forfeit = S.short; S.short = -1;
  if (W.score - L.score < FORFEIT) { W.score = FORFEIT; L.score = 0; }
  if (S.pk) { if (S.pk.live) penOver(S.pk, 0); S.pk = null; } S.restart = null; for (const p of S.players) { p.charge = null; p.buffer = null; p.wind = null; p.tap = null; }
  whistleEnd(); S.phase = 'ft'; S.phaseT = 4; banner('MATCH FORFEITED', scoreLine()); toast(`${L.d.n} have only ${L.players.length} players left`); updateHud(); setHint();
}
function goneTick(dt) {
  for (const p of S.gone.slice()) {
    p.goneT += dt; reTick(p, dt); if (p.state !== 'run') { timers(p, dt); }
    // (he turns first, and only ever walks the way he's facing. While nobody can see him he gets on with it, but the last stretch, over the line, is always there to be seen)
    const go = p.goneT > .35 && Math.abs(p.exitY - p.y) > 4, d = Math.sign(p.exitY - p.y), tn = angDiff(p.face, d * Math.PI / 2), v = go ? WKA.v * Math.max(0, Math.cos(tn)) : 0, k = Math.min(1, 5 * dt), m = Math.abs(p.exitY - p.y) > 330 && (replayOn() || Math.abs(p.x - cam.x) > 900) ? 4 : 1;
    p.vx += (Math.cos(p.face) * v - p.vx) * k; p.vy += (Math.sin(p.face) * v - p.vy) * k; p.x += p.vx * dt * m; p.y += p.vy * dt * m;
    if (go) p.face += clamp(tn * 4, -2.6, 2.6) * dt;
    p.sad = !p.act; p.eye = go ? { x: p.x, y: p.exitY + d * 200 } : p.eye; body(p, dt); if (m === 1) plantFeet(p); else p.ft = null;
    if (!go && p.goneT > 4 && Math.abs(p.x - cam.x) > 650) S.gone.splice(S.gone.indexOf(p), 1);
  }
}
// ----- the scene: the two of them face to face, everyone else kept out of the picture -----
const BOOK_LEN = { warn: 4.5, yellow: 5.3, red: 7.6 };
function bookStart(R) {
  const B = R.bk, p = B.p, q = R.hurt, W = S.ref;
  // where: about where he is, but on the camera's side of the man on the ground, and not so near the stand that the camera's in it
  let x = clamp(p.x, 140, PW - 140), y = p.y;
  if (Math.abs(x - q.x) < 130) y = Math.max(y, q.y + 50);
  if (y > PH - 190) { y = PH - 190; if (hyp(x - q.x, y - q.y) < 130) x = clamp(q.x + (Math.sign(x - q.x) || 1) * 150, 140, PW - 140); }
  B.x = x; B.y = Math.max(30, y); B.s = Math.sign(W.x - x) || 1; B.on = true; R.stage = 'book'; R.st = 0;
  p.re = null; p.reK = null; W.re = null; if (W.pnt) W.pnt.to = 0; p.eye = W; W.eye = p;
  W.act = { K: REF_ACT.call, t: 0, dur: 1.5 };
}
function bookEnd(R) {
  const B = R.bk, W = S.ref; if (!B) return; bookStep(B, 3); B.on = false; B.over = true;
  if (B.p.act && !S.gone.includes(B.p)) B.p.act = null; B.p.eye = null; B.p.shk = 0; W.eye = null; W.act = null; W.card = null; W.book = false;
}
function bookTick(R, tk, dt) {
  const B = R.bk, p = B.p, W = S.ref, b = S.ball; R.t -= dt; B.w += dt;
  const px = B.x, py = B.y, off = S.gone.includes(p);
  if (!off && p.state === 'run') { const there = seqGo(p, px, py, false); p.faceTo = there || hyp(p.x - px, p.y - py) < 30 ? Math.atan2(W.y - p.y, W.x - p.x) : null; }
  // kept clear: around the two of them, and the view of them
  const mx = px + B.s * 19;
  for (const r of S.players) {
    if (r === p || r.state !== 'run') continue;
    const dx = r.x - mx, dy = r.y - py, d = hyp(dx, dy) || 1;
    if (dy > -30 && dy < 290 && Math.abs(dx) < 150) { r.dvx = (dx < 0 ? -1 : 1) * 130; r.dvy = 0; r.faceTo = null; }
    else if (d < 120) { r.dvx = dx / d * 80; r.dvy = dy / d * 80; }
    else if (r === tk) { if (Math.abs(b.x - mx) > 170 || b.y < py - 40) { if (hyp(b.x - r.x, b.y - r.y) > 30) seqGo(r, b.x, b.y, false); else r.dvx = r.dvy = 0; } }
    else if (r.dvy > 0 && Math.abs(dx) < 260 || r.dvx * dx < 0 && dy > -60 && dy < 320 && Math.abs(dx) < 230) { r.dvx = r.dvy = 0; }
  }
  if (!B.t) {
    const near = hyp(p.x - px, p.y - py) < 7 && hyp(W.x - px - B.s * 38, W.y - py) < 9;
    if (!near && B.w < 4) return;
    B.t = dt; W.act = { K: REF_ACT[B.k], t: 0, dur: 9, k: B.k }; p.act = { K: MAN_ACT[B.k], t: 0, dur: B.k === 'red' ? 6.6 : 9 };
  }
  B.t += dt; const t = B.t;
  if (B.k === 'warn') { if (t > .6) bookStep(B, 1); }
  else {
    const red = B.k === 'red';
    if (t > 1.35) { if (!B.blew) { B.blew = true; sfx('whistle', .6); } bookStep(B, 1); }
    if (red && t > 3.75) { if (!B.blew2) { B.blew2 = true; sfx('whistle', 1.2); } bookStep(B, 2); }
    if (red && t > 5.7) bookStep(B, 3);
    W.card = t > .95 && t < (red ? 3.1 : 3.6) ? 'y' : red && t > 3.3 && t < 6 ? 'r' : null; W.book = !red && t > 3.95 && t < 5.25;
    p.shk = t > 2.2 && t < 3.4 ? .32 * Math.sin((t - 2.2) * 9) : 0;
  }
  if (t > BOOK_LEN[B.k]) { bookEnd(R); R.t = Math.max(R.t, 4.3); R.stage = 'go'; R.st = 0; if (S.short < 0) replayStart(R); }
}
// ---------- the foul again, in slow motion ----------
// The last few seconds of everyone's movement are always being written down: every joint of every player, sixty times a second, into one fixed
// block of numbers (nothing new is made while playing). The replay draws from that with a low camera, while underneath the real match carries on
// getting the free kick ready. Nothing in here changes the match.
let rpMode = 'always';
try { const m = localStorage.getItem('jl-replay'); if (['always', 'cards', 'off'].includes(m)) rpMode = m; } catch (e) {}
const RIG_K = ['o', 'u2', 'r2', 'f2', 'neck', 'hc', 'uh', 'rh', 'fh', 'cw', 'rp', 'fp', 'rc', 'fc'], LEG_K = ['hip', 'knee', 'ank', 'heel', 'toe'], ARM_K = ['sh', 'el', 'hand'];
const REC = { N: 330, M: 23, F: 90, n: 0, at: -9, who: null, ref: null, J: null, B: null, T: null };
function rigWrite(R, A, k) {
  const w = v => { A[k++] = v[0]; A[k++] = v[1]; A[k++] = v[2]; };
  for (const q of RIG_K) w(R[q]); for (const L of R.legs) for (const q of LEG_K) w(L[q]); for (const a of R.arms) for (const q of ARM_K) w(a[q]);
}
function rigRead(k, k2, u) {
  const A = REC.J, r = () => { const v = [A[k] + (A[k2] - A[k]) * u, A[k + 1] + (A[k2 + 1] - A[k + 1]) * u, A[k + 2] + (A[k2 + 2] - A[k + 2]) * u]; k += 3; k2 += 3; return v; }, R = { legs: [], arms: [] };
  for (const q of RIG_K) R[q] = r(); for (let i = 0; i < 2; i++) { const L = {}; for (const q of LEG_K) L[q] = r(); R.legs.push(L); } for (let i = 0; i < 2; i++) { const a = {}; for (const q of ARM_K) a[q] = r(); R.arms.push(a); }
  return R;
}
function recTick() {
  if (S.demo || rpMode === 'off' && goalMode === 'off' || S.rp) return;
  const R = S.restart, C = S.celebrate, set = goalMode !== 'off' && (S.phase === 'restart' && R && R.stage === 'ready' || S.phase === 'pens' && S.pens && !S.pens.kicks && S.pens.stage !== 'setup'); if (S.phase !== 'play' && !set && !(S.phase === 'goal' && C && C.st === 'live' && C.t < 1) && !(S.phase === 'restart' && R && R.kind === 'free' && R.stage === 'hurt' && R.t < 1.3)) return;
  if (!REC.J) { REC.J = new Float32Array(REC.N * REC.M * REC.F); REC.B = new Float32Array(REC.N * 3); REC.T = new Float64Array(REC.N); }
  // (the run-up to a free kick, a corner or a penalty too. A break in play: start again, so nobody jumps)
  if (REC.who !== S.players || Math.abs(S.now - REC.at) > .05) { REC.n = 0; REC.who = S.players; REC.ref = S.ref; }
  REC.at = S.now;
  const f = REC.n++ % REC.N, b = S.ball, V = b.vis, U = S.rise; REC.T[f] = S.now;
  const v = seenBall(); REC.B[f * 3] = v.x; REC.B[f * 3 + 1] = v.y; REC.B[f * 3 + 2] = v.z;
  for (let i = 0; i < REC.M; i++) {
    const p = i < 22 ? REC.who[i] : REC.ref; if (!p) continue; if (!p.rig) body(p, 0);
    rigWrite(p.rd || V && V.o === p && V.rig || U && U.p === p && U.rig || p.rig, REC.J, (f * REC.M + i) * REC.F);
  }
}
// where in the recording a moment is: two neighbouring pictures and how far between them
function recAt(t) {
  let i = Math.max(0, REC.n - REC.N); const end = REC.n - 1; let lo = i, hi = end;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (REC.T[m % REC.N] <= t) lo = m; else hi = m; }
  const a = REC.T[lo % REC.N], b = REC.T[hi % REC.N]; return [lo % REC.N, hi % REC.N, b > a ? clamp((t - a) / (b - a), 0, 1) : 0];
}
const recPos = (i, t) => { const [f, g, u] = recAt(t), k = (f * REC.M + i) * REC.F, m = (g * REC.M + i) * REC.F, J = REC.J; return [J[k] + (J[m] - J[k]) * u, J[k + 1] + (J[m + 1] - J[k + 1]) * u]; };
const recRig = i => { const [f, g, u] = S.rp.at; return rigRead((f * REC.M + i) * REC.F, (g * REC.M + i) * REC.F, u); };
const replayOn = () => S.rp && S.rp.on ? S.rp : null;
function replayStart(R) {
  if (!REC.n || REC.who !== R.men || rpMode === 'off' || rpMode === 'cards' && !(R.bk && R.bk.k !== 'warn')) return;
  const first = REC.T[Math.max(0, REC.n - REC.N) % REC.N], last = REC.T[(REC.n - 1) % REC.N], hit = R.hitAt; if (first > hit - .3 || last < hit + .5) return;
  const iq = REC.who.indexOf(R.hurt), ip = REC.who.indexOf(R.who), rp = { R, hit, u: Math.max(first, hit - 1.15), end: Math.min(last, hit + 1.15), w: 0, on: false, out: 0, iq, ip, snd: false };
  // the camera: side on to the slide, with nobody standing in the way, and not in the stand
  const q = recPos(iq, hit), p0 = recPos(ip, hit - .2), p1 = recPos(ip, hit), l = hyp(p1[0] - p0[0], p1[1] - p0[1]) || 1, sx = (p1[0] - p0[0]) / l, sy = (p1[1] - p0[1]) / l; let best = -1e9;
  for (let i = 0; i < 24; i++) {
    const yaw = i / 24 * TAU, cx = Math.sin(yaw), cy = Math.cos(yaw), D = 235, x = q[0] + cx * D, y = q[1] + cy * D;
    let sc = 1.3 * Math.abs(sx * cy - sy * cx) + .3 * cy; if (x < -40 || x > PW + 40 || y < -30 || y > PH + 30) sc -= 4;
    for (const t of [hit - .35, hit, hit + .45]) for (let j = 0; j < REC.M; j++) {
      if (j === iq || j === ip || !(j < 22 ? REC.who[j] : REC.ref)) continue;
      const o = recPos(j, t), al = (o[0] - q[0]) * cx + (o[1] - q[1]) * cy, off = Math.abs((o[0] - q[0]) * cy - (o[1] - q[1]) * cx); if (al > 12 && al < D + 20 && off < 48) sc -= t === hit ? 1 : .5;
    }
    if (sc > best) { best = sc; rp.yaw = yaw; }
  }
  rp.x = q[0]; rp.y = q[1]; rp.D = 262; S.rp = rp; replayPose(rp, 1); wipe();
}
function replayPose(rp, k) {
  rp.at = recAt(rp.u);
  // it watches the man on the ball first, then the two of them; and creeps in and round a little
  const q = recPos(rp.iq, rp.u), p = recPos(rp.ip, rp.u), w = .15 + .25 * ease((rp.u - rp.hit + .5) / .5);
  rp.x += (lerp(q[0], p[0], w) - rp.x) * k; rp.y += (lerp(q[1], p[1], w) - rp.y) * k; rp.D += (205 - rp.D) * Math.min(1, k * .3);
}
function replayTick(dt) {
  const rp = S.rp; if (!rp) return; if (rp.G) { goalRep(rp, dt); return; } if (S.phase !== 'restart' || S.restart !== rp.R) { S.rp = null; return; }
  rp.w += dt; if (rp.w < .24) return; rp.on = true;                 // (the wipe covers the picture first)
  const d = rp.u - rp.hit, slow = ease((d + .32) / .2) * (1 - ease((d - .42) / .25));
  rp.u = Math.min(rp.end, rp.u + dt * lerp(.62, .24, slow)); rp.yaw += .035 * dt;
  if (!rp.snd && rp.u >= rp.hit) { rp.snd = true; sfx('tackle', .5); }
  replayPose(rp, Math.min(1, 5 * dt));
  if (rp.u >= rp.end - .12) { if (!rp.out) wipe(); rp.out += dt; if (rp.out > .24) S.rp = null; }
}
// a few blades of grass kicked up, worked out from the time since the slide
function replayBits(rp) {
  if (rp.G) return [];
  const t = rp.u - rp.hit, o = []; if (t <= 0 || t > .6) return o; const q = recPos(rp.iq, rp.hit);
  for (let i = 0; i < 10; i++) { const a = i * 2.4, v = 30 + (i * 37 % 45), z = (70 + (i * 53 % 80)) * t - 210 * t * t; if (z > 0) o.push({ kind: 'bit', x: q[0] + Math.cos(a) * v * t, y: q[1] + Math.sin(a) * v * t, z, life: .6 - t, c: i % 2 ? PAL.turfShadow : PAL.turfStripe }); }
  return o;
}
function wipe() { const el = $('wipe'); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); }
// ---------- rules ----------
// posts and crossbar: capsules, tested along the ball's path this tick so a fast shot can't pass through one
const FR_R = 1.7, FR_E = .68;
function frameHit(o, ox, oy, oz) {
  const n = Math.max(1, Math.ceil(hyp(o.x - ox, o.y - oy, o.z - oz) / 3));
  for (let k = 1; k <= n; k++) {
    const t = k / n, x = lerp(ox, o.x, t), y = lerp(oy, o.y, t), z = lerp(oz, o.z, t);
    for (const gx of [0, PW]) {
      if (Math.abs(x - gx) > BR + FR_R + 1) continue;
      for (const sg of [[CY - GW / 2, 0, CY - GW / 2, GH], [CY + GW / 2, 0, CY + GW / 2, GH], [CY - GW / 2, GH, CY + GW / 2, GH]]) {
        // closest point on the segment (it lies in the goal-line plane x = gx)
        const sy = sg[2] - sg[0], sz = sg[3] - sg[1], L2 = sy * sy + sz * sz, u = clamp(((y - sg[0]) * sy + (z - sg[1]) * sz) / L2, 0, 1);
        const dx = x - gx, dy = y - (sg[0] + sy * u), dz = z - (sg[1] + sz * u), d = hyp(dx, dy, dz);
        if (d >= BR + FR_R || d < 1e-4) continue;
        const nx = dx / d, ny = dy / d, nz = dz / d, vn = o.vx * nx + o.vy * ny + o.vz * nz;
        o.x = gx + nx * (BR + FR_R + .05) + (sg[0] === sg[2] ? 0 : 0); o.y = sg[0] + sy * u + ny * (BR + FR_R + .05); o.z = sg[1] + sz * u + nz * (BR + FR_R + .05);
        if (vn >= 0) return null;
        // bounce: most of the speed into the post comes back, a little of the glancing part is lost
        const tx = o.vx - vn * nx, ty = o.vy - vn * ny, tz = o.vz - vn * nz;
        o.vx = tx * .92 - FR_E * vn * nx; o.vy = ty * .92 - FR_E * vn * ny; o.vz = tz * .92 - FR_E * vn * nz;
        return { gx, x: o.x - nx * BR, y: o.y - ny * BR, z: o.z - nz * BR, nx, ny, vn: -vn };
      }
    }
  }
  return null;
}
function frameCollide() {
  const b = S.ball, h = frameHit(b, b.px != null ? b.px : b.x, b.py != null ? b.py : b.y, b.pz != null ? b.pz : b.z);
  if (!h || h.vn < 60) return;
  b.frameAt = S.now; b.frameZ = b.z;
  b.owner = null; b.intended = null; calm(b); sfx('post', Math.min(1, h.vn / 600)); cam.shake = Math.max(cam.shake, 3 + Math.min(4, h.vn / 200));
  netStrike(h);
}
function rulesCheck() {
  const b = S.ball;
  if (b.inNet) return;
  if (b.fromSet && (S.now - b.fromSet > 1.5 || (b.y > 4 && b.y < PH - 4 && b.x > 4 && b.x < PW - 4))) b.fromSet = 0;
  const gx = b.x < -BR * .5 ? 0 : b.x > PW + BR * .5 ? PW : -1;
  if (gx >= 0) {
    if (Math.abs(b.y - CY) < GW / 2 - 1 && b.z < GH - BR * .5) { goalScored(S.teams.find(T => oppGoalX(T) === gx)); return; }
    if (!b.fromSet && (gx === 0 ? b.x < -BR : b.x > PW + BR)) {
      const def = S.teams.find(T => ownGoalX(T) === gx);
      // a shot that's just missed: the attacking fans have their hands on their heads
      const lk = S.lastKick; if (lk && lk.kind && S.now - lk.t < 2.5 && Math.abs(b.y - CY) < GW / 2 + 160) crowdEvent('miss', 1 - def.idx, gx === 0 ? 0 : 1);
      if (S.pk) penWide();
      if (b.lastTeam === def.idx) startOut('corner', 1 - def.idx, gx, b.y < CY ? 0 : PH); else startOut('goalkick', def.idx, 0, 0);
      return;
    }
  }
  if (!b.fromSet && (b.y < -BR || b.y > PH + BR)) startOut('throw', b.lastTeam === 0 ? 1 : 0, clamp(b.x, 25, PW - 25), b.y < 0 ? 0 : PH);
}
// ----- restarts played out: a ball boy brings the ball, the taker gets to the spot, places it and steps back -----
let cineMode = 'always';
try { const m = localStorage.getItem('jl-cine'); if (['always', 'some', 'off'].includes(m)) cineMode = m; } catch (e) {}
function startOut(kind, ti, x, y) {
  const T = S.teams[ti], b = S.ball;
  // whoever takes it, and where: the keeper on the six-yard line for a goal kick, the nearest player for a throw or a corner
  let tk = null, bd = 1e9, px, py, face, bx, by;
  if (kind === 'goalkick') {
    tk = T.players[0]; const gx = ownGoalX(T), sy = Math.sign((b.y - CY) || 1);
    bx = gx + T.dir * (SIX_D - 14); by = CY + sy * (SIX_W / 2 - 70);
    face = Math.atan2(Math.sin(T.dir === 1 ? 0 : Math.PI) * 1 + (CY - by) / 1200, Math.cos(T.dir === 1 ? 0 : Math.PI));
    px = bx - Math.cos(face) * (PR + 5); py = by - Math.sin(face) * (PR + 5);
  } else {
    for (const p of T.players) { if (p.gk) continue; const d = hyp(p.x - x, p.y - y) + (kind === 'throw' ? THR_TK[p.pos] || 0 : 0); if (d < bd) { bd = d; tk = p; } }
    if (kind === 'throw') { px = bx = x; py = by = y === 0 ? -7 : PH + 7; face = (y === 0 ? 1 : -1) * Math.PI / 2 + (y === 0 ? -1 : 1) * T.dir * .35; }
    else {
      bx = x === 0 ? 4 : PW - 4; by = y === 0 ? 4 : PH - 4;
      face = Math.atan2(CY - by, (x === 0 ? 240 : PW - 240) - bx);
      px = bx - Math.cos(face) * (PR + 5); py = by - Math.sin(face) * (PR + 5);
    }
  }
  const cine = kind === 'goalkick' && !S.demo && (cineMode === 'always' || (cineMode === 'some' && Math.random() < .35));
  // (with the scene on, a keeper still down from a dive gets up first: the scene is never dropped for it)
  const k = BB.parts && !S.pens ? bbGiver(bx, by, cine) : null;
  if (!k || !tk || (tk.state !== 'run' && !cine)) { startRestart(kind, ti, x, y); return; }
  for (const p of S.players) { p.charge = null; p.buffer = null; p.autoUntil = 0; p.wind = null; p.tap = null; if (p.ka) { p.ka.plan = null; p.ka.shot = null; } if (!p.dv) p.ik = null; }
  // the ball that went out carries on; the ball boy's spare becomes the match ball
  const W = makeDead(b, k.spare); k.spare = null; k.give = true; k.holdBall = true;
  b.owner = null; b.vx = b.vy = b.vz = 0; b.inNet = false; b.intended = null; calm(b); b.carry = { st: 'bb', by: k }; b.last = tk; b.lastTeam = ti;
  const h = bbHand(k); b.x = h[0]; b.y = h[1]; b.z = h[2]; GL.lastBall = null;
  // first a moment to watch the ball that went out: into the stand, the boards or the netting
  S.restart = { kind, team: ti, taker: tk, px, py, bx, by, aim: face, face, t: 0, rt: 0, stage: 'watch', watch: W, bb: k, cine, cw: 0,
    delay: kind === 'corner' ? (S.demo ? 1.6 : rnd(2.2, 3)) : kind === 'goalkick' ? (S.demo ? .25 : rnd(.35, .6)) : S.demo ? .4 : rnd(.6, 1.1) };
  S.phase = 'restart';
  if (S.human === ti) setCtl(T, tk);
  if (kind === 'throw') S.stats.throws++; else if (kind === 'corner') S.stats.corners++; else S.stats.goalkicks++;
  if (!S.demo) sfx('whistle', .5);
}
// where the taker meets the ball (he carries it the last few steps)
const seqMeet = R => R.kind === 'throw' ? [R.px + (R.py < CY ? 0 : 0), R.py + (R.py < CY ? 30 : -30)] : R.kind === 'corner' ? [R.px + (R.px < CX ? 50 : -50), R.py + (R.py < CY ? 34 : -34)] : [R.px + Math.cos(R.face) * 60, R.py + (R.py < CY ? 40 : -40)];
// the walking speed for set-piece business: a brisk walk, a jog when he's far off
const seqGo = (p, tx, ty, fast) => { const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy); if (d < 2.5) { p.dvx = p.dvy = 0; return true; } const sp = Math.min(fast && d > 300 ? SPRINT * .95 * p.spd : fast && d > 110 ? RUN * p.spd : 105, d * 5); p.dvx = dx / d * sp; p.dvy = dy / d * sp; return false; };
function seqTick(R, T, tk, dt) {
  seqTick0(R, T, tk, dt);
  // a keeper taking a goal kick keeps looking up the pitch the whole time: he jogs and walks backwards or sideways
  if (tk.gk && R.stage !== 'ready') { const sp = hyp(tk.vx, tk.vy), f = tk.faceTo != null ? tk.faceTo : sp > 25 ? Math.atan2(tk.vy, tk.vx) : R.face; tk.faceTo = R.face + clamp(angDiff(R.face, f), -.55, .55); }
}
function seqTick0(R, T, tk, dt) {
  const b = S.ball, k = R.bb; R.st = (R.st || 0) + dt;
  if (R.stage === 'watch') {
    // until it lands, stops or a fan has it (never under 0.6 s, never over 2.2 s)
    const W = R.watch, flying = W && BB.dead.includes(W) && W.st === 'fly';
    if (!flying) R.landT = R.landT == null ? R.st : R.landT;
    if (R.st > 2.2 || (R.landT != null && R.st - R.landT > .45 && R.st > .6) || S.demo) {
      R.stage = 'fetch'; R.st = 0;
      if (!S.demo) toast(R.kind === 'throw' ? 'Throw-in' : R.kind === 'corner' ? 'Corner' : 'Goal kick');
    }
    return;
  }
  if (R.stage === 'fetch') {
    const [mx, my] = seqMeet(R), far = hyp(tk.x - mx, tk.y - my);
    seqGo(tk, mx, my, true);
    if (b.carry && b.carry.st === 'bb') {
      k.face += angDiff(k.face, Math.atan2(tk.y - k.y, tk.x - k.x)) * Math.min(1, dt * 8);
      // he gets up as the taker comes over and throws (or rolls, for a corner) it to him
      if (k.throwT == null && k.kneel < .2 && tk.state === 'run' && (far < (R.kind === 'corner' ? 300 : 230) || R.st > 6)) { k.throwT = 0; k.roll = R.kind === 'corner'; }
      if (k.throwT != null && k.throwT >= .3) {
        const h = bbHand(k), roll = R.kind === 'corner', d = hyp(tk.x - h[0], tk.y - h[1]);
        b.carry = { st: 'fly', from: h, t: 0, T: roll ? clamp(d / 300, .5, 1.6) : clamp(d / 420, .45, 1.1), roll, to: tk }; k.holdBall = false;
      }
    } else if (b.carry && b.carry.st === 'done') {
      b.carry = null; k.give = false; tk.faceTo = null;
      if (R.kind === 'corner') { b.owner = tk; tk.holding = false; tk.carryC = true; R.stage = 'pick'; R.st = 0; }
      else { b.owner = tk; tk.holding = true; tk.carryC = true; R.stage = 'walk'; R.st = 0; sfx('catch', .6); }
      k.task = null;
    }
    if (b.carry && b.carry.st === 'fly') { let f = Math.atan2(b.y - tk.y, b.x - tk.x); if (tk.gk) f = R.face + clamp(angDiff(R.face, f), -.9, .9); tk.faceTo = f; }
  } else if (R.stage === 'pick') {
    // the ball rolled to his feet: he bends and picks it up
    tk.dvx = tk.dvy = 0; tk.plw = Math.min(1, R.st / .25) * (R.st < .45 ? 1 : Math.max(0, 1 - (R.st - .45) / .25));
    if (R.st > .32 && !tk.holding) { tk.holding = true; tk.carryC = true; }
    if (R.st > .7) { R.stage = 'walk'; R.st = 0; tk.plw = 0; }
  } else if (R.stage === 'walk') {
    // (a keeper walks back to his spot facing the pitch, the way he'll kick it)
    tk.faceTo = tk.gk ? R.face : null;
    if (seqGo(tk, R.px, R.py, R.kind === 'free')) { tk.x += (R.px - tk.x) * .5; tk.y += (R.py - tk.y) * .5; R.stage = R.kind === 'throw' ? 'ready' : 'place'; R.st = 0; if (R.kind === 'throw') { tk.carryC = false; seqReady(R); } }
  } else if (R.stage === 'place') {
    // bends, puts it down on the spot, straightens up
    tk.dvx = tk.dvy = 0; tk.faceTo = R.face;
    tk.plw = R.st < .4 ? ease(R.st / .4) : Math.max(0, 1 - ease((R.st - .55) / .35));
    if (R.st > .42 && tk.holding) { tk.holding = false; tk.carryC = false; b.owner = null; b.x = R.bx; b.y = R.by; b.vx = b.vy = b.vz = 0; b.placed = true; sfx('touch', .3); }
    if (R.st > .95) { tk.plw = 0; R.stage = 'back'; R.st = 0; const bk = R.kind === 'goalkick' ? 48 : 30; R.bkx = R.px - Math.cos(R.face) * bk; R.bky = R.py - Math.sin(R.face) * bk; }
  } else if (R.stage === 'back') {
    // a few steps back, still facing the ball, then a look up the pitch
    tk.faceTo = R.face;
    const dx = R.bkx - tk.x, dy = R.bky - tk.y, d = hyp(dx, dy);
    if (d > 2) { const sp = Math.min(82, d * 5); tk.dvx = dx / d * sp; tk.dvy = dy / d * sp; }
    else { tk.dvx = tk.dvy = 0; if (!R.lookT) R.lookT = R.st; if (R.hurt && R.hurt.state === 'hurt' && R.t < 12) return; if (R.st - R.lookT > (R.kind === 'goalkick' ? .45 : .12)) seqReady(R); }
  }
  // a loose ball (on the spot) stays put (let down the last few centimetres from his hands)
  if (b.placed && !b.owner) { b.x = R.bx; b.y = R.by; b.z = Math.max(0, b.z - 70 * dt); b.vx = b.vy = b.vz = 0; }
}
function seqReady(R) { R.stage = 'ready'; R.rt = 0; R.lookT = 0; const tk = R.taker; tk.plw = 0; tk.carryC = false; if (R.kind === 'throw') { tk.holding = true; S.ball.owner = tk; } }
// skip the goal-kick scene: everything goes straight to how it would have ended
function seqSkip() {
  const R = S.restart; if (!R || !R.cine || R.stage === 'ready' || R.stage === 'fetch' || R.stage === 'watch') return false;
  const tk = R.taker, b = S.ball, bk = 48;
  tk.holding = false; tk.carryC = false; tk.plw = 0; tk.hw = 0;
  b.owner = null; b.carry = null; b.x = R.bx; b.y = R.by; b.z = 0; b.vx = b.vy = b.vz = 0; b.placed = true; GL.lastBall = null;
  R.bkx = R.px - Math.cos(R.face) * bk; R.bky = R.py - Math.sin(R.face) * bk;
  tk.x = R.bkx; tk.y = R.bky; tk.vx = tk.vy = tk.dvx = tk.dvy = 0; tk.face = tk.yaw = R.face;
  R.skipped = true; seqReady(R); return true;
}
// the scripted ball: in a ball boy's hands, or on its way to the taker (homing on his hands, or rolled to his feet)
function carryTick(b, dt) {
  const C = b.carry;
  if (C.st === 'bb') { const h = bbHand(C.by); b.x = h[0]; b.y = h[1]; b.z = h[2]; return; }
  if (C.st !== 'fly') return;
  C.t += dt; const u = Math.min(1, C.t / C.T), p = C.to;
  if (C.roll) {
    const fx = p.x + Math.cos(p.face) * 9, fy = p.y + Math.sin(p.face) * 9, e = 1 - (1 - u) * (1 - u), z0 = C.from[2];
    const nx = lerp(C.from[0], fx, e), ny = lerp(C.from[1], fy, e);
    b.roll += hyp(nx - b.x, ny - b.y) * .16; b.x = nx; b.y = ny; b.z = Math.max(0, z0 * (1 - u * 4)) + (u > .2 && u < .5 ? 3 * Math.sin((u - .2) / .3 * Math.PI) : 0);
  } else {
    const R = p.rig, hx = R ? R.chest[0] + Math.cos(p.face) * 6 : p.x, hy = R ? R.chest[1] + Math.sin(p.face) * 6 : p.y, hz = R ? R.chest[2] - BR : 26;
    b.x = lerp(C.from[0], hx, u); b.y = lerp(C.from[1], hy, u); b.z = lerp(C.from[2], hz, u) + 4 * (26 + C.T * 40) * u * (1 - u);
  }
  if (u >= 1) C.st = 'done';
}
function startRestart(kind, ti, x, y) {
  const T = S.teams[ti], b = S.ball;
  for (const p of S.players) { p.charge = null; p.buffer = null; p.autoUntil = 0; p.wind = null; p.tap = null; if (p.ka) { p.ka.plan = null; p.ka.shot = null; } if (!p.dv) p.ik = null; }
  b.vx = b.vy = b.vz = 0; b.inNet = false; b.intended = null; b.z = 0; calm(b);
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
  for (const p of T.players) { if (p.gk) continue; const d = hyp(p.x - x, p.y - y) + (kind === 'throw' ? THR_TK[p.pos] || 0 : 0); if (d < bd) { bd = d; tk = p; } }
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
  S.restart = { kind, team: ti, taker: tk, px, py, bx: b.x, by: b.y, face, t: 0, rt: 0, stage: 'ready', aim: face, delay: kind === 'corner' ? (S.demo ? 2.6 : rnd(3.4, 4.2)) : S.demo ? .5 : rnd(.9, 1.4) };
  S.phase = 'restart';
  if (S.human === ti) setCtl(T, tk);
  if (!S.demo) { toast(kind === 'throw' ? 'Throw-in' : 'Corner'); sfx('whistle', .5); }
}
function goalScored(T) {
  const b = S.ball, PK = S.pk, sc = PK && b.last === PK.keeper && T.idx === PK.shootT ? PK.shooter : b.last, own = !!sc && sc.team !== T;   // (in off the keeper: still the taker's goal)
  if (PK) { if (PK.live) penOver(PK, 1.2); S.pk = null; }
  b.inNet = true; b.snagged = false; b.snag = 0; b.owner = null; b.intended = null; T.score++; S.stats.goals++; crowdEvent('goal', T.idx);
  S.goals.push({ t: T.idx, num: sc ? sc.num : 0, name: sc && sc.name, min: Math.max(1, Math.min(90, Math.ceil(S.clock / S.matchLen * 90))), own });
  S.phase = 'goal'; S.phaseT = S.demo ? 2.2 : 3.6;
  S.celebrate = { T, scorer: own ? null : sc, st: S.demo || goalMode === 'off' ? null : 'live', t: 0, at: S.now, kick: S.now - (sc && !own ? Math.min(sc.kT, sc.hdT, 3) : .9) };
  for (const p of S.players) { p.charge = null; p.buffer = null; p.autoUntil = 0; p.wind = null; p.tap = null; if (p.state === 'tackle') p.state = 'run'; if (p.ka) { p.ka.plan = null; p.ka.shot = null; } if (!p.dv) p.ik = null; }
  if (sc && !own) sc.celeb = { type: ['run', 'run', 'jump'][Math.floor(Math.random() * 3)], t: 0, tx: oppGoalX(T) - T.dir * 70, ty: sc.y < CY ? 40 : PH - 40, done: false };
  cam.shake = 9;
  if (!S.demo) { banner(own ? 'OWN GOAL!' : 'GOAL!', (sc ? who(sc) + ', ' : '') + scoreLine()); if (PK) penNoise(T.idx === S.human, PK.crit ? 1.2 : .9); else { sfx('goal'); crowdSay('goal', T.idx); } confetti(T); }
  updateHud();
}
const scoreLine = () => `${S.teams[0].d.c} ${S.teams[0].score} – ${S.teams[1].score} ${S.teams[1].d.c}`;
function endHalf() {
  for (const p of S.players) { p.charge = null; p.buffer = null; p.wind = null; p.tap = null; }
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
const CH_W = 5;   // the waist joint: this far up the spine from the hips the chest turns on its own
const FIG = { hipW: 3.4, shW: 6.2, thigh: 12.4, shin: 11.4, uarm: 8.6, farm: 7.8, torso: 15.4, neck: 2, headR: 5, foot: 6.2 };
const PK = ['pit', 'rol', 'minZ', 'thR', 'knR', 'abR', 'thL', 'knL', 'abL', 'aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL', 'hPit', 'bob', 'ptw', 'tw', 'shR', 'shL', 'spin', 'grR', 'grL', 'mth', 'hed', 'pkt', 'note', 'lip', 'hip', 'fold', 'ear', 'fac', 'toe', 'crs'];
// pit: lean forward / back   rol: roll to the side   minZ: lowest the hips may go
// th: thigh swing   kn: knee bend   ab: leg out to the side   aT / aA / aK: arm swing / out to the side / elbow bend   hPit: head nod
// spin: the whole body turned about its length (lying on his front, side or back)   grR / grL: both hands on that shin   mth: right hand at his mouth   hed: hands on his head   pkt: right hand at his chest pocket   note: hands together, writing   lip: right hand up in front of his chin, for a finger to his lips   hip: hands on his hips   fold: arms folded   ear: hands cupped to his ears   fac: hands over his face   toe: feet pointed back (kneeling)   crs: legs crossed, sitting
const mk = o => Object.assign({ pit: 0, rol: 0, minZ: 0, thR: 0, knR: .1, abR: .08, thL: 0, knL: .1, abL: .08, aTR: 0, aAR: .14, aKR: .12, aTL: 0, aAL: .14, aKL: .12, hPit: 0, bob: 0, ptw: 0, tw: 0, shR: 0, shL: 0, spin: 0, grR: 0, grL: 0, mth: 0, hed: 0, pkt: 0, note: 0, lip: 0, hip: 0, fold: 0, ear: 0, fac: 0, toe: 0, crs: 0 }, o);
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function blend(P, Q, w) { if (w > 0) { w = Math.min(1, w); for (const k of PK) P[k] += (Q[k] - P[k]) * w; } }
const vA = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vN = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vD = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const POSE = {
  tackle: mk({ pit: .5, thR: 1.35, knR: .12, abR: .05, thL: -.55, knL: 1.4, abL: .12, aTR: -.5, aAR: .8, aKR: .3, aTL: .7, aAL: .9, aKL: .4, hPit: -.4 }),
  // blocking a shot: one leg stretched out across it, down on the other, his arms tucked behind him
  block: mk({ pit: .22, minZ: 0, rol: -.2, thR: .3, knR: .06, abR: .95, thL: .55, knL: 1.05, abL: .12, aTR: -.55, aAR: .3, aKR: .85, aTL: -.55, aAL: .3, aKL: .85, hPit: -.1 }),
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
  // putting the ball down (or picking it up): a squat, one foot a little in front, both hands down to the ball
  place: mk({ pit: 1, thR: 2.2, knR: 1.62, abR: .3, thL: 1.8, knL: 2.02, abL: .2, aTR: 1.18, aAR: .04, aKR: .1, aTL: 1.18, aAL: .04, aKL: .1, hPit: -.2 }),
  // kneeling up on the way back to his feet after a dive
  kneel: mk({ pit: .22, thR: .05, knR: 1.75, abR: .12, thL: .05, knL: 1.75, abL: .12, aTR: .45, aAR: .35, aKR: .6, aTL: .45, aAL: .35, aKL: .6, hPit: .1 }),
  // a lunge: one leg stretched out to the ball, the other bent behind, arms out for balance
  reach: mk({ pit: .32, thR: .85, knR: .1, abR: .22, thL: -.4, knL: 1.25, abL: .12, aTR: -.4, aAR: .75, aKR: .3, aTL: .6, aAL: .9, aKL: .4, hPit: .3 })
};
// ----- the keeper's dives -----
// The flight's the same for all of them (keeperDive: a push, then gravity) and so is where his hands are going; what differs is what the rest of him does.
// All written for a dive to his right (the right leg's underneath) and flipped for the left. k: two poses, in full flight and once he's down (legs, how far
// he's arched and turned, the arm that isn't reaching); he goes into the first off the push and into the second as he lands.
// one: reaches with one hand, T the top one, B the bottom one   sh: that shoulder pushed up with it   roll: turns over onto his front as he skids
const DIVE = {
  // a low one close by: the leg under him gives way and he drops onto his side
  drop: { a: { thR: .6, knR: 1.6, thL: .25, knL: .75, abL: .16, pit: .24 }, b: { thR: .75, knR: 1.7, thL: .5, knL: 1.05, abL: .14, pit: .22 } },
  // flat out along the ground
  low:  { a: { thR: -.12, knR: .18, thL: .6, knL: 1.15, abL: .2, pit: .06 }, b: { thR: .05, knR: .35, thL: .55, knL: .95, abL: .16, pit: .16, spin: .25 }, roll: 1 },
  // waist high: the top knee drives up, the other leg trails
  mid:  { a: { thR: -.35, knR: .8, thL: .95, knL: 1.5, abL: .24, pit: .02 }, b: { thR: .15, knR: .65, thL: .6, knL: 1.1, abL: .16, pit: .16, spin: .15 } },
  // high, both hands: arched back, legs trailing together
  fly:  { a: { thR: -.4, knR: 1, thL: -.05, knL: .6, abL: .16, pit: -.1, spin: -.12 }, b: { thR: .2, knR: .75, thL: .5, knL: 1.05, abL: .16, pit: .14, spin: .1 } },
  // the top corner, with the top hand: it reaches further, and his chest opens up to the sky
  tip:  { a: { thR: -.55, knR: .95, thL: 1.1, knL: 1.4, abL: .28, pit: -.1, spin: -.4, aTR: .7, aAR: .5, aKR: .8 }, b: { thR: .15, knR: .85, thL: .7, knL: 1.2, abL: .18, pit: .12, aTR: 1.6, aAR: .4, aKR: .9 }, one: 'T', sh: 2.4, roll: 1 },
  // not far: a hop across with his knees tucked up, both hands
  hop:  { a: { thR: .55, knR: 1.35, thL: .75, knL: 1.5, abL: .22, pit: .1 }, b: { thR: .45, knR: 1.15, thL: .65, knL: 1.25, abL: .18, pit: .2 } },
  // he's late: one arm thrown out at it, legs anywhere
  late: { a: { thR: -.25, knR: .3, abR: .14, thL: .3, knL: .3, abL: .6, pit: .04, spin: .15, aTL: 1.5, aAL: .8, aKL: .5 }, b: { thR: .05, knR: .4, thL: .45, knL: .8, abL: .26, pit: .16, spin: .3, aTL: 1.7, aAL: .5, aKL: .8 }, one: 'B', sh: 2.4, roll: 1 },
  // gone the wrong way: a leg flung back at it
  leg:  { a: { thR: .2, knR: .35, thL: .1, knL: .06, abL: .85, pit: .12, aTL: 1.4, aAL: .9, aKL: .5 }, b: { thR: .3, knR: .75, thL: .35, knL: .5, abL: .4, pit: .18, aTL: 1.6, aAL: .5, aKL: .8 }, one: 'B' }
};
for (const k in DIVE) for (const q of ['a', 'b']) DIVE[k][q] = mk(Object.assign({ abR: .1, aTR: 3, aAR: .16, aKR: .1, aTL: 3, aAL: .16, aKL: .1 }, DIVE[k][q]));
let diveO = null;   // (tests: always this one)
// which one: how high, how far beyond a standing reach, and whether he can get there in time. (No dice: the same ball gets the same dive.)
function diveKind(k, P, gap, tc) {
  if (diveO) return diveO;
  const z = P.tz, late = gap / tc > KD.v * .9, d = Math.abs(P.ty * 12.9898 + z * 78.233) % 1;
  if (P.miss) return 'leg';
  if (z >= 44) return late || d < .5 ? 'tip' : 'fly';
  if (late && d < .55) return 'late';
  return gap < 9 ? z < 16 ? 'drop' : 'hop' : z < 18 ? 'low' : 'mid';
}
// ----- his moves off the line -----
// How each one looks, [seconds, pose], all to his right and flipped for the left. From how keepers are coached: the block (one knee driven down to close
// the gap, the other foot out, arms wide and low, chest up), the star (everything out at once, from very close), the smother (hands first at the feet,
// his body laid across behind them), the pounce (forwards onto a loose one, then curled up round it), the scoop (a knee down behind his hands), the
// high catch and the punch (off one foot, the other knee up to protect himself) and the sliding clearance.
const GSET = { pit: .28, hPit: -.18, thR: .4, knR: .85, abR: .24, thL: .4, knL: .85, abL: .24, aTR: .6, aAR: .5, aKR: .9, aTL: .6, aAL: .5, aKL: .9 }, GSTAND = { pit: .1, thR: .05, knR: .15, thL: .05, knL: .15, aTR: 1.05, aAR: -.05, aKR: 1.45, aTL: 1.05, aAL: -.05, aKL: 1.45 };
const GMP = {
  block: [[0, GSET],
    [.07, { pit: .32, hPit: -.15, thR: .75, knR: .95, abR: .5, thL: .35, knL: 1.3, abL: .3, aTR: .5, aAR: .85, aKR: .45, aTL: .5, aAL: .8, aKL: .45 }],
    [.16, { pit: .2, hPit: -.12, thR: 1.2, knR: 1.22, abR: .62, thL: .1, knL: 1.72, abL: .34, aTR: .42, aAR: 1.12, aKR: .14, aTL: .4, aAL: 1.02, aKL: .14, rol: .06 }],
    [.6, { pit: .24, hPit: -.12, thR: 1.24, knR: 1.3, abR: .6, thL: .08, knL: 1.78, abL: .34, aTR: .4, aAR: 1.02, aKR: .2, aTL: .38, aAL: .94, aKL: .2, rol: .05 }]],
  star: [[0, GSET],
    [.05, { pit: .16, hPit: -.12, thR: .5, knR: .6, abR: .65, thL: .4, knL: .9, abL: .5, aTR: .6, aAR: 1.1, aKR: .3, aTL: .6, aAL: 1.1, aKL: .3 }],
    [.12, { pit: .1, hPit: -.1, thR: .5, knR: .12, abR: 1.12, thL: .3, knL: .85, abL: .85, aTR: .55, aAR: 1.5, aKR: .05, aTL: .55, aAL: 1.42, aKL: .05, rol: .1 }],
    [.3, { pit: .22, hPit: -.1, thR: .72, knR: .2, abR: 1.05, thL: .15, knL: 1.8, abL: .55, aTR: .45, aAR: 1.3, aKR: .12, aTL: .45, aAL: 1.2, aKL: .15, rol: .12 }],
    [.7, { pit: .26, hPit: -.1, thR: .8, knR: .35, abR: .95, thL: .12, knL: 1.85, abL: .5, aTR: .42, aAR: 1.15, aKR: .2, aTL: .42, aAL: 1.05, aKL: .2, rol: .1 }]],
  smother: [[0, GSET],
    [.06, { pit: .82, rol: .22, hPit: -.45, thR: .55, knR: 1.35, abR: .5, thL: .1, knL: .6, abL: .2, aTR: 1.15, aAR: .4, aKR: .3, aTL: 1.15, aAL: .15, aKL: .35 }],
    [.15, { pit: .62, rol: .92, hPit: -.4, thR: .95, knR: 1.55, abR: .2, thL: -.05, knL: .3, abL: .34, aTR: 1.85, aAR: .3, aKR: .12, aTL: 1.85, aAL: .1, aKL: .16 }],
    [.25, { pit: .34, rol: 1.4, hPit: -.25, thR: .8, knR: 1.3, abR: .12, thL: .4, knL: .85, abL: .26, aTR: 2.05, aAR: .26, aKR: .16, aTL: 2, aAL: .1, aKL: .2 }],
    [.4, { pit: .26, rol: 1.47, hPit: -.1, thR: .7, knR: 1.2, abR: .1, thL: .5, knL: 1, abL: .18, aTR: 2.2, aAR: .28, aKR: .3, aTL: 2.1, aAL: .12, aKL: .35 }]],
  pounce: [[0, GSET],
    [.08, { pit: 1, hPit: -.6, thR: -.15, knR: .75, abR: .16, thL: .85, knL: 1.25, abL: .16, aTR: 1.45, aAR: .25, aKR: .15, aTL: 1.45, aAL: .25, aKL: .15 }],
    [.19, { pit: 1.4, hPit: -.6, thR: -.2, knR: .5, abR: .18, thL: .05, knL: .8, abL: .16, aTR: 1.9, aAR: .22, aKR: .2, aTL: 1.9, aAL: .22, aKL: .2 }],
    [.34, { pit: 1.46, hPit: -.1, thR: .2, knR: .8, abR: .16, thL: .1, knL: .7, abL: .14, aTR: 2.3, aAR: .16, aKR: .6, aTL: 2.3, aAL: .16, aKL: .6, spin: .1 }],
    [.62, { pit: 1.42, hPit: .5, thR: 1.05, knR: 1.6, abR: .12, thL: .8, knL: 1.45, abL: .1, aTR: 2.2, aAR: .12, aKR: .85, aTL: 2.2, aAL: .12, aKL: .85, spin: .3 }]],
  // (up off his front: knees under him, one foot, up)
  rise: [[0, { pit: 1.42, hPit: .3, thR: .9, knR: 1.6, thL: .7, knL: 1.45, aTR: 2.2, aAR: .12, aKR: .85, aTL: 2.2, aAL: .12, aKL: .85, spin: .25 }],
    [.28, { pit: 1.08, hPit: -.3, thR: .62, knR: 2.05, abR: .1, thL: 1.3, knL: 2.2, abL: .1, aTR: 1.75, aAR: .1, aKR: .75, aTL: 1.75, aAL: .1, aKL: .75, toe: .5 }],
    [.55, { pit: .62, hPit: -.25, thR: .72, knR: 1.95, abR: .08, thL: 1.72, knL: 1.62, abL: .1, aTR: 1, aAR: .15, aKR: 1.3, aTL: 1, aAL: .15, aKL: 1.3 }],
    [.8, { pit: .36, hPit: -.2, thR: .4, knR: 1.15, abR: .12, thL: .95, knL: 1, abL: .12, aTR: .9, aAR: .25, aKR: 1.2, aTL: .9, aAL: .25, aKL: 1.2 }],
    [1, GSET]],
  scoop: [[0, GSET],
    [.13, { pit: .98, hPit: -.1, thR: .5, knR: 2, abR: .42, thL: 1.75, knL: 1.7, abL: .1, aTR: 1.12, aAR: .05, aKR: .08, aTL: 1.12, aAL: .05, aKL: .08 }],
    [.28, { pit: .95, hPit: .1, thR: .5, knR: 2.02, abR: .42, thL: 1.72, knL: 1.7, abL: .1, aTR: 1.05, aAR: 0, aKR: .7, aTL: 1.05, aAL: 0, aKL: .7 }],
    [.48, { pit: .55, hPit: .2, thR: .6, knR: 1.75, abR: .3, thL: 1.45, knL: 1.45, abL: .1, aTR: 1.05, aAR: -.05, aKR: 1.45, aTL: 1.05, aAL: -.05, aKL: 1.45 }],
    [.8, GSTAND]],
  claim: [[0, { pit: .2, hPit: -.3, thR: .35, knR: .9, abR: .1, thL: .4, knL: .8, abL: .1, aTR: .9, aAR: .35, aKR: 1.2, aTL: .9, aAL: .35, aKL: 1.2 }],
    [.09, { pit: .02, hPit: -.38, thR: 1.1, knR: 1.35, abR: .1, thL: -.12, knL: .3, abL: .08, aTR: 2.2, aAR: .2, aKR: .8, aTL: 2.2, aAL: .2, aKL: .8 }],
    [.2, { pit: -.06, hPit: -.42, thR: 1.5, knR: 1.75, abR: .1, thL: -.28, knL: .12, abL: .08, aTR: 2.92, aAR: .1, aKR: .14, aTL: 2.92, aAL: .1, aKL: .14 }],
    [.6, { pit: -.04, hPit: -.35, thR: 1.3, knR: 1.6, abR: .1, thL: -.15, knL: .2, abL: .08, aTR: 2.85, aAR: .1, aKR: .2, aTL: 2.85, aAL: .1, aKL: .2 }]],
  punch: [[0, { pit: .2, hPit: -.3, thR: .35, knR: .9, abR: .1, thL: .4, knL: .8, abL: .1, aTR: .9, aAR: .1, aKR: 1.7, aTL: .9, aAL: .1, aKL: 1.7 }],
    [.1, { pit: -.08, hPit: -.4, thR: 1.15, knR: 1.4, abR: .1, thL: -.12, knL: .3, abL: .08, aTR: 1.55, aAR: -.3, aKR: 1.95, aTL: 1.55, aAL: -.3, aKL: 1.95 }],
    [.6, { pit: -.08, hPit: -.4, thR: 1.4, knR: 1.65, abR: .1, thL: -.25, knL: .15, abL: .08, aTR: 1.6, aAR: -.38, aKR: 1.95, aTL: 1.6, aAL: -.38, aKL: 1.95 }]],
  land: { pit: .26, hPit: -.1, thR: .62, knR: 1.15, abR: .16, thL: .5, knL: 1.05, abL: .16, aTR: .9, aAR: .3, aKR: 1.1, aTL: .9, aAL: .3, aKL: 1.1 },
  slidec: [[0, GSET],
    [.09, { pit: -.55, hPit: .35, thR: .95, knR: .45, abR: .3, thL: .75, knL: 1.6, abL: .2, aTR: .7, aAR: .9, aKR: .4, aTL: -.3, aAL: .8, aKL: .3 }],
    [.18, { pit: -1.1, hPit: .8, thR: .12, knR: .1, abR: .42, thL: .6, knL: 1.6, abL: .2, aTR: .7, aAR: 1.2, aKR: .3, aTL: -.5, aAL: .9, aKL: .15 }],
    [.32, { pit: -1.15, hPit: .85, thR: .22, knR: .08, abR: -.25, thL: .58, knL: 1.55, abL: .18, aTR: 1, aAR: 1.1, aKR: .3, aTL: -.5, aAL: .95, aKL: .15 }],
    [.5, { pit: -1.18, hPit: .95, thR: .05, knR: .15, abR: -.05, thL: .56, knL: 1.5, abL: .15, aTR: .5, aAR: 1.1, aKR: .3, aTL: .2, aAL: 1.05, aKL: .3 }]]
};
for (const k in GMP) { if (Array.isArray(GMP[k])) for (const q of GMP[k]) q[1] = mk(q[1]); else GMP[k] = mk(GMP[k]); }
const GSETP = mk(GSET);
function gmPose(p) {
  const G = p.gm, t = G.t, K = GMP[G.k]; let Q, lay = 0;
  if (G.k === 'block' || G.k === 'star') {
    Q = keyPose(K, G.rel ? Math.min(t, G.rel) : t);
    Q.big = ease(t / .13);
    if (G.rel) { const u = ease((t - G.rel) / .34); Q.big *= 1 - u; blend(Q, GSETP, u); Q.pit += .12 * Math.sin(Math.PI * u); }   // (a push off the back foot, chest over his knee)
  } else if (G.k === 'smother') {
    Q = keyPose(K, t); lay = ease((t - .1) / .13);
    // (by the time he starts to get up he's lying just as he does after a dive)
    if (t > .4) { const D = p.dv; p.dv = { at: S.now - 1, land: S.now - 1, z0: 7, vz: 0, ty: 0, tz: 4, tc: .2, k: 'low', tf: .3, v: 100, vi: 0, vl: 0 }; const E = diveQ(p); p.dv = D; blend(Q, diveSide(p) > 0 ? E : flipPose(E), p.holding ? ease((t - .4) / .3) : ease((t - .4) / .06)); }
  } else if (G.k === 'pounce') {
    const gone = G.rel ? t - G.rel : -1, n = p.holding ? .85 : .6; Q = keyPose(K, p.holding ? Math.min(t, .62) : Math.min(t, .34)); lay = ease((t - .12) / .1);
    if (gone >= 0) { const u = gone / n; blend(Q, keyPose(GMP.rise, u), ease(gone / .14)); lay *= 1 - ease((u - .06) / .26); }
  } else if (G.k === 'claim' || G.k === 'punch') {
    Q = keyPose(K, t); if (G.hit != null) { const u = ease((t - G.hit + .05) / .07); for (const s of ['R', 'L']) { Q['aT' + s] = lerp(Q['aT' + s], 2.35, u); Q['aK' + s] = lerp(Q['aK' + s], .06, u); } Q.pit += .18 * u; }
    else if (G.k === 'punch' && t > G.tc - .06) { const u = ease((t - G.tc + .06) / .08); for (const s of ['R', 'L']) { Q['aT' + s] = lerp(Q['aT' + s], 2.55, u); Q['aK' + s] = lerp(Q['aK' + s], .08, u); } }
    if (G.land) { const u = (t - G.land) / .26; blend(Q, GMP.land, ease(u / .35)); blend(Q, GSETP, ease((u - .4) / .6)); }
  } else { Q = keyPose(K, t); if (G.k === 'slidec') lay = ease((t - .06) / .12); }
  // it's in his gloves: in to his chest
  if (p.holding && G.k !== 'scoop') { const w = G.k === 'pounce' ? ease(((G.rel ? t - G.rel : 0) / .85 - .4) / .4) : ease((p.cT - (G.k === 'claim' ? .05 : 0)) / .22); for (const k of ['aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL']) Q[k] = lerp(Q[k], POSE.holdG[k], w); }
  if (G.side < 0) Q = flipPose(Q); if (lay) Q.lay = lay;
  // (a hand goes out to a low one: he leans that way with it)
  if (Q.big) { const b = p.ik ? p.ik.w * clamp(((p.ik.y - p.y) * Math.cos(p.yaw) - (p.ik.x - p.x) * Math.sin(p.yaw)) / 26, -1, 1) : 0; Q.rol += b * .42 * Q.big; Q.big = { w: Q.big, k: G.k, s: G.side }; }
  return Q;
}
// side: which way the body rolls (into the dive). The body leans out towards the ball (flat out for a low or middling one, at about 45 degrees for a
// high one); the arms stretch out along it (the reach is then fine-tuned to the ball). The harder he has to go, the bigger the push.
const diveSide = p => p.diveDir * (Math.cos(p.yaw) >= 0 ? 1 : -1);
const DDOWN = 1.47, DPUSH = { thR: -.35, knR: .04, abR: .3, thL: 1.05, knL: 1.45, abL: .16 }, DLEG = ['thR', 'knR', 'abR', 'thL', 'knL', 'abL'];
function diveQ(p) {
  const D = p.dv; if (!D) return Object.assign({}, POSE.dive);
  const V = DIVE[D.k] || DIVE.mid, t = S.now - D.at, tl = D.land ? S.now - D.land : 0, dn = D.land ? ease(tl / .22) : 0, take = ease(t / .14), hard = clamp((D.v - 90) / 110, 0, 1);
  const zp = keeperHipsAt(D.tz), lean = clamp(Math.atan2(KD.reach, D.tz - zp + BR), .75, 1.62), Q = mk({}), A = V.a, B = V.b;
  const air = ease((t - .07) / .15), L = k => lerp(lerp(lerp(DLOAD[k], DPUSH[k], ease(t / .07) * (.55 + .45 * hard)), A[k], air), B[k], dn);
  for (const k of DLEG) Q[k] = L(k);
  // (in the air his legs keep moving: the top one comes down again as he drops)
  if (!D.land && air > 0) { const u = clamp(t / (D.tf || .4), 0, 1); Q.thL += .16 * Math.sin(Math.PI * u) * air; Q.knR += .14 * (1 - u) * air; }
  // (he goes on turning as he drops, and comes down level: arm and shoulder, then his hip, then his legs)
  const t1 = Math.max(.14, D.tc), turn = ease((t - t1) / Math.max(.08, D.tf - t1));
  Q.rol = lerp(lerp(lerp(.25, lean, take), DDOWN + .1, turn), DDOWN, dn); Q.pit = lerp(lerp(.34, A.pit, take), B.pit, dn); Q.hPit = lerp(lerp(-.12, -.25 * p.diveH, take), -.1, dn);
  // he rolls on over his shoulder, onto his front, with what's left of his speed
  Q.spin = lerp(A.spin * take, B.spin + (V.roll ? .75 * clamp((D.vl || 0) / 200, 0, 1) * ease((tl - .05) / .3) : 0), dn);
  // a hard landing: he bounces, and it goes through him
  if (D.land) { const h = Math.min(1.5, D.vi * .0075) * Math.max(0, Math.sin(Math.PI * tl / .15)) * (tl < .15 ? 1 : 0); Q.bob = h; Q.knR += .16 * h; Q.knL += .2 * h; }
  for (const [K, one] of [['R', 'B'], ['L', 'T']]) {
    const mine = !V.one || V.one === one;
    // once down, the arms stay out along the grass beyond his head, elbows a little bent
    Q['aT' + K] = lerp(lerp(1, mine ? 3.02 : A['aT' + K], take), mine ? 2.87 : B['aT' + K], dn); Q['aA' + K] = lerp(lerp(.45, mine ? .16 : A['aA' + K], take), mine ? .28 : B['aA' + K], dn); Q['aK' + K] = lerp(lerp(.7, mine ? .1 : A['aK' + K], take), mine ? .55 : B['aK' + K], dn);
    if (mine && V.sh) Q['sh' + K] = V.sh * take * (1 - dn);
  }
  // he's got it: curled up round it
  if (p.holding && D.land) { const w = dn; Q.thR = lerp(Q.thR, .85, w); Q.knR = lerp(Q.knR, 1.4, w); Q.thL = lerp(Q.thL, 1.05, w); Q.knL = lerp(Q.knL, 1.55, w); Q.pit = lerp(Q.pit, .3, w); Q.hPit = lerp(Q.hPit, .4, w); Q.spin *= 1 - w; }
  return diveSide(p) > 0 ? Q : flipPose(Q);
}
// the push-off: he dips, steps out towards the ball with the near foot and gets his weight over it, hands on their way already
const DLOAD = { thR: .42, knR: 1.12, abR: .52, thL: .3, knL: .5, abL: .22 };
function loadLayer(p, P) {
  const K = p.ka, L = K && K.plan && K.plan.kind === 'dive' && K.plan.phase === 'load' ? K.plan : null; if (!L) return 0;
  const u = ease(L.lt / KD.load), Q = mk(Object.assign({}, DLOAD, { knR: lerp(.85, DLOAD.knR, u), abR: lerp(.25, DLOAD.abR, u), knL: lerp(.9, DLOAD.knL, u), pit: .34, rol: .25 * u, hPit: -.12, aTR: lerp(.6, 1, u), aAR: .45, aKR: lerp(1, .7, u), aTL: lerp(.6, 1, u), aAL: .45, aKL: lerp(1, .7, u) }));
  blend(P, L.dir * (Math.cos(p.yaw) >= 0 ? 1 : -1) > 0 ? Q : flipPose(Q), ease(L.lt / .03)); return 1;
}
// coming down: bits of grass, more for a harder one (its own dice)
function diveThud(p, D) {
  if (D.vl < 90) return; sfx('thud', .25 + .3 * clamp(D.vl / 220, 0, 1));
  for (let i = 0; i < 7; i++) PARTS.push({ kind: 'bit', x: p.x + (wR() - .5) * 14, y: p.y + p.diveDir * (wR() * 14 - 4), z: 1.5, vx: (wR() - .5) * 60, vy: p.diveDir * (20 + wR() * 90), vz: 45 + wR() * 75, life: .45, c: i % 2 ? PAL.turfShadow : PAL.turfStripe, s: 1.8 });
}
// getting up. quick: a hand down, the knee under him and he springs up   slow: beaten, he lies there, pushes himself up onto his knees, has a look at the
// grass, then gets up   ball: he's got it, no rush   d: how long   out: when he starts going back to standing (as a share of it)
// lay: from when to when his weight goes from his side onto the knee under him   on: when it goes on to his front foot   ft: from when his feet are planted   lo, hi: the hand underneath and the other one: where he puts it
// down (how far up from his hips, how far out in front), from when to when it's on its way there, and from when to when it comes off again
const DUP = {
  quick: { d: .6, out: .8, lay: [.04, .3], on: .6, lo: [17, 5, .02, .24, .46, .6], k: [
    [.32, { rol: .95, pit: .35, thR: .73, knR: 2.5, abR: .26, thL: 1.5, knL: 1.4, abL: -.18, aTR: .5, aAR: .5, aKR: .3, aTL: .8, aAL: .5, aKL: .7, hPit: -.25 }],
    [.58, { rol: .25, pit: .5, thR: .63, knR: 2.17, abR: .15, thL: 1.71, knL: 1.69, abL: .02, aTR: .4, aAR: .4, aKR: .3, aTL: .75, aAL: .45, aKL: .8, hPit: -.3 }],
    [.78, { rol: .05, pit: .42, thR: .26, knR: 1.43, abR: .1, thL: 1.23, knL: 1.31, abL: -.01, aTR: .5, aAR: .4, aKR: .6, aTL: .7, aAL: .4, aKL: .9, hPit: -.28 }],
    [.89, { pit: .35, rol: .03, thR: .57, knR: 1.33, abR: .13, thL: .77, knL: .78, abL: .06, aTR: .55, aAR: .4, aKR: .8, aTL: .65, aAL: .4, aKL: .95, hPit: -.24 }],
    [1, { pit: .28, thR: .4, knR: .9, abR: .2, thL: .5, knL: 1, abL: .2, aTR: .6, aAR: .4, aKR: 1, aTL: .6, aAL: .4, aKL: 1, hPit: -.2 }]] },
  slow: { d: 2.15, out: .812, lay: [.186, .316], ft: .763, on: .772, lo: [15, -8.5, .093, .205, .353, .428], hi: [14.5, 9.5, .121, .233, .335, .409], k: [
    [.149, { rol: DDOWN, spin: 1, pit: .06, thR: .1, knR: .4, thL: .25, knL: .6, abL: .15, aTR: 2.1, aAR: .5, aKR: 1.3, aTL: 1.9, aAL: .5, aKL: 1.2, hPit: .3 }],
    [.316, { rol: 1.33, spin: 1.35, pit: .08, thR: 1.22, knR: 2.07, abR: .11, thL: 1.09, knL: 1.84, abL: -.08, aTR: 1.5, aAR: .1, aKR: .05, aTL: 1.5, aAL: .1, aKL: .05, hPit: .35 }],
    [.391, { pit: .29, rol: .71, spin: .68, thR: .87, knR: 1.99, abR: .27, thL: .79, knL: 1.73, abL: -.24, aTR: .95, aAR: .06, aKR: .08, aTL: .95, aAL: .06, aKL: .08, hPit: .48, toe: .75 }],
    [.465, { rol: .08, pit: .5, thR: .94, knR: 2.13, abR: .09, thL: .9, knL: 2.08, abL: -.01, aTR: .4, aAR: .02, aKR: .12, aTL: .4, aAL: .02, aKL: .12, hPit: .62, toe: .75 }],
    [.633, { rol: 0, pit: .36, thR: .73, knR: 2.04, abR: .03, thL: .73, knL: 2.04, abL: .05, aTR: .3, aAR: .02, aKR: .2, aTL: .3, aAL: .02, aKL: .2, hPit: .55, toe: .75 }],
    [.702, { pit: .46, thR: .67, knR: 1.97, abR: 0, thL: 2, knL: 2.6, abL: .06, aTR: .4, aAR: -.04, aKR: .28, aTL: .6, aAL: .02, aKL: .25, hPit: .48, toe: .5 }],
    [.772, { pit: .55, thR: .62, knR: 2.02, abR: -.03, thL: 1.83, knL: 1.71, abL: .06, aTR: .5, aAR: -.1, aKR: .35, aTL: .9, aAL: .02, aKL: .3, hPit: .4 }],
    [.866, { pit: .41, thR: .4, knR: 1.49, abR: .01, thL: 1.25, knL: 1.26, abL: .07, aTR: .36, aAR: .02, aKR: .29, aTL: .62, aAL: .09, aKL: .26, hPit: .42 }],
    [.933, { pit: .31, thR: .42, knR: 1.28, abR: .03, thL: .78, knL: .84, abL: .07, aTR: .26, aAR: .11, aKR: .24, aTL: .41, aAL: .15, aKL: .23, hPit: .43 }],
    [1, { pit: .2, thR: .15, knR: .35, thL: .3, knL: .5, aTR: .15, aAR: .2, aKR: .2, aTL: .2, aAL: .2, aKL: .2, hPit: .45 }]] },
  ball: { d: .75, out: .82, lay: [.06, .34], on: .64, k: [
    [.36, { rol: .9, pit: .4, thR: .73, knR: 2.5, abR: .26, thL: 1.5, knL: 1.4, abL: -.18, hPit: .05 }],
    [.62, { rol: .2, pit: .48, thR: .63, knR: 2.17, abR: .15, thL: 1.71, knL: 1.69, abL: .02, hPit: -.1 }],
    [.81, { rol: .05, pit: .36, thR: .26, knR: 1.43, abR: .1, thL: 1.23, knL: 1.31, abL: -.01, hPit: -.1 }],
    [1, { pit: .22, thR: .3, knR: .7, thL: .4, knL: .8, hPit: -.1 }]] }
};
for (const k in DUP) for (const q of DUP[k].k) q[1] = mk(q[1]);
const dupOf = p => DUP[p.dv.up] || DUP.quick;
function diveUp(p, u) {
  if (!p.dv) return Object.assign({}, POSE.kneel);
  const R = diveSide(p) > 0, A = diveQ(p), Q = keyPose([[0, R ? A : flipPose(A)]].concat(dupOf(p).k), u);
  return R ? Q : flipPose(Q);
}
// the hands he pushes himself up with: put down on the grass, and they stay there till he lets go
function upHands(p, u) {
  const D = p.dv, U = dupOf(p), R = p.rig, lo = diveSide(p) > 0 ? 0 : 1; if (!R) return;
  if (!D.hp) { const l = hyp(R.u2[0], R.u2[1]) || 1; D.hp = [null, null]; D.hx = R.u2[0] / l; D.hy = R.u2[1] / l; }
  for (const [i, q] of [[lo, U.lo], [1 - lo, U.hi]]) if (q) {
    const H = D.hp[i] || (D.hp[i] = [0, 0, 1.9, 0]); if (u < q[3] || !H[0]) { H[0] = R.o[0] + D.hx * q[0] + p.team.dir * q[1]; H[1] = R.o[1] + D.hy * q[0]; }
    // (his arm's straight and he's still going up: that hand has done its bit)
    const A = R.arms[i].sh; if (!H[4] && u > q[3] && Math.hypot(H[0] - A[0], H[1] - A[1], H[2] - A[2]) > 16.4) H[4] = S.now;
    H[3] = ease((u - q[2]) / (q[3] - q[2])) * (1 - ease((u - q[4]) / (q[5] - q[4]))) * (H[4] ? 1 - ease((S.now - H[4]) / .16) : 1);
  }
}
// and whatever's carrying him, the knee and then the front foot, stays where it is too: it's his hips that move over it
function upOver(p, q, u) {
  const D = p.dv, w = D.w = 1 - (q.P.lay || 0), lo = diveSide(p) > 0 ? 0 : 1, at = () => [p.rig.legs[lo].knee, p.rig.legs[1 - lo].ank].map(v => [v[0], v[1]]), i = u < dupOf(p).on ? 0 : 1, a = at()[i], b = D.ct && D.ct[i];
  if (b && w > 0) { p.x += (b[0] - a[0]) * w; p.y += (b[1] - a[1]) * w; p.rig = rigOf(p, q.P, q.dF, q.dR); }
  D.ct = at();
}
// a standing save: low ones he gets down to (knees bent, weight forward), a step across leans him into it; the hands go to the ball
function saveLayer(p, P) {
  const K = p.ka, L = K && K.plan && K.plan.kind !== 'dive' ? K.plan : null; if (!L) return 0;
  const w = ease(L.t / .08), low = clamp((22 - L.tz) / 16, 0, 1), side = L.dir * (Math.cos(p.yaw) >= 0 ? 1 : -1), Q = Object.assign({}, P);
  Q.pit = lerp(.2, .62, low); Q.hPit = lerp(-.15, .4, low); Q.rol = L.kind === 'step' ? side * .18 : 0;
  for (const K2 of ['R', 'L']) { Q['th' + K2] = lerp(.25, .75, low); Q['kn' + K2] = lerp(.55, 1.45, low); Q['ab' + K2] = .2; }
  if (L.foot) { const N = side > 0 ? 'R' : 'L', F = side > 0 ? 'L' : 'R', u = ease(L.t / .11); Q['ab' + N] = lerp(.2, 1.05, u); Q['th' + N] = lerp(Q['th' + N], .3, u); Q['kn' + N] = lerp(Q['kn' + N], .08, u); Q['th' + F] = lerp(Q['th' + F], .75, u); Q['kn' + F] = lerp(Q['kn' + F], 1.75, u); Q.rol = side * -.1 * u; }
  blend(P, Q, w); return w;
}
const layerFor = (p, kind) => kind === 'slide' ? POSE.slide : kind === 'dive' ? diveQ(p) : p.fallUp ? POSE.up : POSE.down;
function setSt(p, st, dur) { p.state = st; p.stT = dur; p.stN = dur || 1; }

// ---------- falling, being hurt, getting up ----------
// Falls are a run of poses at set times, joined by one smooth curve per joint, so nothing stops dead at each pose. How he goes down depends on
// how he was hit: over the top of it (running, or hit from the front), legs swept out from the side, or feet taken from under him. They all
// come together on the ground: on his back or side holding that shin, rocking, then sitting up, onto a knee, hands on his thighs, and up.
// All written for the right leg being hurt, and flipped for the left.
function keyPose(K, t) {
  const n = K.length; if (t <= K[0][0]) return Object.assign({}, K[0][1]); if (t >= K[n - 1][0]) return Object.assign({}, K[n - 1][1]);
  let i = 0; while (t > K[i + 1][0]) i++;
  const [t1, A] = K[i], [t2, B] = K[i + 1], h = t2 - t1, x = (t - t1) / h, x2 = x * x, x3 = x2 * x, Q = {}, Z = K[i - 1], Y = K[i + 2];
  for (const k of PK) {
    const d = (B[k] - A[k]) / h, d0 = Z ? (A[k] - Z[1][k]) / (t1 - Z[0]) : 0, d1 = Y ? (Y[1][k] - B[k]) / (Y[0] - t2) : 0;
    // (the curve never swings past a pose: flat where it turns round, and never too steep)
    const m1 = d * d0 > 0 ? 2 * d * d0 / (d + d0) : 0, m2 = d * d1 > 0 ? 2 * d * d1 / (d + d1) : 0;
    Q[k] = (2 * x3 - 3 * x2 + 1) * A[k] + (x3 - 2 * x2 + x) * h * m1 + (3 * x2 - 2 * x3) * B[k] + (x3 - x2) * h * m2;
  }
  return Q;
}
function flipPose(Q) {
  mirrorPose(Q); let t = Q.shR; Q.shR = Q.shL; Q.shL = t; t = Q.grR; Q.grR = Q.grL; Q.grL = t;
  Q.spin = -Q.spin; Q.tw = -Q.tw; Q.ptw = -Q.ptw; return Q;
}
// a pose on the ground. L: how far the body is tipped over (0 sitting up straight, 1.5 flat out); s: rolled about its length (0 on his back, -1.6 on his left side)
const lying = (fam, L, s, o) => mk(Object.assign({}, o, fam === 'f' ? { pit: L, spin: Math.PI + s } : fam === 's' ? { rol: -L, spin: Math.PI / 2 + s } : { pit: -L, spin: s }));
const DROP = {
  // tripped: the caught leg is held back, the body goes on over it, hands out, chest, then he slides
  f: [
    [0, { pit: .22, thR: -.35, knR: .9, thL: .5, knL: .6, aTR: .7, aAR: .5, aKR: .8, aTL: .9, aAL: .5, aKL: .8, hPit: -.1 }],
    [.13, { pit: .62, thR: -.65, knR: 1.35, thL: .55, knL: .8, aTR: 1.5, aAR: .55, aKR: .55, aTL: 1.65, aAL: .5, aKL: .5, hPit: -.4 }],
    [.29, { pit: 1.08, thR: -.35, knR: 1.25, thL: .2, knL: 1, aTR: 1.85, aAR: .5, aKR: .35, aTL: 1.95, aAL: .45, aKL: .3, hPit: -.6 }],
    [.43, { pit: 1.36, thR: -.1, knR: .95, thL: 0, knL: .7, aTR: 1.7, aAR: .7, aKR: .95, aTL: 1.8, aAL: .65, aKL: .9, hPit: -.55 }],
    [.58, { pit: 1.47, thR: -.12, knR: 1.15, abR: .15, thL: -.1, knL: .75, abL: .15, aTR: 2.05, aAR: .8, aKR: .9, aTL: 2.2, aAL: .7, aKL: .75, hPit: -.3, spin: .12 }],
    [.78, { pit: 1.48, thR: .15, knR: .75, abR: .15, thL: -.05, knL: .3, abL: .15, aTR: 1.9, aAR: .7, aKR: 1.2, aTL: 2.4, aAL: .5, aKL: .6, hPit: .05, spin: .45 }]
  ],
  // swept from the side: both feet go one way, he goes the other, down onto his hip and shoulder with the under arm stretched out
  s: [
    [0, { rol: -.12, pit: .1, thR: .35, knR: .6, abR: .3, thL: .1, knL: .5, abL: -.15, aTR: .4, aAR: .8, aKR: .5, aTL: .4, aAL: .8, aKL: .5 }],
    [.13, { rol: -.5, pit: .12, thR: .45, knR: .7, abR: .5, thL: .25, knL: .6, abL: -.4, aTR: .5, aAR: 1.5, aKR: .4, aTL: .8, aAL: .95, aKL: .25, hPit: .1, tw: -.2 }],
    [.29, { rol: -1.05, pit: .1, thR: .7, knR: .85, abR: .55, thL: .35, knL: .55, abL: -.15, aTR: .7, aAR: 1.4, aKR: .5, aTL: 1.7, aAL: .5, aKL: .3, hPit: .25, tw: -.25 }],
    [.42, { rol: -1.42, pit: .02, thR: .95, knR: 1, abR: .5, thL: .3, knL: .5, abL: .05, aTR: 1.1, aAR: 1, aKR: .8, aTL: 2.3, aAL: .15, aKL: .4, hPit: .4, tw: -.15 }],
    [.58, { rol: -1.5, thR: .8, knR: 1.15, abR: .3, thL: .3, knL: .7, aTR: 1.15, aAR: .4, aKR: 1, aTL: 2.4, aAL: .08, aKL: .7, hPit: .25, spin: .05 }],
    [.78, { rol: -1.5, thR: .95, knR: 1.25, abR: .2, thL: .3, knL: .6, aTR: 1, aAR: .3, aKR: 1.1, aTL: 2.1, aAL: .08, aKL: 1.1, hPit: .3, spin: .2 }]
  ],
  // feet taken from under him: they fly up in front, he sits down hard, then his back and his head follow
  b: [
    [0, { pit: -.12, thR: .7, knR: .35, thL: .35, knL: .5, aTR: .7, aAR: .8, aKR: .5, aTL: .6, aAL: .8, aKL: .5, hPit: .1 }],
    [.13, { pit: -.42, thR: 1.35, knR: .4, thL: .8, knL: .6, aTR: 1.2, aAR: 1.1, aKR: .4, aTL: 1, aAL: 1.15, aKL: .4, hPit: .4 }],
    [.28, { pit: -.8, thR: 1.6, knR: .55, thL: 1.2, knL: .7, aTR: .3, aAR: .9, aKR: .3, aTL: .2, aAL: .9, aKL: .3, hPit: .6 }],
    [.42, { pit: -1.22, thR: 1.35, knR: .7, thL: .95, knL: .75, aTR: .35, aAR: .95, aKR: .3, aTL: .35, aAL: .95, aKL: .3, hPit: .7 }],
    [.58, { pit: -1.47, thR: 1.2, knR: 1.1, thL: .7, knL: .9, aTR: .6, aAR: .9, aKR: .6, aTL: .4, aAL: 1, aKL: .4, hPit: .25 }],
    [.78, { pit: -1.48, thR: 1.35, knR: 1.6, thL: .4, knL: .7, aTR: .9, aAR: .5, aKR: .9, aTL: .6, aAL: .7, aKL: .7, hPit: .35, spin: -.2 }]
  ]
};
// holding it, on the ground, then up. k stretches the time on the ground
function hurtKeys(fam, k) {
  const g = (L, s, o) => lying(fam, L, s, o), K = DROP[fam].map(([t, o]) => [t, mk(o)]), A = { aTR: .9, aAR: .15, aKR: .8, aTL: .9, aAL: .15, aKL: .8 };
  const add = (dt, Q) => K.push([K[K.length - 1][0] + dt, Q]);
  add(.36, g(1.48, -1.25, Object.assign({}, A, { thR: 1.35, knR: 1.75, thL: .35, knL: .6, hPit: .35, grR: .75 })));
  add(.4 * k, g(1.45, -1.5, Object.assign({}, A, { thR: 1.75, knR: 2.05, thL: .55, knL: .9, hPit: .6, grR: 1 })));
  add(.5 * k, g(1.48, -1, Object.assign({}, A, { thR: 1.6, knR: 1.95, thL: .25, knL: .45, hPit: -.4, grR: 1 })));
  add(.5 * k, g(1.45, -1.4, Object.assign({}, A, { thR: 1.8, knR: 2.1, thL: .5, knL: 1, hPit: .5, grR: 1 })));
  add(.55 * k, g(1.45, -.75, Object.assign({}, A, { thR: 1.65, knR: 1.9, thL: .4, knL: .7, hPit: .1, grR: 1 })));
  // sits up, one hand behind him, then looks at it and rubs it
  add(.5, g(.95, -.25, { thR: 1.7, knR: 1.75, thL: 1.05, knL: .8, aTR: .9, aAR: .2, aKR: .8, aTL: -.35, aAL: .45, aKL: .15, hPit: .45, grR: .25 }));
  add(.42, g(.3, 0, { thR: 1.95, knR: 1.75, thL: 1.5, knL: .55, aTR: .9, aAR: .1, aKR: .5, aTL: .9, aAL: .1, aKL: .5, hPit: .5, grR: 1 }));
  add(.55, g(.22, 0, { thR: 2, knR: 1.8, thL: 1.5, knL: .6, aTR: .9, aAR: .1, aKR: .5, aTL: .9, aAL: .1, aKL: .5, hPit: .25, grR: 1 }));
  return riseKeys(K, g, add);
}
function riseKeys(K, g, add) {
  // the good foot under him, a hand down, onto the other knee; then hands on his thighs for a breath; then up
  add(.42, g(-.35, 0, { thR: .5, knR: 1.8, thL: 1.75, knL: 1.6, abL: .2, aTR: .55, aAR: .35, aKR: .1, aTL: .9, aAL: .15, aKL: .7, hPit: .2 }));
  add(.38, g(-.62, 0, { thR: .4, knR: .6, thL: 1.4, knL: 1.1, abL: .15, aTR: .7, aAR: .3, aKR: .3, aTL: .85, aAL: .12, aKL: .3, hPit: 0 }));
  add(.4, g(-.8, 0, { thR: 1.12, knR: .5, abR: .16, thL: 1.02, knL: .42, abL: .16, aTR: .72, aAR: .1, aKR: .15, aTL: .72, aAL: .1, aKL: .15, hPit: .25 }));
  add(.5, g(-.74, 0, { thR: 1.05, knR: .5, abR: .16, thL: .96, knL: .42, abL: .16, aTR: .68, aAR: .1, aKR: .15, aTL: .68, aAL: .1, aKL: .15, hPit: -.1 }));
  add(.5, g(-.06, 0, { thR: .12, knR: .25, thL: 0, knL: .1, aTR: .05, aAR: .18, aKR: .2, aTL: .05, aAL: .18, aKL: .2, hPit: .1 }));
  return K;
}
// a fair one: down and straight back up (it has to fit the 1.4 s he's always been out of the game for)
function quickKeys(fam) {
  const K = DROP[fam].map(([t, o]) => [t * .8, mk(o)]);
  if (fam === 'f') K.push([.86, mk({ pit: 1.12, thR: .45, knR: 1.5, thL: 1.5, knL: 2, aTR: 1.35, aAR: .35, aKR: .15, aTL: 1.35, aAL: .35, aKL: .15, hPit: -.5 })], [1.12, mk({ pit: .72, thR: .75, knR: 1.45, thL: 1.95, knL: 1.5, aTR: .75, aAR: .3, aKR: .3, aTL: .8, aAL: .25, aKL: .5, hPit: -.35 })], [1.4, mk({ pit: .08 })]);
  else { const g = (L, s, o) => lying(fam, L, s, o);
    K.push([.86, g(.7, -.25, { thR: 1.5, knR: 1.6, thL: 1.5, knL: 1.7, aTR: .8, aAR: .3, aKR: .6, aTL: -.4, aAL: .5, aKL: .1, hPit: .3 })], [1.12, g(-.5, 0, { thR: .6, knR: 1.6, thL: 1.75, knL: 1.5, aTR: .6, aAR: .3, aKR: .4, aTL: .8, aAL: .2, aKL: .6, hPit: 0 })], [1.4, g(-.08, 0, {})]); }
  return K;
}
// p has just been hit by a slide going direction a; (ox, oy): from the slider to him
function startFall(q, a, ox, oy, hurt) {
  const rel = angDiff(q.face, a), c = Math.cos(rel), n = Math.sin(rel), sp = hyp(q.vx, q.vy);
  const fam = Math.abs(n) > .72 ? 's' : c > 0 && sp < 85 ? 'b' : 'f';
  // swept to his right he falls to his left with the right leg on top; otherwise it's the leg nearer the slider
  const side = fam === 's' ? n > 0 : ox * -Math.sin(q.face) + oy * Math.cos(q.face) < 0;
  const F = q.fl = { fam, flip: !side, hurt, t: 0, yaw: q.yaw, K: null, len: 1.4 };
  F.K = hurt ? hurtKeys(fam, rnd(.8, 1.2)) : quickKeys(fam); F.len = F.K[F.K.length - 1][0];
  // which way he's facing once he's up: he sat up facing his own feet
  F.off = fam === 'f' ? (hurt ? Math.PI : 0) : fam === 's' ? (F.flip ? -1 : 1) * Math.PI / 2 : 0;
}
function fallPose(p) {
  const F = p.fl, Q = keyPose(F.K, F.t);
  // the pain: he rocks a little while he's holding it
  if (F.hurt && Q.grR > .5) { const w = (Q.grR - .5) * 2, m = Math.abs(Q.pit) + Math.abs(Q.rol) > 1.2 ? 1 : .35; Q.spin += w * m * .07 * Math.sin(F.t * 7.3); Q.thR += w * .05 * Math.sin(F.t * 5.1); Q.hPit += w * m * .1 * Math.sin(F.t * 4.3 + 1); }
  return F.flip ? flipPose(Q) : Q;
}
// back on his feet: the way he was facing on the ground carries over into the way he's standing
function fallDone(p) {
  const F = p.fl; if (!F) return;
  const y = F.yaw + F.off; p.fl = null; p.yo = 0;
  if (F.hurt) { p.face = y; p.limp = 5; p.limpK = F.flip ? 'L' : 'R'; } else p.yo = angDiff(p.face, y);
}
// up from a slide with the whistle gone: onto his hip, a hand down, a knee, and up
const SLIDE_UP = [
  [0, mk({ pit: -1.2, minZ: 5.4, thR: 0, knR: .12, abR: .05, thL: .55, knL: 1.5, abL: .15, aTR: .5, aAR: 1.1, aKR: .3, aTL: .5, aAL: 1.1, aKL: .3, hPit: 1 })],
  [.3, mk({ pit: -.62, minZ: 3.4, thR: .9, knR: .7, abR: .1, thL: 1.2, knL: 1.95, abL: .3, aTR: .3, aAR: .5, aKR: .4, aTL: -.45, aAL: .5, aKL: .1, hPit: .5 })],
  [.62, mk({ pit: .3, thR: 1.65, knR: 1.5, abR: .12, thL: .5, knL: 1.9, abL: .15, aTR: .9, aAR: .15, aKR: .7, aTL: .35, aAL: .4, aKL: .1, hPit: -.1 })],
  [.86, mk({ pit: .45, thR: 1, knR: .75, thL: .3, knL: .55, aTR: .7, aAR: .2, aKR: .3, aTL: .4, aAL: .3, aKL: .3, hPit: -.2 })],
  [1.05, mk({ pit: .02 })]
];
// a limp for a few seconds after: a shorter, stiffer step on that leg, and the body dips over it
function limpLayer(p, P) {
  const w = Math.min(1, p.limp / 2), K = p.limpK || 'R', O = K === 'R' ? 'L' : 'R', m = Math.min(1, p.mv * 2.2), s = Math.sin(p.ph + (K === 'R' ? 0 : Math.PI));
  P['th' + K] *= 1 - .4 * w; P['kn' + K] = lerp(P['kn' + K], .22, .45 * w); P['th' + O] *= 1 - .12 * w;
  P.rol += (K === 'R' ? 1 : -1) * w * m * (.05 + .07 * s); P.pit += w * (.05 + .05 * m); P.hPit += .2 * w * (1 - m);
}
// ---------- what they do with their hands about it (arms, head and back only: the legs carry on) ----------
function reactLayer(p, P) {
  const E = p.re; if (!E || E.t <= 0) return;
  const t = E.t, w = ease(t / .24) * (1 - ease((t - E.dur + .35) / .35)), Q = Object.assign({}, P), n = Math.sin(t * 8.5), sl = Math.sin(t * 3.1);
  if (E.k === 'protest') Object.assign(Q, { pit: P.pit - .04 + .05 * n, hPit: -.12 + .08 * n, aTR: .62 + .16 * n, aAR: .62, aKR: .95 + .1 * n, aTL: .62 + .16 * n, aAL: .62, aKL: .95 + .1 * n, shR: 1.1, shL: 1.1 });
  else if (E.k === 'innocent') Object.assign(Q, { pit: P.pit - .1, hPit: .05, aTR: .85 + .05 * sl, aAR: .55, aKR: 1.75, aTL: .85 - .05 * sl, aAL: .55, aKL: 1.75, shR: .6, shL: .6, rol: P.rol + .03 * sl });
  else if (E.k === 'sorry') Object.assign(Q, { pit: P.pit + .06, hPit: .25, aTR: 1.55 + .06 * sl, aAR: .3, aKR: 1.05, aTL: .15, aAL: .2, aKL: .3 });
  else if (E.k === 'head') Object.assign(Q, { pit: P.pit - .06, hPit: .2 + .1 * sl, hed: 1, aTR: 2, aAR: .9, aKR: 1.9, aTL: 2, aAL: .9, aKL: 1.9 });
  else if (E.k === 'appeal') Object.assign(Q, { pit: P.pit + .05, hPit: -.1, aTR: 1.45 + .12 * n, aAR: .3, aKR: .25, aTL: .55 + .1 * n, aAL: .6, aKL: .9, tw: -.15 });
  else if (E.k === 'whistle') Object.assign(Q, { hPit: -.05, mth: 1, aTR: 1.1, aAR: .3, aKR: 1.9, aTL: .1, aAL: .2, aKL: .3 });
  else if (E.k === 'point') Object.assign(Q, { pit: P.pit - .03, hPit: 0 });
  blend(P, Q, w);
}
function reTick(p, dt) { const A = p.act; if (A) { A.t += dt; if (A.t > A.dur) p.act = null; } const E = p.re; if (E) { E.t += dt; if (E.t > E.dur) p.re = null; } if (p.limp > 0 && p.state === 'run') p.limp = Math.max(0, p.limp - dt); if (p.fl) p.fl.t += dt; if (p.yo) { p.yo *= Math.exp(-6 * dt); if (Math.abs(p.yo) < .01) p.yo = 0; } }

// ----- the ref's and the player's side of a booking: arms, head and back, one smooth curve each (the legs just stand, or walk) -----
const HANDS = (() => {
  const N = o => mk(Object.assign({ aAR: .2, aAL: .2 }, o)), two = (t, a, k, o) => N(Object.assign({ aTR: t, aAR: a, aKR: k, aTL: t, aAL: a, aKL: k }, o));
  const pkt = N({ pkt: 1, aTR: .6, aAR: 0, aKR: 2, hPit: .3 }), up = o => N(Object.assign({ aTR: 2.92, aAR: .1, aKR: .06, hPit: -.08, pit: -.02, shR: 1.2 }, o)), wag = N({ aTR: 1.2, aAR: .2, aKR: 1.45, pit: .1, hPit: .08 });
  const note = o => two(.55, 0, 1.5, Object.assign({ note: 1, hPit: .55, pit: .04 }, o)), cross = two(.85, -.3, .8, { pit: .05 }), wide = two(.8, 1, .3, { pit: .02 });
  const plead = two(.6, .6, 1, { shR: 1.2, shL: 1.2, hPit: -.12 }), hed = o => two(2, .9, 1.9, Object.assign({ hed: 1, hPit: .1 }, o)), recoil = two(.85, .95, .5, { pit: -.17, hPit: -.5 }), drop = two(.06, .16, .1, { pit: .14, hPit: .6 });
  const fist = o => N(Object.assign({ aTR: 2.98, aAR: .12, aKR: .06, shR: 1.4, aTL: .35, aAL: .4, aKL: 1.9, pit: -.1, hPit: -.42 }, o)), hush = o => N(Object.assign({ lip: 1, aTR: .9, aAR: .1, aKR: 2.1, aTL: .12, aAL: .3, aKL: .25, pit: -.05, hPit: -.08 }, o));
  return {
    pen: {
      breath: [[0, N({})], [.5, N({ pit: -.07, hPit: -.2, shR: 1.5, shL: 1.5, aAR: .3, aAL: .3 })], [.85, N({ pit: -.07, hPit: -.2, shR: 1.6, shL: 1.6, aAR: .3, aAL: .3 })], [1.5, N({ pit: .06, hPit: .1, aTR: .12, aTL: .12, aKR: .2, aKL: .2 })], [1.9, N({})]],
      miss: [[0, N({})], [.3, recoil], [.75, hed({ pit: -.08, hPit: -.15 })], [1.5, hed({ pit: .1, hPit: .45 })], [2.1, drop], [2.6, drop]],
      // coiled up, both fists into the air, three pumps, then arms out and chest out at the crowd
      roar: [[0, N({})], [.22, two(.45, .35, 2.1, { pit: .24, hPit: .3 })], [.46, two(2.3, .62, .5, { pit: -.12, hPit: -.38 })], [.7, two(1.9, .5, 1.75, { pit: .02, hPit: -.2 })], [.9, two(2.3, .62, .5, { pit: -.12, hPit: -.38 })], [1.12, two(1.9, .5, 1.75, { pit: .02, hPit: -.2 })], [1.32, two(2.3, .62, .5, { pit: -.12, hPit: -.38 })], [1.62, two(.9, .95, 1.25, { pit: -.14, hPit: -.34 })], [2.4, two(.85, 1, 1.15, { pit: -.16, hPit: -.38 })], [2.7, N({})]],
      // down into it, then one fist thrown at the sky and held there
      sky: [[0, N({})], [.2, N({ aTR: -.5, aAR: .3, aKR: 1.7, aTL: .5, aAL: .4, aKL: 1.6, pit: .28, hPit: .25 })], [.42, fist({})], [1.1, fist({ pit: -.12 })], [1.9, fist({ hPit: -.3 })], [2.3, N({ aTR: 1.2, aAR: .4, aKR: 1.5, hPit: -.1 })], [2.6, N({})]],
      // the same with everything he's got: up, down, and up again
      big: [[0, N({})], [.2, N({ aTR: -.5, aAR: .3, aKR: 1.7, aTL: .5, aAL: .4, aKL: 1.6, pit: .32, hPit: .25 })], [.42, fist({ pit: -.14 })], [1, fist({ pit: -.12 })], [1.22, N({ aTR: .5, aAR: .4, aKR: 2, aTL: .5, aAL: .4, aKL: 1.8, pit: .34, hPit: .3 })], [1.46, fist({ pit: -.16 })], [2.7, fist({ pit: -.14, hPit: -.34 })], [3.1, N({})]],
      // a finger to his lips, taking his time about it, then arms out to soak it up
      shush: [[0, N({})], [.35, two(.4, .45, .5, { pit: -.08, hPit: -.15 })], [.8, hush({})], [1.7, hush({ hPit: -.02, tw: .12 })], [2.5, hush({ hPit: -.12, tw: -.06 })], [2.95, two(.8, .8, .7, { pit: -.08, hPit: -.2 })], [3.3, two(.9, 1.25, .3, { pit: -.16, hPit: -.34 })], [4, two(.85, 1.2, .35, { pit: -.16, hPit: -.36 })], [4.3, N({})]],
      fist: [[0, N({})], [.25, N({ aTR: 1.1, aAR: .3, aKR: 1.5, pit: .06 })], [.42, N({ aTR: .7, aAR: .35, aKR: 2, pit: .12, hPit: .15 })], [.7, N({ aTR: .75, aAR: .35, aKR: 1.95, pit: .08, hPit: .1 })], [1.1, N({})]]
    },
    ref: {
      call: [[0, N({})], [.3, N({ aTR: 1.35, aAR: .2, aKR: .3 })], [.6, N({ aTR: 1.05, aAR: .15, aKR: 1.5 })], [.85, N({ aTR: 1.35, aAR: .2, aKR: .4 })], [1.12, N({ aTR: 1.05, aAR: .15, aKR: 1.5 })], [1.5, N({})]],
      warn: [[0, N({})], [.45, wag], [2.1, wag], [2.5, cross], [2.85, wide], [3.15, cross], [3.5, wide], [3.8, wide], [4.3, N({})]],
      yellow: [[0, N({})], [.35, N({ hPit: .1 })], [.75, pkt], [1.05, pkt], [1.4, up()], [3.05, up()], [3.45, pkt], [3.65, pkt], [4, note()], [4.5, note({ hPit: .5 })], [4.95, note()], [5.3, N({})]],
      red: [[0, N({})], [.35, N({ hPit: .1 })], [.75, pkt], [1.05, pkt], [1.4, up()], [2.6, up()], [3, pkt], [3.35, pkt], [3.72, up()], [4.3, up()], [4.65, up({ aTL: 1.4, aAL: .95, aKL: .08 })], [5.5, up({ aTL: 1.4, aAL: .95, aKL: .08 })], [5.95, pkt], [6.15, pkt], [6.6, N({})]]
    },
    man: {
      warn: [[0, N({})], [.35, plead], [1.3, plead], [1.75, two(.25, .5, .5, { hPit: .15 })], [2.5, N({ hPit: .4 })], [3.1, N({ aTR: .85, aAR: .3, aKR: 1.5, hPit: .2 })], [3.7, N({ aTR: .85, aAR: .3, aKR: 1.5, hPit: .05 })], [4.3, N({})]],
      yellow: [[0, N({})], [.35, plead], [1.3, plead], [1.7, recoil], [2.15, hed({ pit: -.05 })], [3.1, hed({ hPit: .4 })], [3.5, two(.15, .4, .2, { pit: .12, hPit: .5 })], [4.4, N({ hPit: .4 })], [5.2, N({})]],
      red: [[0, N({})], [.35, plead], [1.3, plead], [1.7, recoil], [2.15, hed()], [2.7, hed({ hPit: .35 })], [3.1, two(1, -.12, 1.25, { pit: .12, hPit: -.15 })], [3.65, two(1.05, -.12, 1.2, { pit: .14, hPit: -.2 })], [4, recoil], [4.45, hed({ pit: .1, hPit: .5 })], [5.2, hed({ pit: .14, hPit: .6 })], [5.65, drop], [6.6, drop]]
    }
  };
})();
const REF_ACT = HANDS.ref, MAN_ACT = HANDS.man, ACT_K = ['pit', 'hPit', 'aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL', 'shR', 'shL', 'tw', 'mth', 'hed', 'pkt', 'note', 'lip', 'hip', 'fold', 'ear', 'fac'];
const actW = p => p.act ? ease(p.act.t / .25) * (1 - ease((p.act.t - p.act.dur + .25) / .25)) : 0;
function actLayer(p, P) {
  const A = p.act; if (!A) return;
  const Q = keyPose(A.K, A.t), t = A.t, w = actW(p);
  // the finger going from side to side; and nobody stands quite still
  if (A.k === 'warn' && t > .4 && t < 2.2) { const u = ease((t - .4) / .2) * (1 - ease((t - 2) / .2)); Q.aAR += u * .3 * Math.sin(t * 11); Q.pit += u * .05 * Math.sin(t * 5.5); Q.hPit += u * .08 * Math.sin(t * 5.5); }
  Q.pit += .015 * Math.sin(t * 2.1); Q.hPit += .03 * Math.sin(t * 1.7);
  for (const k of ACT_K) P[k] += (Q[k] - P[k]) * w;
}
// ---------- the referee ----------
// He has the players' body and movements but he isn't one of them: nobody sees him, the ball never touches him, and he never uses the game's
// random numbers, so a match goes exactly the way it would without him. He keeps up with play a little behind it and to the inside.
function makeRef() {
  const seed = (S.teams[0].ti * 31 + S.teams[1].ti * 7 + 5) >>> 0, rng = seeded(seed); rng(); rng();
  const T = { idx: -1, dir: 1, sk: SKILL.team, players: [], d: { c: 'REF', gk: KIT.ink }, kit: { shirt: KIT.ink, shorts: KIT.ink, socks: KIT.ink, trim: KIT.white, pat: 0, gk: KIT.ink } };
  const W = makePlayer(T, 99, { r: 'REF', p: 'REF', n: '', x: 0, y: 0 }, rng, 1);
  W.ref = true; W.st = { foot: 'R', ht: 1.82, wf: 3 }; W.hair = KIT.ink; W.blink = 1e9; W.fl = W.re = W.pnt = null; W.limp = W.yo = 0; W.go = false;
  return W;
}
function placeRef(x, y, f) { const W = S.ref; if (W) { placePlayer(W, x, y, f); W.pnt = null; W.go = false; } }
function refTick(dt) {
  const W = S.ref, b = S.ball; if (!W || !b) return;
  const R = S.phase === 'restart' ? S.restart : null, free = R && R.kind === 'free';
  let tx = W.x, ty = W.y, top = SPRINT * .97, near = 45, look = b;
  if (S.phase === 'play' || R && !free) {
    const D = b.owner ? b.owner.team : S.teams[S.possTeam] || S.teams[0], bx = clamp(b.x + clamp(b.vx * .45, -170, 170), 0, PW), by = clamp(b.y + clamp(b.vy * .45, -120, 120), 0, PH);
    W.sy = W.sy || 1; if (Math.abs(by - CY) > 120) W.sy = by < CY ? 1 : -1;
    let a = toA(D, bx) - 175, y = by + W.sy * 165;
    if (R && R.kind === 'goalkick') { a = 760; y = CY + W.sy * 200; }
    else if (R && R.kind === 'corner') { a = PW - BOX_D + 60; y = CY - Math.sign(R.by - CY) * 190; }
    tx = fromA(D, clamp(a, 330, PW - 330)); ty = clamp(y, 150, PH - 150); near = W.go ? 40 : 95;
  } else if (free) {
    const dir = S.teams[R.team].dir;
    if (R.stage === 'book') { const B = R.bk; tx = B.x + B.s * 38; ty = B.y; near = 3; top = 115; look = B.p; }
    else if (['hurt', 'go'].includes(R.stage) && R.t < 4.2) {
      // over to it, and stops a couple of metres short: the side he came from, and beyond them, so he's never between them and the camera
      R.sx = R.sx || Math.sign(W.x - R.hx) || 1; look = { x: R.hx, y: R.hy };
      if (R.t < .25) { tx = W.x; ty = W.y; } else { tx = R.hurt.x + R.sx * 62; ty = Math.max(20, R.hurt.y - 62); near = 10; }
      if (!W.whis && R.t > .2) { W.whis = R; W.re = { k: 'whistle', t: 0, dur: 1.05 }; }
      // then the arm out: which way it's going
      if (R.t > 1.35) { const k = R.t < 3.3 ? 1 : 0; W.pnt = W.pnt || { a: 0, w: 0 }; W.pnt.a = R.pen ? Math.atan2(R.by - W.y, R.bx - W.x) : dir === 1 ? 0 : Math.PI; W.pnt.to = k; }
    } else { tx = R.bx - dir * 70; ty = R.by + (R.by > CY ? -1 : 1) * 175; top = 120; near = 14; if (W.pnt) W.pnt.to = 0; }
  } else if (S.phase === 'goal' || S.phase === 'half' || S.phase === 'ft') { tx = CX; ty = CY + 120; top = 110; near = 60; }
  if (S.pens && S.pens.end && S.pens.end.ref && (S.phase === 'pens' || S.phase === 'full')) { const r = S.pens.end.ref; tx = r.x; ty = r.y; top = 130; near = 5; look = r.look; }
  if (!free) W.whis = null;
  if (W.pnt) { W.pnt.w += ((W.pnt.to || 0) - W.pnt.w) * Math.min(1, 9 * dt); if (!W.pnt.to && W.pnt.w < .01) W.pnt = null; }
  let dx = tx - W.x, dy = ty - W.y, d = hyp(dx, dy), dvx = 0, dvy = 0;
  if (d > near) { W.go = true; const sp = Math.min(top, 45 + d * (free ? 2.6 : 1.15)); dvx = dx / d * sp; dvy = dy / d * sp; } else W.go = false;
  // out of the way of the ball and of anyone running at him
  if (S.phase !== 'pens' && !(free && R.stage === 'book')) {
    const away = (x, y, r, k) => { const ax = W.x - x, ay = W.y - y, ad = hyp(ax, ay) || 1; if (ad < r) { const m = (r - ad) / r * k; dvx += ax / ad * m; dvy += ay / ad * m; } };
    if (!R) away(b.x + clamp(b.vx * .2, -80, 80), b.y + clamp(b.vy * .2, -80, 80), 95, 300);
    for (const q of S.players) if (!(free && q === R.hurt)) away(q.x + q.vx * .15, q.y + q.vy * .15, 42, 260);
  }
  const s = hyp(dvx, dvy); if (s > SPRINT) { dvx *= SPRINT / s; dvy *= SPRINT / s; }
  let ax = dvx - W.vx, ay = dvy - W.vy; const al = hyp(ax, ay), m = 520 * dt; if (al > m) { ax *= m / al; ay *= m / al; }
  W.vx += ax; W.vy += ay; W.x = clamp(W.x + W.vx * dt, 12, PW - 12); W.y = clamp(W.y + W.vy * dt, 12, PH - 12);
  // never stands inside a player
  for (const q of S.players) { const ex = W.x - q.x, ey = W.y - q.y, e = hyp(ex, ey), g = q.state === 'hurt' ? 40 : PR * 2; if (e < g && e > .01) { W.x += ex / e * (g - e) * .5; W.y += ey / e * (g - e) * .5; } }
  // he watches the ball: runs forwards when it's a run, walks backwards or sideways when it's only a few steps
  const v = hyp(W.vx, W.vy), va = Math.atan2(W.vy, W.vx), la = Math.atan2(look.y - W.y, look.x - W.x), f = v > 95 || (v > 30 && Math.abs(angDiff(va, la)) < 1.1) ? va : la;
  W.face += angDiff(W.face, f) * Math.min(1, (v > 95 ? 9 : 6) * dt);
  reTick(W, dt); body(W, dt);
}

// walking and running: legs swing against the arms, knees bend as each leg comes through
// ---- walking and running ----
// Three gaits, each a real step cycle (thigh swing and knee bend through one stride, in degrees, from gait studies), blended by
// speed: a walk (heel down on a near-straight leg, no flight), a run (a short flight, knees fold to about 100 degrees) and a
// sprint (high knee drive, the heel kicked up behind, a long flight). The cycle starts as this foot lands.
const GAIT = {
  walk: { th: [[0, 28], [.12, 22], [.32, 4], [.5, -10], [.62, -4], [.72, 12], [.84, 28], [.93, 31]],
          kn: [[0, 4], [.12, 16], [.3, 6], [.48, 10], [.62, 40], [.72, 60], [.82, 42], [.93, 12]],
          arm: 18, armF: 2, elb: 14, lean: .04, to: .62, bob: 0, roll: .035, ab: .05, arc: .07, hipT: .14, chT: .1, shL: 0 },
  run:  { th: [[0, 30], [.15, 14], [.36, -12], [.48, -6], [.64, 24], [.8, 40], [.92, 34]],
          kn: [[0, 20], [.14, 40], [.36, 18], [.5, 72], [.65, 100], [.8, 62], [.92, 26]],
          arm: 42, armF: -6, elb: 88, lean: .13, to: .38, bob: 1.6, roll: .02, ab: 0, arc: .16, hipT: .12, chT: .16, shL: .45 },
  sprint: { th: [[0, 38], [.12, 20], [.28, -16], [.42, -6], [.58, 40], [.72, 68], [.86, 56]],
          kn: [[0, 26], [.12, 42], [.28, 20], [.42, 112], [.58, 126], [.72, 88], [.86, 38]],
          arm: 62, armF: -2, elb: 92, lean: .28, to: .28, bob: 1.25, roll: .015, ab: -.02, arc: .19, hipT: .12, chT: .18, shL: .6 }
};
const D2R = Math.PI / 180;
// a smooth closed curve through the keyframes [phase, value], phase from 0 to 1
function gaitCurve(K, t) {
  const n = K.length; t = ((t % 1) + 1) % 1;
  let i = n - 1; while (i > 0 && K[i][0] > t) i--;
  const at = j => { const k = ((j % n) + n) % n, w = Math.floor(j / n); return [K[k][0] + w, K[k][1]]; };
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), h = p2[0] - p1[0], u = (t < p1[0] ? t + 1 : t) - p1[0];
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * h, x = u / h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * p1[1] + (x3 - 2 * x2 + x) * m1 + (-2 * x3 + 3 * x2) * p2[1] + (x3 - x2) * m2;
}
// strides a second for a speed (game units a second): about 1 walking, 1.7 at a run, 2.2 flat out
const cadence = sp => .75 + .16 * sp * M_PER_U;
// how much of each gait at this speed (p.mv: 1 is the normal run, about 1.5 a sprint)
function gaitMix(m) {
  const w = clamp((m - .3) / .4, 0, 1), s = clamp((m - 1.08) / .35, 0, 1);
  return { walk: 1 - w, run: w * (1 - s), sprint: w * s };
}
// a man walking off on his own (p.wk: the ground he covers in one stride): longer steps, timed so each foot stays where it's put
const WKA = { k: 1.3, s: 40, v: 42 };
// each foot stays exactly where it came down until he pushes off it: the leg is bent to fit
function plantFeet(p) {
  const F = p.ft || (p.ft = [null, null]), R = p.rig;
  for (let i = 0; i < 2; i++) {
    const u = ((p.ph / TAU + i * .5) % 1 + 1) % 1, L = R.legs[i], a = L.ank;
    if (u > .62 || hyp(p.vx, p.vy) < 6) { F[i] = null; continue; }
    if (!F[i]) { if (u > .3) continue; F[i] = [a[0], a[1]]; }
    const w = 1 - ease((u - .47) / .14), dx = (F[i][0] - a[0]) * w, dy = (F[i][1] - a[1]) * w, H = L.hip, A = [a[0] + dx, a[1] + dy, a[2]];
    let v = sub(A, H), d = Math.hypot(v[0], v[1], v[2]); const mx = FIG.thigh + FIG.shin - .04, n = vN(v);
    if (d > mx) { A[2] += Math.min(1.5, d - mx); v = sub(A, H); d = Math.min(mx, Math.hypot(v[0], v[1], v[2])); }
    const k = sub(L.knee, H), kd = vD(k, n), q = vN([k[0] - n[0] * kd + R.f2[0] * .5, k[1] - n[1] * kd + R.f2[1] * .5, k[2] - n[2] * kd]), qd = vD(q, n), q1 = vN([q[0] - n[0] * qd, q[1] - n[1] * qd, q[2] - n[2] * qd]);
    const c = clamp((FIG.thigh ** 2 + d * d - FIG.shin ** 2) / (2 * FIG.thigh * d), -1, 1), s = Math.sqrt(1 - c * c), dz = A[2] - a[2];
    L.knee = [0, 1, 2].map(j => H[j] + (n[j] * c + q1[j] * s) * FIG.thigh); L.ank = A; L.heel = [L.heel[0] + dx, L.heel[1] + dy, L.heel[2] + dz]; L.toe = [L.toe[0] + dx, L.toe[1] + dy, L.toe[2] + dz];
  }
}
// ---- feet on the grass ----
// Nobody skates. This is only about what's drawn: a copy of the skeleton (p.rd) whose feet, once they're down, stay exactly where they came down
// until they come up again. The leg bends to fit; when it can't reach any further he goes up on his toes, and then the foot's lifted. To share
// it out, a foot lands a little further ahead than the stride alone would put it. The match itself still goes by p.rig.
// p.fs: for each foot: on (the spot it's held at, and whether by the heel or the toe), o (how far it's drawn from where the stride has it),
// up (held clear of the grass), w (how long since it was let go), s (how fast the stride alone would slide)
const FT = { len: FIG.thigh + FIG.shin - .06, sole: FIG.foot, low: .5 };
function feetTick(dt) { if (dt > 0) for (const p of S.ref ? S.players.concat(S.ref) : S.players) feetOf(p, dt); }
function feetOf(p, dt) {
  const V = S.ball.vis, U = S.rise, R0 = V && V.o === p && V.rig || U && U.p === p && U.rig || p.rig; p.rd = null; if (!R0) { p.fs = null; return; }
  let F = p.fs; if (F && hyp(p.x - F.x, p.y - F.y) > 9) F = null;
  const up = p.state === 'getup' && p.gKind === 'dive' && p.dv && p.dv.w > .97 && R0.o[2] > 11 && 1 - p.stT / p.stN > (dupOf(p).ft || 0);   // (coming up after a dive)
  const st = up || p.state === 'run' && !p.lp && p.jz < .4 && !(p.z > 0) && R0.o[2] > 13 && R0.legs[0].knee[2] > 5 && R0.legs[1].knee[2] > 5;
  if (!F) { if (!st) { p.fs = null; return; } F = { x: p.x, y: p.y, vx: p.vx, vy: p.vy, f: [0, 1].map(() => ({ on: null, o: [0, 0], up: 0, w: 9, s: [0, 0], r: null, t: null })) }; }
  // (how he's really moving: he may be being pushed along)
  F.vx += ((p.x - F.x) / dt - F.vx) * .4; F.vy += ((p.y - F.y) / dt - F.vy) * .4; p.fs = F; F.x = p.x; F.y = p.y;
  const R = Object.assign({}, R0, { legs: R0.legs.map(L => ({ hip: L.hip, knee: L.knee.slice(), ank: L.ank.slice(), heel: L.heel.slice(), toe: L.toe.slice() })) });
  // (he's drawn a bit bigger or smaller than the skeleton, about his hips: W is where a point ends up on the pitch, I the way back)
  const s = htOf(p) / BODY_H, ox = R.o[0], oy = R.o[1], W = v => [ox + (v[0] - ox) * s, oy + (v[1] - oy) * s], I = v => [ox + (v[0] - ox) / s, oy + (v[1] - oy) / s];
  const v0 = hyp(p.vx, p.vy), sp = hyp(F.vx, F.vy), C = V && V.o === p && V.C, ru = p.ru && p.ru.on ? p.ru : null, m = gaitMix(ru ? ru.mix : p.mv), to = m.walk * GAIT.walk.to + m.run * GAIT.run.to + m.sprint * GAIT.sprint.to, cd = ru ? .5 / ru.d : p.wk ? v0 / p.wk : cadence(v0), T = Math.min(.5, to / Math.max(.6, cd));
  const ru0 = p.ru && p.ru.K.up && (!p.ru.on || p.ru.t < p.ru.E[0].t - .3) ? p.ru : null;
  for (let i = 0; i < 2; i++) {
    const L = R.legs[i], f = F.f[i], lowR = Math.min(L.heel[2], L.toe[2]) - 2.1, u = ((p.ph / TAU + i * .5) % 1 + 1) % 1, sw = (ru || v0 > 40) && !(p.gk && !p.free) && !(p.fin && p.fin.K && !p.fin.up) && u > to + .04 && u < .95, k = L.toe[2] < L.heel[2] - .8 ? 'toe' : 'heel', hr = W(L.heel), tr = W(L.toe), q = [hr, tr];
    // (sw: this leg's coming through, whatever it brushes on the way) how it would slide, left alone
    if (f.r && lowR < FT.low && st && !sw) { const j = k === 'toe' ? 1 : 0, g = Math.min(1, 14 * dt); f.s[0] += ((q[j][0] - f.r[j][0]) / dt - f.s[0]) * g; f.s[1] += ((q[j][1] - f.r[j][1]) / dt - f.s[1]) * g; } f.r = q; f.w += dt;
    const ball = C && (C.K === 'R' ? 0 : 1) === i;   // (this foot's busy with the ball)
    // (diving: the foot he pushes off with stays on the grass till his leg's straight, then comes after him. dn: how far below where the dive has it)
    const push = f.on && p.state === 'dive' && p.dv && !p.dv.land && S.now - p.dv.at < (p.dv.k === 'drop' ? .03 : .15) && i === (diveSide(p) > 0 ? 0 : 1); f.dn = push ? Math.max(0, lowR) : f.dn > .05 ? f.dn * Math.exp(-16 * dt) : 0;
    if (f.on && !push && (!st || ball || sw || lowR > 1.1)) { f.on = null; f.w = 0; }
    if (up && f.on && i === (diveSide(p) > 0 ? 0 : 1) && hyp(f.o[0], f.o[1]) > 2) { f.on = null; f.w = 0; }   // (getting up: the back foot comes up level with the front one)
    // (taking up his stance before a run-up: one foot steps out to it, then the other)
    if (f.on && ru0 && ru0.so === ((i === 0) !== ru0.L ? 0 : 1) && ru0.tw > .5 && F.f[1 - i].on) { ru0.so++; f.on = null; f.w = 0; }
    const dir = vN(sub(L.toe, L.heel)); let D = dir;
    if (!f.on && st && !ball && !sw && lowR < FT.low && (f.w > .24 || f.cl)) { const j = k === 'toe' ? tr : hr; f.on = { k, x: j[0] + f.o[0], y: j[1] + f.o[1] }; }
    if (lowR > 1.1) f.cl = true;
    // no further from the hip than the leg is long, without changing how high the foot is
    const reach = A => { const v = sub(A, L.hip), h = hyp(v[0], v[1]) || 1; if (f.dn > .02) { const l = Math.hypot(v[0], v[1], v[2]); if (l > FT.len) for (let j = 0; j < 3; j++) A[j] = L.hip[j] + v[j] * FT.len / l; return A; }   // (diving: straight out behind him)
      const x = Math.sqrt(Math.max(0, FT.len ** 2 - v[2] ** 2)); if (h > x) { A[0] = L.hip[0] + v[0] * x / h; A[1] = L.hip[1] + v[1] * x / h; } return A; };
    const put = (A, d) => { L.ank = A; L.heel = vA(A, d, -1.2); L.toe = vA(A, d, FT.sole); };
    if (f.on) {
      f.cl = false; f.up *= Math.exp(-22 * dt); let N = f.on;
      // rolling from the heel to the toe: held by the other end from where that is now
      if (N.k !== k && f.d) { const j = k === 'toe' ? f.d[1] : f.d[0]; N = f.on = { k, x: j[0], y: j[1] }; }
      const c = I([N.x, N.y]), e = N.k === 'toe' ? L.toe : L.heel, A = [L.ank[0] + c[0] - e[0], L.ank[1] + c[1] - e[1], L.ank[2] + f.up - (f.dn || 0)]; let ok = true;
      const far = a => Math.hypot(a[0] - L.hip[0], a[1] - L.hip[1], a[2] - L.hip[2]);
      if (far(A) > FT.len && ((A[0] - L.hip[0]) * F.vx + (A[1] - L.hip[1]) * F.vy > 0 || sp < 12)) {
        // out in front of him: he puts it down where he can reach
        reach(A); put(A, dir); const g = W(N.k === 'toe' ? L.toe : L.heel); N.x = g[0]; N.y = g[1];
      } else if (far(A) > FT.len) {
        // up on his toes, just as far as he needs to
        const t = vA(A, dir, FT.sole), h = hyp(dir[0], dir[1]) || 1, a0 = Math.asin(clamp(-dir[2], -1, 1)); ok = false; t[2] = Math.max(2.1, Math.min(t[2], 2.4));
        for (let a = Math.max(0, a0); a < 1.15; a += .06) { const d = [dir[0] / h * Math.cos(a), dir[1] / h * Math.cos(a), -Math.sin(a)], B = vA(t, d, -FT.sole); if (far(B) <= FT.len) { put(B, d); D = d; const g = W(t); f.on = { k: 'toe', x: g[0], y: g[1] }; ok = true; break; } }
      } else put(A, dir);
      if (ok) { const x = W(L.heel), y = W(L.toe), j = N.k === 'toe' || D !== dir ? [y, tr] : [x, hr]; f.o = [j[0][0] - j[1][0], j[0][1] - j[1][1]]; if (hyp(f.o[0], f.o[1]) > 26) { ok = false; L.ank = R0.legs[i].ank.slice(); } }
      if (!ok) { f.on = null; f.w = 0; f.up = Math.max(f.up, 1.3); }
    }
    if (!f.on) {
      // in the air: on its way to where it'll come down, clear of the grass as long as he's moving
      const g = st && !up && sp > 12 && !ball ? Math.min(T * .5, 9 / (hyp(f.s[0], f.s[1]) + 1)) : 0, kk = 1 - Math.exp(-(ball ? 30 : 15) * dt); f.o[0] += (f.s[0] * g - f.o[0]) * kk; f.o[1] += (f.s[1] * g - f.o[1]) * kk;
      // (let go up on his toes: the foot comes back level bit by bit)
      if (f.t && f.w < .3) { const u = Math.exp(-f.w * 14); D = vN([lerp(dir[0], f.t[0], u), lerp(dir[1], f.t[1], u), lerp(dir[2], f.t[2], u)]); }
      const A = [L.ank[0] + f.o[0] / s, L.ank[1] + f.o[1] / s, L.ank[2] - (f.dn || 0)], lo = A[2] + Math.min(-1.2 * D[2], FT.sole * D[2]) - 2.1, mv = hyp(f.o[0] - f.s[0] * g, f.o[1] - f.s[1] * g) > 1 || sp > 12;
      f.up += ((st && !ball && mv ? Math.max(0, 1.7 - lo) : 0) - f.up) * Math.min(1, 26 * dt); f.up = Math.max(f.up, -lo);
      A[2] += f.up; const rx = A[0], ry = A[1]; reach(A); f.o[0] += (A[0] - rx) * s; f.o[1] += (A[1] - ry) * s; put(A, D);    } else f.t = D;
    f.d = [W(L.heel), W(L.toe)];
    if (hyp(f.o[0], f.o[1]) > .02 || f.up > .02 || f.dn > .02) kneeTo(L, R.f2, R0.legs[i].ank);
  }
  if (!st && F.f.every(f => hyp(f.o[0], f.o[1]) < .3 && f.up < .1 && !(f.dn > .1))) { p.fs = null; return; }
  p.rd = R;
}
// the knee between a hip and an ankle that's been moved: it keeps bending the way it was (A0: where the ankle was), and forwards
function kneeTo(L, fw, A0) {
  const H = L.hip, v = sub(L.ank, H), d = Math.min(FT.len, Math.max(3, Math.hypot(v[0], v[1], v[2]))), n = vN(v), n0 = vN(sub(A0, H)), k = sub(L.knee, H), kd = vD(k, n0), q = [0, 1, 2].map(j => k[j] - n0[j] * kd + fw[j] * 1.5), qd = vD(q, n), q1 = vN([0, 1, 2].map(j => q[j] - n[j] * qd));
  const c = clamp((FIG.thigh ** 2 + d * d - FIG.shin ** 2) / (2 * FIG.thigh * d), -1, 1), s = Math.sqrt(1 - c * c);
  // (lying down: it swings out round the leg rather than into the grass)
  const e = [-n[0] * n[2], -n[1] * n[2], 1 - n[2] * n[2]], el = Math.hypot(e[0], e[1], e[2]), low = (2.3 - H[2] - n[2] * c * FIG.thigh) / (s * FIG.thigh || 1); let w = q1;
  if (el > .05 && q1[2] < low) { const a = e.map(x => x / el), t = vD(q1, a), o = vN([0, 1, 2].map(j => q1[j] - a[j] * t + fw[j] * 1e-3)), C = Math.min(1, low / el), D = Math.sqrt(1 - C * C); w = [0, 1, 2].map(j => a[j] * C + o[j] * D); }
  L.knee = [0, 1, 2].map(j => H[j] + (n[j] * c + w[j] * s) * FIG.thigh);
}
function locoPose(p) {
  if (!p.gk || p.free) return locoField(p);
  const P = locoPoseKeeper(p); if (p.ro > .01) blend(P, locoField(p), p.ro); return P;   // (running out or racing back he runs like anybody else)
}
function locoField(p) {
  const ru = p.ru && p.ru.on ? p.ru : null, m = ru ? ru.mix : p.mv, g = ease(m / .14), W = gaitMix(m), ph = p.ph / TAU;   // (ru: a run-up, step by step)
  const P = mk({});
  const mix = f => W.walk * f(GAIT.walk) + W.run * f(GAIT.run) + W.sprint * f(GAIT.sprint);
  for (const [K, off] of [['R', 0], ['L', .5]]) {
    const t = ph + off, sa = Math.sin(TAU * (t - .17));     // the arm swings with the other leg: furthest forward as this leg is furthest back
    P['th' + K] = g * mix(G => gaitCurve(G.th, t)) * D2R;
    if (p.wk && !ru) P['th' + K] = .16 + (P['th' + K] - .16) * WKA.k; else if (ru) P['th' + K] = .16 * g + (P['th' + K] - .16 * g) * ru.amp;   // (as long a step as he's taking)
    P['kn' + K] = .1 + g * (mix(G => gaitCurve(G.kn, t)) * D2R - .1) * (ru ? lerp(.45 + .4 * ru.q, 1, Math.min(1, ru.amp)) : 1);
    // the leg isn't on a rail: it swings out a touch as it comes through, then in, so the foot lands under the body
    const to = mix(G => G.to), u = ((t % 1) + 1) % 1, swing = u > to ? Math.sin(Math.PI * (u - to) / (1 - to)) : 0;
    P['ab' + K] = .08 + g * (mix(G => G.ab) - .08 + .05 * swing);
    // the arm: forward as the other leg comes through, a little more forward than back, the elbow bent more the faster he goes
    P['aT' + K] = g * (sa * mix(G => G.arm) + mix(G => G.armF)) * D2R;
    // (sprinting, the elbow opens out a little on the back swing)
    P['aK' + K] = .12 + g * (mix(G => G.elb) * D2R - W.sprint * .35 * Math.max(0, -sa) - .12);
    // the arm swings on a curve: in across the chest at the front, out a little at the back; the shoulder lifts as it drives forward
    P['aA' + K] = .2 + .04 * W.walk - g * mix(G => G.arc) * sa;
    P['sh' + K] = g * mix(G => G.shL) * Math.max(0, sa);
  }
  // the body: leans into the run, further as he drives forward, back as he brakes, and into the turn
  const acc = clamp(p.aF / 2500, -1, 1), turn = clamp((p.tr || 0) * hyp(p.vx, p.vy) * M_PER_U / 40, -1, 1);
  P.pit = g * (mix(G => G.lean) + .16 * Math.max(0, acc) * Math.min(1, m) - .22 * Math.max(0, -acc) * Math.min(1, m));
  P.rol = g * (turn * .2 + Math.sin(TAU * ph * 2) * mix(G => G.roll) * (ru && ru.L ? -1 : 1));
  // the bounce: up off the ground in the flight between steps (a walk has none: the legs lift him on their own)
  const step = (ph * 2) % 1, to = mix(G => G.to) * 2, fl = to < 1 && step > to ? Math.sin(Math.PI * (step - to) / (1 - to)) : 0;
  P.bob = g * fl * (W.run * GAIT.run.bob + W.sprint * GAIT.sprint.bob);
  // hips and shoulders turn against each other: the hip comes forward with its leg, the opposite shoulder with it
  const dTh = P.thR - P.thL;
  P.ptw = -mix(G => G.hipT) * dTh; P.tw = mix(G => G.chT) * dTh;
  P.hPit = -P.pit * .85;
  return P;
}
function locoPoseKeeper(p) {
  const m = p.mv, mm = Math.min(1, m), g = ease(m / .14), A = (.1 + .78 * mm + .26 * Math.max(0, m - 1)) * g, k0 = .1 + .3 * mm, k1 = (.3 + 1.2 * mm) * g;
  const P = mk({ pit: .03 + .2 * Math.min(1.2, m) * g });
  for (const [K, off] of [['R', 0], ['L', Math.PI]]) {
    const ph = p.ph + off, u = ((ph + Math.PI) % TAU + TAU) % TAU - Math.PI;
    P['th' + K] = A * Math.sin(ph);
    P['kn' + K] = k0 + k1 * Math.exp(-(((u + .35) / .9) ** 2));
    P['aT' + K] = -.95 * A * Math.sin(ph) + .1 * m * g;
    P['aK' + K] = .2 + .9 * mm * g;
    P['aA' + K] = .21 + .05 * mm;     // arms hang a little away from the body
  }
  P.hPit = -P.pit * .85;
  return P;
}
// the body's part in a skill: he drops the shoulder the wrong way, arms out for balance (only in what's drawn)
function skillLayer(p, P) {
  const K = S.ball.skl; if (!K || K.p !== p || K.k === 'go') return; let u = clamp(K.t / K.T, 0, 1), s = -K.s, w = Math.sin(Math.PI * Math.pow(u, .75));
  if (K.k === 'rush') { const i = Math.floor(K.t / SK.over), v = K.t / SK.over - i; s *= i % 2 ? -1 : 1; w = Math.sin(Math.PI * v); const g = Math.min(1, K.t / .1, Math.max(0, K.T - K.t) / .1); P.knR += .28 * g; P.knL += .28 * g; P.thR += .16 * g; P.thL += .16 * g; P.pit += .1 * g; }
  if (K.k === 'step' && K.big > .4) { const B = K.foot === 'R' ? 'L' : 'R', g = Math.min(.9, w * 1.7); P['kn' + B] = lerp(P['kn' + B], .3, g); P['th' + B] = lerp(P['th' + B], .05, g); }   // (up tall on the other leg)
  w *= .6 + .4 * K.big; const lean = K.k === 'drag' ? .1 : K.k === 'cut' ? .18 : .2; P.rol += s * lean * w; P.pit += (K.k === 'drag' ? .16 : .07) * w; P.tw += s * .2 * w; P.aAR += .5 * w; P.aAL += .5 * w; P.aKR = lerp(P.aKR, .55, .6 * w); P.aKL = lerp(P.aKL, .55, .6 * w); P.hPit -= .06 * w;
}
// a pose for the other foot: the legs and arms swap sides and the lean goes the other way
function mirrorPose(Q) {
  for (const [a, b] of [['thR', 'thL'], ['knR', 'knL'], ['abR', 'abL'], ['aTR', 'aTL'], ['aAR', 'aAL'], ['aKR', 'aKL']]) { const t = Q[a]; Q[a] = Q[b]; Q[b] = t; }
  Q.rol = -Q.rol; return Q;
}
POSE.blockL = mirrorPose(Object.assign({}, POSE.block));
// the little kick of each dribbling touch: the foot flicks through the ball, more the harder he's knocking it on
function dribLayer(p, P) {
  const D = S.ball.drib; if (!D || D.o !== p || p.holding || p.state !== 'run' || p.gk) return;
  const u = strideU(p), d = u > .5 ? u - 1 : u, w = Math.exp(-((d / (d < 0 ? .07 : .1)) ** 2)) * Math.min(1, p.mv * 1.4), k = clamp(D.amp / 20, 0, 1);
  P.thR += w * (.06 + .2 * k); P.knR = lerp(P.knR, .12, w * (.45 + .45 * k));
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
  // a curled finesse shot is struck with the inside of the foot, so the leg swings across the body
  const pw = p.kPow, u = ease(t / .08), fo = ease((t - .08) / .22), curl = p.kKind === 'curl';
  const Q = mk({ pit: -.08 - .18 * pw - (p.kLoft ? .12 : 0), rol: curl ? -.14 * u : 0, thR: lerp(.8, 1.05 + .45 * pw, u) - fo * .4, knR: lerp(.75, .1, u) + fo * .5, abR: curl ? lerp(.04, -.42, u) : .04, thL: -.2, knL: .5, abL: .1,
    aTL: .95, aAL: .5, aKL: .5, aTR: -.7, aAR: .5, aKR: .5, hPit: .12 });
  blend(P, p.kFootL ? mirrorPose(Q) : Q, w);
  return w;
}
// the wind-up for a power shot: weight over the ball, the kicking leg drawn right back, arms out wide for balance
function windLayer(p, P) {
  const W = p.wind; if (!W) return 0;
  const u = ease(W.t / W.dur), w = ease(W.t / .07);
  const Q = mk({ pit: lerp(.1, .24, u), thR: lerp(.1, -1, u), knR: lerp(.4, 1.6, u), abR: .08, thL: lerp(0, .25, u), knL: lerp(.3, .55, u), abL: .1,
    aTR: lerp(.2, -.6, u), aAR: lerp(.4, .85, u), aKR: .4, aTL: lerp(.2, .95, u), aAL: lerp(.4, .95, u), aKL: .45, hPit: .4 });
  blend(P, p.st && p.st.foot === 'L' ? mirrorPose(Q) : Q, w);
  return w;
}
// the keeper's set position: knees bent, weight forward, hands up in front at waist height. The stride carries on
// underneath (half size), so moving across the goal becomes a shuffle rather than a glide.
// spread: legs wide and knees bent low, arms out to the sides near the ground (making himself big against a close-range shot)
function spreadLayer(p, P) {
  const w = p.spW; if (w <= .001) return;
  const Q = Object.assign({}, P); Q.pit = .32; Q.hPit = -.1;
  for (const K of ['R', 'L']) { Q['th' + K] = .42; Q['kn' + K] = 1.05; Q['ab' + K] = .48; Q['aT' + K] = .55; Q['aA' + K] = 1.2; Q['aK' + K] = .25; }
  blend(P, Q, w); P.big = { w: w * .6, k: '', s: 0 };
}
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
const LEGS = ['thR', 'thL', 'knR', 'knL', 'abR', 'abL', 'bob', 'rol', 'ptw', 'tw', 'aTR', 'aTL'];
function poseOf(p, draw) {
  const P = locoPose(p), st = p.state, prog = p.stN > 0 ? 1 - p.stT / p.stN : 1;
  let act = p.plw || 0;   // (bending to the ball, his feet are planted: no stride)
  if (draw) skillLayer(p, P); else dribLayer(p, P);   // (what's drawn puts his foot on the ball instead: visTick)
  readyLayer(p, P, p.gw);
  if (p.pl && st === 'run') { const a = p.pl * Math.sign(Math.cos(p.yaw) || 1), k = Math.abs(a), B = a < 0 ? 'L' : 'R', O = a < 0 ? 'R' : 'L'; P.rol += a * .24; P['kn' + B] += .45 * k; P['th' + B] += .2 * k; P['kn' + O] -= .3 * k; P['ab' + O] += .25 * k; P['aA' + B] += .5 * k; P['aT' + B] += .25 * k; }   // (facing a penalty: his weight's on one side)
  if (p.gk) spreadLayer(p, P);
  // a keeper keeps his hands up in front of him, walking, jogging or backpedalling: no arm swing
  if (p.gk && !p.free && (st === 'run' || st === 'getup' && p.gKind === 'dive') && !p.holding) { const Q = Object.assign({}, P); Object.assign(Q, { aTR: .9, aAR: .5, aKR: .95, aTL: .9, aAL: .5, aKL: .95 }); for (const k of ['aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL']) P[k] = lerp(P[k], Q[k], Math.max(0, .9 - p.gw) * (1 - p.ro)); }
  if (p.ln && st === 'run') lnLayer(p, P);
  blend(P, p.gk || p.carryC ? POSE.holdG : POSE.holdT, p.hw);
  if (p.plw > .01) blend(P, POSE.place, p.plw);
  let act0 = p.gk ? catchLayer(p, P) : 0;
  if (p.aw > .01) { const sh = Math.sin(S.now * 14) * .1, Q = Object.assign({}, POSE.cheer); Q.aTR += sh; Q.aTL -= sh; const L = LEGS.slice(0, 10).map(k => P[k]), w = Math.min(1, p.mv * 5); blend(P, Q, p.aw); L.forEach((v, i) => { P[LEGS[i]] = lerp(P[LEGS[i]], v, w); }); }   // (arms up, but the legs keep running)
  // (head down, but the legs keep walking)
  if (p.sw > .001) { const L = LEGS.map(k => P[k]), w = Math.min(1, p.mv * 5); blend(P, POSE.sad, p.sw); LEGS.forEach((k, i) => { P[k] = lerp(P[k], L[i], k[0] === 'a' && k[1] === 'T' ? w * .55 : w); }); }
  blend(P, POSE.stag, p.tw);
  if (!p.ru && !p.ln) blend(P, POSE.air, p.jw);
  if (st === 'tackle') { const bk = p.blT != null && S.now - p.blT < .5, w = ease(prog / (bk ? .15 : .3)) * (1 - ease((prog - .7) / .3)); blend(P, bk ? p.blS > 0 ? POSE.block : POSE.blockL : POSE.tackle, w); act = w; }
  else if (st === 'slide') { const w = ease(prog / .15); blend(P, POSE.slide, w); act = w; }
  else if ((st === 'hurt' || st === 'fallen' || st === 'getup' && p.gKind === 'fallen') && p.fl) { blend(P, fallPose(p), ease(p.fl.t / .1)); act = 1; }
  else if (st === 'getup' && p.gKind === 'slideF') { blend(P, keyPose(SLIDE_UP, prog * 1.05), 1); act = 1 - ease((prog - .7) / .3); }
  else if (st === 'fallen') { const w = ease(prog / .13); blend(P, p.fallUp ? POSE.up : POSE.down, w); act = w; }
  else if (st === 'gk' && p.gm) { const Q = gmPose(p); blend(P, Q, ease(p.gm.t / .05)); act = 1; if (Q.lay != null) P.lay = Q.lay; P.big = Q.big; }
  else if (st === 'dive') {
    const w = p.dv ? 1 : ease(prog / .16); blend(P, diveQ(p), w); act = w; if (p.dv) P.lay = ease((S.now - p.dv.at - .06) / .12);
    // caught it in mid-air: gather it into the chest
    if (p.holding) { const Q = Object.assign({}, P); for (const k of ['aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL']) Q[k] = POSE.holdG[k]; blend(P, Q, p.hw * ease(p.cT / .25)); }
  }
  else if (st === 'getup' && p.gKind === 'dive') {
    blend(P, diveUp(p, prog), p.dv ? 1 - ease((prog - DUP[p.dv.up || 'quick'].out) / (1 - DUP[p.dv.up || 'quick'].out)) : 1 - ease(prog));
    if (p.holding) { const Q = Object.assign({}, P); for (const k of ['aTR', 'aAR', 'aKR', 'aTL', 'aAL', 'aKL']) Q[k] = POSE.holdG[k]; blend(P, Q, p.hw); }
    act = p.dv ? 1 - ease((prog - .6) / .4) : 1 - ease(prog); if (p.dv) P.lay = 1 - ease((prog - dupOf(p).lay[0]) / (dupOf(p).lay[1] - dupOf(p).lay[0]));
  }
  else if (st === 'getup') { const w = 1 - ease(prog); blend(P, layerFor(p, p.gKind), w); act = w; }
  if (p.limp > 0 && st === 'run') limpLayer(p, P);
  if (p.re && st === 'run') reactLayer(p, P);
  if (p.act && st === 'run') actLayer(p, P);
  if (p.ru && st === 'run') act0 = Math.max(act0, ruLayer(p, P));
  if (p.fin && st === 'run') act0 = Math.max(act0, finLayer(p, P));
  act = Math.max(act, act0, p.gk ? distLayer(p, P) : 0, p.gk ? parryLayer(p, P) : 0, p.gk ? loadLayer(p, P) : 0, p.gk ? saveLayer(p, P) : 0, windLayer(p, P), kickLayer(p, P), headLayer(p, P), reachLayer(p, P));
  const k = Math.min(1, act);
  let dF = lerp(p.dF, 1, k), dR = lerp(p.dR, 0, k); const l = Math.hypot(dF, dR) || 1;
  return { P, dF: dF / l, dR: dR / l };
}
// joint positions in pitch space (x, y along the ground, z up). The pelvis is lifted so the boots always sit on the grass.
function rigOf(p, P, dF, dR) {
  const yaw = p.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw), cb = Math.cos(P.pit), sb = Math.sin(P.pit), cr = Math.cos(P.rol), sr = Math.sin(P.rol);
  let f2 = [cy * cb, sy * cb, -sb]; const u1 = [cy * sb, sy * sb, cb], r0 = [-sy, cy, 0];
  let r2 = [r0[0] * cr - u1[0] * sr, r0[1] * cr - u1[1] * sr, -u1[2] * sr]; const u2 = [u1[0] * cr + r0[0] * sr, u1[1] * cr + r0[1] * sr, u1[2] * cr];
  if (P.spin) { const c = Math.cos(P.spin), n = Math.sin(P.spin), f = f2, r = r2; f2 = [0, 1, 2].map(i => f[i] * c + r[i] * n); r2 = [0, 1, 2].map(i => r[i] * c - f[i] * n); }
  // the hips and the chest each turn a little about the spine, opposite ways, with the stride (the head stays square)
  const twist = a => { const c = Math.cos(a), n = Math.sin(a); return { f: vN([f2[0] * c + r2[0] * n, f2[1] * c + r2[1] * n, f2[2] * c + r2[2] * n]), r: vN([r2[0] * c - f2[0] * n, r2[1] * c - f2[1] * n, r2[2] * c - f2[2] * n]) }; };
  const Hp = twist((P.ptw || 0) * dF), Ch = twist((P.tw || 0) * dF);
  // dF, dR: which way he's moving, next to the way he's facing (dF -1 is straight backwards, dR sideways). Only the stride follows
  // it: each limb's swing either side of the pair's middle. How the pair is held, and every knee and elbow, always go with the body, so
  // a keeper stepping back keeps his hands in front of him and his knees bending the right way.
  const mkDir = (F, Rr) => (th, ab, s, side = 0) => { const c = Math.cos(th), n = Math.sin(th), a = Math.sin(ab) * s + side; return vN([-u2[0] * c + F[0] * n + Rr[0] * a, -u2[1] * c + F[1] * n + Rr[1] * a, -u2[2] * c + F[2] * n + Rr[2] * a]); };
  const thM = (P.thR + P.thL) / 2, aTM = (P.aTR + P.aTL) / 2;
  const dFA = lerp(dF, 1, Math.max(actW(p), p.fin ? ease(p.fin.t / .25) : 0));   // (a gesture is the same whichever way he last stepped)
  const dir = mkDir(Hp.f, Hp.r), dirA = mkDir(Ch.f, Ch.r);
  const o = [p.x, p.y, 0], legs = [], arms = [];
  for (const s of [1, -1]) {
    const K = s > 0 ? 'R' : 'L', sg = P['th' + K] - thM, th = thM + sg * dF, side = Math.sin(sg) * dR, ab = P['ab' + K], ts = th - P['kn' + K];
    const bl = P.big && (P.big.k === 'star' || P.big.k === 'block' && P.big.s === s) ? P.big.w : 0, st = P.big && P.big.k === 'star', mixV = (v, r, d, f) => bl ? vN([0, 1, 2].map(i => lerp(v[i], Hp.r[i] * s * r + [cy, sy, 0][i] * f - (i === 2 ? d : 0), bl))) : v;   // (spread: out to the side)
    const hip = vA(o, Hp.r, s * FIG.hipW), knee = vA(hip, mixV(dir(th, ab, s, side), .85, st ? .55 : .42, st ? .15 : .35), FIG.thigh), shin = P.crs ? vN([0, 1, 2].map(i => lerp(dir(ts, ab * .5, s, side)[i], -r2[i] * s * .9 - u2[i] * .22 + f2[i] * (s > 0 ? .3 : .02), P.crs))) : mixV(dir(ts, ab * .5, s, side), st ? .75 : .45, st ? .6 : .9, 0), ank = vA(knee, shin, FIG.shin);
    const pf = Math.max(clamp((ts - .3) / 1, 0, .85), P.toe), cs = Math.cos(ts) * (1 - pf), sn = Math.sin(ts) * (1 - pf);
    let ft = vN([f2[0] * cs + u2[0] * sn + shin[0] * pf, f2[1] * cs + u2[1] * sn + shin[1] * pf, f2[2] * cs + u2[2] * sn + shin[2] * pf]);
    if (P.lay != null && p.state === 'getup') { ft[2] *= 1 - clamp((-shin[2] - .5) / .25, 0, 1); ft = vN(ft); }   // (coming up off the grass: the foot under him stands flat)
    legs.push({ hip, knee, ank, heel: vA(ank, ft, -1.2), toe: vA(ank, ft, FIG.foot) });
  }
  const hp = P.hPit, chp = Math.cos(hp), shp = Math.sin(hp), neck = vA(o, u2, FIG.torso + .2);
  const uh = vN([u2[0] * chp + f2[0] * shp, u2[1] * chp + f2[1] * shp, u2[2] * chp + f2[2] * shp]);
  const fh0 = [f2[0] * chp - u2[0] * shp, f2[1] * chp - u2[1] * shp, f2[2] * chp - u2[2] * shp], cl = Math.cos(p.look), sl = Math.sin(p.look);
  const fh = vN([fh0[0] * cl + r2[0] * sl, fh0[1] * cl + r2[1] * sl, fh0[2] * cl + r2[2] * sl]), rh = vN([r2[0] * cl - fh0[0] * sl, r2[1] * cl - fh0[1] * sl, r2[2] * cl - fh0[2] * sl]);
  const hc = vA(neck, uh, FIG.neck + FIG.headR);
  // keep every part above the grass; in a dive the hips follow his flight through the air instead (but never sink into the ground)
  let lift = Math.max(0, P.minZ);
  for (const L of legs) lift = Math.max(lift, 2.1 - L.heel[2], 2.1 - L.toe[2], 2.3 - L.knee[2]);
  lift = Math.max(lift, FIG.headR * .85 - hc[2], 3.2 - o[2]);
  // lying down it's his hip, side and shoulder he rests on (P.lay: how far he's lying): his arms and legs give way to the grass, they don't prop him up
  const lay = P.lay || 0; let side = 0;
  if (lay) { const on = (h, w, d) => Math.hypot(w * r2[2], d * f2[2]) - o[2] - u2[2] * h; side = Math.max(on(0, 5.2, 3.9), on(11, 6.4, 4.2), FIG.headR * .85 - hc[2]); lift = lerp(lift, side, lay); }
  const dz = p.state === 'dive' && p.dv ? diveHips(p) : null, lift1 = dz != null ? Math.max(lift, dz) + P.bob : lift + p.jz + P.bob;
  const sh0 = vA(o, u2, FIG.torso - 1), ik = p.ik && p.ik.w > .001 ? p.ik : null;
  for (const s of [1, -1]) {
    const K = s > 0 ? 'R' : 'L', th = aTM + (P['aT' + K] - aTM) * dFA, ab = P['aA' + K], kf = P['aK' + K];
    const sh = vA(vA(sh0, Ch.r, s * FIG.shW), u2, P['sh' + K] || 0);
    let du = dirA(th, ab, s), df = dirA(th + kf, ab * .6, s);
    if (P.big) { const w = P.big.w, q = (r, d, f) => vN([0, 1, 2].map(i => r2[i] * s * r - u2[i] * d + f2[i] * f)); const A = q(.9, .4, .2), B = q(.66, .66, .32); du = vN([0, 1, 2].map(i => lerp(du[i], A[i], w))); df = vN([0, 1, 2].map(i => lerp(df[i], B[i], w))); }
    // a hand put somewhere: on his shin, at his mouth, on his head, or the arm held out pointing
    const put = (T0, w, qv) => {
      const v = [T0[0] - sh[0], T0[1] - sh[1], T0[2] - sh[2]], Ld = Math.hypot(v[0], v[1], v[2]) || 1, dn = vN(v), a = FIG.uarm, c = FIG.farm; let eu = dn, ef = dn;
      if (Ld < a + c - .05) {
        const ca = clamp((a * a + Ld * Ld - c * c) / (2 * a * Ld), -1, 1), sa = Math.sqrt(1 - ca * ca), q0 = qv || vN([-u2[0] * .7 + r2[0] * s, -u2[1] * .7 + r2[1] * s, -u2[2] * .7 + r2[2] * s]), pd = vD(q0, dn), q = vN([q0[0] - dn[0] * pd, q0[1] - dn[1] * pd, q0[2] - dn[2] * pd]);
        eu = vN([dn[0] * ca + q[0] * sa, dn[1] * ca + q[1] * sa, dn[2] * ca + q[2] * sa]); const e = vA(sh, eu, a); ef = vN([T0[0] - e[0], T0[1] - e[1], T0[2] - e[2]]);
      }
      du = vN([lerp(du[0], eu[0], w), lerp(du[1], eu[1], w), lerp(du[2], eu[2], w)]); df = vN([lerp(df[0], ef[0], w), lerp(df[1], ef[1], w), lerp(df[2], ef[2], w)]);
    };
    for (let i = 0; i < 2; i++) { const w = i ? P.grL : P.grR; if (w > .01) { const G = legs[i], k = s > 0 === !i ? .5 : .25; put(vA(vA([0, 1, 2].map(j => lerp(G.knee[j], G.ank[j], k)), r2, s * 2.2), f2, 2.2), Math.min(1, w)); } }
    if (P.mth > .01 && s > 0) put(vA(vA(hc, fh, 6.2), uh, -1.8), P.mth);
    if (P.lip > .01 && s > 0) put(vA(vA(vA(hc, fh, 6.6), uh, -8.8), rh, .1), P.lip, vN(vA(vA([0, 0, 0], u2, -1), r2, .35)));   // (elbow down)
    if (P.hip > .01) put(vA(vA(vA(o, u2, 3.4), r2, s * 6.4), f2, .8), P.hip, vN(vA(vA([0, 0, 0], r2, s), f2, -.45)));
    if (P.fold > .01) put(vA(vA(vA(o, u2, s > 0 ? 9.6 : 8.2), r2, -s * 3.6), f2, s > 0 ? 6.8 : 5.4), P.fold, vN(vA(vA([0, 0, 0], u2, -1), r2, s * .55)));
    if (P.ear > .01) put(vA(vA(vA(hc, rh, s * 7.2), fh, 2.2), uh, -5.6), P.ear, vN(vA(vA([0, 0, 0], r2, s), u2, -.9)));
    if (P.fac > .01) put(vA(vA(vA(hc, fh, 5.6), rh, s * 2.4), uh, -1.6), P.fac, vN(vA(vA([0, 0, 0], u2, -1), r2, s * .5)));
    const dh = p.state === 'getup' && p.dv && p.dv.hp && p.dv.hp[s > 0 ? 0 : 1]; if (dh && dh[3] > .01) { const T0 = [dh[0], dh[1], dh[2] - lift1]; put(T0, dh[3], vN([0, 1, 2].map(i => r2[i] * s * .7 - f2[i] * .8 - u2[i] * .4))); }   // (getting up: the hand he's pushing with)
    if (p.hnd && p.hnd[s > 0 ? 0 : 1]) { const h = p.hnd[s > 0 ? 0 : 1]; put([h[0], h[1], h[2] - lift1], h[3] == null ? 1 : h[3]); }
    if (P.hed > .01) put(vA(vA(vA(hc, uh, 4.6), rh, s * 3.4), fh, .5), P.hed);
    if (P.pkt > .01 && s > 0) put(vA(vA(vA(o, u2, 11.5), r2, -3), f2, 5.4), P.pkt);
    if (P.note > .01) put(vA(vA(vA(o, u2, 9), f2, 9.5), r2, s > 0 ? 1.2 + .8 * Math.sin(S.now * 17) : -1.6), P.note);
    if (p.pnt && p.pnt.w > .01 && (Math.sin(angDiff(yaw, p.pnt.a)) >= 0) === s > 0) put([sh[0] + Math.cos(p.pnt.a) * 17, sh[1] + Math.sin(p.pnt.a) * 17, sh[2] + (p.pnt.z != null ? p.pnt.z : 1.5)], p.pnt.w);
    // reaching for the ball: the arm points (elbow slightly bent if it can get there) at where he expects it, the two gloves side by side
    const one = ik && p.state === 'dive' && p.dv && p.dv.one, of = one ? 0 : 3.2;   // (one hand goes straight for the middle of it)
    const far = ik && p.state === 'gk' && P.big && ((ik.y - p.y) * cy - (ik.x - p.x) * sy) * s < -5;   // (spread, only the near hand goes: the other stays out)
    if (ik && !far && (!one || (one === 'T') === (s > 0 !== diveSide(p) > 0))) {
      const T0 = [ik.x + r2[0] * s * of, ik.y + r2[1] * s * of, ik.z + BR - lift1 + r2[2] * s * of];
      const v = [T0[0] - sh[0], T0[1] - sh[1], T0[2] - sh[2]], Ld = Math.hypot(v[0], v[1], v[2]) || 1, dn = [v[0] / Ld, v[1] / Ld, v[2] / Ld];
      const a = FIG.uarm, c = FIG.farm + 1;
      let eu = dn, ef = dn;
      if (Ld < a + c - .05) {
        const ca = clamp((a * a + Ld * Ld - c * c) / (2 * a * Ld), -1, 1), sa = Math.sqrt(1 - ca * ca);
        let pole = vN([-u2[0] + r2[0] * s * .6, -u2[1] + r2[1] * s * .6, -u2[2] + r2[2] * s * .6]); const pd = vD(pole, dn);
        pole = vN([pole[0] - dn[0] * pd, pole[1] - dn[1] * pd, pole[2] - dn[2] * pd]);
        // (when the ball's by his shoulder the elbow could go either way: it goes on from where it was, it never flips over)
        const E = ik.e || (ik.e = {}), h = E[K] || (E[K] = { t: -1, a: null, b: null }); if (h.t !== S.now) { h.t = S.now; h.a = h.b; }
        if (h.a) { const q = [0, 1, 2].map(i => lerp(h.a[i], pole[i], .3)), qd = vD(q, dn); pole = vN([q[0] - dn[0] * qd, q[1] - dn[1] * qd, q[2] - dn[2] * qd]); } h.b = pole;
        eu = vN([dn[0] * ca + pole[0] * sa, dn[1] * ca + pole[1] * sa, dn[2] * ca + pole[2] * sa]);
        const el = vA(sh, eu, a); ef = vN([T0[0] - el[0], T0[1] - el[1], T0[2] - el[2]]);
      }
      const w = ik.w;
      du = vN([lerp(du[0], eu[0], w), lerp(du[1], eu[1], w), lerp(du[2], eu[2], w)]);
      df = vN([lerp(df[0], ef[0], w), lerp(df[1], ef[1], w), lerp(df[2], ef[2], w)]);
    }
    const el = vA(sh, du, FIG.uarm), hand = vA(el, df, FIG.farm);
    arms.push({ sh, el, hand });
  }
  let prop = lift; for (const A of arms) prop = Math.max(prop, 1.9 - A.hand[2], 1.7 - A.el[2], 2.6 - A.sh[2]); lift = lerp(prop, lift, lay);
  lift = dz != null ? Math.max(lift, dz) + P.bob : lift + p.jz + P.bob;
  if (lay) {
    const g = -lift, back = [-u2[0], -u2[1]];
    for (const L of legs) { const k = layTo(L.hip, L.knee, FIG.thigh, g + 2.4, back), a = layTo(k, vA(L.ank, d3(k, L.knee), 1), FIG.shin, g + 2.3, back), t = layTo(a, vA(L.toe, d3(a, L.ank), 1), FIG.foot, g + 2.1, f2), d = vN(d3(t, a)); L.knee = k; L.ank = a; L.toe = t; L.heel = vA(a, d, -1.2); L.heel[2] = Math.max(L.heel[2], g + 1.9); }
    for (const A of arms) { const z = Math.max(A.sh[2], g + 2.6), e = layTo([A.sh[0], A.sh[1], z], [A.el[0], A.el[1], A.el[2] + z - A.sh[2]], FIG.uarm, g + 1.9, u2), h = layTo(e, vA(A.hand, d3(e, A.el), 1), FIG.farm, g + 1.9, u2); A.sh = [A.sh[0], A.sh[1], z]; A.el = e; A.hand = h; }
  }
  const cw = vA(o, u2, CH_W), all = [o, neck, hc, cw]; for (const L of legs) all.push(L.hip, L.knee, L.ank, L.heel, L.toe); for (const A of arms) all.push(A.sh, A.el, A.hand);
  for (const v of all) v[2] += lift;
  // torso and shorts as boxes (their outline on screen is worked out when drawing)
  const box = (h0, h1, w0, w1, d0, d1) => { const q = []; for (const [h, w, d] of [[h0, w0, d0], [h1, w1, d1]]) for (const a of [-1, 1]) for (const b of [-1, 1]) q.push(vA(vA(vA(o, u2, h), r2, a * w), f2, b * d)); return q; };
  const hm = [(arms[0].hand[0] + arms[1].hand[0]) / 2, (arms[0].hand[1] + arms[1].hand[1]) / 2, (arms[0].hand[2] + arms[1].hand[2]) / 2];
  const A0 = arms[0], fa = vN([A0.hand[0] - A0.el[0], A0.hand[1] - A0.el[1], A0.hand[2] - A0.el[2]]);
  const ball = p.gk || p.carryC ? (p.bH && p.gk ? vA(A0.hand, fa, BR * .85) : vA(vA(hm, f2, 1.8), u2, 1)) : vA(hm, u2, BR + .8);
  // where the shadow falls: a disc when upright, a long smear when lying or sliding
  const bx = (legs[0].ank[0] + legs[1].ank[0]) / 2, by = (legs[0].ank[1] + legs[1].ank[1]) / 2, L = Math.hypot(hc[0] - bx, hc[1] - by);
  const shadow = L > 9 ? { x: (hc[0] + bx) / 2, y: (hc[1] + by) / 2, rx: L / 2 + 6, ry: 6.5, rot: Math.atan2(hc[1] - by, hc[0] - bx) } : { x: p.x, y: p.y, rx: 10.5, ry: 10.5, rot: 0 };
  return { o, u2, r2, legs, arms, neck, hc, fh, rh, uh, f2, rp: Hp.r, fp: Hp.f, cw, rc: Ch.r, fc: Ch.f, chest: vA(o, u2, 9), shirt: box(3.8, FIG.torso - .6, 5.2, 6.6, 3.7, 4.1), shorts: box(-1.2, 5, 5.4, 5.4, 3.8, 3.8), ball, shadow, lift, jz: p.jz };
}
// a limb that would go through the grass lies along it instead: b, the far end of a piece l long from a, no lower than z (k: which way it goes if it was heading straight down)
function layTo(a, b, l, z, k) {
  if (b[2] >= z) return b;
  const d = clamp(z - a[2], -l, l), x = b[0] - a[0] + k[0] * .8, y = b[1] - a[1] + k[1] * .8, h = hyp(x, y) || 1, w = Math.sqrt(l * l - d * d); return [a[0] + x / h * w, a[1] + y / h * w, a[2] + d];
}
function bodies(dt) { for (const p of S.players) body(p, dt); }
// how far the keeper's hands are reaching for the ball (0 not at all, 1 fully), and where to. In a dive the hands follow the
// ball a little in the last moments (the body can't change course, but the arms can adjust by a few centimetres).
function keeperReachTick(p, dt) {
  if (p.state === 'gk') return;   // (gmTick has his hands)
  const K = p.ka, D = p.dv, b = S.ball;
  let w = 0;
  if (p.state === 'dive' && D) {
    w = D.land || p.holding || S.now - D.at > D.tc + .05 && (b.owner || b.inNet || p.team.dir * b.vx > -60 || p.team.dir * (b.x - p.x) < -8) ? 0 : ease((S.now - D.at) / .1);
    if (p.ik && !D.land) {
      const m = !b.owner ? simFlight(b, p.x, .6) : null;
      p.ik.x = p.x; p.ik.y = D.ty + (m ? clamp(m.y - D.ty, -14, 14) * .9 : 0); p.ik.z = D.tz + (m ? clamp(m.z - D.tz, -14, 14) * .9 : 0);
    }
  } else if (p.state === 'run' && K && K.shot && !K.plan && !p.holding && !b.owner && S.now - K.shot.t0 > K.shot.react) {
    // he's seen it and it's coming at him: the hands go straight to where it's heading, down for a low one, before anything else
    const m = simFlight(b, p.x, .6);
    if (m && Math.abs(m.y - p.y) < 46 && m.z < 70) { w = 1; if (!p.ik) p.ik = { x: p.x, y: m.y, z: m.z, w: 0, ty: m.y, tz: m.z }; p.ik.x = p.x + p.team.dir * 9; p.ik.y = m.y; p.ik.z = Math.max(4, m.z); }
  } else if (p.state === 'run' && K && K.plan && !p.holding) {
    if (K.plan.kind === 'dive') w = K.plan.phase === 'load' ? .25 * ease(K.plan.lt / KD.load) : 0;
    else { w = 1; if (p.ik) { const m = !b.owner ? simFlight(b, p.x, .6) : null; p.ik.x = p.x + p.team.dir * 9; if (m) { p.ik.y = K.plan.ty + clamp(m.y - K.plan.ty, -18, 18) * .95; p.ik.z = K.plan.tz + clamp(m.z - K.plan.tz, -18, 18) * .95; } } }
  }
  if (p.ik) { p.ik.w += (w - p.ik.w) * Math.min(1, dt * (w > p.ik.w ? 16 : p.state === 'dive' ? 11 : 6)); if (w === 0 && p.ik.w < .02) p.ik = null; }
}
// the sim side: runs every tick, keeps the smooth bits (stride, head turn, arm raises) moving
function body(p, dt) {
  const sp = hyp(p.vx, p.vy), st = p.state, b = S.ball, run = st === 'run';
  p.kT += dt; p.hdT += dt; p.rT += dt; p.cT += dt; p.pT += dt;
  if ((p.wind || p.tap) && b.owner !== p && !(p.wind && p.wind.pen)) { p.wind = null; p.tap = null; }
  p.mv += ((run ? sp / RUN : 0) - p.mv) * Math.min(1, 12 * dt);
  p.ro += ((p.gk && run && p.rush && !p.holding && sp > 105 ? 1 : 0) - p.ro) * Math.min(1, 9 * dt);
  // a keeper in his stance shuffles: short quick steps rather than strides
  if (p.ru) { const R = p.ru; R.b += dt; if (!R.on) R.tw = clamp(R.tw + (sp < 9 && !p.plw ? 4 : -4) * dt, 0, 1); if (!R.tw) R.so = 0; }
  if (run && sp > 8 && !(p.ru && p.ru.on)) p.ph = (p.ph + (p.gk && !p.free ? lerp(sp / (p.gw > .4 ? 9 + .22 * sp : 26 + .46 * sp), cadence(sp), p.ro) : p.wk ? sp / p.wk : cadence(sp)) * TAU * dt) % TAU;
  // how hard he's speeding up or slowing down, and how sharply he's turning (for the lean)
  if (dt > 0) {
    const kA = Math.min(1, 6 * dt), hd = sp > 25 ? Math.atan2(p.vy, p.vx) : null;
    p.aF += (clamp((sp - (p.sp0 || 0)) / dt, -2500, 2500) - p.aF) * kA; p.sp0 = sp;
    p.tr += ((hd != null && p.hd != null ? clamp(angDiff(p.hd, hd) / dt, -8, 8) : 0) - p.tr) * kA; p.hd = hd;
  }
  let yaw = p.face;
  if (p.fl && (st === 'hurt' || st === 'fallen' || st === 'getup')) yaw = p.fl.yaw;
  else if (st === 'fallen') yaw = p.lyYaw;
  else if (st === 'getup' && p.gKind === 'fallen') yaw = p.lyYaw + angDiff(p.lyYaw, p.face) * ease((1 - p.stT / p.stN) * 1.3);
  else {
    const wk = p.kT < .4 ? ease(p.kT / .05) * (1 - ease((p.kT - .2) / .16)) : 0, wh = p.hdT < .44 ? ease(p.hdT / .05) * (1 - ease((p.hdT - .22) / .18)) : 0;
    const wr = p.rT < .45 ? ease(p.rT / .06) * (1 - ease((p.rT - .22) / .2)) : 0;
    if (wk > 0) yaw += angDiff(yaw, p.kDir) * wk;
    if (wr > 0) yaw += angDiff(yaw, p.rDir) * wr;
    if (wh > 0) yaw += angDiff(yaw, p.hdDir) * wh;
    // a keeper near his goal never twists round to face it, even for a catch or a header
    if (p.gk && gkNear(p) && !p.free) { const fw = gkOut(p); yaw = fw + clamp(angDiff(fw, yaw), -1.1, 1.1); }
  }
  if (p.yo) yaw += p.yo;
  p.yaw = yaw;
  if (p.ln || p.dv && st !== 'run') { p.dF = 1; p.dR = 0; } else if (sp > 25) { const a = Math.atan2(p.vy, p.vx) - yaw, k = Math.min(1, 10 * dt); p.dF += (Math.cos(a) - p.dF) * k; p.dR += (Math.sin(a) - p.dR) * k; const l = hyp(p.dF, p.dR) || 1; p.dF /= l; p.dR /= l; }
  p.look += ((run ? clamp(angDiff(yaw, Math.atan2((p.eye || b).y - p.y, (p.eye || b).x - p.x)) + p.shk, -1, 1) : 0) - p.look) * Math.min(1, 9 * dt);
  if (p.ln && p.ln.at !== S.now) lnFade(p, dt);
  const k10 = Math.min(1, 10 * dt);
  const set = p.gk && !p.free && (run || st === 'gk') && !p.holding && !p.dist ? (1 - p.ro) * Math.max(st === 'gk' ? 1 : 0, p.setW || 0, hyp(b.x - p.x, b.y - p.y) < 420 ? .8 : 0, S.phase === 'pens' ? 1 : 0) : 0;
  p.gw += (set - p.gw) * Math.min(1, 10 * dt);
  p.spW += ((p.gk && run && !p.holding && p.spread ? 1 : 0) - p.spW) * Math.min(1, 9 * dt);
  if (p.gk) keeperReachTick(p, dt);
  p.hw += ((p.holding ? 1 : 0) - p.hw) * Math.min(1, 14 * dt);
  p.aw += ((p.armsUp && run ? 1 : 0) - p.aw) * k10;
  p.sw += ((p.sad && run ? 1 : 0) - p.sw) * k10;
  p.tw += ((p.stagger > 0 && run ? 1 : 0) - p.tw) * Math.min(1, 16 * dt);
  p.jw += ((p.jz > 1.5 ? 1 : 0) - p.jw) * Math.min(1, 20 * dt);
  p.blink -= dt; if (p.blink < -.13) p.blink = rnd(2, 6);
  const up = st === 'getup' && p.gKind === 'dive' && p.dv; if (up) { const u = 1 - p.stT / p.stN; upHands(p, u); if (p.dv.up === 'quick' && u > DUP.quick.on) p.face += angDiff(p.face, gkOut(p) + clamp(angDiff(gkOut(p), Math.atan2(b.y - p.y, b.x - p.x)), -1.1, 1.1)) * Math.min(1, 7 * dt); }   // (he's round to the ball by the time he's up)
  const q = poseOf(p); p.rig = rigOf(p, q.P, q.dF, q.dR); if (up) upOver(p, q, 1 - p.stT / p.stN);
}

function confetti(T, cx = S.ball.x, cy = CY) { const cols = [T.kit.shirt, T.kit.trim, PAL.ochreGold, PAL.paperCream]; for (let i = 0; i < 150; i++) PARTS.push({ kind: 'conf', x: cx + rnd(-420, 420), y: cy + rnd(-480, 480), z: rnd(140, 340), vx: rnd(-40, 40), vy: rnd(-40, 40), vz: rnd(-20, 50), life: rnd(2.5, 4), c: cols[i % 4], s: rnd(3, 5), r: rnd(0, 6) }); }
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
    const clash = kitClash(a, b);
    S.teams = [makeTeam(a, 0, 1, false, 'team', true), makeTeam(b, 1, -1, clash, S.diff, false)];
    S.players = S.teams[0].players.concat(S.teams[1].players); fixKeeperKits(); S.ref = makeRef();
    S.short = S.forfeit = -1; S.ball = newBall(); S.human = 0; S.demo = false; S.mode = 'pens'; S.goals = []; S.clock = 0; S.half = 1; S.stats = newStats(); S.recorded = false; PARTS.length = 0; crowdKit();
  }
  S.phase = 'pens'; S.restart = null; S.celebrate = null; S.gone = [];
  S.pk = null; S.pens = { s: 1, gx: PW, kicks: [[], []], first: Math.random() < .5 ? 0 : 1, n: 0, fromMatch, winner: -1 };
  banner('PENALTIES!', !fromMatch && cuPlaying() ? cuRound(CU.B.r) : '');
  pensSetup();
  $('pdots').classList.remove('hidden'); updatePensHud(); updateHud();
}
function pensSetup() {
  const P = S.pens, ti = P.n % 2 === 0 ? P.first : 1 - P.first, T = S.teams[ti], O = S.teams[1 - ti];
  const sh = T.players.slice().sort((a, b) => PEN_ORDER.indexOf(a.pos) - PEN_ORDER.indexOf(b.pos))[Math.floor(P.n / 2) % T.players.length], kp = O.players[0];
  wSet(P, sh, kp);
  placePlayer(sh, PW - SPOT - 48, CY + 16, 0);
  placePlayer(kp, PW - 7, CY, Math.PI); placeRef(PW - SPOT + 70, CY - 210, Math.PI / 2);
  Object.assign(S.ball, { x: PW - SPOT, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, inNet: false, intended: null, last: null, fromSet: 0, spin: 0, gf: 1, qd: 0 });
  Object.assign(P, { shootT: ti, shooter: sh, keeper: kp, stage: 'aim', t: 0, aimY: CY, power: 0, charging: false, shot: null, touched: false, kickAt: 0, diveAt: -9, aiDive: null, fp: null, ey: null, cel: null, sv: null, stop: 0, cut: null, wn: false, hero: null,   // (fp: only while you're in goal)
    humanShoots: S.human === ti, humanKeeps: S.human === 1 - ti, plan: { aimY: CY + rnd(-1, 1) * (GW / 2 - 4), power: rnd(.5, .9), delay: rnd(.9, 1.5) } });
  kp.pl = 0; for (const p of [sh, kp]) { p.act = p.hl = p.hnd = p.wk = null; p.eye = null; p.sad = false; }
  if (wPre(P)) { P.stage = 'watch'; return; }
  if (P.humanShoots) penStart(P); else if (P.humanKeeps) keepStart(P);
  setHint();
}
function penKick(sh, shot) {
  const b = S.ball, dx = S.pens.gx - b.x, dy = shot.aimY - b.y, d = hyp(dx, dy), pow = shot.power;
  const ang = Math.atan2(dy, dx) + rnd(-1, 1) * (.01 + pow * .018), sp = 560 + 500 * pow, t = d / sp * 1.02;
  const h = clamp(6 + Math.pow(pow, 2.4) * 70 + rnd(-5, 5), 2, 120);
  kick(sh, Math.cos(ang) * sp, Math.sin(ang) * sp, (h - b.z + .5 * GRAV * t * t) / t, null); sfx('shot');
}
function pensOutcome() {
  const b = S.ball, P = S.pens, kp = P.keeper;
  if (b.owner === kp) return 'save';
  if (P.fp) { if (fpHit(P) && b.owner === kp) return 'save'; }
  else if (!b.owner && !b.inNet && !P.touched && kp.kickCD <= 0) {
    const h = keeperRigHit(kp);
    if (h) { P.touched = true; keeperSave(kp, h); if (b.owner === kp) return 'save'; }
  }
  if (b.x > PW + BR * .5) {
    if (Math.abs(b.y - CY) < GW / 2 - 1 && b.z < GH - BR * .5) { b.inNet = true; return 'goal'; }
    if (b.x > PW + BR) return P.touched ? 'save' : 'miss';
  }
  if (P.touched && b.vx < 0 && b.x < PW - 30 && (!P.fp || P.fp.k > .3)) return 'save';   // (on its way back out: it can't go in now, so nobody waits for it to roll away)
  if (!P.touched && b.frameAt >= P.kickAt && b.vx < 0 && b.x < PW - 45) return 'miss';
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
  if (P.fk !== (P.n || 0) && P.stage !== 'result' && P.stage !== 'done') { P.fk = P.n || 0; fsPre(P); }
  if (P.cut && wTick(P, dt)) return;   // (the picture's on the team-mates)
  P.t += dt;
  for (const p of S.players) { timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false; }
  if (P.humanKeeps) { penFace(P, dt); fpBody(P); }
  if (kp.state === 'run' && kp.ka && kp.ka.plan) keeperMotor(kp, dt);
  if (P.humanShoots) { penTell(P, dt); penShoot(P, dt); } else if (!P.humanKeeps) lnTick(P, dt, null);
  if (P.stage === 'aim') {
    if (!P.humanShoots && !sh.ru) { P.sd = (sh.st && sh.st.foot === 'L' ? 1 : -1) * P.s; sh.ru = ruMake(P, ruPick(P)); }
    if (!P.humanShoots && P.t > P.plan.delay) { P.shot = { aimY: P.plan.aimY, power: P.plan.power }; P.stage = 'runup'; P.t = 0; }
  } else if (P.stage === 'runup') {
    const hit = ruGo(P, dt);
    if (!P.aiDive && P.t > .25) { const right = Math.sign(P.shot.aimY - CY) || 1, central = Math.abs(P.shot.aimY - CY) < 18; P.aiDive = { side: Math.random() < (kp.sk || kp.team.sk).penGuess ? (central ? 0 : right) : (Math.random() < .5 ? (central ? right : -right) : (central ? -right : 0)), at: 0 }; }
    if (hit) {
      sh.ru = null; sh.face = Math.atan2(P.shot.aimY - b.y, P.gx - b.x);
      penKick(sh, P.shot); P.stage = 'flight'; P.t = 0; P.kickAt = S.now;
      if (P.aiDive) P.aiDive.at = S.now + rnd(-.01, .04);   // a keeper facing a penalty goes as it's struck (he has guessed)
    }
  } else if (P.stage === 'flight' && P.match) {
    penGo(P);
  } else if (P.stage === 'flight') {
    penGuess(P);
    const res = pensOutcome();
    if (res) {
      P.stage = 'result'; P.t = 0; P.res = res; ambLevel(.05); P.kicks[P.shootT].push(res === 'goal');
      banner(res === 'goal' ? 'GOAL!' : res === 'save' ? 'SAVED!' : penWhy(), (res === 'save' ? P.keeper : P.shooter)?.name);
      if (res === 'goal') crowdEvent('goal', P.shootT, 0, 3); else { if (res === 'save') { penCel(P); crowdEvent('goal', 1 - P.shootT, 0, P.sv ? 4 : 2.6); } crowdEvent('miss', P.shootT, 1, res === 'save' ? 3 : 1.9); }
      if (P.ey) eyPick(P); else hPick(P); const own = P.hero || P.ey && P.ey.r;
      if (res === 'goal') { confetti(S.teams[P.shootT]); sh.armsUp = !own; } else if (!own) { sh.act = { K: HANDS.pen.miss, t: 0, dur: 2.6 }; }
      penNoise((res === 'goal') === (P.shootT === S.human), P.crit ? 1.2 : .9, res === 'save' && P.fp && P.fp.got ? .16 : .04);
      updatePensHud(); updateHud();
    }
  } else if (P.stage === 'result') {
    const er = P.ey && P.ey.r; if (er) eyTick(P, dt); else if (P.hero) hTick(P, dt, false); else penAfter(P); if (P.res === 'save') celTick(P);
    const wn = pensWinner(P.kicks);
    if (er ? er.done : P.cel ? P.cel.over : P.t > (wn >= 0 ? .95 : P.hero ? .85 : P.humanShoots && P.res !== 'save' ? 2.5 : 1.9)) {
      if (P.cut || S.fs) return;
      if (P.fr !== P.n) { P.fr = P.n; if (fsPost(P, wn)) return; }
      if (!P.wn) { P.wn = true; if (!er && wPost(P, wn)) return; }
      sh.armsUp = false; kp.armsUp = false; kp.eye = null; P.n++;
      if (wn >= 0) { P.stage = 'done'; P.t = 0; P.winner = wn; P.cel = null; endStart(P, wn); } else { pensSetup(); return; }
    }
  } else if (P.stage === 'done') { endTick(P, dt); if (P.end.over) { $('pdots').classList.add('hidden'); showResult(); } return; }
  wIdle(P, dt); physicsPlayers(dt);
  if (kp.state === 'run' && P.stage !== 'flight' && P.stage !== 'result') kp.y = clamp(kp.y, CY - GW * .2, CY + GW * .2);
  { const o = P.cel ? P.sv && KACT[P.sv] && KACT[P.sv].far || 90 : 34; kp.x = P.s > 0 ? clamp(kp.x, PW - o, PW - 2) : clamp(kp.x, 2, o); }   // (celebrating, he can come out)
  if (P.stage === 'aim' && !P.humanShoots && sh.ru) { sh.x = P.mx; sh.y = P.my; }
  ballTick(dt);
  bodies(dt); hBall(P);
}
// ----- a penalty in a match -----
// A foul in the box. The ref's scene, the card and the replay run as for any foul, then (under a wipe) everyone's in his place. It's the same
// penalty as in a shootout until the ball is struck; from there it's ordinary play, so a rebound, a corner or a goal kick just happens.
// S.pk: the penalty that's just been struck. live: until somebody or something has touched it, the keeper is still facing the kick.
const pX = (P, a) => P.s > 0 ? a : PW - a;     // (written for the goal on the right; the other end is its mirror)
const penP = () => S.phase === 'pens' ? S.pens : S.pk;
const penTaker = T => { let r = null, m = -1; for (const p of T.players) { if (p.gk) continue; const v = p.st ? p.st.fin * .6 + p.st.cmp * .4 : 50; if (v > m) { m = v; r = p; } } return r; };
function penBegin(R) {
  const T = S.teams[R.team], O = S.teams[1 - R.team], s = T.dir, P = { match: true, s, gx: oppGoalX(T), kicks: null }, sh = T.players.includes(R.taker) ? R.taker : penTaker(T), kp = O.players[0];
  const at = (a, y) => [pX(P, a), y], look = (x, y) => Math.atan2(CY - y, pX(P, PW - SPOT) - x);
  // outside the box and the arc, ready to follow it in; a few stay back
  const by = o => (p, q) => o.indexOf(p.role) - o.indexOf(q.role), A = T.players.filter(p => !p.gk && p !== sh).sort(by('FMD')), D = O.players.filter(p => !p.gk).sort(by('DMF'));
  const edge = [], nA = Math.min(5, Math.max(0, A.length - 3)), nD = Math.max(0, D.length - 2); for (let i = 0; i < 5; i++) { if (i < nD) edge.push(D[i]); if (i < nA) edge.push(A[i]); } for (let i = 5; i < nD; i++) edge.push(D[i]);
  edge.forEach((p, i) => { const y = CY + (i % 2 ? 1 : -1) * (146 + (i >> 1) * 48 + rnd(-8, 8)), x = pX(P, PW - BOX_D - 20 - rnd(0, 16)); placePlayer(p, x, y, look(x, y)); });
  A.slice(nA).forEach((p, i, l) => { const [x, y] = at(PW * .56 + rnd(-30, 30), CY + (i - (l.length - 1) / 2) * 330); placePlayer(p, x, y, look(x, y)); });
  D.slice(nD).forEach((p, i, l) => { const [x, y] = at(PW * .5 + rnd(-30, 30), CY + (i - (l.length - 1) / 2) * 360); placePlayer(p, x, y, look(x, y)); });
  placePlayer(T.players[0], pX(P, 260), CY, s > 0 ? 0 : Math.PI);
  placePlayer(sh, pX(P, PW - SPOT - 48), CY + 16, s > 0 ? 0 : Math.PI); placePlayer(kp, pX(P, PW - 7), CY, gkOut({ x: P.gx })); placeRef(pX(P, PW - SPOT + 70), CY - 210, Math.PI / 2);
  Object.assign(S.ball, { x: pX(P, PW - SPOT), y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, carry: null, placed: false, inNet: false, intended: null, last: null, lastTeam: T.idx, fromSet: 0, spin: 0, gf: 1, qd: 0 }); calm(S.ball); GL.lastBall = null;
  Object.assign(P, { shootT: T.idx, shooter: sh, keeper: kp, stage: 'aim', t: 0, aimY: CY, power: 0, shot: null, touched: false, kickAt: 0, diveAt: -9, aiDive: null,
    humanShoots: S.human === T.idx, humanKeeps: S.human === O.idx, plan: { aimY: CY + rnd(-1, 1) * (GW / 2 - 4), power: rnd(.5, .9), delay: S.demo ? .9 : rnd(1.6, 2.4) } });
  for (const p of S.players) { p.pl = 0; p.act = p.eye = null; p.re = null; }
  S.phase = 'pens'; S.restart = null; S.pens = P; S.pk = null; S.rp = null; cam.fk = cam.cw = 0; cam.lean = 0; cam.snap = true;
  if (S.human === T.idx) setCtl(T, sh);
  if (P.humanShoots) penStart(P); else if (P.humanKeeps) keepStart(P); else if (!S.demo) sfx('whistle', 1);
  setHint(); updateHud();
}
// struck: play goes on
function penGo(P) {
  S.phase = 'play'; S.pk = P; S.pens = null; P.live = true; S.ball.placed = false; S.lastKick.kind = 'pen'; if (goalMode === 'off') REC.n = 0; S.stats.shots = (S.stats.shots || 0) + 1;
  P.shooter.eye = null; if (!S.demo) cam.ph = S.now + 9; updateHud();
  if (P.humanKeeps) { const T = P.keeper.team; setCtl(T, nearestTo(T, S.ball.x, S.ball.y, true)); }   // (yours for the rebound)
}
function pkTick(dt) {
  const P = S.pk, b = S.ball; if (!P) return; P.t += dt;
  if (!P.live) { if (S.now - P.outAt > 4) S.pk = null; return; }
  const fr = b.frameAt >= P.kickAt, kp = b.last === P.keeper || b.owner === P.keeper;
  if (!fr && !b.owner && b.last === P.shooter && S.now - P.kickAt < 1.4) return;
  penOver(P, P.fp && P.fp.got ? .75 : .2);   // (a catch: long enough to see it held)
  if (S.demo) return;
  if (kp) { banner('SAVED!'); penNoise(P.humanKeeps, P.crit ? 1.2 : .9, .12); crowdEvent('goal', 1 - P.shootT, 0, P.fp ? 4 : 2.6); crowdEvent('miss', P.shootT, P.s > 0 ? 1 : 0, 3); } else if (fr) { banner(penWhy()); penNoise(P.humanKeeps, .8); }
}
function penOver(P, hold) { P.live = false; P.outAt = S.now; P.keeper.pl = 0; cam.ph = S.now + hold; cam.pd = hold < .5 ? .5 : .8; if (!S.demo) setHint(); }
// it's gone out without anyone touching it
function penWide() {
  const P = S.pk; if (!P) return;
  if (P.live) { penOver(P, .8); if (!S.demo) { banner(penWhy()); penNoise(P.humanKeeps, .8); } }
  if (S.now - P.kickAt < 2) P.shooter.act = { K: HANDS.pen.miss, t: 0, dur: 2.6 };
  S.pk = null;
}
// the keeper while it's on its way: his dive's already decided (or yours to make)
function pkKeeper(P, dt) {
  const kp = P.keeper; if (P.humanKeeps) fpBody(P); else kp.faceTo = gkOut(kp);
  if (P.kd != null && S.now >= P.kd) { P.kd = null; penDive(P); }
  penGuess(P); if (kp.state === 'run' && kp.ka && kp.ka.plan) keeperMotor(kp, dt);
}
// (a keeper facing the computer's penalty goes the way he's guessed)
function penGuess(P) {
  const kp = P.keeper; if (!(P.aiDive && P.aiDive.at && S.now >= P.aiDive.at && kp.state === 'run')) return;
  const bz = S.ball.z + S.ball.vz * .3 - .5 * GRAV * .09; if (P.aiDive.side) startDive(kp, P.aiDive.side, 90, .25, (bz - 8) / 55); else kp.jvz = 200 * JUMP; P.aiDive = null;
}
// ----- their penalty: you're in goal, seen through the keeper's own eyes -----
// The gloves follow the mouse (or the arrow keys) at a keeper's pace, not instantly. The ball's stopped if they're there when it arrives:
// well behind it he holds it, nearer the edge it comes off them. His body isn't drawn, but it goes where the gloves go, so it's in the
// right place when the view swings back out for a rebound.
const SAVE = {
  // T: how long the ball takes   size: of the gloves   v: how fast they go   near, far: how wide he aims   hi: how high   mid: how often down the middle
  // curl: bend   slop: how far off he can be   flip: how often he goes the other way if you've moved early   tell: is his run-up honest   grab: how much of the glove holds it
  easy:   { T: .65, size: 1.15, v: 470, near: 30, far: 90, hi: 46, mid: .2,  curl: 0,   slop: 4, flip: 0,   tell: true,  grab: .62 },
  normal: { T: .53, size: .95,  v: 440, near: 35, far: 90, hi: 50, mid: .15, curl: .22, slop: 5, flip: .45, tell: false, grab: .55 },
  hard:   { T: .48, size: .86,  v: 430, near: 55, far: 95, hi: 58, mid: .15, curl: .4,  slop: 5, flip: .7,  tell: false, grab: .48 }
};
const FPX = 8, FPR = [17, 12.5];    // how far in front of the line the gloves are, and how far they reach (with the ball's own size)
const FPY = GW / 2 - 4, FPZ = [7, GH - 3];   // how far across and how high they go: post to post, grass to bar
function keepStart(P) {
  const L = SAVE[S.diff] || SAVE.normal, sh = P.shooter, mid = Math.random() < L.mid, side = mid ? 0 : Math.random() < .5 ? -1 : 1;
  P.fp = { y: CY, z: 26, vy: 0, vz: 0, ty: CY, tz: 26, L, got: false, k: 9 };
  P.aim = { y: mid ? rnd(-16, 16) : side * rnd(L.near, L.far), z: Math.random() < .45 ? rnd(1, 8) : rnd(8, L.hi) };
  P.rs = L.tell ? side : Math.floor(Math.random() * 3) - 1;      // on Easy he shoots the way he's running
  P.land = P.inAt = null; P.kickAt = 0; P.stage = 'wait'; P.sd = (sh.st && sh.st.foot === 'L' ? 1 : -1) * P.s; const R = ruMake(P, ruPick(P), L.tell ? (P.rs ? P.rs === -P.sd ? 36 : -15 : 4) : null);
  P.crit = penCrit(P); P.beat = 0; P.slow = 0; P.blown = P.dvd = P.fpDone = false; P.go = P.plan.delay + .5 + (P.crit ? .9 : 0); P.stop = 0; P.cel = null; P.br = .9; P.bo = false; P.stp = -1;
  if (P.crit && !S.demo) { const w = g => { const k = P.kicks.map(a => a.slice()); k[P.shootT].push(g); return pensWinner(k); }; if (P.match) banner('BIG SAVE', 'needed here'); else banner('SAVE THIS', w(false) === 1 - P.shootT ? 'to win it' : 'or you\'re out'); }
  placePlayer(sh, P.mx, P.my, Math.atan2(CY - P.my, pX(P, PW - SPOT) - P.mx)); sh.ru = R; sh.act = { K: HANDS.pen.breath, t: 0, dur: 1.9 };
}
// him: he waits for the whistle, runs up and hits it
function penFace(P, dt) {
  const sh = P.shooter, b = S.ball, A = P.aim, L = P.fp.L;
  if (P.stage === 'wait' || P.stage === 'go') { P.br -= dt; if (P.br <= 0) { breath(P.bo, P.stage === 'go' ? .11 : .06); P.br = P.bo ? 1 : .62; P.bo = !P.bo; } }
  if (P.stage === 'wait') {
    sh.faceTo = Math.atan2(b.y - sh.y, b.x - sh.x); sh.eye = { x: P.gx, y: CY };
    if (!P.blown && P.t > .5) { P.blown = true; sfx('whistle', 1); if (S.ref) S.ref.re = { k: 'whistle', t: 0, dur: .8 }; }
    if (P.crit) { P.beat -= dt; if (P.beat <= 0) { P.beat = .7; penBeat(P, 1); crowdEvent('chance', P.shootT, P.s > 0 ? 1 : 0); } }
    if (P.t > P.go) { P.stage = 'go'; P.t = 0; P.beat = .12; sh.act = null; ambLevel(.012); $('hint').classList.add('off'); }
  } else if (P.stage === 'go') {
    const hit = ruGo(P, dt);
    // all you can hear: your own heart, and his boots
    P.beat -= dt; if (P.beat <= 0) { P.beat = .5; penBeat(P, P.crit ? 1.25 : .7); }
    { const k = Math.floor(sh.ph / Math.PI); if (k !== P.stp) { P.stp = k; sfx('step', .5 + Math.min(.6, P.t * .5)); } }
    if (!hit) return;
    const off = P.fp.y - CY; if (Math.abs(off) > 30 && Math.random() < L.flip) A.y = -Math.sign(off) * rnd(L.near, L.far);   // (you've gone early: he's seen it)
    const y = CY + A.y + (Math.random() + Math.random() + Math.random() - 1.5) * 2 * L.slop, spin = rnd(-1, 1) * L.curl;
    P.T = L.T * rnd(.94, 1.06); const [vx, vy, vz] = penSolve(y, A.z, P.T, spin);
    sh.ru = null; sh.eye = null; kick(sh, vx, vy, vz, null); b.spin = spin; sh.vx *= .5; sh.vy *= .5; sfx('boom', P.crit ? 1.15 : 1); crowdPlay('gasp', .5);
    P.stage = 'flight'; P.t = 0; P.kickAt = S.now; ambLevel(.05); P.land = L.tell ? fpLand(P) : null;
  }
}
// the gloves
function fpTick(dt) {
  const P = penP() || cam.pP, g = P && P.fp; if (!g || S.phase !== 'pens' && S.now - P.kickAt > 4) return;
  const iv = inputVec(), L = g.L, keysOn = S.phase === 'pens' || P.live; g.k += dt;
  if (keysOn && (iv.x || iv.y)) { PTR.mv = false; g.ty -= iv.x * P.s * L.v * dt; g.tz -= iv.y * L.v * dt; }
  else if (PTR.mv && fpOn()) {
    const [o, z] = fpAim(PTR.x / W * 2 - 1, 1 - PTR.y / H * 2); g.ty = CY - P.s * o; g.tz = z;
  }
  g.ty = clamp(g.ty, CY - FPY, CY + FPY); g.tz = clamp(g.tz, FPZ[0], FPZ[1]);
  const dy = g.ty - g.y, dz = g.tz - g.z, d = hyp(dy, dz) || 1, v = Math.min(L.v, d * 16), k = Math.min(1, dt * 30);
  g.vy += (dy / d * v - g.vy) * k; g.vz += (dz / d * v - g.vz) * k; g.y += g.vy * dt; g.z += g.vz * dt;
  const b = S.ball; if (P.inAt == null && P.kickAt && S.now >= P.kickAt && !b.owner && (b.x - P.gx) * P.s > 2 && Math.abs(b.y - CY) < GW / 2 && b.z < GH) P.inAt = S.now;
}
// the body behind them
function fpBody(P) {
  const kp = P.keeper, g = P.fp, dy = g.y - kp.y; if (kp.state !== 'run') return;
  kp.faceTo = gkOut(kp); kp.dvx = 0;
  if (P.stage === 'result') { kp.dvy = 0; return; }
  if (P.stage !== 'flight') { kp.dvy = clamp((CY + (g.y - CY) * .3 - kp.y) * 5, -120, 120); return; }
  const left = P.kickAt + P.T - S.now;
  if (!P.dvd && left < .24 && Math.abs(dy) > 24) {
    P.dvd = true; const K = keeperMind(kp), tz = clamp(g.z - BR, 3, 62);
    K.plan = { kind: 'dive', dir: Math.sign(dy), ty: g.y, tz, arr: S.now + Math.max(.2, left), t: 0, phase: 'load', lt: KD.load * .4, wrong: 0 };
    kp.ik = { x: kp.x, y: g.y, z: tz, w: 0, ty: g.y, tz };
  }
}
// the ball reaching the gloves: is it theirs?
function fpHit(P) {
  const b = S.ball, g = P.fp, L = g.L, kp = P.keeper, X = pX(P, PW - FPX);
  if (P.fpDone || b.owner || (b.px - X) * P.s > 0 || (b.x - X) * P.s < 0) return false;
  P.fpDone = true;
  const u = clamp((X - b.px) / (b.x - b.px || 1), 0, 1), y = lerp(b.py, b.y, u), z = lerp(b.pz, b.z, u), dy = y - g.y, dz = z + BR - g.z, e = Math.hypot(dy / (FPR[0] * L.size), dz / (FPR[1] * L.size));
  if (e > 1) return false;
  const sp = hyp(b.vx, b.vy), dir = Math.sign(g.y - kp.y); P.touched = true; g.k = 0; g.hit = { y: dy * -P.s / (FPR[0] * L.size), z: dz / (FPR[1] * L.size) }; g.hit.s = Math.sign(g.hit.y) || 1; cam.shake = Math.max(cam.shake, STILL.matches ? 5 : P.crit ? 10 : 8); P.stop = P.crit ? .15 : .1; sfx('smack', P.crit ? 1.15 : 1);
  if (Math.abs(g.y - kp.y) > 42) kp.y = g.y - dir * 38;            // (never further from his gloves than his arms are long)
  kp.x = pX(P, PW - 26); kp.vx = Math.abs(kp.vx) * -P.s;             // (and out in front of his line, so a ball he's holding can't cross it as he lands)
  b.x = X; b.y = y; b.z = Math.max(0, z); b.intended = null; b.last = kp; b.lastTeam = kp.team.idx; calm(b); kp.kickCD = .4; S.stats.saves++;
  if (e < L.grab) {
    b.owner = kp; kp.holding = true; kp.holdT = rnd(.9, 1.5); b.vx = b.vy = b.vz = 0; kp.gotBallAt = S.now; kp.cT = 0; kp.cH = clamp((b.z - 6) / 50, 0, 1); g.got = true; g.c = { y: dy, z: dz }; sfx('catch');
    return true;
  }
  // off the edge of them: it goes the way it was already missing them, and the finer the touch the less it comes back out
  const f = clamp((e - L.grab) / (1 - L.grab), 0, 1), n = hyp(dy, dz) || 1; if (f > .5) P.slow = .5;   // (fingertips: time to see it)
  b.vx = -P.s * sp * lerp(.24, .12, f); b.vy = b.vy * .35 + dy / n * sp * lerp(.3, .4, f) + (Math.sign(y - CY) || 1) * sp * .16 + rnd(-25, 25); b.vz = Math.max(20, dz / n * sp * .25 + rnd(30, 90));
  kp.pT = 0; kp.pH = clamp((b.z - 6) / 50, 0, 1); kp.pSide = 1; sfx('parry');
  return true;
}
const fpOn = () => !!(!fsOn() && cam.pw > .97 && cam.pP && cam.pP.fp && !cam.pP.cel && !cam.pP.end && !(cam.pP.cut && cam.pP.cut.on) && GL.cam && !replayOn() && !gsOn());
// ----- he's kept it out (a shootout only: in a match the ball's still live) -----
// Not every time: a save that wins it or keeps them in it always gets a scene, an ordinary one about half the time and never twice running
// (he just clenches a fist). shush: one a shootout, whoever gets there first. h: how high he jumps, j: when   far, low: where the camera ends up
const CEL = { roar: { dur: 2.7, h: 105, j: [0] }, sky: { dur: 2.6, h: 125, j: [.2] }, big: { dur: 3.1, h: 150, j: [.2, 1.24], walk: 0 }, shush: { dur: 4.3, h: 0, j: [], walk: 15 } };
function penCel(P) {
  const M = P.svM || (P.svM = { shush: false, had: false }), k = P.kicks.map(a => a.slice()), w = pensWinner(k);
  k[P.shootT].splice(-1, 1, true); const big = w === 1 - P.shootT || pensWinner(k) === P.shootT;
  // (its own bit of chance, so it doesn't use up the game's)
  if (big) P.sv = !M.shush ? 'shush' : w >= 0 ? null : wDeal('kbig', K_BIG); else P.sv = !M.had && wR() < .55 ? S.ball.owner === P.keeper && wR() < .4 ? 'ball' : wDeal('ksave', K_SAVE) : null;
  if (P.sv === 'shush') M.shush = true; M.had = !!P.sv && !big; if (big && P.humanKeeps) M.mine = true;
}
// the picture cuts to him getting up and letting everyone know about it
function celTick(P) {
  const kp = P.keeper, b = S.ball, good = P.humanKeeps; let C = P.cel;
  // (on his feet as quick as he can)
  if (kp.state === 'dive' && kp.dv && kp.dv.land && S.now - kp.dv.land > .08) kp.stT = 0; else if (kp.state === 'getup') kp.stT -= DT * .5;
  if (!P.sv) { if (!P.fp && P.sv !== 0 && kp.state === 'run' && b.owner !== kp && P.t > .1) { P.sv = 0; kp.act = { K: HANDS.pen.fist, t: 0, dur: 1.1 }; } return; }
  if (!C) {
    if (P.t < (P.fp ? P.fp.got ? .8 : .5 : .32)) return;   // (a catch: long enough to see it held)
    C = P.cel = { t: 0, a: 0, on: false, y: kp.y, x: 0, n: 0, hush: false, over: false }; $('hint').classList.add('off'); if (KACT[P.sv]) Object.assign(C, kNew(kp)); else C.K = celVary(P, C); kp.hl = kp.hnd = kp.ev = null;
    if (b.owner === kp) { b.owner = null; kp.holding = false; kp.kickCD = 9; b.vx = -30 * P.s; b.vy = 45; b.vz = 0; }
    if (!good) crowdPlay('roar', P.crit ? .95 : .7, .02, 6500);   // (his fans, now we're down there with them)
  }
  const A = KACT[P.sv]; if (A) {
    C.t += DT; if (A.put && !C.on) { C.on = true; kp.dv = null; kp.ka = null; A.put(P, kp, C); } if (!C.on && kp.state === 'run') { C.on = true; kp.ka = null; kp.free = true; }
    if (C.on) kMove(P, kp, A, C, DT); if (C.a > A.d || C.t > 7) C.over = true; return;
  }
  const D = C.D; C.t += DT; kp.eye = { x: kp.x - 90 * P.s, y: kp.y - 34 }; C.y = lerp(C.y, kp.y, .12); C.x = lerp(C.x, Math.abs(P.gx - kp.x), .12);
  if (!C.on && kp.state === 'run') { C.on = true; kp.act = { K: C.K, t: 0, dur: D.dur }; kp.ka = null; }
  if (C.on) {
    C.a += DT; while (C.n < D.j.length && C.a >= D.j[C.n]) { kp.jvz = D.h * JUMP; C.n++; }
    if (P.sv === 'shush') {
      kp.faceTo = gkOut(kp); if (C.a > .3 && C.a < 2.9) kp.dvx = -D.walk * P.s;
      // the whole place goes quiet for him, then goes up
      if (!C.hush && C.a > .7 && C.a < 2.7) { C.hush = true; CROWD.tm.cheer = [0, 0]; CROWD.tm.sing = [0, 0]; }
      if (C.hush && C.a >= 2.75) { C.hush = false; crowdEvent('goal', 1 - P.shootT, 0, 3.5); crowdEvent('miss', P.shootT, 1, 3); if (!crowdPlay('roar', 1.3, .05)) sfx('goal'); crowdPlay('roar', .8, .15, 900, .72); }
    }
  }
  if (C.a > D.dur + .1 || C.t > 7) C.over = true;
}
const celOn = () => wOn() || (S.phase === 'pens' && S.pens && S.pens.ey && S.pens.ey.r ? S.pens.stage === 'result' && S.pens.ey.r.t > .3 && !S.pens.ey.r.out ? S.pens.ey.r : null : S.phase === 'pens' && S.pens && S.pens.stage === 'result' && S.pens.cel && S.pens.cel.t > .25 ? S.pens.cel : null);
function celSkip() { const w = wOn(); if (w) { w.over = true; return true; } const C = celOn(); if (!C || C.over) return false; C.over = true; C.hush = false; S.pens.keeper.act = null; return true; }
function celCam(P) {
  if (KACT[P.sv]) { const C = P.cel, A = KACT[P.sv]; camTo(KCAM[A.cv](P.keeper, clamp(C.t / A.d, 0, 1.1), C)); return; }
  const C = P.cel, V = C.v, c = GL.cam, sl = P.sv === 'shush', k = ease(C.t / (sl ? 4 : 2.6)), sh = cam.shake * .1 * rnd(-1, 1), d = sl ? lerp(112, 62, k) : lerp(128, 98, k) + 16 * V.z, x = pX(P, PW - Math.max(20, C.x)), up = P.sv === 'sky' || P.sv === 'big' ? 7 : 0;
  c.fov = 38; c.near = 6; c.updateProjectionMatrix(); c.position.set(x - d * P.s, (sl ? lerp(22, 37, k) : lerp(18, 25, k) - up) + sh, C.y - V.m * (sl ? lerp(46, 16, k) : lerp(62, 34, k)) + sh); c.lookAt(x, sl ? lerp(30, 41, k) : lerp(29, 37, k) + up, C.y); c.updateMatrixWorld();
}
// ----- how a shootout ends -----
// Which scene depends on how it finished (endPick); each one in ENDS puts everybody where they belong under the cut (init), tells them what to
// do (tick) and films it (cam). Only after the last kick, so nothing here can change a result. A click, Space or Enter skips it.
// p.fin: a pose held for as long as it's needed (up: arms, back and head only, his legs carry on)   p.lp: a leap to a spot   p.pin: stays put, at height z
// p.free: a keeper who's done keeping turns and runs like anyone else   p.hnd: where his hands are
const FIN = (() => {
  const N = o => mk(Object.assign({ aAR: .2, aAL: .2 }, o)), two = (t, a, k, o) => N(Object.assign({ aTR: t, aAR: a, aKR: k, aTL: t, aAL: a, aKL: k }, o)), hold = (Q, t = 0) => [[t, Q]];
  const legs = { thR: .05, knR: 1.62, abR: .16, thL: .05, knL: 1.62, abL: .16, toe: 1 }, sat = { thR: 1.2, knR: 2.72, abR: .2, thL: 1.2, knL: 2.72, abL: .2, toe: 1 };
  const kn = o => N(Object.assign({}, legs, o)), sz = o => N(Object.assign({}, sat, o)), dip = N({ thR: .95, knR: 1.6, thL: .75, knL: 1.5, pit: .3, hPit: .3, aTR: .3, aTL: .3, aKR: .3, aKL: .3 });
  const down = (...K) => [[0, N({ hPit: .3 })], [.3, dip], [.58, kn({ pit: .22, hPit: .5, aTR: .2, aTL: .2 })], ...K], st = o => N(Object.assign({ abR: .17, abL: .17 }, o));
  const back = o => lying('b', 1.47, 0, Object.assign({ thR: 1, knR: 1.5, abR: .15, thL: .55, knL: .8, abL: .2, aTR: .5, aAR: 1.1, aKR: .5, aTL: .5, aAL: 1.1, aKL: .5, hPit: .2 }, o));
  return {
    stand: hold(st({})), wings: hold(two(.1, 1.42, .1, { pit: -.04, hPit: -.22 })), chest: hold(st(Object.assign({}, two(.05, 1.3, .12), { pit: -.16, hPit: -.38, abR: .2, abL: .2 }))),
    hop: hold(two(2.65, .5, .35, { pit: -.04, hPit: -.28 })), hug: hold(two(1.5, .22, .5, { pit: .14, hPit: -.05 })), pump: hold(N({ aTR: 2.4, aAR: .45, aKR: .7, aTL: .3, aAL: .3, aKL: 1.6, pit: -.04, hPit: -.2 })),
    hips: [[0, st({})], [.5, st({ hip: .6, pit: .03, hPit: -.12 })], [.95, st({ hip: 1, pit: .02, hPit: .1 })], [1.7, st({ hip: 1, pit: .1, hPit: .62 })], [5.2, st({ hip: 1, pit: .11, hPit: .66 })], [6.3, st({ hip: 1, pit: .06, hPit: .4 })]],
    head: hold(st(two(2, .9, 1.9, { hed: 1, pit: .06, hPit: .3 }))), link: hold(st(two(-.12, 1.34, .05, { hPit: .02 }))),
    hang: down([1.15, sz({ pit: .4, hPit: .7, aTR: .3, aTL: .3, aKR: .2, aKL: .2 })]), face: down([1, kn({ pit: .34, hPit: .5, fac: 1 })], [1.7, sz({ pit: .5, hPit: .55, fac: 1 })]),
    bow: down([1.1, sz({ pit: .8, hPit: .5, aTR: 1.9, aTL: 1.9, aKR: .4, aKL: .4 })], [1.6, sz({ pit: 1.32, hPit: .35, aTR: 2.5, aTL: 2.5, aAR: .35, aAL: .35, aKR: .5, aKL: .5 })]),
    sky: down([1.1, kn({ pit: -.26, hPit: -.5, aTR: .1, aTL: .1, aAR: .7, aAL: .7 })], [3.2, kn({ pit: -.2, hPit: -.42, aTR: .1, aTL: .1, aAR: .6, aAL: .6 })], [4, sz({ pit: .35, hPit: .6 })]),
    squat: [[0, st({})], [.6, N(two(1.5, -.05, 1.5, { thR: 1.95, knR: 2.45, abR: .3, thL: 1.95, knL: 2.45, abL: .3, pit: .55, hPit: .5, fac: 1 }))]],
    flat: [[0, st({})], [.35, N({ thR: 1.6, knR: 2.1, thL: 1.5, knL: 2.1, pit: .1, aTR: -.4, aTL: -.4, aAR: .5, aAL: .5 })], [.7, lying('b', .3, 0, { thR: 2, knR: 1.75, thL: 1.7, knL: 1.5, aTR: -.5, aAR: .5, aKR: .1, aTL: -.5, aAL: .5, aKL: .1, hPit: .4 })], [1.25, back({ fac: 1 })]],
    sit: hold(lying('b', .22, 0, { thR: 2, knR: 1.75, abR: .15, thL: 1.55, knL: .75, abL: .2, aTR: 1.3, aAR: .1, aKR: .3, aTL: .2, aAL: .4, aKL: .3, hPit: .65 })),
    pound: hold(sz({ pit: 1.12, hPit: .4, aTR: 1.6, aAR: .3, aKR: .6, aTL: 1.9, aAL: .35, aKL: .5 })), back: hold(back({})), backIn: [[0, kn({ pit: -.3 })], [.35, back({ aTR: 1.2, aTL: 1.2 })]],
    slide: [[0, N({ pit: .1 })], [.22, kn({ pit: .1, aTR: .6, aTL: .6, aAR: .8, aAL: .8 })], [.5, kn(two(1.7, 1.15, .25, Object.assign({}, legs, { pit: -.3, hPit: -.36 })))]],
    knees: [[0, N({})], [.3, dip], [.6, kn({ pit: .1, fac: 1, hPit: .25 })], [2, kn({ pit: .22, fac: 1, hPit: .5 })]], under: hold(sz({ pit: 1.1, hPit: .5, fac: 1 })),
    pile: hold(N({ pit: 1.46, thR: .12, knR: .55, abR: .3, thL: -.1, knL: .3, abL: .3, aTR: 2, aAR: 1, aKR: .5, aTL: 2.1, aAL: .9, aKL: .6, hPit: -.35 })),
    crouch: hold(N(two(1.6, .5, .6, { thR: 1.05, knR: 1.85, abR: .16, thL: 1.05, knL: 1.85, abL: .16, pit: .3, hPit: -.2 }))), carry: hold(st(two(1.9, .3, .9, { hPit: -.18 }))),
    seat: hold(N(two(2.7, .55, .3, { thR: 1.48, knR: 1.42, abR: .5, thL: 1.48, knL: 1.42, abL: .5, pit: -.06, hPit: -.2 }))),
    ears: [[0, st({})], [.45, st({ ear: 1, hPit: -.05, pit: .05 })]], fold: [[0, st({})], [.5, st({ fold: 1, pit: -.05, hPit: -.1, abR: .2, abL: .2 })]],
    climb: hold(st(two(1.75, 1.05, .15, { pit: .16, hPit: -.2, abR: .3, abL: .3 }))), jumpHug: hold(N(two(1.45, .12, .5, { thR: 1.15, knR: 1.75, abR: .5, thL: 1.15, knL: 1.75, abL: .5, pit: .05, hPit: .3 }))), lift: hold(st(two(1.05, .1, .8, { pit: -.14, hPit: -.1 }))),
    pull: [[0, N({})], [.28, two(.45, -.5, 1.2, { pit: .3, hPit: .35 })], [.62, two(2.1, -.05, 1.75, { pit: .12, hPit: .45 })], [.95, two(2.9, .25, .35, { pit: -.06, hPit: -.1 })]],
    whirl: hold(N({ aTR: 2.85, aAR: .3, aKR: .2, aTL: .3, aAL: .7, aKL: .4, pit: -.06, hPit: -.2 })), shrug: [[0, st({})], [.35, st(two(.75, .55, 1.15, { shR: 1.6, shL: 1.6, hPit: .1 }))], [1.4, st(two(.75, .55, 1.15, { shR: 1.6, shL: 1.6 }))], [1.8, st({})]],
    arm: hold(st({ hPit: .3 }))
  };
})();
const FIN_LEG = PK.filter(k => !ACT_K.includes(k));
function finLayer(p, P) {
  const F = p.fin, Q = F.K ? keyPose(F.K, F.t) : null, T = Object.assign({}, P); if (Q && F.f) F.f(Q, F.t, p); else if (F.k === 'hop') { const a = Math.sin(F.t * 6.5 + p.idx * 1.7), b = Math.sin(F.t * 5.3 + p.idx * 2.9); Q.aTR += .4 * a - .15; Q.aTL += .4 * b - .15; Q.aKR += .3 - .3 * a; Q.aKL += .3 - .3 * b; }
  if (Q) for (const k of F.up ? ACT_K : PK) T[k] = Q[k];
  if (Q && !F.up) { T.hPit += .03 * Math.sin(S.now * 1.9 + p.idx); T.pit += .012 * Math.sin(S.now * 2.3 + p.idx * 2); }     // (breathing)
  const w = ease(F.t / (F.from ? .3 : .22)), A = F.from || P; for (const k of PK) P[k] = lerp(A[k], T[k], w);
  F.last = Object.assign({}, P); return Q && !F.up ? w : F.from && F.fl ? 1 - w : 0;
}
// into a pose (from whichever he was in)
function finSet(p, k, up, f) { const o = p.fin; if (o && o.k === k) return; p.fin = { k, K: k ? FIN[k] : null, up: !!up, f, t: 0, from: o && o.last || null, fl: !!(o && o.K && !o.up) }; }

// ---- getting about ----
function eGo(p, x, y, v, near = 4) { const dx = x - p.x, dy = y - p.y, d = hyp(dx, dy), s = d < near ? 0 : Math.min(v, d * 5 + 8); p.dvx = d ? dx / d * s : 0; p.dvy = d ? dy / d * s : 0; return d; }
function eLeap(p, x, y, z, f, T = .42, h = 13, then) { p.lp = { t: 0, T, x0: p.x, y0: p.y, z0: p.jz, x, y, z, h, f0: p.face, f, then }; }
function eMove(dt) {
  const A = S.players;
  for (const p of A) {
    const L = p.lp;
    if (L) {
      L.t += dt; const u = clamp(L.t / L.T, 0, 1); p.vx = p.vy = 0; p.x = lerp(L.x0, L.x, u); p.y = lerp(L.y0, L.y, u); p.jz = Math.max(.001, lerp(L.z0, L.z, u) + L.h * 4 * u * (1 - u)); p.jvz = 0; p.face = L.f0 + angDiff(L.f0, L.f) * ease(u);
      if (u >= 1) { p.lp = null; p.pin = true; p.z = L.z; if (L.then) L.then(p); }
      continue;
    }
    if (p.pin) { p.vx = p.vy = 0; if (p.z > 0) { p.jz = p.z; p.jvz = 0; } if (p.faceTo != null) p.face += angDiff(p.face, p.faceTo) * Math.min(1, 6 * dt); p.faceTo = null; continue; }
    if (p.state === 'slide' || p.state === 'dive') { const f = Math.exp(-(p.state === 'dive' ? 8 : 2.4) * dt); p.vx *= f; p.vy *= f; }
    else { const on = p.state === 'run'; let ax = (on ? p.dvx : 0) - p.vx, ay = (on ? p.dvy : 0) - p.vy; const l = hyp(ax, ay), m = 760 * dt; if (l > m) { ax *= m / l; ay *= m / l; } p.vx += ax; p.vy += ay; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.state === 'run') { const v = hyp(p.vx, p.vy), f = p.faceTo != null ? p.faceTo : v > 22 ? Math.atan2(p.vy, p.vx) : null; if (f != null) p.face += angDiff(p.face, f) * Math.min(1, 9 * dt); }
    p.faceTo = null;
  }
  // nobody stands inside anybody (a man who's down, or up in the air, stays where he is)
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], c = A[j], fa = a.pin || a.lp, fc = c.pin || c.lp; if (fa && fc || a.lp || c.lp || a.z > 4 || c.z > 4) continue;
    const dx = c.x - a.x, dy = c.y - a.y, d = hyp(dx, dy), m = 14.5; if (d >= m || d < 1e-3) continue; const q = (m - d) / (fa || fc ? 1 : 2) / d;
    if (!fa) { a.x -= dx * q; a.y -= dy * q; } if (!fc) { c.x += dx * q; c.y += dy * q; }
  }
}
const eEye = p => { p.eye = { x: p.x + Math.cos(p.face) * 90, y: p.y + Math.sin(p.face) * 90 }; };
// jumping up and down
function eHop(E, p, v = 100) { if (p.jz <= 0 && E.t > p.nj) { p.nj = E.t + rnd(.42, .7); p.jvz = v * rnd(.75, 1.1) * JUMP; } }
// round him: five close in with their arms round him, the rest bouncing behind. E.open: [the way the camera is, how wide a gap to leave for it]
function eRing(E, H, M, v = 235, r0 = 19) {
  if (!E.slots) {
    const L = M.slice().sort((a, b) => hyp(a.x - H.x, a.y - H.y) - hyp(b.x - H.x, b.y - H.y)), g = [L.slice(0, 5), L.slice(5)]; E.slots = new Map();
    g.forEach((q, k) => { q.sort((a, b) => Math.atan2(a.y - H.y, a.x - H.x) - Math.atan2(b.y - H.y, b.x - H.x)); const a0 = q.length ? Math.atan2(q[0].y - H.y, q[0].x - H.x) : 0; const O = E.open; if (O) { const e = a => ((a - O[0]) % TAU + TAU) % TAU; q.sort((a, b) => e(Math.atan2(a.y - H.y, a.x - H.x)) - e(Math.atan2(b.y - H.y, b.x - H.x))); }
      q.forEach((p, i) => E.slots.set(p, [O ? O[0] + O[1] + (TAU - 2 * O[1]) * (i + .5) / q.length : a0 + i * TAU / q.length + k * .3, k])); });
  }
  let n = 0; for (const p of M) {
    if (p.lp || p.pin) { n++; continue; } const [a, k] = E.slots.get(p), r = k ? r0 + 19 : r0, x = H.x + Math.cos(a) * r, y = H.y + Math.sin(a) * r, d = eGo(p, x, y, v * (.94 + .1 * ((p.idx * 7) % 5) / 5), 5);
    p.eye = H; if (d < 26) { n++; p.faceTo = Math.atan2(H.y - p.y, H.x - p.x); finSet(p, k || r0 > 30 ? p.idx % 4 === 3 ? 'pump' : 'hop' : 'hug', true); eHop(E, p, k || r0 > 30 ? 105 : 75); } else if (d < 150) finSet(p, 'hop', true);
  }
  return n;
}
// on top of him: [across, along, how high, which way he lies], in the order they get there. The rest go round
const PILE = [[3, 2, 8, 1.9], [-5, -4, 8.6, -1.1], [2, -7, 15.5, .4], [-2, 6, 16, 3.3], [1, 0, 23, 2.3]];
function ePile(E, H, M, z0 = 0) {
  E.np = E.np || 0; const rest = [];
  M.forEach((p, i) => {
    if (i >= PILE.length) { rest.push(p); return; } if (p.lp || p.pin) return;
    const Q = PILE[i], d = eGo(p, H.x, H.y, 245, 0); p.eye = H; if (d < 160) finSet(p, 'hop', true);
    if (d < 40 && E.np === i && E.t > (E.nl || 0)) { E.np++; E.nl = E.t + .16; finSet(p, 'pile'); eLeap(p, H.x + Q[0], H.y + Q[1], z0 + Q[2], H.face + Q[3], .38, 15 - Q[2] * .35); } else if (d < 40) { p.dvx = p.dvy = 0; eHop(E, p, 80); }
  });
  eRing(E, H, rest, 235, 40);
  for (const p of M) if (p.pin && p.z > 0) { if (p.zz == null) p.zz = p.z; p.z = p.zz + .5 * Math.sin(E.t * 9 + p.idx * 2); }
}
// the losing team in a line at halfway, arms round each other, then down they go
const FALL = ['hang', 'head', 'bow', 'face', 'squat', 'hang', 'flat', 'sky', 'head', 'face'];
function eRow(E, at = .5, x = CX) {
  E.row = E.Lo.filter(p => p !== E.out && !p.gk); const n = E.row.length, k = Math.floor(Math.random() * FALL.length);
  E.row.forEach((p, i) => { placePlayer(p, x, CY + (i - (n - 1) / 2) * 25, 0); p.free = true; p.pin = true; finSet(p, 'link'); p.fin.t = 9; p.dn = at + .35 + Math.abs(i - (n - 1) / 2) * .16 + rnd(0, .9); p.fk = FALL[(i + k) % FALL.length]; });
}
function eRowTick(E) { if (E.row) for (const p of E.row) { if (E.t > p.dn) finSet(p, p.fk); eEye(p); } }
const ePut = (p, x, y, f) => { placePlayer(p, x, y, f); p.free = true; };
// a crowd of team-mates starting from behind the camera: a gap down the middle for it
const eFrom = (E, M, x, y, dx, dy, gap = 26, step = 26) => M.forEach((p, i) => { const l = hyp(dx, dy), ux = dx / l, uy = dy / l, s = (i % 2 ? 1 : -1) * (gap + (i >> 1) * 21 + rnd(-4, 4)), b = (i >> 1) * step + rnd(0, 18); ePut(p, x - ux * b - uy * s, y - uy * b + ux * s, Math.atan2(uy, ux)); p.vx = ux * 200; p.vy = uy * 200; });
const eMix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

// ---- the scenes ----
const ENDS = {
  // you missed it: hands on your hips, and they run past you
  baggio: {
    dur: 9, bt: 5.4,
    init(E) {
      const H = E.H = E.out, K = E.wk; ePut(H, PW - SPOT - 4, CY + 6, Math.PI); finSet(H, 'hips'); H.pin = true;
      ePut(K, PW - 34, CY + (K.y < CY ? -20 : 20), Math.PI); E.tx = PW - 175; E.ty = CY - 235; eFrom(E, E.Wo, H.x - 330, CY, 1, 0, 30, 34);
      const L = E.Lo.filter(p => p !== H); L.forEach((p, i) => { ePut(p, CX + 20 + (i % 3) * 9, CY + (i - 4.5) * 27, 0); p.pin = true; finSet(p, FALL[i % FALL.length]); p.fin.t = 5; });
    },
    tick(E) {
      const K = E.wk, d = eGo(K, E.tx, E.ty, 205, 6); if (d > 40) finSet(K, 'wings', true); else { finSet(K, 'hop', true); eHop(E, K); }
      for (const p of E.Wo) if (E.t < 1.9) { eGo(p, p.x + 200, p.y, 240); if (p.x > PW - SPOT - 150) finSet(p, p.idx % 3 ? 'hop' : 'wings', true); }
      if (E.t >= 1.9) eRing(E, { x: E.tx, y: E.ty }, E.Wo, 250); eEye(E.H);
    },
    cam(E, t) {
      const H = E.H, k = ease(t / 4.1); if (t < 4.1) return [H.x - 96 - 62 * k, H.y - 13 - 9 * k, 21 + 9 * k, H.x, H.y, 33 - 2 * k, 36];
      if (t < 5.6) { const u = (t - 4.1) / 1.5; return [E.tx - 150 + 20 * u, E.ty + 95, 26, E.tx, E.ty, 30, 38]; }
      const u = ease((t - 5.6) / 3.6); return [H.x - 85 - 210 * u, H.y + 26 + 40 * u, 30 + 58 * u, H.x + 40 * u, H.y - 30 * u, 28, 38];
    }
  },
  // they've scored the winner: your keeper, him, then your lot at halfway
  beaten: {
    dur: 8.6, bt: 4.9, open: [2.83, .55],
    init(E) {
      const K = E.H = E.lk, H = E.wh; ePut(K, PW - 34, CY + clamp(K.y - CY, -62, 62), Math.PI); K.pin = true; finSet(K, 'pound', false, (Q, t) => { const a = Math.max(0, Math.sin(t * 5.2)) * (t < 2.4 ? 1 : 0); Q.aTR = 1.6 + .9 * a; Q.aKR = .6 + .9 * a; });
      E.v = Math.floor(Math.random() * 3); ePut(H, PW - 300, CY + 30, Math.PI); H.vx = -150; eFrom(E, E.Wo, PW - 760, CY + 150, 1, -.1, 30); eRow(E, 5.1);
    },
    tick(E) {
      const H = E.wh; eEye(E.lk); if (E.t < 2.55) { if (!E.v) finSet(H, 'wings', true); else finSet(H, 'pump', true, (Q, t) => { Q.aTR = 2.3 + .4 * Math.sin(t * 9); }); eGo(H, PW - 560, CY + 130, E.t < 1.4 ? 0 : 225); for (const p of E.Wo) p.dvx = p.dvy = 0; }
      else {
        const d = eGo(H, PW - 560, CY + 130, 225, 8);
        if (d < 14) { finSet(H, 'hop', true); eHop(E, H); } eRing(E, H, E.Wo, 240);
      }
      eRowTick(E);
    },
    cam(E, t) {
      const K = E.lk, H = E.wh; if (t < 2.55) { const k = ease(t / 2.55); return [K.x - 104 + 14 * k, K.y - 46, 17 + 3 * k, K.x + 8, K.y + 4, 13, 38]; }
      if (t < 4.7) { const k = (t - 2.55) / 2.15; return [H.x - 118 - 22 * k, H.y + 42, 22 + 10 * k, H.x, H.y, 30, 38]; }
      const u = (t - 4.7) / 3.9; return [CX + 132 - 14 * u, CY - 62 + 96 * u, 25 + 5 * u, CX, CY - 30 + 62 * u, 19, 38];
    }
  },
  // your keeper's won it: out he comes, and in they pile
  keeper: {
    dur: 8.6, bt: .6, open: [2.95, .85],
    init(E) {
      const K = E.H = E.wk, L = E.out; ePut(K, PW - 40, CY + clamp(K.y - CY, -45, 45), Math.PI); K.vx = -90; E.tx = PW - 330; E.ty = CY - 40; eFrom(E, E.Wo, E.tx - 400, E.ty, 1, 0, 32);
      ePut(L, PW - SPOT + 10, CY + 128, Math.PI * .8); L.pin = true; finSet(L, 'hips'); E.row = null; eRow(E, 0);
    },
    tick(E) {
      const K = E.H; eEye(E.out); eRowTick(E);
      if (!K.pin && !K.lp) { const d = eGo(K, E.tx, E.ty, 215, 6); finSet(K, 'wings', true, (Q, t) => { Q.aTR += .12 * Math.sin(t * 7); Q.aTL -= .12 * Math.sin(t * 7); }); if (d < 60) { finSet(K, 'backIn'); eLeap(K, E.tx, E.ty, 0, K.face, .5, 5); } }
      if (E.t > 1) ePile(E, K.pin || K.lp ? K : { x: E.tx, y: E.ty, face: K.face }, E.Wo); else for (const p of E.Wo) eGo(p, p.x + 200, p.y, 235);
    },
    cam(E, t) {
      const K = E.H, L = E.out; if (t < 1.75) return [K.x - 118, K.y - 10 * t, 24, K.x, K.y, 30, 40];
      if (t < 5.6) { const u = (t - 1.75) / 3.85, a = 2.55 + .75 * u, r = 150 - 22 * u; return [E.tx + Math.cos(a) * r, E.ty + Math.sin(a) * r, 34 + 26 * u, E.tx, E.ty, 20, 40]; }
      const u = ease((t - 5.6) / 3); return [L.x + 62 + 26 * u, L.y + 74 + 16 * u, 25 + 7 * u, L.x - 12 - 10 * u, L.y - 14 - 12 * u, 32, 40];
    }
  },
  // ---- you scored it ----
  // arms out, and they come from behind and pick you up
  lift: {
    dur: 8, bt: .5, open: [.12, .8],
    init(E) {
      const H = E.H; ePut(H, PW - 380, CY - 20, 0); finSet(H, 'chest'); eFrom(E, E.Wo, H.x - 400, H.y, 1, 0, 14, 30);
      const b = E.Wo.slice().sort((a, c) => htOf(a) - htOf(c)); let j = 0; for (let i = 1; i < b.length - 1; i++) if (htOf(b[i + 1]) - htOf(b[i]) < htOf(b[j + 1]) - htOf(b[j])) j = i; E.cr = [b[j], b[j + 1]];
      E.cr.forEach((p, i) => { ePut(p, H.x - 330, H.y + (i ? -16 : 16), 0); p.vx = 200; }); E.o = E.Wo.filter(p => !E.cr.includes(p)); H.pin = true;
    },
    tick(E) {
      const H = E.H, C = E.cr; let ready = true; eEye(H);
      C.forEach((p, i) => { const s = i ? -1 : 1; if (p.pin) return; const d = eGo(p, H.x - 3, H.y + s * 11.5, 235, 2.5); if (d < 60) { p.dvx = clamp(p.dvx, -90, 90); finSet(p, 'crouch', d > 12); } if (d < 3.5) { p.pin = true; p.x = H.x - 3; p.y = H.y + s * 11.5; p.face = 0; finSet(p, 'crouch'); p.fin.up = false; } else ready = false; });
      if (ready && E.up == null) { E.up = E.t; finSet(H, 'seat'); eLeap(H, H.x, H.y, 19, 0, .34, 7); }
      const r = E.up == null ? 0 : ease((E.t - E.up - .36) / .7), bn = r >= 1 ? Math.max(0, Math.sin((E.t - E.up - 1.06) * 7.4)) : 0;
      if (r > 0) {
        const h = (C[0].rig.arms[1].sh[2] + C[1].rig.arms[0].sh[2]) / 2; H.z = Math.max(.01, lerp(H.z, h + 3.4 - (H.rig.o[2] - H.jz), .5));
        for (const p of C) if (!p.fin.car) { finSet(p, 'carry', false, (Q, t) => { const u = E.lo; Q.thR = Q.thL = 1.05 * u; Q.knR = Q.knL = .1 + 1.75 * u; Q.pit = .3 * u; }); p.fin.car = true; }
        C.forEach((p, i) => { const L = H.rig.legs[i], q = [0, 1, 2].map(j => lerp(L.knee[j], L.ank[j], .35)); p.hnd = [[q[0] + 3.4, q[1], q[2], .95], [q[0] + 3.4, q[1], q[2] + 4, .95]]; });
      }
      E.lo = 1 - r + .16 * bn; if (E.up != null && E.t > E.up + 1.1) H.fin.f = (Q, t) => { const a = .3 * Math.sin(E.t * 7.4); Q.aTR += a; Q.aTL += a; };
      eRing(E, H, E.o, 240, 38);
    },
    cam(E, t) { const H = E.H, k = ease(t / 2.4), a = -.32 + .75 * ease((t - 1.6) / 6), r = lerp(112, 158, k); return [H.x + Math.cos(a) * r, H.y + Math.sin(a) * r, lerp(20, 32, ease(t / 5)), H.x, H.y, lerp(31, 45, ease((t - 1.6) / 1.6)), 40]; }
  },
  // over the boards and in with the fans
  fans: {
    dur: 8.8, bt: 5.2,
    init(E) {
      const m = E.m = CROWD.right === E.win ? 1 : -1, X = E.X = a => m > 0 ? a : PW - a, H = E.H; E.f = m > 0 ? 0 : Math.PI; E.y = CY - 388;
      ePut(H, X(PW - 330), E.y + 92, E.f); H.vx = 190 * m; E.Wo.forEach((p, i) => { ePut(p, X(PW - 545 - (i >> 1) * 24), E.y + 100 + (i % 2 ? 1 : -1) * (12 + i * 5), E.f); p.vx = 190 * m; });
      E.fans = { x: X(PW + 140), y: E.y, w: .35 };
    },
    tick(E) {
      const H = E.H, X = E.X, m = E.m, B = [-19, 19, -39, 39]; E.fans.w = Math.min(1, .35 + E.t * .35);
      if (!H.lp && !H.pin) { finSet(H, 'wings', true); if (eGo(H, X(PW + 84), E.y, 250, 0) < 14) { finSet(H, 'climb'); eLeap(H, X(PW + 125), E.y, 29, E.f, .5, 15); E.at0 = E.t; } }
      if (H.pin && !E.in && E.t > E.at0 + 1.5) { E.in = true; H.pin = false; eLeap(H, X(PW + 141), E.y, 16, E.f, .4, 7); }
      if (E.in && H.pin) { finSet(H, 'climb', false, (Q, t) => { Q.pit += .16 + .07 * Math.sin(t * 6); Q.aTR += .2 * Math.sin(t * 7); Q.aTL += .2 * Math.sin(t * 6.1 + 1); }); E.fans.w = 1; }
      E.Wo.forEach((p, i) => {
        if (p.lp) return; if (p.pin) { finSet(p, 'climb', false, (Q, t) => { Q.aTR += .3 * Math.sin(t * 7 + i); Q.aTL += .3 * Math.sin(t * 7 + i + .6); Q.pit += .05 * Math.sin(t * 7 + i); }); return; }
        const up = i < 4, x = X(PW + (up ? 82 : 84 - ((i - 4) >> 1) * 17)), y = E.y + (up ? B[i] : [-58, 58, -8, 9, -30, 31][i - 4] || 0), d = eGo(p, x, y, 236, 5); p.eye = H;
        if (up && d < 12 && H.pin) { finSet(p, 'climb'); eLeap(p, X(PW + 125), y, 29, E.f, .5, 14); } else if (d < 40) { p.faceTo = Math.atan2(H.y - p.y, H.x - p.x); finSet(p, 'hop', true); if (d < 14) eHop(E, p); }
      });
    },
    cam(E, t) {
      const H = E.H, X = E.X, k = ease((t - 1.2) / 1), w = [X(clamp(m1(H.x, E.m) - 118, 0, PW + 10)), H.y + 60, 30, H.x, H.y, 31, 42];
      if (t < 4.9) return eMix(w, [X(PW - 8), E.y - 92, 62, X(PW + 124), E.y + 4, 48, 42], k);
      const u = (t - 4.9) / 3.9; return [X(PW + 262 - 16 * u), E.y + 96 - 70 * u, 168, X(PW + 122), E.y, 42, 42];
    }
  },
  // a sprint, down on your knees, and they're on top of you
  slide: {
    dur: 7.6, bt: 3.4,
    init(E) { const H = E.H, s = E.s = Math.random() < .5 ? -1 : 1; ePut(H, PW - 470, CY + s * 250, 0); E.a = Math.atan2(s * 330, 250); H.face = E.a; H.vx = Math.cos(E.a) * 210; H.vy = Math.sin(E.a) * 210; E.open = [E.a - s * .55, .85]; E.gx = PW - 60; E.gy = CY + s * 790; eFrom(E, E.Wo, H.x - Math.cos(E.a) * 130, H.y - Math.sin(E.a) * 130, Math.cos(E.a), Math.sin(E.a), 14); },
    tick(E) {
      const H = E.H; if (E.t < 1.3) { eGo(H, E.gx, E.gy, 256, 0); finSet(H, 'wings', true); }
      else if (!E.sl) { H.dvx = H.dvy = 0; if (hyp(H.vx, H.vy) < 6) { E.sl = E.t; H.pin = true; H.vx = H.vy = 0; finSet(H, 'slide'); } }   // (he pulls up first: nobody slides)
      if (E.np > 0 && H.pin) finSet(H, 'backIn'); eEye(H);
      if (E.sl && E.t > E.sl + .9) ePile(E, H, E.Wo); else for (const p of E.Wo) { eGo(p, H.x - Math.cos(E.a) * 90, H.y - Math.sin(E.a) * 90, 205, 30); finSet(p, p.idx % 2 ? 'hop' : 'wings', true); }
    },
    cam(E, t) {
      const H = E.H, a = E.a, ca = Math.cos(a), sa = Math.sin(a), q = E.s; if (!E.end0 && H.pin) E.end0 = t;
      const w = [H.x + ca * 122 - sa * 44 * q, H.y + sa * 122 + ca * 44 * q, 19, H.x, H.y, 25, 40]; if (!E.end0) return w;
      const u = ease((t - E.end0) / 2.6); return [H.x + ca * lerp(122, 104, u) - sa * lerp(44, 96, u) * q, H.y + sa * lerp(122, 104, u) + ca * lerp(44, 96, u) * q, lerp(19, 46, u), H.x, H.y, lerp(25, 20, u), 40];
    }
  },
  // on your knees, hands over your face, and buried
  knees: {
    dur: 7.4, bt: 3.6, open: [-2.72, .85],
    init(E) { const H = E.H; ePut(H, PW - 350, CY + 14, Math.PI); H.pin = true; finSet(H, 'knees'); eFrom(E, E.Wo, H.x - 460, H.y, 1, 0, 42); },
    tick(E) { const H = E.H; eEye(H); if (E.np > 0) finSet(H, 'under'); ePile(E, H, E.Wo, 5); },
    cam(E, t) { const H = E.H, k = ease(t / 2.2), u = ease((t - 2) / 4.5); return [H.x - lerp(108, 84, k) - 52 * u, H.y - 16 - 62 * u, lerp(20, 23, k) + 34 * u, H.x, H.y, lerp(24, 20, u), 38]; }
  },
  // your hands to your ears, right in front of their fans
  ears: {
    dur: 9, bt: 5.6, open: null,
    init(E) {
      const m = E.m = CROWD.right === E.win ? -1 : 1, X = E.X = a => m > 0 ? a : PW - a, H = E.H; E.f = m > 0 ? 0 : Math.PI; E.y = CY - 330;
      ePut(H, X(PW - 112), E.y, E.f); H.wk = WKA.s; H.vx = WKA.v * m; E.Wo.forEach((p, i) => ePut(p, X(PW - 560 - (i >> 1) * 28), E.y + (i % 2 ? 1 : -1) * (14 + i * 6), E.f)); E.boo = .6;
    },
    tick(E) {
      const H = E.H, X = E.X; if (E.t < 5.9) { const d = eGo(H, X(PW + 22), E.y, WKA.v, 3); H.faceTo = E.f; if (d < 6) H.wk = null; if (E.t > .9) finSet(H, 'ears', true, (Q, t) => { Q.tw = .3 * Math.sin(t * 1.3); Q.hPit += .05 * Math.sin(t * 2.1); }); if (E.t > E.boo) { E.boo = E.t + 1.25; crowdPlay('groan', .75, 0, 1500, rnd(.62, .72)); } }
      else { H.wk = null; H.pin = false; H.dvx = H.dvy = 0; finSet(H, 'hop', true); H.faceTo = E.f + Math.PI; }
      H.eye = { x: H.x + 90 * E.m, y: H.y + 70 * Math.sin(E.t * 1.3) };
      if (E.t > 4.1) eRing(E, { x: X(PW - 6), y: E.y }, E.Wo, 235, 21); else for (const p of E.Wo) p.dvx = p.dvy = 0;
      if (E.t > 5.9) eGo(H, X(PW - 6), E.y, 90, 4);
    },
    cam(E, t) {
      const H = E.H, X = E.X, m = E.m; if (t < 2.9) { const u = t / 2.9; return [H.x - (112 - 16 * u) * m, E.y + 34, 33, H.x + 30 * m, E.y, 42, 42]; }
      const u = ease((t - 2.9) / 4), v = ease((t - 5.4) / 2); return [X(PW + 112), E.y - 26 - 34 * u, 24 + 22 * v, lerp(H.x, X(PW - 6), v), E.y, lerp(34, 31, v), 40 + 8 * v];
    }
  },
  // off it comes, and round your head. The ref's not impressed
  shirt: {
    dur: 9.6, bt: 3.2,
    init(E) { const H = E.H; ePut(H, PW - 420, CY + 130, 0); E.a = 1.05; H.face = E.a; H.vx = 90; H.vy = 170; E.tx = PW - 300; E.ty = CY + 470; eFrom(E, E.Wo, H.x - 60, H.y - 190, Math.cos(E.a), Math.sin(E.a), 14); placeRef(PW - 560, CY + 380, 0); },
    tick(E) {
      const H = E.H, W = S.ref, d = eGo(H, E.tx, E.ty, E.t < 1.1 ? 150 : 215, 6); eEye(H);
      if (E.t < 1.05) finSet(H, 'pull', true); else { if (!H.bare) { H.bare = true; E.sh = { p: H, a: 0 }; } E.sh.a += DT * (d < 20 && E.bk ? 0 : 11); if (!E.bk) finSet(H, 'whirl', true, (Q, t) => { Q.aAR = .3 + .28 * Math.sin(E.sh.a); Q.aTR = 2.85 + .28 * Math.cos(E.sh.a); }); }
      if (d < 20) { if (!E.bk && !E.at1) E.at1 = E.t; if (!E.bk) eHop(E, H); }
      E.ref = { x: E.tx - 44, y: E.ty - 6, look: H }; if (E.t < 1.6) E.ref.x = PW - 560, E.ref.y = CY + 380;
      if (W && !E.bk && E.at1 && E.t > E.at1 + 1.1 && hyp(W.x - E.ref.x, W.y - E.ref.y) < 12) { E.bk = E.t; W.act = { K: REF_ACT.yellow, k: 'yellow', t: 0, dur: 5.3 }; sfx('whistle', .8); toast(`Yellow card: ${who(H)}`); }
      if (E.bk) { const t = E.t - E.bk; W.card = t > .95 && t < 3.6 ? 'y' : null; H.faceTo = Math.atan2(W.y - H.y, W.x - H.x); if (t > .5) finSet(H, 'shrug', true); }
      E.Wo.forEach((p, i) => { const a = -2.6 + i * .27, q = E.at1 ? eGo(p, E.tx + 52 * Math.cos(a), E.ty + 52 * Math.sin(a), 200, 6) : eGo(p, H.x - 50 - i * 9, H.y - 90 - (i % 3) * 22, 200, 20); p.eye = H; if (q < 24) { p.faceTo = Math.atan2(H.y - p.y, H.x - p.x); finSet(p, 'hop', true); if (!E.bk || i % 2) eHop(E, p, 85); } });
    },
    cam(E, t) {
      const H = E.H; if (!E.at1) return [H.x - 6, H.y + 138, 24, H.x, H.y, 33, 42];
      const u = ease((t - E.at1) / 2), e = [E.tx - 26, E.ty + 138, 34, E.tx - 20, E.ty, 34, 40]; return eMix([H.x - 6, H.y + 138, 24, H.x, H.y, 33, 42], e, u);
    }
  },
  // a chip to win it, and you don't move a muscle
  cold: {
    dur: 7.6, bt: 4.6, open: [Math.PI, .6],
    init(E) { const H = E.H; ePut(H, PW - SPOT, CY, Math.PI); H.pin = true; finSet(H, 'fold'); eFrom(E, E.Wo, H.x - 380, H.y, 1, 0, 50); },
    tick(E) { const H = E.H; H.eye = { x: H.x - 200, y: H.y - 10 }; eRing(E, H, E.Wo, 240, 32); for (const p of E.Wo) { if (p.fin && p.fin.k === 'hug') finSet(p, 'hop', true); if (E.slots.get(p)[1]) continue; } },
    cam(E, t) { const H = E.H, k = ease(t / 6.5); return [H.x - lerp(150, 76, k), H.y - lerp(24, 6, k), lerp(27, 38, k), H.x, H.y, lerp(31, 39, k), 36]; }
  },
  // straight to your keeper, who got you here
  hug: {
    dur: 8, bt: 4.4, open: [2.4, .75],
    init(E) { const H = E.H, K = E.wk; ePut(H, PW - 300, CY + 20, Math.PI); H.vx = -120; ePut(K, PW - 720, CY - 210, .5); E.tx = PW - 590; E.ty = CY - 135; E.o = E.Wo.filter(p => p !== K); E.o.forEach((p, i) => { const s = i % 2 ? 1 : -1, l = 70 + (i >> 1) * 38; ePut(p, PW - 300 - l * .88 + s * 17, CY + 20 - l * .47 - s * 32, s > 0 ? Math.PI / 2 : -Math.PI / 2); }); },
    tick(E) {
      const H = E.H, K = E.wk, a = Math.atan2(E.ty - H.y, E.tx - H.x);
      if (E.j == null) {
        eGo(K, E.tx, E.ty, 105, 4); finSet(K, 'wings', true); K.faceTo = Math.atan2(H.y - K.y, H.x - K.x); eGo(H, K.x, K.y, 245, 0); if (E.t > .5) finSet(H, 'wings', true);
        if (hyp(H.x - K.x, H.y - K.y) < 34) { E.j = E.t; E.an = Math.atan2(H.y - K.y, H.x - K.x); K.pin = true; K.vx = K.vy = 0; finSet(K, 'lift'); finSet(H, 'jumpHug'); eLeap(H, K.x + Math.cos(E.an) * 9.5, K.y + Math.sin(E.an) * 9.5, 13, E.an + Math.PI, .3, 6); }
      } else {
        const t = E.t - E.j, sp = ease((t - .35) / .5) * (1 - ease((t - 2.6) / .8)); E.an += sp * 2.7 * DT; K.face = E.an;
        if (H.pin) { H.x = K.x + Math.cos(E.an) * 9.5; H.y = K.y + Math.sin(E.an) * 9.5; H.face = E.an + Math.PI; H.z = 13; }
        const c = Math.cos(E.an), s = Math.sin(E.an), h = (q, d, z, w) => [q.x + c * d - s * w, q.y + s * d + c * w, z]; if (t > .22) { K.hnd = [h(H, 5, 30, 3), h(H, 5, 33, -3)]; H.hnd = [h(K, -5, 40, -4), h(K, -5, 38, 4)]; }
      }
      if (E.j != null && E.t > E.j + .35) eRing(E, { x: E.tx, y: E.ty }, E.o, 235, 36); else for (const p of E.o) { p.dvx = p.dvy = 0; p.eye = H; p.faceTo = Math.atan2(H.y - p.y, H.x - p.x); finSet(p, 'hug', true); }
    },
    cam(E, t) {
      const H = E.H, K = E.wk; if (E.j == null || t < E.j + .1) { const u = ease(t / 1.6); return [K.x - 58, K.y + 96, 30, lerp(H.x, (H.x + K.x) / 2, u), lerp(H.y, (H.y + K.y) / 2, u), 30, 40]; }
      const u = ease((t - E.j) / 4); return [E.tx - lerp(58, 112, u), E.ty + lerp(96, 92, u), lerp(30, 44, u), E.tx, E.ty, lerp(32, 34, u), 40];
    }
  }
};
const m1 = (x, m) => m > 0 ? x : PW - x;
// which one. The usual three for a goal take turns; the rest need their moment, or a bit of luck
let endN = Math.floor(Math.random() * 3);
function endPick(P, w) {
  if (w !== S.human) return P.res === 'goal' ? 'beaten' : 'baggio';
  if (P.res !== 'goal') return 'keeper';
  if (P.chip && Math.random() < .6) return 'cold';
  if (P.svM && P.svM.mine && Math.random() < .5) return 'hug';
  if (P.kicks[0].length > 5 && Math.random() < .7) return 'knees';
  const r = Math.random(); if (r < .1) return 'ears'; if (r < .2) return 'shirt';
  return ['lift', 'slide', 'fans'][endN++ % 3];
}
function endStart(P, w, k = endPick(P, w)) {
  const W = S.teams[w], L = S.teams[1 - w], goal = P.res === 'goal', b = S.ball; if (b.owner) { b.owner = null; b.vx = b.vy = 0; }
  const E = P.end = { k, win: w, won: w === S.human, t: 0, over: false, at: [PW - 300, CY], H: P.shooter, out: goal ? null : P.shooter, wh: goal ? P.shooter : null, wk: W.players[0], lk: L.players[0], fans: null, ref: null };
  E.D = ENDS[k]; E.open = E.D.open; const star = goal ? P.shooter : W.players[0]; E.Wo = W.players.filter(p => p !== star && (!p.gk || k === 'hug')); E.Lo = L.players.filter(p => p !== E.out);
  for (const p of S.players) { p.wk = null; p.zz = null; p.bare = false; ePut(p, p.x, p.y, p.face); }
  // the beaten side, wherever the scene doesn't need them: their keeper against his post, the rest at halfway
  E.Lo.forEach((p, i) => { if (p.gk) { ePut(p, PW - 16, CY + 88, Math.PI); finSet(p, 'sit'); } else { ePut(p, CX + 10, CY + (i - 5) * 27, 0); finSet(p, FALL[i % FALL.length]); p.fin.t = 5; } p.pin = true; });
  if (star !== W.players[0] && k !== 'hug') ePut(W.players[0], CX - 420, CY - 300, 0);
  placeRef(PW - 620, CY + 440, 0);
  E.D.init(E);
  crowdEvent('goal', w, 0, 14); crowdEvent('miss', 1 - w, 1, 14); $('hint').classList.add('off');
  if (E.won) { if (!crowdPlay('roar', 1.35, .02)) sfx('goal'); crowdPlay('roar', .9, .1, 900, .72); confetti(W, E.H.x, E.H.y); } else { crowdPlay('groan', 1, .02, 3000, .85); crowdPlay('roar', .4, .1, 700, .95); }
  E.nr = 2.6;
}
function endTick(P, dt) {
  const E = P.end; E.t += dt;
  for (const p of S.players) { timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false; if (p.fin) p.fin.t += dt; }
  E.D.tick(E, dt); eMove(dt); ballTick(dt); bodies(dt);
  if (S.phase !== 'pens') return;
  if (E.D.bt && E.t > E.D.bt && !E.bn) { E.bn = true; banner(`${S.teams[E.win].d.c} WIN!`, 'on penalties'); }
  // the noise rolls on if it's yours; if it isn't, it's a long way off
  if (E.t > E.nr) { E.nr = E.t + 2.5; if (E.won) crowdPlay('roar', .85, 0, 7000); else crowdPlay('roar', .3, 0, 650, .95); }
  if (E.t > E.D.dur) E.over = true;
}
const endOn = () => S.phase === 'pens' && S.pens && S.pens.stage === 'done' && S.pens.end && S.pens.end.t > .4 ? S.pens.end : null;
function endSkip() { const E = endOn(); if (!E || E.over) return false; E.over = true; return true; }
function endCam(P) {
  const E = P.end, c = GL.cam, v = E.D.cam(E, E.t); E.at = [v[3], v[4]];
  c.fov = v[6]; c.near = 6; c.updateProjectionMatrix(); c.position.set(v[0], v[2], v[1]); c.lookAt(v[3], v[5], v[4]); c.updateMatrixWorld();
}
// ----- the team-mates watching from halfway -----
// Each team stands in a line (P.W), arms round each other, a couple of them not coping. Between kicks the picture can cut to them (P.cut):
// before a kick (WPRE) or once it's settled (wPost picks). WACT: what a line does. WCAM: how it's filmed. Nothing here touches a kick, and it
// has its own dice (wR), so it doesn't use up the game's. A click, Space or Enter skips it.
//   L.star: the one it's about   p.wx, p.wy: his place   p.wd: how far his head's gone down   C.sw: slow motion [from, to, how slow]
const W_GAP = 20, wR = seeded(Date.now() % 1e7 | 0), WBAG = {}, wIn = (a, b) => a + (b - a) * wR();
// one after another in a shuffled order, never the same twice running
function wDeal(name, A) { let B = WBAG[name]; if (!B || !B.q.length) { const q = A.slice(); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(wR() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } if (B && q.length > 1 && q[q.length - 1] === B.last) q.unshift(q.pop()); B = WBAG[name] = { q, last: null }; } return B.last = B.q.pop(); }
const wArm = (Q, s, a, b, c) => { Q['aT' + s] = a; Q['aA' + s] = b; Q['aK' + s] = c; };
const WP = {
  link: (Q, t, p) => { const d = p.wd || 0; Q.rol += .045 * Math.sin(S.now * 1.25 + p.team.idx * 2); if (p.nR) wArm(Q, 'R', -.2, 1.5, .1); else wArm(Q, 'R', .08, .2, .3); if (p.nL) wArm(Q, 'L', -.2, 1.5, .1); else wArm(Q, 'L', .08, .2, .3); HH(p, p.nR ? [W_GAP + 1, -4.6, 12.5] : null, p.nL ? [-W_GAP - 1, -4.6, 12.5] : null); Q.hPit = .04 + .62 * d; Q.pit += .02 + .13 * d; },
  nerves: (Q, t, p) => { HH(p, [3.6, 8.2, 14.6 + .35 * Math.sin(t * 11)], [-.5, 8, 8.5]); Q.hPit = .16; Q.pit += .06; },
  away: (Q, t) => { Q.hed = 1; wArm(Q, 'R', 2, .9, 1.9); wArm(Q, 'L', 2, .9, 1.9); Q.hPit = .4 + .05 * Math.sin(t * 1.4); Q.pit += .08; },
  shirt: Q => { Q.fac = 1; Q.hPit = .32; Q.pit += .1; },
  pray: (Q, t, p) => { HH(p, [2.2, 9, 11.5], [-2.2, 9, 11.5]); Q.hPit = .38 + .05 * Math.sin(t * 2.2); Q.pit += .07; },
  fold: Q => { Q.fold = 1; Q.hPit = .05; }, hips: (Q, t, p) => { Q.hip = 1; Q.hPit = .1 + .5 * (p.wd || 0); Q.pit += .02 + .06 * (p.wd || 0); },
  clap: (Q, t, p) => { const d = 2.1 + 4.4 * Math.abs(Math.sin(t * 8.5 + p.wi)); HH(p, [d, 9.5, 11], [-d, 9.5, 11]); Q.hPit = -.06; },
  point: (Q, t) => { wArm(Q, 'R', 1.52 + .07 * Math.sin(t * 8), .06, .04); wArm(Q, 'L', .5, .35, 1.7); Q.pit += .08; Q.hPit = -.1; Q.shR = 1.2; },
  arm: Q => { wArm(Q, 'R', .72, .1, .25); wArm(Q, 'L', .1, .2, .3); Q.hPit = .3; Q.pit += .1; }, armL: Q => { wArm(Q, 'L', .72, .1, .25); wArm(Q, 'R', .1, .2, .3); Q.hPit = .3; Q.pit += .1; },
  gasp: Q => { wArm(Q, 'R', .85, .95, .5); wArm(Q, 'L', .85, .95, .5); Q.pit -= .14; Q.hPit = -.35; },
  ride: Q => { A3(Q, 1.5, .1, .9); Q.thR = Q.thL = 1.05; Q.knR = Q.knL = 1.7; Q.abR = Q.abL = .52; Q.pit += .22; Q.hPit = -.25; },
  horse: (Q, t) => { A3(Q, -.35, .35, 1.5); Q.pit += .24; Q.hPit = -.3; sink(Q, .16 + .1 * Math.sin(t * 9)); }
};
const wP = (p, k, up) => gFin(p, 'w_' + k, WP[k], up), wGo = (p, x, y, v, near = 3) => eGo(p, x, y, v, near);
const wHop = (p, t, v = 100) => { if (p.jz <= 0 && t > (p.nj || 0)) { p.nj = t + wIn(.42, .7); p.jvz = v * wIn(.75, 1.1) * JUMP; } }, wAt = (p, q) => { p.eye = q; p.faceTo = Math.atan2(q.y - p.y, q.x - p.x); };
const wJoin = L => { L.men.forEach((p, i) => { const k = q => q && (q.role === 'link'); p.nR = p.role === 'link' && k(L.men[i + 1]); p.nL = p.role === 'link' && k(L.men[i - 1]); }); };
// into their places. calm: everyone in the line, nobody off on his own
function wHome(L, calm) {
  const n = L.men.length, R = calm ? [] : [0, 1, 2].slice(0, n > 6 ? 2 + (wR() < .4) : 1).map(() => Math.floor(wR() * n));
  L.men.forEach((p, i) => { p.wx = L.x; p.wy = L.y + (i - (n - 1) / 2) * W_GAP; placePlayer(p, p.wx, p.wy, 0); p.free = true; p.hl = p.ev = p.zz = null; p.wd = 0; p.wi = i; p.wj = wR(); p.wf = 0; p.role = R.includes(i) ? wDeal('role', ['nerves', 'away', 'pray', 'squat', 'fold', 'shirt']) : 'link'; if (p.role === 'away') p.wf = p.face = p.yaw = Math.PI; });
  L.star = L.men[clamp(Math.floor(n / 2) + Math.floor(wIn(-2, 2)), 0, n - 1)]; wJoin(L); L.nb = 0; for (const p of L.men) { wRole(p); if (p.fin) p.fin.t = 9; }
  const g = L.gk; if (g) { g.wx = L.x - 4; g.wy = L.y + (L.ti ? 1 : -1) * ((n - 1) * W_GAP / 2 + 42); placePlayer(g, g.wx, g.wy, 0); g.free = true; g.hl = g.ev = g.zz = null; g.wd = 0; g.wi = 3; g.wj = wR(); g.wf = 0; g.role = 'hips'; wP(g, 'hips'); g.fin.t = 9; }
}
const wRole = p => p.role === 'squat' ? finSet(p, 'squat') : wP(p, p.role);
function wSet(P, sh, kp) { P.W = [0, 1].map(ti => { const M = S.teams[ti].players.filter(p => p !== sh && p !== kp && S.players.includes(p)), L = { ti, x: CX + 30, y: CY + (ti ? 140 : -140), gk: M.find(p => p.gk) || null, men: M.filter(p => !p.gk) }; wHome(L); return L; }); }
const wHands = p => { const h = p.hl; p.hnd = null; if (h) { if (h.F !== p.fin) { h.w -= DT / .2; if (h.w <= 0) p.hl = null; else p.hnd = hPlace(p, h); } } };
// while a kick's being taken they just stand there (and feel it when it's settled: you can see them past the taker)
function wIdle(P, dt) {
  if (!P.W || P.match) return; const res = P.stage === 'result' && P.t > .15;
  for (const L of P.W) for (const p of L.gk ? L.men.concat(L.gk) : L.men) {
    wHands(p); if (p.fin) p.fin.t += dt; if (p.wx == null) continue; p.x = p.wx; p.y = p.wy; p.vx = p.vy = 0; p.faceTo = p.wf;
    if (res && P.t > .15 + p.wj * .3) { if ((P.res === 'goal') === (L.ti === P.shootT)) { p.faceTo = 0; finSet(p, 'hop', true); wHop(p, P.t); } else if (p.role === 'link') p.wd = Math.min(1, p.wd + dt * 1.6); }
  }
}
const wEach = (L, f) => { L.men.forEach(f); }, wFront = L => wEach(L, p => { p.wf = 0; }), wHalf = L => (L.men.length - 1) / 2;
const WACT = {
  // ---- delighted ----
  leap: (L, t) => wEach(L, p => { p.wf = 0; if (t < .1 + p.wj * .14) return; finSet(p, p.wi % 4 === 1 ? 'pump' : 'hop', true); if (once(p, 'j')) jump(p, 165 * JUMP); else wHop(p, t, 110); if (t > .8 + p.wj * .4) wGo(p, p.wx + 24 * p.wj, p.wy, 70); }),
  bounce: (L, t) => { const up = t > .12 && t > L.nb; if (up) L.nb = t + .47; wEach(L, p => { if (p.role !== 'link') { p.role = 'link'; p.wf = p.face = 0; wJoin(L); } wP(p, 'link'); p.wd = -.35; if (up) p.jvz = 112 * JUMP; }); },
  wave: (L, t) => wEach(L, p => { const d = .08 + p.wi * .11; p.wf = 0; if (t < d) return; if (once(p, 'j')) jump(p, 180 * JUMP); if (p.wi % 3 === 2 && t > d + .9) finSet(p, 'pump', true); else finSet(p, 'hop', true); if (t > d + 1) wHop(p, t, 90); }),
  // one of them's off to celebrate, then remembers it isn't over
  bolt: (L, t, dt) => { const s = L.star; WACT.leap({ men: L.men.filter(p => p !== s) }, t); if (t < .12) return; if (t < 1.15) { finSet(s, 'wings', true); wGo(s, s.wx + 330, s.wy - 6, 262); } else if (t < 2.1) { finSet(s, 'head', true); wGo(s, s.x + 10, s.y, 30); s.faceTo = Math.PI; } else { finSet(s, 'head', true); wGo(s, s.wx + 40, s.wy, 120); } },
  hugs: (L, t) => wEach(L, p => { p.wf = 0; if (t < .15 + p.wj * .1) return; const q = L.men[p.wi ^ 1]; if (!q || p.wi % 6 > 3) { finSet(p, p.wi % 2 ? 'pump' : 'hop', true); wHop(p, t, 110); return; } const m = (p.wy + q.wy) / 2, x = p.wx + 14; if (wGo(p, x, m + Math.sign(p.wy - m) * 7.4, 130) < 4) { wAt(p, q); finSet(p, 'hug', true); if (t > .7) wHop(p, t, 62); } else finSet(p, 'hop', true); }),
  // that's him, that one there
  point: (L, t) => wEach(L, p => { p.wf = 0; if (t < .15 + p.wj * .2) return; if (p === L.star || Math.abs(p.wi - L.star.wi) === 3) { wGo(p, p.wx + 30, p.wy, 120); wP(p, 'point', true); p.faceTo = 0; } else if (p.wi % 2) wP(p, 'clap', true); else { finSet(p, 'pump', true); wHop(p, t, 95); } }),
  piggy: (L, t) => { wEach(L, p => { p.wf = 0;
    if (t < .15) return; const a = (p.wi + 2) % 5, h = a === 1 && L.men[p.wi + 1] ? L.men[p.wi + 1] : null, r = a === 2 ? L.men[p.wi - 1] : null;
    if (h) { wP(p, 'horse'); p.pin = true; } else if (r) { if (once(p, 'l')) { finSet(p, 'hop', true); eLeap(p, r.x - 6.5, r.y, 10.5, 0, .45, 15); } if (p.pin || p.lp && p.lp.t > .2) wP(p, 'ride'); if (p.pin) p.z = Math.max(.1, 10 + 1.4 * Math.sin((r.fin ? r.fin.t : t) * 9 + Math.PI)); } else { finSet(p, p.wi % 2 ? 'pump' : 'hop', true); wHop(p, t, 115); } }); },
  // that's the shootout: here they all come
  rush: (L, t) => wEach(L, p => { if (t < .1 + p.wj * .1) return; finSet(p, ['wings', 'hop', 'pump'][p.wi % 3], true); if (once(p, 'j') && p.wi % 2) jump(p, 120 * JUMP); wGo(p, p.wx + 900, p.wy + (p.wy - L.y) * .6, 215 + 40 * p.wj); }),
  // ---- gutted ----
  heads: (L, t) => wEach(L, p => { const d = .16 + Math.abs(p.wi - wHalf(L)) * .15 + p.wj * .06; if (t < d) return; p.wf = 0; p.faceTo = 0; if (t < d + .28) wP(p, 'gasp'); else if (t > d + 1.35 && p.wi % 4 === 2) finSet(p, 'squat'); else if (t > d + 1.2 && p.wi % 3 === 0) wP(p, 'away'); else finSet(p, 'head'); }),
  // one of them goes down, and the two next to him see to him
  drop: (L, t) => { const s = L.star; wEach(L, p => { const e = p.wi - s.wi; if (p === s) { if (t > .2) { p.faceTo = 0; finSet(p, L.fk = L.fk || wDeal('fall', ['sky', 'bow', 'face', 'hang'])); } } else if (Math.abs(e) === 1) { if (t < .45) return; if (t < 1) finSet(p, 'head'); else { wGo(p, s.wx - 3, s.wy + e * 17, 70); wAt(p, s); wP(p, e > 0 ? 'arm' : 'armL', true); } } else if (t > .25 + p.wj * .5) { if (p.wi % 3 === 0) { p.wd = Math.min(1, p.wd + .03); wP(p, 'hips'); } else finSet(p, 'head'); } }); },
  // can't watch any more
  turn: (L, t) => wEach(L, p => { const d = .2 + p.wj * .5; if (p === L.star) { p.nR = p.nL = false; p.faceTo = 0; if (t > .3) wP(p, 'gasp'); if (t > .8) finSet(p, 'stand'); return; } if (t < d) return; if (p.wi % 2) { p.wf = Math.PI; wP(p, 'away'); } else if (p.wi % 4 === 0) wP(p, 'shirt'); else finSet(p, 'head'); }),
  bowed: (L, t, dt) => wEach(L, p => { if (p === L.star && t > 1) { p.role = 'squat'; wJoin(L); finSet(p, 'squat'); return; } if (t < .2 + p.wj * .35) return; p.wd = Math.min(1, (p.wd || 0) + dt * 1.5); }),
  // never mind: one of them won't have it
  rally: (L, t) => wEach(L, p => { if (p === L.star) { if (t < .2) return; if (t < .75) { finSet(p, 'head'); return; } p.nR = p.nL = false; const d = wGo(p, p.wx + 44, p.wy, 130); if (d < 14) p.faceTo = Math.PI; wP(p, 'clap', true); return; } if (t < .25 + p.wj * .3) return; if (t < 1.5 + p.wj * .6) finSet(p, 'head'); else { p.eye = L.star; if (p.wi % 2) wP(p, 'clap', true); else wP(p, 'hips'); } }),
  stun: (L, t) => wEach(L, p => { const d = .9 + p.wj * .9; if (t > d) { p.faceTo = 0; finSet(p, FALL[(p.wi * 3 + 1) % FALL.length]); } else if (t > .12) finSet(p, 'head'); }),
  // they've scored: right, our turn
  glum: (L, t, dt) => wEach(L, p => { if (t < .2 + p.wj * .4) return; p.wd = Math.min(.8, (p.wd || 0) + dt); if (p === L.star) { if (t > .7) wP(p, 'clap', true); } else if (p.wi % 3 === 0) wP(p, 'hips'); else if (p.wi % 4 === 1) wP(p, 'fold'); }),
  // ---- waiting ----
  sway: (L, t) => wEach(L, p => { if (p.role !== 'link') { p.role = 'link'; p.wf = p.face = p.yaw = 0; } if (once(p, 's')) wJoin(L); wP(p, 'link'); }),
  dread: (L, t) => { const s = L.star; if (once(s, 's')) { s.role = L.how = wDeal('dread', ['away', 'shirt', 'nerves', 'squat']); s.wf = s.face = s.yaw = L.how === 'away' ? Math.PI : 0; wJoin(L); wRole(s); s.fin.t = 9; } if (L.how === 'nerves') s.eye = { x: s.x + 90, y: s.y + 60 * Math.sin(t * 2) }; else if (L.how === 'away') s.shk = .5 * ease((t - 1) / .4) * (1 - ease((t - 1.8) / .3)); },
  pray: (L, t) => { const s = L.star; if (once(s, 's')) { s.role = 'pray'; wJoin(L); s.wx += 13; s.x = s.wx; finSet(s, 'knees'); s.fin.t = 9; s.fin.k = 'wpr'; s.fin.f = (Q, u, p) => { Q.fac = 0; HH(p, [2.2, 9, 12], [-2.2, 9, 12]); Q.hPit = .42 + .06 * Math.sin(u * 2.4); Q.pit = .14; }; s.pin = true; } },
  pace: (L, t) => { const s = L.star; if (once(s, 's')) { s.role = 'nerves'; wJoin(L); s.x = s.wx + 34; s.y = s.wy - 45; s.wk = WKA.s; s.dn = 1; wP(s, 'nerves', true); } if (Math.abs(s.y - s.wy) > 44 && Math.sign(s.y - s.wy) === s.dn) s.dn = -s.dn; s.dvy = WKA.v * s.dn; s.eye = { x: s.x + 200, y: s.y + 40 * s.dn }; },
  hold: (L, t) => wEach(L, p => { if (p.wi === (L.ti ? 0 : L.men.length - 1)) { if (once(p, 's')) { p.role = 'clap'; wJoin(L); } wP(p, 'clap'); } })
};
const WCAM = {
  front: (L, k) => [L.x + 172 - 16 * k, L.y - 34 + 46 * k, 27, L.x, L.y - 6 + 12 * k, 31, 40],
  pan: (L, k) => [L.x + 104, L.y - 138 + 130 * k, 31, L.x + 2, L.y - 62 + 116 * k, 30, 40],
  low: (L, k) => [L.x + 138 - 12 * k, L.y - 62 + 22 * k, 9, L.x + 4, L.y - 6, 35, 42],
  star: (L, k, s = L.star) => s.role === 'squat' ? WCAM.down(L, k, s) : [s.x + 92 - 14 * k, s.y - 20 + 10 * k, 33, s.x, s.y, 32, 35], down: (L, k, s = L.star) => [s.x + 84 - 16 * k, s.y - 30 + 14 * k, 19, s.x, s.y, 19, 36],
  chase: (L, k, s = L.star) => [Math.max(L.x + 165, s.x + 112), s.y - 48, 25, s.x - 10, s.y + 8, 29, 42],
  over: (L, k) => [L.x - 92 + 12 * k, L.y + (L.ti ? -34 : 34) * (1 + .5 * k), 46, L.x + 420, CY, 26, 34],
  rush: (L, k) => [L.x + 200 + 330 * k, L.y - 30, 15, L.x + 40 + 330 * k, L.y, 31, 42],
  walk: (L, k, s) => [s.x + 112 - 22 * k, s.y - 30 * (1 - k), 24 + 6 * k, s.x, s.y, 31, 36]
};
const W_JOY = [['leap', 'front'], ['leap', 'low'], ['bounce', 'front'], ['wave', 'pan'], ['bolt', 'chase'], ['hugs', 'front'], ['point', 'low']], W_SAVE = W_JOY.concat([['piggy', 'front'], ['piggy', 'low']]);
const W_SAD = [['heads', 'pan'], ['heads', 'front'], ['drop', 'down'], ['turn', 'star'], ['bowed', 'pan'], ['rally', 'front']], W_GLUM = [['glum', 'front'], ['bowed', 'front'], ['glum', 'pan']];
const WPRE = { sway: [2.4, 'pan'], dread: [2.3, 'star'], pray: [2.3, 'down'], pace: [2.6, 'front'], over: [2.3, 'over'], walk: [3, 'walk'] };
// shots: [whose line, what they do, how it's filmed, how long]
function wCut(P, post, shots, sw) {
  const C = P.cut = { post, t: 0, on: !post, w: post ? .24 : 0, out: 0, over: false, sw, hb: 0, at: [CX, CY], sh: [], dur: 0, H: null };
  for (const [ti, act, cv, d] of shots) { C.sh.push({ who: ti, L: P.W[ti] || null, act, cv, t0: C.dur, d }); C.dur += d; }   // ('H': the one who took it, 'K': the keeper)
  if (post) wipe(); else wReady(P, C); return C;
}
function wReady(P, C) { $('hint').classList.add('off'); for (const L of P.W) { L.fk = L.how = null; wHome(L, C.sh.some(s => s.L === L && ['bowed', 'heads', 'stun', 'rush'].includes(s.act))); } const L0 = C.sh[0].L || P.shooter; C.at = [L0.x, L0.y]; }
const wRate = C => { if (C.on && C.sw) for (const [a, b, r] of C.sw) if (C.t >= a && C.t < b) return r; return 1; };
const wOn = () => { const C = S.phase === 'pens' && S.pens && S.pens.cut; return C && C.on && !C.out && C.t > .2 ? C : null; };
// after a kick. A big one always: the two lines, one after the other. Otherwise about every other time, and not on top of a keeper's celebration
function wPost(P, wn) {
  if (P.match || !P.W || S.human < 0) return false;
  const goal = P.res === 'goal', J = goal ? P.shootT : 1 - P.shootT, me = S.human, M = P.wM || (P.wM = { had: false }), joy = () => P.res === 'save' ? wDeal('save', W_SAVE) : wDeal('joy', W_JOY), sad = () => goal ? wDeal('glum', W_GLUM) : wDeal('sad', W_SAD), T = a => a === 'bolt' ? 2.7 : a === 'rally' ? 2.6 : 2.2;
  if (wn >= 0) {
    if (wn === me) wCut(P, true, [[me, 'rush', 'rush', 1.9]], [[.12, .75, .4]]); else if (!goal) wCut(P, true, [[me, 'stun', 'pan', 2.3]], [[.1, .5, .45]]); else return false;   // (they've scored the winner: that ending shows your line anyway)
  } else if (P.hero) {
    const A = HACT[P.hero.k]; if (!P.crit) wCut(P, true, [['H', P.hero.k, A.cv, A.d]], wR() < .3 ? [[.25, .7, .5]] : null);
    else { const ti = P.hero.k !== 'walk' && P.hero.k !== 'swap' && wR() < .5 ? P.shootT : 1 - P.shootT, a = ti === J ? joy() : sad(); wCut(P, true, [['H', P.hero.k, A.cv, A.d - .1], [ti, a[0], a[1], 1.8]], [[.2, .7, .45]]); }
  } else if (P.crit) {
    const a = joy(), b = sad(), ks = goal && wR() < .5 ? wDeal('ksad', K_SAD) : null, A = [J, a[0], a[1], a[0] === 'bolt' ? 2.2 : 1.7], B = ks ? ['K', ks, KSAD[ks].cv, KSAD[ks].d] : [1 - J, b[0], b[1], 1.9]; wCut(P, true, goal ? [A, B] : [B, A], [[.12, .6, .4]]);
  } else {
    if (P.cel || M.had || wR() > .62) { M.had = false; return false; }
    if (goal && wR() < .42) { const k = wDeal('ksad', K_SAD); wCut(P, true, [['K', k, KSAD[k].cv, KSAD[k].d]], null); return M.had = true; }
    const ti = wR() < .7 ? me : 1 - me, a = ti === J ? joy() : sad(); wCut(P, true, [[ti, a[0], a[1], T(a[0])]], a[0] === 'heads' || a[0] === 'drop' || wR() < .25 ? [[.15, .65, .42]] : null);
  }
  return M.had = true;
}
// before a kick: the first one, most of the big ones, and now and then
function wPre(P) {
  if (P.match || !P.W || S.human < 0) return false; const M = P.wM || (P.wM = { had: false }), crit = penCrit(P); if (P.n && !(crit ? wR() < .85 : !M.had && wR() < .25)) return false;
  const k = !P.n ? 'sway' : crit ? wDeal('big', ['walk', 'dread', 'pray', 'over', 'walk', 'kbar', 'kbig']) : wDeal('pre', ['pace', 'over', 'sway', 'dread', 'pray', 'kbar', 'kbounce', 'kgloves', 'kbig']), ti = k === 'walk' ? P.shootT : wR() < .65 ? S.human : 1 - S.human; if (KPRE[k]) { const C = wCut(P, false, [['K', k, KPRE[k].cv, KPRE[k].d]], null); C.k = k; C.crit = crit; return M.had = true; } const [d, cv] = WPRE[k];
  const C = wCut(P, false, [[ti, k === 'walk' || k === 'over' ? 'hold' : k, cv, d]], null); C.k = k; C.crit = crit; if (k === 'over') C.sh[0].act = 'sway'; M.had = P.n > 0;
  if (k === 'walk') { const H = C.H = P.shooter; placePlayer(H, CX + 44, CY + (ti ? 1 : -1) * 26, 0); H.free = true; H.wk = WKA.s; H.vx = WKA.v; }
  if (k === 'dread' || k === 'pray') { C.sh[0].L.star.wj = 0; }
  return true;
}
// true: this step was theirs
function wTick(P, dt) {
  const C = P.cut; if (!C.on) { C.w -= dt; if (C.w > 0) return false; C.on = true; wReady(P, C); }
  C.t += dt; for (const p of S.players) { timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false; wHands(p); if (p.fin) p.fin.t += dt; }
  for (const s of C.sh) if (s.L && C.t >= s.t0) WACT[s.act](s.L, C.t - s.t0, dt);
  if (P.hero) hTick(P, dt, true); kTick(P, C, dt);
  for (const L of P.W) { const s = C.sh.find(q => q.L === L), g = L.gk; if (g && s && C.t > s.t0 + .3 && C.post) { if (['leap', 'bounce', 'wave', 'bolt', 'hugs', 'point', 'piggy', 'rush'].includes(s.act)) { finSet(g, 'hop', true); wHop(g, C.t); } else finSet(g, 'head'); } for (const p of L.men) if (p.wx != null && p.faceTo == null && !p.dvx && !p.dvy) p.faceTo = p.wf; }
  if (C.H) { const H = C.H; H.dvx = WKA.v; H.eye = { x: H.x + 200, y: H.y }; }
  if (C.crit && !C.out) { C.hb -= dt; if (C.hb <= 0) { C.hb = .78; sfx('heart', .95); } }
  eMove(dt); ballTick(dt); bodies(dt); if (S.phase !== 'pens') return true; hBall(P);
  if (C.out) { C.out -= dt; if (C.out > 0) return true; P.cut = null; if (C.post) return false; for (const L of P.W) wHome(L); wStart(P); return true; }
  if (C.over || C.t >= C.dur) { C.out = .24; wipe(); }
  return true;
}
// and now the kick
function wStart(P) { const sh = P.shooter; placePlayer(sh, PW - SPOT - 48, CY + 16, 0); sh.wk = null; if (P.keeper.free) { const K = P.keeper; placePlayer(K, PW - 7, CY, Math.PI); K.free = false; K.act = K.eye = K.hl = K.hnd = K.wk = null; } P.stage = 'aim'; P.t = 0; if (P.humanShoots) penStart(P); else if (P.humanKeeps) keepStart(P); setHint(); }
function wCam(P) {
  const C = P.cut, s = C.sh.slice().reverse().find(q => C.t >= q.t0) || C.sh[0], k = clamp((C.t - s.t0) / s.d, 0, 1.1), v = s.L ? WCAM[s.cv](s.L, k, C.H || undefined) : s.who === 'K' ? KCAM[s.cv](P.keeper, k, C.kp || { m: 1 }) : HCAM[s.cv](P, P.shooter, k, P.hero); C.at = [v[3], v[4]];
  if (s.who === 'H' && P.hero.m < 0 && ['back', 'low', 'front', 'low2', 'crane', 'slam'].includes(s.cv)) { const y = P.shooter.y; v[1] = 2 * y - v[1]; v[4] = 2 * y - v[4]; }   // (from his other side)
  camTo(v);
}
function camTo(v) {
  const c = GL.cam; c.fov = clamp(2 * Math.atan(Math.tan(v[6] * Math.PI / 360) * Math.max(1, 1.2 / (W / H))) * 180 / Math.PI, 20, 62); c.near = 6; c.updateProjectionMatrix(); c.position.set(v[0], v[2], v[1]); c.lookAt(v[3], v[5], v[4]); c.updateMatrixWorld();
}
// ----- the one who took it -----
// P.hero: what he does about it, chosen as soon as it's settled (hPick). It starts there and then, seen from behind him or from your goal, and
// goes on under the cut to him (P.cut), so nobody jumps from one place to another. h.t: how long he's been at it (the cut comes at about 1.1).
// He moves like someone with weight: hV holds him to what legs can do (about 8 m/s/s), hWalk turns him by walking round, and arms, back and
// head go on top of his real steps. A pose for the whole body only once he's stopped (hStill), so no feet slide.
const H_ACC = 235, hV = (H, vx, vy, dt, a = H_ACC) => { const x = vx - H.vx, y = vy - H.vy, l = hyp(x, y), m = a * dt, k = l > m ? m / l : 1; H.dvx = H.vx + x * k; H.dvy = H.vy + y * k; };
const hStop = (H, dt, a) => hV(H, 0, 0, dt, a), hStill = H => hyp(H.vx, H.vy) < 5;
function hWalk(h, H, to, v, dt, w = 3.6) { const s = hyp(H.vx, H.vy), hd = s > 14 ? Math.atan2(H.vy, H.vx) : H.face; let d = angDiff(hd, to); if (Math.abs(d) > 2.4) d = h.side * Math.abs(d); const q = hd + clamp(d, -w * .16, w * .16); hV(H, Math.cos(q) * v, Math.sin(q) * v, dt); h.f = s > 14 ? hd : q; }
const hUp = (H, k, f) => gFin(H, 'h_' + k, f, true), hAll = (H, k, f) => gFin(H, 'h_' + k, f);
const hBack = (h, H, v, dt, t = h.t) => { if (t > .12) hWalk(h, H, Math.PI, v, dt); else hStop(H, dt, 120); };
const hCel = (h, H, k, dt, v = 0) => { if (h.t < 1) hBack(h, H, 88, dt); else if (v) hWalk(h, H, Math.PI, v, dt); else hStop(H, dt, 150); if (h.t > .95) hUp(H, k, (Q, t, p) => CELS[k][2](Q, t, p, h)); };
const hFists = (Q, k) => { A6(Q, .5 + .2 * k, .75, 1.55, .5 + .2 * k, .75, 1.55); Q.pit += .1 - .24 * k; Q.hPit = .15 - .5 * k; };
const HACT = {
  // ---- in it goes ----
  // one fist, three times, each a bit smaller
  pump: { d: 2.3, cv: 'back', go(P, H, h, dt) { hBack(h, H, h.t < 1.1 ? 92 : 40, dt); if (h.t > .8) hUp(H, 'pump', (Q, t) => { let k = 0; [.5, .9, 1.28, 1.62].slice(0, h.n).forEach((a, i) => { a *= h.sp; k += win(t, a, a + .1, .11) * (1 - .22 * i); }); const up = win(t, .1, .45 + .39 * h.n * h.sp, .3); A6(Q, 1.35 * up - .55 * k, .32, .5 + 1.2 * up + .4 * k, .25, .3, .6 + .6 * up); Q.pit += .2 * k; Q.hPit = .14 * k - .08; Q.tw = .12 * k; if (h.fl) flipPose(Q); }); } },
  hush: { d: 2.4, cv: 'back', go(P, H, h, dt) { hBack(h, H, h.t < 1 ? 85 : WKA.v, dt); if (h.t > .95) { hUp(H, 'hush', (Q, t) => { Q.lip = 1; A6(Q, .9, .1, 2.1, .12, .3, .25); Q.hPit = -.06; Q.tw = .22 * Math.sin(t * 1.7); }); h.fing = H; } } },
  sky: { d: 2.3, cv: 'back', go: (P, H, h, dt) => hCel(h, H, 'sky', dt) }, badge: { d: 2.5, cv: 'back', go: (P, H, h, dt) => hCel(h, H, 'badge', dt, WKA.v * .8) }, kiss: { d: 2.4, cv: 'back', go: (P, H, h, dt) => hCel(h, H, 'kiss', dt, WKA.v) },
  calm: { d: 2.3, cv: 'back', go: (P, H, h, dt) => hCel(h, H, 'calm', dt, WKA.v * .7) }, shrug: { d: 2.2, cv: 'back', go: (P, H, h, dt) => hCel(h, H, 'shrug', dt, WKA.v) },
  // eyes on the keeper, a nod, and off he goes
  stare: { d: 2.6, cv: 'two', go(P, H, h, dt) { H.eye = P.keeper; if (h.t < 2.5) { hStop(H, dt, 95); h.f = Math.atan2(P.keeper.y - H.y, P.keeper.x - H.x) * ease(h.t); hUp(H, 'stare', (Q, t) => { A3(Q, .05, .34, .28); Q.pit -= .05; Q.hPit = -.14 + .3 * win(t, 1.45, 1.62, .13) + .22 * win(t, 1.95, 2.08, .13); }); } else { H.eye = null; hWalk(h, H, Math.PI, WKA.v, dt); } } },
  // that's a weight off
  relief: { d: 2.5, cv: 'back', go(P, H, h, dt) { hBack(h, H, h.t < .9 ? 70 : h.t < 1.2 ? WKA.v : 0, dt); if (h.t > .9) hUp(H, 'relief', (Q, t) => { const f = win(t, .15, 1, .25), o = win(t, 1.2, 1.55, .22), g = ease((t - 1.75) / .15); Q.fac = f; Q.shR = Q.shL = 1.4 * o; Q.pit += .16 * f - .08 * o; Q.hPit = .25 * f - .22 * o; if (g > 0) A6(Q, .85 * g, .3, 1.9 * g, .1, .22, .3); if (h.fl) flipPose(Q); }); } },
  // he's been in to fetch it: down it goes
  slam: { d: 2.6, cv: 'slam', go(P, H, h, dt) {
    if (!h.on) { hWalk(h, H, Math.atan2(S.ball.y - H.y, PW - H.x), 215, dt); return; }
    const b = S.ball; if (once(h, 'put')) { placePlayer(H, PW - 62, clamp(b.y, CY - 45, CY + 45), Math.PI); H.free = true; H.vx = -70; b.inNet = false; b.owner = null; b.vx = b.vy = b.vz = 0; h.held = true; h.s = h.t; h.f = Math.PI; }
    const t = h.t - h.s; hWalk(h, H, Math.PI, t < .75 ? 66 : t < 1.5 ? 20 : 0, dt); if (t < 1.5) hUp(H, 'slam', (Q, u, p) => { const up = ease((u - .5) / .35), dn = ease((u - .98) / .13), z = lerp(lerp(12, 31, up), 4, dn), y = lerp(lerp(9.5, 5, up), 12, dn); HH(p, [4.3, y, z], [-4.3, y, z]); Q.pit += -.14 * up + .62 * dn; Q.hPit = -.2 * up + .3 * dn; }); else hUp(H, 'roar', (Q, u) => { hFists(Q, ease(u / .25)); });
    if (h.held && t > 1.06) { h.held = false; h.lift = null; b.vx = H.vx - 34; b.vy = 0; b.vz = -430; }
  } },
  // braced, everything he's got
  roar: { d: 2.3, cv: 'low', go(P, H, h, dt) { if (h.t < 1) hBack(h, H, 95, dt); else hStop(H, dt, 170); const f = (Q, t) => { const k = ease((t - .22) / .16); hFists(Q, k); const s = .016 * k * Math.sin(t * 41); Q.aTR += s; Q.aTL -= s; Q.hPit += s; }; if (h.t > 1) hUp(H, 'roar', f); if (h.t > 1.35 && once(h, 'r')) crowdPlay('roar', .6, 0, 7000, 1); } },
  // a couple of strides, up off one foot, fist through the air, and he lands it
  leap: { d: 2.4, cv: 'low', go(P, H, h, dt) {
    if (h.t < 1.55) hBack(h, H, 112, dt); else if (!h.up) { h.up = h.t; H.jvz = 156 * JUMP; H.dvx = h.vx = H.vx; H.dvy = h.vy = H.vy; } else if (H.jz > 0) { H.dvx = h.vx; H.dvy = h.vy; } else { if (!h.dn) h.dn = h.t; if (h.t - h.dn < .16) hStop(H, dt, 170); else hWalk(h, H, Math.PI, WKA.v, dt); }
    if (h.t > 1.3) hUp(H, 'leap', (Q, t) => { const a = h.up ? ease((h.t - h.up) / .16) : 0, l = h.dn ? ease((h.t - h.dn) / .1) * (1 - ease((h.t - h.dn - .16) / .3)) : 0, c = 1 - a; A6(Q, -.5 * c + 2.75 * a, .25, 1.5 * c + .2 * a, .2, .4, 1.4); if (h.dn) { const w = ease((h.t - h.dn - .15) / .4); A6(Q, lerp(2.75, .6, w), .3, lerp(.2, 1.9, w), .2, .35, 1.2); } Q.pit += .16 * c - .1 * a + .34 * l; Q.hPit = -.25 * a + .2 * l; if (h.fl) flipPose(Q); });
  } },
  // his own keeper's coming the other way: a hand as they pass
  swap: { d: 2.4, cv: 'side', go(P, H, h, dt) {
    if (!h.on) { hBack(h, H, 78, dt); return; }
    if (once(h, 'put')) { const g = h.g = P.W[P.shootT].gk; if (g) { placePlayer(g, H.x - 205, H.y - 14.5, 0); g.free = true; g.vx = 74; g.hl = null; } }
    hWalk(h, H, Math.PI, 74, dt); const g = h.g; if (!g) return; hV(g, 74, clamp((H.y - 14.5 - g.y) * 3, -14, 14), dt); g.faceTo = 0; if (g.fin) g.fin.t += 0; const d = H.x - g.x, m = [(H.x + g.x) / 2, (H.y + g.y) / 2], w = d > 0 ? 1 - ease((d - 14) / 26) : 1 - ease(-d / 16);
    H.eye = d > -10 ? g : null; g.eye = d > -10 ? H : null; hUp(H, 'swap', Q => { A6(Q, .15 + .8 * w, .2, .5, 0, .2, .4); }); hUp(g, 'swap', Q => { A6(Q, .15 + .8 * w, .2, .5, 0, .2, .4); }); h.hands = w > .02 ? [[m[0], m[1], 27, w]] : null; if (d < 2 && once(h, 'slap')) sfx('smack', .3);
  } },
  // ---- it hasn't ----
  hands: { d: 2.4, cv: 'front', go(P, H, h, dt) { if (h.t < 2.1) hStop(H, dt, 90); else hWalk(h, H, Math.PI * .8 * h.side, WKA.v * .8, dt, 2); if (h.t > .25) hUp(H, h.t < .62 ? 'gasp' : 'onhead', h.t < .62 ? WP.gasp : (Q, t) => { WP.away(Q, t); Q.hPit = lerp(-.12, .42, ease((t - .7) / .5)); Q.pit += .1 * ease((t - .7) / .5); }); } },
  shirt: { d: 2.4, cv: 'front', go(P, H, h, dt) { if (h.t < .9) hStop(H, dt, 80); else hWalk(h, H, .9 * h.side, h.t < 2 ? WKA.v * .6 : 0, dt, 1.6); if (h.t > .3) hUp(H, h.t < .75 ? 'gasp' : 'shirt', h.t < .75 ? WP.gasp : (Q, t) => { Q.fac = 1; Q.hPit = .34 + .06 * Math.sin(t * 2); Q.pit += .16; }); } },
  // hands on his knees, blowing
  bent: { d: 2.4, cv: 'low2', go(P, H, h, dt) { hStop(H, dt, 95); if (h.t > .3 && !hStill(H)) hUp(H, 'gasp', WP.gasp); if (h.t > .8 && hStill(H)) { hAll(H, 'bent', (Q, t) => { const b = Math.sin(t * 3.4); Q.pit = .86 + .035 * b; Q.thR = Q.thL = Q.pit + .27; Q.knR = Q.knL = .52; Q.abR = Q.abL = .2; A3(Q, .75, .16, .25); Q.hPit = lerp(.45, -.15, ease((t - 1.7) / .5)) + .03 * b; }); h.knees = ease(H.fin.t / .35); } } },
  // legs go, and he's flat on his back looking at the sky
  flat: { d: 2.6, cv: 'crane', go(P, H, h, dt) { hStop(H, dt, 95); if (h.t > .3 && !hStill(H)) hUp(H, 'gasp', WP.gasp); if (h.t > .95 && hStill(H)) finSet(H, 'flat'); } },
  squat: { d: 2.3, cv: 'low2', go(P, H, h, dt) { hStop(H, dt, 95); if (h.t > .3 && !hStill(H)) hUp(H, 'gasp', WP.gasp); if (h.t > .9 && hStill(H)) finSet(H, 'squat'); } },
  drop: { d: 2.5, cv: 'low2', go(P, H, h, dt) { hStop(H, dt, 95); if (h.t > .3 && !hStill(H)) hUp(H, 'gasp', WP.gasp); if (h.t > .95 && hStill(H)) finSet(H, h.fk = h.fk || wDeal('hfall', ['bow', 'sky', 'face', 'hang'])); } },
  // back to the spot: what's the matter with it?
  spot: { d: 2.7, cv: 'spot', go(P, H, h, dt) { const x = PW - SPOT, y = CY, dx = x + 13 - H.x, dy = y - H.y; if (!h.th) { if (h.t < .5) hStop(H, dt, 130); else { hWalk(h, H, Math.atan2(dy, dx), clamp(hyp(dx, dy) * 2.4, 16, 74), dt); if (hyp(dx, dy) < 9 || h.t > 2.6) h.th = h.t; } } else { hStop(H, dt, 160); h.f = h.f0 = h.f0 == null ? H.face : h.f0; } H.eye = { x, y }; if (h.t > .3) hUp(H, h.th ? 'hips' : 'gasp2', h.th ? (Q, t) => { Q.hip = 1; Q.hPit = .62; Q.pit += .12; Q.tw = .16 * Math.sin(t * 5) * win(t, .5, 1.4, .2); } : (Q, t) => { WP.gasp(Q); const k = ease((t - .35) / .4); A3(Q, lerp(.85, .1, k), lerp(.95, .25, k), lerp(.5, .3, k)); Q.pit += .24 * k; Q.hPit = lerp(-.35, .45, k); }); } },
  // he takes it out on the grass
  turf: { d: 2.4, cv: 'front', go(P, H, h, dt) { if (h.t < 1.35) hStop(H, dt, 85); else if (h.t < 1.95) hStop(H, dt, 90); else hWalk(h, H, Math.PI * .75 * h.side, WKA.v, dt, 2.2); if (h.t > 1.32 && once(h, 'k')) { H.kT = 0; H.kDir = H.face; H.kPow = .55; H.kLoft = false; H.kKind = 'kick'; H.kFootL = !!(H.st && H.st.foot === 'L'); } if (h.t > 1.38 && once(h, 'g')) { spawnGrass(H.x + 11 * Math.cos(H.face), H.y + 11 * Math.sin(H.face)); sfx('thud', .5); } if (h.t > .3) hUp(H, h.t < 1.2 ? 'gasp' : h.t < 1.75 ? 'swing' : 'hips', h.t < 1.2 ? WP.gasp : h.t < 1.75 ? Q => { A6(Q, -.4, .5, .9, .7, .7, .9); Q.pit += .16; Q.hPit = .3; } : Q => { Q.hip = 1; Q.hPit = .5; Q.pit += .08; }); } },
  // off the woodwork: he can't take his eyes off it
  frame: { d: 2.5, cv: 'post', go(P, H, h, dt) { hStop(H, dt, 75); const b = S.ball; h.py = h.py == null ? CY + (Math.abs(b.y - CY) < 40 && P.whyt === 'BAR!' ? 0 : Math.sign(b.y - CY) * GW / 2) : h.py; H.eye = { x: PW, y: h.py }; if (h.t > .3) hUp(H, h.t < 1.5 ? 'gasp' : 'onhead', h.t < 1.5 ? (Q, t) => { WP.gasp(Q); const k = ease((t - .5) / .6); A3(Q, lerp(.85, .15, k), lerp(.95, .3, k), .4); Q.pit += .1 * k; Q.hPit = -.18; } : (Q, t) => { WP.away(Q, t); Q.hPit = -.05; }); } },
  // up, up and away: he watches it all the way, then his head goes
  over: { d: 2.4, cv: 'front', go(P, H, h, dt) { hStop(H, dt, 80); if (h.t > .2) hUp(H, h.t < 1.75 ? 'up' : 'hips', h.t < 1.75 ? (Q, t) => { A3(Q, .45, .55, .5); Q.pit -= .12; Q.hPit = -.62; } : (Q, t) => { const k = ease(t / .5); Q.hip = 1; Q.hPit = lerp(-.6, .6, k); Q.pit += .1 * k; }); } },
  // the long way back, and one of them comes out to meet him
  walk: { d: 3.2, cv: 'walkback', go(P, H, h, dt) {
    if (!h.on) { hStop(H, dt, 85); if (h.t > .3) hUp(H, 'gasp', WP.gasp); return; }
    const L = P.W[P.shootT], M = L.star; if (once(h, 'put')) { placePlayer(H, L.x + 226, L.y, Math.PI); H.free = true; H.vx = -WKA.v; h.f = Math.PI; h.m = M; M.role = 'mate'; wJoin(L); placePlayer(M, L.x + 26, L.y + 30, 0); M.free = true; M.wx = null; M.vx = 60; M.hl = null; M.fin = null; h.mf = 0; }
    hWalk(h, H, Math.PI, WKA.v, dt); H.eye = h.mt ? { x: H.x - 60, y: H.y + 10 } : null; hUp(H, 'low', (Q, t) => { A3(Q, .06, .16, .15); Q.hPit = .62; Q.pit += .13; });
    const tx = H.x + 1.5, ty = H.y + 14.5, dx = tx - M.x, dy = ty - M.y, d = hyp(dx, dy); M.eye = H;
    if (!h.mt) { if (dx > 26) hV(M, 88, clamp((H.y + 24 - M.y) * 2, -25, 25), dt); else { const q = h.mq = (h.mq == null ? 0 : h.mq) + 3.1 * dt; if (q < Math.PI) hV(M, Math.cos(q) * 48, Math.sin(q) * 34, dt, 420); else h.mt = h.t; h.mf = Math.min(Math.PI, q); } M.faceTo = M.face + clamp(angDiff(M.face, h.mf), -.5, .5); }
    else { hV(M, H.vx + clamp(dx * 3, -26, 26), clamp(dy * 4, -26, 26), dt); M.faceTo = Math.PI; wP(M, 'mate', true); }
    M.wk = WKA.s;
  } }
};
WP.mate = (Q, t, p) => { HH(p, [16, -4.4, 12.5], null); wArm(Q, 'R', -.2, 1.4, .1); Q.hPit = .1; };
const HCAM = {
  back: (P, H, k) => [H.x - 122 + 16 * k, H.y - 40 + 22 * k, 27, H.x, H.y, 32, 36], low: (P, H, k) => [H.x - 116 + 10 * k, H.y - 46 + 22 * k, 10, H.x, H.y, 34 + H.jz * .6, 42], front: (P, H, k) => [H.x + 116 - 18 * k, H.y + 30 - 16 * k, 27, H.x, H.y, 31, 36],
  low2: (P, H, k) => [H.x + 108 - 16 * k, H.y - 42 + 18 * k, 14, H.x, H.y, 23, 38], crane: (P, H, k) => [H.x + 78 - 26 * k, H.y - 62 + 20 * k, 20 + 74 * ease((k - .25) / .75), H.x - 6, H.y, 18 - 13 * ease((k - .25) / .5), 40],
  two: (P, H, k) => k < .4 ? [H.x - 74 + 14 * k, H.y - 30, 38, P.keeper.x, P.keeper.y, 26, 28] : [H.x + 100 - 14 * k, H.y - 26, 28, H.x, H.y, 32, 34],   // (over his shoulder at the keeper, then his face)
  slam: (P, H, k) => [H.x - 122 + 8 * k, H.y - 62, 21, H.x - 8, H.y, 29, 40], side: (P, H, k) => [H.x - 62 + 20 * k, H.y + 122, 31, H.x - 14, H.y - 6, 29, 38],
  spot: (P, H, k) => [PW - SPOT - 98 + 8 * k, CY - 58 + 20 * k, 17, PW - SPOT + 10, CY, 25, 38], post: (P, H, k, h) => [PW + 26, CY + (Math.sign((h.py || CY + 1) - CY) || 1) * (GW / 2 + 34), 24, H.x, H.y, 31, lerp(21, 14, ease(k))],
  walkback: (P, H, k, h) => { const L = P.W[P.shootT]; return [L.x + 30 - 6 * k, L.y - 40, 29, H.x - 4, H.y + 5, 29, 36]; }
};
const H_GOAL = ['pump', 'hush', 'sky', 'badge', 'stare', 'relief', 'slam', 'swap', 'leap', 'calm', 'kiss', 'shrug', 'roar'], H_BIG = ['roar', 'leap', 'slam', 'pump', 'relief', 'stare'], H_MISS = ['hands', 'shirt', 'bent', 'flat', 'squat', 'spot', 'turf', 'walk', 'drop'];
// is he getting a scene, and which? Not if it's all over (the endings have that), and not when the keeper's having one
function hPick(P) {
  P.hero = null; if (P.match || !P.W || S.human < 0 || P.sv || pensWinner(P.kicks) >= 0) return; const crit = P.crit; if (wR() > (crit ? .7 : P.humanShoots ? .62 : .38)) return;
  P.whyt = P.res === 'miss' ? penWhy() : ''; const k = P.res === 'goal' ? crit ? wDeal('hbig', H_BIG) : wDeal('hgoal', H_GOAL) : (P.whyt === 'POST!' || P.whyt === 'BAR!') && wR() < .8 ? 'frame' : P.whyt === 'OVER!' && wR() < .75 ? 'over' : wDeal('hmiss', H_MISS);
  hStart(P, k);
}
function hStart(P, k) { const H = P.shooter; P.hero = { k, t: 0, m: wR() < .5 ? 1 : -1, fl: wR() < .5, n: 2 + Math.floor(wR() * 3), sp: .9 + .2 * wR(), on: false, side: P.sd > 0 ? 1 : -1, f: null, ev: null }; H.hl = H.ev = null; H.free = true; }
function hTick(P, dt, on) {
  const h = P.hero, H = P.shooter, A = HACT[h.k]; h.t += dt; h.on = on; h.hands = null; h.knees = 0; if (!on) { wHands(H); if (H.fin) H.fin.t += dt; }
  if (H.state !== 'run') return; H.sprinting = false; A.go(P, H, h, dt); const s = hyp(H.vx, H.vy); H.wk = s < 52 ? WKA.s : null; if (h.f != null) H.faceTo = H.face + clamp(angDiff(H.face, h.f), -.45, .45); else H.faceTo = H.face;
  if (h.hands) { H.hnd = [h.hands[0], null]; if (h.g) h.g.hnd = [h.hands[0], null]; }
  if (h.knees && H.rig) H.hnd = H.rig.legs.map((L, i) => [L.knee[0] + 2 * Math.cos(H.face), L.knee[1] + 2 * Math.sin(H.face), L.knee[2] + 3, h.knees]);
  // (the keeper he's beaten, picking himself up behind him)
  const K = P.keeper; if (on && P.res === 'goal' && K.state === 'run' && S.ball.owner !== K) { K.wd = .8; wP(K, 'hips'); }
}
// the ball between his hands
function hBall(P) { const o = [[P.hero, P.shooter], [P.cel, P.keeper], [P.cut && P.cut.kp, P.keeper]].find(q => q[0] && q[0].held); if (!o) return; const H = o[1], R = H.rig; if (!R) return; const a = R.arms[0].hand, c = R.arms[1].hand, b = S.ball; b.x = (a[0] + c[0]) / 2 + 1.5 * Math.cos(H.face); b.y = (a[1] + c[1]) / 2 + 1.5 * Math.sin(H.face); b.z = Math.max(0, (a[2] + c[2]) / 2 - BR + .5); b.vx = H.vx; b.vy = H.vy; b.vz = 0; b.px = b.x; b.py = b.y; b.pz = b.z; calm(b); }
// ----- the keepers -----
// KACT: more for a save (P.sv, run by celTick)   KSAD: when he's beaten   KPRE: before a kick, on his line. Those two are shots in a cut (P.cut.kp).
// a: how long he's been at it   put: where he is when the picture cuts to him   far: how far off his line he may go. He moves like the taker (hV, hWalk)
const K_BAR = (K, y) => [PW, K.y + y * (K.rig ? K.rig.r2[1] : 1), GH + .5], kReach = K => { const R = K.rig; if (!R) return 58; const A = R.arms[0], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); return A.sh[2] - K.jz + (d(A.sh, A.el) + d(A.el, A.hand)) * .97; };
const kPut = (K, x, y, f) => { placePlayer(K, x, y, f); K.free = true; K.hl = K.hnd = K.ev = null; };
const kKneel = (Q, t, a, pit) => { Object.assign(Q, keyPose(FIN.hang, t)); Q.pit = lerp(Q.pit, pit, ease((t - a) / .3)); };
// two fists on the grass: h, when they land
const kPound = (h, K, T) => { hAll(K, 'pound', (Q, t, p) => { kKneel(Q, t, .75, 1); let up = ease((t - .8) / .25), dn = 0; T.forEach(a => { dn = Math.max(dn, a === T[T.length - 1] ? ease((t - a) / .11) : win(t, a, a + .02, .11)); }); A3(Q, lerp(.4, 2.5, up) - .85 * dn, .3, .5 + .5 * up * (1 - dn)); Q.pit += .24 * dn; Q.hPit = .3; if (p.rig) { const c = Math.cos(p.face), s = Math.sin(p.face), at = o => [p.x + 17 * c - o * s, p.y + 17 * s + o * c, 2.6, dn]; p.hl = null; p.hnd = dn > .01 ? [at(8 * Math.sign(-p.rig.r2[0] * s + p.rig.r2[1] * c)), at(-8 * Math.sign(-p.rig.r2[0] * s + p.rig.r2[1] * c))] : null; } }); T.forEach((a, i) => { if (K.fin.t > a + .1 && once(h, 'p' + i)) { spawnGrass(K.x - 14, K.y); sfx('thud', .45); } }); };
const KACT = {
  // out he comes, pulls up, and down on his knees with his arms out
  slide: { d: 2.9, cv: 'slide', far: 260, go(P, K, h, dt) { const t = h.a; if (!h.sl) { hWalk(h, K, Math.PI - .35 * h.side, 165, dt); hUp(K, 'run', Q => { A3(Q, .5, .5, 1.5); }); if (hyp(K.vx, K.vy) > 155 || t > 1.1) { h.sl = t; h.f = Math.atan2(K.vy, K.vx); } } else { hStop(K, dt, 330); if (hyp(K.vx, K.vy) < 8) finSet(K, 'slide'); } } },
  // up onto the bar, a swing, and down
  bar: { d: 3, cv: 'bar', put: (P, K) => kPut(K, PW - 3, CY + (wR() - .5) * 60, Math.PI), go(P, K, h, dt) {
    const t = h.a; hStop(K, dt); h.f = Math.PI; if (t < .3) h.z = Math.max(4, GH + .5 - kReach(K)); if (t > .4 && once(h, 'j')) { K.jvz = Math.sqrt(2 * GRAV * (h.z + 1.5)); h.up = t; }
    if (h.up && !h.on2 && K.jz > h.z - .6) { h.on2 = t; sfx('post', .16); } const hg = h.on2 && t < h.on2 + 1.45; if (hg) { K.jz = h.z; K.jvz = 0; K.x = PW - 3 - 3 * Math.sin((t - h.on2) * 2.5); } if (h.on2 && !hg && !h.dn && K.jz <= 0) h.dn = t;
    const w = h.up ? ease((t - h.up) / .2) * (h.on2 ? 1 - ease((t - h.on2 - 1.42) / .16) : 1) : 0; K.hl = null; if (w > 0) K.hnd = [K_BAR(K, 9).concat(w), K_BAR(K, -9).concat(w)];
    hAll(K, 'bar', Q => { const a = h.a, c = win(a, .12, .34, .16), l = h.dn ? ease((a - h.dn) / .1) * (1 - ease((a - h.dn - .16) / .35)) : 0, s = h.on2 ? Math.sin((a - h.on2) * 2.5) * (1 - ease((a - h.on2 - 1.4) / .3)) : 0; sink(Q, .5 * c + .55 * l); Q.pit = .25 * c + .3 * l - .16 * s; Q.thR += .3 * s; Q.thL += .42 * s; Q.knR += .35 * Math.abs(s); Q.knL += .5 * Math.abs(s); if (h.up) A3(Q, 2.9 * w + .3, .2, .15); else A3(Q, -.5 * c, .2, .3); if (h.dn) { const e = ease((a - h.dn - .35) / .25); A3(Q, lerp(.3, 2.3, e), .55, .5); Q.hPit = -.3 * e; } else Q.hPit = -.35 * w; });
  } },
  // no, no, no
  wag: { d: 2.5, cv: 'front', far: 120, go(P, K, h, dt) { hWalk(h, K, Math.PI, h.a < 1.9 ? WKA.v * .8 : 0, dt); K.eye = P.shooter; h.fing = K; hUp(K, 'wag', (Q, t) => { const k = ease(t / .3); A6(Q, 1.2 * k, .52 * k + .26 * k * Math.sin(t * 9.5), 1.75 * k, .1, .3, .3); Q.tw = .07 * Math.sin(t * 9.5); Q.hPit = .05; Q.pit -= .04; }); } },
  // read you like a book
  temple: { d: 2.4, cv: 'front', far: 120, go(P, K, h, dt) { hWalk(h, K, Math.PI, h.a < 1.7 ? WKA.v * .7 : 0, dt); K.eye = P.shooter; h.fing = null; hUp(K, 'temple', (Q, t, p) => { const c = pos(osc(t, 1.9)) * win(t, .4, 1.7, .15); HH(p, [5.2 + 2.6 * c, 3.5, 23.5], null); Q.hPit = .05 + .16 * win(t, 1.6, 1.8, .2); }); } },
  // fists on his chest, then arms out: come on!
  thump: { d: 2.6, cv: 'low', far: 130, go(P, K, h, dt) { hWalk(h, K, Math.PI, h.a < 1.4 ? WKA.v : 0, dt); [.45, .73, 1.01, 1.29].forEach((a, i) => { if (h.a > a && once(h, 'b' + i)) sfx('thud', .3); }); hUp(K, h.a < 1.5 ? 'thump' : 'wide', h.a < 1.5 ? (Q, t, p) => { const r = pos(osc(t - .2, 1.78, 1.4)), l = pos(-osc(t - .2, 1.78, 1.4)); HH(p, [4, 6.4 + 5 * r, 11], [-4, 6.4 + 5 * l, 11]); Q.hPit = -.05; } : (Q, t) => { const k = ease(t / .25); A3(Q, .8 * k, .95 * k, 1.1); Q.pit -= .15 * k; Q.hPit = -.36 * k; Q.hPit += .02 * Math.sin(t * 38); }); } },
  // he's still down there: both fists into the turf
  pound: { d: 2.6, cv: 'low', go(P, K, h, dt) { hStop(K, dt); h.f = Math.PI; kPound(h, K, [1.2, 1.55, 1.9]); } },
  flex: { d: 2.4, cv: 'front', far: 110, go(P, K, h, dt) { hWalk(h, K, Math.PI, h.a < .7 ? WKA.v : 0, dt); if (h.a > .3) hUp(K, 'flex', (Q, t, p) => CELS.flex[2](Q, t, p, h)); } },
  // thank you, old friend
  post: { d: 2.6, cv: 'post', put: (P, K, h) => { h.ps = K.y < CY ? -1 : 1; kPut(K, PW - 4, CY + h.ps * (GW / 2 - 34), h.ps * Math.PI / 2); }, go(P, K, h, dt) { h.f = h.ps * Math.PI / 2; const y = CY + h.ps * (GW / 2), d = Math.abs(y - K.y); if (d > 10.5 && h.a < 1.6) hV(K, 0, h.ps * clamp((d - 9.5) * 3, 6, WKA.v), dt); else hStop(K, dt); kPost(K, h, y, h.a, [[33, .1], [38, -.1]], .95); [1.15, 1.45, 1.75].forEach((a, i) => { if (h.a > a && once(h, 'c' + i)) sfx('smack', .16); }); hUp(K, 'post', (Q, t) => { const k = ease((h.a - .75) / .3); A3(Q, 1.2 * k, .2, .8); Q.pit += .1 * k; Q.hPit = .12 * k; }); } },
  // he's caught it: up it goes for everyone to see, then it's his
  ball: { d: 2.7, cv: 'high', far: 120, go(P, K, h, dt) { h.held = true; hWalk(h, K, Math.PI, h.a < 1.2 ? WKA.v : 0, dt); hUp(K, 'ball', (Q, t, p) => { const u = ease((t - .3) / .3), d = ease((t - 1.55) / .3); HH(p, [4.4 - .8 * d, lerp(lerp(9.5, 4, u), 7.6, d), lerp(lerp(11, 32, u), 10, d)], [-4.4 + .8 * d, lerp(lerp(9.5, 4, u), 7.6, d), lerp(lerp(11, 32, u), 11, d)]); Q.pit += -.1 * u * (1 - d) + .06 * d; Q.hPit = -.34 * u * (1 - d) + .3 * d; }); } }
};
// hands on the post at y: hs [height, how far out], w how firmly
function kPost(K, h, y, t, hs, w0) { const w = ease((t - .75) / .3) * w0, s = Math.sign(y - K.y) || 1; K.hl = null; if (w > .01) K.hnd = hs.map(([z, o], i) => { const c = h.pat ? h.pat(t, i) : 0; return [PW - 2 + o * 14, y - s * (2.2 + c), z, w]; }); }
const KSAD = {
  slap: { d: 2.5, cv: 'low', put: (P, K) => kPut(K, PW - 30, clamp(K.y, CY - 85, CY + 85), Math.PI), go(P, K, h, dt) { hStop(K, dt); h.f = Math.PI; kPound(h, K, [1.15, 1.5]); if (h.a < .02 && K.fin) K.fin.t = .6; } },
  sit: { d: 2.4, cv: 'low', put: (P, K) => kPut(K, PW - 30, clamp(K.y, CY - 85, CY + 85), Math.PI), go(P, K, h, dt) { hStop(K, dt); h.f = Math.PI; hAll(K, 'sit', (Q, t) => { kKneel(Q, t, .9, .2); Q.hPit = lerp(.6, -.32, ease((t - 1.5) / .5)) + .2 * ease((t - 2.4) / .4); Q.tw = .05 * Math.sin(t * 7) * win(t, 1.4, 2.6, .3); A3(Q, .75, .16, .5); }); if (h.a < .02 && K.fin) K.fin.t = .8; } },
  // forehead on the post, and he lets it have one
  lean: { d: 2.5, cv: 'post', put: (P, K, h) => { h.ps = K.y < CY ? -1 : 1; kPut(K, PW - 4, CY + h.ps * (GW / 2 - 11), h.ps * Math.PI / 2); h.pat = (t, i) => i ? 0 : 9 * win(t, 1.72, 1.86, .12); }, go(P, K, h, dt) { h.f = h.ps * Math.PI / 2; hStop(K, dt); kPost(K, h, CY + h.ps * GW / 2, h.a + .9, [[34, .1], [40, -.1]], 1); if (h.a > 1.1 && once(h, 's')) sfx('post', .14); hUp(K, 'lean', Q => { A3(Q, 1.3, .2, .8); Q.pit += .16; Q.hPit = .42; }); } },
  // fetches it out, and boots it as far as he can
  boot: { d: 2.7, cv: 'wide', put: (P, K, h) => { kPut(K, PW - 26, clamp(K.y, CY - 60, CY + 60), Math.PI); K.vx = -40; const b = S.ball; b.inNet = false; b.owner = null; b.vx = b.vy = b.vz = 0; h.held = true; }, go(P, K, h, dt) {
    const b = S.ball; hWalk(h, K, Math.PI, h.held ? 62 : h.kd ? 0 : 50, dt); if (h.a > .75 && h.held) { h.held = false; b.vx = K.vx - 26; b.vy = K.vy; b.vz = 10; }
    if (!h.held && !h.kd && b.z < 14 && b.vz < 0) { h.kd = h.a; K.kT = 0; K.kDir = Math.PI; K.kPow = .9; K.kLoft = true; K.kKind = 'kick'; } if (h.kd && h.a > h.kd + .05 && once(h, 'k')) { b.vx = -640; b.vy = (wR() - .5) * 260; b.vz = 330; sfx('shot'); }
    if (h.held) hUp(K, 'carry', (Q, t, p) => { HH(p, [4.3, 9.5, 11], [-4.3, 9.5, 11]); Q.hPit = .3; }); else if (h.kd && h.a > h.kd + .5) hUp(K, 'hips', Q => { Q.hip = 1; Q.hPit = .1; }); else hUp(K, 'swing', Q => { A6(Q, .3, .8, .4, .5, 1, .3); });
  } },
  // that close
  close: { d: 2.4, cv: 'front', put: (P, K) => kPut(K, PW - 34, clamp(K.y, CY - 85, CY + 85), Math.PI), go(P, K, h, dt) { hStop(K, dt); h.f = Math.PI; hUp(K, h.a < 1.45 ? 'close' : 'drop', h.a < 1.45 ? (Q, t, p) => { const s = .5 * Math.sin(t * 9); HH(p, [4.6, 11, 11 + s], [-4.6, 11, 11 + s]); Q.hPit = .32; Q.tw = .05 * Math.sin(t * 6); } : (Q, t) => { A3(Q, .05, .2, .15); Q.hPit = lerp(.32, -.4, ease(t / .4)); Q.pit -= .06; }); } },
  heads: { d: 2.3, cv: 'front', put: (P, K) => kPut(K, PW - 30, clamp(K.y, CY - 85, CY + 85), Math.PI), go(P, K, h, dt) { if (h.a > .5) hWalk(h, K, Math.PI, WKA.v * .7, dt); else hStop(K, dt); hUp(K, 'onhead', (Q, t) => { WP.away(Q, t); Q.hPit = lerp(-.1, .4, ease((t - .8) / .5)); }); } },
  flat: { d: 2.4, cv: 'crane', put: (P, K) => kPut(K, PW - 44, clamp(K.y, CY - 70, CY + 70), Math.PI), go(P, K, h, dt) { hStop(K, dt); h.f = Math.PI; finSet(K, 'flat'); if (h.a < .02) K.fin.t = 1; } }
};
const KPRE = {
  // up to slap the bar, for luck
  kbar: { d: 2.5, cv: 'bar', put: (P, K) => kPut(K, PW - 4, CY, Math.PI), go(P, K, h, dt) {
    const t = h.a; hStop(K, dt); h.f = Math.PI; if (t < .3) h.z = Math.max(4, GH - kReach(K)); if (t > .55 && once(h, 'j')) { K.jvz = Math.sqrt(2 * GRAV * (h.z + 1)); h.up = t; } if (h.up && !h.hit && (K.jz > h.z - .4 || K.jvz < 0)) { h.hit = t; sfx('post', .22); } if (h.hit && !h.dn && K.jz <= 0) h.dn = t;
    const w = h.up ? ease((t - h.up) / .2) * (h.hit ? 1 - ease((t - h.hit - .04) / .14) : 1) : 0; K.hl = null; if (w > 0) K.hnd = [K_BAR(K, 5).concat(w), null];
    hAll(K, 'kbar', Q => { const a = h.a, c = win(a, .25, .5, .16), l = h.dn ? ease((a - h.dn) / .1) * (1 - ease((a - h.dn - .14) / .3)) : 0, e = h.dn ? ease((a - h.dn - .3) / .3) : 0; sink(Q, .48 * c + .45 * l + .3 * e); Q.pit = .24 * c + .25 * l + .16 * e; A6(Q, -.5 * c + 2.9 * w + .5 * e, .2 + .4 * e, .3 + .5 * e, -.5 * c + .5 * w + .5 * e, .3 + .4 * e, .6); Q.hPit = -.35 * w * (1 - e); wide(Q, .12 + .16 * e); });
  } },
  // bouncing along his line, arms out
  kbounce: { d: 2.4, cv: 'low', put: (P, K) => kPut(K, PW - 7, CY - 14, Math.PI), go(P, K, h, dt) { h.f = Math.PI; hV(K, 0, (Math.floor(h.a / .62) % 2 ? -1 : 1) * 42, dt); if (K.jz <= 0 && h.a > (h.nx || .1)) { K.jvz = 62; h.nx = h.a + .31; } hUp(K, 'big', (Q, t) => { const s = osc(t, 1.6); A6(Q, .9 + .22 * s, 1.15, .35, .9 - .22 * s, 1.15, .35); Q.hPit = -.02; }); } },
  // gloves together, twice, and he's ready
  kgloves: { d: 2.4, cv: 'front', put: (P, K) => kPut(K, PW - 7, CY, Math.PI), go(P, K, h, dt) { hStop(K, dt); h.f = Math.PI; const T = [.5, .85, 1.2]; T.forEach((a, i) => { if (h.a > a && once(h, 'c' + i)) sfx('smack', .22); }); hUp(K, h.a < 1.55 ? 'gloves' : 'ready', h.a < 1.55 ? (Q, t, p) => { let c = 1; T.forEach(a => { c = Math.min(c, Math.abs(t - a) / .17); }); c = ease(c); HH(p, [1.7 + 6 * c, 11, 12], [-1.7 - 6 * c, 11, 12]); Q.hPit = .22; } : (Q, t) => { const k = ease(t / .3); A3(Q, .75 * k, .75 * k, .7); Q.pit += .12 * k; Q.hPit = -.1; }); } },
  // off his line, arms wide: look how big I am
  kbig: { d: 2.6, cv: 'over', put: (P, K) => kPut(K, PW - 10, CY, Math.PI), go(P, K, h, dt) { hWalk(h, K, Math.PI, h.a < 1.1 ? WKA.v * .7 : 0, dt); K.eye = { x: PW - SPOT - 48, y: CY + 16 }; hUp(K, 'wide', (Q, t) => { const k = ease((t - .3) / .5); A3(Q, .25 + .95 * k, .3 + 1 * k, .25); Q.pit -= .06 * k; Q.hPit = -.1 * k; }); } }
};
const KCAM = {
  front: (K, k, h) => [K.x - 116 + 16 * k, K.y - (44 - 22 * k) * h.m, 27, K.x, K.y, 32, 36], low: (K, k, h) => [K.x - 118 + 14 * k, K.y - (50 - 20 * k) * h.m, 12, K.x, K.y, 27, 38], slide: (K, k, h) => [K.x - 128 + 26 * k, K.y - (56 - 22 * k) * h.m, 12, K.x, K.y, 23, 40],
  bar: (K, k, h) => [PW - 158 + 20 * k, K.y - (66 - 24 * k) * h.m, 16, PW, K.y, 43, 42], post: (K, k, h) => { const s = h.ps || 1; return [PW - 104 + 12 * k, K.y + s * (62 - 16 * k), 29, PW - 4, K.y + s * 4, 35, 38]; },
  high: (K, k, h) => [K.x - 132 + 18 * k, K.y - (50 - 20 * k) * h.m, 16, K.x, K.y, 36, 42],
  wide: (K, k, h) => [K.x - 150, K.y - 92 * h.m, 22, K.x - 16, K.y, 31, 42], crane: (K, k, h) => [K.x - 74 + 26 * k, K.y - (58 - 20 * k) * h.m, 30 + 62 * ease(k), K.x, K.y, 8, 40], over: (K, k, h) => [K.x - 150 + 30 * k, K.y - 14 * h.m, 13, K.x, K.y, 33, 38]
};
const K_SAVE = ['roar', 'sky', 'slide', 'bar', 'wag', 'temple', 'thump', 'pound', 'flex', 'post'], K_BIG = ['big', 'slide', 'bar', 'pound', 'thump'], K_SAD = ['slap', 'sit', 'lean', 'boot', 'close', 'heads', 'flat'];
const kNew = K => ({ a: 0, side: wR() < .5 ? 1 : -1, m: wR() < .5 ? 1 : -1, f: null, ev: null });
// (his hands, his pace, which way he's facing)
function kMove(P, K, A, h, dt, cut) { K.sprinting = false; if (!cut) { wHands(K); if (K.fin) K.fin.t += dt; } A.go(P, K, h, dt); h.a += dt; const s = hyp(K.vx, K.vy); K.wk = s < 52 ? WKA.s : null; K.faceTo = h.f != null ? K.face + clamp(angDiff(K.face, h.f), -.45, .45) : K.face; }
// his shot in a cut
function kTick(P, C, dt) { const s = C.sh.find(q => q.who === 'K'); if (!s || C.t < s.t0) return; const K = P.keeper, A = KSAD[s.act] || KPRE[s.act]; let h = C.kp; if (!h) { h = C.kp = kNew(K); K.act = K.eye = null; K.ka = null; A.put(P, K, h); } kMove(P, K, A, h, dt, true); }
// the old ones, a bit different every time: which arm, how many pumps, how quick, and more in it as the shootout goes on
function celVary(P, C) {
  const k = P.sv, D = CEL[k], v = C.v = { m: wR() < .5 ? 1 : -1, z: wR(), s: 1, g: 1 + Math.min(.16, P.n * .016) }; C.D = D; if (k === 'shush') return HANDS.pen.shush;
  let K = HANDS.pen[k], x = 0; v.s = .92 + .2 * wR(); if (k === 'roar') { const n = 2 + Math.floor(wR() * 3), [dn, up] = [K[3][1], K[2][1]], o = K.slice(0, 3); let t = o[2][0]; for (let i = 1; i < n; i++) o.push([t += .23, dn], [t += .21, up]); x = t - K[6][0]; K = o.concat(K.slice(7).map(([a, q]) => [a + x, q])); }
  const fl = wR() < .5; C.D = Object.assign({}, D, { dur: (D.dur + x) * v.s, h: D.h * v.g, j: D.j.map(a => a * v.s) }); return K.map(([a, q]) => { const Q = Object.assign({}, q); if (fl) flipPose(Q); return [a * v.s, Q]; });
}
// ----- goal celebrations, and the goal again -----
// After a goal: a moment of the real thing, then (each under a wipe) a celebration and a replay, then the kick-off. A click, Space or Enter skips
// whichever part is on. The clock's stopped and everyone's put back for the kick-off afterwards, so none of it changes a match.
let goalMode = 'full';
try { const m = localStorage.getItem('jl-goals'); if (['full', 'replay', 'off'].includes(m)) goalMode = m; } catch (e) {}
const gsE = () => S.phase === 'goal' && S.celebrate && S.celebrate.E || null, curEnd = () => S.pens && S.pens.end || gsE();
const gsOn = () => S.phase === 'goal' && S.celebrate && ['cel', 'rep'].includes(S.celebrate.st);

// ---- the moves ----
// Each one: name, how long, what his body does (Q: the pose, starting from standing; t: seconds in; p: him), and
//   k: where he goes (jumps, spins, steps)   mates: how many do it with him   file: they line up behind each other, side on   up: he's still running
//   at: where ('touch' the touchline, 'end' behind the goal line, 'front' running at the camera, 'flag' the corner)   R: how far off the camera is
//   r: how close the others come while he's at it   end: false if nobody jumps on him afterwards   ty: how he turns to the camera
const A6 = (Q, a, b, c, d, e, f) => { Q.aTR = a; Q.aAR = b; Q.aKR = c; Q.aTL = d; Q.aAL = e; Q.aKL = f; return Q; }, A3 = (Q, a, b, c) => A6(Q, a, b, c, a, b, c);
const osc = (t, hz, ph = 0) => Math.sin(TAU * hz * t + ph), pos = v => Math.max(0, v), win = (t, a, b, s = .18) => ease((t - a) / s) * (1 - ease((t - b) / s));
// hands put somewhere, from his hips: [to his right, in front, up]. (Shoulders 14 up, face 22)
const hPlace = (p, h) => { const R = p.rig; if (!R) return null; const m = a => a && [0, 1, 2].map(i => R.o[i] + R.r2[i] * a[0] + R.f2[i] * a[1] + R.u2[i] * a[2]).concat(h.w * (a[3] == null ? 1 : a[3])); return [m(h.R), m(h.L)]; };
const HH = (p, R, L, w = 1) => { p.hl = { R, L, F: p.fin, w: w * ease(p.fin.t / .28) }; p.hnd = hPlace(p, p.hl); };
const lean = (Q, a) => { Q.pit += a; Q.thR += a; Q.thL += a; }, sink = (Q, k) => { Q.thR += k; Q.thL += k; Q.knR += 2 * k; Q.knL += 2 * k; }, wide = (Q, a) => { Q.abR = Q.abL = a; };
const stepL = (Q, s, a = .6) => { const r = pos(s), l = pos(-s); Q.thR += a * r; Q.knR += 1.7 * a * r; Q.thL += a * l; Q.knL += 1.7 * a * l; };
const sway = (Q, s, a = .1) => { Q.rol += a * s; Q.ptw = -2 * a * s; Q.tw = 2 * a * s; Q['kn' + (s > 0 ? 'R' : 'L')] += 2 * a * Math.abs(s); Q['th' + (s > 0 ? 'R' : 'L')] += a * Math.abs(s); };
const once = (p, id) => { p.ev = p.ev || {}; if (p.ev[id]) return false; return p.ev[id] = true; }, jump = (p, v) => { if (p.jz <= 0) p.jvz = v; };
const seat = (Q, a, k = .6, ab = .12) => { Q.pit = a; Q.thR = Q.thL = 1.4 + a; Q.knR = Q.knL = k; Q.abR = Q.abL = ab; Q.minZ = 3.2; };
const flip = (Q, t, t0, d, dir) => { const u = (t - t0) / d; if (u <= 0 || u >= 1) { if (u > -.4 && u <= 0) { sink(Q, .55 * ease((u + .4) / .3)); A3(Q, 2.4 * ease((u + .4) / .4), .2, .2); } else if (u >= 1 && u < 1.5) sink(Q, .5 * (1 - (u - 1) * 2)); return; } const s = Math.sin(Math.PI * u); Q.pit = dir * TAU * ease(u) * .5 + dir * TAU * u * .5; Q.minZ = 21; Q.thR = Q.thL = .2 + 1.7 * s; Q.knR = Q.knL = .2 + 2 * s; A3(Q, 2.6 - 1.7 * s, .25, .3 + s); };
const flips = (T, d) => (p, t) => { T.forEach((a, i) => { if (t >= a && once(p, 'f' + i)) jump(p, 280 * d); }); };
// hands in order, on the beat
const hseq = (p, t, S0, bt) => { const i = clamp(Math.floor(t / bt), 0, S0.length - 1), a = S0[Math.max(0, i - 1)], b = S0[i], k = ease((t / bt - i) / .45), m = j => [0, 1, 2].map(c => lerp(a[j][c], b[j][c], k)); HH(p, m(0), m(1)); };
const CELS = {
  // dances
  griddy: ['The Griddy', 4.1, (Q, t, p) => { const g = ease((t - 2.9) / .25), s = osc(t, 1.55), a = osc(t, 1.55, .6), r = pos(s), l = pos(-s), b = Math.abs(osc(t, 1.55)); sink(Q, .2 + .12 * b); Q.thR += .62 * r; Q.knR -= .42 * r; Q.thL += .62 * l; Q.knL -= .42 * l; Q.ptw = .25 * s; Q.pit = .12; A3(Q, .15 + .95 * a * (1 - g), .24, .55); Q.hPit = -.05 + .08 * b; if (g > 0) HH(p, [4.6, 6.6, 17.4], [-4.6, 6.6, 17.4], g); }, { mates: 2, k: (p, t, dt, E) => { if (t < 2.9) { p.x += Math.cos(E.f) * 20 * dt; p.y += Math.sin(E.f) * 20 * dt; } } }],
  flag: ['Corner flag dance', 3.6, (Q, t, p) => { const s = osc(t, 1.5); sink(Q, .22 + .08 * Math.abs(s)); sway(Q, s, .17); Q.pit = -.05; HH(p, [2.5, 5.2, 4.5 + s], [-9, 8, 22 + 2 * s]); Q.hPit = -.15; }, { at: 'flag' }],
  samba: ['Samba steps', 3.6, (Q, t) => { const s = osc(t, 2.1); stepL(Q, s, .5); sway(Q, s, .1); A6(Q, .9 + .5 * s, .55, 1.3, .9 - .5 * s, .55, 1.3); Q.pit = .05; }, { mates: 3 }],
  robot: ['The Robot', 3.8, (Q, t, p) => { const P = [[1.5, .1, .02, 0, .15, 1.55], [0, .15, 1.55, 1.5, .1, .02], [.1, 1.45, 1.5, .1, 1.45, -.1], [.1, 1.45, -.1, .1, 1.45, 1.5], [1.5, 0, 1.5, 1.5, 0, 1.5]], b = t * 2.3, i = Math.floor(b), k = clamp((b - i) * 5, 0, 1), a = P[i % 5], c = P[(i + 1) % 5]; A6(Q, ...a.map((v, j) => lerp(v, c[j], k))); const h = [-.35, .35, 0, .3, -.3]; Q.tw = lerp(h[i % 5], h[(i + 1) % 5], k); Q.hPit = i % 2 ? .12 : -.08; Q.rol = Q.tw * .22; }],
  floss: ['The Floss', 3.6, (Q, t, p) => { const s = clamp(1.5 * osc(t, 1.7), -1, 1), f = osc(t, .85, .8) > 0 ? 1 : -1; sink(Q, .16); Q.rol = -.13 * s; Q.ptw = .3 * s; HH(p, [2 + 13 * s, 6.5 * f, 3], [-2 + 13 * s, -6.5 * f, 3]); }, { mates: 2 }],
  dab: ['The Dab', 3, (Q, t, p) => { const s = t % 1.9 < .95 ? 1 : -1, w = ease((t % .95) / .16); lean(Q, .1 * w); Q.rol = -.12 * s * w; Q.hPit = .55 * w; Q.tw = -.35 * s * w; const a = [s * -7, 8.5, 21], b = [s * -19, 3, 24]; HH(p, s > 0 ? a : b.map((v, i) => v), s > 0 ? b : a, w); wide(Q, .22); }],
  worm: ['The Worm', 3.4, (Q, t) => { const q = t * TAU * 1.25, k = ease(t / .4); Q.pit = lerp(.3, 1.5 + .32 * Math.sin(q), k); Q.thR = Q.thL = -.1 + .4 * Math.sin(q - 1.7); Q.knR = Q.knL = .55 + .5 * Math.sin(q - 2.6); wide(Q, .1); A3(Q, .75 + .3 * Math.sin(q), .5, 2 - .4 * Math.sin(q)); Q.hPit = -.55; Q.bob = 2.5 + 2.5 * Math.sin(q); }, { ty: 1.25, r: 60, k: (p, t, dt) => { if (t > .3) { p.x += Math.cos(p.face) * 26 * dt; p.y += Math.sin(p.face) * 26 * dt; } } }],
  twist: ['The Twist', 3.4, (Q, t) => { const s = osc(t, 1.6); sink(Q, .3 + .18 * osc(t, .4)); Q.ptw = .6 * s; Q.tw = -.55 * s; A6(Q, .8 - .5 * s, .4, 1.4, .8 + .5 * s, .4, 1.4); }, { mates: 3 }],
  maca: ['The line dance', 4.4, (Q, t, p) => { const s = osc(t, 1.1); sway(Q, s, .09); sink(Q, .1); const o = [6, 15, 14], O = [-6, 15, 14], e = [7, 3, 24], G = [-7, 3, 24], x = [-5, 5, 13], X = [5, 5, 12], h = [6.4, 1, 3], H = [-6.4, 1, 3], z = [7, 1, 0], Z = [-7, 1, 0]; hseq(p, t, [[o, Z], [o, O], [x, O], [x, X], [e, X], [e, G], [h, G], [h, H], [h, H]], .48); }, { mates: 4 }],
  chicken: ['The Chicken', 3.3, (Q, t, p) => { const s = pos(osc(t, 3)); sink(Q, .3); stepL(Q, osc(t, 1.5), .3); lean(Q, .22); A3(Q, -.1, .45 + .75 * s, 2.2); Q.hPit = -.2 + .3 * osc(t, 3); }, { mates: 2, k: (p, t, dt) => { p.face += .7 * osc(t, .5) * dt; } }],
  spin: ['Helicopter spin', 2.8, (Q, t, p) => { Q.pit = -.06; Q.hPit = -.3; stepL(Q, osc(t, 2.6), .28); HH(p, [21, 0, 14.5], [-21, 0, 14.5]); }, { k: (p, t, dt) => { p.face += 9.5 * win(t, 0, 2.3, .4) * dt; }, r: 46 }],
  stir: ['Stir the pot', 3.2, (Q, t, p) => { const a = t * TAU * 1.1; sway(Q, Math.sin(a), .13); sink(Q, .24); HH(p, [1 + 5 * Math.cos(a), 9 + 2.5 * Math.sin(a), 8], [-1 + 5 * Math.cos(a), 9 + 2.5 * Math.sin(a), 9.5]); }, { mates: 1 }],
  lasso: ['The Lasso', 3.3, (Q, t, p) => { const a = t * TAU * 1.9, s = osc(t, 1.9); stepL(Q, s, .45); sink(Q, .15); HH(p, [5 + 5 * Math.cos(a), 1 + 5 * Math.sin(a), 29], [-6.4, 1, 3.4]); Q.hPit = -.15; }, { mates: 2 }],
  conga: ['The Conga', 4, (Q, t, p, E) => { const s = osc(t, 1.35), n = p.gi; Q.rol = .1 * s; Q['th' + (s > 0 ? 'L' : 'R')] += .75 * Math.abs(s) ** 3; const a = n && E.G[n - 1]; if (a && a.rig) p.hnd = [1, 0].map(i => { const h = a.rig.arms[1 - i].sh; return [h[0], h[1], h[2] + 1, 1]; }); else A3(Q, 2.6 + .25 * s, .5, .4); }, { mates: 5, file: 21, R: 150, end: false, k: (p, t, dt, E) => { p.x += Math.cos(p.face) * 30 * dt; p.y += Math.sin(p.face) * 30 * dt; } }],
  // acting it out
  siu: ['Jump, turn, land', 2.6, (Q, t) => { const l = ease((t - .72) / .1); if (t < .72) { sink(Q, .45 * win(t, -.1, .1, .1)); A3(Q, lerp(.4, 2.5, ease((t - .1) / .25)), .5, .4); Q.thR += .5 * win(t, .2, .55); Q.knR += .9 * win(t, .2, .55); } else { wide(Q, .46 * l); A3(Q, lerp(2.4, -.42, l), .55, .04); Q.pit = -.12 * l; Q.hPit = -.38 * l; Q.thR += .12; Q.thL += .12; Q.knR = Q.knL = .2 + .5 * (1 - ease((t - .8) / .25)); } }, { from: Math.PI, k: (p, t, dt, E) => { if (t > .14 && once(p, 'j')) jump(p, 160); p.face = E.f + Math.PI * (1 - ease((t - .18) / .5)); if (t > .74 && once(p, 'l') && !S.demo) crowdPlay('roar', 1.1, 0, 2600, 1.12); } }],
  arms: ['Arms folded', 2.6, (Q, t) => { Q.fold = ease(t / .3); Q.pit = -.09; Q.hPit = -.16 + .06 * osc(t, .4); wide(Q, .26); }],
  zen: ['Zen', 3.2, (Q, t, p) => { const k = ease(t / .4); Q.minZ = 3.2; Q.thR = Q.thL = 1.45 * k; Q.knR = Q.knL = 2.5 * k; Q.abR = Q.abL = .95 * k; Q.crs = k; Q.pit = -.02; HH(p, [10.5, 9.5, 4.6], [-10.5, 9.5, 4.6]); Q.hPit = .1; }],
  cradle: ['Rock the baby', 3.5, (Q, t, p) => { const s = osc(t, .95); sway(Q, s, .1); HH(p, [6 + 5 * s, 8.5, 8 + 1.2 * s], [-6 + 5 * s, 8.5, 9.5 - 1.2 * s]); Q.hPit = .35; Q.tw += .2 * s; }, { mates: 3 }],
  bump: ['Ball up the shirt', 3.3, (Q, t, p) => { Q.pit = -.12; const u = ease((t - 1.3) / .3); HH(p, [3.5, 9, 3.5, 1 - u], [-3.5, 9, 3.5]); Q.mth = u; Q.hPit = .12; sway(Q, osc(t, .7), .05); }, { bump: true, r: 44 }],
  archer: ['The Archer', 3, (Q, t, p) => { const d = ease((t - .35) / .8), r = ease((t - 1.5) / .08); wide(Q, .24); Q.tw = .5; Q.pit = -.05; HH(p, r > 0 ? [lerp(5, 13, r), lerp(2, -2, r), 16] : [lerp(-7, 5, d), lerp(12, 2, d), 16], [-9.5, 14, 17]); Q.hPit = -.12; }, { ty: .7 }],
  heart: ['Heart hands', 3, (Q, t, p) => { const s = .8 * pos(osc(t, 1.3)); HH(p, [2.6 + s * .4, 9.5 + 2 * s, 12], [-2.6 - s * .4, 9.5 + 2 * s, 12]); Q.hPit = -.05; sway(Q, osc(t, .65), .05); }],
  sky: ['Point to the sky', 2.9, (Q, t) => { const k = ease(t / .5); A3(Q, 2.9 * k, .22, .06); Q.hPit = -.62 * k; Q.pit = -.1 * k; }],
  ear: ["Can't hear you", 3, (Q, t, p) => { const s = t < 1.5 ? 1 : -1, w = ease((t % 1.5) / .25); lean(Q, .12 * w); Q.rol = .12 * s * w; Q.tw = -.3 * s; const a = [s * 7.8, 3, 18.6], b = [s * -12, 8, 6]; HH(p, s > 0 ? a : b, s > 0 ? b : a, w); wide(Q, .2); }],
  shush: ['Shush', 2.7, (Q, t) => { Q.lip = ease(t / .3); Q.hPit = -.02; Q.aAL = .3; Q.tw = .12 * osc(t, .4); }, { k: (p, t, dt, E) => { E.fing = p; } }],
  phone: ['On the phone', 3, (Q, t, p) => { HH(p, [7.4, 3.6, 17.4], [-10, 9 + 1.5 * osc(t, 1.4), 12 + 2 * osc(t, 1.4)]); Q.rol = .08; Q.hPit = .06 + .1 * osc(t, 1.2); sway(Q, osc(t, .5), .05); }],
  golf: ['Golf swing', 3, (Q, t, p) => { const b = ease((t - .35) / .55) * (1 - ease((t - 1.05) / .16)), f = ease((t - 1.1) / .3), P = [lerp(lerp(0, 12, b), -11, f), lerp(lerp(10, 5, b), 3, f), lerp(lerp(3, 20, b), 21, f)]; lean(Q, .3 * (1 - f)); wide(Q, .22); Q.tw = .7 * b - .8 * f; Q.ptw = -.4 * f; HH(p, P, [P[0] + .8, P[1], P[2] + 2]); Q.hPit = lerp(.3, -.1, f); }, { ty: .5 }],
  boxing: ['Shadow boxing', 3.2, (Q, t, p) => { const s = osc(t, 1.9), r = pos(s) ** 2, l = pos(-s) ** 2; sink(Q, .2 + .06 * osc(t, 3.8)); Q.thL += .25; Q.thR -= .2; Q.tw = -.4 * r + .4 * l; lean(Q, .1); HH(p, [3, 7 + 9 * r, 18.5], [-3, 7 + 9 * l, 18.5]); }, { at: 'flag', ty: Math.PI * .55, R: 108 }],
  salute: ['The Salute', 2.6, (Q, t, p) => { const w = win(t, .15, 1.9, .2); Q.abR = Q.abL = .04; HH(p, [8, 5.4, 21.2], null, w); Q.pit = -.05; Q.hPit = -.08; }, { mates: 4 }],
  guitar: ['Air guitar', 3.4, (Q, t, p) => { const s = osc(t, 3.2); wide(Q, .3); sink(Q, .22); Q.pit = -.12 + .1 * osc(t, 1.6); Q.hPit = .2 + .28 * osc(t, 1.6); HH(p, [4, 7.4, 4 + 2.6 * s], [-13, 9, 12 + osc(t, .7)]); }, { mates: 1 }],
  drums: ['Air drums', 3.1, (Q, t, p) => { const s = osc(t, 2.6); sink(Q, .4); HH(p, [6 + 3 * osc(t, .65), 10, 11 + 5 * s], [-6 + 3 * osc(t, .65), 10, 11 - 5 * s]); Q.hPit = .1 + .25 * osc(t, 2.6); }],
  violin: ['The Violin', 3.1, (Q, t, p) => { const s = osc(t, .9); HH(p, [2 + 6 * s, 10, 13.5 - s], [-9.5, 10, 15.5]); Q.rol = -.08; Q.hPit = .16; sway(Q, osc(t, .45), .07); }],
  maestro: ['The Conductor', 3.2, (Q, t, p) => { const a = t * TAU * .9; HH(p, [8 + 4.5 * Math.sin(a), 10, 19 + 4.5 * Math.cos(2 * a)], [-8 - 4.5 * Math.sin(a), 10, 19 + 4.5 * Math.cos(2 * a)]); Q.hPit = -.1 + .1 * Math.sin(a); Q.tw = .15 * Math.sin(a * .5); }],
  flex: ['Flex', 3, (Q, t, p) => { const s = t < 1.5 ? 0 : 1, w = ease((t - 1.5) / .25); A6(Q, lerp(.1, .1, w), 1.5, lerp(1.7, .1, 0), .1, 1.5, 1.7); HH(p, [lerp(10.5, 6.5, w), lerp(2, 8, w), lerp(25, 9, w)], [lerp(-10.5, -5, w), lerp(2, 8, w), lerp(25, 9, w)]); wide(Q, .24); lean(Q, .16 * w); Q.hPit = -.05; Q.tw = .25 * osc(t, .35); }],
  goggles: ['The Goggles', 2.8, (Q, t, p) => { HH(p, [4.6, 6.6, 17.4], [-4.6, 6.6, 17.4]); Q.tw = .45 * osc(t, .55); lean(Q, .1); sink(Q, .1); }],
  photo: ['The Photographer', 3, (Q, t, p) => { const c = Math.max(win(t, 1, 1.05, .07), win(t, 1.9, 1.95, .07)); HH(p, [6, 10.5 + c, 17], [-6, 10.5 + c, 17]); sink(Q, .22 + .1 * osc(t, .4)); Q.rol = .1 * osc(t, .4); }],
  selfie: ['Team selfie', 3.2, (Q, t, p) => { if (p.gi) { const s = p.gi % 2 ? 1 : -1; HH(p, s > 0 ? null : [9, 7, 20 + p.gi], s > 0 ? [-9, 7, 20 + p.gi] : null); Q.rol = -.1 * s; } else { HH(p, [12, 12, 22], [-9, 7, 16]); Q.rol = .08; } Q.hPit = -.12; Q.rol += .02 * osc(t, 1); }, { mates: 4, tight: 12, end: false }],
  badge: ['Kiss the badge', 3, (Q, t, p) => { const k = win(t, .1, 1.1, .15), b = pos(osc(t, 1.6)), m = win(t, 1.2, 1.65, .15); if (t > 1.8) { const u = ease((t - 1.8) / .3); A6(Q, 2.2 * u, .7, .1, .1, .3, .2); } else { HH(p, [-2.5, 5 + 3 * b * k, 11.5], null, Math.max(k, .01)); if (m > .02) { p.hl = null; p.hnd = null; Q.mth = m; } } Q.pit = -.05; Q.hPit = .15 * k - .1; }],
  kiss: ['Blow a kiss', 3, (Q, t) => { const c = t % 1.5, m = win(c, .02, .4, .15), o = win(c, .5, 1.25, .2); Q.mth = m; const r = ease((c - .45) / .3); Q.aTR = 1.75 * r; Q.aAR = .3 + .8 * r; Q.aKR = .3 * (1 - r) + .05; Q.tw = (t < 1.5 ? -.35 : .35) * o; Q.hPit = -.1; Q.aAL = .35; }],
  mask: ['Behind the mask', 2.9, (Q, t, p) => { const w = win(t, .1, 1.7, .25); Q.fac = w; Q.hPit = .1 * w - .2 * (1 - w); if (t > 1.8) A3(Q, 1.2 * ease((t - 1.8) / .3), 1.1, .5); sink(Q, .12 * w); }],
  surf: ['Riding the wave', 3.4, (Q, t, p) => { const s = osc(t, .7); sink(Q, .5 + .1 * osc(t, 1.4)); wide(Q, .5); Q.rol = .16 * s; Q.tw = .9; HH(p, [18, 2, 12 + 4 * s], [-18, 2, 12 - 4 * s]); Q.hPit = -.1; }, { ty: 1.2 }],
  night: ['Night night', 2.9, (Q, t, p) => { const w = ease(t / .4); HH(p, [7.4, 3.8, 16], [5.8, 6.2, 15]); Q.rol = .16 * w; Q.hPit = .18 * w; Q.bob = .3 * osc(t, .5) * 0; }],
  shiver: ['Ice cold', 2.8, (Q, t, p) => { const j = osc(t, 7) * .35, r = osc(t, 2.2); HH(p, [-5.6, 5, 12 + 1.8 * r], [5.6, 4.4, 11 - 1.8 * r]); Q.shR = Q.shL = 1.1; Q.rol = .02 * j; Q.hPit = .12; Q.abR = Q.abL = .03; Q.bob = .12 * pos(j); }],
  shrug: ['The Shrug', 2.6, (Q, t, p) => { const w = win(t, .1, 2, .25); HH(p, [11.5, 7, 9 + 2 * w], [-11.5, 7, 9 + 2 * w], w); Q.shR = Q.shL = 2 * w; Q.hPit = .05; Q.rol = .06 * w; }],
  calm: ['Calm down', 2.9, (Q, t, p) => { const s = osc(t, 1.1); HH(p, [9, 11, 9.5 + 2.4 * s], [-9, 11, 9.5 + 2.4 * s]); Q.hPit = .02 + .05 * s; sink(Q, .06 + .05 * s); }],
  wag: ['No, no, no', 2.7, (Q, t, p) => { HH(p, [7 + 3 * osc(t, 1.8), 10, 16.5], [-6.4, 1, 3.4]); Q.hPit = -.05; Q.tw = .1 * osc(t, 1.8); }],
  crossed: ['The X', 2.6, (Q, t, p) => { const w = ease(t / .25); HH(p, [-4.5, 8.5, 15.5], [4.5, 9.8, 15.5], w); Q.pit = -.06; Q.hPit = -.1; wide(Q, .26); }],
  name: ['Read the name', 3, (Q, t, p) => { HH(p, [3.6, -5.6, 14.5], [-3.6, -5.6, 14.5]); Q.pit = .06; Q.shR = Q.shL = 1; wide(Q, .22); Q.bob = 0; }, { from: Math.PI, face: Math.PI, r: 40 }],
  finger: ['Pick you out', 2.8, (Q, t) => { const s = osc(t, 1.1) > 0 ? 1 : 0, k = ease(Math.abs(osc(t, 1.1)) * 3); A6(Q, s ? 1.5 * k : .3, .12, .06, s ? .3 : 1.5 * k, .12, .06); stepL(Q, osc(t, 1.1), .3); Q.tw = (s ? -.25 : .25) * k; }],
  tea: ['Cup of tea', 3, (Q, t, p) => { const w = win(t, .5, 1.9, .35); HH(p, [2.4, lerp(9, 7.4, w), lerp(11.5, 17, w)], [-3, 9, 9.5]); Q.hPit = -.22 * w + .05; Q.pit = -.05 * w; }],
  watch: ['Check the time', 2.7, (Q, t, p) => { const s = pos(osc(t, 2.2)) * win(t, .5, 2.1); HH(p, [-1 + .5 * s, 9.6 + 1.6 * s, 12 + 1.2 * s], [1.5, 9.5, 10.2]); Q.hPit = .32; }],
  think: ['Use your head', 2.8, (Q, t, p) => { const s = pos(osc(t, 1.6)); HH(p, [7.4 + 1.6 * s, 3.4, 19.6], null); Q.aAL = .25; Q.rol = -.05; Q.hPit = .03; }],
  swim: ['Front crawl', 3.2, (Q, t) => { const a = t * TAU * .8; lean(Q, .6); sink(Q, .2); A6(Q, 1.6 + 1.5 * Math.cos(a), .25, .5 + .4 * Math.sin(a), 1.6 - 1.5 * Math.cos(a), .25, .5 - .4 * Math.sin(a)); Q.tw = .35 * Math.cos(a); Q.hPit = -.35; stepL(Q, osc(t, 1.6), .2); }, { mates: 3, k: (p, t, dt, E) => { p.x += Math.cos(E.f) * 16 * dt; p.y += Math.sin(E.f) * 16 * dt; } }],
  bow: ['Take a bow', 3.3, (Q, t, p) => { const w = win(t, .2, 1, .35) + win(t, 1.8, 2.6, .35); lean(Q, .95 * w); Q.hPit = .35 * w; HH(p, [-3, 6, 7], null); Q.aTL = -.5 * w; Q.aAL = .3 + 1 * w; Q.thL -= .12 * w; }, { mates: 2 }],
  driving: ['Joyride', 3.8, (Q, t, p) => { const s = osc(t, .6), b = osc(t, 3); Q.pit = -.05; Q.thR = Q.thL = 1.35; Q.knR = Q.knL = 1.5; Q.minZ = 14.5; Q.rol = .14 * s; Q.bob = .5 * b; if (!p.gi) HH(p, [4.5, 10, 13 - 3.4 * s], [-4.5, 10, 13 + 3.4 * s]); else if (p.gi === 1) A6(Q, .3, .9, .4, 1.1, .1, .8); else A3(Q, 2.6 + .3 * osc(t, 1.5, p.gi), .45, .4); }, { mates: 3, car: true, ty: .7, R: 128, end: false }],
  rowing: ['Row the boat', 4, (Q, t, p) => { const s = osc(t, .72), k = ease(t / .4); seat(Q, (.12 + .45 * s) * k, .75 - .35 * s); HH(p, [3, 8 + 4.6 * s, 8.5], [-3, 8 + 4.6 * s, 8.5]); Q.hPit = -.1; }, { mates: 4, file: 26, R: 155, end: false }],
  bowling: ['Strike!', 3.9, (Q, t, p, E) => { if (p.gi) { sink(Q, .05); A3(Q, .05, .05, .05); Q.abR = Q.abL = .02; return; } const b = ease(t / .4) * (1 - ease((t - .55) / .2)), f = ease((t - .55) / .25) * (1 - ease((t - 1.5) / .3)), y = ease((t - 1.6) / .25); lean(Q, .35 * f); Q.thL += .75 * f; Q.knL += .95 * f; Q.thR -= .35 * f; Q.knR += .5 * f; A6(Q, -1.1 * b + 1.7 * f + 2.6 * y, .1, .1 + .3 * y, .5 * f + 2.6 * y, .5, .2); }, { mates: 6, pins: true, file: 1, R: 185, end: false }],
  fishing: ['Gone fishing', 4.2, (Q, t, p, E) => { if (p.gi === 1) { const q = osc(t, 2.6), k = ease(t / .3); Q.pit = lerp(.2, 1.5, k) + .12 * q; Q.thR = Q.thL = .25 * q - .1; Q.knR = Q.knL = .4 + .35 * q; A3(Q, .1, .12, .1); Q.hPit = -.4 - .2 * q; Q.bob = 1.6 * pos(q); return; } if (p.gi) { A3(Q, .2, .3, 1.2); Q.hPit = .1; return; } const j = pos(osc(t, 1.1)) * win(t, .6, 3.4), a = t * TAU * 2.2; lean(Q, -.05 - .22 * j); wide(Q, .22); sink(Q, .16); HH(p, [2.5 + 1.6 * Math.cos(a), 7, 8 + 1.6 * Math.sin(a)], [-1.5, 11, 12.5 + 5 * j]); }, { mates: 1, pins: true, file: 1, R: 155, end: false, k: (p, t, dt, E) => { if (p.gi === 1) { const H = E.H, d = hyp(p.x - H.x, p.y - H.y), v = d > 42 ? 16 + 46 * pos(osc(t, 1.1)) : 0; p.x += (H.x - p.x) / d * v * dt; p.y += (H.y - p.y) / d * v * dt; } } }],
  shine: ['Shoe shine', 3.4, (Q, t, p, E) => { if (p.gi) { Object.assign(Q, { pit: .18, thR: 1.55, knR: 1.6, thL: .05, knL: 1.7, abR: .2, hPit: .3, toe: .5 }); const L = E.H.rig && E.H.rig.legs[0], s = 2.2 * osc(t, 2.6); if (L) p.hnd = [[L.toe[0], L.toe[1], L.toe[2] + 2 + s * .3, 1], [L.ank[0], L.ank[1], L.ank[2] + 2.4 - s * .3, 1]]; return; } Q.thR = 1.12; Q.knR = 1.2; HH(p, null, [-6.4, 1, 3.4]); Q.aTR = .5; Q.aAR = .9; Q.aKR = 1.2; Q.pit = -.06; }, { mates: 1, shine: 21, ty: .75, r: 48 }],
  lap: ['On the grass', 3.1, (Q, t, p) => { const k = ease(t / .45), d = win(t, .5, 1.9, .4); Q.toe = k; Q.thR = Q.thL = (.05 + 1.15 * d + 1.1 * d) * k; Q.knR = Q.knL = (1.62 + 1 * d) * k; Q.pit = 1.15 * d; Q.hPit = .4 * d - .3 * (1 - d); A3(Q, lerp(.4, 2.1, d) + (t > 2.1 ? 2 * ease((t - 2.1) / .4) : 0), .3, .4 * d); }],
  // on the run
  plane: ['The Aeroplane', 2.9, (Q, t, p) => { HH(p, [21, -1, 14], [-21, -1, 14]); Q.hPit = -.25; Q.rol = p.bk || 0; }, { up: 200, at: 'front', w: 1.35 }],
  mill: ['Windmill arm', 2.6, (Q, t) => { A6(Q, t * TAU * 1.7, .12, .1, .5, .3, 1.2); Q.hPit = -.2; }, { up: 190, at: 'front', w: .4 }],
  leap: ['Punch the air', 2.8, (Q, t) => { const u = pos(osc(t, 1.15)); A6(Q, .6 + 2.3 * u, .15, 1.2 - 1.1 * u, .4, .3, 1.4); Q.hPit = -.25; Q.thR += .7 * u; Q.knR += 1.2 * u; Q.knL += .3 * u; }, { k: (p, t) => { if (osc(t, 1.15) > .1 && osc(t - DT, 1.15) <= .1) jump(p, 150); } }],
  pumps: ['Come on!', 2.7, (Q, t, p) => { const s = pos(osc(t, 1.25)); sink(Q, .12 + .35 * s); lean(Q, .1 + .15 * s); HH(p, [8, 6 + s, 15 - 9 * s], [-8, 6 + s, 15 - 9 * s]); Q.hPit = -.2; }],
  statue: ['Stand tall', 2.8, (Q, t, p) => { const k = ease(t / .5); HH(p, [18, -2, 9], [-18, -2, 9]); Q.pit = -.14 * k; Q.hPit = -.36 * k; wide(Q, .24); }],
  // acrobats
  back: ['Backflip', 2.9, (Q, t) => { flip(Q, t, .35, .66, -1); if (t > 1.05) flip(Q, t, 1.4, .66, -1); if (t > 2.1) A3(Q, 2.7 * ease((t - 2.1) / .25), .45, .1); }, { ty: .9, r: 58, k: flips([.35, 1.4], .66) }],
  front: ['Front flip', 2.4, (Q, t) => { flip(Q, t, .3, .66, 1); if (t > 1) A3(Q, 1.6 * ease((t - 1) / .25), 1.2, .1); }, { ty: .9, r: 58, k: (p, t, dt) => { flips([.3], .66)(p, t); if (t > .3 && t < .96) { p.x += Math.cos(p.face) * 95 * dt; p.y += Math.sin(p.face) * 95 * dt; } } }],
  wheel: ['Cartwheels', 3, (Q, t) => { const u = clamp((t - .2) / 1.5, 0, 1), a = u * 2; if (u > 0 && u < 1) { Q.rol = TAU * a; Q.minZ = 23; wide(Q, .62); A3(Q, 2.95, .45, .05); } else if (t > 1.7) A3(Q, 2.7 * ease((t - 1.75) / .25), .45, .1); }, { r: 70, R: 140, k: (p, t, dt, E) => { if (t > .2 && t < 1.7) { const a = p.face + Math.PI / 2; p.x += Math.cos(a) * 62 * dt; p.y += Math.sin(a) * 62 * dt; } } }],
};
// the ones from the shootouts that work here too
const CEL_ENDS = ['lift', 'fans', 'slide', 'knees'];
// nobody sees the same one twice till they've all been round
let celBag = [];
const celNext = () => { if (!celBag.length) celBag = shuffle(Object.keys(CELS).concat(CEL_ENDS)); return celBag.pop(); };

// ---- the scene round it ----
const gFin = (p, k, f, up) => { const o = p.fin; if (o && o.k === k) return; p.fin = { k, K: FIN.stand, up: !!up, f, t: 0, from: o && o.last || null, fl: !!(o && o.K && !o.up) }; };
function gInit(E) {
  const D = E.C, H = E.H, m = S.teams[E.win].dir, gx = m > 0 ? PW : 0, X = a => gx - m * a, at = D.at || ['touch', 'end', 'front'][Math.floor(Math.random() * 3)]; let sy = E.sy;
  if (at === 'touch') { sy = -1; E.p = [X(rnd(280, 420)), 66]; E.f = Math.PI / 2; E.a = m > 0 ? 0 : Math.PI; }
  else if (at === 'end') { E.p = [X(52), CY + sy * 400]; E.f = m > 0 ? Math.PI : 0; E.a = sy * Math.PI / 2; }
  else if (at === 'flag') { E.p = [X(20), sy > 0 ? PH - 20 : 20]; E.f = Math.atan2(-sy, -m); E.a = m > 0 ? 0 : Math.PI; }
  else { E.p = [X(330), CY + sy * 440]; E.a = E.f = Math.atan2(sy * .75, m * .66); }
  const [px, py] = E.p, ca = Math.cos(E.a), sa = Math.sin(E.a); E.T0 = D.up ? .75 : 1.25; E.d = D[1]; E.at = at; E.dur = E.T0 + E.d + (D.end === false ? .3 : 1.7);
  const go = (p, b, l) => { ePut(p, px - ca * b - sa * l, py - sa * b + ca * l, E.a); p.vx = ca * 200; p.vy = sa * 200; };
  go(H, 215 * E.T0, 0); H.gi = 0; E.open = [E.f, 1.5]; E.s = Math.sin(E.a - E.f) >= 0 ? 1 : -1; if (at === 'front') E.s = -sy * m || 1;
  // side: the way along the line they make, across the picture
  E.sd = E.f + Math.PI / 2 * E.s; const M = E.Wo.filter(p => !p.gk), n = Math.min(D.mates || 0, M.length); E.G = [H].concat(M.slice(0, n)); E.O = M.slice(n);
  E.G.forEach((p, i) => { p.gi = i; if (i) go(p, 215 * E.T0 + 16 * i, (i % 2 ? 1 : -1) * (10 + 5 * i)); });
  E.O.forEach((p, i) => { go(p, 215 * E.T0 + 215 * Math.min(1.4, E.d * .5) + (i >> 1) * 24, (i % 2 ? 1 : -1) * (15 + (i >> 1) * 15)); });
  if (E.wk) ePut(E.wk, X(1500), CY, 0); E.Lo.forEach((p, i) => { ePut(p, X(1420 + (i % 4) * 60), CY + (i - 5) * 70, m > 0 ? 0 : Math.PI); p.sad = true; }); placeRef(X(1250), CY + 60, 0);
}
// where the i-th of them stands
function gSpot(E, i) {
  const D = E.C, [x, y] = E.p, c = Math.cos(E.sd), s = Math.sin(E.sd), F = [Math.cos(E.f), Math.sin(E.f)], at = (a, b) => [x + c * a + F[0] * b, y + s * a + F[1] * b]; if (!i) return at(0, 0);
  if (D.pins) { if (E.G.length === 2) return at(112, 4); const r = i < 2 ? 0 : i < 4 ? 1 : 2, k = i - (r * (r + 1) / 2 + 1); return at(92 + r * 15, (k - r / 2) * 18 - 4); }
  if (D.file) return at(-i * D.file, 0); if (D.shine) { const a = E.f + D.ty * E.s; return [x + Math.cos(a) * D.shine, y + Math.sin(a) * D.shine]; }
  if (D.car) { const a = E.f + D.ty * E.s, u = -(i >> 1) * 19, v = (i % 2) * 17; return [x + Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v]; }
  const w = D.tight || 25, a = (i % 2 ? 1 : -1) * ((i + 1) >> 1); return at(a * w, D.tight ? -7 * ((i + 1) >> 1) : -5 * Math.abs(a));
}
function gTick(E, dt) {
  const D = E.C, H = E.H, t = E.t - E.T0; E.fing = null;
  // hands that were put somewhere let go gently
  for (const p of E.G.concat(E.O)) { const h = p.hl; p.hnd = null; if (h) { if (h.F !== p.fin) { h.w -= dt / .2; if (h.w <= 0) p.hl = null; else p.hnd = hPlace(p, h); } } }
  E.G.forEach((p, i) => {
    const [x, y] = gSpot(E, i); eEye(p); p.gT = p.gT || 0;
    if (D.up) {
      const v = D.up; if (!E.hd) E.hd = E.a; E.hd = E.a + D.w * .55 * Math.sin(E.t * 1.9); p.bk = .3 * D.w / 1.35 * Math.cos(E.t * 1.9); p.dvx = Math.cos(E.hd) * v; p.dvy = Math.sin(E.hd) * v; if (E.t > E.T0 + E.d) p.dvx = p.dvy = 0; gFin(p, 'm', (Q, u, q) => D[2](Q, u, q, E), true);
      return;
    }
    const side = D.file ? E.sd : null, ty = D.ty ? E.f + D.ty * E.s : E.f; let f = side != null ? side : ty; if (D.shine && i) f = ty + Math.PI; if (D.pins && i) f = E.sd + Math.PI; if (D.pins && i === 1 && E.G.length === 2) f = E.sd + Math.PI;
    const f0 = f + (D.from || 0), f1 = f + (D.face || 0);
    if (t < 0) { const d = eGo(p, x, y, 232 + 6 * i, 3); if (d < 40) p.faceTo = f0; finSet(p, i % 3 === 1 ? 'pump' : i % 3 === 2 ? 'hop' : 'wings', true); }
    else {
      if (!p.pin) { p.pin = true; p.vx = p.vy = 0; p.lx = x - p.x; p.ly = y - p.y; } const e = Math.exp(-9 * dt); p.x += p.lx * (1 - e); p.y += p.ly * (1 - e); p.lx *= e; p.ly *= e;
      const dn = D.pins && i && E.G.length > 2 && t > .95 + (Math.hypot(...gSpot(E, i).map((v, k) => v - E.p[k])) - 90) / 130; if (dn) finSet(p, i % 2 ? 'flat' : 'backIn');
      else if (t < E.d) { gFin(p, 'm', (Q, u, q) => D[2](Q, u + (q.gi && !D.file ? -.03 * q.gi : 0), q, E)); if (!D.k || t < .12) p.face += angDiff(p.face, t < .12 && !D.k ? f0 : f1) * Math.min(1, 12 * dt); if (D.k) D.k(p, t, dt, E); }
      if (D.end !== false && t >= E.d) { if (!i) { finSet(p, 'hop', true); p.bare = false; } }
    }
  });
  const c = D.up ? H : { x: E.p[0], y: E.p[1] }, close = t > E.d && D.end !== false, far = Math.max(D.r || 38, E.G.length > 1 ? 30 + 13 * E.G.length : 0);
  if (close && !E.cl) { E.cl = true; E.slots = null; E.open = [E.f, .85]; } if (close) { eRing(E, H, E.O.concat(E.G.slice(1).filter(p => { p.pin = false; return true; })), 220, 19); if (!D.up) eHop(E, H, 80); H.pin = !D.up; }
  else if (E.O.length) { if (D.up) E.O.forEach((p, i) => { eGo(p, H.x - Math.cos(E.hd || E.a) * (62 + (i >> 1) * 26) - Math.sin(E.a) * (i % 2 ? 1 : -1) * 22, H.y - Math.sin(E.hd || E.a) * (62 + (i >> 1) * 26) + Math.cos(E.a) * (i % 2 ? 1 : -1) * 22, 225, 24); p.eye = H; finSet(p, i % 2 ? 'hop' : 'pump', true); }); else if (D.file) { const o = D.pins ? 46 : -D.file * (E.G.length - 1) / 2; E.O.forEach((p, i) => { const a = o + (i - (E.O.length - 1) / 2) * 25, x = E.p[0] + Math.cos(E.sd) * a - Math.cos(E.f) * 52, y = E.p[1] + Math.sin(E.sd) * a - Math.sin(E.f) * 52, d = eGo(p, x, y, 220, 5); p.eye = H; finSet(p, i % 3 ? 'hop' : 'pump', true); if (d < 30) { p.faceTo = E.f; eHop(E, p, 90); } }); } else eRing(E, { x: c.x - Math.cos(E.f) * 6, y: c.y - Math.sin(E.f) * 6 }, E.O, 215, far); }
  for (const p of E.Lo) { p.dvx = p.dvy = 0; } if (E.wk) finSet(E.wk, 'hop', true);
  // under the shirt it goes
  if (D.bump) E.bump = t > -.1;
}
function gCam(E, t) {
  const D = E.C, H = E.H, run = t < E.T0, sm = E.at === 'front' || D.up, x0 = sm ? H.x : lerp(H.x, E.p[0], ease((t - E.T0 + .5) / .7)), y0 = sm ? H.y : lerp(H.y, E.p[1], ease((t - E.T0 + .5) / .7));
  const k = ease(t / E.T0), end = ease((t - E.T0 - E.d) / 1.2), R = lerp(150, (D.R || 118) + (D.mates > 2 && !D.file && !D.tight ? 34 : D.mates ? 14 : 0), k) + 34 * end - (D.end === false ? 0 : 6 * clamp((t - E.T0) / E.d, 0, 1)), a = E.f + (.24 - .12 * clamp((t - E.T0) / E.d, 0, 1)) * -E.s;
  const o = D.pins ? 46 * k : D.file ? -D.file * (E.G.length - 1) / 2 * k : 0, cx = x0 + Math.cos(E.sd) * o, cy = y0 + Math.sin(E.sd) * o, low = 24;
  return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, low + 6 * k + 12 * end, cx, cy, D[0] === 'Zen' || D[0] === 'Row the boat' || D[0] === 'The Worm' ? 22 : 29, 40];
}
const G_SCENE = { init: gInit, tick: gTick, cam: gCam };

// ---- one after the other ----
// How fresh everyone is for the kick-off: worked out as if they'd run about for the usual 3.6 s after a goal, however long the scenes are
function gsTired(C) {
  const L = Math.max(0, 3.6 - C.t), H = C.scorer;
  C.sta = new Map(S.players.map(p => { const k = !p.sprinting ? 0 : p === H || !H ? L : clamp((hyp(p.x - H.x, p.y - H.y) - 34) / 120, 0, L), s = p.stamina; return [p, Math.min(1, Math.max(Math.min(s, .15), s - .2 * (p.tire ?? 1) * (isCtl(p) ? p.spK ?? 1 : 1) * k) + .09 * (L - k))]; }));
}
function gsNext(C, cut = false) { if (S.fs) return; if (C.st === 'live' && !C.fd) { C.fd = true; gsTired(C); if (fsGoal(C)) return; } const go = f => { C.nx = f; C.w = cut ? 0 : .24; if (!cut) wipe(); }; if (C.st === 'live') go(C.scorer && goalMode === 'full' ? gsCel : gsRep); else if (C.st === 'cel') go(gsRep); else go(gsEnd); }
function gsSkip() { const C = S.phase === 'goal' && S.celebrate; if (!C || !C.st || C.nx || (C.st === 'live' ? C.t < .9 : C.t < .3)) return false; gsNext(C); return true; }
const gsSkipOn = () => { const C = S.phase === 'goal' && S.celebrate; return !!C && !!C.st && (C.st !== 'live' || C.t >= .9); };
function gsCel(C, k = C.pick || celNext()) {
  const w = C.T.idx, W = C.T, L = S.teams[1 - w], H = C.scorer, b = S.ball; C.st = 'cel'; C.t = 0; C.k = k; $('hint').classList.add('off'); cam.pw = 0; cam.shake = 0; b.owner = null; b.vx = b.vy = b.vz = 0;
  const wk = W.players[0].gk && W.players[0] !== H ? W.players[0] : null, sy = H.y < CY ? -1 : 1;
  for (const p of S.players) { p.armsUp = p.sad = false; p.celeb = null; p.zz = p.hl = p.ev = null; p.gi = p.gT = 0; ePut(p, p.x, p.y, p.face); }
  const E = C.E = { k, win: w, won: w === S.human, t: 0, over: false, at: [H.x, H.y], H, wh: H, out: null, wk, lk: L.players[0], fans: null, ref: null, sy };
  E.Wo = W.players.filter(p => p !== H && p !== wk); E.Lo = L.players.slice(); E.C = CELS[k] ? Object.assign({ 0: CELS[k][0], 1: CELS[k][1], 2: CELS[k][2] }, CELS[k][3]) : null; E.D = E.C ? G_SCENE : ENDS[k]; E.dur = E.D.dur; E.open = E.D.open;
  if (!E.C) { if (wk) ePut(wk, CX - 420, CY - 300, 0); E.Lo.forEach((p, i) => { ePut(p, CX - 60 + (i % 3) * 40, CY + (i - 5) * 60, 0); p.sad = true; }); placeRef(PW - 620, CY + 440, 0); }
  E.D.init(E); if (!E.C) E.dur = Math.min(E.D.dur, 7);
  crowdEvent('goal', w, 0, 16); if (!crowdPlay('roar', E.won ? 1.1 : .55, .05, E.won ? 8000 : 1800)) sfx('goal'); confetti(W, H.x, H.y); C.nr = 2.4;
}
function gsRep(C) {
  C.st = 'rep'; C.t = 0; $('hint').classList.add('off'); C.E = null; cam.pw = 0; for (const p of S.players) { p.bare = false; } S.ball.z = 0;
  if (!goalReplay(C)) gsEnd(C);
}
function gsEnd(C) {
  S.rp = null; C.st = null; $('hint').classList.remove('off'); for (const G of NETS) netReset(G);
  const half = S.clock >= S.matchLen / 2 * S.half; for (const p of S.players) { p.hl = p.ev = null; }
  for (const p of S.players) if (C.sta && C.sta.has(p)) p.stamina = C.sta.get(p);
  setupKickoff(1 - C.T.idx, half); cam.snap = true; if (half) endHalf();
}
function gsTick(C, dt) {
  C.t += dt;
  if (C.nx) { C.w -= dt; if (C.w <= 0) { const f = C.nx; C.nx = null; f(C); return true; } }
  if (C.st === 'live') { if (!C.nx && C.t > (C.scorer ? 1.35 : 1.8)) gsNext(C); return false; }
  if (C.st === 'cel') {
    const E = C.E; E.t += dt; for (const p of S.players) { timers(p, dt); p.dvx = p.dvy = 0; p.sprinting = false; if (p.fin) p.fin.t += dt; }
    E.D.tick(E, dt); eMove(dt); ballTick(dt); bodies(dt); if (C.t > C.nr) { C.nr = C.t + 2.5; crowdPlay('roar', E.won ? .7 : .3, 0, E.won ? 7000 : 900); }
    if (E.t > E.dur && !C.nx) gsNext(C);
  }
  return true;
}
function goalCam() {
  const c = GL.cam, C = S.celebrate, v = C.st === 'cel' ? C.E.D.cam(C.E, C.E.t) : S.rp && S.rp.cv; if (!v) return false;
  c.fov = v[6]; c.near = 6; c.updateProjectionMatrix(); c.position.set(v[0], v[2], v[1]); c.lookAt(v[3], v[5], v[4]); c.updateMatrixWorld(); _a.set(v[3], 0, v[4]); placeSun(); return true;
}
// ---- the goal again ----
// Two looks at it out of the recording: the build-up and the shot from behind him, then slower from another side. The net's swung again by the
// recorded ball, at whatever speed the picture's running
function goalReplay(C) {
  if (!REC.n || REC.who !== S.players && !C.men) return false; const first = REC.T[Math.max(0, REC.n - REC.N) % REC.N], last = REC.T[(REC.n - 1) % REC.N], at = C.at; if (first > at - .3 || last < at + .2) return false;
  const kick = clamp(C.kick, Math.max(first, at - 3), at - .12), m = C.T.dir, gx = m > 0 ? PW : 0, f = recBall(at), k = recBall(kick), s = Math.sign(k[1] - CY) || 1;
  // from behind the goal, or low by the post
  const v = Math.random() < .55 ? 'net' : 'post';
  S.rp = { G: true, on: true, C, at: recAt(first), iq: 0, ip: 0, i: 0, m, gx, kick, hit: at, end: last, s, x: 0, y: 0, D: 200, yaw: 0, shots: [{ v: 'back', a: Math.max(first, kick - 1.5), b: Math.min(last, at + .6) }, { v, a: Math.max(first, kick - .15, at - 1.1), b: Math.min(last, at + .95) }] };
  goalShot(S.rp); return true;
}
const recBall = t => { const [f, g, u] = recAt(t), B = REC.B; return [0, 1, 2].map(i => lerp(B[f * 3 + i], B[g * 3 + i], u)); };
function goalShot(rp) { const s = rp.shots[rp.i]; rp.u = s.a; rp.v = s.v; rp.lx = null; rp.th = false; for (const G of NETS) netReset(G); rp.o = { inNet: false }; GL.lastBall = null; goalPose(rp, 1); }
function goalRep(rp, dt) {
  const C = S.celebrate; if (S.phase !== 'goal' || !C || C.st !== 'rep') { S.rp = null; return; }
  const s = rp.shots[rp.i], u0 = rp.u, near = win(rp.u, rp.kick - .12, rp.kick + .16, .1), late = ease((rp.u - rp.hit + .35) / .2), sp = rp.v === 'back' ? lerp(.95, .5, Math.max(near, late)) : lerp(.5, .33, late);
  rp.u = Math.min(s.b, rp.u + dt * sp); const du = rp.u - u0; goalPose(rp, Math.min(1, 6 * dt));
  if (!rp.th && rp.u >= rp.kick) { rp.th = true; if (rp.u - rp.kick < .1) sfx('shot', .7); }
  if (du > 1e-5) { const a = recBall(u0), b = recBall(rp.u), o = rp.o; Object.assign(o, { x: b[0], y: b[1], z: b[2], vx: (b[0] - a[0]) / du, vy: (b[1] - a[1]) / du, vz: (b[2] - a[2]) / du }); if (rp.u >= rp.hit) o.inNet = true; netBall(o, du, true); netTick(du); }
  if (rp.u >= s.b - .02 && !C.nx) { if (rp.i < rp.shots.length - 1) { if (!rp.nx) { rp.nx = .24; wipe(); } else if ((rp.nx -= dt) <= .02) { rp.nx = 0; rp.i++; goalShot(rp); } } else gsNext(C); }
}
function goalPose(rp, k) {
  rp.at = recAt(rp.u); const b = recBall(rp.u), m = rp.m, gx = rp.gx; if (rp.lx == null) { rp.lx = b[0]; rp.ly = b[1]; rp.lz = b[2]; } rp.lx += (b[0] - rp.lx) * k; rp.ly += (b[1] - rp.ly) * k; rp.lz += (b[2] - rp.lz) * k;
  if (rp.v === 'back') { const x = m > 0 ? Math.min(rp.lx - 185, gx - 250) : Math.max(rp.lx + 185, gx + 250), y = rp.ly + (rp.ly - CY) * .22 + rp.s * 60; rp.cv = [x, y, 74, lerp(rp.lx, gx, .22), lerp(rp.ly, CY, .22), 16 + rp.lz * .4, 38]; }
  else if (rp.v === 'net') rp.cv = [gx + m * 104, CY + rp.s * 70, 92, rp.lx, rp.ly, 14 + rp.lz * .5, 46];
  else rp.cv = [gx - m * 92, CY - rp.s * 185, 26, lerp(rp.lx, gx, .3), lerp(rp.ly, CY, .3), 22 + rp.lz * .4, 44];
}
// the shirt he's swinging round his head: a bit of cloth, trailing behind his hand
function syncShirt() {
  const P = S.pens, E = P && P.end && (S.phase === 'pens' || S.phase === 'full') ? P.end : null, Q = E && E.sh, p = Q && Q.p; let m = GL.shirt;
  if (!p || !p.rig) { if (m) m.visible = false; return; }
  if (!m) { m = GL.shirt = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 5, 7), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); m.frustumCulled = false; m.castShadow = true; m.userData.dyn = true; GL.scene.add(m); }
  m.visible = true; m.material.color.set(p.team.kit.shirt);
  const h = scaledRig(p, p.rig).arms[0].hand, A = m.geometry.attributes.position, sw = !E.bk, a = Q.a;
  for (let j = 0; j <= 7; j++) for (let i = 0; i <= 5; i++) {
    const u = j / 7, w = (i / 5 - .5) * (3 + 11 * ease(u * 1.6)), n = j * 6 + i, r = u * 17;
    if (sw) { const b = a - u * 1.15, z = 1.5 + Math.sin(a * 2 - u * 4) * 1.6 * u; A.setXYZ(n, h[0] + Math.cos(b) * r, h[2] + z + w * .75, h[1] + Math.sin(b) * r + w * .3); }
    else A.setXYZ(n, h[0] + w * .8, h[2] - r, h[1] + Math.sin(i * 1.7) * 1.4 * u);
  }
  A.needsUpdate = true; m.geometry.computeVertexNormals();
}
// a big kick: the view closes in on him until he hits it. And a kick back as the ball smacks into your gloves
const fpClose = P => !P.crit ? 0 : P.stage === 'wait' ? .5 * ease(P.t / P.go) : P.stage === 'go' ? .5 + .5 * ease(P.t / 1.1) : P.kickAt ? 1 - ease((S.now - P.kickAt) / .12) : 0;
const fpPunch = P => !P.fp.hit || STILL.matches ? 0 : Math.pow(clamp(1 - P.fp.k / .3, 0, 1), 2);
// your eyes: just inside the goal, the gloves out on the line. Your head goes with the gloves: across the goal a bit, and round towards the side
// they're on, so the post comes into view as you get to it (and the bar when you reach up). fpProj: where on the screen gloves at (off, z) end up;
// fpAim: the other way round, so that they're under the mouse. off: to the right of the picture, from the middle of the goal
const EYE = 44, FPM = (FPZ[0] + FPZ[1]) / 2;
function fpEye(off, z) {
  const asp = W / H, th = Math.max(.58 * asp, .74), D = EYE + FPX;
  return { th, tv: th / asp, x: off * .45, h: 44 + (z - FPM) * .25, yaw: Math.max(0, Math.atan(FPY * .55 / D) - Math.atan(.64 * th)) * off / FPY, pit: (-4 + 8 * (z - FPM) / 30) * Math.PI / 180 };
}
function fpProj(off, z) {
  const E = fpEye(off, z), D = EYE + FPX, a = off - E.x, b = z - E.h, cy = Math.cos(E.yaw), sy = Math.sin(E.yaw), cp = Math.cos(E.pit), sp = Math.sin(E.pit), g = D * cy + a * sy, f = g * cp + b * sp;
  return [(a * cy - D * sy) / f / E.th, (b * cp - g * sp) / f / E.tv];
}
function fpAim(nx, ny) {
  let off = 0, z = FPM; const find = (lo, hi, up) => { for (let i = 0; i < 13; i++) { const m = (lo + hi) / 2; if (up(m)) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (let k = 0; k < 2; k++) { off = find(-FPY, FPY, m => fpProj(m, z)[0] < nx); z = find(FPZ[0], FPZ[1], m => fpProj(off, m)[1] < ny); }
  return [off, z];
}
// it's gone in: out you come, looking back over your shoulder at it
const fpTurn = P => P.inAt == null ? 0 : ease((S.now - P.inAt - .06) / .55);
function keepCam(P) {
  const g = P.fp, c = GL.cam, off = (g.y - CY) * -P.s, E = fpEye(off, g.z), t = fpTurn(P), b = S.ball, sh = cam.shake ? rnd(-1, 1) * cam.shake * .3 : 0;
  let o = -EYE, r = E.x, h = E.h, yaw = E.yaw, pit = E.pit;
  if (t > 0) {
    const bo = clamp((b.x - P.gx) * -P.s, -GD, 0), br = (b.y - CY) * -P.s, o1 = 104, r1 = br * .35, y1 = Math.atan2(br - r1, bo - o1);
    o = lerp(o, o1, t); r = lerp(r, r1, t); h = lerp(h, 46, t); yaw = lerp(yaw, y1, t); pit = lerp(pit, Math.atan2(b.z * .5 + 14 - 46, o1 - bo), t);
  }
  P.fov = 2 * Math.atan(E.tv * (1 - .07 * fpPunch(P))) * 180 / Math.PI; c.fov = P.fov * (1 - .24 * fpClose(P)); c.near = 6;   // (the gloves keep their own size: it's only him that gets closer)
  c.updateProjectionMatrix();
  c.position.set(P.gx - o * P.s, h + sh, CY - r * P.s + sh); const cp = Math.cos(pit);
  c.lookAt(c.position.x - Math.cos(yaw) * cp * P.s * 400, c.position.y + Math.sin(pit) * 400, c.position.z - Math.sin(yaw) * cp * P.s * 400);
  c.rotateZ((-off * Math.abs(off) / (FPY * FPY) * .05 + g.vy * P.s * .0001) * (1 - t)); c.updateMatrixWorld();
}
// where the shot's going to meet the gloves (shown on Easy)
function fpLand(P) {
  const b = S.ball, X = pX(P, PW - FPX), o = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, spin: b.spin, gf: 1, qd: 0 }; let px = o.x, py = o.y, pz = o.z, t = 0;
  while ((X - o.x) * P.s > 0 && t < 3) { px = o.x; py = o.y; pz = o.z; ballStep(o, DT); t += DT; }
  const u = (X - px) / (o.x - px || 1); return { y: lerp(py, o.y, u), z: lerp(pz, o.z, u) + BR, t };
}
function drawLand() {
  const P = penP(), q = P && P.fp && P.land; if (!q || !fpOn() || P.fpDone || P.inAt != null) return;
  const k = clamp((S.now - P.kickAt) / q.t, 0, 1); if (k >= 1 || S.now < P.kickAt) return;
  const X = pX(P, PW - FPX), [x, y] = scr(X, q.y, q.z), r = Math.abs(scr(X, q.y + BR, q.z)[0] - x) * lerp(3, 1.15, k);
  ctx.save(); ctx.globalAlpha = .75 * Math.min(1, k * 6); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.lineWidth = 7; ctx.strokeStyle = PAL.inkDark; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = PAL.ochreGold; ctx.stroke(); ctx.restore();
}
// a ball you've held: from where it met the gloves, a little give as it hits them, then pulled in towards your chest
const fpHas = P => P.fp.got && S.ball.owner === P.keeper;
function fpHold(P) {
  const g = P.fp, c = g.c, t = 1 - ease(g.k / .16), q = ease((g.k - .14) / .42), kn = g.k < .05 ? g.k / .05 : Math.pow(clamp(1 - (g.k - .05) / .3, 0, 1), 2), y = g.y + c.y * t, z = g.z + c.z * t;
  return [pX(P, PW - FPX - 1 + 15 * q + 4 * kn), Math.max(BR + 1.5, lerp(z, z * .72 + 8, q) + Math.sin(S.now * 2.2) * .3 * q), lerp(y, CY + (y - CY) * .85, q)];
}
// how a hand of this size (k) holds the ball: where the ball sits in front of the palm (c), and how far each joint curls for the finger to lie on it.
// Worked out joint by joint: curl until the end of that bone is resting on the ball. The same for both hands
const GRIP = { sit: [-.3, 1.2, 1.75], spread: .05, thumb: -.06, fr: [1.45, 1.32, 1.16], tr: [1.64, 1.3] };
function gripFor(k) {
  const R = GL.gl; if (R.grip && R.grip.k === k) return R.grip;
  const r = BR / k, at = R.D.bones.map(b => b[1]), c = [GRIP.sit[0], GRIP.sit[1], -(r + GRIP.sit[2])];
  const curl = (j, ang, len, rad) => {
    const b = at[j], dx = -Math.sin(ang), dy = Math.cos(ang), ex = c[0] - b[0], ey = c[1] - b[1], s = ex * dx + ey * dy, l = ex * dy - ey * dx; let p = 0, z = b[2], a = 0;
    return len.map((n, i) => {
      const m = Math.sqrt(Math.max(1, (r + rad[i]) * (r + rad[i]) - l * l)); let h = i ? a : -.2; while (h < a + (i ? .7 : .9) && Math.hypot(p + n * Math.cos(h) - s, z - n * Math.sin(h) - c[2]) > m) h += .01;
      const o = h - a; p += n * Math.cos(h); z -= n * Math.sin(h); a = h; return o;
    });
  };
  const gap = (i, j) => Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]);
  return R.grip = { k, c, f: [0, 1, 2, 3].map(i => { const j = 1 + i * 3, n = gap(j + 1, j + 2); return curl(j, R.D.splay[i] - (i - 1.5) * GRIP.spread, [gap(j, j + 1), n, n * .5], GRIP.fr); }), t: curl(13, R.D.thumb + GRIP.thumb, [gap(13, 14), 1.9], GRIP.tr) };
}
// how the hands go on it. n: from the ball out to the back of the hand   f: which way the fingers point   (for the right hand; right, up, towards you)
// w: as it's caught, thumbs together behind it   low: scooped up from underneath   hug: held, a hand on each side and the fingers round the far side
const GRIPS = { w: { n: [.95, -.2, .3], f: [.05, 1, .05] }, low: { n: [.84, -.42, .3], f: [-.78, .25, -.8] }, hug: { n: [.92, -.22, .32], f: [-.3, .72, -.62] } };
const _qw = new THREE.Quaternion(), _qh = new THREE.Quaternion();
function holdQuat(q, n, f, s, k) {   // (big gloves go further round the sides, so the thumbs don't run into each other)
  const z = _u1.set(n[0] * s, n[1], n[2] - Math.max(0, k - .95) * 1.1).normalize(), y = _u2.set(f[0] * s, f[1], f[2]); y.addScaledVector(z, -y.dot(z)).normalize(); return q.setFromRotationMatrix(_m4.makeBasis(_u3.crossVectors(y, z), y, z));
}
// your gloves and arms (gloves.js, modelled in Blender), in a little scene of their own drawn over the picture. One base model: a right hand, mirrored for
// the left, on bones (three to a finger, two in the thumb, the forearm and the upper arm). Every part has its own colour: see gloveLook
function gloveLook(p) {
  const k = p.team.kit.gk, dark = colorDist(k, PAL.inkDark) < 90, pale = colorDist(k, PAL.paperCream) < 90, trim = dark ? PAL.paperCream : PAL.inkDark;
  return { glove: PAL.paperCream, panel: pale ? PAL.slateMist : k, strip: dark ? PAL.slateMist : PAL.inkDark, strap: dark ? PAL.slateMist : PAL.inkDark, edge: pale ? PAL.slateMist : k, skin: p.skin, sleeve: k, stripe: trim, hem: trim };
}
function buildGloves() {
  const sc = GL.hs = new THREE.Scene(), sun = new THREE.DirectionalLight(PAL.paperCream, 1.7); sc.add(new THREE.HemisphereLight(PAL.paperCream, PAL.turfBase, 1.9)); sun.position.set(-.5, 1.2, .9); sc.add(sun);
  GL.hc = new THREE.PerspectiveCamera(40, 1, 2, 900);
  const D = window.TURF_GLOVES, pos = b64a(D.pos, Int16Array), nr = b64a(D.nrm, Int8Array), rg = b64a(D.r, Uint8Array), ix = b64a(D.idx, Uint16Array), si = b64a(D.si, Uint8Array), sw = b64a(D.sw, Uint8Array);
  const cols = D.reg.map(() => new THREE.Color(PAL.paperCream)), m = new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uC = { value: cols }; sh.vertexShader = 'attribute float reg;\nflat varying float vReg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvReg = reg;');
    sh.fragmentShader = `uniform vec3 uC[${cols.length}];\nflat varying float vReg;\n` + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = uC[int(vReg + .5)];');
  };
  m.customProgramCacheKey = () => 'gloves';
  GL.gl = { D, cols, hands: [], hg: 0 };
  // the ball's own shape, not drawn but in the way: fingers that go round the back of it are hidden by it
  const ball = GL.gl.ball = new THREE.Mesh(GL.ball.geometry, new THREE.MeshBasicMaterial({ colorWrite: false })); ball.renderOrder = -1; ball.frustumCulled = false; sc.add(ball);
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(pos.length), N = new Float32Array(nr.length), I = Array.from(ix);
    for (let i = 0; i < pos.length; i++) { const f = i % 3 ? 1 : s; P[i] = pos[i] / D.q * f; N[i] = nr[i] / 127 * f; }
    if (s < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }      // (mirrored, so the faces turn round)
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('reg', new THREE.BufferAttribute(Float32Array.from(rg), 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(sw, v => v / 255), 4)); g.setIndex(I);
    const at = D.bones.map(b => new THREE.Vector3(b[1][0] * s, b[1][1], b[1][2])), bones = at.map(() => new THREE.Bone()), mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(new THREE.Skeleton(bones, at.map(v => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z))), new THREE.Matrix4()); mesh.frustumCulled = false; sc.add(mesh);
    GL.gl.hands.push({ s, mesh, B: bones.map(b => b.matrixWorld), at, H: new THREE.Object3D(), v: null });
  }
}
// bone j of a hand: where its parent has got to, turned by z (across) and curled by c about the finger's own knuckle (its direction at rest is ang)
function gloveBone(A, j, ang, z, c) {
  const D = A.D || GL.gl.D, pa = A.at[D.bones[j][2]], a = A.at[j]; _q.setFromAxisAngle(_p.set(Math.cos(ang), Math.sin(ang), 0), -c); if (z) _q.premultiply(_q2.setFromAxisAngle(_p.set(0, 0, 1), z));
  A.B[j].multiplyMatrices(A.B[D.bones[j][2]], _m4.compose(_p.set(a.x - pa.x, a.y - pa.y, a.z - pa.z), _q, _one));
}
// a length of arm: its bone's at `top`, it runs down to `end` (len at rest), its back turned towards ref
function gloveArm(M, top, end, len, ref, n) {
  const y = _u1.subVectors(top, end), l = y.length(); y.divideScalar(l); const z = _u2.copy(ref).addScaledVector(y, -ref.dot(y)).normalize(), x = _u3.crossVectors(y, z);
  M.makeBasis(x.multiplyScalar(n), y.multiplyScalar(l / len), z.multiplyScalar(n)).setPosition(top);
}
const _u1 = new THREE.Vector3(), _u2 = new THREE.Vector3(), _u3 = new THREE.Vector3(), _u4 = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _q2 = new THREE.Quaternion();
const FPS = [17, 13, 9, 9, 9, 20, 16];      // how quickly each part of a hand's pose gets there: across, up, tilt, turn, roll, curl, spread
function syncGloves() {
  if (!GL.hs) buildGloves();
  const P = cam.pP, g = P.fp, c = GL.cam, q = GL.hc, R = GL.gl, k = g.L.size, off = (g.y - CY) * -P.s, now = S.now, out = fpTurn(P);
  q.position.copy(c.position); q.quaternion.copy(c.quaternion); q.fov = P.fov; q.aspect = c.aspect; q.updateProjectionMatrix();
  if (R.who !== P.keeper) { R.who = P.keeper; const L = gloveLook(P.keeper); R.D.reg.forEach((r, i) => R.cols[i].set(L[r])); }
  const fresh = R.g !== g, dt = fresh ? 0 : clamp(now - R.t, 0, .05); R.g = g; R.t = now;
  const air = P.stage === 'flight' || P.stage === 'result' || P.live, near = clamp(g.vy * -P.s / g.L.v, -1, 1), dv = clamp(off / FPY * .55 + near * .75, -1, 1), hi = ease((g.z - 46) / 16), lo = ease((22 - g.z) / 13);
  const hit = g.hit, kn = g.k < .05 ? g.k / .05 : Math.pow(clamp(1 - (g.k - .05) / .34, 0, 1), 2), C = [pX(P, PW - FPX), Math.max(6, g.z), g.y];
  // hg: how far the hands have closed on the ball. They start to as it arrives, if it's one he's going to hold
  const has = fpHas(P); let tk = has ? 1 : 0; if (!g.got && P.stage === 'flight' && !P.fpDone) { const b = S.ball, d = (C[0] - b.x) * P.s; if (d > 0 && d < 75 && Math.hypot((b.y - g.y) / (FPR[0] * k), (b.z + BR - g.z) / (FPR[1] * k)) < g.L.grab) tk = .5 * (1 - d / 75); }
  R.hg = fresh ? tk : R.hg + (tk - R.hg) * (1 - Math.exp(-dt * 28)); const hg = R.hg, G = gripFor(k), hug = g.got ? ease((g.k - .14) / .42) : 0;
  R.ball.visible = hg > .01 && !P.fpDone || has; R.ball.position.copy(GL.ball.position); R.ball.quaternion.copy(GL.ball.quaternion);
  for (const A of R.hands) {
    A.mesh.visible = out <= .35; if (!A.mesh.visible) continue;
    const s = A.s, ld = dv * s, m = Math.abs(dv), w = air ? 1 : 0, st = hit && !g.got ? (hit.s === s ? 1 : .35) : 0;
    // the hand on the side he's going to gets there first and stretches; the other comes across underneath it. Together for a high one, scooping for a low one
    const T = [s * (7.7 + .7 * w - 1.3 * hi) + dv * (ld > 0 ? 3.4 : 1.6), -1.2 + (ld > 0 ? 2.4 : -2.8) * m, -.12 - lo * .75 + hi * .1, -s * .14, -dv * (ld > 0 ? .95 : .62) - s * (.1 - .22 * hi), w ? .06 : .34, w ? 1 : .25];
    const V = A.v = fresh || !A.v ? T.slice() : A.v; for (let i = 0; i < 7; i++) V[i] += (T[i] - V[i]) * (1 - Math.exp(-dt * FPS[i] * (ld > 0 ? 1.5 : 1)));
    const idle = air ? 0 : 1, bx = Math.sin(now * 2.1 + s) * .35 * idle, by = Math.sin(now * 4.3 + s * .6) * .5 * idle, push = kn * st, H = A.H;
    H.position.set(C[0] + P.s * (push * 9 - (ld > 0 ? m * 3 : 0)), C[1] + (V[1] + by) * k + (hit ? hit.z * push * 3 : 0) - out * 60, C[2] - P.s * ((V[0] + bx) * k + (hit ? hit.y * push * 4 : 0)));
    H.quaternion.copy(c.quaternion); H.quaternion.multiply(_q.setFromEuler(_eu.set(V[2] + push * .85, V[3], V[4] - (hit ? hit.y * push * .5 : 0), 'ZXY'))); H.scale.setScalar(k);
    if (hg > .001) {   // on the ball: the hand's turned to face it and put where the ball sits in its palm
      holdQuat(_qw, GRIPS.w.n, GRIPS.w.f, s, k); if (lo > 0) _qw.slerp(holdQuat(_qh, GRIPS.low.n, GRIPS.low.f, s, k), lo); if (hug > 0) _qw.slerp(holdQuat(_qh, GRIPS.hug.n, GRIPS.hug.f, s, k), hug);
      _qw.premultiply(c.quaternion); _a.set(G.c[0] * s, G.c[1], G.c[2]).multiplyScalar(-k).applyQuaternion(_qw).add(GL.ball.position); H.position.lerp(_a, hg); H.quaternion.slerp(_qw, hg);
    }
    H.updateMatrix(); A.B[0].copy(H.matrix);
    for (let i = 0; i < 4; i++) {
      const cu = V[5] + idle * .1 * Math.sin(now * 3.1 + i * .9 + s) - push * .5, j = 1 + i * 3, a = R.D.splay[i] * s, c2 = Math.max(-.12, cu);
      gloveBone(A, j, a, s * -(i - 1.5) * lerp(.05 + .1 * V[6] - .113, GRIP.spread, hg), lerp(cu * .85, G.f[i][0], hg)); gloveBone(A, j + 1, a, 0, lerp(c2 * 1.05, G.f[i][1], hg)); gloveBone(A, j + 2, a, 0, lerp(c2 * .75, G.f[i][2], hg));
    }
    gloveBone(A, 13, R.D.thumb * s, s * lerp(.12 * V[6] - .1, GRIP.thumb, hg), lerp(V[5] * .5 - push * .2, G.t[0], hg)); gloveBone(A, 14, R.D.thumb * s, 0, lerp(V[5] * .7, G.t[1], hg));
    // the arm: shoulder just under the picture, elbow out to the side and down
    _a.copy(A.at[15]).applyMatrix4(H.matrix); _b.set(s * 17 + off * .04, -31, 1).applyMatrix4(c.matrixWorld);
    _c.subVectors(_a, _b); const d = _c.length(), sc = Math.max(1, d / 60), l1 = 31 * sc, l2 = 30 * sc, p = clamp((l1 * l1 + d * d - l2 * l2) / (2 * d), -l1, l1), e = Math.sqrt(Math.max(0, l1 * l1 - p * p)); _c.divideScalar(d);
    _p.set(s * .9, -1, .1).transformDirection(c.matrixWorld); _p.addScaledVector(_c, -_p.dot(_c)).normalize(); const E = _u4.copy(_b).addScaledVector(_c, p).addScaledVector(_p, e);
    _c.set(0, 0, 1).transformDirection(c.matrixWorld); gloveArm(A.B[16], E, _b, 31, _c, k); _p.set(0, 0, .8).applyQuaternion(H.quaternion); gloveArm(A.B[15], _a, E, 30, _c.add(_p), k);
  }
}
// ----- your penalty -----
// One button. The target swings from side to side along the ground, past both posts. Press: it stops there. Hold: it climbs, and shakes more the
// higher it goes. Let go: he runs up and hits it exactly there, no luck added. A quick tap in the middle is a chip down the centre.
// On Easy the keeper leans the way he's going to go. On Normal and Hard he moves about just as much, but it means nothing.
// He remembers where you've been putting them, and you haven't got all day: when the time's up it's taken wherever the target is.
// A kick that decides it (crit): the target won't keep time, your heart's going and the edges of the picture close in with it.
const PEN = {
  amp: GW / 2 + 20, low: BR + 3, top: 106, rise: 74, tap: .17, mid: 28,
  //        swing: how fast the target goes   shake: how far it shakes at the bar   hint: does his lean mean anything   stay: how often he stands still
  //        late: how long after the kick he goes   err: how far short of a ball in the corner he comes, at worst
  //        learn: how much he goes by where you've put the others   read: how often he sees it in your run-up   time: how long you've got   odd: how uneven the target is on a big kick
  easy:   { swing: 1.35, shake: 5,  hint: true,  stay: .22, late: .1, err: 70, learn: .15, read: 0, time: 6, odd: .2 },
  normal: { swing: 2.1, shake: 8,  hint: false, stay: .2, late: .07, err: 50, learn: .75, read: .08, time: 4, odd: .3 },
  hard:   { swing: 2.6, shake: 13, hint: false, stay: .2, late: .04, err: 38, learn: .85, read: .15, time: 3.5, odd: .4 }
};
const PTR = { down: false, hit: false, x: 0, y: 0, mv: false };   // (mv: the mouse is what's being used, not the keys)
const penBtn = () => PTR.hit || hit('shoot') || hit('pass') || hit('chip') || !!pressed.Space, penHeld = () => PTR.down || down('shoot') || down('pass') || down('chip') || !!keys.Space;
const penMine = () => S.phase === 'pens' && S.pens && S.pens.humanShoots && S.pens.stage !== 'done' ? S.pens : null;
// would this kick finish it, one way or the other?
function penCrit(P) { if (P.match) return S.clock > S.matchLen * .85 && Math.abs(S.teams[0].score - S.teams[1].score) < 2; return [true, false].some(g => { const k = P.kicks.map(a => a.slice()); k[P.shootT].push(g); return pensWinner(k) >= 0; }); }
// where you've been putting them in this game, the latest counting most: left, middle, right as the keeper's numbers go (-1, 0, 1)
const penMem = () => S.penM && S.penM.of === S.teams ? S.penM : (S.penM = { of: S.teams, w: [0, 0, 0] });
function penNote(P) { const w = penMem().w, d = (P.tgt.y - CY) * P.s; for (let i = 0; i < 3; i++) w[i] *= .65; w[Math.abs(d) < 30 ? 1 : d < 0 ? 0 : 2]++; }
function penPick(P) {
  const L = P.L, w = penMem().w, n = w[0] + w[1] + w[2], k = L.learn * Math.min(1, n), b = [(1 - L.stay) / 2, L.stay, (1 - L.stay) / 2]; let r = Math.random();
  for (let i = 0; i < 3; i++) { r -= b[i] * (1 - k) + (n ? w[i] / n * k : 0); if (r < 0) return (i - 1) * P.s; }
  return P.s;
}
// what's riding on it
function penStake(P) {
  if (P.match) return 'BIG PENALTY!'; const w = g => { const k = P.kicks.map(a => a.slice()); k[P.shootT].push(g); return pensWinner(k); };
  return w(true) === P.shootT ? 'SCORE TO WIN IT!' : w(false) >= 0 ? 'SCORE OR YOU\'RE OUT!' : 'BIG PENALTY!';
}
const penBeat = (P, v) => { sfx('heart', v); P.th = S.now; };
const penThump = P => P && P.crit && P.th != null ? Math.max(0, 1 - Math.abs(S.now - P.th) / .3) : 0;
// ----- the run-up -----
// Each one is a list of real steps: [how long (units), how long it takes (s), kind, how long he waits after it]. His feet come down exactly once a
// step, the last step is always the standing foot beside the ball, and he starts wherever the steps take him back to. Written for a right-footer; a
// left-footer gets its exact mirror (P.sd). It never changes the shot: where it goes and how fast is settled before he moves.
// kind: q quick little steps on his toes   l a long bounding stride   h a hop   f lands and holds it there, the other leg hanging
// a: the angle he comes in from (degrees)   e: the angle he's running at by the ball (it bends in between)   wait: stands there first
// up: how he stands before it   ey: 'gk' never looks at the ball   tl: how upright he is   s: the strike (place, laces)
// lk: looks at the keeper from this step to that one, and at the ball for the rest   arms: out for balance in the hop   same: never varies   w: who does it (st: his stats, p: him)
const RU = {
  // straight
  calm:    { a: 12, s: 'place', st: [[20, .28], [24, .25], [28, .235], [36, .235]], hit: .12, w: s => 1 + (s.cmp - 60) / 25 },
  long:    { a: 14, s: 'laces', up: 'still', st: [[20, .26], [29, .22], [36, .2], [42, .19], [46, .195]], hit: .085, w: s => 1 + (s.pow - 66) / 9 },
  two:     { a: 13, s: 'place', st: [[27, .25], [43, .21]], hit: .1, w: s => 1 + (s.cmp - 62) / 22 },
  // angled
  classic: { a: 30, s: 'laces', st: [[19, .28], [27, .235], [33, .21], [38, .2], [43, .21]], hit: .095, w: () => 2.2 },
  wide:    { a: 54, e: 40, s: 'place', st: [[18, .29], [25, .245], [30, .225], [33, .215], [40, .225]], hit: .11, w: s => 1 + (s.cur - 62) / 14 },
  curved:  { a: 66, e: 8, s: 'laces', st: [[17, .28], [24, .24], [29, .22], [33, .205], [36, .2], [42, .21]], hit: .095, w: s => 1 + (s.cur - 64) / 14 },
  // stutter
  stutter: { a: 27, s: 'place', ey: 'gk', st: [[22, .26], [32, .215], [16, .17, 'f', .34], [29, .2], [43, .21]], hit: .105, w: s => 1 + (s.cmp - 60) / 13 },
  patter:  { a: 24, s: 'place', st: [[20, .26], [28, .22], [9, .115, 'q'], [7, .105, 'q'], [6, .1, 'q'], [6, .1, 'q'], [8, .105, 'q'], [29, .2], [42, .21]], hit: .105, w: s => 1 + (s.cmp - 62) / 16 },
  sss:     { a: 28, s: 'laces', st: [[16, .54], [17, .54], [32, .21], [38, .19], [46, .195]], hit: .085, w: s => 1 + (s.fin - 62) / 20 },
  // hop
  skip:    { a: 26, s: 'place', st: [[20, .27], [28, .23], [20, .27, 'h'], [27, .2], [41, .22]], hit: .11, w: s => 1 + (s.cmp - 64) / 16 },
  hop:     { a: 20, s: 'place', ey: 'gk', st: [[19, .28], [27, .235], [31, .215], [18, .42, 'h'], [43, .215]], hit: .1, w: s => 1 + (s.cmp - 66) / 14 },
  // slow
  burst:   { a: 24, s: 'laces', up: 'hips', st: [[18, .46], [19, .44], [21, .36], [33, .205], [40, .19], [46, .195]], hit: .085, w: s => 1 + (s.pow - 66) / 16 },
  tiptoe:  { a: 18, s: 'place', tl: .5, st: [[8, .25, 'q'], [8, .24, 'q'], [8, .23, 'q'], [8, .21, 'q'], [8, .19, 'q'], [8, .165, 'q'], [9, .14, 'q'], [29, .21], [42, .215]], hit: .105, w: s => .5 + (s.cmp - 62) / 22 },
  // quick on his toes, and long strides
  tipgo:   { a: 22, s: 'laces', tl: .6, st: [[6, .115, 'q'], [7, .105, 'q'], [7, .1, 'q'], [7, .095, 'q'], [7, .095, 'q'], [8, .1, 'q'], [46, .27, 'l'], [52, .265, 'l'], [44, .21]], hit: .085, w: s => 1 + (s.pow - 66) / 11 },
  gotip:   { a: 26, s: 'place', tl: .5, st: [[24, .26], [48, .28, 'l'], [48, .27, 'l'], [10, .115, 'q'], [7, .1, 'q'], [6, .095, 'q'], [6, .095, 'q'], [7, .1, 'q'], [38, .21]], hit: .105, w: s => 1 + (s.cmp - 62) / 13 },
  mixed:   { a: 30, s: 'place', tl: .5, st: [[6, .11, 'q'], [7, .1, 'q'], [8, .1, 'q'], [46, .275, 'l'], [10, .11, 'q'], [7, .095, 'q'], [7, .095, 'q'], [48, .265, 'l'], [42, .215]], hit: .1, w: s => 1 + (s.cur - 62) / 12 },
  // attitude
  eyes:    { a: 32, s: 'place', ey: 'gk', tl: 1, up: 'still', st: [[19, .31], [22, .29], [24, .27], [27, .25], [37, .235]], hit: .115, w: s => 1 + (s.cmp - 64) / 14 },
  stare:   { a: 22, s: 'laces', up: 'wide', wait: .75, st: [[25, .23], [35, .2], [42, .185], [46, .195]], hit: .085, w: s => 1 + (s.pow - 68) / 14 },
  // one man's own (RUO says whose): nobody else does these
  showman: { a: 18, s: 'laces', up: 'proud', wait: .7, tl: .9, lk: [0, 3], st: [[17, .47], [17, .46], [17, .42], [22, .3], [36, .2], [44, .185], [47, .195]], hit: .083 },   // a wide stance, a slow walk with his eyes on the keeper, then he explodes
  bounce:  { a: 20, s: 'place', tl: .5, lk: [4, 4], arms: 1, st: [[18, .3], [22, .27], [25, .255], [24, .27], [34, .36, 'h']], hit: .15 },   // a trot, then a big hop that lands beside the ball: he looks up in the air and rolls it
  skiphop: { a: 30, s: 'place', lk: [4, 4], st: [[20, .27], [28, .225], [34, .205], [32, .2], [34, .29, 'h']], hit: .105 },   // the same idea, quicker and flatter
  dainty:  { a: 16, s: 'place', ey: 'gk', tl: .8, st: [[30, .27], [36, .25], [20, .2], [10, .14, 'q'], [4.5, .125, 'q'], [4.5, .125, 'q'], [4.5, .125, 'q'], [4.5, .125, 'q'], [4.5, .125, 'q'], [4.5, .125, 'q'], [4.5, .125, 'q'], [4.5, .115, 'q'], [4.5, .115, 'q'], [4.5, .115, 'q'], [4.5, .115, 'q'], [4.5, .115, 'q'], [4.5, .115, 'q'], [4.5, .115, 'q'], [30, .205], [43, .205]], hit: .095 },   // two big steps, then no end of tiny ones, then he goes
  linger:  { a: 42, e: 22, s: 'place', ey: 'gk', st: [[19, .29], [25, .25], [18, .21], [14, .21], [12, .22, 'f', .26], [27, .21], [40, .215]], hit: .115 },   // slows right down, nearly stops, waits for the keeper
  nolook:  { a: 12, s: 'place', ey: 'gk', up: 'still', wait: .55, tl: 1, st: [[26, .46], [36, .32]], hit: .15 },   // two slow steps and never a look at the ball
  machine: { a: 28, s: 'laces', up: 'still', wait: .35, same: 1, lk: [3, 4], st: [[20, .28], [27, .24], [33, .215], [12, .15, 'q'], [12, .15, 'q'], [38, .205], [46, .195]], hit: .085 },   // exactly the same every time, with a little stutter
  glide:   { a: 50, e: 20, s: 'place', lk: [4, 8], st: [[17, .28, 'h'], [17, .28, 'h'], [30, .23], [33, .21], [11, .12, 'q'], [10, .12, 'q'], [10, .13, 'q'], [14, .2, 'f', .24], [26, .22], [38, .225]], hit: .12 },   // two skips, three short steps, a stop with his head up
  stroll:  { a: 44, e: 36, s: 'place', tl: .35, lk: [2, 9], st: [[20, .37], [22, .36], [21, .38], [32, .32]], hit: .145 },   // four steps, hardly more than a walk
  lazy:    { a: 22, s: 'place', ey: 'gk', up: 'hips', wait: .5, tl: .9, st: [[17, .44], [19, .42], [20, .4], [12, .24, 'f', .4], [25, .27], [35, .25]], hit: .14 }   // in no hurry at all, and a stop to see what the keeper does
};
// whose they are: a player's ID in squads.js
const RUO = { P0011: 'machine', P0021: 'stroll', P0031: 'skiphop', P0033: 'showman', P0184: 'bounce', P0186: 'lazy', P0119: 'dainty', P0200: 'linger', P0009: 'nolook', P0155: 'glide' };
// hit: from the standing foot landing to the ball going (the harder he's running, the quicker)
const RUS = { d: 16, nat: [15.4, 23.6] };   // d: how far he travels in that time   nat: a step at a walk and at a run
let ruOnly = null, ruTm = null;    // (for testing: everybody does this one, at this pace)
// which one: every player has a favourite and another he sometimes does, picked by his stats and always the same two. Never the last one seen again
function ruPick(P) {
  const p = P.shooter; if (ruOnly) return ruOnly;
  const o = RUO[p.sid]; if (o) return ruLast = o;
  if (!p.ruk) {
    const s = p.st || { fin: 60, pow: 65, cur: 60, lng: 60, cmp: 60 }, g = seeded(p.team.ti * 613 + p.num * 97 + 11); g(); g();
    const L = Object.keys(RU).filter(k => RU[k].w).map(k => [k, clamp(RU[k].w(s, p), .25, 3)]), deal = () => { let r = g() * L.reduce((a, q) => a + q[1], 0); for (let i = 0; i < L.length; i++) { r -= L[i][1]; if (r <= 0) return L.splice(i, 1)[0][0]; } return L.pop()[0]; };
    p.ruk = [deal(), deal()];
  }
  let k = p.ruk[wR() < .7 ? 0 : 1]; if (k === ruLast) k = p.ruk[p.ruk[0] === k ? 1 : 0]; return ruLast = k;
}
let ruLast = null;
// across: (Easy, when you're in goal) the way he runs is the way he'll shoot, so that decides the angle
function ruMake(P, k, across) {
  const sh = P.shooter, b = S.ball, K = RU[k], sd = P.sd, tm = ruTm || (sh.rut || (sh.rut = .94 + .13 * seeded(sh.team.ti * 331 + sh.num * 53 + 7)())) * (K.same ? 1 : .97 + .06 * wR()), w0 = (K.wait || 0) * tm, N = [[w0, 0]], E = []; let t = w0, s = 0;   // (tm: some do everything quicker than others, and nobody does it quite the same twice)
  for (const [len, d0, kind, h0] of K.st) { const d = d0 * tm, hold = (h0 || 0) * tm; E.push({ t, d, len, kind, u0: E.length && E[E.length - 1].hold ? .25 : 0, hold: hold || 0 }); t += d; s += len; N.push([t, s]); if (hold) { t += hold; s += 2.5; N.push([t, s]); } }
  const plant = t, hit = K.hit * tm; t += hit; s += RUS.d; N.push([t, s]);
  // speeds at each of those moments, so it's one smooth movement that never goes backwards
  const n = N.length, sl = [], m = []; for (let i = 0; i < n - 1; i++) sl.push((N[i + 1][1] - N[i][1]) / (N[i + 1][0] - N[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? 0 : i === n - 1 ? sl[n - 2] : 2 * sl[i - 1] * sl[i] / (sl[i - 1] + sl[i]));
  // the line: back from the ball (u) and out to his side (v), bending from the way he sets off to the way he arrives
  const R0 = Math.PI / 180, a = (across != null ? across : K.a) * R0, e = (across != null ? across * .6 : K.e != null ? K.e : K.a) * R0, dir = q => [Math.cos(q), Math.sin(q)], [cu, cv] = dir(e), [au, av] = dir(a);
  let D = s, pts; for (let i = 0; i < 6; i++) { const c = D * .5, A = [cu * c, cv * c], B = [A[0] + au * c, A[1] + av * c]; let L = 0, o = [0, 0]; pts = [[0, 0, 0]]; for (let j = 1; j <= 40; j++) { const q = j / 40, x = 2 * q * (1 - q) * A[0] + q * q * B[0], y = 2 * q * (1 - q) * A[1] + q * q * B[1]; L += hyp(x - o[0], y - o[1]); o = [x, y]; pts.push([L, x, y]); } D *= s / L; }
  const R = { k, K, E, N, m, T: t, plant, hit, len: s, pts, t: 0, on: false, i: -1, mix: 0, amp: 1, q: 0, h: 0, sw: 0, tw: 0, so: 0, b: 0, d: 0, lk: K.ey === 'gk' || K.lk && !K.lk[0] ? 1 : 0, L: sd * P.s > 0, at: null };
  R.at = q => { const g = R.len - q; let i = 1; while (i < pts.length - 1 && pts[i][0] < g) i++; const A = pts[i - 1], B = pts[i], w = (g - A[0]) / (B[0] - A[0] || 1); return [b.x - P.s * (9 + lerp(A[1], B[1], w)), b.y + sd * (7 + lerp(A[2], B[2], w))]; };
  sh.ru = R; [P.mx, P.my] = R.at(0); R.ph0 = (R.L ? 0 : Math.PI) - K.st.length * Math.PI;
  return R;
}
// how far along he is at time t
function ruAt(R, t) { const N = R.N; if (t <= N[0][0]) return 0; if (t >= R.T) return R.len; let i = 0; while (i < N.length - 2 && N[i + 1][0] < t) i++; const h = N[i + 1][0] - N[i][0], u = (t - N[i][0]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * N[i][1] + (u3 - 2 * u2 + u) * h * R.m[i] + (3 * u2 - 2 * u3) * N[i + 1][1] + (u3 - u2) * h * R.m[i + 1]; }
// off he goes. True when his foot meets the ball
function ruGo(P, dt) {
  const sh = P.shooter, R = sh.ru, b = S.ball;
  if (!R.on) { R.on = true; R.t = 0; const o = R.at(0); R.o = [sh.x - o[0], sh.y - o[1]]; }
  R.t += dt; const t = R.t, E = R.E; let i = 0; while (i < E.length - 1 && t >= E[i + 1].t) i++;
  const c = E[i], z = R.o ? 1 - ease(t / .5) : 0, [x, y] = R.at(ruAt(R, t)), v = (ruAt(R, t) - ruAt(R, t - dt)) / dt;
  sh.stagger = 0; sh.vx = sh.dvx = (x + R.o[0] * z - sh.x) / dt; sh.vy = sh.dvy = (y + R.o[1] * z - sh.y) / dt;
  // where he is in his stride: half a cycle a step, held part of the way through the next one if he stops on it
  const u = (t - c.t) / c.d; let f = i + (u <= 1 ? c.u0 + (1 - c.u0) * clamp(u, 0, 1) : 1 + (c.hold ? .25 * ease((u - 1) * c.d / Math.min(.16, c.hold)) : Math.min(.5, (t - R.plant) / R.hit * .5)));
  sh.ph = ((R.ph0 + f * Math.PI) % TAU + TAU) % TAU;
  if (i !== R.i && t >= c.t) { R.i = i; if (c.kind === 'h') sh.jvz = GRAV * c.d * .5; }
  if (c.kind === 'l' && R.up !== i && u > .3) { R.up = i; sh.jvz = GRAV * c.d * .3; }   // (off the ground for most of the stride)
  const held = c.hold && u > 1, q = c.kind === 'q' ? 1 : 0, mv = t < E[0].t ? 0 : held ? .42 : c.kind === 'h' ? .6 : q ? .5 : c.kind === 'l' ? 1.25 : clamp(v / RUN, .2, 1.45), run = clamp((mv - .3) / .4, 0, 1), k = 1 - Math.exp(-14 * dt);
  R.mix += (mv - R.mix) * k; R.amp += (clamp(c.len / lerp(RUS.nat[0], RUS.nat[1], run), .4, c.kind === 'l' ? 1.5 : 1.35) - R.amp) * k; R.q += (q - R.q) * k; R.h = c.kind === 'h' && u < 1 ? Math.sin(Math.PI * clamp(u, 0, 1)) : R.h * (1 - k);
  R.d = c.d; R.sw = ease((t - R.plant + c.d * .72) / (c.d * .5)); R.down = ease((t - R.plant + .5) / .3);
  // he faces the way he's running, and squares up to the ball for the last couple of steps
  const l = ease((t - R.plant + .55) / .4), hd = Math.atan2(b.y - sh.y, b.x + 6 * P.s - sh.x), g = Math.atan2(CY - sh.y, P.gx - sh.x); sh.faceTo = hd + angDiff(hd, g) * .45 * l;
  if (R.K.lk) { const see = i >= R.K.lk[0] && i <= R.K.lk[1]; R.lk += (see - R.lk) * (1 - Math.exp(-11 * dt)); sh.eye = see ? { x: P.gx, y: CY } : null; } else if (R.K.ey !== 'gk' && l > .3) sh.eye = null;
  return t >= R.T - dt * .5;
}
// what it does to the way he's drawn: how he stands before it, the little steps, the hop, and the leg going back and through the ball
const RUP = (() => {
  const st = o => mk(Object.assign({ aAR: .2, aAL: .2, aKR: .15, aKL: .15 }, o));
  const place = [[-.34, st({ pit: .12, thR: -.1, knR: .7, thL: .6, knL: .75, aTR: -.2, aAR: .4, aKR: .6, aTL: .5, aAL: .5, aKL: .6 })],
    [-.12, st({ pit: .06, rol: -.1, thR: -.62, knR: 1.2, abR: .16, thL: .56, knL: .24, abL: .12, aTR: -.45, aAR: .6, aKR: .45, aTL: .85, aAL: .85, aKL: .4, ptw: .28, tw: -.12 })],
    [-.05, st({ pit: .1, rol: -.13, thR: -.42, knR: 1.32, abR: .18, thL: .24, knL: .48, abL: .1, aTR: -.4, aAR: .7, aKR: .4, aTL: .75, aAL: .95, aKL: .35, ptw: .14, tw: -.06 })],
    [0, st({ pit: .1, rol: -.13, thR: .4, knR: .66, abR: .1, thL: -.04, knL: .46, abL: .1, aTR: -.35, aAR: .7, aKR: .4, aTL: .6, aAL: .85, aKL: .4, ptw: -.1 })]];
  const laces = [[-.34, st({ pit: .16, thR: -.15, knR: .8, thL: .75, knL: .8, aTR: -.3, aAR: .5, aKR: .7, aTL: .6, aAL: .6, aKL: .6 })],
    [-.12, st({ pit: .02, rol: -.14, thR: -.98, knR: 1.45, abR: .14, thL: .62, knL: .22, abL: .14, aTR: -.75, aAR: .8, aKR: .4, aTL: 1.05, aAL: 1.1, aKL: .3, ptw: .42, tw: -.2 })],
    [-.05, st({ pit: .12, rol: -.17, thR: -.66, knR: 1.78, abR: .14, thL: .26, knL: .5, abL: .1, aTR: -.6, aAR: .9, aKR: .35, aTL: .9, aAL: 1.15, aKL: .3, ptw: .2, tw: -.1 })],
    [0, st({ pit: .16, rol: -.17, thR: .42, knR: .74, abR: .06, thL: -.05, knL: .48, abL: .1, aTR: -.6, aAR: .85, aKR: .4, aTL: .75, aAL: 1, aKL: .35, ptw: -.14 })]];
  const chip = place.map(([t, q]) => [t, Object.assign({}, q, { thR: q.thR * .72, knR: q.knR * 1.02, pit: q.pit - .04 })]);
  const up = a => a.map(([t, q]) => [t + .34, q]);
  return { place: up(place), laces: up(laces), chip: up(chip),
    hop: st({ pit: .04, thR: .42, knR: .95, abR: .12, thL: .3, knL: .72, abL: .12, aTR: .45, aAR: .75, aKR: .8, aTL: .45, aAL: .75, aKL: .8 }),
    bal: st({ pit: .02, thR: .3, knR: 1, abR: .14, thL: .5, knL: .7, abL: .14, aTR: .1, aAR: 1.15, aKR: .35, aTL: .1, aAL: 1.2, aKL: .35 }), proud: st({ pit: -.08, hPit: -.05, abR: .6, abL: .6, aAR: .62, aAL: .62, aKR: .12, aKL: .12, shR: .8, shL: .8 }),
    still: st({ pit: -.04, hPit: -.02, abR: .14, abL: .14, aAR: .24, aAL: .24, shR: .4, shL: .4 }), hips: st({ hip: 1, pit: -.01, hPit: 0, abR: .16, abL: .16 }),
    wide: st({ pit: -.05, hPit: -.04, abR: .34, abL: .34, aAR: .42, aAL: .42, aKR: .22, aKL: .22, shR: .7, shL: .7 }) };
})();
function ruSwap(Q) { mirrorPose(Q); Q.ptw = -Q.ptw; Q.tw = -Q.tw; const a = Q.shR; Q.shR = Q.shL; Q.shL = a; return Q; }
function ruLayer(p, P) {
  const R = p.ru, K = R.K, F = Q => R.L ? ruSwap(Object.assign({}, Q)) : Q;
  if (K.up) { const w = ease(R.tw) * (R.on ? 1 - ease((R.t - R.E[0].t + .05) / .3) : 1); if (w > 0) { const Q = Object.assign({}, F(RUP[K.up])); Q.pit += .014 * Math.sin(R.b * 2); blend(P, Q, w); } }
  if (!R.on) return 0;
  const go = ease((R.t - R.E[0].t) / .3);
  P.pit = lerp(P.pit, -.02, (K.tl || 0) * .8 * go * (1 - R.sw)); P.hPit = lerp(P.hPit, lerp(-P.pit * .6 + .34, -P.pit * .95, R.lk), K.ey === 'gk' ? 1 : K.lk ? go : R.down);
  if (R.q > .01) { P.toe = Math.max(P.toe, .62 * R.q); for (const s of ['R', 'L']) { P['th' + s] += .1 * R.q; P['kn' + s] += .16 * R.q; P['aA' + s] += .22 * R.q; P['aK' + s] = lerp(P['aK' + s], 1.15, R.q * .7); } }
  if (R.h > .01) blend(P, F(K.arms ? RUP.bal : RUP.hop), Math.min(1, R.h * 1.5));
  if (R.sw > 0) { const h = P.hPit, Q = keyPose(RUP[R.s || K.s], clamp((R.t - R.T) * .12 / R.hit + .34, 0, .34)); blend(P, F(Q), R.sw); P.hPit = h; }
  return R.sw;
}
function penStart(P) {
  const sh = P.shooter, st = sh.st || {}, sd = (st.foot === 'L' ? 1 : -1) * P.s, L = PEN[S.diff] || PEN.normal;
  P.L = L; P.sd = sd; P.stage = 'setup'; P.vw = null; P.ey = eyeMode === 'first' && P.humanShoots && !S.demo ? eyNew() : null; const R = ruMake(P, ruPick(P)); P.crit = penCrit(P); P.slow = 0; P.beat = 0; P.hold = 0; P.chip = false; P.why = ''; P.kd = null; P.ir = 0; P.th = null; P.odd = rnd(0, TAU); P.turn = rnd(.7, 1.4); P.tick = 3;
  if (P.crit && !S.demo) toast(penStake(P));
  // a good finisher gets a slower target, a cool one a steadier hand; a kick that decides it is harder on everyone
  const n = P.match ? 0 : P.kicks[P.shootT].length, pr = 1 + .05 * Math.min(4, n) + (P.crit ? .04 : 0);
  P.w = TAU / 2.75 * L.swing * lerp(1.14, .86, (st.fin || 60) / 99) * pr; P.sk = L.shake * lerp(1.4, .65, (st.cmp || 60) / 99) * pr;
  P.ph = Math.random() < .5 ? 0 : Math.PI; P.tgt = { y: CY, z: PEN.low }; P.seen = 0; P.tell = null;
  // (if his mark's a long way back he's already on his way there, so you're not kept waiting)
  const mx = pX(P, PW - SPOT - 13), my = CY + sd * 2, md = hyp(P.mx - mx, P.my - my), w = Math.max(0, 1 - 74 / md); P.far = w > .15 && !P.ey;
  placePlayer(sh, P.far ? lerp(mx, P.mx, w) : mx, P.far ? lerp(my, P.my, w) : my, P.s > 0 ? 0 : Math.PI); sh.ru = R; if (P.far) P.t = .5; sh.plw = P.far ? 0 : 1; P.keeper.pl = 0;
}
// ----- the keeper on his line -----
// He's never still before a kick: bouncing, quick feet, rocking, shuffling along the line, shaking his arms loose, pointing. As the taker comes he drifts back
// to the middle, gets low, and hops (or fakes) just before it's struck. None of it touches the shot or his dive: which way he goes is settled in penPick, and
// this has its own dice. Only on Easy does it mean anything. p.ln: b bouncing   q quick feet   lo arms loose   c how far his knees are bent as he lands
// sh stepping sideways (sp how far through a step, sd which way)   lf each foot's lift   fk a false step   y where he's heading, from the middle   hz his own tempo
const LSTEP = 16, LNM = { point: 3.2, shuffle: 3, rock: 2, lean: 2, bounce: 2, patter: 1.2, loose: 1.2 };
function lnPick(T, old, hint) {
  T.sd = T.show || (wR() < .5 ? -1 : 1);
  if (hint) return T.show ? (wR() < .4 ? 'point' : 'lean') : ['bounce', 'patter', 'loose'][Math.floor(wR() * 3)];   // (he leans or points the way he'll go, or stays put)
  if (old && old.mv === 'point' && wR() < .4) { T.sd = old.sd; T.t0 = 1; return 'point'; }
  const last = old ? old.mv : S.lnLast, K = Object.keys(LNM).filter(k => k !== last); let r = wR() * K.reduce((a, k) => a + LNM[k], 0);
  for (const k of K) if ((r -= LNM[k]) < 0) return k; return 'bounce';
}
function lnTick(P, dt, T) {
  const kp = P.keeper, st = P.stage; if (P.fp || kp.state !== 'run' || !['setup', 'aim', 'hold', 'run', 'runup'].includes(st)) return;
  const L = kp.ln || (kp.ln = { t: 0, w: 0, b: 0, q: 0, qp: 0, lo: 0, set: 0, c: 0, g: 0, gd: .2, y: 0, pt: 0, lf: [0, 0], sh: 0, sp: 0, sd: 1, fk: null, hop: false, end: null, seen: -1, hz: .9 + .22 * seeded(kp.team.ti * 97 + 41)() });
  const R = P.shooter.ru, go = st === 'run' || st === 'runup', r = go && R ? R.T - R.t : 9, side = T ? T.sd : 1, dive = P.aiDive ? P.aiDive.side : T ? T.side : 0; if (T && T.mv) S.lnLast = T.mv;
  L.at = S.now; L.t += dt; L.w = Math.min(1, L.w + dt * 5);
  let y = 0, pl = 0, b = 0, q = 0, lo = 0, pt = 0, v = 66, eye = P.shooter; const lift = [0, 0];
  const mv = st === 'setup' || !T ? (L.t < 1.1 ? 'loose' : 'bounce') : T.mv, t = T ? T.t + (T.t0 || 0) : L.t;
  if (!go) {
    if (mv === 'lean') { pl = side * ease((t - .2) / .3) * (1 - ease((t - 1.35) / .35)); y = pl * 9; q = .7 * (1 - Math.abs(pl)); }
    else if (mv === 'point') { y = -side * 27; const at = ease((22 - Math.abs(CY + y - kp.y)) / 10), u = (t - .5) % 2.3; pt = at * ease(u / .18) * (1 - ease((u - 1.45) / .25)); b = at * .75; if (u < .5 && at > .5) eye = { x: P.gx, y: CY + side * 80 }; }
    else if (mv === 'shuffle') { y = side * (t < .75 ? 24 : t < 1.65 ? -17 : 0); b = Math.abs(CY + y - kp.y) < 6 ? .7 : 0; }
    else if (mv === 'rock') { const o = Math.sin(t * 5.4 * L.hz); pl = side * .5 * o; y = side * 7 * o; lift[side * o * Math.cos(kp.yaw) > 0 ? 1 : 0] = .8 * ease((Math.abs(o) - .35) / .5); }
    else if (mv === 'patter') { q = 1; y = side * 8 * Math.sin(t * 2.6); }
    else if (mv === 'loose') { lo = 1; b = .6; }
    else { b = 1; y = side * 6 * Math.sin(t * 2.1); }
  } else {
    if (!L.end) { const d = wR(); L.end = d < .3 ? 'fake' : d < .52 ? 'early' : 'hop'; }
    // still over to one side as you set off, pointing; then back to the middle just before you hit it
    if (mv === 'point' && r > .74) { y = -side * 27; pt = r > .9 ? 1 : 0; b = .6; } else { v = 88; q = r > .3 ? .9 : .2; }
    // he stops, or hops: so does the keeper, half a step the wrong way
    const E = R && R.i >= 0 ? R.E[R.i] : null; if (E && L.seen !== R.i && r > .42 && (E.hold && R.t > E.t + E.d || E.kind === 'h')) { L.seen = R.i; L.fk = { t: 0, s: wR() < .5 ? -1 : 1, d: .34, a: .8 }; }
    if (r < .27 && !L.hop) { L.hop = true; if (L.end === 'fake') L.fk = { t: 0, s: -dive || (wR() < .5 ? -1 : 1), d: .24, a: 1 }; else if (kp.jz === 0) kp.jvz = 54; }
    if (L.end === 'early' && r < .11) pl = dive * .8;
    eye = null;
  }
  if (L.fk) { const F = L.fk; F.t += dt; const u = Math.sin(Math.PI * clamp(F.t / F.d, 0, 1)); pl += F.s * F.a * u; y += F.s * F.a * 7 * u; lift[F.s * Math.cos(kp.yaw) > 0 ? 0 : 1] = u * .9; if (F.t >= F.d) L.fk = null; }
  const k = 1 - Math.exp(-11 * dt); L.b += (b - L.b) * k; L.q += (q - L.q) * k; L.lo += (lo - L.lo) * k; L.pt += (pt - L.pt) * k; L.set += ((go ? ease((.9 - r) / .5) : 0) - L.set) * k;
  kp.pl = lerp(kp.pl || 0, pl, 1 - Math.exp(-15 * dt)); L.y = y; kp.dvy = clamp((CY + y - kp.y) * 8, -v, v); kp.eye = eye; kp.faceTo = Math.atan2(S.ball.y - kp.y, S.ball.x - kp.x);
  // bouncing: he lands, his knees give, and he springs off again
  if (kp.jz > 0 || kp.jvz > 0) { L.g = 0; L.c += (0 - L.c) * k; }
  else { L.g += dt; L.c += ((L.g < L.gd ? Math.sin(Math.PI * L.g / L.gd) * Math.max(L.b, L.hop ? .8 : 0) : 0) - L.c) * (1 - Math.exp(-28 * dt)); if (b > .4 && L.b > .3 && L.g > L.gd) { kp.jvz = lerp(32, 58, L.b) * (.85 + .3 * wR()); L.gd = (.19 + .07 * wR()) / L.hz; } }
  // sideways: the near foot steps out, the other closes up to it, a step for every so much ground covered; he stays square to the taker
  const mvg = Math.abs(kp.vy) > 15; if (mvg) { if (L.sh < .1) L.sp = 0; L.sd = Math.sign(kp.vy) * Math.sign(Math.cos(kp.yaw)); L.sp += Math.abs(kp.vy) * dt / LSTEP; } L.sh += ((mvg ? 1 : 0) - L.sh) * (1 - Math.exp(-16 * dt));
  L.qp += dt * TAU * 3 * L.hz; for (const i of [0, 1]) L.lf[i] += (Math.max(lift[i], L.q * Math.max(0, Math.sin(L.qp + i * Math.PI))) - L.lf[i]) * (1 - Math.exp(-30 * dt));
  if (L.pt > .02) { const u = clamp((t - .5) % 2.3, 0, 9); kp.pnt = { a: Math.atan2(side, -.28 * P.s), w: L.pt * (1 - .16 * Math.max(0, Math.sin(u * 15)) * (u < .9 ? 1 : 0)), z: -3.5 }; } else kp.pnt = null;
}
// it's been struck: whatever he was doing, he stops doing it
function lnFade(p, dt) { const L = p.ln; L.w -= dt * 9; if (p.pnt) p.pnt.w *= Math.exp(-20 * dt); if (L.w <= 0 || p.state !== 'run') { p.ln = p.pnt = null; } }
function lnLayer(p, P) {
  const L = p.ln, w = ease(L.w), c = L.c * w, air = clamp(p.jz / 1.6, 0, 1) * w, lo = L.lo * w, set = L.set * w, t = L.t, sh = L.sh * w;
  // (his own footwork, not the running stride: whatever swing that has is taken out)
  const a = (p.pl || 0) * Math.sign(Math.cos(p.yaw) || 1), mT = (P.thR + P.thL - .2 * Math.abs(a)) / 2; P.thR = lerp(P.thR, mT + (a >= 0 ? .2 * a : 0), w); P.thL = lerp(P.thL, mT - (a < 0 ? .2 * a : 0), w);
  if (sh > .01) {
    const u = L.sp % 1; P.rol = lerp(P.rol, a * .24 + .07 * L.sd, sh); P.pit = lerp(P.pit, .26, sh); P.tw = lerp(P.tw || 0, 0, sh); P.ptw = lerp(P.ptw || 0, 0, sh);
    for (const [K, s] of [['R', 1], ['L', -1]]) {
      // where this foot is, out from the middle of him the way he's going: planted, he moves past it; then it's picked up and put down again
      const near = s === L.sd, v = (u + (near ? .6 : .1)) % 1, y = v < .6 ? lerp(.3, -.3, v / .6) : lerp(-.3, .3, ease((v - .6) / .4)), out = (near ? 1 : -1) * (y * LSTEP + (near ? 8 : -8)) - 3.4, f = v > .6 ? Math.sin(Math.PI * (v - .6) / .4) ** .6 : 0;
      P['ab' + K] = lerp(P['ab' + K], clamp(out / 18, -.2, .6), sh); P['th' + K] = lerp(P['th' + K], .38 + .32 * f, sh); P['kn' + K] = lerp(P['kn' + K], .82 + .8 * f, sh);
    }
  }
  P.pit += .06 * c + .04 * set; P.rol += .09 * (L.lf[1] - L.lf[0]) * L.q * w; P.toe = Math.max(P.toe, .5 * air, .3 * L.q * w);
  for (const [K, i, s] of [['R', 0, 1], ['L', 1, -1]]) {
    const f = L.lf[i] * w; P['th' + K] += .22 * c - .1 * air + .5 * f; P['kn' + K] += .47 * c - .24 * air + 1.05 * f; P['ab' + K] += .07 * set;
    // hands: a little bounce in them; hanging and shaken out when he's loose; wide and ready as the kick comes
    P['aT' + K] += .16 * c - .1 * air - .2 * f + .05 * Math.sin(t * 3.1 + i); P['aA' + K] += .16 * air + .05 * Math.sin(t * 2.3 + i * 2) + .2 * set; P['aK' + K] += .2 * c + .2 * f - .25 * set;
    P['aT' + K] = lerp(P['aT' + K], .1 + .06 * Math.sin(t * 24 + i * 2), lo); P['aA' + K] = lerp(P['aA' + K], .3 + .09 * Math.sin(t * 27 + i), lo); P['aK' + K] = lerp(P['aK' + K], .3 + .2 * Math.sin(t * 25 + i * 3), lo); P['sh' + K] = (P['sh' + K] || 0) + lo * (.5 + .7 * Math.sin(t * 7 + i * .6));
  }
}
// what the keeper's thinking. Every couple of seconds he makes up his mind again: which way he'll go, and what he does with himself meanwhile
function penTell(P, dt) {
  const L = P.L; let T = P.tell;
  if ((!T || T.t > 2.3) && P.stage === 'aim') { const side = penPick(P), any = Math.floor(Math.random() * 3) - 1; T = { t: 0, side, show: L.hint ? side : any }; T.mv = lnPick(T, P.tell, L.hint); P.tell = T; }
  if (T) T.t += dt;
  lnTick(P, dt, T);
}
// he goes: to where he reads it if he's chosen the right side, as far as he can get
function penDive(P) {
  const kp = P.keeper, G = P.tgt, dy = G.y - CY, side = P.tell ? P.tell.side : 0, L = P.L, K = keeperMind(kp), far = Math.abs(dy) > 30; if (kp.state !== 'run') return;
  const arr = Math.min(P.kickAt + P.T, S.now + .38);   // (he dives at a dive's pace, even when it's only a chip)
  if (side && !P.stood) {
    // the further into the corner, and the higher, the further short he can come
    const same = Math.sign(dy) === side && far, cor = clamp((Math.abs(dy) - 45) / 45, 0, 1), up = clamp((G.z - 24) / 30, 0, 1), short = Math.random() * L.err * (cor * .75 + up * .55);
    const ty = same ? G.y - side * short : CY + side * rnd(62, 84), tz = clamp(same ? (G.z - BR) - short * up * .5 : rnd(10, 34), 3, 62);
    K.plan = { kind: 'dive', dir: side, ty, tz, arr: Math.max(arr, S.now + .2), t: 0, phase: 'load', lt: KD.load * .4, wrong: 0, miss: !same && Math.abs(dy) < 62 };
  } else if (far && P.T < .6) { P.stood = true; K.plan = { kind: 'dive', dir: Math.sign(dy), ty: CY + Math.sign(dy) * Math.min(Math.abs(dy), rnd(34, 58)), tz: clamp(G.z - BR, 3, 62), arr: Math.max(arr, S.now + .2), t: 0, phase: 'load', lt: KD.load * .4, wrong: 0 }; }   // (he stayed put and has only his reactions: he can't get to the corners)
  else { kp.setW = 1; K.plan = { kind: Math.abs(dy) > 14 ? 'step' : 'stand', dir: Math.sign(dy) || 1, ty: G.y, tz: G.z - BR, arr, t: 0, wrong: 0 }; }
  kp.ik = { x: kp.x, y: K.plan.ty, z: K.plan.tz, w: 0, ty: K.plan.ty, tz: K.plan.tz };
}
// the kick that sends the ball exactly through (y, z) on the goal line, T seconds from now
function penSolve(y, z, T, spin = 0) {
  const b = S.ball, z0 = Math.max(1, b.z), gx = S.pens ? S.pens.gx : PW, s = Math.sign(gx - b.x), D = gx - b.x; let vx = D / T, vy = (y - b.y) / T, vz = (z - z0 + .5 * GRAV * T * T) / T;
  for (let i = 0; i < 7; i++) {
    const o = { x: b.x, y: b.y, z: z0, vx, vy, vz, spin, gf: 1, qd: 0 }; let t = 0, px = o.x, py = o.y, pz = o.z;
    while ((gx - o.x) * s > 0 && t < 3) { px = o.x; py = o.y; pz = o.z; ballStep(o, DT); t += DT; }
    const u = (gx - px) / (o.x - px || 1); t += (u - 1) * DT; vy += (y - lerp(py, o.y, u)) / t; vz += (z - lerp(pz, o.z, u)) / t;
  }
  return [vx, vy, vz];
}
// that's where it's going: off he runs
function penSet(P) { const sh = P.shooter; P.T = P.chip ? .95 : SPOT / (840 + ((sh.st && sh.st.pow || 65) - 65) * 2.4); P.stage = 'run'; P.t = 0; sh.act = null; if (P.chip && sh.ru) sh.ru.s = 'chip'; sfx('tick', .7); }
function penShoot(P, dt) {
  const sh = P.shooter, b = S.ball, G = P.tgt, btn = penBtn();
  if (P.kd != null && S.now >= P.kd) { P.kd = null; penDive(P); }
  if (P.stage === 'setup') {
    // puts it on the spot, then walks back to his mark without taking his eyes off the goal
    if (!P.ey) { sh.plw = P.far ? 0 : P.t < .3 ? 1 : Math.max(0, 1 - (P.t - .3) / .28); sh.faceTo = Math.atan2(CY - sh.y, P.gx - sh.x); }
    if (P.t > .55 && !P.ey) { const dx = P.mx - sh.x, dy = P.my - sh.y, d = hyp(dx, dy), v = Math.min(78, d * 6); if (d > 2) { sh.dvx = dx / d * v; sh.dvy = dy / d * v; } }
    if (P.ey ? eySetup(P, dt, btn) : P.t > .55 && hyp(P.mx - sh.x, P.my - sh.y) < 4 || P.t > 2.2 || btn && P.t > .15) {
      sh.plw = 0; sh.x = P.mx; sh.y = P.my; sh.vx = sh.vy = 0; P.stage = 'aim'; P.t = 0; sfx('whistle', 1); if (S.ref) S.ref.re = { k: 'whistle', t: 0, dur: .8 };
      sh.act = { K: HANDS.pen.breath, t: 0, dur: 1.9 };
    }
    return;
  }
  if (P.stage === 'aim' || P.stage === 'hold') {
    sh.faceTo = Math.atan2(b.y - sh.y, b.x - sh.x); sh.eye = { x: P.gx, y: G.y };
    if (P.crit) { P.beat -= dt; if (P.beat <= 0) { const q = P.stage === 'hold' ? 1 : clamp(P.t / P.L.time, 0, 1); P.beat = lerp(.8, .42, q); penBeat(P, lerp(.9, 1.3, q)); } }
  }
  if (P.stage === 'aim') {
    let w = P.w;
    if (P.crit) {   // it speeds up and slows down, and now and then turns back early
      w *= 1 + P.L.odd * Math.sin(P.t * 4.1 + P.odd); P.turn -= dt;
      if (P.turn <= 0) { P.turn = rnd(.6, 1.5); if (P.L.odd > .25 && Math.abs(Math.sin(P.ph)) < .75) P.ph = Math.PI - P.ph; }
    }
    P.ph += w * dt; P.seen = Math.min(1, P.seen + dt * 5);
    G.y = CY + PEN.amp * Math.asin(.95 * Math.sin(P.ph)) / Math.asin(.95); G.z = PEN.low;
    if (btn && P.t > .1) { P.lockY = G.y; P.stage = 'hold'; P.t = 0; P.hold = 0; ambLevel(.012); sfx('tick'); }
    else if (P.t > P.L.time) { P.lockY = G.y; penSet(P); }      // (time's up: along the ground, wherever it's got to)
    else if (P.L.time - P.t < P.tick * .5) { P.tick--; sfx('tick', .6); }
  } else if (P.stage === 'hold') {
    const held = penHeld();
    if (held) P.hold += dt;
    const h = Math.max(0, P.hold - PEN.tap), z = PEN.low + PEN.rise * h, a = P.sk * Math.pow(clamp((z - 12) / (GH - 12), 0, 1.3), 1.3);
    G.y = P.lockY + a * (.65 * Math.sin(P.t * 11.3) + .35 * Math.sin(P.t * 19.1 + 1)); G.z = Math.max(PEN.low, z + a * .7 * Math.sin(P.t * 14.7 + 2) * ease(h / .2));
    if (!held || z >= PEN.top) {
      P.chip = P.hold < PEN.tap && Math.abs(P.lockY - CY) < PEN.mid; if (P.chip) G.z = 30 + BR;
      penSet(P);
    }
  } else if (P.stage === 'run') {
    const hit = ruGo(P, dt), R = sh.ru;
    if (R.T - R.t < .07 && !P.slowed) { P.slowed = true; if (P.crit) P.slow = .3; }     // (a big one: for a blink, everything slows down)
    if (hit) {
      const [vx, vy, vz] = penSolve(G.y, Math.max(1, G.z - BR), P.T);
      sh.ru = null; sh.eye = null; kick(sh, vx, vy, vz, null); sh.vx *= .5; sh.vy *= .5; sfx(P.chip ? 'chip' : 'shot'); P.slowed = false;
      if (P.tell && Math.random() < P.L.read) P.tell.side = Math.abs(G.y - CY) > 30 ? Math.sign(G.y - CY) : 0;   // (he's read it)
      penNote(P); P.stage = 'flight'; P.t = 0; P.kickAt = S.now; P.kd = S.now + (P.tell && P.tell.side ? P.L.late * rnd(.6, 1.4) : P.L.late * .5); P.stood = false; ambLevel(.05);
    }
  }
}
// what it's called: off the frame, over or wide
function penWhy() { const b = S.ball, P = penP() || {}; if (b.frameAt >= P.kickAt) return b.frameZ > GH - 9 ? 'BAR!' : 'POST!'; if (P.humanShoots) return P.tgt.z - BR > GH - BR * .5 ? 'OVER!' : 'WIDE!'; return b.z > GH - BR ? 'OVER!' : 'WIDE!'; }
// afterwards: back to his team-mates with his arms up, or his hands on his head
function penAfter(P) {
  const sh = P.shooter; if (sh.state !== 'run') return;
  if (P.res === 'goal') { if (P.t > .25) { const d = CX - sh.x, y = CY + P.sd * 95 - sh.y, l = hyp(d, y) || 1; sh.dvx = d / l * 150; sh.dvy = y / l * 150; sh.faceTo = null; } }
  else if (P.t > .15 && P.t < 1.6) { sh.dvx = 26; sh.faceTo = 0; }
}
// behind the shooter, low, the goal filling the picture
function penCam(P) {
  if (P.end) { endCam(P); return; }
  if (P.cut && P.cut.on) { wCam(P); return; }
  if (P.cel && !(P.ey && P.ey.r)) { celCam(P); return; }
  if (P.fp) { keepCam(P); return; }
  if (P.ey) { eyCam(P); return; }
  const inn = P.stage === 'setup' ? 1 - ease(P.t / 1.3) : 0, go = P.stage === 'flight' || P.stage === 'result' ? ease((S.now - P.kickAt) / 1.1) : 0, asp = W / H;
  cam.pt = lerp(cam.pt || 0, P.stage === 'hold' || P.stage === 'run' ? 1 : 0, .06);
  // (he's always in the picture: a long run-up is seen from further back, zoomed in to match, so the goal looks the same size; an angled one from more behind him)
  if (!P.kickAt || !P.vw) {
    const bk = Math.abs(P.mx - pX(P, PW - SPOT)), lat = (P.my - CY) * P.sd; let B = Math.max(0, bk - 95, (lat - 70) * 1.2);
    while (B < 260 && 78 * (1 / (345 + B - bk) - 1 / (345 + SPOT + B)) > .186 * (345 + SPOT) / (345 + SPOT + B)) B += 5;   // (back until his boots are in the picture)
    const D = 345 + SPOT + B, d = 345 + B - bk;
    P.vw = { B, zm: (345 + SPOT) / D, c: clamp((lat + 17 - .281 * (345 + SPOT) / D * d) / (1 - d / D), -16, 130) };
  }
  const { B, zm, c } = P.vw, x = pX(P, PW - SPOT - 345 - B - 80 * inn + 110 * go), z = 78 + 26 * inn - 10 * go, y = CY + P.sd * lerp(c, Math.min(c, 20), go);
  const fov = clamp(2 * Math.atan(Math.tan(11.2 * Math.PI / 180) * zm * Math.max(1, 1.42 / asp)) * 180 / Math.PI - cam.pt * 1.3 - penThump(P) * .22, 13, 50);
  if (Math.abs(GL.cam.fov - fov) > .001 || GL.cam.near !== 20) { GL.cam.fov = fov; GL.cam.near = 20; GL.cam.updateProjectionMatrix(); }
  const sx = cam.shake ? rnd(-1, 1) * cam.shake * .5 : 0; GL.cam.position.set(x, z + sx, y + sx); GL.cam.lookAt(P.gx, lerp(1, 24, go), CY + sx);
}
// ----- your penalty, through the taker's own eyes (Settings: Penalties) -----
// Only what you see: the target, the kick, the keeper and the result don't know it's on (its chance comes from wR, the scenes' own dice). His head and body
// aren't drawn (his shadow still has them); his arms, shorts and legs are his real ones, doing what they'd be doing anyway.
// P.ey: this kick is seen that way.  yaw, pit, fov: where he's looking, and it follows what he wants to look at the way a head does   h: his head, from
// where he stands   off: left over from a jump in where he stands, gone in a moment   bz, br: the ball in his hands before the kick: how high, how far turned
// r: what he does about it (EYR)
// It has dice of its own, so choosing this view can't change what the keeper or the ball does.
const eyD = seeded(Date.now() % 9973 + 17), eyIn = (a, b) => a + (b - a) * eyD(), EYBAG = {};
function eyDeal(n, A) { let q = EYBAG[n]; if (!q || !q.length) { q = EYBAG[n] = A.slice(); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(eyD() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } } return q.pop(); }
let eyeMode = 'behind';
try { if (localStorage.getItem('jl-peneye') === 'first') eyeMode = 'first'; } catch (e) {}
const eyNew = () => ({ at: null, yaw: 0, pit: 0, fov: 40, h: [0, 0, 0], off: [0, 0], w: 0, by: 0, bz: 0, br: 0, r: null });
// is that what's on the screen?
const eyP = () => { const P = !fsOn() && cam.pw > 0 && cam.pP && cam.pP.ey ? cam.pP : null; return P && !P.end && !(P.cut && P.cut.on) && !(P.cel && !P.ey.r) && GL.cam && !replayOn() && !gsOn() ? P : null; };
// (once the picture's left his head, in a match, he's drawn whole again)
const eyMe = () => { const P = eyP(), H = P && P.shooter, R = H && (H.rd || H.rig); return R && Math.hypot(GL.cam.position.x - R.hc[0], GL.cam.position.y - R.hc[2], GL.cam.position.z - R.hc[1]) < 24 ? H : null; };
const EYT = { down: .55, turn: .62, up: 1.08, go: 1.2 };
// before the kick: the ball goes down on the spot, gets a little turn, and he walks backwards to his mark. True when he's there
function eySetup(P, dt, btn) {
  const E = P.ey, sh = P.shooter, b = S.ball, t = P.t, dn = ease(t / EYT.down), up = ease((t - EYT.up) / .4), w = (1 - up);
  sh.plw = lerp(.55, 1, dn) * w; E.bz = 15 * (1 - dn); E.br = 1.15 * ease((t - EYT.turn) / .36); sh.faceTo = Math.atan2(b.y - sh.y, P.gx - sh.x);
  // his hands on either side of it, going round with it
  const a = .5 * E.br - .28, c = Math.cos(sh.face), n = Math.sin(sh.face), g = 1 - ease((t - EYT.up + .06) / .16), o = BR + .9 + 3 * (1 - g), at = s => { const u = -s * Math.sin(a) * o, v = s * Math.cos(a) * o; return [b.x + c * u - n * v, b.y + n * u + c * v, BR + 1.6 + E.bz, w * (t < EYT.up ? 1 : g)]; };
  sh.hnd = w > 0 ? [at(1), at(-1)] : null;
  const dx = P.mx - sh.x, dy = P.my - sh.y, d = hyp(dx, dy);
  if (t > EYT.go) { const v = Math.min(E.v || (E.v = clamp(d / 1.75, 58, 96)), d * 6 + 6); sh.dvx = dx / (d || 1) * v; sh.dvy = dy / (d || 1) * v; }
  if (!(t > EYT.go && d < 2.5 || t > 5 || btn && t > .15)) return false;
  E.off = [sh.x - P.mx, sh.y - P.my]; E.bz = E.br = 0; sh.hnd = null; return true;
}
// where he wants to look: [yaw, pitch, fov, how quickly]
const EYH = 130.1;   // (half the height of the picture at the goal, the same as from behind: the goal's exactly as big)
function eyAim(P, x, y, z) {
  const b = S.ball, m = Math.max(1, 1.42 / (W / H)), D = Math.abs(P.gx - x), hf = Math.atan(EYH * m / D), gy = Math.atan2(CY - y, P.gx - x), db = hyp(b.x - x, b.y - y), bp = Math.atan2(BR - z, db), T = q => Math.atan2(q - z, D) - hf;
  // the goal near the top and the ball near the bottom, if there's room for both; the goal comes first
  let pit = clamp(bp + hf - .05, T(80), T(102)); if (P.tgt && P.stage !== 'aim') pit = Math.max(pit, T(P.tgt.z + 14));
  const room = Math.max(0, EYH * m * W / H - 168), off = clamp(D * Math.tan(clamp(angDiff(gy, Math.atan2(b.y - y, b.x - x)), -1, 1)) * .4, -room * .8, room * .8);
  return [gy + Math.atan2(off, D), pit, 2 * hf * 180 / Math.PI, 6];
}
function eyWant(P, x, y, z) {
  const E = P.ey, H1 = P.shooter, b = S.ball, st = P.stage, m = Math.max(1, 1.42 / (W / H)), wide = v => Math.max(v, Math.min(74, 2 * Math.atan(Math.tan(v * Math.PI / 360) * m) * 180 / Math.PI)), D = Math.abs(P.gx - x), db = hyp(b.x - x, b.y - y), gy = Math.atan2(CY - y, P.gx - x);
  if (E.r && E.r.t > 0) { const q = EYR[E.r.k].look(P, H1, E.r, (px, py, pz) => [Math.atan2(py - y, px - x), Math.atan2(pz - z, hyp(px - x, py - y))], gy); q[2] = wide(q[2]); return q; }
  if (st === 'setup') {
    const A = eyAim(P, x, y, z), k = ease((P.t - EYT.up - .1) / 1.5), q = Math.atan2(BR + E.bz * .6 - z, Math.max(6, db));
    return [gy + angDiff(gy, A[0]) * k, lerp(Math.max(q - .02, -1.4), A[1], k), lerp(wide(64), A[2], k), 12];
  }
  if (st === 'aim' || st === 'hold') { const A = eyAim(P, x, y, z); cam.pt = lerp(cam.pt || 0, st === 'hold' ? 1 : 0, .06); A[2] -= cam.pt * 1.3 + penThump(P) * .22; return A; }
  if (st === 'run') {
    const A = eyAim(P, x, y, z), k = ease(P.t / .5), nl = H1.ru && H1.ru.K.ey === 'gk'; const R1 = H1.ru; E.wt = nl ? (R1.t > R1.T - .5 ? 1 : 0) : H1.eye && !(R1 && R1.t > R1.T - .62) ? 0 : 1; const w = ease(E.w) * (nl ? R1.k === 'nolook' ? .6 : .86 : 1);
    if (db > 15) E.by = Math.atan2(b.y - y, b.x - x);
    const pb = Math.max(Math.atan2(BR - z, Math.max(db - hyp(H1.vx, H1.vy) * .07 * w, 5)) + lerp(.3, .1, w), STILL.matches ? -1 : -1.25), pg = Math.atan2(22 - z, D) - .17;
    return [gy + clamp(angDiff(gy, E.by), -.7, .7) * lerp(.35, .85, w), lerp(A[1], lerp(pg, pb, w), k), lerp(A[2], wide(lerp(50, 66, w)), k), lerp(9, 24, w)];
  }
  // it's gone: his eyes come up after it
  const f = S.now - P.kickAt, k = ease((f - .06) / .5), bx = clamp((b.x - P.gx) * P.s, -SPOT - 60, 24), tx = P.gx + bx * P.s, tz = clamp(b.z + BR, 0, 150);
  return [gy + clamp(angDiff(gy, Math.atan2(b.y - y, tx - x)), -.6, .6) * .7, lerp(Math.atan2(tz - z, Math.max(30, hyp(tx - x, b.y - y))) - .05, Math.atan2(26 - z, D), .45 * k), lerp(wide(66), Math.max(30, 2 * Math.atan(112 * m / D) * 180 / Math.PI), k), f < .05 ? 3 : 13];
}
function eyCam(P) {
  if (!P.shooter.rig) body(P.shooter, 0);
  const E = P.ey, p = P.shooter, c = GL.cam, now = S.now, first = E.at == null, dt = first ? 0 : clamp(now - E.at, 0, .05), R = scaledRig(p, p.rd || p.rig), calm1 = STILL.matches; E.at = now;
  const fx = Math.cos(p.face), fy = Math.sin(p.face), T = [R.hc[0] + R.fh[0] * 2 - p.x, R.hc[1] + R.fh[1] * 2 - p.y, R.hc[2] + R.fh[2] * 2 + 1];
  if (P.stage === 'setup') { const k = p.plw || 0; T[0] -= fx * 9 * k; T[1] -= fy * 9 * k; T[2] += 7 * k; }   // (a little back from where his head is, so there's a ball and two hands to see)
  for (let i = 0; i < 3; i++) E.h[i] += (T[i] - E.h[i]) * (first ? 1 : 1 - Math.exp(-dt * (i < 2 ? 16 : calm1 ? 6 : 11)));
  for (const i of [0, 1]) E.off[i] *= Math.exp(-7 * dt);
  const x = p.x + E.h[0] + E.off[0], y = p.y + E.h[1] + E.off[1], z = Math.max(4, E.h[2]); E.wt = 0; const [yw, pt, fv, rt] = eyWant(P, x, y, z), k = first ? 1 : 1 - Math.exp(-dt * rt);
  E.w += clamp(E.wt - E.w, -dt * 3.4, dt * 3.4); const tr = E.r && !first ? dt * (calm1 ? 2.6 : 3.8) : 9; E.yaw += clamp(angDiff(E.yaw, yw) * k, -tr, tr); E.pit += (pt - E.pit) * k; E.fov += (fv - E.fov) * (first ? 1 : 1 - Math.exp(-dt * Math.max(rt, 8)));
  const br = calm1 ? 0 : 1, sk = cam.shake && br ? eyIn(-1, 1) * cam.shake * .06 : 0, yaw = E.yaw + br * .0022 * Math.sin(now * 1.1), pit = E.pit + br * .0034 * Math.sin(now * 1.9), cp = Math.cos(pit);
  c.fov = clamp(E.fov, 13, 96); c.near = 2.5; c.updateProjectionMatrix(); c.position.set(x, z + sk, y);
  c.lookAt(x + Math.cos(yaw) * cp * 100, z + sk + Math.sin(pit) * 100, y + Math.sin(yaw) * cp * 100); c.updateMatrixWorld();
}
// ----- his bare hands and arms, close up (hands.js, modelled in Blender) -----
// Fetched only when this view's switched on; until it's there you see the ordinary player's arms. They go exactly where the arms of his skeleton go;
// how the hand's turned and the fingers are bent comes from EYHD, by what he's doing.
// [which way the fingers point (null: on from the forearm), which way the back of the hand faces: (out to his side, forward, up), how bent the fingers are, how spread, the first finger if it's different]
const EYHD = {
  rest: [null, [1, .15, .1], .42, .15], run: [null, [1, -.1, .3], .85, .05], ball: [[-.12, .6, -.75], [1, .1, .35], .3, .75], fist: [null, [.75, .75, .1], 1.5, 0], wide: [[.7, .62, .25], [.1, -.35, 1], .14, .85],
  point: [[-.05, .12, 1], [.3, -1, .1], 1.55, 0, .02], up: [[.12, .1, 1], [.45, -.9, .1], .16, .9], palms: [[.7, .72, .05], [.1, .1, -1], .3, .6], hush: [[-.16, .02, 1], [.85, .5, 0], 1.6, 0, .04],
  cheer: [[-.1, .35, .9], [.75, .75, .1], 1.5, 0], slap: [null, [.7, .35, .7], 1.5, 0], thigh: [[-.3, .75, -.55], [.25, .5, .85], .32, .4], knee: [[-.1, .35, -.9], [.25, .85, .5], .55, .55], head: [[-.45, -.1, .9], [.75, .65, .1], .25, .45], face: [[-.2, -.02, 1], [.12, 1, .06], .14, .1], gasp: [[-.05, .45, .85], [.95, .1, .1], .28, .7]
};
let eyLoad = false;
const eyFetch = () => { if (eyLoad || window.TURF_HANDS) return; eyLoad = true; const s = document.createElement('script'); s.src = 'hands.js'; s.onerror = () => { eyLoad = false; }; document.head.appendChild(s); };
if (eyeMode === 'first') eyFetch();
function buildHands() {
  const D = window.TURF_HANDS, pos = b64a(D.pos, Int16Array), nr = b64a(D.nrm, Int8Array), rg = b64a(D.r, Uint8Array), ix = b64a(D.idx, Uint16Array), si = b64a(D.si, Uint8Array), sw = b64a(D.sw, Uint8Array);
  const cols = D.reg.map(() => new THREE.Color(PAL.paperCream)), m = new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uC = { value: cols }; sh.vertexShader = 'attribute float reg;\nflat varying float vReg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvReg = reg;');
    sh.fragmentShader = `uniform vec3 uC[${cols.length}];\nflat varying float vReg;\n` + sh.fragmentShader.replace('#include <lights_pars_begin>', SOFT).replace('#include <map_fragment>', 'diffuseColor.rgb = uC[int(vReg + .5)];');
  };
  m.customProgramCacheKey = () => 'hands'; const G = GL.hd = { D, cols, hands: [], who: null };
  for (const s of [1, -1]) {   // (his right first, like the arms of the skeleton)
    const g = new THREE.BufferGeometry(), P = new Float32Array(pos.length), N = new Float32Array(nr.length), I = Array.from(ix), w = new Float32Array(sw.length);
    for (let i = 0; i < pos.length; i++) { const f = i % 3 ? 1 : s; P[i] = pos[i] / D.q * f; N[i] = nr[i] / 127 * f; }
    for (let i = 0; i < sw.length; i += 4) { const t = sw[i] + sw[i + 1] + sw[i + 2] + sw[i + 3] || 1; for (let k = 0; k < 4; k++) w[i + k] = sw[i + k] / t; }
    if (s < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('reg', new THREE.BufferAttribute(Float32Array.from(rg), 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); g.setIndex(I);
    const at = D.bones.map(b => new THREE.Vector3(b[1][0] * s, b[1][1], b[1][2])), bones = at.map(() => new THREE.Bone()), mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(new THREE.Skeleton(bones, at.map(v => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z))), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.visible = false; GL.scene.add(mesh);
    G.hands.push({ s, D, mesh, B: bones.map(b => b.matrixWorld), at, v: null });
  }
}
// what each hand's doing: [right, left]
function eyHands(P) {
  const E = P.ey, r = E.r, st = P.stage; if (r) { const h = r.t > 0 && EYR[r.k].hd ? EYR[r.k].hd(r, P.shooter) : 'rest'; return Array.isArray(h) ? h : [h, h]; }
  if (S.phase === 'goal') return ['cheer', 'cheer']; return st === 'setup' ? P.t < EYT.up + .1 ? ['ball', 'ball'] : ['rest', 'rest'] : st === 'run' || st === 'flight' ? ['run', 'run'] : ['rest', 'rest'];
}
const HDK = .31, _h1 = new THREE.Vector3(), _h2 = new THREE.Vector3(), _h3 = new THREE.Vector3(), _h4 = new THREE.Vector3(), _h5 = new THREE.Vector3(), _h6 = new THREE.Vector3(), _h7 = new THREE.Matrix4();
function syncHands() {
  const H = window.TURF_HANDS ? eyMe() : null, G0 = GL.hd; if (!H) { if (G0) for (const A of G0.hands) { A.mesh.visible = false; A.v = null; } return false; }
  if (!G0) buildHands(); const G = GL.hd, P = cam.pP, E = P.ey, hs = htOf(H) / BODY_H, k = HDK * hs, cw = GL.cam.matrixWorld, R = scaledRig(H, H.rd || H.rig), now = S.now, dt = clamp(now - (G.t == null ? now : G.t), 0, .05), K = eyHands(P); G.t = now;
  if (G.who !== H) { G.who = H; const kt = H.team.kit, sk = _col.set(H.skin).clone(), C = { skin: H.gk ? PAL.paperCream : H.skin, nail: H.gk ? PAL.paperCream : sk.lerp(new THREE.Color(PAL.paperCream), .3), sleeve: H.gk ? kt.gk : kt.shirt, cuff: H.gk ? kt.gk : kt.trim, arm: H.gk ? kt.gk : H.skin }; G.D.reg.forEach((n, i) => G.cols[i].set(C[n])); }
  // (held up in front of him, they're in front of where he's looking)
  if (S.phase !== 'goal') E.gt = now; const gt = now - (E.gt == null ? now : E.gt), free = K[0] === 'cheer' || E.r && E.r.t > 0 && !K.some(q => q === 'thigh' || q === 'knee' || q === 'slap') ? 1 : 0; E.tw = (E.tw || 0) + (free - (E.tw || 0)) * (1 - Math.exp(-9 * dt)); const tn = clamp(angDiff(H.yaw, E.yaw), -1.2, 1.2) * E.tw, tc = Math.cos(tn), ts = Math.sin(tn), hx = GL.cam.position.x, hy = GL.cam.position.z;
  const c = Math.cos(H.yaw + tn), n = Math.sin(H.yaw + tn), up = E.lift = (E.lift || 0) + ((P.stage === 'run' || P.stage === 'flight' && now - P.kickAt < .35 ? 1 : 0) - (E.lift || 0)) * (1 - Math.exp(-7 * dt));
  G.hands.forEach((A, i) => {
    A.mesh.visible = true; const s = A.s, a = R.arms[i], set = (v, q) => { const dx = q[0] - hx, dy = q[1] - hy; return v.set(hx + dx * tc - dy * ts + c * 5 * up, q[2] + 6.5 * up, hy + dx * ts + dy * tc + n * 5 * up); }, hd = set(_h3, a.hand), kd = K[i], Q = EYHD[kd] || EYHD.rest, L = R.legs[i], cp = A.cp || (A.cp = [0, 0, 0]);
    // touching something (his thighs, his knees, the grass, his face): exactly there
    const on = kd === 'thigh' ? [0, 1, 2].map(j => lerp(L.hip[j], L.knee[j], .74) + (j > 1 ? 2.4 : 0)) : kd === 'knee' ? [L.knee[0] + c * 1.6, L.knee[1] + n * 1.6, L.knee[2] + 1.8] : kd === 'slap' ? [hx + 10 * Math.cos(E.yaw) - s * 4.6 * Math.sin(E.yaw), hy + 10 * Math.sin(E.yaw) + s * 4.6 * Math.cos(E.yaw), 1.6 + (E.r.sl ? E.r.sl[i] : 0)] : kd === 'cheer' ? (_h4.set(s * 6.4, -14 + 9.5 * ease((gt - .1) / .22) - 3.4 * (win(gt, .4, .52, .13) + win(gt, .8, .92, .13) + win(gt, 1.2, 1.32, .13)), -14).applyMatrix4(cw), [_h4.x, _h4.z, _h4.y]) : kd === 'face' ? (_h4.set(s * (2 + 1.3 * (E.r.gap || 0)), -4.3, -6.6).applyMatrix4(cw), [_h4.x, _h4.z, _h4.y]) : null;
    if (on) for (let j = 0; j < 3; j++) cp[j] = on[j]; A.cw = A.v ? A.cw + ((on ? 1 : 0) - A.cw) * (1 - Math.exp(-(kd === 'cheer' ? 30 : 10) * dt)) : on ? 1 : 0; if (A.cw > .005) hd.lerp(_h4.set(cp[0], cp[2], cp[1]), A.cw);
    if (GL.cam.aspect < 1 && E.tw > .01) { hd.applyMatrix4(GL.cam.matrixWorldInverse); hd.x *= 1 - .45 * E.tw; hd.applyMatrix4(cw); }   // (a phone held upright sees less to the sides)
    // his shoulders are just out of the picture, whichever way he's looking; the elbow goes out to the side and down
    const sh = _h1.set(s * 7.8, -8.6, 2.2).applyMatrix4(cw), fa = _h4.subVectors(hd, sh), D = fa.length() || 1, sc = Math.max(1, D / (16 * hs)), l1 = FIG.uarm * hs * sc, l2 = FIG.farm * hs * sc, p1 = clamp((l1 * l1 + D * D - l2 * l2) / (2 * D), -l1, l1); fa.divideScalar(D);
    const pl = _h2.set(s * .85, -.8, .2).transformDirection(cw); pl.addScaledVector(fa, -pl.dot(fa)).normalize(); const el = pl.multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - p1 * p1))).add(sh).addScaledVector(fa, p1); fa.subVectors(hd, el).normalize();
    const W = (v, q) => v.set(c * q[1] - n * q[0] * s, q[2], n * q[1] + c * q[0] * s).normalize(), d = Q[0] ? W(_h5, Q[0]) : _h5.copy(fa); for (let j = 0; j < 6 && d.dot(fa) < .35; j++) d.addScaledVector(fa, .4).normalize();   // (a wrist only bends so far)
    if (kd === 'face') d.set(-s * .17, 1, 0).transformDirection(cw); const b = kd === 'face' ? _h6.set(s * .1, 0, -1).transformDirection(cw) : W(_h6, Q[1]), sp = K[i] === 'face' && E.r ? Q[3] + 1.1 * (E.r.gap || 0) : Q[3], T = [d.x, d.y, d.z, b.x, b.y, b.z, Q[4] != null ? Q[4] : Q[2], Q[2], Q[2] * 1.05, Q[2] * 1.1, sp], f = A.v ? 1 - Math.exp(-13 * dt) : 1, V = A.v = A.v || T.slice(); for (let j = 0; j < 11; j++) V[j] += (T[j] - V[j]) * f;
    const y = d.set(V[0], V[1], V[2]).normalize(), z = b.set(V[3], V[4], V[5]); z.addScaledVector(y, -z.dot(y)).normalize(); const x = _p.crossVectors(y, z);
    _h7.makeBasis(x, y, z).scale(_one2.setScalar(k)); _h7.setPosition(_p2.copy(hd).addScaledVector(y, 3.2 * k)); A.B[0].copy(_h7);
    for (let q = 0; q < 4; q++) { const an = G.D.splay[q] * s, cu = V[6 + q], j = 1 + q * 3; gloveBone(A, j, an, s * -(q - 1.5) * (.11 * V[10] - .03), cu * .92); gloveBone(A, j + 1, an, 0, cu * 1.12); gloveBone(A, j + 2, an, 0, cu * .7); }
    const cl = V[7]; gloveBone(A, 13, G.D.thumb * s, s * (.16 * V[10] - .1 - .42 * clamp(cl - .7, 0, 1)), cl * .45); gloveBone(A, 14, G.D.thumb * s, 0, cl * .55);
    // the arm behind it: the elbow's bony side faces away from the bend
    const wr = _p2.copy(A.at[15]).applyMatrix4(A.B[0]), po = _u4.copy(el).addScaledVector(sh, -.5).addScaledVector(hd, -.5); if (po.lengthSq() < .3) po.set(0, -1, 0); po.normalize();
    gloveArm(A.B[16], el, sh, 28, po, k); gloveArm(A.B[15], wr, el, 25, po.multiplyScalar(.45).addScaledVector(z, .7), k);
  });
  return true;
}
const _one2 = new THREE.Vector3(), _p2 = new THREE.Vector3();
// ----- what he does about it -----
// Each one: d: how long   go: what his body does (the same careful steps as hTick's: he slows down, turns by walking round, and only kneels once he's still)
// look: [yaw, pitch, fov, how quickly]; to(x, y, z): the way to look at something, gy: the way to the goal
const eyFwd = P => P.s > 0 ? 0 : Math.PI, eyHH = (p, x, f, u, w) => HH(p, [x, f, u], [-x, f, u], w), eyGasp = (Q, t, p) => { WP.gasp(Q); eyHH(p, 9, 9.5, 15); };
const eyDown = (r, H, dt, k, f) => { hStop(H, dt, 95); if (r.t < .75 || !hStill(H)) { if (r.t > .12) hUp(H, 'egasp', eyGasp); } else { r.k0 = r.k0 || r.t; finSet(H, k, false, f); } };
const eyKeep = P => [P.keeper.x, P.keeper.y, 26 + (P.keeper.jz || 0) * .5];
const EYR = {
  // ---- in it goes ----
  // both fists, three times
  fists: { d: 2.5, hd: r => 'fist', go(P, H, r, dt) { hStop(H, dt, 120); hUp(H, 'efists', (Q, t, p) => { let k = 0; [.34, .74, 1.14, 1.54].forEach((a, i) => { k += win(t, a, a + .1, .12) * (1 - .14 * i); }); eyHH(p, 5.6 + .6 * k, 10.5 + 1.5 * k, 21.5 - 6.5 * k); Q.pit += .12 * k; Q.hPit = .1 * k; }); }, look: (P, H, r, to, gy) => [gy, -.1 - .05 * Math.sin(r.t * 7.8), 58, 6] },
  // arms out, off to the fans
  wings: { d: 2.7, hd: r => 'wide', go(P, H, r, dt) { hWalk(r, H, eyFwd(P) + .72 * r.side * P.s, 178, dt, 3); if (r.t > .2) hUp(H, 'ewings', (Q, t, p) => { const o = 1.2 * Math.sin(t * 5); eyHH(p, 9.4, 12.6, 18.8 + o); }); }, look: (P, H, r) => [H.face, .05, 72, 5] },
  // up there
  sky: { d: 2.6, hd: r => 'point', go(P, H, r, dt) { hStop(H, dt, 110); if (r.t > .25) hUp(H, 'esky', (Q, t, p) => { const k = ease(t / .45); eyHH(p, 5.2, 9, lerp(18, 31, k)); r.pt = k; Q.hPit = -.3 * k; Q.pit -= .06 * k; }); }, look: (P, H, r, to, gy) => [gy, lerp(-.05, .5, ease((r.t - .4) / .6)) - .25 * ease((r.t - 2.1) / .5), 62, 5] },
  // round to the rest of them, going mad on halfway
  team: { d: 3.1, hd: r => ['fist', 'wide'], go(P, H, r, dt) {
    hWalk(r, H, eyFwd(P) + Math.PI, r.t < .2 ? 40 : r.t < 1.5 ? 110 : 0, dt, 4.4); if (r.t > .5) hUp(H, 'eteam', (Q, t, p) => { const k = [.5, .95, 1.4, 1.85, 2.3].reduce((a, q) => a + win(t, q, q + .12, .14), 0); HH(p, [6, 11, 21.5 - 6 * k], [-9, 12, 18.5]); });
    // while his back's turned they've set off; here they come
    const M = P.W ? P.W[P.shootT].men : []; if (r.t > .1 && !r.go) { r.go = true; M.forEach((p, i) => { const a = (i - (M.length - 1) / 2) / M.length; placePlayer(p, H.x - P.s * (430 + 90 * p.wj), H.y + a * 330, P.s > 0 ? 0 : Math.PI); p.free = true; p.wx = p.wy = null; p.nj = 0; p.hl = p.ev = null; p.vx = 190 * P.s; }); }
    if (r.go) M.forEach((p, i) => { const a = (i - (M.length - 1) / 2) / M.length * 2.7, R = i % 2 ? 40 : 24, d = wGo(p, H.x - P.s * R * Math.cos(a), H.y + R * Math.sin(a), 222 + 24 * p.wj, 5); p.eye = H; finSet(p, d < 70 ? 'hop' : i % 3 ? 'wings' : 'pump', true); if (d < 14) { p.faceTo = Math.atan2(H.y - p.y, H.x - p.x); wHop(p, r.t, 90); } });
  }, look: (P, H, r) => [H.face, -.03, 60, 5] },
  // a chip: what did you expect?
  shrug: { d: 2.4, hd: r => r.open > .3 ? 'palms' : 'rest', go(P, H, r, dt) { hStop(H, dt, 110); if (r.t > .2) hUp(H, 'eshrug', (Q, t, p) => { const k = win(t, .25, 1.35, .3); eyHH(p, lerp(7, 8.6, k), lerp(7, 12, k), lerp(9, 17.8, k), k); r.open = k; Q.shR = Q.shL = 1.6 * k; }); }, look: (P, H, r, to, gy) => { const q = to(...eyKeep(P)); return [q[0], q[1] - .1, 50, 4]; } },
  hush: { d: 2.6, hd: r => [r.fing > .2 ? 'hush' : 'rest', 'rest'], go(P, H, r, dt) { hStop(H, dt, 110); if (r.t > .2) hUp(H, 'ehush', (Q, t, p) => { const k = win(t, .3, 1.75, .3); HH(p, [.7, 10.4, lerp(11, 19.2, k), k], null); r.fing = k; }); }, look: (P, H, r, to) => { const q = to(...eyKeep(P)); return [q[0] + .05 * Math.sin(r.t * 1.6), q[1] - .04, 46, 4]; } },
  // a big one: down on his knees, arms up, under the lights
  lights: { d: 3.1, hd: r => r.t < .5 ? 'fist' : 'up', go(P, H, r, dt) { hStop(H, dt, 110); if (r.t < .5 || !hStill(H)) hUp(H, 'efists2', (Q, t, p) => { const k = win(t, .16, .3, .14); eyHH(p, 6, 11, 21 - 6 * k); }); else finSet(H, 'sky', false, (Q, t, p) => { eyHH(p, 8, 10.5, lerp(17, 29, ease((t - .15) / .6))); }); }, look: (P, H, r, to, gy) => { const k = ease((r.t - .75) / .8); return [gy + .5 * r.side * k, lerp(-.12, .42, k), lerp(56, 66, k), 4.5]; } },
  // ---- it hasn't ----
  // his legs go, and the keeper's celebrating right in front of him
  knees: { d: 3, hd: r => r.k0 && r.t - r.k0 > .55 ? 'thigh' : 'gasp', go(P, H, r, dt) { eyDown(r, H, dt, 'hang', (Q, t, p) => { Q.pit = lerp(Q.pit, .1, ease(t / .8)); if (t < .6) eyHH(p, 9, 9.5, 14); }); }, look: (P, H, r, to, gy) => { const q = P.res === 'save' ? to(...eyKeep(P)) : [gy, -.02], k = ease((r.t - 1.95) / .5); return [q[0], lerp(q[1] - .1, -1.12, k), lerp(54, 62, k), 4.5]; } },
  // hands on his knees, then a look up at him
  bent: { d: 2.8, hd: r => r.knees > .3 ? 'knee' : 'gasp', go(P, H, r, dt) { hStop(H, dt, 95); if (r.t > .12 && (r.t < .6 || !hStill(H))) hUp(H, 'egasp', eyGasp); else if (r.t >= .6) { hAll(H, 'ebent', (Q, t) => { const b = Math.sin(t * 3.4); Q.pit = .4 + .03 * b; Q.thR = Q.thL = Q.pit + .5; Q.knR = Q.knL = .8; Q.abR = Q.abL = .22; A3(Q, .75, .16, .25); Q.hPit = .2; }); r.knees = ease(H.fin.t / .35); } }, look: (P, H, r, to, gy) => { const q = P.res === 'save' ? to(...eyKeep(P)) : [gy, 0], k = win(r.t, .7, 1.75, .35); return [q[0], lerp(q[1] - .06, -1.3, k), 62, 5]; } },
  // down, and a fist into the grass
  thump: { d: 2.9, hd: r => r.k0 && r.t - r.k0 > .4 ? ['slap', 'thigh'] : 'gasp', go(P, H, r, dt) { eyDown(r, H, dt, 'hang', (Q, t, p) => { Q.pit += .2 * ease((t - .5) / .4); if (t < .4) eyHH(p, 9, 9.5, 14); }); if (r.k0) { const u = r.t - r.k0 - 1.05, dn = (a, d) => 1 - Math.pow(clamp((u - a) / d, 0, 1), 2); r.sl = [u < -.2 ? 13 * ease((u + .7) / .45) : u < .02 ? 13 * dn(-.2, .2) : u < .24 ? 13 * ease((u - .04) / .2) : 13 * dn(.26, .18), 0]; for (const [a, id] of [[0, 'th1'], [.43, 'th2']]) if (u > a && once(H, id)) { sfx('smack', .3); eyTurf(H, P.ey.yaw); } } }, look: (P, H, r, to, gy) => { const q = P.res === 'save' ? to(...eyKeep(P)) : [gy, -.05], k = ease((r.t - 1.1) / .4); return [q[0], lerp(q[1] - .08, -1, k), 60, 5]; } },
  // off the frame: hands to his head, staring at the very place
  frame: { d: 2.7, hd: r => r.t > .35 ? 'head' : 'gasp', go(P, H, r, dt) { hStop(H, dt, 85); if (r.t > .1) hUp(H, 'eframe', (Q, t, p) => { const k = ease(t / .5), g = ease((t - 1.5) / .5); eyHH(p, lerp(9, 6.7, k), lerp(11, 11, k), lerp(15, 22.8, k)); Q.hPit = .1 * g; }); }, look: (P, H, r, to, gy) => { const q = to(P.gx, r.py, r.pz), k = ease((r.t - 1.9) / .5); return [q[0], lerp(q[1] - .05, -.45, k), 56, 4.5]; } },
  // over or wide: he watches it all the way, covers his face, and looks through his fingers
  peek: { d: 3, hd: r => r.t > .9 ? 'face' : 'gasp', go(P, H, r, dt) { hStop(H, dt, 85); if (r.t > .1) hUp(H, r.t < .95 ? 'egasp' : 'epeek', r.t < .95 ? eyGasp : (Q, t, p) => { const o = ease((t - .8) / .35); eyHH(p, lerp(1.9, 3.1, o), 8.6, lerp(20.6, 19.9, o), 1); r.cov = ease(t / .3); r.gap = o; }); }, look: (P, H, r, to, gy) => { const b = S.ball, q = to(b.x, b.y, Math.min(b.z, 160)), k = ease((r.t - .75) / .4); return [gy + clamp(angDiff(gy, q[0]), -.5, .5) * (1 - k), lerp(clamp(q[1], -.12, .4), -.1, k), 54, 5]; } },
  // a big one gone: flat on his back
  flat: { d: 3.4, hd: r => r.k0 && r.t - r.k0 > 1.45 ? 'face' : 'gasp', go(P, H, r, dt) { eyDown(r, H, dt, 'flat', (Q, t, p) => { Q.fac = 0; }); r.gap = 0; }, look: (P, H, r, to, gy) => { const k = ease((r.t - .85) / .75); return [gy + .55 * r.side * k, lerp(-.1, .74, k) + .04 * Math.sin(r.t * 2.2) * k, lerp(54, 68, k), 6]; } },
  // or the long walk back, watching his own boots
  walk: { d: 3.4, hd: r => r.t < .6 ? 'gasp' : 'rest', go(P, H, r, dt) { if (r.t < .55) { hStop(H, dt, 85); if (r.t > .1) hUp(H, 'egasp', eyGasp); } else { hWalk(r, H, eyFwd(P) + Math.PI, WKA.v, dt, 3.4); hUp(H, 'elow', (Q, t, p) => { A3(Q, .1, .2, .3); Q.hPit = .3; Q.pit += .12; }); } }, look: (P, H, r, to, gy) => { const k = ease((r.t - .6) / .7), u = ease((r.t - 2.55) / .5); return [r.t < .5 ? gy : H.face, lerp(lerp(-.06, -1.08, k), -.12, u), lerp(56, lerp(68, 50, u), k), 4.5]; } }
};
const eyTurf = (p, a) => { for (let i = 0; i < 6; i++) PARTS.push({ kind: 'bit', x: GL.cam.position.x + 11 * Math.cos(a) - 4 * Math.sin(a), y: GL.cam.position.z + 11 * Math.sin(a) + 4 * Math.cos(a), z: 2, vx: eyIn(-45, 45), vy: eyIn(-45, 45), vz: eyIn(50, 110), life: .5, c: i % 2 ? PAL.turfShadow : PAL.turfStripe, s: 1.4 }); };
const EY_GOAL = ['fists', 'wings', 'sky', 'team'], EY_CHIP = ['shrug', 'hush'], EY_BIG = ['lights', 'team', 'lights'], EY_SAVE = ['knees', 'bent', 'thump', 'knees'], EY_OFF = ['peek', 'peek', 'knees'], EY_LOST = ['flat', 'walk'];
// one after every kick but the last (the endings have that), and never the same one twice running
function eyPick(P) {
  if (P.match || pensWinner(P.kicks) >= 0) return; const w = P.res === 'miss' ? penWhy() : '', b = S.ball;
  const [n, A] = P.res === 'goal' ? P.crit ? ['eb', EY_BIG] : P.chip ? ['ec', EY_CHIP] : ['eg', EY_GOAL] : P.crit ? ['el', EY_LOST] : P.res === 'save' ? ['es', EY_SAVE] : w === 'POST!' || w === 'BAR!' ? ['ef', ['frame', 'frame', 'knees']] : ['eo', EY_OFF];
  let k = eyDeal(n, A); for (let i = 0; i < 4 && k === S.eyLast; i++) k = eyDeal(n, A);
  eyReact(P, k);
}
function eyReact(P, k) {
  const b = S.ball, H = P.shooter, fr = b.frameAt >= P.kickAt; S.eyLast = k; H.hl = H.ev = H.act = null; H.armsUp = false; H.free = true;
  P.ey.r = { k, t: -(P.res === 'goal' ? .22 : .4), f: null, side: P.sd > 0 ? 1 : -1, over: false, out: 0, py: fr ? (b.frameZ > GH - 9 ? clamp(b.y, CY - GW / 2, CY + GW / 2) : CY + Math.sign(b.y - CY) * GW / 2) : CY, pz: fr ? Math.min(GH, b.frameZ || 30) : 30 };
}
function eyTick(P, dt) {
  const r = P.ey.r, H = P.shooter, A = EYR[r.k]; r.t += dt; wHands(H); if (H.fin) H.fin.t += dt; H.sprinting = false; H.eye = null;
  if (r.t <= 0) hStop(H, dt, 100); else A.go(P, H, r, dt);
  const s = hyp(H.vx, H.vy); H.wk = s < 52 ? WKA.s : null; if (r.f != null) H.faceTo = H.face + clamp(angDiff(H.face, r.f), -.45, .45); else H.faceTo = H.face;
  if (r.knees && H.rig) H.hnd = H.rig.legs.map(L => [L.knee[0] + 2 * Math.cos(H.face), L.knee[1] + 2 * Math.sin(H.face), L.knee[2] + 3, r.knees]);
  if (!r.out && (r.over || r.t > A.d)) { r.over = false; r.out = .24; wipe(); $('hint').classList.add('off'); }
  if (r.out) { r.over = false; r.out -= dt; if (r.out <= 0) r.done = true; }
}
// how much of the picture is that view: all of it till your kick's settled, then it swings back up to the usual one
function penView() {
  if (cam.fix) return 0;
  if ((S.phase === 'pens' || S.phase === 'full') && S.pens && S.pens.end) { cam.pP = S.pens; return cam.pw = 1; }
  const P = penMine() || (S.phase === 'pens' && S.pens && (S.pens.fp || S.pens.cut) && S.pens.stage !== 'done' ? S.pens : null); if (P) { cam.pP = P; cam.ph = S.now + 9; return cam.pw = 1; }
  if (S.phase === 'pens' || !cam.pw || !cam.pP || !cam.pP.match || !['play', 'goal', 'restart'].includes(S.phase)) return cam.pw = 0;
  return cam.pw = clamp(1 - (S.now - cam.ph) / (cam.pd || .8), 0, 1);
}
// a big kick: everything outside a ring round the middle goes dark, and it tightens with every heartbeat
const STILL = matchMedia('(prefers-reduced-motion: reduce)');
function drawPressure() {
  const P = penP(); if (!P || !P.crit || P.cut && P.cut.on || S.demo || !(P.humanShoots || P.humanKeeps)) return;
  P.ir = lerp(P.ir || 0, ['aim', 'hold', 'run', 'wait', 'go'].includes(P.stage) ? 1 : 0, .09); if (P.ir < .01 || replayOn()) return;
  const th = STILL.matches ? 0 : penThump(P), k = lerp(.8, P.humanKeeps ? .55 : .47, P.ir) - .03 * th;
  ctx.save(); ctx.fillStyle = PAL.inkDark;
  for (const [g, a] of [[0, .4], [.055, .45], [.11, .55]]) { ctx.globalAlpha = a * P.ir; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.ellipse(W / 2, H / 2, W * (k + g), H * (k + g), 0, 0, TAU); ctx.fill('evenodd'); }
  ctx.restore();
}
function drawPenTarget() {
  const P = penMine(); if (!P || !['aim', 'hold', 'run'].includes(P.stage)) return;
  const G = P.tgt, b = S.ball, z = P.chip ? PEN.low : G.z, [x, y] = scr(P.gx, G.y, z), r = Math.abs(scr(P.gx, G.y + 8, z)[0] - x) * (1 + .16 * penThump(P)), al = P.stage === 'run' ? 1 - ease(P.t / .35) * .55 : P.seen;
  // red: it'd hit the frame or miss
  const bad = Math.abs(G.y - CY) > GW / 2 - BR - 2 || z > GH - BR - 2, col = bad ? PAL.kitVermilion : PAL.ochreGold;
  ctx.save(); ctx.globalAlpha = al; ctx.lineJoin = 'round';
  if (P.stage !== 'run') {   // a flat arrow on the grass from the ball towards it
    const a = Math.atan2(G.y - b.y, P.gx - b.x), c = Math.cos(a), n = Math.sin(a), q = (u, v) => scr(b.x + c * u - n * v, b.y + n * u + c * v, .6), pts = [q(16, -2.2), q(66, -2.2), q(66, -6.5), q(88, 0), q(66, 6.5), q(66, 2.2), q(16, 2.2)];
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.lineWidth = 4; ctx.strokeStyle = PAL.inkDark; ctx.stroke(); ctx.fillStyle = col; ctx.fill();
  }
  const disc = (k, c) => { ctx.beginPath(); ctx.arc(x, y, r * k, 0, TAU); ctx.fillStyle = c; ctx.fill(); };
  if (P.stage === 'aim') {   // round the outside: how long you've got
    const q = clamp(1 - P.t / P.L.time, 0, 1); disc(1.62, PAL.inkDark); ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r * 1.5, -Math.PI / 2, -Math.PI / 2 + TAU * q); ctx.closePath(); ctx.fillStyle = q < .3 ? PAL.kitVermilion : PAL.paperCream; ctx.fill();
  }
  disc(1.16, PAL.inkDark); disc(1, col); disc(.68, PAL.paperCream); disc(.36, PAL.inkDark);
  ctx.restore();
}
function updatePensHud() {
  const P = S.pens; if (!P) return;
  $('pdots').innerHTML = [0, 1].map(ti => { const ks = P.kicks[ti], n = Math.max(5, ks.length); let s = ''; for (let i = 0; i < n; i++) s += `<i class="${ks[i] === undefined ? '' : ks[i] ? 'g' : 'x'}"></i>`; return `<div class="pr"><b>${esc(S.teams[ti].d.c)}</b>${s}</div>`; }).join('');
}

// ---------- drawing (3D, three.js) ----------
// Game space: x along the pitch, y across it, z up. In three.js that is (x, z, y): y is up.
const GL = { r: null, scene: null, cam: null, sun: null, flags: [], redraw: [], ring: null, ball: null, parts: null, models: new Map(), lastBall: null };
const CAM3 = { fov: 34, el: 52 * Math.PI / 180, vw: 1150, vh: 740 };
// the camera settings: how much of the pitch is in view (vw x vh), how steeply it looks down (el), how far it leans ahead of the
// ball towards the goal the team on the ball is attacking (ahead), how far it reads the ball's run (lead), and the power-shot zoom
const CAMS = {
  broadcast: { name: 'Broadcast', desc: 'The standard view, high up behind the touchline.', el: 52, vw: 1150, vh: 740, ahead: 60, lead: .12, zoom: .66 },
  tele: { name: 'Tele', desc: 'Like a TV broadcast: lower and from further away, with a long lens that keeps the pitch flat and easy to read.', el: 29, fov: 20, vw: 1250, vh: 620, ahead: 90, lead: .12, zoom: .74 },
  close: { name: 'Close', desc: 'Lower and closer, like a TV close-up. Bigger players, and it runs with play towards goal.', el: 43, vw: 760, vh: 470, ahead: 230, lead: .2, zoom: .88, wind: 1 },
  wide: { name: 'Wide', desc: 'Higher and further back. See more of the pitch, the space and the runs.', el: 60, vw: 1650, vh: 1060, ahead: 130, lead: .12, zoom: .62 }
};
let camMode = 'broadcast';
try { const m = localStorage.getItem('jl-cam'); if (CAMS[m]) camMode = m; } catch (e) {}
const camSet = () => CAMS[S.phase === 'pens' ? 'broadcast' : camMode];
function camDistFor(c) { const tv = Math.tan((c.fov || 34) * Math.PI / 360), dh = c.vh / 2 / tv; return Math.max(Math.min(c.vw / 2 / (tv * W / H), dh * (TCH.on && W < H ? 2 : 1.35)), dh); }
// a new camera choice takes effect at once (from the pause menu too)
function setCamMode(m) {
  if (!CAMS[m]) return; camMode = m;
  try { localStorage.setItem('jl-cam', m); } catch (e) {}
  const C = camSet(); CAM3.el = C.el * Math.PI / 180; CAM3.fov = C.fov || 34; cam.d = null; cam.lean = 0; cam.snap = true;
}
const UPV = new THREE.Vector3(0, 1, 0), ZV = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3(), _eu = new THREE.Euler();
const BL = new THREE.Vector3(), BU = new THREE.Vector3(), BF = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _col = new THREE.Color();
const DUM = new THREE.Object3D(), _bu = new THREE.Vector3();
const g3 = (a, out) => out.set(a[0], a[2], a[1]);
const MATS = {};
function mat(c, kind) {
  const k = (kind || 's') + c; if (MATS[k]) return MATS[k];
  return (MATS[k] = kind === 'l' ? new THREE.MeshLambertMaterial({ color: c }) : new THREE.MeshStandardMaterial({ color: c, roughness: .82, metalness: 0 }));
}
function texOf(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = GL.r ? Math.min(8, GL.r.capabilities.getMaxAnisotropy()) : 1; return t; }
// How sharp the 3D picture is. A big window starts a bit softer, and if the computer still can't keep up it goes down a step at a time.
// If a step didn't make it clearly quicker, the picture isn't what's slow: it goes back up and stays there. Only the look changes.
const SHARP = { k: [1, .82, .66], i: 0, t: 0, n: 0, wait: 3, slow: 0, was: 0, stop: false };
const sharpness = () => Math.max(.7, Math.min(DPR, 1.6, Math.sqrt(3e6 / Math.max(1, W * H))) * SHARP.k[SHARP.i]);
function sharpTick(ms) {
  const Q = SHARP; if (Q.stop || S.paused || document.hidden || ms > 250) { Q.t = Q.n = 0; return; }
  if (Q.wait > 0) { Q.wait -= ms / 1000; return; }
  Q.t += ms; Q.n++; if (Q.t < 1500) return;
  const av = Q.t / Q.n; Q.t = Q.n = 0;
  if (Q.was) {                                                     // just went down a step: was it worth it?
    if (av > Q.was * .9) { Q.i--; Q.stop = true; resize(); return; }
    Q.was = 0;
  }
  if (av < 22) { Q.slow = 0; return; }
  if (++Q.slow < 2 || Q.i === Q.k.length - 1) return;               // (slow for three seconds, not just a hiccup)
  Q.slow = 0; Q.was = av; Q.i++;
  Q.wait = .5; resize();
}
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  if (GL.r) { GL.r.setPixelRatio(sharpness()); GL.r.setSize(W, H, false); GL.cam.aspect = W / H; GL.cam.updateProjectionMatrix(); }
}
addEventListener('resize', () => { resize(); if (TCH.on) touchDrop(); });

const SHM = matchMedia('(pointer: coarse)').matches ? 1024 : 2048;   // (shadows: a phone gets a smaller map)
function build3D() {
  const r = GL.r = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__test });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const sc = GL.scene = new THREE.Scene(); sc.background = new THREE.Color(PAL.sky);
  GL.cam = new THREE.PerspectiveCamera(CAM3.fov, W / H, 20, 7000);
  sc.add(new THREE.HemisphereLight(PAL.paperCream, PAL.turfBase, 1.9));
  const sun = GL.sun = new THREE.DirectionalLight(PAL.paperCream, 1.9);
  sun.position.set(CX - 520, 1300, CY - 640); sun.target.position.set(CX, 0, CY); sc.add(sun, sun.target);
  // the shadow map follows the camera round the big pitch; these let it move in whole shadow-map texels so edges don't crawl
  GL.sunOff = new THREE.Vector3(-520, 1300, -640);
  const sf = GL.sunOff.clone().negate().normalize(); GL.sunR = new THREE.Vector3().crossVectors(sf, UPV).normalize(); GL.sunU = new THREE.Vector3().crossVectors(GL.sunR, sf).normalize();
  sun.castShadow = true; const sh = sun.shadow; sh.mapSize.set(SHM, SHM);
  Object.assign(sh.camera, { left: -1150, right: 1150, top: 900, bottom: -900, near: 200, far: 3600 }); sh.camera.updateProjectionMatrix();
  sh.bias = -.0004; sh.normalBias = .6; sh.radius = 3;
  buildGround(); buildLines(); buildGoal(0, 1); buildGoal(PW, -1); buildFlags(); buildBoards(); buildStadium();
  GL.ball = makeBall(); sc.add(GL.ball); buildBallBoys();
  buildRing(); buildParts();
  mergeStatic(); paintTitle();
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
  for (let i = 0; i < 20; i++) gplane(i * sw, PH + 100, i * sw + sw, PH + 1500, mat(i % 2 ? PAL.turfBase : PAL.turfStripe, 'l'), 0).layers.set(2);   // (more of it for the title on an upright phone, see placeCam)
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
  const t0 = GL.scene.children.length;
  const cream = mat(PAL.paperCream), bx = gx - d * GD, y1 = CY - GW / 2, y2 = CY + GW / 2, bh = GH * .78;
  tube([gx, y1, 0], [gx, y1, GH + 1.7], 1.7, cream, 12); tube([gx, y2, 0], [gx, y2, GH + 1.7], 1.7, cream, 12); tube([gx, y1, GH], [gx, y2, GH], 1.7, cream, 12);
  for (const [a, b] of [[[gx, y1, 0], [bx, y1, 0]], [[gx, y2, 0], [bx, y2, 0]], [[bx, y1, 0], [bx, y2, 0]], [[bx, y1, 0], [bx, y1, bh]], [[bx, y2, 0], [bx, y2, bh]],
    [[bx, y1, bh], [bx, y2, bh]], [[gx, y1, GH], [bx, y1, bh]], [[gx, y2, GH], [bx, y2, bh]]]) tube(a, b, .7, cream, 6);
  for (const o of GL.scene.children.slice(t0)) o.userData.goalTube = true;
  const G = netMake(gx, d), grp = new THREE.Group(); G.grp = grp; GL.scene.add(grp);
  for (const o of GL.scene.children.slice()) if (o.userData.goalTube) grp.add(o);
  grp.add(G.line);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(GD, GW), new THREE.MeshBasicMaterial({ color: PAL.inkDark, transparent: true, opacity: .16, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.set((gx + bx) / 2, .5, CY); GL.scene.add(shade);
}
function buildFlags() {
  const fm = new THREE.MeshStandardMaterial({ color: PAL.ochreGold, roughness: .8, side: THREE.DoubleSide });
  for (const [x, y] of [[0, 0], [PW, 0], [0, PH], [PW, PH]]) {
    tube([x, y, 0], [x, y, 42], .8, mat(PAL.paperCream), 8);
    const piv = new THREE.Group(); piv.position.set(x, 37.5, y);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(13, 8.5), fm); f.position.x = 6.5; f.castShadow = true; piv.add(f); f.userData.dyn = true;
    GL.scene.add(piv); GL.flags.push({ piv, x });
  }
}
const ADS = ['TURF 11', 'KICK OFF', 'FRESH CUT', 'TURF 11', 'FULL TIME', 'MIND THE GRASS'];
const ADC = [[PAL.inkDark, PAL.ochreGold], [PAL.ochreGold, PAL.inkDark], [PAL.inkDark, PAL.paperCream], [PAL.paperCream, PAL.inkDark], [PAL.ochreGold, PAL.inkDark], [PAL.inkDark, PAL.ochreGold]];   // (board, letters)
function buildBoards() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 768;
  const draw = () => { const g = c.getContext('2d'); g.font = '112px "Turf 11", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; ADS.forEach((t, i) => { g.fillStyle = ADC[i][0]; g.fillRect(0, i * 128, 1024, 128); g.fillStyle = ADC[i][1]; g.fillText(t, 512, i * 128 + 103, 960); }); };
  draw(); const tex = texOf(c); GL.redraw.push(() => { draw(); tex.needsUpdate = true; });
  const adMat = new THREE.MeshBasicMaterial({ map: tex }), ink = mat(PAL.inkDark), t0 = GL.scene.children.length;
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
  for (const o of GL.scene.children.slice(t0)) if (o.position.z > PH + 70) o.layers.set(1);
}
// merge static meshes that share a material into one mesh each (far fewer draw calls)
function mergeStatic() {
  const groups = new Map();
  for (const o of GL.scene.children.slice()) {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.userData.dyn) continue;
    const key = o.material.uuid + '|' + o.castShadow + '|' + o.receiveShadow + '|' + o.layers.mask;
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
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.layers.mask = list[0].layers.mask;
    for (const o of list) GL.scene.remove(o);
    GL.scene.add(m);
  }
}
// ----- the stadium: stepped terraces of concrete, rows of seats, a front barrier, walls, canopies over the back rows, floodlights,
// and the crowd: thousands of fans, each block of them drawn in one go and moved about in the vertex shader. Three versions of the same fan:
// far (a few boxes), near (arms, legs, hats, scarves) and star (a proper face and hands: the 60 nearest to a close-up, see starSet).
const TER = { D: 22, H: 14, h0: 16, seat: 17 };
// the stands: along x (the two sides) or along y (the two ends); front edge, which way is back, extent, rows, roof
const STANDS = [
  { ax: 'x', front: -118, sg: -1, a0: -392, a1: PW + 392, rows: 13, roof: true, cls: 'side' },
  { ax: 'x', front: PH + 118, sg: 1, a0: -392, a1: PW + 392, rows: 8, roof: false, cls: 'side', near: true },   // the camera side: lower, no roof
  { ax: 'y', front: -130, sg: -1, a0: -114, a1: PH + 114, rows: 12, roof: true, cls: 'endL' },
  { ax: 'y', front: PW + 130, sg: 1, a0: -114, a1: PH + 114, rows: 12, roof: true, cls: 'endR' }
];
// a point in a stand's own terms (along, depth back from the front) in game x, y
const stPt = (st, a, d) => st.ax === 'x' ? [a, st.front + st.sg * d] : [st.front + st.sg * d, a];
function sBox(st, a0, a1, d0, d1, z0, z1, m) {
  const [x0, y0] = stPt(st, a0, d0), [x1, y1] = stPt(st, a1, d1);
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), z1 - z0, Math.abs(y1 - y0)), b = new THREE.Mesh(g, m);
  b.position.set((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2); GL.scene.add(b); return b;
}
const CDATA = window.TURF_CROWD || {}, crnd = seeded(Date.now() >>> 0), crn = (a, b) => a + crnd() * (b - a);   // (the crowd's own dice, so nothing it does can change a match)
// what the shader's told. Pairs are team 0, team 1
const V4 = () => ({ value: new THREE.Vector4() });
const FANU = { uTime: { value: 0 }, uBeat: { value: 0 }, uHit: { value: new THREE.Vector4(0, 0, 0, 1) }, uMoodA: V4(), uMoodB: V4(), uMoodC: V4(), uMoodD: V4(), uWave: V4(), uStar: { value: new THREE.Vector4(0, 0, 0, 1) }, uUnder: V4(), uFill: { value: .1 }, uBall: { value: new THREE.Vector2() }, uNat: { value: 0 }, uFlagA: { value: null }, uFlagB: { value: null }, uWall: { value: new THREE.Vector4(0, 1, 0, 0) } };   // (the last four are for the cups: the teams' real flags on the sticks, and how far the wall of cards is up, half of how long it is and its middle)
// how they feel, each from 0 to 1, for each team (rise: for each end), and t...: how many seconds more of it
const MOODS = { cheer: [5, 1.2], heads: [6, 2.2], rise: [4, 1.4], nerve: [3, 2], angry: [4, 1.6], clap: [5, 2], sing: [3, 1.5] };
const CROWD = { stands: [], n: 0, t: 0, m: {}, tm: {}, gone: [0, 0], beat: 0, bpm: 112, wave: 0, waveX: 0, tifo: 0, tTifo: 0, cards: 0, ban: [0, 0], auto: 0 };
for (const k in MOODS) { CROWD.m[k] = [0, 0]; CROWD.tm[k] = [0, 0]; }
const LEAVE = .008;     // how quickly they get up and go (the share of them, each second)
const FAN_GLSL = `
uniform float uTime, uBeat; uniform vec4 uHit, uMoodA, uMoodB, uMoodC, uMoodD, uWave, uStar, uUnder, uWall; uniform vec2 uBall;
attribute vec4 aInfo; attribute vec4 aTwo; attribute vec2 aP; attribute vec4 cA; attribute vec4 cB; attribute vec4 cC; attribute vec4 cD; attribute vec4 cE;
varying vec3 vFan;
// aInfo: x = who they support (0 / 1 a team, 2 neither, 3 a steward), y = where along the ground (0 one end .. 1 the other), z = phase, w = seed
// aTwo: x = the friend next to him (-1 / 1: which side, 0 none), y = how far to the aisle, z = where round the ground, w = what he's got on (see FB)
// aP: which part of him this is, and which side   cA shirt, cB skin, cC hair, cD legs, cE the team's second colour
#define FB(b) (mod(floor(aTwo.w / b + .001), 2.) > .5)
#define TM(v) (t0 * v.x + t1 * v.y + nu * max(v.x, v.y))
float gUp, gCheer, gHeads, gRise, gNerve, gAngry, gClap, gSing, gHit, gWave, gP, g1, g2, g3, g4, gPr, fY, fX, fZ, fPit, fYaw, fHp, fHy, fHide, fTw;
vec3 rx(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 ry(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
vec3 rz(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
void fanPose() {
  float aff = aInfo.x, sd = aInfo.w, T = uTime;
  float t0 = 1. - step(.5, aff), t1 = step(.5, aff) * (1. - step(1.5, aff)), nu = step(1.5, aff) * (1. - step(2.5, aff)) * step(.62, fract(sd * 3.3)), st = step(2.5, aff);
  gP = aInfo.z * 6.2832; gPr = aTwo.x; g1 = fract(sd * 13.7); g2 = fract(sd * 29.3); g3 = fract(sd * 47.1); g4 = fract(sd * 61.7);
  gCheer = TM(uMoodA.xy) * step(.07, sd); float o = 1. - gCheer;
  gHeads = TM(uMoodA.zw) * step(.14, fract(sd * 5.3)) * o; gNerve = TM(uMoodB.zw) * step(.2, fract(sd * 11.7)) * o; gAngry = TM(uMoodC.xy) * step(.3, fract(sd * 9.1)) * o;
  gClap = TM(uMoodC.zw) * step(.2, fract(sd * 6.7)) * o; gSing = (t0 * uMoodD.x + t1 * uMoodD.y) * step(.16, fract(sd * 8.3)) * o;
  gRise = (uMoodB.x * (1. - smoothstep(.04, .42, aInfo.y)) + uMoodB.y * smoothstep(.58, .96, aInfo.y)) * step(.3, sd) * (1. - st);
  float wd = abs(fract(aTwo.z - uWave.x + .5) - .5); gWave = uWave.y * (1. - smoothstep(.012, .04, wd)) * step(.1, sd) * (1. - st);
  float hd = distance(instanceMatrix[3].xz, uHit.xy); gHit = uHit.z * (1. - smoothstep(uHit.w * .3, uHit.w, hd)) * step(.15, sd);   // a ball landing among them: the nearest get up and reach for it
  float always = max(step(.95, sd), st);
  gUp = clamp(max(max(max(max(always, gRise), max(gCheer, gHeads * step(g2, .62))), max(max(gAngry, gSing), max(gHit, gWave))), max(gNerve * step(.35, g3), gClap * step(.45, g3))), 0., 1.);
  float jp = gPr != 0. ? max(0., sin(T * 8. + gP)) : max(0., sin(T * (6.5 + 2. * sd) + gP)), big = (g1 < .34 || gPr != 0.) ? 1. : g1 < .7 ? .5 : .15;
  fY = mix(-9., 0., gUp) + gCheer * jp * 5.5 * big + gSing * abs(sin(3.1416 * uBeat)) * 4. * step(g1, .62) + gWave * 1.5;
  fX = step(.72, fract(sd * 7.31)) * sin(T * (.6 + sd) + gP) * .7; fZ = 0.; fHide = 0.; fTw = 0.;
  fPit = .06 + gHeads * (g2 > .62 ? .42 : g2 > .42 ? .08 : -.04) + gNerve * .1 + gAngry * .1 - gCheer * .06 + gSing * .05 * sin(3.1416 * uBeat);
  fYaw = 0.; fHp = gHeads * (g2 > .62 ? .5 : g2 > .42 ? 0. : .22) + gNerve * .08 - gCheer * .16 - gWave * .1 + .05 * sin(T * .7 + gP);
  vec2 f = normalize(instanceMatrix[2].xz), l = normalize(instanceMatrix[0].xz), d = normalize(uBall - instanceMatrix[3].xz + vec2(.01));
  fHy = clamp(atan(dot(d, l), dot(d, f)), -.85, .85) * uStar.w * (1. - .8 * gHeads) * (1. - .6 * gCheer) + .16 * sin(T * .45 + gP * 3.) + gHeads * step(g2, .42) * .22 * sin(T * 2.4 + gP);
  if (gPr != 0.) { float h = max(gCheer, gHeads * step(.7, g2)); fX += gPr * 3.7 * h; fYaw += gPr * .62 * h; fHy = mix(fHy, -gPr * .5, h); fHp *= 1. - .6 * h; }
  // going home: along the row to the aisle, then up the steps
  float gn = t0 * uMoodD.z + t1 * uMoodD.w, th = .04 + fract(sd * 19.3) * 1.6, w = (gn - th) / ${LEAVE};
  if (w > 0. && st < .5) { float D = abs(aTwo.y), s = sign(aTwo.y), a = min(D, w * 34.), b = max(0., w - D / 34.); float q = smoothstep(0., .5, w); gCheer = gHeads = gNerve = gAngry = gClap = gSing = gRise = 0.; gUp = q; fY = mix(-9., 0., q) + abs(sin(w * 7.)) * .8 + b * 17.8; fZ = -b * 28.; fX = s * a; fYaw = b > 0. ? 3.14 : s * 1.5 * q; fHp = .3; fHy = 0.; fPit = .12; if (b > 3.) fHide = 1.; }
  if (uUnder.z > .5 && (instanceMatrix[3].x - uUnder.x) * uUnder.y > 0. && abs(instanceMatrix[3].z - uUnder.w) < 428.) fHide = 1.;   // (he's under the tifo)
  if (uWall.x > (instanceMatrix[3].x - uWall.z + uWall.y) / (2. * uWall.y) * .45 + .2 && instanceMatrix[3].z < -110. && abs(instanceMatrix[3].x - uWall.z) < uWall.y) fHide = 1.;   // (he's behind the wall of cards)
  #ifndef FAN_STAR
  if (uStar.z > 0. && distance(instanceMatrix[3].xz, uStar.xy) < uStar.z) fHide = 1.;   // (he's one of the star fans just now)
  #endif
}
// where a hand is, from his feet: s is 1 or -1, the side it's on. The later ones win
vec3 fanHand(float s) {
  float T = uTime, k = sin(T * 2.1 + gP), q = sin(T * 7. + gP), bt = abs(sin(3.1416 * uBeat));
  vec3 lap = mix(vec3(s * 4.3, 19.2, 7.4), vec3(s * 7.6, 17.4, 1.6), gUp);
  vec3 r = g4 < .28 ? vec3(-s * 2.4, 24.4 + s * .8, 6.2) : g4 < .4 ? (s > 0. ? vec3(1.4, 31.4, 5.4) : vec3(1.2, 23.4, 6.4)) : lap; r.y += .3 * k;
  if (FB(16.) && s < 0.) r = vec3(-4., 25.5 + 5. * smoothstep(.93, 1., sin(T * .5 + gP)), 7.6);
  if (FB(512.) && s > 0.) r = vec3(6.8, 31., 5.);
  r = mix(r, vec3(s * (.8 + 3.4 * abs(sin(T * 9. + gP))), 28., 8.6), gClap);
  if (gSing > 0.) r = mix(r, FB(256.) ? vec3(s * 11.2, 40. + s * 1.4 * sin(3.1416 * uBeat), 2.) : g1 < .6 ? vec3(s * (.8 + 6.5 * bt), 41.5, 3.) : (s > 0. ? vec3(7., 33. + 8. * bt, 5.) : vec3(-6., 23., 6.)), gSing);
  if (gRise > 0.) r = mix(r, g3 < .35 ? vec3(s * 1.1, 32., 6.4) : g3 < .6 ? vec3(s * 9.5, 25.5 + k, 7.5) : g3 < .75 ? vec3(s * 9., 36. + q, 5.) : r, gRise);
  if (gNerve > 0.) r = mix(r, g3 < .27 ? (s > 0. ? vec3(.9, 33.4 + .35 * sin(T * 14. + gP), 5.9) : vec3(1.4, 25., 6.6)) : g3 < .52 ? vec3(s * .9, 31.2, 7.) : g3 < .7 ? vec3(s * 2., 36.2 + .8 * step(.4, sin(T * .9 + gP)), 5.9) : g3 < .87 ? vec3(s * 2.9, 38.4, -2.6) : vec3(-s * 2.4, 24.6 + s * .8, 6.2), gNerve);
  if (gAngry > 0.) r = mix(r, g2 < .36 ? vec3(s * 2.9, 33.6, 6.8) : g2 < .7 ? (s > 0. ? vec3(9., 35. + 4. * q, 9.) : vec3(-7., 18., 1.)) : vec3(s * 12., 29. + 2. * q, 7.), gAngry);
  if (gHeads > 0.) r = mix(r, (gPr != 0. && g2 > .7) ? vec3(gPr * (s * gPr > 0. ? 9. : 7.5), s * gPr > 0. ? 30.5 : 26., s * gPr > 0. ? -3. : 5.5) : g2 < .42 ? vec3(s * 3.4, 40.4, .6) : g2 < .62 ? vec3(s * 12.5, 26.5 + 1.5 * q * step(.5, fract(T * .3 + g3)), 7.) : g2 < .84 ? vec3(s * 2., 35.8, 5.6) : vec3(s * 6.8, 18.6, .6), gHeads);
  r = mix(r, vec3(s * 6., 42.5, 1.), gWave); r = mix(r, vec3(s * (4. + 3. * g3), 40.5, 5.), gHit);
  if (gCheer > 0.) {
    vec3 c = g1 < .34 ? vec3(s * 11., 41.5 + 1.5 * q, 1.) : g1 < .5 ? (s > 0. ? vec3(6.6, 32. + 9. * abs(q), 4.5) : vec3(-6., 26., 6.5)) : g1 < .64 ? vec3(s * (1. + 5. * abs(q)), 41.8, 3.) : g1 < .8 ? vec3(s * 12.4, 33. + 3. * q, 5.) : g1 < .9 ? vec3(s * 2.9, 33.8, 6.6) : vec3(s * 3.4, 40.4 , .8);
    if (gPr != 0.) c = s * gPr > 0. ? vec3(gPr * 9.5, 30., -3.4) : vec3(gPr * 8.2, 27., 5.5);
    else if (FB(256.)) c = s > 0. ? vec3(4.5 + 2.4 * cos(T * 9. + gP), 42., 2.4 * sin(T * 9. + gP)) : c;
    r = mix(r, c, gCheer);
  }
  if (FB(8.) && s > 0. && gPr == 0.) r = mix(r, vec3(2.6, 37.4 + .3 * k, 10.), max(max(gCheer, gSing), gNerve));   // filming it
  if (FB(512.) && s > 0.) r = mix(r, vec3(6.8, 34., 5.), max(gCheer, gSing));
  return r;
}
void limb(vec3 S, inout vec3 H, float len, vec3 pole, out vec3 E, out vec3 hinge) {
  vec3 d = H - S; float L = max(length(d), .01); vec3 n = d / L; L = min(L, 1.985 * len); H = S + n * L;
  vec3 p = pole - n * dot(pole, n); p /= max(length(p), .001); E = S + n * L * .5 + p * sqrt(max(len * len - L * L * .25, 0.)); hinge = cross(n, p);
}
vec3 FP, FN;
void onLimb(vec3 A, vec3 B, vec3 hinge, vec3 p, vec3 n) { vec3 d = normalize(B - A), v = cross(hinge, d); FP = mix(A, B, p.y) + hinge * p.x + v * p.z; FN = hinge * n.x + v * n.z + d * n.y; }
vec3 toLin(vec3 c) { return c * (c * (c * .305306 + .682171) + .012523); }
void fanVert(vec3 p, vec3 n) {
  fanPose(); int k = int(aP.x + .5); float s = aP.y; vec3 c = cA.rgb, hc = vec3(0., 35.4, .3); FP = p; FN = n; bool show = true, body = true, hdp = false;
  bool cloth = FB(256.) && (gSing > .4 || gCheer > .4 && gPr == 0.);
  if (k == 1 || k == 2 || k == 3) {
    vec3 S = vec3(s * 2.9, 16. + fY, 0.), F = vec3(s * 3.1, max(fY, 0.) + .9, mix(6.5, .3, gUp)), E, h; limb(S, F, 7.9, vec3(s * .1, .1, 1.), E, h);
    if (k == 1) onLimb(S, E, h, p, n); else if (k == 2) onLimb(E, F, h, p, n); else FP = F + p; c = k == 3 ? vec3(.93, .93, .92) * step(.5, g4) + .13 : cD.rgb; body = false;
  } else if (k == 23) { FP.y = p.y + max(fY, -9.); c = cD.rgb; body = false; }
  else if (k == 4 || k == 5 || k == 6 || k == 22 || k == 19 || k == 20) {
    vec3 S = vec3(s * 6.4, 28.6, 0.), F = fanHand(s), E, h; limb(S, F, 7.3, vec3(s, -.62, -.25), E, h);
    if (k == 4) onLimb(S, E, h, p, n); else if (k == 5) { onLimb(E, F, h, p, n); c = FB(128.) ? c : cB.rgb; } else if (k == 22) onLimb(S, F, normalize(cross(F - S, vec3(.1, .2, 1.))), p, n);
    else if (k == 6) { FP = F + p; c = cB.rgb; }
    else if (k == 19) { show = FB(8.) && gPr == 0. && max(max(gCheer, gSing), gNerve) > .4; FP = F + p + vec3(0., 2.2, .6); c = vec3(.1, .12, .16); }
    else { show = FB(16.) && max(gCheer, max(gHeads, gNerve)) < .4; FP = F + p + vec3(0., 1.4, .8); c = vec3(.93, .93, .9); }
  } else if (k >= 7 && k <= 17 || k == 24) {
    hdp = true; bool hat = FB(1.); c = k == 7 ? cB.rgb : cC.rgb;
    if (k == 8) show = !FB(64.) && !hat; else if (k == 9) show = FB(4.); else if (k == 10) { show = hat && !FB(2048.); c = s > .5 ? cE.rgb : cA.rgb; } else if (k == 11) { show = hat && FB(2048.); c = s > .5 ? cE.rgb : cA.rgb; } else if (k == 12) show = FB(32.);
    #ifdef FAN_STAR
    float jy = max(gCheer, gWave), sad = max(gHeads, gNerve * .6), mo = clamp(max(max(jy * (.75 + .25 * sin(uTime * 5. + gP)), gSing * (.35 + .5 * abs(sin(3.1416 * uBeat)))), max(gAngry * .6, gHeads * step(g2, .42) * (.5 + .2 * g3))), 0., 1.), mc = jy + gSing * .5 - sad * 1.1 - gAngry * .7 + .25 * step(.6, g4);
    float shut = max(max(jy * (.22 + .78 * step(g3, .3)), gHeads * step(.55, g3)), step(.985, sin(uTime * .9 + gP * 5.))), br = gAngry * 1.2 - sad * 1.1;
    if (k == 13 || k == 14) { FP.y = mix(p.y, .12 * p.y, shut) + .55; FP.x += s * 1.72; if (k == 14) FP.x += clamp(fHy, -.4, .4) * -.3; c = k == 13 ? vec3(.97) : vec3(.14, .12, .13); if (k == 14) show = shut < .7; }
    else if (k == 15) { FP = rz(p, s * br * .32) + vec3(s * 1.75, 1.75 + jy * .45 + sad * .3 - gAngry * .25, 0.); c = cC.rgb * .8; }
    else if (k == 16) { FP.y = p.y * mix(.2, 1.15, mo) - 2.35 - mo * .35 + mc * .4 * (p.x * p.x - 1.2); c = vec3(.42, .13, .13); }
    else if (k == 17) { show = mo > .3 && mc > -.15; FP.y = p.y - 2.05 + mc * .4 * (p.x * p.x - 1.2) + mo * .25; c = vec3(.97); }
    #endif
    #ifndef FAN_STAR
    if (k == 14) { c = vec3(.14, .12, .13); FP += vec3(s * 1.7, .5, 0.); }
    #endif
    if (k == 24) { show = FB(1024.); c = vec3(.13, .13, .16); }
  } else if (k == 18) { show = FB(2.) && !cloth; c = s > .5 ? cE.rgb : vec3(cA.a, cB.a, cC.a); }
  else if (k == 21) {
    show = cloth; vec3 R = fanHand(1.), L = fanHand(-1.); float u = p.x * .5 + .5;
    if (gSing > .4) { FP = mix(L, R, u) + vec3(0., p.y - 1.5 * sin(3.1416 * u), .6); FP.x += sign(p.x) * 1.4 * step(.95, abs(p.x)); }
    else { float a = uTime * 9. + gP; vec3 d = vec3(cos(a - u * 1.1), -.15, sin(a - u * 1.1)); FP = R + d * u * 17. + vec3(0., p.y * .8, 0.); }
    c = s > .5 ? cE.rgb : vec3(cA.a, cB.a, cC.a);
  } else if (k == 25) c = cE.rgb; else if (k == 26) c = cB.rgb;
  if (hdp) { FP = ry(rx(FP, fHp), fHy) + hc; FN = ry(rx(FN, fHp), fHy); }
  if (body) { FP = rx(FP - vec3(0., 16., 0.), fPit) + vec3(0., 16. + fY, 0.); FN = rx(FN, fPit); }
  FP = ry(FP, fYaw) + vec3(fX, 0., fZ); FN = ry(FN, fYaw);
  if (!show || fHide > .5) FP = vec3(0., -60., 0.);
  if (aInfo.x > 2.5 && (k == 0 || k == 25)) c = k == 0 ? cA.rgb : cE.rgb;
  vFan = toLin(clamp(c, 0., 1.));
}`;
function fanMat(kind) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, FANU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (kind === 'star' ? '#define FAN_STAR\n' : '') + FAN_GLSL)
      .replace('#include <beginnormal_vertex>', 'fanVert(position, normal); vec3 objectNormal = FN;').replace('#include <begin_vertex>', 'vec3 transformed = FP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFan; uniform float uFill;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vFan;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vFan * uFill;');   // (uFill: a little extra light on them in a close-up, as the sun's behind some of the stands)
  };
  m.customProgramCacheKey = () => 'fan-' + (kind === 'star' ? 's' : 'n');
  return m;
}
// lots of little shapes stuck together into one, each corner knowing which part of him it is
function fanGeo(build) {
  const P = [], N = [], A = [], I = [];
  const add = (g, part, s = 0, two = false) => { const p = g.attributes.position, n = g.attributes.normal, b = P.length / 3, ix = g.index; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); A.push(part, s); } const m = ix ? ix.count : p.count, at = i => (ix ? ix.getX(i) : i) + b; for (let i = 0; i < m; i += 3) { I.push(at(i), at(i + 1), at(i + 2)); if (two) I.push(at(i), at(i + 2), at(i + 1)); } g.dispose(); };
  const ball = (r, w, h, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, th = Math.PI, tilt = 0) => { const g = new THREE.SphereGeometry(r, w, h, 0, TAU, 0, th); if (tilt) g.rotateX(tilt); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
  const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  // along a limb: from 0 to 1 in y
  const tube = (r0, r1, n, a = 0, b = 1, sz = 1) => { const g = new THREE.CylinderGeometry(r1, r0, b - a, n, 1, true); g.translate(0, (a + b) / 2, 0); g.rotateY(Math.PI / n); g.scale(1, 1, sz); return g; };
  // rings one above the other: [height, half width, half depth]
  const rings = (R, n, top = true, e = .72) => { const sq = u => Math.sign(u) * Math.abs(u) ** e, v = [], ix = [], m = R.length; for (const [y, a, b] of R) for (let i = 0; i <= n; i++) { const t = TAU * i / n + Math.PI / n; v.push(a * sq(Math.sin(t)), y, b * sq(Math.cos(t))); } for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i, q = o + n + 1; ix.push(o, o + 1, q, o + 1, q + 1, q); } const g = new THREE.BufferGeometry(); if (top) { const c = v.length / 3; v.push(0, R[m - 1][0] + .1, 0); for (let i = 0; i < n; i++) ix.push((m - 1) * (n + 1) + i, (m - 1) * (n + 1) + i + 1, c); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  // the scarf held out or swung: bands of the two colours
  const cloth = (n, w) => { for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(2 / n, w); g.translate(-1 + (i + .5) * 2 / n, 0, 0); add(g, 21, i % 2, true); } };
  build({ add, ball, box, tube, rings, cloth });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); return g;
}
const FANG = () => ({
  far: fanGeo(({ add, ball, box, tube }) => {
    add(box(12.4, 14.5, 7, 0, 23.2, 0), 0); add(box(9.6, 16, 6, 0, 8, 0), 23); add(ball(4.9, 5, 4), 7); add(ball(5.2, 5, 2, 1, 1, 1, 0, .6, -.5, 1.5), 8); add(ball(5.3, 5, 2, 1, 1, 1, 0, .7, -.2, 1.45), 10, 0);
    for (const s of [1, -1]) add(tube(2, 1.8, 3), 22, s);
  }),
  near: fanGeo(({ add, ball, box, tube, rings, cloth }) => {
    add(rings([[15.4, 5.1, 3.6], [23, 5.9, 3.9], [29.2, 6.3, 3.4], [31.4, 2.6, 2.2]], 6), 0);
    add(ball(4.7, 8, 6, .97, 1.08, 1), 7); add(ball(5, 8, 3, 1, 1.05, 1.02, 0, .5, -.45, 1.62, -.3), 8); add(box(8.4, 9, 2.6, 0, -4.2, -3.9), 9); add(ball(5.15, 8, 3, 1, 1.1, 1.03, 0, .6, -.2, 1.45, -.12), 10, 0); add(ball(1.4, 5, 3, 1, 1, 1, 0, 6.2, -.5), 10, 1);
    add(ball(5.05, 8, 2, 1, 1, 1.03, 0, .8, -.1, 1.4), 11, 0); add(box(6.6, .6, 4, 0, 1.5, 5.6), 11, 1); add(ball(3.6, 6, 3, 1.05, .9, 1, 0, -2.4, 1.5), 12);
    for (const s of [1, -1]) { add(tube(2.2, 1.9, 4, -.05, 1.05), 4, s); add(tube(1.7, 1.4, 4, 0, 1), 5, s); add(box(2.9, 3.2, 2.9), 6, s); add(tube(2.8, 2.3, 4, -.05, 1.05), 1, s); add(tube(2.2, 1.8, 4), 2, s); add(box(3, 1.8, 5, 0, 0, 1.1), 3, s); add(box(1.1, 1.3, .3, 0, 0, 4.55), 14, s); }
    add(rings([[29.4, 3.9, 3.6], [32, 3.6, 3.5]], 8, false, 1), 18, 0); add(box(2.6, 9.5, .8, 2.4, 25, 4), 18, 1); add(box(2.4, 4.4, .4, 0, 0, 0), 19, 1); cloth(4, 4.4);
  }),
  star: fanGeo(({ add, ball, box, tube, rings, cloth }) => {
    add(rings([[14.6, 5, 3.7], [16.5, 5.15, 3.8], [21, 5.3, 3.8], [25.5, 5.95, 3.95], [28.4, 6.35, 3.7], [30, 5.4, 3.2], [31, 3.4, 2.7], [31.7, 2.4, 2.35]], 18), 0); add(rings([[31.1, 2.85, 2.75], [31.9, 2.6, 2.55]], 14, false, 1), 25);
    add(tube(2.05, 2, 12, 30.6, 34), 26);
    // his head: a skull and a jaw, ears, a nose
    { const g = ball(4.7, 22, 18, .97, 1.14, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), t = clamp(-(y - .4) / 5, 0, 1); q.setX(i, q.getX(i) * (1 - .2 * t * t)); q.setZ(i, q.getZ(i) * (1 - .1 * t) + .75 * t); } g.computeVertexNormals(); add(g, 7); } for (const s of [1, -1]) add(ball(1.15, 8, 6, .5, 1.05, .8, s * 4.55, -.35, -.2), 7); add(ball(.85, 8, 6, .85, 1.05, .95, 0, -.75, 4.75), 7);
    add(ball(4.95, 20, 9, .99, 1.07, 1.02, 0, .35, -.35, 1.72, -.42), 8);
    { const g = ball(4.95, 16, 8, 1.03, 1.5, .8, 0, -2, -1.7, Math.PI); add(g, 9); }
    add(ball(5.12, 18, 7, 1, 1.12, 1.03, 0, .7, -.15, 1.3, -.1), 10, 0); add(rings([[2.05, 5.2, 5.3], [3.6, 5.02, 5.08]], 18, false, 1), 10, 1); add(ball(1.5, 10, 7, 1, 1, 1, 0, 6.8, -.7), 10, 1);
    add(ball(5.05, 18, 6, 1, 1.02, 1.04, 0, .85, -.1, 1.28), 11, 0); { const g = new THREE.CylinderGeometry(3.6, 3.6, .5, 16); g.scale(1, 1, 1.15); g.translate(0, 2.5, 4.2); add(g, 11, 1); }
    add(ball(3.72, 14, 8, 1.06, 1, 1, 0, -2.45, .72, Math.PI * .56, Math.PI - .1), 12);
    for (const s of [1, -1]) {
      add(ball(.92, 10, 7, 1, .88, .42, 0, 0, 4.2), 13, s); add(ball(.5, 8, 6, 1, 1.1, .5, 0, 0, 4.52), 14, s); add(box(2, .5, .55, 0, 0, 4.42), 15, s);
      add(tube(2.25, 1.95, 10, -.06, 1.06), 4, s); add(tube(1.75, 1.3, 10, -.02, 1), 5, s); add(ball(1.75, 10, 7, .95, 1.15, .75), 6, s); add(ball(.62, 7, 5, .9, 1.5, .9, -s * 1.35, .55, .5), 6, s); add(ball(2.35, 10, 7, .9, 1, 1, s * 6.2, 28.4, 0), 0);
      add(tube(3, 2.4, 10, -.06, 1.05), 1, s); add(tube(2.4, 1.8, 10), 2, s); add(ball(2, 10, 6, .85, .62, 1.6, 0, -.2, 1.2), 3, s);
      { const g = new THREE.TorusGeometry(1.35, .2, 5, 14); g.translate(s * 1.75, .5, 4.75); add(g, 24); }
    }
    add(box(.9, .3, .3, 0, .6, 4.85), 24);
    // a mouth that opens, and the top teeth
    { const g = new THREE.CircleGeometry(1.55, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 4.55 - .16 * p.getX(i) ** 2); add(g, 16); } { const g = new THREE.PlaneGeometry(2.3, .5, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 4.62 - .16 * p.getX(i) ** 2); add(g, 17); }
    // a scarf round his neck with the two ends hanging, striped
    add(rings([[29.7, 4.3, 4], [30.9, 4.5, 4.25], [32.4, 4, 3.85]], 16, false, 1), 18, 0); for (let i = 0; i < 6; i++) { add(box(2.7, 1.9, .9, 2.3, 28.8 - i * 1.9, 4.15 - i * .02), 18, i % 2); add(box(2.7, 1.9, .8, -1.4, 28.8 - i * 1.9, 4.05 - i * .02), 18, (i + 1) % 2); }
    add(box(3, 5.6, .5), 19, 1); { const g = new THREE.CylinderGeometry(1.45, 1.1, 4, 12); add(g, 20, -1); } cloth(10, 4.6);
  })
});
const FAN_ATTR = { aInfo: 4, aTwo: 4, cA: 4, cB: 4, cC: 4, cD: 4, cE: 4 };
function fanMesh(base, material, attrs, n, matrix) {
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aP']) g.setAttribute(k, base.getAttribute(k)); g.setIndex(base.getIndex()); for (const k in attrs) g.setAttribute(k, attrs[k]);
  const m = new THREE.InstancedMesh(g, material, 1); m.instanceMatrix = matrix; m.count = n; m.userData.dyn = true; return m;
}
const fanAttrs = n => { const o = {}; for (const k in FAN_ATTR) o[k] = k[0] === 'a' ? new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4) : new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true); return o; };
const setCol = (at, i, hex) => { const c = hexRgb(hex); at.setXYZW(i, c[0] / 255, c[1] / 255, c[2] / 255, 1); };
const DARK = [PAL.inkDark, PAL.inkDark, KIT.ink, KIT.ink, PAL.slateMist, PAL.kitCobalt];
function buildStadium() {
  const conc = mat(PAL.slateMist, 'l'), ink = mat(PAL.inkDark, 'l'), brick = mat(PAL.terracottaWarm, 'l'), cream = mat(PAL.paperCream, 'l'), seatM = mat(PAL.turfShadow, 'l');
  const { D, H, h0 } = TER, rng = seeded(23), G = CROWD.geo = FANG(), M = CROWD.mat = fanMat('near');
  const per = [0, 0, 0, 0], ring = 2 * (PW + PH);
  for (const st of STANDS) {
    const t0 = GL.scene.children.length, N = st.rows, depth = N * D, top = h0 + (N - 1) * H, len = st.a1 - st.a0;
    // aisles: a stairway every 26 seats
    const aisles = []; for (let a = st.a0 + 230; a < st.a1 - 120; a += 26 * TER.seat + 14) aisles.push(a);
    const inAisle = a => aisles.some(x => Math.abs(a - x) < 11);
    for (let r = 0; r < N; r++) {
      const zt = h0 + r * H, d0 = r * D, d1 = d0 + D;
      sBox(st, st.a0, st.a1, d0, d1, 0, zt, conc);                       // the step
      sBox(st, st.a0, st.a1, d0, d0 + 1.6, zt - 1.6, zt + .4, ink);      // its front edge, inked
      let s0 = st.a0;
      for (const x of [...aisles, st.a1 + 11]) {                          // seat backs between the aisles
        if (x - 11 > s0 + 4) sBox(st, s0 + 2, x - 11, d1 - 4.5, d1 - 1.5, zt, zt + 7, seatM);
        if (x <= st.a1) sBox(st, x - 5, x + 5, d0 + 2, d1 - 2, zt, zt + .6, cream);   // the stair
        s0 = x + 11;
      }
    }
    // front barrier with a rail, the back wall, side walls; a canopy over the back rows
    sBox(st, st.a0, st.a1, -9, -1, 0, 26, brick); sBox(st, st.a0, st.a1, -10, 0, 26, 29, ink);
    const backH = st.roof ? 300 : top + 26;
    sBox(st, st.a0, st.a1, depth, depth + 10, 0, backH, ink);
    for (const a of [st.a0, st.a1]) sBox(st, a - 4, a + 4, -9, depth, 0, top + 12, brick);
    if (st.roof) {
      sBox(st, st.a0 - 4, st.a1 + 4, depth - 100, depth + 10, 300, 306, ink);
      sBox(st, st.a0 - 4, st.a1 + 4, depth - 103, depth - 99, 291, 306, cream);
    }
    // the fans: all sorts, some of them children, some with a friend next to them (they hug)
    const face = Math.atan2(st.ax === 'x' ? 0 : -st.sg, st.ax === 'x' ? -st.sg : 0), side = st.ax === 'x' ? Math.cos(face) : -Math.sin(face);   // (side: whether his own right runs the same way as the stand)
    st.face = face; st.side = side;
    const fans = [];
    for (let r = 0; r < N; r++) { let was = null; for (let a = st.a0 + 12; a < st.a1 - 8; a += TER.seat) {
      if (inAisle(a)) { was = null; continue; }
      const along = clamp((st.ax === 'x' ? a : st.cls === 'endL' ? -80 : PW + 80) / PW, 0, 1);
      const corner = st.ax === 'x' && (a < 60 || a > PW - 60);
      if (rng() < .07 + .1 * r / N + (corner ? .25 : 0)) { was = null; continue; }
      const a1 = a + (rng() - .5) * 3, [x, y] = stPt(st, a1, r * D + D * .45), u = rng();
      let to = 1e9; for (const q of aisles) if (Math.abs(q - a1) < Math.abs(to)) to = q - a1;
      const o = st.ax === 'x' ? (st.near ? 2 * PW + PH - clamp(a, 0, PW) : clamp(a, 0, PW)) : (st.cls === 'endR' ? PW + clamp(a, 0, PH) : 2 * PW + 2 * PH - clamp(a, 0, PH));
      const kid = rng() < .07, wide = .88 + rng() * .28;
      const f = { st, r, a: a1, x, y, z: h0 + r * H, along, ph: rng(), sd: rng(), kid, sx: (kid ? .74 : 1) * wide, sy: kid ? .66 + rng() * .14 : .9 + rng() * .16, rot: (rng() - .5) * .4, pair: 0, to, ring: o / ring, order: 0,
        skin: TONES[Math.floor(rng() * TONES.length)], hair: !kid && rng() < .09 ? KIT.slate : rng() < .06 ? HCOLS.Ginger : HAIRS[Math.floor(rng() * HAIRS.length)], long: rng() < .3, leg: DARK[Math.floor(rng() * DARK.length)], u: [rng(), rng(), rng(), rng(), rng()] };
      if (was && !was.pair && !kid && !was.kid && u < .34) { f.ph = was.ph; f.sd = was.sd = .1 + .84 * was.sd; f.pair = -side; was.pair = side; f.rot *= .3; was.rot *= .3; f.pal = was; }
      fans.push(f); was = f;
    } }
    // which ones go first when the crowd's thinned out for a slow computer: friends stay or go together
    for (const f of fans) f.order = f.pal ? f.pal.order : rng();
    // drawn in blocks along the stand so whole blocks off screen are skipped, and far ones are drawn simply
    const nCh = Math.max(1, Math.round(len / 760));
    for (let c = 0; c < nCh; c++) {
      const lo = st.a0 + len * c / nCh, hi = st.a0 + len * (c + 1) / nCh, ch = fans.filter(f => f.a >= lo && f.a < hi).sort((p, q) => p.order - q.order), n = ch.length;
      if (!n) continue;
      const at = fanAttrs(n), mx = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
      const near = fanMesh(G.near, M, at, n, mx), far = fanMesh(G.far, M, at, n, mx);
      ch.forEach((f, i) => { X.position.set(f.x, f.z, f.y); X.rotation.set(0, face + f.rot, 0); X.scale.set(f.sx, f.sy, f.sx); X.updateMatrix(); X.matrix.toArray(mx.array, i * 16); f.i = i; f.at = at; f.mx = mx; });
      near.computeBoundingSphere(); near.boundingSphere.radius += 60; far.boundingSphere = near.boundingSphere.clone(); near.visible = false; GL.scene.add(near, far);
      const [cx, cy] = stPt(st, (lo + hi) / 2, depth / 2);
      CROWD.stands.push({ st, fans: ch, n, at, near, far, c: new THREE.Vector3(cx, 90, cy) }); CROWD.n += n;
    }
    if (st.near) for (const o of GL.scene.children.slice(t0)) o.layers.set(1);
  }
  buildStars(); buildCloth();
  // floodlight towers in the four corners
  for (const [x, y] of [[-470, -480], [PW + 470, -480], [-470, PH + 360], [PW + 470, PH + 360]]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(12, 640, 12), conc); pole.position.set(x, 320, y); GL.scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(90, 50, 10), cream); lamp.position.set(x, 650, y); lamp.lookAt(CX, 0, CY); GL.scene.add(lamp);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(98, 58, 6), ink); fr.position.copy(lamp.position); fr.quaternion.copy(lamp.quaternion); fr.translateZ(-5); GL.scene.add(fr);
  }
}
// ----- the star fans: the ones nearest to a close-up are swapped for a detailed version of themselves, same clothes, same place, same mood -----
const STAR = { max: 60, m: null, at: null, mx: null };
function buildStars() {
  STAR.at = fanAttrs(STAR.max); STAR.mx = new THREE.InstancedBufferAttribute(new Float32Array(STAR.max * 16), 16);
  STAR.m = fanMesh(CROWD.geo.star, fanMat('star'), STAR.at, 0, STAR.mx); STAR.m.frustumCulled = false; STAR.m.visible = false; GL.scene.add(STAR.m);
}
function starSet(x, y) {
  const L = []; for (const ch of CROWD.stands) if (hyp(ch.c.x - x, ch.c.z - y) < 900) for (let i = 0; i < ch.near.count; i++) { const f = ch.fans[i], d = hyp(f.x - x, f.y - y); if (d < 260) L.push([d, f]); }
  L.sort((a, b) => a[0] - b[0]); const n = Math.min(STAR.max, L.length), r = L[n] ? (L[n - 1][0] + L[n][0]) / 2 : 260;
  for (let i = 0; i < n; i++) { const f = L[i][1]; for (const k in FAN_ATTR) STAR.at[k].array.set(f.at[k].array.subarray(f.i * 4, f.i * 4 + 4), i * 4); STAR.mx.array.set(f.mx.array.subarray(f.i * 16, f.i * 16 + 16), i * 16); }
  for (const k in FAN_ATTR) STAR.at[k].needsUpdate = true; STAR.mx.needsUpdate = true; STAR.m.count = n; STAR.m.visible = n > 0; FANU.uStar.value.set(x, y, n ? r : 0, .45); FANU.uFill.value = .34; return n;
}
function starOff() { if (STAR.m) STAR.m.visible = false; FANU.uStar.value.set(0, 0, 0, 1); FANU.uFill.value = .1; }
// ----- cloth: banners on the walls, banners held up in the ends, flags, the tifo and the coloured cards. All of it repainted for each match -----
const BAN = { W: 2048, H: 1024, held: [[], []], wall: [], flags: [], redo: null };
const readable = (bg, ...tries) => tries.find(c => c && colorDist(bg, c) > 150) || (colorDist(bg, PAL.paperCream) > colorDist(bg, PAL.inkDark) ? PAL.paperCream : PAL.inkDark);
function buildCloth() {
  const c = BAN.cv = document.createElement('canvas'); c.width = BAN.W / (SHM < 2048 ? 2 : 1); c.height = BAN.H / (SHM < 2048 ? 2 : 1); BAN.tex = texOf(c); const m = BAN.mat = new THREE.MeshLambertMaterial({ map: BAN.tex, emissiveMap: BAN.tex, emissive: 0xffffff, emissiveIntensity: .22, side: THREE.DoubleSide });   // (a little light of their own: they hang in the shade)
  // one banner: cell (0 to 23, twelve for each side), where its middle is, how wide, which way it faces. A quarter as high as it's wide, hanging a little in the middle
  const quad = (cell, w, sag) => { const g = new THREE.PlaneGeometry(w, w / 4, 10, 1), p = g.attributes.position, uv = g.attributes.uv, cx = cell % 4, cy = cell >> 2; for (let i = 0; i < p.count; i++) { const u = uv.getX(i); p.setY(i, p.getY(i) - sag * Math.sin(Math.PI * u)); p.setZ(i, 1.2 * Math.sin(u * 19)); uv.setXY(i, (cx + .004 + u * .992) / 4, 1 - (cy + .01 + (1 - uv.getY(i)) * .98) / 8); } g.computeVertexNormals(); return g; };
  const hang = (st, cell, a, d, z, w) => { const [x, y] = stPt(st, a, d), q = new THREE.Mesh(quad(cell, w, w * .012), m); q.position.set(x, z, y); q.rotation.y = st.face; if (st.near) q.layers.set(1); GL.scene.add(q); BAN.wall.push(q); };
  const [far, near, L, R] = STANDS, N = st => st.rows * TER.D;
  // on the front walls and, bigger, along the back walls under the roof
  [[L, 0], [R, 12]].forEach(([st, o]) => { [-60, 210, 480, 1440, 1710, 1980].forEach((a, i) => hang(st, o + (i * 5 + 2) % 12, a, -10.6, 18, 92)); [120, 560, 960, 1360, 1800].forEach((a, i) => hang(st, o + [3, 5, 0, 7, 1][i], a, N(st) - 2.5, 246, i === 2 ? 250 : 190)); });
  for (const st of [far, near]) for (let i = 0; i < 10; i++) { const a = -200 + i * 372; hang(st, (a < PW * (CDATA.homeShare || .5) ? 0 : 12) + (i * 7 + (st.near ? 4 : 0)) % 12, a, -10.6, 18, 92); if (st === far && i % 2) hang(st, (a < PW * (CDATA.homeShare || .5) ? 0 : 12) + (i * 5 + 6) % 12, a, N(st) - 2.5, 252, 180); }
  // held up on two poles
  const pole = mat(PAL.slateMist, 'l'), pg = new THREE.CylinderGeometry(.7, .7, 66, 5); pg.translate(0, -18, 0);
  [[L, 0], [R, 1]].forEach(([st, s]) => [[330, 5, 120], [760, 8, 150], [1190, 7, 150], [1610, 4, 120]].forEach(([a, r, w], i) => { const g = new THREE.Group(), q = new THREE.Mesh(quad(s * 12 + [8, 0, 5, 10][i], w, 2.5), m); g.add(q); for (const e of [-1, 1]) { const p = new THREE.Mesh(pg, pole); p.position.set(e * w / 2, 0, -.8); g.add(p); } const [x, y] = stPt(st, a, r * TER.D + 6); g.position.set(x, 0, y); g.rotation.y = st.face; g.visible = false; g.userData = { dyn: true, z: TER.h0 + r * TER.H + 76, i }; GL.scene.add(g); BAN.held[s].push(g); }));
  // flags on sticks: each a pole and a cloth that ripples
  const fg = (() => { const P = [], U = [], K = [], I = [], nx = 8, ny = 2; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { P.push(i / nx * 34, 48 - j / ny * 22, 0); U.push(i / nx, j / ny); K.push(1); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * (nx + 1) + i; I.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); } const b = P.length / 3; for (const [x, z] of [[-.6, .5], [.6, .5], [0, -.6]]) for (const y of [-6, 48.5]) { P.push(x, y, z); U.push(0, 0); K.push(0); } for (let i = 0; i < 3; i++) { const o = b + i * 2, q = b + (i + 1) % 3 * 2; I.push(o, q, o + 1, q, q + 1, o + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 2 ? 1 : 0), 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g; })();
  const fm = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  fm.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, FANU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime, uBeat; uniform vec4 uMoodA, uMoodD, uStar, uUnder, uWall; attribute vec4 aInfo; attribute vec4 cA; attribute vec4 cE; attribute vec2 aUv; attribute float aK; varying vec3 vA, vE; varying vec2 vU; varying float vK, vD, vT;`)
      .replace('#include <begin_vertex>', `float ph = aInfo.z * 6.2832, on = aInfo.x < .5 ? max(uMoodA.x, uMoodD.x) : max(uMoodA.y, uMoodD.y), low = aInfo.x < .5 ? uMoodA.z : uMoodA.w; vec3 transformed = position;
        if (aK > .5) { transformed.z += sin(aUv.x * 7. - uTime * 6.5 + ph) * 2.6 * aUv.x; transformed.y -= aUv.x * aUv.x * (3. + 5. * low); }
        float a = sin(uTime * (1.1 + aInfo.w * .5) + ph) * .16 * (1. - on) + sin(uTime * (3.1 + aInfo.w) + ph) * .5 * on + low * 1.1, c = cos(a), s = sin(a); transformed.xy = vec2(c * transformed.x - s * transformed.y, s * transformed.x + c * transformed.y);
        transformed += vec3(6.8, 34., 5.); vA = cA.rgb; vE = cE.rgb; vU = aUv; vK = aK; vD = floor(aInfo.y + .5); vT = aInfo.x; vA *= vA; vE *= vE;
        if (uStar.z > 0. && distance(instanceMatrix[3].xz, uStar.xy) < uStar.z * .72) transformed = vec3(0., -60., 0.); if (uUnder.z > .5 && (instanceMatrix[3].x - uUnder.x) * uUnder.y > 0. && abs(instanceMatrix[3].z - uUnder.w) < 450.) transformed = vec3(0., -60., 0.); if (uWall.x > (instanceMatrix[3].x - uWall.z + uWall.y) / (2. * uWall.y) * .45 + .2 && instanceMatrix[3].z < -110. && abs(instanceMatrix[3].x - uWall.z) < uWall.y + 30.) transformed = vec3(0., -60., 0.);`);   // (none in the way of a close-up)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vA, vE; varying vec2 vU; varying float vK, vD, vT; uniform float uNat; uniform sampler2D uFlagA, uFlagB;')
      .replace('#include <color_fragment>', `vec2 u = vU; float b = vD < .5 ? step(.333, u.y) * step(u.y, .667) : vD < 1.5 ? step(.5, u.x) : vD < 2.5 ? max(step(abs(u.x - .36), .09), step(abs(u.y - .5), .14)) : vD < 3.5 ? step(length((u - .5) * vec2(1.5, 1.)), .27) : step(.5, fract(u.y * 2.5)); diffuseColor.rgb = vK > .5 ? mix(vA, vE, b) : vec3(.55, .58, .6);
        if (uNat > .5 && vK > .5) { vec2 q = vec2(u.x, 1. - u.y); diffuseColor.rgb = vT < .5 ? texture2D(uFlagA, q).rgb : texture2D(uFlagB, q).rgb; }`);
  };
  for (const nr of [false, true]) { const n = 90, at = { aInfo: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), cA: new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true), cE: new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true) }, g = fg.clone(); for (const k in at) g.setAttribute(k, at[k]); const im = new THREE.InstancedMesh(g, fm, n); im.count = 0; im.frustumCulled = false; im.userData.dyn = true; if (nr) im.layers.set(1); GL.scene.add(im); BAN.flags.push({ im, at, n, near: nr }); }
  // the tifo: one enormous cloth pulled over the end, from the top row down
  const tc = BAN.tcv = document.createElement('canvas'); tc.width = SHM < 2048 ? 768 : 1536; tc.height = SHM < 2048 ? 256 : 512; BAN.ttex = texOf(tc);
  const tg = new THREE.PlaneGeometry(1, 1, 36, 14), tm = new THREE.MeshLambertMaterial({ map: BAN.ttex, side: THREE.DoubleSide }), TU = BAN.TU = { uTime: FANU.uTime, uOpen: { value: 0 } }, st = L, w = 860, d1 = N(st) - 14, d0 = 6, z = d => TER.h0 + (d / TER.D) * TER.H + 38;
  tm.onBeforeCompile = sh => { Object.assign(sh.uniforms, TU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uOpen;').replace('#include <begin_vertex>', `vec2 q = uv; float dn = (1. - q.y) * uOpen; vec3 transformed = vec3((q.x - .5) * ${w}., mix(${z(d1).toFixed(1)}, ${z(d0).toFixed(1)}, dn), mix(${(-d1).toFixed(1)}, ${(-d0).toFixed(1)}, dn)); transformed.y += (sin(q.x * 23. + uTime * 2.6) + sin(q.x * 9. - uTime * 1.7 + dn * 11.)) * 1.5 * uOpen;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(.12 * cos(uv.x * 23. + uTime * 2.6), .82, .57));'); };
  const T = BAN.tifo = [L, R].map(st => { const t = new THREE.Mesh(tg, tm), [x, y] = stPt(st, CY, 0); t.position.set(x, 0, y); t.rotation.y = st.face; t.visible = false; t.frustumCulled = false; t.userData.dyn = true; GL.scene.add(t); return t; });
  // and at the other end everybody holds up a card: together they spell the team
  const cg = new THREE.PlaneGeometry(15.4, 15.4), cm = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), CU = BAN.CU = { uTime: FANU.uTime, uOpen: { value: 0 } };
  cm.onBeforeCompile = sh => { Object.assign(sh.uniforms, CU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uOpen;').replace('#include <begin_vertex>', `vec3 o = instanceMatrix[3].xyz; float k = clamp(uOpen * 1.6 - fract(o.z * .0137 + o.x * .031) * .6, 0., 1.); vec3 transformed = position * k; transformed.y += -14. * (1. - k) + .5 * sin(uTime * 3. + o.z);`); };
  BAN.cards = [L, R].map(st => { const S = []; for (let r = 0; r < st.rows; r++) for (let a = CY - 62 * 8.5; a < CY + 62 * 8.5; a += TER.seat) S.push([a, r]); const im = new THREE.InstancedMesh(cg, cm, S.length); S.forEach(([a, r], i) => { const [x, y] = stPt(st, a, r * TER.D + 13); X.position.set(x, TER.h0 + r * TER.H + 41, y); X.rotation.set(-.42, st.face, 0, 'YXZ'); X.scale.set(1, 1, 1); X.updateMatrix(); im.setMatrixAt(i, X.matrix); im.setColorAt(i, new THREE.Color(1, 1, 1)); }); X.rotation.order = 'XYZ'; im.userData = { dyn: true, S, st }; im.visible = false; im.computeBoundingSphere(); GL.scene.add(im); return im; });
  GL.redraw.push(() => { if (BAN.redo) BAN.redo(); });
}
const teamWords = (T, s) => s.replace(/\{TEAM\}/g, T.d.n.toUpperCase()).replace(/\{CODE\}/g, T.d.c);
function paintCloth(left) {
  const sides = [S.teams[left], S.teams[1 - left]], own = T => (CDATA.teams || {})[T.d.c] || {}, pal = T => { const a = T.kit.shirt; let b = T.kit.trim; if (colorDist(a, b) < 110) b = colorDist(a, T.kit.shorts) > 110 ? T.kit.shorts : readable(a); return [a, b]; };
  const write = (g, s, x, y, w, px) => { g.font = `${px}px "Turf 11", sans-serif`; const m = g.measureText(s).width; if (m > w) g.font = `${Math.floor(px * w / m)}px "Turf 11", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  BAN.redo = () => {
    const c = BAN.cv, g = c.getContext('2d', INMEM), k = c.width / BAN.W; g.setTransform(k, 0, 0, k, 0, 0);
    sides.forEach((T, s) => { const list = [...(own(T).banners || []), ...(CDATA.banners || [['{TEAM}', 'bars']])], [a, b] = pal(T); for (let i = 0; i < 12; i++) { const [t, how] = list[i % list.length], x = (s * 12 + i) % 4 * 512, y = (s * 12 + i >> 2) * 128, bg = how === 'sheet' ? '#F4EFE2' : how === 'swap' ? b : a, ink = readable(bg, how === 'swap' ? a : how === 'sheet' ? a : b); g.fillStyle = bg; g.fillRect(x, y, 512, 128); if (how === 'bars') { g.fillStyle = b; g.fillRect(x, y, 512, 17); g.fillRect(x, y + 111, 512, 17); } if (how === 'halves') { g.fillStyle = b; g.fillRect(x, y, 74, 128); g.fillRect(x + 438, y, 74, 128); } g.fillStyle = ink; write(g, teamWords(T, t), x + 256, y + 68, how === 'halves' ? 336 : 470, how === 'bars' ? 82 : 92); } });
    BAN.tex.needsUpdate = true;
    // the tifo
    const home = S.teams[0], [a, b] = pal(home), q = BAN.tcv, h = q.getContext('2d', INMEM), W1 = 1536, H1 = 512, tf = own(home).tifo || BAN.pick || (BAN.pick = (CDATA.tifos || [{ design: 'rays', words: '{TEAM}' }])[Math.floor(crnd() * (CDATA.tifos || [1]).length)]); h.setTransform(q.width / W1, 0, 0, q.height / H1, 0, 0);
    if (typeof tf.draw === 'function') tf.draw(h, W1, H1, home.kit);
    else {
      h.fillStyle = a; h.fillRect(0, 0, W1, H1); h.fillStyle = b; const D = tf.design;
      if (D === 'rays') { for (let i = 0; i < 24; i += 2) { h.beginPath(); h.moveTo(W1 / 2, H1 * .5); h.arc(W1 / 2, H1 * .5, 1700, i * TAU / 24, (i + 1) * TAU / 24); h.fill(); } }
      else if (D === 'stripes') for (let i = 0; i < 9; i += 2) h.fillRect(i * W1 / 9, 0, W1 / 9, H1);
      else if (D === 'heart') { h.beginPath(); h.moveTo(W1 / 2, H1 * .98); h.bezierCurveTo(W1 * .16, H1 * .52, W1 * .27, -H1 * .16, W1 / 2, H1 * .2); h.bezierCurveTo(W1 * .73, -H1 * .16, W1 * .84, H1 * .52, W1 / 2, H1 * .98); h.fill(); }
      else if (D === 'scarf') { h.fillRect(0, H1 * .16, W1, H1 * .68); h.fillStyle = a; for (let i = 0; i < 4; i++) { h.fillRect(40 + i * 46, H1 * .16, 22, H1 * .68); h.fillRect(W1 - 62 - i * 46, H1 * .16, 22, H1 * .68); } }
      else { h.beginPath(); h.arc(W1 / 2, H1 / 2, H1 * .47, 0, TAU); h.fillStyle = PAL.paperCream; h.fill(); h.fillStyle = PAL.inkDark; for (let i = 0; i < 6; i++) { const an = i * TAU / 5 - Math.PI / 2, R = i === 5 ? 0 : H1 * .37, r = H1 * (i === 5 ? .14 : .1); h.beginPath(); for (let j = 0; j < 5; j++) { const t = j * TAU / 5 + (i === 5 ? -Math.PI / 2 : an + Math.PI); h.lineTo(W1 / 2 + R * Math.cos(an) + r * Math.cos(t), H1 / 2 + R * Math.sin(an) + r * Math.sin(t)); } h.fill(); } h.fillStyle = b; h.fillRect(0, 0, 90, H1); h.fillRect(W1 - 90, 0, 90, H1); }
      // the words on their own band, so they can be read on anything
      h.fillStyle = PAL.inkDark; h.fillRect(0, H1 * .32, W1, H1 * .36); h.fillStyle = PAL.paperCream; h.fillRect(0, H1 * .32, W1, 9); h.fillRect(0, H1 * .68 - 9, W1, 9); write(h, teamWords(home, tf.words), W1 / 2, H1 * .515, W1 * .9, 160);
    }
    BAN.ttex.needsUpdate = true;
    // the cards
    const away = S.teams[1], [p, r] = pal(away), n = BAN.cards[0].userData, rows = n.st.rows, cols = n.S.length / rows, dc = document.createElement('canvas'); dc.width = cols; dc.height = rows; const e = dc.getContext('2d', { willReadFrequently: true }); e.fillStyle = '#000'; e.fillRect(0, 0, cols, rows); e.fillStyle = '#fff'; e.font = `${rows - 1}px "Turf 11", sans-serif`; e.textAlign = 'center'; e.textBaseline = 'alphabetic'; e.save(); e.translate(cols / 2, rows - 2); e.scale(1.7, 1); e.fillText(away.d.c, 0, 0); e.restore(); const px = e.getImageData(0, 0, cols, rows).data, C3 = new THREE.Color();
    BAN.cards.forEach(im => { const mir = im.userData.st.side < 0; im.userData.S.forEach(([, rw], i) => { const cl = i % cols, u = mir ? cols - 1 - cl : cl, on = px[((rows - 1 - rw) * cols + u) * 4] > 110; im.setColorAt(i, C3.set(on ? r : p)); }); im.instanceColor.needsUpdate = true; });
  };
  BAN.pick = null; BAN.redo();
}
// at the start of a match everyone's told who they're for: each end is a team's own, and the long sides are split between them with a line of stewards
function crowdKit() {
  if (!CROWD.stands.length || !S.teams[1]) return;
  const C = CROWD, left = S.teams[0].dir === 1 ? 0 : 1; C.left = left; C.right = 1 - left; S.fs = null; const rng = seeded(S.teams[0].ti * 31 + S.teams[1].ti * 7 + 3), sh = CDATA.homeShare || .5, cut = left === 0 ? sh : 1 - sh, own = CDATA.inColours || .9; C.cut = cut;
  const casual = [PAL.paperCream, PAL.slateMist, PAL.inkDark, KIT.ink, PAL.kitCobalt, PAL.ochreGold, PAL.terracottaWarm, KIT.slate, KIT.mid], fl = [[], []];
  for (const ch of C.stands) {
    const { fans, at, st } = ch;
    fans.forEach((f, i) => {
      const e = st.cls === 'endL' ? left : st.cls === 'endR' ? 1 - left : f.along < cut ? left : 1 - left, line = st.ax === 'x' && Math.abs(f.along - cut) * PW < 13, aff = line ? 3 : f.pal && f.pal.aff != null && f.pal.aff < 2 ? f.pal.aff : f.u[0] < .03 ? 2 : e, [u1, u2, u3, u4] = f.u.slice(1), K = aff < 2 ? S.teams[aff].kit : null, in1 = aff < 2 && u1 < own, v = u1 / own;
      f.aff = aff; const shirt = line ? PAL.ochreGold : in1 ? (v < .78 ? K.shirt : v < .9 ? K.trim : K.shorts) : casual[Math.floor(rng() * casual.length)], trim = line ? PAL.inkDark : K ? (colorDist(shirt, K.trim) > 70 ? K.trim : colorDist(shirt, K.shirt) > 70 ? K.shirt : PAL.paperCream) : PAL.paperCream;
      let b = 0; const cap = u2 < .06, hat = u2 < .17 && !line; if (hat) b += 1 + (cap ? 2048 : 0); const sc = aff < 2 && (u3 < .3 || !in1 && u3 < .7); if (sc) b += 2; if (sc && u3 < .1) b += 256;
      if (f.long) b += 4; else { if (f.u[4] < .3 && !f.kid) b += 32; if (u4 > .93 && !f.kid) b += 64; } if (u4 < .1 && !(b & 256) && !line) b += 8; else if (u4 < .22 && !f.kid && !line) b += 16; if (rng() < .45) b += 128; if (rng() < .13) b += 1024;
      if (aff < 2 && !f.pair && !f.kid && !(b & 256) && rng() < (st.ax === 'y' ? .045 : .012) && f.r > 1) { b = (b & ~24) | 512; fl[st.near ? 1 : 0].push(f); f.trim = colorDist(K.shirt, K.trim) > 60 ? K.trim : PAL.paperCream; }
      at.aInfo.setXYZW(i, aff, f.along, f.ph, f.sd); at.aTwo.setXYZW(i, line ? 0 : f.pair, f.to * st.side / f.sx, f.ring, b);
      setCol(at.cA, i, shirt); setCol(at.cB, i, f.skin); setCol(at.cC, i, f.hair); setCol(at.cD, i, line ? PAL.inkDark : f.leg); setCol(at.cE, i, trim);
      { const q = hexRgb(K && colorDist(K.shirt, trim) > 70 ? K.shirt : readable(trim)); at.cA.setW(i, q[0] / 255); at.cB.setW(i, q[1] / 255); at.cC.setW(i, q[2] / 255); }
    });
    for (const k in at) at[k].needsUpdate = true;
  }
  BAN.flags.forEach(({ im, at, n }, j) => { const F = fl[j].sort((p, q) => p.order - q.order).slice(0, n); F.forEach((f, i) => { X.position.set(f.x, f.z, f.y); X.rotation.set(0, f.st.face + f.rot, 0); X.scale.set(1, 1, 1); X.updateMatrix(); im.setMatrixAt(i, X.matrix); at.aInfo.setXYZW(i, f.aff, Math.floor(rng() * 5), f.ph, f.sd); setCol(at.cA, i, S.teams[f.aff].kit.shirt); setCol(at.cE, i, f.trim); }); im.userData.all = F.length; im.instanceMatrix.needsUpdate = true; for (const k in at) at[k].needsUpdate = true; });
  for (const k in MOODS) { C.m[k] = [0, 0]; C.tm[k] = [0, 0]; } C.gone = [0, 0]; C.wave = 0; C.tifo = C.cards = C.tTifo = 0; C.w = null; C.fsQ = null; starOff(); paintCloth(left); crowdDetail(); cuFans();
}
// ----- how much of a crowd: High, Medium or Low. It goes down by itself if the picture's slow while there are fans in it -----
const CDET = { high: { all: 1, near: 1050, flags: 1, stars: 60 }, med: { all: .75, near: 760, flags: .6, stars: 48 }, low: { all: .5, near: 420, flags: .3, stars: 36 } }, CDN = ['high', 'med', 'low'];
let crowdMode = SHM < 2048 ? 'med' : 'high';
try { const m = localStorage.getItem('jl-crowd'); if (CDET[m]) crowdMode = m; } catch (e) {}
const crowdLevel = () => CDN[Math.min(2, CDN.indexOf(crowdMode) + CROWD.auto)];
function crowdDetail() { const L = CROWD.L = CDET[crowdLevel()]; STAR.max = L.stars; for (const ch of CROWD.stands) ch.near.count = ch.far.count = Math.ceil(ch.n * L.all); for (const f of BAN.flags) f.im.count = Math.floor((f.im.userData.all || 0) * L.flags); }
function setCrowdMode(v) { if (!CDET[v]) return; crowdMode = v; CROWD.auto = 0; CSLOW.stop = false; CSLOW.was = 0; try { localStorage.setItem('jl-crowd', v); } catch (e) {} crowdDetail(); }
const CSLOW = { t: 0, n: 0, bad: 0, was: 0, stop: false };
function crowdSlow(ms) {
  const Q = CSLOW; if (Q.stop || S.paused || document.hidden || ms > 250 || !CROWD.L) { Q.t = Q.n = 0; return; }
  if (!CROWD.seen) return;                                            // (no fans in the picture: they aren't what's slow)
  Q.t += ms; Q.n++; if (Q.t < 1200) return; const av = Q.t / Q.n; Q.t = Q.n = 0;
  if (Q.was) { if (av > Q.was * .94) { CROWD.auto--; Q.stop = true; crowdDetail(); return; } Q.was = 0; }   // (it didn't help: put them back)
  if (av < 27) { Q.bad = 0; return; } if (++Q.bad < 2 || crowdLevel() === 'low') return; Q.bad = 0; Q.was = av; CROWD.auto++; crowdDetail();
}
// ----- what sets them off. ti: whose fans (for 'chance', end: which end) -----
function crowdEvent(kind, ti, end, dur = kind === 'miss' ? 2.4 : kind === 'goal' ? 6.5 : 3) {
  const T = CROWD.tm, O = 1 - ti;
  if (kind === 'goal') { T.cheer[ti] = dur; for (const k of ['heads', 'nerve', 'angry', 'clap', 'sing']) T[k][ti] = 0; T.heads[O] = Math.min(dur, 6.5); T.cheer[O] = T.sing[O] = T.clap[O] = T.nerve[O] = 0; T.rise = [0, 0]; }
  else if (kind === 'chance') { T.rise[end] = Math.max(T.rise[end], 1.6); if (S.phase === 'play') CROWD.lift = 1; }
  else if (kind === 'miss') { T.heads[ti] = dur; T.sing[ti] = 0; T.rise[end] = Math.min(T.rise[end], .4); CROWD.miss = { ti, end, at: CROWD.t }; if (S.phase !== 'pens' && !(S.pk && S.pk.live)) crowdSay('miss', ti); }
  else if (T[kind]) T[kind][ti] = Math.max(T[kind][ti], dur);
}
function crowdTick(dt) {
  const C = CROWD; if (!C.stands.length) return; C.t += dt; FANU.uTime.value = C.t; C.beat += dt * C.bpm / 60; FANU.uBeat.value = C.beat;
  const L = C.L || CDET.high; C.seen = false;
  if (GL.cam) { _m4.multiplyMatrices(GL.cam.projectionMatrix, GL.cam.matrixWorldInverse); FRUS.setFromProjectionMatrix(_m4); for (const ch of C.stands) { const d = ch.c.distanceTo(GL.cam.position), nr = d < L.near + (S.fs && S.fs.on ? 400 : 0); ch.near.visible = nr; ch.far.visible = !nr; if (nr && FRUS.intersectsSphere(ch.near.boundingSphere)) C.seen = true; } }
  if (!S.paused) crowdWatch(dt);
  const b = S.ball, T = C.tm, M = C.m;
  // someone through on goal, or the ball loose in the box: the fans at that end get up
  if (b && S.phase === 'play') { const o = b.owner, e = b.x < BOX_D ? 0 : b.x > PW - BOX_D ? 1 : -1; if (e >= 0 && Math.abs(b.y - CY) < BOX_W / 2 && (!o || !o.gk)) T.rise[e] = Math.max(T.rise[e], .5); }
  for (const k in MOODS) for (let i = 0; i < 2; i++) { T[k][i] = Math.max(0, T[k][i] - dt); const on = T[k][i] > 0, [up, dn] = MOODS[k]; M[k][i] += ((on ? 1 : 0) - M[k][i]) * Math.min(1, dt * (on ? up : dn)); if (!on && M[k][i] < .004) M[k][i] = 0; }
  const E = curEnd(), Hh = E && E.fans || BB.hit; if (Hh) FANU.uHit.value.set(Hh.x, Hh.y, Hh.w, 120); else FANU.uHit.value.z = 0;
  FANU.uMoodA.value.set(M.cheer[0], M.cheer[1], M.heads[0], M.heads[1]); FANU.uMoodB.value.set(M.rise[0], M.rise[1], M.nerve[0], M.nerve[1]); FANU.uMoodC.value.set(M.angry[0], M.angry[1], M.clap[0], M.clap[1]); FANU.uMoodD.value.set(M.sing[0], M.sing[1], C.gone[0], C.gone[1]);
  if (b) FANU.uBall.value.set(b.x, b.y);
  if (C.wave > 0) { C.wave -= dt; C.waveX += dt * .085; FANU.uWave.value.set(C.waveX % 1, clamp(C.wave / .8, 0, 1), 0, 0); } else FANU.uWave.value.y = 0;
  // the cloth: up for the kick-off, a chant or a goal
  C.tTifo = Math.max(0, C.tTifo - dt); C.tifo += clamp((C.tTifo > 0 ? 1 : 0) - C.tifo, -dt * .8, dt * .62); C.cards += clamp((C.tTifo > .4 ? 1 : 0) - C.cards, -dt * 1.6, dt * 1.1);
  { const st = C.left === 0 ? STANDS[2] : STANDS[3], k = ease(C.tifo), d = lerp(st.rows * TER.D - 14, 6, k); FANU.uUnder.value.set(st.front + st.sg * (d + 3), st.sg, C.tifo > .02 ? 1 : 0, CY); }
  BAN.TU.uOpen.value = ease(C.tifo); BAN.CU.uOpen.value = C.cards; BAN.tifo.forEach((t, i) => { t.visible = C.tifo > .02 && i === C.left; }); BAN.cards.forEach((t, i) => { t.visible = C.cards > .01 && i !== C.left; });
  for (let s = 0; s < 2; s++) { const ti = s ? 1 - C.left : C.left, on = !(C.tifo > .05) && Math.max(T.sing[ti], T.cheer[ti], penP() ? 1 : 0) > 0; C.ban[s] += clamp((on ? 1 : 0) - C.ban[s], -dt * .9, dt * 1.5); const k = ease(C.ban[s]); for (const g of BAN.held[s]) { const u = g.userData; g.visible = k > .02 && !(S.fs && S.fs.on && hyp(g.position.x - FANU.uStar.value.x, g.position.z - FANU.uStar.value.y) < 190); g.position.y = u.z - 62 * (1 - k) + 1.6 * Math.sin(C.t * 2.3 + u.i * 2) * k; g.rotation.z = .035 * Math.sin(C.t * 1.7 + u.i); } }
}
const FRUS = new THREE.Frustum();
// ----- watching the match: nothing in here changes it, it only looks at what's just happened and has the crowd say so -----
function crowdWatch(dt) {
  const C = CROWD, B = CDATA.boos || {}; if (S.demo || !S.teams[1]) return; if (!inMatch()) return;
  const w = C.w || (C.w = { R: S.restart, phase: '', bk: null, sing: crn(5, 9), wave: crn(25, 60), pass: 0, passT: -1, score: [S.teams[0].score, S.teams[1].score], calm: 0, pen: null, st: '' }), R = S.restart, me = S.human, T = S.teams, b = S.ball;
  // ----- a stop in play
  if (R && R !== w.R && S.phase === 'restart') {
    w.R = R; w.bk = null;
    if (R.kind === 'corner') { crowdEvent('clap', R.team, 0, 2.6); crowdSay('cheer', R.team, .6); if (C.miss && C.t - C.miss.at < .6) fsLater(.75, 'miss', C.miss.ti); }
    else if (R.kind === 'goalkick') { if (C.miss && C.t - C.miss.at < .6) fsLater(.8, 'miss', C.miss.ti); }
    else if (R.kind === 'free') { crowdEvent('angry', R.team, 0, 3.2); if (B.foulOnUs) crowdSay('boo', R.team, R.pen ? 1 : .6); }
  }
  if (!R) w.R = null;
  // ----- a card
  if (R && R.bk && R.stage === 'book' && R.bk.t && R.bk !== w.bk) {
    const K = R.bk, off = K.p.team.idx; if (K.k === 'warn') w.bk = K;
    else if (K.k === 'yellow' && K.t > 1) { w.bk = K; crowdEvent('angry', off, 0, 3); crowdEvent('clap', 1 - off, 0, 2); if (B.cardForUs) crowdSay('boo', off, .7); }
    else if (K.k === 'red' && K.t > 3.4) { w.bk = K; crowdEvent('heads', off, 0, 5); crowdEvent('angry', off, 0, 7); crowdEvent('cheer', 1 - off, 0, 3); crowdSay('cheer', 1 - off, 1); if (B.cardForUs) crowdSay('boo', off, 1); fsLater(.75, 'red', off); }
  }
  // ----- half time, full time
  if (S.phase !== w.phase) {
    const was = w.phase; w.phase = S.phase; w.pt = 0; if (S.phase === 'goal' && goalMode === 'off') fsLater(1.3, 'goal', S.celebrate.T.idx); const lead = T[me < 0 ? 0 : me].score - T[me < 0 ? 1 : 1 - me].score, m = me < 0 ? 0 : me;
    if ((S.phase === 'half' || S.phase === 'ft') && was) { if (B.losingBadly && lead <= -B.losingBadly) { crowdEvent('angry', m, 0, 5); crowdSay('boo', m, 1); } else { crowdEvent('clap', 0, 0, 5); crowdEvent('clap', 1, 0, 5); crowdSay('clap', m, .9); } if (S.phase === 'ft' && lead) { const v = lead > 0 ? m : 1 - m; crowdEvent('cheer', v, 0, 8); crowdEvent('heads', 1 - v, 0, 8); crowdSay('goal', v, .8); } fsLater(.85, S.phase, m); if (S.phase === 'half' && Math.abs(lead) < 3) { C.wave = 13; C.waveX = 0; } }
  }
  // ----- a penalty: their hearts in their mouths
  const P = penP(); if (P && S.phase === 'pens' && !P.end && P.stage !== 'result' && P.stage !== 'done') { crowdEvent('nerve', 0, 0, .3); crowdEvent('nerve', 1, 0, .3); const e = P.s > 0 ? 1 : 0; C.tm.rise[e] = Math.max(C.tm.rise[e], .3); if (P.humanKeeps && B.theirPenalty && P.shooter !== w.pen && (P.stage === 'wait')) { w.pen = P.shooter; crowdEvent('angry', me, 0, 1.6); crowdSay('boo', me, .8); } }
  // ----- their own team passing it about at the back and getting nowhere
  if (S.phase === 'play') {
    const o = b.owner, tm = o ? o.team.idx : -1, own = tm >= 0 && (T[tm].dir === 1 ? b.x < CX : b.x > CX);
    if (tm >= 0 && (tm !== w.passT || !own)) { w.passT = tm; w.pass = 0; } else if (w.passT >= 0) w.pass += dt;
    if (B.slowPassing && w.passT === me && w.pass > (B.slowPassingAfter || 22)) { w.pass = 0; crowdEvent('angry', me, 0, 4.5); crowdSay('boo', me, .75); }
    // singing, when nothing much is happening: more when they're not losing, theirs as well as yours
    const near = Math.min(b.x, PW - b.x) < 700; w.calm = near ? 0 : w.calm + dt; w.sing -= dt;
    if (w.sing < 0 && w.calm > 1 && Math.max(...C.tm.sing, ...C.tm.cheer, ...C.tm.heads) <= 0) { const d = [0, 1].map(i => (i === me ? 1.6 : 1) * (T[i].score >= T[1 - i].score ? 1.3 : .6)), i = crnd() * (d[0] + d[1]) < d[0] ? 0 : 1; crowdSing(i); w.sing = crn(13, 24); }
    // the wave, when it's as good as won
    w.wave -= dt; if (w.wave < 0) { w.wave = crn(40, 80); if (Math.abs(T[0].score - T[1].score) >= 2 && S.clock > S.matchLen * .4) { C.wave = 13; C.waveX = 0; crowdSay('clap', me, .5); } }
    // and going home
    const V = CDATA.leaveEarly || { losingBy: 3, from: .75 }; for (let i = 0; i < 2; i++) if (S.clock > S.matchLen * V.from && T[1 - i].score - T[i].score >= V.losingBy) C.gone[i] = Math.min(.9, C.gone[i] + dt * LEAVE);
  }
  w.pt += dt; fsWait(dt);
}
function crowdSing(ti, n = crnd() < .5 ? 'chant' : 'claps', v = 1) { const d = 8.6 * (n === 'chant' ? 1 : 1); if (S.phase === 'play' || S.phase === 'kickoff' || S.fs) { crowdEvent('sing', ti, 0, d); CROWD.beat = 0; crowdSay(n, ti, v); } }
// ----- the picture cuts to the fans. Only when play has stopped: the match waits, exactly as it was, and a click, Space or Enter skips it -----
let fanMode = 'always';
try { const m = localStorage.getItem('jl-fans'); if (['always', 'some', 'off'].includes(m)) fanMode = m; } catch (e) {}
const fsOn = () => !!(S.fs && S.fs.on), fsDice = p => !S.demo && fanMode !== 'off' && !!GL.r && crnd() < p * (fanMode === 'some' ? .4 : 1);
function fsGo(shots, o = {}) { const F = S.fs = { sh: shots.filter(Boolean), i: -1, t: 0, w: o.now ? 0 : .24, hold: o.hold !== false, done: o.done, on: false, out: 0, all: 0, live: o.live }; if (!F.sh.length) { S.fs = null; return false; } if (!o.now) wipe(); return true; }
function fsNext(F) { F.i++; F.t = 0; const s = F.sh[F.i]; if (s.star !== false) CROWD.tTifo = CROWD.tifo = CROWD.cards = 0; s.in && s.in(); if (s.star !== false) starSet(s.x, s.y); else starOff(); }
function fsEnd() { const F = S.fs; if (!F) return; S.fs = null; starOff(); if (F.hint) $('hint').classList.remove('off'); if (F.done) F.done(); }
function fsSkip() { const F = S.fs; if (!F || !F.on || F.all < .25) return false; if (!F.out) { F.out = .24; wipe(); } return true; }
// true: the match waits
function fsTick(dt) {
  const F = S.fs; if (!F) return false;
  if (F.live && !F.live()) { fsEnd(); return false; }
  if (!F.on) { F.w -= dt; if (F.w > 0) return false; F.on = true; F.hint = !$('hint').classList.contains('off'); $('hint').classList.add('off'); fsNext(F); return F.hold; }
  F.t += dt; F.all += dt;
  if (F.out) { F.out -= dt; if (F.out <= 0) { const h = F.hold; fsEnd(); return h; } return F.hold; }
  const s = F.sh[F.i], last = F.i === F.sh.length - 1;
  if (last ? F.t > s.d - .24 : F.t > s.d) { if (last) { F.out = .24; wipe(); } else fsNext(F); }
  return F.hold;
}
// one shot of a team's fans. kind: 'close' (two or three of them), 'group', 'wide'
function fsShot(ti, kind, d, set) {
  const pool = []; for (const ch of CROWD.stands) for (let i = 0; i < ch.near.count; i++) { const f = ch.fans[i]; if (f.aff === ti && !f.kid && f.r >= 1 && f.r <= (kind === 'wide' ? 6 : 5) && Math.abs(f.to) > 34 && (kind !== 'wide' || f.st.roof) && (f.st.ax === 'y' ? Math.abs(f.a - CY) > (kind === 'wide' ? 330 : 150) && f.a > 60 && f.a < PH - 60 : f.a > 40 && f.a < PW - 40 && Math.abs(f.along - CROWD.cut) * PW > 130)) pool.push(f); }
  if (!pool.length) return null; const pairs = pool.filter(f => f.pair), f = (pairs.length && crnd() < .55 ? pairs : pool)[Math.floor(crnd() * (pairs.length && crnd() < .55 ? pairs.length : pool.length))] || pool[0];
  const s = crnd() < .5 ? -1 : 1, K = { close: [176, 160, 17, 9], group: [262, 236, 19, 20], wide: [430, 380, 28, 46] }[kind];
  return { x: f.x, y: f.y, d, in: set, cam: k => {
    const R = lerp(K[0], K[1], k), a = s * lerp(-K[3], K[3], k), n = [Math.sin(f.st.face), Math.cos(f.st.face)], side = [Math.cos(f.st.face), -Math.sin(f.st.face)], z = f.z + 26;
    return [f.x + n[0] * R + side[0] * a, f.y + n[1] * R + side[1] * a, z + (kind === 'wide' ? 40 : 16), f.x, f.y, z + (kind === 'close' ? 5 : kind === 'wide' ? 24 : 4), K[2]];
  } };
}
const moodNow = (k, ti, d = 4) => () => { crowdEvent(k, ti, 0, d); CROWD.m[k][ti] = 1; };
function fsCam() {
  const F = S.fs, s = F.sh[Math.max(0, F.i)], v = s.cam(clamp(F.t / s.d, 0, 1)), c = GL.cam;
  c.fov = v[6]; c.near = 6; c.updateProjectionMatrix(); c.position.set(v[0], v[2], v[1]); c.lookAt(v[3], v[5], v[4]); c.updateMatrixWorld(); _a.set(clamp(v[3], 0, PW), 0, clamp(v[4], 0, PH)); placeSun();
}
// looking up at one end (e: 0 left, 1 right) from a to the side of it, moving in. Wider on an upright phone, so the words fit
function fsEndCam(e, a, from, to, k) {
  const st = STANDS[2 + e], [x, y] = stPt(st, CY, 90), R = lerp(from, to, ease(k));
  return [x + Math.sin(st.face) * R, y + a * lerp(1, .6, k), lerp(150, 135, k), x, y, 104, Math.min(82, Math.atan(Math.tan(Math.PI / 9) * Math.max(1, 1.35 * H / W)) * 360 / Math.PI)];
}
// before the kick-off: the tifo goes up at one end, the cards at the other (in the cup you've seen them by now, as the teams came out)
function fsKickoff() {
  const C = CROWD; C.tTifo = 7.5; C.tifo = 0; C.cards = 0; crowdSing(0, 'chant', .9); if (cuPlaying() || !fsDice(1)) return;
  const end = (e, d, a, from, to, set) => { const [x, y] = stPt(STANDS[2 + e], CY, 90); return { x, y, d, star: false, in: set, cam: k => fsEndCam(e, a, from, to, k) }; };
  fsGo([end(C.left, 3.1, -150, 930, 760), end(1 - C.left, 1.9, 130, 900, 800, () => { C.tTifo = Math.max(C.tTifo, 3.5); C.cards = Math.max(C.cards, .35); crowdEvent('sing', 1, 0, 4); })], { now: true, done: () => { toast('Kick off'); } });
}
// after a goal: whoever scored, then now and then the others
function fsGoal(C) {
  if (!fsDice(.9)) return false; const t = C.T.idx, me = S.human;
  return fsGo([fsShot(t, crnd() < .35 ? 'wide' : crnd() < .6 ? 'group' : 'close', 1.75, moodNow('cheer', t, 5)), crnd() < (t === me ? .3 : .5) ? fsShot(1 - t, crnd() < .5 ? 'close' : 'group', 1.35, moodNow('heads', 1 - t, 4)) : null], { done: () => { if (S.phase === 'goal' && S.celebrate === C) gsNext(C, true); } });
}
// a penalty: the nerves before it, and what it did to them
function fsPre(P) { const c = penCrit(P); if (P.cut || !fsDice(P.match ? .9 : c ? .6 : P.n ? .28 : .6)) return false; const a = P.humanKeeps || crnd() < .4 ? 1 - P.shootT : P.shootT, q = [fsShot(a, crnd() < .6 ? 'close' : 'group', 1.8, moodNow('nerve', a, 3))]; if (c && crnd() < .5) q.push(fsShot(1 - a, 'close', 1.4, moodNow('nerve', 1 - a, 3))); return fsGo(q, { live: () => S.phase === 'pens' && S.pens === P }); }
function fsPost(P, wn) {
  const c = wn >= 0 || P.crit; if (P.cel || !fsDice(c ? .85 : .4)) return false; const J = P.res === 'goal' ? P.shootT : 1 - P.shootT, joy = fsShot(J, crnd() < .5 ? 'group' : 'close', 1.6, moodNow('cheer', J, 4)), sad = fsShot(1 - J, 'close', 1.5, moodNow('heads', 1 - J, 4));
  return fsGo(c ? (crnd() < .5 ? [joy, sad] : [sad, joy]) : [crnd() < .55 ? joy : sad], { live: () => S.phase === 'pens' && S.pens === P });
}
// the ones that come a moment after something: a near miss (once the ball's gone out), a red card, half time, the final whistle
function fsLater(wait, why, ti) { if (!S.fs) CROWD.fsQ = { wait, why, ti, R: S.restart, ph: S.phase }; }
function fsWait(dt) {
  const Q = CROWD.fsQ; if (!Q) return; Q.wait -= dt; const free = () => S.phase === Q.ph && S.restart === Q.R && (!Q.R || ['watch', 'walk', 'book'].includes(Q.R.stage)); if (!free()) { CROWD.fsQ = null; return; } if (Q.wait > 0) return; CROWD.fsQ = null;
  if (S.fs || !fsDice({ miss: .75, red: .9, half: .8, ft: .9, goal: .9 }[Q.why] || .5)) return; const T = S.teams, t = Q.ti, o = { live: free };
  if (Q.why === 'miss') fsGo([fsShot(t, crnd() < .55 ? 'close' : 'group', 1.5, moodNow('heads', t, 2.6))], o);
  else if (Q.why === 'red') fsGo([fsShot(t, crnd() < .5 ? 'close' : 'group', 1.7, () => { CROWD.tm.heads[t] = 0; CROWD.m.heads[t] = 0; moodNow('angry', t, 4)(); })], o);
  else if (Q.why === 'goal') fsGo([fsShot(t, 'group', 1.7, moodNow('cheer', t, 4))], o);
  else if (Q.why === 'half') fsGo([fsShot(t, 'wide', 1.7)], o);
  else { const w = T[0].score === T[1].score ? -1 : T[0].score > T[1].score ? 0 : 1; if (w < 0) fsGo([fsShot(t, 'group', 1.3, moodNow('clap', t))], o); else fsGo([fsShot(w, 'group', 1.4, moodNow('cheer', w, 6))], o); }
}
// ----- the ball out of play: it carries on (off the boards, into the side netting or the crowd), a ball boy brings a spare
// ball to whoever takes the restart, and the first ball is fetched back in the background. Nothing jumps or vanishes.
const BB_POSTS = [[PW * .18, -95, Math.PI / 2], [PW * .5, -95, Math.PI / 2], [PW * .82, -95, Math.PI / 2], [PW * .18, PH + 95, -Math.PI / 2], [PW * .5, PH + 95, -Math.PI / 2], [PW * .82, PH + 95, -Math.PI / 2],
  [-116, CY - 430, 0], [-116, CY + 430, 0], [PW + 116, CY - 430, Math.PI], [PW + 116, CY + 430, Math.PI]];
const BB = { boys: [], dead: [], hit: null, parts: null, rig: null };
function bbReset() {
  if (!BB.parts) return;
  for (const d of BB.dead) d.m.visible = false;
  BB.dead = []; BB.hit = null;
  BB.boys.forEach((k, i) => { const [x, y, f] = BB_POSTS[i]; Object.assign(k, { x, y, hx: x, hy: y, face: f, st: 'post', t: 0, kneel: 1, walkPh: 0, task: null, give: false, holdBall: true }); k.spare = k.mesh0; k.spare.visible = true; });
}
// where a dead ball can be: the grass, a step of a stand
function floorAt(x, y) {
  const { D, H, h0 } = TER;
  for (const st of STANDS) {
    const a = st.ax === 'x' ? x : y, d = st.sg * ((st.ax === 'x' ? y : x) - st.front);
    if (a < st.a0 || a > st.a1 || d < 0) continue;
    return h0 + Math.min(st.rows - 1, Math.floor(d / D)) * H;
  }
  return 0;
}
// the walls a dead ball can hit: advertising boards, the stands' front barriers and back walls
const DEAD_WALLS = [
  { ax: 'y', v: -80, s: -1, h: 16 }, { ax: 'y', v: PH + 80, s: 1, h: 16 }, { ax: 'x', v: -104, s: -1, h: 16 }, { ax: 'x', v: PW + 104, s: 1, h: 16 },
  { ax: 'y', v: -109, s: -1, h: 29 }, { ax: 'y', v: PH + 109, s: 1, h: 29 }, { ax: 'x', v: -121, s: -1, h: 29, lim: 1 }, { ax: 'x', v: PW + 121, s: 1, h: 29, lim: 1 },
  { ax: 'y', v: -118 - 13 * TER.D, s: -1, h: 300 }, { ax: 'y', v: PH + 118 + 8 * TER.D, s: 1, h: 160 }, { ax: 'x', v: -130 - 12 * TER.D, s: -1, h: 300 }, { ax: 'x', v: PW + 130 + 12 * TER.D, s: 1, h: 300 }
];
function deadStep(D, dt) {
  const ox = D.x, oy = D.y, oz = D.z;
  D.vz -= GRAV * D.gf * dt; D.x += D.vx * dt; D.y += D.vy * dt; D.z += D.vz * dt;
  let hit = 0;
  for (const w of DEAD_WALLS) {
    const p0 = w.ax === 'x' ? ox : oy, p1 = w.ax === 'x' ? D.x : D.y, side = w.ax === 'x' ? D.y : D.x;
    if (w.lim && (side < -114 || side > PH + 114)) continue;
    if ((p0 - w.v) * w.s < 0 && (p1 - w.v) * w.s >= 0 && D.z < w.h) {
      if (w.ax === 'x') { D.x = w.v - w.s * .5; hit = Math.abs(D.vx); D.vx *= -.3; D.vy *= .65; } else { D.y = w.v - w.s * .5; hit = Math.abs(D.vy); D.vy *= -.3; D.vx *= .65; }
      D.vz *= .7;
    }
  }
  // the goals from outside: the posts and bar, then the netting (which gives)
  const fh = frameHit(D, ox, oy, oz); if (fh) { hit = Math.max(hit, fh.vn); netStrike(fh); }
  netBall(D, dt, false);
  const fl = floorAt(D.x, D.y);
  if (D.z < fl) {
    if (oz >= fl - 2) { D.z = fl; if (D.vz < -50) { hit = Math.max(hit, -D.vz * .6); D.vz *= -(fl > 0 ? .3 : .5); } else D.vz = 0; }
    else { D.x = ox; D.y = oy; D.vx *= -.3; D.vy *= -.3; D.z = Math.max(D.z, fl); }   // into the riser of a step: knocked back
  }
  if (D.z <= fl + .5) { const f = Math.exp(-(fl > 0 ? 7 : 2.4) * dt); D.vx *= f; D.vy *= f; }
  D.roll += hyp(D.vx, D.vy) * dt;
  if (hit > 160) sfx('thud', Math.min(1, hit / 600));
  return fl;
}
// the ball goes dead: it carries on as a second ball (the ball boy's spare becomes the match ball)
function makeDead(b, mesh) {
  const D = { m: mesh, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, gf: b.gf || 1, roll: 0, st: 'fly', t: 0, by: null, q: new THREE.Quaternion() };
  mesh.visible = true; mesh.quaternion.copy(GL.ball.quaternion); BB.dead.push(D); return D;
}
function deadTick(dt) {
  for (const D of BB.dead.slice()) {
    D.t += dt;
    if (D.st === 'fly') {
      const fl = deadStep(D, dt), sp = hyp(D.vx, D.vy, D.vz);
      // in the stand: the fans nearby get up and reach for it, then someone throws it back down to a ball boy
      // (it comes down within reach of the fans: someone gets a hand to it, it doesn't bounce back out)
      if (fl > 0 && (sp < 60 || D.t > 1.6 || (D.z < fl + 50 && sp < 760))) { D.st = 'crowd'; D.t = 0; D.vx = D.vy = D.vz = 0; BB.hit = { x: D.x, y: D.y, w: 0, t: 0 }; }
      else if (fl === 0 && sp < 12 && D.z < .5) { D.st = 'rest'; D.t = 0; }
    } else if (D.st === 'crowd') {
      if (D.t > .75 && D.t < 1.25) D.z = floorAt(D.x, D.y) + lerp(0, 34, ease((D.t - .75) / .35));   // picked up
      if (D.t >= 1.25) {
        const k = bbFor(D.x, D.y);
        if (k) { k.task = { kind: 'catch', D }; D.st = 'thrown'; D.t = 0; D.from = [D.x, D.y, D.z]; D.by = k; D.T = clamp(hyp(k.x - D.x, k.y - D.y) / 330, .7, 1.4); }
      }
    } else if (D.st === 'thrown') {
      const k = D.by, u = Math.min(1, D.t / D.T), h = bbHand(k);
      D.x = lerp(D.from[0], h[0], u); D.y = lerp(D.from[1], h[1], u); D.z = lerp(D.from[2], h[2], u) + 4 * (40 + D.T * 30) * u * (1 - u);
      D.roll += 300 * dt;
      if (u >= 1) { D.st = 'held'; k.spare = D.m; k.task = null; BB.dead.splice(BB.dead.indexOf(D), 1); }
    } else if (D.st === 'rest') {
      if (!D.by) { const k = bbFor(D.x, D.y); if (k) { D.by = k; k.task = { kind: 'fetch', D }; } }
    }
  }
  if (BB.hit) { const H = BB.hit; H.t += dt; H.w = H.t < .3 ? ease(H.t / .3) : H.t > 1.9 ? Math.max(0, 1 - (H.t - 1.9) / .6) : 1; if (H.t > 2.5) BB.hit = null; }
}
// the ball boy to fetch a dead ball: the nearest one who has given his ball away (wait for him if he's still busy)
function bbFor(x, y) {
  let best = null, bd = 1e9;
  for (const k of BB.boys) { if (k.spare || k.task) continue; const d = hyp(k.hx - x, k.hy - y); if (d < bd) { bd = d; best = k; } }
  return best && !best.give ? best : null;
}
// where a ball boy's hands are (the ball he holds sits there)
function bbHand(k) {
  const R = BB.rig; if (!R) return [k.x, k.y, 20];
  bbPose(k); R.hand.getWorldPosition(_a); return [_a.x, _a.z, _a.y - BR];
}
// ----- the ball boys: kneeling at their posts with a ball, standing to throw, walking to fetch -----
function buildBallBoys() {
  const legs = (len, w) => { const g = new THREE.BoxGeometry(w, len, w); g.translate(0, -len / 2, 0); return g; };
  const ink = PAL.inkDark;
  const P = BB.parts = {
    thighL: [legs(7.5, 4.2), ink], thighR: [legs(7.5, 4.2), ink], shinL: [legs(7.5, 3.8), ink], shinR: [legs(7.5, 3.8), ink],
    torso: [(() => { const g = new THREE.BoxGeometry(10.5, 13, 6.5); g.translate(0, 6.5, 0); return g; })(), PAL.ochreGold],
    head: [(() => { const g = new THREE.SphereGeometry(4.1, 8, 6); g.translate(0, 4.4, .3); return g; })(), KIT.clay],
    hair: [(() => { const g = new THREE.SphereGeometry(4.4, 8, 4, 0, TAU, 0, Math.PI * .55); g.translate(0, 4.9, -.4); return g; })(), KIT.ink],
    armL: [legs(11.5, 3.2), ink], armR: [legs(11.5, 3.2), ink]
  };
  for (const k in P) { const im = new THREE.InstancedMesh(P[k][0], mat(P[k][1], 'l'), BB_POSTS.length); im.castShadow = true; im.userData.dyn = true; im.frustumCulled = false; GL.scene.add(im); P[k] = im; }
  // the rig: one set of joints, posed for each boy in turn
  const N = () => new THREE.Object3D(), R = BB.rig = { root: N(), pelvis: N(), torso: N(), neck: N(), hipL: N(), hipR: N(), kneeL: N(), kneeR: N(), shL: N(), shR: N(), hand: N() };
  R.root.add(R.pelvis); R.pelvis.add(R.torso, R.hipL, R.hipR); R.torso.add(R.neck, R.shL, R.shR); R.hipL.add(R.kneeL); R.hipR.add(R.kneeR);
  R.hipL.position.set(-2.6, 0, 0); R.hipR.position.set(2.6, 0, 0); R.kneeL.position.y = -7.5; R.kneeR.position.y = -7.5;
  R.neck.position.y = 13; R.shL.position.set(-6.6, 12, 0); R.shR.position.set(6.6, 12, 0);
  R.hand.position.set(6.6, 12, 0); R.torso.add(R.hand);
  GL.ball.userData.dyn = true;   // (kept out of the static merge, as are the spares)
  BB_POSTS.forEach(() => { const m = GL.ball.clone(); m.visible = false; GL.scene.add(m); BB.boys.push({ mesh0: m, spare: null }); });
  bbReset();
}
// the pose: kneeling (one knee down) or standing; walking legs; the arms by what he's doing
function bbPose(k) {
  const R = BB.rig, kn = k.kneel, w = k.walk || 0, s = Math.sin(k.walkPh), th = k.throwT;
  R.root.position.set(k.x, 0, k.y); R.root.rotation.set(0, Math.PI / 2 - k.face, 0);
  const bend = k.bend || 0;
  R.pelvis.position.y = lerp(15, 8.4, kn) - bend * 3.5;
  // legs: kneeling, the left foot planted forward and the right knee on the grass; walking, a simple swing
  R.hipL.rotation.x = -lerp(s * .5 * w + bend * .9, 1.45, kn); R.kneeL.rotation.x = lerp(Math.max(0, -s) * .7 * w + bend * 1.5, 1.45, kn);
  R.hipR.rotation.x = -lerp(-s * .5 * w + bend * .9, .05, kn); R.kneeR.rotation.x = lerp(Math.max(0, s) * .7 * w + bend * 1.5, 1.6, kn);
  R.torso.rotation.x = lerp(.06, .2, kn) + bend * .75 + (th != null ? (th < .3 ? -.25 * ease(th / .3) : .3 * ease(Math.min(1, (th - .3) / .15))) : 0);
  // arms: holding the ball in front at the chest; a two-handed throw back over the head and forward; an underarm roll
  let a = k.holdBall ? 1.05 : .1 + Math.abs(s) * .3 * w, spread = k.holdBall ? -.32 : .08;
  if (th != null) {
    if (k.roll) a = th < .3 ? lerp(1.05, -.7, ease(th / .3)) : lerp(-.7, 1.1, ease(Math.min(1, (th - .3) / .14)));
    else a = th < .3 ? lerp(1.05, 3.05, ease(th / .3)) : lerp(3.05, 1.5, ease(Math.min(1, (th - .3) / .14)));
  }
  if (bend > .3 && !k.holdBall) { a = 1.2 * bend; spread = -.25; }
  R.shL.rotation.set(-a, 0, -spread); R.shR.rotation.set(-a, 0, spread);
  // the ball sits between the hands
  R.hand.position.set(0, 12 + Math.cos(a) * -11.5 * 1, Math.sin(a) * 11.5 + 4.5);
  R.root.updateMatrixWorld(true);
}
function bbRender() {
  if (!BB.parts) return;
  const R = BB.rig, P = BB.parts, M = new THREE.Matrix4();
  const put = (k, node, i, off) => { M.copy(node.matrixWorld); if (off) M.multiply(off); P[k].setMatrixAt(i, M); };
  BB.boys.forEach((k, i) => {
    bbPose(k);
    put('thighL', R.hipL, i); put('thighR', R.hipR, i); put('shinL', R.kneeL, i); put('shinR', R.kneeR, i); put('torso', R.torso, i);
    put('head', R.neck, i); put('hair', R.neck, i); put('armL', R.shL, i); put('armR', R.shR, i);
    if (k.spare) { R.hand.getWorldPosition(_a); k.spare.position.set(_a.x, _a.y, _a.z); k.spare.visible = true; }
  });
  for (const k in P) P[k].instanceMatrix.needsUpdate = true;
  for (const D of BB.dead) { const dx = D.x - D.m.position.x, dz = D.y - D.m.position.z, d = hyp(dx, dz); if (d > .01 && d < 60) { _a.set(dz, 0, -dx).normalize(); _q.setFromAxisAngle(_a, d / BR); D.m.quaternion.premultiply(_q); } D.m.position.set(D.x, D.z + BR, D.y); D.m.visible = true; }
}
// what each boy does every frame: walk to a ball and pick it up, catch one thrown back from the crowd, go back and kneel
function bbTick(dt) {
  if (!BB.parts) return;
  for (const k of BB.boys) {
    k.t += dt; const T = k.task;
    let tx = k.hx, ty = k.hy, wantKneel = !k.give && !T, run = false;
    if (k.throwT != null) { k.throwT += dt; if (k.throwT > .75) { k.throwT = null; k.roll = false; } }
    if (T && T.kind === 'fetch') {
      const D = T.D;
      if (!T.got) {
        tx = D.x; ty = D.y; run = true;
        if (hyp(k.x - D.x, k.y - D.y) < 11) { k.bend = Math.min(1, (k.bend || 0) + dt * 4); if (k.bend >= 1) { T.got = true; D.st = 'held'; BB.dead.splice(BB.dead.indexOf(D), 1); k.spare = D.m; k.holdBall = true; } }
      } else { k.bend = Math.max(0, (k.bend || 0) - dt * 4); if (hyp(k.x - k.hx, k.y - k.hy) < 3) k.task = null; }
    } else if (T && T.kind === 'catch') { wantKneel = false; k.holdBall = true; tx = k.x; ty = k.y; }
    else if (!k.give) k.bend = Math.max(0, (k.bend || 0) - dt * 4);
    if (k.give) { wantKneel = false; tx = k.x; ty = k.y; }
    const dx = tx - k.x, dy = ty - k.y, d = hyp(dx, dy);
    if (d > 2 && !(T && T.kind === 'fetch' && !T.got && d < 11)) {
      const sp = Math.min(run ? 150 : 110, d * 4); k.x += dx / d * sp * dt; k.y += dy / d * sp * dt; k.walk = Math.min(1, (k.walk || 0) + dt * 6); k.walkPh += sp * dt * .16;
      k.face += angDiff(k.face, Math.atan2(dy, dx)) * Math.min(1, dt * 10); k.kneel = Math.max(0, k.kneel - dt * 4);
    } else {
      k.walk = Math.max(0, (k.walk || 0) - dt * 6);
      const [, , f0] = BB_POSTS[BB.boys.indexOf(k)];
      if (!k.give && !(T && T.kind === 'catch')) k.face += angDiff(k.face, f0) * Math.min(1, dt * 6);
      k.kneel += ((wantKneel && d <= 2 ? 1 : 0) - k.kneel) * Math.min(1, dt * 5);
    }
    if (!k.spare && !k.give) k.holdBall = false;
  }
}
// pick the ball boy to bring the ball: one holding a spare, near where it's needed
// (must: there has to be one, so take a boy on his way back with a ball, or give the oldest dead ball to the nearest one free)
function bbGiver(x, y, must) {
  const near = ok => { let best = null, bd = 1e9; for (const k of BB.boys) { if (k.give || !ok(k)) continue; const d = hyp(k.hx - x, k.hy - y); if (d < bd) { bd = d; best = k; } } return best; };
  let k = near(q => q.spare && !q.task);
  if (k || !must) return k;
  k = near(q => q.spare); if (k) { k.task = null; return k; }
  const D = BB.dead[0]; k = D && (D.by && !D.by.give ? D.by : near(q => !q.task));
  if (k) { BB.dead.shift(); if (D.by) D.by.task = null; k.spare = D.m; k.holdBall = true; }
  return k || null;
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

// ----- the players: one smooth body, made in Blender (model.js), skinned to the skeleton the animations already drive.
// Twelve bones follow the game's joints; the kit is coloured per player by region (the shirt from its texture). -----
const INMEM = { willReadFrequently: true };     // a canvas that's painted in memory, not on the graphics card: it gets into a texture much faster, and a match starts with 25 of them
function shirtTex(p) {
  const k = p.team.kit, gk = p.gk, base = gk ? k.gk : k.shirt, trim = gk ? PAL.inkDark : k.trim;
  const c = document.createElement('canvas'); c.width = 384; c.height = 128;
  const draw = () => {
    const g = c.getContext('2d', INMEM), w = 384, h = 128;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (!gk && k.pat) {
      g.fillStyle = k.trim; g.strokeStyle = k.trim;
      if (k.pat === 1) for (let i = 1; i < 12; i += 2) g.fillRect((i - .5) * w / 12, 0, w / 12, h);
      else if (k.pat === 2) for (let j = 1; j < 7; j += 2) g.fillRect(0, j * h / 7, w, h / 7);
      else if (k.pat === 3) for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) { if ((i + j) % 2) g.fillRect(i * w / 16, j * h / 6, w / 16 + .5, h / 6 + .5); }
      else if (k.pat === 4) { g.lineWidth = 40; for (const o of [0, w, -w]) { g.beginPath(); g.moveTo(.15 * w + o, -10); g.lineTo(-.15 * w + o, h + 10); g.stroke(); } }
      else if (k.pat === 5) g.fillRect(0, 0, w / 2, h);
    }
    g.font = '66px "Turf 11", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 10; g.strokeStyle = base; g.strokeText(p.num, w / 2, h * .42);
    g.fillStyle = trim; g.fillText(p.num, w / 2, h * .42);
    if (p.name) { const t = p.name.toUpperCase(); g.font = '18px "Turf 11", sans-serif'; g.lineWidth = 6; g.strokeText(t, w / 2, 13, 104); g.fillText(t, w / 2, 13, 104); }
    // the badge: a small triangle on the left of the chest
    const bx = w * .1; g.fillStyle = gk ? PAL.paperCream : trim;
    g.beginPath(); g.moveTo(bx - 7, 25); g.lineTo(bx + 7, 25); g.lineTo(bx, 37); g.closePath(); g.fill();
  };
  draw();
  return { t: texOf(c), draw };
}
// (the model's head top, standing: its top in the rest pose plus the .4 the standing skeleton sits higher)
const M_PER_U = .0352, BODY_H = ((window.TURF_MODEL && TURF_MODEL.top) || 52.65) * M_PER_U + .4 * M_PER_U, HT_DEF = 1.8;
const htOf = p => clamp(p.st && Number.isFinite(p.st.ht) ? p.st.ht : HT_DEF, 1.5, 2.15);
function scaledRig(p, R) {
  const s = htOf(p) / BODY_H;
  // the pivot: under his hips, down at the lowest part of him (the ground when he's standing; mid-air in a dive)
  let lo = Math.min(R.o[2], R.hc[2]);
  for (const L of R.legs) lo = Math.min(lo, L.heel[2], L.toe[2], L.knee[2]);
  for (const A of R.arms) lo = Math.min(lo, A.hand[2], A.el[2]);
  const px = R.o[0], py = R.o[1], pz = Math.max(0, lo - 2.1);
  p.vs = { px, py, pz, s };
  const f = v => [px + (v[0] - px) * s, py + (v[1] - py) * s, pz + (v[2] - pz) * s];
  return { s, o: f(R.o), neck: f(R.neck), hc: f(R.hc), u2: R.u2, r2: R.r2, f2: R.f2, uh: R.uh, rh: R.rh, fh: R.fh, cw: f(R.cw), rp: R.rp, fp: R.fp, rc: R.rc, fc: R.fc,
    legs: R.legs.map(L => ({ hip: f(L.hip), knee: f(L.knee), ank: f(L.ank), heel: f(L.heel), toe: f(L.toe) })), arms: R.arms.map(A => ({ sh: f(A.sh), el: f(A.el), hand: f(A.hand) })) };
}
const BONES = ['torso', 'head', 'uarmR', 'farmR', 'uarmL', 'farmL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL', 'chest'];
const MD = {}, PMAT = new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0 }), X = new THREE.Object3D();
// people's light off the grass: just as bright but nearly neutral (full green looks like a stain on a pale shirt or fair hair)
const SOFT = THREE.ShaderChunk.lights_pars_begin.replace('mix( hemiLight.groundColor,', 'mix( mix( hemiLight.groundColor, vec3( 1.05, 1.0, .9 ) * dot( hemiLight.groundColor, vec3( .2126, .7152, .0722 ) ), .85 ),');
PMAT.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', SOFT); };
const b64a = (s, T) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
const _y = new THREE.Vector3(), _z = new THREE.Vector3(), _x = new THREE.Vector3(), _yr = new THREE.Vector3(), _zr = new THREE.Vector3(), _bq = new THREE.Quaternion();
// a bone's frame (origin, then its x, y, z axes, all in game axes, times the height scale) as a matrix in scene axes
function frameM(m, o, X, Y, Z, s) { m.set(X[0] * s, Y[0] * s, Z[0] * s, o[0], X[2] * s, Y[2] * s, Z[2] * s, o[2], X[1] * s, Y[1] * s, Z[1] * s, o[1], 0, 0, 0, 1); }
// a limb's frame: along the limb, turned with it from its resting direction (relative to the torso) so it never twists
function limbM(m, R, A, Bd, L, s, T) {
  _y.set(Bd[0], Bd[1], Bd[2]).normalize();
  T = T || [R.r2, R.u2, R.f2]; const tw = (l, out) => out.set(T[0][0] * l[0] + T[1][0] * l[1] + T[2][0] * l[2], T[0][1] * l[0] + T[1][1] * l[1] + T[2][1] * l[2], T[0][2] * l[0] + T[1][2] * l[1] + T[2][2] * l[2]);
  tw(L.y, _yr).normalize(); tw(L.z, _zr);
  _bq.setFromUnitVectors(_yr, _y); _z.copy(_zr).applyQuaternion(_bq); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
  frameM(m, A, _x.toArray(), _y.toArray(), _z.toArray(), s);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function boneFrames(R, s, out) {
  frameM(out[0], R.o, R.rp || R.r2, R.u2, R.fp || R.f2, s);
  frameM(out[1], R.neck, R.rh, R.uh, R.fh, s);
  frameM(out[12], R.cw, R.rc || R.r2, R.u2, R.fc || R.f2, s);
  for (let i = 0; i < 2; i++) {
    const A = R.arms[i], L = R.legs[i], k = MD.loc;
    // (arms turn from the chest, legs from the hips)
    const TA = [R.rc || R.r2, R.u2, R.fc || R.f2], TL = [R.rp || R.r2, R.u2, R.fp || R.f2];
    limbM(out[2 + i * 2], R, A.sh, sub(A.el, A.sh), k[2 + i * 2], s, TA); limbM(out[3 + i * 2], R, A.el, sub(A.hand, A.el), k[3 + i * 2], s, TA);
    limbM(out[6 + i * 3], R, L.hip, sub(L.knee, L.hip), k[6 + i * 3], s, TL); limbM(out[7 + i * 3], R, L.knee, sub(L.ank, L.knee), k[7 + i * 3], s, TL);
    limbM(out[8 + i * 3], R, L.ank, sub(L.toe, L.heel), k[8 + i * 3], s, TL);
  }
}
function modelInit() {
  const M = window.TURF_MODEL, q = 1 / M.q, g = new THREE.BufferGeometry();
  const geo = (D, skin) => {
    const pos = b64a(D.pos, Int16Array), nr = b64a(D.nrm, Int8Array), P = new Float32Array(pos.length), N = new Float32Array(nr.length);
    for (let i = 0; i < pos.length; i++) { P[i] = pos[i] * q; N[i] = -nr[i] / 127; }   // (model.js has them pointing inwards)
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    G.setIndex(new THREE.BufferAttribute(b64a(D.idx, Uint16Array), 1));
    if (skin) {
      const uv = b64a(D.uv, Uint16Array), U = new Float32Array(uv.length); for (let i = 0; i < uv.length; i++) U[i] = uv[i] / 32767;
      const si = b64a(D.si, Uint8Array), sw = b64a(D.sw, Uint8Array), W = new Float32Array(sw.length);
      // weights must add up to exactly 1: players stand a thousand units from the middle of the world, so even 0.4% shows
      for (let i = 0; i < sw.length; i += 4) { const t = sw[i] + sw[i + 1] + sw[i + 2] + sw[i + 3] || 1; for (let k = 0; k < 4; k++) W[i + k] = sw[i + k] / t; }
      const rg = b64a(D.reg, Uint8Array), RG = new Float32Array(rg.length), CO = new Float32Array(rg.length * 2), legs = [M.regions.shorts, M.regions.ushorts]; for (let i = 0; i < rg.length; i++) { RG[i] = rg[i]; if (!legs.includes(rg[i])) for (let k = 0; k < 4; k++) { const j = si[i * 4 + k]; if (j < 6 || j === 12) CO[i * 2 + (j > 1 && j < 6 ? 1 : 0)] += W[i * 4 + k]; } }   // (core: how much of it is his head and body, and his arms)
        G.setAttribute('core', new THREE.BufferAttribute(CO, 2));
      G.setAttribute('uv', new THREE.BufferAttribute(U, 2)); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(si), 4));
      G.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); G.setAttribute('reg', new THREE.BufferAttribute(RG, 1)); G.setAttribute('cut', new THREE.BufferAttribute(Float32Array.from(b64a(D.cut, Int8Array), v => v / 16), 2));
    }
    return G;
  };
  MD.geo = geo(M, true); MD.hair = M.hair.map(h => geo(h, false)); MD.reg = M.regions;
  MD.hy = M.rest.hc[2]; MD.hair = MD.hair.concat(HAIRSHAPE.map(h => hairShape(h, MD.hy)));
  { const G = new THREE.TorusGeometry(1, .085, 6, 28); G.rotateX(Math.PI / 2); G.scale(4.45, 7, 4.25); G.translate(-.1, MD.hy + 1.15, 0); MD.band = MD.hair.push(G) - 1; }   // a headband
  // the rest pose: torso and head square to the world; each limb's resting direction and its front, relative to the torso
  const Rr = M.rest, I = { r2: [0, 1, 0], u2: [0, 0, 1], f2: [1, 0, 0] }, loc = v => [v[1], v[2], v[0]];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const lim = (d, up) => { const y = nrm(d), r = up ? [0, 0, 1] : [1, 0, 0], k = r[0] * y[0] + r[1] * y[1] + r[2] * y[2]; return { y: loc(y), z: loc(nrm([r[0] - y[0] * k, r[1] - y[1] * k, r[2] - y[2] * k])) }; };
  MD.loc = [null, null];
  for (let i = 0; i < 2; i++) { const A = Rr.arms[i]; MD.loc.push(lim(sub(A.el, A.sh)), lim(sub(A.hand, A.el))); }
  for (let i = 0; i < 2; i++) { const L = Rr.legs[i]; MD.loc.splice(6 + i * 3, 0, lim(sub(L.knee, L.hip)), lim(sub(L.ank, L.knee)), lim(sub(L.toe, L.heel), true)); }
  const R0 = Object.assign({}, I, { o: Rr.o, cw: vA(Rr.o, I.u2, CH_W), neck: Rr.neck, hc: Rr.hc, rh: I.r2, uh: I.u2, fh: I.f2, legs: Rr.legs, arms: Rr.arms });
  MD.rest = BONES.map(() => new THREE.Matrix4()); boneFrames(R0, 1, MD.rest);
  MD.inv = MD.rest.map(m => m.clone().invert());
  // hair: one instanced mesh per style, coloured per player
  MD.hairM = MD.hair.map(G => { const m = new THREE.InstancedMesh(G, PMAT, 24); m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, _col.set(PAL.inkDark)); m.count = 0; GL.scene.add(m); return m; });
}
// more hairstyles, made from the three caps in model.js: [which cap, where each point goes (x side, y up, z front, from the middle of the head), a bun or tail: middle and size]
const fadeK = (y, k) => 1 - k * clamp((1.9 - y) / 1.3, 0, 1) - .22 * clamp((.6 - y) / 1.2, 0, 1);
const HAIRSHAPE = [
  [1, (x, y, z) => [x * .965, y * .965, z * .965]],                                                               // 3 very short
  [1, (x, y, z) => { const k = fadeK(y, .13); return [x * k, y, z * k]; }],                                       // 4 fade: nothing on the sides
  [2, (x, y, z) => { const k = fadeK(y, .16); return [x * k, y > 0 ? y * 1.1 : y, z * k]; }],                     // 5 curls on top, faded sides
  [0, (x, y, z) => { const f = y > 0 ? clamp((z + 1) / 5, 0, 1) : 0; return [x * .98, y * (1 + .3 * f), z * (1 + .06 * f)]; }],   // 6 quiff
  [0, (x, y, z) => { const b = y < 0 && z < 2 ? 1.5 : 1; return [x * 1.09, y * (y > 0 ? 1.08 : b), z * 1.06]; }],                 // 7 medium
  [0, (x, y, z) => { const b = y < .5 && z < 1.5 ? (y - .5) * 2.1 : 0; return [x * 1.08, y > 0 ? y * 1.05 + b : y + b, z < 0 ? z * 1.1 : z * 1.03]; }],   // 8 long
  [2, (x, y, z) => { const k = 1 + .1 * clamp((y + 2) / 3, 0, 1); return [x * k, y * k, z * k]; }],               // 9 small afro
  [2, (x, y, z) => { const k = 1 + .38 * clamp((y + 2.6) / 3, 0, 1); return [x * k, y * k, z * (z > 0 ? 1 + (k - 1) * .7 : k)]; }],   // 10 big afro
  [2, (x, y, z) => { const k = fadeK(y, .16); return [x * k, y > 1 ? 1 + (y - 1) * 1.75 : y, z * k]; }],          // 11 high top
  [1, (x, y, z) => { const m = Math.exp(-x * x / 1.7), k = fadeK(y, .13); return [x * k * (1 - .1 * (1 - m)), y > 0 ? y * (.93 + .42 * m) : y, z * k * (.96 + .1 * m)]; }],   // 12 mohawk
  [2, (x, y, z) => { const b = y < .5 && z < 1.8 ? (y - .5) * 2.3 : 0; return [x * 1.08, y > 0 ? y * 1.05 + b : y + b, z < 0 ? z * 1.12 : z]; }],   // 13 long dreads
  [0, (x, y, z) => [x * .98, y * .98, z * .98], [0, 5, -1.1, 1.6, 1.4, 1.6]],                                  // 14 top knot
  [0, (x, y, z) => [x * .98, y * .98, z * .98], [0, 1.9, -4.4, 1.7, 1.7, 1.5]],                                       // 15 bun
  [0, (x, y, z) => [x * .98, y * .98, z * .98], [0, -.9, -4.7, 1.4, 3.3, 1.3]],                                  // 16 ponytail
  [1, (x, y, z) => { const f = clamp((z - .6) / 2, 0, 1) * clamp((y - .5) / 2, 0, 1); return [x * (.98 - .22 * f), y * (.98 - .22 * f), z * (.98 - .22 * f)]; }]   // 17 receding
];
function hairShape([cap, move, ball], cy) {
  const G = MD.hair[cap].clone(), P = G.attributes.position; let I = Array.from(G.index.array), V = [];
  for (let i = 0; i < P.count; i++) { const q = move(P.getX(i), P.getY(i) - cy, P.getZ(i)); V.push(q[0], q[1] + cy, q[2]); }
  if (ball) { const B = new THREE.SphereGeometry(1, 12, 8), A = B.attributes.position, n = P.count; for (let i = 0; i < A.count; i++) V.push(A.getX(i) * ball[3] + ball[0], A.getY(i) * ball[4] + ball[1] + cy, A.getZ(i) * ball[5] + ball[2]); I = I.concat(Array.from(B.index.array, i => i + n)); B.dispose(); }
  const H = new THREE.BufferGeometry(); H.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); H.setIndex(I); H.computeVertexNormals(); return H;
}
// facial hair, painted on his face by shape (x front, y up, z side, from the middle of the head): 1 stubble, 2 short beard, 3 goatee,
// 4 full beard, 5 moustache, 6 long beard. Hard edges, one flat colour (stubble and a short beard let some of his skin through)
const BEARD = `if (uFace > .5 && rg == BODY) {
  vec3 h = vRest - vec3(0.0, MID, 0.0); float ax = abs(h.z), top = -2.1 + max(0.0, ax - 1.7) * 1.15;
  bool on = h.x > -.5 && h.y > (uFace > 5.5 ? -7.0 : -4.9), tash = h.x > 1.0 && ax < 1.6 && h.y < -1.75 && h.y > -2.35, lip = ax < 1.05 && h.y < -2.35 && h.y > -2.85;
  bool jaw = on && h.y < top && !lip, chin = on && h.x > .8 && ax < 1.6 && h.y < -2.35 && !lip;
  bool b = uFace > 4.5 && uFace < 5.5 ? tash : uFace > 2.5 && uFace < 3.5 ? chin || tash : jaw || tash;
  if (b) diffuseColor.rgb = mix(diffuseColor.rgb, uFcol, uFace < 1.5 ? .34 : uFace < 2.5 ? .78 : 1.0);
}
`;
// the kit colours, by region of the model (the shirt itself comes from its texture: pattern and number)
function kitMaterial(st) {
  const cols = Array.from({ length: 26 }, () => new THREE.Color(PAL.paperCream)), bare = { value: 0 }, eye = { value: 0 }, face = { value: 0 }, fcol = { value: new THREE.Color('#181A1F') }, girth = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ map: st.t, roughness: .82, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uC = { value: cols }; sh.uniforms.uBare = bare; sh.uniforms.uEye = eye; sh.uniforms.uFace = face; sh.uniforms.uFcol = fcol; sh.uniforms.uGirth = girth;
    sh.vertexShader = 'uniform float uGirth;\nvarying vec3 vRest;\nattribute float reg;\nattribute vec2 cut;\nattribute vec2 core;\nflat varying float vReg;\nvarying vec2 vCut;\nvarying vec2 vCore;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvReg = reg; vCut = cut; vCore = core; vRest = position; transformed += objectNormal * uGirth * (1.0 - smoothstep(39.0, 42.0, position.y));');
    // (skin that's under the kit is coloured like the kit, with the edge exactly where the sleeve, the shorts or the sock ends: see tidy.py)
    const g = MD.reg, under = `if (rg == ${g.armskin}) rg = vCut.y > 0.0 ? ${g.hand} : vCut.x > 0.0 ? ${g.ushirt} : rg; else if (rg == ${g.body}) { if (vCut.x > 0.0) rg = ${g.ushirt}; } else if (rg == ${g.ushorts} || rg == ${g.usocks}) { if (vCut.x <= 0.0) rg = ${g.body}; }\n`;
    sh.fragmentShader = 'uniform float uFace;\nuniform vec3 uFcol;\nvarying vec3 vRest;\nuniform vec3 uC[26];\nuniform float uBare;\nuniform float uEye;\nflat varying float vReg;\nvarying vec2 vCut;\nvarying vec2 vCore;\n' + sh.fragmentShader.replace('#include <lights_pars_begin>', SOFT).replace('#include <map_fragment>',
      'if (uEye > .5 && (vCore.x > .5 || uEye > 1.5 && vCore.x + vCore.y > .5)) discard;\nint rg = int(vReg + .5);\n' + under + `if (uBare > .5 && (rg == ${MD.reg.shirt} || rg == ${MD.reg.ushirt} || rg == ${MD.reg.collar} || rg == ${MD.reg.cuff})) rg = ${MD.reg.body};\n` + '#ifdef USE_MAP\nif (rg == ' + MD.reg.shirt + ' || rg == ' + MD.reg.ushirt + ') diffuseColor.rgb = texture2D(map, vMapUv).rgb; else diffuseColor.rgb = uC[rg];\n#else\ndiffuseColor.rgb = uC[rg];\n#endif\n' + BEARD.replace('BODY', MD.reg.body).replace('MID', MD.hy.toFixed(2)));
  };
  m.customProgramCacheKey = () => 'player-kit-8';
  return { m, cols, bare, eye, face, fcol, girth };
}
function makeModel(p) {
  if (!MD.geo) modelInit();
  const k = p.team.kit, gk = p.gk, shirtC = gk ? k.gk : k.shirt, st = shirtTex(p), K = kitMaterial(st), G = MD.reg, C = K.cols;
  st.t.wrapS = THREE.RepeatWrapping;   // (the label meets itself at the front)
  const set = (r, c) => C[r].set(c);
  set(G.body, p.skin); set(G.collar, gk ? PAL.inkDark : k.trim); set(G.cuff, gk ? shirtC : k.trim); set(G.shorts, gk ? PAL.inkDark : k.shorts);
  set(G.socks, gk ? k.gk : k.socks); set(G.sband, gk ? PAL.inkDark : k.trim); set(G.boots, PAL.inkDark); set(G.sole, PAL.inkDark);
  set(G.ushirt, shirtC); set(G.ushorts, gk ? PAL.inkDark : k.shorts); set(G.usocks, gk ? k.gk : k.socks);   // (the skin under the kit: tidy.py)
  set(G.armskin, gk ? shirtC : p.skin); set(G.hand, gk ? PAL.paperCream : p.skin);
  K.face.value = p.beard || 0; K.fcol.value.set(p.hair === HCOLS.Bleached ? '#181A1F' : p.hair); K.girth.value = p.girth || 0;
  const mesh = new THREE.SkinnedMesh(MD.geo, K.m), bones = BONES.map(() => new THREE.Bone());
  mesh.bind(new THREE.Skeleton(bones, MD.inv.map(m => m.clone())), new THREE.Matrix4());
  mesh.frustumCulled = false; mesh.castShadow = true; GL.scene.add(mesh);
  return { mesh, bones, st, bare: K.bare, eye: K.eye, shirtM: K.m, gk, hs: p.hs % MD.hair.length, hair: new THREE.Color(p.hair), band: p.band && new THREE.Color(gk ? PAL.paperCream : k.trim === shirtC ? PAL.paperCream : k.trim) };
}
const _fr = BONES.map(() => new THREE.Matrix4()), _hm = new THREE.Matrix4();
function syncModel(p, md, rec, eye) {
  if (md.eye.value !== (eye || 0)) { md.eye.value = eye || 0; md.shirtM.side = eye ? THREE.DoubleSide : THREE.FrontSide; md.shirtM.needsUpdate = true; }   // (through his own eyes: no head or body)
  if (!p.rig) body(p, 0);
  const V = S.ball && S.ball.vis, U = S.rise, R = scaledRig(p, rec || p.rd || V && V.o === p && V.rig || U && U.p === p && U.rig || p.rig);
  boneFrames(R, R.s, _fr);
  for (let i = 0; i < BONES.length; i++) md.bones[i].matrixWorld.copy(_fr[i]);
  // hair rides on the head bone
  const H = MD.hairM[md.hs], n = H ? H.count : 24; if (n < 24 && !eye) {   // (bald: none)
    _hm.multiplyMatrices(_fr[1], MD.inv[1]); H.setMatrixAt(n, _hm); H.setColorAt(n, md.hair); H.count = n + 1; }
  if (md.band && !eye) { const B = MD.hairM[MD.band], j = B.count; if (j < 24) { _hm.multiplyMatrices(_fr[1], MD.inv[1]); B.setMatrixAt(j, _hm); B.setColorAt(j, md.band); B.count = j + 1; } }
}
const GONE = [];     // the last match's players: cleared away once this match's have been drawn, so what they share needn't be built again
function syncPlayers() {
  const seen = new Set();
  if (MD.hairM) for (const H of MD.hairM) H.count = 0;
  const rp = replayOn(), me = fpOn() ? cam.pP.keeper : null, mine = eyMe(), arms = syncHands() ? 2 : 1, one = (p, rec) => { if (p === me) { const m = GL.models.get(p); if (m) m.mesh.visible = false; seen.add(p); return; } let md = GL.models.get(p); if (!md) { md = makeModel(p); GL.models.set(p, md); } md.mesh.visible = true; md.bare.value = p.bare ? 1 : 0; syncModel(p, md, rec, p === mine ? arms : 0); seen.add(p); };
  if (rp) { for (let i = 0; i < REC.M; i++) { const p = i < 22 ? REC.who[i] : REC.ref; if (p) one(p, recRig(i)); } for (const p of S.gone) if (!seen.has(p) && GL.models.has(p)) { GL.models.get(p).mesh.visible = false; seen.add(p); } }
  else for (const p of S.players.concat(S.gone, S.ref || [])) one(p);
  for (const [p, md] of GL.models) if (!seen.has(p)) { GL.scene.remove(md.mesh); GL.models.delete(p); GONE.push(md); }
  if (MD.hairM) for (const H of MD.hairM) { H.instanceMatrix.needsUpdate = true; if (H.instanceColor) H.instanceColor.needsUpdate = true; }
}
// the card in the ref's hand, and the notebook. (A bit bigger than real ones, so they can be seen)
function syncCard() {
  const W = S.ref, M = GL.card || (GL.card = ['y', 'r', 'n'].reduce((o, k) => { const m = o[k] = new THREE.Mesh(k === 'n' ? new THREE.BoxGeometry(4, 5.4, .7) : new THREE.BoxGeometry(5, 7, .35), k === 'n' ? mat(PAL.paperCream, 'l') : new THREE.MeshBasicMaterial({ color: k === 'y' ? PAL.ochreGold : PAL.kitVermilion })); m.castShadow = true; m.visible = false; GL.scene.add(m); return o; }, {}));
  const on = !replayOn() && W && W.rig && (W.book ? 'n' : W.card); for (const k in M) M[k].visible = k === on; if (!on) return;
  const R = scaledRig(W, W.rig), A = R.arms[on === 'n' ? 1 : 0], d = vN(sub(A.hand, A.el));
  if (on === 'n') { _y.set(-R.f2[0] * .5, .85, -R.f2[1] * .5).normalize(); _z.set(-R.f2[0], .2, -R.f2[1]); _a.set(A.hand[0] + R.f2[0] * 1.5, A.hand[2] + 2.2, A.hand[1] + R.f2[1] * 1.5); }
  // (held up to the player, turned a little to the camera)
  else { _y.set(d[0] * .3, 1, d[1] * .3).normalize(); _z.set(R.f2[0] * .6, 0, R.f2[1] * .6 + 1); _a.set(A.hand[0] + _y.x * 4.2, A.hand[2] + _y.y * 4.2, A.hand[1] + _y.z * 4.2); }
  _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
  const m = M[on]; m.quaternion.setFromRotationMatrix(_hm.makeBasis(_x, _y, _z)); m.position.copy(_a);
}
// the finger he puts to his lips (his hands are mitts: it's only there for the shush)
function syncFinger() {
  const P = S.phase === 'pens' && S.pens, C = P && P.cel, G = gsE(), g = G && G.fing || P && P.hero && P.cut && P.hero.fing || C && C.fing, p = g || (C && P.sv === 'shush' ? P.keeper : null), m = GL.finger, w = g ? ease((g.fin.t - .15) / .2) : p && p.act && p.rig ? ease((C.a - .5) / .25) * (1 - ease((C.a - 2.6) / .2)) : 0;
  if (w < .02) { if (m) m.visible = false; return; }
  const F = m || (GL.finger = new THREE.Mesh(new THREE.CapsuleGeometry(.85, 4.2, 4, 10), mat(PAL.paperCream, 'l'))); if (!m) { F.castShadow = true; GL.scene.add(F); }
  const R = scaledRig(p, p.rig), h = R.arms[0].hand; _y.set(-R.f2[0] * .12, 1, -R.f2[1] * .12).normalize(); F.quaternion.setFromUnitVectors(_a.set(0, 1, 0), _y); F.scale.set(1, Math.max(.05, w), 1);
  F.position.set(h[0], h[2], h[1]).addScaledVector(_y, 4.4 * w); F.visible = true;
}
// the ball up his shirt: it's the shirt that shows
function syncBump() {
  const E = gsE(), p = E && !replayOn() && E.bump ? E.H : null; let m = GL.bump; if (!p || !p.rig) { if (m) m.visible = false; return false; }
  if (!m) { m = GL.bump = new THREE.Mesh(new THREE.SphereGeometry(4.8, 18, 14), new THREE.MeshLambertMaterial()); m.castShadow = true; GL.scene.add(m); }
  const R = scaledRig(p, p.rig), k = ease((E.t - E.T0 + .1) / .25), q = [0, 1, 2].map(i => R.o[i] + R.u2[i] * 7.2 + R.f2[i] * (1 + 2.6 * k)); m.material.color.set(p.team.kit.shirt); m.scale.setScalar(Math.max(.05, k)); m.position.set(q[0], q[2], q[1]); m.visible = true; return true;
}
function syncBall() {
  const rp = replayOn(), B = REC.B, b = rp ? { x: lerp(B[rp.at[0] * 3], B[rp.at[1] * 3], rp.at[2]), y: lerp(B[rp.at[0] * 3 + 1], B[rp.at[1] * 3 + 1], rp.at[2]), z: lerp(B[rp.at[0] * 3 + 2], B[rp.at[1] * 3 + 2], rp.at[2]) } : seenBall(), m = GL.ball, L = GL.lastBall;
  m.position.set(b.x, b.z + BR, b.y); const F = fpOn() ? cam.pP : null;
  // in a player's hands: drawn where his (taller or shorter) hands are
  const o = b.owner, v = o && o.holding ? o.vs : null;
  if (F) { if (fpHas(F)) m.position.set(...fpHold(F)); }   // (in your gloves)
  else if (v) m.position.set(v.px + (b.x - v.px) * v.s, v.pz + (b.z + BR - v.pz) * v.s, v.py + (b.y - v.py) * v.s);
  if (L && !(F && fpHas(F))) { const dx = b.x - L.x, dy = b.y - L.y, d = hyp(dx, dy); if (d > .01 && d < 60) { _a.set(dy, 0, -dx).normalize(); _q.setFromAxisAngle(_a, d / BR); m.quaternion.premultiply(_q); } }
  const ey = eyP(); if (ey && ey.stage === 'setup') { const E = ey.ey; m.position.y += E.bz; if (E.br !== E.b0) { m.quaternion.premultiply(_q.setFromAxisAngle(_a.set(0, 1, 0), (E.b0 || 0) - E.br)); E.b0 = E.br; } }   // (in your hands)
  GL.lastBall = { x: b.x, y: b.y };
}
function syncParts() {
  const P = GL.parts, n = { conf: 0, puff: 0, bit: 0 }, cap = { conf: 400, puff: 160, bit: 240 };
  const rp = replayOn();
  for (const q of rp ? replayBits(rp) : PARTS) {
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
function camDist() { return camDistFor(camSet()); }
function frame3(D) {
  const el = CAM3.el, ph = CAM3.fov * Math.PI / 360, h = D * Math.sin(el), d = D * Math.cos(el);
  return { near: d - h / Math.tan(el + ph), far: h / Math.tan(el - ph) - d, hw: D * Math.tan(ph) * W / H };
}
function camTick(dt) {
  const b = S.ball; if (!b) return;
  const C = camSet(), elT = C.el * Math.PI / 180;
  CAM3.el = cam.snap ? elT : CAM3.el + (elT - CAM3.el) * Math.min(1, dt * 4);
  const fvT = C.fov || 34; CAM3.fov = cam.snap ? fvT : CAM3.fov + (fvT - CAM3.fov) * Math.min(1, dt * 4);
  const Wd = S.phase === 'restart' && S.restart && S.restart.stage === 'watch' && S.restart.watch, fb = Wd || b;
  let tx = fb.x + clamp(fb.vx, -400, 400) * C.lead, ty = fb.y + clamp(fb.vy, -400, 400) * .12 - fb.z * .3;
  // who has the ball, for the lean ahead: it only changes once the other team has had it for a quarter of a second, so quick
  // tackles, deflections and loose balls don't swing the view back and forth
  const R0 = S.restart, pt = b.owner ? b.owner.team : S.phase === 'restart' && R0 ? S.teams[R0.team] : b.last ? b.last.team : null;
  if (pt !== cam.lt) {
    if (pt && pt === cam.cand) cam.candT += dt; else { cam.cand = pt; cam.candT = 0; }
    if (pt && (cam.candT >= .25 || !cam.lt)) { cam.lt = pt; cam.cand = null; }
  } else cam.cand = null;
  const C2 = S.celebrate, corner = S.phase === 'restart' && R0 && R0.kind === 'corner' && !Wd;
  const leanOn = cam.lt && !corner && (S.phase === 'play' || S.phase === 'restart');
  cam.lean = cam.lean || 0; cam.lean += ((leanOn ? cam.lt.dir * C.ahead : 0) - cam.lean) * (cam.snap ? 1 : Math.min(1, dt * 1.6));
  if (S.phase === 'goal' && C2 && C2.scorer) { tx = C2.scorer.x; ty = C2.scorer.y; }
  if (S.phase === 'pens') { tx = pX(S.pens, PW - SPOT * .62); ty = CY; }
  // for a corner, frame the box rather than the corner flag
  if (corner) { tx = lerp(b.x, b.x < CX ? SPOT : PW - SPOT, .45); ty = lerp(b.y, CY, .55); }
  // corners: the close camera widens out a little, the way TV does for a set piece, so the taker and the box both fit
  const D = (corner && camMode === 'close' ? camDistFor(CAMS.broadcast) * .92 : camDist()) * (S.phase === 'pens' ? .72 : 1);
  cam.d = cam.d && !cam.snap ? cam.d + (D - cam.d) * Math.min(1, dt * 3) : D;
  // your power shot: the camera closes in on the wind-up and the strike, then eases back out
  const pz = cam.pz, zT = pz && !S.demo && (pz.p.wind || S.now - pz.end < .35) ? C.zoom : 1;
  if (pz && pz.p.wind && !C.wind) { tx = lerp(tx, oppGoalX(pz.p.team), .4); ty = lerp(ty, CY, .2); }   // lean the view towards the goal being shot at
  cam.zf = cam.zf || 1; cam.zf += (zT - cam.zf) * Math.min(1, dt * (zT < cam.zf ? 7 : 2.2));
  if (pz && zT === 1 && cam.zf > .99) cam.pz = null;
  // a foul: it moves in on the two of them, then eases back out for the free kick
  const FK = S.phase === 'restart' && R0 && R0.kind === 'free' ? R0 : null, fkOn = !!FK && !S.demo && (FK.stage === 'hurt' || FK.stage === 'go' && FK.st < 1.2);
  cam.fk = cam.fk || 0; cam.fk += ((fkOn ? 1 : 0) - cam.fk) * Math.min(1, dt * (fkOn ? 2.6 : 1.7)); if (cam.fk < .002) cam.fk = 0;
  if (FK) { cam.fkx = (FK.hurt.x + FK.who.x) / 2; cam.fky = (FK.hurt.y + FK.who.y) / 2; }
  const f = frame3(cam.d * cam.zf), mx = S.phase === 'pens' ? 420 : 140;
  // (close: the shooter stays in the left or right half of the picture, with as much of the way to goal as fits)
  if (pz && pz.p.wind && C.wind) { const gx = oppGoalX(pz.p.team); tx = b.x + Math.sign(gx - b.x) * Math.min(f.hw * .45, Math.abs(gx - b.x) * .5); ty = lerp(ty, CY, .2); }
  // the lean ahead: never so far that the ball gets near the edge of the picture
  if (S.phase !== 'goal' && S.phase !== 'pens' && !corner && !(pz && pz.p.wind)) tx += clamp(cam.lean, -f.hw * .42, f.hw * .42) * (1 - ease(cam.fk));
  const mxW = Wd ? mx + 260 : mx, x0 = f.hw - mxW, x1 = PW - f.hw + mxW, y0 = Math.min(-330 + f.far, fb.y + f.far * .45), y1 = Math.max(PH + 120 - f.near, fb.y - f.near * .45);
  tx = x0 > x1 ? CX : clamp(tx, x0, x1); ty = y0 > y1 ? (y0 + y1) / 2 : clamp(ty, y0, y1);
  if (cam.fk) { const u = ease(cam.fk); tx = lerp(tx, cam.fkx, u); ty = lerp(ty, cam.fky, u); }
  // the goal-kick scene: the camera comes down low and close on the keeper, then rises back to the normal view
  const RS = S.restart, bOn = !!(RS && S.phase === 'restart' && RS.stage === 'book'), cOn = bOn || !!(RS && RS.cine && S.phase === 'restart' && ['walk', 'place', 'back'].includes(RS.stage));
  // a booking: the two of them side on; a man who's off is followed for his first few steps
  if (bOn) { const B = RS.bk, off = S.gone.includes(B.p); cam.cp = { x: off ? B.p.x : B.x + B.s * 19, y: off ? B.p.y : B.y, yaw: B.s * .22, up: 7, d: 240 }; }
  else if (cOn) { const kp = RS.taker; cam.cp = { x: kp.x + kp.team.dir * 75, y: kp.y + 6, yaw: -kp.team.dir * (Math.PI / 2 - .55) }; }
  cam.cw = cam.cw || 0; cam.cw += ((cOn ? 1 : 0) - cam.cw) * Math.min(1, dt * (cOn ? 2.1 : RS && RS.skipped || !RS ? 3.2 : 2.4));
  if (cam.cw < .002) cam.cw = 0;
  if (cam.cw && cam.cp) { const w = ease(cam.cw); tx = lerp(tx, cam.cp.x, w); ty = lerp(ty, cam.cp.y, w); }
  const k = cam.snap ? 1 : 1 - Math.exp(-dt * (zT < 1 || cam.cw || cam.fk ? 6 : 3.2)); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  cam.shake = Math.max(0, cam.shake - dt * 18); cam.snap = false;
}
// how much closer it comes for a foul (nothing for a view that's already close)
const fkZoom = () => clamp(1 - 400 * Math.tan(17 * Math.PI / 180) / Math.tan(CAM3.fov * Math.PI / 360) / (cam.d || camDist()), 0, .85);
function placeCam() {
  if (fsOn()) { GL.cam.layers.mask = 3; fsCam(); return; }
  GL.cam.layers.mask = TITLE.on && H > W ? 5 : 3;   // layer 1: the stand and boards on the camera's side. Layer 2: grass in their place, for the title on an upright phone
  if (CU.on && cuCam()) return;
  if (!TITLE.on && gsOn() && goalCam()) return;
  const pv = penView(); if (pv === 1) { penCam(cam.pP); const E = cam.pP.end || cam.pP.cut && cam.pP.cut.on && cam.pP.cut; if (E) _a.set(E.at[0], 0, E.at[1]); else _a.set(pX(cam.pP, PW - 200), 0, CY); placeSun(); return; }
  const F = cam.fix || titleView(), fv = F && F.fov || CAM3.fov, w = F ? 0 : ease(cam.cw || 0), Dc = 225 * Math.tan(17 * Math.PI / 180) / Math.tan(CAM3.fov * Math.PI / 360) * (cam.cp && cam.cp.d || 225) / 225;
  const rq = F ? null : replayOn(), D = F ? F.d : rq ? rq.D * Math.tan(17 * Math.PI / 180) / Math.tan(CAM3.fov * Math.PI / 360) : lerp((cam.d || camDist()) * (cam.zf || 1) * (1 - fkZoom() * ease(cam.fk || 0)), Dc, w), el = F ? F.el : rq ? .13 : lerp(lerp(CAM3.el, .4, ease(cam.fk || 0)), .27, w), rp = rq, x = F ? F.x : rp ? rp.x : cam.x, y = F ? F.y : rp ? rp.y : cam.y;
  const yaw = rp ? rp.yaw : w && cam.cp ? cam.cp.yaw * w : 0, lz = F ? 0 : rp ? 20 : lerp(16 * ease(cam.fk || 0), 22 + (cam.cp && cam.cp.up || 0), w);
  const sx = cam.shake ? rnd(-1, 1) * cam.shake * 1.4 : 0, sy = cam.shake ? rnd(-1, 1) * cam.shake * 1.4 : 0;
  if (GL.cam.near !== 20) { GL.cam.near = 20; GL.cam.updateProjectionMatrix(); }
  if (Math.abs(GL.cam.fov - fv) > .001) { GL.cam.fov = fv; GL.cam.updateProjectionMatrix(); }
  GL.cam.position.set(x + sx + Math.sin(yaw) * D * Math.cos(el), lz + D * Math.sin(el), y + Math.cos(yaw) * D * Math.cos(el) + sy);
  GL.cam.lookAt(x + sx * .5, lz, y + sy * .5);
  if (pv > 0) { const c = GL.cam, k = ease(pv), p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov; penCam(cam.pP); c.position.lerpVectors(p0, c.position.clone(), k); c.quaternion.copy(q0.slerp(c.quaternion.clone(), k)); c.fov = lerp(f0, c.fov, k); c.updateProjectionMatrix(); }
  _a.set(pv > 0 ? lerp(x, pX(cam.pP, PW - 200), pv) : x, 0, pv > 0 ? lerp(y, CY, pv) : y); placeSun();
}
// ----- the title: TURF 11 painted on the pitch, with a match going on over it. The view keeps it clear of the buttons on any shape of screen -----
const TITLE = { on: false, v: null, key: '', x: CX - 528, y: CY + 90, k: 2.26 };
function paintTitle() {
  const v = p => p.map(([a, b]) => new THREE.Vector2(a * TITLE.k, b * TITLE.k * 2.85));   // (stretched, like road markings, so it reads from the stand)
  const parts = window.TURF_LOOK.NAME.parts.map(([o, ...holes]) => { const s = new THREE.Shape(v(o)); for (const h of holes) s.holes.push(new THREE.Path(v(h))); return s; });
  const m = GL.title = new THREE.Mesh(new THREE.ShapeGeometry(parts), mat(PAL.paperCream, 'l'));
  m.rotation.x = -Math.PI / 2; m.position.set(TITLE.x, .3, TITLE.y); m.receiveShadow = true; m.visible = false; GL.scene.add(m);
}
function titleOn(on) { TITLE.on = on; TITLE.key = ''; if (GL.title) GL.title.visible = on; }
function titleView() {
  if (!TITLE.on || !GL.title) return null;
  const key = [W, H, TCH.on].join(); if (key === TITLE.key) return TITLE.v;
  const r = document.querySelector('.blades').getBoundingClientRect(), up = H > W, el = up ? .6 : .37, t = Math.tan(17 * Math.PI / 180), sn = Math.sin(el), cs = Math.cos(el);
  // where the foot of the name goes: its two ends and its height, from -1 to 1 across and up the screen
  const a = up ? -.95 : -1.05, b = up ? .97 : (r.left - W * .075) / W * 2 - 1, n = up ? 1 - (r.top - 18) / H * 2 : -.26;
  const q = n * t / (n * t * cs - sn), dp = 1 - q * cs, d = TITLE.k * window.TURF_LOOK.NAME.w / ((b - a) * t * W / H * dp);
  TITLE.key = key; GL.title.scale.y = up ? 1.7 : 1;
  return TITLE.v = { x: TITLE.x - a * t * W / H * d * dp, y: TITLE.y - q * d, d, el, fov: 34 };
}
function placeSun() {
  if (GL.sun && GL.sunR) {
    const tu = 2300 / SHM, tv = 1800 / SHM; const u = _a.dot(GL.sunR), v = _a.dot(GL.sunU);
    _a.addScaledVector(GL.sunR, Math.round(u / tu) * tu - u).addScaledVector(GL.sunU, Math.round(v / tv) * tv - v);
    GL.sun.target.position.copy(_a); GL.sun.position.copy(_a).add(GL.sunOff); GL.sun.target.updateMatrixWorld();
  }
}
// where a point in game space lands on screen (CSS pixels)
function scr(x, y, z) { _p.set(x, z, y).project(GL.cam); return [(_p.x + 1) / 2 * W, (1 - _p.y) / 2 * H, _p.z < 1]; }

const ctlShown = () => (!S.demo && S.human >= 0 && S.teams[S.human] && ['kickoff', 'play', 'restart'].includes(S.phase)) ? S.teams[S.human].ctl : null;
const pickShown = () => {
  const c = ctlShown(); if (!c) return null; if (S.phase === 'kickoff') return S.ko && S.ko.live && S.ko.team === S.human ? S.teams[S.human].passPick : null;
  const T = S.teams[S.human], R = S.restart;
  if (S.phase === 'restart') return R && R.team === T.idx ? T.passPick : null;
  return S.ball.owner === c ? T.passPick : null;
};
function render() {
  if (!GL.r) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  placeCam();
  if (S.ball) {
    syncPlayers(); syncCard(); syncFinger(); syncShirt(); syncBall(); syncBump(); syncParts(); bbRender(); netRender();
    for (const f of GL.flags) f.piv.rotation.y = Math.sin(S.now * 6 + f.x) * .35;
    const rp = replayOn() || gsOn() || fsOn() || cam.pw > .4, c = rp ? null : ctlShown(); GL.ring.visible = !!c; if (c) GL.ring.position.set(c.x, .7, c.y);
    let pk = rp ? null : pickShown(); if (!pk && c && S.phase === 'play') { const HT = S.teams[S.human]; if (HT.lock && S.now - HT.lockT < .08 && S.ball.owner === HT.lock) pk = HT.lock; }   // (locked on to him)
    GL.pring.visible = !!pk; if (pk) GL.pring.position.set(pk.x, .6, pk.y);
  }
  GL.r.render(GL.scene, GL.cam);
  for (const md of GONE.splice(0)) { md.mesh.skeleton.dispose(); md.st.t.dispose(); md.shirtM.dispose(); }
  const fp = fpOn(); if (fp) { syncGloves(); GL.r.autoClear = false; GL.r.clearDepth(); GL.r.render(GL.hs, GL.hc); GL.r.autoClear = true; }
  if (cv.fp !== (fp && !S.paused)) { cv.fp = fp && !S.paused; cv.style.cursor = cv.fp ? 'none' : ''; }
  if (cuDraw()) return;
  if (!S.ball || replayOn() || gsOn() || fsOn()) return;
  drawStreak(); if (!(cam.pw > .4)) { drawArrow(); drawPower(); }
  drawPressure(); drawLand(); if (S.phase === 'pens') drawPenTarget();
  if (!(cam.pw > .4)) drawRadar();
}
// a thin tapered streak behind a fast struck shot, in the paper colour: just enough to read the pace
function drawStreak() {
  const b = S.ball, v = hyp(b.vx, b.vy, b.vz);
  if (!b.qd || b.owner || b.inNet || v < 900) return;
  const tl = clamp((v - 900) / 500, 0, 1) * .07 + .035;
  const [x, y, f] = scr(b.x, b.y, b.z + BR), [x2, y2] = scr(b.x - b.vx * tl, b.y - b.vy * tl, Math.max(0, b.z - b.vz * tl) + BR), [, yt] = scr(b.x, b.y, b.z + BR * 2);
  if (f === false) return;
  const r = Math.max(1.5, Math.abs(y - yt) * .8), dx = x - x2, dy = y - y2, L = hyp(dx, dy); if (L < 4) return;
  const nx = -dy / L * r, ny = dx / L * r;
  ctx.save(); ctx.globalAlpha = .5 + .25 * clamp((v - 900) / 500, 0, 1); ctx.fillStyle = PAL.paperCream;
  ctx.beginPath(); ctx.moveTo(x + nx, y + ny); ctx.lineTo(x2, y2); ctx.lineTo(x - nx, y - ny); ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawArrow() {
  const tri = (p, col, k) => {
    const hc = p.rig.hc, [x, y] = scr(hc[0], hc[1], hc[2] + 16), s = clamp(H / 150, 4.5, 9) * k, m = s * 2.4;
    // off the picture (the close camera): a pointer at the edge of the screen, aimed at him
    if (x < m || x > W - m || y < m || y > H - m) {
      const ex = clamp(x, m, W - m), ey = clamp(y, m, H - m), a = Math.atan2(y - ey, x - ex), c = Math.cos(a), sn = Math.sin(a), q = s * 1.3;
      ctx.fillStyle = col; ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = Math.max(1.5, s * .32); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(ex + c * q, ey + sn * q); ctx.lineTo(ex - c * q - sn * q, ey - sn * q + c * q); ctx.lineTo(ex - c * q + sn * q, ey - sn * q - c * q); ctx.closePath(); ctx.fill(); ctx.stroke();
      return;
    }
    ctx.fillStyle = col; ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = Math.max(1.5, s * .32); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - s, y - 1.2 * s); ctx.lineTo(x + s, y - 1.2 * s); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  const c = ctlShown(); if (c && c.rig) tri(c, PAL.ochreGold, 1);
  // his name above the marker (not while the power bar's there)
  if (c && c.rig && c.name && !c.charge) {
    const hc = c.rig.hc, [x, y] = scr(hc[0], hc[1], hc[2] + 16), s = clamp(H / 150, 4.5, 9), m = s * 2.4;
    if (x > m && x < W - m && y > m * 2 && y < H - m) { ctx.font = `${clamp(H / 38, 14, 34)}px "Turf 11", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'miter'; ctx.miterLimit = 2; ctx.lineWidth = 5; ctx.strokeStyle = PAL.inkDark; ctx.fillStyle = PAL.paperCream; ctx.strokeText(c.name, x, y - 1.9 * s); ctx.fillText(c.name, x, y - 1.9 * s); }
  }
  // a smaller cream marker over the team-mate your pass would go to
  const pk = pickShown(); if (pk && pk.rig) tri(pk, PAL.paperCream, .75);
}
function drawPower() {
  if (S.human < 0 || S.demo) return;
  const T = S.teams[S.human], p = T && T.ctl, P = S.pens;
  let pow = null, who = p;
  if (S.phase === 'pens' && P) { if (P.charging) { pow = P.power; who = P.shooter; } }
  else if (p && p.charge) pow = Math.min(1, p.chargeT / CHARGE_FULL);
  if (pow === null || !who) return;
  const [x, y] = scr(who.x, who.y, 78 + who.jz), w = clamp(H / 22, 30, 56), h = clamp(H / 130, 5, 9);
  ctx.fillStyle = PAL.inkDark; ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = PAL.paperCream; ctx.fillRect(x - w / 2, y, w, h);
  const sw = S.phase !== 'pens' && p && p.charge === 'shoot' && S.ball.owner === p ? sweetSpot(p) : null;
  ctx.fillStyle = (sw ? pow > sw.hi : pow > .9) ? PAL.kitVermilion : PAL.ochreGold; ctx.fillRect(x - w / 2, y, w * pow, h);
  // the right power for here: a green band above the bar
  if (sw) { const bx = x - w / 2 + w * sw.lo, bw = w * (sw.hi - sw.lo); ctx.fillStyle = PAL.inkDark; ctx.fillRect(bx - 1, y - 7, bw + 2, 6); ctx.fillStyle = PAL.paperCream; ctx.fillRect(bx, y - 6, bw, 4); ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 2; ctx.strokeRect(bx, y - 1, bw, h + 2); }
}
function cutBox(x, y, w, h, c) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c * 2); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }   // (a box with its top right corner cut off, like the ones on the screens)
function drawRadar() {
  if (S.demo || !S.teams.length || !['kickoff', 'play', 'restart', 'goal'].includes(S.phase) || S.paused && TCH.on && W > H) return;   // (paused on a phone on its side, the big word's there)
  // bottom right, over the bar; on a touch screen it's in the middle, between the thumbs
  const u = sizeUp(), w = TCH.on ? Math.min(210, Math.max(W, H) * .17) : Math.min(210 * u, W * .28), h = w * PH / PW, tall = TCH.on && W < H, x0 = tall ? 14 : TCH.on ? W / 2 - w / 2 : W - w - 30 * u, y0 = tall ? 74 : H - h - (TCH.on ? 12 : (S.hintOn ? 76 : 24) * u);
  const cut = h * .13; ctx.fillStyle = PAL.inkDark; cutBox(x0 - 7, y0 - 7, w + 14, h + 14, cut); ctx.fill();
  ctx.save(); cutBox(x0 - 4, y0 - 4, w + 8, h + 8, cut - .6); ctx.clip(); ctx.fillStyle = PAL.turfBase; ctx.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
  ctx.strokeStyle = PAL.paperCream; ctx.lineWidth = 1.2; ctx.strokeRect(x0, y0, w, h);
  ctx.beginPath(); ctx.moveTo(x0 + w / 2, y0); ctx.lineTo(x0 + w / 2, y0 + h); ctx.stroke();
  const bw = BOX_D / PW * w, bh = BOX_W / PH * h; ctx.strokeRect(x0, y0 + h / 2 - bh / 2, bw, bh); ctx.strokeRect(x0 + w - bw, y0 + h / 2 - bh / 2, bw, bh); ctx.restore();
  // what the camera can see right now, as a faint outline
  if (GL.cam) {
    const cp = GL.cam.position, pts = [];
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      _a.set(nx, ny, .5).unproject(GL.cam).sub(cp); const t = _a.y < -1e-4 ? -cp.y / _a.y : 1e5;
      pts.push([x0 + clamp((cp.x + _a.x * t) / PW, -.02, 1.02) * w, y0 + clamp((cp.z + _a.z * t) / PH, -.04, 1.04) * h]);
    }
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 4, y0 - 4, w + 8, h + 8); ctx.clip();
    ctx.globalAlpha = .7; ctx.setLineDash([4, 3]); ctx.strokeStyle = PAL.paperCream; ctx.lineWidth = 1.4;
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.stroke(); ctx.restore();
  }
  const pk = pickShown(), pr = (camMode === 'close' ? 4.3 : 3.6) * u;
  for (const p of S.players) {
    const x = x0 + clamp(p.x / PW, 0, 1) * w, y = y0 + clamp(p.y / PH, 0, 1) * h;
    if (p === pk) { ctx.strokeStyle = PAL.paperCream; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, pr + 3.1, 0, TAU); ctx.stroke(); }
    if (isCtl(p)) { ctx.fillStyle = PAL.ochreGold; ctx.beginPath(); ctx.arc(x, y, pr + 2.6, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 1.2; ctx.stroke(); }
    ctx.fillStyle = p.gk ? p.team.kit.gk : p.team.kit.shirt; ctx.beginPath(); ctx.arc(x, y, pr, 0, TAU); ctx.fill();
    ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 1.4; ctx.stroke();
  }
  const b = S.ball; ctx.fillStyle = PAL.paperCream; ctx.beginPath(); ctx.arc(x0 + clamp(b.x / PW, 0, 1) * w, y0 + clamp(b.y / PH, 0, 1) * h, 2.8, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.inkDark; ctx.lineWidth = 1.2; ctx.stroke();
}
// ---------- screens ----------
const SCREENS = ['sTitle', 'sPick', 'sCup', 'sTac', 'sCtl', 'sSet', 'sPause', 'sRes'], LOOK = window.TURF_LOOK;
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); titleOn(id === 'sTitle' && S.demo); if (id === 'sPick') fitFlags(); fitLines(); $('banner').classList.remove('pop'); }
function hideScreens() { for (const s of SCREENS) $(s).classList.add('hidden'); titleOn(false); }
const demoOn = () => { if (!S.demo) startDemo(); };   // (there's always a match going on behind the menus)
function setHud(on) { $('hud').classList.toggle('hidden', !on); $('tr').classList.toggle('hidden', !on); $('hint').classList.toggle('hidden', !on || !S.hintOn); if (!on) $('pdots').classList.add('hidden'); }
function updateHud() {
  if (!S.teams.length) return;
  const [A, B] = S.teams, P = S.pens, pens = S.phase === 'pens' && P && P.kicks, n = i => pens ? P.kicks[i].filter(Boolean).length : S.teams[i].score;
  $('hfA').innerHTML = LOOK.flag(A.d); $('hfB').innerHTML = LOOK.flag(B.d);
  $('hnA').textContent = A.d.c; $('hnB').textContent = B.d.c;
  const marks = T => (T.yc ? `<i class="y">${T.yc}</i>` : '') + (T.rc ? `<i class="r">${T.rc}</i>` : ''); $('hbA').innerHTML = marks(A); $('hbB').innerHTML = marks(B);
  $('hsc').innerHTML = `<b>${n(0)}</b><b>${n(1)}</b>`;
}
function hudTick() {
  $('skipHint').classList.toggle('hidden', S.paused || !fsOn() && !cineShown() && !freeOn() && !celOn() && !endOn() && !(gsSkipOn() && gsOn())); $('rpTag').classList.toggle('hidden', !replayOn() || fsOn());
  if (S.demo || !S.teams.length) return;
  let t;
  if (S.phase === 'pens' && !S.pens.match) t = '';
  else { const m = Math.min(90, S.clock / S.matchLen * 90); t = String(Math.floor(m)).padStart(2, '0') + ':' + String(Math.floor((m % 1) * 60)).padStart(2, '0'); }
  const el = $('hclk'); if (el.textContent !== t) el.textContent = t;
}
let toastTimer = 0;
function toast(m, ms = 1400) { const el = $('toast'); el.textContent = m; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), ms); }
let bannerTimer = 0;
function banner(big, small) {
  const el = $('banner'); el.innerHTML = esc(big) + (small ? `<small>${esc(small)}</small>` : ''); el.style.setProperty('--len', String(big).length);
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.classList.remove('pop'), 1800);
}
const kcap = c => `<kbd>${esc(keyName(c))}</kbd>`;
const keysOf = a => KB[a].filter(Boolean);
const kbd = a => keysOf(a).map(kcap).join('') || '<kbd>–</kbd>';
const kb1 = a => kcap(keysOf(a)[0]);
function moveKeys(firstOnly) {
  const dirs = ['up', 'left', 'down', 'right'], sets = [0, 1].map(i => dirs.map(d => KB[d][i])).filter(st => st.every(Boolean));
  if (!sets.length) return dirs.map(kbd).join('');
  return (firstOnly ? sets.slice(0, 1) : sets).map(st => st.map(kcap).join('')).join(' or ');
}
// the bar along the bottom: the keys, and what each one does ('x': the first to go when there isn't room)
const keyTip = (keys, what, c = '') => `<span class="tp ${c}">${keys}<i>${esc(what)}</i></span>`;
function setHint() {
  const P = S.pens, pens = S.phase === 'pens' && !!P, T = TCH.on, K = s => `<kbd>${esc(s)}</kbd>`, el = $('hint');
  $('skipHint').innerHTML = T ? 'Tap to skip' : K('Space') + '<i>Skip</i>';
  el.classList.remove('off');   // (it goes once he runs up, so it's not over a corner)
  if (pens && P.humanShoots) el.innerHTML = keyTip(T ? K('Tap') : kb1('shoot') + K('Click'), 'Stop the target') + keyTip(K(T ? 'Hold' : 'Hold ' + keyName(keysOf('shoot')[0])), 'Higher') + keyTip(K('Let go'), 'Shoot') + keyTip(K('Quick tap'), 'Chip', 'x');
  else if (pens) el.innerHTML = keyTip(K(T ? 'Drag' : 'Mouse'), 'Move your gloves') + keyTip('', 'Get behind the ball to catch it', 'x') + ((SAVE[S.diff] || SAVE.normal).tell ? keyTip('', 'The ring shows where it\'s going', 'x') : '');
  else el.innerHTML = T ? '' : keyTip(moveKeys(true), 'Move') + keyTip(kb1('pass'), 'Pass') + keyTip(kb1('shoot'), 'Shoot') + keyTip(kb1('sprint'), 'Sprint') + (keysOf('tac').length ? keyTip(kb1('tac'), 'Tactics', 'tacs') : '') + keyTip(K('Esc'), 'Pause') + keyTip(K('H'), 'Hide', 'x end');
}
function refreshKeyText() { setHint(); $('bTac').title = keysOf('tac').length ? `Tactics (${keyName(keysOf('tac')[0])})` : 'Tactics'; }
let ctlFrom = 'sTitle', capturedAt = 0;
const BLOCKED = /^(Escape|Tab|KeyH|F\d{1,2}|Control(Left|Right)|Meta(Left|Right)|Alt(Left|Right)|OS(Left|Right)|ContextMenu|CapsLock|NumLock|ScrollLock|Pause|PrintScreen|Fn|FnLock)$/;
const actLabel = a => ACTIONS.find(x => x[0] === a)[1].toLowerCase();
function openControls(from) { ctlFrom = from; capture = null; $('ctlMsg').textContent = ''; renderControls(); show('sCtl'); }
function closeControls() { capture = null; show(ctlFrom); }
function renderControls() {
  $('ctlPresets').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.p === CTL.preset));
  $('ctlDesc').textContent = PRESET_TEXT[CTL.preset];
  const rows = list => list.map(([a, label]) => `<div class="rw"><span class="sl">${esc(label)}</span>` + [0, 1].map(i => {
    const w = capture && capture.a === a && capture.i === i, c = KB[a][i], n = w ? 'Press…' : keyName(c);
    return `<button class="kb${w ? ' wait' : c ? '' : ' empty'}" data-a="${a}" data-i="${i}" style="--k:${Math.min(1, 6.6 / n.length).toFixed(2)}" aria-label="${esc(label)}, key ${i + 1}: ${w ? 'press a key' : c ? esc(keyName(c)) : 'none'}">${esc(n)}</button>`;
  }).join('') + '</div>').join('');
  $('ctlGrid').innerHTML = [ACTIONS.slice(0, 4), ACTIONS.slice(4)].map(l => `<div>${rows(l)}</div>`).join('');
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
  if (S.demo || CUW.f) return;
  if (S.paused && !cuStill()) { S.paused = false; hideScreens(); clearEdges(); focusGame(); return; }
  if (!inMatch()) return;
  S.paused = true; show('sPause'); $('psResume').focus();
}
function beginMatch(a, b, mode) { audioOn(); hideScreens(); $('pdots').classList.add('hidden'); startMatch(a, b, { mode }); S.last = { a, b, mode }; setHint(); setHud(true); ambLevel(.05); focusGame(); fsKickoff(); }
function beginPens(a, b) { audioOn(); hideScreens(); startPens(a, b, false); S.last = { a, b, mode: 'pens' }; setHud(true); ambLevel(.05); focusGame(); }
function quitToMenu() { cuOff(); S.paused = false; startDemo(); setHud(false); ambLevel(0); show('sTitle'); }
function showResult() {
  S.phase = 'full'; setHud(false); ambLevel(0);
  const [A, B] = S.teams, P = S.pens, isPens = S.mode === 'pens';
  const pa = P ? P.kicks[0].filter(Boolean).length : 0, pb = P ? P.kicks[1].filter(Boolean).length : 0;
  const w = A.score > B.score ? 0 : B.score > A.score ? 1 : (P && P.winner >= 0 ? P.winner : -1);
  $('rsTitle').textContent = isPens ? 'Shootout over' : 'Full time';
  const x = isPens ? [pa, pb] : [A.score, B.score];
  $('rsScore').innerHTML = `<div class="a">${LOOK.flag(A.d)}<span>${esc(A.d.n)}</span></div> <b class="x"><u>${x[0]}</u></b> <b class="y"><u>${x[1]}</u></b> <div class="b"><span>${esc(B.d.n)}</span>${LOOK.flag(B.d)}</div>`;
  $('rsInfo').classList.toggle('lost', w === 1); const l = [A.d.n.length, B.d.n.length]; $('rsScore').style.cssText = `--a:${l[0] + l[1]};--b:${Math.max(...l)}`;   // (how long the names are, so they fit)
  $('rsInfo').textContent = w < 0 ? 'A draw!' : isPens ? `${S.teams[w].d.n} win the shootout!` : `${S.teams[w].d.n} win${P && P.winner >= 0 ? ` ${Math.max(pa, pb)}–${Math.min(pa, pb)} on penalties` : ''}!`;
  if (S.forfeit >= 0) $('rsInfo').textContent = `${S.teams[S.forfeit].d.n} had too many sent off. ${S.teams[1 - S.forfeit].d.n} win by forfeit!`;
  $('rsGoals').innerHTML = [0, 1].map(ti => { const g = S.goals.filter(x => x.t === ti); return g.length ? `<b>${esc(S.teams[ti].d.c)}</b> ` + g.map(x => `${x.name ? esc(x.name) : '#' + x.num} ${x.min}'${x.own ? ' (og)' : ''}`).join(', ') : ''; }).filter(Boolean).join('<br>');
  const btns = [];
  if (cuPlaying()) {
    if (!S.recorded) { S.recorded = true; cuResult(w === 0, x, !isPens && !!P && P.winner >= 0); }
    btns.push(['Continue', cuOnward]);
  } else if (isPens) btns.push(['Menu', quitToMenu], ['New teams', () => openPick('pens')], ['Go again', () => beginPens(S.last.a, S.last.b)]);
  else btns.push(['Menu', quitToMenu], ['New teams', () => openPick('friendly')], ['Rematch', () => beginMatch(S.last.a, S.last.b, 'friendly')]);
  const box = $('rsBtns'); box.innerHTML = '';
  for (const [t, f] of btns) { const el = document.createElement('button'); el.className = f === btns[btns.length - 1][1] ? 'go' : 'do'; el.textContent = t; el.onclick = f; box.appendChild(el); }
  show('sRes');
}
const pick = { mode: 'friendly', step: 1, mine: null, opp: null };
// a long name gets smaller letters, or two lines
const sizeUp = () => clamp(Math.min(H / 720, W / 1280), 1, 2);   // (the same as --u in look.css: how much bigger things are on a big screen)
const nameFit = n => { const two = n.length > 14 && n.includes(' '); return two ? .72 : Math.min(1, 10.6 / n.length); };
// as many flags across as makes them biggest on this screen; if they'd be too small to see, they scroll instead. (The gap's .12 of a flag, and one with its name is .85 high, and its 3 px edge)
function fitFlags() {
  const G = $('pkGrid'), n = G.children.length || TEAMS.length, w = G.clientWidth - 34, h = G.clientHeight - 34, across = c => w / (c + .12 * (c - 1)), lo = w < 500 ? 92 : 104, big = 156 * sizeUp(); if (!(w > 0)) return;
  let fw = 0, cols = 3, top = 0;
  for (let c = 3; c <= 12; c++) { const r = Math.ceil(n / c), f = Math.min(across(c), (h - 3 * r) / (r * .85 + .12 * (r - 1)), big), s = f * (n % c ? .95 : 1); if (s > top + .5) { top = s; fw = f; cols = c; } }
  if (fw < lo) { cols = Math.max(3, Math.floor((w / lo + .12) / 1.12)); fw = Math.min(big, across(cols)); }
  G.style.setProperty('--fw', fw.toFixed(1) + 'px'); G.style.setProperty('--cols', cols);
}
// a line in the bar that's too wide for its place gets smaller letters
function fitLines() { for (const e of document.querySelectorAll('.scr:not(.hidden) .bar h2, .scr:not(.hidden) .bar p')) { e.style.fontSize = ''; const w = e.clientWidth, s = e.scrollWidth; if (s > w + 1) e.style.fontSize = Math.max(11, parseFloat(getComputedStyle(e).fontSize) * (w - 32) / (s - 30)).toFixed(1) + 'px'; } }
addEventListener('resize', () => { fitFlags(); fitLines(); });
function openPick(mode) { pick.mode = mode; pick.step = 1; pick.mine = null; pick.opp = null; demoOn(); renderPick(); show('sPick'); setHud(false); }
function renderPick() {
  const s2 = pick.step === 2, sel = s2 ? pick.opp : pick.mine, G = $('pkGrid'), go = $('pkGo');
  $('pkTitle').textContent = s2 ? 'Pick your opponent' : 'Pick your team'; $('pkNote').textContent = pick.mode === 'cup' ? cuNote() : '';
  const L = TEAMS.map((t, i) => ({ t, i })).filter(o => pick.mode !== 'cup' || cuK().ok(o.t.c)), id = L.map(o => o.i).join();
  if (G.dataset.l !== id && (G.dataset.l = id)) G.innerHTML = L.sort((a, b) => a.t.n.localeCompare(b.t.n)).map(({ t, i }) => `<button class="team" data-i="${i}" style="--k:${nameFit(t.n).toFixed(2)}">${LOOK.flag(t)}<span>${esc(t.n)}</span></button>`).join('');
  for (const b of G.children) { const i = +b.dataset.i; b.classList.toggle('on', i === sel); b.setAttribute('aria-pressed', i === sel); b.disabled = s2 && i === pick.mine; }
  go.disabled = sel == null; go.textContent = pick.mode === 'cup' ? 'Go to the draw' : !s2 ? 'Next' : pick.mode === 'pens' ? 'Start shootout' : 'Kick off'; fitLines();
}
function pickGo() {
  if (pick.step === 1) { if (pick.mine == null) return; if (pick.mode === 'cup') { cuNew(pick.mine); return; } pick.step = 2; renderPick(); return; }
  if (pick.opp == null) return;
  if (pick.mode === 'pens') beginPens(pick.mine, pick.opp); else beginMatch(pick.mine, pick.opp, 'friendly');
}

// ---------- wiring ----------
// the title's blades of grass: the one you're on goes yellow and grows a bit
const BLADES = [...document.querySelectorAll('.blade')];
for (const b of BLADES) for (const k of ['pointerenter', 'focus']) b.addEventListener(k, () => { for (const o of BLADES) o.classList.toggle('on', o === b); });
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { audioOn(); if (b.dataset.go === 'cup') cuCutTo('pick'); else openPick(b.dataset.go); });
for (const [id, key] of [['segLen', 'len'], ['segDiff', 'diff']]) {
  $(id).querySelectorAll('button').forEach(b => b.onclick = () => {
    $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (key === 'len') S.lenSetting = +b.dataset.v; else S.diff = b.dataset.v;
    try { localStorage.setItem('jl-' + key, b.dataset.v); } catch (e) {}
  });
}
let setFrom = 'sTitle';
function renderSettings() {
  $('segCam').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === camMode));
  $('segCine').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === cineMode));
  $('segBook').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === bookMode));
  $('segGoal').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === goalMode));
  $('segRep').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === rpMode));
  $('segEye').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === eyeMode));
  $('segFans').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === fanMode));
  $('segCrowd').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === crowdLevel()));   // (what it is now, if it's turned itself down)
}
function openSettings(from) { setFrom = from; renderSettings(); show('sSet'); }
function closeSettings() { show(setFrom); }
$('bCtl').onclick = () => openSettings('sTitle');
$('psCtl').onclick = () => openSettings('sPause');
$('setCtl').onclick = () => openControls('sSet');
$('setDone').onclick = closeSettings;
$('segCam').querySelectorAll('button').forEach(b => b.onclick = () => { setCamMode(b.dataset.v); renderSettings(); });
$('segGoal').querySelectorAll('button').forEach(b => b.onclick = () => { goalMode = b.dataset.v; try { localStorage.setItem('jl-goals', goalMode); } catch (e) {} renderSettings(); });
$('segRep').querySelectorAll('button').forEach(b => b.onclick = () => { rpMode = b.dataset.v; try { localStorage.setItem('jl-replay', rpMode); } catch (e) {} renderSettings(); });
$('segEye').querySelectorAll('button').forEach(b => b.onclick = () => { eyeMode = b.dataset.v; if (eyeMode === 'first') eyFetch(); try { localStorage.setItem('jl-peneye', eyeMode); } catch (e) {} renderSettings(); });
$('segBook').querySelectorAll('button').forEach(b => b.onclick = () => { bookMode = b.dataset.v; try { localStorage.setItem('jl-book', bookMode); } catch (e) {} renderSettings(); });
$('segCine').querySelectorAll('button').forEach(b => b.onclick = () => { cineMode = b.dataset.v; try { localStorage.setItem('jl-cine', cineMode); } catch (e) {} renderSettings(); });
$('segFans').querySelectorAll('button').forEach(b => b.onclick = () => { fanMode = b.dataset.v; try { localStorage.setItem('jl-fans', fanMode); } catch (e) {} renderSettings(); });
$('segCrowd').querySelectorAll('button').forEach(b => b.onclick = () => { setCrowdMode(b.dataset.v); renderSettings(); });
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
$('pkBack').onclick = () => { if (pick.step === 2) { pick.step = 1; pick.opp = null; renderPick(); } else if (pick.mode === 'cup') cuCutTo('pick'); else show('sTitle'); };
$('pkGrid').onclick = e => { const b = e.target.closest('.team'); if (!b || b.disabled) return; const i = +b.dataset.i; if (pick.step === 2) pick.opp = i; else pick.mine = i; renderPick(); };
$('pkRand').onclick = () => { let i; do { i = Math.floor(Math.random() * TEAMS.length); } while (pick.step === 2 && i === pick.mine || pick.mode === 'cup' && !cuK().ok(TEAMS[i].c)); if (pick.step === 2) pick.opp = i; else pick.mine = i; renderPick(); };
$('pkGo').onclick = pickGo;
$('psResume').onclick = togglePause;
$('psRestart').onclick = () => { S.paused = false; const L = S.last; if (!L) return quitToMenu(); if (L.mode === 'pens') beginPens(L.a, L.b); else beginMatch(L.a, L.b, L.mode); };
$('psQuit').onclick = quitToMenu;
$('bPause').onclick = togglePause;
const sndIcon = () => { $('bSnd').innerHTML = muted ? LOOK.MUTED : LOOK.SOUND; };
$('bSnd').onclick = () => { muted = !muted; sndIcon(); try { localStorage.setItem('jl-mute', muted ? '1' : '0'); } catch (e) {} audioOn(); if (CRW.bus) CRW.bus.gain.value = muted ? 0 : 1; ambLevel(inMatch() ? .05 : 0); focusGame(); };
sndIcon();
touchWire();

// ---------- the cups ----------
// Three knockout cups: lose and you're out. Two ways to play each one: full matches, or every round a shoot-out (CU.pens). They're saved after every round.
// Each has a shape of its own: rings for the World Cup, squares for the Euros, zigzags for the Copa América. It's cut in the grass, its trophy's made of it, and it's how
// the picture wipes from one part to the next. Each has its own bracket, walk-out and celebration as well. The colours are the same everywhere.
// CU is what's going on now. Its parts (CUP): pick, team, open (the pattern's mown), bracket, tactics (they're further down), walk, match, lift, lost
// (fr: there's no cup, only the tactics board, in the middle of a friendly)
const CU_EU = 'ENG POR SCO WAL IRL FRA ESP GER NED ITA CRO AUT BEL BIH CZE NOR SUI SWE TUR'.split(' '), CU_SA = 'ARG BRA COL ECU PAR URU'.split(' '), CU_NA = 'USA MEX CAN CUW HAI PAN'.split(' ');
const CUPS = {     // kind: its shape   size: how many teams   ok: who can play in it
  world: { n: 'World Cup', the: 'the World Cup', kind: 0, size: 32, ok: () => true },
  euro: { n: 'Euros', the: 'the Euros', kind: 1, size: 16, ok: c => CU_EU.includes(c) },
  copa: { n: 'Copa América', the: 'the Copa América', kind: 2, size: 8, ok: c => CU_SA.includes(c) || CU_NA.includes(c) }
}, CUK = Object.keys(CUPS), ROUND = { 32: 'Round of 32', 16: 'Round of 16', 8: 'Quarter-final', 4: 'Semi-final', 2: 'Final' };
const CU = { on: false, fr: false, cup: 'world', pens: false, part: '', t: 0, pt: 0, v: null, from: null, bk: 1, bd: 1, B: null, E: null, M: null, mowers: 0, look: null, hold: false, drop: false, rev: null, save: { won: {}, on: {}, mine: {}, cup: 'world', pens: false },
  U: { uT: { value: 0 }, uKind: { value: 0 }, uCut: { value: 1 }, uGold: { value: -9 }, uCards: { value: -9 }, uHop: { value: new THREE.Vector3() }, uRolls: { value: -9 }, uRain: { value: 0 }, uC: { value: new THREE.Vector3(CX, 0, CY) }, uB: { value: new THREE.Vector3(1500, 420, 1100) } } };
const cuK = () => CUPS[CU.cup], cuKind = () => CU.fr ? 0 : cuK().kind, cuKeyOf = k => k + (CU.pens ? '-pens' : ''), cuKey = () => cuKeyOf(CU.cup), cuPlaying = () => CU.on && CU.part === 'match';
const RINGW = 128, LANE = (PH + 120) / 11, laneY = i => -60 + (i + .5) * LANE;     // what one mower cuts: how wide a ring is, and a lane from goal to goal

// ----- who plays who -----
// CU.B: me: your team, rd: the pairs of every round so far, res: their results, r: the round to play next, won: how many you've won, out: you've lost, champ: who's won it all, tac: your tactics
const cuLast = () => Math.log2(cuK().size) - 1, cuRound = r => ROUND[cuK().size >> r] || '', cuSize = k => `${CUPS[k].size} teams, ${Math.log2(CUPS[k].size)} ${CU.pens ? 'shoot-outs' : 'matches'}`;
function cuDrawUp(me) {
  const K = cuK(), n = K.size, by = l => l.map(i => [i, TEAMS[i].r + Math.random() * .9]).sort((a, b) => b[1] - a[1]).map(o => o[0]), all = TEAMS.map((_, i) => i).filter(i => i !== me && K.ok(TEAMS[i].c)), sa = i => CU_SA.includes(TEAMS[i].c);
  // (in the Copa América all six from South America are in, and guests from further north make it up to eight)
  const L = by([me, ...(K.kind === 2 ? [...all.filter(sa), ...shuffle(all.filter(i => !sa(i)))] : by(all))].slice(0, n));
  // the best are kept apart: the top two can only meet in the final, the top four in the semi-finals, and so on
  for (let a = 2; a < n; a *= 2) L.splice(a, a, ...shuffle(L.slice(a, a * 2)));
  let o = [0]; while (o.length < n) { const m = o.length * 2; o = o.flatMap(s => Math.random() < .5 ? [s, m - 1 - s] : [m - 1 - s, s]); }
  const rd = []; for (let i = 0; i < n; i += 2) rd.push([L[o[i]], L[o[i + 1]]]);
  return CU.B = { me, rd: [rd], res: [], r: 0, won: 0, out: false, champ: -1, tac: null };
}
const cuOpp = () => { const B = CU.B, p = (B.rd[B.r] || []).find(p => p.includes(B.me)); return p ? p[p[0] === B.me ? 1 : 0] : -1; };
// the matches you're not in
function simMatch(a, b) {
  const ra = TEAMS[a].r, rb = TEAMS[b].r, ga = poisson(clamp(1.3 + .32 * (ra - rb), .3, 3)), gb = poisson(clamp(1.3 + .32 * (rb - ra), .3, 3));
  return { w: ga > gb ? a : gb > ga ? b : (Math.random() < .5 + .08 * (ra - rb) ? a : b), ga, gb, pens: ga === gb };
}
function simPens(a, b) {
  const q = .03 * (TEAMS[a].r - TEAMS[b].r), k = [[], []]; let i = Math.random() < .5 ? 0 : 1, w;
  while ((w = pensWinner(k)) < 0) { k[i].push(Math.random() < clamp(.75 + (i ? -q : q), .5, .95)); i = 1 - i; }
  const [ga, gb] = k.map(l => l.filter(Boolean).length); return { w: w ? b : a, ga, gb, pens: false };
}
// a round goes by. s: your score and theirs. pens: yours was a draw, settled by a shoot-out
function cuNext(win, s, pens) {
  const B = CU.B, prs = B.rd[B.r], res = B.res[B.r] = prs.map(p => { if (!p.includes(B.me)) return (CU.pens ? simPens : simMatch)(p[0], p[1]); const f = p[0] === B.me; return { w: win ? B.me : p[f ? 1 : 0], ga: s[f ? 0 : 1], gb: s[f ? 1 : 0], pens }; });
  if (!B.out) { if (win) B.won++; else B.out = true; } B.r++;
  if (prs.length === 1) { B.champ = res[0].w; return; }
  const nx = []; for (let i = 0; i < res.length; i += 2) nx.push([res[i].w, res[i + 1].w]); B.rd.push(nx);
}
// your match is over: the rest of the round is too, and it's saved there and then
function cuResult(win, s, pens) {
  const B = CU.B, W = CU.save, k = cuKey(); B.at = B.r; cuNext(win, s, pens); while (B.out && B.champ < 0) cuNext();
  if (B.champ >= 0) delete W.on[k]; else W.on[k] = cuPack(B); if (B.champ === B.me) W.won[k] = (W.won[k] || 0) + 1; cuStore();
}
// ----- saving: one of each kind can be on the go. Teams are saved by their codes, so a new team in the game doesn't mix them up -----
const cuIdx = c => TEAMS.findIndex(t => t.c === c);
const cuPack = B => ({ me: TEAMS[B.me].c, rd: B.rd.map(r => r.map(p => p.map(i => TEAMS[i].c))), res: B.res.map((r, i) => r.map((m, j) => [B.rd[i][j].indexOf(m.w), m.ga, m.gb, m.pens ? 1 : 0])), ...(B.tac && { tac: B.tac }) });
// (null if it doesn't add up: a team that's gone, or half a save)
function cuUnpack(o) {
  try {
    const n = cuK().size, me = cuIdx(o.me), rd = o.rd.map(r => r.map(p => p.map(cuIdx))), res = o.res.map((r, i) => r.map(([w, ga, gb, p], j) => ({ w: rd[i][j][w], ga: +ga, gb: +gb, pens: !!p }))), r = res.length;
    const ok = rd.length === r + 1 && r <= cuLast() && rd.every((l, i) => l.length === n >> (i + 1) && l.every((p, j) => p.length === 2 && p.every((t, h) => t >= 0 && (!i || t === res[i - 1][j * 2 + h].w)))) && res.every((l, i) => l.length === rd[i].length && l.every(m => m.w >= 0 && m.ga >= 0 && m.gb >= 0)) && rd[r].some(p => p.includes(me)) && new Set(rd[0].flat()).size === n;
    return ok ? { me, rd, res, r, won: r, out: false, champ: -1, tac: cuTacFrom(me, o.tac) } : null;
  } catch (e) { return null; }
}
function cuStore() { CU.save.cup = CU.cup; CU.save.pens = CU.pens; try { localStorage.setItem('jl-cup', JSON.stringify(CU.save)); } catch (e) {} }
function cuLoad(o) {
  if (!o || typeof o !== 'object') return; const W = CU.save;
  for (const c of CUK) for (const p of [false, true]) { CU.cup = c; CU.pens = p; const k = cuKey(), n = o.won && Math.floor(o.won[k]), B = o.on && o.on[k]; if (n > 0) W.won[k] = n; if (B && cuUnpack(B)) W.on[k] = B; }
  for (const c of CUK) { const t = o.mine ? o.mine[c] : c === 'world' && o.me; if (cuIdx(t) >= 0 && CUPS[c].ok(t)) W.mine[c] = t; }     // (o.me: from when there was only the World Cup)
  CU.cup = W.cup = CUPS[o.cup] ? o.cup : 'world'; CU.pens = W.pens = !!o.pens;
}

// ----- what's in the picture (made the first time the cups are opened) -----
const cuPut = o => { o.visible = false; GL.scene.add(o); return o; };
// boxes [x, up, y, w, h, d, colour, turn] joined into one shape with its colours in it
function cuBoxes(list) {
  const gs = list.map(([x, y, z, w, h, d, c, r]) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), n = g.attributes.position.count, k = new Float32Array(n * 3), C = new THREE.Color(c); if (r) g.rotateZ(r); g.translate(x, y, z); for (let i = 0; i < n; i++) C.toArray(k, i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g; }), o = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'color']) { const all = gs.map(g => g.attributes[a].array), f = new Float32Array(all.reduce((s, v) => s + v.length, 0)); let at = 0; for (const v of all) { f.set(v, at); at += v.length; } o.setAttribute(a, new THREE.BufferAttribute(f, 3)); }
  return o;
}
const cuCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// ----- writing. px: how big the letters are -----
const cuFont = (g, px) => { g.font = `${px}px "Turf 11", sans-serif`; }, cuWid = (g, s, px) => { cuFont(g, px); return g.measureText(s).width; };
// no wider than max: smaller letters if it doesn't fit
function cuText(g, s, x, y, px, max) { const w = cuWid(g, s, px); if (w > max) cuFont(g, px * max / w); g.fillText(s, x, y); }
// a score, up against the right (end), and where it begins. A small P after it: it went to penalties, and they won
function cuScore(g, n, p, end, y, px) { g.textAlign = 'right'; if (p) { const w = cuWid(g, 'P', px * .54); g.fillText('P', end, y); end -= w + px * .06; } const w = cuWid(g, n, px); g.fillText(n, end, y); return end - w - px * .2; }
// a team's flag, as a picture (c) and to put on things (t). f: do this once it's drawn (they take a moment)
const CU_FLAG = new Map();
function cuFlag(ti, f) {
  let o = CU_FLAG.get(ti);
  if (!o) {
    const c = cuCanvas(330, 220), g = c.getContext('2d'), im = new Image(); g.fillStyle = TEAMS[ti].h[0]; g.fillRect(0, 0, 330, 220); o = { c, t: texOf(c), ok: false, q: [] }; CU_FLAG.set(ti, o);
    im.onload = () => { g.drawImage(im, 0, 0, 330, 220); o.t.needsUpdate = true; o.ok = true; for (const f of o.q.splice(0)) f(); if (CU.M) for (const k of CUK) if (CU.M.P[k] && CU.M.P[k].ti === ti) CU.M.P[k].draw(); };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(LOOK.flag(TEAMS[ti]).replace('<svg class="fl"', '<svg xmlns="http://www.w3.org/2000/svg" width="330" height="220"'));
  }
  if (f) { if (o.ok) f(); else o.q.push(f); } return o;
}
const cuFlags = () => { for (const i of CU.B.rd[0].flat()) cuFlag(i); };     // (so ask for them early)
// in a cup the fans wave their country's own flag
function cuFans() { const on = CU.on && !!CU.M; FANU.uNat.value = on ? 1 : 0; if (on) S.teams.forEach((T, i) => { FANU[i ? 'uFlagB' : 'uFlagA'].value = cuFlag(T.ti).t; }); }
// The trophies. They're our own, not copies of the real ones: eleven gold blades of grass in a ring; a square silver cup with long straight handles; a silver bowl with a
// zigzag rim on three steps. bands: one for every round, navy until you've won it. grip, wide: where the hands go
function cuTrophy(kind) {
  const M = CU.M, hot = kind ? M.silver : M.gold, g = new THREE.Group(), bands = [], q2 = Math.SQRT2;
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.userData.dyn = true; g.add(o); return o; };
  const turn = (n, r0, r1, h, z, m) => { const q = new THREE.CylinderGeometry(r1, r0, h, n); q.rotateY(Math.PI / n); q.translate(0, z + h / 2, 0); return add(q, m); };
  const tris = T => { const q = new THREE.BufferGeometry().setFromPoints(T.map(v => new THREE.Vector3(...v))); q.computeVertexNormals(); return add(q, hot); };
  const bar = (x0, z0, x1, z1, w, d) => { const q = new THREE.BoxGeometry(w, hyp(x1 - x0, z1 - z0) + w * .8, d); q.rotateZ(-Math.atan2(x1 - x0, z1 - z0)); q.translate((x0 + x1) / 2, (z0 + z1) / 2, 0); return add(q, hot); };
  if (kind === 0) {
    turn(11, 6.2, 5.6, 2.4, 0, M.navy); turn(11, 5.1, 4.7, .6, 2.4, hot); turn(11, 2, 2, 7.4, 3, M.navy);
    [4, 3.2, 2.8, 2.8, 3.2].forEach((r, i) => bands.push([turn(11, r, r, 1.12, 3.2 + i * 1.38, hot)]));
    turn(11, 2.2, 4.5, 8.6, 10, hot);
    for (let i = 0; i < 11; i++) {
      const a = (i + .5) * TAU / 11, c = Math.sin(a), s = Math.cos(a), top = [25.6, 23, 24.6, 22.4, 25.2, 23.4, 24.8, 22.6, 25.4, 23.2, 24.2][i];
      const P = [[2, 9.8, .72, .5], [3, 14, 1.02, .7], [4.8, 19.4, 1.1, .6], [6.7, top, 0, 0]].map(([R, z, w, d]) => [[R + d, 0], [R, w], [R - d, 0], [R, -w]].map(([r, e]) => [c * r + s * e, z, s * r - c * e])), T = [];
      for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) { const q = P[k][j], r = P[k][(j + 1) % 4], u = P[k + 1][j], v = P[k + 1][(j + 1) % 4]; T.push(q, r, u, r, v, u); }
      tris(T);
    }
    return { g, bands, hot, n: -1, grip: 5, wide: 4.4 };
  }
  if (kind === 1) {
    turn(4, 4.7 * q2, 4.3 * q2, 2.4, 0, M.navy); [3.6, 3, 2.5, 2.1].forEach((r, i) => bands.push([turn(4, r * q2, r * q2, 1.35, 2.5 + i * 1.6, hot)])); turn(4, 1.7 * q2, 1.7 * q2, 7, 2.4, M.navy);
    turn(4, 1.9 * q2, 4.1 * q2, 8.4, 8.9, hot); turn(4, 4.1 * q2, 3 * q2, 4.8, 17.3, hot); turn(4, 3 * q2, 4.4 * q2, 3, 22.1, hot); turn(4, 3.9 * q2, 3.9 * q2, .3, 24.95, M.navy);
    for (const s of [1, -1]) { bar(s * 3.1, 21.3, s * 8, 21.3, 1, 1.5); bar(s * 8, 21.3, s * 8, 12.6, 1, 1.5); bar(s * 8, 12.6, s * 2.9, 12.6, 1, 1.5); }
    return { g, bands, hot, n: -1, grip: 4.4, wide: 4.4 };
  }
  for (const [r, z] of [[8.6, 0], [7, 2.6], [5.4, 5.2]]) {     // (a band here is the eight plates round one step)
    turn(8, r, r, 2.5, z, M.navy); const b = [], d = r * Math.cos(Math.PI / 8), w = 2 * r * Math.sin(Math.PI / 8) * .7;
    for (let i = 0; i < 8; i++) { const o = new THREE.BoxGeometry(w, 1.5, .35); o.translate(0, z + 1.25, d); o.rotateY(i * TAU / 8); b.push(add(o, hot)); } bands.push(b);
  }
  turn(8, 2.1, 1.5, 2, 7.7, hot); const at = (i, r, z) => { const a = i * TAU / 22; return [Math.sin(a) * r, z, Math.cos(a) * r]; }, rim = j => at(j, j % 2 ? 7.4 : 8.5, j % 2 ? 16 : 20), T = [];
  for (let i = 0; i < 22; i++) { const A = at(i, 1.4, 9.6), B = at(i + 1, 1.4, 9.6), C = at(i, 6.2, 13), D = at(i + 1, 6.2, 13), E = rim(i), F = rim(i + 1); T.push(A, B, C, B, D, C, C, D, E, D, F, E, C, D, [0, 12.2, 0]); }
  tris(T); for (const s of [1, -1]) { bar(s * 7.2, 16.6, s * 11.4, 18.6, 1, 1.4); bar(s * 11.4, 18.6, s * 9.4, 13.6, 1, 1.4); bar(s * 9.4, 13.6, s * 4.6, 12.2, 1, 1.4); }
  return { g, bands, hot, n: -1, grip: 3.9, wide: 7 };
}
// what one stands on, with its name on the front and a line or two under it (ti: a team's flag goes before the first of them). on: it's the one you've picked, in yellow
function cuPlinth() {
  const c = cuCanvas(768, 460), t = texOf(c), g = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(50, 30, 34), new THREE.MeshLambertMaterial()), f = new THREE.Mesh(new THREE.PlaneGeometry(50, 30), new THREE.MeshBasicMaterial({ map: t }));
  box.position.y = 15; f.position.set(0, 15, 17.1); box.castShadow = box.receiveShadow = true; g.add(box, f);
  const o = { g, words: null, ti: -1, on: false, draw(words, ti = -1, on = false) {
    if (words) Object.assign(o, { words, ti, on }); if (!o.words) return; const x = c.getContext('2d'), [big, a, b] = o.words, bg = o.on ? PAL.ochreGold : PAL.inkDark, ink = o.on ? PAL.inkDark : PAL.paperCream, hot = o.on ? PAL.inkDark : PAL.ochreGold;
    x.fillStyle = bg; x.fillRect(0, 0, 768, 460); box.material.color.set(bg); box.material.emissive.set(bg).multiplyScalar(.3); x.textAlign = 'left';
    const line = (s, y, px, col, ti = -1) => { const F = ti < 0 ? 0 : px * 1.8, w = cuWid(x, s, px), k = Math.min(1, (694 - F) / w), l = 384 - (w * k + F) / 2; if (F) x.drawImage(cuFlag(ti).c, l, y - px * .83, px * 1.45, px * .97); x.fillStyle = col; cuFont(x, px * k); x.fillText(s, l + F, y - px * .35 * (1 - k)); };
    if (b) { line(big, 196, 132, ink); line(a, 292, 58, ink, o.ti); line(b, 380, 58, hot); } else { line(big, 224, 140, ink); line(a, 358, 92, hot, o.ti); } t.needsUpdate = true;
  } };
  return o;
}
// the pattern mown into the pitch. It lies over the usual stripes, under the white lines, and shows as far as the mowers have got (uCut). Kind 3 is just the usual stripes: under the tactics board
// it's high enough to hide the pitch's own lines
function cuMown() {
  const m = new THREE.MeshLambertMaterial({ color: '#FFFFFF' });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uKind: CU.U.uKind, uCut: CU.U.uCut, uA: { value: new THREE.Color(PAL.turfBase) }, uB: { value: new THREE.Color('#438F3C') }, uS: { value: new THREE.Color(PAL.turfStripe) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform float uKind, uCut; uniform vec3 uA, uB, uS;\nfloat stripe(float q) { float e = max(fwidth(q), 1e-4); return smoothstep(.5 - e, .5 + e, abs(fract(q * .5) - .5) * 2.); }').replace('#include <color_fragment>', `
        { const float T = 6.2831853, L = ${LANE.toFixed(3)}; float k; vec3 B = uB;
          if (uKind > 2.5) { B = uS; k = stripe(vG.x / ${(PW / 20).toFixed(3)} - 1.5); }
          else if (uKind < .5) { vec2 d = vG - vec2(${CX}., ${CY}.); float a = atan(d.y, d.x), s = T / 11.; if (mod(a + T * .25, T) > uCut * T) discard; k = stripe(cos(mod(a + T * .25 + s * .5, s) - s * .5) * length(d) / ${RINGW}. + .5); }
          else {
            float q = (vG.y + 60.) / L, z = (abs(fract(q * .5 + .25) - .5) * 2. - .5) * L * .5, x = vG.x - (uKind < 1.5 ? 0. : z); if (x > mix(-70., ${PW}. + 170., uCut)) discard;
            k = uKind < 1.5 ? mix(stripe(vG.x / L + .5), 1. - stripe(vG.x / L + .5), stripe(q + .5)) : stripe(x / (L * .72));
          }
          diffuseColor.rgb = mix(B, uA, k); }`);
  };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(PW + 200, PH + 180), m); o.rotation.x = -Math.PI / 2; o.position.set(CX, .14, CY); o.receiveShadow = true; return o;
}
// (all: false for the tactics board in a friendly, which needs no more than the grass and the lines)
function cuBuild(all = true) {
  if (!GL.r) return; const M = CU.M || (CU.M = { T: {}, P: {}, own: [] }), navy = PAL.inkDark, white = PAL.paperCream, yellow = PAL.ochreGold, ink = KIT.ink;
  if (!M.lines) {
    M.mown = cuPut(cuMown());
    // the lines of the brackets and of the tactics board
    M.lines = cuPut(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#FFFFFF' }), 260)); M.lines.setColorAt(0, _col.set(white)); M.lines.frustumCulled = false; M.lines.receiveShadow = true;
  }
  if (!all || M.mow) return;
  // the gold and the silver: they reflect a little stadium of their own (sky, dark stands, pale ground)
  const env = new THREE.Scene(), eg = new THREE.SphereGeometry(10, 32, 24), P = eg.attributes.position, col = new Float32Array(P.count * 3), C = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 10, a = Math.atan2(P.getZ(i), P.getX(i)); C.set(y > .55 ? white : y > .2 ? (Math.sin(a * 3) > .1 ? white : PAL.sky) : y > 0 ? navy : y > -.4 ? (Math.sin(a * 5 + 1) > -.2 ? '#F4F8FA' : PAL.slateMist) : y > -.7 ? PAL.slateMist : '#E4ECF0').toArray(col, i * 3); }
  eg.setAttribute('color', new THREE.BufferAttribute(col, 3)); env.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(GL.r), envMap = pm.fromScene(env, .03).texture, metal = (color, roughness) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMap, envMapIntensity: 1.35, flatShading: true, side: THREE.DoubleSide }); pm.dispose();
  M.gold = metal('#FFC53A', .3); M.silver = metal('#EEF3F5', .25); M.navy = new THREE.MeshLambertMaterial({ color: navy, flatShading: true });
  CUK.forEach((k, i) => { M.T[k] = cuTrophy(i); cuPut(M.T[k].g); M.P[k] = cuPlinth(); cuPut(M.P[k].g); });
  GL.redraw.push(() => { for (const k of CUK) M.P[k].draw(); for (const b of M.ban || []) b.key = ''; });
  // eleven mowers, each with a groundskeeper on it
  M.mow = cuPut(new THREE.InstancedMesh(cuBoxes([[0, 6, 0, 46, 5, 24, navy], [25, 5, 0, 8, 9, 34, white], [13, 14, 0, 20, 12, 18, yellow], [3.5, 17, 0, 1.6, 12, 16, white], [-5, 11, 0, 13, 3.4, 15, navy], [-12.5, 17.5, 0, 3.4, 14, 15, navy], [-25, 13, 0, 15, 15, 25, white], [-25, 21, 0, 17, 2, 27, navy],
    [12, 5.5, 13.5, 11, 11, 4, ink], [12, 5.5, -13.5, 11, 11, 4, ink], [-14, 7, 14, 14, 14, 5, ink], [-14, 7, -14, 14, 14, 5, ink], [-5, 21, 0, 8.4, 16, 12.5, PAL.terracottaWarm], [-4.5, 33.5, 0, 8, 8.4, 8, KIT.clay], [-4, 38.6, 0, 9.4, 3, 9.4, yellow], [1.6, 37.6, 0, 5, 1.2, 8, yellow], [3, 14, 4, 12, 5, 5, navy], [3, 14, -4, 12, 5, 5, navy], [2, 23, 7, 12, 3.4, 3.4, PAL.terracottaWarm, -.2], [2, 23, -7, 12, 3.4, 3.4, PAL.terracottaWarm, -.2], [8, 23, 0, 1.6, 8, 9, navy, -.5]]), new THREE.MeshLambertMaterial({ vertexColors: true }), 11));
  M.mow.castShadow = true; M.mow.frustumCulled = false;
}
// a lot of bits of paper, all moved by the shader. src: where one of them is (aS: four numbers of its own from 0 to 1)
function cuPaper(key, n, cols, w, h, src) {
  const U = CU.U, rng = seeded(n), g = new THREE.PlaneGeometry(w, h), I = new THREE.Matrix4(), m = cuPut(new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(rng), 4));
  for (let i = 0; i < n; i++) { m.setMatrixAt(i, I); m.setColorAt(i, _col.set(cols[Math.floor(rng() * cols.length)])); } m.frustumCulled = false; m.material.customProgramCacheKey = () => 'paper' + key;
  m.material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT: U.uT, uGold: U.uGold, uRain: U.uRain, uC: U.uC, uB: U.uB }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vS;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; uniform float uT, uGold, uRain; uniform vec3 uC, uB; varying float vS;\nvec3 spin(vec3 v, float a, float b) { float c = cos(a), n = sin(a); v.yz = vec2(c * v.y - n * v.z, n * v.y + c * v.z); c = cos(b); n = sin(b); v.xz = vec2(c * v.x - n * v.z, n * v.x + c * v.z); return v; }').replace('#include <begin_vertex>', `vec3 transformed; {\n${src} }`);
  };
  return m;
}
// ----- what only one of the cups needs, made the first time you play in it -----
const CARDW = 9, cuOwn = [
  // the World Cup
  M => {
    const U = CU.U, navy = PAL.inkDark, white = PAL.paperCream, yellow = PAL.ochreGold;
    // the stage it's lifted on: eleven sides
    M.stage = cuPut(new THREE.Group()); M.stage.position.set(CX, 0, CY); for (const [r, h, z, c] of [[132, 4, 0, navy], [112, 4, 4, white], [106, 1, 8, yellow], [100, .6, 9, PAL.terracottaWarm]]) { const g = new THREE.CylinderGeometry(r, r, h, 11); g.rotateY(Math.PI / 11); g.translate(0, z + h / 2, 0); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c, flatShading: true })); m.castShadow = m.receiveShadow = true; M.stage.add(m); }
    // the two enormous flags the teams walk out between
    M.huge = [0, 1].map(() => { const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uT = U.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += sin(position.x * .031 + uT * 3.4) * 4.2 + sin(position.y * .045 - uT * 2.6 + position.x * .02) * 3. + 9.;'); }; const o = cuPut(new THREE.Mesh(new THREE.PlaneGeometry(372, 248, 42, 28), m)); o.rotation.x = -Math.PI / 2; o.receiveShadow = true; return o; });
    // gold paper out of five cannons round the stage: up fast, then down slowly, and it stays where it lands
    M.gun = cuPaper('gun', 2400, [yellow, yellow, '#F2B632', yellow, white], 5.6, 3.2, `
        float i = floor(aS.x * 5.), q = uGold - aS.y * .22 - floor(aS.w * 4.) * 2.6, a0 = (i + .5) / 5. * 6.28318 + .3; float on = step(0., q); q = max(q, 0.); float k = 1.75, e = (1. - exp(-k * q)) / k; vec3 P = vec3(${CX}., 12., ${CY}.) + vec3(cos(a0), 0., sin(a0)) * 118.;
        float th = aS.z * 6.28318, r = 90. * sqrt(fract(aS.w * 13.7)); vec3 v = vec3(-cos(a0) * 70. + cos(th) * r, 380. + 330. * fract(aS.z * 5.3), -sin(a0) * 70. + sin(th) * r); P += v * e; P.y -= 46. * max(0., q - .5) * smoothstep(.3, 1.6, q); P.x += sin(uT * (1.4 + aS.z) + aS.w * 30.) * 9. * min(1., q); float fl = length(P.xz - vec2(${CX}., ${CY}.)) < 100. ? 10.2 : .9, land = step(P.y, fl); P.y = max(P.y, fl);
        float a = uT * (3. + 5. * aS.z) + aS.w * 60.; vS = mix(.72 + .28 * abs(cos(a)), 1., land); transformed = P + spin(position, mix(a, 1.5708, land), aS.y * 40. + (1. - land) * uT) * on;`);
  },
  // the Euros: a wall of cards in the long stand, two rows of them for every row of seats. First they're checks, then they turn over one after another and make a flag (cuWall)
  M => {
    const U = CU.U, cols = 112, rows = 26, n = cols * rows, g = new THREE.PlaneGeometry(CARDW - .5, 8.8), aB = new Float32Array(n * 3), rng = seeded(16), st = STANDS[0], m = M.cards = cuPut(new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), n)), e = d => (rng() - .5) * 2 * d; Object.assign(m, { cols, rows, key: '', half: 1, frustumCulled: false });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c; DUM.position.set(CX + (c - (cols - 1) / 2) * CARDW + e(.3), TER.h0 + r / 2 * TER.H + 27 + e(.4), st.front + st.sg * (r / 2 * TER.D + 3)); DUM.rotation.set(-.3 + e(.05), e(.05), e(.03)); DUM.scale.setScalar(1); DUM.updateMatrix(); m.setMatrixAt(i, DUM.matrix); m.setColorAt(i, _col.set(PAL.paperCream)); _col.set((r + c) % 2 ? PAL.paperCream : PAL.sky).toArray(aB, i * 3); }
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 3));
    m.material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uCards: U.uCards, uHop: U.uHop, uT: U.uT }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCards, uT; uniform vec3 uHop; attribute float aT; attribute vec3 aB;').replace('#include <color_vertex>', '#include <color_vertex>\nif (uCards - aT < .15) vColor.rgb = aB;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; { float up = clamp((uCards + 1.1 - aT * .3) / .25, 0., 1.), d = (instanceMatrix[3].x - uHop.z) / 150.;
        transformed.y *= max(.04, abs(cos(clamp((uCards - aT) / .3, 0., 1.) * 3.14159))); transformed.y += sin(uT * 2. + aT * 9.) * .35 - (1. - up) * 12. + (uHop.x + uHop.y * exp(-d * d)) * 7. * abs(sin(uT * 7. + aT * 4.)); transformed *= step(.01, up); }`);
    };
  },
  // the Copa América: paper coming down, paper that's landed, and rolls thrown out of the stand (the paper follows the way the roll went)
  M => {
    const U = CU.U, white = PAL.paperCream, yellow = PAL.ochreGold, rng = seeded(8), hue = p => rng() < p ? white : rng() < .55 ? yellow : PAL.sky;
    M.rain = cuPaper('rain', 3200, [white, white, white, white, yellow, PAL.sky], 6, 3.4, `
        float f = aS.w; vec3 w = vec3(aS.x, fract(aS.y - uT * (42. + 40. * f) / uB.y), fract(aS.z * 7.13)), P = uC + (w - vec3(.5, 0., .5)) * uB; P.x += sin(uT * (1.3 + f) + f * 31.) * 11.; P.z += cos(uT * (1.1 + f) + f * 17.) * 8.;
        float a = uT * (2. + 5. * f) + f * 60.; vS = .8 + .2 * abs(cos(a)); transformed = P + spin(position, a, aS.x * 40. + uT * 1.4) * step(aS.z * .999, uRain);`);
    const L = []; for (let i = 0; i < 1500; i++) L.push([CX + (rng() - .5) * 2100, -60 + 1250 * rng() ** 1.7]); L.sort((a, b) => (a[1] > -8) - (b[1] > -8));     // (what's off the pitch comes first: that's all there is of it in a match)
    M.litter = cuPut(new THREE.InstancedMesh(new THREE.PlaneGeometry(5.5, 3.2), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), L.length)); M.litter.off = L.filter(p => p[1] <= -8).length; M.litter.frustumCulled = false;
    L.forEach(([x, y], i) => { DUM.position.set(x, .75, y); DUM.rotation.set(-Math.PI / 2, 0, rng() * TAU); DUM.scale.setScalar(.8 + rng() * .5); DUM.updateMatrix(); M.litter.setMatrixAt(i, DUM.matrix); M.litter.setColorAt(i, _col.set(hue(.8))); });
    const N = 130, SG = 26, A = { aO: [], aV: [], aQ: [], color: [] }, ix = [];
    for (let i = 0; i < N; i++) {
      const x = CX + (rng() - .5) * 1500, r = 3 + rng() * 9, v = [(rng() - .5) * 190, 190 + rng() * 150, 230 + rng() * 260], t = rng() * 2.4, c = new THREE.Color(hue(.72)), b = i * (SG + 1) * 2;
      for (let s = 0; s <= SG; s++) for (const d of [-1, 1]) { A.aO.push(x, 56 + r * 14, -118 - r * 22); A.aV.push(...v); A.aQ.push(t, s / SG, d, i); A.color.push(c.r, c.g, c.b); }
      for (let s = 0; s < SG; s++) { const o = b + s * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(A.aO.length), 3)); for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(A[k]), k === 'aQ' ? 4 : 3)); g.setIndex(ix);
    M.rolls = cuPut(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); M.rolls.frustumCulled = false;
    M.rolls.material.onBeforeCompile = s => { s.uniforms.uRolls = U.uRolls; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aO, aV; attribute vec4 aQ; uniform float uRolls;').replace('#include <begin_vertex>', `vec3 transformed; { float T = mod(uRolls, 7.5), q = max(0., T - aQ.x - aQ.y * 1.05), g = 175., tl = (aV.y + sqrt(aV.y * aV.y + 4. * g * (aO.y - 1.))) / (2. * g); q = min(q, tl);
        vec3 P = aO + aV * q - vec3(0., g * q * q, 0.); P.y = max(P.y, 1.); float w = aQ.y * 9. + aQ.w * 1.7, air = smoothstep(1., 12., P.y); P += vec3(sin(w * 2.), 0., cos(w)) * 5. * aQ.y * air; P += vec3(cos(w * 1.5), sin(w * 1.5) * air, sin(w)) * aQ.z * 1.7; transformed = mix(aO, P, step(0., uRolls) * step(aQ.x, T)); }`); };
    // the bracket's banners, and the zigzag behind the cup at the top of it
    M.ban = []; for (let r = 0; r < 3; r++) for (let m = 0; m < 4 >> r; m++) {
      const c = cuCanvas(700, 420), t = texOf(c), q = new THREE.PlaneGeometry(1, 1, 16, 8), mt = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#FFFFFF', emissiveMap: t, emissiveIntensity: .42 }), ph = r * 2.1 + m * 1.3; q.translate(0, -.5, 0);
      mt.onBeforeCompile = s => { s.uniforms.uT = U.uT; s.uniforms.uP = { value: ph }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uP;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += (sin(position.x * 9. + uT * 2.6 + uP) * 2.6 + sin(position.x * 17. - uT * 3.4 + uP) * 1.1 + 2.) * -position.y;'); };
      const o = cuPut(new THREE.Mesh(q, mt)), pole = cuPut(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: PAL.inkDark }))); o.receiveShadow = true; M.ban.push({ r, m, c, t, o, pole, key: '' });
    }
    const sh = new THREE.Shape(); sh.moveTo(-1, 0); for (let i = 0; i <= 12; i++) sh.lineTo(-1 + i / 6, i % 2 ? 1 : .74); sh.lineTo(1, 0); M.zig = cuPut(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: PAL.terracottaWarm })));
  }
];
// the wall of cards gets a team's flag. (On an upright phone it's a narrower wall, so all of it's in the picture)
function cuWall(ti) {
  const m = CU.M.cards, { cols, rows } = m, n = cuUpr() ? 60 : cols, key = `${ti} ${n}`; if (m.key === key) return; m.key = key; m.half = n * CARDW / 2; const T = m.geometry.attributes.aT, at = c => (c - (cols - n) / 2 + .5) / n, rng = seeded(16);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const q = at(c), k = rng(); T.array[r * cols + c] = q > 0 && q < 1 ? q * 1.5 + k * .22 + r * .004 : 99; } T.needsUpdate = true;
  const pic = cuFlag(ti).c; cuFlag(ti, () => { if (m.key !== key) return; const { width: w, height: h } = pic, d = pic.getContext('2d').getImageData(0, 0, w, h).data; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const j = (Math.floor((1 - (r + .5) / rows) * h) * w + clamp(Math.floor(at(c) * w), 0, w - 1)) * 4; m.setColorAt(r * cols + c, _col.setRGB(d[j] / 255, d[j + 1] / 255, d[j + 2] / 255, THREE.SRGBColorSpace)); } m.instanceColor.needsUpdate = true; });
}
// the mowers: all in a line like the hand of a clock, side by side from goal to goal, or in a zigzag. k: how far round, or along, they are
function cuMow(k, dt) {
  const m = CU.M.mow, s = CU.mowers, K = cuKind(), q = -Math.PI / 2 + k * TAU, w = TAU / 11, a = K ? 0 : q + Math.PI / 2; m.visible = s > .01; if (!m.visible) return;
  for (let i = 0; i < 11; i++) {
    const r = (i + .5) * RINGW / Math.cos(((k * TAU + w / 2) % w) - w / 2), x = K ? lerp(-70, PW + 170, k) - 24 + (K === 2 ? (i % 2 ? -.25 : .25) * LANE : 0) : CX + Math.cos(q) * r, y = K ? laneY(i) : CY + Math.sin(q) * r;
    DUM.position.set(x, .6 * Math.abs(Math.sin(CU.t * 21 + i)), y); DUM.rotation.set(0, -a, 0); DUM.scale.setScalar(1.7 * clamp(s * 1.6 - i * .055, 0, 1) + 1e-4); DUM.updateMatrix(); m.setMatrixAt(i, DUM.matrix);
    if (dt && Math.random() < dt * 20 && x > -90 && x < PW + 90 && y > -70 && y < PH + 70) PARTS.push({ kind: 'bit', x: x - Math.cos(a) * 44, y: y - Math.sin(a) * 44 + rnd(-14, 14), z: 14, vx: -Math.cos(a) * 60 + rnd(-40, 40), vy: -Math.sin(a) * 60 + rnd(-40, 40), vz: rnd(60, 150), life: .7, c: i % 2 ? PAL.turfShadow : PAL.turfBase, s: 2 });
  }
  m.instanceMatrix.needsUpdate = true;
}

// ----- the scenes -----
// Made the same way as the ends of a shoot-out (ENDS): init puts everyone in place, tick moves them, cam films it. S.teams[0] is always you. hum: how loud the crowd is, and how clear
const cuCap = T => penTaker(T), cuOrder = T => { const c = cuCap(T); return [c, ...T.players.filter(p => p !== c)]; }, cuAway = l => l.forEach((p, i) => { ePut(p, -2400 - i * 20, -2400, 0); p.pin = true; });   // (the captain; everyone, with him first; and everyone who isn't needed, out of the way)
const cuDrum = (v = 1) => { if (AC && !muted) { tone('sine', 118, 48, .2, .75 * v); hiss(.05, .16 * v, 420, .8); } }, cuRoar = (v = 1) => { if (!crowdPlay('roar', 1.25 * v, .02)) sfx('goal'); crowdPlay('roar', .8 * v, .1, 900, .72); };
const cuChamps = () => banner('CHAMPIONS!', `${S.teams[0].d.n} win ${cuK().the}`);
// his hands on the cup, wherever E.cup says it is (C.a: which way its two sides point). k: how far he's got hold of it
function cuGrab(p, C, k = 1) {
  const R = p.rig; if (!R) return; const T = CU.M.T[CU.cup], v = p.vs || { px: p.x, py: p.y, pz: 0, s: 1 }, c = Math.cos(C.a), n = Math.sin(C.a), w = T.wide * C.s, z = C.z + T.grip * C.s, r = R.r2[0] * c + R.r2[1] * n > 0 ? 1 : -1;
  const to = s => [v.px + (C.x + c * w * s - v.px) / v.s, v.py + (C.y + n * w * s - v.py) / v.s, v.pz + (z - v.pz) / v.s, k]; p.hnd = [to(r), to(-r)];
}
// the cup in front of him, from low by his knees (0), past his chest (.5) to over his head (1). z0: what he's standing on
const cuHeld = (p, k, z0 = 0, s = .95) => { const q = k < .5 ? eMix([14, 13], [14.5, 30], ease(k * 2)) : eMix([14.5, 30], [3, 56.5], ease(k * 2 - 1)); return { x: p.x + Math.cos(p.face) * q[0], y: p.y + Math.sin(p.face) * q[0], z: z0 + q[1] - CU.M.T[CU.cup].grip * s, a: p.face + Math.PI / 2, s }; };
// crouching on something: his feet flat on it (z0) and the rest of him that much lower, instead of up on his toes
function cuFlat(p, z0) {
  const R = p.rig; if (!R) return; const d = Math.min(R.legs[0].ank[2], R.legs[1].ank[2]) - z0 - 2.4; if (d <= .02) return; p.dz = d; const h = Math.hypot(R.f2[0], R.f2[1]) || 1, f = [R.f2[0] / h, R.f2[1] / h];
  for (const v of [R.o, R.neck, R.hc, R.cw, R.chest, R.ball, ...R.shirt, ...R.shorts, ...R.legs.flatMap(L => [L.hip, L.knee, L.ank]), ...R.arms.flatMap(A => [A.sh, A.el, A.hand])]) v[2] -= d;
  for (const L of R.legs) { L.toe = [L.ank[0] + f[0] * FIG.foot, L.ank[1] + f[1] * FIG.foot, z0 + 2.1]; L.heel = [L.ank[0] - f[0] * 1.2, L.ank[1] - f[1] * 1.2, z0 + 2.1]; }
}
const cuStand = (x, y, s) => { CU.look = { x, y, z: 30, s, a: 0 }; CU.M.P[CU.cup].draw([cuK().n.toUpperCase(), 'Final']); };   // (on its stand, by the pitch)
const cuHop = (Q, a) => { Q.thR += .55 * a; Q.knR += 1 * a; Q.thL += .35 * a; Q.knL += .8 * a; };
// half of how wide the picture is a step away from the camera, for a scene (cuCam makes it wider on a narrow screen)
const cuWide = fov => Math.min(Math.tan(fov * Math.PI / 360) * Math.max(1, 1.2 * H / W), Math.tan(32 * Math.PI / 180)) * W / H;
const CUS = {
  // eleven mowers cut the pattern
  open: {
    dur: 5.9, hum: () => [.1, 1500],
    init(E) { cuAway(S.players); CU.U.uCut.value = 0; CU.mowers = 1; E.k = 0; if (AC && !muted) { tone('sawtooth', 58, 66, 4.6, .07); tone('sawtooth', 87, 99, 4.6, .035); hiss(4.4, .05, 300, .5); } },
    tick(E, dt) { E.k = clamp((E.t - .55) / 4.1, 0, 1); CU.U.uCut.value = E.k; if (E.t > 5.1) CU.mowers = Math.max(0, CU.mowers - dt * 2); },
    cam(E, t) {
      const u = ease((t - .5) / 2.1), up = W < H; if (cuKind()) { const x = lerp(-70, PW + 170, E.k), y = laneY(7), v = E.k * 420; return eMix([Math.max(x - 200, -90), y + 120, 80, x + 30, y - 10, 10, 40], [CX - 330 + v, CY + 1150, up ? 2500 : 1700, CX - 60 + v * .6, CY - 40, 0, 40], u); }
      const q = -Math.PI / 2 + E.k * TAU, r = 4.5 * RINGW, x = CX + Math.cos(q) * r, y = CY + Math.sin(q) * r, c = -Math.sin(q), s = Math.cos(q); return eMix([x - c * 190 + 60, y - s * 190 + 90, 74, x + c * 30, y + s * 30, 14, 40], [CX, CY + (up ? 900 : 1130), up ? 2700 : 2150, CX, CY + 40, 0, 40], u);
    }
  },
  // ----- before a match, one for each cup -----
  walk: [
    // the World Cup: your fans pull their tifo over the end, then the teams walk out side by side between two enormous flags. In the final they walk past the cup, and the other end holds up its cards
    {
      dur: 8, hum: () => [.45, 5200],
      init(E) {
        E.L = S.teams.map((T, s) => { const L = cuOrder(T); L.forEach((p, i) => { ePut(p, CX + (s ? 27 : -27), CY - 215 - i * 34, Math.PI / 2); p.vy = 50; }); return L; });
        if (E.final) cuStand(CX, CY - 20, 1.3); CU.M.huge.forEach((m, i) => { const t = cuFlag(S.teams[i].ti).t; if (m.material.map !== t) { m.material.map = t; m.material.needsUpdate = true; } m.position.set(CX + (i ? 1 : -1) * (W < H ? 236 : 318), 0, CY - 10); });
        E.fan = fsDice(1) ? E.final ? 4.6 : 2.8 : 0; E.dur = this.dur + E.fan; CROWD.tTifo = E.fan; CROWD.tifo = CROWD.cards = .2; crowdEvent('sing', 0, 0, E.dur); crowdEvent('sing', 1, 0, E.dur); CROWD.beat = 0; crowdSay('chant', 0, .9); crowdPlay('roar', .5, .1, 7000);
      },
      tick(E) { if (E.t < E.fan) { for (const p of S.players) p.dvx = p.dvy = p.vx = p.vy = 0; return; } E.L.forEach((L, s) => L.forEach(p => { const by = E.final ? Math.exp(-(((p.y - (CY - 20)) / 46) ** 2)) : 0; eGo(p, CX + (s ? 1 : -1) * (27 + 17 * by), p.y + 60, 56); if (E.final && p.y > CY - 190 && p.y < CY - 14) p.eye = { x: CX, y: CY - 20 }; else eEye(p); })); },
      cam(E, t) {
        if (t < E.fan) {   // (on a narrow screen it's filmed from further back, so the whole tifo's in the picture)
          const k = t < 2.8 ? 0 : 1, e = k ? 1 - CROWD.left : CROWD.left, R = k ? 0 : 84 + 450 * H / W / Math.tan(fsEndCam(e, 0, 1, 1, 0)[6] * Math.PI / 360); return [...fsEndCam(e, k ? 130 : -150, k ? 900 : Math.max(930, R + 90), k ? 800 : Math.max(780, R), k ? (t - 2.8) / 1.8 : t / 2.8), 1];
        }
        t -= E.fan; const u = ease(t / 5.4), v = ease((t - 3.6) / 4.2), f = E.final ? 0 : 1; return eMix([CX + lerp(34, -10, u), CY + lerp(66 - f * 60, 270, u), lerp(34, 92, u), CX, CY - lerp(24 + f * 90, 60, u), lerp(44 - f * 10, 34, u), 40], [CX, CY + 660, 400, CX, CY - 30, 0, 40], v);
      }
    },
    // the Euros: the teams stand in a line, yours with a hand on their hearts, while everyone behind them holds up a card and it turns into your flag. In the final the cup's in front of them
    {
      dur: 7.6, hum: E => [lerp(.3, .62, ease((E.t - 2.4) / 1.6)), 5200],
      init(E) {
        S.teams.forEach((T, s) => cuOrder(T).forEach((p, i) => {
          ePut(p, CX + (s ? 1 : -1) * (24 + i * 21), 84, Math.PI / 2); p.pin = true;
          finSet(p, 'stand', false, s ? Q => { Q.aTR = Q.aTL = -.28; Q.aKR = Q.aKL = .75; Q.aAR = Q.aAL = .05; Q.hPit = -.08; } : (Q, t, q) => { HH(q, [-3, 6.4, 10.6], null); Q.hPit = -.1; }); p.fin.t = 5;
        }));
        if (E.final) cuStand(CX, 146, 1.3); cuWall(S.teams[0].ti); CU.U.uCards.value = -2.5; CROWD.tTifo = 9; crowdEvent('sing', 0, 0, E.dur); CROWD.beat = 0; crowdSay('chant', 0, .8);
      },
      tick(E) { CU.U.uCards.value = E.t - 2.5; CU.U.uHop.value.x = .35 * ease((E.t - 4.2) / .8); for (const p of S.players) eEye(p); if (E.t > 2.5 && !E.n) { E.n = true; if (AC && !muted) hiss(2.2, .22, 3200, .7); crowdPlay('roar', .7, .5, 5000); } },
      cam(E, t) { const u = clamp(t / 3.4, 0, 1), R = Math.max(760, (CU.M.cards.half + 16) / cuWide(40)); return eMix([CX - 262 + 190 * u, 170, 37, CX - 292 + 190 * u, 84, 39, 40], [CX + 6, R - 120, 104, CX, -120, 96, 40], ease((t - 2.9) / 3.6)); }
    },
    // the Copa América: they run out into the paper, with the drums going. In the final they run past the cup
    {
      dur: 6.4, hum: () => [.6, 6000],
      init(E) {
        E.L = S.teams.map((T, s) => { const L = cuOrder(T); L.forEach((p, i) => { ePut(p, CX + (s ? 24 : -24), 250 - i * 31, Math.PI / 2); p.vy = 120; p.sd = (s ? 1 : -1) * (.55 + ((i * 7) % 11) / 11); finSet(p, i ? (i * 5) % 4 === 0 ? 'wings' : null : 'pump', true); }); return L; });
        if (E.final) cuStand(CX, 690, 1.3); CU.U.uRolls.value = .5; E.b = .2; E.n = 0; for (const i of [0, 1]) crowdEvent('sing', i, 0, E.dur + 2); CROWD.bpm = 60 / .42; CROWD.beat = -.2 / .42;     // (everyone jumps to the drums)
      },
      tick(E) { for (const L of E.L) L.forEach((p, i) => { const far = clamp((p.y - 260) / 420, 0, 1); eGo(p, CX + Math.sign(p.sd) * 24 + p.sd * (W < H ? 34 : 130) * far, p.y + 90, 148 - (i % 3) * 5); eEye(p); }); if (E.t > E.b) { if (!E.n) cuRoar(.8); E.b += E.n++ % 4 === 3 ? .21 : E.n % 5 === 0 ? .21 : .42; cuDrum(.55); } },
      cam(E, t) { const u = ease(t / 6.4), v = (E.final && W < H ? 828 : 800) + 124 * (t < 1 ? 0 : t < 2 ? (t - 1) ** 2 / 2 : t - 1.5); return [CX + lerp(W < H ? -3 : -20, W < H ? 6 : 14, u), v, lerp(20, 46, u), CX, v - 560, lerp(66, 58, u), 44]; }
    }
  ],
  // ----- you've won it, one for each cup. act: the words on the button until done -----
  lift: [
    // the World Cup: up it goes. They crouch round him with their fingers going: hold to lift it, let go early to tease them
    {
      act: 'Hold to lift it', done: E => E.up != null, hum: E => E.up == null ? [.3, 3000] : [.75, 7000],
      init(E) {
        const T = S.teams[0], c = E.H = cuCap(T), M = E.M = T.players.filter(p => p !== c), spot = [[-26, 6], [26, 6], [-51, 0], [51, 0], [-13, -25], [13, -25], [-39, -27], [39, -27], [-64, -26], [64, -26]]; cuAway(S.teams[1].players);
        ePut(c, CX, CY + 30, Math.PI / 2); M.forEach((p, i) => ePut(p, CX + spot[i][0], CY + 30 + spot[i][1], Math.PI / 2)); T.players.forEach((p, i) => { p.pin = true; p.z = 9.6; p.ho = i * 1.7; });
        E.k = 0; E.up = null; E.nd = .3; E.cup = cuHeld(c, 0, 9.6);
        finSet(c, 'stand', false, Q => { const k = 1 - E.k; Q.pit = .42 * k - .05; Q.thR = Q.thL = .75 * k; Q.knR = Q.knL = 1.15 * k; Q.hPit = -.12 - .16 * E.k; Q.abR = Q.abL = .2; if (E.up != null) cuHop(Q, E.air || 0); });
        for (const p of M) finSet(p, 'crouch', false, (Q, t, q) => { const c = 1 - E.k * .75, w = 1 - E.k; Q.thR *= c; Q.thL *= c; Q.knR *= c; Q.knL *= c; Q.pit *= c; Q.aTR = lerp(1.35, 2.3, E.k) + .2 * w * Math.sin(t * 21 + q.idx); Q.aTL = lerp(1.35, 2.3, E.k) + .2 * w * Math.sin(t * 19 + q.idx * 2); Q.aKR = .5 + .3 * w * Math.sin(t * 23 + q.idx * 3); Q.aKL = .5 + .3 * w * Math.sin(t * 25 + q.idx); });
      },
      tick(E, dt) {
        // (left alone, he teases them twice and then lifts it himself)
        const c = E.H, h = CU.hold || !E.mine && (E.t > 1.9 && E.t < 2.35 || E.t > 3.5 && E.t < 3.95 || E.t > 5.2) || E.t > 12;
        if (E.up == null) {
          if (h && !E.h) cuDrum(1.1); E.h = h; E.k = clamp(E.k + (h ? dt / .8 : -dt / .28), 0, 1); if (E.t > E.nd) { E.nd = E.t + lerp(.34, .11, E.k); cuDrum(.3 + .4 * E.k); }
          if (E.k >= 1) { E.up = E.t; cuRoar(1.1); crowdEvent('goal', 0, 0, 20); CU.hold = false; for (const p of E.M) finSet(p, p.idx % 4 === 3 ? 'pump' : 'hop', false, (Q, t, q) => { cuHop(Q, q.air || 0); const a = .22 * Math.sin(E.t * 9 + q.ho); Q.aTR += a; if (q.idx % 4 !== 3) Q.aTL -= a; }); }
        }
        const u = E.up == null ? -1 : E.t - E.up, k = u < 0 ? E.k * .62 : lerp(.62, 1, ease(u / .2)); CU.U.uGold.value = u;
        const jump = p => u < 0 ? 0 : u < .62 ? Math.sin(Math.PI * clamp((u - (p === c ? .1 : .02)) / .55, 0, 1)) : Math.max(0, Math.sin((u - .62) * (p === c ? 5.4 : 6.6) + p.ho * (u < 2 ? .2 : 1))) * (p === c ? .45 : .8);
        E.air = jump(c); c.z = 9.6 + 15 * E.air; for (const p of E.M) { p.air = jump(p); p.z = 9.6 + 17 * p.air; p.eye = E.cup; }
        E.cup = cuHeld(c, k, c.z); if (u > 0) E.cup.z += 1.6 * Math.sin(u * 9); cuGrab(c, E.cup); eEye(c);
        if (u > .5 && !E.bn) { E.bn = true; cuChamps(); } if (u > (E.nr || 2.4)) { E.nr = u + 2.6; crowdPlay('roar', .85, 0, 7000); }
      },
      cam(E, t) {
        const u = E.up == null ? 0 : t - E.up, h = ease(u / .45), v = ease((u - 2.4) / 8), a = Math.PI / 2 - .12 + .3 * ease(u / 4) + .6 * v, r = lerp(lerp(lerp(168, 150, ease(t / 5)), 186, h), 410, v), z = lerp(lerp(lerp(44, 34, ease(t / 5)), 30, h), 235, v); return [CX + Math.cos(a) * r, CY + 26 + Math.sin(a) * r, z, CX, CY + 24 - 70 * v, lerp(38, 62, h) - 52 * v, 38];
      }
    },
    // the Euros: it goes down the line in front of the wall of cards, and everyone gets a go. Every press passes it on. st: he's lifting it (0), it's up (1), coming down (2), on its way to the next man (3)
    {
      act: 'Pass it on', done: E => E.i > 10, hum: E => E.i > 10 ? [.75, 7000] : E.st === 1 ? [.6, 6500] : [.34, 4500],
      init(E) {
        const T = S.teams[0], [c, ...M] = cuOrder(T), L = E.L = [c, ...M.filter(p => !p.gk), ...M.filter(p => p.gk)]; cuAway(S.teams[1].players); E.y = 30; E.i = E.st = 0; E.q = -1.6; E.x = CX - 5 * 23; E.rip = 0; E.rx = E.x;
        L.forEach((p, i) => { ePut(p, CX + (i - 5) * 23, E.y, -Math.PI / 2); p.pin = true; p.ho = i; p.air = p.arms = 0; }); cuWall(T.ti); CU.U.uCards.value = 9; E.cup = cuHeld(c, .5);
        for (const p of L) finSet(p, 'link', false, (Q, t, q) => { const a = q.arms; cuHop(Q, q.air); if (a) for (const s of 'RL') { Q['aT' + s] = lerp(Q['aT' + s], 2.65, a); Q['aA' + s] = lerp(Q['aA' + s], .45, a); Q['aK' + s] = lerp(Q['aK' + s], .3, a); } Q.hPit = -.14 * a; });
      },
      tap(E) { if (E.st === 1) { E.st = 2; E.q = 0; } else E.go = true; },
      tick(E, dt) {
        const L = E.L, D = [.34, E.go ? .1 : .5, .26, .3].map(d => d * (E.i < 2 ? 1 : E.i < 5 ? .86 : .74)); let q = 0;
        if (E.i < 11) {
          E.q += dt / D[E.st]; if (E.q >= 1) {
            if (E.st === 1) E.go = false; E.q = 0; E.st = (E.st + 1) % 4; if (!E.st) E.i++;
            if (E.st === 1) { E.rip = 1; E.rx = L[E.i].x; if (E.i < 10) { crowdPlay('roar', .5 + .03 * E.i, 0, 7000); cuDrum(.7); crowdEvent('goal', 0, 0, .9); } else { E.i = 11; E.t1 = E.t; cuRoar(1.1); crowdEvent('goal', 0, 0, 20); CU.U.uCards.value = -.01; cuChamps(); } }     // (the last man: everybody goes mad, and the cards turn over all over again)
          }
          q = clamp(E.q, 0, 1);
        }
        CU.U.uCards.value += dt; const last = E.i > 10, p = L[Math.min(E.i, 10)], u = last ? E.t - E.t1 : 0; E.rip = Math.max(0, E.rip - dt / 1.1); CU.U.uHop.value.set(last ? lerp(.9, .3, ease((u - 3) / 4)) : 0, E.rip, E.rx);
        for (const o of L) {
          const on = last || E.st === 1 || E.st === 0 && q > .5, a = last ? Math.max(0, Math.sin(u * 6.4 + o.ho * (u < 1.2 ? 0 : 1.9))) * .8 : E.st === 1 ? Math.sin(Math.PI * q) * (o === p ? .5 : .75) : 0;
          o.hnd = null; o.arms = clamp(o.arms + (on && o !== p ? dt : -dt) / .16, 0, 1); o.air = lerp(o.air, a, Math.min(1, dt * 22)); o.z = Math.max(.01, 13 * o.air); o.eye = E.cup;
        }
        E.cup = cuHeld(p, last || E.st === 1 ? 1 : E.st === 0 ? lerp(.5, 1, ease(q / .8)) : E.st === 2 ? lerp(1, .5, ease(q)) : .5, p.z);
        if (E.st === 3 && !last) { const n = L[E.i + 1], b = cuHeld(n, .5), k = ease(q); E.cup = Object.assign(E.cup, { x: lerp(E.cup.x, b.x, k), y: lerp(E.cup.y, b.y, k) - 3 * Math.sin(Math.PI * k), z: lerp(E.cup.z, b.z, k) }); cuGrab(n, E.cup, ease(q * 1.6)); cuGrab(p, E.cup, 1 - ease(q * 1.7 - .7)); } else cuGrab(p, E.cup);
        E.x += (E.cup.x - E.x) * Math.min(1, 3.4 * dt); if (last && u > (E.nr || 2)) { E.nr = u + 2.6; crowdPlay('roar', .85, 0, 7000); }
      },
      cam(E, t) {
        if (E.i > 10) { const u = ease((t - E.t1) / 6), k = W < H ? lerp(-12, 26, u) : 0; return [CX + lerp(218, 176, u), -70, lerp(24, 46, u), CX + lerp(104, 62, u) + k, E.y + 6, lerp(52, 44, u), 50]; }
        const v = ease(t / 2.4); return [E.x + lerp(-70, 26, v), E.y + lerp(120, 176, v), lerp(28, 40, v), E.x + 4, E.y - 60, lerp(46, 62, v), 40];
      }
    },
    // the Copa América: he's carried round on two team-mates' shoulders through the paper, and everyone jumps to the drum. Every press bangs it
    {
      act: 'Bang the drum', done: E => E.n > 5, hum: E => E.rs ? [.75, 7000] : [.45, 5000], from: E => E.f + lerp(.62, -.75, ease(E.t / 17)),     // (from: which side of him it's filmed from)
      init(E) {
        const T = S.teams[0], [c, ...M] = cuOrder(T), b = M.slice().sort((p, q) => htOf(p) - htOf(q)); let j = 1; for (let i = 1; i < b.length - 2; i++) if (htOf(b[i + 1]) - htOf(b[i]) < htOf(b[j + 1]) - htOf(b[j])) j = i;     // (the two who are nearest each other's height carry him)
        E.H = c; E.C = [b[j], b[j + 1]]; E.O = M.filter(p => !E.C.includes(p)); cuAway(S.teams[1].players); E.f = -.2; E.x = CX - 230; E.y = CY + 190; E.n = 0; E.bt = .6; E.k = .55; E.va = this.from(E); E.open = [E.va - .39, .6]; CU.U.uRolls.value = .4; CROWD.bpm = 60 / .46;
        ePut(c, E.x, E.y, E.f); c.pin = true; c.z = 24; finSet(c, 'seat', false, Q => { Q.hPit = -.24; Q.pit = -.05; }); const q = Math.cos(E.f), s = Math.sin(E.f);
        E.C.forEach((p, i) => { const o = i ? -11.5 : 11.5; ePut(p, E.x - q * 3 - s * o, E.y - s * 3 + q * o, E.f); finSet(p, 'carry', true); }); E.O.forEach((p, i) => { const a = i * TAU / 8 + .4; ePut(p, E.x + Math.cos(a) * 46, E.y + Math.sin(a) * 46, a + Math.PI); p.nj = 1e9; }); crowdEvent('sing', 0, 0, 9);
      },
      tap(E) { E.n++; E.bt = E.t; },
      tick(E, dt) {
        const c = E.H, C = E.C; E.f += .085 * dt; const q = Math.cos(E.f), s = Math.sin(E.f), v = 34; E.x += q * v * dt; E.y += s * v * dt;
        if (E.t >= E.bt) {
          E.bt = E.t + .46; E.n += .34; E.hit = E.t; CROWD.beat = Math.round(CROWD.beat); cuDrum(.95); for (const p of E.O) { p.jvz = 118 * JUMP * rnd(.88, 1.08); p.jz = Math.max(p.jz, .01); }
          if (E.n > 1.6 && !E.rs) { E.rs = true; cuRoar(1.05); crowdEvent('goal', 0, 0, 20); cuChamps(); }
        }
        if (E.rs) E.k = Math.min(1, E.k + dt / .5); if (E.rs && E.t > (E.nr || 5)) { E.nr = E.t + 2.6; crowdPlay('roar', .85, 0, 7000); }
        C.forEach((p, i) => { const o = i ? -11.5 : 11.5, x = E.x - q * 3 - s * o, y = E.y - s * 3 + q * o; p.dvx = q * v + (x - p.x) * 6; p.dvy = s * v + (y - p.y) * 6; p.faceTo = E.f; eEye(p); });
        const mx = (C[0].x + C[1].x) / 2 + q * 3, my = (C[0].y + C[1].y) / 2 + s * 3, b = E.hit == null ? 0 : Math.max(0, 1 - (E.t - E.hit) / .3); c.x = mx; c.y = my; c.face = E.f;
        if (C[0].rig && C[1].rig && c.rig) {
          const h = (C[0].rig.arms[1].sh[2] + C[1].rig.arms[0].sh[2]) / 2; c.z = Math.max(.01, lerp(c.z, h + 3.4 - (c.rig.o[2] - c.jz) + 1.6 * b, .5));     // (he sits on their shoulders, and they hold his shins)
          C.forEach((p, i) => { const L = c.rig.legs[i], z = [0, 1, 2].map(j => lerp(L.knee[j], L.ank[j], .35)); p.hnd = [[z[0] + q * 3.4, z[1] + s * 3.4, z[2], .95], [z[0] + q * 3.4, z[1] + s * 3.4, z[2] + 4, .95]]; });
          const z = c.vs ? c.vs.pz + (c.rig.o[2] - c.vs.pz) * c.vs.s : c.rig.o[2], k = eMix([11, 13], [1.5, 30.5], ease(E.k * 2 - 1)); E.cup = { x: mx + q * k[0], y: my + s * k[0], z: z + k[1] - CU.M.T[CU.cup].grip * .95 + 3 * b * E.k, a: E.f + Math.PI / 2, s: .95 }; cuGrab(c, E.cup);
        }
        // (the rest dance round him, but leave a gap for the camera: it's in the middle of it as the cup goes up)
        const va = this.from(E); eEye(c); if (E.slots) for (const [, o] of E.slots) o[0] += va - E.va + .24 * Math.cos((E.t - 3) * .6) * dt; E.va = va; eRing(E, c, E.O, 190, 36); for (const p of E.O) p.nj = 1e9;
      },
      cam(E, t) { const k = ease(t / 17), a = this.from(E), r = lerp(150, 200, k); return [E.x + Math.cos(a) * r, E.y + Math.sin(a) * r, lerp(24, 74, k), E.x, E.y, lerp(52, 50, k), 42]; }
    }
  ],
  // you've lost the final: past the cup, and he can't help looking
  lost: {
    hum: () => [.16, 1100],
    init(E) {
      const [A, B] = S.teams, c = E.H = cuCap(A), M = A.players.filter(p => p !== c), y = E.y = CY - 74; cuStand(CX, CY - 20, 1.35); E.O = B.players; E.W = { x: CX + 120, y: CY - 400 };
      ePut(c, CX - 172, y + 6, 0); E.w = 0; finSet(c, 'arm', true); M.forEach((p, i) => { ePut(p, CX + 60 + i * 33, y - 26 + (i % 2) * 14, 0); finSet(p, i % 4 === 1 ? 'head' : 'arm', true); p.vx = 42; });
      E.O.forEach((p, i) => { const a = i * TAU / 11; ePut(p, E.W.x + Math.cos(a) * 40, E.W.y + Math.sin(a) * 40, a + Math.PI); }); crowdEvent('goal', 1, 0, 12); CROWD.tm.heads[0] = 12; crowdPlay('groan', .9, .05, 3000, .85); crowdPlay('roar', .35, .2, 700, .95); confetti(B, E.W.x, E.W.y);
    },
    tick(E, dt) {
      const c = E.H, stop = c.x > CX - 66 && E.w < 2.9; if (stop) E.w += dt; for (const p of S.teams[0].players) if (p !== c) { eGo(p, p.x + 50, p.y, 40); eEye(p); }
      if (stop) { c.dvx = c.dvy = 0; c.faceTo = 1.05; c.eye = { x: CX, y: CY - 20 }; } else { eGo(c, c.x + 50, E.y + 6, 45); if (c.x > CX - 120 && c.x < CX + 10) c.eye = { x: CX, y: CY - 20 }; else eEye(c); }
      eRing(E, E.W, E.O, 235, 26);
    },
    // (further back on a narrow screen: him and the whole stand. And looking down far enough for the words on it to be clear of the bar)
    cam(E, t) {
      const u = ease(t / 9), y = CY + lerp(96, 88, u) + Math.max(0, 63.5 / cuWide(42) - 93), z = lerp(40, 36, u), D = y - CY + 60, h = Math.tan(21 * Math.PI / 180) * Math.max(1, 1.2 * H / W), bar = $('sCup').querySelector('.bar').offsetHeight / H;
      const low = Math.atan((z - 4) / (y - CY + 3)) - Math.atan((1 - 2 * bar) * h); return [CX + lerp(34, 12, u), y, z, CX - lerp(14, 2, u) - (H > W ? 8 : 0), CY - 60, Math.min(lerp(44, 42, u), z - D * Math.tan(low)), 42];
    }
  }
};

// ----- the brackets. The World Cup's is laid out on the grass, in from both goal lines to the cup on the centre spot. The Euros' goes from one goal to the cup in the other. The Copa América's hangs in the stand -----
const cuUpr = () => H > W * 1.02;       // (on an upright phone they're filmed from the end, so they go up the screen)
// on the grass: where a match goes, how big its card is (w, h) and what's on it (ty: 0 flag, code, score; 1 flag, score; 2 only the flags; 3 flag, name, score; 4 the code under the flag). The World Cup final's two teams have a card each
function cuSpot(r, m) {
  const n = cuK().size >> (r + 1), c = n / 2, u = cuUpr();
  if (cuKind()) { const q = (u ? [[150, 222, 480, 4], [830, 430, 250, 0], [1390, 450, 260, 0], [1950, 560, 320, 0]] : [[-70, 580, 180, 3], [700, 590, 190, 3], [1440, 590, 210, 3], [2180, 640, 240, 3]])[r]; return { x: q[0], y: CY + ((m + .5) / n - .5) * PH, w: q[1], h: q[2], ty: q[3], s: 1 }; }
  if (n === 1) return { x: CX, y: CY, two: true }; const q = (u ? [[36, 222, 316, 2], [440, 420, 236, 0], [806, 440, 246, 0], [1120, 480, 260, 0]] : [[-222, 410, 180, 0], [258, 222, 188, 1], [574, 244, 214, 1], [908, 272, 238, 1]])[r];
  return { x: m < c ? q[0] : PW - q[0], y: CY + ((m % c + .5) / c - .5) * PH, w: q[1], h: q[2], ty: q[3], s: m < c ? 1 : -1 };
}
const cuFinal = i => cuUpr() ? { x: CX + (i ? 90 : -90), y: CY + (i ? 520 : -520), w: 500, h: 150 } : { x: CX + (i ? 252 : -252), y: CY, w: 214, h: 140 };
// how long ago a result was shown (below 0: not yet). A new round comes up one match after another, yours last
function cuSeen(r, m) {
  const B = CU.B, V = CU.rev; if (!B.res[r]) return -1; if (V == null || r < V) return 1e9; const n = B.res[r].length, g = Math.min(.09, .9 / n);
  return CU.pt - .7 - 1.5 * (r - V) - (B.rd[r][m].includes(B.me) ? n * g + .3 : m * g);
}
const cuIn = m => { if (!CU.drop) return 1e9; const B = CU.B, n = B.rd[0].length, g = Math.min(.12, 1.7 / n); return CU.pt - .2 - (B.rd[0][m].includes(B.me) ? n * g + .45 : m * g); };   // (the same for the first round coming in after the draw)
// who's in it by now: [team, how long he's been there] or null
const cuWho = (r, m, i) => { const B = CU.B; if (r === 0) { const t = cuIn(m); return t > 0 ? [B.rd[0][m][i], t] : null; } const t = B.rd[r] ? cuSeen(r - 1, m * 2 + i) - .85 : -1; return t > 0 ? [B.rd[r][m][i], t] : null; };
const cuRes = (r, m) => cuSeen(r, m) > 0 ? CU.B.res[r][m] : null, cuName = ti => ({ BIH: 'Bosnia', CZE: 'Czechia' })[TEAMS[ti].c] || TEAMS[ti].n;
// one team's line on a card: yours is yellow, and white once you're out
function cuRow(x, y, w, h, [ti, t], res, i, ty) {
  const g = ctx, me = ti === CU.B.me, lost = res && res.w !== ti, pop = 1 + .5 * (1 - ease(t / .22)), n = res ? i ? res.gb : res.ga : null, p = !!res && res.pens && !lost, c = TEAMS[ti].c;
  if (me) { g.fillStyle = lost ? PAL.paperCream : PAL.ochreGold; g.fillRect(x, y, w, h); } g.globalAlpha = lost ? .5 : 1; g.fillStyle = me ? PAL.inkDark : PAL.paperCream; g.textBaseline = 'alphabetic';
  const fl = (cx, cy, fh) => { const q = fh * pop; g.drawImage(cuFlag(ti).c, cx - q * .75, cy - q / 2, q * 1.5, q); };
  if (ty === 2) fl(x + w / 2, y + h / 2, Math.min(h * .84, w * .6));
  else if (ty === 4) {
    const fh = Math.min(h * .56, w * .6), by = y + h * .92, s = n == null ? c : `${c} ${n}`; let px = h * .3, a = cuWid(g, s, px), b = p ? cuWid(g, 'P', px * .54) + px * .06 : 0; const k = Math.min(1, w * .94 / (a + b)); px *= k; a *= k; b *= k; fl(x + w / 2, y + h * .06 + fh / 2, fh);
    const l = x + (w - a - b) / 2; g.textAlign = 'left'; cuFont(g, px); g.fillText(s, l, by); if (p) { cuFont(g, px * .54); g.fillText('P', l + a + px * .06, by); }
  } else {
    const by = y + h * .775, end = n == null ? x + w - h * .22 : cuScore(g, n, p, x + w - h * .22, by, h * .78), fh = ty === 1 ? Math.min(h * .68, (end - x - h * .2) / 1.5) : h * .68, q = Math.min((h - fh) / 2, h * .17), tx = x + q + fh * 1.5 + h * .22; fl(x + q + fh * .75, y + h / 2, fh);
    if (ty !== 1) { g.textAlign = 'left'; cuText(g, ty === 3 ? cuName(ti) : c, tx, by, h * .78, (ty === 3 ? Math.min(end, x + w - h * .81) : end) - tx); }     // (a name leaves room for the score from the start)
  }
  g.globalAlpha = 1;
}
function cuEmpty(x, y, w, h, c) { const q = clamp(h * .05, 2, 4), a = ctx.globalAlpha; cutBox(x + q / 2, y + q / 2, w - q, h - q, c); ctx.fillStyle = PAL.turfShadow; ctx.globalAlpha = a * .3; ctx.fill(); ctx.globalAlpha = a; ctx.strokeStyle = PAL.paperCream; ctx.lineWidth = q; ctx.lineJoin = 'miter'; ctx.stroke(); }
// a card with one team on it, or two
function cuCard(x, y, w, h, r, m, ty, only) {
  const who = [0, 1].map(i => only == null || only === i ? cuWho(r, m, i) : null), c = Math.min(h * (only == null ? .1 : .16), w * .16), res = cuRes(r, m), n = only == null ? 2 : 1; if (!who[0] && !who[1]) { cuEmpty(x, y, w, h, c); return; }
  ctx.save(); cutBox(x, y, w, h, c); ctx.fillStyle = PAL.inkDark; ctx.fill(); ctx.clip(); who.forEach((o, i) => { if (o) cuRow(x, y + (n === 1 ? 0 : i * h / 2), w, h / n, o, res, i, ty); }); ctx.restore();
}
// how many pixels a step on the pitch is, at a place
const cuPpu = (x, y) => { _b.set(x, 0, y).applyMatrix4(GL.cam.matrixWorldInverse); return H / 2 / Math.tan(GL.cam.fov * Math.PI / 360) / Math.max(1, -_b.z); };
function cuCards() {
  if (cuKind() === 2) return; const R = cuLast();
  for (let r = 0; r <= R; r++) for (let m = 0; m < cuK().size >> (r + 1); m++) {
    const P = cuSpot(r, m), t = r ? CU.drop ? CU.pt - .5 - r * .25 : 1e9 : cuIn(m); if (t <= 0) continue;
    if (P.two) { for (const i of [0, 1]) { const Q = cuFinal(i), k = cuPpu(Q.x, Q.y), [x, y] = scr(Q.x, Q.y, 0); cuCard(x - Q.w * k / 2, y - Q.h * k / 2, Q.w * k, Q.h * k, r, m, cuUpr() ? 0 : 1, i); } continue; }
    const k = cuPpu(P.x, P.y), [x, y] = scr(P.x, P.y, 0), w = P.w * k, h = P.h * k, d = r ? 0 : (1 - ease(t / .26)) * 54 - (t > .26 && t < .42 ? 5 * Math.sin((t - .26) / .16 * Math.PI) : 0);   // (they drop, and bounce a little)
    if (!r && t < .26) ctx.globalAlpha = ease(t / .12); cuCard(x - w / 2, y - h / 2 - d, w, h, r, m, P.ty); ctx.globalAlpha = 1;
  }
}
// in the stand: where a banner hangs, one row above another (z: its top edge), and how far it's unrolled (.1: still rolled up on its pole)
function cuCloth(r, m) { const n = 4 >> r, u = cuUpr(); return { x: CX + (m + .5 - n / 2) * (u ? 160 : 172) * (1 << r), y: [-100, -156, -210][r], z: (u ? [116, 236, 356] : [92, 166, 240])[r], w: u ? 150 : 146, h: u ? 92 : 62 }; }
const cuRoll = (r, m) => Math.max(.1, ease(Math.max(...[0, 1].map(i => { const o = cuWho(r, m, i); return o ? o[1] : 0; })) / .45));
function cuCloths(on) {
  const M = CU.M, Z = M.zig; Z.visible = on; if (on) { const P = cuCloth(2, 0); Z.position.set(P.x, P.z - 4, P.y - 16); Z.scale.set(P.w * .52, cuUpr() ? 128 : 84, 1); }
  for (const b of M.ban) {
    b.o.visible = b.pole.visible = on; if (!on) continue; const P = cuCloth(b.r, b.m), k = cuRoll(b.r, b.m), who = [0, 1].map(i => cuWho(b.r, b.m, i)), res = cuRes(b.r, b.m), key = [who.map(o => o && [o[0], cuFlag(o[0]).ok]), !!res, P.h, CU.B.me, who.some(o => o && o[1] < .3) ? CU.pt : 0].join();
    b.o.scale.set(P.w, P.h * k, 1); b.o.position.set(P.x, P.z, P.y); b.pole.position.set(P.x, P.z + .6, P.y); b.pole.scale.set(P.w + 8, 2.4, 2.4); if (b.key === key) continue; b.key = key;
    const g = b.c.getContext('2d'), w = 700, h = Math.round(w * P.h / P.w); if (b.c.height !== h) { b.c.height = h; b.t.dispose(); } g.fillStyle = PAL.paperCream; g.fillRect(0, 0, w, h); who.forEach((o, i) => { if (o) cuClothRow(g, i * h / 2, w, h / 2, o, res, i); }); g.fillStyle = PAL.inkDark; g.fillRect(0, h / 2 - 3, w, 6); b.t.needsUpdate = true;
  }
}
function cuClothRow(g, y, w, h, [ti, t], res, i) {
  const lost = res && res.w !== ti, fh = h * .74, by = y + h * .76, px = h * .72; g.fillStyle = ti === CU.B.me && !lost ? PAL.ochreGold : PAL.paperCream; g.fillRect(0, y, w, h); g.globalAlpha = lost ? .38 : 1; g.drawImage(cuFlag(ti).c, 22, y + h / 2 - fh / 2, fh * 1.5, fh);
  g.fillStyle = PAL.inkDark; g.textBaseline = 'alphabetic'; const end = res ? cuScore(g, i ? res.gb : res.ga, res.pens && !lost, w - 28, by, px) : w - 28, l = 22 + fh * 1.5 + h * .16; g.textAlign = 'left'; cuText(g, TEAMS[ti].c, l, by, px * (1 + .3 * (1 - ease(t / .25))), end - l); g.globalAlpha = 1;
}
// the lines from one match to the next: white, and the way you've come in yellow. On the grass they lie flat; in the stand they're poles
let cuN = 0;
function cuBar(A, C, w, h, c) {
  const l = hyp(C[0] - A[0], C[1] - A[1], C[2] - A[2]), m = CU.M.lines, up = Math.abs(C[2] - A[2]) > l * .99; if (l < .01 || cuN >= 260) return;
  DUM.position.set((A[0] + C[0]) / 2, (A[2] + C[2]) / 2, (A[1] + C[1]) / 2); DUM.up.set(0, up ? 0 : 1, up ? 1 : 0); DUM.lookAt(C[0], C[2], C[1]); DUM.up.set(0, 1, 0); DUM.scale.set(w, h, l + w); DUM.updateMatrix(); m.setMatrixAt(cuN, DUM.matrix); m.setColorAt(cuN, _col.set(c)); cuN++;
}
// along all of these places, as far as k (0 to 1)
function cuPath(P, k, w, h, c) {
  const D = P.slice(1).map((q, i) => hyp(q[0] - P[i][0], q[1] - P[i][1], q[2] - P[i][2])); let l = D.reduce((s, d) => s + d, 0) * clamp(k, 0, 1);
  for (let i = 0; i < D.length && l > 0; i++) { cuBar(P[i], eMix(P[i], P[i + 1], Math.min(1, l / Math.max(D[i], .01))), w, h, c); l -= D[i]; }
}
// from a match to the next one (in the Euros the final leads on to the cup)
function cuWay(r, m) {
  const K = cuKind(), R = cuLast(), u = cuUpr(), Z = .6, hx = P => (u ? P.h * 1.05 : P.w) / 2;
  if (K === 2) { if (r === R) return null; const A = cuCloth(r, m), X = cuCloth(r + 1, m >> 1), mid = lerp(A.z + 2, X.z - X.h, .5), y = A.y + 2; return [[A.x, y, A.z], [A.x, y, mid], [X.x, y, mid], [X.x, X.y + 2, X.z - X.h * cuRoll(r + 1, m >> 1) - 1]]; }
  const P = cuSpot(r, m); if (r === R) return K ? [[P.x + hx(P), P.y, Z], [PW - (u ? 340 : 150), CY, Z]] : null;
  const x0 = P.x + P.s * hx(P), Q = cuSpot(r + 1, m >> 1); if (Q.two) { const i = P.s > 0 ? 0 : 1, F = cuFinal(i); return u ? [[x0, P.y, Z], [F.x, P.y, Z], [F.x, F.y + (i ? -1 : 1) * F.w / 2, Z]] : [[x0, P.y, Z], [F.x - P.s * F.w / 2, F.y, Z]]; }
  const x1 = Q.x - P.s * hx(Q), xm = lerp(x0, x1, .5); return [[x0, P.y, Z], [xm, P.y, Z], [xm, Q.y, Z], [x1, Q.y, Z]];
}
function cuRoads() {
  const B = CU.B, R = cuLast(), cl = cuKind() === 2, w = cl ? 3 : cuUpr() ? 17 : 13, mine = r => B.rd[r].findIndex(p => p.includes(B.me)), lost = B.out ? clamp(cuSeen(B.won, mine(B.won)) / .8, 0, 1) : 0, yours = _col.set(PAL.ochreGold).lerp(new THREE.Color(PAL.paperCream), lost).getStyle(); cuN = 0;
  for (let r = 0; r <= R; r++) for (let m = 0; m < cuK().size >> (r + 1); m++) { const P = cuWay(r, m); if (P) cuPath(P, CU.drop ? (CU.pt - .3 - r * .3) / .7 : 1, w, cl ? w : .5, PAL.paperCream); }
  for (let r = 0; r < B.won; r++) { const m = mine(r), P = cuWay(r, m); if (P) cuPath(P.map(p => [p[0], p[1] + (cl ? .8 : 0), p[2] + .4]), (cuSeen(r, m) - .2) / .7, w * 1.7, cl ? w * 1.7 : .5, yours); }
}

// ----- the camera, for each part -----
const _fc = new THREE.PerspectiveCamera();
// far enough back, and moved over, so all of these places are in the free part of the screen. I: what's taken at the top, right, bottom and left. low: it's looking along the ground, not down at it
function cuFit(P, el, yaw, fov, I, low) {
  const c = _fc, t = Math.tan(fov * Math.PI / 360), se = Math.sin(el), ce = Math.cos(el), sy = Math.sin(yaw), cy = Math.cos(yaw), fw = Math.max(60, W - I[1] - I[3]), fh = Math.max(60, H - I[0] - I[2]); c.fov = fov; c.aspect = W / H; c.near = 6; c.far = 12000; c.updateProjectionMatrix();
  let x = 0, y = 0, z = 0, D = 2600; for (const p of P) { x += p[0] / P.length; y += p[1] / P.length; z += low ? (p[2] || 0) / P.length : 0; }
  for (let n = 0; n < 40; n++) {
    c.position.set(x + sy * D * ce, z + D * se, y + cy * D * ce); c.lookAt(x, z, y); c.updateMatrixWorld(); let l = 1e9, r = -1e9, a = 1e9, b = -1e9;
    for (const p of P) { _b.set(p[0], p[2] || 0, p[1]).project(c); const u = (_b.x + 1) / 2 * W, v = (1 - _b.y) / 2 * H; l = Math.min(l, u); r = Math.max(r, u); a = Math.min(a, v); b = Math.max(b, v); }
    const k = Math.max((r - l) / fw, (b - a) / fh), u = 2 * D * t / H, ex = ((l + r) / 2 - I[3] - fw / 2) * u * .8, ey = ((a + b) / 2 - I[0] - fh / 2) * u * .8; D *= lerp(1, k, .7); x += cy * ex; y -= sy * ex; if (low) z -= ey; else { x += sy * ey / se; y += cy * ey / se; }
  }
  return [x + sy * D * ce, y + cy * D * ce, z + D * se, x, y, z, fov];
}
// where the three cups stand while you pick: side by side next to the pitch, or (on an upright phone) the one you've picked in front of the other two
const PICK = { x: CX + 330, y: PH + 34, g: 84 }, cuPickAt = i => { if (!cuUpr()) return [PICK.x + (i - 1) * PICK.g, PICK.y]; const d = (i - CUK.indexOf(CU.cup) + 3) % 3; return [PICK.x + [0, 43, -43][d], PICK.y + [24, -84, -84][d]]; };
function cuFrame() {
  const u = cuUpr(), K = cuKind(), e = document.querySelector('.scr:not(.hidden) .bar'), bot = (e ? e.offsetHeight : 58) + 8, { x, y } = PICK;
  if (CU.part === 'tactics') { const l = TB.x - TB.w / 2 - 6, r = TB.x + TB.w / 2 + 6, a = TB.y - TB.h / 2 - 10, z = TB.y + TB.h / 2 + 118, b = $('tacBox').getBoundingClientRect(), I = b.left + b.right < W * 1.2 ? [12, 10, H - b.top + 26, 10] : [12, W - b.left + 14, bot + 14, 14]; return cuFit([[l, a], [r, a], [l + 16, z - 112], [r - 16, z - 112], [l + 46, z], [r - 46, z], [TB.x, a, 44]], Math.asin(clamp((H - I[0] - I[2]) / (W - I[1] - I[3]) * .93, .7, .92)), 0, 25, I); }     // (over the settings or to the left of them, seen from as high up as it takes to fill the room there is)
  if (CU.part === 'bracket') {
    if (K === 2) { const A = cuCloth(0, 0), Q = cuCloth(2, 0), l = A.x - A.w / 2 - 8, r = 2 * CX - l, z = A.z - A.h - 12; return cuFit([[l, -100, z], [r, -100, z], [CX, 90, 0], [CX, Q.y - 16, Q.z + (u ? 130 : 84)]], .07, 0, 32, [10, 8, bot, 8], true); }
    if (K === 1) return u ? cuFit([[-110, 30], [-110, PH - 30], [PW + 60, CY]], 1.12, -Math.PI / 2, 34, [16, 6, bot + 6, 6]) : cuFit([[-372, 0], [PW + 120, CY, 330], [-372, PH]], 1.1, 0, 34, [22, 10, bot + 6, 10]);
    return u ? cuFit([[-140, 30], [-140, PH - 30], [PW + 140, 30], [PW + 140, PH - 30]], 1.12, -Math.PI / 2, 34, [16, 6, bot + 6, 6]) : cuFit([[-440, 16], [PW + 440, 16], [-440, PH], [PW + 440, PH]], 1.1, 0, 34, [22, 10, bot + 6, 10]);
  }
  return u ? cuFit([[x - 27, y + 41, 0], [x + 27, y + 41, 0], [x - 71, y - 67, 0], [x + 71, y - 67, 0], [x - 71, y - 84, 66], [x + 71, y - 84, 66]], .4, 0, 34, [H * .08, 10, bot + H * .05, 10], true) : cuFit([[x - PICK.g - 27, y + 17, 0], [x + PICK.g + 27, y + 17, 0], [x, y, 80]], .1, .1, 30, [18, 14, bot + 12, 14], true);
}
function cuWant() {
  if (CU.part === 'match' || CU.part === 'team') return null; const E = CU.E; if (E) return E.D.cam(E, E.t);
  const k = [CU.part, CU.cup, W, H].join(); if (CU.vk !== k || CU.vn-- > 0) { CU.vk = k; CU.vw = cuFrame(); } return CU.vw;
}
// (a wider view on a narrow screen, as for the ends of a shoot-out, unless v[7] says that's been done)
function cuCam() {
  const T = cuWant(), c = GL.cam; if (!T) { CU.v = null; cuFar(7000); return false; } const v = CU.v = CU.from && CU.bk < 1 ? eMix(CU.from, T, ease(CU.bk)) : T, sc = !!CU.E;
  c.layers.mask = CU.part === 'pick' || cuKind() === 2 && (CU.part === 'bracket' || CU.part === 'tactics' || CU.part === 'open' && cuUpr()) ? 1 : 3;     // (without the stand on the camera's side where it would be in the way)
  c.fov = sc && !v[7] ? clamp(2 * Math.atan(Math.tan(v[6] * Math.PI / 360) * Math.max(1, 1.2 / (W / H))) * 180 / Math.PI, 20, 64) : v[6]; c.near = sc ? 6 : Math.max(6, hyp(v[0] - v[3], v[1] - v[4], v[2] - v[5]) * .16); c.far = 14000; c.updateProjectionMatrix();
  c.position.set(v[0], v[2], v[1]); c.lookAt(v[3], v[5], v[4]); c.updateMatrixWorld(); _a.set(clamp(v[3], 0, PW), 0, v[4]); placeSun(); return true;
}
const cuFar = f => { if (GL.cam && GL.cam.far !== f) { GL.cam.far = f; GL.cam.updateProjectionMatrix(); } };     // (a whole bracket's further off than the game ever looks)

// ----- from one part to the next: the cup's own shape closes over the picture and opens on the next one -----
const CUW = { t: -1, f: null, kind: 0 };
function cuWipe(f, kind = cuKind()) { CUW.t = 0; CUW.f = f; CUW.kind = kind; const c = $('cuWipe'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); c.classList.remove('hidden'); }
function cuWipeTick(dt) {
  if (CUW.t < 0) return; const c = $('cuWipe'), g = c.getContext('2d'), K = CUW.kind, T = K === 1 ? .55 : .45; CUW.t += Math.min(dt, .05); let q = CUW.t / T; if (q >= 1 && CUW.f) { const f = CUW.f; CUW.f = null; f(); CUW.t = T; q = 1; } if (q >= 2) { CUW.t = -1; c.classList.add('hidden'); return; }
  const u = sizeUp(), shape = (col, f) => { g.fillStyle = col; g.beginPath(); f(); g.fill('evenodd'); }; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  if (!K) {     // an eleven-sided ring
    const R = hyp(W, H) * .54 * ease(Math.abs(1 - q)), a = -Math.PI / 2 + q * .5, ring = r => { for (let i = 0; i <= 11; i++) { const b = a + i * TAU / 11; g[i ? 'lineTo' : 'moveTo'](W / 2 + Math.cos(b) * r, H / 2 + Math.sin(b) * r); } };
    shape(PAL.inkDark, () => { g.rect(0, 0, W, H); ring(R); }); if (R > 1) shape(PAL.ochreGold, () => { ring(R + 26 * u); ring(R); });
  } else if (K === 1) {     // squares, growing from left to right until they touch
    const s = Math.max(W, H) / 12, nx = Math.ceil(W / s), ny = Math.ceil(H / s), shut = q <= 1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k = ease(((shut ? q : q - 1) * 1.75 - i / nx * .6 - ((i + j) % 2) * .15) / .85), z = (shut ? k : 1 - k) * s + 1; if (z > 1.5) { g.fillStyle = z < s * .72 ? PAL.ochreGold : PAL.inkDark; g.fillRect((i + .5) * s - z / 2, (j + .5) * s - z / 2, z, z); } }
  } else {     // a zigzag edge, up over the picture and away
    const n = Math.max(5, Math.round(W / (120 * u))), w = W / n, h = w * .5, b = 24 * u, off = -h - b - 4, zig = (y, back) => { for (let i = 0; i <= n * 2; i++) { const k = back ? n * 2 - i : i; g.lineTo(k * w / 2, y + (k % 2 ? 0 : h)); } }, top = lerp(H + b, off, Math.min(1, q)), bot = q > 1 ? lerp(H + h, off, q - 1) : H + h, e = q > 1 ? bot : top;
    shape(PAL.inkDark, () => { zig(top); zig(bot, true); }); shape(PAL.ochreGold, () => { zig(e - b); zig(e, true); });
  }
}

// ----- the parts -----
const cuTock = () => { if (AC && !muted) { tone('sine', 300, 150, .06, .35); hiss(.03, .12, 1800, 1); } };
function cuFoot(h, p, btns, how) {
  $('cuH').textContent = h; $('cuP').textContent = p || ''; $('cuHow').classList.toggle('hidden', !how); $('sCup').classList.toggle('how', !!how); const box = $('cuB'); box.innerHTML = '';
  for (const [t, f, c, id] of btns) { const b = document.createElement('button'); b.className = c || 'do'; b.textContent = t; if (id) b.id = id; else b.onclick = f; box.appendChild(b); } show('sCup');
}
const cuFocus = () => { const g = $('cuB').querySelector('.go'); if (g && !TCH.on) g.focus({ preventScroll: true }); };
// everything a part might have left out on the pitch
function cuClear() {
  const U = CU.U; CU.E = CT = null; CU.look = null; CU.hold = false; CU.mowers = 0; CU.drop = false; CU.rev = null; if (S.pens && S.pens.end) S.pens = null; U.uGold.value = U.uCards.value = U.uRolls.value = -9; U.uCut.value = 1; U.uHop.value.set(0, 0, 0); CROWD.bpm = 112;
  PARTS.length = 0; if (S.phase === 'full') S.phase = 'menu'; $('banner').classList.remove('pop'); $('toast').classList.remove('on');
}
// two teams out for a scene, with none of what belongs to a match
function cuTeams(a, b) { startMatch(a, b, { mode: 'cup' }); $('toast').classList.remove('on'); S.phase = 'full'; if (S.ref) placeRef(-2600, -2600, 0); setHud(false); }
function cuScene(k) { const D = Array.isArray(CUS[k]) ? CUS[k][cuKind()] : CUS[k], E = CU.E = { id: k, D, dur: D.dur, t: 0, win: 0, won: true, at: [CX, CY], cup: null, over: false, fans: null, final: CU.B.r === cuLast() }; S.phase = 'full'; S.paused = false; S.pens = { end: E, kicks: [[], []], res: 'goal', stage: 'done', shooter: S.teams[0].players[10] }; D.init(E); for (let i = 0; i < 2; i++) step(DT); return E; }
const CUP = {
  pick() { if (!S.demo || S.phase !== 'play' && S.phase !== 'kickoff') startDemo(); else cuFans(); for (const k of CUK) CU.M.T[k].at = CU.M.T[k].up = null; cuPickUi(); cuFocus(); },
  team() { demoOn(); openPick('cup'); const i = cuIdx(CU.save.mine[CU.cup]); if (i >= 0) { pick.mine = i; renderPick(); $('pkGrid').querySelector('.on').scrollIntoView({ block: 'nearest' }); } },
  open() { cuTeams(CU.B.me, cuOpp()); cuFoot(cuK().n, cuSize(CU.cup), [['Skip', cuEnd]]); cuScene('open'); },
  // (behind it, another match from the same round)
  bracket(o) {
    const B = CU.B, l = B.rd[Math.min(B.r, B.rd.length - 1)].filter(p => !p.includes(B.me)), p = l[Math.floor(Math.random() * l.length)], over = B.champ >= 0; if (p) startMatch(p[0], p[1], { demo: true, mode: 'demo' }); else startDemo();
    CU.drop = !!o.drop; CU.rev = o.rev ?? null; if (!o.drop && o.rev == null) CU.pt = 60;
    if (over) cuFoot(B.champ === B.me ? 'Champions!' : 'Knocked out', `${TEAMS[B.champ].n} win ${cuK().the}`, [['Back to menu', quitToMenu], ['New cup', () => cuCutTo('pick'), 'go']]);
    else cuFoot(cuRound(B.r), `${TEAMS[B.me].n} v ${TEAMS[cuOpp()].n}`, [['Back to menu', quitToMenu], ...(!CU.pens && cuHas(B.me) ? [['Tactics', () => { if (!CUW.f) cuGo('tactics', { blend: 1.3 }); }]] : []), ['Play', () => cuCutTo('walk'), 'go']]); cuFocus();
  },
  walk() { const B = CU.B, o = cuOpp(); cuTeams(B.me, o); cuFoot(`${TEAMS[B.me].n} v ${TEAMS[o].n}`, cuRound(B.r), [['Skip', cuEnd]]); cuScene('walk'); },
  match() { const B = CU.B, o = cuOpp(); $('cuRd').textContent = cuRound(B.r); if (CU.pens) beginPens(B.me, o); else beginMatch(B.me, o, 'cup'); },
  lift() { const B = CU.B; cuTeams(B.me, B.rd[cuLast()][0].find(t => t !== B.me)); const E = cuScene('lift'); cuFoot(`${TEAMS[B.me].n} win ${cuK().the}`, '', [[E.D.act, null, 'go', 'cuAct']]); cuFocus(); },
  lost() { const B = CU.B; cuTeams(B.me, B.champ); cuScene('lost'); cuFoot(`${TEAMS[B.champ].n} win ${cuK().the}`, '', [['Continue', cuEnd, 'go']]); cuFocus(); }
};
function cuGo(part, o = {}) {
  const v = CU.v, K = cuKind(); cuBuild(!CU.fr); const M = CU.M; if (!M) return; if (part !== 'pick' && part !== 'team' && !CU.fr && !M.own[K]) { M.own[K] = true; cuOwn[K](M); }
  cuClear(); CU.on = true; CU.part = part; CU.pt = 0; CU.vk = ''; CU.vn = 3; CU.from = o.blend && v ? v : null; CU.bk = 0; CU.bd = o.blend || 1; setHud(false); ambLevel(0); CUP[part](o);
}
function cuCutTo(part, o = {}) { if (CUW.f) return; audioOn(); cuWipe(() => cuGo(part, o)); }
// a scene's over, or skipped
function cuEnd() { const p = CU.part; if (CUW.f) return; if (p === 'open') cuGo('bracket', { drop: true, blend: 1.3 }); else if (p === 'walk') cuCutTo('match'); else if (p === 'lift' || p === 'lost') cuCutTo('bracket'); }
// on from the full-time screen: the celebration if that was the final, or else back to the bracket to see who's gone through
function cuOnward() { const B = CU.B; if (B.at === cuLast()) cuCutTo(B.out ? 'lost' : 'lift'); else cuCutTo('bracket', { rev: B.at }); }
function cuNew(ti) { if (CUW.f) return; CU.save.mine[CU.cup] = TEAMS[ti].c; CU.save.on[cuKey()] = cuPack(cuDrawUp(ti)); cuStore(); cuFlags(); cuCutTo('open'); }
function cuCarryOn() { const B = cuUnpack(CU.save.on[cuKey()]); if (!B || CUW.f) return; CU.B = B; cuFlags(); cuCutTo('bracket'); }
// ----- picking a cup -----
function cuPick(k) { if (!CUPS[k] || k === CU.cup || CU.part !== 'pick' || CUW.t >= 0) return; CU.cup = k; CU.U.uCut.value = 0; cuStore(); cuTock(); cuPickUi(); }     // (and its pattern sweeps over the pitch)
function cuPickUi() {
  const o = CU.save.on[cuKey()], back = ['Back', quitToMenu], fresh = () => cuCutTo('team'), kept = $('cuB').contains(document.activeElement);
  cuFoot('Pick a cup', '', o ? [back, ['Start again', fresh], ['Carry on', cuCarryOn, 'go']] : [back, ['Pick your team', fresh, 'go']], true); if (kept) cuFocus();
  $('cuHow').querySelectorAll('button').forEach(b => { const on = !!b.dataset.v === CU.pens; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); cuStands();
}
// what's on the three stands: how big it is and if you've ever won it, or who you are and how far you've got. (Only one line, in bigger letters, on a small screen)
function cuStands() {
  const v = cuFrame(), small = 54 * H / 2 / Math.tan(v[6] * Math.PI / 360) / hyp(v[0] - v[3], v[1] - v[4], v[2] - v[5]) < 205;
  for (const b of $('cuSpots').children) {
    const k = b.dataset.v, K = CUPS[k], on = k === CU.cup, o = CU.save.on[cuKeyOf(k)], n = CU.save.won[cuKeyOf(k)] || 0, won = n > 2 ? `Won ${n} times` : ['Not won yet', 'Won once', 'Won twice'][n], me = o ? cuIdx(o.me) : -1, r = o && ROUND[K.size >> o.res.length], N = K.n.toUpperCase();
    CU.M.P[k].draw(small ? [N, r || (n ? won : `${K.size} teams`)] : o ? [N, TEAMS[me].n, r] : [N, cuSize(k), won], me, on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `${K.n}. ${o ? `${TEAMS[me].n}, ${r.toLowerCase()}` : `${cuSize(k)}. ${won}`}`);
  }
}
// the trophies: the one you've picked is a bit bigger and higher up, and turns round. (put: see cuTick)
function cuPicks(dt, put) {
  const M = CU.M, q = Math.min(1, dt * 7); CUK.forEach((k, i) => {
    const T = M.T[k], to = cuPickAt(i), on = k === CU.cup ? 1 : 0, g = M.P[k].g; T.at = T.at ? eMix(T.at, to, q) : to; T.up = T.up == null ? on : lerp(T.up, on, q); T.tn = on ? (T.tn || 0) + dt * .9 : lerp(angDiff(0, T.tn || 0), 0, q);
    g.visible = true; g.position.set(T.at[0], 0, T.at[1]); put(k, { x: T.at[0], y: T.at[1], z: 30 + 3 * T.up, s: 1.35 + .3 * T.up, a: T.tn + (i ? 0 : .14) }, 9);
  });
}
// (each of them is a button: it lies over the trophy, wherever that is in the picture)
function cuSpots() {
  for (const b of $('cuSpots').children) { const [x, y] = CU.M.T[b.dataset.v].at || [0, 0], a = scr(x - 27, y + 17, 0), c = scr(x + 27, y + 17, 72), s = `left:${a[0].toFixed(1)}px;top:${c[1].toFixed(1)}px;width:${(c[0] - a[0]).toFixed(1)}px;height:${(a[1] - c[1]).toFixed(1)}px;z-index:${y > PICK.y ? 1 : 0}`; if (b.at !== s) b.style.cssText = b.at = s; }
}
// on the flags: a new cup takes the place of the one you've got going
const cuNote = () => CU.save.on[cuKey()] ? `This ends your saved ${cuK().n}` : '';
function cuOff() { if (!CU.on) return; cuClear(); CU.on = CU.fr = false; CU.part = ''; CU.v = CU.from = null; cuFar(7000); }
// every picture
function cuTick(dt) {
  cuWipeTick(dt); cuTacTick(dt); const M = CU.M, on = CU.on; if (!M || !on && !M.on) return; M.on = on; const E = CU.E, p = CU.part, K = cuKind(), U = CU.U, vis = (o, v) => { if (o.visible !== v) o.visible = v; }, br = on && p === 'bracket', tac = on && !!CT;
  if (!S.paused) { CU.t += dt; CU.pt += dt; if (U.uRolls.value >= 0) U.uRolls.value += dt; } U.uT.value = CU.t; U.uKind.value = CU.fr ? 3 : K; CU.bk = Math.min(1, CU.bk + dt / CU.bd); if (p === 'pick') U.uCut.value = Math.min(1, U.uCut.value + dt / .9);
  vis(M.mown, on); M.mown.position.y = p === 'open' || br || tac ? .42 : .14;    // (seen from as high up as that, it has to lie well clear of the stripes under it)
  if (M.mow) {
    if (!on) M.mow.visible = false; else cuMow(E && E.id === 'open' ? E.k : 1, E && E.id === 'open' ? dt : 0);
    // the trophy: on its stand, in someone's hands, or in the bracket. Every round you win polishes one more of its bands
    const won = CU.B ? CU.B.won : 0, put = (k, C, n) => { const T = M.T[k], g = T.g; g.visible = true; g.position.set(C.x, C.z, C.y); g.rotation.order = C.tz ? 'ZYX' : 'XYZ'; g.rotation.set(-(C.tx || 0), -(C.a || 0), -(C.tz || 0)); g.scale.setScalar(C.s); if (T.n !== n) { T.n = n; T.bands.forEach((b, i) => { for (const o of b) o.material = i < n ? T.hot : M.navy; }); } };
    for (const k of CUK) { vis(M.T[k].g, false); vis(M.P[k].g, false); } if (on && p === 'pick') cuPicks(dt, put);
    if (on && CU.look) { const F = CU.look, g = M.P[CU.cup].g; g.visible = true; g.position.set(F.x, 0, F.y); put(CU.cup, F, won); }
    if (E && E.cup) { const low = E.id === 'lift' && !K && E.up == null; if (low) for (const q of S.teams[0].players) cuFlat(q, 9.6); put(CU.cup, low ? Object.assign({}, E.cup, { z: E.cup.z - (E.H.dz || 0) }) : E.cup, 9); }
    if (br) {
      const u = cuUpr(), a = CU.pt * .5 % TAU, n = CU.rev == null || CU.pt > 3.2 ? won : Math.min(won, CU.rev), Q = K === 2 && cuCloth(2, 0);
      put(CU.cup, Q ? { x: CX, y: Q.y, z: Q.z + 2, s: u ? 4.4 : 2.7, a } : Object.assign(K ? { x: PW - (u ? 330 : 30), y: CY + (u ? 0 : 130), s: 14 } : { x: CX - (u ? 185 : 0), y: CY + (u ? 0 : 120), s: u ? 11.5 : 13 }, { z: 90, a }, u ? { tz: .85 } : { tx: .85 }), n);
      cuRoads();
    }
  }
  if (tac) { cuBoardTick(dt); cuBoardLines(); }
  if (br || tac) { M.lines.count = cuN; M.lines.instanceMatrix.needsUpdate = true; M.lines.instanceColor.needsUpdate = true; }
  vis(M.lines, br || tac); GL.ball.visible = !E && !tac;
  // what belongs to one cup. (The paper cannons are there from the start of the scene, so nothing has to be got ready at the moment the cup goes up)
  if (M.huge) { const w = on && !K; for (const m of M.huge) vis(m, w && p === 'walk'); vis(M.stage, w && p === 'lift'); vis(M.gun, w && p === 'lift'); }
  if (M.cards) { const c = U.uCards.value, w = on && K === 1 && c > -5; vis(M.cards, w); FANU.uWall.value.set(w ? c + 1.1 : 0, M.cards.half, CX, 0); }
  if (M.ban) {
    // (it's still coming down at the kick-off, and gone soon after: the ball has to be easy to see)
    const w = on && K === 2, v = CU.v || [0, 0, 0, cam.x, cam.y], r = !w ? 0 : p === 'walk' || p === 'lift' ? 1 : p === 'lost' ? .35 : br ? .16 : p === 'match' ? .3 * clamp(1 - CU.pt / (CU.pens ? 5 : 9), 0, 1) : 0;
    U.uRain.value = r; U.uC.value.set(v[3], 0, br ? 60 : v[4]); U.uB.value.set(br ? 900 : 1500, 420, br ? 520 : 1100); vis(M.rain, r > 0); vis(M.rolls, w && U.uRolls.value >= 0); vis(M.litter, w && ['walk', 'match', 'lift', 'lost'].includes(p)); M.litter.count = p === 'match' ? M.litter.off : M.litter.instanceMatrix.count; cuCloths(w && br);
  }
  // when a scene's over, the next part comes by itself. Once the cup's been lifted (or passed on, or drummed for) there's a new button. It waits a moment, so a press that was meant for the old one doesn't skip the party
  if (E && !S.paused) {
    if ((p === 'open' || p === 'walk') && E.t > E.dur) { E.t = E.dur; if (!E.over) { E.over = true; cuEnd(); } }
    const a = $('cuAct'); if (a && E.D.done(E)) { const b = document.createElement('button'), t = CU.pt + .8, f = document.activeElement === a; b.className = 'go'; b.textContent = 'Continue'; b.onclick = () => { if (CU.pt > t) cuEnd(); }; a.replaceWith(b); CU.hold = false; if (f) cuFocus(); }
  }
  $('cuRd').classList.toggle('hidden', !(p === 'match' && S.phase !== 'pens' && S.phase !== 'full' && !fsOn())); $('cuSpots').classList.toggle('hidden', p !== 'pick');
}
// what's drawn over the picture. True: this part has none of the match's own drawings (the map, the names)
function cuDraw() { if (!CU.on || CU.part === 'match') return false; if (CU.part === 'bracket') cuCards(); else if (CU.part === 'pick') cuSpots(); else if (CT) cuNames(); return true; }
// while the picture's being wiped the menus' buttons do nothing: you can't see yet what you'd be pressing (a second press used to land on the next screen's button and start the cup)
addEventListener('click', e => { if (CUW.t >= 0 && e.target.closest && e.target.closest('.scr')) { e.stopPropagation(); e.preventDefault(); } }, true);
// a click, a tap, Space or Enter: on to the next part, or lift the cup (or pass it on, or bang the drum)
function cuPress() { const E = CU.E; if (!E || CUW.f) return; audioOn(); if (E.id === 'open' || E.id === 'walk') { if (E.t > .5) cuEnd(); } else if (E.id === 'lift') { if (E.D.tap) E.D.tap(E); else if (E.up == null) E.mine = CU.hold = true; } }
$('sCup').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || b.id === 'cuAct') { if (!b || !TCH.on) e.preventDefault(); cuPress(); } });
for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { CU.hold = false; });
addEventListener('keydown', e => {
  if (!CU.on || $('sCup').classList.contains('hidden')) return; const d = { ArrowLeft: 2, ArrowRight: 1 }[e.code]; if (d && CU.part === 'pick') { e.preventDefault(); cuPick(CUK[(CUK.indexOf(CU.cup) + d) % 3]); return; }
  if (!SKIP_KEYS.includes(e.code)) return; if (e.repeat) { e.preventDefault(); return; }     // (a key that's held down only counts once)
  const b = e.target.closest && e.target.closest('button'); if (b && b.id !== 'cuAct') return; e.preventDefault(); cuPress();
});
addEventListener('keyup', e => { if (SKIP_KEYS.includes(e.code)) CU.hold = false; });
$('cuHow').onclick = e => { const b = e.target.closest('button'); if (!b) return; CU.pens = !!b.dataset.v; cuStore(); cuPickUi(); };
$('cuSpots').innerHTML = CUK.map(k => `<button class="cuSp" data-v="${k}"></button>`).join('');
$('cuSpots').onclick = e => { const b = e.target.closest('button'); if (!b) return; audioOn(); if (b.dataset.v !== CU.cup) cuPick(b.dataset.v); else $('cuB').querySelector('.go').click(); };     // (press the one you've picked again: on you go)
addEventListener('resize', () => { CU.vk = ''; CU.vn = 3; if (CU.on && CU.part === 'pick') cuStands(); });

// ---------- tactics ----------
// Your team's shape, who plays where, and how they go about it, in any full match: the button at the top, its key or the pause menu (and in a cup from the bracket as well).
// In a cup they last as long as it does, and they're saved with it (CU.B.tac). In a friendly they last as long as the game's open (FRT, one for each team)
// f: the shape   l: how high the back line stands   p: what they do without the ball   a: and with it (0 1 2, and 1 is how they play anyway)
// on: the numbers of the eleven, in the order of the shape's places, the keeper first. null: nothing's been changed, and your team's just as it is in any other match
const cuShape = (...L) => [['GK', 'GK', .02, .5], ...L].map(([r, p, x, y]) => ({ r, p, x, y }));     // (from the back to the front: the line he's in and what he is, as in FORMS, how far up the pitch and how far across)
const SHAPES = {
  '4-4-2': cuShape(['D', 'FB', .2, .12], ['D', 'CB', .17, .37], ['D', 'CB', .17, .63], ['D', 'FB', .2, .88], ['M', 'WM', .43, .12], ['M', 'CM', .38, .38], ['M', 'CM', .38, .62], ['M', 'WM', .43, .88], ['F', 'ST', .61, .39], ['F', 'ST', .61, .61]),
  '4-3-3': cuShape(['D', 'FB', .2, .12], ['D', 'CB', .17, .37], ['D', 'CB', .17, .63], ['D', 'FB', .2, .88], ['M', 'CM', .41, .27], ['M', 'CM', .33, .5], ['M', 'CM', .41, .73], ['F', 'WM', .57, .14], ['F', 'ST', .62, .5], ['F', 'WM', .57, .86]),
  '4-2-3-1': cuShape(['D', 'FB', .2, .12], ['D', 'CB', .17, .37], ['D', 'CB', .17, .63], ['D', 'FB', .2, .88], ['M', 'CM', .34, .37], ['M', 'CM', .34, .63], ['M', 'WM', .5, .13], ['M', 'CM', .49, .5], ['M', 'WM', .5, .87], ['F', 'ST', .64, .5]),
  '3-5-2': cuShape(['D', 'CB', .18, .24], ['D', 'CB', .16, .5], ['D', 'CB', .18, .76], ['D', 'FB', .37, .08], ['D', 'FB', .37, .92], ['M', 'CM', .4, .29], ['M', 'CM', .33, .5], ['M', 'CM', .4, .71], ['F', 'ST', .6, .39], ['F', 'ST', .6, .61]),
  '5-3-2': cuShape(['D', 'FB', .23, .08], ['D', 'CB', .17, .28], ['D', 'CB', .15, .5], ['D', 'CB', .17, .72], ['D', 'FB', .23, .92], ['M', 'CM', .4, .25], ['M', 'CM', .36, .5], ['M', 'CM', .4, .75], ['F', 'ST', .59, .39], ['F', 'ST', .59, .61])
};
const TACS = {     // [what it's called, then its three choices and what each of them does]
  l: ['Back line', ['Deep', 'Your defenders stay close to your goal. Hard to get behind, but the other team has more of the ball.'], ['Normal', ''], ['High', 'Your defenders push up. It squeezes the pitch, but leaves room behind them for a long ball.']],
  p: ['Without the ball', ['Hold shape', 'Without the ball your team drops back and keeps its shape.'], ['Normal', ''], ['Press', 'Without the ball everyone closes in at once. It wins the ball back sooner and tires them quicker.']],
  a: ['With the ball', ['Stay back', 'With the ball your full backs stay at home, so you\'re safer if you lose it.'], ['Normal', ''], ['Get forward', 'With the ball your full backs and midfielders join in. More to pass to, fewer at the back.']]
};
const CU_POS = { GK: 'goalkeeper', RB: 'right back', LB: 'left back', RWB: 'right wing back', LWB: 'left wing back', CB: 'centre back', DM: 'defensive midfielder', CM: 'central midfielder', AM: 'attacking midfielder', RM: 'right midfielder', LM: 'left midfielder', RW: 'right winger', LW: 'left winger', SS: 'second striker', ST: 'striker' };
const CU_AT = { CB: 'at centre back', FB: 'at full back', CM: 'in midfield', WM: 'out wide', ST: 'up front' };
// everyone in a squad (the eleven who start, then the substitutes), and how the team lines up by itself: its own shape, which is on the board as well if it isn't one of the five
const cuMen = ti => squadOf(TEAMS[ti]) ? TURF_SQUADS.T[TEAMS[ti].c].p : [], cuManOf = (ti, n) => cuMen(ti).find(e => e.num === n);
function cuUsual(ti) { const F = formOf(squadOf(TEAMS[ti])); return { f: TURF_SQUADS.T[TEAMS[ti].c].shape || 'Own shape', l: 1, p: 1, a: 1, on: F.map(f => f.n), F }; }
const cuPlaces = (ti, f) => { const O = cuUsual(ti); return f === O.f ? O.F : Object.hasOwn(SHAPES, f) ? SHAPES[f] : null; };
// what your team has in this match (null: nothing's been changed), and if this is a match you can change it in (S.pens.match: a penalty in it, not a shoot-out)
const FRT = new Map(), cuHas = ti => cuMen(ti).length > 10, cuTacKey = t => [t.f, t.l, t.p, t.a, t.on].join();
const cuTacOf = ti => (S.mode === 'friendly' ? FRT.get(ti) : S.mode === 'cup' && CU.on && !CU.pens && CU.B && CU.B.me === ti ? CU.B.tac : null) || null;
const cuTacs = () => !S.demo && S.human === 0 && !!GL.r && (S.mode === 'friendly' || S.mode === 'cup' && cuPlaying()) && (['kickoff', 'play', 'restart', 'goal', 'half'].includes(S.phase) || !!(S.pens && S.pens.match)) && cuHas(S.teams[0].ti);
// one that's been saved, if it adds up: a shape there is, and eleven different men from the squad with a keeper in goal. (Or else null, and they play as they always do)
function cuTacFrom(ti, o) {
  if (!o || typeof o !== 'object' || CU.pens || !cuMen(ti).length || !cuPlaces(ti, o.f) || ![o.l, o.p, o.a].every(v => [0, 1, 2].includes(v)) || !Array.isArray(o.on) || o.on.length !== 11 || new Set(o.on).size !== 11) return null;
  return o.on.every((n, i) => { const e = cuManOf(ti, n); return e && (e.pos === 'GK') === !i; }) ? { f: o.f, l: o.l, p: o.p, a: o.a, on: o.on.slice() } : null;
}

// ----- into the team (makeTeam asks for these) -----
const cuEleven = (ti, t) => cuPlaces(ti, t.f).map((f, i) => ({ r: f.r, p: f.p, n: t.on[i], x: f.x, y: f.y, e: cuManOf(ti, t.on[i]) }));
// how everyone looks, by number, for the ones whose looks aren't known: always the same, wherever he plays
function cuLooks(ti) {
  const L = {}; for (const e of cuMen(ti)) { const r = seeded(ti * 977 + e.num * 131 + 7); r(); L[e.num] = { skin: SKINS[Math.floor(r() * SKINS.length)], hair: HAIRS[Math.floor(r() * HAIRS.length)], hs: Math.floor(r() * 3) }; }
  for (const p of makeTeam(ti, 0, 1, false, 'team', false).players) L[p.num] = { skin: p.skin, hair: p.hair, hs: p.hs }; return L;
}
// all: the eleven, with anyone who's been sent off still in his place   was: everyone who's been on. Once he's gone off he can't come back
// inFor: whoever's come on, with the one he's in for and the place that one had
function cuPlan(T, t) { T.all = T.players.map(p => p.num); T.was = new Set(T.all); T.inFor = new Map(); if (!t) return; const L = cuLooks(T.ti); for (const p of T.players) Object.assign(p, L[p.num]); cuOrders(T, t); }
// the three settings. T.tac: -1, 0 or 1 for each. What they change is here (how they press and how many make runs), in cuBlock and cuForward (where they stand), and wherever the game looks at T.tac
function cuOrders(T, t) {
  const l = t.l - 1, p = t.p - 1, a = t.a - 1; T.tac = l || p || a ? { l, p, a } : null; if (!T.tac) { T.sk = SKILL.team; return; } const K = T.sk = Object.assign({}, SKILL.team);
  if (p > 0) Object.assign(K, { pressLine: 1, sprintFrom: 110, contain: 24, react: K.react * .6, stepIn: K.stepIn * 1.6, still: .8 }); else if (p < 0) Object.assign(K, { pressLine: .4, sprintFrom: 300, contain: 42, stepIn: K.stepIn * .7 });
  if (a > 0) Object.assign(K, { runs: 3, help: 3 }); else if (a < 0) K.runs = 1;
}
// pressing: whoever's near the ball goes to somebody it could be passed to, and stands in the way of that. (Never the centre backs, and not the ones who are after the ball already. T.mk: who each of them had a moment ago, so they don't keep changing)
// own: the man on the ball, or null while a pass is on its way to one of them, at: where it all happens
function cuMarks(T, own, at, ctl) {
  const b = S.ball, G = T.guards || (T.guards = []), was = T.mk, now = T.mk = new Map(), far = q => hyp(q.x - at.x, q.y - at.y);
  const free = T.players.filter(p => !p.gk && p.pos !== 'CB' && p !== ctl && p !== T.presser && p !== T.cover && p.state === 'run' && !G.some(g => g.p === p));
  for (const q of S.teams[1 - T.idx].players.filter(q => q !== own && !q.gk && far(q) < 620).sort((p, q) => far(p) - far(q))) {
    const dx = b.x - q.x, dy = b.y - q.y, d = hyp(dx, dy) || 1, k = q === at ? 26 : clamp(d * .28, 30, 85), x = q.x + q.vx * .3 + dx / d * k, y = q.y + q.vy * .3 + dy / d * k; let m = null, md = 380;
    for (const p of free) { const e = hyp(p.x - x, p.y - y) - (was && was.get(p) === q ? 120 : 0); if (e < md) { md = e; m = p; } }
    if (m) { free.splice(free.indexOf(m), 1); G.push({ p: m, x, y }); now.set(m, q); }
  }
}
// the back line, up or down by about five metres: never past the ball, and never right back onto the goal line. b: how far from their own goal it would be, ba: the ball
const cuLine = (T, b, ba) => { const v = PW * (.05 * T.tac.l + (T.hasBall || T.att ? 0 : T.tac.p > 0 ? .015 : T.tac.p * .04)); return v > 0 ? Math.max(b, Math.min(b + v, ba - 150)) : b + v * clamp((b - PW * .055) / (PW * .1), 0, 1); };
// the block they stand in: [the back line, how long, how wide, how far over to the ball's side]. Pressing, it's smaller and closer to the ball; holding their shape, it's smaller and further back
function cuBlock(T, def, ba, [b, len, w, over]) {
  const { l, p } = T.tac, q = def ? Math.abs(p) : 0; return [cuLine(T, b, ba), len - PW * (.03 * l + .025 * q), w - PH * .04 * q, over + (def && p > 0 ? .06 : 0)];
}
// with the ball: how much further forward someone goes than his place in the block. side: it's on his side
const cuForward = (a, p, side, ba) => PW * (p.pos === 'FB' ? a < 0 ? -.03 : ba < PW * .35 ? 0 : side ? .15 : .08 : p.pos === 'CM' || p.pos === 'WM' ? a < 0 ? -.03 : .04 : 0);

// ----- the board -----
// It's a pitch marked out on the grass in the middle, with your players standing on it where they'll play, and the substitutes below. CT is what's on it (null: it isn't there):
// keep: the match that's waiting (null from the bracket), team: your team in it, menu: you came from the pause menu, early: the match hasn't begun, so it's still the line-up you're changing   F: the shape's places, on: who's in them, sub: who isn't on   all: the eleven as it's saved (with somebody sent off there are fewer than that on the pitch)
// by: the last line-up you made yourself, which the other shapes are worked out from   sel: the one you've picked to swap
let CT = null;
const TB = { x: CX, y: CY - 30, w: 640, h: 560 }, tbAt = (x, y) => ({ x: TB.x + (y - .5) * TB.w * .94, y: TB.y + TB.h / 2 - x / .7 * TB.h });
// where a man stands on it: his place in the shape, moved by the settings
function cuStandAt(f) {
  const l = CT.l - 1, p = CT.p - 1, a = CT.a - 1; let x = f.x; if (f.r !== 'GK') x += (f.r === 'D' ? l * .06 + p * .02 : f.r === 'M' ? l * .025 + p * .045 : p * .05) + (f.p === 'FB' ? a * .1 : f.r === 'M' ? a * (f.p === 'WM' ? .06 : .035) : a * .02);
  return tbAt(clamp(x, .02, .69), .5 + (f.y - .5) * (1 - Math.max(0, p) * .13));
}
// how hard it is to play somewhere else (his own position, then the place): a full back can fill in at centre back, a winger can't
const CU_ALT = { CB: { CB: 0, FB: .5, CM: .7, WM: 1.6, ST: 1.9 }, FB: { CB: .5, FB: 0, CM: .8, WM: .5, ST: 1.5 }, CM: { CB: .8, FB: .8, CM: 0, WM: .5, ST: .8 }, WM: { CB: 1.9, FB: .7, CM: .6, WM: 0, ST: .5 }, ST: { CB: 2, FB: 1.8, CM: .9, WM: .5, ST: 0 } };
const cuPosOf = (n, ti = CT.ti) => (PLACE[cuManOf(ti, n).pos] || PLACE.CM)[1];
// who goes where in another shape: of all the ways there are, the one that asks the least of them. L: [his number, the place he's had], the keeper first
function cuFitIn(L, F, ti = CT.ti) {
  const n = L.length - 1, cost = L.slice(1).map(([m, b]) => { const own = CU_ALT[cuPosOf(m, ti)]; return F.slice(1).map(f => CU_ALT[b.p][f.p] + own[f.p] * .3 + Math.abs(b.x - f.x) * .5 + Math.abs(b.y - f.y)); });
  const best = new Float64Array(1 << n).fill(Infinity), by = new Int8Array(1 << n), on = [L[0][0]]; best[0] = 0;     // (k: the places that are taken, one bit each. The first of them are filled by the first men in the list)
  for (let k = 0; k < 1 << n; k++) { let i = 0; for (let q = k; q; q &= q - 1) i++; if (i < n) for (let j = 0; j < n; j++) if (!(k >> j & 1)) { const c = best[k] + cost[i][j], m = k | 1 << j; if (c < best[m]) { best[m] = c; by[m] = j; } } }
  for (let k = (1 << n) - 1, i = n; i > 0; i--) { on[by[k] + 1] = L[i][0]; k &= ~(1 << by[k]); }
  // three in the middle: behind the other two goes the one who tackles best, or in front of them the one who does least
  const mid = F.map((f, i) => i).filter(i => F[i].p === 'CM').sort((a, b) => F[a].y - F[b].y); if (mid.length === 3) {
    const tac = m => { const e = cuManOf(ti, m); return (e.pos === 'DM' ? 100 : e.pos === 'AM' ? -100 : 0) + (+e.st[12] || 0); }, was = m => L.find(o => o[0] === m)[1].y, [a, c, b] = mid, M = mid.map(i => on[i]).sort((p, q) => tac(q) - tac(p)), it = F[c].x < F[a].x ? M[0] : M[2], [l, r] = M.filter(m => m !== it).sort((p, q) => was(p) - was(q)); on[a] = l; on[c] = it; on[b] = r;
  }
  return on;
}
// the match waits just as it is while the board's up, and all of it goes back afterwards
const cuAside = () => ({ S: Object.assign({}, S), cam: Object.assign({}, cam), parts: PARTS.slice(), pt: CU.pt });
function cuBackTo(o) { for (const [a, b] of [[S, o.S], [cam, o.cam]]) { for (const k in a) if (!(k in b)) delete a[k]; Object.assign(a, b); } PARTS.length = 0; PARTS.push(...o.parts); CU.pt = o.pt; }
function cuBoard(keep, menu) {
  const R = keep ? keep.S.teams[0] : null, ti = R ? R.ti : CU.B.me, t = (R ? cuTacOf(ti) : CU.B.tac) || cuUsual(ti), all = (R ? R.all : t.on).slice(), T = makeTeam(ti, 0, 1, false, 'team', false), L = cuLooks(ti), rng = seeded(ti * 977 + 97);
  const subs = cuMen(ti).filter(e => !T.players.some(p => p.num === e.num)).map((e, i) => { const q = PLACE[e.pos] || PLACE.CM, p = makePlayer(T, 11 + i, { r: q[0], p: q[1], n: e.num, x: q[2], y: q[3] ?? .5, e }, rng, 1); p.gk = e.pos === 'GK'; p.st = statsFor(T.d, p); return Object.assign(p, L[e.num]); }); nameTeam({ players: subs });
  const on = R ? R.players.map(p => p.num) : t.on.slice(), F = R ? R.players.map(p => ({ r: p.role, p: p.pos, x: p.base.x, y: p.base.y })) : cuPlaces(ti, t.f), sub = cuMen(ti).map(e => e.num).filter(n => !on.includes(n) && !(R && R.was.has(n)));
  CT = { keep, menu, early: !!R && keep.S.clock === 0, team: R, ti, f: t.f, l: t.l, p: t.p, a: t.a, F, on, sub, all, few: on.length < 11, by: { f: t.f, F, on: on.slice() }, sel: 0, say: '', ln: null, t: 0, acc: 0 }; CT.at = { on: on.slice(), sub: sub.slice(), all: all.slice(), key: cuTacKey(cuNow()) };
  T.players = T.players.concat(subs).filter(p => on.includes(p.num) || sub.includes(p.num)); if (R) { T.kit = R.kit; for (const p of T.players) { const q = R.players.find(q => q.num === p.num); p.yel = q ? q.yel : 0; } }
  Object.assign(S, { teams: [T, S.teams[1]], players: T.players, ball: newBall(), phase: 'board', demo: true, human: -1, paused: true, ref: null, gone: [], restart: null, celebrate: null, pens: null, pk: null, rp: null, fs: null, ko: null, rise: null });
  cuTargets(); for (const p of S.players) ePut(p, p.to[0], p.to[1], p.to[2]);
  const O = cuUsual(ti).f, six = !Object.hasOwn(SHAPES, O); $('sTac').classList.toggle('six', six); $('tacForm').innerHTML = [...(six ? [O] : []), ...Object.keys(SHAPES)].map(f => `<button data-v="${esc(f)}">${esc(f.replace(/^\S+ (.)/, (_, c) => c.toUpperCase()))}</button>`).join('');
  $('tacMen').innerHTML = cuMen(ti).filter(e => on.includes(e.num) || sub.includes(e.num)).map(e => `<button data-n="${e.num}"></button>`).join(''); cuTacUi();
}
const cuPlayer = n => S.players.find(p => p.num === n);
// where everyone's going to stand
function cuTargets() {
  // (two who'd stand one behind the other are moved apart a bit, so the name of the first isn't over the head of the second)
  const Q = CT.F.map(cuStandAt), top = tbAt(.69, 0).y, end = tbAt(-.012, 0).y; for (let k = 0; k < 12; k++) for (const a of Q) for (const b of Q) { const d = b.y - a.y; if (a !== b && Math.abs(a.x - b.x) < 75 && d >= 0 && d < 114) { a.y = Math.max(top, a.y - (114 - d) / 2); b.y = Math.min(end, b.y + (114 - d) / 2); } }
  CT.on.forEach((n, i) => { cuPlayer(n).to = [Q[i].x, Q[i].y, -Math.PI / 2]; }); CT.sub.forEach((n, j) => { cuPlayer(n).to = [TB.x + (j - (CT.sub.length - 1) / 2) * 104, TB.y + TB.h / 2 + 92, Math.PI / 2]; });
  for (const p of S.players) p.run = clamp(hyp(p.to[0] - p.x, p.to[1] - p.y) / 1.4, 190, 440);     // (however far it is, it doesn't take long)
  const B = CT.F.filter(f => f.p === 'CB').map(f => cuStandAt(f).y); CT.lnTo = B.length ? B.reduce((s, y) => s + y, 0) / B.length + 11 : null;
}
function cuBoardTick(dt) {
  CT.acc = Math.min(.1, CT.acc + dt); for (; CT.acc >= DT; CT.acc -= DT) {
    S.now += DT; CT.t += DT; if (CT.lnTo != null) CT.ln = CT.ln == null ? CT.lnTo : lerp(CT.ln, CT.lnTo, Math.min(1, 6 * DT));
    for (const p of S.players) { timers(p, DT); p.sprinting = false; if (p.fin) p.fin.t += DT; const dx = p.to[0] - p.x, dy = p.to[1] - p.y, d = eGo(p, p.to[0], p.to[1], Math.min(p.run, Math.sqrt(1200 * hyp(dx, dy))), 3), me = p.num === CT.sel; if (d < 5) p.faceTo = p.to[2]; if (d < 3) { p.x += dx * 6 * DT; p.y += dy * 6 * DT; } finSet(p, me && d < 5 ? 'hips' : null, true); if (me) p.eye = { x: p.x, y: p.y + 200 }; else eEye(p); }
    eMove(DT); bodies(DT); visTick(DT); feetTick(DT);
  }
}
// its lines, and the yellow one that shows how high the back line stands
function cuBoardLines() {
  const Z = .7, L = (a, b, c = PAL.paperCream, w = 4.5) => cuBar([a.x, a.y, Z], [b.x, b.y, Z], w, .5, c), box = (x0, y0, x1, y1) => { const P = [tbAt(x0, y0), tbAt(x0, y1), tbAt(x1, y1), tbAt(x1, y0)]; P.forEach((p, i) => L(p, P[(i + 1) % 4])); }, o = tbAt(.5, .5), rim = i => ({ x: o.x + Math.cos(i * TAU / 22) * 74, y: o.y + Math.sin(i * TAU / 22) * 74 });
  cuN = 0; box(0, 0, .7, 1); box(0, .2, .13, .8); box(0, .37, .045, .63); L(tbAt(.5, 0), tbAt(.5, 1)); for (let i = 0; i < 22; i++) L(rim(i), rim(i + 1)); if (CT.ln != null) L({ x: tbAt(0, .03).x, y: CT.ln }, { x: tbAt(0, .97).x, y: CT.ln }, PAL.ochreGold, 7);
}
// everyone's name under him (smaller if the man next to him is close), where a substitute plays, and a yellow card if he's got one. And a button over him, for the keyboard.
// (On the way there from the bracket the names come up once it's close enough to read them)
function cuNames() {
  const s = clamp(H / 46, 11, 26) * (cuUpr() ? .82 : 1), L = S.players.map(p => { const [x, y] = scr(p.x, p.y, 0); return { p, x, y, n: p.name || `No. ${p.num}`, sub: CT.sub.includes(p.num) }; }), g = ctx; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.miterLimit = 2; g.globalAlpha = CU.from ? clamp((CU.bk - .5) / .2, 0, 1) : 1;
  const put = (t, x, y, px) => { g.lineWidth = px * .28; g.strokeText(t, x, y); g.fillText(t, x, y); };
  for (const o of L) {
    const on = o.p.num === CT.sel, room = Math.min(...L.filter(q => q !== o && Math.abs(q.y - o.y) < s * 1.25).map(q => Math.abs(q.x - o.x) - s * .3), 1e4), px = Math.max(s * .55, s * Math.min(1, room / cuWid(g, o.n, s))), w = cuWid(g, o.n, px), y = o.y + s * 1.46; g.strokeStyle = PAL.inkDark; g.fillStyle = PAL.paperCream;
    if (on) { cutBox(o.x - w / 2 - s * .5, y - s * .96, w + s, s * 1.3, s * .22); g.fillStyle = PAL.ochreGold; g.fill(); g.fillStyle = PAL.inkDark; g.fillText(o.n, o.x, y); } else put(o.n, o.x, y, px);
    if (o.p.yel) { const h = s * .86; g.fillStyle = PAL.ochreGold; g.lineWidth = s * .14; g.beginPath(); g.rect(o.x + w / 2 + s * (on ? .72 : .34), y - h * .92, h * .68, h); g.stroke(); g.fill(); }
    if (o.sub) { cuFont(g, s * .8); g.fillStyle = PAL.ochreGold; put(o.p.base.e.pos, o.x, y + s * 1.02, s * .8); }
  }
  g.globalAlpha = 1;
  for (const b of $('tacMen').children) { const p = cuPlayer(+b.dataset.n), k = cuPpu(p.x, p.y), [x, y] = scr(p.x, p.y, 0), c = `left:${(x - 24 * k).toFixed(1)}px;top:${(y - 44 * k).toFixed(1)}px;width:${(48 * k).toFixed(1)}px;height:${(44 * k + s * 1.8).toFixed(1)}px`; if (b.at !== c) b.style.cssText = b.at = c; }
}
// ----- what you can do on it -----
const cuNow = () => ({ f: CT.f, l: CT.l, p: CT.p, a: CT.a, on: CT.all });
// how they'd be without any of it. Once the match has begun, whoever was on when you opened the board stays on
function cuPlain() {
  const O = cuUsual(CT.ti), A = CT.at; if (CT.few) return { f: CT.f, F: CT.F, on: A.on, all: A.all }; if (!CT.keep || CT.early || O.on.every(n => A.on.includes(n))) return { f: O.f, F: O.F, on: O.on, all: O.on };
  const on = cuFitIn(A.on.map(n => { const e = cuManOf(CT.ti, n), q = PLACE[e.pos] || PLACE.CM; return [n, { p: q[1], x: q[2], y: q[3] ?? (e.foot === 'L' ? .4 : .6) }]; }).sort((a, b) => (b[1].p === 'GK') - (a[1].p === 'GK')), O.F); return { f: O.f, F: O.F, on, all: on };
}
function cuReset() { const P = cuPlain(), all = CT.on.concat(CT.sub); Object.assign(CT, { l: 1, p: 1, a: 1, f: P.f, F: P.F, on: P.on.slice(), all: P.all.slice(), sel: 0 }); CT.sub = cuMen(CT.ti).map(e => e.num).filter(n => all.includes(n) && !CT.on.includes(n)); CT.by = { f: P.f, F: P.F, on: P.on.slice() }; cuTargets(); cuTacUi(''); }
function cuShapeTo(f) {
  const F = cuPlaces(CT.ti, f), Y = CT.by; if (!F || CT.few || f === CT.f) return; CT.f = f; CT.F = F; CT.on = f === Y.f ? Y.on.slice() : cuFitIn(Y.on.map((n, i) => [n, Y.F[i]]), F); CT.all = CT.on.slice(); CT.sel = 0; cuTargets(); cuTacUi('');
}
function cuSet(k, v) { CT[k] = v; cuTargets(); cuTacUi(TACS[k][v + 1][1]); }
// two of them change places
function cuSwap(a, b) {
  const name = n => cuPlayer(n).name, key = n => cuManOf(CT.ti, n).pos; CT.sel = 0; if ((key(a) === 'GK') !== (key(b) === 'GK')) { cuTacUi('A keeper can only swap with a keeper.'); return; }
  const was = CT.on, put = l => l.map(n => n === a ? b : n === b ? a : n); CT.on = put(CT.on); CT.sub = put(CT.sub); CT.all = put(CT.all); CT.by = { f: CT.f, F: CT.F, on: CT.on.slice() }; cuTargets();
  const hard = [a, b].map(n => [n, CT.F[CT.on.indexOf(n)]]).find(([n, f]) => f && f.r !== 'GK' && CU_ALT[cuPosOf(n)][f.p] >= 1), up = [a, b].find(n => !was.includes(n)), down = up === a ? b : a, L = [];
  if (up != null && CT.keep && !CT.early && !CT.at.on.includes(up) && CT.at.on.includes(down)) L.push(`${name(up)} comes on for ${name(down)}, who can't come back in this match.`);
  if (hard) { const w = CU_POS[key(hard[0])] || 'midfielder'; L.push(`${name(hard[0])} is ${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w} and will find it hard ${CU_AT[hard[1].p]}.`); } cuTacUi(L.join(' '));
}
// somebody's been pressed (0: nobody)
function cuTouch(n) {
  if (!CT || CU.part !== 'tactics' || CUW.t >= 0) return; const s = CT.sel; if (!n && !s) return; audioOn(); if (n) cuTock(); if (!n || n === s) { CT.sel = 0; cuTacUi(''); return; }
  if (s && !(CT.sub.includes(s) && CT.sub.includes(n))) { cuSwap(s, n); return; } CT.sel = n; cuTacUi(`${cuPlayer(n).name}, ${CU_POS[cuManOf(CT.ti, n).pos] || 'midfielder'}. Now ${TCH.on ? 'tap' : 'click'} the player to swap with.`);
}
function cuTacUi(say) {
  if (say != null) CT.say = say; $('tacSay').textContent = CT.say || (CT.few ? `You're down to ${CT.on.length} players, so the shape is picked for you. You can still swap players.` : `${TCH.on ? 'Tap' : 'Click'} a player, then another player or a substitute, to swap them.`);
  const mark = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }; for (const b of $('tacForm').children) { mark(b, !CT.few && b.dataset.v === CT.f); b.disabled = CT.few; } for (const g of $('tacBox').querySelectorAll('[data-k]')) [...g.children].forEach((b, i) => mark(b, CT[g.dataset.k] === i));
  const P = cuPlain(); $('tacReset').classList.toggle('hidden', CT.l === 1 && CT.p === 1 && CT.a === 1 && CT.f === P.f && CT.on.join() === P.on.join());
  for (const b of $('tacMen').children) { const n = +b.dataset.n; b.setAttribute('aria-label', `${cuPlayer(n).name}, ${CU_POS[cuManOf(CT.ti, n).pos] || 'midfielder'}${CT.sub.includes(n) ? ', substitute' : ''}`); b.setAttribute('aria-pressed', n === CT.sel); }
}
// ----- in and out -----
// when it can be opened in a match: not while something's being shown or settled (a goal, a replay, a foul, a penalty), or while a shot's on its way
const cuTacTime = () => ['kickoff', 'play', 'restart', 'half'].includes(S.phase) && !S.pens && !S.pk && !S.rp && !S.fs && !sceneOn() && S.short < 0 && !(S.restart && S.restart.kind === 'free' && S.restart.stage !== 'ready') && !shotInFlight();
// ask: you've pressed for it and it can't be opened yet (the match that was in)   hold: you're back in the match, which stands still till this runs out
const TQ = { ask: null, hold: 0 }, cuPauseOn = () => !$('sPause').classList.contains('hidden'), cuStill = () => { const h = TQ.hold > 0; TQ.hold = 0; return h; };
// the button at the top, its key, or the one in the pause menu: straight away if it can, or else as soon as whatever's going on is over. (Pressed again before that: never mind)
function cuTacAsk() {
  if (CUW.f || !cuTacs()) return; const menu = cuPauseOn(); audioOn(); if (cuTacTime()) { cuTacOpen(menu); return; }
  if (menu) togglePause(); TQ.ask = TQ.ask && !menu ? null : S.teams; if (TQ.ask) toast('Tactics open after this', 2200); else $('toast').classList.remove('on');
}
function cuTacOpen(menu) {
  const T = S.teams, cup = CU.on; TQ.ask = null; TQ.hold = 0; S.paused = true;
  cuWipe(() => { if (S.teams !== T) return; const keep = cuAside(); CU.fr = !cup; cuGo('tactics', { keep, menu }); }, cup ? cuKind() : 0);
}
// kept for the next match: with the cup, or for this team's next friendly
function cuTacKeep(ti, t) {
  const k = cuTacKey(t) === cuTacKey(cuUsual(ti)) ? null : { f: t.f, l: t.l, p: t.p, a: t.a, on: t.on.slice() };
  if (CU.on && !CU.fr) { CU.B.tac = k; CU.save.on[cuKey()] = cuPack(CU.B); cuStore(); } else FRT.set(ti, k);
}
// done: back to where you came from. If that was the match itself it stands still for a moment, so you can see where everyone is
function cuTacDone() {
  if (!CT || CUW.f || CU.part !== 'tactics') return; const C = CT, t = cuNow(), new1 = cuTacKey(t) !== C.at.key || C.on.join() !== C.at.on.join(); audioOn();
  if (!C.keep) { cuTacKeep(C.ti, t); cuGo('bracket', { blend: 1.3 }); return; }
  cuWipe(() => {
    cuBackTo(C.keep); CT = null; const say = new1 ? cuBringIn(C, t) : ''; if (new1) cuTacKeep(C.ti, cuAfter(C, t));
    if (CU.fr) { CU.on = CU.fr = false; CU.part = ''; cuFar(7000); } else CU.part = 'match'; CU.v = CU.from = null; setHud(true); ambLevel(.05); if (say) toast(say, 2200);
    if (C.menu) { show('sPause'); if (!TCH.on) $('psResume').focus({ preventScroll: true }); } else { hideScreens(); focusGame(); TQ.hold = .8; }
  });
}
// every picture: the buttons, whatever's been asked for, and the match going on again
function cuTacTick(dt) {
  const can = cuTacs(), menu = cuPauseOn(), b = $('bTac'); if (TQ.ask && (TQ.ask !== S.teams || !can)) TQ.ask = null; if (!S.paused) TQ.hold = 0;
  b.classList.toggle('hidden', !can || SCREENS.some(s => !$(s).classList.contains('hidden'))); if (b.classList.contains('on') !== !!TQ.ask) { b.classList.toggle('on', !!TQ.ask); b.setAttribute('aria-pressed', !!TQ.ask); }
  if (menu) { $('psTac').classList.toggle('hidden', !can); $('sPause').classList.toggle('tac', can); } if (CUW.t >= 0) return;
  if (TQ.hold > 0 && (TQ.hold -= dt) <= 0) { TQ.hold = 0; togglePause(); } else if (TQ.ask && !S.paused && cuTacTime()) cuTacOpen(false);
}
// who's on for the next match: anyone who's come on in this one is a substitute again. The man he was on for is back in his place, or wherever suits everyone best if that's gone with another shape
function cuAfter(C, t) {
  const I = C.team.inFor; if (!I.size) return t; const F = cuPlaces(C.ti, t.f), L = t.on.map((n, i) => { const o = I.get(n); return o ? [o.n, o.b] : [n, F[i]]; });
  return Object.assign({}, t, { on: L.some(([, b], i) => b.p !== F[i].p) ? cuFitIn(L, F, C.ti) : L.map(o => o[0]) });
}
// what's changed goes into the match that's been waiting. Nobody's made anew, so whoever has the ball still has it: a substitute takes over from the man he's on for, on the spot
function cuBringIn(C, t) {
  const T = C.team, have = new Map(T.players.map(p => [p.num, p])), off = T.players.filter(p => !C.on.includes(p.num)), L = cuLooks(C.ti), came = [], far = (p, f) => hyp(p.base.x - f.x, p.base.y - f.y);
  const pace = new Map(T.players.map(p => [p, p.spd / stK(p, 'spd', .0022) / POS_SPD[p.pos]]));     // (his own pace, without what his position and his stats make of it)
  T.players = C.on.map((n, i) => {
    const f = C.F[i]; let p = have.get(n); if (!p) { p = off.filter(q => q.gk === !i).sort((a, b) => far(a, f) - far(b, f))[0]; off.splice(off.indexOf(p), 1); came.push([n, p.name]); T.inFor.set(n, T.inFor.get(p.num) || { n: p.num, b: p.base }); T.inFor.delete(p.num); Object.assign(p, { stamina: 1, yel: 0, warned: false, limp: 0 }, L[n]); }
    p.num = n; p.base = { r: f.r, p: f.p, n, x: f.x, y: f.y, e: cuManOf(C.ti, n) }; p.role = f.r; p.pos = f.p; p.job = p.off = null; return p;
  });
  cuOrders(T, t); for (const p of T.players) { p.spd = pace.get(p) * POS_SPD[p.pos]; p.st = statsFor(T.d, p); T.was.add(p.num); } nameTeam(T); if (!C.few) { T.form = T.players.map(p => p.base); T.span = formSpan(T.form); }
  T.all = C.all.slice(); if (C.early) { T.was = new Set(C.on); T.inFor.clear(); }
  S.players = T.players.concat(S.teams[1].players); return came.length > 1 ? C.early ? `${came.length} changes to your team` : `${came.length} substitutes on` : came.length ? `${T.players.find(p => p.num === came[0][0]).name} ${C.early ? 'in' : 'on'} for ${came[0][1]}` : 'Tactics changed';
}
CUP.tactics = o => { cuBoard(o.keep || null, !!o.menu); show('sTac'); if (!TCH.on) $('tacDone').focus({ preventScroll: true }); };
for (const g of $('tacBox').querySelectorAll('[data-k]')) { g.innerHTML = TACS[g.dataset.k].slice(1).map(o => `<button>${o[0]}</button>`).join(''); g.onclick = e => { const b = e.target.closest('button'); if (!b || !CT) return; audioOn(); cuTock(); cuSet(g.dataset.k, [...g.children].indexOf(b)); }; }
$('tacForm').onclick = e => { const b = e.target.closest('button'); if (!b || !CT) return; audioOn(); cuTock(); cuShapeTo(b.dataset.v); };
$('tacReset').onclick = () => { if (!CT) return; audioOn(); cuTock(); cuReset(); if (!TCH.on) $('tacDone').focus({ preventScroll: true }); };
$('tacDone').onclick = cuTacDone; $('psTac').onclick = cuTacAsk; $('bTac').onclick = () => { cuTacAsk(); focusGame(); };
// a press on the pitch is for whoever's nearest, if he's close enough
$('sTac').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b && b.dataset.n) { cuTouch(+b.dataset.n); return; } if (!CT || b || e.target.closest('.rw, .msg, .bar')) return; let m = 1e9, who = 0;
  for (const p of S.players) { const [x, y] = scr(p.x, p.y, 20), d = hyp((e.clientX - x) * 1.1, (e.clientY - y) * .8) / Math.max(52 * cuPpu(p.x, p.y), 34); if (d < m) { m = d; who = p.num; } } cuTouch(m < 1 ? who : 0);
});

// ---------- start ----------
function boot(data) {
  try {
    const l = (data && data.len) || localStorage.getItem('jl-len'), d = (data && data.diff) || localStorage.getItem('jl-diff');
    if (l) { const b = $('segLen').querySelector(`[data-v="${+l}"]`); if (b) b.click(); }
    if (d && SKILL[d]) { const b = $('segDiff').querySelector(`[data-v="${d}"]`); if (b) b.click(); }
  } catch (e) {}
  try { cuLoad(data && data.cup && data.cup.won ? data.cup : JSON.parse(localStorage.getItem('jl-cup'))); } catch (e) {}
  if (data && data.ctl) { useControls(data.ctl); saveControls(); }
  if (data && CAMS[data.cam]) camMode = data.cam;
  CAM3.el = camSet().el * Math.PI / 180; CAM3.fov = camSet().fov || 34;
  refreshKeyText();
  try { build3D(); } catch (e) { console.error(e); GL.r = null; const t = document.querySelector('#sTitle .tag'); if (t) t.textContent = 'This game needs 3D graphics (WebGL), and this browser has them turned off.'; }
  resize();
  if (document.fonts && document.fonts.load) document.fonts.load('20px "Turf 11"').then(redraw3D, () => {});   // (the boards and the shirts are drawn with our letters)
  startDemo();
  show('sTitle'); setTimeout(() => crowdMake().catch(() => {}), 1200);
  let last = performance.now(), acc = 0;
  const frame = t => {
    requestAnimationFrame(frame);
    sharpTick(t - last); crowdSlow(t - last); let dt = (t - last) / 1000; last = t; if (!(dt > 0)) dt = 0; if (dt > .1) dt = .1;
    if (!S.paused) { acc += dt; let n = 0; while (acc >= DT && n < 5) { step(DT); acc -= DT; n++; } if (n === 5) acc = 0; }
    camTick(dt); crowdTick(dt); crowdMood(); cuTick(dt); render(); hudTick(); touchTick();
  };
  requestAnimationFrame(frame);
  if (GL.r) requestAnimationFrame(() => setTimeout(() => $('wait').remove(), 50));   // (the 3D pitch has the name painted on it, so the plain one can go)
}
const HOT = window.claude && window.claude.hot;
if (HOT && HOT.snapshot) HOT.snapshot(() => ({ len: S.lenSetting, diff: S.diff, cup: CU.save, cam: camMode, ctl: { preset: CTL.preset, custom: CTL.custom } }));
if (HOT && HOT.ready) HOT.ready(d => boot(d || {})); else boot((HOT && HOT.data) || {});
window.JL = { GM: GMP, gmStart, gkThrough, chipOn, chipShot, keeperMind, blockTick, blocking, lockOn, inDanger, crowdSay, crowdSing, crowdWatch, crowdKit, crowdDetail, setCrowdMode, crowdLevel, crowdSlow, CSLOW, STAR, BAN, starSet, starOff, fsGo, fsShot, fsSkip, fsEnd, fsKickoff, fsOn, FANU, setFans: v => { fanMode = v; }, penP, setEye: v => { eyeMode = v; if (v === 'first') eyFetch(); }, EYHD, EYR, eyReact, eyP, LNM, DIVE, DUP, diveOnly: v => { diveO = v; }, RU, RUO, ruMake, ruAt, setRun: (v, tm = null) => { ruOnly = v; ruTm = tm; }, KACT, KSAD, KPRE, KCAM, CEL, HACT, HCAM, hStart, hPick, WACT, WCAM, WPRE, wCut, wPost, wPre, wHome, wOn, celSkip, pensWinner, runSpot, smartPass, throughSpot, passPace, TCH, touchMode, touchTick, inputVec, gloveDrag, CELS, CEL_ENDS, gsCel, gsSkip, goalScored, celNext, setGoals: v => { goalMode = v; }, netReset, endStart, ENDS, endPick, MD, CRW, crowdClip, crowdPlay, crowdMood, penNoise, audioOn, ac: () => AC, SAVE, fpOn, cam, penBegin, penTaker, PEN, PTR, penSolve, startPens, penWhy, WKA, REC, setReplay: v => { rpMode = v; }, SHARP, sharpTick, sharpness, sendOff, sanction, setBook: v => { bookMode = v; }, foul, freeSkip, startFall, refTick, keyPose, setFouls: v => { foulsOn = v; }, aimPick, FORMS, NETS, GH, GD, BR, frameHit, calm, humanShoot, BB, startOut, seqSkip, crowdTick, crowdEvent, CROWD, setCamMode, CAMS, camMode: () => camMode, camSet, S, TEAMS, DT, PW, PH, CY, GW, KD, SKILL, keeperParts, diveHips, makeTeam, takeShot, shootAt, aimShot, simFlight, startWind, statsFor, setupKickoff, startRestart, pickTarget, rollKick, rollTime, arriveSpeed, homePos, humanPass, humanThrough, passTo, interceptFor, cam, cv, ctx, PAL, FIG, body, poseOf, rigOf, setSt, knockDown, startSlide, startTackle, startDive, kick, placePlayer, KB: () => KB, CTL, keys, pressed, released, step, startMatch, startDemo, startPens, beginMatch, beginPens, CU, CUS, CUP, CUPS, CUK, CUW, cuGo, cuCutTo, cuNew, cuOpp, cuDrawUp, cuNext, cuResult, cuOnward, cuPack, cuUnpack, cuLoad, cuLast, cuRound, cuKind, cuKey, cuPick, cuCap, cuEnd, cuPress, cuTick, cuOff, cuPickUi, cuFit, cuFlag, simMatch, simPens, hudTick, CT: () => CT, SHAPES, TACS, cuUsual, cuPlaces, cuMen, cuTacFrom, cuFitIn, cuTacs, cuTacTime, cuTacAsk, cuTacDone, cuTacOf, cuAfter, FRT, TQ, cuTouch, cuSwap, cuShapeTo, cuSet, cuReset, cuNow, cuOrders, cuPlayer, nameTeam, toA, render, camTick, GL, CAM3, scr, placeCam, openPick, quitToMenu,
  sim(sec) { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) step(DT); } };
})();
