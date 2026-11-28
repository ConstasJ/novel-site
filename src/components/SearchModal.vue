<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, watch } from 'vue';
import {
  matchAliases,
  filterAliasHits,
  escapeHtml,
  type AliasIndexPayload,
  type PreviewItemLike,
} from '../lib/search-aliases';

interface PagefindSearchResult {
  id: string;
  url: string;
  data: () => Promise<{
    url: string;
    excerpt: string;
    meta: {
      title?: string;
      image?: string;
      [key: string]: any;
    };
    sub_results?: Array<{
      title: string;
      url: string;
      excerpt: string;
    }>;
    filters?: {
      type?: string[];
      project?: string[];
      [key: string]: string[] | undefined;
    };
  }>;
}

interface LoadedResultItem {
  id: string;
  url: string;
  title: string;
  excerpt: string;
  type?: string;
  projects?: string[];
  isAliasHit?: boolean;
  matchedAlias?: string;
}

const isOpen = ref(false);
const searchQuery = ref('');
const selectedType = ref<string>('all');
const selectedProject = ref<string>('all');
const results = ref<LoadedResultItem[]>([]);
const isSearching = ref(false);
const isIndexLoading = ref(false);
const devWarning = ref('');
const activeIndex = ref(0);

const inputRef = ref<HTMLInputElement | null>(null);
const resultsContainerRef = ref<HTMLDivElement | null>(null);

let pagefindInstance: any = null;
let pagefindInitPromise: Promise<any> | null = null;
let aliasIndexCache: AliasIndexPayload | null = null;
let previewsCache: Record<string, PreviewItemLike> | null = null;
let artifactsInitPromise: Promise<void> | null = null;
let indexesInitPromise: Promise<any> | null = null;
let indexesReady = false;
let searchSeq = 0;

const TYPE_OPTIONS = [
  { value: 'all', label: '全部类型' },
  { value: '人物', label: '人物' },
  { value: '技术', label: '技术' },
  { value: '制度设计', label: '制度设计' },
  { value: '情节故事', label: '情节故事' },
  { value: '企划', label: '企划' },
  { value: '作品', label: '作品' },
  { value: '企划原典', label: '企划原典' },
];

const PROJECT_OPTIONS = [
  { value: 'all', label: '全部企划' },
  { value: 'Project-SEKAITREE', label: 'SEKAITREE' },
  { value: '西大井宇宙', label: '西大井宇宙' },
  { value: '永田町物语', label: '永田町物语' },
  { value: '学园都市计划', label: '学园都市计划' },
  { value: 'Project-NOVA', label: 'Project-NOVA' },
  { value: '衍生与平行分支', label: '衍生分支' },
];

async function loadArtifacts(): Promise<void> {
  if (aliasIndexCache && previewsCache) return;
  if (artifactsInitPromise) return artifactsInitPromise;

  artifactsInitPromise = (async () => {
    try {
      const [aliasRes, prevRes] = await Promise.all([
        fetch('/data/wiki-aliases.json'),
        fetch('/data/wiki-previews.json'),
      ]);
      if (aliasRes.ok) {
        aliasIndexCache = await aliasRes.json();
      }
      if (prevRes.ok) {
        previewsCache = await prevRes.json();
      }
    } catch (e) {
      console.warn('Failed to load wiki alias/preview artifacts in search modal:', e);
    } finally {
      artifactsInitPromise = null;
    }
  })();

  return artifactsInitPromise;
}

async function initPagefind(): Promise<any> {
  if (pagefindInstance) return pagefindInstance;
  if (pagefindInitPromise) return pagefindInitPromise;

  pagefindInitPromise = (async () => {
    try {
      const pagefindPath = '/pagefind/pagefind.js';
      const pf = await import(/* @vite-ignore */ pagefindPath);
      if (pf && typeof pf.init === 'function') {
        await pf.init();
      }
      pagefindInstance = pf;
      devWarning.value = '';
      return pf;
    } catch {
      devWarning.value =
        '当前处于开发环境或尚未生成搜索索引，请先运行 pnpm run build 或使用 pnpm run preview 体验全文检索。';
      return null;
    }
  })();

  return pagefindInitPromise;
}

