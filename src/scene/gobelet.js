import {
  BackSide, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, FrontSide, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, NeutralToneMapping, NoColorSpace, Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FOND, K, liquideFragment, liquideVertex, plonger, R0, uniformes as u } from './liquide';
import { creerFlottants } from './flottants';
import { creerFruits } from './fruits';
import { creerParcours } from './parcours';

const { lerp, clamp, damp, smoothstep } = MathUtils;
const PLEIN = 1.98;

function studio() {
  const s = new Scene();
  s.add(new Mesh(new SphereGeometry(12, 32, 16), new MeshBasicMaterial({ color: new Color(.55, .55, .57), side: BackSide })));
  const p = (x, y, z, l, h, i) => { const m = new Mesh(new BoxGeometry(l, h, .1), new MeshBasicMaterial({ color: new Color(i, i, i) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  p(-7, 3, 5, 2.2, 8, 9); p(8, 2, 3, 1, 8, 6); p(0, 9, 1, 6, 4, 6); p(2, 0, -9, 8, 2, 2); p(0, -8, 0, 12, 12, .4);
  return s;
}

/** Buée : gouttelettes dessinées en relief, répétées trois fois autour du gobelet. */
function buee() {
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  let graine = 7; const al = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  g.globalCompositeOperation = 'lighten';
  for (let i = 0; i < 1500; i++) {
    const r = i < 90 ? 7 + al() * 9 : 1.5 + al() ** 3 * 6, x = al() * n, y = al() * n, e = 1 + al() * .35;
    for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) {
      if (x + ox < -20 || x + ox > n + 20 || y + oy < -20 || y + oy > n + 20) continue;
      g.save(); g.translate(x + ox, y + oy); g.scale(1, e);
      const d = g.createRadialGradient(0, 0, 0, 0, 0, r), h = Math.min(255, 70 + r * 14);
      for (const t of [0, .35, .6, .8, .92, 1]) d.addColorStop(t, `rgb(${[0, 0, 0].fill(Math.round(h * Math.sqrt(1 - t * t)))})`);
      g.fillStyle = d; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
    }
  }
  const h = g.getImageData(0, 0, n, n), o = g.createImageData(n, n), lire = (x, y) => h.data[(((y + n) % n) * n + (x + n) % n) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (lire(x - 1, y) - lire(x + 1, y)) / 26, dy = (lire(x, y + 1) - lire(x, y - 1)) / 26, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    o.data[i] = 127.5 + dx / l * 127.5; o.data[i + 1] = 127.5 + dy / l * 127.5; o.data[i + 2] = 127.5 + 127.5 / l; o.data[i + 3] = 255;
  }
  g.globalCompositeOperation = 'source-over'; g.putImageData(o, 0, 0);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = NoColorSpace; t.anisotropy = 4; return t;
}

/** Lit `ui.compo` (voir composer) et `ui.secousses` à chaque image, et rend la pose à `image`. Lève une exception sans WebGL. */
export async function creerGobelet({ canvas, base, ui, calme, image }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  let echelle = 1; renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, .5, 60);
  scene.environment = new PMREMGenerator(renderer).fromScene(studio(), .02).texture; scene.environmentIntensity = .75;
  const soleil = new DirectionalLight(0xffffff, 2.2); soleil.position.set(-4, 6, 7); scene.add(soleil);

  const chargeur = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [{ scene: modele }, { scene: entiers }] = await Promise.all(['pulpe', 'fruits'].map((n) => chargeur.loadAsync(`${base}${n}.glb`)));
  modele.updateMatrixWorld(true); entiers.updateMatrixWorld(true);
  const fruitsEntiers = creerFruits(entiers); scene.add(fruitsEntiers.racine);
  const noeud = (n) => modele.children.find((o) => o.name === n);
  const g = new Group(); scene.add(g);                       // le gobelet, origine au centre du fond
  const habille = (o, ordre, faire) => { const h = new Group(); h.add(o); o.traverse((m) => { if (m.isMesh) { m.material = faire(m.material); m.renderOrder = ordre; } }); return h; };
  const cache = new Map();
  const dedans = (reglages = {}, options) => (m) => {
    if (!cache.has(m.name)) cache.set(m.name, plonger(new MeshPhysicalMaterial({ name: m.name, color: m.color, map: m.map, roughness: m.roughness, ...reglages }), options));
    return cache.get(m.name);
  };

  /* --- ordre : fond du plastique, liquide, ce qui trempe, face avant du plastique --- */
  const gouttes = buee();
  const plastique = (side, reglages) => plonger(new MeshPhysicalMaterial({ color: 0x000000, roughness: .06, ior: 1.45, side, depthWrite: false, ...reglages }), { vitre: 1, lentille: false });
  const arriere = noeud('gobelet').clone(), avantG = noeud('gobelet').clone();
  g.add(habille(arriere, 0, () => plastique(BackSide, { name: 'arriere' })), habille(avantG, 5, () => plastique(FrontSide, { normalMap: gouttes, normalScale: new Vector2(.9, .9) })));
  const H = 2.34, liquide = new Mesh(new CylinderGeometry(R0 + K * H, R0 + K * FOND, H - FOND, 72, 1), new ShaderMaterial({ uniforms: u, vertexShader: liquideVertex, fragmentShader: liquideFragment, side: BackSide, transparent: true, depthWrite: false }));
  liquide.position.y = (H + FOND) / 2; liquide.renderOrder = 1; g.add(liquide);

  const paille = habille(noeud('paille'), 2, dedans({ clearcoat: .3 })); g.add(paille);
  const quartier = habille(entiers.children.find((o) => o.name === 'quartier'), 2, dedans({ side: 2, clearcoat: .6, clearcoatRoughness: .25 }));
  quartier.position.set(-.875, 1.90, .32); quartier.rotation.set(0, .35, .125); g.add(quartier);   // à cheval sur le bord : son plan passe par l'axe du gobelet
  const menthe = habille(noeud('menthe'), 2, dedans({ side: 2, sheen: .4, sheenColor: new Color(.3, .8, .3) })); g.add(menthe);

  const flot = creerFlottants(), fruits = { mangue: [], litchi: [], pasteque: [] }, glacons = [];
  const poser = (nom, r, densite, faire, x, y, z) => { const h = habille(noeud(nom).clone(), 2, faire); g.add(h); return flot.ajouter(h, r, densite, x, y, z); };
  const glace = dedans({ color: 0x0b1013, roughness: .05, ior: 1.31, clearcoat: 1, side: FrontSide }, { vitre: 1.25 });
  for (let i = 0; i < 5; i++) { const c = poser(`glacon_${i % 3}`, .235, .82, glace, Math.cos(i * 2.4) * .4, 1.2 + i * .25, Math.sin(i * 2.4) * .4); c.objet.traverse((m) => { if (m.isMesh) m.renderOrder = 3; }); glacons.push(c); }
  for (let i = 0; i < 5; i++) fruits.mangue.push(poser('mangue', .165, i < 2 ? .97 : 1.12, dedans({ clearcoat: .9, clearcoatRoughness: .12 }), Math.cos(i * 1.9) * .4, .4 + i * .3, Math.sin(i * 1.9) * .4));
  for (let i = 0; i < 4; i++) fruits.litchi.push(poser('litchi', .195, i < 2 ? .98 : 1.1, dedans({ clearcoat: 1, clearcoatRoughness: .08, sheen: .5, sheenColor: new Color(1, .75, .7) }), Math.cos(i * 2.1 + 1) * .4, .5 + i * .3, Math.sin(i * 2.1 + 1) * .4));

  for (let i = 0; i < 4; i++) fruits.pasteque.push(poser('mangue', .165, i < 2 ? .97 : 1.1, (m) => dedans({ color: 0xe8132c, clearcoat: .9, clearcoatRoughness: .12 })({ name: 'pasteque', roughness: m.roughness, map: null }), Math.cos(i * 2 + .5) * .4, .6 + i * .3, Math.sin(i * 2 + .5) * .4));

  /* --- graines et bulles : une seule géométrie chacune --- */
  const src = noeud('graine'), NG = 90, NB = 46, D = new Object3D(), M = new Matrix4();
  const grains = new InstancedMesh(src.geometry, dedans({ clearcoat: 1 })(src.material), NG), bulles = new InstancedMesh(new SphereGeometry(1, 10, 8), plonger(new MeshPhysicalMaterial({ name: 'bulle', color: 0x15100a, roughness: .05, depthWrite: false }), { vitre: 1.4 }), NB);
  for (const m of [grains, bulles]) { m.frustumCulled = false; m.renderOrder = 2; g.add(m); }
  const G = Array.from({ length: NG }, () => ({ a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * .92, y: Math.random(), v: .2 + Math.random(), t: Math.random() * 6 }));
  const B = Array.from({ length: NB }, () => ({ a: Math.random() * 6.28, r: .5 + Math.random() * .46, y: Math.random() * 2, v: .12 + Math.random() * .3, s: .008 + Math.random() ** 3 * .022 }));

  /* --- filet de jus --- */
  const filet = new Mesh(new CylinderGeometry(1, .8, 1, 18, 40, true).translate(0, .5, 0), new MeshPhysicalMaterial({ roughness: .08, clearcoat: 1, clearcoatRoughness: .05 })), uFilet = { value: 0 };
  filet.material.onBeforeCompile = (s) => { s.uniforms.uT = uFilet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= 1. + .16 * sin(position.y * 34. + uT * 21.) + .10 * sin(position.y * 13. + uT * 13.) + .9 * smoothstep(.05, 0., position.y); transformed.x += sin(position.y * 9. + uT * 6.) * .25;'); };
  filet.renderOrder = 2; filet.frustumCulled = false; g.add(filet); let jet = 0;

  /* --- lettres en gelée --- */
  const mot = new Group(); scene.add(mot);
  const uGelee = { uFrisson: { value: new Vector2() }, uT: { value: 0 } };
  const gelee = new MeshPhysicalMaterial({ roughness: .16, clearcoat: 1, clearcoatRoughness: .06 });
  gelee.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uGelee);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uFrisson; uniform float uT;')
      .replace('#include <project_vertex>', 'vec4 mg = modelMatrix * vec4(transformed, 1.); float ph = mg.y * 2.6 + mg.x * .9; mg.x += sin(ph + uT * 9.) * uFrisson.x; mg.y += cos(ph * 1.2 + uT * 8.) * uFrisson.y; vec4 mvPosition = viewMatrix * mg; gl_Position = projectionMatrix * mvPosition;');
    // la lumière ressort par les bords, comme dans une gelée
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fg = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); outgoingLight = outgoingLight * .82 + diffuseColor.rgb * (.10 + .55 * fg * fg);\n#include <opaque_fragment>');
  };
  const lettres = modele.children.filter((o) => o.name.startsWith('lettre_')).sort((a, b) => a.name.localeCompare(b.name)).map((o) => { const h = new Group(); h.add(o.clone()); h.traverse((m) => { if (m.isMesh) m.material = gelee; }); mot.add(h); return { h, x: o.userData.x, y: o.userData.y, large: o.userData.large, s: 0, v: 0 }; });

  /* --- ombre --- */
  const co = document.createElement('canvas'); co.width = co.height = 128; const go = co.getContext('2d'), dg = go.createRadialGradient(64, 64, 0, 64, 64, 64);
  dg.addColorStop(0, 'rgba(0,0,0,.5)'); dg.addColorStop(.45, 'rgba(0,0,0,.2)'); dg.addColorStop(1, 'rgba(0,0,0,0)'); go.fillStyle = dg; go.fillRect(0, 0, 128, 128);
  const ombre = new Mesh(new PlaneGeometry(3.6, 2.2), new MeshBasicMaterial({ map: new CanvasTexture(co), transparent: true, depthWrite: false })); ombre.rotation.x = -Math.PI / 2; ombre.renderOrder = -1; scene.add(ombre);

  /* --- entrées --- */
  const souris = new Vector2(); let actif = false;
  const suivre = (e) => { souris.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); actif = true; };
  const sortir = () => { souris.set(0, 0); actif = false; };
  addEventListener('pointermove', suivre); addEventListener('pointerdown', suivre); document.documentElement.addEventListener('pointerleave', sortir);
  const parcours = creerParcours(), pose = parcours.pose;
  const cadre = { portrait: false, demiH: 1, demiL: 1, cy: 0 };
  let L, HT; const taille = () => { L = canvas.clientWidth; HT = canvas.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75) * echelle); renderer.setSize(L, HT, false); camera.aspect = L / HT;
    const portrait = cadre.portrait = L <= 820; cadre.demiH = Math.max(portrait ? 2.75 : 2.12, (portrait ? 1.42 : 2.4) / camera.aspect); cadre.demiL = cadre.demiH * camera.aspect; cadre.cy = portrait ? 1.0 : 1.42; };
  const obs = new ResizeObserver(taille); obs.observe(canvas); taille();

  /* --- état --- */
  let compo = ui.compo, secousses = ui.secousses, coucheAvant = 0, niveau = 0, elanN = 0, energie = 0, agite = 0, temps = 0, graines = 0;
  const pos = new Vector3(0, 0, 0), vit = new Vector3(), acc = new Vector3(), incl = new Vector2(), dIncl = new Vector2(), ballot = new Vector2(), dBallot = new Vector2(), pousse = new Vector3();
  const motC = new Color(compo.mot), motVise = motC.clone();
  const charger = (f, immediat) => {
    for (let i = 0; i < 3; i++) { u.uAvant.value[i].copy(immediat ? new Color(f.jus[i]) : u.uJus.value[i]); u.uJus.value[i].set(f.jus[i]); }
    u.uDens.value.set(immediat ? f.densite : u.uDens.value.y, f.densite); u.uVerse.value = immediat ? 1 : 0; motVise.set(f.mot);
  };
  charger(compo, true);
  const remplir = () => {
    const n = Math.round(pose.glace * glacons.length); glacons.forEach((c, i) => flot.viser(c, i < n));
    let k = 0; const total = Object.values(compo.dedans).reduce((a, b) => a + b, 0), m = Math.round(pose.morceaux * total);
    for (const [nom, liste] of Object.entries(fruits)) liste.forEach((c, i) => flot.viser(c, i < (compo.dedans[nom] ?? 0) && k++ < m));
  };
  const amorti = (o, d, vise, k, c, dt) => { d.x += ((vise.x - o.x) * k - d.x * c) * dt; d.y += ((vise.y - o.y) * k - d.y * c) * dt; o.x += d.x * dt; o.y += d.y * dt; };
  const vise = new Vector2(), zero = new Vector2(), tmp = new Vector3(), tan = Math.tan(MathUtils.degToRad(camera.fov / 2));

  function simuler(dt, ms) {
    temps += dt;
    const fige = calme.matches, vie = fige || actif ? 0 : 1;
    const mx = souris.x + vie * Math.sin(ms / 1500) * .45, my = souris.y + vie * Math.sin(ms / 2100) * .3;
    if (compo !== ui.compo) { charger(compo = ui.compo); energie += .035; }
    remplir();
    if (secousses !== ui.secousses) { secousses = ui.secousses; agite = fige ? .15 : 1; flot.secouer(2.2); }
    agite = Math.max(0, agite - dt / .9);
    const tremble = Math.sin(temps * 34) * agite * agite;
    // gobelet : ressort vers la souris
    vise.set(-mx * .24 + tremble * .16, -my * .10); amorti(incl, dIncl, vise, 70, 11, dt);
    const gx = cadre.portrait ? 0 : pose.gx * cadre.demiL;
    tmp.set(gx + mx * .22 + tremble * .12, Math.abs(tremble) * .10, 0).sub(pos).multiplyScalar(80).addScaledVector(vit, -12); acc.copy(tmp); vit.addScaledVector(acc, dt); pos.addScaledVector(vit, dt);
    // liquide : pendule amorti, poussé par l'accélération et la rotation du gobelet
    dBallot.x += (-ballot.x * 95 - dBallot.x * 2.6 - acc.x * .85 + dIncl.x * 5) * dt; dBallot.y += (-ballot.y * 95 - dBallot.y * 2.6 + dIncl.y * 5) * dt;
    ballot.x = clamp(ballot.x + dBallot.x * dt, -.42, .42); ballot.y = clamp(ballot.y + dBallot.y * dt, -.42, .42);
    energie = Math.min(.05, energie + (Math.abs(acc.x) + Math.abs(dIncl.x) * 6) * dt * .006 + agite * dt * .12) * Math.exp(-dt * 1.7);
    const nv = pose.niveau * PLEIN; u.uCouche.value = pose.couche; energie += Math.abs(pose.couche - coucheAvant) * .09; coucheAvant = pose.couche; elanN += ((nv - niveau) * 5 - elanN * 4.6) * dt; niveau = clamp(niveau + clamp(elanN, -2, 2) * dt, 0, PLEIN + .05);
    if (Math.abs(elanN) > .15) energie = Math.max(energie, .012);
    u.uVerse.value = Math.min(1, u.uVerse.value + dt / 1.7);

    g.position.copy(pos); g.position.y += pose.gy + (cadre.portrait ? pose.haut * .85 : 0); g.rotation.set(incl.y, Math.sin(ms / 5200) * .12 + mx * .25, incl.x + pose.rz);
    g.updateMatrixWorld(true);
    // la surface reste horizontale dans le monde, au ballottement près
    u.uNormale.value.set(ballot.x, 1, ballot.y).normalize().applyQuaternion(g.quaternion.clone().invert());
    pousse.set(acc.x * .35, 0, 0);
    flot.pas(dt, u.uNormale.value, niveau, pousse);
  }

  const surface = (x, z) => { const n = u.uNormale.value; return niveau - (n.x * x + n.z * z) / n.y; };
  function placer(dt, ms) {
    // graines en suspension : elles tournent doucement et suivent le niveau
    graines = damp(graines, compo.graines * pose.morceaux, 3, dt); grains.visible = graines > .5 && niveau > .3; bulles.visible = niveau > .3;
    if (grains.visible) { G.forEach((s, i) => { s.a += dt * (.12 + energie * 40) * s.v; const y = FOND + .06 + (s.y + Math.sin(ms / 1900 + s.t) * .02) * (niveau - .18), R = (R0 + K * y - .05) * s.r, x = Math.cos(s.a) * R, z = Math.sin(s.a) * R;
      D.position.set(x, Math.min(y, surface(x, z) - .04), z); D.rotation.set(s.t + ms / 3000 * s.v, s.a, s.t); D.scale.setScalar(clamp(graines - i, 0, 1) * 1.45 + 1e-4); D.updateMatrix(); grains.setMatrixAt(i, M.multiplyMatrices(D.matrix, src.matrix)); }); grains.instanceMatrix.needsUpdate = true; }
    B.forEach((b, i) => { b.y += dt * b.v * (1 + energie * 60); const R = (R0 + K * b.y) * b.r, x = Math.cos(b.a) * R, z = Math.sin(b.a) * R, s = surface(x, z); if (b.y > s - .01 || b.y < FOND) { b.y = FOND + .02; b.a = Math.random() * 6.28; }
      D.position.set(x + Math.sin(ms / 400 + i) * .008, b.y, z); D.rotation.set(0, 0, 0); D.scale.setScalar(b.s); D.updateMatrix(); bulles.setMatrixAt(i, D.matrix); }); bulles.instanceMatrix.needsUpdate = true;
    // la menthe flotte contre la paille
    const garni = (d) => { const t = 1 - clamp(pose.garni * 1.5 - d, 0, 1); return t * t * 4.2; };    // l'un après l'autre, par le haut
    paille.position.set(garni(0) * .26, garni(0), 0); paille.visible = pose.garni > .01; quartier.position.y = 1.90 + garni(.25); quartier.visible = menthe.visible = paille.visible;
    menthe.position.set(.02, Math.max(surface(.02, .30) + .05, .5) + garni(.5), .30);
    // le filet ne coule que si le niveau monte vraiment
    jet = damp(jet, pose.zone === 'jus' && pose.niveau < .995 ? clamp(elanN * 5, 0, 1) : 0, 9, dt); filet.visible = jet > .03;
    if (filet.visible) { const y = Math.max(surface(.14, .12), FOND); filet.position.set(.14, y, .12); filet.scale.set(.085 * jet, 5.5 - y, .085 * jet); const n = niveau / 2.1; filet.material.color.copy(u.uJus.value[n < .31 ? 0 : n < .62 ? 1 : 2]); uFilet.value = calme.matches ? 0 : temps; energie = Math.max(energie, .016 * jet); }
 menthe.quaternion.setFromUnitVectors(tmp.set(0, 1, 0), u.uNormale.value);

    const { portrait, demiH, demiL, cy } = cadre;            // cy : hauteur du monde au centre de l'écran
    fruitsEntiers.placer(pose.fruit, { ...cadre, souris, ms, calme: calme.matches });
    g.visible = ombre.visible = pose.gy > -5.5; mot.visible = pose.mot < .995;
    camera.position.set(0, cy + demiH / tan * .13, demiH / tan); camera.lookAt(0, cy, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const Z = -1.9, prof = (demiH / tan - Z) / (demiH / tan), S = Math.min((portrait ? 1.86 : 1.72) * demiL * prof / lettres[0].large, demiH * 1.35);
    lettres.forEach((l, i) => { const f = calme.matches ? 0 : -vit.x * .05 + Math.sin(ms / 900 + i * .8) * .012; l.v += ((f - l.s) * 120 - l.v * 5) * dt; l.s += l.v * dt; const m = clamp(pose.mot * 1.5 - i * .125, 0, 1), haut = m * m * demiH * 2.6; l.h.position.set(l.x * S, (portrait ? 3.45 : 1.45) + l.y * S + (calme.matches ? 0 : Math.sin(ms / 1100 + i * .9) * .02) + haut, Z); l.h.rotation.set(m * -.8, souris.x * .12, l.s * 1.6 + m * (i % 2 ? .5 : -.5)); l.h.scale.set(S * (1 - l.s * .5), S * (1 + Math.abs(l.s) * .5), S); });
    mot.position.x = -souris.x * .05; motC.lerp(motVise, 1 - Math.exp(-dt * 4)); gelee.color.copy(motC);
    uGelee.uT.value = temps; uGelee.uFrisson.value.setScalar(calme.matches ? 0 : .004 + energie * .5 + agite * .02);
    ombre.position.set(pos.x, -.02 + (portrait ? pose.haut * .85 : 0), 0); ombre.material.opacity = (1 - Math.min(.5, pos.y * 3)) * clamp(1 + pose.gy * 1.2, 0, 1);

    u.uTemps.value = temps; u.uNiveau.value = niveau; u.uVague.value = energie;
    u.uMonde.value.copy(g.matrixWorld); u.uInv.value.copy(g.matrixWorld).invert(); u.uOeil.value.copy(camera.position).applyMatrix4(u.uInv.value);
    u.uDroite.value.setFromMatrixColumn(camera.matrixWorld, 0).transformDirection(u.uInv.value);
  }

  let avant = performance.now(), images = 0, cumul = 0;
  // trop lent pour cette carte graphique : on baisse la définition par paliers, sans jamais remonter
  const regler = (d) => {
    if (d > .1) return; cumul += d;
    if (++images < 40) return;
    if (cumul / images > 1 / 52 && echelle > .7) { echelle = Math.max(.7, echelle * .88); taille(); }
    images = cumul = 0;
  };
  for (let i = 0; i < 90; i++) flot.pas(1 / 60, u.uNormale.value, i / 90, pousse);   // les glaçons ont déjà pris leur place
  // tout est compilé avant la première image, sinon chaque fruit saccade en arrivant
  fruitsEntiers.montrer(true); await renderer.compileAsync(scene, camera); avant = performance.now();
  renderer.setAnimationLoop((ms) => {
    regler((ms - avant) / 1000); const dt = Math.min((ms - avant) / 1000, .05); avant = ms;
    parcours.avancer(dt);
    const n = Math.max(1, Math.ceil(dt / .009)); for (let i = 0; i < n; i++) simuler(dt / n, ms);
    placer(dt, ms); renderer.render(scene, camera); image(pose);
  });
  return { detruire() { renderer.setAnimationLoop(null); obs.disconnect(); parcours.detruire(); removeEventListener('pointermove', suivre); removeEventListener('pointerdown', suivre); document.documentElement.removeEventListener('pointerleave', sortir); renderer.dispose(); } };
}
