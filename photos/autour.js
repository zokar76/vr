// Prolonge une photo tout autour de la personne : plus de bord net, donc plus d'impression d'écran géant.
// Rien n'est inventé : les bords sont continués en miroir, de plus en plus flous. La photo elle-même n'est pas modifiée.
import * as THREE from 'three';
const borne = (v, a, b) => Math.min(b, Math.max(a, v)), lisse = (a, b, x) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Photo d'annonce trop petite pour le casque : agrandie proprement, puis contours légèrement raffermis. */
export function affiner(t) {
  const i = t.image, L = i.naturalWidth || i.width, H = i.naturalHeight || i.height; t.userData.largeur = L;
  if (L >= 1600) return t;
  const e = Math.min(2, 2048 / L, 2048 / H), l = Math.round(L * e), h = Math.round(H * e), cv = document.createElement('canvas'); cv.width = l; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, l, h);
  const im = g.getImageData(0, 0, l, h), d = im.data, n = l * h, y = new Float32Array(n), f = new Float32Array(n);
  for (let k = 0; k < n; k++) y[k] = .3 * d[k * 4] + .59 * d[k * 4 + 1] + .11 * d[k * 4 + 2];
  for (let b = 0; b < h; b++) for (let a = 0, o = b * l; a < l; a++) f[o + a] = (y[o + Math.max(0, a - 2)] + y[o + Math.max(0, a - 1)] + y[o + a] + y[o + Math.min(l - 1, a + 1)] + y[o + Math.min(l - 1, a + 2)]) / 5;
  for (let b = 0; b < h; b++) {
    const o = b * l, A = Math.max(0, b - 2) * l, B = Math.max(0, b - 1) * l, C = Math.min(h - 1, b + 1) * l, D = Math.min(h - 1, b + 2) * l;
    for (let a = 0; a < l; a++) {
      const ecart = y[o + a] - (f[A + a] + f[B + a] + f[o + a] + f[C + a] + f[D + a]) / 5;
      const plus = borne((Math.abs(ecart) < 1.5 ? 0 : ecart) * .6, -22, 22), k = (o + a) * 4;      // le bruit JPEG n'est pas accentué
      d[k] += plus; d[k + 1] += plus; d[k + 2] += plus;
    }
  }
  g.putImageData(im, 0, 0);
  const r = new THREE.CanvasTexture(cv); r.colorSpace = THREE.SRGBColorSpace; r.anisotropy = 8; r.userData.largeur = L; t.dispose(); return r;
}

/** Bords de la photo en fondu, pour qu'elle se perde dans son prolongement. */
export function fondreBords(g, marge = .07, cotes = true) {
  const uv = g.attributes.uv, c = new Float32Array(uv.count * 4).fill(1);
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); c[i * 4 + 3] = (cotes ? lisse(0, marge, Math.min(u, 1 - u)) : 1) * lisse(0, marge, Math.min(v, 1 - v)); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g;
}

const FRAG = `
varying vec2 vUv; uniform sampler2D photo; uniform vec2 demi; uniform float cote;   // demi : tangentes des demi-angles de la photo
const float PI = 3.14159265;
vec2 miroir(vec2 p){ return 1.0 - abs(mod(p, 2.0) - 1.0); }
vec3 vers(float az, float el, vec2 graine){
  float A = atan(demi.x), a = abs(az), ac = min(a, A);
  float u = a <= A ? tan(a) / demi.x : 1.0 + (a - A) * (1.0 + demi.x * demi.x) / demi.x * 0.6;
  float T = demi.y * cos(ac), E = atan(T), e = abs(el);
  float v = e <= E ? tan(e) / T : 1.0 + (e - E) * (1.0 + T * T) / T * 0.6;
  float loin = length(vec2(max(0.0, a - A), max(0.0, e - E)));
  vec2 p = 0.5 + 0.5 * vec2(sign(az) * u, sign(el) * v);
  float r = 0.004 * step(0.0001, loin) + min(0.30, loin * 0.30), lod = max(0.0, log2(max(1.0, r * cote / 3.2)));
  vec3 s = vec3(0.0);
  for (int i = 0; i < 40; i++) {
    float k = float(i), q = sqrt((k + 0.5) / 40.0), t = k * 2.399963 + graine.x;
    s += textureLod(photo, miroir(p + r * q * vec2(cos(t), sin(t))), lod).rgb;
  }
  return s / 40.0 * mix(1.0, 0.72, smoothstep(0.1, 1.6, loin));
}
void main(){
  float az = (vUv.x - 0.5) * 2.0 * PI, el = (vUv.y - 0.5) * PI;
  vec3 c = vers(az, el, vec2(0.0));
  float dos = smoothstep(PI - 0.9, PI, abs(az)) * 0.5;                              // les deux côtés se rejoignent derrière sans couture
  if (dos > 0.0) c = mix(c, vers(az - sign(az) * 2.0 * PI, el, vec2(0.0)), dos);
  float pole = smoothstep(0.75, 1.4, abs(el));
  if (pole > 0.0) c = mix(c, textureLod(photo, vec2(0.5, el > 0.0 ? 0.88 : 0.12), log2(cote) - 1.6).rgb * 0.75, pole);
  gl_FragColor = vec4(c, 1.0);
}`;

