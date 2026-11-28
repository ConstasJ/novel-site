export interface AliasPayloadItem {
  raw: string;
  slugs: string[];
}

export interface AliasIndexPayload {
  aliases: Record<string, string[] | AliasPayloadItem>;
}

export interface PreviewItemLike {
  t: string;
  s: string; // 'projects' | 'characters' | 'tech' | 'institutions' | 'stories'
  p: string[];
  l: string;
  st?: 1;
}

export interface MatchedAliasResult {
  slug: string;
  title: string;
  url: string;
  matchedAlias: string;
  section: string;
  type: string;
  projects: string[];
  isStub?: boolean;
}

export const SECTION_SLUG_TO_TYPE: Record<string, string> = {
  projects: '企划',
  characters: '人物',
  tech: '技术',
  institutions: '制度设计',
  stories: '情节故事',
  // 兼顾历史中文板块标识兜底
  '00-企划': '企划',
  '01-人物': '人物',
  '02-技术': '技术',
  '03-制度设计': '制度设计',
  '04-情节故事': '情节故事',
};

/**
 * 转义 HTML 特殊字符，防止 XSS
 */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * 别名索引匹配规则：
 * 1. 规范化输入 query（trim，toLowerCase）
 * 2. 依次匹配：精确匹配 (exact) > 前缀匹配 (prefix) > 子串匹配 (contains)
 * 3. 结果去重（同一 slug 仅保留最高优先级命中的别名）
 */
export function matchAliases(
  rawQuery: string,
  aliasIndex: AliasIndexPayload | null | undefined,
  previews: Record<string, PreviewItemLike> | null | undefined
): MatchedAliasResult[] {
  if (!rawQuery || !aliasIndex?.aliases || !previews) {
    return [];
  }

  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const exactMatches: Array<{ rawAlias: string; slug: string }> = [];
  const prefixMatches: Array<{ rawAlias: string; slug: string }> = [];
  const substringMatches: Array<{ rawAlias: string; slug: string }> = [];

  for (const [keyLower, val] of Object.entries(aliasIndex.aliases)) {
    const rawAlias = typeof val === 'object' && val !== null && 'raw' in val ? (val as AliasPayloadItem).raw : keyLower;
    const slugs = typeof val === 'object' && val !== null && 'slugs' in val ? (val as AliasPayloadItem).slugs : (val as string[]);

    if (!Array.isArray(slugs)) continue;

    if (keyLower === query) {
      for (const slug of slugs) {
        exactMatches.push({ rawAlias, slug });
      }
    } else if (keyLower.startsWith(query)) {
      for (const slug of slugs) {
        prefixMatches.push({ rawAlias, slug });
      }
    } else if (keyLower.includes(query)) {
      for (const slug of slugs) {
        substringMatches.push({ rawAlias, slug });
      }
    }
  }

  // 排序与去重：精确 > 前缀 > 子串
  const seenSlugs = new Set<string>();
  const results: MatchedAliasResult[] = [];

  const addCandidate = (item: { rawAlias: string; slug: string }) => {
    if (seenSlugs.has(item.slug)) return;
    const preview = previews[item.slug];
    if (!preview) return;

    seenSlugs.add(item.slug);
    const itemType = SECTION_SLUG_TO_TYPE[preview.s] || preview.s;

    results.push({
      slug: item.slug,
      title: preview.t,
      url: `/wiki/${item.slug}/`,
      matchedAlias: item.rawAlias,
      section: preview.s,
      type: itemType,
      projects: preview.p || [],
      isStub: Boolean(preview.st),
    });
  };

  for (const m of exactMatches) addCandidate(m);
  for (const m of prefixMatches) addCandidate(m);
  for (const m of substringMatches) addCandidate(m);

  return results;
}

/**
 * 根据类型与企划条件过滤别名命中项
 */
export function filterAliasHits(
  hits: MatchedAliasResult[],
  filters: { type?: string; project?: string }
): MatchedAliasResult[] {
  return hits.filter((hit) => {
    if (filters.type && filters.type !== 'all' && hit.type !== filters.type) {
      return false;
    }
    if (filters.project && filters.project !== 'all' && !hit.projects.includes(filters.project)) {
      return false;
    }
    return true;
  });
}
