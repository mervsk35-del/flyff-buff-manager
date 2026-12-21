import test from "node:test";
import assert from "node:assert/strict";
import {selectBolpor} from "./ocr-select.mjs";
const frame={width:1280,height:720},crop={x:256,y:129,scale:2};
const word=(text="Bolpor",confidence=92,bbox={x0:690,y0:350,x1:868,y1:400})=>({text,confidence,bbox});
const line=(text,words)=>({text,words});
const blocks=(...lines)=>[{paragraphs:[{lines}]}];
test("exact name returns normalized interaction point below text",()=>{
 const r=selectBolpor(blocks(line("Bolpor",[word()])),frame,crop);assert.equal(r.ok,true);assert.ok(r.x>.49&&r.x<.52&&r.y>.48&&r.y<.53);
});
test("fuzzy, weak, chat lines, duplicated and missing name are refused",()=>{
 for(const b of [blocks(line("Bolpar",[word("Bolpar")])),blocks(line("Bolpor",[word("Bolpor",60)])),blocks(line("Walking to Bolpor",[word("Walking"),word("to"),word()])),blocks(line("Bolpor",[word()]),line("Bolpor",[word()])),blocks()])assert.equal(selectBolpor(b,frame,crop).ok,false);
});
test("invalid boxes, edge text and UI regions fail closed",()=>{
 for(const box of [{x0:0,y0:0,x1:8,y1:3},{x0:0,y0:0,x1:80,y1:30},{x0:690,y0:350,x1:868,y1:NaN}])assert.equal(selectBolpor(blocks(line("Bolpor",[word("Bolpor",92,box)])),frame,crop).ok,false);
});
