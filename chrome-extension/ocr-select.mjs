// Pure, bounded decision logic: exact standalone name, no fuzzy matches.
// Coordinates are relative to the full capture; reject edge/UI regions.
export function selectBolpor(blocks,frame,crop){
 const {width,height}=frame;
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||!crop||crop.scale<=0)return {ok:false,reason:"Invalid OCR capture."};
 const candidates=[];
 for(const b of blocks||[])for(const p of b.paragraphs||[])for(const line of p.lines||[]){
  const words=line.words||[];
  if(words.length!==1||line.text?.trim().toLowerCase()!=="bolpor")continue;
  const w=words[0],r=w.bbox;
  if(w.text?.trim().toLowerCase()!=="bolpor"||!r||![r.x0,r.x1,r.y0,r.y1,w.confidence].every(Number.isFinite)||w.confidence<85)continue;
  const box={x0:crop.x+r.x0/crop.scale,x1:crop.x+r.x1/crop.scale,y0:crop.y+r.y0/crop.scale,y1:crop.y+r.y1/crop.scale};
  const h=box.y1-box.y0,ww=box.x1-box.x0;
  if(h<7||h>50||ww<h*1.4||ww>h*9)continue;
  const x=(box.x0+box.x1)/2,y=box.y1+h*1.3;
  if(x<width*.25||x>width*.75||y<height*.25||y>height*.78)continue;
  candidates.push({x:x/width,y:y/height,confidence:w.confidence});
 }
 if(candidates.length!==1)return {ok:false,reason:candidates.length?"Multiple Bolpor labels detected.":"No unique high-confidence standalone Bolpor name found."};
 return {ok:true,...candidates[0]};
}
