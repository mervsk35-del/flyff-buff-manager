export const defaults = [
  {name:"Gift Box", key:"1", minutes:5, seconds:0, delay:10, enabled:true},
  {name:"Lucky Drop", key:"2", minutes:5, seconds:0, delay:12, enabled:true},
  {name:"Linked Attack", key:"3", minutes:5, seconds:0, delay:15, enabled:true}
];
export function allowed(url) {
  try {
    const u = new URL(url);
    return u.origin === "https://echoesofmadrigal.com" &&
      (u.pathname === "/play/next" || u.pathname.startsWith("/play/next/"));
  } catch { return false; }
}
export function validate(rows) {
  if (!Array.isArray(rows) || rows.length !== 3) throw Error("Configure three buff slots.");
  const result = rows.map(r => {
    if (typeof r.name !== "string" || !r.name.trim() || r.name.length > 60) throw Error("Enter a buff name (1–60 characters).");
    if (typeof r.key !== "string" || !/^[0-9]$/.test(r.key)) throw Error("Choose a number key.");
    for (const [n,max] of [[r.minutes,1440],[r.seconds,59],[r.delay,3600]]) {
      if (!Number.isInteger(n) || n < 0 || n > max) throw Error("Check duration and delay.");
    }
    if (r.minutes*60+r.seconds < 1 || r.minutes*60+r.seconds+r.delay < 30) throw Error("Each interval must be at least 30 seconds.");
    if (typeof r.enabled !== "boolean") throw Error("Invalid enabled option.");
    return {...r, name:r.name.trim(), interval:(r.minutes*60+r.seconds+r.delay)*1000};
  });
  const keys = result.filter(r=>r.enabled).map(r=>r.key);
  if (!keys.length) throw Error("Enable at least one buff.");
  if (new Set(keys).size !== keys.length) throw Error("Enabled buffs must use different keys.");
  return result;
}
export function firstDeadlines(rows, now, immediate) {
  return rows.map(r=>r.enabled ? now+(immediate?0:r.interval):null);
}
export function dueIndices(deadlines, now) {
  return deadlines.map((d,i)=>({d,i})).filter(x=>x.d!==null && x.d<=now).sort((a,b)=>a.d-b.d).map(x=>x.i);
}
