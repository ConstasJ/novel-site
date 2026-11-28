import fs from 'node:fs';
import path from 'node:path';
import {
  SECTION_ORDER,
  SECTION_SLUG_MAP,
  canonicalSlugToUrl,
  normalizeAnchor,
  normalizeLookupPath,
  relMdPathToCanonicalSlug,
  resolveMarkdownHref,
  safeDecodeURIComponent,
} from './wiki-paths';

export type WikiArticleType = '企划' | '人物' | '技术' | '制度设计' | '情节故事';

export interface WikiArticleMeta {
  slug: string;
  relPath: string;
  url: string;
  title: string;
  section: string;
  subPathSegments: string[];
  type: WikiArticleType;
  projects: string[];
  navbox?: string;
  isStub: boolean;
  lead: string;
  aliases: string[];
}

export interface WikiRedirectEntry {
  sourcePath: string;
  rawAliases: string[];
  targetPath: string;
  targetSlug: string;
  anchor: string;
  fromTitle: string;
}

export interface BacklinkItem {
  slug: string;
  title: string;
  url: string;
  section: string;
  projects: string[];
}

export interface WikiPreviewItem {
  t: string;
  s: string;
  p: string[];
  l: string;
  st?: 1;
}

export interface EdgeRedirectTarget {
  to: string;
  hash: string;
  from: string;
}

export interface WikiGraph {
  wikiRootDir: string;
  articlesBySlug: Map<string, WikiArticleMeta>;
  articlesList: WikiArticleMeta[];
  redirects: WikiRedirectEntry[];
  redirectsByPath: Map<string, WikiRedirectEntry>;
  backlinksBySlug: Map<string, BacklinkItem[]>;
  navboxGroups: Map<string, WikiArticleMeta[]>;
  previewsPayload: Record<string, WikiPreviewItem>;
  edgeRedirectMap: Record<string, EdgeRedirectTarget>;
  articleAliasMap: Record<string, string>;
  getRelatedFallback(slug: string): WikiArticleMeta[];
}

interface ParsedFrontmatter {
  type?: string;
  projects?: string[];
  navbox?: string;
  status?: string;
  target?: string;
}

const DEFAULT_WIKI_ROOT = path.resolve(process.cwd(), 'src/content/wiki');
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const NAVBOX_HEADING_RE = /^#{2,4}\s+Navbox\s*[·・]/m;
const FENCED_CODE_RE = /```[\s\S]*?```/g;
const MD_LINK_RE = /(!?)\[([^\]]*)\]\(([^)\s]+(?:\s+[^)]*)?)\)/g;

const graphCache = new Map<string, WikiGraph>();

function stripQuotes(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseFrontmatter(raw: string): { data: ParsedFrontmatter; body: string } {
  const match = raw.match(FRONTMATTER_RE);
  if (!match) {
    return { data: {}, body: raw };
  }

  const fmText = match[1];
  const body = raw.slice(match[0].length);
  const data: ParsedFrontmatter = {};
  const lines = fmText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;

    const key = kv[1];
    const value = kv[2].trim();

    if (key === 'projects') {
      if (value.startsWith('[') && value.endsWith(']')) {
        data.projects = value
          .slice(1, -1)
          .split(',')
          .map((item) => stripQuotes(item))
          .filter(Boolean);
      } else if (!value) {
        const items: string[] = [];
        while (i + 1 < lines.length) {
          const itemMatch = lines[i + 1].match(/^\s*-\s+(.+)$/);
          if (!itemMatch) break;
          items.push(stripQuotes(itemMatch[1]));
          i++;
        }
        data.projects = items;
      } else {
        data.projects = [stripQuotes(value)];
      }
    } else if (key === 'type') {
      data.type = stripQuotes(value);
    } else if (key === 'navbox') {
      const cleaned = stripQuotes(value);
      if (cleaned) data.navbox = cleaned;
    } else if (key === 'status') {
      data.status = stripQuotes(value);
    } else if (key === 'target') {
      data.target = stripQuotes(value);
    }
  }

  return { data, body };
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(body: string, fallbackStem: string): string {
  const m = body.match(/^#\s+(.+)$/m);
  if (!m) return fallbackStem;
  const cleaned = stripInlineMarkdown(m[1]).trim();
  return cleaned || fallbackStem;
}

function truncateLead(text: string, maxLen = 160): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen);
  // Prefer breaking at a sentence boundary between 110..160 chars
  for (let i = slice.length - 1; i >= 110; i--) {
    const ch = slice[i];
    if (ch === '。' || ch === '！' || ch === '？') {
      return slice.slice(0, i + 1);
    }
  }
  for (let i = slice.length - 1; i >= 115; i--) {
    const ch = slice[i];
    if (ch === '；' || ch === '，' || ch === ';' || ch === ',') {
      return slice.slice(0, i) + '…';
    }
  }
  return slice.slice(0, maxLen - 1).trimEnd() + '…';
}

