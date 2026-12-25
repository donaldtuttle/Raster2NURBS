// Run with node tests/export.cjs. No dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = {};
vm.runInNewContext(fs.readFileSync(__dirname+'/../src/export.js','utf8'), ctx);
const {makeExports} = ctx;
function close(a,b,eps=2e-9) {
  assert.equal(a.length,b.length);
  a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<eps, a+' ≠ '+b));
}
function rectangle(x,y,w,h,depth) {
  const vertices = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  return {depth,segments:vertices.map((p,i)=>[0,1,2,3].map(t=>p.map((v,k)=>v+(vertices[(i+1)%4][k]-v)*t/3)))};
}

function decode(igs, de) {
  const pd = igs.split('\n').filter(s=>s[72]==='P' && +s.slice(65,72)===de);
  const values = pd.map(s=>s.slice(0,64)).join('').trim().slice(0,-1).split(',').map(Number);
  const K = values[1], M = values[2];
  assert.deepEqual(values.slice(0,7),[126,K,3,1,1,1,0]);
  assert.equal(K%3,0);
  const knots = values.slice(7,7+K+M+2);
  const base = 7+knots.length+K+1;
  const control = Array.from({length:K+1},(_,i)=>values.slice(base+i*3,base+i*3+2));
  assert.deepEqual(control.at(-1),control[0]);
  return {control,knots};
}
// Evaluate a parsed spline independently of the writer and compare to direct Bernstein evaluation.
function deBoor({control,knots},t) {
  let span = 3;
  while (span+1<control.length && t>=knots[span+1]) ++span;
  const points = control.slice(span-3,span+1);
  for (let r=1;r<=3;r++) for (let i=3;i>=r;i--) {
    const j = span-3+i;
    const a = (t-knots[j])/(knots[j+4-r]-knots[j]);
    points[i] = points[i].map((x,k)=>points[i-1][k]*(1-a)+x*a);
  }
  return points[3];
}
const loops = [rectangle(10,10,80,60,0),rectangle(25,20,40,30,1),rectangle(30,25,20,20,2)];
const opt = {width:50, units:'mm', origin:'center', name:'👨,\n;部件<svg onload="x">'.repeat(8)};
const run = options=>makeExports(loops,100,100,{...opt,...options});
const {igs,svg,validation,bounds} = run();
assert.ok(validation.ok,validation.errors.join(','));
assert.ok(igs.trimEnd().split('\n').every(line=>/^[ -~]{80}$/.test(line)));
assert.match(svg,/width="40mm" height="30mm"/);
assert.ok(svg.includes('fill-rule="evenodd"'));
assert.equal(svg.split('M ').length-1,3);
close(bounds,[-20,-15,20,15]);
close(run().pixelBounds,[10,10,90,70]);
close(run({origin:'bbox'}).pixelBounds,[10,10,90,70]);
close(run({origin:'canvas'}).bounds,[5,15,45,45]);
close(run({origin:'bbox'}).bounds,[0,0,40,30]);
const inches = run({units:'in',width:50/25.4});
close(inches.bounds,bounds.map(x=>x/25.4));
assert.ok(inches.validation.ok && inches.igs.includes('2HIN'));
for (let i=0;i<3;i++) {
  const c = decode(igs,2*i+1).control;
  const area = c.slice(1).reduce((v,p,j)=>v+c[j][0]*p[1]-p[0]*c[j][1],0)/2;
  close([area], [1200,-300,100].slice(i,i+1));
}

// Source winding already matches the CAD winding after the Y flip.
// Controls reach 80 and 0, but the actual Y extrema are 70 and 10.
const lens = [{depth:0,segments:[[[10,40],[10,80],[90,80],[90,40]],
                               [[90,40],[90,0],[10,0],[10,40]]]}];
const curved = makeExports(lens,100,100,{...opt,origin:'canvas'});
close(curved.bounds,[5,15,45,45]);
close(curved.pixelBounds,[10,10,90,70]);
const parsed = decode(curved.igs,1);
for (let i=0;i<2;i++) for (let j=0;j<=24;j++) {
  const t = j/24, u = 1-t, weights = [u**3,3*u*u*t,3*u*t*t,t**3];
  const [x,y] = [0,1].map(k=>lens[0].segments[i].reduce((sum,p,m)=>sum+p[k]*weights[m],0));
  close(deBoor(parsed,i+t),[x*.5,(100-y)*.5]);
}

function rejects(bad) {
  assert.notEqual(bad,igs);
  const v = makeExports.validate(bad,loops,100,100,opt);
  assert.ok(!v.ok && v.errors.length);
}
rejects(igs.slice(1));
rejects(igs.trimEnd()+' \n');
rejects(igs.replace('2HMM','2HIN'));
rejects(igs.replace('126,12,3,1,1','126,12,3,1,0'));
rejects(igs.replace('0.0,0.0,0.0,0.0','0.0,0.0,0.0,1.0'));
rejects(igs.replace('       1P','       3P'));
rejects(igs.replace('-20.0','-21.0'));
rejects(igs.replace('D      6P','D      4P'));
assert.throws(()=>run({width:0}),/width/);
assert.throws(()=>run({units:'ft'}),/millimeters/);
assert.throws(()=>makeExports([],1,1,opt),/contour/);
const open = [rectangle(0,0,1,1,0)];
open[0].segments[3][3][0] += 1;
assert.throws(()=>makeExports(open,1,1,opt),/open/);
console.log('PASS: IGES framing, nesting, winding, bounds, origins, units, SVG, de Boor and damage checks.');
