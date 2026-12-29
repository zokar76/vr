// Remonte au PC ce qui se passe dans le téléphone (scripts/serveur.mjs l'écrit dans journal.txt).
// En ligne, rien n'est envoyé : les derniers événements restent sur l'appareil, et « Copier le diagnostic » les donne à Claude.
const actif = /^(localhost|127\.0\.0\.1)$|\.trycloudflare\.com$/.test(location.hostname);
export function journal(type, donnees = {}) {
  try {
    const j = JSON.parse(localStorage.getItem('journal-vr') || '[]'); j.push({ t: new Date().toISOString().slice(5, 19), app: location.pathname, type, ...donnees });
    localStorage.setItem('journal-vr', JSON.stringify(j.slice(-60)));
  } catch { /* stockage indisponible */ }
  if (!actif) return;
  try { fetch('./journal', { method: 'POST', body: JSON.stringify({ type, ...donnees }) }).catch(() => {}); } catch { /* sans effet */ }
}
addEventListener('error', e => journal('erreur', { message: e.message, source: `${e.filename}:${e.lineno}` }));
addEventListener('unhandledrejection', e => journal('erreur', { message: String(e.reason?.message || e.reason) }));
export const diagnostic = () => { try { return (JSON.parse(localStorage.getItem('journal-vr') || '[]')).map(e => JSON.stringify(e)).join('\n') || 'Aucun événement.'; } catch { return 'Stockage indisponible.'; } };
