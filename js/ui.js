// UI: HUD, minimap, modal (toko/kerja/properti/showroom/bengkel), kontrol sentuh.
import { formatRp } from "./utils.js";
import { FOODS, PROPERTIES, SHOWROOM, VEHICLE_LABEL } from "./economy.js";

const $ = (id) => document.getElementById(id);

export function createUI(handlers = {}) {
  const els = {
    hud: $("hud"), money: $("money"), rep: $("reputation"), clock: $("clock"), wanted: $("wanted"),
    bars: { health: $("fill-health"), food: $("fill-food"), energy: $("fill-energy") },
    vals: { health: $("val-health"), food: $("val-food"), energy: $("val-energy") },
    prompt: $("prompt"), promptKey: $("prompt-key"), promptText: $("prompt-text"),
    progressWrap: $("progress-wrap"), progressFill: $("progress-fill"), progressLabel: $("progress-label"),
    toasts: $("toasts"), missionCard: $("mission-card"), missionTitle: $("mission-title"),
    missionText: $("mission-text"), missionPay: $("mission-pay"), missionArrow: $("mission-arrow"),
    speedo: $("speedo"), speedNum: $("speed-num"), speedVeh: $("speed-veh"), vehTag: $("veh-tag"),
    goalChip: $("goal-chip"),
    modalBack: $("modal-back"), modalTitle: $("modal-title"), modalSub: $("modal-sub"),
    modalBody: $("modal-body"), modalNote: $("modal-note"),
    minimap: $("minimap"), fade: $("fade"), startScreen: $("start-screen"),
    touchUi: $("touch-ui"), playerName: $("player-name"),
  };
  const mm = els.minimap.getContext("2d");
  let modalOpen = false;
  let soundOn = true;

  // ---------- HUD ----------
  function setMoney(n) { els.money.textContent = formatRp(n); }
  function setReputation(txt) { els.rep.textContent = txt; }
  function setClock(txt) { els.clock.textContent = txt; }
  function setBars(h, f, e) {
    els.bars.health.style.width = h + "%"; els.bars.food.style.width = f + "%"; els.bars.energy.style.width = e + "%";
    els.vals.health.textContent = Math.round(h); els.vals.food.textContent = Math.round(f); els.vals.energy.textContent = Math.round(e);
    els.bars.food.style.filter = f < 20 ? "brightness(1.6)" : "";
  }
  function setWanted(stars) {
    let html = "";
    for (let i = 0; i < 5; i++) html += `<span class="${i < stars ? "on" : ""}">★</span>`;
    els.wanted.innerHTML = html;
  }
  function setGoal(txt) { els.goalChip.textContent = txt; }
  function setPlayerName(n) { els.playerName.textContent = (n || "WARGA JAKARTA").toUpperCase(); }

  function toast(msg, type = "") {
    const d = document.createElement("div");
    d.className = "toast " + type;
    d.textContent = msg;
    els.toasts.appendChild(d);
    setTimeout(() => { d.style.opacity = "0"; d.style.transition = "opacity .4s"; }, 3200);
    setTimeout(() => d.remove(), 3700);
    while (els.toasts.children.length > 4) els.toasts.firstChild.remove();
  }

  function showPrompt(key, text, isSteal = false) {
    els.prompt.classList.remove("hidden");
    els.prompt.classList.toggle("f-steal", isSteal);
    els.promptKey.textContent = key;
    els.promptText.textContent = text;
  }
  function hidePrompt() { els.prompt.classList.add("hidden"); }
  function showProgress(label, frac) {
    els.progressWrap.classList.remove("hidden");
    els.progressLabel.textContent = label;
    els.progressFill.style.width = Math.round(frac * 100) + "%";
  }
  function hideProgress() { els.progressWrap.classList.add("hidden"); }

  function showMission(title, text, payTxt) {
    els.missionCard.classList.remove("hidden");
    els.missionTitle.textContent = title;
    els.missionText.textContent = text;
    els.missionPay.textContent = payTxt || "";
  }
  function setMissionArrow(deg) { els.missionArrow.style.transform = `rotate(${deg}deg)`; }
  function hideMission() { els.missionCard.classList.add("hidden"); }

  function showSpeedo(speedKmh, vehLabel) {
    els.speedo.classList.remove("hidden");
    els.speedNum.textContent = Math.round(Math.abs(speedKmh));
    els.speedVeh.textContent = vehLabel;
  }
  function hideSpeedo() { els.speedo.classList.add("hidden"); }
  function showVehTag(txt) { els.vehTag.textContent = txt; els.vehTag.classList.remove("hidden"); }
  function hideVehTag() { els.vehTag.classList.add("hidden"); }

  function fade(on) { els.fade.classList.toggle("on", on); }

  // ---------- Modal ----------
  function openModal(title, sub, html, note = "") {
    modalOpen = true;
    els.modalTitle.textContent = title;
    els.modalSub.textContent = sub || "";
    els.modalBody.innerHTML = html;
    els.modalNote.innerHTML = note;
    els.modalBack.classList.remove("hidden");
  }
  function closeModal() {
    modalOpen = false;
    els.modalBack.classList.add("hidden");
    els.modalBody.innerHTML = "";
  }
  function isModalOpen() { return modalOpen; }
  $("modal-close").addEventListener("click", () => { closeModal(); handlers.onModalClose?.(); });
  els.modalBack.addEventListener("click", (e) => { if (e.target === els.modalBack) { closeModal(); handlers.onModalClose?.(); } });
  $("btn-cancel-mission").addEventListener("click", () => handlers.onCancelMission?.());
  $("btn-help").addEventListener("click", () => handlers.onHelp?.());
  $("btn-reset").addEventListener("click", () => handlers.onReset?.());
  $("btn-sound").addEventListener("click", (e) => {
    soundOn = !soundOn;
    e.target.textContent = soundOn ? "🔊 Suara" : "🔇 Mati";
    handlers.onSoundToggle?.(soundOn);
  });

  function shopModal(money, onBuyFood, onWorkShift) {
    const items = FOODS.map(f => `
      <div class="list-item">
        <div><div class="nm">${f.name}</div><div class="ds">${f.desc}</div>
        <div class="stats">🍗 +${f.food} kenyang • ⚡ +${f.energy} energi</div></div>
        <div class="buy-col"><div class="price">${formatRp(f.price)}</div>
        <button class="buy-btn" data-food="${f.id}" ${money < f.price ? "disabled" : ""}>${money < f.price ? "Uang kurang" : "Beli & Makan"}</button></div>
      </div>`).join("");
    openModal("🍗 Makan & Minum", `Dompet: ${formatRp(money)} — klik makanan untuk beli & langsung dimakan.`,
      items + `
      <div class="list-item" style="border-color:rgba(46,196,182,.5)">
        <div><div class="nm">💼 Kerja shift di warung ini</div><div class="ds">Bantu-bantu melayani 4 detik, dibayar tunai. Bisa diulang!</div>
        <div class="stats">Upah Rp35.000 / shift</div></div>
        <div class="buy-col"><button class="buy-btn work" id="btn-shift">Mulai Shift</button></div>
      </div>`,
      "Tips: jangan sampai bar 🍗 kosong — kalau lapar, kesehatan ikut turun. Kopi menambah ⚡ energi.");
    els.modalBody.querySelectorAll("[data-food]").forEach(b =>
      b.addEventListener("click", () => onBuyFood(b.dataset.food)));
    $("btn-shift").addEventListener("click", (e) => { e.target.disabled = true; e.target.textContent = "Bekerja…"; onWorkShift(); });
  }

  function jobModal(job, money, onAccept) {
    openModal("💼 Cari Kerja — " + job.title, job.place,
      `<div class="list-item">
        <div><div class="nm">${job.title}</div><div class="ds">${job.desc}<br><b>${job.needs}</b></div>
        <div class="stats">Gaji pokok ${formatRp(job.basePay)} + ${formatRp(job.perMeter)} per meter jarak antar</div></div>
        <div class="buy-col"><button class="buy-btn work" id="btn-accept-job">Ambil Kerjaan</button></div>
      </div>`,
      "Cara main: ambil kerjaan → ikuti sinar emas & panah di HUD/minimap → berhenti di titik tujuan → tekan <b>E</b>. Makin jauh & cepat antar, makin besar bayaran + tip. Ada juga Ojol & Taksi di tempat lain peta.");
    $("btn-accept-job").addEventListener("click", () => { closeModal(); onAccept(job); });
  }

  function propertyModal(money, ownedSet, onBuy) {
    const items = PROPERTIES.map(p => {
      const owned = ownedSet.has(p.id);
      const afford = money >= p.price;
      return `<div class="list-item">
        <div><div class="nm">${p.type === "Rumah" ? "🏡" : p.type === "Apartemen" ? "🏢" : "🛏"} ${p.name}
          ${owned ? '<span class="tag owned">DIMILIKI ✓</span>' : '<span class="tag">DIJUAL</span>'}</div>
          <div class="ds">${p.desc}</div>
          <div class="stats">${owned ? "Datangi pintunya, tekan E untuk masuk & tidur" : "Tanda DIJUAL ada di depan unitnya"}</div></div>
        <div class="buy-col"><div class="price">${formatRp(p.price)}</div>
        <button class="buy-btn" data-prop="${p.id}" ${owned || !afford ? "disabled" : ""}>
          ${owned ? "Milikmu ✓" : afford ? "Beli Sekarang" : "Kurang " + formatRp(p.price - money)}</button></div>
      </div>`;
    }).join("");
    openModal("🏠 Properti Jakarta", `Dompet kamu: ${formatRp(money)} — beli rumah/apartemen, lalu tinjau unitnya langsung di peta.`, items,
      "Target pertama: <b>Apartemen Sudirman Studio Rp12 jt</b>. Cuan cepat: kerja ojol/kurir, atau jual kendaraan curian di <b>Bengkel Pak Haji</b> (tenggara).");
    els.modalBody.querySelectorAll("[data-prop]").forEach(b =>
      b.addEventListener("click", () => onBuy(b.dataset.prop)));
  }

  function showroomModal(money, onBuy) {
    const items = SHOWROOM.map((s, i) => `
      <div class="list-item">
        <div><div class="nm">${s.type === "sepeda" ? "🚲" : s.type === "motor" ? "🛵" : s.type === "angkot" ? "🚐" : s.type === "taxi" ? "🚕" : "🚗"} ${s.name}</div>
        <div class="ds">${s.desc}</div></div>
        <div class="buy-col"><div class="price">${formatRp(s.price)}</div>
        <button class="buy-btn" data-veh="${i}" ${money < s.price ? "disabled" : ""}>${money < s.price ? "Uang kurang" : "Beli"}</button></div>
      </div>`).join("");
    openModal("🚗 Showroom Jakarta", `Dompet: ${formatRp(money)} — kendaraan baru muncul di depan showroom setelah dibeli (punya kunci, polisi nggak ngejar!).`, items,
      "Nggak punya uang? Curian bisa dijual di Bengkel Pak Haji, tapi hati-hati bintang polisi ⭐.");
    els.modalBody.querySelectorAll("[data-veh]").forEach(b =>
      b.addEventListener("click", () => onBuy(SHOWROOM[+b.dataset.veh])));
  }

  function bengkelModal(vehicle, priceRange, onSell) {
    if (!vehicle) {
      openModal("🔧 Bengkel Pak Haji", "Jual kendaraan apa pun — curian atau milik sendiri.",
        `<p style="color:var(--muted);line-height:1.7">Naikkan kendaraan yang mau dijual ke <b>area bengkel kuning</b> ini, keluar dari kendaraan (E), lalu tekan E lagi di sini.<br><br>
         💡 Sepeda bekas dihargai ratusan ribu, motor jutaan, mobil/taksi/angkot belasan juta. Bengkel tutup mulut soal asal kendaraan… tapi kadang ada polisi lewat. 🙂</p>`);
      return;
    }
    openModal("🔧 Bengkel Pak Haji", "Mau jual kendaraan ini?",
      `<div class="list-item">
        <div><div class="nm">${VEHICLE_LABEL[vehicle.type] || vehicle.type} ${vehicle.stolen ? '<span class="tag" style="background:rgba(255,82,82,.18);color:#ff8f8f;border-color:rgba(255,82,82,.5)">CURian ⚠</span>' : '<span class="tag owned">MILIK SENDIRI</span>'}</div>
        <div class="ds">Harga pasaran bengkel: <b style="color:#fff">${formatRp(priceRange[0])} – ${formatRp(priceRange[1])}</b><br>Harga final ditentukan Pak Haji saat transaksi.</div></div>
        <div class="buy-col"><button class="buy-btn" id="btn-sell">JUAL</button></div>
      </div>`,
      vehicle.stolen ? "⚠ Kendaraan curian: ada peluang polisi mengetahuinya (+⭐)." : "Kendaraan milik sendiri, aman dijual.");
    $("btn-sell").addEventListener("click", () => { closeModal(); onSell(); });
  }

  function helpModal() {
    openModal("❓ Bantuan & Kontrol", "Jakarta Kota Kita 3D",
      `<div class="help-table">
        <b>WASD / Panah</b> Jalan kaki & nyetir (W gas, S rem/mundur)<br>
        <b>Shift</b> Lari (jalan kaki / gowes lebih cepat)<br>
        <b>E</b> Masuk/keluar kendaraan, makan, kerja, beli, tidur<br>
        <b>F</b> Nyuri kendaraan &nbsp;•&nbsp; copet pejalan kaki (dekat NPC)<br>
        <b>Spasi</b> Lompat / rem tangan saat nyetir<br>
        <b>H</b> Klakson &nbsp;•&nbsp; <b>C</b> Ganti jarak kamera (dekat/jauh)<br>
        <b>V</b> Mode kamera: Auto (ikut kendaraan) → Bebas (arah putar sendiri) → Fly (terbang bebas WASD + Spasi naik + C turun)<br>
        <b>Mouse drag</b> Putar kamera &nbsp;•&nbsp; <b>Scroll</b> Zoom kamera
      </div>
      <p style="color:var(--muted);line-height:1.75;margin-top:12px;font-size:13.5px">
      🗺 <b style="color:#fff">Landmark:</b> Bundaran HI (tenggara), Monas & Istana Negara (barat laut).<br>
      🚗 <b style="color:#fff">Kendaraan:</b> sepeda, motor, mobil, taksi, angkot — semua bisa dinaiki. Yang parkir liar bisa dicuri pakai F (tahan sampai selesai), makin besar makin lama & makin dicari polisi.<br>
      💰 <b style="color:#fff">Cuan:</b> kerja di Ojol Base HI / Kantor Kurir / Pool Taksi, jual curian di Bengkel Pak Haji (tenggara), copet (resiko!), atau shift warung.<br>
      🏠 <b style="color:#fff">Properti:</b> beli lewat Kantor Properti Jakarta atau papan DIJUAL di unitnya. Milik sendiri → bisa masuk & tidur buat pulihkan energi.<br>
      🍗 <b style="color:#fff">Lapar:</b> makan di Warung Monas, Kafe HI, atau Risole & Kopi. Energi habis = jalan lambat; tidur di kos/properti.<br>
      ⭐ <b style="color:#fff">Polisi:</b> makin banyak bintang makin agresif ngejar. Lepas dari pandangan polisi cukup lama untuk bintang turun. Ketangkap = denda & kendaraan curian disita.</p>
      <div class="alt-btns"><button class="buy-btn danger" id="btn-reset2">🗑 Hapus simpanan & mulai dari nol</button></div>`,
      "Progress tersimpan otomatis di browser (dompet, properti, kendaraan milik).");
    $("btn-reset2").addEventListener("click", () => handlers.onReset?.());
  }

  function confirmModal(title, sub, html, onYes, yesLabel = "Ya") {
    openModal(title, sub, html + `<div class="alt-btns"><button class="buy-btn danger" id="cf-yes">${yesLabel}</button><button class="buy-btn" id="cf-no">Batal</button></div>`);
    $("cf-yes").addEventListener("click", () => { closeModal(); onYes?.(); });
    $("cf-no").addEventListener("click", closeModal);
  }

  // ---------- Minimap ----------
  const WORLD = 1080; // map diperluas: -540..540
  function mapPt(x, z, w, h) {
    return [((x + WORLD / 2) / WORLD) * w, ((z + WORLD / 2) / WORLD) * h];
  }
  function drawMinimap(data, t) {
    const w = els.minimap.width, h = els.minimap.height;
    mm.clearRect(0, 0, w, h);
    mm.fillStyle = "#223349"; mm.fillRect(0, 0, w, h);
    // taman Monas
    mm.fillStyle = "#2e6b34";
    let [x1, y1] = mapPt(-240, -240, w, h), [x2, y2] = mapPt(40, -80, w, h);
    mm.fillRect(x1, y1, x2 - x1, y2 - y1);
    // jalan utama
    mm.strokeStyle = "#5b6b82"; mm.lineWidth = 5;
    mm.beginPath();
    let a = mapPt(90, -290, w, h), b = mapPt(90, 330, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    a = mapPt(-280, -20, w, h); b = mapPt(310, -20, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    a = mapPt(190, -110, w, h); b = mapPt(190, 230, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    a = mapPt(-270, 230, w, h); b = mapPt(310, 230, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    // ring luar map perluasan (Gambir-Kuningan-Glodok-Matraman)
    a = mapPt(-430, -330, w, h); b = mapPt(430, -330, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    a = mapPt(-430, 370, w, h); b = mapPt(430, 370, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    a = mapPt(-430, -330, w, h); b = mapPt(-430, 370, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    a = mapPt(430, -330, w, h); b = mapPt(430, 370, w, h);
    mm.moveTo(a[0], a[1]); mm.lineTo(b[0], b[1]);
    // loop Monas
    mm.strokeRect(...mapPt(-232, -232, w, h), ...[((280) / WORLD) * w, ((160) / WORLD) * h]);
    mm.stroke();
    // Bundaran HI
    const [hx, hy] = mapPt(90, 140, w, h);
    mm.beginPath(); mm.arc(hx, hy, 12, 0, Math.PI * 2);
    mm.fillStyle = "#3d4c63"; mm.fill();
    mm.beginPath(); mm.arc(hx, hy, 5, 0, Math.PI * 2);
    mm.fillStyle = "#ffd60a"; mm.fill();
    // POI
    mm.font = "700 8.5px Arial"; mm.textAlign = "center";
    for (const poi of data.pois || []) {
      const [px, py] = mapPt(poi.x, poi.z, w, h);
      mm.fillStyle = poi.color;
      mm.beginPath(); mm.arc(px, py, 2.4, 0, Math.PI * 2); mm.fill();
      if (["hi", "monas", "istana"].includes(poi.id)) {
        mm.fillStyle = "rgba(255,255,255,.92)";
        mm.fillText(poi.id === "hi" ? "HI" : poi.id === "monas" ? "MONAS" : "ISTANA", px, py - 5);
      }
    }
    // misi
    if (data.missionTarget) {
      const [mx, my] = mapPt(data.missionTarget.x, data.missionTarget.z, w, h);
      const r = 4.5 + Math.sin(t * 5) * 1.4;
      mm.beginPath(); mm.arc(mx, my, r, 0, Math.PI * 2);
      mm.fillStyle = "#ffd60a"; mm.fill();
      mm.beginPath(); mm.arc(mx, my, r + 3, 0, Math.PI * 2);
      mm.strokeStyle = "rgba(255,214,10,.7)"; mm.lineWidth = 1.6; mm.stroke();
    }
    // kendaraan
    for (const v of data.vehicles || []) {
      const [vx, vy] = mapPt(v.pos.x, v.pos.z, w, h);
      mm.fillStyle = v.type === "polisi" ? "#3b82f6" : v === data.playerVehicle ? "#ffd60a" : v.stolen && v !== data.playerVehicle ? "#ff5252" : "rgba(255,255,255,.85)";
      mm.beginPath(); mm.arc(vx, vy, v === data.playerVehicle ? 3.2 : 2, 0, Math.PI * 2); mm.fill();
    }
    // NPC polisi jalan kaki tidak digambar
    // pemain: segitiga sesuai heading (heading 0 = +Z selatan = bawah peta)
    const [ppx, ppy] = mapPt(data.playerPos.x, data.playerPos.z, w, h);
    const hd = data.playerHeading || 0;
    mm.save();
    mm.translate(ppx, ppy);
    // segitiga menggambar ke atas (-Y). Vektor maju peta = (sin h, cos h) di (x, z->y).
    // Memutar segitiga sebesar (PI - h) membuat ujungnya menunjuk tepat ke vektor maju.
    mm.rotate(Math.PI - hd);
    mm.beginPath();
    mm.moveTo(0, -6); mm.lineTo(4.2, 4.5); mm.lineTo(-4.2, 4.5); mm.closePath();
    mm.fillStyle = "#ff5252"; mm.fill();
    mm.lineWidth = 1.4; mm.strokeStyle = "#fff"; mm.stroke();
    mm.restore();
  }

  // ---------- Kontrol sentuh ----------
  const touch = { fwd: false, back: false, left: false, right: false, jump: false,
    actionPressed: false, stealPressed: false, joyX: 0, joyY: 0, joyActive: false };
  function bindHold(id, prop) {
    const el = $(id); if (!el) return;
    const on = (e) => { e.preventDefault(); touch[prop] = true; };
    const off = (e) => { e.preventDefault(); touch[prop] = false; };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointerleave", off);
    el.addEventListener("pointercancel", off);
  }
  bindHold("t-up", "fwd"); bindHold("t-down", "back");
  bindHold("t-left", "left"); bindHold("t-right", "right");
  bindHold("t-jump", "jump");
  $("t-act").addEventListener("pointerdown", (e) => { e.preventDefault(); touch.actionPressed = true; });
  $("t-steal").addEventListener("pointerdown", (e) => { e.preventDefault(); touch.stealPressed = true; });
  const joy = $("joystick"), knob = $("joystick-knob");
  let joyId = null;
  function joyHandle(e) {
    const r = joy.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    touch.joyX = dx; touch.joyY = dy; touch.joyActive = true;
    knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
  }
  joy.addEventListener("pointerdown", (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyHandle(e); });
  joy.addEventListener("pointermove", (e) => { if (e.pointerId === joyId) joyHandle(e); });
  const joyEnd = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null; touch.joyX = 0; touch.joyY = 0; touch.joyActive = false;
    knob.style.transform = "translate(-50%,-50%)";
  };
  joy.addEventListener("pointerup", joyEnd);
  joy.addEventListener("pointercancel", joyEnd);

  function showTouch(on) { els.touchUi.classList.toggle("hidden", !on); }
  function showHud(on) { els.hud.classList.toggle("hidden", !on); }
  function hideStart() { els.startScreen.classList.add("hidden"); }
  function getNameInput() { return ($("input-name").value || "").trim(); }
  if (window.matchMedia("(pointer:coarse)").matches) { /* main.js yang menyalakan */ }

  return {
    els, touch, setMoney, setReputation, setClock, setBars, setWanted, setGoal, setPlayerName,
    toast, showPrompt, hidePrompt, showProgress, hideProgress,
    showMission, setMissionArrow, hideMission,
    showSpeedo, hideSpeedo, showVehTag, hideVehTag, fade,
    openModal, closeModal, isModalOpen,
    shopModal, jobModal, propertyModal, showroomModal, bengkelModal, helpModal, confirmModal,
    drawMinimap, showTouch, showHud, hideStart, getNameInput,
    get soundOn() { return soundOn; },
  };
}
