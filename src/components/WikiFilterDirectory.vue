<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { CANONICAL_PROJECTS, getProjectBadgeClass } from '../lib/project-badges';

export interface FilterItem {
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

type StubMode = 'all' | 'hide' | 'only';
type SortMode = 'default' | 'title-asc' | 'title-desc';

const SECTION_LABELS: Record<string, string> = {
  projects: '00 · 企划',
  characters: '01 · 人物',
  tech: '02 · 技术',
  institutions: '03 · 制度设计',
  stories: '04 · 情节故事',
};

const SECTION_KEYS = ['projects', 'characters', 'tech', 'institutions', 'stories'] as const;

const props = withDefaults(
  defineProps<{
    items: FilterItem[];
    initialSection?: string;
    showSectionFilter?: boolean;
  }>(),
  {
    initialSection: '',
    showSectionFilter: false,
  },
);

function parseInitialQuery() {
  if (typeof window === 'undefined') {
    return {
      keyword: '',
      projects: [] as string[],
      navbox: '',
      stubMode: 'all' as StubMode,
      section: props.initialSection || '',
    };
  }

  const params = new URLSearchParams(window.location.search);
  const projectParams: string[] = [];
  for (const raw of params.getAll('project')) {
    for (const part of raw.split(',')) {
      const cleaned = part.trim();
      if (cleaned && !projectParams.includes(cleaned)) {
        projectParams.push(cleaned);
      }
    }
  }

  const rawStub = params.get('stub');
  const stubMode: StubMode =
    rawStub === 'hide' || rawStub === 'only' || rawStub === 'all' ? rawStub : 'all';

  return {
    keyword: params.get('q')?.trim() ?? '',
    projects: projectParams,
    navbox: params.get('navbox')?.trim() ?? '',
    stubMode,
    section: params.get('section')?.trim() || props.initialSection || '',
  };
}

// Initialize with SSR-safe defaults; apply URL query parameters in onMounted to prevent hydration mismatch
const keyword = ref<string>('');
const selectedProjects = ref<string[]>([]);
const selectedNavbox = ref<string>('');
const stubMode = ref<StubMode>('all');
const selectedSection = ref<string>(props.initialSection || '');
const sortMode = ref<SortMode>('default');

onMounted(() => {
  const initial = parseInitialQuery();
  if (initial.keyword) keyword.value = initial.keyword;
  if (initial.projects.length > 0) selectedProjects.value = initial.projects;
  if (initial.navbox) selectedNavbox.value = initial.navbox;
  if (initial.stubMode !== 'all') stubMode.value = initial.stubMode;
  if (initial.section && initial.section !== selectedSection.value) {
    selectedSection.value = initial.section;
  }
});

const availableProjects = computed(() => {
  const present = new Set<string>();
  for (const item of props.items) {
    for (const p of item.projects) {
      present.add(p);
    }
  }
  const ordered: string[] = [];
  for (const p of CANONICAL_PROJECTS) {
    if (present.has(p)) {
      ordered.push(p);
      present.delete(p);
    }
  }
  for (const extra of [...present].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))) {
    ordered.push(extra);
  }
  return ordered;
});

