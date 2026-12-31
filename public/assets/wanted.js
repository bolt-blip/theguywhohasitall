// "Most wanted" page (/wanted/): visitors suggest items and add their "I want this" to other people's suggestions.
// Firestore REST, no sign-in. The limits (name format, blocked words, +1 at a time) live in firestore.rules.
(() => {
  const page = document.querySelector('[data-wanted]');
  if (!page) return;
  const cfg = window.REG_CFG, mod = window.WANTED_MOD, items = window.REG_ITEMS || [];
  const HIDE_AT = 3; // reports before a suggestion disappears until someone reviews it
  const PAGE = 50;
  const docs = `projects/${cfg.projectId}/databases/(default)/documents`;
  const api = (path) => `https://firestore.googleapis.com/v1/${docs}${path}?key=${cfg.apiKey}`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s) => page.querySelector(s);
  const track = (name, params) => { if (window.gtag) gtag('event', name, params); };

  // Must match idFor() in firestore.rules: the same name always lands on the same suggestion.
  const idFor = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
  const saved = (key) => { try { return new Set(JSON.parse(localStorage.getItem(key)) || []); } catch { return new Set(); } };
  const remember = (key, set) => { try { localStorage.setItem(key, JSON.stringify([...set])); } catch {} };
  const wanted = saved('tgwhia-wanted'), reported = saved('tgwhia-reported');

  const post = async (path, body) => {
    const r = await fetch(api(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error('save ' + r.status), { status: r.status });
    return r.json();
  };
  const stamp = (fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' });
  const parse = (d) => ({ id: d.name.split('/').pop(), name: d.fields.name.stringValue, wants: Number(d.fields.wants.integerValue), reports: Number(d.fields.reports.integerValue) });

  async function query(field) {
    const rows = await post(':runQuery', { structuredQuery: {
      from: [{ collectionId: 'suggestions' }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit: PAGE,
    } });
    return rows.filter((r) => r.document).map((r) => parse(r.document));
  }
  const add1 = (id, field) => post(':commit', { writes: [{
    transform: { document: `${docs}/suggestions/${id}`, fieldTransforms: [{ fieldPath: field, increment: { integerValue: '1' } }, stamp('updated')] },
    currentDocument: { exists: true },
  }] });
  // The database allows one change per second per item, so if someone else tapped it just now, wait and try once more.
  const bump = (id, field) => add1(id, field).catch(async (e) => {
    if (e.status !== 403) throw e;
    await new Promise((r) => setTimeout(r, 1200));
    return add1(id, field);
  });
  const create = (id, name) => post(':commit', { writes: [
    { update: { name: `${docs}/suggestions/${id}`, fields: { name: { stringValue: name }, wants: { integerValue: '1' }, reports: { integerValue: '0' } } },
      updateTransforms: [stamp('created'), stamp('updated')], currentDocument: { exists: false } },
    { transform: { document: `${docs}/meta/suggest`, fieldTransforms: [stamp('updated')] } },
  ] });
  async function find(id) {
    const r = await fetch(api('/suggestions/' + id));
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('load ' + r.status);
    return parse(await r.json());
  }

  let sort = 'wants', rows = [];
  const visible = (s) => !mod.hide.includes(s.id) && !reported.has(s.id) && (s.reports < HIDE_AT || mod.keep.includes(s.id));
  function render() {
    const shown = rows.filter(visible);
    $('[data-list]').innerHTML = shown.map((s) => {
      const slug = mod.added[s.id], mine = wanted.has(s.id);
      return `<li class="want${s.id === location.hash.slice(1) ? ' is-new' : ''}">
        <div class="want-count"><strong>${s.wants}</strong><span>${s.wants === 1 ? 'wants it' : 'want it'}</span></div>
        <div class="want-name"><h3>${esc(s.name)}</h3>${slug ? `<a href="/p/${esc(slug)}/">It's on the site now. See it →</a>` : `<button class="want-report" data-report="${s.id}" aria-label="Report ${esc(s.name)}">Report</button>`}</div>
        <button class="btn-outline${mine ? ' on' : ''}" data-want="${s.id}" ${mine ? 'disabled' : ''} aria-label="${mine ? 'You want' : 'I want'} ${esc(s.name)}">${mine ? 'You want this ✓' : 'I want this too'}</button>
      </li>`;
    }).join('') || '<li class="muted want-empty">Nobody has suggested anything yet. Be the first.</li>';
  }
  async function refresh() {
    try { rows = await query(sort); render(); }
    catch { $('[data-list]').innerHTML = '<li class="muted want-empty">Couldn\'t load the list right now. Try again in a minute.</li>'; }
  }

  const msg = (html, bad = false) => { const m = $('[data-msg]'); m.innerHTML = html; m.classList.toggle('reg-err', bad); m.hidden = !html; };
  const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const onSite = (name) => {
    const w = words(name);
    return items.find((it) => { const have = words(it.n); return w.join() === have.join() || (w.length > 1 && w.every((x) => have.includes(x))); });
  };

  async function suggest(name, anyway) {
    const id = idFor(name);
    const match = !anyway && onSite(name);
    if (match) return msg(`Good news, we already have <a href="/p/${esc(match.s)}/">${esc(match.n)}</a>. <button type="button" class="linkish" data-anyway>Mine is different, add it</button>`);
    try {
      let s = await find(id);
      if (s && !visible(s)) return msg("We can't add that one.", true);
      const existed = !!s;
      if (!existed) { await create(id, name); s = { id, name, wants: 1, reports: 0 }; }
      else if (!wanted.has(id)) { await bump(id, 'wants'); s.wants++; }
      msg(existed ? `Someone already suggested ${esc(s.name)}, so we counted you in.` : `Added. ${esc(name)} is on the list for everyone to see.`);
      wanted.add(id); remember('tgwhia-wanted', wanted);
      rows = [s, ...rows.filter((r) => r.id !== id)];
      if (sort === 'wants') rows.sort((a, b) => b.wants - a.wants);
      history.replaceState(null, '', '#' + id);
      render();
      $('form').reset();
      track(existed ? 'suggestion_want' : 'suggestion_add', { item: s.name });
    } catch (e) {
      msg(e.status === 403 ? "Couldn't add that. Use just the product name, with no links or rude words. If yours looks fine, try again in 10 seconds."
        : "Couldn't save that. Try again in a minute.", true);
    }
  }
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = e.target.item.value.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 &'().,+!-]{2,59}$/.test(name)) return msg('Enter a product name, 3 to 60 characters. Plain letters and numbers only.', true);
    const b = e.target.querySelector('button'); b.disabled = true;
    await suggest(name); b.disabled = false;
  });
  $('[data-msg]').addEventListener('click', (e) => {
    if (e.target.closest('[data-anyway]')) suggest($('form').item.value.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim(), true);
  });

  $('[data-list]').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.want || b.dataset.report, s = rows.find((r) => r.id === id);
    const report = !!b.dataset.report;
    b.disabled = true;
    try {
      await bump(id, report ? 'reports' : 'wants');
      if (report) { reported.add(id); remember('tgwhia-reported', reported); msg('Thanks. We hid that one for you and will take a look.'); }
      else { s.wants++; wanted.add(id); remember('tgwhia-wanted', wanted); track('suggestion_want', { item: s.name }); }
      render();
    } catch { b.disabled = false; msg("Couldn't save that. Try again in a few seconds.", true); }
  });
  $('[data-sorts]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort-by]'); if (!b) return;
    sort = b.dataset.sortBy;
    page.querySelectorAll('[data-sort-by]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    refresh();
  });
  refresh();
})();
