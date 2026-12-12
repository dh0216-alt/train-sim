import * as THREE from './three.module.min.js';

/*
 * 달려라 기관사 — 3D models (trains, characters, passengers, stations, trees)
 * Units: meters, y up, forward = local -Z. Original designs.
 */

// ============================================================ utilities
const V3 = THREE.Vector3;
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hasDoc = () => typeof document !== 'undefined' && document && typeof document.createElement === 'function';
const col = (c) => (c && c.isColor) ? c.clone() : new THREE.Color(c === undefined || c === null ? '#ffffff' : c);
function mixC(a, b, t) { return col(a).lerp(col(b), t); }
function shade(c, k) { const o = col(c); o.multiplyScalar(k); return o; }

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- unit primitive cache (never disposed)
const PRIM = {};
function prim(name) {
  if (PRIM[name]) return PRIM[name];
  let g;
  const mc = /^cyl(\d+)$/.exec(name), ms = /^sph(\d+)$/.exec(name);
  if (mc) { g = new THREE.CylinderGeometry(1, 1, 1, +mc[1]); g.userData.shared = true; PRIM[name] = g; return g; }
  if (ms && name !== 'sph8' && name !== 'sph12') { g = new THREE.SphereGeometry(1, +ms[1] + 2, Math.max(5, +ms[1] - 2)); g.userData.shared = true; PRIM[name] = g; return g; }
  switch (name) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'cyl6': g = new THREE.CylinderGeometry(1, 1, 1, 6); break;
    case 'cyl8': g = new THREE.CylinderGeometry(1, 1, 1, 8); break;
    case 'cyl12': g = new THREE.CylinderGeometry(1, 1, 1, 12); break;
    case 'cyl16': g = new THREE.CylinderGeometry(1, 1, 1, 16); break;
    case 'cyl20': g = new THREE.CylinderGeometry(1, 1, 1, 20); break;
    case 'cyl24': g = new THREE.CylinderGeometry(1, 1, 1, 24); break;
    case 'cone12': g = new THREE.CylinderGeometry(0, 1, 1, 12); break;
    case 'sph8': g = new THREE.SphereGeometry(1, 10, 7); break;
    case 'sph12': g = new THREE.SphereGeometry(1, 14, 10); break;
    case 'hemi12': g = new THREE.SphereGeometry(1, 14, 6, 0, PI * 2, 0, PI / 2); break;
    case 'plane': g = new THREE.PlaneGeometry(1, 1); break;
    case 'circle16': g = new THREE.CircleGeometry(1, 16); break;
    case 'circle24': g = new THREE.CircleGeometry(1, 24); break;
    case 'torus': g = new THREE.TorusGeometry(1, 0.08, 6, 20); break;
    default: throw new Error('prim ' + name);
  }
  g.userData.shared = true;
  PRIM[name] = g;
  return g;
}
const RR_CACHE = {};
function roundRectGeom(w, h, r, seg = 3) {
  const key = w.toFixed(3) + ':' + h.toFixed(3) + ':' + r.toFixed(3);
  if (RR_CACHE[key]) return RR_CACHE[key];
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  const s = new THREE.Shape();
  const x0 = -w / 2, y0 = -h / 2;
  s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.absarc(x0 + w - r, y0 + r, r, -PI / 2, 0, false);
  s.lineTo(x0 + w, y0 + h - r); s.absarc(x0 + w - r, y0 + h - r, r, 0, PI / 2, false);
  s.lineTo(x0 + r, y0 + h); s.absarc(x0 + r, y0 + h - r, r, PI / 2, PI, false);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, PI, PI * 1.5, false);
  const g = new THREE.ShapeGeometry(s, seg);
  g.userData.shared = true;
  RR_CACHE[key] = g;
  return g;
}

// ---- geometry helpers (non-indexed, attributes: position, normal, color)
function flipWinding(g) {
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k], s = a.itemSize, arr = a.array;
    for (let t = 0; t < a.count; t += 3) {
      for (let c = 0; c < s; c++) {
        const i1 = (t + 1) * s + c, i2 = (t + 2) * s + c;
        const tmp = arr[i1]; arr[i1] = arr[i2]; arr[i2] = tmp;
      }
    }
    a.needsUpdate = true;
  }
}
function invertGeom(g) {
  flipWinding(g);
  const n = g.attributes.normal.array;
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
}
function mergeGeoms(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colA = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    colA.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
function prepGeom(geom, m, color) {
  let g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (m) { g.applyMatrix4(m); if (m.determinant() < 0) flipWinding(g); }
  const cnt = g.attributes.position.count;
  if (color !== undefined && color !== null) {
    const c = col(color), arr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  } else if (!g.attributes.color) {
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cnt * 3).fill(1), 3));
  }
  return g;
}
class Builder {
  constructor() { this.lists = new Map(); }
  add(key, geom, m, color) {
    const g = prepGeom(geom, m, color);
    if (!this.lists.has(key)) this.lists.set(key, []);
    this.lists.get(key).push(g);
    return this;
  }
  has(key) { return this.lists.has(key) && this.lists.get(key).length > 0; }
  moveTo(src, dst, color) {
    if (!this.has(src)) return;
    const c = col(color);
    for (const g of this.lists.get(src)) { const a = g.attributes.color.array; for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } }
    if (!this.lists.has(dst)) this.lists.set(dst, []);
    this.lists.get(dst).push(...this.lists.get(src));
    this.lists.delete(src);
  }
  geom(key) {
    if (!this.has(key)) return null;
    const list = this.lists.get(key);
    const g = mergeGeoms(list);
    for (const x of list) x.dispose();
    this.lists.delete(key);
    return g;
  }
  // primitives
  box(key, x, y, z, sx, sy, sz, c, rx = 0, ry = 0, rz = 0) { return this.add(key, prim('box'), mat4(x, y, z, rx, ry, rz, sx, sy, sz), c); }
  cylY(key, x, y, z, r, h, c, seg = 12, rx = 0, rz = 0) { return this.add(key, prim('cyl' + seg), mat4(x, y, z, rx, 0, rz, r, h, r), c); }
  cylZ(key, x, y, z, r, len, c, seg = 12) { return this.add(key, prim('cyl' + seg), mat4(x, y, z, PI / 2, 0, 0, r, len, r), c); }
  cylX(key, x, y, z, r, len, c, seg = 12) { return this.add(key, prim('cyl' + seg), mat4(x, y, z, 0, 0, PI / 2, r, len, r), c); }
  sph(key, x, y, z, sx, sy, sz, c, seg = 8) { return this.add(key, prim('sph' + seg), mat4(x, y, z, 0, 0, 0, sx, sy, sz), c); }
  // flat decal facing +X (side=1) / -X (side=-1) / -Z (front=-1) / +Z
  decalX(key, side, x, y, z, w, h, c, r = 0) {
    const g = r > 0 ? roundRectGeom(w, h, r) : prim('plane');
    const s = r > 0 ? 1 : 1;
    return this.add(key, g, mat4(x, y, z, 0, side > 0 ? PI / 2 : -PI / 2, 0, r > 0 ? 1 : w, r > 0 ? 1 : h, 1), c);
  }
  decalZ(key, face, x, y, z, w, h, c, r = 0) {
    const g = r > 0 ? roundRectGeom(w, h, r) : prim('plane');
    return this.add(key, g, mat4(x, y, z, 0, face < 0 ? PI : 0, 0, r > 0 ? 1 : w, r > 0 ? 1 : h, 1), c);
  }
}

// ============================================================ materials
let _M = null;
function MAT() {
  if (_M) return _M;
  const S = (o) => { const m = new THREE.MeshStandardMaterial(o); m.userData.shared = true; return m; };
  _M = {
    paint: S({ vertexColors: true, roughness: 0.4, metalness: 0.22 }),
    dark: S({ vertexColors: true, roughness: 0.78, metalness: 0.25 }),
    metal: S({ vertexColors: true, roughness: 0.28, metalness: 0.62 }),
    matte: S({ vertexColors: true, roughness: 0.92, metalness: 0.0 }),
    glass: S({ vertexColors: true, color: 0xffffff, roughness: 0.1, metalness: 0.55 }),
    iglass: S({ color: 0xa8c4d8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
    lensW: S({ color: 0xc9ccc8, roughness: 0.2, metalness: 0.35 }),
    lensR: S({ color: 0x5a1612, roughness: 0.25, metalness: 0.2 }),
    emit: new THREE.MeshBasicMaterial({ vertexColors: true }),
    foliage: S({ vertexColors: true, roughness: 0.88, metalness: 0.0 }),
    interior: S({ vertexColors: true, roughness: 0.75, metalness: 0.05 }),
  };
  _M.interior.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.38;');
  };
  _M.interior.customProgramCacheKey = () => 'interiorSelfLit';
  _M.emit.userData.shared = true;
  return _M;
}

// ============================================================ colors
const C = {
  under: '#2b2d31', bogie: '#2f3236', rubber: '#1d1e20', steel: '#62676d', glass: '#1b2733', glassCab: '#15202a',
  frame: '#16181b', chrome: '#d7dce2', gold: '#e0b54e', wall: '#b4b8bc', ceil: '#d3d6d8', floorI: '#4a4d52',
  dash: '#3b4046', dashTop: '#2c3035', seat: '#2f3f5f', roofGray: '#9ea4aa', coal: '#18181a',
};

// ============================================================ profile rings & lofts
// Cross-section profile in XY, closed CCW ring. Regions: under, body, stripe, accent, upper, roof, ...
function clampProf(p) {
  const hw = p.hw, yb = p.yb, yt = p.yt;
  const rb = Math.max(0.01, Math.min(p.rb ?? 0.1, hw * 0.4, (yt - yb) * 0.25));
  const rt = Math.max(0.02, Math.min(p.rt, hw * 0.97, (yt - yb - rb) * 0.95));
  return { hw, yb, yt, rb, rt, crown: p.crown || 0, ys0: yb + rb, ys1: Math.max(yb + rb + 0.001, yt - rt) };
}
function yToS(p, y) { const q = clampProf(p); return clamp((y - q.ys0) / (q.ys1 - q.ys0), 0, 1); }
function makeRing(p, bands, cuts) {
  const q = clampProf(p);
  const { hw, yb, yt, rb, rt, crown, ys0, ys1 } = q;
  const pts = [];
  const P = (x, y, seg, u, rin) => pts.push({ x, y, seg, u, rin });
  P(0, yb, 'bot', -3, null);
  P(hw - rb, yb, 'bot', -2, 'under');
  P(hw - rb + rb * Math.SQRT1_2, ys0 - rb * Math.SQRT1_2, 'brc', -1, 'under');
  const ss = [0, 0.035, 0.965, 1];
  for (const b of bands) ss.push(b[0], b[1]);
  for (const c of cuts) ss.push(c);
  const su = [...new Set(ss.map(v => Math.round(clamp(v, 0, 1) * 1e5) / 1e5))].sort((a, b) => a - b);
  const regAt = (s) => { for (const b of bands) if (s > b[0] && s < b[1]) return b[2]; return 'body'; };
  for (let i = 0; i < su.length; i++) P(hw, ys0 + (ys1 - ys0) * su[i], 'side', su[i], i === 0 ? 'under' : regAt((su[i - 1] + su[i]) / 2));
  for (let k = 1; k <= 6; k++) { const a = k * PI / 12; P(hw - rt + rt * Math.cos(a), ys1 + rt * Math.sin(a), 'trc', 1 + k / 6, k <= 3 ? 'upper' : 'roof'); }
  const rx = hw - rt;
  for (const f of [0.66, 0.33, 0]) P(rx * f, yt + crown * (1 - f * f), 'roof', 3 - f, 'roof');
  const R = [];
  for (let j = 0; j < pts.length; j++) {
    const p0 = pts[j], rin = p0.rin, rout = j < pts.length - 1 ? pts[j + 1].rin : null;
    if (rin === null) R.push({ ...p0, reg: rout });
    else if (rout === null || rout === rin) R.push({ ...p0, reg: rin });
    else { R.push({ ...p0, reg: rin }); R.push({ ...p0, reg: rout }); }
  }
  const ring = R.map(o => ({ x: o.x, y: o.y, reg: o.reg, seg: o.seg, u: o.u, side: o.x > 1e-6 ? 1 : 0 }));
  for (let j = R.length - 2; j >= 1; j--) { const o = R[j]; ring.push({ x: -o.x, y: o.y, reg: o.reg, seg: o.seg, u: o.u, side: -1 }); }
  return ring;
}
function findRange(ring, pred) {
  let a = -1, b = -1;
  for (let i = 0; i < ring.length; i++) if (pred(ring[i])) { if (a < 0) a = i; b = i; }
  return [a, b];
}
function ringAt(secs, z) {
  const K = secs.length;
  if (z <= secs[0].z) return secs[0].pts;
  if (z >= secs[K - 1].z) return secs[K - 1].pts;
  let k = 0;
  while (k < K - 2 && secs[k + 1].z <= z) k++;
  const a = secs[k], b = secs[k + 1];
  const dz = b.z - a.z;
  if (dz < 1e-7) return b.pts;
  const t = (z - a.z) / dz;
  return a.pts.map((p, i) => ({ ...p, x: lerp(p.x, b.pts[i].x, t), y: lerp(p.y, b.pts[i].y, t) }));
}
function ringHalfWidth(pts, y) {
  let best = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a.x < 0 || b.x < 0) continue;
    if ((a.y - y) * (b.y - y) <= 0 && Math.abs(b.y - a.y) > 1e-6) {
      const t = (y - a.y) / (b.y - a.y);
      best = Math.max(best, lerp(a.x, b.x, t));
    }
  }
  return best;
}
function ringTop(pts) { let m = -1e9; for (const p of pts) m = Math.max(m, p.y); return m; }
function smoothCoincident(g) {
  const pos = g.attributes.position.array, nor = g.attributes.normal.array;
  const map = new Map();
  const n = pos.length / 3;
  for (let i = 0; i < n; i++) {
    const k = Math.round(pos[i * 3] * 1e4) + ',' + Math.round(pos[i * 3 + 1] * 1e4) + ',' + Math.round(pos[i * 3 + 2] * 1e4);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  for (const list of map.values()) {
    if (list.length < 2) continue;
    const f = list[0];
    let sx = 0, sy = 0, sz = 0;
    const use = [];
    for (const i of list) {
      const d = nor[i * 3] * nor[f * 3] + nor[i * 3 + 1] * nor[f * 3 + 1] + nor[i * 3 + 2] * nor[f * 3 + 2];
      const zero = Math.abs(nor[i * 3]) + Math.abs(nor[i * 3 + 1]) + Math.abs(nor[i * 3 + 2]) < 1e-6;
      if (d > 0.3 || zero || i === f) { use.push(i); sx += nor[i * 3]; sy += nor[i * 3 + 1]; sz += nor[i * 3 + 2]; }
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    for (const i of use) { nor[i * 3] = sx / l; nor[i * 3 + 1] = sy / l; nor[i * 3 + 2] = sz / l; }
  }
}
// secs: [{z, pts, col(reg)->Color}] ascending z
function loftGeom(secs, o = {}) {
  const N = secs[0].pts.length, K = secs.length;
  const pos = new Float32Array(N * K * 3), cA = new Float32Array(N * K * 3);
  const white = new THREE.Color(1, 1, 1);
  for (let k = 0; k < K; k++) {
    const s = secs[k];
    for (let i = 0; i < N; i++) {
      const p = s.pts[i], j = (k * N + i) * 3;
      pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = s.z;
      const c = s.col ? s.col(p.reg) : white;
      cA[j] = c.r; cA[j + 1] = c.g; cA[j + 2] = c.b;
    }
  }
  const idx = [];
  const closed = !o.range;
  const e0 = o.range ? o.range[0] : 0, e1 = o.range ? o.range[1] - 1 : N - 1;
  for (let k = 0; k < K - 1; k++) {
    if (secs[k + 1].z - secs[k].z < 1e-7) continue;
    for (let e = e0; e <= e1; e++) {
      const i = e, i2 = closed ? (e + 1) % N : e + 1;
      if (o.skip && o.skip(i, k)) continue;
      const pa = secs[k].pts[i], pb = secs[k].pts[i2], qa = secs[k + 1].pts[i], qb = secs[k + 1].pts[i2];
      if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < 1e-6 && Math.hypot(qa.x - qb.x, qa.y - qb.y) < 1e-6) continue;
      const a = k * N + i, b = k * N + i2, c = (k + 1) * N + i, d = (k + 1) * N + i2;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cA, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  smoothCoincident(g);
  let out = g.toNonIndexed();
  g.dispose();
  if (o.offset) {
    const p = out.attributes.position.array, nn = out.attributes.normal.array;
    for (let i = 0; i < p.length; i++) p[i] += nn[i] * o.offset;
  }
  const parts = [out];
  if (o.capStart) parts.push(capGeom(secs[0].pts, secs[0].z, -1, o.capStart));
  if (o.capEnd) parts.push(capGeom(secs[K - 1].pts, secs[K - 1].z, 1, o.capEnd));
  if (parts.length > 1) { out = mergeGeoms(parts); for (const x of parts) x.dispose(); }
  if (o.invert) invertGeom(out);
  return out;
}
function capGeom(pts, z, face, color) {
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p.x; cy += p.y; }
  cx /= pts.length; cy /= pts.length;
  const N = pts.length, pos = new Float32Array(N * 9), nor = new Float32Array(N * 9), cA = new Float32Array(N * 9);
  const c = col(color);
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[(i + 1) % N];
    const tri = face < 0 ? [[cx, cy], [b.x, b.y], [a.x, a.y]] : [[cx, cy], [a.x, a.y], [b.x, b.y]];
    for (let v = 0; v < 3; v++) {
      const j = (i * 3 + v) * 3;
      pos[j] = tri[v][0]; pos[j + 1] = tri[v][1]; pos[j + 2] = z;
      nor[j] = 0; nor[j + 1] = 0; nor[j + 2] = face;
      cA[j] = c.r; cA[j + 1] = c.g; cA[j + 2] = c.b;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cA, 3));
  return g;
}
function patchGeom(secs, z0, z1, range, off, color) {
  if (range[0] < 0 || range[1] <= range[0]) return null;
  const zs = [z0];
  for (const s of secs) if (s.z > z0 + 1e-4 && s.z < z1 - 1e-4) zs.push(s.z);
  zs.push(z1);
  const uz = [...new Set(zs.map(v => Math.round(v * 1e5) / 1e5))].sort((a, b) => a - b);
  const c = col(color);
  const ps = uz.map(z => ({ z, pts: ringAt(secs, z), col: () => c }));
  if (ps.length < 2) return null;
  return loftGeom(ps, { range, offset: off });
}
// a shape cap (face +Z) from ring points with rectangular/round holes
function shapeCapGeom(pts, z, holes, face, color) {
  const s = new THREE.Shape();
  let last = null, first = true;
  for (const p of pts) {
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 1e-5) continue;
    if (first) { s.moveTo(p.x, p.y); first = false; } else s.lineTo(p.x, p.y);
    last = p;
  }
  for (const h of holes) {
    const hp = new THREE.Path();
    if (h.r) { for (let k = 0; k <= 28; k++) { const a = -k / 28 * PI * 2; const px = h.x + Math.cos(a) * h.r, py = h.y + Math.sin(a) * h.r; if (k === 0) hp.moveTo(px, py); else hp.lineTo(px, py); } }
    else {
      const r = h.rad || 0.05;
      hp.moveTo(h.x0 + r, h.y0); hp.lineTo(h.x1 - r, h.y0); hp.quadraticCurveTo(h.x1, h.y0, h.x1, h.y0 + r);
      hp.lineTo(h.x1, h.y1 - r); hp.quadraticCurveTo(h.x1, h.y1, h.x1 - r, h.y1);
      hp.lineTo(h.x0 + r, h.y1); hp.quadraticCurveTo(h.x0, h.y1, h.x0, h.y1 - r);
      hp.lineTo(h.x0, h.y0 + r); hp.quadraticCurveTo(h.x0, h.y0, h.x0 + r, h.y0);
    }
    s.holes.push(hp);
  }
  const g = new THREE.ShapeGeometry(s, 4);
  const out = prepGeom(g, mat4(0, 0, z, 0, face < 0 ? PI : 0, 0, face < 0 ? -1 : 1, 1, 1), color);
  g.dispose();
  return out;
}
// prism from a polygon in (z,y) extruded across x in [-hx, hx]
function prismZY(poly, hx) {
  const s = new THREE.Shape();
  s.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < poly.length; i++) s.lineTo(poly[i][0], poly[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: hx * 2, bevelEnabled: false });
  // shape x -> world z, shape y -> y, extrude z -> world x (offset)
  const m = new THREE.Matrix4().set(0, 0, 1, -hx, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  const out = prepGeom(g, m, null);
  g.dispose();
  return out;
}