function peindre(renderer, texture, tx, ty) {
  const cible = new THREE.WebGLRenderTarget(2048, 1024, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  cible.texture.wrapS = THREE.RepeatWrapping; cible.texture.anisotropy = 4;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { photo: { value: texture }, demi: { value: new THREE.Vector2(tx, ty) }, cote: { value: Math.max(texture.image.width, texture.image.height) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG });
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), scene = new THREE.Scene(); plan.frustumCulled = false; scene.add(plan);
  const avant = renderer.getRenderTarget(), decoupe = renderer.getScissorTest();
  renderer.setScissorTest(false); renderer.setRenderTarget(cible); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(avant); renderer.setScissorTest(decoupe);
  plan.geometry.dispose(); m.dispose(); return cible;
}

/** Enveloppe complète autour de la personne. Hors de la photo, elle prend la forme d'une pièce (sol, plafond, murs) déduite des
    distances relevées au bord de l'image : quand la tête bouge, le décor tourne et glisse comme un vrai lieu. */
export function entourer(renderer, texture, { champ, ratio, profondeur, hauteurYeux = 1.6 }) {
  const tx = Math.tan(champ * Math.PI / 360), ty = tx / ratio, cible = peindre(renderer, texture, tx, ty);
  const mediane = f => { const l = Array.from({ length: 41 }, (_, i) => f(i / 40)).sort((a, b) => a - b); return l[20]; };
  const gauche = borne(mediane(v => tx * profondeur(0, v)), .9, 60), droite = borne(mediane(v => tx * profondeur(1, v)), .9, 60);
  const sol = borne(mediane(u => ty * profondeur(u, 0)), .8, hauteurYeux + .1), plafond = borne(mediane(u => ty * profondeur(u, 1)), .8, 60);
  const dos = borne((gauche + droite) / 2, 1.8, 40), devant = mediane(u => profondeur(u, .5)) * 1.05;
  const g = new THREE.SphereGeometry(1, 160, 80), p = g.attributes.position, uv = g.attributes.uv, A = Math.atan(tx);
  for (let i = 0; i < p.count; i++) {
    const az = (uv.getX(i) - .5) * 2 * Math.PI, el = (uv.getY(i) - .5) * Math.PI, x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
    const ac = borne(az, -A, A), T = ty * Math.cos(ac), E = Math.atan(T), ec = borne(el, -E, E), hors = Math.hypot(az - ac, el - ec);
    const u = borne((Math.tan(ac) / tx + 1) / 2, 0, 1), v = borne((Math.tan(ec) / T + 1) / 2, 0, 1), dansPhoto = profondeur(u, v) / (Math.cos(ac) * Math.cos(ec));
    const boite = Math.min(x < 0 ? gauche / -x : droite / Math.max(x, 1e-6), y < 0 ? sol / -y : plafond / Math.max(y, 1e-6), z < 0 ? dos / -z : devant / Math.max(z, 1e-6));
    const r = Math.max(.7, dansPhoto * 1.02 + (borne(boite, .8, 60) - dansPhoto * 1.02) * lisse(0, .45, hors));
    p.setXYZ(i, x * r, y * r, -z * r);
  }
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: cible.texture, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false }));
  m.renderOrder = -10; m.material.addEventListener('dispose', () => cible.dispose()); return m;
}
