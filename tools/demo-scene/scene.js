// Procedural "Palm Grove" community used to produce demo orbit frames and ID masks.
// In production these two passes come from 3ds Max + Corona: a beauty pass and an
// Object ID / Multimatte pass rendered from the same 36 orbit cameras.
import * as THREE from 'three';

// deterministic randomness so the demo renders identically every time
let seed = 2026;
Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const W = 1920;
const H = 1080;

const params = new URLSearchParams(location.search);
const layoutUrl = params.get('layout') || '/projects/demo/source/layout.json';

const beauty = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
beauty.setPixelRatio(1);
beauty.setSize(W, H);
beauty.shadowMap.enabled = true;
beauty.shadowMap.type = THREE.PCFSoftShadowMap;
beauty.toneMapping = THREE.ACESFilmicToneMapping;
beauty.toneMappingExposure = 1.05;
beauty.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(beauty.domElement);

// Mask renderer: no anti-aliasing, linear output, so every pixel is an exact ID colour.
const mask = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
mask.setPixelRatio(1);
mask.setSize(W, H);
mask.outputColorSpace = THREE.LinearSRGBColorSpace;
mask.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const SKY = new THREE.Color('#cddfea');
scene.background = SKY;
scene.fog = new THREE.Fog('#d6e3ea', 1100, 2600);

const camera = new THREE.PerspectiveCamera(30, W / H, 10, 6000);

// ---------------------------------------------------------------- materials
function noiseTexture(base, spread, size = 512, repeat = 6) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const v = (Math.random() - 0.5) * spread;
    g.fillStyle = v > 0 ? `rgba(255,250,240,${v})` : `rgba(120,95,60,${-v})`;
    const r = 1 + Math.random() * 5;
    g.beginPath();
    g.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const M = {
  sand: new THREE.MeshStandardMaterial({ map: noiseTexture('#d9c6a0', 0.06, 512, 16), roughness: 1 }),
  site: new THREE.MeshStandardMaterial({ color: '#e6dcc6', roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ map: noiseTexture('#7d9852', 0.2, 256, 4), roughness: 1 }),
  lawn: new THREE.MeshStandardMaterial({ color: '#8fa862', roughness: 1 }),
  road: new THREE.MeshStandardMaterial({ color: '#56595e', roughness: 0.95 }),
  walk: new THREE.MeshStandardMaterial({ color: '#d4cbbb', roughness: 1 }),
  paving: new THREE.MeshStandardMaterial({ color: '#cfc3ad', roughness: 1 }),
  wall: new THREE.MeshStandardMaterial({ color: '#f2ede4', roughness: 0.85 }),
  wallWarm: new THREE.MeshStandardMaterial({ color: '#e9dcc8', roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: '#c9b89b', roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: '#50687a', roughness: 0.18, metalness: 0.55 }),
  glassDark: new THREE.MeshStandardMaterial({ color: '#2f3d49', roughness: 0.2, metalness: 0.5 }),
  water: new THREE.MeshStandardMaterial({ color: '#3f9bb8', roughness: 0.08, metalness: 0.35 }),
  lagoon: new THREE.MeshStandardMaterial({ color: '#2f8aa6', roughness: 0.1, metalness: 0.4 }),
  trunk: new THREE.MeshStandardMaterial({ color: '#8a7358', roughness: 1 }),
  frond: new THREE.MeshStandardMaterial({ color: '#4d7438', roughness: 0.9 }),
  canopy: new THREE.MeshStandardMaterial({ color: '#5f8443', roughness: 0.9 }),
  field: new THREE.MeshStandardMaterial({ color: '#6f9a4a', roughness: 1 }),
  shade: new THREE.MeshStandardMaterial({ color: '#f5f2ec', roughness: 0.7, side: THREE.DoubleSide }),
};

function box(w, h, d, mat, x, y, z, id) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = h > 0.6;
  m.receiveShadow = true;
  if (id) m.userData.id = id;
  scene.add(m);
  return m;
}

function flat(w, d, mat, x, z, y = 0.02, id) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  if (id) m.userData.id = id;
  scene.add(m);
  return m;
}

function disc(r, mat, x, z, y, id, inner = 0) {
  const g = inner > 0 ? new THREE.RingGeometry(inner, r, 96) : new THREE.CircleGeometry(r, 96);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  if (id) m.userData.id = id;
  scene.add(m);
  return m;
}

