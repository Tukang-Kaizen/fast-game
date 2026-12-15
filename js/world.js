// Kota Jakarta 3D: Bundaran HI, Monas, Istana Negara, jalan, dan bangunan.
// Semua aset dibuat prosedural (canvas texture + geometri dasar) — tanpa file eksternal.
import * as THREE from "three";
import { clamp, seeded, dist2D, formatRpShort } from "./utils.js";
import { PROPERTIES } from "./economy.js";

// ---------- tekstur canvas ----------
function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildingTexture(base, win, litRatio, cols, rows, rng) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const cw = w / cols, ch = h / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const lit = rng() < litRatio;
      g.fillStyle = lit ? "#ffd98a" : win;
      g.fillRect(x * cw + cw * 0.22, y * ch + ch * 0.22, cw * 0.56, ch * 0.56);
    }
  });
}

function signTexture(text, bg = "#111827", fg = "#ffffff", sub = "") {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `900 ${sub ? 44 : 52}px Arial`;
    g.fillText(text, w / 2, sub ? h / 2 - 16 : h / 2 + 2);
    if (sub) { g.font = "700 25px Arial"; g.fillText(sub, w / 2, h / 2 + 32); }
  });
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
const sphGeo = new THREE.SphereGeometry(1, 10, 8);

