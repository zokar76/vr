#!/usr/bin/env node
// Estime la profondeur de chaque photo et écrit <nom>.relief.png à côté. Tourne sur processeur, sans carte graphique.
// Installation (une fois, dans un dossier d'outils) : npm i @huggingface/transformers@4 sharp
// Usage : node relief.mjs photo1.jpg photo2.jpg ...
import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
// Les paquets sont cherchés dans le dossier courant : le skill lui-même ne contient pas de node_modules.
const requis = createRequire(path.join(process.cwd(), 'x.js'));
let transformers, sharp;
try { transformers = await import(pathToFileURL(requis.resolve('@huggingface/transformers')).href); sharp = requis('sharp'); }
catch (e) { console.error('Paquets absents du dossier courant. Lance : npm i @huggingface/transformers@4 sharp\n' + e.message); process.exit(1); }
transformers = transformers.pipeline ? transformers : transformers.default;
const photos = process.argv.slice(2); if (!photos.length) { console.error('Aucune photo indiquée.'); process.exit(1); }

export async function versRelief(valeurs, w, h) {
  // Normalisation robuste, puis dilatation d'un pixel : les bords étirés tombent sur le fond, pas sur les objets.
  const tri = Float32Array.from(valeurs).sort(), a = tri[Math.floor(tri.length * .01)], b = tri[Math.floor(tri.length * .99)];
  const n = Float32Array.from(valeurs, v => Math.min(1, Math.max(0, (v - a) / ((b - a) || 1)))), rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) m = Math.max(m, n[Y * w + X]); }
    const v = Math.round(m * 65535), k = (y * w + x) * 3; rgb[k] = v >> 8; rgb[k + 1] = v & 255;
  }
  return rgb;
}
console.log('Chargement du modèle Depth Anything V2 Small (téléchargé au premier lancement)...');
const estimer = await transformers.pipeline('depth-estimation', process.env.MODELE_RELIEF || 'onnx-community/depth-anything-v2-small', { dtype: process.env.MODELE_RELIEF ? undefined : 'fp32' });
for (const photo of photos) {
  const { predicted_depth: p } = await estimer(photo);
  const [h, w] = p.dims.slice(-2), sortie = photo.replace(/\.[^.]+$/, '') + '.relief.png';
  // Pas de profil ni de palette : les valeurs doivent rester exactes.
  await sharp(await versRelief(p.data, w, h), { raw: { width: w, height: h, channels: 3 } }).png({ palette: false }).toFile(sortie);
  console.log(`${sortie} (${w}x${h})`);
}
