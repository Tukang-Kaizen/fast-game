// Gedung bernama, pencakar langit koridor Sudirman-Thamrin, properti yang bisa dibeli,
// dan gedung prosedural pengisi kota.
import * as THREE from "three";
import { box, cyl, sphGeo, addSign, signTexture } from "./materials.js";
import { formatRpShort, dist2D } from "../utils.js";
import { PROPERTIES } from "../economy.js";
import { ROAD_DEFS } from "./layout.js";

export function buildBuildings(ctx) {
  const { scene, rng, MAT, bMats, aptMat, glassMat, addCollider, registerStream, flickers } = ctx;
  const propertySigns = {}; // papan DIJUAL -> MILIK KAMU
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c2 });
  // Material lampu beacon atap dipakai bersama (sebelumnya satu material+closure per gedung)
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2 });
  flickers.push((t) => { beaconMat.emissiveIntensity = (Math.sin(t * 2.4) > 0 ? 2.2 : 0.15); });
// ---------- Gedung khusus / pertokoan ----------
function tower(x, z, w, d, h, mat, signText, signBg, signFg, signSub = "") {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const mainMat = mat || bMats[Math.floor(rng() * bMats.length)];
  g.add(box(mainMat, w, h, d, 0, h / 2, 0));
  // pilaster sudut (potongan miring, bukan kotak polos)
  if (w >= 17) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = cyl(trimMat, 0.55, 0.7, h, sx * w / 2, h / 2, sz * d / 2, 4);
      p.rotation.y = Math.PI / 4;
      g.add(p);
    }
  }
  // podium bawah lebih gelap
  g.add(box(MAT.dark, w + 0.5, 3, d + 0.5, 0, 1.5, 0));
  g.add(box(MAT.dark, w + 0.6, 0.7, d + 0.6, 0, h + 0.3, 0));
  // setback: tingkat atas mengecil untuk gedung tinggi (siluet berundak)
  if (h > 32) g.add(box(mainMat, w * 0.68, h * 0.18, d * 0.68, 0, h + h * 0.09, 0));
  // tangki air atap (silinder) + kotak rooftop
  if (rng() < 0.55) {
    g.add(cyl(MAT.dark, 1.1, 1.25, 2, w * 0.26, h + 1.4, -d * 0.2, 10));
    const cap = new THREE.Mesh(sphGeo, MAT.dark);
    cap.scale.set(1.15, 0.5, 1.15); cap.position.set(w * 0.26, h + 2.4, -d * 0.2); g.add(cap);
  }
  if (rng() < 0.5) g.add(box(MAT.dark, w * 0.3, 2, d * 0.3, -w * 0.18, h + 1.2, d * 0.12)); // rooftop
  // kanopi pintu masuk + pintu kaca (depan +Z)
  const canopy = box(MAT.dark, w * 0.52, 0.28, 2.4, 0, 3.4, d / 2 + 1.1);
  canopy.rotation.x = 0.16; g.add(canopy);
  g.add(box(glassMat, w * 0.36, 2.7, 0.18, 0, 1.45, d / 2 + 0.12));
  if (signText) addSign(g, signText, signBg, signFg, Math.min(w * 0.92, 17), 3.4, 0, h * 0.72, d / 2 + 0.12, 0, signSub);
  addCollider(x, z, w + 0.8, d + 0.8);
  registerStream(g, x, z, Math.max(Math.hypot(w, d) / 2, h / 2) + 4, h / 2);
  return g;
}
function lowShop(x, z, w, d, h, color, signText, signBg = "#17324f", signFg = "#ffffff", doorSide = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  g.add(box(mat, w, h, d, 0, h / 2, 0));
  g.add(box(glassMat, w * 0.8, h * 0.45, 0.3, 0, h * 0.38, doorSide * (d / 2 + 0.1)));
  g.add(box(MAT.dark, w + 0.5, 0.5, d + 0.5, 0, h + 0.2, 0));
  if (signText) addSign(g, signText, signBg, signFg, Math.min(w * 0.95, 14), 2.4, 0, h - 0.6, doorSide * (d / 2 + 0.22), doorSide > 0 ? 0 : Math.PI);
  addCollider(x, z, w + 0.6, d + 0.6);
  registerStream(g, x, z, Math.max(Math.hypot(w, d) / 2, h / 2) + 4, h / 2);
  return g;
}
function stall(x, z, color, signText, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  g.add(box(MAT.white, 4.4, 2.2, 3, 0, 1.1, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 4),
    new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  roof.rotation.y = Math.PI / 4; roof.position.y = 3; roof.castShadow = true; g.add(roof);
  g.add(box(MAT.trunk, 4.6, 0.9, 0.7, 0, 0.85, 1.9));
  addSign(g, signText, "#7c2d12", "#ffffff", 4.2, 1, 0, 2.5, 1.65, 0);
  addCollider(x, z, 4.8, 3.6);
  registerStream(g, x, z, 8, 1.8);
  return g;
}
function house(x, z, ry, wallColor, roofColor) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const mat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.95 });
  g.add(box(mat, 9, 3.4, 8, 0, 1.7, 0));
  // atap pelana (prisma segitiga diekstrusi) — seperti rumah asli, bukan piramida
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-5.1, 0); roofShape.lineTo(5.1, 0); roofShape.lineTo(0, 2.7); roofShape.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 8.8, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 1 }));
  roof.position.set(0, 3.35, -4.4); roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
  // teras depan: dua tiang + kanopi miring
  g.add(cyl(trimMat, 0.12, 0.14, 2.6, -2.6, 1.3, 5.4, 8));
  g.add(cyl(trimMat, 0.12, 0.14, 2.6, 2.6, 1.3, 5.4, 8));
  const porch = box(MAT.roofDark, 6.4, 0.18, 2, 0, 2.85, 4.9);
  porch.rotation.x = 0.22; g.add(porch);
  g.add(box(MAT.dark, 1.6, 2.4, 0.3, 0, 1.2, 4.05));
  g.add(box(glassMat, 2, 1.4, 0.2, -2.6, 2, 4.05));
  g.add(box(glassMat, 2, 1.4, 0.2, 2.6, 2, 4.05));
  // pagar halaman
  g.add(box(MAT.stone, 12, 0.9, 0.3, 0, 0.45, 7));
  g.add(box(MAT.stone, 0.3, 0.9, 13, -6, 0.45, 0.5));
  g.add(box(MAT.stone, 0.3, 0.9, 13, 6, 0.45, 0.5));
  const c = Math.abs(Math.sin(ry)) > 0.5 ? 12 : 9;
  const cc = Math.abs(Math.sin(ry)) > 0.5 ? 9 : 12;
  addCollider(x, z, c, cc);
  registerStream(g, x, z, 11, 2.5);
  return g;
}

