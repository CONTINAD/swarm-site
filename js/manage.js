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

  const st = { logo: null, banner: null, removeBanner: false };
  let kinds = new Set(SW.ALL_KINDS);
  function renderKinds() {
    $('#kinds').innerHTML = SW.ALL_KINDS.map(k => { const K = SW.KINDS[k], on = kinds.has(k);
      return `<button type="button" class="kp${on ? ' on' : ''}" data-k="${k}" aria-pressed="${on}"><img src="${K.art}" alt=""><b>${K.label}</b><span>${K.hint}${K.ai ? ' · needs AI' : ''}</span></button>`; }).join('');
  }
  function briefCount() { const n = $('#brief').value.length; $('#briefN').textContent = n > 1200 ? `${1500 - n} left` : ''; }
  function fill() {
    $('#dropImg').innerHTML = s.image ? `<img src="${SW.esc(s.image)}" alt="Current coin image">` : `<img class="ph" src="${SW.JOBS[s.job].art}" alt="">`;
    if (s.banner) { $('#dropB').classList.add('has'); $('#bnPrev').insertAdjacentHTML('afterbegin', `<img src="${SW.esc(s.banner)}" alt="Current banner">`); $('#bnX').hidden = false; }
    $('#desc').value = s.desc; $('#mission').value = s.mission;
    $('#tweet').value = s.tweet; $('#x').value = s.x; $('#tg').value = s.tg; $('#web').value = s.web;
    $('#paused').checked = !!s.paused;
    // brain
    $('#brief').value = s.brief || '';
    $('#focus').innerHTML = Object.values(SW.JOBS).map(j => `<option value="${j.key}"${j.key === s.job ? ' selected' : ''}>${j.label}</option>`).join('');
    kinds = new Set(s.kinds && s.kinds.length ? s.kinds : SW.ALL_KINDS); renderKinds();
    const pr = (s.prompts || []).concat(Array(6).fill('')).slice(0, 6);
    $('#prompts').innerHTML = pr.map((v, i) => `<input maxlength="90" aria-label="Prompt idea ${i + 1}" placeholder="${i === 0 ? SW.JOBS[s.job].examples[0] : ''}" value="${SW.esc(v)}">`).join('');
    document.querySelector(`input[name=who][value="${s.who === 'owner' ? 'owner' : 'all'}"]`).checked = true;
    $('#auto').value = String(s.auto || 0);
    Store.aiReady().then(on => { if (on) $('#autoNote').textContent = 'Each run is one job and counts toward the daily limit.'; });
    briefCount();
    $('#who').textContent = `$${s.ticker} · ${SW.JOBS[s.job].label}`;
    if (Store.mode === 'cloud') {
      $('#keyPanel').hidden = false;
      $('#keyLink').value = location.origin + location.pathname + '?s=' + s.slug + '#k=' + key;
    }
  }
  $('#brief').addEventListener('input', briefCount);
  $('#kinds').addEventListener('click', e => {
    const b = e.target.closest('.kp'); if (!b) return;
    const k = b.dataset.k;
    if (kinds.has(k)) { if (kinds.size === 1) return UI.toast('Keep at least one'); kinds.delete(k); } else kinds.add(k);
    renderKinds();
  });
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
      const patch = { desc: $('#desc').value.trim(), mission: $('#mission').value.trim(), tweet: L.tweet.url, x: L.x.url, tg: L.tg.url, web: L.web.url, paused: $('#paused').checked,
        brief: $('#brief').value.trim(), kinds: SW.ALL_KINDS.filter(k => kinds.has(k)), job: $('#focus').value,
        prompts: [...$('#prompts').querySelectorAll('input')].map(i => i.value.trim()).filter(v => v.length >= 2),
        who: document.querySelector('input[name=who]:checked').value, auto: +$('#auto').value };
      if (st.logo) patch.image = await Store.uploadImage(st.logo);
      if (st.banner) patch.banner = await Store.uploadImage(st.banner);
      else if (st.removeBanner) patch.banner = '';
      await Store.update(s.slug, key, patch);
      Object.assign(s, patch); st.logo = null; st.banner = null; st.removeBanner = false;
      $('#who').textContent = `$${s.ticker} · ${SW.JOBS[s.job].label}`;
      UI.toast('Saved');
    } catch (er) { UI.toast(er.message || 'Could not save'); }
    btn.disabled = false; btn.textContent = 'Save changes';
  });

  // unlock last, once every handler above is in place
  if (!(await unlock(key))) {
    $('#gate').hidden = false;
    if (hashKey) UI.toast('That edit link is not valid');
    $('#keyForm').addEventListener('submit', async e => {
      e.preventDefault();
      if (!(await unlock($('#keyIn').value.trim()))) UI.toast('Wrong edit key');
    });
  }
})();
