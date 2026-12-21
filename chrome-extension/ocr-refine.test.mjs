import test from "node:test";
import assert from "node:assert/strict";
import {goldPixel,proposeBolpor} from "./ocr-refine.mjs";
import {selectBolpor} from "./ocr-select.mjs";
const frame={width:1919,height:911},crop={x:710,y:255,scale:4};
const w=(text="Bolpor",confidence=54,bbox={x0:1224,y0:596,x1:1380,y1:640})=>({text,confidence,bbox});
const blocks=(...words)=>[{paragraphs:[{lines:[{text:words.map(w=>w.text).join(" "),words}]}]}];
test("weak exact name can propose only an isolated crop, not an interaction",()=>{
 const result=proposeBolpor(blocks(w()),frame,crop);
 assert.equal(result.ok,true);assert.deepEqual(result.box,{x:1010,y:398,width:51,height:23});
 assert.equal(selectBolpor(blocks(w()),frame,crop).ok,false);
});
test("reject ambiguous, misspelled, very weak and out-of-range proposals",()=>{
 for(const words of [[w(),w()],[w("Balpor")],[w("Bolpor",10)],[w("Bolpor",54,{x0:-1200,y0:0,x1:-1100,y1:30})]])assert.equal(proposeBolpor(blocks(...words),frame,crop).ok,false);
});
test("isolated pass requires exact standalone high confidence again",()=>{
 const c={x:1006,y:394,scale:3},b={x0:30,y0:27,x1:147,y1:63};
 assert.equal(selectBolpor(blocks(w("Bolpor",91,b)),frame,c).ok,true);
 assert.equal(selectBolpor(blocks(w("Bolpor",75,b)),frame,c).ok,false);
 assert.equal(selectBolpor(blocks(w("Balpor",99,b)),frame,c).ok,false);
});
test("gold filter suppresses white, blue and dark pixels",()=>{
 assert.equal(goldPixel(220,190,130),true);
 for(const color of [[255,255,255],[100,140,220],[80,50,20]])assert.equal(goldPixel(...color),false);
 assert.equal(goldPixel(160,135,80,true),true);
});
