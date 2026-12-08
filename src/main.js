// PITCH ZERO — A1 core loop. Three.js r187 WebGLRenderer, hand-rolled sim
// (see sim.js). Stylized Arcade: flat-shaded low-poly, candy palette,
// zero textures (procedural canvas only), one sun + hemisphere, one shadow map.
import * as THREE from 'three';
import {
  TUNING, PITCH, GOAL, BALL_R, createMatch, startMatch, stepMatch,
  switchControl, pauseMatch, resumeMatch, toMenu, controlledPlayer,
  playerById, logEvent, doPass, doShoot, doTackle, forceGoal, setClock,
} from './sim.js';

// ---------- palette (style bible) ----------
const C = {
  grassA: 0x4caf50, grassB: 0x66bb6a, line: 0xffffff,
  blue: 0x007aff, red: 0xff3b30, keeper: 0xb8e62e,
  ballWhite: 0xffffff, ballBlack: 0x111111,
  skin: 0xf2c89b, hair: 0x2b2b2b, boots: 0x1a1a1a,
  sky: 0x7ec8f7, sun: 0xfff2d9, hemiSky: 0xbfe3ff, hemiGround: 0x7a9a5a,
  ink: 0x14213d, accent: 0xffd60a,
};

// ---------- renderer / scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
// Sky gradient (style bible #7EC8F7 -> #E8F7FF), procedural canvas, no file.
function skyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 4; cv.height = 512;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#7EC8F7');
  grad.addColorStop(1, '#E8F7FF');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
scene.background = skyTexture();
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
camera.position.set(-13, 16, 0);
camera.lookAt(3, 0, 0);

const sun = new THREE.DirectionalLight(C.sun, 2.2);
sun.position.set(18, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.far = 80;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(new THREE.HemisphereLight(C.hemiSky, C.hemiGround, 1.1));

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- materials ----------
function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color, flatShading: true, roughness: 0.9, metalness: 0, ...extra,
  });
}

// ---------- pitch ----------
function grassTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 640;
  const g = cv.getContext('2d');
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 === 0 ? '#4CAF50' : '#66BB6A';
    g.fillRect((i * cv.width) / stripes, 0, cv.width / stripes + 1, cv.height);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(PITCH.halfX * 2, PITCH.halfZ * 2),
  new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95, metalness: 0 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// White pitch lines as flat geometry slightly above the grass.
const lineMat = std(C.line);
function flatBox(w, d, x, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), lineMat);
  m.position.set(x, 0.015, z);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
const LW = 0.18; // line width
flatBox(PITCH.halfX * 2, LW, 0, -PITCH.halfZ); // boundaries
flatBox(PITCH.halfX * 2, LW, 0, PITCH.halfZ);
flatBox(LW, PITCH.halfZ * 2, -PITCH.halfX, 0);
flatBox(LW, PITCH.halfZ * 2, PITCH.halfX, 0);
flatBox(LW, PITCH.halfZ * 2, 0, 0); // halfway line
// Centre circle r=4 (ring) + spot.
const circle = new THREE.Mesh(new THREE.RingGeometry(4 - LW / 2, 4 + LW / 2, 64), lineMat);
circle.rotation.x = -Math.PI / 2;
circle.position.y = 0.015;
scene.add(circle);
const spot = new THREE.Mesh(new THREE.CircleGeometry(0.18, 24), lineMat);
spot.rotation.x = -Math.PI / 2;
spot.position.y = 0.015;
scene.add(spot);
// Goal areas: 6 deep (X) x 12 wide (Z) outlines in front of each goal.
for (const s of [1, -1]) {
  const cx = s * (PITCH.halfX - 3);
  flatBox(6, LW, cx, -6);
  flatBox(6, LW, cx, 6);
  flatBox(LW, 12, s * (PITCH.halfX - 6), 0);
}

