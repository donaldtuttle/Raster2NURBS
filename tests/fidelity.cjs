'use strict';
// node tests/fidelity.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {measureFit} = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/fidelity.js'), 'utf8') + '\n({measureFit})');
function polygon(points) {
  return {depth: 0, segments: points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return [a, a, b, b];
  })};
}
function box(x, y, w, h) {
  return polygon([[x,y], [x+w,y], [x+w,y+h], [x,y+h]]);
}
function mask(w,h,test) {
  return Uint8Array.from({length: w*h}, (_, i) => +test(i % w + 0.5, Math.floor(i/w) + 0.5));
}
const inner = box(10,10,2,2), frame = box(0,0,80,80);
const source = mask(80,80,(x,y) => x < 10 || x >= 12 || y < 10 || y >= 12);
let f = measureFit(source,80,80,[inner,frame]);
assert.equal(f.grade,'pass');
assert.equal(f.sourceHoles,1);
assert.equal(f.renderedHoles,1);
assert.equal(f.iou,1);
assert.ok(f.max < 1e-10);
assert.equal(source.reduce((a,b) => a+b,0),6396);
f = measureFit(source,80,80,[frame]);
assert.equal(f.grade,'fail');
assert.equal(f.renderedHoles,0);
assert.ok(f.iou>0.999 && f.reverse>10 && f.forward===0);
f = measureFit(new Uint8Array(6400).fill(1),80,80,[frame,inner]);
assert.equal(f.grade,'fail');
assert.equal(f.renderedHoles,1);
assert.ok(f.forward>10 && f.reverse===0);
// A dropped solid feature can score >99.9% overlap. The reverse edge test
// must still flag the missing geometry, even with both hole counts at zero.
const missingDot = require('./fixtures/missing-dot.js')();
f = measureFit(missingDot.mask,missingDot.width,missingDot.height,missingDot.defective);
assert.equal(f.grade,'fail');
assert.equal(f.renderedHoles,0);
assert.equal(f.sourceHoles,0);
assert.ok(f.iou > 0.999 && f.reverse > 40 && f.forward < 1e-10 && f.worst[0] >= 190);
const slab = mask(400,400,(x,y) => x>=50 && x<350 && y>=50 && y<350);
for (const [offset,grade] of [[0,'pass'],[0.25,'pass'],[0.75,'pass'],[1,'warn'],[2,'warn'],[3,'fail']]) {
  f = measureFit(slab,400,400,[box(50+offset,50,300,300)]);
  assert.equal(f.grade,grade);
  assert.ok(Math.abs(f.forward-offset)<1e-10);
  assert.ok(Math.abs(f.reverse-offset)<1e-10);
  assert.ok(Math.abs(f.max-offset)<1e-10);
}
const ring = mask(400,400,(x,y) => {
  const r = Math.hypot(x-200,y-200);
  return r<150 && r>80;
});
function circle(r) {
  const d = r*4/3*Math.tan(Math.PI/8), a = 200;
  return {depth:0,segments:[
    [[a+r,a],[a+r,a+d],[a+d,a+r],[a,a+r]],
    [[a,a+r],[a-d,a+r],[a-r,a+d],[a-r,a]],
    [[a-r,a],[a-r,a-d],[a-d,a-r],[a,a-r]],
    [[a,a-r],[a+d,a-r],[a+r,a-d],[a+r,a]]
  ]};
}
f = measureFit(ring,400,400,[circle(150),circle(80)]);
assert.equal(f.grade,'pass');
assert.equal(f.sourceHoles,1);
assert.equal(f.renderedHoles,1);
assert.ok(f.iou > 0.998 && f.max < 0.75 && f.max > 0.4);
const island = mask(20,20,(x,y) => x<3 || x>=17 || y<3 || y>=17 || (x>=6 && x<14 && y>=6 && y<14));
f = measureFit(island,20,20,[box(0,0,20,20),box(3,3,14,14),box(6,6,8,8)]);
assert.equal(f.grade,'pass');
assert.equal(f.sourceHoles,1);
assert.equal(f.renderedHoles,1);
assert.equal(f.iou,1);
assert.ok(f.max < 1e-10);
assert.throws(() => measureFit(new Uint8Array(2),1,2,[frame]),/foreground/);
assert.throws(() => measureFit(slab,400,400,[]),/No curves/);
assert.throws(() => measureFit(slab,400,400,[box(NaN,0,40,40)]),/Invalid cubic/);
assert.throws(() => measureFit(slab,400,400,[box(0,0,1e12,40)]),/Too much/);
assert.throws(() => measureFit(mask(600,600,(x,y) => (x+y)%2),600,600,[frame]),/Too much/);
assert.throws(() => measureFit(slab,400,300,[frame]),/mask/);
f = measureFit(new Uint8Array(2048*2048).fill(1),2048,2048,[box(0,0,2048,2048)]);
assert.equal(f.grade,'pass');
assert.ok(f.max < 1e-10);
console.log('Fidelity checks passed');