async function ensureIndexesLoaded(): Promise<any> {
  if (indexesReady) return pagefindInstance;
  if (indexesInitPromise) return indexesInitPromise;

  isIndexLoading.value = true;
  indexesInitPromise = (async () => {
    try {
      const [, pf] = await Promise.all([loadArtifacts(), initPagefind()]);
      indexesReady = true;
      return pf;
    } finally {
      isIndexLoading.value = false;
      indexesInitPromise = null;
    }
  })();

  return indexesInitPromise;
}

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

async function executeSearch() {
  const query = searchQuery.value.trim();
  const seq = ++searchSeq;

  if (!query) {
    results.value = [];
    isSearching.value = false;
    activeIndex.value = 0;
    return;
  }

  isSearching.value = true;

  // Ensure both alias index and Pagefind are ready before computing results
  const pf = await ensureIndexesLoaded();
  if (seq !== searchSeq) return;

  // 1. 尝试别名匹配置顶
  const rawAliasHits = matchAliases(query, aliasIndexCache, previewsCache);
  const aliasHits = filterAliasHits(rawAliasHits, {
    type: selectedType.value,
    project: selectedProject.value,
  });
  const aliasResults: LoadedResultItem[] = [];
  const seenUrls = new Set<string>();

  for (const hit of aliasHits) {
    seenUrls.add(hit.url);
    const escapedAlias = escapeHtml(hit.matchedAlias);
    aliasResults.push({
      id: hit.slug,
      url: hit.url,
      title: hit.title,
      excerpt: `（别名命中：<mark class="font-semibold">${escapedAlias}</mark>）`,
      type: hit.type,
      projects: hit.projects,
      isAliasHit: true,
      matchedAlias: hit.matchedAlias,
    });
  }

  // 2. Pagefind 全文检索
  const pagefindLoaded: LoadedResultItem[] = [];

  if (pf && typeof pf.search === 'function') {
    try {
      const filters: Record<string, any> = {};
      if (selectedType.value !== 'all') {
        filters.type = selectedType.value;
      }
      if (selectedProject.value !== 'all') {
        filters.project = selectedProject.value;
      }

      let searchResponse = await pf.search(query, {
        filters: Object.keys(filters).length > 0 ? filters : undefined,
      });

      // CJK Intl.Segmenter 重试分词策略：若 0 条结果且包含 CJK 字符，尝试按词切分并以空格连接
      if (
        (!searchResponse || searchResponse.results.length === 0) &&
        typeof Intl !== 'undefined' &&
        Intl.Segmenter &&
        /[\u4e00-\u9fa5]/.test(query)
      ) {
        try {
          const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
          const words = Array.from(segmenter.segment(query))
            .map((s) => s.segment.trim())
            .filter((w) => w.length > 0);
          if (words.length > 1) {
            const segmentedQuery = words.join(' ');
            const retryResp = await pf.search(segmentedQuery, {
              filters: Object.keys(filters).length > 0 ? filters : undefined,
            });
            if (retryResp && retryResp.results.length > 0) {
              searchResponse = retryResp;
            }
          }
        } catch {
          // ignore
        }
      }

      if (seq !== searchSeq) return;

      if (searchResponse && Array.isArray(searchResponse.results)) {
        const rawItems: PagefindSearchResult[] = searchResponse.results.slice(0, 20);
        const loaded = await Promise.all(
          rawItems.map(async (item) => {
            const data = await item.data();
            return {
              id: item.id || data.url,
              url: data.url,
              title: data.meta?.title || '未命名词条',
              excerpt: data.excerpt || '',
              type: data.filters?.type?.[0],
              projects: data.filters?.project,
            };
          }),
        );

        if (seq !== searchSeq) return;

        for (const item of loaded) {
          if (!seenUrls.has(item.url)) {
            seenUrls.add(item.url);
            pagefindLoaded.push(item);
          }
        }
      }
    } catch (e) {
      console.error('Pagefind search error:', e);
    }
  }

  if (seq !== searchSeq) return;

  // 合并结果：别名置顶 + Pagefind 检索
  results.value = [...aliasResults, ...pagefindLoaded];
  activeIndex.value = 0;
  isSearching.value = false;
}

