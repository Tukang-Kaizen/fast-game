// Jakarta Kota Kita 3D — pengendali utama game.
// Memuat dunia, pemain, kendaraan, NPC, misi kerja, ekonomi, polisi, dan loop game.
import * as THREE from "three";
import { clamp, lerp, wrapAngle, angleLerp, dist2D, formatRp, rand, randi } from "./utils.js";
import { FOODS, JOBS, PROPERTIES, SHOWROOM, SELL_PRICE, VEHICLE_LABEL } from "./economy.js";
import { createWorld } from "./world.js";
import { createFleet, Vehicle, SPECS } from "./vehicles.js";
import { createPlayer } from "./player.js";
import { createPedestrians } from "./npc.js";
import { createUI } from "./ui.js";

// ---------------- renderer & scene ----------------
const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// Optimasi: pixel ratio dibatasi & adaptif (turun saat FPS rendah, naik saat longgar)
const PR_CAP = Math.min(window.devicePixelRatio || 1, 1.5);
let curPR = PR_CAP;
renderer.setPixelRatio(curPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87bfe8);
scene.fog = new THREE.Fog(0x87bfe8, 140, 460);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1200);
camera.position.set(150, 60, 240);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6b4a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3b3, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -75; sun.shadow.camera.right = 75;
sun.shadow.camera.top = 75; sun.shadow.camera.bottom = -75;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 420;
sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);

// ---------------- dunia & aktor ----------------
const world = createWorld(scene);
const fleet = createFleet(scene);
const vehicles = fleet.vehicles;
const player = createPlayer(scene, 90, 194);
const peds = createPedestrians(scene, 44);

// interior rumah (dipakai semua properti milik pemain)
const INTERIOR = { x: 600, z: 600, door: { x: 600, z: 605.5 }, bed: { x: 596, z: 596 } };
buildInterior();

const uiHandlers = {};
const ui = createUI(uiHandlers);
const customVehicles = new Set();
let started = false;

// ---------------- state pemain ----------------
const SAVE_KEY = "jakarta-kota-kita-3d-v1";
const S = {
  name: "Warga Jakarta",
  money: 50000,
  health: 100, food: 70, energy: 85,
  wanted: 0,
  clockMin: 15 * 60 + 30,
  jobsDone: 0,
  ownedProps: new Set(),
  inside: false,
  returnPos: null,
  collapsing: false,
};
let currentVehicle = null;
let mission = null;
let timed = null; // {label, t, dur, onDone, cancelable}
let crimeClock = -100;   // waktu game terakhir berbuat kriminal
let wantedClock = 0;
let engineOsc = null, engineGain = null, audioCtx = null;
let soundOn = true;
let elapsed = 0;
let lastSaveAt = 0;
// timer throttle optimasi (HUD, minimap, visibilitas aktor, FPS adaptif)
let hudTimer = 0, minimapTimer = 0, actorVisTimer = 0;
let fpsFrames = 0, fpsLastMs = performance.now();
// vektor sementara (hindari alokasi tiap frame)
const _sunDir = new THREE.Vector3();
const _sunFocus = new THREE.Vector3();
const _camFocus = new THREE.Vector3();
const _camOff = new THREE.Vector3();
const _camLook = new THREE.Vector3();

loadSave();
applyOwnedPropsToWorld();

// penanda tujuan misi (sinar emas)
const missionMarker = new THREE.Group();
{
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 42, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 21; missionMarker.add(beam);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.3, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd60a }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.4; missionMarker.add(ring);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3, 12),
    new THREE.MeshBasicMaterial({ color: 0xffd60a }));
  cone.rotation.x = Math.PI; cone.position.y = 9; missionMarker.add(cone);
  missionMarker.visible = false;
  scene.add(missionMarker);
}

// ---------------- audio mini (WebAudio, tanpa file) ----------------
function ensureAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audioCtx.createOscillator();
    engineOsc.type = "sawtooth"; engineOsc.frequency.value = 55;
    const filt = audioCtx.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 320;
    engineGain = audioCtx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filt); filt.connect(engineGain); engineGain.connect(audioCtx.destination);
    engineOsc.start();
  } catch (e) { /* audio opsional */ }
}
function beep(freq, dur = 0.12, type = "sine", gain = 0.12, delay = 0) {
  if (!audioCtx || !soundOn) return;
  try {
    const t = audioCtx.currentTime + delay;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { }
}
const sfxCash = () => { beep(880, 0.09, "square", 0.08); beep(1320, 0.14, "square", 0.08, 0.07); };
const sfxError = () => beep(160, 0.22, "sawtooth", 0.1);
const sfxClick = () => beep(620, 0.06, "sine", 0.07);
function sfxHorn() { beep(392, 0.28, "square", 0.14); beep(494, 0.28, "square", 0.14); }

// ---------------- input ----------------
const keys = {};
let ePressed = false, fPressed = false;
let camYaw = 0, camPitch = 0.42, camDist = 10;
let lastDragAt = -100;
// Mode kamera: 0 Auto (ikut belakang kendaraan), 1 Bebas (posisi ikut pemain,
// arah putar sendiri), 2 Fly (terbang bebas dengan WASD). Ganti pakai V.
let camModeIdx = 0;
const CAM_MODES = [
  { id: "auto", label: "🎥 Kamera: Auto" },
  { id: "bebas", label: "🎥 Kamera: Bebas" },
  { id: "fly", label: "🎥 Kamera: Fly" },
];
const freePos = new THREE.Vector3(90, 14, 210);
let flySpeed = 22;
function setCamMode(idx, announce = true) {
  camModeIdx = ((idx % CAM_MODES.length) + CAM_MODES.length) % CAM_MODES.length;
  const mode = CAM_MODES[camModeIdx].id;
  const btn = document.getElementById("btn-camera");
  if (btn) btn.textContent = CAM_MODES[camModeIdx].label;
  if (mode === "fly") freePos.copy(camera.position);
  if (announce && started) {
    ui.toast(mode === "auto"
      ? "🎥 Kamera Auto: ngikut di belakang kendaraan."
      : mode === "bebas"
        ? "🎥 Kamera Bebas: posisi mengikuti kamu, arahnya putar sendiri pakai mouse drag."
        : "🕊 Kamera Fly: WASD terbang bebas • Spasi naik • C turun • Shift ngebut • scroll atur kecepatan. V buat balik.", "gold");
  }
  return mode;
}
document.getElementById("btn-camera")?.addEventListener("click", () => setCamMode(camModeIdx + 1));
function camLookDir(out) {
  return out.set(
    -Math.sin(camYaw) * Math.cos(camPitch),
    -Math.sin(camPitch),
    -Math.cos(camYaw) * Math.cos(camPitch));
}
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === "KeyE") ePressed = true;
  if (e.code === "KeyF") fPressed = true;
  if (e.code === "KeyH" && started) sfxHorn();
  if (e.code === "KeyV" && started) setCamMode(camModeIdx + 1);
  if (e.code === "KeyC" && CAM_MODES[camModeIdx].id !== "fly") camDist = camDist > 12 ? 6.5 : 16;
  if (e.code === "Escape" && ui.isModalOpen()) ui.closeModal();
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });

