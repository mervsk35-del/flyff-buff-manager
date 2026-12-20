import {allowed, validate, firstDeadlines, dueIndices} from "./core.mjs";
const ALARM="flyff-due";
let busy=false,pilotBusy=false,startBusy=false;
const access = () => chrome.storage.session.setAccessLevel({accessLevel:"TRUSTED_AND_UNTRUSTED_CONTEXTS"});
const getRun = async () => (await chrome.storage.session.get("run")).run;
const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));
function timed(p, ms=3000) {
  let id;
  return Promise.race([p,new Promise((_, reject)=>{id=setTimeout(()=>reject(Error("Game tab did not respond.")),ms)})]).finally(()=>clearTimeout(id));
}
async function log(msg) {
  const {history=[]}=await chrome.storage.session.get("history");
  await chrome.storage.session.set({history:[...history,{at:Date.now(),msg}].slice(-25)});
}
async function stop(reason="Stopped by user") {
  await chrome.storage.session.remove("run");
  await chrome.alarms.clear(ALARM);
  await log(reason);
}
async function schedule(run) {
  const live=await getRun();
  if (!live || live.token!==run.token) return;
  const next=Math.min(...live.deadlines.filter(d=>d!==null));
  if (Number.isFinite(next)) await chrome.alarms.create(ALARM,{when:Math.max(Date.now()+1000,next)});
}
async function tick() {
  if (busy) return;
  busy=true;
  let token;
  try {
    await access();
    let run=await getRun();
    if (!run) {await chrome.alarms.clear(ALARM);return;}
    token=run.token;
    const due=dueIndices(run.deadlines,Date.now());
    for (const index of due) {
      const current=await getRun();
      if (!current || current.token!==token) return;
      const item=current.rows[index];
      const response=await timed(chrome.tabs.sendMessage(current.tabId,{type:"press",nonce:current.nonce,token,key:item.key,expires:Date.now()+2500},{frameId:0}));
      if (!response || !["posted","skipped"].includes(response.status)) throw Error(response?.reason || "Game page changed or stopped responding.");
      const after=await getRun();
      if (!after || after.token!==token) return;
      after.deadlines[index]=Date.now()+item.interval;
      await chrome.storage.session.set({run:after});
      await log(response.status==="posted" ? `Dispatched ${item.key} · ${item.name} (activation unverified)` : `Skipped ${item.name}: ${response.reason}`);
      await sleep(600);
    }
    run=await getRun();
    if(run?.token===token) await schedule(run);
  } catch(e) {
    const current=await getRun();
    if(current?.token===token) await stop("Stopped: "+e.message);
  } finally {busy=false;}
}
async function start(m) {
  if(startBusy||pilotBusy||busy)throw Error("Another operation is in progress.");
  startBusy=true;
  try{return await startInner(m);}finally{startBusy=false;}
}
async function startInner(m) {
  if (await getRun()) throw Error("Stop current automation first.");
  const rows=validate(m.rows);
  const tab=await chrome.tabs.get(m.tabId);
  if(!allowed(tab.url)) throw Error("Open the Echoes of Madrigal play page first.");
  const probe=await timed(chrome.tabs.sendMessage(tab.id,{type:"probe"},{frameId:0}));
  if(!probe?.nonce) throw Error("Reload the game tab after installing the extension.");
  await access();
  const run={token:crypto.randomUUID(),tabId:tab.id,nonce:probe.nonce,rows,title:probe.title, deadlines:firstDeadlines(rows,Date.now(),!!m.immediate)};
  await chrome.storage.local.set({settings:{rows:m.rows,immediate:!!m.immediate}});
  await chrome.storage.session.set({run,history:[]});
  await log("Started · "+(probe.canvas?"Game canvas detected":"No canvas detected; page-event test only"));
  if(m.immediate) await tick(); else await schedule(run);
  return {ok:true};
}
async function pilotAction(m){
  if(pilotBusy||busy||startBusy)throw Error("Another operation is in progress.");
  pilotBusy=true;
  try{
    if(await getRun())throw Error("Stop buffs before testing.");
    const tab=await chrome.tabs.get(m.tabId);
    if(!tab.active||!allowed(tab.url)||!/^Zephyron\s*[-–—]\s*Echoes of Madrigal$/i.test((tab.title||"").trim()))throw Error("Select Zephyron's game tab first.");
    await access();
    const result=await timed(chrome.tabs.sendMessage(tab.id,{type:m.type,nonce:m.nonce,autoSellOff:m.autoSellOff===true,junkReviewed:m.junkReviewed===true,azriaConfirmed:m.azriaConfirmed===true,farmConfirmed:m.farmConfirmed===true,huntConfirmed:m.huntConfirmed===true,npcConfirmed:m.npcConfirmed===true,captureToken:m.captureToken,x:m.x,y:m.y,expires:Date.now()+2500},{frameId:0}));
    if(!result?.ok)throw Error(result?.error||"Reload Zephyron after installing the pilot.");
    if(m.type==="pilotCaptureNpc"){
      const image=await timed(chrome.tabs.captureVisibleTab(tab.windowId,{format:"png"}),5000);
      const active=await chrome.tabs.get(tab.id);
      if(!active.active||active.url!==tab.url||active.title!==tab.title||Date.now()>result.capture?.deadline)throw Error("Tab changed or capture expired. No preview shown.");
      return {...result,image};
    }
    return result;
  }finally{pilotBusy=false;}
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL("popup.html")) return;
  (async()=>{
    if(m.type==="start") return start(m);
    if(["pilotInspect","pilotMenu","pilotSelectTown","pilotTravel","pilotMap","pilotSearchBolpor","pilotRouteBolpor","pilotStopRoute","pilotTradeBolpor","pilotSellJunk","pilotReturnAzria","pilotSearchFarm","pilotRouteFarm","pilotOpenHunt","pilotStartHunt","pilotCaptureNpc","pilotClickNpc"].includes(m.type))return pilotAction(m);
    if(m.type==="stop"){await stop();return {ok:true};}
    if(m.type==="save"){validate(m.rows);await chrome.storage.local.set({settings:{rows:m.rows,immediate:!!m.immediate}});return {ok:true};}
    return {ok:false,error:"Unknown request"};
  })().then(respond,e=>respond({ok:false,error:e.message}));return true;
});
chrome.alarms.onAlarm.addListener(a=>{if(a.name===ALARM) void tick();});
chrome.tabs.onRemoved.addListener(async id=>{const run=await getRun();if(run?.tabId===id)await stop("Selected game tab closed.");});
chrome.tabs.onUpdated.addListener(async(id,change)=>{const run=await getRun();if(run?.tabId===id && (change.status==="loading"||change.url))await stop("Game page navigated or reloaded.");});
chrome.runtime.onStartup.addListener(()=>void stop("Browser restarted — stopped."));
chrome.runtime.onInstalled.addListener(()=>void stop("Extension installed or updated — stopped."));
