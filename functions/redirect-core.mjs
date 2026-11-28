/**
 * Pure ESM path normalization and edge redirect core shared across:
 * - `src/lib/wiki-paths.ts` (build-time path/link resolution)
 * - `src/integrations/wiki-artifacts.ts` (local dev middleware)
 * - `functions/index.js` (Aliyun ESA Pages Edge Routine)
 * Zero Node-only imports so it runs identically in Edge Routine and Node.
 */

/** @type {Record<string, string>} */
export const SECTION_SLUG_MAP = {
  '00-企划': 'projects',
  '01-人物': 'characters',
  '02-技术': 'tech',
  '03-制度设计': 'institutions',
  '04-情节故事': 'stories',
};

/**
 * @param {string} value
 * @returns {string}
 */
export function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Normalize a single path segment identically to export_public_site.py's
 * normalize_slug_segment: decode %XX first, then convert ASCII spaces to '-'.
 * Preserves CJK characters, alphanumerics, '&', '·', and full-width quotes.
 *
 * @param {string} segment
 * @returns {string}
 */
export function normalizeSlugSegment(segment) {
  return safeDecodeURIComponent(segment).replace(/ /g, '-');
}

/**
 * Normalize an incoming request pathname to match keys in `redirects.generated.json`
 * and `articles.generated.json`.
 * - Decodes percent-encoded segments (including CJK and `%20`)
 * - Strips trailing slashes
 * - Maps legacy Chinese section dirs (`00-企划`..`04-情节故事`) to English slugs
 * - Replaces ASCII spaces in slug segments with `-`
 *
 * @param {string} pathname
 * @returns {string}
 */
export function normalizeLookupPath(pathname) {
  const normalized = pathname.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const rawSegments = normalized.split('/').filter(Boolean);
  if (rawSegments.length === 0) return '/';

  const segments = rawSegments.map((seg) => safeDecodeURIComponent(seg));
  if (segments[0] === 'wiki' && segments.length >= 2) {
    const mapped = SECTION_SLUG_MAP[segments[1]];
    if (mapped) {
      segments[1] = mapped;
    }
    for (let i = 2; i < segments.length; i++) {
      let seg = segments[i];
      if (i === segments.length - 1 && seg.endsWith('.md')) {
        seg = seg.slice(0, -3);
      }
      segments[i] = seg.replace(/ /g, '-');
    }
  }

  return '/' + segments.join('/');
}

/**
 * Decode pathname segments while preserving raw characters (including spaces,
 * Chinese section prefixes, and trailing slash) for anti-loop comparison.
 *
 * @param {string} pathname
 * @returns {string}
 */
function decodePathnamePreservingForm(pathname) {
  const collapsed = pathname.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const hasTrailingSlash = collapsed.length > 1 && collapsed.endsWith('/');
  const segments = collapsed
    .split('/')
    .filter(Boolean)
    .map((seg) => safeDecodeURIComponent(seg));
  if (segments.length === 0) return '/';
  return '/' + segments.join('/') + (hasTrailingSlash ? '/' : '');
}

/**
 * @typedef {{ to: string; hash: string; from: string }} EdgeRedirectEntry
 */

/**
 * Look up a pathname in the 616-entry redirect map first, then fall back to the
 * canonical article/index alias map (for legacy Chinese section paths, `%20`
 * spaces, or missing trailing slashes). Never 302-redirects a canonical path to
 * itself (anti-loop guard).
 *
 * @param {string} pathname
 * @param {Record<string, EdgeRedirectEntry>} redirectMap
 * @param {Record<string, string>} [articleAliasMap]
 * @returns {{ location: string; status: 302 } | null}
 */
export function resolveRedirect(pathname, redirectMap, articleAliasMap = {}) {
  const key = normalizeLookupPath(pathname);

  // 1. Check 616 #REDIRECT stubs (with ?from= and optional #anchor)
  const entry = redirectMap[key];
  if (entry) {
    const base = encodeURI(entry.to);
    const query = entry.from ? `?from=${encodeURIComponent(entry.from)}` : '';
    const fragment = entry.hash ? `#${encodeURIComponent(entry.hash)}` : '';
    return {
      location: `${base}${query}${fragment}`,
      status: 302,
    };
  }

  // 2. Check canonical article/index path normalization (no ?from=, with anti-loop guard)
  const canonicalTarget = articleAliasMap[key];
  if (canonicalTarget) {
    const decodedIncoming = decodePathnamePreservingForm(pathname);
    if (decodedIncoming === canonicalTarget) {
      return null;
    }
    return {
      location: encodeURI(canonicalTarget),
      status: 302,
    };
  }

  return null;
}

const FALLBACK_404_HTML =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 未找到页面 · Project-SEKAITREE 百科</title></head><body><main style="max-width:40rem;margin:4rem auto;padding:0 1.25rem;font-family:system-ui,sans-serif"><h1>404 NOT FOUND</h1><p>未找到该词条或页面。</p><p><a href="/">返回门户首页</a> · <a href="/wiki/">浏览百科大厅</a></p></main></body></html>';

/**
 * Aliyun ESA Pages Edge Routine handler for static-asset misses:
 * - Redirect/alias hits return `302 Found`
 * - Unknown paths prefer `env.Assets.fetch` (when bound), otherwise serve the
 *   build-inlined `/404.html` directly with HTTP `404` status (zero subrequests,
 *   safe under ESA Pages static-first mode where `env.Assets` is not injected).
 *
 * @param {Request} request
 * @param {{ Assets?: { fetch(req: Request): Promise<Response> }; ASSETS?: { fetch(req: Request): Promise<Response> } } | undefined} env
 * @param {Record<string, EdgeRedirectEntry>} redirectMap
 * @param {Record<string, string>} [articleAliasMap]
 * @param {string} [notFoundHtml]
 * @returns {Promise<Response>}
 */
export async function handleEdgeRequest(
  request,
  env,
  redirectMap,
  articleAliasMap = {},
  notFoundHtml = '',
) {
  const url = new URL(request.url);
  const hit = resolveRedirect(url.pathname, redirectMap, articleAliasMap);

  if (hit) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: hit.location,
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  const assetsBinding = env?.Assets ?? env?.ASSETS;
  if (assetsBinding && typeof assetsBinding.fetch === 'function') {
    const notFoundUrl = new URL('/404.html', url.origin);
    const assetResponse = await assetsBinding.fetch(new Request(notFoundUrl));
    const headers = new Headers(assetResponse.headers);
    if (!headers.has('content-type')) {
      headers.set('content-type', 'text/html; charset=utf-8');
    }

    return new Response(assetResponse.body, {
      status: 404,
      statusText: 'Not Found',
      headers,
    });
  }

  return new Response(notFoundHtml || FALLBACK_404_HTML, {
    status: 404,
    statusText: 'Not Found',
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=60',
    },
  });
}
