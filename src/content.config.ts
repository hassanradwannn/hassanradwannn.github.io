import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const work = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/work' }),
  schema: z.object({
    title: z.string(),
    indexTitle: z.string().optional(),
    summary: z.string(),
    category: z.string(),
    role: z.string(),
    ownership: z.string(),
    attribution: z.string().optional(),
    status: z.string(),
    technologies: z.array(z.string()),
    order: z.number(),
    published: z.boolean(),
    takeaway: z.string(),
    links: z.array(z.object({ label: z.string(), url: z.url() })),
    screenshots: z.array(z.object({
      id: z.string().regex(/^[a-z0-9-]+$/),
      title: z.string(),
      label: z.string(),
      description: z.string(),
      caption: z.string(),
      alt: z.string(),
      original: z.string().regex(/^\/images\/[a-z0-9/-]+\.png$/),
      preview: z.string().regex(/^\/images\/[a-z0-9/-]+-1bit\.png$/).optional(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })).optional(),
  }),
});
export const collections = { work };
