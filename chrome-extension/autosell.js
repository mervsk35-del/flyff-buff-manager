
"use strict";
const steps = ["Check character and inventory", "Stop Auto Hunt", "Teleport to Darkon 2", "Locate Bolpor", "Verify Bolpor shop", "Sell eligible marked junk", "Verify sale totals", "Return to Azria and farming spot", "Resume Auto Hunt"];
const pilot = "Zephyron";
function makeState({usage=170, threshold=80, scenario="normal"}={}) {
  if (!Number.isInteger(usage)||usage<0||usage>200||!Number.isInteger(threshold)||threshold<1||threshold>100) throw Error("Enter whole numbers within the displayed limits.");
  const items=Array.from({length:usage},(_,i)=>({id:i,junk:scenario!=="noJunk"&&i%5!==0,locked:i%11===0,price:10000+(i%7)*2000}));
  return {character:scenario==="wrongCharacter"?"Other character":pilot,scenario,threshold,items,capacity:200,penya:11000000,location:"Azria farming spot",hunt:true,shop:null,stage:0,status:"ready",sold:0,earned:0,receipt:null,logs:[]};
}
const say=(s,msg)=>{s.logs.push(msg);if(s.logs.length>200)s.logs.shift();};
function fail(s,msg){s.status="error";say(s,"STOP — "+msg);return s;}
function eligible(s){return s.items.filter(i=>i.junk&&!i.locked);}
function advance(s){
  if(!["ready","running"].includes(s.status))return s;
  s.status="running";
  switch(s.stage){
    case 0:
      if(s.character!==pilot)return fail(s,"Character is not Zephyron.");
      if(s.items.length/s.capacity*100<s.threshold){s.status="waiting";say(s,"Below threshold; no trip started.");return s;}
      if(!eligible(s).length){s.status="waiting";say(s,"No eligible marked junk; no trip started.");return s;}
      say(s,"Zephyron verified; inventory threshold reached.");break;
    case 1:s.hunt=false;say(s,"Auto Hunt stopped (mock).");break;
    case 2:if(s.scenario==="teleport")return fail(s,"Darkon 2 arrival not verified.");s.location="Darkon 2";say(s,"Arrived in Darkon 2 (mock).");break;
    case 3:if(s.scenario==="merchant")return fail(s,"Bolpor not located.");say(s,"Bolpor located (mock).");break;
    case 4:s.shop=s.scenario==="shop"?"Other merchant":"Bolpor";if(s.shop!=="Bolpor")return fail(s,"Unexpected shop; sale blocked.");say(s,"Bolpor shop verified (mock).");break;
    case 5:{
      if(s.character!==pilot||s.shop!=="Bolpor"||s.hunt||s.location!=="Darkon 2")return fail(s,"Sale preconditions not met.");
      const selected=eligible(s),ids=new Set(selected.map(i=>i.id)),earned=selected.reduce((t,i)=>t+i.price,0);
      s.receipt={countBefore:s.items.length,penyaBefore:s.penya,soldIds:[...ids],earned,protectedIds:s.items.filter(i=>i.locked||!i.junk).map(i=>i.id)};
      if(s.scenario!=="sale"){s.items=s.items.filter(i=>!ids.has(i.id));s.penya+=earned;}
      say(s,"Simulated sale submitted; awaiting confirmation.");break;
    }
    case 6:{
      const r=s.receipt;
      if(!r||s.items.length!==r.countBefore-r.soldIds.length||s.penya!==r.penyaBefore+r.earned||r.protectedIds.some(id=>!s.items.some(i=>i.id===id))||r.soldIds.some(id=>s.items.some(i=>i.id===id)))return fail(s,"Sale totals unverified; no retry or return.");
      s.sold=r.soldIds.length;s.earned=r.earned;say(s,"Verified "+s.sold+" mock junk items and +"+s.earned.toLocaleString()+" mock Penya.");break;
    }
    case 7:s.shop=null;if(s.scenario==="return")return fail(s,"Return to Azria farming spot not verified.");s.location="Azria farming spot";say(s,"Returned to farming spot (mock).");break;
    case 8:if(s.location!=="Azria farming spot"||s.scenario==="hunt")return fail(s,"Auto Hunt restart not verified.");s.hunt=true;say(s,"Auto Hunt resumed (mock).");break;
    default:return fail(s,"Unexpected workflow stage.");
  }
  s.stage++;
  if(s.stage===steps.length){s.status="complete";say(s,"Round trip complete. No real game actions performed.");}
  return s;
}
function stop(s){if(["ready","running"].includes(s.status)){s.status="stopped";s.pending=null;say(s,"Stopped by user. No further steps.");}return s;}
// Deterministic offline scheduler; timestamps are monotonic milliseconds from the caller.
const timingDefaults=Object.freeze({checkInterval:3,teleportTimeout:10,shopTimeout:5,saleTimeout:5,returnTimeout:15,huntTimeout:5});
function validateTiming(values={}){
  const result={...timingDefaults,...values};
  for(const key of Object.keys(timingDefaults)){
    const max=key==="checkInterval"?300:120;
    if(!Number.isInteger(result[key])||result[key]<1||result[key]>max)throw Error("Timing values must be whole seconds within the displayed limits.");
  }
  return result;
}
const checkpoints={
  2:{delay:2000,timeout:"teleportTimeout",missing:"teleport",label:"Darkon 2 arrival"},
  3:{delay:1000,timeout:"shopTimeout",missing:"merchant",label:"Bolpor availability"},
  4:{delay:1000,timeout:"shopTimeout",label:"Bolpor shop identity"},
  6:{delay:2000,timeout:"saleTimeout",missing:"sale",label:"sale verification"},
  7:{delay:4000,timeout:"returnTimeout",missing:"return",label:"Azria farming spot arrival"},
  8:{delay:1000,timeout:"huntTimeout",missing:"hunt",label:"Auto Hunt restart"}
};
function schedule(s,now){
  const entry=checkpoints[s.stage];
  const delay=s.stage===0?s.timing.checkInterval*1000:entry?entry.delay:500;
  const absent=entry&&entry.missing===s.scenario;
  s.pending={stage:s.stage,responseAt:absent?Infinity:now+delay,deadline:entry?now+s.timing[entry.timeout]*1000:null,label:entry?entry.label:steps[s.stage]};
  if(entry)say(s,"Waiting for "+entry.label+" (timeout "+s.timing[entry.timeout]+"s).");
}
function beginTimed(s,values,now){
  if(s.status!=="ready")throw Error("Start with a fresh simulation.");
  s.timing=validateTiming(values);s.status="running";s.pending=null;
  say(s,"Starting offline scenario: "+s.scenario+". Checking inventory every "+s.timing.checkInterval+"s.");
  schedule(s,now);return s;
}
function timedAdvance(s,now){
  if(s.status!=="running"||!s.pending)return s;
  const p=s.pending;
  if(p.stage!==s.stage){s.pending=null;return fail(s,"Unexpected timing state.");}
  // Refuse late/absent responses; no retries and no catch-up actions.
  if(p.deadline!==null&&(now>p.deadline||(now>=p.deadline&&p.responseAt>p.deadline))){
    s.pending=null;return fail(s,"Timeout waiting for "+p.label+". No retry or further actions.");
  }
  if(now<p.responseAt)return s;
  s.pending=null;
  advance(s);
  if(s.status==="waiting"){
    s.status="running";say(s,"Monitoring mock inventory; next check in "+s.timing.checkInterval+"s.");
  }
  if(s.status==="running")schedule(s,now);
  return s;
}
function addMockLoot(s){
  if(s.status!=="running"||s.stage!==0||s.character!==pilot||s.scenario==="noJunk")return 0;
  const count=Math.min(10,s.capacity-s.items.length),nextId=Math.max(-1,...s.items.map(i=>i.id))+1;
  for(let i=0;i<count;i++)s.items.push({id:nextId+i,junk:true,locked:false,price:10000});
  say(s,"Added "+count+" mock junk items.");return count;
}


