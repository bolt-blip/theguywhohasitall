// Homepage category filter for "This week's finds"
document.querySelectorAll('.filters').forEach((group) => {
  const cards = group.closest('section').querySelectorAll('.card');
  group.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    group.querySelectorAll('[data-filter]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    cards.forEach((c) => { c.hidden = b.dataset.filter !== 'all' && c.dataset.cat !== b.dataset.filter; });
  });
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
