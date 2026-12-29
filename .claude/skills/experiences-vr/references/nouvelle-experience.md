# Créer autre chose qu'une visite

Garde `moteur-vr.js`, `journal.js`, `style.css`, `reglages.json`, `essai.html` et `essai.js`. Écris ton script et pars de `visite.html` pour la page (la carte d'imports three.js et Spark y est ; versions figées, testées ensemble).

```js
import { MoteurVR, chargerReglages, etiquette, versPosition, liberer, THREE } from './moteur-vr.js';
const moteur = new MoteurVR(await chargerReglages());
moteur.scene.add(monDecor);
moteur.placer([0, 0, 0], 0, 1.6);             // position, cap en degrés, hauteur des yeux
moteur.rayonDeplacement = 3;                  // 0 = immobile
moteur.auChaqueImage.push(dt => { /* animation, dt en secondes */ });

const e = etiquette('Vers Jupiter');
e.position.copy(versPosition(20, 0, 2)); e.lookAt(0, 1.6, 0);
moteur.scene.add(e);
moteur.ajouterCible(e, { delai: 1.6, action: () => moteur.fondu(() => changerDeScene()) });

document.getElementById('vr').onclick = () => moteur.demarrer({ vr: true });   // dans un clic, sinon pas de plein écran
document.getElementById('ecran').onclick = () => moteur.demarrer({ vr: false });
```

- `survol(bool)` réagit au regard ; `delai: 0` réserve la cible au bouton. `viderCibles()` puis `liberer(groupe)` avant chaque changement de scène, sinon la mémoire du téléphone sature.
- Appui bref : valider. Appui long : recentrer.
- `moteur.etape(dt)` calcule une image : pratique pour tester sans casque.
- Rendu en deux passes : vise moins de 150 000 triangles et 100 appels de dessin par œil, lumières précalculées ou matériaux simples, pas d'ombres dynamiques.
- N'écris jamais dans `renderer` directement pendant le rendu (taille, cible, viewport) : le moteur s'en charge.

## Idées déjà exprimées par la personne

- **Système solaire, ressentir la taille de Jupiter** : la précision des nombres casse aux distances réelles. Réduis l'échelle, garde la personne à l'origine et déplace les astres. La taille ne se ressent que par comparaison : fais passer la Terre devant Jupiter à la même distance.
- **Albums photo pour ses proches** (déjà fait : dossier `photos/` du dépôt, à faire évoluer plutôt qu'à refaire) : galerie au regard, tirages de 1,5 à 2 m, distance 2 à 3 m, une seule photo haute définition chargée à la fois. Bon usage de ses panoramas.
- **Repérage et paysages de voyage** : ses panoramas et images de drone via le modèle de visite. Pour une vue reconstruite depuis un relief topographique, vérifie d'abord les données ouvertes du pays et leur licence.

Son au clic de démarrage seulement (`AudioContext` bloqué sinon), avec un casque audio si possible.

Hors ligne : `sw.js` garde l'app sur l'appareil. Ajoute tes fichiers à sa liste `BASE` et change le nom de `CACHE`, ou retire l'enregistrement si tu n'en veux pas. Deux projets servis à la même adresse partagent ce cache : donne un autre port à chaque projet.
