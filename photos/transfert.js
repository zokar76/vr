// Passe un album d'un appareil à l'autre dans un seul fichier .album, sans serveur.
// Format : « ALBUMSVR1 », longueur de l'en-tête (uint32), en-tête JSON, puis les photos à la suite.
const MARQUE = 'ALBUMSVR1', LIMITE = 4e6;

export function emballer({ fichiers, ...album }) {
  const blobs = [], entete = { ...album, fichiers: Object.entries(fichiers).map(([nom, b]) => { blobs.push(b); return { nom, type: b.type, taille: b.size }; }) };
  const json = new TextEncoder().encode(JSON.stringify(entete)), n = new DataView(new ArrayBuffer(4)); n.setUint32(0, json.length);
  return new Blob([MARQUE, n, json, ...blobs], { type: 'application/octet-stream' });
}
export const estAlbum = async f => (await f.slice(0, MARQUE.length).text()) === MARQUE;

const texte = (t, max, defaut = '') => typeof t === 'string' ? t.slice(0, max) : defaut;
const nombre = (n, a, b, defaut) => Number.isFinite(n) && n >= a && n <= b ? n : defaut;
/** Relit le fichier en ne gardant que les champs attendus : il peut venir de n'importe où. */
export async function deballer(f) {
  const abime = () => new Error('album incomplet ou abîmé. Envoie-le de nouveau.');
  let p = MARQUE.length + 4; const t = await f.slice(MARQUE.length, p).arrayBuffer(); if (t.byteLength < 4) throw abime();
  const n = new DataView(t).getUint32(0); if (n > LIMITE || p + n > f.size) throw abime();
  let entete; try { entete = JSON.parse(await f.slice(p, p + n).text()); } catch { throw abime(); }
  p += n; if (!Array.isArray(entete?.photos) || !Array.isArray(entete.fichiers)) throw abime();
  const fichiers = {}, a = entete;
  for (const x of a.fichiers) {
    if (!Number.isInteger(x?.taille) || x.taille < 0 || p + x.taille > f.size) throw abime();
    fichiers[String(x.nom)] = f.slice(p, p + x.taille, 'image/jpeg'); p += x.taille;
  }
  const photos = a.photos.filter(q => q && Object.hasOwn(fichiers, q.image) && Object.hasOwn(fichiers, q.vignette)).map(q => ({
    l: nombre(q.l, 1, 20000, 3), h: nombre(q.h, 1, 20000, 2), type: ['photo', 'pano', '360'].includes(q.type) ? q.type : 'photo', legende: texte(q.legende, 120), image: q.image, vignette: q.vignette,
    angles: q.angles ? { champ: nombre(q.angles.champ, 1, 360, 180), vertical: nombre(q.angles.vertical, 1, 180, 60), haut: nombre(q.angles.haut, 0, 179, 60) } : null }));
  if (!photos.length) throw abime();
  return { id: texte(a.id, 60) || crypto.randomUUID(), date: nombre(a.date, 0, 1e14, Date.now()), titre: texte(a.titre, 60, 'Mes photos'), photos, fichiers };
}
export function telecharger(album) {
  const nom = album.titre.replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 50) || 'album';
  const a = document.createElement('a'); a.href = URL.createObjectURL(emballer(album)); a.download = nom + '.album'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return a.download;
}
