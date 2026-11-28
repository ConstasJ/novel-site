# Project-SEKAITREE 创作宇宙双仓托管与 Astro 5 百科阅读站重构设计方案

- **日期**：2026-11-28
- **涉及仓库**：
  - 源仓（私有）：`c:\Users\ConstasJ\Documents\创作`（以下简称 `创作`）
  - 站点发布仓（公开）：`c:\Users\ConstasJ\Documents\Websites\novel-site`（以下简称 `novel-site`，生产部署分支 `master`，线上域名 `https://novels.constasj.vip`）
- **线上托管环境（实测）**：阿里云 ESA Pages 项目 `novel-site`（所属站点 `constasj.vip`，套餐 `entranceplan` + `er_freemode` 免费入门版，全球含中国内地覆盖）
- **状态**：待审阅（Draft for Approval）

---

## 1. 背景、目标与边界

### 1.1 问题背景与核心意图

`创作` 仓库已完成 `reorg-v4` 五维原子化百科重构，沉淀出高度结构化的 `00-wiki/` 正史知识库（**401 篇**正文词条 + **616 篇**方式 A `#REDIRECT` 重定向存根 + **6 个**目录索引），同时包含尚未公开的小说草稿（`10-works/`）、创作者随笔与企划原典（`20-meta/`），以及严禁对读者公开的 AI 防勘误记忆层（`.agents/memories/canon-guard/`）、外部参考原料（`30-ref/`）和早期废案归档（`90-archive/`）。

旧版 `novel-site` 基于 VitePress `1.6.3` 默认技术文档主题搭建，面向线性文档与少量草稿设计，直接承接大规模网状百科存在结构性短板：

1. **受众隔离缺失**：无法直接公开 `创作` 仓库，需要一条自动化、可审计的“白名单单向发布”管道。
2. **百科体验不足**：616 篇重定向存根会退化为大量死板提示页并污染搜索；纯扁平 144 人物与 45 个 `navbox` 主题组难以靠手写侧边栏组织；缺失维基式右浮 Infobox、折叠 Navbox、帽注分化、小作品标识、链入反链与悬停词条预览。
3. **托管配额约束**：站点通过中国内地 ICP 备案域名部署在 **阿里云 ESA Pages**，静态文件数配额敏感（基础档约 2,000 文件），需要极精简的静态产物并将 616 篇重定向移交边缘函数。
4. **双栖排版冲突**：百科查阅需要高信息密度与网状导航，而小说正文（如 `Project-NOVA` 间章 A）需要沉浸式居中护眼阅读体验。

### 1.2 核心目标（v1 交付范围）

1. **双仓受众隔离与单向发布闭环（方案 A）**：
   - 将 `创作` 确立为唯一的私有真相源（Private Repo），先收编目前仅存于旧 `novel-site` 的旧版企划案 `proposal-old.md` 与 `watanabe` 分支独有的序章大纲 `watanabe-kun/outline/prologue.md`（后者归入私有，不公开导出），并配置正史自动化门禁 CI；
   - 通过声明式 `publish.yaml` 与确定性 Python 导出脚本，将白名单公开内容单向导出至公开仓 `novel-site`（最终合入生产部署分支 `master`，延续 CC BY-NC-SA 4.0 与 GitHub Discussions 定位）。
2. **Astro 5 自研双栖静态站（百科门户为主 + 轻小说阅读器）**：
   - 视觉气质定为**冷静克制的现代维基 / 资料库风**（浅底 + 炭灰暗色双主题，青空蓝主色调，克制的企划淡色徽章）；
   - 以“Project-SEKAITREE 宇宙门户与百科大厅”为首页，提供五大板块交互式多维筛选大厅；
   - 独立提供三套互不干扰的布局：`PortalLayout`（门户与筛选大厅）、`WikiLayout`（三栏自适应百科布局）、`NovelLayout` / `MetaLayout`（轻小说沉浸阅读器与长篇企划/随笔阅读布局）。
3. **零侵入 `00-wiki` 原生 Markdown 的自动百科化增强**：
   - 不在 `00-wiki/` 正文插入任何 Vue/Astro 组件标签；
   - 通过构建期 Remark/Rehype 管线自动识别并增强：右浮 Infobox、顶栏元数据与 Stub 小作品横幅、Wikipedia 帽注分化、文末折叠 Navbox、KaTeX 服务端静态数学公式、站内链接解析。
4. **v1 进阶网状交互与中文检索**：
   - **站内百科链接悬停预览卡（Hover Popover）**：悬停百科内链按需弹出 Lead 首段摘要；
   - **页底反向链接（Backlinks）**：构建期静态计算全站引用图，词条底部按板块列出链入词条；
   - **Pagefind 中文全文检索**：支持按板块与企划过滤，并将 616 个重定向别名并入目标词条权重。
5. **阿里云 ESA Pages 免费版深度适配**：
   - 提供 `esa.jsonc`（匹配既有项目名 `novel-site`，采用**静态优先 + 省略 `notFoundStrategy`、不开 `edgeFunctionFirst`** 策略）与边缘函数 `functions/index.js`；
   - 日常访问 401 篇正文、首页、间章与静态资源直走 CDN（**0 边缘函数额度消耗**），仅访问未命中的 **616 篇 `#REDIRECT`**（含 **274 篇**带中文 `#锚点` 重定向）或真实 404 时才触发边缘函数，分别返回原生 HTTP `302`（带 `?from=` 与 `#锚点`）或兜底返回 `/404.html`（状态码 `404`）；
   - 静态产物文件总数控制在约 550–700 个，远低于 ESA Pages 基础文件数上限。

