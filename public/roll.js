// Slot-machine style reveal for a drawn number. Shared by the admin and player pages.
// Cycles random numbers, slowing down, then settles on `final` with a "pop".
function rollNumber(el, final, done, ms = 1300) {
  if (el._rollTimer) clearTimeout(el._rollTimer);
  el.classList.remove('pop');
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = final; if (done) done(); return;
  }
  el.classList.add('rolling');
  const start = performance.now();
  (function tick() {
    const t = (performance.now() - start) / ms;
    if (t >= 1) {
      el._rollTimer = null;
      el.classList.remove('rolling');
      el.textContent = final;
      void el.offsetWidth; // restart the CSS animation
      el.classList.add('pop');
      if (done) done();
      return;
    }
    el.textContent = 1 + Math.floor(Math.random() * 90);
    el._rollTimer = setTimeout(tick, 50 + 250 * t * t); // starts fast, slows down
  })();
}
