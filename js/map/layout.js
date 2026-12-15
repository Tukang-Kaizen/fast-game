// Layout kota: definisi jalan, titik interaksi, dan POI (dipakai minimap & misi).
import { PROPERTIES } from "../economy.js";

// [cx, cz, lebar, panjang] — orde lama dipertahankan, sisanya distrik perluasan map.
export const ROAD_DEFS = [
  // pusat kota lama
  [90, 70, 18, 520],
  [-100, -232, 272, 16],
  [-100, -88, 272, 16],
  [-232, -160, 16, 160],
  [32, -160, 16, 160],
  [0, -20, 560, 14],
  [120, 50, 400, 12],
  [20, 230, 580, 14],
  [190, 60, 14, 340],
  [-120, 80, 12, 280],
  [-240, 120, 12, 260],
  // ===== perluasan map =====
  [0, -330, 1060, 16],      // Jalan Gunung Sahari / ring utara (Gambir–Kemayoran)
  [0, 370, 1060, 16],       // ring selatan (Kuningan–Pancoran)
  [-430, 20, 16, 700],      // Jalan Daan Mogot barat jauh (Glodok–Tanah Abang luar)
  [430, 20, 16, 700],       // jalan timur jauh (Matraman–Cipinang)
  [-300, -175, 14, 310],    // Cikini barat / Mangga Besar
  [300, -55, 14, 550],      // Matraman–Cikini timur
  [180, -190, 12, 280],     // Kramat–Senén
  [0, 160, 900, 12],        // koridor timur–barat tengah selatan (Tanah Abang–Tebet)
  [0, 320, 1040, 12],       // koridor selatan dua
  [-180, 270, 12, 200],     // Tebet barat selatan
  [250, 295, 12, 150],      // Pancoran
  [-90, -285, 12, 90],      // akses Gambir barat
  [140, -285, 12, 90],      // akses Kemayoran
];

export function buildInteractSpots(propertySpots) {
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
  // titik interaksi distrik perluasan
  { id: "food", x: -168, z: -312, r: 6, label: "🍗 Warung Gambir — makan & minum" },
  { id: "food", x: -314, z: 72, r: 6, label: "🍗 Warung Tanah Abang — makan & minum" },
  { id: "food", x: 128, z: 352, r: 6, label: "🍔 Kafe Kuningan — makan & minum" },
  { id: "job:ojol", x: -132, z: -314, r: 5.5, label: "🛵 Ojol Base Gambir — cari kerjaan" },
  { id: "job:taxi", x: 112, z: 352, r: 5.5, label: "🚕 Pool Taksi Kuningan — cari kerjaan" },
  { id: "clinic", x: -140, z: 352, r: 5.5, label: "🏥 Klinik Kuningan — berobat (Rp20 rb)" },
];
for (const p of PROPERTIES) {
  const s = propertySpots[p.id];
  if (s) interactSpots.push({ id: "property:" + p.id, x: s.doorX, z: s.doorZ, r: 5, label: "🏡 " + p.name });
}

  return interactSpots;
}

export const POIS = [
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
  { id: "gambir", name: "Stasiun Gambir", x: -150, z: -330, color: "#fca5a5" },
  { id: "tanahabang", name: "Tanah Abang", x: -315, z: 160, color: "#fda4af" },
  { id: "glodok", name: "Glodok", x: -430, z: -80, color: "#fcd34d" },
  { id: "cikini", name: "Cikini", x: 300, z: -160, color: "#a7f3d0" },
  { id: "kemayoran", name: "Kemayoran", x: 140, z: -330, color: "#bfdbfe" },
  { id: "kuningan", name: "Kuningan", x: 90, z: 370, color: "#fda4af" },
  { id: "pancoran", name: "Pancoran", x: 250, z: 370, color: "#93c5fd" },
];

