(() => {
  UI.nav('');
  const $ = s => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const s = SW.get(qs.get('s')) || SW.get('swarm');
  const job = SW.JOBS[s.job];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = SW.rng(s.slug);

  /* ---------- header ---------- */
  document.title = `${s.name} ($${s.ticker}) · $SWARM`;
  $('#pfp').innerHTML = s.image ? `<img src="${s.image}" alt="${SW.esc(s.name)} logo">` : `<img class="ph" src="${job.art}" alt="">`;
  $('#sT').innerHTML = `$${SW.esc(s.ticker)} <span class="badge">${job.label}</span>${s.yours ? '<span class="badge dark">Your swarm</span>' : ''}${s.official ? '<span class="badge honey">The original</span>' : ''}`;
  $('#sN').textContent = s.name;
  $('#sD').textContent = s.desc || s.mission;
  $('#sL').innerHTML = UI.linksHTML(s);
  $('#buy').addEventListener('click', e => { e.preventDefault(); UI.toast('Trading opens when $SWARM launches'); });
  $('#share').addEventListener('click', e => {
    e.preventDefault();
    navigator.clipboard.writeText(location.href).then(
      () => UI.toast(s.yours ? 'Link copied. Demo swarms live in this browser for now.' : 'Link copied'),
      () => UI.toast('Copy failed'));
  });
  if (qs.get('new')) setTimeout(() => UI.toast(`${s.name} is live. Give it its first job.`), 500);

  /* ---------- ask ---------- */
  $('#askHint').textContent = job.pitch;
  const askIn = $('#askIn');
  askIn.placeholder = job.placeholder;
  $('#askSugg').innerHTML = job.examples.map(x => `<button type="button">${SW.esc(x)}</button>`).join('');
  $('#askSugg').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') { askIn.value = e.target.textContent; askIn.focus(); } });
  $('#outHint').textContent = {
    memes: 'Real images, ready to download and post.',
    research: 'Live numbers from DexScreener, written up in plain words.',
    socials: 'Drafts in the swarm’s voice. Copy or post straight to X.',
    apps: 'Preview builds. Live hosting opens at launch.'
  }[s.job];

  /* ---------- live stats ---------- */
  const live = { mcap: s.mcap, holders: s.holders, agents: s.agents, gpu: s.gpu, builds: s.builds, today: s.yours ? 0 : +(s.gpu * .03).toFixed(1) };
  function stats() {
    $('#kMcap').textContent = SW.money(live.mcap);
    $('#kHold').textContent = SW.fmt(live.holders);
    $('#kAgents').textContent = SW.fmt(live.agents);
    $('#kGpu').textContent = live.gpu < 100 ? live.gpu.toFixed(1) : SW.fmt(live.gpu);
    $('#kBuilds').textContent = SW.fmt(live.builds);
    const pct = (live.gpu % 100);
    $('#gFill').style.width = pct + '%'; $('#gBee').style.left = Math.max(5, Math.min(95, pct)) + '%';
    $('#gpuHint').textContent = `${s.gpuPct}% of $${s.ticker} fees buy GPU time. Every 100 hours adds more agents.`;
    $('#gFoot').textContent = `${live.gpu < 100 ? live.gpu.toFixed(1) : SW.fmt(live.gpu)} hours so far · ${live.today.toFixed(1)} today · next level at ${SW.fmt(Math.floor(live.gpu / 100) * 100 + 100)}`;
    crew();
  }
  setInterval(() => {
    if (document.hidden) return;
    const drift = (rand() - .42) * .012;
    live.mcap = Math.max(3000, live.mcap * (1 + drift));
    if (rand() < .35) live.holders += 1;
    const add = (s.gpuPct / 100) * (.04 + rand() * .08);
    const before = Math.floor(live.gpu / 100);
    live.gpu += add; live.today += add;
    if (Math.floor(live.gpu / 100) > before) { live.agents += 8; UI.toast(`GPU level up: 8 more agents joined ${s.name}`); }
    stats();
  }, 2000);

  /* ---------- crew ---------- */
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
  } else if (s.yours) {
    $('#tweetBox').innerHTML = `<p class="hint">No launch tweet added. <a href="launch.html" style="text-decoration:underline">Launch another</a> with one to show it here.</p>`;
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
  const vk = 'swarm.vote.' + s.slug;
  const base = VOTES[s.job].map(() => 20 + Math.floor(rand() * 140));
  function renderVote() {
    const mine = localStorage.getItem(vk);
    const v = base.map((n, i) => n + (mine == i ? 1 : 0));
    const tot = v.reduce((a, b) => a + b, 0);
    $('#vote').innerHTML = VOTES[s.job].map((o, i) => `
      <button type="button" class="vopt${mine == i ? ' mine' : ''}" data-i="${i}" ${mine != null ? 'disabled' : ''} aria-pressed="${mine == i}">
        <i class="fillv" style="width:${mine != null ? Math.round(v[i] / tot * 100) : 0}%"></i>
        <span><em style="font-style:normal">${o}</em><strong>${mine != null ? Math.round(v[i] / tot * 100) + '%' : 'Vote'}</strong></span>
      </button>`).join('');
  }
  $('#vote').addEventListener('click', e => {
    const b = e.target.closest('.vopt'); if (!b || localStorage.getItem(vk) != null) return;
    localStorage.setItem(vk, b.dataset.i); renderVote(); UI.toast('Vote counted');
  });
  renderVote();

  /* ---------- the work engine ---------- */
  let tasks = [], shipped = [], uid = 0;
  const DUR = { you: [4.5, 7, 5], swarm: [13, 14, 10] };
  function addTask(title, by, input) {
    const t = { id: ++uid, title, by, input, st: 0, p: 0, d: DUR[by].map(x => x * (.75 + Math.random() * .5)) };
    by === 'you' ? tasks.unshift(t) : tasks.push(t);
    return t;
  }
  // keep the board busy with the swarm's own work
  function topUp() {
    const bg = tasks.filter(t => t.by === 'swarm').length;
    for (let i = bg; i < 6; i++) addTask(job.bg[Math.floor(Math.random() * job.bg.length)], 'swarm');
  }
  topUp();
  // start the board mid-flow: two tasks in each lane
  tasks.forEach((t, i) => { t.st = i % 3; t.p = Math.random() * .85; });
  for (let i = 0; i < 3; i++) shipped.push({ title: job.bg[(i * 3) % job.bg.length], by: 'swarm', id: ++uid });

  const gallery = $('#gallery');
  async function ship(t) {
    shipped.unshift(t); shipped = shipped.slice(0, 4);
    live.builds += 1;
    if (t.by === 'you') {
      const ph = document.createElement('article'); ph.className = 'out you';
      ph.innerHTML = `<div class="out-b"><span class="k">Your request</span><p class="h">Packing it up...</p></div>`;
      gallery.prepend(ph);
      const el = await OUT.make(s.job, t.input, s, 'you');
      ph.replaceWith(el);
      if (!RM) gsap.from(el, { y: 30, opacity: 0, duration: .6, ease: 'back.out(1.6)' });
      UI.toast('Shipped: ' + t.title);
    }
  }

  const cols = [...document.querySelectorAll('#board .col')];
  const who = t => t.by === 'you' ? `<img src="assets/bee-b.webp" alt="">you` : `<img src="assets/bee-a.webp" alt="">swarm`;
  function renderBoard() {
    [0, 1, 2].forEach(i => {
      const list = tasks.filter(t => t.st === i);
      cols[i].querySelector('i').textContent = list.length;
      cols[i].querySelector('div').innerHTML = list.slice(0, 5).map(t =>
        `<div class="task${t.by === 'you' ? ' you' : ''}"><p class="who">${who(t)}</p><p class="tt">${SW.esc(t.title)}</p><i class="pb" style="width:${Math.round(t.p * 100)}%"></i></div>`).join('');
    });
    cols[3].querySelector('i').textContent = SW.fmt(live.builds);
    cols[3].querySelector('div').innerHTML = shipped.map(t =>
      `<div class="task${t.by === 'you' ? ' you' : ''}"><p class="who">${who(t)}</p><p class="tt">${SW.esc(t.title)}</p></div>`).join('');
  }

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(.5, (now - last) / 1000); last = now;
    for (const t of [...tasks]) {
      t.p += dt / t.d[t.st];
      if (t.p >= 1) {
        t.p = 0; t.st++;
        if (t.st > 2) { tasks = tasks.filter(x => x !== t); ship(t); }
      }
    }
    topUp();
    renderBoard();
  }
  setInterval(() => { if (!document.hidden) tick(performance.now()); }, 250);
  renderBoard();

  $('#ask').addEventListener('submit', e => {
    e.preventDefault();
    const v = askIn.value.trim();
    if (v.length < 2) return UI.toast('Type a request first');
    if (tasks.filter(t => t.by === 'you').length >= 3) return UI.toast('The swarm is on 3 of your jobs. Give it a sec.');
    addTask(v, 'you', v);
    askIn.value = '';
    UI.toast('Sent. The planners picked it up.');
    renderBoard();
  });

  /* ---------- starting gallery: real outputs from the examples ---------- */
  (async () => {
    const ex = s.job === 'research' ? job.examples.slice(0, 1) : job.examples.slice(0, 2);
    for (const x of ex) gallery.appendChild(await OUT.make(s.job, x, s, 'swarm'));
  })();

  stats();
  // remember growth for your own swarms
  if (s.yours) addEventListener('pagehide', () => {
    const list = SW.mine(); const me = list.find(x => x.slug === s.slug);
    if (me) { Object.assign(me, { gpu: live.gpu, builds: live.builds, holders: live.holders, mcap: live.mcap, agents: live.agents }); localStorage.setItem('swarm.mine.v1', JSON.stringify(list)); }
  });
})();
