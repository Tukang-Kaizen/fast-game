// Landmark utama: Monas, Istana Negara, Bundaran HI.
import * as THREE from "three";
import { box, cyl, sphGeo, addSign } from "./materials.js";

export function buildLandmarks(ctx) {
  const { scene, MAT, flags, flickers, circleColliders, vehicleCircles, registerStream, addCollider } = ctx;
  // tabung antar-titik untuk anggota patung/penjaga (bukan kotak)
  function tubeBetween(a, b, r, mat) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, len, 8), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true;
    return m;
  }
// ---------- MONAS ----------
const monas = new THREE.Group(); monas.position.set(-140, 0, -160); scene.add(monas);
registerStream(monas, -140, -160, 34, 24);
// plaza oktagon berundak (bukan kotak 30x30 polos)
const plaza1 = cyl(MAT.stone, 19, 21, 0.9, 0, 0.45, 0, 8); plaza1.rotation.y = Math.PI / 8; monas.add(plaza1);
const plaza2 = cyl(MAT.stone, 13.5, 15, 0.7, 0, 1.15, 0, 8); plaza2.rotation.y = Math.PI / 8; monas.add(plaza2);
monas.add(box(MAT.stone, 18, 1.6, 18, 0, 2.2, 0));
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.6, 42, 4),
  new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.85 }));
shaft.rotation.y = Math.PI / 4; shaft.position.y = 23.8; shaft.castShadow = true; monas.add(shaft);
// shaft lift menonjol di sisi tenggara + celah jendela slit di sisi selatan
const liftShaft = cyl(new THREE.MeshStandardMaterial({ color: 0xcabfa4, roughness: 0.9 }), 0.9, 1.15, 30, 2.1, 17, 1.9, 4);
liftShaft.rotation.y = Math.PI / 4; monas.add(liftShaft);
for (const [wy, wz] of [[12, 2.35], [22, 2.0], [32, 1.68]]) {
  monas.add(box(MAT.dark, 0.5, 1.7, 0.15, 0, wy, wz));
}
const cup = cyl(MAT.gold, 3.4, 2.4, 3.2, 0, 46.2, 0, 16); monas.add(cup);
const cupRing = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.34, 10, 28), MAT.gold);
cupRing.rotation.x = Math.PI / 2; cupRing.position.y = 47.4; cupRing.castShadow = true; monas.add(cupRing);
// pagar tanaman oktagon + 4 tiang bendera di sudut plaza
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  const hx = Math.cos(a) * 20.5, hz = Math.sin(a) * 20.5;
  monas.add(box(MAT.leaf, 15.5, 0.85, 1.1, hx, 0.62, hz, -a + Math.PI / 2));
}
for (const [fx, fz] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
  monas.add(cyl(MAT.dark, 0.07, 0.1, 7.5, fx, 3.75, fz, 6));
  const fg = new THREE.Group(); fg.position.set(fx, 6.8, fz); monas.add(fg);
  fg.add(box(MAT.red, 2.1, 0.5, 0.04, 1.05, 0.25, 0));
  fg.add(box(MAT.white, 2.1, 0.5, 0.04, 1.05, -0.25, 0));
  flags.push(fg);
}
const flameMat = new THREE.MeshStandardMaterial({ color: 0xffc42e, emissive: 0xff9d00, emissiveIntensity: 2.2, roughness: 0.3 });
const flame = new THREE.Mesh(new THREE.ConeGeometry(1.5, 5, 12), flameMat);
flame.position.y = 50.2; monas.add(flame);
flickers.push((t) => { flameMat.emissiveIntensity = 2 + Math.sin(t * 7) * 0.35 + Math.sin(t * 13) * 0.2; });
monas.add(box(MAT.dark, 4, 5, 0.6, 0, 3, 9.2)); // pintu
addSign(monas, "MONAS", "#7a5c00", "#ffe9a8", 9, 2.2, 0, 3.4, 15.3, 0, "MONUMEN NASIONAL");
const monasLight = new THREE.PointLight(0xffc14d, 60, 70, 1.6);
monasLight.position.set(-140, 48, -160); scene.add(monasLight);
addCollider(-140, -160, 20, 20);
circleColliders.push({ x: -140, z: -160, r: 12 });

