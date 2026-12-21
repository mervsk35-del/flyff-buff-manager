// Local, conservative screenshot template matching. No network, OCR, or game internals.
const GRID=16, MAX_WIDTH=720, MAX_HEIGHT=540;
export const frameSize=(w,h)=>{
 const scale=Math.min(1,MAX_WIDTH/w,MAX_HEIGHT/h);
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
};
function validFrame(f){
 return f&&Number.isInteger(f.width)&&Number.isInteger(f.height)&&f.width>0&&f.width<=MAX_WIDTH&&f.height>0&&f.height<=MAX_HEIGHT&&f.data?.length===f.width*f.height*4;
}
function sample(f,x,y,w,h,step=1){
 const a=[];
 for(let gy=0;gy<GRID;gy+=step)for(let gx=0;gx<GRID;gx+=step){
  const ix=Math.min(f.width-1,Math.floor(x+(gx+.5)*w/GRID)),iy=Math.min(f.height-1,Math.floor(y+(gy+.5)*h/GRID));
  const k=4*(iy*f.width+ix);a.push(f.data[k],f.data[k+1],f.data[k+2]);
 }
 return a;
}
export function makeTemplate(f,a,b,anchor){
 if(!validFrame(f)||![a.x,a.y,b.x,b.y,anchor.x,anchor.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error("Invalid calibration.");
 const x=Math.round(Math.min(a.x,b.x)*f.width),y=Math.round(Math.min(a.y,b.y)*f.height);
 const w=Math.round(Math.abs(a.x-b.x)*f.width),h=Math.round(Math.abs(a.y-b.y)*f.height);
 if(w<18||h<18||w>Math.min(200,f.width/2)||h>Math.min(200,f.height/2)||x+w>f.width||y+h>f.height)throw Error("Select a tight, clearly visible NPC region (zoom in if too small).");
 const ax=(anchor.x*f.width-x)/w,ay=(anchor.y*f.height-y)/h;
 if(ax<=.05||ax>=.95||ay<=.05||ay>=.95)throw Error("Click an interaction point well inside the selected rectangle.");
 const rgb=sample(f,x,y,w,h);
 const luma=rgb.filter((_,i)=>i%3===0).map((r,i)=>.299*r+.587*rgb[i*3+1]+.114*rgb[i*3+2]);
 const avg=luma.reduce((a,b)=>a+b,0)/luma.length;
 if(Math.sqrt(luma.reduce((a,b)=>a+(b-avg)**2,0)/luma.length)<20)throw Error("Selected region has too little visual detail.");
 return {version:1,frameWidth:f.width,frameHeight:f.height,w,h,ax,ay,rgb};
}
function validTemplate(t){
 return t?.version===1&&Number.isInteger(t.w)&&Number.isInteger(t.h)&&t.w>=18&&t.h>=18&&t.w<=200&&t.h<=200&&Number.isInteger(t.frameWidth)&&Number.isInteger(t.frameHeight)&&t.frameWidth>0&&t.frameHeight>0&&t.frameWidth<=MAX_WIDTH&&t.frameHeight<=MAX_HEIGHT&&t.w<=t.frameWidth/2&&t.h<=t.frameHeight/2&&Number.isFinite(t.ax)&&t.ax>.05&&t.ax<.95&&Number.isFinite(t.ay)&&t.ay>.05&&t.ay<.95&&Array.isArray(t.rgb)&&t.rgb.length===GRID*GRID*3&&t.rgb.every(v=>Number.isInteger(v)&&v>=0&&v<=255);
}
function score(f,t,x,y,w,h,step){
 let diff=0,count=0;
 for(let gy=0;gy<GRID;gy+=step){
  const iy=Math.floor(y+(gy+.5)*h/GRID);
  for(let gx=0;gx<GRID;gx+=step){
   const ix=Math.floor(x+(gx+.5)*w/GRID),k=4*(iy*f.width+ix),j=(gy*GRID+gx)*3;
   diff+=Math.abs(f.data[k]-t.rgb[j])+Math.abs(f.data[k+1]-t.rgb[j+1])+Math.abs(f.data[k+2]-t.rgb[j+2]);count+=3;
  }
 }
 return 1-diff/(255*count);
}
const separate=(a,b)=>Math.abs(a.x+a.w/2-b.x-b.w/2)>Math.min(a.w,b.w)*.55||Math.abs(a.y+a.h/2-b.y-b.h/2)>Math.min(a.h,b.h)*.55;
function findSingleTemplate(f,t){
 if(!validFrame(f)||!validTemplate(t))return {ok:false,reason:"No valid calibration."};
 if(Math.abs(f.width/t.frameWidth-f.height/t.frameHeight)>.025)return {ok:false,reason:"Viewport shape changed. Recalibrate."};
 const scale=f.width/t.frameWidth, candidates=[];
 function retain(c){
  const i=candidates.findIndex(old=>!separate(old,c));
  if(i>=0){if(candidates[i].score>=c.score)return;candidates.splice(i,1);}
  candidates.push(c);candidates.sort((a,b)=>b.score-a.score);if(candidates.length>24)candidates.pop();
 }
 for(const s of [.85,.93,1,1.07,1.15]){
  const w=Math.round(t.w*scale*s),h=Math.round(t.h*scale*s);
  if(w<12||h<12||w>=f.width||h>=f.height)continue;
  for(let y=0;y+h<=f.height;y+=2)for(let x=0;x+w<=f.width;x+=2){
   const q=score(f,t,x,y,w,h,2);
   if(q>=.82&&(candidates.length<24||q>candidates[candidates.length-1].score))retain({x,y,w,h,score:q});
  }
 }
 if(!candidates.length)return {ok:false,reason:"No plausible visual match."};
 const refined=[];
 for(const c of candidates){
  let best=null;
  for(const factor of [.85,.93,1,1.07,1.15]){
   const w=Math.round(t.w*scale*factor),h=Math.round(t.h*scale*factor);
   const cx=c.x+Math.round((c.w-w)/2),cy=c.y+Math.round((c.h-h)/2);
   for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    const x=cx+dx,y=cy+dy;if(x<0||y<0||x+w>f.width||y+h>f.height)continue;
    const q=score(f,t,x,y,w,h,1);
    if(!best||q>best.score)best={x,y,w,h,score:q};
   }
  }
  if(best)refined.push(best);
 }
 refined.sort((a,b)=>b.score-a.score);
 const best=refined[0],other=refined.find(c=>separate(best,c)),margin=best.score-(other?.score??.82);
 if(best.score<.93)return {ok:false,reason:"Visual match too weak.",score:best.score};
 if(margin<.035)return {ok:false,reason:"More than one plausible match.",score:best.score,margin};
 const x=(best.x+t.ax*best.w)/f.width,y=(best.y+t.ay*best.h)/f.height;
 return {ok:true,x,y,score:best.score,margin};
}

// Keep a small, bounded collection of user-confirmed views; legacy single-view
// calibrations remain readable. Multiple distinct candidate locations fail closed.
export const MAX_VIEWS=3;
export function templateViews(saved){
 const views=Array.isArray(saved)?saved:[saved];
 return views.filter(validTemplate).slice(0,MAX_VIEWS);
}
export function addTemplateView(saved,view){
 if(!validTemplate(view))throw Error("Invalid calibration.");
 const views=templateViews(saved);
 if(views.length>=MAX_VIEWS)throw Error("Three views already saved. Clear calibration to replace them.");
 return [...views,view];
}
export function findTemplate(f,saved){
 const views=templateViews(saved);
 if(!views.length)return {ok:false,reason:"No valid calibration."};
 const results=views.map(t=>findSingleTemplate(f,t));
 if(results.some(r=>!r.ok&&r.reason==="More than one plausible match."))return {ok:false,reason:"More than one plausible match across saved views."};
 const matches=results.filter(r=>r.ok).sort((a,b)=>b.score-a.score);
 if(!matches.length)return results.sort((a,b)=>(b.score??0)-(a.score??0))[0];
 const best=matches[0];
 // A match at an independently different position is ambiguous; never choose
 // between separate scene targets just because one scores slightly higher.
 if(matches.some(r=>Math.abs(r.x-best.x)*f.width>Math.min(12,f.width*.02)||Math.abs(r.y-best.y)*f.height>Math.min(12,f.height*.035)))
  return {ok:false,reason:"Saved views disagree on Bolpor location."};
 return {...best,viewsChecked:views.length};
}