// ---------- goals ----------
function buildGoal(side) { // side: +1 = Red goal at +X, -1 = Blue goal at -X
  const g = new THREE.Group();
  const x = side * PITCH.halfX;
  const postMat = std(0xffffff);
  const postGeo = new THREE.CylinderGeometry(0.12, 0.12, GOAL.height, 10);
  for (const z of [GOAL.halfWidth, -GOAL.halfWidth]) {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(x, GOAL.height / 2, z);
    p.castShadow = true;
    g.add(p);
  }
  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, GOAL.halfWidth * 2 + 0.24, 10), postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(x, GOAL.height, 0);
  bar.castShadow = true;
  g.add(bar);
  // Coarse net: LineSegments grid on back, sides, top. Net depth 1.8.
  const pts = [];
  const nx = x + side * GOAL.depth;
  const step = 0.6;
  // Back plane (x = nx): vertical + horizontal lines.
  for (let z = -GOAL.halfWidth; z <= GOAL.halfWidth + 0.01; z += step) {
    pts.push(nx, 0, z, nx, GOAL.height, z);
  }
  for (let y = 0; y <= GOAL.height + 0.01; y += step) {
    pts.push(nx, y, -GOAL.halfWidth, nx, y, GOAL.halfWidth);
  }
  // Top plane (y = height): lines along X.
  for (let z = -GOAL.halfWidth; z <= GOAL.halfWidth + 0.01; z += step) {
    pts.push(x, GOAL.height, z, nx, GOAL.height, z);
  }
  // Side planes (z = ±halfWidth): lines along X at heights.
  for (const z of [GOAL.halfWidth, -GOAL.halfWidth]) {
    for (let y = 0; y <= GOAL.height + 0.01; y += step) {
      pts.push(x, y, z, nx, y, z);
    }
  }
  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })));
  scene.add(g);
  return g;
}
buildGoal(1);
buildGoal(-1);

// ---------- stadium dressing (Stylized Arcade: primitives only) ----------
// Stepped stands in 4 candy colours around the pitch (3 steps each).
const STAND_COLORS = [0xff6b6b, 0x2ec4b6, 0xffd166, 0x7c5cff]; // coral/teal/yellow/purple
const standSteps = []; // {x, z, w, d, topY} — crowd sits on these
function buildStand(cx, cz, w, d, alongX, colorOff) {
  for (let i = 0; i < 3; i++) {
    const h = 1.6 + i * 1.6;
    const off = i * 2.4; // each step recedes outward
    const sx = alongX ? cx : cx + (cx > 0 ? off : -off);
    const sz = alongX ? cz + (cz > 0 ? off : -off) : cz;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? w : d, h, alongX ? d : w),
      std(STAND_COLORS[(i + colorOff) % STAND_COLORS.length]),
    );
    step.position.set(sx, h / 2, sz);
    step.receiveShadow = true;
    scene.add(step);
    standSteps.push({ x: sx, z: sz, w: alongX ? w : d, d: alongX ? d : w, topY: h });
  }
}
buildStand(0, -16.4, 58, 2.4, true, 0); // long side, -Z
buildStand(0, 16.4, 58, 2.4, true, 2);  // long side, +Z
buildStand(-24.4, 0, 34, 2.4, false, 1); // end, -X
buildStand(24.4, 0, 34, 2.4, false, 3);  // end, +X

// Instanced crowd dots in team colours, one draw call, seated on the steps.
{
  const COUNT = 720;
  const crowd = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, metalness: 0 }),
    COUNT,
  );
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = [0xff3b30, 0x007aff, 0xffffff, 0xffd60a, 0x2ec4b6, 0xff6b6b];
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < COUNT; i++) {
    const s = standSteps[i % standSteps.length];
    dummy.position.set(
      s.x + (rnd() - 0.5) * (s.w - 1),
      s.topY + 0.28,
      s.z + (rnd() - 0.5) * (s.d - 1),
    );
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, col.setHex(palette[Math.floor(rnd() * palette.length)]));
  }
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  scene.add(crowd);
}

