---
name: experiences-vr
description: Crée, modifie et dépanne des expériences VR web pour le casque Destek (V5/VR5) et le Pixel 9 Pro XL de la personne, avec une app fournie qui transforme une annonce Airbnb, Booking ou autre en visite pièce par pièce. À utiliser dès qu'il parle de VR, de casque, de réalité virtuelle, donne une annonce de logement ou un fichier .mhtml à visiter, veut voir un lieu avant d'y aller, se balader dans une scène 3D, regarder ses photos ou panoramas dans le casque, ou signale un problème d'affichage, de flou, de nausée ou de bouton dans le casque, même sans dire « VR ». Pas pour un site web ou une page 3D à regarder sur écran.
---

# Expériences VR pour Destek + Pixel 9 Pro XL

La personne ne code pas : tu fais tout, et il ne touche qu'au téléphone et au casque. Réponds en français, sans jargon, avec une seule action à faire de son côté à la fois. Premier usage visé : montrer à un proche, dans le casque, un logement réservé (pièces, terrasse, vue, tour de la maison).

## Ce que le matériel impose

- **Le casque suit la rotation de la tête, jamais les pas.** Se déplacer se fait au joystick ou en fixant une destination. Ne promets pas de marche réelle.
- **Pas de WebXR.** Le support des sessions `immersive-vr` par Chrome sur téléphone est contredit selon les sources de fin 2026. Le moteur fourni fait lui-même les deux images, la correction des lentilles et le suivi de tête. N'y substitue pas `renderer.xr`, `VRButton` ou A-Frame.
- **Le gyroscope exige une page sécurisée** : `https://` ou `localhost`. Une adresse du type `http://192.168.x.x` s'affiche mais la vue reste figée.
- **Commandes** : regard (toujours disponible), bouton du casque (il touche l'écran), télécommande Bluetooth (vue comme manette ou clavier selon son mode). Tout doit rester faisable au regard seul.
- **Le Pixel fait 6,8 pouces, la limite annoncée pour ce casque** : coque retirée.

Détails, réglages et pannes : `references/materiel.md`.

## L'app et les deux façons de faire une visite

`assets/modele/` est une app complète : `index.html` (mes visites, import d'une annonce), `visite.html` (la visite), `essai.html` (réglage du casque).

- **La personne seul, dans l'app** : il enregistre la page de l'annonce depuis Chrome, la choisit dans l'app (une ou plusieurs annonces à la fois, une visite par logement), et l'app présélectionne les photos les plus représentatives. Il ajuste s'il le souhaite, puis les visites se créent (relief, enchaînement). Les visites restent dans le navigateur de l'appareil qui les a créées.
- **Avec toi** : il te donne le `.mhtml` ou des photos, tu soignes le résultat (pièces mal reconnues, angles, portes, panoramas). C'est mieux pour un logement important. Voir `references/visite-logement.md`.

S'il colle seulement un lien Airbnb, ne va pas chercher les photos toi-même : ni script, ni navigateur piloté, ni service de collecte. Les conditions d'Airbnb (article 11.1) interdisent les moyens automatisés. Demande-lui la page enregistrée, en rappelant les trois gestes affichés dans l'app.

## Démarrer un projet

1. Une seule fois, copie `assets/modele/` vers `Documents/VR/visites` : c'est son app. Pour une visite soignée avec toi ou une autre expérience, fais une copie à part (ex. `Documents/VR/logement-montagne`). Ne travaille jamais dans le dossier du skill.
2. Si un projet précédent contient un `reglages.json` déjà réglé, reprends-le : le réglage du casque ne se fait qu'une fois.
3. Choisis la suite :
   - logement, lieu, vue, photos, panoramas : `references/visite-logement.md`. Tout passe par `visite.json`, sans toucher au code ;
   - autre chose (système solaire, galerie, jeu) : `references/nouvelle-experience.md`, qui décrit le moteur.
4. Le modèle contient trois lieux de démonstration. Retire-les quand le vrai contenu est en place, sauf si la personne veut d'abord essayer le casque.

## Ouvrir sur le téléphone

Lance le serveur en arrière-plan : `node <skill>/scripts/serveur.mjs <projet> 8080`. Puis, au choix :

- **Câble USB (par défaut pour des photos privées)** : débogage USB activé sur le Pixel, puis `adb reverse tcp:8080 tcp:8080`. Il ouvre `http://localhost:8080` dans Chrome. Rien ne sort du PC.
- **Sans câble** : `cloudflared tunnel --url http://localhost:8080` donne une adresse https temporaire. Préviens-le avant : tant que le tunnel tourne, quiconque a l'adresse voit les photos. Demande son accord, et coupe le tunnel après.
- **Durable, sans le PC** (week-end, chez des proches) : hébergement statique en https, seulement s'il le demande. Mêmes précautions.

Installe `adb` ou `cloudflared` s'ils manquent, en le disant.

**Ensuite, plus besoin du PC.** Après une première ouverture complète de `index.html` et `visite.html`, l'app est gardée dans Chrome et marche hors ligne à la même adresse, câble débranché. Il faut avoir créé une première visite avec relief en ligne pour que le modèle de relief soit gardé lui aussi. Les visites et réglages sont liés à l'adresse : garde toujours `http://localhost:8080`. Une adresse cloudflared change à chaque lancement, donc les visites créées dessus sont perdues : réserve-la aux essais.

L'app seule ne contient aucune photo de logement. S'il veut une adresse https fixe, c'est donc elle qu'on héberge, sans `visite.json` personnel.

## Vérifier avant de lui faire mettre le casque

Mettre et retirer le téléphone est pénible : chaque aller-retour évité compte.

1. `node <skill>/scripts/verifier.mjs <projet>` : fichiers, liens, valeurs.
2. Ouvre `visite.html` dans un navigateur, « Aperçu à l'écran », et regarde chaque lieu : échelle crédible, horizon droit, étiquettes lisibles et bien placées. Sur `visite.html`, `window.visiteVR.installer('id')` change de lieu depuis la console.
3. Premier essai avec ce casque : envoie-le d'abord sur `essai.html`.

Après son essai, **lis `<projet>/journal.txt`** avant de poser des questions : le téléphone y note le gyroscope, la fluidité, les boutons reçus et les erreurs. Sous 45 images par seconde, allège avant tout autre changement.

## Confort

La personne accepte les déplacements lents ; ses proches n'ont pas été testés.

- Changement de lieu toujours en fondu (`moteur.fondu`), déplacement à 0,6 m/s au plus, jamais de rotation automatique de la vue ni de mouvement non déclenché.
- Horizon droit et échelle réelle : une photo inclinée ou au mauvais champ donne vite la nausée.
- Assis, séances de 5 à 10 minutes pour commencer.
- Texte : 0,05 m de haut minimum à 1,5 m, rien d'important dans les bords.

## Honnêteté du rendu

La visite sert à se faire une idée d'un vrai lieu. Une reconstruction par IA invente ce que les photos ne montrent pas. Marque ces lieux `"invente": true` (mention affichée dans le casque) et dis à la personne ce qui est réel et ce qui ne l'est pas. Ne comble pas une pièce manquante sans le lui dire.

## Fin de tâche

Donne-lui l'adresse à ouvrir, l'unique geste à faire, et la prochaine amélioration la plus utile. S'il a corrigé un réglage ou une préférence, garde-la dans le projet (`reglages.json`, `visite.json`).
