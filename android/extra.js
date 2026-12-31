// Data karakter untuk dashboard + tetap berjalan di latar belakang
(() => {
  const satu = (q) => document.querySelector(q);
  const teks = (q) => { const e = satu(q); return e ? e.textContent.trim() : ''; };
  // "12.345" / "12,345" = dua belas ribu; "1.2K" / "1,2K" = seribu dua ratus
  const angka = (s) => {
    const m = String(s).match(/(\d[\d.,\s]*)([kKmMbB]?)/);
    if (!m) return null;
    const kali = { k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
    if (!kali) return Number(m[1].replace(/\D/g, ''));
    return Math.round(parseFloat(m[1].replace(',', '.')) * kali);
  };

  window.lhBot.info = () => {
    const emas = document.querySelectorAll('.tc-money > b');
    const bilahExp = satu('.pt-exp, .tc-exp');
    let exp = teks('.pf22-exp.base small');
    if (!exp && bilahExp) exp = (bilahExp.getAttribute('aria-label') || '').replace(/[^\d.%]/g, '');
    let gold = null;
    if (satu('.pt-money b')) gold = angka(teks('.pt-money b'));
    else if (emas.length) gold = angka(emas[emas.length - 1].textContent);
    const auto = satu('button[data-tut="auto"]');
    return {
      nama: teks('.pf22-name') || teks('.pt-name'),
      level: angka(teks('.pf22-lv') || teks('.pt-level')),
      kelas: teks('.pf22-class'),
      hp: teks('.pf22-bar.hp em') || teks('.pt-bar.hp em'),
      exp: exp ? parseFloat(exp.replace(',', '.')) : null,
      gold: gold,
      auto: !!auto && (auto.classList.contains('on') || auto.classList.contains('lit')),
      hemat: !!satu('.psv:not(.leaving)'),
      status: window.__lhStatus || ''
    };
  };

  // Saat aplikasi di latar belakang, layar tidak memberi frame: pakai timer
  const asli = window.requestAnimationFrame.bind(window);
  const batal = window.cancelAnimationFrame.bind(window);
  const antre = new Map();
  let nomor = 0, latar = false;
  const jadwal = (id) => {
    const t = antre.get(id);
    const jalan = () => { antre.delete(id); t.cb(performance.now()); };
    t.pakaiTimer = latar;
    t.h = latar ? setTimeout(jalan, 250) : asli(jalan);
  };
  window.requestAnimationFrame = (cb) => {
    const id = 2000000000 + (++nomor);
    antre.set(id, { cb });
    jadwal(id);
    return id;
  };
  const hentikan = (t) => (t.pakaiTimer ? clearTimeout(t.h) : batal(t.h));
  window.cancelAnimationFrame = (id) => {
    const t = antre.get(id);
    if (!t) return batal(id);
    hentikan(t);
    antre.delete(id);
  };
  window.lhBot.latar = (nyala) => {
    if (latar === nyala) return;
    latar = nyala;
    antre.forEach((t, id) => { hentikan(t); jadwal(id); });
  };
})();

// Paksa grafik game serendah mungkin (disimpan di setelan game, lalu dimuat ulang sekali)
(() => {
  const paksa = {
    display: { quality: 'low', renderScale: 0.5, animatedScenery: false, monsterArt: 'auto',
      fps: 30, particles: 'off', maxPlayers: 10, ringAuras: 'off', backgroundSaver: true },
    interface: { othersFx: 'off', critShake: false, screenFlash: false }
  };
  try {
    const isi = JSON.parse(localStorage.getItem('lh.settings') || '{}') || {};
    let berubah = false;
    Object.keys(paksa).forEach((grup) => {
      isi[grup] = isi[grup] || {};
      Object.keys(paksa[grup]).forEach((k) => {
        if (isi[grup][k] !== paksa[grup][k]) { isi[grup][k] = paksa[grup][k]; berubah = true; }
      });
    });
    if (!berubah) return;
    // Penanda supaya tidak memuat ulang terus-menerus
    const sudah = Number(sessionStorage.getItem('lhRingan') || 0);
    if (Date.now() - sudah < 60000) return;
    sessionStorage.setItem('lhRingan', String(Date.now()));
    // Cegah game memasang preset otomatisnya sendiri
    localStorage.setItem('lh.autoPreset', '1');
    localStorage.setItem('lh.phoneFps60', '1');
    localStorage.setItem('lh.settings', JSON.stringify(isi));
    location.reload();
  } catch (e) { /* penyimpanan tidak tersedia */ }
})();

// Nambang: gagal 5x berturut-turut -> pindah ke channel paling sepi
(() => {
  if (window.__lhPindah || !window.lhBot.kerja) return;
  window.__lhPindah = true;
  const asli = window.lhBot.kerja;
  const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
  const satu = (q) => document.querySelector(q);
  const bekas = [];
  let kerja = '', sibuk = false, boleh = 0;

  window.lhBot.kerja = (k) => {
    if (k !== kerja) window.__lhGagal = 0;
    kerja = k;
    asli(k);
  };

  function kabar(t) {
    window.__lhStatus = t;
    const d = document.createElement('div');
    d.textContent = t;
    d.style.cssText = 'position:fixed;left:10%;right:10%;top:18%;z-index:2147483647;padding:10px;'
      + 'border-radius:10px;background:#000d;color:#fff;font:14px sans-serif;text-align:center;pointer-events:none';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 5000);
  }

  async function pindah() {
    if (!window.__lhBukaCh) return kabar('Tidak bisa membuka daftar channel');
    window.__lhBukaCh();
    let kartu = [];
    for (let i = 0; i < 20 && !kartu.length; i++) {
      await jeda(500);
      kartu = Array.from(document.querySelectorAll('.ch2-card'));
    }
    const nomor = (c) => c.querySelector('.ch2-no b').textContent.trim();
    const isi = (c) => parseInt(c.querySelector('.ch2-count').textContent, 10);
    const sekarang = kartu.find((c) => c.classList.contains('current'));
    if (sekarang) bekas.push(nomor(sekarang));
    while (bekas.length > 2) bekas.shift();
    let pilihan = kartu.filter((c) => !c.disabled && !c.classList.contains('current'));
    // Jangan bolak-balik ke channel yang baru saja ditinggalkan
    const baru = pilihan.filter((c) => !bekas.includes(nomor(c)));
    if (baru.length) pilihan = baru;
    pilihan.sort((a, b) => isi(a) - isi(b));
    const tutup = satu('.ch2-actions .k2-btn:not(.primary)');
    if (!pilihan.length) { if (tutup) tutup.click(); return kabar('Tidak ada channel lain yang bisa dituju'); }
    const tujuan = nomor(pilihan[0]);
    pilihan[0].click();
    await jeda(500);
    const pergi = satu('.ch2-actions .k2-btn.primary');
    if (!pergi || pergi.disabled) { if (tutup) tutup.click(); return; }
    pergi.click();
    kabar('Ore kosong, pindah ke channel ' + tujuan);
    await jeda(8000);
  }

  setInterval(async () => {
    if (sibuk || kerja !== 'nambang' || (window.__lhGagal || 0) < 5 || Date.now() < boleh) return;
    sibuk = true;
    asli('');
    try { await pindah(); } catch (e) { kabar('error pindah channel: ' + e.message); }
    // Kalau gagal pindah (misalnya sedang bertarung), dicoba lagi nanti
    boleh = Date.now() + 45000;
    window.__lhGagal = 0;
    sibuk = false;
    if (kerja === 'nambang') asli('nambang');
  }, 2000);
})();

