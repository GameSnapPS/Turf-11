// Turf 11's look: the flags, the icons and the name painted on the pitch. (The colours and layout are in look.css, the letters come from lettering.html.)
window.TURF_LOOK = (() => {
  // ---- the flags, drawn plain on a 90 x 60 card
  const poly = (pts, c) => `<path d="M${pts.map(p => p.map(v => +v.toFixed(1)).join(' ')).join('L')}Z" fill="${c}"/>`;
  const box = (x, y, w, h, c) => `<rect x="${+x.toFixed(1)}" y="${+y.toFixed(1)}" width="${+w.toFixed(1)}" height="${+h.toFixed(1)}" fill="${c}"/>`;
  const disc = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const line = (d, c, w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
  const down = (...cs) => cs.map((c, i) => box(i * 90 / cs.length, 0, 90 / cs.length + .5, 60, c)).join('');    // stripes standing up
  const across = (...cs) => cs.map((c, i) => box(0, i * 60 / cs.length, 90, 60 / cs.length + .5, c)).join('');   // stripes lying down
  const star = (x, y, r, c, n = 5, k = .382, a0 = -Math.PI / 2) => poly([...Array(n * 2)].map((_, i) => { const a = a0 + i * Math.PI / n, q = i % 2 ? r * k : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), c);
  const moon = (x, y, r, c, k = .25, q = .8) => { const d = k * r, R = q * r, a = (d * d + r * r - R * R) / (2 * d), h = Math.sqrt(r * r - a * a), f = v => v.toFixed(2); return `<path d="M${f(x + a)} ${f(y - h)}A${f(r)} ${f(r)} 0 ${a > 0 ? 1 : 0} 0 ${f(x + a)} ${f(y + h)}A${f(R)} ${f(R)} 0 ${a > d ? 1 : 0} 1 ${f(x + a)} ${f(y - h)}Z" fill="${c}"/>`; };   // (its horns point right)
  const plain = c => box(0, 0, 90, 60, c), half = (a, b, c) => box(0, 0, 90, 30.5, a) + box(0, 30, 90, 15.5, b) + box(0, 45, 90, 15, c), wedge = c => poly([[0, 0], [45, 30], [0, 60]], c);
  const cross = (x, y, w, h, c) => box(x, 0, w, 60, c) + box(0, y, 90, h, c);   // a cross that reaches the edges
  const JACK = `<svg width="45" height="30" viewBox="0 0 60 30" preserveAspectRatio="none">${box(0, 0, 60, 30, '#012169') + line('M0 0L60 30M60 0L0 30', '#FFFFFF', 6) + line('M0 0L60 30M60 0L0 30', '#C8102E', 2.4) + line('M30 0V30M0 15H60', '#FFFFFF', 10) + line('M30 0V30M0 15H60', '#C8102E', 6)}</svg>`;
  const words = (t, y, size, wide, c) => `<text x="45" y="${y}" font-family="Arial,'Noto Sans Arabic',sans-serif" font-weight="700" font-size="${size}" text-anchor="middle" textLength="${wide}" lengthAdjust="spacingAndGlyphs" fill="${c}">${t}</text>`;   // (real words, so they're spelled right, and always this wide)
  const LEAF = [[0, -20], [3.3, -13.5], [4.2, -13.2], [7.5, -15.1], [5.5, -4.6], [6.6, -4], [10.8, -8.6], [11.9, -6.1], [12.6, -5.7], [18, -6.9], [16.1, -1.1], [16.5, -.3], [18.6, .7], [9.2, 8.3], [9, 9], [10.2, 12.2], [1.6, 10.7], [.5, 11.7], [.9, 20.3]];
  const bars = (turn, cut) => `<g transform="translate(45 30) rotate(${turn}) translate(26 0)">${[0, 1, 2].map(i => box(i * 3.7 - 4.9, -6.5, 2.4, 13, '#1A1A1A') + (cut[i] === '1' ? box(i * 3.7 - 5.2, -.9, 3, 1.8, '#FFFFFF') : '')).join('')}</g>`;
  const DRAGON = 'M9 27L16 21L18 15L23 20L30 23L35 28L36 17L44 7L46 15L54 9L54 17L62 15L58 28L66 25L74 27L80 23L81 16L77 16L84 7L91 15L87 16L88 25L82 34L74 37L72 41L78 47L84 49L82 53L72 52L65 44L58 45L60 51L65 54L63 57L53 56L48 47L40 45L37 50L41 55L38 58L29 57L30 49L29 42L22 45L14 43L8 47L8 41L14 37L23 36L25 31L17 32L11 31Z';
  const FLAGS = {
    ENG: box(0, 0, 90, 60, '#FFFFFF') + box(39, 0, 12, 60, '#CE1124') + box(0, 24, 90, 12, '#CE1124'),
    SCO: box(0, 0, 90, 60, '#005EB8') + line('M0 0L90 60M90 0L0 60', '#FFFFFF', 12),
    WAL: across('#FFFFFF', '#00A650') + `<path d="${DRAGON}" fill="#D0122D" transform="translate(-2 -.5) scale(.94)"/>`,
    IRL: down('#169B62', '#FFFFFF', '#FF883E'),
    FRA: down('#0A3A8C', '#FFFFFF', '#E1323E'),
    ESP: box(0, 0, 90, 60, '#C60B1E') + box(0, 15, 90, 30, '#FFC400') + poly([[22, 22], [35, 22], [35, 33], [28.5, 39], [22, 33]], '#AD1519') + box(24.5, 25, 3.6, 5, '#FFC400') + box(29, 30, 3.6, 4, '#FFFFFF'),
    GER: across('#1A1A1A', '#DD0000', '#FFCE00'),
    NED: across('#AE1C28', '#FFFFFF', '#21468B'),
    POR: box(0, 0, 90, 60, '#DA291C') + box(0, 0, 36, 60, '#046A38') + '<circle cx="36" cy="30" r="12" fill="none" stroke="#FFE900" stroke-width="4"/>' + poly([[29, 22], [43, 22], [43, 33], [36, 40], [29, 33]], '#FFFFFF') + poly([[32.5, 25], [39.5, 25], [39.5, 32], [36, 35.5], [32.5, 32]], '#DA291C'),
    ITA: down('#008C45', '#FFFFFF', '#CD212A'),
    BRA: box(0, 0, 90, 60, '#009739') + poly([[45, 6], [82, 30], [45, 54], [8, 30]], '#FEDD00') + disc(45, 30, 14, '#012169') + line('M31.6 27Q46 24 58 35.4', '#FFFFFF', 3),
    ARG: across('#6CACE4', '#FFFFFF', '#6CACE4') + star(45, 30, 8.8, '#FFB81C', 12, .6) + disc(45, 30, 4.4, '#F0A400'),
    CRO: across('#E3242B', '#FFFFFF', '#171796') + box(32, 13, 26, 33, '#FFFFFF') + [...Array(20)].map((_, i) => { const a = i % 4, b = i >> 2; return (a + b) % 2 ? '' : box(33 + a * 6, 14 + b * 6.2, 6, 6.2, '#E3242B'); }).join(''),
    USA: box(0, 0, 90, 60, '#FFFFFF') + [...Array(7)].map((_, i) => box(0, i * 120 / 13, 90, 60 / 13, '#B31942')).join('') + box(0, 0, 40, 32.3, '#0A3161') + [...Array(15)].map((_, i) => star(5.5 + (i % 5) * 7.3, 6.4 + (i / 5 | 0) * 9.8, 2.6, '#FFFFFF')).join(''),
    MEX: down('#006341', '#FFFFFF', '#C8102E') + line('M36.5 34Q45 45 53.5 34', '#2E8B57', 3) + poly([[37, 21], [42, 23], [45, 18], [49, 17], [53, 20.5], [50, 21.5], [53, 26], [50, 31], [47, 36], [43, 36], [44, 31], [40, 28]], '#7A4A21') + poly([[50.4, 18], [54.6, 21], [50.6, 21.2]], '#E0A526'),
    JPN: box(0, 0, 90, 60, '#FFFFFF') + disc(45, 30, 17, '#BC002D'),
    NGA: down('#008753', '#FFFFFF', '#008753'),
    MAR: box(0, 0, 90, 60, '#C1272D') + `<path d="${[...Array(5)].map((_, i) => { const a = -Math.PI / 2 + i * 4 * Math.PI / 5; return `${i ? 'L' : 'M'}${(45 + Math.cos(a) * 17).toFixed(1)} ${(31 + Math.sin(a) * 17).toFixed(1)}`; }).join('')}Z" fill="none" stroke="#006233" stroke-width="3.4" stroke-linejoin="miter"/>`,
    ALG: box(0, 0, 45.5, 60, '#006233') + box(45, 0, 45, 60, '#FFFFFF') + moon(44, 30, 14, '#D21034') + star(51.5, 30, 7, '#D21034', 5, .382, Math.PI),
    AUS: plain('#012169') + JACK + star(22.5, 45, 8.5, '#FFFFFF', 7, .45) + star(67.5, 50, 5, '#FFFFFF', 7, .45) + star(67.5, 10, 5, '#FFFFFF', 7, .45) + star(56.5, 27, 5, '#FFFFFF', 7, .45) + star(78, 23, 5, '#FFFFFF', 7, .45) + star(72.5, 34, 3, '#FFFFFF'),
    AUT: across('#ED2939', '#FFFFFF', '#ED2939'),
    BEL: down('#1A1A1A', '#FDDA24', '#EF3340'),
    BIH: plain('#002F6C') + poly([[24, 0], [69, 0], [69, 60]], '#FECB00') + [...Array(8)].map((_, i) => star(15 + i * 6.4, i * 8.6, 4.4, '#FFFFFF')).join(''),
    CAN: down('#D80621', '#FFFFFF', '#FFFFFF', '#D80621') + poly([...LEAF, ...LEAF.slice(1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [45 + x, 30 + y]), '#D80621'),
    CIV: down('#F77F00', '#FFFFFF', '#009E60'),
    COD: plain('#007FFF') + line('M-6 64L96 -4', '#F7D618', 18) + line('M-6 64L96 -4', '#CE1021', 12) + star(16, 16, 12, '#F7D618'),
    COL: half('#FCD116', '#003893', '#CE1126'),
    CPV: plain('#003893') + box(0, 30, 90, 15, '#FFFFFF') + box(0, 35, 90, 5, '#CF2027') + [...Array(10)].map((_, i) => star(34 + Math.sin(i * Math.PI / 5) * 14, 37.5 - Math.cos(i * Math.PI / 5) * 14, 3.8, '#F7D116')).join(''),
    CUW: plain('#002B7F') + box(0, 37.5, 90, 7.5, '#F9E814') + star(13, 11.5, 6, '#FFFFFF') + star(26, 22, 8.6, '#FFFFFF'),
    CZE: across('#FFFFFF', '#D7141A') + wedge('#11457E'),
    ECU: half('#FFDD00', '#034EA2', '#ED1C24') + poly([[29, 13], [40, 16], [45, 12], [50, 16], [61, 13], [54, 22], [36, 22]], '#3B2A1E') + '<ellipse cx="45" cy="32" rx="9.5" ry="12" fill="#C98A16"/><ellipse cx="45" cy="32" rx="7" ry="9.4" fill="#A9DDF3"/>' + poly([[38.6, 36], [45, 26], [51.4, 36], [48.6, 40], [41.4, 40]], '#3D8C40'),
    EGY: across('#CE1126', '#FFFFFF', '#1A1A1A') + poly([[44, 20.6], [47.6, 21.6], [46.8, 24.2], [51.6, 22.6], [54.4, 25], [53, 35.4], [49.8, 33], [48.8, 37], [51.6, 39.4], [38.4, 39.4], [41.2, 37], [40.2, 33], [37, 35.4], [35.6, 25], [38.4, 22.6], [43.2, 24.2]], '#C09300'),
    GHA: across('#CE1126', '#FCD116', '#006B3F') + star(45, 31, 11, '#1A1A1A'),
    HAI: across('#00209F', '#D21034') + box(31, 17, 28, 26, '#FFFFFF') + poly([[33, 40], [57, 40], [53, 35.6], [37, 35.6]], '#2E8B57') + box(44, 25, 2, 11, '#8A5A21') + poly([[45, 19], [54, 22.4], [49, 24], [53, 29], [45, 25.4], [37, 29], [41, 24], [36, 22.4]], '#1F8A3B'),
    IRN: across('#239F40', '#FFFFFF', '#DA0000') + '<path d="M0 19H90M0 41H90" stroke="#FFFFFF" stroke-width="1.8" stroke-dasharray="2.6 1.8"/>' + line('M45 23.5V37M39.6 24Q35 31.5 42.2 36.6M50.4 24Q55 31.5 47.8 36.6M42 24.6Q39 31 45 36.6Q51 31 48 24.6', '#DA0000', 1.7),
    IRQ: across('#CE1126', '#FFFFFF', '#1A1A1A') + words('\u0627\u0644\u0644\u0647 \u0623\u0643\u0628\u0631', 35, 15, 38, '#007A3D'),
    JOR: across('#1A1A1A', '#FFFFFF', '#007A3D') + wedge('#CE1126') + star(15, 30, 6, '#FFFFFF', 7, .5),
    KOR: plain('#FFFFFF') + '<g transform="rotate(33.7 45 30)"><path d="M30 30A15 15 0 0 1 60 30A7.5 7.5 0 0 0 45 30A7.5 7.5 0 0 1 30 30Z" fill="#CD2E3A"/><path d="M60 30A15 15 0 0 1 30 30A7.5 7.5 0 0 0 45 30A7.5 7.5 0 0 1 60 30Z" fill="#0047A0"/></g>' + bars(213.7, '000') + bars(33.7, '111') + bars(-33.7, '101') + bars(146.3, '010'),
    KSA: plain('#006C35') + words('\u0644\u0627 \u0625\u0644\u0647 \u0625\u0644\u0627 \u0627\u0644\u0644\u0647 \u0645\u062d\u0645\u062f \u0631\u0633\u0648\u0644 \u0627\u0644\u0644\u0647', 29, 13, 66, '#FFFFFF') + box(26, 40, 32, 1.8, '#FFFFFF') + poly([[26, 40], [26, 41.8], [22, 40]], '#FFFFFF') + box(57, 38, 2, 5.8, '#FFFFFF') + box(59, 40, 6, 1.8, '#FFFFFF'),
    NOR: plain('#BA0C2F') + cross(24.5, 22.5, 16.4, 15, '#FFFFFF') + cross(28.6, 26.2, 8.2, 7.6, '#00205B'),
    NZL: plain('#012169') + JACK + [[68, 11], [58, 27], [78.5, 23.5], [68, 49]].map(([x, y]) => star(x, y, 6, '#FFFFFF') + star(x, y, 4, '#C8102E')).join(''),
    PAN: plain('#FFFFFF') + box(45, 0, 45, 30, '#DA121A') + box(0, 30, 45, 30, '#072357') + star(22.5, 16, 10, '#072357') + star(67.5, 46, 10, '#DA121A'),
    PAR: across('#D52B1E', '#FFFFFF', '#0038A8') + '<circle cx="45" cy="30" r="8" fill="none" stroke="#1A1A1A" stroke-width="1.2"/><circle cx="45" cy="30" r="5.8" fill="none" stroke="#009B3A" stroke-width="2.2"/>' + star(45, 30.3, 4, '#F2C500'),
    QAT: plain('#8A1538') + poly([[0, 0], ...[...Array(9)].flatMap((_, i) => [[25, i * 60 / 9], [35, (i + .5) * 60 / 9]]), [25, 60], [0, 60]], '#FFFFFF'),
    RSA: across('#E03C31', '#001489') + line('M-9 -6L45 30L-9 66M45 30H90', '#FFFFFF', 20) + line('M-9 -6L45 30L-9 66M45 30H90', '#007749', 12) + poly([[0, 7.2], [34.2, 30], [0, 52.8]], '#FFB81C') + poly([[0, 12], [27, 30], [0, 48]], '#1A1A1A'),
    SEN: down('#00853F', '#FDEF42', '#E31B23') + star(45, 31, 10, '#00853F'),
    SUI: plain('#DA291C') + box(39.4, 11, 11.2, 38, '#FFFFFF') + box(26, 24.4, 38, 11.2, '#FFFFFF'),
    SWE: plain('#006AA7') + cross(28.1, 24, 11.3, 12, '#FECC02'),
    TUN: plain('#E70013') + disc(45, 30, 17, '#FFFFFF') + moon(45, 30, 12, '#E70013') + star(49.6, 30, 7, '#E70013', 5, .382, Math.PI),
    TUR: plain('#E30A17') + moon(35, 30, 16, '#FFFFFF') + star(55, 30, 8, '#FFFFFF', 5, .382, Math.PI),
    URU: plain('#FFFFFF') + [...Array(4)].map((_, i) => box(0, (i * 2 + 1) * 60 / 9, 90, 60 / 9, '#0038A8')).join('') + box(0, 0, 34, 33.4, '#FFFFFF') + star(17, 16.7, 13, '#FCB514', 12, .62) + disc(17, 16.7, 6.6, '#FCD116'),
    UZB: plain('#FFFFFF') + box(0, 0, 90, 19, '#0099B5') + box(0, 19, 90, 2.4, '#CE1126') + box(0, 38.6, 90, 2.4, '#CE1126') + box(0, 41, 90, 19, '#1EB53A') + moon(14, 9.5, 7, '#FFFFFF', .35, .85) + [3, 4, 5].map((n, r) => [...Array(n)].map((_, i) => star(45 - i * 5, 4.4 + r * 5.1, 2, '#FFFFFF')).join('')).join('')
  };
  // a team with no flag here yet gets its shirt, trim and shorts as three stripes
  const flag = t => `<svg class="fl" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true">${FLAGS[t.c] || down(t.h[0], t.h[3], t.h[1])}</svg>`;

  // ---- icons, straight cuts like the letters
  const icon = (w, h, d) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" fill="currentColor">${d}</svg>`;
  const SPEAKER = '<path d="M0 9H6L14 1V25L6 17H0Z"/>';
  const SOUND = icon(26, 26, SPEAKER + '<path d="M18 5L24 13L18 21L15.6 19.2L20.2 13L15.6 6.8Z"/>');
  const MUTED = icon(26, 26, SPEAKER + '<path d="M17 8.6L19.2 6.6L26 17.4L23.8 19.4ZM23.8 6.6L26 8.6L19.2 19.4L17 17.4Z"/>');
  const CUP = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><path d="M17 8H6V22L18 34V26L12 20V14H17ZM47 8H58V22L46 34V26L52 20V14H47Z" fill="#E8B400"/><path d="M16 4H48V28L38 44H26L16 28Z" fill="#FFD338"/><path d="M38 4H48V28L38 44Z" fill="#E8B400"/><path d="M29 44H35V50H29Z" fill="#E8B400"/><path d="M20 50H44L48 60H16Z" fill="#FFFFFF"/></svg>';

  // ---- TURF 11 as it's painted on the pitch: its letters grow blades of grass, and the 1s are nothing else.
  // Each part is an outline and its holes. Capitals are 100 high, 414 wide in all, and y goes up from the ground
  const NAME = { w: 414, parts: [[[[21.5,0],[48.5,0],[48.5,76],[58,76],[70,100],[0,100],[12,76],[21.5,76]]],[[[78,0],[130,0],[150,40],[150,100],[123,100],[123,41],[114,23],[105,23],[105,100],[78,100]]],[[[78,98],[78,112],[84,100],[84,98]]],[[[150,98],[136,98],[136,100],[150,128]]],[[[158,0],[185,0],[185,32],[190,32],[204,0],[232,0],[217,38],[228,60],[228,100],[158,100]],[[185,54],[196,54],[201,64],[201,78],[185,78]]],[[[158,98],[158,144],[180,100],[180,98]]],[[[238,0],[265,0],[265,34],[286,34],[296,54],[265,54],[265,76],[290,76],[302,100],[238,100]]],[[[238,98],[238,118],[247,100],[247,98]]],[[[348,0],[377,0],[377,166],[348,108]]],[[[385,0],[414,0],[414,136],[385,78]]]] };
  return { FLAGS, flag, SOUND, MUTED, CUP, NAME };
})();
