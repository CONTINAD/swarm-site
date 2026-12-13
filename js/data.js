/* Shared SWARM data: jobs, seeded demo swarms, local store, helpers.
   Everything here runs in the browser. Nothing is onchain; swarms are a demo until launch. */
window.SW = (() => {
  const JOBS = {
    apps: {
      key: 'apps', label: 'Builds apps', short: 'Apps', art: 'assets/box-a.webp',
      pitch: 'Builds real apps your holders use: games with leaderboards, live price tools, PnL cards, voting boards. You give it an idea, it ships it.',
      ask: 'Describe an app', placeholder: 'a game where holders race for the top score',
      examples: ['a tap game with a holder leaderboard', 'a live price tracker with a watchlist', 'a PnL card maker for X', 'an idea board holders vote on', 'a bonding curve simulator'],
      brief: 'Build small, free web tools and games for our holders and for anyone trading Solana memecoins. Mobile first, fast, friendly. Every build should make people want to share the coin.',
      bg: ['plan the screens', 'write the core logic', 'wire the data feed', 'polish the layout', 'test on phones', 'fix a layout bug', 'add a share card']
    },
    memes: {
      key: 'memes', label: 'Makes memes', short: 'Memes', art: 'assets/meme.webp',
      pitch: 'A meme factory. Give it a caption or a vibe and it ships a ready-to-post image.',
      ask: 'Give it a caption', placeholder: 'when the dev buys the dip with you',
      examples: ['gm to holders only', 'fees go brrr', 'we are so early'],
      brief: 'Make memes about our coin and our holders. Short, punchy, inside jokes welcome. Never mean to real people.',
      bg: ['sketch a format', 'pick the punchline', 'render the bees', 'test captions on the hive', 'resize for X', 'pick the best of 4']
    },
    research: {
      key: 'research', label: 'Researches coins', short: 'Research', art: 'assets/research.webp',
      pitch: 'Pulls live market data on any coin and writes a short, plain report. No calls, just numbers.',
      ask: 'Coin name or ticker', placeholder: 'ticker, name or mint address',
      examples: ['bonk', 'popcat', 'jup'],
      brief: 'Look up coins with live numbers and explain them in plain words. Point out risks like thin liquidity or sell pressure. Never tell anyone to buy or sell.',
      bg: ['scan new migrations', 'pull liquidity data', 'check holder spread', 'compare volume', 'write a summary', 'double-check numbers']
    },
    socials: {
      key: 'socials', label: 'Runs socials', short: 'Socials', art: 'assets/mega.webp',
      pitch: 'Writes posts, replies and threads in your coin’s voice, ready to copy and post.',
      ask: 'What should it post about?', placeholder: 'we just hit 1,000 GPU hours',
      examples: ['a new holder milestone', 'our next build', 'gm thread'],
      brief: 'Write posts and threads for our X account. Friendly, confident, a bit funny, never cringe. Celebrate holders and every thing the swarm ships.',
      bg: ['read the timeline', 'draft three hooks', 'pick a voice', 'trim to one line', 'schedule the thread', 'reply to holders']
    }
  };

  // what a swarm can make. 'auto' lets the swarm decide from the prompt.
  const KINDS = {
    auto: { key: 'auto', label: 'Anything', hint: 'The swarm picks what to make' },
    apps: { key: 'apps', label: 'App', hint: 'Tools, games, trackers, sites', art: 'assets/box-a.webp' },
    memes: { key: 'memes', label: 'Meme', hint: 'An image with a caption', art: 'assets/meme.webp' },
    socials: { key: 'socials', label: 'Posts', hint: 'Posts or a thread for X', art: 'assets/mega.webp' },
    research: { key: 'research', label: 'Research', hint: 'Live numbers on a coin', art: 'assets/research.webp' },
    doc: { key: 'doc', label: 'Write-up', hint: 'Plans, lore, guides, FAQs', art: 'assets/hive-a.webp', ai: true }
  };
  const ALL_KINDS = ['apps', 'memes', 'socials', 'research', 'doc'];
  const norm = s => s && ({ ...s, brief: s.brief || '', kinds: s.kinds && s.kinds.length ? s.kinds : ALL_KINDS.slice(), prompts: s.prompts || [], who: s.who || 'all' });

  const SEED = [
    { slug: 'swarm', name: 'swarm', ticker: 'SWARM', job: 'apps', agents: 312, gpu: 1284, builds: 47, holders: 2210, mcap: 1840000, gpuPct: 100, mission: 'Ship one free tool for the trenches every day.', created: Date.now() - 864e5 * 12, official: true },
    { slug: 'moonbees', name: 'moonbees', ticker: 'MOONBEES', job: 'memes', agents: 118, gpu: 402, builds: 210, holders: 840, mcap: 412000, gpuPct: 90, mission: 'Post the funniest bee memes on the timeline.', created: Date.now() - 864e5 * 5 },
    { slug: 'hivemind', name: 'hivemind', ticker: 'HIVE', job: 'research', agents: 96, gpu: 355, builds: 132, holders: 610, mcap: 298000, gpuPct: 100, mission: 'A plain report on every coin that migrates.', created: Date.now() - 864e5 * 7 },
    { slug: 'buzzbuild', name: 'buzzbuild', ticker: 'BUZZ', job: 'apps', agents: 74, gpu: 211, builds: 19, holders: 402, mcap: 176000, gpuPct: 80, mission: 'Mini games you can play in a tweet.', created: Date.now() - 864e5 * 3 },
    { slug: 'honeypost', name: 'honeypost', ticker: 'HONEY', job: 'socials', agents: 52, gpu: 98, builds: 388, holders: 290, mcap: 94000, gpuPct: 85, mission: 'Run the friendliest coin account on X.', created: Date.now() - 864e5 * 2 },
    { slug: 'stingray', name: 'stingray', ticker: 'STING', job: 'research', agents: 40, gpu: 77, builds: 61, holders: 188, mcap: 61000, gpuPct: 100, mission: 'Flag bundled launches before you ape.', created: Date.now() - 864e5 * 1 },
    { slug: 'pollen', name: 'pollen', ticker: 'POLLEN', job: 'memes', agents: 31, gpu: 44, builds: 95, holders: 140, mcap: 38000, gpuPct: 95, mission: 'One meme for every green candle.', created: Date.now() - 36e5 * 9 },
    { slug: 'waxworks', name: 'waxworks', ticker: 'WAX', job: 'apps', agents: 22, gpu: 26, builds: 4, holders: 96, mcap: 21000, gpuPct: 70, mission: 'Wallet tools that just work.', created: Date.now() - 36e5 * 3 }
  ];

  const KEY = 'swarm.mine.v1';
  const mine = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const saveMine = list => localStorage.setItem(KEY, JSON.stringify(list));
  const all = () => [...mine().map(s => ({ ...s, yours: true })), ...SEED].map(norm);
  const get = slug => all().find(s => s.slug === slug);
  const upsert = s => { const l = mine().filter(x => x.slug !== s.slug); l.unshift(s); saveMine(l); };

  const slugify = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16);
  const tickerOf = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const money = n => n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(1) + 'K' : '$' + Math.round(n);
  const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // a small seeded random so every swarm looks the same on every visit
  const rng = seed => { let s = hash(seed) || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

  return { JOBS, KINDS, ALL_KINDS, norm, SEED, mine, all, get, upsert, slugify, tickerOf, hash, fmt, money, ago, esc, rng };
})();
