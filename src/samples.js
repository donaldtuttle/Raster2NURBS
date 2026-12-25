// Draw technical samples as raster images. Only their pixels enter the tracer.
function sampleBitmap(key) {
  const canvas=document.createElement('canvas');
  canvas.width=1200; canvas.height=key==='plate'?720:key==='camera'?900:1200;
  const c=canvas.getContext('2d'),tau=2*Math.PI;
  if(key==='camera'){drawCamera(c);return canvas;}
  c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);
  c.translate(600,canvas.height/2);
  const ink='#234660';
  c.fillStyle=ink;
  function disk(x,y,r){c.beginPath();c.arc(x,y,r,0,tau);c.fill();}
  function box(x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
  function repeat(n,draw){c.save();for(let i=0;i<n;i++){draw(i);c.rotate(tau/n);}c.restore();}
  if(key==='rotor'){
    disk(0,0,500);
    c.fillStyle='white';
    disk(0,0,92);
    repeat(6,()=>{
      disk(0,-156,25);
      // Swept triangular openings with radiused tips.
      c.beginPath();c.moveTo(31,-218);
      c.bezierCurveTo(85,-219,140,-184,175,-138);
      c.bezierCurveTo(188,-121,213,-123,226,-142);
      c.bezierCurveTo(267,-200,275,-268,260,-306);
      c.bezierCurveTo(252,-329,174,-374,111,-387);
      c.bezierCurveTo(94,-391,82,-380,80,-363);
      c.bezierCurveTo(74,-313,51,-273,22,-245);
      c.bezierCurveTo(11,-234,15,-218,31,-218);c.fill();
    });
    repeat(18,()=>{
      c.save();c.translate(0,-453);c.rotate(-.25);box(-52,-15,104,30,15);c.restore();
      c.save();c.rotate(tau/36);disk(0,-453,10);c.restore();
    });
  } else if(key==='plate'){
    box(-510,-267,1020,534,84);c.fillStyle='white';
    for(const x of [-428,428]) for(const y of [-185,185])disk(x,y,31);
    box(-315,-184,630,91,45.5);box(-315,93,630,91,45.5);
    disk(-258,0,37);disk(258,0,37);
    box(-170,-38,340,76,16);c.fillStyle=ink;
    box(-144,-15,288,30,10);
  } else {
    c.fillStyle='#152e42';c.fillRect(-600,-600,1200,1200);
    c.fillStyle='white';disk(0,0,500);c.fillStyle='#152e42';disk(0,0,465);
    c.fillStyle='white';disk(160,-189,67);
    for(const p of ['M-403 109L-98 -295L35 -110L65 -146L342 109L232 109L73 -43L33 1L-97 -176L-310 109Z',
      'M-255 109L-95 -102L18 54L69 8L174 109Z','M-364 158H353L307 216H-317Z','M-252 264H253L197 320H-199Z'])c.fill(new Path2D(p));
  }
  return canvas;
}

