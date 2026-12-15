// Kendaraan: sepeda, motor, mobil, taksi, angkot, mobil polisi.
// Fisika arcade sederhana + AI rute untuk lalu lintas & polisi patroli.
import * as THREE from "three";
import { clamp, lerp, wrapAngle, collideAABB, collideCircles } from "./utils.js";

export const SPECS = {
  sepeda: { label: "Sepeda", maxSpeed: 10, accel: 8, brake: 16, turn: 2.4, radius: 1.0, seatY: 1.05, steerSeatZ: -0.1, stealTime: 0.7, cruise: 7 },
  motor:  { label: "Motor", maxSpeed: 27, accel: 17, brake: 24, turn: 2.0, radius: 1.15, seatY: 0.95, steerSeatZ: -0.15, stealTime: 1.2, cruise: 17 },
  mobil:  { label: "Mobil", maxSpeed: 34, accel: 13, brake: 26, turn: 1.45, radius: 2.15, seatY: 0.95, stealTime: 2.4, cruise: 20 },
  taxi:   { label: "Taksi", maxSpeed: 32, accel: 12, brake: 26, turn: 1.45, radius: 2.15, seatY: 0.95, stealTime: 2.8, cruise: 19 },
  angkot: { label: "Angkot", maxSpeed: 22, accel: 9.5, brake: 22, turn: 1.3, radius: 2.3, seatY: 1.15, steerSeatZ: -0.4, stealTime: 2.6, cruise: 15 },
  polisi: { label: "Mobil Polisi", maxSpeed: 37, accel: 17, brake: 30, turn: 1.6, radius: 2.15, seatY: 0.95, stealTime: 99, cruise: 21 },
};

const CAR_COLORS = [0xd90429, 0x1d4ed8, 0xe5e7eb, 0x111827, 0x0ea5a4, 0xf59e0b, 0x7c3aed, 0x16a34a, 0xf8fafc, 0x92400e];
const MOTOR_COLORS = [0xd90429, 0x1d4ed8, 0x111827, 0xf59e0b, 0x16a34a, 0xe5e7eb];

function textSpriteTex(text, bg, fg) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
  g.fillStyle = fg; g.font = "900 34px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function signPanel(text, bg, fg, w, h) {
  const tex = textSpriteTex(text, bg, fg);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7, side: THREE.DoubleSide }));
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function bx(mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(boxGeo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function tubeBetween(a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 7), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  return m;
}

function makeWheel(radius, width, tireMat, hubMat) {
  // ban torus + pelek cakram + jeruji palang (bukan silinder pejal)
  const pivot = new THREE.Group();
  pivot.rotation.order = "YXZ";
  const tube = width * 0.48;
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - tube, tube, 10, 22), tireMat);
  tire.rotation.y = Math.PI / 2; tire.castShadow = true;
  pivot.add(tire);
  if (hubMat) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width * 0.45, 18), hubMat);
    rim.rotation.z = Math.PI / 2; pivot.add(rim);
    for (let i = 0; i < 2; i++) {
      const spoke = bx(hubMat, width * 0.62, radius * 1.25, 0.055, 0, 0, 0);
      spoke.rotation.x = (i / 3) * Math.PI;
      pivot.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.05, 10), hubMat);
    hub.rotation.z = Math.PI / 2; pivot.add(hub);
  }
  return pivot;
}

