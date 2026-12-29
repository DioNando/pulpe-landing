"""Les quatre fruits entiers, déjà découpés : chaque morceau est un objet, la page les écarte.
Relancer : blender -b --factory-startup -P modele/fruits.py, puis npm run modele
Axe de coupe = X (Z pour l'ananas), rayon proche de 1."""
import bpy, bmesh, math, os
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); pi = math.pi; rng = np.random.default_rng(5)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
col = bpy.context.scene.collection

def image(nom, c):
    h, w = c.shape[:2]; px = np.ones((h, w, 4), np.float32); px[..., :3] = np.clip(c, 0, 1)
    im = bpy.data.images.new(nom, w, h); im.pixels.foreach_set(px.ravel()); im.pack(); return im
def mat(nom, r, im=None, c=(1, 1, 1)):
    m = bpy.data.materials.new(nom); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r
    if im is not None: t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(nom, im); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
class Maille:
    def __init__(s): s.v, s.uv, s.f, s.i = [], [], [], []
    def grille(s, P, UV, m):
        b = len(s.v); nu, nv = P.shape[:2]; s.v += [tuple(p) for p in P.reshape(-1, 3)]; s.uv += [tuple(p) for p in UV.reshape(-1, 2)]
        for i in range(nu - 1):
            for j in range(nv - 1): s.f.append((b + i * nv + j, b + (i + 1) * nv + j, b + (i + 1) * nv + j + 1, b + i * nv + j + 1)); s.i.append(m)
    def objet(s, nom, mats, haut=False, angle=45):
        V = np.array(s.v)
        if haut: V = V[:, [1, 2, 0]]
        me = bpy.data.meshes.new(nom); me.from_pydata([tuple(p) for p in V], [], s.f)
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', s.i); l = me.uv_layers.new(name='UVMap'); vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
        l.data.foreach_set('uv', np.array(s.uv, np.float32)[vi].ravel())
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        vus = set()                      # Blender se trompe de sens sur certains îlots : on vérifie leur volume
        for f0 in bm.faces:
            if f0 in vus: continue
            ile, pile = [], [f0]; vus.add(f0)
            while pile:
                f = pile.pop(); ile.append(f)
                for e in f.edges:
                    for g in e.link_faces:
                        if g not in vus: vus.add(g); pile.append(g)
            o0 = ile[0].verts[0].co.copy(); vol = sum((f.verts[0].co - o0).dot((f.verts[k].co - o0).cross(f.verts[k + 1].co - o0)) for f in ile for k in range(1, len(f.verts) - 1))
            if vol < 0: bmesh.ops.reverse_faces(bm, faces=ile)
        bm.to_mesh(me); bm.free()
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); o = bpy.data.objects.new(nom, me); col.objects.link(o); me.calc_loop_triangles()
        print('PIECE', nom, len(me.loop_triangles), tuple(round(d, 2) for d in o.dimensions)); return o

def tranche(nom, forme, u0, u1, mats, faces, nphi=96, nu=20, dome=0, haut=False, extra=None, angle=45):
    """forme(u, phi) -> (n, 3). faces = matériau de la coupe basse et haute."""
    M = Maille(); ph = np.linspace(0, 2 * pi, nphi + 1); us = np.sin(np.linspace(math.asin(u0), math.asin(u1), nu))
    P = np.array([forme(np.full(nphi + 1, u), ph) for u in us]); UV = np.array([[(p / (2 * pi), (u + 1) / 2) for p in ph] for u in us]); M.grille(P, UV, 0)
    for u, m, sens, actif in ((u0, faces[0], -1, u0 > -1), (u1, faces[1], 1, u1 < 1)):
        if not actif: continue
        B = forme(np.full(nphi + 1, u), ph); C = B[:-1].mean(0); ks = np.linspace(1, 0, 14); G = []; T = []
        for k in ks:
            q = C + (B - C) * k; q[:, 0] += sens * dome * (1 - k ** 2) ** .5 if dome else 0; G.append(q); T.append(np.stack([.5 + .495 * k * np.cos(ph), .5 + .495 * k * np.sin(ph)], 1))
        M.grille(np.array(G), np.array(T), m)
    if extra: extra(M)
    return M.objet(nom, mats, haut, angle)

