// Jaringan jalan: segmen aspal/trotoar + marka, bundaran HI, taman Monas & pagar tanaman.
// Tiap segmen (±44m) terdaftar ke streaming POV kamera.
import * as THREE from "three";
import { dist2D } from "../utils.js";
import { ROAD_DEFS } from "./layout.js";
import { box, cyl } from "./materials.js";

export function buildRoads(ctx) {
  const { scene, MAT, registerStream, addCollider, circleColliders } = ctx;
// ---------- jalan ----------
const roads = []; // {minX,maxX,minZ,maxZ} untuk cek on-road
// Geometri & material marka dipakai bersama semua segmen (hemat memori GPU)
const dashMat = new THREE.MeshLambertMaterial({ color: 0xf5f5f0 });
const dashGeoX = new THREE.PlaneGeometry(3.2, 0.35);
const dashGeoZ = new THREE.PlaneGeometry(0.35, 3.2);
function road(cx, cz, w, d) {
  // Jalan dipecah jadi segmen ~44m supaya bisa di-stream per arah kamera:
  // segmen di belakang kamera di-unload, yang di depan baru di-load.
  const alongX = w > d;
  const len = alongX ? w : d;
  const across = alongX ? d : w;
  const segCount = Math.max(1, Math.ceil(len / 44));
  const segLen = len / segCount;
  let firstAsphalt = null;
  for (let i = 0; i < segCount; i++) {
    const off = -len / 2 + segLen * (i + 0.5);
    const scx = alongX ? cx + off : cx;
    const scz = alongX ? cz : cz + off;
    const segR = Math.hypot(segLen, across + 3) / 2 + 3;
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? segLen + 0.05 : w + 3, alongX ? d + 3 : segLen + 0.05), MAT.sidewalk);
    sw.rotation.x = -Math.PI / 2; sw.position.set(scx, 0.015, scz); sw.receiveShadow = true;
    scene.add(sw); registerStream(sw, scx, scz, segR, 0);
    const r = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? segLen + 0.05 : w, alongX ? d : segLen + 0.05), MAT.asphalt);
    r.rotation.x = -Math.PI / 2; r.position.set(scx, 0.04, scz); r.receiveShadow = true;
    scene.add(r); registerStream(r, scx, scz, segR, 0);
    if (!firstAsphalt) firstAsphalt = r;
    // kurb trotoar di kedua tepi segmen
    for (const sgn of [-1, 1]) {
      const curb = alongX
        ? box(MAT.stone, segLen, 0.22, 0.3, scx, 0.11, cz + sgn * (d / 2 + 1.4))
        : box(MAT.stone, 0.3, 0.22, segLen, cx + sgn * (w / 2 + 1.4), 0.11, scz);
      scene.add(curb); registerStream(curb, curb.position.x, curb.position.z, segR, 0.1);
    }
    // tutup manhole sesekali (detail jalan kota)
    if (i % 3 === 1) {
      const mh = cyl(MAT.dark, 0.55, 0.55, 0.05, scx + (alongX ? 0 : across * 0.22), 0.06, scz + (alongX ? across * 0.22 : 0), 14);
      mh.castShadow = false;
      scene.add(mh); registerStream(mh, mh.position.x, mh.position.z, 3, 0);
    }
  }
  // marka tengah (per garis, ikut ter-stream; geometri dummy dipakai bersama)
  for (let s = -len / 2 + 5; s < len / 2 - 4; s += 8) {
    const dash = new THREE.Mesh(alongX ? dashGeoX : dashGeoZ, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(alongX ? cx + s : cx, 0.055, alongX ? cz : cz + s);
    scene.add(dash);
    registerStream(dash, dash.position.x, dash.position.z, 5, 0);
  }
  roads.push({ minX: cx - w / 2 - 2, maxX: cx + w / 2 + 2, minZ: cz - d / 2 - 2, maxZ: cz + d / 2 + 2 });
  return firstAsphalt;
}

for (const [cx, cz, w, d] of ROAD_DEFS) road(cx, cz, w, d);

