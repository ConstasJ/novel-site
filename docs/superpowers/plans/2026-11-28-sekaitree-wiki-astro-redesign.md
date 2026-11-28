# Project-SEKAITREE 双仓托管与 Astro 5 百科阅读站重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立 `创作`（私有源仓）到 `novel-site`（公开站点仓）的白名单单向发布管道，并将 `novel-site` 重构为面向阿里云 ESA Pages 免费版的 Astro 5 + Vue 3 现代维基与轻小说双栖静态站。

**Architecture:** `创作` 仓库收编旧站独有归档并作为唯一真相源，经正史门禁校验后由 Python 脚本单向导出白名单内容至 `novel-site/src/content/`。`novel-site` 基于 Astro 5 Content Layer 构建全站知识图谱（401 篇正史词条、语义反链、45 组 Navbox、悬停摘要、616 条重定向映射），以非侵入 Remark/Rehype 插件零改源码渲染维基视觉组件，借助阿里云 ESA Pages“静态优先 + 未命中回落边缘函数”模式零日常额度消耗地完成 616 条 302 重定向与 `/404.html` 兜底，配合 Pagefind 提供中文与别名全文检索。

**Tech Stack:** Python 3.14 (export script + unittest), Node 26 / pnpm 12, Astro 5, Vue 3 (`@astrojs/vue`), Tailwind CSS v4 (`@tailwindcss/vite` + `@tailwindcss/typography`), Remark/Rehype (`remark-math`, `rehype-katex`, `rehype-slug`, `rehype-autolink-headings`, `github-slugger`), KaTeX, Pagefind, Vitest + happy-dom, Aliyun ESA Pages (`esa.jsonc` + Edge Routine).

**Spec:** [docs/superpowers/specs/2026-11-28-sekaitree-wiki-astro-redesign.md](../specs/2026-11-28-sekaitree-wiki-astro-redesign.md)

## Global Constraints

- **双仓边界**：`创作`（`c:\Users\ConstasJ\Documents\创作`）为唯一私有真相源；`novel-site`（`c:\Users\ConstasJ\Documents\Websites\novel-site`）`src/content/{wiki,works,meta}` 仅为只读导出目录。绝不公开 `.agents/`、`30-ref/`、`90-archive/`、`todos/` 或白名单外草稿。
- **零侵入原则**：绝不向 `00-wiki/` 原生 Markdown 插入任何 Vue/Astro 组件标签，保持在 GitHub、VS Code 与现有门禁脚本中 100% 原生兼容。
- **ESA Pages 免费版适配**：`esa.jsonc` 必须使用既有项目名 `"name": "novel-site"`，**严禁配置 `assets.notFoundStrategy` 与全站 `edgeFunctionFirst`**；静态文件总数严格 `< 1,500`（远低于 2,000 上限）；边缘函数使用官方 `env.Assets.fetch(new Request(new URL('/404.html', url.origin)))` 并显式返回 `404` 状态码；616 条重定向统一使用 `302 Found` 并透传 `?from=` 与 `#锚点`。
- **视觉与 v1 交互范围**：冷静克制的现代维基 / 资料库风（青空蓝主色、亮/暗双主题、企划淡色徽章）；v1 必须交付悬停预览卡（Hover Popover）与剔除 Navbox 噪音的反向链接（Backlinks）；不做小说正文自动词条高亮与全库力导向图谱；不兼容旧版 `/watanabe-kun/*` 与 `/shumono/*` 路径。
- **Git 纪律**：每个独立任务通过验证后原子提交（Conventional Commits 中文摘要）；**未经用户明确许可，严禁在任一仓库执行 `git push`**；Windows PowerShell 中含中文引号路径使用单引号包裹，多行 commit 使用 here-string `@' ... '@ | git commit -F -`。

## Review Focus

1. **已有 Frontmatter 的元文档导出防双头冲突**：`渡边君的青空-原初企划案.md` 已有 `Category:` YAML 头，而 `author-talk.md`、初版企划案及 6 篇间章无头；导出注入标准化 Frontmatter 时必须剥离/合并原头，严禁生成两个 `---` 块导致 Astro 失败（由 Task 2 单元测试锁定）。
2. **59 个含空格/`&`/`·`/`“”` 特殊文件名与四级深度目录在三端编码一致**：`remark-wiki-links`、`dist/` 静态目录、`functions/index.js` 必须共用 `wiki-paths.ts` 规范化规则且全库 1,023 路径零碰撞，同时兼容 `%20` 与原始中文板块路径访问（由 Task 4 单元测试锁定）。
3. **274 条带中文 `#锚点` 重定向的标点/括号 slug 精确命中**：含 `&`、顿号、空格、大小写的标题在 `redirects.generated.json` 中的锚点必须与目标静态 HTML 渲染后的 `id` 100% 匹配（由 Task 4 单元测试 + Task 9 构建后 DOM 全量断言锁定）。
4. **零侵入插件的真阴性边界防误伤**：正文普通数据表不可误浮为 Infobox、人物台词引用（如 `渡边典孝.md` Live MC）不可误转为 Hatnote、唯一无 `navbox` 词条（`西大井校园数字系统.md`）不可导致侧栏报错或空白（由 Task 4/5/7 单元测试锁定）。
5. **ESA 边缘函数 404 兜底与绝对 URL 要求**：调用 `env.Assets.fetch` 必须传入绝对 `URL` 对象（传相对路径会抛 `TypeError`），且拿到 `/404.html` 响应后必须显式重写状态码为 `404` 而非原样透传 `200`（由 Task 4 `edge-redirect.test.ts` 锁定）。

---

## File Structure

### 仓库 A：`c:\Users\ConstasJ\Documents\创作`（私有源仓）

- Create: `20-meta/企划原典/渡边君的青空-初版企划案.md` — 收编旧站独有 `proposal-old.md`（附历史存真按语）
- Modify: `20-meta/README.md` — 登记初版企划案归档条目
- Create: `10-works/渡边君的青空/剧情设计/序章大纲-prologue.md` — 收编旧站 `watanabe` 分支独有 `prologue.md`（保持私有不公开）
- Create: `.github/workflows/canon-check.yml` — 私仓正史自动化门禁 CI（`verify_wiki` / `sync_wiki_index` / `sync_navbox` / `markdownlint-cli2`）
- Create: `.agents/publish/publish.yaml` — 声明式公开白名单、跨层链接映射与排序元数据清单
- Create: `.agents/scripts/export_public_site.py` — 确定性白名单单向导出工具（含前置门禁、Frontmatter 规范化、跨层链接重写、隐私复检）
- Create: `.agents/scripts/tests/test_export_public_site.py` — 导出脚本单元测试套件

