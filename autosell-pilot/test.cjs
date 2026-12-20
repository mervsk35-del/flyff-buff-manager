'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const engine=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const ctx=vm.createContext({});
vm.runInContext(engine+'\nthis.api={makeState,advance,stop,eligible,steps,beginTimed,timedAdvance,addMockLoot,validateTiming};',ctx);
const {makeState,advance,stop,eligible,steps,beginTimed,timedAdvance,addMockLoot,validateTiming}=ctx.api;
function run(s){for(let i=0;i<steps.length+2;i++)advance(s);return s;}
test('successful sale preserves locked and unmarked items, returns and restarts',()=>{
 const s=makeState(), keep=s.items.filter(i=>i.locked||!i.junk).map(i=>i.id), n=eligible(s).length, p=s.penya, earned=eligible(s).reduce((a,i)=>a+i.price,0);run(s);
 assert.equal(s.status,'complete');assert.equal(s.sold,n);assert.equal(s.penya,p+earned);assert.equal(s.items.length,195-n);assert.ok(keep.every(id=>s.items.some(i=>i.id===id)));assert.equal(s.location,'Azria farming spot');assert.equal(s.hunt,true);
});
for(const scenario of ['wrongCharacter','teleport','merchant','shop','sale','return','hunt'])test('fail closed: '+scenario,()=>{
 const s=run(makeState({scenario}));assert.equal(s.status,'error');const before=JSON.stringify(s);advance(s);assert.equal(JSON.stringify(s),before);
 if(!['return','hunt'].includes(scenario)){assert.equal(s.penya,11000000);assert.equal(s.items.length,195);}
});
test('below threshold remains hunting',()=>{const s=run(makeState({usage:159}));assert.equal(s.status,'waiting');assert.equal(s.hunt,true);assert.equal(s.stage,0);});
test('no junk remains hunting',()=>{const s=run(makeState({scenario:'noJunk'}));assert.equal(s.status,'waiting');assert.equal(s.hunt,true);});
test('stop is terminal at every stage',()=>{for(let i=0;i<steps.length;i++){const s=makeState();for(let j=0;j<i;j++)advance(s);stop(s);const before=JSON.stringify(s);advance(s);assert.equal(s.status,'stopped');assert.equal(JSON.stringify(s),before);}});
test('validation rejects unsafe inputs',()=>{for(const usage of [-1,241,1.5,NaN])assert.throws(()=>makeState({usage}));for(const threshold of [0,101,5.5,NaN])assert.throws(()=>makeState({threshold}));});
test('sale verification detects removed protected item',()=>{const s=makeState();for(let i=0;i<6;i++)advance(s);s.items.pop();advance(s);assert.equal(s.status,'error');});
test('sale preconditions guard against changed character',()=>{const s=makeState();for(let i=0;i<5;i++)advance(s);s.character='Other character';advance(s);assert.equal(s.status,'error');assert.equal(s.penya,11000000);});

