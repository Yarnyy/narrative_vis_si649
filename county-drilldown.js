/* Linked state income profiles and county drill-down. County measures are
 * geographic estimates; they are never treated as income-stratified prevalence. */
window.createCountyDrilldown = function({states, rows, getView, selectState, restore, hideTip}) {
  const $ = id => document.getElementById(id);
  const brackets = [
    ["INCLESS15","<15k"],["INC1525","15–25k"],["INC2535","25–35k"],
    ["INC3550","35–50k"],["INC5075","50–75k"],["INC75PLUS","75k+"]
  ];
  const number = value => value == null || String(value).trim() === "" || !Number.isFinite(+value) || +value < 0 ? null : +value;
  const pct = v => Number.isFinite(v) ? v.toFixed(1)+"%" : "N/A";
  const money = v => Number.isFinite(v) ? "$"+d3.format(",.0f")(v) : "N/A";
  const fips = v => String(v).padStart(5,"0");
  const stateByCode = new Map(states.map(s=>[s.code,s]));
  const survey = new Map(rows.filter(r=>r.measure==="Q036").map(r=>[[r.year,r.state,r.group].join("|"),number(r.value)]));
  const profileMax = Math.max(50, Math.ceil((d3.max([...survey.values()].filter(Number.isFinite))||50)/10)*10);
  let countyState = null, countyRows = [], selected = null, hovered = null, mode = "both", filter = null, request = 0, geometry = null, warning = "";
  const cache = new Map();
  const palette = [
    ["#cbdbe7","#79aac9","#276b9e"],
    ["#f1e3c6","#deb875","#ab751a"],
    ["#e5ccd9","#c98eaf","#943862"]
  ];
  const oi = d3.scaleThreshold().domain([30,35]).range([0,1,2]);
  const ii = d3.scaleThreshold().domain([60000,90000]).range([0,1,2]);
  const missing = "#d7d9d5";
  function color(d) {
    const o = Number.isFinite(d.obesity), i = Number.isFinite(d.income);
    if(mode==="obesity") return o ? ["#dbe9da","#85b69a","#17654f"][oi(d.obesity)] : missing;
    if(mode==="income") return i ? ["#d9e5ec","#82adca","#276b9e"][ii(d.income)] : missing;
    return o&&i ? palette[oi(d.obesity)][ii(d.income)] : missing;
  }
  function matching(d) {
    return !filter || (filter.o == null || (Number.isFinite(d.obesity)&&oi(d.obesity)===filter.o)) &&
      (filter.i == null || (Number.isFinite(d.income)&&ii(d.income)===filter.i));
  }
  // A common obesity-percent scale across all six income axes and all years.
  function renderStateProfile(year, code) {
    const svg = d3.select("#state-profile"); svg.selectAll("*").remove();
    const x = d3.scalePoint().domain(brackets.map(b=>b[0])).range([39,340]);
    const y = d3.scaleLinear().domain([0,profileMax]).range([192,15]);
    svg.append("g").attr("class","axis").attr("transform","translate(39,0)").call(d3.axisLeft(y).ticks(5).tickFormat(d=>d+"%"));
    for(const [key,label] of brackets) {
      svg.append("line").attr("x1",x(key)).attr("x2",x(key)).attr("y1",15).attr("y2",192).attr("stroke","#d1d9d1");
      svg.append("text").attr("x",x(key)).attr("y",209).attr("text-anchor","middle").attr("font-size",10).attr("fill","#465b5a").text(label);
    }
    svg.append("text").attr("x",190).attr("y",229).attr("text-anchor","middle").attr("font-size",10).attr("fill","#465b5a").text("Annual household income ($)");
    const items = [...states.map(s=>s.code),"US"].map(c=>({code:c,values:brackets.map(([g])=>({g,v:survey.get([year,c,g].join("|"))??null}))}));
    const line = d3.line().defined(p=>Number.isFinite(p.v)).x(p=>x(p.g)).y(p=>y(p.v));
    const draw = (data,stroke,width,opacity,dash) => {
      const layer = svg.append("g").selectAll("path").data(data).join("path").attr("d",d=>line(d.values)).attr("fill","none").attr("stroke",stroke).attr("stroke-width",width).attr("stroke-opacity",opacity).attr("stroke-dasharray",dash||null).style("cursor","pointer");
      layer.append("title").text(d=>stateByCode.get(d.code)?.name||"United States");
      layer.on("click",(_,d)=>{if(d.code!=="US")selectState(d.code);});
      return layer;
    };
    draw(items.filter(d=>d.code!==code&&d.code!=="US"),"#879c98",1.4,.23);
    draw(items.filter(d=>d.code==="US"),"#465b5a",1.7,.9,"4 3");
    const item = items.find(d=>d.code===code);
    if(item) {
      draw([item],"#176963",2.8,1);
      svg.append("g").selectAll("circle").data(item.values.filter(d=>Number.isFinite(d.v))).join("circle").attr("cx",d=>x(d.g)).attr("cy",d=>y(d.v)).attr("r",3).attr("fill","#176963").append("title").text(d=>pct(d.v));
      $("profile-readout").textContent = (stateByCode.get(code)?.name||"")+" · "+year+" · "+item.values.filter(d=>Number.isFinite(d.v)).length+" of 6 income groups reporting";
    }
    $("county-open").textContent = "Explore "+(stateByCode.get(code)?.name||"state")+" counties";
  }
  // Public endpoints. Timeouts and partial-data handling keep the state view usable.
  async function json(url) {
    const controller = new AbortController(), timer = setTimeout(()=>controller.abort(),18000);
    try { const response = await fetch(url,{signal:controller.signal}); if(!response.ok) throw Error("HTTP "+response.status); return await response.json(); }
    finally { clearTimeout(timer); }
  }
  const url = (base,params) => base+"?"+new URLSearchParams(params);
  async function places(code) {
    const data = await json(url("https://data.cdc.gov/resource/i46a-9kgh.json",{"$select":"countyfips,countyname,obesity_crudeprev","$where":"stateabbr='"+code+"'","$limit":"5000"}));
    if(!Array.isArray(data)||!data.length) throw Error("No PLACES rows");
    return data.map(r=>({id:fips(r.countyfips),name:r.countyname,obesity:number(r.obesity_crudeprev)}));
  }
  async function acs(state) {
    const params = {get:"NAME,B19013_001E,B17001_001E,B17001_002E",for:"county:*",in:"state:"+state.fips};
    try {
      const data = await json(url("https://api.census.gov/data/2023/acs/acs5",params));
      if(!Array.isArray(data)||data.length<2) throw Error("No ACS rows");
      const [header,...records]=data;
      return new Map(records.map(values=>{const r=Object.fromEntries(header.map((k,i)=>[k,values[i]])); const total=number(r.B17001_001E),poor=number(r.B17001_002E);return [fips(r.state+r.county),{income:number(r.B19013_001E),poverty:total>0&&poor!==null?100*poor/total:null}];}));
    } catch(error) {
      // Census Reporter republishes the same ACS release without a browser API key.
      const result=await json(url("https://api.censusreporter.org/1.0/data/show/acs2023_5yr",{table_ids:"B19013,B17001",geo_ids:"050|04000US"+state.fips}));
      if(!result.data||!Object.keys(result.data).length)throw Error("No ACS data");
      return new Map(Object.entries(result.data).filter(([k])=>k.startsWith("05000US")).map(([k,v])=>{const income=number(v.B19013?.estimate?.B19013001),total=number(v.B17001?.estimate?.B17001001),poor=number(v.B17001?.estimate?.B17001002);return [fips(k.slice(-5)),{income,poverty:total>0&&poor!==null?100*poor/total:null}];}));
    }
  }
  async function boundaries(state) {
    const data=await json(url("https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2023/State_County/MapServer/12/query",{where:"STATE='"+state.fips+"'",outFields:"GEOID,NAME",returnGeometry:"true",outSR:"4326",f:"geojson"}));
    if(!data.features?.length)throw Error("No county boundaries");
    // D3 expects clockwise exterior rings for small spherical polygons.
    for(const feature of data.features) {
      if(d3.geoArea(feature)>2*Math.PI) {
        const g=feature.geometry;
        if(g.type==="Polygon")g.coordinates=g.coordinates.map(r=>r.slice().reverse());
        if(g.type==="MultiPolygon")g.coordinates=g.coordinates.map(p=>p.map(r=>r.slice().reverse()));
      }
    }
    return data;
  }
  async function load(state) {
    if(cache.has(state.code)) return cache.get(state.code);
    const results = await Promise.allSettled([places(state.code),acs(state),boundaries(state)]);
    const [p,a,g]=results;
    const estimates = p.status==="fulfilled"?p.value:[], incomes=a.status==="fulfilled"?a.value:new Map(), geo=g.status==="fulfilled"?g.value:null;
    const data = new Map(estimates.map(r=>[r.id,r]));
    for(const feature of geo?.features||[]) {const id=fips(feature.properties.GEOID);if(!data.has(id))data.set(id,{id,name:feature.properties.NAME,obesity:null});}
    for(const [id,inc] of incomes)if(data.has(id))Object.assign(data.get(id),inc);
    const messages=[];
    if(p.status==="rejected")messages.push("CDC obesity estimates unavailable");
    if(a.status==="rejected")messages.push("ACS income and poverty unavailable");
    if(g.status==="rejected")messages.push("County boundaries unavailable");
    const out={rows:[...data.values()].sort((a,b)=>d3.ascending(a.name,b.name)),geo,warning:messages.join(" · ")};
    if(!messages.length)cache.set(state.code,out);
    return out;
  }
  function renderLegend() {
    const root=d3.select("#county-key");root.selectAll("*").remove();
    const ol=["<30%","30–<35%","≥35%"], il=["<$60k","$60–<90k","≥$90k"];
    const svg=root.append("svg").attr("viewBox",mode==="both"?"0 0 350 195":"0 0 350 83").attr("role","group").attr("aria-label","Map color legend; select a class to highlight matching counties");
    const cells=mode==="both"?d3.cross([0,1,2],[0,1,2],(o,i)=>({o,i,c:palette[o][i]})):d3.range(3).map(k=>mode==="obesity"?{o:k,i:null,c:["#dbe9da","#85b69a","#17654f"][k]}:{o:null,i:k,c:["#d9e5ec","#82adca","#276b9e"][k]});
    const active=c=>filter&&c.o===filter.o&&c.i===filter.i;
    const label=c=>[c.o==null?null:ol[c.o]+" obesity",c.i==null?null:il[c.i]+" income"].filter(Boolean).join(", ");
    const marks=svg.selectAll("rect.swatch").data(cells).join("rect").attr("class","swatch").attr("x",(d,k)=>mode==="both"?91+d.i*70:60+k*83).attr("y",d=>mode==="both"?12+(2-d.o)*39:8).attr("width",mode==="both"?66:79).attr("height",mode==="both"?35:24).attr("fill",d=>d.c).attr("stroke",d=>active(d)?"#182f31":"#fff").attr("stroke-width",d=>active(d)?3:1).attr("tabindex",0).attr("role","button").attr("aria-label",label).attr("aria-pressed",d=>String(!!active(d))).style("cursor","pointer");
    function toggle(d){filter=active(d)?null:{o:d.o,i:d.i};renderLegend();highlight();}
    marks.on("click",(_,d)=>toggle(d)).on("keydown",(e,d)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggle(d);}});
    marks.append("title").text(label);
    if(mode==="both"){
      ol.forEach((v,i)=>svg.append("text").attr("x",84).attr("y",34+(2-i)*39).attr("text-anchor","end").attr("font-size",11).text(v));
      il.forEach((v,i)=>svg.append("text").attr("x",124+i*70).attr("y",145).attr("text-anchor","middle").attr("font-size",11).text(v));
      svg.append("text").attr("x",195).attr("y",165).attr("text-anchor","middle").attr("font-size",12).text("Median household income →");
      svg.append("text").attr("transform","translate(13,68) rotate(-90)").attr("text-anchor","middle").attr("font-size",12).text("Obesity prevalence →");
      svg.append("text").attr("x",175).attr("y",187).attr("text-anchor","middle").attr("font-size",10).text("Hue = obesity · saturation = income");
    }else{
      (mode==="obesity"?ol:il).forEach((v,i)=>svg.append("text").attr("x",99+i*83).attr("y",48).attr("text-anchor","middle").attr("font-size",11).text(v));
      svg.append("text").attr("x",175).attr("y",68).attr("text-anchor","middle").attr("font-size",12).text(mode==="obesity"?"Obesity prevalence":"Median household income");
    }
    root.append("span").text("Gray = missing estimate");
    if(filter)root.append("button").attr("type","button").text("Clear legend selection").on("click",()=>{filter=null;renderLegend();highlight();});
  }
  function renderCountyMap() {
    const svg=d3.select("#county-svg");svg.selectAll("*").remove();
    if(!geometry){svg.append("text").attr("x",325).attr("y",250).attr("text-anchor","middle").text("County boundaries unavailable");return;}
    const byId=new Map(countyRows.map(d=>[d.id,d]));
    const center=d3.geoCentroid(geometry);
    const projection=d3.geoMercator().rotate([-center[0],0]).fitExtent([[15,15],[635,485]],geometry);
    const path=d3.geoPath(projection);
    const paths=svg.selectAll("path").data(geometry.features.map(f=>({feature:f,row:byId.get(fips(f.properties.GEOID))})).filter(d=>d.row)).join("path").attr("d",d=>path(d.feature)).attr("fill",d=>color(d.row)).attr("stroke","#fff").attr("stroke-width",.8).attr("tabindex",0).attr("role","button").attr("aria-label",d=>d.row.name+", obesity "+pct(d.row.obesity)+", median income "+money(d.row.income));
    paths.append("title").text(d=>d.row.name+" · "+pct(d.row.obesity)+" obesity · "+money(d.row.income)+" median income");
    paths.on("click",(_,d)=>choose(d.row.id)).on("keydown",(e,d)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(d.row.id);}}).on("pointerenter",(_,d)=>{hovered=d.row.id;highlight();}).on("pointerleave",()=>{hovered=null;highlight();});
  }
  function renderCountyProfile() {
    const svg=d3.select("#county-profile");svg.selectAll("*").remove();
    const axes=[{key:"income",label:"Median income",domain:[0,Math.max(150000,d3.max(countyRows,d=>d.income)||0)],format:d=>"$"+Math.round(d/1000)+"k"},{key:"poverty",label:"Poverty",domain:[0,Math.max(50,d3.max(countyRows,d=>d.poverty)||0)],format:d=>d+"%"},{key:"obesity",label:"Obesity",domain:[0,Math.max(60,d3.max(countyRows,d=>d.obesity)||0)],format:d=>d+"%"}];
    const x=d3.scalePoint().domain(axes.map(d=>d.key)).range([60,343]);
    axes.forEach(a=>{a.y=d3.scaleLinear().domain(a.domain).range([223,25]);svg.append("g").attr("class","axis").attr("transform","translate("+x(a.key)+",0)").call(d3.axisLeft(a.y).ticks(4).tickFormat(a.format));svg.append("text").attr("x",x(a.key)).attr("y",244).attr("font-size",11).attr("text-anchor","middle").text(a.label);});
    const line=d3.line().defined(p=>Number.isFinite(p.v)).x(p=>x(p.a.key)).y(p=>p.a.y(p.v));
    const eligible=countyRows.filter(d=>axes.filter(a=>Number.isFinite(d[a.key])).length>=2);
    if(!eligible.length){svg.append("text").attr("x",195).attr("y",130).attr("text-anchor","middle").attr("font-size",12).text("Insufficient paired estimates");return;}
    const paths=svg.append("g").selectAll("path.county-line").data(eligible).join("path").attr("class","county-line").attr("d",d=>line(axes.map(a=>({a,v:d[a.key]})))).attr("fill","none").attr("stroke",color).attr("stroke-width",1.6).attr("stroke-opacity",.48).style("cursor","pointer");
    paths.append("title").text(d=>d.name+" · "+money(d.income)+" · "+pct(d.poverty)+" poverty · "+pct(d.obesity)+" obesity");
    paths.on("click",(_,d)=>choose(d.id)).on("pointerenter",(_,d)=>{hovered=d.id;highlight();}).on("pointerleave",()=>{hovered=null;highlight();});
  }
  function highlight() {
    d3.select("#county-svg").selectAll("path").attr("fill",d=>color(d.row)).attr("opacity",d=>matching(d.row)?1:.15).attr("stroke",d=>d.row.id===selected||d.row.id===hovered?"#182f31":"#fff").attr("stroke-width",d=>d.row.id===selected||d.row.id===hovered?2.4:.8).filter(d=>d.row.id===selected||d.row.id===hovered).raise();
    d3.select("#county-profile").selectAll("path.county-line").attr("stroke",d=>d.id===selected||d.id===hovered?"#182f31":color(d)).attr("stroke-opacity",d=>d.id===selected||d.id===hovered?1:matching(d)?.42:.06).attr("stroke-width",d=>d.id===selected||d.id===hovered?3:1.5).filter(d=>d.id===selected||d.id===hovered).raise();
  }
  function choose(id) {
    selected=id;const d=countyRows.find(r=>r.id===id);
    $("county-select").value=id||"";
    $("county-name").textContent=d?.name||"Select a county";
    $("county-obesity").textContent=pct(d?.obesity);
    $("county-income").textContent=money(d?.income);
    $("county-poverty").textContent=pct(d?.poverty);
    highlight();
  }
  async function open(code) {
    const state=stateByCode.get(code);if(!state)return;
    const token=++request;countyState=code;selected=null;hovered=null;filter=null;countyRows=[];geometry=null;
    hideTip();$("national-view").hidden=true;$("county-view").hidden=false;
    $("map-title-metric").textContent="Obesity and income in "+state.name;$("map-title-year").textContent="2023";
    $("map-title-group").textContent="Explore county-level obesity and economic conditions";
    $("county-state").value=code;$("county-status").textContent="Loading county data…";
    $("county-select").replaceChildren();choose(null);d3.select("#county-svg").selectAll("*").remove();d3.select("#county-profile").selectAll("*").remove();renderLegend();
    const data=await load(state);if(token!==request)return;
    countyRows=data.rows;geometry=data.geo;warning=data.warning;
    $("county-status").textContent=countyRows.length+" counties / county equivalents · "+countyRows.filter(d=>Number.isFinite(d.obesity)&&Number.isFinite(d.income)).length+" with both map measures"+(warning?" · "+warning+".":"");
    if(!countyRows.length){$("county-status").textContent="County data could not load. Return to the national map or choose another state. "+warning;return;}
    d3.select("#county-select").selectAll("option").data(countyRows).join("option").attr("value",d=>d.id).text(d=>d.name);
    renderCountyMap();renderCountyProfile();
    choose(countyRows.find(d=>Number.isFinite(d.obesity)&&Number.isFinite(d.income))?.id||countyRows[0].id);
  }
  d3.select("#county-state").selectAll("option").data(states).join("option").attr("value",s=>s.code).text(s=>s.name);
  $("county-open").addEventListener("click",()=>open(getView().state));
  $("county-back").addEventListener("click",()=>{++request;$("county-view").hidden=true;$("national-view").hidden=false;restore();$("county-open").focus();});
  $("county-state").addEventListener("change",e=>{selectState(e.target.value);open(e.target.value);});
  $("county-mode").addEventListener("change",e=>{mode=e.target.value;filter=null;renderLegend();highlight();});
  $("county-select").addEventListener("change",e=>choose(e.target.value));
  return {renderStateProfile};
};
