// Passe des visites d'un appareil à l'autre dans un seul fichier .visite, sans serveur.
// Format : « VISITEVR1 », longueur de l'en-tête (uint32), en-tête JSON, puis les photos à la suite.
const MARQUE = 'VISITEVR1', LIMITE = 4e6;

export function emballer(visites) {
  const blobs = [], entete = visites.map(({ fichiers, ...v }) => ({ ...v, fichiers: Object.entries(fichiers).map(([nom, b]) => { blobs.push(b); return { nom, type: b.type, taille: b.size }; }) }));
  const json = new TextEncoder().encode(JSON.stringify(entete)), n = new DataView(new ArrayBuffer(4)); n.setUint32(0, json.length);
  return new Blob([MARQUE, n, json, ...blobs], { type: 'application/octet-stream' });
}
export const estVisite = async f => (await f.slice(0, MARQUE.length).text()) === MARQUE;

const texte = (t, max, defaut = '') => typeof t === 'string' ? t.slice(0, max) : defaut;
const nombre = (n, a, b, defaut) => Number.isFinite(n) && n >= a && n <= b ? n : defaut;
/** Relit le fichier en ne gardant que les champs attendus : il peut venir de n'importe où. */
export async function deballer(f) {
  const abime = () => new Error('fichier de visite incomplet ou abîmé. Envoie-le de nouveau.');
  let p = MARQUE.length + 4; const t = await f.slice(MARQUE.length, p).arrayBuffer(); if (t.byteLength < 4) throw abime();
  const n = new DataView(t).getUint32(0); if (n > LIMITE || p + n > f.size) throw abime();
  let entete; try { entete = JSON.parse(await f.slice(p, p + n).text()); } catch { throw abime(); }
  p += n; if (!Array.isArray(entete)) throw abime();
  return entete.map(v => {
    const fichiers = {};
    for (const x of v.fichiers || []) {
      if (!Number.isInteger(x.taille) || x.taille < 0 || p + x.taille > f.size) throw abime();
      const type = /^image\/(jpeg|png|webp|avif)$/.test(x.type) ? x.type : 'image/jpeg'; fichiers[String(x.nom)] = f.slice(p, p + x.taille, type); p += x.taille;
    }
    const lieux = (v.lieux || []).filter(l => l && Object.hasOwn(fichiers, l.fichier)).map(l => ({
      id: texte(l.id, 40), nom: texte(l.nom, 40, 'Pièce'), groupe: texte(l.groupe, 40, texte(l.nom, 40, 'Pièce')), type: 'photos', ...(l.piece ? { piece: texte(l.piece, 20) } : {}), fichier: l.fichier, champ: nombre(l.champ, 10, 140, 85),
      ...(l.relief && Object.hasOwn(fichiers, l.relief) ? { relief: l.relief, proche: nombre(l.proche, .2, 50, 1.2), loin: Math.max(nombre(l.loin, .5, 500, 6), nombre(l.proche, .2, 50, 1.2) + .5) } : {}) }));
    if (!lieux.length) throw abime();
    return { id: texte(v.id, 60) || crypto.randomUUID(), date: nombre(v.date, 0, 1e14, Date.now()), titre: texte(v.titre, 70, 'Visite'), sejour: texte(v.sejour, 50).trim(), lien: /^https?:/.test(v.lien) ? texte(v.lien, 500) : '', depart: lieux[0].id, lieux, fichiers };
  });
}
export function telecharger(visites, titre) {
  const nom = (titre || visites.length === 1 && visites[0].titre || `Mes ${visites.length} visites`).replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 50) || 'visite';
  const a = document.createElement('a'); a.href = URL.createObjectURL(emballer(visites)); a.download = nom + '.visite'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return a.download;
}