function clockRun(s, max=40){
  for(let i=0;i<max&&s.status==="running";i++){
    const p=s.pending;timedAdvance(s,Math.min(p.responseAt,p.deadline??Infinity));
  }
  return s;
}
test('timed normal trip waits for simulated confirmations',()=>{
  const s=beginTimed(makeState(),{},0);
  timedAdvance(s,2999);assert.equal(s.stage,0);
  timedAdvance(s,3000);assert.equal(s.stage,1);
  timedAdvance(s,3500);assert.equal(s.stage,2);
  timedAdvance(s,5499);assert.equal(s.location,'Azria farming spot');
  timedAdvance(s,5500);assert.equal(s.location,'Darkon 2');
  clockRun(s);assert.equal(s.status,'complete');assert.equal(s.hunt,true);
});
for(const scenario of ['teleport','merchant','sale','return','hunt'])test('missing response times out: '+scenario,()=>{
 const s=beginTimed(makeState({scenario}),{},0);
 while(s.pending&&s.pending.responseAt!==Infinity)timedAdvance(s,s.pending.responseAt);
 const deadline=s.pending.deadline,stage=s.stage;
 timedAdvance(s,deadline-1);assert.equal(s.status,'running');assert.equal(s.stage,stage);
 timedAdvance(s,deadline);assert.equal(s.status,'error');assert.match(s.logs.at(-1),/Timeout/);
 assert.equal(s.pending,null);const old=JSON.stringify(s);timedAdvance(s,deadline+10000);assert.equal(JSON.stringify(s),old);
});
test('short configured timeout blocks a delayed confirmation',()=>{
 const s=clockRun(beginTimed(makeState(),{teleportTimeout:1},0));
 assert.equal(s.status,'error');assert.equal(s.stage,2);assert.equal(s.location,'Azria farming spot');assert.equal(s.sold,0);
});
test('late scheduler tick fails closed rather than catching up',()=>{
 const s=beginTimed(makeState(),{},0);timedAdvance(s,3000);timedAdvance(s,3500);
 timedAdvance(s,s.pending.deadline+1);assert.equal(s.status,'error');assert.equal(s.stage,2);
});
test('repeat inventory checks wait for threshold; mock loot triggers trip only at next check',()=>{
 const s=beginTimed(makeState({usage:182}),{checkInterval:2},0);
 timedAdvance(s,2000);assert.equal(s.stage,0);assert.equal(s.pending.responseAt,4000);
 timedAdvance(s,4000);assert.equal(s.pending.responseAt,6000);assert.equal(s.hunt,true);
 assert.equal(addMockLoot(s),10);timedAdvance(s,5999);assert.equal(s.stage,0);
 timedAdvance(s,6000);assert.equal(s.stage,1);clockRun(s);assert.equal(s.status,'complete');
});
test('no junk stays in monitoring without teleporting',()=>{
 const s=beginTimed(makeState({scenario:'noJunk'}),{},0);
 timedAdvance(s,3000);timedAdvance(s,6000);assert.equal(s.stage,0);assert.equal(s.hunt,true);assert.equal(addMockLoot(s),0);
});
test('Stop cancels pending timed action at every stage',()=>{
 for(let i=0;i<steps.length;i++){const s=beginTimed(makeState(),{},0);for(let j=0;j<i;j++)timedAdvance(s,s.pending.responseAt);const due=s.pending.responseAt;stop(s);assert.equal(s.pending,null);const old=JSON.stringify(s);timedAdvance(s,due+10000);assert.equal(JSON.stringify(s),old);}
});
test('wrong character and shop remain blocked with timing controls',()=>{
 for(const scenario of ['wrongCharacter','shop']){const s=clockRun(beginTimed(makeState({scenario}),{},0));assert.equal(s.status,'error');assert.equal(s.sold,0);assert.equal(s.penya,11000000);}
});
test('timing settings reject invalid ranges',()=>{
 for(const t of [0,-1,1.5,NaN,301])assert.throws(()=>validateTiming({checkInterval:t}));
 for(const t of [0,121,Infinity,1.1])assert.throws(()=>validateTiming({saleTimeout:t}));
});
test('mock loot respects capacity and cannot be added during a trip',()=>{
 const s=beginTimed(makeState({usage:235}),{},0);assert.equal(addMockLoot(s),5);assert.equal(s.items.length,240);assert.equal(addMockLoot(s),0);timedAdvance(s,3000);assert.equal(addMockLoot(s),0);
});
function uiHarness(){
 const scripts=[...html.matchAll(/<script(?: id="engine")?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]),elements={};
 function el(){return {style:{},value:'',textContent:'',disabled:false,replaceChildren(){},append(){},get valueAsNumber(){return this.value===''?NaN:Number(this.value);}};}
 ids.forEach(id=>elements[id]=el());
 const defaults={usage:195,threshold:80,scenario:'normal',checkInterval:3,teleportTimeout:10,shopTimeout:5,saleTimeout:5,returnTimeout:15,huntTimeout:5};
 for(const [k,v] of Object.entries(defaults))elements[k].value=v;
 let now=0,id=0;const timers=new Map();
 const ui=vm.createContext({document:{getElementById:(id)=>elements[id],createElement:el,createTextNode:s=>s},performance:{now:()=>now},setTimeout:(fn)=>{timers.set(++id,fn);return id;},clearTimeout:id=>timers.delete(id)});
 scripts.forEach(s=>vm.runInContext(s,ui));
 return {elements,timers,step:t=>{now=t;const entry=timers.entries().next().value;if(entry){timers.delete(entry[0]);entry[1]();}}};
}
test('UI start, countdown, timed completion and reset',()=>{
 const {elements:e,timers,step}=uiHarness();
 e.start.onclick();assert.equal(e.start.disabled,true);assert.equal(e.stop.disabled,false);assert.match(e.countdown.textContent,/3.0s/);
 for(const t of [3000,3500,5500,6500,7500,8000,10000,14000,15000])step(t);
 assert.equal(e.status.textContent,'Round trip passed');assert.equal(timers.size,0);assert.equal(e.stop.disabled,true);
 e.reset.onclick();assert.equal(e.status.textContent,'Ready');assert.equal(e.inventory.textContent,'195 / 240');
});
test('UI Stop cancels timers, reset restores timing defaults, invalid inputs rejected',()=>{
 const {elements:e,timers,step}=uiHarness();
 e.checkInterval.value=1;e.start.onclick();step(1000);e.stop.onclick();assert.equal(e.status.textContent,'Stopped by user');assert.equal(timers.size,0);
 e.reset.onclick();assert.equal(e.checkInterval.value,3);e.saleTimeout.value=0;e.start.onclick();assert.match(e.status.textContent,/Timing values/);assert.equal(timers.size,0);
});

test('mock occupancy includes locked items, with 45 free of 240 at 195 occupied',()=>{
 const s=makeState();assert.equal(s.capacity,240);assert.equal(s.capacity-s.items.length,45);assert.equal(s.items.filter(i=>i.locked).length,40);
 const locked=s.items.filter(i=>i.locked).map(i=>i.id);run(s);assert.ok(locked.every(id=>s.items.some(i=>i.id===id)));
});
