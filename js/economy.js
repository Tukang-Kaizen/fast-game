// Data ekonomi: makanan, kerjaan, properti, kendaraan. Semua harga game (Rp).

export const FOODS = [
  { id: "nasi-goreng", name: "Nasi Goreng Jakarta", price: 25000, food: 55, energy: 5, desc: "Pedas, telur, kerupuk. Kenyang pol." },
  { id: "mie-goreng", name: "Mie Goreng Tek-Tek", price: 22000, food: 50, energy: 5, desc: "Favorit malam hari di Monas." },
  { id: "nasi-ayam", name: "Nasi Ayam Geprek", price: 28000, food: 60, energy: 8, desc: "Ayam crispy + sambal uleg." },
  { id: "burger", name: "Burger Bundaran", price: 35000, food: 60, energy: 10, desc: "Daging sapi, keju leleh." },
  { id: "kopi", name: "Kopi Tubruk", price: 8000, food: 8, energy: 30, desc: "Biar melek buat narik ojol." },
  { id: "air", name: "Air Mineral", price: 5000, food: 10, energy: 5, desc: "Segar, wajib di Jakarta." },
  { id: "jus", name: "Jus Alpukat", price: 15000, food: 25, energy: 15, desc: "Manis, kental, sehat." },
];

// Jenis kerjaan. Tujuan dipilih acak dari POI oleh game.
export const JOBS = [
  {
    id: "ojol",
    title: "Ojek Online",
    place: "Ojol Base — Bundaran HI",
    desc: "Antar penumpang / paket makanan keliling Jakarta.",
    needs: "Motor / sepeda disarankan",
    basePay: 90000,
    perMeter: 900,
  },
  {
    id: "kurir",
    title: "Kurir Paket",
    place: "Kantor Kurir — Thamrin",
    desc: "Ambil paket di kantor, kirim ke alamat tujuan.",
    needs: "Mobil / motor paling cepat",
    basePay: 120000,
    perMeter: 1100,
  },
  {
    id: "taxi",
    title: "Supir Taksi",
    place: "Pool Taksi — Sudirman",
    desc: "Jemput penumpang di HI, antar ke tujuan. Tip besar kalau cepat.",
    needs: "Kendaraan apa saja bisa",
    basePay: 110000,
    perMeter: 1000,
  },
];

// Harga beli properti. Lokasi harus cocok dengan world.js (PROPERTY_SPOTS).
export const PROPERTIES = [
  {
    id: "kos-monaz",
    name: "Kos Eksklusif Monas",
    type: "Kos Eksklusif",
    price: 6000000,
    desc: "Kasur empuk dekat Monas, bisa tidur save energi.",
  },
  {
    id: "apt-sudirman",
    name: "Apartemen Sudirman Studio",
    type: "Apartemen",
    price: 12000000,
    desc: "View Bundaran HI, lift cepat, parkir motor.",
  },
  {
    id: "apt-menteng",
    name: "Apartemen Menteng 2BR",
    type: "Apartemen",
    price: 18000000,
    desc: "Dua kamar, dekat Istana & kantor-kantor.",
  },
  {
    id: "rumah-tebet",
    name: "Rumah Tebet Asri",
    type: "Rumah",
    price: 28000000,
    desc: "Rumah tapak 1 lantai + halaman, adem banyak pohon.",
  },
  {
    id: "rumah-menteng",
    name: "Rumah Menteng Mewah",
    type: "Rumah",
    price: 35000000,
    desc: "Rumah sultan Menteng. Halaman luas, garasi mobil.",
  },
  {
    id: "apt-kuningan",
    name: "Apartemen Kuningan Skyline",
    type: "Apartemen",
    price: 22000000,
    desc: "Di segitiga emas Kuningan, dekat flyover & mall baru.",
  },
  {
    id: "rumah-kemayoran",
    name: "Rumah Kemayoran Asri",
    type: "Rumah",
    price: 32000000,
    desc: "Dekat Stasiun Gambir & Kemayoran, lingkungan tenang.",
  },
];

// Kendaraan yang bisa dibeli di showroom (spawn di depan showroom).
export const SHOWROOM = [
  { type: "sepeda", name: "Sepeda Onthel Bekas", price: 750000, desc: "Sehat, belnya bunyi. Buat pemanasan." },
  { type: "motor", name: "Motor Matic 125cc", price: 3500000, desc: "Lincah di macet Thamrin-Sudirman." },
  { type: "mobil", name: "Mobil Hatchback", price: 25000000, desc: "AC dingin, muat keluarga." },
  { type: "taxi", name: "Taksi Bekas Pool", price: 20000000, desc: "Sudah ada argometer, tinggal narik." },
  { type: "angkot", name: "Angkot 08 Menteng", price: 15000000, desc: "Trayek Monas–HI PP, cuan tiap hari." },
];

// Harga bengkel membeli kendaraan curian / bekas milikmu.
export const SELL_PRICE = {
  sepeda: [250000, 450000],
  motor: [1500000, 3200000],
  mobil: [8000000, 18000000],
  taxi: [12000000, 20000000],
  angkot: [9000000, 15000000],
};

export const VEHICLE_LABEL = {
  sepeda: "Sepeda",
  motor: "Motor",
  mobil: "Mobil",
  taxi: "Taksi",
  angkot: "Angkot",
  polisi: "Mobil Polisi",
};
