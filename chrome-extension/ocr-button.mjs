// OCR has its own fresh inspection on click, so popup-local inspection state
// (which disappears when a Chrome popup closes) must not gate the button.
export function ocrBlockReason({run,cycle,monitor,pending,pilotPending,monitorPending,npcCapture,confirmed,gameAllowed}){
 if(!gameAllowed)return "Select Zephyron's game tab.";
 if(run)return "Stop the buff scheduler first.";
 if(cycle)return "Stop the integrated cycle first.";
 if(monitor)return "Stop the inventory monitor first.";
 if(pending||pilotPending||monitorPending)return "An operation is in progress.";
 if(npcCapture)return "Discard the other NPC preview first.";
 if(!confirmed)return "Confirm Zephyron is stationary beside Bolpor, with Auto Hunt and Auto Sell off.";
 return "";
}
export function ocrInspectionReason(probe){
 if(probe?.bolporDialog)return "Bolpor's dialogue is already open; no click needed.";
 if(probe?.npcAttempt)return "An NPC click was already attempted on this page. Refresh Zephyron before a new test.";
 if(!probe?.canvas)return "Game canvas is not available. Reload Zephyron.";
 if(!probe?.ready||!probe?.canCaptureNpc)return "Close game windows and chat input, then try again. Detected labels: "+(probe?.labels?.join(", ")||"none")+".";
 return "";
}