// Chunky floodlight pylons (4) — geometry only, no extra lights.
for (const [px, pz] of [[-30, -20], [30, -20], [-30, 20], [30, 20]]) {
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.8, 14, 0.8), std(C.ink));
  pole.position.set(px, 7, pz);
  pole.castShadow = true;
  scene.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 0.5),
    new THREE.MeshBasicMaterial({ color: 0xfff8d6 }));
  head.position.set(px, 14.4, pz);
  head.lookAt(0, 0, 0);
  scene.add(head);
}

// Big blocky ad-boards with bold invented words, procedural canvas text.
function adBoardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1024, 64);
  g.fillStyle = '#ff3b30';
  g.font = '900 44px "Arial Black", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('PITCH ZERO  ★  PITCH ZERO', 512, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
{
  const boardMat = new THREE.MeshStandardMaterial({ map: adBoardTexture(), roughness: 0.9, metalness: 0 });
  const boardGeoLong = new THREE.BoxGeometry(46, 1.0, 0.25);
  for (const z of [-14.9, 14.9]) {
    const b = new THREE.Mesh(boardGeoLong, boardMat);
    b.position.set(0, 0.5, z);
    scene.add(b);
  }
  const boardGeoEnd = new THREE.BoxGeometry(0.25, 1.0, 30);
  for (const x of [-22.9, 22.9]) {
    const b = new THREE.Mesh(boardGeoEnd, boardMat);
    b.position.set(x, 0.5, 0);
    scene.add(b);
  }
}

// Rounded corner flags: pole + small rounded (sphere-squashed) flag.
for (const [fx, fz] of [[-22, -14], [22, -14], [-22, 14], [22, 14]]) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), std(C.accent));
  pole.position.set(fx, 0.85, fz);
  scene.add(pole);
  const flag = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), std(C.accent));
  flag.scale.set(1.4, 0.55, 0.35);
  flag.position.set(fx, 1.55, fz);
  scene.add(flag);
}

// ---------- ball ----------
function buildBall() {
  const geo = new THREE.IcosahedronGeometry(BALL_R, 0);
  // Vertex-colour facets: black patches on a white ball.
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const black = new THREE.Color(C.ballBlack), white = new THREE.Color(C.ballWhite);
  // Icosahedron detail 0: 20 faces, 3 verts each (non-indexed after toNonIndexed?).
  const ng = geo.index ? geo.toNonIndexed() : geo;
  const np = ng.attributes.position;
  const nc = new Float32Array(np.count * 3);
  const blackFaces = new Set([0, 4, 7, 11, 15, 18]);
  for (let f = 0; f < np.count / 3; f++) {
    const col = blackFaces.has(f) ? black : white;
    for (let v = 0; v < 3; v++) {
      nc[(f * 3 + v) * 3] = col.r;
      nc[(f * 3 + v) * 3 + 1] = col.g;
      nc[(f * 3 + v) * 3 + 2] = col.b;
    }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(nc, 3));
  const mesh = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0,
  }));
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}
const ballMesh = buildBall();

// ---------- players ----------
function numberTexture(num, bg) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = bg;
  g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'bold 72px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlayer(p) {
  const group = new THREE.Group();
  const kit = p.role === 'GK' ? C.keeper : (p.team === 'blue' ? C.blue : C.red);
  const kitDark = p.role === 'GK' ? 0x8fb31f : (p.team === 'blue' ? 0x005bb5 : 0xc22e24);
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = true; group.add(mesh); return mesh; };

  // Torso (capsule), shorts, head, hair, limbs, boots.
  add(new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 4, 10), std(kit)), 0, 1.05, 0);
  const shorts = add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.35, 12), std(kitDark)), 0, 0.62, 0);
  void shorts;
  add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), std(C.skin)), 0, 1.66, 0);
  const hair = add(new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), std(C.hair)), 0, 1.74, 0);
  hair.scale.set(1, 0.62, 1);
  for (const z of [-0.38, 0.38]) {
    const arm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.55, 8), std(C.skin)), 0, 1.05, z);
    arm.rotation.x = z > 0 ? 0.15 : -0.15;
  }
  for (const z of [-0.16, 0.16]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.5, 8), std(kitDark)), 0, 0.35, z);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.2), std(C.boots)), 0.08, 0.07, z);
  }
  // Squad number on the back (camera sits on the -X side, players face +X/-X).
  const numMat = new THREE.MeshBasicMaterial({ map: numberTexture(p.num, '#00000088'), transparent: true });
  const numPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), numMat);
  numPlane.position.set(-0.3, 1.2, 0);
  numPlane.rotation.y = -Math.PI / 2;
  group.add(numPlane);
  scene.add(group);
  return group;
}