let dragging = false, lastMX = 0, lastMY = 0;
canvas.addEventListener("pointerdown", (e) => {
  dragging = true; lastMX = e.clientX; lastMY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastMX, dy = e.clientY - lastMY;
  lastMX = e.clientX; lastMY = e.clientY;
  camYaw -= dx * 0.005;
  camPitch = CAM_MODES[camModeIdx].id === "fly"
    ? clamp(camPitch + dy * 0.004, -1.25, 1.4)
    : clamp(camPitch + dy * 0.004, 0.06, 1.25);
  lastDragAt = elapsed;
});
canvas.addEventListener("pointerup", () => { dragging = false; });
canvas.addEventListener("pointercancel", () => { dragging = false; });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (CAM_MODES[camModeIdx].id === "fly") {
    flySpeed = clamp(flySpeed - Math.sign(e.deltaY) * 6, 6, 90);
  } else {
    camDist = clamp(camDist + Math.sign(e.deltaY) * 2.2, 3.5, 26);
  }
}, { passive: false });
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function readDriveInput() {
  const t = ui.touch;
  const fwd = keys.KeyW || keys.ArrowUp || t.fwd || (t.joyActive && t.joyY < -0.25);
  const back = keys.KeyS || keys.ArrowDown || t.back || (t.joyActive && t.joyY > 0.25);
  const left = keys.KeyA || keys.ArrowLeft || t.left || (t.joyActive && t.joyX < -0.3);
  const right = keys.KeyD || keys.ArrowRight || t.right || (t.joyActive && t.joyX > 0.3);
  return {
    throttle: fwd ? 1 : back ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    brake: !!(keys.Space),
    fwd, back, left, right,
  };
}
function readWalkInput() {
  const t = ui.touch;
  let fAmount = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let rAmount = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (t.joyActive) { fAmount += -t.joyY; rAmount += t.joyX; }
  if (t.left) rAmount -= 1;
  if (t.right) rAmount += 1;
  if (t.fwd) fAmount += 1;
  if (t.back) fAmount -= 1;
  const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
  const rightX = Math.cos(camYaw), rightZ = -Math.sin(camYaw);
  let mx = fwdX * fAmount + rightX * rAmount;
  let mz = fwdZ * fAmount + rightZ * rAmount;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  return {
    moveX: mx, moveZ: mz, mag: Math.min(1, m),
    sprint: !!(keys.ShiftLeft || keys.ShiftRight),
    jump: !!(keys.Space || t.jump),
  };
}

// ---------------- util lokal ----------------
function localToWorld(v, lx, ly, lz) {
  const c = Math.cos(v.heading), s = Math.sin(v.heading);
  return {
    x: v.pos.x + lx * c + lz * s,
    y: ly,
    z: v.pos.z - lx * s + lz * c,
  };
}
function addMoney(n, why) {
  S.money += n;
  ui.setMoney(S.money);
  if (why) ui.toast(`${n >= 0 ? "+" : ""}${formatRp(n)} — ${why}`, n >= 0 ? "gold" : "bad");
  saveSoon();
}
function addWanted(n) {
  S.wanted = clamp(S.wanted + n, 0, 5);
  crimeClock = elapsed;
}
function nearestVehicleTo(x, z, maxDist = 4, includePolice = false) {
  let best = null, bd = maxDist;
  for (const v of vehicles) {
    if (v.type === "polisi" && !includePolice) continue;
    const d = dist2D(x, z, v.pos.x, v.pos.z);
    if (d < bd) { bd = d; best = v; }
  }
  return best ? { v: best, d: bd } : null;
}
function nearestPed(x, z, maxDist = 2.4) {
  let best = null, bd = maxDist;
  for (const p of peds.peds) {
    if (p.pickCooldown > 0) continue;
    const d = dist2D(x, z, p.x, p.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function witnessedCrime(radius = 24) {
  const px = player.pos.x, pz = player.pos.z;
  for (const p of peds.peds) if (dist2D(px, pz, p.x, p.z) < radius) return true;
  for (const v of vehicles) if (v.type === "polisi" && dist2D(px, pz, v.pos.x, v.pos.z) < 55) return true;
  return false;
}

// ---------------- aksi berbatas waktu (nyuri, copet, shift, berobat) ----------------
function startTimed(label, dur, onDone, cancelable = true) {
  timed = { label, t: 0, dur, onDone, cancelable };
  ui.showProgress(label, 0);
}
function cancelTimed(msg) {
  if (!timed) return;
  const was = timed;
  timed = null;
  ui.hideProgress();
  if (msg) ui.toast(msg, "bad");
  was.onCancel?.();
}
function updateTimed(dt) {
  if (!timed) return;
  timed.t += dt;
  ui.showProgress(timed.label, clamp(timed.t / timed.dur, 0, 1));
  if (timed.t >= timed.dur) {
    const done = timed.onDone;
    timed = null;
    ui.hideProgress();
    done?.();
  }
}

// ---------------- kendaraan: masuk / keluar / curi ----------------
function enterVehicle(v, viaSteal = false) {
  if (v.type === "polisi") { ui.toast("Itu mobil polisi! Jangan macam-macam. 🚓", "bad"); sfxError(); return; }
  currentVehicle = v;
  v.mode = "driven";
  v.circle = null; v.route = null; v.chasePos = null;
  v.throttleInput = 0; v.steerInput = 0;
  player.state.mode = "ride";
  const carLike = v.isCarLike();
  player.setVisible(!carLike);
  ui.showVehTag(`${carLike ? "🚗" : v.type === "sepeda" ? "🚲" : "🛵"} ${VEHICLE_LABEL[v.type]}${v.stolen ? " (curian ⚠)" : v.owned && !v.stolen ? " (milikmu)" : ""} — E keluar • H klakson`);
  ui.toast(viaSteal ? `Berhasil nyuri ${VEHICLE_LABEL[v.type]}! Gas! 💨` : `Naik ${VEHICLE_LABEL[v.type]}. W jalan, S mundur/rem.`, "");
  sfxClick();
  saveSoon();
}
function exitVehicle() {
  const v = currentVehicle;
  if (!v) return;
  if (Math.abs(v.speed) > 3) { ui.toast("Berhenti dulu baru turun! Rem pakai S / Spasi.", "bad"); sfxError(); return; }
  const side = localToWorld(v, -(v.spec.radius + 1.1), 0, 0);
  v.parkHere();
  currentVehicle = null;
  cancelTimed("");
  player.resetPose();
  player.setVisible(true);
  player.pos.set(side.x, 0, side.z);
  player.state.heading = v.heading;
  player.state.y = 0; player.state.vy = 0; player.state.grounded = true;
  ui.hideVehTag(); ui.hideSpeedo();
  collideSideVehicles();
  player.update(0.001, { moveX: 0, moveZ: 0 }, world.colliders, world.circleColliders);
  saveSoon();
}
function collideSideVehicles() {
  for (const v of vehicles) {
    if (v === currentVehicle) continue;
    const d = dist2D(player.pos.x, player.pos.z, v.pos.x, v.pos.z);
    const min = v.spec.radius + 0.7;
    if (d < min && d > 0.01) {
      const dx = (player.pos.x - v.pos.x) / d, dz = (player.pos.z - v.pos.z) / d;
      player.pos.x = v.pos.x + dx * min;
      player.pos.z = v.pos.z + dz * min;
    }
  }
}

function tryStealVehicle(v) {
  if (!v || v === currentVehicle) return;
  if (v.type === "polisi") { ui.toast("Mobil polisi?! Sekali lagi mikir ya. 🚓", "bad"); sfxError(); return; }
  if (v.owned) { ui.toast(`Ini ${VEHICLE_LABEL[v.type].toLowerCase()} milikmu sendiri — tekan E untuk naik.`, ""); return; }
  if (v.mode === "traffic" && Math.abs(v.speed) > 13) {
    ui.toast("Kejar dulu! Kecepatan target terlalu tinggi untuk direbut.", "bad"); sfxError(); return;
  }
  const prevMode = v.mode;
  v.mode = "parked"; // berhenti (direbut) sementara proses curi
  const dur = v.spec.stealTime;
  startTimed(`🔓 Mencuri ${VEHICLE_LABEL[v.type]}… jangan bergerak!`, dur, () => {
    v.stolen = true; v.owned = true;
    const seen = witnessedCrime(26);
    let stars = v.type === "sepeda" ? (seen ? 1 : 0) : v.type === "motor" ? 1 : 2;
    if (v.type === "sepeda" && Math.random() < 0.25) stars = 1;
    if (stars > 0) {
      addWanted(stars);
      ui.toast(`Berhasil! Tapi ${seen ? "ADA YANG MELIHATMU" : "ada yang curiga"} — bintang polisi +${stars} ⭐`, "bad");
    }
    enterVehicle(v, true);
    saveSoon();
  }, true);
  timed.onCancel = () => { if (v.mode === "parked" && prevMode !== "parked") v.mode = prevMode; };
  beep(220, 0.15, "square", 0.08);
}

function tryPickpocket(ped) {
  if (!ped) return;
  startTimed("🤏 Mencopet dompet…", 1.1, () => {
    ped.pickCooldown = 35;
    if (Math.random() < 0.42) {
      ped.angry = 3;
      addWanted(1);
      ui.toast("Ketahuan! Orang itu marah & teriak — polisi +1 ⭐ Lepas dari polisi untuk hilang bintang.", "bad");
      sfxError();
    } else {
      const amt = randi(8000, 65000);
      addMoney(amt, "copetan");
      sfxCash();
      ped.angry = 1.5;
    }
  }, true);
}

// ---------------- properti & interior ----------------
function buildInterior() {
  const g = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 16), floorMat);
  floor.position.set(INTERIOR.x, -0.15, INTERIOR.z); g.add(floor);
  function wall(x, z, w, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, d), wallMat);
    m.position.set(x, 1.7, z); m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  wall(INTERIOR.x, INTERIOR.z - 8, 16, 0.5);
  wall(INTERIOR.x, INTERIOR.z + 8, 16, 0.5);
  wall(INTERIOR.x - 8, INTERIOR.z, 0.5, 16);
  wall(INTERIOR.x + 8, INTERIOR.z, 0.5, 16);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 16), wallMat);
  ceil.position.set(INTERIOR.x, 3.5, INTERIOR.z); g.add(ceil);
  // kasur
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.9 });
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2, 0.6, 3.2), bedMat);
  bed.position.set(INTERIOR.bed.x, 0.45, INTERIOR.bed.z); bed.castShadow = true; g.add(bed);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pillow.position.set(INTERIOR.bed.x, 0.85, INTERIOR.bed.z - 1); g.add(pillow);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: 0x6d4c2f }));
  frame.position.set(INTERIOR.bed.x, 0.8, INTERIOR.bed.z - 1.7); g.add(frame);
  // meja, kursi, TV, tanaman, karpet
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 1.2), new THREE.MeshStandardMaterial({ color: 0x8a5a33 }));
  table.position.set(INTERIOR.x + 4, 0.85, INTERIOR.z - 2); g.add(table);
  const tv = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 0.12), new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x1e3a5f, emissiveIntensity: 0.7 }));
  tv.position.set(INTERIOR.x, 1.7, INTERIOR.z - 7.6); g.add(tv);
  const plant = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0x2f7d32 }));
  plant.position.set(INTERIOR.x + 6, 1.2, INTERIOR.z + 6); g.add(plant);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(INTERIOR.x, 0.02, INTERIOR.z + 1); g.add(rug);
  const lampLight = new THREE.PointLight(0xffe0b3, 22, 22, 1.4);
  lampLight.position.set(INTERIOR.x, 3, INTERIOR.z); g.add(lampLight);
  scene.add(g);
}
function enterProperty(id) {
  const spot = world.propertySpots[id];
  const prop = PROPERTIES.find(p => p.id === id);
  if (!spot || !prop) return;
  S.returnPos = { x: spot.doorX, z: spot.doorZ, heading: Math.PI };
  S.inside = true;
  ui.fade(true);
  setTimeout(() => {
    player.pos.set(INTERIOR.x, 0, INTERIOR.z + 5);
    player.state.heading = Math.PI;
    player.state.bounds = { minX: INTERIOR.x - 7.2, maxX: INTERIOR.x + 7.2, minZ: INTERIOR.z - 7.2, maxZ: INTERIOR.z + 7.2 };
    ui.fade(false);
    ui.toast(`🏠 ${prop.name} — kasur di pojok kiri itu buat tidur (E). Pintu selatan buat keluar.`, "gold");
  }, 380);
}
function exitProperty() {
  const back = S.returnPos || { x: 90, z: 186 };
  S.inside = false;
  player.state.bounds = null;
  ui.fade(true);
  setTimeout(() => {
    player.pos.set(back.x, 0, back.z);
    player.state.heading = back.heading ?? Math.PI;
    ui.fade(false);
    saveSoon();
  }, 380);
}
function sleepNow() {
  if (timed) return;
  ui.fade(true);
  startTimed("😴 Tidur…", 2.2, () => {
    S.energy = 100;
    S.health = clamp(S.health + 45, 0, 100);
    S.food = clamp(S.food - 14, 0, 100);
    S.clockMin = (S.clockMin + 7 * 60) % 1440;
    ui.fade(false);
    ui.toast("😴 Bangun segar! Energi penuh, perut sedikit kempes. Sarapan dulu gih.", "gold");
    saveSoon();
  });
  timed.onDone = (orig => () => { orig?.(); })(timed.onDone);
}
function applyOwnedPropsToWorld() {
  for (const id of S.ownedProps) world.setPropertyOwned(id);
}
function updateGoalChip() {
  if (!S.ownedProps.has("apt-sudirman")) ui.setGoal("🎯 Target: kumpulkan Rp12 jt → beli Apartemen Sudirman");
  else if (!S.ownedProps.has("rumah-menteng")) ui.setGoal("🎯 Apartemen Sudirman ✓ — target: Rumah Menteng Rp35 jt");
  else if (!S.ownedProps.has("rumah-tebet")) ui.setGoal("🎯 Rumah Menteng ✓ — target: Rumah Tebet Asri Rp28 jt");
  else ui.setGoal("🏆 Sultan Jakarta! Semua properti utama milikmu.");
}