### 1.3 明确非目标（Non-Goals）

- **不公开白名单外内容**：`.agents/`、`30-ref/`、`90-archive/`、`todos/`、`10-works/` 中其余草稿/大纲及 `20-meta/` 中其余评论随笔、`PSTF` 备考暂不导出。
- **不兼容旧版 VitePress 路由**：`/watanabe-kun/*`、`/shumono/*` 及未提交的旧版 `shumono/setting.md` 直接删除淘汰，不维护旧链跳转。
- **不做小说正文自动扫描挂百科词条**：v1 不自动在小说正文做专有名词正则高亮，避免误匹配破坏阅读沉浸感。
- **不引入后端数据库、动态评论或登录系统**：保持 100% 静态资源 + 无状态边缘函数架构，社区讨论延续 GitHub Discussions。
- **不做全库力导向关系图谱**：v1 不做 400 节点图谱可视化（留作后续迭代按需评估）。

### 1.4 反目标（Anti-Goals）

- 绝不为了前端呈现去污染 `00-wiki/` 的纯原生 Markdown 语法（必须保留在 GitHub、VS Code 与现有 Python 门禁脚本中的 100% 兼容性）。
- 绝不将 616 个重定向存根编译为 616 个独立静态 HTML 页面（避免污染搜索和撞击 ESA Pages 文件配额）。
- 绝不在未通过 `verify_wiki.py` 门禁检查的情况下执行公开内容导出。
- 绝不擅自对任一仓库执行 `git push`（仅本地提交与验证，推送由用户授权或执行）。

---

## 2. 架构选型与权衡（Approaches Considered）

### 2.1 托管分层方案选型

考虑过三种托管模式：
1. **单公开仓**：直接公开 `创作` 仓库。**淘汰**——直接违背受众隔离原则，暴露内部防勘误记忆、废案与第三方参考资料。
2. **双仓 + 方案 B（公开仓仅放前端代码，CI 拉取私仓构建）**：公开仓极轻、不暴露原始 Markdown。但与作者延续 CC BY-NC-SA 4.0 公开阅读与参考的创作开放精神略有距离，且本地脱离私仓凭证无法独立调试内容。
3. **双仓 + 方案 A（私仓 `创作` + 白名单单向导出至公开仓 `novel-site`）【已选定】**：
   - `创作` 保持 Private 托管并跑正史 CI 门禁；
   - 白名单导出脚本作为物理气隙，单向同步干净的公开 Markdown 子集到 `novel-site`；
   - 既保障私密与废案零泄漏、拥有明确“发布闸门”，又延续了公开仓的开源阅读定位，且让阿里云 ESA Pages 可以直接绑定公开仓 `ConstasJ/novel-site` 自动构建，无需配置跨私有仓鉴权密钥。

### 2.2 前端框架路线选型

考虑过三条路线：
1. **MediaWiki / Wiki.js 等数据库型 Wiki**：原生百科能力强，但会彻底割裂本地 Git 版本管理、AI Agent 协作与 Python 自动化门禁脚本，且在内地备案环境下额外引入服务器运维与动态内容合规负担。**淘汰**。
2. **深度魔改现有 VitePress（`1.6` / `2`）**：复用现有项目起步最快，Vue 生态无缝。但 DefaultTheme 围绕线性三栏技术文档设计，要同时做到维基宽栏右浮 Infobox、多维筛选大厅与无干扰轻小说阅读器需大量覆盖默认样式；且每篇 Markdown 会编译为 Vue SFC 并产出 `.html` + `.js` 双文件（文件数翻倍，还存在正文 `{{ }}`/尖括号撞 Vue 模板编译器的隐患）。**未选**。
3. **Astro 5 自研静态站 + Vue 3 交互岛屿 + Pagefind + ESA 边缘函数【已选定】**：
   - **多布局零包袱**：自由构建 `PortalLayout` / `WikiLayout` / `NovelLayout` 三套互不打架的布局；
   - **Content Layer 强类型图谱**：原生 Zod Schema 完美映射 `00-wiki` 既有的 5 个受控 Frontmatter 字段，在纯 TypeScript 构建期统一生成反向链接、悬停摘要、Navbox 索引与 616 重定向映射；
   - **ESA Pages 极度友好**：纯 `.md` 直出单 `.html`（无每页多余 JS chunk），静态文件数比 VitePress 减少约一半，且零 Vue 模板编译冲突；
   - **延续 Vue 技能栈**：通过 `@astrojs/vue` 仅在多维筛选、搜索弹窗、悬停预览卡、小说阅读控制栏 4 处挂载轻量 Vue 3 交互岛屿。

---

## 3. 双仓边界与单向发布管线设计

### 3.1 前置归档：确立 `创作` 为唯一真相源

核查确认旧站存在两份 `创作` 仓库尚未归档的独有文件：旧版企划案 `novel-site/watanabe-kun/proposal-old.md`（167 KB）与 `watanabe` 分支提交 `89d160e` 中的 `novel-site/watanabe-kun/outline/prologue.md`（《剧情大纲·序章》）；而 `10-works/Project-NOVA/间章A/` 的 `interlogue-2/3/5.md` 才是修正过正史地名（`西大井` 替代旧 `西井町`）的最新版本。

