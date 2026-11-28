<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = withDefaults(
  defineProps<{
    targetSelector?: string;
  }>(),
  {
    targetSelector: '',
  }
);

type ReaderSize = 'sm' | 'md' | 'lg';
type ReaderFont = 'sans' | 'serif';
type ReaderTheme = 'light' | 'sepia' | 'dark';
type ReaderIndent = 'on' | 'off';

function getInitialPreference<T extends string>(key: string, valid: T[], fallback: T): T {
  if (typeof localStorage !== 'undefined') {
    const val = localStorage.getItem(key) as T | null;
    if (val && valid.includes(val)) return val;
  }
  return fallback;
}

// Initialize with SSR-safe defaults so initial hydration matches server HTML (0 mismatch).
// Actual persisted preferences are synced in onMounted (while NovelLayout's inline script
// already pre-applied data-reader-* to the container before first paint to prevent FOUC).
const currentSize = ref<ReaderSize>('md');
const currentFont = ref<ReaderFont>('sans');
const currentTheme = ref<ReaderTheme>('light');
const currentIndent = ref<ReaderIndent>('on');

function getTargetElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  if (props.targetSelector) {
    return document.querySelector(props.targetSelector);
  }
  return document.documentElement;
}

function applyAttributes() {
  const el = getTargetElement();
  if (!el) return;

  el.setAttribute('data-reader-size', currentSize.value);
  el.setAttribute('data-reader-font', currentFont.value);
  el.setAttribute('data-reader-theme', currentTheme.value);
  el.setAttribute('data-reader-indent', currentIndent.value);
}

function setSize(size: ReaderSize) {
  currentSize.value = size;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('sekaitree-reader-size', size);
  }
  applyAttributes();
}

function setFont(font: ReaderFont) {
  currentFont.value = font;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('sekaitree-reader-font', font);
  }
  applyAttributes();
}

function setTheme(theme: ReaderTheme) {
  currentTheme.value = theme;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('sekaitree-reader-theme', theme);
  }
  applyAttributes();
}

function toggleIndent() {
  currentIndent.value = currentIndent.value === 'on' ? 'off' : 'on';
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('sekaitree-reader-indent', currentIndent.value);
  }
  applyAttributes();
}

onMounted(() => {
  currentSize.value = getInitialPreference('sekaitree-reader-size', ['sm', 'md', 'lg'], 'md');
  currentFont.value = getInitialPreference('sekaitree-reader-font', ['sans', 'serif'], 'sans');
  currentTheme.value = getInitialPreference('sekaitree-reader-theme', ['light', 'sepia', 'dark'], 'light');
  currentIndent.value = getInitialPreference('sekaitree-reader-indent', ['on', 'off'], 'on');
  applyAttributes();
});
</script>

<template>
  <div class="novel-reader-controls flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs border rounded-lg bg-[var(--bg-subtle)] border-[var(--border-subtle)]">
    <!-- 字号 -->
    <div class="flex items-center gap-1">
      <span class="text-[var(--text-muted)] mr-1">字号</span>
      <button
        type="button"
        data-test-size="sm"
        :class="['control-btn px-2 py-1 rounded transition-colors', currentSize === 'sm' ? 'active bg-[var(--brand-accent)] text-white font-medium' : 'hover:bg-[var(--border-subtle)] text-[var(--text-primary)]']"
        @click="setSize('sm')"
      >
        小
      </button>
      <button
        type="button"
        data-test-size="md"
        :class="['control-btn px-2 py-1 rounded transition-colors', currentSize === 'md' ? 'active bg-[var(--brand-accent)] text-white font-medium' : 'hover:bg-[var(--border-subtle)] text-[var(--text-primary)]']"
        @click="setSize('md')"
      >
        中
      </button>
      <button
        type="button"
        data-test-size="lg"
        :class="['control-btn px-2 py-1 rounded transition-colors', currentSize === 'lg' ? 'active bg-[var(--brand-accent)] text-white font-medium' : 'hover:bg-[var(--border-subtle)] text-[var(--text-primary)]']"
        @click="setSize('lg')"
      >
        大
      </button>
    </div>

    <!-- 字体 -->
    <div class="flex items-center gap-1">
      <span class="text-[var(--text-muted)] mr-1">字体</span>
      <button
        type="button"
        data-test-font="sans"
        :class="['control-btn px-2 py-1 rounded transition-colors', currentFont === 'sans' ? 'active bg-[var(--brand-accent)] text-white font-medium' : 'hover:bg-[var(--border-subtle)] text-[var(--text-primary)]']"
        @click="setFont('sans')"
      >
        黑体
      </button>
      <button
        type="button"
        data-test-font="serif"
        :class="['control-btn px-2 py-1 rounded font-serif transition-colors', currentFont === 'serif' ? 'active bg-[var(--brand-accent)] text-white font-medium' : 'hover:bg-[var(--border-subtle)] text-[var(--text-primary)]']"
        @click="setFont('serif')"
      >
        宋体
      </button>
    </div>

    <!-- 纸色/主题 -->
    <div class="flex items-center gap-1">
      <span class="text-[var(--text-muted)] mr-1">背景</span>
      <button
        type="button"
        data-test-theme="light"
        :class="['control-btn px-2 py-1 rounded transition-colors border', currentTheme === 'light' ? 'active border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]' : 'border-[var(--border-subtle)]', 'bg-white text-slate-800']"
        title="明亮纯白"
        @click="setTheme('light')"
      >
        白
      </button>
      <button
        type="button"
        data-test-theme="sepia"
        :class="['control-btn px-2 py-1 rounded transition-colors border', currentTheme === 'sepia' ? 'active border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]' : 'border-[#E4D8C5]', 'bg-[#F6F1E7] text-[#2C2621]']"
        title="暖纸护眼"
        @click="setTheme('sepia')"
      >
        纸
      </button>
      <button
        type="button"
        data-test-theme="dark"
        :class="['control-btn px-2 py-1 rounded transition-colors border', currentTheme === 'dark' ? 'active border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]' : 'border-slate-700', 'bg-[#181614] text-[#D5CEBE]']"
        title="暗色夜间"
        @click="setTheme('dark')"
      >
        夜
      </button>
    </div>

    <!-- 首行缩进 -->
    <div class="flex items-center gap-1">
      <button
        type="button"
        data-test-indent
        :class="['control-btn px-2.5 py-1 rounded transition-colors border border-[var(--border-subtle)]', currentIndent === 'on' ? 'bg-[var(--brand-accent)] text-white' : 'hover:bg-[var(--border-subtle)] text-[var(--text-primary)]']"
        :title="currentIndent === 'on' ? '当前：首行缩进开启' : '当前：首行缩进关闭'"
        @click="toggleIndent"
      >
        {{ currentIndent === 'on' ? '缩进: 开' : '缩进: 关' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.control-btn {
  cursor: pointer;
  user-select: none;
}
</style>