### 仓库 B：`c:\Users\ConstasJ\Documents\Websites\novel-site`（公开站点仓）

- Remove: `.vitepress/`, `index.md`, `watanabe-kun/`, `shumono/`（收编完成且对齐远端 `master` 后移除；保留 `.github/workflows/close-pr.yml`、`LICENSE`、`docs/superpowers/`）
- Create/Modify: `package.json`, `tsconfig.json`, `astro.config.mjs`, `vitest.config.ts`, `esa.jsonc`, `README.md`
- Create: `src/content.config.ts` — Astro 5 Content Layer Zod Schema（`wiki` / `works` / `meta`）
- Create: `src/styles/global.css` — 现代维基/资料库亮暗双色系统、企划徽章、Infobox/Hatnote/Navbox/小说阅读排版样式
- Create: `src/lib/wiki-paths.ts` — 板块映射、特殊字符 slug 规范器、全库相对链接解析器
- Create: `src/lib/wiki-graph.ts` — 构建期单例知识图谱（401 词条索引、Lead 摘要、剔除 Navbox 的 Backlinks、45 组 Navbox、616 重定向表与别名）
- Create: `src/integrations/wiki-artifacts.ts` — Astro Integration（产出 `dist/data/wiki-previews.json` 与 `functions/redirects.generated.json`；dev 模式下挂接本地重定向中间件）
- Create: `functions/redirect-core.mjs`, `functions/index.js` — 阿里云 ESA Pages 边缘重定向与 `/404.html` 兜底函数
- Create: `src/plugins/remark-wiki-links.ts`, `src/plugins/rehype-wiki-infobox.ts`, `src/plugins/rehype-wiki-hatnote.ts`, `src/plugins/rehype-wiki-navbox.ts` — 四个零侵入百科增强插件
- Create: `src/layouts/BaseLayout.astro`, `src/layouts/PortalLayout.astro`, `src/layouts/WikiLayout.astro`, `src/layouts/NovelLayout.astro`, `src/layouts/MetaLayout.astro` — 公共壳层与三类核心布局
- Create: `src/components/WikiFilterDirectory.vue`, `src/components/SearchModal.vue`, `src/components/HoverPreviewPopover.vue`, `src/components/NovelReaderControls.vue` — 四个按需水合的 Vue 3 交互岛屿
- Create: `src/pages/index.astro`, `src/pages/404.astro`, `src/pages/wiki/index.astro`, `src/pages/wiki/[section]/index.astro`, `src/pages/wiki/[...slug].astro`, `src/pages/works/index.astro`, `src/pages/works/project-nova/interlogue-a/index.astro`, `src/pages/works/project-nova/interlogue-a/[slug].astro`, `src/pages/meta/index.astro`, `src/pages/meta/[slug].astro`
- Create: `scripts/verify-site-build.mjs` — 构建后全站 0 断链、616 重定向、274 锚点 DOM 存在性、文件数 `< 1,500` 硬校验脚本
- Create: `tests/wiki-paths.test.ts`, `tests/wiki-graph.test.ts`, `tests/edge-redirect.test.ts`, `tests/markdown-plugins.test.ts`, `tests/wiki-filter.test.ts`, `tests/hover-preview.test.ts`, `tests/novel-reader.test.ts`

---

### Task 1: 收编旧站独有归档至 `创作` 仓库并建立私仓门禁 CI

**Files:**
- Create: `c:\Users\ConstasJ\Documents\创作\20-meta\企划原典\渡边君的青空-初版企划案.md`
- Modify: `c:\Users\ConstasJ\Documents\创作\20-meta\README.md:19-23`
- Create: `c:\Users\ConstasJ\Documents\创作\10-works\渡边君的青空\剧情设计\序章大纲-prologue.md`
- Create: `c:\Users\ConstasJ\Documents\创作\.github\workflows\canon-check.yml`

**Interfaces:**
- Consumes: `c:\Users\ConstasJ\Documents\Websites\novel-site\watanabe-kun\proposal-old.md`、`c:\Users\ConstasJ\Documents\Websites\novel-site\watanabe-kun\outline\prologue.md`
- Produces: 两份源仓持久化归档文件（使 `创作` 成为 100% 单一真相源）与私仓正史门禁 CI workflow

- [ ] **Step 1: 收编旧版企划案与序章大纲至 `创作` 仓库**

将 `novel-site/watanabe-kun/proposal-old.md` 完整复制至 `创作/20-meta/企划原典/渡边君的青空-初版企划案.md`，在顶部保留与 `渡边君的青空-原初企划案.md` 同风格的简洁 `Category:` Frontmatter 及一行历史存真按语（正文一字不改）；在 `创作/20-meta/README.md` “二、企划原典”小节登记该条目。将 `novel-site/watanabe-kun/outline/prologue.md` 原样收编至 `创作/10-works/渡边君的青空/剧情设计/序章大纲-prologue.md`（不列入后续公开白名单）。

- [ ] **Step 2: 创建私仓门禁 CI 工作流 `.github/workflows/canon-check.yml`**

配置在 `push` 和 `pull_request` 触发（`ubuntu-latest`），依次 setup Python 3.12+ 与 Node 22+，执行：
1. `python .agents/scripts/verify_wiki.py`
2. `python .agents/scripts/sync_wiki_index.py --check`
3. `python .agents/scripts/sync_navbox.py --check`
4. `npx --yes markdownlint-cli2`

- [ ] **Step 3: 运行 `创作` 仓库全量门禁脚本验证零报错**

Run（在 `c:\Users\ConstasJ\Documents\创作`）:
`python .agents/scripts/verify_wiki.py; python .agents/scripts/sync_wiki_index.py --check; python .agents/scripts/sync_navbox.py --check; npx markdownlint-cli2 "20-meta/README.md"`
Expected: 全部返回码 `0`，无断链、无索引不一致、无 markdownlint 错误。

- [ ] **Step 4: 在 `创作` 仓库提交原子 Commit**

