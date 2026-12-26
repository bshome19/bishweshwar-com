import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { LAB_CATEGORY_IDS } from './data/labs';
import { LEARN_TRACK_IDS } from './data/learnCurriculum';
import { SIMULATOR_IDS } from './data/simulators';

const collection = (name: string) => glob({ pattern: '**/[^_]*.md', base: `./src/content/${name}` });

const blog = defineCollection({
  loader: collection('blog'),
  schema: z.strictObject({
    title: z.string(),
    description: z.string().max(220),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    category: z.enum(LAB_CATEGORY_IDS),
    tags: z.array(z.string()),
    draft: z.boolean().default(false),
    /** Where the piece was first published, if not here. */
    original: z.strictObject({ name: z.string(), url: z.url() }).optional(),
  }),
});

const projects = defineCollection({
  loader: collection('projects'),
  schema: z.strictObject({
    title: z.string(),
    description: z.string(),
    status: z.enum(['active', 'completed', 'archived']),
    category: z.string(),
    technologies: z.array(z.string()),
    github: z.url().optional(),
    docs: z.url().optional(),
    featured: z.boolean().default(false),
    facts: z.array(z.string()).default([]),
    order: z.number(),
  }),
});

const labs = defineCollection({
  loader: collection('labs'),
  schema: z.strictObject({
    title: z.string(),
    description: z.string(),
    category: z.enum(LAB_CATEGORY_IDS),
    technologies: z.array(z.string()),
    github: z.url().optional(),
    simulator: z.enum(['failover', 'rate-limiter', 'quantum']).optional(),
    order: z.number(),
  }),
});

const learn = defineCollection({
  loader: collection('learn'),
  schema: z.strictObject({
    id: z.string(),
    title: z.string(),
    description: z.string().max(220),
    track: z.enum(LEARN_TRACK_IDS),
    level: z.enum(['beginner', 'intermediate', 'advanced', 'expert']),
    /** Ids of lessons to read first. Checked against real lessons at build time. */
    prerequisites: z.array(z.string()).default([]),
    concepts: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    simulator: z.enum(SIMULATOR_IDS).optional(),
    order: z.number(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog, projects, labs, learn };
