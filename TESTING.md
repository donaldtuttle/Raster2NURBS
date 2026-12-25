# Browser and CAD verification

For a visual explanation of the dropped-feature regression, see
[99.965% overlap — and a missing dot](examples/missing-dot/README.md).
It uses the same fixture as `tests/fidelity.cjs`, with an intact PASS control,
an intentionally defective FAIL output, and generated SVGs and JSON results.
`node examples/missing-dot/generate.cjs --check` verifies the committed artifacts;
this check also runs in `python3 build.py --test`.

## Photo simplification in 0.2.0

A 512 × 600 JPEG was loaded through **Take photo** in a 390 px Chrome layout using a file chooser. It was also loaded through **Open image** in a full browser tab. Both activated the expected preview. A physical iPhone, native camera capture and iOS Safari downloads still need device testing.

- The default 55% setting produced 16 holes in the shadow mask and 16 in the fitted trace, with 99.80% overlap. At 100% it left eight in each, with 99.87% overlap. The resolution warning remained correct for this small image at 120 mm canvas width and 0.1 mm tolerance.
- Changing **Trace** to **Shadows + midtones** produced 60 holes in both mask and trace. The two PNG downloads before and after that change were byte-identical. Each contained exactly three colors.
- The [camera illustration export](examples/TritoneCamera.png) has 1,200 × 900 pixels and three colors. The default shadow trace passed with 14 of 14 openings and 99.89% filled overlap in Chrome.
- Automated tests cover band selection, manual limits, mono and binary inputs, smoothing, preview transfer and export after changing scale. Empty selections leave the image available and block stale geometry.

Smoothing changes the reference mask itself. High overlap measures agreement with that mask. It cannot establish how much of the original photograph was preserved. Some combinations of detail and thresholds still generate small features that fail the hole check. Inspect the overlay before exporting.

## Mobile import update 0.1.1

The Open control uses a native file input across the entire tap area. The browser picker was exercised in desktop Chrome using layouts 320, 390 and 430 pixels wide. Each imported the mounting plate PNG and completed a trace with nine holes. Selecting the same file a second time also succeeded. The import tests check type validation, including HEIC, HEIF, and missing file types. They do not simulate native photo decoding on iOS. Testing on a physical iPhone remains outstanding.

## Chrome download from version 0.1

The included files are outputs of the built-in **Brake rotor** example, downloaded from Chrome with default settings.

| Output | Result |
| --- | --- |
| [IGES](examples/BrowserRotor.igs) | 50 closed cubic curves, 49 openings |
| [SVG](examples/BrowserRotor.svg) | 50 closed paths within one even-odd path element, matching physical bounds |
| [PNG proof](examples/BrowserRotor.png) | 1,200 × 1,200 pixels |
| [JSON report](examples/BrowserRotor.json) | 99.8302% filled overlap, 0.08954 mm maximum sampled edge error |

Open Cascade imported the downloaded IGES, built a single planar face with 49 internal boundaries and extruded it into one valid 99.984 × 99.984 × 3 mm solid. No stitching or curve refitting was used. The exported file contains curves only. The CAD test performs the extrusion.

To repeat the check on these saved artifacts with Python and cadquery-ocp installed, run the following command from the project root.

```sh
python3 tests/browser_output.py
```

During the local browser test, a second design, the mounting plate, was exported as a PNG mask and loaded again through **Open image**. It retained 11 loops and all nine holes, including a solid island within the central cutout. Chrome also displayed the node overlay, converted between millimeters and inches, and requested review when tolerance was set to 0.05 mm at 120 mm canvas width. Layouts were inspected in desktop Chrome at phone and tablet widths. Native iOS Safari and local file launching were not independently tested. The Chrome preview used local HTTP with the same HTML bytes as the standalone file.

## Automated tests

```sh
python3 build.py --test
```

Node tests run without npm dependencies. They cover foreground detection, manual and local thresholding, disconnected speckles, nested outlines, edge deviations, hole loss, extra holes, and a dropped feature despite more than 99.9% filled overlap. Every nonempty 4 × 4 mask was checked for finite cubic points and exact loop closure. This small-mask sweep checks closure only. Export tests also cover physical units, origin, winding, knot evaluation with de Boor's algorithm and damaged IGES records.

## Optional CAD integration suite

Tested with cadquery-ocp 7.8.1.1.post1 and @napi-rs/canvas 0.1.100. These packages are development dependencies only. Use a separate environment for testing.

```sh
python3 -m pip install cadquery-ocp==7.8.1.1.post1
npm install --no-save --no-package-lock @napi-rs/canvas@0.1.100
python3 tests/cad.py
```

The suite feeds four synthetic images through the application worker using a Node canvas adapter. It serializes each in both mm and inches at the same physical scale. It checks all eight files using an independent IGES reader. For every file it checks the import, closed wires, degree, plane, nesting, bounds, face construction, extrusion validity and volume. The table reports counts per unit setting.

| Fixture | Closed loops | Holes | Valid solids at 3 mm | Mask overlap |
| --- | ---: | ---: | ---: | ---: |
| Brake rotor | 50 | 49 | 1 | 99.827% |
| Mounting plate | 11 | 9 | 2 | 99.966% |
| Ring | 2 | 1 | 1 | 99.962% |
| Summit badge | 7 | 1 | 6 | 99.845% |

All eight imports passed. Geometry bounds after import agreed with the traced model to within 0.001 mm. This figure measures file transfer accuracy only. Browser and Node canvas rasterizers can produce slightly different edge pixels and fitted curves.

## Fit grading

The reference is the working mask after thresholding and speckle removal. The fitter follows pixel boundaries, reconstructs closed cubic chains and normalizes winding for export. The comparison rasterizes the curves with even-odd fill at pixel centers and counts enclosed background regions with four-way connectivity. Overlap is the area of intersection divided by the area of union. The bidirectional edge test flattens cubic spans to 1/64 pixel chord tolerance and samples both sets of edges at intervals up to 1/4 pixel.

- A changed hole count, overlap below 98.5%, either 99.9th percentile above 2 pixels, or sampled maximum above 5 pixels fails the geometric check.
- A 99.9th percentile above 0.75 pixels gives a review warning. The interface also flags source-resolution limits, a maximum above the requested tolerance, downsampling and preparation warnings.
- IGES readback is separate. It checks records, section counts, directory references, entity flags, knots, control coordinates, weights, seams and parameter ranges.

The demonstrations do not certify arbitrary new artwork. Verify the imported curves in the intended CAD application.
