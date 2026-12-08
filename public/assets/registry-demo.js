// Registry DEMO: everything is stored in localStorage. No server, no texts sent.
(() => {
  const items = window.REG_ITEMS || [];
  const KEY = 'tgwhia-registry-demo';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
  const digits = (v) => { let d = String(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d; };
  const fmt = (d) => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let db = load(); // { me: {phone, first, optin, marks:{slug:'have'|'want'}} }
  let pending = null, filter = 'all';

  const step = (name) => document.querySelectorAll('[data-panel=mine] .reg-step').forEach((el) => { el.hidden = el.dataset.step !== name; });
  const thumb = (it) => (it.i ? `<img src="${esc(it.i)}" alt="" loading="lazy">` : '<span class="reg-ph"></span>');

  function renderList() {
    const me = db.me; if (!me) return step('phone');
    step('list');
    $('.reg-who').textContent = `${me.first} · ${fmt(me.phone)}`;
    const marks = me.marks || {};
    const vals = Object.values(marks);
    $('.reg-count').textContent = `${vals.filter((v) => v === 'want').length} wanted, ${vals.filter((v) => v === 'have').length} owned`;
    $('[data-optin]').checked = !!me.optin;
    const shown = items.filter((it) => filter === 'all' || marks[it.s] === filter);
    $('.reg-items').innerHTML = shown.map((it) => `<li class="reg-item">${thumb(it)}<div><a href="/p/${it.s}/">${esc(it.n)}</a><small>${esc(it.c)}</small></div>
      <button data-s="${it.s}" data-v="have" class="${marks[it.s] === 'have' ? 'on' : ''}" aria-pressed="${marks[it.s] === 'have'}">Has it</button>
      <button data-s="${it.s}" data-v="want" class="${marks[it.s] === 'want' ? 'on' : ''}" aria-pressed="${marks[it.s] === 'want'}">Want it</button></li>`).join('') || '<li class="muted">Nothing here yet.</li>';
  }

  function listHtml(me) {
    const marks = me.marks || {};
    const sec = (v, title) => {
      const xs = items.filter((it) => marks[it.s] === v);
      return `<h3>${title} (${xs.length})</h3>` + (xs.length ? `<ul class="reg-items">${xs.map((it) => `<li class="reg-item">${thumb(it)}<div><a href="/p/${it.s}/">${esc(it.n)}</a><small>${esc(it.c)}</small></div></li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>');
    };
    return `<h2>${esc(me.first)}'s list</h2>${sec('want', 'He wants')}${sec('have', "Skip these, he has them")}`;
  }

  $('[data-step=phone]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target, d = digits(f.phone.value);
    if (d.length !== 10) { alertMsg(f, 'Enter a 10-digit US or Canada number.'); return; }
    pending = { phone: d, first: f.first.value.trim() };
    step('code'); $('[data-step=code] input').focus();
  });
  function alertMsg(form, msg) { let p = form.querySelector('.reg-err'); if (!p) { p = document.createElement('p'); p.className = 'reg-err'; form.append(p); } p.hidden = false; p.textContent = msg; }
  $('[data-step=code]').addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.code.value.trim() !== '123456') return alertMsg(e.target, "That code doesn't match. (Demo code: 123456)");
    const old = db.me && db.me.phone === pending.phone ? db.me : null;
    db.me = { ...pending, optin: old ? old.optin : false, marks: old ? old.marks : {} };
    save(db); renderList();
  });
  $('.reg-items').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]'); if (!b) return;
    const m = db.me.marks; m[b.dataset.s] = m[b.dataset.s] === b.dataset.v ? undefined : b.dataset.v;
    if (!m[b.dataset.s]) delete m[b.dataset.s];
    save(db); renderList();
  });
  $('[data-optin]').addEventListener('change', (e) => { db.me.optin = e.target.checked; save(db); });
  $('.reg-filter').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; document.querySelectorAll('.reg-filter .chip').forEach((x) => x.classList.toggle('on', x === b)); renderList();
  });
  $('[data-share]').addEventListener('click', async () => {
    const url = `${location.origin}/registry-demo/#list=demo-${btoa(db.me.phone).replace(/=/g, '').slice(0, 10)}`;
    try { await navigator.clipboard.writeText(url); } catch {}
    const m = $('.reg-share-msg'); m.hidden = false; m.textContent = `Share link copied: ${url} (in the real version this is a long random link he can turn off any time).`;
  });
  $('[data-delete]').addEventListener('click', () => { delete db.me; save(db); step('phone'); });

  $('[data-step=lookup]').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = digits(e.target.phone.value), out = $('.reg-result');
    const me = db.me;
    if (me && me.phone === d && me.optin) out.innerHTML = listHtml(me);
    else out.innerHTML = `<p class="note">No shared list for that number. He may not have signed up, or he keeps his list private. Ask him for his share link.</p>`;
  });
  if (location.hash.startsWith('#list=') && db.me) { switchTab('find'); $('.reg-result').innerHTML = listHtml(db.me); }

  function switchTab(t) {
    document.querySelectorAll('.reg-tabs .chip').forEach((x) => { const on = x.dataset.tab === t; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    document.querySelectorAll('.reg-panel').forEach((p) => { p.hidden = p.dataset.panel !== t; });
  }
  $('.reg-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) switchTab(b.dataset.tab); });
  renderList();
})();
