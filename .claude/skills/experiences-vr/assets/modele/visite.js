// Visite d'un lieu décrite par visite.json. Format : references/visite-logement.md dans le skill.
import { lire } from './stockage.js';
import { MoteurVR, chargerReglages, etiquette, liberer, versPosition, journal, THREE, RAD } from './moteur-vr.js';

const $ = id => document.getElementById(id);
const chargeurTexture = new THREE.TextureLoader();
// ?id=... : visite créée dans l'app et gardée sur l'appareil. Sinon, celle décrite par visite.json.
const params = new URLSearchParams(location.search), locale = params.get('id') ? await lire(params.get('id')).catch(() => null) : null;
const visite = locale || (params.get('id') ? { titre: 'Visite introuvable', intro: 'Elle a été créée sur un autre appareil, ou supprimée.', lieux: [] }
  : await fetch('./visite.json', { cache: 'no-store' }).then(r => r.json()));
if (locale) {
  const adresses = Object.fromEntries(Object.entries(locale.fichiers).map(([k, b]) => [k, URL.createObjectURL(b)]));
  for (const l of locale.lieux) for (const c of ['fichier', 'relief']) if (l[c]) l[c] = adresses[l[c]];
  visite.intro = `${new Set(visite.lieux.map(l => l.groupe)).size} étapes, ${visite.lieux.length} photos.` + (params.get('plat') ? " Le relief n'a pas pu être calculé partout : certaines photos sont plates." : '');
}
const moteur = new MoteurVR(await chargerReglages());
const lieux = new Map(visite.lieux.map(l => [l.id, l]));
let decor = null, courant = null, spark = null, demande = 0;

$('titre').textContent = document.title = visite.titre;
$('intro').textContent = visite.intro || '';
if (!isSecureContext) $('alerte').textContent = "Page non sécurisée : le suivi de la tête ne marchera pas. Ouvre l'adresse en https.";
moteur.scene.background = new THREE.Color(0x0d1218);

async function texture(url) {
  const t = await chargeurTexture.loadAsync(url);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Fond flou tiré de la photo : évite l'impression de regarder une image collée dans le vide.
function ambiance(image) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
  const g = cv.getContext('2d'); g.filter = 'blur(7px) brightness(.55)';
  g.drawImage(image, -12, -12, 88, 88); g.save(); g.translate(128, 0); g.scale(-1, 1); g.drawImage(image, -12, -12, 88, 88); g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, depthWrite: false }));
  m.renderOrder = -10; return m;
}

// Photo plate, à l'échelle : elle occupe dans le casque l'angle que l'objectif couvrait.
function geometriePhoto(champ, ratio, distance) {
  const l = 2 * Math.tan(champ * RAD / 2) * distance;
  const g = new THREE.PlaneGeometry(l, l / ratio); g.translate(0, 0, -distance); return g;
}

// Photo en relief : chaque point est repoussé à sa profondeur estimée (scripts/relief.mjs).
async function geometrieRelief(url, champ, ratio, proche, loin) {
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('relief introuvable : ' + url)); i.src = url; });
  const nx = Math.min(320, img.width), ny = Math.max(2, Math.round(nx / ratio));
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, img.width, img.height).data;
  const g = new THREE.PlaneGeometry(1, 1, nx - 1, ny - 1), p = g.attributes.position;
  const tx = Math.tan(champ * RAD / 2), ty = tx / ratio;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .5, v = p.getY(i) + .5;
    const x = Math.round(u * (img.width - 1)), y = Math.round((1 - v) * (img.height - 1)), k = (y * img.width + x) * 4;
    const proximite = (d[k] * 256 + d[k + 1]) / 65535;           // 16 bits répartis sur rouge et vert
    const z = 1 / (1 / loin + proximite * (1 / proche - 1 / loin));
    p.setXYZ(i, (u * 2 - 1) * tx * z, (v * 2 - 1) * ty * z, -z);
  }
  g.computeBoundingSphere(); return g;
}

const constructeurs = {
  async photos(lieu, groupe, h) {
    const vues = lieu.vues || [lieu];
    const textures = await Promise.all(vues.map(v => texture(v.fichier)));
    groupe.add(Object.assign(ambiance(textures[0].image), {}).translateY(h));
    for (const [i, v] of vues.entries()) {
      const t = textures[i], ratio = t.image.width / t.image.height, champ = v.champ || 75;
      const g = v.relief ? await geometrieRelief(v.relief, champ, ratio, v.proche || 1, v.loin || 6) : geometriePhoto(champ, ratio, v.distance || 3);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false }));
      const pivot = new THREE.Group(); pivot.position.y = h; pivot.rotation.set((v.inclinaison || 0) * RAD, -(v.cap || 0) * RAD, 0, 'YXZ');
      pivot.add(m); groupe.add(pivot);
    }
  },
  async panorama(lieu, groupe, h) {
    // champ = largeur couverte en degrés (360 par défaut) ; champVertical = hauteur couverte.
    const t = await texture(lieu.fichier), ratio = t.image.width / t.image.height;
    const champ = lieu.champ || 360, vertical = Math.min(180, lieu.champVertical || champ / ratio);
    if (champ < 360) groupe.add(ambiance(t.image).translateY(h));
    const horizon = lieu.horizon ?? 0;                           // degrés : + si l'horizon est au-dessus du centre de l'image
    const debut = borneDeg(90 - vertical / 2 + horizon), g = new THREE.SphereGeometry(30, 96, 48, (270 - champ / 2) * RAD, champ * RAD, debut * RAD, Math.min(vertical, 180 - debut) * RAD);
    g.scale(-1, 1, 1);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false }));
    m.position.y = h; m.rotation.y = -(lieu.cap || 0) * RAD; groupe.add(m);
  },
  async nuage3d(lieu, groupe, h) {
    // Lieu reconstruit en 3D (.spz, .sog, .ply). C'est le seul type où l'on marche vraiment.
    const { SparkRenderer, SplatMesh } = await import('@sparkjsdev/spark');
    if (!spark) {
      spark = new SparkRenderer({ renderer: moteur.renderer }); moteur.scene.add(spark);
      // Le rendu par œil passe par une image intermédiaire en couleurs linéaires ; l'aperçu écran, non.
      moteur.auChaqueImage.push(() => { spark.encodeLinear = moteur.vr; });
    }
    const s = new SplatMesh({ url: new URL(lieu.fichier, location.href).href }); s.estNuage3D = true;
    await s.initialized;
    if (lieu.repere === 'opencv') s.rotation.x = Math.PI;        // y vers le bas, z devant : sortie de la plupart des outils
    s.scale.setScalar(lieu.echelle || 1);
    const pivot = new THREE.Group(); pivot.position.set(...(lieu.position || [0, h, 0])); pivot.rotation.y = -(lieu.cap || 0) * RAD;
    pivot.add(s); groupe.add(pivot);
  },
};
const borneDeg = v => Math.min(180, Math.max(0, v));

