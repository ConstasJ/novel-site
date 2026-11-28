interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const HATNOTE_PREFIX_RE = /^(?:主条目|参见)[：:]/;

function extractPlainText(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map(extractPlainText).join('');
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

function walkTree(node: HastNode): void {
  if (node.type === 'element' && node.tagName === 'blockquote') {
    const text = extractPlainText(node).trim();
    if (HATNOTE_PREFIX_RE.test(text)) {
      node.tagName = 'div';
      node.properties = {
        ...(node.properties ?? {}),
        className: appendClassName(node.properties?.className, 'wiki-hatnote'),
        role: 'note',
      };
    }
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walkTree(child);
    }
  }
}

export function rehypeWikiHatnote() {
  return (tree: HastNode): void => {
    walkTree(tree);
  };
}

export default rehypeWikiHatnote;
