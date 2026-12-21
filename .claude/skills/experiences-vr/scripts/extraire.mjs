#!/usr/bin/env node
// Sort les photos d'une page d'annonce enregistrée (.mhtml) et prépare visite.json, sans accès réseau.
// Usage : node extraire.mjs annonce.mhtml <dossier-du-projet>
import fs from 'node:fs'; import path from 'node:path';
import { lireMhtml, photosDeLaPage, titrePage, scenario } from '../assets/modele/annonce.mjs';
const [source, projet] = process.argv.slice(2); if (!source || !projet) { console.error('Usage : node extraire.mjs annonce.mhtml <projet>'); process.exit(1); }
const page = lireMhtml(new Uint8Array(fs.readFileSync(source))), dossier = path.join(projet, 'lieux'); fs.mkdirSync(dossier, { recursive: true });
const ext = { 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/png': '.png', 'image/avif': '.avif' };
const gardees = photosDeLaPage(page).filter(p => !p.etrangere && p.octets.length > 25000).map((p, i) => {
  const fichier = `lieux/photo${i + 1}${ext[p.type] || '.img'}`; fs.writeFileSync(path.join(projet, fichier), p.octets);
  console.log(`${fichier}  ${p.piece.nom}${p.piece.sur ? '' : ' (à identifier)'}  ${p.alt}`); return { type: p.piece.type, nom: p.piece.nom, fichier };
});
if (!gardees.length) { console.error('Aucune photo exploitable : page enregistrée avant le chargement des photos ?'); process.exit(1); }
const cible = path.join(projet, 'visite.json'), sortie = fs.existsSync(cible) ? path.join(projet, 'visite.nouvelle.json') : cible, lieux = scenario(gardees);
fs.writeFileSync(sortie, JSON.stringify({ titre: titrePage(page.html) || 'Visite', depart: lieux[0].id, lieux }, null, 2) + '\n');
console.log(`${gardees.length} photos, ${path.basename(sortie)} écrit.`);
