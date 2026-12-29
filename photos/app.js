import { preparerPhoto } from './image.js';
import { lister, lire, enregistrer, supprimer } from './stockage.js';
import { estAlbum, deballer, telecharger } from './transfert.js';
import { journal } from './journal.js';
const $ = id => document.getElementById(id), s = n => n > 1 ? 's' : '';
const el = (nom, props = {}, ...enfants) => { const e = Object.assign(document.createElement(nom), props); e.append(...enfants); return e; };
let album = null, photos = [], tache = 0, adresses = [], occupe = false;

function adresse(b) { const u = URL.createObjectURL(b); adresses.push(u); return u; }
async function accueil() {
  for (const u of adresses) URL.revokeObjectURL(u); adresses = []; tache++; occupe = false; album = null; photos = [];
  $('accueil').hidden = false; $('edition').hidden = true;
  const v = await lister().catch(() => []); $('mes').hidden = !v.length;
  $('liste').replaceChildren(...v.map(a => el('section', { className: 'sejour' }, el('h3', { textContent: a.titre }),
    el('a', { className: 'bouton', href: 'voir.html?id=' + encodeURIComponent(a.id), textContent: `Regarder les ${a.photos.length} photo${s(a.photos.length)}`.replace('les 1 ', 'la ') }),
    el('details', {}, el('summary', { textContent: 'Gérer' }), el('div', { className: 'ligne' },
      el('button', { className: 'second court', textContent: 'Modifier', onclick: () => modifier(a.id) }),
      el('button', { className: 'second court', textContent: 'Envoyer', onclick: () => { $('envoi').textContent = `« ${telecharger(a)} » est dans tes téléchargements. Mets-le dans Google Drive ou envoie-le par Quick Share, puis ouvre-le dans cette app sur l'autre appareil.`; } }),
      el('button', { className: 'second court', textContent: 'Supprimer', onclick: async () => { if (confirm(`Supprimer l'album « ${a.titre} » ? Tes photos d'origine ne sont pas touchées.`)) { await supprimer(a.id); accueil(); } } }))))));
}
async function modifier(id) {
  const a = await lire(id); if (!a) return accueil();
  album = a; photos = a.photos.map(p => ({ ...p, image: a.fichiers[p.image], vignette: a.fichiers[p.vignette] })); editer();
}
function editer() { $('accueil').hidden = true; $('edition').hidden = false; $('titre').value = album.titre; $('alerte2').textContent = ''; dessiner(); scrollTo(0, 0); }

function dessiner() {
  const bouger = (i, d) => { [photos[i], photos[i + d]] = [photos[i + d], photos[i]]; dessiner(); };
  $('grille').replaceChildren(...photos.map((p, i) => {
    p.adresse ||= adresse(p.vignette);
    const type = el('select', { ariaLabel: `Type de la photo ${i + 1}`, onchange: () => { p.type = type.value; } }, ...[['photo', 'Photo'], ['pano', 'Panorama'], ['360', 'Vue à 360°']].map(([value, textContent]) => el('option', { value, textContent })));
    type.value = p.type;
    return el('article', {}, el('img', { src: p.adresse, alt: `Photo ${i + 1}`, className: 'entiere' }),
      el('input', { value: p.legende, maxLength: 120, placeholder: 'Légende', ariaLabel: `Légende de la photo ${i + 1}`, oninput: e => { p.legende = e.target.value; } }), type,
      el('div', { className: 'ligne ordre' },
        el('button', { className: 'second', textContent: '←', ariaLabel: 'Avancer dans l\'ordre', disabled: !i, onclick: () => bouger(i, -1) }),
        el('button', { className: 'second', textContent: '→', ariaLabel: 'Reculer dans l\'ordre', disabled: i === photos.length - 1, onclick: () => bouger(i, 1) }),
        el('button', { className: 'second', textContent: 'Retirer', onclick: () => { photos.splice(i, 1); dessiner(); } })));
  }));
  if (!occupe) $('etat').textContent = `${photos.length} photo${s(photos.length)}`;
  $('garder').disabled = occupe || !photos.length;
}

async function ajouter(fichiers) {
  // Les noms d'appareil photo et d'export suivent l'ordre de prise de vue ; le sélecteur Android, non.
  const l = [...fichiers].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })), moi = ++tache, rates = [];
  occupe = true;
  for (const [i, f] of l.entries()) {
    $('etat').textContent = `Préparation ${i + 1}/${l.length}…`; $('garder').disabled = true;
    try { const p = await preparerPhoto(f); if (moi !== tache) return; photos.push(p); dessiner(); }
    catch (e) { if (moi !== tache) return; rates.push(f.name); journal('erreur', { message: 'photo : ' + e.message, genre: f.type }); }
  }
  occupe = false; dessiner();
  $('alerte2').textContent = rates.length ? `Illisible${s(rates.length)} par Chrome : ${rates.join(', ')}. Les fichiers RAW et HEIC doivent d'abord être exportés en JPEG.` : '';
}
async function recevoir(liste) {
  const f = [...liste]; if (!f.length) return; $('alerte').textContent = ''; const messages = [], images = []; let recus = 0;
  for (const x of f) {
    if (!await estAlbum(x)) { images.push(x); continue; }
    try { await enregistrer(await deballer(x)); recus++; } catch (e) { messages.push(`${x.name} : ${e.message}`); }
  }
  await accueil(); $('alerte').textContent = messages.join('\n');
  if (recus) $('envoi').textContent = `${recus} album${s(recus)} ajouté${s(recus)} : prêt${s(recus)} pour le casque.`;
  if (images.length) { album = { id: crypto.randomUUID(), titre: '' }; editer(); await ajouter(images); }
}
$('fichiers').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await recevoir(f); };
$('recu').onchange = $('fichiers').onchange;
$('encore').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length && !occupe) ajouter(f); };
$('depot').ondragover = e => { e.preventDefault(); $('depot').classList.add('survol'); };
$('depot').ondragleave = () => $('depot').classList.remove('survol');
$('depot').ondrop = e => { e.preventDefault(); $('depot').classList.remove('survol'); recevoir(e.dataTransfer.files); };
$('annuler').onclick = accueil;
$('garder').onclick = async () => {
  const fichiers = {}, l = photos.map((p, i) => { fichiers[i + '.jpg'] = p.image; fichiers[i + 'v.jpg'] = p.vignette; return { l: p.l, h: p.h, type: p.type, angles: p.angles, legende: p.legende.trim(), image: i + '.jpg', vignette: i + 'v.jpg' }; });
  try { await enregistrer({ id: album.id, date: Date.now(), titre: $('titre').value.trim() || 'Mes photos', photos: l, fichiers }); await accueil(); scrollTo(0, 0); }
  catch (e) { journal('erreur', { message: 'enregistrement : ' + e.message }); $('alerte2').textContent = e.name === 'QuotaExceededError' ? 'Plus assez de place sur l\'appareil : retire des photos ou supprime un ancien album.' : 'Enregistrement impossible : ' + e.message; }
};
accueil();
navigator.serviceWorker?.register('sw.js').catch(() => {});