// Mal & toko bernama
tower(38, 92, 42, 28, 17, new THREE.MeshStandardMaterial({ color: 0xb08d6a, roughness: 0.85 }), "GRAND HI MALL", "#7c2d12", "#ffe9c9", "PLAZA INDONESIA");
tower(148, 92, 40, 26, 21, new THREE.MeshStandardMaterial({ color: 0x6b7f96, roughness: 0.8 }), "PLAZA SUDIRMAN", "#0f2a5c", "#ffffff", "SHOPPING • KULINER");
lowShop(52, 22, 20, 13, 8, 0xe8e2d4, "KANTOR KURIR", "#124a7a");
lowShop(148, -48, 22, 14, 9, 0xd9c9a8, "PROPERTI JAKARTA", "#14532d");
lowShop(152, 268, 26, 12, 7, 0xcfd8e3, "SHOWROOM MOBIL & MOTOR", "#7f1d1d");
lowShop(-158, 24, 18, 12, 7, 0xf1f5f9, "KLINIK SEHAT", "#b91c1c");
{ // bengkel: garasi terbuka
  const g = new THREE.Group(); g.position.set(238, 0, 204); scene.add(g);
  registerStream(g, 238, 204, 18, 3.5);
  g.add(box(new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 }), 24, 7, 14, 0, 3.5, 0));
  g.add(box(MAT.dark, 18, 4.2, 0.4, 0, 2.1, -7.1));
  addSign(g, "BENGKEL PAK HAJI", "#451a03", "#ffd60a", 15, 3, 0, 6.2, -7.3, Math.PI, "BELI KENDARAAN • SERVIS");
  addCollider(238, 204, 24.6, 14.6);
}
{ // pos polisi
  const g = new THREE.Group(); g.position.set(52, 0, -66); scene.add(g);
  registerStream(g, 52, -66, 12, 3);
  g.add(box(new THREE.MeshStandardMaterial({ color: 0x2b4c8f, roughness: 0.9 }), 13, 5.5, 10, 0, 2.75, 0));
  g.add(box(MAT.dark, 13.5, 0.5, 10.5, 0, 5.7, 0));
  addSign(g, "POS POLISI", "#172554", "#ffffff", 11, 2.2, 0, 4.6, 5.2, 0, "MONAS • MELAYANI 24 JAM");
  addCollider(52, -66, 13.6, 10.6);
}
{ // stasiun Menteng
  const g = new THREE.Group(); g.position.set(212, 0, 26); scene.add(g);
  registerStream(g, 212, 26, 16, 4);
  g.add(box(new THREE.MeshStandardMaterial({ color: 0xe7ddc8, roughness: 0.9 }), 22, 6, 12, 0, 3, 0));
  const r = new THREE.Mesh(new THREE.ConeGeometry(13, 3.4, 4), MAT.roofDark);
  r.rotation.y = Math.PI / 4; r.scale.set(1.15, 1, 0.65); r.position.y = 7.6; r.castShadow = true; g.add(r);
  addSign(g, "STASIUN MENTENG", "#7f1d1d", "#ffffff", 15, 2.6, 0, 5.1, 6.2, 0, "KRL • COMMUTER LINE");
  addCollider(212, 26, 22.6, 12.6);
}
stall(-188, -110, 0xd90429, "WARUNG MONAS", 0);          // makan di taman Monas
stall(40, 192, 0x2a9d8f, "KAFE BUNDARAN HI", Math.PI);  // dekat HI (menghadap utara)
stall(128, 84, 0xff9f1c, "RISOLE & KOPI", Math.PI);     // depan Plaza Sudirman

