// 3D-Fahrt: Firmenfotos zerfallen in Kacheln, die Kamera fliegt hindurch, am Ende bilden sie ein Haus.
import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const wurzel = document.documentElement;
const leinwand = document.getElementById('szene');
const buehne = document.getElementById('buehne');
const schild = document.getElementById('schild');
const akte = [...document.querySelectorAll('.akt')];
const boden = document.querySelector('.boden');
const wege = [...document.querySelectorAll('#wegweiser a')];
// Umrisse des ZMarket-Zeichens, Breite = 1
const ZMARKET = [[[0.003,0.407],[-0.11,0.237],[-0.081,0.194],[0.001,0.323],[0.08,0.194],[0.109,0.236]],[[0.001,0.222],[-0.084,0.088],[-0.045,0.088],[0.001,0.152],[0.048,0.088],[0.085,0.088]],[[-0.13,0.193],[-0.226,0.052],[-0.198,0.009],[-0.105,0.151]],[[0.13,0.193],[0.105,0.152],[0.198,0.009],[0.221,0.053]],[[-0.245,0.007],[-0.484,-0.37],[-0.116,-0.37],[-0.155,-0.319],[-0.4,-0.318],[-0.221,-0.034]],[[-0.19,-0.081],[-0.311,-0.266],[-0.262,-0.266],[-0.166,-0.118]],[[0.245,0.007],[0.222,-0.03],[0.432,-0.369],[0.483,-0.369]],[[0.189,-0.082],[0.166,-0.118],[0.293,-0.318],[0.154,-0.318],[0.113,-0.369],[0.374,-0.369]],[[-0.128,0.049],[-0.168,-0.007],[0.043,-0.005],[-0.17,-0.261],[0.127,-0.261],[0.164,-0.205],[-0.05,-0.204],[0.156,0.048]],[[0.0,-0.407],[-0.098,-0.291],[-0.05,-0.291],[0.0,-0.346],[0.05,-0.291],[0.099,-0.291]]];
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

let renderer;
try { renderer = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: 'high-performance' }); }
catch { /* Ohne WebGL zeigt die Seite die Fotos als ruhende Hintergründe. */ }
if (renderer) start(await fetch('glyphen.json').then(r => r.json()).catch(() => ({})));

