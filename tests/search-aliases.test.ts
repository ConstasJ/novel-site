import { describe, it, expect } from 'vitest';
import { matchAliases, type AliasIndexPayload, type PreviewItemLike } from '../src/lib/search-aliases';

describe('search-aliases matchAliases', () => {
  const aliasIndex: AliasIndexPayload = {
    aliases: {
      '堀江由贵': ['characters/渡边典孝'],
      '渡边p': ['characters/渡边典孝'],
      'eh-0001': ['projects/西大井宇宙'],
      'eh-01': ['projects/西大井宇宙'],
      'eh-0055': ['projects/永田町物语'],
      'hy-0001': ['projects/学园都市计划'],
      '超能力开发': ['institutions/学园都市计划/统括理事会'],
    },
  };

  const previews: Record<string, PreviewItemLike> = {
    'characters/渡边典孝': {
      t: '渡边典孝',
      s: '01-人物',
      p: ['西大井宇宙', '永田町物语', '学园都市计划'],
      l: '本作核心主人公，西大井高中学生会副会长...',
    },
    'projects/西大井宇宙': {
      t: '西大井宇宙',
      s: '00-企划',
      p: ['西大井宇宙'],
      l: 'Project-SEKAITREE 母宇宙世界之一...',
    },
    'projects/永田町物语': {
      t: '永田町物语',
      s: '00-企划',
      p: ['永田町物语'],
      l: '现代日本政经改革世界线...',
    },
    'projects/学园都市计划': {
      t: '学园都市计划',
      s: '00-企划',
      p: ['学园都市计划'],
      l: '多法则复合世界...',
    },
    'institutions/学园都市计划/统括理事会': {
      t: '统括理事会',
      s: '03-制度设计',
      p: ['学园都市计划'],
      l: '学园都市最高权力中枢...',
    },
  };

  it('matches 堀江由贵 directly to 渡边典孝 as exact match', () => {
    const hits = matchAliases('堀江由贵', aliasIndex, previews);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].slug).toBe('characters/渡边典孝');
    expect(hits[0].title).toBe('渡边典孝');
    expect(hits[0].matchedAlias).toBe('堀江由贵');
  });

  it('matches EH-0001 case-insensitively and puts 西大井宇宙 at first place', () => {
    const hitsUpper = matchAliases('EH-0001', aliasIndex, previews);
    expect(hitsUpper.length).toBeGreaterThan(0);
    expect(hitsUpper[0].slug).toBe('projects/西大井宇宙');
    expect(hitsUpper[0].title).toBe('西大井宇宙');

    const hitsLower = matchAliases('eh-0001', aliasIndex, previews);
    expect(hitsLower[0].slug).toBe('projects/西大井宇宙');
  });

  it('matches 渡边P case-insensitively with 渡边典孝 at first place', () => {
    const hits = matchAliases('渡边p', aliasIndex, previews);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].slug).toBe('characters/渡边典孝');
  });

  it('handles prefix match: EH-00 matches 西大井宇宙 and 永田町物语', () => {
    const hits = matchAliases('eh-00', aliasIndex, previews);
    expect(hits.map((h) => h.title)).toContain('西大井宇宙');
    expect(hits.map((h) => h.title)).toContain('永田町物语');
  });

  it('returns empty array when no alias matches or query is whitespace', () => {
    expect(matchAliases('不存在的别名xyz', aliasIndex, previews)).toEqual([]);
    expect(matchAliases('   ', aliasIndex, previews)).toEqual([]);
    expect(matchAliases('', aliasIndex, previews)).toEqual([]);
  });
});