// Deretan pencakar langit koridor Sudirman–Thamrin (lewati persimpangan & landmark)
for (let z = -152; z <= 302; z += 27) {
  const nearVeteran = z > -38 && z < -2;
  const nearMenteng = z > 36 && z < 64;
  const nearSouth = z > 216 && z < 244;
  // sisi barat (x=56)
  if (!nearVeteran && !nearMenteng && !nearSouth && !(z > 74 && z < 112) && !(z > 96 && z < 186) && !(z > 6 && z < 38)) {
    tower(56, z, 19 + rng() * 4, 17 + rng() * 3, 24 + rng() * 36, null);
  }
  // sisi timur (x=124)
  if (!nearVeteran && !nearMenteng && !nearSouth && !(z > 66 && z < 218) && !(z > 248)) {
    tower(124, z, 19 + rng() * 4, 17 + rng() * 3, 24 + rng() * 36, null);
  }
}

// ---------- Properti yang bisa dibeli ----------
const propertySpots = {
  "kos-monaz":     { x: -206, z: -210, doorX: -206, doorZ: -196 },
  "apt-sudirman":  { x: 138, z: 290, doorX: 138, doorZ: 276 },
  "apt-menteng":   { x: 236, z: -62, doorX: 236, doorZ: -48 },
  "rumah-tebet":   { x: -176, z: 202, doorX: -176, doorZ: 214 },
  "rumah-menteng": { x: 272, z: 96, doorX: 272, doorZ: 108 },
  "apt-kuningan":  { x: -88, z: 330, doorX: -88, doorZ: 316 },
  "rumah-kemayoran": { x: 252, z: -292, doorX: 252, doorZ: -280 },
};
// kos + apartemen (gedung) dan rumah
tower(-206, -210, 18, 14, 12, aptMat);
tower(138, 290, 24, 20, 34, aptMat);            // apartemen Sudirman
tower(236, -62, 22, 18, 26, aptMat);            // apartemen Menteng
house(-176, 202, Math.PI, 0xf3e5c8, 0x9a3412);   // rumah Tebet (pintu selatan)
house(272, 96, Math.PI, 0xe8f0e2, 0x475569);     // rumah Menteng
tower(-88, 330, 22, 18, 28, aptMat);            // apartemen Kuningan
house(252, -292, Math.PI, 0xfef3c7, 0x7c2d12);  // rumah Kemayoran
// rumah-rumah tetangga
house(-206, 196, Math.PI, 0xfde68a, 0x7c2d12);
house(-146, 202, Math.PI, 0xdbeafe, 0x334155);
house(244, 96, Math.PI, 0xfce7f3, 0x9a3412);
house(-240, 96, 0, 0xe2e8f0, 0x7c2d12);
house(292, 150, Math.PI / 2, 0xfef3c7, 0x475569);
house(-188, 150, 0, 0xd1fae5, 0x9a3412);

