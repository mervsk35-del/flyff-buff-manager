import {ocrBlockReason,ocrInspectionReason} from "./ocr-button.mjs";
import {recognizeBolpor} from "./ocr-engine.mjs";
import {defaults,allowed,validate} from "./core.mjs";
import {frameSize,makeTemplate,findTemplate,templateViews,addTemplateView,MAX_VIEWS} from "./recognition.mjs";
const $=id=>document.getElementById(id);
const rows=$("rows");
let activeTab, controls=[],pending=false,pilotPending=false,pilotNonce=null,pilotPermissions={},npcCapture=null,npcMode="manual",npcPoints=[],npcTemplate=null,monitorPending=false;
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
  const {run,history=[],monitor,monitorResult,cycle,cycleResult,hybridTest}=await chrome.storage.session.get(["run","history","monitor","monitorResult","cycle","cycleResult","hybridTest"]);
  const {arrivalTestVerified,hybridTestVerified}=await chrome.storage.local.get(["arrivalTestVerified","hybridTestVerified"]);
  const hybridRunning=!!hybridTest?.pending&&Date.now()<hybridTest.deadline;
  $("hybridStatus").textContent=hybridTest?.pending&&!hybridRunning?"Test interrupted or expired. No automatic retry.":hybridTest?.status||"Waiting for hybrid test.";
  $("arrivalEligibility").textContent=$("npcMethod").value==="hybrid"?(hybridTestVerified?"Hybrid dialogue verified.":"Hybrid mode requires a successful supervised test below."):$("npcMethod").value==="arrival"?(arrivalTestVerified?"Supervised arrival dialogue verified.":"Arrival mode requires a successful supervised arrival test below."):"";
  $("monitorStart").disabled=hybridRunning||!!monitor||!!cycle||pending||pilotPending||monitorPending||!$("monitorConfirmed").checked||($("autoCycle").checked&&(!$("cycleConsent").checked||($("npcMethod").value==="arrival"&&!arrivalTestVerified)||($("npcMethod").value==="hybrid"&&!hybridTestVerified)))||!allowed(activeTab?.url);
  if(monitor||cycle){$("npcMethod").value=(cycle?.monitor?.useHybrid??monitor?.useHybrid)?"hybrid":(cycle?.monitor?.useArrival??monitor?.useArrival)?"arrival":(cycle?.monitor?.useOcr??monitor?.useOcr)?"ocr":"template";$("autoCycle").checked=!!cycle||!!monitor?.autoCycle;$("cycleConsent").checked=$("autoCycle").checked;}
  $("autoCycle").disabled=!!monitor||!!cycle||monitorPending;$("npcMethod").disabled=!!monitor||!!cycle||monitorPending;
  $("cycleConsent").disabled=!!monitor||!!cycle||monitorPending;
  $("cycleResume").disabled=!cycle?.paused||monitorPending||cycle.tabId!==activeTab?.id;
  $("cycleStop").disabled=!cycle||monitorPending;
  $("cycleStatus").textContent=(cycleResult?.status||"Not started.")+(cycleResult?.sale?(" Sold "+cycleResult.sale.slotsRemoved+" slots; Penya gained: "+cycleResult.sale.penyaGained.toLocaleString("en-US")+"."):"");
  if(cycle)pilotNonce=null;
  $("monitorStop").disabled=!monitor||monitorPending;
  $("monitorNow").disabled=!monitor||monitorPending||pending||pilotPending||monitor.tabId!==activeTab?.id;
  $("monitorMinutes").disabled=!!monitor||monitorPending;
  const slots=monitorResult?.slots;
  $("monitorStatus").textContent=(monitor?"Next check: "+Math.ceil(Math.max(0,monitor.nextAt-Date.now())/1000)+" s. ":"")+(slots?slots.occupied+"/"+slots.capacity+" occupied; "+(slots.capacity-slots.occupied)+" free. ":"")+(monitorResult?.status||"Not started.");

  $("status").textContent=run?"Running":"Stopped";$("status").classList.toggle("running",!!run);
  $("target").textContent=run?"Target: "+run.title:allowed(activeTab?.url)?"Game tab selected":"Open the Echoes of Madrigal play page, then click this extension.";
  $("start").disabled=hybridRunning||!!run||!!cycle||pending||pilotPending||!allowed(activeTab?.url);
  $("inspect").disabled=hybridRunning||!!cycle||!!monitor||!!run||pending||pilotPending||monitorPending||!allowed(activeTab?.url);
  if(monitor)pilotNonce=null;
  $("menu").disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions.ready||!allowed(activeTab?.url);
  $("selectTown").disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions.canSelect||!allowed(activeTab?.url);
  $("travelTown").disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions.canTravel||!allowed(activeTab?.url);
  for(const [id,key] of [["map","canOpenMap"],["searchBolpor","canSearch"],["routeBolpor","canRoute"],["stopRoute","canStopRoute"]])$(id).disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions[key]||!allowed(activeTab?.url);
  $("tradeBolpor").disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions.canTrade||!$("autoSellOff").checked||!allowed(activeTab?.url);
  $("sellJunk").disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions.canSell||!$("autoSellOff").checked||!$("junkReviewed").checked||!allowed(activeTab?.url);
  $("returnAzria").disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions.canReturnAzria||!$("azriaConfirmed").checked||!allowed(activeTab?.url);
  for(const [id,key] of [["searchFarm","canFarmSearch"],["routeFarm","canFarmRoute"]])$(id).disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions[key]||!$("farmConfirmed").checked||!allowed(activeTab?.url);
  for(const [id,key] of [["openHunt","canOpenHunt"],["startHunt","canStartHunt"]])$(id).disabled=!!run||pending||pilotPending||!pilotNonce||!pilotPermissions[key]||!$("huntConfirmed").checked||!allowed(activeTab?.url);
  const viewCount=templateViews(npcTemplate).length;
  const npcDisabled=!!run||!!cycle||!!monitor||pending||pilotPending||!pilotNonce||!pilotPermissions.canCaptureNpc||!$("npcConfirmed").checked||!!npcCapture||!allowed(activeTab?.url);
  $("npcDom").disabled=npcDisabled||!pilotPermissions.canNpcDom;
  const ocrBlocked=ocrBlockReason({run,cycle,monitor,pending,pilotPending,monitorPending,npcCapture,confirmed:$("npcConfirmed").checked,gameAllowed:allowed(activeTab?.url)});
  $("ocrNpc").disabled=hybridRunning||!!ocrBlocked;
  $("hybridNpc").disabled=hybridRunning||!!ocrBlocked;
  $("arrivalNpc").disabled=hybridRunning||!!ocrBlocked;
  $("ocrAvailability").textContent=ocrBlocked||"Ready — clicking will inspect Zephyron automatically.";
  $("captureNpc").disabled=npcDisabled;$("calibrateNpc").disabled=npcDisabled||viewCount>=MAX_VIEWS;$("autoNpc").disabled=npcDisabled||!viewCount;
  $("forgetNpc").disabled=!!run||!!cycle||!!monitor||pending||pilotPending||!!npcCapture||!npcTemplate;
  $("templateStatus").textContent=viewCount?viewCount+" / "+MAX_VIEWS+" Bolpor views saved locally.":"No Bolpor calibration yet.";

  if(npcCapture&&(run||Date.now()>npcCapture.deadline||!$("npcConfirmed").checked))clearNpc("Preview expired or cancelled. Capture again.");
  if(run)pilotNonce=null;$("stop").disabled=!run||pending;$("save").disabled=!!run||pending;$("immediate").disabled=!!run||pending;
  controls.forEach((c,i)=>{for(const k of ["enabled","name","key","minutes","seconds","delay"])c[k].disabled=!!run||pending;const d=run?.deadlines[i];c.countdown.textContent=d==null?"":("Next: "+Math.ceil(Math.max(0,d-Date.now())/1000)+" s (estimate)");});
  $("history").textContent=history.slice(-8).map(x=>new Date(x.at).toLocaleTimeString()+"  "+x.msg).join("\n")||"No activity yet.";
}
async function monitorAction(type){
  if(monitorPending||pending||pilotPending)return;
  monitorPending=true;pilotNonce=null;
  try{
    await refresh();
    const r=await chrome.runtime.sendMessage({type,tabId:activeTab?.id,minutes:Number($("monitorMinutes").value),confirmed:$("monitorConfirmed").checked,autoCycle:$("autoCycle").checked,cycleConsent:$("cycleConsent").checked,useOcr:$("npcMethod").value==="ocr",useArrival:$("npcMethod").value==="arrival",useHybrid:$("npcMethod").value==="hybrid"});
    if(!r?.ok)throw Error(r?.error||"Inventory monitor unavailable.");
    if(["monitorStart","monitorNow","cycleResume"].includes(type)&&$("npcMethod").value==="hybrid"&&$("autoCycle").checked)window.close();
  }catch(e){msg(e.message,true);}
  finally{monitorPending=false;await refresh();}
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
function clearNpc(message=""){
  npcCapture=null;npcPoints=[];$("npcBox").hidden=true;$("npcPreview").hidden=true;$("npcImage").removeAttribute("src");if(message)$("npcSummary").textContent=message;
}
function frameFromImage(img,c){
  const ratio=img.naturalWidth/img.naturalHeight,expected=c.width/c.height;
  if(!Number.isFinite(ratio)||Math.abs(ratio/expected-1)>0.02)throw Error("Capture and viewport dimensions differ.");
  const {width,height}=frameSize(img.naturalWidth,img.naturalHeight);
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(img,0,0,width,height);return ctx.getImageData(0,0,width,height);
}
async function hybridTest(){
  if(pending||pilotPending||monitorPending||!$("npcConfirmed").checked)return;
  pilotPending=true;pilotNonce=null;
  $("hybridStatus").textContent="Verifying arrival before closing popup…";
  try{
    const r=await chrome.runtime.sendMessage({type:"pilotHybridStart",tabId:activeTab?.id,npcConfirmed:true});
    if(!r?.ok||!r.queued)throw Error(r?.error||"Hybrid test unavailable.");
    window.close();
  }catch(e){$("hybridStatus").textContent="Stopped: "+e.message;}
  finally{pilotPending=false;await refresh();}
}
async function arrivalTest(){
  if(pending||pilotPending||monitorPending||!$("npcConfirmed").checked)return;
  pilotPending=true;pilotNonce=null;
  $("arrivalStatus").textContent="Checking map arrival and attempting one interaction…";
  try{
    await refresh();
    const r=await chrome.runtime.sendMessage({type:"pilotArrivalTest",tabId:activeTab?.id,npcConfirmed:true});
    if(!r?.ok||!r.arrivalVerified)throw Error(r?.error||"Arrival test unverified.");
    pilotPermissions=r.probe;pilotNonce=r.probe.nonce;
    $("arrivalStatus").textContent="Verified Bolpor dialogue. You can confirm Auto Sell OFF and open Trade separately. No sale sent.";
  }catch(e){$("arrivalStatus").textContent="Stopped: "+e.message;}
  finally{pilotPending=false;$("npcConfirmed").checked=false;await refresh();}
}
async function captureNpc(mode="manual"){
  if(pending||pilotPending||monitorPending||npcCapture||(mode!=="ocr"&&!pilotNonce))return;
  let nonce=pilotNonce;pilotNonce=null;pilotPending=true;
  if(mode==="ocr")$("ocrResult").textContent="Inspecting Zephyron…";
  try{
    await refresh();
    if(mode==="ocr"){
      if(!$("npcConfirmed").checked)throw Error("Confirm NPC conditions first.");
      const fresh=await chrome.runtime.sendMessage({type:"pilotInspect",tabId:activeTab?.id});
      if(!fresh?.ok)throw Error(fresh?.error||"Fresh inspection unavailable.");
      const problem=ocrInspectionReason(fresh.probe);
      if(problem)throw Error(problem);
      nonce=fresh.probe.nonce;
      $("ocrResult").textContent="Reading Bolpor's name locally…";
    }
    const r=await chrome.runtime.sendMessage({type:"pilotCaptureNpc",tabId:activeTab?.id,nonce,npcConfirmed:$("npcConfirmed").checked});
    if(!r?.ok||!r.capture||!r.image?.startsWith("data:image/png;base64,"))throw Error(r?.error||"Capture unavailable.");
    npcMode=mode;npcPoints=[];
    if(mode==="auto"||mode==="ocr"){
      const img=new Image();img.src=r.image;await img.decode();
      const match=mode==="ocr"?await recognizeBolpor(r.image,r.capture):findTemplate(frameFromImage(img,r.capture),npcTemplate);
      if(!match.ok)throw Error(match.reason+(mode==="ocr"?" No click sent. Ensure the full name is visible.":" No click sent. Adjust camera or recalibrate."));
      if(Date.now()>r.capture.deadline)throw Error("Recognition expired. No click sent.");
      const click=await chrome.runtime.sendMessage({type:"pilotClickNpc",tabId:activeTab?.id,captureToken:r.capture.token,x:match.x,y:match.y,npcConfirmed:$("npcConfirmed").checked});
      if(!click?.ok)throw Error(click?.error||"NPC click unavailable.");
      $("npcSummary").textContent=(mode==="ocr"?"Exact OCR name, confidence "+Math.round(match.confidence)+"%":"Visual match "+Math.round(match.score*100)+"% (not a probability)")+". Sent one click. Inspect to verify Bolpor dialogue; no automatic retry.";
      if(mode==="ocr")$("ocrResult").textContent=$("npcSummary").textContent;
      $("npcConfirmed").checked=false;
    }else{
      npcCapture=mode==="calibrate"?{...r.capture,deadline:Date.now()+60000}:r.capture;
      $("npcImage").src=r.image;$("npcPreview").hidden=false;
      $("npcPrompt").textContent=mode==="calibrate"?"Step 1: click the top-left corner of a tight box around Bolpor and his name.":"Click the centre of Bolpor in the preview within 20 seconds.";
      $("npcSummary").textContent=mode==="calibrate"?"Calibration only — no game click will be sent.":"Select Bolpor in the preview within 20 seconds.";
    }
  }catch(e){clearNpc("Stopped: "+e.message);if(mode==="ocr")$("ocrResult").textContent="Stopped: "+e.message;}
  finally{pilotPending=false;await refresh();}
}
async function clickNpc(e){
  if(!npcCapture||pending||pilotPending||!e.isTrusted)return;
  const c=npcCapture,r=$("npcImage").getBoundingClientRect();
  const ratio=$("npcImage").naturalWidth/$("npcImage").naturalHeight;
  const expected=c.width/c.height;
  if(!Number.isFinite(ratio)||Math.abs(ratio/expected-1)>0.02){clearNpc("Capture and viewport dimensions differ. No click sent.");return;}
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  if(npcMode==="calibrate"){
    if(Date.now()>c.deadline){clearNpc("Calibration expired.");return;}
    npcPoints.push({x,y});
    if(npcPoints.length===1){$("npcPrompt").textContent="Step 2: click the bottom-right corner.";return;}
    if(npcPoints.length===2){
      const [a,b]=npcPoints;const box=$("npcBox");
      Object.assign(box.style,{left:Math.min(a.x,b.x)*100+"%",top:Math.min(a.y,b.y)*100+"%",width:Math.abs(a.x-b.x)*100+"%",height:Math.abs(a.y-b.y)*100+"%"});box.hidden=false;
      $("npcPrompt").textContent="Step 3: click Bolpor’s torso inside the outlined box.";return;
    }
    pilotPending=true;
    try{
      const template=makeTemplate(frameFromImage($("npcImage"),c),npcPoints[0],npcPoints[1],npcPoints[2]);
      const current=await chrome.storage.local.get("bolporTemplate");
      const views=addTemplateView(current.bolporTemplate,template);
      await chrome.storage.local.set({bolporTemplate:views});npcTemplate=views;
      clearNpc("View saved. Inspect again to add another camera view or test Find & interact.");
    }catch(e){clearNpc("Calibration failed: "+e.message);}
    finally{pilotPending=false;await refresh();}
    return;
  }
  clearNpc();pilotPending=true;
  try{
    await refresh();
    const result=await chrome.runtime.sendMessage({type:"pilotClickNpc",tabId:activeTab?.id,captureToken:c.token,x,y,npcConfirmed:$("npcConfirmed").checked});
    if(!result?.ok)throw Error(result?.error||"NPC test unavailable.");
    $("npcSummary").textContent="Sent one ordinary canvas click sequence. Inspect again to check for Bolpor dialogue. No automatic retry.";
  }catch(e){$("npcSummary").textContent="Stopped: "+e.message;}
  finally{$("npcConfirmed").checked=false;pilotPending=false;await refresh();}
}
async function pilotAction(type){
  if(pending||pilotPending)return;
  clearNpc();
  if(type!=="pilotInspect"&&!pilotNonce)return;
  pilotPending=true;
  const nonce=pilotNonce;
  pilotNonce=null;
  try{
    await refresh();
    const result=await chrome.runtime.sendMessage({type,tabId:activeTab?.id,nonce,autoSellOff:$("autoSellOff").checked,junkReviewed:$("junkReviewed").checked,azriaConfirmed:$("azriaConfirmed").checked,farmConfirmed:$("farmConfirmed").checked,huntConfirmed:$("huntConfirmed").checked,npcConfirmed:$("npcConfirmed").checked});
    if(!result?.ok)throw Error(result?.error||"Live test unavailable.");
    if(type==="pilotInspect"){pilotPermissions=result.probe||{};if(pilotPermissions.ready||pilotPermissions.canSelect||pilotPermissions.canTravel||pilotPermissions.canOpenMap||pilotPermissions.canSearch||pilotPermissions.canRoute||pilotPermissions.canStopRoute||pilotPermissions.canTrade||pilotPermissions.canSell||pilotPermissions.canReturnAzria||pilotPermissions.canFarmSearch||pilotPermissions.canFarmRoute||pilotPermissions.canOpenHunt||pilotPermissions.canStartHunt)pilotNonce=result.probe.nonce;}
    const fp=result.probe;
    if(type==="pilotInspect"&&fp?.bolporDialog)$("ocrResult").textContent="Bolpor dialogue verified by inspection.";
    if(type==="pilotInspect")$("npcDomStatus").textContent=fp?.bolporDialog?"Bolpor dialogue verified.":fp?.npcDomStatus||"Scene not inspected.";
    if(type==="pilotNpcDom")$("npcDomStatus").textContent=fp?.bolporDialog?"Bolpor dialogue verified after DOM click.":"Clicked the identified DOM element once. Inspect Zephyron again to verify dialogue. No camera or sale action sent.";
    if(type==="pilotInspect")$("npcSummary").textContent=fp?.bolporDialog?"Bolpor dialogue verified. Trade is a separate test.":fp?.npcAttempt?"NPC click attempted; dialogue not verified. No repeat on this page.":"";
    $("huntSummary").textContent=type==="pilotOpenHunt"?"Sent key 6 once. Inspect the menu again.":type==="pilotStartHunt"?"Clicked the stopped Auto Hunt panel Start once. Inspect again to verify actual status; no retry.":fp?.huntPanel?(fp.huntStatus==="fighting ghost king"?"Verified: Fighting Ghost of the Forgotten King.":fp.huntStatus==="running or paused"?"Pause and Stop controls visible; exact target or running state not verified.":fp.huntStatus==="stopped"?"Stopped Auto Hunt panel verified. "+(fp.canStartHunt?"Start available after confirmation.":"No further start attempt available."):"Auto Hunt panel detected; scroll to the top and inspect again."):"";
    if(type==="pilotStartHunt")$("huntConfirmed").checked=false;
    $("farmSummary").textContent=type==="pilotSearchFarm"?"Entered the full Ghost of the Forgotten King name. Inspect again.":type==="pilotRouteFarm"?"Clicked the normal level 113 monster result once. Inspect again and observe movement. No auto retry.":fp?.farmDistance!=null?("Ghost of the Forgotten King (Lv.113): "+fp.farmDistance+" m. "+(fp.farmNearby?"Within 5 m with no flag; verify arrival visually.":fp.farmRouteAttempt?"Route previously requested; monitor in game.":fp.canFarmRoute?"Walk test available.":"No safe route action.")):fp?.map?"Search for the exact level 113 monster.":"";
    if(type==="pilotRouteFarm")$("farmConfirmed").checked=false;
    const stats=result.probe?.saleStats,report=result.probe?.saleReport;
    const fmt=n=>n.toLocaleString("en-US");
    const totals=x=>fmt(x.occupied)+"/"+fmt(x.capacity)+" slots; "+fmt(x.capacity-x.occupied)+" free; "+fmt(x.locked)+" locked (game indicator); "+fmt(x.penya)+" Penya";
    $("saleSummary").textContent=report?"Sale check: "+report.status+". Before: "+totals(report.before)+(report.after?". After: "+totals(report.after)+". Slots removed: "+fmt(report.slotsRemoved)+"; Penya change: "+fmt(report.penyaGained):report.status==="unverified"?". "+result.probe.saleReason:"")+". No retry.":stats?"Current: "+totals(stats)+". "+result.probe.saleReason:result.probe?.bolporShop?result.probe.saleReason:"";
    if(type==="pilotSellJunk")$("junkReviewed").checked=false;
    if(type==="pilotReturnAzria")$("azriaConfirmed").checked=false;
    const labels=result.probe?.labels?.join(", ")||"none";
    const actionText={pilotNpcDom:"One Bolpor DOM element clicked; inspect to verify dialogue.",pilotMenu:"Sent key 4 once. Inspect again to check the menu.",pilotSelectTown:"Selected Darkon 2 once; inspect again to verify the details.",pilotTravel:"Clicked Travel once for verified free Darkon 2. Arrival not verified; check the game.",pilotMap:"Sent key M once. Inspect the World Map.",pilotSearchBolpor:"Entered Bolpor in map search. Inspect again.",pilotRouteBolpor:"Clicked Bolpor shop result once. Inspect the flag and observe movement.",pilotStopRoute:"Clicked the verified Bolpor route Stop once. Verify movement stopped.",pilotTradeBolpor:"Clicked Bolpor Trade once. Inspect again to verify the shop and inventory. No Sell junk click sent.",pilotSellJunk:"Clicked native Sell junk once. Inspect again to compare totals. No automatic retry.",pilotReturnAzria:"Sent key 5 once for Azria. Arrival not verified. Check the game; no automatic retry.",pilotSearchFarm:"Map search entered once.",pilotRouteFarm:"Farm route requested once.",pilotOpenHunt:"Sent ordinary key 6 once.",pilotStartHunt:"Native Auto Hunt Start clicked once.",pilotInspect:"Zephyron tab verified by title."};
    $("pilotResult").textContent=actionText[type]+" "+(type==="pilotInspect"?(result.probe?.bolporShop?("Bolpor shop verified. "+(result.probe.inventoryVerified?"Inventory verified. ":"Inventory not structurally verified. ")):result.probe?.bolporDialog?(result.probe.canTrade?"Bolpor dialogue and Trade verified; confirm Auto Sell OFF to enable Trade. ":"Bolpor dialogue recognized; Trade not safe to click. "):result.probe?.map?("World Map verified. "+(result.probe.distance!=null?"Bolpor shop: "+result.probe.distance+" m. ":"")+"Flag: "+result.probe.flag+". "+(result.probe.nearby?"Bolpor nearby by map distance; verify visually. ":result.probe.canRoute?"Navigation enabled. ":result.probe.canSearch?"Search enabled. ":result.probe.canStopRoute?"Bolpor flag set; observe movement or Stop route. ":"No safe map action enabled. ")):result.probe?.canTravel?"Darkon 2 free town details verified; Travel enabled. ":result.probe?.canSelect?"Darkon 2 list entry verified; selection enabled. ":result.probe?.ready?"Ready for menu test. ":"No safe action enabled; check menu and labels. "):"")+"Visible labels: "+labels+".";
  }catch(e){$("pilotResult").textContent="Stopped: "+e.message;}
  finally{pilotPending=false;await refresh();}
}
(async()=>{
  $("sim").onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL("autosell.html")});
  $("inspect").onclick=()=>pilotAction("pilotInspect");
  $("menu").onclick=()=>pilotAction("pilotMenu");
  $("selectTown").onclick=()=>pilotAction("pilotSelectTown");
  $("travelTown").onclick=()=>pilotAction("pilotTravel");
  $("map").onclick=()=>pilotAction("pilotMap");
  $("searchBolpor").onclick=()=>pilotAction("pilotSearchBolpor");
  $("routeBolpor").onclick=()=>pilotAction("pilotRouteBolpor");
  $("stopRoute").onclick=()=>pilotAction("pilotStopRoute");
  $("tradeBolpor").onclick=()=>pilotAction("pilotTradeBolpor");
  $("autoSellOff").onchange=()=>refresh();
  $("junkReviewed").onchange=()=>refresh();
  $("sellJunk").onclick=()=>pilotAction("pilotSellJunk");
  $("azriaConfirmed").onchange=()=>refresh();
  $("returnAzria").onclick=()=>pilotAction("pilotReturnAzria");
  $("npcConfirmed").onchange=()=>refresh();
  $("npcDom").onclick=()=>pilotAction("pilotNpcDom");
  $("ocrNpc").onclick=()=>captureNpc("ocr");
  $("arrivalNpc").onclick=arrivalTest;
  $("hybridNpc").onclick=hybridTest;
  $("npcMethod").onchange=()=>refresh();
  $("captureNpc").onclick=()=>captureNpc("manual");
  $("calibrateNpc").onclick=()=>captureNpc("calibrate");
  $("autoNpc").onclick=()=>captureNpc("auto");
  $("forgetNpc").onclick=async()=>{await chrome.storage.local.remove("bolporTemplate");npcTemplate=null;await refresh();};
  $("npcImage").onclick=clickNpc;
  $("cancelNpc").onclick=()=>{clearNpc("Preview discarded. Inspect before capturing again.");refresh();};
  $("autoCycle").onchange=()=>refresh();
  $("cycleConsent").onchange=()=>refresh();
  $("cycleResume").onclick=()=>monitorAction("cycleResume");
  $("cycleStop").onclick=()=>monitorAction("cycleStop");
  $("monitorConfirmed").onchange=()=>refresh();
  $("monitorStart").onclick=()=>monitorAction("monitorStart");
  $("monitorStop").onclick=()=>monitorAction("monitorStop");
  $("monitorNow").onclick=()=>monitorAction("monitorNow");
  $("huntConfirmed").onchange=()=>refresh();
  $("openHunt").onclick=()=>pilotAction("pilotOpenHunt");
  $("startHunt").onclick=()=>pilotAction("pilotStartHunt");
  $("farmConfirmed").onchange=()=>refresh();
  $("searchFarm").onclick=()=>pilotAction("pilotSearchFarm");
  $("routeFarm").onclick=()=>pilotAction("pilotRouteFarm");
  [activeTab]=await chrome.tabs.query({active:true,currentWindow:true});
  const {settings,bolporTemplate,monitorMinutes}=await chrome.storage.local.get(["settings","bolporTemplate","monitorMinutes"]);npcTemplate=bolporTemplate||null; $("monitorMinutes").value=String(monitorMinutes??20);
  const {run}=await chrome.storage.session.get("run");
  paint(run?.rows||settings?.rows||defaults);$("immediate").checked=settings?.immediate??true;
  $("start").onclick=()=>action("start");$("stop").onclick=()=>action("stop");$("save").onclick=()=>action("save");
  await refresh();setInterval(()=>{refresh().catch(e=>msg(e.message,true));},1000);
})().catch(e=>msg(e.message,true));
