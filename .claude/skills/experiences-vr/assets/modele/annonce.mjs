// Lit une page d'annonce enregistrée par le navigateur (.mhtml) et en tire les photos rangées par pièce.
// Aucun accès réseau : tout vient du fichier que la personne a enregistré. Fonctionne dans Chrome et dans Node.

const latin = new TextDecoder('latin1'), utf8 = new TextDecoder('utf-8');

function chercher(octets, motif, depart = 0) {
  const p0 = motif[0], fin = octets.length - motif.length;
  for (let i = octets.indexOf(p0, depart); i !== -1 && i <= fin; i = octets.indexOf(p0, i + 1)) {
    let j = 1; while (j < motif.length && octets[i + j] === motif[j]) j++;
    if (j === motif.length) return i;
  }
  return -1;
}
const enOctets = s => Uint8Array.from(s, c => c.charCodeAt(0));

function entetes(texte) {
  const o = {};
  for (const l of texte.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
  return o;
}
function finEntetes(o, depart) {
  const a = chercher(o, [13, 10, 13, 10], depart), b = chercher(o, [10, 10], depart);
  if (a === -1 && b === -1) return null;
  return a !== -1 && (b === -1 || a < b) ? [a, a + 4] : [b, b + 2];
}
function decoder(octets, codage) {
  if (codage === 'base64') { const s = atob(latin.decode(octets).replace(/[^A-Za-z0-9+/=]/g, '')); const r = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) r[i] = s.charCodeAt(i); return r; }
  if (codage === 'quoted-printable') return enOctets(latin.decode(octets).replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  return octets.slice();                                          // binary, 8bit, 7bit : Chrome Android écrit en binaire
}

export function lireMhtml(octets) {
  const t = finEntetes(octets, 0); if (!t) throw new Error("Ce fichier n'est pas une page enregistrée par Chrome.");
  const e = entetes(latin.decode(octets.subarray(0, t[0])));
  const frontiere = /boundary="?([^";]+)"?/i.exec(e['content-type'] || '')?.[1];
  if (!frontiere) throw new Error("Ce fichier n'est pas une page enregistrée par Chrome.");
  const sep = enOctets('--' + frontiere), ressources = []; let html = '', url = e['snapshot-content-location'] || '';
  let p = chercher(octets, sep, t[1]);
  while (p !== -1) {
    const debut = p + sep.length; if (octets[debut] === 45 && octets[debut + 1] === 45) break;
    let suite = chercher(octets, sep, debut); const fin = suite === -1 ? octets.length : suite;
    const h = finEntetes(octets, debut);
    if (h && h[1] <= fin) {
      const x = entetes(latin.decode(octets.subarray(debut, h[0]))), type = (x['content-type'] || '').split(';')[0].trim().toLowerCase();
      let f = fin; if (octets[f - 1] === 10) f--; if (octets[f - 1] === 13) f--;
      const lieu = x['content-location'] || '', codage = (x['content-transfer-encoding'] || '').toLowerCase();
      if (type.startsWith('image/') && type !== 'image/svg+xml') ressources.push({ url: lieu, type, octets: decoder(octets.subarray(h[1], f), codage) });
      else if (type === 'text/html' && !html) { html = utf8.decode(decoder(octets.subarray(h[1], f), codage)); url ||= lieu; }
    }
    p = suite;
  }
  return { html, url, ressources };
}

const entites = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç' };
const texteDe = s => s.replace(/<[^>]*>/g, ' ').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, c) => c[0] === '#' ? String.fromCodePoint(/x/i.test(c[1]) ? parseInt(c.slice(2), 16) : +c.slice(1)) : entites[c.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();
/** Une même photo existe en plusieurs largeurs (?im_w=...) : on compare sans les paramètres. */
export const cleImage = url => { try { const u = new URL(url); return u.origin + u.pathname; } catch { return url.split('?')[0]; } };
export const annonceDe = url => /hosting-(\d+)/i.exec(url)?.[1] || null;

/** Parcourt la page dans l'ordre : pour chaque image, son texte alternatif et le dernier titre rencontré. */
export function legendes(html) {
  const m = new Map(); let titre = '', ordre = 0;
  const attribut = (balise, nom) => { const r = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(balise); return r ? texteDe(r[1] ?? r[2] ?? '') : ''; };
  const propre = html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, '');
  for (const r of propre.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>|<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    if (r[1]) { titre = texteDe(r[2]); continue; }
    const src = attribut(r[0], 'src'); if (!src) continue;
    const cle = cleImage(src), avant = m.get(cle), alt = attribut(r[0], 'alt');
    // La même photo peut figurer en tête de page puis dans la visite par pièce : on garde la légende la plus parlante.
    const v = { alt, titre, ordre: ordre++ };
    if (!avant || (!devinerPiece(avant.alt, avant.titre).sur && devinerPiece(alt, titre).sur)) m.set(cle, v);
  }
  return m;
}
export function titrePage(html) { return texteDe(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] || /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '').slice(0, 70); }

