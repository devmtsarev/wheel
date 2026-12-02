'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {startApp,streamCall,MENU,PLATFORM} = require('./helpers');
const {issueWidgetToken,sign} = require('../src/sign');

test('50 identical or competing requests reserve one place per viewer, within model capacity', async t => {
  const {app,call,tp} = await startApp();
  t.after(() => app.stop());
  const wheel = (await call('POST','/v1/wheels',{model_id:'m',items:MENU})).body;
  await call('PUT','/v1/models/m/stream',{queue_limit:2});
  const auth = issueWidgetToken(PLATFORM.widget_secret,{viewer_id:'a',wheel_id:wheel.id});
  const body = {wheel_id:wheel.id,client_seed:'click-0001',shown_price:wheel.current_price};
  const buy = (idem,token=auth,terms=body) => call('POST','/v1/spins',terms,{idem,auth:token});
  const first = await Promise.all(Array.from({length:50},() => buy('one')));
  assert.ok(first.every(r => r.status===201 && r.body.id===first[0].body.id));
  const burst = await Promise.all(Array.from({length:50},(_,i) => buy('other'+i)));
  assert.ok(burst.every(r => r.body.code==='spin_in_progress'));
  assert.equal((await buy('one',auth,{...body,shown_price:2})).body.code,'idempotency_conflict');
  const other = issueWidgetToken(PLATFORM.widget_secret,{viewer_id:'b',wheel_id:wheel.id});
  assert.equal((await call('GET','/v1/spins/intent?key=one',undefined,{auth:other})).body.spin,null);
  assert.equal((await buy('one',other,{...body,accept_before:Date.now()-1})).body.code,'intent_expired');
  const second = await buy('second',other);
  assert.equal(second.status,201);
  assert.notEqual(first[0].body.id,second.body.id);
  assert.equal((await call('GET','/v1/wheels/'+wheel.id+'/public',undefined,{auth})).body.paused,true);
  assert.equal(tp.events.filter(e => e.type==='spin.requested').length,2);
  await call('POST','/v1/spins/'+first[0].body.id+'/cancel',{});
  assert.equal((await call('GET','/v1/wheels/'+wheel.id+'/public',undefined,{auth})).body.paused,false);
  assert.equal((await buy('late-tab',auth,{...body,shown_nonce:0})).body.code,'wheel_updated');
});

test('lost purchase reply and service restart recover the original receipt without another POST', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'spin-intent-'));
  const database = path.join(dir,'wheel.sqlite');
  let service = await startApp({database,transport: async () => ({status:503})});
  t.after(() => { service.app.stop(); fs.rmSync(dir,{recursive:true,force:true}); });
  const wheel = (await service.call('POST','/v1/wheels',{model_id:'m',items:MENU})).body;
  const token = issueWidgetToken(PLATFORM.widget_secret,{viewer_id:'v',wheel_id:wheel.id});
  let purchases = 0, offline = false, spinId;
  const storageMap = new Map();
  const storage = {getItem:k=>storageMap.get(k)??null,setItem:(k,v)=>storageMap.set(k,v),removeItem:k=>storageMap.delete(k)};
  const locks = {request:(_name,_options,fn)=>fn({})};
  const request = async (url,opts={}) => {
    if (offline) throw new TypeError('unreachable');
    if (url.startsWith('/widget-token?')) return Response.json({token});
    const buy = opts.method==='POST';
    const r = await service.call(opts.method||'GET',url,buy?JSON.parse(opts.body):undefined,
      {auth:token,idem:opts.headers['idempotency-key']});
    if (buy) { purchases++; spinId=r.body.id; throw new TypeError('response lost'); }
    return Response.json(r.body,{status:r.status});
  };
  const {remotePlayer} = await import('../../experience/player/remote.js');
  const player = remotePlayer(wheel.id,{storage,request,locks});
  const terms = await player.getState();
  const click = {...terms,key:'intent-key',clientSeed:'intent-seed',signal:new AbortController().signal};
  offline = true;
  await assert.rejects(player.spin(click),/unreachable/);
  assert.equal(purchases,0);
  offline = false;
  await assert.rejects(player.spin(click),/response lost/);
  assert.ok(player.pending);
  const eventId = [...service.app.store.outbox.keys()][0];
  service.app.stop();
  service = await startApp({database});
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(service.tp.events.some(e => e.event_id === eventId));
  const confirmations = await Promise.all(Array.from({length:5},() =>
    service.call('POST','/v1/spins/'+spinId+'/commit',{paid_amount:terms.price},{idem:'wallet-confirm'})));
  assert.ok(confirmations.every(r => r.status === 200 && r.body.result.queue_item_id === confirmations[0].body.result.queue_item_id));
  const reopened = remotePlayer(wheel.id,{storage,request,locks});
  assert.equal((await reopened.getState()).pending,true);
  const receipt = await reopened.spin({...click,checkOnly:true,key:'different-click'});
  assert.equal(receipt.id,spinId);
  assert.equal(reopened.pending,false);
  await assert.rejects(reopened.spin({...click,checkOnly:true}),{code:'INTENT_CLOSED'});
  assert.equal(purchases,1);
  assert.equal(service.app.store.queueOf('m').length,1);
});

