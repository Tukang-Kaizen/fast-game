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
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.74, 0.34), shirt);
  torso.position.y = 1.16; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skin);
  head.position.y = 1.78; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 1 }));
  hair.position.y = 1.82; g.add(hair);
  function limb(x, y, len, mat) {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, len, 0.2), mat);
    m.position.y = -len / 2; m.castShadow = true; p.add(m); g.add(p);
    return p;
  }
  const armL = limb(-0.4, 1.44, 0.6, shirt), armR = limb(0.4, 1.44, 0.6, shirt);
  const legL = limb(-0.16, 0.8, 0.76, pants), legR = limb(0.16, 0.8, 0.76, pants);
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
];

export function createPedestrians(scene, count = 26) {
  const peds = [];
  for (let i = 0; i < count; i++) {
    const built = makePerson(pick(SHIRT_COLORS), pick(SKIN), pick(PANTS));
    scene.add(built.group);
    // Bagi NPC ke beberapa loop kecil berdasarkan posisi
    const loopStart = Math.floor(Math.random() * 4);
    let route;
    if (i % 4 === 0) route = WALK_LOOPS.slice(0, 8);
    else if (i % 4 === 1) route = WALK_LOOPS.slice(8, 12);
    else if (i % 4 === 2) route = WALK_LOOPS.slice(12, 14).concat(WALK_LOOPS.slice(14, 16));
    else route = WALK_LOOPS.slice(16, 20);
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
      p.legL.rotation.x = swing; p.legR.rotation.x = -swing;
      p.armL.rotation.x = p.angry > 0 ? -2.4 + Math.sin(p.phase * 2) * 0.4 : -swing * 0.75;
      p.armR.rotation.x = p.angry > 0 ? -2.4 - Math.sin(p.phase * 2) * 0.4 : swing * 0.75;
      p.group.position.set(p.x, Math.abs(Math.sin(p.phase)) * 0.06, p.z);
      p.group.rotation.y = p.heading;
    }
  }

  return { peds, update };
}
