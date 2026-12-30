// Renders the profile hero: the Stadtplatz of Pfarrkirchen at blue hour, with the floodlit
// Wallfahrtskirche on the Gartlberg behind it. Every window on the Stadtplatz is one day of
// my last year on GitHub: dark when I shipped nothing, brighter the more I shipped.
// Drawn after photos on Wikimedia Commons (see tools/scene/REFERENCES.md).
// Usage: GITHUB_TOKEN=... node tools/scene/render.mjs   (writes assets/scene.svg + buttons)
import { writeFileSync, mkdirSync } from 'node:fs';
import { FONT, HERO } from './font.mjs';

const W = 576, H = 276, LOGIN = 'eliasconrad';
const OUT = new URL('../../assets/', import.meta.url);

// ---------- data ----------
async function calendar() {
  const query = `{user(login:"${LOGIN}"){contributionsCollection{contributionCalendar{
    totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-scene' },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user.contributionsCollection.contributionCalendar;
}

// ---------- pixel canvas ----------
const px = new Array(W * H).fill(null);
const set = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H && c) px[y * W + x] = c; };
const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };

let seed = 20261230;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dither = (x, y, f) => f * 16 > BAYER[y & 3][x & 3];

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };

function paths(buffer, width) {
  const byColor = new Map();
  for (let y = 0; y < buffer.length / width; y++) {
    let x = 0;
    while (x < width) {
      const c = buffer[y * width + x];
      if (!c) { x++; continue; }
      let run = 1;
      while (x + run < width && buffer[y * width + x + run] === c) run++;
      if (!byColor.has(c)) byColor.set(c, []);
      byColor.get(c).push(`M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return [...byColor].map(([c, d]) => `<path fill="${c}" d="${d.join('')}"/>`).join('');
}
const dots = (list, c) => `<path fill="${c}" d="${list.map(([x, y, w = 1, h = 1]) => `M${x} ${y}h${w}v${h}h-${w}z`).join('')}"/>`;

// ---------- blue-hour sky ----------
const SKY = ['#08102e', '#0b1638', '#101e47', '#152858', '#1c336b', '#24407e', '#2f4e90', '#3d5c9c', '#55679f', '#6f6f98'];
function sky(bottom) {
  for (let y = 0; y < bottom; y++) {
    const t = (y / bottom) ** 1.25 * (SKY.length - 1);
    const i = Math.floor(t), f = Math.min(1, Math.max(0, (t - i - 0.3) / 0.4));
    for (let x = 0; x < W; x++) set(x, y, dither(x, y, f) ? SKY[Math.min(i + 1, SKY.length - 1)] : SKY[i]);
  }
}

function moon(cx, cy, r) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > r * r) continue;
    if ((x - 4) ** 2 + (y + 3) ** 2 <= (r - 1) ** 2) continue;
    set(cx + x, cy + y, x + y < -3 ? '#fffbe8' : '#efe0a8');
  }
}

const inBox = (x, y, b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
function stars(avoid, maxY) {
  const groups = [[], [], [], []];
  for (let n = 0; n < 80; n++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * maxY * rnd());
    if (avoid.some(b => inBox(x, y, b))) continue;
    const g = n % 4;
    if (rnd() < 0.1) groups[g].push([x, y - 1], [x - 1, y], [x, y], [x + 1, y], [x, y + 1]);
    else groups[g].push([x, y]);
  }
  return groups;
}

// ---------- name ----------
function heroName(text, scale, cx, y) {
  const glyphs = [...text].map(ch => HERO[ch]);
  const width = glyphs.reduce((s, g) => s + g[0].length, 0) + glyphs.length - 1;
  const x0 = Math.round(cx - (width * scale) / 2);
  const each = (fn) => {
    let x = x0;
    for (const g of glyphs) {
      for (let r = 0; r < 7; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '#') fn(x + c * scale, y + r * scale, r);
      x += (g[0].length + 1) * scale;
    }
  };
  each((bx, by) => rect(bx + 2, by + 3, scale, scale, '#0a1336'));
  each((bx, by) => {
    for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
      const gy = (by - y + j) / (7 * scale);
      const odd = (bx + i + by + j) & 1;
      set(bx + i, by + j, gy > 0.8 ? (odd ? '#a9b8f0' : '#cdd7ff') : gy > 0.55 ? (odd ? '#cdd7ff' : '#f1f4ff') : '#f1f4ff');
    }
  });
  return [x0 - 4, y - 4, x0 + width * scale + 4, y + 7 * scale + 6];
}