// Tingkat pickaxe tertinggi di tas (9 = tidak terbaca, semua ore dicoba)
window.__lhTier = () => {
  try {
    const tas = JSON.stringify(window.__lhToko.getState().inventory);
    const urut = ['copper', 'iron', 'silver', 'gold'];
    for (let i = 3; i >= 0; i--) if (tas.includes('"' + urut[i] + '-pickaxe"')) return i + 1;
  } catch (e) { /* data tas tidak terbaca */ }
  return 9;
};

// Ore yang sudah kamu tambang kosong di semua channel sampai tumbuh lagi.
// Waktu tumbuhnya dikirim game: diingat supaya bot hanya mendatangi ore yang siap.
(() => {
  if (window.__lhKosong) return;
  let ingat = {};
  try { ingat = JSON.parse(localStorage.getItem('lhOre') || '{}') || {}; } catch (e) {}

  function catat(dunia) {
    if (!dunia.veinEmpty || !dunia.map) return;
    let baru = false;
    dunia.veinEmpty.forEach((v, id) => {
      const batu = dunia.views.get(id);
      if (!batu) return;
      const k = dunia.map.id + '|' + Math.round(batu.pos.x) + '|' + Math.round(batu.pos.y);
      const sampai = Date.now() + (v.until - performance.now());
      if (Math.abs((ingat[k] || 0) - sampai) > 5000) { ingat[k] = sampai; baru = true; }
    });
    if (!baru) return;
    Object.keys(ingat).forEach((k) => { if (ingat[k] < Date.now()) delete ingat[k]; });
    try { localStorage.setItem('lhOre', JSON.stringify(ingat)); } catch (e) {}
  }

  window.__lhKosong = (dunia, p) => {
    catat(dunia);
    const awal = (dunia.map && dunia.map.id) + '|';
    return Object.keys(ingat).some((k) => {
      if (!k.startsWith(awal) || ingat[k] <= Date.now()) return false;
      const bagian = k.split('|');
      return Math.hypot(Number(bagian[1]) - p.x, Number(bagian[2]) - p.y) < 80;
    });
  };

  // Lama sampai ore tercepat tumbuh lagi di map ini
  window.__lhSisa = (peta) => {
    const sisa = Object.keys(ingat).filter((k) => k.startsWith(peta + '|') && ingat[k] > Date.now())
      .map((k) => ingat[k] - Date.now());
    return sisa.length ? ' (' + Math.ceil(Math.min(...sisa) / 60000) + ' menit lagi)' : '';
  };
})();
