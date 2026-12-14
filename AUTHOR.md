# 开发手记 · 作者工作台

公开博客仍由 main 分支部署。本分支只存放独立作者编辑器，不部署到公开站点。

1. 用 GitHub 账号 Ser386 打开 [作者工作台启动页](https://codespaces.new/Ser386/kaifa-shouji/tree/author-editor?quickstart=1)，首次选择 Create codespace，之后 Resume。
2. 编辑器通常自动打开。如果没有，选择网页底部 Ports，打开 **开发手记 · 私有作者工作台**（4173）。端口可见性要保持 Private。
3. 可选文章或新增、预览正文、保存本机草稿。确认发布后，编辑器从最新 main 生成网站，提交并推送；GitHub Pages 构建完成后公开站同步。
4. 用完可在 [GitHub Codespaces](https://github.com/codespaces) 停止工作区，节省额度。草稿存在当前工作区地址对应的浏览器，不会写入公开仓库。删除工作区或清理浏览器数据前请另存草稿。

## 正文编辑

- 新文章默认用 **Markdown**。可以直接粘贴 Markdown 原文（例如 `## 标题`、`**加粗**`、带语言的围栏代码块），再点「预览正文」查看排版。
- 桌面排版工具固定在正文右侧；窄屏工具条在正文上方。选中文字再点格式按钮即可应用。
- 旧文章默认保留「图文编辑」，不会自动迁移。两种编辑方式都支持插入图片；拖动图片宽度使用「图文编辑」。切换编辑方式不会发布；图文编辑后再转 Markdown 时，图注、尺寸或原有定位锚点可能会以 HTML 形式保留。
- 本机草稿保留正在使用的编辑方式；从 Markdown 发布的文章也会保留 Markdown 原文。

### Markdown 依赖

工作台本地提供 `author-markdown-vendor.js`，不在浏览器加载第三方 CDN。修改适配器后，从 `author-markdown-vendor-entry.js` 用 esbuild 0.28.2 的 `--bundle --minify --format=iife --platform=browser --legal-comments=inline` 选项构建。构建目录应能解析 marked 18.4.1、DOMPurify 3.5.1（Apache 2.0）、Turndown 7.2.5 和 turndown-plugin-gfm 1.0.2。依赖许可证见 `author-markdown-licenses.txt`。
