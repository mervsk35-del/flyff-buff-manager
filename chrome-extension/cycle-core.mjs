// One-shot per step. No speculative clicks or retries; wait on observable UI state.
const action=(action,next,delay=0)=>({action,next,delay});
const next=next=>({next});
const wait=()=>({wait:true});
const halt=reason=>({halt:reason});
const pause=(reason,next)=>({pause:reason,next});
export const phaseLimit=phase=>["townArrive","farmArrive"].includes(phase)?10*60000:phase==="verifyHunt"?90000:phase==="verifySale"?30000:60000;
export function decideCycle(phase,p,arrival=false,hybrid=false){
 switch(phase){
  case "full":return p.slots&&p.slots.occupied===p.slots.capacity?(p.canCloseInventory?action("closeFullInventory","huntOpen"):pause("Full inventory verified. Close Inventory manually, then Resume.","huntOpen")):halt("Full inventory no longer verified.");
  case "huntOpen":return p.ready?action("openHuntBefore","huntStop"):wait();
  case "huntStop":return p.huntStatus==="stopped"?next("huntClose"):p.canStopHunt?action("stopHunt","huntClose"):wait();
  case "huntClose":return p.huntStatus!=="stopped"?wait():p.canCloseHunt?action("closeHuntBefore","teleportOpen"):pause("Auto Hunt stopped. Close its panel manually, then Resume.","teleportOpen");
  case "teleportOpen":return p.ready?action("openTeleport","teleportSelect"):wait();
  case "teleportSelect":return p.canTravel?next("teleportTravel"):p.canSelect?action("selectDarkon","teleportTravel"):wait();
  case "teleportTravel":return p.canTravel?action("travelDarkon","townMap",5000):wait();
  case "townMap":return p.ready?action("openTownMap","townSearch"):wait();
  case "townSearch":return p.canClearStaleRoute?action("clearTownRoute","townFlagCleared"):p.map&&p.flagDistance>2000?pause("Remote route still set. Click World Map Stop manually, then Resume.","townFlagCleared"):p.canSearch?action("searchBolpor","townRoute"):p.map&&p.distance!=null?next("townRoute"):wait();
  case "townFlagCleared":return p.map&&p.flag==="no flag"?next("townSearch"):wait();
  case "townRoute":return p.nearby&&p.flag==="no flag"?next("townClose"):p.distance>200?halt("Bolpor is not within the expected Darkon 2 proximity."):p.canRoute?action("routeBolpor","townArrive"):wait();
  case "townArrive":return p.nearby&&p.flag==="no flag"?next("townClose"):wait();
  case "townClose":if(arrival&&p.nearby&&p.flag==="no flag"&&(!(Number.isFinite(p.distance)&&p.distance<=3)||!p.canCloseMap))return pause("Arrival click needs Bolpor within 3 m and a verified map Close. Open Bolpor dialogue manually, then Resume.","arrivalRecovery");return p.nearby&&p.flag==="no flag"?(p.canCloseMap?action("closeTownMap","npc"):pause("Bolpor nearby. Close World Map manually, then Resume.","npc")):wait();
  case "npcRecovery":return p.canTrade&&p.bolporDialog&&!p.unsafe?next("trade"):p.ready?next("npc"):wait();
  case "npc":return p.ready?(arrival?action(hybrid?"interactBolporHybrid":"interactBolporArrival","arrivalVerify",3500):action("interactBolpor","trade")):wait();
  case "arrivalVerify":return p.canTrade&&p.bolporDialog&&!p.unsafe?next("trade"):pause("NPC click did not verify Bolpor dialogue. No retry or sale. Open Bolpor dialogue manually, then Resume.","arrivalRecovery");
  case "arrivalRecovery":return p.canTrade&&p.bolporDialog&&!p.unsafe?next("trade"):wait();
  case "trade":return p.canTrade&&(!arrival||p.bolporDialog)?action("openTrade","sell"):wait();
  case "sell":return p.bolporShop&&p.inventoryVerified&&p.slots&&p.slots.occupied!==p.slots.capacity?halt("Inventory is not full. Nothing sold."):p.canSell&&p.saleStats&&p.saleStats.occupied===p.saleStats.capacity?action("sellJunk","verifySale"):wait();
  case "verifySale":return p.saleReport?.status==="consistent"?{next:"shopClose",sale:p.saleReport}:wait();
  case "shopClose":return p.bolporShop?(p.canCloseShop?action("closeShop","inventoryClose"):pause("Sale verified. Close Bolpor's Shop manually, then Resume.","inventoryClose")):next("inventoryClose");
  case "inventoryClose":return p.bolporShop?wait():p.slots&&p.slots.occupied<p.slots.capacity?(p.canCloseInventory?action("closeSoldInventory","azria"):pause("Sale inventory verified. Close Inventory manually, then Resume.","azria")):p.ready?next("azria"):wait();
  case "azria":return p.ready?action("returnAzria","farmMap",5000):wait();
  case "farmMap":return p.ready?action("openFarmMap","farmSearch"):wait();
  case "farmSearch":return p.canClearStaleRoute?action("clearFarmRoute","farmFlagCleared"):p.map&&p.flagDistance>2000?pause("Remote route still set. Click World Map Stop manually, then Resume.","farmFlagCleared"):p.canFarmSearch?action("searchFarm","farmRoute"):p.map&&p.farmDistance!=null?next("farmRoute"):wait();
  case "farmFlagCleared":return p.map&&p.flag==="no flag"?next("farmSearch"):wait();
  case "farmRoute":return p.farmNearby?next("farmClose"):p.farmDistance>2000?halt("Ghost King is outside expected Azria proximity."):p.canFarmRoute?action("routeFarm","farmArrive"):wait();
  case "farmArrive":return p.farmNearby?next("farmClose"):wait();
  case "farmClose":return p.farmNearby?(p.canCloseMap?action("closeFarmMap","resumeOpen"):pause("Farm location nearby. Close World Map manually, then Resume.","resumeOpen")):wait();
  case "resumeOpen":return p.ready?action("openHuntAfter","resumeStart"):wait();
  case "resumeStart":return p.huntStatus==="stopped"&&p.canStartHunt?action("startHunt","verifyHunt"):wait();
  case "verifyHunt":return p.huntStatus==="fighting ghost king"?next("resumeClose"):wait();
  case "resumeClose":return p.huntStatus==="fighting ghost king"?(p.canCloseHunt?action("closeHuntAfter","complete"):pause("Ghost King Auto Hunt verified. Close the Auto Hunt panel manually, then Resume.","complete")):wait();
  case "complete":return p.ready?{done:true}:wait();
  default:return halt("Unknown cycle phase.");
 }
}
