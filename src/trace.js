// Browser tracer. Pixel corners are integer coordinates, +Y points down.
// This implementation needs only the binary mask. No native tracer or DOM.
globalThis.traceMask = (() => {
  'use strict';
  const dx = [1,0,-1,0], dy = [0,1,0,-1];
  const hypot = Math.hypot;
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
  const diff = (a,b) => [a[0]-b[0],a[1]-b[1]];
  const len = p => hypot(p[0],p[1]);
  const offset = (p,v,t) => [p[0]+t*v[0],p[1]+t*v[1]];
  const unit = p => { const d = len(p)||1; return [p[0]/d,p[1]/d]; };
  const line = (a,b) => [a,offset(a,diff(b,a),1/3),offset(b,diff(a,b),1/3),b];
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  function tooBusy() {
    throw Error('Too many edges to trace. Crop the image, remove speckles or simplify the mask.');
  }

  // Trace oriented unit edges, keeping ink on the right. At a diagonal
  // touch the left turn makes ink 8-connected and paper 4-connected.
  // Every row is an exact containment scan through pixel centers. A stack
  // gives nesting depth without comparing every loop to every other loop.
  function follow(mask,w,h,visit) {
    const stride = w+1, mark = new Uint16Array(stride*h);
    const ink = (x,y) => x>=0 && y>=0 && x<w && y<h && mask[y*w+x];
    let n=0, edges=0;
    const stack=[];
    for (let row=0;row<h;row++) {
      let last=0;
      for (let col=0;col<=w;col++) {
        const next=col<w ? mask[row*w+col] : 0;
        if (next===last) continue;
        if (next!==0 && next!==1) throw Error('Expected a binary 0/1 mask.');
        last=next;
        let id=mark[row*stride+col];
        if (!id) {
          if (++n>8192) tooBusy();
          id=n;
          const sx=col, sy=row+next, sd=next?3:1;
          let x=sx,y=sy,d=sd;
          const path=[];
          do {
            if (++edges>500000) tooBusy();
            path.push([x,y]);
            if (d&1) mark[(d===1?y:y-1)*stride+x]=id;
            x+=dx[d]; y+=dy[d];
            const xL=x-(d>=2?1:0), yL=y-(d===0 || d===3?1:0);
            const xR=xL-dy[d], yR=yL+dx[d];
            if (ink(xL,yL)) {
              if (!ink(xR,yR)) path[path.length-1].pinchNext=true;
              d=(d+3)&3;
            } else if (!ink(xR,yR)) d=(d+1)&3;
          } while (x!==sx || y!==sy || d!==sd);
          visit(path,stack.length);
        }
        if (stack[stack.length-1]===id) stack.pop(); else stack.push(id);
      }
      if (stack.length) throw Error('An outline could not be closed. Check the mask.');
    }
  }

  // Least-squares circle through the midpoints of the crossed edges.
  // Accept only when the whole contour agrees within raster uncertainty.
  function circle(path,detail) {
    const n=path.length;
    if (n<24) return null;
    let cx=0,cy=0;
    for (const p of path) { cx+=p[0]; cy+=p[1]; }
    cx/=n; cy/=n;
    let xx=0,xy=0,yy=0,xr=0,yr=0;
    for (let i=0;i<n;i++) {
      const a=path[i],b=path[(i+1)%n];
      const x=.5*(a[0]+b[0])-cx, y=.5*(a[1]+b[1])-cy, r2=x*x+y*y;
      xx+=x*x; xy+=x*y; yy+=y*y; xr+=x*r2; yr+=y*r2;
    }
    const det=2*(xx*yy-xy*xy);
    if (det<=0) return null;
    const u=(xr*yy-yr*xy)/det,v=(yr*xx-xr*xy)/det;
    cx+=u; cy+=v;
    let r=Math.sqrt((xx+yy)/n+u*u+v*v);
    if (!(r>2.5)) return null;
    const limit=.83-.14*detail;
    let low=0,high=Infinity;
    for (let i=0;i<n;i++) {
      const a=path[i],b=path[(i+1)%n];
      const x=(a[0]+b[0])/2-cx,y=(a[1]+b[1])/2-cy;
      if (Math.abs(hypot(x,y)-r)>limit || a.pinchNext) return null;
      // If an exact radius interval separates the two adjacent pixel
      // centers at every edge, prefer its midpoint over the mean radius.
      const offset=a[0]===b[0]?Math.abs(x):Math.abs(y);
      low=Math.max(low,x*x+y*y+.25-offset);
      high=Math.min(high,x*x+y*y+.25+offset);
    }
    if (low<high) r=Math.sqrt((low+high)/2);
    const m=r>120?8:4, angle=2*Math.PI/m, k=4/3*Math.tan(angle/4);
    const segs=[];
    let a=[cx+r,cy];
    for (let i=1;i<=m;i++) {
      const b=i===m?segs[0][0]:[cx+r*Math.cos(i*angle),cy+r*Math.sin(i*angle)];
      segs.push([a,offset(a,[cy-a[1],a[0]-cx],k),offset(b,[cy-b[1],b[0]-cx],-k),b]);
      a=b;
    }
    return segs;
  }

  // Suppress one-pixel stairs by comparing the turn over two lengths.
  function corners(path,sharp) {
    const n=path.length;
    const score=new Float32Array(n), locks=new Uint8Array(n);
    const r=Math.min(3,Math.floor(n/4)), s=Math.min(7,Math.floor(n/4));
    function turn(i,k) {
      const a=diff(path[i],path[(i+n-k)%n]),b=diff(path[(i+k)%n],path[i]);
      return 1-clamp(dot(a,b)/(len(a)*len(b)||1),-1,1);
    }
    const threshold=1-Math.cos(1.36-.83*sharp);
    for (let i=0;i<n;i++) {
      const a=path[(i+n-1)%n],p=path[i],b=path[(i+1)%n];
      if (a[0]===b[0] || a[1]===b[1]) continue;
      const v=.48*turn(i,r)+.52*turn(i,s);
      if (v>=threshold || (turn(i,2)===1 && v>.32)) score[i]=v+.1*turn(i,2);
    }
    for (let i=0;i<n;i++) if (score[i]) {
      let best=true;
      for (let k=1;k<=2;k++) {
        const prev=(i+n-k)%n,next=(i+k)%n;
        if (score[i]<score[prev] || score[i]<score[next] ||
            (score[i]===score[prev] && prev<i) || (score[i]===score[next] && next<i)) best=false;
      }
      if (best) locks[i]=1;
    }
    return locks;
  }

  function smooth(path,locks,detail) {
    const n=path.length, out=[];
    const radius=detail>.85?2:detail>.45?3:4;
    const weights=[[1],[2,1],[6,4,1],[20,15,6,1],[70,56,28,8,1]];
    for (let i=0;i<n;i++) {
      let r=0;
      while (r<radius && !locks[(i+n-r)%n] && !locks[(i+r)%n]) r++;
      if (!r) { out.push(path[i]); continue; }
      const weight=weights[r];
      let x=path[i][0]*weight[0], y=path[i][1]*weight[0];
      for (let d=1;d<=r;d++) {
        const a=path[(i+n-d)%n], b=path[(i+d)%n];
        x+=(a[0]+b[0])*weight[d]; y+=(a[1]+b[1])*weight[d];
      }
      out.push([x/(1<<(2*r)),y/(1<<(2*r))]);
    }
    return out;
  }

  // Given a run between two detected corners, fit a straight line to
  // edge midpoints. Intersect adjacent lines to recover oblique vertices
  // instead of preserving the arbitrary phase of the pixel staircase.
  function polishLines(path,p,cuts,locks,detail) {
    const n=path.length, fits=[];
    const limit=.69-.16*detail;
    for (let j=1;j<cuts.length;j++) {
      const first=cuts[j-1],last=cuts[j], size=last-first;
      fits.push(null);
      if (size<6 || !locks[first%n] || !locks[last%n] ||
          path[(first+n-1)%n].pinchNext || path[(last+n-1)%n].pinchNext) continue;
      let x=0,y=0,xx=0,xy=0,yy=0;
      for (let i=first;i<last;i++) {
        const a=path[i%n],b=path[(i+1)%n];
        const u=(a[0]+b[0])/2,v=(a[1]+b[1])/2;
        x+=u; y+=v; xx+=u*u; xy+=u*v; yy+=v*v;
      }
      x/=size; y/=size;
      const angle=.5*Math.atan2(2*(xy-size*x*y),xx-yy-size*(x*x-y*y));
      const u=-Math.sin(angle), v=Math.cos(angle), z=u*x+v*y;
      let max=0;
      for (let i=first;i<last;i++) {
        const a=path[i%n],b=path[(i+1)%n];
        max=Math.max(max,Math.abs(u*(a[0]+b[0])/2+v*(a[1]+b[1])/2-z));
      }
      if (max<=limit) fits[j-1]=[u,v,z];
    }
    const m=fits.length;
    for (let j=0;j<m;j++) {
      const a=fits[(j+m-1)%m],b=fits[j];
      if (!a || !b) continue;
      const d=a[0]*b[1]-a[1]*b[0];
      if (Math.abs(d)<.16) continue;
      const pos=[(a[2]*b[1]-b[2]*a[1])/d,(a[0]*b[2]-b[0]*a[2])/d];
      const i=cuts[j];
      if (len(diff(pos,p[i]))<.87) p[i]=pos;
    }
    return fits.map((f,j)=>f && [cuts[j],cuts[j+1]].every(i=>
      Math.abs(f[0]*p[i%n][0]+f[1]*p[i%n][1]-f[2])<.08));
  }

  // Fit piecewise cubic Beziers with shared tangent directions at smooth
  // joins. Each least-squares solve has two unknowns, the handle lengths.
  // Reproject onto the curve before subdividing to reduce parameter bias.
  function fit(path,detail,sharp) {
    const n=path.length, bends=[];
    for (let i=0;i<n;i++) {
      const a=path[(i+n-1)%n],b=path[(i+1)%n];
      if (a[0]!==b[0] && a[1]!==b[1]) bends.push(i);
    }
    const orthogonal = bends.every((i,j)=>(bends[(j+1)%bends.length]+n-i)%n>=2);
    if ((bends.length===4 || orthogonal) && !path.some(a=>a.pinchNext)) {
      if (bends.length>60000) tooBusy();
      return bends.map((i,k)=>line(path[i],path[bends[(k+1)%bends.length]]));
    }
    const round=circle(path,detail);
    if (round) return round;
    const locks=corners(path,sharp);
    // Separate the two visits to a diagonal contact. The shift always
    // points into the paper quadrant, leaving a narrow ink bridge.
    for (let i=0;i<n;i++) if (path[(i+n-1)%n].pinchNext) {
      const a=path[(i+n-1)%n],b=path[(i+1)%n],q=path[i];
      q[0]=(a[0]+2*q[0]+b[0])*.25;
      q[1]=(a[1]+2*q[1]+b[1])*.25;
      locks[i]=1;
    }
    const p=smooth(path,locks,detail), cuts=[];
    for (let i=0;i<n;i++) if (locks[i]) cuts.push(i);
    if (!cuts.length) cuts.push(0);
    if (cuts.length===1) cuts.push((cuts[0]+Math.floor(n/2))%n);
    cuts.sort((a,b)=>a-b); cuts.push(cuts[0]+n);
    const straightRuns=polishLines(path,p,cuts,locks,detail);
    const arc=new Float64Array(n+1), ts=new Float64Array(n+1), segs=[];
    for (let i=1;i<=n;i++) arc[i]=arc[i-1]+len(diff(p[i%n],p[i-1]));
    const dist=i=>i<n?arc[i]:arc[n]+arc[i-n];
    const eps=.23+1.05*(1-detail)**1.32;
    // A low error on the smoothed path can still hide a poorly placed
    // line or arc. Also constrain the distance from original grid vertices.
    // Leave some margin for the independent flattened-curve fit check.
    const edgeLimit=.73+(.65-detail)*(detail<.65?.56:.14);
    function tangent(i,dir) {
      i=i%n;
      const oneSided=locks[i];
      function end(sign) {
        if (oneSided && sign!==dir) return p[i];
        let j=i;
        for (let k=0;k<Math.min(6,Math.floor(n/4));k++) {
          j=(j+n+sign)%n;
          if (locks[j]) break;
        }
        return p[j];
      }
      return unit(diff(end(1),end(-1)));
    }
    function solve(lo,hi) {
      if (segs.length>60000) tooBusy();
      const a=p[lo%n],b=p[hi%n],chord=diff(b,a), length=len(chord);
      const span=hi-lo, total=dist(hi)-dist(lo);
      if (span===1) { if (length>1e-8) segs.push(line(a,b)); return; }
      let straight=length>1e-6, last=0;
      for (let k=1;k<span;k++) {
        const d=diff(p[(lo+k)%n],a);
        const t=dot(d,chord)/(length*length||1);
        if (t<last || t>1 || Math.abs(d[0]*chord[1]-d[1]*chord[0])>Math.min(.32,eps)*length) straight=false;
        if (straight) {
          const [rx,ry]=path[(lo+k)%n];
          if (Math.abs((rx-a[0])*chord[1]-(ry-a[1])*chord[0])>edgeLimit*length) straight=false;
        }
        last=t;
        ts[k]=(dist(lo+k)-dist(lo))/(total||1);
      }
      if (straight) { segs.push(line(a,b)); return; }
      const u=tangent(lo,1),v=tangent(hi,-1);
      const uv=dot(u,v);
      ts[0]=0; ts[span]=1;
      let split=Math.floor(span/2),best=Infinity;
      if (length>1e-6 && total<2.2*length) for (let pass=0;pass<5;pass++) {
        let aa=0,ab=0,bb=0,ax=0,bx=0;
        for (let k=1;k<span;k++) {
          const q=p[(lo+k)%n],t=ts[k],s=1-t;
          const c=3*s*s*t,d=-3*s*t*t,f=t*t*(3-2*t);
          const x=q[0]-a[0]-f*chord[0],y=q[1]-a[1]-f*chord[1];
          aa+=c*c; ab+=c*d*uv; bb+=d*d;
          ax+=c*(x*u[0]+y*u[1]); bx+=d*(x*v[0]+y*v[1]);
        }
        const det=aa*bb-ab*ab;
        let l=length/3,r=l;
        if (det>1e-12) {
          l=clamp((ax*bb-bx*ab)/det,length*.08,length*.95);
          r=clamp((bx*aa-ax*ab)/det,length*.08,length*.95);
        }
        const c=offset(a,u,l),d=offset(b,v,-r);
        let maxErr=-1, at=1;
        for (let k=1;k<span;k++) {
          const t=ts[k],s=1-t,q=p[(lo+k)%n];
          const x=s*s*s*a[0]+3*s*s*t*c[0]+3*s*t*t*d[0]+t*t*t*b[0]-q[0];
          const y=s*s*s*a[1]+3*s*s*t*c[1]+3*s*t*t*d[1]+t*t*t*b[1]-q[1];
          const vx=3*(s*s*(c[0]-a[0])+2*t*s*(d[0]-c[0])+t*t*(b[0]-d[0]));
          const vy=3*(s*s*(c[1]-a[1])+2*t*s*(d[1]-c[1])+t*t*(b[1]-d[1]));
          // Use only the normal component. A tangential displacement
          // represents a parameter change, not a geometric fit error.
          const raw=path[(lo+k)%n];
          const cross=(x+q[0]-raw[0])*vy-(y+q[1]-raw[1])*vx;
          const normal2=cross*cross/(vx*vx+vy*vy||1);
          const err=Math.max(x*x+y*y, normal2*(eps*eps)/(edgeLimit*edgeLimit));
          if (err>maxErr) { maxErr=err; at=k; }
          ts[k]=clamp(t-(x*vx+y*vy)/(vx*vx+vy*vy||1),ts[k-1],ts[k+1]);
        }
        if (maxErr<=eps*eps) { segs.push([a,c,d,b]); return; }
        if (maxErr>=best*.999) break;
        best=maxErr; split=at;
        if (maxErr>64*eps*eps) break;
      }
      const min=Math.ceil(span*.2);
      split=lo+clamp(split,min,span-min);
      solve(lo,split); solve(split,hi);
    }
    for (let k=1;k<cuts.length;k++) {
      if (straightRuns[k-1]) segs.push(line(p[cuts[k-1]],p[cuts[k]%n]));
      else solve(cuts[k-1],cuts[k]);
    }
    return segs;
  }

  return function traceMask(mask,w,h,opt={}) {
    if (!(w>0 && h>0 && Number.isInteger(w) && Number.isInteger(h) && mask.length===w*h && w*h<=4194304)) throw Error('Invalid mask dimensions.');
    const detail=clamp(opt.detail??.65,0,1),sharp=clamp(opt.sharpness??.6,0,1);
    if (!Number.isFinite(detail) || !Number.isFinite(sharp)) throw Error('Invalid trace settings.');
    let count=0;
    const loops=[];
    follow(mask,w,h,(path,depth)=>{
      const segments=fit(path,detail,sharp);
      count+=segments.length;
      if (count>60000) tooBusy();
      if (segments.length<2) throw Error('An outline collapsed. Increase detail or remove tiny speckles.');
      loops.push({depth,segments});
    });
    if (!loops.length) throw Error('No outlines found. Adjust the threshold or try the opposite polarity.');
    return loops;
  };
})();