const match = createMatch();
const playerMeshes = new Map();
for (const p of match.players) playerMeshes.set(p.id, buildPlayer(p));

// Controlled-player ring + arrow + YOU tag; carrier ring.
const ringGeo = new THREE.RingGeometry(0.55, 0.78, 32);
const youRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: C.accent, side: THREE.DoubleSide }));
youRing.rotation.x = -Math.PI / 2;
youRing.position.y = 0.02;
scene.add(youRing);
const carrierRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
carrierRing.rotation.x = -Math.PI / 2;
carrierRing.position.y = 0.02;
carrierRing.scale.setScalar(0.8);
scene.add(carrierRing);
// Pass-target ring: white pulsing ring on the intended receiver (A2).
const passRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
passRing.rotation.x = -Math.PI / 2;
passRing.position.y = 0.02;
passRing.scale.setScalar(1.15);
scene.add(passRing);
const arrow = new THREE.Mesh(
  new THREE.ConeGeometry(0.28, 0.55, 4),
  new THREE.MeshBasicMaterial({ color: C.accent }),
);
arrow.rotation.x = Math.PI; // point down
scene.add(arrow);
function textSprite(text) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 96;
  const g = cv.getContext('2d');
  g.fillStyle = '#FFD60A';
  g.font = 'bold 56px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = '#14213D'; g.lineWidth = 10;
  g.strokeText(text, 128, 48);
  g.fillText(text, 128, 48);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.6, 0.6, 1);
  return sp;
}
const youTag = textSprite('YOU');
scene.add(youTag);

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const scoreEl = $('score'), clockEl = $('clock'), stateEl = $('state-label');
const menuEl = $('menu'), bannerEl = $('banner'), fulltimeEl = $('fulltime');
const finalScoreEl = $('final-score'), resultEl = $('result');
const countdownEl = $('countdown');

