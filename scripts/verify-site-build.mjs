#!/usr/bin/env node
/**
 * verify-site-build.mjs - 生产构建后全站硬校验门禁（Task 9）
 *
 * 期望计数全部基于 src/content/{wiki,works,meta} 与 _export-manifest.json 动态实算，
 * 避免日后增删正史词条时因硬编码常量误报。任意失败立即打印详情并 exit 1：
 * 1. 页面完整存在（全部正史词条 + 全部间章 + 全部元文档 + 首页/百科总厅/5 板块/作品/间章/元文档目录/404.html）
 * 2. 产物完整存在（redirects.generated.json、articles.generated.json、wiki-previews.json、wiki-aliases.json、dist/pagefind/）
 * 3. 全站内部 <a href> 0 断链，且带 #锚点 链接 100% 命中目标页面真实渲染 DOM id
 * 4. 全部重定向目标 HTML 存在，且全部带锚点重定向 id 100% 存在于目标 HTML DOM
 * 5. 零私密路径泄漏（无 .agents / 90-archive / 30-ref / AIC.txt 泄漏）
 * 6. ESA Pages 文件配额红线：dist/ 总文件数严格 < 1,500
 */

import fs from 'node:fs';
import path from 'node:path';
import { SECTION_SLUG_MAP, normalizeSlugSegment } from '../functions/redirect-core.mjs';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const CONTENT_DIR = path.join(ROOT_DIR, 'src/content');
const WIKI_SRC_DIR = path.join(CONTENT_DIR, 'wiki');
const WORKS_INTERLOGUE_DIR = path.join(CONTENT_DIR, 'works/project-nova/interlogue-a');
const META_SRC_DIR = path.join(CONTENT_DIR, 'meta');
const MANIFEST_PATH = path.join(CONTENT_DIR, '_export-manifest.json');
const MAX_DIST_FILES = 1500;

const errors = [];

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

function collectMarkdownStems(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -3))
    .sort();
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function relMdPathToCanonicalSlug(relPath) {
  const parts = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
  const section = SECTION_SLUG_MAP[parts[0]] ?? normalizeSlugSegment(parts[0]);
  const rest = parts.slice(1).map((seg, idx, arr) => {
    const clean = idx === arr.length - 1 && seg.endsWith('.md') ? seg.slice(0, -3) : seg;
    return normalizeSlugSegment(clean);
  });
  return [section, ...rest].join('/');
}

function urlPathToDistFile(urlPath) {
  const clean = safeDecode(urlPath).replace(/^\/+/, '');
  if (!clean) {
    return path.join(DIST_DIR, 'index.html');
  }
  const direct = path.join(DIST_DIR, clean);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
    return direct;
  }
  const dirIndex = path.join(DIST_DIR, clean.replace(/\/+$/, ''), 'index.html');
  if (fs.existsSync(dirIndex) && fs.statSync(dirIndex).isFile()) {
    return dirIndex;
  }
  return null;
}

function extractIdsFromHtml(html) {
  const ids = new Set();
  const re = /\bid=(?:"([^"]+)"|'([^']+)')/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const raw = m[1] ?? m[2] ?? '';
    const decoded = decodeHtmlEntities(raw).trim();
    if (decoded) ids.add(decoded);
  }
  return ids;
}

function extractAnchorHrefsFromHtml(html) {
  const hrefs = [];
  const tagRe = /<a\b[^>]*\bhref=(?:"([^"]*)"|'([^']*)')[^>]*>/gi;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    const raw = m[1] ?? m[2] ?? '';
    hrefs.push(decodeHtmlEntities(raw).trim());
  }
  return hrefs;
}

function relDist(filePath) {
  return path.relative(DIST_DIR, filePath).replace(/\\/g, '/');
}

function distHtmlToUrlPath(htmlFile) {
  const rel = relDist(htmlFile);
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) {
    return '/' + rel.slice(0, -'index.html'.length);
  }
  return '/' + rel;
}

// =========================================================================
// 0. dist/ 与导出清单存在性校验，并从 src/content 动态计算期望计数
// =========================================================================
if (!fs.existsSync(DIST_DIR)) {
  console.error('[verify-site-build] ERROR: dist/ 目录不存在，请先运行 astro build');
  process.exit(1);
}

