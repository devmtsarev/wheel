// Мок платформы для локального демо: принимает вебхуки, ведёт балансы зрителей.
// На spin.requested сам решает, платить ли: списывает токены и вызывает /commit с суммой,
// или отказывает через /cancel с сообщением для зрителя.
// Запуск: node mock-platform.js (порт 8081). Это не часть продукта — только стенд.
'use strict';
const http = require('node:http');
const { sign, verifySignature, issueWidgetToken } = require('./src/sign.js');

const CONFIG = require('./config.json');
const PLATFORM_KEY = Object.keys(CONFIG.platforms)[0];
const PLATFORM = CONFIG.platforms[PLATFORM_KEY];
const VENDOR = process.env.VENDOR_URL || `http://localhost:${CONFIG.port}`;
const PORT = Number(process.env.PORT || new URL(PLATFORM.webhook_url).port || 8081);

const {openJournal} = require('./src/journal.js');
const walletPath = process.env.WHEEL_WALLET_DB || (require.main === module ? require('node:path').join(__dirname,'mock-wallet.sqlite') : ':memory:');
const wallet = openJournal(walletPath, {balances:new Map(), payments:new Map()});
function finish(spinId, status) {
  wallet.write(({balances,payments}) => {
    const payment = payments.get(spinId);
    if (!payment) {
      payments.set(spinId,{status}); // Expiry can arrive before the original request.
      return;
    }
    if (payment.status !== 'held') return;
    if (status === 'refunded') balances.set(payment.viewer, balances.get(payment.viewer) + payment.amount);
    payment.status = status;
  });
}
async function handleEvent(ev) {
  if (ev.type === 'spin.expired') { finish(ev.spin_id,'refunded'); return; }
  if (ev.type !== 'spin.requested') return;
  const payment = wallet.write(({balances,payments}) => {
    if (payments.has(ev.spin_id)) return payments.get(ev.spin_id);
    const balance = balances.get(ev.viewer_id) ?? 1000;
    const allow = Date.now() < Date.parse(ev.expires_at) && Number.isSafeInteger(ev.price) && ev.price >= 0 && balance >= ev.price;
    const entry = {status:allow ? 'held' : 'declined',viewer:ev.viewer_id,amount:ev.price};
    if (allow) balances.set(ev.viewer_id,balance-ev.price);
    payments.set(ev.spin_id,entry);
    return entry;
  });
  if (payment.status === 'settled' || payment.status === 'refunded') return;
  const decline = payment.status === 'declined';
  const path = '/v1/spins/' + ev.spin_id + (decline ? '/cancel' : '/commit');
  const response = await vendor('POST',path,decline ? {message:'Оплата отклонена'} : {paid_amount:payment.amount});
  if (response.status === 200) { if (!decline) finish(ev.spin_id,'settled'); return; }
  // A lost commit reply can mean the draw succeeded. Only a terminal status authorizes a refund.
  const current = await vendor('GET','/v1/spins/' + ev.spin_id);
  if (current.status === 200 && current.body.status === 'committed') finish(ev.spin_id,'settled');
  else if (current.status === 200 && ['expired','cancelled'].includes(current.body.status)) finish(ev.spin_id,'refunded');
  else throw new Error('Confirmation pending');
}

async function vendor(method, path, body) {
  const raw = body ? JSON.stringify(body) : '';
  const { timestamp, signature } = sign(PLATFORM.api_secret, method, path, raw);
  const res = await fetch(VENDOR + path, {
    method,
    headers: {
      authorization: `Bearer ${PLATFORM_KEY}`, 'content-type': 'application/json',
      'x-wheel-timestamp': timestamp, 'x-wheel-signature': signature,
      ...(method === 'POST' ? { 'idempotency-key': `mock_${path}` } : {}),
    },
    body: raw || undefined, signal:AbortSignal.timeout(4000),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', async () => {
    const raw = Buffer.concat(chunks).toString();
    const u = new URL(req.url, 'http://x');

    // выдача widget_token виджету (в проде это делает бэкенд платформы)
    if (req.method === 'GET' && u.pathname === '/widget-token') {
      const token = issueWidgetToken(PLATFORM.widget_secret, {
        wheel_id: u.searchParams.get('wheel'), viewer_id: u.searchParams.get('viewer') || 'viewer-demo',
      });
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      return res.end(JSON.stringify({ token }));
    }

    if (req.method !== 'POST' || u.pathname !== new URL(PLATFORM.webhook_url).pathname) {
      res.writeHead(404); return res.end();
    }
    const v = verifySignature(PLATFORM.webhook_secret, {
      timestamp: req.headers['x-wheel-timestamp'], signature: req.headers['x-wheel-signature'],
      method: 'POST', path: u.pathname, body: raw,
    });
    if (!v.ok) { res.writeHead(401); return res.end(); }

    try {
      await handleEvent(JSON.parse(raw));
      res.writeHead(200); res.end('{"ok":true}');
    } catch {
      res.writeHead(503); res.end(); // Retry the same event, including after restart.
    }
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`мок платформы на :${PORT}, балансы по 1000 токенов`));
}
module.exports = {server, get balances() { return wallet.read().balances; }};
