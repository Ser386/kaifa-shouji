const theme = document.getElementById('theme');
const root = document.documentElement;
const activeTheme = () => root.dataset.theme === 'dark' ? 'dark' : 'light';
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
updateThemeButton();

const input = document.getElementById('search');
const count = document.getElementById('result-count');
const empty = document.getElementById('empty');
const cards = [...document.querySelectorAll('.post-card')];
const filters = [...document.querySelectorAll('[data-filter]')];
let filter = 'all';
function display() {
  const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  let hits = 0;
  for (const card of cards) {
    const text = card.dataset.search.toLocaleLowerCase();
    const match = (filter === 'all' || filter === card.dataset.category) && terms.every(term => text.includes(term));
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

// Track headings without changing the URL or moving keyboard focus on scroll.
const outlines = [...document.querySelectorAll('[data-scroll-outline]')];
const header = document.querySelector('.sitehead');
const narrowLayout = matchMedia('(max-width: 760px)');
const targets = outlines[0] ? [...outlines[0].querySelectorAll('[data-heading]')]
  .map(link => document.getElementById(link.dataset.heading)).filter(Boolean) : [];
if (targets.length) {
  let queued = false;
  let activeSection = '';
  function syncHeaderHeight() {
    root.style.setProperty('--site-head-height', narrowLayout.matches ? '0px' : `${header.offsetHeight}px`);
    queueOutlineUpdate();
  }
  function updateOutline() {
    queued = false;
    const trigger = (narrowLayout.matches ? 0 : header.getBoundingClientRect().bottom) + 64;
    let current = targets[0];
    for (const target of targets) {
      if (target.getBoundingClientRect().top <= trigger) current = target;
    }
    const scrollRoot = document.scrollingElement;
    if (scrollRoot.scrollTop > 4 && scrollRoot.scrollTop + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 3) {
      current = targets.at(-1);
    }
    if (activeSection === current.id) return;
    activeSection = current.id;
    for (const nav of outlines) {
      for (const link of nav.querySelectorAll('[data-heading]')) {
        if (link.dataset.heading === activeSection) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      }
      const match = nav.querySelector('[aria-current]');
      const panel = nav.closest('.rail-desktop');
      if (match && panel?.clientHeight && panel.scrollHeight > panel.clientHeight) {
        const active = match.getBoundingClientRect();
        const frame = panel.getBoundingClientRect();
        if (active.bottom > frame.bottom - 8) panel.scrollTop += active.bottom - frame.bottom + 8;
        if (active.top < frame.top + 8) panel.scrollTop -= frame.top + 8 - active.top;
      }
    }
  }
  function queueOutlineUpdate() {
    if (!queued) { queued = true; requestAnimationFrame(updateOutline); }
  }
  window.addEventListener('scroll',queueOutlineUpdate,{passive:true});
  window.addEventListener('resize',syncHeaderHeight);
  window.addEventListener('hashchange',queueOutlineUpdate);
  window.addEventListener('load',queueOutlineUpdate,{once:true});
  if ('ResizeObserver' in window) new ResizeObserver(syncHeaderHeight).observe(header);
  syncHeaderHeight();
}
