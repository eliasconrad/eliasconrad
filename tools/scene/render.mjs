// Renders the profile hero: Pfarrkirchen at night, seen from the Rott meadows, with the
// floodlit Wallfahrtskirche on the Gartlberg. The landscape is a real panorama photo
// (tools/scene/landscape.png, see REFERENCES.md) turned into night pixels. Every light in
// the town is one day of my last year on GitHub: dark when I shipped nothing, brighter the
// more I shipped.
// Usage: GITHUB_TOKEN=... node tools/scene/render.mjs   (writes assets/scene.svg + buttons)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';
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

// ---------- PNG in / out ----------
function readPNG(file) {
  const b = readFileSync(file); let o = 8, w, h, ct, idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12]) throw new Error('need 8-bit, non-interlaced PNG'); }
    if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const bpp = { 2: 3, 6: 4 }[ct]; if (!bpp) throw new Error(`PNG color type ${ct} not supported`);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      line[i] = (line[i] + [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]) & 255;
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) out[(y * w + x) * 4 + k] = k < bpp ? line[x * bpp + k] : 255;
    prev = line;
  }
  return { w, h, data: out };
}
function writePNG(rgb, w, h) {
  const chunk = (type, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(type), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = y ? 2 : 0; for (let i = 0; i < w * 3; i++) raw[y * (w * 3 + 1) + 1 + i] = (rgb[y * w * 3 + i] - (y ? rgb[(y - 1) * w * 3 + i] : 0)) & 255; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- the panorama at night ----------
const NIGHT = ['#04071a', '#070b21', '#0a1029', '#0e1532', '#121b3c', '#172246', '#1d2a52', '#24335f', '#2c3d6c', '#36487a', '#425489', '#506197', '#606ea3', '#7480b2'];
const LEAF = ['#050d18', '#08131f', '#0c1a27', '#112230', '#172b39'];
const ROOF = ['#1c1426', '#281b30', '#36233a', '#452c44'];
const PAL = [...NIGHT, ...LEAF, ...ROOF].map(hex);
function quantize(c, x, y) {
  let a = 0, b = 0, da = 1e9, db = 1e9;
  for (let i = 0; i < PAL.length; i++) {
    const d = (PAL[i][0] - c[0]) ** 2 + (PAL[i][1] - c[1]) ** 2 + (PAL[i][2] - c[2]) ** 2;
    if (d < da) { db = da; b = a; da = d; a = i; } else if (d < db) { db = d; b = i; }
  }
  const t = Math.sqrt(da) / (Math.sqrt(da) + Math.sqrt(db) + 1e-6);
  return toHex(PAL[dither(x, y, t) ? b : a]);
}
const lum = (r, g, b) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
const isLeaf = (r, g, b) => g > r + 6 && g >= b - 6;

function landscape(LY) {
  const { w, h, data } = readPNG(new URL('landscape.png', import.meta.url));
  if (w !== W) throw new Error(`landscape.png must be ${W} px wide`);
  const src = (x, y) => data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4);
  const top = new Array(W).fill(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    const [r, g, b, a] = src(x, y);
    if (a < 128) continue;
    top[x] = Math.min(top[x], y);
    const L = lum(r, g, b), leaf = isLeaf(r, g, b), roof = r > g + 45 && r > b + 35;
    const moonlit = 0.03 + 0.85 * L ** 1.9 + 0.08 * (1 - (y / h));
    const base = hex(mix('#05081c', '#7a86b6', Math.min(1, moonlit)));
    const tint = leaf ? [-6, 2, -2] : roof ? [10, -6, -4] : [0, 0, 0];
    set(x, LY + y, quantize(base.map((v, i) => v + tint[i] * (0.6 + L)), x, LY + y));
  }
  return { src, top, h };
}

// The Wallfahrtskirche on the Gartlberg, floodlit, drawn where it stands in the photo:
// two slim towers with onion domes on the left, the long red-roofed nave to the right.
function gartlberg(x, base) {
  const W1 = '#fff2d2', Y1 = '#f2cb6b', Y2 = '#c99a46', DOME = '#3b6d66', DOME_L = '#5c9a8c', ROOF = '#b5573a', ROOF_D = '#8a3f2e';
  rect(x + 5, base - 9, 22, 9, Y1); rect(x + 5, base - 9, 22, 1, W1);
  for (let i = 0; i < 4; i++) rect(x + 9 + i * 5, base - 6, 1, 2, '#7a5a2a');
  for (let j = 0; j < 4; j++) rect(x + 4 + j, base - 13 + j, 24 - j * 2, 1, j ? ROOF : ROOF_D);
  for (const tx of [x, x + 5]) {
    rect(tx, base - 22, 4, 22, Y1); rect(tx, base - 22, 1, 22, W1); rect(tx + 3, base - 22, 1, 22, Y2);
    rect(tx + 1, base - 17, 2, 3, '#5a3f22');
    rect(tx, base - 24, 4, 2, DOME); rect(tx + 1, base - 26, 2, 2, DOME); set(tx + 1, base - 25, DOME_L);
    set(tx + 1, base - 27, Y1); set(tx + 1, base - 28, W1); set(tx + 1, base - 29, W1); set(tx, base - 28, W1); set(tx + 2, base - 28, W1);
  }
  return [x - 2, base - 30, x + 28, base + 1];
}
function halo(cx, cy, R) {
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 1.5) / R;
    if (d >= 1 || x < 0 || y < 0 || x >= W || y >= H) continue;
    const c = px[y * W + x];
    if (c && dither(x, y, (1 - d) ** 1.6)) px[y * W + x] = mix(c, '#e3bd72', 0.1 + 0.25 * (1 - d));
  }
}

