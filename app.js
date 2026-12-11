const theme = document.getElementById('theme');
const root = document.documentElement;
const preferred = window.matchMedia('(prefers-color-scheme: dark)');
const activeTheme = () => root.dataset.theme || (preferred.matches ? 'dark' : 'light');
function updateThemeButton() {
  const label = activeTheme() === 'dark' ? '切换浅色模式' : '切换深色模式';
  theme?.setAttribute('aria-label', label);
  if (theme) theme.title = label;
}
theme?.addEventListener('click', () => {
  root.dataset.theme = activeTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('dfn-theme', root.dataset.theme); } catch {}
  updateThemeButton();
});
preferred.addEventListener('change', updateThemeButton);
updateThemeButton();

const input = document.getElementById('search');
const count = document.getElementById('result-count');
const empty = document.getElementById('empty');
const cards = [...document.querySelectorAll('.post-card')];
const filters = [...document.querySelectorAll('[data-filter]')];
let filter = '全部';
function display() {
  const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  let hits = 0;
  for (const card of cards) {
    const text = card.dataset.search.toLocaleLowerCase();
    const match = (filter === '全部' || filter === card.dataset.category) && terms.every(term => text.includes(term));
    card.hidden = !match;
    if (match) hits++;
  }
  count.textContent = hits + ' 篇文章';
  empty.hidden = hits > 0;
}
input?.addEventListener('input', display);
input?.addEventListener('search', display);
filters.forEach(button => button.addEventListener('click', () => {
  filter = button.dataset.filter;
  filters.forEach(target => target.setAttribute('aria-pressed', String(button === target)));
  display();
}));
