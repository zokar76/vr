// Choisit les photos qui racontent le mieux un logement. Sans accès réseau ni écran : testable dans Node.
import { piece } from './annonce.mjs';

// Combien de photos par type, dans l'ordre d'importance. Le reste demeure disponible, décoché.
export const QUOTAS = { salon: 2, terrasse: 2, vue: 2, jacuzzi: 1, chambre: 2, cuisine: 1, piscine: 1, arrivee: 1, jardin: 1, bain: 1, repas: 1 };
const MAX = 14, MAX_CHAMBRES = 3, VITRE = 7;                      // VITRE : seuil au-delà duquel une grande baie avec vue est visible
const DEHORS = ['arrivee', 'terrasse', 'jacuzzi', 'vue', 'jardin', 'piscine'], REJETS = ['detail', 'document', 'personne'];
const MOTIFS = { detail: 'détail', document: 'plan ou texte', personne: 'personne ou animal' };

/** Croise le texte de l'annonce et l'image. Le texte prime, sauf s'il est absent ou vague (« Extérieur »). */
export function identifier(p) {
  const n = p.notes; p.motif = '';
  if (n) {
    const [t, note] = Object.entries(n).filter(([k]) => k !== 'vitre' && k !== 'large').sort((a, b) => b[1] - a[1])[0];
    const connue = p.piece.sur && !p.piece.vague;
    if (REJETS.includes(t) && note > 5 && note - (connue ? n[p.piece.type] ?? 0 : 0) > 3) p.motif = MOTIFS[t];
    if (!connue) {
      // « Extérieur » : l'image tranche, mais seulement entre lieux extérieurs.
      const [q, m] = p.piece.vague ? DEHORS.map(k => [k, n[k]]).sort((a, b) => b[1] - a[1])[0] : [t, note];
      if (!REJETS.includes(q) && m >= 3.5) { p.type = q; p.nom = piece(q).nom; p.devinee = true; }
    }
    p.avecVue = n.vitre >= VITRE && !DEHORS.includes(p.type);
  }
  return p;
}

/** Plus la note est haute, mieux la photo représente la pièce : plan large, nette, pas un détail. */
export function representativite(p, rang) {
  const n = p.notes, paysage = p.l > p.h * 1.15;
  let s = (paysage ? 2 : 0) + Math.min(2, Math.max(p.l, p.h) / 800) - Math.min(2, rang * 0.4);   // l'hôte met ses meilleures photos en premier
  if (n) s += (DEHORS.includes(p.type) ? 0 : n.large * 0.5) + (n[p.type] ?? 3) * 0.4 + (p.avecVue ? 2 : 0) - Math.max(0, n.detail - 3) * 0.5;
  return s;
}
// Deux cadrages presque identiques de la même pièce : un seul suffit.
const proches = (a, b) => { if (!a.vecteur || !b.vecteur) return false; let s = 0; for (let i = 0; i < a.vecteur.length; i++) s += a.vecteur[i] * b.vecteur[i]; return s > 0.95; };

export function preselectionner(photos) {
  const rangs = {};
  photos.forEach(identifier);
  // Une pièce nommée par l'annonce ne disparaît pas parce que ses seules photos semblent être des détails.
  for (const p of photos) if (p.motif && p.piece.sur && !p.etrangere && photos.every(q => q.etrangere || q.type !== p.type || q.nom !== p.nom || q.motif)) p.motif = '';
  for (const p of photos) { p.garder = false; const c = p.type + p.nom; p.score = representativite(p, rangs[c] = (rangs[c] ?? -1) + 1); }
  const valides = photos.filter(p => !p.etrangere && !p.motif), choix = [];
  const prendre = p => { if (choix.length >= MAX || p.garder || choix.some(c => c.type === p.type && c.nom === p.nom && proches(c, p))) return false; p.garder = true; choix.push(p); return true; };
  const triees = l => [...l].sort((a, b) => b.score - a.score);
  // Premier tour : une photo de chaque lieu, pour ne rien oublier. Second tour : les suppléments des quotas.
  for (const tour of [1, 2]) for (const [type, quota] of Object.entries(QUOTAS)) {
    const l = triees(valides.filter(p => p.type === type));
    if (type === 'chambre') {                                     // chaque chambre nommée compte pour une pièce
      const noms = [...new Set(l.map(p => p.nom))];
      if (noms.length > 1) { if (tour === 1) noms.slice(0, MAX_CHAMBRES).forEach(n => l.filter(p => p.nom === n).some(prendre)); continue; }
    }
    let reste = (tour === 1 ? 1 : quota) - l.filter(p => p.garder).length;
    for (const p of l) if (reste > 0 && prendre(p)) reste--;
  }
  let vues = 2 - choix.filter(p => p.avecVue).length;             // pièces avec vue : jusqu'à deux, même hors quota
  for (const p of triees(valides.filter(p => p.avecVue))) if (vues > 0 && prendre(p)) vues--;
  for (const p of triees(valides)) if (choix.length < Math.min(5, valides.length)) prendre(p); else break;   // annonce pauvre ou non reconnue
  return photos;
}
