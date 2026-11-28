import { describe, it, expect } from 'vitest';
import {
  matchAliases,
  filterAliasHits,
  type AliasIndexPayload,
  type PreviewItemLike,
} from '../src/lib/search-aliases';
import { getWikiGraph } from '../src/lib/wiki-graph';
import { buildAliasesPayload } from '../src/integrations/wiki-artifacts';

describe('search-aliases matchAliases & filterAliasHits', () => {
  // 使用真实英文 section slug：'projects' | 'characters' | 'tech' | 'institutions' | 'stories'
  const aliasIndex: AliasIndexPayload = {
    aliases: {
      '堀江由贵': { raw: '堀江由贵', slugs: ['characters/渡边典孝'] },
      '渡边p': { raw: '渡边P', slugs: ['characters/渡边典孝'] },
      'eh-0001': { raw: 'EH-0001', slugs: ['projects/西大井宇宙'] },
      'eh-01': { raw: 'EH-01', slugs: ['projects/西大井宇宙'] },
      'eh-0055': { raw: 'EH-0055', slugs: ['projects/永田町物语'] },
      'hy-0001': { raw: 'HY-0001', slugs: ['projects/学园都市计划'] },
      '超能力开发': { raw: '超能力开发', slugs: ['institutions/学园都市计划/统括理事会'] },
    },
  };

  const previews: Record<string, PreviewItemLike> = {
    'characters/渡边典孝': {
      t: '渡边典孝',
      s: 'characters',
      p: ['西大井宇宙', '永田町物语', '学园都市计划'],
      l: '本作核心主人公，西大井高中学生会副会长...',
    },
    'projects/西大井宇宙': {
      t: '西大井宇宙',
      s: 'projects',
      p: ['西大井宇宙'],
      l: 'Project-SEKAITREE 母宇宙世界之一...',
    },
    'projects/永田町物语': {
      t: '永田町物语',
      s: 'projects',
      p: ['永田町物语'],
      l: '现代日本政经改革世界线...',
    },
    'projects/学园都市计划': {
      t: '学园都市计划',
      s: 'projects',
      p: ['学园都市计划'],
      l: '多法则复合世界...',
    },
    'institutions/学园都市计划/统括理事会': {
      t: '统括理事会',
      s: 'institutions',
      p: ['学园都市计划'],
      l: '学园都市最高权力中枢...',
    },
  };

  it('matches 堀江由贵 directly to 渡边典孝 with correct Chinese type and original case', () => {
    const hits = matchAliases('堀江由贵', aliasIndex, previews);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].slug).toBe('characters/渡边典孝');
    expect(hits[0].title).toBe('渡边典孝');
    expect(hits[0].matchedAlias).toBe('堀江由贵');
    expect(hits[0].type).toBe('人物');
  });

  it('matches EH-0001 case-insensitively and preserves original uppercase casing', () => {
    const hitsUpper = matchAliases('EH-0001', aliasIndex, previews);
    expect(hitsUpper.length).toBeGreaterThan(0);
    expect(hitsUpper[0].slug).toBe('projects/西大井宇宙');
    expect(hitsUpper[0].title).toBe('西大井宇宙');
    expect(hitsUpper[0].matchedAlias).toBe('EH-0001');
    expect(hitsUpper[0].type).toBe('企划');

    const hitsLower = matchAliases('eh-0001', aliasIndex, previews);
    expect(hitsLower[0].slug).toBe('projects/西大井宇宙');
    expect(hitsLower[0].matchedAlias).toBe('EH-0001');
  });

  it('matches 渡边p case-insensitively with 渡边P original casing', () => {
    const hits = matchAliases('渡边p', aliasIndex, previews);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].slug).toBe('characters/渡边典孝');
    expect(hits[0].matchedAlias).toBe('渡边P');
  });

  it('filterAliasHits correctly filters by type and project', () => {
    const hits = matchAliases('渡边p', aliasIndex, previews);
    expect(hits.length).toBe(1);

    // type === '人物' -> 保留
    const filteredPerson = filterAliasHits(hits, { type: '人物' });
    expect(filteredPerson.length).toBe(1);

    // type === '技术' -> 过滤掉
    const filteredTech = filterAliasHits(hits, { type: '技术' });
    expect(filteredTech.length).toBe(0);

    // project === '西大井宇宙' -> 保留
    const filteredProj = filterAliasHits(hits, { project: '西大井宇宙' });
    expect(filteredProj.length).toBe(1);

    // project === '未知企划' -> 过滤掉
    const filteredWrongProj = filterAliasHits(hits, { project: '未知企划' });
    expect(filteredWrongProj.length).toBe(0);
  });

  it('matches against real wiki graph and generated aliases payload', () => {
    const graph = getWikiGraph();
    const realAliasPayload = buildAliasesPayload(graph);

    // 1. 堀江由贵 -> characters/渡边典孝
    const horieHits = matchAliases('堀江由贵', realAliasPayload, graph.previewsPayload);
    expect(horieHits.length).toBeGreaterThan(0);
    expect(horieHits[0].slug).toBe('characters/渡边典孝');
    expect(horieHits[0].title).toBe('渡边典孝');
    expect(horieHits[0].type).toBe('人物');

    // 2. EH-0001 -> projects/西大井宇宙
    const ehHits = matchAliases('EH-0001', realAliasPayload, graph.previewsPayload);
    expect(ehHits.length).toBeGreaterThan(0);
    expect(ehHits[0].slug).toBe('projects/西大井宇宙');
    expect(ehHits[0].title).toBe('西大井宇宙');
    expect(ehHits[0].type).toBe('企划');
  });
});