function extractLead(body: string): string {
  const lines = body.split(/\r?\n/);
  const paragraphs: string[] = [];
  let current: string[] = [];
  let inCodeBlock = false;

  const flush = () => {
    if (current.length > 0) {
      const joined = stripInlineMarkdown(current.join(' '));
      if (joined) paragraphs.push(joined);
      current = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    // Stop at first H2 or table
    if (/^#{2,6}\s+/.test(line) || line.startsWith('|')) {
      flush();
      if (paragraphs.length > 0) break;
      continue;
    }
    // Skip H1, horizontal rule, hatnotes/blockquotes, list items before prose
    if (/^#\s+/.test(line) || /^---+$/.test(line) || line.startsWith('>')) {
      flush();
      continue;
    }
    if (!line) {
      flush();
      const combinedLen = paragraphs.reduce((sum, p) => sum + p.length, 0);
      if (combinedLen >= 100) break;
      continue;
    }
    if (/^[-*+]\s+/.test(line) && paragraphs.length > 0) {
      break;
    }
    current.push(line);
  }
  flush();

  const rawLead = paragraphs.join(' ').trim();
  return truncateLead(rawLead, 160);
}

function stripNavboxSection(body: string): string {
  const match = body.match(NAVBOX_HEADING_RE);
  if (!match || match.index === undefined) return body;
  return body.slice(0, match.index);
}

function collectMarkdownFiles(dir: string, baseDir = dir): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full, baseDir));
    } else if (entry.name.endsWith('.md')) {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  results.sort();
  return results;
}

function sectionRank(section: string): number {
  const idx = SECTION_ORDER.indexOf(section as (typeof SECTION_ORDER)[number]);
  return idx === -1 ? 99 : idx;
}

function compareArticles(a: WikiArticleMeta, b: WikiArticleMeta): number {
  const secDiff = sectionRank(a.section) - sectionRank(b.section);
  if (secDiff !== 0) return secDiff;
  return a.title.localeCompare(b.title, 'zh-Hans-CN');
}

export function clearWikiGraphCache(): void {
  graphCache.clear();
}

