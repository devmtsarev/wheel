import test from 'node:test';
import assert from 'node:assert/strict';
import {spinPlan, restingAngle} from './spin-motion.js';
import {SKINS, sectorColors, layoutLabels, bulbLevel} from './skins.js';

const TAU = Math.PI * 2, mod = x => ((x % TAU) + TAU) % TAU;

test('every spin comes to rest at the centre of the drawn sector, with no late crawl over a boundary', () => {
  for (let count = 2; count <= 24; count++) {
    const a = TAU / count;
    for (let index = 0; index < count; index++) {
      const plan = spinPlan({from: (index * 7 + count) % 6.2, index, count});
      assert.ok(Math.abs(plan.at(plan.duration) - plan.final) < 1e-9);
      const off = mod(plan.final - restingAngle(index, count));
      assert.ok(Math.min(off, TAU - off) < 1e-9, `count ${count} index ${index}`);
      // The last sector boundary passes well before the stop: no "almost the next prize".
      assert.ok(plan.clicks.at(-1).t < plan.duration - 0.5);
      assert.ok(Math.abs(plan.at(plan.duration - 0.5) - plan.final) < a / 2);
    }
  }
});

test('clicks follow the boundaries, stay audible at top speed and get louder as the wheel slows', () => {
  const plan = spinPlan({from: 0, index: 3, count: 8, turns: 5});
  const crossed = Math.floor(plan.final / (TAU / 8));
  assert.ok(plan.clicks.length >= crossed * 0.6 && plan.clicks.length <= crossed + 2);
  assert.ok(plan.clicks.every((c, i, all) => i === 0 || c.t - all[i - 1].t >= 0.024));
  assert.ok(plan.clicks.at(-1).gain > plan.clicks[Math.floor(plan.clicks.length / 2)].gain);
  assert.equal(plan.velocity.length, 64);
  assert.ok(Math.max(...plan.velocity) === 1 && plan.velocity.at(-1) < 0.05);
});

test('neighbouring sectors never share a colour, including the last and the first', () => {
  for (const skin of Object.values(SKINS)) for (let count = 2; count <= 24; count++) {
    const items = Array.from({length: count}, (_, i) => ({kind: i === count - 1 ? 'none' : i === 2 ? 'jackpot' : 'regular'}));
    const cols = skin.colors(items);
    cols.forEach((c, i) => assert.notEqual(c, cols[(i + 1) % count], `${skin.title} ${count}: ${i}`));
  }
  const p = {tones: ['#111111', '#222222', '#333333'], jackpot: '#ffcc00', none: '#000000'};
  assert.deepEqual(sectorColors([{kind: 'regular'}, {kind: 'jackpot'}, {kind: 'none'}], p), ['#111111', '#ffcc00', '#000000']);
});

test('labels use one size for the whole wheel and long names are shortened, never overflowing', () => {
  const ctx = {font: '', measureText(t) { return {width: t.length * 0.6 * Number(/(\d+)px/.exec(this.font)[1])}; }};
  const texts = ['Спасибо', 'Новый образ', 'Особый номер на выбор зрителя с длинным названием до восьмидесяти символов'];
  const L = layoutLabels(ctx, texts, {count: 9, rText: 110, rIn: 50, rOut: 150, base: 17});
  assert.ok(L.size >= 10 && L.size <= 17);
  for (const lines of L.lines) for (const l of lines) assert.ok(l.length * 0.6 * L.size <= L.maxW + 1e-9, l);
  assert.deepEqual(L.lines[1], ['Новый', 'образ']);
  assert.ok(L.lines[2].at(-1).endsWith('…'));
  const many = layoutLabels(ctx, Array(24).fill('Комплимент'), {count: 24, rText: 110, rIn: 50, rOut: 150, base: 17});
  assert.equal(many.radial, true);
  assert.ok(many.lines.every(l => l.length === 1));
});

test('rim lights stay within 0..1 in every mode', () => {
  for (const mode of ['idle', 'spin', 'win', 'jackpot', 'none'])
    for (let since = 0; since < 5; since += 0.07)
      for (let i = 0; i < 32; i++) {
        const b = bulbLevel({mode, since, time: since + 10, rotation: since * 9, i, count: 32});
        assert.ok(b >= 0 && b <= 1, `${mode} ${since} ${i}: ${b}`);
      }
});
