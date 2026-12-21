// A low-confidence exact name is a proposal only, never an interaction.
export function proposeBolpor(blocks,frame,crop){
 const proposals=[];
 for(const b of blocks||[])for(const p of b.paragraphs||[])for(const l of p.lines||[]){
  for(const w of l.words||[]){
   const r=w.bbox;
   if(w.text?.trim().toLowerCase()!=="bolpor"||!r||![r.x0,r.y0,r.x1,r.y1,w.confidence].every(Number.isFinite)||w.confidence<35)continue;
   const x0=crop.x+r.x0/crop.scale,x1=crop.x+r.x1/crop.scale,y0=crop.y+r.y0/crop.scale,y1=crop.y+r.y1/crop.scale;
   const h=y1-y0,width=x1-x0;
   if(h<7||h>50||width<h*1.4||width>h*9||x0<frame.width*.25||x1>frame.width*.75||y0<frame.height*.25||y1>frame.height*.78)continue;
   proposals.push({x0,y0,x1,y1});
  }
 }
 if(proposals.length!==1)return {ok:false,reason:proposals.length?"Multiple possible Bolpor labels.":"No exact Bolpor name proposal in gold text."};
 const b=proposals[0],pad=Math.max(5,Math.round((b.y1-b.y0)*.55));
 return {ok:true,box:{x:Math.max(0,Math.floor(b.x0-pad)),y:Math.max(0,Math.floor(b.y0-pad)),width:Math.min(frame.width,Math.ceil(b.x1+pad))-Math.max(0,Math.floor(b.x0-pad)),height:Math.min(frame.height,Math.ceil(b.y1+pad))-Math.max(0,Math.floor(b.y0-pad))}};
}
export function goldPixel(r,g,b,refine=false){
 return refine?r>150&&g>120&&g>b*1.2&&r-g<80:r>185&&g>145&&r>=g*.95&&g>b*1.1;
}
