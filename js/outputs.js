/* What a swarm actually ships, by job. Memes are real images, research uses live DexScreener data,
   socials are ready-to-post drafts, apps are preview build cards (labelled as demo). */
window.OUT = (() => {
  const esc = s => SW.esc(s);
  const imgCache = {};
  const loadImg = src => imgCache[src] || (imgCache[src] = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }));
  const intent = text => 'https://x.com/intent/post?text=' + encodeURIComponent(text);
  const pick = (arr, seed) => arr[SW.hash(seed) % arr.length];
  const head = (by, label) => `<span class="k">${by === 'you' ? 'Your request' : 'By the swarm'} · ${label}</span>`;

  /* ---------- memes: a real 1080px image ---------- */
  function wrap(g, text, maxW) {
    const words = text.split(/\s+/), lines = []; let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  async function meme(caption, s, by) {
    const S = 1080, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    try { await document.fonts.load('700 90px Fredoka'); } catch {}
    const arts = ['assets/meme.webp', 'assets/bee-a.webp', 'assets/bee-b.webp', 'assets/mega.webp', 'assets/gpu-a.webp', 'assets/box-a.webp', 'assets/rocket.webp'];
    const [sky, cloud, art] = await Promise.all([loadImg('assets/sky.webp'), loadImg('assets/cloud-a.webp'), loadImg(pick(arts, caption))]);
    // sky, cover-cropped
    const k = Math.max(S / sky.width, S / sky.height);
    g.drawImage(sky, (S - sky.width * k) / 2, S - sky.height * k, sky.width * k, sky.height * k);
    g.drawImage(cloud, -120, S - 260, 760, 760 * cloud.height / cloud.width);
    g.drawImage(cloud, 520, S - 230, 700, 700 * cloud.height / cloud.width);
    // the bee
    const aw = 640, ah = aw * art.height / art.width, ay = Math.max(330, S - ah - 120);
    g.save(); g.shadowColor = 'rgba(10,60,120,.28)'; g.shadowBlur = 40; g.shadowOffsetY = 24;
    g.drawImage(art, (S - aw) / 2, ay, aw, ah); g.restore();
    // caption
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
    // tag
    g.font = '700 30px Fredoka'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(15,34,56,.55)'; g.fillText('$' + s.ticker + ' · made by the swarm', S - 36, S - 34);
    const url = c.toDataURL('image/png');
    return `
      <img class="out-img" src="${url}" alt="Meme: ${esc(caption)}">
      <div class="out-b">${head(by, 'meme')}
        <p class="h">${esc(caption)}</p>
        <div class="out-acts">
          <a class="mini" href="${url}" download="${esc(s.ticker.toLowerCase())}-meme.png">Download</a>
          <a class="mini" href="${intent(caption + ' $' + s.ticker)}" target="_blank" rel="noopener">Post on X</a>
        </div>
      </div>`;
  }

  /* ---------- research: live DexScreener numbers ---------- */
  const usd = n => n == null ? 'n/a' : SW.money(+n);
  const price = p => { p = +p; if (!p) return 'n/a'; return p >= 1 ? '$' + p.toFixed(2) : '$' + p.toPrecision(3); };
  async function research(q, s, by) {
    let pair = null;
    try {
      const v = q.trim().replace(/^\$/, '');
      const isMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
      const r = await fetch('https://api.dexscreener.com/latest/dex/' + (isMint ? 'tokens/' : 'search?q=') + encodeURIComponent(v));
      const d = await r.json();
      const vol = p => (p.volume && p.volume.h24) || 0;
      let ps = (d.pairs || []).filter(p => p.liquidity && p.liquidity.usd > 0);
      if (ps.some(p => p.chainId === 'solana')) ps = ps.filter(p => p.chainId === 'solana');
      // group pools by token and pick the token people actually trade (fake pools have liquidity but no volume)
      const byTok = {};
      for (const p of ps) { const k = p.baseToken.address; (byTok[k] = byTok[k] || { v: 0, ps: [] }).v += vol(p); byTok[k].ps.push(p); }
      const exact = Object.values(byTok).filter(t => t.ps[0].baseToken.symbol.toLowerCase() === v.toLowerCase());
      const pool = (exact.length ? exact : Object.values(byTok)).sort((a, b) => b.v - a.v)[0];
      pair = pool && pool.v > 0 ? pool.ps.sort((a, b) => vol(b) - vol(a))[0] : null;
    } catch { pair = undefined; }
    if (!pair) {
      return `<div class="out-b">${head(by, 'research')}
        <p class="h">No report for "${esc(q)}"</p>
        <p>${pair === undefined ? 'Could not reach DexScreener right now. Try again in a minute.' : 'Nothing with liquidity matched that name or ticker on DexScreener. Try the exact ticker.'}</p></div>`;
    }
    const b = pair.baseToken, mc = pair.marketCap || pair.fdv, liq = pair.liquidity.usd, vol = pair.volume && pair.volume.h24;
    const tx = (pair.txns && pair.txns.h24) || { buys: 0, sells: 0 };
    const ch = pair.priceChange && pair.priceChange.h24;
    const ageD = pair.pairCreatedAt ? Math.max(0, Math.round((Date.now() - pair.pairCreatedAt) / 864e5)) : null;
    const notes = [];
    if (mc && liq) { const r = liq / mc; notes.push(r < .05 ? 'Liquidity is thin for its size, so big sells move price a lot.' : r > .15 ? 'Liquidity is deep for its size.' : 'Liquidity looks normal for its size.'); }
    if (mc && vol != null) { const t = vol / mc; notes.push(t > 1 ? 'Trading volume is higher than its market cap today, very active.' : t > .2 ? 'Steady trading today.' : 'Quiet day for trading.'); }
    if (tx.buys + tx.sells > 0) { const bs = tx.buys / (tx.buys + tx.sells); notes.push(bs > .58 ? 'More buys than sells in the last 24h.' : bs < .42 ? 'More sells than buys in the last 24h.' : 'Buys and sells are roughly even.'); }
    if (ageD != null) notes.push(ageD < 2 ? 'The pool is brand new.' : `The pool is ${ageD} days old.`);
    return `
      <div class="out-b">${head(by, 'research')}
        <p class="h">${esc(b.name)} ($${esc(b.symbol)})</p>
        <div class="kv">
          <div><span>Price</span><b>${price(pair.priceUsd)}</b></div>
          <div><span>24h</span><b class="${ch >= 0 ? 'up' : 'down'}">${ch == null ? 'n/a' : (ch >= 0 ? '+' : '') + ch.toFixed(1) + '%'}</b></div>
          <div><span>Market cap</span><b>${usd(mc)}</b></div>
          <div><span>Liquidity</span><b>${usd(liq)}</b></div>
          <div><span>24h volume</span><b>${usd(vol)}</b></div>
          <div><span>24h buys / sells</span><b>${SW.fmt(tx.buys)} / ${SW.fmt(tx.sells)}</b></div>
        </div>
        <p>${notes.join(' ')}</p>
        <p style="font-size:12px;color:var(--ink-3)">Live data from DexScreener. Not advice.</p>
        <div class="out-acts"><a class="mini" href="${esc(pair.url)}" target="_blank" rel="noopener">Open chart</a></div>
      </div>`;
  }

  /* ---------- socials: ready-to-post drafts ---------- */
  const T = [
    t => `gm. ${t}. the swarm keeps building.`,
    t => `${cap(t)}\n\nevery trade buys GPU time. every GPU hour ships something.`,
    t => `update from the hive: ${t}.`,
    t => `${t}? the bees already shipped it.`,
    t => `no roadmap, just a swarm. ${t}.`,
    t => `holders asked, the swarm delivered: ${t}.`
  ];
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  async function socials(topic, s, by) {
    const t = topic.trim().replace(/[.!]+$/, '');
    const start = SW.hash(t) % T.length;
    const drafts = [0, 2, 4].map(i => T[(start + i) % T.length](t) + ` $${s.ticker}`);
    return `
      <div class="out-b">${head(by, '3 drafts')}
        <p class="h">${esc(cap(t))}</p>
        ${drafts.map(d => `<div class="post"><span>${esc(d).replace(/\n/g, '<br>')}</span>
          <div class="out-acts" style="margin:0"><button type="button" class="mini" data-copy="${esc(d)}">Copy</button><a class="mini" href="${intent(d)}" target="_blank" rel="noopener">Post on X</a></div></div>`).join('')}
      </div>`;
  }

  /* ---------- apps: preview build cards ---------- */
  async function apps(idea, s, by) {
    const words = idea.trim().replace(/^(an?|the)\s+/i, '').split(/\s+/).slice(0, 5).join(' ');
    const title = cap(words);
    const solana = /coin|token|pump|wallet|sol|holder|chart|trade|curve|mint/i.test(idea);
    const feats = [solana ? 'Live Solana data' : 'Works offline', 'Built for phones first', 'Share card for X', 'Free, no wallet needed', 'Loads in under a second', 'Dark and light mode'];
    const f = [0, 1, 2].map(i => feats[(SW.hash(idea) + i * 2) % feats.length]);
    return `
      <div class="appwin" aria-hidden="true"><div class="bar3"><i></i><i></i><i></i></div>
        <div class="body"><b>${esc(title)}</b><div class="ln" style="width:86%"></div><div class="ln" style="width:64%"></div><div class="ln" style="width:72%"></div><span class="btn">Open</span></div>
      </div>
      <div class="out-b">${head(by, 'app')}
        <p class="h">${esc(title)}</p>
        <p>${f.join(' · ')}</p>
        <p style="font-size:12px;color:var(--ink-3)">Preview build. Live app hosting opens at launch.</p>
      </div>`;
  }

  const MAKE = { memes: meme, research, socials, apps };
  async function make(job, input, s, by) {
    const el = document.createElement('article');
    el.className = 'out' + (by === 'you' ? ' you' : '');
    el.innerHTML = await MAKE[job](input, s, by);
    return el;
  }

  // copy buttons inside outputs
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    navigator.clipboard.writeText(b.dataset.copy).then(() => UI.toast('Copied'), () => UI.toast('Copy failed'));
  });

  return { make };
})();