// ---------------------------------------------------------------- builders
function apartmentBlock(b, fh) {
  const { id, x, z, w, d, floors } = b;
  // ground floor: recessed glass lobby with a stone plinth
  box(w, 0.6, d, M.stone, x, 0, z, id);
  box(w - 2, fh - 0.6, d - 2, M.glassDark, x, 0.6, z, id);
  for (let f = 1; f < floors; f++) {
    const y = f * fh;
    box(w, 0.45, d, M.wall, x, y - 0.45, z, id); // slab edge
    box(w - 1.2, fh - 0.45, d - 1.2, M.glass, x, y, z, id);
    // balconies on the long facades
    box(w - 6, 0.25, 1.6, M.wall, x, y + 0.9, z - d / 2 - 0.4, id);
    box(w - 6, 0.25, 1.6, M.wall, x, y + 0.9, z + d / 2 + 0.4, id);
  }
  const top = floors * fh;
  box(w, 0.6, d, M.wall, x, top - 0.45, z, id);
  box(w, 1.1, 0.4, M.wall, x, top, z - d / 2 + 0.2, id);
  box(w, 1.1, 0.4, M.wall, x, top, z + d / 2 - 0.2, id);
  box(0.4, 1.1, d, M.wall, x - w / 2 + 0.2, top, z, id);
  box(0.4, 1.1, d, M.wall, x + w / 2 - 0.2, top, z, id);
  // vertical fins
  const fins = 9;
  for (let i = 0; i <= fins; i++) {
    const fx = x - w / 2 + (i * w) / fins;
    box(0.7, top - fh, 0.9, M.wall, fx, fh, z - d / 2, id);
    box(0.7, top - fh, 0.9, M.wall, fx, fh, z + d / 2, id);
  }
  box(0.9, top - fh, d, M.wall, x - w / 2, fh, z, id);
  box(0.9, top - fh, d, M.wall, x + w / 2, fh, z, id);
  // roof plant and pergola
  box(10, 2.4, 6, M.wallWarm, x + w / 2 - 9, top, z, id);
  box(14, 0.3, 8, M.shade, x - w / 4, top + 2.8, z, id);
}

function tower(t, fh) {
  const { id, x, z, w, d, floors } = t;
  box(w + 6, 1, d + 6, M.stone, x, 0, z, id);
  box(w - 2, fh * 2, d - 2, M.glassDark, x, 1, z, id);
  for (let f = 2; f < floors; f++) {
    const y = f * fh + 1;
    box(w, 0.5, d, M.wall, x, y - 0.5, z, id);
    box(w - 1, fh - 0.5, d - 1, f % 2 ? M.glass : M.glass, x, y, z, id);
  }
  const top = floors * fh + 1;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(2.4, top - 1, 2.4, M.wall, x + (dx * (w - 2.4)) / 2, 1, z + (dz * (d - 2.4)) / 2, id);
  }
  box(w - 8, 7, d - 8, M.wall, x, top - 0.5, z, id);
  box(w + 1, 0.8, d + 1, M.wall, x, top + 6.5, z, id);
}

function villa(v, idForPlot) {
  const { id, x, z, w, d, facing } = v;
  const front = -facing; // -1 => front faces -z
  // plot: garden + paving belong to the villa ID so the whole plot is clickable
  flat(w - 1.2, d - 1.2, M.lawn, x, z, 0.06, idForPlot);
  flat(5, 9, M.paving, x - w / 2 + 4.5, z + front * (d / 2 - 5.2), 0.08, idForPlot);
  // boundary wall
  box(w - 0.6, 1.4, 0.3, M.wallWarm, x, 0, z - front * (d / 2 - 0.3), id); // back wall
  box(0.3, 1.4, d - 0.6, M.wallWarm, x - w / 2 + 0.3, 0, z, id);
  box(0.3, 1.4, d - 0.6, M.wallWarm, x + w / 2 - 0.3, 0, z, id);
  const five = v.type === 'V5';
  const bw = five ? 17 : 15;
  const bd = five ? 12.5 : 11;
  const bz = z + front * 1.2;
  box(bw, 3.8, bd, M.wall, x + 0.5, 0, bz, id);
  box(bw * 0.68, 3.4, bd * 0.78, M.wall, x + (five ? -1.5 : -1), 3.8, bz - front * 0.8, id);
  box(bw * 0.68 + 0.4, 0.5, bd * 0.78 + 0.4, M.wallWarm, x + (five ? -1.5 : -1), 7.2, bz - front * 0.8, id);
  box(bw - 3, 0.35, 2.6, M.wall, x + 2, 3.8, bz + front * (bd / 2 + 1.1), id); // canopy
  box(bw * 0.5, 2.2, 0.2, M.glassDark, x + 0.5, 0.8, bz + front * (bd / 2 + 0.05), id);
  box(bw * 0.4, 1.8, 0.2, M.glassDark, x - 1, 4.6, bz - front * 0.8 + front * (bd * 0.39 + 0.05), id);
  // private pool in the back garden
  box(7, 0.25, 3.2, M.water, x + 3, 0.02, z - front * (d / 2 - 4.5), id);
  box(8.4, 0.18, 4.6, M.paving, x + 3, 0.0, z - front * (d / 2 - 4.5), id);
}

