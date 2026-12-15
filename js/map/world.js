// Orkestrator dunia Jakarta: merakit modul-modul di folder js/map/.
// Streaming POV: objek terdaftar hanya ada di scene saat kamera menghadap
// ke arahnya (uji frustum). Di luar pandangan -> di-unload dari scene;
// kamera berbalik -> di-load lagi. Aktor yang bergerak (pemain, kendaraan,
// NPC) tidak ikut di-stream karena simulasinya harus terus jalan.
import * as THREE from "three";
import { seeded } from "../utils.js";
import { createMaterials, box } from "./materials.js";
import { buildRoads } from "./roads.js";
import { buildLandmarks } from "./landmarks.js";
import { buildBuildings } from "./buildings.js";
import { buildProps } from "./props.js";
import { buildInteractSpots, POIS } from "./layout.js";

export const MAP_BOUND = 522; // setengah ukuran kota yang bisa dimasuki

export function createWorld(scene) {
  const rng = seeded(20261215);
  const colliders = [];
  const circleColliders = [];
  const vehicleCircles = [];
  const flags = [];
  const flickers = [];

  const { MAT, bMats, aptMat, glassMat } = createMaterials(rng);

  function addCollider(cx, cz, w, d) {
    colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  // ---------- streaming mengikuti POV kamera ----------
  const streamObjects = [];
  const STREAM_LOAD_DIST = 340; // optimasi: kabut menelan detail >~300m, jangan load yang tak terlihat
  const _frustum = new THREE.Frustum();
  const _projMat = new THREE.Matrix4();
  const _sphere = new THREE.Sphere();
  let lastStreamAt = -1;
  function registerStream(obj, x, z, radius = 18, y = 2) {
    obj.userData.stream = { x, z, y, r: radius, shown: true };
    streamObjects.push(obj);
    return obj;
  }

  // ---------- tanah dasar (selalu ada, cuma 2 bidang besar) ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1240, 1240),
    new THREE.MeshStandardMaterial({ color: 0x51743f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true;
  scene.add(ground);
  const cityFloor = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), MAT.cityFloor);
  cityFloor.rotation.x = -Math.PI / 2; cityFloor.position.y = 0; cityFloor.receiveShadow = true;
  scene.add(cityFloor);

  // ---------- rakit modul peta ----------
  const ctx = {
    scene, rng, MAT, bMats, aptMat, glassMat,
    colliders, circleColliders, vehicleCircles, flags, flickers,
    registerStream, addCollider,
  };
  const roadsResult = buildRoads(ctx);          // jalan, bundaran HI, taman Monas
  ctx.isOnRoad = roadsResult.isOnRoad;
  buildLandmarks(ctx);                          // Monas, Istana Negara, Bundaran HI
  const buildingsResult = buildBuildings(ctx);  // gedung bernama, skyline, properti, prosedural
  buildProps(ctx);                              // pohon & lampu jalan

  // ---------- pagar pembatas keliling kota (map diperluas) ----------
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 1 });
  const B = MAP_BOUND, L = B * 2 + 4;
  [[0, -B, L, 2], [0, B, L, 2], [-B, 0, 2, L], [B, 0, 2, L]].forEach(([x, z, w, d]) => {
    scene.add(box(wallMat, w, 2.2, d, x, 1.1, z));
    addCollider(x, z, w, d);
  });

  const interactSpots = buildInteractSpots(buildingsResult.propertySpots);

  // ---------- update streaming (per ~80ms) ----------
  function updateStream(camera, t) {
    if (t - lastStreamAt < 0.08) return;
    lastStreamAt = t;
    camera.updateMatrixWorld();
    _projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projMat);
    const cx = camera.position.x, cz = camera.position.z;
    for (const obj of streamObjects) {
      const s = obj.userData.stream;
      if (!s) continue;
      const dx = s.x - cx, dz = s.z - cz;
      let show = (dx * dx + dz * dz) <= STREAM_LOAD_DIST * STREAM_LOAD_DIST;
      if (show) {
        _sphere.center.set(s.x, s.y, s.z);
        _sphere.radius = s.r;
        show = _frustum.intersectsSphere(_sphere);
      }
      if (show !== s.shown) {
        s.shown = show;
        if (show) {
          if (!obj.parent) scene.add(obj);
        } else if (obj.parent) {
          obj.parent.remove(obj);
        }
      }
    }
  }

  function update(t, camera = null) {
    for (const f of flags) f.rotation.y = Math.sin(t * 1.7) * 0.16;
    for (const f of flickers) f(t);
    if (camera) updateStream(camera, t);
  }

  return {
    colliders, circleColliders, vehicleCircles,
    isOnRoad: roadsResult.isOnRoad,
    pois: POIS, interactSpots,
    propertySpots: buildingsResult.propertySpots,
    setPropertyOwned: buildingsResult.setPropertyOwned,
    update,
    // untuk debug/tes: berapa objek sedang ter-load mengikuti POV
    streamStats: () => ({
      total: streamObjects.length,
      shown: streamObjects.reduce((n, o) => n + (o.userData.stream?.shown ? 1 : 0), 0),
    }),
  };
}
