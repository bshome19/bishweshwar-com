import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { SITE } from '../data/site';
import { getPosts, postHref } from '../lib/content';

export const GET: APIRoute = async () =>
  rss({
    title: `${SITE.name}: blog`,
    description: 'Articles on Go, distributed systems and optimization.',
    site: SITE.url,
    items: (await getPosts()).map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: postHref(post),
    })),
    customData: '<language>en</language>',
  });