// ============================================================ train type table
// d = distance from the cab end (tip) inward.  Profile: hw half width, yb bottom, yt top (before crown), rt/rb radii.
const TT = {
  metro: {
    L: 19, ext: 0, prof: { hw: 1.5, yb: 1.0, yt: 3.72, rt: 0.45, rb: 0.1, crown: 0.07 }, floor: 1.15,
    win: [1.95, 2.85], winW: 1.18, pillar: 0.32, doorN: 4, doorW: 1.3, doorH: 1.95, doorEnds: false,
    stripe: [1.80, 2.98], line: [1.50, 1.60], roof: C.roofGray,
    front: 'flat', nose: [[0, { hw: 1.43, yt: 3.57, rt: 0.42 }], [0.16, { hw: 1.485, yt: 3.68, rt: 0.44 }], [0.32, {}]],
    ws: { hx: 1.16, y0: 2.42, y1: 3.36 }, cabD: 2.3, cabWin: [2.35, 3.25], eye: { d: 1.1, y: 3.0, x: 0 },
    cabCars: 'ends', ac: 2, panto: 'odd', wheelR: 0.43, bogieIn: 2.5, wb: 2.1, gang: 'bellow', roofEq: 'ac',
  },
  railcar: {
    L: 20, ext: 0, prof: { hw: 1.45, yb: 1.0, yt: 3.82, rt: 0.62, rb: 0.1, crown: 0.1 }, floor: 1.2,
    win: [2.0, 2.9], winW: 1.1, pillar: 0.3, doorN: 2, doorW: 1.2, doorH: 1.95, doorEnds: true,
    stripe: [1.88, 3.02], line: [1.45, 1.6], roof: '#8f959b',
    front: 'flat', nose: [[0, { hw: 1.2, yt: 3.66, rt: 0.55 }], [0.28, { hw: 1.42, yt: 3.79, rt: 0.6 }], [0.42, {}]],
    ws: { hx: 0.98, y0: 2.42, y1: 3.36 }, cabD: 2.0, cabWin: [2.3, 3.25], eye: { d: 1.05, y: 3.05, x: 0 },
    cabCars: 'all', ac: 1, panto: 'none', wheelR: 0.43, bogieIn: 2.6, wb: 2.1, gang: 'none', roofEq: 'diesel',
  },
  tram: {
    L: 14, ext: 0, prof: { hw: 1.325, yb: 0.3, yt: 3.32, rt: 0.42, rb: 0.06, crown: 0.05 }, floor: 0.35,
    win: [1.15, 2.72], winW: 1.3, pillar: 0.22, doorN: 3, doorW: 1.3, doorH: 2.05, doorEnds: false,
    stripe: [0.95, 1.05], line: [0.45, 0.62], roof: '#a9aeb3',
    front: 'flat', nose: [[0, { hw: 0.9, yt: 3.05, rt: 0.4 }], [0.25, { hw: 1.1, yt: 3.2 }], [0.6, { hw: 1.27, yt: 3.29 }], [1.0, {}]],
    ws: { hx: 0.7, y0: 1.2, y1: 2.95 }, wrapWin: [1.15, 2.75], cabD: 1.9, cabWin: [1.15, 2.75], eye: { d: 1.0, y: 2.35, x: 0 },
    cabCars: 'ends', ac: 1, panto: 'tram', wheelR: 0.34, bogieIn: 2.4, wb: 1.8, gang: 'bellow', roofEq: 'tram',
  },
  emu: {
    L: 20, ext: 1.2, prof: { hw: 1.5, yb: 0.98, yt: 3.95, rt: 0.55, rb: 0.1, crown: 0.09 }, floor: 1.2,
    win: [2.05, 2.95], winW: 1.45, pillar: 0.35, doorN: 2, doorW: 1.2, doorH: 2.0, doorEnds: true,
    stripe: [1.9, 3.1], line: [1.48, 1.6], roof: '#a2a8ae',
    front: 'loft', nose: [[0, { hw: 1.22, yt: 1.8, rt: 0.55 }], [0.3, { hw: 1.36, yt: 2.12, rt: 0.6 }], [0.7, { hw: 1.44, yt: 2.38, rt: 0.62 }],
      [1.1, { hw: 1.48, yt: 2.58, rt: 0.62 }], [1.45, { hw: 1.5, yt: 2.85, rt: 0.62 }], [1.85, { yt: 3.3, rt: 0.62 }], [2.3, { yt: 3.7, rt: 0.6 }], [2.75, { yt: 3.9, rt: 0.56 }], [3.1, {}]],
    ws: { d0: 1.12, d1: 2.12, sW: 0.965 }, lamps: { d0: 0.08, d1: 0.66, h: [0.52, 1.1667], t: [0.22, 0.4] },
    cabD: 4.2, cabWin: [2.45, 3.3], cabWinD: [3.0, 3.9], eye: { d: 3.05, y: 3.12, x: 0 }, tip: 'accent',
    cabCars: 'ends', ac: 2, panto: 'odd', wheelR: 0.43, bogieIn: 2.6, wb: 2.2, gang: 'bellow', roofEq: 'ac',
  },
  highspeed: {
    L: 22, ext: 4.6, prof: { hw: 1.48, yb: 0.72, yt: 3.72, rt: 0.72, rb: 0.12, crown: 0.1 }, floor: 1.25,
    win: [2.1, 2.72], winW: 0.72, pillar: 0.4, doorN: 2, doorW: 0.95, doorH: 1.95, doorEnds: true,
    stripe: [1.75, 1.95], line: [1.6, 1.68], roof: null,
    front: 'loft', nose: [[0, { hw: 0.28, yt: 1.3, yb: 0.82, rt: 0.26, rb: 0.08 }], [0.5, { hw: 0.68, yt: 1.52, yb: 0.76, rt: 0.5 }], [1.2, { hw: 1.0, yt: 1.8, yb: 0.74, rt: 0.68 }],
      [2.0, { hw: 1.24, yt: 2.12, rt: 0.8 }], [2.8, { hw: 1.37, yt: 2.52, rt: 0.82 }], [3.5, { hw: 1.43, yt: 2.98, rt: 0.82 }], [4.2, { hw: 1.46, yt: 3.36, rt: 0.78 }],
      [5.2, { hw: 1.48, yt: 3.6, rt: 0.74 }], [6.5, { yt: 3.7 }], [8.0, {}]],
    ws: { d0: 2.55, d1: 4.18, sW: 0.965 }, lamps: { d0: 0.75, d1: 1.8, h: [0.55, 1.1667], t: [0.25, 0.42] },
    cabD: 6.0, cabWin: [2.3, 2.85], cabWinD: [4.9, 5.6], eye: { d: 4.75, y: 3.1, x: 0 }, tip: 'body',
    cabCars: 'ends', ac: 0, panto: 'hs', wheelR: 0.45, bogieIn: 2.6, wb: 2.5, gang: 'full', roofEq: 'smooth',
  },
  maglev: {
    L: 22, ext: 3.8, prof: { hw: 1.5, yb: 0.42, yt: 3.7, rt: 0.8, rb: 0.14, crown: 0.12 }, floor: 1.15,
    win: [2.0, 2.65], winW: 0.95, pillar: 0.45, doorN: 2, doorW: 1.0, doorH: 1.95, doorEnds: true,
    stripe: [1.15, 1.35], line: [0.95, 1.02], roof: null,
    front: 'loft', nose: [[0, { hw: 0.12, yt: 0.95, yb: 0.5, rt: 0.1, rb: 0.05 }], [0.6, { hw: 0.62, yt: 1.18, yb: 0.46, rt: 0.4 }], [1.4, { hw: 1.0, yt: 1.5, rt: 0.6 }],
      [2.3, { hw: 1.25, yt: 1.92, rt: 0.75 }], [3.1, { hw: 1.38, yt: 2.4, rt: 0.82 }], [3.8, { hw: 1.45, yt: 2.92, rt: 0.84 }], [4.5, { hw: 1.48, yt: 3.32, rt: 0.82 }],
      [5.5, { hw: 1.5, yt: 3.58, rt: 0.8 }], [7.0, {}]],
    ws: { d0: 2.9, d1: 4.32, sW: 0.965 }, lamps: { d0: 0.9, d1: 2.0, h: [0.5, 1.1667], t: [0.22, 0.38] },
    cabD: 6.2, cabWin: [2.2, 2.75], cabWinD: [5.0, 5.8], eye: { d: 4.85, y: 3.05, x: 0 }, tip: 'body',
    cabCars: 'ends', ac: 0, panto: 'none', wheelR: 0, bogieIn: 3, wb: 2, gang: 'full', roofEq: 'smooth', maglev: true,
  },
  diesel: {
    L: 20, ext: 0, prof: { hw: 1.45, yb: 1.0, yt: 3.95, rt: 0.55, rb: 0.1, crown: 0.09 }, floor: 1.2,
    win: [2.0, 2.9], winW: 1.4, pillar: 0.35, doorN: 2, doorW: 1.1, doorH: 1.95, doorEnds: true,
    stripe: [1.88, 3.02], line: [1.45, 1.58], roof: '#8e949a',
    cabCars: 'loco', ac: 2, panto: 'none', wheelR: 0.43, bogieIn: 2.6, wb: 2.2, gang: 'bellow', roofEq: 'ac',
    loco: {
      prof: { hw: 1.45, yb: 1.0, yt: 4.05, rt: 0.32, rb: 0.08, crown: 0.05 },
      nose: [[0, { hw: 1.3, yt: 2.42, rt: 0.3 }], [0.22, { hw: 1.42, yt: 2.58, rt: 0.32 }], [1.0, { hw: 1.45, yt: 2.72, rt: 0.3 }], [1.12, { yt: 2.95, rt: 0.28 }], [1.52, { yt: 3.9, rt: 0.3 }], [1.7, {}]],
      ws: { d0: 1.06, d1: 1.42, sW: 0.965 }, cabD: 3.3, cabWin: [2.55, 3.45], cabWinD: [2.1, 3.0], eye: { d: 2.55, y: 3.25, x: 0 },
      band: [1.55, 1.95], line: [2.02, 2.1],
    },
  },
  steam: {
    L: 20, ext: 0, prof: { hw: 1.42, yb: 1.0, yt: 3.6, rt: 0.3, rb: 0.1, crown: 0.26 }, floor: 1.2,
    win: [2.05, 2.85], winW: 0.9, pillar: 0.36, doorN: 2, doorW: 0.95, doorH: 1.95, doorEnds: true,
    stripe: [1.92, 2.98], line: [1.5, 1.58], roof: '#3b3e43',
    cabCars: 'loco', ac: 0, panto: 'none', wheelR: 0.45, bogieIn: 2.5, wb: 2.0, gang: 'bellow', roofEq: 'vents', classic: true,
  },
  retro: {
    L: 20, ext: 0, prof: { hw: 1.42, yb: 1.0, yt: 3.62, rt: 0.32, rb: 0.1, crown: 0.2 }, floor: 1.2,
    win: [2.02, 2.86], winW: 0.95, pillar: 0.34, doorN: 2, doorW: 0.95, doorH: 1.95, doorEnds: true,
    stripe: [1.9, 2.98], line: [1.55, 1.62], roof: '#2e3135',
    cabCars: 'loco', ac: 0, panto: 'none', wheelR: 0.45, bogieIn: 2.5, wb: 2.0, gang: 'bellow', roofEq: 'clerestory', classic: true,
    loco: {
      prof: { hw: 1.48, yb: 0.62, yt: 4.0, rt: 0.7, rb: 0.25, crown: 0.14 },
      nose: [[0, { hw: 0.55, yt: 1.55, yb: 0.72, rt: 0.45, rb: 0.2 }], [0.5, { hw: 1.0, yt: 1.92, yb: 0.64, rt: 0.75 }], [1.2, { hw: 1.3, yt: 2.3, rt: 0.9 }],
        [2.0, { hw: 1.44, yt: 2.62, rt: 0.9 }], [2.55, { hw: 1.48, yt: 2.8, rt: 0.9 }], [3.0, { yt: 3.35, rt: 0.85 }], [3.45, { yt: 3.82, rt: 0.76 }], [3.9, {}]],
      ws: { d0: 2.42, d1: 3.15, sW: 0.965 }, cabD: 5.0, cabWin: [2.5, 3.2], cabWinD: [4.0, 4.7], eye: { d: 3.88, y: 3.15, x: 0 },
    },
  },
};
export const TRAIN_TYPES = Object.keys(TT);

// ============================================================ shared wheel geometry
const WHEEL_CACHE = {};
function wheelsetGeom(r, style = 'disc') {
  const key = r.toFixed(3) + style;
  if (WHEEL_CACHE[key]) return WHEEL_CACHE[key];
  const B = new Builder();
  const gx = 0.7175 + 0.035;
  for (const sx of [-1, 1]) {
    B.cylX('w', sx * gx, 0, 0, r, 0.13, C.steel, 14);
    B.cylX('w', sx * (gx - 0.075), 0, 0, r + 0.035, 0.025, '#4b5055', 14);
    B.cylX('w', sx * (gx + 0.074), 0, 0, 0.11, 0.03, '#7b8086', 6);
    // two marks so rotation is visible
    for (let k = 0; k < 2; k++) { const a = k * PI; B.box('w', sx * (gx + 0.068), Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 0.02, 0.07, 0.07, '#8c9197'); }
  }
  B.cylX('w', 0, 0, 0, 0.075, 1.75, '#55595e', 6);
  const g = B.geom('w');
  g.userData.shared = true;
  WHEEL_CACHE[key] = g;
  return g;
}
// steam driving wheel with spokes, crank bosses (right phase 0 at +y, left phase +90deg at +z)
function steamDriverGeom(r, rc, centerColor) {
  const B = new Builder();
  const gx = 0.7175 + 0.035;
  for (const sx of [-1, 1]) {
    B.cylX('w', sx * gx, 0, 0, r, 0.13, C.steel, 20);
    B.cylX('w', sx * (gx - 0.075), 0, 0, r + 0.035, 0.025, '#4b5055', 20);
    B.cylX('w', sx * (gx + 0.06), 0, 0, 0.17, 0.08, centerColor, 10);
    B.cylX('w', sx * (gx - 0.01), 0, 0, r * 0.86, 0.04, shade(centerColor, 0.5), 20);
    for (let k = 0; k < 10; k++) {
      const a = k * PI / 5;
      B.box('w', sx * (gx + 0.03), Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0.06, r * 0.82, 0.07, shade(centerColor, 0.9), a, 0, 0);
    }
    // counterweight opposite to crank
    const ph = sx > 0 ? 0 : PI / 2;
    B.box('w', sx * (gx + 0.045), -Math.cos(ph) * r * 0.55, -Math.sin(ph) * r * 0.55, 0.07, r * 0.5, r * 0.5, shade(centerColor, 0.8), -ph, 0, 0);
    // crank boss + pin
    B.cylX('w', sx * (gx + 0.11), Math.cos(ph) * rc, Math.sin(ph) * rc, 0.11, 0.06, '#7d8288', 10);
    B.cylX('w', sx * (gx + 0.2), Math.cos(ph) * rc, Math.sin(ph) * rc, 0.05, 0.2, '#9aa0a6', 8);
  }
  B.cylX('w', 0, 0, 0, 0.11, 1.75, '#55595e', 8);
  return B.geom('w');
}
function addBogie(B, z, r, wb, axles, style, ctx) {
  const yc = r + 0.06;
  const half = wb * (axles - 1) / 2;
  const len = wb * (axles - 1) + 1.3;
  for (const sx of [-1, 1]) {
    B.box('dark', sx * 1.0, yc + 0.02, z, 0.16, 0.3, len, C.bogie);
    B.box('dark', sx * 1.0, yc - 0.12, z, 0.12, 0.12, len * 0.55, C.bogie);
    for (let a = 0; a < axles; a++) {
      const za = z - half + a * wb;
      B.box('dark', sx * 1.0, r, za, 0.22, 0.24, 0.32, '#3a3d41');
      B.cylY('dark', sx * 1.0, r + 0.27, za - 0.22, 0.09, 0.22, '#55595e', 8);
      B.cylY('dark', sx * 1.0, r + 0.27, za + 0.22, 0.09, 0.22, '#55595e', 8);
    }
    B.cylY('dark', sx * 1.08, yc + 0.32, z, 0.12, 0.22, '#25272a', 8);
    if (style !== 'loco') B.box('dark', sx * 1.08, yc + 0.18, z + 0.5, 0.05, 0.4, 0.05, '#8a8f95', 0.4, 0, 0);
  }
  B.box('dark', 0, yc + 0.06, z, 1.9, 0.22, 0.5, C.bogie);
  B.box('dark', 0, yc + 0.24, z, 2.2, 0.14, 0.32, '#36393d');
  if (ctx) for (let a = 0; a < axles; a++) ctx.wheels.push({ z: z - half + a * wb, r });
}

// ============================================================ build context
function makeCtx(spec, type) {
  const T = TT[type];
  const body = col(spec.body || '#e8eaec'), stripe = col(spec.stripe || '#1f5fae'), accent = col(spec.accent || '#d33a2c');
  const grade = clamp(spec.grade | 0, 0, 5);
  const glow = !!spec.glow;
  const roof = T.roof ? col(T.roof) : body.clone();
  const trim = grade >= 4 ? col(C.gold) : col(C.chrome);
  const map = {
    under: col(C.under), body, upper: body, roof, stripe, accent, line: accent, line2: grade >= 2 ? (grade >= 4 ? col(C.gold) : accent) : body,
    dark: col(C.frame), glass: col(C.glassCab), floor: col(C.floorI), wall: col(C.wall), ceil: col(C.ceil),
  };
  const liv = (reg) => map[reg] || body;
  const own = new Set(), ownMats = [];
  const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); ownMats.push(m); return m; };
  const headMat = mk({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 2.4, roughness: 0.2 });
  const tailMat = mk({ color: 0x7a1010, emissive: 0xff1a0a, emissiveIntensity: 2.2, roughness: 0.3 });
  const gcol = glow ? accent.clone().lerp(new THREE.Color(1, 1, 1), 0.25) : accent.clone();
  const glowMat = mk({ color: gcol, emissive: gcol, emissiveIntensity: glow ? 1.8 : 0.7, roughness: 0.4 });
  const ctx = { T, type, grade, glow, body, stripe, accent, roof, trim, map, liv, own, ownMats, headMat, tailMat, glowMat, wheels: [] };
  return ctx;
}
function regFn(ctx, over) {
  return (reg) => (over && over[reg]) ? over[reg] : ctx.liv(reg);
}

