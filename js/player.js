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

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.36), shirt);
  torso.position.y = 1.18; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), skin);
  head.position.y = 1.82; head.castShadow = true; g.add(head);
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  hairMesh.position.y = 1.86; g.add(hairMesh);
  // helm ojol yang bisa dilihat (selalu dipakai, gaya)
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35 }));
  helmet.position.y = 1.9; helmet.castShadow = true; g.add(helmet);

  function limb(x, y, len, mat) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, len, 0.22), mat);
    m.position.y = -len / 2; m.castShadow = true; pivot.add(m);
    g.add(pivot);
    return pivot;
  }
  const armL = limb(-0.43, 1.48, 0.62, shirt);
  const armR = limb(0.43, 1.48, 0.62, shirt);
  const legL = limb(-0.17, 0.82, 0.78, pants);
  const legR = limb(0.17, 0.82, 0.78, pants);
  // sepatu di ujung kaki
  [legL, legR].forEach(leg => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.34), shoe);
    s.position.set(0, -0.78, 0.06); leg.add(s);
  });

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
      // pose duduk diatur dari main.js (posisi menempel kendaraan)
      armL.rotation.x = -0.9; armR.rotation.x = -0.9;
      legL.rotation.x = -1.35; legR.rotation.x = -1.35;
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
      state.pos.x = clamp(state.pos.x, -328, 328);
      state.pos.z = clamp(state.pos.z, -328, 328);
    }
    collideAABB(state.pos, state.radius, colliders || []);
    collideCircles(state.pos, state.radius, circleColliders || []);
    state.pos.y = state.y;

    // animasi jalan
    const moving = state.speed > 0.4;
    if (moving) state.walkPhase += dt * state.speed * 1.6;
    const swing = moving ? Math.sin(state.walkPhase) * clamp(state.speed / 8, 0.3, 1) * 0.85 : 0;
    const idle = Math.sin(performance.now() * 0.002) * 0.04;
    legL.rotation.x = moving ? swing : idle;
    legR.rotation.x = moving ? -swing : -idle;
    armL.rotation.x = moving ? -swing * 0.8 : idle;
    armR.rotation.x = moving ? swing * 0.8 : -idle;
    g.rotation.y = state.heading;
    // sedikit miring saat lari
    torso.rotation.x = moving && state.speed > 8 ? 0.16 : 0;
  }

  function resetPose() {
    armL.rotation.x = armR.rotation.x = legL.rotation.x = legR.rotation.x = 0;
    state.mode = "walk";
  }
  function setVisible(v) { g.visible = v; }

  return { state, group: g, pos: g.position, update, resetPose, setVisible,
    get heading() { return state.heading; } };
}
