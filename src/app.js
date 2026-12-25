const $ = id => document.getElementById(id);
const all = selector => Array.from(document.querySelectorAll(selector));
const icons = {
  camera:'M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm13 6a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z',
  open:'M3 17V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v1M3 19l2.6-8H23l-2.9 8.2a2 2 0 0 1-1.9 1.3H4.6A1.6 1.6 0 0 1 3 19Z',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chev:'m6 9 6 6 6-6', help:'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM9 9a3 3 0 1 1 4.4 2.7Q12 12.4 12 14m0 3v.1',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  rotor:'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0ZM12 6v.1M12 18v.1M6 12v.1M18 12v.1',
  plate:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM7 8h10M7 12h10M7 16h10',
  peak:'M2 19 10 5l4 7 3-4 6 11Z',curve:'M2 16Q12-5 22 16M2 19h3v-3H2zm17 0h3v-3h-3z',
  nodes:'M3 17h4v4H3zM17 3h4v4h-4zM7 19C16 19 8 5 17 5M5 5h7m0 14h7M7 5a1.6 1.6 0 1 0-3.2 0A1.6 1.6 0 1 0 7 5M21 19a1.6 1.6 0 1 0-3.2 0 1.6 1.6 0 1 0 3.2 0',
  mask:'M12 2a10 10 0 0 0 0 20V2a10 10 0 0 1 0 20M5 6l7 6M3 10l9 9M3 15l5 5M8 3l4 4',
  layers:'m2 8 10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  report:'M5 2h10l4 4v16H5zM14 2v6h5M9 12h6m-6 5h6',reset:'M3 4v6h6M3.6 9a8.5 8.5 0 1 1 .3 7',
  check:'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM7.5 12l3 3 6-6',
  ruler:'m2 16 14-14 6 6-14 14zM6 12l2 2m1-5 3 3m0-6 2 2m1-5 3 3',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',fit:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  arrow:'M4 12h16m-6-6 6 6-6 6',close:'m6 6 12 12M18 6 6 18',
  photo:'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm-1 14 6-6 4 4 3-3 5 5M16 8a1.5 1.5 0 1 0 0 .01Z',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Zm-4 9 3 3 5-5'
};
for(const i of all('[data-icon]')) i.outerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[i.dataset.icon]+'"/></svg>';

