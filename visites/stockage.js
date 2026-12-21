// Visites gardées dans le navigateur (IndexedDB) : les photos ne quittent jamais l'appareil.
const ouvrir = () => new Promise((ok, ko) => {
  const r = indexedDB.open('visites-vr', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('visites', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function faire(mode, action) {
  const b = await ouvrir();
  return new Promise((ok, ko) => { const t = b.transaction('visites', mode), r = action(t.objectStore('visites')); t.oncomplete = () => { b.close(); ok(r.result); }; t.onerror = t.onabort = () => { b.close(); ko(t.error); }; });
}
export const lister = async () => (await faire('readonly', s => s.getAll())).sort((a, b) => b.date - a.date);
export const lire = id => faire('readonly', s => s.get(id));
export const supprimer = id => faire('readwrite', s => s.delete(id));
export async function enregistrer(v) { navigator.storage?.persist?.().catch(() => {}); return faire('readwrite', s => s.put(v)); }
