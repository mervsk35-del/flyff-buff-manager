/* Zephyron-only supervised menu and free Darkon 2 teleport test. No merchant actions. */
(() => {
  const nonce=crypto.randomUUID();
  let inspectedAt=0,authorized=new Set();
  const permitted=()=>location.origin==="https://echoesofmadrigal.com"&&(location.pathname==="/play/next"||location.pathname.startsWith("/play/next/"));
  const isZephyron=()=>/^Zephyron\s*[-–—]\s*Echoes of Madrigal$/i.test(document.title.trim());
  const expectedLabels=new Set(["Teleport","Towns","Darkon 2","Travel","Bolpor","Trade","Inventory","Sell junk","Shop","Auto Hunt","Stop","Start"]);
  function labels(){
    const found=new Set();
    for(const node of document.querySelectorAll("button,[role=button],h1,h2,h3,[aria-label],label,span,div")){
      if(found.size===expectedLabels.size)break;
      const rect=node.getBoundingClientRect();
      if(rect.width<=0||rect.height<=0||rect.bottom<=0||rect.right<=0||rect.top>=innerHeight||rect.left>=innerWidth)continue;
      const style=getComputedStyle(node);
      if(style.visibility!=="visible"||style.display==="none"||style.opacity==="0")continue;
      for(const raw of [node.getAttribute("aria-label"),node.childElementCount===0?node.textContent:null]){
        const val=raw?.trim().replace(/\s+/g," ");
        if(expectedLabels.has(val))found.add(val);
      }
    }
    return [...found].sort();
  }
  const norm=x=>(x||"").trim().replace(/\s+/g," ").toLowerCase();
  function visible(node){
    const r=node.getBoundingClientRect();
    if(r.width<=0||r.height<=0||r.bottom<=0||r.right<=0||r.top>=innerHeight||r.left>=innerWidth)return false;
    for(let n=node;n;n=n.parentElement){
      const s=getComputedStyle(n);
      if(s.visibility!=="visible"||s.display==="none"||s.opacity==="0"||n.hidden||n.inert)return false;
    }
    return true;
  }
  function exact(root,label){
    const query="button,[role=button],h1,h2,h3,h4,label,span,div,p,strong,small";
    const nodes=[...root.querySelectorAll(query)];
    if(root.matches?.(query))nodes.unshift(root);
    return nodes.filter(n=>n.childElementCount===0&&norm(n.textContent)===norm(label)&&visible(n));
  }
  function ascend(node,condition){
    for(let n=node;n&&n!==document.body&&n!==document.documentElement;n=n.parentElement)if(condition(n))return n;
    return null;
  }
  function unique(arr){return [...new Set(arr)];}
  function clickable(node){
    if(!node||!visible(node)||node.disabled||node.getAttribute("aria-disabled")==="true"||getComputedStyle(node).pointerEvents==="none")return false;
    const r=node.getBoundingClientRect();
    const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
    return !!hit&&(hit===node||node.contains(hit));
  }
  function teleportControls(visibleLabels){
    const none={select:null,travel:null,detailVerified:false};
    if(!["Teleport","Towns","Darkon 2","Travel"].every(label=>visibleLabels.includes(label)))return none;
    // Require a unique real Travel button inside the same small panel as the destination list.
    const buttons=unique(exact(document,"Travel").map(n=>n.closest("button,[role=button]")).filter(Boolean));
    if(buttons.length!==1)return none;
    const travel=buttons[0];
    const panel=ascend(travel,n=>["Teleport","Towns","Darkon 2","Flarine","Saint Morning"].every(label=>exact(n,label).length>0));
    if(!panel)return none;
    const rows=exact(panel,"Darkon 2");
    const lists=unique(rows.map(row=>ascend(row,n=>!n.contains(travel)&&exact(n,"Flarine").length>0&&exact(n,"Saint Morning").length>0)).filter(n=>n&&panel.contains(n)));
    if(lists.length!==1)return none;
    const list=lists[0],rowLabels=exact(list,"Darkon 2");
    if(rowLabels.length!==1)return none;
    // The selected destination must appear a second time, in the separate details pane
    // containing Travel, its town status, and its explicit free fee.
    const detail=ascend(travel,n=>panel.contains(n)&&!n.contains(list)&&exact(n,"Darkon 2").length===1&&exact(n,"Fee").length===1&&exact(n,"Free").length===1&&exact(n,"Town").length===1&&exact(n,"Flarine").length===0&&exact(n,"Saint Morning").length===0);
    const verified=!!detail&&rows.length===2;
    return {select:!verified&&clickable(rowLabels[0])?rowLabels[0]:null,travel:verified&&clickable(travel)?travel:null,detailVerified:verified};
  }
  function state(){
    if(!permitted()||!isZephyron())throw Error("Only the Zephyron game tab is allowed.");
    if(document.visibilityState!=="visible")throw Error("Keep Zephyron foregrounded for this supervised check.");
    const active=document.activeElement;
    const unsafe=active?.matches("input,textarea,select,[contenteditable]")||active?.isContentEditable||active?.tagName==="IFRAME";
    const canvas=!!document.querySelector("canvas"),visibleLabels=labels();
    const has=x=>visibleLabels.includes(x);
    const dialogOpen=(has("Teleport")&&(has("Towns")||has("Travel")))||(has("Inventory")&&has("Sell junk"))||has("Shop")||has("Trade");
    const controls=canvas&&!unsafe?teleportControls(visibleLabels):{select:null,travel:null,detailVerified:false};
    return {nonce,canvas,labels:visibleLabels,ready:canvas&&!unsafe&&!dialogOpen,canSelect:!!controls.select,canTravel:!!controls.travel,destinationVerified:controls.detailVerified};
  }
  chrome.runtime.onMessage.addListener((m,sender,respond)=>{
    if(sender.id!==chrome.runtime.id||!["pilotInspect","pilotMenu","pilotSelectTown","pilotTravel"].includes(m.type))return;
    (async()=>{
      if(m.type==="pilotInspect"){
        const probe=state();authorized=new Set();
        if(probe.ready)authorized.add("pilotMenu");
        if(probe.canSelect)authorized.add("pilotSelectTown");
        if(probe.canTravel)authorized.add("pilotTravel");
        inspectedAt=authorized.size?Date.now():0;return {ok:true,probe};
      }
      if(m.nonce!==nonce||!authorized.has(m.type)||!inspectedAt||!Number.isFinite(m.expires)||Date.now()-inspectedAt>30000||Date.now()>m.expires)throw Error("Inspect Zephyron again before the 30-second check expires.");
      inspectedAt=0;authorized.clear();
      const {run}=await chrome.storage.session.get("run");
      if(run)throw Error("Stop buffs before testing.");
      const probe=state();
      if(Date.now()>m.expires)throw Error("Check expired.");
      if(m.type==="pilotMenu"){
        if(!probe.ready)throw Error("Close game dialogs and text fields before testing.");
        const target=document.querySelector("canvas");
        for(const type of ["keydown","keyup"])target.dispatchEvent(new KeyboardEvent(type,{key:"4",code:"Digit4",bubbles:true,cancelable:true}));
      }else{
        if(m.type==="pilotSelectTown"&&!probe.canSelect||m.type==="pilotTravel"&&!probe.canTravel)throw Error("Destination or control changed. Inspect again; no click sent.");
        const controls=teleportControls(probe.labels);
        const target=m.type==="pilotSelectTown"?controls.select:controls.travel;
        if(!target||!clickable(target)||Date.now()>m.expires)throw Error("Control not verified. No click sent.");
        target.click(); // Ordinary DOM activation, exactly once; no coordinate fallback.
      }
      return {ok:true,probe:{...probe,ready:false,canSelect:false,canTravel:false}};
    })().then(respond,e=>respond({ok:false,error:e.message}));
    return true;
  });
})();
