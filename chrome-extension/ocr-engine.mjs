import {selectBolpor} from "./ocr-select.mjs";
export async function recognizeBolpor(image,viewport){
 if(!image?.startsWith("data:image/png;base64,")||!viewport?.width||!viewport?.height)return {ok:false,reason:"Invalid OCR capture."};
 const img=new Image();img.src=image;await img.decode();
 const width=img.naturalWidth,height=img.naturalHeight;
 if(Math.abs((width/height)/(viewport.width/viewport.height)-1)>.02)return {ok:false,reason:"Viewport changed."};
 const x=Math.floor(width*.20),y=Math.floor(height*.18),w=Math.floor(width*.60),h=Math.floor(height*.66);
 const scale=Math.min(2,2400/w),canvas=document.createElement("canvas");
 canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
 const ctx=canvas.getContext("2d");ctx.drawImage(img,x,y,w,h,0,0,canvas.width,canvas.height);
 const asset=name=>chrome.runtime.getURL("ocr/vendor/"+name);
 let worker;
 try{
  worker=await Tesseract.createWorker("eng",1,{workerPath:asset("worker.min.js"),corePath:asset("tesseract-core-lstm.js"),langPath:asset(""),workerBlobURL:false,cacheMethod:"none"});
  await worker.setParameters({tessedit_pageseg_mode:"11"});
  const r=await worker.recognize(canvas,{}, {blocks:true,text:true});
  return selectBolpor(r.data.blocks,{width,height},{x,y,scale});
 }catch(e){return {ok:false,reason:"Local OCR unavailable: "+String(e?.message||e).slice(0,160)};}
 finally{if(worker)await worker.terminate();}
}
