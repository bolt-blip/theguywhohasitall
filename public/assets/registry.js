// "His list" registry. A list is keyed by a hash of the phone number; no sign-in.
// Backend: Firestore REST API when window.REG_CFG has a projectId, otherwise this browser's localStorage (demo).
(() => {
  const cfg = window.REG_CFG || {};
  const live = !!(cfg.projectId && cfg.apiKey);
  const MY = 'tgwhia-my-number';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const digits = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d; };
  const valid = (d) => /^[2-9]\d{2}[2-9]\d{6}$/.test(d);
  const fmt = (d) => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;

  async function keyFor(d) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tgwhia-list:' + d));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ---- storage ----
  const base = live ? `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/lists/` : '';
  async function load(d) {
    const id = await keyFor(d);
    if (!live) { try { return JSON.parse(localStorage.getItem('tgwhia-demo-' + id)); } catch { return null; } }
    const r = await fetch(`${base}${id}?key=${cfg.apiKey}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('load ' + r.status);
    const f = (await r.json()).fields || {};
    const marks = {};
    for (const [k, v] of Object.entries(f.marks?.mapValue?.fields || {})) marks[k] = v.stringValue;
    return { name: f.name?.stringValue || '', marks };
  }
  let lastSave = 0;
  async function save(d, list) {
    const wait = 1100 - (Date.now() - lastSave);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait)); // the database allows one save per second per list
    lastSave = Date.now();
    const id = await keyFor(d);
    if (!live) { localStorage.setItem('tgwhia-demo-' + id, JSON.stringify(list)); return; }
    const fields = {
      name: { stringValue: list.name.slice(0, 30) },
      marks: { mapValue: { fields: Object.fromEntries(Object.entries(list.marks).map(([k, v]) => [k, { stringValue: v }])) } },
    };
    // "updated" is stamped with the server's clock; the database rules use it to allow one save per second per list
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents:commit?key=${cfg.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{
        update: { name: `projects/${cfg.projectId}/databases/(default)/documents/lists/${id}`, fields },
        updateTransforms: [{ fieldPath: 'updated', setToServerValue: 'REQUEST_TIME' }],
      }] }),
    });
    if (!r.ok) throw new Error('save ' + r.status);
  }

  const items = window.REG_ITEMS || [];
  const bySlug = Object.fromEntries(items.map((it) => [it.s, it]));
  const thumb = (it) => (it.i ? `<img src="${esc(it.i)}" alt="" loading="lazy">` : '<span class="reg-ph"></span>');
  const myNumber = () => localStorage.getItem(MY) || '';

  // ---- product page buttons ----
  document.querySelectorAll('[data-reg-mark]').forEach(async (box) => {
    const slug = box.dataset.regMark;
    let d = myNumber(), list = null;
    const render = () => {
      const v = list?.marks?.[slug];
      box.innerHTML = d
        ? `<span class="muted small">Your list, ${fmt(d)}:</span>
           <button data-v="have" class="${v === 'have' ? 'on' : ''}" aria-pressed="${v === 'have'}">I have this</button>
           <button data-v="want" class="${v === 'want' ? 'on' : ''}" aria-pressed="${v === 'want'}">I want this</button>
           <button data-v="nope" class="${v === 'nope' ? 'on' : ''}" aria-pressed="${v === 'nope'}">Not interested</button>
           <a class="small" href="/list/">See my list</a>`
        : `<span class="muted small">Hard to shop for?</span>
           <button data-v="have">I have this</button><button data-v="want">I want this</button><button data-v="nope">Not interested</button>
           <span class="muted small">Add it to <a href="/list/">your list</a> so people can look you up by number.</span>`;
    };
    render();
    if (d) { try { list = await load(d) || { name: '', marks: {} }; render(); } catch {} }
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-v]'); if (!b) return;
      if (!d) { location.href = `/list/?add=${encodeURIComponent(slug)}&as=${b.dataset.v}`; return; }
      list = list || { name: '', marks: {} };
      if (list.marks[slug] === b.dataset.v) delete list.marks[slug]; else list.marks[slug] = b.dataset.v;
      render();
      try { await save(d, list); } catch { box.insertAdjacentHTML('beforeend', '<span class="reg-err">Couldn\'t save. Try again in a minute.</span>'); }
    });
  });

  // ---- /list/ page ----
  const page = $('.reg');
  if (!page) return;
  const params = new URLSearchParams(location.search);
  let me = null, filter = 'all', mine = null;

  function switchTab(t) {
    document.querySelectorAll('.reg-tabs .chip').forEach((x) => { const on = x.dataset.tab === t; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    document.querySelectorAll('.reg-panel').forEach((p) => { p.hidden = p.dataset.panel !== t; });
  }
  $('.reg-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) switchTab(b.dataset.tab); });
  const err = (form, msg) => { let p = form.querySelector('.reg-err'); if (!p) { p = document.createElement('p'); p.className = 'reg-err'; form.append(p); } p.hidden = !msg; p.textContent = msg || ''; };

  function renderMine() {
    $('[data-step=phone]').hidden = !!me;
    $('[data-step=list]').hidden = !me;
    if (!me) return;
    const marks = mine.marks;
    const vals = Object.values(marks);
    $('.reg-who').textContent = `${mine.name || 'Your list'} · ${fmt(me)}`;
    $('.reg-count').textContent = `${vals.filter((v) => v === 'want').length} wanted, ${vals.filter((v) => v === 'have').length} owned, ${vals.filter((v) => v === 'nope').length} not interested`;
    const shown = items.filter((it) => filter === 'all' || marks[it.s] === filter);
    $('[data-step=list] .reg-items').innerHTML = shown.map((it) => `<li class="reg-item">${thumb(it)}<div><a href="/p/${it.s}/">${esc(it.n)}</a><small>${esc(it.c)}</small></div>
      <button data-s="${it.s}" data-v="have" class="${marks[it.s] === 'have' ? 'on' : ''}" aria-pressed="${marks[it.s] === 'have'}">Has it</button>
      <button data-s="${it.s}" data-v="want" class="${marks[it.s] === 'want' ? 'on' : ''}" aria-pressed="${marks[it.s] === 'want'}">Want it</button>
      <button data-s="${it.s}" data-v="nope" class="${marks[it.s] === 'nope' ? 'on' : ''}" aria-pressed="${marks[it.s] === 'nope'}">Not interested</button></li>`).join('') || '<li class="muted">Nothing here yet.</li>';
  }
  let saveChain = Promise.resolve();
  const persist = () => { saveChain = saveChain.then(() => save(me, mine)).catch(() => { $('.reg-save-msg').hidden = false; }); };

  async function openMine(d, name) {
    const f = $('[data-step=phone]');
    try { mine = await load(d); } catch { return err(f, "Couldn't reach the list right now. Try again in a minute."); }
    me = d; localStorage.setItem(MY, d);
    let changed = false;
    if (!mine) { mine = { name: name || '', marks: {} }; changed = true; }
    if (name && name !== mine.name) { mine.name = name; changed = true; }
    const add = params.get('add'), as = params.get('as');
    if (add && bySlug[add] && ['have', 'want', 'nope'].includes(as)) { mine.marks[add] = as; changed = true; history.replaceState(null, '', '/list/'); }
    if (changed) persist();
    renderMine();
  }

  $('[data-step=phone]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target, d = digits(f.phone.value);
    if (!valid(d)) return err(f, 'Enter a 10-digit US or Canada number.');
    err(f, ''); openMine(d, f.first.value.trim());
  });
  $('[data-step=list] .reg-items').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]'); if (!b) return;
    const m = mine.marks;
    if (m[b.dataset.s] === b.dataset.v) delete m[b.dataset.s]; else m[b.dataset.s] = b.dataset.v;
    renderMine(); persist();
  });
  $('.reg-filter').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; document.querySelectorAll('.reg-filter .chip').forEach((x) => x.classList.toggle('on', x === b)); renderMine();
  });
  $('[data-switch]').addEventListener('click', () => { me = null; mine = null; localStorage.removeItem(MY); renderMine(); });

  function listHtml(l) {
    const sec = (v, title) => {
      const xs = items.filter((it) => l.marks[it.s] === v);
      return `<h3>${title} (${xs.length})</h3>` + (xs.length ? `<ul class="reg-items">${xs.map((it) => `<li class="reg-item">${thumb(it)}<div><a href="/p/${it.s}/">${esc(it.n)}</a><small>${esc(it.c)}</small></div></li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>');
    };
    return `<h2>${esc(l.name || 'His')}${l.name ? '’s' : ''} list</h2>${sec('want', 'He wants')}${sec('have', 'Skip these, he has them')}${sec('nope', "Skip these, he's not interested")}`;
  }
  async function lookup(d) {
    const out = $('.reg-result');
    out.innerHTML = '<p class="muted">Looking…</p>';
    let l;
    try { l = await load(d); } catch { out.innerHTML = '<p class="note">Couldn\'t reach the lists right now. Try again in a minute.</p>'; return; }
    out.innerHTML = l && Object.keys(l.marks).length ? listHtml(l) + `<p class="reg-own"><button class="btn-outline" data-edit>This is my list: edit it</button></p>`
      : `<p class="note">No list for ${fmt(d)} yet. If it's your number, <button class="linkish" data-edit>start your list</button>.<br>Otherwise, send him <a href="/list/">this page</a> so he can make one. Until then, <a href="/gifts/">browse every find</a>.</p>`;
  }
  $('[data-step=lookup]').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = digits(e.target.phone.value);
    if (!valid(d)) return err(e.target, 'Enter his 10-digit US or Canada number.');
    err(e.target, ''); lookup(d);
  });

  $('.reg-result').addEventListener('click', (e) => {
    if (!e.target.closest('[data-edit]')) return;
    const d = digits($('[data-step=lookup] [name=phone]').value);
    switchTab('mine'); openMine(d); window.scrollTo({ top: $('.reg-tabs').offsetTop - 20, behavior: 'smooth' });
  });

  // Returning visitors (number saved in this browser) land straight on their editable list.
  if (params.get('add') || params.get('edit') !== null || myNumber()) switchTab('mine');
  if (myNumber()) openMine(myNumber());
})();
