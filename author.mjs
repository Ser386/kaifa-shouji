import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { parse } from 'acorn';
import sanitize from 'sanitize-html';

const root = fileURLToPath(new URL('.', import.meta.url));
const test = process.argv.includes('--local-test');
const port = 4173;
const repo = 'ser386/kaifa-shouji';
const owner = 'ser386';
const github = 'https://github.com/Ser386/kaifa-shouji';
const publicBlog = 'https://ser386.github.io/kaifa-shouji/';
const local = `http://127.0.0.1:${port}`;
const {CODESPACES, CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN, GITHUB_USER, GITHUB_REPOSITORY} = process.env;
if (!test && (CODESPACES !== 'true' || GITHUB_USER?.toLowerCase() !== owner ||
    GITHUB_REPOSITORY?.toLowerCase() !== repo || !/^[a-z0-9-]+$/.test(CODESPACE_NAME || '') ||
    GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN !== 'app.github.dev')) {
  console.error('仅开发手记作者 Ser386 可从自己的 GitHub Codespace 启动编辑器。');
  process.exit(1);
}
const origin = test ? local : `https://${CODESPACE_NAME}-${port}.app.github.dev`;
const csrf = randomBytes(32).toString('hex');
function fromEditor(req) {
  const h=req.headers;
  const site=h['sec-fetch-site'];
  if(site&&site!=='same-origin')return false;
  if(h.origin===origin)return true;
  // GitHub's private tunnel rewrites Origin and Host to the internal address.
  // Require the observed rewrite, the exact Codespace host, and same-origin browser metadata.
  return !test && site==='same-origin' &&
    h.origin==='https://localhost:'+port && h.host==='localhost:'+port &&
    h['x-forwarded-host']===new URL(origin).host && h['x-forwarded-proto']==='https';
}

