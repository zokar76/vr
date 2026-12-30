# Construire la visite d'un logement

## 1. Réunir la matière

La personne enregistre la page de l'annonce, toutes photos ouvertes et défilées jusqu'en bas, au format « page Web, un seul fichier (.mhtml) ». Puis :
`node <skill>/scripts/extraire.mjs annonce.mhtml <projet>`
Le script sort les photos, reconnaît les pièces d'après les titres et légendes de la page, écarte les autres logements du bas de page et écrit `visite.json` (ou `visite.nouvelle.json` s'il existe déjà). S'il ne trouve rien, la page a sans doute été enregistrée avant le chargement des photos. Si la structure de la page a changé, adapte `assets/modele/annonce.mjs` dans la copie du projet : l'app et le script partagent cette lecture.

Pas de collecte automatique sur le site (article 11.1 des conditions d'Airbnb). Usage privé uniquement ; pas de publication des photos de l'hôte, ni de l'adresse exacte.

Regarde chaque photo. Note la pièce, l'endroit d'où elle est prise, ce qu'on voit par les fenêtres. Une vidéo de l'annonce ou une photo 360 de l'hôte vaut mieux que dix photos : demande si elle existe. Il a aussi des photos classiques, des panoramas assemblés et des images de drone.

## 2. Choisir le niveau, lieu par lieu

| Niveau | Ce qu'on ressent | Matière | Coût |
|---|---|---|---|
| Photo en relief (`photos` + `relief`) | On est dans la pièce, profondeur réelle, on se penche de 25 cm | 1 photo | Gratuit, sur le PC |
| Panorama (`panorama`) | On est entouré, sans relief | Panorama ou 360 | Gratuit |
| Décor 3D (`nuage3d`) | On marche vraiment, on tourne autour | Plusieurs photos du même endroit, ou vidéo | Service payant ou reconstruction |

Commence toujours par la photo en relief pour tous les lieux : un résultat complet en une séance. Propose ensuite un décor 3D pour l'endroit qui compte le plus (souvent la terrasse). Dis clairement que « tourner autour de la maison » demande ce niveau et des photos extérieures sous plusieurs angles ; sinon, propose des points de vue reliés entre eux.

## 3. Photos en relief

Une fois, dans un dossier d'outils : `npm i @huggingface/transformers@4 sharp`. Puis, depuis ce dossier :
`node <skill>/scripts/relief.mjs chemin/salon.jpg chemin/cuisine.jpg`

Écrit `salon.relief.png` à côté de la photo. Modèle Depth Anything V2 Small, licence Apache 2.0, téléchargé au premier lancement, tourne sans carte graphique.

Deux estimations font la crédibilité, fais-les en regardant la photo :

- `champ` : angle horizontal couvert. Annonce immobilière au grand-angle : 85 à 95. Smartphone : 65 à 70. Smartphone ultra grand-angle : 100 à 105. Pour une photo verticale, `champ` reste la largeur : compte 50 à 60. Trop petit, la pièce paraît une maquette ; trop grand, un hangar.
- `proche` et `loin` : distance en mètres du premier et du dernier plan. Repères : porte 2,04 m de haut, plan de travail 0,90 m, assise 0,45 m, lit double 1,40 à 1,60 m de large. Salon : 1,2 à 5. Terrasse avec vue : `loin` à 40, au-delà le relief n'est plus perceptible.

Redimensionne les photos à 2560 px de large au plus, en JPEG. Redresse l'horizon avant de calculer le relief. Les défauts normaux sont des bords étirés autour des objets proches : réduis `rayon` ou augmente `proche`.

## 4. Décors 3D

Le marché change vite : **vérifie sur le web avant de recommander un service**. État en décembre 2026 :

- **Marble (World Labs)** : arrêt le 8 janvier 2027, plus de nouveaux comptes. Ne pas utiliser.
- **Atlas (World Labs)** : son remplaçant, photos vers scène 3D exportable. Tarifs relevés : environ 0,50 $ l'ébauche, 5 $ la version soignée, hors génération des vues. Lis les conditions du moment : l'offre gratuite donnerait des droits à l'éditeur sur les résultats et les envois. Demande l'accord de la personne avant tout envoi de photos et toute dépense.
- **SHARP (Apple)** : une photo vers 3D, sur PC avec carte NVIDIA. Modèle sous licence « recherche » uniquement : ne le propose pas pour ses usages courants.
- **Vidéo ou photos prises par lui** (30 à 100, en tournant autour) : reconstruction classique avec un logiciel de Gaussian Splatting. Fidèle, rien d'inventé.

Prépare le fichier pour le téléphone, 400 000 points au plus par lieu :
1. `npx @playcanvas/splat-transform -w -g cpu entree.ply --filter-nan -H 0 -d 400000 leger.ply` (la réduction doit être la dernière action, avec une sortie `.ply` ; retire `-g cpu` pour utiliser la carte graphique, plus rapide)
2. `npx @playcanvas/splat-transform -w -g cpu leger.ply lieu.sog`

Livre en **`.sog`**. Un `.spz` écrit par la version actuelle de cet outil n'est pas lu par la version de Spark du modèle (« Invalid gzip header »).

Repère : si le décor est à l'envers, bascule `"repere": "opencv"`. S'il est trop grand ou trop petit, mesure une porte et corrige `echelle`.

## 5. visite.json

```json
{
  "titre": "Un week-end à la montagne",
  "intro": "Le chalet, pièce par pièce.",
  "depart": "salon",
  "lieux": [
    { "id": "salon", "nom": "Salon", "type": "photos",
      "fichier": "lieux/salon.jpg", "relief": "lieux/salon.relief.png",
      "champ": 88, "proche": 1.2, "loin": 5,
      "liens": [{ "vers": "terrasse", "cap": 25, "hauteur": 0 }] },
    { "id": "chambre", "nom": "Chambre", "type": "photos", "vues": [
      { "fichier": "lieux/ch1.jpg", "champ": 80, "cap": 0 },
      { "fichier": "lieux/ch2.jpg", "champ": 80, "cap": 95 } ] },
    { "id": "terrasse", "nom": "Terrasse", "type": "panorama",
      "fichier": "lieux/vue.jpg", "champ": 180, "champVertical": 60 },
    { "id": "jardin", "nom": "Jardin", "type": "nuage3d",
      "fichier": "lieux/jardin.sog", "repere": "opencv", "invente": true, "rayon": 3 }
  ]
}
```

- Tous les caps sont en degrés : 0 devant, positif à droite, 180 derrière.
- `liens` : étiquettes posées dans l'image, là où l'on passerait (porte, baie). Repère leur cap sur l'aperçu. Les autres lieux sont toujours accessibles en baissant les yeux.
- `groupe` : les lieux qui le partagent forment une étape. Le casque propose alors « Autre angle » et « Suite : … », dans l'ordre de `visite.json`. C'est le réglage à préférer pour plusieurs photos d'une pièce.
- `vues` : plusieurs photos d'une même pièce autour de soi. Elles ne se raccordent pas : laisse 10 à 20 degrés entre elles.
- Panorama : `champ` 360 par défaut. `champVertical` se déduit pour une projection équirectangulaire ; pour un panorama assemblé, renseigne-le. `horizon` : degrés dont l'horizon est au-dessus du centre de l'image.
- `hauteurYeux` 1,6 par défaut, `rayon` limite le déplacement en mètres, `note` ajoute une ligne d'information, `inclinaison` redresse une vue, `position` décale un nuage 3D.
- 13 lieux ou groupes au plus.

Le décor extérieur peut être complété par ses images de drone en `panorama` ou `photos`. Garde l'ordre d'arrivée réel : entrée, pièce de vie, terrasse, chambres.

## 6. Présélection automatique dans l'app

- `annonce.mjs` lit les légendes, `pieces-image.js` regarde chaque photo (CLIP ViT-B/32, licence MIT, 64 Mo, sur l'appareil), `selection.mjs` choisit.
- Régler les quantités : `QUOTAS`, `MAX` et `MAX_CHAMBRES` dans `selection.mjs`. Une photo par lieu d'abord, puis les suppléments ; jusqu'à deux pièces avec vue en plus ; détails, plans, personnes et quasi-doublons écartés.
- Notes : autour de 5 et plus, la reconnaissance est fiable ; sous 3,5 la photo reste « Autres photos ». `vitre` à 7 et plus signale une grande baie avec vue.
- Sans le modèle (hors ligne au premier usage), le tri se fait d'après les légendes seules, et l'app le dit.
- Une page de favoris est refusée : elle ne contient que quelques photos par logement.
- D'un appareil à l'autre : « Envoyer vers un autre appareil » produit un fichier `.visite` (`transfert.js`), à choisir ensuite dans l'app du second appareil. Il contient des photos d'annonce : usage privé, jamais dans le dépôt.
- Séjours : chaque visite porte un champ `sejour` (texte). `visite.html?sejour=Nom` charge tous les logements de ce séjour, avec une salle de choix, puis en levant les yeux « Tous les logements » et « Salon chez … » (même `piece` dans le logement suivant).

## Immersion et netteté

`autour.js` prolonge chaque photo sur 360° (miroir de plus en plus flou, forme de pièce déduite du relief) et agrandit les petites photos. Ce prolongement n'est pas le logement : le dire, ne jamais y ajouter de détail inventé sans l'annoncer. Une photo de moins de 1 200 px couvre un angle plus petit, sinon elle est floue.
