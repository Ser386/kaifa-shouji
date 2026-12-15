/* Browser-only Markdown adapters. Bundled into author-markdown-vendor.js (see AUTHOR.md). */
import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import Turndown from 'turndown';
import { tables, strikethrough } from 'turndown-plugin-gfm';

const markdown = new Marked({gfm:true});
markdown.use({renderer:{
  heading({depth,tokens}){
    const tag='h'+Math.max(2,depth);
    return '<'+tag+'>'+this.parser.parseInline(tokens)+'</'+tag+'>\n';
  },
  checkbox({checked}){ return checked?'☑ ':'☐ '; },
}});

const html = new Turndown({headingStyle:'atx',codeBlockStyle:'fenced',strongDelimiter:'**',emDelimiter:'*'});
html.use([tables,strikethrough]);
html.addRule('keepBlogMarkup',{
  filter:node=>node.matches('figure, details, div, :is(h2,h3,h4,h5,h6,blockquote,ul,ol,li)[style*="text-align"], table[style], p[style], u, :is(b,strong,i,em,s,del,span)[style], span[class], [id], img[style], img[width]'),
  replacement:(_,node)=>node.matches('span,u,b,strong,i,em,s,del,img')?node.outerHTML:'\n\n'+node.outerHTML+'\n\n',
});

const tags='p br div span strong b em i u s del ul ol li h2 h3 h4 h5 h6 blockquote pre code a img figure figcaption details summary hr table thead tbody tr th td sub sup'.split(' ');
const attributes='id href src alt width height loading decoding style class open start align'.split(' ');
const cssRules={
  'text-align':/^(?:left|center|right|justify)$/,
  'width':/^(?:[1-9][0-9]|100)%$/,
  'max-width':/^(?:\d+(?:\.\d+)?rem|100%)$/,
  'margin':/^(?:\d+(?:\.\d+)?rem|0(?:px)?)(?: (?:auto|0(?:px)?))?$/,
  'margin-top':/^(?:\d+(?:\.\d+)?|\.\d+)rem$/,
  'color':/^(?:var\(--(?:muted|accent)\)|#[0-9a-f]{6}|rgb\(\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*\))$/i,
  'font-size':/^(?:\d+(?:\.\d+)?|\.\d+)rem$/,
  'line-height':/^1\.5$/, display:/^block$/, height:/^auto$/,
  background:/^(?:#fff|rgb\(255, 255, 255\))$/,
  border:/^1px solid var\(--line\)$/, 'border-radius':/^0(?:px)?$/,
  'text-decoration':/^underline$/, 'text-decoration-line':/^underline$/, cursor:/^pointer$/, 'font-weight':/^700$/,
};
const localImage=/^(?:\.\/)?[-a-z\d_.]+\.(?:png|jpe?g|gif|webp|avif|svg)$/i;
const relativeLink=/^(?:(?:\.\/)?[a-z0-9-]+\.(?:html|png|jpe?g|gif|webp|avif|svg))?(?:#[a-z0-9_-]+)?$/i;
function markup(source){
  const result=DOMPurify.sanitize(markdown.parse(source),{
    RETURN_DOM_FRAGMENT:true, ALLOWED_TAGS:tags, ALLOWED_ATTR:attributes, ALLOW_DATA_ATTR:false, ALLOW_ARIA_ATTR:false,
  });
  for(const el of result.querySelectorAll('[style]')){
    const styles=Object.entries(cssRules).flatMap(([key,rule])=>{
      const value=el.style.getPropertyValue(key);
      if(!rule.test(value))return [];
      return [key+':'+(value==='0px'?'0':value==='rgb(255, 255, 255)'?'#fff':value)];
    });
    if(styles.length)el.setAttribute('style',styles.join(';'));else el.removeAttribute('style');
  }
  for(const el of result.querySelectorAll('[class]')){
    const c=el.getAttribute('class');
    if(!(el.tagName==='CODE'&&/^language-[\w-]+$/.test(c))&&!(el.tagName==='SPAN'&&c==='sr-only'))el.removeAttribute('class');
  }
  for(const a of result.querySelectorAll('a[href]')){
    const href=a.getAttribute('href');
    if(!relativeLink.test(href)&&!/^(?:https?:\/\/|mailto:)[^\s]+$/i.test(href))a.removeAttribute('href');
  }
  for(const img of result.querySelectorAll('img')){
    const src=img.getAttribute('src')||'';
    let repoPath=src;
    if(/^https:\/\/ser386\.github\.io\/kaifa-shouji\//i.test(src))repoPath='./'+src.slice(src.lastIndexOf('/')+1);
    if(!localImage.test(repoPath)||repoPath.startsWith('..')){
      img.replaceWith(document.createTextNode(img.alt||''));
    }else{
      img.setAttribute('src',repoPath);img.setAttribute('loading','lazy');
    }
  }
  return result;
}
function blocks(source){
  let offset=0;
  return markdown.lexer(source).map(({type,raw})=>{
    const start=offset;offset+=raw.length;
    return {type,raw,start,end:offset};
  });
}
window.BlogMarkdown=Object.freeze({markup, blocks, toSource:value=>html.turndown(value)});
