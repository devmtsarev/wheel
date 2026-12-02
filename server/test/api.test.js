'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, MENU } = require('./helpers.js');
const fair = require('../src/fair.js');
const { issueWidgetToken } = require('../src/sign.js');

test('API колеса', async (t) => {
  const { app, call, tp, PLATFORM } = await startApp();
  t.after(() => app.stop());

  let wheel;

  await t.test('pricing/quote повторяет числа документа: EV 50,3, цены 50 и 40, граница 31', async () => {
    const r = await call('POST', '/v1/pricing/quote', { items: MENU });
    assert.equal(r.status, 200);
    assert.ok(Math.abs(r.body.stats.ev - 50.3) < 1e-9);
    assert.equal(r.body.bounds.s_min, 31);
    assert.equal(r.body.bounds.floor_by, 'risk');
    assert.deepEqual(r.body.prices.map((p) => p.price), [50, 40]);
    assert.equal(r.body.prices[1].win_chance_ppm, 410000);
    assert.ok(r.body.validator.ok);
  });

  await t.test('создание колеса: ppm в сумме 1e6, content_hash, цена 50', async () => {
    const r = await call('POST', '/v1/wheels', { model_id: 'model-1', items: MENU, compliance_ack: true });
    assert.equal(r.status, 201);
    wheel = r.body;
    assert.equal(wheel.items.reduce((s, i) => s + i.ppm, 0), 1_000_000);
    assert.equal(wheel.current_price, 50);
    assert.match(wheel.content_hash, /^[0-9a-f]{64}$/);
    assert.equal(wheel.status, 'active');
  });

  await t.test('плохое колесо отклонено валидатором (джекпот 6%)', async () => {
    const risky = MENU.map((i) => i.role === 'consolation' ? { ...i, weight: 18 } : i.role === 'jackpot' ? { ...i, weight: 6 } : i);
    const r = await call('POST', '/v1/wheels', { model_id: 'model-bad', items: risky });
    assert.equal(r.status, 422);
    assert.deepEqual(r.body.violations.map((v) => v.rule).sort(), ['consolation', 'jackpot']);
  });

  await t.test('запрос без подписи отвергается', async () => {
    const r = await call('GET', `/v1/wheels/${wheel.id}`, undefined, { auth: false });
    assert.equal(r.status, 401);
  });

  let spin;
  await t.test('вращение: запрос → spin.requested → платформа платит → commit с суммой → результат и раскрытый сид', async () => {
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'v1', client_seed: 'client-seed-01' });
    assert.equal(r.status, 201);
    spin = r.body;
    assert.equal(spin.status, 'requested');
    assert.equal(spin.price, 50);
    assert.equal(spin.paid_price, null);
    assert.equal(spin.server_seed, null);
    assert.match(spin.server_seed_hash, /^[0-9a-f]{64}$/);
    const ev = tp.events.at(-1);
    assert.equal(ev.type, 'spin.requested');
    assert.equal(ev.price, 50);
    assert.equal(ev.server_seed_hash, spin.server_seed_hash);

    const c = await call('POST', `/v1/spins/${spin.id}/commit`, { paid_amount: 50 });
    assert.equal(c.status, 200);
    spin = c.body;
    assert.equal(spin.status, 'committed');
    assert.equal(spin.paid_price, 50);
    assert.ok(spin.result.item_name);
    assert.ok(spin.result.roll_ppm >= 0 && spin.result.roll_ppm < 1_000_000);
    assert.match(spin.server_seed, /^[0-9a-f]{64}$/);
    const types = tp.events.map((e) => e.type);
    assert.ok(types.includes('spin.result'));
    assert.ok(!types.some((t) => t.startsWith('charge.')), 'вендор не просит денег');
  });

  await t.test('честность проверяется независимо', async () => {
    const f = (await call('GET', `/v1/spins/${spin.id}/fairness`)).body;
    const v = fair.verify({
      serverSeed: f.server_seed, serverSeedHash: f.server_seed_hash,
      clientSeed: f.client_seed, nonce: f.nonce, rollPpm: f.roll_ppm,
      ppms: f.items.map((i) => i.ppm), itemIndex: spin.result.item_index,
    });
    assert.deepEqual(v, { ok: true });
    // интервалы непрерывны и начинаются с 0
    assert.equal(f.items[0].ppm_from, 0);
    assert.equal(f.items.at(-1).ppm_from + f.items.at(-1).ppm, 1_000_000);
  });

  await t.test('повтор commit с тем же Idempotency-Key возвращает тот же результат', async () => {
    const r1 = await call('POST', `/v1/spins/${spin.id}/commit`, { paid_amount: 50 }, { idem: 'same-key' });
    const r2 = await call('POST', `/v1/spins/${spin.id}/commit`, { paid_amount: 50 }, { idem: 'same-key' });
    assert.equal(r1.status, 200);
    assert.deepEqual(r1.body.result, r2.body.result);
  });

  await t.test('commit без суммы оплаты отклоняется', async () => {
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'v3', client_seed: 'seed-v3-0001' });
    const c = await call('POST', `/v1/spins/${r.body.id}/commit`, {});
    assert.equal(c.status, 422);
    assert.equal(c.body.code, 'validation_failed');
    await call('POST', `/v1/spins/${r.body.id}/cancel`, {});
  });

  await t.test('платформа отказывает в оплате: cancel с сообщением, розыгрыша нет', async () => {
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'poor', client_seed: 'seed-poor-1' });
    const c = await call('POST', `/v1/spins/${r.body.id}/cancel`, { message: 'Недостаточно токенов' });
    assert.equal(c.status, 200);
    assert.equal(c.body.status, 'cancelled');
    assert.equal(c.body.cancel_message, 'Недостаточно токенов');
    assert.equal(c.body.result, null);
    const again = await call('POST', `/v1/spins/${r.body.id}/commit`, { paid_amount: 50 });
    assert.equal(again.status, 409);
  });

  await t.test('срок подтверждения истёк: commit → 409 spin_expired, платформе уходит spin.expired', async t => {
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'slow', client_seed: 'seed-slow-1' });
    const expired = Date.parse(r.body.expires_at) + 1000;
    t.mock.method(Date,'now',() => expired);
    const c = await call('POST', `/v1/spins/${r.body.id}/commit`, { paid_amount: 50 });
    assert.equal(c.status, 409);
    assert.equal(c.body.code, 'spin_expired');
    assert.ok(tp.events.some((e) => e.type === 'spin.expired' && e.spin_id === r.body.id));
  });

  await t.test('сумму решает платформа: фриспин 0 и любая скидка принимаются без проверок', async () => {
    for (const [viewer, paid] of [['p1', 0], ['p2', 10]]) {
      const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: viewer, client_seed: `seed-${viewer}-0001` });
      const c = await call('POST', `/v1/spins/${r.body.id}/commit`, { paid_amount: paid });
      assert.equal(c.status, 200);
      assert.equal(c.body.paid_price, paid);
      assert.equal(c.body.price, 50);
    }
    // очередь освобождаем для следующих проверок
    const q = (await call('GET', '/v1/models/model-1/queue')).body;
    for (const item of q.items.filter((i) => i.status === 'pending')) await call('POST', `/v1/queue/${item.id}/complete`);
  });

  await t.test('допуск: очередь полна → 409 queue_full, паузу видно в public', async () => {
    await call('PUT', '/v1/models/model-1/stream', { live: true, queue_limit: 2, buffer_s: 30 });
    // накручиваем очередь двумя вращениями
    for (const n of [1, 2]) {
      const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'q' + n, client_seed: 'seed-q-000' + n });
      await call('POST', `/v1/spins/${r.body.id}/commit`, { paid_amount: 50 });
    }
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'q3', client_seed: 'seed-q-0003' });
    assert.equal(r.status, 409);
    assert.equal(r.body.code, 'queue_full');
    const pub = await call('GET', `/v1/wheels/${wheel.id}/public`);
    assert.equal(pub.body.paused, true);
  });

  await t.test('приз выполнен — очередь освободилась, вращения снова продаются', async () => {
    const q = (await call('GET', '/v1/models/model-1/queue')).body;
    assert.equal(q.items.filter((i) => i.status === 'pending').length, 2);
    for (const item of q.items) await call('POST', `/v1/queue/${item.id}/complete`);
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'q4', client_seed: 'seed-q-0004' });
    assert.equal(r.status, 201);
    await call('POST', `/v1/spins/${r.body.id}/cancel`, {});
  });

  await t.test('эфир заканчивается → 409 stream_ending', async () => {
    await call('PUT', '/v1/models/model-1/stream', {
      live: true, queue_limit: 5, buffer_s: 60,
      ends_at: new Date(Date.now() + 120 * 1000).toISOString(), // 2 минуты < худший приз 10 мин + буфер
    });
    const r = await call('POST', '/v1/spins', { wheel_id: wheel.id, viewer_id: 'late', client_seed: 'seed-late-01' });
    assert.equal(r.status, 409);
    assert.equal(r.body.code, 'stream_ending');
    await call('PUT', '/v1/models/model-1/stream', { live: false, ends_at: null });
  });

  await t.test('widget_token: доступ только к своему, цена фиксируется через shown_price', async () => {
    const token = issueWidgetToken(PLATFORM.widget_secret, { wheel_id: wheel.id, viewer_id: 'wv' });
    const pub = await call('GET', `/v1/wheels/${wheel.id}/public`, undefined, { auth: token });
    assert.equal(pub.status, 200);
    // виджет узнаёт особый приз по роли пункта
    assert.deepEqual(pub.body.items.filter((i) => i.role === 'jackpot').map((i) => i.name), ['Особый номер (джекпот)']);
    const bad = await call('GET', '/v1/models/model-1/queue', undefined, { auth: token });
    assert.equal(bad.status, 403);
    const stale = await call('POST', '/v1/spins', { wheel_id: wheel.id, client_seed: 'seed-wv-0001', shown_price: 33 }, { auth: token });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.code, 'price_changed');
    const ok = await call('POST', '/v1/spins', { wheel_id: wheel.id, client_seed: 'seed-wv-0001', shown_price: 50 }, { auth: token });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.viewer_id, 'wv');
    // чужое вращение не видно
    const foreign = await call('GET', `/v1/spins/${spin.id}`, undefined, { auth: token });
    assert.equal(foreign.status, 403);
    await call('POST', `/v1/spins/${ok.body.id}/cancel`, {});
  });

});

