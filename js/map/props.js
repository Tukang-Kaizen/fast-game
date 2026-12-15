// Properti jalan: pohon taman & trotoar, lampu jalan.
import * as THREE from "three";
import { box, cyl, sphGeo, addSign } from "./materials.js";
import { dist2D } from "../utils.js";

export function buildProps(ctx) {
  const { scene, MAT, rng, isOnRoad, circleColliders, registerStream, flickers } = ctx;
// ---------- Pohon & lampu jalan ----------
const icoGeo = new THREE.IcosahedronGeometry(1, 1);
// Geometri tiang lampu melengkung dipakai bersama semua lampu (dibangun sekali)
const lampPoleGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0.3, 0),
  new THREE.Vector3(0, 3.2, 0),
  new THREE.Vector3(0.1, 4.9, 0),
  new THREE.Vector3(0.8, 5.5, 0),
  new THREE.Vector3(1.7, 5.6, 0),
]), 10, 0.075, 6);
const leafMats = [MAT.leaf, MAT.leaf2, MAT.leaf3];
function tube(a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, len, 7), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  return m;
}
function tree(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  g.rotation.y = rng() * Math.PI * 2;
  scene.add(g);
  const trunk = cyl(MAT.trunk, 0.13, 0.27, 2.7, 0, 1.35, 0, 8);
  trunk.rotation.z = (rng() - 0.5) * 0.07;
  g.add(trunk);
  // 2 cabang miring dari puncak batang (optimasi: cukup untuk siluet pohon)
  for (let i = 0; i < 2; i++) {
    const a = (i / 3) * Math.PI * 2 + rng() * 0.6;
    g.add(tube(
      new THREE.Vector3(0, 2.4, 0),
      new THREE.Vector3(Math.cos(a) * 1.25, 3.9, Math.sin(a) * 1.25),
      0.08, MAT.trunk));
  }
  // kanopi: gugusan icosahedron pipih tak beraturan (bukan satu bola)
  const clusters = [
    [0, 4.5, 0, 2.0, 1.5, 2.0],
    [1.15, 3.9, 0.4, 1.3, 1.0, 1.3],
    [-1.1, 4.0, -0.5, 1.25, 1.0, 1.2],
    [0.3, 5.2, -0.9, 1.3, 1.05, 1.3],
  ];
  for (const [cx, cy, cz, sx, sy, sz] of clusters) {
    const c = new THREE.Mesh(icoGeo, leafMats[Math.floor(rng() * leafMats.length)]);
    c.position.set(cx, cy, cz);
    c.scale.set(sx * (0.85 + rng() * 0.35), sy * (0.85 + rng() * 0.35), sz * (0.85 + rng() * 0.35));
    c.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    c.castShadow = true;
    g.add(c);
  }
  registerStream(g, x, z, 6 * s + 2, 4 * s);
  circleColliders.push({ x, z, r: 0.5 * s });
}
function palm(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  g.rotation.y = rng() * Math.PI * 2;
  scene.add(g);
  // batang melengkung dari 5 segmen menyempit
  for (let i = 0; i < 5; i++) {
    const seg = cyl(MAT.trunk, 0.15 - i * 0.015, 0.19 - i * 0.015, 1.15, i * 0.24, 0.55 + i * 1.05, 0, 8);
    seg.rotation.z = -0.2;
    g.add(seg);
  }
  const topX = 1.25, topY = 5.7;
  for (let i = 0; i < 8; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(topX, topY, 0);
    pivot.rotation.y = (i / 8) * Math.PI * 2 + rng() * 0.3;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.24, 3.1, 5), leafMats[Math.floor(rng() * leafMats.length)]);
    frond.position.set(1.35, 0.25, 0);
    frond.rotation.z = -1.95 + rng() * 0.25;
    frond.scale.set(1, 1, 0.32);
    frond.castShadow = true;
    pivot.add(frond);
    g.add(pivot);
  }
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(sphGeo, MAT.trunk);
    nut.scale.setScalar(0.17);
    nut.position.set(topX + (rng() - 0.5) * 0.4, topY - 0.2, (rng() - 0.5) * 0.4);
    g.add(nut);
  }
  registerStream(g, x, z, 6 * s + 2, 4 * s);
  circleColliders.push({ x, z, r: 0.5 * s });
}
function lamp(x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  g.add(cyl(MAT.dark, 0.16, 0.26, 0.6, 0, 0.3, 0, 9)); // dudukan melebar
  // tiang melengkung mulus — geometri bersama (lampPoleGeo), dibangun sekali
  const pole = new THREE.Mesh(lampPoleGeo, MAT.dark);
  pole.castShadow = true;
  g.add(pole);
  const housing = box(MAT.dark, 0.85, 0.14, 0.36, 1.85, 5.62, 0);
  g.add(housing);
  const head = new THREE.Mesh(sphGeo, MAT.lampHead);
  head.scale.set(0.4, 0.13, 0.2); head.position.set(1.85, 5.5, 0); g.add(head);
  registerStream(g, x, z, 6, 2.8);
  circleColliders.push({ x, z, r: 0.35 });
}
// lampu lalu lintas (siklus merah-kuning-hijau tersinkron)
const tlRed = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
const tlYel = new THREE.MeshStandardMaterial({ color: 0xffc42e, emissive: 0xffaa00, emissiveIntensity: 0.2 });
const tlGrn = new THREE.MeshStandardMaterial({ color: 0x2eff6a, emissive: 0x12cc44, emissiveIntensity: 0.2 });
flickers.push((t) => {
  const p = t % 9;
  tlRed.emissiveIntensity = p < 4 ? 2.4 : 0.15;
  tlYel.emissiveIntensity = p >= 4 && p < 5 ? 2.4 : 0.15;
  tlGrn.emissiveIntensity = p >= 5 ? 2.4 : 0.15;
});
function trafficLight(x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  g.add(cyl(MAT.dark, 0.1, 0.16, 4.8, 0, 2.4, 0, 9));
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.5, 0), new THREE.Vector3(0.7, 4.85, 0), new THREE.Vector3(1.9, 4.9, 0),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 8, 0.06, 6), MAT.dark));
  g.add(box(MAT.dark, 0.44, 1.25, 0.32, 1.9, 4.05, 0));
  const cols = [tlRed, tlYel, tlGrn];
  cols.forEach((m, i) => {
    const bulb = cyl(m, 0.135, 0.135, 0.08, 1.9, 4.45 - i * 0.4, 0.19, 12);
    bulb.rotation.x = Math.PI / 2;
    bulb.castShadow = false;
    g.add(bulb);
  });
  registerStream(g, x, z, 6, 2.6);
  circleColliders.push({ x, z, r: 0.4 });
}
function bench(x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 });
  for (let i = 0; i < 3; i++) g.add(box(wood, 2, 0.07, 0.15, 0, 0.48, -0.16 + i * 0.18));
  for (let i = 0; i < 2; i++) {
    const b = box(wood, 2, 0.14, 0.06, 0, 0.78 + i * 0.24, -0.3 - i * 0.03);
    b.rotation.x = -0.18; g.add(b);
  }
  for (const sx of [-0.85, 0.85]) {
    g.add(box(MAT.dark, 0.12, 0.48, 0.5, sx, 0.24, 0));
    g.add(box(MAT.dark, 0.12, 0.5, 0.12, sx, 0.72, -0.28));
  }
  registerStream(g, x, z, 3.5, 0.6);
}
function busStop(x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const steel = new THREE.MeshStandardMaterial({ color: 0x5b6572, roughness: 0.5, metalness: 0.6 });
  for (const sx of [-2.2, 2.2]) for (const sz of [-0.7, 0.7]) g.add(cyl(steel, 0.06, 0.06, 2.7, sx, 1.35, sz, 8));
  const roof = box(steel, 5.2, 0.1, 2, 0, 2.85, 0);
  roof.rotation.x = 0.1; g.add(roof);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.15, transparent: true, opacity: 0.45 });
  g.add(box(glass, 4.8, 1.5, 0.06, 0, 1.55, -0.72));
  g.add(box(new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 }), 3.6, 0.09, 0.4, 0, 0.55, -0.3));
  addSign(g, "HALTE BUSWAY", "#0f2a5c", "#ffffff", 2.6, 0.65, -1.6, 2.2, 0.78, 0);
  registerStream(g, x, z, 5, 1.6);
  circleColliders.push({ x, z, r: 1.2 });
}
function billboard(x, z, ry, text, bg = "#7f1d1d", fg = "#ffffff") {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  for (const sx of [-3.2, 3.2]) g.add(cyl(MAT.dark, 0.16, 0.22, 7.5, sx, 3.75, 0, 9));
  g.add(box(MAT.dark, 9.4, 3.2, 0.3, 0, 8.2, 0));
  addSign(g, text, bg, fg, 9, 2.9, 0, 8.2, 0.18, 0);
  registerStream(g, x, z, 9, 6);
  circleColliders.push({ x: x - Math.cos(ry) * 3.2, z: z + Math.sin(ry) * 3.2, r: 0.5 });
  circleColliders.push({ x: x + Math.cos(ry) * 3.2, z: z - Math.sin(ry) * 3.2, r: 0.5 });
}
// pohon taman Monas
for (let i = 0; i < 46; i++) {
  const x = -218 + rng() * 236, z = -218 + rng() * 116;
  if (dist2D(x, z, -140, -160) < 22 || dist2D(x, z, -28, -204) < 34) continue;
  if (Math.abs(x + 100) < 6 || Math.abs(z + 160) < 6) continue; // jalur taman
  tree(x, z, 0.9 + rng() * 0.7);
}
// pohon pinggir jalan utama + Veteran + selatan
for (let z = -170; z <= 315; z += 24) {
  if (z > 95 && z < 185) continue; // area HI
  if (!isOnRoad(72, z + 6) && rng() < 0.85) tree(71 + rng() * 2, z + rng() * 4, 0.85 + rng() * 0.4);
  if (rng() < 0.85) tree(111 + rng() * 2, z + 10 + rng() * 4, 0.85 + rng() * 0.4);
}
for (let x = -300; x <= 310; x += 30) {
  if (rng() < 0.6) tree(x + rng() * 8, -34 + rng() * 3, 0.9);
  if (rng() < 0.6) tree(x + rng() * 8, 243 + rng() * 3, 0.9);
}
// lampu jalan
for (let z = -160; z <= 310; z += 34) {
  lamp(78, z, Math.PI / 2);
  lamp(102, z + 17, -Math.PI / 2);
}
for (let x = -220; x <= 24; x += 36) { lamp(x, -224, 0); lamp(x + 12, -96, Math.PI); }
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  lamp(90 + Math.cos(a) * 45, 140 + Math.sin(a) * 45, -a);
}

