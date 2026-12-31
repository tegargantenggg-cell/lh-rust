// Dipasang sebelum game mulai: resolusi rendah, tanpa anti-aliasing dan efek
if (location.hostname === 'lanternhearth.mendoka.com') (() => {
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 0.8 });
  const g = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, o) {
    if (String(t).startsWith('webgl')) o = Object.assign({}, o, { antialias: false, powerPreference: 'low-power' });
    return g.call(this, t, o);
  };
  const c = () => {
    const s = document.createElement('style');
    s.textContent = '*,*::before,*::after{animation-duration:.001s!important;animation-iteration-count:1!important;'
      + 'transition:none!important;backdrop-filter:none!important;box-shadow:none!important;text-shadow:none!important}';
    document.documentElement.appendChild(s);
  };
  if (document.documentElement) c(); else addEventListener('DOMContentLoaded', c);
})();
