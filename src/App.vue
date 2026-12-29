<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, shallowReactive, useTemplateRef, watchEffect } from 'vue';
import { composer, FRUITS, PAGES } from './parfums';
import BoutonJus from './composants/BoutonJus.vue';

const images = import.meta.glob('./vignettes/*.webp', { eager: true, import: 'default' }), vignette = (cle, etat) => images[`./vignettes/${cle}-${etat}.webp`];

const ETAPES = [
  { cle: 'mangue', titre: ['On garde', 'les joues'], texte: 'Une grande tranche de chaque côté du noyau, quadrillée puis taillée en cubes.' },
  { cle: 'litchi', titre: ['Une coque', 'qui craque'], texte: 'Un coup d’ongle suffit. Dessous, la chair est blanche, ferme, et sent un peu la rose.' },
  { cle: 'pasteque', titre: ['Rouge jusqu’à', 'l’écorce'], texte: 'Une tranche en quartiers, le reste au mixeur. On laisse quelques pépins.' },
  { cle: 'ananas', titre: ['Cinq tranches,', 'un quartier'], texte: 'Les tranches passent au mixeur. Le quartier finit sur le bord du gobelet.' },
];
const COMPTOIR = computed(() => [
  { cle: 'glace', titre: ['D’abord', 'la glace'], texte: 'Cinq glaçons, puis les morceaux de fruits.' },
  { cle: 'jus', titre: ['Le jus,', 'en couches'], texte: 'Du fond vers le haut.', couches: compo.value.noms },
  { cle: 'remue', titre: ['Puis on', 'remue'], texte: 'Les couleurs se mélangent. Une paille, un quartier d’ananas, de la menthe : c’est prêt.' },
]);

const toile = useTemplateRef('toile'), noms = useTemplateRef('noms'), nappe = useTemplateRef('nappe');
const choix = ref(['pasteque', 'mangue', 'ananas']), compo = computed(() => composer(choix.value));
const ui = shallowReactive({ compo: compo.value, secousses: 0 }), etat = reactive({ pret: false, sans3d: false, zone: 'hero' });
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const accueil = useTemplateRef('accueil'), panneau = useTemplateRef('panneau'); let gobelet, parti = false, textes = [];
const GORGEE = { cle: 'gorgee', titre: ['Et maintenant,', 'buvez'], texte: 'Continuez à défiler, le niveau baisse.' };

// un fruit au moins ; au quatrième, le plus ancien laisse sa place
const bloque = (cle) => choix.value.length === 1 && choix.value[0] === cle;
const basculer = (cle) => { choix.value = choix.value.includes(cle) ? choix.value.filter((c) => c !== cle) : [...choix.value, cle].slice(-3); };
const page = computed(() => {
  const z = etat.zone;
  if (z in FRUITS) return FRUITS[z];
  if (z === 'gorgee' || z === 'fin') return { ...PAGES.gorgee, mot: compo.value.jus[0] };
  return z === 'hero' || z === 'choix' ? compo.value : PAGES.comptoir;
});
watchEffect(() => {
  ui.compo = compo.value; const s = document.documentElement.style;
  s.setProperty('--fond', page.value.fond); s.setProperty('--encre', page.value.encre); s.setProperty('--mot', page.value.mot); s.setProperty('--jus', compo.value.jus[1]);
});
/** Appelée à chaque image par la scène : les plans de fond suivent le même défilement que la 3D. */
function image(pose) {
  // la page ne passe au crème qu'une fois recouverte par le jus
  etat.zone = pose.zone === 'gorgee' && pose.niveau === 1 && pose.page < .97 ? 'choix' : pose.zone;
  // un texte n'est lisible qu'à sa place : il s'efface en arrivant et en repartant, jamais deux à la fois
  const vh = innerHeight, large = innerWidth > 820;
  for (const { el, bloc } of textes) {
    const r = bloc.getBoundingClientRect(), p = (vh / 2 - r.top) / r.height, entre = Math.min(1, Math.max(0, (p - .04) / .12)), sort = Math.min(1, Math.max(0, (p - .80) / .11)), o = entre * (1 - sort);
    el.style.opacity = o; el.style.visibility = o ? 'visible' : 'hidden'; el.style.setProperty('--loin', ((1 - entre) ** 2 - sort ** 2).toFixed(3));   // 1 avant, 0 en place, -1 après
  }
  // chaque couche s'affiche quand on la verse
  document.querySelectorAll('.couches li').forEach((li, i, l) => li.classList.toggle('verse', pose.niveau > .04 + i / l.length * .92));
  const p = panneau.value.getBoundingClientRect().top / vh, reste = Math.max(0, 1 + p / .16); panneau.value.style.opacity = Math.min(1, reste); panneau.value.style.visibility = reste ? 'visible' : 'hidden';
  const bas = 1 - Math.min(1, scrollY / (vh * .16)); accueil.value.style.opacity = bas; accueil.value.style.visibility = bas ? 'visible' : 'hidden';
  noms.value.forEach((el, i) => { const t = pose.fruit - i, vu = t > -.12 && t < 1.15; el.style.visibility = vu ? 'visible' : 'hidden'; if (!vu) return;
    const d = (.42 - t) * 34 + (t < .1 ? (.1 - t) * 420 : 0) - (t > .8 ? (t - .8) * 420 : 0);
    // « Ananas » monte le long de l'écran, les autres le traversent
    el.style.transform = large && ETAPES[i].cle === 'ananas' ? `translate3d(0,calc(-50% + ${d * 1.5}vh),0) rotate(180deg)` : `translate3d(${d}vw,-50%,0)`; });
  nappe.value.style.visibility = pose.page > .001 ? 'visible' : 'hidden'; nappe.value.style.transform = `translate3d(0,${(1 - pose.page) * 100}%,0)`;
}
const resservir = () => scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' });

