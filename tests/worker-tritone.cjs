'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

// Run the real worker scripts. Cloning with a transfer list also tests that
// posting the early poster does not detach the mask needed by the tracer.
const files = ['tritone', 'prepare', 'trace', 'fidelity', 'export', 'worker'];
const messages = [];
const self = {postMessage: (data, transfer=[]) => messages.push(structuredClone(data,{transfer}))};
runInNewContext(files.map(f=>readFileSync(join(__dirname,'../src',f+'.js'),'utf8')).join('\n'),{self});
const w=32, h=24;
const gray=new Uint8Array(w*h).fill(250);
for(let y=4;y<20;y++) gray.fill(128,y*w+4,y*w+28);
for(let y=8;y<16;y++) gray.fill(14,y*w+10,y*w+22);
const expected=gray.map(v=>v===250?2:v===128?1:0);
const opt={width:32,units:'mm',origin:'center',name:'tones',minArea:4,
  tritone:true,smooth:0,autoLevels:false,low:80,high:160};
function run(toneBits, pixels=gray, extra={}) {
  messages.length=0;
  self.onmessage({data:{gray:pixels,w,h,opt:{...opt,toneBits,...extra}}});
  return messages.slice();
}

// A dark center, a midtone frame around a hole, and their union.
for(const [bits,n] of [[1,1],[2,2],[3,1]]) {
  const results=run(bits);
  assert.equal(results.length,2);
  const [poster,done]=results;
  assert.equal(poster.stage,'tones');
  assert.deepEqual(poster.tones,expected);
  assert.deepEqual(poster.mask,expected.map(t=>(bits>>t)&1));
  assert.deepEqual(poster.analysis.counts,[96,288,384]);
  assert.deepEqual(poster.analysis.levels,[80,160]);
  assert.deepEqual(done.analysis,poster.analysis);
  assert.equal(done.mask,null);
  assert.equal(done.loops.length,n);
  assert.equal(done.fit.renderedHoles,n-1);
  assert.equal(done.fit.grade,'pass');
  assert.equal(done.files.validation.ok,true);
  assert.equal(done.files.svg.match(/Z/g).length,n);
  const cached=run(bits,null,{width:64});
  assert.equal(cached.length,1);
  assert.deepEqual(cached[0].files.bounds,done.files.bounds.map(x=>2*x));
}

// Cleanup must not modify the three-tone preview.
const noisy=gray.slice();
noisy[1]=14;
const [poster,done]=run(1,noisy);
assert.equal(poster.tones[1],0);
assert.equal(poster.mask[1],0);
assert.equal(poster.analysis.removed,1);
assert.equal(done.loops.length,1);

// An empty, all-filled or absent band keeps the preview but cannot export
// geometry from the previous selection, even after a cached scale change.
for(const [bits,pixels,fill] of [[0,gray,0],[7,gray,1],[2,gray.map(v=>v===128?250:v),0]]) {
  const [preview,error]=run(bits,pixels);
  assert.equal(preview.stage,'tones');
  assert.equal(preview.tones.length,w*h);
  assert.ok(preview.mask.every(v=>v===fill));
  assert.match(error.error,/No outlines/);
  assert.equal(error.files,undefined);
  assert.ok(run(bits,null)[0].error);
}
const binary=run(1,gray,{tritone:false,ink:'dark',threshold:'manual',cutoff:80});
assert.equal(binary.length,1);
assert.deepEqual(binary[0].mask,gray.map(v=>+(v<=80)));
assert.equal(binary[0].files.validation.ok,true);
console.log('Worker tritone preview, masks, geometry, empty bands and cache checks passed.');
