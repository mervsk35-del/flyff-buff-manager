import test from "node:test";
import assert from "node:assert/strict";
import {ocrBlockReason,ocrInspectionReason} from "./ocr-button.mjs";
const ready={gameAllowed:true,confirmed:true};
test("OCR can start immediately after reopening popup without existing inspection nonce",()=>{
 assert.equal(ocrBlockReason({...ready,pilotNonce:null,canCaptureNpc:false}),"");
});
test("actual blocking conditions explain why the test is unavailable",()=>{
 for(const field of ["run","cycle","monitor","pending","pilotPending","monitorPending","npcCapture"])assert.ok(ocrBlockReason({...ready,[field]:true}),field);
 assert.match(ocrBlockReason({...ready,confirmed:false}),/Confirm/);
 assert.match(ocrBlockReason({...ready,gameAllowed:false}),/Select Zephyron/);
});
test("fresh inspection rejects attempted click, wrong scene, missing canvas or already open dialogue",()=>{
 const p={canvas:true,ready:true,canCaptureNpc:true};
 assert.equal(ocrInspectionReason(p),"");assert.match(ocrInspectionReason({...p,npcAttempt:true}),/Refresh/);
 assert.match(ocrInspectionReason({...p,ready:false}),/Close game/);
 assert.match(ocrInspectionReason({...p,canvas:false}),/canvas/);
 assert.match(ocrInspectionReason({...p,bolporDialog:true}),/already open/);
});