```powershell
git -C "c:\Users\ConstasJ\Documents\创作" add '20-meta/企划原典/渡边君的青空-初版企划案.md' '20-meta/README.md' '10-works/渡边君的青空/剧情设计/序章大纲-prologue.md' '.github/workflows/canon-check.yml'
@'
chore: 收编旧站企划案与序章大纲并补充私仓门禁 CI

- 收编 novel-site 独有旧版企划案至 20-meta/企划原典/渡边君的青空-初版企划案.md 并更新 20-meta/README.md
- 收编 watanabe 分支独有序章大纲至 10-works/渡边君的青空/剧情设计/序章大纲-prologue.md（保持私有）
- 新增 .github/workflows/canon-check.yml 自动运行正史与索引校验
'@ | git -C "c:\Users\ConstasJ\Documents\创作" commit -F -
```

---

### Task 2: `创作` 仓库白名单声明配置与确定性单向导出脚本

**Files:**
- Create: `c:\Users\ConstasJ\Documents\创作\.agents\publish\publish.yaml`
- Create: `c:\Users\ConstasJ\Documents\创作\.agents\scripts\export_public_site.py`
- Test: `c:\Users\ConstasJ\Documents\创作\.agents\scripts\tests\test_export_public_site.py`

**Interfaces:**
- Consumes: `创作/00-wiki/**`、`创作/10-works/Project-NOVA/间章A/*.md`、`创作/20-meta/企划原典/渡边君的青空-原初企划案.md`、`创作/20-meta/企划原典/渡边君的青空-初版企划案.md`、`创作/20-meta/author-talk.md`、`.agents/scripts/verify_wiki.py`
- Produces:
  - CLI：`python .agents/scripts/export_public_site.py --target <novel-site-dir> [--config .agents/publish/publish.yaml] [--skip-check]`
  - 目标目录产物：`src/content/wiki/**/*.md`、`src/content/works/project-nova/interlogue-a/*.md`、`src/content/meta/{watanabe-proposal,watanabe-proposal-old,author-talk}.md`、`src/content/_export-manifest.json`
  - 导出 Frontmatter 契约：
    - `works` 每篇：`{ title, series: "Project-NOVA", arc: "间章 A", order: 1..6, subtitle }`（其中 `shugiin-consult-virt.md` 为 `order: 3`，`interlogue-3..5` 为 `4..6`）
    - `meta` 每篇：`{ title, category, order: 1..3, archived?: true, sourceNote?: string }`

- [ ] **Step 1: 编写失败的导出脚本单元测试 `test_export_public_site.py`**

覆盖 6 个精确断言用例（使用 `tempfile.TemporaryDirectory` 隔离夹具）：
1. `test_frontmatter_replaces_existing_without_duplicate_fences`：输入含旧 `Category:` Frontmatter 的 `原初企划案` 与无 Frontmatter 的 `author-talk.md`，断言导出文件仅包含一个 `---...---` 块、含规范 `title`/`category`/`order`、且不含 `Category:`（对应 Review Focus #1）。
2. `test_rewrite_cross_layer_wiki_to_meta_link`：`00-wiki/00-企划/西大井宇宙.md` 中 `../../20-meta/企划原典/渡边君的青空-原初企划案.md` 被精确重写为 `/meta/watanabe-proposal/`。
3. `test_rewrite_cross_layer_meta_to_wiki_links`：`meta` 文档中 `../../00-wiki/04-情节故事/西大井宇宙/共犯宣言.md` 与 `../00-wiki/README.md` 被精确重写为规范标记路径（指向导出后的 `wiki/` 对应路径或由统一标记识别，确保 `0` 越界 `../00-wiki/` 残留）。
4. `test_block_link_to_non_whitelisted_private_doc`：若导出文档存在指向 `90-archive/`、`30-ref/` 或未公开 `20-meta/AIC.txt` 的链接，导出函数抛出 `ExportLeakError`。
5. `test_clean_removes_orphan_files_without_touching_outside_content`：目标 `src/content/wiki/stale.md` 被清理，但目标仓 `src/pages/index.astro` 完好无损。
6. `test_interlogue_order_places_shugiin_between_2_and_3`：校验 6 篇间章注入的 `order` 严格为 `interlogue-1(1), interlogue-2(2), shugiin-consult-virt(3), interlogue-3(4), interlogue-4(5), interlogue-5(6)`。

- [ ] **Step 2: 运行测试确认失败**

Run: `python -m unittest discover -s "c:\Users\ConstasJ\Documents\创作\.agents\scripts\tests" -v`
Expected: FAIL（`ModuleNotFoundError: No module named 'export_public_site'`）。

- [ ] **Step 3: 编写白名单配置 `.agents/publish/publish.yaml` 与导出脚本 `.agents/scripts/export_public_site.py`**

- `publish.yaml` 采用零第三方依赖的标准库可读格式（合法 YAML 1.2 / JSON 子集，支持 `#` 整行注释，解析前剔除注释行后交 `json.loads`，确保本地 Windows 与 GitHub Actions 均无需额外 `pip install`），明确声明 `wiki`、`works`（6 篇及各自 `title`/`order`/`subtitle`）、`meta`（3 篇及各自 `title`/`category`/`order`/`archived`）与 `cross_layer_link_map`。
- `export_public_site.py` 实现可测试纯函数签名：
  - `load_publish_config(config_path: Path) -> PublishConfig`
  - `inject_frontmatter(raw_text: str, metadata: dict) -> str`
  - `rewrite_cross_layer_links(body: str, source_rel: str, whitelist_map: dict[str, str]) -> str`
  - `run_canon_gates(repo_root: Path) -> None`
  - `export_site(repo_root: Path, target_root: Path, config: PublishConfig, skip_check: bool = False) -> ExportSummary`
- 导出末步执行隐私与越界自检：断言目标 `src/content/` 下不存在任何 `.agents` / `90-archive` / `30-ref` 路径引用或未重写 `../../20-meta/`、`../00-wiki/` 残留，并写出 `_export-manifest.json`（`sourceCommit`、`exportedAt`、`counts`）。

- [ ] **Step 4: 运行单元测试并用 `--target` 对临时目录跑一次全量真实导出验证**

