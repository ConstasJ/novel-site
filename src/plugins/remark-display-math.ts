/**
 * Zero-intrusion pre-parse normalizer for GitHub/Obsidian-style `$$...$$` display
 * math blocks (`$$formula$$` on one line, or `$$\begin{aligned}...\end{aligned}$$`)
 * so `remark-math@6` parses them as block `math` (`math-display`) instead of
 * inline math or unclosed math fences that swallow subsequent sections.
 */

export function normalizeDisplayMath(doc: string): string {
  const lines = doc.split(/\r?\n/);
  const out: string[] = [];
  let inFence = false;
  let inMathBlock = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (!inMathBlock && /^(`{3,}|~{3,})/.test(trimmed)) {
      inFence = !inFence;
      out.push(line);
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    if (!inMathBlock) {
      // Standalone single-line display math: `$$...$$`
      const single = line.match(/^(\s*)\$\$(.+?)\$\$\s*$/);
      if (single) {
        out.push(`${single[1]}$$`, single[2].trim(), `${single[1]}$$`);
        continue;
      }

      // Multi-line display math opening with content on same line: `$$\begin{aligned}`
      const openWithContent = line.match(/^(\s*)\$\$(.+)$/);
      if (openWithContent) {
        inMathBlock = true;
        out.push(`${openWithContent[1]}$$`, openWithContent[2]);
        continue;
      }

      if (/^\s*\$\$\s*$/.test(line)) {
        inMathBlock = true;
        out.push(line);
        continue;
      }

      out.push(line);
    } else {
      if (/^\s*\$\$\s*$/.test(line)) {
        inMathBlock = false;
        out.push(line);
        continue;
      }

      // Multi-line display math closing with content on same line: `\end{aligned}$$`
      const closeWithContent = line.match(/^(.*)\$\$\s*$/);
      if (closeWithContent) {
        inMathBlock = false;
        if (closeWithContent[1].trim()) {
          out.push(closeWithContent[1]);
        }
        out.push('$$');
        continue;
      }

      out.push(line);
    }
  }

  return out.join('\n');
}

interface UnifiedProcessorLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parser?: (...args: any[]) => any;
}

export function remarkDisplayMath(this: UnifiedProcessorLike): void {
  const origParser = this.parser;
  if (typeof origParser !== 'function') return;

  this.parser = function wrappedDisplayMathParser(this: unknown, doc: unknown, ...rest: unknown[]) {
    const normalized = typeof doc === 'string' ? normalizeDisplayMath(doc) : doc;
    return origParser.call(this, normalized, ...rest);
  };
}

export default remarkDisplayMath;
