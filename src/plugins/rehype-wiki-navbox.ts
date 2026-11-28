interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const NAVBOX_TITLE_RE = /^Navbox\s*[·・]\s*(.+)$/;
const HEADING_TAGS = new Set(['h2', 'h3', 'h4']);

function isWhitespaceText(node: HastNode): boolean {
  return node.type === 'text' && !(node.value ?? '').trim();
}

function isHeadingAnchor(node: HastNode): boolean {
  if (node.type !== 'element' || node.tagName !== 'a') return false;
  const cls = node.properties?.className;
  if (Array.isArray(cls)) return cls.includes('heading-anchor');
  if (typeof cls === 'string') return cls.split(/\s+/).includes('heading-anchor');
  return false;
}

function extractHeadingTitle(node: HastNode): string {
  if (isHeadingAnchor(node)) return '';
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map(extractHeadingTitle).join('');
}

function unwrapListItemChildren(li: HastNode): HastNode[] {
  const children = (li.children ?? []).filter((c) => !isWhitespaceText(c));
  if (children.length === 1 && children[0].type === 'element' && children[0].tagName === 'p') {
    return children[0].children ?? [];
  }
  return li.children ?? [];
}

function buildNavboxRow(li: HastNode): HastNode {
  const rawChildren = unwrapListItemChildren(li);
  const firstNonEmptyIdx = rawChildren.findIndex((c) => !isWhitespaceText(c));

  if (firstNonEmptyIdx !== -1) {
    const first = rawChildren[firstNonEmptyIdx];
    const next = rawChildren[firstNonEmptyIdx + 1];

    if (
      first.type === 'element' &&
      first.tagName === 'strong' &&
      next?.type === 'text' &&
      /^[：:]/.test((next.value ?? '').trimStart())
    ) {
      const strippedText = (next.value ?? '').replace(/^\s*[：:]\s*/, '');
      const restChildren: HastNode[] = [];
      if (strippedText) {
        restChildren.push({ type: 'text', value: strippedText });
      }
      restChildren.push(...rawChildren.slice(firstNonEmptyIdx + 2));

      return {
        type: 'element',
        tagName: 'tr',
        properties: {},
        children: [
          {
            type: 'element',
            tagName: 'th',
            properties: {
              scope: 'row',
              className: ['wiki-navbox-group'],
            },
            children: first.children ?? [],
          },
          {
            type: 'element',
            tagName: 'td',
            properties: {
              className: ['wiki-navbox-list'],
            },
            children: restChildren,
          },
        ],
      };
    }
  }

  return {
    type: 'element',
    tagName: 'tr',
    properties: {},
    children: [
      {
        type: 'element',
        tagName: 'td',
        properties: {
          colSpan: 2,
          className: ['wiki-navbox-list'],
        },
        children: rawChildren,
      },
    ],
  };
}

function buildNavboxDetails(title: string, ulNode: HastNode): HastNode {
  const listItems = (ulNode.children ?? []).filter(
    (c) => c.type === 'element' && c.tagName === 'li',
  );
  const rows = listItems.map(buildNavboxRow);

  return {
    type: 'element',
    tagName: 'details',
    properties: {
      className: ['wiki-navbox'],
      open: true,
      'data-pagefind-ignore': 'all',
    },
    children: [
      {
        type: 'element',
        tagName: 'summary',
        properties: {
          className: ['wiki-navbox-summary'],
        },
        children: [{ type: 'text', value: title }],
      },
      {
        type: 'element',
        tagName: 'div',
        properties: {
          className: ['wiki-navbox-content'],
        },
        children: [
          {
            type: 'element',
            tagName: 'table',
            properties: {
              className: ['wiki-navbox-table'],
            },
            children: [
              {
                type: 'element',
                tagName: 'tbody',
                properties: {},
                children: rows,
              },
            ],
          },
        ],
      },
    ],
  };
}

export function rehypeWikiNavbox() {
  return (tree: HastNode): void => {
    if (!Array.isArray(tree.children)) return;

    const result: HastNode[] = [];
    const children = tree.children;

    for (let i = 0; i < children.length; i++) {
      const node = children[i];

      if (node.type === 'element' && node.tagName && HEADING_TAGS.has(node.tagName)) {
        const headingText = extractHeadingTitle(node).trim();
        if (NAVBOX_TITLE_RE.test(headingText)) {
          // Find the immediately following <ul> (ignoring whitespace text nodes)
          let nextIdx = i + 1;
          while (nextIdx < children.length && isWhitespaceText(children[nextIdx])) {
            nextIdx++;
          }

          const nextEl = children[nextIdx];
          if (nextEl && nextEl.type === 'element' && nextEl.tagName === 'ul') {
            // Strip preceding <hr> (and trailing whitespace between <hr> and heading)
            let trimIdx = result.length - 1;
            while (trimIdx >= 0 && isWhitespaceText(result[trimIdx])) {
              trimIdx--;
            }
            if (
              trimIdx >= 0 &&
              result[trimIdx].type === 'element' &&
              result[trimIdx].tagName === 'hr'
            ) {
              result.splice(trimIdx);
            }

            result.push(buildNavboxDetails(headingText, nextEl));
            i = nextIdx;
            continue;
          }
        }
      }

      result.push(node);
    }

    tree.children = result;
  };
}

export default rehypeWikiNavbox;
