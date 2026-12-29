import { Quaternion, Vector3 } from 'three';
import { FOND, K, R0 } from './liquide';

/** Petite physique du gobelet, dans son propre repère : poussée du liquide, parois, chocs entre voisins. */
export function creerFlottants() {
  const corps = [], a = new Vector3(), g = new Vector3(), q = new Quaternion(), axe = new Vector3();
  const paille = { x: -.36, z: -.10, px: .67 / 2.56, pz: .21 / 2.56, y: .10 };
  function ajouter(objet, r, densite, x, y, z) {
    const c = { objet, r, densite, p: new Vector3(x, y, z), v: new Vector3(), w: new Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5), q: new Quaternion().random(), actif: true, sort: false };
    corps.push(c); return c;
  }
  /** Fait tomber un corps dans le gobelet, ou l'en fait ressortir par le haut. */
  function viser(c, oui) {
    if (oui === c.actif) return;
    if (oui && !c.sort) { c.p.set((Math.random() - .5) * .5, 4.4 + Math.random() * .4, (Math.random() - .5) * .5); c.v.set(0, -2.5, 0); c.w.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(6); }
    if (!oui) { c.v.set(c.v.x * .2, 3, c.v.z * .2); c.sort = true; } else c.sort = false;
    c.actif = oui;
  }
  function pas(dt, normale, niveau, poussee) {
    for (const c of corps) {
      if (c.sort) { c.v.y += 14 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y > 5) c.sort = false; }
      if (!c.actif) continue;
      const r = c.r, prof = niveau - (c.p.y + (normale.x * c.p.x + normale.z * c.p.z) / normale.y);
      const im = Math.min(1, Math.max(0, (prof + r) / (2 * r)));             // part immergée
      g.copy(normale).multiplyScalar(-9 + 9 * im / c.densite); c.v.addScaledVector(g, dt);
      c.v.x -= poussee.x * dt * (1 - .4 * im); c.v.z -= poussee.z * dt * (1 - .4 * im);
      c.v.multiplyScalar(Math.exp(-dt * (.4 + 4.2 * im))); c.w.multiplyScalar(Math.exp(-dt * 1.4));
      c.p.addScaledVector(c.v, dt);
    }
    for (let n = 0; n < 3; n++) for (let i = 0; i < corps.length; i++) {
      const c = corps[i]; if (!c.actif) continue; const r = c.r;
      for (let j = i + 1; j < corps.length; j++) {
        const d = corps[j]; if (!d.actif) continue;
        a.subVectors(d.p, c.p); const l = a.length() || 1e-3, e = r + d.r - l;
        if (e > 0) { a.multiplyScalar(e / l / 2); c.p.sub(a); d.p.add(a); a.multiplyScalar(4); c.v.sub(a); d.v.add(a); c.w.z += a.x * 3; d.w.x += a.z * 3; }
      }
      const sx = paille.x + (c.p.y - paille.y) * paille.px, sz = paille.z + (c.p.y - paille.y) * paille.pz, dx = c.p.x - sx, dz = c.p.z - sz, ls = Math.hypot(dx, dz) || 1e-3, es = r * .85 + .075 - ls;
      if (es > 0) { c.p.x += dx / ls * es; c.p.z += dz / ls * es; }
      const R = R0 + K * c.p.y - r * 1.02, l = Math.hypot(c.p.x, c.p.z);
      if (l > R) { const nx = c.p.x / l, nz = c.p.z / l, vn = c.v.x * nx + c.v.z * nz; c.p.x = nx * R; c.p.z = nz * R; if (vn > 0) { c.v.x -= nx * vn * 1.3; c.v.z -= nz * vn * 1.3; c.w.y += vn * 2; } }
      if (c.p.y < FOND + r * .9) { c.p.y = FOND + r * .9; if (c.v.y < 0) c.v.y *= -.2; }
    }
    for (const c of corps) {
      c.objet.visible = c.actif || c.sort; if (!c.objet.visible) continue;
      const w = c.w.length(); if (w > 1e-4) c.q.premultiply(q.setFromAxisAngle(axe.copy(c.w).divideScalar(w), w * dt));
      c.objet.position.copy(c.p); c.objet.quaternion.copy(c.q);
    }
  }
  const secouer = (f) => corps.forEach((c) => { c.v.x += (Math.random() - .5) * f; c.v.y += Math.random() * f * .7; c.v.z += (Math.random() - .5) * f; c.w.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(f * 2.5); });
  return { corps, ajouter, viser, pas, secouer };
}