// make meshes from a builder into a group
function emitMeshes(B, parent, ctx, lampMats, staticEnds) {
  const Mt = MAT();
  // lamps that never change (inner cab ends) are merged into the static meshes
  for (const e of staticEnds || []) { B.moveTo('h' + e, 'metal', '#cfd3d0'); B.moveTo('t' + e, 'paint', '#4e1512'); }
  const specs = [
    ['paint', Mt.paint, true, true, 'ext'], ['dark', Mt.dark, true, false, 'ext'], ['metal', Mt.metal, true, false, 'ext'],
    ['matte', Mt.matte, true, true, 'ext'], ['glass', Mt.glass, false, false, 'ext'], ['emitX', Mt.emit, false, false, 'ext'],
    ['glow', ctx.glowMat, false, false, 'ext'],
    ['int', Mt.interior, false, false, 'int'], ['idark', Mt.interior, false, false, 'int'], ['emitI', Mt.emit, false, false, 'int'],
    ['iglass', Mt.iglass, false, false, 'iglass'],
    ['doorM', Mt.paint, true, false, 'ext'], ['doorP', Mt.paint, true, false, 'ext'],
    ['hF', null, false, false, 'ext'], ['tF', null, false, false, 'ext'], ['hR', null, false, false, 'ext'], ['tR', null, false, false, 'ext'],
  ];
  const out = {};
  for (const [key, mat, cast, recv, kind] of specs) {
    const g = B.geom(key);
    if (!g) continue;
    ctx.own.add(g);
    const m = new THREE.Mesh(g, mat || (lampMats && lampMats[key]) || Mt.lensW);
    m.castShadow = cast; m.receiveShadow = recv;
    m.userData.kind = kind; m.userData.part = key;
    if (key === 'doorM') m.userData.door = -1;
    if (key === 'doorP') m.userData.door = 1;
    if (key[0] === 'h' || key[0] === 't') { if (key.length === 2) m.userData.lamp = key; }
    m.name = key;
    parent.add(m);
    out[key] = m;
  }
  return out;
}
function addWheelMeshes(parent, ctx, list, style) {
  for (const w of list) {
    const g = wheelsetGeom(w.r, style);
    const m = new THREE.Mesh(g, MAT().dark);
    m.position.set(0, w.r, w.z);
    m.userData.wheelR = w.r; m.userData.kind = 'ext';
    m.castShadow = false;
    parent.add(m);
  }
}

// ============================================================ pantograph
const PANTO_CACHE = {};
function pantoGeoms() {
  if (PANTO_CACHE.g) return PANTO_CACHE.g;
  const L = 1.1;
  const mk = (fn) => { const B = new Builder(); fn(B); const g = B.geom('m'); g.userData.shared = true; return g; };
  const lower = mk(B => { B.box('m', 0.28, 0, -L / 2, 0.05, 0.05, L, '#3c4045'); B.box('m', -0.28, 0, -L / 2, 0.05, 0.05, L, '#3c4045'); B.box('m', 0, 0, -0.05, 0.6, 0.05, 0.05, '#3c4045'); B.cylZ('m', 0, -0.06, -L * 0.45, 0.03, L * 0.8, '#7c8288', 6); });
  const upper = mk(B => { B.box('m', 0, 0, L / 2, 0.04, 0.04, L, '#4a4f55'); B.box('m', 0.12, 0, L * 0.45, 0.025, 0.025, L * 0.9, '#4a4f55', 0, 0.1, 0); B.box('m', -0.12, 0, L * 0.45, 0.025, 0.025, L * 0.9, '#4a4f55', 0, -0.1, 0); });
  const head = mk(B => {
    B.box('m', 0, 0.05, 0, 1.5, 0.05, 0.08, '#2d3034'); B.box('m', 0, 0.05, 0.28, 1.5, 0.05, 0.08, '#2d3034');
    B.box('m', 0.78, 0.0, 0.14, 0.06, 0.05, 0.36, '#2d3034', 0, 0, 0.5); B.box('m', -0.78, 0.0, 0.14, 0.06, 0.05, 0.36, '#2d3034', 0, 0, -0.5);
    B.box('m', 0, -0.03, 0.14, 0.05, 0.08, 0.3, '#4a4f55');
  });
  PANTO_CACHE.g = { lower, upper, head, L };
  return PANTO_CACHE.g;
}
function addPantograph(parent, B, ctx, z, yRoof, fairing) {
  const P = pantoGeoms();
  // static base on the paint/dark builders
  for (const sx of [-0.45, 0.45]) for (const dz of [-0.55, 0.55]) {
    B.cylY('dark', sx, yRoof + 0.12, z + dz, 0.07, 0.24, '#c9c2b2', 8);
  }
  B.box('dark', 0, yRoof + 0.26, z, 1.1, 0.06, 1.4, '#3a3e42');
  if (fairing) B.box('paint', 0, yRoof + 0.06, z, 2.2, 0.14, 3.2, ctx.body);
  const g = new THREE.Group();
  g.position.set(0, yRoof + 0.3, z);
  g.userData.panto = true;
  const lp = new THREE.Group(); lp.name = 'pLower'; lp.position.set(0, 0, P.L * 0.55);
  const lm = new THREE.Mesh(P.lower, MAT().metal); lm.castShadow = true; lp.add(lm);
  const kn = new THREE.Group(); kn.name = 'pKnee'; kn.position.set(0, 0, -P.L); lp.add(kn);
  const um = new THREE.Mesh(P.upper, MAT().metal); um.castShadow = true; kn.add(um);
  const hd = new THREE.Group(); hd.name = 'pHead'; hd.position.set(0, 0, P.L); kn.add(hd);
  const hm = new THREE.Mesh(P.head, MAT().metal); hm.position.set(0, 0, -0.14); hm.castShadow = true; hd.add(hm);
  g.add(lp);
  for (const m of [lm, um, hm]) m.userData.kind = 'ext';
  parent.add(g);
  setPantoGroup(g, 0);
  return g;
}
function setPantoGroup(g, up) {
  const a = lerp(0.07, 0.5, clamp(up, 0, 1));
  const lp = g.getObjectByName('pLower'), kn = g.getObjectByName('pKnee'), hd = g.getObjectByName('pHead');
  if (!lp) return;
  lp.rotation.x = a; kn.rotation.x = -2 * a; hd.rotation.x = a;
}

// ============================================================ car body sections
// build raw param sections for a car with optional cab at front (-Z) and/or rear (+Z)
function carSections(L, prof, nose, ext, front, rear) {
  const raw = [];
  const P = (o) => ({ ...prof, ...o });
  const zf = -L / 2 - ext, zr = L / 2 + ext;
  if (front) for (const [d, o] of nose) raw.push({ z: zf + d, p: P(o), d, end: -1 });
  else raw.push({ z: -L / 2, p: P({}), d: 0, end: 0 });
  if (rear) for (let i = nose.length - 1; i >= 0; i--) { const [d, o] = nose[i]; raw.push({ z: zr - d, p: P(o), d, end: 1 }); }
  else raw.push({ z: L / 2, p: P({}), d: 0, end: 0 });
  raw.sort((a, b) => a.z - b.z);
  return raw;
}
function ringsFromRaw(raw, bands, cuts, colFn, extraZ = [], inset = 0) {
  const base = raw.map(r => {
    const p = inset ? { hw: r.p.hw - inset, yb: r.p.yb + inset, yt: r.p.yt - inset, rt: Math.max(0.04, r.p.rt - inset * 0.6), rb: r.p.rb, crown: (r.p.crown || 0) * 0.8 } : r.p;
    return { z: r.z, pts: makeRing(p, bands, cuts), col: colFn ? colFn(r) : null, src: r };
  });
  if (!extraZ.length) return base;
  const zs = new Set(base.map(b => b.z));
  const out = base.slice();
  for (const z of extraZ) {
    if ([...zs].some(v => Math.abs(v - z) < 1e-5)) continue;
    let k = 0; while (k < base.length - 2 && base[k + 1].z <= z) k++;
    out.push({ z, pts: ringAt(base, z), col: base[k].col, src: base[k].src });
    zs.add(z);
  }
  out.sort((a, b) => a.z - b.z);
  return out;
}

// livery bands for a profile
function liveryBands(T, prof, ctx, extra = {}) {
  const b = [];
  if (T.stripe) b.push([yToS(prof, T.stripe[0]), yToS(prof, T.stripe[1]), 'stripe']);
  if (T.line) b.push([yToS(prof, T.line[0]), yToS(prof, T.line[1]), 'line']);
  if (ctx.grade >= 2 && T.stripe) { const y = T.stripe[1] + 0.12; b.push([yToS(prof, y), yToS(prof, y + 0.05), 'line2']); }
  if (extra.bands) b.push(...extra.bands);
  b.sort((a, c) => a[0] - c[0]);
  // remove overlaps
  const out = [];
  for (const x of b) { if (out.length && x[0] < out[out.length - 1][1]) x[0] = out[out.length - 1][1]; if (x[1] > x[0] + 1e-4) out.push(x); }
  return out;
}

// ============================================================ passenger-side features (windows, doors, trims)
function doorLayout(T, z0, z1) {
  const n = T.doorN, w = T.doorW;
  const zs = [];
  if (T.doorEnds) {
    if (n >= 1) zs.push(z0 + 1.35 + w / 2 - 0.3);
    if (n >= 2) zs.push(z1 - 1.35 - w / 2 + 0.3);
  } else {
    const len = z1 - z0;
    for (let j = 0; j < n; j++) zs.push(z0 + (j + 0.5) * len / n);
  }
  return zs;
}
function windowSpans(z0, z1, doors, doorW, margin = 0.45) {
  const cuts = doors.map(z => [z - doorW / 2 - margin, z + doorW / 2 + margin]).sort((a, b) => a[0] - b[0]);
  const spans = [];
  let s = z0;
  for (const c of cuts) { if (c[0] > s) spans.push([s, c[0]]); s = Math.max(s, c[1]); }
  if (z1 > s) spans.push([s, z1]);
  return spans;
}
function addPassengerSide(B, ctx, T, prof, z0, z1, opts = {}) {
  const q = clampProf(prof);
  const hw = q.hw;
  const doors = opts.noDoors ? [] : doorLayout(T, z0, z1);
  const spans = windowSpans(z0 + 0.5, z1 - 0.5, doors, T.doorW);
  const [wy0, wy1] = T.win;
  const wh = wy1 - wy0, wc = (wy0 + wy1) / 2;
  const fr = col(C.frame);
  const glassC = col(C.glass);
  const trims = [];
  for (const [a, b] of spans) {
    const len = b - a;
    if (len < T.winW * 0.8) continue;
    const n = Math.max(1, Math.floor((len + T.pillar) / (T.winW + T.pillar)));
    const tot = n * T.winW + (n - 1) * T.pillar;
    const st = (a + b) / 2 - tot / 2;
    for (let i = 0; i < n; i++) {
      const zc = st + T.winW / 2 + i * (T.winW + T.pillar);
      for (const sx of [-1, 1]) {
        B.decalX('paint', sx, sx * (hw + 0.004), wc, zc, T.winW + 0.08, wh + 0.08, ctx.grade >= 3 ? col(C.chrome) : fr, 0.1);
        B.decalX('glass', sx, sx * (hw + 0.008), wc, zc, T.winW, wh, glassC, 0.08);
      }
    }
    trims.push([st - 0.15, st + tot + 0.15]);
  }
  // trims & glow strips along spans
  for (const [a, b] of trims) {
    const len = b - a, zc = (a + b) / 2;
    for (const sx of [-1, 1]) {
      if (ctx.grade >= 1) {
        B.box('metal', sx * (hw + 0.012), wy1 + 0.1, zc, 0.02, 0.035, len, ctx.trim);
        B.box('metal', sx * (hw + 0.012), wy0 - 0.1, zc, 0.02, 0.035, len, ctx.trim);
      }
      if (ctx.glow) B.box('glow', sx * (hw + 0.014), wy0 - 0.2, zc, 0.02, 0.05, len, '#ffffff');
    }
  }
  // doors
  const dH = T.doorH, dW = T.doorW, dy = T.floor + dH / 2;
  for (const zc of doors) {
    for (const sx of [-1, 1]) {
      B.decalX('paint', sx, sx * (hw + 0.006), dy, zc, dW + 0.02, dH + 0.02, '#141619');
      B.box('dark', sx * (hw + 0.03), T.floor - 0.04, zc, 0.1, 0.04, dW + 0.1, '#8c9196');
      for (const lf of [-1, 1]) {
        const key = lf < 0 ? 'doorM' : 'doorP';
        const lz = zc + lf * dW / 4;
        B.box(key, sx * (hw + 0.026), dy, lz, 0.035, dH, dW / 2 - 0.01, ctx.accent);
        B.add(key, roundRectGeom(dW / 2 - 0.2, dH * 0.42, 0.06), mat4(sx * (hw + 0.045), dy + dH * 0.18, lz, 0, sx > 0 ? PI / 2 : -PI / 2, 0), C.glass);
        B.box(key, sx * (hw + 0.046), dy, zc + lf * 0.012, 0.01, dH, 0.02, '#222');
      }
    }
  }
  // low skirt line & grade decor
  if (ctx.grade >= 3) for (const sx of [-1, 1]) B.box('metal', sx * (hw + 0.008), q.yb + 0.16, (z0 + z1) / 2, 0.015, 0.04, z1 - z0 - 0.4, ctx.trim);
  if (ctx.grade >= 5) {
    for (const sx of [-1, 1]) {
      const a = PI / 4, x = q.hw - q.rt + q.rt * Math.cos(a), y = q.ys1 + q.rt * Math.sin(a);
      B.box('glow', sx * (x + 0.02), y + 0.02, (z0 + z1) / 2, 0.03, 0.03, z1 - z0 - 0.6, '#ffffff', 0, 0, sx * a);
      B.box('glow', sx * (hw + 0.01), q.yb + 0.08, (z0 + z1) / 2, 0.02, 0.025, z1 - z0 - 0.6, '#ffffff');
    }
  }
  return { doors, spans: trims };
}

// ============================================================ under-floor, roof, ends
function addUnderfloor(B, ctx, T, z0, z1, yb, seed) {
  const R = rng(seed);
  let z = z0;
  while (z < z1 - 0.8) {
    const len = 0.8 + R() * 1.8;
    if (z + len > z1) break;
    const w = 0.9 + R() * 1.4, h = 0.35 + R() * 0.3;
    const xs = R() < 0.5 ? -1 : 1;
    B.box('dark', xs * (0.25 + R() * 0.2), yb - h / 2, z + len / 2, w, h, len, R() < 0.3 ? '#3d4045' : C.under);
    z += len + 0.2 + R() * 0.6;
  }
}
function addRoof(B, ctx, T, prof, z0, z1, kind, seed) {
  const q = clampProf(prof);
  const yr = q.yt + q.crown;
  const len = z1 - z0, zc = (z0 + z1) / 2;
  if (kind === 'ac' || kind === 'tram') {
    const n = kind === 'tram' ? 1 : (T.ac || 1);
    for (let i = 0; i < n; i++) {
      const z = n === 1 ? zc + (kind === 'tram' ? -2.5 : 0) : z0 + len * (i + 0.5) / n;
      B.box('paint', 0, yr + 0.12, z, 2.0, 0.3, 2.6, ctx.roof);
      B.box('paint', 0, yr + 0.29, z, 1.7, 0.06, 2.3, shade(ctx.roof, 0.92));
      B.cylY('dark', -0.45, yr + 0.33, z, 0.32, 0.03, '#2a2c2f', 16);
      B.cylY('dark', 0.45, yr + 0.33, z, 0.32, 0.03, '#2a2c2f', 16);
    }
  } else if (kind === 'diesel') {
    B.box('paint', 0, yr + 0.1, zc + 3, 1.6, 0.24, 2.0, ctx.roof);
    B.cylY('dark', 0.45, yr + 0.35, zc - 2.5, 0.09, 0.5, '#2a2a2a', 8);
    B.box('dark', 0, yr + 0.05, zc - 2.5, 1.2, 0.12, 1.2, '#4a4d52');
  } else if (kind === 'vents') {
    for (let z = z0 + 1.5; z < z1 - 1; z += 2.4) B.cylY('dark', 0, yr + 0.06, z, 0.12, 0.14, '#2a2c2f', 8);
  } else if (kind === 'clerestory') {
    const cl = len - 2.6;
    B.box('paint', 0, yr + 0.05, zc, 1.3, 0.34, cl, ctx.roof);
    B.box('paint', 0, yr + 0.25, zc, 1.55, 0.06, cl + 0.2, shade(ctx.roof, 1.15));
    const n = Math.floor(cl / 0.9);
    for (let i = 0; i < n; i++) for (const sx of [-1, 1]) B.decalX('glass', sx, sx * 0.656, yr + 0.08, zc - cl / 2 + 0.45 + i * 0.9, 0.55, 0.16, C.glass);
    for (const sx of [-1, 1]) B.box('metal', sx * 0.66, yr + 0.2, zc, 0.02, 0.025, cl, ctx.grade >= 4 ? C.gold : '#b89b5c');
  } else if (kind === 'smooth') {
    B.box('paint', 0, yr + 0.02, zc, 1.2, 0.05, len * 0.6, shade(ctx.body, 0.96));
  }
}
function addGangway(B, ctx, z, face, prof, kind) {
  // face: -1 front end at z (bellow extends toward -Z), +1 rear
  const d = 0.31;
  const zc = z + face * d / 2;
  if (kind === 'full') {
    B.box('dark', 0, (prof.yb + prof.yt) / 2 + 0.1, zc, prof.hw * 2 - 0.25, prof.yt - prof.yb - 0.35, d, C.rubber);
  } else if (kind === 'bellow') {
    for (let i = 0; i < 3; i++) B.box('dark', 0, prof.yb + 1.35, z + face * (0.06 + i * 0.1), i % 2 ? 1.25 : 1.35, 2.35, 0.08, i % 2 ? '#26282b' : C.rubber);
  }
  B.box('dark', 0, 0.95, z + face * 0.2, 0.3, 0.26, 0.42, '#3a3d41');
}

