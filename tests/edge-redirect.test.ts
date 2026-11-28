import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { getWikiGraph } from '../src/lib/wiki-graph';
import { handleEdgeRequest, resolveRedirect } from '../functions/redirect-core.mjs';

const WIKI_DIR = path.resolve(process.cwd(), 'src/content/wiki');

describe('ESA edge redirect function', () => {
  const graph = getWikiGraph(WIKI_DIR);
  const redirectMap = graph.edgeRedirectMap;

  it('returns 302 with ?from= for exact, trailing-slash, encoded CJK, and legacy Chinese section paths', () => {
    const hit1 = resolveRedirect('/wiki/projects/EH-0001', redirectMap);
    expect(hit1).not.toBeNull();
    expect(hit1!.status).toBe(302);
    expect(hit1!.location).toBe(
      `${encodeURI('/wiki/projects/西大井宇宙/')}?from=${encodeURIComponent('EH-0001')}`,
    );

    const hit2 = resolveRedirect('/wiki/projects/EH-0001/', redirectMap);
    expect(hit2).toEqual(hit1);

    const hitLegacy = resolveRedirect('/wiki/00-企划/EH-0001', redirectMap);
    expect(hitLegacy).toEqual(hit1);

    const encodedAsuna = `/wiki/characters/${encodeURIComponent('一之濑明日奈')}`;
    const hitAsuna = resolveRedirect(encodedAsuna, redirectMap);
    expect(hitAsuna).not.toBeNull();
    expect(hitAsuna!.status).toBe(302);
    expect(hitAsuna!.location).toBe(
      `${encodeURI('/wiki/characters/千年研讨会与C&C成员/')}?from=${encodeURIComponent('一之濑明日奈')}#${encodeURIComponent('一之濑明日奈')}`,
    );

    // Space-containing redirect accessed with %20
    const hitSpace = resolveRedirect(
      `/wiki/institutions/学园都市计划/${encodeURIComponent('Twilight Splash')}`,
      redirectMap,
    );
    expect(hitSpace).not.toBeNull();
    expect(hitSpace!.status).toBe(302);
    expect(hitSpace!.location).toContain('#twilight-splash');
  });

  it('returns 302 Response via handleEdgeRequest when redirect hits without touching Assets', async () => {
    const assetsFetch = vi.fn();
    const req = new Request('https://novels.constasj.vip/wiki/projects/EH-0001');
    const res = await handleEdgeRequest(req, { Assets: { fetch: assetsFetch } }, redirectMap);

    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(
      `${encodeURI('/wiki/projects/西大井宇宙/')}?from=${encodeURIComponent('EH-0001')}`,
    );
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it('fetches absolute /404.html via env.Assets.fetch and forces status 404 on unknown paths', async () => {
    const assetsFetch = vi.fn(async (_assetReq: Request) => {
      return new Response('<html><body>Custom 404</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    });

    const req = new Request('https://novels.constasj.vip/wiki/not-exists');
    const res = await handleEdgeRequest(req, { Assets: { fetch: assetsFetch } }, redirectMap);

    expect(assetsFetch).toHaveBeenCalledTimes(1);
    const passedReq = assetsFetch.mock.calls[0][0] as Request;
    expect(passedReq).toBeInstanceOf(Request);
    expect(passedReq.url).toBe('https://novels.constasj.vip/404.html');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('Custom 404');
  });
});
