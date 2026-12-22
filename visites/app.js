import { lireMhtml, photosDeLaPage, titrePage, devinerPiece, scenario, PIECES, piece, cleImage } from './annonce.mjs';
import { preselectionner } from './selection.mjs';
import { preparerVision, regarder } from './pieces-image.js';
import { estVisite, deballer, telecharger } from './transfert.js';
import { lister, enregistrer, supprimer } from './stockage.js';
import { preparer, calculerRelief } from './relief.js';
import { journal } from './journal.js';
const $ = id => document.getElementById(id), LARGEUR = 2560, s = n => n > 1 ? 's' : '';
let logements = [], tache = 0;                                    // tache : change à chaque annulation, les traitements en cours s'arrêtent
const el = (nom, props = {}, ...enfants) => { const e = Object.assign(document.createElement(nom), props); e.append(...enfants); return e; };
const dire = t => { $('etat').textContent = t; };

async function afficherListe() {
  const v = await lister().catch(() => []); $('mes').hidden = !v.length;
  const envoyer = (l, titre) => { $('envoi').textContent = `« ${telecharger(l, titre)} » est dans tes téléchargements. Mets-le dans Google Drive ou envoie-le par Quick Share, puis ouvre-le dans cette app sur le téléphone.`; };
  const noms = [...new Set(v.map(x => x.sejour).filter(Boolean))];
  $('sejours').replaceChildren(...noms.map(n => el('option', { value: n })));
  const ligne = x => {
    const champ = el('input', { value: x.sejour || '', maxLength: 50, placeholder: 'Week-end à Annecy', ariaLabel: `Séjour de ${x.titre}`, onchange: async e => { await enregistrer({ ...x, sejour: e.target.value.trim() }); afficherListe(); } });
    champ.setAttribute('list', 'sejours');
    return el('div', { className: 'visite' }, el('a', { className: 'bouton simple', href: 'visite.html?id=' + encodeURIComponent(x.id), textContent: x.titre }),
      el('details', {}, el('summary', { textContent: 'Gérer' }), el('label', {}, 'Séjour', champ), el('div', { className: 'ligne' },
        el('button', { className: 'second court', textContent: 'Envoyer', onclick: () => envoyer([x]) }),
        el('button', { className: 'second court', textContent: 'Supprimer', onclick: async () => { if (confirm(`Supprimer « ${x.titre} » ?`)) { await supprimer(x.id); afficherListe(); } } }))));
  };
  const seuls = v.filter(x => !x.sejour);
  $('liste').replaceChildren(...noms.map(n => {
    const l = v.filter(x => x.sejour === n).reverse();
    return el('section', { className: 'sejour' }, el('h3', { textContent: n }),
      ...(l.length > 1 ? [el('a', { className: 'bouton', href: 'visite.html?sejour=' + encodeURIComponent(n), textContent: `Comparer les ${l.length} logements` })] : []), ...l.map(ligne),
      el('button', { className: 'second', textContent: l.length > 1 ? 'Envoyer ce séjour vers un autre appareil' : 'Envoyer vers un autre appareil', onclick: () => envoyer(l, n) }));
  }), ...(seuls.length ? [el('section', { className: 'sejour' }, ...(noms.length ? [el('h3', { textContent: 'Sans séjour' })] : []), ...(seuls.length > 1 ? [el('button', { textContent: `Regrouper ces ${seuls.length} logements en un séjour`, onclick: async () => {
      const n = prompt('Nom du séjour', 'Week-end à deux')?.trim().slice(0, 50); if (!n) return;
      for (const x of seuls) await enregistrer({ ...x, sejour: n }); afficherListe(); } })] : []), ...seuls.map(ligne),
    ...(seuls.length > 1 ? [el('button', { className: 'second', textContent: `Envoyer ces ${seuls.length} visites`, onclick: () => envoyer(seuls) })] : []))] : []));
}
function montrer(tri) { $('accueil').hidden = tri; $('tri').hidden = !tri; scrollTo(0, 0); }

for (const id of ['fichiers', 'encore']) $(id).onchange = e => { const f = [...e.target.files]; e.target.value = ''; importer(f); };
const depot = $('depot');
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { e.preventDefault(); depot.classList.toggle('survol', t === 'dragover'); });
addEventListener('drop', e => importer([...e.dataTransfer.files]));

async function mesurer(blob) { const b = await createImageBitmap(blob); const r = { l: b.width, h: b.height }; b.close(); return r; }

