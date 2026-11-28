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

export interface AliasPayloadItem {
  raw: string;
  slugs: string[];
}

export function buildAliasesPayload(graph: ReturnType<typeof getWikiGraph>): {
  aliases: Record<string, AliasPayloadItem>;
} {
  const aliasesRecord: Record<string, AliasPayloadItem> = {};

  const recordAlias = (alias: string, slug: string) => {
    const raw = alias.trim();
    if (!raw) return;
    const key = raw.toLowerCase();

    if (!aliasesRecord[key]) {
      aliasesRecord[key] = {
        raw,
        slugs: [],
      };
    }
    if (!aliasesRecord[key].slugs.includes(slug)) {
      aliasesRecord[key].slugs.push(slug);
    }
  };

  // 1. 各词条本身的标题与 aliases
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

function collectMarkdownStems(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -3))
    .sort();
}

/**
 * Build the complete trailing-slash / alias normalization map for ESA edge fallback:
 * includes all `/wiki/*` articles & section hubs plus `/works/*` and `/meta/*` routes.
 */
export function buildEdgeArticleAliasMap(
  rootDir: string,
  graph: ReturnType<typeof getWikiGraph>,
): Record<string, string> {
  const map: Record<string, string> = {
    ...graph.articleAliasMap,
    '/works': '/works/',
    '/works/project-nova/interlogue-a': '/works/project-nova/interlogue-a/',
    '/meta': '/meta/',
  };

  const interlogueDir = path.join(rootDir, 'src/content/works/project-nova/interlogue-a');
  for (const stem of collectMarkdownStems(interlogueDir)) {
    const key = `/works/project-nova/interlogue-a/${stem}`;
    map[key] = `${key}/`;
  }

  const metaDir = path.join(rootDir, 'src/content/meta');
  for (const stem of collectMarkdownStems(metaDir)) {
    const key = `/meta/${stem}`;
    map[key] = `${key}/`;
  }

  return map;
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
    buildEdgeArticleAliasMap(rootDir, graph),
  );
  const notFoundJsonPath = path.join(rootDir, 'functions/not-found.generated.json');
  if (!fs.existsSync(notFoundJsonPath)) {
    writeJsonIfChanged(notFoundJsonPath, { html: '' });
  }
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

        const built404Path = path.join(distDir, '404.html');
        if (fs.existsSync(built404Path)) {
          const html = fs.readFileSync(built404Path, 'utf8');
          writeJsonIfChanged(path.join(rootDir, 'functions/not-found.generated.json'), { html });
        }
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

          const articleAliasMap = buildEdgeArticleAliasMap(rootDir, graph);
          const hit = resolveRedirect(url.pathname, graph.edgeRedirectMap, articleAliasMap);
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
