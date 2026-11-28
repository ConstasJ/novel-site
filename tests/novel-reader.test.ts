import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { mount } from '@vue/test-utils';
import NovelReaderControls from '../src/components/NovelReaderControls.vue';

class MemoryStorage {
  private store: Record<string, string> = {};
  getItem(key: string) {
    return this.store[key] ?? null;
  }
  setItem(key: string, value: string) {
    this.store[key] = String(value);
  }
  removeItem(key: string) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

describe('NovelReaderControls', () => {
  beforeAll(() => {
    if (typeof window !== 'undefined' && (!window.localStorage || !window.localStorage.clear)) {
      const storage = new MemoryStorage();
      Object.defineProperty(window, 'localStorage', {
        value: storage,
        writable: true,
      });
      Object.defineProperty(globalThis, 'localStorage', {
        value: storage,
        writable: true,
      });
    }
  });

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-reader-size');
    document.documentElement.removeAttribute('data-reader-font');
    document.documentElement.removeAttribute('data-reader-theme');
    document.documentElement.removeAttribute('data-reader-indent');
  });

  it('updates data-reader-* attributes on target container or root and persists to localStorage', async () => {
    const wrapper = mount(NovelReaderControls);

    // Initial state check (defaults)
    expect(document.documentElement.getAttribute('data-reader-size')).toBe('md');
    expect(document.documentElement.getAttribute('data-reader-font')).toBe('sans');
    expect(document.documentElement.getAttribute('data-reader-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-reader-indent')).toBe('on');

    // Change font size to lg
    const lgBtn = wrapper.find('[data-test-size="lg"]');
    expect(lgBtn.exists()).toBe(true);
    await lgBtn.trigger('click');
    expect(document.documentElement.getAttribute('data-reader-size')).toBe('lg');
    expect(localStorage.getItem('sekaitree-reader-size')).toBe('lg');

    // Change font to serif
    const serifBtn = wrapper.find('[data-test-font="serif"]');
    expect(serifBtn.exists()).toBe(true);
    await serifBtn.trigger('click');
    expect(document.documentElement.getAttribute('data-reader-font')).toBe('serif');
    expect(localStorage.getItem('sekaitree-reader-font')).toBe('serif');

    // Change theme to sepia
    const sepiaBtn = wrapper.find('[data-test-theme="sepia"]');
    expect(sepiaBtn.exists()).toBe(true);
    await sepiaBtn.trigger('click');
    expect(document.documentElement.getAttribute('data-reader-theme')).toBe('sepia');
    expect(localStorage.getItem('sekaitree-reader-theme')).toBe('sepia');

    // Toggle indent to off
    const indentBtn = wrapper.find('[data-test-indent]');
    expect(indentBtn.exists()).toBe(true);
    await indentBtn.trigger('click');
    expect(document.documentElement.getAttribute('data-reader-indent')).toBe('off');
    expect(localStorage.getItem('sekaitree-reader-indent')).toBe('off');
  });

  it('restores preferences from localStorage on mount', () => {
    localStorage.setItem('sekaitree-reader-size', 'sm');
    localStorage.setItem('sekaitree-reader-font', 'serif');
    localStorage.setItem('sekaitree-reader-theme', 'dark');
    localStorage.setItem('sekaitree-reader-indent', 'off');

    const wrapper = mount(NovelReaderControls);

    expect(document.documentElement.getAttribute('data-reader-size')).toBe('sm');
    expect(document.documentElement.getAttribute('data-reader-font')).toBe('serif');
    expect(document.documentElement.getAttribute('data-reader-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-reader-indent')).toBe('off');

    // Check active states in UI
    expect(wrapper.find('[data-test-size="sm"]').classes()).toContain('active');
    expect(wrapper.find('[data-test-font="serif"]').classes()).toContain('active');
    expect(wrapper.find('[data-test-theme="dark"]').classes()).toContain('active');
  });

  it('supports custom targetSelector', async () => {
    const div = document.createElement('div');
    div.id = 'novel-content';
    document.body.appendChild(div);

    const wrapper = mount(NovelReaderControls, {
      props: {
        targetSelector: '#novel-content',
      },
    });

    expect(div.getAttribute('data-reader-size')).toBe('md');
    await wrapper.find('[data-test-size="lg"]').trigger('click');
    expect(div.getAttribute('data-reader-size')).toBe('lg');

    document.body.removeChild(div);
  });
});