const exe = promisify(execFile);
const run = (cmd,args,cwd=root) => exe(cmd,args,{cwd,timeout:45000,maxBuffer:2*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
const git = (...args) => run('git',args);
const stable = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const files = {
  '/':['author.html','text/html'], '/author.js':['author.js','text/javascript'], '/author.css':['author.css','text/css'],
  '/author-markdown-vendor.js':['author-markdown-vendor.js','text/javascript'],
  '/highlight.min.js':['highlight.min.js','text/javascript'],
  '/code-highlight.js':['code-highlight.js','text/javascript'], '/code-highlight.css':['code-highlight.css','text/css'],
};
const images = /^[-a-z\d_.]+\.(?:png|jpe?g|gif|webp|avif|svg)$/i;
const localImage = /^(?:\.\/)?[-a-z\d_.]+\.(?:png|jpe?g|gif|webp|avif|svg)$/i;
const colors = ['sky','lilac','lime','peach','mint'];
const maxImageBytes=6*1024*1024;
const maxImageTotal=15*1024*1024;
const maxRequest=23*1024*1024;
const percentWidth=/^(?:[1-9][0-9]|100)%$/;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const locks = { busy:false };
const workRef = 'refs/remotes/origin/main';
const relativeLink = /^(?:(?:\.\/)?[a-z0-9-]+\.(?:html|png|jpe?g|gif|webp|avif|svg))?(?:#[a-z0-9_-]+)?$/i;

class InputError extends Error {
  constructor(message,status=400,publicCode) {super(message);this.status=status;this.publicCode=publicCode;}
}
function toImageAsset(src) {
  const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(src);
  if (!m) throw new InputError('粘贴图片必须是 PNG、JPEG 或 WebP。');
  const type=m[1].toLowerCase(), b64=m[2];
  if (b64.length>Math.ceil(maxImageBytes/3)*4) throw new InputError('单张图片不能超过 6 MB。',413);
  const bytes=Buffer.from(b64,'base64');
  if (bytes.length>maxImageBytes) throw new InputError('单张图片不能超过 6 MB。',413);
  const png=type==='png' && bytes.length>=33 && bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) &&
    bytes.subarray(12,16).toString()==='IHDR' && bytes.readUInt32BE(16)>0 && bytes.readUInt32BE(20)>0 &&
    bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<=40000000;
  const jpg=type==='jpeg' && bytes.length>=16 && bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff;
  const webp=type==='webp' && bytes.length>=20 && bytes.subarray(0,4).toString()==='RIFF' && bytes.subarray(8,12).toString()==='WEBP';
  if (!png&&!jpg&&!webp) throw new InputError('有一张粘贴图片无法识别，请重新复制或插入原图文件。');
  const sha=createHash('sha256').update(bytes).digest('hex');
  return {name:'blog-image-'+sha+'.'+(type==='jpeg'?'jpg':type),bytes};
}
function safeMarkup(html,assets) {
  let total=0;
  return sanitize(html,{
  allowedTags:['p','br','div','span','strong','b','em','i','u','s','del','ul','ol','li','h2','h3','h4','h5','h6','blockquote','pre','code','a','img','figure','figcaption','details','summary','hr','table','thead','tbody','tr','th','td','sub','sup'],
  allowedAttributes:{
    '*':['id'], a:['href','style'], img:['src','alt','width','height','loading','decoding','style'],
    span:['class','style'], u:['style'], b:['style'], strong:['style'], i:['style'], em:['style'], s:['style'], del:['style'], summary:['style'], figure:['style'], figcaption:['style'], details:['style','open'],
    p:['style'],div:['style'],h2:['style'],h3:['style'],h4:['style'],h5:['style'],h6:['style'],
    blockquote:['style'],ul:['style'],ol:['start','style'],li:['style'],
    code:['class'], th:['align'], td:['align'],
  },
  allowedClasses:{span:['sr-only'],code:[/^language-[\w-]+$/]},
  allowedSchemes:['https','http','mailto'], allowProtocolRelative:false,
  allowedStyles:{
    '*':{
      'text-align':[/^(?:left|center|right|justify)$/],
      width:[percentWidth], 'max-width':[/^\d+(?:\.\d+)?rem$/,/^100%$/], margin:[/^(?:\d+(?:\.\d+)?rem|0)(?: (?:auto|0))?$/],
      'margin-top':[/^(?:\d+(?:\.\d+)?|\.\d+)rem$/], color:[/^(?:var\(--(?:muted|accent)\)|#[0-9a-f]{6}|rgb\(\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*\))$/i],
      'font-size':[/^(?:\d+(?:\.\d+)?|\.\d+)rem$/], 'line-height':[/^1\.5$/],
      display:[/^block$/], height:[/^auto$/], background:[/^#fff$/], border:[/^1px solid var\(--line\)$/],
      'border-radius':[/^0$/], 'text-decoration':[/^underline$/], 'text-decoration-line':[/^underline$/], cursor:[/^pointer$/], 'font-weight':[/^700$/],
    },
  },
  transformTags:{
    ol:(tagName,attribs)=>{if(!/^\d{1,9}$/.test(attribs.start||''))delete attribs.start;return {tagName,attribs};},
    a:(tagName,attribs)=>{if(attribs.href && !relativeLink.test(attribs.href) && !/^(?:https?:\/\/|mailto:)[^\s]+$/i.test(attribs.href)) delete attribs.href;return {tagName,attribs};},
    img:(tagName,attribs)=>{
      if (assets && /^data:/i.test(attribs.src || '')) {
        const asset=toImageAsset(attribs.src);
        if (!assets.has(asset.name)) {
          total+=asset.bytes.length;
          if (total>maxImageTotal) throw new InputError('一次发布的新图片合计不能超过 15 MB。',413);
          assets.set(asset.name,asset.bytes);
        }
        attribs.src='./'+asset.name;
      }
      if (!localImage.test(attribs.src || '')) delete attribs.src;
      return {tagName,attribs};
    },
  },
  exclusiveFilter:f=>f.tag==='img' && !f.attribs.src,
  });
}
async function readBlog(dir) {
  // Each read uses a fresh detached checkout; no cached imports or edited drafts.
  const [{posts},{columns}] = await Promise.all(
    ['posts.mjs','columns.mjs'].map(name=>import(pathToFileURL(join(dir,name)).href))
  );
  return {posts,columns};
}
async function temporaryCheckout(fn) {
  const {stdout} = await git('remote','get-url','origin');
  if (test) {
    if (!stdout.trim().startsWith('/tmp/kaifa-author-test-')) throw new Error('Local testing requires an isolated fixture remote');
  } else {
    const remote = new URL(stdout.trim());
    if (remote.origin!==new URL(github).origin || remote.username || remote.password ||
        remote.pathname.toLowerCase().replace(/\.git\/?$|\/$/,'')!=='/'+repo) throw new Error('Unexpected Git remote');
  }
  await git('fetch','--no-tags','origin',`refs/heads/main:${workRef}`);
  const dir=await mkdtemp(join(tmpdir(),'blog-author-'));
  let added=false;
  try {
    await git('worktree','add','--quiet','--detach',dir,workRef);added=true;
    return await fn(dir);
  } finally {
    if (added) await git('worktree','remove','--force',dir).catch(()=>{});
    await rm(dir,{recursive:true,force:true});
  }
}
function postsArray(source,onToken) {
  const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',onToken});
  const declaration=ast.body.flatMap(n=>n.declaration?.declarations || n.declarations || []).find(n=>n.id?.name==='posts');
  if (declaration?.init?.type!=='ArrayExpression') throw new Error('博客文章源文件格式发生变化。');
  return declaration.init;
}
function updateSource(source,index,post) {
  const array=postsArray(source);
  const entry=JSON.stringify(post,null,2);
  if (index<0) {
    const first=array.elements[0];
    if (!first) return source.slice(0,array.start+1)+'\n'+entry+'\n'+source.slice(array.end-1);
    return source.slice(0,first.end)+',\n'+entry+source.slice(first.end);
  }
  const item=array.elements[index];
  if (item?.type!=='ObjectExpression') throw new Error('找不到要编辑的文章块。');
  return source.slice(0,item.start)+entry+source.slice(item.end);
}
function removeSource(source,index) {
  const tokens=[], array=postsArray(source,tokens);
  const item=array.elements[index];
  if (item?.type!=='ObjectExpression') throw new Error('找不到要删除的文章块。');
  const previous=array.elements[index-1], next=array.elements[index+1];
  const commaAfter=tokens.find(t=>t.type.label===','&&t.start>=item.end&&t.end<=(next?.start??array.end-1));
  const commaBefore=(!commaAfter&&previous)?tokens.find(t=>t.type.label===','&&t.start>=previous.end&&t.end<=item.start):null;
  const edits=[item,commaAfter||commaBefore].filter(Boolean).sort((a,b)=>b.start-a.start);
  return edits.reduce((text,span)=>text.slice(0,span.start)+text.slice(span.end),source);
}
function buildPost(input,old,data,assets) {
  const text=(key,max)=>String(input[key]??'').trim().slice(0,max);
  const slug=text('slug',81);
  if (!slugPattern.test(slug) || slug.length>80 || /^(?:index|about|admin|author|column-.*)$/.test(slug)) throw new InputError('网址标识请用小写英文字母、数字和连字符，不能使用保留名称。');
  const column=text('column',40);
  const category=data.columns.find(c=>c.id===column);
  if (!category) throw new InputError('请选择专栏。');
  const title=text('title',140), summary=text('summary',320), topic=text('topic',100);
  if (!title || !summary) throw new InputError('请填写标题和摘要。');
  const date=text('date',10), dt=new Date(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(+dt)||dt.toISOString().slice(0,10)!==date) throw new InputError('请填写有效的发布日期。');
  const minutes=Number(input.minutes);
  if (!Number.isInteger(minutes)||minutes<1||minutes>180) throw new InputError('阅读时间请填 1 到 180 分钟。');
  const body=old && input.body===safeMarkup(old.body)?old.body:safeMarkup(String(input.body??''),assets);
  if (!body.replace(/<[^>]*>|&nbsp;/g,'').trim()&&!body.includes('<img ')) throw new InputError('正文不能为空。');
  const color=old && old.column===column && colors.includes(old.color)?old.color:category.tone;
  const post={...old,slug,column,topic:topic||category.name,color,date,minutes,title,summary,body};
  if(typeof input.markdown==='string'){
    if(input.markdown.length>800000) throw new InputError('Markdown 原文太长，请拆成两篇再发布。',413);
    post.markdown=input.markdown;
  }else if(!old||body!==old.body) delete post.markdown;
  return post;
}
async function load() {
  return temporaryCheckout(async dir=>{
    const {posts,columns}=await readBlog(dir);
    return {csrf,posts:posts.map(p=>({...p,body:safeMarkup(p.body),revision:stable(p)})),
      columns:columns.map(({id,name,parent,tone})=>({id,name,parent,tone})),
      images:(await readdir(dir,{withFileTypes:true})).filter(x=>x.isFile()&&images.test(x.name)).map(x=>x.name)};
  });
}
async function publish(input) {
  if (locks.busy) throw new InputError('另一次发布还在进行，请稍后重试。',409);
  locks.busy=true;
  try {
    return await temporaryCheckout(async dir=>{
      const data=await readBlog(dir);
      const index=data.posts.findIndex(p=>p.slug===input.slug);
      const old=data.posts[index];
      if (input.revision ? !old || input.revision!==stable(old) : !!old) throw new InputError('线上文章已经变化，或网址标识已被占用。请先保存本机草稿，再刷新文章列表。',409);
      const assets=new Map();
      const post=buildPost(input,old,data,assets);
      if (old && stable(post)===stable(old)) return {unchanged:true,revision:stable(post),url:publicBlog+post.slug+'.html'};
      if (!old && await access(join(dir,post.slug+'.html')).then(()=>true,()=>false)) throw new InputError('已有同名页面，请换一个网址标识。',409);
      const path=join(dir,'posts.mjs');
      await writeFile(path,updateSource(await readFile(path,'utf8'),index,post));
      for (const [name,bytes] of assets) {
        const target=join(dir,name);
        try { await writeFile(target,bytes,{flag:'wx'}); }
        catch (error) {
          if (error.code!=='EEXIST' || !(await readFile(target)).equals(bytes)) throw error;
        }
      }
      await run(process.execPath,['build.mjs'],dir);
      // Blog content may include intentional trailing whitespace, blank lines and indentation.
      // Retain Git's conflict-marker check without rejecting user-authored whitespace.
      await run('git',['-c','core.whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab','diff','--check'],dir);
      const changed=(await run('git',['status','--porcelain=v1','-z'],dir)).stdout.split('\0').filter(Boolean).map(s=>s.slice(3));
      if (!changed.length||changed.some(f=>!assets.has(f)&&!(/^(?:[-a-z0-9]+\.html|posts\.mjs)$/.test(f)))) throw new Error('Build produced unexpected changes');
      await run('git',['add','--',...changed],dir);
      await run('git',['commit','-m',(old?'Update blog post: ':'Add blog post: ')+post.slug],dir);
      try {
        await run('git',['push','origin','HEAD:refs/heads/main'],dir);
      } catch {
        throw new InputError('GitHub 未接受发布。请确认仓库写权限、网络及最新版本后重试。',409);
      }
      return {revision:stable(post),url:publicBlog+post.slug+'.html'};
    });
  } finally { locks.busy=false; }
}
async function deletePost(input) {
  const {slug,revision,confirmation}=input;
  if (confirmation!=='删除') throw new InputError('请输入「删除」再确认。');
  if (typeof slug!=='string'||slug.length>80||!slugPattern.test(slug)||/^(?:index|about|admin|author|column-.*)$/.test(slug)) {
    throw new InputError('要删除的文章地址无效。');
  }
  if (typeof revision!=='string'||!/^[a-f0-9]{64}$/.test(revision)) throw new InputError('请刷新工作台后再试。',409);
  if (locks.busy) throw new InputError('另一次文章更新还在进行，请稍后重试。',409);
  locks.busy=true;
  try {
    return await temporaryCheckout(async dir=>{
      const {posts}=await readBlog(dir);
      const index=posts.findIndex(p=>p.slug===slug);
      if (index<0) throw new InputError('这篇文章已不存在，请刷新列表。',404);
      if (revision!==stable(posts[index])) throw new InputError('这篇文章刚被更新，请刷新后确认要删除的版本。',409);
      const source=join(dir,'posts.mjs'), page=join(dir,slug+'.html');
      await writeFile(source,removeSource(await readFile(source,'utf8'),index));
      await rm(page,{force:true});
      await run(process.execPath,['build.mjs'],dir);
      if (await access(page).then(()=>true,()=>false)) throw new Error('Build recreated the deleted page');
      // Blog content may include intentional trailing whitespace, blank lines and indentation.
      // Retain Git's conflict-marker check without rejecting user-authored whitespace.
      await run('git',['-c','core.whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab','diff','--check'],dir);
      const entries=(await run('git',['status','--porcelain=v1','-z'],dir)).stdout.split('\0').filter(Boolean);
      const changed=entries.map(s=>s.slice(3));
      if (!changed.includes('posts.mjs') || changed.some(f=>!(/^(?:[-a-z0-9]+\.html|posts\.mjs)$/.test(f))) ||
          entries.some(s=>s.slice(0,2).includes('D')&&s.slice(3)!==slug+'.html')) {
        throw new Error('Deleting article affected unexpected files');
      }
      await run('git',['add','--',...changed],dir);
      await run('git',['commit','-m','Remove blog post: '+slug],dir);
      try { await run('git',['push','origin','HEAD:refs/heads/main'],dir); }
      catch { throw new InputError('GitHub 未接受删除。请刷新工作台，核对文章状态后再试。',409); }
      return {deleted:slug};
    });
  } finally {locks.busy=false;}
}
async function bodyFor(req,limit=maxRequest) {
  const parts=[];let bytes=0;
  for await (const part of req) {
    bytes+=part.length;
    if(bytes>limit) throw new InputError('本次请求内容过大。',413);
    parts.push(part);
  }
  try {const x=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!x||typeof x!=='object'||Array.isArray(x)) throw Error();return x;}
  catch {throw new InputError('无法读取提交内容。');}
}
function imageType(name) {
  const ext=name.split('.').at(-1).toLowerCase();
  return 'image/'+({svg:'svg+xml',jpg:'jpeg'}[ext]||ext);
}
const server=createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Referrer-Policy','no-referrer');
  const send=(status,content,type='application/json; charset=utf-8')=>{
    res.writeHead(status,{'Content-Type':type});
    res.end(type.startsWith('application/json')?JSON.stringify(content):content);
  };
  try {
    const path=new URL(req.url,local).pathname;
    if(req.headers['sec-fetch-site']==='cross-site'&&path!=='/') throw new InputError('请从编辑器打开。',403);
    if(req.method==='GET'&&Object.hasOwn(files,path)){
      const [file,type]=files[path];
      return send(200,await readFile(join(root,file)),type+'; charset=utf-8');
    }
    // Use the same main revision the public article content and images come from.
    if(req.method==='GET'&&path==='/preview-style.css'){
      const {stdout}=await git('show',workRef+':style.css');
      return send(200,stdout,'text/css; charset=utf-8');
    }
    if(req.method==='GET'&&path==='/api/blog') return send(200,await load());
    if(req.method==='GET'&&path==='/api/session') return send(200,{csrf});
    if(req.method==='GET'&&path===`/${basename(path)}`&&images.test(basename(path))){
      const name=basename(path);
      const {stdout}=await exe('git',['show',`${workRef}:${name}`],{cwd:root,encoding:'buffer',timeout:10000,maxBuffer:15*1024*1024}).catch(()=>({}));
      if(!stdout) return send(404,{error:'图片不存在。'});
      if(name.endsWith('.svg')) res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'");
      return send(200,stdout,imageType(name));
    }
    if(req.method==='POST'&&(path==='/api/publish'||path==='/api/delete')){
      if(!fromEditor(req)) throw new InputError('请从作者工作台的私有地址打开此页面，再操作。',403,'editor_origin');
      if(req.headers['content-type']?.split(';')[0]!=='application/json') throw new InputError('无法读取编辑器提交的内容。',415);
      if(req.headers['x-author-csrf']!==csrf) throw new InputError('编辑会话已更新。请先保存本机草稿，刷新工作台后重试。',403,'stale_editor_session');
      return send(200,path==='/api/delete'?await deletePost(await bodyFor(req,4096)):await publish(await bodyFor(req)));
    }
    return send(404,{error:'页面不存在。'});
  } catch(error){
    if(!(error instanceof InputError)) console.error(error.code||error.name);
    if(!res.headersSent) send(error.status||500,{error:error.status?error.message:'无法读取或构建博客，请稍后重试。',code:error.publicCode});
  }
});
server.listen(port,'127.0.0.1',()=>console.log(`作者编辑器：${origin}`));
