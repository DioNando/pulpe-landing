import { Color, Matrix4, Vector2, Vector3 } from 'three';

/* Intérieur du gobelet : cône de rayon R0 + K·y. Mêmes cotes que modele/pulpe.py, moins l'épaisseur. */
export const R0 = .60, K = .125, FOND = .075;

/** Tout ce que partagent le liquide et les objets plongés dedans. */
export const uniformes = {
  uInv: { value: new Matrix4() }, uMonde: { value: new Matrix4() }, uOeil: { value: new Vector3() }, uDroite: { value: new Vector3(1, 0, 0) },
  uNormale: { value: new Vector3(0, 1, 0) }, uNiveau: { value: 1.95 }, uVague: { value: 0 }, uTemps: { value: 0 },
  uJus: { value: [0, 1, 2].map(() => new Color()) }, uAvant: { value: [0, 1, 2].map(() => new Color()) },
  uVerse: { value: 1 }, uCouche: { value: 0 }, uDens: { value: new Vector2(1.5, 1.5) }, uSoleil: { value: new Vector3(-.45, .55, .7).normalize() },
};

/* Le rayon de l'œil traverse un volume convexe (cône, fond, surface) : entrée et sortie se calculent
   directement, sans marcher pas à pas. La longueur traversée donne la teinte. */
export const GLSL = /* glsl */`
uniform mat4 uInv, uMonde; uniform vec3 uOeil, uDroite, uNormale, uSoleil; uniform float uNiveau, uVague, uTemps, uVerse, uCouche; uniform vec3 uJus[3], uAvant[3]; uniform vec2 uDens;
const float R0 = ${R0.toFixed(4)}, K = ${K.toFixed(4)}, FOND = ${FOND.toFixed(4)};
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bruit(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float vague(vec2 p){ return uVague * (sin(p.x*7.+uTemps*8.) * .5 + sin(p.y*6.-uTemps*6.7+1.) * .35 + sin((p.x-p.y)*11.+uTemps*11.) * .2); }
float dessus(vec3 p){ return dot(p - vec3(0., uNiveau, 0.), uNormale) - vague(p.xz); }
/* x = entrée, y = sortie, z = 1 si le rayon entre par la surface */
vec3 traverse(vec3 o, vec3 d){
  float r = R0 + K*o.y, a = d.x*d.x + d.z*d.z - K*K*d.y*d.y, b = o.x*d.x + o.z*d.z - K*d.y*r, c = o.x*o.x + o.z*o.z - r*r, q = b*b - a*c;
  if (q <= 0. || a < 1e-4) return vec3(0.);
  q = sqrt(q); float t0 = (-b-q)/a, t1 = (-b+q)/a, s = 0.;
  if (d.y > 1e-4) t0 = max(t0, (FOND-o.y)/d.y); else if (d.y < -1e-4) t1 = min(t1, (FOND-o.y)/d.y); else if (o.y < FOND) return vec3(0.);
  t0 = max(t0, 0.);
  float sd = dot(d, uNormale), s0 = dot(o - vec3(0., uNiveau, 0.), uNormale);
  if (abs(sd) > 1e-4) {
    float t = -s0/sd; t = (vague((o + d*t).xz) - s0)/sd;   // une correction suffit, les vagues sont basses
    if (sd > 0.) t1 = min(t1, t); else if (t > t0) { t0 = t; s = 1.; }
  } else if (s0 > 0.) return vec3(0.);
  return t1 > t0 ? vec3(t0, t1, s) : vec3(0.);
}
vec3 degrade(vec3 a, vec3 b, vec3 c, float y){ vec3 fondu = mix(mix(a, b, smoothstep(0., .5, y)), c, smoothstep(.45, 1., y)), net = mix(mix(a, b, smoothstep(.29, .34, y)), c, smoothstep(.60, .65, y)); return mix(fondu, net, uCouche); }
vec4 teinte(vec3 p){   // rgb + densité
  float n = bruit(vec3(p.x*2.2, p.y*1.6 - uTemps*.06, p.z*2.2)) - .5, y = p.y / 2.1 + n*mix(.30, .05, uCouche) + n*uCouche*(1.-uCouche)*4.;   // à mi-mélange, les couches s'enroulent
  float m = 1. - smoothstep(-.12, .12, p.y/2.1 + n*.7 - mix(1.45, -.45, uVerse) );
  m = 1. - m; if (uVerse >= 1.) m = 1.;
  return vec4(mix(degrade(uAvant[0],uAvant[1],uAvant[2],y), degrade(uJus[0],uJus[1],uJus[2],y), m), mix(uDens.x, uDens.y, m));
}`;

