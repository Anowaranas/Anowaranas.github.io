// ঢাকার রিকশাওয়ালা v0.4 — Three.js ওয়েব গেম
// v0.4: Kenney City Kit (CC0) বিল্ডিং মডেল + ambientCG Asphalt001 (CC0) রাস্তার টেক্সচার
import * as THREE from './lib/three.module.min.js';
import { KENNEY_MODELS, KENNEY_COLORMAP, ASPHALT_COLOR, ASPHALT_NORMAL } from './assets.js';

const VERSION = 'v0.4';
const BN = '০১২৩৪৫৬৭৮৯';
const toBn = n => String(Math.round(n)).replace(/\d/g, d => BN[d]);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------- Renderer / Scene ----------------
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87c5e8);
scene.fog = new THREE.Fog(0x9fd0ec, 150, 560);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1400);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a9a6a, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.9);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0005;
scene.add(sun); scene.add(sun.target);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------- Real route: Uttara House Building -> Gulistan ----------------
// Real distance ~19.5 km, length scale 1:5 => ~3.9 km in game.
// Road width / lanes / divider / footpath are real metres (1:1).
const ROUTE_POINTS = [
  [0, 0], [22, -350], [45, -700], [12, -1000], [-35, -1300], [-18, -1600],
  [18, -1900], [35, -2200], [12, -2450], [-20, -2700], [-35, -3000],
  [-18, -3300], [12, -3600], [28, -3900]
].map(([x, z]) => new THREE.Vector3(x, 0, z));
const curve = new THREE.CatmullRomCurve3(ROUTE_POINTS, false, 'centripetal', 0.5);
const TRACK_LEN = curve.getLength();
const SAMPLE_STEP = 2;
const N_SAMPLES = Math.floor(TRACK_LEN / SAMPLE_STEP);
const samples = [];
for (let i = 0; i <= N_SAMPLES; i++) {
  const u = Math.min(1, i / N_SAMPLES);
  const pos = curve.getPointAt(u);
  const tan = curve.getTangentAt(u); tan.y = 0; tan.normalize();
  const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
  samples.push({ pos, tan, right, s: i * SAMPLE_STEP });
}
function sampleAt(s) {
  s = clamp(s, 0, TRACK_LEN - 0.01);
  const f = s / SAMPLE_STEP, i = Math.min(Math.floor(f), N_SAMPLES - 1), t = f - i;
  const a = samples[i], b = samples[i + 1];
  return {
    pos: a.pos.clone().lerp(b.pos, t),
    tan: a.tan.clone().lerp(b.tan, t).normalize(),
    right: a.right.clone().lerp(b.right, t).normalize(),
    s
  };
}
function pointAt(s, offset, y = 0) {
  const sm = sampleAt(s);
  return sm.pos.addScaledVector(sm.right, offset).setY(y);
}
// Airport Road: 4+4 lanes x 3.65 m + divider = half width 15.35 m.
// Kazi Nazrul Islam Avenue: 3+3 lanes, half width 11.95 m.
function halfRoad(s) {
  if (s < 2650) return 15.35;
  if (s > 3000) return 11.95;
  return lerp(15.35, 11.95, (s - 2650) / 350);
}
function dividerHalf(s) { return s < 2850 ? 0.75 : 1.0; }
// laneT 0 = leftmost (slow) lane, 1 = lane beside divider (fast)
function laneMag(s, laneT) {
  return lerp(halfRoad(s) - 1.9, dividerHalf(s) + 1.85, laneT);
}
const AREAS = [
  { name: 'উত্তরা', fromS: 0 }, { name: 'বিমানবন্দর', fromS: 620 },
  { name: 'কুড়িল', fromS: 1220 }, { name: 'বনানী', fromS: 1620 },
  { name: 'মহাখালী', fromS: 2020 }, { name: 'জাহাঙ্গীর গেট', fromS: 2380 },
  { name: 'বিজয় সরণি', fromS: 2620 }, { name: 'ফার্মগেট', fromS: 2920 },
  { name: 'কারওয়ান বাজার', fromS: 3080 }, { name: 'বাংলামোটর', fromS: 3240 },
  { name: 'শাহবাগ', fromS: 3390 }, { name: 'টিএসসি · ঢাকা বিশ্ববিদ্যালয়', fromS: 3540 },
  { name: 'প্রেসক্লাব · পল্টন', fromS: 3690 }, { name: 'গুলিস্তান', fromS: 3830 }
];
function areaAt(s) {
  let cur = AREAS[0];
  for (const a of AREAS) if (s >= a.fromS) cur = a;
  return cur.name;
}
const JUNCTIONS = [
  [60, 'হাউস বিল্ডিং মোড়'], [700, 'বিমানবন্দর মোড়'], [1300, 'কুড়িল মোড়'],
  [1750, 'বনানী মোড়'], [2200, 'মহাখালী মোড়'], [2450, 'জাহাঙ্গীর গেট'],
  [2700, 'বিজয় সরণি মোড়'], [3000, 'ফার্মগেট মোড়'], [3150, 'কারওয়ান বাজার মোড়'],
  [3300, 'বাংলামোটর মোড়'], [3460, 'শাহবাগ মোড়'], [3620, 'টিএসসি মোড়'],
  [3760, 'প্রেসক্লাব মোড়'], [3880, 'গুলিস্তান মোড়']
].map(([s, name], i) => ({ s, name, phase: i * 7.3 }));
// main-road signal: green 18s, yellow 3s, red 12s
function signalState(j, nowSec) {
  const t = ((nowSec + j.phase) % 33 + 33) % 33;
  return t < 18 ? 'green' : t < 21 ? 'yellow' : 'red';
}
// chunk visibility: only ~1 km of city around the player is drawn
const CHUNK = 200;
const chunkGroups = new Map();
function chunkGroup(s) {
  const key = Math.floor(clamp(s, 0, TRACK_LEN - 1) / CHUNK);
  if (!chunkGroups.has(key)) {
    const g = new THREE.Group();
    scene.add(g);
    chunkGroups.set(key, g);
  }
  return chunkGroups.get(key);
}
function addChunk(obj, s) { chunkGroup(s).add(obj); return obj; }
function updateChunks(playerS) {
  for (const [key, g] of chunkGroups) {
    g.visible = Math.abs(key * CHUNK + CHUNK / 2 - playerS) < 470;
  }
  for (let i = 0; i < segGroups.length; i++) {
    segGroups[i].visible = Math.abs(i * SEG_LEN + SEG_LEN / 2 - playerS) < SEG_LEN / 2 + 520;
  }
}
// Kenney instanced models live in ~650 m segment groups so only the nearby
// stretch is drawn (keeps phones smooth), same idea as the 200 m chunks.
const SEG_LEN = 650;
const segGroups = [];
function segGroup(s) {
  const i = Math.floor(clamp(s, 0, TRACK_LEN - 1) / SEG_LEN);
  if (!segGroups[i]) { segGroups[i] = new THREE.Group(); scene.add(segGroups[i]); }
  return segGroups[i];
}

// ---------------- Canvas textures ----------------
function makeTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Lane markings only, on a transparent canvas: the real asphalt texture
// (ambientCG, CC0) is drawn as a separate ribbon underneath.
function makeRoadTex(lanes, half, divHalf) {
  const t = makeTex(1024, 512, (g, w, h) => {
    const u = off => (off + half) / (2 * half) * w;
    // divider strip in the middle
    g.fillStyle = '#6b7178';
    g.fillRect(u(-divHalf), 0, u(divHalf) - u(-divHalf), h);
    g.fillStyle = '#ffd54f';
    g.fillRect(u(-divHalf) - 3, 0, 5, h); g.fillRect(u(divHalf) - 2, 0, 5, h);
    // edge lines
    g.fillStyle = '#f5f5f5';
    g.fillRect(u(-half + 0.28) - 3, 0, 6, h); g.fillRect(u(half - 0.28) - 3, 0, 6, h);
    // lane dashes (tile = 24 m, dash ~3.4 m)
    g.fillStyle = '#eeeeee';
    for (const side of [-1, 1]) for (let i = 1; i < lanes; i++) {
      const off = side * (divHalf + i * 3.65);
      g.fillRect(u(off) - 3, 24, 6, 72);
      g.fillRect(u(off) - 3, 280, 6, 72);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const roadTex4 = makeRoadTex(4, 15.35, 0.75);
const roadTex3 = makeRoadTex(3, 11.95, 1.0);

const walkTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b8b2a4'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,85,70,.55)'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke();
    g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke();
  }
  g.fillStyle = '#c62828'; g.fillRect(0, 0, 26, h);
  g.fillStyle = '#f5f5f5'; g.fillRect(26, 0, 26, h);
});
walkTex.wrapS = walkTex.wrapT = THREE.RepeatWrapping;

function buildingTex(base, win) {
  return makeTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, h - 60, 0, h);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,.35)');
    for (let y = 14; y < h - 30; y += 42) for (let x = 14; x < w - 30; x += 42) {
      g.fillStyle = Math.random() < 0.18 ? '#ffe9a8' : win;
      g.fillRect(x, y, 26, 30);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, 26, 7);
    }
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}
const buildingMats = [
  ['#e8dcc8', '#4a6b7c'], ['#d9e4ec', '#3d5a73'], ['#f2d5c4', '#5d6d7e'],
  ['#e6e0d4', '#546e7a'], ['#f6e7c8', '#4e6e5d'], ['#e3d7e8', '#4a5a7c'],
  ['#d7e8d4', '#3f6212'], ['#f0d9d9', '#6d4c41']
].map(([b, w]) => {
  const t = buildingTex(b, w); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshLambertMaterial({ map: t });
});
const roofMat = new THREE.MeshLambertMaterial({ color: 0x8d8577 });

function signTex(text, bg, fg = '#ffffff') {
  return makeTex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 62;
    g.font = `900 ${size}px "Noto Sans Bengali","Hind Siliguri",sans-serif`;
    while (g.measureText(text).width > w - 40 && size > 24) {
      size -= 4; g.font = `900 ${size}px "Noto Sans Bengali","Hind Siliguri",sans-serif`;
    }
    g.fillText(text, w / 2, h / 2 + 3);
  });
}
const SHOP_SIGNS = [
  ['চায়ের দোকান', '#6d4c41'], ['হোটেল আল-মদিনা', '#0b6e4f'], ['ফার্মেসি', '#1565c0'],
  ['মুদি দোকান', '#ef6c00'], ['রেস্টুরেন্ট', '#c62828'], ['মিষ্টির দোকান', '#ad1457'],
  ['বই ঘর', '#4527a0'], ['মোবাইল সার্ভিসিং', '#00695c'], ['সেলুন', '#37474f'],
  ['ব্যাংক', '#1a5c2e'], ['কাপড়ের দোকান', '#7b1fa2'], ['বেকারি', '#8d6e00']
].map(([t, c]) => new THREE.MeshLambertMaterial({ map: signTex(t, c) }));

