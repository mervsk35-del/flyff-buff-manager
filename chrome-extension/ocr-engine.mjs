import {selectBolpor} from "./ocr-select.mjs";
import {goldPixel,proposeBolpor} from "./ocr-refine.mjs";
function render(img,box,scale,{gold=false,refine=false,border=0}={}){
 const source=document.createElement("canvas");source.width=box.width+2*border;source.height=box.height+2*border;
 const ctx=source.getContext("2d",{willReadFrequently:gold});ctx.fillStyle="white";ctx.fillRect(0,0,source.width,source.height);
 ctx.drawImage(img,box.x,box.y,box.width,box.height,border,border,box.width,box.height);
 if(gold){
  const pixels=ctx.getImageData(border,border,box.width,box.height);
  for(let i=0;i<pixels.data.length;i+=4){const d=pixels.data,v=goldPixel(d[i],d[i+1],d[i+2],refine)?0:255;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}
  ctx.putImageData(pixels,border,border);
 }
 const canvas=document.createElement("canvas");canvas.width=Math.round(source.width*scale);canvas.height=Math.round(source.height*scale);
 const out=canvas.getContext("2d");out.imageSmoothingEnabled=true;out.imageSmoothingQuality="high";out.drawImage(source,0,0,canvas.width,canvas.height);
 return canvas;
}
export async function recognizeBolpor(image,viewport){
 if(!image?.startsWith("data:image/png;base64,")||!viewport?.width||!viewport?.height)return {ok:false,reason:"Invalid OCR capture."};
 const img=new Image();img.src=image;await img.decode();
 const width=img.naturalWidth,height=img.naturalHeight,frame={width,height};
 if(Math.abs((width/height)/(viewport.width/viewport.height)-1)>.02)return {ok:false,reason:"Viewport changed."};
 const x=Math.floor(width*.20),y=Math.floor(height*.18),w=Math.floor(width*.60),h=Math.floor(height*.66),scale=Math.min(2,2400/w);
 const asset=name=>chrome.runtime.getURL("ocr/vendor/"+name);
 let worker;
 try{
  worker=await Tesseract.createWorker("eng",1,{workerPath:asset("worker.min.js"),corePath:asset("tesseract-core-lstm.js"),langPath:asset(""),workerBlobURL:false,cacheMethod:"none"});
  const scan=async(canvas,psm)=>{await worker.setParameters({tessedit_pageseg_mode:psm});return (await worker.recognize(canvas,{}, {blocks:true,text:true})).data.blocks;};
  const raw=selectBolpor(await scan(render(img,{x,y,width:w,height:h},scale),"11"),frame,{x,y,scale});
  if(raw.ok||raw.reason.startsWith("Multiple"))return raw;
  const roi={x:Math.floor(width*.37),y:Math.floor(height*.28),width:Math.floor(width*.26),height:Math.floor(height*.40)},s=Math.min(4,2400/roi.width);
  const proposal=proposeBolpor(await scan(render(img,roi,s,{gold:true}),"11"),frame,{x:roi.x,y:roi.y,scale:s});
  if(!proposal.ok)return {ok:false,reason:"Gold text scan: "+proposal.reason};
  const box=proposal.box,border=4,refineScale=3;
  const confirmed=selectBolpor(await scan(render(img,box,refineScale,{gold:true,refine:true,border}),"7"),frame,{x:box.x-border,y:box.y-border,scale:refineScale});
  return confirmed.ok?confirmed:{ok:false,reason:"Gold text detected, but isolated name was not confirmed at 85% confidence."};
 }catch(e){return {ok:false,reason:"Local OCR unavailable: "+String(e?.message||e).slice(0,160)};}
 finally{if(worker)await worker.terminate();}
}