// ---------- penempatan baru: palem, lampu lalu lintas, bangku, halte, billboard ----------
// palem di plaza Monas & sekeliling Bundaran HI
palm(-172, -122, 1.05); palm(-108, -122, 0.95); palm(-172, -198, 1.1); palm(-60, -150, 0.9);
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + 0.39;
  palm(90 + Math.cos(a) * 49, 140 + Math.sin(a) * 49, 0.95);
}
// lampu lalu lintas di sudut persimpangan utama
trafficLight(79, -31, Math.PI / 2); trafficLight(101, -31, -Math.PI / 2);
trafficLight(79, -9, Math.PI / 2); trafficLight(101, -9, -Math.PI / 2);
trafficLight(79, 36, Math.PI / 2); trafficLight(101, 63, -Math.PI / 2);
trafficLight(79, 216, Math.PI / 2); trafficLight(101, 244, -Math.PI / 2);
trafficLight(178, 38, Math.PI / 2); trafficLight(202, 38, -Math.PI / 2);
// bangku taman Monas (menghadap jalur) & Bundaran HI
bench(-185, -166, 0); bench(-140, -166, 0); bench(-95, -166, 0);
bench(-185, -154, Math.PI); bench(-95, -154, Math.PI);
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2 + 0.5;
  bench(90 + Math.cos(a) * 47, 140 + Math.sin(a) * 47, -a + Math.PI / 2);
}
// halte busway strategis
busStop(72, 120, Math.PI / 2);
busStop(108, -60, -Math.PI / 2);
busStop(0, -33, Math.PI);
busStop(-180, -176, Math.PI);
busStop(-322, 40, Math.PI);   // Tanah Abang (sisi barat jalan x=-300 -> menghadap timur: ry disesuaikan bawah)
busStop(140, -318, 0);        // Kemayoran
// billboard iklan di jalan-jalan utama perluasan
billboard(220, -318, 0, "JAKARTA KOTA KITA");
billboard(-180, 358, Math.PI, "KUNINGAN CITY");
billboard(418, -120, -Math.PI / 2, "GLODOK HERITAGE", "#92400e");
billboard(-418, 120, Math.PI / 2, "TANAH ABANG GROSIR", "#7c2d12");
billboard(300, 308, 0, "CIPINANG • MATRAMAN", "#14532d");
// pohon + lampu pinggir jalan distrik baru
for (let x = -500; x <= 500; x += 38) {
  if (rng() < 0.7 && Math.abs(x - 90) > 14) tree(x + rng() * 8, -320, 0.95);
  if (rng() < 0.7 && Math.abs(x - 90) > 14) tree(x + rng() * 8, 380, 0.95);
  if (x % 76 === 0) { lamp(x, -320, Math.PI); lamp(x + 30, 382, 0); }
}
for (let z = -320; z <= 360; z += 42) {
  if (rng() < 0.65) tree(420, z + rng() * 10, 0.95);
  if (rng() < 0.65 && !(z > -155 && z < -5)) tree(-452, z + rng() * 10, 0.95); // lewati deretan ruko Glodok
  if (z % 84 === 0) { lamp(420, z, -Math.PI / 2); lamp(-452, z + 30, Math.PI / 2); }
}

}