function fmtClock(s) {
  const t = Math.max(0, Math.ceil(s));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
function showBanner(text, ms) {
  bannerEl.textContent = text;
  bannerEl.classList.remove('hidden');
  if (ms) setTimeout(() => { if (bannerEl.textContent === text && match.goalT < 50) bannerEl.classList.add('hidden'); }, ms);
}
let lastState = match.state;
let lastScore = '0-0';
function updateHUD() {
  scoreEl.textContent = `BLUE ${match.score.blue} – ${match.score.red} RED`;
  clockEl.textContent = fmtClock(match.clock);
  stateEl.textContent = match.state;
  if (match.state !== lastState) {
    if (match.state === 'GOAL') {
      const scorer = match.score.blue > +lastScore.split('-')[0] ? 'BLUE' : 'RED';
      showBanner(`GOOOAL! ${scorer} SCORES`, 2400);
    }
    if (match.state === 'FULLTIME') {
      finalScoreEl.textContent = `BLUE ${match.score.blue} – ${match.score.red} RED`;
      resultEl.textContent = match.score.blue > match.score.red ? 'BLUE WINS'
        : match.score.red > match.score.blue ? 'RED WINS' : 'DRAW';
      fulltimeEl.classList.remove('hidden');
    } else {
      fulltimeEl.classList.add('hidden');
    }
    if (match.state === 'COUNTDOWN') {
      menuEl.classList.add('hidden');
      countdownEl.classList.remove('hidden');
    } else if (match.state === 'MENU') {
      menuEl.classList.remove('hidden');
      countdownEl.classList.add('hidden');
    } else {
      countdownEl.classList.add('hidden');
    }
    lastState = match.state;
    lastScore = `${match.score.blue}-${match.score.red}`;
    logEvent(match, 'hud-state', { to: match.state });
  }
  if (match.state === 'COUNTDOWN') {
    countdownEl.textContent = String(Math.max(1, Math.ceil(match.countdownT / 0.8)));
  }
}
$('start-btn').addEventListener('click', () => { startMatch(match); updateHUD(); });
$('restart-btn').addEventListener('click', () => { startMatch(match); updateHUD(); });
$('menu-btn').addEventListener('click', () => { toMenu(match); updateHUD(); });

// ---------- input ----------
const keys = new Set();
let tacticalCam = false;
let lastSwitchT = 0;
// Mouse aim: raycast to the ground plane; fresh (<1.5 s) on a shot it biases aim.
const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();
let lastMouseT = 0;
let mouseAimZ = null;
function updateMouseAim(clientX, clientY) {
  mouseNDC.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(mouseNDC, camera);
  const t = -raycaster.ray.origin.y / raycaster.ray.direction.y;
  if (t > 0) {
    const p = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, t);
    mouseAimZ = p.z;
    lastMouseT = performance.now();
  }
}
window.addEventListener('mousemove', (e) => updateMouseAim(e.clientX, e.clientY));
function freshAimZ() {
  return (performance.now() - lastMouseT < 1500 && mouseAimZ !== null) ? mouseAimZ : null;
}
function tryShoot() {
  if (match.state !== 'PLAY') return;
  const ctrl = controlledPlayer(match);
  if (!ctrl) return;
  doShoot(match, ctrl, { sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'), aimZ: freshAimZ() });
}
function tryPassOrTackle() {
  if (match.state !== 'PLAY') return;
  const ctrl = controlledPlayer(match);
  if (!ctrl) return;
  if (match.ball.owner === ctrl.id) doPass(match, ctrl);
  else doTackle(match, ctrl);
}
canvas.addEventListener('mousedown', (e) => {
  if (match.state !== 'PLAY') return;
  updateMouseAim(e.clientX, e.clientY);
  tryShoot();
});
const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

window.addEventListener('keydown', (e) => {
  if (GAME_KEYS.has(e.code) || GAME_KEYS.has(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') tryPassOrTackle();
  if (e.code === 'KeyE') {
    if (match.state === 'PLAY') {
      const ctrl = controlledPlayer(match);
      if (ctrl) doTackle(match, ctrl);
    }
  }
  if (e.code === 'KeyF') tryShoot();
  if (e.code === 'KeyQ' || e.code === 'Tab') {
    if (performance.now() - lastSwitchT > 350 && (match.state === 'PLAY')) {
      lastSwitchT = performance.now();
      switchControl(match);
    }
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (match.state === 'PLAY') pauseMatch(match);
    else if (match.state === 'PAUSE') resumeMatch(match);
    else if (match.state === 'FULLTIME' && e.code === 'Escape') toMenu(match);
    updateHUD();
  }
  if (e.code === 'KeyR' && (match.state === 'FULLTIME' || match.state === 'PAUSE')) {
    startMatch(match); updateHUD();
  }
  if (e.code === 'KeyC' && match.state === 'PLAY') tacticalCam = !tacticalCam;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  if (match.state === 'PLAY') { pauseMatch(match); updateHUD(); }
});

function readInput() {
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mx += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mz -= 1;
  return { mx, mz, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') };
}

// ---------- camera ----------
const camTarget = new THREE.Vector3(-13, 16, 0);
const lookTarget = new THREE.Vector3(3, 0, 0);
function updateCamera(dt) {
  const b = match.ball;
  // Goal celebration cut-in: brief push-in during the GOAL freeze (2.5 s);
  // the existing lerp carries it in and back out. No sim timing touched.
  const goalPush = match.state === 'GOAL';
  const dist = goalPush ? 9 : (tacticalCam ? 18 : 13);
  const height = goalPush ? 11 : (tacticalCam ? 22 : 16);
  const desired = new THREE.Vector3(b.x - dist, height, b.z);
  const k = 1 - Math.exp(-5 * dt);
  camTarget.lerp(desired, k);
  camera.position.copy(camTarget);
  const sp = Math.hypot(b.vx, b.vz);
  const lx = sp > 0.1 ? (b.vx / sp) * 3 : 0;
  const lz = sp > 0.1 ? (b.vz / sp) * 3 : 0;
  lookTarget.set(b.x + 3 + lx, 0, b.z + lz);
  camera.lookAt(lookTarget);
}

// ---------- sync sim -> meshes ----------
const ballAxis = new THREE.Vector3(0, 0, 1);
let prevBallPos = new THREE.Vector3(0, BALL_R, 0);
function syncMeshes(t, dt) {
  const b = match.ball;
  ballMesh.position.set(b.x, b.y, b.z);
  // Roll the ball along its ground velocity.
  const hv = Math.hypot(b.vx, b.vz);
  if (hv > 0.1 && b.y <= BALL_R + 0.01) {
    ballAxis.set(-b.vz, 0, b.vx).normalize();
    ballMesh.rotateOnWorldAxis(ballAxis, (hv * dt) / BALL_R);
  }
  prevBallPos.set(b.x, b.y, b.z);
  for (const p of match.players) {
    const g = playerMeshes.get(p.id);
    g.position.set(p.x, 0, p.z);
    g.rotation.y = -p.facing;
    // Run bob + slight lean.
    const moving = p.speed > 0.5;
    g.position.y = moving ? Math.abs(Math.sin(t * 11 + p.num)) * 0.06 : 0;
    g.rotation.x = moving ? Math.min(0.12, p.speed * 0.008) : 0;
  }
  const ctrl = controlledPlayer(match);
  if (ctrl) {
    youRing.visible = true;
    youRing.position.set(ctrl.x, 0.02, ctrl.z);
    arrow.visible = true;
    arrow.position.set(ctrl.x, 2.45 + Math.sin(t * 4) * 0.12, ctrl.z);
    youTag.visible = true;
    youTag.position.set(ctrl.x, 3.0 + Math.sin(t * 4) * 0.12, ctrl.z);
  } else {
    youRing.visible = arrow.visible = youTag.visible = false;
  }
  if (match.ball.owner) {
    const o = playerById(match, match.ball.owner);
    carrierRing.visible = !!o;
    if (o) carrierRing.position.set(o.x, 0.02, o.z);
  } else {
    carrierRing.visible = false;
  }
  // Pass-target ring: live while Blue owns the ball.
  const pt = match.passTargetId ? playerById(match, match.passTargetId) : null;
  if (pt && match.ball.owner && playerById(match, match.ball.owner).team === 'blue') {
    passRing.visible = true;
    passRing.position.set(pt.x, 0.02, pt.z);
    const pulse = 1.1 + Math.sin(t * 6) * 0.15;
    passRing.scale.setScalar(pulse);
  } else {
    passRing.visible = false;
  }
}

// ---------- debug hook ----------
function snapshot() {
  return {
    state: match.state,
    score: { ...match.score },
    clock: +match.clock.toFixed(2),
    ball: {
      x: +match.ball.x.toFixed(3), y: +match.ball.y.toFixed(3), z: +match.ball.z.toFixed(3),
      vx: +match.ball.vx.toFixed(3), vy: +match.ball.vy.toFixed(3), vz: +match.ball.vz.toFixed(3),
      owner: match.ball.owner,
    },
    players: match.players.map((p) => ({
      id: p.id, team: p.team, role: p.role,
      x: +p.x.toFixed(3), z: +p.z.toFixed(3), controlled: p.controlled,
    })),
    events: match.events.slice(-50),
  };
}
window.__PITCHZERO__ = {
  get state() { return match.state; },
  get score() { return { ...match.score }; },
  get clock() { return match.clock; },
  get ball() { return snapshot().ball; },
  get players() { return snapshot().players; },
  get events() { return match.events.slice(-50); },
  snapshot,
  startMatch() { startMatch(match); updateHUD(); },
  teleport(entity, x, z) {
    if (entity === 'ball') { match.ball.x = x; match.ball.z = z; return true; }
    const p = playerById(match, entity);
    if (!p) return false;
    p.x = x; p.z = z; p.vx = 0; p.vz = 0;
    return true;
  },
  setBall(x, z, vx = 0, vz = 0) {
    match.ball.owner = null;
    match.ball.x = x; match.ball.z = z; match.ball.y = BALL_R;
    match.ball.vx = vx; match.ball.vy = 0; match.ball.vz = vz;
  },
  step(n, input) {
    const inp = input || readInput();
    for (let i = 0; i < n; i++) stepMatch(match, inp, TUNING.dt);
    syncMeshes(match.time, TUNING.dt);
    updateHUD();
  },
  forceGoal(team) { return forceGoal(match, team); },
  setClock(s) { setClock(match, s); },
  applyShot(name) { applyShotPreset(name); return match.state; },
  pass() {
    const ctrl = controlledPlayer(match);
    return ctrl ? doPass(match, ctrl) : false;
  },
  shoot(aimZ) {
    const ctrl = controlledPlayer(match);
    return ctrl ? doShoot(match, ctrl, { aimZ: aimZ ?? freshAimZ() }) : 0;
  },
  tackle() {
    const ctrl = controlledPlayer(match);
    return ctrl ? doTackle(match, ctrl) : false;
  },
  switchPlayer() { return switchControl(match); },
  getFPS() { return fps; },
};

// ---------- screenshot presets (?shot=menu|play|goal|fulltime) ----------
// Deterministic states for the submission screenshots — no human play needed.
// goal: GOAL freeze held (goalT=60) so the banner frame can be captured.
// fulltime: final score set before the clock expires into FULLTIME.
function applyShotPreset(name) {
  if (name === 'menu') return; // default state
  startMatch(match);
  for (let i = 0; i < 200 && match.state === 'COUNTDOWN'; i++) stepMatch(match, { mx: 0, mz: 0 }, TUNING.dt);
  if (name === 'play') {
    const fw = playerById(match, 'blue-FW');
    fw.x = 15; fw.z = -2; fw.vx = 0; fw.vz = 0; fw.facing = 0;
    const df = playerById(match, 'blue-DF'); df.x = 9; df.z = 4;
    const rdf = playerById(match, 'red-DF'); rdf.x = 18; rdf.z = 2;
    const rfw = playerById(match, 'red-FW'); rfw.x = 12; rfw.z = -5;
    const rgk = playerById(match, 'red-GK'); rgk.x = 21.2; rgk.z = -1;
    match.ball.owner = 'blue-FW';
    match.ball.x = 15.65; match.ball.z = -2; match.ball.y = BALL_R;
    match.ball.vx = 0; match.ball.vz = 0;
    setClock(match, 67); // 1:07 left on the clock
  } else if (name === 'goal') {
    forceGoal(match, 'blue'); // state GOAL; banner pops via updateHUD
    match.goalT = 60; // hold the freeze-frame for the screenshot
    match.ball.x = 22.6; match.ball.z = -0.5; match.ball.y = BALL_R;
  } else if (name === 'fulltime') {
    match.score.blue = 3; match.score.red = 2;
    setClock(match, 0.05);
    for (let i = 0; i < 60 && match.state !== 'FULLTIME'; i++) stepMatch(match, { mx: 0, mz: 0 }, TUNING.dt);
  }
  updateHUD();
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) applyShotPreset(shotParam);

// ---------- main loop: fixed timestep, accumulator, dt clamped 1/30 ----------
let last = performance.now();
let acc = 0;
let fps = 0, fpsFrames = 0, fpsT = 0;
updateHUD();
renderer.setAnimationLoop((now) => {
  const frameDt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  acc += frameDt;
  while (acc >= TUNING.dt) {
    stepMatch(match, readInput(), TUNING.dt);
    acc -= TUNING.dt;
  }
  const t = now / 1000;
  syncMeshes(t, frameDt);
  updateCamera(frameDt);
  updateHUD();
  renderer.render(scene, camera);
  fpsFrames++; fpsT += frameDt;
  if (fpsT >= 1) { fps = Math.round(fpsFrames / fpsT); fpsFrames = 0; fpsT = 0; }
});