// ============================================================ cab end features
function addFlatFront(B, ctx, T, raw, end, lamp) {
  // end -1: front at zf (face -Z); +1 rear at zr (face +Z)
  const zEnd = end < 0 ? raw[0].z : raw[raw.length - 1].z;
  const p0 = end < 0 ? raw[0].p : raw[raw.length - 1].p;
  const f = end, zs = zEnd + f * 0.004;
  const ws = T.ws;
  const wc = (ws.y0 + ws.y1) / 2, wh = ws.y1 - ws.y0;
  // black frame + windshield (front cap)
  B.decalZ('paint', f, 0, wc - 0.05, zs, ws.hx * 2 + 0.22, wh + 0.32, C.frame, 0.16);
  B.decalZ('glass', f, 0, wc, zs + f * 0.003, ws.hx * 2, wh, C.glassCab, 0.12);
  // accent front panel below windshield
  const py1 = ws.y0 - 0.2, py0 = Math.max(p0.yb + 0.2, T.floor - 0.1);
  if (py1 > py0 + 0.2) B.decalZ('paint', f, 0, (py0 + py1) / 2, zs, p0.hw * 2 - 0.35, py1 - py0, ctx.accent, 0.12);
  // destination display (outside only, it is a decal facing out)
  B.decalZ('emitX', f, 0, ws.y1 - 0.11, zs + f * 0.006, Math.min(1.4, ws.hx * 1.3), 0.15, '#ff9a2a');
  // lamps
  const ly = T.type === 'tram' ? 1.0 : ws.y0 - 0.45;
  const lx = Math.min(p0.hw - 0.35, ws.hx - 0.05);
  for (const sx of [-1, 1]) {
    B.box('dark', sx * lx, ly, zEnd + f * 0.03, 0.42, 0.24, 0.06, C.frame);
    B.add(end < 0 ? 'hF' : 'hR', roundRectGeom(0.26, 0.14, 0.06), mat4(sx * (lx + 0.04), ly, zEnd + f * 0.065, 0, f < 0 ? PI : 0, 0), '#ffffff');
    B.add(end < 0 ? 'tF' : 'tR', roundRectGeom(0.1, 0.1, 0.04), mat4(sx * (lx - 0.13), ly, zEnd + f * 0.065, 0, f < 0 ? PI : 0, 0), '#ffffff');
  }
  if (ctx.grade >= 4) B.add('metal', prim('box'), mat4(0, py1 - 0.12, zEnd + f * 0.01, 0, 0, PI / 4, 0.16, 0.16, 0.02), ctx.trim);
  if (ctx.grade >= 2) B.box('metal', 0, ws.y0 - 0.16, zEnd + f * 0.01, ws.hx * 2, 0.03, 0.02, ctx.trim);
  // anticlimber, coupler, skirt
  B.box('dark', 0, p0.yb + 0.05, zEnd + f * 0.06, p0.hw * 2 - 0.3, 0.14, 0.14, '#3b3e42');
  B.box('dark', 0, Math.max(0.45, p0.yb - 0.25), zEnd + f * 0.2, 0.3, 0.22, 0.45, '#2e3034');
  if (T.type !== 'tram') B.box('dark', 0, p0.yb - 0.25, zEnd - f * 0.25, p0.hw * 2 - 0.6, 0.5, 0.06, '#26282b');
  // wrap side windows on the nose (tram, railcar)
  if (T.wrapWin) {
    // handled via patches in buildCabCar
  }
}
function addLoftLamps(B, ctx, T, secs, ringRef, end, zTip) {
  const lp = T.lamps;
  if (!lp) return;
  const za = end < 0 ? zTip + lp.d0 : zTip - lp.d1, zb = end < 0 ? zTip + lp.d1 : zTip - lp.d0;
  const inU = (p, sd, a, b) => p.side === sd && (p.seg === 'side' || p.seg === 'trc') && p.u >= a - 1e-5 && p.u <= b + 1e-5;
  for (const sd of [1, -1]) {
    const g2 = patchGeom(secs, za - 0.06, zb + 0.06, findRange(ringRef, p => inU(p, sd, lp.t[0] - 0.07, lp.h[1] + 0.17)), 0.006, C.frame);
    if (g2) { B.add('paint', g2, null); g2.dispose(); }
    for (const [kind, uu] of [['h', lp.h], ['t', lp.t]]) {
      const r = findRange(ringRef, p => inU(p, sd, uu[0], uu[1]));
      const zz0 = kind === 'h' ? za : za + (zb - za) * (end < 0 ? 0.0 : 0.45), zz1 = kind === 'h' ? zb : za + (zb - za) * (end < 0 ? 0.55 : 1.0);
      const g = patchGeom(secs, zz0, zz1, r, 0.012, '#ffffff');
      if (g) { B.add(kind + (end < 0 ? 'F' : 'R'), g, null); g.dispose(); }
    }
  }
}

// ============================================================ cab interior
function addInterior(B, ctx, T, cab, rawIn, bands, cuts, sec) {
  // cab: {zA, zBack, ws (lofted range) or hole (flat), sideWin, eye, flat}
  const extraZ = [cab.zA, cab.zBack];
  if (cab.wsZ) extraZ.push(cab.wsZ[0], cab.wsZ[1]);
  if (cab.swZ) extraZ.push(cab.swZ[0], cab.swZ[1]);
  const colFn = () => (reg) => {
    if (reg === 'under') return ctx.map.floor;
    if (reg === 'upper' || reg === 'roof') return ctx.map.ceil;
    return ctx.map.wall;
  };
  const all = ringsFromRaw(rawIn, bands, cuts, colFn, extraZ, 0.07);
  const secs = all.filter(s => s.z >= cab.zA - 1e-5 && s.z <= cab.zBack + 1e-5);
  const ring = secs[0].pts;
  const excl = [];
  if (cab.wsZ) excl.push({ r: findRange(ring, p => p.seg !== 'bot' && p.seg !== 'brc' && p.u >= cab.sW), z0: cab.wsZ[0], z1: cab.wsZ[1] });
  if (cab.swZ) for (const sd of [1, -1]) excl.push({ r: findRange(ring, p => p.side === sd && p.seg === 'side' && p.u >= cab.swS[0] - 1e-5 && p.u <= cab.swS[1] + 1e-5), z0: cab.swZ[0], z1: cab.swZ[1] });
  const pillar = new Set();
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1];
    if (a.seg === 'trc' && b.seg === 'trc' && Math.max(a.u, b.u) > 1.99 && Math.min(a.u, b.u) > 1.8) pillar.add(i);
  }
  const skip = (i, k) => {
    for (let j = 0; j < excl.length; j++) {
      const e = excl[j];
      if (i >= e.r[0] && i < e.r[1] && secs[k].z >= e.z0 - 1e-5 && secs[k + 1].z <= e.z1 + 1e-5) return !(j === 0 && cab.wsZ && pillar.has(i));
    }
    return false;
  };
  const g = loftGeom(secs, { skip, capStart: cab.flat ? null : C.dash, capEnd: '#aeb1b4', invert: true });
  B.add('int', g, null); g.dispose();
  // inner windshield glass
  if (cab.wsZ) {
    const gg = patchGeom(secs, cab.wsZ[0], cab.wsZ[1], excl[0].r, 0.0, '#ffffff');
    if (gg) { B.add('iglass', gg, null); gg.dispose(); }
  }
  if (cab.flat) {
    const pts = ringAt(secs, cab.zA);
    const h = cab.hole;
    const cg = shapeCapGeom(pts, cab.zA, [h], 1, C.wall);
    B.add('int', cg, null); cg.dispose();
    B.decalZ('iglass', 1, 0, (h.y0 + h.y1) / 2, cab.zA + 0.004, h.x1 - h.x0, h.y1 - h.y0, '#ffffff');
  }
  // floor
  const eye = cab.eye;
  const fy = eye.y - 1.25;
  const fw = Math.max(0.6, ringHalfWidth(ringAt(secs, (cab.zA + cab.zBack) / 2), fy + 0.02) - 0.03);
  B.box('idark', 0, fy - 0.03, (cab.zA + cab.zBack) / 2, fw * 2, 0.06, cab.zBack - cab.zA - 0.02, C.floorI);
  // dashboard (sloped console)
  // console: front edge (near the glass) is the visible lower edge of the view; its top slopes up toward the glass
  const zDF = cab.zA + (cab.flat ? 0.03 : 0.3), zDB = zDF + cab.dashDepth;
  const tanV = Math.tan(13 * PI / 180);
  const lineY = eye.y - tanV * (eye.z - zDF);
  const capTop = cab.flat ? cab.hole.y0 - 0.02 : ringTop(ringAt(secs, zDF)) - 0.12;
  const yDF = Math.min(capTop, lineY, eye.y - 0.2);
  const yDB = yDF - 0.16;
  const hxF = ringHalfWidth(ringAt(secs, zDF), yDF) - 0.04, hxB = ringHalfWidth(ringAt(secs, zDB), yDB) - 0.04;
  const hx = clamp(Math.min(hxF, hxB, 1.15), 0.5, 1.15);
  const poly = [[zDF - 0.02, fy], [zDB - 0.05, fy], [zDB - 0.05, yDB - 0.32], [zDB, yDB - 0.05], [zDB, yDB], [zDF, yDF], [zDF - 0.02, yDF - 0.04]];
  const pg = prismZY(poly, hx);
  pg.attributes.color.array.fill(0);
  { const c = col(C.dash), a = pg.attributes.color.array; for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } }
  B.add('idark', pg, null); pg.dispose();
  // console top details: gauges and screens on the slope
  const dz = zDF - zDB, dyy = yDF - yDB;
  const ang = Math.atan2(dyy, -dz);
  const along = (t, x, lift, sx, sy, sz, key, c, shape = 'box') => {
    const z = zDB + dz * t, y = yDB + dyy * t + lift;
    if (shape === 'cyl') B.add(key, prim('cyl16'), mat4(x, y, z, ang, 0, 0, sx, sy, sz), c);
    else B.add(key, prim('box'), mat4(x, y, z, ang, 0, 0, sx, sy, sz), c);
  };
  along(0.62, 0, 0.008, Math.min(1.3, hx * 1.6), 0.016, 0.3, 'idark', C.dashTop);
  along(0.62, -0.3, 0.02, 0.4, 0.01, 0.22, 'emitI', '#3a7cc8');
  along(0.62, 0.3, 0.02, 0.4, 0.01, 0.22, 'emitI', '#2f9a76');
  for (const [x, c] of [[-0.72, '#efe8cf'], [0.72, '#efe8cf'], [-0.09, '#f2b23c'], [0.09, '#84d67e']]) {
    if (Math.abs(x) > hx - 0.08) continue;
    along(0.2, x, 0.016, 0.065, 0.02, 0.065, 'emitI', c, 'cyl');
    along(0.2, x, 0.008, 0.08, 0.02, 0.08, 'idark', '#1b1d20', 'cyl');
  }
  // master controller lever (left) & brake (right)
  const lz = zDB - 0.12, ly = yDB - 0.02;
  const lx = Math.min(0.5, hx - 0.15);
  B.box('idark', -lx, ly + 0.03, lz, 0.2, 0.08, 0.26, '#26282b');
  B.add('idark', prim('cyl8'), mat4(-lx, ly + 0.12, lz - 0.02, -0.35, 0, 0, 0.018, 0.16, 0.018), '#9aa0a6');
  B.sph('emitI', -lx, ly + 0.2, lz - 0.05, 0.035, 0.03, 0.035, '#d23a2a');
  B.box('idark', lx, ly + 0.03, lz, 0.18, 0.08, 0.22, '#26282b');
  B.add('idark', prim('cyl8'), mat4(lx, ly + 0.11, lz, 0.25, 0, 0, 0.015, 0.14, 0.015), '#9aa0a6');
  B.sph('idark', lx, ly + 0.18, lz + 0.02, 0.032, 0.028, 0.032, '#111');
  // seat behind the eye
  const sz = eye.z + 0.28;
  B.box('int', eye.x, fy + 0.48, sz, 0.55, 0.12, 0.5, C.seat);
  B.box('int', eye.x, fy + 0.85, sz + 0.27, 0.52, Math.min(0.75, eye.y - fy - 0.95), 0.1, C.seat);
  B.box('idark', eye.x, fy + 0.22, sz, 0.12, 0.44, 0.12, '#333');
  // ceiling light
  const ct = ringTop(ringAt(secs, (eye.z + cab.zBack) / 2));
  B.box('emitI', 0, ct - 0.02, (eye.z + cab.zBack) / 2, 0.5, 0.02, 0.2, '#fff8e8');
  // back wall door
  B.decalZ('int', -1, 0.55, fy + 1.0, cab.zBack - 0.01, 0.6, 1.9, '#9e998f', 0.04);
}

// ============================================================ generic EMU-like car
function buildCarGeneric(ctx, role) {
  const T = ctx.T, L = T.L, prof = T.prof;
  const B = new Builder();
  const group = new THREE.Group();
  const front = role.front, rear = role.rear;
  const nose = T.nose;
  const ext = T.ext;
  const raw = carSections(L, prof, nose, ext, front, rear);
  // cuts
  const cuts = [];
  if (T.ws && T.ws.sW !== undefined) cuts.push(T.ws.sW);
  if (T.lamps) for (const u of [T.lamps.h[0], T.lamps.h[1], T.lamps.t[0], T.lamps.t[1], T.lamps.h[0] - 0.07, T.lamps.t[0] - 0.07, T.lamps.t[1] + 0.07]) if (u < 1) cuts.push(u);
  const swS = [yToS(prof, T.cabWin[0]), yToS(prof, T.cabWin[1])];
  cuts.push(swS[0], swS[1]);
  if (T.wrapWin) cuts.push(yToS(prof, T.wrapWin[0]), yToS(prof, T.wrapWin[1]));
  const bands = liveryBands(T, prof, ctx);
  const tipOver = T.tip === 'accent' ? { body: ctx.accent, upper: ctx.accent } : null;
  const zf = -L / 2 - ext, zr = L / 2 + ext;
  const noseColD = T.front === 'loft' ? (T.ws ? T.ws.d0 - 0.15 : 1) : 0;
  const colFn = (r) => regFn(ctx, (r.end !== 0 && r.d <= noseColD + 1e-6 && tipOver) ? tipOver : null);
  const breakZ = [];
  if (tipOver && front) breakZ.push(zf + noseColD);
  if (tipOver && rear) breakZ.push(zr - noseColD);
  let secs = ringsFromRaw(raw, bands, cuts, colFn, breakZ);
  // duplicate break sections with the other color fn
  if (breakZ.length) {
    const add = [];
    for (const z of breakZ) {
      const s = secs.find(v => Math.abs(v.z - z) < 1e-5);
      if (s) {
        const inNose = (zz) => (zz <= zf + noseColD + 1e-6) || (zz >= zr - noseColD - 1e-6);
        const c1 = regFn(ctx, tipOver), c2 = regFn(ctx, null);
        const nz = (z < 0) ? [c1, c2] : [c2, c1];
        s.col = nz[0]; add.push({ z: z + 1e-6 * 0, pts: s.pts, col: nz[1], src: s.src, dup: true });
      }
    }
    for (const a of add) { const i = secs.findIndex(v => Math.abs(v.z - a.z) < 1e-5 && !v.dup); secs.splice(i + 1, 0, a); }
  }
  const ringRef = secs[0].pts;
  const capColor = (front && T.front === 'loft') ? (tipOver ? ctx.accent : ctx.body) : ctx.body;
  const shell = loftGeom(secs, { capStart: front ? capColor : ctx.body, capEnd: rear ? capColor : ctx.body });
  B.add('paint', shell, null); shell.dispose();
  // cab exterior: windshield, side windows, lamps
  const ends = [];
  if (front) ends.push(-1);
  if (rear) ends.push(1);
  let cabInfo = null;
  for (const end of ends) {
    const zTip = end < 0 ? zf : zr;
    const zAt = (d) => end < 0 ? zTip + d : zTip - d;
    if (T.front === 'loft') {
      const wr = findRange(ringRef, p => p.seg !== 'bot' && p.seg !== 'brc' && p.u >= T.ws.sW);
      const a = zAt(T.ws.d0), b = zAt(T.ws.d1);
      const g = patchGeom(secs, Math.min(a, b), Math.max(a, b), wr, 0.012, C.glassCab);
      if (g) { B.add('glass', g, null); g.dispose(); }
      // frame line around windshield
      const g2 = patchGeom(secs, Math.min(a, b) - 0.06, Math.max(a, b) + 0.06, findRange(ringRef, p => p.seg !== 'bot' && p.seg !== 'brc' && p.u >= T.ws.sW - 0.05), 0.006, C.frame);
      if (g2) { B.add('paint', g2, null); g2.dispose(); }
      addLoftLamps(B, ctx, T, secs, ringRef, end, zTip);
      // tip details
      const tp = raw[end < 0 ? 0 : raw.length - 1].p;
      B.decalZ('paint', end, 0, (tp.yb + tp.yt) / 2, zTip + end * 0.004, Math.max(0.1, tp.hw * 1.2), (tp.yt - tp.yb) * 0.5, C.frame, 0.05);
      if (ctx.grade >= 4) B.add('metal', prim('box'), mat4(0, (tp.yb + tp.yt) / 2 + 0.25, zAt(0.6), 0, 0, PI / 4, 0.18, 0.18, 0.03), ctx.trim);
    } else {
      addFlatFront(B, ctx, T, raw, end, null);
      if (T.wrapWin) {
        const s0 = yToS(prof, T.wrapWin[0]), s1 = yToS(prof, T.wrapWin[1]);
        const nd = nose[nose.length - 1][0];
        for (const sd of [1, -1]) {
          const r = findRange(ringRef, p => p.side === sd && p.seg === 'side' && p.u >= s0 - 1e-5 && p.u <= s1 + 1e-5);
          const a = zAt(0.02), b = zAt(nd);
          const g = patchGeom(secs, Math.min(a, b), Math.max(a, b), r, 0.01, C.glassCab);
          if (g) { B.add('glass', g, null); g.dispose(); }
        }
      }
    }
    // cab side windows
    const swd = T.cabWinD || [T.nose[T.nose.length - 1][0] + 0.15, T.cabD - 0.3];
    for (const sd of [1, -1]) {
      const r = findRange(ringRef, p => p.side === sd && p.seg === 'side' && p.u >= swS[0] - 1e-5 && p.u <= swS[1] + 1e-5);
      const a = zAt(swd[0]), b = zAt(swd[1]);
      const g = patchGeom(secs, Math.min(a, b), Math.max(a, b), r, 0.01, C.glassCab);
      if (g) { B.add('glass', g, null); g.dispose(); }
    }
    if (end < 0 && role.interior) {
      const flat = T.front !== 'loft';
      const ez = zAt(T.eye.d);
      const cab = {
        flat, zA: flat ? zf + 0.07 : zAt(T.ws.d0), zBack: zAt(T.cabD) - 0.08,
        wsZ: flat ? null : [zAt(T.ws.d0), zAt(T.ws.d1)], sW: T.ws.sW,
        swZ: [zAt(swd[0]), zAt(swd[1])], swS,
        hole: flat ? { x0: -T.ws.hx + 0.05, x1: T.ws.hx - 0.05, y0: T.ws.y0 + 0.04, y1: T.ws.y1 - 0.04, rad: 0.1 } : null,
        eye: { x: T.eye.x, y: T.eye.y, z: ez },
        dashDepth: flat ? 0.55 : 0.8,
      };
      if (T.wrapWin) {
        const nd = nose[nose.length - 1][0];
        cab.swZ = [zf + 0.07, zAt(swd[1])];
        cab.swS = [yToS(prof, T.wrapWin[0]), yToS(prof, T.wrapWin[1])];
      }
      addInterior(B, ctx, T, cab, raw, bands, cuts, secs);
      cabInfo = cab;
    }
  }
  // passenger zone
  const cabLen = T.cabD;
  const pz0 = front ? zf + cabLen : -L / 2;
  const pz1 = rear ? zr - cabLen : L / 2;
  const fullProf = { ...prof };
  const side = addPassengerSide(B, ctx, T, fullProf, pz0, pz1);
  // underfloor & bogies & roof
  const q = clampProf(prof);
  const bz = L / 2 - T.bogieIn;
  if (!T.maglev) {
    addBogie(B, -bz, T.wheelR, T.wb, 2, 'car', ctx);
    addBogie(B, bz, T.wheelR, T.wb, 2, 'car', ctx);
    addUnderfloor(B, ctx, T, -bz + T.wb / 2 + 0.9, bz - T.wb / 2 - 0.9, q.yb, 7 + (role.seed || 0));
  } else {
    // levitation modules wrapping the guideway, glowing underbody
    for (const sx of [-1, 1]) {
      B.box('dark', sx * 1.18, 0.3, 0, 0.34, 0.3, L - 2.5, '#2a2c31');
      B.box('dark', sx * 0.9, 0.2, 0, 0.3, 0.1, L - 2.5, '#202226');
      B.box('glow', sx * 1.0, 0.16, 0, 0.12, 0.02, L - 2.8, '#ffffff');
      B.box('glow', sx * (q.hw - 0.05), q.yb + 0.03, 0, 0.05, 0.03, L - 3.5, '#ffffff');
    }
  }
  const rz0 = front ? zf + (T.front === 'loft' ? T.ws.d1 + 1.0 : cabLen) : -L / 2 + 0.6;
  const rz1 = rear ? zr - (T.front === 'loft' ? T.ws.d1 + 1.0 : cabLen) : L / 2 - 0.6;
  addRoof(B, ctx, T, prof, rz0, rz1, T.roofEq, role.seed || 0);
  if (role.frontGang) addGangway(B, ctx, -L / 2, -1, prof, T.gang);
  if (role.rearGang) addGangway(B, ctx, L / 2, 1, prof, T.gang);
  if (!front && !role.frontGang) B.box('dark', 0, 0.95, -L / 2 - 0.2, 0.3, 0.26, 0.42, '#3a3d41');
  if (!rear && !role.rearGang) B.box('dark', 0, 0.95, L / 2 + 0.2, 0.3, 0.26, 0.42, '#3a3d41');
  // diesel railcar exhaust & tram skirt bumper
  if (T.type === 'tram') for (const sx of [-1, 1]) B.box('paint', sx * (q.hw + 0.004), 0.42, 0, 0.01, 0.14, L - 2.4, ctx.accent);
  // mesh creation
  const root = T.maglev ? new THREE.Group() : group;
  if (T.maglev) { root.name = 'hover'; root.position.y = 0; group.add(root); }
  const lampMats = role.lampMats;
  if (role.panto) {
    const yR = q.yt + q.crown;
    const pz = T.panto === 'tram' ? 0.8 : (T.panto === 'hs' ? (role.pantoZ || 2) : 2.5);
    addPantograph(root, B, ctx, pz, yR, T.panto === 'hs');
  }
  const meshes = emitMeshes(B, root, ctx, lampMats, role.staticEnds);
  addWheelMeshes(root, ctx, ctx.wheels.splice(0), 'disc');
  return { group, cab: cabInfo, meshes };
}

