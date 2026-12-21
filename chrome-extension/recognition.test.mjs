import test from "node:test";
import assert from "node:assert/strict";
import {makeTemplate,findTemplate,frameSize,templateViews,addTemplateView,MAX_VIEWS} from "./recognition.mjs";
function frame(width=160,height=100){
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<data.length;i+=4){data[i]=25;data[i+1]=60;data[i+2]=80;data[i+3]=255;}
 return {width,height,data};
}
function paint(f,x,y,w=32,h=32){
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const a=Math.floor(i*8/w),b=Math.floor(j*8/h),k=4*((y+j)*f.width+x+i);
  f.data[k]=(a*71+b*41+70)%255;f.data[k+1]=(a*43+b*91+90)%255;f.data[k+2]=(a*101+b*23+30)%255;
 }
}
const pt=(f,x,y)=>({x:x/f.width,y:y/f.height});
function calibration(){
 const f=frame();paint(f,12,10);
 return makeTemplate(f,pt(f,12,10),pt(f,44,42),pt(f,28,30));
}
test("frame is bounded while preserving aspect ratio",()=>assert.deepEqual(frameSize(1920,1080),{width:720,height:405}));
test("calibration stores only 16x16 RGB samples and relative anchor",()=>{
 const t=calibration();assert.equal(t.rgb.length,768);assert.equal(t.ax,.5);assert.equal(t.ay,.625);assert.equal(t.w,32);assert.equal(t.h,32);
});
test("recognizes a relocated unique target without fixed screen coordinates",()=>{
 const f=frame();paint(f,94,52);
 const match=findTemplate(f,calibration());assert.equal(match.ok,true,JSON.stringify(match));assert.ok(Math.abs(match.x-(94+16)/160)<.02);assert.ok(Math.abs(match.y-(52+20)/100)<.03);
});
test("duplicate matching regions refuse to click",()=>{
 const f=frame();paint(f,12,10);paint(f,94,52);
 const match=findTemplate(f,calibration());assert.equal(match.ok,false,JSON.stringify(match));assert.match(match.reason,/more than one/i);
});
test("missing NPC fails closed",()=>assert.equal(findTemplate(frame(),calibration()).ok,false));
test("similar scale change can be recognized",()=>{
 const f=frame();paint(f,96,50,34,34);
 const match=findTemplate(f,calibration());assert.equal(match.ok,true,JSON.stringify(match));assert.ok(Math.abs(match.x-(96+17)/160)<.02);
});
test("viewport shape changes and malformed templates fail closed",()=>{
 assert.equal(findTemplate(frame(160,120),calibration()).ok,false);
 assert.equal(findTemplate(frame(),{...calibration(),rgb:[]}).ok,false);
});
test("calibration rejects plain region, too small or outside click",()=>{
 const f=frame();assert.throws(()=>makeTemplate(f,pt(f,12,10),pt(f,44,42),pt(f,28,30)),/little visual detail/);
 paint(f,12,10);assert.throws(()=>makeTemplate(f,pt(f,12,10),pt(f,20,20),pt(f,16,15)),/tight/);
 assert.throws(()=>makeTemplate(f,pt(f,12,10),pt(f,44,42),pt(f,80,30)),/inside/);
});

function alternate(f,x,y,w=32,h=32){
 paint(f,x,y,w,h);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=4*((y+j)*f.width+x+i);
  for(let c=0;c<3;c++)f.data[k+c]=255-f.data[k+c];
 }
}
function alternateCalibration(){
 const f=frame();alternate(f,12,10);
 return makeTemplate(f,pt(f,12,10),pt(f,44,42),pt(f,28,30));
}
test("legacy calibration preserved when adding distinct views; cap enforced",()=>{
 const first=calibration(),second=alternateCalibration();
 assert.deepEqual(templateViews(first),[first]);
 const bank=addTemplateView(first,second);
 assert.deepEqual(bank,[first,second]);
 assert.equal(addTemplateView(bank,first).length,MAX_VIEWS);
 assert.throws(()=>addTemplateView([...bank,first],second),/Three views/);
 assert.equal(templateViews([{},null,first]).length,1);
});
test("second view recognizes a scene that the legacy view alone cannot",()=>{
 const f=frame();alternate(f,94,52);
 assert.equal(findTemplate(f,calibration()).ok,false);
 const match=findTemplate(f,[calibration(),alternateCalibration()]);
 assert.equal(match.ok,true,JSON.stringify(match));assert.equal(match.viewsChecked,2);
 assert.ok(Math.abs(match.x-(94+16)/160)<.02);
});
test("different accepted view locations never trigger a click",()=>{
 const f=frame();paint(f,12,10);alternate(f,94,52);
 const match=findTemplate(f,[calibration(),alternateCalibration()]);
 assert.equal(match.ok,false,JSON.stringify(match));assert.match(match.reason,/disagree|more than one/i);
});
test("multi-view agreement accepts same location; hidden target still fails",()=>{
 const f=frame();paint(f,94,52);
 assert.equal(findTemplate(f,[calibration(),calibration()]).ok,true);
 assert.equal(findTemplate(frame(),[calibration(),alternateCalibration()]).ok,false);
});
