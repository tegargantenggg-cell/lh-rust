// Auto quest Lantern Hearth (dipakai versi PC dan Android)
// Alur: pilih quest -> jalan -> terima -> kerjakan -> setor -> lanjut
(() => {
  if (window.lhSetQuest) return;
  let mode = '', nama = '', tanda = '', dipilih = '', teksSkip = '';
  let klikTerakhir = 0, progresTerakhir = 0, progres = '', autoDariBot = false;
  const dikenal = new Set();
  const lewati = new Map(); // nama quest macet -> waktu boleh dicoba lagi
  const satu = (q) => document.querySelector(q);
  const semua = (q) => Array.from(document.querySelectorAll(q));
  const teks = (el) => (el ? el.textContent.trim() : '');
  const judul = (el) => teks(el.querySelector('.tq-title b') || el.querySelector('b'));
  const lapor = (t) => { window.__lhStatus = t ? 'v2 ' + t : ''; };
  const baruDiklik = () => Date.now() - klikTerakhir < 90000;

  function aturAuto(nyala) {
    const b = satu('button[data-tut="auto"]');
    if (!b) return;
    const on = b.classList.contains('on') || b.classList.contains('lit');
    if (on === nyala) return;
    b.click();
    autoDariBot = nyala;
  }

  function cerita() {
    if (teksSkip) {
      const ya = semua('button').find((b) => teks(b) === teksSkip && !b.closest('.story-controls'));
      if (ya) { teksSkip = ''; ya.click(); return true; }
    }
    const lompat = semua('.story-controls button').pop();
    if (lompat) {
      if (!lompat.disabled) { teksSkip = teks(lompat); lompat.click(); }
      else lapor('pilih jawaban cerita sendiri');
      return true;
    }
    const potong = satu('button.gcut-skip');
    if (potong) { potong.click(); return true; }
    return false;
  }

  function jendelaQuest() {
    const jendela = satu('.lh-window.qw');
    if (!jendela) return false;
    const h = teks(jendela.querySelector('.qw-title h3'));
    const tombol = jendela.querySelector('.qw-actions .btn.primary');
    if (tombol && !tombol.disabled && (baruDiklik() || h === dipilih || dikenal.has(h))) {
      tombol.click(); // Terima atau Setor
      progresTerakhir = Date.now();
      tanda = '';
      return true;
    }
    if (baruDiklik()) {
      if (tombol && tombol.disabled) lewati.set(h, Date.now() + 600000);
      const tutup = jendela.querySelector('button.esc');
      if (tutup) tutup.click();
    }
    return true;
  }

  function obrolanNpc() {
    if (!satu('.dlg .dlg-choices')) return false;
    const pilihan = semua('.dlg-choices button');
    const tanya = (b) => teks(b.querySelector('.mark'));
    const label = (b) => teks(b.querySelector('.label'));
    const tulisan = (b) => teks(b.querySelector('em')); // "New Quest" / "Complete"
    const quest = (b) => /^(new quest|complete)$/i.test(tulisan(b))
      || tanya(b) === '!' || tanya(b) === '?';
    const ambil = pilihan.find((b) => quest(b) && !lewati.has(label(b)))
      || pilihan.find((b) => (b.dataset.tut || '').startsWith('npc-talk:'));
    if (ambil) {
      dipilih = label(ambil);
      lapor('pilih: ' + dipilih);
      klikTerakhir = Date.now();
      ambil.click();
      return true;
    }
    const pamit = satu('.dlg-choices button.bye');
    if (pamit && baruDiklik()) pamit.click();
    return true;
  }

  function pilihQuest() {
    const lipat = semua('.quest-tracker .tq-fold, .quest-tracker .pt-fold')
      .find((b) => b.getAttribute('aria-expanded') === 'false');
    if (lipat) { lipat.click(); return; }
    let daftar = semua('.quest-tracker .tq-group.tq-' + mode + ' .tracked');
    let tawaran = semua('.quest-tracker .tq-offer.tq-' + mode);
    if (mode === 'main' && !daftar.length && !tawaran.length) {
      daftar = semua('.quest-tracker .tq-group.tq-hunt .tracked');
      tawaran = semua('.quest-tracker .tq-offer.tq-hunt');
    }
    daftar.concat(tawaran).forEach((el) => dikenal.add(judul(el)));
    lewati.forEach((sampai, n) => { if (Date.now() > sampai) lewati.delete(n); });
    const boleh = (el) => !lewati.has(judul(el));
    const aktif = daftar.filter(boleh);
    const target = aktif.find((el) => el.classList.contains('ready'))
      || aktif.find((el) => judul(el) === nama)
      || aktif[0] || tawaran.filter(boleh)[0];
    if (!target) { lapor('quest ' + mode + ' tidak ada di layar'); return; }

    const kini = Date.now();
    nama = judul(target);
    lapor(mode + ': ' + nama);
    const isi = mode + '|' + target.className + '|' + target.textContent;
    if (isi !== progres) { progres = isi; progresTerakhir = kini; }
    const siap = target.classList.contains('ready');
    const hitung = !siap && Array.from(target.querySelectorAll('.tq-obj:not(.done) span'))
      .some((s) => s.textContent.includes('/'));

    const kunci = mode + '|' + nama + '|' + siap;
    if (kunci !== tanda || (kini - progresTerakhir > 60000 && kini - klikTerakhir > 60000)) {
      tanda = kunci;
      if (autoDariBot) aturAuto(false);
      klikTerakhir = kini;
      target.click();
      return;
    }
    if (hitung && kini - progresTerakhir > 25000 && kini - klikTerakhir > 25000) aturAuto(true);
    if (kini - progresTerakhir > 480000 && aktif.length + tawaran.length > 1) {
      lewati.set(nama, kini + 900000);
      progresTerakhir = kini;
    }
  }

  // Auto hidup lagi: berlaku walau quest sedang mati
  let mati = 0;
  function hidupLagi() {
    const b = satu('[data-tut="respawn"]');
    if (!b) { mati = 0; return false; }
    if (!mati) mati = Date.now();
    lapor('karakter mati, kembali ke waypoint');
    if (Date.now() - mati > 4000 && !b.disabled) {
      mati = Date.now();
      aturAuto(false);
      tanda = ''; // quest diklik ulang supaya karakter jalan balik
      b.click();
    }
    return true;
  }

  function langkah() {
    if (hidupLagi() || !mode) return;
    if (cerita() || jendelaQuest() || obrolanNpc()) return;
    pilihQuest();
  }

  window.lhSetQuest = (baru) => {
    if (baru === mode) return;
    if (autoDariBot) aturAuto(false);
    mode = baru;
    nama = tanda = progres = dipilih = '';
    lewati.clear();
    lapor('');
  };
  window.lhBot = window.lhBot || {};
  window.lhBot.quest = window.lhSetQuest;
  setInterval(() => { try { langkah(); } catch (e) { lapor('error: ' + e.message); } }, 1500);
})();