Run:
`python -m unittest discover -s "c:\Users\ConstasJ\Documents\创作\.agents\scripts\tests" -v`
`python "c:\Users\ConstasJ\Documents\创作\.agents\scripts\export_public_site.py" --target "$env:TEMP\novel-site-export-smoke"`
Expected: 全部 6 项单测 PASS；真实导出通过全部前置门禁并输出 `wiki=1023, works=6, meta=3, leak_errors=0`，随后删除临时冒烟目录。

- [ ] **Step 5: 在 `创作` 仓库提交原子 Commit**

```powershell
git -C "c:\Users\ConstasJ\Documents\创作" add '.agents/publish/publish.yaml' '.agents/scripts/export_public_site.py' '.agents/scripts/tests/test_export_public_site.py'
@'
feat(publish): 新增公开站点白名单配置与单向导出脚本

- 新增 .agents/publish/publish.yaml 声明首批公开内容与间章排序
- 实现 export_public_site.py，内置正史门禁阻断、Frontmatter 合并与跨层链接安全重写
- 补充 6 项单元测试覆盖双 Frontmatter 防护、跨层重写与隐私泄漏阻断
'@ | git -C "c:\Users\ConstasJ\Documents\创作" commit -F -
```

---

### Task 3: `novel-site` 分支对齐与 Astro 5 + Tailwind v4 + Vue 3 基础底座

**Files:**
- Remove: `c:\Users\ConstasJ\Documents\Websites\novel-site\.vitepress\**`, `index.md`, `watanabe-kun\**`, `shumono\**`
- Modify: `c:\Users\ConstasJ\Documents\Websites\novel-site\package.json`, `.gitignore`
- Create: `tsconfig.json`, `astro.config.mjs`, `vitest.config.ts`, `src/content.config.ts`, `src/styles/global.css`
- Populate (generated via Task 2): `src/content/{wiki,works,meta}/**`

**Interfaces:**
- Consumes: Task 2 `export_public_site.py` 输出的 `src/content/{wiki,works,meta}` 目录与 Frontmatter 契约
- Produces:
  - Astro Content Collections：`wiki`（Zod schema: `type: z.enum(['企划','人物','技术','制度设计','情节故事','redirect','index'])`, `projects: z.array(z.string()).optional()`, `navbox: z.string().optional()`, `status: z.enum(['stub']).optional()`, `target: z.string().optional()`）、`works`（`title`, `series`, `arc`, `order`, `subtitle?`）、`meta`（`title`, `category`, `order`, `archived?`）
  - CSS 主题 Token 变量集（`--bg-page`, `--bg-subtle`, `--border-subtle`, `--text-primary`, `--text-muted`, `--brand-accent` 等）及 6 个企划徽章类

- [ ] **Step 1: 对齐 `novel-site` 远端 `master` 分支并切出开发分支**

先暂存保护好 `docs/superpowers/`，清理旧工作区未提交的 `.vitepress/config.mts` 与 `shumono/setting.md`（用户已明确淘汰旧版），`git fetch origin`，以 `origin/master`（含 `422f61c`）为基线创建开发分支 `feat/astro-wiki-redesign`（验收通过后再合入 `master`），并将 `docs/superpowers/` 迁入该分支，删除 `.vitepress/`、`index.md`、`watanabe-kun/`、`shumono/`（**严格保留** `.github/workflows/close-pr.yml` 与 `LICENSE`）。

- [ ] **Step 2: 安装依赖并配置 Astro 5、Tailwind v4、Vue 3 与 Vitest**

- 更新 `package.json`（`type: "module"`，脚本含 `dev`、`build`、`preview`、`test`、`typecheck`），安装：`astro@^5`、`@astrojs/vue`、`vue`、`tailwindcss@^4`、`@tailwindcss/vite`、`@tailwindcss/typography`、`remark-math`、`rehype-katex`、`rehype-slug`、`rehype-autolink-headings`、`katex`、`github-slugger`、`pagefind`、`vitest`、`happy-dom`、`@vue/test-utils`。
- 创建 `astro.config.mjs`（`site: 'https://novels.constasj.vip'`、`trailingSlash: 'always'`、`build: { format: 'directory' }`、挂载 `vue()` 与 `tailwindcss()` Vite 插件）、`tsconfig.json`（继承 `astro/tsconfigs/strict`）、`vitest.config.ts`（`environment: 'happy-dom'`）、`src/content.config.ts`（使用 Astro 5 `glob()` loader 映射 `src/content/{wiki,works,meta}`）。
- 更新 `.gitignore` 忽略 `dist/`、`.astro/`、`node_modules/`、`functions/redirects.generated.json`（由 `astro build` 的 `astro:build:start` 钩子自动生成，确保在 ESA Pages 打包 `entry` 前已落盘且不污染源码 diff）。

- [ ] **Step 3: 编写基础样式系统 `src/styles/global.css`**

按 Spec §6.1 实现亮/暗双主题 CSS 变量（`html.dark` 切换）、青空蓝主色（`#0284C7` / `#38BDF8`）、6 个低饱和企划徽章样式、`.wiki-infobox`（桌面 `>=1024px` 宽 `290px` 右浮，`<1024px` 全宽）、`.wiki-hatnote`、`.wiki-navbox`、`.wiki-table-wrap` 与小说暖纸主题变量（`#F6F1E7`），并引入 `katex/dist/katex.min.css`。

- [ ] **Step 4: 执行白名单导出并运行 `astro sync` + `astro check` 校验 1,032 篇内容 Schema**

Run:
`python "c:\Users\ConstasJ\Documents\创作\.agents\scripts\export_public_site.py" --target "c:\Users\ConstasJ\Documents\Websites\novel-site"`
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" exec astro sync`
Expected: 1,023 篇 wiki + 6 篇 works + 3 篇 meta 全部通过 Zod Schema 验证，退出码 `0`。

- [ ] **Step 5: 提交基础底座原子 Commit**

在 `novel-site` 分支 `feat/astro-wiki-redesign` 上提交底座配置、设计文档、计划文档与首次白名单导出内容。

---

### Task 4: 规范路径解析器、构建期知识图谱与 ESA 边缘重定向函数

