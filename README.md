# 🚗 Jakarta Kota Kita 3D — fast-game

Game kota Jakarta **3D pakai Three.js** (dari CDN, **tanpa install apa pun** — tidak ada npm/pip/node_modules).
Jelajahi **Bundaran HI**, **Monas**, dan **Istana Negara** plus Menteng & Sudirman–Thamrin: jalan kaki,
naik sepeda/motor/mobil/taksi/angkot, nyuri kendaraan, kerja ojol/kurir/taksi, jual curian, beli rumah & apartemen,
makan-minum, sampai dikejar polisi!

## ▶ Mainkan

- **Online:** https://tukang-kaizen.github.io/fast-game/ (GitHub Pages)
- **Lokal (cukup Python yang sudah ada, tidak install apa-apa):**

```bash
python -m http.server 8000
# buka http://localhost:8000
```

> Butuh internet untuk CDN Three.js. Tidak perlu `npm install`.

## 🎮 Kontrol

| Tombol | Fungsi |
|---|---|
| `W A S D` / panah | Jalan kaki & nyetir (W = gas, S = rem/mundur) |
| `Shift` | Lari / gowes cepat |
| `E` | Masuk-keluar kendaraan, makan, kerja, beli properti, tidur, interaksi |
| `F` | **Nyuri** kendaraan (tahan sampai progres selesai, jangan bergerak!) & mencopet pejalan kaki |
| `Spasi` | Lompat (jalan kaki) / rem tangan (nyetir) |
| `H` | Klakson |
| `C` | Ganti jarak kamera |
| Mouse drag / scroll | Putar & zoom kamera |
| Touch (HP) | Joystick + tombol GAS/REM/E/CURI di layar |

## 🏙 Isi game

- **Landmark 3D:** Bundaran HI (patung selamat datang + air mancur + muterin bundaran!), Monas (menara + api emas), Istana Negara (bendera Merah Putih berkibar), Grand HI Mall, Plaza Sudirman, Stasiun Menteng, Pos Polisi Monas.
- **Kendaraan:** sepeda 🚲, motor 🛵, mobil 🚗, taksi 🚕, angkot 🚐 — semua bisa dinaiki & disetir. Lalu lintas hidup: mobil muterin loop Medan Merdeka & Bundaran HI, angkot/taksi mondar-mandir (bisa direbut!).
- **Nyuri:** tekan `F` di kendaraan parkir/lalu lintas → progress lockpick. Motor/mobil/taksi/angkot menaikkan bintang polisi ⭐. Copet pejalan kaki juga bisa (resiko ketahuan!).
- **Polisi:** mobil polisi patroli & mengejar saat berbintang. Lepas dari pandangan cukup lama untuk menghilangkan bintang; ketangkap = denda + kendaraan curian disita.
- **Mata uang (Rupiah):** dompet Rp, tersimpan otomatis di browser.
- **Kerja buat uang:** Ojol Base HI, Kantor Kurir Thamrin, Pool Taksi Sudirman (antar ke tujuan, ada tip kalau cepat), plus shift warung Rp35 rb/4 detik.
- **Jual kendaraan curian:** Bengkel Pak Haji di tenggara membayar sepeda ratusan ribu s.d. taksi belasan juta.
- **Beli kendaraan baru:** Showroom Jakarta (punya kunci, aman dari polisi).
- **Beli properti:** Kos Eksklusif Monas (Rp6 jt), Apartemen Sudirman (Rp12 jt), Apartemen Menteng (Rp18 jt), Rumah Tebet (Rp28 jt), Rumah Menteng (Rp35 jt). Papan DIJUAL berubah jadi MILIK KAMU; bisa masuk rumah & tidur.
- **Makan & minum:** Warung Monas, Kafe Bundaran HI, Risole & Kopi — nasi goreng, mie tek-tek, ayam geprek, burger, kopi tubruk, jus… Perut kosong bikin kesehatan turun & pingsan!
- **Siklus hidup:** bar ❤️ kesehatan, 🍗 kenyang, ⚡ energi + jam WIB dengan siang–sore–malam (lampu jalan & api Monas menyala).
- **Minimap** lengkap dengan penanda HI/Monas/Istana & panah tujuan misi.

## 📁 Struktur file (terpisah, bukan satu HTML)

```
fast-game/
├── index.html          # halaman utama + HUD
├── css/
│   └── style.css       # semua tampilan & HUD
├── js/
│   ├── main.js         # loop game, input, misi, polisi, ekonomi
│   ├── world.js        # kota 3D: Monas, Istana, Bundaran HI, jalan, gedung
│   ├── vehicles.js     # sepeda/motor/mobil/taksi/angkot/polisi + fisika nyetir
│   ├── player.js       # karakter: jalan, lari, lompat
│   ├── npc.js          # pejalan kaki (bisa dicopet)
│   ├── economy.js      # data makanan, kerjaan, properti, harga kendaraan
│   ├── ui.js           # HUD, minimap, modal toko/kerja/properti, kontrol sentuh
│   └── utils.js        # util: format Rp, tabrakan, sudut
└── README.md
```

Three.js `0.160.0` dimuat dari CDN jsDelivr lewat importmap di `index.html`.