def disque(n=768): y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1; return x, y, np.hypot(x, y), np.arctan2(y, x)
def peau(w=1024, h=512): y, x = (np.mgrid[0:h, 0:w] + .5); return x / w * 2 * pi, y / h * 2 - 1
def melange(a, b, t): t = np.clip(t, 0, 1)[..., None]; return np.array(a) * (1 - t) + np.array(b) * t if not isinstance(a, np.ndarray) else a * (1 - t) + np.array(b) * t
def onde(p, u, ks, s): return sum(np.sin(k * p + q * u + s * i * 1.7) for i, (k, q) in enumerate(ks)) / len(ks)
def points(p, u, n, r0, r1):   # petites taches éparses
    out = np.zeros(p.shape); h, w = p.shape
    for _ in range(n):
        cx, cy, r = rng.random() * w, rng.random() * h, r0 + rng.random() * (r1 - r0); a, b, c, d = int(max(cy - r * 2, 0)), int(cy + r * 2) + 1, int(max(cx - r * 2, 0)), int(cx + r * 2) + 1
        yy, xx = np.mgrid[a:min(b, h), c:min(d, w)]; out[a:min(b, h), c:min(d, w)] = np.maximum(out[a:min(b, h), c:min(d, w)], np.clip((r - np.hypot(yy - cy, xx - cx)) / 1.2, 0, 1))
    return out

# ---------- mangue ----------
def f_mangue(u, p):
    k = np.sqrt(np.clip(1 - u * u, 0, 1)) ** .92; c, s = np.cos(p), np.sin(p)
    r = 1 + .10 * np.sin(p + .5) + .07 * np.exp(-((p - 4.25) / .35) ** 2)
    return np.stack([u * .74, c * r * .84 * k, s * r * 1.02 * k], 1)
p, u = peau(); t = np.sin(p - .5) * .55 + .35 * np.cos(p) * u + .22 * onde(p, u, ((2, 3), (3, -4), (5, 2), (1, 6)), 1)
c = melange((1, .66, .07), (.90, .13, .06), t * 1.5 + .10); c = melange(c, (.42, .56, .10), (-t - .38) * 1.8); c = melange(c, (1, .86, .42), points(p, u, 900, .8, 2.2) * .6)
m_peau = mat('mangue_peau', .34, c)
x, y, r, a = disque(); fib = .5 + .5 * onde(a, r, ((40, 9), (67, 14), (103, 20), (151, 30)), 2)
chair = melange((1, .55, .03), (1, .70, .12), fib * .8); chair = melange(chair, (1, .80, .20), (r - .86) / .1)
cubes = np.maximum(np.clip(1 - np.abs(((x * .84 * 2.6 + .5) % 1) - .5) / .035, 0, 1), np.clip(1 - np.abs(((y * 1.02 * 2.6 + .5) % 1) - .5) / .035, 0, 1)) * (r < .93)
bx, by = ((x * .84 * 2.6 + .5) % 1) - .5, ((y * 1.02 * 2.6 + .5) % 1) - .5; bord = np.clip((np.maximum(.5 - np.abs(bx), 0) * 5), 0, 1) * np.clip((np.maximum(.5 - np.abs(by), 0) * 5), 0, 1)
g = np.minimum(np.abs(np.abs(bx) - .5), np.abs(np.abs(by) - .5)); joue = melange(chair, (.80, .27, .0), np.clip(1 - g / .05, 0, 1) * (r < .93)); joue = melange(joue, (1, .84, .34), np.clip(1 - np.abs(g - .11) / .05, 0, 1) * .5 * (r < .93))
rn = np.hypot(x / .52, y / .70); noyau = melange(chair, (.93, .78, .50), (1 - rn) * 14); noyau = melange(noyau, (.70, .47, .20), np.clip(1 - np.abs(rn - 1) / .07, 0, 1) * .8 + (rn < 1) * np.clip(np.sin(a * 24 + r * 9), 0, 1) * .35)
M = [m_peau, mat('mangue_joue', .24, joue), mat('mangue_noyau', .30, noyau)]
tranche('mangue_0', f_mangue, -1, -.27, M, (1, 1), dome=.03); tranche('mangue_1', f_mangue, -.24, .24, M, (2, 2), nu=10); tranche('mangue_2', f_mangue, .27, 1, M, (1, 1), dome=.03)