// ============================================================ classic / intercity coach (for loco trains)
function buildCoach(ctx, role) {
  const T = ctx.T, L = T.L, prof = T.prof;
  const B = new Builder();
  const group = new THREE.Group();
  const bands = liveryBands(T, prof, ctx);
  const raw = carSections(L, prof, [], 0, false, false);
  const secs = ringsFromRaw(raw, bands, [], () => regFn(ctx, null));
  const shell = loftGeom(secs, { capStart: ctx.body, capEnd: ctx.body });
  B.add('paint', shell, null); shell.dispose();
  const q = clampProf(prof);
  addPassengerSide(B, ctx, T, prof, -L / 2, L / 2);
  if (T.classic) {
    // panel lines below windows
    for (const sx of [-1, 1]) {
      B.box(ctx.grade >= 3 ? 'metal' : 'paint', sx * (q.hw + 0.008), T.win[0] - 0.22, 0, 0.012, 0.03, L - 0.8, ctx.grade >= 4 ? C.gold : (T.type === 'retro' ? '#c9a95a' : ctx.accent));
      B.box(ctx.grade >= 3 ? 'metal' : 'paint', sx * (q.hw + 0.008), T.win[1] + 0.2, 0, 0.012, 0.03, L - 0.8, ctx.grade >= 4 ? C.gold : (T.type === 'retro' ? '#c9a95a' : ctx.accent));
    }
  }
  const bz = L / 2 - T.bogieIn;
  addBogie(B, -bz, T.wheelR, T.wb, 2, 'car', ctx);
  addBogie(B, bz, T.wheelR, T.wb, 2, 'car', ctx);
  addUnderfloor(B, ctx, T, -bz + T.wb / 2 + 0.9, bz - T.wb / 2 - 0.9, q.yb, 11 + (role.seed || 0));
  addRoof(B, ctx, T, prof, -L / 2 + 0.6, L / 2 - 0.6, T.roofEq, role.seed || 0);
  if (role.frontGang) addGangway(B, ctx, -L / 2, -1, prof, T.gang); else B.box('dark', 0, 0.95, -L / 2 - 0.2, 0.3, 0.26, 0.42, '#3a3d41');
  if (role.rearGang) addGangway(B, ctx, L / 2, 1, prof, T.gang);
  else {
    B.box('dark', 0, 0.95, L / 2 + 0.2, 0.3, 0.26, 0.42, '#3a3d41');
    // end door + tail lamps
    B.decalZ('paint', 1, 0, T.floor + 1.0, L / 2 + 0.004, 0.8, 1.95, ctx.accent, 0.06);
    B.decalZ('glass', 1, 0, T.floor + 1.45, L / 2 + 0.008, 0.5, 0.6, C.glass, 0.05);
    for (const sx of [-1, 1]) {
      B.box('dark', sx * 1.05, T.floor + 0.25, L / 2 + 0.06, 0.24, 0.24, 0.1, C.frame);
      B.add('tR', prim('circle16'), mat4(sx * 1.05, T.floor + 0.25, L / 2 + 0.115, 0, 0, 0, 0.085, 0.085, 1), '#ffffff');
    }
  }
  const meshes = emitMeshes(B, group, ctx, role.lampMats);
  addWheelMeshes(group, ctx, ctx.wheels.splice(0), 'disc');
  return { group, meshes };
}

// ============================================================ locomotives
function buildLocoLofted(ctx, role) {
  // diesel and retro streamliner (cab at front with interior, rear end mirrored cab for diesel)
  const T = ctx.T, LT = T.loco, L = T.L, prof = LT.prof;
  const B = new Builder();
  const group = new THREE.Group();
  const isRetro = ctx.type === 'retro';
  const rear = !isRetro;
  const raw = carSections(L, prof, LT.nose, 0, true, rear);
  const cuts = [LT.ws.sW];
  const swS = [yToS(prof, LT.cabWin[0]), yToS(prof, LT.cabWin[1])];
  cuts.push(swS[0], swS[1]);
  const bands = [];
  if (isRetro) {
    for (const y of [1.25, 1.45, 1.65]) bands.push([yToS(prof, y), yToS(prof, y + 0.07), ctx.grade >= 3 ? 'line2' : 'accent']);
    bands.push([yToS(prof, 2.05), yToS(prof, 2.35), 'stripe']);
  } else {
    bands.push([yToS(prof, LT.band[0]), yToS(prof, LT.band[1]), 'stripe']);
    bands.push([yToS(prof, LT.line[0]), yToS(prof, LT.line[1]), 'accent']);
  }
  bands.sort((a, b) => a[0] - b[0]);
  const noseD = LT.ws.d0 - 0.05;
  const over = isRetro ? null : { body: ctx.accent, upper: ctx.accent };
  const zf = -L / 2, zr = L / 2;
  const colFn = (r) => regFn(ctx, (over && r.end !== 0 && r.d <= noseD + 1e-6) ? over : null);
  let secs = ringsFromRaw(raw, bands, cuts, colFn, over ? [zf + noseD, ...(rear ? [zr - noseD] : [])] : []);
  if (over) {
    for (const z of [zf + noseD, ...(rear ? [zr - noseD] : [])]) {
      const i = secs.findIndex(v => Math.abs(v.z - z) < 1e-5);
      const s = secs[i];
      const front = z < 0;
      s.col = front ? regFn(ctx, over) : regFn(ctx, null);
      secs.splice(i + 1, 0, { z, pts: s.pts, col: front ? regFn(ctx, null) : regFn(ctx, over), src: s.src, dup: true });
    }
  }
  const ringRef = secs[0].pts;
  const shell = loftGeom(secs, { capStart: over ? ctx.accent : ctx.body, capEnd: rear ? (over ? ctx.accent : ctx.body) : ctx.body });
  B.add('paint', shell, null); shell.dispose();
  const ends = rear ? [-1, 1] : [-1];
  let cabInfo = null;
  for (const end of ends) {
    const zTip = end < 0 ? zf : zr;
    const zAt = (d) => end < 0 ? zTip + d : zTip - d;
    const wr = findRange(ringRef, p => p.seg !== 'bot' && p.seg !== 'brc' && p.u >= LT.ws.sW);
    const a = zAt(LT.ws.d0), b = zAt(LT.ws.d1);
    let g = patchGeom(secs, Math.min(a, b), Math.max(a, b), wr, 0.012, C.glassCab);
    if (g) { B.add('glass', g, null); g.dispose(); }
    g = patchGeom(secs, Math.min(a, b) - 0.05, Math.max(a, b) + 0.05, findRange(ringRef, p => p.seg !== 'bot' && p.seg !== 'brc' && p.u >= LT.ws.sW - 0.04), 0.006, C.frame);
    if (g) { B.add('paint', g, null); g.dispose(); }
    for (const sd of [1, -1]) {
      const r = findRange(ringRef, p => p.side === sd && p.seg === 'side' && p.u >= swS[0] - 1e-5 && p.u <= swS[1] + 1e-5);
      const za = zAt(LT.cabWinD[0]), zb = zAt(LT.cabWinD[1]);
      g = patchGeom(secs, Math.min(za, zb), Math.max(za, zb), r, 0.01, C.glassCab);
      if (g) { B.add('glass', g, null); g.dispose(); }
    }
    const tp = raw[end < 0 ? 0 : raw.length - 1].p;
    const fz = zTip + end * 0.01;
    const hk = end < 0 ? 'hF' : 'hR', tk = end < 0 ? 'tF' : 'tR';
    if (isRetro) {
      // round headlight in the bullet nose + chrome grille
      B.add('metal', prim('circle24'), mat4(0, 1.18, fz - 0.005, 0, PI, 0, 0.26, 0.26, 1), ctx.grade >= 4 ? C.gold : C.chrome);
      B.add(hk, prim('circle24'), mat4(0, 1.18, fz - 0.01, 0, PI, 0, 0.19, 0.19, 1), '#ffffff');
      for (let i = 0; i < 4; i++) B.box('metal', 0, 0.86 + i * 0.07, zAt(0.18), 0.9 - i * 0.1, 0.025, 0.06, ctx.grade >= 4 ? C.gold : C.chrome);
      for (const sx of [-1, 1]) B.add(tk, prim('circle16'), mat4(sx * 0.62, 1.05, zAt(0.55) - 0.02, 0, -PI / 2 - sx * 0.9, 0, 0.06, 0.06, 1), '#ffffff');
    } else {
      // diesel: headlights, marker lamps and nose chevrons on the flat nose face
      for (const sx of [-1, 1]) {
        B.box('dark', sx * 0.85, 1.9, zTip + end * 0.03, 0.36, 0.22, 0.06, C.frame);
        B.add(hk, roundRectGeom(0.24, 0.13, 0.05), mat4(sx * 0.85, 1.9, zTip + end * 0.065, 0, end < 0 ? PI : 0, 0), '#ffffff');
        B.add(tk, prim('circle16'), mat4(sx * 1.08, 1.45, zTip + end * 0.02, 0, end < 0 ? PI : 0, 0, 0.07, 0.07, 1), '#ffffff');
      }
      for (const [y, h] of [[1.42, 0.16], [1.62, 0.06]]) B.decalZ('paint', end, 0, y, zTip + end * 0.005, 2.45, h, ctx.stripe);
      B.box('dark', 0, 1.0, zTip + end * 0.1, 2.6, 0.18, 0.2, '#3b3e42');
      B.box('dark', 0, 0.9, zTip + end * 0.3, 0.3, 0.24, 0.5, '#2e3034');
      B.box('dark', 0, 0.55, zTip + end * 0.05, 2.5, 0.5, 0.06, '#26282b');
      if (ctx.grade >= 4) B.add('metal', prim('box'), mat4(0, 2.2, zTip + end * 0.01, 0, 0, PI / 4, 0.18, 0.18, 0.02), ctx.trim);
    }
    if (end < 0) {
      const ez = zAt(LT.eye.d);
      const cab = {
        flat: false, zA: zAt(LT.ws.d0), zBack: zAt(LT.cabD) - 0.08, wsZ: [zAt(LT.ws.d0), zAt(LT.ws.d1)], sW: LT.ws.sW,
        swZ: [zAt(LT.cabWinD[0]), zAt(LT.cabWinD[1])], swS, eye: { x: LT.eye.x, y: LT.eye.y, z: ez }, dashDepth: 0.75,
      };
      addInterior(B, ctx, { ...T, prof }, cab, raw, bands, cuts, secs);
      cabInfo = cab;
    }
  }
  const q = clampProf(prof);
  // sides: louvres, handrails, cab doors
  const sz0 = zf + LT.cabD + 0.6, sz1 = (rear ? zr - LT.cabD : zr) - 0.6;
  if (!isRetro) {
    for (const sx of [-1, 1]) {
      for (let z = sz0 + 0.8; z < sz1 - 0.8; z += 2.3) {
        B.decalX('paint', sx, sx * (q.hw + 0.004), 3.05, z, 1.5, 0.9, '#2b2e33', 0.04);
        for (let k = 0; k < 6; k++) B.box('dark', sx * (q.hw + 0.012), 2.7 + k * 0.14, z, 0.012, 0.03, 1.4, '#3d4147');
      }
      B.cylZ('metal', sx * (q.hw + 0.06), 2.3, 0, 0.02, sz1 - sz0, '#c8ccd0', 6);
      for (const d of [LT.cabD - 0.45]) for (const e of [-1, 1]) {
        const z = e < 0 ? zf + d : zr - d;
        B.decalX('paint', sx, sx * (q.hw + 0.005), 2.25, z, 0.7, 1.9, '#20232a', 0.05);
      }
    }
    // roof fans + exhaust
    for (let i = 0; i < 3; i++) { const z = 1.5 + i * 1.6; B.cylY('dark', 0, q.yt + q.crown + 0.02, z, 0.55, 0.08, '#2a2c30', 16); B.cylY('dark', 0, q.yt + q.crown + 0.07, z, 0.45, 0.02, '#4a4d52', 12); }
    B.cylY('dark', 0.3, q.yt + q.crown + 0.15, -2.6, 0.12, 0.3, '#1e1f21', 10);
    B.cylY('dark', -0.3, q.yt + q.crown + 0.15, -2.6, 0.12, 0.3, '#1e1f21', 10);
    // fuel tank
    B.box('dark', 0, 0.75, 0, 2.3, 0.55, 5.0, '#25272b');
  } else {
    // portholes and chrome speed whiskers along the streamliner
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const z = sz0 + 0.6 + i * 1.5;
        if (z > sz1) break;
        B.add('metal', prim('circle16'), mat4(sx * (q.hw + 0.004), 2.75, z, 0, sx > 0 ? PI / 2 : -PI / 2, 0, 0.3, 0.3, 1), ctx.grade >= 4 ? C.gold : C.chrome);
        B.add('glass', prim('circle16'), mat4(sx * (q.hw + 0.008), 2.75, z, 0, sx > 0 ? PI / 2 : -PI / 2, 0, 0.24, 0.24, 1), C.glass);
      }
      B.decalX('paint', sx, sx * (q.hw + 0.005), 2.2, zf + LT.cabD - 0.4, 0.7, 1.7, shade(ctx.body, 0.75), 0.06);
    }
    B.box('paint', 0, q.yt + q.crown + 0.05, 2.5, 0.25, 0.2, 9, ctx.stripe);
  }
  // bogies (3 axles)
  const bz = L / 2 - 3.2;
  addBogie(B, -bz, 0.5, 1.8, 3, 'loco', ctx);
  addBogie(B, bz, 0.5, 1.8, 3, 'loco', ctx);
  if (role.rearGang) addGangway(B, ctx, L / 2, 1, prof, 'none'); else B.box('dark', 0, 0.95, L / 2 + 0.2, 0.3, 0.26, 0.42, '#3a3d41');
  const meshes = emitMeshes(B, group, ctx, role.lampMats);
  addWheelMeshes(group, ctx, ctx.wheels.splice(0), 'disc');
  // exhaust emitter
  const emitter = isRetro ? null : new V3(0, q.yt + q.crown + 0.35, -2.6);
  return { group, cab: cabInfo, meshes, emitter };
}

