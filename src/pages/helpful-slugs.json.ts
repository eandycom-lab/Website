import { getCollection } from 'astro:content';

// Liste der gültigen Slugs für den Hilfreich-Zähler (functions/api/helpful.js).
// Format wie in ShareButtons.astro: /blog/<id>/ → "blog_<id>".
export async function GET() {
	const posts = await getCollection('blog');
	const slugs = posts.map((post) => `blog_${post.id}`).sort();
	return new Response(JSON.stringify(slugs), {
		headers: { 'Content-Type': 'application/json' },
	});
}