// Bodi kendaraan diekstrusi dari profil samping asli (kap miring, kaca miring,
// atap) dengan bevel kecil — jauh dari kesan tumpukan kotak.
// points: [[bujur (depan +), tinggi], ...] membentuk satu loop tertutup.
function extrudeProfile(points, width, mat, bevel = 0.05) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const depth = Math.max(0.06, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1,
  });
  geo.rotateY(-Math.PI / 2); // sumbu ekstrusi (Z) -> lebar kendaraan (X), profil -> bujur (Z)
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  geo.translate(-(bb.min.x + bb.max.x) / 2, 0, 0);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function buildCarBody(type, color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x18344a, roughness: 0.12, metalness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.8 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 1 });
  const hub = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.3, metalness: 0.7 });
  const wheels = [], frontPivots = [];

  function addWheels(trackHalf, wheelbaseHalf, len, r) {
    [[-trackHalf, wheelbaseHalf], [trackHalf, wheelbaseHalf], [-trackHalf, -wheelbaseHalf], [trackHalf, -wheelbaseHalf]].forEach(([x, z], i) => {
      const w = makeWheel(r, 0.32, tire, hub);
      w.position.set(x, r, z); g.add(w); wheels.push({ pivot: w, r });
      if (i < 2) frontPivots.push(w);
    });
    void len;
  }
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffedb0, emissiveIntensity: 1.8 });
  function headlights(x1, x2, y, z) {
    [-1, 1].forEach(s => {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), headlightMat);
      hl.position.set(s * (x1 || x2), y, z); g.add(hl);
    });
  }

  function addSedanBody() {
    // bodi bawah: profil samping dengan kap depan menurun & bagasi belakang
    g.add(extrudeProfile(
      [[-2.15, 0.38], [-2.12, 0.92], [-1.35, 1.0], [1.1, 0.98], [1.92, 0.88], [2.18, 0.64], [2.1, 0.38]],
      1.82, paint, 0.06));
    // kabin kaca: kaca depan & belakang miring mengikuti profil
    g.add(extrudeProfile(
      [[-1.32, 0.96], [-0.92, 1.44], [-0.2, 1.51], [0.7, 1.49], [1.16, 0.98]],
      1.6, glass, 0.05));
    // panel atap sewarna bodi
    g.add(extrudeProfile(
      [[-0.88, 1.46], [-0.18, 1.55], [0.66, 1.52], [0.8, 1.45], [-0.74, 1.42]],
      1.64, paint, 0.035));
    // rok samping gelap + lengkung roda (cakram gelap di belakang roda)
    g.add(bx(dark, 1.8, 0.2, 2.5, 0, 0.42, 0));
    for (const sx of [-1, 1]) for (const sz of [-1.45, 1.45]) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 18), dark);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(sx * 0.93, 0.42, sz);
      g.add(arch);
    }
    // grille + bumper depan/belakang + plat nomor
    g.add(bx(dark, 1.05, 0.18, 0.08, 0, 0.74, 2.19));
    g.add(bx(dark, 1.8, 0.26, 0.3, 0, 0.5, 2.08));
    g.add(bx(dark, 1.8, 0.26, 0.3, 0, 0.5, -2.08));
    g.add(bx(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }), 0.52, 0.17, 0.05, 0, 0.52, 2.24));
    // handle pintu & spion
    for (const sx of [-1, 1]) {
      g.add(bx(dark, 0.04, 0.05, 0.22, sx * 0.94, 1.04, 0.55));
      g.add(bx(dark, 0.04, 0.05, 0.22, sx * 0.94, 1.04, -0.45));
      const stalk = tubeBetween(new THREE.Vector3(sx * 0.82, 1.18, 0.78), new THREE.Vector3(sx * 1.02, 1.3, 0.82), 0.03, paint);
      g.add(stalk);
      const mir = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), paint);
      mir.scale.set(0.05, 0.11, 0.19); mir.position.set(sx * 1.04, 1.32, 0.82);
      mir.castShadow = true; g.add(mir);
    }
    // lampu belakang merah pipih
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xcc1111, emissiveIntensity: 1.2 });
    for (const sx of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), tailMat);
      tl.scale.set(0.3, 0.11, 0.07); tl.position.set(sx * 0.62, 0.86, -2.16);
      g.add(tl);
    }
  }

  if (type === "mobil" || type === "polisi") {
    addSedanBody();
    headlights(0.62, 0.62, 0.82, 2.14);
    addWheels(0.88, 1.45, 4.3, 0.37);
    if (type === "polisi") {
      const whitePaint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
      for (const sx of [-1, 1]) g.add(bx(whitePaint, 0.05, 0.44, 2.5, sx * 0.96, 0.8, -0.1));
      // light bar: dua kubah lampu merah & biru di atas atap
      g.add(bx(dark, 1.25, 0.12, 0.38, 0, 1.62, -0.1));
      for (const [sx, col, em] of [[-0.32, 0xff2a2a, 0xdd1111], [0.32, 0x2563eb, 0x1144dd]]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8),
          new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: 1.7 }));
        dome.scale.set(0.3, 0.16, 0.2); dome.position.set(sx, 1.72, -0.1);
        g.add(dome);
      }
      const sign = signPanel("POLISI", "#172554", "#ffffff", 1.5, 0.38);
      sign.position.set(0.99, 0.82, -0.1); sign.rotation.y = Math.PI / 2; g.add(sign);
      const sign2 = sign.clone(); sign2.position.x = -0.99; sign2.rotation.y = -Math.PI / 2; g.add(sign2);
    }
  } else if (type === "taxi") {
    addSedanBody();
    headlights(0.62, 0.62, 0.82, 2.14);
    addWheels(0.88, 1.45, 4.3, 0.37);
    // garis catur hitam-putih di samping bodi
    const chkB = new THREE.MeshStandardMaterial({ color: 0x111827 });
    const chkW = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
    for (let i = 0; i < 7; i++) {
      const m = i % 2 ? chkW : chkB;
      g.add(bx(m, 0.04, 0.2, 0.36, 0.97, 0.74, -1.5 + i * 0.5));
      g.add(bx(m, 0.04, 0.2, 0.36, -0.97, 0.74, -1.5 + i * 0.5));
    }
    // tanda taksi atap: kubah pipih menyala + tulisan samping
    const top = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2b0, emissiveIntensity: 0.85 }));
    top.scale.set(0.52, 0.2, 0.26); top.position.set(0, 1.74, -0.1); top.castShadow = true;
    g.add(top);
    const sign = signPanel("TAKSI", "#111827", "#ffd60a", 0.9, 0.24);
    sign.position.set(0.53, 1.75, -0.1); sign.rotation.y = Math.PI / 2; g.add(sign);
    const sign2 = sign.clone(); sign2.position.x = -0.53; sign2.rotation.y = -Math.PI / 2; g.add(sign2);
  } else if (type === "angkot") {
    const green = new THREE.MeshStandardMaterial({ color: color ?? 0x16a34a, roughness: 0.5, metalness: 0.3 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.6 });
    const lightGlass = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.2, metalness: 0.3 });
    // bodi van satu profil: belakang tegak, atap datar, kaca depan miring ke hidung pendek
    g.add(extrudeProfile(
      [[-2.3, 0.4], [-2.32, 1.82], [-2.08, 2.02], [1.02, 2.05], [1.6, 1.3], [2.16, 1.06], [2.3, 0.68], [2.26, 0.4]],
      1.9, green, 0.07));
    // strip atas krem mengikuti profil atap
    g.add(extrudeProfile(
      [[-2.31, 1.58], [-2.32, 1.84], [-2.06, 2.04], [1.0, 2.07], [1.28, 1.6]],
      1.94, cream, 0.04));
    // pita kaca samping + kaca depan miring + garis kuning pemisah trayek
    for (const sx of [-1, 1]) {
      g.add(bx(lightGlass, 0.05, 0.52, 3.3, sx * 0.98, 1.52, -0.45));
      g.add(bx(new THREE.MeshStandardMaterial({ color: 0xffd60a, roughness: 0.6 }), 0.04, 0.07, 3.6, sx * 0.98, 1.18, -0.35));
      // lengkung roda gelap
      for (const sz of [-1.55, 1.55]) {
        const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.07, 18), dark);
        arch.rotation.z = Math.PI / 2; arch.position.set(sx * 0.96, 0.44, sz);
        g.add(arch);
      }
    }
    const windshield = bx(lightGlass, 1.68, 0.78, 0.06, 0, 1.62, 1.34);
    windshield.rotation.x = 0.68; g.add(windshield);
    g.add(bx(dark, 1.8, 0.3, 0.35, 0, 0.48, 2.28));
    g.add(bx(dark, 1.8, 0.3, 0.35, 0, 0.48, -2.28));
    g.add(bx(dark, 1.05, 0.16, 0.08, 0, 0.92, 2.28));
    headlights(0.66, 0.66, 0.98, 2.3);
    addWheels(0.9, 1.55, 4.6, 0.38);
    const sign = signPanel("ANGKOT 08", "#14532d", "#ffd60a", 1.7, 0.42);
    sign.position.set(0, 2.14, 1.12); sign.rotation.x = -0.35; g.add(sign);
    const roofSign = signPanel("MENTENG–HI", "#111827", "#ffffff", 1.6, 0.35);
    roofSign.position.set(0, 2.26, 0.35); roofSign.rotation.x = -0.12; g.add(roofSign);
  }
  return { group: g, wheels, frontPivots };
}