function buildSteamLoco(ctx, role) {
  const T = ctx.T, L = T.L;
  const B = new Builder();
  const group = new THREE.Group();
  const body = ctx.body, acc = ctx.accent;
  const dark = '#232528', smoke = '#2c2e31';
  const brass = ctx.grade >= 4 ? C.gold : (ctx.grade >= 1 ? C.chrome : '#7b7f84');
  const zF = -L / 2; // -10
  const yB = 2.45, rB = 0.82;
  // frames & running gear base
  for (const sx of [-1, 1]) B.box('dark', sx * 0.55, 1.05, -4.2, 0.08, 0.55, 11.2, '#2a2c2f');
  B.box('paint', 0, 1.18, zF + 0.55, 2.8, 0.45, 0.22, acc); // buffer beam
  for (const sx of [-1, 1]) { B.cylZ('metal', sx * 0.92, 1.18, zF + 0.28, 0.07, 0.4, '#8b9096', 8); B.cylZ('dark', sx * 0.92, 1.18, zF + 0.06, 0.2, 0.05, '#2a2c2f', 16); }
  // cowcatcher (pilot)
  const pilot = prismZY([[zF + 0.45, 0.15], [zF + 0.45, 0.98], [zF - 0.25, 0.15]], 1.15);
  { const a = pilot.attributes.color.array, c = col('#2b2d30'); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } }
  B.add('dark', pilot, null); pilot.dispose();
  for (let i = -4; i <= 4; i++) B.box('metal', i * 0.25, 0.59, zF + 0.08, 0.04, 0.03, 1.05, '#6d7277', -0.87, 0, 0);
  // smokebox, boiler, firebox
  B.cylZ('dark', 0, yB, zF + 1.45, 0.86, 1.7, smoke, 24);
  B.cylZ('dark', 0, yB, zF + 0.58, 0.8, 0.06, '#1d1f21', 24);
  B.cylZ('metal', 0, yB, zF + 0.53, 0.1, 0.06, '#9aa0a6', 10);
  B.box('metal', 0, yB, zF + 0.52, 0.5, 0.04, 0.03, '#9aa0a6');
  B.cylZ('paint', 0, yB, -4.45, rB, 6.5, body, 24);
  for (const z of [-7.3, -5.7, -4.1, -2.5, -1.4]) B.cylZ('metal', 0, yB, z, rB + 0.012, 0.07, brass, 24);
  B.box('paint', 0, 2.05, -1.55, 1.75, 1.3, 1.3, body);
  // chimney, domes, valves, whistle
  B.cylY('dark', 0, 3.55, -8.55, 0.26, 0.9, dark, 16);
  B.cylY('dark', 0, 4.02, -8.55, 0.33, 0.12, dark, 16);
  B.cylY('paint', 0, 3.4, -5.3, 0.4, 0.4, ctx.grade >= 3 ? brass : body, 16);
  B.add(ctx.grade >= 3 ? 'metal' : 'paint', prim('hemi12'), mat4(0, 3.6, -5.3, 0, 0, 0, 0.4, 0.28, 0.4), ctx.grade >= 3 ? brass : body);
  B.cylY('paint', 0, 3.35, -3.6, 0.3, 0.3, body, 16);
  B.add('paint', prim('hemi12'), mat4(0, 3.5, -3.6, 0, 0, 0, 0.3, 0.2, 0.3), body);
  B.cylY('metal', 0.15, 3.42, -2.3, 0.07, 0.3, brass, 8); B.cylY('metal', -0.15, 3.42, -2.3, 0.07, 0.3, brass, 8);
  B.cylY('metal', 0.0, 3.5, -1.95, 0.04, 0.4, brass, 8);
  // headlamp on smokebox
  B.cylZ('dark', 0, 3.42, zF + 0.85, 0.2, 0.36, dark, 12);
  B.add('hF', prim('circle16'), mat4(0, 3.42, zF + 0.665, 0, PI, 0, 0.15, 0.15, 1), '#ffffff');
  for (const sx of [-1, 1]) B.add('tF', prim('circle16'), mat4(sx * 1.05, 1.5, zF + 0.43, 0, PI, 0, 0.07, 0.07, 1), '#ffffff');
  // running boards & valance, handrails
  for (const sx of [-1, 1]) {
    B.box('dark', sx * 1.2, 1.62, -5.2, 0.5, 0.05, 8.6, '#2a2c2f');
    B.box('paint', sx * 1.44, 1.5, -5.2, 0.03, 0.2, 8.6, acc);
    B.cylZ('metal', sx * 0.9, 2.95, -4.6, 0.02, 6.4, '#b9bec4', 6);
    B.box('paint', sx * 1.18, 1.72, -1.6, 0.55, 0.22, 1.2, body);
  }
  // cylinders & guides
  for (const sx of [-1, 1]) {
    B.cylZ('dark', sx * 1.18, 1.15, -8.05, 0.33, 1.3, '#303236', 16);
    B.cylZ('metal', sx * 1.18, 1.15, -8.73, 0.3, 0.06, brass, 16);
    B.cylZ('metal', sx * 1.18, 1.15, -7.37, 0.3, 0.06, brass, 16);
    B.box('metal', sx * 1.18, 1.32, -6.7, 0.06, 0.05, 1.4, '#8b9096');
    B.box('metal', sx * 1.18, 0.98, -6.7, 0.06, 0.05, 1.4, '#8b9096');
  }
  // cab shell (lofted box) + interior
  const cabProf = { hw: 1.42, yb: 1.4, yt: 3.92, rt: 0.3, rb: 0.06, crown: 0.18 };
  const cz0 = -1.2, cz1 = 1.55;
  const rawC = [{ z: cz0, p: cabProf, d: 0, end: 0 }, { z: cz1, p: cabProf, d: 0, end: 0 }];
  const cBands = [[yToS(cabProf, 1.45), yToS(cabProf, 1.62), 'accent']];
  const cCuts = [yToS(cabProf, 2.6), yToS(cabProf, 3.4)];
  const cSecs = ringsFromRaw(rawC, cBands, cCuts, () => regFn(ctx, null));
  const cshell = loftGeom(cSecs, { capStart: body, capEnd: body });
  B.add('paint', cshell, null); cshell.dispose();
  B.box('paint', 0, 4.02, 0.3, 3.0, 0.05, 3.4, shade(body, 0.85)); // roof overhang
  const specs = [{ x: 0.8, y: 3.22, r: 0.36 }, { x: -0.8, y: 3.22, r: 0.36 }];
  for (const sp of specs) {
    B.add('metal', prim('circle24'), mat4(sp.x, sp.y, cz0 - 0.004, 0, PI, 0, sp.r + 0.06, sp.r + 0.06, 1), brass);
    B.add('glass', prim('circle24'), mat4(sp.x, sp.y, cz0 - 0.008, 0, PI, 0, sp.r, sp.r, 1), C.glassCab);
  }
  const swS = [yToS(cabProf, 2.6), yToS(cabProf, 3.4)];
  const cRing = cSecs[0].pts;
  for (const sd of [1, -1]) {
    const g = patchGeom(cSecs, -0.75, 0.75, findRange(cRing, p => p.side === sd && p.seg === 'side' && p.u >= swS[0] - 1e-5 && p.u <= swS[1] + 1e-5), 0.01, C.glassCab);
    if (g) { B.add('glass', g, null); g.dispose(); }
  }
  // interior: lining box with spectacle holes
  {
    const zA = cz0 + 0.07, zBk = cz1 - 0.07;
    const colFn = () => (reg) => reg === 'under' ? ctx.map.floor : (reg === 'upper' || reg === 'roof') ? col('#5a4a3c') : col('#6b5848');
    const lsecs = ringsFromRaw(rawC, cBands, cCuts, colFn, [zA, zBk, -0.75, 0.75], 0.07).filter(s => s.z >= zA - 1e-5 && s.z <= zBk + 1e-5);
    const lr = lsecs[0].pts;
    const ex = [1, -1].map(sd => ({ r: findRange(lr, p => p.side === sd && p.seg === 'side' && p.u >= swS[0] - 1e-5 && p.u <= swS[1] + 1e-5), z0: -0.75, z1: 0.75 }));
    const lg = loftGeom(lsecs, { invert: true, capEnd: '#5f4e40', skip: (i, k) => ex.some(e => i >= e.r[0] && i < e.r[1] && lsecs[k].z >= e.z0 - 1e-5 && lsecs[k + 1].z <= e.z1 + 1e-5) });
    B.add('int', lg, null); lg.dispose();
    const cap = shapeCapGeom(lr, zA, specs.map(s => ({ x: s.x, y: s.y, r: s.r - 0.02 })), 1, '#6b5848');
    B.add('int', cap, null); cap.dispose();
    for (const sp of specs) B.add('iglass', prim('circle24'), mat4(sp.x, sp.y, zA + 0.004, 0, 0, 0, sp.r, sp.r, 1), '#ffffff');
    // floor
    B.box('idark', 0, 1.88, 0.18, 2.6, 0.06, 2.5, '#3a3530');
    // backhead (boiler end) with firebox door and gauges
    B.add('idark', prim('cyl24'), mat4(0, 2.55, zA + 0.12, PI / 2, 0, 0, 0.78, 0.2, 0.78), '#2b2c2e');
    B.box('idark', 0, 2.2, zA + 0.25, 0.6, 0.45, 0.06, '#3a3c3f');
    B.add('emitI', prim('box'), mat4(0, 2.2, zA + 0.285, 0, 0, 0, 0.42, 0.28, 0.01), '#ff7a1a');
    for (const [x, y] of [[-0.3, 2.95], [0.3, 2.95], [0, 3.1]]) {
      B.add('idark', prim('cyl16'), mat4(x, y, zA + 0.24, PI / 2, 0, 0, 0.1, 0.05, 0.1), brass);
      B.add('emitI', prim('circle16'), mat4(x, y, zA + 0.27, 0, 0, 0, 0.075, 0.075, 1), '#f1ead2');
    }
    for (const x of [-0.45, 0.45]) B.cylZ('idark', x, 2.6, zA + 0.3, 0.03, 0.5, brass, 6);
    // regulator lever (right, driver side)
    B.add('idark', prim('box'), mat4(0.45, 2.75, zA + 0.42, 0.6, 0, -0.3, 0.05, 0.55, 0.05), '#8b9096');
    B.sph('emitI', 0.58, 3.0, zA + 0.55, 0.035, 0.035, 0.035, '#c8302a');
    B.box('int', 0.78, 2.4, -0.05, 0.5, 0.1, 0.45, '#5a3d2b');
  }
  // trailing & pony & drivers: wheels (custom drivers with rods)
  const rD = 0.85, rc = 0.36;
  const drvZ = [-6.2, -4.4, -2.6];
  const drvGeom = steamDriverGeom(rD, rc, ctx.grade >= 4 ? '#7a1f1f' : shade(acc, 0.85));
  ctx.own.add(drvGeom);
  ctx.wheels.push({ z: -8.55, r: 0.45 });
  ctx.wheels.push({ z: 0.45, r: 0.52 });
  // firebox/ashpan
  B.box('dark', 0, 1.2, 0.45, 1.5, 0.5, 1.4, '#26282b');
  // tender
  const tProf = { hw: 1.45, yb: 1.05, yt: 3.25, rt: 0.25, rb: 0.06, crown: 0.0 };
  const tz0 = 2.05, tz1 = 9.7;
  const tRaw = [{ z: tz0, p: tProf, d: 0, end: 0 }, { z: tz1, p: tProf, d: 0, end: 0 }];
  const tSecs = ringsFromRaw(tRaw, [[yToS(tProf, 1.3), yToS(tProf, 1.5), 'accent'], [yToS(tProf, 2.9), yToS(tProf, 3.0), 'stripe']], [], () => regFn(ctx, null));
  const tsh = loftGeom(tSecs, { capStart: body, capEnd: body });
  B.add('paint', tsh, null); tsh.dispose();
  const R = rng(5);
  for (let i = 0; i < 14; i++) B.sph('dark', (R() - 0.5) * 2.0, 3.3 + R() * 0.15, tz0 + 0.8 + R() * 3.6, 0.55 + R() * 0.4, 0.22 + R() * 0.12, 0.6 + R() * 0.4, C.coal);
  B.box('dark', 0, 3.27, tz0 + 2.6, 2.7, 0.06, 5.0, '#1f2022');
  B.cylY('dark', 0, 3.32, tz1 - 1.3, 0.35, 0.12, '#2a2c2f', 12);
  for (const sx of [-1, 1]) { B.cylY('metal', sx * 1.5, 2.3, tz1 - 0.1, 0.02, 1.8, '#b9bec4', 6); B.cylY('metal', sx * 1.5, 2.3, tz0 + 0.1, 0.02, 1.6, '#b9bec4', 6); }
  B.box('paint', 0, 1.15, tz1 + 0.05, 2.8, 0.4, 0.15, acc);
  for (const sx of [-1, 1]) { B.cylZ('metal', sx * 0.92, 1.15, tz1 + 0.3, 0.07, 0.35, '#8b9096', 8); B.cylZ('dark', sx * 0.92, 1.15, tz1 + 0.5, 0.18, 0.05, '#2a2c2f', 16); }
  for (const sx of [-1, 1]) { B.box('dark', sx * 1.05, 1.62, tz1 + 0.04, 0.22, 0.22, 0.06, C.frame); B.add('tR', prim('circle16'), mat4(sx * 1.05, 1.62, tz1 + 0.075, 0, 0, 0, 0.08, 0.08, 1), '#ffffff'); }
  B.box('dark', 0, 1.5, 1.8, 1.2, 0.08, 0.6, '#2a2c2f');
  addBogie(B, 4.0, 0.45, 1.6, 2, 'car', ctx);
  addBogie(B, 7.8, 0.45, 1.6, 2, 'car', ctx);
  // emit
  const meshes = emitMeshes(B, group, ctx, role.lampMats);
  addWheelMeshes(group, ctx, ctx.wheels.splice(0), 'disc');
  // drivers
  const drivers = [];
  for (const z of drvZ) {
    const m = new THREE.Mesh(drvGeom, MAT().dark);
    m.position.set(0, rD, z); m.userData.wheelR = rD; m.userData.kind = 'ext'; m.castShadow = true;
    group.add(m); drivers.push(m);
  }
  // rods
  const rodGeoms = steamRodGeoms(drvZ, rc);
  const rods = { drivers, rc, rD, drvZ, yc: 1.15, Lr: 2.6, sides: [] };
  for (const sx of [1, -1]) {
    const cpl = new THREE.Mesh(rodGeoms.couple, MAT().metal); cpl.castShadow = true;
    const main = new THREE.Mesh(rodGeoms.main, MAT().metal); main.castShadow = true;
    const xh = new THREE.Mesh(rodGeoms.cross, MAT().metal);
    cpl.position.x = sx * 1.0; main.position.x = sx * 1.1; xh.position.x = sx * 1.18;
    for (const m of [cpl, main, xh]) { m.userData.kind = 'ext'; group.add(m); }
    rods.sides.push({ sx, cpl, main, xh });
  }
  ctx.own.add(rodGeoms.couple); ctx.own.add(rodGeoms.main); ctx.own.add(rodGeoms.cross);
  const eye = new V3(0.8, 3.15, -0.6);
  return { group, meshes, rods, emitter: new V3(0, 4.15, -8.55), eye };
}
function steamRodGeoms(drvZ, rc) {
  const mk = (fn) => { const B = new Builder(); fn(B); return B.geom('m'); };
  const span = drvZ[drvZ.length - 1] - drvZ[0];
  const couple = mk(B => { B.box('m', 0, 0, 0, 0.05, 0.12, span + 0.3, '#9ea3a9'); for (const z of drvZ) B.cylX('m', 0, 0, z - (drvZ[0] + drvZ[drvZ.length - 1]) / 2, 0.09, 0.07, '#7d8288', 10); });
  const main = mk(B => { B.box('m', 0, 0, 1.3, 0.05, 0.14, 2.6, '#b2b7bd'); B.cylX('m', 0, 0, 0, 0.08, 0.07, '#7d8288', 10); B.cylX('m', 0, 0, 2.6, 0.1, 0.07, '#7d8288', 10); });
  const cross = mk(B => { B.box('m', 0, 0, 0, 0.12, 0.26, 0.3, '#8b9096'); B.cylZ('m', 0, 0, -0.6, 0.05, 1.2, '#c3c8ce', 8); });
  return { couple, main, cross };
}
function updateRods(rods) {
  const th = rods.drivers[0].rotation.x;
  const zMid = (rods.drvZ[0] + rods.drvZ[rods.drvZ.length - 1]) / 2;
  const zMain = rods.drvZ[1];
  for (const s of rods.sides) {
    let py, pz;
    if (s.sx > 0) { py = rc_y(rods.rc, th, 0); pz = rc_z(rods.rc, th, 0); }
    else { py = rc_y(rods.rc, th, PI / 2); pz = rc_z(rods.rc, th, PI / 2); }
    s.cpl.position.set(s.sx * 1.0, rods.rD + py, zMid + pz);
    const pinY = rods.rD + py, pinZ = zMain + pz;
    const dy = rods.yc - pinY;
    const dz = Math.sqrt(Math.max(0.01, rods.Lr * rods.Lr - dy * dy));
    const xz = pinZ - dz;
    s.xh.position.set(s.sx * 1.18, rods.yc, xz);
    s.main.position.set(s.sx * 1.1, rods.yc, xz);
    s.main.rotation.x = Math.atan2(-(pinY - rods.yc), dz);
  }
}
// pin initially at angle ph (in the y-z plane, ph=0 -> +y); wheel rotation.x = th
function rc_y(r, th, ph) { const y0 = Math.cos(ph) * r, z0 = Math.sin(ph) * r; return y0 * Math.cos(th) - z0 * Math.sin(th); }
function rc_z(r, th, ph) { const y0 = Math.cos(ph) * r, z0 = Math.sin(ph) * r; return y0 * Math.sin(th) + z0 * Math.cos(th); }

// ============================================================ smoke puffs
const PUFF_GEOM = { g: null };
function makePuffs(ctx, color, count, opacity) {
  if (!PUFF_GEOM.g) { PUFF_GEOM.g = new THREE.SphereGeometry(1, 10, 8); PUFF_GEOM.g.userData.shared = true; }
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, transparent: true, opacity, depthWrite: false });
  ctx.ownMats.push(mat);
  const im = new THREE.InstancedMesh(PUFF_GEOM.g, mat, count);
  im.frustumCulled = false; im.castShadow = false; im.userData.kind = 'fx';
  const m0 = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) im.setMatrixAt(i, m0);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const parts = [];
  for (let i = 0; i < count; i++) parts.push({ life: 0, max: 1, p: new V3(), v: new V3(), s0: 0.3, s1: 1.5, rot: 0 });
  return { im, parts, acc: 0, next: 0 };
}
function updatePuffs(P, dt, speed, rate, emitter, opts) {
  P.acc += rate * dt;
  const R = Math.random;
  while (P.acc >= 1) {
    P.acc -= 1;
    const q = P.parts[P.next]; P.next = (P.next + 1) % P.parts.length;
    q.life = 0; q.max = opts.life * (0.8 + R() * 0.4);
    q.p.copy(emitter); q.p.x += (R() - 0.5) * 0.1;
    q.v.set((R() - 0.5) * 0.5, opts.up * (0.8 + R() * 0.4), (R() - 0.5) * 0.5);
    q.s0 = opts.s0 * (0.8 + R() * 0.4); q.s1 = opts.s1 * (0.8 + R() * 0.5); q.rot = R() * 6;
  }
  const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new V3(), e = new THREE.Euler();
  for (let i = 0; i < P.parts.length; i++) {
    const q = P.parts[i];
    if (q.life >= q.max) { m.makeScale(0, 0, 0); P.im.setMatrixAt(i, m); continue; }
    q.life += dt;
    const t = Math.min(1, q.life / q.max);
    q.v.y *= Math.pow(0.35, dt);
    q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += (q.v.z + speed) * dt;
    let s = lerp(q.s0, q.s1, Math.sqrt(t));
    if (t > 0.7) s *= 1 - (t - 0.7) / 0.3;
    e.set(q.rot, q.rot * 0.7, 0); qt.setFromEuler(e); sc.set(s, s * 0.85, s);
    m.compose(q.p, qt, sc);
    P.im.setMatrixAt(i, m);
  }
  P.im.instanceMatrix.needsUpdate = true;
}