// ---------- small pixel text ----------
const textWidth = s => [...s].reduce((w, ch) => w + (FONT[ch] ? FONT[ch][0].length + 1 : 4), 0) - 1;
function text(s, x, y, c, put = set) {
  for (const ch of s) {
    const g = FONT[ch];
    if (!g) { x += 4; continue; }
    for (let r = 0; r < g.length; r++) for (let i = 0; i < g[r].length; i++) if (g[r][i] === '#') put(x + i, y + r, c);
    x += g[0].length + 1;
  }
}

// ---------- hills ----------
// The Gartlberg rises on the right; low wooded hills on the left.
const hillY = x => Math.round(178 - 30 * Math.exp(-((x - 470) ** 2) / 7000) + 3 * Math.sin(x / 23) + 2 * Math.sin(x / 9 + 1));
function hills() {
  for (let x = 0; x < W; x++) {
    const far = Math.round(176 + 4 * Math.sin(x / 41 + 0.5) + 2 * Math.sin(x / 17));
    for (let y = far; y < H; y++) set(x, y, '#1a2a5c');
    const top = hillY(x);
    for (let y = top; y < H; y++) set(x, y, y - top < 2 ? '#1d3160' : '#132147');
  }
  // tree crowns along the ridge
  for (let n = 0; n < 160; n++) {
    const x = Math.floor(rnd() * W), top = hillY(x), r = 2 + Math.floor(rnd() * 3);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) set(x + i, top + 1 + j, j < 0 && i < 0 ? '#1b2d5c' : '#10203f');
  }
}

// ---------- churches (floodlit) ----------
const YEL = '#f2cb6b', YEL_S = '#c99a46', YEL_D = '#9b7334', WHITE = '#fff2d2', WHITE_S = '#d9c9a6';
const TEAL = '#5c9a8c', TEAL_S = '#3b6d66', TEAL_D = '#2a4f4c', DARK = '#2b2030', ROOF = '#7a3b2c';

function onion(cx, top, w) {
  // dome, lantern, small bulb and cross, from bottom (top) up
  const rows = [[w - 2], [w], [w + 2], [w + 2], [w + 2], [w + 2], [w], [w - 2], [w - 4], [w - 6], [3], [3]];
  rows.forEach(([rw], i) => {
    const y = top - 1 - i, x = cx - Math.floor(rw / 2);
    for (let k = 0; k < rw; k++) set(x + k, y, k < rw * 0.35 ? TEAL : k > rw * 0.75 ? TEAL_D : TEAL_S);
  });
  const lt = top - 13;
  rect(cx - 2, lt - 4, 4, 4, YEL); set(cx - 1, lt - 3, DARK); set(cx, lt - 3, DARK);
  rect(cx - 2, lt - 6, 4, 2, TEAL); rect(cx - 1, lt - 7, 2, 1, TEAL_S);
  rect(cx, lt - 11, 1, 4, '#ffe6a0'); rect(cx - 1, lt - 10, 3, 1, '#ffe6a0');
}

function tower(x, base, w, h, stages) {
  rect(x, base - h, w, h, YEL);
  rect(x + w - 2, base - h, 2, h, YEL_S);
  rect(x, base - h, 1, h, WHITE_S);
  const stageH = Math.floor(h / stages);
  for (let s = 0; s < stages; s++) {
    const y = base - h + s * stageH;
    rect(x - 1, y, w + 2, 1, WHITE);
    const cx = x + Math.floor(w / 2);
    if (s === 0) { rect(cx - 1, y + 3, 2, 4, DARK); }
    else if (s === 1) { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5) set(cx + i - (w % 2 ? 0 : 0), y + 5 + j, j * j + i * i <= 1 ? DARK : WHITE); }
    else rect(cx - 1, y + 3, 2, 5, DARK);
  }
  rect(x - 1, base - h - 2, w + 2, 2, WHITE);
  onion(x + Math.floor(w / 2), base - h - 2, w + 2);
}