function buildMotor(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.8 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 1 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.25, metalness: 0.8 });
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // fairing depan diekstrusi mengikuti profil tameng motor matic
  g.add(extrudeProfile(
    [[-0.98, 0.42], [-0.92, 0.82], [-0.4, 0.94], [0.3, 0.8], [0.58, 1.08], [0.76, 1.02], [0.78, 0.68], [0.66, 0.42]],
    0.38, paint, 0.045));
  // tangki membulat (ellipsoid pipih) + jok step memanjang
  const tank = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), paint);
  tank.scale.set(0.21, 0.17, 0.44); tank.position.set(0, 0.92, -0.08); tank.castShadow = true; g.add(tank);
  const seat = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), dark);
  seat.scale.set(0.2, 0.1, 0.42); seat.position.set(0, 0.97, -0.55); seat.castShadow = true; g.add(seat);
  // dek kaki karet, blok mesin membulat, knalpot chrome ke belakang
  g.add(bx(dark, 0.36, 0.08, 0.55, 0, 0.36, 0.22));
  const engine = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), dark);
  engine.scale.set(0.19, 0.2, 0.3); engine.position.set(0, 0.48, -0.05); engine.castShadow = true; g.add(engine);
  g.add(tubeBetween(V3(0.16, 0.4, 0.05), V3(0.19, 0.52, -0.7), 0.045, chrome));
  const muffler = cylMesh(0.085, 0.095, 0.5, chrome, 0.2, 0.53, -0.78);
  g.add(muffler);
  function cylMesh(r1, r2, h, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 12), mat);
    m.rotation.x = Math.PI / 2; m.position.set(x, y, z); m.castShadow = true;
    return m;
  }
  // garpu depan ganda + setang + handgrip + spion bertangkai
  for (const sx of [-0.07, 0.07]) {
    g.add(tubeBetween(V3(sx, 1.18, 0.52), V3(sx, 0.34, 0.85), 0.032, chrome));
  }
  g.add(tubeBetween(V3(-0.32, 1.3, 0.48), V3(0.32, 1.3, 0.48), 0.032, chrome));
  for (const sx of [-1, 1]) {
    g.add(tubeBetween(V3(sx * 0.24, 1.3, 0.48), V3(sx * 0.36, 1.3, 0.48), 0.045, dark));
    g.add(tubeBetween(V3(sx * 0.3, 1.32, 0.48), V3(sx * 0.42, 1.52, 0.44), 0.018, chrome));
    const mir = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), chrome);
    mir.scale.set(0.15, 0.1, 0.035); mir.position.set(sx * 0.44, 1.55, 0.44);
    g.add(mir);
  }
  // lampu utama lonjong + lampu rem belakang
  const hl = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffedb0, emissiveIntensity: 2 }));
  hl.scale.set(0.14, 0.11, 0.09); hl.position.set(0, 1.04, 0.72); g.add(hl);
  const tl = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xcc1111, emissiveIntensity: 1.3 }));
  tl.scale.set(0.13, 0.08, 0.06); tl.position.set(0, 0.84, -0.98); g.add(tl);
  // spakbor depan mengikuti lengkung roda
  const fender = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 8, 16, Math.PI * 0.85), paint);
  fender.rotation.y = Math.PI / 2;
  fender.position.set(0, 0.36, 0.85);
  fender.castShadow = true;
  g.add(fender);
  const wheels = [], frontPivots = [];
  const wf = makeWheel(0.34, 0.12, tire, chrome); wf.position.set(0, 0.34, 0.85); g.add(wf);
  const wr = makeWheel(0.34, 0.16, tire, chrome); wr.position.set(0, 0.34, -0.8); g.add(wr);
  wheels.push({ pivot: wf, r: 0.34 }, { pivot: wr, r: 0.34 });
  frontPivots.push(wf);
  return { group: g, wheels, frontPivots };
}

