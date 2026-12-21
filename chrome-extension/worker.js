import {recognizeOffscreen} from "./ocr-host.mjs";
import {allowed, validate, firstDeadlines, dueIndices} from "./core.mjs";
import {frameSize,findTemplate} from "./recognition.mjs";
import {decideCycle,phaseLimit} from "./cycle-core.mjs";
const ALARM="flyff-due",MONITOR_ALARM="flyff-inventory",CYCLE_ALARM="flyff-cycle";
let busy=false,pilotBusy=false,startBusy=false,monitorBusy=false,cycleBusy=false;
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
  if(startBusy||pilotBusy||busy||monitorBusy||cycleBusy)throw Error("Another operation is in progress.");
  startBusy=true;
  try{return await startInner(m);}finally{startBusy=false;}
}
async function startInner(m) {
  if (await getRun()||await getCycle()) throw Error("Stop current automation first.");
  const rows=validate(m.rows);
  const {monitor}=await chrome.storage.session.get("monitor");
  if(monitor?.autoCycle&&(monitor.tabId!==m.tabId||rows.some(r=>r.enabled&&Number(r.key)>=4)))throw Error("Integrated cycle reserves keys 4–9 and requires Zephyron buffs only.");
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
async function popupClosed(){
  if(typeof chrome.runtime.getContexts!=="function")throw Error("Chrome cannot verify popup closure.");
  const contexts=await chrome.runtime.getContexts({contextTypes:["POPUP"],documentUrls:[chrome.runtime.getURL("popup.html")]});
  return contexts.length===0;
}
async function verifyCaptureTab(tabId){
  const tab=await chrome.tabs.get(tabId);
  if(!isTarget(tab))throw Error("Keep Zephyron selected and visible.");
  if(!(await chrome.windows.get(tab.windowId)).focused)throw Error("Keep the game window focused.");
  return tab;
}
async function recoverView(tabId,probe){
  // Require four continuous seconds with popup closed, and a focused game.
  const until=Date.now()+14000;let clearSince=null;
  while(Date.now()<until){
    await verifyCaptureTab(tabId);
    if(await popupClosed()){
      const p=await probe();
      if(p.ready&&p.focused&&p.viewport?.width&&p.viewport?.height){
        if(clearSince===null)clearSince=Date.now();
        if(Date.now()-clearSince>=4000)return p;
      }else clearSince=null;
    }else clearSince=null;
    await sleep(500);
  }
  throw Error("Popup or game focus did not remain clear for 4 seconds. No OCR click sent.");
}
async function captureHybrid(tabId,probe){
  const p=await recoverView(tabId,probe),tab=await verifyCaptureTab(tabId);
  if(!await popupClosed())throw Error("Popup reopened before OCR capture.");
  const data=await timed(chrome.tabs.captureVisibleTab(tab.windowId,{format:"png"}),5000);
  if(!data?.startsWith("data:image/png;base64,"))throw Error("Game screenshot unavailable.");
  if(!await popupClosed())throw Error("Popup reopened during capture. No OCR or click sent.");
  const match=await recognizeOffscreen(data,p.viewport);
  if(!match?.ok)throw Error(match?.reason||"OCR match not verified.");
  if(!Number.isFinite(match.confidence)||match.confidence<85)throw Error("OCR confidence too low.");
  await verifyCaptureTab(tabId);
  if(!await popupClosed())throw Error("Popup reopened during OCR. No click sent.");
  const live=await probe();
  if(!live.ready||!live.focused||live.viewport?.width!==p.viewport.width||live.viewport?.height!==p.viewport.height)throw Error("Game view changed during OCR. No click sent.");
  return {x:match.x,y:match.y,confidence:match.confidence,...p.viewport};
}
async function startHybrid(m){
  if(pilotBusy||busy||startBusy||monitorBusy||cycleBusy)throw Error("Another operation is in progress.");
  pilotBusy=true;let detached=false;
  const result=async(status,pending=false,extra={})=>chrome.storage.session.set({hybridTest:{status,pending,at:Date.now(),...extra}});
  try{
    if(m.npcConfirmed!==true)throw Error("Confirm NPC conditions first.");
    if(await getRun()||await getCycle()||await getMonitor())throw Error("Stop buffs, monitor and cycle first.");
    await access();
    const tab=await chrome.tabs.get(m.tabId);
    if(!isTarget(tab))throw Error("Select Zephyron first.");
    const send=async(type,extra={})=>{
      if(!isTarget(await chrome.tabs.get(tab.id)))throw Error("Zephyron tab changed.");
      const r=await timed(chrome.tabs.sendMessage(tab.id,{type,expires:Date.now()+2500,...extra},{frameId:0}));
      if(!r?.ok)throw Error(r?.error||"Hybrid action failed.");
      return r;
    };
    const first=await send("pilotInspect"),nonce=first.probe?.nonce;
    if(!nonce||!first.probe.map||!Number.isFinite(first.probe.distance)||first.probe.distance<0||first.probe.distance>3||first.probe.flag!=="no flag")throw Error("Leave World Map open at Bolpor within 3 m, with no flag.");
    if(first.probe.npcAttempt)throw Error("Refresh Zephyron before a new NPC test.");
    await chrome.storage.local.remove("hybridTestVerified");
    await send("pilotArrivalClose",{nonce,npcConfirmed:true});
    await result("Map closed. Waiting for popup to close and game view to recover…",true,{deadline:Date.now()+60000});
    detached=true;
    void (async()=>{
      try{
        const probe=async()=>{const r=await send("pilotInspect");if(r.probe?.nonce!==nonce)throw Error("Game page changed.");return r.probe;};
        const match=await captureHybrid(tab.id,probe);
        if(!await popupClosed())throw Error("Popup reopened before NPC click. No click sent.");
        await send("pilotHybridClick",{nonce,npcConfirmed:true,...match});
        for(let i=0;i<6;i++){
          await sleep(800);
          const p=await probe();
          if(p.bolporDialog&&p.canTrade){
            await chrome.storage.local.set({hybridTestVerified:true});
            await result("Verified Bolpor dialogue. OCR "+Math.round(match.confidence)+"%. No Trade or sale sent.");
            return;
          }
        }
        throw Error("One OCR click sent, but Bolpor dialogue was not verified. No retry or Trade.");
      }catch(e){await result("Stopped: "+e.message);}
      finally{pilotBusy=false;}
    })();
    return {ok:true,queued:true};
  }catch(e){await result("Stopped: "+e.message);throw e;}
  finally{if(!detached)pilotBusy=false;}
}
async function pilotAction(m){
  if(pilotBusy||busy||startBusy||monitorBusy||cycleBusy)throw Error("Another operation is in progress.");
  pilotBusy=true;
  try{
    if(await getRun()||await getCycle())throw Error("Stop buffs and the Auto Sell cycle before testing.");
    if((await chrome.storage.session.get("monitor")).monitor)throw Error("Stop inventory monitoring before supervised travel or sale tests.");
    const tab=await chrome.tabs.get(m.tabId);
    if(!tab.active||!allowed(tab.url)||!/^Zephyron\s*[-–—]\s*Echoes of Madrigal$/i.test((tab.title||"").trim()))throw Error("Select Zephyron's game tab first.");
    await access();
    if(m.type==="pilotArrivalTest"){
      if(m.npcConfirmed!==true)throw Error("Confirm NPC conditions before testing.");
      const send=async(type,extra={})=>{
        const current=await chrome.tabs.get(tab.id);
        if(!isTarget(current)||current.url!==tab.url)throw Error("Zephyron tab changed.");
        const r=await timed(chrome.tabs.sendMessage(tab.id,{type,expires:Date.now()+2500,...extra},{frameId:0}));
        if(!r?.ok)throw Error(r?.error||"Arrival action unavailable.");
        return r;
      };
      const first=await send("pilotInspect"),nonce=first.probe?.nonce;
      if(!nonce||!first.probe.map||!Number.isFinite(first.probe.distance)||first.probe.distance>3||first.probe.flag!=="no flag")throw Error("Open World Map, search Bolpor, and wait until within 3 m with no flag.");
      await chrome.storage.local.remove("arrivalTestVerified");
      await send("pilotArrivalClose",{nonce,npcConfirmed:true});
      await sleep(1000);
      await send("pilotArrivalClick",{nonce,npcConfirmed:true});
      for(let i=0;i<5;i++){
        await sleep(800);
        const r=await send("pilotInspect");
        if(r.probe?.nonce!==nonce)throw Error("Game page changed. No further action.");
        if(r.probe.bolporDialog&&r.probe.canTrade){
          await chrome.storage.local.set({arrivalTestVerified:true});
          return {...r,arrivalVerified:true};
        }
      }
      throw Error("One estimated click sent, but Bolpor dialogue not verified. No retry or Trade. Reopen the map or manually interact.");
    }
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
  if(monitorBusy||pilotBusy||busy||startBusy||cycleBusy)throw Error("Another operation is in progress.");
  monitorBusy=true;
  try{
    if(await getMonitor()||await getCycle())throw Error("Inventory monitor or Auto Sell cycle is already running.");
    if(m.confirmed!==true)throw Error("Confirm key 7 opens inventory and Auto Sell is off.");
    if(![5,10,20,30,60].includes(m.minutes))throw Error("Choose a valid check interval.");
    const tab=await chrome.tabs.get(m.tabId);
    if(!isTarget(tab))throw Error("Select Zephyron's visible game tab.");
    const run=await getRun();
    if(m.autoCycle===true){
      if(m.cycleConsent!==true)throw Error("Confirm the full Auto Sell cycle, junk marks and teleport cost.");
      const {bolporTemplate}=await chrome.storage.local.get("bolporTemplate");
      if(m.useHybrid===true&&!(await chrome.storage.local.get("hybridTestVerified")).hybridTestVerified)throw Error("Complete the supervised hybrid test first.");
      if(m.useArrival===true&&!(await chrome.storage.local.get("arrivalTestVerified")).arrivalTestVerified)throw Error("Complete the supervised arrival interaction test successfully first.");
      if(m.useHybrid!==true&&m.useArrival!==true&&m.useOcr!==true&&!bolporTemplate)throw Error("Choose OCR or calibrate Bolpor before enabling the integrated cycle.");
      if(run&&run.tabId!==tab.id)throw Error("Stop the other character's buff scheduler first.");
      if(run?.rows.some(r=>r.enabled&&Number(r.key)>=4))throw Error("Use only keys 1–3 for buffs during the integrated cycle.");
    }
    if(run?.tabId===tab.id&&run.rows.some(r=>r.enabled&&r.key==="7"))throw Error("Key 7 is already assigned to a buff.");
    await access();
    const probe=await timed(chrome.tabs.sendMessage(tab.id,{type:"monitorProbe"},{frameId:0}));
    if(!probe?.ok||!probe.canvas||!probe.nonce)throw Error(probe?.error||"Reload Zephyron after installing the monitor.");
    const monitor={tabId:tab.id,nonce:probe.nonce,token:crypto.randomUUID(),minutes:m.minutes,autoCycle:m.autoCycle===true,useOcr:m.useArrival!==true&&m.useOcr===true,useArrival:m.useArrival===true,useHybrid:m.useHybrid===true,nextAt:Date.now()+m.minutes*60000};
    await chrome.storage.local.set({monitorMinutes:m.minutes});
    await chrome.storage.session.set({monitor,monitorResult:{status:"Waiting for first check",at:Date.now()}});
    await chrome.alarms.create(MONITOR_ALARM,{when:monitor.nextAt});
    return {ok:true};
  }finally{monitorBusy=false;}
}
async function monitorTick(manual=false){
  if(monitorBusy||busy||pilotBusy||startBusy||cycleBusy){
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
      if(await stopMonitor(mon.autoCycle?"FULL — integrated cycle starting":"FULL — selling cycle ready for supervised handoff",slots,token)){
        const run=await getRun();
        if(run?.tabId===mon.tabId)await stop("Inventory full — buffs paused for sale.");
        if(mon.autoCycle){
          const cycle={token:crypto.randomUUID(),tabId:mon.tabId,nonce:mon.nonce,phase:"full",phaseAt:Date.now(),createdAt:Date.now(),monitor:mon,buff:run?.tabId===mon.tabId?run:null};
          await chrome.storage.session.set({cycle,cycleResult:{status:"Full inventory verified. Starting integrated cycle.",phase:"full"}});
          await chrome.alarms.create(CYCLE_ALARM,{when:Date.now()+1000});
        }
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
const getCycle=async()=>(await chrome.storage.session.get("cycle")).cycle;
async function endCycle(status,token=null,sale=null){
 const live=await getCycle();if(token&&live?.token!==token)return;
 await chrome.storage.session.remove("cycle");await chrome.alarms.clear(CYCLE_ALARM);
 await chrome.storage.session.set({cycleResult:{status,sale:sale??live?.sale??null,phase:live?.phase??null}});
}
async function cycleTick(){
 if(cycleBusy||monitorBusy||busy||startBusy||pilotBusy){if(await getCycle())await chrome.alarms.create(CYCLE_ALARM,{when:Date.now()+2000});return;}
 cycleBusy=true;let c;
 try{
  c=await getCycle();if(!c||c.paused)return;
  if(c.pending)throw Error("Prior action outcome unknown. No retry.");
  if(Date.now()-c.createdAt>25*60000)throw Error("Cycle time limit reached.");
  const until=Date.now()+15000;
  const still=async()=>{if((await getCycle())?.token!==c.token)throw Error("Cycle stopped.");};
  const send=async(type,extra={})=>{
   await still();const tab=await chrome.tabs.get(c.tabId);if(!isTarget(tab))throw Error("Keep Zephyron active and visible.");
   const r=await timed(chrome.tabs.sendMessage(c.tabId,{type,token:c.token,nonce:c.nonce,expires:Date.now()+2500,...extra},{frameId:0}));
   if(!r?.ok)throw Error(r?.error||"Cycle game action unverified.");return r;
  };
  while(Date.now()<until){
   await still();if(c.notBefore>Date.now()){await sleep(750);continue;}
   if(Date.now()-c.phaseAt>phaseLimit(c.phase))throw Error("Timed out at "+c.phase+". No automatic retry.");
   const p=(await send("cycleProbe")).probe;
   const d=decideCycle(c.phase,p,c.monitor.useArrival===true||c.monitor.useHybrid===true,c.monitor.useHybrid===true);
   if(d.halt)throw Error(d.halt);
   if(d.pause){
    c.paused=true;c.phase=d.next;c.phaseAt=Date.now();
    await still();await chrome.storage.session.set({cycle:c,cycleResult:{status:d.pause,phase:c.phase,sale:c.sale??null}});await chrome.alarms.clear(CYCLE_ALARM);return;
   }
   if(d.done){
    if(!c.sale||!c.sale.slotsRemoved||c.sale.penyaGained<=0)throw Error("Sale not verified.");
    const mon={...c.monitor,token:crypto.randomUUID(),nextAt:Date.now()+c.monitor.minutes*60000};
    let restored=null;
    if(c.buff){
     const b=await timed(chrome.tabs.sendMessage(c.tabId,{type:"probe"},{frameId:0}));
     if(!b?.nonce||b.nonce!==c.buff.nonce)throw Error("Buff page changed; not restarting.");
     restored={...c.buff,token:crypto.randomUUID(),deadlines:firstDeadlines(c.buff.rows,Date.now(),false)};
    }
    await still();
    await endCycle("Cycle complete — Auto Hunt verified, inventory monitoring resumed.",c.token,c.sale);
    await chrome.storage.session.set({monitor:mon,monitorResult:{status:"Sale complete; waiting for next inventory check",slots:c.sale.after,at:Date.now()},...(restored?{run:restored}:{})});
    await chrome.alarms.create(MONITOR_ALARM,{when:mon.nextAt});
    if(restored)await schedule(restored);
    return;
   }
   if(d.wait){await sleep(1000);continue;}
   if(d.sale)c.sale=d.sale;
   if(d.action){
    let extra={action:d.action};
    if(d.action==="interactBolporHybrid"){
     try{
      const match=await captureHybrid(c.tabId,async()=>{await still();return (await send("cycleProbe")).probe;});
      await still();
      if(!await popupClosed())throw Error("Popup reopened before NPC click.");
      extra={...extra,...match};
     }catch(e){
      c.paused=true;c.phase="arrivalRecovery";c.phaseAt=Date.now();
      await still();await chrome.storage.session.set({cycle:c,cycleResult:{status:"Paused: hybrid OCR: "+e.message+" Open Bolpor dialogue manually, then Resume. No automatic retry.",phase:c.phase,sale:c.sale??null}});
      await chrome.alarms.clear(CYCLE_ALARM);return;
     }
    }
    if(d.action==="interactBolpor"){
     const {bolporTemplate}=await chrome.storage.local.get("bolporTemplate");
     const tab=await chrome.tabs.get(c.tabId);if(!isTarget(tab))throw Error("Zephyron not active.");
     const data=await timed(chrome.tabs.captureVisibleTab(tab.windowId,{format:"png"}),5000);
     if(!data.startsWith("data:image/png;base64,"))throw Error("NPC capture unavailable.");
     let match;
     if(c.monitor.useOcr){
      try{match=await recognizeOffscreen(data,p.viewport);}catch(e){match={ok:false,reason:"Local OCR failed: "+e.message};}
      if(!match)match={ok:false,reason:"Local OCR returned no result."};
     }else{
     const bitmap=await createImageBitmap(await (await fetch(data)).blob());
     const size=frameSize(bitmap.width,bitmap.height);
     if(Math.abs((bitmap.width/bitmap.height)/(p.viewport.width/p.viewport.height)-1)>.02){bitmap.close();throw Error("NPC viewport changed.");}
     const canvas=new OffscreenCanvas(size.width,size.height),ctx=canvas.getContext("2d");ctx.drawImage(bitmap,0,0,size.width,size.height);bitmap.close();
     match=findTemplate(ctx.getImageData(0,0,size.width,size.height),bolporTemplate);
     }
     await still();
     if(!match.ok){
      // No click has been dispatched. Preserve the arrival checkpoint for explicit recovery.
      c.paused=true;c.phase="npcRecovery";c.phaseAt=Date.now();
      await still();await chrome.storage.session.set({cycle:c,cycleResult:{status:"Paused: Bolpor "+(c.monitor.useOcr?"OCR":"recognition")+": "+match.reason+" Adjust camera so Bolpor is fully visible, or open his dialogue manually, then Resume cycle. Do not move away or sell manually.",phase:c.phase,sale:c.sale??null}});
      await chrome.alarms.clear(CYCLE_ALARM);return;
     }
     extra={...extra,x:match.x,y:match.y,...p.viewport};
    }
    if(d.action==="sellJunk")extra.baseline=p.saleStats;
    c.pending=d.action;await still();await chrome.storage.session.set({cycle:c,cycleResult:{status:"Executing "+d.action,phase:c.phase,sale:c.sale??null}});
    await send("cycleAction",extra);
    delete c.pending;
   }
   c.phase=d.next;c.phaseAt=Date.now();c.notBefore=Date.now()+(d.delay||650);
   await still();await chrome.storage.session.set({cycle:c,cycleResult:{status:"Next: "+c.phase,phase:c.phase,sale:c.sale??null}});
  }
  await still();await chrome.alarms.create(CYCLE_ALARM,{when:Date.now()+1000});
 }catch(e){if(c)await endCycle("Stopped: "+e.message,c.token);}
 finally{cycleBusy=false;}
}
async function resumeCycle(){
 if(cycleBusy)throw Error("Cycle action is in progress.");
 const c=await getCycle();if(!c?.paused)throw Error("No paused cycle.");
 if(Date.now()-c.createdAt>25*60000)throw Error("Cycle expired. Stop and restart monitoring.");
 c.paused=false;c.phaseAt=Date.now();await chrome.storage.session.set({cycle:c});await chrome.alarms.create(CYCLE_ALARM,{when:Date.now()+1000});return {ok:true};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL("popup.html")) return;
  (async()=>{
    if(m.type==="pilotHybridStart")return startHybrid(m);
    if(m.type==="start") return start(m);
    if(m.type==="monitorStart")return startMonitor(m);
    if(m.type==="cycleStop"){await endCycle("Stopped by user — no further actions.");return {ok:true};}
    if(m.type==="cycleResume")return resumeCycle();
    if(m.type==="monitorStop"){if(monitorBusy)throw Error("Wait for the current inventory check to finish.");await stopMonitor();return {ok:true};}
    if(m.type==="monitorNow")return monitorTick(true);
    if(["pilotInspect","pilotMenu","pilotSelectTown","pilotTravel","pilotMap","pilotSearchBolpor","pilotRouteBolpor","pilotStopRoute","pilotTradeBolpor","pilotSellJunk","pilotReturnAzria","pilotSearchFarm","pilotRouteFarm","pilotOpenHunt","pilotStartHunt","pilotCaptureNpc","pilotClickNpc","pilotNpcDom","pilotArrivalTest"].includes(m.type))return pilotAction(m);
    if(m.type==="stop"){await stop();return {ok:true};}
    if(m.type==="save"){validate(m.rows);await chrome.storage.local.set({settings:{rows:m.rows,immediate:!!m.immediate}});return {ok:true};}
    return {ok:false,error:"Unknown request"};
  })().then(respond,e=>respond({ok:false,error:e.message}));return true;
});
chrome.alarms.onAlarm.addListener(a=>{if(a.name===ALARM) void tick();if(a.name===MONITOR_ALARM)void monitorTick();if(a.name===CYCLE_ALARM)void cycleTick();});
chrome.tabs.onRemoved.addListener(async id=>{const run=await getRun();if(run?.tabId===id)await stop("Selected game tab closed.");const mon=await getMonitor();if(mon?.tabId===id)await stopMonitor("Selected game tab closed.",null,mon.token);const c=await getCycle();if(c?.tabId===id)await endCycle("Selected game tab closed.",c.token);});
chrome.tabs.onUpdated.addListener(async(id,change)=>{const run=await getRun();if(run?.tabId===id && (change.status==="loading"||change.url))await stop("Game page navigated or reloaded.");const mon=await getMonitor();if(mon?.tabId===id&&(change.status==="loading"||change.url))await stopMonitor("Game page navigated or reloaded.",null,mon.token);const c=await getCycle();if(c?.tabId===id&&(change.status==="loading"||change.url))await endCycle("Game page navigated or reloaded.",c.token);});
chrome.runtime.onStartup.addListener(()=>{void stop("Browser restarted — stopped.");void stopMonitor("Browser restarted — stopped.");void endCycle("Browser restarted — cycle stopped.");});
chrome.runtime.onInstalled.addListener(()=>{void stop("Extension installed or updated — stopped.");void stopMonitor("Extension installed or updated — stopped.");void endCycle("Extension updated — cycle stopped.");});
