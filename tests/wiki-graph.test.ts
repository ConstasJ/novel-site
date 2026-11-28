import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getWikiGraph } from '../src/lib/wiki-graph';

const WIKI_DIR = path.resolve(process.cwd(), 'src/content/wiki');

describe('wiki-graph', () => {
  it('builds complete singleton graph with exact corpus counts', () => {
    const graph = getWikiGraph(WIKI_DIR);
    expect(graph.articlesList.length).toBe(401);
    expect(graph.articlesBySlug.size).toBe(401);
    expect(graph.redirects.length).toBe(616);
    expect(Object.keys(graph.edgeRedirectMap).length).toBe(616);

    const anchoredCount = graph.redirects.filter((r) => r.anchor.length > 0).length;
    expect(anchoredCount).toBe(274);
    expect(graph.navboxGroups.size).toBe(45);
    expect(Object.keys(graph.previewsPayload).length).toBe(401);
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
