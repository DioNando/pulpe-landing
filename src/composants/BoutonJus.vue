<script setup>
import { computed, onMounted, onUnmounted, reactive, useTemplateRef } from 'vue';

/* Un petit gobelet : le jus choisi dedans, et les lettres qui flottent dessus.
   niveau : hauteur du jus au repos · survol : hauteur quand on s'approche */
const props = defineProps({ texte: { type: String, required: true }, jus: { type: Array, required: true }, niveau: { type: Number, default: .74 }, survol: { type: Number, default: .80 } });
const N = 20, id = `jus${Math.random().toString(36).slice(2, 8)}`, h = new Float32Array(N), v = new Float32Array(N);
const racine = useTemplateRef('racine'), vague = useTemplateRef('vague'), lettres = useTemplateRef('lettres');
const t = reactive({ l: 170, h: 62 }), calme = matchMedia('(prefers-reduced-motion: reduce)');
const BORD = 5, PENTE = 13;
// contour intérieur du gobelet : plus étroit en bas, coins ronds
const cuve = computed(() => { const { l, h: H } = t, r = 15, b = H - 2; return `M${BORD} 5L${BORD + PENTE - 2} ${b - r}Q${BORD + PENTE} ${b} ${BORD + PENTE + r} ${b}H${l - BORD - PENTE - r}Q${l - BORD - PENTE} ${b} ${l - BORD - PENTE + 2} ${b - r}L${l - BORD} 5Z`; });
let image = 0, avant = 0, dessus = false, niveau = props.niveau, vn = 0, xAvant = null, places = [], obs, oeil;

function dessiner(ms) {
  const { l, h: H } = t, pas = l / (N - 1), haut = 5 + (H - 7) * (1 - niveau), y = (i) => haut + h[i] + (calme.matches ? 0 : Math.sin(ms / 620 + i * .62) * 1.5);
  let d = `M0 ${H}V${y(0).toFixed(1)}`; for (let i = 1; i < N; i++) { const a = (i - .5) * pas; d += `Q${((i - 1) * pas).toFixed(1)} ${y(i - 1).toFixed(1)} ${a.toFixed(1)} ${((y(i - 1) + y(i)) / 2).toFixed(1)}`; } d += `L${l} ${y(N - 1).toFixed(1)}V${H}Z`;
  vague.value.setAttribute('d', d);
  lettres.value.forEach((e, i) => { const k = Math.min(N - 2, Math.max(1, Math.round(places[i] / pas))); e.style.transform = `translateY(${(h[k] * .55).toFixed(1)}px) rotate(${((h[k + 1] - h[k - 1]) * 2.2).toFixed(1)}deg)`; });
}
function boucle(ms) {
  const dt = Math.min((ms - avant) / 1000, .033); avant = ms;
  for (let s = 0; s < 2; s++) { const q = dt / 2; for (let i = 0; i < N; i++) { const g = h[Math.max(0, i - 1)], r = h[Math.min(N - 1, i + 1)]; v[i] += ((g + r - 2 * h[i]) * 900 - h[i] * 60 - v[i] * 2.6) * q; } let m = 0; for (let i = 0; i < N; i++) { h[i] = Math.max(-11, Math.min(11, h[i] + v[i] * q)); m += h[i] / N; } for (let i = 0; i < N; i++) h[i] -= m; }
  vn += (((dessus ? props.survol : props.niveau) - niveau) * 60 - vn * 9) * dt; niveau += vn * dt;
  dessiner(ms); image = requestAnimationFrame(boucle);
}
const pousser = (x, f) => { for (let i = 0; i < N; i++) v[i] += f * Math.exp(-(((i / (N - 1)) * t.l - x) ** 2) / 700); };
function bouger(e) { const x = e.clientX - racine.value.getBoundingClientRect().left; if (xAvant !== null && !calme.matches) pousser(x, Math.max(-60, Math.min(60, (x - xAvant) * 7))); xAvant = x; }
function entrer() { dessus = true; xAvant = null; if (calme.matches) figer(); }
function sortir() { dessus = false; if (calme.matches) figer(); }
const figer = () => { niveau = dessus ? props.survol : props.niveau; dessiner(0); };
function remuer() { if (!calme.matches) for (let i = 0; i < N; i++) v[i] += (i / (N - 1) - .5) * 520 + (Math.random() - .5) * 160; }
function mesurer() { t.l = racine.value.offsetWidth; t.h = racine.value.offsetHeight; places = lettres.value.map((e) => e.offsetLeft + e.offsetWidth / 2); if (!image) dessiner(0); }

onMounted(() => {
  obs = new ResizeObserver(mesurer); obs.observe(racine.value); mesurer(); document.fonts?.ready.then(() => racine.value && mesurer());
  // rien ne tourne quand le bouton n'est pas à l'écran
  oeil = new IntersectionObserver(([e]) => { cancelAnimationFrame(image); image = 0; if (e.isIntersecting && !calme.matches) { avant = performance.now(); image = requestAnimationFrame(boucle); } }); oeil.observe(racine.value);
});
onUnmounted(() => { cancelAnimationFrame(image); obs?.disconnect(); oeil?.disconnect(); });
</script>

<template>
  <button ref="racine" type="button" class="jus" :aria-label="texte" @pointerenter="entrer" @pointerleave="sortir" @pointermove="bouger" @focus="entrer" @blur="sortir" @click="remuer">
    <svg :viewBox="`0 0 ${t.l} ${t.h}`" aria-hidden="true">
      <defs>
        <linearGradient :id="id" x1="0" y1="1" x2="0" y2="0"><stop v-for="(c, i) in jus" :key="i" :offset="[.05, .5, .95][i]" :style="{ stopColor: c }" /></linearGradient>
        <clipPath :id="id + 'c'"><path :d="cuve" /></clipPath>
      </defs>
      <path :d="cuve" class="plastique" />
      <g class="paille"><path :d="`M${t.l - 38} ${t.h - 16}L${t.l - 25} -10L${t.l - 9} -19`" /><path :d="`M${t.l - 38} ${t.h - 16}L${t.l - 25} -10L${t.l - 9} -19`" /></g>
      <g :clip-path="`url(#${id}c)`"><path ref="vague" :fill="`url(#${id})`" class="liquide" /></g>
      <path :d="cuve" class="paroi" />
      <path :d="`M${BORD + 9} 15L${BORD + PENTE + 6} ${t.h - 20}`" class="reflet" />
      <rect x="1.5" y="1.5" :width="t.l - 3" height="7" rx="3.5" class="levre" />
    </svg>
    <span aria-hidden="true"><b v-for="(c, i) in texte" :key="i" ref="lettres">{{ c }}</b></span>
  </button>
</template>
