import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const source=file=>readFileSync(new URL(file,import.meta.url),"utf8");
function fixture({title="Zephyron - Echoes of Madrigal",visibility="visible",url="https://echoesofmadrigal.com/play/next/",editable=false,run=null,labels=[]}={}){
 let listener,events=[],now=100000;
 const canvas={dispatchEvent:e=>events.push([e.type,e.key,e.code])};
 const nodes=labels.map(val=>({getBoundingClientRect:()=>({width:10,height:10,bottom:10,right:10,top:0,left:0}),getAttribute:()=>null,childElementCount:0,textContent:val}));
 const document={title,visibilityState:visibility,activeElement:{matches:()=>editable},querySelector:()=>canvas,querySelectorAll:()=>nodes};
 const ctx={document,location:new URL(url),crypto:{randomUUID:()=>"nonce"},Date:{now:()=>now},innerWidth:100,innerHeight:100,getComputedStyle:()=>({visibility:"visible",opacity:"1",display:"block"}),KeyboardEvent:class{constructor(type,init){Object.assign(this,init);this.type=type;}},chrome:{runtime:{id:"test",onMessage:{addListener:f=>listener=f}},storage:{session:{get:async()=>({run})}}}};
 vm.runInNewContext(source("pilot-probe.js"),ctx);
 const send=(m,id="test")=>new Promise(resolve=>{if(listener(m,{id},resolve)!==true)resolve(undefined);});
 return {send,events,document,advance:ms=>{now+=ms}};
}
const inspect={type:"pilotInspect"},menu={type:"pilotMenu",nonce:"nonce",expires:110000};
test("inspect is read-only and allows exactly one menu key pair",async()=>{
 const f=fixture();const r=await f.send(inspect);assert.equal(r.ok,true);assert.equal(r.probe.ready,true);assert.equal(f.events.length,0);
 assert.equal((await f.send(menu)).ok,true);assert.deepEqual(f.events,[["keydown","4","Digit4"],["keyup","4","Digit4"]]);
 assert.equal((await f.send(menu)).ok,false);assert.equal(f.events.length,2);
});
for(const opts of [{title:"AsalReaper - Echoes of Madrigal"},{visibility:"hidden"},{url:"https://example.com"}])test("reject wrong target: "+JSON.stringify(opts),async()=>{
 const f=fixture(opts);assert.equal((await f.send(inspect)).ok,false);assert.equal((await f.send(menu)).ok,false);assert.equal(f.events.length,0);
});
for(const opts of [{editable:true},{labels:["Teleport","Towns"]},{run:{token:"running"}}])test("reject unsafe state: "+JSON.stringify(opts),async()=>{
 const f=fixture(opts);await f.send(inspect);assert.equal((await f.send(menu)).ok,false);assert.equal(f.events.length,0);
});
test("expired nonce and foreign sender are rejected",async()=>{
 const f=fixture();await f.send(inspect);f.advance(31000);assert.equal((await f.send({...menu,expires:140000})).ok,false);assert.equal(await f.send(inspect,"foreign"),undefined);assert.equal(f.events.length,0);
});
test("changed character after inspect is rejected",async()=>{
 const f=fixture();await f.send(inspect);f.document.title="Obsidrak - Echoes of Madrigal";assert.equal((await f.send(menu)).ok,false);assert.equal(f.events.length,0);
});
test("standalone extension simulator scripts use no inline executable code or Chrome API",()=>{
 const html=source("autosell.html"),js=source("autosell.js");
 assert.match(html,/<script src="autosell.js"><\/script>/);assert.doesNotMatch(html,/<script(?! src=)/);assert.doesNotMatch(js,/\bchrome\.|\bfetch\(|XMLHttpRequest|WebSocket/);
 assert.match(html,/connect-src 'none'/);
 const m=JSON.parse(source("manifest.json"));assert.equal(m.version,"1.3.0");assert.deepEqual(m.permissions,["storage","alarms","activeTab"]);assert.equal(m.content_scripts[0].js.includes("pilot-probe.js"),true);
});
