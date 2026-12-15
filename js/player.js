// Karakter pemain: jalan kaki, lari, lompat, animasi kaki/tangan sederhana.
import * as THREE from "three";
import { clamp, lerp, collideAABB, collideCircles } from "./utils.js";

export function createPlayer(scene, x = 90, z = 192) {
  const g = new THREE.Group();
  // --- badan (gaya low-poly, baju oranye khas ojol) ---
  const skin = new THREE.MeshStandardMaterial({ color: 0xc68863, roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.9 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 1 });

  // Badan atas satu grup (pinggang ke atas) agar bisa condong saat lari.
  const upper = new THREE.Group(); upper.position.y = 0.82; g.add(upper);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.8, 12), shirt);
  torso.scale.set(1.28, 1, 0.74); torso.position.y = 0.36; torso.castShadow = true; upper.add(torso);
  const hips = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), pants);
  hips.scale.set(0.27, 0.18, 0.2); hips.position.y = 0.84; hips.castShadow = true; g.add(hips);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.16, 9), skin);
  neck.position.y = 0.82; upper.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skin);
  head.scale.set(0.21, 0.255, 0.22); head.position.y = 1.04; head.castShadow = true; upper.add(head);
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  hairMesh.scale.set(0.225, 0.26, 0.235); hairMesh.position.set(0, 1.07, -0.015); upper.add(hairMesh);
  // helm ojol + visor depan
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.3 }));
  helmet.scale.set(0.27, 0.26, 0.28); helmet.position.y = 1.1; helmet.castShadow = true; upper.add(helmet);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.18), new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.4 }));
  visor.position.set(0, 1.1, 0.26); visor.rotation.x = 0.18; upper.add(visor);
  // tas ojol di punggung
  const backpack = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }));
  backpack.scale.set(0.25, 0.31, 0.14); backpack.position.set(0, 0.38, -0.27); backpack.castShadow = true; upper.add(backpack);

  // Anggota badan dua ruas: pangkal (pivot) + sendi (siku/lutut) + ruas bawah meruncing.
  function limb(x, y, upperLen, lowerLen, matUpper, matLower, parent) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const upperMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, upperLen, 9), matUpper);
    upperMesh.position.y = -upperLen / 2; upperMesh.castShadow = true; pivot.add(upperMesh);
    const joint = new THREE.Group(); joint.position.y = -upperLen; pivot.add(joint);
    const jointBall = new THREE.Mesh(new THREE.SphereGeometry(0.062, 9, 8), matUpper);
    joint.add(jointBall);
    const lowerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, lowerLen, 9), matLower);
    lowerMesh.position.y = -lowerLen / 2; lowerMesh.castShadow = true; joint.add(lowerMesh);
    (parent || g).add(pivot);
    return { pivot, joint };
  }
  function ballEnd(mat, sx, sy, sz) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
    m.scale.set(sx, sy, sz); m.castShadow = true;
    return m;
  }
  const armL = limb(-0.42, 0.64, 0.34, 0.32, shirt, shirt, upper);
  const armR = limb(0.42, 0.64, 0.34, 0.32, shirt, shirt, upper);
  const legL = limb(-0.16, 0.84, 0.42, 0.42, pants, pants, g);
  const legR = limb(0.16, 0.84, 0.42, 0.42, pants, pants, g);
  // telapak tangan & sepatu membulat di ujung ruas bawah
  for (const arm of [armL, armR]) {
    const hand = ballEnd(skin, 0.065, 0.085, 0.065);
    hand.position.set(0, -0.34, 0.01);
    arm.joint.add(hand);
  }
  for (const leg of [legL, legR]) {
    const s = ballEnd(shoe, 0.09, 0.06, 0.17);
    s.position.set(0, -0.42, 0.06);
    leg.joint.add(s);
  }

  g.position.set(x, 0, z);
  scene.add(g);

  const state = {
    group: g,
    heading: Math.PI, // menghadap bundaran (utara = -Z lewat atan2)
    speed: 0,
    vy: 0,
    y: 0,
    grounded: true,
    walkPhase: 0,
    mode: "walk", // walk | ride (ditempel kendaraan oleh main.js)
    radius: 0.55,
    energySlow: false,
  };
  state.pos = g.position;

  // input: {moveX, moveZ (arah dunia ternormalisasi), sprint, jumpPressed}
  function update(dt, input, colliders, circleColliders) {
    if (state.mode === "ride") {
      // pose duduk: lengan ke depan dengan siku menekuk, lutut menekuk (nempel kendaraan diatur main.js)
      armL.pivot.rotation.x = -0.85; armR.pivot.rotation.x = -0.85;
      armL.joint.rotation.x = -0.45; armR.joint.rotation.x = -0.45;
      legL.pivot.rotation.x = -1.3; legR.pivot.rotation.x = -1.3;
      legL.joint.rotation.x = 1.15; legR.joint.rotation.x = 1.15;
      upper.rotation.x = 0.08;
      return;
    }
    const mvx = input.moveX || 0, mvz = input.moveZ || 0;
    const mag = Math.hypot(mvx, mvz);
    let targetSpeed = 0;
    if (mag > 0.01) {
      const base = input.sprint && !state.energySlow ? 10.5 : 6.2;
      targetSpeed = base * Math.min(1, mag);
      state.heading = Math.atan2(mvx / (mag || 1), mvz / (mag || 1));
    }
    state.speed = lerp(state.speed, targetSpeed, clamp(dt * 10, 0, 1));
    if (state.speed > 0.02) {
      state.pos.x += Math.sin(state.heading) * state.speed * dt * (mag > 0.01 ? Math.min(1, mag) : 0);
      state.pos.z += Math.cos(state.heading) * state.speed * dt * (mag > 0.01 ? Math.min(1, mag) : 0);
      if (mag <= 0.01) { /* meluncur berhenti */ }
    }
    // lompat & gravitasi
    if (input.jump && state.grounded) { state.vy = 6.2; state.grounded = false; }
    if (!state.grounded || state.vy !== 0) {
      state.vy -= 18 * dt;
      state.y += state.vy * dt;
      if (state.y <= 0) { state.y = 0; state.vy = 0; state.grounded = true; }
    }
    state.pos.y = state.y;
    // batas kota (atau batas interior rumah bila sedang di dalam)
    const b = state.bounds;
    if (b) {
      state.pos.x = clamp(state.pos.x, b.minX, b.maxX);
      state.pos.z = clamp(state.pos.z, b.minZ, b.maxZ);
    } else {
      state.pos.x = clamp(state.pos.x, -516, 516);
      state.pos.z = clamp(state.pos.z, -516, 516);
    }
    collideAABB(state.pos, state.radius, colliders || []);
    collideCircles(state.pos, state.radius, circleColliders || []);
    state.pos.y = state.y;

    // animasi jalan
    const moving = state.speed > 0.4;
    if (moving) state.walkPhase += dt * state.speed * 1.6;
    const swing = moving ? Math.sin(state.walkPhase) * clamp(state.speed / 8, 0.3, 1) * 0.85 : 0;
    const idle = Math.sin(performance.now() * 0.002) * 0.04;
    legL.pivot.rotation.x = moving ? swing : idle;
    legR.pivot.rotation.x = moving ? -swing : -idle;
    // lutut menekuk saat tungkai mengayun ke depan, siku menekuk alami saat berjalan
    const kneeAmp = moving ? clamp(state.speed / 8, 0.3, 1) : 0;
    legL.joint.rotation.x = moving ? (0.12 + Math.max(0, Math.sin(state.walkPhase + 2.4)) * 0.75 * kneeAmp) : 0.04;
    legR.joint.rotation.x = moving ? (0.12 + Math.max(0, Math.sin(state.walkPhase + Math.PI + 2.4)) * 0.75 * kneeAmp) : 0.04;
    armL.pivot.rotation.x = moving ? -swing * 0.8 : idle;
    armR.pivot.rotation.x = moving ? swing * 0.8 : -idle;
    armL.joint.rotation.x = moving ? -0.35 - Math.max(0, swing) * 0.25 : -0.12;
    armR.joint.rotation.x = moving ? -0.35 - Math.max(0, -swing) * 0.25 : -0.12;
    g.rotation.y = state.heading;
    // sedikit miring saat lari
    upper.rotation.x = moving && state.speed > 8 ? 0.16 : 0;
  }

  function resetPose() {
    armL.pivot.rotation.x = armR.pivot.rotation.x = legL.pivot.rotation.x = legR.pivot.rotation.x = 0;
    armL.joint.rotation.x = armR.joint.rotation.x = legL.joint.rotation.x = legR.joint.rotation.x = 0;
    upper.rotation.x = 0;
    state.mode = "walk";
  }
  function setVisible(v) { g.visible = v; }

  return { state, group: g, pos: g.position, update, resetPose, setVisible,
    get heading() { return state.heading; } };
}
