/* Zephyron-only, user-initiated diagnostic. No movement or sale. */
(() => {
  const nonce=crypto.randomUUID();
  let inspectedAt=0;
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
  function state(){
    if(!permitted()||!isZephyron())throw Error("Only the Zephyron game tab is allowed.");
    if(document.visibilityState!=="visible")throw Error("Keep Zephyron foregrounded for this supervised check.");
    const active=document.activeElement;
    const unsafe=active?.matches("input,textarea,select,[contenteditable]")||active?.isContentEditable||active?.tagName==="IFRAME";
    const canvas=!!document.querySelector("canvas"),visibleLabels=labels();
    const has=x=>visibleLabels.includes(x);
    const dialogOpen=(has("Teleport")&&(has("Towns")||has("Travel")))||(has("Inventory")&&has("Sell junk"))||has("Shop")||has("Trade");
    return {nonce,canvas,labels:visibleLabels,ready:canvas&&!unsafe&&!dialogOpen};
  }
  chrome.runtime.onMessage.addListener((m,sender,respond)=>{
    if(sender.id!==chrome.runtime.id||!["pilotInspect","pilotMenu"].includes(m.type))return;
    (async()=>{
      if(m.type==="pilotInspect"){
        const probe=state();inspectedAt=probe.ready?Date.now():0;return {ok:true,probe};
      }
      if(m.nonce!==nonce||!inspectedAt||Date.now()-inspectedAt>30000||Date.now()>m.expires)throw Error("Inspect Zephyron again before the 30-second check expires.");
      inspectedAt=0;
      const {run}=await chrome.storage.session.get("run");
      if(run)throw Error("Stop buffs before testing.");
      const probe=state();
      if(!probe.ready||Date.now()>m.expires)throw Error("Close game dialogs and text fields before testing.");
      const target=document.querySelector("canvas");
      for(const type of ["keydown","keyup"])target.dispatchEvent(new KeyboardEvent(type,{key:"4",code:"Digit4",bubbles:true,cancelable:true}));
      return {ok:true,probe:{...probe,ready:false}};
    })().then(respond,e=>respond({ok:false,error:e.message}));
    return true;
  });
})();
