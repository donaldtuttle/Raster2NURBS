// Run with Node. No browser, native library or test framework required.
'use strict';
const assert=require('node:assert/strict');
require('../src/trace.js');
require('../src/fidelity.js');
function bits(w,h,test) {
  return Uint8Array.from({length:w*h},(_,i)=>+!!test(i%w,Math.floor(i/w)));
}
function check(loops) {
  for (const {depth,segments} of loops) {
    assert(Number.isInteger(depth) && depth>=0);
    assert(segments.length>=2);
    segments.forEach((s,i)=>{
      assert.equal(s.length,4);
      for (const p of s) assert(p.length===2 && p.every(Number.isFinite));
      assert.deepEqual(s[3],segments[(i+1)%segments.length][0]);
    });
  }
}
function fixture(w,h,test,depths) {
  const mask=bits(w,h,test), saved=mask.slice();
  const loops=traceMask(mask,w,h);
  assert.deepEqual(mask,saved);
  check(loops);
  assert.deepEqual(loops.map(l=>l.depth),depths);
  const fit=measureFit(mask,w,h,loops);
  assert.equal(fit.grade,'pass',JSON.stringify(fit));
  return loops;
}
const annulus=fixture(400,400,(x,y)=>{
  const d=Math.hypot(x-200,y-200);
  return d>80 && d<=150;
},[0,1]);
assert(annulus.every(l=>l.segments.length<=8));
const nested=fixture(100,90,(x,y)=>{
  const d=Math.max(Math.abs(x-47),Math.abs(y-40));
  return d<=37 && (d>29 || d<=20 && (d>10 || d<=3));
},[0,1,2,3,4]);
assert(nested.every(l=>l.segments.length===4));
const asymmetric=fixture(100,90,(x,y)=>x<90 && y<16 || x<16 && y<47,[0]);
assert.equal(asymmetric[0].segments.length,6);
assert.deepEqual(asymmetric[0].segments.map(s=>s[0]),[[0,0],[90,0],[90,16],[16,16],[16,47],[0,47]]);
const diamond=fixture(500,500,(x,y)=>Math.abs(x-218)+Math.abs(y-201)<=200,[0]);
assert.equal(diamond[0].segments.length,4);
fixture(600,600,(x,y)=>{
  const d=Math.hypot(x-200,y-200);
  return (d>55 && d<=110) ||
    (x>=340 && x<=520 && y>=120 && y<=300) ||
    [5,8,12,18].some((r,i)=>Math.hypot(x-120-i*90,y-470)<=r) ||
    (x>=60 && x<=540 && y>=558 && y<=562);
},[0,0,1,0,0,0,0,0]);
fixture(50,50,(x,y)=>x===y,[0]);
fixture(1,1,()=>true,[0]);
assert.throws(()=>traceMask(new Uint8Array(9),3,3),/No outlines/);
assert.throws(()=>traceMask(new Uint8Array(9),2,3),/dimensions/);
assert.throws(()=>traceMask(new Uint8Array([255]),1,1),/binary/);
assert.throws(()=>traceMask(bits(200,200,(x,y)=>!(x%2 || y%2)),200,200),/Too many/);
// Exhaustive small masks exercise the two ways a contour can cross a
// diagonal contact, narrow slits, nested holes and border clipping.
for (let m=1;m<65536;m++) {
  const mask=Uint8Array.from({length:16},(_,i)=>(m>>i)&1);
  check(traceMask(mask,4,4));
}
console.log('Trace checks passed, including closure on all 65,535 nonempty 4×4 masks.');
