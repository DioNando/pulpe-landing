"""Gobelet, paille, glaçons, fruits et lettres de « Pulpe ».
Relancer : blender -b --factory-startup -P modele/pulpe.py, puis npm run modele
Le gobelet pose son fond en z = 0, axe vertical = Z (Y dans three.js)."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, noise
ICI = os.path.dirname(os.path.abspath(__file__)); pi = math.pi
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
col = bpy.context.scene.collection

def mat(nom, c, r=.4, im=None):
    m = bpy.data.materials.new(nom); m.use_nodes = True; nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r
    if im:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
def objet(nom, v, f, mats, idx=None, uv=None, angle=60):
    me = bpy.data.meshes.new(nom); me.from_pydata([tuple(p) for p in v], [], f)
    for m in mats: me.materials.append(m)
    if idx is not None: me.polygons.foreach_set('material_index', idx)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
        l.data.foreach_set('uv', np.array(uv, np.float32)[vi].ravel())
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new(nom, me); col.objects.link(o); me.calc_loop_triangles()
    print('PIECE', nom, len(me.loop_triangles), tuple(round(d, 2) for d in o.dimensions)); return o
def grille(P, fu=False, fv=False):
    nu, nv = P.shape[:2]; f = []
    for i in range(nu if fu else nu - 1):
        for j in range(nv if fv else nv - 1):
            a, b = (i + 1) % nu, (j + 1) % nv; f.append((i * nv + j, a * nv + j, a * nv + b, i * nv + b))
    return P.reshape(-1, 3), f

# ---------- gobelet : une seule peau, l'épaisseur est jouée par le shader ----------
H, R0, R1 = 2.4, .62, .92
prof = [(.0, .055), (.50, .055), (.545, .045), (.575, .0), (.605, .0), (.625, .02)]
for i in range(1, 60):
    z = .02 + (H - .06) * i / 59; r = R0 + (R1 - R0) * z / H
    if .5 < z < .74: r += .007 * math.sin((z - .5) / .24 * pi * 6) ** 2      # stries du bas
    if z > 2.12: r += .016 * min(1, (z - 2.12) / .03)                        # épaulement d'empilage
    prof.append((r, z))
rx, zx = prof[-1]
prof += [(rx + .032 + .034 * math.cos(a), zx + .006 + .034 * math.sin(a)) for a in np.linspace(pi, -pi * .72, 16)]
seg = 128; P = np.array([[(r * math.cos(2 * pi * i / seg), r * math.sin(2 * pi * i / seg), z) for r, z in prof] for i in range(seg)])
v, f = grille(P, fu=True)
uv = [(i / seg * 3, z / H * 1.35) for i in range(seg) for _, z in prof]
objet('gobelet', v, f, [mat('plastique', (1, 1, 1), .08)], uv=uv)

# ---------- paille coudée, rayures en spirale ----------
def paille():
    pts = [Vector((-.36, .10, .10)), Vector((.31, -.11, 2.66)), Vector((.36, -.13, 2.84)), Vector((.88, -.28, 3.12))]
    C = []
    for i in range(180): C.append(pts[0].lerp(pts[1], i / 180))
    for i in range(25):
        t = i / 25; C.append(pts[1] * (1 - t) ** 2 + pts[2] * 2 * t * (1 - t) + pts[2].lerp(pts[3], .25) * t * t)
    for i in range(22): C.append(pts[2].lerp(pts[3], .25 + .75 * i / 21))
    n = 24; V = []; lg = 0; L = []; N = Vector((0, 1, 0))
    for i, c in enumerate(C):
        T = (C[min(i + 1, len(C) - 1)] - C[max(i - 1, 0)]).normalized(); N = (N - T * N.dot(T)).normalized(); B = T.cross(N)
        if i: lg += (c - C[i - 1]).length
        L.append(lg); r = .072 + (.008 * math.sin((i - 180) * pi / 2.5) if 180 <= i < 205 else 0)
        tw = lg * 2 * pi * 2.2          # le maillage vrille avec les rayures, leurs bords restent nets
        V.append([c + (N * math.cos(2 * pi * k / n + tw) + B * math.sin(2 * pi * k / n + tw)) * r for k in range(n)])
    v, f = grille(np.array(V), fv=True)
    idx = [int(k < n / 2) for i in range(len(C) - 1) for k in range(n)]
    objet('paille', v, f, [mat('paille_a', (.95, .93, .88), .35), mat('paille_b', (.9, .05, .12), .35)], idx)
paille()

# ---------- blocs arrondis : glaçons et cubes de mangue ----------
def bloc(nom, dims, e, m, bosse, graine, creux=0, n=14):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=n, use_grid_fill=True)
    v = []
    for p in bm.verts:
        q = p.co; k = (abs(q.x) ** e + abs(q.y) ** e + abs(q.z) ** e) ** (-1 / e); q = q * k
        d = noise.noise(q * 1.6 + Vector((graine, 0, 0))) * bosse + noise.noise(q * 5 + Vector((0, graine, 0))) * bosse * .25
        q = q * (1 + d)
        if creux and q.z > 0: q.z -= creux * math.exp(-(q.x ** 2 + q.y ** 2) * 3)
        v.append(Vector((q.x * dims[0], q.y * dims[1], q.z * dims[2])))
    f = [[w.index for w in t.verts] for t in bm.faces]; bm.free(); objet(nom, v, f, [m])
glace = mat('glace', (.93, .97, 1), .06)
for i, d in enumerate([(.225, .215, .20), (.21, .23, .215), (.235, .20, .19)]): bloc(f'glacon_{i}', d, 7, glace, .10, i * 7.3, .16)
bloc('mangue', (.15, .14, .13), 6, mat('mangue', (1, .36, .012), .28), .12, 3.1, n=9)

# ---------- litchi pelé ----------
nu, nv = 40, 24; V = []
for i in range(nu):
    for j in range(nv + 1):
        a, b = 2 * pi * i / nu, pi * j / nv; q = Vector((math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b)))
        r = 1 + noise.noise(q * 2.2) * .06 - .32 * math.exp(-(b / .33) ** 2) - .025 * math.exp(-((a - pi) / .12) ** 2) * math.sin(b)
        V.append(q * .195 * r)
P = np.array(V).reshape(nu, nv + 1, 3); v, f = grille(P, fu=True); objet('litchi', v, f, [mat('litchi', (.98, .86, .82), .16)])

# ---------- graine de passion dans sa pulpe ----------
def goutte(ech, n=14, m=10): return np.array([[(ech * math.sin(pi * j / m) * math.cos(2 * pi * i / n) * .72, ech * math.sin(pi * j / m) * math.sin(2 * pi * i / n) * .45, ech * (math.cos(pi * j / m) + .25 * math.cos(pi * j / m) ** 2)) for j in range(m + 1)] for i in range(n)])
v, f = grille(goutte(.040), fu=True); objet('graine', v, f, [mat('graine', (.012, .008, .010), .18)])

# ---------- quartier d'ananas posé sur le bord ----------
def texture_ananas(n=512):
    y, x = np.mgrid[0:n, 0:n] / n; r = np.hypot(x - .5, y); a = np.arctan2(x - .5, y); rng = np.random.default_rng(3)
    fib = sum(np.sin(a * k + rng.random() * 6 + 1.5 * np.sin(r * q)) for k, q in ((38, 9), (61, 14), (97, 21), (150, 30))) / 4
    t = np.clip(.5 + .5 * fib, 0, 1)[..., None]; c = np.array([.98, .62, .05]) * (1 - t) + np.array([1, .86, .30]) * t
    coeur = np.clip((.26 - r) / .05, 0, 1)[..., None]; c = c * (1 - coeur) + np.array([1, .92, .55]) * coeur
    yeux = np.clip(1 - np.abs(r - .86) / .05, 0, 1) * np.clip(np.sin(a * 26) * 2 - .8, 0, 1); c = c * (1 - .45 * yeux[..., None])
    px = np.ones((n, n, 4), np.float32); px[..., :3] = c; im = bpy.data.images.new('ananas', n, n); im.pixels.foreach_set(px.ravel()); im.pack(); return im
A, RA, E = math.radians(33), .82, .062
def bord(r0, r1, a0, a1, n=26): return [(r0 * math.sin(a0), r0 * math.cos(a0)), (r0 * math.sin(a1), r0 * math.cos(a1))] + [(r1 * math.sin(a1 + (a0 - a1) * k / n), r1 * math.cos(a1 + (a0 - a1) * k / n)) for k in range(n + 1)]
b = bord(.16, RA, -A, A); cx, cy = np.mean(b, axis=0); anneaux = [(-E, .93), (-E * .55, 1), (E * .55, 1), (E, .93)]; V = []; UV = []
for z, k in anneaux:
    for x, y in b: V.append((cx + (x - cx) * k, z, cy + (y - cy) * k)); UV.append((.5 + V[-1][0] / 1.0 * .95, V[-1][2] / RA * .95))
n = len(b); F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(3) for j in range(n)] + [list(range(n)), list(range(3 * n, 4 * n))[::-1]]
chair = mat('ananas', (1, .7, .1), .3, texture_ananas()); ecorce = mat('ecorce', (.42, .20, .035), .6); piquant = mat('piquant', (.16, .24, .05), .6)
idx = [int(k < 3 * n and 2 <= k % n < n - 1) for k in range(len(F))]
for i in range(9):                       # écailles de l'écorce
    for j in range(2):
        a = -A + (i + .5 + .5 * (j % 2)) / 9.5 * 2 * A; c = Vector((math.sin(a) * RA, (j - .5) * E * 1.15, math.cos(a) * RA)); N = Vector((math.sin(a), 0, math.cos(a))); T = Vector((math.cos(a), 0, -math.sin(a)))
        for e, h, m, dec in ((.074, .040, 1, -.008), (.017, .05, 2, .026)):
            b0 = len(V); q = 5 if e > .03 else 3
            for s in range(q + 1):
                w = pi / 2 * s / q
                for k in range(10):
                    t = 2 * pi * k / 10; p = c + N * (dec + h * math.sin(w)) + (T * math.cos(t) + Vector((0, 1, 0)) * math.sin(t) * .8) * e * math.cos(w); V.append(tuple(p)); UV.append((.5, .9))
            for s in range(q):
                for k in range(10): F.append((b0 + s * 10 + k, b0 + s * 10 + (k + 1) % 10, b0 + s * 10 + 10 + (k + 1) % 10, b0 + s * 10 + 10 + k)); idx.append(m)
objet('ananas', V, F, [chair, ecorce, piquant], idx, UV, 45)

# ---------- menthe ----------
V, F, UV = [], [], []
for q, (rot, lg, inc) in enumerate(((0, .52, .5), (2.2, .46, .75), (4.2, .40, .6), (1.1, .26, 1.05), (3.3, .24, 1.1))):
    nu, nv = 28, 13; b0 = len(V); d = Vector((math.cos(rot), math.sin(rot), 0)); s = Vector((-math.sin(rot), math.cos(rot), 0))
    for i in range(nu + 1):
        t = i / nu; l = lg * .36 * math.sin(pi * t ** .8) ** .8 * (1 + .09 * abs(math.sin(t * pi * 11))) if 0 < t < 1 else .004
        for j in range(nv):
            u = j / (nv - 1) * 2 - 1
            h = math.sin(inc) * lg * t - lg * .38 * t * t + .10 * lg * u * u + .016 * math.cos((t * 1.2 - abs(u) * .30) * 2 * pi * 7) * (1 - abs(u) ** 4) - .02 * math.exp(-(u / .09) ** 2)
            p = d * (math.cos(inc) * lg * t) + s * (u * l) + Vector((0, 0, h)); V.append(tuple(p)); UV.append((t, u))
    F += [(b0 + i * nv + j, b0 + (i + 1) * nv + j, b0 + (i + 1) * nv + j + 1, b0 + i * nv + j + 1) for i in range(nu) for j in range(nv - 1)]
objet('menthe', V, F, [mat('menthe', (.035, .30, .055), .42)], angle=80)

# ---------- lettres ----------
police = bpy.data.fonts.load(os.path.join(ICI, 'police.ttf')); gelee = mat('gelee', (1, .8, .3), .12)
def texte(s, gonfle):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = police; c.size = 1; c.resolution_u = 10
    if gonfle: c.extrude = .125
    o = bpy.data.objects.new('t', c); col.objects.link(o)
    if gonfle:       # volume lissé : arrondi régulier même dans les encoches, là où un biseau se croise
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0125
        m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 34
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .22
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return me
def bornes(me): a = np.array([p.co[:] for p in me.vertices]); return a.min(0), a.max(0)
a, b = bornes(texte('P', False)); CAP = b[1] - a[1]; bas = a[1]; tot = bornes(texte('Pulpe', False)); mil = (tot[0][0] + tot[1][0]) / 2
for i, l in enumerate('Pulpe'):
    me = texte(l, True); mn, mx = bornes(me); c = (mn + mx) / 2
    droite = bornes(texte('Pulpe'[:i + 1], False))[1][0]; seul = bornes(texte(l, False))[1][0]
    for p in me.vertices: q = p.co - Vector(c); p.co = Vector((q.x, -q.z, q.y)) / CAP
    me.materials.clear(); me.materials.append(gelee); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.shade_smooth(); me.update()
    o = bpy.data.objects.new(f'lettre_{i}', me); col.objects.link(o)
    o['x'] = float((droite - seul + c[0] - mil) / CAP); o['y'] = float((c[1] - bas) / CAP - .5); o['large'] = float((tot[1][0] - tot[0][0]) / CAP)
    me.calc_loop_triangles(); print('LETTRE', l, len(me.loop_triangles), round(o['x'], 2), round(o['y'], 2), round(o['large'], 2))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'pulpe.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(ICI, 'pulpe.glb'), export_format='GLB', export_extras=True)