test('mock wallet reconciles a lost commit reply after restart and debits only once', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'wheel-wallet-'));
  const modulePath = require.resolve('../mock-platform');
  process.env.WHEEL_WALLET_DB = path.join(dir,'wallet.sqlite');
  t.after(() => { delete process.env.WHEEL_WALLET_DB; fs.rmSync(dir,{recursive:true,force:true}); });
  let mock = require(modulePath);
  let lose = true;
  t.mock.method(globalThis,'fetch',async () => {
    if (lose) { lose=false; throw new Error('reply lost'); }
    return Response.json({status:'committed',result:{item_name:'Prize'}});
  });
  const pl = Object.values(require('../config.json').platforms)[0];
  async function send() {
    const route = new URL(pl.webhook_url).pathname;
    const body = JSON.stringify({event_id:'evt',spin_id:'s',type:'spin.requested',viewer_id:'v',price:50,
      expires_at:new Date(Date.now()+60000).toISOString()});
    const {timestamp,signature} = sign(pl.webhook_secret,'POST',route,body);
    return streamCall(mock.server,'POST',route,{'x-wheel-signature':signature,'x-wheel-timestamp':timestamp},body);
  }
  assert.equal((await send()).status,503);
  assert.equal(mock.balances.get('v'),950);
  delete require.cache[modulePath];
  mock = require(modulePath);
  assert.equal((await send()).status,200);
  assert.equal((await send()).status,200);
  assert.equal(mock.balances.get('v'),950);
});

test('a lost request that never reached the API expires without being submitted on reconnect', async () => {
  const {remotePlayer} = await import('../../experience/player/remote.js');
  const saved = new Map(), calls = [];
  const storage = {getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  let now = 12345;
  const request = async(url,opts) => {
    calls.push(opts?.method || 'GET');
    if (url.startsWith('/widget-token')) return Response.json({token:'test'});
    if (url.includes('/public')) return Response.json({viewer_id:'v',wheel_id:'w',server_time:now,viewer_nonce:0,
      current_price:20,content_hash:'hash',items:[]});
    if (url.startsWith('/v1/spins/intent?')) return Response.json({server_time:now,spin:null});
    throw new Error('connection lost before delivery');
  };
  const player = remotePlayer('w',{request,storage,locks:{request:(_key,_opts,fn)=>fn({})}});
  const req = {...await player.getState(),key:'A',signal:new AbortController().signal};
  await assert.rejects(player.spin(req),/before delivery/);
  now+=6000;
  await assert.rejects(player.spin({...req,checkOnly:true}),{code:'INTENT_CLOSED'});
  assert.equal(player.pending,false);
  assert.equal(calls.filter(method=>method==='POST').length,1);
});

test('the widget marks the jackpot by the role from the public wheel', async () => {
  const {remotePlayer} = await import('../../experience/player/remote.js');
  const request = async url => url.startsWith('/widget-token') ? Response.json({token:'t'}) :
    Response.json({viewer_id:'v',wheel_id:'w',server_time:1,viewer_nonce:0,current_price:20,content_hash:'h',items:[
      {name:'Спасибо',price:5,ppm:600000,role:'consolation'},{name:'Танец',price:40,ppm:390000,role:'regular'},
      {name:'Особый номер',price:500,ppm:10000,role:'jackpot'}]});
  const state = await remotePlayer('w',{request,storage:{getItem:()=>null}}).getState();
  assert.deepEqual(state.items.map(i => i.kind),['regular','regular','jackpot']);
});