function menu(lieu, groupe, h) {
  const placer = (texte, cap, elevation, action, options = {}) => {
    const e = etiquette(texte, { taille: 0.1, ...options }); e.position.copy(versPosition(cap, elevation, 1.7, h));
    e.lookAt(0, h, 0); groupe.add(e);
    if (action) moteur.ajouterCible(e, { action, survol: s => e.scale.setScalar(s ? 1.12 : 1) });
  };
  // Portes : liens placés dans l'image, à l'endroit où l'on passerait.
  for (const l of lieu.liens || []) if (lieux.has(l.vers)) placer(l.texte || lieux.get(l.vers).nom, l.cap, l.hauteur ?? -8, () => aller(l.vers));
  // Plusieurs photos d'une même pièce partagent « groupe » : une seule entrée au menu, puis « Autre angle ».
  const groupe_ = l => l.groupe || l.id, groupes = [...new Set(visite.lieux.map(groupe_))], premier = g => visite.lieux.find(l => groupe_(l) === g);
  const angles = visite.lieux.filter(l => groupe_(l) === groupe_(lieu)), ici = angles.indexOf(lieu), rang = groupes.indexOf(groupe_(lieu));
  const suite = lieu.groupe && groupes.length > 1 ? premier(groupes[(rang + 1) % groupes.length]) : null;
  if (angles.length > 1) placer(`Autre angle ${ici + 1}/${angles.length}`, suite ? -17 : 0, -17, () => aller(angles[(ici + 1) % angles.length].id), { taille: 0.075 });
  if (suite) placer(rang + 1 === groupes.length ? 'Recommencer' : `Suite : ${suite.nom}`, angles.length > 1 ? 17 : 0, -17, () => aller(suite.id), { taille: 0.075 });
  // Au sol, toutes les pièces : rien n'est caché, même sans lien renseigné.
  const autres = groupes.filter(g => g !== groupe_(lieu)).map(premier), parLigne = 3;
  autres.forEach((l, i) => {
    const ligne = Math.floor(i / parLigne), n = Math.min(parLigne, autres.length - ligne * parLigne);
    placer(l.nom, ((i % parLigne) - (n - 1) / 2) * (34 + ligne * 9), -38 - ligne * 10, () => aller(l.id), { taille: 0.085 });
  });
  placer(lieu.nom + (lieu.invente ? '\nDécor en partie inventé par IA' : '') + (lieu.note ? '\n' + lieu.note : ''), 0, -27, null, { taille: 0.065, largeurMax: 1300, fond: 'rgba(18,24,31,.7)' });
}

async function installer(id) {
  const lieu = lieux.get(id), numero = ++demande, groupe = new THREE.Group(), h = lieu.hauteurYeux || 1.6;
  moteur.viderCibles();
  moteur.allegerRendu(lieu.type === 'nuage3d');
  if (decor) { liberer(decor); decor = null; }
  try { await (constructeurs[lieu.type] || constructeurs.photos)(lieu, groupe, h); }
  catch (e) {
    journal('erreur', { lieu: id, message: String(e?.message || e) });
    const m = etiquette(`${lieu.nom} : fichier illisible`, { fond: 'rgba(110,30,30,.95)' }); m.position.copy(versPosition(0, 0, 2, h)); groupe.add(m);
  }
  if (numero !== demande) return liberer(groupe);
  menu(lieu, groupe, h);
  decor = groupe; courant = id; moteur.scene.add(groupe);
  moteur.placer([0, 0, 0], 0, h);
  // Le relief ne tient que près du point de vue ; un nuage 3D autorise une vraie marche.
  const vues = lieu.vues || [lieu];
  moteur.rayonDeplacement = lieu.rayon ?? (lieu.type === 'nuage3d' ? 2 : vues.some(v => v.relief) ? 0.25 : 0);
  journal('lieu', { id });
}
const aller = id => moteur.fondu(() => installer(id));

async function lancer(vr) {
  const demarrage = moteur.demarrer({ vr });             // d'abord : le plein écran exige le clic
  if (!lieux.size) { $('alerte').textContent = "Cette visite est vide. Reviens à « Mes visites » pour en choisir une."; await demarrage; return moteur.arreter(); }
  await demarrage; await installer(courant || (lieux.has(visite.depart) ? visite.depart : visite.lieux[0].id));
}
$('vr').onclick = () => lancer(true);
$('ecran').onclick = () => lancer(false);
window.visiteVR = { moteur, installer, aller, get courant() { return courant; } };   // pour les tests
navigator.serviceWorker?.register('sw.js').catch(() => {});
