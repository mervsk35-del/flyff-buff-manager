import {allowed, validate, firstDeadlines, dueIndices} from "./core.mjs";
const ALARM="flyff-due",MONITOR_ALARM="flyff-inventory";
let busy=false,pilotBusy=false,startBusy=false,monitorBusy=false;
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
  if(monitorBusy){const run=await getRun();if(run)await schedule(run);return;}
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
  if(startBusy||pilotBusy||busy||monitorBusy)throw Error("Another operation is in progress.");
  startBusy=true;
  try{return await startInner(m);}finally{startBusy=false;}
}
async function startInner(m) {
  if (await getRun()) throw Error("Stop current automation first.");
  const rows=validate(m.rows);
  const {monitor}=await chrome.storage.session.get("monitor");
  if(monitor?.tabId===m.tabId&&rows.some(r=>r.enabled&&r.key==="7"))throw Error("Key 7 is reserved for Zephyron inventory monitoring.");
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
  if(pilotBusy||busy||startBusy||monitorBusy)throw Error("Another operation is in progress.");
  pilotBusy=true;
  try{
    if(await getRun())throw Error("Stop buffs before testing.");
    if((await chrome.storage.session.get("monitor")).monitor)throw Error("Stop inventory monitoring before supervised travel or sale tests.");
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
const getMonitor=async()=>(await chrome.storage.session.get("monitor")).monitor;
const isTarget=tab=>tab?.active&&allowed(tab.url)&&/^Zephyron\s*[-–—]\s*Echoes of Madrigal$/i.test((tab.title||"").trim());
async function stopMonitor(status="Stopped by user",slots=null,token=null){
  const live=await getMonitor();
  if(token&&live?.token!==token)return false;
  await chrome.storage.session.remove("monitor");
  await chrome.alarms.clear(MONITOR_ALARM);
  await chrome.storage.session.set({monitorResult:{status,slots,at:Date.now()}});
  return true;
}
async function startMonitor(m){
  if(monitorBusy||pilotBusy||busy||startBusy)throw Error("Another operation is in progress.");
  monitorBusy=true;
  try{
    if(await getMonitor())throw Error("Inventory monitor is already running.");
    if(m.confirmed!==true)throw Error("Confirm key 7 opens inventory and Auto Sell is off.");
    if(![5,10,20,30,60].includes(m.minutes))throw Error("Choose a valid check interval.");
    const tab=await chrome.tabs.get(m.tabId);
    if(!isTarget(tab))throw Error("Select Zephyron's visible game tab.");
    const run=await getRun();
    if(run?.tabId===tab.id&&run.rows.some(r=>r.enabled&&r.key==="7"))throw Error("Key 7 is already assigned to a buff.");
    await access();
    const probe=await timed(chrome.tabs.sendMessage(tab.id,{type:"monitorProbe"},{frameId:0}));
    if(!probe?.ok||!probe.canvas||!probe.nonce)throw Error(probe?.error||"Reload Zephyron after installing the monitor.");
    const monitor={tabId:tab.id,nonce:probe.nonce,token:crypto.randomUUID(),minutes:m.minutes,nextAt:Date.now()+m.minutes*60000};
    await chrome.storage.local.set({monitorMinutes:m.minutes});
    await chrome.storage.session.set({monitor,monitorResult:{status:"Waiting for first check",at:Date.now()}});
    await chrome.alarms.create(MONITOR_ALARM,{when:monitor.nextAt});
    return {ok:true};
  }finally{monitorBusy=false;}
}
async function monitorTick(manual=false){
  if(monitorBusy||busy||pilotBusy||startBusy){
    const live=await getMonitor();
    if(live&&!manual)await chrome.alarms.create(MONITOR_ALARM,{when:Date.now()+2000});
    if(manual)throw Error("Another operation is in progress. Try again shortly.");
    return;
  }
  monitorBusy=true;
  let mon;
  try{
    mon=await getMonitor();
    if(!mon){await chrome.alarms.clear(MONITOR_ALARM);if(manual)throw Error("Start inventory monitoring first.");return;}
    const token=mon.token;
    const still=async()=>{if((await getMonitor())?.token!==token)throw Error("Monitor stopped.");};
    const recordNext=async(status,slots=null)=>{
      await still();
      mon.nextAt=Date.now()+mon.minutes*60000;
      await chrome.storage.session.set({monitor:mon,monitorResult:{status,slots,at:Date.now()}});
      await chrome.alarms.create(MONITOR_ALARM,{when:mon.nextAt});
    };
    const tab=await chrome.tabs.get(mon.tabId);
    if(!allowed(tab.url)||!/^Zephyron\s*[-–—]\s*Echoes of Madrigal$/i.test((tab.title||"").trim()))throw Error("Character or page changed.");
    if(!tab.active){await recordNext("Skipped: Zephyron not the active tab");return {ok:true};}
    const send=async type=>{
      await still();
      const t=await chrome.tabs.get(mon.tabId);
      if(!isTarget(t))throw Error("Zephyron is no longer the active game tab.");
      const r=await timed(chrome.tabs.sendMessage(mon.tabId,{type,nonce:mon.nonce,token,expires:Date.now()+2500},{frameId:0}));
      if(!r?.ok)throw Error(r?.error||"Inventory check not verified.");
      return r;
    };
    const open=await send("monitorOpen");
    if(open.opened)await sleep(1000);
    let slots=open.slots||(await send("monitorRead")).slots;
    if(!slots||!Number.isSafeInteger(slots.capacity)||!Number.isSafeInteger(slots.occupied)||slots.capacity<1||slots.occupied<0||slots.occupied>slots.capacity)throw Error("Unreadable inventory totals.");
    const full=async()=>{
      await still();
      if(await stopMonitor("FULL — selling cycle ready for supervised handoff",slots,token)){
        const run=await getRun();
        if(run?.tabId===mon.tabId)await stop("Inventory full — buffs stopped for supervised sale.");
      }
      return {ok:true};
    };
    if(slots.occupied===slots.capacity)return await full();
    if(open.opened){
      const close=await send("monitorClose");
      slots=close.slots||slots;
      if(close.full)return await full();
      await sleep(500);await send("monitorVerifyClosed");
    }
    await recordNext("Not full — continue farming",slots);
    return {ok:true};
  }catch(e){
    if(mon)await stopMonitor("Stopped: "+e.message,null,mon.token);
    if(manual)throw e;
  }finally{monitorBusy=false;}
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL("popup.html")) return;
  (async()=>{
    if(m.type==="start") return start(m);
    if(m.type==="monitorStart")return startMonitor(m);
    if(m.type==="monitorStop"){if(monitorBusy)throw Error("Wait for the current inventory check to finish.");await stopMonitor();return {ok:true};}
    if(m.type==="monitorNow")return monitorTick(true);
    if(["pilotInspect","pilotMenu","pilotSelectTown","pilotTravel","pilotMap","pilotSearchBolpor","pilotRouteBolpor","pilotStopRoute","pilotTradeBolpor","pilotSellJunk","pilotReturnAzria","pilotSearchFarm","pilotRouteFarm","pilotOpenHunt","pilotStartHunt","pilotCaptureNpc","pilotClickNpc"].includes(m.type))return pilotAction(m);
    if(m.type==="stop"){await stop();return {ok:true};}
    if(m.type==="save"){validate(m.rows);await chrome.storage.local.set({settings:{rows:m.rows,immediate:!!m.immediate}});return {ok:true};}
    return {ok:false,error:"Unknown request"};
  })().then(respond,e=>respond({ok:false,error:e.message}));return true;
});
chrome.alarms.onAlarm.addListener(a=>{if(a.name===ALARM) void tick();if(a.name===MONITOR_ALARM)void monitorTick();});
chrome.tabs.onRemoved.addListener(async id=>{const run=await getRun();if(run?.tabId===id)await stop("Selected game tab closed.");const mon=await getMonitor();if(mon?.tabId===id)await stopMonitor("Selected game tab closed.",null,mon.token);});
chrome.tabs.onUpdated.addListener(async(id,change)=>{const run=await getRun();if(run?.tabId===id && (change.status==="loading"||change.url))await stop("Game page navigated or reloaded.");const mon=await getMonitor();if(mon?.tabId===id&&(change.status==="loading"||change.url))await stopMonitor("Game page navigated or reloaded.",null,mon.token);});
chrome.runtime.onStartup.addListener(()=>{void stop("Browser restarted — stopped.");void stopMonitor("Browser restarted — stopped.");});
chrome.runtime.onInstalled.addListener(()=>{void stop("Extension installed or updated — stopped.");void stopMonitor("Extension installed or updated — stopped.");});
