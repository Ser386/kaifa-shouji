import { readFile, writeFile } from 'node:fs/promises';
import { posts } from './posts.mjs';
import { columns, columnsById, trail } from './columns.mjs';

const icon = (name, body) => `<svg class="icon ${name}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const search = icon('glass','<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>');
const moon = icon('moon','<path d="M21 12.8A8.6 8.6 0 0 1 11.2 3 8.6 8.6 0 1 0 21 12.8Z"/>');
const clock = icon('clock','<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 1.8"/>');
const folder = icon('folder','<path d="M3 8a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 13h.02m4 0h.02m-3 2.5a1.5 1.5 0 0 0 2 0"/>');
const arrow = icon('column-arrow','<path d="M5 12h13m-5-5 5 5-5 5"/>');
const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const path = p => './' + p.slug + '.html';
const columnPath = c => './column-' + c.id + '.html';
const topColumns = columns.filter(c => !c.parent);
const postTrails = new Map(posts.map(p => [p, trail(p.column)]));
const listFor = c => posts.filter(p => postTrails.get(p).includes(c));
const tag = p => `<span class="tag ${p.color}">${esc(columnsById.get(p.column).name)}</span>`;
const meta = p => `<div class="meta"><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time><span>${clock}${p.minutes} 分钟阅读</span></div>`;
const mark = '<span class="mark" aria-hidden="true"><svg viewBox="0 0 32 32" width="28" height="28" fill="none"><path d="m12 10-5 6 5 6m8-12 5 6-5 6m-2-14-4 16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const nav = current => `<header class="sitehead"><div class="shell bar"><a class="brand" href="./">${mark}<span>开发手记<small>DEV FIELD NOTES</small></span></a><nav aria-label="主导航"><a href="./"${current === 'home' ? ' aria-current="page"' : ''}>首页</a><a class="nav-columns" href="./#columns"${current === 'column' ? ' aria-current="location"' : ''}>${folder}专栏</a><a href="./#articles">文章</a><a href="./about.html"${current === 'about' ? ' aria-current="page"' : ''}>关于</a></nav><button type="button" id="theme" class="theme" aria-label="切换深色模式" title="切换外观">${moon}</button></div></header>`;
const foot = '<footer class="shell foot"><span>开发手记 <span class="divider">/</span> 一个中文技术博客</span><span>示例内容 · 不含个人资料</span></footer>';
const panel = (title, list, kind) => `<aside class="side-rail side-rail--${kind}"><div class="rail-card rail-desktop"><nav aria-label="${title}"${kind === 'outline' ? ' data-scroll-outline' : ''}><p class="rail-heading">${title}</p>${list}</nav></div><details class="rail-card rail-mobile"><summary>${title}</summary><nav aria-label="${title}"${kind === 'outline' ? ' data-scroll-outline' : ''}>${list}</nav></details></aside>`;
function menu(current, chain) {
  const leaf = chain.at(-1);
  const category = (c, depth=0) => {
    const child = columns.filter(x => x.parent === c.id && !x.hiddenFromSidebar);
    const exact = c === leaf;
    const parent = chain.includes(c) && !exact;
    return `<li><a class="rail-link${parent ? ' is-ancestor' : ''}" href="${columnPath(c)}"${exact ? ` aria-current="${current === 'column' ? 'page' : 'location'}"` : ''}>${depth ? '' : icon('rail-icon', c.glyph)}<span>${esc(c.name)}</span></a>${child.length ? `<ul class="rail-nested">${child.map(x => category(x, depth+1)).join('')}</ul>` : ''}</li>`;
  };
  return panel('站内导航',`<ul class="rail-list"><li><a class="rail-link" href="./"${current === 'home' ? ' aria-current="page"' : ''}>${folder}<span>首页</span></a></li></ul><p class="rail-label">技术专栏</p><ul class="rail-list">${topColumns.map(c => category(c)).join('')}</ul><ul class="rail-list rail-secondary"><li><a class="rail-link" href="./#articles">全部文章</a></li><li><a class="rail-link" href="./about.html"${current === 'about' ? ' aria-current="page"' : ''}>关于博客</a></li></ul>`,'menu');
}
function outline(entries) {
  const groups = [];
  for (const e of entries) {
    if (e.level === 3 && groups.length) groups.at(-1).children.push(e);
    else groups.push({...e,children:[]});
  }
  const link = e => `<a class="rail-link outline-link" href="#${esc(e.id)}" data-heading="${esc(e.id)}">${esc(e.label)}</a>`;
  const items = groups.map(g => `<li>${link(g)}${g.children.length ? `<ul class="rail-nested">${g.children.map(child => `<li>${link(child)}</li>`).join('')}</ul>` : ''}</li>`).join('');
  return panel('本页目录',`<ul class="rail-list outline-list">${items}</ul>`,'outline');
}
// Keep published heading IDs usable and give subsections stable, linkable IDs.
function articleOutline(body) {
  const entries = [];
  const ids = new Set([...body.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  let section=0, subsection=0;
  const decode = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) => ({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[key]);
  const html = body.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (_, raw, attrs, inner) => {
    const level = Number(raw);
    if (level === 2) { section++; subsection=0; } else subsection++;
    const existing = attrs.match(/\bid="([^"]+)"/)?.[1];
    let id = existing || (level === 2 ? `section-${section}` : `section-${section}-${subsection}`);
    if (!existing) {
      while (ids.has(id)) id += '-heading';
      ids.add(id);
    }
    entries.push({level,id,label:decode(inner.replace(/<[^>]*>/g,'')).replace(/\s+/g,' ').trim()});
    return `<h${level}${attrs}${existing ? '' : ` id="${esc(id)}"`}>${inner}</h${level}>`;
  });
  return {html,entries};
}
const codeAssets = '<link rel="stylesheet" href="./code-highlight.css?v=1"><script src="./highlight.min.js?v=11.12.0" defer></script><script src="./code-highlight.js?v=1" defer></script>';
const layout = (title, desc, main, current, chain, entries, showCode = false, extraHead = '') => `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="description" content="${esc(desc)}"><title>${esc(title)}</title><link rel="stylesheet" href="./style.css?v=wide-1"><link rel="icon" href="./icon.svg" type="image/svg+xml"><script>try{let t=localStorage.getItem("dfn-theme");if(t)document.documentElement.dataset.theme=t}catch{}</script><script src="./app.js?v=wide-1" defer></script>${showCode ? codeAssets : ''}${extraHead}</head><body><a class="skip" href="#main">跳转至内容</a>${nav(current)}<div class="site-frame">${menu(current,chain)}${outline(entries)}<main id="main" class="main-content" tabindex="-1">${main}</main></div>${foot}</body></html>`;
const heading = (id, title, eyebrow) => `<div class="section-head"><div><p class="eyebrow">${eyebrow}</p><h2 id="${id}">${title}</h2></div></div>`;
const sticker = c => `<span class="column-sticker ${c.tone}" aria-hidden="true">${icon('column-icon', c.glyph)}</span>`;
const tiles = (list, compact=false) => `<ul class="column-grid${compact ? ' column-grid--sub' : ''}">${list.map(c => `<li><a class="column-tile" href="${columnPath(c)}"><span class="column-tile-top">${sticker(c)}${arrow}</span><strong>${esc(c.name)}</strong><span class="column-caption">${esc(c.caption)}</span><span class="column-count">${listFor(c).length} 篇文章</span></a></li>`).join('')}</ul>`;
const breadcrumb = (chain, onColumnPage=false) => `<nav class="crumbs" aria-label="当前位置"><ol><li><a href="./#columns">全部专栏</a></li>${chain.map((c,i) => onColumnPage && i === chain.length-1 ? `<li><span aria-current="page">${esc(c.name)}</span></li>` : `<li><a href="${columnPath(c)}">${esc(c.name)}</a></li>`).join('')}</ol></nav>`;
const item = p => {
  const chain = postTrails.get(p);
  const text = [p.title,p.summary,p.topic,...chain.map(c => c.name),p.body.replace(/<[^>]+>/g,' ')].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
  return `<article class="post-card" data-category="${chain[0].id}" data-search="${esc(text)}"><div class="card-visual ${p.color}" aria-hidden="true"></div><div class="card-body">${tag(p)}<h3><a href="${path(p)}">${esc(p.title)}</a></h3><p>${esc(p.summary)}</p>${meta(p)}</div></article>`;
};
const feature = posts[0];
const featuredSection = feature ? `<section class="section featured" aria-labelledby="featuredTitle">${heading('featuredTitle','精选文章','EDITOR’S PICK')}<article class="featured-card"><div class="featured-copy">${tag(feature)}<h3><a href="${path(feature)}">${esc(feature.title)}</a></h3><p>${esc(feature.summary)}</p>${meta(feature)}<a class="readlink" href="${path(feature)}">阅读全文</a></div><div class="featured-art" aria-hidden="true"><div class="flow"><span>原始资料</span><i></i><span>文本切片</span><i></i><span>证据检索</span><i></i><span>生成回答</span></div></div></article></section>` : '';
const home = `
<section class="hero"><div class="hero-copy"><p class="kicker"><span></span> DEV FIELD NOTES</p><h1>开发手记<span>。</span></h1><p>把复杂的技术讲清楚。<br>从前端、后端到 Agent、测试与计算机基础。</p><a class="primary" href="#articles">浏览全部文章</a></div><div class="hero-graphic" aria-hidden="true"></div></section>
<section id="columns" class="section" aria-labelledby="columnsTitle">${heading('columnsTitle','技术专栏','EXPLORE BY TOPIC')}${tiles(topColumns)}</section>
${featuredSection}
<section id="articles" class="section" aria-labelledby="articlesTitle"><div class="section-head article-head"><div><p class="eyebrow">THE ARCHIVE</p><h2 id="articlesTitle">全部文章</h2></div><label class="searchbox">${search}<span class="sr-only">搜索文章</span><input id="search" type="search" placeholder="搜索文章…" autocomplete="off"></label></div><div class="filters" role="group" aria-label="按专栏筛选"><button type="button" data-filter="all" aria-pressed="true">全部</button>${topColumns.map(c => `<button class="column-filter" type="button" data-filter="${c.id}" aria-pressed="false">${icon('filter-icon',c.glyph)}${esc(c.name)}</button>`).join('')}</div><p id="result-count" class="count" aria-live="polite">${posts.length} 篇文章</p><div class="post-grid">${posts.map(item).join('')}</div><p id="empty" class="empty" hidden>没找到相关文章。可以换一个关键词，或选择「全部」。</p></section>`;
await writeFile('index.html',layout('开发手记 | 中文技术博客','五个技术专栏：前端、后端、Agent 开发、测试开发与计算机基础。',home,'home',[],[
  {id:'columns',label:'技术专栏'},
  ...(feature?[{id:'featuredTitle',label:'精选文章'}]:[]),
  {id:'articles',label:'全部文章'}
]));

function examplePagePath(href) {
  if (!/^\.\/code-examples\/[a-z0-9-]+\/[a-z0-9_-]+\.py$/.test(href)) {
    throw new Error('未知代码示例路径：' + href);
  }
  return href.replace(/\.py$/, '.html');
}

for (const c of columns) {
  const children = columns.filter(child => child.parent === c.id);
  const matches = listFor(c);
  const sub = children.length ? `<section class="section" aria-labelledby="topicsTitle">${heading('topicsTitle','子栏目','SUBTOPICS')}${tiles(children,true)}</section>` : '';
  const catalog = c.codeCatalog ? JSON.parse(await readFile(new URL(c.codeCatalog, import.meta.url), 'utf8')) : null;
  const resources = catalog ? `<section class="section" aria-labelledby="examplesTitle">${heading('examplesTitle',esc(catalog.heading ?? catalog.title),'CODE EXAMPLES')}<div class="prose"><p>${esc(catalog.intro)} <a href="${esc(catalog.article)}">返回原文</a></p>${catalog.groups.map(group => `<h3>${esc(group.name)}</h3>${group.article ? `<p><a href="${esc(group.article)}">返回原文</a></p>` : ''}<ul>${group.files.map(file => `<li><a href="${esc(examplePagePath(file.href))}">${esc(file.title)}（.py）</a></li>`).join('')}</ul>`).join('')}</div></section>` : '';
  const entries = matches.length ? `<p class="count">${matches.length} 篇文章</p><div class="post-grid">${matches.map(item).join('')}</div>` : '<p class="empty">这个栏目暂时还没有文章。</p>';
  const content = `<section class="section column-page" aria-labelledby="columnTitle">${breadcrumb(trail(c.id),true)}<div class="column-banner">${sticker(c)}<div><p class="eyebrow">DEV FIELD NOTES / 专栏</p><h1 id="columnTitle">${esc(c.name)}</h1><p>${esc(c.caption)}</p></div></div></section>${sub}${resources}<section class="section" aria-labelledby="entriesTitle">${heading('entriesTitle','专栏文章','ARTICLES')}${entries}</section>`;
  await writeFile(columnPath(c),layout(c.name+' | 开发手记',c.caption,content,'column',trail(c.id),[
    {id:'columnTitle',label:c.name},
    ...(children.length ? [{id:'topicsTitle',label:'子栏目'}] : []),
    ...(catalog ? [{id:'examplesTitle',label:'代码示例'}] : []),
    {id:'entriesTitle',label:'专栏文章'}
  ]));
  if (catalog) {
    for (const { files, article: groupArticle } of catalog.groups) {
      for (const example of files) {
        const page = examplePagePath(example.href);
        const source = await readFile(new URL(example.href, import.meta.url), 'utf8');
        const content = `<article class="reading"><header class="article-top">${breadcrumb(trail(c.id))}<div class="intro"><p class="eyebrow">CODE EXAMPLE / PYTHON</p><h1 id="exampleTitle">${esc(example.title)}</h1><p><code>${esc(example.href.split('/').at(-1))}</code></p></div></header><div class="prose"><pre><code class="language-python">${esc(source)}</code></pre></div><div class="end"><a class="readlink" href="${columnPath(c)}#examplesTitle">返回代码示例</a><a class="readlink" href="${esc(groupArticle ?? catalog.article)}">返回原文</a></div></article>`;
        const pageHtml = layout(example.title + ' | 代码示例 · 开发手记', catalog.title, content, 'article', trail(c.id), [{id:'exampleTitle',label:example.title}], true)
          .replace(/(href|src)="\.\//g, '$1="../../');
        await writeFile(page, pageHtml);
      }
    }
  }
}
for (const p of posts) {
  const chain = postTrails.get(p);
  const {html,entries} = articleOutline(p.body);
  const indentProse = p.slug === 'langchain-full';
  const prose = indentProse
    ? html.replace(/<p>\s*(<a\b[^>]*>[^<]*<\/a>)\s*<\/p>/g, '<p class="standalone-link">$1</p>')
    : html;
  const extraHead = indentProse
    ? '<style>.reading > .prose > p:not(.standalone-link) { text-indent: 2em; }</style>'
    : '';
  const article = `<article class="reading"><header class="article-top">${breadcrumb(chain)}<div class="intro">${tag(p)}<h1>${esc(p.title)}</h1><p>${esc(p.summary)}</p>${meta(p)}</div></header><div class="prose">${prose}</div><div class="end"><a class="readlink" href="${columnPath(chain.at(-1))}">回到专栏</a><a class="readlink" href="./#articles">浏览全部文章</a></div></article>`;
  await writeFile(path(p), layout(p.title+' | 开发手记',p.summary,article,'article',chain,entries,/<pre\b/i.test(p.body),extraHead));
}
const about = `<article class="reading"><header class="article-top"><a class="return" href="./">返回首页</a><div class="intro"><p class="eyebrow">ABOUT THE BLOG</p><h1 id="aboutTitle">关于开发手记</h1><p>一个用来积累开发方法和实践笔记的中文技术博客。</p></div></header><div class="prose"><p>这里关注从问题出发的技术解释。每篇文章尽量保留核心概念、一个可用的例子，以及容易误解的边界。</p><h2 id="aboutColumns">五个技术专栏</h2><ul>${topColumns.map(c => `<li><a class="about-column" href="${columnPath(c)}"><strong>${esc(c.name)}</strong></a>：${esc(c.caption)}。</li>`).join('')}</ul><p>目前的文章是示例内容。可通过站内搜索查看不同主题。</p><a class="readlink" href="./#articles">查看全部文章</a></div></article>`;
await writeFile('about.html',layout('关于 | 开发手记','了解开发手记的内容和专栏。',about,'about',[],[{id:'aboutTitle',label:'关于开发手记'},{id:'aboutColumns',label:'五个技术专栏'}]));
await writeFile('.nojekyll','');
