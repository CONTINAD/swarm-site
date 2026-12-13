/* One data layer for every page.
   cloud mode: Supabase (shared swarms, jobs, outputs, live updates, image storage).
   local mode: this browser's storage, used when config.js has no keys or Supabase can't load. */
window.Store = (() => {
  const C = window.SWARM_CONFIG || {};
  let sb = null;
  if (C.supabaseUrl && C.supabaseAnonKey && window.supabase && window.supabase.createClient) {
    try { sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: false } }); } catch (e) { sb = null; }
  }
  const mode = sb ? 'cloud' : 'local';
  const COLS = 'id,slug,name,ticker,job,descr,mission,image_url,banner_url,tweet,x,tg,web,gpu_pct,agents,gpu,builds,holders,mcap,paused,created_at,brief,kinds,prompts,who,auto_every';

  /* ---------- small local helpers ---------- */
  const ls = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
    set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
  };
  const clientId = (() => {
    let id = localStorage.getItem('swarm.client');
    if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('swarm.client', id); }
    return id;
  })();
  const keys = () => ls.get('swarm.keys.v1', {});
  const myKey = slug => keys()[slug] || '';
  const setKey = (slug, key) => { const k = keys(); k[slug] = key; ls.set('swarm.keys.v1', k); };
  const err = e => new Error((e && (e.message || e.error_description || e.details)) || 'Something went wrong');

  const fromRow = r => ({
    id: r.id, slug: r.slug, name: r.name, ticker: r.ticker, job: r.job, desc: r.descr || '', mission: r.mission || '',
    image: r.image_url || '', banner: r.banner_url || '', tweet: r.tweet || '', x: r.x || '', tg: r.tg || '', web: r.web || '',
    gpuPct: r.gpu_pct, agents: r.agents, gpu: +r.gpu, builds: r.builds, holders: r.holders, mcap: +r.mcap,
    paused: !!r.paused, created: Date.parse(r.created_at), official: r.slug === 'swarm', yours: !!myKey(r.slug),
    brief: r.brief || '', kinds: r.kinds && r.kinds.length ? r.kinds : SW.ALL_KINDS.slice(), prompts: r.prompts || [], who: r.who || 'all', auto: r.auto_every || 0
  });
  const examples = () => SW.SEED.filter(s => s.slug !== 'swarm').map(s => SW.norm({ ...s, example: true }));

  /* ---------- swarms ---------- */
  async function listSwarms() {
    if (mode === 'local') return SW.all();
    const { data, error } = await sb.from('swarms').select(COLS).order('created_at', { ascending: false }).limit(300);
    if (error) throw err(error);
    const real = data.map(fromRow);
    // label the built-in examples clearly until the board has enough real swarms
    return real.length < 9 ? [...real, ...examples().filter(e => !real.some(r => r.slug === e.slug))] : real;
  }

  async function getSwarm(slug) {
    if (mode === 'local') return SW.get(slug) || null;  // SW.all() fills brain defaults
    const { data, error } = await sb.from('swarms').select(COLS).eq('slug', slug).maybeSingle();
    if (error) throw err(error);
    if (data) return fromRow(data);
    const ex = examples().find(e => e.slug === slug);
    return ex || null;
  }

  // logos and banners: cloud uploads to the public bucket, local keeps a small data URL
  async function uploadImage(blob) {
    if (!blob) return '';
    if (mode === 'local') return await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });
    const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }[blob.type] || 'webp';
    const path = `u/${(crypto.randomUUID ? crypto.randomUUID() : Date.now() + '' + Math.random()).replace(/[^a-z0-9-]/gi, '')}.${ext}`;
    const { error } = await sb.storage.from('swarm-media').upload(path, blob, { contentType: blob.type || 'image/webp', cacheControl: '31536000', upsert: false });
    if (error) throw err(error);
    return sb.storage.from('swarm-media').getPublicUrl(path).data.publicUrl;
  }

  async function launch(d) {
    if (mode === 'local') {
      let slug = SW.slugify(d.name), n = 2;
      while (SW.get(slug)) slug = SW.slugify(d.name).slice(0, 13) + n++;
      const key = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      SW.upsert({
        slug, name: d.name, ticker: d.ticker, job: d.job, desc: d.desc, mission: d.mission, image: d.image, banner: d.banner,
        tweet: d.tweet, x: d.x, tg: d.tg, web: d.web, gpuPct: d.gpuPct, agents: 24 + SW.hash(d.name) % 40,
        brief: d.brief || '', kinds: d.kinds, prompts: d.prompts || [], who: d.who || 'all',
        gpu: 0, builds: 0, holders: 1, mcap: 4200, created: Date.now()
      });
      setKey(slug, key);
      return { slug, key };
    }
    const { data, error } = await sb.rpc('launch_swarm', { p: {
      name: d.name, ticker: d.ticker, job: d.job, descr: d.desc, mission: d.mission, image_url: d.image, banner_url: d.banner,
      tweet: d.tweet, x: d.x, tg: d.tg, web: d.web, gpu_pct: d.gpuPct, brief: d.brief || '', kinds: d.kinds, prompts: d.prompts || [], who: d.who || 'all' } });
    if (error) throw err(error);
    setKey(data.slug, data.edit_key);
    return { slug: data.slug, key: data.edit_key };
  }

  async function checkKey(slug, key) {
    if (!key) return false;
    if (mode === 'local') return myKey(slug) === key || (!!SW.mine().find(s => s.slug === slug) && !myKey(slug));
    const { data, error } = await sb.rpc('check_key', { p_slug: slug, p_key: key });
    if (error) throw err(error);
    return !!data;
  }

  async function update(slug, key, patch) {
    if (mode === 'local') {
      const list = SW.mine(); const s = list.find(x => x.slug === slug);
      if (!s) throw new Error('Swarm not found in this browser');
      Object.assign(s, patch); localStorage.setItem('swarm.mine.v1', JSON.stringify(list));
      return true;
    }
    const p = {};
    const map = { desc: 'descr', mission: 'mission', image: 'image_url', banner: 'banner_url', tweet: 'tweet', x: 'x', tg: 'tg', web: 'web', paused: 'paused',
                  job: 'job', brief: 'brief', kinds: 'kinds', prompts: 'prompts', who: 'who', auto: 'auto_every' };
    for (const k in patch) if (map[k]) p[map[k]] = patch[k];
    const { error } = await sb.rpc('update_swarm', { p_slug: slug, p_key: key, p });
    if (error) throw err(error);
    return true;
  }

  /* ---------- jobs and outputs ---------- */
  const localOuts = slug => ls.get('swarm.out.v1', {})[slug] || [];
  function saveLocalOut(slug, o) {
    const all = ls.get('swarm.out.v1', {}); all[slug] = [o, ...(all[slug] || [])].slice(0, 24);
    try { ls.set('swarm.out.v1', all); } catch { /* storage full: keep going */ }
  }

  const OCOLS = 'id,swarm_id,kind,input,data,engine,job_id,created_at,pinned,parent_id';
  const mapOut = o => ({ id: o.id, swarmId: o.swarm_id, kind: o.kind, input: o.input, data: o.data, engine: o.engine, job: o.job_id,
    created: Date.parse(o.created_at), pinned: !!o.pinned, parent: o.parent_id || null });
  const PAGE = 24;
  // newest first. opts.before: a timestamp (ms) to load the next page; pinned ones come back separately with listPinned
  async function listOutputs(s, opts = {}) {
    if (mode === 'local' || s.example) {
      const all = localOuts(s.slug).filter(o => !o.hidden && !o.pinned);
      return opts.before ? all.filter(o => o.created < opts.before).slice(0, PAGE) : all.slice(0, PAGE);
    }
    let q = sb.from('outputs').select(OCOLS).eq('swarm_id', s.id).eq('pinned', false);
    if (opts.before) q = q.lt('created_at', new Date(opts.before).toISOString());
    const { data, error } = await q.order('created_at', { ascending: false }).limit(PAGE);
    if (error) throw err(error);
    return data.map(mapOut);
  }
  async function listPinned(s) {
    if (mode === 'local' || s.example) return localOuts(s.slug).filter(o => o.pinned && !o.hidden);
    const { data, error } = await sb.from('outputs').select(OCOLS).eq('swarm_id', s.id).eq('pinned', true).order('created_at', { ascending: false }).limit(3);
    if (error) return [];
    return data.map(mapOut);
  }
  // one output by id (share links and the full-screen app page)
  async function getOutput(id) {
    if (mode === 'local') {
      const all = ls.get('swarm.out.v1', {});
      for (const slug of Object.keys(all)) { const o = all[slug].find(x => x.id === id && !x.hidden); if (o) return { ...o, slug }; }
      return null;
    }
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { data, error } = await sb.from('outputs').select(OCOLS).eq('id', id).maybeSingle();
    if (error || !data) return null;
    return mapOut(data);
  }
  async function getSwarmById(id) {
    if (mode === 'local') return null;
    const { data } = await sb.from('swarms').select(COLS).eq('id', id).maybeSingle();
    return data ? fromRow(data) : null;
  }
  // the creator pins (max 3), unpins or hides something on their own swarm
  async function ownerOutput(s, id, action) {
    if (mode === 'local' || s.example) {
      const all = ls.get('swarm.out.v1', {}); const list = all[s.slug] || [];
      if (action === 'pin' && list.filter(o => o.pinned && !o.hidden).length >= 3) throw new Error('You can pin 3. Unpin one first.');
      list.forEach(o => { if (o.id !== id) return; if (action === 'pin') o.pinned = true; if (action === 'unpin') o.pinned = false; if (action === 'hide') { o.hidden = true; o.pinned = false; } });
      ls.set('swarm.out.v1', all); return true;
    }
    const { error } = await sb.rpc('owner_output', { p_slug: s.slug, p_key: myKey(s.slug), p_output: id, p_action: action });
    if (error) throw err(error);
    return true;
  }

  /* ---------- shared lists for apps the swarm builds (window.swarm.add / list) ---------- */
  async function appAdd(outputId, list, data) {
    if (mode === 'local' || String(outputId).startsWith('l')) {
      const k = 'swarm.applist.' + outputId + '.' + list, arr = ls.get(k, []);
      const score = typeof data.score === 'number' && isFinite(data.score) ? data.score : null;
      arr.unshift({ data, score, at: Date.now() }); try { ls.set(k, arr.slice(0, 300)); } catch {}
      return true;
    }
    const { error } = await sb.rpc('app_add', { p_output: outputId, p_list: list, p_data: data, p_client: clientId });
    if (error) throw err(error);
    return true;
  }
  async function appList(outputId, list, opts = {}) {
    const limit = Math.max(1, Math.min(100, +opts.limit || 20));
    if (mode === 'local' || String(outputId).startsWith('l')) {
      const arr = ls.get('swarm.applist.' + outputId + '.' + list, []);
      const out = opts.top ? arr.filter(x => x.score != null).sort((a, b) => b.score - a.score) : arr;
      return out.slice(0, limit);
    }
    const { data, error } = await sb.from('app_items').select('data,score,created_at').eq('output_id', outputId).eq('list', list)
      .order(opts.top ? 'score' : 'created_at', { ascending: false, nullsFirst: false }).limit(limit);
    if (error) throw err(error);
    return data.map(x => ({ data: x.data, score: x.score == null ? null : +x.score, at: Date.parse(x.created_at) }));
  }

  async function listJobs(s) {
    if (mode === 'local' || s.example) return [];
    const since = new Date(Date.now() - 30 * 60e3).toISOString();
    const { data, error } = await sb.from('jobs').select('id,input,status,engine,error,created_at,updated_at,kind,parent_id,by_owner').eq('swarm_id', s.id).gte('created_at', since).order('created_at', { ascending: false }).limit(30);
    if (error) throw err(error);
    return data;
  }

  // cloud: the job goes in the database and everyone watching sees it
  // opts.kind: 'auto' or a kind; opts.parent: id of an earlier output to change
  async function addJob(s, input, opts = {}) {
    const kind = opts.kind || 'auto', parent = opts.parent || null;
    if (mode === 'local' || s.example) return { id: 'l' + Date.now() + Math.random().toString(36).slice(2, 6), input: input.slice(0, 500), kind, parent_id: parent, status: 'queued', local: true };
    const { data, error } = await sb.rpc('add_job', { p_slug: s.slug, p_input: input, p_client: clientId, p_kind: kind, p_parent: parent, p_key: myKey(s.slug) || null });
    if (error) throw err(error);
    return data;
  }

  // ask the job runner (edge function) to take it. Returns 'ai' if it did, 'template' if the browser should.
  async function runJob(job) {
    if (mode === 'local' || job.local) return 'template';
    try {
      const { data, error } = await sb.functions.invoke('run-job', { body: { job_id: job.id } });
      if (error || !data) return 'template';
      return data.engine === 'ai' ? 'ai' : 'template';
    } catch { return 'template'; }
  }

  // is the Claude job runner switched on? asked once per visit
  async function aiReady() {
    if (mode === 'local') return false;
    const c = sessionStorage.getItem('swarm.ai');
    if (c) return c === '1';
    try {
      const { data, error } = await sb.functions.invoke('run-job', { body: { ping: true } });
      const on = !error && !!(data && data.ai);
      sessionStorage.setItem('swarm.ai', on ? '1' : '0');
      return on;
    } catch { sessionStorage.setItem('swarm.ai', '0'); return false; }
  }

  async function stepJob(job, status) {
    if (mode === 'local' || job.local) return true;
    const { error } = await sb.rpc('step_job', { p_job: job.id, p_client: clientId, p_status: status });
    return !error;
  }

  async function shipJob(s, job, data, kind) {
    const out = { id: job.id, kind: kind || s.job, input: job.input, data, engine: 'template', created: Date.now(), job: job.id, parent: job.parent_id || null };
    if (mode === 'local' || job.local) { saveLocalOut(s.slug, out); return out; }
    const { data: r, error } = await sb.rpc('ship_job', { p_job: job.id, p_client: clientId, p_data: data, p_kind: out.kind });
    if (error) throw err(error);
    out.id = r.output_id;
    return out;
  }

  // live updates for one swarm
  function subscribe(s, { onJob, onOutput }) {
    if (mode === 'local' || s.example) return () => {};
    const ch = sb.channel('swarm-' + s.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs', filter: 'swarm_id=eq.' + s.id }, p => onJob && onJob(p.new))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'outputs', filter: 'swarm_id=eq.' + s.id }, p => {
        const o = p.new; if (o.hidden) return;
        onOutput && onOutput(mapOut(o));
      })
      .subscribe();
    return () => sb.removeChannel(ch);
  }

  /* ---------- votes and reports ---------- */
  async function votes(s) {
    const mine = ls.get('swarm.vote.' + s.slug, null);
    if (mode === 'local' || s.example) return { counts: null, mine };
    const { data, error } = await sb.from('votes').select('option').eq('swarm_id', s.id).limit(5000);
    if (error) return { counts: null, mine };
    const counts = Array(10).fill(0); data.forEach(v => counts[v.option]++);
    return { counts, mine };
  }
  async function vote(s, i) {
    ls.set('swarm.vote.' + s.slug, i);
    if (mode === 'local' || s.example) return true;
    const { error } = await sb.rpc('cast_vote', { p_slug: s.slug, p_option: i, p_voter: clientId });
    return !error;
  }
  async function report(s, outputId, reason) {
    if (mode === 'local' || s.example) return true;
    const { error } = await sb.rpc('report_item', { p_slug: s.slug, p_output: outputId || null, p_reason: reason || '' });
    return !error;
  }

  return { mode, clientId, myKey, setKey, listSwarms, getSwarm, uploadImage, launch, checkKey, update,
           listOutputs, listPinned, getOutput, getSwarmById, ownerOutput, appAdd, appList, listJobs, addJob, runJob, aiReady, stepJob, shipJob, subscribe, votes, vote, report };
})();