async function lirePage(f) {
  if (/\.html?$/i.test(f.name)) throw new Error("enregistrée sans ses photos. Choisis « page Web, un seul fichier ».");
  const page = lireMhtml(new Uint8Array(await f.arrayBuffer())), brutes = photosDeLaPage(page);
  const annonces = new Set(brutes.map(p => p.annonce).filter(Boolean)), aElle = brutes.filter(p => p.annonce && !p.etrangere).length;
  if (annonces.size >= 5 && aElle <= brutes.filter(p => p.annonce).length / 3) throw new Error("c'est une liste de logements. Ouvre chaque annonce et enregistre sa page de photos.");
  return { titre: titrePage(page.html) || f.name.replace(/\.\w+$/, ''), lien: /^https?:/.test(page.url) ? page.url : '',
    candidates: brutes.map(p => ({ blob: new Blob([p.octets], { type: p.type }), piece: p.piece, etrangere: p.etrangere })) };
}
async function garderPhotos(candidates) {
  const photos = [];
  for (const c of candidates) {
    let m; try { m = await mesurer(c.blob); } catch { continue; }
    const r = m.l / m.h;                                          // écarte portraits de profil, icônes et cartes miniatures
    if (!c.manuelle && (Math.max(m.l, m.h) < 480 || r < 0.45 || r > 3.2)) continue;
    photos.push({ ...c, ...m, url: URL.createObjectURL(c.blob), type: c.piece.type, nom: c.piece.nom, champ: 85 });
  }
  return photos;
}

/** Visites créées sur un autre appareil : déjà prêtes, il n'y a rien à recalculer. */
async function recevoir(fichiers) {
  const zone = $('tri').hidden ? $('alerte') : $('alerte2'); let n = 0; zone.textContent = $('envoi').textContent = '';
  for (const f of fichiers) try { for (const v of await deballer(f)) { await enregistrer(v); n++; } }
    catch (e) { zone.textContent += `${f.name} : ${e.name === 'QuotaExceededError' ? "plus assez de place sur l'appareil." : e.message}\n`; journal('erreur', { message: 'reception : ' + e.message }); }
  journal('reception', { visites: n }); await afficherListe(); if (n) { $('envoi').textContent = `${n} visite${s(n)} ajoutée${s(n)} : prête${s(n)} pour le casque.`; if ($('tri').hidden) scrollTo(0, 0); }
}

/** Un fichier de page = un logement. Des images seules = un logement à part. Peut être rappelé pour en ajouter. */
async function importer(fichiers) {
  if (!fichiers.length) return;
  const recues = []; for (const f of fichiers) if (await estVisite(f).catch(() => false)) recues.push(f);
  if (recues.length) { await recevoir(recues); fichiers = fichiers.filter(f => !recues.includes(f)); if (!fichiers.length) return; }
  const t = tache, erreurs = [], nouveaux = [], images = fichiers.filter(f => f.type.startsWith('image/')), pages = fichiers.filter(f => !f.type.startsWith('image/'));
  $('alerte').textContent = $('alerte2').textContent = ''; depot.classList.add('occupe'); $('creer').disabled = true;
  try {
    for (const [i, f] of pages.entries()) {
      dire(`Lecture de la page ${i + 1} sur ${pages.length}…`);
      try {
        const p = await lirePage(f), photos = await garderPhotos(p.candidates); if (t !== tache) return;
        if (!photos.length) throw new Error("aucune photo assez grande. Affiche toutes les photos, défile jusqu'en bas, puis enregistre de nouveau.");
        const cle = p.lien && cleImage(p.lien), ancien = cle ? logements.findIndex(l => l.cle === cle) : -1;
        const l = { titre: p.titre, lien: p.lien, cle, photos };
        if (ancien >= 0) logements[ancien] = l; else logements.push(l);   // même annonce enregistrée deux fois : la dernière remplace
        nouveaux.push(l);
      } catch (e) { erreurs.push(`${f.name} : ${e.message}`); journal('erreur', { message: 'import : ' + e.message }); }
    }
    if (images.length) {
      const photos = await garderPhotos(images.map(f => ({ blob: f, piece: devinerPiece(f.name.replace(/[_-]/g, ' ')), manuelle: true }))); if (t !== tache) return;
      if (photos.length) { const l = { titre: 'Mes photos', lien: '', cle: '', photos }; logements.push(l); nouveaux.push(l); } else erreurs.push('Images illisibles.');
    }
    if (nouveaux.length) {
      montrer(true); await analyser(nouveaux, t); if (t !== tache) return;
      if (logements.length > 1 && !$('sejour').value) $('sejour').value = 'Séjour du ' + new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
      afficherTri();
    }
    $(logements.length ? 'alerte2' : 'alerte').textContent = erreurs.join('\n');
  } finally { depot.classList.remove('occupe'); if (t === tache) { dire(''); bilan(); } }
}

