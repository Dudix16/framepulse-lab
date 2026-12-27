/* FramePulse Lab — dependency-free frame-time calculations. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FramePulse = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const MAX_FRAMES = 500000;
  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_GROUPS = 1000;
  const MIN_MS = 0.000001, MAX_MS = 3600000;
  const validFrame = x => Number.isFinite(x) && x >= MIN_MS && x <= MAX_MS;
  function detectDelimiter(line) {
    const counts = {",":0,";":0,"\t":0};
    let quoted = false;
    for (let i=0;i<line.length;i++) {
      if (line[i] === '"') {
        if (quoted && line[i+1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted && line[i] in counts) counts[line[i]]++;
    }
    return Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
  }
  function parseCSV(text) {
    const value = String(text);
    if (new TextEncoder().encode(value).length > MAX_BYTES) throw new Error("The CSV exceeds the 20 MiB limit.");
    const source = value.replace(/^\uFEFF/,"").trim();
    if (!source) throw new Error("The file is empty.");
    const delimiter = detectDelimiter(source.split(/\r?\n/,1)[0]);
    const rows = [];
    let row=[], field="", quoted=false;
    const finish = () => {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row=[];field="";
      if (rows.length > MAX_FRAMES+1) throw new Error("The file exceeds the 500,000-row limit.");
    };
    for(let i=0;i<source.length;i++) {
      const c=source[i];
      if(c === '"') {
        if(quoted && source[i+1] === '"') {field+='"'; i++;}
        else if(quoted || !field.trim()) quoted=!quoted;
        else field+=c;
      } else if(!quoted && c===delimiter) {row.push(field.trim());field="";}
      else if(!quoted && (c==="\n" || c==="\r")) {
        finish(); if(c==="\r" && source[i+1]==="\n") i++;
      } else field+=c;
    }
    if(quoted) throw new Error("A quoted CSV field is not closed.");
    if(row.length || field) finish();
    if(rows.length<2) throw new Error("Include a header and at least one data row.");
    const headers=rows.shift();
    return {headers, rows, delimiter};
  }
  const normalized = h => String(h).toLowerCase().replace(/[^a-z0-9]/g,"");
  function guessColumn(headers) {
    const preferred=["msbetweenpresents","frametimems","frametime","framedurationms","msbetweendisplaychange","frametimeus","frametimes","fps"];
    for(const name of preferred) {
      const index=headers.findIndex(h=>normalized(h)===name);
      if(index!==-1) {
        const unit = name==="fps"?"fps":name==="frametimeus"?"us":name==="frametimes"?"s":"ms";
        return {index,unit,recognized:true};
      }
    }
    return {index:0,unit:"ms",recognized:false};
  }
  // Group by available process and swap-chain identifiers; do not silently mix independent streams.
  function groupRows(table, maxGroups=MAX_GROUPS) {
    const aliases=[["application","processname","process","executable","exe"],["processid","pid"],["swapchainaddress","swapchainid","swapchain"]];
    const columns=aliases.map(names=>table.headers.findIndex(h=>names.includes(normalized(h)))).filter(i=>i>=0);
    if(!columns.length)return {columns,groups:[]};
    const groups=new Map();
    for(const row of table.rows){
      const values=columns.map(i=>row[i]??"");
      const key=JSON.stringify(values);
      if(!groups.has(key)){
        if(groups.size>=maxGroups)throw new Error("Too many process/swap-chain groups. Filter your CSV before importing.");
        groups.set(key,{key,values,count:0,label:columns.map((col,i)=>table.headers[col]+": "+(values[i]||"(blank)")).join(" · ")});
      }
      groups.get(key).count++;
    }
    return {columns,groups:[...groups.values()].sort((a,b)=>b.count-a.count)};
  }
  function parseNumber(raw,delimiter){
    const value=(delimiter===","?raw:raw.replace(",",".")).trim();
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))return NaN;
    return Number(value);
  }
  function extractFrames(table,index,unit,filter=null) {
    if(!Number.isInteger(index)||index<0||index>=table.headers.length) throw new Error("Choose a valid column.");
    if(!["ms","us","s","fps"].includes(unit)) throw new Error("Choose a valid unit.");
    const frames=[]; let skipped=0, excluded=0;
    for(const row of table.rows) {
      if(filter && JSON.stringify(filter.columns.map(i=>row[i]??""))!==filter.key){excluded++;continue;}
      const raw=(row[index]??"").trim();
      const number=parseNumber(raw,table.delimiter);
      const ms = unit==="us" ? number/1000 : unit==="s" ? number*1000 : unit==="fps" ? 1000/number : number;
      if(!validFrame(ms)) {skipped++;continue;}
      frames.push(ms);
    }
    if(!frames.length) throw new Error("No positive numeric frame values in the selected column/group within the supported range.");
    return {frames,skipped,excluded,rows:table.rows.length};
  }
  function percentile(sorted,q) {
    const p=(sorted.length-1)*q, lo=Math.floor(p), hi=Math.ceil(p);
    return sorted[lo]+(sorted[hi]-sorted[lo])*(p-lo);
  }
  function analyze(frames,target=60) {
    if(!frames.length||frames.some(x=>!validFrame(x))) throw new Error("Frame times must be positive finite values within the supported range.");
    if(!Number.isFinite(target)||target<=0) throw new Error("Target FPS must be positive.");
    const sorted=Array.from(frames).sort((a,b)=>a-b);
    const total=frames.reduce((a,b)=>a+b,0), n=frames.length;
    const mean=total/n, budget=1000/target, threshold=budget*2;
    const lowCount=Math.max(1,Math.ceil(n*0.01));
    const tailMean=sorted.slice(-lowCount).reduce((a,b)=>a+b,0)/lowCount;
    const spikes=frames.filter(x=>x>threshold).length;
    return {count:n,duration:total/1000,mean,avgFps:1000/mean,lowFps:1000/tailMean,p50:percentile(sorted,.5),p99:percentile(sorted,.99),max:sorted[n-1],budget,threshold,spikes,spikeRate:spikes/n*100,withinBudget:frames.filter(x=>x<=budget).length/n*100};
  }
  function demo(kind="a") {
    let seed=kind==="a"?42:79;
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    return Array.from({length:900},(_,i)=>{
      const base=kind==="a"?9.1:12.2;
      const jitter=kind==="a"?3.8:1.6;
      const spike=kind==="a" && (i%113===0||i%173===0) ? 34+rand()*12 : kind==="b" && i%303===0 ? 13 : 0;
      return +(base+(rand()-.5)*jitter+Math.sin(i/23)*.55+spike).toFixed(3);
    });
  }
  // Aggregate maximums into screen-width buckets so short spikes stay visible.
  function chartBuckets(frames,limit=900) {
    const n=Math.min(frames.length, Math.max(1,Math.floor(limit)));
    if(!n)return [];
    return Array.from({length:n},(_,i)=>{
      const start=Math.floor(i*frames.length/n), end=Math.floor((i+1)*frames.length/n);
      let max=0; for(let j=start;j<end;j++) max=Math.max(max,frames[j]);
      return max;
    });
  }
  return {MAX_FRAMES,MAX_BYTES,MAX_GROUPS,MIN_MS,MAX_MS,parseCSV,guessColumn,groupRows,extractFrames,percentile,analyze,demo,chartBuckets};
});
