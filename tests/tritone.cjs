'use strict';
const assert=require('node:assert/strict');
require('../src/tritone.js');

const sample=Uint8Array.of(0,74,75,76,100,175,176,255);
const manual={autoLevels:false,low:75,high:175,smooth:0};
for(let bits=0;bits<=7;bits++) {
  const {mask,tones,counts,levels}=tritone(sample,4,2,{...manual,toneBits:bits});
  assert.deepEqual(levels,[75,175]);
  assert.deepEqual([...tones],[0,0,0,1,1,1,2,2]);
  assert.deepEqual(counts,[3,3,2]);
  assert.deepEqual([...mask],Array.from(tones,t=>bits&(1<<t)?1:0));
}
assert.throws(()=>tritone(sample,4,2,{...manual,high:75}),/cutoff/);
assert.throws(()=>tritone(sample,4,2,{...manual,low:-1}),/cutoff/);
assert.throws(()=>tritone(sample,4,2,{...manual,high:255}),/cutoff/);
assert.throws(()=>tritone(sample,7,6),/dimensions/);
assert.throws(()=>tritone(sample,4,2,{toneBits:8}),/selection/);
assert.throws(()=>tritone(sample,4,2,{smooth:101}),/Smoothing/);

const three=Uint8Array.of(20,20,20,110,110,110,110,225,225);
const auto=tritone(three,3,3,{smooth:0});
assert.deepEqual(auto.counts,[3,4,2]);
assert.deepEqual(auto.levels,[65,167]);
const binary=Uint8Array.of(0,255,0,255,0,255,0,255);
assert.deepEqual(tritone(binary,4,2).counts,[4,0,4]);
for(const v of [0,1,50,128,210,254,255]){
  const flat=tritone(new Uint8Array(700).fill(v),35,20,{smooth:100});
  assert.equal(flat.counts[v<=84?0:v<=169?1:2],700);
  if(v<255) {
    const near=tritone(Uint8Array.of(v,v+1),2,1,{smooth:0});
    assert.ok(near.levels[0]<near.levels[1] && near.levels[0]>=0 && near.levels[1]<=254);
    assert.notEqual(near.tones[0],near.tones[1]);
  }
}

// Seeded grain over broad vertical shapes. Smoothing should reduce speckles
// without shifting either high-contrast boundary by more than one pixel.
let seed=0x7fa8;
const w=480,h=196,field=Uint8Array.from({length:w*h},(_,i)=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return [50,129,205][Math.floor((i%w)/160)]+((seed>>>16)%99)-49;
});
const saved=field.slice();
const raw=tritone(field,w,h,{smooth:0}),filtered=tritone(field,w,h);
const errors=res=>res.tones.reduce((n,v,i)=>n+Number(v!==Math.floor((i%w)/160)),0);
assert.ok(errors(raw)>5000);
assert.ok(errors(filtered)<errors(raw)/10);
for(let x=0;x<w;x++) {
  let n=0;
  for(let y=0;y<h;y++) n+=Number(filtered.tones[x+y*w]===Math.floor(x/160));
  assert.ok(n>h/2,'Edge moved at column '+x);
}
assert.deepEqual(field,saved);
assert.deepEqual(filtered,tritone(field,w,h,{smooth:55,autoLevels:true,toneBits:1}));
assert.deepEqual(filtered,tritone(field,w,h,{smooth:55,autoLevels:false,low:filtered.levels[0],high:filtered.levels[1]}));
console.log('Tritone tests passed, including all eight band combinations. Noisy pixels misclassified before/after smoothing:',errors(raw),errors(filtered));

// Check the sliding median against an independent, clamped window on
// quantized noise, including corners and the last row and column.
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const testScope={};
const code=readFileSync(require.resolve('../src/tritone.js'),'utf8');
runInNewContext(code.replace('return function tritone(', 'globalThis.check=simplify; return function tritone('),testScope);
const labels=Uint8Array.from({length:23*17},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%3;});
for(const r of [1,2,5]){
  const out=labels.slice();
  testScope.check(out,23,17,r,new Uint8Array(labels.length));
  for(let y=0;y<17;y++)for(let x=0;x<23;x++){
    const values=[];
    for(let i=y-r;i<=y+r;i++)for(let j=x-r;j<=x+r;j++)
      values.push(labels[Math.max(0,Math.min(16,i))*23+Math.max(0,Math.min(22,j))]);
    assert.equal(out[y*23+x],values.sort()[values.length>>1]);
  }
}