**Files:**
- Create: `src/lib/wiki-paths.ts`
- Create: `src/lib/wiki-graph.ts`
- Create: `src/integrations/wiki-artifacts.ts`
- Create: `functions/redirect-core.mjs`
- Create: `functions/index.js`
- Create: `esa.jsonc`
- Modify: `astro.config.mjs`（注册 `wikiArtifactsIntegration()`）
- Test: `tests/wiki-paths.test.ts`, `tests/wiki-graph.test.ts`, `tests/edge-redirect.test.ts`

**Interfaces:**
- Consumes: `src/content/wiki/**/*.md` 文件系统及 Frontmatter 字段
- Produces:
  - `src/lib/wiki-paths.ts`:
    - `SECTION_SLUG_MAP: Record<string, string>`（`00-企划->projects` ... `04-情节故事->stories`）
    - `SECTION_LABEL_MAP: Record<string, { label: string; code: string; desc: string }>`
    - `normalizeSlugSegment(segment: string): string`（空格→`-`，安全规范化，保证全库 1,023 路径零碰撞）
    - `relMdPathToCanonicalSlug(relMdPath: string): string`（例：`01-人物/渡边典孝.md` → `characters/渡边典孝`；`04-情节故事/学园都市计划/冈城联邦/01-xxx.md` → `stories/学园都市计划/冈城联邦/01-xxx`；`README.md` → 目录页）
    - `canonicalSlugToUrl(slug: string): string`（输出带首尾斜杠 `/wiki/<slug>/`）
    - `resolveMarkdownHref(currentRelPath: string, rawHref: string, graph: WikiGraph): { href: string; slug?: string; isExternal: boolean; isWiki: boolean }`
  - `src/lib/wiki-graph.ts`:
    - `WikiArticleMeta`: `{ slug, relPath, url, title, section, subPathSegments, type, projects, navbox, isStub, lead, aliases }`
    - `WikiRedirectEntry`: `{ sourcePath, rawAliases, targetPath, targetSlug, anchor, fromTitle }`
    - `BacklinkItem`: `{ slug, title, url, section, projects }`
    - `getWikiGraph(wikiRootDir?: string): WikiGraph`（同步/缓存单例，含 `articlesBySlug`, `articlesList`, `redirectsByPath`, `backlinksBySlug`, `navboxGroups`, `previewsPayload`, `edgeRedirectMap`）
  - `functions/redirect-core.mjs`:
    - `resolveRedirect(pathname: string, redirectMap: Record<string, { to: string; hash: string; from: string }>): { location: string; status: 302 } | null`
    - `handleEdgeRequest(request: Request, env: { Assets: { fetch(req: Request): Promise<Response> } }, redirectMap): Promise<Response>`

- [ ] **Step 1: 编写三份失败的单元测试**

1. `tests/wiki-paths.test.ts`：
   - 扫描真实 `src/content/wiki/**/*.md` 全部 1,023 个文件，断言 `relMdPathToCanonicalSlug` **0 碰撞**（含 59 个空格/`&`/`·`/`“”` 特殊文件名与 `04-情节故事` 21 篇四级目录文件，对应 Review Focus #2）；
   - 断言 `00-wiki/00-企划/README.md` → `/wiki/projects/`、`02-技术/学园都市计划/W&F Entertainment.md` 空格转 `-` 且解析 `%20` 相对链命中同一 canonical URL。
2. `tests/wiki-graph.test.ts`：
   - 对真实 `src/content/wiki` 调用 `getWikiGraph()`，断言 `articlesList.length === 401`、`redirects` 数量 `=== 616`、带锚点重定向 `=== 274`、`navboxGroups.size === 45`；
   - 断言 `渡边典孝` 的 `lead` 长度为 80–180 字符且不含 Markdown 符号、`aliases` 包含其重定向名；
   - 断言 `backlinksBySlug` **不包含仅因共享 Navbox 产生的边**（选一组仅靠 Navbox 相连而正文无引用的词条对做真阴性断言）；
   - 断言唯一无 `navbox` 词条 `西大井校园数字系统` 存在且 `navbox === undefined`、图谱提供降级同板块同企划推荐列表（对应 Review Focus #4）。
3. `tests/edge-redirect.test.ts`：
   - 测试命中 `/wiki/projects/EH-0001`、带尾斜杠 `/wiki/projects/EH-0001/`、URL 编码中文 `/wiki/characters/%E4%B8%80%E4%B9%8B%E6%BF%91%E6%98%8E%E6%97%A5%E5%A5%88`、旧中文板块路径 `/wiki/00-企划/EH-0001` 均返回 `302`，`Location` 正确带 `?from=` 与编码后 `#锚点`（对应 Review Focus #2 & #3）；
   - 测试未命中路径 `/wiki/not-exists` 调用 mock `env.Assets.fetch`，断言传入的 `Request.url` 为绝对 URL `https://novels.constasj.vip/404.html`、且最终响应状态码严格为 **`404`**（即便 mock `env.Assets.fetch` 返回 `200`，对应 Review Focus #5）。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现路径解析器、知识图谱、ESA 边缘函数、`esa.jsonc` 与 Astro Integration**

- 实现 `src/lib/wiki-paths.ts`、`src/lib/wiki-graph.ts`（使用 `github-slugger` 规范化 274 个重定向锚点，确保与 `rehype-slug` 一致）。
- 实现 `functions/redirect-core.mjs` 与 `functions/index.js`（静态 `import redirectMap from './redirects.generated.json' with { type: 'json' }`），创建 `esa.jsonc`（严格按 Spec §7.1：**`name: "novel-site"`，省略 `notFoundStrategy` 与 `edgeFunctionFirst`**）。
- 实现 `src/integrations/wiki-artifacts.ts` 并接入 `astro.config.mjs`：`astro:config:setup` / `astro:build:start` 生成 `functions/redirects.generated.json`，`astro:build:done` 写入 `dist/data/wiki-previews.json`，`astro:server:setup` 挂载开发期中间件提供 `/data/wiki-previews.json` 与本地 302 重定向。

