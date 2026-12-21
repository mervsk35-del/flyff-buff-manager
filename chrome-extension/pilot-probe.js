/* Zephyron-only supervised teleport and built-in map navigation. Supervised Bolpor Trade and one marked-junk sale per page. */
(() => {
  const nonce=crypto.randomUUID();
  let inspectedNpcElement=null,inspectedAt=0,authorized=new Set(),inspectedSale=null,saleAttempt=null,returnAttempt=false,farmRouteAttempt=false,huntStartAttempt=false,npcAttempt=false,npcCapture=null,monitorOpened=null,cycleToken=null,cycleActions=new Set(),arrivalProof=null;
  const permitted=()=>location.origin==="https://echoesofmadrigal.com"&&(location.pathname==="/play/next"||location.pathname.startsWith("/play/next/"));
  const isZephyron=()=>/^Zephyron\s*[-–—]\s*Echoes of Madrigal$/i.test(document.title.trim());
  const expectedLabels=new Set(["Teleport","Towns","Darkon 2","Travel","Bolpor","Trade","Inventory","Sell junk","Shop","Auto Hunt","Stop","Start","World Map","Find me","Search","Legend","NPCs","Introduction","Goodbye","Buy","Buyback","Quick sell","Sort","Loot","Lock","Junk","Auto"]);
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
  // Inspect only the rendered, public DOM. An NPC painted inside the canvas
  // has no clickable DOM element; do not attempt a canvas or coordinate fallback.
  function npcElementProbe(ready){
    if(!ready)return {status:"Close game dialogs and text fields before inspecting the scene.",count:0,target:null};
    const nodes=[...document.querySelectorAll("button,[role=button],[aria-label],[title],span,div,a,label,p,strong,small")].filter(n=>(
      (n.childElementCount===0&&norm(n.textContent)==="bolpor")||norm(n.getAttribute("aria-label"))==="bolpor"||norm(n.getAttribute("title"))==="bolpor")&&visible(n));
    const targets=unique(nodes.map(n=>{
      const button=n.closest?.("button,[role=button]");
      const candidate=button||n;
      if(candidate.tagName==="A"||candidate.closest?.("a[href],form"))return null;
      // Only a native/semantic button named exactly Bolpor, or a compact
      // exact-name leaf with a visible pointer cursor, may be tested.
      const named=norm(candidate.getAttribute("aria-label"))==="bolpor"||norm(candidate.textContent)==="bolpor";
      const semantic=candidate.tagName==="BUTTON"||candidate.getAttribute("role")==="button";
      const r=candidate.getBoundingClientRect();
      const pointer=candidate===n&&n.childElementCount===0&&getComputedStyle(n).cursor==="pointer"&&r.width<=240&&r.height<=100;
      return named&&(semantic||pointer)&&typeof candidate.click==="function"&&clickable(candidate)?candidate:null;
    }).filter(Boolean));
    if(!nodes.length)return {status:"No visible Bolpor DOM element found. His name may be rendered inside the canvas.",count:0,target:null};
    if(targets.length!==1||nodes.some(n=>!targets[0]?.contains(n)))return {status:"Found "+nodes.length+" visible Bolpor DOM label(s); no unique unobstructed interactive element verified.",count:nodes.length,target:null};
    return {status:"One visible interactive Bolpor DOM element found ("+targets[0].tagName.toLowerCase()+"). Test one click.",count:nodes.length,target:targets[0]};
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
  function navigationControls(visibleLabels,active,cycle=false){
    const none={search:null,route:null,stop:null,distance:null,flag:"unverified",nearby:false,map:false,farmSearch:null,farmRoute:null,farmDistance:null,farmNearby:false,flagDistance:null,clearStale:null};
    if(!visibleLabels.includes("World Map"))return none;
    const titles=exact(document,"World Map");
    if(titles.length!==1)return none;
    const panel=ascend(titles[0],n=>["Search","Legend","Find me"].every(label=>exact(n,label).length===1));
    if(!panel)return none;
    const inputs=[...panel.querySelectorAll("input")].filter(n=>["text","search"].includes(n.type)&&visible(n)&&!n.disabled&&!n.readOnly);
    if(inputs.length!==1)return none;
    const input=inputs[0];
    // Allow a focused field only when it is the identified map search field.
    if(active!==input&&(active?.matches("input,textarea,select,[contenteditable]")||active?.isContentEditable||active?.tagName==="IFRAME"))return none;
    const flagNodes=[...panel.querySelectorAll("button,[role=button],span,div,p,small,strong,label")].filter(n=>visible(n)&&/\bflag\s*:/.test(norm(n.textContent)));
    const flagTexts=flagNodes.filter(n=>!flagNodes.some(other=>other!==n&&n.contains(other))).map(n=>norm(n.textContent));
    // A prior route can survive a teleport; recognize the complete flag line
    // even when the label and values are split into nested DOM elements.
    const flagPattern=/^flag:\s*(\d+)\s*,\s*(\d+)\s+([\d,]+(?:\.\d+)?)\s*m\s*away(?:\s*\(walking\))?$/;
    const flagMatches=flagNodes.map(n=>norm(n.textContent).match(flagPattern)).filter(Boolean);
    const flagSignatures=unique(flagMatches.map(m=>[m[1],m[2],m[3].replaceAll(",","")].join(",")));
    const flagMatch=flagSignatures.length===1?flagMatches[0]:null;
    const flagDistance=flagMatch?Number(flagMatch[3].replaceAll(",","")):null;
    const targetFlag=!!flagMatch&&Number(flagMatch[1])===3832&&Number(flagMatch[2])===4357;
    const flag=targetFlag?"Bolpor flag":flagTexts.length?"other or unreadable flag":"no flag";
    const stops=unique(exact(panel,"Stop").map(n=>n.closest("button,[role=button]")).filter(Boolean));
    const stop=targetFlag&&stops.length===1&&clickable(stops[0])?stops[0]:null;
    // Only the integrated cycle after a teleport can clear a verified remote
    // flag. Local/ambiguous routes are not interrupted automatically.
    const clearStale=cycle&&Number.isFinite(flagDistance)&&flagDistance>2000&&stops.length===1&&clickable(stops[0])?stops[0]:null;
    const farmName="Ghost of the Forgotten King";
    const farmQuery=norm(farmName);
    const result={...none,map:true,panel,flag,stop,flagDistance,clearStale,search:norm(input.value)!=="bolpor"&&flag==="no flag"&&!input.readOnly?input:null,
      farmSearch:norm(input.value)!==farmQuery&&flag==="no flag"&&!input.readOnly?input:null};
    // Use the exact ordinary level-113 monster search result, never a giant, prince,
    // map pixel, or cursor coordinate. A distance is evidence of proximity only.
    const farmNames=exact(panel,farmName);
    if(norm(input.value)===farmQuery&&farmNames.length===1){
      const row=ascend(farmNames[0],n=>panel.contains(n)&&n!==panel&&/^ghost of the forgotten king\s*lv\.\s*113\s+monster,\s*\d+(?:\.\d+)?\s*m$/.test(norm(n.textContent)));
      if(row){
        const distance=Number(norm(row.textContent).match(/monster,\s*(\d+(?:\.\d+)?)\s*m$/)[1]);
        if(Number.isFinite(distance)&&distance>=0){
          result.farmDistance=distance;
          result.farmNearby=distance<=5&&flag==="no flag";
          result.farmRoute=distance>5&&flag==="no flag"&&(!farmRouteAttempt||cycle)&&clickable(farmNames[0])?farmNames[0]:null;
        }
      }
    }
    if(norm(input.value)!=="bolpor")return result;
    const names=exact(panel,"Bolpor");
    if(names.length!==1)return result;
    const name=names[0];
    const row=ascend(name,n=>panel.contains(n)&&n!==panel&&/^bolpor\s*shop,\s*\d+(?:\.\d+)?\s*m$/.test(norm(n.textContent)));
    if(!row)return result;
    const d=norm(row.textContent).match(/shop,\s*(\d+(?:\.\d+)?)\s*m$/);
    const distance=Number(d[1]);
    if(!Number.isFinite(distance)||distance>200)return {...result,distance};
    return {...result,distance,nearby:distance<=5,route:distance>5&&flag==="no flag"&&clickable(name)?name:null};
  }
  function merchantControls(visibleLabels,unsafe){
    const none={trade:null,dialog:false,shop:false,inventory:false,shopPanel:null,inventoryPanel:null};
    const has=x=>visibleLabels.includes(x);
    if(has("World Map")||(has("Teleport")&&has("Travel")))return none;
    const result={...none};
    if(has("Shop")&&has("Bolpor")){
      const panels=unique(exact(document,"Shop").map(n=>ascend(n,p=>["Bolpor","Buy","Buyback","Quick sell"].every(label=>exact(p,label).length===1))).filter(Boolean));
      result.shop=panels.length===1;result.shopPanel=result.shop?panels[0]:null;
    }
    if(has("Inventory")&&has("Sell junk")){
      const panels=unique(exact(document,"Inventory").map(n=>ascend(n,p=>["Sell junk","Sort","Lock","Junk"].every(label=>exact(p,label).length===1))).filter(Boolean));
      result.inventory=panels.length===1;result.inventoryPanel=result.inventory?panels[0]:null;
    }
    if(!has("Bolpor")||!has("Trade")||has("Shop")||has("Inventory"))return result;
    const tradeButtons=unique(exact(document,"Trade").map(n=>n.closest("button,[role=button]")).filter(Boolean));
    if(tradeButtons.length!==1)return result;
    const trade=tradeButtons[0];
    const panel=ascend(trade,n=>exact(n,"Bolpor").length===2&&exact(n,"Trade").length===1&&exact(n,"Introduction").length===1&&exact(n,"Goodbye").length===1);
    if(!panel)return result;
    result.dialog=true;
    result.trade=!unsafe&&clickable(trade)?trade:null;
    return result;
  }
  function readings(root,pattern,convert){
    const matches=[root,...root.querySelectorAll("span,div,p,strong,small,label,button,b")].filter(n=>visible(n)).map(n=>norm(n.textContent).match(pattern)).filter(Boolean).map(convert);
    return [...new Set(matches.map(x=>JSON.stringify(x)))].map(x=>JSON.parse(x));
  }
  function oneReading(root,pattern,convert){
    const values=readings(root,pattern,convert);
    return values.length===1?values[0]:null;
  }
  // The shop contains many unrelated item prices. Only the labelled wallet region
  // may supply the shop balance; never use item prices or copy the inventory value.
  function shopWallet(shop){
    const names=exact(shop,"Your Penya");
    if(names.length!==1)return null;
    const match=/^(?:your penya\s*)?((?:\d{1,3}(?:,\d{3})+|\d+))\s*penya$/;
    for(let n=names[0].parentElement;n&&n!==shop&&shop.contains(n);n=n.parentElement){
      const candidates=readings(n,match,m=>num(m[1]));
      if(candidates.length)return candidates.length===1?candidates[0]:null;
    }
    return null;
  }
  const num=x=>Number(x.replaceAll(",",""));
  function inventorySlots(inv){
    if(!inv||exact(inv,"Zephyron").length!==1)return null;
    const slots=oneReading(inv,/^(\d+)\s*\/\s*(\d+)\s*slots\s*\(\s*(\d+)\s*locked\s*\)$/,m=>({occupied:Number(m[1]),capacity:Number(m[2]),locked:Number(m[3])}));
    if(!slots||!Object.values(slots).every(Number.isSafeInteger)||slots.capacity<1||slots.locked<0||slots.occupied<0||slots.occupied>slots.capacity||slots.locked>slots.capacity)return null;
    return slots;
  }
  function saleControls(merchant,unsafe,visibleLabels,cycle=false){
    const none={button:null,stats:null,reason:"Bolpor shop and Zephyron inventory must be verified."};
    if(!merchant.shop||!merchant.inventory)return none;
    const inv=merchant.inventoryPanel,shop=merchant.shopPanel;
    if(exact(inv,"Zephyron").length!==1)return {...none,reason:"Inventory character identity not verified."};
    const money=/^((?:\d{1,3}(?:,\d{3})+|\d+))\s*penya$/;
    const penya=oneReading(inv,money,m=>num(m[1])),shopPenya=shopWallet(shop);
    const slots=inventorySlots(inv);
    if(penya===null||shopPenya!==penya||!Number.isSafeInteger(penya)||penya<0||!slots||!Object.values(slots).every(Number.isSafeInteger)||slots.capacity<1||slots.locked<0||slots.occupied<0||slots.occupied>slots.capacity||slots.locked>slots.capacity)return {...none,reason:"Sale disabled. Inventory Penya: "+(penya==null?"unreadable":penya.toLocaleString("en-US"))+"; shop Your Penya: "+(shopPenya==null?"unreadable":shopPenya.toLocaleString("en-US"))+"; slots: "+(slots==null?"unreadable":slots.occupied+"/"+slots.capacity+" ("+slots.locked+" locked)")+". Both balances must match and slots must be valid."};
    const stats={...slots,penya};
    const buttons=unique(exact(inv,"Sell junk").map(n=>n.closest("button,[role=button]")).filter(n=>n&&inv.contains(n)));
    const canClick=!unsafe&&(!saleAttempt||cycle)&&!visibleLabels.includes("Trade")&&buttons.length===1&&slots.occupied===slots.capacity&&clickable(buttons[0]);
    return {stats,button:canClick?buttons[0]:null,reason:saleAttempt?"One sale attempt already recorded; no retry.":slots.occupied!==slots.capacity?"Inventory is not full. Selling disabled.":canClick?"Full inventory and Sell junk verified; review marked items first.":"Sell junk button unavailable or unsafe."};
  }
  function saleReport(stats){
    if(!saleAttempt)return null;
    const before=saleAttempt.before;
    if(!stats)return {before,status:"unverified"};
    const slotsRemoved=before.occupied-stats.occupied,penyaGained=stats.penya-before.penya;
    const consistent=slotsRemoved>0&&penyaGained>0&&stats.capacity===before.capacity&&stats.locked===before.locked;
    return {before,after:stats,slotsRemoved,penyaGained,status:consistent?"consistent":slotsRemoved===0&&penyaGained===0?"unchanged":"unverified"};
  }
  function huntControls(unsafe,otherDialog,cycle=false){
    const none={panel:false,status:"unverified",start:null};
    // Distinguish the game panel from the bottom HUD START / STOP and shortcut tooltip.
    const titles=exact(document,"Auto Hunt");
    const panels=unique(titles.map(title=>ascend(title,n=>
      ["Hunt","Support","Combat","Targets","Supplies"].every(label=>exact(n,label).length===1)
      ||["Combat","Targets","Supplies","Hunting centre"].every(label=>exact(n,label).length===1)
    )).filter(Boolean));
    if(panels.length!==1)return {...none,panel:panels.length>0};
    const panel=panels[0];
    const buttonFor=label=>unique(exact(panel,label).map(n=>n.closest("button,[role=button]")).filter(n=>n&&panel.contains(n)));
    const start=buttonFor("Start"),pause=buttonFor("Pause"),stop=buttonFor("Stop");
    const stopped=exact(panel,"Stopped"),prompt=exact(panel,"Start hunts around where you stand.");
    if(stopped.length===1&&prompt.length===1&&start.length===1&&!pause.length&&!stop.length){
      const statusBox=ascend(start[0],n=>panel.contains(n)&&n!==panel&&n.contains(stopped[0])&&n.contains(prompt[0]));
      if(statusBox)return {panel:true,root:panel,status:"stopped",start:!unsafe&&!otherDialog&&(!huntStartAttempt||cycle)&&clickable(start[0])?start[0]:null};
    }
    const fighting=exact(panel,"Fighting Ghost of the Forgotten King");
    if(!stopped.length&&!start.length&&pause.length===1&&stop.length===1){
      return {panel:true,root:panel,status:fighting.length===1?"fighting ghost king":"running or paused",start:null,stop:!unsafe&&!otherDialog&&clickable(stop[0])?stop[0]:null};
    }
    return {...none,panel:true,root:panel};
  }
  function state(){
    if(!permitted()||!isZephyron())throw Error("Only the Zephyron game tab is allowed.");
    if(document.visibilityState!=="visible")throw Error("Keep Zephyron foregrounded for this supervised check.");
    const active=document.activeElement;
    const unsafe=active?.matches("input,textarea,select,[contenteditable]")||active?.isContentEditable||active?.tagName==="IFRAME";
    const canvas=!!document.querySelector("canvas"),visibleLabels=labels();
    const has=x=>visibleLabels.includes(x);
    const dialogOpen=has("World Map")||(has("Teleport")&&(has("Towns")||has("Travel")))||(has("Inventory")&&has("Sell junk"))||has("Shop")||has("Trade");
    const controls=canvas&&!unsafe?teleportControls(visibleLabels):{select:null,travel:null,detailVerified:false};
    const nav=canvas?navigationControls(visibleLabels,active):{search:null,route:null,stop:null,distance:null,flag:"unverified",nearby:false,map:false};
    const merchant=canvas?merchantControls(visibleLabels,unsafe):{trade:null,dialog:false,shop:false,inventory:false};
    const sale=canvas?saleControls(merchant,unsafe,visibleLabels):{button:null,stats:null,reason:"No game canvas"};
    const hunt=canvas?huntControls(unsafe,dialogOpen):{panel:false,status:"unverified",start:null};
    const ready=canvas&&!unsafe&&!dialogOpen&&!hunt.panel;
    const npcDom=npcElementProbe(ready);
    return {nonce,canvas,viewport:{width:innerWidth,height:innerHeight},focused:typeof document.hasFocus==="function"?document.hasFocus():true,labels:visibleLabels,ready,npcDomStatus:npcDom.status,npcDomCount:npcDom.count,canNpcDom:!!npcDom.target&&!npcAttempt,canCaptureNpc:ready&&!npcAttempt,npcAttempt,huntPanel:hunt.panel,huntStatus:hunt.status,canOpenHunt:ready,canStartHunt:!!hunt.start,huntStartAttempt,canReturnAzria:ready&&!returnAttempt,returnAttempt,canOpenMap:ready,canSelect:!!controls.select,canTravel:!!controls.travel,destinationVerified:controls.detailVerified,canSearch:!!nav.search,canRoute:!!nav.route,canStopRoute:!!nav.stop,map:nav.map,canFarmSearch:!!nav.farmSearch,canFarmRoute:!!nav.farmRoute,farmDistance:nav.farmDistance??null,farmNearby:!!nav.farmNearby,farmRouteAttempt,distance:nav.distance,flag:nav.flag,nearby:nav.nearby,canTrade:!!merchant.trade,bolporDialog:merchant.dialog,bolporShop:merchant.shop,inventoryVerified:merchant.inventory,canSell:!!sale.button,saleStats:sale.stats,saleReason:sale.reason,saleReport:saleReport(sale.stats)};
  }
  // Map distance proves proximity, not a rendered NPC location. This is one
  // estimated scene click, never a scan, and is consumed before dispatch.
  function closeForArrival(nav,scope){
    arrivalProof=null;
    if(!nav.map||!Number.isFinite(nav.distance)||nav.distance<0||nav.distance>3||nav.flag!=="no flag")throw Error("Exact Bolpor shop must be within 3 m with no route flag.");
    const close=closeControl(nav.panel);
    if(!close||!clickable(close))throw Error("World Map Close control not verified.");
    arrivalProof={scope,width:innerWidth,height:innerHeight,at:Date.now()};
    close.click();
  }
  function clickAfterArrival(scope,probe,expires,match=null){
    const proof=arrivalProof;arrivalProof=null;
    if(!proof||proof.scope!==scope||Date.now()-proof.at>(match?45000:20000)||Date.now()>expires||!probe.ready||proof.width!==innerWidth||proof.height!==innerHeight)throw Error("Fresh map arrival or clear unchanged scene not verified. No click sent.");
    if(match&&(!probe.focused||!Number.isFinite(match.x)||!Number.isFinite(match.y)||match.x<.25||match.x>.75||match.y<.25||match.y>.78||match.width!==innerWidth||match.height!==innerHeight||!Number.isFinite(match.confidence)||match.confidence<85))throw Error("OCR target or focused viewport not verified.");
    const x=innerWidth*(match?match.x:.539),y=innerHeight*(match?match.y:.49),canvas=document.querySelector("canvas");
    if(!canvas||document.elementFromPoint(x,y)!==canvas)throw Error("Estimated NPC point is not on unobstructed game canvas.");
    canvasClick(canvas,x,y);
  }
  function canvasClick(target,x,y){
    const common={bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,view:window};
    // Standard pointer/mouse event sequence. Not trusted input, no browser debugger.
    target.dispatchEvent(new PointerEvent("pointerdown",{...common,pointerId:1,pointerType:"mouse",isPrimary:true,buttons:1}));
    target.dispatchEvent(new MouseEvent("mousedown",{...common,buttons:1}));
    target.dispatchEvent(new PointerEvent("pointerup",{...common,pointerId:1,pointerType:"mouse",isPrimary:true,buttons:0}));
    target.dispatchEvent(new MouseEvent("mouseup",{...common,buttons:0}));
    target.dispatchEvent(new MouseEvent("click",{...common,buttons:0,detail:1}));
  }
  function closeControl(root,extraLabels=[]){
    if(!root)return null;
    const nodes=[...root.querySelectorAll("button,[role=button]")].filter(n=>["BUTTON"].includes(n.tagName)||n.getAttribute("role")==="button");
    const buttons=unique(nodes.filter(n=>[n.getAttribute("aria-label"),n.getAttribute("title"),n.textContent].some(v=>["close","×","✕","✖","x",...extraLabels].includes(norm(v)))&&clickable(n)));
    return buttons.length===1?buttons[0]:null;
  }
  function inventoryCloseControl(root){
    // Key 7 opens the inventory but is not a toggle. Use only the actual
    // uniquely identified Close affordance within the verified inventory.
    return closeControl(root,["close inventory","close window","close (esc)"]);
  }
  function cycleInspect(){
    const probe=state(),active=document.activeElement,has=x=>probe.labels.includes(x);
    const unsafe=active?.matches("input,textarea,select,[contenteditable]")||active?.isContentEditable||active?.tagName==="IFRAME";
    const other=has("World Map")||has("Shop")||has("Trade")||(has("Inventory")&&has("Sell junk"))||(has("Teleport")&&(has("Towns")||has("Travel")));
    const nav=navigationControls(probe.labels,active,true),merchant=merchantControls(probe.labels,unsafe);
    const hunt=huntControls(unsafe,other,true),sale=saleControls(merchant,unsafe,probe.labels,true);
    const slots=inventorySlots(merchant.inventoryPanel);
    return {probe:{...probe,unsafe,slots,canStopHunt:!!hunt.stop,canStartHunt:!!hunt.start,canCloseHunt:!!closeControl(hunt.root),canCloseShop:!!closeControl(merchant.shopPanel),canCloseInventory:!!inventoryCloseControl(merchant.inventoryPanel),canCloseMap:!!closeControl(nav.panel),flagDistance:nav.flagDistance,canClearStaleRoute:!!nav.clearStale,canFarmRoute:!!nav.farmRoute,canSell:!!sale.button,saleStats:sale.stats,saleReport:saleReport(sale.stats),viewport:{width:innerWidth,height:innerHeight}},nav,merchant,hunt,sale};
  }
  async function cycleCommand(m){
    if(m.nonce!==nonce||!Number.isFinite(m.expires)||Date.now()>m.expires)throw Error("Cycle authorization expired or game page changed.");
    const {cycle,run}=await chrome.storage.session.get(["cycle","run"]);
    if(!cycle||cycle.token!==m.token||cycle.cancelled||Date.now()>m.expires||run)throw Error("Cycle stopped or buff scheduler still active.");
    if(cycleToken!==cycle.token){cycleToken=cycle.token;cycleActions=new Set();arrivalProof=null;}
    const {probe:p,nav,merchant,hunt,sale}=cycleInspect();
    if(m.type==="cycleProbe")return {ok:true,probe:p};
    const a=m.action;
    if(cycle.pending!==a||cycleActions.has(a)||!p.canvas||Date.now()>m.expires)throw Error("Cycle action not authorized or already attempted.");
    if(p.unsafe&&!nav.map)throw Error("Text field active. Cycle action stopped.");
    let target=null,key=null,code=null,search=null;
    const clean=()=>{if(!p.ready)throw Error("A game dialog or text field is open.");};
    const choose=(t)=>{if(!t||!clickable(t))throw Error("Required visible control not verified: "+a);target=t;};
    switch(a){
      case "closeFullInventory": if(!p.slots||p.slots.occupied!==p.slots.capacity||p.unsafe||p.bolporShop||p.huntPanel||p.map)throw Error("Full inventory not verified.");choose(inventoryCloseControl(merchant.inventoryPanel));break;
      case "openHuntBefore":case "openHuntAfter":clean();key="6";break;
      case "stopHunt":choose(hunt.stop);break;
      case "closeHuntBefore":if(hunt.status!=="stopped"||p.unsafe)throw Error("Auto Hunt not confirmed stopped.");choose(closeControl(hunt.root));break;
      case "openTeleport":clean();key="4";break;
      case "selectDarkon":if(!p.canSelect)throw Error("Darkon selection not verified.");choose(teleportControls(p.labels).select);break;
      case "travelDarkon":if(!p.canTravel)throw Error("Free Darkon travel not verified.");choose(teleportControls(p.labels).travel);break;
      case "openTownMap":case "openFarmMap":clean();key="m";code="KeyM";break;
      case "clearTownRoute":case "clearFarmRoute":if(!nav.clearStale||!(nav.flagDistance>2000))throw Error("Remote stale route no longer verified.");choose(nav.clearStale);break;
      case "searchBolpor":choose(nav.search);search="Bolpor";break;
      case "routeBolpor":choose(nav.route);break;
      case "closeTownMap":if(cycle.monitor?.useArrival||cycle.monitor?.useHybrid){cycleActions.add(a);closeForArrival(nav,cycle.token);return {ok:true};}if(!nav.nearby||nav.flag!=="no flag")throw Error("Bolpor arrival not verified.");choose(closeControl(nav.panel));break;
      case "interactBolporHybrid":{
        if(!cycle.monitor?.useHybrid)throw Error("Hybrid mode not selected.");
        cycleActions.add(a);clickAfterArrival(cycle.token,p,m.expires,m);return {ok:true};
      }
      case "interactBolporArrival":{
        if(!cycle.monitor?.useArrival)throw Error("Arrival mode not selected.");
        cycleActions.add(a);clickAfterArrival(cycle.token,p,m.expires);return {ok:true};
      }
      case "interactBolpor":{
        clean();
        if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||m.x<=0||m.x>=1||m.y<=0||m.y>=1||m.width!==innerWidth||m.height!==innerHeight)throw Error("NPC location or viewport invalid.");
        const x=innerWidth*m.x,y=innerHeight*m.y,canvas=document.querySelector("canvas");
        if(!canvas||document.elementFromPoint(x,y)!==canvas)throw Error("NPC match not on unobstructed game canvas.");
        cycleActions.add(a);canvasClick(canvas,x,y);return {ok:true};
      }
      case "openTrade":if(!p.canTrade||!p.bolporDialog)throw Error("Bolpor Trade not verified.");choose(merchant.trade);break;
      case "sellJunk":
        if(!p.canSell||!sale.stats||p.unsafe||JSON.stringify(sale.stats)!==JSON.stringify(m.baseline)||sale.stats.occupied!==sale.stats.capacity)throw Error("Full inventory and matching sale totals no longer verified.");
        choose(sale.button);saleAttempt={before:sale.stats};break;
      case "closeShop":if(p.saleReport?.status!=="consistent"||p.unsafe)throw Error("Sale not verified.");choose(closeControl(merchant.shopPanel));break;
      case "closeSoldInventory":if(!p.slots||p.slots.occupied>=p.slots.capacity||p.unsafe||p.bolporShop||p.huntPanel||p.map)throw Error("Inventory not verified after sale.");choose(inventoryCloseControl(merchant.inventoryPanel));break;
      case "returnAzria":clean();key="5";break;
      case "searchFarm":choose(nav.farmSearch);search="Ghost of the Forgotten King";break;
      case "routeFarm":if(nav.farmDistance>2000)throw Error("Azria proximity not verified.");choose(nav.farmRoute);break;
      case "closeFarmMap":if(!nav.farmNearby)throw Error("Farm arrival not verified.");choose(closeControl(nav.panel));break;
      case "startHunt":if(hunt.status!=="stopped")throw Error("Auto Hunt already active or unverified.");choose(hunt.start);break;
      case "closeHuntAfter":if(hunt.status!=="fighting ghost king"||p.unsafe)throw Error("Correct Auto Hunt target not verified.");choose(closeControl(hunt.root));break;
      default:throw Error("Unknown cycle action.");
    }
    if(Date.now()>m.expires)throw Error("Cycle action expired.");
    cycleActions.add(a);
    if(key){const canvas=document.querySelector("canvas");if(!canvas)throw Error("Game canvas missing.");for(const type of ["keydown","keyup"])canvas.dispatchEvent(new KeyboardEvent(type,{key,code:code||"Digit"+key,bubbles:true,cancelable:true}));}
    else if(search){const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")?.set;if(!setter)throw Error("Map search unavailable.");setter.call(target,search);target.dispatchEvent(new Event("input",{bubbles:true}));}
    else target.click();
    return {ok:true};
  }
  async function inventoryMonitor(m){
    const probe=state();
    if(m.type==="monitorProbe")return {ok:true,nonce,canvas:probe.canvas};
    if(m.nonce!==nonce||!Number.isFinite(m.expires)||Date.now()>m.expires)throw Error("Inventory check expired or game page changed.");
    const {monitor}=await chrome.storage.session.get("monitor");
    if(!monitor||monitor.token!==m.token||Date.now()>m.expires)throw Error("Inventory monitor stopped.");
    const live=state(),has=x=>live.labels.includes(x);
    const active=document.activeElement;
    const unsafe=active?.matches("input,textarea,select,[contenteditable]")||active?.isContentEditable||active?.tagName==="IFRAME";
    if(!live.canvas||unsafe||live.huntPanel||has("World Map")||has("Shop")||has("Trade")||(has("Teleport")&&(has("Towns")||has("Travel"))))throw Error("Close game menus and chat before checking inventory.");
    const inv=merchantControls(live.labels,unsafe);
    const slots=inventorySlots(inv.inventoryPanel);
    // The assigned key-7 hotbar shortcut itself exposes an "Inventory" label.
    // That label alone is not an open inventory panel. Real panel controls or a
    // structurally identified inventory must still block toggling unreadable UI.
    const inventoryAppearsOpen=inv.inventory||has("Sell junk")||(has("Inventory")&&["Sort","Lock","Junk"].some(has));
    const press7=()=>{
      const target=document.querySelector("canvas");
      if(!target||Date.now()>m.expires)throw Error("Inventory shortcut unavailable.");
      for(const type of ["keydown","keyup"])target.dispatchEvent(new KeyboardEvent(type,{key:"7",code:"Digit7",bubbles:true,cancelable:true}));
    };
    if(m.type==="monitorOpen"){
      if(slots)return {ok:true,opened:false,slots};
      if(inventoryAppearsOpen)throw Error("Inventory panel detected but totals or character identity are unreadable.");
      if(!live.ready)throw Error("Game screen is not clear for opening inventory.");
      monitorOpened=m.token;press7();return {ok:true,opened:true};
    }
    if(m.type==="monitorRead"){
      if(!slots)throw Error("Inventory totals or character identity not verified.");
      return {ok:true,slots};
    }
    if(m.type==="monitorClose"){
      if(monitorOpened!==m.token||!slots)throw Error("Only the monitor-opened verified inventory may be closed.");
      if(slots.occupied===slots.capacity)return {ok:true,full:true,slots};
      const close=inventoryCloseControl(inv.inventoryPanel);
      if(!close||!clickable(close))throw Error("Inventory Close button not verified. Close inventory manually; no shortcut repeated.");
      if(Date.now()>m.expires)throw Error("Inventory close check expired.");
      monitorOpened=null;close.click();return {ok:true,slots};
    }
    if(m.type==="monitorVerifyClosed"){
      if(!live.ready||inventoryAppearsOpen)throw Error("Inventory did not close; close it manually.");
      return {ok:true};
    }
    throw Error("Unknown monitor action.");
  }
  chrome.runtime.onMessage.addListener((m,sender,respond)=>{
    if(sender.id===chrome.runtime.id&&["cycleProbe","cycleAction"].includes(m.type)){cycleCommand(m).then(respond,e=>respond({ok:false,error:e.message}));return true;}
    if(sender.id===chrome.runtime.id&&["monitorProbe","monitorOpen","monitorRead","monitorClose","monitorVerifyClosed"].includes(m.type)){
      inventoryMonitor(m).then(respond,e=>respond({ok:false,error:e.message}));return true;
    }
    if(sender.id!==chrome.runtime.id||!["pilotInspect","pilotMenu","pilotSelectTown","pilotTravel","pilotMap","pilotSearchBolpor","pilotRouteBolpor","pilotStopRoute","pilotTradeBolpor","pilotSellJunk","pilotReturnAzria","pilotSearchFarm","pilotRouteFarm","pilotOpenHunt","pilotStartHunt","pilotCaptureNpc","pilotClickNpc","pilotNpcDom","pilotArrivalClose","pilotArrivalClick","pilotHybridClick"].includes(m.type))return;
    (async()=>{
      if(m.type==="pilotArrivalClick"||m.type==="pilotHybridClick"){
        const {run,monitor,cycle}=await chrome.storage.session.get(["run","monitor","cycle"]);
        if(run||monitor||cycle||npcAttempt||m.nonce!==nonce||m.npcConfirmed!==true||!Number.isFinite(m.expires))throw Error("Arrival test no longer authorized.");
        const probe=state();
        npcAttempt=true;
        clickAfterArrival("supervised",probe,m.expires,m.type==="pilotHybridClick"?m:null);
        return {ok:true};
      }
      if(m.type==="pilotClickNpc"){
        const capture=npcCapture;npcCapture=null;
        if(!capture||m.captureToken!==capture.token||Date.now()>capture.deadline||!Number.isFinite(m.expires)||Date.now()>m.expires||m.npcConfirmed!==true)throw Error("Capture expired or not confirmed. No click sent.");
        const {run}=await chrome.storage.session.get("run");
        const probe=state();
        if(run||!probe.ready||npcAttempt||innerWidth!==capture.width||innerHeight!==capture.height||Date.now()>capture.deadline||Date.now()>m.expires)throw Error("Game state or viewport changed. No click sent.");
        if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||m.x<=0||m.x>=1||m.y<=0||m.y>=1)throw Error("Select a point inside the captured game view.");
        const x=innerWidth*m.x,y=innerHeight*m.y;
        const target=document.elementFromPoint(x,y),canvas=document.querySelector("canvas");
        if(!canvas||target!==canvas)throw Error("Selected point is not on the unobstructed game canvas. No click sent.");
        npcAttempt=true;
        canvasClick(target,x,y);
        return {ok:true,probe:{...probe,ready:false,canCaptureNpc:false,npcAttempt:true}};
      }
      if(m.type==="pilotInspect"){
        npcCapture=null;
        const probe=state();authorized=new Set();
        if(probe.ready)authorized.add("pilotMenu");
        if(probe.canSelect)authorized.add("pilotSelectTown");
        if(probe.canTravel)authorized.add("pilotTravel");
        if(probe.canOpenMap)authorized.add("pilotMap");
        if(probe.canSearch)authorized.add("pilotSearchBolpor");
        if(probe.canRoute)authorized.add("pilotRouteBolpor");
        if(probe.canStopRoute)authorized.add("pilotStopRoute");
        if(probe.canTrade)authorized.add("pilotTradeBolpor");
        inspectedSale=probe.canSell?probe.saleStats:null;
        if(probe.canSell)authorized.add("pilotSellJunk");
        if(probe.canReturnAzria)authorized.add("pilotReturnAzria");
        if(probe.canFarmSearch)authorized.add("pilotSearchFarm");
        if(probe.canFarmRoute)authorized.add("pilotRouteFarm");
        if(probe.canOpenHunt)authorized.add("pilotOpenHunt");
        if(probe.canStartHunt)authorized.add("pilotStartHunt");
        if(probe.canCaptureNpc)authorized.add("pilotCaptureNpc");
        if(probe.map&&Number.isFinite(probe.distance)&&probe.distance<=3&&probe.flag==="no flag"&&!npcAttempt)authorized.add("pilotArrivalClose");
        inspectedNpcElement=probe.canNpcDom?npcElementProbe(probe.ready).target:null;
        if(inspectedNpcElement)authorized.add("pilotNpcDom");
        inspectedAt=authorized.size?Date.now():0;return {ok:true,probe};
      }
      if(m.nonce!==nonce||!authorized.has(m.type)||!inspectedAt||!Number.isFinite(m.expires)||Date.now()-inspectedAt>30000||Date.now()>m.expires)throw Error("Inspect Zephyron again before the 30-second check expires.");
      const baseline=inspectedSale,previousNpc=inspectedNpcElement;inspectedSale=null;inspectedNpcElement=null;inspectedAt=0;authorized.clear();
      const {run}=await chrome.storage.session.get("run");
      if(run)throw Error("Stop buffs before testing.");
      const probe=state();
      if(Date.now()>m.expires)throw Error("Check expired.");
      if(m.type==="pilotArrivalClose"){
        const {monitor,cycle}=await chrome.storage.session.get(["monitor","cycle"]);
        if(monitor||cycle||npcAttempt||m.npcConfirmed!==true)throw Error("Stop automation and confirm NPC conditions.");
        closeForArrival(navigationControls(probe.labels,document.activeElement),"supervised");
        return {ok:true};
      }else if(m.type==="pilotNpcDom"){
        const {monitor,cycle}=await chrome.storage.session.get(["monitor","cycle"]);
        const live=npcElementProbe(probe.ready).target;
        if(monitor||cycle||m.npcConfirmed!==true||!probe.canNpcDom||!previousNpc||live!==previousNpc||Date.now()>m.expires)throw Error("Bolpor element changed or conditions not confirmed. No click sent.");
        npcAttempt=true;
        live.click();
        return {ok:true,probe:{...state(),canNpcDom:false},npcDomClicked:true};
      }else if(m.type==="pilotCaptureNpc"){
        if(m.npcConfirmed!==true||!probe.canCaptureNpc)throw Error("Confirm Zephyron is beside Bolpor, stationary, with Auto Hunt and Auto Sell off.");
        npcCapture={token:crypto.randomUUID(),deadline:Date.now()+20000,width:innerWidth,height:innerHeight};
        return {ok:true,probe,capture:npcCapture};
      }else if(m.type==="pilotReturnAzria"){
        if(m.azriaConfirmed!==true)throw Error("Confirm key 5 is bound to Azria and you accept any teleport cost.");
        if(!probe.canReturnAzria||returnAttempt)throw Error("Return is not safe or was already attempted. No key sent.");
        const target=document.querySelector("canvas");
        if(!target||Date.now()>m.expires)throw Error("Game canvas unavailable or check expired.");
        returnAttempt=true;
        for(const type of ["keydown","keyup"])target.dispatchEvent(new KeyboardEvent(type,{key:"5",code:"Digit5",bubbles:true,cancelable:true}));
      }else if(m.type==="pilotOpenHunt"){
        if(m.huntConfirmed!==true)throw Error("Confirm arrival at the farming spot, on foot, and Auto Hunt settings.");
        if(!probe.canOpenHunt)throw Error("Close all dialogs and text fields before opening Auto Hunt.");
        const target=document.querySelector("canvas");
        if(!target||Date.now()>m.expires)throw Error("Game canvas unavailable or check expired.");
        for(const type of ["keydown","keyup"])target.dispatchEvent(new KeyboardEvent(type,{key:"6",code:"Digit6",bubbles:true,cancelable:true}));
      }else if(m.type==="pilotStartHunt"){
        if(m.huntConfirmed!==true)throw Error("Confirm arrival at the farming spot and the level 113 settings.");
        const live=huntControls(!probe.canStartHunt,!probe.canStartHunt);
        if(!probe.canStartHunt||huntStartAttempt||!live.start||!clickable(live.start)||Date.now()>m.expires)throw Error("Stopped Auto Hunt panel or Start control not verified. No click sent.");
        huntStartAttempt=true;
        live.start.click();
      }else if(m.type==="pilotMenu"||m.type==="pilotMap"){
        if(!probe.ready)throw Error("Close game dialogs and text fields before testing.");
        const target=document.querySelector("canvas");
        const key=m.type==="pilotMap"?"m":"4",code=m.type==="pilotMap"?"KeyM":"Digit4";
        for(const type of ["keydown","keyup"])target.dispatchEvent(new KeyboardEvent(type,{key,code,bubbles:true,cancelable:true}));
      }else if(m.type==="pilotSellJunk"){
        if(m.autoSellOff!==true||m.junkReviewed!==true)throw Error("Confirm Auto Sell is off and all marked junk may be sold.");
        const live=saleControls(merchantControls(probe.labels,!probe.canSell),!probe.canSell,probe.labels);
        if(saleAttempt||!probe.canSell||!baseline||!live.stats||JSON.stringify(live.stats)!==JSON.stringify(baseline)||!live.button||!clickable(live.button)||Date.now()>m.expires)throw Error("Shop, inventory or balances changed; no sell click sent. Inspect again.");
        saleAttempt={before:live.stats}; // Record before dispatch; never repeat, even if response is lost.
        live.button.click();
      }else if(m.type==="pilotTradeBolpor"){
        if(m.autoSellOff!==true)throw Error("Confirm built-in Auto Sell is off before opening the shop.");
        const live=merchantControls(probe.labels,!probe.canTrade);
        if(!probe.canTrade||!live.trade||!clickable(live.trade)||Date.now()>m.expires)throw Error("Bolpor dialogue changed or Trade is not verified. No click sent.");
        live.trade.click();
      }else if(["pilotSearchFarm","pilotRouteFarm"].includes(m.type)){
        if(m.farmConfirmed!==true)throw Error("Confirm Azria arrival, on foot, and Auto Hunt stopped.");
        const nav=navigationControls(probe.labels,document.activeElement);
        const target=m.type==="pilotSearchFarm"?nav.farmSearch:nav.farmRoute;
        if(!target||!clickable(target)||Date.now()>m.expires)throw Error("Farm map control or exact level-113 result changed. No action sent.");
        if(m.type==="pilotSearchFarm"){
          const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")?.set;
          if(!setter)throw Error("Search input unavailable.");
          setter.call(target,"Ghost of the Forgotten King");
          target.dispatchEvent(new Event("input",{bubbles:true}));
        }else{
          if(farmRouteAttempt)throw Error("Farm route already attempted; no retry.");
          farmRouteAttempt=true;
          target.click();
        }
      }else if(["pilotSearchBolpor","pilotRouteBolpor","pilotStopRoute"].includes(m.type)){
        const nav=navigationControls(probe.labels,document.activeElement);
        const target=m.type==="pilotSearchBolpor"?nav.search:m.type==="pilotRouteBolpor"?nav.route:nav.stop;
        if(!target||!clickable(target)||Date.now()>m.expires)throw Error("Map control or destination changed. Inspect again; no action sent.");
        if(m.type==="pilotSearchBolpor"){
          // Normal DOM input update; no access to game state or internal handlers.
          const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")?.set;
          if(!setter)throw Error("Search input unavailable.");
          setter.call(target,"Bolpor");
          target.dispatchEvent(new Event("input",{bubbles:true}));
        }else target.click();
      }else{
        if(m.type==="pilotSelectTown"&&!probe.canSelect||m.type==="pilotTravel"&&!probe.canTravel)throw Error("Destination or control changed. Inspect again; no click sent.");
        const controls=teleportControls(probe.labels);
        const target=m.type==="pilotSelectTown"?controls.select:controls.travel;
        if(!target||!clickable(target)||Date.now()>m.expires)throw Error("Control not verified. No click sent.");
        target.click(); // Ordinary DOM activation, exactly once; no coordinate fallback.
      }
      return {ok:true,probe:{...probe,ready:false,canOpenHunt:false,canStartHunt:false,huntStartAttempt,canReturnAzria:false,returnAttempt,canFarmSearch:false,canFarmRoute:false,farmRouteAttempt,canSelect:false,canTravel:false,canOpenMap:false,canSearch:false,canRoute:false,canStopRoute:false,canTrade:false,canSell:false,saleReport:saleAttempt?{before:saleAttempt.before,status:m.type==="pilotSellJunk"?"awaiting inspection":"unverified"}:null}};
    })().then(respond,e=>respond({ok:false,error:e.message}));
    return true;
  });
})();