施工前第一步：
- 将 `novel-site/watanabe-kun/proposal-old.md` 收编至 `创作/20-meta/企划原典/渡边君的青空-初版企划案.md`，补充简洁的历史存真按语并更新 `20-meta/README.md`（列入白名单公开）；
- 将 `novel-site/watanabe-kun/outline/prologue.md` 收编至 `创作/10-works/渡边君的青空/剧情设计/序章大纲-prologue.md`（**保持私有，不列入白名单导出**）；
- 对 `novel-site` 先执行 `git fetch origin` 对齐远端生产分支 `master`（含 2026-09-15 提交 `422f61c`：`build: 升级依赖版本`），后续新站以 `master` 为最终交付分支；
- 从此一切文本修订仅在 `创作` 仓进行，`novel-site/src/content/` 严格视为**只读导出目标目录**（禁止手动直接改站点里的导出正文）。

### 3.2 私仓（`创作`）托管与 CI 门禁

- 保持 [.gitignore](file:///c:/Users/ConstasJ/Documents/创作/.gitignore) 排除 `90-archive/_raw-corpus/`（~254 MB，另由用户云盘/NAS 异地冷备）；Git 实际追踪体量仅约 6.6 MB（压缩 pack ~23 MB）。
- 在 `创作` 仓新增 `.github/workflows/canon-check.yml`，在 `push` / `pull_request` 时自动运行：
  1. `python .agents/scripts/verify_wiki.py`
  2. `python .agents/scripts/sync_wiki_index.py --check`
  3. `python .agents/scripts/sync_navbox.py --check`
  4. `npx markdownlint-cli2`

### 3.3 白名单配置文件与导出脚本

在 `创作` 仓新增两份文件：
- 配置清单：`.agents/publish/publish.yaml`
- 导出工具：`.agents/scripts/export_public_site.py`

#### 首批白名单映射规则（`publish.yaml`）

| 源路径（`创作` 仓） | 目标路径（`novel-site/src/content/`） | 导出元数据与处理规则 |
| --- | --- | --- |
| `00-wiki/**/*.md` | `wiki/**/*.md` | 完整同步全部 1,023 篇（401 正史 + 616 重定向 + 6 索引），保留原始目录结构与 Frontmatter，仅针对唯一越出 `00-wiki` 的相对链执行路径重写 |
| `10-works/Project-NOVA/间章A/interlogue-1.md` ~ `interlogue-5.md`、`shugiin-consult-virt.md` | `works/project-nova/interlogue-a/<slug>.md` | 注入标准化 Frontmatter（`title`、`series: "Project-NOVA"`、`arc: "间章 A"`、`order`、`subtitle`），原正文零改动 |
| `20-meta/企划原典/渡边君的青空-原初企划案.md` | `meta/watanabe-proposal.md` | 注入 `title: "《渡边君的青空》作品企划"`、`category: "企划原典"`、`order: 1` |
| `20-meta/企划原典/渡边君的青空-初版企划案.md` | `meta/watanabe-proposal-old.md` | 注入 `title: "《渡边君的青空》作品企划（初版归档）"`、`category: "企划原典"`、`order: 2`、`archived: true` |
| `20-meta/author-talk.md` | `meta/author-talk.md` | 注入 `title: "作者闲谈：想说的话"`、`category: "作者随笔"`、`order: 3` |

> **说明**：导出脚本同时在 `novel-site/src/content/` 生成一份轻量的 `_export-manifest.json`（记录导出时间、源仓短 Commit SHA、各区导出文件计数），便于审计溯源。

#### 导出脚本强制安全闸门

`python .agents/scripts/export_public_site.py --target "c:\Users\ConstasJ\Documents\Websites\novel-site"` 必须满足：
1. **前置门禁硬阻断**：导出前自动调用 `verify_wiki.py`、`sync_wiki_index.py --check`、`sync_navbox.py --check`，任一失败立即中止（提供 `--skip-check` 仅限紧急本地调试）。
2. **目录级隔离清洗**：仅清空并重写 `novel-site/src/content/{wiki,works,meta}`，绝不触碰站点前端代码与配置文件。
3. **双向跨层链接定向映射**：
   - 将 `00-wiki/00-企划/西大井宇宙.md` 中越界指向元文档的相对链 `../../20-meta/企划原典/渡边君的青空-原初企划案.md` 自动重写为站内规范路径 `/meta/watanabe-proposal/`；
   - 将 `20-meta/企划原典/渡边君的青空-原初企划案.md` 与 `20-meta/author-talk.md` 中 **19 条反向指向 `../../00-wiki/...` 的相对链**一并交由统一路径解析器重写为规范 `/wiki/...` 路由（指向未公开 `20-meta`/`30-ref`/`90-archive` 文档的链接若存在则拦截报错或降级为纯文本，确保导出后公开子集 0 死链）。
4. **隐私泄漏二次复检**：导出完成后扫描目标目录，确保 `0` 个 `.agents` / `90-archive` / `30-ref` 文件混入、`0` 处越界相对链接残留。
5. **间章阅读顺序定义（Builder 裁定记录）**：`interlogue-1` (1) → `interlogue-2` (2) → `shugiin-consult-virt` (3，延续旧站《众议院虚拟答辩》排在间章 2 与 3 之间的阅读顺序) → `interlogue-3` (4) → `interlogue-4` (5) → `interlogue-5` (6)。

---

## 4. 路由规范、特殊文件名与 616 篇重定向闭环

### 4.1 站内规范 URL 体系

全站采用带尾斜杠的规范静态路径（Astro `trailingSlash: 'always'` + `build.format: 'directory'`），与阿里云 ESA Pages 的静态目录匹配行为 100% 对齐，避免无尾斜杠导致的额外二次跳转：

| 内容类别 | 源文件路径示例 | 站内规范 URL |
| --- | --- | --- |
| 首页门户 | — | `/` |
| 百科总览大厅 | `00-wiki/README.md` | `/wiki/` |
| 五大板块大厅 | `00-wiki/00-企划/README.md` 等 | `/wiki/projects/` · `/wiki/characters/` · `/wiki/tech/` · `/wiki/institutions/` · `/wiki/stories/` |
| 一级板块词条（企划/人物） | `00-wiki/01-人物/渡边典孝.md` | `/wiki/characters/渡边典孝/` |
| 多级子目录词条（技术/制度/情节，含 04-情节故事三级嵌套） | `00-wiki/02-技术/Project-SEKAITREE/魔导动力学.md` 或 `00-wiki/04-情节故事/<企划>/<卷目>/<词条>.md` | `/wiki/tech/Project-SEKAITREE/魔导动力学/` · `/wiki/stories/<企划>/<卷目>/<词条>/` |
| 作品阅读目录与间章 | `works/project-nova/interlogue-a/interlogue-1.md` | `/works/` · `/works/project-nova/interlogue-a/` · `/works/project-nova/interlogue-a/interlogue-1/` |
| 企划与作者闲谈 | `meta/watanabe-proposal.md` 等 | `/meta/` · `/meta/watanabe-proposal/` · `/meta/watanabe-proposal-old/` · `/meta/author-talk/` |
| 自定义 404 页 | — | `/404.html`（由边缘函数对未命中路径兜底返回并保持 `404` 状态码） |

板块目录英文段映射表（固定常量），Astro 详情页采用任意深度捕获路由 `src/pages/wiki/[...slug].astro` 与动态多级面包屑，完整兼容 `04-情节故事/` 下 21 篇四级深度词条与 8 条指向四级目录的重定向：
- `00-企划` → `projects`
- `01-人物` → `characters`
- `02-技术` → `tech`
- `03-制度设计` → `institutions`
- `04-情节故事` → `stories`

### 4.2 59 个含特殊字符/空格文件名的路径安全策略

`00-wiki/` 中有 59 个文件名包含空格（如 `W&F Entertainment.md`、`AI Universal Runtime.md`）、`&`（`千年研讨会与C&C成员.md`）、全角引号（`“天网”`）或间隔号（`亚雷斯塔·克劳利.md`）。为彻底消除 Windows/Linux 文件系统与 CDN 边缘节点对 URL 编码空格/`&` 的解析歧义：

- **统一路径规范器（`src/lib/wiki-paths.ts`）**：
  - 所有百科词条路由末段保留中文与字母数字，空格统一规范化为连字符 `-`（如 `W&F Entertainment` → `W&F-Entertainment`，`AI Universal Runtime` → `AI-Universal-Runtime`），`&`、全角引号等在需要时经统一 slug 函数转为安全 URL 字符（且**检测全库 1,023 个路径无碰撞**）；
  - 同时将**未转换的原始文件名路径**（含原始空格/`%20`、以及原数字板块名 `/wiki/01-人物/...`）一并登记为别名映射（或在边缘函数按相同归一化逻辑处理），确保手工拼写或外部引用都能正确落位；
  - 站内所有 `<a href>` 均由构建期 `remark-wiki-links` 通过同一 `resolveWikiHref()` 生成，保证 100% 匹配构建产物目录名。

### 4.3 616 篇 `#REDIRECT` 与 274 篇 `#锚点` 边缘重定向闭环

1. **构建期剥离与索引产出**：
   - `wiki` 静态页面路由 `getStaticPaths()` **显式过滤掉 `type === 'redirect'` 与 `type === 'index'`**，仅为 **401 篇正史词条**生成详情页 HTML；
   - 构建集成（Astro Integration `wiki-artifacts-plugin`）在构建期解析全部 616 篇 `type: redirect`，计算每条重定向的：
     - `sourcePath`（规范路由，如 `/wiki/projects/EH-0001`）
     - `targetPath`（Canonical 目标页 URL，如 `/wiki/projects/西大井宇宙/`）
     - `anchor`（目标标题经过 `github-slugger` 规范化后的锚点，共 274 条带锚点）
     - `fromTitle`（重定向存根标题，如 `EH-0001`、`一之濑明日奈`）
   - 输出至 `functions/redirects.generated.json`（预计 35–55 KB，远低于 ESA 边缘函数 4 MB 上限）。
2. **状态码选择 `302 Found`（重要设计裁定）**：
   - 根据 `AGENTS.md`，方式 A `#REDIRECT` 存根未来可随时原地扩写升级为正式独立词条。因此边缘重定向采用 **`302 Found`** 而非 `301 Permanent`，避免访客浏览器永久缓存跳转导致日后存根转正时无法直接打开新词条。
3. **边缘函数执行逻辑（`functions/index.js`，免费版静态优先模式）**：
   - `esa.jsonc` **省略 `assets.notFoundStrategy` 且不启用 `edgeFunctionFirst`**——所有命中静态文件的正常页面、搜索分片与样式/脚本请求均由 ESA 静态 CDN 直接响应（**0 边缘函数额度消耗**）；仅当请求未命中静态资产时，ESA 才将其交由 `functions/index.js` 处理；
   - 函数接收未命中请求 → 解析 `new URL(request.url)` → 对 `pathname` 执行 `decodeURIComponent`、去尾斜杠归一化（同时兼容旧中文板块段 `/wiki/00-企划/...` 到 `/wiki/projects/...` 及任意多层子目录路径）；
   - 查 `redirects.generated.json` 命中后返回 `302 Found`，`Location` 为：
     `${encodeURI(targetPath)}?from=${encodeURIComponent(fromTitle)}${anchor ? '#' + encodeURIComponent(anchor) : ''}`；
   - 未命中重定向表时，通过 ESA 官方静态资产绑定 **`env.Assets.fetch(new Request(new URL('/404.html', url.origin)))`** 读取自定义 404 页面正文，并显式包装为 `new Response(res.body, { status: 404, headers: ... })` 返回标准 `404 Not Found` 状态码；
   - Astro 本地 `dev` 模式挂接自定义 Vite middleware 复用同一核心查表函数，保证本地开发与 ESA 线上行为完全一致。
4. **站内正文引用重定向存根的零跳转优化**：
   - 当正文 Markdown 链接指向某个 `#REDIRECT` 存根时，构建期 `remark-wiki-links` 直接将其 `href` 解析为最终目标页（带 `#锚点`），并附带目标页的 `data-wiki-slug`，让用户站内点击零额外 RTT 往返、悬停预览卡也能直接显示目标正主摘要；而直接访问别名 URL 或站外分享短链时，由边缘函数完成 302 跳转并展示 `（重定向自 XXX）` 横幅。
5. **锚点 100% 一致性保证**：
   - Astro Markdown 启用标准 `rehype-slug`（底层 `github-slugger`），与 `verify_wiki.py` 中的 `github_slug()` 规则一致；
   - 构建末尾自动执行 `scripts/verify-site-build.mjs`，解析生成的静态 HTML DOM，硬性校验 **274/274** 带锚点重定向的 `id` 全部真实存在于目标 HTML 中，否则构建失败（exit 1）。

---

## 5. 零侵入 Markdown 增强管线与知识图谱

### 5.1 Remark / Rehype 插件链（执行顺序）

针对 `00-wiki/` 正文，Astro Markdown 配置依次运行：

1. **`remark-math`**：解析行内 `$...$` 与块级 `$$...$$` 数学公式。
2. **`remark-wiki-links`（自研）**：
   - 解析相对 `.md` 链接（含 URL 编码与 `#锚点`），映射为站内规范路由；
   - 标记内部百科链接 `data-wiki-slug="<canonical-slug>"`（供悬停预览使用）；
   - 将正文内的重定向链接直连到最终目标词条（保留 `#锚点`）；
   - 外部链接（`http://` / `https://`）自动附加 `target="_blank" rel="noopener noreferrer"` 及 `class="ext-link"`。
3. **`rehype-slug`** + **`rehype-autolink-headings`**：为标题生成 GitHub 兼容中文 `id` 与低调锚点链接符号 `#`。
4. **`rehype-katex`**：构建期静态渲染 KaTeX HTML（客户端零 JS 开销），全站仅在含数学公式的页面按需引入 KaTeX CSS（或轻量全局引入）。
5. **`rehype-wiki-infobox`（自研）**：
   - 扫描首个 `<h2>` 之前（Lead 首段之后）的双列表格（列数 = 2，表头为 `项目`/`内容` 或无跨列键值表，覆盖约 367 篇词条）；
   - 将其包裹为 `<aside class="wiki-infobox" data-pagefind-ignore="all">`（避免 Infobox 标签词污染正文摘要片段，同时保留正文可读；若需搜索 Infobox 内的日文名/笔名则不设 `ignore`，此处**裁定保留可搜索**，仅调整排版）；
   - 对正文其余数据表格统一包裹 `<div class="wiki-table-wrap">` 支持移动端横向滚动。
6. **`rehype-wiki-hatnote`（自研）**：
   - 识别首文本节点以 `主条目：` 或 `参见：` 开头的 `<blockquote>`（覆盖约 382 篇词条），转换为 `<div class="wiki-hatnote" role="note">`；
   - 常规人物台词或文献引述（如 `渡边典孝.md` 中的 Live MC 告白）保持标准 `<blockquote>`。
7. **`rehype-wiki-navbox`（自研）**：
   - 识别文末标题为 `### Navbox · <主题名>`（兼容 `##`/`####`）及紧随其后的无序列表块（及前导 `<hr>`）；
   - 将其结构化重构为折叠式百科导航框 `<details class="wiki-navbox" open data-pagefind-ignore="all">`（`<summary>` 展示主题名 + 展开/收起指示，内部按行渲染为“左侧加粗分类格 + 右侧词条芯片列”的紧凑维基表格，当前页加粗高亮）；
   - 加 `data-pagefind-ignore="all"` 是关键防噪措施——避免搜索某个人物名时，把同 `navbox` 下其余 17 篇顺带列在底部的无关词条全搜出来！

### 5.2 构建期知识图谱模块（`src/lib/wiki-graph.ts`）

在构建期（内存缓存单例）一次性遍历 `wiki` 集合，产出全站结构化图谱数据：

- **词条索引（401 篇）**：`slug`、`title`、`section`（五大板块）、`subProject`（子目录企划，如有）、`type`、`projects[]`、`navbox`、`isStub`、`lead`（首段 120–160 字纯文本摘要）、`aliases[]`（指向本页的全部重定向存根名）、`url`。
- **反向链接图（Backlinks）**：
  - 扫描每篇正史词条的正文区域（**明确剔除文末 `### Navbox · ...` 区块，防止同组 Navbox 产生全连接噪音**）；
  - 提取所有指向其他正史词条（含经由重定向解析后的目标）的引用，构建 `targetSlug → SourceEntry[]` 映射；
  - 渲染时排除自链、去重并按五大板块（企划 / 人物 / 技术 / 制度设计 / 情节故事）分组展示；单分组超过 12 条默认折叠展示“展开其余 N 条”。
- **Navbox 同组列表（45 组）**：聚合同一 `navbox` 下的所有词条（按标题/既定顺序排序）；针对唯一无 `navbox` 的词条（`西大井校园数字系统.md`），上下文侧边栏自动降级展示“同板块 · 同企划”词条列表，确保零报错与无空白。
- **静态 JSON 产出（供客户端按需懒加载）**：
  - `public/data/wiki-previews.json`（由构建钩子生成至 `dist/data/wiki-previews.json`）：仅含 401 篇词条的 `{ [slug]: { t: title, s: section, p: projects, l: lead, st?: 1 } }`，未压缩约 85–100 KB，ESA Brotli 压缩后 **< 25 KB**。

---

## 6. 视觉系统、三套布局与 Vue 3 交互岛屿

### 6.1 视觉系统（冷静克制的现代维基 / 资料库风）

基于 **Tailwind CSS v4** + 语义化 CSS Variables，并在 `<head>` 注入极简防闪烁主题初始化内联脚本（读取 `localStorage` 与 `prefers-color-scheme`）：

- **色彩基调**：
  - **亮色**：画布 `#FFFFFF` · 侧栏/卡片淡底 `#F8FAFC` · 细边框 `#E2E8F0` · 主文字 `#0F172A` · 次文字 `#475569` · 链接/强调色 **青空蓝 `#0284C7`**（悬停 `#0369A1`）；
  - **暗色**：炭灰画布 `#0F1419` · 辅助面 `#161D26` · 细边框 `#273240` · 主文字 `#E6EDF3` · 次文字 `#94A3B8` · 链接/强调色 **`#38BDF8`**；
  - **企划徽章色（低饱和度淡底 + 高对比细字）**：
    - `Project-SEKAITREE`：翠青（Emerald）
    - `西大井宇宙`：青空蓝（Sky）
    - `永田町物语`：靛青（Indigo）
    - `学园都市计划`：岩紫（Violet/Slate）
    - `Project-NOVA`：暖琥珀（Amber）
    - `衍生与平行分支`：中性灰（Zinc）
- **排版与密度**：
  - 百科正文：`15.5px`、行高 `1.75`、`H2` 带底部 `1px` 细分割线（现代版 Wikipedia Vector 2022 质感）；
  - 小说正文：居中 `680px` 栏宽、默认行高 `1.9`、支持切衬线宋体与暖纸护眼底色（`#F6F1E7`）。

### 6.2 三套独立页面布局

#### 1. `PortalLayout.astro`（首页门户 & 五大板块多维筛选大厅）

- **顶栏（全局统一、吸顶 `56px`）**：左侧站点标识（`Project-SEKAITREE 百科`） + 主导航（`百科` / `作品阅读` / `企划与随笔`）+ 右侧搜索快捷键按钮（`搜索 ⌘K`）与亮/暗切换按钮。
- **首页 `/` 区块顺序**：
  1. 简洁 Hero：标题 + 一句话宇宙导语 + 居中大尺寸搜索触发框（提示可搜人名、代号与别名如 `EH-0001`、`堀江由贵`）；
  2. **宇宙坐标卡片（4 张）**：`Project-SEKAITREE` / `西大井宇宙 (EH-0001)` / `永田町物语 (EH-0055)` / `学园都市计划 (HY-0001)`，点击直接进企划主词条或带对应企划筛选参数的百科大厅；
  3. **五大百科板块入口（5 张紧凑统计卡）**：展示实测词条数（含正文与小作品数），点击进入对应板块多维筛选大厅；
  4. **作品与企划直达栏**：PN 间章 A（6 话直达）、《渡边君的青空》两版企划案、作者闲谈；
  5. **统一页脚**：`京ICP备2025131681号` · `CC BY-NC-SA 4.0` · GitHub 仓库与 Discussions 链接。

#### 2. `WikiLayout.astro`（现代三栏自适应百科布局）

```text
+-----------------------------------------------------------------------------+
| [TopBar: Project-SEKAITREE 百科 | 百科 作品 企划随笔 | 搜索 ⌘K | ☾ ]         |
+------------------+----------------------------------------+-----------------+
| 左侧上下文栏      | 面包屑：百科 / 01·人物 / 渡边典孝         | 右侧吸顶目录     |
| (240px, 可折叠)   | # 渡边典孝                              | (220px, >=xl)   |
|                  | [人物] [西大井宇宙][永田町物语][学园都市] |                 |
| ▸ 五大板块快捷切换 | ℹ 重定向自 渡边P（仅带 ?from= 时显示）    | 本页目录         |
|                  | ⚠ 小作品横幅（仅 status: stub 时显示）   | - 出身与家庭     |
| ▸ 同主题圈 Navbox |                                        | - 外貌与体态     |
|   西大井核心圈    | Lead 首段描述……   +------------------+  | - 性格特征       |
|   • 渡边典孝(当前)|                   | 日文名 | 渡辺 典孝 |  | - 兴趣与爱好     |
|   • 山田瑞月      | ## 出身与家庭      | 身高   | 183 cm  |  | - 生平经历       |
|   • 中岛宽平      | 正文流自然环绕……   | 母校   | 西大井…  |  |   - 西大井宇宙   |
|   • ...          |                   +------------------+  |   - 永田町物语   |
|                  | > 主条目：... (Wikipedia 帽注样式)       | - 人际关系       |
|                  | ...                                    | - 参见           |
|                  | [▼ Navbox · 西大井核心圈 (折叠表)]       |                 |
|                  | [链入本页的词条 (Backlinks, 按板块分组)] |                 |
+------------------+----------------------------------------+-----------------+
```

- **关键响应式断点防碰撞策略**：
  - `>= 1280px`（xl）：三栏全显，中间栏宽 `max-w-[820px]`，右浮 Infobox 宽 `290px` 位于中间栏右侧，与最右侧 `220px` TOC 互不遮挡；
  - `1024px–1279px`（lg）：隐藏右侧吸顶 TOC（收为正文顶部可折叠“本页目录”条），把宽度全让给左栏 + 中间正文 + 右浮 Infobox；
  - `< 1024px`（平板/手机）：左栏收进抽屉菜单，Infobox 自动取消浮动变为全宽属性表。

#### 3. `NovelLayout.astro` & `MetaLayout.astro`

- **`NovelLayout`（PN 间章 6 篇）**：隐藏左右百科侧栏，呈现居中 `680px` 轻小说阅读区，顶部含精简进度条与阅读设置按钮（`NovelReaderControls.vue`：字号、字体、纯白/暖纸/暗色背景、首行缩进切换），底部固定「上一话 / 章节目录 / 下一话」。
- **`MetaLayout`（两版企划案 & 作者闲谈）**：由于原初企划案（109 KB）与初版企划案（167 KB）篇幅极长，采用“居中舒适阅读栏（`760px`）+ 右侧吸顶目录 TOC”布局，并在初版企划案顶部附温和的历史归档提示条。

### 6.3 四个轻量 Vue 3 交互岛屿

1. **`WikiFilterDirectory.vue`**（`client:load`，仅挂载在 `/wiki/` 及五大板块页）：
   - 接收构建期注入的词条轻量数组（401 篇总计或当前板块切片），支持企划多选、子企划/Navbox 分组切换、小作品过滤（全部 / 隐藏小作品 / 仅看小作品）、实时关键词过滤（同时匹配标题与别名）及按字母/分类排序；支持通过 URL Query（如 `/wiki/?project=永田町物语`）初始化筛选态。
2. **`SearchModal.vue`**（`client:idle`，全站顶栏触发）：
   - 支持 `⌘K` / `Ctrl+K` / `/` 快捷键打开；动态加载 Pagefind 浏览器端分片（`/pagefind/pagefind.js`），提供板块（`type`）与企划（`project`）Facet 过滤；
   - **别名命中机制**：每篇词条静态 HTML 中内嵌 `<div class="sr-only" data-pagefind-weight="8">别名：EH-0001 ...</div>` 以及 `data-pagefind-filter="type:人物"`、`data-pagefind-filter="project:西大井宇宙"` 属性，确保 616 个重定向别名高权重命中目标正主且搜索结果零重复。
3. **`HoverPreviewPopover.vue`**（`client:idle`，仅挂载在 `WikiLayout`）：
   - 监听正文容器内 `a[data-wiki-slug]` 的 `pointerenter` / `pointerleave`（过滤触屏 `pointerType === 'touch'`）；
   - 悬停 `260ms` 后触发，首次触发时懒加载 `/data/wiki-previews.json` 并缓存于内存；弹出紧凑卡片（标题 + 板块与企划微标 + Lead 首段 120–150 字 + Stub 标记），自动避让视口边缘。
4. **`NovelReaderControls.vue`**（`client:load`，仅挂载在 `NovelLayout`）：
   - 通过切换根节点 `data-reader-*` CSS 属性实现零重排即时调整（字号、衬线/无衬线、纸色主题、首行缩进），持久化至 `localStorage`。

---

## 7. 阿里云 ESA Pages 配置、构建与校验体系

### 7.1 `esa.jsonc` 配置规格

置于 `novel-site` 根目录（`name` 严格匹配现有线上项目 `novel-site`；刻意省略 `notFoundStrategy` 与 `edgeFunctionFirst`，实现“静态资产命中直走 CDN 零额度消耗，未命中回落边缘函数处理 616 条 302 与 `/404.html` 兜底”）：

```jsonc
{
  "name": "novel-site",
  "entry": "./functions/index.js",
  "installCommand": "pnpm install --frozen-lockfile",
  "buildCommand": "pnpm run build",
  "assets": {
    "directory": "./dist"
  }
}
```

> **部署后首验要求**：首次推到 `master` 触发 ESA Pages 构建后，务必实测三个端点验证运行时行为符合预期：① 正常正史词条（如 `/wiki/characters/渡边典孝/`）返回 `200` 且直接命中静态资产；② 重定向短链（如 `/wiki/projects/EH-0001` 与带中文锚点重定向）返回 `302`；③ 随机不存在路径返回 `404` 及自定义 404 页面内容。

### 7.2 构建流水线与硬门禁（`package.json`）

`pnpm run build` 顺序执行：
1. `astro build`（生成静态站点、`dist/data/wiki-previews.json` 及 `functions/redirects.generated.json`）；
2. `npx pagefind --site dist --force-language zh`（生成中文分片搜索索引至 `dist/pagefind/`）；
3. `node scripts/verify-site-build.mjs`（构建后全量硬校验）。

### 7.3 自动化校验与测试矩阵

- **导出前门禁（`创作` 仓）**：`verify_wiki.py` + `sync_wiki_index.py --check` + `sync_navbox.py --check` + `markdownlint-cli2` 全部退出码 `0`。
- **单元测试（`novel-site`，Vitest）**：
  - `wiki-paths.test.ts`：覆盖全部 59 个特殊字符文件名、四级深度目录与全库 1,023 文件无碰撞映射；
  - `edge-redirect.test.ts`：覆盖 `functions/index.js` 对 616 条重定向的 302 跳转、URL 编码中文路径、尾斜杠归一、`#锚点` 透传、未知路径经 `env.Assets.fetch` 返回 `404.html` 与 `404` 状态码。
- **构建后整站校验（`scripts/verify-site-build.mjs`）**：
  - 校验 401 篇正史词条、6 篇间章、3 篇元文档、5 大板块页与首页 HTML 全部存在；
  - 校验站内所有内部 `<a href>` `0` 断链；
  - 校验 **616/616** 条重定向目标 HTML 存在，且 **274/274** 条带 `#锚点` 重定向的 `id` 真实存在于目标 HTML DOM 中；
  - 统计并断言 `dist/` 总静态文件数 < 1,500（预留充足配额余量应对 ESA Pages 2,000 基础上限）。
- **视觉与交互验收**：本地启动 `astro preview` 在桌面端（`1440px` / `1024px`）与移动端（`390px`）亮/暗双主题下，实测首页、核心词条（[渡边典孝](file:///c:/Users/ConstasJ/Documents/创作/00-wiki/01-人物/渡边典孝.md)）、含公式词条（[魔导动力学](file:///c:/Users/ConstasJ/Documents/创作/00-wiki/02-技术/Project-SEKAITREE/魔导动力学.md)）、小作品词条、无 Navbox 孤例词条（[西大井校园数字系统](file:///c:/Users/ConstasJ/Documents/创作/00-wiki/02-技术/西大井宇宙/西大井校园数字系统.md)）、筛选大厅、中文别名搜索及间章阅读器。

---

## 8. 保留项、遗留处理与留给实施者的裁定空间

### 8.1 仓库遗留处理

- `novel-site` 现有 [.github/workflows/close-pr.yml](file:///c:/Users/ConstasJ/Documents/Websites/novel-site/.github/workflows/close-pr.yml) 与 [LICENSE](file:///c:/Users/ConstasJ/Documents/Websites/novel-site/LICENSE) 原样保留；
- 旧版 VitePress 配置、`/watanabe-kun/`、`/shumono/`（含未提交的 `shumono/setting.md`）在确认 `proposal-old.md` 与 `outline/prologue.md` 已安全收编入 `创作` 仓库、且 `novel-site` 已对齐远端 `master` 分支后完整移除；
- 同步更新 `novel-site/README.md`，说明新的双仓架构与 CC BY-NC-SA 4.0 / MIT 双协议边界。

### 8.2 我已先行作出的默认技术裁定（供审阅确认）

1. **边缘重定向状态码选用 `302 Found`**（而非 `301`），为未来 `#REDIRECT` 存根原地扩写为正式词条留路；且采用 ESA 官方 `env.Assets.fetch` 兜底返回 `/404.html` 与 `404` 状态码。
2. **Infobox 内容保持可被 Pagefind 检索**（便于搜日文原名、笔名、生卒信息），仅对文末 `Navbox` 加 `data-pagefind-ignore="all"` 消除搜索噪音。
3. **PN 间章 A 阅读顺序**延续旧站配置，将《众议院虚拟答辩》排在间章第 2 话与第 3 话之间。
4. **站内正文链接到重定向存根时直接解析至正主 URL**，兼顾零二次跳转与悬停预览准确度；直接访问别名 URL 仍由边缘函数 302 并显示 `（重定向自 XXX）`。
5. **反链（Backlinks）不统计 Navbox 区域**，仅统计正文与参见引用，避免同组 Navbox 产生无效全连接刷屏。
6. **跨层链接与深层路由闭环**：同步将 `20-meta` 中 19 条反向指向 `00-wiki` 的相对链纳入规范重写，并使用任意深度路由 `src/pages/wiki/[...slug].astro` 与多级面包屑兼容 `04-情节故事/` 下 21 篇四级深度词条。

### 8.3 留给实施阶段自行决定的细节

- 图标选用（`lucide-vue-next` 或精简内联 SVG）、具体 Tailwind CSS utility 命名与微动效时长；
- Pagefind 分页数与结果高亮截断字数；
- Astro View Transitions（`<ClientRouter />`）是否在联调时开启（需实测与 Pagefind 及 Hover Popover 事件生命周期的兼容性，如无冲突则开启以获得丝滑页面切换）。