- [ ] **Step 4: 运行单元测试验证全绿**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test`
Expected: `wiki-paths.test.ts`、`wiki-graph.test.ts`、`edge-redirect.test.ts` 全部 PASS。

- [ ] **Step 5: 提交原子 Commit**

提交路径解析、知识图谱、ESA 边缘函数与 `esa.jsonc` 配置。

---

### Task 5: 零侵入 Remark / Rehype 百科增强管线

**Files:**
- Create: `src/plugins/remark-wiki-links.ts`
- Create: `src/plugins/rehype-wiki-infobox.ts`
- Create: `src/plugins/rehype-wiki-hatnote.ts`
- Create: `src/plugins/rehype-wiki-navbox.ts`
- Modify: `astro.config.mjs`（配置 `markdown.remarkPlugins` 与 `markdown.rehypePlugins` 完整执行链）
- Test: `tests/markdown-plugins.test.ts`

**Interfaces:**
- Consumes: Task 4 `getWikiGraph()` 与 `resolveMarkdownHref()`
- Produces:
  - `remarkWikiLinks(): Plugin` — 重写内部 `.md` 链接为规范站内路径、重定向链接直连正主、挂载 `data-wiki-slug`、外链加 `target="_blank" rel="noopener noreferrer"` 与 `.ext-link`
  - `rehypeWikiInfobox(): Plugin` — 首个 `<h2>` 前两列表格包裹 `<aside class="wiki-infobox">`（可检索）；其余表格包裹 `<div class="wiki-table-wrap">`
  - `rehypeWikiHatnote(): Plugin` — 仅首文本以 `主条目：` / `参见：` 开头的 `<blockquote>` 转为 `<div class="wiki-hatnote" role="note">`
  - `rehypeWikiNavbox(): Plugin` — 文末 `### Navbox · <组名>` + `<ul>` 重构为 `<details class="wiki-navbox" open data-pagefind-ignore="all">` 分栏折叠结构

- [ ] **Step 1: 编写失败的 Markdown 插件单元测试 `tests/markdown-plugins.test.ts`**

用 unified 管线对真实词条（`渡边典孝.md`、`魔导动力学.md`、`西大井宇宙.md`）和合成边界夹具做断言：
1. `渡边典孝.md`：顶部键值表被包裹为 `<aside class="wiki-infobox">` 且不含 `data-pagefind-ignore`；`> 参见：` 与 `> 主条目：` 转为 `<div class="wiki-hatnote" role="note">`；Live MC 台词引述保留普通 `<blockquote>`（真阴性，Review Focus #4）；文末 `### Navbox · 西大井核心圈` 转为 `<details class="wiki-navbox" open data-pagefind-ignore="all">` 且内部当前词条为 `<strong>渡边典孝</strong>`；
2. 合成夹具：正文中 `## 参数表` 后的两列表格**不被**误包裹为 `.wiki-infobox`，而是包裹为 `.wiki-table-wrap`（Review Focus #4）；
3. 链接重写：指向 `#REDIRECT` 存根（如 `./EH-0001.md` 或 `./一之濑明日奈.md`）的链接直接产出目标正主 URL（带 `#一之濑明日奈` 锚点）与正主 `data-wiki-slug`；外链带 `target="_blank"` 与 `rel="noopener noreferrer"`；
4. `魔导动力学.md`：行内与块级 LaTeX 经 `remark-math` + `rehype-katex` 输出 `.katex` 静态 HTML 且零报错。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/markdown-plugins.test.ts`
Expected: FAIL（插件模块不存在）。

- [ ] **Step 3: 实现 4 个插件并接入 `astro.config.mjs`**

严格按 Spec §5.1 的插件顺序配置：
`remarkPlugins: [remarkMath, remarkWikiLinks]`
`rehypePlugins: [rehypeSlug, [rehypeAutolinkHeadings, { behavior: 'append', ... }], rehypeKatex, rehypeWikiInfobox, rehypeWikiHatnote, rehypeWikiNavbox]`

- [ ] **Step 4: 运行插件单元测试验证全绿**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/markdown-plugins.test.ts`
Expected: 全部 PASS。

- [ ] **Step 5: 提交原子 Commit**

提交 4 个零侵入 Markdown 插件、测试与 `astro.config.mjs` 更新。

---

### Task 6: 公共壳层、宇宙门户首页、自定义 404 与五大板块多维筛选大厅

**Files:**
- Create: `src/layouts/BaseLayout.astro`
- Create: `src/layouts/PortalLayout.astro`
- Create: `src/components/WikiFilterDirectory.vue`
- Create: `src/pages/index.astro`
- Create: `src/pages/wiki/index.astro`
- Create: `src/pages/wiki/[section]/index.astro`
- Create: `src/pages/404.astro`
- Test: `tests/wiki-filter.test.ts`

**Interfaces:**
- Consumes: Task 4 `getWikiGraph()`, `SECTION_LABEL_MAP`, `SECTION_SLUG_MAP`；Task 8 将挂载 `SearchModal.vue` 到 `BaseLayout.astro` 的搜索槽位（本任务先预留触发按钮与事件接口 `window.dispatchEvent(new CustomEvent('open-search'))`）
- Produces:
  - `BaseLayout.astro` Props：`{ title: string; description?: string; pageType?: 'portal'|'wiki'|'novel'|'meta'; noindex?: boolean }`
  - `WikiFilterDirectory.vue` Props：`{ items: FilterItem[]; initialSection?: string; showSectionFilter?: boolean }`（其中 `FilterItem = { slug, title, url, section, type, projects, navbox, isStub, aliases }`）

- [ ] **Step 1: 编写失败的筛选组件单元测试 `tests/wiki-filter.test.ts`**