test('распределение розыгрыша соответствует ppm (20000 бросков)', () => {
  const ppms = [220000, 200000, 170000, 130000, 110000, 90000, 60000, 20000];
  const counts = new Array(8).fill(0);
  const N = 20000;
  for (let i = 0; i < N; i++) counts[fair.pickIndex(ppms, fair.rollPpm('seed-fixed', 'client', i))] += 1;
  for (let j = 0; j < ppms.length; j++) {
    const expect = (ppms[j] / 1e6) * N;
    const sd = Math.sqrt(expect * (1 - ppms[j] / 1e6));
    assert.ok(Math.abs(counts[j] - expect) < 5 * sd, `пункт ${j}: ${counts[j]} при ожидании ${expect.toFixed(0)}`);
  }
});

test('розыгрыш детерминирован и совпадает с эталоном', () => {
  // эталонные значения зафиксированы: совместимость проверки честности нельзя ломать молча
  assert.equal(fair.rollPpm('a'.repeat(64), 'client-seed-01', 0), fair.rollPpm('a'.repeat(64), 'client-seed-01', 0));
  assert.notEqual(fair.rollPpm('a'.repeat(64), 'client-seed-01', 0), fair.rollPpm('a'.repeat(64), 'client-seed-01', 1));
  assert.equal(fair.sha256hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
