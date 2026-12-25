// Geometry can be reused for physical dimension and origin changes.
let cached;
self.onmessage = ({data}) => {
  const {gray,w,h,opt}=data;
  try {
    if(gray) {
      cached=null;
      const {mask,tones,...analysis}=prepareMask(gray,w,h,opt);
      // The poster is useful even if the selected mask has no CAD boundaries.
      if(tones) {
        self.postMessage({stage:'tones',tones,analysis,mask},[tones.buffer]);
        if(!mask.includes(1)||!mask.includes(0))
          throw Error('No outlines in this selection. Choose another tone or adjust the boundaries.');
      }
      const loops=traceMask(mask,w,h,opt);
      if(!loops.length) throw Error('No closed curves found. Try lowering the speckle filter.');
      const fit=measureFit(mask,w,h,loops);
      cached={loops,analysis,fit,mask};
    }
    if(!cached) throw Error('Reopen the image to trace it again.');
    const {loops,mask,analysis,fit}=cached;
    const files=makeExports(loops,w,h,opt);
    if(!files.validation.ok) throw Error('IGES validation failed. '+files.validation.errors.join(' '));
    self.postMessage({files,loops,analysis,fit,mask:gray&&!opt.tritone?mask:null});
  }catch(e){self.postMessage({error:e.message||String(e)});}
};