# ---------- litchi : coque à écailles, fente irrégulière ----------
N = 320; i = np.arange(N) + .5; fz = 1 - 2 * i / N; fa = i * pi * (1 + 5 ** .5); F = np.stack([fz, np.sqrt(1 - fz ** 2) * np.cos(fa), np.sqrt(1 - fz ** 2) * np.sin(fa)], 1)
def ecaille(u, p):
    s = np.sqrt(np.clip(1 - u * u, 0, 1)); Q = np.stack([u, s * np.cos(p), s * np.sin(p)], -1).reshape(-1, 3)
    d = np.concatenate([np.arccos(np.clip(q @ F.T, -1, 1).max(1)) for q in np.array_split(Q, max(1, len(Q) // 20000))]); return d.reshape(u.shape)
def coque(nom, sens):
    M = Maille(); nphi, nu = 128, 40; ph = np.linspace(0, 2 * pi, nphi + 1); bord = .035 * np.sin(ph * 9) + .03 * np.sin(ph * 14 + 1) + .02 * np.sin(ph * 23)
    couches = []
    for ep, m in ((1, 0), (.93, 1)):
        P, UV = [], []
        for s in np.linspace(0, 1, nu):
            uu = np.sin(-pi / 2 + (np.arcsin(bord * sens) + pi / 2) * s) * sens; ss = np.sqrt(np.clip(1 - uu * uu, 0, 1))
            h = ep + (.055 * np.clip(1 - ecaille(uu, ph) / .115, 0, 1) if m == 0 else 0); P.append(np.stack([uu * h * .96, ss * np.cos(ph) * h, ss * np.sin(ph) * h * 1.04], 1)); UV.append(np.stack([ph / (2 * pi), (uu + 1) / 2], 1))
        couches.append((np.array(P), np.array(UV))); M.grille(np.array(P), np.array(UV), m)
    M.grille(np.stack([couches[0][0][-1], couches[1][0][-1]]), np.stack([couches[0][1][-1], couches[1][1][-1]]), 1); return M
p, u = peau(); d = ecaille(u, p); c = melange((.62, .05, .09), (.93, .26, .24), d / .13); c = melange(c, (.40, .10, .06), (1 - d / .035) * .8); c = melange(c, (.80, .52, .22), (onde(p, u, ((2, 3), (3, -5), (1, 4)), 3) - .35) * .9)
M = [mat('litchi_coque', .55, c), mat('litchi_interieur', .5, c=(.94, .74, .66))]
for n, s in ((0, 1), (2, -1)): coque(f'litchi_{n}', s).objet(f'litchi_{n}', M, angle=70)
def f_litchi(u, p): k = np.sqrt(np.clip(1 - u * u, 0, 1)); h = .90 + .012 * np.sin(p * 3 + u * 4) - .018 * np.exp(-((np.abs(p - 1.2)) / .06) ** 2); return np.stack([u * .87, k * np.cos(p) * h, k * np.sin(p) * h * 1.03], 1)
tranche('litchi_1', f_litchi, -1, 1, [mat('litchi_chair', .14, c=(.95, .86, .82))], (0, 0), nu=44)

# ---------- pastèque : deux moitiés, et entre elles une tranche coupée en quartiers ----------
def f_past(u, p): k = np.clip(1 - np.abs(u) ** 2.2, 0, 1) ** .5; h = .94 * (1 + .006 * np.sin(p * 10)); return np.stack([u * 1.10, k * np.cos(p) * h, k * np.sin(p) * h], 1)
p, u = peau(1536, 768); dents = .30 * onde(p, u, ((3, 17), (5, -29), (2, 41), (7, 53)), 2) + .10 * onde(p, u, ((19, 71), (31, -97)), 1)
bande = np.cos(p * 10 + dents * 5.5) + .35 * dents; c = melange((.36, .60, .16), (.028, .15, .045), (bande + .10) / .28); c = melange(c, (.62, .78, .32), np.clip(-bande - .72, 0, 1) * 1.5); c = melange(c, (.05, .22, .06), points(p, u, 1500, .8, 2.6) * .45); c = melange(c, (.30, .38, .12), (np.abs(u) - .955) / .03)
x, y, r, a = disque(1024); grain = .5 + .5 * onde(a, r, ((23, 31), (41, -47), (67, 83), (13, 19)), 3); w = .845 + .008 * np.sin(a * 6) + .006 * np.sin(a * 17 + 1)
f = melange((.86, .035, .06), (.97, .15, .13), grain * .9); f = melange(f, (1, .30, .24), np.clip(np.sin(a * 6 + .6) - .55, 0, 1) * np.clip(1 - np.abs(r - .42) / .32, 0, 1) * .8); f = melange(f, (.99, .42, .34), (r - w + .06) / .06); f = melange(f, (.96, .95, .80), (r - w) / .035); f = melange(f, (.62, .80, .36), (r - .925) / .03); f = melange(f, (.045, .20, .06), (r - .968) / .012)
M = [mat('pasteque_peau', .30, c), mat('pasteque_coupe', .22, f), mat('pasteque_graine', .16, c=(.030, .012, .008))]
def pepins(faces, garde=lambda A: True):
    """Pépins à demi enfoncés dans la chair, la pointe vers le centre. faces : [(u, sens de la coupe)]"""
    def g(M):
        for u0, sens in faces:
            for R0, n, dec in ((.60, 15, .1), (.37, 9, .4)):
                for k in range(n):
                    A = 2 * pi * (k + dec) / n + rng.normal() * .05; R = (R0 + rng.normal() * .025) * .94
                    if not garde(A % (2 * pi)): continue
                    nb, na = 10, 13; P = np.zeros((nb, na, 3))
                    for q in range(nb):
                        th = pi * q / (nb - 1); L = .075 * math.cos(th); lar = .042 * math.sin(th) * (1 + .38 * math.cos(th))
                        for t in range(na): fi = 2 * pi * t / (na - 1); l = lar * math.cos(fi); P[q, t] = (u0 * 1.10 + sens * (.004 + .55 * lar * math.sin(fi)), (R + L) * math.cos(A) - l * math.sin(A), (R + L) * math.sin(A) + l * math.cos(A))
                    M.grille(P, np.zeros((nb, na, 2)), 2)
    return g
E0, E1 = -.11, .11
tranche('pasteque_0', f_past, -1, E0 - .003, M, (1, 1), nu=26, dome=.02, extra=pepins([(E0 - .003, 1)])); tranche('pasteque_2', f_past, E1 + .003, 1, M, (1, 1), nu=26, dome=.02, extra=pepins([(E1 + .003, -1)]))
for n in range(4):
    a0, a1 = n * pi / 2 + .004, (n + 1) * pi / 2 - .004; Q = Maille(); ph = np.linspace(a0, a1, 33); us = np.linspace(E0, E1, 5); ks = np.linspace(0, 1, 16)
    Q.grille(np.array([f_past(np.full(33, v), ph) for v in us]), np.array([[(t / (2 * pi), (v + 1) / 2) for t in ph] for v in us]), 0)
    for v in (E0, E1):
        B = f_past(np.full(33, v), ph); C0 = np.array([v * 1.10, .012 * math.cos((a0 + a1) / 2), .012 * math.sin((a0 + a1) / 2)])
        Q.grille(np.array([C0 + (B - C0) * k for k in ks]), np.array([np.stack([.5 + .495 * k * np.cos(ph), .5 + .495 * k * np.sin(ph)], 1) for k in ks]), 1)
    for t in (a0, a1):
        G = []
        for v in us: B = f_past(np.array([v]), np.array([t]))[0]; C0 = np.array([v * 1.10, .012 * math.cos((a0 + a1) / 2), .012 * math.sin((a0 + a1) / 2)]); G.append([C0 + (B - C0) * k for k in ks])
        Q.grille(np.array(G), np.array([[(.5 + .495 * k * math.cos(t), .5 + .495 * k * math.sin(t)) for k in ks] for v in us]), 1)
    pepins([(E0, -1), (E1, 1)], lambda A, a0=a0, a1=a1: a0 + .16 < A < a1 - .16)(Q); Q.objet(f'pasteque_1{"abcd"[n]}', M)

# ---------- ananas : écailles bombées à pointe, cinq tranches et sa couronne ----------
def yeux(u, p): a = p * 8 / (2 * pi); return (a + u * 3.6) % 1 - .5, (a - u * 3.6) % 1 - .5
def ecart(u, p): A, B = yeux(u, p); return (np.abs(2 * A) ** 3 + np.abs(2 * B) ** 3) ** (1 / 3)   # 0 au centre d'une écaille, 1 au bord
def corps(u): return .69 * np.clip(1 - np.abs(u + .04) ** 5.5 * .90, .04, 1) ** .5 * (1 - .05 * u)
def f_ananas(u, p): k = corps(u) * (.985 + .11 * np.clip(1 - ecart(u, p) ** 2.2, 0, 1)); return np.stack([u * 1.0, k * np.cos(p), k * np.sin(p)], 1)
p, u = peau(1024, 768); A, B = yeux(u, p); d = ecart(u, p); v = A - B
c = melange((1, .70, .16), (.93, .50, .07), d * 1.1); c = melange(c, (.66, .62, .14), (u - .15) * .75); c = melange(c, (.70, .42, .07), (d - .74) / .20); c = melange(c, (.42, .25, .05), (d - .92) / .12); c = melange(c, (1, .82, .36), np.clip((v - .18) * 1.6, 0, .45) * (d < .8))
x, y, r, a = disque(); fib = .5 + .5 * onde(a, r, ((38, 9), (61, 14), (97, 21), (150, 30)), 6); f = melange((.98, .64, .05), (1, .86, .32), fib); f = melange(f, (1, .93, .60), (.24 - r) / .04)
oe = np.clip(1 - np.abs(r - .80) / .07, 0, 1) * np.clip(np.sin(a * 16) * 3 - 1.6, 0, 1); f = melange(f, (.72, .42, .08), oe * .7); f = melange(f, (.62, .40, .08), (r - .955) / .02)
br = (np.mgrid[0:64, 0:32][0] + .5) / 64; cb = melange((.72, .50, .12), (.50, .56, .16), br * 1.5); cb = melange(cb, (.86, .74, .36), (br - .72) / .2)
M = [mat('ananas_ecorce', .42, c), mat('ananas_tranche', .24, f), mat('ananas_bractee', .45, cb)]
def bract(M_, uc, pc, k=1.):   # petite pointe au milieu de l'écaille
    G = []
    for t in np.linspace(0, 1, 6):
        L = []
        for h in (-1, -.5, 0, .5, 1):
            ub = uc + (-.055 + .125 * t) * k; dp = h * .115 * k * (1 - t ** 1.7) * (1 - .3 * (1 - t) ** 4); B = f_ananas(np.array([ub]), np.array([pc + dp]))[0]; e = .005 + .050 * t * t + .016 * (1 - h * h) * (1 - t) * (t > 0); q = B[1:] / np.linalg.norm(B[1:]); L.append((B[0], B[1] + q[0] * e, B[2] + q[1] * e))
        G.append(L)
    M_.grille(np.array(G), np.array([[(h / 4, t) for h in range(5)] for t in np.linspace(.02, .98, 6)]), 2)
def bractees(n):
    def g(M_):
        for j in range(-7, 7):
            if min(4, int((j / 7.2 + 1) / .4)) != n: continue
            for s in range(16):
                if (s - j) % 2 == 0: bract(M_, j / 7.2, (s + 1) * pi / 8)
    return g
q = np.linspace(-1, 1, 6)
for n in range(5): tranche(f'ananas_{n}', f_ananas, max(-.999, q[n]), min(.999, q[n + 1]), M, (1, 1), nphi=160, nu=18, haut=True, extra=bractees(n), angle=80)
# quartier posé sur le bord du gobelet : même fruit, mêmes textures. Pointe en bas, écorce en haut
C = Maille(); PC, A0, EP, KQ = pi / 2, .60, .072, 1.13; ph = np.linspace(PC - A0, PC + A0, 41); us = np.linspace(-EP, EP, 9); ks = np.linspace(.20, 1, 14); axe = lambda v: np.array([v, 0, 0])
C.grille(np.array([f_ananas(np.full(41, v), ph) for v in us]), np.array([[(t / (2 * pi), (v + 1) / 2) for t in ph] for v in us]), 0)
for v in (-EP, EP): B = f_ananas(np.full(41, v), ph); C.grille(np.array([axe(v) + (B - axe(v)) * k for k in ks]), np.array([np.stack([.5 + .495 * k * np.cos(ph), .5 + .495 * k * np.sin(ph)], 1) for k in ks]), 1)
for t in (ph[0], ph[-1]): C.grille(np.array([[axe(v) + (f_ananas(np.array([v]), np.array([t]))[0] - axe(v)) * k for k in ks] for v in us]), np.array([[(.5 + .495 * k * math.cos(t + v * 2), .5 + .495 * k * math.sin(t + v * 2)) for k in ks] for v in us]), 1)
C.grille(np.array([axe(v) + (f_ananas(np.full(41, v), ph) - axe(v)) * ks[0] for v in us]), np.array([[(.5 + .1 * math.cos(t), .5 + .1 * math.sin(t) + v * .3) for t in ph] for v in us]), 1)
for j in (-1, 0, 1):
    for s in range(16):
        if (s - j) % 2 == 0 and abs((s + 1) * pi / 8 - PC) < A0 * .95: bract(C, j / 7.2 * .55, (s + 1) * pi / 8, .62)
for e in (-EP - .003, EP + .003):   # l'entaille où passe la paroi du gobelet
    C.grille(np.array([[(e, l * w_, z) for l in (-1, 1)] for z, w_ in ((.152, .020), (.25, .018), (.395, .015), (.41, .004))]), np.zeros((4, 2, 2)), 3)
C.v = [(v[1] * KQ, v[0] * KQ, v[2] * KQ) for v in C.v]; C.objet('quartier', M + [mat('ananas_fente', .5, c=(.36, .13, .005))], angle=75)
C = Maille()
for n in range(52):
    k = n / 51; A = n * 2.39996; L, l = .52 + .62 * k - .26 * k ** 3, .125 - .04 * k; ouv = 1.42 - 1.30 * k ** .85; m = 12; P = np.zeros((m, 5, 3)); z, R = -.04, .20 * (1 - k)
    for j in range(m):
        t = j / (m - 1); an = ouv * (1 - .62 * min(1, t * 1.6)) + 1.10 * t ** 2.2 * (1 - .75 * k)
        for h in range(5):
            s = h / 2 - 1; la = l * (1 - t ** 2.1) * (.8 + .35 * math.sin(pi * min(1, t * 1.7))) * s; cr = .05 * s * s * (1 - .6 * t); P[j, h] = (z + math.sin(an) * cr + .96, (R - math.cos(an) * cr) * math.cos(A) - la * math.sin(A), (R - math.cos(an) * cr) * math.sin(A) + la * math.cos(A))
        z += math.cos(an) * L / m; R += math.sin(an) * L / m
    C.grille(P, np.array([[(h / 4, j / (m - 1)) for h in range(5)] for j in range(m)]), 0)
yy, xx = (np.mgrid[0:128, 0:64] + .5); v = melange((.10, .36, .13), (.46, .68, .26), yy / 128 * .95); v = melange(v, (.60, .78, .36), np.exp(-((xx / 64 - .5) / .07) ** 2) * .45); C.objet('ananas_c', [mat('ananas_feuille', .42, v)], haut=True, angle=80)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'fruits.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(ICI, 'fruits.glb'), export_format='GLB')

# aperçu
s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE'; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.7, .7, .7, 1)
from mathutils import Euler
for g, X in (('mangue', -4.6), ('litchi', -.6), ('pasteque', 3.2), ('ananas', 6.6)):
    for o in col.objects:
        if not o.name.startswith(g): continue
        k = o.name.split('_')[1]
        if len(k) == 2: o.location = (X + 'abcd'.index(k[1]) * .3 - .4, -2, -1.6); o.rotation_euler = (0, 0, 1.2); continue
        if g == 'ananas': o.location = (X, 0, 0 if k == 'c' else 0); o.location.z = (4 if k == 'c' else int(k)) * .28 - .8; o.rotation_euler = (.35, 0, 0)
        else: o.location = (X + (int(k) - 1) * 1.15, 0 if k != '1' else 1, 0 if k != '1' else .9); o.rotation_euler = (0, 0, {'0': -1, '1': -1.2, '2': 1}[k])
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); col.objects.link(cam); cam.location = (.9, -26, 1.2); cam.rotation_euler = (pi / 2, 0, 0); cd.lens = 66; s.camera = cam
l = bpy.data.lights.new('l', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('l', l); lo.rotation_euler = (.8, -.5, 0); col.objects.link(lo)
s.render.resolution_x, s.render.resolution_y = 1600, 560; s.view_settings.view_transform = 'Standard'; s.render.filepath = os.path.join(ICI, '_apercu.png'); bpy.ops.render.render(write_still=True)