const wikiSrcFiles = walkFiles(WIKI_SRC_DIR).filter((f) => f.endsWith('.md'));
const canonicalWikiSlugs = [];
let expectedRedirectCount = 0;
let expectedAnchoredRedirectCount = 0;
let expectedIndexCount = 0;

for (const abs of wikiSrcFiles) {
  const raw = fs.readFileSync(abs, 'utf8');
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)?.[1] ?? '';
  const type = fm.match(/^type:\s*(.+)$/m)?.[1]?.trim();
  if (!type) {
    errors.push(`[Frontmatter 缺失 type] ${path.relative(ROOT_DIR, abs).replace(/\\/g, '/')}`);
    continue;
  }
  if (type === 'index') {
    expectedIndexCount++;
    continue;
  }
  if (type === 'redirect') {
    expectedRedirectCount++;
    const target = fm.match(/^target:\s*(.+)$/m)?.[1]?.trim() ?? '';
    if (target.includes('#')) {
      expectedAnchoredRedirectCount++;
    }
    continue;
  }
  const rel = path.relative(WIKI_SRC_DIR, abs).replace(/\\/g, '/');
  canonicalWikiSlugs.push(relMdPathToCanonicalSlug(rel));
}

const expectedArticleCount = canonicalWikiSlugs.length;
const workSlugs = collectMarkdownStems(WORKS_INTERLOGUE_DIR);
const metaSlugs = collectMarkdownStems(META_SRC_DIR);

if (expectedArticleCount <= 0) {
  errors.push('[内容异常] src/content/wiki 未扫描到任何正史词条');
}
if (expectedRedirectCount <= 0) {
  errors.push('[内容异常] src/content/wiki 未扫描到任何重定向存根');
}
if (workSlugs.length <= 0) {
  errors.push('[内容异常] src/content/works 未扫描到任何作品章节');
}
if (metaSlugs.length <= 0) {
  errors.push('[内容异常] src/content/meta 未扫描到任何元文档');
}

// Cross-check against _export-manifest.json
if (!fs.existsSync(MANIFEST_PATH)) {
  errors.push('[缺失导出清单] src/content/_export-manifest.json');
} else {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const totalWikiSrc = expectedArticleCount + expectedRedirectCount + expectedIndexCount;
  if (manifest?.counts?.wiki !== totalWikiSrc) {
    errors.push(
      `[清单计数不一致] _export-manifest.json counts.wiki=${manifest?.counts?.wiki}，实际扫描 ${totalWikiSrc}（正文 ${expectedArticleCount} + 重定向 ${expectedRedirectCount} + 索引 ${expectedIndexCount}）`,
    );
  }
  if (manifest?.counts?.works !== workSlugs.length) {
    errors.push(
      `[清单计数不一致] _export-manifest.json counts.works=${manifest?.counts?.works}，实际扫描 ${workSlugs.length}`,
    );
  }
  if (manifest?.counts?.meta !== metaSlugs.length) {
    errors.push(
      `[清单计数不一致] _export-manifest.json counts.meta=${manifest?.counts?.meta}，实际扫描 ${metaSlugs.length}`,
    );
  }
}

// =========================================================================
// 1. 页面完整性校验（核心入口 + 全部间章 + 全部元文档 + 全部正史词条）
// =========================================================================
const expectedStaticPages = [
  '/',
  '/404.html',
  '/wiki/',
  '/wiki/projects/',
  '/wiki/characters/',
  '/wiki/tech/',
  '/wiki/institutions/',
  '/wiki/stories/',
  '/works/',
  '/works/project-nova/interlogue-a/',
  ...workSlugs.map((slug) => `/works/project-nova/interlogue-a/${slug}/`),
  '/meta/',
  ...metaSlugs.map((slug) => `/meta/${slug}/`),
];

let presentStaticPages = 0;
for (const pageUrl of expectedStaticPages) {
  if (urlPathToDistFile(pageUrl)) {
    presentStaticPages++;
  } else {
    errors.push(`[缺失核心页面] ${pageUrl}`);
  }
}

