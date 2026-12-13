/* Shared nav, icons, toast and the SWARM preview card for app pages. */
window.UI = (() => {
  const I = {
    x: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z"/></svg>',
    tg: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M21.9 4.3 18.8 19c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.6 12.8l-4.7-1.5c-1-.3-1-1 .2-1.5l18.4-7.1c.9-.3 1.6.2 1.4 1.6Z"/></svg>',
    web: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Zm5.5-2 5 5"/></svg>'
  };

  function nav(active) {
    const h = document.getElementById('nav');
    if (!h) return;
    h.className = 'nav';
    h.innerHTML = `
      <a class="nav-brand" href="index.html" aria-label="$SWARM home"><img src="assets/bee-a.webp" alt="" width="36" height="30"><span>$SWARM</span></a>
      <nav class="nav-links" aria-label="Pages">
        <a href="index.html#how">How it works</a>
        <a href="explore.html" class="${active === 'explore' ? 'on' : ''}">Explore swarms</a>
        <a href="launch.html" class="${active === 'launch' ? 'on' : ''}">Launch yours</a>
      </nav>
      <div class="nav-cta">
        <a class="nav-m" href="explore.html">Explore</a>
        <a class="icon-btn" href="https://x.com" target="_blank" rel="noopener" aria-label="$SWARM on X">${I.x}</a>
        <a class="pill pill-honey" href="launch.html">Launch<span class="nav-long"> a swarm</span></a>
      </div>`;
  }

  let tt;
  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400);
  }

  // art for a swarm: its own image if it has one, else its job's bee art
  function art(s, cls = '') {
    if (s.image) return `<img class="pfp ${cls}" src="${SW.esc(s.image)}" alt="${SW.esc(s.name)} logo" loading="lazy">`;
    return `<img class="job ${cls}" src="${SW.JOBS[s.job].art}" alt="">`;
  }

  function linksHTML(s) {
    const a = (u, icon, label) => u ? `<a href="${SW.esc(u)}" target="_blank" rel="noopener nofollow" aria-label="${label}">${icon}</a>` : `<span class="off" aria-label="No ${label}">${icon}</span>`;
    return a(s.x, I.x, 'X account') + a(s.tg, I.tg, 'Telegram') + a(s.web, I.web, 'Website');
  }

  // keep links safe: only http(s)
  const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

  // link parsing shared by launch and manage. Each returns {ok, url}
  const parse = {
    tweet(v) {
      v = (v || '').trim(); if (!v) return { ok: true, url: '' };
      const m = v.match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})/i);
      return m ? { ok: true, url: `https://x.com/${m[1]}/status/${m[2]}`, user: m[1], id: m[2] } : { ok: false };
    },
    x(v) {
      v = (v || '').trim(); if (!v) return { ok: true, url: '' };
      let m = v.match(/^@?([A-Za-z0-9_]{1,15})$/);
      if (m) return { ok: true, url: 'https://x.com/' + m[1] };
      m = v.match(/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?(?:\?.*)?$/i);
      return m ? { ok: true, url: 'https://x.com/' + m[1] } : { ok: false };
    },
    tg(v) {
      v = (v || '').trim(); if (!v) return { ok: true, url: '' };
      const m = v.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_+]{3,64})\/?$/i) || v.match(/^@?([A-Za-z0-9_]{3,64})$/);
      return m ? { ok: true, url: 'https://t.me/' + m[1] } : { ok: false };
    },
    web(v) {
      v = (v || '').trim(); if (!v) return { ok: true, url: '' };
      const u = safeUrl(/^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : 'https://' + v);
      return u && /\.[a-z]{2,}$/i.test(new URL(u).hostname) && !/[\s<>"]/.test(u) ? { ok: true, url: u } : { ok: false };
    }
  };

  return { I, nav, toast, art, linksHTML, safeUrl, parse };
})();
