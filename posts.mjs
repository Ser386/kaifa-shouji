// Display caps in rem, selected per diagram to match the size of nearby prose.
const ragFigureWidths = {
  'rag-original-workflow': 48,
  'rag-original-chunking': 43,
  'rag-original-embedding': 41,
  'rag-original-vector-store': 44,
  'rag-original-cosine': 38,
  'rag-original-retrieval-stages': 45,
  'rag-original-hybrid-retrieval': 43,
  'rag-original-encoder-comparison': 47,
  'rag-original-prompt': 45,
};

const ragOriginal = (file, width, height, alt, caption, first = false) => `<figure style="width:100%;max-width:${ragFigureWidths[file] ?? 44}rem;margin:1.45rem auto"><img src="./${file}.png" width="${width}" height="${height}"${first ? '' : ' loading="lazy"'} decoding="async" style="display:block;width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:0" alt="${alt}"><figcaption style="margin-top:.45rem;color:var(--muted);font-size:.9rem;line-height:1.5">${caption} <a href="./${file}.png" style="color:var(--accent);text-decoration:underline">查看原图<span class="sr-only">：${alt}</span></a></figcaption></figure>`;

export const posts = [
{
  slug:'multimodal-rag-workflow', column:'agent', topic:'多模态检索增强生成 TopK Rerank', color:'lime', date:'2026-12-11', minutes:12,
  title:'多模态 RAG 流程：从资料入库到 Top-K 筛选',
  summary:'从一套 Java 课程资料出发，图解音视频和文档怎样变成可检索证据，以及 Top-K、Rerank 和上下文筛选各做什么。',
  body:`<p>假设你手里有一套 Java 课程资料：一份 PDF 讲义、一段上课视频、几张课件截图，还有一份纯文本笔记。你想问：<strong>「为什么 HashMap 不具备线程安全性？JDK 7 的并发扩容又有什么特殊问题？」</strong>答题需要两条分散的证据：讲义解释并发写入为什么可能丢失更新，视频解释旧版本扩容的问题。</p>
  <p>多模态 RAG（检索增强生成）要做的就是让系统先从这些不同格式的资料里找证据，再交给大模型回答。本文讲的是一种好入门的做法：<strong>先把不同模态转成带出处的文本，然后走同一套文本检索流程。</strong></p>
  ${ragOriginal('rag-original-workflow',1114,1398,'多模态 RAG 总流程：解析音频、视频、文档、文本和图片，统一成文本后切分并向量化入库；在线将问题向量化，检索相关片段，拼接成 Prompt 后生成带引用的回答。','图 1｜原版总流程图。图中画的是直接使用 Top-K 的简化链路；本文第四节会在召回与拼 Prompt 之间补上去重、精排和证据选择。',true)}
  <h2 id="ingestion">一、离线建库：不同资料，怎样变成一套可查的文本？</h2>
  <ul>
    <li><strong>音频：</strong>用 ASR（自动语音识别）转写老师的讲解，记录每段的起止时间。命中一段话，就能把读者带回录音对应的位置。</li>
    <li><strong>视频：</strong>音轨交给 ASR，关键帧用 OCR 读字幕或幻灯片。老师只说「看这里」时，语音里没有指代对象，就需要补一句画面描述，并用时间戳把画面和语音对齐。</li>
    <li><strong>Word / PDF：</strong>提取标题、段落和表格，记下页码或章节。扫描件先做 OCR。表格如果只留下某个数值、不保留表头，就看不出它代表什么。</li>
    <li><strong>纯文本：</strong>统一编码和格式，保留标题、列表和代码块边界。笔记能直接读取，但混乱的换行仍可能把一个例子拆散。</li>
    <li><strong>图片：</strong>OCR 负责读图中写了什么；多模态模型可以补充图中箭头指向哪里、曲线走势等。描述不清的细节可以回看原图。</li>
  </ul>
  <p>例如，视频 <code>12:30–12:58</code> 的音轨提到「旧版 HashMap 并发扩容」，关键帧画了两个节点连成环。合并后的文本可以写成「JDK 7 的 HashMap 在某些并发扩容交错下可能让链表成环」，同时记下时间段。<strong>统一成文本不等于把所有文件拼成一个大字符串。</strong>每个文件自己的标题、页码和时间戳，最后还要用来做引用。</p>
  <h2 id="chunking">二、切分、向量化与存库：把资料变成检索单元</h2>
  <h3>1. Chunk 切分：每一块尽量讲清一件事</h3>
  <p>如果给整本讲义只算一个向量，它可能同时代表集合、线程、锁和 JVM。即使检索命中，系统也得把整本讲义交给模型。切成 Chunk（文本块）后，可以只取与问题相关的几段。</p>
  ${ragOriginal('rag-original-chunking',1133,1050,'原文 2,000 Token，每块 512 Token，相邻重叠 64 Token，按 448 Token 步长切成 5 块，最后一块是 208 Token。','图 2｜原版切分演示截图。橙色是相邻块共享的内容：步长 448，重叠占每个标准块的 12.5%。')}
  <p>块太小容易把因果、表头和数据切开；块太大会混入无关内容。可以先按标题、段落或视频话题分段，过长再按 Token 切。以 512 Token 一块、相邻重叠 64 Token 为例，步长是 448 Token。这只是初始值：如果片段看起来总是缺半句话，就回头调整边界，而不是只把 Top-K 调大。</p>
  <h3>2. Embedding：把片段和问题映射到同一语义空间</h3>
  <p>Embedding 模型把每段文本变成一串数字。可以把它想成给文本在「语义地图」上找位置：问「多线程同时改 HashMap 会怎样」，即使资料写的是「并发写入可能导致更新丢失」，它们仍可能靠得很近。线上编码问题时，使用与入库兼容的模型和编码方式，否则两组数字不能直接比较。</p>
  ${ragOriginal('rag-original-embedding',1098,630,'二维语义空间示意：问题点靠近 HashMap、ConcurrentHashMap 和并发访问，远离 MySQL 索引、B+ 树和 SQL 优化。','图 3｜原版语义地图是高维空间的二维示意，用距离说明哪些内容可能语义相近；坐标不是实际模型输出。')}
  <h3>3. 存储：向量用来找，原文和出处用来回答</h3>
  <p>向量库里至少要能找回 Chunk 的<strong>向量、原文、文档 ID 和出处</strong>。例如，视频片段可以同时保存文件名、起止时间和转写文本，PDF 保留页码。向量让系统找到它，原文提供证据，出处让读者核对。</p>
  ${ragOriginal('rag-original-vector-store',1122,390,'各 Chunk 的原始文本送入 Embedding 模型，向量数据库里保留向量、原文、元数据，并用向量索引辅助检索。','图 4｜原版向量入库图。向量负责查找，原文和元数据用来回答和核对出处，索引负责加速。')}
  <details style="margin:1rem 0">
    <summary style="cursor:pointer;color:var(--accent);font-weight:700">展开看一条入库记录（示例）</summary>
    <pre><code class="language-json">{
  "chunk_id": "java-video-012",
  "text": "并发扩容在特定线程交错下可能导致链表成环。",
  "embedding": [0.18, -0.42, 0.76, "..."],
  "source": "Java 并发课程.mp4",
  "start": "00:12:30",
  "end": "00:12:58",
  "version": "JDK 7"
}</code></pre>
    <p>向量为简化演示，真实存储中向量各维都是数字。</p>
  </details>
  <h2 id="recall">三、Top-K 粗召回：相似度排完，先留下多少？</h2>
  <p>收到问题后，系统先把问题向量化，从向量库里快速找相近的文本块。用余弦相似度时，方向越接近通常得分越高；库很大时，可以用近似最近邻（ANN）索引快速找候选，不必逐一遍历所有片段。</p>
  ${ragOriginal('rag-original-cosine',1140,1172,'余弦相似度演示：向量 A 与向量 B 的夹角为 42 度，余弦相似度约为 0.7431。','图 5｜原版余弦相似度演示截图。夹角为 42° 时，cos(42°) 约为 0.7431；夹角为 0°、90°、180° 时分别为 1、0、−1。')}
  <p><strong>Top-K 的 K 是候选数量，不是最终喂给模型的数量。</strong>比如从十万个已授权可查的片段里，先召回最可能相关的 50 段。K 太小，漏掉的视频证据之后无法靠精排补回来；K 太大，精排要读的文本就更多。目标是先把可能有用的证据找全，而不是一步挑出高质量答案。</p>
  ${ragOriginal('rag-original-retrieval-stages',1123,1148,'多阶段检索示例：从十万个片段召回五十段，去重过滤后剩三十段，精排保留十段，最后选出五段加入 Prompt。','图 6｜多阶段检索原图。50、30、10、5 是示例：先找全候选，再给最能回答问题的片段留位置。')}
  <p>向量检索擅长理解「并发时改一个 Map」和「多线程写入」的语义对应；遇到 <code>JDK 7</code>、错误码或准确的函数名，BM25 关键词检索更擅长抓住这些原词。如果问题同时问并发写入和旧版扩容，还可以改写成两条子查询，各自找一批候选。</p>
  <p>把不同路径得到的候选合并、去重，再交给精排。用 RRF（倒数排名融合）时，按名次合并，不必把不同检索器的原始分数硬相加。</p>
  ${ragOriginal('rag-original-hybrid-retrieval',1128,606,'用户问题可同时走向量召回、关键词召回和多查询召回，候选经融合与去重后交给 Rerank。','图 7｜多路召回原图。各路可以有自己的候选上限；图中的 Top 30 是另一组演示参数，不是图 6 去重后的 30 段。')}
  <h2 id="reranking">四、精筛：相似的片段，不一定能回答问题</h2>
  <h3>1. 先过滤和去重</h3>
  <ul>
    <li><strong>相似度阈值过滤：</strong>过滤相似度过低的文本，减少无关信息的干扰。</li>
    <li><strong>元数据过滤：</strong>按文件类型、时间、知识库分类、文档来源等信息缩小候选范围。</li>
    <li><strong>权限过滤：</strong>确保用户只能检索有权访问的文档。这一步应在召回前或召回时执行，不能等到精排才过滤。</li>
    <li><strong>重复文本过滤：</strong>移除由 Chunk Overlap（相邻分块重叠）或重复文档产生的冗余文本。</li>
    <li><strong>内容有效性过滤：</strong>过滤空文本、乱码和无意义的页眉页脚等内容。</li>
  </ul>
  <p><strong>注意：</strong>相似度阈值不能随意设得太高，否则真正相关的文本可能在精排之前就被过滤掉。不同 Embedding 模型的分数分布也不相同，换模型后不要照搬旧阈值。</p>
  <h3>2. Rerank：让模型同时读问题和候选原文</h3>
  <p>向量粗召回可以预先给资料编码，所以很快。常见的 Reranker（重排模型）会把<strong>问题和一个候选片段一起读</strong>，再打一个针对这道问题的相关性分数。「HashMap 的常用 API」和问题同属一个主题，但「并发写入可能覆盖更新」才直接解释原因。重排就是把第二种片段往前提。</p>
  ${ragOriginal('rag-original-encoder-comparison',1141,1231,'双编码器分别编码问题和候选文本，再算余弦相似度；交叉编码器联合读取问题和候选文本，再判断候选是否能回答问题。','图 8｜双编码器与交叉编码器对照。图中的 0.94 和 0.42 是两种不同评分的示意值，不能直接比较。')}
  <p>在图 6 的例子里，Reranker 要读的是去重后的 30 段，而不是整库 10 万段。它可以保留前 10 段给下一步选择，但无法凭空找回一段未被粗召回选中的视频。</p>
  <h3>3. 选上下文：少一点重复，多一点覆盖</h3>
  <p>如果前三名都在说「并发写入会覆盖」，三段全用仍然答不出「JDK 7 扩容有什么特殊问题」。这时保留一段讲并发写入的原文，再拿一段讲 JDK 7 扩容的原文，通常比三段相似文本更有用。可手动按子问题挑证据，也可用 MMR 兼顾与问题的相关性和已选片段的重复度。</p>
  <p>有的片段只说「所以会成环」，那就取前一段补足条件。补完后按实际 Token 算总长度，把系统指令、用户问题、出处标签和输出都计入预算。遇到预算不足，优先删除重复证据，而不是把关键结论截掉。</p>
  <h2 id="answer">五、拼 Prompt：模型需要读到证据原文</h2>
  <p>提示词可以拆成三块：<strong>告诉模型怎么答、给它选中的证据、放上用户的问题。</strong>Embedding 向量只用来找材料，发送给生成模型的是片段原文和来源。</p>
  ${ragOriginal('rag-original-prompt',1143,816,'完整提示词由三块组成：系统指令、检索到的 HashMap 相关文本，以及用户的原始问题。','图 9｜原版 Prompt 示意图。截图里展示的是三块的拼接方式；下方文字示例还给关键证据编号，并写出页码和时间戳。')}
  <pre><code class="language-plaintext">指令：基于证据回答。引用用 [1]、[2] 标记。
      证据不足就说明缺什么，不要补造来源。
证据 [1]（讲义，第 15 页）：HashMap 不提供并发写入同步。
                           多个线程更新时可能互相覆盖写入。
证据 [2]（视频，12:30–12:58）：JDK 7 的旧版实现中，
                                特定并发扩容交错可能让链表成环。
问题：为什么 HashMap 不具备线程安全性？
      JDK 7 的并发扩容又有什么特殊问题？</code></pre>
  <p><strong>示例回答：</strong>HashMap 本身不为并发写入提供同步保护，多个线程修改时可能丢失更新。[1] 在 JDK 7 的旧实现里，特定的并发扩容交错还可能让链表成环，后续遍历无法正常结束。[2] 第二个现象有版本前提，不能从这两段资料推断其他版本也会同样成环。上面的讲义与视频出处均为教学示例。</p>
  <h2 id="debugging">六、回答不好，先查哪一步？</h2>
  <ul>
    <li><strong>候选里根本没有正确证据：</strong>先检查 OCR、转写或切分有没有漏掉证据，再试混合检索或适度提高 K。检查已知正确的片段有没有进入 Top-K，比只观察最终回答更直接。</li>
    <li><strong>候选里有证据，但没进 Prompt：</strong>检查精排是否把只讲同一主题的片段排太高，以及去重、版本筛选和 Token 预算有没有误删。</li>
    <li><strong>Prompt 已有正确证据，回答还是错：</strong>检查模型有没有用错出处、把旧版本条件写没了，或者在证据不够时仍然猜测。</li>
  </ul>
  <p>把多模态统一成文本，很适合讲义、企业文档和课程问答；如果问题取决于图片中的细小位置、视频动作或复杂时间关系，只靠转写和描述可能会漏信息。这时应保留原图、关键帧或视频片段，让生成阶段能直接看原始证据。</p>
  <p><strong>最后记住四句话：</strong>粗召回找全，Rerank 找准，上下文选择保留互补证据，生成时用原文和出处来回答。</p>`
},
{
  "slug": "agent-development",
  "column": "agent",
  "topic": "Agent 开发",
  "color": "lime",
  "date": "2026-12-11",
  "minutes": 5,
  "title": "Agent开发核心知识点",
  "summary": "agent开发核心要素",
  "body": "<h2>一.整体架构</h2><div>在 AI Agent 开发中，异步、流式传输、连续对话、多模态、结构化输出、工具调用、MCP、Prompt 和上下文工程，是构建智能应用的重要技术。</div><figure style=\"width:40%;max-width:100%;margin:1rem auto\"><img src=\"./blog-image-f056f725e8b44799afd2873a65d499f26bebc4f158e230f5c899478459ae66a2.png\" alt=\"粘贴的图片\" loading=\"lazy\" decoding=\"async\" width=\"949\" height=\"1005\" style=\"display:block;width:100%;height:auto\" /></figure><h3>1.异步</h3><div>Python 中常使用 asyncio、async/await 实现。</div><div>在三个方面注意，在方法前添加async, 在执行器前添加</div><pre><code class=\"language-python\">import asyncio\nfrom agents import Agent, Runner, function_tool\n\n@function_tool  # 工具装饰器，自动解析函数注释、参数生成 tool schema\ndef get_weather(city: str) -&gt; str:\n    return f\"{city} 今日 9~19℃，阴转多云\"\n# Agent 角色（系统提示词 + 工具 + handoff）\nagent = Agent(\n    name=\"天气助手\",\n    instructions=\"调用工具查询天气\",\n    tools=[get_weather]\n)\n\nasync def main():\n    #  Runner 执行器，内置 ReAct 循环 异步执行\n    result = await Runner.run(agent, \"武汉今天天气\")\n    print(result.final_output)\n\nif __name__ == \"__main__\":\n    asyncio.run(main())</code></pre><p><br /></p>"
},
{
  slug:'mysql-keyset-pagination', column:'backend', topic:'数据库', color:'lilac', date:'2026-12-10', minutes:4,
  title:'MySQL 深分页：为什么游标比 OFFSET 更稳',
  summary:'用排序键和唯一键记住上一页的位置，绕开扫描并丢弃大量前置记录的开销。',
  body:`<p>当用户翻到很靠后的一页，<code>LIMIT 20 OFFSET 100000</code> 通常仍需要扫过前面的许多条记录。能不能快，取决于查询条件和执行计划，不是把 LIMIT 写在前面就会变快。</p>
  <h2 id="cursor">一、用上一页最后一行当游标</h2>
  <p>按时间倒序展示文章，再加唯一的 ID 打破同一时间戳的并列。第一页省略游标条件；后续页面传入上一页最后一行的时间和 ID。</p>
  <pre><code class="language-sql">SELECT id, title, created_at
FROM posts
WHERE created_at &lt; :last_time
   OR (created_at = :last_time AND id &lt; :last_id)
ORDER BY created_at DESC, id DESC
LIMIT 20;</code></pre>
  <p>从 <code>(created_at, id)</code> 联合索引入手，用实际执行计划核对索引使用与扫描行数。如果列表始终带上等值筛选条件，比如 <code>tenant_id</code>，可以再评估把它放在联合索引前面。</p>
  <h2 id="tradeoffs">二、它并不适合所有列表</h2>
  <p>游标分页适合连续翻页或无限滚动；指定跳转到第 200 页通常做不到。若排序字段会被修改，翻页过程中仍有重复或遗漏的可能。严格的一致性需要另外定义快照或截止条件，游标本身并不提供快照。</p>`
},
{
  slug:'playwright-stable-locators', column:'testing', topic:'Web 开发', color:'sky', date:'2026-12-09', minutes:4,
  title:'Playwright：写出不怕改样式的元素定位',
  summary:'从用户能看到的角色和名称出发，减少对 CSS 类名、DOM 层级和固定等待的依赖。',
  body:`<p>一个测试应该因为功能坏掉而失败，而不是因为按钮换了 CSS 类名。写定位器时，先问用户靠什么找到这个元素。</p>
  <h2 id="locators">一、优先使用角色和名称</h2>
  <p>按钮、链接和输入框尽量用它们的角色或标签定位。如果同名按钮出现在多个区域，先定位区域，再定位区域内的按钮。没有稳定用户语义时，和开发约定专用的测试 ID。</p>
  <pre><code class="language-javascript">const form = page.getByRole('form', { name: '个人设置' });
await form.getByLabel('昵称').fill('示例昵称');
await form.getByRole('button', { name: '保存' }).click();
await expect(page.getByRole('status')).toHaveText('保存成功');</code></pre>
  <h2 id="waiting">二、等待可观察的结果</h2>
  <p>不要先等固定秒数再截屏检查。让断言等待成功状态、正确内容或预期导航。如果页面不提供任何可观察反馈，这也是测试暴露出来的产品问题。</p>`
},
{
  slug:'vue-rendering', column:'frontend', topic:'Web 开发', color:'sky', date:'2026-12-08', minutes:4,
  title:'Vue 3 渲染流程：从模板到 DOM',
  summary:'拆开编译和运行时两条链路。模板怎么变成函数，状态又如何触发局部更新？',
  body:`<p>Vue 不会在每次状态变化时重新解析模板。理解这一点，就能把渲染分成两个阶段：编译器生成渲染函数，运行时执行并更新真实 DOM。</p>
  <h2 id="compile">一、编译：模板变成渲染函数</h2>
  <pre><code class="language-plaintext">模板 → 解析为 AST → 转换与标记动态节点 → 生成 render 函数</code></pre>
  <p>编译器分析模板结构，识别哪些内容可静态复用、哪些节点必须随状态更新。项目中的单文件组件通常在构建时完成这一步。</p>
  <h2 id="runtime">二、运行：比较虚拟节点，再更新 DOM</h2>
  <p>首次运行渲染函数时生成虚拟节点，运行时把它们挂载成真实 DOM。渲染时读取的响应式状态被记录为依赖；状态变化后，Vue 调度组件更新，比较前后节点，并应用需要的 DOM 变更。</p>
  <p>如果更新状态后马上读取 DOM，新的 DOM 不一定已经提交。需要等这轮 DOM 更新完成时，可以使用 <code>nextTick()</code>。</p>`
}];
