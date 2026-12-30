// Visite d'un lieu décrite par visite.json. Format : references/visite-logement.md dans le skill.
import { lire, lister } from './stockage.js';
import { devinerPiece } from './annonce.mjs';
import { diagnostic } from './journal.js';
import { affiner, entourer, fondreBords } from './autour.js';
import { MoteurVR, chargerReglages, etiquette, liberer, versPosition, journal, THREE, RAD } from './moteur-vr.js';

const $ = id => document.getElementById(id);
const chargeurTexture = new THREE.TextureLoader();
// ?id=... : une visite créée dans l'app. ?sejour=... : tous les logements d'un séjour, à comparer. Sinon, visite.json.
const params = new URLSearchParams(location.search), sejour = params.get('sejour');
const court = (t, n = 26) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…';
const plat = params.get('plat') ? " Le relief n'a pas pu être calculé partout : certaines photos sont plates." : '';

/** Remplace les noms de fichiers par des adresses lisibles, et isole les identifiants d'un logement. */
function preparer(v, n) {
  const adresses = Object.fromEntries(Object.entries(v.fichiers).map(([k, b]) => [k, URL.createObjectURL(b)]));
  return v.lieux.map(l => ({ ...l, id: n === undefined ? l.id : `${n}-${l.id}`, logement: n ?? 0, piece: l.piece || devinerPiece('', l.nom).type,
    fichier: adresses[l.fichier], ...(l.relief ? { relief: adresses[l.relief] } : {}) }));
}
async function charger() {
  if (sejour !== null) {
    const vs = (await lister().catch(() => [])).filter(v => v.sejour === sejour).reverse();
    if (!vs.length) return { titre: 'Séjour introuvable', intro: 'Il a été créé sur un autre appareil, ou supprimé.', lieux: [] };
    const lieux = vs.flatMap(preparer), logements = vs.map((v, n) => {
      const l = lieux.filter(x => x.logement === n), vitrine = ['vue', 'terrasse', 'jacuzzi', 'arrivee', 'salon'].map(p => l.find(x => x.piece === p)).find(Boolean) || l[0];
      return { titre: v.titre, depart: l[0].id, image: vitrine.fichier, pieces: new Set(l.map(x => x.groupe)).size };
    });
    return { titre: sejour, intro: `${vs.length} logements à comparer : ${vs.map(v => court(v.titre, 40)).join(', ')}.`, logements, depart: logements.length > 1 ? 'choix' : logements[0].depart,
      lieux: logements.length > 1 ? [{ id: 'choix', nom: sejour, type: 'choix', logement: -1 }, ...lieux] : lieux };
  }
  if (params.get('id')) {
    const v = await lire(params.get('id')).catch(() => null);
    if (!v) return { titre: 'Visite introuvable', intro: 'Elle a été créée sur un autre appareil, ou supprimée.', lieux: [] };
    return { ...v, lieux: preparer(v), intro: `${new Set(v.lieux.map(l => l.groupe)).size} étapes, ${v.lieux.length} photos.` + plat };
  }
  return fetch('./visite.json', { cache: 'no-store' }).then(r => r.json());
}
const visite = await charger();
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
  const g = new THREE.PlaneGeometry(l, l / ratio, 40, 40); g.translate(0, 0, -distance); return { g, profondeur: () => distance };
}

// Photo en relief : chaque point est repoussé à sa profondeur estimée (scripts/relief.mjs).
async function geometrieRelief(url, champ, ratio, proche, loin) {
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('relief introuvable : ' + url)); i.src = url; });
  const nx = Math.min(256, img.width), ny = Math.max(2, Math.round(nx / ratio));
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, img.width, img.height).data;
  const g = new THREE.PlaneGeometry(1, 1, nx - 1, ny - 1), p = g.attributes.position;
  const tx = Math.tan(champ * RAD / 2), ty = tx / ratio;
  const profondeur = (u, v) => {
    const x = Math.round(u * (img.width - 1)), y = Math.round((1 - v) * (img.height - 1)), k = (y * img.width + x) * 4;
    return 1 / (1 / loin + (d[k] * 256 + d[k + 1]) / 65535 * (1 / proche - 1 / loin));   // 16 bits répartis sur rouge et vert
  };
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .5, v = p.getY(i) + .5, z = profondeur(u, v);
    p.setXYZ(i, (u * 2 - 1) * tx * z, (v * 2 - 1) * ty * z, -z);
  }
  g.computeBoundingSphere(); return { g, profondeur };
}

