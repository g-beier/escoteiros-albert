// @ts-check
import { defineConfig } from 'astro/config';
import path from 'path';
import fs from 'fs';
import yaml from 'js-yaml';

import tailwindcss from '@tailwindcss/vite';
import icon from 'astro-icon';
import astrowind from './src/integration/index.mjs';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';

const siteConfig = /** @type {any} */ (yaml.load(fs.readFileSync('./src/config.yaml', 'utf8')));
const blogConfig = siteConfig?.apps?.blog;

// Collect URL path prefixes that are marked noindex in config.yaml — exclude from sitemap
const noindexPathPrefixes = [
  blogConfig?.tag?.robots?.index === false ? `/${blogConfig.tag.pathname}/` : null,
  blogConfig?.category?.robots?.index === false ? `/${blogConfig.category.pathname}/` : null,
].filter((p) => p !== null);

// Blog list pages after the first are noindex ([...blog]/[...page].astro): keep them out of the sitemap too.
const blogPagination = new RegExp(`^/${blogConfig?.list?.pathname || 'blog'}/\\d+/?$`);

import {
  readingTimeRemarkPlugin,
  responsiveTablesRehypePlugin,
  lazyImagesRehypePlugin,
} from './src/utils/frontmatter.mjs';

import { fileURLToPath } from 'url';

import partytown from '@astrojs/partytown';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SITE_URL = 'https://escoteirosalbert.com.br';
const OUT_DIR = path.join(__dirname, 'dist');

/**
 * Sitemap <lastmod> only where the date is real: Google ignores lastmod once it proves
 * inaccurate (the build date on every page is). Posts use their own article:modified_time
 * (updateDate) or article:published_time, read from the built HTML so the date matches what
 * the page itself says; the blog list's first page uses the newest publication (updating an
 * old post does not change the list). Other pages omit it. Runs at astro:build:done, after
 * the pages are written.
 */
/** @type {Map<string, string> | undefined} */
let postDates;
const loadPostDates = () => {
  if (postDates) return postDates;
  /** @type {Map<string, string>} */
  const dates = new Map();
  let newestPublished = '';
  /** @param {string} dir */
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) {
        const html = fs.readFileSync(full, 'utf8');
        const meta = (/** @type {string} */ name) =>
          html.match(new RegExp(`<meta property="article:${name}" content="([^"]+)"`))?.[1];
        const published = meta('published_time');
        const date = meta('modified_time') || published;
        if (!date) continue;
        const rel = path.relative(OUT_DIR, full).split(path.sep).join('/');
        dates.set('/' + rel.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, ''), date);
        if (published && published > newestPublished) newestPublished = published;
      }
    }
  };
  if (fs.existsSync(OUT_DIR)) walk(OUT_DIR);
  if (newestPublished) dates.set(`/${blogConfig?.list?.pathname || 'blog'}`, newestPublished);
  postDates = dates;
  return dates;
};

// https://astro.build/config

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  integrations: [
    astrowind({ config: './src/config.yaml' }),
    icon(),
    sitemap({
      filter: (page) => {
        const { pathname } = new URL(page);
        return !noindexPathPrefixes.some((prefix) => pathname.startsWith(prefix)) && !blogPagination.test(pathname);
      },
      serialize(item) {
        const pathname = new URL(item.url).pathname.replace(/\/$/, '') || '/';
        const lastmod = loadPostDates().get(pathname);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
    mdx(),
    partytown({ config: { forward: ['dataLayer.push'] } }),
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [readingTimeRemarkPlugin],
      // @ts-expect-error rehypePlugin
      rehypePlugins: [responsiveTablesRehypePlugin, lazyImagesRehypePlugin],
    }),
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '~': path.resolve(__dirname, './src'),
        '@components': path.resolve(__dirname, './src/components'),
        '@layouts': path.resolve(__dirname, './src/layouts'),
      },
    },
  },
});
