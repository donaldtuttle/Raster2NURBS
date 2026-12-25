"""Verify the supplied Chrome export and JSON side by side using Open Cascade."""
from pathlib import Path
from xml.etree.ElementTree import parse
import json
import struct
from cad import evaluate, verify

folder = Path(__file__).resolve().parent.parent / "examples"
report = json.loads((folder/"BrowserRotor.json").read_text(encoding="utf-8"))
evaluate(folder/"BrowserRotor.igs", dict(name='rotor', units=report['units'],
    bounds=report['bounds'], loopCount=report['curves'], fit=report['fitPixels']))
svg = parse(folder/"BrowserRotor.svg").getroot()
path = svg.find('{http://www.w3.org/2000/svg}path')
verify(path.attrib['fill-rule'] == 'evenodd', 'Wrong SVG fill rule')
verify(path.attrib['d'].count('Z') == report['curves'], 'Wrong SVG loop count')
for axis,key in enumerate(['width','height']):
    length = report['bounds'][axis+2] - report['bounds'][axis]
    verify(svg.attrib[key].endswith('mm') and abs(float(svg.attrib[key][:-2])-length) < 1e-6,
           'Wrong physical SVG dimension')
with (folder/"BrowserRotor.png").open('rb') as proof:
    header=proof.read(24)
verify(header[:8]==bytes.fromhex("89504e470d0a1a0a"), 'Expected PNG')
verify(list(struct.unpack(">II",header[16:]))==report['tracedPixels'], 'Wrong PNG dimensions')
print('PASS: Chrome IGES, SVG and PNG match the saved trace report.')
