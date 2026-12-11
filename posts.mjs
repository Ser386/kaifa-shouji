export const posts = [
{
  slug:'multimodal-rag-workflow', column:'agent', topic:'多模态检索增强生成 TopK Rerank', color:'lime', date:'2026-12-11', minutes:7,
  title:'多模态 RAG 流程：从资料入库到 Top-K 筛选',
  summary:'图片、音视频和文档怎样走进同一条 RAG 链路？用一张流程图和一个例子讲清入库、粗召回、精排与上下文选择。',
  body:`<p>多模态 RAG（检索增强生成）可以先把音频、视频、Word、PDF、纯文本和图片转换为可检索的文本，再复用标准文本 RAG 的流程。这样只需要维护一套文本索引，但每段文字都要保留出处，否则回答很难追溯到原始资料。</p>
  <figure style="margin:1.5rem 0">
    <img src="./rag-pipeline.svg" width="600" height="300" style="display:block;width:100%;height:auto" alt="离线：解析多模态资料，切分文本并向量化，连同原文和出处入库。在线：问题向量化与 Top-K 粗召回，过滤去重、精排并挑选上下文，最后由大模型根据证据回答。">
    <figcaption>图 1｜多模态 RAG 的两条链路：离线建库，在线问答。</figcaption>
  </figure>
  <h2 id="ingestion">一、离线建库：把不同资料变成可引用的片段</h2>
  <ul>
    <li><strong>音频：</strong>用 ASR（自动语音识别）转写，保留每段的起止时间。</li>
    <li><strong>视频：</strong>音轨做 ASR；关键帧用 OCR 读出文字，必要时补充画面描述，再按时间对齐。</li>
    <li><strong>Word / PDF：</strong>保留标题、段落、表格和可用的页码或章节定位。扫描版 PDF 先做 OCR，表格切分时别丢掉列标题。</li>
    <li><strong>纯文本：</strong>统一编码、清理格式，保留可用的标题和段落。</li>
    <li><strong>图片：</strong>OCR 提取文字，多模态模型补充图表趋势、物体位置等仅靠文字无法表达的信息。</li>
  </ul>
  <p>不必把所有文件拼成一个长字符串。按文档、章节或时间段切成 Chunk（文本块）；内容过长再按 Token 切分，给相邻片段留一点重叠。例如可以从每块 512 Token、重叠 64 Token 试起，再用真实问题验证有没有把完整答案切断。</p>
  <p>每个 Chunk 用 Embedding 模型编码成向量，再把<strong>向量、原文、文档 ID 和来源定位</strong>一起入库。比如一段课程视频的定位信息可以是「第 3 节，12:30–12:58」。检索命中后，就能把证据和出处一并取回。</p>
  <h2 id="recall">二、Top-K 粗召回：先尽量找全</h2>
  <p>把问题编码到与文档兼容的向量空间，在索引里用余弦相似度等方法匹配。在库很大时，通常用近似最近邻（ANN）索引加速查找。Top-K 是先取前 K 个候选，<strong>候选相关不等于能回答问题</strong>，也不等于都要送给大模型。</p>
  <p>例如，问「为什么 HashMap 不是线程安全的？」时，一段讲「HashMap 支持键值对」的内容可能排得很高，但真正有用的证据是「并发写入缺少同步，更新可能互相覆盖」。如果问题含有错误码、函数名或版本号，可以并行跑 BM25 关键词检索，再用 RRF 按名次合并，避免把关键词分数和向量相似度直接相加。</p>
  <h2 id="reranking">三、相似度算完以后：过滤、精排，再选上下文</h2>
  <ol>
    <li><strong>过滤与去重：</strong>在召回前或召回时强制执行访问权限。候选回来后，去掉重复、无效或不符合指定版本的片段。不要凭感觉把相似度阈值设得太高，避免关键证据提前出局。</li>
    <li><strong>Rerank 精排：</strong>常见做法是让交叉编码器同时读问题和候选原文，再按相关性重排。这样能把解释「并发更新为何会丢失」的片段提到前面。精排只看候选，没被粗召回找回的证据无法靠重排补回来。</li>
    <li><strong>上下文选择：</strong>不要把榜首几条原样塞进去。优先保留能互相补充的证据，可用 MMR 在相关性与重复度之间取舍；内容不完整时，补前后片段或父章节。扩展后再按实际 Token 计数，为指令、问题和回答留空间。</li>
  </ol>
  <p><strong>一个可试的漏斗：</strong>向量先召回 50 个候选，去重后把剩余候选交给 Reranker，留下约 10 个高分片段，再按覆盖面和 Token 预算选 3–5 个进入 Prompt。这些数字只是起点。证据进不了候选集，先检查切分和 Recall@K；证据在候选里但排得靠后，再看精排；回答引错出处，则检查 Context 和 Prompt 是否保留了来源。</p>
  <h2 id="answer">四、拼 Prompt：给模型原文与出处</h2>
  <p>把<strong>系统指令、选中的 Chunk 原文及来源、用户问题</strong>一起交给大模型。Embedding 向量用于检索，不需要放进提示词。明确要求按证据回答、给出页码或时间戳；证据不足时说明还缺什么。</p>
  <pre><code>系统指令：根据证据回答。标注引用；证据不足时不要猜。
证据 [1]：课程讲义第 15 页（示例）
          HashMap 的并发写入缺少同步，更新可能被覆盖。
用户问题：为什么 HashMap 不是线程安全的？</code></pre>
  <p>文本化方案适合文档和课程问答，但 OCR、ASR 和画面描述都可能漏掉信息。若问题依赖精确的空间关系、图像细节或连续动作，可保留原始图片、关键帧或音视频片段，在生成时作为补充证据；需要直接按视觉相似性检索时，则应考虑多模态 Embedding。</p>
  <p><strong>记住四步：</strong>粗召回找全，精排找准，上下文选择减少重复，生成时按证据回答。</p>
  <p>延伸阅读：<a href="./multimodal-rag.html" style="text-decoration:underline">多模态 RAG：从原始素材到带出处的回答</a>。</p>`
},
{
  slug:'multimodal-rag', column:'agent', topic:'AI 工程', color:'lime', date:'2026-12-11', minutes:5,
  title:'多模态 RAG：从原始素材到带出处的回答',
  summary:'把图片、音频和文档变成可检索的文本。真正决定答案质量的，是切分方式和你是否保留了出处。',
  body:`<p>一个能回答资料问题的 RAG 系统，不是把所有文件塞进提示词。先把资料拆成可检索的证据，再按问题找回最相关的片段。</p>
  <h2 id="ingest">一、离线：把资料变成证据</h2>
  <p>Word 和 PDF 保留标题、段落、表格与页码；扫描件用 OCR；音频转写时保留时间戳。视频要同时处理音轨和关键帧：没有被说出来的画面，可以用识字或画面描述补充。别把所有内容拼成一条无来源的长文本。</p>
  <pre><code>原始素材 → 解析 / 转写 / 描述 → 文本片段 + 页码或时间戳
        → 按小节切分 → Embedding → 向量索引</code></pre>
  <p>每个切片至少带上文件名、页码或时间段、所在标题和内容。表格尽量连同列标题保存；连续的视频字幕按场景或话题合并。先选一套切片策略，再用真实问题检查它是否把答案切断。</p>
  <h2 id="retrieve">二、在线：找回相关片段</h2>
  <p>把问题编码为与资料向量兼容的查询向量，从索引取回 Top K。精确的术语、编号或报错可以另外用关键词检索；需要时对候选重排，把真正能回答问题的片段放在前面。</p>
  <p>把选中的片段连同出处交给大模型，要求按证据回答、明确引用，证据不足时说明缺哪一部分。相似度高并不代表答案在那个片段里。</p>
  <h2 id="test">三、怎么检查它到底好不好？</h2>
  <p>用三类问题测试：答案就在单个文档、答案分散在不同模态、资料根本没有答案。分别检查正确片段有没有进 Top K、引用能否跳回原文，以及系统是否在证据不足时拒绝猜测。</p>`
},
{
  slug:'mysql-keyset-pagination', column:'backend', topic:'数据库', color:'lilac', date:'2026-12-10', minutes:4,
  title:'MySQL 深分页：为什么游标比 OFFSET 更稳',
  summary:'用排序键和唯一键记住上一页的位置，绕开扫描并丢弃大量前置记录的开销。',
  body:`<p>当用户翻到很靠后的一页，<code>LIMIT 20 OFFSET 100000</code> 通常仍需要扫过前面的许多条记录。能不能快，取决于查询条件和执行计划，不是把 LIMIT 写在前面就会变快。</p>
  <h2 id="cursor">一、用上一页最后一行当游标</h2>
  <p>按时间倒序展示文章，再加唯一的 ID 打破同一时间戳的并列。第一页省略游标条件；后续页面传入上一页最后一行的时间和 ID。</p>
  <pre><code>SELECT id, title, created_at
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
  <pre><code>const form = page.getByRole('form', { name: '个人设置' });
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
  <pre><code>模板 → 解析为 AST → 转换与标记动态节点 → 生成 render 函数</code></pre>
  <p>编译器分析模板结构，识别哪些内容可静态复用、哪些节点必须随状态更新。项目中的单文件组件通常在构建时完成这一步。</p>
  <h2 id="runtime">二、运行：比较虚拟节点，再更新 DOM</h2>
  <p>首次运行渲染函数时生成虚拟节点，运行时把它们挂载成真实 DOM。渲染时读取的响应式状态被记录为依赖；状态变化后，Vue 调度组件更新，比较前后节点，并应用需要的 DOM 变更。</p>
  <p>如果更新状态后马上读取 DOM，新的 DOM 不一定已经提交。需要等这轮 DOM 更新完成时，可以使用 <code>nextTick()</code>。</p>`
}];