用 `@vue/test-utils` + `happy-dom` 测试 `WikiFilterDirectory.vue`：
1. 多选企划（如同时勾选 `西大井宇宙` + `永田町物语`）精确过滤交叉词条；
2. 小作品三态切换（`all` / `hide` / `only`）准确过滤 `isStub`；
3. 关键词输入重定向别名（如 `堀江由贵` 或 `EH-0001`）可命中目标词条；
4. `navbox` 阵营筛选与按 URL Query `?project=永田町物语` 初始化筛选状态正常生效。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/wiki-filter.test.ts`
Expected: FAIL（`WikiFilterDirectory.vue` 不存在）。

- [ ] **Step 3: 实现 `BaseLayout.astro`、`PortalLayout.astro`、`WikiFilterDirectory.vue` 与门户/板块/404 页面**

- `BaseLayout.astro`：`<head>` 内联防闪烁主题脚本、`56px` 吸顶顶栏（`Project-SEKAITREE 百科` + `百科`/`作品阅读`/`企划与随笔` + 搜索快捷键按钮 `⌘K` + 亮/暗切换按钮）与统一页脚（`京ICP备2025131681号`、`CC BY-NC-SA 4.0`、GitHub 与 Discussions 链接）。
- `src/pages/index.astro`：严格按 Spec §6.2 呈现 Hero 搜索触发框 + 4 张宇宙坐标企划卡（点击进企划页或 `/wiki/?project=...`）+ 5 张带实时计数的板块卡片 + PN 间章 A / 两版企划案 / 作者闲谈直达区。
- `src/pages/wiki/index.astro` 与 `src/pages/wiki/[section]/index.astro`：嵌入 `<WikiFilterDirectory client:load ... />`，完整承载 401 篇词条多维交叉检索。
- `src/pages/404.astro`：简洁友好的 404 引导页（含快速回首页与打开搜索入口）。

- [ ] **Step 4: 运行测试与 `astro build` 验证门户与板块页编译通过**

Run:
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/wiki-filter.test.ts`
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" exec astro build`
Expected: 单元测试 PASS；`dist/index.html`、`dist/404.html`、`dist/wiki/index.html` 及五大板块 `index.html` 全部成功生成。

- [ ] **Step 5: 提交原子 Commit**

提交公共壳层、门户首页、五大板块多维筛选大厅与 404 页面。

---

### Task 7: 百科词条三栏详情页、悬停预览卡与页底反向链接

**Files:**
- Create: `src/layouts/WikiLayout.astro`
- Create: `src/pages/wiki/[...slug].astro`
- Create: `src/components/HoverPreviewPopover.vue`
- Test: `tests/hover-preview.test.ts`

**Interfaces:**
- Consumes: Task 4 `getWikiGraph()`（`articlesBySlug`, `backlinksBySlug`, `navboxGroups`）、Task 5 渲染输出（含 `data-wiki-slug`、`.wiki-infobox`、`.wiki-hatnote`、`.wiki-navbox`）、Task 6 `BaseLayout.astro`
- Produces:
  - 401 个静态词条页面（覆盖四级嵌套路径 `stories/<企划>/<卷目>/<词条>/`）
  - `HoverPreviewPopover.vue` Props：`{ containerSelector?: string; previewEndpoint?: string }`（默认 `#wiki-article-body` 与 `/data/wiki-previews.json`）

- [ ] **Step 1: 编写失败的悬停预览组件单元测试 `tests/hover-preview.test.ts`**

用 `@vue/test-utils` + `happy-dom` + `vi.useFakeTimers()` 测试 `HoverPreviewPopover.vue`：
1. 鼠标 `pointerenter`（`pointerType: 'mouse'`）停留 `< 260ms` 移出不触发 `fetch` 也不弹出卡片；
2. 停留 `>= 260ms` 首次懒拉取 `/data/wiki-previews.json`，展示对应词条标题、企划标签、Lead 摘要及小作品标识；第二次悬停复用内存缓存不再重复 `fetch`；
3. 触屏 `pointerType: 'touch'` 直接忽略不弹出（Review Focus 移动端体验保护）。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/hover-preview.test.ts`
Expected: FAIL。

- [ ] **Step 3: 实现 `WikiLayout.astro`、`src/pages/wiki/[...slug].astro` 与 `HoverPreviewPopover.vue`**

- `src/pages/wiki/[...slug].astro`：`getStaticPaths()` 从 `getCollection('wiki')` 过滤掉 `type === 'redirect'` 与 `type === 'index'`，仅生成 401 篇正史词条路由，并将多级面包屑、同 `navbox` 成员（若 `navbox` 为空则自动降级为同板块同企划成员，覆盖 `西大井校园数字系统.md`）、`backlinks`（按五大板块分组）、`aliases` 与 `headings` 传入 `WikiLayout.astro`。
- `WikiLayout.astro` 严格落实 Spec §6.2 断点防碰撞策略（`>=1280px` 三栏、`1024px–1279px` 收起右侧 TOC 为顶部折叠目录让位给右浮 Infobox、`<1024px` 左侧抽屉 + 全宽 Infobox）：
  - 顶栏渲染多级面包屑、`<h1>`、类型与企划彩色徽章、重定向来源条（内联小脚本读取 `?from=` 显示 `重定向自 XXX` 后用 `history.replaceState` 清理 query）、`status: stub` 小作品横幅；
  - 写入 Pagefind 元属性：`data-pagefind-body`、`data-pagefind-filter="type:..."`、多个 `data-pagefind-filter="project:..."` 与 `<div class="sr-only" data-pagefind-weight="8">别名：...</div>`；
  - 页底渲染按板块分组的 Backlinks 区块（单分组超 12 条使用 `<details>` 折叠其余条目）；
  - 挂载 `<HoverPreviewPopover client:idle />`。

- [ ] **Step 4: 运行测试与全量 401 词条构建验证**

Run:
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/hover-preview.test.ts`
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" exec astro build`
Expected: 单测 PASS；401 篇百科详情页（含 `04-情节故事` 四级深度路径）全部零报错构建完成。

- [ ] **Step 5: 提交原子 Commit**

提交三栏百科布局、全量词条路由与悬停预览组件。

---

### Task 8: 轻小说沉浸阅读器、企划随笔布局与 Pagefind 中文搜索弹窗

**Files:**
- Create: `src/components/NovelReaderControls.vue`
- Create: `src/components/SearchModal.vue`
- Modify: `src/layouts/BaseLayout.astro`（挂载 `<SearchModal client:idle />`）
- Create: `src/layouts/NovelLayout.astro`
- Create: `src/layouts/MetaLayout.astro`
- Create: `src/pages/works/index.astro`
- Create: `src/pages/works/project-nova/interlogue-a/index.astro`
- Create: `src/pages/works/project-nova/interlogue-a/[slug].astro`
- Create: `src/pages/meta/index.astro`
- Create: `src/pages/meta/[slug].astro`
- Test: `tests/novel-reader.test.ts`

**Interfaces:**
- Consumes: `works` 集合（6 篇按 `order: 1..6` 排序）、`meta` 集合（3 篇按 `order: 1..3` 排序）、Task 6 `BaseLayout.astro`（`open-search` 自定义事件）、Pagefind 浏览器端 API (`/pagefind/pagefind.js`)
- Produces:
  - 完整 `/works/` 与 `/meta/` 阅读链路
  - 全站 `⌘K` / `Ctrl+K` / `/` 中文搜索与 Facet 过滤弹窗

