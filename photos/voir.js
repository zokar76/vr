// Album dans le casque : un tirage à la fois, entrer dans l'image, ou tout voir d'un coup.
import { lire } from './stockage.js';
import { deviner } from './image.js';
import { entourer, fondreBords } from './autour.js';
import { diagnostic } from './journal.js';
import { MoteurVR, chargerReglages, etiquette, liberer, versPosition, journal, THREE, RAD } from './moteur-vr.js';
const $ = id => document.getElementById(id), H = 1.6, PAR_MUR = 18;
const album = await lire(new URLSearchParams(location.search).get('id')).catch(() => null) || { titre: 'Album introuvable', photos: [], fichiers: {} };
const moteur = new MoteurVR(await chargerReglages()), photos = album.photos;
let decor = null, demande = 0, etat = { vue: 'tirage', i: 0 };

$('titre').textContent = document.title = album.titre;
$('intro').textContent = photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''}.` : 'Il a été créé sur un autre appareil, ou supprimé.';
if (!isSecureContext) $('alerte').textContent = "Page non sécurisée : le suivi de la tête ne marchera pas. Ouvre l'adresse en https.";

// ---------- Images : la photo regardée et ses voisines sont prêtes, le reste attend sur le disque ----------
const pretes = new Map(), adresses = {};
const adresse = nom => adresses[nom] ||= URL.createObjectURL(album.fichiers[nom]);
function image(nom) {
  if (!pretes.has(nom)) {
    const i = new Image(); i.src = adresse(nom);
    const p = i.decode().then(() => i); p.catch(() => pretes.delete(nom)); pretes.set(nom, p);
  }
  return pretes.get(nom);
}
async function texture(nom) {
  const t = new THREE.Texture(await image(nom)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function voisines(i) {
  const l = [i, i + 1, i - 1].filter(k => photos[k]).map(k => photos[k].image);
  for (const nom of pretes.keys()) if (!l.includes(nom)) pretes.delete(nom);
  setTimeout(() => l.forEach(nom => image(nom).catch(() => {})), 600);
}
const surface = (geo, t) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false }));

// ---------- Décor : gris neutre, pour ne pas fausser les couleurs. Jamais noir : on croirait à une panne ----------
function salle(groupe) {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const g = cv.getContext('2d'), d = g.createLinearGradient(0, 0, 0, 256);
  d.addColorStop(0, '#262626'); d.addColorStop(.46, '#4a4a4a'); d.addColorStop(.54, '#424242'); d.addColorStop(1, '#2b2b2b'); g.fillStyle = d; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 32), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, depthWrite: false })); m.position.y = H; m.renderOrder = -10; groupe.add(m);
  const grille = new THREE.GridHelper(16, 16, 0x6a6a6a, 0x565656); groupe.add(grille);
}
/** Fond d'un panorama partiel : l'image, à sa vraie place, continuée en miroir puis floutée. */
function flou(t, { champ, vertical, haut }) {
  const L = 512, A = 256, net = document.createElement('canvas'); net.width = L; net.height = A; const g = net.getContext('2d');
  const l = champ / 360 * L, h = vertical / 180 * A, x0 = (L - l) / 2, y0 = haut / 180 * A;
  for (let j = Math.floor(-y0 / h) - 1; y0 + j * h < A; j++) for (let i = Math.floor(-x0 / l) - 1; x0 + i * l < L; i++) {
    const mx = champ >= 359 ? 1 : i % 2 ? -1 : 1, my = j % 2 ? -1 : 1;
    g.save(); g.translate(x0 + i * l + (mx < 0 ? l : 0), y0 + j * h + (my < 0 ? h : 0)); g.scale(mx, my); g.drawImage(t.image, 0, 0, l + .5, h + .5); g.restore();
  }
  const cv = document.createElement('canvas'); cv.width = L; cv.height = A; const c = cv.getContext('2d'); c.drawImage(net, 0, 0); c.filter = 'blur(9px) brightness(.85)';
  for (const d of [-L, 0, L]) c.drawImage(net, d, 0);
  const f = new THREE.CanvasTexture(cv); f.colorSpace = THREE.SRGBColorSpace; f.wrapS = THREE.RepeatWrapping;
  const s = new THREE.SphereGeometry(60, 48, 24, 90 * RAD); s.scale(-1, 1, 1);
  const m = new THREE.Mesh(s, new THREE.MeshBasicMaterial({ map: f, side: THREE.DoubleSide, depthWrite: false })); m.renderOrder = -10; m.position.y = H; return m;
}
function bouton(groupe, texte, cap, elevation, action, options = {}) {
  const e = etiquette(texte, { taille: .08, ...options }); e.position.copy(versPosition(cap, elevation, 1.7, H)); e.lookAt(0, H, 0); groupe.add(e);
  if (action) moteur.ajouterCible(e, { action, survol: s => e.scale.setScalar(s ? 1.12 : 1) });
  return e;
}
const legende = i => (photos[i].legende ? photos[i].legende + '\n' : '') + `${i + 1} / ${photos.length}`;
const suivante = i => i + 1 < photos.length ? { vue: 'tirage', i: i + 1 } : { vue: 'mur', i: 0 };

const vues = {
  async tirage({ i }, groupe) {
    const p = photos[i], t = await texture(p.image), r = t.image.width / t.image.height, D = 2.4;
    const l = Math.min(p.type === 'photo' ? 2.3 : 3, 1.6 * r), h = l / r, y = H + .12;
    salle(groupe);
    const cadre = new THREE.Mesh(new THREE.PlaneGeometry(l + .05, h + .05), new THREE.MeshBasicMaterial({ color: 0xe8e8e8, toneMapped: false })); cadre.position.set(0, y, -D - .015); groupe.add(cadre);
    const tirage = surface(new THREE.PlaneGeometry(l, h), t); tirage.position.set(0, y, -D); groupe.add(tirage);
    // Fixer la photo ne déclenche rien, on la regarde tranquillement. Le bouton du casque, lui, passe à la suite.
    moteur.ajouterCible(tirage, { delai: 0, action: () => aller(suivante(i)) });
    bouton(groupe, legende(i), 0, -21, null, { taille: .055, largeurMax: 1500, fond: 'rgba(18,24,31,.6)' });
    if (i) bouton(groupe, 'Précédente', -25, -31, () => aller({ vue: 'tirage', i: i - 1 }));
    bouton(groupe, p.type === 'photo' ? 'Entrer dans la photo' : 'Entrer dans le panorama', 0, -31, () => aller({ vue: 'dedans', i }));
    bouton(groupe, i + 1 < photos.length ? 'Suivante' : 'Fin : tout voir', 25, -31, () => aller(suivante(i)));
    if (photos.length > 1 && i + 1 < photos.length) bouton(groupe, 'Toutes les photos', 0, -43, () => aller({ vue: 'mur', i: Math.floor(i / PAR_MUR) }), { taille: .065 });
    if (!i) bouton(groupe, album.titre, 0, 27, null, { taille: .11, largeurMax: 1300, fond: 'rgba(18,24,31,.6)' });
    voisines(i);
  },
  async dedans({ i }, groupe) {
    const p = photos[i], t = await texture(p.image), r = t.image.width / t.image.height;
    if (p.type === 'photo') {
      // Plan à plat : seule projection qui garde droites les lignes d'une photo. L'image occupe presque tout le champ du casque.
      // Autour, les bords continuent en miroir et en flou : on est dans la photo, pas devant un écran.
      const x = Math.min(Math.tan(45 * RAD), Math.tan(37 * RAD) * r), l = 2 * x * 4, champ = 2 * Math.atan(x) / RAD;
      const pivot = new THREE.Group(); pivot.position.y = H; pivot.add(entourer(moteur.renderer, t, { champ, ratio: r, profondeur: () => 4, hauteurYeux: H }));
      const m = surface(fondreBords(new THREE.PlaneGeometry(l, l / r, 40, 40), .05), t); m.material.vertexColors = m.material.transparent = true; m.position.z = -4; pivot.add(m); groupe.add(pivot);
    } else {
      const a = p.type === '360' || !p.angles ? (p.angles?.champ >= 359 ? p.angles : deviner(p.type, r)) : p.angles;
      if (a.champ < 359 || a.vertical < 175) groupe.add(flou(t, a));
      const g = new THREE.SphereGeometry(30, 96, 48, (270 - a.champ / 2) * RAD, a.champ * RAD, a.haut * RAD, Math.min(a.vertical, 180 - a.haut) * RAD); g.scale(-1, 1, 1);
      const m = surface(g, t); m.position.y = H; groupe.add(m);
      if (a.champ < 359 || a.vertical < 175) { fondreBords(g, .08, a.champ < 359); m.material.vertexColors = m.material.transparent = true; }
    }
    bouton(groupe, 'Sortir', -14, -38, () => aller({ vue: 'tirage', i }));
    bouton(groupe, i + 1 < photos.length ? 'Suivante' : 'Tout voir', 14, -38, () => aller(i + 1 < photos.length ? { vue: 'dedans', i: i + 1 } : { vue: 'mur', i: 0 }));
    voisines(i);
  },
  async mur({ i: page }, groupe) {
    salle(groupe);
    const debut = page * PAR_MUR, l = photos.slice(debut, debut + PAR_MUR), rangs = Math.ceil(l.length / 6), pages = Math.ceil(photos.length / PAR_MUR);
    await Promise.all(l.map(async (p, k) => {
      const rang = Math.floor(k / 6), n = Math.min(6, l.length - rang * 6), g = new THREE.Group();
      g.position.copy(versPosition((k % 6 - (n - 1) / 2) * 19, (rangs - 1) * 8 - rang * 16 + 2, 2.6, H)); g.lookAt(0, H, 0); groupe.add(g);
      try { const t = await texture(p.vignette), r = t.image.width / t.image.height, L = Math.min(.74, .56 * r); g.add(surface(new THREE.PlaneGeometry(L, L / r), t)); }
      catch { g.add(etiquette(String(debut + k + 1))); }
      moteur.ajouterCible(g, { delai: 1.8, action: () => aller({ vue: 'tirage', i: debut + k }), survol: s => g.scale.setScalar(s ? 1.12 : 1) });
    }));
    bouton(groupe, 'Regarde une photo pour y revenir', 0, 34, null, { taille: .07, fond: 'rgba(18,24,31,.6)' });
    if (pages > 1) bouton(groupe, `Page suivante ${page + 1}/${pages}`, 14, -34, () => aller({ vue: 'mur', i: (page + 1) % pages }));
    bouton(groupe, 'Recommencer', pages > 1 ? -14 : 0, -34, () => aller({ vue: 'tirage', i: 0 }));
  },
};

async function installer(e) {
  const numero = ++demande, groupe = new THREE.Group();
  moteur.viderCibles(); if (decor) { liberer(decor); decor = null; }
  try { await vues[e.vue](e, groupe); }
  catch (x) {
    journal('erreur', { vue: e.vue, i: e.i, message: String(x?.message || x) }); moteur.viderCibles(); liberer(groupe); groupe.clear(); salle(groupe);
    bouton(groupe, 'Cette photo ne s\'ouvre pas', 0, 0, null, { fond: 'rgba(110,30,30,.95)' }); bouton(groupe, 'Suivante', 0, -25, () => aller(e.vue === 'mur' ? { vue: 'tirage', i: 0 } : suivante(e.i)));
  }
  if (numero !== demande) return liberer(groupe);
  decor = groupe; etat = e; moteur.scene.add(groupe); moteur.placer([0, 0, 0], 0, H); journal('photo', { vue: e.vue, i: e.i });
}
const aller = e => moteur.fondu(() => installer(e));

async function lancer(vr) {
  if (!photos.length) { $('alerte').textContent = 'Cet album est vide. Reviens à « Mes albums ».'; return; }
  const demarrage = moteur.demarrer({ vr });                       // dans le clic : le plein écran l'exige
  const attente = etiquette('Chargement…', { taille: .09 }); attente.position.z = -1.5; moteur.tete.add(attente);
  try { await installer(etat); await demarrage; } finally { liberer(attente); }
}
moteur.scene.background = new THREE.Color(0x303030);
moteur.auArret = raison => {
  $('diag').hidden = false;
  if (raison === 'memoire') $('alerte').textContent = 'Le téléphone a manqué de mémoire. Ferme les autres applications et recharge la page.';
};
$('diag').onclick = async () => { try { await navigator.clipboard.writeText(diagnostic()); $('diag').textContent = 'Copié : colle-le dans Claude'; } catch { $('alerte').textContent = diagnostic(); } };
$('vr').onclick = () => lancer(true);
$('ecran').onclick = () => lancer(false);
window.photosVR = { moteur, aller, installer, get etat() { return etat; } };   // pour les tests
navigator.serviceWorker?.register('sw.js').catch(() => {});