function box(mat, sx, sy, sz, x, y, z, ry = 0) {
  const m = new THREE.Mesh(boxGeo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(mat, r1, r2, h, x, y, z, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function createWorld(scene) {
  const rng = seeded(20261215);
  const colliders = [];        // AABB untuk pemain + kendaraan
  const circleColliders = [];  // tiang/monumen (berlaku buat semua)
  const vehicleCircles = [];   // pulau HI dsb (hanya kendaraan)
  const flags = [];
  const flickers = [];
  const propertySigns = {};    // id -> {mesh, x,z,ry}

  const MAT = {
    asphalt: new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 1 }),
    sidewalk: new THREE.MeshStandardMaterial({ color: 0xb6bac0, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x4c8a3f, roughness: 1 }),
    parkGrass: new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 }),
    cityFloor: new THREE.MeshStandardMaterial({ color: 0x8f939a, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.85 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffb703, roughness: 0.35, metalness: 0.7, emissive: 0x694d00 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x8a6a35, roughness: 0.45, metalness: 0.65 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.9 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 1 }),
    leaf2: new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x35a7e8, roughness: 0.25, transparent: true, opacity: 0.82 }),
    lampHead: new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffdf7a, emissiveIntensity: 1.6 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.8 }),
    roofDark: new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: 1 }),
  };

  const bTextures = [
    buildingTexture("#5b7fa6", "#243447", 0.28, 8, 12, rng),
    buildingTexture("#8a7a63", "#3d372c", 0.2, 6, 10, rng),
    buildingTexture("#6e7683", "#22262e", 0.32, 9, 14, rng),
    buildingTexture("#7d5a4f", "#33231e", 0.18, 6, 8, rng),
    buildingTexture("#496b7a", "#16222a", 0.3, 8, 12, rng),
  ];
  const bMats = bTextures.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }));
  const aptMat = new THREE.MeshStandardMaterial({
    map: buildingTexture("#cbb9a0", "#39424f", 0.35, 7, 11, rng), roughness: 0.9
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7fc4dd, roughness: 0.15, metalness: 0.4 });

  function addCollider(cx, cz, w, d) {
    colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }
  function addSign(parent, text, bg, fg, w, h, x, y, z, ry = 0, sub = "") {
    const tex = signTexture(text, bg, fg, sub);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.7 }));
    m.position.set(x, y, z); m.rotation.y = ry;
    parent.add(m);
    return m;
  }

  // ---------- tanah dasar ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(760, 760),
    new THREE.MeshStandardMaterial({ color: 0x51743f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true;
  scene.add(ground);
  const cityFloor = new THREE.Mesh(new THREE.PlaneGeometry(680, 680), MAT.cityFloor);
  cityFloor.rotation.x = -Math.PI / 2; cityFloor.position.y = 0; cityFloor.receiveShadow = true;
  scene.add(cityFloor);

  // ---------- jalan ----------
  const roads = []; // {minX,maxX,minZ,maxZ} untuk cek on-road
  function road(cx, cz, w, d) {
    // trotoar
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(w + 3, d + 3), MAT.sidewalk);
    sw.rotation.x = -Math.PI / 2; sw.position.set(cx, 0.015, cz); sw.receiveShadow = true; scene.add(sw);
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.asphalt);
    r.rotation.x = -Math.PI / 2; r.position.set(cx, 0.04, cz); r.receiveShadow = true; scene.add(r);
    // marka tengah
    const alongX = w > d;
    const len = alongX ? w : d;
    const dashMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.8 });
    for (let s = -len / 2 + 5; s < len / 2 - 4; s += 8) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? 3.2 : 0.35, alongX ? 0.35 : 3.2), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(alongX ? cx + s : cx, 0.055, alongX ? cz : cz + s);
      scene.add(dash);
    }
    roads.push({ minX: cx - w / 2 - 2, maxX: cx + w / 2 + 2, minZ: cz - d / 2 - 2, maxZ: cz + d / 2 + 2 });
    return r;
  }

  // Jalan utama & loop (harus selaras dengan rute kendaraan)
  road(90, 70, 18, 520);        // Thamrin–Sudirman (x=90)
  road(-100, -232, 272, 16);    // Medan Merdeka Utara
  road(-100, -88, 272, 16);     // Medan Merdeka Selatan
  road(-232, -160, 16, 160);    // Medan Merdeka Barat
  road(32, -160, 16, 160);      // Medan Merdeka Timur
  road(0, -20, 560, 14);        // Jalan Veteran (timur–barat)
  road(120, 50, 400, 12);       // Jalan Menteng
  road(20, 230, 580, 14);       // Jalan Sudirman Selatan / Casablanca
  road(190, 60, 14, 340);       // Jalan Rasuna Said (x=190)
  road(-120, 80, 12, 280);      // Jalan Karet (x=-120)
  road(-240, 120, 12, 260);     // Jalan Margonda barat jauh (x=-240) z -10..250

  // Bundaran HI: jalan melingkar
  const ringRoad = new THREE.Mesh(new THREE.RingGeometry(14.5, 39, 48), MAT.asphalt);
  ringRoad.rotation.x = -Math.PI / 2; ringRoad.position.set(90, 0.04, 140); ringRoad.receiveShadow = true;
  scene.add(ringRoad);
  const ringWalk = new THREE.Mesh(new THREE.RingGeometry(39, 43, 48), MAT.sidewalk);
  ringWalk.rotation.x = -Math.PI / 2; ringWalk.position.set(90, 0.02, 140); ringWalk.receiveShadow = true;
  scene.add(ringWalk);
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
    const m = box(MAT.leaf, w, 0.9, d, x, 0.45, z);
    scene.add(m);
  }
  hedge(-100, -226, 110, 1.2); hedge(-45, -226, 130, 1.2); // utara (celah di Istana)
  hedge(-100, -94, 244, 1.2);
  hedge(-226, -160, 1.2, 140); hedge(26, -160, 1.2, 140);
  // ditutup celah masuk di tengah sisi selatan & timur ditambah di bawah

  // ---------- MONAS ----------
  const monas = new THREE.Group(); monas.position.set(-140, 0, -160); scene.add(monas);
  monas.add(box(MAT.stone, 30, 1, 30, 0, 0.5, 0));
  monas.add(box(MAT.stone, 18, 2, 18, 0, 1.8, 0));
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.6, 42, 4),
    new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.85 }));
  shaft.rotation.y = Math.PI / 4; shaft.position.y = 23.8; shaft.castShadow = true; monas.add(shaft);
  const cup = cyl(MAT.gold, 3.4, 2.4, 3.2, 0, 46.2, 0, 16); monas.add(cup);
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
  istana.add(box(MAT.stone, 60, 1, 22, 0, 0.5, 0));
  istana.add(box(MAT.white, 52, 10, 13, 0, 6, 0));
  istana.add(box(MAT.white, 22, 4, 15, 0, 13, 0));           // blok tengah
  istana.add(box(MAT.roofDark, 56, 1.2, 17, 0, 11.4, 0));    // atap
  istana.add(box(MAT.roofDark, 24, 1, 17, 0, 15.4, 0));
  for (let i = -4; i <= 4; i++) istana.add(cyl(MAT.white, 0.45, 0.5, 9, i * 5.4, 5.5, 8.2, 10)); // tiang serambi
  istana.add(box(MAT.dark, 5, 7, 0.5, 0, 4.5, 6.8));          // pintu utama
  addSign(istana, "ISTANA NEGARA", "#14532d", "#ffffff", 15, 3.2, 0, 9.2, 6.85, 0, "REPUBLIK INDONESIA");
  // bendera Merah Putih
  const pole = cyl(MAT.dark, 0.12, 0.16, 17, 16, 8.5, 6, 8); istana.add(pole);
  const flag = new THREE.Group(); flag.position.set(16, 15.6, 6); istana.add(flag);
  const flagRed = box(new THREE.MeshStandardMaterial({ color: 0xe70011, side: THREE.DoubleSide }), 3.6, 0.9, 0.06, 1.8, 0.45, 0);
  const flagWhi = box(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 3.6, 0.9, 0.06, 1.8, -0.45, 0);
  flagRed.castShadow = flagWhi.castShadow = false;
  flag.add(flagRed, flagWhi); flags.push(flag);
  // pagar depan + pos jaga
  istana.add(box(MAT.dark, 58, 1.6, 0.4, 0, 0.8, 13));
  istana.add(box(new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }), 3, 3.4, 3, -12, 1.7, 12));
  istana.add(box(new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }), 3, 3.4, 3, 12, 1.7, 12));
  addCollider(-28, -204, 56, 20);
  circleColliders.push({ x: -12, z: -192, r: 2 }); // -204+12

  // ---------- BUNDARAN HI ----------
  const hi = new THREE.Group(); hi.position.set(90, 0, 140); scene.add(hi);
  const island = cyl(MAT.stone, 14.5, 14.5, 0.9, 0, 0.45, 0, 40); hi.add(island);
  const fountain = cyl(MAT.water, 10, 10, 0.5, 0, 1.05, 0, 32); fountain.castShadow = false; hi.add(fountain);
  flickers.push((t) => { fountain.position.y = 1.05 + Math.sin(t * 2.2) * 0.06; });
  hi.add(cyl(MAT.stone, 2.8, 3.6, 3, 0, 2.2, 0, 16));
  // Patung Penyelamat (figur perunggu memegang obor)
  const fig = new THREE.Group(); fig.position.y = 3.6; hi.add(fig);
  fig.add(box(MAT.bronze, 0.7, 2.6, 0.5, 0, 2.6, 0));
  fig.add(box(MAT.bronze, 0.55, 1.5, 0.4, -0.25, 0.7, 0));
  fig.add(box(MAT.bronze, 0.55, 1.5, 0.4, 0.25, 0.7, 0));
  const head = new THREE.Mesh(sphGeo, MAT.bronze); head.scale.setScalar(0.42); head.position.y = 4.25; head.castShadow = true; fig.add(head);
  const arm = cyl(MAT.bronze, 0.16, 0.16, 2.6, 0.95, 3.6, 0, 8); arm.rotation.z = -0.7; fig.add(arm);
  const torchFlame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0xff8c00, emissiveIntensity: 2.4 }));
  torchFlame.position.set(1.8, 4.9, 0); fig.add(torchFlame);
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
  }

  // ---------- Gedung khusus / pertokoan ----------
  function tower(x, z, w, d, h, mat, signText, signBg, signFg, signSub = "") {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    g.add(box(mat || bMats[Math.floor(rng() * bMats.length)], w, h, d, 0, h / 2, 0));
    g.add(box(MAT.dark, w + 0.6, 0.7, d + 0.6, 0, h + 0.3, 0));
    if (rng() < 0.5) g.add(box(MAT.dark, w * 0.3, 2, d * 0.3, 0, h + 1.4, 0)); // rooftop
    if (signText) addSign(g, signText, signBg, signFg, Math.min(w * 0.92, 17), 3.4, 0, h * 0.72, d / 2 + 0.12, 0, signSub);
    addCollider(x, z, w + 0.8, d + 0.8);
    return g;
  }
  function lowShop(x, z, w, d, h, color, signText, signBg = "#17324f", signFg = "#ffffff", doorSide = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    g.add(box(mat, w, h, d, 0, h / 2, 0));
    g.add(box(glassMat, w * 0.8, h * 0.45, 0.3, 0, h * 0.38, doorSide * (d / 2 + 0.1)));
    g.add(box(MAT.dark, w + 0.5, 0.5, d + 0.5, 0, h + 0.2, 0));
    if (signText) addSign(g, signText, signBg, signFg, Math.min(w * 0.95, 14), 2.4, 0, h - 0.6, doorSide * (d / 2 + 0.22), doorSide > 0 ? 0 : Math.PI);
    addCollider(x, z, w + 0.6, d + 0.6);
    return g;
  }
  function stall(x, z, color, signText, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    g.add(box(MAT.white, 4.4, 2.2, 3, 0, 1.1, 0));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 4),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    roof.rotation.y = Math.PI / 4; roof.position.y = 3; roof.castShadow = true; g.add(roof);
    g.add(box(MAT.trunk, 4.6, 0.9, 0.7, 0, 0.85, 1.9));
    addSign(g, signText, "#7c2d12", "#ffffff", 4.2, 1, 0, 2.5, 1.65, 0);
    addCollider(x, z, 4.8, 3.6);
    return g;
  }
  function house(x, z, ry, wallColor, roofColor) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const mat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.95 });
    g.add(box(mat, 9, 3.4, 8, 0, 1.7, 0));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3, 4),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 1 }));
    roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.85); roof.position.y = 4.9; roof.castShadow = true; g.add(roof);
    g.add(box(MAT.dark, 1.6, 2.4, 0.3, 0, 1.2, 4.05));
    g.add(box(glassMat, 2, 1.4, 0.2, -2.6, 2, 4.05));
    g.add(box(glassMat, 2, 1.4, 0.2, 2.6, 2, 4.05));
    // pagar halaman
    g.add(box(MAT.stone, 12, 0.9, 0.3, 0, 0.45, 7));
    g.add(box(MAT.stone, 0.3, 0.9, 13, -6, 0.45, 0.5));
    g.add(box(MAT.stone, 0.3, 0.9, 13, 6, 0.45, 0.5));
    const c = Math.abs(Math.sin(ry)) > 0.5 ? 12 : 9;
    const cc = Math.abs(Math.sin(ry)) > 0.5 ? 9 : 12;
    addCollider(x, z, c, cc);
    return g;
  }

  // Mal & toko bernama
  tower(38, 92, 42, 28, 17, new THREE.MeshStandardMaterial({ color: 0xb08d6a, roughness: 0.85 }), "GRAND HI MALL", "#7c2d12", "#ffe9c9", "PLAZA INDONESIA");
  tower(148, 92, 40, 26, 21, new THREE.MeshStandardMaterial({ color: 0x6b7f96, roughness: 0.8 }), "PLAZA SUDIRMAN", "#0f2a5c", "#ffffff", "SHOPPING • KULINER");
  lowShop(52, 22, 20, 13, 8, 0xe8e2d4, "KANTOR KURIR", "#124a7a");
  lowShop(148, -48, 22, 14, 9, 0xd9c9a8, "PROPERTI JAKARTA", "#14532d");
  lowShop(152, 268, 26, 12, 7, 0xcfd8e3, "SHOWROOM MOBIL & MOTOR", "#7f1d1d");
  lowShop(-158, 24, 18, 12, 7, 0xf1f5f9, "KLINIK SEHAT", "#b91c1c");
  { // bengkel: garasi terbuka
    const g = new THREE.Group(); g.position.set(238, 0, 204); scene.add(g);
    g.add(box(new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 }), 24, 7, 14, 0, 3.5, 0));
    g.add(box(MAT.dark, 18, 4.2, 0.4, 0, 2.1, -7.1));
    addSign(g, "BENGKEL PAK HAJI", "#451a03", "#ffd60a", 15, 3, 0, 6.2, -7.3, Math.PI, "BELI KENDARAAN • SERVIS");
    addCollider(238, 204, 24.6, 14.6);
  }
  { // pos polisi
    const g = new THREE.Group(); g.position.set(52, 0, -66); scene.add(g);
    g.add(box(new THREE.MeshStandardMaterial({ color: 0x2b4c8f, roughness: 0.9 }), 13, 5.5, 10, 0, 2.75, 0));
    g.add(box(MAT.dark, 13.5, 0.5, 10.5, 0, 5.7, 0));
    addSign(g, "POS POLISI", "#172554", "#ffffff", 11, 2.2, 0, 4.6, 5.2, 0, "MONAS • MELAYANI 24 JAM");
    addCollider(52, -66, 13.6, 10.6);
  }
  { // stasiun Menteng
    const g = new THREE.Group(); g.position.set(212, 0, 26); scene.add(g);
    g.add(box(new THREE.MeshStandardMaterial({ color: 0xe7ddc8, roughness: 0.9 }), 22, 6, 12, 0, 3, 0));
    const r = new THREE.Mesh(new THREE.ConeGeometry(13, 3.4, 4), MAT.roofDark);
    r.rotation.y = Math.PI / 4; r.scale.set(1.15, 1, 0.65); r.position.y = 7.6; r.castShadow = true; g.add(r);
    addSign(g, "STASIUN MENTENG", "#7f1d1d", "#ffffff", 15, 2.6, 0, 5.1, 6.2, 0, "KRL • COMMUTER LINE");
    addCollider(212, 26, 22.6, 12.6);
  }
  stall(-188, -110, 0xd90429, "WARUNG MONAS", 0);          // makan di taman Monas
  stall(40, 192, 0x2a9d8f, "KAFE BUNDARAN HI", Math.PI);  // dekat HI (menghadap utara)
  stall(128, 84, 0xff9f1c, "RISOLE & KOPI", Math.PI);     // depan Plaza Sudirman

  // Deretan pencakar langit koridor Sudirman–Thamrin (lewati persimpangan & landmark)
  for (let z = -152; z <= 302; z += 27) {
    const nearVeteran = z > -38 && z < -2;
    const nearMenteng = z > 36 && z < 64;
    const nearSouth = z > 216 && z < 244;
    // sisi barat (x=56)
    if (!nearVeteran && !nearMenteng && !nearSouth && !(z > 74 && z < 112) && !(z > 96 && z < 186) && !(z > 6 && z < 38)) {
      tower(56, z, 19 + rng() * 4, 17 + rng() * 3, 24 + rng() * 36, null);
    }
    // sisi timur (x=124)
    if (!nearVeteran && !nearMenteng && !nearSouth && !(z > 66 && z < 218) && !(z > 248)) {
      tower(124, z, 19 + rng() * 4, 17 + rng() * 3, 24 + rng() * 36, null);
    }
  }

  // ---------- Properti yang bisa dibeli ----------
  const propertySpots = {
    "kos-monaz":     { x: -206, z: -210, doorX: -206, doorZ: -196 },
    "apt-sudirman":  { x: 138, z: 290, doorX: 138, doorZ: 276 },
    "apt-menteng":   { x: 236, z: -62, doorX: 236, doorZ: -48 },
    "rumah-tebet":   { x: -176, z: 202, doorX: -176, doorZ: 214 },
    "rumah-menteng": { x: 272, z: 96, doorX: 272, doorZ: 108 },
  };
  // kos + apartemen (gedung) dan rumah
  tower(-206, -210, 18, 14, 12, aptMat);
  tower(138, 290, 24, 20, 34, aptMat);            // apartemen Sudirman
  tower(236, -62, 22, 18, 26, aptMat);            // apartemen Menteng
  house(-176, 202, Math.PI, 0xf3e5c8, 0x9a3412);   // rumah Tebet (pintu selatan)
  house(272, 96, Math.PI, 0xe8f0e2, 0x475569);     // rumah Menteng
  // rumah-rumah tetangga
  house(-206, 196, Math.PI, 0xfde68a, 0x7c2d12);
  house(-146, 202, Math.PI, 0xdbeafe, 0x334155);
  house(244, 96, Math.PI, 0xfce7f3, 0x9a3412);
  house(-240, 96, 0, 0xe2e8f0, 0x7c2d12);
  house(292, 150, Math.PI / 2, 0xfef3c7, 0x475569);
  house(-188, 150, 0, 0xd1fae5, 0x9a3412);

  // Papan DIJUAL di tiap properti
  for (const p of PROPERTIES) {
    const s = propertySpots[p.id];
    if (!s) continue;
    const g = new THREE.Group(); g.position.set(s.doorX + 6, 0, s.doorZ + 2); scene.add(g);
    g.add(cyl(MAT.dark, 0.09, 0.09, 2.6, -1.2, 1.3, 0, 6));
    g.add(cyl(MAT.dark, 0.09, 0.09, 2.6, 1.2, 1.3, 0, 6));
    const tex = signTexture("DIJUAL", "#b91c1c", "#ffffff", formatRpShort(p.price));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7),
      new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
    board.position.y = 2.2; board.rotation.y = 0.25; board.castShadow = true; g.add(board);
    propertySigns[p.id] = { mesh: board, x: s.doorX, z: s.doorZ, name: p.name, type: p.type };
  }
  function setPropertyOwned(id) {
    const s = propertySigns[id];
    if (!s) return;
    const tex = signTexture("MILIK KAMU", "#14532d", "#ffffff", s.type.toUpperCase());
    s.mesh.material.map = tex; s.mesh.material.needsUpdate = true;
  }

  // ---------- Pencakar langit & gedung kota (prosedural, hindari jalan/landmark) ----------
  const reserved = [
    { minX: 44, maxX: 136, minZ: -290, maxZ: 330 },          // koridor Thamrin–Sudirman + trotoar
    { minX: -250, maxX: 50, minZ: -250, maxZ: -70 },         // taman Monas + loop
    { minX: 40, maxX: 140, minZ: 90, maxZ: 190 },            // Bundaran HI
    { minX: -290, maxX: 296, minZ: -30, maxZ: -10 },         // Veteran
    { minX: -90, maxX: 320, minZ: 42, maxZ: 58 },            // Menteng
    { minX: -280, maxX: 320, minZ: 221, maxZ: 239 },         // selatan
    { minX: 181, maxX: 199, minZ: -120, maxZ: 240 },         // Rasuna Said
    { minX: -128, maxX: -112, minZ: -70, maxZ: 230 },        // Karet
    { minX: -248, maxX: -232, minZ: -20, maxZ: 260 },        // barat jauh
    { minX: 8, maxX: 66, minZ: 74, maxZ: 110 },              // Grand HI Mall
    { minX: 124, maxX: 172, minZ: 76, maxZ: 108 },           // Plaza Sudirman
    { minX: 220, maxX: 256, minZ: 194, maxZ: 214 },          // bengkel
    { minX: 134, maxX: 170, minZ: 258, maxZ: 278 },          // showroom
    { minX: -216, maxX: -196, minZ: -220, maxZ: -200 },      // kos
    { minX: 222, maxX: 250, minZ: -74, maxZ: -50 },          // apt Menteng
    { minX: 120, maxX: 156, minZ: 276, maxZ: 304 },          // apt Sudirman
    { minX: 38, maxX: 66, minZ: -74, maxZ: -58 },            // pos polisi
    { minX: 40, maxX: 64, minZ: 12, maxZ: 32 },              // kantor kurir
    { minX: 134, maxX: 162, minZ: -58, maxZ: -38 },          // properti
    { minX: 198, maxX: 226, minZ: 18, maxZ: 34 },            // stasiun
    { minX: -170, maxX: -140, minZ: 190, maxZ: 222 },        // rumah Tebet + tetangga
    { minX: 232, maxX: 288, minZ: 84, maxZ: 122 },           // rumah Menteng + tetangga
  ];
  const placed = [];
  function overlaps(a, list, pad = 3) {
    return list.some(b => a.minX < b.maxX + pad && a.maxX > b.minX - pad && a.minZ < b.maxZ + pad && a.maxZ > b.minZ - pad);
  }
  let attempts = 0, built = 0;
  while (built < 105 && attempts < 900) {
    attempts++;
    const w = 15 + rng() * 17, d = 15 + rng() * 15;
    const x = -325 + rng() * 650, z = -300 + rng() * 620;
    const rect = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
    if (overlaps(rect, reserved, 2) || overlaps(rect, placed, 5)) continue;
    // makin dekat koridor Sudirman–Thamrin makin tinggi
    const distCenter = dist2D(x, z, 90, 120);
    let h = 8 + rng() * 12;
    if (distCenter < 190) h = 18 + rng() * 42;
    if (Math.abs(x - 90) < 80 && z > -80 && z < 320) h = 24 + rng() * 44;
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    g.add(box(bMats[Math.floor(rng() * bMats.length)], w, h, d, 0, h / 2, 0));
    g.add(box(MAT.dark, w + 0.5, 0.6, d + 0.5, 0, h + 0.25, 0));
    if (h > 34 && rng() < 0.6) {
      g.add(box(MAT.dark, w * 0.25, 2.2, d * 0.25, 0, h + 1.4, 0));
      const beacon = new THREE.Mesh(sphGeo, new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2 }));
      beacon.scale.setScalar(0.35); beacon.position.set(0, h + 2.8, 0); g.add(beacon);
      flickers.push((t) => { beacon.material.emissiveIntensity = (Math.sin(t * 2.4) > 0 ? 2.2 : 0.15); });
    }
    addCollider(x, z, w + 0.7, d + 0.7);
    placed.push(rect);
    built++;
  }

  // ---------- Pohon & lampu jalan ----------
  function tree(x, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
    g.add(cyl(MAT.trunk, 0.18, 0.28, 2.4, 0, 1.2, 0, 7));
    const top = new THREE.Mesh(sphGeo, rng() < 0.5 ? MAT.leaf : MAT.leaf2);
    top.scale.set(1.7, 2.1, 1.7); top.position.y = 3.8; top.castShadow = true; g.add(top);
    circleColliders.push({ x, z, r: 0.5 * s });
  }
  function lamp(x, z, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    g.add(cyl(MAT.dark, 0.09, 0.13, 5.2, 0, 2.6, 0, 7));
    g.add(cyl(MAT.dark, 0.07, 0.07, 1.6, 0.7, 5.1, 0, 6)).children;
    const armM = g.children[g.children.length - 1]; armM.rotation.z = Math.PI / 2.3;
    const head = new THREE.Mesh(sphGeo, MAT.lampHead);
    head.scale.set(0.34, 0.18, 0.18); head.position.set(1.45, 5.35, 0); g.add(head);
    circleColliders.push({ x, z, r: 0.35 });
  }
  // pohon taman Monas
  for (let i = 0; i < 46; i++) {
    const x = -218 + rng() * 236, z = -218 + rng() * 116;
    if (dist2D(x, z, -140, -160) < 22 || dist2D(x, z, -28, -204) < 34) continue;
    if (Math.abs(x + 100) < 6 || Math.abs(z + 160) < 6) continue; // jalur taman
    tree(x, z, 0.9 + rng() * 0.7);
  }
  // pohon pinggir jalan utama + Veteran + selatan
  for (let z = -170; z <= 315; z += 24) {
    if (z > 95 && z < 185) continue; // area HI
    if (!isOnRoad(72, z + 6) && rng() < 0.85) tree(71 + rng() * 2, z + rng() * 4, 0.85 + rng() * 0.4);
    if (rng() < 0.85) tree(111 + rng() * 2, z + 10 + rng() * 4, 0.85 + rng() * 0.4);
  }
  for (let x = -300; x <= 310; x += 30) {
    if (rng() < 0.6) tree(x + rng() * 8, -34 + rng() * 3, 0.9);
    if (rng() < 0.6) tree(x + rng() * 8, 243 + rng() * 3, 0.9);
  }
  // lampu jalan
  for (let z = -160; z <= 310; z += 34) {
    lamp(78, z, Math.PI / 2);
    lamp(102, z + 17, -Math.PI / 2);
  }
  for (let x = -220; x <= 24; x += 36) { lamp(x, -224, 0); lamp(x + 12, -96, Math.PI); }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    lamp(90 + Math.cos(a) * 45, 140 + Math.sin(a) * 45, -a);
  }

  // ---------- Pagar pembatas keliling kota ----------
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 1 });
  [[0, -332, 680, 2], [0, 332, 680, 2], [-332, 0, 2, 680], [332, 0, 2, 680]].forEach(([x, z, w, d]) => {
    scene.add(box(wallMat, w, 2.2, d, x, 1.1, z));
    if (w > d) addCollider(x, z, w, d); else addCollider(x, z, w, d);
  });

  // ---------- Titik interaksi & POI ----------
  const interactSpots = [
    { id: "food", x: -188, z: -104, r: 6, label: "🍗 Warung Monas — makan & minum" },
    { id: "food", x: 40, z: 186, r: 6, label: "☕ Kafe Bundaran HI — makan & minum" },
    { id: "food", x: 128, z: 80, r: 6, label: "🍔 Risole & Kopi — makan & minum" },
    { id: "job:ojol", x: 128, z: 178, r: 5.5, label: "🛵 Ojol Base HI — cari kerjaan" },
    { id: "job:kurir", x: 52, z: 31, r: 5.5, label: "📦 Kantor Kurir — cari kerjaan" },
    { id: "job:taxi", x: 112, z: 268, r: 5.5, label: "🚕 Pool Taksi — cari kerjaan" },
    { id: "property-office", x: 148, z: -39, r: 5.5, label: "🏠 Properti Jakarta — beli rumah/apartemen" },
    { id: "bengkel", x: 238, z: 194, r: 7, label: "🔧 Bengkel Pak Haji — jual kendaraan" },
    { id: "showroom", x: 152, z: 260, r: 6, label: "🚗 Showroom — beli kendaraan baru" },
    { id: "clinic", x: -158, z: 32, r: 5.5, label: "🏥 Klinik Sehat — berobat (Rp20 rb)" },
    { id: "sleep-kos", x: -206, z: -200, r: 5, label: "🛏 Kos Monas — tidur / sewa kamar" },
    { id: "police", x: 52, z: -59, r: 5, label: "🚓 Pos Polisi — lapor / serahkan diri" },
  ];
  for (const p of PROPERTIES) {
    const s = propertySpots[p.id];
    if (s) interactSpots.push({ id: "property:" + p.id, x: s.doorX, z: s.doorZ, r: 5, label: "🏡 " + p.name });
  }

  const pois = [
    { id: "hi", name: "Bundaran HI", x: 90, z: 140, color: "#ffd60a" },
    { id: "monas", name: "Monas", x: -140, z: -160, color: "#ffb703" },
    { id: "istana", name: "Istana Negara", x: -28, z: -196, color: "#ff5d5d" },
    { id: "mall", name: "Plaza Sudirman", x: 128, z: 104, color: "#7fc4dd" },
    { id: "kurir", name: "Kantor Kurir", x: 52, z: 22, color: "#2ec4b6" },
    { id: "menteng", name: "Menteng", x: 250, z: 80, color: "#a7f3d0" },
    { id: "stasiun", name: "Stasiun Menteng", x: 212, z: 38, color: "#c4b5fd" },
    { id: "sudirman", name: "Sudirman Selatan", x: 90, z: 292, color: "#fda4af" },
    { id: "tebet", name: "Tebet", x: -176, z: 192, color: "#86efac" },
    { id: "bengkel", name: "Bengkel Pak Haji", x: 238, z: 204, color: "#fbbf24" },
    { id: "showroom", name: "Showroom", x: 152, z: 268, color: "#93c5fd" },
  ];

  function update(t) {
    for (const f of flags) f.rotation.y = Math.sin(t * 1.7) * 0.16;
    for (const f of flickers) f(t);
  }

  return { colliders, circleColliders, vehicleCircles, isOnRoad, pois, interactSpots, propertySpots, setPropertyOwned, update };
}
