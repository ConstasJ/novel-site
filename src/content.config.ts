import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const wiki = defineCollection({
  loader: glob({ pattern: '**/*.md', base: 'src/content/wiki' }),
  schema: z.object({
    type: z.enum(['企划', '人物', '技术', '制度设计', '情节故事', 'redirect', 'index']),
    projects: z.array(z.string()).optional(),
    navbox: z.string().optional(),
    status: z.enum(['stub']).optional(),
    target: z.string().optional()
  })
});

const works = defineCollection({
  loader: glob({ pattern: '**/*.md', base: 'src/content/works' }),
  schema: z.object({
    title: z.string(),
    series: z.string(),
    arc: z.string(),
    order: z.number(),
    subtitle: z.string().optional()
  })
});

const meta = defineCollection({
  loader: glob({ pattern: '**/*.md', base: 'src/content/meta' }),
  schema: z.object({
    title: z.string(),
    category: z.string(),
    order: z.number(),
    archived: z.boolean().optional(),
    sourceNote: z.string().optional()
  })
});

export const collections = {
  wiki,
  works,
  meta
};