"use strict";
const $=id=>document.getElementById(id);
let state=makeState(), timer=null;
const controls=["threshold","usage","scenario",...Object.keys(timingDefaults)];
function render(){
  $("inventory").textContent=state.items.length+" / "+state.capacity;
  $("fill").style.width=(100*state.items.length/state.capacity)+"%";
  $("penya").textContent=state.penya.toLocaleString("en-US");
  $("protected").textContent=state.items.filter(i=>i.locked||!i.junk).length;
  $("steps").replaceChildren(...steps.map((label,i)=>{
    const div=document.createElement("div"), icon=document.createElement("span");
    div.className="step"+(i<state.stage?" done":i===state.stage&&state.status==="running"?" active":"");
    icon.textContent=i<state.stage?"✓":i+1;div.append(icon,document.createTextNode(label));return div;
  }));
  $("status").className="status "+state.status;
  $("status").textContent=({ready:"Ready",running:"Simulating · "+steps[state.stage],error:"Stopped — check activity log",waiting:"No trip needed",stopped:"Stopped by user",complete:"Round trip passed"})[state.status];
  $("log").textContent=state.logs.join("\n")||"Ready. No live game connected.";$("log").scrollTop=$("log").scrollHeight;
  const running=state.status==="running";
  $("start").disabled=running;$("stop").disabled=!running;controls.forEach(id=>$(id).disabled=running);
  $("loot").disabled=!(running&&state.stage===0&&state.character===pilot&&state.scenario!=="noJunk"&&state.items.length<state.capacity);
  renderCountdown();
}
function renderCountdown(){
  if(state.status==="running"&&state.pending){
    const p=state.pending,remaining=t=>Math.max(0,(t-performance.now())/1000).toFixed(1);
    $("countdown").textContent=p.deadline!==null?"Confirmation timeout in "+remaining(p.deadline)+"s":"Next step in "+remaining(p.responseAt)+"s";
  }else $("countdown").textContent="";
}
function cancel(){if(timer!==null)clearTimeout(timer);timer=null;}
function newState(){return makeState({usage:$("usage").valueAsNumber,threshold:$("threshold").valueAsNumber,scenario:$("scenario").value});}
function tick(){timer=null;if(state.status!=="running")return;const pending=state.pending,status=state.status;timedAdvance(state,performance.now());if(pending!==state.pending||status!==state.status)render();else renderCountdown();if(state.status==="running")timer=setTimeout(tick,100);}
$("start").onclick=()=>{cancel();try{const candidate=newState(),timing=Object.fromEntries(Object.keys(timingDefaults).map(id=>[id,$(id).valueAsNumber]));beginTimed(candidate,timing,performance.now());state=candidate;render();timer=setTimeout(tick,100);}catch(e){$("status").textContent=e.message;}};
$("stop").onclick=()=>{cancel();stop(state);render();};
$("reset").onclick=()=>{cancel();$("threshold").value=80;$("usage").value=170;$("scenario").value="normal";for(const [id,v] of Object.entries(timingDefaults))$(id).value=v;state=makeState();render();};
$("loot").onclick=()=>{addMockLoot(state);render();};
render();

