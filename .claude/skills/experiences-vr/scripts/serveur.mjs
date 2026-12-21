#!/usr/bin/env node
// Sert un projet VR en local, reçoit le journal et les réglages du téléphone.
// Usage : node serveur.mjs <dossier-du-projet> [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const racine = fs.realpathSync(path.resolve(process.argv[2] || '.')), port = Number(process.argv[3] || 8080);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary' };
const limites = { ecartLentillesMm: [50, 80], k1: [0, 1], k2: [0, 1], distanceEcranLentilleMm: [30, 70] };
const lire = req => new Promise((ok, ko) => { let c = ''; req.on('data', d => { c += d; if (c.length > 8192) { ko(new Error('trop long')); req.destroy(); } }); req.on('end', () => ok(c)); req.on('error', ko); });
http.createServer(async (req, res) => {
  const fin = (code, texte = '') => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(texte); };
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'POST' && url === '/journal') {
      const e = JSON.parse(await lire(req)), fichier = path.join(racine, 'journal.txt');
      if (!fs.existsSync(fichier) || fs.statSync(fichier).size < 2e6) fs.appendFileSync(fichier, `${new Date().toISOString()} ${JSON.stringify(e)}\n`);
      return fin(204);
    }
    if (req.method === 'POST' && url === '/reglages') {
      const recu = JSON.parse(await lire(req)), fichier = path.join(racine, 'reglages.json'), r = JSON.parse(fs.readFileSync(fichier, 'utf8'));
      for (const [k, [a, b]] of Object.entries(limites)) if (Number.isFinite(recu[k]) && recu[k] >= a && recu[k] <= b) r[k] = recu[k];
      fs.writeFileSync(fichier, JSON.stringify(r, null, 2) + '\n'); return fin(204);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return fin(405);
    let f = path.join(racine, url); if (url.endsWith('/')) f = path.join(f, 'index.html');
    const cache = url.split('/').some(p => p.startsWith('.')) || url === '/journal.txt';
    if (cache || !fs.existsSync(f) || !fs.statSync(f).isFile()) return fin(404, 'introuvable');
    if (!fs.realpathSync(f).startsWith(racine + path.sep)) return fin(404, 'introuvable');
    res.writeHead(200, { 'Content-Type': types[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': fs.statSync(f).size, 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
  } catch (e) { if (!res.headersSent) fin(400, 'requête invalide'); }
}).listen(port, '127.0.0.1', () => console.log(`Projet servi sur http://localhost:${port}`));
