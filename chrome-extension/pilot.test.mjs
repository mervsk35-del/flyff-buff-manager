import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {decideCycle,phaseLimit} from "./cycle-core.mjs";
import {readFileSync} from "node:fs";
const source=file=>readFileSync(new URL(file,import.meta.url),"utf8");
function fixture({title="Zephyron - Echoes of Madrigal",visibility="visible",url="https://echoesofmadrigal.com/play/next/",editable=false,run=null,monitor=null,cycle=null,labels=[],tree=null}={}){
 let listener,events=[],now=100000;
 const canvas={dispatchEvent:e=>events.push([e.type,e.key,e.code])};
 const nodes=labels.map(val=>({getBoundingClientRect:()=>({width:10,height:10,bottom:10,right:10,top:0,left:0}),getAttribute:()=>null,childElementCount:0,textContent:val}));
 const document={elementFromPoint:()=>canvas,title,visibilityState:visibility,activeElement:{matches:()=>editable},querySelector:()=>canvas,querySelectorAll:()=>nodes,...tree?.document};
 const ctx={document,window:{},PointerEvent:class{constructor(type,init){Object.assign(this,init);this.type=type;}},MouseEvent:class{constructor(type,init){Object.assign(this,init);this.type=type;}},HTMLInputElement:tree?.InputElement,Event:class{constructor(type,init){this.type=type;Object.assign(this,init);}},location:new URL(url),crypto:{randomUUID:()=>"nonce"},Date:{now:()=>now},innerWidth:1000,innerHeight:1000,getComputedStyle:()=>({visibility:"visible",opacity:"1",display:"block",pointerEvents:"auto"}),KeyboardEvent:class{constructor(type,init){Object.assign(this,init);this.type=type;}},chrome:{runtime:{id:"test",onMessage:{addListener:f=>listener=f}},storage:{session:{get:async()=>({run,monitor,cycle})}}}};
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
 const m=JSON.parse(source("manifest.json"));assert.equal(m.version,"1.5.11");assert.deepEqual(m.permissions,["storage","alarms","activeTab","offscreen"]);assert.equal(m.content_scripts[0].js.includes("pilot-probe.js"),true);
});

