// Port of raster2nurbs 2.0 geometry.py, iges.py and core.py (MIT).
// One planar, nonperiodic, closed IGES type 126 per contour.
(() => {
  'use strict';

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  // Include the interior roots of B'(t). Control points alone overstate the size.
  function extend(bounds, s, axis) {
    const a = s[0][axis], b = s[1][axis], c = s[2][axis], d = s[3][axis];
    const A = d - 3*c + 3*b - a, B = 2*(a - 2*b + c), C = b - a;
    let lo = Math.min(a, d), hi = Math.max(a, d);
    function evaluate(t) {
      if (t > 0 && t < 1) {
        const u = 1-t, v = u*u*u*a + 3*u*u*t*b + 3*u*t*t*c + t*t*t*d;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    if (A === 0) {
      if (B !== 0) evaluate(-C/B);
    } else {
      const disc = B*B - 4*A*C;
      if (disc >= 0) {
        const q = -0.5 * (B + (B < 0 ? -1 : 1) * Math.sqrt(disc));
        evaluate(q/A);
        if (q !== 0) evaluate(C/q);
      }
    }
    bounds[axis] = Math.min(bounds[axis], lo);
    bounds[axis+2] = Math.max(bounds[axis+2], hi);
  }

  function model(loops, w, h, {width, units, origin = 'center'}) {
    check(['in', 'mm'].includes(units), 'Choose millimeters or inches.');
    check(['center', 'bbox', 'canvas'].includes(origin), 'Choose a valid origin.');
    check([w, h, width].every(x => Number.isFinite(x) && x > 0), 'Enter a positive canvas width.');
    check(loops.length, 'No closed contours to export.');
    const scale = width/w, bounds = [Infinity, Infinity, -Infinity, -Infinity];
    const curves = loops.map(({depth, segments}) => {
      const n = segments.length;
      check(n && Number.isInteger(depth) && depth >= 0, 'Invalid contour or nesting depth.');
      const ctrl = [];
      let area = 0;
      const [ox, oy] = segments[0][0];
      const cross = (p,q) => (p[0]-ox)*(q[1]-oy) - (p[1]-oy)*(q[0]-ox);
      for (let i = 0; i < n; ++i) {
        const s = segments[i];
        check(s.length === 4 && s.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1])),
          'Invalid cubic control point.');
        const end = segments[(i+1)%n][0];
        check(Math.hypot(end[0]-s[3][0], end[1]-s[3][1]) < 1e-6, 'A contour is open.');
        const [a,b,c,d] = [s[0], s[1], s[2], end].map(([x,y]) => [x*scale, (h-y)*scale]);
        extend(bounds, [a,b,c,d], 0);
        extend(bounds, [a,b,c,d], 1);
        ctrl.push(a,b,c);
        // Exact integral of 10(x dy - y dx) for this cubic in image coordinates.
        area += 6*(cross(s[0],s[1])+cross(s[2],end)) + cross(s[0],end)
              + 3*(cross(s[0],s[2])+cross(s[1],s[2])+cross(s[1],end));
      }
      check(Number.isFinite(area) && area !== 0, 'A contour has zero area.');
      ctrl.push(ctrl[0].slice());
      // Y flips on export. Exterior curves must wind CCW in CAD coordinates.
      if ((area < 0) !== (depth%2 === 0)) ctrl.reverse();
      return {depth, n, ctrl};
    });
    const [x0,y0,x1,y1] = bounds;
    const [dx,dy] = origin === 'canvas' ? [0,0] : origin === 'bbox' ? [x0,y0] : [(x0+x1)/2,(y0+y1)/2];
    for (const {ctrl} of curves) for (const p of ctrl) {
      p[0] -= dx;
      p[1] -= dy;
    }
    return {
      curves, units,
      bounds:[x0-dx,y0-dy,x1-dx,y1-dy],
      pixelBounds:[x0/scale,h-y1/scale,x1/scale,h-y0/scale]
    };
  }

  function number(x) {
    check(Number.isFinite(x) && Math.abs(x) < 1e12, 'Coordinate outside the export range.');
    return String(+x.toFixed(9));
  }
  function real(x) {
    const s = number(x);
    if (s.includes('e')) return s.replace('e','E');
    return s.includes('.') ? s : s+'.0';
  }
  function svgText({curves, units, bounds:[x0,y0,x1,y1]}) {
    const width = number(x1-x0), height = number(y1-y0);
    check(+width > 0 && +height > 0, 'Increase the output size.');
    const paths = curves.map(({ctrl}) => {
      const points = ctrl.map(([x,y]) => number(x-x0)+' '+number(y1-y));
      return 'M '+points[0]+' C '+points.slice(1).join(' ')+' Z';
    });
    return '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+units+'" height="'+height+units
      + '" viewBox="0 0 '+width+' '+height+'">\n<path fill="#000" fill-rule="evenodd" d="'
      + paths.join(' ')+'"/>\n</svg>\n';
  }

  const field = (value, size=8) => String(value).padStart(size);
  const record = (body, type, i) => body.padEnd(72)+type+field(i,7);
  const text = s => s.length+'H'+s;
  function pack(tokens, width) {
    const lines = [];
    let line = '';
    for (let i=0; i<tokens.length; ++i) {
      const entry = tokens[i]+(i+1===tokens.length ? ';' : ',');
      check(entry.length <= width, 'Oversized IGES field.');
      if (line.length+entry.length > width) {
        lines.push(line);
        line = '';
      }
      line += entry;
    }
    lines.push(line);
    return lines;
  }

  function igesText({curves, units}, name) {
    const title = 'Raster2NURBS';
    const file = (String(name || '').replace(/[^A-Za-z0-9._ -]/g,'_').trim().slice(0,48) || title)+'.igs';
    const stamp = text(new Date().toISOString().slice(0,19).replace(/[-:]/g,'').replace('T','.'));
    const D = [], P = [];
    let maxCoord = 1;
    for (const {n, depth, ctrl} of curves) {
      const de = D.length+1, start = P.length+1;
      const params = [126, 3*n, 3, 1, 1, 1, 0];
      // Fully clamped ends, interior multiplicity three for independent cubic spans.
      params.push('0.0','0.0','0.0','0.0');
      for (let j=1; j<n; ++j) params.push(j+'.0',j+'.0',j+'.0');
      params.push(n+'.0',n+'.0',n+'.0',n+'.0');
      for (let j=0; j<ctrl.length; ++j) params.push('1.0');
      for (const [x,y] of ctrl) {
        maxCoord = Math.max(maxCoord, Math.abs(x), Math.abs(y));
        params.push(real(x),real(y),'0.0');
      }
      params.push('0.0',n+'.0','0.0','0.0','1.0');
      const lines = pack(params,64);
      for (const line of lines) P.push(record(line.padEnd(65)+field(de,7),'P',P.length+1));
      const row = cells => cells.map(v=>field(v)).join('');
      D.push(record(row([126,start,0,0,depth,0,0,0,'00000000']),'D',de));
      D.push(record(row([126,0,0,lines.length,0,'','','',0]),'D',de+1));
    }
    const globals = ['1H,','1H;',text(title),text(file),text(title),text('Web'),
      32,38,6,308,15,text(title),'1.0',units==='mm' ? 2 : 1,text(units.toUpperCase()),
      1,'1.0',stamp,'0.000001',real(maxCoord),text(title),'',11,0,stamp];
    const G = pack(globals,72).map((line,i)=>record(line,'G',i+1));
    const counts = 'S'+field(1,7)+'G'+field(G.length,7)+'D'+field(D.length,7)+'P'+field(P.length,7);
    return [record(title,'S',1),...G,...D,...P,record(counts,'T',1)].join('\n')+'\n';
  }

  // Re-read the final text. A structural pass does not certify CAD operations.
  function validate(igs, {curves, units}) {
    try {
      const sections = {S:[],G:[],D:[],P:[],T:[]};
      let order = '';
      const lines = igs.split(/\r?\n/);
      if (lines[lines.length-1] === '') lines.pop();
      for (const line of lines) {
        const kind = line[72], rows = sections[kind];
        check(rows && /^[ -~]{80}$/.test(line), 'IGES record must be 80 ASCII columns.');
        if (!order.endsWith(kind)) order += kind;
        check(+line.slice(73) === rows.length+1, 'IGES record sequence error.');
        rows.push(line);
      }
      const {S,G,D,P,T} = sections;
      check(order==='SGDPT' && S.length===1 && T.length===1 && D.length===2*curves.length,
        'IGES section order or length error.');
      for (const [i,c] of Array.from('SGDP').entries()) {
        check(T[0].slice(i*8,i*8+8)===c+field(sections[c].length,7), 'IGES section count error.');
      }
      const header = G.map(s=>s.slice(0,72).trimEnd()).join('');
      check(header.startsWith('1H,,1H;,') && header.endsWith(';'), 'IGES global delimiter error.');
      const g = header.slice(8).split(',');
      check(+g[10]===1 && +g[11]===(units==='in'?1:2) && g[12]===text(units.toUpperCase()),
        'IGES scale or units changed.');
      let cursor = 0;
      for (let i=0; i<curves.length; ++i) {
        const {n,depth,ctrl} = curves[i], de = 2*i+1;
        const first = D[2*i], second = D[2*i+1], count = +second.slice(24,32);
        check(+first.slice(0,8)===126 && +second.slice(0,8)===126 && +first.slice(32,40)===depth
          && first.slice(64,72)==='00000000' && +first.slice(8,16)===cursor+1 && count>0,
          'Invalid IGES directory entry '+de+'.');
        const chunks = [];
        for (let k=0;k<count;k++) {
          const line = P[cursor++];
          check(line && line[64]===' ' && +line.slice(65,72)===de, 'Broken IGES parameter link.');
          const chunk = line.slice(0,64).trimEnd();
          check(chunk.endsWith(k===count-1?';':','), 'Split or unterminated IGES parameter.');
          chunks.push(chunk);
        }
        const values = chunks.join('').slice(0,-1).split(',')
          .map(s=>/^-?\d+(?:\.\d+)?(?:E[+-]?\d+)?$/.test(s)?Number(s):NaN);
        let j = 0;
        const expect = (x, label, tol=0) => {
          check(Math.abs(values[j++]-x)<=tol, 'IGES '+label+' mismatch on loop '+(i+1)+'.');
        };
        for (const v of [126,ctrl.length-1,3,1,1,1,0]) expect(v,'curve flags');
        for (let k=0;k<3*n+5;k++) expect(Math.max(0,Math.min(n,Math.floor((k-1)/3))),'knot');
        for (let k=0;k<ctrl.length;k++) expect(1,'weight');
        const base = j;
        let distinct = false;
        for (const [x,y] of ctrl) {
          if (values[j]!==values[base] || values[j+1]!==values[base+1]) distinct = true;
          expect(x,'X coordinate',1e-9);
          expect(y,'Y coordinate',1e-9);
          expect(0,'Z coordinate');
        }
        check(distinct && values[base]===values[j-3] && values[base+1]===values[j-2],
          'Degenerate or open IGES curve.');
        for (const v of [0,n,0,0,1]) expect(v,'parameter range or normal');
        check(j===values.length, 'Extra IGES parameters.');
      }
      check(cursor===P.length, 'Unreferenced IGES data.');
      return {ok:true, errors:[]};
    } catch (error) {
      return {ok:false, errors:[error.message]};
    }
  }

  function makeExports(loops,w,h,opt) {
    const m = model(loops,w,h,opt);
    const igs = igesText(m,opt.name);
    return {igs, svg:svgText(m), bounds:m.bounds, pixelBounds:m.pixelBounds, validation:validate(igs,m)};
  }
  makeExports.validate = (igs,loops,w,h,opt) => validate(igs,model(loops,w,h,opt));
  globalThis.makeExports = makeExports;
})();