function gartlberg(cx, base) {
  // floodlight halo on the hill
  for (let y = base - 78; y < base - 4; y++) for (let x = cx - 44; x < cx + 44; x++) {
    const d = ((x - cx) / 44) ** 2 + ((y - base + 20) / 50) ** 2;
    if (d < 1 && dither(x, y, (1 - d) * 0.35)) set(x, y, '#3a4d86');
  }
  // nave going back on the right with a red roof
  rect(cx + 6, base - 26, 30, 26, YEL_S);
  for (let i = 0; i < 30; i++) rect(cx + 6 + i, base - 33 + Math.floor(Math.abs(i - 15) / 3), 1, 7 - Math.floor(Math.abs(i - 15) / 3), ROOF);
  for (let k = 0; k < 4; k++) { rect(cx + 11 + k * 6, base - 19, 2, 5, DARK); }
  for (let k = 0; k < 4; k++) rect(cx + 9 + k * 6, base - 26, 1, 26, YEL_D);
  // west facade between the towers, with gable
  rect(cx - 10, base - 34, 20, 34, YEL);
  for (let i = 0; i < 20; i++) rect(cx - 10 + i, base - 40 + Math.floor(Math.abs(i - 10) / 1.7), 1, 6 - Math.floor(Math.abs(i - 10) / 1.7), YEL);
  rect(cx - 10, base - 35, 20, 1, WHITE);
  rect(cx - 3, base - 12, 6, 12, DARK); rect(cx - 2, base - 13, 4, 1, DARK); // portal
  for (const ox of [-6, 5]) rect(cx + ox, base - 27, 1, 6, DARK);
  rect(cx - 1, base - 31, 2, 2, DARK); // oculus
  // two towers in front
  tower(cx - 22, base, 12, 58, 3);
  tower(cx + 10, base, 12, 58, 3);
  // trees on the Gartlberg in front of the church base
  for (let n = 0; n < 26; n++) {
    const x = cx - 40 + Math.floor(rnd() * 82), r = 2 + Math.floor(rnd() * 3), y = base - 1 + Math.floor(rnd() * 4);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) set(x + i, y + j, j < 0 && i < 0 ? '#1b2d5c' : '#10203f');
  }
}

function parishTower(x, base) {
  tower(x, base, 9, 64, 4);
}

// ---------- the Stadtplatz: one window per day ----------
const FACADES = ['#e9c66d', '#9fc8b2', '#d9794d', '#e8b4a8', '#efe1b9', '#a9c3d6', '#e0a45a', '#c9d79a'];
const NIGHT = '#1b2550';
const LEVEL = { NONE: '#1a2142', FIRST_QUARTILE: '#8a6526', SECOND_QUARTILE: '#d08f2f', THIRD_QUARTILE: '#f6c259', FOURTH_QUARTILE: '#fff0bb' };