// ---------------- misi kerja ----------------
const DESTINATIONS = [
  { name: "Bundaran HI", x: 90, z: 182 },
  { name: "Gerbang Monas (Selatan)", x: -140, z: -104 },
  { name: "Gerbang Istana Negara", x: -28, z: -176 },
  { name: "Plaza Sudirman", x: 148, z: 110 },
  { name: "Grand HI Mall", x: 40, z: 110 },
  { name: "Kantor Kurir Thamrin", x: 60, z: 34 },
  { name: "Stasiun Menteng", x: 212, z: 40 },
  { name: "Menteng", x: 248, z: 62 },
  { name: "Sudirman Selatan", x: 90, z: 292 },
  { name: "Tebet", x: -176, z: 216 },
  { name: "Bengkel Pak Haji (Tenggara)", x: 238, z: 192 },
  { name: "Apartemen Sudirman", x: 138, z: 272 },
  { name: "Showroom Jakarta", x: 150, z: 256 },
  { name: "Stasiun Gambir", x: -150, z: -322 },
  { name: "Tanah Abang", x: -315, z: 160 },
  { name: "Glodok (Daan Mogot)", x: -422, z: -80 },
  { name: "Cikini", x: 292, z: -160 },
  { name: "Kemayoran", x: 140, z: -322 },
  { name: "Kuningan", x: 90, z: 362 },
  { name: "Pancoran", x: 250, z: 362 },
  { name: "Apartemen Kuningan", x: -88, z: 314 },
];
function acceptJob(job) {
  if (mission) { ui.toast("Selesaikan kerjaan sekarang dulu ya.", "bad"); return; }
  // titik ambil = posisi pemain saat mengambil kerjaan (Ojol HI/Gambir, taksi Sudirman/Kuningan, dll)
  const from = { x: player.pos.x, z: player.pos.z };
  const options = DESTINATIONS.filter(d => dist2D(d.x, d.z, from.x, from.z) > 80);
  const dest = options[Math.floor(Math.random() * options.length)];
  const dist = Math.round(dist2D(from.x, from.z, dest.x, dest.z));
  const pay = Math.round(job.basePay + dist * job.perMeter);
  const parTime = Math.max(35, dist / 11 * 1.7);
  mission = { job, dest, dist, pay, parTime, t: 0, stopT: 0 };
  missionMarker.position.set(dest.x, 0, dest.z);
  missionMarker.visible = true;
  const vehHint = currentVehicle ? `Pakai ${VEHICLE_LABEL[currentVehicle.type].toLowerCase()}mu itu enak!` : "Jalan kaki bisa, tapi naik kendaraan jauh lebih cepat.";
  ui.toast(`💼 ${job.title}: antar ke ${dest.name} (${dist} m). ${vehHint}`, "gold");
  ui.showMission(`💼 ${job.title}`, `Ke ${dest.name} • ${dist} m`, `💰 ${formatRp(pay)}${pay > 150000 ? " +tip" : ""}`);
  sfxClick();
}
function cancelMission(msg = true) {
  if (!mission) return;
  mission = null;
  missionMarker.visible = false;
  ui.hideMission();
  if (msg) ui.toast("Kerjaan dibatalkan. Nggak dibayar ya — ambil lagi di Ojol Base / Kantor Kurir / Pool Taksi.", "bad");
}
function completeMission() {
  const m = mission;
  if (!m) return;
  let pay = m.pay;
  let tip = 0;
  if (m.t < m.parTime) { tip = Math.round(pay * 0.3); pay += tip; }
  mission = null;
  missionMarker.visible = false;
  ui.hideMission();
  S.jobsDone += 1;
  addMoney(pay, `kerja ${m.job.title.toLowerCase()} selesai di ${m.dest.name}${tip ? ` (termasuk tip ${formatRp(tip)} karena cepat!)` : ""}`);
  sfxCash();
  saveSoon();
}

