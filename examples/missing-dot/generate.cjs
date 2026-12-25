'use strict';
// Run from any directory. No npm dependencies, browser or renderer required.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fixture = require('../../tests/fixtures/missing-dot.js')();
const {measureFit} = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../src/fidelity.js'), 'utf8') + '\n({measureFit})');
const {width, height, mask, complete, defective, dot} = fixture;
const control = measureFit(mask, width, height, complete);
const failure = measureFit(mask, width, height, defective);
const foreground = mask.reduce((a, b) => a + b, 0);
assert.equal(foreground, 25609);
assert.equal(control.grade, 'pass');
assert.equal(control.iou, 1);
assert.ok(control.max < 1e-10);
assert.equal(failure.grade, 'fail');
assert.ok(Math.abs(failure.iou - 25600 / 25609) < 1e-12);
assert.equal(failure.sourceHoles, 0);
assert.equal(failure.renderedHoles, 0);
assert.ok(failure.forward < 1e-10 && failure.reverse > 40 && failure.max > 5);
assert.ok(failure.worst[0] >= dot.x && failure.worst[1] >= dot.y);
const percent = (failure.iou * 100).toFixed(3);
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function svg(w, h, title, description, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title desc">\n<title id="title">${escape(title)}</title>\n<desc id="desc">${escape(description)}</desc>\n${body}\n</svg>\n`;
}
// Draw source pixels as exact horizontal runs; output paths use the actual
// cubic control points sent to measureFit. Neither image is hand-drawn.
function maskDrawing() {
  let out = '';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width;) {
      if (!mask[y * width + x]) { x++; continue; }
      const start = x;
      while (x < width && mask[y * width + x]) x++;
      out += `<rect x="${start}" y="${y}" width="${x-start}" height="1"/>`;
    }
  }
  return `<g fill="#16263b" shape-rendering="crispEdges">${out}</g>`;
}
function curvesDrawing(loops) {
  return `<g fill="#16263b">${loops.map(loop => {
    const start = loop.segments[0][0];
    const d = `M ${start.join(' ')} ` + loop.segments.map(s => `C ${s.slice(1).flat().join(' ')}`).join(' ') + ' Z';
    return `<path d="${d}"/>`;
  }).join('')}</g>`;
}
const sourceDrawing = maskDrawing(), outputDrawing = curvesDrawing(defective);
const white = '<rect width="200" height="200" fill="white"/>';
const original = svg(width, height, 'Original: square and dot', '200 by 200 pixels. A 160 by 160 solid square and a separate 3 by 3 dot at coordinates 190,190.', white + sourceDrawing);
const output = svg(width, height, 'Defective output: dot omitted', 'Intentionally incomplete geometry contains only the 160 by 160 square.', white + outputDrawing);
function panel(x, title, subtitle, drawing, missing) {
  const expected = missing ? `<rect x="${dot.x}" y="${dot.y}" width="${dot.width}" height="${dot.height}" fill="none" stroke="#b42318" stroke-width="0.25" stroke-dasharray="0.5 0.4"/>` : '';
  return `<g transform="translate(${x} 0)">
    <text x="0" y="100" font-size="22" font-weight="700">${title}</text>
    <text x="0" y="125" font-size="15" fill="#526174">${subtitle}</text>
    <g transform="translate(0 145) scale(1.8)">${white}${drawing}<rect width="200" height="200" fill="none" stroke="#9aa8b7" stroke-width="0.6"/><rect x="185" y="185" width="15" height="15" fill="none" stroke="#b42318" stroke-width="0.8"/></g>
    <text x="0" y="537" font-size="15">Bottom-right crop · 15 × 15 source pixels</text>
    <svg x="0" y="553" width="120" height="120" viewBox="185 185 15 15">${white}${drawing}${expected}<rect x="185" y="185" width="15" height="15" fill="none" stroke="#9aa8b7" stroke-width="0.2"/></svg>
    <text x="140" y="593" font-size="19" font-weight="700" fill="${missing ? '#b42318' : '#16263b'}">${missing ? 'Dot missing' : 'Dot present'}</text>
    <text x="140" y="620" font-size="15">${missing ? 'Dashed box = expected location' : '3 × 3 pixels = 9 pixels'}</text>
  </g>`;
}
const comparison = svg(880, 790, `${percent}% overlap, but the dot is missing`, 'Original on the left and deliberately defective output on the right, with enlarged crops. The original contains nine pixels absent from the output. The fidelity checker rejects the missing geometry.',
  `<rect width="880" height="790" fill="#f3f6fa"/>
  <g font-family="Arial, Helvetica, sans-serif" fill="#16263b">
  <text x="40" y="47" font-size="29" font-weight="700">${percent}% overlap. One whole detail lost.</text>
  ${panel(40, 'Original mask', '25,609 foreground pixels', sourceDrawing, false)}
  ${panel(480, 'Defective output', '25,600 foreground pixels', outputDrawing, true)}
  <rect x="40" y="700" width="800" height="59" rx="8" fill="#fff0ed"/>
  <text x="58" y="725" font-size="18" font-weight="700" fill="#b42318">FAIL · maximum sampled edge error: ${failure.max.toFixed(2)} px (limit: 5 px)</text>
  <text x="58" y="747" font-size="15">The square matches perfectly. The dot has no matching output boundary.</text>
  </g>`);
const report = {
  example: 'missing-dot', width, height,
  sourceForegroundPixels: foreground, outputForegroundPixels: 25600, missingPixels: 9,
  overlapDefinition: 'intersection / union of foreground pixels; background excluded',
  control, defective: failure
};
const files = {'original.svg': original, 'defective.svg': output, 'comparison.svg': comparison, 'results.json': JSON.stringify(report, null, 2) + '\n'};
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--check'), 'Usage: node generate.cjs [--check]');
for (const [name, content] of Object.entries(files)) {
  const target = path.join(__dirname, name);
  if (args[0] === '--check') assert.equal(fs.readFileSync(target, 'utf8'), content, `${name} is stale; run node examples/missing-dot/generate.cjs`);
  else fs.writeFileSync(target, content);
}
console.log(`Missing-dot example: control PASS; defective FAIL; overlap ${percent}%; max edge error ${failure.max.toFixed(2)} px. Assets ${args[0] === '--check' ? 'verified' : 'generated'}.`);
