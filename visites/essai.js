import { diagnostic } from './journal.js';
import { MoteurVR, chargerReglages, etiquette, liberer, versPosition, journal, THREE } from './moteur-vr.js';
const $ = id => document.getElementById(id);
const moteur = new MoteurVR(await chargerReglages()), r = moteur.reglages, s = moteur.scene;
if (!isSecureContext) $('alerte').textContent = "Page non sécurisée : le suivi de la tête ne marchera pas. Ouvre l'adresse en https.";
s.background = new THREE.Color(0x16202a);
const salle = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(6, 3, 6)), new THREE.LineBasicMaterial({ color: 0xffffff }));
salle.position.y = 1.5; s.add(salle);
const grille = (x, y, z, rx, rz) => { const g = new THREE.GridHelper(6, 12, 0x6fb7c9, 0x3f6472); g.position.set(x, y, z); g.rotation.set(rx, 0, rz); s.add(g); };
grille(0, 0, 0, 0, 0); grille(0, 3, -3, Math.PI / 2, 0); grille(0, 3, 3, Math.PI / 2, 0); grille(-3, 3, 0, 0, Math.PI / 2); grille(3, 3, 0, 0, Math.PI / 2);
const porte = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2), new THREE.MeshBasicMaterial({ color: 0xffc857 })); porte.position.set(0, 1, 2.98); porte.rotation.y = Math.PI; s.add(porte);

let info = null, dernier = 'aucune';
function afficher() {
  if (info) liberer(info);
  info = etiquette(`Écart ${r.ecartLentillesMm} mm   Courbure ${r.k1.toFixed(2)}   Taille ${r.distanceEcranLentilleMm} mm\nDernière commande : ${dernier}`, { taille: 0.075, largeurMax: 1400 });
  info.position.copy(versPosition(0, 17, 2)); info.lookAt(0, 1.6, 0); s.add(info);
}
const bornes = { ecartLentillesMm: [54, 74], k1: [0, 0.8], distanceEcranLentilleMm: [34, 60] };
function changer(cle, pas) {
  const [a, b] = bornes[cle]; r[cle] = Math.min(b, Math.max(a, +(r[cle] + pas).toFixed(2)));
  if (cle === 'k1') r.k2 = +(r.k1 * 0.4).toFixed(3);
  moteur.appliquerReglages(); afficher();
}
function enregistrer() {
  const garde = Object.fromEntries(['ecartLentillesMm', 'k1', 'k2', 'distanceEcranLentilleMm'].map(k => [k, r[k]]));
  try { localStorage.setItem('reglages-vr', JSON.stringify(garde)); } catch { /* indisponible */ }
  journal('reglages', garde);
  fetch('./reglages', { method: 'POST', body: JSON.stringify(garde) }).catch(() => {});
  dernier = 'réglages enregistrés'; afficher();
}
const bouton = (texte, cap, elevation, action, repete = true) => {
  const e = etiquette(texte, { taille: 0.11 }); e.position.copy(versPosition(cap, elevation, 2)); e.lookAt(0, 1.6, 0); s.add(e);
  const c = moteur.ajouterCible(e, { delai: 1, survol: v => e.scale.setScalar(v ? 1.12 : 1), action: () => {
    action(); if (repete) { moteur._attente = 0; moteur._consomme = false; }   // garder le regard = continuer à régler
  } }); return c;
};
[['Écart', 'ecartLentillesMm', 1], ['Courbure', 'k1', 0.04], ['Taille', 'distanceEcranLentilleMm', 1]].forEach(([nom, cle, pas], i) => {
  const cap = (i - 1) * 30;
  bouton(`${nom} +`, cap, 4, () => changer(cle, pas)); bouton(`${nom} −`, cap, -8, () => changer(cle, -pas));
});
bouton('Enregistrer', 0, -24, enregistrer, false);
moteur.auxEntrees.push((source, detail) => { const t = `${source} (${detail})`; if (t !== dernier) { dernier = t; afficher(); } });
moteur.rayonDeplacement = 2; afficher();
$('vr').onclick = () => moteur.demarrer({ vr: true });
$('ecran').onclick = () => moteur.demarrer({ vr: false });
$('diag').onclick = async () => { try { await navigator.clipboard.writeText(diagnostic()); $('diag').textContent = 'Copié : colle-le dans Claude'; } catch { $('alerte').textContent = diagnostic(); } };
navigator.serviceWorker?.register('sw.js').catch(() => {});
window.essaiVR = { moteur, changer, enregistrer };