watch([searchQuery, selectedType, selectedProject], () => {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }

  if (!searchQuery.value.trim()) {
    searchSeq++;
    results.value = [];
    isSearching.value = false;
    activeIndex.value = 0;
    return;
  }

  // Enter searching state immediately during debounce so empty-state never flashes
  isSearching.value = true;
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null;
    executeSearch();
  }, 160);
});

function openModal() {
  isOpen.value = true;
  void ensureIndexesLoaded().then(() => {
    if (isOpen.value && searchQuery.value.trim() && results.value.length === 0 && !isSearching.value) {
      void executeSearch();
    }
  });
  nextTick(() => {
    inputRef.value?.focus();
    inputRef.value?.select();
  });
}

function closeModal() {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  searchSeq++;
  isOpen.value = false;
  isSearching.value = false;
  searchQuery.value = '';
  results.value = [];
  activeIndex.value = 0;
}

function handleKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    if (isOpen.value) {
      closeModal();
    } else {
      openModal();
    }
    return;
  }

  if (e.key === '/' && !isOpen.value) {
    const activeEl = document.activeElement;
    const isEditing =
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        (activeEl as HTMLElement).isContentEditable);
    if (!isEditing) {
      e.preventDefault();
      openModal();
      return;
    }
  }

  if (!isOpen.value) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    closeModal();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (results.value.length > 0) {
      activeIndex.value = (activeIndex.value + 1) % results.value.length;
      scrollToActive();
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (results.value.length > 0) {
      activeIndex.value = (activeIndex.value - 1 + results.value.length) % results.value.length;
      scrollToActive();
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (results.value.length > 0 && results.value[activeIndex.value]) {
      navigateTo(results.value[activeIndex.value].url);
    }
  }
}

function scrollToActive() {
  nextTick(() => {
    if (!resultsContainerRef.value) return;
    const activeEl = resultsContainerRef.value.querySelector('.result-item.is-active') as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  });
}

function navigateTo(url: string) {
  closeModal();
  if (typeof window !== 'undefined') {
    window.location.href = url;
  }
}

function handleCustomOpenEvent() {
  openModal();
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown);
    window.addEventListener('open-search', handleCustomOpenEvent);
  }
});

onUnmounted(() => {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
    window.removeEventListener('open-search', handleCustomOpenEvent);
  }
});
</script>