const selectTown={...menu,type:"pilotSelectTown"},travelTown={...menu,type:"pilotTravel"};
function teleportTree({destination="Flarine",fee="Free",duplicateTravel=false,occluded=false}={}){
 let counter=0,clicks=[],name,price,body;
 const all=[];
 function node(tag,text="",children=[]){
   const x=10+counter++*15;
   const n={tagName:tag.toUpperCase(),text,children,parentElement:null,disabled:false,
     get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(" "):this.text;},
     get childElementCount(){return this.children.length;},
     getBoundingClientRect:()=>({width:8,height:8,left:x,right:x+8,top:10,bottom:18}),
     getAttribute:()=>null,matches:q=>q.includes(tag),
     querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);},
     contains(n){return this===n||this.querySelectorAll().includes(n);},
     closest(){for(let a=this;a;a=a.parentElement)if(a.tagName==="BUTTON")return a;return null;},
     click(){clicks.push(this.textContent);if(this.textContent==="Darkon 2")name.text="Darkon 2";}
   };
   children.forEach(c=>c.parentElement=n);all.push(n);return n;
 }
 const row=node("span","Darkon 2");
 const list=node("div","",[node("span","Flarine"),node("span","Saint Morning"),row]);
 name=node("h2",destination);price=node("span",fee);
 const button=node("button","Travel");
 const details=node("div","",[name,node("span","TOWN"),node("span","Fee"),price,button]);
 const panel=node("div","",[node("h1","Teleport"),node("span","Towns"),list,details,...(duplicateTravel?[node("button","Travel")]:[])]);
 body=node("body","",[panel]);
 return {clicks,name,price,document:{body,documentElement:{},querySelectorAll:()=>body.querySelectorAll(),elementFromPoint:(x,y)=>occluded?body:all.find(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})}};
}
function teleFixture(opts={}){const tree=teleportTree(opts);return {tree,...fixture({tree})};}
test("select Darkon 2 only; fresh inspection required for separate free Travel",async()=>{
 const {tree,send}=teleFixture();let r=await send(inspect);
 assert.equal(r.probe.canSelect,true);assert.equal(r.probe.canTravel,false);
 assert.equal((await send(travelTown)).ok,false);assert.equal((await send(selectTown)).ok,true);
 assert.deepEqual(tree.clicks,["Darkon 2"]);assert.equal((await send(travelTown)).ok,false);
 r=await send(inspect);assert.equal(r.probe.destinationVerified,true);assert.equal(r.probe.canTravel,true);
 assert.equal((await send(travelTown)).ok,true);assert.deepEqual(tree.clicks,["Darkon 2","Travel"]);
 assert.equal((await send(travelTown)).ok,false);
});
for(const opts of [{destination:"Darkon 2",fee:"1,000"},{destination:"Flarine"},{destination:"Darkon 2",duplicateTravel:true},{destination:"Darkon 2",occluded:true}])test("travel blocked by unverified detail or control: "+JSON.stringify(opts),async()=>{
 const {tree,send}=teleFixture(opts);await send(inspect);assert.equal((await send(travelTown)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("destination changed after inspection fails closed",async()=>{
 const {tree,send}=teleFixture({destination:"Darkon 2"});assert.equal((await send(inspect)).probe.canTravel,true);
 tree.name.text="Flarine";assert.equal((await send(travelTown)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("fee changed after inspection fails closed",async()=>{
 const {tree,send}=teleFixture({destination:"Darkon 2"});assert.equal((await send(inspect)).probe.canTravel,true);
 tree.price.text="1000";assert.equal((await send(travelTown)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("expired travel authorization cannot click",async()=>{
 const {tree,send,advance}=teleFixture({destination:"Darkon 2"});assert.equal((await send(inspect)).probe.canTravel,true);
 advance(31000);assert.equal((await send({...travelTown,expires:140000})).ok,false);assert.deepEqual(tree.clicks,[]);
});

const mapAction={...menu,type:"pilotMap"},searchAction={...menu,type:"pilotSearchBolpor"},routeAction={...menu,type:"pilotRouteBolpor"},stopAction={...menu,type:"pilotStopRoute"};
function mapTree({query="Bolpor",distance=70,flag="",duplicate=false,kind="Shop",otherFocus=false,nameText="Bolpor",mapClose=false}={}){
 let counter=0,clicks=[],events=[],all=[];
 class InputElement {
   constructor(){this._value=query;}
   get value(){return this._value;}
   set value(v){this._value=v;}
 }
 function node(tag,text="",children=[],base={}){
  const x=10+counter++*15,n=base;
  Object.assign(n,{tagName:tag.toUpperCase(),text,children,parentElement:null,disabled:false,
    getBoundingClientRect:()=>({width:8,height:8,left:x,right:x+8,top:10,bottom:18}),
    getAttribute:()=>null,matches:q=>q.includes(tag),
    querySelectorAll(q){const all=this.children.flatMap(c=>[c,...c.querySelectorAll("*")]);return q==="input"?all.filter(c=>c.tagName==="INPUT"):all.filter(c=>q==="*"||c.tagName!=="INPUT");},
    contains(el){return this===el||this.querySelectorAll("*").includes(el);},
    closest(){for(let a=this;a;a=a.parentElement)if(a.tagName==="BUTTON")return a;return null;},
    click(){clicks.push(this.textContent);},dispatchEvent(e){events.push(e.type);}
  });
  Object.defineProperties(n,{textContent:{get(){return this.children.length?this.children.map(c=>c.textContent).join(" "):this.text;}},childElementCount:{get(){return this.children.length;}}});
  children.forEach(c=>c.parentElement=n);all.push(n);return n;
 }
 const input=node("input","",[],new InputElement());input.type="text";
 const name=node("span",nameText),dist=node("small",kind+", "+distance+" m"),row=node("div","",[name,dist]);
 const flagNode=node("span",flag);
 const panel=node("div","",[node("h1","World Map"),node("span","Search"),input,row,...(duplicate?[node("span",nameText)]:[]),node("span","Legend"),node("button","Find me"),flagNode,node("button","Stop"),...(mapClose?[node("button","×")]:[])]);
 const body=node("body","",[panel]);
 const document={body,documentElement:{},activeElement:otherFocus?{matches:()=>true}:input,querySelectorAll:q=>body.querySelectorAll(q),elementFromPoint:(x,y)=>all.find(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})};
 return {document,InputElement,input,clicks,events,flagNode,dist,name};
}
function mapFixture(opts={}){const tree=mapTree(opts);return {tree,...fixture({tree})};}
test("M opens map once from inspected clear game state",async()=>{
 const f=fixture();assert.equal((await f.send(inspect)).probe.canOpenMap,true);assert.equal((await f.send(mapAction)).ok,true);
 assert.deepEqual(f.events,[["keydown","m","KeyM"],["keyup","m","KeyM"]]);assert.equal((await f.send(mapAction)).ok,false);
});
test("verified map input receives only Bolpor and a normal input event",async()=>{
 const {tree,send}=mapFixture({query:""});const r=await send(inspect);assert.equal(r.probe.canSearch,true);assert.equal(r.probe.canRoute,false);
 assert.equal((await send(searchAction)).ok,true);assert.equal(tree.input.value,"Bolpor");assert.deepEqual(tree.events,["input"]);assert.equal((await send(routeAction)).ok,false);
});
test("verified nearby Bolpor shop result clicked once only after inspection",async()=>{
 const {tree,send}=mapFixture();const r=await send(inspect);assert.equal(r.probe.canRoute,true);assert.equal(r.probe.distance,70);
 assert.equal((await send(routeAction)).ok,true);assert.deepEqual(tree.clicks,["Bolpor"]);assert.equal((await send(routeAction)).ok,false);
});
for(const opts of [{distance:250},{duplicate:true},{kind:"Monster"},{otherFocus:true},{query:"Other"},{flag:"Flag: 1000, 2000 70 m away"},{flag:"Flag: unreadable"},{distance:4}])test("map route blocked: "+JSON.stringify(opts),async()=>{
 const {tree,send}=mapFixture(opts);const r=await send(inspect);assert.equal(r.probe.canRoute,false);assert.equal((await send(routeAction)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("Bolpor flag observed; stop allowed but duplicate navigation blocked",async()=>{
 const {tree,send}=mapFixture({flag:"Flag: 3832, 4357 70 m away"});const r=await send(inspect);
 assert.equal(r.probe.flag,"Bolpor flag");assert.equal(r.probe.canStopRoute,true);assert.equal(r.probe.canRoute,false);
 assert.equal((await send(stopAction)).ok,true);assert.deepEqual(tree.clicks,["Stop"]);
});
test("changed shop distance or flag prevents stale route click",async()=>{
 const {tree,send}=mapFixture();assert.equal((await send(inspect)).probe.canRoute,true);tree.flagNode.text="Flag: 1111, 2222 10 m away";
 assert.equal((await send(routeAction)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("map distance within five metres reports nearby, not confirmed arrival",async()=>{
 const {send}=mapFixture({distance:4});const r=await send(inspect);assert.equal(r.probe.nearby,true);assert.equal(r.probe.canRoute,false);
});

const tradeAction={...menu,type:"pilotTradeBolpor",autoSellOff:true};
function merchantTree({merchant="Bolpor",duplicate=false,shop=false,inventory=false,occluded=false,missingGoodbye=false,extraTrade=false,otherFocus=false,saleStats=false,invName="Zephyron",shopBalance="147,509,256 Penya",invBalance="147,509,256 Penya",slotText="240 / 240 slots (40 locked)",duplicateSell=false,walletLabel="Your Penya",ambiguousWallet=false,includePrices=true,inventoryOnly=false,inventoryClose="×",duplicateInventoryClose=false}={}){
 let counter=0,clicks=[],all=[];
 function node(tag,text="",children=[]){
  const x=10+counter++*15;
  const n={tagName:tag.toUpperCase(),text,children,parentElement:null,disabled:false,
    get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(" "):this.text;},
    get childElementCount(){return this.children.length;},
    getBoundingClientRect:()=>({width:8,height:8,left:x,right:x+8,top:10,bottom:18}),
    getAttribute:()=>null,matches:q=>q.includes(tag),
    querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);},
    contains(el){return this===el||this.querySelectorAll().includes(el);},
    closest(){for(let a=this;a;a=a.parentElement)if(a.tagName==="BUTTON")return a;return null;},
    click(){clicks.push(this.textContent);}
  };
  children.forEach(c=>c.parentElement=n);all.push(n);return n;
 }
 const title=node("h2",merchant),name=node("div",merchant),trade=node("button","Trade");
 const dialog=node("div","",[title,name,node("div","Dialogue"),trade,node("button","Introduction"),...(missingGoodbye?[]:[node("button","Goodbye")]),...(duplicate?[node("button","Trade")]:[])]);
 const shopMoney=node("span",shopBalance),invMoney=node("span",invBalance),slots=node("span",slotText);
 const shopPanel=node("div","",[node("h2","Shop"),node("span",merchant),node("button","Buy"),node("button","Buyback"),node("button","Quick sell"),...(saleStats?[node("div","",[node("span",walletLabel),shopMoney,...(ambiguousWallet?[node("span","123 Penya")]:[])]),...(includePrices?[node("div","",[node("span","40 Penya"),node("span","70 Penya"),node("span","140 Penya")])]:[])]:[])]);
 const inventoryPanel=node("div","",[node("h2","Inventory"),...(inventoryClose?[node("button",inventoryClose)]:[]),...(duplicateInventoryClose?[node("button","Close")]:[]),node("button","Sort"),node("button","Lock"),node("button","Junk"),node("button","Sell junk"),...(duplicateSell?[node("button","Sell junk")]:[]),...(saleStats?[node("h2",invName),invMoney,slots]:[])]);
 const body=node("body","",[...(inventoryOnly?[]:[shop?shopPanel:dialog]),...(inventory?[inventoryPanel]:[]),...(extraTrade?[node("button","Trade")]:[])]);
 return {title,name,trade,clicks,shopMoney,invMoney,slots,document:{body,documentElement:{},activeElement:{matches:()=>otherFocus},querySelectorAll:()=>body.querySelectorAll(),elementFromPoint:(x,y)=>occluded?body:all.find(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})}};
}
function tradeFixture(opts={}){const tree=merchantTree(opts);return {tree,...fixture({tree})};}
test("only verified Bolpor Trade is clicked once after confirmation",async()=>{
 const {tree,send}=tradeFixture();const r=await send(inspect);assert.equal(r.probe.bolporDialog,true);assert.equal(r.probe.canTrade,true);
 assert.equal((await send(tradeAction)).ok,true);assert.deepEqual(tree.clicks,["Trade"]);assert.equal((await send(tradeAction)).ok,false);
});
test("requires explicit Auto Sell off acknowledgement",async()=>{
 const {tree,send}=tradeFixture();await send(inspect);assert.equal((await send({...tradeAction,autoSellOff:false})).ok,false);assert.deepEqual(tree.clicks,[]);
});
for(const opts of [{merchant:"Other NPC"},{duplicate:true},{occluded:true},{missingGoodbye:true},{extraTrade:true},{otherFocus:true},{shop:true},{inventory:true}])test("unsafe or ambiguous trade blocked: "+JSON.stringify(opts),async()=>{
 const {tree,send}=tradeFixture(opts);assert.equal((await send(inspect)).probe.canTrade,false);assert.equal((await send(tradeAction)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("fresh verification blocks merchant change after inspect",async()=>{
 const {tree,send}=tradeFixture();assert.equal((await send(inspect)).probe.canTrade,true);
 tree.title.text="Other NPC";tree.name.text="Other NPC";assert.equal((await send(tradeAction)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("shop and inventory detection is read-only; no sale is authorized",async()=>{
 const {tree,send}=tradeFixture({shop:true,inventory:true});const r=await send(inspect);
 assert.equal(r.probe.bolporShop,true);assert.equal(r.probe.inventoryVerified,true);assert.equal(r.probe.canTrade,false);assert.deepEqual(tree.clicks,[]);
 assert.equal((await send({type:"pilotSellJunk"})).ok,false);
});

const sellAction={...menu,type:"pilotSellJunk",autoSellOff:true,junkReviewed:true};
function saleFixture(opts={}){return tradeFixture({shop:true,inventory:true,saleStats:true,...opts});}
test("marked junk sale requires matching live totals and explicit confirmation; one click only",async()=>{
 const {tree,send}=saleFixture();let r=await send(inspect);
 assert.equal(r.probe.canSell,true);assert.equal(r.probe.saleStats.occupied,240);assert.equal(r.probe.saleStats.penya,147509256);
 assert.equal((await send(sellAction)).ok,true);assert.deepEqual(tree.clicks,["Sell junk"]);
 r=await send(inspect);assert.equal(r.probe.saleReport.status,"unchanged");assert.equal(r.probe.canSell,false);assert.equal((await send(sellAction)).ok,false);
 tree.slots.text="50 / 240 slots (40 locked)";tree.shopMoney.text=tree.invMoney.text="190,000,000 Penya";
 r=await send(inspect);assert.equal(r.probe.saleReport.status,"consistent");assert.equal(r.probe.saleReport.slotsRemoved,190);assert.equal(r.probe.saleReport.penyaGained,42490744);assert.equal(r.probe.canSell,false);
});
for(const opts of [{merchant:"Other NPC"},{invName:"Other character"},{shopBalance:"1 Penya"},{slotText:"unreadable"},{slotText:"241 / 240 slots (40 locked)"},{duplicateSell:true},{occluded:true}])test("sale blocked on invalid or ambiguous data: "+JSON.stringify(opts),async()=>{
 const {tree,send}=saleFixture(opts);assert.equal((await send(inspect)).probe.canSell,false);assert.equal((await send(sellAction)).ok,false);assert.deepEqual(tree.clicks,[]);
});
for(const opts of [{autoSellOff:false},{junkReviewed:false}])test("sale requires both acknowledgements: "+JSON.stringify(opts),async()=>{
 const {tree,send}=saleFixture();await send(inspect);assert.equal((await send({...sellAction,...opts})).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("changed baseline stops sale without clicking",async()=>{
 const {tree,send}=saleFixture();assert.equal((await send(inspect)).probe.canSell,true);
 tree.slots.text="194 / 240 slots (40 locked)";assert.equal((await send(sellAction)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("changed locked slot count cannot be called a consistent sale",async()=>{
 const {tree,send}=saleFixture();await send(inspect);assert.equal((await send(sellAction)).ok,true);
 tree.slots.text="50 / 240 slots (41 locked)";tree.shopMoney.text=tree.invMoney.text="190,000,000 Penya";
 assert.equal((await send(inspect)).probe.saleReport.status,"unverified");
});

test("locked items occupy slots, not a reduction in capacity",async()=>{
 for(const [slotText,occupied] of [["195 / 240 slots (40 locked)",195],["220 / 240 slots (40 locked)",220],["240 / 240 slots (40 locked)",240]]){
  const {send}=saleFixture({slotText});const r=await send(inspect);assert.equal(r.probe.canSell,occupied===240);assert.equal(r.probe.saleStats.occupied,occupied);assert.equal(r.probe.saleStats.capacity-r.probe.saleStats.occupied,240-occupied);
 }
});
test("game locked indicator can exceed occupied slots; free slots still use total minus occupied",async()=>{
 const {send}=saleFixture({slotText:"33 / 240 slots (40 locked)"});const r=await send(inspect);assert.equal(r.probe.canSell,false);assert.equal(r.probe.saleStats.capacity-r.probe.saleStats.occupied,207);
});
test("full-inventory sale produces consistent totals even when locked exceeds occupied",async()=>{
 const {tree,send}=saleFixture();await send(inspect);const click=await send(sellAction);assert.equal(click.probe.saleReport.status,"awaiting inspection");
 tree.slots.text="33 / 240 slots (40 locked)";tree.shopMoney.text=tree.invMoney.text="259,509,433 Penya";
 const r=await send(inspect);assert.equal(r.probe.saleReport.status,"consistent");assert.equal(r.probe.saleReport.slotsRemoved,207);assert.equal(r.probe.saleReport.penyaGained,112000177);assert.equal(r.probe.canSell,false);
});
test("locked indicator exceeding total capacity remains invalid",async()=>{
 const {send}=saleFixture({slotText:"33 / 240 slots (241 locked)"});assert.equal((await send(inspect)).probe.canSell,false);
});

test("shop item prices cannot be mistaken for wallet balance",async()=>{
 const {send}=saleFixture({includePrices:true});const r=await send(inspect);assert.equal(r.probe.canSell,true);assert.equal(r.probe.saleStats.penya,147509256);
});
test("unlabelled or ambiguous shop wallet fails closed, even when other prices match",async()=>{
 for(const opts of [{walletLabel:"Not a wallet"},{ambiguousWallet:true}]){
  const {tree,send}=saleFixture(opts);const r=await send(inspect);assert.equal(r.probe.canSell,false);assert.match(r.probe.saleReason,/shop Your Penya: unreadable/);assert.equal((await send(sellAction)).ok,false);assert.deepEqual(tree.clicks,[]);
 }
});
test("mismatched balances show separate readings",async()=>{
 const {send}=saleFixture({shopBalance:"150,000,000 Penya"});const r=await send(inspect);assert.equal(r.probe.canSell,false);assert.match(r.probe.saleReason,/Inventory Penya: 147,509,256; shop Your Penya: 150,000,000/);
});

const azriaAction={...menu,type:"pilotReturnAzria",azriaConfirmed:true};
test("Azria shortcut sends digit 5 exactly once per loaded game document",async()=>{
 const f=fixture();assert.equal((await f.send(inspect)).probe.canReturnAzria,true);
 const r=await f.send(azriaAction);assert.equal(r.ok,true);assert.equal(r.probe.returnAttempt,true);
 assert.deepEqual(f.events,[["keydown","5","Digit5"],["keyup","5","Digit5"]]);
 assert.equal((await f.send(inspect)).probe.canReturnAzria,false);assert.equal((await f.send(azriaAction)).ok,false);assert.equal(f.events.length,2);
});
test("Azria shortcut requires explicit hotbar/cost confirmation",async()=>{
 const f=fixture();await f.send(inspect);assert.equal((await f.send({...azriaAction,azriaConfirmed:false})).ok,false);assert.equal(f.events.length,0);
});
for(const opts of [{labels:["Inventory","Sell junk"]},{labels:["Trade","Bolpor"]},{labels:["Teleport","Towns"]},{labels:["World Map"]},{editable:true},{run:{token:"running"}},{title:"Other - Echoes of Madrigal"},{visibility:"hidden"}])test("Azria shortcut rejects unsafe context: "+JSON.stringify(opts),async()=>{
 const f=fixture(opts);await f.send(inspect);assert.equal((await f.send(azriaAction)).ok,false);assert.equal(f.events.length,0);
});
test("Azria shortcut rejects stale authorization and changed character",async()=>{
 const f=fixture();await f.send(inspect);f.advance(31000);assert.equal((await f.send({...azriaAction,expires:140000})).ok,false);assert.equal(f.events.length,0);
 const g=fixture();await g.send(inspect);g.document.title="Other - Echoes of Madrigal";assert.equal((await g.send(azriaAction)).ok,false);assert.equal(g.events.length,0);
});

const farmName="Ghost of the Forgotten King";
const farmSearch={...menu,type:"pilotSearchFarm",farmConfirmed:true};
const farmRoute={...menu,type:"pilotRouteFarm",farmConfirmed:true};
const farmOptions={query:farmName,nameText:farmName,kind:"Lv.113 monster",distance:700};
test("farm search uses exact monster name and only one input event",async()=>{
 const {tree,send}=mapFixture({...farmOptions,query:"Gho"});
 assert.equal((await send(inspect)).probe.canFarmSearch,true);
 assert.equal((await send({...farmSearch,farmConfirmed:false})).ok,false);
 assert.deepEqual(tree.events,[]);
 await send(inspect);
 assert.equal((await send(farmSearch)).ok,true);
 assert.equal(tree.input.value,farmName);
 assert.deepEqual(tree.events,["input"]);
 assert.equal((await send(farmRoute)).ok,false);
});
test("regular level 113 monster route requested once, not an arrival claim",async()=>{
 const {tree,send}=mapFixture(farmOptions);
 const r=await send(inspect);
 assert.equal(r.probe.canFarmRoute,true);assert.equal(r.probe.farmDistance,700);assert.equal(r.probe.farmNearby,false);
 assert.equal((await send(farmRoute)).ok,true);assert.deepEqual(tree.clicks,[farmName]);
 assert.equal((await send(inspect)).probe.canFarmRoute,false);
 assert.equal((await send(farmRoute)).ok,false);
 assert.deepEqual(tree.clicks,[farmName]);
});
for(const opts of [{nameText:"Giant "+farmName},{nameText:"Ghost of the Forgotten Prince"},{kind:"Lv.117 monster"},{kind:"Shop"},{duplicate:true},{distance:3},{flag:"Flag: 16413, 17218 70 m away"},{flag:"Flag: unknown"},{query:"Bolpor"},{otherFocus:true}])test("farm route rejects wrong or unsafe result: "+JSON.stringify(opts),async()=>{
 const {tree,send}=mapFixture({...farmOptions,...opts});
 assert.equal((await send(inspect)).probe.canFarmRoute,false);
 assert.equal((await send(farmRoute)).ok,false);
 assert.deepEqual(tree.clicks,[]);
});
test("farm route requires confirmation and rechecks live target",async()=>{
 const {tree,send}=mapFixture(farmOptions);
 await send(inspect);
 assert.equal((await send({...farmRoute,farmConfirmed:false})).ok,false);
 await send(inspect);tree.name.text="Giant "+farmName;
 assert.equal((await send(farmRoute)).ok,false);
 assert.deepEqual(tree.clicks,[]);
});
test("farm route blocks expired authorization",async()=>{
 const {tree,send,advance}=mapFixture(farmOptions);
 await send(inspect);advance(31000);
 assert.equal((await send({...farmRoute,expires:140000})).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("farm distance 3 m with no flag is proximity evidence only",async()=>{
 const {send}=mapFixture({...farmOptions,distance:3});
 const r=await send(inspect);assert.equal(r.probe.farmNearby,true);assert.equal(r.probe.canFarmRoute,false);
});

const openHunt={...menu,type:"pilotOpenHunt",huntConfirmed:true},startHunt={...menu,type:"pilotStartHunt",huntConfirmed:true};
function huntTree({state="stopped",duplicate=false,occluded=false,otherDialog=false,otherFocus=false,missingPrompt=false,scrolled=false}={}){
 let count=0,clicks=[],all=[];
 function node(tag,text="",children=[]){
  const x=10+count++*15;
  const n={tagName:tag.toUpperCase(),text,children,parentElement:null,disabled:false,
    get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(" "):this.text;},
    get childElementCount(){return this.children.length;},
    getBoundingClientRect:()=>({width:8,height:8,left:x,right:x+8,top:10,bottom:18}),
    getAttribute:()=>null,matches:q=>q.includes(tag),querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);},
    contains(el){return this===el||this.querySelectorAll().includes(el);},
    closest(){for(let a=this;a;a=a.parentElement)if(a.tagName==="BUTTON")return a;return null;},
    click(){clicks.push(this.textContent);}
  };
  children.forEach(c=>c.parentElement=n);all.push(n);return n;
 }
 const status=node("span",state==="stopped"?"Stopped":state==="running"?"Fighting Ghost of the Forgotten King":"Paused");
 const start=node("button","Start");
 const statusBox=node("div","",state==="stopped"?[status,...(missingPrompt?[]:[node("span","Start hunts around where you stand.")]),start,...(duplicate?[node("button","Start")]:[])]:[status,node("button","Pause"),node("button","Stop")]);
 const panel=node("div","",[node("h2","Auto Hunt"),...(scrolled?[]:[statusBox,node("span","Hunt"),node("span","Support")]),node("span","Combat"),node("span","Targets"),node("span","Supplies"),node("span","Hunting centre")]);
 const hud=node("button","START");
 const body=node("body","",[hud,panel,...(otherDialog?[node("h2","World Map")]:[])]);
 return {clicks,status,start,hud,document:{body,documentElement:{},activeElement:{matches:()=>otherFocus},querySelectorAll:()=>body.querySelectorAll(),elementFromPoint:(x,y)=>occluded?body:all.find(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})}};
}
function huntFixture(opts={}){const tree=huntTree(opts);return {tree,...fixture({tree})};}
test("key 6 opens Auto Hunt with confirmation and fresh inspection",async()=>{
 const f=fixture();assert.equal((await f.send(inspect)).probe.canOpenHunt,true);
 assert.equal((await f.send({...openHunt,huntConfirmed:false})).ok,false);assert.deepEqual(f.events,[]);
 await f.send(inspect);assert.equal((await f.send(openHunt)).ok,true);assert.deepEqual(f.events,[["keydown","6","Digit6"],["keyup","6","Digit6"]]);
 assert.equal((await f.send(openHunt)).ok,false);
});
test("only stopped panel Start is clicked, not HUD START; no second click",async()=>{
 const {tree,send}=huntFixture();
 const r=await send(inspect);assert.equal(r.probe.huntStatus,"stopped");assert.equal(r.probe.canStartHunt,true);assert.equal(r.probe.canOpenHunt,false);
 assert.equal((await send({...startHunt,huntConfirmed:false})).ok,false);assert.deepEqual(tree.clicks,[]);
 await send(inspect);assert.equal((await send(startHunt)).ok,true);assert.deepEqual(tree.clicks,["Start"]);
 assert.equal((await send(inspect)).probe.canStartHunt,false);assert.equal((await send(startHunt)).ok,false);assert.deepEqual(tree.clicks,["Start"]);
});
for(const opts of [{state:"running"},{state:"paused"},{duplicate:true},{occluded:true},{otherDialog:true},{otherFocus:true},{missingPrompt:true},{scrolled:true}])test("Auto Hunt start refuses ambiguous or unsafe state "+JSON.stringify(opts),async()=>{
 const {tree,send}=huntFixture(opts);
 assert.equal((await send(inspect)).probe.canStartHunt,false);assert.equal((await send(startHunt)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("running panel identifies exact Ghost King without toggling Stop",async()=>{
 const {tree,send}=huntFixture({state:"running"});const r=await send(inspect);
 assert.equal(r.probe.huntStatus,"fighting ghost king");assert.equal(r.probe.canOpenHunt,false);assert.equal((await send(startHunt)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("changed state after inspection prevents Start",async()=>{
 const {tree,send}=huntFixture();assert.equal((await send(inspect)).probe.canStartHunt,true);
 tree.status.text="Paused";assert.equal((await send(startHunt)).ok,false);assert.deepEqual(tree.clicks,[]);
});
test("opening Auto Hunt is blocked if its panel or a map is open",async()=>{
 const f=huntFixture();await f.send(inspect);assert.equal((await f.send(openHunt)).ok,false);
 const g=fixture({labels:["World Map"]});await g.send(inspect);assert.equal((await g.send(openHunt)).ok,false);
});
test("start cannot act on a stale inspect or non-Zephyron tab",async()=>{
 const f=huntFixture();await f.send(inspect);f.advance(31000);assert.equal((await f.send({...startHunt,expires:140000})).ok,false);
 const g=huntFixture();await g.send(inspect);g.document.title="Other - Echoes of Madrigal";assert.equal((await g.send(startHunt)).ok,false);assert.deepEqual(g.tree.clicks,[]);
});

const captureNpc={...menu,type:"pilotCaptureNpc",npcConfirmed:true};
const clickNpc={type:"pilotClickNpc",captureToken:"nonce",expires:110000,npcConfirmed:true,x:0.52,y:0.47};
test("NPC pilot captures only after confirmation and dispatches one ordinary click sequence",async()=>{
 const f=fixture();await f.send(inspect);
 assert.equal((await f.send({...captureNpc,npcConfirmed:false})).ok,false);assert.equal(f.events.length,0);
 await f.send(inspect);
 const r=await f.send(captureNpc);assert.equal(r.ok,true);assert.equal(r.capture.width,1000);assert.equal(f.events.length,0);
 assert.equal((await f.send(clickNpc)).ok,true);
 assert.deepEqual(f.events.map(x=>x[0]),["pointerdown","mousedown","pointerup","mouseup","click"]);
 assert.equal((await f.send(clickNpc)).ok,false);assert.equal(f.events.length,5);
 assert.equal((await f.send(inspect)).probe.canCaptureNpc,false);
});
for(const changes of [{npcConfirmed:false},{captureToken:"wrong"},{x:-0.1},{y:1},{x:null},{expires:99000},{expires:undefined}])test("NPC click rejects invalid or unconfirmed selection "+JSON.stringify(changes),async()=>{
 const f=fixture();await f.send(inspect);await f.send(captureNpc);
 assert.equal((await f.send({...clickNpc,...changes})).ok,false);assert.equal(f.events.length,0);
});
test("NPC click rejects non-canvas hit, changed tab or expired capture",async()=>{
 for(const change of [f=>{f.document.elementFromPoint=()=>({});},f=>{f.document.title="Other - Echoes of Madrigal";},f=>f.advance(21000),f=>{f.document.visibilityState="hidden";}]){
  const f=fixture();await f.send(inspect);await f.send(captureNpc);change(f);
  assert.equal((await f.send({...clickNpc,expires:140000})).ok,false);assert.equal(f.events.length,0);
 }
});
test("NPC capture rejects dialogs, active input, running buffs",async()=>{
 for(const options of [{labels:["World Map"]},{labels:["Shop"]},{editable:true},{run:{token:"running"}}]){
  const f=fixture(options);await f.send(inspect);assert.equal((await f.send(captureNpc)).ok,false);assert.equal(f.events.length,0);
 }
});
test("NPC capture is invalidated by a later inspection",async()=>{
 const f=fixture();await f.send(inspect);await f.send(captureNpc);await f.send(inspect);
 assert.equal((await f.send(clickNpc)).ok,false);assert.equal(f.events.length,0);
});

const monitor={token:"mon"};
const monitorMessage=type=>({type,nonce:"nonce",token:"mon",expires:110000});
function inventoryFixture(slotText="239 / 240 slots (40 locked)",opts={}){
 const tree=merchantTree({inventoryOnly:true,inventory:true,saleStats:true,slotText,...opts});
 return {tree,...fixture({monitor,tree})};
}
test("inventory monitor key 7 opens only from verified clear game",async()=>{
 const f=fixture({monitor});
 assert.equal((await f.send({type:"monitorProbe"})).ok,true);
 assert.equal((await f.send(monitorMessage("monitorOpen"))).opened,true);
 assert.deepEqual(f.events,[["keydown","7","Digit7"],["keyup","7","Digit7"]]);
});
test("inventory reader reads partial inventory independently of shop or Penya and leaves existing panel open",async()=>{
 const f=inventoryFixture();
 const r=await f.send(monitorMessage("monitorOpen"));assert.equal(r.ok,true);assert.equal(r.opened,false);assert.equal(r.slots.occupied,239);
 assert.equal((await f.send(monitorMessage("monitorRead"))).slots.capacity,240);
 assert.equal((await f.send(monitorMessage("monitorClose"))).ok,false);assert.deepEqual(f.events,[]);
});
test("full inventory count equals total capacity, locked is not subtracted",async()=>{
 const f=inventoryFixture("240 / 240 slots (40 locked)");
 const r=await f.send(monitorMessage("monitorRead"));assert.equal(r.ok,true);assert.equal(r.slots.occupied,r.slots.capacity);assert.equal(r.slots.locked,40);
});
for(const opts of [{slotText:"241 / 240 slots (40 locked)"},{slotText:"unknown"},{invName:"Other character"},{otherFocus:true}])test("inventory monitor rejects invalid totals or identity: "+JSON.stringify(opts),async()=>{
 const f=inventoryFixture(opts.slotText,opts);
 assert.equal((await f.send(monitorMessage("monitorRead"))).ok,false);assert.deepEqual(f.events,[]);
});
test("inventory monitor refuses expired, wrong character, absent token, and open map",async()=>{
 for(const opts of [{monitor:null},{monitor,title:"Other - Echoes of Madrigal"},{monitor,labels:["World Map"]},{monitor,visibility:"hidden"},{monitor,editable:true}]){
  const f=fixture(opts);assert.equal((await f.send(monitorMessage("monitorOpen"))).ok,false);assert.deepEqual(f.events,[]);
 }
 const f=fixture({monitor});f.advance(30000);assert.equal((await f.send(monitorMessage("monitorOpen"))).ok,false);
});
test("only full inventory may enable live native sale",async()=>{
 for(const n of [0,195,220,239,240]){
  const f=saleFixture({slotText:n+" / 240 slots (40 locked)"});
  const r=await f.send(inspect);assert.equal(r.probe.canSell,n===240);
  if(n<240){assert.equal((await f.send(sellAction)).ok,false);assert.deepEqual(f.tree.clicks,[]);}
 }
});

function workerFixture({occupied=239,active=true,alreadyOpen=false,readError=false,run=null,template=null,driver=null,match=()=>({ok:true,x:.5,y:.5}),arrivalVerified=false,hybridVerified=false,popupOpenFor=0,windowFocused=true,popupAfterCapture=false}={}){
 let listener,alarmListener,now=100000,tab={id:1,active:true,url:"https://echoesofmadrigal.com/play/next/",title:"Zephyron - Echoes of Madrigal"};
 const session={...(run?{run}:{})},local={...(template?{bolporTemplate:template}:{}),...(arrivalVerified?{arrivalTestVerified:true}:{}),...(hybridVerified?{hybridTestVerified:true}:{})},alarms=new Map(),messages=[],captures=[];
 const store=obj=>({get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,structuredClone(obj[k])])),set:async data=>Object.assign(obj,structuredClone(data)),remove:async k=>delete obj[k],setAccessLevel:async()=>{}});
 const chrome={runtime:{id:"test",getURL:x=>"ext:"+x,getContexts:async()=>now<100000+popupOpenFor||(popupAfterCapture&&captures.length)?[{contextType:"POPUP"}]:[],onMessage:{addListener:f=>listener=f},onStartup:{addListener:()=>{}},onInstalled:{addListener:()=>{}}},storage:{session:store(session),local:store(local)},
  windows:{get:async()=>({focused:windowFocused})},tabs:{get:async()=>({...tab}),sendMessage:async(id,m)=>{messages.push(m.type);if(driver&&(["cycleProbe","cycleAction","probe"].includes(m.type)||m.type.startsWith("pilot")))return driver(m,session);const slots={occupied,capacity:240,locked:40};
    if(m.type==="monitorProbe")return {ok:true,canvas:true,nonce:"page"};
    if(m.type==="monitorOpen")return alreadyOpen?{ok:true,opened:false,slots}:{ok:true,opened:true};
    if(m.type==="monitorRead")return readError?{ok:false,error:"Unreadable"}:{ok:true,slots};
    if(m.type==="monitorClose")return {ok:true,slots};if(m.type==="monitorVerifyClosed")return {ok:true};return {ok:false,error:"Unexpected action"};
  },captureVisibleTab:async()=>{captures.push(now);return "data:image/png;base64,AA==";},onRemoved:{addListener:()=>{}},onUpdated:{addListener:()=>{}}},
  alarms:{create:async(name,spec)=>alarms.set(name,spec.when),clear:async name=>alarms.delete(name),onAlarm:{addListener:f=>alarmListener=f}}};
 const ctx={chrome,allowed:u=>u===tab.url,validate:rows=>rows,firstDeadlines:()=>[now+300000],dueIndices:()=>[],Date:{now:()=>now},crypto:{randomUUID:()=>"worker-monitor"},decideCycle,phaseLimit,frameSize:()=>({width:100,height:100}),findTemplate:match,recognizeOffscreen:async()=>match(),fetch:async()=>({blob:async()=>({})}),createImageBitmap:async()=>({width:100,height:100,close:()=>{}}),OffscreenCanvas:class{getContext(){return {drawImage(){},getImageData(){return {};}}}},setTimeout:(f,ms)=>setTimeout(()=>{if(driver&&ms<2000)now+=ms;f();},ms<2000?0:ms),clearTimeout};
 vm.runInNewContext(source("worker.js").replace(/^import .*?;\n/gm,""),ctx);
 const send=m=>new Promise(resolve=>listener(m,{id:"test",url:"ext:popup.html"},resolve));
 return {send,session,local,alarms,messages,captures,tab,cycleTick:()=>ctx.cycleTick(),setActive:v=>tab.active=v,advance:ms=>{now+=ms}};
}
const monitorStart={type:"monitorStart",confirmed:true,minutes:20,tabId:1};
test("worker schedules first inventory check exactly 20 minutes after start",async()=>{
 const f=workerFixture();assert.equal((await f.send(monitorStart)).ok,true);assert.equal(f.alarms.get("flyff-inventory"),1300000);assert.equal(f.session.monitor.minutes,20);assert.deepEqual(f.messages,["monitorProbe"]);
});
test("partial inventory opens, reads, closes and schedules another check; no sale or teleport",async()=>{
 const f=workerFixture();await f.send(monitorStart);f.advance(1200000);
 assert.equal((await f.send({type:"monitorNow"})).ok,true);
 assert.deepEqual(f.messages,["monitorProbe","monitorOpen","monitorRead","monitorClose","monitorVerifyClosed"]);
 assert.equal(f.session.monitorResult.slots.occupied,239);assert.equal(f.alarms.get("flyff-inventory"),2500000);
});
test("full inventory stops schedule and Zephyron buffs without auto sell or closing full inventory",async()=>{
 const f=workerFixture({occupied:240,run:{tabId:1,rows:[{enabled:true,key:"1"}]}});await f.send(monitorStart);
 assert.equal((await f.send({type:"monitorNow"})).ok,true);
 assert.deepEqual(f.messages,["monitorProbe","monitorOpen","monitorRead"]);assert.equal(f.session.monitor,undefined);assert.equal(f.session.run,undefined);assert.match(f.session.monitorResult.status,/FULL/);assert.equal(f.alarms.has("flyff-inventory"),false);
});
test("already open inventory is read but never closed by monitor",async()=>{
 const f=workerFixture({alreadyOpen:true});await f.send(monitorStart);assert.equal((await f.send({type:"monitorNow"})).ok,true);
 assert.deepEqual(f.messages,["monitorProbe","monitorOpen"]);assert.equal(f.session.monitorResult.slots.occupied,239);
});
test("inactive tab skipped without input; monitor can be stopped",async()=>{
 const f=workerFixture();await f.send(monitorStart);f.setActive(false);assert.equal((await f.send({type:"monitorNow"})).ok,true);
 assert.deepEqual(f.messages,["monitorProbe"]);assert.match(f.session.monitorResult.status,/Skipped/);
 assert.equal((await f.send({type:"monitorStop"})).ok,true);assert.equal(f.session.monitor,undefined);assert.equal(f.alarms.has("flyff-inventory"),false);
});
test("unreadable inventory stops monitor rather than retry or sell",async()=>{
 const f=workerFixture({readError:true});await f.send(monitorStart);assert.equal((await f.send({type:"monitorNow"})).ok,false);
 assert.deepEqual(f.messages,["monitorProbe","monitorOpen","monitorRead"]);assert.equal(f.session.monitor,undefined);assert.match(f.session.monitorResult.status,/Unreadable/);
});
test("monitor start rejects unconfirmed key, invalid interval and conflicting key 7 buff",async()=>{
 for(const req of [{...monitorStart,confirmed:false},{...monitorStart,minutes:0}]){
  const f=workerFixture();assert.equal((await f.send(req)).ok,false);assert.equal(f.session.monitor,undefined);
 }
 const f=workerFixture({run:{tabId:1,rows:[{enabled:true,key:"7"}]}});assert.equal((await f.send(monitorStart)).ok,false);
});
test("monitor closes only the inventory it opened and verifies closed state",async()=>{
 const f=fixture({monitor});
 const original={...f.document};
 await f.send(monitorMessage("monitorOpen"));
 const tree=merchantTree({inventoryOnly:true,inventory:true,saleStats:true,slotText:"239 / 240 slots (40 locked)"});
 Object.assign(f.document,tree.document);
 assert.equal((await f.send(monitorMessage("monitorRead"))).slots.occupied,239);
 assert.equal((await f.send(monitorMessage("monitorClose"))).ok,true);
 assert.deepEqual(f.events,[["keydown","7","Digit7"],["keyup","7","Digit7"]]);assert.deepEqual(tree.clicks,["×"]);
 assert.equal((await f.send(monitorMessage("monitorVerifyClosed"))).ok,false);
 Object.assign(f.document,original);assert.equal((await f.send(monitorMessage("monitorVerifyClosed"))).ok,true);
});
test("inventory that fills between read and close is left open",async()=>{
 const f=fixture({monitor});await f.send(monitorMessage("monitorOpen"));
 const tree=merchantTree({inventoryOnly:true,inventory:true,saleStats:true,slotText:"239 / 240 slots (40 locked)"});
 Object.assign(f.document,tree.document);
 assert.equal((await f.send(monitorMessage("monitorRead"))).slots.occupied,239);
 tree.slots.text="240 / 240 slots (40 locked)";
 const result=await f.send(monitorMessage("monitorClose"));assert.equal(result.full,true);assert.equal(result.slots.occupied,240);assert.equal(f.events.length,2);
});

test("integrated cycle start requires explicit consent and saved Bolpor calibration",async()=>{
 const a=workerFixture({template:{saved:true}});assert.equal((await a.send({...monitorStart,autoCycle:true})).ok,false);
 const b=workerFixture();assert.equal((await b.send({...monitorStart,autoCycle:true,cycleConsent:true})).ok,false);
});
test("full check arms integrated cycle, partial does not",async()=>{
 for(const n of [239,240]){
  const f=workerFixture({occupied:n,template:{saved:true}});
  assert.equal((await f.send({...monitorStart,autoCycle:true,cycleConsent:true})).ok,true);
  assert.equal((await f.send({type:"monitorNow"})).ok,true);
  assert.equal(!!f.session.cycle,n===240);
  if(n===240){assert.equal(f.session.cycle.phase,"full");assert.equal(f.alarms.has("flyff-cycle"),true);}
  assert.deepEqual(f.messages.slice(0,3),["monitorProbe","monitorOpen","monitorRead"]);
 }
});
test("cycle driver follows verified full-inventory round trip in order",()=>{
 const full={occupied:240,capacity:240,locked:40,penya:100},partial={occupied:40,capacity:240,locked:40,penya:200};
 const cases=[
 ["full",{slots:full,canCloseInventory:true},"closeFullInventory","huntOpen"],["huntOpen",{ready:true},"openHuntBefore","huntStop"],
 ["huntStop",{canStopHunt:true},"stopHunt","huntClose"],["huntClose",{huntStatus:"stopped",canCloseHunt:true},"closeHuntBefore","teleportOpen"],
 ["teleportOpen",{ready:true},"openTeleport","teleportSelect"],["teleportSelect",{canSelect:true},"selectDarkon","teleportTravel"],
 ["teleportTravel",{canTravel:true},"travelDarkon","townMap"],["townMap",{ready:true},"openTownMap","townSearch"],
 ["townSearch",{canSearch:true},"searchBolpor","townRoute"],["townRoute",{canRoute:true,distance:70},"routeBolpor","townArrive"],
 ["townArrive",{nearby:true,flag:"no flag"},null,"townClose"],["townClose",{nearby:true,flag:"no flag",canCloseMap:true},"closeTownMap","npc"],
 ["npc",{ready:true},"interactBolpor","trade"],["trade",{canTrade:true},"openTrade","sell"],
 ["sell",{canSell:true,saleStats:full},"sellJunk","verifySale"],["verifySale",{saleReport:{status:"consistent",slotsRemoved:200,penyaGained:100}},null,"shopClose"],
 ["shopClose",{bolporShop:true,canCloseShop:true},"closeShop","inventoryClose"],["inventoryClose",{slots:partial,canCloseInventory:true},"closeSoldInventory","azria"],
 ["azria",{ready:true},"returnAzria","farmMap"],["farmMap",{ready:true},"openFarmMap","farmSearch"],
 ["farmSearch",{canFarmSearch:true},"searchFarm","farmRoute"],["farmRoute",{canFarmRoute:true,farmDistance:327},"routeFarm","farmArrive"],
 ["farmArrive",{farmNearby:true},null,"farmClose"],["farmClose",{farmNearby:true,canCloseMap:true},"closeFarmMap","resumeOpen"],
 ["resumeOpen",{ready:true},"openHuntAfter","resumeStart"],["resumeStart",{huntStatus:"stopped",canStartHunt:true},"startHunt","verifyHunt"],
 ["verifyHunt",{huntStatus:"fighting ghost king"},null,"resumeClose"],["resumeClose",{huntStatus:"fighting ghost king",canCloseHunt:true},"closeHuntAfter","complete"]
 ];
 for(const [phase,probe,action,next] of cases){const d=decideCycle(phase,probe);assert.equal(d.action??null,action,phase);assert.equal(d.next,next,phase);}
 assert.equal(decideCycle("complete",{ready:true}).done,true);
});
test("cycle refuses partial inventory, unverified sale, route and wrong Auto Hunt target",()=>{
 assert.ok(decideCycle("full",{slots:{occupied:239,capacity:240}}).halt);
 assert.ok(decideCycle("sell",{bolporShop:true,inventoryVerified:true,slots:{occupied:239,capacity:240}}).halt);
 assert.ok(decideCycle("verifySale",{saleReport:{status:"unchanged"}}).wait);
 assert.ok(decideCycle("townRoute",{distance:250}).halt);
 assert.ok(decideCycle("farmRoute",{farmDistance:3000}).halt);
 assert.ok(decideCycle("verifyHunt",{huntStatus:"running or paused"}).wait);
 assert.ok(phaseLimit("farmArrive")>phaseLimit("sell"));
});
test("unrecognized close controls pause at safe verified checkpoints",()=>{
 for(const [phase,p,next] of [["huntClose",{huntStatus:"stopped"},"teleportOpen"],["townClose",{nearby:true,flag:"no flag"},"npc"],["shopClose",{bolporShop:true},"inventoryClose"],["farmClose",{farmNearby:true},"resumeOpen"],["resumeClose",{huntStatus:"fighting ghost king"},"complete"]]){
  const d=decideCycle(phase,p);assert.ok(d.pause);assert.equal(d.next,next);
 }
});
const cycleMessage=(action,extra={})=>({type:"cycleAction",nonce:"nonce",token:"cycle1",expires:110000,action,...extra});
test("cycle action needs persisted pending action, matching token and no repeats",async()=>{
 const f=fixture({cycle:{token:"cycle1",pending:"openTeleport"}});
 assert.equal((await f.send(cycleMessage("returnAzria"))).ok,false);
 assert.equal((await f.send(cycleMessage("openTeleport",{token:"wrong"}))).ok,false);
 assert.equal((await f.send(cycleMessage("openTeleport"))).ok,true);
 assert.equal((await f.send(cycleMessage("openTeleport"))).ok,false);
 assert.deepEqual(f.events,[["keydown","4","Digit4"],["keyup","4","Digit4"]]);
});
test("cycle refuses selling partial or changed balances even with persisted sale authorization",async()=>{
 for(const n of [239,240]){
  const tree=merchantTree({shop:true,inventory:true,saleStats:true,slotText:n+" / 240 slots (40 locked)"});
  const f=fixture({cycle:{token:"cycle1",pending:"sellJunk"},tree});
  const r=await f.send(cycleMessage("sellJunk",{baseline:{occupied:n,capacity:240,locked:40,penya:0}}));
  assert.equal(r.ok,false);assert.deepEqual(tree.clicks,[]);
 }
});
test("cycle sale uses single native action with full matching balances and verifies changed totals",async()=>{
 const tree=merchantTree({shop:true,inventory:true,saleStats:true});
 const f=fixture({cycle:{token:"cycle1",pending:"sellJunk"},tree});
 const p=await f.send({type:"cycleProbe",nonce:"nonce",token:"cycle1",expires:110000});
 assert.equal(p.probe.canSell,true);
 assert.equal((await f.send(cycleMessage("sellJunk",{baseline:p.probe.saleStats}))).ok,true);
 assert.equal((await f.send(cycleMessage("sellJunk",{baseline:p.probe.saleStats}))).ok,false);
 assert.deepEqual(tree.clicks,["Sell junk"]);
 tree.slots.text="33 / 240 slots (40 locked)";tree.shopMoney.text=tree.invMoney.text="259,509,433 Penya";
 const r=await f.send({type:"cycleProbe",nonce:"nonce",token:"cycle1",expires:110000});assert.equal(r.probe.saleReport.status,"consistent");
});

test("worker integrates all phases, records actions before sending and restores monitor/buffs after verified sale",async()=>{
 const full={occupied:240,capacity:240,locked:40,penya:100},partial={occupied:40,capacity:240,locked:40,penya:200};
 const sale={status:"consistent",before:full,after:partial,slotsRemoved:200,penyaGained:100};
 const probes={
 full:{slots:full,canCloseInventory:true},huntOpen:{ready:true},huntStop:{canStopHunt:true},huntClose:{huntStatus:"stopped",canCloseHunt:true},teleportOpen:{ready:true},teleportSelect:{canSelect:true},teleportTravel:{canTravel:true},
 townMap:{ready:true},townSearch:{canSearch:true},townRoute:{canRoute:true,distance:70},townArrive:{nearby:true,flag:"no flag"},townClose:{nearby:true,flag:"no flag",canCloseMap:true},npc:{ready:true,viewport:{width:100,height:100}},
 trade:{canTrade:true},sell:{canSell:true,saleStats:full},verifySale:{saleReport:sale},shopClose:{bolporShop:true,canCloseShop:true},inventoryClose:{slots:partial,canCloseInventory:true},azria:{ready:true},
 farmMap:{ready:true},farmSearch:{canFarmSearch:true},farmRoute:{canFarmRoute:true,farmDistance:327},farmArrive:{farmNearby:true},farmClose:{farmNearby:true,canCloseMap:true},resumeOpen:{ready:true},resumeStart:{huntStatus:"stopped",canStartHunt:true},verifyHunt:{huntStatus:"fighting ghost king"},resumeClose:{huntStatus:"fighting ghost king",canCloseHunt:true},complete:{ready:true}
 };
 const actions=[];
 const f=workerFixture({occupied:240,template:{saved:true},run:{tabId:1,nonce:"buff-page",rows:[{enabled:true,key:"1"}]},driver:(m,s)=>{
  if(m.type==="probe")return {nonce:"buff-page"};
  if(m.type==="cycleProbe")return {ok:true,probe:probes[s.cycle.phase]};
  assert.equal(s.cycle.pending,m.action);
  assert.ok(!actions.includes(m.action));actions.push(m.action);return {ok:true};
 }});
 assert.equal((await f.send({...monitorStart,autoCycle:true,cycleConsent:true})).ok,true);
 await f.send({type:"monitorNow"});
 for(let i=0;i<10&&f.session.cycle;i++)await f.cycleTick();
 assert.equal(f.session.cycle,undefined);assert.match(f.session.cycleResult.status,/Cycle complete/);
 assert.equal(f.session.monitor.autoCycle,true);assert.equal(f.session.run.nonce,"buff-page");
 assert.equal(actions.filter(a=>a==="sellJunk").length,1);assert.ok(actions.indexOf("sellJunk")<actions.indexOf("returnAzria")&&actions.indexOf("returnAzria")<actions.indexOf("startHunt"));
});

test("key 7 Inventory hotbar label alone is not an open panel",async()=>{
 const f=fixture({monitor,labels:["Inventory","Teleport"]});
 const r=await f.send(monitorMessage("monitorOpen"));
 assert.equal(r.ok,true);assert.equal(r.opened,true);
 assert.deepEqual(f.events,[["keydown","7","Digit7"],["keyup","7","Digit7"]]);
 assert.equal((await f.send(monitorMessage("monitorVerifyClosed"))).ok,true);
});
test("visible inventory controls with unreadable totals block any key toggle",async()=>{
 for(const labels of [["Inventory","Sell junk"],["Inventory","Sort"],["Inventory","Lock"],["Sell junk"]]){
  const f=fixture({monitor,labels});
  assert.equal((await f.send(monitorMessage("monitorOpen"))).ok,false);
  assert.equal((await f.send(monitorMessage("monitorVerifyClosed"))).ok,false);
  assert.deepEqual(f.events,[]);
 }
 const f=inventoryFixture("unreadable");
 assert.equal((await f.send(monitorMessage("monitorOpen"))).ok,false);
 assert.deepEqual(f.events,[]);
});

test("monitor uses one native Close button and no second key 7; ambiguous or missing close stops",async()=>{
 for(const opts of [{inventoryClose:""},{duplicateInventoryClose:true}]){
  const f=fixture({monitor});await f.send(monitorMessage("monitorOpen"));
  const tree=merchantTree({inventoryOnly:true,inventory:true,saleStats:true,slotText:"239 / 240 slots (40 locked)",...opts});
  Object.assign(f.document,tree.document);
  const r=await f.send(monitorMessage("monitorClose"));assert.equal(r.ok,false);assert.match(r.error,/Close button not verified/);
  assert.equal(f.events.length,2);assert.deepEqual(tree.clicks,[]);
 }
});
test("integrated cycle closes full and sold inventory using native button, never key 7",async()=>{
 for(const [a,n] of [["closeFullInventory",240],["closeSoldInventory",35]]){
  const tree=merchantTree({inventoryOnly:true,inventory:true,saleStats:true,slotText:n+" / 240 slots (40 locked)"});
  const f=fixture({cycle:{token:"cycle1",pending:a},tree});
  assert.equal((await f.send(cycleMessage(a))).ok,true);assert.deepEqual(tree.clicks,["×"]);assert.deepEqual(f.events,[]);
 }
});
test("unrecognized inventory Close pauses integrated cycle at verified full or sold inventory",()=>{
 assert.equal(decideCycle("full",{slots:{occupied:240,capacity:240}}).next,"huntOpen");
 assert.ok(decideCycle("full",{slots:{occupied:240,capacity:240}}).pause);
 assert.ok(decideCycle("inventoryClose",{slots:{occupied:35,capacity:240}}).pause);
});

test("cycle clears the actual stale Azria flag after Darkon teleport; local routes are not cleared",async()=>{
 for(const [flag,shouldClear] of [["Flag: 16444, 17138 17917 m away",true],["Flag: 16444, 17138 17,917 m away (walking)",true],["Flag: 16444, 17138 120 m away",false],["Flag: unreadable",false]]){
  const tree=mapTree({query:"",flag});
  const f=fixture({cycle:{token:"cycle1",pending:"clearTownRoute"},tree});
  const p=await f.send({type:"cycleProbe",nonce:"nonce",token:"cycle1",expires:110000});
  assert.equal(p.ok,true,JSON.stringify(p));
  assert.equal(p.probe.canClearStaleRoute,shouldClear,flag);
  assert.equal(p.probe.canSearch,false);
  const r=await f.send(cycleMessage("clearTownRoute"));
  assert.equal(r.ok,shouldClear,flag);assert.deepEqual(tree.clicks,shouldClear?["Stop"]:[]);
  if(shouldClear){assert.equal((await f.send(cycleMessage("clearTownRoute"))).ok,false);tree.flagNode.text="";const cleared=await f.send({type:"cycleProbe",nonce:"nonce",token:"cycle1",expires:110000});assert.equal(cleared.probe.flag,"no flag");assert.equal(cleared.probe.canSearch,true);}
 }
});
test("cycle clears verified distant Bolpor flag after Azria return",async()=>{
 const tree=mapTree({query:"",flag:"Flag: 3832, 4357 17917 m away"});
 const f=fixture({cycle:{token:"cycle1",pending:"clearFarmRoute"},tree});
 assert.equal((await f.send(cycleMessage("clearFarmRoute"))).ok,true);
 assert.deepEqual(tree.clicks,["Stop"]);
});
test("after teleport, clear a stale flag once and wait for no flag before searching",()=>{
 for(const [phase,clear,waitPhase] of [["townSearch","clearTownRoute","townFlagCleared"],["farmSearch","clearFarmRoute","farmFlagCleared"]]){
  assert.equal(decideCycle(phase,{map:true,flagDistance:17917,canClearStaleRoute:true}).action,clear);
  assert.equal(decideCycle(phase,{map:true,flagDistance:17917,canClearStaleRoute:true}).next,waitPhase);
  assert.ok(decideCycle(waitPhase,{map:true,flag:"other or unreadable flag",canClearStaleRoute:true}).wait);
  assert.equal(decideCycle(waitPhase,{map:true,flag:"no flag"}).next,phase);
  assert.ok(decideCycle(phase,{map:true,flagDistance:17917}).pause);
 }
});

test("weak Bolpor recognition preserves checkpoint without dispatch; manual verified dialogue resumes Trade",async()=>{
 let matchCount=0;const actions=[];
 const f=workerFixture({occupied:240,template:{saved:true},match:()=>{matchCount++;return {ok:false,reason:"Visual match too weak."}},driver:(m,s)=>{
  if(m.type==="cycleAction"){actions.push(m.action);return {ok:true};}
  if(s.cycle.phase==="npc")return {ok:true,probe:{ready:true,viewport:{width:100,height:100}}};
  if(s.cycle.phase==="npcRecovery")return {ok:true,probe:{canTrade:true,bolporDialog:true,unsafe:false}};
  if(s.cycle.phase==="trade")return {ok:true,probe:{canTrade:true}};
  return {ok:true,probe:{}};
 }});
 await f.send({...monitorStart,autoCycle:true,cycleConsent:true});await f.send({type:"monitorNow"});
 f.session.cycle.phase="npc";
 await f.cycleTick();
 assert.equal(matchCount,1);assert.deepEqual(actions,[]);assert.equal(f.session.cycle.paused,true);
 assert.equal(f.session.cycle.phase,"npcRecovery");assert.match(f.session.cycleResult.status,/Visual match too weak/);assert.equal(f.alarms.has("flyff-cycle"),false);
 await f.cycleTick();assert.equal(matchCount,1);
 assert.equal((await f.send({type:"cycleResume"})).ok,true);
 await f.cycleTick();assert.deepEqual(actions,["openTrade"]);assert.equal(f.session.cycle.phase,"sell");
});
test("Bolpor recovery requires either safe ready scene or verified dialogue",()=>{
 assert.equal(decideCycle("npcRecovery",{ready:true}).next,"npc");
 assert.equal(decideCycle("npcRecovery",{canTrade:true,bolporDialog:true,unsafe:false}).next,"trade");
 for(const p of [{canTrade:true},{bolporDialog:true},{canTrade:true,bolporDialog:true,unsafe:true},{bolporShop:true},{ready:false}]){
  assert.ok(decideCycle("npcRecovery",p).wait);
 }
});

function npcDomFixture({names=["Bolpor"],tag="BUTTON",occluded=false,labels=[],disabled=false,monitor=null}={}){
 const clicks=[];
 const nodes=names.map((name,i)=>{
  const n={tagName:tag,textContent:name,childElementCount:0,disabled,parentElement:null,
   getBoundingClientRect:()=>({width:70,height:20,left:100+i*100,right:170+i*100,top:100,bottom:120}),
   getAttribute:()=>null,closest:q=>q==="button,[role=button]"&&tag==="BUTTON"?n:null,
   contains:x=>x===n,click:()=>clicks.push(n.textContent)};
  return n;
 });
 const all=[...nodes,...labels.map(textContent=>({tagName:"SPAN",textContent,childElementCount:0,closest:()=>null,querySelectorAll:()=>[],matches:()=>false,getAttribute:()=>null,getBoundingClientRect:()=>({width:10,height:10,left:10,right:20,top:10,bottom:20})}))];
 const tree={document:{querySelectorAll:()=>all,elementFromPoint:(x,y)=>occluded?null:nodes.find(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})}};
 return {...fixture({tree,monitor}),clicks,nodes,all};
}
const domClick={...menu,type:"pilotNpcDom",npcConfirmed:true};
test("Bolpor DOM inspection is read-only; one exact interactive element can be tested once without canvas",async()=>{
 const f=npcDomFixture();const r=await f.send(inspect);
 assert.equal(r.probe.canNpcDom,true);assert.equal(r.probe.npcDomCount,1);assert.deepEqual(f.clicks,[]);
 assert.equal((await f.send(domClick)).ok,true);assert.deepEqual(f.clicks,["Bolpor"]);assert.equal(f.events.length,0);
 assert.equal((await f.send(domClick)).ok,false);assert.equal((await f.send(inspect)).probe.canNpcDom,false);
});
test("Bolpor DOM test rejects missing, noninteractive, disabled, duplicate, obstructed or map labels",async()=>{
 for(const opts of [{names:[]},{tag:"SPAN"},{disabled:true},{names:["Bolpor","Bolpor"]},{occluded:true},{labels:["World Map"]},{labels:["Trade"]}]){
  const f=npcDomFixture(opts);const r=await f.send(inspect);assert.equal(r.ok,true,JSON.stringify({opts,r}));assert.equal(r.probe.canNpcDom,false,JSON.stringify(opts));assert.equal((await f.send(domClick)).ok,false);assert.deepEqual(f.clicks,[]);
 }
});
test("Bolpor DOM click rejects changed target, missing consent, and active monitor",async()=>{
 for(const scenario of ["change","consent","monitor"]){
  const f=npcDomFixture(scenario==="monitor"?{monitor:{token:"live"}}:{});assert.equal((await f.send(inspect)).probe.canNpcDom,true);
  if(scenario==="change")f.nodes[0].textContent="Other NPC";
  assert.equal((await f.send({...domClick,npcConfirmed:scenario!=="consent"})).ok,false);assert.deepEqual(f.clicks,[]);
 }
});

test("OCR mode can arm the integrated cycle without any saved camera template",async()=>{
 const f=workerFixture({occupied:240});
 assert.equal((await f.send({...monitorStart,autoCycle:true,cycleConsent:true,useOcr:true})).ok,true);
 await f.send({type:"monitorNow"});assert.equal(f.session.cycle.monitor.useOcr,true);
});
test("OCR recognition failure pauses safely before any click; successful OCR dispatches once",async()=>{
 for(const success of [false,true]){
  const actions=[];
  const f=workerFixture({occupied:240,match:()=>success?{ok:true,x:.5,y:.5,confidence:95}:{ok:false,reason:"No unique name"},driver:(m,s)=>{
   if(m.type==="cycleAction"){actions.push(m.action);return {ok:true};}
   return {ok:true,probe:s.cycle.phase==="npc"?{ready:true,viewport:{width:100,height:100}}:{}};
  }});
  await f.send({...monitorStart,autoCycle:true,cycleConsent:true,useOcr:true});await f.send({type:"monitorNow"});
  f.session.cycle.phase="npc";await f.cycleTick();
  if(success){assert.deepEqual(actions,["interactBolpor"]);assert.equal(f.session.cycle.phase,"trade");}
  else{assert.deepEqual(actions,[]);assert.equal(f.session.cycle.paused,true);assert.match(f.session.cycleResult.status,/OCR/);}
 }
});

test("supervised arrival checks exact map result, closes map, then attempts one canvas click",async()=>{
 const f=fixture(),clear={...f.document};
 const tree=mapTree({distance:3,mapClose:true});Object.assign(f.document,tree.document);
 const close={...menu,type:"pilotArrivalClose",npcConfirmed:true},click={...menu,type:"pilotArrivalClick",npcConfirmed:true};
 await f.send(inspect);assert.equal((await f.send(close)).ok,true);assert.deepEqual(tree.clicks,["×"]);
 Object.assign(f.document,clear);assert.equal((await f.send(click)).ok,true);assert.equal(f.events.length,5);
 assert.equal((await f.send(click)).ok,false);assert.equal(f.events.length,5);
});
test("arrival refuses missing map proof, far distance, active flag, or expired proof",async()=>{
 for(const opts of [{distance:4},{distance:3,flag:"Flag: 3832, 4357 3 m away"},{distance:3,kind:"Monster"},{distance:3,mapClose:false}]){
  const tree=mapTree({mapClose:true,...opts}),f=fixture({tree});
  await f.send(inspect);assert.equal((await f.send({...menu,type:"pilotArrivalClose",npcConfirmed:true})).ok,false);assert.deepEqual(tree.clicks,[]);assert.deepEqual(f.events,[]);
 }
 const f=fixture();assert.equal((await f.send({...menu,type:"pilotArrivalClick",npcConfirmed:true})).ok,false);assert.deepEqual(f.events,[]);
 const g=fixture(),clear={...g.document};Object.assign(g.document,mapTree({distance:3,mapClose:true}).document);
 await g.send(inspect);assert.equal((await g.send({...menu,type:"pilotArrivalClose",npcConfirmed:true})).ok,true);
 Object.assign(g.document,clear);g.advance(21000);
 assert.equal((await g.send({...menu,type:"pilotArrivalClick",npcConfirmed:true,expires:125000})).ok,false);assert.deepEqual(g.events,[]);
});
test("arrival mode requires successful supervised proof but no OCR or calibration",async()=>{
 const input={...monitorStart,autoCycle:true,cycleConsent:true,useArrival:true};
 const a=workerFixture();assert.equal((await a.send(input)).ok,false);
 const b=workerFixture({arrivalVerified:true,occupied:240});assert.equal((await b.send(input)).ok,true);
 await b.send({type:"monitorNow"});assert.equal(b.session.cycle.monitor.useArrival,true);assert.equal(b.session.cycle.monitor.useOcr,false);
});
test("supervised worker verifies actual dialogue and never opens trade or sells",async()=>{
 for(const correct of [true,false]){
  let inspected=false;
  const f=workerFixture({driver:(m)=>{
    if(m.type==="pilotInspect"){if(!inspected){inspected=true;return {ok:true,probe:{nonce:"page",map:true,distance:3,flag:"no flag"}};}
     return {ok:true,probe:{nonce:"page",bolporDialog:correct,canTrade:correct}};}
    if(["pilotArrivalClose","pilotArrivalClick"].includes(m.type))return {ok:true};
    throw Error("Unexpected action");
  }});
  const r=await f.send({type:"pilotArrivalTest",tabId:1,npcConfirmed:true});
  assert.equal(r.ok,correct);assert.equal(!!f.local.arrivalTestVerified,correct);
  assert.equal(f.messages.filter(x=>x==="pilotArrivalClick").length,1);
  assert.ok(!f.messages.includes("pilotTradeBolpor")&&!f.messages.includes("pilotSellJunk"));
 }
});
test("integrated arrival uses exactly one estimated click, only verified dialogue enables Trade",()=>{
 const ready={ready:true};
 assert.equal(decideCycle("npc",ready,true).action,"interactBolporArrival");
 assert.equal(decideCycle("npc",ready,true).next,"arrivalVerify");
 assert.equal(decideCycle("townClose",{nearby:true,flag:"no flag",distance:4,canCloseMap:true},true).next,"arrivalRecovery");
 assert.equal(decideCycle("arrivalVerify",{canTrade:true,bolporDialog:true},true).next,"trade");
 assert.equal(decideCycle("arrivalVerify",{canTrade:true,bolporDialog:false},true).next,"arrivalRecovery");
 assert.ok(decideCycle("arrivalRecovery",ready,true).wait);
 assert.ok(decideCycle("trade",{canTrade:true,bolporDialog:false},true).wait);
});
test("integrated arrival bypasses OCR and visual template capture; wrong dialogue pauses without retry",async()=>{
 let matchCount=0;const actions=[];
 const f=workerFixture({arrivalVerified:true,occupied:240,match:()=>{matchCount++;return {ok:false}},driver:(m,s)=>{
  if(m.type==="cycleAction"){actions.push(m.action);return {ok:true};}
  if(s.cycle.phase==="npc")return {ok:true,probe:{ready:true}};
  if(s.cycle.phase==="arrivalRecovery")return {ok:true,probe:{canTrade:true,bolporDialog:true}};
  if(s.cycle.phase==="trade")return {ok:true,probe:{canTrade:true,bolporDialog:true}};
  return {ok:true,probe:{}};
 }});
 await f.send({...monitorStart,autoCycle:true,cycleConsent:true,useArrival:true});await f.send({type:"monitorNow"});
 f.session.cycle.phase="npc";await f.cycleTick();
 assert.equal(matchCount,0);assert.deepEqual(actions,["interactBolporArrival"]);assert.equal(f.session.cycle.phase,"arrivalRecovery");assert.ok(f.session.cycle.paused);
 await f.send({type:"cycleResume"});await f.cycleTick();assert.deepEqual(actions,["interactBolporArrival","openTrade"]);
});

test("integrated content click requires its own fresh verified map close and unobstructed canvas",async()=>{
 const cycle={token:"cycle1",pending:"closeTownMap",monitor:{useArrival:true}};
 const f=fixture({cycle}),clear={...f.document};
 const tree=mapTree({distance:3,mapClose:true});Object.assign(f.document,tree.document);
 assert.equal((await f.send(cycleMessage("closeTownMap"))).ok,true);assert.deepEqual(tree.clicks,["×"]);
 cycle.pending="interactBolporArrival";Object.assign(f.document,clear);
 assert.equal((await f.send(cycleMessage("interactBolporArrival"))).ok,true);assert.equal(f.events.length,5);
 assert.equal((await f.send(cycleMessage("interactBolporArrival"))).ok,false);assert.equal(f.events.length,5);
 const bad=fixture({cycle:{token:"cycle1",pending:"interactBolporArrival",monitor:{useArrival:true}}});
 assert.equal((await bad.send(cycleMessage("interactBolporArrival"))).ok,false);assert.deepEqual(bad.events,[]);
});

async function waitHybrid(f){
 for(let i=0;i<150&&f.session.hybridTest?.pending;i++)await new Promise(r=>setTimeout(r,1));
 assert.equal(f.session.hybridTest?.pending,false);
}
function hybridDriver(correct=true){
 let map=true,clicked=false;
 return m=>{
  if(m.type==="pilotInspect")return {ok:true,probe:map?{nonce:"page",map:true,distance:3,flag:"no flag"}:{nonce:"page",ready:!clicked,focused:true,viewport:{width:100,height:100},bolporDialog:clicked&&correct,canTrade:clicked&&correct}};
  if(m.type==="pilotArrivalClose"){map=false;return {ok:true};}
  if(m.type==="pilotHybridClick"){clicked=true;assert.equal(m.confidence,91);return {ok:true};}
  throw Error("Unexpected hybrid action "+m.type);
 };
}
test("hybrid test acknowledges queue, waits until popup is closed for four seconds, and verifies dialogue without Trade",async()=>{
 const f=workerFixture({driver:hybridDriver(),popupOpenFor:2000,match:()=>({ok:true,x:.45,y:.55,confidence:91})});
 const result=await f.send({type:"pilotHybridStart",tabId:1,npcConfirmed:true});
 assert.equal(result.queued,true);assert.equal(f.captures.length,0);
 await waitHybrid(f);
 assert.equal(f.captures.length,1);assert.ok(f.captures[0]>=106000);
 assert.equal(f.messages.filter(m=>m==="pilotHybridClick").length,1);
 assert.equal(f.local.hybridTestVerified,true);assert.match(f.session.hybridTest.status,/Verified Bolpor dialogue/);
 assert.ok(!f.messages.includes("pilotTradeBolpor"));
});
test("hybrid test refuses open or reopened popup, unfocused game, and weak OCR",async()=>{
 for(const opts of [{popupOpenFor:20000},{popupAfterCapture:true},{windowFocused:false},{match:()=>({ok:true,x:.45,y:.55,confidence:70})}]){
  const f=workerFixture({driver:hybridDriver(),match:()=>({ok:true,x:.45,y:.55,confidence:91}),...opts});
  assert.equal((await f.send({type:"pilotHybridStart",tabId:1,npcConfirmed:true})).queued,true);
  await waitHybrid(f);
  assert.equal(f.local.hybridTestVerified,undefined);assert.ok(!f.messages.includes("pilotHybridClick"));
  if(opts.popupOpenFor||opts.windowFocused===false)assert.equal(f.captures.length,0);
  assert.match(f.session.hybridTest.status,/Stopped/);
 }
});
test("hybrid integrated mode requires separate successful hybrid dialogue test",async()=>{
 const input={...monitorStart,autoCycle:true,cycleConsent:true,useHybrid:true};
 const a=workerFixture({arrivalVerified:true});assert.equal((await a.send(input)).ok,false);
 const b=workerFixture({hybridVerified:true,occupied:240});assert.equal((await b.send(input)).ok,true);await b.send({type:"monitorNow"});
 assert.equal(b.session.cycle.monitor.useHybrid,true);
 assert.equal(decideCycle("npc",{ready:true},true,true).action,"interactBolporHybrid");
 assert.ok(decideCycle("trade",{canTrade:true,bolporDialog:false},true,true).wait);
});
test("hybrid content refuses click without fresh arrival, weak confidence or changed viewport",async()=>{
 for(const opts of [{confidence:70},{width:999},{}]){
  const f=fixture(),clear={...f.document};
  Object.assign(f.document,mapTree({distance:3,mapClose:true}).document);
  await f.send(inspect);assert.equal((await f.send({...menu,type:"pilotArrivalClose",npcConfirmed:true})).ok,true);
  Object.assign(f.document,clear);f.advance(4000);
  const click={...menu,type:"pilotHybridClick",npcConfirmed:true,x:.45,y:.54,width:1000,height:1000,confidence:91,...opts};
  const r=await f.send(click);assert.equal(r.ok,Object.keys(opts).length===0);
  assert.equal(f.events.length,r.ok?5:0);assert.equal((await f.send(click)).ok,false);
 }
 const f=fixture();assert.equal((await f.send({...menu,type:"pilotHybridClick",npcConfirmed:true,x:.45,y:.54,width:1000,height:1000,confidence:91})).ok,false);
});

test("integrated hybrid waits for focus recovery, sends only OCR click, pauses on wrong dialogue",async()=>{
 for(const correct of [true,false]){
  const actions=[];
  const f=workerFixture({hybridVerified:true,occupied:240,match:()=>({ok:true,x:.45,y:.55,confidence:91}),driver:(m,s)=>{
   if(m.type==="cycleAction"){actions.push(m.action);return {ok:true};}
   if(s.cycle.phase==="npc")return {ok:true,probe:{ready:true,focused:true,viewport:{width:100,height:100}}};
   if(["arrivalVerify","trade"].includes(s.cycle.phase))return {ok:true,probe:{bolporDialog:correct,canTrade:correct}};
   return {ok:true,probe:{}};
  }});
  await f.send({...monitorStart,autoCycle:true,cycleConsent:true,useHybrid:true});await f.send({type:"monitorNow"});f.session.cycle.phase="npc";
  for(let i=0;i<3&&!f.session.cycle?.paused&&f.session.cycle?.phase!=="sell";i++)await f.cycleTick();
  assert.equal(f.captures.length,1);assert.deepEqual(actions,correct?["interactBolporHybrid","openTrade"]:["interactBolporHybrid"]);
  if(!correct)assert.equal(f.session.cycle.phase,"arrivalRecovery");
 }
});
