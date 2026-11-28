import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import WikiFilterDirectory from '../src/components/WikiFilterDirectory.vue';

export interface FilterItemFixture {
  slug: string;
  title: string;
  url: string;
  section: string;
  type: string;
  projects: string[];
  navbox?: string;
  isStub: boolean;
  aliases: string[];
}

const SAMPLE_ITEMS: FilterItemFixture[] = [
  {
    slug: 'projects/西大井宇宙',
    title: '西大井宇宙',
    url: '/wiki/projects/西大井宇宙/',
    section: 'projects',
    type: '企划',
    projects: ['Project-SEKAITREE', '西大井宇宙'],
    navbox: '企划总览',
    isStub: false,
    aliases: ['EH-0001', 'EH-01'],
  },
  {
    slug: 'characters/渡边典孝',
    title: '渡边典孝',
    url: '/wiki/characters/渡边典孝/',
    section: 'characters',
    type: '人物',
    projects: ['西大井宇宙', '永田町物语', '学园都市计划'],
    navbox: '西大井核心圈',
    isStub: false,
    aliases: ['渡边P'],
  },
  {
    slug: 'characters/山田瑞月',
    title: '山田瑞月',
    url: '/wiki/characters/山田瑞月/',
    section: 'characters',
    type: '人物',
    projects: ['西大井宇宙', '永田町物语'],
    navbox: '西大井核心圈',
    isStub: false,
    aliases: ['堀江由贵'],
  },
  {
    slug: 'characters/纯永田町小作品',
    title: '纯永田町小作品',
    url: '/wiki/characters/纯永田町小作品/',
    section: 'characters',
    type: '人物',
    projects: ['永田町物语'],
    navbox: '永田町政界',
    isStub: true,
    aliases: ['国会配角'],
  },
  {
    slug: 'tech/西大井宇宙/西大井校园数字系统',
    title: '西大井校园数字系统',
    url: '/wiki/tech/西大井宇宙/西大井校园数字系统/',
    section: 'tech',
    type: '技术',
    projects: ['西大井宇宙'],
    navbox: undefined,
    isStub: true,
    aliases: [],
  },
];

describe('WikiFilterDirectory', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/wiki/');
  });

  it('filters by multi-select project intersection (AND semantics)', async () => {
    const wrapper = mount(WikiFilterDirectory, {
      props: {
        items: SAMPLE_ITEMS,
        showSectionFilter: true,
      },
    });

    expect(wrapper.findAll('[data-testid="wiki-item-card"]')).toHaveLength(5);

    await wrapper.get('[data-testid="project-filter-西大井宇宙"]').trigger('click');
    expect(wrapper.findAll('[data-testid="wiki-item-card"]')).toHaveLength(4);

    await wrapper.get('[data-testid="project-filter-永田町物语"]').trigger('click');
    const titles = wrapper
      .findAll('[data-testid="wiki-item-title"]')
      .map((node) => node.text().trim());

    expect(titles).toEqual(['渡边典孝', '山田瑞月']);
  });

  it('supports stub tri-state filter: all / hide / only', async () => {
    const wrapper = mount(WikiFilterDirectory, {
      props: {
        items: SAMPLE_ITEMS,
      },
    });

    // Default: all (5 items)
    expect(wrapper.findAll('[data-testid="wiki-item-card"]')).toHaveLength(5);

    // Hide stubs -> 3 non-stub items
    await wrapper.get('[data-testid="stub-hide"]').trigger('click');
    expect(wrapper.findAll('[data-testid="wiki-item-card"]')).toHaveLength(3);

    // Only stubs -> 2 stub items
    await wrapper.get('[data-testid="stub-only"]').trigger('click');
    const stubTitles = wrapper
      .findAll('[data-testid="wiki-item-title"]')
      .map((node) => node.text().trim());
    expect(stubTitles).toEqual(['纯永田町小作品', '西大井校园数字系统']);

    // Back to all -> 5 items
    await wrapper.get('[data-testid="stub-all"]').trigger('click');
    expect(wrapper.findAll('[data-testid="wiki-item-card"]')).toHaveLength(5);
  });

  it('matches target articles when searching by redirect aliases like 堀江由贵 or EH-0001', async () => {
    const wrapper = mount(WikiFilterDirectory, {
      props: {
        items: SAMPLE_ITEMS,
      },
    });

    const input = wrapper.get('[data-testid="filter-keyword"]');

    await input.setValue('堀江由贵');
    let titles = wrapper
      .findAll('[data-testid="wiki-item-title"]')
      .map((node) => node.text().trim());
    expect(titles).toEqual(['山田瑞月']);

    await input.setValue('eh-0001');
    titles = wrapper
      .findAll('[data-testid="wiki-item-title"]')
      .map((node) => node.text().trim());
    expect(titles).toEqual(['西大井宇宙']);
  });

  it('filters by navbox group and initializes selected project from URL query ?project=...', async () => {
    window.history.replaceState(
      {},
      '',
      `/wiki/?project=${encodeURIComponent('永田町物语')}`,
    );

    const wrapper = mount(WikiFilterDirectory, {
      props: {
        items: SAMPLE_ITEMS,
      },
    });
    await wrapper.vm.$nextTick();

    // Initialized with project=永田町物语 -> 3 items
    let titles = wrapper
      .findAll('[data-testid="wiki-item-title"]')
      .map((node) => node.text().trim());
    expect(titles).toEqual(['渡边典孝', '山田瑞月', '纯永田町小作品']);

    // Narrow down by navbox group
    await wrapper.get('[data-testid="navbox-select"]').setValue('西大井核心圈');
    titles = wrapper
      .findAll('[data-testid="wiki-item-title"]')
      .map((node) => node.text().trim());
    expect(titles).toEqual(['渡边典孝', '山田瑞月']);
  });
});
