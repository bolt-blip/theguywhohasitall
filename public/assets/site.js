// Filter bars: category chips, price chips and sort for the grid that follows
document.querySelectorAll('[data-filterbar]').forEach((bar) => {
  const grid = bar.nextElementSibling;
  if (!grid || !grid.classList.contains('grid-finds')) return;
  const cards = [...grid.querySelectorAll('.card')];
  cards.forEach((c, i) => { c.dataset.order = i; });
  const state = { cat: 'all', price: 'all', sort: 'default' };
  const count = bar.querySelector('.filter-count');
  let empty = null;
  const apply = () => {
    let shown = 0;
    const [min, max] = state.price === 'all' ? [] : state.price.split('-').map((v) => (v === '' ? null : Number(v)));
    cards.forEach((c) => {
      const p = c.dataset.price === '' ? null : Number(c.dataset.price);
      const okCat = state.cat === 'all' || c.dataset.cat === state.cat;
      const okPrice = state.price === 'all' || (p != null && p >= min && (max == null || p < max));
      c.hidden = !(okCat && okPrice);
      if (!c.hidden) shown++;
    });
    const sorted = [...cards].sort((a, b) => {
      if (state.sort === 'default') return a.dataset.order - b.dataset.order;
      const pa = a.dataset.price === '' ? null : Number(a.dataset.price);
      const pb = b.dataset.price === '' ? null : Number(b.dataset.price);
      if (pa == null && pb == null) return a.dataset.order - b.dataset.order;
      if (pa == null) return 1;
      if (pb == null) return -1;
      return state.sort === 'price-asc' ? pa - pb : pb - pa;
    });
    sorted.forEach((c) => grid.appendChild(c));
    if (count) count.textContent = shown === cards.length ? `${shown} gifts` : `Showing ${shown} of ${cards.length} gifts`;
    if (!empty) { empty = document.createElement('p'); empty.className = 'muted filter-empty'; empty.textContent = 'Nothing matches that combo yet. Try another budget or category.'; grid.after(empty); }
    empty.hidden = shown > 0;
  };
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-value]');
    if (!b) return;
    const group = b.closest('[data-group]');
    group.querySelectorAll('[data-value]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    state[group.dataset.group] = b.dataset.value;
    apply();
  });
  const sel = bar.querySelector('[data-sort]');
  if (sel) sel.addEventListener('change', () => { state.sort = sel.value; apply(); });
  apply();
});
// Newsletter form placeholder until a provider is connected
document.querySelectorAll('form[data-pending]').forEach((f) => {
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const m = f.querySelector('.news-msg');
    m.hidden = false;
    m.textContent = "Thanks! Signups open very soon. We'll be in touch.";
  });
});

// Live newsletter form (Kit): submit in the background, fall back to a normal post
document.querySelectorAll('form[data-live]').forEach((f) => {
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = f.querySelector('.news-msg');
    const b = f.querySelector('button');
    b.disabled = true;
    try {
      const r = await fetch(f.action, { method: 'POST', body: new FormData(f), headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(r.status);
      m.hidden = false;
      m.textContent = "You're in. Check your inbox to confirm, then look out for Friday.";
      f.querySelector('input').value = '';
      if (window.gtag) gtag('event', 'sign_up', { method: 'newsletter' });
    } catch (err) {
      f.submit();
    } finally { b.disabled = false; }
  });
});

// Outbound clicks to stores: one GA4 event per click, with the product and the store
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="http"]');
  if (!a || !window.gtag || a.host === location.host) return;
  const product = a.dataset.out || '';
  gtag('event', product ? 'store_click' : 'outbound_link', {
    product,
    store: a.host.replace(/^www\./, ''),
    link_url: a.href,
    page_type: location.pathname.split('/')[1] || 'home',
    transport_type: 'beacon',
  });
});