export const liquideVertex = /* glsl */`
varying vec3 vP; uniform mat4 uInv;
void main(){ vec4 m = modelMatrix * vec4(position, 1.); vP = (uInv * m).xyz; gl_Position = projectionMatrix * viewMatrix * m; }`;

export const liquideFragment = /* glsl */`
varying vec3 vP; ${GLSL}
void main(){
  vec3 d = normalize(vP - uOeil), h = traverse(uOeil, d); float l = h.y - h.x;
  if (l <= 0.) discard;
  vec3 a = uOeil + d*h.x, somme = vec3(0.); float reste = 1., pas = l/5.;
  for (int i = 0; i < 5; i++) {
    vec3 p = a + d*(float(i)+.5)*pas; vec4 c = teinte(p); float T = exp(-c.a*pas*2.1);
    float R = R0 + K*p.y, bord = dot(p.xz, uSoleil.xz)/R;            // le jus s'éclaire du côté du soleil et par le fond
    vec3 lum = c.rgb * (.80 + .30*bord + .16*smoothstep(1., 0., p.y));
    somme += lum*reste*(1.-T); reste *= T;
  }
  float al = 1. - reste*.55; somme += somme/max(1.-reste,.2)*(al-(1.-reste));
  vec3 n = normalize(vec3(a.x, 0., a.z)); vec3 surf = teinte(a).rgb;
  float R = R0 + K*a.y, rr = length(a.xz)/R;
  if (h.z > .5) {                                                      // on regarde la surface d'en haut
    vec2 e = vec2(.02, 0.); vec3 N = normalize(uNormale - vec3(vague(a.xz+e.xy)-vague(a.xz-e.xy), 0., vague(a.xz+e.yx)-vague(a.xz-e.yx))/.04);
    vec3 r = reflect(d, N); float f = .04 + .96*pow(1.-max(dot(N,-d),0.), 5.);
    somme = mix(somme, surf*1.12 + .05, .55) + f*.45 + pow(max(dot(r,uSoleil),0.), 60.)*1.1;
    somme += surf*.35*smoothstep(.90, .985, rr);                       // ménisque
    al = max(al, .93);
  } else {
    float s = -dessus(a); somme += (surf*.5+.12)*smoothstep(.045, .0, s);   // liseré clair au ras de la surface
    somme *= mix(.80, 1., smoothstep(0., .45, abs(dot(n, d))));             // les bords du cylindre s'assombrissent
  }
  gl_FragColor = vec4(somme, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Fait passer une matière three.js sous le liquide : teinte selon la profondeur, loupe du gobelet. `vitre` = reflets seuls, fond transparent. */
export function plonger(m, { vitre = 0, lentille = true } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vPc; ${GLSL}`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vec4 pc = uInv * modelMatrix * mvPosition;
        ${lentille ? `float sous = smoothstep(.012, -.012, dessus(pc.xyz)) * step(length(pc.xz), R0 + K*pc.y + .02);
        float lat = dot(pc.xyz, uDroite), Rr = R0 + K*pc.y; pc.xyz += uDroite * lat * .22 * sous * (1. - smoothstep(.55, 1., abs(lat)/Rr));` : ''}
        vPc = pc.xyz; mvPosition = viewMatrix * uMonde * pc; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vPc; ${GLSL}`)
      .replace('#include <opaque_fragment>', `
        ${vitre ? `float ecl = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b); float fr = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);
        outgoingLight = outgoingLight * ${vitre.toFixed(2)} + fr*.22; diffuseColor.a = clamp(ecl*.32 + fr*.27 + .04, 0., .92);` : 'diffuseColor.a = 1.;'}
        { vec3 v = uOeil - vPc; float dist = length(v); vec3 h = traverse(vPc, v/dist); float l = max(0., min(h.y, dist) - h.x);
          if (l > 0.) { vec4 c = teinte(vPc + v/dist*(h.x + l*.5)); float T = exp(-c.a*l*1.55); vec3 sc = c.rgb*(.86 + .3*dot(vPc.xz, uSoleil.xz));
            outgoingLight = outgoingLight*mix(vec3(1.), c.rgb, .55*(1.-T))*T + sc*(1.-T)${vitre ? '*diffuseColor.a' : ''}; } }
        #include <opaque_fragment>`);
    if (vitre) s.fragmentShader = s.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => `plonge${vitre}${lentille}`;
  if (vitre) m.premultipliedAlpha = true;
  m.transparent = true;                       // l'ordre de dessin est fixé à la main par renderOrder
  return m;
}
