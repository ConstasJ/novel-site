import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getWikiGraph } from '../src/lib/wiki-graph';

const WIKI_DIR = path.resolve(process.cwd(), 'src/content/wiki');
const MANIFEST_PATH = path.resolve(process.cwd(), 'src/content/_export-manifest.json');

function scanWikiCorpusStats(wikiDir: string) {
  let expectedArticles = 0;
  let expectedRedirects = 0;
  let expectedAnchored = 0;
  let expectedIndexes = 0;
  const navboxes = new Set<string>();

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const raw = fs.readFileSync(full, 'utf8');
        const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)?.[1] ?? '';
        const type = fm.match(/^type:\s*(.+)$/m)?.[1]?.trim() ?? '';
        if (type === 'index') {
          expectedIndexes++;
        } else if (type === 'redirect') {
          expectedRedirects++;
          const target = fm.match(/^target:\s*(.+)$/m)?.[1]?.trim() ?? '';
          if (target.includes('#')) {
            expectedAnchored++;
          }
        } else {
          expectedArticles++;
          const navbox = fm.match(/^navbox:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '');
          if (navbox) {
            navboxes.add(navbox);
          }
        }
      }
    }
  }

  walk(wikiDir);
  return {
    expectedArticles,
    expectedRedirects,
    expectedAnchored,
    expectedIndexes,
    expectedNavboxes: navboxes.size,
  };
}

describe('wiki-graph', () => {
  it('builds complete singleton graph with exact corpus counts', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    const stats = scanWikiCorpusStats(WIKI_DIR);
    expect(stats.expectedArticles + stats.expectedRedirects + stats.expectedIndexes).toBe(
      manifest.counts.wiki,
    );

    const graph = getWikiGraph(WIKI_DIR);
    expect(stats.expectedArticles).toBeGreaterThanOrEqual(400);
    expect(graph.articlesList.length).toBe(stats.expectedArticles);
    expect(graph.articlesBySlug.size).toBe(stats.expectedArticles);

    expect(stats.expectedRedirects).toBeGreaterThanOrEqual(600);
    expect(graph.redirects.length).toBe(stats.expectedRedirects);
    expect(Object.keys(graph.edgeRedirectMap).length).toBe(stats.expectedRedirects);

    const anchoredCount = graph.redirects.filter((r) => r.anchor.length > 0).length;
    expect(stats.expectedAnchored).toBeGreaterThanOrEqual(270);
    expect(anchoredCount).toBe(stats.expectedAnchored);

    expect(stats.expectedNavboxes).toBeGreaterThanOrEqual(45);
    expect(graph.navboxGroups.size).toBe(stats.expectedNavboxes);
    expect(Object.keys(graph.previewsPayload).length).toBe(stats.expectedArticles);
  });

  it('extracts clean plain-text lead and redirect aliases for 渡边典孝', () => {
    const graph = getWikiGraph(WIKI_DIR);
    const watanabe = graph.articlesBySlug.get('characters/渡边典孝');
    expect(watanabe).toBeDefined();
    expect(watanabe!.title).toBe('渡边典孝');
    expect(watanabe!.section).toBe('characters');
    expect(watanabe!.lead.length).toBeGreaterThanOrEqual(80);
    expect(watanabe!.lead.length).toBeLessThanOrEqual(180);
    // Must not contain raw Markdown formatting markers
    expect(watanabe!.lead).not.toMatch(/\*\*|`|\[[^\]]+\]\([^)]+\)|^#/);
    expect(watanabe!.aliases.length).toBeGreaterThan(0);
    expect(watanabe!.aliases).toContain('堀江由贵');
  });

  it('excludes Navbox-only links from backlinks to prevent group noise', () => {
    const graph = getWikiGraph(WIKI_DIR);
    // 三原彩花 shares Navbox · 西大井核心圈 with 加藤百合子, but has no body link to 加藤百合子
    const katoBacklinks = graph.backlinksBySlug.get('characters/加藤百合子') ?? [];
    const sourceSlugs = new Set(katoBacklinks.map((item) => item.slug));
    expect(sourceSlugs.has('characters/三原彩花')).toBe(false);

    // Meanwhile 渡边典孝 DOES link to 加藤百合子 in prose / see-also or vice versa; check genuine body backlink
    const watanabeBacklinks = graph.backlinksBySlug.get('characters/渡边典孝') ?? [];
    const watanabeSources = new Set(watanabeBacklinks.map((item) => item.slug));
    expect(watanabeSources.has('projects/西大井宇宙')).toBe(true);
    // Self-links must never appear
    expect(watanabeSources.has('characters/渡边典孝')).toBe(false);
  });

  it('handles the sole no-navbox article 西大井校园数字系统 with a non-empty fallback list', () => {
    const graph = getWikiGraph(WIKI_DIR);
    const solo = graph.articlesBySlug.get('tech/西大井宇宙/西大井校园数字系统');
    expect(solo).toBeDefined();
    expect(solo!.navbox).toBeUndefined();
    expect(solo!.isStub).toBe(true);

    const fallback = graph.getRelatedFallback(solo!.slug);
    expect(fallback.length).toBeGreaterThan(1);
    expect(fallback.some((item) => item.slug === solo!.slug)).toBe(true);
    expect(fallback.every((item) => item.section === 'tech')).toBe(true);
  });
});
