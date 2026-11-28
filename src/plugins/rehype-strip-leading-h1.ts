interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  children?: HastNode[];
}

function isWhitespaceText(node: HastNode): boolean {
  return node.type === 'text' && !(node.value ?? '').trim();
}

/**
 * Remove a single leading <h1> from rendered Markdown because WikiLayout,
 * NovelLayout, and MetaLayout each render the canonical page <h1> in their
 * own header. Prevents duplicate hidden <h1> elements in the DOM.
 */
export function rehypeStripLeadingH1() {
  return (tree: HastNode): void => {
    if (!Array.isArray(tree.children)) return;
    const firstNonWsIdx = tree.children.findIndex((child) => !isWhitespaceText(child));
    if (firstNonWsIdx === -1) return;

    const first = tree.children[firstNonWsIdx];
    if (first.type === 'element' && first.tagName === 'h1') {
      tree.children.splice(firstNonWsIdx, 1);
    }
  };
}

export default rehypeStripLeadingH1;