// ---------- detail jalan: zebra cross, median, sungai, flyover ----------
const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8f8f2, roughness: 0.85 });
function zebra(cx, cz, roadDir /* 'ns' jalan utara-selatan, 'ew' jalan timur-barat */) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
  for (let o = -7; o <= 7; o += 2) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(roadDir === "ns" ? 0.65 : 3.2, roadDir === "ns" ? 3.2 : 0.65), stripeMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(roadDir === "ns" ? o : 0, 0.062, roadDir === "ns" ? 0 : o);
    s.receiveShadow = true;
    g.add(s);
  }
  registerStream(g, cx, cz, 11, 0);
}
// zebra di persimpangan utama (kedua sisi jalan yang menyeberang)
zebra(90, -33, "ns"); zebra(90, -7, "ns");       // Thamrin x Veteran
zebra(90, 37, "ns"); zebra(90, 63, "ns");        // Thamrin x Menteng
zebra(90, 213, "ns"); zebra(90, 247, "ns");      // Sudirman x Selatan
zebra(74, -20, "ew"); zebra(106, -20, "ew");     // Veteran x Thamrin (sisi barat/timur)
zebra(190, 37, "ns"); zebra(190, -33, "ns");     // Rasuna x Menteng & Veteran
zebra(90, -104, "ns");                           // Thamrin x Medan Merdeka Selatan

// median beton Thamrin-Sudirman (dengan semak), bolong di persimpangan & Bundaran HI
for (let z = -168; z <= 335; z += 11) {
  if (z > -34 && z < -6) continue;
  if (z > 34 && z < 66) continue;
  if (z > 92 && z < 188) continue;
  if (z > 218 && z < 242) continue;
  const g = new THREE.Group(); g.position.set(90, 0, z); scene.add(g);
  g.add(box(MAT.stone, 0.8, 0.4, 10.4, 0, 0.2, 0));
  const bush = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), MAT.leaf3 || MAT.leaf);
  bush.scale.set(0.55, 0.45, 3.4); bush.position.y = 0.62; bush.castShadow = true; g.add(bush);
  registerStream(g, 90, z, 8, 0.3);
  addCollider(90, z, 1.1, 10.4);
}

// Sungai Ciliwung (pita air berkelok di barat) + bantaran beton
{
  const riverMat = new THREE.MeshStandardMaterial({ color: 0x2d7ea8, roughness: 0.3, transparent: true, opacity: 0.92 });
  for (let z = -345; z <= 385; z += 23) {
    const x = -356 + Math.sin(z * 0.012) * 16;
    const ang = Math.atan2(Math.cos(z * 0.012) * 0.012 * 16, 1);
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ang; scene.add(g);
    const water = box(riverMat, 27, 0.1, 23.6, 0, 0.03, 0);
    water.castShadow = false; g.add(water);
    g.add(box(MAT.stone, 2.6, 0.55, 23.6, -15, 0.28, 0));
    g.add(box(MAT.stone, 2.6, 0.55, 23.6, 15, 0.28, 0));
    registerStream(g, x, z, 20, 0);
  }
  // jembatan: jalan yang menyeberang sungai dapat dek + railing
  for (const [zc, roadW] of [[-330, 16], [160, 12], [320, 12], [370, 16]]) {
    const g = new THREE.Group(); g.position.set(-356, 0, zc); scene.add(g);
    const deck = box(MAT.stone, 34, 0.14, roadW + 1, 0, 0.1, 0);
    deck.castShadow = false; g.add(deck);
    g.add(box(MAT.dark, 34, 0.5, 0.25, 0, 0.55, -(roadW / 2 + 0.3)));
    g.add(box(MAT.dark, 34, 0.5, 0.25, 0, 0.55, roadW / 2 + 0.3));
    registerStream(g, -356, zc, 24, 0.5);
  }
}