// One light per day, scattered over the houses of the town.
const LEVEL = { FIRST_QUARTILE: '#9a6c2a', SECOND_QUARTILE: '#d99a3a', THIRD_QUARTILE: '#f8cc6a', FOURTH_QUARTILE: '#fff3c4' };
function townLights(L0, days, avoid) {
  const { src, top, h } = L0, cand = [];
  for (let y = 0; y < h - 22; y++) for (let x = 2; x < W - 2; x++) {
    const [r, g, b, a] = src(x, y);
    if (a < 128 || y < top[x] + 3 || isLeaf(r, g, b) || lum(r, g, b) < 0.5) continue;
    if (LY + y > 248 || avoid.some(bx => inBox(x, LY + y, bx))) continue;
    cand.push([x, LY + y]);
  }
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
  const taken = new Set(), spots = [];
  for (const [x, y] of cand) {
    if (spots.length === days.length) break;
    let free = true;
    for (let j = -1; j <= 1 && free; j++) for (let i = -2; i <= 2; i++) if (taken.has((y + j) * W + x + i)) { free = false; break; }
    if (!free) continue;
    taken.add(y * W + x); spots.push([x, y]);
  }
  if (spots.length < days.length) throw new Error(`only ${spots.length} light spots for ${days.length} days`);
  const flick = [], glow = [];
  days.forEach((d, i) => {
    const c = LEVEL[d.contributionLevel], [x, y] = spots[i];
    if (!c) return;
    rect(x, y, 2, 1, c);
    if (d.contributionLevel !== 'FIRST_QUARTILE') glow.push([x - 1, y], [x + 2, y], [x, y - 1, 2, 1], [x, y + 1, 2, 1]);
    if (rnd() < 0.06) flick.push([x, y, 2, 1]);
  });
  return { flick, glow };
}

function label(total) {
  const s = `${total.toLocaleString('en-US')} contributions in the last year`;
  const lw = textWidth(s), lx = Math.round((W - lw) / 2), ly = H - 10;
  rect(lx - 4, ly - 3, lw + 8, 11, '#060a1c');
  text(s, lx, ly, '#9fb0ff');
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
const LY = H - 234 + 14;

sky(185); rect(0, 185, W, H - 185, SKY[SKY.length - 1]);
moon(540, 30, 10);
const nameBox = heroName('Elias', 9, 236, 30);
const starGroups = stars([nameBox, [526, 16, 556, 44], [250, 120, 340, 190]], 140);
const land = landscape(LY);
halo(295, 168, 34);
const church = gartlberg(281, 184);
const { flick, glow } = townLights(land, days, [church]);
label(cal.totalContributions);

const S = 3, rgb = Buffer.alloc(W * S * H * S * 3);
for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) {
  const c = hex(px[Math.floor(y / S) * W + Math.floor(x / S)] || '#000000');
  rgb.set(c, (y * W * S + x) * 3);
}
const png = writePNG(rgb, W * S, H * S).toString('base64');

const css = `
@keyframes tw{0%,100%{opacity:1}50%{opacity:.15}}
@keyframes fl{0%,100%{opacity:1}40%{opacity:.35}45%{opacity:1}70%{opacity:.6}}
@keyframes sh{0%{transform:translate(0,0);opacity:0}2%{opacity:1}12%{transform:translate(170px,48px);opacity:0}100%{opacity:0}}
.t0{animation:tw 4.2s ease-in-out infinite}.t1{animation:tw 5.6s ease-in-out 1.2s infinite}
.t2{animation:tw 3.4s ease-in-out 2.1s infinite}.t3{animation:tw 6.8s ease-in-out .6s infinite}
.f{animation:fl 7s steps(1) infinite}.s{animation:sh 11s linear 2s infinite;opacity:0}
@media (prefers-reduced-motion:reduce){.t0,.t1,.t2,.t3,.f,.s{animation:none}.s{opacity:0}}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges" role="img" aria-label="Elias. Pfarrkirchen at night, seen from the Rott meadows, with the floodlit Gartlberg church; every light in the town is a day I shipped code in the last year.">
<style>${css}</style>
<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="8"/></clipPath></defs>
<g clip-path="url(#c)">
<image width="${W}" height="${H}" href="data:image/png;base64,${png}"/>
${starGroups.map((g, i) => `<g class="t${i}">${dots(g, i % 2 ? '#dfe6ff' : '#ffffff')}</g>`).join('')}
<g opacity=".3">${dots(glow, '#ffd27a')}</g>
<g class="f">${dots(flick, '#0e1532')}</g>
<g class="s">${dots([[40, 18, 3, 1], [37, 17, 3, 1], [34, 16, 2, 1]], '#ffffff')}${dots([[30, 15, 3, 1], [26, 14, 3, 1]], '#9fb0ff')}</g>
</g>
</svg>
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('scene.svg', OUT), svg);
writeFileSync(new URL('btn-x.svg', OUT), button('x  @eliascnrd', '#ffffff'));
writeFileSync(new URL('btn-linkedin.svg', OUT), button('linkedin', '#6aa6ff'));
writeFileSync(new URL('btn-website.svg', OUT), button('eliasconrad.eu', '#9fb0ff'));
writeFileSync(new URL('btn-apps.svg', OUT), button('my apps', '#ffd27a'));
console.log(`scene.svg: ${cal.totalContributions} contributions, ${days.length} days, ${(svg.length / 1024).toFixed(0)} KB`);
