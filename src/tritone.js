/* Three-band photo preparation. Runs in the tracing worker, at image resolution.
   The preview is always all three bands. toneBits only changes the trace mask. */
globalThis.tritone = (() => {
  'use strict';

  // Grayscale guided filter. Fit a local gain and bias to each neighborhood
  // and average those coefficients before applying them to the source.
  // Small variations are damped more than edges with high local contrast.
  // Running column sums keep time linear even for wide smoothing windows.
  function smoothPhoto(src,w,h,amount) {
    if (!amount) return src;
    const t = amount/100;
    const r = Math.max(1,Math.round(Math.min(w,h)*0.021*t*t + 2*t));
    const regularizer = (4 + 70*t)**2;
    const n = src.length;
    const gain = new Float32Array(n), bias = new Float32Array(n);
    const out = new Uint8Array(n);
    const colA = new Float64Array(w), colB = new Float64Array(w);
    for (let pass=0;pass<2;pass++) {
      colA.fill(0); colB.fill(0);
      for (let y=-r;y<h;y++) {
        const add=(y+r)*w, remove=(y-r-1)*w;
        for (let x=0;x<w;x++) {
          if (add<n) {
            const i=add+x, v=src[i];
            colA[x]+=pass ? gain[i] : v;
            colB[x]+=pass ? bias[i] : v*v;
          }
          if (remove>=0) {
            const i=remove+x, v=src[i];
            colA[x]-=pass ? gain[i] : v;
            colB[x]-=pass ? bias[i] : v*v;
          }
        }
        if (y<0) continue;
        const rows=Math.min(h,y+r+1)-Math.max(0,y-r);
        let a=0,b=0;
        for (let x=-r;x<w;x++) {
          if (x+r<w) { a+=colA[x+r]; b+=colB[x+r]; }
          if (x>r) { a-=colA[x-r-1]; b-=colB[x-r-1]; }
          if (x<0) continue;
          const i=y*w+x, size=rows*(Math.min(w,x+r+1)-Math.max(0,x-r));
          if (!pass) {
            const mean=a/size, variance=Math.max(0,b/size-mean*mean);
            const k=variance/(variance+regularizer);
            gain[i]=k; bias[i]=(1-k)*mean;
          } else {
            out[i]=Math.min(255,Math.max(0,Math.round((a*src[i]+b)/size)));
          }
        }
      }
    }
    return out;
  }

  // A small median filter after quantization removes isolated flecks and
  // pinholes. Count the two extreme bands in a sliding window. If neither
  // takes a majority the median is the midtone. Clamp at the image edges.
  function simplify(tones,w,h,r,out) {
    const dark=new Uint16Array(w), light=new Uint16Array(w);
    const half=(2*r+1)**2/2;
    function row(y,sign) {
      const start=Math.min(h-1,Math.max(0,y))*w;
      for(let x=0;x<w;x++) {
        const level=tones[start+x];
        if(level===0)dark[x]+=sign;
        if(level===2)light[x]+=sign;
      }
    }
    for(let y=-r;y<r;y++)row(y,1);
    for(let y=0;y<h;y++) {
      row(y+r,1);
      let a=dark[0]*r,b=light[0]*r;
      for(let i=0;i<r;i++){a+=dark[i];b+=light[i];}
      for(let x=0;x<w;x++) {
        const add=Math.min(w-1,x+r),drop=Math.max(0,x-r);
        a+=dark[add]; b+=light[add];
        out[y*w+x]=a>half?0:b>half?2:1;
        a-=dark[drop]; b-=light[drop];
      }
      row(y-r,-1);
    }
    tones.set(out);
  }

  // Three-class Otsu. Consider only occupied levels. In empty gaps choose
  // the central cutoff, so the manual controls have room on either side.
  function autoLevels(values) {
    const hist=new Uint32Array(256);
    for(let i=0;i<values.length;i++) hist[values[i]]++;
    const levels=[], count=[0], sum=[0];
    for(let v=0;v<256;v++) if(hist[v]) {
      const k=levels.length;
      levels.push(v);
      count.push(count[k]+hist[v]);
      sum.push(sum[k]+v*hist[v]);
    }
    const end=levels.length;
    if (end===1) return [84,169];
    if (end===2) {
      const [a,b]=levels, d=b-a;
      if (d===1) return a<128 ? [a,a+1] : [a-1,a];
      return [a+Math.floor(d/3),a+Math.floor(2*d/3)];
    }
    let best=-Infinity,lo=1,hi=2;
    for(let i=1;i<end-1;i++) {
      const base=sum[i]**2/count[i];
      for(let j=i+1;j<end;j++) {
        const score=base+(sum[j]-sum[i])**2/(count[j]-count[i])+
          (sum[end]-sum[j])**2/(count[end]-count[j]);
        if (score>best) { best=score; lo=i; hi=j; }
      }
    }
    const midpoint=k=>Math.floor((levels[k-1]+levels[k])/2);
    return [midpoint(lo),midpoint(hi)];
  }

  // Keep binary artwork binary. Otherwise a few interpolated edge pixels
  // could become an entire band when the source has only two values.
  function isBinary(src) {
    let second=-1;
    for(let i=1;i<src.length;i++) if(src[i]!==src[0]) {
      if(second<0) second=src[i];
      else if(src[i]!==second) return false;
    }
    return true;
  }

  return function tritone(gray,w,h,opt={}) {
    if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||
        w*h>4194304||gray.length!==w*h) throw Error('Invalid photo dimensions.');
    const {smooth=55,toneBits=1}=opt;
    if (!Number.isInteger(smooth)||smooth<0||smooth>100) throw Error('Smoothing must be between 0 and 100.');
    if (!Number.isInteger(toneBits)||toneBits<0||toneBits>7) throw Error('Invalid tone selection.');
    const pixels=smoothPhoto(gray,w,h,smooth);
    const [low,high]=opt.autoLevels===false ? [opt.low,opt.high] : autoLevels(smooth && isBinary(gray) ? gray : pixels);
    if (!Number.isInteger(low)||!Number.isInteger(high)||low<0||high>254||low>=high)
      throw Error('Set the dark cutoff below the light cutoff.');
    const tones=new Uint8Array(gray.length), mask=new Uint8Array(gray.length), counts=[0,0,0];
    for (let i=0;i<gray.length;i++) {
      const value=pixels[i];
      tones[i]=value<=low ? 0 : value<=high ? 1 : 2;
    }
    const side=Math.min(w,h);
    const radius=Math.round(side*.012*(smooth/100)**3);
    if(radius)simplify(tones,w,h,radius,mask);
    for(let i=0;i<tones.length;i++) {
      const tone=tones[i];
      mask[i]=(toneBits>>tone)&1;
      counts[tone]++;
    }
    return {tones,mask,levels:[low,high],counts};
  };
})();
