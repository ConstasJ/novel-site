<script lang="ts">
export interface WikiPreviewItem {
  t: string;
  s: string;
  p: string[];
  l: string;
  st?: 1;
}

const previewCache = new Map<string, Record<string, WikiPreviewItem>>();
const inflightRequests = new Map<string, Promise<Record<string, WikiPreviewItem> | null>>();

export function clearPreviewCache(): void {
  previewCache.clear();
  inflightRequests.clear();
}

async function loadPreviews(endpoint: string): Promise<Record<string, WikiPreviewItem> | null> {
  const cached = previewCache.get(endpoint);
  if (cached) return cached;

  const existing = inflightRequests.get(endpoint);
  if (existing) return existing;

  const req = fetch(endpoint)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, WikiPreviewItem>;
      previewCache.set(endpoint, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(endpoint);
    });

  inflightRequests.set(endpoint, req);
  return req;
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { getProjectBadgeClass } from '../lib/project-badges';

const SECTION_SHORT_LABELS: Record<string, string> = {
  projects: '企划',
  characters: '人物',
  tech: '技术',
  institutions: '制度设计',
  stories: '情节故事',
};

const HOVER_DELAY_MS = 260;
const HIDE_DELAY_MS = 120;
const POPOVER_WIDTH = 320;
const POPOVER_EST_HEIGHT = 180;
const VIEWPORT_MARGIN = 12;

const props = withDefaults(
  defineProps<{
    containerSelector?: string;
    previewEndpoint?: string;
  }>(),
  {
    containerSelector: '#wiki-article-body',
    previewEndpoint: '/data/wiki-previews.json',
  },
);

const visible = ref(false);
const activeItem = ref<WikiPreviewItem | null>(null);
const posStyle = ref<{ top: string; left: string }>({ top: '0px', left: '0px' });

let containerEl: Element | null = null;
let activeAnchor: HTMLAnchorElement | null = null;
let showTimer: ReturnType<typeof setTimeout> | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let hoverSeq = 0;

function clearTimers() {
  if (showTimer !== null) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function positionNear(anchor: HTMLAnchorElement) {
  const rect = anchor.getBoundingClientRect();
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;

  let left = rect.left;
  if (left + POPOVER_WIDTH > vw - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, vw - POPOVER_WIDTH - VIEWPORT_MARGIN);
  }
  if (left < VIEWPORT_MARGIN) {
    left = VIEWPORT_MARGIN;
  }

  let top = rect.bottom + 8;
  if (top + POPOVER_EST_HEIGHT > vh - VIEWPORT_MARGIN && rect.top > POPOVER_EST_HEIGHT + VIEWPORT_MARGIN) {
    top = Math.max(VIEWPORT_MARGIN, rect.top - POPOVER_EST_HEIGHT - 8);
  }

  posStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
  };
}

function handlePointerEnter(event: Event) {
  const pe = event as PointerEvent;
  if (pe.pointerType === 'touch') return;

  const target = event.target as Element | null;
  const anchor = target?.closest?.('a[data-wiki-slug]') as HTMLAnchorElement | null;
  if (!anchor) return;

  const slug = anchor.getAttribute('data-wiki-slug');
  if (!slug) return;

  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }

  // Already active/pending on the exact same anchor (e.g. pointer moving onto a child <strong>)
  if (anchor === activeAnchor && (visible.value || showTimer !== null)) {
    return;
  }

  if (showTimer !== null) {
    clearTimeout(showTimer);
    showTimer = null;
  }

  activeAnchor = anchor;
  const seq = ++hoverSeq;

  showTimer = setTimeout(async () => {
    showTimer = null;
    if (seq !== hoverSeq || activeAnchor !== anchor) return;

    const previews = await loadPreviews(props.previewEndpoint);
    if (seq !== hoverSeq || activeAnchor !== anchor || !previews) return;

    const entry = previews[slug];
    if (!entry) return;

    activeItem.value = entry;
    positionNear(anchor);
    visible.value = true;
  }, HOVER_DELAY_MS);
}

function handlePointerLeave(event: Event) {
  const pe = event as PointerEvent;
  if (pe.pointerType === 'touch') return;

  const target = event.target as Element | null;
  const anchor = target?.closest?.('a[data-wiki-slug]') as HTMLAnchorElement | null;
  if (!anchor || anchor !== activeAnchor) return;

  // Ignore leave events fired on nested children (e.g. <strong> inside <a>) when pointer stays within activeAnchor
  const related = pe.relatedTarget as Node | null;
  if (related && activeAnchor.contains(related)) return;

  if (showTimer !== null) {
    clearTimeout(showTimer);
    showTimer = null;
  }

  hoverSeq++;
  hideTimer = setTimeout(() => {
    hideTimer = null;
    visible.value = false;
    activeAnchor = null;
  }, HIDE_DELAY_MS);
}

function onCardEnter() {
  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function onCardLeave() {
  hideTimer = setTimeout(() => {
    hideTimer = null;
    visible.value = false;
    activeAnchor = null;
  }, HIDE_DELAY_MS);
}

onMounted(() => {
  containerEl = document.querySelector(props.containerSelector);
  if (!containerEl) return;
  containerEl.addEventListener('pointerenter', handlePointerEnter, true);
  containerEl.addEventListener('pointerleave', handlePointerLeave, true);
});

onBeforeUnmount(() => {
  clearTimers();
  if (containerEl) {
    containerEl.removeEventListener('pointerenter', handlePointerEnter, true);
    containerEl.removeEventListener('pointerleave', handlePointerLeave, true);
    containerEl = null;
  }
});
</script>

<template>
  <div
    v-if="visible && activeItem"
    data-testid="hover-preview-card"
    role="tooltip"
    :style="posStyle"
    class="fixed z-50 w-80 max-w-[calc(100vw-24px)] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-page)] p-3.5 shadow-lg pointer-events-auto"
    @pointerenter="onCardEnter"
    @pointerleave="onCardLeave"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="font-semibold text-sm leading-snug text-[var(--text-primary)]">
        {{ activeItem.t }}
      </div>
      <span
        v-if="activeItem.st === 1"
        class="shrink-0 rounded border border-amber-300/80 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300"
      >
        小作品
      </span>
    </div>

    <div class="mt-1.5 flex flex-wrap items-center gap-1">
      <span
        class="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
      >
        {{ SECTION_SHORT_LABELS[activeItem.s] ?? activeItem.s }}
      </span>
      <span
        v-for="proj in activeItem.p"
        :key="proj"
        class="rounded px-1.5 py-0.5 text-[10px]"
        :class="getProjectBadgeClass(proj)"
      >
        {{ proj }}
      </span>
    </div>

    <p
      v-if="activeItem.l"
      class="mt-2 text-xs leading-relaxed text-[var(--text-muted)] line-clamp-4"
    >
      {{ activeItem.l }}
    </p>
  </div>
</template>