// ---------------- polisi ----------------
const policeVehicles = vehicles.filter(v => v.type === "polisi");
function nearestPoliceDist() {
  let best = Infinity;
  for (const p of policeVehicles) best = Math.min(best, dist2D(player.pos.x, player.pos.z, p.pos.x, p.pos.z));
  return best;
}
function bustPlayer(voluntary = false) {
  if (S.busting) return;
  S.busting = true;
  const fine = voluntary ? Math.min(Math.round(S.money * 0.08), 300000) : Math.min(Math.round(S.money * 0.15), 500000);
  const hadStolen = currentVehicle && currentVehicle.stolen;
  ui.fade(true);
  setTimeout(() => {
    if (fine > 0) S.money -= fine;
    if (currentVehicle && currentVehicle.stolen) {
      // sita & parkir di pos polisi
      const v = currentVehicle;
      exitVehicleForce();
      v.setPos(64, -52, 0.8);
      v.stolen = false; v.owned = false;
      v.parkHere();
    } else if (currentVehicle) {
      exitVehicleForce();
    }
    S.wanted = 0;
    S.inside = false;
    player.state.bounds = null;
    player.resetPose();
    player.setVisible(true);
    player.pos.set(52, 0, -50);
    player.state.heading = Math.PI;
    ui.setMoney(S.money);
    ui.hideVehTag(); ui.hideSpeedo();
    ui.fade(false);
    ui.toast(fine > 0
      ? `🚓 KETANGKAP! Denda ${formatRp(fine)}${hadStolen ? " & kendaraan curian disita polisi" : ""}. Dibebaskan di Pos Polisi Monas.`
      : `🚓 Ketangkap! Untung dompet kosong — cuma disita kendaraan curianmu.`, "bad");
    sfxError();
    S.busting = false;
    saveSoon();
  }, 600);
}
function exitVehicleForce() {
  const v = currentVehicle;
  if (!v) return;
  v.parkHere();
  currentVehicle = null;
  player.resetPose();
}
// Optimasi: aktor jauh dari kamera tidak dirender (simulasi tetap jalan).
// NPC >130m dan kendaraan >300m dari kamera disembunyikan — di luar itu
// mereka sudah tertelan kabut, jadi tidak terlihat berbeda bagi pemain.
function updateActorVisibility() {
  const cx = camera.position.x, cz = camera.position.z;
  for (const p of peds.peds) {
    const dx = p.x - cx, dz = p.z - cz;
    p.group.visible = (dx * dx + dz * dz) < 130 * 130;
  }
  for (const v of vehicles) {
    if (v === currentVehicle) { v.group.visible = true; continue; }
    const dx = v.pos.x - cx, dz = v.pos.z - cz;
    v.group.visible = (dx * dx + dz * dz) < 300 * 300;
  }
}

function updatePolice(dt) {
  const pd = nearestPoliceDist();
  for (const p of policeVehicles) {
    if (S.wanted > 0 && !S.inside && dist2D(player.pos.x, player.pos.z, p.pos.x, p.pos.z) < 60) {
      p.chasePos = { x: player.pos.x, z: player.pos.z };
      p.mode = "police";
    } else {
      p.chasePos = null;
      if (p.mode !== "police") p.mode = "police";
    }
  }
  // bintang turun kalau luput dari pengawasan cukup lama
  const crimeAge = elapsed - crimeClock;
  if (S.wanted > 0 && crimeAge > 8) {
    wantedClock += dt * (pd > 75 ? 2 : 1);
    if (wantedClock > 22) {
      wantedClock = 0;
      S.wanted -= 1;
      if (S.wanted > 0) ui.toast("Polisi kehilangan jejakmu… ⭐ makin redup.", "");
    }
  } else {
    wantedClock = 0;
  }
  // ketangkap
  if (S.wanted > 0 && !S.inside && !S.busting && pd < 3.4) {
    const slowEnough = !currentVehicle || Math.abs(currentVehicle.speed) < 3.5;
    if (slowEnough) bustPlayer(false);
  }
}