// Papan DIJUAL di tiap properti
for (const p of PROPERTIES) {
  const s = propertySpots[p.id];
  if (!s) continue;
  const g = new THREE.Group(); g.position.set(s.doorX + 6, 0, s.doorZ + 2); scene.add(g);
  registerStream(g, s.doorX + 6, s.doorZ + 2, 7, 1.5);
  g.add(cyl(MAT.dark, 0.09, 0.09, 2.6, -1.2, 1.3, 0, 6));
  g.add(cyl(MAT.dark, 0.09, 0.09, 2.6, 1.2, 1.3, 0, 6));
  const tex = signTexture("DIJUAL", "#b91c1c", "#ffffff", formatRpShort(p.price));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7),
    new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
  board.position.y = 2.2; board.rotation.y = 0.25; board.castShadow = true; g.add(board);
  propertySigns[p.id] = { mesh: board, x: s.doorX, z: s.doorZ, name: p.name, type: p.type };
}
function setPropertyOwned(id) {
  const s = propertySigns[id];
  if (!s) return;
  const tex = signTexture("MILIK KAMU", "#14532d", "#ffffff", s.type.toUpperCase());
  s.mesh.material.map = tex; s.mesh.material.needsUpdate = true;
}

// ---------- Distrik perluasan: Gambir, Tanah Abang, Kuningan, Glodok ----------
{ // Stasiun Gambir: aula panjang + menara jam + kanopi peron miring
  const g = new THREE.Group(); g.position.set(-150, 0, -354); scene.add(g);
  g.add(box(new THREE.MeshStandardMaterial({ color: 0xe8dcc3, roughness: 0.9 }), 48, 9, 16, 0, 4.5, 0));
  g.add(box(MAT.roofDark, 50, 0.8, 18, 0, 9.3, 0));
  const canopy = box(MAT.roofDark, 44, 0.35, 6, 0, 7.2, 10.5);
  canopy.rotation.x = 0.28; g.add(canopy);
  for (let i = -3; i <= 3; i++) g.add(cyl(trimMat, 0.16, 0.18, 6.5, i * 6, 3.25, 12.6, 8));
  // menara jam di ujung timur
  g.add(box(new THREE.MeshStandardMaterial({ color: 0xe8dcc3, roughness: 0.9 }), 9, 17, 9, 27, 8.5, 0));
  const troof = new THREE.Mesh(new THREE.ConeGeometry(7, 4.5, 4), MAT.roofDark);
  troof.rotation.y = Math.PI / 4; troof.position.set(27, 19.2, 0); troof.castShadow = true; g.add(troof);
  const clockFace = cyl(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8899aa, emissiveIntensity: 0.35 }), 2.6, 2.6, 0.3, 27, 14.5, 4.7, 20);
  clockFace.rotation.x = Math.PI / 2; g.add(clockFace);
  addSign(g, "STASIUN GAMBIR", "#7f1d1d", "#ffffff", 20, 3.4, 0, 7.6, 8.15, 0, "KRL • KERETA JABODETABEK");
  addCollider(-150, -354, 56, 18);
  registerStream(g, -150, -354, 34, 8);
}
{ // Pasar Tanah Abang: aula raksasa + atap gergaji (sawtooth) khas pasar tekstil
  const g = new THREE.Group(); g.position.set(-330, 0, 194); scene.add(g);
  g.add(box(new THREE.MeshStandardMaterial({ color: 0xb4653a, roughness: 0.95 }), 58, 9, 36, 0, 4.5, 0));
  for (let i = 0; i < 4; i++) {
    const cx = -21 + i * 14;
    const r1 = box(MAT.roofDark, 8.6, 0.35, 37, cx - 3.2, 11.2, 0); r1.rotation.z = 0.62; g.add(r1);
    const r2 = box(MAT.roofDark, 8.6, 0.35, 37, cx + 3.2, 11.2, 0); r2.rotation.z = -0.62; g.add(r2);
  }
  addSign(g, "PASAR TANAH ABANG", "#7c2d12", "#ffffff", 24, 4, 0, 7.4, -18.2, Math.PI, "GROSIR TEKSTIL TERBESAR");
  addCollider(-330, 194, 59, 37);
  registerStream(g, -330, 194, 38, 7);
}
tower(94, 398, 34, 22, 30, null, "KUNINGAN CITY", "#581c87", "#ffffff", "MALL • OFFICE • APARTEMEN");
lowShop(-140, 348, 18, 12, 7, 0xf1f5f9, "KLINIK KUNINGAN", "#b91c1c");
stall(-168, -318, 0x059669, "WARUNG GAMBIR", 0);
stall(-314, 74, 0xd97706, "WARUNG TANAH ABANG", 0);
stall(128, 352, 0xdb2777, "KAFE KUNINGAN", Math.PI);
// ruko Glodok: jejeran rumah toko sempit menghadap Jalan Daan Mogot
{
  const cols = [0xfde68a, 0xfbcfe8, 0xbfdbfe, 0xd9f99d, 0xfed7aa, 0xe9d5ff];
  for (let i = 0; i < 6; i++) house(-456, -138 + i * 23, Math.PI / 2, cols[i], 0x7c2d12);
}