- [ ] **Step 1: 编写失败的阅读器控制栏单元测试 `tests/novel-reader.test.ts`**

测试 `NovelReaderControls.vue`：
1. 切换字号（`sm`/`md`/`lg`）、字体（`sans`/`serif`）、纸色（`light`/`sepia`/`dark`）、首行缩进开关，正确同步至容器 `data-reader-*` 属性并持久化至 `localStorage`；
2. 重新挂载组件能从 `localStorage` 恢复先前偏好。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/novel-reader.test.ts`
Expected: FAIL。

- [ ] **Step 3: 实现阅读器布局、元文档布局、路由页与 `SearchModal.vue`**

- `NovelLayout.astro` + `/works/**`：居中 `680px` 轻小说阅读区、顶部精简进度与 `<NovelReaderControls client:load />`、底部严格按 `order: 1..6`（`interlogue-1 → 2 → 众议院虚拟答辩 → 3 → 4 → 5`）渲染上一话/目录/下一话。
- `MetaLayout.astro` + `/meta/**`：居中 `760px` 正文 + 右侧吸顶大纲 TOC（方便浏览 100KB+ 企划长文）；对 `archived: true` 的初版企划案在标题下方渲染历史归档提示条；同时将 `meta` 正文也经过 `remarkWikiLinks` 确保 19 条反向指向 `00-wiki` 的相对链全部正确可点。
- `SearchModal.vue`：监听 `⌘K`/`Ctrl+K`/`/` 与 `open-search` 事件；动态 `import('/pagefind/pagefind.js')`（dev 模式若尚未构建索引则友好提示“请先运行 `pnpm run build` 或使用 `pnpm run preview` 体验全文检索”）；提供 `type`（人物/技术/制度设计/情节故事/企划）与 `project` Facet 筛选芯片、键盘上下键与回车直达。

- [ ] **Step 4: 运行单测并跑通 Astro + Pagefind 中文索引构建**

Run:
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test tests/novel-reader.test.ts`
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" exec astro build`
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" exec pagefind --site dist --force-language zh`
Expected: 单测 PASS；Pagefind 索引全部 410+ 页面且输出 `dist/pagefind/` 零报错。

- [ ] **Step 5: 提交原子 Commit**

提交小说沉浸阅读器、企划随笔布局与 Pagefind 中文搜索弹窗。

---

### Task 9: 构建后全站硬校验脚本、文档收尾与端到端视觉验收

**Files:**
- Create: `scripts/verify-site-build.mjs`
- Modify: `package.json`（串联 `build`: `astro build && pagefind --site dist --force-language zh && node scripts/verify-site-build.mjs`）
- Modify: `README.md`（更新双仓架构、CC BY-NC-SA 4.0 / MIT 协议与本地开发/构建说明）

**Interfaces:**
- Consumes: `dist/**/*.html`、`functions/redirects.generated.json`、`dist/data/wiki-previews.json`
- Produces: 确定性构建门禁退出码 `0`（失败详报具体断链/缺失锚点/超限文件数并 `exit 1`）

- [ ] **Step 1: 实现 `scripts/verify-site-build.mjs` 并接入 `package.json` `build` 脚本**

脚本硬校验全部 6 项指标：
1. 页面完整性：401 篇百科正文 + 6 篇间章 + 3 篇元文档 + 首页 + 百科总厅 + 5 大板块 + 作品目录 + 元文档目录 + `404.html` 全部存在；
2. 全站内部链接闭环：扫描 `dist/**/*.html` 所有站内 `<a href>`（排除外链与 `mailto:`），`0` 断链、且带 `#锚点` 的站内链接其 `id` 真实存在于目标 HTML；
3. 重定向闭环：校验 `functions/redirects.generated.json` 全部 **616/616** 条目标页面 HTML 存在；
4. 锚点 100% 匹配：校验全部 **274/274** 条带 `#锚点` 重定向的 `id` 真实存在于目标 HTML DOM 中（对应 Review Focus #3）；
5. 隐私与路径零泄漏：断言 `dist/` 中无 `.agents`、`90-archive`、`30-ref` 链接或路径泄漏；
6. ESA Pages 配额红线：统计 `dist/` 总文件数并断言 `< 1,500`（打印精确总数）。

- [ ] **Step 2: 运行全量单元测试与完整生产构建门禁**

Run:
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" test`
`pnpm --dir "c:\Users\ConstasJ\Documents\Websites\novel-site" run build`
Expected: 全部 7 个 Vitest 测试套件全绿；`astro build` + `pagefind` + `verify-site-build.mjs` 退出码 `0`，实测 `dist/` 总文件数显著 `< 1,500`、`0` 断链、`616/616` 重定向与 `274/274` 锚点全通过。

- [ ] **Step 3: 更新 `novel-site/README.md` 并执行浏览器视觉与交互实测验收**

更新 `README.md` 说明新站点定位、双仓发布架构与本地构建方式。随后启动 `pnpm run preview` 并用浏览器实测验证：
- 桌面端（`1440px` / `1024px`）与移动端（`390px`）亮/暗双主题；
- 首页门户、核心词条（`/wiki/characters/渡边典孝/` 检查右浮 Infobox、帽注、折叠 Navbox、页底 Backlinks、悬停预览卡）、含公式词条（`/wiki/tech/Project-SEKAITREE/魔导动力学/` 检查 KaTeX 渲染）、小作品词条（检查 Stub 横幅）、孤例无 `navbox` 词条（`/wiki/tech/西大井宇宙/西大井校园数字系统/`）；
- 五大板块筛选大厅多维交叉筛选；
- Pagefind 中文搜索框搜 `EH-0001`、`堀江由贵`、`麦克斯韦` 命中准确；
- 间章阅读器字号/字体/暖纸背景/上下话切换与自定义 404 页面。

- [ ] **Step 4: 提交收尾原子 Commit 并准备分支交付汇报**

在 `novel-site` 分支提交 `verify-site-build.mjs`、`package.json` 与 `README.md`；向用户汇报两仓实测数据与验证结果，等待用户确认后再决定合入 `master` 及执行 `git push`（推上阿里云 ESA Pages 后再按 Spec §7.1 执行线上三端点首验）。
