import {spinSound} from './spin-sound.js';
import {spinPlan,restingAngle} from './spin-motion.js';
import {SKINS,DEFAULT_SKIN,skinFor,drawHighlight,bulbLevel} from './skins.js';
// Original demo widget, with adapter lifecycle and overlay integration fixes.
import '../shared/host-theme.js';
import {hex,sha256Hex,rollPpm,pickIndex} from '../shared/fairness.js';
const pl = (n, f) => {
  n = Math.abs(n) % 100; const m = n % 10;
  if (n > 10 && n < 20) return f[2];
  if (m > 1 && m < 5) return f[1];
  if (m === 1) return f[0];
  return f[2];
};
const tk = (n) => `${n} ${pl(n, ['токен', 'токена', 'токенов'])}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : hex(crypto.getRandomValues(new Uint8Array(16))));

const TAU = Math.PI * 2;

const WIDGET_CSS = `
:host { display:block; font-family:"Avenir Next","Segoe UI",system-ui,sans-serif; color:var(--ink); }
:host { --bg:#1a1740; --panel:#252163; --ink:#f4f0ff; --muted:#a8a1d6; --accent:#ff5c8a; --accent-ink:#2a0b17; --gold:#ffc857; --line:rgba(255,255,255,.14); }
* { box-sizing:border-box; }
.w { position:relative; overflow:visible; background:transparent; border:0; border-radius:22px; padding:8px; max-width:440px; margin:0 auto; }
.stage { position:relative; margin:0 auto; }
/* Wheel layers: the disc rotates; plate, highlight, rim lights, glaze and pointer stay put. */
.stage canvas { position:absolute; left:0; top:0; display:block; }
.stage .disc { will-change:transform; }
.stage .glow { opacity:0; transition:opacity .35s ease; pointer-events:none; }
.stage .glow.on { opacity:1; }
.stage .lights, .stage .fx { pointer-events:none; }
.plate { position:absolute; inset:6px; border-radius:50%; box-shadow:0 16px 34px rgba(0,0,0,.45),0 3px 8px rgba(0,0,0,.3); }
.skin-neon .plate { box-shadow:0 0 40px rgba(255,79,176,.25),0 16px 34px rgba(0,0,0,.5); }
.glaze { position:absolute; border-radius:50%; pointer-events:none; }
.pointer { position:absolute; left:50%; top:0; z-index:3; pointer-events:none; }
.pointer svg { display:block; }
.stage { --hub:84px; }
.spin { position:absolute; z-index:2; left:50%; top:50%; transform:translate(-50%,-50%); width:var(--hub); height:var(--hub);
  display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; padding:8px;
  font:inherit; text-align:center; line-height:1; border:3px solid var(--panel); border-radius:50%; cursor:pointer; background:var(--accent); color:var(--accent-ink);
  opacity:1; appearance:none; -webkit-appearance:none; overflow:hidden;
  box-shadow:0 0 0 2px var(--accent), 0 4px 14px rgba(0,0,0,.35); }
.spin span{display:block;flex:none;width:100%;text-align:center;margin:0;line-height:1;position:relative}
.spin:hover:not(:disabled) { box-shadow:0 0 0 3px var(--gold), 0 6px 18px rgba(0,0,0,.4); }
.spin { -webkit-tap-highlight-color:transparent; }
.spin.busy:disabled { opacity:1; cursor:progress; }
.spin svg { width:calc(var(--hub) * .3); height:calc(var(--hub) * .3); flex:none; }
.spin .price { font-size:calc(var(--hub) * .27); font-weight:800; line-height:1; font-variant-numeric:tabular-nums; }
.spin:disabled { opacity:1; background:#bdbdbd; color:#333333; cursor:not-allowed; box-shadow:none;border-color:#777777; }
.spin.busy:disabled{background:var(--accent);color:var(--accent-ink)}
.spin:focus-visible, summary:focus-visible, .btn:focus-visible, input:focus-visible { outline:3px solid var(--gold); outline-offset:2px; }
.meta { display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:10px; font-size:13px; color:var(--muted); }
.meta b { color:var(--ink); }
.msg { min-height:20px; margin-top:6px; font-size:13px; color:var(--gold); }
details { margin-top:10px; background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:10px 12px; }
summary { cursor:pointer; font-weight:700; font-size:14px; }
table { width:100%; border-collapse:collapse; margin-top:8px; font-size:13px; }
th { text-align:left; font-weight:600; color:var(--muted); padding:3px 4px; }
td { overflow-wrap:anywhere; padding:5px 4px; border-top:1px solid var(--line); }
td.n, th.n { text-align:right; font-variant-numeric:tabular-nums; }
.dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:7px; vertical-align:-1px; box-shadow:0 0 0 1px var(--line); }
.rules{font-size:12px;line-height:1.5;color:var(--muted);margin:0 0 12px}.ev { margin:8px 0 0; font-size:12.5px; color:var(--muted); }
.ev b { color:var(--ink); }
.fair p { margin:8px 0 4px; font-size:12.5px; color:var(--muted); }
.code { font:12px/1.4 ui-monospace,Menlo,Consolas,monospace; word-break:break-all; color:var(--ink); background:rgba(0,0,0,.12); border-radius:8px; padding:6px 8px; }
.fair label { display:block; margin-top:8px; font-size:12.5px; color:var(--muted); }
.fair input { width:100%; margin-top:3px; padding:7px 9px; font:12px ui-monospace,Menlo,Consolas,monospace; color:var(--ink); background:rgba(0,0,0,.12); border:1px solid var(--line); border-radius:8px; }
.btn { margin-top:8px; font:inherit; font-size:13px; padding:7px 12px; border-radius:10px; cursor:pointer; border:1px solid var(--line); background:transparent; color:var(--ink); }
.btn:hover { background:rgba(127,127,127,.15); }
.vlog { margin-top:8px; font-size:12.5px; display:grid; gap:3px; }
.vlog .ok { color:#35c48a; } .vlog .bad { color:#ff6b5e; }
.res { position:absolute; inset:0; z-index:4; display:flex; align-items:center; justify-content:center; padding:18px; background:transparent; }
.res[hidden] { display:none; }
.card { width:100%; max-width:330px; text-align:center; background:var(--panel); border:1px solid var(--line); border-radius:20px; padding:20px 18px; }
.card.jp { border:2px solid var(--gold); box-shadow:0 0 0 6px rgba(255,200,87,.18); }
.card h3 { margin:0 0 4px; font-size:13px; font-weight:600; color:var(--muted); }
.card .prize { margin:0 0 10px; font-size:24px; font-weight:800; line-height:1.15; }
.card .chips { display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:12px; font-size:12.5px; color:var(--muted); }
.card .chips span { border:1px solid var(--line); border-radius:99px; padding:3px 9px; }
.card .btn { margin:0; background:var(--accent); color:var(--accent-ink); border:0; font-weight:700; padding:9px 18px; }
.wallet-summary{width:max-content;max-width:100%;margin:10px auto 0;padding:7px 13px;border-radius:20px;background:var(--panel);color:var(--ink);font-size:12px;text-align:center}.details-open .wallet-summary{display:none}.details-open .stage,.details-open .msg{display:none}.details-open .info{margin:0 0 12px}.funding{display:block;margin:10px auto;background:var(--accent);color:var(--accent-ink)}.funding:hover,.funding:focus-visible{background:var(--accent);color:var(--accent-ink);border-color:var(--gold);box-shadow:0 0 0 2px var(--gold)}.funding[hidden]{display:none}.extra[hidden]{display:none}.extra{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:14px;margin-top:12px}
.info{display:block;margin:14px auto 0;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:30px;padding:9px 17px;font:500 12px system-ui;cursor:pointer}.info:focus-visible{outline:3px solid var(--gold)}
.msg:empty{display:none}.msg{border-radius:10px;text-align:center;background:var(--panel);padding:8px;font-size:12px}.spin .spin-label{font-size:11px;letter-spacing:0;font-weight:600}.spin .unit{font-size:11px;font-weight:500}.spin{border-width:3px}.spin .price{font-weight:600}
[hidden]{display:none!important}
.controls {display:flex;justify-content:center;align-items:center;gap:8px;margin-top:12px}.controls .info{margin:0}.controls .sound{margin:0;background:var(--panel);border-radius:30px;padding:9px 15px;font:500 12px system-ui}.controls .sound:hover{background:var(--panel);border-color:var(--gold)}.btn[hidden]{display:none}.card .next{margin-top:8px}.res:not([hidden]) .card{animation:wheel-result .22s ease-out}@keyframes wheel-result{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.res:not([hidden]) .card{animation:none}}
.sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }
/* Centre button per skin. */
.skin-velvet .spin, .skin-velvet .spin:disabled { border:0; background:#30272f; color:#e6a57e;
  box-shadow:0 4px 0 #140f14, 0 9px 18px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08); }
.skin-velvet .spin .price { color:#f7efe8; } .skin-velvet .spin .unit { color:#c4b5bb; }
.skin-velvet .spin:active:not(:disabled) { transform:translate(-50%,calc(-50% + 3px)); box-shadow:0 1px 0 #140f14, 0 4px 8px rgba(0,0,0,.3); }
.skin-neon .spin, .skin-neon .spin:disabled { border:2px solid #ff4fb0; background:#0f0a16; color:#ffc2e6;
  box-shadow:0 0 16px rgba(255,79,176,.55), inset 0 0 14px rgba(127,107,255,.35); }
.skin-neon .spin .price { color:#fff; text-shadow:0 0 8px #ff4fb0; }
.skin-neon .spin:active:not(:disabled) { transform:translate(-50%,-50%) scale(.96); }
.w .spin:disabled:not(.busy) { opacity:.5; cursor:not-allowed; }
`;

class PrizeWheel {
  constructor(host, { server, skin = DEFAULT_SKIN, viewerId, skipSpin = false }) {
    this.host = host; this.server = server; this.viewerId = viewerId;
    this.skipSpin = skipSpin; // test mode only: jump to the drawn sector, keep the landing sound
    this.R = Math.random() * Math.PI * 2; this.busy = false; this.state = null; this.queued = false;
    this.skin = skinFor(skin); this.sound = spinSound({profile: this.skin.sound});
    this.lightMode = 'idle'; this.lightT0 = 0; this.particles = [];
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.root = host.attachShadow({ mode: 'open' });
    this.root.innerHTML = `
      <style>${WIDGET_CSS}</style>
      <div class="w">
        <div class="stage"><div class="plate"></div><canvas class="disc"></canvas><canvas class="glow"></canvas><canvas class="lights"></canvas><div class="glaze"></div><canvas class="fx"></canvas><div class="pointer"></div>
          <button class="spin" type="button" aria-label="Крутить колесо">
            <span class="spin-label">КРУТИТЬ</span>
            <span class="price">…</span><span class="unit">токенов</span>
          </button>
        </div>
        <div class="wallet-summary" aria-live="polite">Баланс: <strong class="visible-balance">…</strong></div>
        <div class="msg" role="status" aria-live="polite"></div>
        <button class="funding btn" hidden>Получить токены · демо +200</button>
        <div class="controls"><button type="button" class="sound btn" aria-label="Звук"></button><button class="info" aria-expanded="false" aria-controls="wheel-details">ⓘ Детали</button></div>
        <div class="extra" id="wheel-details" hidden><p class="rules">Только впечатления, без денежных выигрышей. Возможен исход без приза. Секторы декоративные; точные шансы указаны ниже.</p>
        <div class="meta"><span>Баланс: <b class="bal">…</b></span><span>Потрачено за сессию: <b class="lim">…</b></span></div>
        <details class="odds"><summary>Шансы призов</summary>
          <table><thead><tr><th>Приз</th><th class="n">Шанс</th></tr></thead><tbody></tbody></table>
          <p class="ev"></p>
        </details>
        <details class="fair"><summary>Проверка честности</summary>
          <p>Хэш серверного seed, опубликованный до вращений текущей серии:</p>
          <div class="code commit">…</div>
          <label>Ваш client seed (можно менять)<input class="cseed" spellcheck="false" autocomplete="off"></label>
          <p>Следующий nonce: <b class="nonce">0</b>. Результат = HMAC-SHA256(server seed, «client seed:nonce») → число от 0 до 999999 → приз по кумулятивным шансам.</p>
          <button class="btn reveal" type="button">Раскрыть seed и проверить вращения</button>
          <div class="vlog" aria-live="polite"></div>
        </details>
        </div>
        <div class="res" hidden>
          <div class="card" role="dialog" aria-label="Результат вращения">
            <h3>Выпало</h3><p class="prize"></p><div class="chips"></div>
            <button class="btn close" type="button">Закрыть</button>
            <button class="btn next" type="button" hidden></button>
          </div>
        </div>
      </div>`;
    const $ = (s) => this.root.querySelector(s);
    this.el = { stage: $('.stage'), cv: $('.disc'), glow: $('.glow'), lights: $('.lights'), fx: $('.fx'), glaze: $('.glaze'), pointer: $('.pointer'), btn: $('.spin'), price: $('.spin .price'), bal: $('.bal'), lim: $('.lim'),
      msg: $('.msg'), tbody: $('tbody'), ev: $('.ev'), commit: $('.commit'), cseed: $('.cseed'), nonce: $('.nonce'),
      reveal: $('.reveal'), vlog: $('.vlog'), res: $('.res'), prize: $('.prize'), chips: $('.chips'), card: $('.card'), close: $('.close') };
    this.root.querySelector('.info').onclick=()=>this.setDetails(!this.detailsOpen);
    this.el.cseed.value = hex(crypto.getRandomValues(new Uint8Array(4)));
    this.el.next = $('.next');
    this.el.next.onclick = () => { if (this.queued && !this.busy) { this.closeResult(); return this.spin(); } };
    const soundButton = $('.sound');
    const showSound = () => {
      soundButton.setAttribute('aria-pressed', String(!this.sound.muted));
      soundButton.textContent = this.sound.muted ? 'Звук выкл.' : 'Звук вкл.';
    };
    showSound();
    soundButton.onclick = () => { this.sound.toggle(); showSound(); };
    this.el.btn.addEventListener('click', () => this.spin());
    this.cancelIntent = () => {
      this.intent?.abort();
      this.queued = false;
      if (this.state) this.render();
    };
    window.addEventListener('offline', this.cancelIntent);
    window.addEventListener('pagehide', this.cancelIntent);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.cancelIntent(); this.sound.stop(); } });
    window.addEventListener('online', () => { if (this.state) this.render(); });
    this.root.querySelector('.funding').onclick=()=>this.emit('wallet.request',{});
    this.el.close.addEventListener('click', () => this.closeResult());
    this.el.reveal.addEventListener('click', () => this.revealAndVerify());
    // Пересчёт размера выносим в rAF и делаем только при смене ширины: так не возникает
    // безобидной, но шумной ошибки "ResizeObserver loop completed with undelivered notifications".
    let lastW = 0, raf = 0;
    new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w === lastW) return;
      lastW = w;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => this.resize());
    }).observe(host);
    this.setSkin(skin);
    this.ready = this.refresh(true);
  }

  setDetails(open) {
    this.detailsOpen=!!open;
    this.root.querySelector('.extra').hidden=!open;
    this.root.querySelector('.w').classList.toggle('details-open',!!open);
    const button=this.root.querySelector('.info');
    button.setAttribute('aria-expanded',String(!!open));
    button.textContent=open?'← К колесу':'ⓘ Детали';
    this.emit('details.toggle',{open:!!open});
    if(!open){this.resize();button.focus();}
  }

  // ---- публичный API виджета ----
  // The platform picks the skin for its whole site; colours of the panel and details follow it.
  setSkin(name) {
    this.skin = skinFor(name); this.skinName = SKINS[name] ? name : DEFAULT_SKIN;
    Object.entries(this.skin.ui).forEach(([k, v]) => this.host.style.setProperty('--' + k, v));
    const w = this.root.querySelector('.w');
    w.classList.remove(...Object.keys(SKINS).map(k => 'skin-' + k)); w.classList.add('skin-' + this.skinName);
    const p = this.el.pointer;
    if (p) { p.innerHTML = this.skin.pointer; p.style.transformOrigin = this.skin.pointerPivot; p.style.marginTop = this.skin.pointerTop + 'px';
      p.style.marginLeft = -(parseFloat(p.firstElementChild?.getAttribute('width')) || 0) / 2 + 'px'; }
    if (this.el.glaze) { this.el.glaze.hidden = !this.skin.glaze; this.el.glaze.style.background = this.skin.glaze || ''; }
    if (this.el.lights) this.el.lights.hidden = !this.skin.lights;
    this.sound.setProfile?.(this.skin.sound);
    if (this.state) { this.colors = this.skin.colors(this.state.items); this.renderOdds(); }
    this.draw(); this.runLights();
  }
  async refresh(rebuild = false) {
    const request = Symbol();
    this.latestRefresh = request;
    const state = await this.server.getState();
    if (this.latestRefresh !== request) return;
    // A new menu with a different sector count no longer lines up with the highlighted sector.
    if (this.state && this.state.items.length !== state.items.length) this.el.glow?.classList.remove('on');
    this.state = state;
    this.colors = this.skin.colors(state.items);
    this.viewerId = state.viewerId ?? this.viewerId;
    this.renderOdds();
    this.render(); this.resize();
  }
  emit(type, payload) {
    this.host.dispatchEvent(new CustomEvent('prizewheel', { detail: { type, payload }, bubbles: true, composed: true }));
    // Host integration uses the scoped prizewheel CustomEvent.   // запасной канал для страницы платформы
  }

  // ---- отрисовка ----
  renderOdds() {
    const s = this.state;
    this.el.tbody.innerHTML = s.items.map((i,index) =>
      `<tr><td><span class="dot" style="background:${this.colors?.[index] ?? 'transparent'}"></span>${esc(i.title)}</td>
       <td class="n">${(i.ppm / 10000).toFixed(4)}%</td></tr>`).join('');
    this.el.ev.innerHTML = `Цена вращения: <b>${tk(s.price)}</b>. Шансы фиксированы до конца серии. Версия колеса ${s.version}, хэш конфигурации ${s.configHash}.`;
  }
  render() {
    const s = this.state, b = this.el;
    this.root.querySelector('.wallet-summary').hidden = s.balance == null;
    this.root.querySelector('.meta').hidden = s.balance == null;
    b.bal.textContent = tk(s.balance);
    this.root.querySelector('.visible-balance').textContent=tk(s.balance);
    b.lim.textContent = tk(s.spent);
    b.price.textContent = s.pending && !this.busy ? '↻' : s.price;
    this.root.querySelector('.unit').hidden = !!s.pending && !this.busy;
    b.btn.setAttribute('aria-label', `Крутить колесо за ${tk(s.price)}`);
    b.commit.textContent = s.epoch?.commit ?? '';
    b.nonce.textContent = s.epoch?.nextNonce ?? '';
    let msg = '', off = this.verifying || this.queued;
    const online = navigator.onLine !== false;
    b.next.hidden = !this.queued || this.busy || !online || !s.available || (s.balance != null && s.balance < s.price);
    b.next.textContent = 'Крутить ещё за ' + tk(s.price);
    this.root.querySelector('.spin-label').textContent = this.busy ? (this.queued ? 'В ОЧЕРЕДИ' : 'В ОЧЕРЕДЬ') : (s.pending ? 'ПРОВЕРИТЬ' : 'КРУТИТЬ');
    if (s.pending) b.btn.setAttribute('aria-label','Проверить предыдущее вращение');
    if (this.busy) b.btn.setAttribute('aria-label', 'Добавить следующее вращение для подтверждения');
    if (!online) { msg = 'Нет связи. Новые вращения приостановлены.'; off = true; }
    else if (s.pending) { msg = 'Проверьте статус предыдущего вращения.'; }
    else if (!s.available) { msg = 'Ведущий приостановил вращения.'; off = true; }
    else if (s.balance != null && s.balance < s.price) { msg = 'Недостаточно токенов. Получите токены, чтобы продолжить.'; off = true; }
    if ((!online || !this.busy) && msg) b.msg.textContent = msg;
    else if (!this.busy && !this.keepMsg) b.msg.textContent = '';
    b.btn.classList.toggle('busy', this.busy);
    b.btn.disabled = off;
    this.root.querySelector('.funding').hidden = s.balance == null || s.balance >= s.price || this.busy || !s.available;
    document.dispatchEvent(new CustomEvent('wheel-state', { detail: s }));
  }
  resize() {
    const w = Math.min(this.el.stage.parentElement.clientWidth - 32, 380);
    const size = Math.max(180, w || 300);
    this.size = size; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.el.cv, this.el.glow, this.el.lights]) {
      if (!c) continue;
      c.width = size * this.dpr; c.height = size * this.dpr; c.style.width = size + 'px'; c.style.height = size + 'px';
    }
    if (this.el.fx) {
      this.el.fx.width = this.el.fx.height = Math.round(size * 1.6 * this.dpr);
      Object.assign(this.el.fx.style, {width: size * 1.6 + 'px', height: size * 1.6 + 'px', left: -size * 0.3 + 'px', top: -size * 0.3 + 'px'});
    }
    if (this.el.glaze) Object.assign(this.el.glaze.style, {left: '6px', top: '6px', width: size - 12 + 'px', height: size - 12 + 'px'});
    this.el.stage.style.width = size + 'px'; this.el.stage.style.height = size + 'px';
    this.el.stage.style.setProperty('--hub', Math.max(92, Math.round(size * 0.29)) + 'px');
    this.draw();
  }
  // Drawn once per state/size/skin change; while spinning only the CSS rotation changes.
  draw() {
    if (!this.state || !this.size) return;
    const items = this.state.items, s = this.size;
    this.colors = this.skin.colors(items);
    const ctx = this.el.cv.getContext('2d');
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, s, s);
    this.skin.draw(ctx, s, items, this.colors);
    if (this.el.glow) { const g = this.el.glow.getContext('2d'); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); drawHighlight(g, s, this.skin, items.length); }
    this.setRot();
  }
  setRot() { if (this.el?.cv) this.el.cv.style.transform = `rotate(${this.R}rad)`; }
  // ---- rim lights and celebration ----
  setLights(mode) { this.lightMode = mode; this.lightT0 = performance.now() / 1000; }
  runLights() {
    if (this.lightsRaf) cancelAnimationFrame(this.lightsRaf);
    this.lightsRaf = 0;
    if (!this.skin.lights || !this.el.lights) return;
    let last = 0;
    const loop = now => {
      this.lightsRaf = requestAnimationFrame(loop);
      if (document.hidden || !this.size || !this.host.isConnected || now - last < 33) return;
      last = now; this.drawLights(now / 1000);
    };
    this.lightsRaf = requestAnimationFrame(loop);
  }
  drawLights(time) {
    const L = this.skin.lights, S = this.size, ctx = this.el.lights.getContext('2d'), {R, rimW} = this.skin.rim(S);
    const rr = R - rimW / 2, N = L.count, cx = S / 2, cy = S / 2, since = time - this.lightT0;
    if (this.lightMode !== 'idle' && this.lightMode !== 'spin' && since > 4.5) this.lightMode = 'idle';
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, S, S); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      const th = -Math.PI / 2 + (i + 0.5) / N * TAU, x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr;
      const b = bulbLevel({mode: this.lightMode, since, time, rotation: this.R, i, count: N}), c = L.colors[i % L.colors.length];
      const [r, g, bl] = [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), gr = L.size * (3 + 2.2 * b);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, gr);
      glow.addColorStop(0, `rgba(${r},${g},${bl},${0.55 * b})`); glow.addColorStop(1, `rgba(${r},${g},${bl},0)`);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, gr, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(${Math.round(r + (255 - r) * 0.55 * b)},${Math.round(g + (255 - g) * 0.55 * b)},${Math.round(bl + (255 - bl) * 0.55 * b)},${0.3 + 0.7 * b})`;
      ctx.beginPath(); ctx.arc(x, y, L.size, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  celebrate(kind) {
    this.el.glow?.classList.add('on');
    if (this.skin.lights) { this.setLights(kind === 'jackpot' ? 'jackpot' : kind === 'none' ? 'none' : 'win'); return; }
    if (kind !== 'none' && !this.reduced && this.el.fx) this.confetti(kind === 'jackpot' ? 70 : 38);
  }
  confetti(count) {
    const W = this.el.fx.width, ctx = this.el.fx.getContext('2d'), dpr = this.dpr, ox = W / 2, oy = W / 2 - (this.size / 2 - 24) * dpr;
    const cols = [...new Set(this.colors.filter((c, i) => this.state.items[i].kind !== 'none')), this.skin.ui.accent];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2, sp = (130 + Math.random() * 190) * dpr;
      this.particles.push({x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: (3 + Math.random() * 3) * dpr,
        c: cols[i % cols.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, life: 0, round: Math.random() < 0.45});
    }
    if (this.fxRunning) return;
    this.fxRunning = true; let prev = performance.now();
    const step = now => {
      const dt = Math.min(0.04, (now - prev) / 1000); prev = now; ctx.clearRect(0, 0, W, W);
      this.particles = this.particles.filter(p => (p.life += dt) < 1.5);
      for (const p of this.particles) {
        p.vy += 520 * dpr * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        ctx.globalAlpha = Math.max(0, 1 - p.life / 1.5); ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.r * 0.7, 0, TAU); ctx.fill(); } else ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (this.particles.length) requestAnimationFrame(step); else { this.fxRunning = false; ctx.clearRect(0, 0, W, W); }
    };
    requestAnimationFrame(step);
  }
  textOn(hexColor) { return globalThis.WheelHostTheme.textOn(hexColor); }
  animateTo(idx) {   // чисто косметика: итог уже определён сервером
    return new Promise((resolve) => {
      const n = this.state.items.length, a = TAU / n;
      // Land at the centre, never stage a near miss.
      if (this.reduced || this.skipSpin) { this.R = restingAngle(idx, n); this.setRot(); resolve(); return; }
      const plan = spinPlan({from: this.R, index: idx, count: n, turns: 5 + Math.floor(Math.random() * 2)});
      this.sound.spin(plan); // clicks are scheduled on the audio clock, not per frame
      this.setLights?.('spin');
      const pointer = this.el.pointer, flap = this.skin.flap ?? 14, t0 = performance.now();
      let sector = Math.floor(this.R / a), pa = 0, pv = 0, prev = t0;
      const step = (now) => {
        try {
          const t = (now - t0) / 1000, dt = Math.min(0.05, (now - prev) / 1000); prev = now;
          this.R = plan.at(Math.min(t, plan.duration)); this.setRot();
          const k = Math.floor(this.R / a);
          if (k !== sector) { pa = (k > sector ? -1 : 1) * flap; pv = 0; sector = k; } // the flapper is pushed back
          pv += (-900 * pa - 30 * pv) * dt; pa += pv * dt;
          if (pointer) pointer.style.transform = `rotate(${pa}deg)`;
          if (t < plan.duration) { requestAnimationFrame(step); return; }
          this.R = plan.final; this.setRot();
          if (pointer) pointer.style.transform = '';
          resolve();
        } catch { resolve(); } // Presentation failure must still reveal the recorded receipt.
      };
      requestAnimationFrame(step);
    });
  }

  // ---- вращение ----
  async spin() {
    if (!this.state || this.verifying || document.hidden || navigator.onLine === false) return;
    if (this.busy) {
      if (!this.queued) {
        this.queued = true; this.render();
        this.el.msg.textContent = 'Следующее вращение потребует подтверждения.';
      }
      return;
    }
    if (!this.el.res.hidden || (!this.state.pending && (!this.state.available || (this.state.balance != null && this.state.balance < this.state.price)))) return;
    this.busy = true; this.queued = false; this.keepMsg = false;
    this.el.reveal.disabled = true;
    const intent = new AbortController();
    this.intent = intent;
    this.sound.unlock();
    this.render(); this.el.msg.textContent = 'Проверяем связь…';
    const req = { version:this.state.version, price:this.state.price, viewerNonce:this.state.viewerNonce, configHash:this.state.configHash, checkOnly:this.state.pending, epoch:this.state.epoch?.id, nonce:this.state.epoch?.nextNonce, key:uid(),
      clientSeed:this.el.cseed.value.trim() || 'anon', viewerId:this.viewerId, signal:intent.signal };
    this.emit('spin.requested', { key: req.key, viewerId: this.viewerId });
    let res;
    const timeout = setTimeout(() => intent.abort(), 6000);
    try {
      res = await this.server.spin(req);
    } catch (e) {
      const texts = { price_changed:'Цена изменилась. Проверьте условия.', wheel_updated:'Условия изменились. Проверьте колесо.', intent_expired:'Время запроса истекло. Подтвердите новую цену.', WHEEL_UPDATED:'Колесо обновилось. Проверьте новые условия. Токены не списаны.', INSUFFICIENT_FUNDS: 'Не хватает токенов.',
        JURISDICTION_BLOCKED: 'Ведущий приостановил вращения.', SPIN_IN_PROGRESS: 'Предыдущее вращение ещё идёт.' };
      this.queued = false;
      this.el.msg.textContent = this.server.pending ? 'Статус пока неизвестен. Проверьте предыдущее вращение.' :
        e.code === 'INTENT_CLOSED' ? e.message : e.name === 'AbortError' || e.code === 'OFFLINE' ? 'Связь прервана. Вращение отменено до списания.' :
        texts[e.code] || 'Проверьте результат в истории вращений.';
      this.keepMsg = true;
      try { await this.refresh(); } catch { this.state.pending = this.server.pending; }
      this.busy = false; this.queued = false; this.el.reveal.disabled = false;
      this.render(); return;
    } finally { clearTimeout(timeout); if (this.intent === intent) this.intent = null; }
    if(res.items)this.state.items=res.items;
    const item = this.state.items[res.itemIndex];
    this.el.msg.textContent = 'Колесо крутится…';
    this.el.glow?.classList.remove('on');
    this.emit('spin.started', { spinId: res.id, viewerId: this.viewerId, price: res.price });
    await this.animateTo(res.itemIndex).catch(() => {});
    if (!document.hidden) this.sound.land(item.kind);
    this.celebrate?.(item.kind);
    // Let the highlighted sector and the rim show for a moment before the card covers the wheel.
    if (!this.reduced && !document.hidden) await new Promise(r => setTimeout(r, 900));
    this.busy = false; if (this.el) this.el.reveal.disabled = false;
    this.showResult(item, res);
    // В продакшене сервер публикует «выпало» в чат с reveal_at = конец анимации, чтобы не спойлерить итог.
    this.emit('spin.resolved', { spinId: res.id, viewerId: this.viewerId, price: res.price,
      item: { id: item.id, title: item.title, menu: item.menu, kind: item.kind },
      proof: { epochId: res.epochId, commit: res.commit, nonce: res.nonce, clientSeed: res.clientSeed } });
    this.keepMsg = false; this.el.msg.textContent = '';
    try { await this.refresh(); } catch { this.queued = false; this.render(); }
  }
  showResult(item, res) {
    this.el.card.classList.toggle('jp', item.kind === 'jackpot');
    this.el.prize.textContent = item.kind === 'jackpot' ? `Особый приз: ${item.title}` : item.title;
    this.el.card.querySelector('h3').textContent = item.kind==='none'?'Вращение завершено':'Ваш приз';
    this.el.chips.innerHTML = `<span>Вы заплатили ${tk(res.price)}</span>`;
    this.el.res.hidden = false; this.el.close.focus();
  }
  closeResult() { this.el.res.hidden = true; this.queued = false; if (this.state) this.render(); }

  // ---- provably fair ----
  async revealAndVerify() {
    if (this.busy || this.verifying) return;
    this.verifying = true; this.render();
    const out = this.el.vlog; out.innerHTML = '';
    const line = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; out.appendChild(d); };
    this.el.reveal.disabled = true;
    try {
      const r = await this.server.revealEpoch();
      const hashOk = (await sha256Hex(r.seed)) === r.commit && r.commit === this.state.epoch.commit;
      line(hashOk ? 'ok' : 'bad', `${hashOk ? '✓' : '✗'} Серия ${r.epochId}: SHA-256(seed) совпадает с опубликованным хэшем`);
      if (!r.spins.length) line('', 'В этой серии не было вращений.');
      for (const sp of r.spins) {
        const ppm = await rollPpm(r.seed, sp.clientSeed, sp.nonce);
        const proofItems=sp.itemsSnapshot||this.state.items;
        const idx = pickIndex(proofItems, ppm), ok = proofItems[idx].id === sp.itemId && sp.commit === r.commit;
        line(ok ? 'ok' : 'bad', `${ok ? '✓' : '✗'} nonce ${sp.nonce}: число ${ppm} → «${proofItems[idx].label}»`);
      }
      this.el.cseed.value = hex(crypto.getRandomValues(new Uint8Array(4)));
      await this.refresh();
    } catch (e) { line('bad', e.message); } finally { this.verifying = false; this.el.reveal.disabled = false; this.render(); }
  }
}


export {PrizeWheel, SKINS};
