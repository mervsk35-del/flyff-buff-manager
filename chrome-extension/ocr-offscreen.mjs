import {recognizeBolpor} from "./ocr-engine.mjs";
let busy=false;
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
 if(m?.type!=="ocrRecognize"||sender.id!==chrome.runtime.id||sender.tab||busy)return;
 busy=true;
 recognizeBolpor(m.image,m.viewport).then(respond,e=>respond({ok:false,reason:String(e.message)})).finally(()=>{busy=false;});
 return true;
});
