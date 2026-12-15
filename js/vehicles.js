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
  const pivot = new THREE.Group();
  pivot.rotation.order = "YXZ";
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
  wheel.rotation.z = Math.PI / 2; wheel.castShadow = true;
  pivot.add(wheel);
  if (hubMat) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, width + 0.04, 10), hubMat);
    hub.rotation.z = Math.PI / 2; pivot.add(hub);
  }
  return pivot;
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

  if (type === "mobil" || type === "polisi") {
    g.add(bx(paint, 1.85, 0.62, 4.3, 0, 0.72, 0));
    g.add(bx(paint, 1.7, 0.45, 2.1, 0, 1.22, -0.25));
    g.add(bx(glass, 1.62, 0.5, 1.9, 0, 1.24, -0.22));
    g.add(bx(paint, 1.75, 0.14, 2.0, 0, 1.52, -0.25));
    g.add(bx(dark, 1.7, 0.28, 0.35, 0, 0.55, 2.1));
    g.add(bx(dark, 1.7, 0.28, 0.35, 0, 0.55, -2.1));
    headlights(0.6, 0.6, 0.85, 2.16);
    addWheels(0.88, 1.45, 4.3, 0.37);
    if (type === "polisi") {
      g.add(bx(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), 1.87, 0.4, 4.32, 0, 0.75, 0));
      const lightBar = bx(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x2563eb, emissiveIntensity: 1.6 }), 1.3, 0.22, 0.4, 0, 1.72, -0.25);
      g.add(lightBar);
      const sign = signPanel("POLISI", "#172554", "#ffffff", 1.5, 0.38);
      sign.position.set(0.94, 0.8, 0); sign.rotation.y = Math.PI / 2; g.add(sign);
      const sign2 = sign.clone(); sign2.position.x = -0.94; sign2.rotation.y = -Math.PI / 2; g.add(sign2);
    }
  } else if (type === "taxi") {
    g.add(bx(paint, 1.85, 0.62, 4.3, 0, 0.72, 0));
    g.add(bx(glass, 1.64, 0.55, 2.2, 0, 1.26, -0.2));
    g.add(bx(paint, 1.78, 0.14, 2.2, 0, 1.6, -0.2));
    headlights(0.6, 0.6, 0.85, 2.16);
    addWheels(0.88, 1.45, 4.3, 0.37);
    // garis catur di samping
    const chk = new THREE.MeshStandardMaterial({ color: 0x111827 });
    for (let i = 0; i < 6; i++) {
      g.add(bx(chk, 0.03, 0.18, 0.34, 0.94, 0.72, -1.4 + i * 0.5));
      g.add(bx(chk, 0.03, 0.18, 0.34, -0.94, 0.72, -1.4 + i * 0.5));
    }
    const top = bx(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2b0, emissiveIntensity: 0.8 }), 0.95, 0.3, 0.45, 0, 1.82, -0.2);
    g.add(top);
    const sign = signPanel("TAKSI", "#111827", "#ffd60a", 0.9, 0.24);
    sign.position.set(0.49, 1.82, -0.2); sign.rotation.y = Math.PI / 2; g.add(sign);
    const sign2 = sign.clone(); sign2.position.x = -0.49; sign2.rotation.y = -Math.PI / 2; g.add(sign2);
  } else if (type === "angkot") {
    const green = new THREE.MeshStandardMaterial({ color: color ?? 0x16a34a, roughness: 0.5, metalness: 0.3 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.6 });
    g.add(bx(green, 1.9, 1.05, 4.6, 0, 1.0, 0));
    g.add(bx(cream, 1.94, 0.55, 4.64, 0, 1.78, 0));
    g.add(bx(glass, 1.8, 0.62, 3.9, 0, 1.45, -0.25));
    g.add(bx(dark, 1.8, 0.3, 0.4, 0, 0.5, 2.32));
    g.add(bx(dark, 1.8, 0.28, 0.35, 0, 0.5, -2.3));
    headlights(0.65, 0.65, 0.95, 2.32);
    addWheels(0.9, 1.55, 4.6, 0.38);
    const sign = signPanel("ANGKOT 08", "#14532d", "#ffd60a", 1.7, 0.42);
    sign.position.set(0, 1.95, 2.34); g.add(sign);
    const roofSign = signPanel("MENTENG–HI", "#111827", "#ffffff", 1.6, 0.35);
    roofSign.position.set(0, 2.22, 0.6); roofSign.rotation.x = -0.15; g.add(roofSign);
  }
  return { group: g, wheels, frontPivots };
}

function buildMotor(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.8 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 1 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.25, metalness: 0.8 });
  g.add(bx(paint, 0.42, 0.4, 1.15, 0, 0.62, -0.35));          // bodi belakang
  g.add(bx(dark, 0.4, 0.16, 0.75, 0, 0.9, -0.5));              // jok
  g.add(bx(paint, 0.36, 0.45, 0.22, 0, 0.95, 0.55));           // tameng depan
  g.add(bx(dark, 0.34, 0.18, 0.5, 0, 0.38, 0.25));             // dek kaki
  const fork = tubeBetween(new THREE.Vector3(0, 1.15, 0.55), new THREE.Vector3(0, 0.34, 0.85), 0.05, chrome); g.add(fork);
  const bar = tubeBetween(new THREE.Vector3(-0.3, 1.28, 0.5), new THREE.Vector3(0.3, 1.28, 0.5), 0.035, chrome); g.add(bar);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffedb0, emissiveIntensity: 2 }));
  hl.position.set(0, 1.05, 0.68); g.add(hl);
  const wheels = [], frontPivots = [];
  const wf = makeWheel(0.34, 0.13, tire, chrome); wf.position.set(0, 0.34, 0.85); g.add(wf);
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
  g.add(bx(dark, 0.24, 0.07, 0.3, 0, 1.0, -0.3));
  const wheels = [], frontPivots = [];
  function bikeWheel(z, isFront) {
    const pivot = new THREE.Group(); pivot.rotation.order = "YXZ"; pivot.position.set(0, 0.36, z);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 22), dark);
    torus.rotation.y = Math.PI / 2; torus.castShadow = true; pivot.add(torus);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), chrome);
    hub.rotation.z = Math.PI / 2; pivot.add(hub);
    g.add(pivot);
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
    if (this.pos.x < -328) { this.pos.x = -328; hitWall = true; }
    if (this.pos.x > 328) { this.pos.x = 328; hitWall = true; }
    if (this.pos.z < -328) { this.pos.z = -328; hitWall = true; }
    if (this.pos.z > 328) { this.pos.z = 328; hitWall = true; }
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

  return { vehicles, playerBike };
}
