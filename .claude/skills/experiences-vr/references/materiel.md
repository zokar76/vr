# Matériel, réglage, pannes

Modèle exact : article Amazon B0HN73JGLT, « Destek VR5 » selon la personne. La fiche n'a pas pu être lue ; les valeurs d'optique du modèle sont des valeurs de départ plausibles, pas des données constructeur. Le réglage en casque fait foi.

## Régler (une fois) : essai.html

Tout se fait en fixant les boutons des yeux ; garder le regard répète le réglage.

1. Régler d'abord les molettes du casque pour la netteté.
2. **Écart** : jusqu'à ne plus voir double et ne plus forcer.
3. **Courbure** : jusqu'à ce que la grille ait des lignes droites, bords compris.
4. **Taille** : derrière soi, la porte jaune mesure 2 m et doit le paraître.
5. **Enregistrer** : garde les valeurs dans le téléphone et, si le serveur tourne, dans `reglages.json`. Recopie-les ensuite dans les autres projets.
6. Appuyer sur chaque bouton : le panneau et `journal.txt` montrent ce qui est reçu.

## reglages.json

`largeurEcranMm` et `hauteurEcranMm` : surface d'affichage du Pixel 9 Pro XL, à changer pour un autre téléphone. `ecartLentillesMm` : centres des deux images. `ecartYeuxMm` : écart des yeux dans la scène, change la taille perçue. `distanceEcranLentilleMm` : grossissement. `k1`, `k2` : courbure. `decalageVerticalMm` : si l'image est trop haute ou basse. `champMaxDeg` : demi-angle rendu. `nettete` : 0,75 par défaut ; monte à 1 si c'est fluide, descends à 0,6 sinon.

Les valeurs enregistrées dans le téléphone l'emportent sur `reglages.json`. Pour repartir de zéro : effacer les données du site dans Chrome.

## Pannes

| Symptôme | Cause probable | Action |
|---|---|---|
| La vue ne suit pas la tête | Page en http, ou capteurs bloqués | Passer par https ou localhost ; Chrome, paramètres du site, capteurs de mouvement |
| Image double | Écart, ou téléphone décentré | Centrer la ligne noire sur la cloison, puis régler l'écart |
| Lignes courbes | Courbure | essai.html |
| La vue dérive lentement | Dérive du gyroscope | Appui long pour recentrer |
| Le bouton du casque ne fait rien | Il n'atteint pas l'écran | Vérifier `journal.txt` ; le regard suffit toujours |
| Télécommande muette | Mauvais mode | Essayer les autres modes au démarrage de la télécommande et relire `journal.txt` |
| Saccades | Trop de points 3D ou photos trop lourdes | 400 000 points, 2560 px, `nettete` 0,6 |
| Téléphone chaud, image qui ralentit | Bridage thermique | Pause, luminosité baissée, scène allégée |
| Écran noir ou retour à l'accueil | Sortie du plein écran | Relancer, éviter les gestes de bord, couper les notifications |
| « fichier illisible » | Format ou nom | `verifier.mjs`, puis `journal.txt` |
| Une visite a disparu | Autre adresse ou autre appareil que celui de la création | Rouvrir `http://localhost:8080` dans le même Chrome |
| Une correction n'apparaît pas | Version gardée hors ligne | Rebrancher, relancer le serveur, recharger la page |
| Création lente | Le relief se calcule sur le téléphone | Créer la visite sur le PC avec `extraire.mjs` et `relief.mjs`, ou décocher le relief |
| Écran noir | Qualité graphique refusée par le téléphone, ou regard hors du décor au démarrage | Le moteur baisse seul de niveau (`_niveau` 0 à 3) et cale « devant » casque droit. Lire `niveau`, `puce` et `image` dans le diagnostic |
| Saccades | Capteur à 60 mesures/s, écran à 120 Hz, téléphone chaud | Le moteur anticipe la tête (`_anticiper`) et choisit seul une cadence stable (`_rythmer`, `economie` 0 à 3). Lire `fluidite` et `rythme` dans le diagnostic |
| Image peu nette | Écran du Pixel en définition réduite (réglage d'usine), petite photo | Paramètres Android > Affichage > Résolution de l'écran > résolution maximale. `rendu` dans le diagnostic |
