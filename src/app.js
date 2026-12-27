"use strict";
const F=window.FramePulse;
const $=id=>document.getElementById(id);
const state={a:null,b:null};
const pending={a:null,b:null};
const revisions={a:0,b:0};
const ids=["a","b"];
const target=()=>Number($("target").value);
const num=(x,d=1)=>Number.isFinite(x)?x.toFixed(d):"—";
const pct=x=>num(x,2)+"%";
const color={a:"#70e1d4",b:"#a99bff"};
const status=(id,msg,error=false)=>{const el=$("status-"+id);el.textContent=msg;el.classList.toggle("error",error);};
function clear(id,update=true) {
  revisions[id]++;state[id]=null;pending[id]=null;
  $("file-"+id).value="";$("mapping-"+id).hidden=true; $("group-field-"+id).hidden=true; $("paste-"+id).value=""; $("paste-panel-"+id).open=false;
  $("name-"+id).textContent="No capture";status(id,"No data loaded.");
  if(update)render();
}
function loadDemo(){
  for(const id of ids){
    clear(id,false);
    const frames=F.demo(id), name=id==="a"?"Sample A · faster, uneven":"Sample B · slower, steadier";
    state[id]={frames,name,skipped:0,synthetic:true,sourceColumn:"Generated",unit:"ms",excluded:0,filtered:false};
    $("name-"+id).textContent=name;status(id,frames.length+" synthetic frames");
  }render();
}
function beginImport(id){
  const ticket=++revisions[id];pending[id]=null;
  $("mapping-"+id).hidden=true;$("group-field-"+id).hidden=true;
  return ticket;
}
function prepareImport(id,raw,name,ticket){
  if(revisions[id]!==ticket)return;
  try {
    const table=F.parseCSV(raw),guess=F.guessColumn(table.headers),groups=F.groupRows(table);
    pending[id]={table,name,ticket,groups};
    const select=$("column-"+id);select.replaceChildren();
    table.headers.forEach((h,i)=>select.add(new Option(h||"Column "+(i+1),String(i))));
    select.value=String(guess.index);$("unit-"+id).value=guess.unit;
    const g=$("group-"+id);g.replaceChildren();
    if(groups.groups.length>1){
      g.add(new Option("Select a process / swap chain",""));
      groups.groups.forEach((group,i)=>g.add(new Option(group.label+" ("+group.count.toLocaleString()+" rows)",String(i))));
    }
    $("group-field-"+id).hidden=groups.groups.length<=1;
    $("mapping-"+id).hidden=false;
    const prompt=groups.groups.length>1?"Multiple streams detected. Choose one group before analyzing.":guess.recognized?"Verify the detected column and unit, then analyze.":"Choose a per-frame column and its unit, then analyze.";
    status(id,"Ready: "+name+". "+prompt);
  }catch(e){if(revisions[id]===ticket)status(id,e.message+" Previous result retained.",true);}
}
async function importFile(id,file){
  if(!file)return;
  const ticket=beginImport(id);
  if(file.size>F.MAX_BYTES){status(id,"File is larger than 20 MiB. Previous result retained.",true);$("file-"+id).value="";return;}
  status(id,"Reading CSV…");
  try{
    const raw=await file.text();
    if(revisions[id]===ticket)prepareImport(id,raw,file.name,ticket);
  }catch(e){if(revisions[id]===ticket)status(id,e.message+" Previous result retained.",true);}
  finally{if(revisions[id]===ticket)$("file-"+id).value="";}
}
function importPasted(id){
  const raw=$("paste-"+id).value;
  $("file-"+id).value="";
  const ticket=beginImport(id);
  prepareImport(id,raw,"Pasted CSV "+id.toUpperCase(),ticket);
}
function apply(id){
  const p=pending[id];if(!p||p.ticket!==revisions[id])return;
  try{
    const column=Number($("column-"+id).value),unit=$("unit-"+id).value;
    let filter=null;
    if(p.groups.groups.length>1){
      const choice=$("group-"+id).value;
      if(choice==="")throw new Error("Choose one process/swap-chain group.");
      const group=p.groups.groups[Number(choice)];
      if(!group)throw new Error("Choose a valid group.");
      filter={columns:p.groups.columns,key:group.key};
    }
    const {frames,skipped,excluded}=F.extractFrames(p.table,column,unit,filter);
    state[id]={frames,skipped,excluded,filtered:!!filter,name:p.name,synthetic:false,sourceColumn:p.table.headers[column],unit};
    $("name-"+id).textContent=p.name;
    status(id,frames.length.toLocaleString()+" frames · "+skipped.toLocaleString()+" invalid rows skipped"+(excluded?" · "+excluded.toLocaleString()+" rows outside selected group":"")+(frames.length<100?" · Small sample":""));
    render();
  }catch(e){status(id,e.message+" Previous result retained.",true);}
}
function render(){
  const stats={a:state.a&&F.analyze(state.a.frames,target()),b:state.b&&F.analyze(state.b.frames,target())};
  $("sampleNote").hidden=!ids.some(id=>state[id]?.synthetic);
  $("saveBtn").disabled=!state.a&&!state.b;
  for(const id of ids){
    const t=stats[id];
    for(const [key,val] of [["avg",t&&num(t.avgFps)],["low",t&&num(t.lowFps)],["p99",t&&num(t.p99)+" ms"],["spike",t&&pct(t.spikeRate)]]) $(key+"-"+id).textContent=val??"—";
  }
  $("thresholdText").textContent="Frames above "+num(2000/target(),1)+" ms.";
  const detail=[["Frames",x=>x.count.toLocaleString()],["Capture duration",x=>num(x.duration,2)+" s"],["Mean frame time",x=>num(x.mean,2)+" ms"],["Median frame time",x=>num(x.p50,2)+" ms"],["Longest frame",x=>num(x.max,2)+" ms"],["Within FPS budget",x=>pct(x.withinBudget)],["Slow frame count",x=>x.spikes.toLocaleString()]];
  $("details").replaceChildren(...detail.map(([key,format])=>{
    const row=document.createElement("tr");[key,...ids.map(id=>stats[id]?format(stats[id]):"—")].forEach(value=>{const cell=document.createElement("td");cell.textContent=value;row.append(cell);});return row;
  }));
  $("deltaList").replaceChildren();
  if(stats.a&&stats.b){
    const a=stats.a,b=stats.b;
    const fps=b.avgFps>a.avgFps?"B has higher average FPS.":b.avgFps<a.avgFps?"A has higher average FPS.":"Average FPS is equal.";
    const low=b.lowFps>a.lowFps?" B has better 1% lows.":b.lowFps<a.lowFps?" A has better 1% lows.":" 1% lows are equal.";
    const synthetic=state.a.synthetic!==state.b.synthetic?" One run is synthetic; this is not a fair real-world comparison.":"";
    $("comparisonText").textContent=fps+low+synthetic+" Compare slow frames and P99 before choosing settings.";
    for(const [label,diff,suffix,higher] of [
      ["Average FPS (B − A)",b.avgFps-a.avgFps," FPS",true],
      ["1% low FPS (B − A)",b.lowFps-a.lowFps," FPS",true],
      ["P99 frame time (B − A)",b.p99-a.p99," ms",false],
      ["Slow-frame rate (B − A)",b.spikeRate-a.spikeRate," pp",false]
    ]){
      const row=document.createElement("div");row.className="delta";
      const text=document.createElement("span");text.textContent=label;
      const val=document.createElement("strong");val.textContent=(diff>0?"+":"")+num(diff,2)+suffix;
      if(Math.abs(diff)>=.005)val.className=(diff>0)===higher?"good":"bad";
      row.append(text,val);$("deltaList").append(row);
    }
  }else $("comparisonText").textContent="Load two runs to compare frame pacing.";
  draw();
}
function draw(){
  const canvas=$("chart"),rect=canvas.getBoundingClientRect();
  if(rect.width<10)return;
  const w=rect.width,h=rect.height,dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const c=canvas.getContext("2d");c.scale(dpr,dpr);
  const left=62,right=22,top=14,bottom=29,pw=w-left-right,ph=h-top-bottom;
  const budget=1000/target();
  const data=ids.filter(id=>state[id]).map(id=>({id,values:F.chartBuckets(state[id].frames,pw)}));
  const maximum=data.reduce((m,r)=>Math.max(m,...r.values),budget*1.25);
  const step=Math.pow(10,Math.floor(Math.log10(maximum/4)));
  const scale=Math.ceil(maximum/(step*4))*step*4||20;
  const y=ms=>top+ph-(ms/scale)*ph;
  c.font="11px system-ui";c.fillStyle="#a1aec2";c.strokeStyle="#2a3545";c.lineWidth=1;
  for(let i=0;i<5;i++){
    const ms=scale*i/4, yy=y(ms);c.beginPath();c.moveTo(left,yy);c.lineTo(w-right,yy);c.stroke();
    c.textAlign="right";c.textBaseline="middle";const label=ms>=1000000?num(ms/1000000,1)+"M":ms>=1000?num(ms/1000,1)+"k":num(ms,ms<10?1:0);c.fillText(label+" ms",left-6,yy);
  }
  c.textAlign="center";c.textBaseline="top";
  for(let i=0;i<5;i++){const x=left+pw*i/4;c.fillText(i*25+"%",x,h-bottom+8);}
  c.strokeStyle="#f2c578";c.setLineDash([6,5]);c.beginPath();c.moveTo(left,y(budget));c.lineTo(w-right,y(budget));c.stroke();c.setLineDash([]);
  for(const {id,values} of data){
    c.strokeStyle=color[id];c.lineWidth=1.5;c.globalAlpha=.92;c.beginPath();
    values.forEach((v,i)=>{const x=left+pw*(values.length>1?i/(values.length-1):.5);if(i===0)c.moveTo(x,y(v));else c.lineTo(x,y(v));});
    c.stroke();if(values.length===1){c.fillStyle=color[id];c.beginPath();c.arc(left+pw/2,y(values[0]),3,0,Math.PI*2);c.fill();}
  }
  c.globalAlpha=1;
  if(!data.length){c.fillStyle="#a1aec2";c.font="14px system-ui";c.textAlign="center";c.fillText("Import a CSV or load the sample runs",left+pw/2,top+ph/2);}
}
function exportReport(){
  const payload={schema:"framepulse-report/v1",appVersion:"0.2.0",targetFps:target(),method:"1% low = 1000 / mean of slowest ceil(1% of frames); slow frames exceed 2 * target frame budget",captures:ids.filter(id=>state[id]).map(id=>{const {frames,...meta}=state[id];return{id,...meta,metrics:F.analyze(frames,target())};})};
  const blob=new Blob([JSON.stringify(payload,null,2)+"\n"],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="framepulse-report.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
for(const id of ids){
  $("file-"+id).addEventListener("change",e=>importFile(id,e.target.files[0]));
  $("apply-"+id).addEventListener("click",()=>apply(id));
  $("paste-load-"+id).addEventListener("click",()=>importPasted(id));
  $("clear-"+id).addEventListener("click",()=>clear(id));
}
$("target").addEventListener("change",render);$("demoBtn").addEventListener("click",loadDemo);$("saveBtn").addEventListener("click",exportReport);
if("ResizeObserver" in window)new ResizeObserver(draw).observe($("chart"));else window.addEventListener("resize",draw);
loadDemo();