// Auto Nambang (cari ore di map sendiri) dan Auto Mancing (harus dekat air)
(() => {
  if (window.lhSetKerja) return;
  let mode = '', klik = 0, aktif = 0;
  const satu = (q) => document.querySelector(q);
  const lapor = (t) => { window.__lhStatus = t; };

  function matikanAuto() {
    const b = satu('button[data-tut="auto"]');
    if (b && (b.classList.contains('on') || b.classList.contains('lit'))) b.click();
  }

  function mancing(kini) {
    const oto = satu('.lf-auto');
    if (oto && !oto.classList.contains('on')) { oto.click(); aktif = kini; return; }
    if (oto || satu('.lf-hint')) { aktif = kini; lapor('mancing: menunggu ikan'); return; }
    if (kini - klik > 5000) {
      klik = kini;
      ['keydown', 'keyup'].forEach((jenis) => window.dispatchEvent(
        new KeyboardEvent(jenis, { code: 'KeyF', key: 'f', bubbles: true })));
    }
    lapor(kini - aktif > 20000
      ? 'mancing: dekati air, cek pancing dan umpan'
      : 'mancing: melempar kail');
  }

  // Ambil dunia game dan daftar ore langsung dari file JS game yang sudah dimuat
  let modul = null, memuat = false, tujuan = null, mulaiMemuat = 0;
  const lewat = new Map();

  // Kumpulkan semua file JS game yang sudah dimuat, apa pun namanya
  let info = '';
  async function daftarFile() {
    const awal = performance.getEntriesByType('resource').map((r) => r.name)
      .concat(Array.from(document.querySelectorAll('link[rel="modulepreload"], script[src]'))
        .map((e) => e.href || e.src));
    const cocok = (u) => /\.js(\?.*)?$/.test(u) && !/worker/i.test(u)
      && /mendoka\.com|localhost/.test(new URL(u).hostname);
    const antre = Array.from(new Set(awal.filter((u) => u && cocok(u))));
    const hasil = new Map();
    for (let i = 0; i < antre.length && i < 120; i++) {
      try {
        const isi = await (await fetch(antre[i])).text();
        hasil.set(antre[i], isi);
        const pola = /(?:\bfrom\s*|\bimport\s*)["'`](\.{1,2}\/[^"'`$]+\.js)["'`]/g;
        let m;
        while ((m = pola.exec(isi))) {
          const u = new URL(m[1], antre[i]).href;
          if (!antre.includes(u) && cocok(u)) antre.push(u);
        }
      } catch (e) { /* file dilewati */ }
    }
    return hasil;
  }

  async function muatModul() {
    let dunia = [], urat = null, jenis = {}, dipakai = 0;
    const file = await daftarFile();
    for (const u of file.keys()) {
      let m;
      try { m = await import(u); } catch (e) { continue; }
      dipakai++;
      Object.values(m).forEach((v) => {
        if (v && typeof v.getState === 'function' && v.getState().inventory) window.__lhToko = v;
        if (typeof v === 'function') {
          const t = String(v);
          if (/^(\(\)=>[\w$]+|function [\w$]*\(\)\{return [\w$]+\})$/.test(t)) dunia.push(v);
          else if (/\.veins\?\?/.test(t)) urat = v;
          else if (/channelList:\[\]/.test(t)) window.__lhBukaCh = v;
        } else if (v && typeof v === 'object' && v['copper-vein']) jenis = v;
      });
    }
    info = 'file ' + file.size + '/' + dipakai + ', dunia ' + dunia.length + ', ore ' + (urat ? 1 : 0);
    if (dunia.length && urat) modul = { dunia, urat, jenis };
  }

  // Cadangan: tombol "ambil" pada gamepad tiruan menambang batu terdekat
  let pad = null, tekanSejak = 0;
  function tekanAmbil(kini) {
    if (!pad) {
      pad = { connected: true, index: 0, id: 'Xbox 360 Controller', mapping: 'standard',
        axes: [0, 0, 0, 0], timestamp: 0,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    }
    const atur = (on) => { pad.buttons[2] = { pressed: on, value: on ? 1 : 0 }; pad.timestamp = performance.now(); };
    if (kini - tekanSejak < 4000) return;
    tekanSejak = kini;
    atur(true);
    setTimeout(() => atur(false), 600);
  }

  function ambilDunia() {
    for (const f of modul.dunia) {
      const d = f();
      if (d && typeof d.mineAt === 'function' && d.views) return d;
    }
    return null;
  }

  const jarak = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const kunci = (p) => Math.round(p.x) + ',' + Math.round(p.y);
  const boleh = (k, kini) => !(lewat.get(k) > kini);

  function nambang(kini) {
    if (satu('.lm-strike, .lm-pips')) {
      aktif = kini;
      window.__lhGagal = 0; // ore berhasil diambil
      if (tujuan) tujuan.kena = kini;
      lapor('nambang: memukul batu');
      return;
    }
    if (!modul) {
      if (!memuat) {
        memuat = true;
        mulaiMemuat = mulaiMemuat || kini;
        muatModul().catch((e) => { info = e.message; })
          .then(() => { memuat = false; });
      }
      if (kini - mulaiMemuat > 8000) {
        tekanAmbil(kini);
        lapor('nambang: batu terdekat saja [' + (info || 'masih membaca') + ']');
      } else lapor('nambang: membaca data game');
      return;
    }
    const dunia = ambilDunia();
    const saya = dunia && dunia.views.get(dunia.selfId);
    if (!saya) { lapor('nambang: menunggu masuk dunia'); return; }
    if (satu('[data-tut="respawn"]')) return;
    const peta = dunia.map;
    const daftar = peta ? modul.urat(peta) : [];
    const jenisDi = (p) => {
      const u = daftar.find((d) => jarak(d, p) < 80);
      return u ? u.vein : '';
    };

    // Batu yang sedang didatangi: tunggu selama karakter masih jalan
    if (tujuan) {
      if (tujuan.kena) { lewat.set(tujuan.k, kini + 30000); tujuan = null; }
      // Sudah sampai di titik ore: lanjut pilih batunya
      else if (!tujuan.batu && !dunia.walking && jarak(saya.pos, tujuan.titik) < 180) tujuan = null;
      else {
        if (dunia.walking) tujuan.diam = kini;
        if (kini - tujuan.diam < 6000 && kini - tujuan.sejak < 90000) {
          lapor('nambang: jalan ke batu ' + tujuan.nama);
          return;
        }
        // Tidak bisa ditambang (pickaxe kurang, dipakai orang, atau terhalang)
        lewat.set(tujuan.k, kini + 120000);
        window.__lhGagal = (window.__lhGagal || 0) + 1;
        if (tujuan.batu && tujuan.jenis) {
          const g = 'gagal:' + tujuan.jenis;
          const n = (lewat.get(g) || 0) + 1;
          lewat.set(g, n);
          if (n >= 2) { lewat.set(tujuan.jenis, kini + 600000); lewat.set(g, 0); }
        }
        tujuan = null;
      }
    }

    // Ore termahal dulu (sesuai pickaxe). Setelah 3x gagal: yang terdekat saja
    const tier = (j) => (modul.jenis[j] && modul.jenis[j].pick) || 1;
    const maks = window.__lhTier ? window.__lhTier() : 9;
    const nilai = (j) => ((window.__lhGagal || 0) >= 3 ? 0 : tier(j));
    const kosong = (p) => !!window.__lhKosong && window.__lhKosong(dunia, p);
    const bisa = (p, j) => tier(j) <= maks && boleh(kunci(p), kini) && boleh(j, kini) && !kosong(p);
    const batu = Array.from(dunia.views.values())
      .filter((v) => v.kind === 6 && v.node && v.node.full.visible && bisa(v.pos, jenisDi(v.pos)))
      .sort((a, b) => nilai(jenisDi(b.pos)) - nilai(jenisDi(a.pos))
        || jarak(saya.pos, a.pos) - jarak(saya.pos, b.pos))[0];
    const titik = daftar.filter((p) => bisa(p, p.vein))
      .sort((a, b) => nilai(b.vein) - nilai(a.vein) || jarak(saya.pos, a) - jarak(saya.pos, b))[0];
    if (batu && (!titik || nilai(jenisDi(batu.pos)) >= nilai(titik.vein))) {
      const j = jenisDi(batu.pos);
      tujuan = { k: kunci(batu.pos), jenis: j, batu: true, sejak: kini, diam: kini,
        nama: (modul.jenis[j] && modul.jenis[j].name) || '' };
      dunia.mineAt(batu);
      return;
    }
    if (!titik) {
      lapor(daftar.length ? 'nambang: menunggu batu muncul lagi' + (window.__lhSisa ? window.__lhSisa(peta.id) : '')
        : 'nambang: map ini tidak ada ore, pindah map');
      return;
    }
    if (jarak(saya.pos, titik) < 180) {
      lewat.set(kunci(titik), kini + 60000); // sampai tapi batunya sedang kosong
      window.__lhGagal = (window.__lhGagal || 0) + 1;
      return;
    }
    tujuan = { titik, k: kunci(titik), jenis: titik.vein, batu: false, sejak: kini, diam: kini,
      nama: (modul.jenis[titik.vein] && modul.jenis[titik.vein].name) || '' };
    dunia.walkToPoint(titik.x + 60, titik.y + 20);
  }

  // Tulisan status di layar game supaya kelihatan bot sedang apa
  function papan() {
    let d = satu('.lh-papan');
    if (!mode) { if (d) d.remove(); return; }
    if (!d) {
      d = document.createElement('div');
      d.className = 'lh-papan';
      d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:30%;z-index:2147483647;'
        + 'padding:4px 10px;border-radius:8px;background:#000b;color:#ffd36b;font:12px sans-serif;'
        + 'white-space:nowrap;pointer-events:none';
      document.body.appendChild(d);
    }
    d.textContent = window.__lhStatus || '';
  }

  window.lhSetKerja = (baru) => {
    if (baru === mode) return;
    const oto = satu('.lf-auto.on');
    if (mode === 'mancing' && oto) oto.click();
    mode = baru;
    klik = 0;
    aktif = Date.now();
    tujuan = null;
    lewat.clear();
    lapor('');
    papan();
  };
  window.lhBot = window.lhBot || {};
  window.lhBot.kerja = window.lhSetKerja;
  setInterval(() => {
    if (!mode) return;
    try {
      matikanAuto();
      (mode === 'mancing' ? mancing : nambang)(Date.now());
    } catch (e) { lapor('error: ' + e.message); }
    papan();
  }, 1500);
})();

// Auto sambung ulang: koneksi putus, layar pilih karakter, dan AUTO setelah dimuat ulang
(() => {
  if (window.__lhSambung) return;
  window.__lhSambung = true;
  let putus = 0, klik = 0, pulihkan = true;
  const satu = (q) => document.querySelector(q);
  const lapor = (t) => { window.__lhStatus = t; };
  const simpanan = {
    baca: () => { try { return sessionStorage.getItem('lhAuto'); } catch (e) { return null; } },
    tulis: (v) => { try { sessionStorage.setItem('lhAuto', v); } catch (e) {} }
  };

  setInterval(() => {
    const kini = Date.now();
    const tirai = satu('.reconnect-veil');
    if (tirai) {
      if (!putus) { putus = klik = kini; }
      pulihkan = true;
      lapor('koneksi putus, menyambung ulang');
      const tombol = tirai.querySelector('.k2-btn.primary');
      if (tombol && !tombol.disabled && kini - klik > 15000) { klik = kini; tombol.click(); }
      // Selama masih mencoba (lentera bergoyang) jangan dimuat ulang: bisa sedang antre
      if (!tirai.querySelector('.k2-sway') && kini - putus > 90000) location.reload();
      return;
    }
    putus = 0;
    const masuk = Array.from(document.querySelectorAll('.cs-enter'))
      .find((b) => b.offsetParent !== null);
    if (masuk) {
      pulihkan = true;
      if (kini - klik > 10000) { klik = kini; lapor('masuk lagi ke dunia'); masuk.click(); }
      return;
    }
    const auto = satu('button[data-tut="auto"]');
    if (!auto || satu('[data-tut="respawn"]')) return;
    const nyala = auto.classList.contains('on') || auto.classList.contains('lit');
    if (pulihkan) {
      pulihkan = false;
      if (simpanan.baca() === '1' && !nyala) auto.click();
      return;
    }
    simpanan.tulis(nyala ? '1' : '0');
  }, 2000);
})();

// Jual Equipment Common di toko NPC (toko harus sudah dibuka sendiri)
(() => {
  if (window.lhJual) return;
  let sibuk = false;
  const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
  const semua = (q) => Array.from(document.querySelectorAll(q));

  function kabar(t) {
    window.__lhStatus = t;
    const d = document.createElement('div');
    d.className = 'lh-kabar';
    d.textContent = t;
    d.style.cssText = 'position:fixed;left:10%;right:10%;top:12%;z-index:2147483647;padding:12px;'
      + 'border-radius:10px;background:#000d;color:#fff;font:15px sans-serif;text-align:center;pointer-events:none';
    semua('.lh-kabar').forEach((x) => x.remove());
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 4000);
  }

  // Tab jual (ke-2) dan kategori Equipment (ke-3): dipilih lewat urutan, bukan bahasa
  async function pilih(q, ke) {
    const b = semua(q)[ke];
    if (!b || b.disabled) return false;
    b.click();
    await jeda(400);
    return b.classList.contains('on');
  }

  async function jual() {
    if (!document.querySelector('.lh-window.sh')) return kabar('Buka toko NPC dulu, lalu tekan Jual');
    if (!await pilih('.sh-tabs button', 1) || !await pilih('.sh-kinds button', 2)) {
      return kabar('Toko ini tidak bisa dipakai untuk jual');
    }
    let jumlah = 0;
    for (let i = 0; i < 200; i++) {
      // Lewati pancing, pickaxe, dan barang yang sudah di-upgrade (+1 dst)
      const barang = semua('.sh-goods button.sh-good.rarity-common').find((b) => {
        const ikon = b.querySelector('img');
        return !b.disabled && !b.classList.contains('full') && !b.dataset.lhSudah
          && !/(-rod|pickaxe)\.png/.test(ikon ? ikon.getAttribute('src') : '')
          && !/\+\d/.test(b.querySelector('span') ? b.querySelector('span').textContent : '');
      });
      if (!barang) break;
      barang.dataset.lhSudah = '1';
      barang.click();
      jumlah++;
      await jeda(200);
    }
    if (!jumlah) return kabar('Tidak ada equipment Common untuk dijual');
    const bayar = document.querySelector('[data-tut="shop-checkout"]');
    if (!bayar || bayar.disabled) return kabar('Gagal menjual, cek keranjang di toko');
    bayar.click();
    kabar(jumlah + ' equipment Common terjual');
  }

  window.lhJual = async () => {
    if (sibuk) return;
    sibuk = true;
    try { await jual(); } catch (e) { kabar('error: ' + e.message); }
    sibuk = false;
  };
  window.lhBot = window.lhBot || {};
  window.lhBot.jual = window.lhJual;
})();
