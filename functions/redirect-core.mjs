/**
 * Pure ESM edge redirect core shared by Aliyun ESA Pages Edge Routine
 * (`functions/index.js`) and Astro local dev server middleware.
 * Zero Node-only imports so it runs cleanly in both Edge Routine and Node.
 */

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
function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Normalize an incoming request pathname to match keys in `redirects.generated.json`.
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
    const mapped = SECTION_SLUG_MAP[/** @type {keyof typeof SECTION_SLUG_MAP} */ (segments[1])];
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
 * @typedef {{ to: string; hash: string; from: string }} EdgeRedirectEntry
 */

/**
 * Look up a pathname in the 616-entry redirect map.
 *
 * @param {string} pathname
 * @param {Record<string, EdgeRedirectEntry>} redirectMap
 * @returns {{ location: string; status: 302 } | null}
 */
export function resolveRedirect(pathname, redirectMap) {
  const key = normalizeLookupPath(pathname);
  const entry = redirectMap[key];
  if (!entry) return null;

  const base = encodeURI(entry.to);
  const query = entry.from ? `?from=${encodeURIComponent(entry.from)}` : '';
  const fragment = entry.hash ? `#${encodeURIComponent(entry.hash)}` : '';

  return {
    location: `${base}${query}${fragment}`,
    status: 302,
  };
}

/**
 * Aliyun ESA Pages Edge Routine handler for static-asset misses:
 * - Redirect hits return `302 Found` with `?from=` and encoded `#anchor`
 * - Unknown paths fetch `/404.html` using an absolute URL via `env.Assets.fetch`
 *   and explicitly reconstruct the Response with HTTP `404` status.
 *
 * @param {Request} request
 * @param {{ Assets: { fetch(req: Request): Promise<Response> } }} env
 * @param {Record<string, EdgeRedirectEntry>} redirectMap
 * @returns {Promise<Response>}
 */
export async function handleEdgeRequest(request, env, redirectMap) {
  const url = new URL(request.url);
  const hit = resolveRedirect(url.pathname, redirectMap);

  if (hit) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: hit.location,
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  const notFoundUrl = new URL('/404.html', url.origin);
  const assetResponse = await env.Assets.fetch(new Request(notFoundUrl));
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