// ---------- Pencakar langit & gedung kota (prosedural, hindari jalan/landmark) ----------
const reserved = [
  { minX: -385, maxX: -328, minZ: -345, maxZ: 385 },       // sungai Ciliwung barat (jembatan = jalan yang motong)
  { minX: 44, maxX: 136, minZ: -290, maxZ: 330 },          // koridor Thamrin–Sudirman + trotoar
  { minX: -250, maxX: 50, minZ: -250, maxZ: -70 },         // taman Monas + loop
  { minX: 40, maxX: 140, minZ: 90, maxZ: 190 },            // Bundaran HI
  { minX: -290, maxX: 296, minZ: -30, maxZ: -10 },         // Veteran
  { minX: -90, maxX: 320, minZ: 42, maxZ: 58 },            // Menteng
  { minX: -280, maxX: 320, minZ: 221, maxZ: 239 },         // selatan
  { minX: 181, maxX: 199, minZ: -120, maxZ: 240 },         // Rasuna Said
  { minX: -128, maxX: -112, minZ: -70, maxZ: 230 },        // Karet
  { minX: -248, maxX: -232, minZ: -20, maxZ: 260 },        // barat jauh
  { minX: 8, maxX: 66, minZ: 74, maxZ: 110 },              // Grand HI Mall
  { minX: 124, maxX: 172, minZ: 76, maxZ: 108 },           // Plaza Sudirman
  { minX: 220, maxX: 256, minZ: 194, maxZ: 214 },          // bengkel
  { minX: 134, maxX: 170, minZ: 258, maxZ: 278 },          // showroom
  { minX: -216, maxX: -196, minZ: -220, maxZ: -200 },      // kos
  { minX: 222, maxX: 250, minZ: -74, maxZ: -50 },          // apt Menteng
  { minX: 120, maxX: 156, minZ: 276, maxZ: 304 },          // apt Sudirman
  { minX: 38, maxX: 66, minZ: -74, maxZ: -58 },            // pos polisi
  { minX: 40, maxX: 64, minZ: 12, maxZ: 32 },              // kantor kurir
  { minX: 134, maxX: 162, minZ: -58, maxZ: -38 },          // properti
  { minX: 198, maxX: 226, minZ: 18, maxZ: 34 },            // stasiun
  { minX: -170, maxX: -140, minZ: 190, maxZ: 222 },        // rumah Tebet + tetangga
  { minX: 232, maxX: 288, minZ: 84, maxZ: 122 },           // rumah Menteng + tetangga
];
// semua jalan (termasuk perluasan) otomatis ter-reserve
for (const [cx, cz, w, d] of ROAD_DEFS) {
  reserved.push({ minX: cx - w / 2 - 4, maxX: cx + w / 2 + 4, minZ: cz - d / 2 - 4, maxZ: cz + d / 2 + 4 });
}
reserved.push(
  { minX: -178, maxX: -122, minZ: -368, maxZ: -342 },  // Stasiun Gambir
  { minX: -362, maxX: -298, minZ: 170, maxZ: 218 },    // Pasar Tanah Abang
  { minX: 68, maxX: 120, minZ: 382, maxZ: 416 },       // Kuningan City
  { minX: -478, maxX: -438, minZ: -158, maxZ: -14 },   // ruko Glodok
  { minX: -104, maxX: -72, minZ: 314, maxZ: 346 },     // apartemen Kuningan
  { minX: 238, maxX: 266, minZ: -306, maxZ: -278 },    // rumah Kemayoran
  { minX: -180, maxX: -100, minZ: -366, maxZ: -318 },  // warung Gambir + ojol base
);
const placed = [];
function overlaps(a, list, pad = 3) {
  return list.some(b => a.minX < b.maxX + pad && a.maxX > b.minX - pad && a.minZ < b.maxZ + pad && a.maxZ > b.minZ - pad);
}
let attempts = 0, built = 0;
while (built < 240 && attempts < 3000) {
  attempts++;
  const w = 15 + rng() * 17, d = 15 + rng() * 15;
  const x = -508 + rng() * 1016, z = -498 + rng() * 1012;
  const rect = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
  if (overlaps(rect, reserved, 2) || overlaps(rect, placed, 5)) continue;
  // makin dekat koridor Sudirman–Thamrin makin tinggi
  const distCenter = dist2D(x, z, 90, 120);
  let h = 8 + rng() * 12;
  if (distCenter < 190) h = 18 + rng() * 42;
  if (Math.abs(x - 90) < 80 && z > -80 && z < 320) h = 24 + rng() * 44;
  if (dist2D(x, z, 90, 370) < 175 || dist2D(x, z, -150, -330) < 155 || dist2D(x, z, 300, -160) < 150) h = 18 + rng() * 34;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const pMat = bMats[Math.floor(rng() * bMats.length)];
  g.add(box(pMat, w, h, d, 0, h / 2, 0));
  g.add(box(MAT.dark, w + 0.5, 0.6, d + 0.5, 0, h + 0.25, 0));
  // podium bawah + setback atas + tangki air: siluet tidak lagi satu kotak polos
  g.add(box(MAT.dark, w + 0.4, 2.8, d + 0.4, 0, 1.4, 0));
  if (h > 26 && rng() < 0.7) g.add(box(pMat, w * 0.7, Math.min(9, h * 0.16), d * 0.7, 0, h + Math.min(9, h * 0.16) / 2, 0));
  if (rng() < 0.5) g.add(cyl(MAT.dark, 1, 1.15, 1.9, w * 0.24, h + 1.2, -d * 0.18, 10));
  if (h > 34 && rng() < 0.6) {
    g.add(box(MAT.dark, w * 0.25, 2.2, d * 0.25, 0, h + 1.4, 0));
    const beacon = new THREE.Mesh(sphGeo, beaconMat);
    beacon.scale.setScalar(0.35); beacon.position.set(0, h + 2.8, 0); g.add(beacon);
  }
  addCollider(x, z, w + 0.7, d + 0.7);
  registerStream(g, x, z, Math.max(Math.hypot(w, d) / 2, h / 2) + 4, h / 2);
  placed.push(rect);
  built++;
}

  return { propertySpots, setPropertyOwned };
}
