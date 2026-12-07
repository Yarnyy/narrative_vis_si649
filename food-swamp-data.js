// Shared retailer loading for the ranked state and county scatterplot prototypes.
const num=v=>v==null||String(v).trim()===""?null:Number(v);
const valid=v=>Number.isFinite(v)&&v>=0;
const fips=v=>String(v??"").trim().padStart(5,"0");
async function layer(path,fields){
 const base="https://gisportal.ers.usda.gov/server/rest/services/Hosted/"+path+"/query",out=[];
 for(let offset=0;;offset+=1000){
  const params=new URLSearchParams({where:"1=1",outFields:fields,returnGeometry:"false",orderByFields:"objectid",resultOffset:String(offset),resultRecordCount:"1000",f:"json"});
  const r=await fetch(base+"?"+params,{signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error("USDA HTTP "+r.status);
  const j=await r.json();if(j.error||!Array.isArray(j.features))throw Error(j.error?.message||"Invalid USDA response");
  out.push(...j.features.map(f=>f.attributes));
  if(!j.exceededTransferLimit&&j.features.length<1000)break;
  if(!j.features.length||offset>10000)throw Error("USDA pagination failed");
 }return out;
}
export async function loadRetailers(){
 try{
  const rows=await d3.csv("data/food-swamp-2023.csv");
  const counts=new Map(rows.map(r=>[fips(r.fips),{fast:num(r.fast),convenience:num(r.convenience),grocery:num(r.grocery)}]));
  if(![...counts.values()].some(r=>valid(r.fast)&&valid(r.convenience)&&valid(r.grocery)&&r.grocery>0))throw Error("No usable local records");
  return {counts,year:2023,source:"Census CBP",snapshot:true};
 }catch(_){
  const [stores,restaurants]=await Promise.all([layer("Stores25/FeatureServer/2","geoid,groc20,convs20"),layer("Restaurants25_FastFood/FeatureServer/3","geoid,ffr20")]);
  const fast=new Map(restaurants.map(r=>[fips(r.geoid),num(r.ffr20)]));
  const counts=new Map(stores.map(r=>[fips(r.geoid),{grocery:num(r.groc20),convenience:num(r.convs20),fast:fast.get(fips(r.geoid))}]));
  return {counts,year:2020,source:"USDA Food Environment Atlas (2025 release)",snapshot:false};
 }
}
// Use complete county records only, never interpret missing/suppressed counts as zero.
// Sum counts before dividing; do not average county-level ratios.
export function aggregateStates(counts,countyReference){
 const totals=new Map(),reference=new Map(countyReference.map(r=>[fips(r.fips),r.state]));
 const fipsToState=new Map("01:AL,02:AK,04:AZ,05:AR,06:CA,08:CO,09:CT,10:DE,11:DC,12:FL,13:GA,15:HI,16:ID,17:IL,18:IN,19:IA,20:KS,21:KY,22:LA,23:ME,24:MD,25:MA,26:MI,27:MN,28:MS,29:MO,30:MT,31:NE,32:NV,33:NH,34:NJ,35:NM,36:NY,37:NC,38:ND,39:OH,40:OK,41:OR,42:PA,44:RI,45:SC,46:SD,47:TN,48:TX,49:UT,50:VT,51:VA,53:WA,54:WV,55:WI,56:WY".split(",").map(s=>s.split(":")));
 for(const [id,r] of counts){if(!/^\d{5}$/.test(id)||id.endsWith("000")||id.endsWith("999"))continue;const st=fipsToState.get(id.slice(0,2));if(!st)continue;
  const t=totals.get(st)||{fast:0,convenience:0,grocery:0,complete:0,matched:0,reference:0};totals.set(st,t);
  if(!valid(r.fast)||!valid(r.convenience)||!valid(r.grocery))continue;
  t.fast+=r.fast;t.convenience+=r.convenience;t.grocery+=r.grocery;t.complete++;if(reference.has(id))t.matched++;
 }
 for(const st of reference.values()){const t=totals.get(st)||{fast:0,convenience:0,grocery:0,complete:0,matched:0,reference:0};t.reference++;totals.set(st,t);}
 for(const t of totals.values())t.index=t.complete&&t.grocery>0?(t.fast+t.convenience)/t.grocery:null;
 return totals;
}
