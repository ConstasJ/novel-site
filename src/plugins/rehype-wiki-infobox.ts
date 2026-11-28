interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function isElement(node: HastNode, tagName?: string): boolean {
  if (node.type !== 'element') return false;
  return tagName ? node.tagName === tagName : true;
}

function hasClass(node: HastNode, className: string): boolean {
  const cls = node.properties?.className;
  if (Array.isArray(cls)) return cls.includes(className);
  if (typeof cls === 'string') return cls.split(/\s+/).includes(className);
  return false;
}

function findFirstRow(tableNode: HastNode): HastNode | undefined {
  const children = tableNode.children ?? [];
  // Prefer thead > tr, then tbody > tr, then direct tr
  for (const sectionName of ['thead', 'tbody']) {
    const section = children.find((c) => isElement(c, sectionName));
    if (section?.children) {
      const tr = section.children.find((c) => isElement(c, 'tr'));
      if (tr) return tr;
    }
  }
  return children.find((c) => isElement(c, 'tr'));
}

function getTableColumnCount(tableNode: HastNode): number {
  const firstRow = findFirstRow(tableNode);
  if (!firstRow?.children) return 0;
  return firstRow.children.filter((c) => isElement(c, 'th') || isElement(c, 'td')).length;
}

function wrapElement(tagName: string, className: string, child: HastNode): HastNode {
  return {
    type: 'element',
    tagName,
    properties: {
      className: [className],
    },
    children: [child],
  };
}

function wrapNestedTables(node: HastNode): void {
  if (!Array.isArray(node.children)) return;
  if (hasClass(node, 'wiki-infobox') || hasClass(node, 'wiki-table-wrap')) {
    return;
  }

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    if (isElement(child, 'table')) {
      node.children[i] = wrapElement('div', 'wiki-table-wrap', child);
    } else {
      wrapNestedTables(child);
    }
  }
}

export function rehypeWikiInfobox() {
  return (tree: HastNode): void => {
    if (!Array.isArray(tree.children)) return;

    let seenH2 = false;
    let wrappedInfobox = false;

    for (let i = 0; i < tree.children.length; i++) {
      const child = tree.children[i];

      if (isElement(child, 'h2')) {
        seenH2 = true;
        continue;
      }

      if (isElement(child, 'table')) {
        const colCount = getTableColumnCount(child);
        if (!seenH2 && !wrappedInfobox && colCount === 2) {
          // Intentionally NO data-pagefind-ignore so Infobox metadata remains searchable
          tree.children[i] = wrapElement('aside', 'wiki-infobox', child);
          wrappedInfobox = true;
        } else {
          tree.children[i] = wrapElement('div', 'wiki-table-wrap', child);
        }
        continue;
      }

      wrapNestedTables(child);
    }
  };
}

export default rehypeWikiInfobox;