const availableNavboxes = computed(() => {
  const counts = new Map<string, number>();
  for (const item of props.items) {
    if (!item.navbox) continue;
    counts.set(item.navbox, (counts.get(item.navbox) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans-CN'))
    .map(([name, count]) => ({ name, count }));
});

function toggleProject(project: string) {
  const idx = selectedProjects.value.indexOf(project);
  if (idx === -1) {
    selectedProjects.value = [...selectedProjects.value, project];
  } else {
    selectedProjects.value = selectedProjects.value.filter((p) => p !== project);
  }
}

function resetFilters() {
  keyword.value = '';
  selectedProjects.value = [];
  selectedNavbox.value = '';
  stubMode.value = 'all';
  selectedSection.value = props.initialSection || '';
  sortMode.value = 'default';
}

const hasActiveFilters = computed(() => {
  return (
    keyword.value.trim().length > 0 ||
    selectedProjects.value.length > 0 ||
    selectedNavbox.value.length > 0 ||
    stubMode.value !== 'all' ||
    (props.showSectionFilter && selectedSection.value.length > 0)
  );
});

const filteredItems = computed(() => {
  const q = keyword.value.trim().toLowerCase();

  const matched = props.items.filter((item) => {
    if (props.showSectionFilter && selectedSection.value && item.section !== selectedSection.value) {
      return false;
    }

    if (selectedProjects.value.length > 0) {
      for (const reqProj of selectedProjects.value) {
        if (!item.projects.includes(reqProj)) {
          return false;
        }
      }
    }

    if (selectedNavbox.value && item.navbox !== selectedNavbox.value) {
      return false;
    }

    if (stubMode.value === 'hide' && item.isStub) {
      return false;
    }
    if (stubMode.value === 'only' && !item.isStub) {
      return false;
    }

    if (q) {
      const inTitle = item.title.toLowerCase().includes(q);
      const inAlias = item.aliases.some((alias) => alias.toLowerCase().includes(q));
      const inNavbox = item.navbox ? item.navbox.toLowerCase().includes(q) : false;
      if (!inTitle && !inAlias && !inNavbox) {
        return false;
      }
    }

    return true;
  });

  if (sortMode.value === 'title-asc') {
    return [...matched].sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'));
  }
  if (sortMode.value === 'title-desc') {
    return [...matched].sort((a, b) => b.title.localeCompare(a.title, 'zh-Hans-CN'));
  }
  return matched;
});

function getMatchedAlias(item: FilterItem): string | null {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return null;
  if (item.title.toLowerCase().includes(q)) return null;
  return item.aliases.find((alias) => alias.toLowerCase().includes(q)) ?? null;
}
</script>

<template>
  <section class="space-y-5">
    <!-- Filter controls panel -->
    <div
      class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-4 space-y-4"
    >
      <div class="grid gap-3 md:grid-cols-12">
        <!-- Keyword input -->
        <div class="md:col-span-5">
          <label for="wiki-filter-keyword" class="sr-only">关键词或别名筛选</label>
          <input
            id="wiki-filter-keyword"
            v-model="keyword"
            data-testid="filter-keyword"
            type="search"
            placeholder="筛选标题、代号或别名（如 堀江由贵、EH-0001）…"
            class="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--brand-accent)] focus:outline-none"
          />
        </div>

        <!-- Navbox select -->
        <div class="md:col-span-4">
          <label for="wiki-filter-navbox" class="sr-only">按主题圈筛选</label>
          <select
            id="wiki-filter-navbox"
            v-model="selectedNavbox"
            data-testid="navbox-select"
            class="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--brand-accent)] focus:outline-none"
          >
            <option value="">全部主题圈（Navbox）</option>
            <option
              v-for="group in availableNavboxes"
              :key="group.name"
              :value="group.name"
            >
              {{ group.name }}（{{ group.count }}）
            </option>
          </select>
        </div>

        <!-- Stub tri-state -->
        <div class="md:col-span-3 flex items-center">
          <div
            class="grid w-full grid-cols-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-xs"
            role="group"
            aria-label="小作品筛选"
          >
            <button
              type="button"
              data-testid="stub-all"
              :aria-pressed="stubMode === 'all'"
              class="rounded py-1.5 font-medium transition-colors cursor-pointer"
              :class="
                stubMode === 'all'
                  ? 'bg-[var(--brand-accent)] text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              "
              @click="stubMode = 'all'"
            >
              全部
            </button>
            <button
              type="button"
              data-testid="stub-hide"
              :aria-pressed="stubMode === 'hide'"
              class="rounded py-1.5 font-medium transition-colors cursor-pointer"
              :class="
                stubMode === 'hide'
                  ? 'bg-[var(--brand-accent)] text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              "
              @click="stubMode = 'hide'"
            >
              不含小作品
            </button>
            <button
              type="button"
              data-testid="stub-only"
              :aria-pressed="stubMode === 'only'"
              class="rounded py-1.5 font-medium transition-colors cursor-pointer"
              :class="
                stubMode === 'only'
                  ? 'bg-[var(--brand-accent)] text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              "
              @click="stubMode = 'only'"
            >
              仅小作品
            </button>
          </div>
        </div>
      </div>

      <!-- Optional section chips -->
      <div v-if="showSectionFilter" class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs font-medium text-[var(--text-muted)] mr-1">板块：</span>
        <button
          type="button"
          data-testid="section-filter-all"
          class="rounded-full border px-2.5 py-0.5 text-xs transition-colors cursor-pointer"
          :class="
            selectedSection === ''
              ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] font-medium'
              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
          "
          @click="selectedSection = ''"
        >
          全部板块
        </button>
        <button
          v-for="sec in SECTION_KEYS"
          :key="sec"
          type="button"
          :data-testid="`section-filter-${sec}`"
          class="rounded-full border px-2.5 py-0.5 text-xs transition-colors cursor-pointer"
          :class="
            selectedSection === sec
              ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] font-medium'
              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
          "
          @click="selectedSection = selectedSection === sec ? '' : sec"
        >
          {{ SECTION_LABELS[sec] }}
        </button>
      </div>

      <!-- Multi-select project chips (AND intersection) -->
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs font-medium text-[var(--text-muted)] mr-1">企划（多选交叉）：</span>
        <button
          v-for="proj in availableProjects"
          :key="proj"
          type="button"
          :data-testid="`project-filter-${proj}`"
          :aria-pressed="selectedProjects.includes(proj)"
          class="rounded-full px-2.5 py-0.5 text-xs transition-all cursor-pointer"
          :class="
            selectedProjects.includes(proj)
              ? [getProjectBadgeClass(proj), 'ring-1 ring-current font-semibold']
              : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          "
          @click="toggleProject(proj)"
        >
          {{ proj }}
        </button>
      </div>

      <!-- Result summary & sort -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]"
      >
        <div class="flex items-center gap-3">
          <span>
            显示 <strong class="text-[var(--text-primary)]">{{ filteredItems.length }}</strong> / {{ items.length }} 篇词条
          </span>
          <button
            v-if="hasActiveFilters"
            type="button"
            data-testid="reset-filters"
            class="text-[var(--brand-accent)] hover:underline cursor-pointer"
            @click="resetFilters"
          >
            重置筛选
          </button>
        </div>

        <div class="flex items-center gap-1.5">
          <label for="wiki-filter-sort" class="text-[var(--text-muted)]">排序：</label>
          <select
            id="wiki-filter-sort"
            v-model="sortMode"
            class="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-xs text-[var(--text-primary)]"
          >
            <option value="default">默认（板块与中文序）</option>
            <option value="title-asc">标题 A → Z</option>
            <option value="title-desc">标题 Z → A</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredItems.length === 0"
      class="rounded-lg border border-dashed border-[var(--border-strong)] py-12 text-center text-sm text-[var(--text-muted)]"
    >
      <p>没有符合当前筛选条件的词条。</p>
      <button
        type="button"
        class="mt-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[var(--brand-accent)] cursor-pointer"
        @click="resetFilters"
      >
        清空全部筛选条件
      </button>
    </div>

    <!-- Results grid -->
    <ul
      v-else
      class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      <li
        v-for="item in filteredItems"
        :key="item.slug"
        data-testid="wiki-item-card"
        class="group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 transition-colors hover:border-[var(--brand-accent)]/70"
      >
        <div class="flex items-start justify-between gap-2">
          <a
            :href="item.url"
            data-testid="wiki-item-title"
            class="font-semibold text-[15px] leading-snug text-[var(--text-primary)] group-hover:text-[var(--brand-accent)] transition-colors"
          >
            {{ item.title }}
          </a>
          <span
            v-if="item.isStub"
            class="shrink-0 rounded border border-amber-300/80 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300"
          >
            小作品
          </span>
        </div>

        <p
          v-if="getMatchedAlias(item)"
          class="mt-1 text-xs text-[var(--brand-accent)]"
        >
          别名命中：{{ getMatchedAlias(item) }}
        </p>

        <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span
            class="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] border border-[var(--border-subtle)]"
          >
            {{ item.type }}
          </span>
          <span
            v-for="proj in item.projects"
            :key="proj"
            class="rounded px-1.5 py-0.5 text-[11px]"
            :class="getProjectBadgeClass(proj)"
          >
            {{ proj }}
          </span>
        </div>

        <div
          v-if="item.navbox"
          class="mt-2 text-[11px] text-[var(--text-faint)] truncate"
        >
          主题圈：{{ item.navbox }}
        </div>
      </li>
    </ul>
  </section>
</template>