function stadtplatz(days, lamps) {
  const ground = 252, arcade = 14, storey = 11, storeys = 3;
  const facadeBottom = ground - arcade, facadeTop = facadeBottom - storeys * storey;
  const cols = Math.ceil(days.length / 3);
  const houses = [];
  for (let c = 0; c < cols;) { const n = Math.min(cols - c, 3 + Math.floor(rnd() * 4)); houses.push([c, n]); c += n; }
  const colW = 4;
  const totalW = houses.reduce((s, [, n]) => s + n * colW + 2, 0) - 1;
  let x = Math.round((W - totalW) / 2);
  const light = (px_, py) => {
    let best = 0;
    for (const lx of lamps) { const d = Math.hypot(px_ - lx, (py - ground) * 1.6); best = Math.max(best, 1 - d / 70); }
    return Math.max(0, best);
  };
  const flick = [], glow = [];
  let prev = -1;
  houses.forEach(([c0, n], hi) => {
    let fi; do { fi = Math.floor(rnd() * FACADES.length); } while (fi === prev); prev = fi;
    const base = FACADES[fi], w = n * colW + 1;
    const tones = [mix(base, NIGHT, 0.72), mix(base, NIGHT, 0.55), mix(base, NIGHT, 0.36), mix(base, NIGHT, 0.2)];
    const attic = 4 + Math.floor(rnd() * 4), top = facadeTop - attic;
    // facade, lit from the lamps below
    for (let yy = top; yy < ground; yy++) for (let xx = x; xx < x + w; xx++) {
      set(xx, yy, tones[Math.min(3, Math.floor(light(xx, yy) * 3.6))]);
    }
    // Inn-Salzach top: straight parapet, some with a curved centre
    const cornice = mix('#fff2d2', NIGHT, 0.5);
    rect(x - 1, top, w + 2, 1, cornice);
    if (rnd() < 0.45) {
      const cw = Math.min(w - 4, 12), cx0 = x + Math.floor((w - cw) / 2);
      for (let i = 0; i < cw; i++) { const hgt = Math.round(4 * Math.sin((i + 0.5) / cw * Math.PI)); rect(cx0 + i, top - hgt, 1, hgt, tones[0]); set(cx0 + i, top - hgt, cornice); }
    }
    for (let s = 0; s <= storeys; s++) rect(x, facadeTop + s * storey - 1, w, 1, mix('#fff2d2', NIGHT, 0.62));
    // windows: day i of the year sits in column floor(i/3), storey i%3
    for (let k = 0; k < n; k++) for (let s = 0; s < storeys; s++) {
      const idx = (c0 + k) * 3 + s, day = days[idx];
      const wx = x + 2 + k * colW, wy = facadeTop + s * storey + 2;
      rect(wx - 1, wy - 1, 4, 7, mix('#fff2d2', NIGHT, 0.6)); // frame
      if (!day) { rect(wx, wy, 2, 5, '#161c38'); continue; }
      const c = LEVEL[day.contributionLevel] || LEVEL.NONE;
      rect(wx, wy, 2, 5, c);
      if (day.contributionLevel !== 'NONE') set(wx, wy + 2, mix(c, '#000000', 0.25)); // mullion
      if (day.contributionLevel === 'FOURTH_QUARTILE') glow.push([wx - 1, wy - 1, 4, 7]);
      if (day.contributionLevel !== 'NONE' && rnd() < 0.05) flick.push([wx, wy, 2, 5]);
    }
    // arcades on the ground floor; some shops still lit
    for (let ax = x + 1; ax + 5 <= x + w - 1; ax += 7) {
      const shop = rnd() < 0.4 ? '#c98a3a' : '#0f1430';
      rect(ax, facadeBottom + 4, 5, arcade - 4, shop);
      rect(ax + 1, facadeBottom + 3, 3, 1, shop);
    }
    x += w + 1;
  });
  return { flick, glow, ground };
}

function square(ground, lamps, total) {
  for (let y = ground; y < H; y++) for (let x = 0; x < W; x++) {
    let l = 0; for (const lx of lamps) l = Math.max(l, 1 - Math.hypot((x - lx) / 34, (y - ground) / 9));
    const stone = ((x >> 1) + (y & 1 ? 1 : 0)) % 3 === 0;
    set(x, y, dither(x, y, l) ? (stone ? '#4a3d3a' : '#3b3238') : (stone ? '#151a33' : '#11152c'));
  }
  for (const lx of lamps) {
    rect(lx, ground - 22, 1, 22, '#0b0f22');
    rect(lx - 1, ground - 25, 3, 3, '#ffe3a1');
    set(lx, ground - 26, '#0b0f22');
  }
  const label = `${total.toLocaleString('en-US')} contributions in the last year`;
  const lw = textWidth(label), lx = Math.round((W - lw) / 2), ly = H - 10;
  rect(lx - 4, ly - 3, lw + 8, 11, '#0b0f22');
  text(label, lx, ly, '#9fb0ff');
}

