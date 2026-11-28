import redirectMap from './redirects.generated.json' with { type: 'json' };
import articleAliasMap from './articles.generated.json' with { type: 'json' };
import { handleEdgeRequest } from './redirect-core.mjs';

export default {
  /**
   * @param {Request} request
   * @param {{ Assets: { fetch(req: Request): Promise<Response> } }} env
   * @returns {Promise<Response>}
   */
  async fetch(request, env) {
    return handleEdgeRequest(request, env, redirectMap, articleAliasMap);
  },
};
