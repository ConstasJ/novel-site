import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import SearchModal from '../src/components/SearchModal.vue';

describe('SearchModal', () => {
  let headerEl: HTMLElement;
  let mountHost: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers();
    headerEl = document.createElement('header');
    headerEl.id = 'site-header';
    headerEl.innerHTML = '<nav>Project-SEKAITREE 百科</nav>';
    document.body.prepend(headerEl);

    mountHost = document.createElement('div');
    document.body.appendChild(mountHost);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    headerEl.remove();
    mountHost.remove();
  });

  it('renders without <Teleport> so body <header> stays intact and never flashes empty state while indexes cold-load', async () => {
    let resolveAliases!: (value: unknown) => void;
    let resolvePreviews!: (value: unknown) => void;

    const fetchMock = vi.fn((url: string) => {
      if (url === '/data/wiki-aliases.json') {
        return new Promise((resolve) => {
          resolveAliases = resolve;
        });
      }
      return new Promise((resolve) => {
        resolvePreviews = resolve;
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(SearchModal, { attachTo: mountHost });

    // Body <header> is completely untouched
    expect(document.getElementById('site-header')).not.toBeNull();
    expect(wrapper.find('.search-modal-host').exists()).toBe(true);

    // Open search modal via global event (triggers cold-start index loading)
    window.dispatchEvent(new CustomEvent('open-search'));
    await wrapper.vm.$nextTick();

    const input = wrapper.get('input[type="text"]');
    await input.setValue('堀江由贵');
    await wrapper.vm.$nextTick();

    // While debounce / cold-load is in flight: must show loading, NEVER flash "未找到"
    expect(wrapper.find('[data-testid="search-loading"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="search-empty"]').exists()).toBe(false);

    // Advance past 160ms debounce while fetches are still pending
    await vi.advanceTimersByTimeAsync(200);
    await flushPromises();
    expect(wrapper.find('[data-testid="search-loading"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="search-empty"]').exists()).toBe(false);

    // Resolve alias & preview JSON artifacts
    resolveAliases({
      ok: true,
      json: async () => ({
        aliases: {
          '堀江由贵': { raw: '堀江由贵', slugs: ['characters/渡边典孝'] },
        },
      }),
    });
    resolvePreviews({
      ok: true,
      json: async () => ({
        'characters/渡边典孝': {
          t: '渡边典孝',
          s: 'characters',
          p: ['西大井宇宙'],
          l: '核心主角',
        },
      }),
    });

    vi.useRealTimers();
    await vi.waitFor(async () => {
      await flushPromises();
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-testid="search-loading"]').exists()).toBe(false);
    });

    // Results automatically populate with alias hit and header is still intact
    expect(wrapper.find('[data-testid="search-empty"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('渡边典孝');
    expect(wrapper.text()).toContain('别名命中');
    expect(document.getElementById('site-header')).not.toBeNull();

    wrapper.unmount();
  });
});
