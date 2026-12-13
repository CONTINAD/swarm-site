(async () => {
  UI.nav('');
  const $ = s => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const slug = (qs.get('s') || 'swarm').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let s = null;
  try { s = await Store.getSwarm(slug); } catch (e) { console.warn(e); }
  if (!s) {
    document.title = 'Swarm not found · $SWARM';
    $('#main').innerHTML = `<div class="notfound"><img src="assets/research.webp" alt="">
      <h2>No swarm called "${SW.esc(slug)}"</h2>
      <p>${Store.mode === 'local' ? 'Demo swarms live in the browser that launched them, so this link only works there.' : 'It may have been removed, or the link has a typo.'}</p>
      <a class="pill pill-honey pill-lg" href="explore.html">See every swarm</a></div>`;
    return;
  }
  window.__swarm = s;
  const job = SW.JOBS[s.job];
  const rand = SW.rng(s.slug);
  const key = Store.myKey(s.slug);
  const isOwner = !!key || (Store.mode === 'local' && s.yours);
  s.__owner = isOwner;   // outputs show Pin / Hide for the creator
  const myJobs = new Set(JSON.parse(localStorage.getItem('swarm.myjobs') || '[]'));
  const rememberJob = id => { myJobs.add(id); localStorage.setItem('swarm.myjobs', JSON.stringify([...myJobs].slice(-200))); };

  /* ---------- header ---------- */
  document.title = `${s.name} ($${s.ticker}) · $SWARM`;
  if (s.banner) { const b = $('#band'); b.classList.add('has-banner'); b.style.backgroundImage = `url("${s.banner.replace(/"/g, '%22')}")`; b.querySelectorAll('.bee-float,.band-cloud').forEach(x => x.remove()); }
  $('#pfp').innerHTML = s.image ? `<img src="${SW.esc(s.image)}" alt="${SW.esc(s.name)} logo">` : `<img class="ph" src="${job.art}" alt="">`;
  $('#sT').innerHTML = `$${SW.esc(s.ticker)} <span class="badge">${job.label}</span>${isOwner ? '<span class="badge dark">Your swarm</span>' : ''}${s.official ? '<span class="badge honey">The original</span>' : ''}${s.example ? '<span class="badge">Example</span>' : ''}${s.paused ? '<span class="badge dark">Paused</span>' : ''}`;
  $('#sN').textContent = s.name;
  $('#sD').textContent = s.desc || s.mission;
  $('#sL').innerHTML = UI.linksHTML(s);
  $('#buy').addEventListener('click', e => { e.preventDefault(); UI.toast('Trading opens when $SWARM launches'); });
  $('#share').addEventListener('click', e => {
    e.preventDefault();
    const url = location.origin + location.pathname + '?s=' + s.slug;
    navigator.clipboard.writeText(url).then(
      () => UI.toast(Store.mode === 'local' && s.yours ? 'Link copied. Demo swarms only open in this browser for now.' : 'Link copied'),
      () => UI.toast('Copy failed'));
  });
  if (qs.get('new')) setTimeout(() => UI.toast(`${s.name} is live. Give it its first job.`), 500);

  /* ---------- owner bar ---------- */
  if (isOwner) {
    const cloudKey = Store.mode === 'cloud' ? key : '';
    const editLink = location.origin + location.pathname.replace(/swarm\.html$/, '') + 'manage.html?s=' + s.slug + (key ? '#k=' + key : '');
    $('#own').innerHTML = `<div class="ownbar">
      <p>This is your swarm<span>${cloudKey ? 'Save your private edit link. It is the only way to edit this swarm from another device.' : 'Demo mode: you can edit it from this browser.'}</span></p>
      <a class="mini hon" href="manage.html?s=${s.slug}">Edit swarm</a>
      ${cloudKey ? '<button type="button" class="mini" id="copyEdit">Copy private edit link</button>' : ''}
      <button type="button" class="mini" id="card">Download share card</button></div>`;
    const ce = $('#copyEdit');
    if (ce) ce.addEventListener('click', () => navigator.clipboard.writeText(editLink).then(() => UI.toast('Private edit link copied. Keep it somewhere safe.'), () => UI.toast('Copy failed')));
    $('#card').addEventListener('click', shareCard);
  }

  /* ---------- swarm brain (the creator's instructions) ---------- */
  const brainText = (s.brief || '').trim() || (s.example || s.official ? job.brief : '');
  if (brainText) {
    $('#brainText').innerHTML = brainText.split(/\n+/).map(l => `<p>${SW.esc(l)}</p>`).join('');
    if (brainText.length > 260) { $('#brainMore').hidden = false; $('#brainText').classList.add('clamp'); }
  } else {
    $('#brainText').innerHTML = `<p class="muted">No custom instructions yet, so it follows its focus: ${SW.esc(job.pitch)}</p>`;
  }
  $('#brainMore').addEventListener('click', () => { const c = $('#brainText').classList.toggle('clamp'); $('#brainMore').textContent = c ? 'Read all' : 'Show less'; });
  $('#brainKinds').innerHTML = '<span class="lbl">Can make</span>' + s.kinds.map(k => `<span class="kchip">${SW.KINDS[k].label}</span>`).join('') +
    (s.auto ? `<span class="kchip auto">Autopilot · every ${s.auto}h</span>` : '') +
    (isOwner ? `<a class="mini" href="manage.html?s=${s.slug}">Edit brain</a>` : '');

  /* ---------- prompt box: anything, any kind, or change something it made ---------- */
  const askIn = $('#askIn');
  let ai = false, pick = 'auto', tweak = null;
  const outputsById = {};
  const canPrompt = !(s.who === 'owner' && !isOwner) && !(s.paused && !key && Store.mode === 'cloud') && !(s.paused && Store.mode === 'local' && !s.yours);
  $('#askHint').textContent = s.mission ? `${s.mission} Ask for anything: an app, a meme, posts, research, a write-up.` : 'Ask for anything: an app, a meme, posts, research, a write-up.';
  askIn.placeholder = `Tell ${s.name} what to make. ${job.placeholder ? 'e.g. ' + job.placeholder : ''}`;
  // default ideas lean ambitious: any swarm that may build apps gets a couple of real app ideas too
  const BIG = ['a tap game with a holder leaderboard', 'an idea board holders vote on'];
  const ideas = (s.prompts && s.prompts.length ? s.prompts : [...job.examples.slice(0, 4), ...(s.job !== 'apps' && s.kinds.includes('apps') ? BIG : [])]).slice(0, 6);
  $('#askSugg').innerHTML = ideas.map(x => `<button type="button">${SW.esc(x)}</button>`).join('');
  $('#askSugg').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') { askIn.value = e.target.textContent; grow(); askIn.focus(); } });
  function renderKinds() {
    const ks = ['auto', ...s.kinds.filter(k => ai || !SW.KINDS[k].ai)];
    if (!ks.includes(pick)) pick = 'auto';
    $('#askKinds').innerHTML = ks.map(k => `<button type="button" role="radio" aria-checked="${k === pick}" class="kr${k === pick ? ' on' : ''}" data-k="${k}" title="${SW.esc(SW.KINDS[k].hint)}">${SW.KINDS[k].label}</button>`).join('');
  }
  $('#askKinds').addEventListener('click', e => { const b = e.target.closest('.kr'); if (b) { pick = b.dataset.k; renderKinds(); } });
  renderKinds();
  function grow() { askIn.style.height = 'auto'; askIn.style.height = Math.min(220, askIn.scrollHeight + 2) + 'px'; }
  askIn.addEventListener('input', grow);
  askIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ask').requestSubmit(); } });
  function setTweak(o) {
    tweak = o;
    const chip = $('#tweakChip');
    if (!o) { chip.hidden = true; askIn.placeholder = `Tell ${s.name} what to make.`; return; }
    const title = (o.data && (o.data.title || o.data.caption || o.data.topic || o.data.name)) || o.input;
    chip.innerHTML = `<span>Changing: <b>${SW.esc(String(title).slice(0, 60))}</b></span><button type="button" aria-label="Stop changing this">&times;</button>`;
    chip.hidden = false;
    askIn.placeholder = 'What should change? e.g. make it pink, add a leaderboard, funnier caption';
    askIn.focus();
    $('#ask').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#tweakChip').addEventListener('click', e => { if (e.target.closest('button')) setTweak(null); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-tweak]'); if (!b) return;
    if (!canPrompt) return UI.toast(s.who === 'owner' ? 'Only the creator can prompt this swarm' : 'This swarm is not taking prompts right now');
    const o = outputsById[b.dataset.tweak]; if (o) setTweak(o);
  });
  $('#outHint').textContent = 'Everything this swarm has made, newest first. Hit "Change this" to have it rework one.';
  const note = $('#engineNote');
  if (!canPrompt) {
    askIn.disabled = true; $('#ask button[type=submit]').disabled = true;
    askIn.placeholder = s.who === 'owner' ? 'Only the creator prompts this swarm. Watch what it ships below.' : 'Paused by its creator';
  }
  Store.aiReady().then(on => {
    ai = on; renderKinds();
    note.textContent = on ? 'Runs on Claude. Your prompt plus the swarm brain go to the AI, and it builds the thing for real.'
      : Store.mode === 'cloud' ? 'Template mode: the swarm makes quick versions from templates until its AI runner is switched on.'
      : 'Demo mode: quick template versions, saved in this browser. Real AI builds switch on with the live backend.';
  });

  /* ---------- live stats ---------- */
  const live = { mcap: s.mcap, holders: s.holders, agents: s.agents, gpu: s.gpu, builds: s.builds, today: s.yours ? 0 : +(s.gpu * .03).toFixed(1) };
  const hrs = v => v < 100 ? v.toFixed(1) : SW.fmt(v);
  function stats() {
    $('#kMcap').textContent = SW.money(live.mcap);
    $('#kHold').textContent = SW.fmt(live.holders);
    $('#kAgents').textContent = SW.fmt(live.agents);
    $('#kGpu').textContent = hrs(live.gpu);
    $('#kBuilds').textContent = SW.fmt(live.builds);
    const pct = live.gpu % 100;
    $('#gFill').style.width = pct + '%'; $('#gBee').style.left = Math.max(5, Math.min(95, pct)) + '%';
    $('#gpuHint').textContent = `${s.gpuPct}% of $${s.ticker} fees buy GPU time. Every 100 hours adds more agents.`;
    $('#gFoot').textContent = `${hrs(live.gpu)} hours so far · ${live.today.toFixed(1)} today · next level at ${SW.fmt(Math.floor(live.gpu / 100) * 100 + 100)}`;
    crew();
  }
  setInterval(() => {
    if (document.hidden || s.paused) return;
    live.mcap = Math.max(3000, live.mcap * (1 + (rand() - .42) * .012));
    if (rand() < .35) live.holders += 1;
    const add = (s.gpuPct / 100) * (.04 + rand() * .08);
    const before = Math.floor(live.gpu / 100);
    live.gpu += add; live.today += add;
    if (Math.floor(live.gpu / 100) > before) { live.agents += 8; UI.toast(`GPU level up: 8 more agents joined ${s.name}`); }
    stats();
  }, 2000);

  function crew() {
    const a = Math.round(live.agents);
    const roles = [['Planners', .15, 'assets/research.webp'], ['Builders', .45, 'assets/box-a.webp'], ['Testers', .25, 'assets/bee-a.webp'], ['Shippers', .15, 'assets/rocket.webp']];
    let left = a;
    $('#crew').innerHTML = roles.map(([n, p, img], i) => {
      const c = i === roles.length - 1 ? left : Math.round(a * p); left -= c;
      return `<div><img src="${img}" alt=""><p><b>${c}</b><span>${n}</span></p></div>`;
    }).join('');
    $('#crewHint').textContent = `${a} agents split every job. Planners break it down, builders make it, testers check it, shippers put it out.`;
  }

  /* ---------- tweet ---------- */
  if (s.tweet) {
    $('#tweetBox').innerHTML = `<blockquote class="twitter-tweet" data-dnt="true"><a href="${SW.esc(s.tweet)}">View the launch tweet on X</a></blockquote>`;
    const w = document.createElement('script'); w.src = 'https://platform.twitter.com/widgets.js'; w.async = true; document.body.appendChild(w);
  } else if (isOwner) {
    $('#tweetBox').innerHTML = `<p class="hint">No launch tweet yet. <a href="manage.html?s=${s.slug}" style="text-decoration:underline">Add one</a> and it shows here.</p>`;
  } else {
    $('#tweetPanel').remove();
  }

  /* ---------- vote ---------- */
  const VOTES = {
    apps: ['A holder leaderboard', 'A migration alert bot', 'A mini game in a tweet'],
    memes: ['A weekly meme contest', 'Animated bee stickers', 'A meme of every holder'],
    research: ['Daily migration report', 'Bundle checker', 'Dev wallet tracker'],
    socials: ['A daily build thread', 'Holder shoutouts', 'A spaces recap bot']
  };
  const opts = VOTES[s.job];
  const base = opts.map(() => 20 + Math.floor(rand() * 140));
  let vstate = { counts: null, mine: null };
  function renderVote() {
    const mine = vstate.mine;
    const v = vstate.counts ? opts.map((_, i) => vstate.counts[i]) : base.map((n, i) => n + (mine === i ? 1 : 0));
    const tot = v.reduce((a, b) => a + b, 0) || 1;
    $('#vote').innerHTML = opts.map((o, i) => `
      <button type="button" class="vopt${mine === i ? ' mine' : ''}" data-i="${i}" ${mine != null ? 'disabled' : ''} aria-pressed="${mine === i}">
        <i class="fillv" style="width:${mine != null ? Math.round(v[i] / tot * 100) : 0}%"></i>
        <span><em style="font-style:normal">${o}</em><strong>${mine != null ? Math.round(v[i] / tot * 100) + '%' : 'Vote'}</strong></span>
      </button>`).join('') + (vstate.counts && mine != null ? `<p class="hint">${SW.fmt(tot)} vote${tot === 1 ? '' : 's'} so far</p>` : '');
  }
  $('#vote').addEventListener('click', async e => {
    const b = e.target.closest('.vopt'); if (!b || vstate.mine != null) return;
    const i = +b.dataset.i;
    vstate.mine = i; if (vstate.counts) vstate.counts[i]++;
    renderVote(); UI.toast('Vote counted');
    await Store.vote(s, i);
  });
  Store.votes(s).then(v => { vstate = v; renderVote(); }).catch(renderVote);
  renderVote();

  /* ---------- the board: real jobs + a preview animation of background work ---------- */
  let tasks = [];                 // {key, title, by, st, p, d, real, job}
  let shipped = [];               // {key, title, by}
  const DUR = { swarm: [13, 14, 10] };
  const STAGE = { queued: 0, planning: 0, building: 1, testing: 2 };
  function addBg() {
    tasks.push({ key: 'bg' + Math.random(), title: job.bg[Math.floor(Math.random() * job.bg.length)], by: 'swarm', st: 0, p: 0,
                 d: DUR.swarm.map(x => x * (.75 + Math.random() * .5)) });
  }
  for (let i = 0; i < 6; i++) addBg();
  tasks.forEach((t, i) => { t.st = i % 3; t.p = Math.random() * .85; });
  for (let i = 0; i < 3; i++) shipped.push({ key: 'bs' + i, title: job.bg[(i * 3) % job.bg.length], by: 'swarm' });

  function upsertJob(row) {
    if (!row || !row.id) return;
    let t = tasks.find(x => x.key === row.id);
    const stale = row.updated_at && Date.now() - Date.parse(row.updated_at) > 4 * 60e3;   // abandoned mid-way
    if (row.status === 'shipped' || row.status === 'failed' || (stale && !t)) {
      if (t) tasks = tasks.filter(x => x !== t);
      return;
    }
    const st = STAGE[row.status] ?? 0;
    if (!t) {
      t = { key: row.id, title: row.input, by: myJobs.has(row.id) ? 'you' : 'holder', st, p: 0, real: true, job: row };
      t.by === 'you' ? tasks.unshift(t) : tasks.splice(tasks.filter(x => x.real).length, 0, t);
    } else if (st !== t.st) { t.st = st; t.p = 0; }
    if (t.by !== 'you' && myJobs.has(row.id)) { t.by = 'you'; tasks = [t, ...tasks.filter(x => x !== t)]; }
    t.job = row;
    // the AI runner gave the job back (error or over budget): the browser that sent it finishes it from templates
    if (t.by === 'you' && row.status === 'queued' && row.engine === 'pending' && row.error && !t.fallback) { t.fallback = true; runTemplate(row); }
  }

  const cols = [...document.querySelectorAll('#board .col')];
  const who = t => t.by === 'you' ? `<img src="assets/bee-b.webp" alt="">you` : t.by === 'holder' ? `<img src="assets/bee-b.webp" alt="">holder` : `<img src="assets/bee-a.webp" alt="">swarm`;
  const cls = t => t.by === 'you' ? ' you' : t.by === 'holder' ? ' holder' : ' ghost';
  function renderBoard() {
    [0, 1, 2].forEach(i => {
      const list = tasks.filter(t => t.st === i);
      cols[i].querySelector('i').textContent = list.length;
      cols[i].querySelector('div').innerHTML = list.slice(0, 5).map(t =>
        `<div class="task${cls(t)}"><p class="who">${who(t)}</p><p class="tt">${SW.esc(t.title)}</p><i class="pb" style="width:${Math.round(t.p * 100)}%"></i></div>`).join('');
    });
    cols[3].querySelector('i').textContent = SW.fmt(live.builds);
    cols[3].querySelector('div').innerHTML = shipped.slice(0, 4).map(t =>
      `<div class="task${cls(t)}"><p class="who">${who(t)}</p><p class="tt">${SW.esc(t.title)}</p></div>`).join('');
  }

  let last = performance.now();
  setInterval(() => {
    if (document.hidden) return;
    const now = performance.now(), dt = Math.min(.5, (now - last) / 1000); last = now;
    for (const t of [...tasks]) {
      if (t.real) { t.p = Math.min(.95, t.p + dt / 8); continue; }   // real jobs move when their status changes
      t.p += dt / t.d[t.st];
      if (t.p >= 1) {
        t.p = 0; t.st++;
        if (t.st > 2) { tasks = tasks.filter(x => x !== t); shipped.unshift({ key: t.key, title: t.title, by: 'swarm' }); shipped = shipped.slice(0, 6); }
      }
    }
    while (tasks.filter(t => !t.real).length < 6) addBg();
    renderBoard();
  }, 250);
  renderBoard();

  /* ---------- outputs ---------- */
  const gallery = $('#gallery');
  const seen = new Set();
  let exampleEls = [];
  async function addOutput(o, { top = true, count = top } = {}) {
    if (!o || seen.has(o.id)) return;
    seen.add(o.id); outputsById[o.id] = o;
    o.by = o.job && myJobs.has(o.job) ? 'you' : (o.by || 'holder');
    exampleEls.forEach(el => el.remove()); exampleEls = [];
    const ph = document.createElement('article'); ph.className = 'out' + (o.by === 'you' ? ' you' : '');
    ph.innerHTML = `<div class="out-b"><span class="k">Shipping</span><p class="h">${SW.esc(o.input)}</p></div>`;
    // new things go to the top, under anything the creator pinned
    top ? gallery.insertBefore(ph, [...gallery.children].find(c => !c.classList.contains('pinned')) || null) : gallery.appendChild(ph);
    const el = await OUT.render(o, s);
    ph.replaceWith(el);
    updateFilter();
    if (top && !RM) gsap.from(el, { y: 30, opacity: 0, duration: .6, ease: 'back.out(1.6)' });
    if (count) {
      live.builds += 1;
      shipped.unshift({ key: o.id, title: o.input, by: o.by }); shipped = shipped.slice(0, 6);
      tasks = tasks.filter(t => t.key !== o.job);
    }
  }

  async function runTemplate(row) {
    const j = row.local ? row : { id: row.id, input: row.input, kind: row.kind, parent_id: row.parent_id };
    // what to make: what they picked, else the parent's kind for a change, else a guess from the words
    const parent = j.parent_id && outputsById[j.parent_id];
    let kind = j.kind && j.kind !== 'auto' ? j.kind : parent ? parent.kind : OUT.guessKind(j.input, s.kinds, s.job, false);
    if (kind === 'doc') kind = s.kinds.includes('socials') ? 'socials' : s.kinds.find(k => k !== 'doc') || 'socials';   // write-ups need the AI runner
    const t = tasks.find(x => x.key === j.id);
    const set = async (status, st, ms) => {
      await Store.stepJob(j, status);
      if (t) { t.st = st; t.p = 0; t.real = false; t.d = [ms / 1000, ms / 1000, ms / 1000]; }
      await new Promise(r => setTimeout(r, ms));
    };
    try {
      await set('planning', 0, 3000);
      await set('building', 1, 4500);
      await set('testing', 2, 3000);
      const data = await OUT.template(kind, parent && kind === 'research' ? parent.input : j.input, s);
      const out = await Store.shipJob(s, j, data, kind);
      tasks = tasks.filter(x => x.key !== j.id);
      await addOutput({ ...out, by: 'you', job: j.id });
      UI.toast('Shipped: ' + j.input);
    } catch (e) {
      tasks = tasks.filter(x => x.key !== j.id);
      UI.toast(e.message || 'That job failed. Try again.');
    }
  }

  // watch one of my AI jobs; if nothing happens in time, finish it in the browser
  function watch(jobRow) {
    const started = Date.now();
    const iv = setInterval(async () => {
      const jobs = await Store.listJobs(s).catch(() => []);
      const row = jobs.find(r => r.id === jobRow.id);
      if (row) upsertJob(row);
      if (!row || row.status === 'shipped' || row.status === 'failed') { clearInterval(iv); refreshOutputs(); return; }
      if (row.engine === 'pending' && row.error) clearInterval(iv);
      if (Date.now() - started > 170e3) {
        clearInterval(iv);
        const t = tasks.find(x => x.key === row.id);
        if (t && !t.fallback && row.engine !== 'ai') { t.fallback = true; runTemplate(row); }
      }
    }, 4000);
  }

  $('#ask').addEventListener('submit', async e => {
    e.preventDefault();
    const v = askIn.value.trim();
    if (!canPrompt) return;
    if (v.length < 2) return UI.toast(tweak ? 'Say what should change' : 'Type a prompt first');
    if (tasks.filter(t => t.by === 'you').length >= 3) return UI.toast('The swarm is on 3 of your jobs. Give it a sec.');
    const btn = $('#ask button[type=submit]'); btn.disabled = true;
    try {
      const row = await Store.addJob(s, v, { kind: tweak ? 'auto' : pick, parent: tweak ? tweak.id : null });
      rememberJob(row.id);
      askIn.value = ''; grow(); setTweak(null);
      upsertJob({ ...row, status: 'queued' });
      renderBoard();
      UI.toast('Sent. The planners picked it up.');
      const engine = await Store.runJob(row);
      if (engine === 'ai') watch(row); else runTemplate(row);
    } catch (er) {
      UI.toast(er.message || 'Could not send that');
    } finally { btn.disabled = !canPrompt; }
  });

  async function refreshOutputs() {
    const outs = await Store.listOutputs(s).catch(() => []);
    for (const o of outs.slice().reverse()) await addOutput(o);
  }
  window.__refreshGallery = refreshOutputs;

  /* ---------- gallery: pinned first, then newest, filter by kind, load more ---------- */
  const moreBtn = $('#moreOut'), gf = $('#gfilter');
  let oldest = 0, gk = 'all';
  function updateFilter() {
    const ks = [...new Set([...gallery.querySelectorAll('.out[data-kind]')].map(e => e.dataset.kind))];
    if (ks.length < 2 || gallery.querySelectorAll('.out[data-kind]').length < 4) { gf.hidden = true; gallery.dataset.k = 'all'; return; }
    gf.hidden = false;
    if (gk !== 'all' && !ks.includes(gk)) gk = 'all';
    gallery.dataset.k = gk;
    gf.innerHTML = ['all', ...SW.ALL_KINDS.filter(k => ks.includes(k))].map(k =>
      `<button type="button" class="kr${k === gk ? ' on' : ''}" data-k="${k}" aria-pressed="${k === gk}">${k === 'all' ? 'All' : SW.KINDS[k].label}</button>`).join('');
  }
  gf.addEventListener('click', e => { const b = e.target.closest('.kr'); if (b) { gk = b.dataset.k; updateFilter(); } });
  async function loadMore() {
    moreBtn.disabled = true;
    const page = await Store.listOutputs(s, { before: oldest }).catch(() => []);
    for (const o of page) await addOutput(o, { top: false });
    if (page.length) oldest = Math.min(oldest, ...page.map(o => o.created));
    moreBtn.hidden = page.length < 24; moreBtn.disabled = false;
  }
  moreBtn.addEventListener('click', loadMore);
  async function loadGallery() {
    gallery.innerHTML = ''; seen.clear(); exampleEls = [];
    const [pins, page] = await Promise.all([Store.listPinned(s).catch(() => []), Store.listOutputs(s).catch(() => [])]);
    for (const o of [...pins, ...page]) { o.by = o.job && myJobs.has(o.job) ? 'you' : 'holder'; await addOutput(o, { top: false }); }
    oldest = page.length ? Math.min(...page.map(o => o.created)) : Date.now();
    moreBtn.hidden = page.length < 24;
    return pins.length + page.length;
  }
  // the creator pins, unpins or hides things on their swarm
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-own]'); if (!b || !isOwner) return;
    const id = b.dataset.id, act = b.dataset.own;
    if (act === 'hide' && !confirm('Hide this from your swarm page? It disappears for everyone.')) return;
    b.disabled = true;
    try {
      await Store.ownerOutput(s, id, act);
      if (act === 'hide') { const el = gallery.querySelector(`[data-oid="${CSS.escape(id)}"]`); if (el) el.remove(); updateFilter(); UI.toast('Hidden'); }
      else { await loadGallery(); UI.toast(act === 'pin' ? 'Pinned to the top' : 'Unpinned'); }
    } catch (er) { UI.toast(er.message || 'Could not do that'); b.disabled = false; }
  });

  // initial gallery
  const had = await loadGallery();
  if (had) {
    // a share link to one thing: bring it up and point at it
    const want = qs.get('o');
    if (want) {
      let el = gallery.querySelector(`[data-oid="${CSS.escape(want)}"]`);
      if (!el) { const o = await Store.getOutput(want).catch(() => null); if (o && (o.swarmId === s.id || o.slug === s.slug)) { await addOutput(o, { top: true, count: false }); el = gallery.querySelector(`[data-oid="${CSS.escape(want)}"]`); } }
      if (el) { el.classList.add('flash'); setTimeout(() => el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }), 300); }
    }
  } else {
    const note = document.createElement('p'); note.className = 'ex-note';
    note.textContent = isOwner ? 'Examples of what this swarm makes. Send its first job above.' : 'Examples of what this swarm makes. Be the first to send it a job.';
    gallery.appendChild(note); exampleEls.push(note);
    const appsOk = s.job === 'apps' || (Array.isArray(s.kinds) && s.kinds.includes('apps'));
    const ex = s.job === 'research' ? job.examples.slice(0, 1) : s.job === 'apps' ? [] : job.examples.slice(0, 2);
    for (const x of ex) {
      const data = await OUT.template(s.job, x, s);
      const el = await OUT.render({ kind: s.job, input: x, data, example: true }, s);
      gallery.appendChild(el); exampleEls.push(el);
    }
    // real, playable example builds: the bar for what a swarm makes
    const showKeys = s.job === 'apps' ? ['tap', 'curve', 'pulse', 'bag', 'board'] : !appsOk ? [] : s.job === 'memes' ? ['bag', 'tap'] : s.job === 'research' ? ['pulse'] : ['board', 'tap'];
    for (const key of showKeys) {
      const el = await OUT.render({ kind: 'apps', input: '', data: { showcase: key }, example: true }, s);
      gallery.appendChild(el); exampleEls.push(el);
    }
    // an odd count leaves a hole in the grid: fill it with the next move
    if ((ex.length + showKeys.length) % 2) {
      const cta = document.createElement('div'); cta.className = 'out ex-cta';
      cta.innerHTML = `<img src="assets/bee-a.webp" alt="" width="120" height="120" loading="lazy"><h3>Your idea next</h3><p>Ask for a game, a tool, a tracker, anything. The swarm plans it, builds it, tests it and ships it right here.</p><button type="button" class="pill pill-honey">Write a prompt</button>`;
      cta.querySelector('button').addEventListener('click', () => { const t = document.getElementById('askIn'); t.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }); setTimeout(() => t.focus({ preventScroll: true }), RM ? 0 : 450); });
      gallery.appendChild(cta); exampleEls.push(cta);
    }
  }

  // live: other people's jobs and outputs show up without a refresh
  (await Store.listJobs(s).catch(() => [])).slice().reverse().forEach(upsertJob);
  Store.subscribe(s, { onJob: upsertJob, onOutput: o => addOutput(o) });
  if (Store.mode === 'cloud' && !s.example) setInterval(async () => {
    if (document.hidden) return;
    (await Store.listJobs(s).catch(() => [])).forEach(upsertJob);
    refreshOutputs();
  }, 15000);

  stats();

  // local demo: remember growth for your own swarms
  if (Store.mode === 'local' && s.yours) addEventListener('pagehide', () => {
    const list = SW.mine(); const me = list.find(x => x.slug === s.slug);
    if (me) { Object.assign(me, { gpu: live.gpu, builds: live.builds, holders: live.holders, mcap: live.mcap, agents: live.agents }); try { localStorage.setItem('swarm.mine.v1', JSON.stringify(list)); } catch {} }
  });

  /* ---------- share card ---------- */
  async function shareCard() {
    const W = 1200, H = 675, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const load = (src, cors) => new Promise((res, rej) => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });
    try { await document.fonts.load('700 90px Fredoka'); await document.fonts.load('800 30px Nunito'); } catch {}
    const [sky, cloud, word] = await Promise.all([load('assets/sky.webp'), load('assets/cloud-a.webp'), load('assets/word-a.webp')]);
    const k = Math.max(W / sky.width, H / sky.height);
    g.drawImage(sky, (W - sky.width * k) / 2, (H - sky.height * k) / 2, sky.width * k, sky.height * k);
    g.drawImage(cloud, -160, H - 230, 720, 720 * cloud.height / cloud.width);
    g.drawImage(cloud, 640, H - 200, 700, 700 * cloud.height / cloud.width);
    const logoSrc = s.image || job.art;
    let logo = null; try { logo = await load(logoSrc, !logoSrc.startsWith('data:') && /^https?:/.test(logoSrc)); } catch {}
    const cx = 230, cy = 300, r = 150;
    g.save(); g.shadowColor = 'rgba(10,60,120,.35)'; g.shadowBlur = 40; g.shadowOffsetY = 18;
    g.beginPath(); g.arc(cx, cy, r + 10, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.restore();
    if (logo) {
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      const lk = s.image ? Math.max(2 * r / logo.width, 2 * r / logo.height) : Math.min(1.7 * r / logo.width, 1.7 * r / logo.height);
      g.drawImage(logo, cx - logo.width * lk / 2, cy - logo.height * lk / 2, logo.width * lk, logo.height * lk); g.restore();
    }
    g.textBaseline = 'alphabetic'; g.fillStyle = '#f6b300'; g.font = '800 40px Nunito';
    g.fillText('$' + s.ticker, 430, 210);
    let size = 120; g.font = `700 ${size}px Fredoka`;
    while (g.measureText(s.name).width > 700 && size > 60) { size -= 6; g.font = `700 ${size}px Fredoka`; }
    g.save(); g.shadowColor = 'rgba(10,60,120,.3)'; g.shadowBlur = 24; g.fillStyle = '#fff'; g.fillText(s.name, 424, 210 + size * .95); g.restore();
    g.font = '800 34px Nunito'; g.fillStyle = 'rgba(255,255,255,.95)';
    g.fillText(`${job.label} · ${SW.fmt(live.agents)} agents · ${SW.fmt(live.builds)} shipped`, 430, 210 + size * .95 + 60);
    g.drawImage(word, W - 330, 36, 290, 290 * word.height / word.width);
    g.fillStyle = '#0f2238'; const pill = 'Give it a job on $SWARM';
    g.font = '800 30px Nunito'; const pw = g.measureText(pill).width + 56;
    g.beginPath(); g.roundRect(430, 470, pw, 64, 32); g.fillStyle = '#f6b300'; g.fill();
    g.fillStyle = '#0f2238'; g.fillText(pill, 458, 513);
    let url;
    try { url = c.toDataURL('image/png'); } catch { UI.toast('Could not add the logo to the card'); return; }
    const a = document.createElement('a'); a.href = url; a.download = `${s.slug}-swarm.png`; a.click();
    UI.toast('Share card saved. Post it with your link.');
  }
})();