// Flyover Sudirman Selatan: dek layang + pilar di tepi jalan + ramp naik/turun
{
  const conc = new THREE.MeshStandardMaterial({ color: 0xb9b3a6, roughness: 0.95 });
  for (let z = 254; z <= 348; z += 20) {
    const g = new THREE.Group(); g.position.set(90, 0, z); scene.add(g);
    g.add(box(conc, 15, 0.7, 20.6, 0, 7.2, 0));                       // dek
    g.add(box(conc, 0.45, 0.95, 20.6, -7.1, 7.95, 0));                // barrier kiri
    g.add(box(conc, 0.45, 0.95, 20.6, 7.1, 7.95, 0));                 // barrier kanan
    g.add(box(conc, 16.5, 0.8, 1.4, 0, 6.5, 0));                      // balok penopang
    for (const sx of [-7.9, 7.9]) {
      g.add(cyl(conc, 0.62, 0.8, 6.6, sx, 3.3, 0, 12));               // pilar
      circleColliders.push({ x: 90 + sx, z, r: 0.9 });
    }
    registerStream(g, 90, z, 17, 4);
  }
  // ramp utara (naik dari z=230) & selatan (turun ke z=374)
  const rampN = box(conc, 13, 0.6, 26, 90, 3.4, 241); rampN.rotation.x = -0.3; scene.add(rampN);
  registerStream(rampN, 90, 241, 18, 3);
  const rampS = box(conc, 13, 0.6, 26, 90, 3.4, 361); rampS.rotation.x = 0.3; scene.add(rampS);
  registerStream(rampS, 90, 361, 18, 3);
}

// Bundaran HI: jalan melingkar
const ringRoad = new THREE.Mesh(new THREE.RingGeometry(14.5, 39, 48), MAT.asphalt);
ringRoad.rotation.x = -Math.PI / 2; ringRoad.position.set(90, 0.04, 140); ringRoad.receiveShadow = true;
scene.add(ringRoad); registerStream(ringRoad, 90, 140, 44, 0);
const ringWalk = new THREE.Mesh(new THREE.RingGeometry(39, 43, 48), MAT.sidewalk);
ringWalk.rotation.x = -Math.PI / 2; ringWalk.position.set(90, 0.02, 140); ringWalk.receiveShadow = true;
scene.add(ringWalk); registerStream(ringWalk, 90, 140, 46, 0);
roads.push({ minX: 90 - 41, maxX: 90 + 41, minZ: 140 - 41, maxZ: 140 + 41 });

function isOnRoad(x, z) {
  if (dist2D(x, z, 90, 140) < 42) return true;
  return roads.some(r => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
}

// ---------- Taman Monas (di dalam loop Medan Merdeka) ----------
const park = new THREE.Mesh(new THREE.PlaneGeometry(244, 140), MAT.parkGrass);
park.rotation.x = -Math.PI / 2; park.position.set(-100, 0.012, -160); park.receiveShadow = true;
scene.add(park);
// jalan setapak taman (salib)
[[-100, -160, 230, 8], [-100, -160, 8, 130]].forEach(([x, z, w, d]) => {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.sidewalk);
  p.rotation.x = -Math.PI / 2; p.position.set(x, 0.025, z); p.receiveShadow = true; scene.add(p);
});
// pagar tanaman keliling taman, celah di tengah tiap sisi
function hedge(x, z, w, d) {
  // dipecah per ~28m agar ikut ter-stream per arah kamera
  const alongX = w >= d;
  const len = alongX ? w : d;
  const thick = alongX ? d : w;
  const count = Math.max(1, Math.ceil(len / 28));
  const segLen = len / count;
  for (let i = 0; i < count; i++) {
    const off = -len / 2 + segLen * (i + 0.5);
    const sx = alongX ? x + off : x;
    const sz = alongX ? z : z + off;
    const m = box(MAT.leaf, alongX ? segLen + 0.05 : thick, 0.9, alongX ? thick : segLen + 0.05, sx, 0.45, sz);
    scene.add(m);
    registerStream(m, sx, sz, segLen / 2 + 2, 0.5);
  }
}
hedge(-100, -226, 110, 1.2); hedge(-45, -226, 130, 1.2); // utara (celah di Istana)
hedge(-100, -94, 244, 1.2);
hedge(-226, -160, 1.2, 140); hedge(26, -160, 1.2, 140);
// ditutup celah masuk di tengah sisi selatan & timur ditambah di bawah

  ctx.roads = roads;
  return { isOnRoad };
}
