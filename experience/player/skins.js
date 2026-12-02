// Wheel skins. The platform picks one for its whole site (embed `data-wheel-skin`).
// A skin is presentation only: prizes, chances and the drawn result never depend on it.
const TAU = Math.PI * 2;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => toHex(rgb(a).map((v, i) => v * (1 - t) + rgb(b)[i] * t));
const SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif';

// ---------- geometry ----------
function wedge(ctx, cx, cy, rIn, rOut, a0, a1, gap) {
  const go = gap / 2 / rOut, gi = rIn > 0 ? gap / 2 / rIn : 0;
  ctx.beginPath();
  ctx.arc(cx, cy, rOut, a0 + go, a1 - go);
  if (rIn > 0) ctx.arc(cx, cy, rIn, a1 - gi, a0 + gi, true); else ctx.lineTo(cx, cy);
  ctx.closePath();
}
// Rounded corners: fill an inset wedge and stroke it with a round join in the same paint.
function roundWedge(ctx, cx, cy, rIn, rOut, a0, a1, gap, rad, paint) {
  wedge(ctx, cx, cy, rIn ? rIn + rad : 0, rOut - rad, a0, a1, gap + rad * 2);
  ctx.fillStyle = paint; ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = rad * 2; ctx.strokeStyle = paint; ctx.stroke();
}

// ---------- colours ----------
// Cycle the skin's tones so that neighbours, including last and first, never share a colour.
export function sectorColors(items, {tones, jackpot, none}) {
  const out = [];
  items.forEach((item, i) => {
    if (item.kind === 'jackpot') return out.push(jackpot);
    if (item.kind === 'none') return out.push(none);
    let k = i % tones.length;
    const taken = [out[i - 1], i === items.length - 1 ? out[0] : null];
    for (let n = 0; n < tones.length && taken.includes(tones[k]); n++) k = (k + 1) % tones.length;
    out.push(tones[k]);
  });
  return out;
}

// ---------- labels ----------
function ellipsize(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}
// Split into at most two lines, as evenly as the words allow.
function twoLines(ctx, text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [text];
  let best = [text], bestW = ctx.measureText(text).width;
  for (let i = 1; i < words.length; i++) {
    const l = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(...l.map(x => ctx.measureText(x).width));
    if (w < bestW) { best = l; bestW = w; }
  }
  return best;
}
/**
 * Up to 12 sectors: text runs across the sector and is upright when that sector stops under
 * the pointer. More sectors: text runs along the radius. One font size for the whole wheel;
 * whatever still does not fit is shortened with an ellipsis (the result card shows it in full).
 */
export function layoutLabels(ctx, texts, {count, rText, rIn, rOut, base, min = 10, weight = 600, family = SANS}) {
  const a = TAU / count, radial = count > 12;
  const font = size => `${weight} ${size}px ${family}`;
  const maxW = radial ? (rOut - rIn) * 0.86 : 2 * rText * Math.sin(a / 2) * 0.9;
  const cap = radial ? Math.max(min, Math.floor(2 * ((rIn + rOut) / 2) * Math.sin(a / 2) * 0.8)) : base;
  let size = Math.min(base, cap);
  ctx.font = font(size);
  const split = texts.map(t => radial ? [t] : twoLines(ctx, t));
  const widest = Math.max(1, ...split.flat().map(l => ctx.measureText(l).width));
  if (widest > maxW) size = Math.max(min, Math.floor(size * maxW / widest));
  ctx.font = font(size);
  const lines = texts.map(t => (radial ? [t] : twoLines(ctx, t)).map(l => ellipsize(ctx, l, maxW)));
  return {size, font: font(size), lines, radial, maxW};
}
function drawLabels(ctx, cx, cy, items, o) {
  const n = items.length, a = TAU / n;
  const texts = items.map(i => String(i.label ?? i.title ?? ''));
  const L = layoutLabels(ctx, texts, {count: n, ...o});
  ctx.font = L.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  items.forEach((item, i) => {
    const phi = (i + 0.5) * a, col = o.colorOf(i);
    ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = col;
    if (o.glow) { ctx.shadowColor = col; ctx.shadowBlur = o.glow; }
    if (L.radial) {
      const flip = phi > Math.PI;
      ctx.rotate(flip ? phi + Math.PI / 2 : phi - Math.PI / 2);
      ctx.fillText(L.lines[i][0], (flip ? -1 : 1) * (o.rIn + o.rOut) / 2, 0);
    } else {
      ctx.rotate(phi);
      const ls = L.lines[i], h = L.size + 2;
      ls.forEach((l, j) => ctx.fillText(l, 0, -o.rText + (j - (ls.length - 1) / 2) * h));
    }
    ctx.restore();
  });
}

