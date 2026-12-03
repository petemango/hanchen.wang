// Builds the site from src/ into the repo root, which GitHub Pages serves.
// Everything a page needs to paint is inlined (styles, flight map, avatar), fonts are
// self-hosted and cut down to the characters the site uses, and links to the other
// pages are prerendered on hover so clicks feel instant.
//
//   npm install && npm run build

import fs from 'node:fs';
import path from 'node:path';
import subsetFont from 'subset-font';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(ROOT, 'src');
const PAGES = ['index.html', 'travels/index.html', 'climbing/index.html', '404.html'];
// GoatCounter site code; visits are counted on its dashboard, never shown on the site
const GOATCOUNTER = 'hanchenwang';

const read = p => fs.readFileSync(path.join(SRC, p), 'utf8');
const write = (p, data) => {
  fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, p), data);
};

// ---------- fonts ----------
const pageText = PAGES.map(read).join(' ')
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&middot;/g, '·');
let ascii = '';
for (let c = 0x20; c < 0x7f; c++) ascii += String.fromCharCode(c);
const chars = [...new Set(ascii + '’‘“”–—…·×é' + pageText)].join('');

const fonts = [
  ['geist', { wght: { min: 400, max: 600, default: 400 } }],
  ['geist-mono', { wght: { min: 400, max: 500, default: 400 } }],
];
for (const [name, axes] of fonts) {
  const out = await subsetFont(fs.readFileSync(path.join(SRC, 'fonts', `${name}.woff2`)), chars, {
    targetFormat: 'woff2',
    variationAxes: axes,
  });
  write(`assets/fonts/${name}.woff2`, out);
  console.log(`font ${name}: ${out.length} bytes`);
}

// ---------- flight map ----------
// Douglas-Peucker on a polyline of [x, y] points
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > eps) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const num = v => {
  const s = (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
  return s.replace(/^(-?)0\./, '$1.');
};
// relative path data, coordinates to 0.1 px
function toPath(pts, close) {
  let d = `M${num(pts[0][0])} ${num(pts[0][1])}l`;
  let [px, py] = [Math.round(pts[0][0] * 10) / 10, Math.round(pts[0][1] * 10) / 10];
  const parts = [];
  for (let i = 1; i < pts.length; i++) {
    const x = Math.round(pts[i][0] * 10) / 10, y = Math.round(pts[i][1] * 10) / 10;
    parts.push(num(x - px), num(y - py));
    px = x; py = y;
  }
  d += parts.join(' ').replace(/ -/g, '-');
  return d + (close ? 'z' : '');
}
const parsePoly = d => d.split(/(?=M)/).map(sub =>
  [...sub.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(m => [+m[1], +m[2]]));

function buildMap() {
  const svg = read('flights-map.svg');
  const [W, H] = [960, 285];
  // land: drop rings outside the frame or too small to see, then simplify
  const landD = svg.match(/<path d="([^"]*)" fill="#E8E9ED"/)[1];
  const rings = parsePoly(landD)
    .filter(r => r.length > 2 && r.some(([x, y]) => x > -2 && x < W + 2 && y > -2 && y < H + 2))
    .map(r => simplify(r, 0.45))
    .filter(r => {
      const xs = r.map(p => p[0]), ys = r.map(p => p[1]);
      return r.length > 2 && (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) > 1.2;
    });
  const land = rings.map(r => toPath(r, true)).join('');
  // flight arcs keep their opacity; strokes stay the same on-screen width at any size
  const arcs = [...svg.matchAll(/<path d="([^"]*)" stroke-opacity="([\d.]+)"\/>/g)]
    .map(([, d, o]) => `<path d="${toPath(simplify(parsePoly(d)[0], 0.15), false)}" stroke-opacity="${o}"/>`).join('');
  // airports: zero-length round-capped lines, so a dot keeps its pixel size when the map scales
  const dots = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)]
    .map(([, x, y]) => `M${num(+x)} ${num(+y)}h0`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of Peter’s flights in 2025 and 2026">` +
    `<path class="land" d="${land}"/><g class="arcs">${arcs}</g>` +
    `<path class="halo" d="${dots}"/><path class="dot" d="${dots}"/></svg>`;
}