// ============================================================ buildTrain
export function buildTrain(spec = {}) {
  const type = TT[spec.type] ? spec.type : 'emu';
  const T = { ...TT[type], type };
  const n = clamp(Math.round(spec.cars || 1), 1, 10);
  const ctx = makeCtx(spec, type);
  ctx.T = T;
  const Mt = MAT();
  const gap = 0.6;
  const cars = [];
  const tpl = new Map();
  const isLocoTrain = T.cabCars === 'loco';
  let leadInfo = null;
  const lampOff = { hF: Mt.lensW, tF: Mt.lensR, hR: Mt.lensW, tR: Mt.lensR };
  const lampMatsFor = (i) => {
    const m = { ...lampOff };
    if (i === 0) m.hF = ctx.headMat;
    if (i === n - 1) m.tR = ctx.tailMat;
    return m;
  };
  for (let i = 0; i < n; i++) {
    const isLead = i === 0, isLast = i === n - 1;
    let built;
    if (isLocoTrain && isLead) {
      const role = { lampMats: lampMatsFor(i), rearGang: false };
      built = type === 'steam' ? buildSteamLoco(ctx, role) : buildLocoLofted(ctx, role);
      leadInfo = built;
    } else if (isLocoTrain) {
      const role = { frontGang: i > 1, rearGang: !isLast, lampMats: lampMatsFor(i), seed: i % 3 };
      const key = 'coach' + role.frontGang + role.rearGang + (isLast ? 'L' : '') + role.seed;
      if (tpl.has(key)) built = { group: tpl.get(key).clone() };
      else { built = buildCoach(ctx, role); tpl.set(key, built.group); }
    } else {
      const allCab = T.cabCars === 'all';
      const front = allCab || isLead, rear = allCab || isLast;
      let panto = false, pantoZ = 2.5;
      if (T.panto === 'odd') panto = n === 1 ? true : (i % 2 === 1);
      else if (T.panto === 'tram') panto = i % 2 === 0;
      else if (T.panto === 'hs') { panto = n < 4 ? i === 0 : (i === 1 || i === n - 2); pantoZ = i === 0 ? 6 : 2.5; }
      if (T.panto === 'odd' && n > 1 && i === n - 1 && i % 2 === 1 && n > 2) panto = true;
      const staticEnds = []; if (!isLead) staticEnds.push('F'); if (!isLast) staticEnds.push('R');
      const role = { front, rear, interior: isLead, panto, pantoZ, frontGang: !front, rearGang: !rear, lampMats: lampMatsFor(i), seed: i % 3, staticEnds };
      const key = [front, rear, isLead, isLast, panto, i % 3].join(',');
      if (!isLead && tpl.has(key)) built = { group: tpl.get(key).clone() };
      else { built = buildCarGeneric(ctx, role); if (!isLead) tpl.set(key, built.group); }
      if (isLead) leadInfo = built;
    }
    built.group.name = 'car' + i;
    built.group.userData.carIndex = i;
    cars.push(built.group);
  }
  // eye
  let eye;
  if (type === 'steam') eye = leadInfo.eye.clone();
  else eye = new V3(leadInfo.cab.eye.x, leadInfo.cab.eye.y, leadInfo.cab.eye.z);
  // collect animated parts
  const wheels = [], doors = [], pantos = [], lamps = [];
  cars.forEach((g, ci) => g.traverse(o => {
    if (o.userData.wheelR) wheels.push(o);
    if (o.userData.door) doors.push(o);
    if (o.userData.panto) pantos.push(o);
    if (o.userData.lamp) lamps.push({ m: o, car: ci, key: o.userData.lamp });
  }));
  // set lamp materials explicitly by car position (clones share initial materials)
  const applyLamps = (frontIsMinusZ) => {
    for (const l of lamps) {
      let mat = l.key[0] === 'h' ? Mt.lensW : Mt.lensR;
      const frontEnd = frontIsMinusZ ? (l.car === 0 && l.key[1] === 'F') : (l.car === n - 1 && l.key[1] === 'R');
      const rearEnd = frontIsMinusZ ? (l.car === n - 1 && l.key[1] === 'R') : (l.car === 0 && l.key[1] === 'F');
      if (frontEnd && l.key[0] === 'h') mat = ctx.headMat;
      if (rearEnd && l.key[0] === 't') mat = ctx.tailMat;
      l.m.material = mat;
    }
  };
  applyLamps(true);
  // smoke
  let puffs = null, puffOpts = null;
  if (type === 'steam' || type === 'diesel' || type === 'railcar') {
    const steam = type === 'steam';
    puffs = makePuffs(ctx, steam ? 0xeeeeef : 0x5a5d61, steam ? 26 : 16, steam ? 0.5 : 0.32);
    cars[0].add(puffs.im);
    puffOpts = steam ? { life: 2.2, up: 3.0, s0: 0.3, s1: 1.45 } : { life: 1.4, up: 2.2, s0: 0.14, s1: 0.6 };
    if (type === 'railcar') { const q = clampProf(T.prof); leadInfo.emitter = new V3(0.45, q.yt + q.crown + 0.65, 0 - 2.5); }
  }
  const rods = leadInfo.rods || null;
  const hoverGroups = [];
  if (T.maglev) cars.forEach(g => { const h = g.getObjectByName('hover'); if (h) hoverGroups.push(h); });
  let time = 0, lastSpeed = 0, doorState = 0, pantoState = 0, headOn = true;
  const model = {
    type, cars, carLen: T.L, gap, eye,
    setDoors(v) {
      doorState = clamp(v, 0, 1);
      const e = doorState < 0.15 ? doorState / 0.15 * 0.1 : 0.1 + (doorState - 0.15) / 0.85 * 0.9;
      for (const d of doors) d.position.z = d.userData.door * e * (T.doorW / 2 - 0.02);
    },
    setPantograph(v) {
      pantoState = clamp(v, 0, 1);
      for (const p of pantos) setPantoGroup(p, pantoState);
    },
    setHeadlights(on) {
      headOn = !!on;
      ctx.headMat.emissiveIntensity = headOn ? 2.4 : 0;
      ctx.headMat.color.set(headOn ? 0xffffff : 0xb8bcb8);
      ctx.tailMat.emissiveIntensity = headOn ? 2.2 : 0;
      ctx.tailMat.color.set(headOn ? 0x7a1010 : 0x4a1210);
    },
    setTailMode(frontIsMinusZ = true) { applyLamps(frontIsMinusZ !== false); },
    update(dt, speedMs = 0) {
      dt = Math.min(dt || 0, 0.1);
      time += dt;
      const ds = speedMs * dt;
      for (const w of wheels) w.rotation.x -= ds / w.userData.wheelR;
      if (rods) updateRods(rods);
      if (puffs) {
        const acc = (speedMs - lastSpeed) / Math.max(dt, 1e-3);
        let rate;
        if (type === 'steam') rate = 1.6 + Math.min(18, Math.abs(speedMs) * 0.75);
        else rate = 1.5 + clamp(acc, 0, 3) * 5 + Math.abs(speedMs) * 0.05;
        updatePuffs(puffs, dt, speedMs, rate, leadInfo.emitter, puffOpts);
      }
      lastSpeed = speedMs;
      if (hoverGroups.length) {
        for (let i = 0; i < hoverGroups.length; i++) hoverGroups[i].position.y = 0.012 * Math.sin(time * 2.2 + i * 0.7);
        ctx.glowMat.emissiveIntensity = (ctx.glow ? 1.8 : 0.9) * (0.82 + 0.18 * Math.sin(time * 9.0));
      } else if (ctx.glow) {
        ctx.glowMat.emissiveIntensity = 1.5 + 0.5 * Math.sin(time * 3.0);
      }
    },
    dispose() {
      for (const g of ctx.own) if (!g.userData.shared) g.dispose();
      for (const m of ctx.ownMats) m.dispose();
      ctx.own.clear();
    },
  };
  model.setDoors(0); model.setPantograph(0); model.setHeadlights(true);
  return model;
}

// ============================================================ characters
const CHAR_MATS = {};
function cm(hex, rough = 0.7, metal = 0) {
  const k = hex + rough + metal;
  if (!CHAR_MATS[k]) { CHAR_MATS[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }); CHAR_MATS[k].userData.shared = true; }
  return CHAR_MATS[k];
}
const CHAR_GEO = {};
function cg(key, fn) { if (!CHAR_GEO[key]) { CHAR_GEO[key] = fn(); CHAR_GEO[key].userData.shared = true; } return CHAR_GEO[key]; }
function limbGeom(r, len) { return cg('limb' + r + ':' + len, () => { const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10); g.translate(0, -len / 2, 0); return g; }); }

export function buildCharacter(opts = {}) {
  const f = opts.gender === 'f';
  const H = f ? 1.65 : 1.72;
  const k = H / 1.72;
  const navy = cm('#1d2a48', 0.75), navyD = cm('#171f36', 0.8), skin = cm('#d9ae8f', 0.6), hair = cm(f ? '#3b2a1f' : '#241c17', 0.55);
  const shoe = cm('#121212', 0.35, 0.2), shirt = cm('#f2f2ee', 0.6), tie = cm('#9c1f2b', 0.5), gold = cm('#d8b04a', 0.3, 0.8), eyeM = cm('#1a1a1a', 0.3), brim = cm('#0e0f12', 0.3, 0.1);
  const root = new THREE.Group(); root.name = 'driver';
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
  const hipY = 0.92 * k;
  const hips = new THREE.Group(); hips.position.y = hipY; root.add(hips);
  add(hips, cg('pelvis', () => new THREE.SphereGeometry(1, 14, 10)), navyD, 0, 0.02, 0, 0.17 * k * (f ? 1.05 : 1), 0.12 * k, 0.12 * k);
  const chest = new THREE.Group(); chest.position.y = 0.06 * k; hips.add(chest);
  const torsoLen = 0.5 * k;
  add(chest, cg('torso', () => { const g = new THREE.CapsuleGeometry(1, 1.3, 6, 14); g.translate(0, 1.15, 0); return g; }), navy, 0, 0, 0, (f ? 0.155 : 0.175) * k, 0.19 * k, 0.115 * k);
  // shirt V + tie
  add(chest, cg('shirtV', () => new THREE.BoxGeometry(1, 1, 1)), shirt, 0, 0.44 * k, -0.1 * k, 0.09 * k, 0.12 * k, 0.02 * k);
  add(chest, cg('tie', () => new THREE.BoxGeometry(1, 1, 1)), tie, 0, 0.38 * k, -0.112 * k, 0.035 * k, 0.16 * k, 0.012 * k);
  add(chest, cg('badgeBox', () => new THREE.BoxGeometry(1, 1, 1)), gold, 0.08 * k, 0.4 * k, -0.11 * k, 0.04 * k, 0.025 * k, 0.01 * k);
  const neckY = 0.5 * k;
  add(chest, limbGeom(0.045, 0.12), skin, 0, neckY + 0.1 * k, 0, k, k, k);
  const head = new THREE.Group(); head.position.y = neckY + 0.17 * k; chest.add(head);
  add(head, cg('head', () => new THREE.SphereGeometry(1, 18, 14)), skin, 0, 0, 0, 0.1 * k, 0.118 * k, 0.108 * k);
  add(head, cg('eye', () => new THREE.SphereGeometry(1, 8, 6)), eyeM, 0.038 * k, 0.012 * k, -0.098 * k, 0.012 * k, 0.014 * k, 0.008 * k);
  add(head, cg('eye', () => new THREE.SphereGeometry(1, 8, 6)), eyeM, -0.038 * k, 0.012 * k, -0.098 * k, 0.012 * k, 0.014 * k, 0.008 * k);
  add(head, cg('hairCap', () => new THREE.SphereGeometry(1, 16, 10, 0, PI * 2, 0, PI * 0.62)), hair, 0, 0.012 * k, 0.012 * k, 0.106 * k, 0.122 * k, 0.114 * k);
  let pony = null;
  if (f) {
    add(head, cg('hairBack', () => { const g = new THREE.CapsuleGeometry(1, 0.8, 4, 12); return g; }), hair, 0, -0.06 * k, 0.05 * k, 0.095 * k, 0.07 * k, 0.07 * k);
    pony = new THREE.Group(); pony.position.set(0, 0.03 * k, 0.11 * k); head.add(pony);
    add(pony, limbGeom(0.04, 0.24), hair, 0, 0, 0.02 * k, k, k, k * 0.9);
    pony.rotation.x = -0.35;
  }
  // cap
  const cap = new THREE.Group(); cap.position.set(0, 0.085 * k, 0); cap.rotation.x = -0.08; head.add(cap);
  add(cap, cg('capBand', () => new THREE.CylinderGeometry(1, 1, 1, 18)), navyD, 0, 0.0, 0, 0.108 * k, 0.05 * k, 0.11 * k);
  add(cap, cg('capTop', () => new THREE.CylinderGeometry(1, 0.86, 1, 18)), navy, 0, 0.05 * k, 0.005 * k, 0.128 * k, 0.05 * k, 0.13 * k);
  add(cap, cg('capBrim', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 16, 1, false, PI * 0.5, PI); return g; }), brim, 0, -0.02 * k, -0.04 * k, 0.1 * k, 0.012 * k, 0.11 * k).rotation.x = 0.18;
  add(cap, cg('capBadge', () => new THREE.CylinderGeometry(1, 1, 1, 6)), gold, 0, 0.03 * k, -0.118 * k, 0.026 * k, 0.012 * k, 0.026 * k).rotation.x = PI / 2;
  // arms
  const arms = [], legs = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * (f ? 0.17 : 0.2) * k, 0.45 * k, 0); chest.add(sh);
    add(sh, limbGeom(0.052, 0.3), navy, 0, 0, 0, k, k, k);
    const el = new THREE.Group(); el.position.y = -0.29 * k; sh.add(el);
    add(el, limbGeom(0.044, 0.27), navy, 0, 0, 0, k, k, k);
    add(el, cg('hand', () => new THREE.SphereGeometry(1, 10, 8)), skin, 0, -0.29 * k, -0.005, 0.042 * k, 0.055 * k, 0.03 * k);
    sh.rotation.z = sx * 0.07;
    arms.push({ sh, el, sx });
    const hp = new THREE.Group(); hp.position.set(sx * 0.09 * k, 0, 0); hips.add(hp);
    add(hp, limbGeom(0.072, 0.46), navyD, 0, 0, 0, k, k, k);
    const kn = new THREE.Group(); kn.position.y = -0.45 * k; hp.add(kn);
    add(kn, limbGeom(0.055, 0.43), navyD, 0, 0, 0, k, k, k);
    add(kn, cg('shoe', () => { const g = new THREE.CapsuleGeometry(1, 1.6, 4, 10); g.rotateX(PI / 2); return g; }), shoe, 0, -0.43 * k, -0.04 * k, 0.05 * k, 0.045 * k, 0.05 * k);
    legs.push({ hp, kn, sx });
  }
  let phase = 0, t = 0, pose = 'stand';
  const api = {
    group: root,
    update(dt, v = 0) {
      dt = Math.min(dt || 0, 0.1);
      t += dt;
      if (pose === 'sit') return;
      v = Math.abs(v);
      const amp = Math.min(1, v / 2.2) * (v > 3.2 ? 0.95 : 0.62);
      phase += dt * (v > 0.05 ? (2 * PI * v / (v > 3.2 ? 2.2 : 1.45)) : 0);
      const s = Math.sin(phase);
      for (const L of legs) {
        const sp = L.sx > 0 ? s : -s;
        L.hp.rotation.x = amp * sp;
        L.kn.rotation.x = -amp * 1.2 * Math.max(0, Math.cos(phase + (L.sx > 0 ? 0 : PI))) - 0.03;
      }
      for (const A of arms) {
        const sp = A.sx > 0 ? -s : s;
        A.sh.rotation.x = amp * 0.85 * sp + (v < 0.05 ? 0.03 * Math.sin(t * 1.3 + A.sx) : 0);
        A.el.rotation.x = 0.12 + amp * 0.45 * (0.5 + 0.5 * sp);
        if (pose === 'wave' && A.sx > 0) { A.sh.rotation.x = -0.2; A.sh.rotation.z = 2.6 + 0.25 * Math.sin(t * 8); A.el.rotation.x = 0.3; }
        else A.sh.rotation.z = A.sx * 0.07;
      }
      const bob = v > 0.05 ? Math.abs(Math.cos(phase)) * 0.035 * amp : 0;
      hips.position.y = hipY + bob - (v > 3.2 ? 0.03 : 0);
      chest.rotation.x = v > 3.2 ? -0.18 : -0.04 * amp;
      chest.scale.y = 1 + 0.012 * Math.sin(t * 1.7);
      chest.rotation.y = 0.08 * amp * s;
      head.rotation.y = -0.06 * amp * s;
      if (pony) { pony.rotation.x = -0.35 - 0.25 * amp * Math.abs(Math.sin(phase)) + 0.05 * Math.sin(t * 1.7); pony.rotation.z = 0.15 * amp * Math.sin(phase); }
    },
    setPose(name = 'stand') {
      pose = name;
      if (name === 'sit') {
        for (const L of legs) { L.hp.rotation.x = 1.5; L.kn.rotation.x = -1.45; }
        for (const A of arms) { A.sh.rotation.x = 0.5; A.el.rotation.x = 0.9; A.sh.rotation.z = A.sx * 0.1; }
        hips.position.y = hipY; chest.rotation.set(0, 0, 0);
      } else { api.update(0.0001, 0); }
    },
  };
  api.update(0.016, 0);
  return api;
}

// ============================================================ passengers
const PASS_CLOTH = ['#3b5b92', '#a23b3b', '#3f7a4d', '#d9a441', '#6b4c8a', '#2f2f33', '#e8e4da', '#4f8fb8', '#c46a3a', '#7a7f86', '#b44e7a', '#5c6b3a'];
const PASS_PANTS = ['#2b3346', '#1f1f22', '#4a4038', '#5b6370', '#33302c', '#6d5a46'];
const PASS_SKIN = ['#e2b896', '#d3a07c', '#c08b67', '#9d6b4c', '#edc7a7'];
const PASS_HAIR = ['#1d1713', '#3a2a1e', '#5a4330', '#7d7469', '#2a2320'];
function passGeoms() {
  return {
    legs: cg('p_legs', () => {
      const a = new THREE.CapsuleGeometry(0.075, 0.7, 3, 8); a.translate(-0.09, 0.45, 0);
      const b = new THREE.CapsuleGeometry(0.075, 0.7, 3, 8); b.translate(0.09, 0.45, 0);
      const B = new Builder(); B.add('x', a, null, '#ffffff'); B.add('x', b, null, '#ffffff'); a.dispose(); b.dispose();
      const g = B.geom('x'); g.deleteAttribute('color'); return g;
    }),
    torso: cg('p_torso', () => { const g = new THREE.CapsuleGeometry(0.19, 0.38, 4, 12); g.scale(1, 1, 0.68); g.translate(0, 1.18, 0); return g; }),
    arms: cg('p_arms', () => {
      const B = new Builder();
      for (const sx of [-1, 1]) { const a = new THREE.CapsuleGeometry(0.05, 0.5, 3, 6); a.rotateZ(sx * 0.12); a.translate(sx * 0.24, 1.15, 0); B.add('x', a, null, '#ffffff'); a.dispose(); }
      const g = B.geom('x'); g.deleteAttribute('color'); return g;
    }),
    head: cg('p_head', () => { const g = new THREE.SphereGeometry(0.11, 14, 10); g.scale(0.92, 1.05, 1); g.translate(0, 1.6, 0); return g; }),
    hair: cg('p_hair', () => { const g = new THREE.SphereGeometry(0.118, 12, 8, 0, PI * 2, 0, PI * 0.58); g.translate(0, 1.615, 0.01); return g; }),
    hairLong: cg('p_hairL', () => {
      const a = new THREE.SphereGeometry(0.12, 12, 8, 0, PI * 2, 0, PI * 0.6); a.translate(0, 1.615, 0.012);
      const b = new THREE.CapsuleGeometry(0.1, 0.16, 3, 10); b.scale(1, 1, 0.7); b.translate(0, 1.5, 0.06);
      const B = new Builder(); B.add('x', a, null, '#ffffff'); B.add('x', b, null, '#ffffff'); a.dispose(); b.dispose();
      const g = B.geom('x'); g.deleteAttribute('color'); return g;
    }),
    pack: cg('p_pack', () => { const g = new THREE.BoxGeometry(0.3, 0.4, 0.16); g.translate(0, 1.2, 0.2); return g; }),
    bag: cg('p_bag', () => { const g = new THREE.BoxGeometry(0.08, 0.3, 0.34); g.translate(0.3, 0.85, 0); return g; }),
  };
}
const PASS_REF = new WeakMap();
export function buildPassenger(seed = 1) {
  const R = rng((seed * 2654435761) >>> 0 || 7);
  const G = passGeoms();
  const g = new THREE.Group(); g.name = 'passenger';
  const h = 1.5 + R() * 0.35;
  const top = PASS_CLOTH[Math.floor(R() * PASS_CLOTH.length)], pants = PASS_PANTS[Math.floor(R() * PASS_PANTS.length)];
  const skin = PASS_SKIN[Math.floor(R() * PASS_SKIN.length)], hair = PASS_HAIR[Math.floor(R() * PASS_HAIR.length)];
  const mk = (geo, hex, r = 0.8) => { const m = new THREE.Mesh(geo, cm(hex, r)); m.castShadow = true; g.add(m); return m; };
  mk(G.legs, pants);
  const torso = mk(G.torso, top);
  mk(G.arms, top);
  mk(G.head, skin, 0.6);
  mk(R() < 0.4 ? G.hairLong : G.hair, hair, 0.55);
  const extra = R();
  if (extra < 0.3) mk(G.pack, PASS_CLOTH[Math.floor(R() * PASS_CLOTH.length)], 0.7);
  else if (extra < 0.5) mk(G.bag, '#4a3a2c', 0.6);
  const s = h / 1.72;
  g.scale.set(s * (0.94 + R() * 0.12), s, s);
  g.userData.height = h;
  PASS_REF.set(g, { torso, base: g.position.y });
  return g;
}
export function passengerSetWalk(group, phase = 0) {
  if (!group) return;
  group.rotation.z = 0.03 * Math.sin(phase);
  group.children.forEach((c, i) => { if (i === 0) c.position.y = 0.02 * Math.abs(Math.sin(phase)); });
}