// ---------------- interaksi E ----------------
function openFoodShop() { ui.shopModal(S.money, buyFood, workShift); }
function buyFood(foodId) {
  const f = FOODS.find(x => x.id === foodId);
  if (!f) return;
  if (S.money < f.price) { ui.toast("Uang kurang! Kerja dulu atau shift di warung.", "bad"); sfxError(); return; }
  S.money -= f.price;
  S.food = clamp(S.food + f.food, 0, 100);
  S.energy = clamp(S.energy + f.energy, 0, 100);
  S.health = clamp(S.health + 4, 0, 100);
  ui.toast(`😋 ${f.name} — kenyang +${f.food}. ${formatRp(f.price)} dibayar.`, "gold");
  sfxCash();
  ui.setMoney(S.money);
  saveSoon();
  openFoodShop();
}
function workShift() {
  ui.closeModal();
  startTimed("💼 Bekerja di warung… melayani pelanggan", 4, () => {
    addMoney(rand(32000, 40000), "upah shift warung");
    S.energy = clamp(S.energy - 4, 0, 100);
    sfxCash();
    openFoodShop();
  }, false);
}
function healAtClinic() {
  if (S.health >= 99) { ui.toast("Kamu sehat-sehat aja kok. 💪"); return; }
  if (S.money < 20000) { ui.toast("Uang berobat kurang (Rp20 rb). Kerja dulu ya.", "bad"); sfxError(); return; }
  startTimed("🏥 Berobat di Klinik Sehat…", 1.8, () => {
    addMoney(-20000, "biaya berobat");
    S.health = 100;
    ui.toast("🏥 Sembuh total! Badan segar lagi.", "gold");
    sfxCash();
  });
}
function sleepAtKos() {
  if (S.ownedProps.has("kos-monaz")) { enterProperty("kos-monaz"); return; }
  ui.confirmModal("🛏 Kos Eksklusif Monas", "Sewa kamar semalam?",
    `<p style="color:var(--muted);line-height:1.7">Tidur sampai pagi: energi penuh & kesehatan pulih, tapi perut ikut kempes. Biaya <b style="color:#fff">Rp50.000</b>.</p>`,
    () => {
      if (S.money < 50000) { ui.toast("Uang kurang buat sewa kamar (Rp50 rb).", "bad"); sfxError(); return; }
      S.money -= 50000; ui.setMoney(S.money);
      ui.fade(true);
      startTimed("😴 Tidur di kos…", 2.2, () => {
        S.energy = 100; S.health = clamp(S.health + 50, 0, 100);
        S.food = clamp(S.food - 16, 0, 100);
        S.clockMin = (S.clockMin + 8 * 60) % 1440;
        ui.fade(false);
        ui.toast("😴 Tidur nyenyak di kos. Energi penuh!", "gold");
        saveSoon();
      });
      timed.onDone = ((orig) => () => { orig?.(); })(timed.onDone);
    }, "Tidur (Rp50 rb)");
}
function buyProperty(id) {
  const p = PROPERTIES.find(x => x.id === id);
  if (!p || S.ownedProps.has(id)) return;
  if (S.money < p.price) { ui.toast("Uang belum cukup.", "bad"); sfxError(); return; }
  S.money -= p.price;
  S.ownedProps.add(id);
  world.setPropertyOwned(id);
  ui.setMoney(S.money);
  ui.toast(`🎉 SELAMAT! "${p.name}" sekarang milikmu. Datangi pintunya & tekan E untuk masuk.`, "gold");
  sfxCash(); beep(523, 0.15, "square", 0.1, 0.1); beep(784, 0.2, "square", 0.1, 0.22);
  updateGoalChip();
  saveSoon();
  ui.propertyModal(S.money, S.ownedProps, buyProperty);
}
function buyShowroomVehicle(item) {
  if (S.money < item.price) { ui.toast("Uang kurang.", "bad"); sfxError(); return; }
  S.money -= item.price;
  const slots = [[126, 268, -Math.PI / 2], [126, 276, -Math.PI / 2], [126, 258, -Math.PI / 2], [138, 268, -Math.PI / 2]];
  const used = customVehicles.size;
  const s = slots[used % slots.length];
  const offset = Math.floor(used / slots.length) * 5;
  const v = new Vehicle(item.type, s[0] - offset, s[1] + (used % 2) * 1.5, s[2], null, "parked");
  v.owned = true;
  scene.add(v.group);
  vehicles.push(v);
  customVehicles.add(v);
  ui.setMoney(S.money);
  ui.toast(`🎉 ${item.name} milikmu! Parkir di depan showroom — tekan E di sebelahnya untuk naik.`, "gold");
  sfxCash();
  saveSoon();
  ui.showroomModal(S.money, buyShowroomVehicle);
}
function sellVehicleAtBengkel(v) {
  const range = SELL_PRICE[v.type] || [500000, 1000000];
  const price = Math.round(rand(range[0], range[1]) / 1000) * 1000;
  const wasStolen = v.stolen;
  scene.remove(v.group);
  const idx = vehicles.indexOf(v);
  if (idx >= 0) vehicles.splice(idx, 1);
  customVehicles.delete(v);
  if (fleet.playerBike === v) fleet.playerBike = null;
  if (currentVehicle === v) { currentVehicle = null; ui.hideVehTag(); ui.hideSpeedo(); }
  addMoney(price, `menjual ${VEHICLE_LABEL[v.type].toLowerCase()} ke Bengkel Pak Haji`);
  sfxCash();
  if (wasStolen && Math.random() < 0.3) {
    addWanted(1);
    ui.toast("Pak Haji berbisik: barusan ada mobil polisi muter area… +1 ⭐ Hati-hati!", "bad");
  } else {
    ui.toast("Pak Haji: \"Aman, nak. Transaksi beres.\" 🤝");
  }
  saveSoon();
}
function surrenderAtPolice() {
  if (S.wanted <= 0) {
    ui.toast("🚓 Pak Polisi: \"Selamat datang di Pos Polisi Monas. Lapor apa? Kalau nggak ada, hati-hati di jalan!\"");
    return;
  }
  ui.confirmModal("🚓 Menyerahkan Diri", "Serahkan diri ke Pos Polisi?",
    `<p style="color:var(--muted);line-height:1.7">Bintangmu ⭐×${S.wanted}. Menyerahkan diri: denda lebih ringan (8% dompet) tapi tetap disita kendaraan curian & kamu ditahan di pos ini.</p>`,
    () => bustPlayer(true), "Serahkan diri");
}

// ---------------- prompt & eksekusi E ----------------
let currentAction = null; // {key, text, steal, run}
function computeInteractions() {
  currentAction = null;
  if (!started || ui.isModalOpen()) { ui.hidePrompt(); return; }
  // di dalam rumah
  if (S.inside) {
    const nearBed = dist2D(player.pos.x, player.pos.z, INTERIOR.bed.x, INTERIOR.bed.z) < 3.6;
    if (nearBed) setAction("E", "🛏 Tidur di kasur (pulihkan energi)", false, sleepNow);
    else setAction("E", "🚪 Keluar rumah", false, exitProperty);
    return;
  }
  // sedang nyetir
  if (currentVehicle) {
    setAction("E", `Turun dari ${VEHICLE_LABEL[currentVehicle.type].toLowerCase()}`, false, exitVehicle);
    return;
  }
  if (timed) { ui.hidePrompt(); return; } // progres berjalan

  const px = player.pos.x, pz = player.pos.z;
  // kendaraan terdekat (termasuk polisi agar muncul peringatan)
  const near = nearestVehicleTo(px, pz, 4.2, true);
  const nearCopet = nearestPed(px, pz, 2.4);

  // bengkel: jual kendaraan di dekatnya lebih dulu
  const bengkelSpot = world.interactSpots.find(s => s.id === "bengkel");
  if (bengkelSpot && dist2D(px, pz, bengkelSpot.x, bengkelSpot.z) < bengkelSpot.r + 2) {
    const sellCandidate = nearestVehicleTo(bengkelSpot.x, bengkelSpot.z, 10);
    if (sellCandidate && sellCandidate.v.type !== "polisi") {
      const range = SELL_PRICE[sellCandidate.v.type] || [0, 0];
      setAction("E", `🔧 Jual ${VEHICLE_LABEL[sellCandidate.v.type].toLowerCase()} (${formatRp(range[0])}–${formatRp(range[1])})`, false,
        () => ui.bengkelModal(sellCandidate.v, range, () => sellVehicleAtBengkel(sellCandidate.v)));
      return;
    }
  }

  if (near) {
    const v = near.v;
    const label = VEHICLE_LABEL[v.type];
    if (v.type === "polisi") {
      setAction("E", "🚓 Mobil polisi — jangan disentuh!", false, () => { ui.toast("Pak Polisi melotot ke arahmu. Mending pergi. 🚓", "bad"); sfxError(); });
    } else if (v.owned) {
      setAction("E", `Naik ${label.toLowerCase()}${v.stolen ? " curian" : " milikmu"}`, false, () => enterVehicle(v, false));
    } else if (v.mode === "traffic") {
      setAction("F", `Rebut ${label.toLowerCase()} yang jalan (F) — E buat ikut jalan pelan`, true, () => tryStealVehicle(v));
    } else {
      setAction("E", `Naik ${label.toLowerCase()} — tekan F untuk mencuri`, false, () => {
        ui.toast(`🔒 ${label} ini punya orang! Tekan F untuk nyuri (ada progress & resiko polisi), atau cari kendaraan milikmu / beli di showroom.`, "bad");
        sfxError();
      });
      return;
    }
    // F tetap bisa dari prompt yang sama (ditangani handleF)
    return;
  }

  if (nearCopet) {
    setAction("F", "🤏 Copet pejalan kaki ini (F) — resiko ketahuan!", true, () => tryPickpocket(nearCopet));
    return;
  }

  // titik interaksi statis
  let bestSpot = null, bd = Infinity;
  for (const s of world.interactSpots) {
    const d = dist2D(px, pz, s.x, s.z);
    if (d < s.r && d < bd) { bd = d; bestSpot = s; }
  }
  if (bestSpot) {
    const spot = bestSpot;
    setAction("E", spot.label, false, () => runSpot(spot));
  } else {
    ui.hidePrompt();
  }
}
function setAction(key, text, isSteal, run) {
  currentAction = { key, text, isSteal, run };
  ui.showPrompt(key, text, isSteal);
}
function runSpot(spot) {
  const id = spot.id;
  if (id === "food") openFoodShop();
  else if (id.startsWith("job:")) {
    const job = JOBS.find(j => j.id === id.slice(4));
    if (job) ui.jobModal(job, S.money, acceptJob);
  }
  else if (id === "property-office") ui.propertyModal(S.money, S.ownedProps, buyProperty);
  else if (id.startsWith("property:")) {
    const pid = id.slice(9);
    if (S.ownedProps.has(pid)) enterProperty(pid);
    else ui.propertyModal(S.money, S.ownedProps, buyProperty);
  }
  else if (id === "bengkel") ui.bengkelModal(null, null, null);
  else if (id === "showroom") ui.showroomModal(S.money, buyShowroomVehicle);
  else if (id === "clinic") healAtClinic();
  else if (id === "sleep-kos") sleepAtKos();
  else if (id === "police") surrenderAtPolice();
}
function handleF() {
  if (!started || ui.isModalOpen() || currentVehicle || S.inside || timed) return;
  const px = player.pos.x, pz = player.pos.z;
  const near = nearestVehicleTo(px, pz, 4.2);
  if (near && !near.v.owned) { tryStealVehicle(near.v); return; }
  const ped = nearestPed(px, pz, 2.4);
  if (ped) { tryPickpocket(ped); return; }
  if (near && near.v.owned) { enterVehicle(near.v, false); return; }
}
function handleE() {
  if (!started || ui.isModalOpen()) return;
  if (timed) return;
  currentAction?.run?.();
}

