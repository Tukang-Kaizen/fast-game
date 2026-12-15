// Pejalan kaki (NPC): jalan santai di trotoar & taman, bisa dicopet.
import * as THREE from "three";
import { clamp, pick } from "./utils.js";

const SHIRT_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0xec4899, 0x14b8a6, 0xf97316, 0xe5e7eb, 0x64748b];
const SKIN = [0xc68863, 0xe0ac84, 0x8d5a3b, 0xf1c27d];
const PANTS = [0x1e3a5f, 0x374151, 0x7c2d12, 0x111827, 0x475569];

function makePerson(shirtColor, skinColor, pantsColor) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.85 });
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.95 });
  const hairMat = new THREE.MeshStandardMaterial({ color: pick([0x292524, 0x1c1917, 0x44403c, 0x78350f]), roughness: 1 });
  const roll = Math.random();
  const isHijab = roll < 0.22;
  const isDress = !isHijab && roll > 0.85;
  const legMat = isDress ? skin : pants;
  const shoeMat = new THREE.MeshStandardMaterial({ color: pick([0xf8fafc, 0x111827, 0xd90429, 0x374151]), roughness: 0.85 });

  // torso kerucut terpangkas (bahu lebih lebar dari pinggang), skala z dipipihkan
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.78, 12), shirt);
  torso.scale.set(1.3, 1, 0.74); torso.position.y = 1.17; torso.castShadow = true; g.add(torso);
  const hips = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), isDress ? shirt : pants);
  hips.scale.set(0.27, 0.17, 0.2); hips.position.y = 0.82; g.add(hips);
  if (isDress) { // rok/gamis melebar ke bawah
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.44, 0.85, 14, 1, true), shirt);
    skirt.position.y = 0.62; skirt.castShadow = true;
    skirt.material = shirt;
    g.add(skirt);
  }
  // leher + kepala proporsional
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.14, 9), skin);
  neck.position.y = 1.62; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 11), skin);
  head.scale.set(0.2, 0.245, 0.21); head.position.y = 1.83; head.castShadow = true; g.add(head);
  if (isHijab) {
    const cloth = pick([0xec4899, 0x8b5cf6, 0x0ea5a4, 0xf59e0b, 0x3b82f6, 0xe5e7eb]);
    const hjMat = new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.95 });
    const hj = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 11), hjMat);
    hj.scale.set(0.24, 0.29, 0.25); hj.position.set(0, 1.87, -0.018); hj.castShadow = true; g.add(hj);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.45, 12, 1, true), hjMat);
    drape.position.y = 1.5; g.add(drape);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.scale.set(0.215, 0.25, 0.225); hair.position.set(0, 1.87, -0.015); g.add(hair);
    if (roll > 0.55 && roll < 0.72) { // sanggul belakang
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 9, 8), hairMat);
      bun.position.set(0, 1.93, -0.2); g.add(bun);
    }
    if (roll >= 0.38 && roll <= 0.55) { // topi + brim depan
      const capMat = new THREE.MeshStandardMaterial({ color: pick([0xd90429, 0x1d4ed8, 0x111827, 0x16a34a]), roughness: 0.9 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), capMat);
      cap.scale.set(0.23, 0.2, 0.24); cap.position.y = 1.9; g.add(cap);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.16), capMat);
      brim.position.set(0, 1.9, 0.25); brim.rotation.x = 0.12; g.add(brim);
    }
  }
  if (Math.random() < 0.28) { // ransel di punggung
    const pack = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10),
      new THREE.MeshStandardMaterial({ color: pick([0x374151, 0x7c2d12, 0x14532d, 0x1e3a8a]), roughness: 0.9 }));
    pack.scale.set(0.24, 0.3, 0.13); pack.position.set(0, 1.22, -0.26); pack.castShadow = true; g.add(pack);
  }
  // lengan dua ruas: lengan atas (kaos) + bawah (kulit) dengan sendi siku
  function limb(x, y, upperLen, lowerLen, matUpper, matLower) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, upperLen, 9), matUpper);
    up.position.y = -upperLen / 2; up.castShadow = true; pivot.add(up);
    const joint = new THREE.Group(); joint.position.y = -upperLen; pivot.add(joint);
    const jb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 9, 8), matUpper); joint.add(jb);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, lowerLen, 9), matLower);
    lo.position.y = -lowerLen / 2; lo.castShadow = true; joint.add(lo);
    g.add(pivot);
    return { pivot, joint };
  }
  const armL = limb(-0.4, 1.46, 0.33, 0.31, shirt, skin);
  const armR = limb(0.4, 1.46, 0.33, 0.31, shirt, skin);
  const legL = limb(-0.16, 0.82, 0.41, 0.41, legMat, legMat);
  const legR = limb(0.16, 0.82, 0.41, 0.41, legMat, legMat);
  for (const arm of [armL, armR]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 8), skin);
    hand.scale.set(0.06, 0.08, 0.06); hand.position.set(0, -0.33, 0.01);
    arm.joint.add(hand);
  }
  for (const leg of [legL, legR]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), shoeMat);
    s.scale.set(0.085, 0.055, 0.16); s.position.set(0, -0.42, 0.06); s.castShadow = true;
    leg.joint.add(s);
  }
  g.scale.setScalar(0.93 + Math.random() * 0.14); // tinggi badan bervariasi
  return { group: g, armL, armR, legL, legR };
}

