// Renders the profile hero: Pfarrkirchen at night. Every day of the last year is a window
// in the town; the brighter the window, the more I shipped that day.
// Usage: GITHUB_TOKEN=... node tools/scene/render.mjs   (writes assets/scene.svg + buttons)
import { writeFileSync, mkdirSync } from 'node:fs';
import { FONT, HERO } from './font.mjs';

const W = 424, H = 222, LOGIN = 'eliasconrad';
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

// ---------- tiny pixel canvas ----------
const px = new Array(W * H).fill(null);
const set = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H && c) px[y * W + x] = c; };
const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
const get = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? px[y * W + x] : null);

let seed = 20261230;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);

// Runs of one colour per row become one path per colour.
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

// ---------- sky ----------
const SKY = ['#050817', '#070b22', '#0a1030', '#0d1640', '#111d55', '#16256c', '#1c2f86', '#243ba2', '#2f4bc0'];
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
function sky() {
  const top = 0, bottom = 150;
  for (let y = top; y < bottom; y++) {
    const t = ((y - top) / (bottom - top)) * (SKY.length - 1);
    const i = Math.floor(t), f = Math.min(1, Math.max(0, (t - Math.floor(t) - 0.3) / 0.4));
    for (let x = 0; x < W; x++) {
      const pick = f * 16 > BAYER[y & 3][x & 3] ? SKY[Math.min(i + 1, SKY.length - 1)] : SKY[i];
      set(x, y, pick);
    }
  }
}

// ---------- moon, stars ----------
function moon(cx, cy, r) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const inside = x * x + y * y <= r * r;
    const bite = (x - 5) * (x - 5) + (y + 3) * (y + 3) <= (r - 1) * (r - 1);
    if (inside && !bite) set(cx + x, cy + y, x + y < -4 ? '#fffbe8' : '#f3e3a6');
  }
  // soft halo
  for (let y = -r - 5; y <= r + 5; y++) for (let x = -r - 5; x <= r + 5; x++) {
    const d = Math.sqrt(x * x + y * y);
    if (d > r + 2 && d < r + 4 && ((x * 3 + y) % 4) === 0 && !get(cx + x, cy + y)?.startsWith('#f')) set(cx + x, cy + y, '#2a3fae');
  }
}

function inBox(x, y, b) { return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]; }
function stars(avoid) {
  const groups = [[], [], [], []];
  for (let n = 0; n < 95; n++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * 118);
    if (avoid.some(b => inBox(x, y, b))) continue;
    const g = n % 4, big = rnd() < 0.12;
    if (big) groups[g].push([x, y - 1], [x - 1, y], [x, y], [x + 1, y], [x, y + 1]);
    else groups[g].push([x, y]);
  }
  return groups;
}

// ---------- name ----------
function heroName(text, scale, y) {
  const glyphs = [...text].map(ch => HERO[ch]);
  const width = glyphs.reduce((s, g) => s + g[0].length, 0) + glyphs.length - 1;
  let x = Math.round((W - width * scale) / 2);
  const box = [x - 4, y - 4, x + width * scale + 4, y + 7 * scale + 6];
  for (const g of glyphs) {
    for (let r = 0; r < 7; r++) for (let c = 0; c < g[r].length; c++) {
      if (g[r][c] !== '#') continue;
      const bx = x + c * scale, by = y + r * scale;
      rect(bx + 2, by + 3, scale, scale, '#0b1347'); // drop shadow
    }
    x += (g[0].length + 1) * scale;
  }
  x = box[0] + 4;
  for (const g of glyphs) {
    for (let r = 0; r < 7; r++) for (let c = 0; c < g[r].length; c++) {
      if (g[r][c] !== '#') continue;
      const bx = x + c * scale, by = y + r * scale;
      for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
        const gy = (r * scale + j) / (7 * scale);
        let col = '#eef2ff';
        if (gy > 0.55) col = ((bx + i + by + j) & 1) ? '#c9d4ff' : '#eef2ff';
        if (gy > 0.8) col = ((bx + i + by + j) & 1) ? '#9fb2ff' : '#c9d4ff';
        set(bx + i, by + j, col);
      }
    }
    x += (g[0].length + 1) * scale;
  }
  return box;
}

// ---------- small pixel text ----------
function textWidth(s) { return [...s].reduce((w, ch) => w + (FONT[ch] ? FONT[ch][0].length + 1 : 4), 0) - 1; }
function text(s, x, y, c, put = set) {
  for (const ch of s) {
    const g = FONT[ch];
    if (!g) { x += 4; continue; }
    for (let r = 0; r < g.length; r++) for (let i = 0; i < g[r].length; i++) if (g[r][i] === '#') put(x + i, y + r, c);
    x += g[0].length + 1;
  }
}