// ---------- ISTANA NEGARA ----------
const istana = new THREE.Group(); istana.position.set(-28, 0, -204); scene.add(istana);
registerStream(istana, -28, -204, 36, 8);
istana.add(box(MAT.stone, 60, 1, 22, 0, 0.5, 0));
istana.add(box(MAT.white, 52, 10, 13, 0, 6, 0));
istana.add(box(MAT.white, 22, 4, 15, 0, 13, 0));           // blok tengah
istana.add(box(MAT.roofDark, 56, 1.2, 17, 0, 11.4, 0));    // atap
istana.add(box(MAT.roofDark, 24, 1, 17, 0, 15.4, 0));
for (let i = -4; i <= 4; i++) istana.add(cyl(MAT.white, 0.45, 0.5, 9, i * 5.4, 5.5, 8.2, 10)); // tiang serambi
istana.add(box(MAT.dark, 5, 7, 0.5, 0, 4.5, 6.8));          // pintu utama
// jendela fasad berbingkai di antara tiang-tiang serambi
{
  const frameMat = MAT.stone;
  const glassMat2 = new THREE.MeshStandardMaterial({ color: 0x24425e, roughness: 0.25, metalness: 0.4 });
  for (let x = -21.6; x <= 21.6; x += 5.4) {
    if (Math.abs(x) < 3) continue;
    istana.add(box(frameMat, 2.5, 3.5, 0.12, x, 6.8, 6.56));
    istana.add(box(glassMat2, 2.1, 3.1, 0.1, x, 6.8, 6.66));
    istana.add(box(frameMat, 2.5, 1.5, 0.12, x, 10.1, 6.56));
    istana.add(box(glassMat2, 2.1, 1.2, 0.1, x, 10.1, 6.66));
  }
}
// pedimen segitiga di atas pintu utama
{
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-6.5, 0); pedShape.lineTo(6.5, 0); pedShape.lineTo(0, 2.5); pedShape.closePath();
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pedShape, { depth: 1.1, bevelEnabled: false }), MAT.white);
  ped.position.set(0, 11.3, 5.9); ped.castShadow = true;
  istana.add(ped);
}
// kubah kecil (cupola) di blok tengah
istana.add(cyl(MAT.white, 2.3, 2.6, 1.8, 0, 16.8, 0, 14));
{
  const dome = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.4, 14), MAT.roofDark);
  dome.position.y = 18.8; dome.castShadow = true; istana.add(dome);
  const fin = new THREE.Mesh(sphGeo, MAT.gold);
  fin.scale.setScalar(0.4); fin.position.y = 20.2; istana.add(fin);
}
addSign(istana, "ISTANA NEGARA", "#14532d", "#ffffff", 15, 3.2, 0, 9.2, 6.85, 0, "REPUBLIK INDONESIA");
// bendera Merah Putih dari kain bersegmen yang bergelombang ditiup angin
const pole = cyl(MAT.dark, 0.12, 0.16, 17, 16, 8.5, 6, 8); istana.add(pole);
const flag = new THREE.Group(); flag.position.set(16, 16.1, 6); istana.add(flag);
{
  const waves = [];
  for (const [yOff, col] of [[0.45, 0xe70011], [-0.45, 0xffffff]]) {
    const geo = new THREE.PlaneGeometry(3.8, 0.9, 14, 3);
    geo.translate(1.9, 0, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.9 }));
    m.position.y = yOff;
    flag.add(m);
    waves.push({ geo, pos: geo.attributes.position, base: geo.attributes.position.array.slice() });
  }
  flickers.push((t) => {
    for (const wv of waves) {
      for (let i = 0; i < wv.pos.count; i++) {
        const bx = wv.base[i * 3], by = wv.base[i * 3 + 1];
        const amp = bx / 3.8;
        wv.pos.setZ(i, Math.sin(bx * 2.1 + t * 6.5) * 0.16 * amp + Math.sin(by * 3 + t * 4) * 0.04 * amp);
      }
      wv.pos.needsUpdate = true;
      wv.geo.computeVertexNormals();
    }
  });
}
flags.push(flag);
// pagar jeruji besi depan (celah gerbang di tengah) + dua pos jaga + penjaga berseragam
for (let x = -28; x <= 28; x += 1.4) {
  if (Math.abs(x) < 3.2) continue;
  istana.add(cyl(MAT.dark, 0.045, 0.045, 1.7, x, 0.85, 13, 6));
}
istana.add(box(MAT.dark, 58, 0.14, 0.14, 0, 1.72, 13));
istana.add(box(MAT.dark, 58, 0.1, 0.1, 0, 0.9, 13));
for (const px of [-12, 12]) {
  istana.add(box(new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }), 3, 3.4, 3, px, 1.7, 12));
  istana.add(box(MAT.dark, 3.5, 0.35, 3.5, px, 3.55, 12));
  // figur penjaga: torso kerucut, kepala, topi, senapan miring
  const guard = new THREE.Group(); guard.position.set(px * 0.72, 0, 14.6); istana.add(guard);
  const uniform = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.9 });
  const skinM = new THREE.MeshStandardMaterial({ color: 0xc68863, roughness: 0.85 });
  guard.add(tubeBetween(new THREE.Vector3(-0.16, 0, 0), new THREE.Vector3(-0.18, 0.95, 0), 0.1, MAT.dark));
  guard.add(tubeBetween(new THREE.Vector3(0.16, 0, 0), new THREE.Vector3(0.18, 0.95, 0), 0.1, MAT.dark));
  const torsoG = cyl(uniform, 0.2, 0.27, 0.85, 0, 1.35, 0, 10); torsoG.scale.z = 0.72; guard.add(torsoG);
  const headG = new THREE.Mesh(sphGeo, skinM); headG.scale.set(0.21, 0.25, 0.22); headG.position.y = 2.02; guard.add(headG);
  guard.add(cyl(MAT.dark, 0.24, 0.26, 0.16, 0, 2.24, 0, 10));
  guard.add(box(MAT.dark, 0.36, 0.05, 0.24, 0, 2.18, 0.24));
  const rifle = box(MAT.dark, 0.07, 1.15, 0.07, 0.34, 1.35, 0.14); rifle.rotation.z = 0.18; guard.add(rifle);
}
addCollider(-28, -204, 56, 20);
circleColliders.push({ x: -12, z: -192, r: 2 }); // -204+12

