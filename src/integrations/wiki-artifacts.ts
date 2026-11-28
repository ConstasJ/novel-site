import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { clearWikiGraphCache, getWikiGraph } from '../lib/wiki-graph';
import { resolveRedirect } from '../../functions/redirect-core.mjs';

function writeJsonIfChanged(filePath: string, payload: unknown): void {
  const nextContent = JSON.stringify(payload) + '\n';
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  if (fs.existsSync(filePath)) {
    const existing = fs.readFileSync(filePath, 'utf8');
    if (existing === nextContent) return;
  }
  fs.writeFileSync(filePath, nextContent, 'utf8');
}

function buildAliasesPayload(graph: ReturnType<typeof getWikiGraph>): { aliases: Record<string, string[]> } {
  const aliasesRecord: Record<string, string[]> = {};

  const recordAlias = (alias: string, slug: string) => {
    const key = alias.trim().toLowerCase();
    if (!key) return;
    if (!aliasesRecord[key]) {
      aliasesRecord[key] = [];
    }
    if (!aliasesRecord[key].includes(slug)) {
      aliasesRecord[key].push(slug);
    }
  };

  // 1. 各词条本身的 aliases
  for (const art of graph.articlesList) {
    recordAlias(art.title, art.slug);
    for (const a of art.aliases) {
      recordAlias(a, art.slug);
    }
  }

  // 2. 全部重定向存根 (fromTitle -> targetSlug)
  for (const redir of graph.redirects) {
    if (redir.fromTitle && redir.targetSlug) {
      recordAlias(redir.fromTitle, redir.targetSlug);
    }
  }

  return { aliases: aliasesRecord };
}

function generateEdgeArtifacts(rootDir: string): void {
  const wikiDir = path.join(rootDir, 'src/content/wiki');
  if (!fs.existsSync(wikiDir)) return;
  const graph = getWikiGraph(wikiDir);
  writeJsonIfChanged(
    path.join(rootDir, 'functions/redirects.generated.json'),
    graph.edgeRedirectMap,
  );
  writeJsonIfChanged(
    path.join(rootDir, 'functions/articles.generated.json'),
    graph.articleAliasMap,
  );
}

export function wikiArtifactsIntegration(): AstroIntegration {
  let rootDir = process.cwd();

  return {
    name: 'wiki-artifacts-plugin',
    hooks: {
      'astro:config:setup': ({ config }) => {
        rootDir = fileURLToPath(config.root);
        generateEdgeArtifacts(rootDir);
      },
      'astro:build:start': () => {
        clearWikiGraphCache();
        generateEdgeArtifacts(rootDir);
      },
      'astro:build:done': ({ dir }) => {
        const wikiDir = path.join(rootDir, 'src/content/wiki');
        if (!fs.existsSync(wikiDir)) return;
        const graph = getWikiGraph(wikiDir);
        const distDir = fileURLToPath(dir);
        const previewsPath = path.join(distDir, 'data/wiki-previews.json');
        writeJsonIfChanged(previewsPath, graph.previewsPayload);

        const aliasesPath = path.join(distDir, 'data/wiki-aliases.json');
        writeJsonIfChanged(aliasesPath, buildAliasesPayload(graph));
      },
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          if (!req.url) {
            next();
            return;
          }

          const url = new URL(req.url, 'http://localhost');
          const wikiDir = path.join(rootDir, 'src/content/wiki');
          const graph = getWikiGraph(wikiDir);

          if (url.pathname === '/data/wiki-previews.json') {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(graph.previewsPayload));
            return;
          }

          if (url.pathname === '/data/wiki-aliases.json') {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(buildAliasesPayload(graph)));
            return;
          }

          const hit = resolveRedirect(url.pathname, graph.edgeRedirectMap, graph.articleAliasMap);
          if (hit) {
            res.statusCode = 302;
            res.setHeader('Location', hit.location);
            res.end();
            return;
          }

          next();
        });
      },
    },
  };
}
