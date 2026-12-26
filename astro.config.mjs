import { satteri } from '@astrojs/markdown-satteri';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { katexPlugin } from './src/lib/markdown/math.mjs';

export default defineConfig({
  site: 'https://www.bishweshwar.com',
  // The host serves directories with a trailing slash. Matching it here avoids a redirect on every click.
  trailingSlash: 'always',
  compressHTML: true,
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  integrations: [sitemap()],
  markdown: {
    processor: satteri({ features: { math: true }, mdastPlugins: [katexPlugin] }),
    shikiConfig: {
      themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' },
      defaultColor: false,
    },
  },
  vite: {
    // The Content-Security-Policy forbids inline scripts, so none may be inlined into the HTML.
    build: { assetsInlineLimit: 0 },
  },
});
