import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const script=readFileSync(new URL("page.js",import.meta.url),"utf8");
function fixture({url="https://echoesofmadrigal.com/play/next/",editable=false,run={token:"token"}}={}){
 let listener,events=[];
 const body={tagName:"BODY",matches:()=>editable,dispatchEvent:e=>events.push(e)};
 const canvas={tagName:"CANVAS",dispatchEvent:e=>events.push(e)};
 const context={crypto:{randomUUID:()=>"nonce"},location:new URL(url),document:{activeElement:body,body,querySelector:()=>canvas,title:"Game"},KeyboardEvent:class{constructor(type,init){this.type=type;Object.assign(this,init);this.isTrusted=false}},chrome:{runtime:{id:"extension",onMessage:{addListener:fn=>listener=fn}},storage:{session:{get:async()=>({run})}}}};
 vm.runInNewContext(script,context);
 const send=(m,id="extension")=>new Promise(resolve=>{const r=listener(m,{id},resolve);if(r!==true&&m.type!=="probe")resolve(undefined);});
 return {send,events};
}
const press={type:"press",nonce:"nonce",token:"token",key:"1",expires:Date.now()+10000};
test("one ordinary keydown/up pair sent only to game canvas",async()=>{const {send,events}=fixture();assert.equal((await send(press)).status,"posted");assert.deepEqual(events.map(e=>[e.type,e.key,e.code,e.isTrusted]),[["keydown","1","Digit1",false],["keyup","1","Digit1",false]]);});
test("stopped token rejects input",async()=>{const {send,events}=fixture({run:undefined});assert.equal((await send({...press,token:"different"})).status,"stopped");assert.equal(events.length,0);});
test("editable field is protected",async()=>{const {send,events}=fixture({editable:true});assert.equal((await send(press)).status,"skipped");assert.equal(events.length,0);});
test("expired attempt is rejected",async()=>{const {send,events}=fixture();assert.equal((await send({...press,expires:0})).status,"expired");assert.equal(events.length,0);});
test("different site is rejected",async()=>{const {send,events}=fixture({url:"https://example.com/"});assert.equal(await send(press),undefined);assert.equal(events.length,0);});
test("foreign extension sender rejected",async()=>{const {send,events}=fixture();assert.equal(await send(press,"other"),undefined);assert.equal(events.length,0);});