function buildBicycle(color) {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: color ?? 0xb91c1c, roughness: 0.4, metalness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.3, metalness: 0.8 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rearAxle = V(0, 0.36, -0.52), frontAxle = V(0, 0.36, 0.55);
  const seatTop = V(0, 0.95, -0.28), headTop = V(0, 0.98, 0.42), bottom = V(0, 0.42, 0.02);
  g.add(tubeBetween(rearAxle, seatTop, 0.028, frame));
  g.add(tubeBetween(seatTop, bottom, 0.028, frame));
  g.add(tubeBetween(bottom, rearAxle, 0.024, frame));
  g.add(tubeBetween(seatTop, headTop, 0.028, frame));
  g.add(tubeBetween(bottom, headTop, 0.028, frame));
  g.add(tubeBetween(headTop, frontAxle, 0.024, chrome));
  g.add(tubeBetween(V(-0.24, 1.05, 0.4), V(0.24, 1.05, 0.4), 0.025, chrome));
  // grip setang + sadel ellipsoid + rantai & gir bawah
  for (const sx of [-1, 1]) g.add(tubeBetween(V(sx * 0.17, 1.05, 0.4), V(sx * 0.26, 1.05, 0.4), 0.032, dark));
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), dark);
  saddle.scale.set(0.13, 0.05, 0.17); saddle.position.set(0, 1.01, -0.3); saddle.castShadow = true; g.add(saddle);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), chrome);
  ring.rotation.y = Math.PI / 2; ring.position.set(0.05, 0.42, 0.02); g.add(ring);
  g.add(tubeBetween(V(0.05, 0.5, -0.05), V(0.05, 0.47, -0.5), 0.012, dark));
  g.add(tubeBetween(V(0.05, 0.34, -0.03), V(0.05, 0.31, -0.5), 0.012, dark));
  const wheels = [], frontPivots = [];
  function bikeWheel(z, isFront) {
    const pivot = new THREE.Group(); pivot.rotation.order = "YXZ"; pivot.position.set(0, 0.36, z);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 22), dark);
    torus.rotation.y = Math.PI / 2; torus.castShadow = true; pivot.add(torus);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), chrome);
    hub.rotation.z = Math.PI / 2; pivot.add(hub);
    // jeruji: 3 palang chrome melintasi roda
    for (let i = 0; i < 3; i++) {
      const sp = bx(chrome, 0.018, 0.64, 0.018, 0, 0, 0);
      sp.rotation.x = (i / 3) * Math.PI;
      pivot.add(sp);
    }
    g.add(pivot);
    // spakbor lengkung diam (tidak ikut berputar)
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 6, 16, Math.PI * 0.9), frame);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, 0.36, z);
    g.add(guard);
    wheels.push({ pivot, r: 0.34 });
    if (isFront) frontPivots.push(pivot);
  }
  bikeWheel(0.55, true); bikeWheel(-0.52, false);
  return { group: g, wheels, frontPivots };
}

