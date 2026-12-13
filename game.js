// 달려라 기관사 — game engine
import * as THREE from './three.module.min.js';
import { buildTrain, buildCharacter, buildPassenger, buildStation, makeTreeAssets } from './models.js';
import { GRADES, STATIONS, TRAINS, TYPE_INFO, FARE_BASE, FARE_PER_KM, STATION_WAIT, fareMultOf, GEO, LAND, TRAINS_V1 } from './data.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const won = n => '₩' + Math.round(n).toLocaleString('ko-KR');
const IS_TOUCH = matchMedia('(pointer:coarse)').matches;
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function hash2(x, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 7, z * 2.1 - 3) * 0.3 + vnoise(x * 4.3 - 11, z * 4.3 + 5) * 0.15;

// ---------------------------------------------------------------- save
const SAVE_KEY = 'dalryeora.v1';
let save = null;
function loadSave() {
  try {
    const j = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (j && j.v === 1) { // move old train numbers to the new 60-train list
      const map = k => Math.max(0, TRAINS.findIndex(t => t.name === TRAINS_V1[k]));
      j.owned = [...new Set(j.owned.map(map))]; j.cur = map(j.cur); j.v = 2;
    }
    if (j && j.v === 2) return j;
  } catch (e) { } return null;
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }
function newSave() { return { v: 2, gender: 'm', name: '', money: 0, owned: [0], cur: 0, station: 0, orient: 1, tut: false, snd: true, ann: true, gfx: IS_TOUCH ? 0 : 1, stats: { stops: 0, perfect: 0, km: 0 } }; }

// ---------------------------------------------------------------- track
const PLAT = 250, STEP = 2, S0 = -1500;
const st = STATIONS.map((x, i) => ({ ...x, i }));
{ let s = 0; for (const x of st) { x.s = s; s += x.seg[0] * 1000; } }
const LINE_END = st[st.length - 1].s;
const NS = Math.ceil((LINE_END + 3000 - S0) / STEP) + 2;
const TX = new Float32Array(NS), TZ = new Float32Array(NS), TH = new Float32Array(NS);
const REG = { city: { hill: 5, tree: .35, city: 1 }, farm: { hill: 8, tree: .7, city: 0 }, hill: { hill: 28, tree: 1, city: 0 }, mount: { hill: 70, tree: 1.15, city: 0 }, coast: { hill: 14, tree: .6, city: 0, coast: 1 } };
(function buildTrack() {
  const r = rng(20261212);
  const curves = [];
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i].s + 520, b = st[i + 1].s - 520; if (b - a < 300) continue;
    const lim = st[i].seg[1] / 3.6, Rmin = Math.max(700, lim * lim / 0.85);
    const n = b - a > 2600 ? 2 : 1; const len = (b - a) / n;
    for (let k = 0; k < n; k++) {
      const c0 = a + k * len + len * 0.08, c1 = a + (k + 1) * len - len * 0.08;
      const amp = (0.35 + r() * 0.65) / Rmin * (r() < .5 ? -1 : 1);
      curves.push([c0, c1, amp]);
    }
  }
  let x = 0, z = 0, h = 0.3, ci = 0;
  for (let k = 0; k < NS; k++) {
    const s = S0 + k * STEP;
    let kap = 0;
    while (ci < curves.length && curves[ci][1] < s) ci++;
    if (ci < curves.length && s >= curves[ci][0]) { const c = curves[ci]; kap = c[2] * Math.sin(Math.PI * (s - c[0]) / (c[1] - c[0])); }
    TX[k] = x; TZ[k] = z; TH[k] = h;
    h += kap * STEP; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP;
  }
})();
function trk(s) {
  const f = clamp((s - S0) / STEP, 0, NS - 1.001), k = Math.floor(f), t = f - k;
  return { x: lerp(TX[k], TX[k + 1], t), z: lerp(TZ[k], TZ[k + 1], t), h: lerp(TH[k], TH[k + 1], t) };
}
function regionAt(s) {
  let i = 0; while (i < st.length - 1 && st[i + 1].s < s) i++;
  const a = st[i], b = st[Math.min(i + 1, st.length - 1)];
  const t = b === a ? 0 : smooth(0.35, 0.65, (s - a.s) / (b.s - a.s));
  const ra = REG[a.region], rb = REG[b.region];
  const near = Math.min(Math.abs(s - a.s), Math.abs(s - b.s));
  const cityA = a.size === 3 || a.region === 'city' ? 1 : 0, cityB = b.size === 3 || b.region === 'city' ? 1 : 0;
  const cityNear = Math.max(cityA * (1 - smooth(500, 1600, Math.abs(s - a.s))), cityB * (1 - smooth(500, 1600, Math.abs(s - b.s))));
  return { hill: lerp(ra.hill, rb.hill, t), tree: lerp(ra.tree, rb.tree, t), coast: lerp(ra.coast || 0, rb.coast || 0, t), city: cityNear, stNear: near };
}
function segLimit(s) {
  let i = 0; while (i < st.length - 2 && st[i + 1].s <= s) i++;
  return st[i].seg[1];
}
const stopS = (i, o) => o > 0 ? st[i].s + PLAT / 2 - 8 : st[i].s - PLAT / 2 + 8;

// ---------------------------------------------------------------- renderer & scene
const canvas = $('c3d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const FOG = new THREE.Color(0xc4d8e8);
scene.fog = new THREE.Fog(FOG, 400, 2700);
const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 9000);
const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4a5a3a, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
const SUN_DIR = new THREE.Vector3(0.45, 0.75, 0.35).normalize();
sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 400; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// sky dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: SUN_DIR } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }',
  fragmentShader: 'uniform vec3 sunDir; varying vec3 vD; void main(){ float y = clamp(vD.y,-0.1,1.0); vec3 top = vec3(0.24,0.48,0.86); vec3 hor = vec3(0.77,0.85,0.91); vec3 c = mix(hor, top, pow(max(y,0.0),0.55)); float d = max(dot(normalize(vD), sunDir),0.0); c += vec3(1.0,0.9,0.7)*pow(d,500.0)*2.0 + vec3(1.0,0.85,0.6)*pow(d,8.0)*0.18; gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}'
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), skyMat); sky.frustumCulled = false; scene.add(sky);
{ // environment map from the sky
  const pm = new THREE.PMREMGenerator(renderer); const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat.clone()));
  const g = new THREE.Mesh(new THREE.CircleGeometry(100, 24), new THREE.MeshBasicMaterial({ color: 0x5a6a48 })); g.rotation.x = -Math.PI / 2; g.position.y = -2; es.add(g);
  scene.environment = pm.fromScene(es, 0.02).texture; scene.environmentIntensity = 0.55;
}
// distant mountains band
function mountainTex() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d');
  const layer = (col, base, amp, f, seed) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= 2048; x += 8) { const n = fbm(x / 2048 * f + seed, seed) ; g.lineTo(x, base - n * amp); } g.lineTo(2048, 256); g.fill(); };
  layer('#9fb3c4', 200, 170, 14, 3); layer('#86a0b0', 225, 120, 22, 9);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
const mountains = new THREE.Mesh(new THREE.CylinderGeometry(5200, 5200, 900, 64, 1, true), new THREE.MeshBasicMaterial({ map: mountainTex(), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
mountains.material.map.repeat.set(3, 1); mountains.position.y = 380; mountains.renderOrder = -1; scene.add(mountains);
const farGround = new THREE.Mesh(new THREE.CircleGeometry(7000, 48), new THREE.MeshLambertMaterial({ color: 0x6f8f4a }));
farGround.rotation.x = -Math.PI / 2; farGround.position.y = -0.6; scene.add(farGround);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x2a6f9a, roughness: 0.25, metalness: 0.1 }));
sea.rotation.x = -Math.PI / 2; sea.position.y = -0.35; sea.visible = false; scene.add(sea);