const spokes = (ctx, cx, cy, n, r0, r1, styleOf, lw, blur) => {
  for (let i = 0; i < n; i++) {
    const th = -Math.PI / 2 + i * TAU / n, st = styleOf(i);
    ctx.save(); ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.lineCap = 'round';
    if (blur) { ctx.shadowColor = st; ctx.shadowBlur = blur; }
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(th) * r0, cy + Math.sin(th) * r0);
    ctx.lineTo(cx + Math.cos(th) * r1, cy + Math.sin(th) * r1); ctx.stroke(); ctx.restore();
  }
};
const pin = (c, d) => `<svg width="34" height="48" viewBox="0 0 34 48" aria-hidden="true"><path d="M17 46c-3-8-8-14-8-20h16c0 6-5 12-8 20z" fill="${d}"/><circle cx="17" cy="15" r="13" fill="${c}"/><circle cx="17" cy="15" r="13" fill="none" stroke="rgba(0,0,0,.14)"/><circle cx="12.5" cy="10.5" r="3.4" fill="rgba(255,255,255,.4)"/></svg>`;

// ---------- skins ----------
const velvetPalette = {tones: ['#7b4150', '#94703f', '#4e6a55', '#5b4a76', '#37596b'], jackpot: '#d08a63', none: '#2b242c'};
const neonPalette = {tones: ['#2b0f2c', '#1d1233', '#24103a'], jackpot: '#ff3fa4', none: '#09070d'};

export const SKINS = {
  velvet: {
    title: 'Бархат',
    ui: {bg: '#17131a', panel: '#211b22', ink: '#f7efe8', muted: '#bcaeb4', accent: '#d08a63', 'accent-ink': '#231a17', gold: '#e6a57e', line: 'rgba(255,240,230,.14)'},
    sound: 'velvet', celebrate: 'confetti', lights: null, flap: 17,
    pointer: pin('#d08a63', '#9a5f40'), pointerPivot: '17px 15px', pointerTop: -16,
    glaze: 'radial-gradient(circle at 30% 24%,rgba(255,255,255,.13),rgba(255,255,255,0) 46%)',
    glow: {color: 'rgba(230,165,126,.75)', stroke: 'rgba(255,240,230,.9)'},
    colors: items => sectorColors(items, velvetPalette),
    face(S, n) { const R = S / 2 - 6, tight = n > 12; return {rIn: R * 0.3, rOut: R * 0.955, gap: tight ? 2 : 4, rad: tight ? 2 : 5}; },
    draw(ctx, S, items, cols) {
      const cx = S / 2, cy = S / 2, R = S / 2 - 6, n = items.length, a = TAU / n, f = this.face(S, n);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fillStyle = '#211b22'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, TAU); ctx.stroke();
      items.forEach((it, i) => {
        const a0 = -Math.PI / 2 + i * a, a1 = a0 + a;
        if (it.kind === 'none') {
          roundWedge(ctx, cx, cy, f.rIn, f.rOut, a0, a1, f.gap, f.rad, cols[i]);
          if (n <= 12) {
            wedge(ctx, cx, cy, f.rIn + 7, f.rOut - 7, a0, a1, f.gap + 14);
            ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.stroke(); ctx.setLineDash([]);
          }
        } else {
          const g = ctx.createRadialGradient(cx, cy, f.rIn, cx, cy, f.rOut);
          g.addColorStop(0, mix(cols[i], '#ffffff', 0.1)); g.addColorStop(1, cols[i]);
          roundWedge(ctx, cx, cy, f.rIn, f.rOut, a0, a1, f.gap, f.rad, g);
        }
      });
      drawLabels(ctx, cx, cy, items, {rText: R * 0.73, rIn: f.rIn + 4, rOut: f.rOut - 4, base: Math.round(S * 0.05), weight: 650,
        colorOf: i => items[i].kind === 'none' ? '#a99ca4' : items[i].kind === 'jackpot' ? '#231a17' : '#f7efe8'});
    },
  },
  neon: {
    title: 'Неон',
    ui: {bg: '#0b0810', panel: '#151019', ink: '#f6ecff', muted: '#b9aacb', accent: '#ff4fb0', 'accent-ink': '#2a0016', gold: '#ff8fd0', line: 'rgba(255,79,176,.24)'},
    sound: 'neon', celebrate: 'lights', flap: 12,
    lights: {count: 32, colors: ['#ff4fb0', '#8f7bff'], size: 2.2},
    pointer: `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true" style="filter:drop-shadow(0 0 6px #ff4fb0)"><path d="M15 37L5 13a10 10 0 1 1 20 0z" fill="#170b1c" stroke="#ff5fb8" stroke-width="2" stroke-linejoin="round"/><circle cx="15" cy="12" r="3.5" fill="#ffd1ec"/></svg>`,
    pointerPivot: '15px 12px', pointerTop: -13, glaze: null,
    glow: {color: '#ff4fb0', stroke: '#ffd1ec'},
    colors: items => sectorColors(items, neonPalette),
    rim(S) { const R = S / 2 - 6, rimW = R * 0.13; return {R, rimW, F: R - rimW}; },
    face(S) { return {rIn: 0, rOut: this.rim(S).F, gap: 0, rad: 0}; },
    draw(ctx, S, items, cols) {
      const cx = S / 2, cy = S / 2, {R, F} = this.rim(S), n = items.length, a = TAU / n;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fillStyle = '#0a0710'; ctx.fill();
      items.forEach((it, i) => {
        const a0 = -Math.PI / 2 + i * a, a1 = a0 + a, g = ctx.createRadialGradient(cx, cy, F * 0.2, cx, cy, F);
        if (it.kind === 'jackpot') { g.addColorStop(0, '#ff8fd0'); g.addColorStop(1, '#c4127a'); }
        else { g.addColorStop(0, mix(cols[i], '#000000', 0.4)); g.addColorStop(1, cols[i]); }
        wedge(ctx, cx, cy, 0, F, a0, a1, 0); ctx.fillStyle = g; ctx.fill();
      });
      spokes(ctx, cx, cy, n, F * 0.32, F - 1, i => i % 2 ? '#a08cff' : '#ff5fb8', 1.6, 10);
      for (const [r, c, w] of [[F + 1, '#ff4fb0', 2.2], [R - 2, '#8f7bff', 1.6]]) {
        ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.shadowColor = c; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); ctx.restore();
      }
      drawLabels(ctx, cx, cy, items, {rText: F * 0.8, rIn: F * 0.34, rOut: F - 6, base: Math.round(S * 0.048), weight: 650, glow: 7,
        colorOf: i => items[i].kind === 'none' ? '#8a7f9b' : items[i].kind === 'jackpot' ? '#2a0016' : (i % 2 ? '#d9cfff' : '#ffc6e8')});
    },
  },
};
export const DEFAULT_SKIN = 'velvet';
export const skinFor = name => SKINS[name] || SKINS[DEFAULT_SKIN];

