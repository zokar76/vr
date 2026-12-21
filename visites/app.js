import { lireMhtml, photosDeLaPage, titrePage, devinerPiece, scenario, PIECES, piece } from './annonce.mjs';
import { lister, enregistrer, supprimer } from './stockage.js';
import { preparer, calculerRelief } from './relief.js';
import { journal } from './journal.js';
const $ = id => document.getElementById(id), LARGEUR = 2560;
let photos = [], annule = false;
const el = (nom, props = {}, ...enfants) => { const e = Object.assign(document.createElement(nom), props); e.append(...enfants); return e; };

async function afficherListe() {
  const v = await lister().catch(() => []); $('mes').hidden = !v.length;
  $('liste').replaceChildren(...v.map(x => el('div', { className: 'ligne' },
    el('a', { className: 'bouton', href: 'visite.html?id=' + encodeURIComponent(x.id), textContent: x.titre }),
    el('button', { className: 'second court', textContent: 'Supprimer', onclick: async () => { if (confirm(`Supprimer « ${x.titre} » ?`)) { await supprimer(x.id); afficherListe(); } } }))));
}

$('copier').onclick = async () => { const l = $('lien').value.trim(); if (!l) return $('lien').focus(); try { await navigator.clipboard.writeText(l); $('copier').textContent = 'Copié'; } catch { $('lien').select(); } };
$('fichiers').onchange = e => importer([...e.target.files]);
const depot = $('depot');
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { e.preventDefault(); depot.classList.toggle('survol', t === 'dragover'); });
addEventListener('drop', e => importer([...e.dataTransfer.files]));

async function mesurer(blob) { const b = await createImageBitmap(blob); const r = { l: b.width, h: b.height }; b.close(); return r; }

async function importer(fichiers) {
  if (!fichiers.length) return; $('alerte').textContent = ''; depot.classList.add('occupe'); let ecartees = 0, candidates = [], titre = '';
  try {
    for (const f of fichiers) {
      if (f.type.startsWith('image/')) { candidates.push({ blob: f, piece: devinerPiece(f.name.replace(/[_-]/g, ' ')), manuelle: true }); continue; }
      if (/\.html?$/i.test(f.name)) throw new Error("Cette page a été enregistrée sans ses photos. Recommence en choisissant « page Web, un seul fichier (.mhtml) ».");
      const page = lireMhtml(new Uint8Array(await f.arrayBuffer())); titre ||= titrePage(page.html); if (!$('lien').value && /^https?:/.test(page.url)) $('lien').value = page.url;
      candidates.push(...photosDeLaPage(page).map(p => ({ blob: new Blob([p.octets], { type: p.type }), piece: p.piece, etrangere: p.etrangere })));
    }
    photos.forEach(p => URL.revokeObjectURL(p.url)); photos = [];
    for (const c of candidates) {
      let m; try { m = await mesurer(c.blob); } catch { ecartees++; continue; }
      const r = m.l / m.h;                                        // écarte portraits de profil, icônes et cartes miniatures
      if (!c.manuelle && (Math.max(m.l, m.h) < 480 || r < 0.45 || r > 3.2)) { ecartees++; continue; }
      photos.push({ ...c, ...m, url: URL.createObjectURL(c.blob), type: c.piece.type, nom: c.piece.nom, garder: !c.etrangere, champ: 85 });
    }
    if (!photos.length) throw new Error("Aucune photo assez grande dans ce fichier. Ouvre toutes les photos de l'annonce, défile jusqu'en bas, puis enregistre de nouveau.");
    $('titre').value = titre || 'Ma visite'; trier();
    journal('import', { photos: photos.length, ecartees, sansPiece: photos.filter(p => p.type === 'autre').length });
  } catch (e) { $('alerte').textContent = e.message; journal('erreur', { message: 'import : ' + e.message }); }
  finally { depot.classList.remove('occupe'); $('fichiers').value = ''; }
}

