/* ============================================================
   PromptForge — Custom cursor + ambient particles
   White dot tracks the pointer instantly; a ring chases it
   with eased lag. Elements float on hover and wobble on click.
   ============================================================ */

(() => {
  const dot = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  if (!dot || !ring) return;

  // Disable on touch devices
  if (window.matchMedia('(hover: none)').matches) return;

  let mx = window.innerWidth / 2, my = window.innerHeight / 2;
  let rx = mx, ry = my;

  window.addEventListener('mousemove', (e) => {
    mx = e.clientX; my = e.clientY;
    dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`;
  }, { passive: true });

  // Ring trails behind with a springy ease
  (function follow() {
    rx += (mx - rx) * 0.16;
    ry += (my - ry) * 0.16;
    ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
    requestAnimationFrame(follow);
  })();

  window.addEventListener('mousedown', () => ring.classList.add('is-down'));
  window.addEventListener('mouseup', () => ring.classList.remove('is-down'));

  /* ---------- Hover: float + ring grow ---------- */
  const HOVER_SEL = 'button, a, input, textarea, .hoverable, label, .quiz-opt, .lesson-card, .practice-card, .quiz-card';
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest(HOVER_SEL);
    if (!t) return;
    ring.classList.add('is-hover');
    t.classList.add('floating');
    if (window.gsap) {
      gsap.to(t, { y: -8, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
    }
  });
  document.addEventListener('mouseout', (e) => {
    const t = e.target.closest(HOVER_SEL);
    if (!t) return;
    ring.classList.remove('is-hover');
    t.classList.remove('floating');
    if (window.gsap) {
      gsap.to(t, { y: 0, duration: 0.5, ease: 'power3.out', overwrite: 'auto' });
    }
  });

  /* ---------- Click: wobble ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest(HOVER_SEL);
    if (!t || !window.gsap) return;
    gsap.fromTo(t,
      { rotation: 0, scale: 1 },
      {
        keyframes: [
          { rotation: -3, scale: 0.96, duration: 0.09 },
          { rotation: 3, scale: 1.02, duration: 0.11 },
          { rotation: -2, scale: 0.99, duration: 0.1 },
          { rotation: 1.5, scale: 1.01, duration: 0.1 },
          { rotation: 0, scale: 1, duration: 0.14 }
        ],
        ease: 'power1.inOut', overwrite: 'auto'
      });
  });

  /* ---------- Ambient particle field ---------- */
  const canvas = document.getElementById('particle-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, particles = [];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const COUNT = Math.min(70, Math.floor(window.innerWidth / 22));
  const PALETTE = ['rgba(139,92,246,', 'rgba(34,211,238,', 'rgba(244,114,208,'];

  for (let i = 0; i < COUNT; i++) {
    particles.push({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 2 + 0.6,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      a: Math.random() * 0.5 + 0.12,
      c: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      tw: Math.random() * Math.PI * 2
    });
  }

  let pmx = -999, pmy = -999;
  window.addEventListener('mousemove', (e) => { pmx = e.clientX; pmy = e.clientY; }, { passive: true });

  (function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const p of particles) {
      // gentle drift + slight attraction glow near cursor
      const dx = pmx - p.x, dy = pmy - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 160 && dist > 0.1) {
        p.vx += (dx / dist) * 0.012;
        p.vy += (dy / dist) * 0.012;
      }
      p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx; p.y += p.vy;
      p.tw += 0.02;

      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;

      const alpha = p.a * (0.6 + 0.4 * Math.sin(p.tw));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.c + alpha + ')';
      ctx.fill();
    }
    requestAnimationFrame(draw);
  })();
})();