// ---------- styles ----------
const fontCss = `
@font-face{font-family:"Geist";src:url(/assets/fonts/geist.woff2) format("woff2");font-weight:400 600;font-display:swap}
@font-face{font-family:"Geist Mono";src:url(/assets/fonts/geist-mono.woff2) format("woff2");font-weight:400 500;font-display:swap}
@font-face{font-family:"Geist Fallback";src:local("Arial");size-adjust:105.85%;ascent-override:94.94%;descent-override:27.87%;line-gap-override:0%}
@view-transition{navigation:auto}
@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}
`;
const minifyCss = css => css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{}:;,>])\s*/g, '$1')
  .replace(/;}/g, '}')
  .trim();
const css = minifyCss(fontCss + read('style.css'));

// ---------- scripts ----------
// Prerender other pages of the site when a link is hovered or pressed (Chrome), so they open instantly.
const speculation = `<script type="speculationrules">{"prerender":[{"where":{"href_matches":"/*"},"eagerness":"moderate"}]}</script>`;
// One visit beacon after the page is idle, only once a prerendered page is really shown,
// and never for headless browsers or crawlers. Opening the site with #ignore-me stops counting
// visits from that browser; #count-me turns it back on.
const beacon = `<script>(()=>{const h=location.hash;h==="#ignore-me"?localStorage.setItem("skipgc","t"):h==="#count-me"&&localStorage.removeItem("skipgc");const go=()=>{const n=navigator;if(n.webdriver||/bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(n.userAgent)||localStorage.getItem("skipgc")==="t")return;const q=new URLSearchParams({p:location.pathname,t:document.title,r:document.referrer,s:screen.width+","+screen.height+","+(devicePixelRatio||1),rnd:Math.random().toString(36).slice(2)});const u="https://${GOATCOUNTER}.goatcounter.com/count?"+q;n.sendBeacon?n.sendBeacon(u):fetch(u,{method:"POST",keepalive:true,mode:"no-cors"})};const idle=()=>(self.requestIdleCallback||setTimeout)(go,{timeout:3000});const ready=()=>document.readyState==="complete"?idle():addEventListener("load",idle,{once:true});document.prerendering?document.addEventListener("prerenderingchange",ready,{once:true}):ready()})()</script>`;

// ---------- pages ----------
const avatar = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(SRC, 'avatar-96.jpg')).toString('base64');
const head = [
  '<link rel="preload" href="/assets/fonts/geist.woff2" as="font" type="font/woff2" crossorigin>',
  '<link rel="preload" href="/assets/fonts/geist-mono.woff2" as="font" type="font/woff2" crossorigin>',
  `<style>${css}</style>`,
].join('');
const map = buildMap();

const minifyHtml = html => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/>\s+</g, '><')
  .replace(/\s{2,}/g, ' ')
  .trim();

for (const page of PAGES) {
  let html = read(page);
  html = html
    .replace(/\s*<link rel="preconnect"[^>]*>/g, '')
    .replace(/\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '')
    .replace(/\s*<link rel="manifest"[^>]*>/g, '')
    .replace(/<link rel="stylesheet" href="[^"]*style\.css">/, head)
    .replace(/src="assets\/avatar\.jpg"/, `src="${avatar}"`)
    .replace(/<picture>[\s\S]*?<\/picture>/, map);
  if (page !== '404.html') html = html.replace('</body>', `${speculation}${beacon}</body>`);
  if (html.includes('style.css') || html.includes('fonts.googleapis')) throw new Error(`${page}: leftover asset link`);
  html = minifyHtml(html);
  write(page, html);
  console.log(`page ${page}: ${Buffer.byteLength(html)} bytes`);
}