// ---------- hills and the Gartlberg church ----------
function hills() {
  for (let x = 0; x < W; x++) {
    const back = Math.round(124 + 7 * Math.sin(x / 47) + 4 * Math.sin(x / 19 + 1.3) - 9 * Math.exp(-((x - 366) ** 2) / 1400));
    for (let y = back; y < H; y++) set(x, y, y === back ? '#22328f' : '#0f1850');
    const front = Math.round(146 + 4 * Math.sin(x / 31 + 2) + 3 * Math.sin(x / 13));
    for (let y = front; y < H; y++) set(x, y, y === front ? '#1a276f' : '#0b1240');
  }
}

function pines() {
  for (let n = 0; n < 26; n++) {
    const x = Math.floor(rnd() * W), y = Math.round(146 + 4 * Math.sin(x / 31 + 2) + 3 * Math.sin(x / 13));
    const h = 4 + Math.floor(rnd() * 4);
    for (let r = 0; r < h; r++) rect(x - Math.floor(r / 2), y - h + r, 1 + 2 * Math.floor(r / 2), 1, '#0a1138');
  }
}

function church(cx, base) {
  const wall = '#0c1446', lit = '#ffd27a', dim = '#a8792e';
  // nave
  rect(cx - 13, base - 16, 26, 16, wall);
  for (let i = 0; i < 26; i++) set(cx - 13 + i, base - 17 - Math.min(i, 25 - i) / 3, wall);
  rect(cx - 13, base - 21, 26, 5, wall);
  for (let k = 0; k < 5; k++) rect(cx - 9 + k * 4, base - 12, 2, 4, k === 2 ? lit : dim);
  // two towers with onion domes
  for (const tx of [cx - 20, cx + 14]) {
    rect(tx, base - 38, 7, 38, wall);
    rect(tx + 2, base - 32, 3, 4, lit);
    rect(tx + 2, base - 22, 3, 3, dim);
    const dome = [[2, 3], [1, 5], [0, 7], [0, 7], [1, 5], [2, 3], [3, 1], [3, 1], [3, 1]];
    dome.forEach(([o, w], i) => rect(tx + o, base - 39 - i, w, 1, wall));
    set(tx + 3, base - 49, '#f3e3a6'); // cross
    rect(tx + 2, base - 51, 3, 1, '#f3e3a6');
    set(tx + 3, base - 52, '#f3e3a6');
  }
}

// ---------- the town: one window per day ----------
const LEVEL = { NONE: '#141c55', FIRST_QUARTILE: '#7a5a1e', SECOND_QUARTILE: '#c58a2c', THIRD_QUARTILE: '#f2be55', FOURTH_QUARTILE: '#fff1bd' };
function town(weeks) {
  const x0 = Math.round((W - weeks.length * 7 + 1) / 2), base = 190, flick = [], glow = [], lit = [];
  weeks.forEach((week, w) => {
    const extra = [0, 0, 1, 1, 2, 3][Math.floor(rnd() * 6)];
    const top = base - 31 - extra * 4, x = x0 + w * 7;
    const body = w % 2 ? '#121b58' : '#0f174d';
    rect(x, top, 6, base - top, body);
    for (let f = 0; f < extra; f++) rect(x + 2, top + 3 + f * 4, 2, 2, rnd() < 0.15 ? '#3a3420' : '#0b1240');
    const roof = Math.floor(rnd() * 4);
    if (roof === 0) for (let r = 0; r < 3; r++) rect(x + r, top - 3 + r, 6 - 2 * r, 1, '#26368f');
    if (roof === 1) { rect(x, top - 1, 6, 1, '#26368f'); rect(x + 4, top - 4, 1, 3, '#26368f'); }
    if (roof === 2) for (let r = 0; r < 4; r++) rect(x + 2 - Math.min(r, 2) + 0, top - 4 + r, 2 + 2 * Math.min(r, 2), 1, '#26368f');
    if (roof === 3) rect(x, top - 1, 6, 1, '#16226a');
    const dataTop = base - 31;
    week.contributionDays.forEach(day => {
      const d = new Date(day.date + 'T00:00:00Z').getUTCDay();
      const wy = dataTop + 3 + d * 4, c = LEVEL[day.contributionLevel] || LEVEL.NONE;
      rect(x + 2, wy, 2, 2, c);
      if (day.contributionLevel !== 'NONE') lit.push([x + 2, wy, c]);
      if (day.contributionLevel === 'FOURTH_QUARTILE') glow.push([x + 1, wy - 1, 4, 4]);
      if (day.contributionLevel !== 'NONE' && rnd() < 0.06) flick.push([x + 2, wy, 2, 2]);
    });
  });
  return { flick, glow, lit, base };
}