// --- Dhaka rickshaw folk-art textures (from real rickshaw photos) ---
function drawFlower(g, x, y, r, petal, center) {
  g.fillStyle = petal;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, r * 0.24, a, 0, 7);
    g.fill();
  }
  g.fillStyle = center;
  g.beginPath(); g.arc(x, y, r * 0.34, 0, 7); g.fill();
  g.fillStyle = '#fff8e1';
  g.beginPath(); g.arc(x, y, r * 0.14, 0, 7); g.fill();
}
function drawPeacockEye(g, x, y, r) {
  const rings = ['#ffd54f', '#ef6c00', '#c62828', '#1565c0', '#2e7d32', '#0d47a1'];
  rings.forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath(); g.ellipse(x, y, r * (1 - i * 0.15), r * 1.25 * (1 - i * 0.15), 0, 0, 7); g.fill();
  });
  g.fillStyle = '#e3f2fd';
  g.beginPath(); g.ellipse(x, y - r * 0.18, r * 0.16, r * 0.3, 0, 0, 7); g.fill();
}
function drawPeacock(g, x, y, s, flip) {
  g.save(); g.translate(x, y); g.scale(flip * s, s);
  // fanned tail feathers
  for (let i = -4; i <= 4; i++) {
    const a = -Math.PI / 2 + i * 0.3;
    const tx = Math.cos(a) * 62, ty = Math.sin(a) * 62 + 18;
    g.strokeStyle = '#2e7d32'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 22); g.quadraticCurveTo(tx * 0.5, ty * 0.6, tx, ty); g.stroke();
    drawPeacockEye(g, tx, ty, 13);
  }
  // body, neck, head
  g.fillStyle = '#1565c0';
  g.beginPath(); g.ellipse(0, 26, 17, 24, 0, 0, 7); g.fill();
  g.fillStyle = '#0d47a1';
  g.beginPath(); g.ellipse(4, 30, 11, 17, -0.3, 0, 7); g.fill();
  g.strokeStyle = '#1565c0'; g.lineWidth = 11; g.lineCap = 'round';
  g.beginPath(); g.moveTo(6, 12); g.quadraticCurveTo(20, -6, 17, -24); g.stroke();
  g.fillStyle = '#1565c0';
  g.beginPath(); g.arc(17, -28, 9, 0, 7); g.fill();
  g.strokeStyle = '#ffd54f'; g.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    g.beginPath(); g.moveTo(17, -36); g.lineTo(17 + i * 8, -48); g.stroke();
    g.fillStyle = '#ffd54f';
    g.beginPath(); g.arc(17 + i * 8, -50, 3.4, 0, 7); g.fill();
  }
  g.fillStyle = '#ffb300';
  g.beginPath(); g.moveTo(24, -30); g.lineTo(36, -26); g.lineTo(24, -22); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(19, -30, 3, 0, 7); g.fill();
  g.fillStyle = '#111';
  g.beginPath(); g.arc(20, -30, 1.6, 0, 7); g.fill();
  g.restore();
}
function sequins(g, w, h, n) {
  const cols = ['#ffffff', '#ffd54f', '#f8bbd0', '#b3e5fc'];
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length];
    g.globalAlpha = 0.55 + (i % 5) * 0.1;
    g.beginPath(); g.arc((i * 67) % w, (i * 41) % h, 2.2, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
// Rear art board: peacocks, lotus, Bengali slogan, painted portraits
const rickshawArtTex = makeTex(512, 320, (g, w, h) => {
  g.fillStyle = '#0d47a1'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1565c0'; g.fillRect(14, 14, w - 28, h - 28);
  // floral border
  for (let x = 26; x < w - 10; x += 42) {
    drawFlower(g, x, 26, 13, '#ef5350', '#ffd54f');
    drawFlower(g, x, h - 26, 13, '#ab47bc', '#ffd54f');
  }
  for (let y = 58; y < h - 40; y += 42) {
    drawFlower(g, 26, y, 13, '#ffa726', '#c62828');
    drawFlower(g, w - 26, y, 13, '#26a69a', '#ffd54f');
  }
  g.strokeStyle = '#ffd54f'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
  // slogan banner
  g.fillStyle = '#c62828';
  g.beginPath(); g.roundRect(96, 40, w - 192, 52, 12); g.fill();
  g.strokeStyle = '#ffd54f'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fff8e1'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 36px "Noto Sans Bengali","Hind Siliguri",sans-serif';
  g.fillText('মা-বাবার দোয়া', w / 2, 68);
  // peacocks facing a lotus
  drawPeacock(g, 128, 196, 1.05, 1);
  drawPeacock(g, w - 128, 196, 1.05, -1);
  // lotus
  g.fillStyle = '#ec407a';
  for (const [dx, rot] of [[-44, -0.7], [-22, -0.35], [0, 0], [22, 0.35], [44, 0.7]]) {
    g.save(); g.translate(w / 2 + dx, 238); g.rotate(rot);
    g.beginPath(); g.ellipse(0, -20, 15, 30, 0, 0, 7); g.fill(); g.restore();
  }
  g.fillStyle = '#f8bbd0';
  g.beginPath(); g.ellipse(w / 2, 216, 13, 24, 0, 0, 7); g.fill();
  g.fillStyle = '#2e7d32';
  g.beginPath(); g.ellipse(w / 2 - 52, 248, 34, 11, 0.35, 0, 7); g.fill();
  g.beginPath(); g.ellipse(w / 2 + 52, 248, 34, 11, -0.35, 0, 7); g.fill();
  // painted portraits (folk style) at lower corners
  for (const cx of [74, w - 74]) {
    g.fillStyle = '#ffd54f';
    g.beginPath(); g.ellipse(cx, 262, 30, 38, 0, 0, 7); g.fill();
    g.fillStyle = '#263238';
    g.beginPath(); g.ellipse(cx, 246, 24, 26, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#f2c49b';
    g.beginPath(); g.ellipse(cx, 264, 19, 24, 0, 0, 7); g.fill();
    g.fillStyle = '#263238';
    g.beginPath(); g.arc(cx - 7, 260, 2.6, 0, 7); g.arc(cx + 7, 260, 2.6, 0, 7); g.fill();
    g.strokeStyle = '#c62828'; g.lineWidth = 3;
    g.beginPath(); g.arc(cx, 272, 7, 0.3, Math.PI - 0.3); g.stroke();
    g.fillStyle = '#c62828';
    g.beginPath(); g.arc(cx, 248, 3.4, 0, 7); g.fill();
  }
  sequins(g, w, h, 90);
});
// Hood cloth: dense peacock-eye medallions + flowers on deep red/blue
const hoodTex = makeTex(512, 256, (g, w, h) => {
  g.fillStyle = '#8e1414'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#a51c1c';
  for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 64, h);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 6; col++) {
    const x = 44 + col * 86 + (row % 2) * 42, y = 44 + row * 84;
    drawPeacockEye(g, x % w, y, 30);
    drawFlower(g, (x + 44) % w, y + 40, 17, '#ffd54f', '#c62828');
  }
  g.fillStyle = '#ffd54f'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 9, w, 9);
  g.fillStyle = '#2e7d32'; g.fillRect(0, 12, w, 6); g.fillRect(0, h - 18, w, 6);
  sequins(g, w, h, 160);
});
hoodTex.wrapS = hoodTex.wrapT = THREE.RepeatWrapping;
// Hood side panel medallion
const hoodSideTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#0d47a1'; g.fillRect(0, 0, w, h);
  drawPeacock(g, w / 2, 150, 1.25, 1);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI;
    drawFlower(g, w / 2 + Math.cos(a) * 104, 150 - Math.sin(a) * 104, 15, '#ef5350', '#ffd54f');
  }
  sequins(g, w, h, 60);
});
// Shiny red vinyl seat with seams and buttons
const seatTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b71c1c'; g.fillRect(0, 0, w, h);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,.28)'); grad.addColorStop(0.5, 'rgba(255,255,255,.16)');
  grad.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(60,0,0,.65)'; g.lineWidth = 4;
  for (let x = 42; x < w; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.fillStyle = '#7f0000';
  for (let x = 42; x < w; x += 42) for (let y = 42; y < h; y += 64) {
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
  }
});
seatTex.wrapS = seatTex.wrapT = THREE.RepeatWrapping;
// Painted side panel under the seat
const sidePanelTex = makeTex(512, 192, (g, w, h) => {
  g.fillStyle = '#0b6e4f'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#ffd54f'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  drawPeacock(g, 110, 118, 0.85, 1);
  drawPeacock(g, w - 110, 118, 0.85, -1);
  drawFlower(g, w / 2, h / 2, 42, '#ef5350', '#ffd54f');
  drawFlower(g, w / 2 - 92, h / 2 + 8, 24, '#ffa726', '#c62828');
  drawFlower(g, w / 2 + 92, h / 2 + 8, 24, '#ab47bc', '#ffd54f');
  sequins(g, w, h, 70);
});
// Wooden footboard planks with painted edge
const footBoardTex = makeTex(256, 128, (g, w, h) => {
  g.fillStyle = '#b08954'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(80,50,20,.7)'; g.lineWidth = 3;
  for (let y = 0; y <= h; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#c62828'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
  g.fillStyle = '#ffd54f';
  for (let x = 14; x < w; x += 36) {
    g.beginPath(); g.arc(x, 7, 4, 0, 7); g.arc(x, h - 7, 4, 0, 7); g.fill();
  }
});
// Colourful fringe (ঝালর) strip, alpha triangles
const fringeTex = makeTex(512, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const cols = ['#c62828', '#ffd54f', '#2e7d32', '#1565c0', '#ef6c00', '#ec407a'];
  g.fillStyle = '#ffd54f'; g.fillRect(0, 0, w, 8);
  for (let x = 0, i = 0; x < w; x += 16, i++) {
    g.fillStyle = cols[i % cols.length];
    g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 16, 8); g.lineTo(x + 8, h); g.fill();
    g.fillStyle = '#fff8e1';
    g.beginPath(); g.arc(x + 8, h - 9, 3, 0, 7); g.fill();
  }
});
fringeTex.wrapS = THREE.RepeatWrapping;
// Driver clothing: check shirt, lungi, gamchha
const checkShirtTex = makeTex(128, 128, (g, w, h) => {
  g.fillStyle = '#eceff1'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(38,50,80,.85)';
  for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 15, h);
  for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 15);
});
checkShirtTex.wrapS = checkShirtTex.wrapT = THREE.RepeatWrapping;
const lungiTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2e9e4f'; g.fillRect(0, 0, w, h);
  const cols = ['#ef6c00', '#ffd54f', '#c62828', '#1565c0'];
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, 28 + i * 56, w, 22); });
  g.fillStyle = 'rgba(255,255,255,.35)';
  for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 5, h);
  for (let i = 0; i < 26; i++) drawFlower(g, (i * 53) % w, (i * 37) % h, 11, '#f8bbd0', '#ffd54f');
});
lungiTex.wrapS = lungiTex.wrapT = THREE.RepeatWrapping;
const gamchhaTex = makeTex(128, 128, (g, w, h) => {
  g.fillStyle = '#f48fb1'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(46,125,50,.75)';
  for (let x = 0; x < w; x += 26) g.fillRect(x, 0, 9, h);
  g.fillStyle = 'rgba(255,255,255,.6)';
  for (let y = 0; y < h; y += 26) g.fillRect(0, y, w, 6);
});
gamchhaTex.wrapS = gamchhaTex.wrapT = THREE.RepeatWrapping;

function busSideTex(color, route) {
  return makeTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#f4f6f4'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, h * 0.55, w, h * 0.45);
    g.fillStyle = '#263238';
    for (let x = 40; x < w - 90; x += 105) g.fillRect(x, 42, 84, 78);
    g.fillStyle = '#ffffff'; g.textAlign = 'center';
    g.font = '900 54px "Noto Sans Bengali",sans-serif';
    g.fillText(route, w / 2, h * 0.82);
  });
}

const skinMats = [new THREE.MeshLambertMaterial({ color: 0x8d5524 }),
  new THREE.MeshLambertMaterial({ color: 0xa9713f }),
  new THREE.MeshLambertMaterial({ color: 0x6b4423 })];
const shirtCols = [0xef5350, 0x42a5f5, 0xffca28, 0x66bb6a, 0xab47bc, 0xff7043, 0x26a69a, 0xec407a];
const darkGlass = new THREE.MeshLambertMaterial({ color: 0x263238 });
// ---------------- City building (real route, chunked) ----------------
const lam = c => new THREE.MeshLambertMaterial({ color: c });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const headingOf = sm => Math.atan2(sm.tan.x, sm.tan.z);

function ribbonRange(s0, s1, offAFn, offBFn, y, mat, vScale = 12, uScale = 1) {
  const step = 5, count = Math.max(1, Math.round((s1 - s0) / step));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= count; i++) {
    const s = s0 + (s1 - s0) * i / count, sm = sampleAt(s);
    const a = sm.pos.clone().addScaledVector(sm.right, offAFn(s));
    const b = sm.pos.clone().addScaledVector(sm.right, offBFn(s));
    pos.push(a.x, y, a.z, b.x, y, b.z);
    uv.push(0, s / vScale, uScale, s / vScale);
    if (i < count) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  addChunk(mesh, (s0 + s1) / 2);
  return mesh;
}

// ground along the whole route
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(900, TRACK_LEN + 500),
  new THREE.MeshLambertMaterial({ color: 0x7fae62 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.06, -TRACK_LEN / 2);
ground.receiveShadow = true;
scene.add(ground);

// ambientCG Asphalt001 (CC0): color + normal map, tiled every ~5 m.
// Tint darkens the light-grey photo to Dhaka road grey.
function asphaltTex(uri, srgb) {
  const t = new THREE.TextureLoader().load(uri);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const asphaltMat = new THREE.MeshLambertMaterial({
  map: asphaltTex(ASPHALT_COLOR, true),
  normalMap: asphaltTex(ASPHALT_NORMAL, false),
  normalScale: new THREE.Vector2(0.55, 0.55),
  color: 0x8f8f8f, side: THREE.DoubleSide
});
const asphaltCrossTex = asphaltTex(ASPHALT_COLOR, true);
asphaltCrossTex.repeat.set(19, 3.6);
const asphaltCrossMat = new THREE.MeshLambertMaterial({
  map: asphaltCrossTex, color: 0x8f8f8f
});
const roadMat4 = new THREE.MeshLambertMaterial({
  map: roadTex4, transparent: true, side: THREE.DoubleSide, depthWrite: false
});
const roadMat3 = new THREE.MeshLambertMaterial({
  map: roadTex3, transparent: true, side: THREE.DoubleSide, depthWrite: false
});
const walkMat = new THREE.MeshLambertMaterial({ map: walkTex, side: THREE.DoubleSide });
const concreteMat = new THREE.MeshLambertMaterial({ color: 0xa8b0b5, side: THREE.DoubleSide });
for (let s0 = 0; s0 < TRACK_LEN; s0 += CHUNK) {
  const s1 = Math.min(TRACK_LEN, s0 + CHUNK);
  const roadW = 2 * halfRoad((s0 + s1) / 2);
  ribbonRange(s0, s1, s => -halfRoad(s), s => halfRoad(s), 0.05,
    asphaltMat, 3.6, roadW / 5);
  const markings = ribbonRange(s0, s1, s => -halfRoad(s), s => halfRoad(s), 0.075,
    s0 < 2750 ? roadMat4 : roadMat3, 24);
  markings.renderOrder = 1;
  ribbonRange(s0, s1, s => -halfRoad(s) - 3.1, s => -halfRoad(s), 0.08, walkMat, 6);
  ribbonRange(s0, s1, s => halfRoad(s), s => halfRoad(s) + 3.1, 0.08, walkMat, 6);
  // Dhaka Elevated Expressway deck, east side of Airport Road
  if (s1 > 650 && s0 < 2650) {
    ribbonRange(Math.max(s0, 650), Math.min(s1, 2650),
      () => 17.5, () => 28.5, 8.6, concreteMat, 24);
    ribbonRange(Math.max(s0, 650), Math.min(s1, 2650),
      () => 17.5, () => 17.9, 9.35, concreteMat, 24);
  }
  // Mohakhali flyover deck over the road (real width 17.9 m, 1:5 length)
  if (s1 > 1990 && s0 < 2210) {
    ribbonRange(Math.max(s0, 1990), Math.min(s1, 2210),
      () => -8.95, () => 8.95, 7.2, concreteMat, 24);
  }
}
// expressway + flyover pillars
for (let s = 670; s < 2650; s += 42) {
  const p = pointAt(s, 23);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 8.6, 9), lam(0xb0bec5));
  pillar.position.set(p.x, 4.3, p.z);
  addChunk(pillar, s);
}
for (let s = 2005; s < 2210; s += 30) {
  for (const off of [-8.2, 8.2]) {
    const p = pointAt(s, off);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 7.2, 9), lam(0xb0bec5));
    pillar.position.set(p.x, 3.6, p.z);
    addChunk(pillar, s);
  }
}
// divider blocks (black/yellow), gaps at junctions
{
  const spots = [];
  for (let s = 4; s < TRACK_LEN - 4; s += 5) {
    if (JUNCTIONS.some(j => Math.abs(j.s - s) < 10)) continue;
    spots.push(s);
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.58, 2.2),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const cols = [new THREE.Color(0x212121), new THREE.Color(0xffc107)];
  spots.forEach((s, i) => {
    const sm = sampleAt(s);
    q.setFromEuler(new THREE.Euler(0, headingOf(sm), 0));
    m4.compose(new THREE.Vector3(sm.pos.x, 0.31, sm.pos.z), q, one);
    im.setMatrixAt(i, m4);
    im.setColorAt(i, cols[i % 2]);
  });
  scene.add(im);
}


