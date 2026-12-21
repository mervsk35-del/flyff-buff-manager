// MV3 service workers cannot create a DOM/Web Worker directly.
export async function recognizeOffscreen(image,viewport){
 const url=chrome.runtime.getURL("ocr-offscreen.html");
 const contexts=await chrome.runtime.getContexts({contextTypes:["OFFSCREEN_DOCUMENT"],documentUrls:[url]});
 if(!contexts.length)await chrome.offscreen.createDocument({url:"ocr-offscreen.html",reasons:["WORKERS"],justification:"Run bundled local OCR on the visible user-authorized game capture."});
 try{
  let timer;
  try{return await Promise.race([chrome.runtime.sendMessage({type:"ocrRecognize",image,viewport}),new Promise(resolve=>timer=setTimeout(()=>resolve({ok:false,reason:"Local OCR timed out."}),20000))]);}
  finally{clearTimeout(timer);}
 }finally{await chrome.offscreen.closeDocument().catch(()=>{});}
}
