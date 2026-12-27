const fs=require("node:fs");
const path=require("node:path");
const root=__dirname,src=path.join(root,"src"),dist=path.join(root,"dist");
fs.mkdirSync(dist,{recursive:true});
for(const f of ["index.html","style.css","core.js","app.js"])fs.copyFileSync(path.join(src,f),path.join(dist,f));
console.log("Built static app in dist/");