function river(lit, base) {
  // The Rott: dark water with the lit windows mirrored and broken by small waves.
  const top = base + 1, bottom = base + 17;
  for (let y = top; y < bottom; y++) for (let x = 0; x < W; x++) set(x, y, y === top ? '#1a276f' : ((x + y) % 7 === 0 ? '#0c1446' : '#09103a'));
  for (const [x, y, c] of lit) {
    const ry = base + (base - y) - 1;
    if (ry <= top || ry >= bottom) continue;
    const shift = Math.round(Math.sin(ry * 1.7) * 1);
    if ((ry & 1) === 0) { set(x + shift, ry, c); set(x + 1 + shift, ry, c); }
    else set(x + shift + 1, ry, c);
  }
  for (let n = 0; n < 40; n++) { const x = Math.floor(rnd() * W), y = top + 2 + Math.floor(rnd() * 13); rect(x, y, 2 + Math.floor(rnd() * 3), 1, '#22328f'); }
  return bottom;
}

function ground(total, from) {
  for (let y = from; y < H; y++) for (let x = 0; x < W; x++) set(x, y, '#070b2a');
  const label = `${total.toLocaleString('en-US')} contributions in the last year`;
  text(label, Math.round((W - textWidth(label)) / 2), from + 3, '#8fa2ff');
}

// ---------- link buttons ----------
function button(label, accent) {
  const w = textWidth(label) + 14, h = 11, buf = new Array(w * h).fill(null);
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = c; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
    if (corner) continue;
    const edge = x === 0 || x === w - 1 || y === 0 || y === h - 1;
    put(x, y, edge ? '#2a3a9a' : y < 5 ? '#141e5e' : '#101850');
  }
  put(4, 5, accent); put(5, 4, accent); put(5, 5, accent); put(5, 6, accent); put(6, 5, accent);
  text(label, 10, 3, '#e6ebff', put);
  const s = 3;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * s}" height="${h * s}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${paths(buf, w)}</svg>\n`;
}

// ---------- compose ----------
const cal = await calendar();
sky();
moon(378, 30, 11);
const nameBox = heroName('Elias', 8, 24);
const starGroups = stars([nameBox, [358, 12, 400, 50], [338, 60, 394, 122]]);
hills();
pines();
church(366, 120);
const { flick, glow, lit, base } = town(cal.weeks);
ground(cal.totalContributions, river(lit, base));

const css = `
@keyframes tw{0%,100%{opacity:1}50%{opacity:.15}}
@keyframes fl{0%,100%{opacity:1}40%{opacity:.35}45%{opacity:1}70%{opacity:.6}}
@keyframes sh{0%{transform:translate(0,0);opacity:0}2%{opacity:1}12%{transform:translate(150px,52px);opacity:0}100%{opacity:0}}
.t0{animation:tw 4.2s ease-in-out infinite}.t1{animation:tw 5.6s ease-in-out 1.2s infinite}
.t2{animation:tw 3.4s ease-in-out 2.1s infinite}.t3{animation:tw 6.8s ease-in-out .6s infinite}
.f{animation:fl 7s steps(1) infinite}.s{animation:sh 11s linear 2s infinite;opacity:0}
@media (prefers-reduced-motion:reduce){.t0,.t1,.t2,.t3,.f,.s{animation:none}.s{opacity:0}}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 4}" height="${H * 4}" shape-rendering="crispEdges" role="img" aria-label="Elias. Pfarrkirchen at night; every lit window is a day I shipped code.">
<style>${css}</style>
<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="7"/></clipPath></defs>
<g clip-path="url(#c)">
${paths(px, W)}
${starGroups.map((g, i) => `<g class="t${i}">${dots(g, i % 2 ? '#dfe6ff' : '#ffffff')}</g>`).join('')}
<g opacity=".28">${dots(glow, '#ffd27a')}</g>
<g class="f">${dots(flick, '#0f174d')}</g>
<g class="s">${dots([[40, 18, 3, 1], [37, 17, 3, 1], [34, 16, 2, 1]], '#ffffff')}${dots([[30, 15, 3, 1], [26, 14, 3, 1]], '#7f93ff')}</g>
</g>
</svg>
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('scene.svg', OUT), svg);
writeFileSync(new URL('btn-x.svg', OUT), button('x  @eliascnrd', '#ffffff'));
writeFileSync(new URL('btn-instagram.svg', OUT), button('instagram', '#ff7ab8'));
writeFileSync(new URL('btn-website.svg', OUT), button('eliasconrad.eu', '#7f93ff'));
writeFileSync(new URL('btn-apps.svg', OUT), button('my apps', '#ffd27a'));
console.log(`scene.svg: ${cal.totalContributions} contributions, ${cal.weeks.length} weeks, ${(svg.length / 1024).toFixed(0)} KB`);
