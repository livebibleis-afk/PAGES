import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// ---------- parámetros ----------
const Q = new URLSearchParams(location.search);
if (Q.get('ui') === '0') document.body.classList.add('noui');
const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
const DPR = parseFloat(Q.get('dpr')) || Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2);
const HQ = Q.get('hq') === '1';
const D2R = Math.PI / 180;
// Ángulo de planta θ (0° = este/derecha del plano, 90° = arriba del plano). Arriba del plano = -Z.
const polar = (r, th, y = 0) => new THREE.Vector3(r * Math.cos(th * D2R), y, -r * Math.sin(th * D2R));

// Colores de temperatura (aprox. cuerpo negro)
const K2300 = new THREE.Color(1.0, 0.56, 0.20);
const K3000 = new THREE.Color(1.0, 0.70, 0.42);

// ---------- renderer ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
Object.assign(labelRenderer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
app.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 1.5; controls.maxDistance = 40;

// ---------- texturas procedurales ----------
function canvasTex(w, h, draw, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function noise(g, w, h, a, n = 6000) { for (let i = 0; i < n; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
// Adoquín exterior 0.60 x 0.30 m (estimado). Canvas = 2.4 m
const paverTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#8f8a82'; g.fillRect(0, 0, w, h);
  const tw = w / 4, th = h / 8;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) {
    const x = i * tw + (j % 2) * tw / 2, y = j * th, s = 128 + Math.random() * 22;
    g.fillStyle = `rgb(${s + 10},${s + 6},${s})`; g.fillRect(x + 2, y + 2, tw - 4, th - 4);
  }
  noise(g, w, h, 0.07, 9000);
}, [1, 1]);
const woodTex = canvasTex(256, 64, (g, w, h) => { // listones de madera
  for (let i = 0; i < 4; i++) {
    const s = 0.85 + Math.random() * 0.3;
    g.fillStyle = `rgb(${120 * s | 0},${78 * s | 0},${48 * s | 0})`; g.fillRect(i * w / 4, 0, w / 4 - 5, h);
    for (let k = 0; k < 18; k++) { g.fillStyle = `rgba(60,35,20,${Math.random() * 0.25})`; g.fillRect(i * w / 4 + Math.random() * (w / 4 - 6), 0, 1, h); }
    g.fillStyle = '#2b1d14'; g.fillRect(i * w / 4 + w / 4 - 5, 0, 5, h);
  }
});
const concreteTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b9b5ad'; g.fillRect(0, 0, w, h); noise(g, w, h, 0.10, 7000); });
const grassTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#3d6b2a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const s = Math.random(); g.fillStyle = `rgb(${40 + s * 50 | 0},${80 + s * 70 | 0},${25 + s * 30 | 0})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 3); } }, [6, 6]);
const gradTex = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#999'); gr.addColorStop(0.6, '#2a2a2a'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, [1, 1], false);
gradTex.wrapT = THREE.ClampToEdgeWrapping;
const beamTex = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, '#666'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, [1, 1], false);
beamTex.wrapT = THREE.ClampToEdgeWrapping;

// ---------- materiales ----------
const M = {
  concrete: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xd8d4cc, roughness: 0.9, side: THREE.DoubleSide }),
  recess: new THREE.MeshStandardMaterial({ color: 0x8a857d, roughness: 0.9, side: THREE.DoubleSide, emissive: K2300.clone(), emissiveIntensity: 0 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide }),
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, side: THREE.DoubleSide }),
  soil: new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 }),
  black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4, metalness: 0.6 }),
  led: new THREE.MeshBasicMaterial({ color: K2300.clone().multiplyScalar(7) }),
  lens: new THREE.MeshBasicMaterial({ color: K3000.clone().multiplyScalar(9) }),
  floor: new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.85 }),
  socket: new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5 }),
};
const woodMats = [];
function woodMat(len) { const t = woodTex.clone(); t.needsUpdate = true; t.repeat.set(len / 0.6, 1); const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide }); woodMats.push(m); return m; }

