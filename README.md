# Project-SEKAITREE 百科与作品阅读站

**Project-SEKAITREE** 原创创作宇宙的公开百科全书与轻小说阅读站，线上地址：<https://novels.constasj.vip>。

本站收录 `Project-SEKAITREE` 母企划及旗下 **西大井宇宙（`EH-0001`）**、**Project-NOVA**（含 **永田町物语 `EH-0055`** 与 **学园都市计划 `HY-0001`**）的 401 篇正史设定词条、616 条边缘重定向别名、`Project-NOVA` 间章 A 正文以及《渡边君的青空》企划原典与作者随笔。

## 架构概览

- **双仓受众隔离与单向发布**：私有真相源仓库维护正史门禁与未公开草稿，经白名单确定性导出脚本单向同步至本公开仓库 `src/content/{wiki,works,meta}`（只读导出目录，请勿直接手工修改导出正文）。
- **前端技术栈**：Astro 5 静态生成 + Vue 3 按需水合岛屿 + Tailwind CSS v4 + KaTeX 服务端静态公式 + Pagefind 中文与别名全文检索。
- **零侵入百科管线**：构建期 Remark / Rehype 插件链自动完成站内链接与重定向直连、右浮 Infobox、Wikipedia 帽注分化、文末折叠 Navbox、全站语义反链（Backlinks）与悬停预览摘要生成。
- **阿里云 ESA Pages 适配**：基于 `esa.jsonc` 静态优先部署，常规页面直走 CDN（零边缘函数额度消耗），未命中静态资产时由 `functions/index.js` 承接 616 条 `302 Found` 别名重定向、规范路径补斜杠兜底及自定义 `/404.html`（`404` 状态码）。

## 本地开发与构建

环境要求：Node.js 22+、`pnpm` 10+。

```bash
# 安装依赖
pnpm install --frozen-lockfile

# 启动本地开发服务器（内置 /data/* 与 302 重定向中间件）
pnpm run dev

# 运行全量单元测试（Vitest）
pnpm test

# 类型检查
pnpm run typecheck

# 完整生产构建（astro check → astro build → pagefind zh → 全站 6 项硬门禁校验）
pnpm run build

# 本地预览生产产物
pnpm run preview
```

## 许可协议与社区互动

- **原创内容授权**：除特殊注明外，本站收录的原创设定、百科词条、企划案与小说正文均采用 [知识共享署名-非商业性使用-相同方式共享 4.0 国际许可协议（CC BY-NC-SA 4.0）](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)。欢迎阅读与非商业转载，请注明作者与原文链接，并沿用相同许可协议；商业用途或合作请提前联系作者。
- **站点代码授权**：本站 Astro / Vue 前端代码、样式、构建插件与边缘函数配置遵循 [MIT 协议](LICENSE) 开源，欢迎参考与复用。
- **社区互动**：本仓库暂不接受 Issue 与 Pull Request，欢迎前往 [GitHub Discussions](https://github.com/ConstasJ/novel-site/discussions) 交流讨论。
- **商务合作**：请通过作者 GitHub 主页所列邮箱联系。