// ---------------------------------------------------------------- shared world materials
const MAT = {
  ground: new THREE.MeshLambertMaterial({ vertexColors: true }),
  ballast: new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 1 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x9a9ea4, roughness: 0.35, metalness: 0.85 }),
  sleeper: new THREE.MeshStandardMaterial({ color: 0x8b8a86, roughness: 0.9 }),
  pole: new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.6, metalness: 0.5 }),
  wire: new THREE.LineBasicMaterial({ color: 0x2a2a2a }),
};
function windowTex(hue) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = `hsl(${hue},12%,${62 + (hue % 20)}%)`; g.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 256; y += 16) for (let x = 8; x < 128; x += 20) { g.fillStyle = Math.random() < .25 ? '#e8e2c8' : '#4d6070'; g.fillRect(x, y, 12, 9); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const BLD_MATS = [210, 30, 0].map(h => new THREE.MeshStandardMaterial({ map: windowTex(h), roughness: 0.8 }));
const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
const sleeperGeo = new THREE.BoxGeometry(2.6, 0.16, 0.24);
const poleGeo = new THREE.BoxGeometry(0.28, 7.2, 0.28); poleGeo.translate(0, 3.6, 0);
const armGeo = new THREE.BoxGeometry(3.6, 0.14, 0.14); armGeo.translate(1.8, 0, 0);
const TREES = makeTreeAssets();
for (const k in TREES) TREES[k].geometry.computeBoundingSphere();

// ---------------------------------------------------------------- terrain chunks
const CH = 200, LAT = [-520, -320, -190, -110, -62, -34, -18, -9, -4.2, 4.2, 9, 18, 34, 62, 110, 190, 320, 520];
let quality = 0;
function stationFlat(s, lat) {
  let best = 1e9; for (const x of st) { const d = Math.abs(s - x.s); if (d < best) best = d; }
  const along = 1 - smooth(PLAT / 2 + 30, PLAT / 2 + 180, best);
  const side = lat > 0 ? 1 - smooth(32, 70, lat) : 1 - smooth(12, 40, -lat);
  return along * side;
}
function groundH(wx, wz, lat, R, s) {
  const a = Math.abs(lat);
  let h = -0.05 + (1 - smooth(330, 520, a)) * smooth(8, 120, a) * R.hill * fbm(wx * 0.0035, wz * 0.0035) + smooth(4, 30, a) * 1.2 * (fbm(wx * .02, wz * .02) - .3);
  if (R.coast > 0 && lat < 0) h = lerp(h, -5, smooth(36, 110, a) * R.coast);
  h = lerp(h, -0.05, stationFlat(s, lat));
  return h;
}
const chunks = new Map();
function frameAt(s) { const p = trk(s); return { x: p.x, z: p.z, h: p.h, dx: Math.sin(p.h), dz: -Math.cos(p.h), rx: Math.cos(p.h), rz: Math.sin(p.h) }; }
function buildChunk(ci) {
  const g = new THREE.Group(); const s0 = ci * CH, s1 = s0 + CH;
  const r = rng(ci * 7919 + 13);
  const rows = [], N = CH / 10;
  // ground ribbon
  const pos = [], col = [], idx = [];
  const c1 = new THREE.Color(), cg = new THREE.Color(0x5f8a3c), cd = new THREE.Color(0x7a7a60), cs = new THREE.Color(0xd8c898), ch = new THREE.Color(0x4a6e34);
  for (let i = 0; i <= N; i++) {
    const s = s0 + i * 10, f = frameAt(s), R = regionAt(s);
    for (let j = 0; j < LAT.length; j++) {
      const l = LAT[j], wx = f.x + f.rx * l, wz = f.z + f.rz * l;
      const h = Math.abs(l) < 5 ? -0.05 : groundH(wx, wz, l, R, s);
      pos.push(wx, h, wz);
      c1.copy(cg).lerp(ch, clamp(h / 40, 0, 1));
      if (Math.abs(l) < 10) c1.lerp(cd, 0.6);
      if (R.coast > 0 && l < 0 && h < 1.2) c1.lerp(cs, R.coast * (1 - clamp((h + 1) / 2.5, 0, 1)) + 0.2 * R.coast);
      const n = hash2(wx * .3, wz * .3) * .08 - .04; c1.offsetHSL(0, 0, n);
      col.push(c1.r, c1.g, c1.b);
    }
  }
  const W = LAT.length;
  for (let i = 0; i < N; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); gg.setIndex(idx); gg.computeVertexNormals();
  const gm = new THREE.Mesh(gg, MAT.ground); gm.receiveShadow = quality > 0; g.add(gm);
  // ballast + rails (fine 5 m samples)
  const bp = [], bi = [], rp = [], ri = [];
  const prof = [[-3.0, -0.02], [-1.7, 0.32], [1.7, 0.32], [3.0, -0.02]];
  const rprof = [[-0.036, 0.44], [-0.036, 0.6], [0.036, 0.6], [0.036, 0.44]];
  const M = CH / 5;
  for (let i = 0; i <= M; i++) {
    const f = frameAt(s0 + i * 5);
    for (const [l, y] of prof) bp.push(f.x + f.rx * l, y, f.z + f.rz * l);
    for (const off of [-0.7535, 0.7535]) for (const [l, y] of rprof) rp.push(f.x + f.rx * (off + l), y, f.z + f.rz * (off + l));
  }
  for (let i = 0; i < M; i++) {
    for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; bi.push(a, b, a + 1, a + 1, b, b + 1); }
    for (let rr = 0; rr < 2; rr++) for (let j = 0; j < 3; j++) { const a = i * 8 + rr * 4 + j, b = a + 8; ri.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const mk = (p, ix, m, sh) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); const me = new THREE.Mesh(q, m); me.receiveShadow = sh; return me; };
  g.add(mk(bp, bi, MAT.ballast, quality > 0), mk(rp, ri, MAT.rail, false));
  // sleepers
  const nsl = Math.floor(CH / 0.65), sl = new THREE.InstancedMesh(sleeperGeo, MAT.sleeper, nsl), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sv = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < nsl; i++) { const f = frameAt(s0 + i * 0.65); e.set(0, -f.h, 0); q.setFromEuler(e); v.set(f.x, 0.38, f.z); m4.compose(v, q, sv); sl.setMatrixAt(i, m4); }
  sl.receiveShadow = quality > 0; g.add(sl);
  // catenary poles + wires
  const np = Math.floor(CH / 50), pl = new THREE.InstancedMesh(poleGeo, MAT.pole, np), ar = new THREE.InstancedMesh(armGeo, MAT.pole, np);
  for (let i = 0; i < np; i++) { const s = s0 + i * 50 + 25, f = frameAt(s); e.set(0, -f.h, 0); q.setFromEuler(e); v.set(f.x - f.rx * 3.5, 0, f.z - f.rz * 3.5); m4.compose(v, q, sv); pl.setMatrixAt(i, m4); v.y = 6.9; m4.compose(v, q, sv); ar.setMatrixAt(i, m4); }
  g.add(pl, ar);
  const wp = []; for (let i = 0; i < M; i++) { const a = frameAt(s0 + i * 5), b = frameAt(s0 + i * 5 + 5); const za = Math.sin((s0 + i * 5) / 50 * Math.PI) * .2, zb = Math.sin((s0 + i * 5 + 5) / 50 * Math.PI) * .2; wp.push(a.x + a.rx * za, 6.0, a.z + a.rz * za, b.x + b.rx * zb, 6.0, b.z + b.rz * zb, a.x, 6.9, a.z, b.x, 6.9, b.z); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); g.add(new THREE.LineSegments(wg, MAT.wire));
  // trees & buildings
  const R = regionAt(s0 + CH / 2), dens = quality > 0 ? 1 : 0.6;
  const kinds = ['conifer', 'broad', 'bush'], lists = { conifer: [], broad: [], bush: [] }, blds = [[], [], []];
  const nt = Math.round(70 * R.tree * (1 - R.city * 0.75) * dens);
  for (let i = 0; i < nt; i++) {
    const s = s0 + r() * CH, side = r() < 0.5 ? -1 : 1, lat = side * (14 + Math.pow(r(), 1.6) * 480);
    if (stationFlat(s, lat) > 0.05) continue;
    const f = frameAt(s), Rs = regionAt(s), wx = f.x + f.rx * lat, wz = f.z + f.rz * lat, h = groundH(wx, wz, lat, Rs, s);
    if (h < 0.3 && Rs.coast > 0.3 && lat < 0) continue;
    const kind = Rs.hill > 25 ? (r() < .65 ? 'conifer' : r() < .7 ? 'broad' : 'bush') : (r() < .25 ? 'conifer' : r() < .7 ? 'broad' : 'bush');
    const sz = kind === 'bush' ? 1.5 + r() * 2 : 7 + r() * 9;
    lists[kind].push([wx, h - 0.2, wz, sz, r() * 6.28]);
  }
  const nb = Math.round(55 * R.city * dens);
  for (let i = 0; i < nb; i++) {
    const s = s0 + r() * CH, side = r() < 0.5 ? -1 : 1, lat = side * (30 + Math.pow(r(), 1.3) * 380);
    if (stationFlat(s, lat) > 0.02 && Math.abs(lat) < 60) continue;
    const f = frameAt(s), wx = f.x + f.rx * lat, wz = f.z + f.rz * lat;
    const hgt = 8 + Math.pow(r(), 2) * (Math.abs(lat) > 120 ? 90 : 40);
    blds[Math.floor(r() * 3)].push([wx, -0.3, wz, 12 + r() * 22, hgt, 12 + r() * 22, -f.h + (r() - .5) * .3]);
  }
  for (const k of kinds) {
    const L = lists[k]; if (!L.length) continue;
    const im = new THREE.InstancedMesh(TREES[k].geometry, TREES[k].material, L.length);
    L.forEach((t, i) => { e.set(0, t[4], 0); q.setFromEuler(e); v.set(t[0], t[1], t[2]); m4.compose(v, q, new THREE.Vector3(t[3], t[3], t[3])); im.setMatrixAt(i, m4); });
    im.castShadow = false; im.computeBoundingSphere(); g.add(im);
  }
  blds.forEach((L, mi) => {
    if (!L.length) return; const im = new THREE.InstancedMesh(boxGeo, BLD_MATS[mi], L.length);
    L.forEach((b, i) => { e.set(0, b[6], 0); q.setFromEuler(e); v.set(b[0], b[1], b[2]); m4.compose(v, q, new THREE.Vector3(b[3], b[4], b[5])); im.setMatrixAt(i, m4); });
    im.computeBoundingSphere(); g.add(im);
  });
  scene.add(g); return g;
}
function disposeGroup(g) { g.traverse(o => { if (o.geometry && !o.geometry.userData.shared && o.geometry !== sleeperGeo && o.geometry !== poleGeo && o.geometry !== armGeo && o.geometry !== boxGeo && !Object.values(TREES).some(t => t.geometry === o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
let chunkQueue = [];
function updateChunks(s, ahead, behind, immediate) {
  const need = new Set();
  for (let c = Math.floor((s - behind) / CH); c <= Math.floor((s + ahead) / CH); c++) need.add(c);
  for (const [c, g] of chunks) if (!need.has(c)) { scene.remove(g); disposeGroup(g); chunks.delete(c); }
  const missing = [...need].filter(c => !chunks.has(c)).sort((a, b) => Math.abs(a * CH - s) - Math.abs(b * CH - s));
  let budget = immediate ? 999 : 2;
  for (const c of missing) { if (budget-- <= 0) break; chunks.set(c, buildChunk(c)); }
}
function clearChunks() { for (const [c, g] of chunks) { scene.remove(g); disposeGroup(g); } chunks.clear(); }

// ---------------------------------------------------------------- end-of-line props
const propMat = { red: new THREE.MeshStandardMaterial({ color: 0xc8281c, roughness: .6 }), white: new THREE.MeshStandardMaterial({ color: 0xeeeeee }), dark: new THREE.MeshStandardMaterial({ color: 0x222428, roughness: .5, metalness: .4 }), lampR: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2010, emissiveIntensity: 3 }), lampOff: new THREE.MeshStandardMaterial({ color: 0x111111 }) };
function makeBuffer() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 1), propMat.red); b.position.y = 1.2; g.add(b); for (let i = -1; i <= 1; i += 2) { const s = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, 1.2), propMat.white); s.position.set(i * .9, 1.2, -.6); g.add(s); } const p = new THREE.Mesh(new THREE.BoxGeometry(2.8, .6, 2), propMat.dark); p.position.y = .4; g.add(p); return g; }
function makeSignal() { const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 5, 8), propMat.dark); p.position.y = 2.5; g.add(p); const h = new THREE.Mesh(new THREE.BoxGeometry(.55, 1.3, .35), propMat.dark); h.position.y = 5.2; g.add(h); const l = new THREE.Mesh(new THREE.CircleGeometry(.16, 12), propMat.lampR); l.position.set(0, 4.85, -.19); l.rotation.y = Math.PI; g.add(l); const l2 = new THREE.Mesh(new THREE.CircleGeometry(.16, 12), propMat.lampOff); l2.position.set(0, 5.35, -.19); l2.rotation.y = Math.PI; g.add(l2); return g; }
const endProps = { bufA: makeBuffer(), bufB: makeBuffer(), signal: makeSignal() };
scene.add(endProps.bufA, endProps.bufB, endProps.signal);
function placeAt(obj, s, lat, flip) { const f = frameAt(s); obj.position.set(f.x + f.rx * lat, 0, f.z + f.rz * lat); obj.rotation.set(0, -f.h + (flip ? Math.PI : 0), 0); }
let U = 2; // number of unlocked stations
function minS() { return st[0].s - PLAT / 2 - 120; }
function maxS() { return U >= st.length ? st[st.length - 1].s + PLAT / 2 + 120 : st[U - 1].s + PLAT / 2 + 230; }
function signalS() { return st[U - 1].s + PLAT / 2 + 40; }
function updateEndProps() {
  placeAt(endProps.bufA, minS() - 1, 0, true);
  placeAt(endProps.bufB, maxS() + 1, 0, false);
  endProps.signal.visible = U < st.length;
  if (U < st.length) placeAt(endProps.signal, signalS(), 2.7, false);
}