// ---------------- simpan / muat ----------------
function saveSoon() {
  // simpan langsung (murah) agar transaksi aman
  try {
    const data = {
      name: S.name, money: S.money, health: S.health, food: S.food, energy: S.energy,
      clockMin: S.clockMin, jobsDone: S.jobsDone,
      ownedProps: [...S.ownedProps],
      x: player.pos.x, z: player.pos.z, heading: player.state.heading,
      inside: false,
      custom: [...customVehicles].map(v => ({ type: v.type, x: v.pos.x, z: v.pos.z, heading: v.heading, color: v.color, stolen: v.stolen })),
      bikeSold: !fleet.playerBike,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) { }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    S.name = d.name || S.name;
    S.money = typeof d.money === "number" ? d.money : S.money;
    S.health = clamp(d.health ?? 100, 5, 100);
    S.food = clamp(d.food ?? 70, 0, 100);
    S.energy = clamp(d.energy ?? 85, 0, 100);
    S.clockMin = d.clockMin ?? S.clockMin;
    S.jobsDone = d.jobsDone || 0;
    S.ownedProps = new Set(d.ownedProps || []);
    if (d.bikeSold && fleet.playerBike) {
      scene.remove(fleet.playerBike.group);
      const i = vehicles.indexOf(fleet.playerBike);
      if (i >= 0) vehicles.splice(i, 1);
      fleet.playerBike = null;
    }
    for (const c of d.custom || []) {
      if (!SPECS[c.type]) continue;
      const v = new Vehicle(c.type, c.x, c.z, c.heading, c.color, "parked");
      v.owned = true; v.stolen = !!c.stolen;
      scene.add(v.group);
      vehicles.push(v);
      customVehicles.add(v);
    }
    if (typeof d.x === "number" && typeof d.z === "number" && Math.abs(d.x) < 540 && Math.abs(d.z) < 540) {
      player.pos.set(d.x, 0, d.z);
    }
    const nameInput = document.getElementById("input-name");
    if (nameInput && d.name) nameInput.value = d.name;
  } catch (e) { /* simpanan rusak -> mulai baru */ }
}

// ---------------- mulai game ----------------
document.getElementById("btn-start").addEventListener("click", startGame);
document.getElementById("input-name").addEventListener("keydown", (e) => {
  if (e.code === "Enter") startGame();
});
function startGame() {
  if (started) return;
  ensureAudio();
  const typed = ui.getNameInput();
  if (typed) S.name = typed.slice(0, 18);
  started = true;
  ui.hideStart();
  ui.showHud(true);
  ui.showTouch(window.matchMedia("(pointer:coarse)").matches);
  ui.setPlayerName(S.name);
  ui.setMoney(S.money);
  updateGoalChip();
  applyOwnedPropsToWorld();
  {
    const yawP = parseFloat(new URLSearchParams(location.search).get("yaw"));
    camYaw = Number.isFinite(yawP) ? yawP : 0;
  }
  camPitch = 0.42;
  setCamMode(0, false);
  if (audioCtx?.state === "suspended") audioCtx.resume();
  sfxCash();
  const hasSave = !!localStorage.getItem(SAVE_KEY);
  ui.toast(hasSave ? `Selamat datang lagi, ${S.name}! Dompet & properti kamu aman tersimpan.` : `Halo, ${S.name}! Sepeda tuamu parkir di Bundaran HI (selatan). Tekan E buat naik.`, "gold");
  setTimeout(() => {
    if (started) ui.toast("🎯 Ikuti panah emas: ke Ojol Base HI buat kerja pertama, atau jalan-jalan dulu ke Monas & Istana Negara.");
  }, 4200);
  saveSoon();
}

// ---------------- handler dari ui.js ----------------
uiHandlers.onHelp = () => ui.helpModal();
uiHandlers.onCancelMission = () => cancelMission(true);
uiHandlers.onSoundToggle = (on) => {
  soundOn = on;
  if (engineGain && !on) engineGain.gain.value = 0;
  if (on) ui.toast("🔊 Suara dinyalakan.");
};
uiHandlers.onReset = () => {
  ui.confirmModal("🗑 Mulai dari Nol?", "Hapus semua simpanan?",
    `<p style="color:var(--muted);line-height:1.7">Dompet, properti, kendaraan milik, dan posisi kamu akan dihapus. Game mulai baru dari Bundaran HI dengan Rp50.000.</p>`,
    () => {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
      location.reload();
    }, "Ya, hapus simpanan");
};
uiHandlers.onModalClose = () => { /* shift kerja tetap berjalan walau modal ditutup */ };

// ---------------- HUD & waktu ----------------
let lastWantedShown = -1;
let warnFoodAt = -100, warnEnergyAt = -100, bumpAt = -100, camShake = 0;
function refreshHUD() {
  ui.setMoney(S.money);
  ui.setBars(S.health, S.food, S.energy);
  if (S.wanted !== lastWantedShown) { lastWantedShown = S.wanted; ui.setWanted(S.wanted); }
  const hh = String(Math.floor(S.clockMin / 60) % 24).padStart(2, "0");
  const mm2 = String(Math.floor(S.clockMin % 60)).padStart(2, "0");
  ui.setClock(`${hh}:${mm2} WIB`);
  const rep = S.jobsDone > 0
    ? `⭐ ${S.jobsDone} kerjaan selesai • ${S.ownedProps.size} properti`
    : "Reputasi: warga baru Jakarta";
  ui.setReputation(rep);
  player.state.energySlow = S.energy <= 2;
}
const colDay = new THREE.Color(0x87bfe8);
const colSunset = new THREE.Color(0xff9e64);
const colNight = new THREE.Color(0x0d1526);
const tmpCol = new THREE.Color();
function updateSunAndClock(focus) {
  const mins = S.clockMin;
  const phase = (((mins - 360) % 1440) + 1440) % 1440 / 1440 * Math.PI * 2;
  const elev = Math.sin(phase);
  const sunDir = _sunDir.set(Math.cos(phase), Math.max(elev, 0.12), 0.45).normalize();
  sun.position.copy(focus).addScaledVector(sunDir, 210);
  sun.target.position.copy(focus);
  sun.intensity = clamp(elev, 0, 1) * 2.1 + 0.05;
  sun.color.setHSL(0.1, elev < 0.25 ? 0.85 : 0.45, elev < 0.25 ? 0.68 : 0.82);
  hemi.intensity = 0.32 + clamp(elev + 0.25, 0, 1) * 0.65;
  if (elev > 0.15) tmpCol.copy(colSunset).lerp(colDay, clamp((elev - 0.15) / 0.5, 0, 1));
  else if (elev > -0.12) tmpCol.copy(colNight).lerp(colSunset, clamp((elev + 0.12) / 0.27, 0, 1));
  else tmpCol.copy(colNight);
  scene.background.copy(tmpCol);
  scene.fog.color.copy(tmpCol);
  scene.fog.far = lerp(310, 480, clamp(elev + 0.2, 0, 1));
}

