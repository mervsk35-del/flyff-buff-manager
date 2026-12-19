import test from "node:test";
import assert from "node:assert/strict";
import {allowed,validate,defaults,firstDeadlines,dueIndices} from "./core.mjs";
test("only intended HTTPS play path",()=>{assert(allowed("https://echoesofmadrigal.com/play/next/"));assert(allowed("https://echoesofmadrigal.com/play/next"));assert(!allowed("https://echoesofmadrigal.com/play/next-other"));assert(!allowed("https://echoesofmadrigal.com.evil.test/play/next/"));assert(!allowed("http://echoesofmadrigal.com/play/next/"));});
test("default intervals",()=>assert.deepEqual(validate(defaults).map(r=>r.interval),[310000,312000,315000]));
test("immediate independent enabled deadlines",()=>{const rows=validate(defaults.map((r,i)=>({...r,enabled:i!==1})));assert.deepEqual(firstDeadlines(rows,1000,true),[1000,null,1000]);assert.deepEqual(firstDeadlines(rows,1000,false),[311000,null,316000]);});
test("due only and sorted",()=>assert.deepEqual(dueIndices([10,5,null,30],12),[1,0]));
test("validation rejects duplicate keys",()=>assert.throws(()=>validate(defaults.map(r=>({...r,key:"1"})))));
test("validation rejects short interval",()=>assert.throws(()=>validate(defaults.map(r=>({...r,minutes:0,seconds:1,delay:0})))));
test("at least one enabled",()=>assert.throws(()=>validate(defaults.map(r=>({...r,enabled:false})))));
test("extension only matches explicit game URL", async()=>{
  const {readFile}=await import("node:fs/promises");
  const m=JSON.parse(await readFile(new URL("manifest.json",import.meta.url),"utf8"));
  assert.deepEqual(m.content_scripts[0].matches,["https://echoesofmadrigal.com/play/next","https://echoesofmadrigal.com/play/next/*"]);
  assert(!m.permissions.includes("debugger"));
  assert.equal(m.host_permissions,undefined);
});
