# Expériences VR

Site statique publié par GitHub Pages depuis `main`. Chaque dossier est une app autonome, ouverte dans Chrome sur un Pixel 9 Pro XL glissé dans un casque Destek. Pas de PC : ni serveur, ni câble, ni `adb`. Le demandeur ne code pas et travaille souvent depuis l'app Claude sur téléphone. Répondre en français, court, une seule action à la fois.

- Charger le skill `experiences-vr`. Ici, la mise en ligne remplace ses consignes sur le serveur local, `adb` et les ports.
- Demandes du type « lance le scénario 1 » : lire `scenarios/LISEZ-MOI.md`, puis le fichier.
- Nouvelle app : copier `moteur-vr.js`, `journal.js`, `style.css`, `reglages.json` et `sw.js` depuis `visites/`, adapter `BASE` dans `sw.js`, passer par `./` pour tous les chemins, puis l'ajouter à `apps.json`. Les réglages du casque sont partagés entre apps par le navigateur (clé `reglages-vr`).
- Une correction du moteur se fait dans `visites/moteur-vr.js`, dans la copie du skill, puis dans chaque app.
- Tester dans un navigateur sans écran avant de livrer. Le casque, lui, ne se teste que par la personne : après son essai, demander « Régler le casque », « Copier le diagnostic pour Claude ».
- Publier : pousser une branche, ouvrir une pull request, attendre l'accord pour fusionner dans `main`. En ligne une à deux minutes après. Donner l'adresse exacte.

**Le dépôt et le site sont publics.** Aucune photo personnelle, annonce, adresse ou nom ici. Les photos entrent par l'app et restent dans le téléphone (`visites/stockage.js`). Textures et données : licence compatible, source dans `SOURCES.md` de l'app.