// ---------------------------------------------------------------- stations
const builtSt = new Map();
function signTex(txt, bg, fg, w = 256, h = 96, size = 40) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `900 ${size}px "Apple SD Gothic Neo","Noto Sans KR",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const stopTex = signTex('정지', '#ffffff', '#c8281c', 128, 96, 44);
function buildStationAt(i) {
  const x = st[i];
  const S = buildStation({ name: x.name, prev: i > 0 ? st[i - 1].name : '', next: i < st.length - 1 ? st[i + 1].name : '', platLen: PLAT });
  const f = frameAt(x.s); S.group.position.set(f.x, 0.6, f.z); S.group.rotation.y = -f.h;
  // stop boards for both directions
  for (const o of [1, -1]) {
    const b = new THREE.Group(); const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.6, 6), propMat.dark); post.position.y = 0.8; b.add(post);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(.75, .56), new THREE.MeshBasicMaterial({ map: stopTex })); pane.position.y = 1.7; pane.rotation.y = o > 0 ? 0 : Math.PI; b.add(pane);
    const z = -(stopS(i, o) - x.s) + (o > 0 ? -2 : 2);
    b.position.set(1.95, S.platformY, z); S.group.add(b);
  }
  S.group.traverse(o => { if (o.isMesh) { o.receiveShadow = quality > 0; } });
  scene.add(S.group);
  const crowd = [];
  const r = rng(i * 31 + 7);
  for (let k = 0; k < 26; k++) {
    const p = buildPassenger(i * 100 + k);
    const bz = S.bounds; p.position.set(lerp(3.2, 7.4, r()), S.platformY, lerp(bz.minZ + 10, bz.maxZ - 10, r()));
    p.rotation.y = Math.PI / 2 + (r() - .5) * 1.2; p.userData.home = p.position.clone();
    S.group.add(p); crowd.push(p);
  }
  return { S, crowd, walkers: [] };
}
function updateStations(s) {
  for (const [i, B] of builtSt) if (Math.abs(st[i].s - s) > 3200) { scene.remove(B.S.group); B.S.dispose && B.S.dispose(); builtSt.delete(i); }
  for (const x of st) if (Math.abs(x.s - s) < 2800 && !builtSt.has(x.i)) { builtSt.set(x.i, buildStationAt(x.i)); break; }
}
const wait = st.map((x, i) => STATION_WAIT[x.size] * (0.6 + 0.4 * ((i * 37) % 10) / 10));
function updateCrowds(dt) {
  for (let i = 0; i < st.length; i++) { const cap = STATION_WAIT[st[i].size]; wait[i] = Math.min(cap, wait[i] + cap / 80 * dt); }
  for (const [i, B] of builtSt) {
    const cap = STATION_WAIT[st[i].size], show = Math.ceil(clamp(wait[i] / cap, 0, 1) * B.crowd.length);
    B.crowd.forEach((p, k) => { if (!p.userData.walking) p.visible = k < show; });
    for (const w of B.walkers) {
      w.t += dt; const p = w.p, d = w.to.clone().sub(p.position); d.y = 0; const L = d.length();
      if (L < 0.3 || w.t > 6) { p.visible = false; p.userData.walking = false; p.position.copy(p.userData.home); w.done = true; continue; }
      d.multiplyScalar(Math.min(1, dt * 2.2 / L)); p.position.add(d); p.rotation.y = Math.atan2(-d.x, -d.z);
    }
    B.walkers = B.walkers.filter(w => !w.done);
  }
}

// ---------------------------------------------------------------- train
const tr = {
  def: null, model: null, s: 0, v: 0, orient: 1, notch: -7, rev: 0, powered: false, pant: 0, door: 0, doorTarget: 0,
  trac: 0, brake: 0, ats: false, atsT: 0, groups: [], odo: 0, doneAt: -1, clack: 0, len: 0, eb: false,
};
function trainLen() { return tr.model.cars.length * tr.model.carLen + (tr.model.cars.length - 1) * tr.model.gap; }
function onboard() { return tr.groups.reduce((a, g) => a + g.n, 0); }
function spawnTrain(id) {
  if (tr.model) { for (const c of tr.model.cars) scene.remove(c); tr.model.dispose(); }
  const d = TRAINS[id]; tr.def = d;
  tr.model = buildTrain({ type: d.type, cars: d.cars, body: d.body, stripe: d.stripe, accent: d.accent, grade: d.grade, glow: d.glow });
  for (const c of tr.model.cars) { c.traverse(o => { if (o.isMesh) o.castShadow = quality > 0; }); scene.add(c); }
  tr.len = trainLen(); tr.powered = false; tr.pant = 0; tr.model.setPantograph(0); tr.model.setHeadlights(false);
  tr.notch = -7; tr.rev = 0; tr.v = 0; tr.trac = 0; tr.brake = 0; tr.groups = []; tr.door = 0; tr.doorTarget = 0; tr.model.setDoors(0);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function carS(i) { const L = tr.model.carLen, g = tr.model.gap; return tr.orient > 0 ? tr.s - L / 2 - i * (L + g) : tr.s + L / 2 + i * (L + g); }
function tailS() { return tr.s - tr.orient * tr.len; }
function placeTrain() {
  const L = tr.model.carLen;
  tr.model.cars.forEach((c, i) => {
    const sc = carS(i), a = trk(sc - L * .36), b = trk(sc + L * .36);
    c.position.set((a.x + b.x) / 2, 0.6, (a.z + b.z) / 2);
    const h = Math.atan2(b.x - a.x, -(b.z - a.z));
    c.rotation.set(0, -h + (tr.orient > 0 ? 0 : Math.PI), 0);
  });
}
function putTrainAtStation(i, orient) {
  tr.orient = orient; tr.s = stopS(i, orient); tr.v = 0; tr.notch = -7; tr.trac = 0; tr.brake = 1; tr.ats = false;
  tr.door = 0; tr.doorTarget = 0; tr.model.setDoors(0); tr.served = i;
  placeTrain();
}

// station / position helpers
function stationAtTrain() { // station whose platform holds the whole train
  const a = Math.min(tr.s, tailS()), b = Math.max(tr.s, tailS());
  for (const x of st) if (a > x.s - PLAT / 2 - 6 && b < x.s + PLAT / 2 + 6) return x.i;
  return -1;
}
function nextStop() {
  let best = -1, bd = 1e9;
  for (const x of st) {
    if (x.i >= U) break;
    if (x.i === tr.served) continue;
    const d = (stopS(x.i, tr.orient) - tr.s) * tr.orient;
    if (d > -30 && d < bd) { bd = d; best = x.i; }
  }
  return best < 0 ? null : { i: best, d: bd };
}

// ---------------------------------------------------------------- player on foot
const player = { mode: 'train', ch: null, st: -1, x: 3, z: 0, yaw: 0, run: false, gender: 'm' };
function makePlayer() { if (player.ch) scene.remove(player.ch.group); player.ch = buildCharacter({ gender: save.gender }); player.ch.group.traverse(o => { if (o.isMesh) o.castShadow = quality > 0; }); player.ch.group.visible = false; scene.add(player.ch.group); }
function getOff() {
  const i = stationAtTrain(); if (i < 0) return;
  player.mode = 'foot'; player.st = i;
  const leadZ = -(carS(0) - st[i].s);
  player.x = 3.0; player.z = clamp(leadZ + (tr.orient > 0 ? 4 : -4), -PLAT / 2 + 4, PLAT / 2 - 4);
  player.yaw = 0; player.ch.group.visible = true; { const f = frameAt(st[i].s); camYaw = tr.orient > 0 ? Math.atan2(f.dx - f.rx * .5, f.dz - f.rz * .5) : Math.atan2(-f.dx - f.rx * .5, -f.dz - f.rz * .5); } camPitch = 0.1;
  tr.notch = -7; tr.doorTarget = 0;
  ui.ride(); toast(`${st[i].name}역에서 내렸어요`);
  tutEvent('off');
}
function getOn() {
  if (stationAtTrain() !== player.st) { toast('기차가 이 역에 없어요'); return; }
  player.mode = 'train'; player.ch.group.visible = false; camYaw = 0; camPitch = 0; ui.ride(); tutEvent('on');
}

// ---------------------------------------------------------------- camera
let camMode = 'cab', camYaw = 0, camPitch = 0, camDist = 28, shake = 0;
const camTarget = new THREE.Vector3();
function updateCamera(dt) {
  if (player.mode === 'foot') {
    const p = player.ch.group.position;
    const yaw = player.yaw + camYaw, d = 4.6, pt = clamp(camPitch, -0.2, 0.22);
    camTarget.set(p.x, p.y + 1.35, p.z);
    camera.position.set(p.x + Math.sin(yaw) * d * Math.cos(pt), p.y + 1.75 + Math.sin(pt) * d, p.z + Math.cos(yaw) * d * Math.cos(pt));
    camera.lookAt(camTarget); camera.near = 0.1; camera.fov = 62;
  } else if (camMode === 'cab') {
    const car = tr.model.cars[0]; car.updateMatrixWorld();
    const eye = tr.model.eye.clone(); eye.y += Math.sin(perfT * 9) * Math.min(Math.abs(tr.v), 20) * 0.0007;
    eye.applyMatrix4(car.matrixWorld);
    camera.position.copy(eye);
    const fw = new THREE.Vector3(Math.sin(camYaw) * -1, Math.sin(camPitch - 0.06), -Math.cos(camYaw)).applyQuaternion(car.quaternion);
    camera.lookAt(eye.clone().add(fw)); camera.near = 0.05; camera.fov = 66;
  } else {
    const c = tr.model.cars[Math.min(1, tr.model.cars.length - 1)].position;
    const f = frameAt(tr.s); const back = tr.orient;
    const yaw = Math.atan2(-f.dx * back, -f.dz * back) + camYaw + 0.55;
    camTarget.lerp(new THREE.Vector3(c.x, 2.6, c.z), camTarget.lengthSq() ? Math.min(1, dt * 6) : 1);
    const p = clamp(camPitch + 0.28, 0.05, 1.2);
    camera.position.set(camTarget.x + Math.sin(yaw) * camDist * Math.cos(p), 2.6 + Math.sin(p) * camDist, camTarget.z + Math.cos(yaw) * camDist * Math.cos(p));
    camera.lookAt(camTarget); camera.near = 0.3; camera.fov = 58;
  }
  camera.updateProjectionMatrix();
  const cp = camera.position;
  sky.position.copy(cp); mountains.position.set(cp.x, 380, cp.z); farGround.position.set(cp.x, -0.6, cp.z);
  sun.position.set(cp.x + SUN_DIR.x * 200, SUN_DIR.y * 200, cp.z + SUN_DIR.z * 200); sun.target.position.set(cp.x, 0, cp.z);
  const R = regionAt(player.mode === 'foot' ? st[player.st].s : tr.s);
  sea.visible = R.coast > 0.05;
  if (sea.visible) { const f = frameAt(tr.s); sea.position.set(f.x - f.rx * 4600, -0.35, f.z - f.rz * 4600); sea.rotation.z = f.h; }
}

// ---------------------------------------------------------------- audio
const au = { ctx: null };
function audioInit() {
  if (au.ctx) { if (au.ctx.state === 'suspended') au.ctx.resume(); return; }
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)(); au.ctx = C;
    au.master = C.createGain(); au.master.gain.value = save.snd ? 0.8 : 0; au.master.connect(C.destination);
    const nb = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    au.noiseBuf = nb;
    au.motor = C.createOscillator(); au.motor.type = 'sawtooth'; au.mLP = C.createBiquadFilter(); au.mLP.type = 'lowpass'; au.mLP.frequency.value = 600; au.mG = C.createGain(); au.mG.gain.value = 0;
    au.motor.connect(au.mLP).connect(au.mG).connect(au.master); au.motor.start();
    au.roll = C.createBufferSource(); au.roll.buffer = nb; au.roll.loop = true; au.rLP = C.createBiquadFilter(); au.rLP.type = 'lowpass'; au.rLP.frequency.value = 400; au.rG = C.createGain(); au.rG.gain.value = 0;
    au.roll.connect(au.rLP).connect(au.rG).connect(au.master); au.roll.start();
    au.hiss = C.createBufferSource(); au.hiss.buffer = nb; au.hiss.loop = true; au.hHP = C.createBiquadFilter(); au.hHP.type = 'highpass'; au.hHP.frequency.value = 2500; au.hG = C.createGain(); au.hG.gain.value = 0;
    au.hiss.connect(au.hHP).connect(au.hG).connect(au.master); au.hiss.start();
    au.horn = C.createGain(); au.horn.gain.value = 0; const hl = C.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 1800; au.horn.connect(hl).connect(au.master);
    for (const f of [311, 370]) { const o = C.createOscillator(); o.type = 'square'; o.frequency.value = f; const g = C.createGain(); g.gain.value = .12; o.connect(g).connect(au.horn); o.start(); }
  } catch (e) { au.ctx = null; }
}
function beep(freq, dur, type = 'sine', vol = .2, when = 0) {
  if (!au.ctx) return; const C = au.ctx, t = C.currentTime + when, o = C.createOscillator(), g = C.createGain();
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(au.master); o.start(t); o.stop(t + dur + .05);
}
function click(when, vol) {
  if (!au.ctx) return; const C = au.ctx, t = C.currentTime + when, s = C.createBufferSource(), g = C.createGain(), f = C.createBiquadFilter();
  s.buffer = au.noiseBuf; f.type = 'bandpass'; f.frequency.value = 900; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .06);
  s.connect(f).connect(g).connect(au.master); s.start(t, Math.random(), .08);
}
function chime() { beep(784, .6, 'sine', .18); beep(659, .9, 'sine', .18, .35); }
function coin() { beep(1318, .12, 'square', .07); beep(1760, .25, 'square', .07, .08); }
let hornOn = false;
function updateAudio() {
  if (!au.ctx) return; const t = au.ctx.currentTime, sp = Math.abs(tr.v), onT = player.mode === 'train' ? 1 : 0.35;
  const steam = tr.def.type === 'steam', diesel = tr.def.type === 'diesel' || tr.def.type === 'railcar' || tr.def.type === 'retro';
  au.motor.type = diesel || steam ? 'triangle' : 'sawtooth';
  const base = diesel ? 38 + (tr.powered ? 20 : 0) : 60;
  au.motor.frequency.setTargetAtTime(base + sp * (diesel ? 1.6 : 7) + tr.trac * 40, t, .1);
  au.mG.gain.setTargetAtTime(tr.powered ? (0.04 + tr.trac * .12 + (diesel ? .05 : 0)) * onT * (steam ? .4 : 1) : 0, t, .15);
  au.rLP.frequency.setTargetAtTime(200 + sp * 25, t, .2); au.rG.gain.setTargetAtTime(Math.min(.35, sp * .012) * onT, t, .2);
  au.hG.gain.setTargetAtTime((tr.brake > .05 && sp > .3 ? .05 + tr.brake * .04 : 0) * onT, t, .1);
  au.horn.gain.setTargetAtTime(hornOn ? .5 : 0, t, .03);
}
function say(text) {
  if (!save.ann || !save.snd || !window.speechSynthesis) return;
  try { const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.0; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { }
}

// ---------------------------------------------------------------- UI helpers
function eul(w) { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '을' : '를'); }
function toast(t, cls = '') { const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = t; $('msg').appendChild(d); setTimeout(() => d.remove(), 2600); while ($('msg').children.length > 3) $('msg').firstChild.remove(); }
function popMoney(n) { const d = document.createElement('div'); d.className = 'pop'; d.textContent = '+' + won(n); const r = $('money').getBoundingClientRect(); d.style.left = (r.left + 10) + 'px'; d.style.top = (r.bottom + 4) + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1500); }
function addMoney(n) { save.money += n; popMoney(n); coin(); ui.money(); }
const gradeBadge = g => `<span class="gb" style="background:${GRADES[g].color}">${GRADES[g].name}</span>`;
const NOTCH = n => n === -8 ? '비상' : n < 0 ? 'B' + (-n) : n === 0 ? 'N' : 'P' + n;
const ui = {
  money() { $('money').textContent = won(save.money); },
  who() { $('who').textContent = `${save.name} 기관사`; $('trainName').innerHTML = `${gradeBadge(tr.def.grade)}<span></span>`; $('trainName').lastChild.textContent = tr.def.name; },
  ride() {
    const foot = player.mode === 'foot', b = $('btnRide');
    b.textContent = foot ? '타기' : '내리기'; b.classList.toggle('off', !foot);
    $('console').style.display = foot ? 'none' : ''; $('joy').style.display = foot ? 'block' : 'none'; $('btnRun').style.display = foot ? 'block' : 'none';
    $('btnShop').style.display = foot ? 'block' : 'none'; $('btnCam').style.display = foot ? 'none' : '';
    requestAnimationFrame(layoutLever);
  },
};
// lever
const lev = $('lever'), knob = $('knob');
(function buildLever() {
  for (let n = 5; n >= -8; n--) { const d = document.createElement('div'); d.className = 'n ' + (n > 0 ? 'p' : n < 0 ? (n === -8 ? 'e' : 'b') : 'z'); d.textContent = NOTCH(n); d.dataset.n = n; lev.appendChild(d); }
})();
function layoutLever() {
  const H = lev.clientHeight, cells = 14, ch = (H - 8) / cells;
  [...lev.querySelectorAll('.n')].forEach((d, k) => { d.style.top = (4 + k * ch) + 'px'; d.style.height = ch + 'px'; });
  knob.style.top = (4 + (5 - tr.notch) * ch + ch / 2 - 8) + 'px';
}
function setNotch(n) {
  n = clamp(Math.round(n), -8, 5); if (n === tr.notch) return;
  if (n < tr.notch && n < 0 && au.ctx) beep(140, .08, 'square', .04);
  else if (au.ctx) beep(220, .05, 'square', .03);
  tr.notch = n; layoutLever(); tutEvent('notch');
}
function leverPick(e) { const r = lev.getBoundingClientRect(), ch = (r.height - 8) / 14; setNotch(5 - Math.floor((e.clientY - r.top - 4) / ch)); }
lev.addEventListener('pointerdown', e => { lev.setPointerCapture(e.pointerId); leverPick(e); });
lev.addEventListener('pointermove', e => { if (e.buttons) leverPick(e); });
$('lvUp').onclick = () => setNotch(tr.notch + 1);
$('lvDn').onclick = () => setNotch(tr.notch - 1);
document.querySelectorAll('#rev button').forEach(b => b.onclick = () => setRev(+b.dataset.r));
function setRev(r) {
  if (r !== tr.rev && Math.abs(tr.v) > 0.3) { toast('기차가 멈춘 뒤에 역전기를 바꿀 수 있어요'); return; }
  tr.rev = r; document.querySelectorAll('#rev button').forEach(b => b.classList.toggle('on', +b.dataset.r === r)); beep(300, .05, 'square', .04); tutEvent('rev');
}
function setPower(on) {
  tr.powered = on; $('bPower').classList.toggle('on', on); $('bPower').textContent = on ? '기동 켜짐' : '기동';
  tr.model.setHeadlights(on);
  if (on) { toast(TYPE_INFO[tr.def.type].electric ? '팬터그래프를 올려 전기를 받아요' : '엔진 시동!'); beep(180, .3, 'sawtooth', .06); }
  tutEvent('power');
}
$('bPower').onclick = () => setPower(!tr.powered);
const hornDown = e => { e.preventDefault(); audioInit(); hornOn = true; }, hornUp = () => { hornOn = false; };
$('bHorn').addEventListener('pointerdown', hornDown); $('bHorn').addEventListener('pointerup', hornUp); $('bHorn').addEventListener('pointerleave', hornUp); $('bHorn').addEventListener('pointercancel', hornUp);
$('bOpen').onclick = () => openDoors();
$('bClose').onclick = () => closeDoors();
$('bFlip').onclick = () => flipCab();
$('btnRide').onclick = () => { audioInit(); player.mode === 'train' ? tryGetOff() : getOn(); };
function tryGetOff() {
  if (Math.abs(tr.v) > 0.05) { toast('기차를 멈춘 뒤에 내릴 수 있어요'); return; }
  if (stationAtTrain() < 0) { toast('역 승강장에 정차해야 내릴 수 있어요'); return; }
  getOff();
}
function openDoors() {
  if (Math.abs(tr.v) > 0.05) { toast('완전히 멈춘 뒤에 문을 열 수 있어요'); return; }
  if (tr.notch >= 0) { toast('손잡이를 B(제동)에 두고 문을 열어요'); return; }
  if (tr.doorTarget === 1) return;
  tr.doorTarget = 1; chime(); tutEvent('open');
  const i = stationAtTrain();
  if (i < 0) { const n = nextStop(); toast(n && Math.abs(n.d) < 60 ? `정지 위치에서 ${Math.round(Math.abs(n.d))}m ${n.d > 0 ? '모자라요' : '지나쳤어요'}. 승객이 탈 수 없어요` : '여기는 승강장이 아니에요', 'red'); return; }
  setTimeout(() => serveStation(i), 2200);
}
function closeDoors() { if (tr.doorTarget === 0) return; tr.doorTarget = 0; beep(880, .15, 'sine', .1); beep(880, .15, 'sine', .1, .25); tutEvent('close'); }
function flipCab() {
  if (Math.abs(tr.v) > 0.05) { toast('멈춘 뒤에 운전실을 바꿀 수 있어요'); return; }
  const t = tailS(); tr.orient = -tr.orient; tr.s = t; tr.rev = 0; setRev(0); tr.notch = -7; layoutLever(); placeTrain(); toast('반대쪽 운전실로 옮겼어요'); fade();
}
function fade(cb) { const f = $('fade'); f.style.opacity = 1; setTimeout(() => { cb && cb(); f.style.opacity = 0; }, 360); }

// ---------------------------------------------------------------- passengers & money
let serving = false;
function serveStation(i) {
  if (tr.doorTarget !== 1 || stationAtTrain() !== i || serving) return;
  if (tr.doneAt === i) { toast('이 역 승객은 이미 타고 내렸어요. 다음 역으로 출발해요!'); return; }
  serving = true;
  const nx = nextStop();
  const err = Math.abs((stopS(i, tr.orient) - tr.s));
  const atEnd = (tr.orient > 0 && i >= U - 1) || (tr.orient < 0 && i === 0);
  let total = 0, alight = 0;
  const frac = atEnd ? 1 : 0.35 + Math.random() * 0.3;
  for (const g of tr.groups) {
    const km = Math.max(0, (tr.odo - g.odo) / 1000); if (km < 0.3) continue; // nobody gets off where they got on
    const n = Math.round(g.n * frac); if (!n) continue;
    total += n * (FARE_BASE + FARE_PER_KM * km) * fareMultOf(tr.def); alight += n; g.n -= n;
  }
  tr.groups = tr.groups.filter(g => g.n > 0);
  let bonus = 0, grade = '';
  if (tr.served !== i) { // precision bonus only once per arrival
    if (err < 0.6) { bonus = 0.3; grade = '완벽 정차!'; save.stats.perfect++; }
    else if (err < 2) { bonus = 0.15; grade = '좋은 정차'; }
    else if (err < 5) { bonus = 0.05; grade = '정차 성공'; }
  }
  total = Math.round(total * (1 + bonus) / 10) * 10;
  const room = tr.def.seats - onboard(), board = Math.max(0, Math.min(room, Math.floor(wait[i])));
  wait[i] -= board;
  if (board > 0) tr.groups.push({ n: board, odo: tr.odo });
  tr.served = i; tr.doneAt = i; save.stats.stops++;
  if (grade) toast(`${grade} (오차 ${err.toFixed(1)}m)`, 'gold');
  if (alight) toast(`${alight}명 내림 · 요금 ${won(total)}`);
  if (total > 0) addMoney(total);
  if (board) setTimeout(() => toast(`${board}명 탔어요`), 700);
  // boarding animation
  const B = builtSt.get(i);
  if (B && board) {
    const vis = B.crowd.filter(p => p.visible && !p.userData.walking).slice(0, Math.min(10, board));
    for (const p of vis) {
      let best = null, bd = 1e9; tr.model.cars.forEach((c, k) => { const z = -(carS(k) - st[i].s); const d = Math.abs(z - p.position.z); if (d < bd) { bd = d; best = z; } });
      p.userData.walking = true; B.walkers.push({ p, to: new THREE.Vector3(1.9, p.position.y, best + (Math.random() - .5) * 6), t: 0 });
    }
  }
  setTimeout(() => { serving = false; }, 1200);
  ui.pax(); writeSave(); tutEvent('served');
}
ui.pax = () => { $('pax').textContent = `승객 ${onboard()}/${tr.def.seats}`; };

// ---------------------------------------------------------------- physics
let annFor = -1;
function physics(dt) {
  const d = tr.def, vmax = d.vmax / 3.6, sp = Math.abs(tr.v);
  // door animation
  tr.door = clamp(tr.door + (tr.doorTarget ? 1 : -1) * dt / 2.2, 0, 1); tr.model.setDoors(tr.door);
  tr.pant = clamp(tr.pant + (tr.powered ? 1 : -1) * dt / 2.5, 0, 1); tr.model.setPantograph(tr.pant);
  const doorsClosed = tr.door === 0 && tr.doorTarget === 0;
  // ATS
  const limit = Math.min(d.vmax, segLimit(tr.s), segLimit(tailS()), tr.rev < 0 ? 15 : 999);
  tr.limit = limit;
  const kmh = sp * 3.6;
  if (!tr.ats && kmh > limit + 8) { tr.ats = true; toast('ATS 작동! 제한속도를 넘어서 자동으로 제동해요', 'red'); beep(1200, .4, 'square', .08); }
  if (tr.ats && kmh < limit - 3) tr.ats = false;
  tr.overWarn = kmh > limit + 2;
  // red signal
  if (U < st.length && tr.orient > 0 && tr.s > signalS() && !tr.eb) { tr.eb = true; toast('정지 신호를 지나쳤어요! 비상 제동', 'red'); beep(900, .6, 'square', .08); }
  if (tr.eb && sp < 0.05) tr.eb = false;
  // traction
  let tgt = 0;
  if (tr.powered && tr.pant > 0.95 && doorsClosed && tr.rev !== 0 && tr.notch > 0 && !tr.ats && !tr.eb) {
    const vb = vmax * 0.42; tgt = d.acc * tr.notch / 5 * Math.min(1, vb / Math.max(sp, 0.1)) * (1 - smooth(vmax * 0.93, vmax, sp));
    if (tr.rev < 0 && sp > 15 / 3.6) tgt = 0;
  }
  if (tr.notch > 0 && !doorsClosed && tr.rev !== 0 && !tr.warnDoor) { tr.warnDoor = true; toast('문이 열려 있으면 출발할 수 없어요'); setTimeout(() => tr.warnDoor = false, 3000); }
  tr.trac += (tgt - tr.trac) * Math.min(1, dt * 2.5);
  let bt = tr.notch < 0 ? (tr.notch === -8 ? 1.35 : -tr.notch / 7) * d.brk : 0;
  if (tr.ats) bt = Math.max(bt, d.brk); if (tr.eb) bt = d.brk * 1.4;
  if (player.mode === 'foot') bt = d.brk;
  tr.brake += (bt - tr.brake) * Math.min(1, dt * (bt > tr.brake ? 2.2 : 3));
  const res = 0.006 + 0.000014 * sp * sp;
  const dir = tr.rev;
  let a = dir * tr.trac;
  const decel = tr.brake + res;
  if (Math.abs(tr.v) < 1e-3 && Math.abs(a) <= decel) { tr.v = 0; }
  else {
    tr.v += a * dt; const s = Math.sign(tr.v); const nv = tr.v - s * decel * dt; tr.v = Math.sign(nv) !== s ? 0 : nv;
  }
  // move
  const ds = tr.v * dt * tr.orient;
  tr.s += ds; tr.odo += Math.abs(ds); save.stats.km += Math.abs(ds) / 1000;
  if (tr.served >= 0 && Math.abs(tr.s - st[tr.served].s) > 450) tr.served = -1;
  if (tr.doneAt >= 0 && Math.abs(tr.s - st[tr.doneAt].s) > 450) tr.doneAt = -1;
  // ends
  const front = tr.s, tail = tailS(), lo = Math.min(front, tail), hi = Math.max(front, tail);
  if (lo < minS() || hi > maxS()) {
    tr.s += lo < minS() ? minS() - lo : maxS() - hi;
    if (sp > 1.5) { toast('쿵! 차막이에 부딪혔어요. 천천히 세워요', 'red'); shake = 0.6; beep(80, .4, 'sawtooth', .2); }
    tr.v = 0;
  }
  // clack
  tr.clack += Math.abs(ds);
  if (tr.clack > 25) { tr.clack -= 25; if (sp > 2) { const gap = 2.5 / Math.max(sp, 1); const vol = Math.min(.25, sp * .01) * (player.mode === 'train' ? 1 : .4); click(0, vol); click(gap, vol); if (d.type === 'steam' && tr.trac > .05) { click(.05, .1); } } }
  // announcements
  const n = nextStop();
  if (n && n.d < 650 && n.d > 300 && sp > 3 && annFor !== n.i) {
    annFor = n.i; const side = tr.orient > 0 ? '오른쪽' : '왼쪽';
    say(`이번 역은 ${st[n.i].name}역입니다. 내리실 문은 ${side}입니다.`);
    toast(`이번 역은 ${st[n.i].name}역입니다`);
  }
  tr.model.update(dt, tr.v);
  placeTrain();
}

// ---------------------------------------------------------------- foot movement
const joy = { x: 0, y: 0, id: null };
(function joystick() {
  const el = $('joy'), k = $('joyK');
  const mv = e => { const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } joy.x = x; joy.y = y; k.style.left = (41 + x * 41) + 'px'; k.style.top = (41 + y * 41) + 'px'; };
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); joy.id = e.pointerId; mv(e); });
  el.addEventListener('pointermove', e => { if (joy.id === e.pointerId) mv(e); });
  const end = () => { joy.id = null; joy.x = joy.y = 0; k.style.left = k.style.top = '41px'; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
})();
$('btnRun').onclick = () => { player.run = !player.run; $('btnRun').classList.toggle('on', player.run); };
const keys = {};
function footUpdate(dt) {
  const B = builtSt.get(player.st); if (!B) return;
  let mx = joy.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let my = joy.y + (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const L = Math.hypot(mx, my); if (L > 1) { mx /= L; my /= L; }
  const spd = (player.run || keys.ShiftLeft ? 6.5 : 3.2) * Math.min(1, L);
  // camera-relative movement in station-local frame
  const camYawLocal = player.yaw + camYaw;
  if (L > 0.05) {
    const fx = -Math.sin(camYawLocal), fz = -Math.cos(camYawLocal), rx = Math.cos(camYawLocal), rz = -Math.sin(camYawLocal);
    const wx = (fx * -my + rx * mx), wz = (fz * -my + rz * mx);
    const g = B.S.group, inv = g.quaternion.clone().invert();
    const lv = new THREE.Vector3(wx, 0, wz).applyQuaternion(inv);
    const bd = B.S.bounds;
    player.x = clamp(player.x + lv.x * spd * dt, bd.minX, bd.maxX); player.z = clamp(player.z + lv.z * spd * dt, bd.minZ, bd.maxZ);
    player.face = Math.atan2(-wx, -wz);
  }
  const g = B.S.group; const p = new THREE.Vector3(player.x, B.S.platformY, player.z).applyMatrix4(g.matrixWorld);
  player.ch.group.position.copy(p);
  if (player.face !== undefined) { let d = player.face - player.ch.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); player.ch.group.rotation.y += d * Math.min(1, dt * 10); }
  player.ch.update(dt, spd);
  player.yaw = 0;
  const sp = B.S.shopPos; const near = Math.hypot(player.x - sp.x, player.z - sp.z) < 6;
  $('btnShop').textContent = near ? '기차 상점 열기' : '기차 상점';
}

// ---------------------------------------------------------------- input: camera drag & keys
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); audioInit(); });
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  camYaw -= dx * 0.005; camPitch = clamp(camPitch + dy * 0.004, camMode === 'cab' && player.mode === 'train' ? -0.5 : -0.25, 0.9);
  if (camMode === 'cab' && player.mode === 'train') camYaw = clamp(camYaw, -1.4, 1.4);
});
canvas.addEventListener('pointerup', () => drag = null); canvas.addEventListener('pointercancel', () => drag = null);
canvas.addEventListener('wheel', e => { camDist = clamp(camDist + e.deltaY * 0.03, 12, 90); }, { passive: true });
$('btnCam').onclick = () => { camMode = camMode === 'cab' ? 'out' : 'cab'; camYaw = 0; camPitch = 0; };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; keys[e.code] = true; audioInit();
  if (player.mode === 'train' && started) {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') setNotch(tr.notch + 1);
    if (e.code === 'KeyS' || e.code === 'ArrowDown') setNotch(tr.notch - 1);
    if (e.code === 'KeyR') setRev(tr.rev === 1 ? 0 : tr.rev === 0 ? -1 : 1);
    if (e.code === 'KeyO') openDoors(); if (e.code === 'KeyC') closeDoors();
    if (e.code === 'KeyP') setPower(!tr.powered); if (e.code === 'KeyV') $('btnCam').onclick();
    if (e.code === 'KeyM') openMap();
    if (e.code === 'KeyH') hornOn = true;
  }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyH') hornOn = false; });

// ---------------------------------------------------------------- gauge & HUD
const gctx = $('gauge').getContext('2d');
function drawGauge() {
  const g = gctx, W = 300, cx = 150, cy = 158, R = 128, top = tr.def.vmax <= 120 ? 140 : tr.def.vmax <= 200 ? 240 : tr.def.vmax <= 320 ? 360 : 500;
  const ang = v => Math.PI * 0.75 + clamp(v / top, 0, 1.05) * Math.PI * 1.5;
  g.clearRect(0, 0, W, W);
  g.fillStyle = '#0b1118'; g.beginPath(); g.arc(cx, cy, R + 10, 0, 7); g.fill();
  g.lineWidth = 10; g.strokeStyle = '#c8281c'; g.beginPath(); g.arc(cx, cy, R - 6, ang(tr.limit || 0), ang(top)); g.stroke();
  g.strokeStyle = '#ddd'; g.fillStyle = '#ddd'; g.font = '700 19px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const stepv = top <= 140 ? 20 : top <= 240 ? 40 : top <= 360 ? 60 : 100;
  for (let v = 0; v <= top; v += stepv / 2) { const a = ang(v), big = v % stepv === 0; g.lineWidth = big ? 4 : 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - (big ? 22 : 14)), cy + Math.sin(a) * (R - (big ? 22 : 14))); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); if (big) g.fillText(v, cx + Math.cos(a) * (R - 42), cy + Math.sin(a) * (R - 42)); }
  const kmh = Math.abs(tr.v) * 3.6, a = ang(kmh);
  g.strokeStyle = '#ffcf33'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); g.stroke();
  g.fillStyle = '#ffcf33'; g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fill();
  g.fillStyle = tr.overWarn && Math.floor(perfT * 4) % 2 ? '#ff4a3a' : '#fff'; g.font = '900 46px sans-serif'; g.fillText(Math.round(kmh), cx, cy + 58);
  g.font = '700 16px sans-serif'; g.fillStyle = '#9ab'; g.fillText('km/h', cx, cy + 88);
  g.fillStyle = '#c8281c'; g.beginPath(); g.arc(cx + 92, cy - 108, 30, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + 92, cy - 108, 23, 0, 7); g.fill();
  g.fillStyle = '#111'; g.font = '900 21px sans-serif'; g.fillText(Math.round(tr.limit || 0), cx + 92, cy - 107);
  g.fillStyle = '#fff'; g.font = '800 22px sans-serif'; g.textAlign = 'left'; g.fillText(NOTCH(tr.notch), 14, 24);
}
let hudT = 0;
function updateHUD(dt) {
  hudT += dt; if (hudT < 0.1) return; hudT = 0;
  if (player.mode === 'foot') {
    $('nextSt').textContent = `${st[player.st].name}역 승강장`; $('nextDist').textContent = '기차 상점에서 새 기차를 살 수 있어요'; $('stopInfo').style.display = 'none'; return;
  }
  drawGauge();
  const n = nextStop(), here = stationAtTrain(), stopped = Math.abs(tr.v) < 0.05;
  if (stopped && here >= 0) { $('nextSt').textContent = `${st[here].name}역 정차 중`; }
  else if (n) { $('nextSt').textContent = `다음 역 ${st[n.i].name}`; }
  else $('nextSt').textContent = U < st.length ? '앞은 잠긴 역 · 운전실을 바꿔요' : '종착역 방향';
  $('nextDist').textContent = n && !(stopped && here >= 0) ? (n.d > 1000 ? (n.d / 1000).toFixed(2) + ' km' : Math.round(n.d) + ' m') + ` · 제한 ${tr.limit}km/h` : `제한 ${tr.limit}km/h`;
  const si = $('stopInfo');
  if (n && n.d < 400 && n.d > -30) { si.style.display = 'block'; const e = n.d; si.textContent = Math.abs(e) < 0.6 ? '정지 위치 딱 맞아요!' : e > 0 ? `정지 위치까지 ${e < 20 ? e.toFixed(1) : Math.round(e)} m` : `정지 위치를 ${(-e).toFixed(1)} m 지나쳤어요`; si.style.color = Math.abs(e) < 2 ? '#7fe08a' : e < 0 ? '#ff8a7a' : '#fff'; }
  else si.style.display = 'none';
  $('lDoor').textContent = tr.door > 0 || tr.doorTarget ? '문 열림' : '문 닫힘'; $('lDoor').className = tr.door > 0 || tr.doorTarget ? 'lit' : 'lit g';
  $('lAts').className = tr.ats || tr.eb ? 'lit' : tr.overWarn ? (Math.floor(perfT * 4) % 2 ? 'lit' : '') : '';
  $('bOpen').classList.toggle('on', tr.doorTarget === 1);
  ui.pax();
}

// ---------------------------------------------------------------- shop
let shopSel = 0, prevR = null, prevScene = null, prevCam = null, prevModel = null, prevAng = 0;
function ownedSet() { return new Set(save.owned); }
function recomputeU() { U = Math.min(st.length, Math.max(...save.owned) + 2); updateEndProps(); }
function openShop() {
  $('shop').classList.add('show'); $('shopMoney').textContent = won(save.money); $('shopTitle').textContent = player.mode === 'foot' ? `${st[player.st].name}역 기차 상점` : '기차 상점';
  shopSel = save.cur; renderShop(); tutEvent('shop');
}
function canBuy(id, own = ownedSet()) { return id === 0 || own.has(id - 1); } // the train before must be owned first
function renderShop() {
  const own = ownedSet();
  $('trList').innerHTML = TRAINS.map(t => `<button class="tr ${t.id === shopSel ? 'sel' : ''} ${!own.has(t.id) && (t.price > save.money || !canBuy(t.id, own)) ? 'cant' : ''}" data-id="${t.id}"><span>${gradeBadge(t.grade)}</span><span class="nm"></span><span style="font-size:12px;opacity:.8">${TYPE_INFO[t.type].label} · ${t.cars}량 · ${t.vmax}km/h</span>${own.has(t.id) ? `<span class="pr own">${t.id === save.cur ? '운전 중' : '보유 중'}</span>` : canBuy(t.id, own) ? `<span class="pr">${won(t.price)}</span>` : `<span class="pr lockd">🔒 앞 기차 먼저</span>`}</button>`).join('');
  [...$('trList').children].forEach((b, k) => { b.querySelector('.nm').textContent = TRAINS[k].name; b.onclick = () => { shopSel = k; renderShop(); }; });
  const t = TRAINS[shopSel], has = own.has(t.id);
  const opens = t.unlockTo > Math.min(st.length, Math.max(...save.owned) + 2) ? `${st[t.unlockTo - 1].name}역까지 열려요` : '새로 열리는 역 없음';
  $('selInfo').innerHTML = `<h3></h3>${gradeBadge(t.grade)}<div class="stats"><b>종류</b><span>${TYPE_INFO[t.type].label}</span><b>차량</b><span>${t.cars}량</span><b>최고 속도</b><span>${t.vmax} km/h</span><b>가속</b><span>${'●'.repeat(Math.round(t.acc * 4))}</span><b>좌석</b><span>${t.seats}명</span><b>요금 배율</b><span>× ${fareMultOf(t).toFixed(1)}</span><b>사면</b><span>${opens}</span></div><button id="buyBtn"></button>`;
  $('selInfo').querySelector('h3').textContent = t.name;
  const bb = $('buyBtn');
  if (has) { bb.textContent = t.id === save.cur ? '지금 운전 중인 기차' : '이 기차로 바꾸기'; bb.disabled = t.id === save.cur; bb.onclick = () => switchTrain(t.id); }
  else if (!canBuy(t.id, own)) { bb.textContent = `먼저 ${eul(TRAINS[t.id - 1].name)} 사야 해요`; bb.disabled = true; bb.onclick = null; }
  else { bb.textContent = save.money >= t.price ? `${won(t.price)}에 사기` : `${won(t.price - save.money)} 더 모아야 해요`; bb.disabled = save.money < t.price; bb.onclick = () => buy(t.id); }
  showPreview(t);
}
function buy(id) {
  const t = TRAINS[id]; if (save.money < t.price || save.owned.includes(id) || !canBuy(id)) return;
  const before = U; save.money -= t.price; save.owned.push(id); recomputeU(); ui.money();
  beep(988, .15, 'square', .08); beep(1318, .3, 'square', .08, .12);
  toast(`${eul(t.name)} 샀어요!`, 'gold');
  if (U > before) toast(`새 역이 열렸어요: ${st.slice(before, U).map(x => x.name).join(', ')}`, 'gold');
  $('shopMoney').textContent = won(save.money); writeSave(); renderShop();
}
function switchTrain(id) {
  const i = player.mode === 'foot' ? player.st : stationAtTrain();
  if (i < 0) { toast('역에 서 있을 때 기차를 바꿀 수 있어요'); return; }
  if (onboard() > 0 && player.mode === 'train') { /* passengers leave without fare */ }
  save.cur = id; spawnTrain(id); setRev(0); putTrainAtStation(i, tr.orient || 1); layoutLever(); ui.who(); setPower(false);
  writeSave(); renderShop(); toast(`${TRAINS[id].name} 준비 완료! 타기를 눌러 운전해요`);
}
function showPreview(t) {
  const cv = $('prev');
  if (!prevR) {
    try { prevR = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { return; }
    prevR.outputColorSpace = THREE.SRGBColorSpace; prevR.toneMapping = THREE.ACESFilmicToneMapping;
    prevScene = new THREE.Scene(); prevScene.environment = scene.environment;
    prevScene.add(new THREE.HemisphereLight(0xffffff, 0x667755, 1.2)); const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(20, 30, 10); prevScene.add(dl);
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshStandardMaterial({ color: 0x9aa58a })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -0.05; prevScene.add(gnd);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 80), MAT.rail); rl.position.set(-0.75, 0, 0); prevScene.add(rl, rl.clone().translateX(1.5));
    prevCam = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 400);
  }
  if (prevModel) { prevModel.cars.forEach(c => prevScene.remove(c)); prevModel.dispose(); }
  prevModel = buildTrain({ type: t.type, cars: Math.min(2, t.cars), body: t.body, stripe: t.stripe, accent: t.accent, grade: t.grade, glow: t.glow });
  prevModel.cars.forEach((c, i) => { c.position.z = i * (prevModel.carLen + prevModel.gap); prevScene.add(c); });
  prevModel.setPantograph(1); prevModel.setHeadlights(true);
}
function renderPreview(dt) {
  if (!prevR || !$('shop').classList.contains('show') || !prevModel) return;
  prevAng += dt * 0.35; const L = prevModel.carLen;
  prevCam.position.set(Math.sin(prevAng) * L * 1.35, 5 + L * .2, -L * .3 + Math.cos(prevAng) * L * 1.35); prevCam.lookAt(0, 1.8, L * .25);
  prevModel.update(dt, 0); prevR.render(prevScene, prevCam);
}

// ---------------------------------------------------------------- teleport
function openTele() {
  const here = player.mode === 'foot' ? player.st : stationAtTrain();
  $('stList').innerHTML = st.map(x => {
    const lock = x.i >= U; const need = lock ? TRAINS[Math.max(0, x.i - 1)].name : '';
    return `<button class="st ${lock ? 'lock' : ''} ${x.i === here ? 'here' : ''}" data-i="${x.i}" ${lock ? 'aria-disabled="true"' : ''}><span></span><small>${lock ? '잠김' : x.i === here ? '지금 여기' : (x.i + 1) + '번째 역'}</small></button>`;
  }).join('');
  [...$('stList').children].forEach((b, k) => {
    b.firstChild.textContent = st[k].name;
    b.onclick = () => { if (k >= U) { toast(`${eul(TRAINS[k - 1].name)} 사면 ${st[k].name}역이 열려요`); return; } teleport(k); };
  });
  $('tele').classList.add('show');
}
function teleport(i) {
  $('tele').classList.remove('show');
  if (Math.abs(tr.v) > 0.5 && player.mode === 'train') toast('달리던 기차도 함께 이동했어요');
  fade(() => {
    const o = i >= U - 1 ? -1 : i === 0 ? 1 : tr.orient;
    putTrainAtStation(i, o); setRev(0); layoutLever();
    clearChunks(); updateChunks(tr.s, 2400, 400, true); updateStations(tr.s); while ([...st].some(x => Math.abs(x.s - tr.s) < 2800 && !builtSt.has(x.i))) updateStations(tr.s);
    if (player.mode === 'foot') { player.st = i; player.x = 3.2; player.z = clamp(-(carS(0) - st[i].s), -PLAT / 2 + 4, PLAT / 2 - 4); }
    save.station = i; save.orient = tr.orient; writeSave();
    toast(`${st[i].name}역에 도착!`, 'gold'); tutEvent('tele');
  });
}


// ---------------------------------------------------------------- route map
const MAPV = { scale: 1, ox: 0, oy: 0, sel: -1, fit: true, ptrs: new Map(), moved: 0, pinch0: 0, scale0: 1 };
const LON_K = Math.cos(36.5 * Math.PI / 180);
const geoXY = (lat, lon) => [(lon - 126.6) * LON_K, -(lat - 38.7)];
const MAP_PTS = GEO.map(g => geoXY(g[0], g[1])), LAND_PTS = LAND.map(g => geoXY(g[0], g[1]));
function mapWhere() { // {here:i or -1, between:[a,b,t] or null}
  if (player.mode === 'foot') return { here: player.st, between: null };
  const i = stationAtTrain(); if (i >= 0) return { here: i, between: null };
  let a = 0; while (a < st.length - 2 && st[a + 1].s < tr.s) a++;
  const t = clamp((tr.s - st[a].s) / (st[a + 1].s - st[a].s), 0, 1);
  if (t < 0.03) return { here: a, between: null }; if (t > 0.97) return { here: a + 1, between: null };
  return { here: -1, between: [a, a + 1, t] };
}
function mapCanvas() { return $('mapCv'); }
function mapFit() {
  const cv = mapCanvas(), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of MAP_PTS) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pad = 46; MAPV.scale = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0));
  MAPV.ox = w / 2 - (x0 + x1) / 2 * MAPV.scale; MAPV.oy = h / 2 - (y0 + y1) / 2 * MAPV.scale;
}
const mp = (x, y) => [x * MAPV.scale + MAPV.ox, y * MAPV.scale + MAPV.oy];
function mapZoom(f, cx, cy) {
  const cv = mapCanvas(); cx ??= cv.clientWidth / 2; cy ??= cv.clientHeight / 2;
  const ns = clamp(MAPV.scale * f, 60, 4000); f = ns / MAPV.scale;
  MAPV.ox = cx - (cx - MAPV.ox) * f; MAPV.oy = cy - (cy - MAPV.oy) * f; MAPV.scale = ns; drawMap();
}
function drawMap() {
  const cv = mapCanvas(); if (!$('mapM').classList.contains('show')) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  if (MAPV.fit) { mapFit(); MAPV.fit = false; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#1b4f7a'; g.fillRect(0, 0, w, h);
  // land
  g.beginPath(); LAND_PTS.forEach(([x, y], k) => { const [px, py] = mp(x, y); k ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath();
  g.fillStyle = '#5f8f52'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#8fbf7a'; g.stroke();
  g.font = `800 ${Math.round(clamp(MAPV.scale * 0.09, 12, 30))}px system-ui,sans-serif`; g.fillStyle = 'rgba(255,255,255,.18)'; g.textAlign = 'center';
  { const [px, py] = mp(...geoXY(36.2, 129.95)); g.fillText('동해', px, py); } { const [px, py] = mp(...geoXY(36.3, 126.0)); g.fillText('서해', px, py); } { const [px, py] = mp(...geoXY(34.5, 128.4)); g.fillText('남해', px, py); }
  // route
  const lw = clamp(MAPV.scale * 0.022, 4, 10);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); MAP_PTS.forEach(([x, y], k) => { const [px, py] = mp(x, y); k ? g.lineTo(px, py) : g.moveTo(px, py); });
  g.strokeStyle = '#3a4656'; g.lineWidth = lw; g.setLineDash([lw * 1.6, lw * 1.2]); g.stroke(); g.setLineDash([]);
  if (U > 1) { g.beginPath(); for (let k = 0; k < U; k++) { const [px, py] = mp(...MAP_PTS[k]); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.strokeStyle = '#1a1a1a'; g.lineWidth = lw + 4; g.stroke(); g.strokeStyle = '#ffd23f'; g.lineWidth = lw; g.stroke(); }
  // stations
  const wh = mapWhere(), r = clamp(MAPV.scale * 0.018, 5, 11);
  const dots = MAP_PTS.map(([x, y]) => mp(x, y));
  dots.forEach(([px, py], k) => {
    const lock = k >= U;
    g.beginPath(); g.arc(px, py, lock ? r * 0.8 : r, 0, Math.PI * 2);
    g.fillStyle = lock ? '#59626e' : '#ffffff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = lock ? '#2a313a' : k === MAPV.sel ? '#ff6a3d' : '#1a1a1a'; g.stroke();
    if (lock) { const s2 = r * 0.55; g.fillStyle = '#20262d'; g.fillRect(px - s2, py - s2 * 0.2, s2 * 2, s2 * 1.4); g.beginPath(); g.arc(px, py - s2 * 0.2, s2 * 0.6, Math.PI, 0); g.lineWidth = 1.6; g.strokeStyle = '#20262d'; g.stroke(); }
  });
  // current position marker
  let cx, cy, pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  if (wh.here >= 0) [cx, cy] = dots[wh.here];
  else { const [a, b, t] = wh.between; cx = lerp(dots[a][0], dots[b][0], t); cy = lerp(dots[a][1], dots[b][1], t); }
  g.beginPath(); g.arc(cx, cy, r * (1.9 + pulse * 0.6), 0, Math.PI * 2); g.fillStyle = `rgba(46,204,113,${0.25 + 0.2 * pulse})`; g.fill();
  g.beginPath(); g.arc(cx, cy, r * 1.15, 0, Math.PI * 2); g.fillStyle = '#2ecc71'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
  // labels with simple collision avoidance
  const fs = Math.round(clamp(MAPV.scale * 0.04, 11, 17));
  g.font = `800 ${fs}px system-ui,sans-serif`; g.textBaseline = 'middle';
  const order = st.map(x => x.i).sort((a, b) => {
    const pr = i => (i === wh.here ? 0 : i === MAPV.sel ? 1 : i < U ? 2 : i === U ? 3 : 4 + (3 - st[i].size));
    return pr(a) - pr(b) || a - b;
  });
  const placed = []; const hit = (x0, y0, x1, y1) => placed.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]) || x0 < 2 || y0 < 2 || x1 > w - 2 || y1 > h - 2;
  for (const i of order) {
    const [px, py] = dots[i], lock = i >= U, here = i === wh.here;
    const text = here ? `${st[i].name} · 지금 여기` : st[i].name, tw = g.measureText(text).width + 12, th = fs + 8;
    const east = GEO[i][1] > 128.95;
    const cands = east ? [[-tw - r - 4, -th / 2], [r + 4, -th / 2], [-tw / 2, -th - r - 3], [-tw / 2, r + 3]] : [[r + 4, -th / 2], [-tw - r - 4, -th / 2], [-tw / 2, -th - r - 3], [-tw / 2, r + 3]];
    for (const [dx, dy] of cands) {
      const x0 = px + dx, y0 = py + dy; if (hit(x0, y0, x0 + tw, y0 + th)) continue;
      placed.push([x0, y0, x0 + tw, y0 + th]);
      g.fillStyle = here ? '#2ecc71' : lock ? 'rgba(30,36,44,.82)' : 'rgba(10,20,34,.88)';
      g.beginPath(); g.roundRect ? g.roundRect(x0, y0, tw, th, 7) : g.rect(x0, y0, tw, th); g.fill();
      g.fillStyle = here ? '#05210f' : lock ? '#9aa4b0' : '#ffffff'; g.textAlign = 'left'; g.fillText(text, x0 + 6, y0 + th / 2 + 1);
      break;
    }
  }
  if (wh.between) { const [a, b] = wh.between; $('mapNow').textContent = `지금 ${st[a].name}역과 ${st[b].name}역 사이를 달리는 중`; }
  else $('mapNow').textContent = `지금 ${st[wh.here].name}역에 있어요`;
}
function mapInfo(i) {
  MAPV.sel = i; const el = $('mapInfo');
  if (i < 0) { el.style.display = 'none'; drawMap(); return; }
  el.style.display = 'flex'; const lock = i >= U, wh = mapWhere();
  $('mapInfoName').textContent = `${st[i].name}역`;
  $('mapInfoSub').textContent = lock ? `잠김 · ${eul(TRAINS[i - 1].name)} 사면 열려요` : i === wh.here ? '지금 여기 있어요' : `풀린 역 · ${i + 1}번째 역`;
  const b = $('mapGo'); b.style.display = lock || i === wh.here ? 'none' : ''; b.onclick = () => { $('mapM').classList.remove('show'); mapInfo(-1); teleport(i); };
  drawMap();
}
function openMap() {
  $('mapM').classList.add('show'); $('mapCount').textContent = `풀린 역 ${U} / ${st.length}`;
  MAPV.fit = true; mapInfo(-1);
  requestAnimationFrame(() => { drawMap(); });
  const loop = () => { if (!$('mapM').classList.contains('show')) return; drawMap(); setTimeout(() => requestAnimationFrame(loop), 120); }; loop();
}
{
  const cv = $('mapCv');
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); MAPV.ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); MAPV.moved = 0; if (MAPV.ptrs.size === 2) { const [a, b] = [...MAPV.ptrs.values()]; MAPV.pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); MAPV.scale0 = MAPV.scale; } });
  cv.addEventListener('pointermove', e => {
    const p = MAPV.ptrs.get(e.pointerId); if (!p) return;
    if (MAPV.ptrs.size === 1) { MAPV.ox += e.offsetX - p[0]; MAPV.oy += e.offsetY - p[1]; MAPV.moved += Math.abs(e.offsetX - p[0]) + Math.abs(e.offsetY - p[1]); }
    MAPV.ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (MAPV.ptrs.size === 2) { const [a, b] = [...MAPV.ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); MAPV.moved = 99; if (MAPV.pinch0 > 0) mapZoom(MAPV.scale0 * d / MAPV.pinch0 / MAPV.scale, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    drawMap();
  });
  const up = e => {
    if (MAPV.ptrs.size === 1 && MAPV.moved < 8) {
      let best = -1, bd = 26; MAP_PTS.forEach((q, k) => { const [px, py] = mp(...q); const d = Math.hypot(px - e.offsetX, py - e.offsetY); if (d < bd) { bd = d; best = k; } });
      mapInfo(best);
    }
    MAPV.ptrs.delete(e.pointerId);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => MAPV.ptrs.delete(e.pointerId));
  cv.addEventListener('wheel', e => { e.preventDefault(); mapZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
  $('mapIn').onclick = () => mapZoom(1.4); $('mapOut').onclick = () => mapZoom(1 / 1.4);
  $('mapAll').onclick = () => { MAPV.fit = true; drawMap(); };
  $('mapMe').onclick = () => { const wh = mapWhere(); const q = wh.here >= 0 ? MAP_PTS[wh.here] : MAP_PTS[wh.between[0]]; const cvw = cv.clientWidth, cvh = cv.clientHeight; MAPV.scale = Math.max(MAPV.scale, 700); MAPV.ox = cvw / 2 - q[0] * MAPV.scale; MAPV.oy = cvh / 2 - q[1] * MAPV.scale; drawMap(); };
  $('btnMap').onclick = () => openMap();
  addEventListener('resize', () => { if ($('mapM').classList.contains('show')) { MAPV.fit = true; drawMap(); } });
}

// ---------------------------------------------------------------- menu & modals
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('show'));
$('btnTele').onclick = () => openTele();
$('btnMenu').onclick = () => { syncMenu(); $('menu').classList.add('show'); };
$('btnShop').onclick = () => openShop();
function syncMenu() { $('mSnd').textContent = save.snd ? '소리 켜짐' : '소리 꺼짐'; $('mAnn').textContent = save.ann ? '안내 방송 켜짐' : '안내 방송 꺼짐'; $('mGfx').textContent = '그래픽: ' + (save.gfx ? '높음' : '보통'); }
$('mSnd').onclick = () => { save.snd = !save.snd; if (au.master) au.master.gain.value = save.snd ? .8 : 0; syncMenu(); writeSave(); };
$('mAnn').onclick = () => { save.ann = !save.ann; syncMenu(); writeSave(); };
$('mGfx').onclick = () => { save.gfx = save.gfx ? 0 : 1; applyQuality(); syncMenu(); writeSave(); };
$('mTut').onclick = () => { $('menu').classList.remove('show'); startTutorial(); };
$('mReset').onclick = () => confirmBox('정말 처음부터 다시 할까요? 모은 돈과 기차가 모두 사라져요.', () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } location.reload(); });
function confirmBox(txt, yes) { $('cfTxt').textContent = txt; $('confirm').classList.add('show'); $('cfYes').onclick = () => { $('confirm').classList.remove('show'); yes(); }; $('cfNo').onclick = () => $('confirm').classList.remove('show'); }
function applyQuality() {
  quality = save.gfx;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality ? 2 : 1.5));
  renderer.shadowMap.enabled = quality > 0; sun.castShadow = quality > 0;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  if (tr.model) tr.model.cars.forEach(c => c.traverse(o => { if (o.isMesh) o.castShadow = quality > 0; }));
  scene.fog.far = quality ? 3000 : 2400;
  clearChunks(); if (tr.model) updateChunks(tr.s, 2400, 400, true);
  resize();
}

// ---------------------------------------------------------------- tutorial
const ring = $('ring'), tut = $('tut');
let tutStep = -1;
const TUT = [
  { t: n => `${n} 기관사님, 반가워요! 지금 <b>서울역</b>에 서 있는 기차의 운전실이에요. 실제 기관사처럼 순서대로 운전해 봐요.`, next: true },
  { t: () => '먼저 <b>기동</b> 버튼을 눌러 기차에 전기를 넣어요. 전기 기차는 지붕의 팬터그래프가 올라가요.', el: 'bPower', on: 'power', ok: () => tr.powered },
  { t: () => '<b>역전기</b>를 <b>전진</b>으로 놓아요. 역전기는 앞으로 갈지 뒤로 갈지 정하는 장치예요.', el: 'rev', on: 'rev', ok: () => tr.rev === 1 },
  { t: () => '이 손잡이가 <b>주간제어기</b>예요. 아래쪽 B는 제동, 위쪽 P는 가속이에요. 손잡이를 위로 올려 <b>P1</b> 이상에 놓으면 출발해요.', el: 'lvCol', on: 'notch', ok: () => tr.notch > 0 && Math.abs(tr.v) > 0.3 },
  { t: () => 'P를 높이면 더 빨리 가속해요. 속도계의 <b>빨간 숫자</b>가 제한속도예요. 넘으면 <b>ATS</b>가 자동으로 제동을 걸어요. 기적 버튼으로 소리도 내 봐요!', el: 'gaugeWrap', next: true },
  { t: () => '다음 역이 가까워지면 손잡이를 <b>N</b>으로 내려 달리다가 <b>B</b>로 제동해요. 화면 아래 <b>정지 위치까지 거리</b>를 0m에 맞춰 세워요. 가깝게 세울수록 보너스!', el: 'stopInfo', on: 'arrive', ok: () => Math.abs(tr.v) < 0.05 && stationAtTrain() >= 0 && stationAtTrain() !== 0 },
  { t: () => '잘 세웠어요! 손잡이를 B에 둔 채로 <b>문 열기</b>를 눌러요. 승객이 내리면 요금이 자동으로 들어오고, 기다리던 승객이 타요.', el: 'bOpen', on: 'served', ok: () => tr.served === stationAtTrain() && tr.doorTarget === 1 },
  { t: () => '출발하려면 <b>문 닫기</b>를 눌러요. 문이 열려 있으면 기차가 움직이지 않아요.', el: 'bClose', on: 'close', ok: () => tr.doorTarget === 0 },
  { t: () => '왼쪽 아래 <b>내리기</b>로 승강장에 내려 걸어 볼 수 있어요. 역마다 <b>기차 상점</b>이 있어서 모은 돈으로 새 기차를 사요. 기차를 사면 새 역이 열려요.', el: 'btnRide', next: true },
  { t: () => '오른쪽 위 <b>텔레포트</b>를 누르면 열린 역으로 바로 갈 수 있어요. 끝 역에서는 <b>운전실 바꾸기</b>로 반대 방향으로 달려요. 즐거운 운전 되세요!', el: 'btnTele', next: true, last: true },
];
function startTutorial() {
  if (player.mode === 'foot') getOn();
  camMode = 'cab'; tutStep = 0; showTut();
}
function showTut() {
  const S = TUT[tutStep]; if (!S) { endTut(); return; }
  $('tutTxt').innerHTML = S.t(escapeHTML(save.name));
  $('tutNext').style.display = S.next ? '' : 'none'; $('tutNext').textContent = S.last ? '시작!' : '다음';
  tut.style.display = 'block'; positionTut();
}
function escapeHTML(s) { return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function positionTut() {
  if (tutStep < 0) return; const S = TUT[tutStep]; const el = S.el && $(S.el);
  if (el && el.offsetParent !== null && el.getBoundingClientRect().width) {
    const r = el.getBoundingClientRect(); ring.style.display = 'block';
    Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    const tw = tut.offsetWidth, th = tut.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 16; if (y < 70) y = r.bottom + 16;
    if (y + th > innerHeight - 8) { y = Math.max(70, r.top - th - 16); x = r.left - tw - 16; }
    tut.style.left = clamp(x, 8, innerWidth - tw - 8) + 'px'; tut.style.top = clamp(y, 8, innerHeight - th - 8) + 'px';
  } else { ring.style.display = 'none'; tut.style.left = (innerWidth / 2 - tut.offsetWidth / 2) + 'px'; tut.style.top = (innerHeight * 0.3) + 'px'; }
}
function tutEvent(ev) { if (tutStep < 0) return; const S = TUT[tutStep]; if (S.ok && S.ok()) { tutStep++; showTut(); } }
function endTut() { tutStep = -1; tut.style.display = 'none'; ring.style.display = 'none'; if (!save.tut) { save.tut = true; writeSave(); } }
$('tutNext').onclick = () => { tutStep++; showTut(); };
$('tutSkip').onclick = () => endTut();

// ---------------------------------------------------------------- setup screen
let setupChars = null, started = false;
function showSetup() {
  $('setup').classList.add('show');
  const B = builtSt.get(0);
  const m = buildCharacter({ gender: 'm' }), f = buildCharacter({ gender: 'f' });
  for (const [c, x] of [[m, 4.2], [f, 6.4]]) { c.group.position.set(x, B.S.platformY, 60); c.group.rotation.y = -Math.PI / 2 - 0.3; B.S.group.add(c.group); c.group.traverse(o => { if (o.isMesh) o.castShadow = quality > 0; }); }
  setupChars = { m, f, B };
  const pick = g => { save.gender = g; $('pickM').classList.toggle('on', g === 'm'); $('pickF').classList.toggle('on', g === 'f'); m.setPose && m.setPose(g === 'm' ? 'wave' : 'stand'); f.setPose && f.setPose(g === 'f' ? 'wave' : 'stand'); };
  $('pickM').onclick = () => pick('m'); $('pickF').onclick = () => pick('f'); pick('m');
  $('startBtn').onclick = () => {
    const nm = $('nameIn').value.trim().slice(0, 10);
    if (!nm) { $('nameIn').focus(); $('nameIn').placeholder = '이름을 먼저 적어 주세요!'; return; }
    save.name = nm; writeSave(); audioInit();
    setupChars.B.S.group.remove(m.group, f.group); setupChars = null;
    $('setup').classList.remove('show'); camera.clearViewOffset(); beginPlay(true);
  };
}
function setupCamera(dt) {
  const B = setupChars.B; B.S.group.updateMatrixWorld();
  const t = new THREE.Vector3(5.3, B.S.platformY + 1.05, 60).applyMatrix4(B.S.group.matrixWorld);
  const p = new THREE.Vector3(1.4, B.S.platformY + 1.75, 54.2).applyMatrix4(B.S.group.matrixWorld);
  camera.position.copy(p); camera.lookAt(t); camera.fov = 50;
  const w = innerWidth, h = innerHeight; if (w > h) camera.setViewOffset(w, h, w * 0.2, 0, w, h); else camera.setViewOffset(w, h, 0, h * 0.18, w, h); camera.near = 0.1; camera.updateProjectionMatrix();
  setupChars.m.update(dt, 0); setupChars.f.update(dt, 0);
  sky.position.copy(camera.position); mountains.position.set(camera.position.x, 380, camera.position.z); farGround.position.set(camera.position.x, -.6, camera.position.z);
  sun.position.set(camera.position.x + SUN_DIR.x * 200, SUN_DIR.y * 200, camera.position.z + SUN_DIR.z * 200); sun.target.position.set(camera.position.x, 0, camera.position.z);
}

// ---------------------------------------------------------------- main
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  layoutLever(); positionTut();
}
addEventListener('resize', resize);
let last = performance.now(), perfT = 0, saveT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; perfT += dt;
  if (setupChars) { setupCamera(dt); updateCrowds(dt); renderer.render(scene, camera); requestAnimationFrame(frame); return; }
  if (started) {
    physics(dt);
    if (player.mode === 'foot') footUpdate(dt);
    const focusS = player.mode === 'foot' ? st[player.st].s : tr.s;
    updateChunks(focusS, quality ? 2600 : 2100, 400, false); updateStations(focusS); updateCrowds(dt);
    updateCamera(dt); updateAudio(); updateHUD(dt);
    if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - .5) * shake * .3; camera.position.y += (Math.random() - .5) * shake * .3; }
    if (tutStep >= 0) { const S = TUT[tutStep]; if (S && S.ok && S.ok()) { tutStep++; showTut(); } if (Math.floor(perfT * 4) !== Math.floor((perfT - dt) * 4)) positionTut(); }
    saveT += dt; if (saveT > 5) { saveT = 0; const i = stationAtTrain(); if (i >= 0) { save.station = i; save.orient = tr.orient; } writeSave(); }
  }
  renderer.render(scene, camera); renderPreview(dt);
  requestAnimationFrame(frame);
}
function beginPlay(first) {
  makePlayer(); started = true; $('hud').style.display = '';
  ui.money(); ui.who(); ui.ride(); ui.pax(); layoutLever(); resize();
  if (first || !save.tut) startTutorial();
  if (innerHeight > innerWidth && IS_TOUCH) setTimeout(() => toast('휴대폰을 가로로 돌리면 더 넓게 보여요'), first ? 4000 : 800);
}
function boot() {
  save = loadSave() || newSave();
  if (!save.owned.includes(save.cur)) save.cur = 0;
  quality = save.gfx; recomputeU();
  spawnTrain(save.cur);
  if (!save.stats.stops) tr.groups = [{ n: Math.round(tr.def.seats * 0.7), odo: 0 }];
  const i = clamp(save.station | 0, 0, U - 1), o = save.orient || 1;
  putTrainAtStation(i, i >= U - 1 && o > 0 ? -1 : o);
  applyQuality();
  updateChunks(tr.s, 2400, 400, true);
  for (let k = 0; k < 4; k++) updateStations(tr.s);
  $('loading').style.display = 'none';
  if (!save.name) showSetup(); else beginPlay(false);
  requestAnimationFrame(t => { last = t; frame(t); });
}
window.__game = { mapPt: i => mp(...MAP_PTS[i]), step(sec) { for (let t = 0; t < sec; t += 0.05) { physics(0.05); if (tutStep >= 0) tutEvent('x'); } }, tr, save: () => save, st, player, setNotch, setRev, setPower, openDoors, closeDoors, teleport, openShop, buy, nextStop, stationAtTrain, get U() { return U; } };
try { boot(); } catch (e) { $('loadTxt').textContent = '오류: ' + e.message; console.error(e); }