// ---------------- Kenney City Kit models (CC0, kenney.nl) ----------------
// Geometry packed in assets.js (quantized, see tools/pack-assets.py).
// One shared colormap texture + one material for every model, drawn with
// InstancedMesh per model per ~650 m segment: few draw calls, phone-friendly.
const kenneyTex = new THREE.TextureLoader().load(KENNEY_COLORMAP);
kenneyTex.colorSpace = THREE.SRGBColorSpace;
kenneyTex.flipY = false; // glTF UV convention
kenneyTex.anisotropy = 4;
const kenneyMat = new THREE.MeshLambertMaterial({ map: kenneyTex, side: THREE.DoubleSide });
const kenneyGeoCache = new Map();
function kenneyGeo(name) {
  if (kenneyGeoCache.has(name)) return kenneyGeoCache.get(name);
  const m = KENNEY_MODELS[name];
  const bin = atob(m.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dv = new DataView(bytes.buffer);
  const pos = new Float32Array(m.verts * 3);
  const nrm = new Float32Array(m.verts * 3);
  const uv = new Float32Array(m.verts * 2);
  let o = 0;
  for (let i = 0; i < m.verts; i++) for (let a = 0; a < 3; a++) {
    pos[i * 3 + a] = m.min[a] + dv.getUint16(o, true) / 65535 * (m.max[a] - m.min[a]); o += 2;
  }
  for (let i = 0; i < m.verts * 3; i++) nrm[i] = dv.getInt8(o++) / 127;
  for (let i = 0; i < m.verts * 2; i++) { uv[i] = dv.getUint16(o, true) / 65535; o += 2; }
  const idx = new Uint16Array(m.idx);
  for (let i = 0; i < m.idx; i++) { idx[i] = dv.getUint16(o, true); o += 2; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  kenneyGeoCache.set(name, geo);
  return geo;
}
const kenneyDims = name => {
  const m = KENNEY_MODELS[name];
  return { w: m.max[0] - m.min[0], h: m.max[1] - m.min[1], d: m.max[2] - m.min[2] };
};
const kenneyPlacements = new Map(); // model -> [{s, pos, rotY, scale}]
let kenneyInstanceCount = 0;
const KENNEY_TINTS = [0xffffff, 0xfff1dc, 0xffe3dd, 0xe0f1e2, 0xddeaf6,
  0xfff5c4, 0xf2e6f7, 0xe9dfcd].map(c => new THREE.Color(c));
function placeKenney(model, s, pos, rotY, sx, sy, sz) {
  if (!kenneyPlacements.has(model)) kenneyPlacements.set(model, []);
  kenneyPlacements.get(model).push({
    s, pos, rotY, scale: new THREE.Vector3(sx, sy, sz), tint: pick(KENNEY_TINTS)
  });
  kenneyInstanceCount++;
}
function buildKenneyInstances() {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [model, list] of kenneyPlacements) {
    const bySeg = new Map();
    for (const pl of list) {
      const seg = Math.floor(clamp(pl.s, 0, TRACK_LEN - 1) / SEG_LEN);
      if (!bySeg.has(seg)) bySeg.set(seg, []);
      bySeg.get(seg).push(pl);
    }
    for (const [seg, items] of bySeg) {
      const im = new THREE.InstancedMesh(kenneyGeo(model), kenneyMat, items.length);
      items.forEach((pl, i) => {
        q.setFromEuler(e.set(0, pl.rotY, 0));
        m4.compose(pl.pos, q, pl.scale);
        im.setMatrixAt(i, m4);
        im.setColorAt(i, pl.tint); // Dhaka-style pastel variety over the colormap
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      segGroup(seg * SEG_LEN + 1).add(im);
    }
  }
}
const KENNEY_LOW = ['low-detail-building-a', 'low-detail-building-c',
  'low-detail-building-d', 'low-detail-building-e', 'low-detail-building-i',
  'low-detail-building-l'];
const KENNEY_WIDE = ['low-detail-building-wide-a', 'low-detail-building-wide-b'];
const KENNEY_SHOP = ['building-a', 'building-c'];

// buildings + shop signs (density by area, gaps for landmarks/parks)
function buildingSkip(s, side) {
  if (JUNCTIONS.some(j => Math.abs(j.s - s) < 13)) return true;
  if (side > 0 && s > 540 && s < 880) return true;          // airport terminal
  if (s > 2330 && s < 2680) return true;                      // cantonment
  if (side < 0 && s > 2720 && s < 2980) return true;          // parliament + lake
  if (side < 0 && s > 3040 && s < 3220) return true;          // Bashundhara City
  if (s > 3380 && s < 3540) return true;                      // Shahbag landmarks/flowers
  if (s > 3540 && s < 3700) return true;                      // TSC / DU / Curzon
  if (s > 3700) return true;                                  // press club..Gulistan landmarks
  return false;
}
for (let s = 10; s < TRACK_LEN - 10; s += rand(13, 19)) {
  for (const side of [-1, 1]) {
    if (Math.random() < 0.13 || buildingSkip(s, side)) continue;
    const sm = sampleAt(s + rand(-3, 3));
    const expresswaySide = side > 0 && s > 650 && s < 2650;
    const frontOff = halfRoad(s) + 3.4 + rand(0, 3) + (expresswaySide ? 11 : 0);
    const hgt = (s > 1500 && s < 2350) ? rand(20, 55)
      : s > 2900 ? rand(12, 36) : rand(14, 40);
    // Kenney front faces +Z locally; turn it toward the road.
    const faceRoad = headingOf(sm) + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    const shopZone = s < 620 || s > 2650;       // Uttara + Farmgate..Gulistan shops
    const highZone = s > 1450 && s < 2400;      // Banani-Mohakhali towers
    const roll = Math.random();
    let placed = false;
    if (highZone && roll < 0.3) {
      // Kenney skyscraper
      const model = 'building-skyscraper-e', dm = kenneyDims(model);
      const front = rand(13, 18), depth = rand(13, 18), height = rand(46, 76);
      const pos = sm.pos.clone().addScaledVector(sm.right, side * (frontOff + depth / 2));
      placeKenney(model, s, pos, faceRoad, front / dm.w, height / dm.h, depth / dm.d);
      placed = true;
    } else if (shopZone && roll < 0.45) {
      // detailed Kenney shop building + awning over the footpath
      const model = pick(KENNEY_SHOP), dm = kenneyDims(model);
      const front = rand(11, 16), depth = rand(10, 14);
      const height = front * rand(1.15, 1.5);
      const pos = sm.pos.clone().addScaledVector(sm.right, side * (frontOff + depth / 2));
      placeKenney(model, s, pos, faceRoad, front / dm.w, height / dm.h, depth / dm.d);
      if (Math.random() < 0.75) {
        const awn = Math.random() < 0.5 ? 'detail-awning-wide' : 'detail-awning';
        const ad = kenneyDims(awn);
        const apos = sm.pos.clone()
          .addScaledVector(sm.right, side * (frontOff + 0.85));
        apos.y = 2.55;
        placeKenney(awn, s, apos, faceRoad, front * 0.72 / ad.w, 2.6, 9);
      }
      placed = true;
    } else if (roll < 0.78) {
      // low-detail Kenney block (tall or wide variant)
      const wide = Math.random() < 0.3;
      const model = pick(wide ? KENNEY_WIDE : KENNEY_LOW), dm = kenneyDims(model);
      const front = wide ? rand(14, 20) : rand(9.5, 13.5);
      const depth = rand(10, 15);
      const height = wide ? rand(13, 26) : hgt;
      const pos = sm.pos.clone().addScaledVector(sm.right, side * (frontOff + depth / 2));
      placeKenney(model, s, pos, faceRoad, front / dm.w, height / dm.h, depth / dm.d);
      placed = true;
    }
    if (!placed) {
      // original canvas-textured Dhaka block, kept for colour variety
      const w = rand(10, 17), d = rand(10, 16);
      const off = side * (frontOff + w / 2);
      const mat = pick(buildingMats).clone();
      mat.map = mat.map.clone();
      mat.map.repeat.set(Math.max(1, Math.round(w / 8)), Math.max(1, Math.round(hgt / 10)));
      mat.map.needsUpdate = true;
      const b = new THREE.Mesh(boxGeo, [mat, mat, roofMat, roofMat, mat, mat]);
      b.scale.set(w, hgt, d);
      b.position.copy(sm.pos).addScaledVector(sm.right, off); b.position.y = hgt / 2;
      b.rotation.y = headingOf(sm) + (side > 0 ? 0 : Math.PI);
      addChunk(b, s);
    }
    // tea-stall parasol on the footpath now and then
    if (shopZone && Math.random() < 0.16) {
      const ppos = sm.pos.clone()
        .addScaledVector(sm.right, side * (halfRoad(s) + 2.1));
      placeKenney(pick(['detail-parasol-a', 'detail-parasol-b']), s, ppos,
        rand(0, Math.PI * 2), 6, 6, 6);
    }
    const signChance = s < 2650 ? 0.28 : 0.62;
    if (Math.random() < signChance) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(rand(5.5, 8), 1.5), pick(SHOP_SIGNS));
      sign.position.copy(sm.pos).addScaledVector(sm.right, side * (halfRoad(s) + 3.3));
      sign.position.y = 3.4;
      // face the road (v0.3 had these turned away, so they were invisible)
      sign.rotation.y = headingOf(sm) + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      addChunk(sign, s);
    }
  }
}
buildKenneyInstances();

// sign board helper (textured both faces)
function signBoard(text, w, h, bg, fg) {
  const tex = signTex(text, bg, fg);
  const face = new THREE.MeshLambertMaterial({ map: tex });
  const edge = lam(0x37474f);
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.28),
    [edge, edge, edge, edge, face, face]);
}
function placeAt(obj, s, offset, y, rotY = 0) {
  const sm = sampleAt(s);
  obj.position.copy(sm.pos).addScaledVector(sm.right, offset);
  obj.position.y = y;
  obj.rotation.y = headingOf(sm) + rotY;
  addChunk(obj, s);
  return obj;
}
function bigBuilding(s, offset, w, h, d, mat, signText, signBg = '#0b6e4f') {
  const sm = sampleAt(s);
  const b = new THREE.Mesh(boxGeo, [mat, mat, roofMat, roofMat, mat, mat]);
  b.scale.set(w, h, d);
  b.position.copy(sm.pos).addScaledVector(sm.right, offset);
  b.position.y = h / 2;
  b.rotation.y = headingOf(sm) + Math.PI / 2;
  addChunk(b, s);
  if (signText) {
    const sign = signBoard(signText, Math.min(w * 0.92, 30), 2.6, signBg);
    placeAt(sign, s, offset - Math.sign(offset) * (d / 2 + 0.4), h - 2.2,
      offset > 0 ? -Math.PI / 2 : Math.PI / 2);
    sign.rotation.y = headingOf(sm) + (offset > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  return b;
}

// junctions: cross road, zebra, area + direction boards, police box, signals
const signalHeads = [];
for (const j of JUNCTIONS) {
  const sm = sampleAt(j.s);
  const crossGrp = new THREE.Group();
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(96, 13), asphaltCrossMat);
  cross.rotation.x = -Math.PI / 2;
  cross.position.y = 0.015;
  crossGrp.add(cross);
  crossGrp.position.set(sm.pos.x, 0, sm.pos.z);
  crossGrp.rotation.y = headingOf(sm);
  addChunk(crossGrp, j.s);
  for (const dz of [-10.5, 10.5]) {
    const zebra = new THREE.Group();
    for (let off = -halfRoad(j.s) + 1.2; off < halfRoad(j.s); off += 2.1) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 3.4), lam(0xf5f5f5));
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(off, 0.045, 0);
      zebra.add(stripe);
    }
    const zs = sampleAt(j.s + dz);
    zebra.position.set(zs.pos.x, 0, zs.pos.z);
    zebra.rotation.y = headingOf(zs);
    addChunk(zebra, j.s);
  }
  const area = signBoard(areaAt(j.s + 30), 10, 2.7, '#0b6e4f');
  placeAt(area, j.s + 16, -(halfRoad(j.s) + 5), 5.4);
  for (const dx of [-3.8, 3.8]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.4, 6), lam(0x546e7a));
    pole.position.copy(area.position);
    pole.position.x += Math.cos(area.rotation.y) * dx;
    pole.position.z -= Math.sin(area.rotation.y) * dx;
    pole.position.y = 2.7;
    addChunk(pole, j.s);
  }
  const remainKm = Math.max(0, (TRACK_LEN - j.s) * 5 / 1000);
  const dirBoard = signBoard(`গুলিস্তান ${toBn(remainKm.toFixed(1).replace('.', '.'))} কিমি →`, 9, 2.1, '#14532d');
  placeAt(dirBoard, j.s - 22, -(halfRoad(j.s) + 4.6), 4.4);
  // traffic police box
  const police = new THREE.Group();
  const pbox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2),
    [lam(0xf5f5f5), lam(0xf5f5f5), lam(0x1565c0), lam(0x1565c0),
     new THREE.MeshLambertMaterial({ map: signTex('ট্রাফিক পুলিশ', '#1565c0') }), lam(0xf5f5f5)]);
  pbox.position.y = 1.3; police.add(pbox);
  const proof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 2.7), lam(0x1565c0));
  proof.position.y = 2.75; police.add(proof);
  placeAt(police, j.s + 10, -(halfRoad(j.s) + 4.4), 0);
  // signals both directions
  for (const dirSide of [-1, 1]) {
    const sPos = j.s + (dirSide < 0 ? -9 : 9);
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.6, 6), lam(0x37474f));
    pole.position.y = 2.3; grp.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.5, 0.4), lam(0x212121));
    head.position.y = 4.6; grp.add(head);
    const mats = {};
    [['red', 0xff1744, 5.08], ['yellow', 0xffc107, 4.6], ['green', 0x00e676, 4.12]]
      .forEach(([name, col, y]) => {
        const m = new THREE.MeshLambertMaterial({ color: 0x333333, emissive: 0x000000 });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), m);
        bulb.position.set(0, y, dirSide < 0 ? -0.24 : 0.24);
        grp.add(bulb);
        mats[name] = { m, col };
      });
    placeAt(grp, sPos, dirSide * (halfRoad(j.s) + 1.4), 0);
    signalHeads.push({ junction: j, mats });
  }
}
function updateSignals(nowSec) {
  for (const sh of signalHeads) {
    const state = signalState(sh.junction, nowSec);
    for (const name of ['red', 'yellow', 'green']) {
      const { m, col } = sh.mats[name];
      if (name === state) { m.color.set(col); m.emissive.set(col); }
      else { m.color.set(0x333333); m.emissive.set(0x000000); }
    }
  }
}

// bus stops
for (let s = 260; s < TRACK_LEN - 120; s += 420) {
  const side = (Math.round(s / 420) % 2) ? -1 : 1;
  const grp = new THREE.Group();
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.16, 2), lam(0x0b6e4f));
  roof.position.y = 2.7; grp.add(roof);
  for (const dx of [-2.9, 2.9]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6), lam(0x546e7a));
    pole.position.set(dx, 1.35, -0.8); grp.add(pole);
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.55), lam(0x8d6e63));
  bench.position.y = 0.62; grp.add(bench);
  const sign = signBoard('বাসস্টপ', 3.4, 1.05, '#1565c0');
  sign.position.y = 3.45; grp.add(sign);
  placeAt(grp, s, side * (halfRoad(s) + 2.1), 0);
}

// foot overbridges
for (const s of [3000, 3460, 3845]) {
  const grp = new THREE.Group();
  const span = 2 * (halfRoad(s) + 4.5);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.35, 2.6), lam(0x90a4ae));
  deck.position.y = 5.9; grp.add(deck);
  for (const dz of [-1.2, 1.2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.09, 0.09), lam(0x546e7a));
    rail.position.set(0, 7.0, dz); grp.add(rail);
    for (let x = -span / 2; x <= span / 2; x += 2.4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 5), lam(0x546e7a));
      post.position.set(x, 6.45, dz); grp.add(post);
    }
  }
  for (const side of [-1, 1]) {
    const stair = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 2.4), lam(0xa8b0b5));
    stair.position.set(side * (span / 2 + 2.6), 3.1, 0);
    stair.rotation.z = side * 0.72;
    grp.add(stair);
  }
  const sign = signBoard('ফুটওভার ব্রিজ', 7, 1.5, '#37474f');
  sign.position.y = 7.6; grp.add(sign);
  placeAt(grp, s + 26, 0, 0);
}

// metro rail: Farmgate -> Gulistan only (real MRT-6 stretch on this route)
const METRO_STATIONS = [
  [3000, 'ফার্মগেট স্টেশন'], [3150, 'কারওয়ান বাজার স্টেশন'],
  [3460, 'শাহবাগ স্টেশন'], [3620, 'ঢাকা বিশ্ববিদ্যালয় স্টেশন'],
  [3760, 'বাংলাদেশ সচিবালয় স্টেশন']
];
{
  const pillarMat = lam(0xb0bec5), beamMat = lam(0x90a4ae);
  let prevTop = null;
  for (let s = 2960; s <= 3900; s += 30) {
    const sm = sampleAt(s);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 9.4, 10), pillarMat);
    pillar.position.set(sm.pos.x, 4.7, sm.pos.z);
    addChunk(pillar, s);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.8, 2.4), beamMat);
    cap.position.set(sm.pos.x, 9.7, sm.pos.z);
    cap.rotation.y = headingOf(sm);
    addChunk(cap, s);
    const top = new THREE.Vector3(sm.pos.x, 10.35, sm.pos.z);
    if (prevTop) {
      const len = top.distanceTo(prevTop);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, len + 0.6), beamMat);
      beam.position.copy(top).lerp(prevTop, 0.5);
      beam.lookAt(top.x, top.y, top.z);
      addChunk(beam, s - 15);
    }
    prevTop = top;
  }
  for (const [s, name] of METRO_STATIONS) {
    const grp = new THREE.Group();
    const platform = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.1, 72), lam(0xcfd8dc));
    platform.position.y = 9.9; grp.add(platform);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(7.4, 2.6, 64),
      new THREE.MeshLambertMaterial({ color: 0x90caf9, transparent: true, opacity: 0.75 }));
    hall.position.y = 11.7; grp.add(hall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.35, 70), lam(0x2e7d32));
    roof.position.y = 13.25; grp.add(roof);
    const sign = signBoard(name, 15, 2.1, '#1565c0');
    sign.position.set(-4.45, 11.9, 0); sign.rotation.y = -Math.PI / 2; grp.add(sign);
    const sign2 = signBoard(name, 15, 2.1, '#1565c0');
    sign2.position.set(4.45, 11.9, 0); sign2.rotation.y = Math.PI / 2; grp.add(sign2);
    placeAt(grp, s, 0, 0);
  }
}
// moving metro train
const metroTrain = new THREE.Group();
{
  for (let i = 0; i < 4; i++) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.9, 17.5), lam(0xeceff1));
    body.position.y = 1.65; car.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.75, 17.56), lam(0x2e7d32));
    stripe.position.y = 1.15; car.add(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.85, 16.8), darkGlass);
    win.position.y = 2.25; car.add(win);
    car.position.z = i * 18.4 - 27.6;
    metroTrain.add(car);
  }
  scene.add(metroTrain);
}
let metroS = 3100, metroDir = 1;
function updateMetro(dt) {
  metroS += metroDir * 15 * dt;
  if (metroS > 3860) { metroS = 3860; metroDir = -1; }
  if (metroS < 3020) { metroS = 3020; metroDir = 1; }
  const sm = sampleAt(metroS);
  const off = metroDir > 0 ? -1.85 : 1.85;
  metroTrain.position.copy(sm.pos).addScaledVector(sm.right, off);
  metroTrain.position.y = 10.65;
  metroTrain.rotation.y = Math.atan2(sm.tan.x * metroDir, sm.tan.z * metroDir);
  metroTrain.visible = Math.abs(metroS - player.s) < 620;
}

