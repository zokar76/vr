# 1. Le système solaire

Une seule app, dossier `systeme-solaire`, port 8081. **But :** flotter dans l'espace, aller d'un astre à l'autre et ressentir les tailles, surtout celle de Jupiter.

## Ce que vit la personne
Il démarre dans l'espace, étoiles tout autour, Terre devant lui. En baissant les yeux, il trouve un tableau de bord : Soleil, huit planètes, Lune. Il en fixe un, il y va.

Près de chaque astre, quatre commandes au regard :
- **S'approcher / S'éloigner**
- **Comparer à la Terre** : la Terre apparaît à côté, à la même distance que l'astre
- **Fiche** : nom, diamètre, distance au Soleil, durée du jour et de l'année, une phrase marquante
- **Repartir** : retour au tableau de bord

Deux vues d'ensemble dans le menu :
- **Maquette** : tout le système à hauteur de table, orbites tracées, planètes en mouvement. Fixer une planète pour y aller. Afficher « distances et tailles non respectées ».
- **Vraies distances** : le Soleil réduit à une boule de 1 m. La Terre est une bille de 9 mm à 107 m, Jupiter une boule de 10 cm à 559 m, Neptune est à 3,2 km. Montre surtout le vide.

## La règle qui fait tout : même distance pour tous
Si l'on s'arrête à « 3 rayons » de chaque planète, Mercure et Jupiter remplissent la vue de la même façon et la taille ne se ressent plus. **On arrive donc toujours à 200 000 km du centre de la planète**, puis on s'approche si l'on veut.

| À 200 000 km | Taille dans la vue | Par rapport à la Terre |
|---|---|---|
| Lune | 1,0° | 0,27 |
| Mercure | 1,4° | 0,38 |
| Mars | 1,9° | 0,53 |
| Vénus | 3,5° | 0,95 |
| Terre | 3,7° | 1 |
| Neptune | 14,2° | 3,9 |
| Uranus | 14,7° | 4,0 |
| Saturne | 35,1° (anneaux 86,3°) | 9,4 |
| Jupiter | 41,9° | 11,2 |

Soleil : à 200 000 km on serait dedans. Arrivée à 2 millions de km, 40,7°, et le dire à l'écran.

## Le voyage
- Par défaut : fondu, 2 secondes d'étoiles, arrivée. Rien ne bouge autour de la personne.
- Option « Trajet » : approche lente et droite de l'astre, 8 secondes, vue rétrécie. Seulement si la personne l'active.
- S'approcher : par paliers, en fondu. Jamais de rotation de la vue.

## Technique
- Garder la personne à l'origine et déplacer les astres. Les placer à 300 m avec un rayon de `300 × rayon / distance` : angle exact, yeux au loin. À très courte distance (moins de 1,2 rayon), réduire plutôt toute la scène.
- Plusieurs astres visibles : les classer par vraie distance, le plus proche devant.
- Lumière venant du Soleil, face nuit sombre mais lisible. Inclinaison des axes et aplatissement de Jupiter et Saturne respectés, rotation à peine visible.
- Anneaux de Saturne : valeurs et conseils dans `3-saturne.md`.
- Sphères de 64 segments, textures 2048 px (4096 pour l'astre visité), un seul astre en haute définition à la fois. Libérer la mémoire au départ.
- Vu d'une planète, les autres sont de simples points : c'est exact. Ajouter leurs noms, pas les grossir.

## Étapes
1. Terre, Jupiter, tableau de bord et « Comparer à la Terre ». **La faire essayer avant de continuer.**
2. Toutes les planètes, Soleil, Lune, fiches, s'approcher.
3. Maquette et vraies distances.
4. Escales : se poser sur la Lune (`2-lune.md`), passer sous les anneaux de Saturne (`3-saturne.md`).
5. Bonus au choix : grandes lunes de Jupiter, ceinture d'astéroïdes, clairière la nuit avec Jupiter à la place de la Lune (21,4° contre 0,52°).

**Réussi si** La personne arrive devant Jupiter, fait apparaître la Terre à côté et comprend sans lire un chiffre.
