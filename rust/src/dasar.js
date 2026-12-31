// Fungsi dasar di dalam halaman game (fps, AUTO, hemat)
(function () {
  window.lhBot = {
    fps(fps) {
      window.__lhFps = fps;
      if (window.__lhPasang) return;
      window.__lhPasang = true;
      const asli = window.requestAnimationFrame.bind(window);
      const batal = window.cancelAnimationFrame.bind(window);
      const peta = new Map();
      let nomor = 0, slot = 0, jadwal = 0;
      window.requestAnimationFrame = (cb) => {
        if (!window.__lhFps) return asli(cb);
        const id = 1000000000 + (++nomor);
        const jeda = 1000 / window.__lhFps;
        const kini = performance.now();
        if (jadwal <= kini) { slot = Math.max(slot + jeda, kini); jadwal = slot; }
        peta.set(id, setTimeout(() => {
          peta.set(id, asli((t) => { peta.delete(id); cb(t); }));
        }, Math.max(0, jadwal - kini)));
        return id;
      };
      window.cancelAnimationFrame = (id) => {
        if (!peta.has(id)) return batal(id);
        const h = peta.get(id);
        clearTimeout(h); batal(h); peta.delete(id);
      };
    },
    auto(nyala) {
      const b = document.querySelector('button[data-tut="auto"]');
      if (!b) return false;
      const on = b.classList.contains('on') || b.classList.contains('lit');
      if (on !== nyala) b.click();
      return true;
    },
    hemat(nyala) {
      const aktif = !!document.querySelector('.psv:not(.leaving)');
      if (aktif === nyala) return true;
      if (nyala) {
        const b = document.querySelector('[data-tut="sc-saver"], button.pt-saver, [aria-label="Power Saver"]');
        if (b) b.click();
        return !!b;
      }
      const tekan = (jenis) => window.dispatchEvent(
        new KeyboardEvent(jenis, { code: 'Space', key: ' ', bubbles: true }));
      tekan('keydown');
      setTimeout(() => tekan('keyup'), 3000);
      return true;
    }
  };
})();
