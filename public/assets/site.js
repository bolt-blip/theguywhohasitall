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
