import { MathUtils } from 'three';
const { clamp, damp, smoothstep } = MathUtils;

/* Mise en scène : [bloc data-cle, fraction du bloc arrivée au milieu de l'écran, valeurs].
   Chaque valeur va d'une étape à la suivante ; celles qui n'y figurent pas ne bougent pas.
   gx, gy, rz : place du gobelet (gx en demi-largeurs) · niveau, glace, morceaux, garni : son contenu, de 0 à 1
   couche : 1 = jus en couches nettes · fruit : 2,4 = troisième fruit, à 40 % · mot : 1 = lettres sorties · page : hauteur du jus derrière la page
   haut : sur mobile, remonte le gobelet pour laisser la place au panneau */
const CLEFS = [
  ['hero', .5, { gx: 0, gy: 0, rz: 0, niveau: 1, glace: 1, morceaux: 1, garni: 1, couche: 0, mot: 0, page: 0, haut: 0, fruit: -.3 }],
  ['hero', 1, { gy: -5.6, rz: -.5, mot: 1, fruit: 0 }],
  ['ananas', 0, { niveau: 1, glace: 1, morceaux: 1, garni: 1, couche: 0, gx: 0 }],
  ['ananas', .1, { niveau: 0, glace: 0, morceaux: 0, garni: 0, couche: 1, gx: .4 }],
  ['ananas', .85, { gy: -5.6, rz: -.5 }],
  ['ananas', 1, { fruit: 4 }],
  ['glace', .15, { fruit: 4.3 }],
  ['glace', .22, { gy: 0, rz: 0, glace: 0 }],
  ['glace', .6, { glace: 1, morceaux: 0 }],
  ['glace', .9, { morceaux: 1 }],
  ['jus', .05, { niveau: 0 }],
  ['jus', .85, { niveau: 1 }],
  ['remue', .05, { couche: 1 }],
  ['remue', .35, { garni: 0 }],
  ['remue', .6, { couche: 0 }],
  ['remue', .75, { garni: 1, gx: .4, haut: 0 }],
  ['choix', .28, { gx: -.4, haut: 1 }],
  ['choix', .85, { page: 0, gx: -.4, haut: 1 }],
  ['gorgee', .12, { page: 1, gx: 0, haut: 0, niveau: 1 }],
  ['gorgee', .9, { page: 0, niveau: 0, mot: 1 }],
  ['fin', .5, { mot: 0 }],
];
const DROIT = new Set(['fruit', 'niveau', 'glace', 'morceaux']);   // suivent le doigt sans adoucissement

/** Transforme la position de défilement en `pose`. À relire à chaque image avec avancer(dt). */
export function creerParcours() {
  const pose = { zone: 'hero' }; let pistes = {}, zones = [], s = scrollY;
  function mesurer() {
    const blocs = Object.fromEntries([...document.querySelectorAll('[data-cle]')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.cle, { haut: r.top + scrollY - innerHeight / 2, h: r.height }]; }));
    zones = Object.entries(blocs).map(([cle, b]) => ({ cle, haut: b.haut })); pistes = {};
    for (const [cle, f, valeurs] of CLEFS) { const b = blocs[cle]; if (b) for (const [k, v] of Object.entries(valeurs)) (pistes[k] ??= []).push([b.haut + f * b.h, v]); }
  }
  function lire() {
    for (const [k, p] of Object.entries(pistes)) {
      let i = 0; while (i < p.length - 2 && s > p[i + 1][0]) i++;
      const [a, va] = p[i], [b, vb] = p[i + 1], t = DROIT.has(k) ? clamp((s - a) / (b - a || 1), 0, 1) : smoothstep(s, a, b);
      pose[k] = va + (vb - va) * t;
    }
    pose.zone = zones.findLast((z) => s >= z.haut)?.cle ?? 'hero';
  }
  const obs = new ResizeObserver(mesurer); obs.observe(document.body); addEventListener('resize', mesurer); mesurer(); lire();
  return { pose, avancer(dt) { s = damp(s, scrollY, 9, dt); lire(); return pose; }, detruire() { obs.disconnect(); removeEventListener('resize', mesurer); } };
}