// ---------------- Landmarks ----------------
// Uttara start gantry + Rajlaxmi
{
  const gantry = signBoard('উত্তরা · হাউস বিল্ডিং', 17, 2.8, '#0b6e4f');
  placeAt(gantry, 34, 0, 7.6);
  for (const off of [-(halfRoad(34) + 1), halfRoad(34) + 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 7.6, 7), lam(0x546e7a));
    placeAt(pole, 34, off, 3.8);
  }
  bigBuilding(150, -(halfRoad(150) + 26), 34, 24, 22, buildingMats[1], 'রাজলক্ষ্মী কমপ্লেক্স');
}
// Airport terminal, tower, Balaka sculpture, plane
{
  bigBuilding(700, 62, 95, 15, 30, buildingMats[1],
    'হযরত শাহজালাল আন্তর্জাতিক বিমানবন্দর', '#1565c0');
  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 36, 10), lam(0xeceff1));
  shaft.position.y = 18; tower.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.2, 4.4, 10), darkGlass);
  cab.position.y = 38; tower.add(cab);
  placeAt(tower, 790, 66, 0);
  const plane = new THREE.Group();
  const fus = new THREE.Mesh(new THREE.CapsuleGeometry(2.1, 26, 4, 10), lam(0xf5f5f5));
  fus.rotation.z = Math.PI / 2; fus.position.y = 3.4; plane.add(fus);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7, 0.35, 26), lam(0xcfd8dc));
  wing.position.y = 3.1; plane.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 6.5, 0.4), lam(0x0b6e4f));
  tail.position.set(-15.5, 6.6, 0); plane.add(tail);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 18), lam(0xc62828));
  disc.position.set(-15.5, 6.8, 0.25); plane.add(disc);
  placeAt(plane, 590, 74, 0, 0.5);
  const balaka = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4, 2.2, 10), lam(0xb0bec5));
  ped.position.y = 1.1; balaka.add(ped);
  for (const rz of [-0.85, 0.85]) {
    const wingB = new THREE.Mesh(new THREE.ConeGeometry(1.5, 9.5, 6), lam(0xeceff1));
    wingB.position.set(rz * 3.4, 6.4, 0);
    wingB.rotation.z = rz;
    balaka.add(wingB);
  }
  const bodyB = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 4.6, 4, 8), lam(0xf5f5f5));
  bodyB.rotation.z = 1.1; bodyB.position.y = 4.6; balaka.add(bodyB);
  placeAt(balaka, 660, -(halfRoad(660) + 13), 0);
  const balakaSign = signBoard('বলাকা ভাস্কর্য', 8, 1.7, '#37474f');
  placeAt(balakaSign, 660, -(halfRoad(660) + 8), 3.1);
}
// Kuril flyover (crossing) + Banani overpass
for (const [s, name] of [[1300, 'কুড়িল ফ্লাইওভার'], [1750, 'বনানী ওভারপাস']]) {
  const grp = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(105, 1.1, 15), concreteMat);
  deck.position.y = 7.8; grp.add(deck);
  for (const dx of [-38, -14, 14, 38]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 7.8, 9), lam(0xb0bec5));
    pillar.position.set(dx, 3.9, 0); grp.add(pillar);
  }
  for (const side of [-1, 1]) {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(34, 0.9, 9), concreteMat);
    ramp.position.set(side * 66, 4.1, 10);
    ramp.rotation.z = -side * 0.21;
    grp.add(ramp);
  }
  const sign = signBoard(name, 13, 2.1, '#37474f');
  sign.position.set(0, 9.6, -7.8); grp.add(sign);
  placeAt(grp, s, 0, 0);
}
// Mohakhali flyover sign + bus terminal
{
  const sign = signBoard('মহাখালী ফ্লাইওভার', 14, 2.2, '#37474f');
  placeAt(sign, 1986, 0, 9.4);
  bigBuilding(2280, halfRoad(2280) + 30, 40, 13, 24, buildingMats[3], 'মহাখালী বাস টার্মিনাল', '#ef6c00');
}
// Cantonment walls + Jahangir Gate
for (let s0 = 2340; s0 < 2680; s0 += CHUNK) {
  for (const side of [-1, 1]) {
    ribbonRange(s0, Math.min(s0 + CHUNK, 2680),
      s => side * (halfRoad(s) + 3.4), s => side * (halfRoad(s) + 3.9), 1.35,
      new THREE.MeshLambertMaterial({ color: 0x9db38a, side: THREE.DoubleSide }), 12);
  }
}
{
  const gate = new THREE.Group();
  for (const dx of [-6, 6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.5, 2.2), lam(0xe8dcc8));
    post.position.set(dx, 4.25, 0); gate.add(post);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(15.5, 2.2, 2.4), lam(0x2e7d32));
  top.position.y = 9.2; gate.add(top);
  const sign = signBoard('জাহাঙ্গীর গেট · সেনানিবাস', 13, 1.9, '#1b5e20');
  sign.position.y = 9.2; gate.add(sign);
  placeAt(gate, 2450, -(halfRoad(2450) + 11), 0, Math.PI / 2);
}
// National Parliament (west, with lake)
{
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(46, 150),
    new THREE.MeshLambertMaterial({ color: 0x4fc3f7 }));
  lake.rotation.x = -Math.PI / 2;
  const lakePos = pointAt(2850, -52);
  lake.position.set(lakePos.x, 0.04, lakePos.z);
  addChunk(lake, 2850);
  const grp = new THREE.Group();
  const conc = lam(0xcbbfa8), conc2 = lam(0xb8a888);
  const main = new THREE.Mesh(new THREE.BoxGeometry(64, 27, 44), conc);
  main.position.y = 13.5; grp.add(main);
  for (const [x, z, r, h] of [[-24, -14, 8, 34], [24, -14, 8, 34], [-24, 14, 7, 30], [24, 14, 7, 30], [0, 0, 11, 38]]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), conc2);
    cyl.position.set(x, h / 2, z); grp.add(cyl);
  }
  for (let i = -2; i <= 2; i++) {
    const tri = new THREE.Mesh(new THREE.ConeGeometry(5.5, 12, 3), lam(0x37474f));
    tri.position.set(i * 13, 15, 22.4);
    tri.rotation.x = Math.PI;
    grp.add(tri);
    const circ = new THREE.Mesh(new THREE.CircleGeometry(3.6, 18), lam(0x37474f));
    circ.position.set(i * 13 + 6.5, 8.5, 22.4);
    grp.add(circ);
  }
  placeAt(grp, 2850, -102, 0, Math.PI / 2);
  const sign = signBoard('জাতীয় সংসদ ভবন', 15, 2.4, '#37474f');
  placeAt(sign, 2850, -(halfRoad(2850) + 7), 4.2);
}
// Farmgate / Karwan Bazar landmarks
{
  bigBuilding(3030, -(halfRoad(3030) + 24), 26, 17, 20, buildingMats[2], 'আনন্দ সিনেমা হল', '#c62828');
  bigBuilding(3120, -(halfRoad(3120) + 42), 52, 30, 34, buildingMats[4], 'বসুন্ধরা সিটি', '#ad1457');
  bigBuilding(3190, halfRoad(3190) + 40, 34, 38, 28, buildingMats[0], 'হোটেল সোনারগাঁও', '#6d4c41');
  bigBuilding(3300, halfRoad(3300) + 28, 30, 46, 24, buildingMats[5], 'বাংলামোটর', '#4527a0');
}
// Shahbag: museum, BIRDEM, flower shops
{
  bigBuilding(3430, halfRoad(3430) + 30, 38, 19, 26, buildingMats[0], 'জাতীয় জাদুঘর', '#6d4c41');
  bigBuilding(3500, -(halfRoad(3500) + 32), 34, 34, 26, buildingMats[1], 'বারডেম হাসপাতাল', '#1565c0');
  const flowerCols = [0xef5350, 0xffca28, 0xec407a, 0xab47bc, 0xff7043, 0x66bb6a];
  for (let s = 3395; s < 3535; s += 11) {
    for (const side of [-1, 1]) {
      if (Math.random() < 0.25) continue;
      const stall = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 2.2), lam(pick(flowerCols)));
      box.position.y = 0.72; stall.add(box);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 2.9), lam(pick(flowerCols)));
      canopy.position.y = 2.75; canopy.rotation.x = 0.16; stall.add(canopy);
      for (let i = 0; i < 7; i++) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.3, 7, 6), lam(pick(flowerCols)));
        fl.position.set(rand(-2, 2), 1.45, rand(-0.8, 0.8));
        stall.add(fl);
      }
      placeAt(stall, s + rand(-2, 2), side * (halfRoad(s) + 4.6), 0);
    }
  }
  const fsign = signBoard('শাহবাগ ফুলের দোকান', 12, 2, '#ad1457');
  placeAt(fsign, 3460, -(halfRoad(3460) + 6.5), 4.4);
}
// TSC, Raju sculpture, Curzon Hall, Bangla Academy
{
  bigBuilding(3600, -(halfRoad(3600) + 30), 36, 13, 24, buildingMats[6], 'টিএসসি · ঢাকা বিশ্ববিদ্যালয়', '#0b6e4f');
  const raju = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 6), lam(0x8d8577));
  ped.position.y = 0.8; raju.add(ped);
  for (let i = 0; i < 5; i++) {
    const fig = makePerson(pick(shirtCols), 0x37474f);
    fig.position.set((i - 2) * 1.15, 1.6, rand(-0.8, 0.8));
    fig.scale.setScalar(1.25);
    fig.userData.armL.rotation.z = 2.7; fig.userData.armR.rotation.z = -2.7;
    raju.add(fig);
  }
  placeAt(raju, 3648, -(halfRoad(3648) + 9), 0);
  const rsign = signBoard('রাজু ভাস্কর্য', 9, 1.8, '#37474f');
  placeAt(rsign, 3648, -(halfRoad(3648) + 6), 3.6);
  const curzon = new THREE.Group();
  const red = lam(0xa63a2e);
  const main = new THREE.Mesh(new THREE.BoxGeometry(46, 17, 24), red);
  main.position.y = 8.5; curzon.add(main);
  for (const dx of [-17, 0, 17]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(dx === 0 ? 7.5 : 5.5, 12, 9), lam(0xf5f0e6));
    dome.position.set(dx, 18.5, 0); curzon.add(dome);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(dx === 0 ? 6.4 : 4.7, dx === 0 ? 6.4 : 4.7, 3.4, 12), red);
    drum.position.set(dx, 16.4, 0); curzon.add(drum);
  }
  placeAt(curzon, 3610, halfRoad(3610) + 38, 0, Math.PI / 2);
  const csign = signBoard('কার্জন হল', 11, 2.1, '#7f1d1d');
  placeAt(csign, 3610, halfRoad(3610) + 7, 4.2);
  bigBuilding(3680, -(halfRoad(3680) + 30), 32, 12, 22, buildingMats[3], 'বাংলা একাডেমি', '#4527a0');
}
// Press Club, Secretariat, Baitul Mukarram, stadium, Gulistan end
{
  bigBuilding(3745, -(halfRoad(3745) + 28), 30, 16, 22, buildingMats[1], 'জাতীয় প্রেসক্লাব', '#37474f');
  bigBuilding(3775, halfRoad(3775) + 40, 58, 30, 30, buildingMats[0], 'বাংলাদেশ সচিবালয়', '#14532d');
  const mosque = new THREE.Group();
  const cube = new THREE.Mesh(new THREE.BoxGeometry(27, 25, 27), lam(0xe8e2d4));
  cube.position.y = 12.5; mosque.add(cube);
  const band = new THREE.Mesh(new THREE.BoxGeometry(27.4, 3.2, 27.4), lam(0x0b6e4f));
  band.position.y = 22.5; mosque.add(band);
  const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 44, 9), lam(0xf5f0e6));
  minaret.position.set(19, 22, 10); mosque.add(minaret);
  const mtop = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6, 9), lam(0x0b6e4f));
  mtop.position.set(19, 47, 10); mosque.add(mtop);
  placeAt(mosque, 3835, -(halfRoad(3835) + 34), 0);
  const msign = signBoard('বায়তুল মোকাররম মসজিদ', 15, 2.3, '#0b6e4f');
  placeAt(msign, 3835, -(halfRoad(3835) + 7), 4.2);
  const stadium = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(30, 34, 19, 22, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xd7dde2, side: THREE.DoubleSide }));
  bowl.scale.set(1.45, 1, 1); bowl.position.y = 9.5; stadium.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(30, 1.1, 6, 26), lam(0x90a4ae));
  rim.rotation.x = Math.PI / 2; rim.scale.set(1.45, 1, 1); rim.position.y = 19; stadium.add(rim);
  placeAt(stadium, 3870, halfRoad(3870) + 58, 0);
  const ssign = signBoard('বঙ্গবন্ধু জাতীয় স্টেডিয়াম', 16, 2.4, '#1565c0');
  placeAt(ssign, 3870, halfRoad(3870) + 8, 4.4);
  const endSign = signBoard('গুলিস্তান · রুট শেষ', 17, 2.9, '#0b6e4f');
  placeAt(endSign, 3892, 0, 7.8);
  for (const off of [-(halfRoad(3892) + 1), halfRoad(3892) + 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 7.8, 7), lam(0x546e7a));
    placeAt(pole, 3892, off, 3.9);
  }
  const hanif = signBoard('হানিফ ফ্লাইওভার →', 12, 2.1, '#37474f');
  placeAt(hanif, 3852, halfRoad(3852) + 6, 4.6);
}

