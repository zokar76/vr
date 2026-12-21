# Mes scénarios VR

Pour en lancer un, depuis Claude Code sur téléphone ou PC, avec ce dépôt sélectionné :

> Lance le scénario 1

| N° | Expérience | À fournir |
|---|---|---|
| 1 | Le système solaire complet, en une app (la Lune et Saturne en sont des escales : fichiers 2 et 3) | Rien |
| 4 | Ciel de nuit pour préparer une photo | Un lieu, une date |
| 5 | Galerie de mes photos pour mes proches | 10 à 20 photos |
| 6 | Un paysage avant d'y aller | Un lieu |
| 7 | Un logement, version soignée | La page de l'annonce enregistrée |

Commencer par le 1. Avant tout : casque réglé avec « Régler le casque », démo confortable.

## Règles communes, pour Claude

- Suivre `CLAUDE.md`. Un dossier par expérience à côté de `visites`, ajouté à `apps.json`. Les numéros de port cités dans les fiches ne servent que sur PC.
- Livrer l'étape 1 seule, la vérifier sur écran, la publier, la faire essayer dans le casque, lire le diagnostic copié, puis demander si l'on continue.
- Photos personnelles (scénarios 4 à 7) : choisies dans l'app et gardées dans le téléphone, jamais dans le dépôt. Une annonce s'importe dans `visites`.
- Tout doit marcher au regard seul. Assis, 5 minutes, fondu entre les scènes, aucun mouvement imposé à la vue. Un astre peut bouger, pas la personne.
- Textures et données : vérifier la licence sur la page source au moment de les prendre, noter source et licence dans `SOURCES.md`.
- Dire ce qui est réel, simplifié ou inventé, dans le casque et dans la réponse.

## Astres : le piège à éviter

Un astre placé à quelques mètres ressemble à un ballon, même s'il remplit la vue : les deux yeux mesurent la distance. Le placer à 300 m (le moteur s'arrête à 400), toujours centré sur la position de la personne, avec un rayon de `300 × rayon réel / distance réelle`. L'angle est alors exact et les yeux le perçoivent au loin.

Une taille ne se ressent que par comparaison : montrer tous les astres à la même distance, la Terre à côté.

Rayons en km : Terre 6 371, Lune 1 737, Jupiter 71 492, Saturne 60 268 (équateur pour les deux dernières). Distance Terre-Lune moyenne : 384 400 km.
