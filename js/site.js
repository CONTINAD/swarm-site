(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  gsap.registerPlugin(ScrollTrigger);

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!RM && window.Lenis) {
    lenis = new Lenis({ lerp: 0.11 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const el = $(id); if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { offset: -20, duration: 1.3 }) : el.scrollIntoView({ behavior: 'smooth' });
  }));

  /* ---------- hero swarm ---------- */
  const stage = $('#stage'), wordWrap = $('.word-wrap'), svg = $('#strings');
  const front = $('#bees');
  const back = document.createElement('div'); back.className = 'bees'; back.setAttribute('aria-hidden', 'true');
  stage.insertBefore(back, wordWrap);

  const mobile = innerWidth < 700;
  const NC = mobile ? 5 : 8;      // carriers holding the word
  const NF = mobile ? 7 : 14;     // free flyers
  const srcs = ['assets/bee-a.webp', 'assets/bee-b.webp'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0, wr = null;

  function measure() {
    const s = stage.getBoundingClientRect();
    W = s.width; H = s.height;
    const prev = wordWrap.style.transform;
    wordWrap.style.transform = 'translate(-50%,-50%)';
    const r = wordWrap.getBoundingClientRect();
    wordWrap.style.transform = prev;
    wr = { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  }

  function makeBee(parent, size, far) {
    const el = document.createElement('div');
    el.className = 'bee' + (far ? ' far' : '');
    el.style.width = size + 'px';
    const img = new Image(); img.src = srcs[Math.random() < .5 ? 0 : 1]; img.alt = '';
    el.appendChild(img); parent.appendChild(el);
    return el;
  }

  const bees = [];
  measure();
  const bs = mobile ? .62 : 1;
  for (let i = 0; i < NC; i++) {
    const f = NC === 1 ? .5 : .06 + (i / (NC - 1)) * .88;
    const size = rnd(62, 84) * bs;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    svg.appendChild(line);
    bees.push({ type: 'c', f, lift: rnd(46, 92) * bs, size, ph: rnd(0, 6.28), el: makeBee(front, size, false), line, x: 0, y: 0, flip: f < .5 ? 1 : -1, ox: 0, oy: 0 });
  }
  for (let i = 0; i < NF; i++) {
    const d = rnd(.3, 1);
    const far = d < .55;
    const size = (34 + d * 70) * bs;
    bees.push({
      type: 'f', d, size, far,
      ...(() => { const cy = mobile ? rnd(.1, .36) : rnd(.1, .7); const cx = cy > .4 ? (Math.random() < .5 ? rnd(.04, .16) : rnd(.84, .96)) : rnd(.06, .94); return { cx, cy }; })(), ax: rnd(.03, .1), ay: rnd(.02, .06),
      wx: rnd(.12, .32) * (Math.random() < .5 ? 1 : -1), wy: rnd(.3, .7), px: rnd(0, 6.28), py: rnd(0, 6.28), ph: rnd(0, 6.28),
      el: makeBee(back, size, far), x: 0, y: 0, lx: 0, flip: 1, ox: 0, oy: 0
    });
  }

  // intro: everyone flies in from the edges
  bees.forEach(b => {
    const side = Math.random();
    b.sx = side < .5 ? rnd(-.25, -.1) * W : rnd(1.1, 1.25) * W;
    b.sy = rnd(-.2, .9) * H;
  });

  let mx = -9999, my = -9999;
  stage.parentElement.addEventListener('pointermove', e => {
    const s = stage.getBoundingClientRect(); mx = e.clientX - s.left; my = e.clientY - s.top;
  });
  stage.parentElement.addEventListener('pointerleave', () => { mx = my = -9999; });

  const t0 = performance.now();
  let heroOn = true;
  const easeOut = x => 1 - Math.pow(1 - x, 3);

  function frame(now) {
    const t = (now - t0) / 1000;
    const intro = RM ? 1 : easeOut(Math.min(1, t / 1.8));
    const wy = RM ? 0 : Math.sin(t * 1.1) * 8;
    const wrot = RM ? 0 : Math.sin(t * .7) * 1.1;
    const wscale = RM ? 1 : .55 + .45 * easeOut(Math.min(1, Math.max(0, (t - .15) / 1.1)));
    wordWrap.style.transform = `translate(-50%,-50%) translateY(${wy}px) rotate(${wrot}deg) scale(${wscale})`;

    const cxw = wr.x + wr.w / 2, cyw = wr.y + wr.h / 2;
    const rad = wrot * Math.PI / 180, cr = Math.cos(rad), sr = Math.sin(rad);

    for (const b of bees) {
      let tx, ty, tilt = 0;
      if (b.type === 'c') {
        // anchor on the top of the letters, rotated with the word
        const axl = (b.f - .5) * wr.w * wscale, ayl = (-.5 + .2) * wr.h * wscale;
        const ax = cxw + axl * cr - ayl * sr, ay = cyw + wy + axl * sr + ayl * cr;
        tx = ax + Math.sin(t * 1.7 + b.ph) * 6;
        ty = ay - b.lift - Math.abs(Math.sin(t * 2.3 + b.ph)) * 7;
        b.anchor = [ax, ay];
        tilt = Math.sin(t * 2 + b.ph) * 5;
      } else {
        tx = (b.cx + b.ax * Math.sin(t * b.wx + b.px)) * W;
        ty = (b.cy + b.ay * Math.sin(t * b.wy + b.py)) * H;
        const vx = tx - b.lx; b.lx = tx;
        if (Math.abs(vx) > .05) b.flip = vx > 0 ? -1 : 1;
        tilt = Math.max(-14, Math.min(14, vx * 6));
      }
      // shy of the cursor
      const dx = tx - mx, dy = ty - my, dd = Math.hypot(dx, dy);
      const R = 150;
      const push = dd < R ? (1 - dd / R) * 70 : 0;
      b.ox += ((dd ? dx / dd : 0) * push - b.ox) * .08;
      b.oy += ((dd ? dy / dd : 0) * push - b.oy) * .08;
      tx += b.ox; ty += b.oy;

      const x = b.sx + (tx - b.sx) * intro, y = b.sy + (ty - b.sy) * intro;
      b.x = x; b.y = y;
      const buzz = RM ? 0 : Math.sin(t * 31 + b.ph) * 1.6;
      b.el.style.transform = `translate(${x - b.size / 2}px,${y - b.size / 2}px) rotate(${tilt + buzz}deg) scaleX(${b.flip})`;
      if (b.line) {
        const show = intro > .96 ? 1 : 0;
        b.line.setAttribute('x1', x); b.line.setAttribute('y1', y + b.size * .32);
        b.line.setAttribute('x2', b.anchor[0]); b.line.setAttribute('y2', b.anchor[1]);
        b.line.style.opacity = show;
      }
    }
    if (heroOn && !RM) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (!RM) {
    new IntersectionObserver(([e]) => {
      const was = heroOn; heroOn = e.isIntersecting;
      if (heroOn && !was) requestAnimationFrame(frame);
    }).observe($('.hero'));
  }
  addEventListener('resize', () => { measure(); if (RM) requestAnimationFrame(frame); });

  /* ---------- hero entrance + scroll ---------- */
  if (!RM) {
    gsap.from('.hero-copy > *', { y: 26, autoAlpha: 0, duration: .9, ease: 'power3.out', stagger: .1, delay: 1.0 });
    gsap.from('.cb', { y: 120, duration: 1.6, ease: 'power3.out', stagger: .06 });
    gsap.from('.nav', { y: -30, autoAlpha: 0, duration: .8, ease: 'power3.out', delay: .4 });

    const tl = gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    tl.to('.hero-stage', { yPercent: -18, ease: 'none' }, 0)
      .to('.hero-copy', { yPercent: -60, autoAlpha: 0, ease: 'none' }, 0)
      .to('.sky img', { scale: 1.08, ease: 'none' }, 0)
      .to('.cb1,.cb4', { y: -140, ease: 'none' }, 0)
      .to('.cb2,.cb5', { y: -90, ease: 'none' }, 0)
      .to('.cb3', { y: -180, ease: 'none' }, 0);

    // steps: art floats up, then bobs
    $$('.step').forEach((s, i) => {
      gsap.from(s, { y: 70, autoAlpha: 0, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: '.steps', start: 'top 80%' }, delay: i * .12 });
      gsap.to($('.step-art img', s), { y: -12, duration: 2.4 + i * .3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    });
  }

  /* ---------- counters ---------- */
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const counted = new WeakSet();
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting || counted.has(e.target)) return;
    counted.add(e.target);
    const end = +e.target.dataset.count, o = { v: 0 };
    if (RM) { e.target.textContent = fmt(end); return; }
    gsap.to(o, { v: end, duration: 1.8, ease: 'power3.out', onUpdate: () => e.target.textContent = fmt(o.v) });
  }), { threshold: .5 });
  $$('[data-count]').forEach(el => io.observe(el));

  // meter bar
  const fill = $('#barFill'), barBee = $('.bar-bee');
  ScrollTrigger.create({
    trigger: '.meter', start: 'top 75%', once: true,
    onEnter: () => {
      const p = { v: 0 };
      gsap.to(p, { v: 64, duration: RM ? 0 : 2.2, ease: 'power3.out', onUpdate: () => {
        fill.style.width = p.v + '%'; barBee.style.left = p.v + '%';
      } });
    }
  });

  /* ---------- live feed (simulated) ---------- */
  const swarms = ['#014', '#022', '#031', '#007', '#040', '#019', '#045'];
  const builds = [
    'shipped a pump.fun holder heatmap',
    'shipped a meme generator for $SWARM',
    'shipped a wallet PnL card maker',
    'shipped a Solana fee tracker',
    'shipped a tiny browser game',
    'shipped a bonding-curve calculator',
    'shipped an X reply bot for launches',
    'shipped a coin logo cutout tool',
    'shipped a migration alert bot',
    'shipped a GPU receipt explorer'
  ];
  const feed = $('#feed');
  let fi = 0;
  function feedItem(when) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="who">swarm ${swarms[fi % swarms.length]}</span><span class="what"></span><span class="when">${when}</span>`;
    li.querySelector('.what').textContent = builds[fi % builds.length];
    fi++;
    return li;
  }
  ['2m ago', '9m ago', '17m ago', '31m ago', '48m ago'].forEach(w => feed.appendChild(feedItem(w)));
  if (!RM) setInterval(() => {
    if (document.hidden) return;
    $$('.when', feed).forEach(w => { if (w.textContent === 'just now') w.textContent = '1m ago'; });
    const li = feedItem('just now');
    feed.prepend(li);
    gsap.from(li, { height: 0, autoAlpha: 0, duration: .5, ease: 'power2.out' });
    if (feed.children.length > 5) feed.lastElementChild.remove();
    const h = $('#hrsToday'); h.textContent = (parseFloat(h.textContent) + .5).toFixed(1);
  }, 4200);

  /* ---------- launch your swarm ---------- */
  const nameIn = $('#swName'), cName = $('#cName'), cTicker = $('#cTicker'), cJob = $('#cJob'), cSize = $('#cSize');
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  function upd() {
    const raw = nameIn.value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '') || 'yourswarm';
    cName.textContent = raw;
    cTicker.textContent = '$' + raw.replace(/\s+/g, '').toUpperCase().slice(0, 10);
    cSize.textContent = (24 + hash(raw) % 96) + ' agents';
  }
  nameIn.addEventListener('input', upd); upd();
  $$('.chip').forEach(c => c.addEventListener('click', () => {
    $$('.chip').forEach(x => x.classList.toggle('on', x === c));
    cJob.textContent = c.dataset.job;
    if (!RM) gsap.fromTo('#swcard', { scale: .97 }, { scale: 1, duration: .5, ease: 'back.out(3)' });
  }));
  const lb = $('#launchBtn');
  const syncLaunch = () => { const n = nameIn.value.trim(); const j = ($$('.chip.on')[0] || {}).dataset; lb.href = 'launch.html?name=' + encodeURIComponent(n) + (j && j.jobkey ? '&job=' + j.jobkey : ''); };
  nameIn.addEventListener('input', syncLaunch); $$('.chip').forEach(c => c.addEventListener('click', syncLaunch)); syncLaunch();
  const card = $('#swcard');
  if (!RM && matchMedia('(hover:hover)').matches) {
    card.parentElement.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      card.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
    });
    card.parentElement.addEventListener('pointerleave', () => { card.style.transform = ''; });
  }

  /* ---------- built: load the example app only when it scrolls near, swap on tab ---------- */
  (() => {
    const frame = document.getElementById('bframe'); if (!frame) return;
    const NAMES = { tap: 'Tap Swarm', pulse: 'Price Pulse', bag: 'Bag Card', board: 'Hive Board', curve: 'Curve Lab' };
    let cur = 'tap', loaded = false;
    const show = k => { cur = k; frame.src = 'examples/' + k + '.html'; document.getElementById('bUrl').textContent = NAMES[k] + ' · built by a swarm'; document.getElementById('bFull').href = 'app.html?ex=' + k; };
    new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting) && !loaded) { loaded = true; show(cur); io.disconnect(); } }, { rootMargin: '400px' }).observe(frame);
    document.querySelector('.built-tabs').addEventListener('click', e => {
      const b = e.target.closest('.bt'); if (!b || b.dataset.k === cur && loaded) return;
      document.querySelectorAll('.bt').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
      loaded = true; show(b.dataset.k);
    });
  })();
})();
