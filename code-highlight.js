(() => {
  'use strict';
  const languages=Object.freeze({
    auto:'自动识别',plaintext:'纯文本',javascript:'JavaScript',typescript:'TypeScript',
    xml:'HTML / XML',css:'CSS',json:'JSON',java:'Java',python:'Python',go:'Go',sql:'SQL',
    bash:'Shell / Bash',yaml:'YAML',markdown:'Markdown',cpp:'C++',c:'C',
    csharp:'C#',rust:'Rust',diff:'Diff',ini:'INI / TOML',kotlin:'Kotlin'
  });
  const aliases=Object.freeze({js:'javascript',jsx:'javascript',ts:'typescript',tsx:'typescript',
    html:'xml',svg:'xml',vue:'xml',py:'python',sh:'bash',shell:'bash',yml:'yaml',
    text:'plaintext',txt:'plaintext',md:'markdown',toml:'ini',cs:'csharp',rs:'rust',kt:'kotlin'});
  function normalize(raw) {
    const key=String(raw||'').toLowerCase();
    return Object.hasOwn(languages,key)?key:Object.hasOwn(aliases,key)?aliases[key]:'auto';
  }
  function languageOf(block) {
    const code=Array.from(block.children).find(el=>el.tagName==='CODE');
    const marker=Array.from(code?.classList||[]).concat(Array.from(block.classList))
      .find(c=>c.startsWith('language-')||c==='nohighlight');
    return marker==='nohighlight'?'plaintext':normalize(marker?.slice(9));
  }
  function render(root, engine=window.hljs) {
    for (const block of root.querySelectorAll('pre')) {
      if (block.closest('.code-example')) continue;
      const bare=Array.from(block.children).find(el=>el.tagName==='CODE');
      const raw=bare?.textContent??block.textContent;
      if (!raw.trim()) continue;
      const doc=block.ownerDocument;
      const selection=languageOf(block);
      let language=selection==='auto'?'plaintext':selection;
      let result;
      if (engine&&raw.length<=24000&&selection!=='plaintext') {
        try {
          if (selection==='auto') {
            const guess=engine.highlightAuto(raw,Object.keys(languages).filter(k=>k!=='auto'&&k!=='plaintext'&&engine.getLanguage(k)));
            if (guess.relevance>=3&&guess.language) { result=guess;language=normalize(guess.language); }
          } else if (engine.getLanguage(selection)) {
            result=engine.highlight(raw,{language:selection,ignoreIllegals:true});
          }
        } catch { /* keep the raw code readable if a grammar cannot process it */ }
      }
      const shell=doc.createElement('div');shell.className='code-example';
      const label=doc.createElement('div');label.className='code-example-label';label.textContent=languages[language];
      const code=doc.createElement('code');
      if(result)code.innerHTML=result.value;else code.textContent=raw;
      code.className='hljs language-'+language;
      block.replaceChildren(code);block.tabIndex=0;block.setAttribute('aria-label',languages[language]+'代码块');
      block.before(shell);shell.append(label,block);
    }
  }
  window.BlogCode=Object.freeze({languages,normalize,languageOf,render});
  document.addEventListener('DOMContentLoaded',()=>{
    for (const body of document.querySelectorAll('.reading .prose')) render(body);
  });
})();