export function getWikiGraph(wikiRootDir?: string): WikiGraph {
  const resolvedRoot = path.resolve(wikiRootDir ?? DEFAULT_WIKI_ROOT);
  const cached = graphCache.get(resolvedRoot);
  if (cached) return cached;

  const files = collectMarkdownFiles(resolvedRoot);
  const articlesBySlug = new Map<string, WikiArticleMeta>();
  const articleBodiesBySlug = new Map<string, string>();
  const redirects: WikiRedirectEntry[] = [];
  const redirectsByPath = new Map<string, WikiRedirectEntry>();
  const edgeRedirectMap: Record<string, EdgeRedirectTarget> = {};

  interface RawRedirectFile {
    relPath: string;
    target: string;
  }
  const rawRedirects: RawRedirectFile[] = [];

  // Pass 1: parse all files, populate articles and collect raw redirects
  for (const relPath of files) {
    const absPath = path.join(resolvedRoot, relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const { data, body } = parseFrontmatter(raw);

    if (data.type === 'index') continue;

    if (data.type === 'redirect') {
      if (data.target) {
        rawRedirects.push({ relPath, target: data.target });
      }
      continue;
    }

    const articleType = data.type as WikiArticleType | undefined;
    if (!articleType) continue;

    const slug = relMdPathToCanonicalSlug(relPath);
    const slugParts = slug.split('/');
    const section = slugParts[0] ?? 'projects';
    const subPathSegments = slugParts.slice(1, -1);
    const stem = path.posix.basename(relPath, '.md');
    const title = extractTitle(body, stem);
    const lead = extractLead(body);
    const url = canonicalSlugToUrl(slug);

    const meta: WikiArticleMeta = {
      slug,
      relPath,
      url,
      title,
      section,
      subPathSegments,
      type: articleType,
      projects: data.projects ?? [],
      navbox: data.navbox,
      isStub: data.status === 'stub',
      lead,
      aliases: [],
    };

    articlesBySlug.set(slug, meta);
    articleBodiesBySlug.set(slug, body);
  }

  // Pass 2: resolve all 616 redirects and attach aliases to target articles
  for (const { relPath, target } of rawRedirects) {
    const sourceSlug = relMdPathToCanonicalSlug(relPath);
    const sourcePath = `/wiki/${sourceSlug}`;
    const fromTitle = path.posix.basename(relPath, '.md');

    const hashIdx = target.indexOf('#');
    const targetPathRaw = hashIdx === -1 ? target : target.slice(0, hashIdx);
    const rawAnchor = hashIdx === -1 ? '' : target.slice(hashIdx + 1);

    const decodedTargetPath = safeDecodeURIComponent(targetPathRaw).replace(/\\/g, '/');
    const sourceDir = path.posix.dirname(relPath);
    const resolvedTargetRel = path.posix.normalize(
      sourceDir === '.' ? decodedTargetPath : path.posix.join(sourceDir, decodedTargetPath),
    );
    const targetSlug = relMdPathToCanonicalSlug(resolvedTargetRel);
    const targetPath = canonicalSlugToUrl(targetSlug);
    const anchor = rawAnchor ? normalizeAnchor(rawAnchor) : '';

    // Build raw alias variants (original Chinese section dir & un-hyphenated space forms)
    const rawAliases = new Set<string>();
    const relNoExt = relPath.endsWith('.md') ? relPath.slice(0, -3) : relPath;
    const legacyChinesePath = `/wiki/${relNoExt}`;
    if (legacyChinesePath !== sourcePath) {
      rawAliases.add(legacyChinesePath);
    }
    const relParts = relNoExt.split('/');
    if (relParts.length >= 2 && SECTION_SLUG_MAP[relParts[0]]) {
      const spacePath = `/wiki/${SECTION_SLUG_MAP[relParts[0]]}/${relParts.slice(1).join('/')}`;
      if (spacePath !== sourcePath) {
        rawAliases.add(spacePath);
      }
    }

    const entry: WikiRedirectEntry = {
      sourcePath,
      rawAliases: [...rawAliases],
      targetPath,
      targetSlug,
      anchor,
      fromTitle,
    };

    redirects.push(entry);
    redirectsByPath.set(sourcePath, entry);
    for (const aliasPath of entry.rawAliases) {
      const normAlias = normalizeLookupPath(aliasPath);
      if (!redirectsByPath.has(normAlias)) {
        redirectsByPath.set(normAlias, entry);
      }
    }

    edgeRedirectMap[sourcePath] = {
      to: targetPath,
      hash: anchor,
      from: fromTitle,
    };

    const targetArticle = articlesBySlug.get(targetSlug);
    if (targetArticle && fromTitle !== targetArticle.title && !targetArticle.aliases.includes(fromTitle)) {
      targetArticle.aliases.push(fromTitle);
    }
  }

  // Sort aliases & articlesList deterministically
  const articlesList = [...articlesBySlug.values()].sort(compareArticles);
  for (const art of articlesList) {
    art.aliases.sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  }

  // Pass 3: build Navbox groups (45 groups)
  const navboxGroups = new Map<string, WikiArticleMeta[]>();
  for (const art of articlesList) {
    if (!art.navbox) continue;
    let group = navboxGroups.get(art.navbox);
    if (!group) {
      group = [];
      navboxGroups.set(art.navbox, group);
    }
    group.push(art);
  }

  // Pass 4: build previews payload and canonical article/index alias map for edge fallback
  const previewsPayload: Record<string, WikiPreviewItem> = {};
  const articleAliasMap: Record<string, string> = {
    '/wiki': '/wiki/',
  };
  for (const secSlug of SECTION_ORDER) {
    articleAliasMap[`/wiki/${secSlug}`] = `/wiki/${secSlug}/`;
  }
  for (const art of articlesList) {
    const item: WikiPreviewItem = {
      t: art.title,
      s: art.section,
      p: art.projects,
      l: art.lead,
    };
    if (art.isStub) {
      item.st = 1;
    }
    previewsPayload[art.slug] = item;
    articleAliasMap[`/wiki/${art.slug}`] = art.url;
  }

  const backlinksBySlug = new Map<string, BacklinkItem[]>();

  // Helper graph object so Pass 5 can reuse resolveMarkdownHref
  const graph: WikiGraph = {
    wikiRootDir: resolvedRoot,
    articlesBySlug,
    articlesList,
    redirects,
    redirectsByPath,
    backlinksBySlug,
    navboxGroups,
    previewsPayload,
    edgeRedirectMap,
    articleAliasMap,
    getRelatedFallback(slug: string): WikiArticleMeta[] {
      const current = articlesBySlug.get(slug);
      if (!current) return [];

      const currentProjects = new Set(current.projects);
      const sameSectionSameProject = articlesList.filter(
        (a) =>
          a.section === current.section &&
          a.projects.some((p) => currentProjects.has(p)),
      );
      if (sameSectionSameProject.length > 1) {
        return sameSectionSameProject;
      }

      // Widen within the same section (prioritize Project-SEKAITREE base entries first, cap at 12)
      const sameSectionOthers = articlesList
        .filter((a) => a.section === current.section && a.slug !== current.slug)
        .sort((a, b) => {
          const aBase = a.projects.includes('Project-SEKAITREE') ? 0 : 1;
          const bBase = b.projects.includes('Project-SEKAITREE') ? 0 : 1;
          if (aBase !== bBase) return aBase - bBase;
          return a.title.localeCompare(b.title, 'zh-Hans-CN');
        })
        .slice(0, 11);

      return [current, ...sameSectionOthers];
    },
  };

  // Pass 5: compute Backlinks excluding Navbox sections and code fences
  const backlinkSets = new Map<string, Map<string, BacklinkItem>>();
  for (const source of articlesList) {
    const rawBody = articleBodiesBySlug.get(source.slug) ?? '';
    const cleanBody = stripNavboxSection(rawBody).replace(FENCED_CODE_RE, '');

    MD_LINK_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = MD_LINK_RE.exec(cleanBody)) !== null) {
      // Skip image links `![...](...)`
      if (match[1] === '!') continue;
      const rawTarget = match[3].trim().split(/\s+/)[0];
      if (!rawTarget) continue;

      const resolved = resolveMarkdownHref(source.relPath, rawTarget, graph);
      if (!resolved.isWiki || !resolved.slug) continue;
      if (resolved.slug === source.slug) continue;
      if (!articlesBySlug.has(resolved.slug)) continue;

      let targetMap = backlinkSets.get(resolved.slug);
      if (!targetMap) {
        targetMap = new Map<string, BacklinkItem>();
        backlinkSets.set(resolved.slug, targetMap);
      }
      if (!targetMap.has(source.slug)) {
        targetMap.set(source.slug, {
          slug: source.slug,
          title: source.title,
          url: source.url,
          section: source.section,
          projects: source.projects,
        });
      }
    }
  }

  for (const [targetSlug, itemMap] of backlinkSets.entries()) {
    const sorted = [...itemMap.values()].sort((a, b) => {
      const secDiff = sectionRank(a.section) - sectionRank(b.section);
      if (secDiff !== 0) return secDiff;
      return a.title.localeCompare(b.title, 'zh-Hans-CN');
    });
    backlinksBySlug.set(targetSlug, sorted);
  }

  graphCache.set(resolvedRoot, graph);
  return graph;
}
