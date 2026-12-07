import {loadRetailers,aggregateStates} from "./food-swamp-data.js";
const $=id=>document.getElementById(id);
const fmt=v=>Number.isFinite(v)?v.toFixed(1):"N/A", pct=v=>Number.isFinite(v)?fmt(v)+"%":"N/A", ratio=v=>Number.isFinite(v)?fmt(v)+" : 1":"N/A";
const num=v=>v==null||String(v).trim()===""?null:Number(v);
let rows=null,year=null,source="",sort="poverty",loading=false;
const sorts=[["poverty","Poverty"],["swamp","Food swamp index"],["obesity","Obesity"],["name","A–Z"]];
const title=document.querySelector("main > h1"),dek=document.querySelector("main > .dek"),oldTitle=title.textContent,oldDek=dek.textContent;
function toggle(swamp){
 $("insecurity-view").hidden=swamp;$("swamp-view").hidden=!swamp;
 $("metric-insecurity").setAttribute("aria-pressed",String(!swamp));$("metric-swamp").setAttribute("aria-pressed",String(swamp));
 title.textContent=swamp?"Do food swamps and obesity vary with poverty?":oldTitle;dek.textContent=swamp?"States are ranked by poverty by default. Compare the food environment with obesity prevalence.":oldDek;
 if(swamp&&!rows&&!loading)load();
}
$("metric-insecurity").addEventListener("click",()=>toggle(false));$("metric-swamp").addEventListener("click",()=>toggle(true));$("swamp-retry").addEventListener("click",load);
async function load(){
 loading=true;$("swamp-retry").hidden=true;$("swamp-status").classList.remove("error");$("swamp-status").textContent="Loading retailer counts…";
 try{
 const [states,ref,retail]=await Promise.all([d3.csv("data/poverty/states.csv"),d3.csv("data/counties.csv"),loadRetailers()]);
 const counts=aggregateStates(retail.counts,ref);year=retail.year;source=retail.source;
 rows=states.map(s=>{const t=counts.get(s.abbr);return {abbr:s.abbr,name:s.name,poverty:num(s.poverty),obesity:num(s.obesity),swamp:t?.index??null,coverage:t?.complete??0,matched:t?.matched??0,reference:t?.reference??0,fast:t?.fast??0,convenience:t?.convenience??0,grocery:t?.grocery??0};});
 const n=rows.filter(r=>Number.isFinite(r.swamp)).length;if(!n)throw Error("No valid state ratios");
 $("swamp-status").textContent=source+" · Retail counts "+year+" · Poverty 2023 · Obesity 2024 · "+n+" of "+rows.length+" states/DC with usable retailer data";
 render();
 }catch(e){rows=null;$("swamp-status").classList.add("error");$("swamp-status").textContent="Retailer data could not load. Run python3 scripts/build_food_swamp.py from the repository root to prepare the 2023 extract, or retry the USDA connection. "+e.message;$("swamp-retry").hidden=false;}
 finally{loading=false;}
}
function render(){
 if(!rows)return;
 const ordered=[...rows].sort((a,b)=>sort==="name"?d3.ascending(a.name,b.name):d3.descending(a[sort]??-Infinity,b[sort]??-Infinity)||d3.ascending(a.name,b.name));
 d3.select("#swamp-sort").selectAll("button").data(sorts).join("button").attr("type","button").attr("aria-pressed",d=>String(d[0]===sort)).text(d=>d[1]).on("click",(e,d)=>{sort=d[0];render();});
 const W=980,R=17,H=ordered.length*R,top=76,left=150,povLeft=160,swLeft=305,swRight=570,obLeft=610,obRight=865;
 const swMax=d3.max(rows,d=>d.swamp)||1,obMax=Math.max(45,d3.max(rows,d=>d.obesity)||0),pmax=d3.max(rows,d=>d.poverty)||1;
 const sw=d3.scaleLinear().domain([0,swMax*1.05]).nice().range([swLeft,swRight]),ob=d3.scaleLinear().domain([0,obMax]).nice().range([obLeft,obRight]),pov=d3.scaleLinear().domain([0,pmax]).range([0,95]);
 const container=d3.select("#swamp-chart");container.selectAll("*").remove();const svg=container.append("svg").attr("viewBox","0 0 "+W+" "+(H+top+48)).attr("role","img").attr("aria-label","States ranked by "+sort+", poverty bars and separate food swamp and obesity dot columns");
 const g=svg.append("g").attr("transform","translate(0,"+top+")");
 const sortedPoverty=[...rows].sort((a,b)=>d3.descending(a.poverty,b.poverty)),n=Math.ceil(rows.length/3),thirds=[sortedPoverty.slice(0,n),sortedPoverty.slice(n,2*n),sortedPoverty.slice(2*n)];
 const bands=g.append("g");
 if(sort==="poverty")thirds.forEach((a,i)=>{const start=i*n*R;bands.append("rect").attr("x",4).attr("y",start).attr("width",W-8).attr("height",a.length*R).attr("rx",5).attr("fill",i%2===0?"var(--band)":"none");});
 for(const [scale,format] of [[sw,d=>d.toFixed(0)],[ob,d=>d+"%"]]){
  g.append("g").attr("class","grid").attr("transform","translate(0,"+H+")").call(d3.axisBottom(scale).ticks(5).tickSize(-H).tickFormat(""));
  g.append("g").attr("class","axis").call(d3.axisTop(scale).ticks(5).tickFormat(format));
  g.append("g").attr("class","axis").attr("transform","translate(0,"+H+")").call(d3.axisBottom(scale).ticks(5).tickFormat(format));
 }
 for(const [x,text,anchor] of [[left,"State","end"],[povLeft,"Poverty (%)","start"],[(swLeft+swRight)/2,"Food swamp index (ratio)","middle"],[(obLeft+obRight)/2,"Adults with obesity (%)","middle"]])g.append("text").attr("class","axis-label").attr("x",x).attr("y",-36).attr("text-anchor",anchor).attr("font-weight","600").text(text);
 if(sort==="poverty")thirds.forEach((a,i)=>{const start=i*n*R;for(const [key,scale,color] of [["swamp",sw,"var(--insecure)"],["obesity",ob,"var(--obesity)"]]){const mean=d3.mean(a,d=>d[key]);if(mean==null)continue;g.append("line").attr("x1",scale(mean)).attr("x2",scale(mean)).attr("y1",start+1).attr("y2",start+a.length*R-1).attr("stroke",color).attr("stroke-width",1.8).attr("stroke-dasharray","3 3");}const aMean=d3.mean(a,d=>d.swamp),oMean=d3.mean(a,d=>d.obesity);const t=g.append("text").attr("class","small-label strong").attr("x",880).attr("y",start+14);t.append("tspan").text(["High poverty","Middle third","Low poverty"][i]);t.append("tspan").attr("x",880).attr("dy",14).text("Avg. "+ratio(aMean));t.append("tspan").attr("x",880).attr("dy",14).text("Avg. "+pct(oMean));});
 const line=g.append("g").selectAll("g").data(ordered,d=>d.abbr).join("g").attr("transform",(d,i)=>"translate(0,"+i*R+")");
 line.append("text").attr("class","small-label strong").attr("x",left).attr("y",R/2).attr("dy",".35em").attr("text-anchor","end").text(d=>d.name);
 line.append("rect").attr("x",povLeft).attr("y",4).attr("height",R-8).attr("width",d=>pov(d.poverty??0)).attr("fill","var(--povbar)").attr("rx",2);
 line.append("text").attr("class","small-label").attr("x",d=>povLeft+pov(d.poverty??0)+4).attr("y",R/2).attr("dy",".35em").text(d=>fmt(d.poverty));
 for(const [key,scale,color,pos] of [["swamp",sw,"var(--insecure)",swLeft],["obesity",ob,"var(--obesity)",obLeft]]){
 line.filter(d=>Number.isFinite(d[key])).append("circle").attr("cx",d=>scale(d[key])).attr("cy",R/2).attr("r",4.5).attr("fill",color).attr("stroke","var(--surface)").attr("stroke-width",1);
 line.filter(d=>!Number.isFinite(d[key])).append("text").attr("class","small-label").attr("x",pos+4).attr("y",R/2).attr("dy",".35em").text("N/A");
 }
 line.append("rect").attr("x",4).attr("width",W-8).attr("height",R).attr("fill","transparent").attr("tabindex",0).attr("aria-label",d=>d.name+"; poverty "+pct(d.poverty)+"; food swamp "+ratio(d.swamp)+"; obesity "+pct(d.obesity)).append("title").text(d=>d.name+"\nPoverty: "+pct(d.poverty)+"\nFood swamp: "+ratio(d.swamp)+"\nObesity: "+pct(d.obesity)+"\nComplete retailer counties: "+d.coverage+"; "+d.matched+" of "+d.reference+" matched to the 2023 county reference");
 const [high,,low]=thirds;const h=d3.mean(high,d=>d.swamp),l=d3.mean(low,d=>d.swamp),ho=d3.mean(high,d=>d.obesity),lo=d3.mean(low,d=>d.obesity);$("swamp-caption").textContent="Highest-poverty third: average food swamp index "+ratio(h)+" and obesity "+pct(ho)+". Lowest-poverty third: average food swamp index "+ratio(l)+" and obesity "+pct(lo)+".";
}