// Ordre = scénario de la visite. proche/loin en mètres : volumes habituels, corrigeables.
export const PIECES = [
  { type: 'arrivee', nom: 'Arrivée', re: /fa[cç]ade|devant la maison|ext[ée]rieur du|vue ext|exterior|building|immeuble|parking|garage/i, proche: 3, loin: 25 },
  { type: 'entree', nom: 'Entrée', re: /entr[ée]e|couloir|hall|entry|hallway|entrance|escalier|stairs/i, proche: 1, loin: 5 },
  { type: 'salon', nom: 'Salon', re: /salon|s[ée]jour|pi[èe]ce [àa] vivre|living|lounge|canap[ée]|chemin[ée]e|family room/i, proche: 1.2, loin: 6 },
  { type: 'repas', nom: 'Salle à manger', re: /salle [àa] manger|coin repas|dining/i, proche: 1.2, loin: 5 },
  { type: 'cuisine', nom: 'Cuisine', re: /cuisine|kitchen/i, proche: 1, loin: 4.5 },
  { type: 'terrasse', nom: 'Terrasse', re: /terrasse|balcon|patio|deck|v[ée]randa|loggia|porch|balcony|terrace/i, proche: 1.5, loin: 30 },
  { type: 'jacuzzi', nom: 'Jacuzzi', re: /jacuzzi|\bspa\b|hot tub|bain nordique|bain [àa] remous|sauna|hammam/i, proche: 1.5, loin: 12 },
  { type: 'vue', nom: 'La vue', re: /\bvue\b|\bview\b|panorama|horizon/i, proche: 4, loin: 60 },
  { type: 'jardin', nom: 'Jardin', re: /jardin|garden|backyard|\bcour\b|pelouse|ext[ée]rieur|outdoor/i, proche: 2.5, loin: 30 },
  { type: 'piscine', nom: 'Piscine', re: /piscine|\bpool\b/i, proche: 2, loin: 20 },
  { type: 'chambre', nom: 'Chambre', re: /chambre|bedroom|\blits?\b|dortoir|suite|mezzanine/i, proche: 1.1, loin: 4.5 },
  { type: 'bain', nom: 'Salle de bain', re: /salle de bains?|salle d.eau|douche|bathroom|shower|toilettes?|\bwc\b/i, proche: 0.8, loin: 3 },
  { type: 'bureau', nom: 'Bureau', re: /bureau|office|workspace|espace de travail/i, proche: 1, loin: 4 },
  { type: 'autre', nom: 'Autres photos', re: /$^/, proche: 1.2, loin: 6 },
];
export const piece = type => PIECES.find(p => p.type === type) || PIECES.at(-1);

/** sur = vrai si la page nomme la pièce. Le texte de la photo prime, puis le titre de la section. */
export function devinerPiece(alt = '', titre = '') {
  const specifique = ['bain', 'repas', 'cuisine', 'chambre', 'jacuzzi', 'piscine', 'terrasse', 'salon', 'entree', 'bureau', 'arrivee', 'vue', 'jardin'];
  // Le titre d'une section est court ; un titre d'annonce (« Chalet avec vue et piscine ») ne dit rien de la photo.
  const court = titre.length <= 28 ? titre : '';
  const vague = /^(ext[ée]rieurs?|outdoor|exterior)$/i.test(court);    // « Extérieur » : la légende dit mieux si c'est la terrasse ou la vue
  for (const t of vague ? [alt, court] : [court, alt]) for (const s of specifique) {
    const p = piece(s); if (!p.re.test(t)) continue;
    const n = /(?:n°\s*)?(\d{1,2})\s*$/.exec(court)?.[1];           // « Chambre 2 » ; pas « Salon image 3 »
    return { type: s, nom: t === court ? court : p.nom, numero: n, sur: true, vague: vague && t === court };
  }
  return { type: 'autre', nom: 'Autres photos', sur: false };
}

/** Photos candidates, triées dans l'ordre de la page. garder(res) filtre par taille réelle. */
export function photosDeLaPage({ html, ressources }) {
  const l = legendes(html), parCle = new Map();
  for (const r of ressources) {
    if (/gif|x-icon/.test(r.type)) continue;
    const c = cleImage(r.url), a = parCle.get(c); if (!a || r.octets.length > a.octets.length) parCle.set(c, r);
  }
  const liste = [...parCle].map(([c, r]) => { const v = l.get(c) || { alt: '', titre: '', ordre: 1e6 }; return { ...r, ...v, ...{ piece: devinerPiece(v.alt, v.titre) }, annonce: annonceDe(r.url) }; });
  // Le bas de page montre d'autres logements : on garde l'annonce la plus représentée.
  const n = {}; for (const p of liste) if (p.annonce) n[p.annonce] = (n[p.annonce] || 0) + 1;
  const principale = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const p of liste) p.etrangere = !!(principale && p.annonce && p.annonce !== principale);
  return liste.sort((a, b) => a.ordre - b.ordre);
}

/** Transforme les photos retenues en lieux enchaînés. photos : [{type, nom, fichier, relief?, champ}] */
export function scenario(photos) {
  const groupes = new Map();
  for (const p of photos) { const g = p.nom.trim() || piece(p.type).nom; if (!groupes.has(g)) groupes.set(g, []); groupes.get(g).push(p); }
  const rang = t => PIECES.findIndex(p => p.type === t);
  const lieux = [];
  [...groupes].sort((a, b) => rang(a[1][0].type) - rang(b[1][0].type)).forEach(([nom, ps]) => ps.forEach((p, i) => {
    const d = piece(p.type), id = `p${lieux.length + 1}`;
    lieux.push({ id, nom, groupe: nom, type: 'photos', piece: p.type, fichier: p.fichier, champ: p.champ || 85, ...(p.relief ? { relief: p.relief, proche: p.proche || d.proche, loin: p.loin || d.loin } : {}) });
  }));
  return lieux;
}