// ---------- geometría base ----------
const world = new THREE.Group(); scene.add(world);
function ring(r1, h1, r2, h2, thA, thB, mat, seg) {
  seg = seg || Math.max(16, Math.round((thB - thA) * Math.max(r1, r2) / 4));
  const g = new THREE.LatheGeometry([new THREE.Vector2(r1, h1), new THREE.Vector2(r2, h2)], seg, (thA + 90) * D2R, (thB - thA) * D2R);
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; world.add(m); return m;
}
// Tapa plana (perfil u,h) en un ángulo θ; rOf(u) da el radio.
function cap(profile, rOf, th, mat) {
  const shape = new THREE.Shape(profile.map(([u, h]) => new THREE.Vector2(u, h)));
  const g = new THREE.ShapeGeometry(shape); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = polar(rOf(p.getX(i)), th, p.getY(i)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; world.add(m);
}

const SEAT_H = 0.45, D = 0.80, LIP = 0.15, TOE = 0.20, BACK_TOP = 0.88, WALL_H = 1.0, WALL_T = 0.15, SOIL_H = 0.50;
const stripLights = []; // luces de relleno de la cinta
const glowMeshes = [];
// Banca: rW = radio del muro de respaldo, dir = +1 asiento hacia afuera / -1 hacia el centro
function bench(rW, dir, thA, thB, nFill) {
  const r = u => rW + dir * u;
  const len = (thB - thA) * D2R * r(D);
  ring(r(D - TOE), 0, r(D - TOE), LIP, thA, thB, M.recess);
  ring(r(D - TOE), LIP, r(D), LIP, thA, thB, M.recess);
  ring(r(D), LIP, r(D), SEAT_H, thA, thB, woodMat(len));
  ring(r(D), SEAT_H, r(D - 0.48), SEAT_H, thA, thB, woodMat(len));
  ring(r(D - 0.48), SEAT_H, r(0), BACK_TOP, thA, thB, woodMat(len));
  const prof = [[0, 0], [D - TOE, 0], [D - TOE, LIP], [D, LIP], [D, SEAT_H], [D - 0.48, SEAT_H], [0, BACK_TOP]];
  cap(prof, r, thA, M.concrete); cap(prof, r, thB, M.concrete);
  // T1: cinta LED neón flex 12x12 mm bajo el borde del asiento (detalle D-01/D-02)
  ring(r(D - 0.045), LIP - 0.004, r(D - 0.033), LIP - 0.004, thA + 0.15, thB - 0.15, M.led, 256);
  ring(r(D - 0.045), LIP - 0.004, r(D - 0.045), LIP - 0.016, thA + 0.15, thB - 0.15, M.led);
  // Brillo en el piso (aproximación de la luz rasante de la cinta)
  const gm = new THREE.MeshBasicMaterial({ map: gradTex, color: K2300, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.26, side: THREE.DoubleSide });
  const g = ring(r(D - TOE), 0.004, r(D + 0.6), 0.004, thA + 0.3, thB - 0.3, gm); g.castShadow = g.receiveShadow = false; g.renderOrder = 2; glowMeshes.push(g);
  for (let i = 0; i < nFill; i++) {
    const th = thA + (thB - thA) * (i + 0.5) / nFill;
    const L = new THREE.PointLight(K2300, 0, 3.2, 2); L.position.copy(polar(r(D + 0.45), th, 0.35)); world.add(L); stripLights.push(L);
  }
}
// Muro de jardinera con remate metálico. dir apunta hacia la banca.
function wall(rW, dir, thA, thB) {
  const r = u => rW + dir * u;
  ring(r(0), BACK_TOP - 0.01, r(0), WALL_H, thA, thB, M.concrete);
  ring(r(0), WALL_H, r(-WALL_T), WALL_H, thA, thB, M.concrete);
  ring(r(-WALL_T), WALL_H, r(-WALL_T), SOIL_H - 0.05, thA, thB, M.concrete);
  // remate metálico inclinado (detalle banca)
  ring(r(-WALL_T - 0.02), WALL_H + 0.02, r(0.12), WALL_H + 0.08, thA, thB, M.metal);
  ring(r(0.12), WALL_H + 0.08, r(0.12), WALL_H + 0.02, thA, thB, M.metal);
}

// ---------- piso: Plaza Arauco 10 x 10 m (adoquín 20x10x6 cm) + pasajes del C.C. ----------
const PS = 10, PB = 0.5;
const shade = (g, x, y, w, h, base, v) => { const k = 1 + (Math.random() - 0.5) * v; g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x, y, w, 2); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, y + h - 2, w, 2); };
// espina de pescado 90° periódica (celda 8x8 u, 1 u = 10 cm → 0.8 m), girada 45°
const hbTex = canvasTex(512, 512, (g, w) => {
  const u = w / 8, J = 3; g.fillStyle = '#4a4744'; g.fillRect(0, 0, w, w);
  const GR = [[150, 146, 140], [138, 134, 128], [160, 156, 149]];
  for (let i = -16; i <= 16; i++) for (let j = -8; j <= 8; j++) {
    const a = i + 2 * j, b = i - 2 * j;
    for (const [ox, oy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) {
      const x = (a + ox) * u, y = (b + oy) * u; if (x > w + u || y > w + u || x < -3 * u || y < -3 * u) continue;
      const c = GR[(Math.random() * 3) | 0];
      shade(g, x + J / 2, y + J / 2, 2 * u - J, u - J, c, 0.08); shade(g, x + J / 2, y + u + J / 2, u - J, 2 * u - J, c, 0.08);
    }
  }
  noise(g, w, w, 0.05, 5000);
});
hbTex.rotation = Math.PI / 4; hbTex.center.set(0.5, 0.5);
const TERRA = [168, 88, 58], CHAR = [62, 62, 64];
const borderTex = canvasTex(512, 256, (g, w, h) => { // 1 m x 0.5 m: soldado grafito + 2 hiladas terracota + 1 grafito
  const u = w / 10; g.fillStyle = '#2e2b29'; g.fillRect(0, 0, w, h); const J = 3;
  for (let i = 0; i < 10; i++) shade(g, i * u + J / 2, J / 2, u - J, 2 * u - J, CHAR, 0.1);
  for (let r = 0; r < 2; r++) for (let i = -1; i < 5; i++) shade(g, (i * 2 + r) * u + J / 2, (2 + r) * u + J / 2, 2 * u - J, u - J, TERRA, 0.12);
  for (let i = 0; i < 5; i++) shade(g, i * 2 * u + J / 2, 4 * u + J / 2, 2 * u - J, u - J, CHAR, 0.1);
  noise(g, w, h, 0.05, 2500);
});
// porcelanato de pasajes 0.60 x 0.60 m (blanco: circulación interna)
const tileTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c9c6c0'; g.fillRect(0, 0, w, h); const t = w / 4;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const s = 232 + Math.random() * 12; g.fillStyle = `rgb(${s},${s - 2},${s - 6})`; g.fillRect(i * t + 1, j * t + 1, t - 2, t - 2); } noise(g, w, h, 0.03, 2500); });
const flat = (geo, map, y, ro = 0, rough = 0.85) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: rough, polygonOffset: true, polygonOffsetFactor: -1 - ro, polygonOffsetUnits: -1 - ro })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = ro; m.receiveShadow = true; scene.add(m); return m; };
tileTex.repeat.set(120 / 2.4, 120 / 2.4);
flat(new THREE.PlaneGeometry(120, 120), tileTex, 0, 0, 0.35);
const FI = PS - 2 * PB; hbTex.repeat.set(FI / 0.8, FI / 0.8);
flat(new THREE.PlaneGeometry(FI, FI), hbTex, 0.012, 1);
for (let k = 0; k < 4; k++) {
  const len = k < 2 ? PS : PS - 2 * PB, t = borderTex.clone(); t.needsUpdate = true; t.repeat.set(len, 1);
  const m = flat(new THREE.PlaneGeometry(len, PB), t, 0.012, 1);
  m.rotation.order = 'YXZ'; m.rotation.y = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][k]; m.rotation.x = -Math.PI / 2;
  const d = PS / 2 - PB / 2; m.position.set(k === 2 ? d : k === 3 ? -d : 0, 0.012, k === 0 ? d : k === 1 ? -d : 0);
}
// sardinel de confinamiento 15 cm (6 cm sobre el piso)
for (let k = 0; k < 4; k++) { const L = PS + 0.3, b = new THREE.Mesh(new THREE.BoxGeometry(k < 2 ? L : 0.15, 0.06, k < 2 ? 0.15 : L), M.concrete); b.position.set(k === 2 ? PS / 2 + 0.075 : k === 3 ? -PS / 2 - 0.075 : 0, 0.03, k === 0 ? PS / 2 + 0.075 : k === 1 ? -PS / 2 - 0.075 : 0); b.receiveShadow = true; scene.add(b); }

