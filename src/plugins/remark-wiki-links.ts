import { getWikiGraph } from '../lib/wiki-graph';
import { resolveMarkdownHref } from '../lib/wiki-paths';

interface MdastNode {
  type: string;
  url?: string;
  children?: MdastNode[];
  data?: {
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

interface VFileLike {
  path?: string;
  history?: string[];
}

export interface RemarkWikiLinksOptions {
  wikiRootDir?: string;
}

function extractCurrentRelPath(file?: VFileLike): string {
  const rawPath = file?.path || file?.history?.[0] || '';
  if (!rawPath) return '';

  const normalized = rawPath.replace(/\\/g, '/');
  const wikiMarker = '/src/content/wiki/';
  const wikiIdx = normalized.indexOf(wikiMarker);
  if (wikiIdx !== -1) {
    return normalized.slice(wikiIdx + wikiMarker.length);
  }

  const legacyMarker = '/00-wiki/';
  const legacyIdx = normalized.indexOf(legacyMarker);
  if (legacyIdx !== -1) {
    return normalized.slice(legacyIdx + legacyMarker.length);
  }

  const contentMarker = '/src/content/';
  const contentIdx = normalized.indexOf(contentMarker);
  if (contentIdx !== -1) {
    return normalized.slice(contentIdx + contentMarker.length);
  }

  return normalized;
}

function appendClassName(existing: unknown, cls: string): string[] {
  if (Array.isArray(existing)) {
    const list = existing.map(String);
    return list.includes(cls) ? list : [...list, cls];
  }
  if (typeof existing === 'string' && existing.trim()) {
    const list = existing.trim().split(/\s+/);
    return list.includes(cls) ? list : [...list, cls];
  }
  return [cls];
}

function walkLinks(node: MdastNode, visitor: (linkNode: MdastNode) => void): void {
  if (node.type === 'link' && typeof node.url === 'string') {
    visitor(node);
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walkLinks(child, visitor);
    }
  }
}

export function remarkWikiLinks(options?: RemarkWikiLinksOptions) {
  return (tree: MdastNode, file?: VFileLike): void => {
    const graph = getWikiGraph(options?.wikiRootDir);
    const currentRelPath = extractCurrentRelPath(file);

    walkLinks(tree, (linkNode) => {
      if (typeof linkNode.url !== 'string') return;

      const resolved = resolveMarkdownHref(currentRelPath, linkNode.url, graph);
      linkNode.url = resolved.href;

      if (!resolved.isExternal && !(resolved.isWiki && resolved.slug)) {
        return;
      }

      const data = (linkNode.data ??= {});
      const hProperties = (data.hProperties ??= {});

      if (resolved.isWiki && resolved.slug) {
        hProperties['data-wiki-slug'] = resolved.slug;
      }

      if (resolved.isExternal) {
        hProperties.target = '_blank';
        hProperties.rel = 'noopener noreferrer';
        hProperties.className = appendClassName(hProperties.className, 'ext-link');
      }
    });
  };
}

export default remarkWikiLinks;
