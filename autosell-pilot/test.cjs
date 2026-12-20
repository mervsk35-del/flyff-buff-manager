'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const engine=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const ctx=vm.createContext({});
vm.runInContext(engine+'\nthis.api={makeState,advance,stop,eligible,steps};',ctx);
const {makeState,advance,stop,eligible,steps}=ctx.api;
function run(s){for(let i=0;i<steps.length+2;i++)advance(s);return s;}
test('successful sale preserves locked and unmarked items, returns and restarts',()=>{
 const s=makeState(), keep=s.items.filter(i=>i.locked||!i.junk).map(i=>i.id), n=eligible(s).length, p=s.penya, earned=eligible(s).reduce((a,i)=>a+i.price,0);run(s);
 assert.equal(s.status,'complete');assert.equal(s.sold,n);assert.equal(s.penya,p+earned);assert.equal(s.items.length,170-n);assert.ok(keep.every(id=>s.items.some(i=>i.id===id)));assert.equal(s.location,'Azria farming spot');assert.equal(s.hunt,true);
});
for(const scenario of ['wrongCharacter','teleport','merchant','shop','sale','return','hunt'])test('fail closed: '+scenario,()=>{
 const s=run(makeState({scenario}));assert.equal(s.status,'error');const before=JSON.stringify(s);advance(s);assert.equal(JSON.stringify(s),before);
 if(!['return','hunt'].includes(scenario)){assert.equal(s.penya,11000000);assert.equal(s.items.length,170);}
});
test('below threshold remains hunting',()=>{const s=run(makeState({usage:159}));assert.equal(s.status,'waiting');assert.equal(s.hunt,true);assert.equal(s.stage,0);});
test('no junk remains hunting',()=>{const s=run(makeState({scenario:'noJunk'}));assert.equal(s.status,'waiting');assert.equal(s.hunt,true);});
test('stop is terminal at every stage',()=>{for(let i=0;i<steps.length;i++){const s=makeState();for(let j=0;j<i;j++)advance(s);stop(s);const before=JSON.stringify(s);advance(s);assert.equal(s.status,'stopped');assert.equal(JSON.stringify(s),before);}});
test('validation rejects unsafe inputs',()=>{for(const usage of [-1,201,1.5,NaN])assert.throws(()=>makeState({usage}));for(const threshold of [0,101,5.5,NaN])assert.throws(()=>makeState({threshold}));});
test('sale verification detects removed protected item',()=>{const s=makeState();for(let i=0;i<6;i++)advance(s);s.items.pop();advance(s);assert.equal(s.status,'error');});
test('sale preconditions guard against changed character',()=>{const s=makeState();for(let i=0;i<5;i++)advance(s);s.character='Other character';advance(s);assert.equal(s.status,'error');assert.equal(s.penya,11000000);});