// ---------------------------------------------------------------- trees (instanced, occluders only)
const palms = [];
const rounds = [];
function palmLine(x0, z0, x1, z1, step, jitter = 0) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.floor(len / step);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    palms.push([x0 + (x1 - x0) * t + (Math.random() - 0.5) * jitter, z0 + (z1 - z0) * t + (Math.random() - 0.5) * jitter]);
  }
}

function buildTrees() {
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 9, 6);
  trunkGeo.translate(0, 4.5, 0);
  const crownGeo = new THREE.SphereGeometry(3.4, 10, 6);
  crownGeo.scale(1, 0.42, 1);
  crownGeo.translate(0, 9.3, 0);
  const roundGeo = new THREE.SphereGeometry(3.2, 10, 8);
  roundGeo.translate(0, 4.6, 0);
  const stemGeo = new THREE.CylinderGeometry(0.25, 0.35, 3.4, 5);
  stemGeo.translate(0, 1.7, 0);

  const trunks = new THREE.InstancedMesh(trunkGeo, M.trunk, palms.length);
  const crowns = new THREE.InstancedMesh(crownGeo, M.frond, palms.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  palms.forEach(([x, z], i) => {
    const s = 0.85 + Math.random() * 0.35;
    q.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI, 0));
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m);
    crowns.setMatrixAt(i, m);
  });
  const stems = new THREE.InstancedMesh(stemGeo, M.trunk, rounds.length);
  const heads = new THREE.InstancedMesh(roundGeo, M.canopy, rounds.length);
  rounds.forEach(([x, z], i) => {
    const s = 0.7 + Math.random() * 0.5;
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    stems.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
  });
  for (const im of [trunks, crowns, stems, heads]) {
    im.castShadow = true;
    im.receiveShadow = true;
    scene.add(im);
  }
}