let presentWikiPages = 0;
for (const slug of canonicalWikiSlugs) {
  const url = `/wiki/${slug}/`;
  if (urlPathToDistFile(url)) {
    presentWikiPages++;
  } else {
    errors.push(`[缺失正史词条页] ${url}`);
  }
}

// =========================================================================
// 2. 构建产物完整性校验
// =========================================================================
const redirectsJsonPath = path.join(ROOT_DIR, 'functions/redirects.generated.json');
const articlesJsonPath = path.join(ROOT_DIR, 'functions/articles.generated.json');
const previewsJsonPath = path.join(DIST_DIR, 'data/wiki-previews.json');
const aliasesJsonPath = path.join(DIST_DIR, 'data/wiki-aliases.json');
const pagefindDir = path.join(DIST_DIR, 'pagefind');

let redirectMap = {};
if (!fs.existsSync(redirectsJsonPath)) {
  errors.push('[缺失产物] functions/redirects.generated.json');
} else {
  redirectMap = JSON.parse(fs.readFileSync(redirectsJsonPath, 'utf8'));
  const redirCount = Object.keys(redirectMap).length;
  if (redirCount !== expectedRedirectCount) {
    errors.push(
      `[重定向计数异常] functions/redirects.generated.json 期望 ${expectedRedirectCount} 条，实际 ${redirCount} 条`,
    );
  }
}

let articlesMap = {};
const expectedMinEdgeAliases = expectedArticleCount + 6 + workSlugs.length + metaSlugs.length + 3;
if (!fs.existsSync(articlesJsonPath)) {
  errors.push('[缺失产物] functions/articles.generated.json');
} else {
  articlesMap = JSON.parse(fs.readFileSync(articlesJsonPath, 'utf8'));
  if (Object.keys(articlesMap).length < expectedMinEdgeAliases) {
    errors.push(
      `[边缘兜底表异常] functions/articles.generated.json 期望至少 ${expectedMinEdgeAliases} 条，实际 ${Object.keys(articlesMap).length} 条`,
    );
  }
}

if (!fs.existsSync(previewsJsonPath)) {
  errors.push('[缺失产物] dist/data/wiki-previews.json');
} else {
  const previews = JSON.parse(fs.readFileSync(previewsJsonPath, 'utf8'));
  if (Object.keys(previews).length !== expectedArticleCount) {
    errors.push(
      `[悬停预览表异常] dist/data/wiki-previews.json 期望 ${expectedArticleCount} 条，实际 ${Object.keys(previews).length} 条`,
    );
  }
}

if (!fs.existsSync(aliasesJsonPath)) {
  errors.push('[缺失产物] dist/data/wiki-aliases.json');
} else {
  const aliasesObj = JSON.parse(fs.readFileSync(aliasesJsonPath, 'utf8'));
  const aliasKeys = Object.keys(aliasesObj?.aliases ?? {});
  if (aliasKeys.length < expectedArticleCount) {
    errors.push(
      `[别名索引表异常] dist/data/wiki-aliases.json 条目过少 (${aliasKeys.length} < ${expectedArticleCount})`,
    );
  }
}

const pagefindFiles = walkFiles(pagefindDir);
if (!fs.existsSync(path.join(pagefindDir, 'pagefind.js')) || pagefindFiles.length === 0) {
  errors.push('[缺失产物] dist/pagefind/pagefind.js（请确认 pagefind 索引已运行）');
}

// =========================================================================
// 3. 扫描 dist/**/*.html：建立 id 缓存、校验站内链接闭环与隐私零泄漏
// =========================================================================
const allDistFiles = walkFiles(DIST_DIR);
const allHtmlFiles = allDistFiles.filter((f) => f.endsWith('.html'));
const idsByFile = new Map();
const htmlContentByFile = new Map();

for (const htmlFile of allHtmlFiles) {
  const content = fs.readFileSync(htmlFile, 'utf8');
  htmlContentByFile.set(htmlFile, content);
  idsByFile.set(htmlFile, extractIdsFromHtml(content));
}

let totalInternalLinks = 0;
let totalAnchoredLinks = 0;
let brokenLinks = 0;
let brokenAnchors = 0;
let missingHeaderPages = 0;
let invalidH1Pages = 0;
let trailingHashTocLinks = 0;

