(async () => {
  UI.nav('');
  const $ = s => document.querySelector(s);
  const slug = (new URLSearchParams(location.search).get('s') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  const hashKey = (location.hash.match(/k=([a-z0-9]+)/i) || [])[1] || '';
  if (hashKey) history.replaceState(null, '', location.pathname + location.search);   // keep the key out of the address bar

  const s = slug ? await Store.getSwarm(slug).catch(() => null) : null;
  if (!s || s.example) {
    $('#main').innerHTML = `<div class="notfound"><img src="assets/research.webp" alt=""><h2>Swarm not found</h2>
      <p>Check the link, or open the private edit link you saved at launch.</p><a class="pill pill-honey pill-lg" href="explore.html">See every swarm</a></div>`;
    return;
  }
  $('#mT').textContent = 'Edit ' + s.name;
  $('#view').href = 'swarm.html?s=' + s.slug;
  document.title = `Edit ${s.name} · $SWARM`;

  let key = hashKey || Store.myKey(s.slug);
  async function unlock(k) {
    if (!(await Store.checkKey(s.slug, k).catch(() => false))) return false;
    key = k; Store.setKey(s.slug, k);
    $('#gate').hidden = true; $('#mf').hidden = false;
    fill();
    return true;
  }
  if (!(await unlock(key))) {
    $('#gate').hidden = false;
    if (hashKey) UI.toast('That edit link is not valid');
    $('#keyForm').addEventListener('submit', async e => {
      e.preventDefault();
      if (!(await unlock($('#keyIn').value.trim()))) UI.toast('Wrong edit key');
    });
    return;
  }

  const st = { logo: null, banner: null, removeBanner: false };
  function fill() {
    $('#dropImg').innerHTML = s.image ? `<img src="${SW.esc(s.image)}" alt="Current coin image">` : `<img class="ph" src="${SW.JOBS[s.job].art}" alt="">`;
    if (s.banner) { $('#dropB').classList.add('has'); $('#bnPrev').insertAdjacentHTML('afterbegin', `<img src="${SW.esc(s.banner)}" alt="Current banner">`); $('#bnX').hidden = false; }
    $('#desc').value = s.desc; $('#mission').value = s.mission;
    $('#tweet').value = s.tweet; $('#x').value = s.x; $('#tg').value = s.tg; $('#web').value = s.web;
    $('#paused').checked = !!s.paused;
    $('#who').textContent = `$${s.ticker} · ${SW.JOBS[s.job].label}`;
    if (Store.mode === 'cloud') {
      $('#keyPanel').hidden = false;
      $('#keyLink').value = location.origin + location.pathname + '?s=' + s.slug + '#k=' + key;
    }
  }
  $('#copyKey').addEventListener('click', () => navigator.clipboard.writeText($('#keyLink').value).then(() => UI.toast('Copied. Keep it private.'), () => UI.toast('Copy failed')));

  Picker.attach($('#drop'), { w: 512, h: 512, round: true, primary: true, onChange(blob, url) { st.logo = blob; $('#dropImg').innerHTML = `<img src="${url}" alt="New coin image">`; } });
  Picker.attach($('#dropB'), { w: 1500, h: 500, onChange(blob, url) {
    st.banner = blob; st.removeBanner = false; $('#dropB').classList.add('has');
    [...$('#bnPrev').querySelectorAll('img')].forEach(i => i.remove());
    $('#bnPrev').insertAdjacentHTML('afterbegin', `<img src="${url}" alt="New banner">`); $('#bnX').hidden = false;
  } });
  $('#bnX').addEventListener('click', () => {
    st.banner = null; st.removeBanner = true; $('#dropB').classList.remove('has');
    [...$('#bnPrev').querySelectorAll('img')].forEach(i => i.remove()); $('#bnX').hidden = true;
  });

  const setErr = (id, msg) => { $('#e-' + id).textContent = msg || ''; $('#' + id).classList.toggle('bad', !!msg); };
  $('#mf').addEventListener('submit', async e => {
    e.preventDefault();
    const L = { tweet: UI.parse.tweet($('#tweet').value), x: UI.parse.x($('#x').value), tg: UI.parse.tg($('#tg').value), web: UI.parse.web($('#web').value) };
    let ok = true;
    for (const k in L) { setErr(k, L[k].ok ? '' : 'Check this link'); ok = ok && L[k].ok; }
    if (!ok) return UI.toast('Fix the highlighted links');
    const btn = $('#save'); btn.disabled = true; btn.textContent = 'Saving...';
    try {
      const patch = { desc: $('#desc').value.trim(), mission: $('#mission').value.trim(), tweet: L.tweet.url, x: L.x.url, tg: L.tg.url, web: L.web.url, paused: $('#paused').checked };
      if (st.logo) patch.image = await Store.uploadImage(st.logo);
      if (st.banner) patch.banner = await Store.uploadImage(st.banner);
      else if (st.removeBanner) patch.banner = '';
      await Store.update(s.slug, key, patch);
      Object.assign(s, patch); st.logo = null; st.banner = null; st.removeBanner = false;
      UI.toast('Saved');
    } catch (er) { UI.toast(er.message || 'Could not save'); }
    btn.disabled = false; btn.textContent = 'Save changes';
  });
})();
