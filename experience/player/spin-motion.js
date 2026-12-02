// Spin choreography. Pure: the result is already decided by the server, this only decides how
// the wheel travels there. The wheel always comes to rest at the centre of the drawn sector.
const TAU = Math.PI * 2;
// Zero speed at both ends of the main turn.
export const ease = u => 1 - (1 - u) ** 4 * (1 + 4 * u);
const mod = (x, m) => ((x % m) + m) % m;

// Rotation (radians, clockwise) that puts the centre of sector `index` under the pointer.
export function restingAngle(index, count) {
  return mod(-(index + 0.5) * (TAU / count), TAU);
}

/**
 * @param {object} o
 * @param {number} o.from    current rotation
 * @param {number} o.index   sector the server drew
 * @param {number} o.count   number of sectors
 * @param {number} [o.turns] full turns before stopping (5 or 6 look natural)
 * @returns {{at:(t:number)=>number, duration:number, final:number,
 *   clicks:{t:number,gain:number}[], velocity:number[]}}
 *   `at(t)` gives the rotation t seconds after start; `clicks` are sector boundaries passing
 *   the pointer (spaced for audio), `velocity` is the normalised speed curve for sound.
 */
export function spinPlan({from, index, count, turns = 5}) {
  const a = TAU / count;
  const back = Math.min(0.16, a * 0.45), T1 = 0.3, T2 = 3.7, duration = T1 + T2;
  const start = from - back;
  const delta = mod(restingAngle(index, count) - mod(start, TAU), TAU) + TAU * turns;
  const at = t => t <= 0 ? from
    : t < T1 ? from - back * (1 - (1 - t / T1) ** 2)           // small wind-up
    : start + delta * ease(Math.min(1, (t - T1) / T2));
  const clicks = [];
  let sector = Math.floor(from / a), lastClick = -1;
  for (let ms = 1; ms <= duration * 1000; ms++) {
    const t = ms / 1000, k = Math.floor(at(t) / a);
    if (k === sector) continue;
    sector = k;
    const rate = Math.abs(at(t + 0.002) - at(t - 0.002)) / 0.004 / a; // sectors per second
    // Above ~40 boundaries a second clicks merge into a buzz; keep them audible and sparse.
    if (t - lastClick >= 0.024) { clicks.push({t, gain: 0.45 + 0.55 * (1 - Math.min(1, rate / 32))}); lastClick = t; }
  }
  const velocity = [];
  for (let i = 0; i < 64; i++) {
    const t = i / 63 * duration;
    velocity.push(Math.abs(at(t + 0.005) - at(t - 0.005)) / 0.01);
  }
  const top = Math.max(...velocity) || 1;
  return {at, duration, final: start + delta, clicks, velocity: velocity.map(v => v / top)};
}
