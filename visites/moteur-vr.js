// Moteur VR pour téléphone glissé dans un casque à lentilles (type Cardboard).
// Volontairement sans WebXR : Chrome sur téléphone n'est pas fiable pour les sessions immersive-vr.
// Unités : mètres. Repère three.js : x droite, y haut, -z devant.
import * as THREE from 'three';
import { journal } from './journal.js';

const RAD = Math.PI / 180;
const borne = (v, a, b) => Math.min(b, Math.max(a, v));

export async function chargerReglages() {
  const base = await fetch('./reglages.json', { cache: 'no-store' }).then(r => r.json());
  let perso = {};
  try { perso = JSON.parse(localStorage.getItem('reglages-vr') || '{}'); } catch { /* stockage indisponible */ }
  return { ...base, ...perso };
}

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
varying vec2 vUv;
uniform sampler2D image;
uniform vec4 zone;      // tangentes écran : gauche, droite, bas, haut
uniform vec4 champ;     // tangentes rendues : gauche, droite, bas, haut
uniform vec2 k;
uniform float noir;
uniform float tunnel;
uniform vec2 pas;         // un pixel de l'image, pour l'accentuation
uniform float accent;
void main(){
  vec2 p = vec2(mix(zone.x, zone.y, vUv.x), mix(zone.z, zone.w, vUv.y));
  float r2 = dot(p, p);
  vec2 q = p * (1.0 + k.x * r2 + k.y * r2 * r2);
  vec2 uv = vec2((q.x - champ.x) / (champ.y - champ.x), (q.y - champ.z) / (champ.w - champ.z));
  vec3 c = vec3(0.0);
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    c = texture2D(image, uv).rgb;
    if (accent > 0.0) {
      vec3 v = texture2D(image, uv + vec2(pas.x, 0.0)).rgb + texture2D(image, uv - vec2(pas.x, 0.0)).rgb + texture2D(image, uv + vec2(0.0, pas.y)).rgb + texture2D(image, uv - vec2(0.0, pas.y)).rgb;
      c = clamp(c + (c - v * 0.25) * accent, 0.0, 1.0);
    }
    vec2 b = min(uv, 1.0 - uv);
    c *= smoothstep(0.0, 0.03, min(b.x, b.y));
  }
  c *= mix(1.0, 1.0 - smoothstep(0.45, 0.95, length(q)), tunnel);
  gl_FragColor = vec4(c * (1.0 - noir), 1.0);
  #include <colorspace_fragment>
}`;

export class MoteurVR {
  constructor(reglages) {
    this.reglages = reglages;
    this.vr = false;
    this.actif = false;
    this.renderer = new THREE.WebGLRenderer({ antialias: !matchMedia('(pointer: coarse)').matches, powerPreference: 'high-performance' });   // sur téléphone, le lissage se fait par œil : le doubler sature la mémoire
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 4));
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'vue';
    document.body.appendChild(this.canvas);
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); journal('erreur', { message: 'contexte graphique perdu (mémoire du téléphone)' }); if (this.actif) this.arreter('memoire'); });

    this.scene = new THREE.Scene();
    this.rig = new THREE.Group();                       // position au sol + orientation de départ
    this.tete = new THREE.Object3D();                   // tête : orientation donnée par le téléphone
    this.tete.position.y = 1.6;
    this.rig.add(this.tete);
    this.scene.add(this.rig);
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);   // aperçu à l'écran
    this.tete.add(this.camera);

    this.cibles = [];
    this.auChaqueImage = [];
    this.auxEntrees = [];
    this.vitesse = 0.6;                                 // m/s, marche lente
    this.rayonDeplacement = 0;                          // 0 = déplacement interdit
    this.origine = new THREE.Vector3();
    this.lacet = 0; this.tangage = 0;                   // souris
    this._qCapteur = new THREE.Quaternion(); this._capteur = false; this._tCapteur = 0; this._vitesseTete = new THREE.Vector3();
    this._recentrage = 0; this._doitRecentrer = true;
    this._touches = new Set(); this._boutons = new Map(); this._bouge = 0;
    this._noir = 0; this._tunnel = 0;
    this._economie = 0; this._periode = 17; this._periodes = []; this._battement = 0; this._mesures = this._ratees = 0; this._reposJusqua = 0;
    this._rayon = new THREE.Raycaster();
    this._horloge = new THREE.Clock();

    this._creerComposition();
    this._creerReticule();
    this._brancherEntrees();
    addEventListener('resize', () => this._dimensionner());
    this._dimensionner();
  }

  // ---------- Rendu stéréo ----------
  _creerComposition() {
    // Tous les téléphones n'acceptent pas le même niveau de qualité, et un refus donne un écran noir sans erreur.
    // 0 : lissage ; 1 : sans lissage ; 2 : couleurs simples ; 3 : rendu direct, sans correction des lentilles.
    const gl = this.renderer.getContext(), lissages = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.SRGB8_ALPHA8, gl.SAMPLES);
    this._niveau = lissages && Math.max(0, ...lissages) >= 4 ? 0 : 1;
    const options = this._qualite();
    this._yeux = [-1, 1].map(cote => ({
      cote,
      cible: new THREE.WebGLRenderTarget(16, 16, options),
      camera: new THREE.PerspectiveCamera(),
      zone: new THREE.Vector4(), champ: new THREE.Vector4(),
    }));
    this._materiau = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        image: { value: null }, zone: { value: new THREE.Vector4() }, champ: { value: new THREE.Vector4() },
        k: { value: new THREE.Vector2() }, noir: { value: 0 }, tunnel: { value: 0 }, pas: { value: new THREE.Vector2() }, accent: { value: 0 },
      },
    });
    this._scenePlan = new THREE.Scene();
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._materiau);
    plan.frustumCulled = false;
    this._scenePlan.add(plan);
    this._cameraPlan = new THREE.Camera();
  }

  _qualite() { return { colorSpace: this._niveau < 2 ? THREE.SRGBColorSpace : THREE.NoColorSpace, samples: this._niveau === 0 && !this._leger && this._economie < 2 ? 4 : 0 }; }

  _refaireCibles() { for (const o of this._yeux) { o.cible.dispose(); o.cible = new THREE.WebGLRenderTarget(16, 16, this._qualite()); } this._dimensionner(); }

  /** Cadence régulière avant tout : une image sur deux bien rythmée vaut mieux que 120 par seconde irrégulières.
      0 : tout ; 1 : 60 images/s sur un écran 120 Hz ; 2 et 3 : définition réduite. On ne remonte qu'au lancement suivant. */
  _rythmer(t) {
    const d = t - (this._tEcran ?? t); this._tEcran = t;
    if (d > 0 && d < 250) { const p = this._periodes; p.push(d); if (p.length > 40) p.shift(); if (p.length === 40) this._periode = Math.min(this._periode, [...p].sort((a, b) => a - b)[8]); }
    const saut = this._economie >= 1 && this._periode < 11 ? 2 : 1;
    if (++this._battement % saut) return false;
    const e = t - (this._tImage ?? t); this._tImage = t;
    if (this._transition || t < this._reposJusqua || !this.vr) { this._mesures = this._ratees = 0; return true; }
    this._mesures++; if (e > this._periode * saut * 1.4) this._ratees++;
    if (this._mesures >= 120) {
      this._partRatee = Math.round(this._ratees / this._mesures * 100);
      if (this._partRatee > 10 && this._economie < 3) {
        this._economie += this._economie === 0 && this._periode >= 11 ? 2 : 1; this._reposJusqua = t + 700;
        if (this._economie >= 2) this._refaireCibles();
        journal('rythme', { economie: this._economie, ratees: this._partRatee, ecranHz: Math.round(1000 / this._periode) });
      }
      this._mesures = this._ratees = 0;
    }
    return true;
  }

  /** Relit quelques points de l'image affichée. Le fond n'est jamais noir pur : si tout l'est, on baisse d'un niveau. */
  _controlerImage() {
    if (!this.vr || this._transition || this._noir > 0) return;
    const n = this._controle = (this._controle || 0) + 1; if (![3, 8, 15, 25, 40].includes(n)) return;
    const gl = this.renderer.getContext(), L = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4);
    // Spark laisse parfois un tampon de lecture branché : readPixels échouerait et rendrait un faux noir.
    const tampon = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    const lire = () => { let t = 0; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); for (const x of [.15, .25, .35]) for (const y of [.35, .5, .65]) { gl.readPixels(Math.round(x * L), Math.round(y * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t += px[0] + px[1] + px[2]; } gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tampon); return t; };
    let somme = lire();
    if (somme === 0) {
      // Panne, ou décor sombre / pas encore chargé ? Une mire blanche par le même chemin tranche.
      const vraie = this.scene; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0xffffff);
      try { this._rendre(); somme = lire(); } finally { this.scene = vraie; }
      this._rendre();
    }
    if (somme === 0 && this._niveau < 3) {
      this._niveau++;
      this._refaireCibles(); journal('image', { noire: true, nouveauNiveau: this._niveau });
    } else if (n === 40 && somme === 0) this._annoncer('La 3D ne s\'affiche pas sur ce téléphone.\nReviens en arrière et copie le diagnostic.');
    if (n === 40) journal('image', { noire: somme === 0, niveau: this._niveau, erreurGl: gl.getError() });
  }

  /** À rappeler après toute modification de this.reglages. */
  appliquerReglages() { this._dimensionner(); }

  _dimensionner() {
    const w = innerWidth, h = innerHeight, r = this.reglages;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();

    // Position physique de chaque pixel par rapport au centre de sa lentille, exprimée en tangente d'angle.
    const D = r.distanceEcranLentilleMm, demiL = r.largeurEcranMm / 2, demiH = r.hauteurEcranMm / 2;
    const max = Math.tan(r.champMaxDeg * RAD);
    const courbe = t => { const a = t * t; return t * (1 + r.k1 * a + r.k2 * a * a); };
    const pixelsParTangente = (w * this.renderer.getPixelRatio() / r.largeurEcranMm) * D * r.nettete * (this._leger ? 0.75 : 1) * [1, 1, 0.85, 0.7][this._economie];
    for (const o of this._yeux) {
      const centre = o.cote * r.ecartLentillesMm / 2;
      const g = ((o.cote < 0 ? -demiL : 0) - centre) / D, d = ((o.cote < 0 ? 0 : demiL) - centre) / D;
      const b = (-demiH - r.decalageVerticalMm) / D, t = (demiH - r.decalageVerticalMm) / D;
      o.zone.set(g, d, b, t);
      // Marge verticale/horizontale : la courbure élargit aussi les coins.
      const f = v => borne(courbe(v) * 1.08, -max, max);
      o.champ.set(f(g), f(d), f(b), f(t));
      o.cible.setSize(
        borne(Math.round((o.champ.y - o.champ.x) * pixelsParTangente), 64, 2048),
        borne(Math.round((o.champ.w - o.champ.z) * pixelsParTangente), 64, 2048));
    }
  }

  /** Nuages 3D : pas d'anticrénelage (inutile sur ce type de rendu) et définition réduite. */
  allegerRendu(oui) {
    if (oui === !!this._leger) return;
    this._leger = oui;
    for (const o of this._yeux) { o.cible.dispose(); o.cible.samples = this._qualite().samples; }
    this._dimensionner();
  }

  _rendre() {
    const R = this.renderer;
    if (!this.vr) {
      R.setRenderTarget(null); R.setScissorTest(false);
      R.setViewport(0, 0, innerWidth, innerHeight);
      R.render(this.scene, this.camera);
      this.canvas.style.opacity = String(1 - this._noir);
      return;
    }
    this.canvas.style.opacity = '1';
    this.scene.updateMatrixWorld();
    const u = this._materiau.uniforms, pres = this.camera.near, loin = this.camera.far;
    for (const o of this._yeux) {
      const direct = this._niveau === 3, c = o.camera, f = direct ? o.zone : o.champ;
      c.near = pres; c.far = loin;
      c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
      c.matrixWorld.copy(this.tete.matrixWorld)
        .multiply(new THREE.Matrix4().makeTranslation(o.cote * this.reglages.ecartYeuxMm / 2000, 0, 0));
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
      c.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      c.projectionMatrix.makePerspective(f.x * pres, f.y * pres, f.w * pres, f.z * pres, pres, loin);
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      if (direct) {
        const x = o.cote < 0 ? 0 : innerWidth / 2;
        R.setRenderTarget(null); R.setScissorTest(true); R.setViewport(x, 0, innerWidth / 2, innerHeight); R.setScissor(x, 0, innerWidth / 2, innerHeight);
      } else { R.setRenderTarget(o.cible); R.clear(); }
      R.render(this.scene, c);
    }
    if (this._niveau === 3) { R.setScissorTest(false); this.canvas.style.opacity = String(1 - this._noir); return; }
    R.setRenderTarget(null); R.setScissorTest(true);
    const demi = innerWidth / 2;
    for (const o of this._yeux) {
      const x = o.cote < 0 ? 0 : demi;
      R.setViewport(x, 0, demi, innerHeight); R.setScissor(x, 0, demi, innerHeight);
      u.image.value = o.cible.texture; u.zone.value.copy(o.zone); u.champ.value.copy(o.champ);
      u.k.value.set(this.reglages.k1, this.reglages.k2);
      u.pas.value.set(1 / o.cible.width, 1 / o.cible.height); u.accent.value = this._economie < 3 ? 0.3 : 0;
      u.noir.value = this._noir; u.tunnel.value = this._tunnel;
      R.render(this._scenePlan, this._cameraPlan);
    }
    R.setScissorTest(false);
  }

  // ---------- Démarrage ----------
  /** À appeler dans un clic : plein écran et verrou d'orientation l'exigent. */
  async demarrer({ vr = true } = {}) {
    this.vr = vr; this.actif = true; this._doitRecentrer = true; this._calage = vr ? {} : null; this._controle = 0;
    document.body.classList.add('en-scene'); this._annoncer('Démarrage…');
    this._images = this._temps = 0; this._ignorerJusqua = performance.now() + 900;
    // On dessine tout de suite. Sur certains téléphones, plein écran, bascule ou veille ne répondent jamais : les attendre laisse un écran noir.
    this._dimensionner(); this._horloge.getDelta();
    this._tEcran = this._tImage = undefined; this._reposJusqua = performance.now() + 3000;
    this.renderer.setAnimationLoop(t => {
      if (!this._rythmer(t)) return;
      try { this.etape(Math.min(this._horloge.getDelta(), 0.1)); if (this._message === 'Démarrage…' && this._images > 1) this._annoncer(''); }
      catch (e) {
        this.renderer.setAnimationLoop(null); this._annoncer('Erreur d\'affichage : ' + e.message + '\nReviens en arrière et copie le diagnostic.');
        journal('erreur', { message: 'image : ' + e.message, pile: String(e.stack).slice(0, 400) });
      }
    });
    if (vr) {
      const essayer = async (nom, f) => {
        const t = performance.now();
        const etat = await Promise.race([Promise.resolve().then(f).then(() => 'ok', e => 'refus : ' + e.name), new Promise(ok => setTimeout(ok, 1500, 'sans réponse'))]);
        if (etat !== 'ok') journal('systeme', { nom, etat, ms: Math.round(performance.now() - t) });
      };
      const pleinEcran = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });   // appelé dans le clic même
      await essayer('plein ecran', () => pleinEcran);
      await essayer('paysage', () => screen.orientation.lock('landscape-primary'));
      essayer('veille', async () => { this._veille = await navigator.wakeLock.request('screen'); });
      await new Promise(ok => setTimeout(ok, 300));
    }
    if (!this.actif) return;
    this._dimensionner(); this._controle = 0;
    journal('demarrage', {
      vr, niveau: this._niveau, puce: this._puce(), securise: isSecureContext, capteur: this._capteur, ecranCss: [screen.width, screen.height],
      fenetre: [innerWidth, innerHeight], dpr: devicePixelRatio, rendu: this._yeux[0].cible.width + 'x' + this._yeux[0].cible.height,
      navigateur: navigator.userAgent, reglages: this.reglages,
    });
    setTimeout(() => {
      if (this.vr && this.actif && !this._capteur) journal('erreur', { message: 'aucune donnée du gyroscope (page non sécurisée ou capteurs bloqués dans Chrome)' });
    }, 2500);
  }

  /** Texte par-dessus la 3D : un écran noir doit toujours dire pourquoi. */
  _annoncer(texte) {
    this._bandeau ||= document.body.appendChild(Object.assign(document.createElement('p'), { className: 'bandeau' }));
    this._message = texte; this._bandeau.textContent = texte; this._bandeau.hidden = !texte;
  }

  _puce() { try { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER); } catch { return '?'; } }

  arreter(raison) {
    this.actif = false; this.renderer.setAnimationLoop(null);
    document.body.classList.remove('en-scene'); this._annoncer('');
    this._veille?.release().catch(() => {}); this._veille = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    this.auArret?.(raison);
  }

  /** Une image. Exposé pour les tests automatiques. */
  etape(dt) {
    this._orienter(dt); this._lireManette(); this._deplacer(dt);
    this.scene.updateMatrixWorld();
    for (const f of this.auChaqueImage) f(dt);
    this._viser(dt);
    this._rendre(); this._controlerImage();
    this._images = (this._images || 0) + 1; this._temps = (this._temps || 0) + dt;
    if (this._temps > 10) { journal('fluidite', { imagesParSeconde: Math.round(this._images / this._temps), ecranHz: Math.round(1000 / this._periode), ratees: this._partRatee, economie: this._economie, rendu: this._yeux[0].cible.width }); this._images = this._temps = 0; }
  }

  // ---------- Tête ----------
  /** Le capteur parle 60 fois par seconde, l'écran jusqu'à 120, et l'image met un instant à s'afficher.
      On prolonge le mouvement en cours jusqu'à ce moment, puis on rejoint en douceur la mesure suivante. */
  _anticiper(dt) {
    const t = performance.now(), age = t - this._tCapteur, w = this._vitesseTete, v = w.length();
    const calme = borne((v - 0.02) / 0.08, 0, 1);                // tête immobile : aucune anticipation, donc aucun tremblement
    const tourner = (q, duree) => { const a = v * calme * duree; return a > 1e-6 ? q.multiply(new THREE.Quaternion().setFromAxisAngle(w.clone().divideScalar(v), a)) : q; };
    const cible = tourner(this._qCapteur.clone(), Math.min(age + 18, 50) / 1000);
    if (!this._qLisse || age > 120 || this._qLisse.angleTo(cible) > 0.35) this._qLisse = cible;
    else tourner(this._qLisse, dt).slerp(cible, 1 - Math.exp(-dt * 30));
    return this._qLisse;
  }
  _orienter(dt = 0) {
    if (this.vr && this._capteur) {
      const qTete = this._anticiper(dt);
      // On démarre téléphone en main, souvent penché : « devant » suit la personne jusqu'à ce que le casque soit
      // droit depuis 1,2 seconde. Sans exiger l'immobilité : sinon, qui regarde partout voit un décor collé à son nez.
      if (this._calage) {
        const a = new THREE.Vector3(0, 0, -1).applyQuaternion(this._qCapteur), c = new THREE.Vector3(1, 0, 0).applyQuaternion(this._qCapteur), t = performance.now(), k = this._calage;
        k.debut ??= t; if (Math.abs(a.y) > 0.42 || Math.abs(c.y) > 0.35) k.depuis = null; else k.depuis ??= t;
        if (Math.abs(a.y) < 0.9) this._doitRecentrer = true;
        if (k.depuis && t - k.depuis > 1200 || t - k.debut > 12000) { this._calage = null; journal('calage', { ms: Math.round(t - k.debut) }); }
      }
      if (this._doitRecentrer) {
        const avant = new THREE.Vector3(0, 0, -1).applyQuaternion(this._qCapteur);
        this._recentrage = Math.atan2(-avant.x, -avant.z); this._doitRecentrer = false;
      }
      this.tete.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this._recentrage).multiply(qTete);
    } else {
      this.tete.quaternion.setFromEuler(new THREE.Euler(this.tangage, this.lacet, 0, 'YXZ'));
    }
  }
  /** Ce que la personne regarde devient « devant ». */
  recentrer() { this._doitRecentrer = true; this.lacet = 0; this.tangage = 0; }

  /** Place la personne : position au sol, cap en degrés (0 = -z, positif vers la droite), hauteur des yeux. */
  placer(position = [0, 0, 0], cap = 0, hauteurYeux = 1.6) {
    this.rig.position.set(...position); this.origine.copy(this.rig.position);
    this.rig.rotation.y = -cap * RAD; this.tete.position.y = hauteurYeux;
  }

  // ---------- Entrées : écran (bouton du casque), clavier/télécommande, manette ----------
  _brancherEntrees() {
    addEventListener('deviceorientation', e => {
      if (e.beta === null || e.gamma === null) return;
      const angle = (screen.orientation?.angle ?? 0) * RAD;
      const avant = this._qCapteur.clone(), t = performance.now(), ecart = t - this._tCapteur;
      this._qCapteur.setFromEuler(new THREE.Euler(e.beta * RAD, (e.alpha || 0) * RAD, -e.gamma * RAD, 'YXZ'))
        .multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2))
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -angle));
      // Vitesse de rotation, dans le repère de la tête. Après un trou de mesure, on repart de zéro.
      if (ecart > 100 || !this._capteur) this._vitesseTete.set(0, 0, 0);
      else if (ecart > 3) {
        const d = avant.invert().multiply(this._qCapteur); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
        const sin = Math.hypot(d.x, d.y, d.z), a = 2 * Math.atan2(sin, d.w), k = sin > 1e-7 ? a / sin / (borne(ecart, 10, 40) / 1000) : 0;
        this._vitesseTete.lerp(new THREE.Vector3(d.x * k, d.y * k, d.z * k), 0.5);
      }
      if (ecart > 3 || !this._capteur) this._tCapteur = t;
      this._capteur = true;
    });
    const c = this.canvas; let glisse = null;
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      glisse = { x: e.clientX, y: e.clientY, total: 0 };
      if (this.vr) this._appui('ecran', true);
    });
    addEventListener('pointermove', e => {
      if (!glisse || this.vr) return;
      const dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
      glisse.total += Math.abs(dx) + Math.abs(dy); glisse.x = e.clientX; glisse.y = e.clientY;
      this.lacet += dx * 0.003; this.tangage = borne(this.tangage + dy * 0.003, -1.5, 1.5);
    });
    const relache = () => {
      if (!glisse) return;
      if (this.vr) this._appui('ecran', false);
      else if (glisse.total < 6) { this._appui('ecran', true); this._appui('ecran', false); }
      glisse = null;
    };
    addEventListener('pointerup', relache); addEventListener('pointercancel', relache);

    const deplacement = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
    addEventListener('keydown', e => {
      if (!this.actif) return;
      this._signaler('clavier', e.code || e.key);
      if (deplacement.includes(e.code)) { this._touches.add(e.code); e.preventDefault(); return; }
      if (e.code === 'Escape') { if (!document.fullscreenElement) this.arreter(); return; }
      if (e.repeat || e.key === 'Unidentified') return;
      if (['Enter', 'Space', 'NumpadEnter'].includes(e.code) || (!e.code && e.key !== 'GoBack')) { this._appui('clavier', true); e.preventDefault(); }
    });
    addEventListener('keyup', e => { this._touches.delete(e.code); this._appui('clavier', false); });
    addEventListener('blur', () => this._touches.clear());
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && this.vr && this.actif) this.arreter();
    });
    document.addEventListener('visibilitychange', async () => {
      if (!document.hidden && this.vr && this.actif) try { this._veille = await navigator.wakeLock.request('screen'); } catch { /* */ }
    });
  }

  _lireManette() {
    this._axeX = this._axeY = 0;
    for (const m of navigator.getGamepads?.() || []) {
      if (!m) continue;
      const [x = 0, y = 0] = m.axes;
      if (Math.hypot(x, y) > 0.25) { this._axeX = x; this._axeY = y; this._signaler('manette', 'joystick'); }
      m.buttons.forEach((b, i) => {
        if (i >= 12 && i <= 15) { if (b.pressed) { if (i === 12) this._axeY = -1; if (i === 13) this._axeY = 1; if (i === 14) this._axeX = -1; if (i === 15) this._axeX = 1; } return; }
        const cle = `manette${m.index}-${i}`;
        if (b.pressed !== !!this._boutons.get(cle)?.enfonce) this._appui(cle, b.pressed, `bouton ${i}`);
      });
    }
    const t = n => this._touches.has(n);
    if (t('ArrowUp') || t('KeyW')) this._axeY = -1; if (t('ArrowDown') || t('KeyS')) this._axeY = 1;
    if (t('ArrowLeft') || t('KeyA')) this._axeX = -1; if (t('ArrowRight') || t('KeyD')) this._axeX = 1;
  }

  _signaler(source, detail) {
    const cle = source + detail;
    if (cle !== this._derniereEntree) { this._derniereEntree = cle; journal('entree', { source, detail }); }
    for (const f of this.auxEntrees) f(source, detail);
  }

  // Appui bref = valider ce qui est visé. Appui de plus d'une seconde = recentrer la vue.
  _appui(cle, enfonce, detail = cle) {
    const b = this._boutons.get(cle) || {}; this._boutons.set(cle, b);
    if (enfonce === !!b.enfonce) return;
    b.enfonce = enfonce;
    if (!this.actif || performance.now() < (this._ignorerJusqua || 0)) { b.debut = null; return; }
    if (enfonce) { b.debut = performance.now(); this._signaler(cle.split(/[\d-]/)[0], detail); return; }
    if (b.debut == null) return;
    if (performance.now() - b.debut > 1000) this.recentrer(); else this.valider();
    b.debut = null;
  }

  // ---------- Déplacement ----------
  _deplacer(dt) {
    const x = this._axeX || 0, y = this._axeY || 0;
    const bouge = this.rayonDeplacement > 0 && Math.hypot(x, y) > 0.25 && !this._transition;
    this._tunnel += ((bouge ? 1 : 0) - this._tunnel) * Math.min(1, dt * 6);   // réduit la nausée
    if (!bouge) return;
    const v = new THREE.Vector3(x, 0, y).applyQuaternion(this.tete.getWorldQuaternion(new THREE.Quaternion()));
    v.y = 0; if (v.lengthSq() < 1e-4) return;
    this.rig.position.addScaledVector(v.normalize(), this.vitesse * dt * Math.min(1, Math.hypot(x, y)));
    const e = this.rig.position.clone().sub(this.origine); e.y = 0;
    if (e.length() > this.rayonDeplacement) { e.setLength(this.rayonDeplacement); this.rig.position.x = this.origine.x + e.x; this.rig.position.z = this.origine.z + e.z; }
  }

  /** Passe au noir, exécute, revient. Un changement de lieu sans fondu donne la nausée. */
  async fondu(action) {
    if (this._transition) return;
    this._transition = true;
    try {
      await this._animerNoir(1); await action(); await this._animerNoir(0);
    } finally { this._noir = 0; this._transition = false; }
  }
  _animerNoir(but, duree = 280) {
    const depart = this._noir, t0 = performance.now();
    return new Promise(ok => {
      const pas = () => {
        const a = Math.min(1, (performance.now() - t0) / duree); this._noir = depart + (but - depart) * a;
        a < 1 ? setTimeout(pas, 16) : ok();
      }; pas();
    });
  }

  // ---------- Regard ----------
  _creerReticule() {
    this._reticule = new THREE.Group();
    const m = (couleur, opacite) => new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthTest: false, depthWrite: false, toneMapped: false });
    this._point = new THREE.Mesh(new THREE.CircleGeometry(0.0045, 24), m(0xffffff, 0.95));
    const contour = new THREE.Mesh(new THREE.RingGeometry(0.0045, 0.0065, 24), m(0x000000, 0.5));
    this._arc = new THREE.Mesh(new THREE.BufferGeometry(), m(0xffc857, 1));
    this._arcs = Array.from({ length: 33 }, (_, i) => new THREE.RingGeometry(0.014, 0.019, 40, 1, Math.PI / 2, -Math.PI * 2 * Math.max(i, 0.01) / 32));
    this._arc.material.side = THREE.DoubleSide;
    this._reticule.add(contour, this._point, this._arc);
    this._reticule.traverse(o => { o.renderOrder = 1000; });
    this.tete.add(this._reticule);
  }

  /** Rend un objet activable. options : action(), delai (s de regard, 0 = bouton seulement), survol(bool). */
  ajouterCible(objet, options) { const c = { objet, delai: 1.6, ...options }; this.cibles.push(c); return c; }
  viderCibles() { this.cibles.length = 0; this._visee = null; this._attente = 0; }

  _viser(dt) {
    const o = this.tete.getWorldPosition(new THREE.Vector3());
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.tete.getWorldQuaternion(new THREE.Quaternion()));
    this._rayon.set(o, d);
    const touche = this._rayon.intersectObjects(this.cibles.map(c => c.objet), true)[0];
    let c = null;
    if (touche && !this._transition) c = this.cibles.find(k => { let p = touche.object; while (p) { if (p === k.objet) return true; p = p.parent; } return false; });
    if (c !== this._visee) { this._visee?.survol?.(false); c?.survol?.(true); this._visee = c; this._attente = 0; this._consomme = false; }
    const distance = c ? touche.distance : 2;            // à la distance visée : évite de voir double
    this._reticule.position.set(0, 0, -distance); this._reticule.scale.setScalar(distance);
    let part = 0;
    if (c && c.delai && !this._consomme) { this._attente += dt; part = Math.min(1, this._attente / c.delai); }
    this._arc.visible = part > 0.05; this._arc.geometry = this._arcs[Math.round(part * 32)];
    if (part >= 1) this.valider();
  }
  valider() {
    if (!this._visee || this._transition || this._consomme) return;
    this._consomme = true;                               // il faut quitter la cible des yeux pour la réactiver
    this._visee.action();
  }
}

/** Panneau de texte lisible dans le casque. taille = hauteur de ligne en mètres (0,05 m minimum à 1,5 m). */
export function etiquette(texte, { taille = 0.09, fond = 'rgba(18,24,31,.86)', couleur = '#fff', largeurMax = 900 } = {}) {
  const px = 64, marge = 36, cv = document.createElement('canvas'), g = cv.getContext('2d');
  const police = `600 ${px}px system-ui, sans-serif`; g.font = police;
  const lignes = [];
  for (const bloc of String(texte).split('\n')) {
    let l = '';
    for (const mot of bloc.split(' ')) { const e = l ? l + ' ' + mot : mot; if (l && g.measureText(e).width > largeurMax) { lignes.push(l); l = mot; } else l = e; }
    lignes.push(l);
  }
  cv.width = Math.ceil(Math.max(...lignes.map(l => g.measureText(l).width)) + marge * 2);
  cv.height = Math.ceil(lignes.length * px * 1.25 + marge);
  g.font = police; g.fillStyle = fond; g.beginPath(); g.roundRect(0, 0, cv.width, cv.height, 34); g.fill();
  g.fillStyle = couleur; g.textAlign = 'center'; g.textBaseline = 'middle';
  lignes.forEach((l, i) => g.fillText(l, cv.width / 2, marge / 2 + px * 1.25 * (i + 0.5)));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const e = taille / (px * 1.25);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(cv.width * e, cv.height * e),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  m.renderOrder = 900; return m;
}

/** Libère la mémoire graphique d'un groupe retiré : indispensable sur téléphone. */
export function liberer(objet) {
  objet.removeFromParent();
  objet.traverse(o => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose?.(); }
    if (o.estNuage3D) o.dispose?.();
  });
}

/** Point sur la sphère du regard : cap (0 = devant, + = droite) et élévation en degrés. */
export function versPosition(cap, elevation, distance, hauteurYeux = 1.6) {
  const c = cap * RAD, e = elevation * RAD;
  return new THREE.Vector3(Math.sin(c) * Math.cos(e) * distance, hauteurYeux + Math.sin(e) * distance, -Math.cos(c) * Math.cos(e) * distance);
}
export { THREE, RAD, journal };
