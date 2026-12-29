import { Box3, Color, Group, MathUtils, MeshPhysicalMaterial, Vector3 } from 'three';
const { clamp, lerp, smoothstep } = MathUtils;
export const ORDRE = ['mangue', 'litchi', 'pasteque', 'ananas'];

/* Morceau → [x, y, z, rotation y, rotation z] une fois le fruit ouvert. Les coupes se tournent vers nous comme un livre. */
const OUVERT = {
  mangue: { taille: .90, pieces: { 0: [-.92, -.42, .25, -1.12], 1: [0, .62, -.55, -1.25], 2: [.92, -.42, .25, 1.12] } },
  litchi: { taille: .84, pieces: { 0: [-1.12, -.40, -.2, -.85], 1: [0, .30, .45, .4], 2: [1.12, -.40, -.2, .85] } },
  // les quartiers tournent chacun de leur côté pour finir en éventail, l'écorce en bas
  pasteque: { taille: .86, pieces: { 0: [-.98, .52, -.5, -1.2], 2: [.98, .52, -.5, 1.2], '1d': [-1.20, -.92, .5, 1.42, .55], '1a': [-.42, -1.06, .8, 1.42, 2.22], '1b': [.42, -1.06, .8, 1.42, -2.22], '1c': [1.20, -.92, .5, 1.42, -.55] } },
  ananas: { taille: .81, pieces: { 0: [0, -1.40, 0, .3], 1: [.10, -.86, 0, -.3], 2: [-.08, -.30, 0, .5], 3: [.09, .28, 0, -.4], 4: [0, .86, 0, .4], c: [0, .98, 0, .4] } },
};

// place du fruit en demi-largeurs d'écran : le texte de src/style.css occupe le vide laissé à côté
const PLACE = { mangue: .40, litchi: -.44, pasteque: 0, ananas: -.03 };

/** Fruits entiers qui entrent par un côté, s'ouvrent, puis sortent par l'autre. */
export function creerFruits(modele) {
  const racine = new Group(), cache = new Map(), centre = new Vector3();
  const matiere = (m) => {
    if (!cache.has(m.name)) {
      const mouille = /joue|noyau|coupe|pulpe|graine|tranche|chair/.test(m.name), n = new MeshPhysicalMaterial({ name: m.name, color: m.color, map: m.map, roughness: m.roughness, clearcoat: mouille ? .7 : .18, clearcoatRoughness: mouille ? .12 : .4, side: /feuille|bractee/.test(m.name) ? 2 : 0 });
      if (m.map) m.map.anisotropy = 4;
      if (m.name === 'litchi_chair') { n.sheen = .6; n.sheenColor = new Color(1, .72, .7); }
      cache.set(m.name, n);
    }
    return cache.get(m.name);
  };
  const fruits = ORDRE.map((nom) => {
    const g = new Group(), pieces = Object.entries(OUVERT[nom].pieces).map(([k, vers]) => {
      const o = modele.children.find((c) => c.name === `${nom}_${k}`), h = new Group(); h.rotation.order = 'ZYX'; new Box3().setFromObject(o).getCenter(centre);
      if (nom === 'ananas') { centre.x = centre.z = 0; if (k === 'c') centre.y = .96; }
      o.position.sub(centre); h.add(o); g.add(h); o.traverse((m) => { if (m.isMesh) m.material = matiere(m.material); });
      return { h, ferme: centre.clone(), vers };
    });
    racine.add(g); return { nom, g, pieces };
  });
  function placer(f, { demiL, demiH, cy, portrait, souris, ms, calme }) {
    const y0 = cy + (portrait ? demiH * .30 : 0);
    fruits.forEach(({ nom, g, pieces }, i) => {
      const t = f - i, cx = portrait ? 0 : demiL * PLACE[nom]; g.visible = t > -.18 && t < 1; if (!g.visible) return;
      const entre = 1 - clamp((t + .18) / .36, 0, 1), sort = clamp((t - .78) / .22, 0, 1), e = entre ** 3, s = sort * sort, o = smoothstep(t, .26, .52);
      const taille = OUVERT[nom].taille * (portrait ? .74 : 1.12) * lerp(1.12, 1, o), vie = calme ? 0 : Math.sin(ms / 1300 + i) * .05;
      g.position.set(cx + e * (demiL * 2.1 - cx) - s * demiL * 1.1, y0 + vie - e * .6 + s * demiH * 2.4, 0); g.scale.setScalar(taille);
      const debout = nom === 'ananas';
      g.rotation.set((debout ? .42 : .08) * o - souris.y * .12 + s * .5, lerp(debout ? .4 : -.9, 0, o) - e * 3.2 + souris.x * .28, (debout ? .16 : .22) * (1 - o) - e * .8 + s * .7);
      for (const { h, ferme, vers } of pieces) { h.position.set(lerp(ferme.x, vers[0], o), lerp(ferme.y, vers[1], o), lerp(ferme.z, vers[2], o)); h.rotation.y = vers[3] * o * (debout ? 1 + (t - .5) * 1.5 : 1); if (vers[4]) h.rotation.z = vers[4] * smoothstep(t, .36, .58); }   // les quartiers s'écartent, puis pivotent
    });
    racine.visible = fruits.some((x) => x.g.visible);
  }
  return { racine, placer, montrer: (v) => { racine.visible = v; fruits.forEach((x) => { x.g.visible = v; }); } };
}
