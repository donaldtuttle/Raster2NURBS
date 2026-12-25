/* Grayscale, Otsu, local mean threshold, border polarity and component filter.
   Source pixel coordinates are retained throughout the browser pipeline. */
globalThis.prepareMask = (() => {
  function otsu(gray) {
    const hist = new Uint32Array(256);
    let sum = 0, a = 0, left = 0, best = -1, cutoff = -1;
    for (let i = 0; i < gray.length; ++i) { hist[gray[i]]++; sum += gray[i]; }
    for (let t = 0; t < 255; ++t) {
      a += hist[t]; left += t * hist[t];
      const b = gray.length - a;
      if (!a || !b) continue;
      const between = a * b * (left / a - (sum - left) / b) ** 2;
      if (between > best) { best = between; cutoff = t; }
    }
    if (cutoff < 0) throw Error('This image has no contrast. Choose a picture with distinct shapes.');
    return cutoff;
  }
  // Filter ink only. Do not fill white holes or remove inner islands by area of a parent.
  function clean(mask,w,h,minimum) {
    if (minimum <= 1) return 0;
    const queue = new Uint32Array(mask.length);
    let removed = 0;
    for (let i=0;i<mask.length;++i) {
      if (mask[i] !== 1) continue;
      let end = 1;
      queue[0] = i; mask[i] = 2;
      for (let n=0;n<end;n++) {
        const p = queue[n], x = p % w;
        const a = x === 0 ? 0 : -1, b = x === w-1 ? 0 : 1;
        for (let r = Math.max(p-w,x);r <= Math.min(p+w,mask.length-1); r+=w) {
          for (let k=r+a;k<=r+b;k++) if (mask[k] === 1) { queue[end++] = k; mask[k] = 2; }
        }
      }
      if (end < minimum) {
        removed++;
        for (let n=0;n<end;n++) mask[queue[n]]=0;
      }
    }
    for (let i=0;i<mask.length;i++) if (mask[i]) mask[i]=1;
    return removed;
  }
  function local(gray,mask,w,h) {
    const W=w+1, integral=new Uint32Array(W*(h+1)), r=25;
    for (let y=0;y<h;++y) {
      let line=0;
      for (let x=0;x<w;++x) {
        line+=gray[y*w+x];
        integral[(y+1)*W+x+1]=integral[y*W+x+1]+line;
      }
    }
    for (let y=0;y<h;++y) {
      const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
      for (let x=0;x<w;++x) {
        const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);
        const sum=integral[y1*W+x1]-integral[y0*W+x1]-integral[y1*W+x0]+integral[y0*W+x0];
        mask[y*w+x] = gray[y*w+x]+10 < sum/((x1-x0)*(y1-y0));
      }
    }
  }
  return function prepareMask(gray,w,h,opt) {
    if (gray.length!==w*h || w*h>4194304 || w<2 || h<2) throw Error('Choose a different image size.');
    if(opt.tritone){
      const {tones,mask,levels,counts}=tritone(gray,w,h,opt);
      const removed=clean(mask,w,h,opt.minArea);
      return {mask,tones,levels,counts,removed,notes:[]};
    }
    let cutoff=otsu(gray), border=0, dark=0, area=0;
    const margin=Math.max(1,Math.round(.01*Math.min(w,h))), notes=[];
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const isDark=gray[y*w+x]<=cutoff;
      area+=isDark;
      if(x<margin || y<margin || x>=w-margin || y>=h-margin){border++;dark+=isDark;}
    }
    const light=opt.ink==='auto' ? dark/border>.5 : opt.ink==='light';
    if(opt.ink==='auto' && (Math.abs(dark/border-.5)<.3 || light!==(area>gray.length/2)))
      notes.push('Check the mask. Artwork near the border can confuse automatic ink selection.');
    if(light){gray=gray.map(v=>255-v);cutoff=otsu(gray);}
    const mask = new Uint8Array(gray.length);
    if (opt.threshold==='manual') cutoff=opt.cutoff;
    if (opt.threshold==='local'){
      local(gray,mask,w,h);
      notes.push('Local threshold can hollow out wide strokes. Inspect the mask or switch to Auto.');
    } else for(let i=0;i<mask.length;i++) mask[i]=gray[i]<=cutoff;
    const removed=clean(mask,w,h,opt.minArea);
    if(!mask.includes(1) || !mask.includes(0)) throw Error('No distinct foreground. Change the threshold, reduce the speckle filter or choose another image.');
    return {mask,removed,cutoff,light,notes};
  };
})();