// Winner highlight: the drawn sector always ends at the top, so this layer never rotates.
export function drawHighlight(ctx, S, skin, count) {
  const f = skin.face(S, count), a = TAU / count, cx = S / 2, cy = S / 2, a0 = -Math.PI / 2 - a / 2, a1 = a0 + a;
  ctx.clearRect(0, 0, S, S);
  ctx.beginPath(); ctx.arc(cx, cy, f.rOut + 1, 0, TAU);
  if (f.rIn) ctx.arc(cx, cy, f.rIn - 1, 0, TAU, true);
  ctx.moveTo(cx, cy); ctx.arc(cx, cy, f.rOut + 2, a1, a0, true); ctx.closePath();
  ctx.fillStyle = 'rgba(10,8,12,.55)'; ctx.fill('evenodd');
  wedge(ctx, cx, cy, f.rIn, f.rOut, a0, a1, f.gap);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = skin.glow.stroke;
  ctx.shadowColor = skin.glow.color; ctx.shadowBlur = 14; ctx.stroke(); ctx.restore();
}

/**
 * Brightness 0..1 of rim light `i` of `count`. Lights sit on the fixed frame:
 * idle — slow breathing; spin — a chase that follows the wheel; prize — blinking;
 * jackpot — a wave around the rim, then blinking; no prize — the rim goes dark for a moment.
 */
export function bulbLevel({mode, since, time, rotation, i, count}) {
  if (mode === 'spin') { const d = (((i - rotation / (TAU / count)) % 3) + 3) % 3; return d < 1 ? 1 - d * 0.7 : 0.16; }
  if (mode === 'win' && since < 3.2) return since < 1.5 ? (Math.floor(since / 0.18) % 2 ? 0.12 : 1) : 0.95;
  if (mode === 'jackpot' && since < 4.2) {
    if (since < 1.8) { const w = (((i / count - since * 1.4) % 1) + 1) % 1; return 0.15 + 0.85 * Math.max(0, 1 - Math.min(w, 1 - w) * 7); }
    return since < 3 ? (Math.floor(since / 0.15) % 2 ? 0.15 : 1) : 1;
  }
  if (mode === 'none' && since < 1.8) return 0.08 + 0.1 * Math.max(0, 1 - since);
  return 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(time * TAU / 1.6 + (i % 2) * Math.PI));
}