// trees + lamp posts (instanced along whole route)
{
  const treeSpots = [];
  for (let s = 14; s < TRACK_LEN - 10; s += rand(15, 25)) {
    if (JUNCTIONS.some(j => Math.abs(j.s - s) < 11)) continue;
    const side = Math.random() < 0.5 ? -1 : 1;
    treeSpots.push(pointAt(s, side * (halfRoad(s) + 1.9)));
  }
  // Suhrawardy Udyan + cantonment extra trees
  for (let i = 0; i < 70; i++) {
    const s = rand(3520, 3700);
    treeSpots.push(pointAt(s, -(halfRoad(s) + rand(6, 42))));
  }
  for (let i = 0; i < 50; i++) {
    const s = rand(2350, 2670);
    treeSpots.push(pointAt(s, (Math.random() < 0.5 ? -1 : 1) * (halfRoad(s) + rand(6, 30))));
  }
  const trunkIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.2, 1.8, 6), lam(0x6d4c41), treeSpots.length);
  const leafIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.35, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), treeSpots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  const leafCols = [new THREE.Color(0x2e7d32), new THREE.Color(0x43a047), new THREE.Color(0x388e3c)];
  treeSpots.forEach((p, i) => {
    m4.compose(new THREE.Vector3(p.x, 0.9, p.z), q, sc.set(1, 1, 1));
    trunkIM.setMatrixAt(i, m4);
    const scv = rand(0.9, 1.6);
    m4.compose(new THREE.Vector3(p.x, rand(2.7, 3.7), p.z), q, sc.set(scv, scv, scv));
    leafIM.setMatrixAt(i, m4);
    leafIM.setColorAt(i, pick(leafCols));
  });
  scene.add(trunkIM); scene.add(leafIM);

  const lampSpots = [];
  for (let s = 18; s < TRACK_LEN; s += 38) {
    for (const side of [-1, 1]) {
      lampSpots.push({
        pole: pointAt(s, side * (halfRoad(s) + 0.9)),
        bulb: pointAt(s, side * (halfRoad(s) - 0.2))
      });
    }
  }
  const poleIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.12, 6.2, 6), lam(0x455a64), lampSpots.length);
  const bulbIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xfff9c4, emissive: 0x776622 }), lampSpots.length);
  lampSpots.forEach((sp, i) => {
    m4.compose(new THREE.Vector3(sp.pole.x, 3.1, sp.pole.z), q, sc.set(1, 1, 1));
    poleIM.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(sp.bulb.x, 6.2, sp.bulb.z), q, sc.set(1, 1, 1));
    bulbIM.setMatrixAt(i, m4);
  });
  scene.add(poleIM); scene.add(bulbIM);
}

// clouds
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
for (let i = 0; i < 34; i++) {
  const cloud = new THREE.Group();
  for (let j = 0; j < 3; j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(rand(4, 8), 8, 6), cloudMat);
    puff.position.set(j * rand(4, 7) - 6, rand(-1, 1), rand(-2, 2));
    puff.scale.y = 0.45;
    cloud.add(puff);
  }
  cloud.position.set(rand(-340, 340), rand(75, 120), rand(-TRACK_LEN, 60));
  scene.add(cloud);
}

// ---------------- Vehicle builders (front = +Z) ----------------
const tireMat = lam(0x212121), hubMat = lam(0xbdbdbd), chromeMat = lam(0xcfd8dc);


function tube(a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

const wheelDiscTex = makeTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  // rim
  g.strokeStyle = '#b0bec5'; g.lineWidth = 9;
  g.beginPath(); g.arc(128, 128, 118, 0, 7); g.stroke();
  g.strokeStyle = '#eceff1'; g.lineWidth = 3;
  g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
  // many thin spokes, slightly crossed like a real cycle wheel
  g.strokeStyle = 'rgba(207,216,220,.95)'; g.lineWidth = 2.4;
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2;
    g.beginPath();
    g.moveTo(128 + Math.cos(a + 0.35) * 16, 128 + Math.sin(a + 0.35) * 16);
    g.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114);
    g.stroke();
  }
  // hub
  g.fillStyle = '#78909c';
  g.beginPath(); g.arc(128, 128, 19, 0, 7); g.fill();
  g.fillStyle = '#37474f';
  g.beginPath(); g.arc(128, 128, 8, 0, 7); g.fill();
});
const wheelDiscMat = new THREE.MeshLambertMaterial({ map: wheelDiscTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.15 });
function makeWheel(r, w = 0.09) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(r - w / 2, w / 2 + 0.02, 8, 18), tireMat);
  tire.rotation.y = Math.PI / 2;
  g.add(tire);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 18), wheelDiscMat);
  disc.rotation.y = Math.PI / 2;
  g.add(disc);
  g.traverse(o => { o.castShadow = true; });
  return g;
}

function makePerson(shirt, pants, skin, opts = {}) {
  const g = new THREE.Group();
  const shirtMat = opts.shirtMat || lam(shirt);
  const pantsMat = opts.pantsMat || lam(pants);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.42, 3, 8), shirtMat);
  torso.position.y = 0.95; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skin || pick(skinMats));
  head.position.y = 1.52; g.add(head);
  if (opts.gamchha) {
    // গামছা বাঁধা মাথায়, পেছনে ঝুলন্ত আঁচল
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 10, 7, 0, Math.PI * 2, 0, 1.45),
      new THREE.MeshLambertMaterial({ map: gamchhaTex }));
    cap.position.y = 1.56; cap.rotation.x = -0.22; g.add(cap);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.03),
      new THREE.MeshLambertMaterial({ map: gamchhaTex, side: THREE.DoubleSide }));
    tail.position.set(0.1, 1.28, -0.17); tail.rotation.x = 0.28; tail.rotation.z = 0.15; g.add(tail);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 6, 0, Math.PI * 2, 0, 1.25), lam(0x1a1a1a));
    hair.position.y = 1.55; g.add(hair);
  }
  if (opts.lungi) {
    // কোমরে জড়ানো লুঙ্গি
    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.31, 0.58, 10, 1, true),
      new THREE.MeshLambertMaterial({ map: lungiTex, side: THREE.DoubleSide }));
    wrap.position.y = 0.58; g.add(wrap);
  }
  const legL = new THREE.Group(), legR = new THREE.Group();
  for (const [leg, x] of [[legL, -0.11], [legR, 0.11]]) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.5, 3, 6), pantsMat);
    m.position.y = -0.34; leg.add(m);
    if (opts.sandals) {
      const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.26), lam(0x4e342e));
      sandal.position.set(0, -0.68, 0.05); leg.add(sandal);
    }
    leg.position.set(x, 0.72, 0); g.add(leg);
  }
  const armL = new THREE.Group(), armR = new THREE.Group();
  for (const [arm, x] of [[armL, -0.3], [armR, 0.3]]) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 3, 6), shirtMat);
    m.position.y = -0.3; arm.add(m);
    arm.position.set(x, 1.24, 0); arm.rotation.z = x < 0 ? 0.18 : -0.18; g.add(arm);
  }
  g.traverse(o => { o.castShadow = true; });
  g.userData = { legL, legR, armL, armR, head };
  return g;
}

function makeRickshaw(isPlayer = false) {
  const g = new THREE.Group();
  const frameMat = lam(isPlayer ? 0x0b6e4f : pick([0xc62828, 0x1565c0, 0xef6c00, 0x2e7d32, 0x0b6e4f]));
  const woodMat = lam(0xa85b2a);
  const seatMat = new THREE.MeshLambertMaterial({ map: seatTex });
  const wheels = [];
  // big thin spoked rear wheels + painted chrome mudguards + reflectors
  for (const x of [-0.64, 0.64]) {
    const w = makeWheel(0.46, 0.055);
    w.position.set(x, 0.46, -0.58); g.add(w); wheels.push(w);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.055, 6, 14, Math.PI * 0.9), frameMat);
    guard.rotation.y = Math.PI / 2; guard.rotation.x = 0.22;
    guard.scale.x = 1.6;
    guard.position.set(x, 0.48, -0.58); g.add(guard);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.575, 0.018, 5, 14, Math.PI * 0.9), chromeMat);
    trim.rotation.y = Math.PI / 2; trim.rotation.x = 0.22;
    trim.position.set(x, 0.48, -0.58); g.add(trim);
    const reflector = new THREE.Mesh(new THREE.CircleGeometry(0.045, 8),
      new THREE.MeshLambertMaterial({ color: 0xff1744, emissive: 0x660011, side: THREE.DoubleSide }));
    reflector.position.set(x, 0.52, -1.1); g.add(reflector);
  }
  const fw = makeWheel(0.42, 0.055);
  fw.position.set(0, 0.42, 1.02); g.add(fw); wheels.push(fw);
  const fGuard = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.04, 6, 12, Math.PI * 0.75), frameMat);
  fGuard.rotation.y = Math.PI / 2; fGuard.rotation.x = 0.3; fGuard.scale.x = 1.5;
  fGuard.position.set(0, 0.44, 1.02); g.add(fGuard);
  // frame tubes
  g.add(tube(V3(-0.62, 0.46, -0.58), V3(0.62, 0.46, -0.58), 0.035, chromeMat)); // rear axle
  g.add(tube(V3(0, 0.42, 0.34), V3(0, 1.0, 0.88), 0.04, frameMat));             // down tube
  g.add(tube(V3(0, 0.42, 0.34), V3(0, 0.96, 0.26), 0.035, frameMat));           // seat tube
  g.add(tube(V3(0, 0.42, 0.34), V3(-0.55, 0.46, -0.58), 0.028, frameMat));      // chain stays
  g.add(tube(V3(0, 0.42, 0.34), V3(0.55, 0.46, -0.58), 0.028, frameMat));
  g.add(tube(V3(0, 0.92, 0.3), V3(-0.5, 0.5, -0.58), 0.024, frameMat));
  g.add(tube(V3(0, 0.92, 0.3), V3(0.5, 0.5, -0.58), 0.024, frameMat));
  g.add(tube(V3(-0.09, 1.0, 0.88), V3(-0.05, 0.44, 1.02), 0.028, chromeMat));   // fork
  g.add(tube(V3(0.09, 1.0, 0.88), V3(0.05, 0.44, 1.02), 0.028, chromeMat));
  g.add(tube(V3(0, 1.0, 0.88), V3(0, 1.14, 0.82), 0.032, chromeMat));           // stem
  // swept-back handlebar, grips, brake levers, brass bell, headlamp
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 6), chromeMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.15, 0.82); g.add(bar);
  for (const side of [-1, 1]) {
    g.add(tube(V3(side * 0.28, 1.15, 0.82), V3(side * 0.36, 1.13, 0.66), 0.026, chromeMat));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.17, 7), lam(0x263238));
    grip.rotation.x = Math.PI / 2 - 0.25;
    grip.position.set(side * 0.37, 1.125, 0.58); g.add(grip);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.2), chromeMat);
    lever.position.set(side * 0.33, 1.08, 0.72); lever.rotation.x = 0.5; g.add(lever);
  }
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0xffc107, emissive: 0x554400 }));
  bell.position.set(0.17, 1.17, 0.82); g.add(bell);
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.03, 8), lam(0x37474f));
  bellBase.position.set(0.17, 1.165, 0.82); g.add(bellBase);
  const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.11, 9), chromeMat);
  lampBody.rotation.x = Math.PI / 2; lampBody.position.set(0, 1.04, 0.97); g.add(lampBody);
  const lampGlass = new THREE.Mesh(new THREE.CircleGeometry(0.058, 9),
    new THREE.MeshLambertMaterial({ color: 0xfff9c4, emissive: 0x777744 }));
  lampGlass.position.set(0, 1.04, 1.03); g.add(lampGlass);
  // chain, chainring, rotating cranks + pedals
  const chainMat = lam(0x37474f);
  g.add(tube(V3(0.1, 0.53, 0.34), V3(0.1, 0.52, -0.58), 0.013, chainMat));
  g.add(tube(V3(0.1, 0.31, 0.34), V3(0.1, 0.4, -0.58), 0.013, chainMat));
  const sprocket = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 5, 12), chainMat);
  sprocket.rotation.y = Math.PI / 2; sprocket.position.set(0.1, 0.46, -0.58); g.add(sprocket);
  const crank = new THREE.Group();
  crank.position.set(0, 0.42, 0.34);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.02, 5, 16), chainMat);
  ring.rotation.y = Math.PI / 2; ring.position.x = 0.1; crank.add(ring);
  for (const [sy, px] of [[1, -0.18], [-1, 0.18]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.035), chromeMat);
    arm.position.set(px * 0.55, sy * 0.09, 0); crank.add(arm);
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.1), lam(0x212121));
    pedal.position.set(px, sy * 0.19, 0); crank.add(pedal);
  }
  g.add(crank);
  // passenger bench: red vinyl cushion, painted side panels, coil springs
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 0.6),
    [seatMat, seatMat, seatMat, lam(0x6d1b1b), seatMat, seatMat]);
  bench.position.set(0, 0.84, -0.58); g.add(bench);
  const panelMat = new THREE.MeshLambertMaterial({ map: sidePanelTex });
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.4, 0.54),
    [panelMat, panelMat, frameMat, frameMat, panelMat, panelMat]);
  benchBase.position.set(0, 0.56, -0.58); g.add(benchBase);
  const springGeo = new THREE.TorusGeometry(0.065, 0.016, 5, 10);
  const springs = new THREE.InstancedMesh(springGeo, chromeMat, 16);
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), one = V3(1, 1, 1);
    let idx = 0;
    for (const sx of [-0.46, 0.46]) for (const sz of [-0.78, -0.38])
      for (let r = 0; r < 4; r++)
        springs.setMatrixAt(idx++, m.compose(V3(sx, 0.68 + r * 0.035, sz), q, one));
  }
  g.add(springs);
  // backrest cushion (front) + folk-art board (rear)
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.8, 0.11),
    [frameMat, frameMat, frameMat, frameMat, seatMat,
     new THREE.MeshLambertMaterial({ map: rickshawArtTex })]);
  back.position.set(0, 1.26, -0.92); back.rotation.x = -0.09; g.add(back);
  // armrest rails
  for (const x of [-0.67, 0.67]) {
    g.add(tube(V3(x, 1.04, -0.92), V3(x, 1.04, -0.24), 0.026, chromeMat));
    g.add(tube(V3(x, 0.86, -0.28), V3(x, 1.04, -0.26), 0.022, chromeMat));
  }
  // arched hood: folk-art cloth outside, red lining inside, side medallions,
  // gold trim arcs, colourful fringe front/back, corner tassels
  const hoodGeo = new THREE.CylinderGeometry(0.84, 0.84, 1.36, 16, 1, true, 0, Math.PI);
  const hood = new THREE.Mesh(hoodGeo,
    new THREE.MeshLambertMaterial({ map: hoodTex, side: THREE.FrontSide }));
  hood.rotation.z = Math.PI / 2; hood.rotation.y = Math.PI / 2;
  hood.position.set(0, 1.34, -0.58); g.add(hood);
  const lining = new THREE.Mesh(new THREE.CylinderGeometry(0.81, 0.81, 1.34, 16, 1, true, 0, Math.PI),
    new THREE.MeshLambertMaterial({ color: 0x9e1b1b, side: THREE.BackSide }));
  lining.rotation.copy(hood.rotation); lining.position.copy(hood.position); g.add(lining);
  for (const x of [-0.685, 0.685]) {
    const trimArc = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.026, 5, 18, Math.PI),
      lam(0xffc107));
    trimArc.rotation.y = Math.PI / 2;
    trimArc.position.set(x, 1.34, -0.58); g.add(trimArc);
  }
  const fringeMat = new THREE.MeshLambertMaterial({
    map: fringeTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
  for (const [fz, ry, fh, fy] of [[0.27, 0, 0.17, 1.27], [-1.43, Math.PI, 0.11, 1.31]]) {
    const fringe = new THREE.Mesh(new THREE.PlaneGeometry(1.38, fh), fringeMat);
    fringe.position.set(0, fy, fz); fringe.rotation.y = ry; g.add(fringe);
  }
  const tasselCols = [0xc62828, 0xffd54f, 0x2e7d32, 0x1565c0];
  [[-0.68, 0.24], [0.68, 0.24], [-0.68, -1.4], [0.68, -1.4]].forEach(([x, z], i) => {
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 7), lam(tasselCols[i % 4]));
    tassel.rotation.x = Math.PI;
    tassel.position.set(x, 1.2, z); g.add(tassel);
  });
  // wooden hood slats fanning up the sides (কাঠের পাটাতন)
  const slatGeo = new THREE.BoxGeometry(0.045, 1.12, 0.035);
  const slats = new THREE.InstancedMesh(slatGeo, woodMat, 10);
  {
    const m = new THREE.Matrix4(), one = V3(1, 1, 1);
    let idx = 0;
    for (const x of [-0.66, 0.66]) for (let i = 0; i < 5; i++) {
      const t = i / 4, tilt = lerp(0.62, -0.5, t);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0));
      const base = V3(x, 0.88, lerp(-0.3, -0.88, t));
      const center = base.clone().add(V3(0, Math.cos(tilt) * 0.52, Math.sin(tilt) * 0.52));
      slats.setMatrixAt(idx++, m.compose(center, q, one));
    }
  }
  g.add(slats);
  // sloped wooden footboard + rear step + number plate
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.045, 0.42),
    [woodMat, woodMat, new THREE.MeshLambertMaterial({ map: footBoardTex }),
     woodMat, woodMat, woodMat]);
  foot.position.set(0, 0.36, -0.08); foot.rotation.x = 0.16; g.add(foot);
  for (const x of [-0.55, 0.55])
    g.add(tube(V3(x, 0.3, 0.08), V3(x, 0.52, -0.34), 0.022, frameMat));
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.2), lam(0x37474f));
  step.position.set(0, 0.3, -1.02); g.add(step);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.15),
    new THREE.MeshLambertMaterial({ map: signTex('ঢাকা-১২৩৪', '#f5f5f5', '#c62828') }));
  plate.position.set(0, 0.46, -1.13); plate.rotation.y = Math.PI; g.add(plate);
  // driver: check shirt, lungi, gamchha on head, sandals
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.34), lam(0x3e2723));
  saddle.position.set(0, 1.0, 0.26); g.add(saddle);
  g.add(tube(V3(0, 0.94, 0.26), V3(0, 1.0, 0.26), 0.03, chromeMat));
  const driver = makePerson(0xffffff, 0x2e9e4f, null, {
    shirtMat: isPlayer
      ? new THREE.MeshLambertMaterial({ map: checkShirtTex })
      : lam(pick(shirtCols)),
    pantsMat: new THREE.MeshLambertMaterial({ map: lungiTex }),
    lungi: true, gamchha: true, sandals: true
  });
  driver.position.set(0, 0.44, 0.26);
  driver.scale.setScalar(0.92);
  const du = driver.userData;
  du.legL.rotation.x = -1.15; du.legR.rotation.x = -0.55;
  du.armL.rotation.x = -0.95; du.armR.rotation.x = -0.95;
  du.armL.rotation.z = 0.35; du.armR.rotation.z = -0.35;
  g.add(driver);
  // passenger (hidden until pickup)
  const passenger = makePerson(pick(shirtCols), 0x37474f);
  passenger.position.set(0, 0.56, -0.58);
  passenger.scale.setScalar(0.92);
  passenger.userData.legL.rotation.x = -1.35;
  passenger.userData.legR.rotation.x = -1.35;
  passenger.visible = false;
  g.add(passenger);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels, driver, passenger, crank, pedalPhase: rand(0, 6) };
  return g;
}