/** Regarde chaque photo pour reconnaître la pièce, puis présélectionne. Sans le modèle, on se fie aux légendes de l'annonce. */
async function analyser(liste, t) {
  const total = liste.reduce((n, l) => n + l.photos.length, 0); let fait = 0, vision = true, debut = performance.now();
  $('logements').replaceChildren();
  try { dire('Préparation de la reconnaissance des pièces…'); await preparerVision(x => dire(`Premier usage : téléchargement de la reconnaissance des pièces, ${Math.round(x * 100)} %`)); debut = performance.now(); }
  catch (e) { vision = false; journal('erreur', { message: 'vision : ' + e.message }); }
  for (const l of liste) {
    for (const p of l.photos) {
      if (t !== tache) return; dire(`Reconnaissance des pièces : photo ${++fait} sur ${total}…`);
      if (vision && !p.etrangere) try { Object.assign(p, await regarder(p.blob)); } catch (e) { journal('erreur', { message: 'photo : ' + e.message }); }
    }
    preselectionner(l.photos); l.sansVision = !vision;
  }
  journal('selection', { logements: liste.length, photos: total, gardees: liste.reduce((n, l) => n + l.photos.filter(p => p.garder).length, 0), vision, msParPhoto: Math.round((performance.now() - debut) / Math.max(1, total)) });
}

const gardees = l => l.photos.filter(p => p.garder);
function bilan() {
  const prets = logements.filter(l => gardees(l).length);
  $('zone-sejour').hidden = !logements.length;
  $('creer').textContent = prets.length > 1 ? `Créer les ${prets.length} visites` : 'Créer la visite'; $('creer').disabled = !prets.length;
  for (const l of logements) if (l.bilan) {
    const g = gardees(l), types = [...new Set(g.map(p => p.nom))];
    l.bilan.textContent = `${g.length} photo${s(g.length)} gardée${s(g.length)} sur ${l.photos.length} : ${types.join(', ').toLowerCase() || 'aucune'}.` + (l.sansVision ? " Reconnaissance d'images indisponible : tri d'après les légendes seulement." : '');
  }
}
function carte(p, i, ecartee = false) {
  const c = el('article', { className: (p.garder ? 'garde' : '') + (ecartee ? ' ecartee' : '') });
  const b = el('button', { type: 'button', ariaPressed: String(!!p.garder), ariaLabel: `Photo ${i + 1}, ${p.nom}`, onclick: () => { p.garder = !p.garder; c.classList.toggle('garde', p.garder); b.ariaPressed = String(p.garder); bilan(); } }, el('img', { src: p.url, alt: '', loading: 'lazy' }));
  const choix = el('select', { ariaLabel: `Pièce, photo ${i + 1}`, onchange: e => { p.type = e.target.value; p.nom = piece(p.type).nom; note(); bilan(); } }, ...PIECES.map(x => el('option', { value: x.type, textContent: x.type === p.type ? p.nom : x.nom, selected: x.type === p.type })));
  const info = el('small'), note = () => { info.textContent = p.motif ? `Écartée : ${p.motif}` : p.etrangere ? 'Autre logement' : p.avecVue ? 'Pièce avec vue' : Math.max(p.l, p.h) < 1000 ? 'Petite taille, un peu floue' : ''; };
  note(); c.append(b, choix, info); return c;
}
function afficherTri() {
  $('logements').replaceChildren(...logements.map(l => {
    const g = l.photos.filter(p => p.garder), r = l.photos.filter(p => !p.garder), num = p => l.photos.indexOf(p);
    const rang = p => PIECES.findIndex(x => x.type === p.type); g.sort((a, b) => rang(a) - rang(b));
    l.bilan = el('p');
    const sec = el('section', {}, el('input', { value: l.titre, maxLength: 70, ariaLabel: 'Nom du logement', oninput: e => { l.titre = e.target.value; } }), l.bilan, el('div', { className: 'grille' }, ...g.map(p => carte(p, num(p)))));
    if (r.length) {                                               // les photos écartées restent à portée : on les affiche et on sauve celles qu'on veut
      const zone = el('div', { className: 'ecartees', hidden: !l.ouvert }), libelle = () => zone.hidden ? `Afficher les ${r.length} photos non retenues` : 'Masquer les photos non retenues';
      const b = el('button', { type: 'button', className: 'second', ariaExpanded: String(!zone.hidden), onclick: () => { zone.hidden = !zone.hidden; l.ouvert = !zone.hidden; b.textContent = libelle(); b.ariaExpanded = String(!zone.hidden); } }); b.textContent = libelle();
      zone.append(el('p', { textContent: 'Touche « Sauver » pour ajouter une photo à la visite.' }), el('div', { className: 'grille' }, ...r.map(p => carte(p, num(p), true)))); sec.append(b, zone);
    }
    if (logements.length > 1) sec.append(el('button', { className: 'second', textContent: 'Retirer ce logement', onclick: () => { oublier(l); logements = logements.filter(x => x !== l); afficherTri(); } }));
    return sec;
  })); bilan();
}
const oublier = l => l.photos.forEach(p => URL.revokeObjectURL(p.url));
$('annuler').onclick = () => { tache++; logements.forEach(oublier); logements = []; $('sejour').value = ''; dire(''); montrer(false); };

