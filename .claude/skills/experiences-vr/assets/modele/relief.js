// Relief calculé sur l'appareil. Modèle Depth Anything V2 Small (Apache 2.0), téléchargé une fois puis gardé par le navigateur.
const PAQUET = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2', MODELE = 'onnx-community/depth-anything-v2-small';
let modele = null;
async function charger(surProgres) {
  const { pipeline } = await import(PAQUET);
  const progress_callback = e => { if (e.status === 'progress' && e.total > 1e6) surProgres?.(e.loaded / e.total); };
  const essais = []; if (navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null)) essais.push({ device: 'webgpu', dtype: 'fp32' });
  essais.push({ device: 'wasm', dtype: 'q8' });
  let erreur; for (const o of essais) try { return await pipeline('depth-estimation', MODELE, { ...o, progress_callback }); } catch (e) { erreur = e; }
  throw erreur;
}
export function preparer(surProgres) { modele ||= charger(surProgres).catch(e => { modele = null; throw e; }); return modele; }

/** Blob photo -> Blob PNG de proximité sur 16 bits (rouge = octet fort, vert = octet faible). */
export async function calculerRelief(photo) {
  const estimer = await preparer(), url = URL.createObjectURL(photo);
  let p; try { p = (await estimer(url)).predicted_depth; } finally { URL.revokeObjectURL(url); }
  // Le modèle rend la taille de la photo, le décor 3D n'utilise que 320 points de large : on réduit en gardant le point le plus proche.
  const [H, W] = p.dims.slice(-2), f = Math.max(1, Math.ceil(W / 640)), w = Math.floor(W / f), h = Math.floor(H / f), v = new Float32Array(w * h).fill(-Infinity);
  for (let y = 0; y < h * f; y++) for (let x = 0; x < w * f; x++) { const k = Math.floor(y / f) * w + Math.floor(x / f), q = p.data[y * W + x]; if (q > v[k]) v[k] = q; }
  const tri = Float32Array.from(v).sort();
  const a = tri[Math.floor(tri.length * .01)], b = tri[Math.floor(tri.length * .99)], e = (b - a) || 1;
  const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = -Infinity;                                            // dilatation : les bords étirés tombent sur le fond
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) m = Math.max(m, v[Y * w + X]); }
    const q = Math.round(Math.min(1, Math.max(0, (m - a) / e)) * 65535), k = (y * w + x) * 4;
    im.data[k] = q >> 8; im.data[k + 1] = q & 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); return cv.convertToBlob({ type: 'image/png' });
}
