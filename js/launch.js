(() => {
  UI.nav('launch');
  const $ = s => document.querySelector(s);
  const J = SW.JOBS;
  const st = { job: 'apps', briefEdited: false, kinds: new Set(SW.ALL_KINDS), tickerEdited: false, logo: null, logoUrl: '', banner: null, bannerUrl: '', busy: false };

  if (Store.mode === 'cloud') $('#goNote').textContent = 'Your swarm goes live on the board for everyone right away. Nothing is onchain yet and no wallet is needed; real coin launches open with $SWARM.';

  /* ---------- jobs ---------- */
  const jp = $('#jobpick');
  jp.innerHTML = Object.values(J).map(j => `
    <button type="button" class="jp${j.key === st.job ? ' on' : ''}" role="radio" aria-checked="${j.key === st.job}" data-job="${j.key}">
      <i class="tick" aria-hidden="true">&#10003;</i>
      <img src="${j.art}" alt="">
      <b>${j.label}</b>
      <span>${j.pitch}</span>
    </button>`).join('');
  function pickJob(key) {
    st.job = key;
    jp.querySelectorAll('.jp').forEach(x => { const on = x.dataset.job === key; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    if (!st.briefEdited) $('#brief').value = J[key].brief;
    sugg(); render();
  }
  jp.addEventListener('click', e => { const b = e.target.closest('.jp'); if (b) pickJob(b.dataset.job); });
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

  /* ---------- swarm brain: instructions + what it can make ---------- */
  const brief = $('#brief');
  brief.placeholder = 'Example: You are the hype crew for $MOON. Make memes and posts about our cat astronaut, build little games holders can share, and write our lore. Keep it funny, never mean.';
  brief.addEventListener('input', () => { st.briefEdited = brief.value.trim() !== J[st.job].brief; render(); });
  const kp = $('#kinds');
  function renderKinds() {
    kp.innerHTML = SW.ALL_KINDS.map(k => { const K = SW.KINDS[k], on = st.kinds.has(k);
      return `<button type="button" class="kp${on ? ' on' : ''}" data-k="${k}" aria-pressed="${on}"><img src="${K.art}" alt=""><b>${K.label}</b><span>${K.hint}${K.ai ? ' · needs AI' : ''}</span></button>`; }).join('');
    const sh = document.getElementById('ships'); if (sh) sh.hidden = !st.kinds.has('apps');
  }
  kp.addEventListener('click', e => {
    const b = e.target.closest('.kp'); if (!b) return;
    const k = b.dataset.k;
    if (st.kinds.has(k)) { if (st.kinds.size === 1) return UI.toast('Keep at least one'); st.kinds.delete(k); } else st.kinds.add(k);
    renderKinds(); render();
  });
  renderKinds();

  /* ---------- images ---------- */
  Picker.attach($('#drop'), {
    w: 512, h: 512, round: true, primary: true,
    onChange(blob, url) {
      st.logo = blob; st.logoUrl = url;
      $('#dropImg').innerHTML = `<img src="${url}" alt="Your coin image">`;
      $('#dropT').textContent = 'Looks good';
      $('#dropS').textContent = 'Click, drop or paste to change it';
      $('#dropX').hidden = false;
      render();
    }
  });
  $('#dropX').addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    st.logo = null; st.logoUrl = '';
    $('#dropImg').innerHTML = '<img class="ph" src="assets/bee-a.webp" alt="">';
    $('#dropT').textContent = 'Add your coin image';
    $('#dropS').textContent = 'Click, drag it in, or paste with Ctrl+V. PNG, JPG, WEBP or GIF.';
    $('#dropX').hidden = true; render();
  });
  Picker.attach($('#dropB'), {
    w: 1500, h: 500,
    onChange(blob, url) {
      st.banner = blob; st.bannerUrl = url;
      $('#dropB').classList.add('has');
      [...$('#bnPrev').querySelectorAll('img')].forEach(i => i.remove());
      $('#bnPrev').insertAdjacentHTML('afterbegin', `<img src="${url}" alt="Your banner">`);
      $('#bnX').hidden = false; render();
    }
  });
  $('#bnX').addEventListener('click', () => {
    st.banner = null; st.bannerUrl = '';
    $('#dropB').classList.remove('has'); [...$('#bnPrev').querySelectorAll('img')].forEach(i => i.remove());
    $('#bnX').hidden = true; render();
  });

  /* ---------- fields ---------- */
  const name = $('#name'), ticker = $('#ticker'), split = $('#split');
  name.addEventListener('input', () => { if (!st.tickerEdited) ticker.value = SW.tickerOf(name.value); render(); });
  ticker.addEventListener('input', () => { st.tickerEdited = !!ticker.value; ticker.value = SW.tickerOf(ticker.value); render(); });
  ['desc', 'mission', 'tweet', 'x', 'tg', 'web'].forEach(id => $('#' + id).addEventListener('input', render));
  ['tweet', 'x', 'tg', 'web'].forEach(id => $('#' + id).addEventListener('blur', () => validate(false)));
  split.addEventListener('input', render);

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
      brief: brief.value.trim(), kinds: SW.ALL_KINDS.filter(k => st.kinds.has(k)),
      tweet: UI.parse.tweet($('#tweet').value), x: UI.parse.x($('#x').value), tg: UI.parse.tg($('#tg').value), web: UI.parse.web($('#web').value),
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
    setErr('tg', d.tg.ok ? '' : 'Use a t.me link or @group'); ok = ok && d.tg.ok;
    setErr('web', d.web.ok ? '' : 'That does not look like a website'); ok = ok && d.web.ok;
    return { ok, d };
  }

  /* ---------- live preview ---------- */
  function render() {
    const d = collect();
    const job = J[st.job];
    const sky = $('#pSky');
    sky.style.background = st.bannerUrl ? `center/cover no-repeat url("${st.bannerUrl}")` : '';
    sky.innerHTML = (st.logoUrl ? `<img class="pfp" src="${st.logoUrl}" alt="">` : `<img class="job" src="${job.art}" alt="">`) +
      (st.bannerUrl ? '' : `<img class="bee-float" src="assets/bee-b.webp" alt="" style="left:10%;top:16%">`);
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

    const tc = $('#tweetChip');
    tc.innerHTML = d.tweet.ok && d.tweet.url ? `<div class="tweet-chip">${UI.I.x}<span>Tweet by @${SW.esc(d.tweet.user)} attached. It will show on your swarm page.</span></div>` : '';

    $('#briefN').textContent = brief.value.length > 1200 ? `${1500 - brief.value.length} left` : '';
    const done = { img: !!st.logo, name: d.name.length >= 2 && d.ticker.length >= 2, job: d.brief.length >= 10, links: !!(d.tweet.url || d.x.url || d.tg.url || d.web.url) };
    document.querySelectorAll('#check li').forEach(li => li.classList.toggle('done', done[li.dataset.k]));
  }

  const pre = new URLSearchParams(location.search);
  if (pre.get('name')) { name.value = pre.get('name').slice(0, 20); ticker.value = SW.tickerOf(name.value); }
  sugg();
  pickJob(pre.get('job') && J[pre.get('job')] ? pre.get('job') : st.job);

  /* ---------- launch ---------- */
  const go = $('#go');
  $('#lx').addEventListener('submit', async e => {
    e.preventDefault();
    if (st.busy) return;
    const { ok, d } = validate(true);
    if (!ok) {
      const bad = document.querySelector('.bad');
      if (bad) { bad.scrollIntoView({ behavior: 'smooth', block: 'center' }); bad.focus({ preventScroll: true }); }
      return UI.toast('Fix the highlighted fields first');
    }
    st.busy = true; go.disabled = true;
    const label = go.textContent;
    try {
      go.textContent = st.logo || st.banner ? 'Uploading images...' : 'Launching...';
      const [image, banner] = await Promise.all([Store.uploadImage(st.logo), Store.uploadImage(st.banner)]);
      go.textContent = 'Launching...';
      const { slug } = await Store.launch({
        name: d.name, ticker: d.ticker, job: st.job, desc: d.desc, mission: d.mission, image, banner,
        brief: d.brief, kinds: d.kinds, prompts: J[st.job].examples.slice(0, 3), who: 'all',
        tweet: d.tweet.url, x: d.x.url, tg: d.tg.url, web: d.web.url, gpuPct: d.gpuPct
      });
      const lo = $('#liftoff');
      $('#liftT').textContent = d.name + ' is live';
      lo.classList.add('on');
      gsap.timeline({ onComplete: () => location.href = 'swarm.html?s=' + encodeURIComponent(slug) + '&new=1' })
        .to(lo, { opacity: 1, duration: .35 })
        .from('#liftoff img', { y: 220, scale: .8, duration: .9, ease: 'back.out(1.6)' }, 0)
        .from('#liftoff p, #liftoff span', { y: 20, opacity: 0, stagger: .1, duration: .5 }, .3)
        .to('#liftoff img', { y: -window.innerHeight, duration: .8, ease: 'power2.in' }, 1.6);
    } catch (er) {
      st.busy = false; go.disabled = false; go.textContent = label;
      const m = /quota|exceeded/i.test(er.message || '') && Store.mode === 'local' ? 'Browser storage is full. Try a smaller image.' : er.message;
      UI.toast(m || 'Launch failed. Try again.');
    }
  });
})();