function bilan() {
  const g = photos.filter(p => p.garder), sans = g.filter(p => p.type === 'autre').length, faibles = g.filter(p => p.l < 1000).length;
  $('bilan').textContent = `${g.length} photo${g.length > 1 ? 's' : ''} retenue${g.length > 1 ? 's' : ''} sur ${photos.length}.` + (sans ? ` ${sans} sans pièce reconnue : choisis-la ci-dessous.` : '') + (faibles ? ` ${faibles} en petite taille, un peu floue${faibles > 1 ? 's' : ''} dans le casque.` : '');
  $('creer').disabled = !g.length;
}
function trier() {
  $('accueil').hidden = true; $('tri').hidden = false; $('etat').textContent = ''; $('alerte2').textContent = ''; scrollTo(0, 0);
  $('photos').replaceChildren(...photos.map((p, i) => {
    const nom = el('input', { value: p.nom, maxLength: 28, ariaLabel: `Nom affiché, photo ${i + 1}`, oninput: e => { p.nom = e.target.value; } });
    const choix = el('select', { ariaLabel: `Pièce, photo ${i + 1}`, onchange: e => { p.type = e.target.value; p.nom = nom.value = piece(p.type).nom; bilan(); } }, ...PIECES.map(x => el('option', { value: x.type, textContent: x.nom, selected: x.type === p.type })));
    const angle = el('select', { ariaLabel: `Objectif, photo ${i + 1}`, onchange: e => { p.champ = +e.target.value; } }, ...[[85, 'Grand-angle'], [68, 'Normal'], [100, 'Très grand-angle']].map(([v, t]) => el('option', { value: v, textContent: t, selected: v === p.champ })));
    const carte = el('article', { className: p.garder ? '' : 'exclue' });
    const garde = el('input', { type: 'checkbox', checked: p.garder, onchange: e => { p.garder = e.target.checked; carte.classList.toggle('exclue', !p.garder); bilan(); } });
    carte.append(el('img', { src: p.url, alt: '', loading: 'lazy' }), el('div', {}, el('label', { className: 'case' }, garde, ` Photo ${i + 1}`), choix, nom, angle)); return carte;
  })); bilan();
}
$('annuler').onclick = () => { annule = true; $('tri').hidden = true; $('accueil').hidden = false; };

async function reduire(p) {                                       // le casque n'affiche pas plus fin, la mémoire du téléphone est comptée
  const e = Math.min(1, LARGEUR / Math.max(p.l, p.h)); if (e === 1 && /jpeg|webp/.test(p.blob.type)) return p.blob;
  const b = await createImageBitmap(p.blob, { resizeWidth: Math.round(p.l * e), resizeHeight: Math.round(p.h * e), resizeQuality: 'high' });
  const c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); b.close(); return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
}
$('creer').onclick = async () => {
  const g = photos.filter(p => p.garder), dire = t => { $('etat').textContent = t; }; annule = false; $('creer').disabled = true; $('alerte2').textContent = '';
  try {
    let relief = $('relief').checked, probleme = '';
    if (relief) { dire('Préparation du relief (téléchargement la première fois)…'); try { await preparer(x => dire(`Téléchargement du modèle de relief : ${Math.round(x * 100)} %`)); } catch (e) { relief = false; probleme = e.message; } }
    const fichiers = {}, liste = [];
    for (const [i, p] of g.entries()) {
      if (annule) return; dire(`Photo ${i + 1} sur ${g.length}…`);
      const f = `photo${i + 1}`; fichiers[f] = await reduire(p); 
      // L'objectif couvre cet angle dans la longueur ; une photo verticale est donc plus étroite.
      const champ = p.h > p.l ? Math.round(2 * Math.atan(Math.tan(p.champ * Math.PI / 360) * p.l / p.h) * 180 / Math.PI) : p.champ;
      const x = { type: p.type, nom: p.nom, fichier: f, champ };
      if (relief) try { fichiers[f + '.relief'] = await calculerRelief(fichiers[f]); x.relief = f + '.relief'; } catch (e) { probleme ||= e.message; }
      liste.push(x);
    }
    if (annule) return;
    const lieux = scenario(liste), v = { id: crypto.randomUUID(), date: Date.now(), titre: $('titre').value.trim() || 'Ma visite', lien: $('lien').value.trim(), depart: lieux[0].id, lieux, fichiers };
    await enregistrer(v); journal('visite-creee', { lieux: lieux.length, reliefs: liste.filter(x => x.relief).length, probleme });
    location.href = 'visite.html?id=' + v.id + (probleme ? '&plat=1' : '');
  } catch (e) { $('alerte2').textContent = e.name === 'QuotaExceededError' ? "Plus assez de place sur l'appareil : supprime une ancienne visite." : 'Création interrompue : ' + e.message; journal('erreur', { message: 'creation : ' + e.message }); }
  finally { $('creer').disabled = false; dire(''); }
};
afficherListe();
navigator.serviceWorker?.register('sw.js').catch(() => {});
