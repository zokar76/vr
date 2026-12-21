#!/usr/bin/env node
// Contrôle un projet avant de mettre le casque : fichiers présents, identifiants, liens, poids.
// Usage : node verifier.mjs <dossier-du-projet>
import fs from 'node:fs'; import path from 'node:path';
const d = path.resolve(process.argv[2] || '.'), erreurs = [], avis = [];
let v; try { v = JSON.parse(fs.readFileSync(path.join(d, 'visite.json'), 'utf8')); } catch (e) { console.error('visite.json illisible : ' + e.message); process.exit(1); }
const L = v.lieux || [], ids = new Set();
if (!L.length) erreurs.push('aucun lieu');
for (const l of L) {
  if (!l.id || !l.nom) erreurs.push(`lieu sans id ou sans nom : ${JSON.stringify(l).slice(0, 80)}`);
  if (ids.has(l.id)) erreurs.push(`id en double : ${l.id}`); ids.add(l.id);
  if (!['photos', 'panorama', 'nuage3d'].includes(l.type)) erreurs.push(`${l.id} : type inconnu « ${l.type} »`);
}
if (v.depart && !ids.has(v.depart)) erreurs.push(`départ inconnu : ${v.depart}`);
const etapes = new Set(L.map(l => l.groupe || l.id)).size;
if (etapes > 13) avis.push(`${etapes} étapes : au-delà de 13 le menu au sol devient illisible, regroupe avec "groupe"`);
for (const l of L) {
  for (const k of l.liens || []) { if (!ids.has(k.vers)) erreurs.push(`${l.id} : lien vers un lieu inconnu « ${k.vers} »`); if (!Number.isFinite(k.cap)) erreurs.push(`${l.id} : lien vers ${k.vers} sans cap`); }
  let poids = 0;
  for (const x of l.vues || [l]) {
    if (!x.fichier) erreurs.push(`${l.id} : fichier manquant`);
    if (x.relief && !(0 < (x.proche || 1) && (x.proche || 1) < (x.loin || 6))) erreurs.push(`${l.id} : il faut 0 < proche < loin`);
    if (x.champ && (x.champ <= 0 || x.champ > (l.type === 'panorama' ? 360 : 140))) erreurs.push(`${l.id} : champ ${x.champ}° impossible`);
    for (const f of [x.fichier, x.relief].filter(Boolean)) {
      const p = path.join(d, f); if (!fs.existsSync(p)) erreurs.push(`${l.id} : ${f} introuvable`); else poids += fs.statSync(p).size;
    }
  }
  if (poids > 40e6) avis.push(`${l.id} : ${(poids / 1e6).toFixed(0)} Mo, chargement long sur téléphone`);
  if (l.type === 'nuage3d' && l.invente === undefined) avis.push(`${l.id} : précise "invente" (true si l'IA a complété le décor)`);
}
avis.forEach(a => console.log('Avis   : ' + a)); erreurs.forEach(e => console.log('Erreur : ' + e));
console.log(erreurs.length ? `${erreurs.length} erreur(s)` : `Projet valide : ${L.length} lieu(x)`); process.exit(erreurs.length ? 1 : 0);
