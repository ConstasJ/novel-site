import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SECTION_LABEL_MAP,
  SECTION_SLUG_MAP,
  canonicalSlugToUrl,
  normalizeLookupPath,
  normalizeSlugSegment,
  relMdPathToCanonicalSlug,
  resolveMarkdownHref,
} from '../src/lib/wiki-paths';
import {
  SECTION_SLUG_MAP as EDGE_SECTION_SLUG_MAP,
  normalizeLookupPath as edgeNormalizeLookupPath,
  normalizeSlugSegment as edgeNormalizeSlugSegment,
} from '../functions/redirect-core.mjs';
import { getWikiGraph } from '../src/lib/wiki-graph';

const WIKI_DIR = path.resolve(process.cwd(), 'src/content/wiki');
const MANIFEST_PATH = path.resolve(process.cwd(), 'src/content/_export-manifest.json');

function collectMarkdownFiles(dir: string, baseDir = dir): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full, baseDir));
    } else if (entry.name.endsWith('.md')) {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

describe('wiki-paths', () => {
  it('exposes the five section mappings and labels', () => {
    expect(SECTION_SLUG_MAP).toBe(EDGE_SECTION_SLUG_MAP);
    expect(normalizeLookupPath).toBe(edgeNormalizeLookupPath);
    expect(normalizeSlugSegment).toBe(edgeNormalizeSlugSegment);
    expect(SECTION_SLUG_MAP).toEqual({
      '00-企划': 'projects',
      '01-人物': 'characters',
      '02-技术': 'tech',
      '03-制度设计': 'institutions',
      '04-情节故事': 'stories',
    });
    expect(Object.keys(SECTION_LABEL_MAP)).toEqual([
      'projects',
      'characters',
      'tech',
      'institutions',
      'stories',
    ]);
  });

  it('maps all real wiki markdown files with zero slug collisions', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    const files = collectMarkdownFiles(WIKI_DIR);
    expect(files.length).toBe(manifest.counts.wiki);
    expect(files.length).toBeGreaterThanOrEqual(1000);

    const seen = new Map<string, string>();
    const collisions: Array<{ slug: string; a: string; b: string }> = [];
    let deepCount = 0;

    for (const rel of files) {
      if (rel.split('/').length >= 4) deepCount++;
      const slug = relMdPathToCanonicalSlug(rel);
      if (seen.has(slug)) {
        collisions.push({ slug, a: seen.get(slug)!, b: rel });
      } else {
        seen.set(slug, rel);
      }
    }

    expect(deepCount).toBeGreaterThanOrEqual(20);
    expect(collisions).toEqual([]);
  });

  it('normalizes spaces, %20, &, ·, and full-width quotes identically to export_public_site.py', () => {
    expect(normalizeSlugSegment('W&F Entertainment')).toBe('W&F-Entertainment');
    expect(normalizeSlugSegment('W&F%20Entertainment')).toBe('W&F-Entertainment');
    expect(normalizeSlugSegment('AI Universal Runtime')).toBe('AI-Universal-Runtime');
    expect(normalizeSlugSegment('亚雷斯塔·克劳利')).toBe('亚雷斯塔·克劳利');
    expect(normalizeSlugSegment('千年研讨会与C&C成员')).toBe('千年研讨会与C&C成员');
    expect(normalizeSlugSegment('“天网”')).toBe('“天网”');
  });

  it('maps index READMEs, 4-level stories, and special filenames to canonical URLs', () => {
    expect(relMdPathToCanonicalSlug('README.md')).toBe('');
    expect(canonicalSlugToUrl(relMdPathToCanonicalSlug('README.md'))).toBe('/wiki/');

    expect(relMdPathToCanonicalSlug('00-wiki/00-企划/README.md')).toBe('projects');
    expect(canonicalSlugToUrl(relMdPathToCanonicalSlug('00-wiki/00-企划/README.md'))).toBe(
      '/wiki/projects/',
    );

    const wfSlug = relMdPathToCanonicalSlug('03-制度设计/学园都市计划/W&F Entertainment.md');
    expect(wfSlug).toBe('institutions/学园都市计划/W&F-Entertainment');
    expect(canonicalSlugToUrl(wfSlug)).toBe('/wiki/institutions/学园都市计划/W&F-Entertainment/');

    const deepSlug = relMdPathToCanonicalSlug(
      '04-情节故事/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）.md',
    );
    expect(deepSlug).toBe('stories/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）');
    expect(canonicalSlugToUrl(deepSlug)).toBe(
      '/wiki/stories/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）/',
    );
  });

  it('resolves relative %20 links, redirect stubs, and /wiki/ absolute redirect links to canonical targets', () => {
    const graph = getWikiGraph(WIKI_DIR);

    // Relative link with %20
    const wfRes = resolveMarkdownHref(
      '01-人物/渡边典孝.md',
      '../03-制度设计/学园都市计划/W&F%20Entertainment.md',
      graph,
    );
    expect(wfRes.isExternal).toBe(false);
    expect(wfRes.isWiki).toBe(true);
    expect(wfRes.href).toBe('/wiki/institutions/学园都市计划/W&F-Entertainment/');
    expect(wfRes.slug).toBe('institutions/学园都市计划/W&F-Entertainment');

    // Relative link to redirect stub with anchor
    const asunaRes = resolveMarkdownHref('01-人物/渡边典孝.md', './一之濑明日奈.md', graph);
    expect(asunaRes.href).toBe('/wiki/characters/千年研讨会与C&C成员/#一之濑明日奈');
    expect(asunaRes.slug).toBe('characters/千年研讨会与C&C成员');

    // Absolute /wiki/ link in meta doc pointing to a #REDIRECT stub
    const metaRedirRes = resolveMarkdownHref(
      'meta/watanabe-proposal.md',
      '/wiki/stories/西大井宇宙/共犯宣言/',
      graph,
    );
    expect(metaRedirRes.isWiki).toBe(true);
    expect(metaRedirRes.href).toBe(
      '/wiki/stories/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）/#新宿站月台惊魂与共犯宣言',
    );
    expect(metaRedirRes.slug).toBe(
      'stories/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）',
    );

    // External link
    const extRes = resolveMarkdownHref(
      '01-人物/渡边典孝.md',
      'https://zh.wikipedia.org/wiki/Test',
      graph,
    );
    expect(extRes.isExternal).toBe(true);
    expect(extRes.isWiki).toBe(false);
    expect(extRes.href).toBe('https://zh.wikipedia.org/wiki/Test');

    // Section README anchor links must NEVER produce dead `#...` fragments on directory pages;
    // known project anchors map cleanly to `?project=<项目>` filter queries
    const gakuenChars = resolveMarkdownHref(
      '00-企划/学园都市计划.md',
      '../01-人物/README.md#学园都市计划（123 篇）',
      graph,
    );
    expect(gakuenChars.href).not.toContain('#');
    expect(gakuenChars.href).toBe('/wiki/characters/?project=学园都市计划');
    expect(gakuenChars.slug).toBeUndefined();

    const nagatachoInst = resolveMarkdownHref(
      '00-企划/永田町物语.md',
      '../03-制度设计/README.md#永田町物语eh-0055',
      graph,
    );
    expect(nagatachoInst.href).not.toContain('#');
    expect(nagatachoInst.href).toBe('/wiki/institutions/?project=永田町物语');

    // Non-project anchors on section/root directories are dropped cleanly
    const rootReadme = resolveMarkdownHref('00-企划/西大井宇宙.md', '../README.md#五维百科总览', graph);
    expect(rootReadme.href).toBe('/wiki/');
    expect(rootReadme.href).not.toContain('#');

    const unknownSectionAnchor = resolveMarkdownHref(
      '00-企划/西大井宇宙.md',
      '../01-人物/README.md#其他索引',
      graph,
    );
    expect(unknownSectionAnchor.href).toBe('/wiki/characters/');
    expect(unknownSectionAnchor.href).not.toContain('#');
  });
});
