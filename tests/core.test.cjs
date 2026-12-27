const test=require("node:test");
const assert=require("node:assert/strict");
const F=require("../src/core.js");
test("CSV BOM, quoted fields, commas, CRLF",()=>{
 const t=F.parseCSV('\uFEFF"Application",MsBetweenPresents\r\n"Game, exe",10\r\nGame,20\r\n');
 assert.deepEqual(t.headers,["Application","MsBetweenPresents"]);
 assert.deepEqual(t.rows,[["Game, exe","10"],["Game","20"]]);
 assert.deepEqual(F.guessColumn(t.headers),{index:1,unit:"ms",recognized:true});
 assert.deepEqual(F.extractFrames(t,1,"ms"),{frames:[10,20],skipped:0,rows:2});
});
test("semicolon & decimal comma, skip invalid",()=>{
 const t=F.parseCSV("frame;FrameTime [ms]\n1;10,5\n2;0\n3;bad\n4;20,25\n5;-1");
 assert.deepEqual(F.extractFrames(t,1,"ms"),{frames:[10.5,20.25],skipped:3,rows:5});
});
test("tab, quoted escape, multiline",()=>{
 const t=F.parseCSV('name\tFPS\n"a""b\nc"\t50\n');
 assert.equal(t.rows[0][0],'a"b\nc');
 assert.equal(F.extractFrames(t,1,"fps").frames[0],20);
});
test("bad CSV and invalid values",()=>{
 assert.throws(()=>F.parseCSV('"unclosed'),/not closed/);
 assert.throws(()=>F.parseCSV("header"),/at least one/);
 assert.throws(()=>F.extractFrames(F.parseCSV("ms\n0\nNaN"),0,"ms"),/No positive/);
 assert.throws(()=>F.analyze([0]),/positive/);
 assert.throws(()=>F.analyze([10],-1),/positive/);
});
test("units",()=>{
 const t=F.parseCSV("FrameTimeUs\n10000");
 assert.equal(F.guessColumn(t.headers).unit,"us");
 assert.equal(F.extractFrames(t,0,"us").frames[0],10);
 assert.equal(F.extractFrames(F.parseCSV("time\n0.02"),0,"s").frames[0],20);
});
test("constant 60 FPS and one frame",()=>{
 const a=F.analyze(Array(120).fill(1000/60),60);
 assert.ok(Math.abs(a.avgFps-60)<1e-10);
 assert.ok(Math.abs(a.lowFps-60)<1e-10);assert.equal(a.spikes,0);assert.equal(a.withinBudget,100);
 assert.equal(F.analyze([20]).p99,20);
});
test("hand-calculated mean, fps, p99, budget, 1% low",()=>{
 const a=F.analyze([10,10,20,40],60);
 assert.equal(a.mean,20);assert.equal(a.avgFps,50);assert.equal(a.lowFps,25);
 assert.equal(a.spikes,1);assert.equal(a.spikeRate,25);assert.equal(a.withinBudget,50);
 assert.ok(Math.abs(a.p99-39.4)<1e-8);
});
test("slowest 1% rounds up",()=>{
 const a=F.analyze([...Array(99).fill(10),20,40]);
 assert.equal(a.lowFps,1000/30);
});
test("strict spike threshold and peak preservation",()=>{
 const a=F.analyze([10,20,20.1],100);
 assert.equal(a.spikes,1);
 assert.deepEqual(F.chartBuckets([1,50,2,3,7,1],3),[50,3,7]);
});
test("demo reproducible and paired, intentionally different",()=>{
 assert.deepEqual(F.demo("a"),F.demo("a"));
 const a=F.analyze(F.demo("a")),b=F.analyze(F.demo("b"));
 assert.equal(a.count,900);assert.equal(b.count,900);assert.ok(a.avgFps>b.avgFps);assert.ok(b.lowFps>a.lowFps);
});