// ---------- vegetación ----------
const leafMats = [0x3f7a35, 0x4f8a3e, 0x2f6328, 0x6a9a4a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 });
const ico = new THREE.IcosahedronGeometry(1, 2);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function shrub(p, s = 1, n = 7) {
  const g = new THREE.Group(); g.position.copy(p);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(ico, leafMats[(rnd() * 4) | 0]);
    const a = rnd() * 6.28, d = rnd() * 0.35 * s, k = (0.22 + rnd() * 0.2) * s;
    m.position.set(Math.cos(a) * d, k * 0.8 + rnd() * 0.15 * s, Math.sin(a) * d); m.scale.set(k, k * 0.85, k);
    m.rotation.set(rnd() * 3, rnd() * 3, 0); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  world.add(g); return g;
}
function grassTuft(p, s = 1) { // gramínea ornamental
  const g = new THREE.Group(); g.position.copy(p);
  const geo = new THREE.ConeGeometry(0.015, 0.7 * s, 3);
  for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(geo, leafMats[3]); m.position.y = 0.32 * s; m.rotation.set((rnd() - 0.5) * 0.9, rnd() * 6, (rnd() - 0.5) * 0.9); m.castShadow = true; g.add(m); }
  world.add(g);
}
// Conífera tipo araucaria (como en el corte de la banca exterior) — ramas en verticilos con follaje instanciado
const leafInst = [[], [], []], branchInst = [];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
function tree(p, H = 4.8, S = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, H, 8), barkMat); trunk.position.copy(p); trunk.position.y += H / 2; trunk.castShadow = true; world.add(trunk);
  const whorls = 10, rot0 = rnd() * 6;
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1), y = p.y + 1.5 + t * (H - 1.7), Lb = (1.25 * (1 - t) + 0.3) * S;
    for (let k = 0; k < 7; k++) {
      const a = rot0 + i * 0.5 + k * Math.PI * 2 / 7 + (rnd() - 0.5) * 0.3, up = 0.12 + rnd() * 0.12;
      const dir = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
      _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); _v.copy(p).setY(y).addScaledVector(dir, Lb / 2);
      branchInst.push(new THREE.Matrix4().compose(_v.clone(), _q.clone(), new THREE.Vector3(1, Lb, 1)));
      for (const f of [0.2, 0.33, 0.46, 0.59, 0.72, 0.85, 0.97, 1.06]) {
        const sz = S * 0.5 * (0.16 + 0.16 * f) * (0.8 + rnd() * 0.4) * (0.75 + 0.35 * (1 - t));
        _v.copy(p).setY(y).addScaledVector(dir, Lb * f); _v.y += -0.05 * f + (rnd() - 0.5) * 0.12; _v.x += (rnd() - 0.5) * 0.1; _v.z += (rnd() - 0.5) * 0.1;
        _q.setFromEuler(new THREE.Euler(rnd() * 0.4, a, rnd() * 0.4));
        leafInst[(i + k) % 3].push(new THREE.Matrix4().compose(_v.clone(), _q.clone(), new THREE.Vector3(sz * 1.2, sz * 0.65, sz)));
      }
    }
  }
  for (let j = 0; j < 4; j++) { _v.copy(p).setY(p.y + H + 0.05 - j * 0.12); leafInst[j % 3].push(new THREE.Matrix4().compose(_v.clone(), new THREE.Quaternion(), new THREE.Vector3(0.28 - j * 0.03, 0.22, 0.28 - j * 0.03))); }
}
function buildInstances() {
  const bg = new THREE.CylinderGeometry(0.025, 0.04, 1, 5);
  const bm = new THREE.InstancedMesh(bg, barkMat, branchInst.length); branchInst.forEach((m, i) => bm.setMatrixAt(i, m)); bm.castShadow = true; world.add(bm);
  leafInst.forEach((arr, k) => { const im = new THREE.InstancedMesh(ico, leafMats[k], arr.length); arr.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; world.add(im); });
}
function treePit(p, th) { // alcorque cuadrado 0.90 m
  const g = new THREE.Group(); g.position.copy(p); g.rotation.y = th * D2R;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.9), new THREE.MeshStandardMaterial({ color: 0x55585b, roughness: 0.6, metalness: 0.4 }));
  box.position.y = SOIL_H + 0.03; box.receiveShadow = true; g.add(box);
  const grate = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), M.soil); grate.rotation.x = -Math.PI / 2; grate.position.y = SOIL_H + 0.065; g.add(grate);
  world.add(g);
}

