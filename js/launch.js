(() => {
  UI.nav('launch');
  const $ = s => document.querySelector(s);
  const J = SW.JOBS;
  const st = { image: '', job: 'apps', tickerEdited: false };

  /* ---------- jobs ---------- */
  const jp = $('#jobpick');
  jp.innerHTML = Object.values(J).map(j => `
    <button type="button" class="jp${j.key === st.job ? ' on' : ''}" role="radio" aria-checked="${j.key === st.job}" data-job="${j.key}">
      <i class="tick" aria-hidden="true">&#10003;</i>
      <img src="${j.art}" alt="">
      <b>${j.label}</b>
      <span>${j.pitch}</span>
    </button>`).join('');
  jp.addEventListener('click', e => {
    const b = e.target.closest('.jp'); if (!b) return;
    st.job = b.dataset.job;
    jp.querySelectorAll('.jp').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
    sugg(); render();
  });
  const MISSIONS = {
    apps: ['Ship one free tool for the trenches every day', 'Build a game holders can play in a tweet', 'Make the best wallet tracker on Solana'],
    memes: ['One meme for every green candle', 'Turn every holder reply into a meme', 'Run the funniest meme account on X'],
    research: ['A plain report on every coin that migrates', 'Flag bundled launches before people ape', 'Daily recap of what is running'],
    socials: ['Run the friendliest coin account on X', 'Reply to every holder within a minute', 'Post a daily build update thread']
  };
  function sugg() {
    $('#sugg').innerHTML = MISSIONS[st.job].map(m => `<button type="button">${m}</button>`).join('');
    $('#mission').placeholder = MISSIONS[st.job][0] + '.';
  }
  $('#sugg').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') { $('#mission').value = e.target.textContent + '.'; render(); } });
  sugg();

  /* ---------- image ---------- */
  const drop = $('#drop'), fileIn = $('#img');
  function readImage(file) {
    if (!file || !/^image\//.test(file.type)) return UI.toast('That file is not an image');
    if (file.size > 8 * 1024 * 1024) return UI.toast('Image is over 8 MB, try a smaller one');
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const S = 360, c = document.createElement('canvas'); c.width = c.height = S;
      const g = c.getContext('2d');
      const k = Math.max(S / im.width, S / im.height), w = im.width * k, h = im.height * k;
      g.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
      st.image = c.toDataURL('image/webp', .86);
      if (st.image.length < 100) st.image = c.toDataURL('image/png');
      URL.revokeObjectURL(url);
      $('#dropImg').innerHTML = `<img src="${st.image}" alt="Your coin image">`;
      $('#dropT').textContent = 'Looks good';
      $('#dropS').textContent = file.name + ' · click to change';
      render();
    };
    im.onerror = () => UI.toast('Could not read that image');
    im.src = url;
  }
  fileIn.addEventListener('change', () => readImage(fileIn.files[0]));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => readImage(e.dataTransfer.files[0]));

  /* ---------- fields ---------- */
  const name = $('#name'), ticker = $('#ticker');
  name.addEventListener('input', () => { if (!st.tickerEdited) ticker.value = SW.tickerOf(name.value); render(); });
  ticker.addEventListener('input', () => { st.tickerEdited = !!ticker.value; ticker.value = SW.tickerOf(ticker.value); render(); });
  ['desc', 'mission', 'tweet', 'x', 'tg', 'web'].forEach(id => $('#' + id).addEventListener('input', render));
  ['tweet', 'x', 'tg', 'web'].forEach(id => $('#' + id).addEventListener('blur', () => validate(false)));

  const pre = new URLSearchParams(location.search);
  if (pre.get('name')) { name.value = pre.get('name').slice(0, 20); ticker.value = SW.tickerOf(name.value); }
  if (pre.get('job') && J[pre.get('job')]) { st.job = pre.get('job'); jp.querySelectorAll('.jp').forEach(x => { const on = x.dataset.job === st.job; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); sugg(); }
  const split = $('#split');
  split.addEventListener('input', render);

  /* ---------- parsing links ---------- */
  function parseTweet(v) {
    v = v.trim(); if (!v) return { ok: true, url: '' };
    const m = v.match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})/i);
    return m ? { ok: true, url: `https://x.com/${m[1]}/status/${m[2]}`, user: m[1], id: m[2] } : { ok: false };
  }
  function parseX(v) {
    v = v.trim(); if (!v) return { ok: true, url: '' };
    let m = v.match(/^@?([A-Za-z0-9_]{1,15})$/);
    if (m) return { ok: true, url: 'https://x.com/' + m[1] };
    m = v.match(/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?$/i);
    return m ? { ok: true, url: 'https://x.com/' + m[1] } : { ok: false };
  }
  function parseTg(v) {
    v = v.trim(); if (!v) return { ok: true, url: '' };
    const m = v.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_+]{3,64})\/?$/i);
    return m ? { ok: true, url: 'https://t.me/' + m[1] } : { ok: false };
  }
  function parseWeb(v) {
    v = v.trim(); if (!v) return { ok: true, url: '' };
    const u = UI.safeUrl(/^https?:\/\//i.test(v) ? v : 'https://' + v);
    return u && /\.[a-z]{2,}/i.test(new URL(u).hostname) ? { ok: true, url: u } : { ok: false };
  }

  function setErr(id, msg) {
    const e = $('#e-' + id), inp = $('#' + id);
    if (e) e.textContent = msg || '';
    if (inp) inp.classList.toggle('bad', !!msg);
  }

  function collect() {
    return {
      name: name.value.trim().toLowerCase().replace(/\s+/g, ' '),
      ticker: SW.tickerOf(ticker.value),
      desc: $('#desc').value.trim(),
      mission: $('#mission').value.trim() || $('#mission').placeholder,
      tweet: parseTweet($('#tweet').value), x: parseX($('#x').value), tg: parseTg($('#tg').value), web: parseWeb($('#web').value),
      gpuPct: +split.value
    };
  }

  function validate(strict) {
    const d = collect(); let ok = true;
    if (strict || name.value) {
      if (d.name.length < 2) { setErr('name', 'At least 2 characters'); ok = false; }
      else if (!SW.slugify(d.name)) { setErr('name', 'Use letters or numbers'); ok = false; }
      else setErr('name');
    }
    if (strict || ticker.value) {
      if (d.ticker.length < 2) { setErr('ticker', '2 to 10 letters or numbers'); ok = false; } else setErr('ticker');
    }
    setErr('tweet', d.tweet.ok ? '' : 'Paste a tweet link like x.com/you/status/123...'); ok = ok && d.tweet.ok;
    setErr('x', d.x.ok ? '' : 'Use @handle or an x.com profile link'); ok = ok && d.x.ok;
    setErr('tg', d.tg.ok ? '' : 'Use a t.me link'); ok = ok && d.tg.ok;
    setErr('web', d.web.ok ? '' : 'That does not look like a website'); ok = ok && d.web.ok;
    return { ok, d };
  }

  /* ---------- live preview ---------- */
  function render() {
    const d = collect();
    const job = J[st.job];
    $('#pSky').innerHTML = (st.image ? `<img class="pfp" src="${st.image}" alt="">` : `<img class="job" src="${job.art}" alt="">`) +
      `<img class="bee-float" src="assets/bee-b.webp" alt="" style="left:10%;top:16%">`;
    $('#pT').textContent = '$' + (d.ticker || 'TICKER');
    $('#pN').textContent = d.name || 'your swarm';
    $('#pD').textContent = d.desc || job.label + '. ' + (d.mission || '');
    $('#pL').innerHTML = UI.linksHTML({ x: d.x.url, tg: d.tg.url, web: d.web.url });
    $('#pA').textContent = (24 + SW.hash(d.name || 'x') % 40) + ' agents';
    $('#pG').textContent = d.gpuPct + '% of fees';
    $('#gpuBar').style.width = d.gpuPct + '%';
    $('#gpuBar').textContent = d.gpuPct + '% GPUs';
    $('#youBar').textContent = 100 - d.gpuPct ? (100 - d.gpuPct) + '% you' : '';
    const hrs = Math.round(50000 * .003 * d.gpuPct / 100 / 2);
    $('#splitNote').textContent = `Rough guide: at $50K daily volume, 0.3% fees and $2 per GPU hour, that's about ${hrs} GPU hours a day.`;

    // tweet chip
    const tc = $('#tweetChip');
    if (d.tweet.ok && d.tweet.url) tc.innerHTML = `<div class="tweet-chip">${UI.I.x}<span>Tweet by @${SW.esc(d.tweet.user)} attached. It will show on your swarm page.</span></div>`;
    else tc.innerHTML = '';

    const done = { img: !!st.image, name: d.name.length >= 2 && d.ticker.length >= 2, job: !!st.job, links: !!(d.tweet.url || d.x.url || d.tg.url || d.web.url) };
    document.querySelectorAll('#check li').forEach(li => li.classList.toggle('done', done[li.dataset.k]));
  }
  render();

  /* ---------- launch ---------- */
  $('#lx').addEventListener('submit', e => {
    e.preventDefault();
    const { ok, d } = validate(true);
    if (!ok) {
      const bad = document.querySelector('.bad');
      if (bad) { bad.scrollIntoView({ behavior: 'smooth', block: 'center' }); bad.focus({ preventScroll: true }); }
      return UI.toast('Fix the highlighted fields first');
    }
    let slug = SW.slugify(d.name), n = 2;
    while (SW.get(slug)) slug = SW.slugify(d.name).slice(0, 13) + n++;
    const s = {
      slug, name: d.name, ticker: d.ticker, job: st.job, desc: d.desc, mission: d.mission,
      image: st.image, tweet: d.tweet.url, x: d.x.url, tg: d.tg.url, web: d.web.url, gpuPct: d.gpuPct,
      agents: 24 + SW.hash(d.name) % 40, gpu: 0, builds: 0, holders: 1, mcap: 4200, created: Date.now()
    };
    try { SW.upsert(s); }
    catch { return UI.toast('Browser storage is full. Try a smaller image.'); }

    const lo = $('#liftoff');
    $('#liftT').textContent = s.name + ' is live';
    lo.classList.add('on');
    gsap.timeline({ onComplete: () => location.href = 'swarm.html?s=' + encodeURIComponent(slug) + '&new=1' })
      .to(lo, { opacity: 1, duration: .35 })
      .from('#liftoff img', { y: 220, scale: .8, duration: .9, ease: 'back.out(1.6)' }, 0)
      .from('#liftoff p, #liftoff span', { y: 20, opacity: 0, stagger: .1, duration: .5 }, .3)
      .to('#liftoff img', { y: -window.innerHeight, duration: .8, ease: 'power2.in' }, 1.6);
  });
})();
