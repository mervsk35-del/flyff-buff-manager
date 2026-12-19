/* Ordinary DOM keyboard event experiment. No game internals or trust spoofing. */
(() => {
  const nonce = crypto.randomUUID();
  const allowed = () => location.origin === "https://echoesofmadrigal.com" &&
    (location.pathname === "/play/next" || location.pathname.startsWith("/play/next/"));
  chrome.runtime.onMessage.addListener((m, sender, respond) => {
    if (sender.id !== chrome.runtime.id || !allowed()) return;
    if (m.type === "probe") {
      respond({nonce, canvas: !!document.querySelector("canvas"), title: document.title});
      return;
    }
    if (m.type !== "press") return;
    (async () => {
      if (m.nonce !== nonce || Date.now() > m.expires || !/^[0-9]$/.test(m.key)) return {status:"expired"};
      const {run} = await chrome.storage.session.get("run");
      if (!run || run.token !== m.token || m.nonce !== nonce || Date.now() > m.expires || !allowed()) return {status:"stopped"};
      const active = document.activeElement;
      if (active?.matches("input, textarea, select, [contenteditable]") || active?.isContentEditable) {
        return {status:"skipped", reason:"Text field is active in the game tab"};
      }
      if (active?.tagName === "IFRAME") return {status:"skipped", reason:"Embedded frame: top-level test only"};
      const target = active && active !== document.body && active !== document.documentElement ? active : (document.querySelector("canvas") || document.body || document);
      const event = type => new KeyboardEvent(type,{key:m.key,code:"Digit"+m.key,bubbles:true,cancelable:true});
      target.dispatchEvent(event("keydown"));
      target.dispatchEvent(event("keyup"));
      return {status:"posted", target:target.tagName || "document", trusted:false};
    })().then(respond,err=>respond({status:"error",reason:String(err.message||err)}));
    return true;
  });
})();