function makeCNG() {
  const g = new THREE.Group();
  const green = lam(0x1b8a3c);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.85, 2.5), green);
  body.position.y = 0.78; g.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.78, 1.7), green);
  cabin.position.set(0, 1.55, -0.25); g.add(cabin);
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.62), darkGlass);
  shield.position.set(0, 1.58, 0.62); shield.rotation.x = -0.18; g.add(shield);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.1, 1.85), lam(0x14401f));
  roof.position.set(0, 1.99, -0.25); g.add(roof);
  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), green);
  cowl.scale.set(1.1, 0.9, 0.8); cowl.position.set(0, 0.72, 1.28); g.add(cowl);
  const wheels = [];
  for (const [x, z] of [[0, 1.25], [-0.58, -0.85], [0.58, -0.85]]) {
    const w = makeWheel(0.3, 0.14); w.position.set(x, 0.3, z); g.add(w); wheels.push(w);
  }
  const driver = makePerson(pick(shirtCols), 0x37474f);
  driver.position.set(0, 0.55, 0.25); driver.scale.setScalar(0.88); g.add(driver);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels };
  return g;
}

function makeBus() {
  const g = new THREE.Group();
  const color = pick(['#1b8a3c', '#1565c0', '#ef6c00', '#00838f']);
  const side = new THREE.MeshLambertMaterial({ map: busSideTex(color, 'উত্তরা ⇄ গুলিস্তান') });
  const front = lam(new THREE.Color(color).getHex());
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.9, 9.2),
    [side, side, lam(0xe0e0e0), lam(0x333333), front, front]);
  body.position.y = 1.85; g.add(body);
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.0), darkGlass);
  shield.position.set(0, 2.45, 4.62); g.add(shield);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.45),
    new THREE.MeshLambertMaterial({ map: signTex('উত্তরা - গুলিস্তান', '#263238') }));
  sign.position.set(0, 3.15, 4.62); g.add(sign);
  const wheels = [];
  for (const [x, z] of [[-1.1, 3.1], [1.1, 3.1], [-1.1, -3.1], [1.1, -3.1]]) {
    const w = makeWheel(0.52, 0.24); w.position.set(x, 0.52, z); g.add(w); wheels.push(w);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels };
  return g;
}

function makeCar() {
  const g = new THREE.Group();
  const color = pick([0xf5f5f5, 0xc0c8ce, 0x212121, 0xb71c1c, 0x1565c0, 0x37474f]);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 4.1), lam(color));
  body.position.y = 0.62; g.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.58, 2.1), darkGlass);
  cabin.position.set(0, 1.18, -0.15); g.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 2.0), lam(color));
  roof.position.set(0, 1.5, -0.15); g.add(roof);
  for (const x of [-0.62, 0.62]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06),
      new THREE.MeshLambertMaterial({ color: 0xfff9c4, emissive: 0x666633 }));
    light.position.set(x, 0.72, 2.06); g.add(light);
  }
  const wheels = [];
  for (const [x, z] of [[-0.82, 1.35], [0.82, 1.35], [-0.82, -1.35], [0.82, -1.35]]) {
    const w = makeWheel(0.34, 0.2); w.position.set(x, 0.34, z); g.add(w); wheels.push(w);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels };
  return g;
}

function makeMoto() {
  const g = new THREE.Group();
  const color = pick([0xb71c1c, 0x212121, 0x1565c0, 0x2e7d32]);
  const wheels = [];
  for (const z of [0.62, -0.62]) {
    const w = makeWheel(0.32, 0.1); w.position.set(0, 0.32, z); g.add(w); wheels.push(w);
  }
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), lam(color));
  tank.scale.set(0.75, 0.7, 1.7); tank.position.set(0, 0.72, 0.08); g.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.75), lam(0x212121));
  seat.position.set(0, 0.82, -0.38); g.add(seat);
  g.add(tube(V3(0, 0.85, 0.45), V3(0, 0.34, 0.62), 0.035, chromeMat));
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 6), chromeMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.02, 0.42); g.add(bar);
  const rider = makePerson(pick(shirtCols), 0x263238);
  rider.position.set(0, 0.45, -0.22); rider.scale.setScalar(0.92);
  rider.userData.legL.rotation.x = -1.2; rider.userData.legR.rotation.x = -1.2;
  rider.userData.armL.rotation.x = -0.85; rider.userData.armR.rotation.x = -0.85;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, 1.7), lam(color));
  helmet.position.y = 1.56; rider.add(helmet);
  g.add(rider);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels };
  return g;
}

// ---------------- Traffic ----------------
const VEHICLE_TYPES = {
  rickshaw: { make: () => makeRickshaw(false), len: 2.2, rad: 0.95, speed: [3.2, 4.6], circles: [[0.4, 0.8], [-0.6, 0.9]] },
  cng:      { make: makeCNG,  len: 2.7, rad: 1.05, speed: [5.5, 8],   circles: [[0.7, 0.85], [-0.7, 0.95]] },
  bus:      { make: makeBus,  len: 9.2, rad: 1.5,  speed: [4.5, 6.5], circles: [[3.2, 1.45], [0, 1.5], [-3.2, 1.45]] },
  car:      { make: makeCar,  len: 4.1, rad: 1.25, speed: [7, 10.5],  circles: [[1.3, 1.05], [-1.3, 1.05]] },
  moto:     { make: makeMoto, len: 1.7, rad: 0.7,  speed: [8, 12],    circles: [[0, 0.65]] }
};
const traffic = [];
function addTraffic(type, dir, laneT, s) {
  const def = VEHICLE_TYPES[type];
  const mesh = def.make();
  scene.add(mesh);
  traffic.push({
    type, def, mesh, dir, laneT, s,
    speed: rand(def.speed[0], def.speed[1]),
    cruise: rand(def.speed[0], def.speed[1]),
    honkCd: rand(2, 9), nearCd: 0, wobble: rand(0, 6)
  });
}
{
  const plan = [
    ['rickshaw', 16, () => 0.02], ['cng', 12, () => pick([0.05, 0.45])],
    ['bus', 8, () => 0.08], ['car', 16, () => pick([0.45, 0.85])],
    ['moto', 12, () => pick([0.3, 0.7])]
  ];
  for (const [type, count, laneFn] of plan) {
    for (let i = 0; i < count; i++) {
      const dir = Math.random() < 0.58 ? 1 : -1;
      addTraffic(type, dir, laneFn(),
        clamp((i + Math.random()) / count * TRACK_LEN + rand(-30, 30), 20, TRACK_LEN - 20));
    }
  }
}
function trafficPos(v) {
  const sm = sampleAt(v.s);
  const offset = (v.dir > 0 ? -1 : 1) * laneMag(v.s, v.laneT);
  const pos = sm.pos.clone().addScaledVector(sm.right, offset);
  const heading = Math.atan2(sm.tan.x * v.dir, sm.tan.z * v.dir);
  return { pos, heading, sm };
}
function updateTraffic(dt, playerPos) {
  for (const v of traffic) {
    // follow vehicle ahead in same lane
    let target = v.cruise;
    for (const o of traffic) {
      if (o === v || o.dir !== v.dir || Math.abs(o.laneT - v.laneT) > 0.18) continue;
      const gap = (o.s - v.s) * v.dir;
      if (gap <= 0) continue;
      const need = (v.def.len + o.def.len) / 2 + 3.2;
      if (gap < need + 7) target = Math.min(target, o.speed * clamp((gap - need) / 7, 0, 1));
    }
    // slow for player ahead in lane
    const { pos } = trafficPos(v);
    const toPlayer = playerPos.clone().sub(pos);
    const aheadDist = toPlayer.length();
    if (aheadDist < 11) {
      const sm = sampleAt(v.s);
      const fwd = sm.tan.clone().multiplyScalar(v.dir);
      if (toPlayer.normalize().dot(fwd) > 0.82) target = Math.min(target, Math.max(0, (aheadDist - 4.5) * 0.9));
    }
    // stop at red / yellow signal
    const nowSec = performance.now() / 1000;
    for (const j of JUNCTIONS) {
      const stopS = j.s - v.dir * 10;
      const gap = (stopS - v.s) * v.dir;
      if (gap > -2 && gap < 30) {
        const state = signalState(j, nowSec);
        if (state === 'red' || (state === 'yellow' && gap > 7)) {
          target = Math.min(target, Math.max(0, (gap - (v.def.len / 2 + 1.2)) * 0.55));
        }
      }
    }
    v.speed += clamp(target - v.speed, -6 * dt, 2.2 * dt);
    v.s += v.speed * v.dir * dt;
    if (v.s > TRACK_LEN - 15) v.s = 25;
    if (v.s < 15) v.s = TRACK_LEN - 25;
    const tp = trafficPos(v);
    v.mesh.position.set(tp.pos.x, 0.02, tp.pos.z);
    v.mesh.visible = tp.pos.distanceToSquared(playerPos) < 195 * 195;
    v.mesh.rotation.y = tp.heading + Math.sin(performance.now() * 0.001 + v.wobble) * 0.008;
    for (const w of v.mesh.userData.wheels) w.rotation.x += v.speed * dt / 0.4;
    if (v.type === 'rickshaw') {
      const u = v.mesh.userData;
      u.pedalPhase += v.speed * dt * 2.4;
      u.driver.userData.legL.rotation.x = -0.85 + Math.sin(u.pedalPhase) * 0.4;
      u.driver.userData.legR.rotation.x = -0.85 + Math.sin(u.pedalPhase + Math.PI) * 0.4;
      if (u.crank) u.crank.rotation.x = -u.pedalPhase;
    }
    v.nearCd = Math.max(0, v.nearCd - dt);
  }
}

// ---------------- Pedestrians ----------------
const pedestrians = [];
for (let i = 0; i < 18; i++) {
  const mesh = makePerson(pick(shirtCols), pick([0x37474f, 0x4e342e, 0x263238, 0x1a237e]));
  scene.add(mesh);
  const crossing = i < 9;
  const j = pick(JUNCTIONS);
  pedestrians.push({
    mesh, s: crossing ? j.s + rand(-7, 7) : rand(40, TRACK_LEN - 40),
    side: Math.random() < 0.5 ? -1 : 1,
    offset: crossing ? rand(-14, 14) : 0,
    crossing, dir: Math.random() < 0.5 ? 1 : -1,
    speed: rand(0.9, 1.5), phase: rand(0, 6), wait: rand(0, 4)
  });
}
function updatePedestrians(dt, playerPos) {
  for (const p of pedestrians) {
    p.phase += dt * p.speed * 5.2;
    if (playerPos && Math.abs(p.s - player.s) > 460) {
      // recycle near the player so the street always feels alive
      const ns = clamp(player.s + rand(70, 340) * (Math.random() < 0.8 ? 1 : -1), 30, TRACK_LEN - 30);
      if (p.crossing) {
        let best = JUNCTIONS[0];
        for (const j of JUNCTIONS) if (Math.abs(j.s - ns) < Math.abs(best.s - ns)) best = j;
        p.s = best.s + rand(-7, 7);
        p.offset = (Math.random() < 0.5 ? -1 : 1) * (halfRoad(p.s) + 2);
      } else p.s = ns;
    }
    if (p.crossing) {
      if (p.wait > 0) { p.wait -= dt; }
      else {
        p.offset += p.dir * p.speed * dt;
        const lim = halfRoad(p.s) + 2.2;
        if (p.offset > lim || p.offset < -lim) { p.dir *= -1; p.wait = rand(1, 5); }
      }
    } else {
      p.s += p.dir * p.speed * dt;
      p.s = clamp(p.s, 20, TRACK_LEN - 20);
      if (Math.random() < dt * 0.02) p.dir *= -1;
    }
    const sm = sampleAt(p.s);
    const pos = sm.pos.clone().addScaledVector(sm.right,
      p.crossing ? p.offset : p.side * (halfRoad(p.s) + 1.7));
    p.mesh.position.set(pos.x, 0.07 + Math.abs(Math.sin(p.phase)) * 0.04, pos.z);
    const fwd = p.crossing
      ? sm.right.clone().multiplyScalar(p.dir)
      : sm.tan.clone().multiplyScalar(p.dir);
    p.mesh.rotation.y = Math.atan2(fwd.x, fwd.z);
    if (playerPos) p.mesh.visible = pos.distanceToSquared(playerPos) < 110 * 110;
    const moving = !p.crossing || p.wait <= 0;
    const swing = moving ? Math.sin(p.phase) * 0.55 : 0;
    p.mesh.userData.legL.rotation.x = swing;
    p.mesh.userData.legR.rotation.x = -swing;
    p.mesh.userData.armL.rotation.x = -swing * 0.8;
    p.mesh.userData.armR.rotation.x = swing * 0.8;
  }
}