<template>
  <!-- Rendered directly inside <body> in BaseLayout without <Teleport> so Astro+Vue SSR hydration never touches <header> -->
  <div class="search-modal-host">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-4 bg-black/50 backdrop-blur-xs transition-opacity"
      @click.self="closeModal"
    >
      <div
        class="w-full max-w-2xl bg-[var(--bg-page)] border border-[var(--border-subtle)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] text-[var(--text-primary)]"
        role="dialog"
        aria-modal="true"
        aria-label="站内检索"
      >
        <!-- 搜索输入头 -->
        <div class="flex items-center px-4 py-3 border-b border-[var(--border-subtle)] gap-3 bg-[var(--bg-subtle)]">
          <svg class="w-5 h-5 text-[var(--text-muted)] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref="inputRef"
            v-model="searchQuery"
            type="text"
            class="w-full bg-transparent border-0 outline-none text-base placeholder:text-[var(--text-faint)]"
            placeholder="搜索词条正文、别名、拼音缩写..."
          />
          <button
            type="button"
            class="text-xs px-2 py-0.5 border rounded border-[var(--border-strong)] text-[var(--text-muted)] hover:bg-[var(--border-subtle)] shrink-0"
            @click="closeModal"
          >
            ESC
          </button>
        </div>

        <!-- Facet 过滤芯片条 -->
        <div class="flex flex-wrap items-center gap-2 px-4 py-2 text-xs border-b border-[var(--border-subtle)] bg-[var(--bg-page)]">
          <span class="text-[var(--text-faint)]">分类:</span>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="opt in TYPE_OPTIONS"
              :key="opt.value"
              type="button"
              :class="['px-2 py-0.5 rounded transition-colors', selectedType === opt.value ? 'bg-[var(--brand-accent)] text-white' : 'bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] text-[var(--text-muted)]']"
              @click="selectedType = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>

          <span class="text-[var(--text-faint)] ml-2">企划:</span>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="opt in PROJECT_OPTIONS"
              :key="opt.value"
              type="button"
              :class="['px-2 py-0.5 rounded transition-colors', selectedProject === opt.value ? 'bg-[var(--brand-accent)] text-white' : 'bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] text-[var(--text-muted)]']"
              @click="selectedProject = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <!-- 结果展示列表 -->
        <div
          ref="resultsContainerRef"
          class="flex-1 overflow-y-auto p-2 divide-y divide-[var(--border-subtle)] min-h-[160px]"
        >
          <!-- 开发环境/未生成索引提示 -->
          <div v-if="devWarning && !isIndexLoading" class="p-4 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 rounded-lg m-2">
            {{ devWarning }}
          </div>

          <!-- 索引冷启动加载 / 检索中 -->
          <div
            v-if="(isIndexLoading || isSearching) && searchQuery.trim()"
            data-testid="search-loading"
            class="p-6 text-center text-sm text-[var(--text-muted)]"
          >
            {{ isIndexLoading ? '正在加载搜索索引…' : '正在检索中…' }}
          </div>

          <!-- 空态 -->
          <div
            v-else-if="searchQuery.trim() && results.length === 0 && !devWarning"
            data-testid="search-empty"
            class="p-8 text-center text-sm text-[var(--text-muted)]"
          >
            未找到与“<span class="font-medium text-[var(--text-primary)]">{{ searchQuery }}</span>”相关的词条
          </div>

          <!-- 初始引导 -->
          <div
            v-else-if="!searchQuery.trim() && !devWarning"
            class="p-8 text-center text-xs text-[var(--text-faint)]"
          >
            输入关键词开启全文检索，支持上下键选择与回车直达
          </div>

          <!-- 结果项 -->
          <div
            v-for="(item, idx) in results"
            :key="item.id || item.url"
            :class="['result-item p-3 rounded-lg cursor-pointer transition-colors', idx === activeIndex ? 'is-active bg-[var(--bg-subtle)] ring-1 ring-[var(--brand-accent)]' : 'hover:bg-[var(--bg-subtle)]']"
            @mouseenter="activeIndex = idx"
            @click="navigateTo(item.url)"
          >
            <div class="flex items-center justify-between gap-2 mb-1">
              <div class="flex items-center gap-2">
                <span class="font-medium text-sm text-[var(--text-primary)]">{{ item.title }}</span>
                <span v-if="item.isAliasHit" class="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-medium">
                  别名命中
                </span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span v-if="item.type" class="text-[10px] px-1.5 py-0.2 border rounded text-[var(--text-muted)] border-[var(--border-subtle)]">
                  {{ item.type }}
                </span>
                <span v-if="item.projects && item.projects[0]" class="text-[10px] px-1.5 py-0.2 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300">
                  {{ item.projects[0] }}
                </span>
              </div>
            </div>
            <!-- Excerpt 高亮渲染 -->
            <p
              class="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed pagefind-excerpt"
              v-html="item.excerpt"
            ></p>
          </div>
        </div>

        <!-- 底部快捷键提示 -->
        <div class="flex items-center justify-between px-4 py-2 text-[11px] text-[var(--text-faint)] border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
          <div class="flex items-center gap-3">
            <span><kbd class="px-1 border rounded bg-[var(--bg-page)]">↑</kbd> <kbd class="px-1 border rounded bg-[var(--bg-page)]">↓</kbd> 移动</span>
            <span><kbd class="px-1 border rounded bg-[var(--bg-page)]">↵</kbd> 跳转</span>
            <span><kbd class="px-1 border rounded bg-[var(--bg-page)]">ESC</kbd> 关闭</span>
          </div>
          <span>Project-SEKAITREE 维基检索</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
/* Pagefind 搜索结果高亮标记样式 */
.pagefind-excerpt mark {
  background-color: rgba(2, 132, 199, 0.2);
  color: inherit;
  font-weight: 600;
  border-radius: 2px;
  padding: 0 2px;
}
html.dark .pagefind-excerpt mark {
  background-color: rgba(56, 189, 248, 0.25);
}
</style>
