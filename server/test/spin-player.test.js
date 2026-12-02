'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('50 taps require one purchase and one explicit confirmation; disconnect clears the queue', async t => {
  const {PrizeWheel} = await import('../../experience/player/original-wheel.js');
  const listeners = new Map(), elements = new Map(), receipts = [];
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector,{
      classList:{toggle(){},add(){},remove(){}}, attributes:{}, hidden:true, style:{},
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
  const {spinPlan} = await import('../../experience/player/spin-motion.js');
  const memory = new Map(), starts = [], gains = [];
  const param = () => ({value:1,setValueAtTime(){},exponentialRampToValueAtTime(){},setValueCurveAtTime(){}});
  const node = extra => ({connect(){},disconnect(){},...extra});
  globalThis.localStorage = {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
  globalThis.window = {AudioContext:class {
    state='running';currentTime=1;sampleRate=8000;destination={};
    createGain(){const n=node({gain:param()});gains.push(n);return n;}
    createOscillator(){return node({frequency:param(),detune:param(),start(time){starts.push(time);},stop(){}});}
    createBufferSource(){return node({start(time){starts.push(time);},stop(){}});}
    createBiquadFilter(){return node({frequency:param(),Q:param()});}
    createBuffer(){return {getChannelData:()=>new Float32Array(8)};}
  }};
  t.after(()=>{delete globalThis.localStorage;delete globalThis.window;});
  const sound = spinSound();
  assert.equal(sound.muted,false); // sound is on by default
  sound.unlock();
  const plan = spinPlan({from:0,index:2,count:8});
  assert.equal(sound.spin(plan),true);
  assert.ok(starts.length > plan.clicks.length); // every click plus the wind
  sound.land('jackpot');
  const scheduled = starts.length;
  sound.toggle();
  assert.equal(gains[0].gain.value,0);
  assert.equal(sound.spin(plan),false); sound.land('prize');
  assert.equal(starts.length,scheduled);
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

test('full motion schedules a click per boundary and lands on the same sector as reduced motion', async t => {
  const {PrizeWheel} = await import('../../experience/player/original-wheel.js');
  const frames = [];
  globalThis.requestAnimationFrame = fn => frames.push(fn);
  globalThis.document = {hidden:false};
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.document;});
  let plan;
  const wheel = {R:1.2,state:{items:Array(8)},el:{pointer:{style:{}}},skin:{flap:12},
    setRot(){},setLights(){},sound:{spin(p){plan=p;}}};
  const start=performance.now();
  const done=PrizeWheel.prototype.animateTo.call(wheel,3);
  for(let ms=16;frames.length;ms+=16) frames.shift()(start+ms);
  await done;
  const turned = wheel.R - 1.2, a = 2*Math.PI/8;
  // one click for every sector boundary that passed the pointer, minus those merged at top speed
  assert.ok(plan.clicks.length > 8 && plan.clicks.length <= Math.ceil(turned/a) + 2);
  assert.ok(plan.clicks.every((c,i,all)=>i===0||c.t-all[i-1].t>=0.024));
  const angle = wheel.R % (2*Math.PI);
  wheel.reduced=true;
  await PrizeWheel.prototype.animateTo.call(wheel,3);
  assert.ok(Math.abs(wheel.R-angle)<1e-9);
  assert.ok(Math.abs(wheel.R-(2*Math.PI-3.5*Math.PI/4))<1e-9);
});
