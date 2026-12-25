"""Optional CAD integration test. Run from the project root with python tests/cad.py.

Requires Node.js with @napi-rs/canvas (tested with 0.1.100) and Python
with cadquery-ocp (tested with 7.8.1.1.post1). No network or GUI is used.
Each IGES is re-read by Open Cascade. Determine nesting from imported geometry
alone, then make a planar face for each filled region and extrude it by 3 mm.
"""
import json
from math import isclose
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from OCP.BRepAdaptor import BRepAdaptor_Curve
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepClass import BRepClass_FaceClassifier
from OCP.BRepGProp import BRepGProp
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism
from OCP.Bnd import Bnd_Box
from OCP.GProp import GProp_GProps
from OCP.GeomAbs import GeomAbs_BSplineCurve
from OCP.IFSelect import IFSelect_RetDone
from OCP.IGESControl import IGESControl_Reader
from OCP.TopAbs import TopAbs_EDGE, TopAbs_IN, TopAbs_SOLID, TopAbs_WIRE
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.gp import gp_Pln, gp_Vec


# Number of boundaries at each depth and nominal ink dimensions in mm,
# for 120 mm of full canvas (1200 pixels). The plate has a central island.
CASES = {
    'rotor':  ([1, 49], 100, 100),
    'plate':  ([1, 9, 1], 102, 53.4),
    'ring':   ([1, 1], 96, 96),
    'summit': ([1, 1, 5], 100, 100),
}
HEIGHT = 3.0


def verify(condition, message):
    if not condition:
        raise AssertionError(message)


def parts(shape, kind):
    iterator = TopExp_Explorer(shape, kind)
    while iterator.More():
        yield iterator.Current()
        iterator.Next()


def box(shape):
    bounds = Bnd_Box()
    BRepBndLib.AddOptimal_s(shape, bounds, False, False)
    return bounds.Get()


def evaluate(path, fixture):
    counts, width, height = CASES[fixture['name']]
    fit = fixture['fit']
    verify(fit['grade'] != 'fail', fit['notes'])
    verify(fit['sourceHoles'] == fit['renderedHoles'] == counts[1], 'Mask and trace holes')
    reader = IGESControl_Reader()
    verify(reader.ReadFile(str(path)) == IFSelect_RetDone, 'Could not read IGES')
    verify(reader.TransferRoots() == sum(counts), 'Not all IGES roots imported')
    imported = reader.OneShape()
    x0,y0,z0,x1,y1,z1 = box(imported)
    scale = 25.4 if fixture['units'] == 'in' else 1
    error = max(abs(a-b*scale) for a,b in zip([x0,y0,x1,y1], fixture['bounds']))
    verify(max(error,abs(z0),abs(z1)) < 0.001, f'Scale, origin or plane changed by {error} mm')
    verify(max(abs(x1-x0-width), abs(y1-y0-height)) < 0.2, 'Size differs by over two pixels')

    wires, faces, points, boxes = [], [], [], []
    # Open Cascade 7.8 splits C0 knots into connected edges of one closed wire.
    # Operate directly on each imported root, without stitching or refitting.
    for i in range(reader.NbShapes()):
        wire = TopoDS.Wire_s(reader.Shape(i+1))
        verify(wire.Closed() and BRepCheck_Analyzer(wire).IsValid(), f'Invalid wire {i}')
        curves = [BRepAdaptor_Curve(TopoDS.Edge_s(e)) for e in parts(wire,TopAbs_EDGE)]
        verify(curves and all(c.GetType() == GeomAbs_BSplineCurve and c.Degree() == 3
                              for c in curves), f'Expected cubic B-splines in wire {i}')
        face = BRepBuilderAPI_MakeFace(gp_Pln(), wire, True).Face()
        verify(BRepCheck_Analyzer(face).IsValid(), f'Invalid single-boundary face {i}')
        wires.append(wire)
        faces.append(face)
        points.append(curves[0].Value(curves[0].FirstParameter()))
        boxes.append(box(wire))
    verify(len(wires) == fixture['loopCount'] == sum(counts), 'Boundary count changed')

    # The fixtures contain disjoint closed boundaries. For each wire, determine
    # which other regions contain a point on it, without using IGES levels.
    containers = []
    for i,p in enumerate(points):
        parents = set()
        for j,(left,bottom,_,right,top,_) in enumerate(boxes):
            if j != i and left <= p.X() <= right and bottom <= p.Y() <= top:
                if BRepClass_FaceClassifier(faces[j], p, 1e-6).State() == TopAbs_IN:
                    parents.add(j)
        containers.append(parents)
    depth = list(map(len, containers))
    actual = [depth.count(k) for k in range(max(depth)+1)]
    verify(actual == counts, f'Wrong nesting {actual}, expected {counts}')

    solids = 0
    volume = 0.0
    for i, wire in enumerate(wires):
        if depth[i] % 2:
            continue
        maker = BRepBuilderAPI_MakeFace(gp_Pln(), wire, True)
        holes = 0
        for j, parents in enumerate(containers):
            if i in parents and depth[j] == depth[i]+1:
                # Use the original imported wire orientation for each hole.
                maker.Add(wires[j])
                holes += 1
        face = maker.Face()
        verify(BRepCheck_Analyzer(face).IsValid(), f'Invalid face {i} with {holes} holes')
        verify(len(list(parts(face,TopAbs_WIRE))) == 1 + holes, 'Missing internal wire')
        prism = BRepPrimAPI_MakePrism(face, gp_Vec(0,0,HEIGHT)).Shape()
        verify(prism.ShapeType() == TopAbs_SOLID and BRepCheck_Analyzer(prism).IsValid(),
               f'Invalid extrusion of face {i}')
        prism_box = box(prism)
        verify(abs(prism_box[5]-prism_box[2]-HEIGHT) < 0.001, 'Wrong extrusion height')
        props = GProp_GProps()
        BRepGProp.SurfaceProperties_s(face,props,1e-7)
        area = props.Mass()
        BRepGProp.VolumeProperties_s(prism,props,1e-7,True)
        vol = props.Mass()
        verify(vol > 0 and isclose(vol, area*HEIGHT, rel_tol=1e-4),
               f'Unexpected volume {vol}, expected {area*HEIGHT}')
        solids += 1
        volume += vol
    verify(solids == sum(counts[::2]), 'Missing island')
    print(f"{path.name} | closed wires {len(wires)}, holes {counts[1]}, valid solids {solids}, "
          f"{x1-x0:.4f} x {y1-y0:.4f} x {HEIGHT:g} mm, volume {volume:.3f} mm^3, "
          f"bounds error {error:.2g} mm, fit {fit['grade']}, IoU {fit['iou']:.5f}", flush=True)
    return volume


def main():
    with TemporaryDirectory() as temp:
        helper = Path(__file__).with_name('fixtures.js')
        fixtures = json.loads(subprocess.check_output(['node',str(helper),temp],text=True))
        volumes = {}
        for fixture in fixtures:
            key = (fixture['name'], fixture['units'])
            volumes[key] = evaluate(Path(temp)/fixture['filename'],fixture)
        for name in CASES:
            verify(isclose(volumes[(name,'mm')],volumes[(name,'in')],rel_tol=1e-6),
                   f'Unit conversion changed the volume of {name}')
        print(f'PASS: {len(volumes)} IGES imports, planar profiles and 3 mm extrusions.')


if __name__ == '__main__':
    main()