const LEAK_PATTERNS = [
  { name: '.agents/', re: /(?:\.\.\/|\/)\.agents\//i },
  { name: '90-archive', re: /(?:\.\.\/|\/)90-archive(?:\/|$)/i },
  { name: '30-ref', re: /(?:\.\.\/|\/)30-ref(?:\/|$)/i },
  { name: 'AIC.txt', re: /\bAIC\.txt\b/i },
];

for (const htmlFile of allHtmlFiles) {
  const content = htmlContentByFile.get(htmlFile);
  const pageUrl = distHtmlToUrlPath(htmlFile);

  // Structural DOM integrity: every page must render the global <header> & <nav>
  if (!/<header\b/i.test(content) || !/<nav\b/i.test(content)) {
    missingHeaderPages++;
    if (missingHeaderPages <= 10) {
      errors.push(`[缺失顶栏结构] ${pageUrl} 缺少 <header> 或 <nav>`);
    }
  }

  // Every page must have exactly one non-empty <h1> (no duplicate hidden H1s)
  const h1Matches = [...content.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  const emptyH1 = h1Matches.some(
    (m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')).trim().length === 0,
  );
  if (h1Matches.length !== 1 || emptyH1) {
    invalidH1Pages++;
    if (invalidH1Pages <= 15) {
      errors.push(
        `[H1 结构异常] ${pageUrl} 期望 1 个非空 <h1>，实际 ${h1Matches.length} 个（空标题=${emptyH1}）`,
      );
    }
  }

  // Right/collapsible TOC links must never end with a stray `#`
  const tocAsideMatch = content.match(/<aside\b[^>]*aria-label="本页目录"[^>]*>([\s\S]*?)<\/aside>/i);
  if (tocAsideMatch) {
    for (const m of tocAsideMatch[1].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
      const label = decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')).trim();
      if (label.endsWith('#')) {
        trailingHashTocLinks++;
        if (trailingHashTocLinks <= 10) {
          errors.push(`[TOC 尾随 #] ${pageUrl} 目录项 "${label}" 含尾部 #`);
        }
      }
    }
  }

  for (const { name, re } of LEAK_PATTERNS) {
    if (re.test(content)) {
      errors.push(`[私密路径泄漏] ${relDist(htmlFile)} 命中 ${name}`);
    }
  }

  const hrefs = extractAnchorHrefsFromHtml(content);
  for (const rawHref of hrefs) {
    if (!rawHref) continue;
    if (/^(?:https?:|mailto:|tel:|javascript:|data:)/i.test(rawHref)) continue;

    if (/(?:\.agents|90-archive|30-ref|AIC\.txt)/i.test(rawHref)) {
      errors.push(`[私密链接泄漏] ${pageUrl} -> ${rawHref}`);
    }

    totalInternalLinks++;

    const hashIdx = rawHref.indexOf('#');
    const pathAndQuery = hashIdx === -1 ? rawHref : rawHref.slice(0, hashIdx);
    const rawAnchor = hashIdx === -1 ? '' : rawHref.slice(hashIdx + 1);
    const decodedAnchor = rawAnchor ? safeDecode(rawAnchor) : '';

    const queryIdx = pathAndQuery.indexOf('?');
    const pathOnly = queryIdx === -1 ? pathAndQuery : pathAndQuery.slice(0, queryIdx);

    let targetFile;
    if (!pathOnly) {
      targetFile = htmlFile;
    } else {
      const resolvedUrl = new URL(pathOnly, `https://novels.constasj.vip${pageUrl}`);
      targetFile = urlPathToDistFile(resolvedUrl.pathname);
    }

    if (!targetFile) {
      brokenLinks++;
      if (brokenLinks <= 30) {
        errors.push(`[断链] ${pageUrl} -> ${rawHref}`);
      }
      continue;
    }

    if (decodedAnchor) {
      totalAnchoredLinks++;
      const targetIds = idsByFile.get(targetFile);
      if (!targetIds || !targetIds.has(decodedAnchor)) {
        brokenAnchors++;
        if (brokenAnchors <= 30) {
          errors.push(
            `[死锚点] ${pageUrl} -> ${rawHref} (目标 ${relDist(targetFile)} 不存在 id="${decodedAnchor}")`,
          );
        }
      }
    }
  }
}

for (const jsonPath of [previewsJsonPath, aliasesJsonPath]) {
  if (!fs.existsSync(jsonPath)) continue;
  const text = fs.readFileSync(jsonPath, 'utf8');
  for (const { name, re } of LEAK_PATTERNS) {
    if (re.test(text)) {
      errors.push(`[数据产物私密泄漏] ${relDist(jsonPath)} 命中 ${name}`);
    }
  }
}

// =========================================================================
// 4. 全部重定向目标存在性与带锚点 DOM id 存在性校验
// =========================================================================
let redirectTargetsChecked = 0;
let redirectTargetsOk = 0;
let redirectAnchorsChecked = 0;
let redirectAnchorsOk = 0;

for (const [sourcePath, entry] of Object.entries(redirectMap)) {
  redirectTargetsChecked++;
  const targetFile = urlPathToDistFile(entry.to);
  if (!targetFile) {
    errors.push(`[重定向断链] ${sourcePath} -> ${entry.to}`);
    continue;
  }
  redirectTargetsOk++;

  if (entry.hash) {
    redirectAnchorsChecked++;
    const targetIds = idsByFile.get(targetFile);
    if (targetIds && targetIds.has(entry.hash)) {
      redirectAnchorsOk++;
    } else {
      errors.push(
        `[重定向死锚点] ${sourcePath} -> ${entry.to}#${entry.hash} (目标 ${relDist(targetFile)} 缺失 id="${entry.hash}")`,
      );
    }
  }
}

if (redirectAnchorsChecked !== expectedAnchoredRedirectCount) {
  errors.push(
    `[带锚点重定向数异常] 期望 ${expectedAnchoredRedirectCount} 条，实际 ${redirectAnchorsChecked} 条`,
  );
}

// =========================================================================
// 5. ESA Pages 静态文件数配额红线校验 (< 1,500)
// =========================================================================
const totalDistFiles = allDistFiles.length;
if (totalDistFiles >= MAX_DIST_FILES) {
  errors.push(`[超 ESA 配额红线] dist/ 总文件数 ${totalDistFiles} >= ${MAX_DIST_FILES}`);
}

// =========================================================================
// 6. 汇总报告与退出码
// =========================================================================
console.log('=== Project-SEKAITREE 站点构建硬校验报告 ===');
console.log(`- 核心静态入口页: ${presentStaticPages}/${expectedStaticPages.length} (含间章 ${workSlugs.length} + 元文档 ${metaSlugs.length})`);
console.log(`- 正史百科详情页: ${presentWikiPages}/${expectedArticleCount}`);
console.log(`- 扫描 HTML 页面: ${allHtmlFiles.length} (缺顶栏 ${missingHeaderPages}, H1 异常 ${invalidH1Pages}, TOC 尾随 # ${trailingHashTocLinks})`);
console.log(`- 站内链接校验:   ${totalInternalLinks} 条 (断链 ${brokenLinks}, 带锚点 ${totalAnchoredLinks}, 死锚点 ${brokenAnchors})`);
console.log(`- 边缘重定向校验: ${redirectTargetsOk}/${redirectTargetsChecked} 目标存在, ${redirectAnchorsOk}/${redirectAnchorsChecked} 锚点命中 DOM`);
console.log(`- 边缘兜底路由数: ${Object.keys(articlesMap).length} (wiki + works + meta)`);
console.log(`- dist/ 文件总数: ${totalDistFiles} (上限 < ${MAX_DIST_FILES}，其中 pagefind ${pagefindFiles.length} 个)`);

if (errors.length > 0) {
  console.error(`\n[verify-site-build FAILED] 共发现 ${errors.length} 项校验失败：`);
  for (const err of errors.slice(0, 50)) {
    console.error(`  ✗ ${err}`);
  }
  if (errors.length > 50) {
    console.error(`  ... 其余 ${errors.length - 50} 项已省略`);
  }
  process.exit(1);
}

console.log('\n[verify-site-build PASS] 全部 6 项构建硬门禁校验通过！');
