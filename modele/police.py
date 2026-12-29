"""Convertit la police en TTF lisible par Blender, contours fusionnés. Demande : pip install fonttools brotli skia-pathops"""
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
f = TTFont(sys.argv[1]); f.flavor = None
if 'glyf' in f: removeOverlaps(f, [f.getBestCmap()[ord(c)] for c in 'Pulpe'])
f.save(sys.argv[2])