// Front elevation of a rangefinder. All surfaces, lighting and reflections
// are rasterized before the same image pipeline as a phone photo.
function drawCamera(c) {
  const ramp=(gradient,colors)=>{
    colors.forEach((s,i)=>gradient.addColorStop(i/(colors.length-1),s));
    return gradient;
  };
  const linear=(x,y,X,Y,...colors)=>ramp(c.createLinearGradient(x,y,X,Y),colors);
  const box=(x,y,w,h,r,color)=>{
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  };
  const circle=(x,y,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  };
  const chrome=(x,w)=>linear(x,0,x+w,0,'#60636a','#d6d3ca','#a7a8a7','#cdcdc6','#82878c','#3e4349');
  const bevel=linear(124,180,1070,750,'#606369','#d5d5d0','#3b3b3b','#c6c9c7','#53575d');
  const shadow=(x,y,w,h,strength)=>{
    c.save();c.translate(x,y);c.scale(w,h);
    circle(0,0,1,ramp(c.createRadialGradient(0,0,0,0,0,1),['rgba(11,20,30,'+strength+')','rgba(11,20,30,0)']));
    c.restore();
  };
  box(0,0,1200,900,0,linear(250,0,960,900,'#f4f4f2','#fff','#e7e9e8'));
  shadow(625,750,584,46,.13);shadow(601,748,509,12,.32);
  // Lugs, shutter, film dials and accessory shoe.
  for(const x of [83,1033]){
    box(x,281,84,60,21,'#474e54');box(x+3,283,78,53,18,chrome(x,84));
    box(x+12,297,60,26,9,'#f0f2f1');
  }
  for(const [x,y,w] of [[170,147,127],[355,136,108],[548,164,105],[879,137,125]]){
    box(x+7,y+16,w-14,74,5,'#1c2226');
    box(x,y,w,184-y,7,chrome(x,w));
    box(x+5,y,w-10,3,1,'#dcddd9');
    if(x!==548)for(let i=x+4;i<x+w-2;i+=5)box(i,y+6,2,172-y,0,'#161d233e');
    box(x,175,w,7,2,'#272b2e');
  }
  box(322,131,50,69,8,'#353b40');box(313,124,68,24,6,chrome(313,68));
  // The brushed aluminum shell and the leather insert.
  box(120,186,960,564,51,'#424851');
  box(123,189,954,556,49,linear(122,0,1078,0,'#656970','#c3c3be','#bfbeb7','#b8b9b5','#bdc1bf','#b3b6b6','#afb5b6','#7f8892'));
  box(123,189,954,556,49,linear(0,188,0,745,'#ffffff14','#060f1b2a','#ffffff14'));
  box(166,190,864,5,2,'#ffffff82');
  box(120,335,960,377,3,'#181919');
  box(120,340,960,368,3,linear(120,0,1080,0,'#181a1e','#35393a','#27292a','#151b20','#1c2126','#20272b','#121619'));
  box(121,341,958,365,3,linear(0,340,0,706,'#ffffff0e','#00000020','#00000050'));
  // Seeded grain is subtle so fine leather detail washes out in the preview.
  const pixels=c.getImageData(127,204,946,503);
  let seed=23;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5;
  for(let y=0;y<503;y++){
    const brush=random()*5;
    for(let x=0;x<946;x++){
      const delta=y<129?brush+random()*4:random()*17;
      for(let i=0;i<3;i++)pixels.data[4*(y*946+x)+i]+=delta;
    }
  }
  c.putImageData(pixels,127,204);
  // Optical finder, meter and accessory release.
  for(const [x,y,w,h] of [[193,223,150,82],[778,225,67,72],[872,217,137,91]]){
    box(x-4,y-3,w+8,h+8,15,bevel);
    box(x,y,w,h,13,'#161a20');
    box(x+10,y+10,w-20,h-20,6,linear(x,y,x+w,y+h,'#151d28','#647c84','#273442','#0b1119'));
    c.save();c.beginPath();c.roundRect(x+10,y+10,w-20,h-20,6);c.clip();
    c.translate(x+w*.35,y+h*.5);c.rotate(.41);box(-w*.13,-h,w*.26,h*2,1,'#e1f4ff36');c.restore();
  }
  circle(421,263,24,'#42474c');circle(421,263,21,chrome(400,42));circle(421,263,10,'#1b2024');
  // Mechanical timer arm and release button.
  circle(294,480,40,'#10151b');circle(294,476,37,chrome(257,74));
  c.save();c.translate(294,476);c.rotate(.52);
  box(-16,-6,32,115,16,'#15191d');box(-14,-6,28,111,14,chrome(-14,28));c.restore();
  circle(294,476,24,'#242930');circle(294,476,17,chrome(277,34));
  circle(903,495,26,'#0c1117');circle(903,493,23,chrome(880,46));circle(903,493,15,'#242729');
  // Stacked lens mount, focus barrel and coated glass.
  c.save();c.translate(624,493);
  shadow(13,25,298,273,.82);
  const ring=(r,color)=>circle(0,0,r,color);
  const metal=linear(-215,-196,182,217,'#575b61','#dadad4','#808387','#c3c4bd','#646a72','#d6d6d0','#60646b');
  ring(238,'#11161b');ring(234,metal);ring(221,'#292d33');ring(216,'#11171c');
  ring(206,linear(-172,-130,110,200,'#56595a','#1b1e21','#0b0e12','#262a2e'));
  ring(198,'#0b0e12');ring(187,metal);ring(178,'#16191e');
  ring(169,linear(-122,-144,118,140,'#373c41','#11151a','#292e33'));
  ring(145,'#0f1217');ring(139,'#4b4e4c');ring(136,'#090f14');
  ring(128,ramp(c.createRadialGradient(13,18,19,0,0,132),['#0b1115','#163742','#304856','#10171f']));
  ring(86,linear(-40,-70,48,76,'#71939c','#141f29','#1f2e3b','#67a5ab'));
  ring(63,'#060b10');
  c.rotate(-.39);
  box(-68,-90,103,42,17,linear(0,-93,0,-46,'#f5fbffbe','#c1e0ed3b'));
  circle(-42,-35,12,'#e0f3ff7d');
  box(-4,71,66,19,10,'#88cee457');
  c.restore();
}