// ---------------- Audio (synthesized) ----------------
let audioCtx = null, masterGain = null, soundOn = true, windGain = null;
function initAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = soundOn ? 0.9 : 0;
    masterGain.connect(audioCtx.destination);
    // city ambience: filtered noise
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = audioCtx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = audioCtx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    const g = audioCtx.createGain(); g.gain.value = 0.05;
    src.connect(filt).connect(g).connect(masterGain); src.start();
    // wind
    const wsrc = audioCtx.createBufferSource(); wsrc.buffer = buf; wsrc.loop = true; wsrc.playbackRate.value = 1.7;
    const wf = audioCtx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900;
    windGain = audioCtx.createGain(); windGain.gain.value = 0;
    wsrc.connect(wf).connect(windGain).connect(masterGain); wsrc.start();
  } catch (e) { /* no audio */ }
}
function tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slideTo = null) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + when;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(masterGain);
  o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  bell() { tone(2093, 0.35, 'triangle', 0.22); tone(2637, 0.3, 'sine', 0.14, 0.02); tone(2093, 0.4, 'triangle', 0.2, 0.16); },
  horn() { tone(392, 0.4, 'square', 0.07); tone(494, 0.4, 'square', 0.07); },
  coin() { [988, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.22, 'triangle', 0.18, i * 0.09)); },
  pickup() { tone(659, 0.18, 'triangle', 0.18); tone(880, 0.28, 'triangle', 0.18, 0.12); },
  thud() { tone(90, 0.3, 'sine', 0.5, 0, 45); tone(1400, 0.08, 'square', 0.05); },
  bad() { tone(220, 0.35, 'sawtooth', 0.1, 0, 160); }
};

// ---------------- Player ----------------
const playerMesh = makeRickshaw(true);
scene.add(playerMesh);
const player = {
  pos: new THREE.Vector3(), heading: 0, speed: 0, steer: 0,
  sIdx: 0, s: 0, offset: -13.4, crashCd: 0, wrongTimer: 0, wrongFineCd: 0, shake: 0, prevS: 30
};
function resetPlayer() {
  const sm = sampleAt(30);
  player.pos.copy(sm.pos).addScaledVector(sm.right, -laneMag(30, 0.02)); player.pos.y = 0.02;
  player.heading = Math.atan2(sm.tan.x, sm.tan.z);
  player.speed = 0; player.s = 30; player.prevS = 30;
  player.sIdx = Math.round(30 / SAMPLE_STEP);
}
resetPlayer();

const input = { left: false, right: false, pedal: false, brake: false };
const keyMap = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'pedal', KeyW: 'pedal', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake'
};
addEventListener('keydown', e => {
  if (keyMap[e.code]) { input[keyMap[e.code]] = true; e.preventDefault(); }
  if (e.code === 'KeyH') doHorn();
  if (e.code === 'KeyC') toggleCamera();
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
addEventListener('keyup', e => { if (keyMap[e.code]) input[keyMap[e.code]] = false; });

function bindButton(id, prop, onTap) {
  const el = document.getElementById(id);
  const on = e => { e.preventDefault(); el.classList.add('pressed'); if (prop) input[prop] = true; if (onTap) onTap(); };
  const off = e => { e.preventDefault(); el.classList.remove('pressed'); if (prop) input[prop] = false; };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}

// ---------------- Game state / mission ----------------
const game = {
  running: false, paused: false, money: 0, trips: 0, stars: 0,
  camMode: 0, area: '', demo: new URLSearchParams(location.search).has('demo')
};
let best = { money: 0, trips: 0 };
try { best = JSON.parse(localStorage.getItem('dhakaRickshawBest') || '{"money":0,"trips":0}'); } catch (e) {}

// marker visuals
const markerRing = new THREE.Mesh(
  new THREE.RingGeometry(2.2, 2.9, 36),
  new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
);
markerRing.rotation.x = -Math.PI / 2; markerRing.position.y = 0.09;
scene.add(markerRing);
const markerArrow = new THREE.Mesh(
  new THREE.ConeGeometry(0.85, 1.9, 4),
  new THREE.MeshLambertMaterial({ color: 0xff8f00, emissive: 0x663c00 })
);
markerArrow.rotation.x = Math.PI;
scene.add(markerArrow);
const guideArrow = new THREE.Mesh(
  new THREE.ConeGeometry(0.42, 1.15, 4),
  new THREE.MeshLambertMaterial({ color: 0xffd54f, emissive: 0x665500 })
);
scene.add(guideArrow);
const waitingPassenger = makePerson(pick(shirtCols), 0x37474f);
scene.add(waitingPassenger);
const destFlag = new THREE.Group();
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 6), lam(0xffffff));
  pole.position.y = 2.2; destFlag.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.0),
    new THREE.MeshLambertMaterial({ color: 0x0b6e4f, side: THREE.DoubleSide }));
  flag.position.set(0.88, 3.85, 0); destFlag.add(flag);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), lam(0xc62828));
  disc.position.set(0.88, 3.85, 0.02); destFlag.add(disc);
  destFlag.visible = false;
  scene.add(destFlag);
}

const mission = {
  state: 'none', // toPassenger | toDestination
  pickupS: 0, pickupSide: -1, destS: 0, destSide: -1,
  fare: 0, timeLeft: 0, timeTotal: 1, crashes: 0, spawnTimer: 0, destArea: ''
};
function spawnPassenger() {
  const dir = player.s < TRACK_LEN - 520 ? 1 : -1;
  mission.pickupS = clamp(player.s + dir * (game.demo ? rand(45, 80) : rand(80, 210)), 45, TRACK_LEN - 45);
  mission.pickupSide = dir > 0 ? (Math.random() < 0.85 ? -1 : 1) : (Math.random() < 0.85 ? 1 : -1);
  mission.state = 'toPassenger';
  mission.crashes = 0;
  const sm = sampleAt(mission.pickupS);
  const p = sm.pos.clone().addScaledVector(sm.right,
    mission.pickupSide * (halfRoad(mission.pickupS) + 1.7));
  waitingPassenger.visible = true;
  waitingPassenger.position.set(p.x, 0.07, p.z);
  waitingPassenger.rotation.y = Math.atan2(-sm.right.x * mission.pickupSide, -sm.right.z * mission.pickupSide);
  destFlag.visible = false;
}
function zonePoint(s, side) { return pointAt(s, side * (halfRoad(s) - 2.0), 0); }
function startTrip() {
  const want = game.demo ? rand(130, 210) : rand(230, 540);
  const dir = mission.pickupS < TRACK_LEN - 620 ? 1 : -1;
  mission.destS = clamp(mission.pickupS + dir * want, 55, TRACK_LEN - 55);
  const dist = Math.abs(mission.destS - mission.pickupS);
  mission.destSide = dir > 0 ? (Math.random() < 0.85 ? -1 : 1) : (Math.random() < 0.85 ? 1 : -1);
  mission.fare = Math.round((40 + dist * 0.13) / 5) * 5;
  mission.timeTotal = mission.timeLeft = dist / 6.2 + 16;
  mission.destArea = areaAt(mission.destS);
  mission.state = 'toDestination';
  waitingPassenger.visible = false;
  playerMesh.userData.passenger.visible = true;
  const sm = sampleAt(mission.destS);
  const p = sm.pos.clone().addScaledVector(sm.right,
    mission.destSide * (halfRoad(mission.destS) + 1.7));
  destFlag.position.set(p.x, 0, p.z);
  destFlag.visible = true;
  sfx.pickup();
  popup(`যাত্রী উঠেছে! গন্তব্য: ${mission.destArea}`);
}
function completeTrip() {
  const timeFrac = clamp(mission.timeLeft / mission.timeTotal, 0, 1);
  let pay = mission.fare;
  if (mission.timeLeft > 0) pay += Math.round(mission.fare * 0.5 * timeFrac / 5) * 5;
  else pay = Math.round(pay * 0.6 / 5) * 5;
  const stars = (mission.crashes === 0 && timeFrac > 0.22) ? 3 : (mission.crashes <= 1 && mission.timeLeft > 0) ? 2 : 1;
  game.money += pay; game.trips++; game.stars += stars;
  playerMesh.userData.passenger.visible = false;
  destFlag.visible = false;
  sfx.coin();
  popup(`${'⭐'.repeat(stars)} ভাড়া ৳${toBn(pay)}`);
  mission.state = 'none';
  mission.spawnTimer = 1.4;
  if (game.money > best.money) {
    best = { money: game.money, trips: game.trips };
    try { localStorage.setItem('dhakaRickshawBest', JSON.stringify(best)); } catch (e) {}
  }
}