// ---------------- statistik tubuh ----------------
function updateStats(dt) {
  const running = !currentVehicle && player.state.speed > 8;
  S.food = clamp(S.food - dt * (running ? 0.42 : currentVehicle ? 0.3 : 0.27), 0, 100);
  S.energy = clamp(S.energy - dt * (running ? 0.3 : 0.17), 0, 100);
  if (S.food <= 0) {
    S.health = clamp(S.health - dt * 1.6, 0, 100);
    if (elapsed - warnFoodAt > 14) { warnFoodAt = elapsed; ui.toast("🍗 PERUT KOSONG! Makan di Warung Monas / Kafe HI sebelum pingsan.", "bad"); }
  } else if (S.food > 55 && S.energy > 15 && S.health < 100) {
    S.health = clamp(S.health + dt * 0.8, 0, 100);
  }
  if (S.energy <= 0 && elapsed - warnEnergyAt > 18) {
    warnEnergyAt = elapsed;
    ui.toast("⚡ Energi habis! Tidur di kos/properti atau minum kopi. Jalanmu melambat.", "bad");
  }
  if (S.health <= 0 && !S.collapsing && started) collapsePlayer();
}
function collapsePlayer() {
  S.collapsing = true;
  if (currentVehicle) exitVehicleForce();
  ui.hideVehTag(); ui.hideSpeedo();
  ui.fade(true);
  setTimeout(() => {
    const bill = Math.min(S.money, 25000);
    S.money -= bill;
    S.inside = false;
    player.state.bounds = null;
    player.resetPose();
    player.setVisible(true);
    player.pos.set(-158, 0, 38);
    player.state.heading = Math.PI;
    S.health = 45; S.food = Math.max(S.food, 25); S.energy = 30;
    S.wanted = 0;
    ui.setMoney(S.money);
    ui.fade(false);
    S.collapsing = false;
    ui.toast(`😵 Kamu pingsan kelaparan dan dibawa ke Klinik Sehat. Biaya ${formatRp(bill)}. Makan dulu!`, "bad");
    saveSoon();
  }, 700);
}

// ---------------- misi ----------------
function updateMission(dt) {
  if (!mission) return;
  mission.t += dt;
  const focus = currentVehicle ? currentVehicle.pos : player.pos;
  const d = dist2D(focus.x, focus.z, mission.dest.x, mission.dest.z);
  const targetHeading = Math.atan2(mission.dest.x - focus.x, mission.dest.z - focus.z);
  const camForwardHeading = camYaw + Math.PI;
  const rel = -wrapAngle(targetHeading - camForwardHeading);
  ui.setMissionArrow(Math.round(rel * 180 / Math.PI));
  ui.showMission(`💼 ${mission.job.title}`, `${mission.dest.name} • ${Math.round(d)} m ${mission.t < mission.parTime ? "• kejar bonus tip!" : ""}`, `💰 ${formatRp(mission.pay)}`);
  missionMarker.rotation.y += dt * 1.5;
  const pulse = 1 + Math.sin(elapsed * 4) * 0.12;
  missionMarker.scale.set(pulse, 1, pulse);
  // selesai kalau berhenti di titik tujuan
  const slowEnough = currentVehicle ? Math.abs(currentVehicle.speed) < 1.5 : true;
  if (d < 9 && slowEnough && !timed) {
    mission.stopT += dt;
    ui.showProgress("📦 Menyelesaikan antar…", clamp(mission.stopT / 0.7, 0, 1));
    if (mission.stopT >= 0.7) { ui.hideProgress(); completeMission(); }
  } else {
    mission.stopT = 0;
    if (!timed) ui.hideProgress();
  }
}

// ---------------- kamera ----------------
function updateCamera(dt, t) {
  if (!started) {
    const a = t * 0.06;
    camera.position.set(90 + Math.cos(a) * 72, 34, 140 + Math.sin(a) * 72);
    camera.lookAt(90, 4, 140);
    camera.fov = 58; camera.updateProjectionMatrix();
    return;
  }
  if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }
  const camMode = CAM_MODES[camModeIdx].id;
  if (camMode === "fly") {
    camera.position.copy(freePos);
    const look = camLookDir(_camLook);
    camera.lookAt(freePos.x + look.x * 12, freePos.y + look.y * 12, freePos.z + look.z * 12);
    return;
  }
  // Auto: kamera mengejar belakang kendaraan. Bebas: yaw tidak disentuh (putar manual).
  if (camMode === "auto" && currentVehicle && Math.abs(currentVehicle.speed) > 5 && elapsed - lastDragAt > 2.5) {
    camYaw = angleLerp(camYaw, currentVehicle.heading + Math.PI, clamp(dt * 2.4, 0, 1));
  }
  const focusObj = currentVehicle || player;
  const focus = _camFocus.set(focusObj.pos.x, (currentVehicle ? 1.5 : 1.6) + focusObj.pos.y, focusObj.pos.z);
  let dist = camDist;
  if (currentVehicle) dist = clamp(camDist, 9, 26);
  if (S.inside) dist = Math.min(dist, 4.2);
  const pitch = S.inside ? 0.32 : camPitch;
  const off = _camOff.set(
    Math.sin(camYaw) * Math.cos(pitch) * dist,
    Math.sin(pitch) * dist + 1.2,
    Math.cos(camYaw) * Math.cos(pitch) * dist
  );
  camera.position.copy(focus).add(off);
  if (camShake > 0.01) {
    camShake *= Math.pow(0.001, dt); // redup cepat
    camera.position.x += rand(-1, 1) * camShake;
    camera.position.y += rand(-1, 1) * camShake * 0.6;
  }
  camera.lookAt(focus.x, focus.y + 0.5, focus.z);
}

// Gerakan kamera Fly: WASD mengikuti arah pandang, Spasi naik, C/Control turun, Shift ngebut.
const _flyLook = new THREE.Vector3();
const _flyRight = new THREE.Vector3();
function updateFly(dt, active) {
  if (CAM_MODES[camModeIdx].id !== "fly") return;
  camLookDir(_flyLook);
  _flyRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
  if (active) {
    const t = ui.touch;
    const fwdIn = clamp(
      ((keys.KeyW || keys.ArrowUp || t.fwd) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown || t.back) ? 1 : 0)
      + (t.joyActive ? -t.joyY : 0), -1, 1);
    const rightIn = clamp(
      ((keys.KeyD || keys.ArrowRight || t.right) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft || t.left) ? 1 : 0)
      + (t.joyActive ? t.joyX : 0), -1, 1);
    const upIn = ((keys.Space || t.jump) ? 1 : 0) - ((keys.KeyC || keys.ControlLeft || keys.ControlRight) ? 1 : 0);
    const speed = flySpeed * ((keys.ShiftLeft || keys.ShiftRight) ? 2.4 : 1);
    freePos.addScaledVector(_flyLook, fwdIn * speed * dt);
    freePos.addScaledVector(_flyRight, rightIn * speed * dt);
    freePos.y += upIn * speed * dt;
    freePos.x = clamp(freePos.x, -560, 560);
    freePos.z = clamp(freePos.z, -560, 560);
    freePos.y = clamp(freePos.y, 0.6, 220);
  }
}

