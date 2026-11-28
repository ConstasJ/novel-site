import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { getWikiGraph } from '../src/lib/wiki-graph';
import { buildEdgeArticleAliasMap } from '../src/integrations/wiki-artifacts';
import { handleEdgeRequest, resolveRedirect } from '../functions/redirect-core.mjs';

const WIKI_DIR = path.resolve(process.cwd(), 'src/content/wiki');

describe('ESA edge redirect function', () => {
  const graph = getWikiGraph(WIKI_DIR);
  const redirectMap = graph.edgeRedirectMap;
  const articleAliasMap = buildEdgeArticleAliasMap(process.cwd(), graph);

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
    const res = await handleEdgeRequest(
      req,
      { Assets: { fetch: assetsFetch } },
      redirectMap,
      articleAliasMap,
    );

    expect(assetsFetch).toHaveBeenCalledTimes(1);
    const passedReq = assetsFetch.mock.calls[0][0] as Request;
    expect(passedReq).toBeInstanceOf(Request);
    expect(passedReq.url).toBe('https://novels.constasj.vip/404.html');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('Custom 404');
  });

  it('302-normalizes legacy Chinese section, missing trailing slash, and %20+& canonical article paths without self-looping', async () => {
    // 1. Legacy Chinese section path -> 302 to canonical English section URL (no ?from=)
    const legacyChar = resolveRedirect('/wiki/01-人物/渡边典孝', redirectMap, articleAliasMap);
    expect(legacyChar).toEqual({
      status: 302,
      location: encodeURI('/wiki/characters/渡边典孝/'),
    });

    const legacyCharSlash = resolveRedirect(
      '/wiki/01-人物/渡边典孝/',
      redirectMap,
      articleAliasMap,
    );
    expect(legacyCharSlash).toEqual(legacyChar);

    // 2. Missing trailing slash on canonical article -> 302 with trailing slash
    const noSlash = resolveRedirect('/wiki/characters/渡边典孝', redirectMap, articleAliasMap);
    expect(noSlash).toEqual({
      status: 302,
      location: encodeURI('/wiki/characters/渡边典孝/'),
    });

    // 3. Real article with %20 and & -> 302 to hyphenated canonical URL
    const wfSpace = resolveRedirect(
      '/wiki/institutions/学园都市计划/W&F%20Entertainment/',
      redirectMap,
      articleAliasMap,
    );
    expect(wfSpace).toEqual({
      status: 302,
      location: encodeURI('/wiki/institutions/学园都市计划/W&F-Entertainment/'),
    });

    // 4. Anti-loop guard: already-canonical trailing-slash paths MUST return null (never 302 to self)
    expect(
      resolveRedirect('/wiki/characters/渡边典孝/', redirectMap, articleAliasMap),
    ).toBeNull();
    expect(
      resolveRedirect(
        `/wiki/characters/${encodeURIComponent('渡边典孝')}/`,
        redirectMap,
        articleAliasMap,
      ),
    ).toBeNull();
    expect(
      resolveRedirect(
        '/wiki/institutions/学园都市计划/W&F-Entertainment/',
        redirectMap,
        articleAliasMap,
      ),
    ).toBeNull();

    // And handleEdgeRequest serves 302 for legacy path without calling Assets
    const assetsFetch = vi.fn();
    const res = await handleEdgeRequest(
      new Request('https://novels.constasj.vip/wiki/01-人物/渡边典孝'),
      { Assets: { fetch: assetsFetch } },
      redirectMap,
      articleAliasMap,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(encodeURI('/wiki/characters/渡边典孝/'));
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it('302-normalizes missing trailing slashes on /works/* and /meta/* routes with anti-loop guard', () => {
    expect(resolveRedirect('/works', redirectMap, articleAliasMap)).toEqual({
      status: 302,
      location: '/works/',
    });
    expect(
      resolveRedirect('/works/project-nova/interlogue-a/interlogue-1', redirectMap, articleAliasMap),
    ).toEqual({
      status: 302,
      location: '/works/project-nova/interlogue-a/interlogue-1/',
    });
    expect(resolveRedirect('/meta', redirectMap, articleAliasMap)).toEqual({
      status: 302,
      location: '/meta/',
    });
    expect(resolveRedirect('/meta/watanabe-proposal', redirectMap, articleAliasMap)).toEqual({
      status: 302,
      location: '/meta/watanabe-proposal/',
    });

    // Anti-loop guard: canonical trailing-slash /works/ and /meta/ routes must NOT 302
    expect(resolveRedirect('/works/', redirectMap, articleAliasMap)).toBeNull();
    expect(
      resolveRedirect('/works/project-nova/interlogue-a/interlogue-1/', redirectMap, articleAliasMap),
    ).toBeNull();
    expect(resolveRedirect('/meta/watanabe-proposal/', redirectMap, articleAliasMap)).toBeNull();
  });

  it('serves inlined 404 HTML with status 404 when ESA env.Assets is unbound (static-first mode)', async () => {
    const req = new Request('https://novels.constasj.vip/definitely-not-exists');
    const inlinedHtml = '<!doctype html><html><body>404 NOT FOUND · 未找到该词条或页面</body></html>';

    const resEmptyEnv = await handleEdgeRequest(req, {}, redirectMap, articleAliasMap, inlinedHtml);
    expect(resEmptyEnv.status).toBe(404);
    expect(resEmptyEnv.headers.get('content-type')).toContain('text/html');
    expect(await resEmptyEnv.text()).toBe(inlinedHtml);

    const resUndefinedEnv = await handleEdgeRequest(
      req,
      undefined,
      redirectMap,
      articleAliasMap,
      '',
    );
    expect(resUndefinedEnv.status).toBe(404);
    expect(await resUndefinedEnv.text()).toContain('404 NOT FOUND');
  });
});