// ---------- estacas L3 (KYR068541, GU10 4.6 W, 3000 K, 36°) ----------
const spots = [], beams = [];
const stakeBody = new THREE.CylinderGeometry(0.029, 0.029, 0.17, 20);
const stakeVisor = new THREE.CylinderGeometry(0.032, 0.032, 0.07, 20, 1, true, 0, Math.PI);
function stake(base, target) {
  const g = new THREE.Group(); g.position.copy(base); world.add(g);
  const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), M.black); spike.position.y = 0.04; g.add(spike);
  const dir = new THREE.Vector3().subVectors(target, base.clone().add(new THREE.Vector3(0, 0.12, 0))).normalize();
  const head = new THREE.Group(); head.position.y = 0.12; head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(head);
  const body = new THREE.Mesh(stakeBody, M.black); body.castShadow = true; head.add(body);
  const visor = new THREE.Mesh(stakeVisor, M.black); visor.position.y = 0.115; head.add(visor);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), M.lens); lens.position.y = 0.087; lens.rotation.x = -Math.PI / 2; head.add(lens);
  const lensPos = base.clone().add(new THREE.Vector3(0, 0.12, 0)).addScaledVector(dir, 0.09);
  const S = new THREE.SpotLight(K3000, 0, 14, 18 * D2R, 0.45, 2);
  S.userData.k = Math.min(1, Math.pow(lensPos.distanceTo(target) / 2.6, 2));
  S.position.copy(lensPos); S.target.position.copy(target); world.add(S); world.add(S.target); spots.push(S);
  // cono visible del haz 36°
  const L = Math.min(3.2, lensPos.distanceTo(target) * 1.25);
  const cg = new THREE.ConeGeometry(L * Math.tan(18 * D2R), L, 32, 1, true); cg.translate(0, -L / 2, 0);
  const cm = new THREE.MeshBasicMaterial({ color: K3000, alphaMap: beamTex, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(cg, cm); cone.position.copy(lensPos); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); world.add(cone); beams.push(cone);
}

// ---------- tomacorrientes TE ----------
function socket(rW, dir, th) {
  const p = polar(rW + dir * 0.006, th, (BACK_TOP + WALL_H) / 2 + 0.005);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.012), M.socket); m.position.copy(p); m.lookAt(polar(rW + dir * 2, th, p.y)); world.add(m);
}

// ---------- etiquetas ----------
const labels = [];
function label(text, p) { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = text; const o = new CSS2DObject(d); o.position.copy(p); scene.add(o); labels.push(o); }

