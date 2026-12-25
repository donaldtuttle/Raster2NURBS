// Optional Node canvas adapter for tests/cad.py. The JavaScript worker runs unchanged.
'use strict';
const {createCanvas, Path2D} = require('@napi-rs/canvas');
const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const dir = process.argv[2];
if (!dir) throw Error('Run python tests/cad.py to generate fixtures in a temporary folder.');
const context = {Math, document:{createElement:()=>createCanvas(1,1)}, Path2D, self:{}};
const files = ['samples', 'tritone', 'prepare', 'trace', 'fidelity', 'export', 'worker'];
runInNewContext(files.map(f=>readFileSync(join(__dirname,'../src',f+'.js'),'utf8')).join('\n'), context);
function ring() {
  const c = createCanvas(1200,1200), g = c.getContext('2d');
  g.fillStyle='white';
  g.fillRect(0,0,1200,1200);
  for (const [radius,color] of [[480,'black'],[240,'white']]) {
    g.fillStyle=color;
    g.beginPath();
    g.arc(600,600,radius,0,Math.PI*2);
    g.fill();
  }
  return c;
}
const results = [];
for (const name of ['rotor','plate','ring','summit']) {
  const source = name==='ring'?ring():context.sampleBitmap(name);
  const w=source.width, h=source.height, pixels=source.getContext('2d').getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h);
  for(let i=0,j=0;i<gray.length;i++,j+=4)
    gray[i]=(77*pixels[j]+150*pixels[j+1]+29*pixels[j+2]+128)>>8;
  for (const units of ['mm','in']) {
    const opt = {name, width:units==='mm'?120:120/25.4, units, origin:'center', ink:'auto',
      threshold:'auto', minArea:4, detail:.65, sharpness:.6};
    let data;
    context.self.postMessage = message=>{ data=message; };
    context.self.onmessage({data:{w,h,opt,gray:units==='mm'?gray:null}});
    if (data.error) throw Error(name+' '+units+': '+data.error);
    const {files:{igs,bounds},loops,fit} = data;
    const filename = name+'-'+units+'.igs';
    writeFileSync(join(dir,filename),igs,'ascii');
    results.push({name,units,filename,bounds,loopCount:loops.length,fit});
  }
}
console.log(JSON.stringify(results));
