import {menuFor,widgetItems,read,spin,topUp,subscribe,esc,time,ensureEpoch,revealEpoch,sessionSpent} from '../shared/store.js';
import {sha256Hex} from '../shared/fairness.js';
import {remotePlayer} from './remote.js';
import {PrizeWheel,SKINS} from './original-wheel.js';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const parentOrigin=params.get('parentOrigin');
// The platform picks the skin for its whole site (embed data-wheel-skin). spin=skip is a test switch only.
let skin=SKINS[params.get('skin')]?params.get('skin'):'velvet';
const skipSpin=params.get('spin')==='skip';
function send(type,payload){if(parentOrigin&&parentOrigin!=='null')parent.postMessage({source:'wheel-player',type,payload},parentOrigin);}
let wheel;
// Page chrome (header, details panel) uses the skin's colours too.
function paintPage(name){
  const ui=SKINS[name].ui;
  for(const key of ['bg','panel','ink','muted','accent','accent-ink','gold','line'])document.documentElement.style.setProperty('--wheel-'+key,ui[key]);
  document.querySelectorAll('[data-skin]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.skin===name)));
}
paintPage(skin);
window.addEventListener('message',event=>{
  if (event.source===parent && event.origin===parentOrigin && event.data?.source==='wheel-host' && event.data.type==='closed') wheel?.cancelIntent();
});
function closeCurrentView(){if(wheel&&!wheel.el.res.hidden){wheel.closeResult();return;}if(wheel?.detailsOpen){wheel.setDetails(false);return;}wheel?.cancelIntent();send('close');}
$('close').onclick=closeCurrentView;document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeCurrentView();}});
try{
  const liveWheel = new URLSearchParams(location.search).get('wheel');
  if (!liveWheel) await ensureEpoch();

  const server=liveWheel ? remotePlayer(liveWheel) : {async getState(){const s=read(),items=widgetItems(menuFor(s));const configHash=(await sha256Hex(JSON.stringify(items.map(i=>[i.id,i.menu,i.ppm])))).slice(0,12);return {available:!s.paused&&!s.pricingError,version:'v'+s.version,configHash,price:s.price,items,balance:s.balance,spent:sessionSpent(s),epoch:{id:s.epoch.id,commit:s.epoch.commit,nextNonce:s.epoch.nextNonce}};},async spin(req) {
    // Probe the origin that actually serves this browser-local demo. Never queue a purchase for reconnect.
    try {
      const response = await fetch(location.pathname, {method:'HEAD', cache:'no-store', signal:req.signal});
      if (!response.ok) throw new Error('unreachable');
    } catch { throw Object.assign(new Error('Нет связи'), {code:'OFFLINE'}); }
    req.signal.throwIfAborted();
    let x;
    try { x = await spin(req.key,req.clientSeed,Number(req.version.slice(1)),req); }
    catch (error) {
      // A subscriber can fail after setItem has already committed the receipt.
      x = read().spins.find(receipt => receipt.key === req.key);
      if (!x) throw error;
    }
    const items=x.itemsSnapshot||widgetItems(menuFor(read()));
    return {...x,items,itemIndex:items.findIndex(i=>i.id===x.prize.id)};
  },revealEpoch};
  const host=$('host');wheel=new PrizeWheel(host,{server,skin,viewerId:'demo-viewer',skipSpin});
  if (liveWheel) {
    $('topup').hidden = true;
    document.querySelectorAll('[data-skin]').forEach(b => b.hidden = true);
    document.querySelector('.demo-foot').hidden = true;
    wheel.root.querySelector('.fair').hidden = true;
  }
  async function history(){
    if(wheel.busy)return;
    if (liveWheel) {
      try {
        const spins = await server.history();
        const status = {requested:'Ожидает подтверждения',expired:'Истекло',cancelled:'Отменено'};
        const rows = spins.slice(-5).reverse().map(s => {
          const row = document.createElement('p');
          row.textContent = s.result ? s.result.item_name + ' · ' + s.paid_price + ' ток.' : status[s.status];
          return row;
        });
        $('history').replaceChildren(...rows);
        if (!rows.length) $('history').textContent = 'Вращений пока нет.';
      } catch { $('history').textContent = 'История недоступна. Проверьте соединение.'; }
      return;
    }
    $('history').innerHTML=read().spins.slice(-5).reverse().map(x=>`<div class="history-item"><div>${esc(x.prize.title||x.prize.name)}<div class="sub">${time(x.at)} · ${x.price} токенов</div></div><span>${x.status==='no-prize'?'Без приза':x.status==='completed'?'Выполнено':x.status==='rejected'?'Возврат':'В очереди'}</span></div>`).join('')||'<p class="sub">Здесь появятся ваши призы.</p>';}
  if (!liveWheel) subscribe(()=>{if(!wheel.verifying&&!wheel.busy)wheel.refresh().catch(e=>$('message').textContent=e.message);history();});
  host.addEventListener('prizewheel',e=>{if(e.detail.type==='details.toggle'){const open=e.detail.payload.open;if(open)history();$('extras').hidden=!open;document.body.classList.toggle('details-open',open);$('view-title').textContent=open?'Детали колеса':'';$('close').setAttribute('aria-label',open?'Close details':'Close wheel');window.scrollTo(0,0);}if(e.detail.type==='wallet.request')$('topup').click();if(e.detail.type==='spin.resolved'){history();const p=e.detail.payload;send('spin.resolved',{spinId:p.spinId,prizeId:p.item.id,price:p.price});}});
  $('topup').onclick=async()=>{try{await topUp();$('message').textContent='Добавлено 200 демо-токенов.';}catch(e){$('extras').hidden=false;$('message').textContent=e.message;}};
  // Local demo only: compare skins. A live widget shows the platform's choice.
  document.querySelectorAll('[data-skin]').forEach(b=>b.onclick=()=>{skin=b.dataset.skin;wheel.setSkin(skin);paintPage(skin);});
  await wheel.ready;history();send('ready');
  if (liveWheel) {
    const update = () => { if (!wheel.busy && !document.hidden) wheel.refresh().catch(() => {}); };
    window.addEventListener('online',update);
    window.addEventListener('storage',update);
  }

}catch(e){
  $('extras').hidden=false;$('message').textContent=e.message;
  window.addEventListener('online',()=>location.reload(),{once:true});
}
