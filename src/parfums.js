/* Du fond du gobelet vers la surface : le plus foncé coule, le plus clair flotte.
   fond, mot, encre : couleurs de la page · dedans : morceaux plongés dans le gobelet */
export const FRUITS = {
  passion: { nom: 'Passion', vif: '#c4144f', jus: ['#c4144f', '#f0641e', '#ffae12'], densite: 1.2, fond: '#ffb81f', mot: '#6b2f9e', encre: '#2b0f45', dedans: { mangue: 1, litchi: 0 }, graines: 90 },
  litchi:  { nom: 'Litchi',  vif: '#ff5f8a', jus: ['#f0245e', '#ff6f94', '#ffc4cf'], densite: 1.05, fond: '#b7dc4a', mot: '#ff4f7f', encre: '#26380a', dedans: { mangue: 0, litchi: 4 }, graines: 0 },
  mangue:  { nom: 'Mangue',  vif: '#ff8a05', jus: ['#ff6a00', '#ff9a05', '#ffc02e'], densite: 1.5, fond: '#12a594', mot: '#ffcb3d', encre: '#04302b', dedans: { mangue: 5, litchi: 0 }, graines: 0 },
  ananas:  { nom: 'Ananas',  vif: '#ffd93b', jus: ['#ffc400', '#ffd93b', '#fff0a0'], densite: .95, fond: '#ff6a4d', mot: '#ffe98a', encre: '#4a1208', dedans: { mangue: 2, litchi: 2 }, graines: 0 },
};
export const PAGES = {
  comptoir: { fond: '#5b2a8c', mot: '#ffb81f', encre: '#fff3dc' },
  gorgee: { fond: '#fff1d6', encre: '#3a1030' },
};
const VIOLET = PAGES.comptoir, NOMS = {
  p: ['Grain de passion', VIOLET], l: ['Litchi givré', FRUITS.litchi], m: ['Tout mangue', FRUITS.mangue], a: ['Ananas franc', FRUITS.ananas],
  pl: ['Rouge à lèvres', FRUITS.litchi], pm: ['Coup de soleil', FRUITS.mangue], pa: ['Pépin doré', VIOLET], lm: ['Rose des sables', FRUITS.mangue], la: ['Nuage rose', FRUITS.litchi], ma: ['Plein été', FRUITS.ananas],
  plm: ['Fin de journée', VIOLET], pla: ['Fête foraine', FRUITS.litchi], pma: ['Grand soleil', FRUITS.mangue], lma: ['Matin calme', FRUITS.ananas],
};
const moyenne = (a, b) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');

/** Un à trois fruits → nom, couleurs du jus, ce qui flotte dedans et couleurs de la page. */
export function composer(choix) {
  const cles = Object.keys(FRUITS).filter((c) => choix.includes(c)), f = cles.map((c) => FRUITS[c]), [nom, page] = NOMS[cles.map((c) => c[0]).join('')];
  const jus = f.length === 1 ? f[0].jus : f.length === 2 ? [f[0].vif, moyenne(f[0].vif, f[1].vif), f[1].vif] : f.map((x) => x.vif);
  const dedans = f.length === 1 ? f[0].dedans : { mangue: cles.includes('mangue') ? 3 : 0, litchi: cles.includes('litchi') ? 3 : 0 };
  const n = f.map((x) => x.nom.toLowerCase()), couches = n.length === 1 ? `${f[0].nom}, du fond jusqu’en haut.` : `${f[0].nom} au fond, ${n.length === 3 ? `${n[1]} au milieu, ` : ''}${n.at(-1)} sur le dessus.`;
  return { nom, couches, jus, dedans, graines: cles.includes('passion') ? (f.length === 1 ? 90 : 60) : 0, densite: f.reduce((s, x) => s + x.densite, 0) / f.length, fond: page.fond, mot: page.mot, encre: page.encre };
}