// ================== MODELO 10 x 10 m ==================
// Banca central (Jardinera 1): muro r = 0.95, asiento hacia afuera hasta r = 1.75 (Ø 3.50)
const RC = 0.95, RCS = RC + D;
bench(RC, +1, 0, 360, 4);
wall(RC, +1, 0, 360);
ring(0.001, SOIL_H, RC - WALL_T, SOIL_H, 0, 360, M.grass, 64);
[45, 135, 225, 315].forEach(th => socket(RC, +1, th));
tree(new THREE.Vector3(0, SOIL_H, 0), 3.0, 0.6);
for (let i = 0; i < 3; i++) grassTuft(polar(0.55, i * 120 + 30, SOIL_H), 0.75);
for (let i = 0; i < 3; i++) stake(polar(0.55, 90 + i * 120, SOIL_H), polar(0.1, 90 + i * 120, 2.4));
// Pasillo anular libre 1.20 m (r 1.75–2.95). Banca en arco: respaldo r = 3.75, asiento mira al centro (r 2.95–3.75)
// Jardinera en arco: suelo r 3.90–4.80 (alcorques 0.90 m), muro exterior hasta r = 4.95
const RI = RCS + 1.20 + D, RPI = RI + WALL_T, RPO = RPI + 0.90, RO = RPO + WALL_T, RP = (RPI + RPO) / 2;
for (const s of [+1, -1]) {
  const a = s > 0 ? 25 : -155, b = s > 0 ? 155 : -25;
  bench(RI, -1, a, b, 3); wall(RI, -1, a, b);
  ring(RO, 0, RO, WALL_H, a, b, M.concrete); ring(RO, WALL_H, RPO, WALL_H, a, b, M.concrete); ring(RPO, WALL_H, RPO, SOIL_H - 0.05, a, b, M.concrete);
  ring(RO + 0.02, WALL_H + 0.02, RPO - 0.02, WALL_H + 0.05, a, b, M.metal);
  for (const th of [a, b]) cap([[0, 0], [RO - RI, 0], [RO - RI, WALL_H], [0, WALL_H]], u => RI + u, th, M.concrete);
  ring(RPI, SOIL_H, RPO, SOIL_H, a, b, M.grass);
  const dth = 0.62 / RP / D2R;
  for (const th of [s * 60, s * 120]) {
    treePit(polar(RP, th), th); tree(polar(RP, th, SOIL_H), 3.2 + rnd() * 0.4, 0.62);
    stake(polar(RP, th - dth, SOIL_H), polar(RP, th - dth * 0.15, 3.0));
    stake(polar(RP, th + dth, SOIL_H), polar(RP, th + dth * 0.15, 3.0));
  }
  for (const [th, k] of [[a + 5, 1], [b - 5, -1]]) {
    shrub(polar(RP, th + 2.5 * k, SOIL_H), 0.4, 5); // arbusto reducido para dejar libre el dado D2/D4/D5/D6
    stake(polar(RP, th, SOIL_H), polar(RP, th + 6 * k, 1.8));
  }
  shrub(polar(RP, s * 90 + 11, SOIL_H), 0.45, 5); shrub(polar(RP, s * 90 - 11, SOIL_H), 0.45, 5); // centro libre para D1/D3
  [(a + b) / 2 - 25, (a + b) / 2 + 25].forEach(th => socket(RI, -1, th));
}
// ---------- v5.1: dados de concreto 0.50 x 0.50 m para estructura metálica (D1–D6, ver lienzo v5.1) ----------
// En el eje de la jardinera (r = RP), orientados según el arco; sobresalen 0.15 m sobre el jardín, con placa base de acero.
const DADOS = [['D1', 90], ['D2', 139.1], ['D3', -90], ['D4', -139.1], ['D5', 40.9], ['D6', -40.9]];
const DADO_TOP = SOIL_H + 0.15, dadoGeo = new THREE.BoxGeometry(0.5, DADO_TOP - SOIL_H + 0.10, 0.5), plateGeo = new THREE.BoxGeometry(0.30, 0.012, 0.30), boltGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.05, 6);
for (const [n, th] of DADOS) {
  const g = new THREE.Group(); g.position.copy(polar(RP, th)); g.rotation.y = th * D2R; world.add(g);
  const c = new THREE.Mesh(dadoGeo, M.concrete); c.position.y = (DADO_TOP + SOIL_H - 0.10) / 2; c.castShadow = c.receiveShadow = true; g.add(c);
  const pl = new THREE.Mesh(plateGeo, M.metal); pl.position.y = DADO_TOP + 0.006; pl.castShadow = true; g.add(pl);
  for (const [bx, bz] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) { const b = new THREE.Mesh(boltGeo, M.metal); b.position.set(bx, DADO_TOP + 0.03, bz); g.add(b); }
  { const p = polar(RP, th, DADO_TOP + 0.35); label(`${n} · dado 50×50`, p); }
}
// ---------- v5.2: techo sol y sombra sobre los dados D1–D6 ----------
// Columnas tubo 4"x4" gris grafito sobre la placa de cada dado; viga curva principal en el eje de la jardinera (r = RP),
// vigas radiales en voladizo hasta r = 2.65 (sombra sobre los asientos) y borde exterior r = 4.85.
// Cobertura: listones de madera en las bahías de los árboles y policarbonato transparente en extremos y centro.
// Pase libre de Ø 1.50 m alrededor de cada árbol de alcorque. Medidas en layout.py (TECHO, techo_metricas()).
const TECHO = { H: 2.90, COL: 0.10, RIN: 2.65, ROUT: 4.85, EXT: 8.9, HUECO: 0.75 };
const roof = new THREE.Group(); world.add(roof);
const roofMetal = new THREE.MeshStandardMaterial({ color: 0x2e3135, roughness: 0.45, metalness: 0.65, side: THREE.DoubleSide }), roofWood = new THREE.MeshStandardMaterial({ color: 0xa8713f, roughness: 0.75 }), roofGlass = new THREE.MeshStandardMaterial({ color: 0xe8f3f8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
const roofTrees = [60, 120, -60, -120].map(t => polar(RP, t, 0));
const inHole = (r, th) => { const p = polar(r, th, 0); return roofTrees.some(q => Math.hypot(p.x - q.x, p.z - q.z) < TECHO.HUECO); };
function freeRuns(f, lo, hi, step) { // tramos de [lo,hi] donde f(v) es falso
  const out = []; let s = null;
  for (let v = lo; v <= hi + 1e-9; v += step) { const h = f(Math.min(v, hi)); if (!h && s === null) s = v; if (h && s !== null) { out.push([s, v - step]); s = null; } }
  if (s !== null) out.push([s, hi]); return out.filter(([a, b]) => b - a > step);
}
function roofRing(r1, h1, r2, h2, a, b, shadow = true) { const m = ring(r1, h1, r2, h2, a, b, roofMetal); m.castShadow = shadow; roof.add(m); }
function curvedBeam(r, w, h, yb, a, b) {
  for (const [p, q] of freeRuns(th => inHole(r, th), a, b, 0.25)) {
    roofRing(r - w / 2, yb, r + w / 2, yb, p, q); roofRing(r - w / 2, yb + h, r + w / 2, yb + h, p, q, false);
    roofRing(r - w / 2, yb, r - w / 2, yb + h, p, q, false); roofRing(r + w / 2, yb, r + w / 2, yb + h, p, q);
  }
}
const unitBox = new THREE.BoxGeometry(1, 1, 1), _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rs = new THREE.Vector3(), _ry = new THREE.Vector3(0, 1, 0);
function radialMatrix(ra, rb, th, y, h, w) { _rq.setFromAxisAngle(_ry, th * D2R); _rs.set(rb - ra, h, w); return new THREE.Matrix4().compose(polar((ra + rb) / 2, th, y), _rq, _rs); }
const beamMs = [], slatMs = [];
for (const s of [1, -1]) {
  const cs = DADOS.map(d => d[1]).filter(t => Math.sign(t) === s).sort((x, y) => x - y);
  const a = cs[0] - TECHO.EXT, b = cs[2] + TECHO.EXT, st = (cs[1] - cs[0]) / 3;
  const edges = [a, cs[0], cs[0] + st, cs[0] + 2 * st, cs[1], cs[1] + st, cs[1] + 2 * st, cs[2], b];
  curvedBeam(RP, 0.10, 0.20, TECHO.H, a, b);                       // viga principal sobre columnas
  curvedBeam(TECHO.RIN + 0.04, 0.08, 0.12, TECHO.H + 0.08, a, b);  // borde interior (sobre el pasillo)
  curvedBeam(TECHO.ROUT - 0.04, 0.08, 0.12, TECHO.H + 0.08, a, b); // borde exterior
  for (const th of edges) for (const [ra, rb] of freeRuns(r => inHole(r, th), TECHO.RIN, TECHO.ROUT, 0.02)) beamMs.push(radialMatrix(ra, rb, th, TECHO.H + 0.12, 0.16, 0.08));
  for (let k = 0; k < 8; k++) {
    const t0 = edges[k], t1 = edges[k + 1];
    if (k === 0 || k === 3 || k === 4 || k === 7) { // policarbonato transparente
      const g = new THREE.RingGeometry(TECHO.RIN, TECHO.ROUT, 24, 1, t0 * D2R, (t1 - t0) * D2R);
      const m = new THREE.Mesh(g, roofGlass); m.rotation.x = -Math.PI / 2; m.position.y = TECHO.H + 0.205; m.renderOrder = 2; roof.add(m);
    } else { // listones de madera radiales, paso ≈ 0.11 m a radio medio
      const n = Math.max(2, Math.round((t1 - t0) * D2R * 3.75 / 0.11));
      for (let i = 0; i < n; i++) { const th = t0 + (i + 0.5) * (t1 - t0) / n; for (const [ra, rb] of freeRuns(r => inHole(r, th), TECHO.RIN, TECHO.ROUT, 0.02)) slatMs.push(radialMatrix(ra, rb, th, TECHO.H + 0.235, 0.07, 0.045)); }
    }
  }
}
function roofInst(list, mat) { const im = new THREE.InstancedMesh(unitBox, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; roof.add(im); return im; }
roofInst(beamMs, roofMetal); roofInst(slatMs, roofWood);
for (const q of roofTrees) { const c = new THREE.Mesh(new THREE.TorusGeometry(TECHO.HUECO, 0.04, 4, 32), roofMetal); c.rotation.x = Math.PI / 2; c.position.set(q.x, TECHO.H + 0.14, q.z); roof.add(c); } // aro de pase de árbol
for (const [n, th] of DADOS) { // columnas sobre la placa del dado
  const y0 = DADO_TOP + 0.012, c = new THREE.Mesh(unitBox, roofMetal); c.scale.set(TECHO.COL, TECHO.H - y0, TECHO.COL);
  c.position.copy(polar(RP, th, (y0 + TECHO.H) / 2)); c.rotation.y = th * D2R; c.castShadow = c.receiveShadow = true; roof.add(c);
}
buildInstances();
label('Banca central Ø 3.50 m', new THREE.Vector3(0, 2.0, 0));
label('Banca en arco · Jardinera norte', polar(RP, 90, 1.6)); label('Banca en arco · Jardinera sur', polar(RP, -90, 1.6));
label('Acceso este', polar(4.3, 0, 0.3)); label('Acceso oeste', polar(4.3, 180, 0.3));
label('Pasaje 1.20 m', polar(2.35, -45, 0.15));

// ---------- contexto: DOLLARCITY al norte (borde inclinado 17°) y pasajes del C.C. ----------
// En planta: la esquina NO de la plaza queda a ≈2.6 m del frente de DOLLARCITY. Medidas aproximadas (digitalizado desde foto).
const DA = 17.1 * D2R, GAP = 2.6;
const dirE = new THREE.Vector3(Math.cos(DA), 0, -Math.sin(DA));   // a lo largo del frente
const nS = new THREE.Vector3(Math.sin(DA), 0, Math.cos(DA));      // normal hacia la plaza
const F0 = new THREE.Vector3(-5, 0, -5).addScaledVector(nS, -GAP);
const bldg = new THREE.Group(); scene.add(bldg);
bldg.position.copy(F0); bldg.rotation.y = DA;
const DL = 34, DH = 6.5, DD = 14;
const body = new THREE.Mesh(new THREE.BoxGeometry(DL, DH, DD), new THREE.MeshStandardMaterial({ color: 0xe9e6e0, roughness: 0.85 }));
body.position.set(4, DH / 2, -DD / 2); body.castShadow = body.receiveShadow = true; bldg.add(body);
const winMat = new THREE.MeshStandardMaterial({ color: 0x1f2a33, emissive: new THREE.Color(1, 0.93, 0.8), emissiveIntensity: 0, roughness: 0.15, metalness: 0.3 });
const glass = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.0), winMat); glass.position.set(4, 1.6, 0.02); bldg.add(glass);
for (let i = -5; i <= 6; i++) { const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, 0.06), M.metal); mul.position.set(4 + i * 2 - 1, 1.6, 0.04); bldg.add(mul); }
const signTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#0a7a3d'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = 'bold 86px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DOLLARCITY', w / 2, h / 2 + 4); });
const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: new THREE.Color(1, 1, 1), emissiveMap: signTex, emissiveIntensity: 0, roughness: 0.5 });
const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.25), signMat); sign.position.set(4, 4.2, 0.03); bldg.add(sign);
const band = new THREE.Mesh(new THREE.BoxGeometry(DL, 0.5, 0.1), new THREE.MeshStandardMaterial({ color: 0x0a7a3d, roughness: 0.6 })); band.position.set(4, 3.35, 0.05); bldg.add(band);
// franja de separación / circulación (rayada) entre DOLLARCITY y la plaza
const hatchTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#f2f1ee'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9aa3ad'; g.lineWidth = 6; for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * w / 2, h); g.lineTo(i * w / 2 + w, 0); g.stroke(); } }, [1, 1]);
const SEPL = 18; hatchTex.repeat.set(SEPL / 1.0, GAP / 1.0);
const sep = flat(new THREE.PlaneGeometry(SEPL, GAP), hatchTex, 0.006, 1, 0.5);
sep.rotation.order = 'YXZ'; sep.rotation.y = DA; sep.rotation.x = -Math.PI / 2;
sep.position.copy(F0).addScaledVector(dirE, 5.5).addScaledVector(nS, GAP / 2); sep.position.y = 0.006;
label('DOLLARCITY', F0.clone().addScaledVector(dirE, 4).add(new THREE.Vector3(0, 5.4, 0)));
label('Separación / circulación ≈ 2.6 m', F0.clone().addScaledVector(dirE, 1.6).addScaledVector(nS, GAP / 2).setY(0.25));
label('Pasajes de circulación interna', new THREE.Vector3(7.6, 0.2, 3.5));
// (sin volúmenes de locales de contexto: alrededor de la plaza solo quedan los pasajes abiertos)

