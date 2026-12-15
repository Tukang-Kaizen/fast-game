// Bahan & tekstur prosedural kota (canvas texture, tanpa aset eksternal).
// Dipisah dari world.js supaya folder js/map/ tidak berisi satu file raksasa.
import * as THREE from "three";

export function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildingTexture(base, win, litRatio, cols, rows, rng) {
  return canvasTexture(256, 384, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // noda & streaks kotor vertikal pada fasad
    for (let i = 0; i < 500; i++) {
      g.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.05)";
      g.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 2 + rng() * 9);
    }
    const cw = w / cols, ch = h / rows;
    for (let y = 0; y < rows; y++) {
      // garis plat lantai antar tingkat
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(0, y * ch, w, 2);
      g.fillStyle = "rgba(255,255,255,0.10)";
      g.fillRect(0, y * ch + 2, w, 1);
      for (let x = 0; x < cols; x++) {
        const wx = x * cw + cw * 0.2, wy = y * ch + ch * 0.24;
        const ww = cw * 0.6, wh = ch * 0.52;
        // kusen jendela terang
        g.fillStyle = "#cfd6df";
        g.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        const lit = rng() < litRatio;
        const grad = g.createLinearGradient(0, wy, 0, wy + wh);
        if (lit) { grad.addColorStop(0, "#ffe9b0"); grad.addColorStop(1, "#f7b955"); }
        else { grad.addColorStop(0, "#5f7d94"); grad.addColorStop(1, win); }
        g.fillStyle = grad;
        g.fillRect(wx, wy, ww, wh);
        // gorden acak menutup separuh jendela yang menyala
        if (lit && rng() < 0.5) {
          g.fillStyle = "rgba(255,255,255,0.55)";
          g.fillRect(wx, wy, ww * (0.3 + rng() * 0.4), wh);
        }
        // mullion tengah (palang jendela) + garis horizontal
        g.fillStyle = "rgba(20,26,34,0.85)";
        g.fillRect(wx + ww / 2 - 1, wy, 2, wh);
        g.fillRect(wx, wy + wh / 2 - 1, ww, 2);
        // unit AC di sebagian jendela
        if (rng() < 0.16) {
          g.fillStyle = "#e5e8ec";
          g.fillRect(wx + ww * 0.18, wy + wh + 2, ww * 0.64, 7);
          g.fillStyle = "#9aa3ad";
          g.fillRect(wx + ww * 0.24, wy + wh + 4, ww * 0.52, 3);
        }
      }
    }
  });
}

export function signTexture(text, bg = "#111827", fg = "#ffffff", sub = "") {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `900 ${sub ? 44 : 52}px Arial`;
    g.fillText(text, w / 2, sub ? h / 2 - 16 : h / 2 + 2);
    if (sub) { g.font = "700 25px Arial"; g.fillText(sub, w / 2, h / 2 + 32); }
  });
}

export const boxGeo = new THREE.BoxGeometry(1, 1, 1);
export const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
export const sphGeo = new THREE.SphereGeometry(1, 10, 8);

export function box(mat, sx, sy, sz, x, y, z, ry = 0) {
  const m = new THREE.Mesh(boxGeo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
export function cyl(mat, r1, r2, h, x, y, z, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}


export function createMaterials(rng) {
// Tekstur permukaan prosedural: noise butiran + pola untuk aspal/trotoar/rumput.
function surfaceTexture(base, speckles, { repeat = 10, tile = 0, strokes = 0 } = {}) {
  const t = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      g.fillStyle = speckles[Math.floor(rng() * speckles.length)];
      g.globalAlpha = 0.12 + rng() * 0.3;
      g.fillRect(rng() * w, rng() * h, 1 + rng() * 2.5, 1 + rng() * 2.5);
    }
    g.globalAlpha = 1;
    for (let i = 0; i < strokes; i++) { // helai rumput
      g.strokeStyle = speckles[Math.floor(rng() * speckles.length)];
      g.globalAlpha = 0.5;
      const x = rng() * w, y = rng() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 4, y - 3 - rng() * 5); g.stroke();
    }
    g.globalAlpha = 1;
    if (tile) { // nat ubin trotoar
      g.strokeStyle = "rgba(40,44,52,0.45)"; g.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        g.beginPath(); g.moveTo((i * w) / 4, 0); g.lineTo((i * w) / 4, h); g.stroke();
        g.beginPath(); g.moveTo(0, (i * h) / 4); g.lineTo(w, (i * h) / 4); g.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}
const asphaltTex = surfaceTexture("#33373e", ["#454b54", "#262a30", "#565e68", "#1d2025"], { repeat: 12 });
const sidewalkTex = surfaceTexture("#b4b8be", ["#c7ccd1", "#9ea3aa", "#82878f"], { repeat: 10, tile: 1 });
const grassTex = surfaceTexture("#4c8a3f", ["#5da34e", "#3c7031", "#6cb35c", "#2f5c28"], { repeat: 26, strokes: 1400 });
const parkTex = surfaceTexture("#3f8a3a", ["#4fa044", "#33722d", "#5cae52", "#28591f"], { repeat: 16, strokes: 1600 });
const stoneTex = surfaceTexture("#cfc8b8", ["#ddd6c6", "#bcb3a0", "#a89e88"], { repeat: 6, tile: 1 });

const MAT = {
  asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 1 }),
  sidewalk: new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
  parkGrass: new THREE.MeshStandardMaterial({ map: parkTex, roughness: 1 }),
  cityFloor: new THREE.MeshStandardMaterial({ map: sidewalkTex, color: 0x9aa0a6, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.85 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffb703, roughness: 0.35, metalness: 0.7, emissive: 0x694d00 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x8a6a35, roughness: 0.45, metalness: 0.65 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.9 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 1, flatShading: true }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 1, flatShading: true }),
  leaf3: new THREE.MeshStandardMaterial({ color: 0x1e6b34, roughness: 1, flatShading: true }),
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

  return { MAT, bMats, aptMat, glassMat };
}

export function addSign(parent, text, bg, fg, w, h, x, y, z, ry = 0, sub = "") {
  const tex = signTexture(text, bg, fg, sub);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.7 }));
  m.position.set(x, y, z); m.rotation.y = ry;
  parent.add(m);
  return m;
}

