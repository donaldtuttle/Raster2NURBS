# Raster2NURBS

[**Open Raster2NURBS**](https://donaldtuttle.github.io/Raster2NURBS/) · [Standalone HTML](Raster2NURBS.html) · [Sample IGES](examples/BrowserRotor.igs) · [Test results](TESTING.md)

Turn a photo into three flat colors, or trace artwork into closed 2D curves at a chosen physical scale. Save the image as a PNG, export an SVG, or import the IGES curves into CAD to make a planar face and extrude it. Image processing runs on your device. No sign-in is required.

## Simplify a photo

1. On an iPhone, open the link in Safari and tap **Take photo**. This starts in **Tritone**. For a saved picture, tap **Open**, select the picture, then choose **Tritone** under Trace settings.
2. Move **Remove detail** to the right to reduce texture and small specks. Start at 55% and compare **Source** with **Tritone**. Stronger smoothing also removes small openings.
3. Tap the three swatches to choose colors. The app finds the shadow, midtone and highlight boundaries automatically. Expand **Tone boundaries** to place the cutoffs yourself.
4. Tap **Save PNG** to keep the full three-tone image at working resolution. Very flat images can use fewer than three colors.
5. For CAD, choose one or two bands in **Trace** and inspect **Mask**. Adjacent selected areas merge. Use separate exports for individual bands. The palette only affects the PNG. If the trace needs review, you can still save the PNG.

Try **Examples → Camera · Tritone** without opening a photo. This is the three-color PNG exported from the built-in camera illustration.

<img src="examples/TritoneCamera.png" alt="A vintage camera simplified to dark navy shadows, blue midtones and cream highlights" width="560">

## Try the brake rotor

1. Choose **Examples → Brake rotor**. Switch to **Standard** for the five tracing presets.
2. Switch among **Source**, **Mask**, **Overlay** and **Curves**. Zoom in on a slot and toggle **Nodes** to see the joints between cubic spans. Drag to pan. Use **F** to fit, **D** for dimensions and **N** for nodes.
3. Look for **50 closed curves** and **49 holes** in both the mask and the trace. A 120 mm image with blank margins gives a rotor about 100 mm across.
4. Choose **Export IGES**. In CAD, check the outside diameter, select the boundaries, create a planar face and extrude it 3 mm. The small round vents, slots and mounting holes should stay open.

The included [Chrome export](examples/BrowserRotor.igs) produced a valid solid in Open Cascade. The rotor is for practice only.

## Trace your own artwork

On an iPhone, open the hosted app in Safari and tap **Open** to select a picture from Photos or Files. A document preview can leave the controls inactive. Image processing stays on your device.

Open, paste or drop a PNG, JPEG, WebP or BMP. The app also accepts HEIC, HEIF, AVIF, GIF and TIFF if the browser can decode them. If a photo fails to open, try a JPEG or PNG copy. High-contrast graphics work best. Transparency is composited over white. The five presets are starting points for Logo, Line art, Photo, Engraving and Halftone.

- **Check the mask first.** Choose Dark or Light if automatic foreground detection picks the background. Artwork that reaches the border can fool the detector. Manual cutoff applies after any light-to-dark inversion. Local mean can help with uneven lighting, but it can turn solid areas into outlines.
- **Choose which marks to keep.** Minimum feature area removes small disconnected ink regions, measured in pixels. Set it to zero to keep all dots. Check the count removed in the full report. Higher detail may generate many more segments. Corner sharpness governs how readily the tracer keeps corners.
- **Set the physical size.** Canvas width includes all the margins of the image. The dimensions beside the traced shape indicate the actual curve bounds. Changing units converts the width and tolerance. The origin may be the center of the artwork, its lower-left corner or the bottom left of the canvas.
- **Read the checks.** The tolerance is an advisory target. Changing it updates the warning, without changing geometry. For 120 mm at 0.05 mm per pixel, the source should be at least 2,400 pixels across. Inspect the orange marker when a sampled edge misses the fit limit. **View full report** includes both directions of edge error and the IGES readback result.
- **Choose an output.** IGES contains one planar, degree-3 Type 126 spline per closed contour. The output menu also saves an even-odd SVG at the artwork bounds, PNG proof and mask images, and a JSON report. Files with failed fit checks require an explicit review step to export curves. A failed IGES serialization check blocks downloads.

## Why 99.965% overlap can still fail

A large square can match perfectly while a separate nine-pixel dot disappears.
The area score barely changes, but the boundary check catches the missing detail.
See the [missing-dot visual example](examples/missing-dot/README.md) for the original,
deliberately defective output, enlarged crops, and a reproducible PASS/FAIL check.

![Original square and dot compared with defective output missing the dot; enlarged crops show why 99.965% overlap still fails.](examples/missing-dot/comparison.svg)

## Scope

The web app adapts the MIT-licensed raster2nurbs 2.0.0 Python project. It uses its own JavaScript contour tracer and cubic fitter at working resolution. It omits the original upsampling and morphology stages, external tracing libraries, and optional composite export. Its curve counts, coordinates and fit scores can differ from the Python tool.

The checks measure agreement with the cleaned mask. A poor threshold can produce a clean trace of the wrong object. Counts alone cannot prove that each opening is in the correct position. Check for crossings, fine features, corners and scale in CAD before relying on the output. A photograph cannot supply missing depth or perspective calibration.

**Limits.** Inputs up to 50 MiB are accepted. Large images are reduced to fit 4,194,304 working pixels and 4,096 pixels per side. A warning and the original size appear in the report when reduced. The tracer limits work to 500,000 exposed pixel sides, 8,192 loops and 60,000 cubic spans. Crop busy images or reduce isolated noise. Tall and wide images can benefit from cropping before import.

**Privacy.** The app uses a worker in the same tab. The tracing code uses no external packages, telemetry or uploads. Save your results before closing the tab. The IGES and the JSON report include the input name.

## Build and GitHub Pages

The portable HTML includes its styles, worker and all four demo drawings. No installation is needed to use the built app. Edit the files in `src/`. The Python standard library assembles identical copies in the root and in `docs/index.html`. Use Python 3.10+ for the build and Node.js 22+ for the tests.

```sh
python3 build.py --test
```

On Windows use `py -3 build.py --test`. For a build without Node.js use `py -3 build.py`.

GitHub Pages serves **main → /docs**. When changing the app, run the build and commit both HTML copies with the source changes. The docs folder contains only the app and a .nojekyll file. Keep private artwork and test files out of the repository.

See [TESTING.md](TESTING.md) for the browser and CAD checks and [LICENSE](LICENSE) for reuse.