const constructeurs = {
  /** Salle de choix : une vitrine par logement, à fixer pour y entrer. */
  async choix(lieu, groupe, h) {
    // Une vraie pièce, claire et repérable : sur fond noir, on croit que rien ne s'affiche.
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const g2 = cv.getContext('2d'), d = g2.createLinearGradient(0, 0, 0, 256);
    d.addColorStop(0, '#2c4358'); d.addColorStop(.48, '#7f9bb0'); d.addColorStop(.52, '#4a5a66'); d.addColorStop(1, '#2a343c'); g2.fillStyle = d; g2.fillRect(0, 0, 4, 256);
    const tc = new THREE.CanvasTexture(cv); tc.colorSpace = THREE.SRGBColorSpace;
    const ciel = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 32), new THREE.MeshBasicMaterial({ map: tc, side: THREE.BackSide, depthWrite: false })); ciel.position.y = h; ciel.renderOrder = -10; groupe.add(ciel);
    groupe.add(new THREE.GridHelper(24, 24, 0xffc857, 0x8fa3b2));
    // Où que l'on regarde, un panneau indique où sont les logements.
    for (const [cap, t] of [[-120, 'Les logements sont à droite →'], [120, '← Les logements sont à gauche'], [180, 'Les logements sont derrière toi']]) { const e = etiquette(t, { taille: 0.11 }); e.position.copy(versPosition(cap, 0, 2.4, h)); e.lookAt(0, h, 0); groupe.add(e); }
    { const e = etiquette('Lève la tête', { taille: 0.12 }); e.position.set(0, 0.05, -0.7); e.rotation.x = -Math.PI / 2; groupe.add(e); }
    const parRang = visite.logements.length > 5 ? Math.ceil(visite.logements.length / 2) : visite.logements.length, rangs = Math.ceil(visite.logements.length / parRang), pas = 36;
    await Promise.all(visite.logements.map(async (l, i) => {
      const rang = Math.floor(i / parRang), n = Math.min(parRang, visite.logements.length - rang * parRang);
      const g = new THREE.Group(); g.position.copy(versPosition(((i % parRang) - (n - 1) / 2) * pas, rangs === 1 ? 4 : 17 - rang * 34, 2.4, h)); g.lookAt(0, h, 0); groupe.add(g);
      const fond = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.99), new THREE.MeshBasicMaterial({ color: 0x26313c })); g.add(fond);
      try {
        const t = await texture(l.image), r = t.image.width / t.image.height, x = r > 4 / 3 ? (4 / 3) / r : 1, y = r > 4 / 3 ? 1 : r / (4 / 3);
        t.repeat.set(x, y); t.offset.set((1 - x) / 2, (1 - y) / 2);      // cadrée au centre, sans déformation
        fond.material.dispose(); fond.material = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
      } catch { /* la vitrine reste unie, le nom suffit */ }
      const e = etiquette(`${court(l.titre, 44)}\n${l.pieces} pièce${l.pieces > 1 ? 's' : ''}`, { taille: 0.085, largeurMax: 820 }); e.position.set(0, -0.68, 0.02); g.add(e);
      // On arrive face à une vitrine : le regard ne valide qu'après un temps d'observation. Le bouton, lui, répond tout de suite.
      const c = moteur.ajouterCible(g, { delai: 0, action: () => aller(l.depart), survol: s => g.scale.setScalar(s ? 1.08 : 1) });
      setTimeout(() => { c.delai = 2; }, 4000);
    }));
    const t = etiquette(`${lieu.nom}\nRegarde un logement pour y entrer`, { taille: 0.09, largeurMax: 1300, fond: 'rgba(18,24,31,.75)' }); t.position.copy(versPosition(0, rangs === 1 ? 32 : 42, 2.4, h)); t.lookAt(0, h, 0); groupe.add(t);
  },
  async photos(lieu, groupe, h) {
    const vues = lieu.vues || [lieu];
    const textures = await Promise.all(vues.map(async v => affiner(await texture(v.fichier))));
    const seule = vues.length === 1;                             // plusieurs photos déjà placées autour : elles font le décor elles-mêmes
    if (!seule) groupe.add(Object.assign(ambiance(textures[0].image), {}).translateY(h));
    for (const [i, v] of vues.entries()) {
      const t = textures[i], ratio = t.image.width / t.image.height;
      // Une petite photo étirée sur tout le champ devient floue : elle prend un peu moins de place, le décor prolongé fait le reste.
      const champ = (v.champ || 75) * (seule ? Math.min(1.06, Math.max(.74, .5 + (t.userData.largeur / Math.min(1, ratio)) / 2400)) : 1);
      const { g, profondeur } = v.relief ? await geometrieRelief(v.relief, champ, ratio, v.proche || 1, v.loin || 6) : geometriePhoto(champ, ratio, v.distance || 3);
      const pivot = new THREE.Group(); pivot.position.y = h; pivot.rotation.set((v.inclinaison || 0) * RAD, -(v.cap || 0) * RAD, 0, 'YXZ');
      if (seule) { pivot.add(entourer(moteur.renderer, t, { champ, ratio, profondeur, hauteurYeux: h })); fondreBords(g); }
      pivot.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false, vertexColors: seule, transparent: seule })));
      groupe.add(pivot);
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
  if (lieu.type === 'choix') return;
  const siens = visite.lieux.filter(l => l.logement === lieu.logement);   // on ne mélange pas les pièces de deux logements
  const placer = (texte, cap, elevation, action, options = {}) => {
    const e = etiquette(texte, { taille: 0.1, ...options }); e.position.copy(versPosition(cap, elevation, 1.7, h));
    e.lookAt(0, h, 0); groupe.add(e);
    if (action) moteur.ajouterCible(e, { action, survol: s => e.scale.setScalar(s ? 1.12 : 1) });
  };
  // Portes : liens placés dans l'image, à l'endroit où l'on passerait.
  for (const l of lieu.liens || []) if (lieux.has(l.vers)) placer(l.texte || lieux.get(l.vers).nom, l.cap, l.hauteur ?? -8, () => aller(l.vers));
  // Plusieurs photos d'une même pièce partagent « groupe » : une seule entrée au menu, puis « Autre angle ».
  const groupe_ = l => l.groupe || l.id, groupes = [...new Set(siens.map(groupe_))], premier = g => siens.find(l => groupe_(l) === g);
  const angles = siens.filter(l => groupe_(l) === groupe_(lieu)), ici = angles.indexOf(lieu), rang = groupes.indexOf(groupe_(lieu));
  const suite = lieu.groupe && groupes.length > 1 ? premier(groupes[(rang + 1) % groupes.length]) : null;
  if (angles.length > 1) placer(`Autre angle ${ici + 1}/${angles.length}`, suite ? -17 : 0, -17, () => aller(angles[(ici + 1) % angles.length].id), { taille: 0.075 });
  if (suite) placer(rang + 1 === groupes.length ? 'Recommencer' : `Suite : ${suite.nom}`, angles.length > 1 ? 17 : 0, -17, () => aller(suite.id), { taille: 0.075 });
  // Au sol, toutes les pièces : rien n'est caché, même sans lien renseigné.
  const autres = groupes.filter(g => g !== groupe_(lieu)).map(premier), parLigne = 3;
  autres.forEach((l, i) => {
    const ligne = Math.floor(i / parLigne), n = Math.min(parLigne, autres.length - ligne * parLigne);
    placer(l.nom, ((i % parLigne) - (n - 1) / 2) * (34 + ligne * 9), -38 - ligne * 10, () => aller(l.id), { taille: 0.085 });
  });
  // Séjour : passer à la même pièce du logement suivant, ou revenir au choix. Placé en haut, hors du chemin de visite.
  const n = visite.logements?.length || 0;
  if (n > 1) {
    placer('Tous les logements', -22, 27, () => aller('choix'), { taille: 0.075 });
    for (let k = 1; k < n; k++) {
      const suivant = (lieu.logement + k) % n, l = visite.lieux.find(x => x.logement === suivant && x.piece === lieu.piece && x.piece !== 'autre');
      if (l) { placer(`${l.nom} chez\n${court(visite.logements[suivant].titre)}`, 22, 27, () => aller(l.id), { taille: 0.075 }); break; }
    }
  }
  placer((n > 1 ? court(visite.logements[lieu.logement].titre, 40) + '\n' : '') + lieu.nom + (lieu.invente ? '\nDécor en partie inventé par IA' : '') + (lieu.note ? '\n' + lieu.note : ''), 0, -27, null, { taille: 0.065, largeurMax: 1300, fond: 'rgba(18,24,31,.7)' });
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
  if (visite.logements) courant = null;                   // un séjour repart toujours du choix
  const attente = etiquette('Chargement…', { taille: 0.09 }); attente.position.z = -1.5; moteur.tete.add(attente);
  try { await installer(courant || (lieux.has(visite.depart) ? visite.depart : visite.lieux[0].id)); await demarrage; } finally { liberer(attente); }
}
moteur.auArret = raison => {
  $('diag').hidden = false;
  if (raison === 'memoire') $('alerte').textContent = 'Le téléphone a manqué de mémoire. Ferme les autres applications et recharge la page.';
};
$('diag').onclick = async () => { try { await navigator.clipboard.writeText(diagnostic()); $('diag').textContent = 'Copié : colle-le dans Claude'; } catch { $('alerte').textContent = diagnostic(); } };
$('vr').onclick = () => lancer(true);
$('ecran').onclick = () => lancer(false);
window.visiteVR = { moteur, installer, aller, get courant() { return courant; } };   // pour les tests
navigator.serviceWorker?.register('sw.js').catch(() => {});