// ---------------- loop utama ----------------
const clock3 = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock3.getDelta(), 0.05);
  const t = clock3.elapsedTime;
  elapsed += dt;

  // sentuhan -> tombol E/F
  if (ui.touch.actionPressed) { ePressed = true; ui.touch.actionPressed = false; }
  if (ui.touch.stealPressed) { fPressed = true; ui.touch.stealPressed = false; }

  const modalOpen = ui.isModalOpen();

  // batalkan curian/copet kalau pemain bergerak kabur
  if (started && timed && timed.cancelable && !modalOpen) {
    if (currentVehicle) { cancelTimed("Gagal — kamu harus diam saat mencuri!"); }
    else {
      const wi = readWalkInput();
      if (wi.mag > 0.25) { cancelTimed("Gagal — jangan bergerak saat mencuri!"); }
    }
  }

  // interaksi (sebelum update gerak agar snappy)
  if (started) {
    computeInteractions();
    if (ePressed) handleE();
    if (fPressed) handleF();
  }
  ePressed = false; fPressed = false;

  updateTimed(dt);

  // jam dalam game: 1 menit game per detik nyata
  if (started) S.clockMin = (S.clockMin + dt) % 1440;

  // input gerak
  const walkIn = readWalkInput();
  const driveIn = readDriveInput();
  const canMove = started && !modalOpen && !S.busting && !S.collapsing && CAM_MODES[camModeIdx].id !== "fly";

  if (currentVehicle) {
    const v = currentVehicle;
    if (canMove) {
      v.throttleInput = driveIn.throttle;
      v.steerInput = driveIn.steer;
      v.brakeInput = driveIn.brake;
    } else { v.throttleInput = 0; v.steerInput = 0; v.brakeInput = true; }
  }

  const vehCtx = {
    colliders: world.colliders,
    circleColliders: world.circleColliders,
    vehicleCircles: world.vehicleCircles,
    isOnRoad: world.isOnRoad,
    playerPos: currentVehicle ? currentVehicle.pos : player.pos,
    onBump: (speed) => {
      if (elapsed - bumpAt < 0.4) return;
      bumpAt = elapsed;
      camShake = clamp(speed / 18, 0.15, 1.1);
      beep(90, 0.18, "square", 0.16);
      if (speed > 13) ui.toast("💥 DUAR! Nabrak! Hati-hati, kendaraan bisa rusak.", "bad");
    },
  };
  for (const v of vehicles) v.update(dt, vehCtx);

  // tabrakan kendaraan pemain dengan kendaraan lain
  if (currentVehicle) {
    const v = currentVehicle;
    for (const o of vehicles) {
      if (o === v || o.type === "polisi" && false) continue;
      const d = dist2D(v.pos.x, v.pos.z, o.pos.x, o.pos.z);
      const min = v.spec.radius + o.spec.radius;
      if (d < min && d > 0.01) {
        const dx = (v.pos.x - o.pos.x) / d, dz = (v.pos.z - o.pos.z) / d;
        v.pos.x = o.pos.x + dx * min;
        v.pos.z = o.pos.z + dz * min;
        if (Math.abs(v.speed) > 5) vehCtx.onBump(Math.abs(v.speed));
        v.speed *= 0.3;
        if (o.mode === "traffic") o.speed *= 0.4;
      }
    }
    // tempel pemain ke kendaraan
    const seat = v.seatOffset();
    const w = localToWorld(v, seat.x, seat.y, seat.z);
    player.pos.set(w.x, w.y, w.z);
    player.group.rotation.y = v.heading;
    player.state.heading = v.heading;
    ui.showSpeedo(Math.abs(v.speed) * 2.8, VEHICLE_LABEL[v.type] + (v.stolen ? " (curian)" : ""));
  } else if (started) {
    const inp = canMove ? walkIn : { moveX: 0, moveZ: 0, sprint: false, jump: false };
    player.update(dt, inp, world.colliders, world.circleColliders);
    if (!S.inside) collideSideVehicles();
    ui.hideSpeedo();
  }

  // suara mesin
  if (audioCtx && engineGain && engineOsc) {
    if (soundOn && currentVehicle && started) {
      const target = 0.028 + Math.abs(currentVehicle.speed) * 0.0016;
      engineGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + Math.abs(currentVehicle.speed) * 3.2, audioCtx.currentTime, 0.08);
    } else {
      engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
    }
  }

  // dunia hidup
  world.update(t, camera); // streaming: load/unload objek sesuai arah kamera (POV)
  peds.update(dt);

  if (started) {
    updateStats(dt);
    updatePolice(dt);
    updateMission(dt);
    // HUD DOM hanya diperbarui 10x/detik (dulu tiap frame -> style recalc terus)
    hudTimer += dt;
    if (hudTimer >= 0.1) { hudTimer = 0; refreshHUD(); }
    if (elapsed - lastSaveAt > 10) { lastSaveAt = elapsed; saveSoon(); }
  }

  // aktor jauh dari kamera tidak dirender (cek 5x/detik)
  actorVisTimer += dt;
  if (actorVisTimer >= 0.2) { actorVisTimer = 0; updateActorVisibility(); }

  // minimap digambar ulang ~12x/detik, bukan tiap frame
  minimapTimer += dt;
  if (minimapTimer >= 0.08) {
    minimapTimer = 0;
    ui.drawMinimap({
      pois: world.pois,
      vehicles,
      playerPos: player.pos,
      playerHeading: currentVehicle ? currentVehicle.heading : player.state.heading,
      playerVehicle: currentVehicle,
      missionTarget: mission ? mission.dest : null,
    }, t);
  }

  const focusForSun = currentVehicle ? currentVehicle.pos : player.pos;
  updateSunAndClock(_sunFocus.set(focusForSun.x, 0, focusForSun.z));
  updateFly(dt, started && !modalOpen);
  updateCamera(dt, t);

  renderer.render(scene, camera);

  // Pixel ratio adaptif: FPS rendah -> turunkan resolusi, FPS longgar -> naikkan lagi
  fpsFrames++;
  const nowMs = performance.now();
  if (nowMs - fpsLastMs >= 750) {
    const fps = (fpsFrames * 1000) / (nowMs - fpsLastMs);
    fpsFrames = 0; fpsLastMs = nowMs;
    if (fps < 42 && curPR > 0.7) {
      curPR = Math.max(0.7, curPR - 0.15);
      renderer.setPixelRatio(curPR);
    } else if (fps > 57 && curPR < PR_CAP) {
      curPR = Math.min(PR_CAP, curPR + 0.1);
      renderer.setPixelRatio(curPR);
    }
  }
}
applyOwnedPropsToWorld();
refreshHUD();
updateGoalChip();
if (window.matchMedia("(pointer:coarse)").matches) ui.showTouch(false); // tampil setelah start
// Dukungan tautan langsung: ?autostart=1&x=90&z=186&yaw=0 (berguna untuk screenshot/debug)
{
  const params = new URLSearchParams(location.search);
  if (params.has("autostart")) {
    const tx = parseFloat(params.get("x")), tz = parseFloat(params.get("z"));
    if (Number.isFinite(tx) && Number.isFinite(tz)) player.pos.set(tx, 0, tz);
    const yaw = parseFloat(params.get("yaw"));
    if (Number.isFinite(yaw)) camYaw = yaw;
    setTimeout(() => startGame(), 350);
    const camParam = params.get("cam");
    if (camParam === "fly" || camParam === "bebas") {
      setTimeout(() => {
        setCamMode(camParam === "fly" ? 2 : 1, false);
        if (camParam === "fly") {
          freePos.set(player.pos.x + Math.sin(camYaw) * 16, 9, player.pos.z + Math.cos(camYaw) * 16);
        }
      }, 500);
    }
  }
}
animate();

