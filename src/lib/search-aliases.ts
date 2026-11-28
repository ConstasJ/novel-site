export interface AliasIndexPayload {
  aliases: Record<string, string[]>;
}

export interface PreviewItemLike {
  t: string;
  s: string;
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
  projects: string[];
  isStub?: boolean;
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

  const exactMatches: Array<{ alias: string; slug: string }> = [];
  const prefixMatches: Array<{ alias: string; slug: string }> = [];
  const substringMatches: Array<{ alias: string; slug: string }> = [];

  for (const [aliasLower, slugs] of Object.entries(aliasIndex.aliases)) {
    if (aliasLower === query) {
      for (const slug of slugs) {
        exactMatches.push({ alias: aliasLower, slug });
      }
    } else if (aliasLower.startsWith(query)) {
      for (const slug of slugs) {
        prefixMatches.push({ alias: aliasLower, slug });
      }
    } else if (aliasLower.includes(query)) {
      for (const slug of slugs) {
        substringMatches.push({ alias: aliasLower, slug });
      }
    }
  }

  // 排序与去重：精确 > 前缀 > 子串
  const seenSlugs = new Set<string>();
  const results: MatchedAliasResult[] = [];

  const addCandidate = (item: { alias: string; slug: string }) => {
    if (seenSlugs.has(item.slug)) return;
    const preview = previews[item.slug];
    if (!preview) return;

    seenSlugs.add(item.slug);
    results.push({
      slug: item.slug,
      title: preview.t,
      url: `/wiki/${item.slug}/`,
      matchedAlias: item.alias,
      section: preview.s,
      projects: preview.p || [],
      isStub: Boolean(preview.st),
    });
  };

  for (const m of exactMatches) addCandidate(m);
  for (const m of prefixMatches) addCandidate(m);
  for (const m of substringMatches) addCandidate(m);

  return results;
}