onMounted(async () => {
  textes = [...document.querySelectorAll('.texte')].map((el) => ({ el, bloc: el.parentElement }));
  try {
    const { creerGobelet } = await import('./scene/gobelet');
    const g = await creerGobelet({ canvas: toile.value, base: import.meta.env.BASE_URL, ui, calme, image });
    if (parti) return g.detruire();
    gobelet = g; etat.pret = true;
  } catch (e) { console.error(e); etat.sans3d = true; }
});
onUnmounted(() => { parti = true; gobelet?.detruire(); });
</script>

<template>
  <div :class="{ sans3d: etat.sans3d, anime: etat.pret }">
    <div class="fond" aria-hidden="true">
      <span v-for="e in ETAPES" :key="e.cle" ref="noms" :class="['nom', `nom-${e.cle}`]">{{ FRUITS[e.cle].nom }}</span>
      <div ref="nappe" class="nappe"><i></i></div>
    </div>
    <canvas ref="toile" :class="{ pret: etat.pret }" aria-hidden="true"></canvas>

    <main>
      <section data-cle="hero" class="hero">
        <h1 :class="{ releve: etat.pret }">Pulpe</h1>
        <div ref="accueil" class="bas">
          <p>Un cocktail de fruits, préparé sous vos yeux.</p>
          <BoutonJus v-if="!etat.sans3d" texte="Secouer" :jus="compo.jus" @click="ui.secousses++" />
        </div>
      </section>

      <section v-for="e in [...ETAPES, ...COMPTOIR]" :key="e.cle" :data-cle="e.cle" class="etape">
        <div :class="['texte', `t-${e.cle}`]">
          <h2><span>{{ e.titre[0] }}</span> <span>{{ e.titre[1] }}</span></h2>
          <p>{{ e.texte }}</p>
          <ol v-if="e.couches" class="couches"><li v-for="(n, i) in e.couches" :key="n" :style="{ '--couche': compo.jus[e.couches.length === 1 ? 1 : e.couches.length === 2 ? i * 2 : i] }">{{ n }}</li></ol>
        </div>
      </section>

      <section data-cle="choix" class="choix">
        <div ref="panneau" class="panneau">
          <h2>À vous de composer</h2>
          <p>Un à trois fruits.</p>
          <fieldset>
            <legend>Fruits du cocktail</legend>
            <label v-for="(f, cle) in FRUITS" :key="cle" :class="{ bloque: bloque(cle) }">
              <input type="checkbox" :checked="choix.includes(cle)" :disabled="bloque(cle)" @change="basculer(cle)">
              <span class="fruit" :style="{ '--flaque': f.jus[2] }"><i><img class="entier" :src="vignette(cle, 'entier')" alt="" width="288" height="288"><img class="coupe" :src="vignette(cle, 'coupe')" alt="" width="288" height="288"></i>{{ f.nom }}</span>
            </label>
          </fieldset>
          <div class="servi">
            <p class="resultat" aria-live="polite">{{ compo.nom }}</p>
            <BoutonJus v-if="!etat.sans3d" texte="Secouer" :jus="compo.jus" @click="ui.secousses++" />
          </div>
        </div>
      </section>

      <section data-cle="gorgee" class="etape gorgee">
        <div class="texte t-gorgee"><h2><span>{{ GORGEE.titre[0] }}</span> <span>{{ GORGEE.titre[1] }}</span></h2><p>{{ GORGEE.texte }}</p></div>
      </section>

      <section data-cle="fin" class="fin">
        <div class="bas">
          <h2>Plus une goutte</h2>
          <BoutonJus texte="Resservir" :jus="compo.jus" :niveau=".16" :survol=".82" @click="resservir" />
        </div>
      </section>
    </main>
  </div>
</template>
