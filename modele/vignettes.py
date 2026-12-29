"""Petites images des fruits pour le sélecteur, entiers et coupés, tirées de fruits.blend.
Relancer après fruits.py : blender -b modele/fruits.blend -P modele/vignettes.py"""
import bpy, math, os
from mathutils import Matrix, Vector
ICI = os.path.dirname(os.path.abspath(__file__)); SORTIE = os.path.join(ICI, '..', 'src', 'vignettes'); s = bpy.context.scene
pieces = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}; rad = math.radians
for o in list(bpy.data.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
def R(x=0, y=0, z=0): return Matrix.Rotation(rad(y), 4, 'Y') @ Matrix.Rotation(rad(x), 4, 'X') @ Matrix.Rotation(rad(z), 4, 'Z')
def pose(nom, m, ou=(0, 0, 0), k=1, centre=True):
    o = pieces[nom]; c = sum((Vector(b) for b in o.bound_box), Vector()) / 8 if centre else Vector()
    o.matrix_world = Matrix.Translation(ou) @ m @ Matrix.Scale(k, 4) @ Matrix.Translation(-c); o.hide_render = False
# la vue est de face (-Y) : tourner de -90° autour de Z amène une coupe +X devant nous
VUES = {
    'mangue-entier': lambda: [pose(f'mangue_{i}', R(8, 14, -52), centre=False) for i in range(3)],
    'mangue-coupe': lambda: (pose('mangue_1', R(6, -16, -78), (-.42, .7, .16), .96), pose('mangue_0', R(10, 14, -72), (.40, -.3, -.14), .96)),
    'litchi-entier': lambda: [pose(f'litchi_{i}', R(10, 20, -50), centre=False) for i in range(3)],
    'litchi-coupe': lambda: (pose('litchi_0', R(-20, 25, -62), (-.36, .5, -.20), .96), pose('litchi_1', R(0, 0, 40), (.36, -.5, .16), .86)),
    'pasteque-entier': lambda: [pose(n, R(12, 14, -38), centre=False) for n in pieces if n.startswith('pasteque')],
    'pasteque-coupe': lambda: (pose('pasteque_0', R(8, 0, -74), (-.24, .8, .16)), pose('pasteque_1a', R(8, 118, -78), (.50, -.7, -.50), 1.12)),
    'ananas-entier': lambda: [pose(n, R(6, 16, 0), (-.12, 0, -.35), .86, False) for n in pieces if n.startswith('ananas')],
    'ananas-coupe': lambda: (pose('ananas_1', R(62, -14, 20), (-.30, .5, .34), 1.18), pose('ananas_2', R(62, 14, 50), (.28, -.6, -.30), 1.18)),
}
s.render.engine = 'BLENDER_EEVEE'; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 288; s.view_settings.view_transform = 'Standard'
s.render.image_settings.file_format = 'WEBP'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.quality = 86
fond = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND'); fond.inputs[0].default_value = (.62, .62, .66, 1)
for nom, ang, force in (('cle', (48, -8, -32), 2.4), ('contre', (-62, 20, 150), 1.6)):
    l = bpy.data.lights.new(nom, 'SUN'); l.energy = force; l.angle = .35; o = bpy.data.objects.new(nom, l); o.rotation_euler = [rad(a) for a in ang]; s.collection.objects.link(o)
cd = bpy.data.cameras.new('v'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('v', cd); cam.location = (0, -10, 0); cam.rotation_euler = (math.pi / 2, 0, 0); s.collection.objects.link(cam); s.camera = cam
for nom, faire in VUES.items():
    for o in pieces.values(): o.hide_render = True
    faire(); bpy.context.view_layer.update()
    P = [o.matrix_world @ v.co for o in pieces.values() if not o.hide_render for v in o.data.vertices]; x0, x1, z0, z1 = min(p.x for p in P), max(p.x for p in P), min(p.z for p in P), max(p.z for p in P)
    cam.location.x, cam.location.z = (x0 + x1) / 2, (z0 + z1) / 2; cd.ortho_scale = max(x1 - x0, z1 - z0) * 1.03   # cadré au plus juste
    s.render.filepath = os.path.join(SORTIE, nom + '.webp'); bpy.ops.render.render(write_still=True)
