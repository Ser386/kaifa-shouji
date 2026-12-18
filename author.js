const q=s=>document.querySelector(s);
const editor=q('#body'), form=q('#post'), status=q('#status'), preview=q('#preview-content');
const fields=form.elements, toolbar=q('#toolbar'), baseline='kaifa-shouji-draft-v1:';
const blog='https://ser386.github.io/kaifa-shouji/';
let data,current,dirty=false,bodyTouched=false,busy=false,selection;
let restoredDraftRevision;
const tell=(message='',error=false)=>{status.textContent=message;status.classList.toggle('error',error);};
const isPreview=()=>!preview.hidden;
const updateButtons=()=>{const pending=busy||readingImages;q('#publish').disabled=pending;q('#new').disabled=pending;q('#draft').disabled=pending;q('#upload-image').disabled=pending;q('#delete-post').disabled=pending;};
const setPending=value=>{busy=value;updateButtons();};
const key=p=>baseline+(p?.revision?p.slug:'new');
const localDate=()=>{const now=new Date();return new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);};
const blank=()=>({title:'',slug:'',column:data.columns[0].id,date:localDate(),minutes:5,topic:'',summary:'',body:''});
const val=()=>Object.fromEntries(['title','slug','column','date','minutes','topic','summary'].map(k=>[k,fields[k].value]));
const markdownBody=q('#markdown-body'), markdownButton=q('#markdown-mode'), richButton=q('#rich-mode');
const blogImageName=/^blog-image-[a-f0-9]{64}\.(?:png|jpg|webp)$/;
let editMode='rich', sourceMode='rich', markdownImages=new Map(), switchingMode=false;
function changed(mode){
  sourceMode=mode;bodyTouched=true;dirty=true;
}
function input(forDraft=false){
  const record={...val(),revision:forDraft&&restoredDraftRevision!==undefined?restoredDraftRevision:current.revision};
  if(sourceMode==='markdown'){
    record.markdown=markdownBody.value;
    if(forDraft){
      record.markdownImages=Object.fromEntries(markdownImages);
      record.editMode=editMode;
    }else{
      record.body=bodyTouched?markdownMarkup().innerHTML:current.body;
    }
  }else{
    record.body=bodyTouched?bodyHTML():current.body;
    if(forDraft)record.editMode=editMode;
  }
  return record;
}
function markdownMarkup(){
  const copy=document.createElement('div');
  copy.append(window.BlogMarkdown.markup(markdownBody.value));
  for(const img of copy.querySelectorAll('img')){
    const name=img.getAttribute('src').replace(/^\.\//,'');
    const pending=markdownImages.get(name);
    if(pending)img.setAttribute('src',pending);
  }
  return copy;
}
async function rememberPhoto(src){
  const m=imageURL.exec(src);
  const bytes=Uint8Array.from(atob(m[1]),c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const mime=src.substring(11,src.indexOf(';')).toLowerCase();
  const name='blog-image-'+hash+'.'+(mime==='jpeg'?'jpg':mime);
  markdownImages.set(name,src);
  return './'+name;
}
function mountRich(markup){
  selection=null;
  setSelectedImage(null);selectCode(null);
  editor.innerHTML=markup;
  for(const pre of editor.querySelectorAll('pre'))markCodeBlock(pre);
}
async function switchMode(mode){
  if(busy||readingImages||switchingMode||mode===editMode&&!isPreview())return;
  switchingMode=true;
  const opened=current;
  try{
    if(mode!==editMode){
      if(mode==='markdown'&&sourceMode!=='markdown'){
        const clone=document.createElement('div');clone.innerHTML=bodyHTML();
        for(const img of clone.querySelectorAll('img')){
          const src=img.getAttribute('src')||'';
          if(imageURL.test(src)){
            const path=await rememberPhoto(src);
            if(current!==opened)return;
            img.setAttribute('src',path);
          }
        }
        markdownBody.value=window.BlogMarkdown.toSource(clone);
      }
      if(mode==='rich'&&sourceMode==='markdown')mountRich(markdownMarkup().innerHTML);
    }
    editMode=mode;showPreview(false);
  }catch{tell('无法切换编辑方式，原内容仍保留。',true);}
  finally{switchingMode=false;}
}
markdownButton.addEventListener('click',()=>void switchMode('markdown'));
richButton.addEventListener('click',()=>void switchMode('rich'));
markdownBody.addEventListener('input',()=>changed('markdown'));
markdownBody.addEventListener('paste',e=>{
  const files=clipboardImages(e.clipboardData);
  if(files.length){e.preventDefault();void insertPhotos(files);}
  // The textarea's native plain-text paste keeps Markdown source and the undo stack.
});
function editMarkdown(text,start,end,selectStart=text.length,selectEnd=selectStart){
  markdownBody.focus({preventScroll:true});
  markdownBody.setRangeText(text,start,end,'end');
  markdownBody.setSelectionRange(start+selectStart,start+selectEnd);
  changed('markdown');
}
function markdownBlock(text,start=markdownBody.selectionStart,end=markdownBody.selectionEnd){
  const before=markdownBody.value.slice(0,start),after=markdownBody.value.slice(end);
  const leading=before&&!before.endsWith('\n\n')?(before.endsWith('\n')?'\n':'\n\n'):'';
  const trailing=after?(after.startsWith('\n\n')?'':after.startsWith('\n')?'\n':'\n\n'):'\n\n';
  editMarkdown(leading+text+trailing,start,end);
}
// Markdown has no paragraph alignment syntax. Keep Markdown inside a safe HTML wrapper.
function alignMarkdown(alignment){
  const md=markdownBody, source=md.value;
  const from=md.selectionStart,to=md.selectionEnd;
  const tokens=window.BlogMarkdown.blocks(source);
  const opening=/^<div style="text-align:(left|center|right|justify)">\s*$/;
  const closing=/^<\/div>\s*$/;
  const stack=[],groups=[];
  for(const token of tokens){
    if(token.type!=='html')continue;
    if(opening.test(token.raw))stack.push(token);
    else if(closing.test(token.raw)&&stack.length)groups.push({open:stack.pop(),close:token});
  }
  const group=groups.find(({open,close})=>open.start<=from&&to<=close.end);
  if(group){
    const {open}=group, old=open.raw.match(opening)[1];
    const index=open.start+open.raw.indexOf(old,open.raw.indexOf('text-align:')+11);
    const delta=alignment.length-old.length;
    const move=pos=>Math.max(0,pos+(pos>=index+old.length?delta:0));
    md.focus({preventScroll:true});md.setRangeText(alignment,index,index+old.length);
    md.setSelectionRange(move(from),move(to));changed('markdown');tell('');return;
  }
  const content=tokens.filter(t=>t.type!=='space');
  const point=from===to;
  const chosen=point?[content.find(t=>t.start<=from&&from<t.end)||
    content.filter(t=>t.end<=from).at(-1)].filter(Boolean):
    content.filter(t=>t.end>from&&t.start<to);
  if(!chosen.length)return tell('先在要对齐的段落中放置光标。',true);
  if(chosen.some(t=>t.type==='code'||t.type==='html')){
    return tell('请选择普通段落、标题或列表，不要跨过代码块或已有 HTML 区块。',true);
  }
  const start=chosen[0].start;
  const end=chosen.at(-1).end;
  const raw=source.slice(start,end), body=raw.replace(/\n+$/,'');
  const head=`<div style="text-align:${alignment}">\n\n`;
  const tail='\n\n</div>'+(end<source.length?'\n\n':raw.endsWith('\n')?'\n':'');
  const gap=start&& !source.slice(0,start).endsWith('\n\n')?(source[start-1]==='\n'?'\n':'\n\n'):'';
  editMarkdown(gap+head+body+tail,start,end,gap.length+head.length,gap.length+head.length+body.length);
  tell('');
}
function markdownCommand(name,arg){
  const md=markdownBody;
  const start=md.selectionStart,end=md.selectionEnd,selected=md.value.slice(start,end);
  if(name==='underline'||name==='foreColor'){
    if(start===end)return tell('请先选中要设置格式的文字。',true);
    if(selected.includes('\n'))return tell('Markdown 模式下请逐行设置文字颜色或下划线。',true);
    const underline=name==='underline',close=underline?'</u>':'</span>';
    const before=md.value.slice(0,start),after=md.value.slice(end);
    const opening=underline?'<u>':`<span style="color:${arg}">`;
    const existing=underline?(before.endsWith('<u>')?'<u>':''):
      (before.match(/<span style="color:#[0-9a-f]{6}">$/i)?.[0]||'');
    if(existing&&after.startsWith(close)){
      if(underline)editMarkdown(selected,start-existing.length,end+close.length,0,selected.length);
      else editMarkdown(opening+selected+close,start-existing.length,end+close.length,opening.length,opening.length+selected.length);
    }else{
      editMarkdown(opening+selected+close,start,end,opening.length,opening.length+selected.length);
    }
    tell('');return;
  }
  if(name==='bold'||name==='italic'){
    const marker=name==='bold'?'**':'*';
    if(!selected && md.value.slice(start,start+marker.length)===marker){
      md.setSelectionRange(start+marker.length,start+marker.length);
      md.focus({preventScroll:true});return;
    }
    editMarkdown(marker+selected+marker,start,end,marker.length,marker.length+selected.length);return;
  }
  if(name==='insertUnorderedList'||name==='formatBlock'){
    const startLine=start?md.value.lastIndexOf('\n',start-1)+1:0;
    const effectiveEnd=end>start&&md.value[end-1]==='\n'?end-1:end;
    const next=md.value.indexOf('\n',effectiveEnd), endLine=next===-1?md.value.length:next;
    const prefix=name==='insertUnorderedList'?'- ':({h2:'## ',h3:'### ',blockquote:'> ',p:''})[arg];
    if(prefix===undefined)return;
    const block=md.value.slice(startLine,endLine);
    const prefixPattern=/^ {0,3}(?:#{1,6} +|> ?|[-+*] +|\d+[.)] +)/;
    const lines=block.split('\n').map((line,i)=>line||i===0?prefix+line.replace(prefixPattern,''):line);
    const transformed=lines.join('\n');
    if(start===end && block){
      const delta=lines[0].length-block.length;
      editMarkdown(transformed,startLine,endLine,Math.max(prefix.length,start-startLine+delta));
    }else if(start===end){
      editMarkdown(transformed,startLine,endLine);
    }else editMarkdown(transformed,startLine,endLine,0,transformed.length);
  }
}
const titleFor=p=>data.columns.find(c=>c.id===p.column)?.name||p.column;
const imageTypes=new Set(['image/png','image/jpeg','image/webp']);
const maxImage=6*1024*1024, maxImageTotal=15*1024*1024;
const sizePanel=q('#image-size'), range=q('#image-width'), widthValue=q('#image-width-value');
const sizePanelHome=sizePanel.parentElement;
let activeImage, readingImages=false;
const imageURL=/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;
function bodyHTML(){
  const clone=editor.cloneNode(true);
  // The movable author controls are not article content.
  for(const controls of clone.querySelectorAll('[data-author-image-tools]'))controls.remove();
  for(const img of clone.querySelectorAll('[data-author-selected]')) img.removeAttribute('data-author-selected');
  for(const pre of clone.querySelectorAll('[data-author-code]')){
    for(const attr of ['data-author-code','data-author-code-selected','contenteditable','tabindex','aria-label'])pre.removeAttribute(attr);
  }
  // Browsers may emit legacy font tags when typing next to colored text.
  for(const font of clone.querySelectorAll('font[color]')){
    const span=document.createElement('span'),color=font.getAttribute('color');
    if(/^#[0-9a-f]{6}$/i.test(color))span.style.color=color;
    span.append(...font.childNodes);font.replaceWith(span);
  }
  return clone.innerHTML;
}
function placeImageTools(reveal=false){
  if(!activeImage||!editor.contains(activeImage)||editor.hidden){
    sizePanel.hidden=true;
    if(sizePanel.parentElement!==sizePanelHome)sizePanelHome.insertBefore(sizePanel,preview);
    return;
  }
  // Put the control after the figure or image block, never inside a caption,
  // link, paragraph or table, so changing the image width cannot shrink the controls.
  let anchor=activeImage.closest('table, figure')||activeImage;
  while(anchor.parentElement!==editor&&!anchor.parentElement.matches('div, blockquote, li, details')){
    anchor=anchor.parentElement;
  }
  if(anchor.nextElementSibling!==sizePanel)anchor.after(sizePanel);
  sizePanel.hidden=false;
  if(reveal){
    const bounds=sizePanel.getBoundingClientRect();
    if(bounds.bottom>window.innerHeight-64&&bounds.top<window.innerHeight+100){
      sizePanel.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
}
function setSelectedImage(img,reveal=false){
  if(activeImage) activeImage.removeAttribute('data-author-selected');
  activeImage=img&&editor.contains(img)?img:null;
  placeImageTools(reveal);
  if(!activeImage)return;
  activeImage.setAttribute('data-author-selected','');
  const style=activeImage.closest('figure')?.style||activeImage.style;
  const stored=style.width.endsWith('%') && (!style.maxWidth||style.maxWidth==='100%')?parseInt(style.width,10):null;
  const display=editor.clientWidth-2*parseFloat(getComputedStyle(editor).paddingLeft);
  setWidthCaption(stored??(display>0?Math.round(activeImage.getBoundingClientRect().width/display*100):80));
  q('#selected-image-alt').value=activeImage.alt;
}
function setWidthCaption(value){
  const n=Math.max(10,Math.min(100,Math.round(value)||80));
  range.value=String(n);widthValue.value=String(n)+'%';
  for(const b of sizePanel.querySelectorAll('[data-width]')) b.setAttribute('aria-pressed',String(Number(b.dataset.width)===n));
}
function resizeImage(value){
  if(!activeImage||!editor.contains(activeImage)){setSelectedImage(null);return;}
  const n=Math.max(10,Math.min(100,Math.round(value)||80));
  const fig=activeImage.closest('figure');
  const target=fig||activeImage;
  target.style.width=String(n)+'%';target.style.maxWidth='100%';target.style.margin='1rem auto';
  activeImage.style.display='block';activeImage.style.height='auto';
  if(fig)activeImage.style.width='100%';
  setWidthCaption(n);changed('rich');
}
range.addEventListener('input',()=>resizeImage(Number(range.value)));
sizePanel.addEventListener('click',e=>{
  const pick=e.target.closest('[data-width]');if(pick)resizeImage(Number(pick.dataset.width));
});
q('#selected-image-alt').addEventListener('input',e=>{
  if(activeImage&&editor.contains(activeImage)){
    activeImage.alt=e.target.value.trim();
    changed('rich');
  }
});
editor.addEventListener('click',e=>{
  if(!sizePanel.contains(e.target))setSelectedImage(e.target.closest('img'),true);
});
function clipboardImages(clip){
  if(!clip)return [];
  const files=Array.from(clip.items||[]).filter(x=>x.kind==='file'&&x.type.startsWith('image/')).map(x=>x.getAsFile()).filter(Boolean);
  if(files.length)return files;
  const listed=Array.from(clip.files||[]).filter(x=>x.type.startsWith('image/'));
  if(listed.length)return listed;
  const html=clip.getData('text/html');
  if(!html||html.length>maxImageTotal*1.42)return [];
  const template=document.createElement('template');template.innerHTML=html;
  return Array.from(template.content.querySelectorAll('img')).flatMap(img=>{
    const m=imageURL.exec(img.getAttribute('src')||'');
    if(!m||m[1].length>Math.ceil(maxImage/3)*4)return [];
    try{
      const data=Uint8Array.from(atob(m[1]),c=>c.charCodeAt(0));
      return [new File([data],'clipboard-image',{type:img.getAttribute('src').slice(5,img.getAttribute('src').indexOf(';')).toLowerCase()})];
    }catch{return [];}
  });
}
function dataFor(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error('读取图片失败，请重新粘贴。'));
    reader.onload=()=>resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}
function figurePosition(){
  const sel=window.getSelection();
  const caret=(sel?.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode))?sel.getRangeAt(0):selection;
  if(!caret||!editor.contains(caret.startContainer))return null;
  if(caret.startContainer===editor)return editor.childNodes[caret.startOffset]||null;
  let node=caret.startContainer;
  while(node.parentNode&&node.parentNode!==editor)node=node.parentNode;
  return node.parentNode===editor?node.nextSibling:null;
}
async function insertPhotos(files){
  if(readingImages||busy||!files.length)return;
  if(files.some(f=>!imageTypes.has(f.type)))return tell('请粘贴 PNG、JPEG 或 WebP 图片，也可以用「插入本地图片」。',true);
  if(files.some(f=>f.size>maxImage))return tell('单张图片不能超过 6 MB，请先压缩再插入。',true);
  if(switchingMode)return;
  const count=src=>(imageURL.exec(src)?.[1].length||0)*0.75;
  const activeView=editMode==='markdown'?markdownMarkup():editor;
  const already=Array.from(activeView.querySelectorAll('img')).reduce((sum,img)=>sum+count(img.getAttribute('src')||''),0);
  if(files.reduce((sum,f)=>sum+f.size,already)>maxImageTotal)return tell('新图片合计不能超过 15 MB。请先压缩或减少图片。',true);
  const at=figurePosition();
  const insertingMode=editMode, mdStart=markdownBody.selectionStart,mdEnd=markdownBody.selectionEnd;
  const opened=current;
  readingImages=true;updateButtons();
  try{
    const figures=await Promise.all(files.map(async f=>{
      const img=document.createElement('img');
      const src=await dataFor(f);
      if(!imageURL.test(src))throw new Error('无法读取这张图片。');
      img.src=src;
      try{await img.decode();}catch{throw new Error('无法读取这张图片，请重新复制或插入原图文件。');}
      if(img.naturalHeight*img.naturalWidth>40000000)throw new Error('图片分辨率过大，请先缩小原图。');
      img.alt=f.name==='clipboard-image'||f.name==='image.png'?'粘贴的图片':f.name.replace(/\.[^.]+$/,'').slice(0,160);
      img.loading='lazy';img.decoding='async';
      img.width=img.naturalWidth;img.height=img.naturalHeight;
      img.style.cssText='display:block;width:100%;height:auto';
      const fig=document.createElement('figure');
      fig.style.cssText='width:80%;max-width:100%;margin:1rem auto';
      fig.append(img);return fig;
    }));
    if(current!==opened)return;
    if(insertingMode==='markdown'){
      const markup=[];
      for(const fig of figures){
        const img=fig.firstElementChild;
        img.setAttribute('src',await rememberPhoto(img.getAttribute('src')));
        if(current!==opened)return;
        markup.push(fig.outerHTML);
      }
      markdownBlock(markup.join('\n\n'),mdStart,mdEnd);
      tell('图片已插入。点「预览正文」查看，或在「图文编辑」中调整宽度。');
      return;
    }
    const before=at?.parentNode===editor?at:null;
    for(const fig of figures)editor.insertBefore(fig,before);
    const last=figures.at(-1);
    if(!last.nextSibling){
      const line=document.createElement('p');line.append(document.createElement('br'));editor.append(line);
      const cursor=document.createRange();cursor.setStart(line,0);cursor.collapse(true);
      const sel=window.getSelection();editor.focus();sel.removeAllRanges();sel.addRange(cursor);
    }
    setSelectedImage(last.firstElementChild);
    changed('rich');tell('图片已插入。可在图片下方等比缩放，发布前仅在这里可见。');
  }catch(error){tell(error.message,true);}
  finally {readingImages=false;updateButtons();}
}
q('#upload-image').addEventListener('click',()=>q('#local-image').click());
q('#local-image').addEventListener('change',e=>{
  const files=Array.from(e.target.files||[]);e.target.value='';
  void insertPhotos(files);
});

const codeDialog=q('#code-dialog'), codeLang=q('#code-language'), codeText=q('#code-text');
const editCodeButton=q('#edit-code'), deleteCodeButton=q('#delete-code');
let activeCode, codeTarget, codeBefore, codeOpener, codeSelection;
for(const [value,label] of Object.entries(window.BlogCode.languages))codeLang.add(new Option(label,value));
function markCodeBlock(pre){
  pre.dataset.authorCode=window.BlogCode.languages[window.BlogCode.languageOf(pre)];
  pre.setAttribute('contenteditable','false');pre.tabIndex=0;
  pre.setAttribute('aria-label',pre.dataset.authorCode+'代码块，按 Enter 编辑，按 Delete 删除');
}
function selectCode(pre){
  if(activeCode)activeCode.removeAttribute('data-author-code-selected');
  activeCode=pre&&editor.contains(pre)?pre:null;
  editCodeButton.hidden=deleteCodeButton.hidden=!activeCode;
  if(activeCode)activeCode.dataset.authorCodeSelected='';
}
function removeCodeBlock(pre){
  if(!pre||!editor.contains(pre)||busy||readingImages||switchingMode||isPreview()||editMode==='markdown')return;
  selectCode(null);
  editor.focus({preventScroll:true});
  const sel=window.getSelection(), block=document.createRange();
  block.selectNode(pre);
  sel.removeAllRanges();sel.addRange(block);
  // Delete through the editing engine where supported so Ctrl+Z can restore it.
  document.execCommand('delete');
  if(editor.contains(pre)){
    block.collapse(true);pre.remove();
    sel.removeAllRanges();sel.addRange(block);
  }
  changed('rich');
  tell('已从正文删除代码块。发布前不会改动线上文章。');
}
function showCodeDialog(target=null){
  if(busy||readingImages||isPreview())return;
  codeSelection=editMode==='markdown'?[markdownBody.selectionStart,markdownBody.selectionEnd]:null;
  codeTarget=target&&editor.contains(target)?target:null;
  codeBefore=codeTarget?null:figurePosition();
  codeOpener=codeTarget||q('#insert-code');
  q('#code-dialog-title').textContent=codeTarget?'编辑代码块':'插入代码块';
  codeLang.value=codeTarget?window.BlogCode.languageOf(codeTarget):'auto';
  codeText.value=codeTarget?.querySelector('code')?.textContent??codeTarget?.textContent??(codeSelection?markdownBody.value.slice(...codeSelection):'');
  codeDialog.showModal();
  codeText.focus();
}
q('#insert-code').addEventListener('click',()=>showCodeDialog());
editCodeButton.addEventListener('click',()=>showCodeDialog(activeCode));
deleteCodeButton.addEventListener('click',()=>removeCodeBlock(activeCode));
editor.addEventListener('click',e=>selectCode(e.target.closest('pre')));
editor.addEventListener('focusin',e=>{if(e.target.matches('pre[data-author-code]'))selectCode(e.target);});
editor.addEventListener('dblclick',e=>{
  const pre=e.target.closest('pre');if(pre){e.preventDefault();showCodeDialog(pre);}
});
editor.addEventListener('keydown',e=>{
  if(!e.target.matches('pre[data-author-code]'))return;
  if(e.key==='Enter'||e.key===' '){e.preventDefault();showCodeDialog(e.target);}
  if((e.key==='Delete'||e.key==='Backspace')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
    e.preventDefault();removeCodeBlock(e.target);
  }
});
q('#code-cancel').addEventListener('click',()=>codeDialog.close());
codeDialog.addEventListener('close',()=>{if(codeOpener?.isConnected)codeOpener.focus();});
q('#code-apply').addEventListener('click',()=>{
  const raw=codeText.value.replace(/\r\n?/g,'\n');
  if(!raw.trim()){codeText.reportValidity();codeText.focus();return;}
  const lang=window.BlogCode.normalize(codeLang.value);
  if(codeSelection){
    const fence='`'.repeat((raw.match(/`+/g)||[]).reduce((n,run)=>Math.max(n,run.length+1),3));
    codeOpener=markdownBody;codeDialog.close();
    markdownBlock(fence+(lang==='auto'?'':lang)+'\n'+raw+(raw.endsWith('\n')?'':'\n')+fence,...codeSelection);
    tell('代码语言：'+window.BlogCode.languages[lang]+'。点「预览正文」查看高亮。');return;
  }
  const inserting=!codeTarget||!editor.contains(codeTarget);
  const pre=inserting?document.createElement('pre'):codeTarget;
  const code=document.createElement('code');
  code.textContent=raw;
  if(lang!=='auto')code.className='language-'+lang;
  pre.replaceChildren(code);
  if(inserting){
    const before=codeBefore?.parentNode===editor?codeBefore:null;
    editor.insertBefore(pre,before);
    if(!pre.nextSibling){
      const line=document.createElement('p');line.append(document.createElement('br'));editor.append(line);
    }
  }
  markCodeBlock(pre);selectCode(pre);changed('rich');
  codeOpener=pre;codeDialog.close();
  tell('代码语言：'+window.BlogCode.languages[lang]+'。点「预览正文」查看高亮。');
});

let dbPromise;
function photoDraftDB(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const opening=indexedDB.open('kaifa-author-drafts',1);
    opening.onupgradeneeded=()=>opening.result.createObjectStore('drafts');
    opening.onsuccess=()=>resolve(opening.result);
    opening.onerror=()=>reject(opening.error);
    opening.onblocked=()=>reject(new Error('浏览器正在使用旧版草稿库。'));
  });
  return dbPromise;
}
async function draftOp(mode,op){
  const db=await photoDraftDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts',mode);
    const result=op(tx.objectStore('drafts'));
    tx.oncomplete=()=>resolve(result.result);
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error);
  });
}
async function readDraft(k){
  try{const data=await draftOp('readonly',store=>store.get(k));if(data)return data;}catch{}
  try{return JSON.parse(localStorage.getItem(k));}catch{return null;}
}
async function saveDraft(k,record){
  try{await draftOp('readwrite',store=>store.put(record,k));try{localStorage.removeItem(k);}catch{}}
  catch{localStorage.setItem(k,JSON.stringify(record));}
}
async function removeDraft(k){
  try{await draftOp('readwrite',store=>store.delete(k));}catch{}
  try{localStorage.removeItem(k);}catch{}
}

const articleSearch=q('#article-search'), clearArticleSearch=q('#clear-article-search');
const normalizeTitle=value=>String(value??'').normalize('NFKC').toLowerCase();
function resetArticleSearch(){
  articleSearch.value='';loadList();articleSearch.focus();
}
articleSearch.addEventListener('input',event=>{if(!event.isComposing)loadList();});
articleSearch.addEventListener('compositionend',loadList);
articleSearch.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&articleSearch.value){event.preventDefault();resetArticleSearch();}
});
clearArticleSearch.addEventListener('click',resetArticleSearch);
function loadList(){
  if(!data)return;
  const terms=normalizeTitle(articleSearch.value).trim().split(/\s+/).filter(Boolean);
  const matches=terms.length?data.posts.filter(post=>{
    const title=normalizeTitle(post.title);
    return terms.every(term=>title.includes(term));
  }):data.posts;
  articleSearch.disabled=false;
  clearArticleSearch.hidden=!articleSearch.value;
  const counter=q('#article-search-status');
  counter.textContent=terms.length
    ? (matches.length?'找到 '+matches.length+' / '+data.posts.length+' 篇':'没有匹配的文章标题。')
    : (data.posts.length?data.posts.length+' 篇文章':'暂无已发布文章。');
  const list=q('#articles');list.replaceChildren();
  for(const p of matches){
    const b=document.createElement('button'),label=document.createElement('small');
    b.type='button';b.className='article';b.textContent=p.title;
    label.textContent=titleFor(p);b.append(label);list.append(b);
    b.setAttribute('aria-pressed',String(Boolean(current?.revision&&current.slug===p.slug)));
    b.addEventListener('click',()=>openPost(p));
  }
}
function render(p){
  for(const k of ['title','slug','column','date','minutes','topic','summary']) fields[k].value=p[k]??'';
  const savedMarkdown=typeof p.markdown==='string';
  sourceMode=savedMarkdown||!p.revision&&!p.body?'markdown':'rich';
  editMode=p.editMode==='rich'||p.editMode==='markdown'?p.editMode:sourceMode;
  markdownBody.value=savedMarkdown?p.markdown:'';
  markdownImages=new Map(Object.entries(p.markdownImages||{}).filter(([name,src])=>blogImageName.test(name)&&imageURL.test(src)));
  mountRich(savedMarkdown&&editMode==='rich'?markdownMarkup().innerHTML:p.body||'');
  if(editMode==='markdown'&&sourceMode==='rich')markdownBody.value=window.BlogMarkdown.toSource(editor);
  showPreview(false);
}
// The preview uses the public reading styles in an isolated, script-free document.
let previewResize;
function renderPreview(markdown){
  const h=document.createElement('h1'),intro=document.createElement('p');
  h.textContent=fields.title.value||'未命名文章';intro.textContent=fields.summary.value;
  const copy=markdown?markdownMarkup():document.createElement('div');
  if(!markdown)copy.innerHTML=bodyHTML();
  copy.className='prose';
  for(const img of copy.querySelectorAll('img[loading="lazy"]'))img.loading='eager';
  window.BlogCode.render(copy);

  const frame=document.createElement('iframe');
  frame.className='preview-frame';frame.title='博客正文预览';
  frame.setAttribute('sandbox','allow-same-origin');
  frame.addEventListener('load',()=>{
    const doc=frame.contentDocument, article=doc?.querySelector('.reading');
    if(!article||!frame.isConnected)return;
    article.querySelector('.intro').append(h,intro);
    article.append(copy);
    doc.addEventListener('click',e=>{if(e.target.closest?.('a'))e.preventDefault();});
    doc.addEventListener('auxclick',e=>{if(e.target.closest?.('a'))e.preventDefault();});
    const fit=()=>{frame.style.height=Math.ceil(article.getBoundingClientRect().height)+'px';};
    previewResize?.disconnect();previewResize=new ResizeObserver(fit);
    previewResize.observe(article);
    fit();
  },{once:true});
  frame.srcdoc=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="script-src 'none'; frame-src 'none'; object-src 'none'">
    <link rel="stylesheet" href="/preview-style.css"><link rel="stylesheet" href="/code-highlight.css">
    <style>html,body{overflow:hidden}body{background:var(--surface)}
    .site-frame{display:block;margin:0 auto;padding:0;width:100%}
    .main-content>.reading{margin:0;display:flow-root;overflow-x:auto}
    .reading .article-top{display:flow-root}.reading .intro{margin-top:0}</style>
    </head><body><div class="site-frame"><main class="main-content"><article class="reading">
    <header class="article-top"><div class="intro"></div></header>
    </article></main></div></body></html>`;
  preview.replaceChildren(frame);
}
function showPreview(value){
  const markdown=editMode==='markdown';
  if(value)renderPreview(markdown);
  else if(preview.firstChild){
    previewResize?.disconnect();previewResize=null;preview.replaceChildren();
  }
  preview.hidden=!value;editor.hidden=value||markdown;markdownBody.hidden=value||!markdown;
  toolbar.hidden=value;q('#image-help').hidden=value||markdown;q('#markdown-help').hidden=value||!markdown;
  placeImageTools();
  editCodeButton.hidden=deleteCodeButton.hidden=markdown||!activeCode;
  markdownButton.setAttribute('aria-pressed',String(!value&&markdown));
  richButton.setAttribute('aria-pressed',String(!value&&!markdown));
  q('#preview').setAttribute('aria-pressed',String(value));q('#preview').textContent=value?'返回编辑':'预览正文';
}
function draftIsStale(saved,post){return (saved.revision||null)!==(post?.revision||null);}
function restoreLocalDraft(saved){
  const stale=draftIsStale(saved,current);
  restoredDraftRevision=stale?(saved.revision||null):undefined;
  render(current.revision?{...saved,slug:current.slug}:saved);
  bodyTouched=true;dirty=false;selection=null;
  tell(stale?'已恢复旧版本的本机草稿。线上内容未修改；发布前请核对新版差异。':'已恢复本机草稿，尚未发布。');
}
function openPost(p,force=false,checkDraft=true){
  if(!force&&(busy||readingImages||switchingMode||(dirty&&!confirm('有未保存的修改。离开当前文章？'))))return;
  current=p||blank();
  restoredDraftRevision=undefined;
  const old=Boolean(current.revision);
  q('#delete-post').hidden=!old;
  fields.slug.readOnly=old;
  q('#mode').textContent=old?'编辑文章':'新增文章';
  const permalink=q('#permalink');
  permalink.hidden=!old;
  if(old)permalink.href=blog+encodeURIComponent(current.slug)+'.html';
  render(current);bodyTouched=false;dirty=false;selection=null;showPreview(false);tell();
  const opened=current;
  if(checkDraft)void readDraft(key(opened)).then(saved=>{
    if(!saved||current!==opened||dirty||bodyTouched)return;
    const stale=draftIsStale(saved,opened);
    if(confirm(stale?'发现《'+(saved.title||opened.title||'未命名文章')+'》的旧版本草稿。恢复到编辑器吗？线上内容不会被修改。':'发现一份本机草稿，继续编辑吗？')){
      restoreLocalDraft(saved);
    }else tell('本机草稿已保留，未恢复。');
  });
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
editor.addEventListener('input',e=>{
  if(sizePanel.contains(e.target))return;
  changed('rich');
  if(activeImage&&(!editor.contains(activeImage)||!editor.contains(sizePanel)))setSelectedImage(null);
  if(activeCode&&!editor.contains(activeCode))selectCode(null);
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
editor.addEventListener('paste',e=>{
  if(sizePanel.contains(e.target))return;
  e.preventDefault();
  const clip=e.clipboardData;
  if(!clip)return;
  const files=clipboardImages(clip);
  if(files.length){void insertPhotos(files);return;}
  const plain=clip.getData('text/plain');
  if(plain)document.execCommand('insertText',false,plain);
  else if(/<img\b/i.test(clip.getData('text/html')))tell('剪贴板只有图片链接。请复制图像本身，或使用「插入本地图片」。',true);
});
editor.addEventListener('drop',e=>e.preventDefault());
function rememberRichSelection(){
  const sel=window.getSelection();
  if(sel.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode)&&
    !sizePanel.contains(sel.anchorNode)&&!sizePanel.contains(sel.focusNode))selection=sel.getRangeAt(0).cloneRange();
}
document.addEventListener('selectionchange',rememberRichSelection);
function restore(){
  editor.focus();
  if(selection){const sel=window.getSelection();sel.removeAllRanges();sel.addRange(selection);}
}
function command(name,arg){
  if(editMode==='markdown'){markdownCommand(name,arg);return;}
  rememberRichSelection();
  if((name==='underline'||name==='foreColor')&&(!selection||selection.collapsed||
    !editor.contains(selection.commonAncestorContainer)||!selection.toString())) {
    return tell('请先选中要设置格式的文字。',true);
  }
  restore();
  if(name==='foreColor')document.execCommand('styleWithCSS',false,true);
  try{document.execCommand(name,false,arg);}
  finally{if(name==='foreColor')document.execCommand('styleWithCSS',false,false);}
  if(name==='underline'||name==='foreColor')tell('');
  changed('rich');
}
toolbar.addEventListener('mousedown',e=>{rememberRichSelection();if(e.target.closest('button'))e.preventDefault();});
toolbar.addEventListener('click',e=>{const b=e.target.closest('[data-command]');if(b)command(b.dataset.command,b.dataset.value);});
q('#text-color').addEventListener('change',e=>{
  const color=e.target.value;
  e.target.selectedIndex=0;
  if(/^#[0-9a-f]{6}$/i.test(color))command('foreColor',color);
});
const alignmentCommands={left:'justifyLeft',center:'justifyCenter',right:'justifyRight',justify:'justifyFull'};
q('#text-align').addEventListener('change',e=>{
  const value=e.target.value;
  e.target.selectedIndex=0;
  if(!Object.hasOwn(alignmentCommands,value))return;
  if(editMode==='markdown'){alignMarkdown(value);return;}
  rememberRichSelection();
  if(!selection||!editor.contains(selection.commonAncestorContainer)){
    return tell('先在要对齐的段落中放置光标。',true);
  }
  command(alignmentCommands[value]);tell('');
});
q('#link').addEventListener('click',()=>{
  const md=editMode==='markdown', start=markdownBody.selectionStart,end=markdownBody.selectionEnd;
  if(md?start===end:!selection||selection.collapsed)return tell('先选中一段要设为链接的文字。',true);
  const href=prompt('链接地址（http:// 或 https://）')?.trim();
  if(!href)return;
  if(!/^https?:\/\/[^\s]+$/i.test(href))return tell('链接请使用 http:// 或 https://。',true);
  if(md){
    const label=markdownBody.value.slice(start,end).replace(/[\\\[\]]/g,'\\$&');
    editMarkdown('['+label+'](<'+href.replace(/[<>]/g,c=>encodeURIComponent(c))+'>)',start,end);
  }else command('createLink',href);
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
  q('#image-dialog').close();
  if(editMode==='markdown')markdownBlock(fig.outerHTML);else command('insertHTML',fig.outerHTML);
});
q('#preview').addEventListener('click',()=>showPreview(!isPreview()));
q('#draft').addEventListener('click',async ()=>{
  if(readingImages||busy)return;
  const opened=current, record=input(true);
  try{
    await saveDraft(key(opened),{...record,savedAt:Date.now()});
    if(current===opened){
      if(JSON.stringify(input(true))===JSON.stringify(record))dirty=false;
      tell('草稿已保存到此浏览器，未发布。');
    }
  }catch{tell('无法保存本机草稿。请复制正文留存。',true);}
});
async function sendEditorAction(path,record){
  const json=async (url,options)=>{
    const response=await fetch(url,{mode:'same-origin',credentials:'same-origin',redirect:'error',...options});
    return {response,payload:await response.json()};
  };
  const body=JSON.stringify(record);
  const send=token=>json(path,{method:'POST',headers:{'Content-Type':'application/json','X-Author-CSRF':token},body});
  let result;
  try{result=await send(data.csrf);}
  catch{throw new Error('连接中断。请先保存本机草稿，重新打开工作台，确认这次操作是否已成功后再试。');}
  // Retry only when the server explicitly rejected the old token before making any changes.
  if(result.response.status===403&&result.payload?.code==='stale_editor_session'){
    let session;
    try{session=await json('/api/session',{cache:'no-store'});}
    catch{throw new Error('无法恢复编辑会话。请先保存本机草稿，再刷新工作台。');}
    if(!session.response.ok||!/^[a-f0-9]{64}$/.test(session.payload?.csrf||'')){
      throw new Error('无法恢复编辑会话。请先保存本机草稿，再刷新工作台。');
    }
    data.csrf=session.payload.csrf;
    try{result=await send(data.csrf);}
    catch{throw new Error('连接中断。请先保存本机草稿，重新打开工作台，确认这次操作是否已成功后再试。');}
  }
  if(!result.response.ok)throw new Error(result.payload?.error||'操作未完成，请刷新后重试。');
  return result.payload;
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||readingImages||switchingMode||!form.reportValidity())return;
  if(!confirm(restoredDraftRevision!==undefined?'当前恢复的是旧版本草稿。发布将替换这篇文章的现有线上内容，请确认已核对新版差异。继续发布吗？':'发布后，任何访问博客的人都能看到这篇文章。现在发布？'))return;
  const record=input(), draftKey=key(current);
  setPending(true);tell('正在生成页面并提交到 GitHub…');
  try{
    const result=await sendEditorAction('/api/publish',record);
    dirty=false;bodyTouched=false;
    await removeDraft(draftKey);
    try{await sync();openPost(data.posts.find(p=>p.slug===record.slug)||{...record,revision:result.revision},true);}
    catch{current={...record,revision:result.revision};}
    tell(result.unchanged?'没有改动，无需重新发布。':'已提交到 GitHub。GitHub Pages 完成构建后就能看到新版。');
    q('#permalink').hidden=false;q('#permalink').href=result.url;
  }catch(error){tell(error.message||'提交失败，正文仍在编辑器中。',true);}
  finally{setPending(false);}
});
const deleteDialog=q('#delete-dialog'), deleteInput=q('#delete-confirmation');
const confirmDelete=q('#delete-commit'), cancelDelete=q('#delete-cancel'), deleteError=q('#delete-error');
let deleteTarget, deleting=false;
function updateDeleteControls(){
  confirmDelete.disabled=deleting||deleteInput.value.trim()!=='删除';
  cancelDelete.disabled=deleting;deleteInput.disabled=deleting;
  confirmDelete.textContent=deleting?'正在删除…':'确认删除';
}
function showDeleteError(message){
  deleteError.hidden=!message;deleteError.textContent=message||'';
}
q('#delete-post').addEventListener('click',()=>{
  if(busy||readingImages||!current?.revision)return;
  deleteTarget=current;
  q('#delete-title').textContent=current.title;
  deleteInput.value='';showDeleteError('');updateDeleteControls();
  deleteDialog.showModal();
  deleteInput.focus();
});
deleteInput.addEventListener('input',()=>{showDeleteError('');updateDeleteControls();});
deleteInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!confirmDelete.disabled)confirmDelete.click();}});
cancelDelete.addEventListener('click',()=>deleteDialog.close());
deleteDialog.addEventListener('cancel',e=>{if(deleting)e.preventDefault();});
deleteDialog.addEventListener('close',()=>{deleteTarget=null;});
confirmDelete.addEventListener('click',async()=>{
  if(deleting||busy||readingImages||deleteInput.value.trim()!=='删除'||!deleteTarget?.revision)return;
  const target=deleteTarget;
  const oldIndex=data.posts.findIndex(p=>p.slug===target.slug);
  deleting=true;setPending(true);updateDeleteControls();
  try{
    const outcome=await sendEditorAction('/api/delete',{slug:target.slug,revision:target.revision,confirmation:deleteInput.value.trim()});
    if(outcome.deleted!==target.slug)throw new Error('未确认删除，请刷新核对文章列表。');
    deleteDialog.close();
    try{await sync();}
    catch{data.posts=data.posts.filter(p=>p.slug!==target.slug);}
    const next=data.posts[Math.min(Math.max(oldIndex,0),data.posts.length-1)];
    openPost(next,true);
    tell('已提交删除「'+target.title+'」。GitHub Pages 部署完成后，旧地址就会失效。');
  }catch(error){showDeleteError(error.message||'无法删除，请刷新后重试。');}
  finally{deleting=false;setPending(false);updateDeleteControls();}
});
function jumpPage(toEnd){
  const scroller=document.scrollingElement||document.documentElement;
  const top=toEnd?scroller.scrollHeight-scroller.clientHeight:0;
  const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  window.scrollTo({top,behavior});
}
q('#jump-top').addEventListener('click',()=>jumpPage(false));
q('#jump-bottom').addEventListener('click',()=>jumpPage(true));
async function offerStartupDrafts(){
  // Read only. Do not clear, overwrite or rebase any local draft during startup.
  const entries=await Promise.all([...data.posts,undefined].map(async post=>({post,saved:await readDraft(key(post))})));
  const drafts=entries.filter(({saved})=>saved&&(typeof saved.markdown==='string'||typeof saved.body==='string'))
    .sort((a,b)=>(Number(b.saved.savedAt)||0)-(Number(a.saved.savedAt)||0));
  openPost(data.posts[0],true,false);
  if(!drafts.length)return;
  const dialog=document.createElement('dialog');
  dialog.id='restore-draft-dialog';
  dialog.setAttribute('aria-labelledby','restore-draft-title');
  dialog.innerHTML='<h2 id="restore-draft-title">发现本机草稿</h2><p id="restore-draft-count"></p><label>选择要恢复的文章<select id="restore-draft-choice"></select></label><p id="restore-draft-note" role="status"></p><div class="dialog-actions"><button id="restore-draft-skip" type="button">暂不恢复</button><button id="restore-draft-apply" type="button" class="primary">恢复草稿</button></div>';
  document.body.append(dialog);
  const list=dialog.querySelector('#restore-draft-choice'),note=dialog.querySelector('#restore-draft-note');
  dialog.querySelector('#restore-draft-count').textContent='检测到 '+drafts.length+' 份保存在这个浏览器里的草稿，是否继续编辑？';
  drafts.forEach(({post,saved},i)=>list.append(new Option((saved.title||post?.title||'未命名新文章')+(draftIsStale(saved,post)?'（旧版本）':'') ,String(i))));
  const setNote=()=>{
    const {post,saved}=drafts[Number(list.value)];
    note.textContent=draftIsStale(saved,post)?'该草稿基于较早的线上版本。恢复只加载编辑内容，不会修改公开博客；发布前请核对差异。':'恢复只加载编辑内容，不会修改公开博客。';
  };
  list.addEventListener('change',setNote);setNote();
  dialog.querySelector('#restore-draft-skip').addEventListener('click',()=>dialog.close());
  dialog.querySelector('#restore-draft-apply').addEventListener('click',()=>{
    const {post,saved}=drafts[Number(list.value)];
    openPost(post,true,false);restoreLocalDraft(saved);dialog.close();
  });
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.showModal();
}
sync().then(async()=>{await offerStartupDrafts();q('#new').disabled=false;})
.catch(error=>{q('#mode').textContent='暂时无法打开编辑器';tell(error.message+' 请刷新重试。',true);});