const presets = {logo:['auto',65,60,4],lineart:['local',50,50,12],photo:['local',50,40,20],engraving:['auto',80,90,4],halftone:['manual',40,50,25]};
let units='mm', mode='overlay', zoom=1, panX=0, panY=0, showDims=true, showNodes=false;
let img, result, path, maskCanvas, pending=false, worker, readyKey, timer, seq=0, loadID=0;
const view=$('view'), ctx=view.getContext('2d');
let engineUrl;
let isTritone=false, tonePixels=null, toneCanvas=null;
const colorIDs=['shadowColor','midColor','lightColor'];
const palette=()=>colorIDs.map(id=>$(id).value);
function clearTones(){
  tonePixels=null;toneCanvas=null;$('saveTones').disabled=true;
}
function paintTones(){
  const colors=palette().map((v,i)=>{
    $(colorIDs[i]).style.setProperty('--swatch',v);
    return parseInt(v.slice(1),16);
  });
  if(!tonePixels)return;
  if(!toneCanvas){
    toneCanvas=document.createElement('canvas');
    toneCanvas.width=img.w;toneCanvas.height=img.h;
  }
  const g=toneCanvas.getContext('2d'),pixels=g.createImageData(img.w,img.h);
  for(let i=0,j=0;i<tonePixels.length;i++,j+=4){
    const rgb=colors[tonePixels[i]];
    pixels.data[j]=rgb>>>16; pixels.data[j+1]=(rgb>>>8)&255;
    pixels.data[j+2]=rgb&255;pixels.data[j+3]=255;
  }
  g.putImageData(pixels,0,0);
  $('saveTones').disabled=false;
  draw();
}
function setTraceType(enabled,run=true){
  const changed=isTritone!==enabled;
  isTritone=enabled;
  select('traceMode','type',enabled?'tritone':'standard');
  $('standardControls').hidden=enabled;
  $('toneControls').hidden=$('toneMode').hidden=$('toneOut').hidden=!enabled;
  if(changed){
    if(enabled){
      $('minArea').dataset.previous=$('minArea').value;
      $('minArea').value=$('minArea').dataset.photo||'36';
    }else{
      $('minArea').dataset.photo=$('minArea').value;
      $('minArea').value=$('minArea').dataset.previous||'4';
    }
    clearTones();
  }
  if(run){
    setMode(enabled?'tritone':'overlay');
    queueTrace(0);
  }
}
function saveTones(){
  if(isTritone&&toneCanvas&&!$('saveTones').disabled){
    const base=settings().name;
    toneCanvas.toBlob(blob=>saveBlob(blob,base+'_tritone.png'),'image/png');
  }
}
function syncLevels(){
  for (const id of ['low','high']){
    $(id+'N').textContent=$(id).value;
    $(id).style.setProperty('--fill',(num(id)/Number($(id).max)*100)+'%');
  }
  $('toneValues').textContent=($('autoLevels').checked?'Auto · ':'')+num('low')+' / '+num('high');
}
const fmt=(v,d=4)=>Number(v.toFixed(d)).toString();
const decimal=v=>v>0 && v<.0001 ? String(+v.toPrecision(3)) : fmt(v,units==='mm'?4:6);
// Keep the physical quantity independent of any rounding in the input field.
const exactSize={};
const num=id=>exactSize[id] ?? $(id).valueAsNumber;
function useUnits(next){
  if(next===units)return;
  for(const id of ['width','tol']) {
    const value=num(id);
    if(!(value>0)) continue;
    const converted=Number((next==='in'?value/25.4:value*25.4).toPrecision(15));
    exactSize[id]=converted;
    $(id).value=Number(converted.toPrecision(8)).toString();
  }
  units=next;
  queueTrace(0);
}
const measure=v=>decimal(v)+' '+units;
function select(group,key,value) {
  for(const btn of all('#'+group+' button'))btn.setAttribute('aria-pressed',String(btn.dataset[key]===value));
}
function settings() {
  return {name:img.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)||'artwork',
    ...(isTritone?{tritone:true,smooth:num('smooth'),toneBits:Number($('tones').value),autoLevels:$('autoLevels').checked,low:num('low'),high:num('high')}:{}),
    preset:isTritone?'tritone':$('preset').value,ink:$('ink').value,threshold:$('threshold').value,cutoff:num('cutoff'),
    detail:num('detail')/100,sharpness:num('sharpness')/100,minArea:num('minArea'),width:num('width'),tol:num('tol'),units,origin:$('origin').value};
}
function progress(text,error=false) {
  $('notice').hidden=!text;
  $('notice').textContent=text;
  $('notice').className=error?'error':'';
}
function setBusy(disabled) {
  for (const id of ['igs','more','details']) $(id).disabled=disabled;
  if(disabled) hideMenus();
}
function clearStats(grade){
  $('grade').textContent=grade;$('grade').className='';
  for(const id of ['loops','holes','overlap','deviation'])$(id).textContent='—';
  $('notes').hidden=true;$('extent').textContent='';
}
function setSource(source,name,originalSize) {
  const w=source.width,h=source.height;
  const rgba=source.getContext('2d').getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h);
  for(let i=0,k=0;i<gray.length;i++,k+=4) gray[i]=(77*rgba[k]+150*rgba[k+1]+29*rgba[k+2]+128)>>8;
  img={source,name,w,h,gray,originalSize};
  // The legend describes the current bitmap even when the user opens other art.
  let darkest=255,color=[35,70,96];
  for(let i=0;i<gray.length;i++) if(gray[i]<darkest){
    darkest=gray[i];color=[rgba[4*i],rgba[4*i+1],rgba[4*i+2]];
  }
  $('legend').querySelector('i').style.background='rgb('+color.join(',')+')';
  $('name').textContent=name;$('filename').title=name;
  $('imageSize').textContent=w+' × '+h+' px'+(originalSize?' · reduced':'');
  result=path=maskCanvas=null;
  clearTones();readyKey=null;setMode(isTritone?'tritone':'overlay');resetView();
  queueTrace(0);
}
function loadExample(key) {
  loadID++;
  setTraceType(key==='camera',false);
  const names={camera:'Studio camera.png',rotor:'Brake rotor.png',plate:'Mounting plate.png',summit:'Summit badge.png'};
  setSource(sampleBitmap(key),names[key]);
}
function checkImageFile(file) {
  const mime=(file.type||'').toLowerCase().split(';')[0].trim();
  const knownName=/\.(png|jpe?g|jfif|webp|bmp|heic|heif|avif|gif|tiff?)$/i.test(file.name||'');
  const bitmap=/^image\/(png|x-png|pjpeg|jpe?g|webp|bmp|x-ms-bmp|hei[cf](-sequence)?|avif|gif|tiff)$/.test(mime);
  if(!bitmap && !((!mime||mime==='application/octet-stream')&&knownName))
    throw Error('Choose a raster image such as a PNG or JPEG.');
  if(!file.size)throw Error('This file is empty. Choose another image.');
  if(file.size>50*1024*1024)throw Error('Choose an image smaller than 50 MB.');
}
async function loadFile(file,fromCamera=false) {
  if(!file)return;
  const id=++loadID;
  let url;
  try{
    checkImageFile(file);
    progress('Opening image…');
    const picture=new Image();
    url=URL.createObjectURL(file);
    await new Promise((resolve,reject)=>{
      picture.onload=resolve;
      picture.onerror=()=>reject(Error('This browser could not read that image. Try a JPEG or PNG copy.'));
      picture.src=url;
    });
    if(id!==loadID)return;
    const W=picture.naturalWidth,H=picture.naturalHeight;
    if(!W||!H)throw Error('Could not read this image.');
    const scale=Math.min(1,4096/W,4096/H,Math.sqrt(4194304/(W*H)));
    const c=document.createElement('canvas');
    c.width=Math.floor(W*scale);c.height=Math.floor(H*scale);
    if(Math.min(c.width,c.height)<2)throw Error('This image is too narrow to trace.');
    const g=c.getContext('2d');
    if(!g)throw Error('There is not enough memory for this image. Try a smaller copy.');
    g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
    g.imageSmoothingQuality='high';g.drawImage(picture,0,0,c.width,c.height);
    if(fromCamera)setTraceType(true,false);
    setSource(c,file.name||'Pasted image.png',scale<1?[W,H]:null);
  }catch(e){if(id===loadID)progress('Image unchanged. '+(e.message||'Could not open the file.'),true);}
  finally{if(url)URL.revokeObjectURL(url);}
}
function updateControls(){
  $('manual').hidden=$('threshold').value!=='manual';
  syncLevels();
  for(const id of ['cutoff','detail','sharpness','smooth']){
    $(id+'N').textContent=$(id).value+(id==='cutoff'?'':'%');
    $(id).style.setProperty('--fill',(num(id)/Number($(id).max)*100)+'%');
  }
  select('unitSwitch','unit',units);
  for(const n of all('.unit'))n.textContent=units;
}
function resolution(opt) {
  const pitch=opt.width/img.w, required=Math.max(1,Math.ceil(opt.width/opt.tol-1e-8));
  return {pitch,required,low:required>img.w};
}
function queueTrace(delay=140) {
  updateControls();
  clearTimeout(timer);
  const token=++seq;
  if(pending && worker){worker.terminate();worker=null;readyKey=null;pending=false;}
  setBusy(true);
  const opt=settings();
  const key=JSON.stringify([opt.tritone,opt.ink,opt.threshold,opt.cutoff,opt.detail,opt.sharpness,opt.minArea,
    opt.smooth,opt.toneBits,opt.autoLevels,opt.autoLevels?null:opt.low,opt.autoLevels?null:opt.high]);
  if(isTritone&&key!==readyKey)$('saveTones').disabled=true;
  const invalid=['width','tol','minArea'].find(id=>!$(id).value||!$(id).validity.valid);
  if(invalid) {
    path=result=null;draw();
    $('budget').textContent='';clearStats('Check input');progress(invalid==='minArea'?'Enter a whole number of pixels between 0 and 100,000.':'Enter a positive width and tolerance within range.',true);return;
  }
  const {pitch,required,low}=resolution(opt);
  $('budget').className=low?'caution':'';
  $('budget').textContent=decimal(pitch)+' '+units+'/px'+(low?' · Need at least '+required.toLocaleString('en-US')+' px across for target.':' · Within resolution budget');
  clearStats('Tracing…');progress('');
  timer=setTimeout(()=>{
    if(token!==seq)return;
    const retrace=key!==readyKey || !maskCanvas;
    if(retrace){path=maskCanvas=result=null;clearTones();draw();}
    pending=true;
    const fail=msg=>{
      if(token!==seq)return;
      pending=false;readyKey=null;result=path=null;
      if(!isTritone)maskCanvas=null;
      progress(msg,true);clearStats('Check image');draw();
    };
    try{
      if(!engineUrl)engineUrl=URL.createObjectURL(new Blob([$('engine').textContent],{type:'text/javascript'}));
      if(!worker)worker=new Worker(engineUrl);
      worker.onerror=e=>{if(token!==seq)return;fail(e.message||'This browser could not start the local tracer. Try a desktop browser.');worker.terminate();worker=null;};
      worker.onmessage=({data})=>{
        if(token!==seq)return;
        if(data.error){fail(data.error);return;}
        try{
          if(data.stage==='tones'){
            tonePixels=data.tones;maskCanvas=renderMask(data.mask);
            const [low,high]=data.analysis.levels;
            $('low').value=low;$('high').value=high;
            opt.low=low;opt.high=high;
            syncLevels();paintTones();
            return;
          }
          pending=false;readyKey=key;
          if(data.mask)maskCanvas=renderMask(data.mask);
          result={...data,opt};
          path=new Path2D();
          for(const loop of data.loops){
            path.moveTo(...loop.segments[0][0]);
            for(const s of loop.segments)path.bezierCurveTo(...s[1],...s[2],...s[3]);
            path.closePath();
          }
          showStats();progress('');setBusy(false);draw();
        }catch(e){fail(e.message);}
      };
      const copy=retrace?img.gray.slice():null;
      worker.postMessage({gray:copy,w:img.w,h:img.h,opt},copy?[copy.buffer]:[]);
    }catch(e){fail(e.message);}
  },delay);
}
function renderMask(mask){
  const c=document.createElement('canvas');c.width=img.w;c.height=img.h;
  const g=c.getContext('2d'), frame=g.createImageData(c.width,c.height);
  for(let i=0,k=0;i<mask.length;i++,k+=4){
    frame.data[k]=frame.data[k+1]=frame.data[k+2]=mask[i]?0:255;frame.data[k+3]=255;
  }
  g.putImageData(frame,0,0);return c;
}
function status(){
  const {analysis,fit,opt}=result, {pitch,low}=resolution(opt);
  const notes=[...fit.notes];
  if(low) notes.push('The source pixels are too large for the target tolerance.');
  if(fit.max*pitch>opt.tol+1e-10) notes.push('The maximum sampled edge error exceeds the target tolerance.');
  if(img.originalSize)notes.push('The image was reduced from '+img.originalSize.join(' × ')+' px. Inspect small features.');
  notes.push(...analysis.notes);
  const grade=fit.grade==='fail'?'fail':notes.length?'warn':'pass';
  return {grade,notes,pitch};
}
function showStats(){
  const {fit,loops,files}=result,{grade,notes,pitch}=status();
  $('grade').className=grade;
  $('grade').textContent=({pass:'Passed',warn:'Review',fail:'Failed'})[grade];
  $('loops').textContent=loops.length;
  $('holes').textContent=fit.renderedHoles+' / '+fit.sourceHoles;
  $('overlap').textContent=(fit.iou*100).toFixed(2)+'%';
  $('deviation').textContent=measure(fit.max*pitch);
  $('notes').hidden=!notes.length;
  $('notes').textContent=notes[0]||'';
  const [x,y,X,Y]=files.bounds;
  $('extent').textContent='Artwork '+decimal(X-x)+' × '+decimal(Y-y)+' '+units;
}
function setMode(key){
  mode=key;select('modes','mode',key);
  $('legend').hidden=key!=='overlay';
  $('nodes').disabled=!['overlay','curves'].includes(key);draw();
}
function resetView(){zoom=1;panX=panY=0;draw();}
function draw() {
  if(!img)return;
  $('legend').hidden=mode!=='overlay'||!path;
  const W=view.clientWidth,H=view.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(!W||!H)return;
  if(view.width!==Math.round(W*dpr)||view.height!==Math.round(H*dpr)){view.width=Math.round(W*dpr);view.height=Math.round(H*dpr);}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  const compact=W<600||H<480;
  const scale=Math.max(.001,Math.min((W-(compact?48:122))/img.w,(H-(compact?85:122))/img.h))*zoom;
  const cx=W/2+panX,cy=H/2+panY;
  const x=cx-img.w*scale/2, y=cy-img.h*scale/2;
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  if(mode!=='curves'||!path){
    const bitmap=mode==='mask'&&maskCanvas?maskCanvas:mode==='tritone'&&toneCanvas?toneCanvas:img.source;
    ctx.imageSmoothingEnabled=scale<1.8;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(bitmap,0,0);
  }
  if(path && ['curves','overlay'].includes(mode)){
    ctx.lineJoin='round';ctx.lineWidth=(compact?1.1:1.55)/scale;
    ctx.strokeStyle=mode==='curves'?'#007b70':'#00bca9';ctx.stroke(path);
    if(showNodes) {
      const radius=(compact?1.85:2.5)/scale;
      ctx.fillStyle='#fff';ctx.strokeStyle='#046b64';ctx.lineWidth=1.25/scale;
      for(const loop of result.loops) for(const s of loop.segments){
        const [a,b]=s[0];
        if(a*scale+x<0||b*scale+y<0||a*scale+x>W||b*scale+y>H)continue;
        ctx.fillRect(a-radius,b-radius,2*radius,2*radius);
        ctx.strokeRect(a-radius,b-radius,2*radius,2*radius);
      }
    }
    if(result.fit.grade!=='pass'||result.fit.max*result.opt.width/img.w>result.opt.tol+1e-10){
      ctx.beginPath();ctx.arc(...result.fit.worst,7/scale,0,Math.PI*2);
      ctx.strokeStyle='#e36a19';ctx.lineWidth=2/scale;ctx.stroke();
    }
  }
  ctx.restore();
  if(showDims && path && ['overlay','curves'].includes(mode)){
    const [a,b,c,d]=result.files.pixelBounds;
    const left=a*scale+x,right=c*scale+x,top=b*scale+y,bottom=d*scale+y;
    const pitch=result.opt.width/img.w;
    const places=units==='mm'?2:4;
    function dim(x0,x1,m,physical){
      if(x1-x0<100) return;
      const mid=(x0+x1)/2,dist=compact?15:32;
      const label=(physical<.01?decimal(physical):physical.toFixed(places))+' '+units;
      ctx.save();ctx.translate(0,m+dist);
      ctx.font='500 '+(compact?10:12)+'px "Segoe UI", system-ui, sans-serif';
      const gap=ctx.measureText(label).width/2+8;
      ctx.strokeStyle='#8499a8';ctx.fillStyle='#405e71';ctx.lineWidth=1;
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.save();ctx.strokeStyle='#ffffffed';ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeText(label,mid,0);ctx.restore();
      ctx.fillText(label,mid,0);
      ctx.beginPath();
      for (const [pt,dir] of [[x0,1],[x1,-1]]){
        ctx.moveTo(pt,5);ctx.lineTo(pt,-dist+5);
        ctx.moveTo(pt,0);ctx.lineTo(mid-dir*gap,0);
        ctx.moveTo(pt+dir*6,2.4);ctx.lineTo(pt,0);ctx.lineTo(pt+dir*6,-2.4);
      }
      ctx.save();ctx.lineWidth=2.6;ctx.strokeStyle='#ffffff9e';ctx.stroke();ctx.restore();
      ctx.stroke();ctx.restore();
    }
    if(bottom+(compact?23:42)<H && bottom>0 && left>=0 && right<=W)dim(left,right,bottom,(c-a)*pitch);
    if(!compact && right+42<W && right>0 && top>=0 && bottom<=H){
      ctx.save();ctx.rotate(-Math.PI/2);dim(-bottom,-top,right,(d-b)*pitch);ctx.restore();
    }
  }
  $('zoomValue').textContent=Math.round(zoom*100)+'%';
}
function openPanel(key,title){
  hideMenus();
  for(const panel of ['guide','report','warning'])$(panel).hidden=panel!==key;
  $('dialogTitle').textContent=title;
  $('dialog').showModal();$('dialog').scrollTop=0;
}
function reportData(){
  const {fit,analysis,files,loops,opt}=result;
  const {grade,notes,pitch}=status();
  return {
    application:'Raster2NURBS Web 0.2.0',source:img.name,
    originalPixels:img.originalSize||[img.w,img.h],tracedPixels:[img.w,img.h],
    options:isTritone?{...opt,colors:palette(),low:analysis.levels[0],high:analysis.levels[1],selected:$('tones').selectedOptions[0].textContent}:opt,mask:analysis,units,unitsPerPixel:pitch,minimumWidthPx:resolution(opt).required,
    curves:loops.length,cubicSegments:loops.reduce((n,l)=>n+l.segments.length,0),
    bounds:files.bounds,serializer:files.validation,fitPixels:fit,
    physicalDeviation:{curveToMaskP999:fit.forward*pitch,maskToCurveP999:fit.reverse*pitch,maxSampled:fit.max*pitch},
    grade,notes,
    scope:'Fit is sampled against the cleaned binary mask. Always check dimensions, holes and planar face creation in CAD.'
  };
}
function openReport() {
  const r=reportData(),area=$('report'),f=r.fitPixels;
  area.replaceChildren();
  const rows=[
    ['Prepared bitmap',r.tracedPixels.join(' × ')+' px'],
    ...(r.options.tritone?[
      ['Traced tones',r.options.selected],['Remove detail',r.options.smooth+'%'],
      ['Tone boundaries',r.mask.levels.join(' / ')],
      ['Shadows · mids · lights',r.mask.counts.map(n=>fmt(100*n/(img.w*img.h),1)+'%').join(' · ')]
    ]:[['Foreground',r.mask.light?'Light':'Dark'],['Threshold',r.options.threshold==='local'?'Local mean':r.mask.cutoff]]),
    ['Speckles removed',r.mask.removed],
    ['Closed curves',r.curves],['Cubic segments',r.cubicSegments],
    ['Holes in mask / trace',f.sourceHoles+' / '+f.renderedHoles],
    ['Fill intersection / union',(f.iou*100).toFixed(3)+'%'],
    ['Pixel size',measure(r.unitsPerPixel)],
    ['Requested tolerance',measure(r.options.tol)],
    ['Required width',r.minimumWidthPx+' px'],
    ['Curve → mask, 99.9%',measure(r.physicalDeviation.curveToMaskP999)],
    ['Mask → curve, 99.9%',measure(r.physicalDeviation.maskToCurveP999)],
    ['Max sampled error',measure(r.physicalDeviation.maxSampled)],
    ['IGES readback',r.serializer.ok?'Passed':'Failed']
  ];
  const dl=document.createElement('dl');area.append(dl);
  for(const [a,b] of rows){
    const group=document.createElement('div'),key=document.createElement('dt'),value=document.createElement('dd');
    key.textContent=a;value.textContent=b;group.append(key,value);dl.append(group);
  }
  for(const msg of [...r.notes,r.scope]){
    const p=document.createElement('p');p.textContent=msg;area.append(p);
  }
  const actions=document.createElement('div');actions.className='actions';
  const save=document.createElement('button');save.className='accent';save.textContent='Save JSON report';save.onclick=()=>download('report');
  actions.append(save);area.append(actions);openPanel('report','Trace report');
}
function saveBlob(blob,name){
  if(!blob){progress('This browser could not create the download.',true);return;}
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function download(kind,reviewed=false) {
  hideMenus();
  if(kind==='tritone'){saveTones();return;}
  if(!result||$('igs').disabled)return;
  const {opt,files,fit}=result,{grade,notes}=status(),base=opt.name;
  if(['igs','svg'].includes(kind)&&grade!=='pass'&&!reviewed){
    $('reason').textContent=notes.join(' ')+' Inspect these curves in CAD before use.';
    $('anyway').onclick=()=>{$('dialog').close();download(kind,true);};
    openPanel('warning',grade==='fail'?'Trace checks failed':'Review before exporting');return;
  }
  if(kind==='igs'||kind==='svg'){
    saveBlob(new Blob([files[kind]],{type:kind==='igs'?'model/iges':'image/svg+xml'}),base+'.'+kind);
  }else if(kind==='report'){
    saveBlob(new Blob([JSON.stringify(reportData(),null,2)],{type:'application/json'}),base+'_report.json');
  }else{
    let target=maskCanvas;
    if(kind==='proof'){
      target=document.createElement('canvas');target.width=img.w;target.height=img.h;
      const g=target.getContext('2d');
      g.drawImage(img.source,0,0);g.lineJoin='round';g.lineWidth=Math.max(1,img.w/700);
      g.strokeStyle=({pass:'#00b699',warn:'#f59c26',fail:'#ea4528'})[grade];g.stroke(path);
      if(grade!=='pass'){
        g.beginPath();g.arc(...fit.worst,Math.max(6,img.w/120),0,2*Math.PI);g.strokeStyle='#f0472e';g.stroke();
      }
    }
    target.toBlob(blob=>saveBlob(blob,base+'_'+kind+'.png'),'image/png');
  }
}
function hideMenus() {
  for(const id of ['examples','more']){
    $(id).setAttribute('aria-expanded','false');
    $($(id).getAttribute('aria-controls')).hidden=true;
  }
}
for(const id of ['examples','more'])$(id).onclick=()=>{
  const menu=$($(id).getAttribute('aria-controls')),willOpen=menu.hidden;
  hideMenus();menu.hidden=!willOpen;$(id).setAttribute('aria-expanded',String(willOpen));
};
document.addEventListener('click',e=>{if(!e.target.closest('.pop'))hideMenus();});
$('camera').onchange=$('file').onchange=async function(){
  const file=this.files[0];
  if(!file)return;
  await loadFile(file,this.id==='camera');
  // Only clear the selection after decoding, and never clear a newer choice.
  if(this.files[0]===file)this.value='';
};
for(const b of all('[data-sample]'))b.onclick=()=>{hideMenus();loadExample(b.dataset.sample);};
for(const b of all('[data-out]'))b.onclick=()=>download(b.dataset.out);
$('igs').onclick=()=>download('igs');
$('help').onclick=()=>openPanel('guide','Using Raster2NURBS');
$('details').onclick=openReport;
$('close').onclick=$('cancel').onclick=()=>$('dialog').close();
$('dialog').addEventListener('click',e=>{
  const rect=$('dialog').getBoundingClientRect();
  if(e.target===$('dialog')&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))$('dialog').close();
});
for (const type of ['dragenter','dragover'])document.addEventListener(type,e=>{
  if($('dialog').open){e.preventDefault();return;}
  e.preventDefault();$('drop').hidden=false;
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true;});
document.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true;
  if(!$('dialog').open)loadFile(e.dataTransfer.files[0]);
});
document.addEventListener('paste',e=>{
  if(e.clipboardData?.files[0]&&!$('dialog').open) {e.preventDefault();loadFile(e.clipboardData.files[0]);}
});
function preset(){
  const [threshold,detail,sharpness,minArea]=presets[$('preset').value];
  $('threshold').value=threshold;$('detail').value=detail;$('sharpness').value=sharpness;$('minArea').value=minArea;
  $('cutoff').value=threshold==='manual'?140:128;queueTrace(0);
}
$('preset').onchange=preset;
for(const b of all('[data-type]'))b.onclick=()=>setTraceType(b.dataset.type==='tritone');
$('saveTones').onclick=saveTones;
for(const id of colorIDs)$(id).oninput=()=>{setMode('tritone');paintTones();};
$('tones').onchange=()=>{setMode('mask');queueTrace(0);};
$('smooth').oninput=()=>{setMode('tritone');queueTrace(110);};
$('autoLevels').onchange=()=>{setMode('tritone');queueTrace(0);};
for(const id of ['low','high'])$(id).oninput=()=>{
  $('autoLevels').checked=false;
  if(num('low')>=num('high')){
    if(id==='low')$('high').value=num('low')+1;
    else $('low').value=num('high')-1;
  }
  setMode('tritone');queueTrace(100);
};
$('reset').onclick=()=>{
  setTraceType(false,false);setMode('overlay');
  $('autoLevels').checked=true;$('smooth').value=55;$('tones').value=1;
  delete $('minArea').dataset.photo;
  for(const id of colorIDs)$(id).value=$(id).defaultValue;
  paintTones();
  delete exactSize.width;delete exactSize.tol;
  units='mm';$('width').value=120;$('tol').value=.1;$('origin').value='center';$('ink').value='auto';$('preset').value='logo';preset();
};
for (const id of ['detail','sharpness','minArea','width','tol','cutoff'])$(id).oninput=()=>{delete exactSize[id];queueTrace();};
for (const id of ['threshold','origin','ink'])$(id).onchange=()=>queueTrace(0);
for (const b of all('[data-unit]'))b.onclick=()=>useUnits(b.dataset.unit);
for (const b of all('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
$('nodes').onclick=()=>{$('nodes').setAttribute('aria-pressed',String(showNodes=!showNodes));draw();};
$('dims').onclick=()=>{$('dims').setAttribute('aria-pressed',String(showDims=!showDims));draw();};
function magnify(factor,x=0,y=0) {
  const newZoom=Math.max(.12,Math.min(64,zoom*factor));
  panX=x-(x-panX)*newZoom/zoom;panY=y-(y-panY)*newZoom/zoom;zoom=newZoom;draw();
}
$('fit').onclick=resetView;$('plus').onclick=()=>magnify(1.25);$('minus').onclick=()=>magnify(.8);
view.addEventListener('wheel',e=>{
  e.preventDefault();
  magnify(Math.exp(-Math.sign(e.deltaY)*.15),e.offsetX-view.clientWidth/2,e.offsetY-view.clientHeight/2);
},{passive:false});
view.ondblclick=resetView;
const touches=new Map();
function gesture(){
  const [a,b]=[...touches.values()];
  if(!b)return {x:a[0],y:a[1],d:1};
  return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
}
view.onpointerdown=e=>{
  if(touches.size>=2||e.button!==0)return;
  view.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);
};
view.onpointermove=e=>{
  if(!touches.has(e.pointerId))return;
  const a=gesture();touches.set(e.pointerId,[e.clientX,e.clientY]);const b=gesture(),r=view.getBoundingClientRect();
  panX+=b.x-a.x;panY+=b.y-a.y;magnify(b.d/a.d,b.x-r.left-r.width/2,b.y-r.top-r.height/2);
};
view.onpointercancel=view.onpointerup=view.onlostpointercapture=e=>touches.delete(e.pointerId);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')hideMenus();
  if(e.ctrlKey||e.altKey||e.metaKey||$('dialog').open||['INPUT','SELECT'].includes(e.target.tagName))return;
  const id=({n:'nodes',d:'dims',f:'fit','+':'plus','-':'minus'})[e.key.toLowerCase()];
  if(id)$(id).click();
});
new ResizeObserver(draw).observe(view);
paintTones();loadExample('rotor');
