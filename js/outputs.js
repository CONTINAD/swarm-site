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
      chg: ['m5', 'h1', 'h6', 'h24'].map(k => pair.priceChange && pair.priceChange[k] != null ? +pair.priceChange[k] : null),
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
  // demo-mode posts: hand-written lines in the swarm's voice, picked by what the topic is about
  const POST_BANK = {
    milestone: [
      t => `${t}.\n\nno ads, no paid shills. the swarm kept shipping and people kept showing up.`,
      t => `${t} and the bees didn't even look up from their keyboards`,
      t => `${t}. every one of you is paying for GPU hours right now. thank you, genuinely.`
    ],
    gm: [
      t => `gm. the swarm shipped while you slept. go look at the gallery`,
      t => `gm. coffee for you, GPU hours for the bees`,
      t => `gm to everyone who asked the swarm for something yesterday. it's built. go use it`
    ],
    build: [
      t => `${t}: in the works.\n\nholders asked, planners split it up, builders are on it, testers are waiting.`,
      t => `most coins have a roadmap. we have a queue. ${t} is next`,
      t => `the swarm doesn't do "soon". ${t} ships when it passes testing, and testing is fast`
    ],
    market: [
      t => `chart does whatever it does. the swarm builds either way`,
      t => `red day, green day. the GPUs don't check the chart`,
      t => `volume is volume. every trade buys the bees more GPU time`
    ],
    any: [
      t => `${t}.\n\nwhat should the swarm build about it? reply with ideas. the best one becomes the next job`,
      t => `quick one on ${t}:\n\nholders tell the swarm what to make. it plans, builds, tests and ships it on the page. that's the whole thing`,
      t => `${t}. the bees have been told.`
    ]
  };
  const postKind = t => /\b(\d[\d,.]*k?\s*(holders?|members?)|holders?|milestone|ath|anniversary|community)\b/i.test(t) ? 'milestone'
    : /\b(gm|good morning|morning|gn)\b/i.test(t) ? 'gm'
    : /\b(build|built|ship|shipped|next|launch|app|tool|game|update|roadmap|feature|drop)\b/i.test(t) ? 'build'
    : /\b(price|chart|dip|pump|dump|red|green|candle|market|volume|mc|market cap)\b/i.test(t) ? 'market' : 'any';
  function demoPosts(topic, ticker) {
    const k = postKind(topic), st = SW.hash(topic || 'x'), bank = POST_BANK[k];
    const pool = [0, 1, 2].map(i => bank[(st + i) % bank.length]);
    if (k === 'milestone' || k === 'build') pool[2] = POST_BANK.any[st % 3]; // topic lines read well after these; gm and market lines stand alone
    return pool.map(f => f(topic || 'the swarm') + ` $${ticker}`);
  }

  /* ---------- example builds: real, playable apps made on the same window.swarm toolkit a live swarm gets ---------- */
  const SHOWCASE = {
    tap: { title: 'Tap Swarm', summary: 'A 30 second arcade game. Catch bees, dodge wasps, chain combos, then post your score to a leaderboard every holder shares.', features: ['Shared leaderboard', 'Combos and gold bees', 'Saves your best'],
      kw: /\b(game|play|arcade|tap|click|score|leaderboard|race|dodge|catch|flappy|runner|shooter|snake|clicker)\b/i },
    pulse: { title: 'Price Pulse', summary: 'Live price, market cap, liquidity and a 24 hour line for any Solana coin, plus a watchlist that remembers you.', features: ['Live DexScreener data', 'Watchlist', 'Copy a summary'],
      kw: /\b(price|chart|track|tracker|watch|watchlist|alert|market|monitor|dashboard|volume|liquidity|heatmap|ticker)\b/i },
    bag: { title: 'Bag Card', summary: 'Turn your entry and today\'s market cap into a clean card worth posting on X. Pulls the live market cap for you.', features: ['Live market cap', '3 card styles', 'Save as image'],
      kw: /\b(pnl|bag|card|profit|gains?|flex|multiplier|entry|share ?card|banner|meme ?maker|generator)\b/i },
    board: { title: 'Hive Board', summary: 'Holders post ideas for what the swarm builds next and vote them up. The top idea is the next job.', features: ['Post and vote', 'Top and new', 'One vote per idea'],
      kw: /\b(vote|voting|poll|ideas?|suggest|board|community|guestbook|wall|feedback|roadmap|forum|chat)\b/i },
    curve: { title: 'Curve Lab', summary: 'A bonding curve you can play with. Buy, sell, let the crowd trade, and watch a launch fill up and migrate. Pretend SOL only.', features: ['Real curve maths', 'Crowd mode', 'Your bag and profit'],
      kw: /\b(curve|bonding|simulat\w*|launch|pump|migrat\w*|graduat\w*|calculator|sim)\b/i }
  };
  const SHOW_KEYS = Object.keys(SHOWCASE);
  const showcaseFor = raw => SHOW_KEYS.find(k => SHOWCASE[k].kw.test(raw)) || SHOW_KEYS[SW.hash(String(raw)) % SHOW_KEYS.length];
  const isShowcaseUrl = u => typeof u === 'string' && /^examples\/(tap|pulse|bag|board|curve)\.html$/.test(u);
  const showcaseData = (key, extra) => ({ title: SHOWCASE[key].title, summary: SHOWCASE[key].summary, features: SHOWCASE[key].features, showcase: key, ...extra });

  async function template(kind, input, s) {
    const raw = String(input).trim(), t = gist(raw);
    if (kind === 'memes') return { caption: t.slice(0, 90), art: ARTS[SW.hash(t) % 7] };
    if (kind === 'research') { const d = await researchData(coinQuery(raw, s)); return d; }
    if (kind === 'socials' || kind === 'doc') {
      const topic = t.replace(/[.!]+$/, '');
      return { topic, posts: demoPosts(topic, s.ticker), demo: true };
    }
    // demo mode can't build new code, so it shows the closest real example build (and says so on the card)
    return showcaseData(showcaseFor(raw), { demo: true });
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
    const ai = (o.engine === 'ai' ? ' <span class="ai-tag">AI</span>' : '') + (o.pinned ? ' <span class="pin-tag">Pinned</span>' : '') + (o.parent ? ' <span class="chg-tag">Changed</span>' : '');
    const rep = o.id && !o.example && Store.mode === 'cloud' ? `<button type="button" class="out-rep" data-report="${esc(o.id)}">Report</button>` : '';
    // the creator's own tools sit up here, quiet, next to Report
    const S = window.__swarm, own = o.id && !o.example && S && S.__owner
      ? `<button type="button" class="out-rep" data-own="${o.pinned ? 'unpin' : 'pin'}" data-id="${esc(o.id)}">${o.pinned ? 'Unpin' : 'Pin'}</button><button type="button" class="out-rep" data-own="hide" data-id="${esc(o.id)}">Hide</button>` : '';
    return `<div class="out-meta"><span class="k">${who} · ${label}${ai}</span><span class="out-tools">${own}${rep}</span></div>`;
  }
  const asked = o => o.input && !o.example ? `<p class="asked">Asked: ${esc(String(o.input).slice(0, 220))}</p>` : '';
  const tweak = o => o.id && !o.example ? `<button type="button" class="mini" data-tweak="${esc(o.id)}">Change this</button>` : '';
  // the action row every real output gets: change it, share it, and (for the creator) pin or hide it
  const exUrl = (key, s) => `app.html?ex=${key}&s=${encodeURIComponent(s.slug)}`;
  const shareUrl = (o, s) => new URL(o.kind === 'apps' && o.data && o.data.showcase && SHOWCASE[o.data.showcase] ? exUrl(o.data.showcase, s)
    : o.kind === 'apps' && o.data && o.data.html_url ? `app.html?o=${o.id}` : `swarm.html?s=${s.slug}&o=${o.id}`, location.href).href;
  function more(o, s) {
    if (!o.id || o.example) return '';
    return tweak(o) + `<button type="button" class="mini" data-share="${esc(shareUrl(o, s))}">Share</button>`;
  }
  // only app builds the job runner stored in the swarm-apps bucket ever run
  const isAppUrl = u => typeof u === 'string' && /^https:\/\/[^\s"<>]+\/storage\/v1\/object\/public\/swarm-apps\//.test(u);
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
    el.className = 'out' + (o.by === 'you' ? ' you' : '') + (o.pinned ? ' pinned' : '');
    if (o.id && !o.example) el.dataset.oid = o.id;
    el.dataset.kind = o.kind;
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
              ${more(o, s)}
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
              <div class="out-acts">${d.url ? `<a class="mini" href="${esc(d.url)}" target="_blank" rel="noopener">Open chart</a>` : ''}${more(o, s)}</div>
            </div>`;
        }
      } else if (o.kind === 'socials') {
        const posts = (Array.isArray(d.posts) ? d.posts : []).slice(0, 8).map(p => String(p).slice(0, 400));
        el.innerHTML = `
          <div class="out-b">${head(o, posts.length + (posts.length === 1 ? ' post' : ' posts'))}
            <p class="h">${esc(cap(String(d.topic || o.input || '')).slice(0, 120))}</p>
            ${posts.map(p => `<div class="post"><span>${esc(p).replace(/\n/g, '<br>')}</span>
              <div class="out-acts" style="margin:0"><button type="button" class="mini" data-copy="${esc(p)}">Copy</button><a class="mini" href="${intent(p)}" target="_blank" rel="noopener">Post on X</a></div></div>`).join('')}
            ${d.demo && !o.example ? '<p class="exnote">Demo mode: sample posts in the swarm\'s voice. With the AI runner on, it writes them for exactly what you asked.</p>' : ''}
            ${more(o, s) ? `<div class="out-acts">${more(o, s)}</div>` : ''}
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
            <div class="out-acts"><button type="button" class="mini" data-copy="${esc(plain)}">Copy</button>${more(o, s)}</div>
          </div>`;
      } else if (d.showcase && SHOWCASE[d.showcase]) {
        const key = d.showcase, sc = SHOWCASE[key];
        el.classList.add('showapp');
        const note = o.example ? 'Example build. Every swarm can make apps like this.'
          : 'Demo mode: this is the closest example build. With the AI runner on, the swarm builds exactly what you asked for.';
        el.innerHTML = `
          <button type="button" class="appshot" data-app="examples/${key}.html" data-ex="${key}" data-title="${esc(sc.title)}" aria-label="Play ${esc(sc.title)}">
            <img src="assets/ex/${key}.webp" alt="" loading="lazy" width="720" height="504"><span class="play">Play</span>
          </button>
          <div class="out-b">${head(o, 'app')}
            <p class="h">${esc(sc.title)}</p>
            <p>${esc(sc.summary)}</p>
            <p class="feats">${sc.features.map(esc).join(' · ')}</p>
            ${asked(o)}
            <p class="exnote">${note}</p>
            <div class="out-acts"><button type="button" class="mini hon" data-app="examples/${key}.html" data-ex="${key}" data-title="${esc(sc.title)}">Open app</button><button type="button" class="mini" data-share="${esc(new URL(exUrl(key, s), location.href).href)}">Share</button>${o.id && !o.example ? tweak(o) : ''}</div>
          </div>`;
      } else {
        const title = String(d.title || o.input || 'App').slice(0, 60);
        const feats = (Array.isArray(d.features) ? d.features : []).slice(0, 4);
        const live = isAppUrl(d.html_url);
        el.innerHTML = `
          <div class="appwin" aria-hidden="true"><div class="bar3"><i></i><i></i><i></i></div>
            <div class="body"><b>${esc(title)}</b><div class="ln" style="width:86%"></div><div class="ln" style="width:64%"></div><div class="ln" style="width:72%"></div><span class="btn">${live ? 'Open' : 'Preview'}</span></div>
          </div>
          <div class="out-b">${head(o, 'app')}
            <p class="h">${esc(title)}</p>
            ${d.summary ? `<p>${esc(d.summary)}</p>` : ''}
            <p>${feats.map(esc).join(' · ')}</p>
            ${asked(o)}
            ${live ? `<div class="out-acts"><button type="button" class="mini hon" data-app="${esc(d.html_url)}" data-title="${esc(title)}">Open app</button>${more(o, s)}</div>`
                   : `<p style="font-size:12px;color:var(--ink-3)">Preview build. Live app builds turn on when the AI job runner is connected.</p>${more(o, s) ? `<div class="out-acts">${more(o, s)}</div>` : ''}`}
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
    const sh = e.target.closest('[data-share]');
    if (sh) {
      const url = sh.dataset.share;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ url }); } catch {} return; }
      try { await navigator.clipboard.writeText(url); UI.toast('Link copied'); } catch { prompt('Copy this link', url); }
      return;
    }
    const a = e.target.closest('[data-app]');
    if (a) {
      const s = window.__swarm, ex = a.dataset.ex && SHOWCASE[a.dataset.ex] ? a.dataset.ex : '';
      const oid = ex ? exOid(ex, s) : a.closest('[data-oid]') ? a.closest('[data-oid]').dataset.oid : '';
      let box = document.querySelector('.appframe');
      if (!box) {
        box = document.createElement('div'); box.className = 'appframe'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
        box.innerHTML = '<div class="box"><div class="top"><b></b><a class="mini" data-full target="_blank" rel="noopener">Full screen</a><button type="button" class="mini" data-close>Close</button></div><iframe sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" title="App built by the swarm"></iframe></div>';
        document.body.appendChild(box);
        box.addEventListener('click', ev => { if (ev.target === box || ev.target.closest('[data-close]')) { box.classList.remove('on'); box.querySelector('iframe').srcdoc = ''; } });
        addEventListener('keydown', ev => { if (ev.key === 'Escape' && box.classList.contains('on')) { box.classList.remove('on'); box.querySelector('iframe').srcdoc = ''; } });
      }
      box.querySelector('b').textContent = a.dataset.title;
      const full = box.querySelector('[data-full]'); full.hidden = !oid; if (oid) full.href = ex ? exUrl(ex, s) : 'app.html?o=' + oid;
      box.classList.add('on');
      await mountApp(box.querySelector('iframe'), a.dataset.app, s, oid);
    }
  });

  /* ---------- the app sandbox and its window.swarm toolkit ----------
     Apps run in a sandboxed iframe (scripts only: no access to this site, its storage, cookies, popups or forms),
     with a CSP that blocks every network request. The only way out is window.swarm, answered here. */
  const frames = new Map();   // iframe window -> { oid, s }
  // example builds keep their saves and lists on this device ('l' ids take the local path in Store)
  const exOid = (key, s) => 'lx-' + key + '-' + (s && s.slug ? s.slug : 'swarm');
  const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";
  function appDoc(html, s, oid) {
    const coin = JSON.stringify({ name: s ? s.name : '', ticker: s ? s.ticker : '', demo: String(oid || '').startsWith('lx-') }).replace(/</g, '\\u003c');
    const sdk = '<meta http-equiv="Content-Security-Policy" content="' + CSP + '"><script>(function(){var n=0,w={};' +
      'addEventListener("message",function(e){var d=e.data;if(!d||d.__sw!==1||!w[d.id])return;var p=w[d.id];delete w[d.id];d.ok?p[0](d.v):p[1](new Error(d.v))});' +
      'function c(op,a){return new Promise(function(r,j){var id=++n;w[id]=[r,j];parent.postMessage({__sw:1,id:id,op:op,a:a},"*")})}' +
      'window.swarm={coin:' + coin + ',save:function(k,v){return c("save",[String(k),v])},load:function(k){return c("load",[String(k)])},' +
      'add:function(l,o){return c("add",[String(l),o])},list:function(l,o){return c("list",[String(l),o||{}])},market:function(q){return c("market",[String(q)])}};})();<\/script>';
    const h = String(html);
    if (/<head(\s[^>]*)?>/i.test(h)) return h.replace(/<head(\s[^>]*)?>/i, m => m + sdk);
    if (/<html(\s[^>]*)?>/i.test(h)) return h.replace(/<html(\s[^>]*)?>/i, m => m + '<head>' + sdk + '</head>');
    return sdk + h;
  }
  async function mountApp(iframe, url, s, oid) {
    frames.set(iframe.contentWindow, { oid, s, lastAdd: 0 });
    if (!isAppUrl(url) && !isShowcaseUrl(url)) { iframe.srcdoc = '<p style="font:16px sans-serif;padding:20px">This app link is not valid.</p>'; return; }
    iframe.srcdoc = '<p style="font:16px sans-serif;padding:20px">Loading...</p>';
    try {
      const r = await fetch(url); if (!r.ok) throw 0;
      iframe.srcdoc = appDoc(await r.text(), s, oid);
    } catch { iframe.srcdoc = '<p style="font:16px sans-serif;padding:20px">Could not load this app.</p>'; }
  }
  const mkCache = {};
  addEventListener('message', async e => {
    const d = e.data; if (!d || d.__sw !== 1 || typeof d.id !== 'number') return;
    const ctx = frames.get(e.source); if (!ctx) return;
    const reply = (ok, v) => { try { e.source.postMessage({ __sw: 1, id: d.id, ok, v }, '*'); } catch {} };
    try {
      const a = Array.isArray(d.a) ? d.a : [], k = String(a[0] || '').slice(0, 40);
      let v = null;
      if (d.op === 'save' || d.op === 'load') {
        if (!ctx.oid) throw new Error('Saving works once the app is shipped');
        const lk = 'swarm.appdata.' + ctx.oid + '.' + k;
        if (d.op === 'save') { const str = JSON.stringify(a[1] === undefined ? null : a[1]); if (str.length > 20000) throw new Error('Too big to save'); localStorage.setItem(lk, str); v = true; }
        else { const raw = localStorage.getItem(lk); v = raw == null ? null : JSON.parse(raw); }
      } else if (d.op === 'add' || d.op === 'list') {
        if (!ctx.oid) throw new Error('Shared lists work once the app is shipped');
        if (!/^[a-z0-9_-]{1,24}$/.test(k)) throw new Error('List names are 1 to 24 lowercase letters, numbers, - or _');
        if (d.op === 'add') {
          if (Date.now() - ctx.lastAdd < 1500) throw new Error('Slow down a little');
          const obj = a[1]; if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Entries must be objects');
          const clean = JSON.parse(JSON.stringify(obj)); if (JSON.stringify(clean).length > 1000) throw new Error('Entry too big (1000 characters max)');
          ctx.lastAdd = Date.now(); await Store.appAdd(ctx.oid, k, clean); v = true;
        } else v = await Store.appList(ctx.oid, k, a[1] || {});
      } else if (d.op === 'market') {
        const q = String(a[0] || '').trim().slice(0, 60); if (!q) throw new Error('Say which coin');
        const c = mkCache[q.toLowerCase()];
        if (c && Date.now() - c.t < 30e3) v = c.v;
        else { const r = await researchData(q); v = r.error ? null : { name: r.name, symbol: r.symbol, price: r.price, mc: r.mc, liq: r.liq, vol: r.vol, ch24: r.ch24, ch5m: r.chg[0], ch1: r.chg[1], ch6: r.chg[2] }; mkCache[q.toLowerCase()] = { t: Date.now(), v }; }
      } else throw new Error('Unknown call');
      reply(true, v);
    } catch (er) { reply(false, (er && er.message) || 'That did not work'); }
  });

  return { template, render, researchData, ARTS, gist, guessKind, coinQuery, mountApp, appDoc, isAppUrl, isShowcaseUrl, SHOWCASE, exOid };
})();