function start(glyphen) {
  wurzel.classList.add('dreid');
  const { sin, cos, PI, min, max, abs } = Math;
  const klemm = (v, a = 0, b = 1) => min(b, max(a, v));
  const weich = v => { v = klemm(v); return v * v * v * (v * (v * 6 - 15) + 10); };
  const misch = (a, b, t) => a + (b - a) * t;
  const stil = getComputedStyle(wurzel);
  const farbe = n => new T.Color(stil.getPropertyValue(n).trim());

  const szene = new T.Scene();
  {
    // Eigenes Fotostudio für die Spiegelungen: dunkler Raum mit Lichtleisten
    const st = new T.Scene(); st.background = farbe('--schein').multiplyScalar(.35);
    const leiste = (b, h, x, y, z, k) => { const m = new T.Mesh(new T.PlaneGeometry(b, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 1.04), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
    leiste(16, 2.2, 0, 7, 5, 9); leiste(20, 1.1, 0, 2.6, 10, 4.5); leiste(20, .5, 0, -.6, 10, 2.2); leiste(2, 12, -9, 1, 2, 7); leiste(1, 12, 9, 1, 3, 9); leiste(14, 1, 0, -7, 5, 1.6);
    szene.environment = new T.PMREMGenerator(renderer).fromScene(st, .012).texture;
  }
  const kamera = new T.PerspectiveCamera(34, 1, .1, 260);
  const licht = new T.DirectionalLight('#fff', 2.2); licht.position.set(-6, 9, 10); szene.add(licht, new T.AmbientLight('#fff', .35));

  // Die Fahrt beginnt sofort, Fotos erscheinen, sobald sie geladen sind
  const lader = new T.TextureLoader();
  const bildDatei = (pfad, u, danach) => lader.load(pfad, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = min(8, renderer.capabilities.getMaxAnisotropy()); u.value = t; danach?.(t); });
  const leer = new T.DataTexture(new Uint8Array([26, 28, 34, 255]), 1, 1); leer.colorSpace = T.SRGBColorSpace; leer.needsUpdate = true;

  const rauschen = `
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float rausch(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`;

  // ---------- Hintergrund: der unscharfe Raum der jeweiligen Firma ----------
  const grund = {
    uA: { value: leer }, uB: { value: leer }, uFa: { value: 0 }, uFb: { value: 0 }, uT: { value: 0 }, uZeit: { value: 0 },
    uGrund: { value: farbe('--grund') }, uSchein: { value: farbe('--schein') }, uSeite: { value: 1 }, uMaus: { value: new T.Vector2() },
  };
  const wand = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: grund, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `varying vec2 v; uniform sampler2D uA, uB; uniform float uFa, uFb, uT, uZeit, uSeite; uniform vec3 uGrund, uSchein; uniform vec2 uMaus; ${rauschen}
      vec3 eigen(){ float d = length((v - vec2(mix(.5, .68, uSeite) + uMaus.x * .03, .56)) * vec2(1.25, 1.)); return mix(uSchein, uGrund, smoothstep(0., .82, d + rausch(v * 3. + uZeit * .05) * .1)); }
      void main(){
        vec2 u = (v - .5) * .86 + .5 + uMaus * .015;
        vec3 a = mix(eigen(), texture2D(uA, u).rgb * .5, uFa), b = mix(eigen(), texture2D(uB, u).rgb * .5, uFb);
        float w = smoothstep(0., .35, uT * 1.5 - .1 - rausch(v * 2.6 + 4.) * .75 - (1. - v.x) * .3);
        vec3 c = mix(a, b, clamp(w, 0., 1.));
        // Ruhige, dunkle Seite für den Text
        float foto = mix(uFa, uFb, clamp(w, 0., 1.));
        float t = mix(smoothstep(.62, .0, v.y), smoothstep(.72, .05, uSeite < 0. ? 1. - v.x : v.x), abs(uSeite));
        c *= 1. - foto * t * .72;
        c += (h21(gl_FragCoord.xy) - .5) / 180.;
        gl_FragColor = vec4(max(c, 0.), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  wand.frustumCulled = false; wand.renderOrder = -10; szene.add(wand);

  // ---------- Lichtstaub: schwebt im Stand, wird im Flug zu Strichen ----------
  const staub = { uKamera: { value: new T.Vector3() }, uZug: { value: new T.Vector3() }, uT: { value: 0 } };
  const flimmer = (() => {
    const N = innerWidth > 800 ? 420 : 200, saat = new Float32Array(N * 6), spitze = new Float32Array(N * 2);
    for (let n = 0; n < N; n++) { for (let k = 0; k < 3; k++) saat[n * 6 + k] = saat[n * 6 + 3 + k] = Math.random(); spitze[n * 2 + 1] = 1; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(saat, 3)); g.setAttribute('aSpitze', new T.BufferAttribute(spitze, 1));
    const m = new T.LineSegments(g, new T.ShaderMaterial({ uniforms: staub, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute float aSpitze; uniform vec3 uKamera, uZug; uniform float uT; varying float vA;
        void main(){ vec3 feld = vec3(26., 15., 34.), p = position * feld + vec3(sin(uT * .2 + position.y * 20.), uT * .12, cos(uT * .17 + position.x * 20.)) * .5;
          p = uKamera + mod(p - uKamera, feld) - feld * .5;
          float tiefe = distance(p, uKamera), tempo = min(length(uZug), 1.);
          vA = smoothstep(1.2, 4., tiefe) * smoothstep(17., 9., tiefe) * mix(.3 + .3 * sin(uT * 1.3 + position.z * 40.), .55, tempo) * (1. - aSpitze * tempo);
          p += aSpitze * (vec3(.018, .03, 0.) + uZug * 2.4);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(.86, .92, 1.), vA); }' }));
    m.frustumCulled = false; m.renderOrder = 8; szene.add(m); return m;
  })();

  // ---------- Kacheln ----------
  const B = 6, H = 4, NX = 18, NY = 12;
  const kachel = new RoundedBoxGeometry(1, 1, .5, 1, .035);
  const zellen = new Float32Array(NX * NY * 2), zufall = new Float32Array(NX * NY * 4);
  for (let n = 0; n < NX * NY; n++) {
    zellen[n * 2] = n % NX; zellen[n * 2 + 1] = Math.floor(n / NX);
    for (let k = 0; k < 4; k++) { const s = sin((n + 1) * (12.9898 + k * 7.13)) * 43758.5453; zufall[n * 4 + k] = s - Math.floor(s); }
  }
  kachel.setAttribute('aZelle', new T.InstancedBufferAttribute(zellen, 2));
  kachel.setAttribute('aZufall', new T.InstancedBufferAttribute(zufall, 4));
  const kachelVs = `
    attribute vec2 aZelle; attribute vec4 aZufall;
    uniform float uA, uT, uSpiegel, uBoden, uSog; uniform vec3 uMaus;
    varying vec2 vBild; varying vec3 vN; varying vec3 vOrt; varying float vHoehe; varying float vLos;
    mat3 dreh(vec3 a, float w){ float s = sin(w), c = cos(w), o = 1.-c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
    void main(){
      vec2 gr = vec2(${NX}., ${NY}.), mass = vec2(${B}., ${H}.) / gr;
      vec2 ort = (aZelle + .5 - gr * .5) * mass;
      float warte = aZufall.x * .32 + (uSog > 0. ? 1. - aZelle.x / gr.x : aZelle.x / gr.x) * .28;
      float a = clamp((uA - warte) / .4, 0., 1.); a = 1. - pow(1. - a, 3.);
      float los = 1. - a; vLos = smoothstep(0., .15, los);
      vec3 achse = normalize(aZufall.yzw - .5 + .001);
      mat3 r = dreh(achse, los * (5. + aZufall.x * 6.));
      vec3 p = vec3(position.xy * mass * mix(.55, 1.012, a), position.z * mass.x) * smoothstep(0., .25, a + uA * .6);
      p = r * p; vN = r * normal;
      // Wirbel nach vorn, durch den die Kamera fliegt
      float winkel = aZufall.y * 6.283 + los * 1.8, weite = 3.2 + aZufall.z * 7.5;
      vec3 wolke = vec3(cos(winkel) * weite * 1.35, sin(winkel) * weite, (aZufall.w - .35) * 13.);
      vec3 m = mix(vec3(ort, 0.), wolke, los);
      float d = distance(ort, uMaus.xy);
      m.z += a * (exp(-d * d * .9) * .75 * uMaus.z + sin(uT * 1.1 + ort.x * 1.3 + ort.y * .9) * .035);
      vec4 w = modelMatrix * vec4(p + m, 1.);
      vHoehe = w.y - uBoden;
      if (uSpiegel > .5) w.y = 2. * uBoden - w.y;
      vBild = (aZelle + position.xy + .5) / gr; vN = normalize(mat3(modelMatrix) * vN); vOrt = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const kachelFs = `
    uniform sampler2D uBild; uniform float uSpiegel, uHell; uniform vec3 uKante;
    varying vec2 vBild; varying vec3 vN; varying vec3 vOrt; varying float vHoehe; varying float vLos;
    void main(){
      vec3 n = normalize(vN), s = normalize(cameraPosition - vOrt);
      if (uSpiegel > .5) { s.y = -s.y; }
      vec3 h = normalize(s + normalize(vec3(-.45, .7, .6)));
      float glanz = pow(max(dot(n, h), 0.), 60.) * .5, rand = pow(1. - abs(dot(n, s)), 3.);
      vec3 c = texture2D(uBild, clamp(vBild, .002, .998)).rgb * uHell;
      c = mix(c, c * (.75 + .25 * dot(n, s)) + glanz + rand * uKante * .5, vLos);
      float a = 1.;
      if (uSpiegel > .5) { a = .26 * smoothstep(3.6, 0., vHoehe) * step(0., vHoehe); }
      gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }`;
  const gemeinsam = { uT: { value: 0 }, uBoden: { value: -2.55 }, uKante: { value: new T.Color('#9aa3b0') } };

  // Firmenzeichen aus massivem Metall statt Logo-Platte
  function plastik(b, { ton, formen }) {
    const g = new T.Group(), glanz = new T.MeshPhysicalMaterial({ color: ton, metalness: .75, roughness: .22, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: .1, emissive: ton, emissiveIntensity: .42 });
    const m = new T.Mesh(new T.ExtrudeGeometry(formen.map(f => new T.Shape(f.map(([x, y]) => new T.Vector2(x, y)))), { depth: .05, bevelEnabled: true, bevelSize: .006, bevelOffset: -.006, bevelThickness: .014, bevelSegments: 2 }), glanz);
    m.scale.setScalar(b); g.add(m); return g;
  }

  // Abgerundete Platte mit Bildfläche, für Nebenfotos und Logos
  function platte(b, h, t, u, { glatt = .16, rand = '#15171c', hell = 1 } = {}) {
    const g = new T.Group();
    const k = new T.Mesh(new RoundedBoxGeometry(b, h, t, 4, .045), new T.MeshPhysicalMaterial({ color: rand, roughness: .25, metalness: .75, clearcoat: 1, clearcoatRoughness: .08 }));
    const f = new T.Mesh(new T.PlaneGeometry(b - .05, h - .05), new T.ShaderMaterial({
      uniforms: { uBild: u, uMass: { value: new T.Vector2(b, h) }, uHell: { value: hell } }, transparent: true,
      vertexShader: 'varying vec2 v; varying vec3 n; varying vec3 s; void main(){ v = uv; vec4 p = modelViewMatrix * vec4(position,1.); n = normalMatrix * normal; s = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 v; varying vec3 n; varying vec3 s; uniform sampler2D uBild; uniform vec2 uMass; uniform float uHell;
        void main(){ vec2 q = abs(v - .5) * uMass - uMass * .5 + .06; float r = length(max(q, 0.)) - .035; float a = smoothstep(.008, -.008, r);
          vec3 x = normalize(s); float st = smoothstep(.06, .0, abs(fract(v.x * .5 - v.y * .25 + x.x * .9 + .2) - .5) - .05) * .07;
          gl_FragColor = vec4(texture2D(uBild, v).rgb * uHell + st, a);
          #include <colorspace_fragment>
        }`,
    }));
    f.position.z = t / 2 + .004; g.add(k, f); return g;
  }

  const firmen = [
    { id: 'reinigung', name: 'DKS & Partner', logo: [1.75, 1.455] },
    { id: 'fenster', name: 'DKS Windoors', logo: [2.6, .62] },
    { id: 'software', name: 'DKS Enterprise', logo: [2.75, .576] },
    { id: 'gastro', name: 'Anetshofer & Partner', logo: [1.2, 1.677] },
    { id: 'handel', name: 'DKS Global Trading', logo: [2.45, .866] },
    { id: 'prognose', name: 'ZMarket Capital', logo: [2.3, 1.9], zeichen: { ton: '#25dcd6', formen: ZMARKET } },
  ].map((f, k) => {
    const g = new T.Group(); szene.add(g);
    const u = { uBild: { value: leer }, uA: { value: 0 }, uSog: { value: 0 }, uMaus: { value: new T.Vector3() }, uHell: { value: 1 }, ...gemeinsam };
    const netz = sp => { const m = new T.InstancedMesh(kachel, new T.ShaderMaterial({ uniforms: { ...u, uSpiegel: { value: sp } }, vertexShader: kachelVs, fragmentShader: kachelFs, transparent: !!sp, depthWrite: !sp }), NX * NY); m.frustumCulled = false; m.renderOrder = sp ? -5 : 0; g.add(m); return m; };
    const echt = netz(0), spiegel = netz(1);
    const da = { rein: 0, fertig: false }; bildDatei(`bilder/${f.id}.jpg`, u.uBild, () => { da.fertig = true; });
    const raum = { value: leer }; bildDatei(`bilder/${f.id}-raum.jpg`, raum);
    const neben = [2, 3].map((n, s) => { const t = { value: leer }; bildDatei(`bilder/${f.id}-${n}.jpg`, t); const p = platte(2.3, 1.533, .1, t); szene.add(p); return p; });
    let logo;
    if (f.zeichen) logo = plastik(f.logo[0], f.zeichen);
    else { const lt = { value: leer }; bildDatei(`logos/${f.id}.png`, lt); logo = platte(f.logo[0], f.logo[1], .13, lt, { rand: '#cfd3d8' }); }
    g.add(logo);
    const ziel = new T.Mesh(new T.PlaneGeometry(B, H), new T.MeshBasicMaterial({ visible: false })); g.add(ziel);
    ziel.userData.k = k;
    return { ...f, k, g, u, echt, spiegel, raum, neben, logoP: logo, ziel, maus: 0, da, seite: k % 2 ? -1 : 1 };
  });

  // ---------- Schriftzug ----------
  const wort = new T.Group(); szene.add(wort);
  const metall = new T.MeshPhysicalMaterial({ color: farbe('--metall'), metalness: 1, roughness: .16, envMapIntensity: 1.5, clearcoat: .6, clearcoatRoughness: .1 });
  {
    let x = 0; const teile = [];
    for (const zeichen of (document.body.dataset.marke || '').toUpperCase()) {
      const gl = glyphen[zeichen]; if (!gl) continue;
      if (gl.d.length) {
        const konturen = [];
        for (const [op, ...p] of gl.d) {
          if (op === 'moveTo') { konturen.push(new T.Shape()); konturen.at(-1).moveTo(...p[0]); }
          const k = konturen.at(-1);
          if (op === 'lineTo') k.lineTo(...p[0]);
          else if (op === 'qCurveTo') for (let n = 0; n < p.length - 1; n++) { const a = p[n], b = p[n + 1], ende = n === p.length - 2; k.quadraticCurveTo(a[0], a[1], ende ? b[0] : (a[0] + b[0]) / 2, ende ? b[1] : (a[1] + b[1]) / 2); }
        }
        // Größte Kontur ist der Buchstabe, gegenläufige Konturen sind seine Löcher
        const flaeche = k => T.ShapeUtils.area(k.getPoints());
        konturen.sort((a, b) => abs(flaeche(b)) - abs(flaeche(a)));
        const voll = konturen.filter(k => flaeche(k) * flaeche(konturen[0]) > 0);
        voll[0].holes = konturen.filter(k => !voll.includes(k));
        const m = new T.Mesh(new T.ExtrudeGeometry(voll, { depth: .2, bevelEnabled: true, bevelSize: .016, bevelThickness: .03, bevelSegments: 5, curveSegments: 20 }), metall);
        m.position.x = x; m.userData.x = x; teile.push(m); wort.add(m);
      }
      x += gl.w + .035;
    }
    for (const m of teile) { m.position.x = m.userData.x -= x / 2; m.position.z = -.1; }
    wort.userData.breite = max(x, .1);
  }

  // ---------- Haus für das Schlussbild ----------
  const haus = new T.Group(); szene.add(haus);
  const HB = B + .5, HH = H + .55, stahl = new T.MeshPhysicalMaterial({ color: farbe('--stahl'), metalness: .85, roughness: .32, envMapIntensity: .9 });
  const plaetze = [[-HB / 2, 2], [HB / 2, 2], [HB / 2, 1], [-HB / 2, 1], [-HB / 2, 0], [HB / 2, 0]];
  const facade = k => [plaetze[k][0], H / 2 + .35 + plaetze[k][1] * HH];
  {
    const q = (b, h, t, x, y, z, m = stahl) => { for (const s of [1, -1]) { const e = new T.Mesh(new T.BoxGeometry(b, h, t), m); e.position.set(x, s * y, z); haus.add(e); } };
    for (const [n, b] of [[0, 2 * HB + .3], [1, 2 * HB + .3], [2, 2 * HB + .3], [3, 2 * HB + 2.4]]) q(b, .3, 3.6, 0, .16 + n * HH - (n ? .06 : 0), -.9);
    for (const x of [-HB, 0, HB]) q(.28, 3 * HH, 3, x, 1.5 * HH, -1.05);
    // Warmes Licht hinter den Scheiben
    const glut = new T.MeshBasicMaterial({ color: farbe('--glut') });
    for (const n of [1, 2, 3]) q(2 * HB - .6, .05, .05, 0, n * HH - .1, .75, glut);
  }
  const spiegelboden = new T.Mesh(new T.PlaneGeometry(400, 200), new T.ShaderMaterial({
    uniforms: { uGrund: grund.uGrund }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 o; void main(){ vec4 w = modelMatrix * vec4(position,1.); o = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 o; uniform vec3 uGrund; void main(){ gl_FragColor = vec4(uGrund * .7, .84);\n#include <colorspace_fragment>\n}',
  }));
  spiegelboden.rotation.x = -PI / 2; spiegelboden.renderOrder = 5; haus.add(spiegelboden);

  // ---------- Fahrt ----------
  const z = { p: 0, auf: 0, maus: new T.Vector2(), mausZiel: new T.Vector2() };
  let breite = 1, hoehe = 1, schmal = false, lagen = [], abstand = 11, schritt = 17, guete = 1.75, takte = 0, summe = 0;
  const mitte = new T.Vector3(), ort = new T.Vector3(), v = new T.Vector3();

  function messen() {
    breite = innerWidth; hoehe = buehne.clientHeight; schmal = breite <= 800;
    renderer.setPixelRatio(min(devicePixelRatio || 1, guete));
    renderer.setSize(breite, hoehe, false);
    kamera.aspect = breite / hoehe;
    abstand = schmal ? 22 * max(.62, .47 / kamera.aspect) : max(11.8, 20.4 / kamera.aspect);
    schritt = max(17, abstand * 1.25);
    lagen = akte.map(a => ({ oben: a.offsetTop, halt: a.offsetTop + a.offsetHeight - hoehe }));
  }
  // Ganze Zahl: Akt steht. Dazwischen: Flug.
  function fortschritt() {
    const y = scrollY;
    for (let n = lagen.length - 1; n >= 0; n--) if (y >= lagen[n].oben) {
      const l = lagen[n], halt = max(l.halt - l.oben, 1);
      return n + (y <= l.halt ? (y - l.oben) / halt * .3 : n === lagen.length - 1 ? .3 : .3 + .7 * klemm((y - l.halt) / hoehe));
    }
    return 0;
  }
  const gang = k => v.set(0, 0, -(k + 1) * schritt);
  const hausZ = () => -(firmen.length + 2) * schritt - 12;

  function pose(n, drift, zu) {
    if (n === 0) {
      const d = schmal ? 9.4 / (.6115 * kamera.aspect) : max(14.5, 25 / kamera.aspect);
      zu.mitte.set(0, schmal ? 0 : -.55, 0); zu.ort.set(sin(drift * .35) * d * .5, .5 + drift * 1.2, d); zu.x = 0; zu.y = schmal ? .19 : .075;
    } else if (n <= firmen.length) {
      const s = schmal ? 1 : firmen[n - 1].seite; gang(n - 1); zu.mitte.copy(v); const w = misch(-.2, .13, drift) * s;
      zu.ort.set(sin(w) * abstand, .35 + drift * .5, cos(w) * abstand - drift * .7).add(v); zu.x = schmal ? 0 : -.195 * s; zu.y = schmal ? .2 : 0;
    } else {
      const d = schmal ? 17.5 / (.6115 * kamera.aspect) : max(33, 57 / kamera.aspect), w = misch(-.42, .3, drift);
      zu.mitte.set(0, 7.6, hausZ()); zu.ort.set(sin(w) * d, 3.2 + drift * 3, hausZ() + cos(w) * d); zu.x = schmal ? 0 : -.2; zu.y = schmal ? .17 : 0;
    }
    return zu;
  }
  const P = () => ({ mitte: new T.Vector3(), ort: new T.Vector3(), x: 0, y: 0 }), a1 = P(), a2 = P();
  const vorher = new T.Vector3();
  const strahl = new T.Raycaster(), punkt = new T.Vector2(), e1 = new T.Plane(), treff = new T.Vector3(), vorn = new T.Vector3();

  let zeit = 0, zuletzt = 0, nahN = -1;
  function bild(jetzt) {
    const roheZeit = jetzt - zuletzt, dt = min(roheZeit / 1000, .06); zuletzt = jetzt;
    // Auf langsamen Geräten lieber etwas weniger Auflösung als Ruckeln
    if (roheZeit < 150) { summe += roheZeit; if (++takte === 50) { if (summe / takte > 24 && guete > .8) { guete = max(.8, min(guete, devicePixelRatio || 1) * .8); messen(); } takte = summe = 0; } }
    const still = ruhig.matches; if (!still) zeit += dt;
    const folgen = k => still ? 1 : 1 - Math.exp(-dt * k);
    z.p += (fortschritt() - z.p) * folgen(5.5);
    z.auf = still ? 1 : min(1, z.auf + dt / 2.4);
    z.maus.lerp(z.mausZiel, folgen(4));
    const n = min(akte.length - 1, Math.floor(z.p + 1e-4)), rest = z.p - n, ende = akte.length - 1;
    const drift = min(rest / .3, 1), roh = n < ende ? klemm((rest - .3) / .7) : 0, flug = weich(roh);
    gemeinsam.uT.value = zeit; grund.uZeit.value = zeit; grund.uMaus.value.copy(z.maus);

    // Zeiger auf der Bildebene
    punkt.set(z.maus.x, -z.maus.y); strahl.setFromCamera(punkt, kamera);

    const start = n === 0 ? 1 - flug : 0, schluss = n === ende ? 1 : n === ende - 1 ? klemm((roh - .45) / .55) : 0;
    const imHaus = n === ende || (n === ende - 1 && roh > .45);
    gemeinsam.uBoden.value = imHaus ? 0 : -2.55;
    firmen.forEach((f, k) => {
      const akt = k + 1; let a = 0, sog = 0;
      f.g.rotation.set(0, 0, 0); f.g.scale.setScalar(1);
      if (n === 0) {
        // Auftakt: alle Fotos im Bogen hinter dem Schriftzug
        // Handy: zwei gegenläufige Reihen
        const reihe = schmal && k > 2 ? -1 : 1, zahl = schmal ? 3 : firmen.length, m = schmal ? .55 : .62;
        const weg = schmal ? 13 : max(24, a1.ort.distanceTo(a1.mitte) * .6115 * kamera.aspect * 1.12 + 4.4), roll = (k % 3 + (schmal ? 0 : k - k % 3) - (zahl - 1) / 2) / zahl - reihe * zeit * .011;
        const s = ((roll + .5) % 1 + 1) % 1 - .5;
        const bx = s * weg, by = (schmal ? (k < 3 ? 3.35 : .98) : 1.5) + sin(zeit * .7 + k * 1.3) * .06, bz = schmal ? -.6 : -2.6 + s * s * 9;
        f.g.position.set(bx, by, bz); f.g.rotation.y = schmal ? 0 : -s * 1.1; f.g.scale.setScalar(m);
        if (f.da.fertig && z.auf > .3) f.da.rein = still ? 1 : min(1, f.da.rein + dt / 1.8); a = f.da.rein;
        if (k === 0) { gang(0); const t = weich(roh * 1.25); f.g.position.lerp(v, t); f.g.rotation.y *= 1 - t; f.g.scale.setScalar(misch(m, 1, t)); }
        else { a *= 1 - klemm(roh * 1.7); sog = roh > 0 ? 1 : 0; }
      } else if (imHaus) {
        const [x, y] = facade(k); f.g.position.set(x, y, hausZ() + .25); a = n === ende ? 1 : klemm(schluss * 1.5 - k * .09); sog = 1;
      } else {
        f.g.position.copy(gang(k)); f.g.rotation.y = sin(zeit * .35) * .025;
        if (akt === n) { a = 1 - klemm(roh * 1.75); sog = roh > 0 ? 1 : 0; }
        else if (akt === n + 1) a = klemm((roh - .3) / .7 * 1.05);
      }
      f.a = a; f.u.uA.value = a; f.u.uSog.value = sog; f.g.visible = a > .002; f.spiegel.visible = n > 0 || roh > .5;
      // Kacheln weichen dem Zeiger aus
      f.g.updateMatrixWorld();
      vorn.set(0, 0, 1).transformDirection(f.g.matrixWorld); e1.setFromNormalAndCoplanarPoint(vorn, f.g.position);
      const da = f.g.visible && a > .9 && !still && z.zeiger && strahl.ray.intersectPlane(e1, treff);
      if (da) { f.g.worldToLocal(treff); f.u.uMaus.value.x = treff.x; f.u.uMaus.value.y = treff.y; }
      const drin = da && abs(treff.x) < B / 2 + .6 && abs(treff.y) < H / 2 + .6;
      f.maus += ((drin ? 1 : 0) - f.maus) * folgen(5); f.u.uMaus.value.z = f.maus;
      // Logo und Nebenfotos
      const eigen = akt === n ? 1 - klemm(roh * 3) : akt === n + 1 && n > 0 && !imHaus ? klemm((roh - .72) / .28) : akt === 1 && n === 0 ? klemm((roh - .8) / .2) : 0;
      const zeig = weich(max(eigen, imHaus ? klemm((a - .75) * 4) : 0));
      const [lb, lh] = f.logo; f.logoP.visible = zeig > .01; f.logoP.scale.setScalar(max(.001, zeig * (imHaus ? .82 : 1)));
      const sg = imHaus || schmal ? 1 : f.seite;
      f.logoP.position.set(sg * (-B / 2 + lb / 2 + (imHaus ? .1 : schmal ? .12 : -.32)), -H / 2 + lh / 2 + (imHaus ? .12 : -.3), imHaus ? .75 : .95 + sin(zeit * .8) * .06);
      f.logoP.rotation.set(0, f.zeichen ? sin(zeit * .8) * (imHaus ? .3 : .55) : imHaus ? 0 : sg * .1 + sin(zeit * .5) * .05, 0);
      f.neben.forEach((p, s) => {
        const t = weich(eigen * 1.25 - s * .2); p.visible = t > .01 && !imHaus && !(schmal && s === 0); if (!p.visible) return;
        p.scale.setScalar(max(.001, t * (schmal ? .92 : s ? 1 : .78)));
        p.position.copy(gang(k)); const q = schmal ? [1.5, -2.15, 1.1] : [[2.45, 2.02, .75], [1.75, -2.05, 1.4]][s];
        p.position.x += sg * (q[0] + (1 - t) * 5); p.position.y += q[1] + sin(zeit * .7 + s * 2) * .08; p.position.z += q[2];
        p.rotation.set(sin(zeit * .5 + s) * .03, sg * (-.16 + (1 - t) * 1.4) + sin(zeit * .4 + s * 3) * .04, 0);
      });
    });

    // Schriftzug: vorne im Auftakt, auf dem Dach am Schluss
    const wb = wort.userData.breite;
    if (n === 0) {
      const auf = 1 - Math.pow(1 - klemm(z.auf * 1.3 - .1), 4), s = (schmal ? 7.9 : 12.6) / wb;
      wort.visible = start > .01; wort.scale.setScalar(s);
      wort.position.set(0, (schmal ? -1.55 : -1.95) + flug * 1.5, 1.2 + flug * 13); wort.rotation.set((1 - auf) * -1.1, sin(zeit * .35) * .06 + z.maus.x * .08, 0);
      metall.opacity = 1; wort.children.forEach((m, k) => { 
        // Beim Losfliegen stieben die Buchstaben auseinander
        const q = k - (wort.children.length - 1) / 2;
        m.position.set(m.userData.x * (1 + flug * 2.2), (1 - klemm(auf * 1.6 - k * .12)) * -.8 + flug * sin(k * 2.4 + 1) * .9, -.1 - flug * abs(q) * .25);
        m.rotation.set(flug * (1.2 + k % 3 * .5), flug * q * .7, flug * -q * .5);
      });
    } else {
      wort.visible = imHaus; const s = 7.2 / wb * weich(schluss * 1.6 - .5); wort.scale.setScalar(max(s, .001));
      wort.position.set(0, 3 * HH + .32, hausZ() + .55); wort.rotation.set(0, 0, 0); wort.children.forEach(m => { m.position.set(m.userData.x, 0, -.1); m.rotation.set(0, 0, 0); });
    }
    haus.visible = imHaus; haus.position.set(0, 0, hausZ());

    // Hintergrund
    const an = k => k === 0 || k === ende ? [leer, 0] : [firmen[k - 1].raum.value, 1];
    [grund.uA.value, grund.uFa.value] = an(n); [grund.uB.value, grund.uFb.value] = an(min(n + 1, ende)); grund.uT.value = flug;

    if ((flug > .5 ? n + 1 : n) !== nahN) { nahN = flug > .5 ? n + 1 : n; wege.forEach((w, k) => k === nahN ? w.setAttribute('aria-current', 'true') : w.removeAttribute('aria-current')); }

    // Kamera
    pose(n, drift, a1); mitte.copy(a1.mitte); ort.copy(a1.ort); let sx = a1.x, sy = a1.y;
    if (flug > 0) { pose(n + 1, 0, a2); mitte.lerp(a2.mitte, flug); ort.lerp(a2.ort, flug); sx = misch(sx, a2.x, flug); sy = misch(sy, a2.y, flug); }
    grund.uSeite.value = schmal ? 0 : klemm(-sx / .195, -1);
    kamera.setViewOffset(breite, hoehe, sx * breite, sy * hoehe, breite, hoehe);
    const weit = ort.distanceTo(mitte);
    kamera.position.copy(ort); kamera.position.x += z.maus.x * weit * .06; kamera.position.y = max(.4 * (imHaus ? 1 : -9), kamera.position.y - z.maus.y * weit * .04);
    kamera.lookAt(mitte); kamera.rotateZ(sin(flug * PI) * (n % 2 ? .07 : -.07));

    // Staub zieht mit der Kamera
    flimmer.visible = !still; staub.uT.value = zeit; vorher.sub(kamera.position).multiplyScalar(dt ? .016 / dt : 0).clampLength(0, 1.4);
    staub.uZug.value.lerp(vorher, folgen(10)); vorher.copy(kamera.position); staub.uKamera.value.copy(kamera.position);

    akte.forEach((a, k) => { const abst = k === n ? roh : k === n + 1 ? 1 - roh : 1, o = klemm(1.15 - abst * 2.9), t = texte[k]; t.style.opacity = o; t.style.transform = still ? '' : `translateY(${(k === n ? -roh : k === n + 1 ? 1 - roh : 0) * 130}px)`; t.style.visibility = o < .02 ? 'hidden' : ''; });
    renderer.render(szene, kamera);
  }
  const texte = akte.map(a => a.querySelector('.text'));

  // ---------- Bedienung ----------
  function getroffen(x, y) {
    const n = Math.round(z.p - .15); if ((n !== 0 && n !== akte.length - 1) || scrollY > boden.offsetTop - hoehe * .4) return null;
    punkt.set(x / breite * 2 - 1, 1 - y / hoehe * 2); strahl.setFromCamera(punkt, kamera);
    const t = strahl.intersectObjects(firmen.map(f => f.ziel), false)[0]; return t ? firmen[t.object.userData.k] : null;
  }
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    z.zeiger = true; z.mausZiel.set(e.clientX / breite * 2 - 1, e.clientY / hoehe * 2 - 1);
    const f = e.target.closest?.('a,.boden') ? null : getroffen(e.clientX, e.clientY);
    document.body.style.cursor = f ? 'pointer' : ''; schild.style.opacity = f ? 1 : 0;
    if (f) { schild.textContent = f.name; schild.style.transform = `translate(${min(e.clientX + 16, breite - 230)}px,${e.clientY + 18}px)`; }
  }, { passive: true });
  addEventListener('click', e => {
    if (e.target.closest('a,.boden')) return;
    const f = getroffen(e.clientX, e.clientY); if (!f) return;
    schild.style.opacity = 0; document.getElementById(f.id).scrollIntoView();
  });

  // Nur zeichnen, wenn die Szene zu sehen ist
  let laeuft = false;
  const schleife = t => { if (!laeuft) return; bild(t); requestAnimationFrame(schleife); };
  function pruefen() {
    const kante = boden.offsetTop - scrollY;
    document.body.classList.toggle('unten', kante < 72);
    const soll = kante > 0 && !document.hidden;
    if (soll && !laeuft) { laeuft = true; zuletzt = performance.now(); requestAnimationFrame(schleife); } else if (!soll) laeuft = false;
  }
  messen();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  z.p = fortschritt();
  addEventListener('resize', () => { messen(); pruefen(); });
  addEventListener('scroll', pruefen, { passive: true });
  document.addEventListener('visibilitychange', pruefen);
  leinwand.addEventListener('webglcontextlost', () => { laeuft = false; wurzel.classList.remove('dreid'); texte.forEach(t => t.removeAttribute('style')); });
  pruefen();
}
