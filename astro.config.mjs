// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { readdirSync, readFileSync } from 'node:fs';

const SITE = 'https://sysai.sh';

// lastmod für Blogartikel aus dem Frontmatter (updatedDate, sonst pubDate)
const blogDir = new URL('./src/content/blog/', import.meta.url);
const lastmodBySlug = new Map();
for (const file of readdirSync(blogDir).filter((f) => /\.mdx?$/.test(f))) {
	const fm = readFileSync(new URL(file, blogDir), 'utf-8').split('---')[1] ?? '';
	const pick = (key) => fm.match(new RegExp(`^${key}:\\s*["']?([^"'\\n]+)`, 'm'))?.[1]?.trim();
	const raw = pick('updatedDate') ?? pick('pubDate');
	const date = raw ? new Date(raw) : null;
	if (date && !Number.isNaN(date.valueOf())) {
		lastmodBySlug.set(file.replace(/\.mdx?$/, ''), date.toISOString());
	}
}

// Seiten mit noindex gehören nicht in die Sitemap
const EXCLUDE = [/\/admin\//, /\/impressum\/$/, /\/datenschutz\/$/, /\/tag\//];

export default defineConfig({
	build: {
		inlineStylesheets: 'always',
	},
	site: SITE,
	integrations: [
		mdx(),
		sitemap({
			filter: (page) => !EXCLUDE.some((re) => re.test(page)),
			serialize(item) {
				const m = item.url.match(/\/blog\/([^/]+)\/$/);
				if (m && lastmodBySlug.has(m[1])) item.lastmod = lastmodBySlug.get(m[1]);
				return item;
			},
		}),
	],
	fonts: [
		{
			provider: fontProviders.google(),
			name: 'Atkinson Hyperlegible',
			cssVariable: '--font-atkinson',
			weights: ['400', '700'],
		},
	],
});
