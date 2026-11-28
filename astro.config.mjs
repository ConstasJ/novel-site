import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import remarkMath from 'remark-math';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeKatex from 'rehype-katex';
import { wikiArtifactsIntegration } from './src/integrations/wiki-artifacts';
import { remarkDisplayMath } from './src/plugins/remark-display-math';
import { remarkWikiLinks } from './src/plugins/remark-wiki-links';
import { rehypeWikiInfobox } from './src/plugins/rehype-wiki-infobox';
import { rehypeWikiHatnote } from './src/plugins/rehype-wiki-hatnote';
import { rehypeWikiNavbox } from './src/plugins/rehype-wiki-navbox';

// https://astro.build/config
export default defineConfig({
  site: 'https://novels.constasj.vip',
  trailingSlash: 'always',
  build: {
    format: 'directory'
  },
  markdown: {
    remarkPlugins: [remarkMath, remarkDisplayMath, remarkWikiLinks],
    rehypePlugins: [
      rehypeSlug,
      [
        rehypeAutolinkHeadings,
        {
          behavior: 'append',
          properties: {
            className: ['heading-anchor'],
            ariaLabel: '章节锚点链接'
          },
          content: {
            type: 'element',
            tagName: 'span',
            properties: { ariaHidden: 'true' },
            children: [{ type: 'text', value: '#' }]
          }
        }
      ],
      rehypeKatex,
      rehypeWikiInfobox,
      rehypeWikiHatnote,
      rehypeWikiNavbox
    ]
  },
  integrations: [vue(), wikiArtifactsIntegration()],
  vite: {
    plugins: [tailwindcss()]
  }
});