// ---------- cielo y luces ----------
const skyU = { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float t = clamp(vP.y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(bot,top,pow(t,0.7)),1.0); }'
}));
scene.add(sky);
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true; sun.shadow.mapSize.set(HQ ? 4096 : isMobile ? 1024 : 2048, HQ ? 4096 : isMobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 80 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
scene.add(sun); scene.add(sun.target);

// ---------- postproceso ----------
const composer = new EffectComposer(renderer);
composer.setPixelRatio(DPR); composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.9, 0.55, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let mode = 'noche';
function setMode(m) {
  mode = m; const night = m === 'noche';
  scene.fog = new THREE.Fog(night ? 0x0b1220 : 0xcfdcea, 35, 140);
  skyU.top.value.set(night ? 0x02040c : 0x5d8fd0); skyU.bot.value.set(night ? 0x1a2236 : 0xdfe9f3);
  hemi.color.set(night ? 0x5a6f9a : 0xcfe3ff); hemi.groundColor.set(night ? 0x0e0c0a : 0x7a6a55); hemi.intensity = night ? 1.1 : 1.1;
  sun.color.set(night ? 0x9fb4ff : 0xfff1dc); sun.intensity = night ? 0.35 : 3.2;
  sun.position.set(night ? -10 : 12, night ? 22 : 20, night ? -8 : 9);
  renderer.toneMappingExposure = night ? 1.3 : 0.95;
  spots.forEach(s => s.intensity = night ? 90 * s.userData.k : 0);
  stripLights.forEach(l => l.intensity = night ? 0.25 : 0);
  beams.forEach(b => b.visible = night);
  glowMeshes.forEach(g => g.visible = night);
  M.led.color.copy(K2300).multiplyScalar(night ? 5.5 : 1.1);
  M.lens.color.copy(K3000).multiplyScalar(night ? 9 : 0.2);
  M.recess.emissiveIntensity = night ? 0.22 : 0;
  winMat.emissiveIntensity = night ? 0.35 : 0; signMat.emissiveIntensity = night ? 0.9 : 0;
  bloom.strength = night ? 0.7 : 0.08;
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
}

const VIEWS = {
  aerea: { p: [7.5, 13.5, 12.5], t: [0, 0, -1.2], fov: 45 },
  bancas: { p: polar(2.35, -160, 1.5).toArray(), t: polar(3.2, -70, 0.5).toArray(), fov: 58 },
  estacas: { p: polar(6.2, 12, 1.7).toArray(), t: polar(4.35, 60, 1.3).toArray(), fov: 55 },
  central: { p: [2.9, 1.55, 2.3], t: [0, 0.7, 0], fov: 52 },
  dollarcity: { p: [6.5, 3.4, 10.5], t: [-1, 1.6, -5.5], fov: 50 },
  techo: { p: polar(2.3, 62, 1.6).toArray(), t: polar(3.6, 118, 2.3).toArray(), fov: 62 },
};
function setView(v) {
  let V = VIEWS[v] || VIEWS.aerea;
  if (Q.get('cam')) V = { p: Q.get('cam').split(',').map(Number), t: Q.get('tgt').split(',').map(Number), fov: +(Q.get('fov') || 50) };
  camera.position.set(...V.p); controls.target.set(...V.t);
  if (camera.aspect < 1 && v === 'aerea' && !Q.get('cam')) camera.position.sub(controls.target).multiplyScalar(1.9).add(controls.target); camera.fov = V.fov; camera.updateProjectionMatrix(); controls.update();
  document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
}
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
document.querySelectorAll('#views button').forEach(b => b.onclick = () => setView(b.dataset.view));
let showLabels = Q.get('labels') === '1';   // etiquetas ocultas por defecto
const btnL = document.getElementById('btnLabels');
function applyLabels() { labels.forEach(l => l.visible = showLabels); btnL.classList.toggle('on', showLabels); }
btnL.onclick = () => { showLabels = !showLabels; applyLabels(); };
// panel de controles oculto por defecto; se abre con el botón ⚙
const panel = document.getElementById('panel'), menuBtn = document.getElementById('menuBtn');
function setPanel(open) { panel.hidden = !open; menuBtn.classList.toggle('on', open); menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.setAttribute('aria-label', open ? 'Ocultar controles' : 'Mostrar controles'); }
menuBtn.addEventListener('click', e => { e.preventDefault(); setPanel(panel.hidden); });
setPanel(Q.get('panel') === '1');
// techo sol y sombra: activo por defecto (?techo=0 lo apaga)
let roofOn = Q.get('techo') !== '0';
const btnRoof = document.getElementById('btnRoof');
function applyRoof() { roof.visible = roofOn; btnRoof.classList.toggle('on', roofOn); }
btnRoof.onclick = () => { roofOn = !roofOn; applyRoof(); };
applyRoof();
window.__roof = () => roof.visible;
const info = document.getElementById('info');
document.getElementById('btnInfo').onclick = () => info.hidden = !info.hidden;
document.getElementById('closeInfo').onclick = () => info.hidden = true;
setMode(Q.get('mode') === 'noche' ? 'noche' : 'dia'); /* día por defecto */ setView(Q.get('view') || 'aerea'); applyLabels();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); labelRenderer.setSize(innerWidth, innerHeight);
});
let frames = 0;
renderer.setAnimationLoop(() => {
  controls.update(); composer.render(); labelRenderer.render(scene, camera);
  if (++frames === 3) window.__ready = true;
});
