'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('50 taps require one purchase and one explicit confirmation; disconnect clears the queue', async t => {
  const {PrizeWheel} = await import('../../experience/player/original-wheel.js');
  const listeners = new Map(), elements = new Map(), receipts = [];
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector,{
      classList:{toggle(){},add(){},remove(){}}, attributes:{}, hidden:true,
      querySelector:element, setAttribute(k,v){this.attributes[k]=v;},focus(){},addEventListener(){},
    });
    return elements.get(selector);
  }
  const host = {attachShadow:()=>element('root'),style:{setProperty(){}},dispatchEvent(){}};
  globalThis.window = {addEventListener(k,fn){listeners.set(k,fn);}};
  globalThis.document = {dispatchEvent(){},addEventListener(){},hidden:false};
  globalThis.ResizeObserver = class {observe(){}};
  globalThis.matchMedia = () => ({matches:true});
  t.after(() => { for (const k of ['window','document','ResizeObserver','matchMedia']) delete globalThis[k]; });
  t.mock.method(PrizeWheel.prototype,'resize',()=>{});
  t.mock.method(PrizeWheel.prototype,'animateTo',async()=>{});
  let finish;
  const server = {
    async getState(){return {version:'v1',price:30,available:true,balance:400,epoch:{id:1,nextNonce:receipts.length},
      items:[{id:'prize',title:'Приз',menu:10,ppm:1000000}]};},
    spin(req){receipts.push(req);return new Promise(resolve=>{finish=()=>resolve({id:req.key,price:30,itemIndex:0});});},
  };
  const wheel = new PrizeWheel(host,{server});
  await wheel.ready;
  const first = wheel.spin();
  await Promise.all(Array.from({length:49},()=>wheel.spin()));
  assert.equal(receipts.length,1);
  assert.equal(wheel.queued,true);
  finish(); await first;
  assert.equal(wheel.el.next.hidden,false);
  assert.match(wheel.el.next.textContent,/30/);
  assert.equal(receipts.length,1);
  wheel.el.next.onclick();
  assert.equal(receipts.length,2);
  assert.notEqual(receipts[0].key,receipts[1].key);
  await wheel.spin();
  listeners.get('offline')();
  assert.equal(receipts[1].signal.aborted,true);
  assert.equal(wheel.queued,false);
  finish();
  await new Promise(resolve=>setImmediate(resolve));
  listeners.get('online')();
  assert.equal(wheel.el.next.hidden,true);
  assert.equal(receipts.length,2);
});

test('mute silences scheduled audio and survives reopening the player', async t => {
  const {spinSound} = await import('../../experience/player/spin-sound.js');
  const memory = new Map(), notes = [], gains = [];
  const param = () => ({value:1,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  globalThis.localStorage = {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
  globalThis.window = {AudioContext:class {
    state='running';currentTime=1;
    createGain(){const node={gain:param(),connect(){},disconnect(){}};gains.push(node);return node;}
    createOscillator(){return {frequency:param(),connect(){},start(time){notes.push(time);},stop(){}};}
  }};
  t.after(()=>{delete globalThis.localStorage;delete globalThis.window;});
  const sound = spinSound();
  sound.unlock();sound.tick();sound.land(true);
  assert.equal(notes.length,3);
  sound.toggle();
  assert.equal(gains[0].gain.value,0);
  sound.tick();sound.land(true);
  assert.equal(notes.length,3);
  assert.ok(spinSound().muted);
});

test('SQLite ledger discards changes on error and preserves committed entries across opens', () => {
  const {openJournal} = require('../src/journal');
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'spin-rollback-'));
  const file = path.join(dir,'ledger.sqlite');
  const first = openJournal(file,{balance:50,receipts:[]}), second = openJournal(file,{});
  try {
    assert.throws(()=>first.write(s=>{s.balance-=10;s.receipts.push('failed');throw Error('failure');}));
    assert.deepEqual(second.read(),{balance:50,receipts:[]});
    first.write(s=>{s.balance-=10;s.receipts.push('ok');});
    assert.deepEqual(second.read(),{balance:40,receipts:['ok']});
  } finally {first.close();second.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('full motion ticks at sector boundaries and lands on the same sector as reduced motion', async t => {
  const {PrizeWheel} = await import('../../experience/player/original-wheel.js');
  const frames = [];
  globalThis.requestAnimationFrame = fn => frames.push(fn);
  globalThis.document = {hidden:false};
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.document;});
  const wheel = {R:1.2,state:{items:Array(8)},el:{stage:{classList:{add(){}}}},
    draw(){},sound:{tick(){ticks++;}},root:{querySelector:()=>({animate(){}})}};
  let ticks=0;
  const start=performance.now();
  const done=PrizeWheel.prototype.animateTo.call(wheel,3);
  for(let ms=16;frames.length;ms+=16) frames.shift()(start+ms);
  await done;
  const angle = wheel.R % (2*Math.PI);
  assert.ok(ticks>8);
  wheel.reduced=true;
  const before=ticks;
  await PrizeWheel.prototype.animateTo.call(wheel,3);
  assert.ok(Math.abs(wheel.R-angle)<1e-9);
  assert.ok(Math.abs(wheel.R-(2*Math.PI-3.5*Math.PI/4))<1e-9);
  assert.equal(ticks,before);
});
