import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import HoverPreviewPopover, { clearPreviewCache } from '../src/components/HoverPreviewPopover.vue';

const MOCK_PREVIEWS = {
  'characters/渡边典孝': {
    t: '渡边典孝',
    s: 'characters',
    p: ['西大井宇宙', '永田町物语'],
    l: '渡边典孝是西大井宇宙的核心主人公之一，曾任学生会要职并活跃于跨世界线舞台。',
  },
  'tech/西大井宇宙/西大井校园数字系统': {
    t: '西大井校园数字系统',
    s: 'tech',
    p: ['西大井宇宙'],
    l: '西大井高中部署的校园综合数字化教务与门禁通信平台。',
    st: 1,
  },
};

function dispatchPointer(el: Element, type: string, pointerType: string, relatedTarget?: Node | null) {
  const evt = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(evt, 'pointerType', { value: pointerType });
  if (relatedTarget !== undefined) {
    Object.defineProperty(evt, 'relatedTarget', { value: relatedTarget });
  }
  el.dispatchEvent(evt);
}

describe('HoverPreviewPopover', () => {
  let container: HTMLDivElement;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    clearPreviewCache();

    container = document.createElement('div');
    container.id = 'wiki-article-body';
    container.innerHTML = `
      <p>
        <a id="link-watanabe" href="/wiki/characters/渡边典孝/" data-wiki-slug="characters/渡边典孝">渡边典孝</a>
        <a id="link-stub" href="/wiki/tech/西大井宇宙/西大井校园数字系统/" data-wiki-slug="tech/西大井宇宙/西大井校园数字系统">西大井校园数字系统</a>
      </p>
    `;
    document.body.appendChild(container);

    fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => MOCK_PREVIEWS,
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    container.remove();
  });

  it('does not fetch or show popover when pointer leaves before 260ms', async () => {
    const wrapper = mount(HoverPreviewPopover, {
      attachTo: document.body,
    });

    const link = container.querySelector('#link-watanabe')!;
    dispatchPointer(link, 'pointerenter', 'mouse');
    await vi.advanceTimersByTimeAsync(200);
    dispatchPointer(link, 'pointerleave', 'mouse');
    await vi.advanceTimersByTimeAsync(200);
    await flushPromises();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="hover-preview-card"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it('fetches previews lazily after >=260ms and reuses in-memory cache on subsequent hovers', async () => {
    const wrapper = mount(HoverPreviewPopover, {
      attachTo: document.body,
    });

    const link1 = container.querySelector('#link-watanabe')!;
    dispatchPointer(link1, 'pointerenter', 'mouse');
    await vi.advanceTimersByTimeAsync(260);
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/data/wiki-previews.json');

    const card = wrapper.get('[data-testid="hover-preview-card"]');
    expect(card.text()).toContain('渡边典孝');
    expect(card.text()).toContain('西大井宇宙');
    expect(card.text()).toContain('西大井宇宙的核心主人公之一');
    expect(card.text()).not.toContain('小作品');

    // Leave first link and hover second (stub) link
    dispatchPointer(link1, 'pointerleave', 'mouse');
    await vi.advanceTimersByTimeAsync(200);

    const link2 = container.querySelector('#link-stub')!;
    dispatchPointer(link2, 'pointerenter', 'mouse');
    await vi.advanceTimersByTimeAsync(260);
    await flushPromises();

    // Still only 1 fetch call due to in-memory cache
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const card2 = wrapper.get('[data-testid="hover-preview-card"]');
    expect(card2.text()).toContain('西大井校园数字系统');
    expect(card2.text()).toContain('小作品');

    wrapper.unmount();
  });

  it('ignores touch pointer events completely', async () => {
    const wrapper = mount(HoverPreviewPopover, {
      attachTo: document.body,
    });

    const link = container.querySelector('#link-watanabe')!;
    dispatchPointer(link, 'pointerenter', 'touch');
    await vi.advanceTimersByTimeAsync(500);
    await flushPromises();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="hover-preview-card"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it('keeps popover open when pointer moves between nested child elements inside the same anchor', async () => {
    container.innerHTML = `
      <p>
        <a id="link-nested" href="/wiki/characters/渡边典孝/" data-wiki-slug="characters/渡边典孝">
          <strong id="nested-strong">渡边典孝</strong>
        </a>
      </p>
    `;

    const wrapper = mount(HoverPreviewPopover, {
      attachTo: document.body,
    });

    const link = container.querySelector('#link-nested')!;
    const strong = container.querySelector('#nested-strong')!;

    dispatchPointer(link, 'pointerenter', 'mouse');
    await vi.advanceTimersByTimeAsync(260);
    await flushPromises();
    expect(wrapper.find('[data-testid="hover-preview-card"]').exists()).toBe(true);

    // Moving from nested <strong> back onto parent <a> must NOT dismiss the popover
    dispatchPointer(strong, 'pointerleave', 'mouse', link);
    dispatchPointer(link, 'pointerenter', 'mouse', strong);
    await vi.advanceTimersByTimeAsync(200);
    await flushPromises();

    expect(wrapper.find('[data-testid="hover-preview-card"]').exists()).toBe(true);

    // Truly leaving the anchor (relatedTarget outside <a>) dismisses after 120ms
    dispatchPointer(link, 'pointerleave', 'mouse', document.body);
    await vi.advanceTimersByTimeAsync(150);
    await flushPromises();
    expect(wrapper.find('[data-testid="hover-preview-card"]').exists()).toBe(false);

    wrapper.unmount();
  });
});