// ---------- link buttons ----------
function button(label, accent) {
  const w = textWidth(label) + 14, h = 11, buf = new Array(w * h).fill(null);
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = c; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if ((x === 0 || x === w - 1) && (y === 0 || y === h - 1)) continue;
    const edge = x === 0 || x === w - 1 || y === 0 || y === h - 1;
    put(x, y, edge ? '#2a3a9a' : y < 5 ? '#141e5e' : '#101850');
  }
  put(4, 5, accent); put(5, 4, accent); put(5, 5, accent); put(5, 6, accent); put(6, 5, accent);
  text(label, 10, 3, '#e6ebff', put);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${paths(buf, w)}</svg>\n`;
}

// ---------- compose ----------
const cal = await calendar();
const days = cal.weeks.flatMap(w => w.contributionDays);
const lamps = [44, 128, 212, 296, 380, 464, 548];

sky(200);
moon(540, 30, 10);
const nameBox = heroName('Elias', 9, 236, 30);
const starGroups = stars([nameBox, [526, 16, 556, 44], [420, 50, 524, 190]], 150);
hills();
gartlberg(470, hillY(470) + 8);
parishTower(96, 214);
const { flick, glow, ground } = stadtplatz(days, lamps);
square(ground, lamps, cal.totalContributions);

const css = `
@keyframes tw{0%,100%{opacity:1}50%{opacity:.15}}
@keyframes fl{0%,100%{opacity:1}40%{opacity:.35}45%{opacity:1}70%{opacity:.6}}
@keyframes sh{0%{transform:translate(0,0);opacity:0}2%{opacity:1}12%{transform:translate(170px,48px);opacity:0}100%{opacity:0}}
.t0{animation:tw 4.2s ease-in-out infinite}.t1{animation:tw 5.6s ease-in-out 1.2s infinite}
.t2{animation:tw 3.4s ease-in-out 2.1s infinite}.t3{animation:tw 6.8s ease-in-out .6s infinite}
.f{animation:fl 7s steps(1) infinite}.s{animation:sh 11s linear 2s infinite;opacity:0}
@media (prefers-reduced-motion:reduce){.t0,.t1,.t2,.t3,.f,.s{animation:none}.s{opacity:0}}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges" role="img" aria-label="Elias. The Stadtplatz of Pfarrkirchen at night with the Gartlberg church; every window is a day I shipped code in the last year.">
<style>${css}</style>
<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="8"/></clipPath></defs>
<g clip-path="url(#c)">
${paths(px, W)}
${starGroups.map((g, i) => `<g class="t${i}">${dots(g, i % 2 ? '#dfe6ff' : '#ffffff')}</g>`).join('')}
<g opacity=".3">${dots(glow, '#ffd27a')}</g>
<g class="f">${dots(flick, '#1a2142')}</g>
<g class="s">${dots([[40, 18, 3, 1], [37, 17, 3, 1], [34, 16, 2, 1]], '#ffffff')}${dots([[30, 15, 3, 1], [26, 14, 3, 1]], '#9fb0ff')}</g>
</g>
</svg>
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('scene.svg', OUT), svg);
writeFileSync(new URL('btn-x.svg', OUT), button('x  @eliascnrd', '#ffffff'));
writeFileSync(new URL('btn-instagram.svg', OUT), button('instagram', '#ff7ab8'));
writeFileSync(new URL('btn-linkedin.svg', OUT), button('linkedin', '#6aa6ff'));
writeFileSync(new URL('btn-website.svg', OUT), button('eliasconrad.eu', '#9fb0ff'));
writeFileSync(new URL('btn-apps.svg', OUT), button('my apps', '#ffd27a'));
console.log(`scene.svg: ${cal.totalContributions} contributions, ${days.length} days, ${(svg.length / 1024).toFixed(0)} KB`);