// ============================================================ station
const KFONT = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic","WenQuanYi Zen Hei",sans-serif';
function canvasTex(w, h, draw) {
  if (!hasDoc()) return null;
  try {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); if (!g) return null;
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  } catch (e) { return null; }
}
function fitFont(g, text, maxW, size, weight = 'bold') {
  let s = size;
  g.font = `${weight} ${s}px ${KFONT}`;
  while (s > 10 && g.measureText(text).width > maxW) { s -= 2; g.font = `${weight} ${s}px ${KFONT}`; }
  return s;
}
function drawSign(g, w, h, name, prev, next, mirrored) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f5fae'; g.fillRect(0, h * 0.68, w, h * 0.32);
  g.fillStyle = '#163f78'; g.fillRect(0, h * 0.68, w, 4);
  g.fillStyle = '#161a22'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fitFont(g, name, w * 0.8, Math.floor(h * 0.42));
  g.fillText(name, w / 2, h * 0.35);
  // current station marker
  g.beginPath(); g.arc(w / 2, h * 0.68, h * 0.06, 0, PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = h * 0.025; g.strokeStyle = '#163f78'; g.stroke();
  g.fillStyle = '#ffffff';
  const sz = Math.floor(h * 0.15);
  const L = mirrored ? (prev ? '◀ ' + prev : '') : (next ? '◀ ' + next : '');
  const Rt = mirrored ? (next ? next + ' ▶' : '') : (prev ? prev + ' ▶' : '');
  g.textAlign = 'left'; fitFont(g, L, w * 0.4, sz); g.fillText(L, w * 0.04, h * 0.84);
  g.textAlign = 'right'; fitFont(g, Rt, w * 0.4, sz); g.fillText(Rt, w * 0.96, h * 0.84);
  g.font = `bold ${Math.floor(h * 0.07)}px ${KFONT}`; g.textAlign = 'left'; g.fillStyle = '#cfe0f5';
  g.fillText(mirrored ? '이전' : '다음', w * 0.045, h * 0.74);
  g.textAlign = 'right'; g.fillText(mirrored ? '다음' : '이전', w * 0.955, h * 0.74);
  g.strokeStyle = '#4b4f56'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
}
export function buildStation(opts = {}) {
  const name = String(opts.name || '기관사역');
  const prev = opts.prev ? String(opts.prev) : '', next = opts.next ? String(opts.next) : '';
  const platLen = opts.platLen || 220;
  const Mt = MAT();
  const group = new THREE.Group(); group.name = 'station:' + name;
  const B = new Builder();
  const PY = 1.1, x0 = 1.75, x1 = 8.75, hl = platLen / 2;
  const own = [];
  // platform body & paving
  B.box('matte', (x0 + x1) / 2, (PY - 0.02) / 2, 0, x1 - x0, PY - 0.02, platLen, '#7c7a75');
  B.box('matte', (x0 + x1) / 2 + 0.15, PY - 0.01, 0, x1 - x0 - 0.3, 0.02, platLen, '#b7b4ac');
  B.box('matte', x0 + 0.15, PY - 0.008, 0, 0.3, 0.03, platLen, '#d9d7d0');
  B.decalX('matte', -1, x0 - 0.002, 0.45, 0, platLen, 0.7, '#4a4946');
  // ends: ramps
  for (const e of [-1, 1]) B.box('matte', (x0 + x1) / 2, PY / 2 - 0.25, e * (hl + 1.5), x1 - x0, PY * 0.5, 3, '#6f6d68', e * 0.12, 0, 0);
  // canopy
  const cz = platLen * 0.3, cy = PY + 3.65;
  B.box('metal', 5.3, cy + 0.08, 0, 7.4, 0.16, cz * 2, '#d8dadc');
  B.box('paint', 1.65, cy - 0.05, 0, 0.12, 0.42, cz * 2, '#2d5aa0');
  B.box('matte', 5.3, cy - 0.005, 0, 7.2, 0.01, cz * 2 - 0.2, '#eceae4');
  const colX = 7.9;
  for (let z = -cz + 4; z <= cz - 4; z += 9) {
    B.cylY('metal', colX, PY + 1.82, z, 0.14, 3.65, '#6f757c', 12);
    B.box('metal', 4.9, cy - 0.15, z, 6.2, 0.22, 0.18, '#6f757c');
    B.box('metal', colX - 0.6, cy - 0.5, z, 1.3, 0.12, 0.12, '#6f757c', 0, 0, 0.55);
  }
  for (let z = -cz + 3; z <= cz - 3; z += 6) B.box('emitX', 4.4, cy - 0.03, z, 0.14, 0.03, 1.6, '#fff6e2');
  // lamp posts outside canopy
  const lampAt = [];
  for (let z = cz + 6; z < hl - 4; z += 14) { lampAt.push(z); lampAt.push(-z); }
  for (const z of lampAt) {
    B.cylY('metal', 8.1, PY + 2.5, z, 0.07, 5.0, '#5d636a', 8);
    B.box('metal', 7.6, PY + 4.95, z, 1.1, 0.07, 0.08, '#5d636a');
    B.box('metal', 7.1, PY + 4.88, z, 0.5, 0.1, 0.22, '#3d4247');
    B.box('emitX', 7.1, PY + 4.82, z, 0.42, 0.02, 0.16, '#fff2d0');
  }
  // benches
  for (let z = -cz + 8; z <= cz - 8; z += 13) {
    if (Math.abs(z - 40) < 4) continue;
    B.box('paint', 7.35, PY + 0.45, z, 0.45, 0.06, 1.8, '#3f6fb0');
    B.box('paint', 7.6, PY + 0.75, z, 0.06, 0.4, 1.8, '#3f6fb0', 0, 0, -0.15);
    for (const dz of [-0.75, 0.75]) B.box('metal', 7.4, PY + 0.22, z + dz, 0.4, 0.44, 0.06, '#50565c');
  }
  // fence
  const bz0 = -16.5, bz1 = 16.5;
  for (let z = -hl; z <= hl; z += 2.5) {
    if (z > bz0 && z < bz1) continue;
    B.box('metal', 8.68, PY + 0.6, z, 0.06, 1.2, 0.06, '#4c5258');
  }
  for (const [a, b] of [[-hl, bz0], [bz1, hl]]) {
    for (const y of [0.45, 1.15]) B.box('metal', 8.68, PY + y, (a + b) / 2, 0.04, 0.05, b - a, '#5b6168');
    B.decalX('matte', -1, 8.66, PY + 0.62, (a + b) / 2, b - a, 1.05, '#8d969c');
  }
  // station building
  const bx0 = 9.5, bx1 = 19.5, bH = 8.2;
  B.box('matte', (bx0 + bx1) / 2, bH / 2, 0, bx1 - bx0, bH, bz1 - bz0, '#d9d2c4');
  B.box('matte', (bx0 + bx1) / 2 - 0.3, bH + 0.15, 0, bx1 - bx0 + 1.2, 0.3, bz1 - bz0 + 1.2, '#4c5259');
  B.box('paint', bx0 - 0.02, PY + 3.0, 0, 0.06, 0.2, bz1 - bz0, '#2d5aa0');
  for (let z = bz0 + 1.8; z < bz1 - 1; z += 2.6) B.decalX('glass', -1, bx0 - 0.01, 5.6, z, 1.8, 1.5, C.glass, 0.04);
  B.decalX('glass', -1, bx0 - 0.01, PY + 1.25, 0, 4.0, 2.5, '#2a3946');
  B.decalX('matte', -1, bx0 - 0.015, PY + 1.25, 0, 0.06, 2.5, '#9aa0a6');
  for (const z of [-6, 6]) B.decalX('glass', -1, bx0 - 0.01, PY + 1.4, z, 2.2, 1.6, C.glass, 0.04);
  // signboards (hanging under the canopy)
  const sW = 2.4, sH = 0.72;
  const signs = [];
  const texF = canvasTex(1024, 308, (g, w, h) => drawSign(g, w, h, name, prev, next, false));
  const texB = canvasTex(1024, 308, (g, w, h) => drawSign(g, w, h, name, prev, next, true));
  const matF = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texF, roughness: 0.5, emissive: 0xffffff, emissiveMap: texF, emissiveIntensity: texF ? 0.25 : 0 });
  const matB = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texB, roughness: 0.5, emissive: 0xffffff, emissiveMap: texB, emissiveIntensity: texB ? 0.25 : 0 });
  own.push(matF, matB); if (texF) own.push(texF); if (texB) own.push(texB);
  const signGeo = new THREE.PlaneGeometry(sW, sH);
  const signGeoB = new THREE.PlaneGeometry(sW, sH); signGeoB.rotateY(PI);
  own.push(signGeo, signGeoB);
  const rotY = -20 * PI / 180;
  for (const z of [-platLen * 0.2, 0, platLen * 0.2]) {
    const sx = 3.4, sy = cy - 0.62;
    const sg = new THREE.Group(); sg.position.set(sx, sy, z); sg.rotation.y = rotY; group.add(sg);
    const mf = new THREE.Mesh(signGeo, matF); mf.position.z = 0.032; sg.add(mf);
    const mb = new THREE.Mesh(signGeoB, matB); mb.position.z = -0.032; sg.add(mb);
    mf.name = 'sign'; mb.name = 'signBack';
    signs.push(mf, mb);
    // frame + hangers (world space, merged)
    const m = mat4(sx, sy, z, 0, rotY, 0, sW + 0.1, sH + 0.1, 0.06);
    B.add('metal', prim('box'), m, '#3a3f45');
    for (const d of [-0.9, 0.9]) {
      const hx = sx + Math.cos(rotY) * d, hz = z - Math.sin(rotY) * d;
      B.cylY('metal', hx, sy + sH / 2 + (cy - sy - sH / 2) / 2, hz, 0.02, cy - sy - sH / 2, '#3a3f45', 6);
    }
  }
  // building name sign
  const bname = /역$/.test(name) ? name : name + '역';
  const texN = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#1b2a44'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitFont(g, bname, w * 0.86, 150); g.fillText(bname, w / 2, h * 0.54);
    g.fillStyle = '#3f7fd6'; g.fillRect(0, h - 14, w, 14);
  });
  const matN = new THREE.MeshStandardMaterial({ color: texN ? 0xffffff : 0x1b2a44, map: texN, emissive: 0xffffff, emissiveMap: texN, emissiveIntensity: texN ? 0.35 : 0, roughness: 0.5 });
  own.push(matN); if (texN) own.push(texN);
  const nGeo = new THREE.PlaneGeometry(8, 2); own.push(nGeo);
  const nm = new THREE.Mesh(nGeo, matN); nm.position.set(bx0 - 0.03, 7.0, 0); nm.rotation.y = -PI / 2; nm.name = 'buildingSign'; group.add(nm);
  // shop kiosk
  const kx = 6, kz = 40;
  const kW = 2.4, kD = 2.6, kH = 2.5;
  B.box('matte', kx, PY + kH / 2, kz, kW, kH, kD, '#f1ede4');
  B.box('paint', kx, PY + kH + 0.08, kz, kW + 0.3, 0.16, kD + 0.3, '#c8462e');
  B.decalX('matte', -1, kx - kW / 2 - 0.005, PY + 1.55, kz, kD - 0.5, 1.0, '#2a2622');
  B.box('paint', kx - kW / 2 - 0.15, PY + 1.0, kz, 0.4, 0.08, kD - 0.3, '#8a5a35');
  B.box('paint', kx - kW / 2 - 0.02, PY + 0.5, kz, 0.04, 1.0, kD - 0.2, '#c8462e');
  for (let i = 0; i < 6; i++) B.box('paint', kx - kW / 2 - 0.42, PY + 2.25, kz - kD / 2 + 0.22 + i * 0.43, 0.9, 0.04, 0.43, i % 2 ? '#ffffff' : '#d94a33', 0, 0, -0.35);
  B.box('emitX', kx - kW / 2 - 0.02, PY + 2.05, kz, 0.02, 0.04, kD - 0.6, '#fff4d8');
  const texS = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#d94a33'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd34d'; g.fillRect(0, h - 16, w, 16);
    // tiny train icon
    g.fillStyle = '#ffffff'; g.fillRect(22, 48, 70, 44); g.fillRect(84, 34, 24, 58);
    g.fillStyle = '#d94a33'; g.fillRect(30, 56, 18, 14); g.fillRect(54, 56, 18, 14);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(38, 100, 10, 0, PI * 2); g.arc(80, 100, 10, 0, PI * 2); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; fitFont(g, '기차 상점', w * 0.7, 84); g.fillText('기차 상점', w * 0.6, h * 0.48);
  });
  const matS = new THREE.MeshStandardMaterial({ color: texS ? 0xffffff : 0xd94a33, map: texS, emissive: 0xffffff, emissiveMap: texS, emissiveIntensity: texS ? 0.3 : 0, roughness: 0.5 });
  own.push(matS); if (texS) own.push(texS);
  const sGeo = new THREE.PlaneGeometry(2.2, 0.68); own.push(sGeo);
  const sm = new THREE.Mesh(sGeo, matS); sm.position.set(kx - kW / 2 - 0.16, PY + kH + 0.5, kz); sm.rotation.y = -PI / 2; sm.name = 'shopSign'; group.add(sm);
  B.box('paint', kx - kW / 2 - 0.12, PY + kH + 0.5, kz, 0.06, 0.76, 2.3, '#2a2622');
  // tactile line (texture with dots if possible)
  const tex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#f2c21b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d9a90e';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(8 + i * 16, 8 + j * 16, 4.5, 0, PI * 2); g.fill(); }
  });
  if (tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, platLen / 0.3); }
  const tMat = new THREE.MeshStandardMaterial({ color: tex ? 0xffffff : 0xf2c21b, map: tex, roughness: 0.75 });
  own.push(tMat); if (tex) own.push(tex);
  const tGeo = new THREE.PlaneGeometry(0.3, platLen); tGeo.rotateX(-PI / 2); own.push(tGeo);
  const tm = new THREE.Mesh(tGeo, tMat); tm.position.set(2.3, PY + 0.004, 0); tm.receiveShadow = true; tm.name = 'tactile'; group.add(tm);
  // emit merged meshes
  const parts = [['matte', Mt.matte, true, true], ['paint', Mt.paint, true, true], ['metal', Mt.metal, true, true], ['glass', Mt.glass, false, false], ['emitX', Mt.emit, false, false]];
  for (const [k, m, cs, rs] of parts) {
    const g = B.geom(k); if (!g) continue;
    own.push(g);
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = cs; mesh.receiveShadow = rs; mesh.name = 'station_' + k;
    group.add(mesh);
  }
  group.userData.dispose = () => { for (const o of own) o.dispose && o.dispose(); };
  return {
    group, platformY: PY,
    bounds: { minX: 2.3, maxX: 8.4, minZ: -hl + 2, maxZ: hl - 2, y: PY },
    shopPos: new V3(kx, PY, kz),
    shopFront: new V3(kx - kW / 2 - 0.9, PY, kz),
    signs,
    dispose: group.userData.dispose,
  };
}

// ============================================================ trees
let TREES = null;
export function makeTreeAssets() {
  if (TREES) return TREES;
  const mat = MAT().foliage;
  const R = rng(99);
  const jitter = (g, amt) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 12.9 + y * 7.1) * Math.cos(z * 9.7 + y * 3.3);
      p.setXYZ(i, x * (1 + n * amt), y * (1 + n * amt * 0.5), z * (1 + n * amt));
    }
    g.computeVertexNormals();
  };
  const tint = (g, base, varAmt) => {
    const c = col(base), p = g.attributes.position, arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = 1 + (Math.sin(p.getX(i) * 31 + p.getY(i) * 17 + p.getZ(i) * 23) * varAmt) + p.getY(i) * 0.08;
      arr[i * 3] = c.r * v; arr[i * 3 + 1] = c.g * v; arr[i * 3 + 2] = c.b * v;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  };
  const blob = (r, x, y, z, sy, base) => {
    const g = new THREE.SphereGeometry(r, 9, 7); jitter(g, 0.16); g.scale(1, sy, 1); g.translate(x, y, z); tint(g, base, 0.12); return g;
  };
  // conifer
  const Bc = new Builder();
  Bc.cylY('t', 0, 0.12, 0, 0.035, 0.24, '#5a3f2b', 8);
  for (const [r, h, y, c] of [[0.3, 0.42, 0.38, '#2f5a34'], [0.24, 0.36, 0.6, '#356640'], [0.16, 0.3, 0.82, '#3c7046']]) {
    const g = new THREE.ConeGeometry(r, h, 10, 2); jitter(g, 0.08); g.translate(0, y, 0); tint(g, c, 0.1); Bc.add('t', g, null); g.dispose();
  }
  const conifer = Bc.geom('t');
  // broadleaf
  const Bb = new Builder();
  Bb.cylY('t', 0, 0.22, 0, 0.04, 0.44, '#5d4330', 8);
  Bb.add('t', prim('cyl6'), mat4(0.06, 0.48, 0, 0, 0, -0.5, 0.02, 0.18, 0.02), '#5d4330');
  for (const [r, x, y, z, c] of [[0.3, 0, 0.66, 0, '#4f7a37'], [0.24, 0.17, 0.56, 0.08, '#5b8a3e'], [0.22, -0.16, 0.6, -0.06, '#46703a'], [0.2, 0.02, 0.84, 0.03, '#5f9244']]) {
    const g = blob(r, x, y, z, 0.9, c); Bb.add('t', g, null); g.dispose();
  }
  const broad = Bb.geom('t');
  // bush
  const Bu = new Builder();
  for (const [r, x, y, z, c] of [[0.5, 0, 0.42, 0, '#4b7438'], [0.38, 0.32, 0.32, 0.1, '#56823f'], [0.36, -0.3, 0.3, -0.08, '#436b34']]) {
    const g = blob(r, x, y, z, 0.8, c); Bu.add('t', g, null); g.dispose();
  }
  const bush = Bu.geom('t');
  // normalize bush height to ~1
  for (const g of [conifer, broad, bush]) { g.computeBoundingBox(); g.userData.shared = true; }
  TREES = { conifer: { geometry: conifer, material: mat }, broad: { geometry: broad, material: mat }, bush: { geometry: bush, material: mat } };
  return TREES;
}