// Rute pejalan kaki: loop persegi di trotoar (selalu di luar badan jalan).
const WALK_LOOPS = [
  // keliling luar Bundaran HI
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return { x: 90 + Math.cos(a) * 46, z: 140 + Math.sin(a) * 46 };
  }),
  // taman Monas (jalur dalam)
  { x: -215, z: -105 }, { x: -60, z: -105 }, { x: -60, z: -215 }, { x: -215, z: -215 },
  // trotoar Thamrin barat
  { x: 74, z: -60 }, { x: 74, z: 210 },
  // trotoar Veteran
  { x: -260, z: -32 }, { x: 260, z: -32 },
  // Menteng
  { x: 210, z: 62 }, { x: 300, z: 62 }, { x: 300, z: -52 }, { x: 210, z: -52 },
  // Gambir & ring utara (map perluasan)
  { x: -192, z: -318 }, { x: -108, z: -318 }, { x: -108, z: -340 }, { x: -192, z: -340 },
  // Tanah Abang
  { x: -352, z: 170 }, { x: -290, z: 170 }, { x: -290, z: 214 }, { x: -352, z: 214 },
  // Kuningan
  { x: 52, z: 358 }, { x: 124, z: 358 }, { x: 124, z: 384 }, { x: 52, z: 384 },
  // Cikini-Matraman
  { x: 292, z: -185 }, { x: 308, z: -185 }, { x: 308, z: -60 }, { x: 292, z: -60 },
];

export function createPedestrians(scene, count = 44) {
  const peds = [];
  const ROUTES = [
    WALK_LOOPS.slice(0, 8),
    WALK_LOOPS.slice(8, 12),
    WALK_LOOPS.slice(12, 14).concat(WALK_LOOPS.slice(14, 16)),
    WALK_LOOPS.slice(16, 20),
    WALK_LOOPS.slice(20, 24),
    WALK_LOOPS.slice(24, 28),
    WALK_LOOPS.slice(28, 32),
    WALK_LOOPS.slice(32, 36),
  ];
  for (let i = 0; i < count; i++) {
    const built = makePerson(pick(SHIRT_COLORS), pick(SKIN), pick(PANTS));
    scene.add(built.group);
    const route = ROUTES[i % ROUTES.length];
    const idx = Math.floor(Math.random() * route.length);
    const p = {
      ...built,
      route,
      idx,
      x: route[idx].x, z: route[idx].z,
      speed: 1.6 + Math.random() * 1.1,
      phase: Math.random() * 10,
      heading: 0,
      pickCooldown: 0,
      angry: 0,
    };
    built.group.position.set(p.x, 0, p.z);
    peds.push(p);
  }

  function update(dt) {
    for (const p of peds) {
      if (p.pickCooldown > 0) p.pickCooldown -= dt;
      if (p.angry > 0) p.angry -= dt;
      const target = p.route[p.idx];
      const dx = target.x - p.x, dz = target.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.2) { p.idx = (p.idx + 1) % p.route.length; continue; }
      p.heading = Math.atan2(dx / d, dz / d);
      const sp = p.speed * (p.angry > 0 ? 1.6 : 1);
      p.x += Math.sin(p.heading) * sp * dt;
      p.z += Math.cos(p.heading) * sp * dt;
      p.phase += dt * sp * 3.2;
      const swing = Math.sin(p.phase) * 0.55;
      p.legL.pivot.rotation.x = swing; p.legR.pivot.rotation.x = -swing;
      // lutut & siku menekuk mengikuti ayunan (tidak lagi kaku satu batang)
      p.legL.joint.rotation.x = 0.08 + Math.max(0, Math.sin(p.phase + 2.3)) * 0.65;
      p.legR.joint.rotation.x = 0.08 + Math.max(0, Math.sin(p.phase + Math.PI + 2.3)) * 0.65;
      p.armL.pivot.rotation.x = p.angry > 0 ? -2.4 + Math.sin(p.phase * 2) * 0.4 : -swing * 0.75;
      p.armR.pivot.rotation.x = p.angry > 0 ? -2.4 - Math.sin(p.phase * 2) * 0.4 : swing * 0.75;
      p.armL.joint.rotation.x = p.angry > 0 ? -0.4 : -0.32 - Math.max(0, swing) * 0.3;
      p.armR.joint.rotation.x = p.angry > 0 ? -0.4 : -0.32 - Math.max(0, -swing) * 0.3;
      p.group.position.set(p.x, Math.abs(Math.sin(p.phase)) * 0.055, p.z);
      p.group.rotation.y = p.heading;
      p.group.rotation.z = Math.sin(p.phase) * 0.03;
    }
  }

  return { peds, update };
}
