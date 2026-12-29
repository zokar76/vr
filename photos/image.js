// Prépare une photo pour le casque : orientation et couleurs respectées, aucun recadrage, aucune retouche.
// Les panoramas des téléphones, drones et photosphères décrivent leur angle dans le fichier (champs GPano) : on le lit.
const LARGE = 2560, PANO = 6144, SURFACE = 12e6;                  // au-delà, le casque n'affiche rien de plus et la mémoire du téléphone sature

/** Angles d'un panorama d'après ses métadonnées, sinon null. */
export function lireGPano(texte) {
  const n = c => { const m = texte.match(new RegExp(`GPano:${c}(?:="|>)\\s*([\\d.]+)`)); return m ? +m[1] : null; };
  const L = n('FullPanoWidthPixels'), H = n('FullPanoHeightPixels'), l = n('CroppedAreaImageWidthPixels') ?? L, h = n('CroppedAreaImageHeightPixels') ?? H;
  if (!L || !H || !l || !h) return null;
  const haut = n('CroppedAreaTopPixels') ?? (H - h) / 2;
  return { champ: Math.min(360, l / L * 360), vertical: Math.min(180, h / H * 180), haut: Math.max(0, haut / H * 180) };
}
/** Angles supposés quand le fichier ne dit rien. */
export const deviner = (type, ratio) => type === '360' ? { champ: 360, vertical: Math.min(180, 360 / ratio), haut: 90 - Math.min(180, 360 / ratio) / 2 }
  : (() => { const champ = Math.min(330, ratio * 55), vertical = champ / ratio; return { champ, vertical, haut: 90 - vertical / 2 }; })();

async function reduire(b, l, h, qualite) {
  const cv = new OffscreenCanvas(l, h), g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, l, h);
  return cv.convertToBlob({ type: 'image/jpeg', quality: qualite });
}
export async function preparerPhoto(f) {
  const texte = new TextDecoder('latin1').decode(await f.slice(0, 262144).arrayBuffer()), angles = lireGPano(texte);
  const b = await createImageBitmap(f);
  try {
    const ratio = b.width / b.height, type = angles ? (angles.champ >= 359 ? '360' : 'pano') : ratio >= 2.2 ? 'pano' : 'photo';
    const e = Math.min(1, (type === 'photo' ? LARGE : PANO) / Math.max(b.width, b.height), Math.sqrt(SURFACE / (b.width * b.height)));
    const l = Math.round(b.width * e), h = Math.round(b.height * e), v = Math.min(1, 640 / Math.max(b.width, b.height));
    return { l, h, type, angles, legende: '', image: await reduire(b, l, h, .93), vignette: await reduire(b, Math.max(1, Math.round(b.width * v)), Math.max(1, Math.round(b.height * v)), .85) };
  } finally { b.close(); }
}