let vehId = 0;
export class Vehicle {
  constructor(type, x, z, heading = 0, color = null, mode = "parked") {
    this.id = ++vehId;
    this.type = type;
    this.spec = SPECS[type];
    this.mode = mode; // parked | traffic | police | driven
    this.heading = heading;
    this.speed = 0;
    this.steerInput = 0;
    this.throttleInput = 0;
    this.brakeInput = false;
    this.owned = false;
    this.stolen = false;
    this.route = null;
    this.routeIndex = 0;
    this.circle = null; // {cx,cz,r,angle,dir} untuk muter Bundaran HI
    this.chasePos = null;
    this.spin = 0;
    this.steerVis = 0;
    this.color = color ?? (type === "taxi" ? 0xffcf00 : type === "angkot" ? 0x16a34a : type === "sepeda" ? 0xb91c1c : type === "polisi" ? 0x1d4ed8 : (type === "motor" ? MOTOR_COLORS[Math.floor(Math.random() * MOTOR_COLORS.length)] : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)]));
    let built;
    if (type === "sepeda") built = buildBicycle(this.color);
    else if (type === "motor") built = buildMotor(this.color);
    else built = buildCarBody(type, this.color);
    this.group = built.group;
    this.wheels = built.wheels;
    this.frontPivots = built.frontPivots;
    this.group.position.set(x, 0, z);
    this.group.rotation.y = heading;
    this.honkCooldown = 0;
  }
  get pos() { return this.group.position; }
  setPos(x, z, heading) {
    this.pos.x = x; this.pos.z = z;
    if (heading !== undefined) { this.heading = heading; this.group.rotation.y = heading; }
  }
  setTrafficRoute(points, startIndex = 0) {
    this.route = points; this.routeIndex = startIndex % points.length;
    const p = points[this.routeIndex];
    const n = points[(this.routeIndex + 1) % points.length];
    this.heading = Math.atan2(n.x - p.x, n.z - p.z);
    this.pos.x = p.x; this.pos.z = p.z;
    this.group.rotation.y = this.heading;
  }
  parkHere() {
    this.mode = "parked"; this.speed = 0; this.circle = null; this.route = null; this.chasePos = null;
  }
  isCarLike() { return ["mobil", "taxi", "angkot", "polisi"].includes(this.type); }
  seatOffset() {
    // posisi duduk pengendara lokal (depan = +Z)
    if (this.type === "sepeda") return new THREE.Vector3(0, this.spec.seatY, -0.15);
    if (this.type === "motor") return new THREE.Vector3(0, this.spec.seatY, -0.3);
    if (this.type === "angkot") return new THREE.Vector3(-0.45, this.spec.seatY, 0.9);
    return new THREE.Vector3(-0.45, this.spec.seatY, -0.1);
  }

  update(dt, ctx) {
    const spec = this.spec;
    let desiredHeading = this.heading;
    let targetSpeed = 0;

    if (this.mode === "traffic" && this.circle) {
      const c = this.circle;
      const cruise = spec.cruise * 0.55;
      this.speed = lerp(this.speed, cruise, clamp(dt * 1.5, 0, 1));
      c.angle += (this.speed / c.r) * dt * c.dir;
      this.pos.x = c.cx + Math.cos(c.angle) * c.r;
      this.pos.z = c.cz + Math.sin(c.angle) * c.r;
      // tangen arah jalan
      const tx = -Math.sin(c.angle) * c.dir, tz = Math.cos(c.angle) * c.dir;
      this.heading = Math.atan2(tx, tz);
      this.group.rotation.y = this.heading;
      this.steerVis = lerp(this.steerVis, 0.5 * c.dir, dt * 4);
      this._spin(dt);
      return;
    }

    if (this.mode === "traffic" || (this.mode === "police" && !this.chasePos)) {
      if (this.route && this.route.length) {
        const target = this.route[this.routeIndex];
        const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 7) this.routeIndex = (this.routeIndex + 1) % this.route.length;
        desiredHeading = Math.atan2(dx, dz);
        const diff = Math.abs(wrapAngle(desiredHeading - this.heading));
        targetSpeed = spec.cruise * (diff > 0.7 ? 0.4 : 1);
        // berhenti kalau ada orang/kendaraan pemain tepat di depan
        if (ctx.playerPos) {
          const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
          const relX = ctx.playerPos.x - this.pos.x, relZ = ctx.playerPos.z - this.pos.z;
          const ahead = relX * fx + relZ * fz, side = Math.abs(relX * fz - relZ * fx);
          if (ahead > 0 && ahead < 7 && side < 2.2) targetSpeed = 0;
        }
        this._steerToward(desiredHeading, dt, spec.turn * 0.75);
      }
    } else if (this.mode === "police" && this.chasePos) {
      const dx = this.chasePos.x - this.pos.x, dz = this.chasePos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      desiredHeading = Math.atan2(dx, dz);
      targetSpeed = dist < 5 ? 0 : spec.maxSpeed * 0.95;
      this._steerToward(desiredHeading, dt, spec.turn);
    } else if (this.mode === "driven") {
      const onRoad = ctx.isOnRoad ? ctx.isOnRoad(this.pos.x, this.pos.z) : true;
      const offroadFactor = onRoad ? 1 : (this.type === "sepeda" ? 0.55 : 0.45);
      const maxF = spec.maxSpeed * offroadFactor;
      const maxR = this.type === "sepeda" ? -1.5 : this.type === "motor" ? -3 : -8;
      if (this.throttleInput > 0) {
        this.speed += spec.accel * offroadFactor * dt * (this.speed < 0 ? 2.2 : 1);
      } else if (this.throttleInput < 0) {
        this.speed -= spec.accel * 0.8 * dt;
      }
      if (this.brakeInput) {
        const dec = spec.brake * dt;
        this.speed = Math.abs(this.speed) <= dec ? 0 : this.speed - Math.sign(this.speed) * dec;
      }
      // hambatan alami
      this.speed -= this.speed * dt * (onRoad ? 0.25 : 0.9);
      if (!this.throttleInput && Math.abs(this.speed) < 0.4) this.speed = 0;
      this.speed = clamp(this.speed, maxR, maxF);
      const speedFactor = clamp(Math.abs(this.speed) / 7, 0, 1);
      const dirSign = this.speed < 0 ? -1 : 1;
      // steer: D (kanan, +1) => heading berkurang (sesuai kamera belakang)
      this.heading -= this.steerInput * spec.turn * speedFactor * dirSign * dt;
      this.steerVis = lerp(this.steerVis, -this.steerInput * 0.45, dt * 8);
      targetSpeed = this.speed;
    } else {
      // parked
      this.speed = 0;
      this.steerVis = lerp(this.steerVis, 0, dt * 6);
      return;
    }

    if (this.mode !== "driven") {
      const accelRate = targetSpeed > this.speed ? spec.accel * 0.55 : spec.brake * 0.8;
      if (Math.abs(targetSpeed - this.speed) <= accelRate * dt) this.speed = targetSpeed;
      else this.speed += Math.sign(targetSpeed - this.speed) * accelRate * dt;
    }

    // gerak maju
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    this.pos.x += fx * this.speed * dt;
    this.pos.z += fz * this.speed * dt;

    // tabrakan
    const beforeX = this.pos.x, beforeZ = this.pos.z;
    const hitBox = collideAABB(this.pos, spec.radius, ctx.colliders || []);
    const hitCirc = collideCircles(this.pos, spec.radius, ctx.circleColliders || []) ||
                    collideCircles(this.pos, spec.radius, (ctx.vehicleCircles || []).filter(c => this.mode !== "traffic" || !this.circle));
    // batas kota
    let hitWall = false;
    if (this.pos.x < -516) { this.pos.x = -516; hitWall = true; }
    if (this.pos.x > 516) { this.pos.x = 516; hitWall = true; }
    if (this.pos.z < -516) { this.pos.z = -516; hitWall = true; }
    if (this.pos.z > 516) { this.pos.z = 516; hitWall = true; }
    if ((hitBox || hitWall) && Math.abs(this.speed) > 4 && ctx.onBump) {
      ctx.onBump(Math.abs(this.speed));
    }
    if (hitBox || hitCirc || hitWall) {
      if (this.pos.x !== beforeX || this.pos.z !== beforeZ) this.speed *= 0.35;
    }
    if (this.mode === "traffic" || this.mode === "police") this.speed = Math.max(this.speed, 0);

    this.group.rotation.y = this.heading;
    this._spin(dt);
  }

  _steerToward(desired, dt, rate) {
    const diff = wrapAngle(desired - this.heading);
    const maxTurn = rate * dt;
    const step = clamp(diff, -maxTurn, maxTurn);
    this.heading += step;
    this.steerVis = lerp(this.steerVis, clamp(-diff, -0.5, 0.5), dt * 6);
  }
  _spin(dt) {
    this.spin += (this.speed * dt) / 0.35;
    for (const w of this.wheels) w.pivot.rotation.x = this.spin * (0.35 / w.r);
    for (const f of this.frontPivots) f.rotation.y = this.steerVis;
  }
}

