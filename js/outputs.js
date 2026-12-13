/* What a swarm ships, by job.
   template(kind, input, swarm) -> plain data the browser can make on its own (used when the AI job runner is not set up)
   render(output, swarm)        -> the card. Outputs are always stored as plain data and every string is escaped here,
                                   so nothing anyone types can inject HTML into someone else's page. */
window.OUT = (() => {
  const esc = s => SW.esc(s == null ? '' : s);
  const imgCache = {};
  const loadImg = src => imgCache[src] || (imgCache[src] = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }));
  const intent = text => 'https://x.com/intent/post?text=' + encodeURIComponent(text);
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const ART = { meme: 'assets/meme.webp', 'bee-a': 'assets/bee-a.webp', 'bee-b': 'assets/bee-b.webp', mega: 'assets/mega.webp', 'gpu-a': 'assets/gpu-a.webp',
                'box-a': 'assets/box-a.webp', rocket: 'assets/rocket.webp', research: 'assets/research.webp', 'hive-a': 'assets/hive-a.webp' };
  const ARTS = Object.keys(ART);

  /* ---------- free prompts in template mode ---------- */
  // "make a meme about the dev buying the dip" -> "the dev buying the dip"
  function gist(t, n = 90) {
    let v = String(t).trim().replace(/\s+/g, ' ');
    v = v.replace(/^(hey\s+|yo\s+)?(swarm[,:]?\s+)?(please\s+|pls\s+)?(can|could) you\s+/i, '')
         .replace(/^(make|create|build|write|draw|do|give me|generate|design|cook up|post)\s+(me\s+|us\s+)?((a|an|some|the|3|three)\s+)?(funny\s+|quick\s+|simple\s+|new\s+)?(memes?|apps?|tools?|games?|posts?|threads?|tweets?|reports?|sites?|pages?|websites?|calculators?)?\s*(about|for|that|of|on|where|which|with|saying)?\s*/i, '');
    v = v.replace(/^(please|pls)\s+/i, '');
    const first = v.split(/(?<=[.!?])\s/)[0];
    v = (first.length >= 8 ? first : v).replace(/[.!?]+$/, '');
    return (v || String(t)).slice(0, n);
  }
  // pick what to make from the words, among what the creator allows
  function guessKind(t, allowed, focus, ai) {
    const ok = k => allowed.includes(k) && (ai || k !== 'doc');
    const v = String(t).toLowerCase();
    const rules = [
      ['research', /[1-9A-HJ-NP-Za-km-z]{32,44}|\$[a-z0-9]{2,12}\b|\b(research|look up|lookup|check|analy[sz]e|chart|liquidity|holders of|how is .+ doing|price of|market cap)\b/],
      ['memes', /\b(meme|caption|image|picture|pic|funny)\b/],
      ['socials', /\b(post|posts|tweet|tweets|thread|reply|replies|x account|announce|caption for x)\b/],
      ['apps', /\b(app|tool|game|site|website|page|tracker|calculator|dashboard|widget|bot|generator|quiz|checker|counter|timer|leaderboard)\b/],
      ['doc', /\b(write|roadmap|plan|lore|story|guide|faq|explain|ideas|list|script|whitepaper|pitch|strategy|bio)\b/]
    ];
    for (const [k, re] of rules) if (re.test(v) && ok(k)) return k;
    if (ok(focus)) return focus;
    return allowed.find(ok) || 'socials';
  }
  function coinQuery(t, s) {
    const v = String(t);
    const mint = v.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/); if (mint) return mint[0];
    const tick = v.match(/\$([A-Za-z0-9]{2,12})\b/); if (tick) return tick[1];
    const w = v.trim().split(/\s+/);
    if (w.length <= 3) return v.trim();
    const stop = /^(research|look|up|check|analy[sz]e|the|a|an|coin|token|how|is|doing|today|for|me|on|of|about|please|pls|can|you|what|whats|price|chart|report|and|vs|compare|with|its|it|our|my)$/i;
    const cand = w.map(x => x.replace(/[^A-Za-z0-9]/g, '')).filter(x => x.length >= 2 && !stop.test(x));
    return cand[0] || s.ticker;
  }

  /* ---------- research: live DexScreener numbers (same ranking as the job runner) ---------- */
  async function researchData(q) {
    const v = String(q).trim().replace(/^\$/, '');
    const isMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
    let d;
    try {
      const r = await fetch('https://api.dexscreener.com/latest/dex/' + (isMint ? 'tokens/' : 'search?q=') + encodeURIComponent(v));
      d = await r.json();
    } catch { return { error: 'offline', query: v }; }
    const vol = p => (p.volume && p.volume.h24) || 0;
    let ps = (d.pairs || []).filter(p => p.liquidity && p.liquidity.usd > 0);
    if (ps.some(p => p.chainId === 'solana')) ps = ps.filter(p => p.chainId === 'solana');
    // group pools by token and pick the one people actually trade (fake pools show liquidity but no volume)
    const byTok = {};
    for (const p of ps) { const k = p.baseToken.address; (byTok[k] = byTok[k] || { v: 0, ps: [] }).v += vol(p); byTok[k].ps.push(p); }
    const exact = Object.values(byTok).filter(t => t.ps[0].baseToken.symbol.toLowerCase() === v.toLowerCase());
    const pool = (exact.length ? exact : Object.values(byTok)).sort((a, b) => b.v - a.v)[0];
    if (!pool || pool.v <= 0) return { error: 'none', query: v };
    const pair = pool.ps.sort((a, b) => vol(b) - vol(a))[0];
    const tx = (pair.txns && pair.txns.h24) || { buys: 0, sells: 0 };
    const out = {
      name: pair.baseToken.name, symbol: pair.baseToken.symbol, address: pair.baseToken.address, chain: pair.chainId,
      price: +pair.priceUsd || 0, ch24: pair.priceChange && pair.priceChange.h24 != null ? +pair.priceChange.h24 : null,
      mc: pair.marketCap || pair.fdv || 0, liq: pair.liquidity.usd, vol: vol(pair), buys: tx.buys || 0, sells: tx.sells || 0,
      ageD: pair.pairCreatedAt ? Math.max(0, Math.round((Date.now() - pair.pairCreatedAt) / 864e5)) : null,
      url: /^https:\/\/dexscreener\.com\//.test(pair.url || '') ? pair.url : ''
    };
    out.notes = notesFor(out);
    return out;
  }
  function notesFor(o) {
    const n = [];
    if (o.mc && o.liq) { const r = o.liq / o.mc; n.push(r < .05 ? 'Liquidity is thin for its size, so big sells move price a lot.' : r > .15 ? 'Liquidity is deep for its size.' : 'Liquidity looks normal for its size.'); }
    if (o.mc && o.vol != null) { const t = o.vol / o.mc; n.push(t > 1 ? 'Trading volume is higher than its market cap today, very active.' : t > .2 ? 'Steady trading today.' : 'Quiet day for trading.'); }
    if (o.buys + o.sells > 0) { const bs = o.buys / (o.buys + o.sells); n.push(bs > .58 ? 'More buys than sells in the last 24h.' : bs < .42 ? 'More sells than buys in the last 24h.' : 'Buys and sells are roughly even.'); }
    if (o.ageD != null) n.push(o.ageD < 2 ? 'The pool is brand new.' : `The pool is ${o.ageD} days old.`);
    return n.join(' ');
  }

  /* ---------- templates (browser-made outputs) ---------- */
  const POSTS = [
    t => `gm. ${t}. the swarm keeps building.`,
    t => `${cap(t)}\n\nevery trade buys GPU time. every GPU hour ships something.`,
    t => `update from the hive: ${t}.`,
    t => `${t}? the bees already shipped it.`,
    t => `no roadmap, just a swarm. ${t}.`,
    t => `holders asked, the swarm delivered: ${t}.`
  ];
  async function template(kind, input, s) {
    const raw = String(input).trim(), t = gist(raw);
    if (kind === 'memes') return { caption: t.slice(0, 90), art: ARTS[SW.hash(t) % 7] };
    if (kind === 'research') { const d = await researchData(coinQuery(raw, s)); return d; }
    if (kind === 'socials' || kind === 'doc') {
      const topic = t.replace(/[.!]+$/, ''), st = SW.hash(topic) % POSTS.length;
      return { topic, posts: [0, 2, 4].map(i => POSTS[(st + i) % POSTS.length](topic) + ` $${s.ticker}`) };
    }
    const words = t.replace(/^(an?|the)\s+/i, '').split(/\s+/).slice(0, 5).join(' ');
    const solanaRaw = raw;
    const solana = /coin|token|pump|wallet|sol|holder|chart|trade|curve|mint/i.test(solanaRaw);
    const feats = [solana ? 'Live Solana data' : 'Works offline', 'Built for phones first', 'Share card for X', 'Free, no wallet needed', 'Loads in under a second', 'Dark and light mode'];
    return { title: cap(words), features: [0, 1, 2].map(i => feats[(SW.hash(t) + i * 2) % feats.length]), summary: '' };
  }

  /* ---------- memes are drawn from their data, so every visitor sees the same image ---------- */
  function wrap(g, text, maxW) {
    const words = text.split(/\s+/), lines = []; let line = '';
    for (const w of words) { const tt = line ? line + ' ' + w : w; if (g.measureText(tt).width > maxW && line) { lines.push(line); line = w; } else line = tt; }
    if (line) lines.push(line);
    return lines;
  }
  async function drawMeme(caption, artKey, s) {
    const S = 1080, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    try { await document.fonts.load('700 90px Fredoka'); } catch {}
    const [sky, cloud, art] = await Promise.all([loadImg('assets/sky.webp'), loadImg('assets/cloud-a.webp'), loadImg(ART[artKey] || ART.meme)]);
    const k = Math.max(S / sky.width, S / sky.height);
    g.drawImage(sky, (S - sky.width * k) / 2, S - sky.height * k, sky.width * k, sky.height * k);
    g.drawImage(cloud, -120, S - 260, 760, 760 * cloud.height / cloud.width);
    g.drawImage(cloud, 520, S - 230, 700, 700 * cloud.height / cloud.width);
    const aw = 640, ah = aw * art.height / art.width, ay = Math.max(330, S - ah - 120);
    g.save(); g.shadowColor = 'rgba(10,60,120,.28)'; g.shadowBlur = 40; g.shadowOffsetY = 24;
    g.drawImage(art, (S - aw) / 2, ay, aw, ah); g.restore();
    const text = caption.trim().toLowerCase();
    let size = 96; g.font = `700 ${size}px Fredoka`;
    let lines = wrap(g, text, S - 140);
    while (lines.length > 3 && size > 56) { size -= 8; g.font = `700 ${size}px Fredoka`; lines = wrap(g, text, S - 140); }
    g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
    lines.slice(0, 4).forEach((l, i) => {
      const y = 70 + i * size * 1.05;
      g.lineWidth = size * .2; g.strokeStyle = '#0f2238'; g.strokeText(l, S / 2, y);
      g.fillStyle = '#ffffff'; g.fillText(l, S / 2, y);
    });
    g.font = '700 30px Fredoka'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(15,34,56,.55)'; g.fillText('$' + s.ticker + ' · made by the swarm', S - 36, S - 34);
    return c.toDataURL('image/png');
  }

  /* ---------- cards ---------- */
  const usd = n => n == null || !isFinite(n) ? 'n/a' : SW.money(+n);
  const price = p => { p = +p; if (!p) return 'n/a'; return p >= 1 ? '$' + p.toFixed(2) : '$' + p.toPrecision(3); };
  function head(o, label) {
    const who = o.example ? 'Example' : o.by === 'you' ? 'Your request' : o.byOwner ? 'From the creator' : 'Shipped';
    const ai = o.engine === 'ai' ? ' <span class="ai-tag">AI</span>' : '';
    const rep = o.id && !o.example && Store.mode === 'cloud' ? `<button type="button" class="out-rep" data-report="${esc(o.id)}">Report</button>` : '';
    return `<div class="out-meta"><span class="k">${who} · ${label}${ai}</span>${rep}</div>`;
  }
  const asked = o => o.input && !o.example ? `<p class="asked">Asked: ${esc(String(o.input).slice(0, 220))}</p>` : '';
  const tweak = o => o.id && !o.example ? `<button type="button" class="mini" data-tweak="${esc(o.id)}">Change this</button>` : '';
  function docBody(b) {
    // plain text with line breaks and "- " bullets -> safe HTML
    const lines = esc(String(b || '')).split(/\n/);
    let html = '', list = false;
    for (const l of lines) {
      const m = l.match(/^\s*[-•*]\s+(.*)/);
      if (m) { if (!list) { html += '<ul>'; list = true; } html += `<li>${m[1]}</li>`; continue; }
      if (list) { html += '</ul>'; list = false; }
      if (l.trim()) html += `<p>${l}</p>`;
    }
    return html + (list ? '</ul>' : '');
  }

  async function render(o, s) {
    const el = document.createElement('article');
    el.className = 'out' + (o.by === 'you' ? ' you' : '');
    if (o.id) el.dataset.id = o.id;
    const d = o.data || {};
    try {
      if (o.kind === 'memes') {
        const caption = String(d.caption || o.input || '').slice(0, 120);
        const url = await drawMeme(caption, d.art, s);
        el.innerHTML = `
          <img class="out-img" src="${url}" alt="Meme: ${esc(caption)}">
          <div class="out-b">${head(o, 'meme')}
            <p class="h">${esc(caption)}</p>
            ${d.note ? `<p>${esc(d.note)}</p>` : ''}${o.engine === 'ai' ? asked(o) : ''}
            <div class="out-acts">
              <a class="mini" href="${url}" download="${esc(s.ticker.toLowerCase())}-meme.png">Download</a>
              <a class="mini" href="${intent(caption + ' $' + s.ticker)}" target="_blank" rel="noopener">Post on X</a>
              ${tweak(o)}
            </div>
          </div>`;
      } else if (o.kind === 'research') {
        if (d.error) {
          el.innerHTML = `<div class="out-b">${head(o, 'research')}<p class="h">No report for "${esc(d.query || o.input)}"</p>
            <p>${d.error === 'offline' ? 'Could not reach DexScreener right now. Try again in a minute.' : 'Nothing actively traded matched that name, ticker or address. Try the exact ticker or paste the mint address.'}</p></div>`;
        } else {
          const ch = d.ch24;
          const flags = Array.isArray(d.flags) && d.flags.length ? `<ul class="flags">${d.flags.slice(0, 4).map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : '';
          el.innerHTML = `
            <div class="out-b">${head(o, 'research')}
              <p class="h">${esc(d.name)} ($${esc(d.symbol)})</p>
              <div class="kv">
                <div><span>Price</span><b>${price(d.price)}</b></div>
                <div><span>24h</span><b class="${ch >= 0 ? 'up' : 'down'}">${ch == null ? 'n/a' : (ch >= 0 ? '+' : '') + (+ch).toFixed(1) + '%'}</b></div>
                <div><span>Market cap</span><b>${usd(d.mc)}</b></div>
                <div><span>Liquidity</span><b>${usd(d.liq)}</b></div>
                <div><span>24h volume</span><b>${usd(d.vol)}</b></div>
                <div><span>24h buys / sells</span><b>${SW.fmt(d.buys || 0)} / ${SW.fmt(d.sells || 0)}</b></div>
              </div>
              <p>${esc(d.summary || d.notes || '')}</p>
              ${flags}
              <p style="font-size:12px;color:var(--ink-3)">Numbers from DexScreener when the report ran. Not advice.</p>
              ${asked(o)}
              <div class="out-acts">${d.url ? `<a class="mini" href="${esc(d.url)}" target="_blank" rel="noopener">Open chart</a>` : ''}${tweak(o)}</div>
            </div>`;
        }
      } else if (o.kind === 'socials') {
        const posts = (Array.isArray(d.posts) ? d.posts : []).slice(0, 8).map(p => String(p).slice(0, 400));
        el.innerHTML = `
          <div class="out-b">${head(o, posts.length + (posts.length === 1 ? ' post' : ' posts'))}
            <p class="h">${esc(cap(String(d.topic || o.input || '')).slice(0, 120))}</p>
            ${posts.map(p => `<div class="post"><span>${esc(p).replace(/\n/g, '<br>')}</span>
              <div class="out-acts" style="margin:0"><button type="button" class="mini" data-copy="${esc(p)}">Copy</button><a class="mini" href="${intent(p)}" target="_blank" rel="noopener">Post on X</a></div></div>`).join('')}
            ${tweak(o) ? `<div class="out-acts">${tweak(o)}</div>` : ''}
          </div>`;
      } else if (o.kind === 'doc') {
        const secs = (Array.isArray(d.sections) ? d.sections : []).slice(0, 8);
        const plain = [d.title, d.summary, ...secs.map(x => x.heading + '\n' + x.body)].filter(Boolean).join('\n\n');
        el.classList.add('doc');
        el.innerHTML = `
          <div class="out-b">${head(o, 'write-up')}
            <p class="h">${esc(String(d.title || o.input || '').slice(0, 80))}</p>
            ${d.summary ? `<p class="doc-sum">${esc(d.summary)}</p>` : ''}
            <div class="doc-body">${secs.map(x => `<h4>${esc(String(x.heading || '').slice(0, 80))}</h4>${docBody(String(x.body || '').slice(0, 1800))}`).join('')}</div>
            <button type="button" class="doc-more">Read all</button>
            ${asked(o)}
            <div class="out-acts"><button type="button" class="mini" data-copy="${esc(plain)}">Copy</button>${tweak(o)}</div>
          </div>`;
      } else {
        const title = String(d.title || o.input || 'App').slice(0, 60);
        const feats = (Array.isArray(d.features) ? d.features : []).slice(0, 4);
        const live = typeof d.html_url === 'string' && /^https:\/\/[^\s"<>]+\/storage\/v1\/object\/public\/swarm-apps\//.test(d.html_url);
        el.innerHTML = `
          <div class="appwin" aria-hidden="true"><div class="bar3"><i></i><i></i><i></i></div>
            <div class="body"><b>${esc(title)}</b><div class="ln" style="width:86%"></div><div class="ln" style="width:64%"></div><div class="ln" style="width:72%"></div><span class="btn">${live ? 'Open' : 'Preview'}</span></div>
          </div>
          <div class="out-b">${head(o, 'app')}
            <p class="h">${esc(title)}</p>
            ${d.summary ? `<p>${esc(d.summary)}</p>` : ''}
            <p>${feats.map(esc).join(' · ')}</p>
            ${asked(o)}
            ${live ? `<div class="out-acts"><button type="button" class="mini hon" data-app="${esc(d.html_url)}" data-title="${esc(title)}">Open app</button>${tweak(o)}</div>`
                   : `<p style="font-size:12px;color:var(--ink-3)">Preview build. Live app builds turn on when the AI job runner is connected.</p>${tweak(o) ? `<div class="out-acts">${tweak(o)}</div>` : ''}`}
          </div>`;
      }
    } catch (e) {
      el.innerHTML = `<div class="out-b">${head(o, o.kind)}<p class="h">${esc(o.input)}</p><p>Could not draw this one.</p></div>`;
    }
    return el;
  }

  /* ---------- shared clicks: copy, report, open app ---------- */
  document.addEventListener('click', async e => {
    const more = e.target.closest('.doc-more');
    if (more) { const card = more.closest('.out'); card.classList.toggle('open'); more.textContent = card.classList.contains('open') ? 'Show less' : 'Read all'; return; }
    const c = e.target.closest('[data-copy]');
    if (c) return navigator.clipboard.writeText(c.dataset.copy).then(() => UI.toast('Copied'), () => UI.toast('Copy failed'));
    const r = e.target.closest('[data-report]');
    if (r && window.__swarm) {
      const why = prompt('What is wrong with this? (spam, scam, offensive, stolen art...)');
      if (why == null) return;
      await Store.report(window.__swarm, r.dataset.report, why);
      r.textContent = 'Reported'; r.disabled = true;
      return UI.toast('Thanks. We will take a look.');
    }
    const a = e.target.closest('[data-app]');
    if (a) {
      let box = document.querySelector('.appframe');
      if (!box) {
        box = document.createElement('div'); box.className = 'appframe'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
        box.innerHTML = '<div class="box"><div class="top"><b></b><button type="button" class="mini" data-close>Close</button></div><iframe sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" title="App built by the swarm"></iframe></div>';
        document.body.appendChild(box);
        box.addEventListener('click', ev => { if (ev.target === box || ev.target.closest('[data-close]')) { box.classList.remove('on'); box.querySelector('iframe').srcdoc = ''; } });
      }
      box.querySelector('b').textContent = a.dataset.title;
      box.querySelector('iframe').srcdoc = '<p style="font:16px sans-serif;padding:20px">Loading...</p>';
      box.classList.add('on');
      try {
        const html = await (await fetch(a.dataset.app)).text();
        // sandboxed: scripts run, but with no access to this site, its storage or cookies
        box.querySelector('iframe').srcdoc = html;
      } catch { box.querySelector('iframe').srcdoc = '<p style="font:16px sans-serif;padding:20px">Could not load this app.</p>'; }
    }
  });

  return { template, render, researchData, ARTS, gist, guessKind, coinQuery };
})();