// Gift finder quiz
document.querySelectorAll('[data-quiz]').forEach((form) => {
  const steps = [...form.querySelectorAll('.quiz-step')];
  const result = form.querySelector('[data-result]');
  const grid = document.querySelector('[data-quiz-grid]');
  const more = document.querySelector('[data-quiz-more]');
  const cards = [...grid.querySelectorAll('.card')];
  let shownMax = 12;
  const show = (n) => {
    steps.forEach((s, i) => { s.hidden = i !== n; });
    result.hidden = true; grid.hidden = true; more.hidden = true;
    const first = steps[n] && steps[n].querySelector('input');
    if (first && n > 0) steps[n].querySelector('legend').scrollIntoView({ block: 'nearest' });
  };
  const step = () => steps.findIndex((s) => !s.hidden);
  const val = (name) => form.querySelector(`input[name="${name}"]:checked`);
  const finish = () => {
    const who = val('who');
    const cats = [...form.querySelectorAll('input[name="cat"]:checked')].map((i) => i.value);
    const budget = val('budget').value;
    const vibe = val('vibe');
    const vibeCats = (vibe.dataset.cats || '').split(' ').filter(Boolean);
    const [min, max] = budget === 'any' ? [null, null] : budget.split('-').map((v) => (v === '' ? null : Number(v)));
    const inBudget = (c) => {
      if (budget === 'any') return true;
      const p = c.dataset.price === '' ? null : Number(c.dataset.price);
      return p != null && p >= min && (max == null || p < max);
    };
    const score = (c) => (cats.includes(c.dataset.cat) ? 4 : 0) + (vibeCats.includes(c.dataset.cat) ? 1.5 : 0)
      + (c.dataset.photo === '1' ? 1 : 0) + (c.dataset.featured === '1' ? 0.5 : 0) + Math.random() * 0.4;
    let pool = cards.filter(inBudget);
    if (cats.length && pool.filter((c) => cats.includes(c.dataset.cat)).length >= 3) pool = pool.filter((c) => cats.includes(c.dataset.cat) || vibeCats.includes(c.dataset.cat));
    const ranked = pool.map((c) => [score(c), c]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    cards.forEach((c) => { c.hidden = true; });
    ranked.forEach((c) => grid.appendChild(c));
    shownMax = 12;
    const render = () => {
      ranked.forEach((c, i) => { c.hidden = i >= shownMax; });
      more.hidden = ranked.length <= shownMax;
    };
    render();
    more.querySelector('button').onclick = () => { shownMax += 12; render(); };
    steps.forEach((s) => { s.hidden = true; });
    result.hidden = false; grid.hidden = false;
    const label = who.dataset.label.toLowerCase();
    form.querySelector('[data-result-title]').textContent = who.value === 'friend' ? 'Our picks for him' : `Our picks for your ${label}`;
    form.querySelector('[data-result-sub]').textContent = ranked.length
      ? `${ranked.length} ${ranked.length === 1 ? 'match' : 'matches'}, best first. Tap any gift to see why it made the list.`
      : 'Nothing fits that budget yet. Try "Not sure yet" or another budget.';
    const gl = form.querySelector('[data-guide-link]');
    gl.href = who.dataset.guide;
    gl.textContent = who.value === 'friend' ? 'Read the full guide →' : `Read our full ${label} guide →`;
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (window.gtag) gtag('event', 'quiz_complete', { who: who.value, interests: cats.join(',') || 'none', budget, vibe: vibe.value, matches: ranked.length });
  };
  form.addEventListener('change', (e) => {
    const n = step();
    if (e.target.type !== 'radio') return;
    if (n === 0 && window.gtag) gtag('event', 'quiz_start', { who: e.target.value });
    if (n === steps.length - 1) finish(); else show(n + 1);
  });
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]')) show(step() + 1);
    if (e.target.closest('[data-back]')) show(step() - 1);
    if (e.target.closest('[data-restart]')) { form.reset(); show(0); form.scrollIntoView({ block: 'start' }); }
  });
  form.addEventListener('submit', (e) => e.preventDefault());
});