// ---------------------------------------------------------------- scene
let idColors = {};
function build(L) {
  idColors = L.idColors;
  const fh = L.floorHeight;

  flat(4000, 4000, M.sand, 0, 0, 0);
  flat(500, 500, M.site, 0, 0, 0.01);

  for (const r of L.roads) {
    flat(r.w + 7, r.d + 7, M.walk, r.x, r.z, 0.03);
  }
  for (const r of L.roads) {
    flat(r.w, r.d, M.road, r.x, r.z, 0.05);
  }

  // landscape: apartment courtyard, south linear park, villa street verges
  flat(250, 64, M.grass, -95, -122, 0.04);
  flat(440, 26, M.grass, 10, 211, 0.04);

  for (const a of L.apartments) apartmentBlock(a, fh);
  for (const t of L.towers) tower(t, fh);
  for (const v of L.villas) villa(v, v.id);

  for (const am of L.amenities) {
    const id = am.id;
    if (id === 'park') {
      const [px, pz, r] = am.lagoon;
      disc(r + 26, M.grass, px, pz, 0.06, id);
      disc(r + 7, M.walk, px, pz, 0.07, id, r + 3);
      disc(r, M.lagoon, px, pz, 0.09, id);
      box(9, 0.6, 9, M.paving, px - r * 0.35, 0.05, pz + r * 0.15, id); // island deck
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        palms.push([px + Math.cos(a) * (r + 14), pz + Math.sin(a) * (r + 14)]);
      }
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = r + 18 + Math.random() * 6;
        rounds.push([px + Math.cos(a) * rr, pz + Math.sin(a) * rr]);
      }
      continue;
    }
    const [x, z, w, d, h] = am.box;
    if (id === 'pool') {
      box(w + 10, 0.2, d + 10, M.paving, x, 0.05, z, id);
      box(w, 0.35, d, M.water, x, 0.1, z, id);
      for (let i = 0; i < 6; i++) box(2.2, 0.3, 1, M.shade, x - w / 2 + 3 + i * 5, 0.3, z + d / 2 + 3, id);
      continue;
    }
    if (id === 'school') {
      box(w, h, 14, M.wallWarm, x, 0, z - d / 2 + 7, id);
      box(14, h, d, M.wallWarm, x - w / 2 + 7, 0, z, id);
      box(w - 8, 0.5, 14.8, M.wall, x + 4, h, z - d / 2 + 7, id);
      flat(52, 30, M.field, x + 2, z + d / 2 + 22, 0.07, id);
      flat(48, 0.6, M.wall, x + 2, z + d / 2 + 22, 0.08, id);
      continue;
    }
    if (id === 'retail') {
      box(w, h, d, M.wallWarm, x, 0, z, id);
      box(w - 2, h * 0.55, 0.3, M.glassDark, x, 0.4, z - d / 2 - 0.1, id);
      box(w + 2, 0.4, 5, M.shade, x, h * 0.62, z - d / 2 - 2.5, id);
      flat(w + 6, 14, M.paving, x, z - d / 2 - 9, 0.07, id);
      continue;
    }
    // clubhouse
    box(w, 1, d, M.stone, x, 0, z, id);
    box(w - 3, h - 1, d - 3, M.glass, x, 1, z, id);
    box(w + 4, 0.6, d + 4, M.wall, x, h, z, id);
  }

  // palms along the spine road, the north-south spine and the ring road
  palmLine(-222, 4, 222, 4, 16);
  palmLine(-222, 26, 222, 26, 16);
  palmLine(69, -222, 69, 2, 16);
  palmLine(91, -222, 91, 2, 16);
  palmLine(-222, -222, 222, -222, 18);
  palmLine(-222, 222, 222, 222, 18);
  palmLine(-222, -210, -222, 210, 18);
  palmLine(222, -210, 222, 210, 18);
  // courtyard and linear park
  for (let i = 0; i < 26; i++) rounds.push([-205 + Math.random() * 220, -150 + Math.random() * 56]);
  for (let i = 0; i < 40; i++) rounds.push([-215 + Math.random() * 430, 202 + Math.random() * 18]);
  // villa street trees
  palmLine(-100, 95, 222, 95, 25);
  palmLine(-100, 179, 222, 179, 25);
  buildTrees();

  const hemi = new THREE.HemisphereLight('#e4eef6', '#b8a684', 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.9);
  sun.position.set(-320, 420, 260);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -340, right: 340, top: 340, bottom: -340, near: 50, far: 1500 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
}

// ---------------------------------------------------------------- render passes
const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
const idMats = new Map();
function idMaterial(id) {
  if (!idMats.has(id)) {
    const hex = idColors[id];
    const c = new THREE.Color();
    c.setRGB(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, THREE.LinearSRGBColorSpace);
    idMats.set(id, new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  }
  return idMats.get(id);
}

function placeCamera(i, n, cfg) {
  const a = cfg.startAngle + (i / n) * Math.PI * 2;
  camera.position.set(Math.sin(a) * cfg.radius + cfg.tx, cfg.height, Math.cos(a) * cfg.radius + cfg.tz);
  // aim slightly in front of the site centre so the near corner is not cropped
  camera.lookAt(Math.sin(a) * cfg.lead + cfg.tx, 0, Math.cos(a) * cfg.lead + cfg.tz);
  camera.updateMatrixWorld();
}

const CAM = { radius: 615, height: 440, lead: 60, startAngle: Math.PI * 0.25, tx: 0, tz: 0 };

window.renderFrame = (i, n) => {
  placeCamera(i, n, CAM);
  beauty.render(scene, camera);
  const beautyUrl = beauty.domElement.toDataURL('image/jpeg', 0.93);

  const saved = new Map();
  scene.traverse((o) => {
    if (o.isMesh) {
      saved.set(o, o.material);
      o.material = o.userData.id ? idMaterial(o.userData.id) : black;
    }
  });
  const bg = scene.background;
  const fog = scene.fog;
  scene.background = new THREE.Color(0, 0, 0);
  scene.fog = null;
  mask.render(scene, camera);
  const maskUrl = mask.domElement.toDataURL('image/png');
  scene.background = bg;
  scene.fog = fog;
  for (const [o, m] of saved) o.material = m;
  return { beauty: beautyUrl, mask: maskUrl };
};

fetch(layoutUrl)
  .then((r) => r.json())
  .then((L) => {
    build(L);
    window.ready = true;
  })
  .catch((e) => {
    window.renderError = String(e);
  });
