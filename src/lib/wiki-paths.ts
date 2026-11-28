import path from 'node:path';
import GithubSlugger from 'github-slugger';
import {
  SECTION_SLUG_MAP,
  normalizeLookupPath,
  normalizeSlugSegment,
  safeDecodeURIComponent,
} from '../../functions/redirect-core.mjs';
import type { WikiGraph } from './wiki-graph';

export {
  SECTION_SLUG_MAP,
  normalizeLookupPath,
  normalizeSlugSegment,
  safeDecodeURIComponent,
};

export const SECTION_ORDER = [
  'projects',
  'characters',
  'tech',
  'institutions',
  'stories',
] as const;

export const SECTION_LABEL_MAP: Record<
  string,
  { label: string; code: string; desc: string }
> = {
  projects: {
    label: '企划',
    code: '00',
    desc: '母子企划总览与世界坐标定位',
  },
  characters: {
    label: '人物',
    code: '01',
    desc: '纯扁平纪传体单人小传与次要成员群像簇',
  },
  tech: {
    label: '技术',
    code: '02',
    desc: '底层人工智能、通信网络、神秘学动力学、金融政务链与生医工程',
  },
  institutions: {
    label: '制度设计',
    code: '03',
    desc: '宪制条约、法律法规、政经制度及独立社团、团体、政党、机构与法人',
  },
  stories: {
    label: '情节故事',
    code: '04',
    desc: '多卷本断代编年史、间章衔接与衍生平行分支',
  },
};

/**
 * Normalize a heading anchor with github-slugger so redirect targets and
 * markdown links match rehype-slug 100%.
 */
export function normalizeAnchor(rawAnchor: string): string {
  const stripped = rawAnchor.replace(/^#/, '').trim();
  if (!stripped) return '';
  const decoded = safeDecodeURIComponent(stripped);
  const slugger = new GithubSlugger();
  return slugger.slug(decoded);
}

/**
 * Convert a wiki-relative markdown path (e.g. `01-人物/渡边典孝.md` or
 * `04-情节故事/西大井宇宙/渡边君的青空/03-第三阶段（2026.10–2027.02）.md`)
 * to its canonical slug without leading/trailing slashes.
 * Index `README.md` maps to `''` or `<section>`.
 */
export function relMdPathToCanonicalSlug(relMdPath: string): string {
  let cleaned = relMdPath.replace(/\\/g, '/').trim();
  cleaned = cleaned.replace(/^(\.\/)+/, '').replace(/^\/+/, '');
  if (cleaned.startsWith('src/content/wiki/')) {
    cleaned = cleaned.slice('src/content/wiki/'.length);
  } else if (cleaned.startsWith('00-wiki/')) {
    cleaned = cleaned.slice('00-wiki/'.length);
  }
  cleaned = cleaned.replace(/^\/+/, '').replace(/\/+$/, '');

  if (!cleaned || cleaned === 'README.md') {
    return '';
  }

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0) return '';

  const firstRaw = safeDecodeURIComponent(parts[0]);
  const mappedSection = SECTION_SLUG_MAP[firstRaw] ?? normalizeSlugSegment(firstRaw);

  if (parts.length === 1) {
    const stem = parts[0].endsWith('.md') ? parts[0].slice(0, -3) : parts[0];
    if (stem === 'README') return '';
    return normalizeSlugSegment(stem);
  }

  if (parts.length === 2 && parts[1] === 'README.md') {
    return mappedSection;
  }

  const rest = parts.slice(1).map((seg, idx, arr) => {
    const isLast = idx === arr.length - 1;
    const stripped = isLast && seg.endsWith('.md') ? seg.slice(0, -3) : seg;
    return normalizeSlugSegment(stripped);
  });

  if (rest.length === 1 && rest[0] === 'README') {
    return mappedSection;
  }

  return [mappedSection, ...rest].join('/');
}

/**
 * Convert a canonical slug to a trailing-slash site URL under `/wiki/`.
 */