// ---------- BUNDARAN HI ----------
const hi = new THREE.Group(); hi.position.set(90, 0, 140); scene.add(hi);
registerStream(hi, 90, 140, 32, 5);
const island = cyl(MAT.stone, 14.5, 14.5, 0.9, 0, 0.45, 0, 40); hi.add(island);
const fountain = cyl(MAT.water, 10, 10, 0.5, 0, 1.05, 0, 32); fountain.castShadow = false; hi.add(fountain);
flickers.push((t) => { fountain.position.y = 1.05 + Math.sin(t * 2.2) * 0.06; });
// semburan air melengkung dari bibir kolam + cincin riak yang berdenyut
{
  const jetMat = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.65, roughness: 0.2 });
  const jets = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 9.4, 1.2, Math.sin(a) * 9.4);
    pivot.rotation.y = -a;
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.5, 7), jetMat);
    jet.position.set(0.75, 0.55, 0);
    jet.rotation.z = -0.85;
    pivot.add(jet);
    hi.add(pivot);
    jets.push(jet);
  }
  flickers.push((t) => {
    const s = 1 + Math.sin(t * 5.2) * 0.16;
    for (const j of jets) j.scale.set(s, 1 + Math.sin(t * 5.2) * 0.22, s);
  });
  for (const [rr, ph] of [[3.2, 0], [6.4, 1.6]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.06, 6, 40),
      new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.7 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.33;
    hi.add(ring);
    flickers.push((t) => { const s = 1 + Math.sin(t * 2.4 + ph) * 0.07; ring.scale.set(s, s, 1); });
  }
}
hi.add(cyl(MAT.stone, 2.8, 3.6, 3, 0, 2.2, 0, 16));
// Patung Penyelamat: figur perunggu beranggotakan tabung (bukan tumpukan kotak)
const fig = new THREE.Group(); fig.position.y = 3.6; hi.add(fig);
{
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  fig.add(tubeBetween(V3(0, 1.95, 0), V3(-0.3, 0.08, 0.06), 0.19, MAT.bronze));   // kaki kiri
  fig.add(tubeBetween(V3(0, 1.95, 0), V3(0.34, 0.08, -0.04), 0.19, MAT.bronze));  // kaki kanan
  const torso = cyl(MAT.bronze, 0.34, 0.25, 1.8, 0, 2.8, 0, 12);
  torso.scale.z = 0.72; fig.add(torso);
  fig.add(tubeBetween(V3(-0.36, 3.55, 0), V3(-0.85, 2.55, 0.08), 0.12, MAT.bronze)); // lengan kiri turun
  fig.add(tubeBetween(V3(0.36, 3.6, 0), V3(1.08, 4.2, 0), 0.12, MAT.bronze));        // lengan kanan terangkat
  fig.add(tubeBetween(V3(1.08, 4.2, 0), V3(1.62, 4.62, 0), 0.1, MAT.bronze));
  const head = new THREE.Mesh(sphGeo, MAT.bronze);
  head.scale.set(0.37, 0.46, 0.39); head.position.y = 4.12; head.castShadow = true; fig.add(head);
  fig.add(cyl(MAT.bronze, 0.2, 0.24, 0.35, 0, 3.82, 0, 10)); // leher
}
const torchBowl = cyl(MAT.gold, 0.46, 0.2, 0.32, 1.72, 4.78, 0, 14); fig.add(torchBowl);
const torchFlame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 10),
  new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0xff8c00, emissiveIntensity: 2.4 }));
