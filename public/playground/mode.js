// Notebook (day) / terminal (night) slider. Loaded in <head> so the right view paints first.
// The choice is remembered per browser; with none saved, it follows the system setting.
//
// html[data-mode]     the view we are on: 'day' or 'night'
// html[data-sliding]  present while both views show, with the terminal clipped at the glass edge
// 'pgpreview'         fired when a slide starts, so both views can fill themselves in
// 'pgmode'            fired when a slide ends, with the view it ended on
(() => {
  const KEY = 'pg-mode';
  const TRAVEL = 42, WIDTH = 96; // the slider's thumb travel and track width, as in night.css
  const root = document.documentElement;
  const saved = (() => { try { return localStorage.getItem(KEY); } catch (e) { return null; } })();
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const COLORS = { day: '#ECE6D8', night: '#0E1B2C' };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  let sw, thumb, lens, seam, nightView; // set once the page is parsed
  let p = 0, v = 0, goal = 0, held = false, raf = 0, drag = null, moved = false;

  const paint = (mode) => {
    root.dataset.mode = mode;
    goal = p = mode === 'night' ? 1 : 0;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = COLORS[mode];
    if (sw) sw.setAttribute('aria-checked', String(mode === 'night'));
  };

  const draw = () => {
    const at = clamp(p, 0, 1);
    const speed = clamp(Math.abs(v) * 0.05, 0, 0.16), lift = held ? 0.09 : 0;
    nightView.style.clipPath = `inset(0 ${(100 - at * 100).toFixed(2)}% 0 0)`;
    seam.style.left = `${(at * 100).toFixed(2)}%`;
    seam.style.opacity = clamp(Math.min(at, 1 - at) * 14, 0, 1).toFixed(2);
    thumb.style.transform = `translateX(${(clamp(p, -0.04, 1.04) * TRAVEL).toFixed(2)}px) scale(${(1 + lift + speed).toFixed(3)}, ${(1 + lift - speed * 0.6).toFixed(3)})`;
    lens.style.transform = `translate(${(23 - 1.12 * (27 + TRAVEL * at)).toFixed(2)}px, -6.64px) scale(1.12)`;
    // the thumb takes the terminal's colours once the glass edge has passed it
    const box = sw.getBoundingClientRect();
    const over = at * window.innerWidth > box.left + 27 + TRAVEL * at;
    sw.classList.toggle('over-night', over);
  };

  const begin = () => {
    if ('sliding' in root.dataset) return;
    root.dataset.sliding = '';
    draw();
    document.dispatchEvent(new CustomEvent('pgpreview'));
  };
  const finish = (mode, remember) => {
    cancelAnimationFrame(raf);
    raf = 0; v = 0; held = false;
    paint(mode);
    delete root.dataset.sliding;
    if (sw) {
      [nightView, seam, thumb, lens].forEach((el) => el.removeAttribute('style'));
      sw.classList.remove('over-night');
    }
    if (remember) { try { localStorage.setItem(KEY, mode); } catch (e) {} }
    document.dispatchEvent(new CustomEvent('pgmode', { detail: mode }));
  };

  const settle = (mode, v0) => {
    cancelAnimationFrame(raf);
    goal = mode === 'night' ? 1 : 0;
    held = false;
    if (!sw || still.matches) return finish(mode, true);
    begin();
    v = v0 || 0;
    let last = performance.now();
    const step = (now) => {
      const dt = clamp((now - last) / 1000, 0, 0.032);
      last = now;
      for (let i = 0; i < 4; i++) { v += (-130 * (p - goal) - 19 * v) * dt / 4; p += v * dt / 4; }
      if (Math.abs(p - goal) < 0.002 && Math.abs(v) < 0.02) return finish(mode, true);
      draw();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  const set = (mode) => { if (mode !== (goal ? 'night' : 'day')) settle(mode); };

  paint(saved === 'day' || saved === 'night' ? saved : (system.matches ? 'night' : 'day'));
  system.addEventListener('change', (e) => {
    let stored = null;
    try { stored = localStorage.getItem(KEY); } catch (err) {}
    if (!stored && !drag && !raf) finish(e.matches ? 'night' : 'day', false);
  });

  document.addEventListener('DOMContentLoaded', () => {
    sw = document.getElementById('mode-switch');
    thumb = sw.querySelector('.thumb'); lens = sw.querySelector('.lens');
    seam = document.getElementById('seam'); nightView = document.getElementById('night');
    paint(root.dataset.mode);

    sw.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      cancelAnimationFrame(raf);
      raf = 0; v = 0; held = true; moved = false;
      sw.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, p: clamp(p, 0, 1), travel: TRAVEL * sw.getBoundingClientRect().width / WIDTH, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
      begin();
      draw();
    });
    sw.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      drag.v = clamp((e.clientX - drag.lastX) / drag.travel / (Math.max(1, e.timeStamp - drag.lastT) / 1000), -6, 6);
      drag.lastX = e.clientX; drag.lastT = e.timeStamp;
      p = clamp(drag.p + dx / drag.travel, 0, 1);
      draw();
    });
    const release = (e) => {
      if (!drag) return;
      const d = drag, cancelled = e.type === 'pointercancel';
      drag = null;
      if (moved || cancelled) {
        const flick = cancelled || e.timeStamp - d.lastT > 80 ? 0 : d.v;
        settle(p + flick * 0.12 >= 0.5 ? 'night' : 'day', flick);
      } // a plain press is left to the click below
    };
    sw.addEventListener('pointerup', release);
    sw.addEventListener('pointercancel', release);
    sw.addEventListener('click', () => { // also Enter and Space
      if (moved) { moved = false; return; }
      settle(goal ? 'day' : 'night');
    });
    sw.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); set('night'); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); set('day'); }
    });
  });

  window.pgMode = { get: () => root.dataset.mode, set };
})();
