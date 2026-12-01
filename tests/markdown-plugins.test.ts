import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import { remarkDisplayMath } from '../src/plugins/remark-display-math';
import { remarkWikiLinks } from '../src/plugins/remark-wiki-links';
import { rehypeWikiInfobox } from '../src/plugins/rehype-wiki-infobox';
import { rehypeWikiHatnote } from '../src/plugins/rehype-wiki-hatnote';
import { rehypeWikiNavbox } from '../src/plugins/rehype-wiki-navbox';
import { rehypeStripLeadingH1 } from '../src/plugins/rehype-strip-leading-h1';
import { getWikiGraph } from '../src/lib/wiki-graph';
import { resolveMarkdownHref } from '../src/lib/wiki-paths';

const CONTENT_DIR = path.resolve(process.cwd(), 'src/content');

function stripFrontmatter(raw: string): string {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

function decodeHtmlAttr(val: string | null): string {
  // happy-dom leaves hex HTML entities like &#x26; unescaped in attributes
  return (val ?? '').replace(/&#x26;/gi, '&').replace(/&amp;/gi, '&');
}

function decodedHref(el: Element): string {
  const raw = decodeHtmlAttr(el.getAttribute('href'));
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function renderMarkdown(markdown: string, filePath: string): Promise<string> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkDisplayMath)
    .use(remarkWikiLinks)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeAutolinkHeadings, {
      behavior: 'append',
      properties: {
        className: ['heading-anchor'],
        ariaLabel: '章节锚点链接',
      },
      content: [],
    })
    .use(rehypeKatex)
    .use(rehypeWikiInfobox)
    .use(rehypeWikiHatnote)
    .use(rehypeWikiNavbox)
    .use(rehypeStripLeadingH1)
    .use(rehypeStringify);

  const file = await processor.process({
    value: stripFrontmatter(markdown),
    path: filePath,
  });

  return String(file);
}

function parseHtml(html: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(`<!doctype html><html><body>${html}</body></html>`, 'text/html');
}