torchFlame.position.set(1.72, 5.55, 0); fig.add(torchFlame);
flickers.push((t) => { torchFlame.scale.y = 1 + Math.sin(t * 9) * 0.15; });
// deretan bendera kecil di pulau
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2 + 0.3;
  const fx = Math.cos(a) * 12, fz = Math.sin(a) * 12;
  hi.add(cyl(MAT.dark, 0.07, 0.09, 5, fx, 2.8, fz, 6));
  const fg = new THREE.Group(); fg.position.set(fx, 4.6, fz); fg.rotation.y = -a + Math.PI / 2; hi.add(fg);
  fg.add(box(MAT.red, 1.7, 0.42, 0.04, 0.85, 0.21, 0));
  fg.add(box(MAT.white, 1.7, 0.42, 0.04, 0.85, -0.21, 0));
  flags.push(fg);
}
addSign(hi, "BUNDARAN HI", "#0f2a5c", "#ffffff", 8, 1.8, 0, 2.6, 14.8, 0);
circleColliders.push({ x: 90, z: 140, r: 3.4 });
vehicleCircles.push({ x: 90, z: 140, r: 13.2 });
const hiLight = new THREE.PointLight(0xffd9a0, 50, 60, 1.6);
hiLight.position.set(90, 14, 140); scene.add(hiLight);
// marka putar di sekeliling bundaran
const dashMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
for (let i = 0; i < 40; i++) {
  const a = (i / 40) * Math.PI * 2;
  const d = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.35), dashMat);
  d.rotation.x = -Math.PI / 2; d.rotation.z = -a + Math.PI / 2;
  d.position.set(90 + Math.cos(a) * 27, 0.055, 140 + Math.sin(a) * 27);
  scene.add(d);
  registerStream(d, d.position.x, d.position.z, 5, 0);
}

}