// ---------------- HUD ----------------
const $ = id => document.getElementById(id);
function popup(text, bad = false) {
  const el = document.createElement('div');
  el.className = 'popup' + (bad ? ' bad' : '');
  el.textContent = text;
  $('popup-layer').appendChild(el);
  setTimeout(() => el.remove(), 1850);
}
function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${toBn(Math.floor(sec / 60))}:${toBn(String(sec % 60).padStart(2, '0'))}`;
}
let hudTimer = 0;
function updateHUD(dt) {
  hudTimer -= dt;
  if (hudTimer > 0) return;
  hudTimer = 0.12;
  $('money-pill').textContent = `৳ ${toBn(game.money)}`;
  $('trips-pill').textContent = `🧑 যাত্রী ${toBn(game.trips)}`;
  $('stars-pill').textContent = `⭐ ${toBn(game.stars)}`;
  $('speed-pill').textContent = `${toBn(Math.abs(player.speed) * 3.6)} কিমি/ঘণ্টা`;
  const banner = $('mission-banner');
  if (mission.state === 'toPassenger') {
    const d = player.pos.distanceTo(zonePoint(mission.pickupS, mission.pickupSide));
    banner.innerHTML = `🧑 যাত্রীর কাছে গিয়ে থামুন<small>দূরত্ব ${toBn(d)} মিটার · এলাকা: ${areaAt(mission.pickupS)}</small>`;
  } else if (mission.state === 'toDestination') {
    const d = player.pos.distanceTo(zonePoint(mission.destS, mission.destSide));
    banner.innerHTML = `🎯 গন্তব্য: ${mission.destArea} — ভাড়া ৳${toBn(mission.fare)}<small>দূরত্ব ${toBn(d)} মিটার · সময় ${fmtTime(mission.timeLeft)}${mission.timeLeft <= 0 ? ' (দেরি!)' : ''}</small>`;
  } else {
    banner.innerHTML = `পরের যাত্রী খুঁজছি…<small>রাস্তা ধরে এগিয়ে যান</small>`;
  }
  drawMinimap();
}
// minimap
const mm = $('minimap').getContext('2d');
function mmY(s) { return 14 + clamp(s, 0, TRACK_LEN) / TRACK_LEN * 180; }
function drawMinimap() {
  mm.clearRect(0, 0, 208, 208);
  // route line, Uttara (top) -> Gulistan (bottom)
  mm.strokeStyle = 'rgba(255,255,255,.95)'; mm.lineWidth = 9; mm.lineCap = 'round';
  mm.beginPath(); mm.moveTo(104, mmY(0)); mm.lineTo(104, mmY(TRACK_LEN)); mm.stroke();
  mm.fillStyle = '#0b6e4f';
  mm.font = '900 19px "Noto Sans Bengali",sans-serif';
  mm.textAlign = 'left'; mm.textBaseline = 'middle';
  for (const a of AREAS) {
    const y = mmY(a.fromS);
    mm.fillStyle = '#ffd54f';
    mm.beginPath(); mm.arc(104, y, 4.5, 0, 7); mm.fill();
    if (['উত্তরা', 'বিমানবন্দর', 'মহাখালী', 'ফার্মগেট', 'শাহবাগ', 'গুলিস্তান'].includes(a.name)) {
      mm.fillStyle = '#ffffff';
      mm.fillText(a.name, 116, y);
    }
  }
  if (mission.state !== 'none') {
    const ts = mission.state === 'toPassenger' ? mission.pickupS : mission.destS;
    mm.fillStyle = '#ffd54f';
    mm.beginPath(); mm.arc(104, mmY(ts), 10, 0, 7); mm.fill();
    mm.strokeStyle = '#ff8f00'; mm.lineWidth = 3; mm.stroke();
  }
  mm.save(); mm.translate(104, mmY(player.s));
  mm.rotate(Math.atan2(Math.sin(player.heading), Math.cos(player.heading)) + Math.PI);
  mm.fillStyle = '#ff5252';
  mm.beginPath(); mm.moveTo(0, -12); mm.lineTo(9, 10); mm.lineTo(-9, 10); mm.closePath(); mm.fill();
  mm.restore();
}

// ---------------- Actions ----------------
function doHorn() {
  if (!game.running || game.paused) return;
  sfx.bell();
  for (const p of pedestrians) {
    if (p.mesh.position.distanceTo(player.pos) < 13 && p.crossing && p.wait <= 0) p.speed = 2.6;
  }
  for (const v of traffic) {
    if (v.mesh.position.distanceTo(player.pos) < 15 && Math.random() < 0.4 && v.honkCd <= 0) {
      v.honkCd = rand(4, 9);
      setTimeout(() => sfx.horn(), rand(150, 500));
    }
  }
}
function toggleCamera() {
  game.camMode = (game.camMode + 1) % 2;
  popup(game.camMode === 0 ? '📷 পেছনের ক্যামেরা' : '📷 ওপরের ক্যামেরা');
}
function toggleSound() {
  soundOn = !soundOn;
  if (masterGain) masterGain.gain.value = soundOn ? 0.9 : 0;
  $('btn-sound').textContent = soundOn ? '🔊' : '🔇';
}
function togglePause(force) {
  if (!game.running) return;
  game.paused = force !== undefined ? force : !game.paused;
  $('pause-overlay').style.display = game.paused ? 'flex' : 'none';
  if (game.paused) {
    $('pause-stats').innerHTML =
      `আয় ৳${toBn(game.money)} · যাত্রী ${toBn(game.trips)} জন · ⭐ ${toBn(game.stars)}`;
  }
}
bindButton('btn-left', 'left'); bindButton('btn-right', 'right');
bindButton('btn-pedal', 'pedal'); bindButton('btn-brake', 'brake');
bindButton('btn-horn', null, doHorn);
bindButton('btn-cam', null, toggleCamera);
bindButton('btn-sound', null, toggleSound);
bindButton('btn-pause', null, () => togglePause());
$('btn-resume').addEventListener('click', () => togglePause(false));
$('btn-start').addEventListener('click', startGame);
if (best.money > 0) $('best-line').textContent = `🏆 সেরা আয়: ৳${toBn(best.money)} (${toBn(best.trips)} যাত্রী)`;

function startGame() {
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  $('menu-overlay').style.display = 'none';
  $('hud').style.display = 'block';
  game.running = true; game.paused = false;
  if (mission.state === 'none') spawnPassenger();
  popup('চলুন, যাত্রী তুলুন! 🛺');
}

// ---------------- Player update ----------------
function nearestSample() {
  let bestI = player.sIdx, bestD = Infinity;
  for (let k = -45; k <= 45; k++) {
    const i = clamp(player.sIdx + k, 0, N_SAMPLES);
    const d = samples[i].pos.distanceToSquared(player.pos);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  player.sIdx = bestI;
  const sm = samples[bestI];
  player.s = sm.s + clamp(player.pos.clone().sub(sm.pos).dot(sm.tan), -SAMPLE_STEP, SAMPLE_STEP);
  player.offset = player.pos.clone().sub(sm.pos).dot(sm.right);
  return sm;
}
function registerCrash(fine, label) {
  if (player.crashCd > 0) return;
  player.crashCd = 1.4;
  player.shake = 0.55;
  sfx.thud();
  if (mission.state === 'toDestination') mission.crashes++;
  if (fine > 0 && game.money > 0) {
    const cut = Math.min(fine, game.money);
    game.money -= cut;
    popup(`${label} -৳${toBn(cut)}`, true);
  } else popup(label, true);
}
function updatePlayer(dt) {
  const steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  player.steer = lerp(player.steer, steerTarget, clamp(dt * 9, 0, 1));
  const offroad = Math.abs(player.offset) > halfRoad(player.s) + 0.4;
  const maxSpeed = offroad ? 3.6 : 12.5;
  if (input.pedal) player.speed += 4.4 * dt * (1 - Math.max(0, player.speed) / (maxSpeed * 1.25));
  if (input.brake) {
    if (player.speed > 0.4) player.speed -= 9.5 * dt;
    else player.speed = Math.max(-3, player.speed - 3.2 * dt);
  }
  if (!input.pedal && !input.brake) {
    player.speed -= player.speed * 0.55 * dt + Math.sign(player.speed) * 0.35 * dt;
    if (Math.abs(player.speed) < 0.06) player.speed = 0;
  }
  player.speed = clamp(player.speed, -3, maxSpeed + 1.5);
  if (player.speed > maxSpeed) player.speed = Math.max(maxSpeed, player.speed - 6 * dt);
  const turnFactor = clamp(player.speed / 5.5, -1, 1);
  player.heading += player.steer * 1.85 * turnFactor * dt;
  const fwd = V3(Math.sin(player.heading), 0, Math.cos(player.heading));
  player.pos.addScaledVector(fwd, player.speed * dt);
  player.pos.y = 0.02;
  const sm = nearestSample();
  // route ends: gentle stop at Uttara / Gulistan
  if (player.s < 16 && player.speed < 0) player.speed = 0;
  if (player.s > TRACK_LEN - 18 && player.speed > 0) {
    player.speed = Math.max(0, player.speed - 8 * dt);
    if (player.wrongFineCd <= 0) { popup('🏁 গুলিস্তান পৌঁছে গেছেন! ঘুরে আবার যাত্রী তুলুন'); player.wrongFineCd = 6; }
  }
  // red-light fine
  const nowSec = performance.now() / 1000;
  for (const j of JUNCTIONS) {
    const crossed = (player.prevS < j.s && player.s >= j.s) ||
                    (player.prevS > j.s && player.s <= j.s);
    if (crossed && Math.abs(player.speed) > 2.2 && signalState(j, nowSec) === 'red') {
      if (game.money > 0) {
        const cut = Math.min(20, game.money);
        game.money -= cut;
        popup(`🔴 লাল বাতি ভাঙলেন! -৳${toBn(cut)}`, true);
      } else popup('🔴 লাল বাতি ভাঙলেন!', true);
      sfx.bad();
    }
  }
  player.prevS = player.s;
  // building wall
  const wallAt = halfRoad(player.s) + 3.5;
  if (Math.abs(player.offset) > wallAt) {
    const excess = Math.abs(player.offset) - wallAt;
    player.pos.addScaledVector(sm.right, -Math.sign(player.offset) * excess);
    if (Math.abs(player.speed) > 3.5) registerCrash(0, '💥 দেয়ালে ধাক্কা!');
    player.speed *= 0.55;
    nearestSample();
  }
  // wrong way
  const headingDot = fwd.dot(sm.tan);
  const wrong = Math.abs(player.speed) > 3 &&
    ((player.offset < -1 && headingDot < -0.55) || (player.offset > 1 && headingDot > 0.55));
  player.wrongTimer = wrong ? player.wrongTimer + dt : 0;
  $('wrong-way').style.display = player.wrongTimer > 1.1 ? 'block' : 'none';
  player.wrongFineCd -= dt;
  if (player.wrongTimer > 2.2 && player.wrongFineCd <= 0) {
    player.wrongFineCd = 4;
    if (game.money > 0) { game.money = Math.max(0, game.money - 5); popup('উল্টো পথের জরিমানা -৳৫', true); }
    sfx.bad();
  }
  player.crashCd = Math.max(0, player.crashCd - dt);
  // collisions with traffic
  const pCircles = [[0.55, 0.72], [-0.6, 0.92]].map(([dz, r]) => ({
    p: player.pos.clone().addScaledVector(fwd, dz), r
  }));
  for (const v of traffic) {
    const vp = v.mesh.position;
    if (vp.distanceToSquared(player.pos) > 160) continue;
    const vf = V3(Math.sin(v.mesh.rotation.y), 0, Math.cos(v.mesh.rotation.y));
    for (const [dz, r] of v.def.circles) {
      const c = vp.clone().addScaledVector(vf, dz);
      for (const pc of pCircles) {
        const delta = pc.p.clone().sub(c); delta.y = 0;
        const dist = delta.length(), minD = r + pc.r;
        if (dist < minD && dist > 0.001) {
          const impact = Math.abs(player.speed);
          player.pos.addScaledVector(delta.normalize(), minD - dist);
          if (impact > 3) registerCrash(10, '💥 ধাক্কা! জরিমানা');
          player.speed *= 0.32;
        }
      }
    }
    // near miss
    const d = vp.distanceTo(player.pos);
    if (d < 3.1 && d > 1.7 && Math.abs(player.speed) > 6.5 && v.nearCd <= 0 && player.crashCd <= 0) {
      v.nearCd = 6;
      game.money += 5;
      popup('😲 কাছ দিয়ে পাশ! +৳৫');
      tone(1568, 0.18, 'triangle', 0.15);
    }
    v.honkCd = Math.max(0, v.honkCd - dt);
  }
  // pedestrians
  for (const p of pedestrians) {
    if (p.mesh.position.distanceTo(player.pos) < 0.95 && Math.abs(player.speed) > 1.2) {
      p.offset += (p.offset >= 0 ? 1 : -1) * 2.4;
      p.wait = 2;
      registerCrash(15, '🚶 পথচারীকে ভয় দেখালেন!');
      player.speed *= 0.4;
    }
  }
  // mesh + animation
  playerMesh.position.copy(player.pos);
  playerMesh.rotation.y = player.heading;
  playerMesh.rotation.z = -player.steer * clamp(player.speed / 12, 0, 1) * 0.07;
  const u = playerMesh.userData;
  for (const w of u.wheels) w.rotation.x += player.speed * dt / 0.42;
  u.pedalPhase += player.speed * dt * 2.4;
  const pedaling = Math.abs(player.speed) > 0.3;
  u.driver.userData.legL.rotation.x = pedaling ? -0.85 + Math.sin(u.pedalPhase) * 0.42 : -0.95;
  u.driver.userData.legR.rotation.x = pedaling ? -0.85 + Math.sin(u.pedalPhase + Math.PI) * 0.42 : -0.75;
  if (u.crank) u.crank.rotation.x = -u.pedalPhase;
  if (windGain) windGain.gain.value = clamp(Math.abs(player.speed) / 12, 0, 1) * 0.05;
}

// ---------------- Mission update ----------------
function updateMission(dt) {
  if (mission.state === 'none') {
    mission.spawnTimer -= dt;
    markerRing.visible = markerArrow.visible = guideArrow.visible = false;
    if (mission.spawnTimer <= 0) spawnPassenger();
    return;
  }
  const isPickup = mission.state === 'toPassenger';
  const zp = isPickup ? zonePoint(mission.pickupS, mission.pickupSide)
                      : zonePoint(mission.destS, mission.destSide);
  markerRing.visible = markerArrow.visible = guideArrow.visible = true;
  markerRing.position.set(zp.x, 0.09, zp.z);
  const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.13;
  markerRing.scale.setScalar(pulse);
  markerRing.material.color.set(isPickup ? 0xffd54f : 0x69f0ae);
  markerArrow.position.set(zp.x, 3.6 + Math.sin(performance.now() * 0.004) * 0.45, zp.z);
  markerArrow.rotation.y += dt * 2.2;
  // guide arrow above player
  const toTarget = zp.clone().sub(player.pos);
  guideArrow.position.copy(player.pos).setY(2.9 + Math.sin(performance.now() * 0.005) * 0.12);
  toTarget.y = 0;
  if (toTarget.lengthSq() > 0.01) {
    guideArrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), toTarget.normalize());
  }
  if (!isPickup) mission.timeLeft -= dt;
  const dist = player.pos.distanceTo(zp);
  if (dist < 4.2 && Math.abs(player.speed) < 0.85) {
    if (isPickup) startTrip(); else completeTrip();
  }
  // waiting passenger wave
  if (isPickup) {
    waitingPassenger.userData.armR.rotation.z = -2.6 + Math.sin(performance.now() * 0.012) * 0.5;
    waitingPassenger.position.y = 0.07 + Math.abs(Math.sin(performance.now() * 0.006)) * 0.07;
  }
}

// ---------------- Camera ----------------
const camPos = new THREE.Vector3(0, 30, -40);
function updateCamera(dt) {
  const fwd = V3(Math.sin(player.heading), 0, Math.cos(player.heading));
  let desired, look;
  if (!game.running) {
    const t = performance.now() * 0.00012;
    desired = V3(player.pos.x + Math.sin(t) * 17, 7.5, player.pos.z + Math.cos(t) * 17);
    look = player.pos.clone().setY(1.4);
    camPos.lerp(desired, clamp(dt * 1.6, 0, 1));
  } else if (game.camMode === 2) {
    const right = V3(fwd.z, 0, -fwd.x);
    desired = player.pos.clone().addScaledVector(right, 6.4).addScaledVector(fwd, 1.2).setY(2.3);
    look = player.pos.clone().setY(1.05);
    camPos.lerp(desired, clamp(dt * 6, 0, 1));
  } else if (game.camMode === 0) {
    desired = player.pos.clone().addScaledVector(fwd, -9.6).setY(4.7);
    look = player.pos.clone().addScaledVector(fwd, 6.5).setY(1.35);
    camPos.lerp(desired, clamp(dt * 4.2, 0, 1));
  } else {
    desired = player.pos.clone().addScaledVector(fwd, -11).setY(47);
    look = player.pos.clone().addScaledVector(fwd, 5).setY(0);
    camPos.lerp(desired, clamp(dt * 3.2, 0, 1));
  }
  camera.position.copy(camPos);
  if (player.shake > 0) {
    player.shake -= dt;
    camera.position.x += rand(-1, 1) * player.shake * 0.35;
    camera.position.y += rand(-1, 1) * player.shake * 0.3;
  }
  camera.lookAt(look);
  const targetFov = 62 + clamp(Math.abs(player.speed) / 12.5, 0, 1) * 7;
  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov = lerp(camera.fov, targetFov, dt * 3);
    camera.updateProjectionMatrix();
  }
  sun.position.copy(player.pos).add(V3(55, 85, 35));
  sun.target.position.copy(player.pos);
}

// ---------------- Demo autopilot (for testing) ----------------
function demoDrive() {
  const zone = mission.state === 'toPassenger' ? zonePoint(mission.pickupS, mission.pickupSide)
             : mission.state === 'toDestination' ? zonePoint(mission.destS, mission.destSide) : null;
  const zoneDist = zone ? player.pos.distanceTo(zone) : 999;
  const lookS = player.s + 17;
  let lane = -laneMag(player.s, 0.02);
  for (const v of traffic) {
    if (v.dir !== 1) continue;
    const gap = v.s - player.s;
    const vOff = -laneMag(v.s, v.laneT);
    if (gap > 4 && gap < 16 && Math.abs(vOff - player.offset) < 2.4) {
      lane = -laneMag(player.s, 0.45);
    }
  }
  const target = zoneDist < 26 ? zone : pointAt(lookS, lane);
  const desired = Math.atan2(target.x - player.pos.x, target.z - player.pos.z);
  const diff = wrapAngle(desired - player.heading);
  input.left = diff > 0.06; input.right = diff < -0.06;
  let wantSpeed = zoneDist < 30 ? Math.max(0, (zoneDist - 2.2) * 0.42) : 99;
  const nowSec = performance.now() / 1000;
  for (const j of JUNCTIONS) {
    const gap = (j.s - 10) - player.s;
    if (gap > 1 && gap < 34 && signalState(j, nowSec) === 'red') {
      wantSpeed = Math.min(wantSpeed, Math.max(0, (gap - 2.5) * 0.5));
    }
  }
  input.pedal = player.speed < wantSpeed;
  input.brake = player.speed > wantSpeed + 0.4;
}

// ---------------- Main loop ----------------
const TIME_SCALE = clamp(parseFloat(new URLSearchParams(location.search).get('ts') || '1') || 1, 1, 6);
let last = performance.now(), fpsAcc = 0, fpsCount = 0, fpsTimer = 0, curFps = 60;
let areaTimer = 0;
function animate(now) {
  requestAnimationFrame(animate);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsAcc += dt; fpsCount++; fpsTimer += dt;
  if (fpsTimer > 2.5) {
    curFps = fpsCount / fpsAcc;
    // auto quality: drop pixel ratio if struggling
    if (curFps < 26 && renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.5));
    }
    fpsAcc = 0; fpsCount = 0; fpsTimer = 0;
  }
  if (game.running && !game.paused) {
    let remain = dt * TIME_SCALE;
    while (remain > 0) {
      const step = Math.min(remain, 0.033);
      if (game.demo) demoDrive();
      updatePlayer(step);
      updateTraffic(step, player.pos);
      updatePedestrians(step, player.pos);
      updateMission(step);
      remain -= step;
    }
    updateHUD(dt);
    updateChunks(player.s);
    updateSignals(performance.now() / 1000);
    updateMetro(dt);
    areaTimer -= dt;
    if (areaTimer <= 0) {
      areaTimer = 0.5;
      const a = areaAt(player.s);
      if (a !== game.area) {
        game.area = a;
        const el = $('area-label');
        el.textContent = `📍 ${a}`;
        el.style.opacity = 1;
        setTimeout(() => el.style.opacity = 0, 2600);
      }
    }
  } else {
    updateChunks(player.s);
    updateSignals(performance.now() / 1000);
    updateMetro(dt * 0.6);
    updateTraffic(dt * 0.6, player.pos);
    updatePedestrians(dt * 0.6, player.pos);
    playerMesh.position.copy(player.pos);
    playerMesh.rotation.y = player.heading;
  }
  updateCamera(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

if (game.demo) {
  const startS = parseFloat(new URLSearchParams(location.search).get('s') || '0');
  if (startS > 0) {
    const sm = sampleAt(startS);
    player.pos.copy(sm.pos).addScaledVector(sm.right, -laneMag(startS, 0.02));
    player.pos.y = 0.02;
    player.heading = Math.atan2(sm.tan.x, sm.tan.z);
    player.s = player.prevS = startS;
    player.sIdx = Math.round(startS / SAMPLE_STEP);
    camPos.copy(player.pos).add(new THREE.Vector3(0, 6, 14));
  }
  const cam = new URLSearchParams(location.search).get('cam');
  if (cam === 'top') game.camMode = 1;
  if (cam === 'side') game.camMode = 2;
  startGame();
}
window.__game = {
  version: VERSION,
  get state() {
    return {
      money: game.money, trips: game.trips, stars: game.stars,
      speedKmh: Math.round(Math.abs(player.speed) * 3.6),
      mission: mission.state, fps: Math.round(curFps),
      playerS: Math.round(player.s), offset: +player.offset.toFixed(1),
      traffic: traffic.length, trackLen: Math.round(TRACK_LEN), area: areaAt(player.s),
      drawCalls: renderer.info.render.calls, kenney: kenneyInstanceCount
    };
  }
};