async function reduire(p) {                                       // le casque n'affiche pas plus fin, la mémoire du téléphone est comptée
  const e = Math.min(1, LARGEUR / Math.max(p.l, p.h)); if (e === 1 && /jpeg|webp/.test(p.blob.type)) return p.blob;
  const b = await createImageBitmap(p.blob, { resizeWidth: Math.round(p.l * e), resizeHeight: Math.round(p.h * e), resizeQuality: 'high' });
  const c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); b.close(); return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
}
async function creerUne(l, sejour, relief, prefixe, t) {
  const fichiers = {}, liste = [], g = gardees(l); let probleme = '';
  for (const [i, p] of g.entries()) {
    if (t !== tache) return null; dire(`${prefixe}photo ${i + 1} sur ${g.length}…`);
    const f = `photo${i + 1}`; fichiers[f] = await reduire(p);
    // L'objectif couvre cet angle dans la longueur ; une photo verticale est donc plus étroite.
    const champ = p.h > p.l ? Math.round(2 * Math.atan(Math.tan(p.champ * Math.PI / 360) * p.l / p.h) * 180 / Math.PI) : p.champ;
    const x = { type: p.type, nom: p.nom, fichier: f, champ };
    if (relief) try { fichiers[f + '.relief'] = await calculerRelief(fichiers[f]); x.relief = f + '.relief'; } catch (e) { probleme ||= e.message; }
    liste.push(x);
  }
  if (t !== tache) return null;
  const lieux = scenario(liste), v = { id: crypto.randomUUID(), date: Date.now(), titre: l.titre.trim() || 'Ma visite', sejour, lien: l.lien, depart: lieux[0].id, lieux, fichiers };
  await enregistrer(v); journal('visite-creee', { lieux: lieux.length, reliefs: liste.filter(x => x.relief).length, probleme });
  return { id: v.id, probleme };
}
$('creer').onclick = async () => {
  const t = tache, prets = logements.filter(l => gardees(l).length), sejour = $('sejour').value.trim(), faites = []; $('creer').disabled = $('encore').disabled = true; $('alerte2').textContent = '';
  try {
    let relief = $('relief').checked, probleme = '';
    if (relief) { dire('Préparation du relief…'); try { await preparer(x => dire(`Premier usage : téléchargement du relief, ${Math.round(x * 100)} %`)); } catch (e) { relief = false; probleme = e.message; } }
    for (const [i, l] of prets.entries()) {
      const r = await creerUne(l, sejour, relief, prets.length > 1 ? `Logement ${i + 1} sur ${prets.length}, ` : '', t); if (!r) return;
      faites.push(r); probleme ||= r.probleme; oublier(l); logements = logements.filter(x => x !== l);   // libère la mémoire au fur et à mesure
    }
    const ensemble = sejour ? (await lister()).filter(v => v.sejour === sejour).length : 0;   // le logement rejoint-il un séjour existant ?
    $('sejour').value = '';
    if (faites.length === 1 && ensemble < 2) { location.href = 'visite.html?id=' + faites[0].id + (probleme ? '&plat=1' : ''); return; }
    await afficherListe(); montrer(false); if (probleme) $('alerte').textContent = "Visites créées, mais le relief n'a pas pu être calculé partout.";
  } catch (e) {
    $('alerte2').textContent = (faites.length ? `${faites.length} visite${s(faites.length)} créée${s(faites.length)}. ` : '') + (e.name === 'QuotaExceededError' ? "Plus assez de place sur l'appareil : supprime une ancienne visite." : 'Création interrompue : ' + e.message);
    journal('erreur', { message: 'creation : ' + e.message }); await afficherListe(); if (logements.length) afficherTri();
  } finally { $('encore').disabled = false; if (t === tache) { dire(''); bilan(); } }
};
afficherListe();
navigator.serviceWorker?.register('sw.js').catch(() => {});
