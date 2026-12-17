export const columns = [
  { id:'frontend', name:'前端', caption:'Vue、React 与浏览器', tone:'sky',
    glyph:'<rect x="3" y="4" width="18" height="14" rx="3"/><path d="M9 21h6m-6-3-.7 3m6-3 .7 3m-7-10h.02m7 0h.02m-5.5 2.5a2.25 2.25 0 0 0 3 0"/>' },
  { id:'backend', name:'后端', caption:'服务端、接口与数据库', tone:'lilac',
    glyph:'<ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3M8 11.8h.02m0 6h.02"/>' },
  { id:'agent', name:'Agent 开发', caption:'RAG、工具调用与工作流', tone:'lime',
    glyph:'<rect x="4.5" y="7" width="15" height="13" rx="4"/><path d="M12 7V5m-9 8h1.5m15 0H21m-12-1h.02m5.98 0H15m-5 3.5a2.8 2.8 0 0 0 4 0"/><circle cx="12" cy="3.5" r="1.5"/>' },
  { id:'agent-examples', parent:'agent', hiddenFromSidebar:true, codeCatalog:'./code-examples/langchain/catalog.json', name:'代码示例', caption:'Agent 开发中的代码示例与实战练习', tone:'lime',
    glyph:'<path d="m9 7-5 5 5 5m6-10 5 5-5 5m-2-11-2 12"/>' },
  { id:'testing', name:'测试开发', caption:'测试设计与自动化', tone:'peach',
    glyph:'<rect x="5" y="5" width="14" height="16" rx="3"/><rect x="9" y="3" width="6" height="4" rx="1.3"/><path d="m8.5 13.5 2.4 2.5 4.7-5"/>' },
  { id:'fundamentals', name:'计算机基础', caption:'网络、操作系统、数据结构', tone:'mint',
    glyph:'<path d="M12 7c-2.6-2.1-6.3-2.2-9-1v12c2.7-1.2 6.4-1.1 9 1 2.6-2.1 6.3-2.2 9-1V6c-2.7-1.2-6.4-1.1-9 1zm0 0v12M6 10h2.5M6 13h2.5m7-3H18m-2.5 3H18"/>' },
  { id:'networking', parent:'fundamentals', name:'计算机网络', caption:'HTTP、TCP/IP、DNS', tone:'sky',
    glyph:'<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.5" ry="8"/><path d="M4 12h16M5.5 8.2h13m-13 7.6h13"/>' },
  { id:'operating-systems', parent:'fundamentals', name:'操作系统', caption:'进程、线程、内存与 I/O', tone:'lilac',
    glyph:'<rect x="6" y="6" width="12" height="12" rx="2.5"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/>' },
  { id:'data-structures', parent:'fundamentals', name:'数据结构', caption:'线性表、树、哈希表与排序', tone:'mint',
    glyph:'<circle cx="12" cy="5" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M12 7v4m-6 5v-2a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2"/>' },
  { id:'sorting', parent:'data-structures', name:'排序算法', caption:'比较排序、稳定性与复杂度', tone:'peach',
    glyph:'<path d="M6 18v-4m4 4v-7m4 7V8m4 10V5M4 21h16m-3-16h3m-1.5-1.5v3"/>' },
];

export const columnsById = new Map(columns.map(column => [column.id, column]));
export function trail(id) {
  const column = columnsById.get(id);
  if (!column) throw new Error('未知专栏：' + id);
  return [...(column.parent ? trail(column.parent) : []), column];
}