export function canonicalSlugToUrl(slug: string): string {
  const trimmed = slug.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/wiki/${trimmed}/` : '/wiki/';
}

export interface ResolvedHref {
  href: string;
  slug?: string;
  isExternal: boolean;
  isWiki: boolean;
}

function splitHrefAndAnchor(raw: string): { pathPart: string; rawAnchor: string } {
  const hashIdx = raw.indexOf('#');
  if (hashIdx === -1) {
    return { pathPart: raw, rawAnchor: '' };
  }
  return {
    pathPart: raw.slice(0, hashIdx),
    rawAnchor: raw.slice(hashIdx + 1),
  };
}

const DIRECTORY_PROJECT_MATCHERS: Array<{ pattern: RegExp; project: string }> = [
  { pattern: /^project-sekaitree/i, project: 'Project-SEKAITREE' },
  { pattern: /^project-nova/i, project: 'Project-NOVA' },
  { pattern: /^西大井宇宙/, project: '西大井宇宙' },
  { pattern: /^永田町物语/, project: '永田町物语' },
  { pattern: /^学园都市计划/, project: '学园都市计划' },
  { pattern: /^衍生与平行分支/, project: '衍生与平行分支' },
];

function directoryUrlFromAnchor(baseUrl: string, incomingAnchor: string): string {
  if (!incomingAnchor) return baseUrl;
  for (const { pattern, project } of DIRECTORY_PROJECT_MATCHERS) {
    if (pattern.test(incomingAnchor)) {
      return `${baseUrl}?project=${project}`;
    }
  }
  return baseUrl;
}

function resolveWikiLookup(
  lookupPath: string,
  incomingAnchor: string,
  graph: WikiGraph,
): ResolvedHref {
  // 1. Direct hit on a #REDIRECT stub -> bypass redirect to canonical target
  const redirect = graph.redirectsByPath.get(lookupPath);
  if (redirect) {
    const finalAnchor = incomingAnchor || redirect.anchor;
    return {
      href: finalAnchor ? `${redirect.targetPath}#${finalAnchor}` : redirect.targetPath,
      slug: redirect.targetSlug,
      isExternal: false,
      isWiki: true,
    };
  }

  // 2. Wiki root index (directory page has no README heading IDs; map project anchor to ?project= or drop)
  if (lookupPath === '/wiki') {
    return {
      href: directoryUrlFromAnchor('/wiki/', incomingAnchor),
      isExternal: false,
      isWiki: true,
    };
  }

  const candidateSlug = lookupPath.startsWith('/wiki/')
    ? lookupPath.slice('/wiki/'.length)
    : lookupPath.replace(/^\/+/, '');

  // 3. Canonical wiki article (401 entries)
  const article = graph.articlesBySlug.get(candidateSlug);
  if (article) {
    return {
      href: incomingAnchor ? `${article.url}#${incomingAnchor}` : article.url,
      slug: article.slug,
      isExternal: false,
      isWiki: true,
    };
  }

  // 4. Section directory index (no README heading IDs -> drop anchor / map known project to ?project=)
  const url = canonicalSlugToUrl(candidateSlug);
  if (SECTION_LABEL_MAP[candidateSlug]) {
    return {
      href: directoryUrlFromAnchor(url, incomingAnchor),
      isExternal: false,
      isWiki: true,
    };
  }

  // 5. Fallback wiki URL
  return {
    href: incomingAnchor ? `${url}#${incomingAnchor}` : url,
    isExternal: false,
    isWiki: true,
  };
}

/**
 * Resolve any Markdown href (relative `.md`, absolute `/wiki/...`, external URL,
 * or in-page `#anchor`) into a normalized site URL and optional canonical wiki slug.
 */
export function resolveMarkdownHref(
  currentRelPath: string,
  rawHref: string,
  graph: WikiGraph,
): ResolvedHref {
  const trimmed = rawHref.trim();
  if (!trimmed) {
    return { href: trimmed, isExternal: false, isWiki: false };
  }

  // In-page anchor
  if (trimmed.startsWith('#')) {
    const norm = normalizeAnchor(trimmed.slice(1));
    return {
      href: norm ? `#${norm}` : trimmed,
      isExternal: false,
      isWiki: false,
    };
  }

  // External HTTP(S) links
  if (/^https?:\/\//i.test(trimmed)) {
    return { href: trimmed, isExternal: true, isWiki: false };
  }

  // Non-HTTP protocols (mailto:, tel:, javascript:, etc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return { href: trimmed, isExternal: false, isWiki: false };
  }

  const { pathPart, rawAnchor } = splitHrefAndAnchor(trimmed);
  const incomingAnchor = rawAnchor ? normalizeAnchor(rawAnchor) : '';

  // Absolute `/wiki` or `/wiki/...` links (e.g. from exported meta docs)
  if (pathPart === '/wiki' || pathPart.startsWith('/wiki/')) {
    const lookupPath = normalizeLookupPath(pathPart);
    return resolveWikiLookup(lookupPath, incomingAnchor, graph);
  }

  // Other site-absolute links (e.g. `/meta/watanabe-proposal/`, `/works/...`)
  if (pathPart.startsWith('/')) {
    return {
      href: incomingAnchor ? `${pathPart}#${incomingAnchor}` : pathPart,
      isExternal: false,
      isWiki: false,
    };
  }

  // Relative `.md` links inside wiki files
  if (pathPart.toLowerCase().endsWith('.md')) {
    let cleanCurrent = currentRelPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (cleanCurrent.startsWith('src/content/wiki/')) {
      cleanCurrent = cleanCurrent.slice('src/content/wiki/'.length);
    } else if (cleanCurrent.startsWith('00-wiki/')) {
      cleanCurrent = cleanCurrent.slice('00-wiki/'.length);
    }

    const decodedTarget = safeDecodeURIComponent(pathPart).replace(/\\/g, '/');
    const currentDir = path.posix.dirname(cleanCurrent);
    const resolvedRel = path.posix.normalize(
      currentDir === '.' ? decodedTarget : path.posix.join(currentDir, decodedTarget),
    );

    const canonicalSlug = relMdPathToCanonicalSlug(resolvedRel);
    const lookupPath = canonicalSlug ? `/wiki/${canonicalSlug}` : '/wiki';
    return resolveWikiLookup(lookupPath, incomingAnchor, graph);
  }

  return { href: trimmed, isExternal: false, isWiki: false };
}