// ---------- Armada awal kota ----------
export function createFleet(scene) {
  const vehicles = [];
  function add(type, x, z, heading, color, mode = "parked") {
    const v = new Vehicle(type, x, z, heading, color, mode);
    scene.add(v.group);
    vehicles.push(v);
    return v;
  }

  // Sepeda milik pemain di dekat Bundaran HI (selalu aman dipakai)
  const playerBike = add("sepeda", 104, 194, -2.6, 0xb91c1c);
  playerBike.owned = true;

  // Parkir pinggir jalan (bisa dicuri)
  add("sepeda", -108, -112, 1.2, 0x2563eb);
  add("sepeda", 120, 122, 0.6, 0x16a34a);
  add("sepeda", -164, 34, 2.9, 0x374151);
  add("motor", 74, 300, Math.PI, 0xd90429);
  add("motor", 132, 172, 2.4, 0x111827);
  add("motor", -196, -100, 1.57, 0x1d4ed8);
  add("motor", 208, 186, -1.57, 0xf59e0b);
  add("motor", 70, -48, 1.2, 0x16a34a);
  add("mobil", 62, -52, 1.57, 0xd90429);
  add("mobil", 108, 288, Math.PI, 0x1d4ed8);
  add("mobil", 204, 122, 0, 0xe5e7eb);
  add("mobil", -164, -44, 1.57, 0x111827);
  add("taxi", 116, 172, -0.8, 0xffcf00);
  add("taxi", 72, 252, Math.PI, 0xffcf00);
  add("angkot", 204, 208, Math.PI, 0x16a34a);
  add("angkot", 66, -56, 0.4, 0x0284c7);

  // Lalu lintas: loop Medan Merdeka (Monas)
  const monasLoop = [
    { x: -224, z: -224 }, { x: 24, z: -224 }, { x: 24, z: -96 }, { x: -224, z: -96 },
  ];
  const m1 = add("mobil", 0, 0, 0, 0x0ea5a4, "traffic"); m1.setTrafficRoute(monasLoop, 0);
  const m2 = add("mobil", 0, 0, 0, 0xe5e7eb, "traffic"); m2.setTrafficRoute(monasLoop, 2);
  const a1 = add("angkot", 0, 0, 0, 0x16a34a, "traffic"); a1.setTrafficRoute(monasLoop, 1);

  // Lalu lintas blok Thamrin–Menteng–Sudirman (lewat barat Bundaran HI)
  const blockLoop = [
    { x: 86, z: -20 }, { x: 66, z: 104 }, { x: 54, z: 140 }, { x: 66, z: 176 },
    { x: 86, z: 230 }, { x: 190, z: 230 }, { x: 190, z: -20 },
  ];
  const b1 = add("mobil", 0, 0, 0, 0x7c3aed, "traffic"); b1.setTrafficRoute(blockLoop, 4);
  const b2 = add("taxi", 0, 0, 0, 0xffcf00, "traffic"); b2.setTrafficRoute(blockLoop, 6);

  // Muter Bundaran HI
  const c1 = add("mobil", 0, 0, 0, 0xf59e0b, "traffic");
  c1.circle = { cx: 90, cz: 140, r: 27, angle: 0.4, dir: 1 };
  const c2 = add("angkot", 0, 0, 0, 0x0284c7, "traffic");
  c2.circle = { cx: 90, cz: 140, r: 27, angle: 2.6, dir: 1 };

  // Polisi patroli
  const p1 = add("polisi", 0, 0, 0, 0x1d4ed8, "police"); p1.setTrafficRoute(monasLoop, 1);
  const p2 = add("polisi", 0, 0, 0, 0x1d4ed8, "police"); p2.setTrafficRoute(blockLoop, 2);

  // ===== armada distrik perluasan =====
  add("motor", -118, -322, 1.57, 0xd90429);    // Gambir
  add("sepeda", -182, -316, 0.8, 0x374151);    // Gambir
  add("mobil", -288, 176, -1.57, 0x0ea5a4);    // Tanah Abang (sisi jalan x=-300)
  add("angkot", -292, 60, 0, 0x16a34a);        // Tanah Abang -> kota
  add("taxi", 104, 356, -1.57, 0xffcf00);      // Kuningan
  add("motor", 76, 348, 2.8, 0x111827);        // Kuningan
  add("mobil", 422, -170, 0, 0xe5e7eb);        // Matraman timur
  add("mobil", -422, 300, Math.PI, 0x7c3aed);  // barat jauh (seberang sungai)
  add("sepeda", 288, -150, 2.2, 0x2563eb);     // Cikini
  // lalu lintas ring luar: keliling Gambir -> Matraman -> Pancoran -> Glodok
  const outerLoop = [
    { x: -430, z: -330 }, { x: 430, z: -330 }, { x: 430, z: 370 }, { x: -430, z: 370 },
  ];
  const o1 = add("mobil", 0, 0, 0, 0x1d4ed8, "traffic"); o1.setTrafficRoute(outerLoop, 0);
  const o2 = add("angkot", 0, 0, 0, 0x0284c7, "traffic"); o2.setTrafficRoute(outerLoop, 2);
  const o3 = add("taxi", 0, 0, 0, 0xffcf00, "traffic"); o3.setTrafficRoute(outerLoop, 1);

  return { vehicles, playerBike };
}
