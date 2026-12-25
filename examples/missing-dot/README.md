# 99.965% overlap — and a missing dot

The large square is reproduced perfectly. The small dot disappears completely.
An overall area score barely changes, but the geometry is incomplete.

![Original mask and defective output, with enlarged crops showing the missing dot. The defective result fails the edge check despite 99.965% overlap.](comparison.svg)

Open the exact, unannotated 200 × 200 images: [original mask](original.svg) · [defective output](defective.svg).
The comparison above enlarges both images equally and adds a crop of the same
15 × 15-pixel region. The dashed box marks where the missing dot belongs; it is
an annotation, not part of the measured output.

## What the score misses

The original contains a 160 × 160-pixel square and a separate 3 × 3-pixel dot.
That is 25,600 + 9 = **25,609 foreground pixels**. The deliberately defective
output keeps only the square: **25,600 pixels**.

Overlap here means the area shared by the two shapes divided by the area covered
by either shape (intersection over union, or IoU). Blank background is excluded.

```text
25,600 / 25,609 × 100 = 99.964856...% ≈ 99.965%
```

Only nine pixels are missing, yet those nine pixels are an entire separate mark.
A high overlap score cannot tell you that every detail survived.

## Why the validator rejects it

Raster2NURBS checks boundary distances in both directions:

- **Output → original:** every edge of the remaining square has a matching edge
  in the original. This direction sees no error.
- **Original → output:** the dot's edges have no nearby match. Their nearest
  output boundary belongs to the distant square. The maximum sampled distance
  is **46.67 pixels**, exceeding the **5-pixel** failure limit. The 99.9th-percentile
  distance also exceeds its 2-pixel failure limit.

Both shapes have **zero holes**, so a hole-count check also misses this defect.
The complete control, with both square and dot, receives **100% overlap and PASS**.
The defective output receives **99.965% overlap and FAIL**. Rejecting this output
is the expected successful behavior of the validator.

## Reproduce it

Use **Node.js 22 or newer**. No npm packages, KeyShot, Maya, browser, or CAD
installation is needed. From the repository root:

```sh
node examples/missing-dot/generate.cjs
node examples/missing-dot/generate.cjs --check
```

The first command regenerates the three SVGs and [results.json](results.json)
using the shared [missing-dot fixture](../../tests/fixtures/missing-dot.js) and
the app's actual [fidelity checker](../../src/fidelity.js). The second checks that
the committed assets match the current fixture and checker, without writing files.
Both commands assert the complete control passes and the defective output fails.

Expected output from the verification command:

```text
Missing-dot example: control PASS; defective FAIL; overlap 99.965%; max edge error 46.67 px. Assets verified.
```

To run the full dependency-free suite, use Python 3.10+ and Node.js 22+:

```sh
python3 build.py --test
```

On Windows, use `py -3 build.py --test`. The suite includes the original fidelity
regression and a check that these generated visuals and metrics are current.

## Scope and limitations

This is a synthetic validation example: the test deliberately supplies incomplete
curves. It does **not** demonstrate a current bug in the tracer. The original
fixture bypasses thresholding, smoothing and minimum-feature filtering. In the app,
the comparison reference is the cleaned mask; details removed before that stage
cannot be recovered by this check. Distances here are in working-image pixels,
not millimeters. This example does not establish CAD accuracy or 3D suitability.
