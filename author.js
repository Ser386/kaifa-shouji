const q=s=>document.querySelector(s);
const editor=q('#body'), form=q('#post'), status=q('#status'), preview=q('#preview-content');
const fields=form.elements, toolbar=q('#toolbar'), baseline='kaifa-shouji-draft-v1:';
const blog='https://ser386.github.io/kaifa-shouji/';
let data,current,dirty=false,bodyTouched=false,busy=false,selection;
const tell=(message='',error=false)=>{status.textContent=message;status.classList.toggle('error',error);};
const isPreview=()=>!preview.hidden;
const setPending=value=>{busy=value;q('#publish').disabled=value;q('#new').disabled=value;q('#draft').disabled=value;};
const key=p=>baseline+(p?.revision?p.slug:'new');
const localDate=()=>{const now=new Date();return new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);};
const blank=()=>({title:'',slug:'',column:data.columns[0].id,date:localDate(),minutes:5,topic:'',summary:'',body:''});
const val=()=>Object.fromEntries(['title','slug','column','date','minutes','topic','summary'].map(k=>[k,fields[k].value]));
const input=()=>({...val(),revision:current.revision,body:bodyTouched?editor.innerHTML:current.body});
const titleFor=p=>data.columns.find(c=>c.id===p.column)?.name||p.column;
function loadList(){
  const list=q('#articles');list.replaceChildren();
  for(const p of data.posts){
    const b=document.createElement('button'),label=document.createElement('small');
    b.type='button';b.className='article';b.textContent=p.title;
    label.textContent=titleFor(p);b.append(label);list.append(b);
    b.setAttribute('aria-pressed',String(Boolean(current?.revision&&current.slug===p.slug)));
    b.addEventListener('click',()=>openPost(p));
  }
}
function render(p){
  for(const k of ['title','slug','column','date','minutes','topic','summary']) fields[k].value=p[k]??'';
  editor.innerHTML=p.body||'';
}
function showPreview(value){
  if(value){
    const h=document.createElement('h2'),intro=document.createElement('p'),copy=document.createElement('div');
    h.textContent=fields.title.value||'未命名文章';intro.textContent=fields.summary.value;
    for(const child of editor.childNodes) copy.append(child.cloneNode(true));
    preview.replaceChildren(h,intro,copy);
  }
  preview.hidden=!value;editor.hidden=value;toolbar.hidden=value;
  q('#preview').setAttribute('aria-pressed',String(value));q('#preview').textContent=value?'返回编辑':'预览正文';
}
function openPost(p,force=false){
  if(!force&&(busy||(dirty&&!confirm('有未保存的修改。离开当前文章？'))))return;
  current=p||blank();
  const old=Boolean(current.revision);
  fields.slug.readOnly=old;
  q('#mode').textContent=old?'编辑文章':'新增文章';
  const permalink=q('#permalink');
  permalink.hidden=!old;
  if(old)permalink.href=blog+encodeURIComponent(current.slug)+'.html';
  render(current);bodyTouched=false;dirty=false;selection=null;showPreview(false);tell();
  try{
    const saved=JSON.parse(localStorage.getItem(key(current)));
    if(saved&&(saved.revision||null)===(current.revision||null)&&confirm('发现一份本机草稿，继续编辑吗？')){
      // Draft HTML is sent through server sanitation before publishing. Browsers can
      // only create drafts on this private origin; CSP also blocks inline scripts.
      render(saved);bodyTouched=true;dirty=false;tell('已恢复本机草稿。');
    }else if(saved&&(saved.revision||null)!==(current.revision||null)){
      tell('本机有一份基于旧版本的草稿，未覆盖线上内容。');
    }
  }catch{}
  form.hidden=false;loadList();
}
async function sync(){
  const r=await fetch('/api/blog',{cache:'no-store'});const result=await r.json();
  if(!r.ok)throw new Error(result.error);data=result;
  fields.column.replaceChildren(...data.columns.map(c=>new Option((c.parent?titleFor({column:c.parent})+' / ':'')+c.name,c.id)));
  q('#image-name').replaceChildren(...data.images.map(name=>new Option(name,name)));
}
q('#new').addEventListener('click',()=>openPost());
form.addEventListener('input',e=>{if(!e.target.closest('#body')) dirty=true;});
editor.addEventListener('input',()=>{dirty=true;bodyTouched=true;});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
editor.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));});
editor.addEventListener('drop',e=>e.preventDefault());
document.addEventListener('selectionchange',()=>{
  const sel=window.getSelection();
  if(sel.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode))selection=sel.getRangeAt(0).cloneRange();
});
function restore(){
  editor.focus();
  if(selection){const sel=window.getSelection();sel.removeAllRanges();sel.addRange(selection);}
}
function command(name,arg){
  restore();document.execCommand(name,false,arg);bodyTouched=true;dirty=true;
}
toolbar.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});
toolbar.addEventListener('click',e=>{const b=e.target.closest('[data-command]');if(b)command(b.dataset.command,b.dataset.value);});
q('#link').addEventListener('click',()=>{
  if(!selection||selection.collapsed)return tell('先选中一段要设为链接的文字。',true);
  const href=prompt('链接地址（http:// 或 https://）')?.trim();
  if(!href)return;
  if(!/^https?:\/\/[^\s]+$/i.test(href))return tell('链接请使用 http:// 或 https://。',true);
  command('createLink',href);
});
q('#image').addEventListener('click',()=>{
  if(!data.images.length)return tell('仓库中还没有配图。',true);
  q('#image-alt').value='';q('#image-dialog').showModal();
});
q('#image-cancel').addEventListener('click',()=>q('#image-dialog').close());
q('#image-add').addEventListener('click',()=>{
  const alt=q('#image-alt').value.trim();if(!alt){q('#image-alt').focus();return;}
  const img=document.createElement('img');img.setAttribute('src','./'+q('#image-name').value);img.alt=alt;img.loading='lazy';
  const fig=document.createElement('figure');fig.append(img);
  q('#image-dialog').close();command('insertHTML',fig.outerHTML);
});
q('#preview').addEventListener('click',()=>showPreview(!isPreview()));
preview.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();});
q('#draft').addEventListener('click',()=>{
  try{localStorage.setItem(key(current),JSON.stringify(input()));dirty=false;tell('草稿已保存到此浏览器，未发布。');}
  catch{tell('无法保存本机草稿。请复制正文留存。',true);}
});
form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!form.reportValidity())return;
  if(!confirm('发布后，任何访问博客的人都能看到这篇文章。现在发布？'))return;
  const record=input(), draftKey=key(current);
  setPending(true);tell('正在生成页面并提交到 GitHub…');
  try{
    const r=await fetch('/api/publish',{method:'POST',headers:{'Content-Type':'application/json','X-Author-CSRF':data.csrf},body:JSON.stringify(record)});
    const result=await r.json();
    if(!r.ok)throw new Error(result.error);
    dirty=false;bodyTouched=false;
    try{localStorage.removeItem(draftKey);}catch{}
    try{await sync();openPost(data.posts.find(p=>p.slug===record.slug)||{...record,revision:result.revision},true);}
    catch{current={...record,revision:result.revision};}
    tell(result.unchanged?'没有改动，无需重新发布。':'已提交到 GitHub。GitHub Pages 完成构建后就能看到新版。');
    q('#permalink').hidden=false;q('#permalink').href=result.url;
  }catch(error){tell(error.message||'提交失败，正文仍在编辑器中。',true);}
  finally{setPending(false);}
});
sync().then(()=>{q('#new').disabled=false;openPost(data.posts[0],true);})
.catch(error=>{q('#mode').textContent='暂时无法打开编辑器';tell(error.message+' 请刷新重试。',true);});
