import {defaults,allowed,validate} from "./core.mjs";
const $=id=>document.getElementById(id);
const rows=$("rows");
let activeTab, controls=[],pending=false,pilotPending=false,pilotNonce=null;
function element(tag,props={}) {return Object.assign(document.createElement(tag),props);}
function paint(data) {
  rows.replaceChildren(); controls=[];
  data.forEach((r,i)=>{
    const line=element("div",{className:"buff"});
    const enabled=element("input",{type:"checkbox",checked:r.enabled,title:"Enable "+r.name});
    enabled.setAttribute("aria-label","Enable buff "+(i+1));
    const name=element("input",{type:"text",value:r.name,maxLength:60});name.setAttribute("aria-label","Buff name "+(i+1));
    const key=element("select");key.setAttribute("aria-label","Key "+(i+1));
    for(let k=0;k<=9;k++)key.append(element("option",{value:String(k),textContent:String(k)}));key.value=r.key;
    const number=(val,max,label)=>{const e=element("input",{type:"number",min:"0",max:String(max),step:"1",value:String(val)});e.setAttribute("aria-label",label+" "+(i+1));return e;};
    const minutes=number(r.minutes,1440,"Minutes"),seconds=number(r.seconds,59,"Seconds"),delay=number(r.delay,3600,"Extra delay");
    const countdown=element("div",{className:"remaining",textContent:""});
    line.append(enabled,name,key,minutes,seconds,delay,countdown);rows.append(line);
    controls.push({enabled,name,key,minutes,seconds,delay,countdown});
  });
}
function read() {return controls.map(c=>({enabled:c.enabled.checked,name:c.name.value,key:c.key.value,minutes:c.minutes.valueAsNumber,seconds:c.seconds.valueAsNumber,delay:c.delay.valueAsNumber}));}
function msg(text,error=false){$("message").textContent=text;$("message").classList.toggle("error",error);}
async function refresh(){
  const {run,history=[]}=await chrome.storage.session.get(["run","history"]);
  $("status").textContent=run?"Running":"Stopped";$("status").classList.toggle("running",!!run);
  $("target").textContent=run?"Target: "+run.title:allowed(activeTab?.url)?"Game tab selected":"Open the Echoes of Madrigal play page, then click this extension.";
  $("start").disabled=!!run||pending||pilotPending||!allowed(activeTab?.url);
  $("inspect").disabled=!!run||pending||pilotPending||!allowed(activeTab?.url);
  $("menu").disabled=!!run||pending||pilotPending||!pilotNonce||!allowed(activeTab?.url);
  if(run)pilotNonce=null;$("stop").disabled=!run||pending;$("save").disabled=!!run||pending;$("immediate").disabled=!!run||pending;
  controls.forEach((c,i)=>{for(const k of ["enabled","name","key","minutes","seconds","delay"])c[k].disabled=!!run||pending;const d=run?.deadlines[i];c.countdown.textContent=d==null?"":("Next: "+Math.ceil(Math.max(0,d-Date.now())/1000)+" s (estimate)");});
  $("history").textContent=history.slice(-8).map(x=>new Date(x.at).toLocaleTimeString()+"  "+x.msg).join("\n")||"No activity yet.";
}
async function action(type) {
  if(pending||pilotPending)return;pending=true;pilotNonce=null;
  try{
    const payload={type};if(type!=="stop"){payload.rows=read();validate(payload.rows);payload.immediate=$("immediate").checked;payload.tabId=activeTab?.id;}
    await refresh();
    const r=await chrome.runtime.sendMessage(payload);
    if(!r?.ok)throw Error(r?.error||"No response.");
    msg(type==="start"?"Running. Verify the actual game buff.":type==="stop"?"Stopped.":"Saved.");
  }catch(e){msg(e.message,true);}
  finally{pending=false;await refresh();}
}
async function pilotAction(type){
  if(pending||pilotPending)return;
  if(type==="pilotMenu"&&!pilotNonce)return;
  pilotPending=true;
  const nonce=pilotNonce;
  pilotNonce=null;
  try{
    await refresh();
    const result=await chrome.runtime.sendMessage({type,tabId:activeTab?.id,nonce});
    if(!result?.ok)throw Error(result?.error||"Live test unavailable.");
    if(type==="pilotInspect"&&result.probe?.ready)pilotNonce=result.probe.nonce;
    const labels=result.probe?.labels?.join(", ")||"none";
    $("pilotResult").textContent=(type==="pilotMenu"?"Sent ordinary key 4 once; menu activation unverified. Inspect again to check. ":"Zephyron tab verified by title. ")+(result.probe?.ready?"Ready for menu test. ":"")+ "Canvas: "+(result.probe?.canvas?"yes":"no")+". Visible labels: "+labels+".";
  }catch(e){$("pilotResult").textContent="Stopped: "+e.message;}
  finally{pilotPending=false;await refresh();}
}
(async()=>{
  $("sim").onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL("autosell.html")});
  $("inspect").onclick=()=>pilotAction("pilotInspect");
  $("menu").onclick=()=>pilotAction("pilotMenu");
  [activeTab]=await chrome.tabs.query({active:true,currentWindow:true});
  const {settings}=await chrome.storage.local.get("settings");
  const {run}=await chrome.storage.session.get("run");
  paint(run?.rows||settings?.rows||defaults);$("immediate").checked=settings?.immediate??true;
  $("start").onclick=()=>action("start");$("stop").onclick=()=>action("stop");$("save").onclick=()=>action("save");
  await refresh();setInterval(()=>{refresh().catch(e=>msg(e.message,true));},1000);
})().catch(e=>msg(e.message,true));
