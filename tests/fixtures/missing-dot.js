'use strict';
// Shared by the fidelity regression and the visual example.
module.exports = function missingDot() {
  const width = 200, height = 200;
  const square = {x: 0, y: 0, width: 160, height: 160};
  const dot = {x: 190, y: 190, width: 3, height: 3};
  const contains = (r, x, y) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
  const mask = Uint8Array.from({length: width * height}, (_, i) => {
    const x = i % width + 0.5, y = Math.floor(i / width) + 0.5;
    return +(contains(square, x, y) || contains(dot, x, y));
  });
  function loop(r) {
    const points = [[r.x,r.y], [r.x+r.width,r.y], [r.x+r.width,r.y+r.height], [r.x,r.y+r.height]];
    return {depth: 0, segments: points.map((a, i) => [a, a, points[(i+1)%4], points[(i+1)%4]])};
  }
  return {width, height, square, dot, mask, complete: [loop(square), loop(dot)], defective: [loop(square)]};
};
