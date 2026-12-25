// Distances are in original image pixels. The reference is the cleaned binary
// mask. Neither contour depth nor winding is used to reconstruct its fill.
globalThis.measureFit = (() => {
  'use strict';
  const TOO_COMPLEX = 'Too much edge detail to check. Increase the minimum feature area or crop the image.';
  const LIMIT = 500000, STEP = 0.25, FLATNESS = 1 / 64;

  // Packed line segments, with separate limits for perimeter and complexity.
  class Edges {
    constructor() {
      this.data = new Float64Array(4096);
      this.length = this.samples = 0;
    }
    add(x, y, u, v) {
      const len = Math.hypot(x - u, y - v);
      if (!len) return;
      this.samples += Math.ceil(len / STEP);
      if (this.length >= LIMIT * 4 || this.samples > 6 * LIMIT)
        throw new Error(TOO_COMPLEX);
      if (this.length === this.data.length) {
        const a = new Float64Array(2 * this.length);
        a.set(this.data);
        this.data = a;
      }
      const a = this.data, i = this.length;
      a[i] = x; a[i + 1] = y; a[i + 2] = u; a[i + 3] = v;
      this.length += 4;
    }
  }

  // Each exposed side is a unit edge. This includes the outside of a mark
  // touching the image border. All sides are directed with ink on the right.
  function pixelEdges(mask, w, h) {
    const edges = new Edges();
    for (let y = 0, i = 0; y < h; ++y) {
      for (let x = 0; x < w; ++x, ++i) {
        if (!mask[i]) continue;
        if (!y || !mask[i - w]) edges.add(x, y, x + 1, y);
        if (x + 1 === w || !mask[i + 1]) edges.add(x + 1, y, x + 1, y + 1);
        if (y + 1 === h || !mask[i + w]) edges.add(x + 1, y + 1, x, y + 1);
        if (!x || !mask[i - 1]) edges.add(x, y + 1, x, y);
      }
    }
    if (!edges.length) throw new Error('No foreground pixels to compare.');
    return edges;
  }

  function dist2(x, y, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length2)) : 0;
    return (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2;
  }

  // A Bézier is inside its control hull. Both controls must be within
  // FLATNESS of the finite chord, including in the case of a folded curve.
  function curveEdges(loops) {
    const edges = new Edges();
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    function flatten(a, b, c, d, depth) {
      if (depth > 24) throw new Error(TOO_COMPLEX);
      if (dist2(b[0], b[1], a[0], a[1], d[0], d[1]) <= FLATNESS ** 2 &&
          dist2(c[0], c[1], a[0], a[1], d[0], d[1]) <= FLATNESS ** 2) {
        edges.add(a[0], a[1], d[0], d[1]);
        return;
      }
      const e = mid(a, b), f = mid(b, c), g = mid(c, d);
      const p = mid(e, f), q = mid(f, g), m = mid(p, q);
      flatten(a, e, p, m, depth + 1);
      flatten(m, q, g, d, depth + 1);
    }
    for (const loop of loops) {
      for (const s of loop.segments) {
        if (s.length !== 4 || s.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
          throw new Error('Invalid cubic control point.');
        flatten(s[0], s[1], s[2], s[3], 0);
      }
    }
    if (!edges.length) throw new Error('No curves to compare.');
    return edges;
  }

  // Half-open scanline intervals count shared vertices exactly once. Check
  // coverage at pixel centers, XORing all contours in one operation.
  function render(edges, w, h) {
    const rows = Array.from({length: h}, () => []);
    const a = edges.data, fill = new Uint8Array(w * h);
    for (let i = 0; i < edges.length; i += 4) {
      const x = a[i], y = a[i + 1], u = a[i + 2], v = a[i + 3];
      const start = Math.max(0, Math.ceil(Math.min(y, v) - 0.5));
      const end = Math.min(h, Math.ceil(Math.max(y, v) - 0.5));
      for (let j = start; j < end; ++j)
        rows[j].push(x + (u - x) * ((j + 0.5 - y) / (v - y)));
    }
    for (let j = 0; j < h; ++j) {
      const xs = rows[j].sort((a, b) => a - b);
      if (xs.length % 2) throw new Error('Open curve detected during the fill check.');
      for (let i = 0; i < xs.length; i += 2) {
        const l = Math.max(0, Math.ceil(xs[i] - 0.5));
        const r = Math.min(w, Math.ceil(xs[i + 1] - 0.5));
        if (r > l) fill.fill(1, j * w + l, j * w + r);
      }
    }
    return fill;
  }

  // A hole is a four-connected background region disconnected from the frame.
  function holes(mask, w, h, visited, stack) {
    visited.set(mask);
    let count = 0;
    for (let i = 0; i < visited.length; ++i) {
      if (visited[i]) continue;
      let internal = true, top = 0;
      visited[i] = 1;
      stack[top++] = i;
      while (top) {
        const k = stack[--top], x = k % w;
        if (!x || x + 1 === w || k < w || k >= mask.length - w) internal = false;
        if (x && !visited[k - 1]) { visited[k - 1] = 1; stack[top++] = k - 1; }
        if (x + 1 < w && !visited[k + 1]) { visited[k + 1] = 1; stack[top++] = k + 1; }
        if (k >= w && !visited[k - w]) { visited[k - w] = 1; stack[top++] = k - w; }
        if (k < mask.length - w && !visited[k + w]) { visited[k + w] = 1; stack[top++] = k + w; }
      }
      if (internal) ++count;
    }
    return count;
  }

  // Split by segment center along the longer axis. Indexing the finite
  // segments avoids a whole-pixel rounding error or a half-pixel correction.
  function nearest(edges) {
    const a = edges.data;
    function split(start, end, level) {
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (let i = start; i < end; i += 4) {
        l = Math.min(l, a[i], a[i + 2]); r = Math.max(r, a[i], a[i + 2]);
        t = Math.min(t, a[i + 1], a[i + 3]); b = Math.max(b, a[i + 1], a[i + 3]);
      }
      const node = {l, r, t, b, start, end, left: null, right: null};
      if (end - start <= 32) return node;
      if (level > 48) throw new Error(TOO_COMPLEX);
      const axis = r - l >= b - t ? 0 : 1, sum = axis ? t + b : l + r;
      let m = start;
      for (let i = start; i < end; i += 4) {
        if (a[i + axis] + a[i + axis + 2] >= sum) continue;
        for (let j = 0; j < 4; ++j) {
          const tmp = a[i + j]; a[i + j] = a[m + j]; a[m + j] = tmp;
        }
        m += 4;
      }
      if (m === start || m === end) m = start + 4 * Math.floor((end - start) / 8);
      node.left = split(start, m, level + 1);
      node.right = split(m, end, level + 1);
      return node;
    }
    const root = split(0, edges.length, 0);
    function box2(x, y, n) {
      return Math.max(0, n.l - x, x - n.r) ** 2 + Math.max(0, n.t - y, y - n.b) ** 2;
    }
    let visits = 0;
    function search(x, y, n, best) {
      if (++visits > 150000000) throw new Error(TOO_COMPLEX);
      if (!n.left) {
        for (let i = n.start; i < n.end && best; i += 4)
          best = Math.min(best, dist2(x, y, a[i], a[i + 1], a[i + 2], a[i + 3]));
        return best;
      }
      const d1 = box2(x, y, n.left), d2 = box2(x, y, n.right);
      if (d1 < d2) {
        if (d1 < best) best = search(x, y, n.left, best);
        if (d2 < best) best = search(x, y, n.right, best);
      } else {
        if (d2 < best) best = search(x, y, n.right, best);
        if (d1 < best) best = search(x, y, n.left, best);
      }
      return best;
    }
    return (x, y) => Math.sqrt(search(x, y, root, Infinity));
  }

  function deviation(from, to) {
    const a = from.data, distance = nearest(to);
    const samples = new Float64Array(from.samples);
    let max = -1, worst, k = 0;
    for (let i = 0; i < from.length; i += 4) {
      const x = a[i], y = a[i + 1], dx = a[i + 2] - x, dy = a[i + 3] - y;
      const n = Math.ceil(Math.hypot(dx, dy) / STEP);
      for (let j = 0; j < n; ++j) {
        const u = x + dx * (j / n), v = y + dy * (j / n), d = distance(u, v);
        samples[k++] = d;
        if (d > max) { max = d; worst = [u, v]; }
      }
    }
    samples.sort();
    const p = (samples.length - 1) * 0.999, i = Math.floor(p);
    const p999 = samples[i] + (p - i) * (samples[Math.ceil(p)] - samples[i]);
    return {p999, max, worst};
  }

  return function measureFit(mask, w, h, loops) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 ||
        mask.length !== w * h || w * h > 4194304)
      throw new Error('The fit check needs a valid mask of up to 4 megapixels.');
    const source = pixelEdges(mask, w, h), curves = curveEdges(loops);
    const filled = render(curves, w, h);
    let intersection = 0, union = 0;
    for (let i = 0; i < mask.length; ++i) {
      if (mask[i] || filled[i]) ++union;
      if (mask[i] && filled[i]) ++intersection;
    }
    const iou = intersection / union;
    const visited = new Uint8Array(mask.length), stack = new Int32Array(mask.length);
    const sourceHoles = holes(mask, w, h, visited, stack);
    const renderedHoles = holes(filled, w, h, visited, stack);
    const f = deviation(curves, source), r = deviation(source, curves);
    const {max, worst} = f.max >= r.max ? f : r;
    const p = Math.max(f.p999, r.p999), notes = [];
    if (sourceHoles !== renderedHoles)
      notes.push('The mask has ' + sourceHoles + ' holes and the trace has ' + renderedHoles + '.');
    if (iou < 0.985) notes.push('Fill overlap is below 98.5%. Try increasing detail.');
    if (p > 2 || max > 5) notes.push('Edge deviation exceeds the fit limit. Inspect the marked area.');
    const grade = notes.length ? 'fail' : p > 0.75 ? 'warn' : 'pass';
    if (grade === 'warn') notes.push('Some edges differ by more than 0.75 px. Check the overlay.');
    if (grade !== 'pass' && r.p999 > 2 * f.p999)
      notes.push('A feature may be missing from the trace.');
    return {grade, iou, sourceHoles, renderedHoles, forward: f.p999, reverse: r.p999, max, worst, notes};
  };
})();
