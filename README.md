# Pulpe

Page de démonstration : un cocktail de fruits en 3D, préparé puis bu au fil du défilement.

**[Voir la page](https://dionando.github.io/pulpe-landing/)**

- Quatre fruits entrent, s'ouvrent en tranches et ressortent.
- Le gobelet se remplit : glaçons, morceaux, puis jus versé en couches qu'on remue.
- On compose son mélange avec un à trois fruits, et la page change de couleur et de nom.
- À la fin, le niveau baisse dans le gobelet et derrière la page.

## Lancer

```
npm install
npm run dev
```

## Comment c'est fait

Vue 3, Three.js et Vite. Aucune image ni modèle externe : tout sort des scripts Python du dossier `modele`, exécutés par Blender.

| Quoi | Où |
|---|---|
| Mise en scène au défilement | `src/scene/parcours.js` |
| Liquide (shader) | `src/scene/liquide.js` |
| Glaçons et morceaux qui flottent | `src/scene/flottants.js` |
| Fruits qui s'ouvrent | `src/scene/fruits.js` |
| Parfums, couleurs et noms des mélanges | `src/parfums.js` |

Le liquide n'est pas simulé : pour chaque pixel, le shader calcule la longueur de jus traversée par le regard, puis en déduit la teinte.

## Refaire les modèles

```
python modele/police.py node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2 modele/police.ttf
blender -b --factory-startup -P modele/pulpe.py
blender -b --factory-startup -P modele/fruits.py
blender -b modele/fruits.blend -P modele/vignettes.py
npm run modele
```

Polices : Bagel Fat One et Figtree, sous licence SIL Open Font.
