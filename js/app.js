/* Full-screen page for one app a swarm built: app.html?o=<output id>. This is the link people share. */
(async () => {
  const $ = s => document.getElementById(s);
  const id = (new URLSearchParams(location.search).get('o') || '').slice(0, 80);
  const frame = $('frame');
  const fail = (title, text) => {
    frame.hidden = true;
    $('abName').textContent = 'App not found';
    $('msg').hidden = false;
    $('msg').innerHTML = `<img src="assets/box-a.webp" alt=""><h2>${SW.esc(title)}</h2><p>${SW.esc(text)}</p><a class="pill pill-honey pill-lg" href="explore.html">See every swarm</a>`;
  };

  const exKey = new URLSearchParams(location.search).get('ex');
  if (exKey && OUT.SHOWCASE[exKey]) {
    const slug = (new URLSearchParams(location.search).get('s') || '').slice(0, 40);
    const s = (slug ? await Store.getSwarm(slug).catch(() => null) : null) || { name: 'swarm', ticker: 'SWARM', slug: 'swarm', job: 'apps' };
    window.__swarm = s;
    const sc = OUT.SHOWCASE[exKey];
    document.title = `${sc.title} · built by a swarm`;
    $('abName').textContent = sc.title;
    $('abBy').textContent = s.slug === 'swarm' && !slug ? 'Example build by the swarm' : `Example build · $${s.ticker} swarm`;
    $('abPfp').innerHTML = s.image ? `<img src="${SW.esc(s.image)}" alt="${SW.esc(s.name)} logo">` : `<img src="${SW.JOBS[s.job] ? SW.JOBS[s.job].art : SW.JOBS.apps.art}" alt="">`;
    $('abCoin').href = $('abOpen').href = slug ? 'swarm.html?s=' + encodeURIComponent(s.slug) : 'launch.html';
    if (!slug) $('abOpen').textContent = 'Launch a swarm';
    $('abShare').addEventListener('click', async () => {
      const url = location.href, text = `${sc.title}, built by a swarm`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ url, text }); } catch {} return; }
      try { await navigator.clipboard.writeText(url); UI.toast('Link copied'); } catch { prompt('Copy this link', url); }
    });
    return OUT.mountApp(frame, `examples/${exKey}.html`, s, OUT.exOid(exKey, s));
  }

  const o = id ? await Store.getOutput(id).catch(() => null) : null;
  if (!o || o.kind !== 'apps' || !o.data || !OUT.isAppUrl(o.data.html_url)) {
    return fail('This app is not here', Store.mode === 'local'
      ? 'Demo apps live in the browser that made them, so this link only works there.'
      : 'It may have been removed by its creator, or the link has a typo.');
  }
  const s = o.swarmId ? await Store.getSwarmById(o.swarmId).catch(() => null) : (o.slug ? await Store.getSwarm(o.slug).catch(() => null) : null);
  if (!s) return fail('This app is not here', 'Its swarm may have been removed.');
  window.__swarm = s;

  const title = String(o.data.title || o.input || 'App').slice(0, 60);
  document.title = `${title} · $${s.ticker} swarm`;
  $('abName').textContent = title;
  $('abBy').textContent = `Built by the $${s.ticker} swarm`;
  $('abPfp').innerHTML = s.image ? `<img src="${SW.esc(s.image)}" alt="${SW.esc(s.name)} logo">` : `<img src="${SW.JOBS[s.job].art}" alt="">`;
  $('abCoin').href = $('abOpen').href = 'swarm.html?s=' + encodeURIComponent(s.slug);

  $('abShare').addEventListener('click', async () => {
    const url = location.href, text = `${title}, built by the $${s.ticker} swarm`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ url, text }); } catch {} return; }
    try { await navigator.clipboard.writeText(url); UI.toast('Link copied'); } catch { prompt('Copy this link', url); }
  });

  await OUT.mountApp(frame, o.data.html_url, s, o.id);
})();