describe('markdown-plugins pipeline', () => {
  it('enhances real 渡边典孝.md: infobox (searchable), hatnotes, true-negative blockquote, and navbox', async () => {
    const filePath = path.join(CONTENT_DIR, 'wiki/01-人物/渡边典孝.md');
    const raw = fs.readFileSync(filePath, 'utf8');
    const html = await renderMarkdown(raw, filePath);
    const doc = parseHtml(html);

    // 1. Infobox wraps the 2-column intro table and does NOT carry data-pagefind-ignore
    const infoboxes = doc.querySelectorAll('aside.wiki-infobox');
    expect(infoboxes.length).toBe(1);
    const infobox = infoboxes[0];
    expect(infobox.hasAttribute('data-pagefind-ignore')).toBe(false);
    expect(infobox.querySelector('table')).not.toBeNull();
    expect(infobox.textContent).toContain('渡辺 典孝');

    // 2. Hatnotes: `> 参见：` and `> 主条目：` become <div class="wiki-hatnote" role="note">
    const hatnotes = doc.querySelectorAll('div.wiki-hatnote[role="note"]');
    expect(hatnotes.length).toBeGreaterThanOrEqual(2);
    expect([...hatnotes].some((el) => el.textContent?.includes('参见：'))).toBe(true);
    expect([...hatnotes].some((el) => el.textContent?.includes('主条目：'))).toBe(true);

    // 3. True-negative blockquote: Live MC quote about wowaka MUST remain a normal <blockquote>
    const blockquotes = [...doc.querySelectorAll('blockquote')];
    expect(blockquotes.length).toBeGreaterThanOrEqual(1);
    expect(blockquotes.some((bq) => bq.textContent?.includes('wowaka'))).toBe(true);
    expect(blockquotes.some((bq) => bq.textContent?.trim().startsWith('参见：'))).toBe(false);
    expect(blockquotes.some((bq) => bq.textContent?.trim().startsWith('主条目：'))).toBe(false);

    // 4. Navbox: `### Navbox · 西大井核心圈` becomes <details class="wiki-navbox" open data-pagefind-ignore="all">
    const navbox = doc.querySelector('details.wiki-navbox');
    expect(navbox).not.toBeNull();
    expect(navbox!.hasAttribute('open')).toBe(true);
    expect(navbox!.getAttribute('data-pagefind-ignore')).toBe('all');
    expect(navbox!.querySelector('summary')?.textContent).toContain('Navbox · 西大井核心圈');
    expect(navbox!.querySelector('summary')?.textContent).not.toContain('#');
    // Current article bolded inside navbox
    const bolds = [...navbox!.querySelectorAll('strong')].map((el) => el.textContent?.trim());
    expect(bolds).toContain('渡边典孝');
    // Preceding <hr> before navbox should be stripped
    expect(navbox!.previousElementSibling?.tagName.toLowerCase()).not.toBe('hr');

    // 5. Leading markdown <h1> stripped (layout renders canonical <h1>) and headings contain NO trailing `#`
    expect(doc.querySelectorAll('h1').length).toBe(0);
    const h2Texts = [...doc.querySelectorAll('h2')].map((el) => el.textContent?.trim() ?? '');
    expect(h2Texts.length).toBeGreaterThan(0);
    expect(h2Texts.some((t) => t.endsWith('#'))).toBe(false);
    expect(doc.querySelectorAll('a.heading-anchor').length).toBeGreaterThan(0);
  });

  it('does NOT misclassify a 2-column table after <h2> as infobox (true-negative boundary)', async () => {
    const md = [
      '# 合成测试词条',
      '',
      '这是首段简介，不包含信息框。',
      '',
      '## 参数表',
      '',
      '| 参数 | 数值 |',
      '| --- | --- |',
      '| 延迟 | 12ms |',
      '| 吞吐 | 10k/s |',
      '',
      '## 正文引用',
      '',
      '> 这是一句普通角色台词，不是帽注。',
    ].join('\n');

    const html = await renderMarkdown(md, path.join(CONTENT_DIR, 'wiki/02-技术/合成测试.md'));
    const doc = parseHtml(html);

    expect(doc.querySelectorAll('aside.wiki-infobox').length).toBe(0);
    const wraps = doc.querySelectorAll('div.wiki-table-wrap');
    expect(wraps.length).toBe(1);
    expect(wraps[0].querySelector('table')).not.toBeNull();

    // Normal blockquote untouched
    expect(doc.querySelectorAll('div.wiki-hatnote').length).toBe(0);
    expect(doc.querySelectorAll('blockquote').length).toBe(1);
  });

  it('rewrites relative .md links, bypasses #REDIRECT stubs, attaches data-wiki-slug, and enhances external links', async () => {
    const md = [
      '# 链接测试',
      '',
      '指向重定向（无锚点）：[EH-0001](./EH-0001.md)',
      '',
      '指向带锚点重定向：[一之濑明日奈](../01-人物/一之濑明日奈.md)',
      '',
      '指向外链：[维基百科](https://zh.wikipedia.org/wiki/Test)',
    ].join('\n');

    const html = await renderMarkdown(md, path.join(CONTENT_DIR, 'wiki/00-企划/西大井宇宙.md'));
    const doc = parseHtml(html);
    const links = [...doc.querySelectorAll('a')];

    const ehLink = links.find((a) => a.textContent === 'EH-0001');
    expect(ehLink).toBeDefined();
    expect(decodedHref(ehLink!)).toBe('/wiki/projects/西大井宇宙/');
    expect(ehLink!.getAttribute('data-wiki-slug')).toBe('projects/西大井宇宙');

    const asunaLink = links.find((a) => a.textContent === '一之濑明日奈');
    expect(asunaLink).toBeDefined();
    expect(decodedHref(asunaLink!)).toBe('/wiki/characters/千年研讨会与C&C成员/#一之濑明日奈');
    expect(decodeHtmlAttr(asunaLink!.getAttribute('data-wiki-slug'))).toBe(
      'characters/千年研讨会与C&C成员',
    );

    const extLink = links.find((a) => a.textContent === '维基百科');
    expect(extLink).toBeDefined();
    expect(extLink!.getAttribute('target')).toBe('_blank');
    expect(extLink!.getAttribute('rel')).toBe('noopener noreferrer');
    expect(extLink!.classList.contains('ext-link')).toBe(true);
    expect(extLink!.hasAttribute('data-wiki-slug')).toBe(false);
  });

  it('rewrites absolute /wiki/ redirect links inside real meta/watanabe-proposal.md directly to canonical URLs', async () => {
    const filePath = path.join(CONTENT_DIR, 'meta/watanabe-proposal.md');
    const raw = fs.readFileSync(filePath, 'utf8');
    const html = await renderMarkdown(raw, filePath);
    const doc = parseHtml(html);

    // Zero links should remain pointing to the #REDIRECT stub `/wiki/stories/西大井宇宙/共犯宣言/`
    const allDecodedHrefs = [...doc.querySelectorAll('a')].map(decodedHref);
    expect(allDecodedHrefs.filter((h) => h.includes('/共犯宣言'))).toEqual([]);

    // Both live Markdown links (L9 & L815; L827 is inside a ```text fence) must point directly
    // to the canonical 4-level story page + anchor with data-wiki-slug
    const canonicalHref =
      '/wiki/stories/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）/#新宿站月台惊魂与共犯宣言';
    const rewrittenLinks = [...doc.querySelectorAll('a')].filter(
      (a) => decodedHref(a) === canonicalHref,
    );
    expect(rewrittenLinks.length).toBe(2);
    for (const link of rewrittenLinks) {
      expect(link.getAttribute('data-wiki-slug')).toBe(
        'stories/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）',
      );
    }

    // Normal canonical /wiki/ links in meta also get data-wiki-slug
    const watanabeLink = [...doc.querySelectorAll('a')].find(
      (a) => decodedHref(a) === '/wiki/characters/渡边典孝/',
    );
    expect(watanabeLink).toBeDefined();
    expect(watanabeLink!.getAttribute('data-wiki-slug')).toBe('characters/渡边典孝');
  });

  it('renders inline and block LaTeX formulas in real 魔导动力学.md via KaTeX with zero errors', async () => {
    const filePath = path.join(CONTENT_DIR, 'wiki/02-技术/Project-SEKAITREE/魔导动力学.md');
    const raw = fs.readFileSync(filePath, 'utf8');
    const html = await renderMarkdown(raw, filePath);
    const doc = parseHtml(html);

    const katexNodes = doc.querySelectorAll('.katex');
    expect(katexNodes.length).toBeGreaterThan(100);
    const displayMath = doc.querySelectorAll('.katex-display');
    expect(displayMath.length).toBe(7);
    expect(doc.querySelectorAll('.katex-error').length).toBe(0);
    expect(html).not.toContain('$$');

    // Body tables (SI-Mana & 三极金属材料) wrapped in .wiki-table-wrap, intro table in .wiki-infobox
    expect(doc.querySelectorAll('aside.wiki-infobox').length).toBe(1);
    expect(doc.querySelectorAll('div.wiki-table-wrap').length).toBe(2);
    expect(doc.querySelector('details.wiki-navbox')).not.toBeNull();
  });

  it('handles real 西大井宇宙.md cross-layer /meta/ link, body table wrap, and navbox cleanly', async () => {
    const filePath = path.join(CONTENT_DIR, 'wiki/00-企划/西大井宇宙.md');
    const raw = fs.readFileSync(filePath, 'utf8');
    const html = await renderMarkdown(raw, filePath);
    const doc = parseHtml(html);

    expect(doc.querySelectorAll('aside.wiki-infobox').length).toBe(1);
    expect(doc.querySelectorAll('div.wiki-table-wrap').length).toBe(1);
    const metaLink = [...doc.querySelectorAll('a')].find(
      (a) => decodedHref(a) === '/meta/watanabe-proposal/',
    );
    expect(metaLink).toBeDefined();
    expect(metaLink!.hasAttribute('target')).toBe(false);
    expect(metaLink!.hasAttribute('data-wiki-slug')).toBe(false);
    expect(doc.querySelector('details.wiki-navbox')).not.toBeNull();
  });

  it('matches all anchored redirects against real rendered heading IDs (Review Focus #3)', async () => {
    const wikiDir = path.join(CONTENT_DIR, 'wiki');
    const graph = getWikiGraph(wikiDir);
    const anchoredRedirects = graph.redirects.filter((r) => r.anchor.length > 0);
    expect(anchoredRedirects.length).toBeGreaterThanOrEqual(270);

    // Render each unique target article once and collect its real rehype-slug heading IDs
    const idsByTargetSlug = new Map<string, Set<string>>();
    const uniqueTargetSlugs = [...new Set(anchoredRedirects.map((r) => r.targetSlug))];

    for (const slug of uniqueTargetSlugs) {
      const article = graph.articlesBySlug.get(slug);
      expect(article, `missing target article for slug: ${slug}`).toBeDefined();
      const absPath = path.join(wikiDir, article!.relPath);
      const raw = fs.readFileSync(absPath, 'utf8');
      const html = await renderMarkdown(raw, absPath);
      const doc = parseHtml(html);

      const ids = new Set<string>();
      for (const el of doc.querySelectorAll('[id]')) {
        const id = decodeHtmlAttr(el.getAttribute('id'));
        if (id) ids.add(id);
      }
      idsByTargetSlug.set(slug, ids);
    }

    const missing: Array<{ source: string; target: string; anchor: string }> = [];
    for (const redir of anchoredRedirects) {
      const targetIds = idsByTargetSlug.get(redir.targetSlug);
      if (!targetIds || !targetIds.has(redir.anchor)) {
        missing.push({
          source: redir.sourcePath,
          target: redir.targetSlug,
          anchor: redir.anchor,
        });
      }
    }
    expect(missing).toEqual([]);

    // Explicit spot checks for special-char / case / space / punctuation anchors
    const twilight = anchoredRedirects.find((r) => r.fromTitle === 'Twilight Splash');
    expect(twilight?.anchor).toBe('twilight-splash');
    expect(idsByTargetSlug.get(twilight!.targetSlug)?.has('twilight-splash')).toBe(true);

    const kitayama = anchoredRedirects.find((r) => r.fromTitle === '北山Studio');
    expect(kitayama?.anchor).toBe('北山-studio');
    expect(idsByTargetSlug.get(kitayama!.targetSlug)?.has('北山-studio')).toBe(true);

    const asuna = anchoredRedirects.find((r) => r.fromTitle === '一之濑明日奈');
    expect(asuna?.targetSlug).toBe('characters/千年研讨会与C&C成员');
    expect(asuna?.anchor).toBe('一之濑明日奈');
    expect(idsByTargetSlug.get(asuna!.targetSlug)?.has('一之濑明日奈')).toBe(true);

    // Sample anchor containing Chinese punctuation / enumeration comma if present, plus 4-level story anchor
    const accomplice = anchoredRedirects.find((r) => r.fromTitle === '共犯宣言');
    expect(accomplice?.anchor).toBe('新宿站月台惊魂与共犯宣言');
    expect(idsByTargetSlug.get(accomplice!.targetSlug)?.has('新宿站月台惊魂与共犯宣言')).toBe(true);

    // Corpus-wide check across all articles:
    // 1) Any link resolving to `/wiki/` or a section directory must NEVER carry a `#` fragment
    // 2) Any link resolving to `/wiki/<article>#<anchor>` must match a real rendered `[id]` on target
    const sectionDirUrls = new Set([
      '/wiki/',
      '/wiki/projects/',
      '/wiki/characters/',
      '/wiki/tech/',
      '/wiki/institutions/',
      '/wiki/stories/',
    ]);
    const deadDirectoryAnchors: Array<{ source: string; raw: string; resolved: string }> = [];
    const deadArticleAnchors: Array<{ source: string; target: string; anchor: string }> = [];

    for (const article of graph.articlesList) {
      const absPath = path.join(wikiDir, article.relPath);
      const rawBody = stripFrontmatter(fs.readFileSync(absPath, 'utf8')).replace(
        /```[\s\S]*?```/g,
        '',
      );

      for (const m of rawBody.matchAll(/(!?)\[[^\]]*\]\(([^)\s]+)\)/g)) {
        if (m[1] === '!') continue;
        const rawHref = m[2];
        const res = resolveMarkdownHref(article.relPath, rawHref, graph);
        if (!res.isWiki) continue;

        const [pathAndQuery, anchor] = res.href.split('#');
        const pathOnly = pathAndQuery.split('?')[0];

        if (sectionDirUrls.has(pathOnly)) {
          if (anchor) {
            deadDirectoryAnchors.push({
              source: article.relPath,
              raw: rawHref,
              resolved: res.href,
            });
          }
          continue;
        }

        if (anchor && res.slug) {
          let targetIds = idsByTargetSlug.get(res.slug);
          if (!targetIds) {
            const targetArt = graph.articlesBySlug.get(res.slug);
            expect(targetArt, `missing target article for ${res.slug}`).toBeDefined();
            const targetHtml = await renderMarkdown(
              fs.readFileSync(path.join(wikiDir, targetArt!.relPath), 'utf8'),
              path.join(wikiDir, targetArt!.relPath),
            );
            const targetDoc = parseHtml(targetHtml);
            targetIds = new Set<string>();
            for (const el of targetDoc.querySelectorAll('[id]')) {
              const id = decodeHtmlAttr(el.getAttribute('id'));
              if (id) targetIds.add(id);
            }
            idsByTargetSlug.set(res.slug, targetIds);
          }
          if (!targetIds.has(anchor)) {
            deadArticleAnchors.push({
              source: article.relPath,
              target: res.slug,
              anchor,
            });
          }
        }
      }
    }

    expect(deadDirectoryAnchors).toEqual([]);
    expect(deadArticleAnchors).toEqual([]);
  }, 30000);
});
